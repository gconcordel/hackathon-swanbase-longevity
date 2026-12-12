import json

from backend import config

# Conservative estimates (USD): TTS published at $0.016 / 1k chars; STT priced pessimistically per call.
TTS_USD_PER_CHAR = 0.016 / 1000
STT_USD_PER_CALL = 0.01
OCR_USD_PER_PAGE = 0.002
CHAT_USD_PER_INPUT_TOKEN = 2 / 1_000_000
CHAT_USD_PER_OUTPUT_TOKEN = 6 / 1_000_000
LEDGER = config.ROOT / ".mistral_spend.json"


class BudgetExceeded(RuntimeError):
    pass


def spent() -> float:
    return json.loads(LEDGER.read_text())["usd"] if LEDGER.exists() else 0.0


def check():
    if spent() >= config.MISTRAL_BUDGET_USD:
        raise BudgetExceeded(f"Budget Mistral atteint ({spent():.2f} $ / {config.MISTRAL_BUDGET_USD} $)")


def charge_chat(usage):
    if usage:
        charge(usage.prompt_tokens * CHAT_USD_PER_INPUT_TOKEN + usage.completion_tokens * CHAT_USD_PER_OUTPUT_TOKEN)


def charge(usd: float):
    total = spent() + usd
    if total > config.MISTRAL_BUDGET_USD:
        raise BudgetExceeded(f"Budget Mistral atteint ({total:.2f} $ / {config.MISTRAL_BUDGET_USD} $)")
    LEDGER.write_text(json.dumps({"usd": round(total, 4)}))


def text_of(content) -> str:
    if isinstance(content, str):
        return content
    return "".join(getattr(c, "text", "") or "" for c in content or [] if getattr(c, "type", "text") == "text")
