import asyncio
import base64
import json
from collections.abc import Awaitable, Callable

import numpy as np
import websockets
from mistralai.client import Mistral

from backend import config
from backend.budget import STT_USD_PER_CALL, TTS_USD_PER_CHAR, charge

MEDICAL_VOCABULARY = [
    "créatine", "cystatine", "DFG", "ALAT", "ASAT", "glycémie", "HbA1c",
    "anti-inflammatoires", "ibuprofène", "whey", "protéines", "triglycérides", "FibroScan",
]

TTS_URL = f"wss://api.mistral.ai/v1/audio/speech/realtime?model={config.MISTRAL_TTS_MODEL}"

mistral = Mistral(api_key=config.MISTRAL_API_KEY)


async def transcribe(audio: bytes, filename: str = "clip.webm", language: str = "fr") -> str:
    charge(STT_USD_PER_CALL)
    result = await mistral.audio.transcriptions.complete_async(
        model=config.MISTRAL_STT_MODEL,
        file={"file_name": filename, "content": audio},
        language=language,
        context_bias=MEDICAL_VOCABULARY,
    )
    return result.text.strip()


class SpeechStream:
    """One Voxtral realtime TTS session per agent turn: text deltas in, PCM chunks out."""

    def __init__(self, on_audio: Callable[[bytes], Awaitable[None]], voice: str = config.MISTRAL_TTS_VOICE):
        self.on_audio = on_audio
        self.voice = voice
        self.ws = None
        self.receiver = None
        self.session_info = {}

    async def __aenter__(self):
        self.ws = await websockets.connect(TTS_URL, additional_headers={"Authorization": f"Bearer {config.MISTRAL_API_KEY}"})
        self.session_info = json.loads(await self.ws.recv())
        await self.ws.send(json.dumps({
            "type": "session.update",
            "session": {"voice": self.voice, "streaming_mode": "responsive", "response_format": "pcm"},
        }))
        self.receiver = asyncio.create_task(self._receive())
        return self

    async def _receive(self):
        # Voxtral drops the socket without a close frame after input_text.end: that is the normal end.
        try:
            async for raw in self.ws:
                message = json.loads(raw)
                if message["type"] == "speech.audio.delta":
                    await self.on_audio(base64.b64decode(message["audio_data"]))
                elif message["type"] == "error":
                    raise RuntimeError(message["error"])
        except websockets.ConnectionClosedError:
            pass

    async def say(self, text: str):
        text = text.replace("aiön", "aïone").replace("Aiön", "Aïone")
        charge(len(text) * TTS_USD_PER_CHAR)
        await self.ws.send(json.dumps({"type": "input_text.append", "text": text}))

    async def flush(self):
        await self.ws.send(json.dumps({"type": "input_text.flush"}))

    async def __aexit__(self, *exc):
        await self.ws.send(json.dumps({"type": "input_text.end"}))
        await self.receiver


GRADIUM_URL = "wss://api.gradium.ai/api/speech/tts"


class GradiumSpeech:
    """Same interface as SpeechStream, so the frontend keeps receiving float32 mono 24 kHz PCM."""

    def __init__(self, on_audio: Callable[[bytes], Awaitable[None]], voice: str = config.GRADIUM_VOICE, lang: str = "fr"):
        self.on_audio = on_audio
        self.voice = voice
        self.aion = "aïe-onne" if lang == "fr" else "eye-on"  # spelled so the TTS says the brand name right
        self.ws = None
        self.receiver = None

    async def __aenter__(self):
        self.ws = await websockets.connect(GRADIUM_URL, additional_headers={"x-api-key": config.GRADIUM_API_KEY})
        await self.ws.send(json.dumps({"type": "setup", "voice_id": self.voice, "model_name": "default", "output_format": "pcm_24000", "json_config": {"padding_bonus": -2.0}}))
        ready = json.loads(await self.ws.recv())
        if ready["type"] == "error":
            raise RuntimeError(ready["message"])
        self.receiver = asyncio.create_task(self._receive())
        return self

    async def _receive(self):
        async for raw in self.ws:
            message = json.loads(raw)
            if message["type"] == "audio":
                pcm16 = np.frombuffer(base64.b64decode(message["audio"]), dtype=np.int16)
                await self.on_audio((pcm16.astype(np.float32) / 32768).tobytes())
            elif message["type"] == "error":
                raise RuntimeError(message["message"])
            elif message["type"] == "end_of_stream":
                break

    async def say(self, text: str):
        text = text.replace("aiön", self.aion).replace("Aiön", self.aion.capitalize()).strip()
        if text:
            await self.ws.send(json.dumps({"type": "text", "text": text}))

    async def flush(self):
        await self.ws.send(json.dumps({"type": "text", "text": "<flush>"}))

    async def __aexit__(self, *exc):
        await self.ws.send(json.dumps({"type": "end_of_stream"}))
        await self.receiver
        await self.ws.close()


def speech(on_audio: Callable[[bytes], Awaitable[None]], mistral_voice: str = config.MISTRAL_TTS_VOICE, lang: str = "fr"):
    if config.GRADIUM_API_KEY:
        return GradiumSpeech(on_audio, voice=config.GRADIUM_VOICES[lang], lang=lang)
    return SpeechStream(on_audio, voice=mistral_voice)
