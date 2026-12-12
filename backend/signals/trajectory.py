from datetime import timedelta

import numpy as np
import pandas as pd
from scipy.stats import theilslopes

from .clinical import LAB_RANGES

DEFAULT_PARAMS = dict(slope_threshold=-3.25, ci_threshold=-2.5, h=8,
                      glucose_threshold=1.5, tyg_threshold=.05,
                      alt_threshold=2.5, fib4_threshold=0.)
CV = dict(creatinine=.06, egfr=.072, alt=.08, ast=.08, platelets=.06,
          glucose=.05, tg=.1, hdl=.06, sbp=.05, fib4=.11, tyg=.013)


def fit(y, t):
    if len(y) < 2:
        return None, None, None, None
    return tuple(map(float, theilslopes(y, t, alpha=.9, method="joint")))


def stats(y, t, name):
    initial = y[:3]
    baseline = float(np.median(initial))
    scale = max(1.4826 * np.median(abs(initial - baseline)), CV[name] * baseline)
    direction = -1 if name in ("egfr", "platelets", "hdl") else 1
    score = 0.
    for value in y[3:]:
        score = max(0., score + direction * (value - baseline) / scale - .5)
    slope, intercept, lo, hi = fit(y, t)
    return dict(baseline=baseline, slope=slope, slope_ci=[lo, hi],
                intercept=intercept, cusum=float(score))


def renal_history(y, t):
    history = []
    for n in range(1, len(y) + 1):
        row = stats(y[:n], t[:n], "egfr")
        row["previous"] = history[-1]["slope"] if history else None
        row["jump"] = False
        for size in (1, 2):
            if n - size < 2:
                continue
            prior = history[-size]
            expected = prior["intercept"] + prior["slope"] * t[n-size:n]
            if prior["slope"] > -2.5 and np.all(y[n-size:n] < expected * .88):
                row["jump"] = True
        history.append(row)
    return history


def renal_trigger(row, params):
    return ((row["slope"] <= params["slope_threshold"]
             and row["slope_ci"][1] < params["ci_threshold"])
            or row["cusum"] > params["h"])


def persistent_rise(rows, first_threshold, second_threshold):
    return len(rows) >= 2 and all(a > first_threshold and b > second_threshold for a, b in rows[-2:])


def analyze(labs: pd.DataFrame, sex, as_of=None, params=DEFAULT_PARAMS) -> dict:
    params = DEFAULT_PARAMS | params
    frame = labs.assign(date=pd.to_datetime(labs.date)).sort_values("date")
    if as_of is not None:
        frame = frame[frame.date <= pd.Timestamp(as_of)]
    dates = frame.date.dt.strftime("%Y-%m-%d").tolist()
    if not dates:
        return {"markers": {}, "alerts": []}
    t = (frame.date - frame.date.iloc[0]).dt.days.to_numpy() / 365.25
    values = {k: frame[k].to_numpy(float) for k in CV if k in frame}
    histories = {}
    markers = {}
    for k, y in values.items():
        key = f"creatinine_{sex}" if k == "creatinine" else k
        if k == "egfr":
            rows = renal_history(y, t)
            if rows[-1]["jump"]:
                rows[-1]["pattern"] = "saut_recent"
        elif k in ("alt", "fib4", "glucose", "tyg"):
            rows = [stats(y[:n], t[:n], k) for n in range(1, len(t)+1)]
        else:
            rows = [stats(y, t, k)]
        histories[k] = rows
        markers[k] = {**rows[-1], "range": list(LAB_RANGES[key][:2]),
                      "points": [dict(date=d, value=float(v)) for d, v in zip(dates, y)]}

    liver = []
    glycemia = []
    alerts = {}
    for i in range(2, len(t)):
        def record(radar, reason, strong=False, jump=False, projection=None):
            first = alerts.get(radar, {}).get("first_detectable", dates[i])
            alerts[radar] = dict(radar=radar, severity="forte" if strong else "modérée",
                                 pattern="saut_recent" if jump else "declin_progressif",
                                 first_detectable=first, projected_stage3=projection, reason=reason)

        if "egfr" in histories:
            row = histories["egfr"][i]
            if renal_trigger(row, params):
                slope = row["slope"]
                jump = row["jump"]
                strong = not jump and row["previous"] <= params["slope_threshold"] and slope <= params["slope_threshold"]
                projection = None
                if slope < 0:
                    days = round(365.25 * (60 - row["intercept"]) / slope)
                    if 0 <= days < 36525:
                        projection = (frame.date.iloc[0].date() + timedelta(days=days)).isoformat()
                reason = f"DFG estimé à {values['egfr'][i]:.1f}, pente de {slope:+.1f} mL/min/1,73 m²/an."
                record("rein", reason, strong, jump, projection)
        if i >= 4 and "alt" in histories and "fib4" in histories:
            alt = histories["alt"][i]["slope"]
            fib = histories["fib4"][i]["slope"]
            liver.append((alt, fib))
            if persistent_rise(liver, params["alt_threshold"], params["fib4_threshold"]):
                record("foie", f"ALAT {alt:+.1f} U/L/an et FIB-4 {fib:+.3f}/an.")
        if i >= 4 and "glucose" in histories and "tyg" in histories:
            glucose = histories["glucose"][i]["slope"]
            tyg = histories["tyg"][i]["slope"]
            glycemia.append((glucose, tyg))
            if persistent_rise(glycemia, params["glucose_threshold"], params["tyg_threshold"]):
                record("glycemie", f"Glycémie {glucose:+.1f} mg/dL/an et TyG {tyg:+.3f}/an.")
    return {"markers": markers, "alerts": list(alerts.values())}
