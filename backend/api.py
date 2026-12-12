import json
import re
import time

import pandas as pd
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from backend import config
from backend.agent.sentinel import run_turn
from backend.agent.tools import PatientSession, get_overview
from backend.voice.pipeline import SpeechStream, transcribe

app = FastAPI(title="Sentinel")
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


@app.post("/patients/{patient_id}/reset")
def reset(patient_id: str):
    SESSIONS.pop(patient_id, None)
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
        async with SpeechStream(timed_audio) as speech:
            await ws.send_json({"type": "audio_format", **speech.session_info})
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
