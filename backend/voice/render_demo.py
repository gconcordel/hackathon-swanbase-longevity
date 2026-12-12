"""Pre-renders the scripted call demo with Voxtral once, so replaying the demo costs nothing."""
import asyncio
import json
import re
import wave
from pathlib import Path

import numpy as np

from backend.voice.pipeline import SpeechStream

VOICES = {"aion": "01a151d2-8c29-766d-9ca2-30f33707cef6", "user": "4adeb2c6-25a3-44bc-8100-5234dfc1193b"}  # Léa, Marie - Sad
FRONT = Path(__file__).resolve().parents[2] / "frontend"
SCRIPT = FRONT / "app" / "demo-script.json"
OUT = FRONT / "public" / "demo"


PAUSES_MS = {1: [1300, 2100], 3: [2300], 5: [1700]}  # Jeanne's hesitations, inserted as real silence


async def synth(text: str, voice: str) -> np.ndarray:
    chunks: list[bytes] = []

    async def collect(pcm: bytes):
        chunks.append(pcm)

    async with SpeechStream(collect, voice=voice) as speech:
        await speech.say(text)
        await speech.flush()
    return np.frombuffer(b"".join(chunks), dtype=np.float32)


async def render(i: int, step: dict) -> int:
    text = re.sub(r"\[\[|\]\]", "", step["text"])
    pauses = PAUSES_MS.get(i, [])
    segments = [seg.strip() for seg in re.split(r"(?<=…)\s", text)] if pauses else [text]
    assert len(segments) == len(pauses) + 1, (i, segments)
    parts = await asyncio.gather(*(synth(seg, VOICES[step["who"]]) for seg in segments))
    audio = [parts[0]]
    for pause, part in zip(pauses, parts[1:]):
        audio += [np.zeros(int(24 * pause), dtype=np.float32), part]
    samples = np.concatenate(audio)
    with wave.open(str(OUT / f"{i}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes())
    if pauses:
        step["pauses_ms"] = pauses
    return round(len(samples) / 24)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    steps = json.loads(SCRIPT.read_text())
    durations = await asyncio.gather(*(render(i, s) for i, s in enumerate(steps)))
    for step, ms in zip(steps, durations):
        step["ms"] = ms
    SCRIPT.write_text(json.dumps(steps, ensure_ascii=False, indent=2) + "\n")
    print(durations)


if __name__ == "__main__":
    asyncio.run(main())
