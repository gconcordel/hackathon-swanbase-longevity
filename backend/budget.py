import json

from backend import config

# Conservative estimates (USD): TTS published at $0.016 / 1k chars; STT priced pessimistically per call.
TTS_USD_PER_CHAR = 0.016 / 1000
STT_USD_PER_CALL = 0.01
LEDGER = config.ROOT / ".mistral_spend.json"


class BudgetExceeded(RuntimeError):
    pass


def spent() -> float:
    return json.loads(LEDGER.read_text())["usd"] if LEDGER.exists() else 0.0


def charge(usd: float):
    total = spent() + usd
    if total > config.MISTRAL_BUDGET_USD:
        raise BudgetExceeded(f"Budget Mistral atteint ({total:.2f} $ / {config.MISTRAL_BUDGET_USD} $)")
    LEDGER.write_text(json.dumps({"usd": round(total, 4)}))
