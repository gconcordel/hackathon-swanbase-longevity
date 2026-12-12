from math import isclose

from .clinical import creatinine_from_egfr, egfr_ckd_epi_2021, fib4


def test_clinical():
    assert abs(egfr_ckd_epi_2021(1, 50, False) - 91.7) < 0.5
    for female in (True, False):
        for scr in (0.4, 0.7, 0.9, 1.3, 2):
            gfr = egfr_ckd_epi_2021(scr, 55, female)
            assert isclose(creatinine_from_egfr(gfr, 55, female), scr)
    assert fib4(50, 30, 25, 200) == 1.5


if __name__ == "__main__":
    test_clinical()
