"""Check the offline parts library against the numeric datasheet snapshot."""
import csv
import json
import re
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# count, test frequency (kHz), maximum ambient at Irms, max operating voltage, saturation drop percentages
SERIES = {
    "AE613PMM": (10, 100, 125, None, (20,)),
    "AE611PYA": (13, 100, 105, None, (30,)),
    "AE541PYA": (13, 100, 105, None, (30,)),
    "AE526PGA": (20, 1000, 105, 80, (10, 20, 30)),
}


def check():
    db = json.loads((ROOT / "coilcraft.json").read_text(encoding="utf8"), parse_float=Decimal)
    with (ROOT / "coilcraft.csv").open(encoding="utf8", newline="") as f:
        csv_rows = list(csv.DictReader(f))
    refs = {row["id"]: row for row in csv_rows}
    assert len(refs) == len(csv_rows) == 56
    assert sorted(s["id"] for s in db["series"]) == sorted(SERIES)
    quantities = 0
    for series in db["series"]:
        name = series["id"]
        n, frequency, ambient, voltage, drops = SERIES[name]
        assert len(series["parts"]) == n
        assert series["test_kHz"] == frequency
        assert series["ambientMin_C"] == -55
        assert series["ambientMaxAtIrms_C"] == ambient
        assert series["maxPart_C"] == 155
        assert series["voltageMax_V"] == voltage
        assert series["url"].endswith("/" + name.lower() + "/")
        assert series["pdf"].endswith("/" + name.lower() + ".pdf")
        for part in series["parts"]:
            mpn = part["id"]
            ref = refs.pop(mpn)
            assert ref.pop("series") == name
            assert set(ref) == set(part)
            for key, raw in ref.items():
                if key == "id":
                    continue
                expected = Decimal(raw) if raw else None
                assert part[key] == expected, (mpn, key, part[key], expected)
                if raw and key != "tolerancePct":
                    assert expected > 0
                    quantities += 1
            m = re.fullmatch(name + r"(\d\d)(\d)MSZ", mpn)
            assert m, mpn
            assert part["uH"] * 1000 == int(m[1]) * 10 ** int(m[2])
            assert part["tolerancePct"] == 20
            assert part["dcrTyp_mOhm"] <= part["dcrMax_mOhm"]
            isat = {p: part[f"isat{p}_A"] for p in (10, 20, 30) if part[f"isat{p}_A"] is not None}
            assert tuple(isat) == drops
            assert list(isat.values()) == sorted(set(isat.values()))
            if name == "AE613PMM":
                assert part["irmsRef_A"] == 56
                assert part["irms20_A"] is part["irms30_A"] is part["irms40_A"] is None
                assert part["srfMin_MHz"] is part["srfTyp_MHz"] is None
                assert part["srfRef_MHz"] > 0
            else:
                assert part["irmsRef_A"] is part["irms30_A"] is part["srfRef_MHz"] is None
                assert part["irms20_A"] < part["irms40_A"]
                assert part["srfMin_MHz"] <= part["srfTyp_MHz"]
        print(f"PASS {name} | {n} part numbers")
    assert not refs and quantities == 468
    print("PASS 56 rows, 468 electrical values, tolerance, metadata and drop criteria")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without Python optimization to enable assertions.")
    check()
