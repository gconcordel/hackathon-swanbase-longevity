import asyncio
import json
import re
import time

import pandas as pd
from fastapi import Body, FastAPI, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from backend import config
from backend.agent.sentinel import run_turn
from backend.agent.tools import PatientSession, get_overview
from backend.call import agent as call_agent
from backend.ingest.extract import extract_many
from backend.report import build as build_report
from backend.signals.clinical import egfr_ckd_epi_2021, fib4, tyg
from backend.voice.pipeline import speech as open_speech, transcribe

app = FastAPI(title="aiön")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

LABS = pd.read_csv(config.DATA_OUT / "labs.csv", parse_dates=["date"])
PATIENTS = pd.read_csv(config.DATA_OUT / "patients.csv").set_index("patient_id")
SESSIONS: dict[str, PatientSession] = {}
SENTENCE_END = re.compile(r"(?<=[.!?…])\s")

OPENING = "[Le patient vient d'ouvrir la session après avoir déposé ses bilans. Présente-toi en une phrase et commence l'analyse.]"


def session_for(patient_id: str) -> PatientSession:
    if patient_id not in SESSIONS:
        SESSIONS[patient_id] = PatientSession(
            patient_id=patient_id,
            sex=PATIENTS.loc[patient_id, "sex"],
            labs=LABS[LABS["patient_id"] == patient_id].sort_values("date").reset_index(drop=True),
        )
    return SESSIONS[patient_id]


@app.get("/patients/{patient_id}")
def patient(patient_id: str):
    session = session_for(patient_id)
    return {"overview": get_overview(session), "markers": session.analysis["markers"], "context": session.context}


@app.get("/signals")
def signals():
    return call_agent.context.SIGNALS


@app.post("/upload")
async def upload(files: list[UploadFile]):
    started = time.perf_counter()
    extracted = await extract_many([await f.read() for f in files])
    first = next(e for e in extracted if e["birth_date"] and e["sex"])
    birth, sex = pd.Timestamp(first["birth_date"]), first["sex"]
    rows = []
    for e in extracted:
        v = e["values"]
        age = (pd.Timestamp(e["date"]) - birth).days / 365.25
        rows.append({
            "date": pd.Timestamp(e["date"]), "age": age, **v,
            "egfr": egfr_ckd_epi_2021(v["creatinine"], age, sex == "F"),
            "fib4": fib4(age, v["ast"], v["alt"], v["platelets"]),
            "tyg": tyg(v["tg"], v["glucose"]),
        })
    labs = pd.DataFrame(rows).sort_values("date").reset_index(drop=True)
    patient_id = f"UPLOAD-{int(time.time())}"
    SESSIONS[patient_id] = PatientSession(patient_id=patient_id, sex=sex, labs=labs)
    return {"patient_id": patient_id, "nb_bilans": len(labs), "extraction_s": round(time.perf_counter() - started, 1)}


@app.post("/patients/{patient_id}/reset")
def reset(patient_id: str):
    session = session_for(patient_id)
    session.context.clear()
    session.events.clear()
    return {"ok": True}


@app.websocket("/voice/{patient_id}")
async def voice(ws: WebSocket, patient_id: str):
    await ws.accept()
    session = session_for(patient_id)
    history: list = []

    async def send_audio(chunk: bytes):
        await ws.send_bytes(chunk)

    async def agent_turn(user_text: str):
        started = time.perf_counter()
        first_audio = True

        async def timed_audio(chunk: bytes):
            nonlocal first_audio
            if first_audio:
                first_audio = False
                await ws.send_json({"type": "latency", "first_audio_ms": round((time.perf_counter() - started) * 1000)})
            await send_audio(chunk)

        buffer = ""
        async with open_speech(timed_audio) as speech:
            await ws.send_json({"type": "audio_format", "session": speech.session_info.get("session", {})})
            async for event in run_turn(session, history, user_text):
                if event["type"] == "text":
                    await ws.send_json(event)
                    buffer += event["text"]
                    *sentences, buffer = SENTENCE_END.split(buffer)
                    for sentence in sentences:
                        await speech.say(sentence + " ")
                        await speech.flush()
                elif event["type"] in ("sentence_break", "turn_end"):
                    if buffer.strip():
                        await speech.say(buffer)
                        await speech.flush()
                    buffer = ""
                    if event["type"] == "turn_end":
                        await ws.send_json(event)
                else:
                    await ws.send_json(event)

    try:
        while True:
            message = await ws.receive()
            if message.get("bytes"):
                started = time.perf_counter()
                text = await transcribe(message["bytes"])
                await ws.send_json({"type": "transcript", "text": text, "stt_ms": round((time.perf_counter() - started) * 1000)})
                await agent_turn(text)
            elif message.get("text") and json.loads(message["text"]).get("type") == "start":
                await agent_turn(OPENING)
    except WebSocketDisconnect:
        pass


CALL_VOICE = "01a151d2-8c29-766d-9ca2-30f33707cef6"  # Léa, same voice as the pre-rendered demo


async def _once(text: str):
    yield text


@app.websocket("/call")
async def call(ws: WebSocket):
    await ws.accept()
    state = call_agent.CallState()
    pending_pauses: list[float] = []

    async def speak(text: str | None = None, stream=None) -> str:
        said = ""
        async with open_speech(ws.send_bytes, CALL_VOICE, state.lang) as speech:
            pieces = stream if stream is not None else _once(text)
            buffer = ""
            async for piece in pieces:
                said += piece
                buffer += piece
                await ws.send_json({"type": "text", "text": piece})
                *sentences, buffer = SENTENCE_END.split(buffer)
                # No flush between sentences: each flush makes Gradium close the utterance with ~1 s of silence.
                for sentence in sentences:
                    await speech.say(sentence + " ")
            if buffer.strip():
                await speech.say(buffer)
                await speech.flush()
        await ws.send_json({"type": "turn_end"})
        return said.strip()

    async def analyse(answer: str, pauses: list[float]):
        question = state.history[-1]["content"] if state.history else call_agent.OPENING[state.lang]
        obs = await call_agent.extract(question, answer, state.lang)
        tags = call_agent.absorb(state, answer, pauses, obs)
        await ws.send_json({"type": "analysis", "tags": tags, "metrics": call_agent.metrics(state)})

    try:
        while True:
            message = await ws.receive()
            if message.get("bytes"):
                answer = await transcribe(message["bytes"], language=state.lang)
                await ws.send_json({"type": "transcript", "text": answer})
                if not answer.strip():
                    await speak(call_agent.REPEAT[state.lang])
                    continue
                reply, _ = await asyncio.gather(
                    speak(stream=call_agent.turn_text(state, answer)),
                    analyse(answer, pending_pauses),
                )
                state.history += [{"role": "user", "content": answer}, {"role": "assistant", "content": reply}]
                state.turn += 1
                state.just_asked = call_agent.asked_topics(reply, state.lang)
                pending_pauses = []
                if state.closing:
                    await ws.send_json({"type": "call_end", "summary": call_agent.summary(state)})
            elif message.get("text"):
                data = json.loads(message["text"])
                if data.get("type") == "start":
                    state.lang = data.get("lang") if data.get("lang") in call_agent.LANGS else "fr"
                    state.history.append({"role": "assistant", "content": call_agent.OPENING[state.lang]})
                    await speak(call_agent.OPENING[state.lang])
                elif data.get("type") == "audio_meta":
                    pending_pauses = [float(p) for p in data.get("pauses_ms", [])]
            elif message.get("type") == "websocket.disconnect":
                break
    except WebSocketDisconnect:
        pass


@app.post("/report")
async def report(payload: dict = Body(...)):
    lang = payload.get("lang", "fr")
    pdf = build_report(payload["name"], payload["summary"], payload["metrics"], lang)
    filename = "report-aion.pdf" if lang == "en" else "compte-rendu-aion.pdf"
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{filename}"'})
