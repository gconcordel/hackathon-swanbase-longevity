"""Pre-renders the scripted call demo with Gradium once, so replaying the demo costs nothing."""
import asyncio
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

from backend.voice.pipeline import GradiumSpeech

LANG = sys.argv[1] if len(sys.argv) > 1 else "fr"
VOICES = {
    "fr": {"aion": "0fvH6XAKvA748v2v", "user": "BctsnneN8cVmcLdd"},  # Tiphaine, Thaumaste (older male)
    "en": {"aion": "4E45q0XDPBKgotfA", "user": "u77Bcrhm1hCZx3eH"},  # Laurel, Thaumas (English counterpart of Thaumaste)
}[LANG]
SESSIONS = asyncio.Semaphore(2)  # Gradium free plan: 2 concurrent TTS sessions
FRONT = Path(__file__).resolve().parents[2] / "frontend"
SCRIPT = FRONT / "app" / ("demo-script.json" if LANG == "fr" else f"demo-script.{LANG}.json")
OUT = FRONT / "public" / "demo" / ("" if LANG == "fr" else LANG)


PAUSES_MS = {1: [1100], 3: [1500, 2100], 5: [1600], 7: [800, 2300], 9: [1700]}  # Robert's hesitations, inserted as real silence


async def synth(text: str, voice: str) -> np.ndarray:
    chunks: list[bytes] = []

    async def collect(pcm: bytes):
        chunks.append(pcm)

    async with SESSIONS, GradiumSpeech(collect, voice=voice) as speech:
        await speech.say(text)
    samples = np.frombuffer(b"".join(chunks), dtype=np.float32)
    # Gradium pads each session with silence; trim it so the inserted pauses are the only gaps.
    voiced = np.flatnonzero(np.abs(samples) > 0.02)
    pad = int(0.06 * 24000)
    return samples[max(0, voiced[0] - pad): voiced[-1] + pad]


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
