import json
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd

from backend.data.nhanes import OUT
from backend.signals.trajectory import DEFAULT_PARAMS, analyze, renal_history, renal_trigger


def tune(dev, groups):
    histories = {}
    for pid in dev.index:
        g = groups[pid]
        t = (g.date - g.date.iloc[0]).dt.days.to_numpy() / 365.25
        histories[pid] = renal_history(g.egfr.to_numpy(), t)[2:]
    positives = set(dev.index[dev.scenario == "rapid_ckd"])
    best = (-1, -1)
    for slope, ci, h in product(np.arange(-2.5, -7, -.25), np.arange(1, -8, -.5),
                                (4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 30)):
        params = dict(DEFAULT_PARAMS, slope_threshold=float(slope), ci_threshold=float(ci), h=h)
        hits = {pid for pid, rows in histories.items() if any(renal_trigger(r, params) for r in rows)}
        tp = len(hits & positives)
        precision = tp / max(1, len(hits))
        if precision >= .8 and (tp, precision) > best:
            best = tp, precision
            chosen = params
    return chosen


def evaluate(test, groups, params):
    detected = {name: {} for name in ("rein", "naif", "foie", "glycemie")}
    crossings = {}
    for pid, patient in test.iterrows():
        g = groups[pid]
        if patient.scenario == "rapid_ckd":
            years = (60 - patient.true_egfr0) / patient.true_egfr_slope
            crossings[pid] = g.date.iloc[0] + pd.Timedelta(days=365.25 * years)
        for lab in g.itertuples():
            if lab.egfr < 60:
                detected["naif"].setdefault(pid, lab.date)
            for alert in analyze(g, patient.sex, as_of=lab.date, params=params)["alerts"]:
                detected[alert["radar"]].setdefault(pid, lab.date)

    results = {}
    for radar, target in zip(detected, ("rapid_ckd", "rapid_ckd", "masld", "prediabetes")):
        actual = set(test.index[test.scenario == target])
        hits = detected[radar]
        tp = actual.intersection(hits)
        metrics = dict(tp=len(tp), fp=len(hits)-len(tp), fn=len(actual)-len(tp),
                       precision=len(tp)/max(1, len(hits)), recall=len(tp)/len(actual))
        if target == "rapid_ckd":
            leads = [(crossings[p] - hits[p]) / pd.Timedelta(days=365.25) for p in tp]
            metrics.update(fp_creatine=len(set(test.index[test.scenario == "creatine_confounder"]).intersection(hits)),
                           median_lead_years=float(np.median(leads)) if leads else None)
        results[radar] = metrics
    return results


def main():
    patients = pd.read_csv(OUT / "patients.csv", index_col="patient_id").drop("P-HERO")
    split = patients.sample(frac=1, random_state=42)
    groups = dict(iter(pd.read_csv(OUT / "labs.csv", parse_dates=["date"]).sort_values("date").groupby("patient_id")))
    mid = len(split) // 2
    params = tune(split.iloc[:mid], groups)
    results = evaluate(split.iloc[mid:], groups, params)
    output = dict(seed=42, test_size=len(split)-mid, params=params, results=results)
    Path(__file__).with_name("results.json").write_text(json.dumps(output, indent=2, allow_nan=False) + "\n")
    print(params)
    print(pd.DataFrame(results).T.round(4).to_string(na_rep="—"))


if __name__ == "__main__":
    main()
