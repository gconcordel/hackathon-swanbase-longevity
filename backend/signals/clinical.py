from math import log, sqrt


def _coefficients(age, female):
    k, a = (0.7, -0.241) if female else (0.9, -0.302)
    return k, a, 142 * 0.9938**age * (1.012 if female else 1)


def egfr_ckd_epi_2021(scr_mg_dl, age, female) -> float:
    k, a, factor = _coefficients(age, female)
    ratio = scr_mg_dl / k
    return factor * min(ratio, 1)**a * max(ratio, 1)**-1.2


def creatinine_from_egfr(egfr, age, female):
    k, a, factor = _coefficients(age, female)
    return k * (egfr / factor)**(1 / (a if egfr > factor else -1.2))


def fib4(age, ast, alt, platelets):
    return age * ast / (platelets * sqrt(alt))


def tyg(tg_mg_dl, glucose_mg_dl):
    return log(tg_mg_dl * glucose_mg_dl / 2)


LAB_RANGES = {
    "egfr": (60, None, "mL/min/1.73m²"),
    "creatinine_F": (0.5, 1.0, "mg/dL"),
    "creatinine_M": (0.7, 1.2, "mg/dL"),
    "alt": (None, 40, "U/L"),
    "ast": (None, 40, "U/L"),
    "platelets": (150, 400, "10⁹/L"),
    "glucose": (70, 99, "mg/dL"),
    "tg": (None, 150, "mg/dL"),
    "hdl": (40, None, "mg/dL"),
    "sbp": (None, 130, "mmHg"),
    "fib4": (None, 1.3, ""),
    "tyg": (None, 8.8, ""),
}
