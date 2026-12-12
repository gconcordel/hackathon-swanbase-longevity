import numpy as np
import pandas as pd

from backend.signals.clinical import creatinine_from_egfr, egfr_ckd_epi_2021, fib4, tyg
from .nhanes import OUT, load_baselines

COUNTS = {"healthy": 120, "rapid_ckd": 60, "masld": 45,
          "prediabetes": 45, "creatine_confounder": 30}
DRIFTS = {
    "rapid_ckd": {"sbp": (1, 3)},
    "masld": {"alt": (3, 6), "ast": (1.5, 3), "platelets": (-8, -4), "tg": (5, 10)},
    "prediabetes": {"glucose": (2, 4), "tg": (8, 15), "hdl": (-1, -0.5)},
}
CV = dict(alt=.08, ast=.08, platelets=.06, glucose=.05, tg=.1, hdl=.06, sbp=.05)


def schedule(rng):
    while True:
        gaps = rng.integers(9, 16, rng.integers(6, 9))
        if 84 <= gaps.sum() <= 96:
            return [pd.Timestamp("2017-01-01") + pd.DateOffset(months=int(m))
                    for m in np.r_[0, gaps.cumsum()]]


def generate():
    rng = np.random.default_rng(42)
    pool = load_baselines()
    pool["egfr"] = [egfr_ckd_epi_2021(r.creatinine, r.age, r.female)
                    for r in pool.itertuples()]
    pool = pool.query("egfr >= 75 and glucose < 100")
    women = pool.query("female and age == 52")
    hero = (women.egfr - 102).abs().idxmin()
    sample = pool.drop(hero).sample(300, random_state=42)
    scenarios = rng.permutation(np.repeat(list(COUNTS), list(COUNTS.values())))
    patients, labs = [], []
    for i, (r, scenario) in enumerate(zip(
            pd.concat([sample, pool.loc[[hero]]]).itertuples(), [*scenarios, "hero"])):
        special = scenario == "hero"
        pid = "P-HERO" if special else f"P-{i+1:03}"
        dates = pd.date_range("2018-01-01", periods=8, freq="YS") if special else schedule(rng)
        slope = rng.uniform(-6, -3) if scenario == "rapid_ckd" else rng.normal(-1, .3)
        drift = {k: rng.uniform(*v) for k, v in DRIFTS.get(scenario, {}).items()}
        count, multiplier, note = 0, 1, ""
        if scenario == "creatine_confounder":
            count, multiplier = rng.integers(1, 3), rng.uniform(1.15, 1.25)
        if special:
            slope, count, multiplier = -4.8, 1, 1.04
            note = "Prise de créatine depuis 2024."
        patients.append(dict(patient_id=pid, sex="F" if r.female else "M", age0=r.age,
                             scenario=scenario, true_egfr_slope=slope, true_egfr0=r.egfr,
                             seqn=int(r.SEQN), context_note=note))
        for j, date in enumerate(dates):
            years = (date - dates[0]).days / 365.25
            age = round(r.age + years, 4)
            scr = r.creatinine
            values = {k: getattr(r, k) for k in CV}
            if j:
                scr = creatinine_from_egfr(r.egfr + slope * years, age, r.female)
                if j >= len(dates) - count:
                    scr *= multiplier
                noise = [0, .02, -.03, .01, -.01, .025, -.02, .01][j] if special else rng.normal(0, .06)
                scr = round(scr * (1 + noise), 2)
                for k, cv in CV.items():
                    values[k] = round(max(1, values[k] + drift.get(k, 0) * years)
                                      * rng.normal(1, cv), 1)
                if special:
                    values["glucose"] = round(r.glucose + j * (98 - r.glucose) / 7, 1)
            gfr = egfr_ckd_epi_2021(scr, age, r.female)
            labs.append(dict(patient_id=pid, date=date.date(), age=age, creatinine=scr,
                             egfr=round(gfr, 3), **values,
                             fib4=round(fib4(age, values["ast"], values["alt"], values["platelets"]), 4),
                             tyg=round(tyg(values["tg"], values["glucose"]), 4)))
    pd.DataFrame(patients).to_csv(OUT / "patients.csv", index=False)
    pd.DataFrame(labs).to_csv(OUT / "labs.csv", index=False)


if __name__ == "__main__":
    generate()
