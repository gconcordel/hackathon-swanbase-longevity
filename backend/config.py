import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
MISTRAL_API_KEY = os.getenv("MISTRAL_API_KEY", "")

CLAUDE_MODEL = "claude-sonnet-5-5"
SEED = 42

DATA_OUT = ROOT / "backend" / "data" / "out"

# Demo flags: incomplete features stay off so the live demo cannot crash on them.
WEARABLES = False
LIVE_PHOTO_CAPTURE = False
OUTBOUND_CALL = False
