import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

MISTRAL_API_KEY = os.getenv("MISTRAL_API_KEY", "")

MISTRAL_CHAT_MODEL = "mistral-medium-latest"
# Smaller model for the live call: lower latency between turns.
MISTRAL_CALL_MODEL = "mistral-small-latest"
MISTRAL_OCR_MODEL = "mistral-ocr-latest"

MISTRAL_STT_MODEL = "voxtral-mini-transcribe-3"
MISTRAL_TTS_MODEL = "voxtral-mini-tts-3-0"
MISTRAL_TTS_VOICE = "voice_592"
# Hard local cap, well under the 40 EUR of prepaid Mistral credits.
MISTRAL_BUDGET_USD = 30.0

# Gradium free plan (no card): 1,500 characters per TTS session, so one session per agent turn.
GRADIUM_API_KEY = os.getenv("GRADIUM_API_KEY", "")
GRADIUM_VOICE = "0fvH6XAKvA748v2v"  # Tiphaine, French flagship voice
GRADIUM_VOICES = {"fr": GRADIUM_VOICE, "en": "4E45q0XDPBKgotfA"}  # Laurel, soft and patient English voice made for support calls
SEED = 42

DATA_OUT = ROOT / "backend" / "data" / "out"

# Demo flags: incomplete features stay off so the live demo cannot crash on them.
WEARABLES = False
LIVE_PHOTO_CAPTURE = False
OUTBOUND_CALL = False
