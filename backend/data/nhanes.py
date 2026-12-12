from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent
OUT = ROOT / "out"
TABLES = {
    "DEMO": {"RIDAGEYR": "age", "RIAGENDR": "female"},
    "BIOPRO": {"LBXSCR": "creatinine", "LBXSATSI": "alt", "LBXSASSI": "ast",
               "LBXSGL": "glucose", "LBXSTR": "tg"},
    "CBC": {"LBXPLTSI": "platelets"},
    "HDL": {"LBDHDD": "hdl"},
    "BPX": {"BPXSY1": "sbp"},
}


def load_baselines() -> pd.DataFrame:
    cache = OUT / "nhanes_baselines.csv"
    if cache.exists():
        return pd.read_csv(cache)
    data = None
    for table, columns in TABLES.items():
        raw = pd.read_sas(ROOT / "raw" / f"{table}_J.xpt")
        part = raw[["SEQN", *columns]].rename(columns=columns)
        data = part if data is None else data.merge(part, on="SEQN", validate="1:1")
    data = data[data.age.between(40, 70)].dropna().copy()
    data["female"] = data.female == 2
    OUT.mkdir(exist_ok=True)
    data.to_csv(cache, index=False)
    return data
