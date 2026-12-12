import json

import pandas as pd

from .trajectory import analyze


def test_trajectory():
    labs = pd.DataFrame({"date": pd.date_range("2017", periods=8, freq="YS"),
                         "egfr": [100, 95, 90, 85, 80, 75, 70, 65]})
    result = analyze(labs, "F")
    json.dumps(result, allow_nan=False)
    alert, = result["alerts"]
    assert alert["severity"] == "forte"
    assert alert["first_detectable"] == "2019-01-01"
    assert abs((pd.Timestamp(alert["projected_stage3"]) - pd.Timestamp("2025-01-01")).days) <= 1
    assert analyze(labs, "F", "2018-01-01") == analyze(labs.iloc[:2], "F")
    for size in (1, 2):
        labs["egfr"] = list(range(100, 92, -1))
        labs.loc[8-size:, "egfr"] -= 18
        result = analyze(labs, "M", params={"h": 2})
        assert result["markers"]["egfr"]["pattern"] == "saut_recent"
        alert, = result["alerts"]
        assert alert["pattern"] == "saut_recent"
        assert alert["severity"] == "modérée"


if __name__ == "__main__":
    test_trajectory()
