import asyncio
import base64
import json

import anthropic

from backend import config

ANALYTES = ["creatinine", "alt", "ast", "platelets", "glucose", "tg", "hdl"]

# Claude reads value + unit as printed; unit conversion stays deterministic in Python.
TO_CANONICAL = {
    "creatinine": {"mg/dl": 1, "µmol/l": 1 / 88.4, "umol/l": 1 / 88.4, "μmol/l": 1 / 88.4},
    "glucose": {"mg/dl": 1, "g/l": 100, "mmol/l": 18.016},
    "tg": {"mg/dl": 1, "g/l": 100, "mmol/l": 88.57},
    "hdl": {"mg/dl": 1, "g/l": 100, "mmol/l": 38.67},
    "alt": {"ui/l": 1, "u/l": 1},
    "ast": {"ui/l": 1, "u/l": 1},
    "platelets": {"g/l": 1, "10^9/l": 1, "giga/l": 1, "/mm3": 1 / 1000},
}

MEASURE = {
    "type": "object",
    "properties": {"value": {"type": ["number", "null"]}, "unit": {"type": ["string", "null"]}},
    "required": ["value", "unit"],
    "additionalProperties": False,
}
SCHEMA = {
    "type": "object",
    "properties": {
        "date_prelevement": {"type": "string", "description": "YYYY-MM-DD"},
        "date_naissance": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
        "sexe": {"type": ["string", "null"], "enum": ["F", "M", None]},
        **{name: MEASURE for name in ANALYTES},
    },
    "required": ["date_prelevement", "date_naissance", "sexe", *ANALYTES],
    "additionalProperties": False,
}

PROMPT = """Extrais de ce compte rendu de biologie médicale les résultats du prélèvement (pas les antériorités ni les valeurs de référence) :
creatinine (créatinine sanguine), alt (ALAT / ALT / TGP), ast (ASAT / AST / TGO), platelets (plaquettes), glucose (glycémie à jeun), tg (triglycérides), hdl (HDL-cholestérol).
Recopie la valeur numérique (point décimal) et l'unité exactement comme imprimée. Si une analyse est absente, value et unit valent null."""

client = anthropic.AsyncAnthropic(api_key=config.ANTHROPIC_API_KEY or None)


def to_canonical(analyte: str, value: float | None, unit: str | None) -> float | None:
    if value is None or unit is None:
        return None
    factor = TO_CANONICAL[analyte].get(unit.strip().lower().replace(" ", ""))
    return None if factor is None else round(value * factor, 3)


async def extract_pdf(pdf: bytes) -> dict:
    response = await client.messages.create(
        model=config.CLAUDE_MODEL,
        max_tokens=2000,
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{
            "role": "user",
            "content": [
                {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": base64.standard_b64encode(pdf).decode()}},
                {"type": "text", "text": PROMPT},
            ],
        }],
    )
    raw = json.loads(next(b.text for b in response.content if b.type == "text"))
    return {
        "date": raw["date_prelevement"],
        "birth_date": raw["date_naissance"],
        "sex": raw["sexe"],
        "raw": raw,
        "values": {a: to_canonical(a, raw[a]["value"], raw[a]["unit"]) for a in ANALYTES},
    }


async def extract_many(pdfs: list[bytes]) -> list[dict]:
    return await asyncio.gather(*(extract_pdf(p) for p in pdfs))
