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


async def render(i: int, step: dict) -> int:
    chunks: list[bytes] = []

    async def collect(pcm: bytes):
        chunks.append(pcm)

    async with SpeechStream(collect, voice=VOICES[step["who"]]) as speech:
        await speech.say(re.sub(r"\[\[|\]\]", "", step["text"]))
        await speech.flush()
    samples = np.frombuffer(b"".join(chunks), dtype=np.float32)
    with wave.open(str(OUT / f"{i}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes())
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
