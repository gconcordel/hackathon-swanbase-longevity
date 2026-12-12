import asyncio
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np

from backend.agent.sentinel import run_turn
from backend.api import OPENING, session_for
from backend.voice.pipeline import SpeechStream, transcribe


async def check_tts():
    chunks = []
    started = time.perf_counter()
    first = None

    async def collect(chunk: bytes):
        nonlocal first
        first = first or time.perf_counter() - started
        chunks.append(chunk)

    async with SpeechStream(collect) as speech:
        info = speech.session_info
        await speech.say("Bonjour, je suis Sentinel. J'ai lu vos huit bilans depuis 2018.")
        await speech.flush()
    pcm = b"".join(chunks)
    as_f32 = np.frombuffer(pcm[: len(pcm) // 4 * 4], dtype="<f4")
    as_i16 = np.frombuffer(pcm[: len(pcm) // 2 * 2], dtype="<i2")
    f32_plausible = np.isfinite(as_f32).all() and np.abs(as_f32).max() <= 1.5
    print(f"TTS session: {info}")
    print(f"TTS first audio {first:.2f}s, {len(pcm)} bytes, float32 plausible={f32_plausible}, "
          f"int16 peak={np.abs(as_i16).max()}")
    for rate in (22050, 24000, 44100, 48000):
        n = len(as_f32) if f32_plausible else len(as_i16)
        print(f"  if {rate} Hz -> {n / rate:.2f}s of audio")


async def check_stt():
    with tempfile.TemporaryDirectory() as tmp:
        aiff, wav = Path(tmp) / "q.aiff", Path(tmp) / "q.wav"
        subprocess.run(["say", "-v", "Thomas", "-o", str(aiff), "Oui, je prends de la créatine depuis l'année dernière."], check=True)
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@16000", str(aiff), str(wav)], check=True)
        started = time.perf_counter()
        text = await transcribe(wav.read_bytes(), "q.wav")
    print(f"STT {time.perf_counter() - started:.2f}s -> {text!r}")


async def check_agent():
    session = session_for("P-HERO")
    history = []
    for user_text in (OPENING, "Oui, je prends de la créatine depuis l'année dernière.", "Oui, préparez la lettre pour mon médecin."):
        started = time.perf_counter()
        first, text, events = None, "", []
        async for event in run_turn(session, history, user_text):
            if event["type"] == "text":
                first = first or time.perf_counter() - started
                text += event["text"]
            elif event["type"] not in ("sentence_break", "turn_end"):
                events.append(event["type"] if event["type"] != "focus" else f"focus:{event['marker']}")
        print(f"\n[{user_text[:40]}] first token {first:.2f}s, total {time.perf_counter() - started:.2f}s, events {events}\n{text}")


async def main():
    await check_tts()
    await check_stt()
    await check_agent()


if __name__ == "__main__":
    asyncio.run(main())
