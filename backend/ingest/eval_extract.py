import asyncio
import json
import time

from backend import config
from backend.ingest.extract import ANALYTES, extract_many

PDFS = config.DATA_OUT / "pdfs"
TRUTH_KEYS = {
    "creatinine": "creatinine_mg_dl", "alt": "alt", "ast": "ast", "platelets": "platelets",
    "glucose": "glucose_mg_dl", "tg": "tg_mg_dl", "hdl": "hdl_mg_dl",
}
TOLERANCE = 0.02


async def main():
    truth = json.loads((PDFS / "ground_truth.json").read_text())
    started = time.perf_counter()
    results = await extract_many([(PDFS / t["file"]).read_bytes() for t in truth])
    elapsed = time.perf_counter() - started

    correct = total = 0
    errors = []
    for t, r in zip(truth, results):
        checks = [(a, r["values"][a], t["values"][TRUTH_KEYS[a]]) for a in ANALYTES]
        checks += [("date", r["date"], t["date"]), ("birth_date", r["birth_date"], t["birth_date"]), ("sex", r["sex"], t["sex"])]
        for name, got, expected in checks:
            total += 1
            ok = got == expected if isinstance(expected, str) else got is not None and abs(got - expected) <= TOLERANCE * abs(expected)
            correct += ok
            if not ok:
                errors.append(f"{t['file']} {name}: got {got} expected {expected} (raw {r['raw'].get(name)})")

    print(f"{len(truth)} PDF en {elapsed:.1f}s — {correct}/{total} champs corrects ({correct / total:.1%})")
    for e in errors[:20]:
        print("  ✗", e)


if __name__ == "__main__":
    asyncio.run(main())
