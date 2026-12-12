import asyncio
import base64
import json

from mistralai.client import Mistral

from backend import config
from backend.budget import OCR_USD_PER_PAGE, charge, charge_chat, check, text_of

ANALYTES = ["creatinine", "alt", "ast", "platelets", "glucose", "tg", "hdl"]

# The LLM copies value + unit as printed; unit conversion stays deterministic in Python.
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

PROMPT = """Voici le texte d'un compte rendu de biologie médicale. Extrais les résultats DU PRÉLÈVEMENT (pas la colonne antériorité, pas les valeurs de référence) :
creatinine (créatinine sanguine), alt (ALAT / ALT / TGP), ast (ASAT / AST / TGO), platelets (plaquettes), glucose (glycémie à jeun), tg (triglycérides), hdl (HDL-cholestérol).
Attention : l'ordre des colonnes varie selon le laboratoire, lis l'en-tête du tableau pour savoir quelle colonne est le résultat.
Recopie la valeur (point décimal) et l'unité exactement comme imprimée. Si une analyse est absente, value et unit valent null.

"""

client = Mistral(api_key=config.MISTRAL_API_KEY)


def to_canonical(analyte: str, value: float | None, unit: str | None) -> float | None:
    if value is None or unit is None:
        return None
    factor = TO_CANONICAL[analyte].get(unit.strip().lower().replace(" ", ""))
    return None if factor is None else round(value * factor, 3)


async def extract_pdf(pdf: bytes) -> dict:
    check()
    ocr = await client.ocr.process_async(
        model=config.MISTRAL_OCR_MODEL,
        document={"type": "document_url", "document_url": "data:application/pdf;base64," + base64.standard_b64encode(pdf).decode()},
        table_format="markdown",
    )
    charge(len(ocr.pages) * OCR_USD_PER_PAGE)
    text = "\n\n".join(page.markdown + "".join(f"\n{t.content}" for t in (page.tables or [])) for page in ocr.pages)
    response = await client.chat.complete_async(
        model=config.MISTRAL_CHAT_MODEL,
        messages=[{"role": "user", "content": PROMPT + text}],
        response_format={"type": "json_schema", "json_schema": {"name": "bilan", "schema": SCHEMA, "strict": True}},
        temperature=0,
    )
    charge_chat(response.usage)
    raw = json.loads(text_of(response.choices[0].message.content))
    return {
        "date": raw["date_prelevement"],
        "birth_date": raw["date_naissance"],
        "sex": raw["sexe"],
        "raw": raw,
        "values": {a: to_canonical(a, raw[a]["value"], raw[a]["unit"]) for a in ANALYTES},
    }


async def extract_many(pdfs: list[bytes]) -> list[dict]:
    limit = asyncio.Semaphore(4)

    async def one(pdf):
        async with limit:
            return await extract_pdf(pdf)

    return await asyncio.gather(*(one(p) for p in pdfs))
