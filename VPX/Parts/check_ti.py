"""Audit both standalone TI KiCad XML exports against the pin table, BOM and Studio inputs.

Source: Texas Instruments SLVSH61E, TPS7H4104-SP, Rev E
https://www.ti.com/lit/ds/symlink/tps7h4104-sp.pdf
Run with Python 3.9+ after exporting KiCad XML. Only TI_connections.csv is written.
PASS covers local logical connectivity and fitted values. It cannot check placement,
external wiring, actual logic levels, thermal pad solder, or switching waveforms.
"""
import csv
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

if not __debug__:
    raise SystemExit("Run without -O to enable all the checks")
HERE = Path(__file__).resolve().parent
HW = HERE.parent / "Hardware"
TI = "SLVSH61E "
CFG = {c["id"][-3:]: c for c in json.loads((HERE.parent / "Calculations/configs.json").read_text())}
with (HW / "BOM.csv").open(encoding="utf-8-sig", newline="") as source:
    BOM = list(csv.DictReader(source))

# Table 5-1, TPS7H4104 column. Pin 65 is KiCad's exposed-pad land number.
# Each tuple comprises PWRGD, EN, VSNS, SS_TR, COMP, RSC and first SW pin.
CH = {1: (1, 2, 3, 4, 5, 6, 59), 2: (16, 15, 14, 13, 12, 11, 19),
      3: (33, 34, 35, 36, 37, 38, 27), 4: (48, 47, 46, 45, 44, 43, 51)}
GROUPS = {"U1": {"1V8": (1, 2, 4, 3)}, "U2": {"1V0": (1, 4), "0V9": (2, 3)}}
CLOCK = {"U1": "CLK_1V8", "U2": "CLK_0V9_1V0"}
BASE = {"1V8": 110, "1V0": 220, "0V9": 230}
ENABLE = {"1V8": "R112", "1V0": "R222", "0V9": "R221"}
BANK = {"1V8": ((114, 115), (117, 118)), "1V0": ((224, 225), (226, 227)),
        "0V9": ((234, 235), (237, 238))}
MLCC = "C3225X7R1E106K250AC"
VDD = "6V_IBC"
G = "GND"


def numeric(v):
    v = v.removesuffix("H")
    factors = {"k":1e3, "u":1e-6, "n":1e-9, "p":1e-12}
    return float(v[:-1]) * factors[v[-1]] if v[-1] in factors else float(v)


def audit(u):
    (path,) = (HW / u).glob("*.xml")
    xml = ET.parse(path)
    assert Path(xml.findtext("design/source")).name == path.with_suffix(".kicad_sch").name
    components = xml.findall("components/comp")
    bom = [r for r in BOM if r["Assembly"] == u]
    parts = {r["Ref"]: r for r in bom}
    assert len(components) == len(bom) == len(parts)
    assert set(parts) == {e.get("ref") for e in components}
    for e in components:
        ref = e.get("ref")
        p = parts[ref]
        assert p["Qty"] == "1" and e.findtext("value") == p["Value"], ref
        for field, key in [("Function","Role"), ("MPN","MPN"), ("Spec","Specification")]:
            assert e.findtext(f'fields/field[@name="{field}"]') == p[key], (ref, key)
    assert parts[u]["Value"] == "TPS7H4104-SP" and parts[u]["MPN"] == "5962R2320801PYE"
    actual, attr, names = {}, {}, set()
    for net in xml.findall("nets/net"):
        label = net.get("name").lstrip("/")
        assert label and label not in names
        names.add(label)
        for node in net.findall("node"):
            k = node.get("ref"), int(node.get("pin"))
            assert k not in actual
            actual[k] = label
            attr[k] = node.get("pinfunction")
    expected = {}

    def pin(ref, num, name, role, clause, note, rail):
        key = ref, num
        assert key not in expected and name, key
        if ref == u:
            assert attr[key] == f"{role}_{num}", (key, role, attr[key])
        expected[key] = name, role, TI + clause, note, rail

    def ic(num, role, name, note, rail="shared", clause="Table 5-1"):
        pin(u, num, name, role, clause, note, rail)

    def passive(ref, left, right, value, note, rail="shared", clause="Table 5-1", mpn=None):
        p = parts[ref]
        assert math.isclose(numeric(p["Value"]), value, rel_tol=1e-9), (ref, p, value)
        if mpn:
            assert p["MPN"] == mpn, (ref, p["MPN"], mpn)
        if rail != "shared":
            assert p["Rail"] == rail
        pin(ref, 1, left, p["Role"], clause, note, rail)
        pin(ref, 2, right, p["Role"], clause, note, rail)

    offset = 100 if u == "U1" else 200
    ic(8, "VIN", VDD, "Local control-supply bypass required")
    for n in (17,18,31,32,49,50,63,64):
        ic(n, "PVIN", VDD, "Route the assigned bypass at its PVIN pair")
    for n in (7,10,39):
        ic(n, "GND", G, "Control return tied to power return")
    for n in (23,24,25,26,55,56,57,58):
        ic(n, "PGND", G, "Power return tied to control return")
    ic(65, "PAD", G, "KiCad 65 represents the thermal land", clause="6.1 and Fig. 9-16")
    passive(f"C{offset+1}", VDD, G, 100e-6, "Shared package input bulk", mpn="T541X107K025AH6720")
    for k, use in enumerate(("VIN 8","PVIN 63/64","PVIN 49/50","PVIN 17/18","PVIN 31/32"), 2):
        ref = f"C{offset+k}"
        assert parts[ref]["Role"] == use
        passive(ref, VDD, G, 10e-6, "Pin proximity needs layout review", mpn=MLCC)
    ic(9, "REFCAP", "REFCAP", "One local 470 nF capacitor only")
    passive(f"C{offset+7}", "REFCAP", G, 470e-9, "Keep local to this IC")
    ic(41, "EN_SEQ", "EN_SEQ", "Open at DC for individually commanded rails", clause="Table 5-1 and 8.3.4.2")
    passive(f"C{offset+8}", "EN_SEQ", G, 470e-9, "Allow EN_SEQ bias settling before enabling")
    ic(40, "SYNC", CLOCK[u], "External 1 MHz clock label only. Connect to Clock S2")
    assert f'(label "{CLOCK[u]}"' in (HERE.parent / "Clocks/KiCad/Clock_S2.kicad_sch").read_text()
    rt = f"Net-({u}-RT)"
    ic(42, "RT", rt, "Local resistor sets the free-running frequency")
    passive(f"R{offset+1}", G, rt, 200e3, "Check the oscillator with SYNC removed")
    for rail, channels in GROUPS[u].items():
        c = CFG[rail]
        assert c["N"] == len(channels) and c["Fs"] == 250000 and c["controller"]["Rosc"] == 200000
        assert c["sync"] and math.isclose(c["Vg"],6.)
        out, en = "V"+rail, "EN_"+rail
        fb, comp, ss, pg = [key+out for key in ("FB_","COMP_","SS_","PG_")]
        for ch in channels:
            good, enable, sense, start, control, slope, sw = CH[ch]
            ic(good, f"PWRGD{ch}", pg, "Grouped open drains with one pull-up to this rail", rail, "Table 5-1 and 9.3")
            ic(enable, f"EN{ch}", en, "External 3.3 V push-pull after supply valid", rail, "8.3.4.1 and 9.3")
            ic(sense, f"VSNS{ch}", fb, "Common load-sense divider for the rail", rail, "Table 5-1 and 9.3")
            ic(start, f"SS_TR{ch}", ss, "One shared soft-start bank per rail", rail, "Table 5-1 and 9.3")
            ic(control, f"COMP{ch}", comp, "Common Type II network for this rail", rail, "Table 5-1 and 9.3")
            ic(slope, f"RSC{ch}", f"RSC{ch}", "Separate slope setting for each channel", rail, "Table 5-1 and 8.3.9.3")
            passive(f"R{offset+1+ch}", G, f"RSC{ch}", c["RSC"], "Per-channel slope resistor", rail, "8.3.9.3")
            for n in range(sw, sw+4):
                ic(n, f"SW{ch}", f"SW{ch}", "Four pins to one dedicated inductor", rail, "Table 5-1 and 9.3")
            passive(f"L{offset+ch}", f"SW{ch}", out, c["L"], "Join phases after their inductors", rail, "Fig. 9-16", c["coil"][0])
        b = BASE[rail]
        passive(ENABLE[rail], en, G, 10e3, "One pull-down per rail. No resistor to VIN", rail, "8.3.4.1")
        passive(f"R{b+3}", out, pg, 10e3, "Check receiver thresholds against this rail", rail, "9.3")
        trim = numeric(parts[f"R{b+5}"]["Value"])
        divider = f"Net-(R{b+5}-Pad2)"
        passive(f"R{b+5}", out, divider, {"1V8":124., "1V0":86.6, "0V9":73.2}[rail], "Upper divider trim", rail, "Fig. 9-16")
        passive(f"R{b+6}", divider, fb, c["Rtop"]-trim, "Series feedback upper", rail, "Fig. 9-16")
        passive(f"R{b+7}", fb, G, c["Rbot"], "Feedback lower", rail, "Fig. 9-16")
        series = f"Net-(C{b+3}-Pad1)"
        passive(f"C{b+2}", comp, G, c["CP"], "COMP shunt pole", rail, "9.3")
        passive(f"R{b+4}", comp, series, c["RS"], "Lead resistance", rail, "9.3")
        passive(f"C{b+3}", series, G, c["CS"], "Series capacitance", rail, "9.3")
        main = 47e-9 if u == "U1" else 24e-9
        passive(f"C{b+1}", ss, G, main, "Shared ramp capacitor", rail, "9.3")
        passive(f"C{b+9}", ss, G, c["Css"]-main, "Parallel trim for summed charge current", rail, "9.3")
        bulk, cer = BANK[rail]
        assert c["nC"] == len(bulk) and c["own"]["ncer"] == len(cer)
        for num in bulk:
            passive(f"C{num}", out, G, c["Cone"], "Positive terminal on rail", rail, "Fig. 9-16", c["poly"][0])
        for num in cer:
            passive(f"C{num}", out, G, 10e-6, "Ceramic bypass on output", rail, "Fig. 9-16", MLCC)

    # Exact endpoint agreement rules out missing pins, cross-rail shorts and extra loads.
    assert {num for ref, num in expected if ref == u} == set(range(1, 66))
    assert set(parts) == {ref for ref, _ in expected}
    assert expected.keys() == actual.keys(), (u, expected.keys() ^ actual.keys())
    rows = []
    for ref, n in sorted(expected, key=lambda k: (k[0] != u, k[0], k[1])):
        target, role, source, note, rail = expected[ref, n]
        found = actual[ref, n]
        assert found == target, (u, ref, n, found, target)
        rows.append(dict(Assembly=u, Rail=rail, Ref=ref, Pin=n, Function=role,
                         Expected_net=target, XML_net=found, Result="PASS",
                         Value=parts[ref]["Value"], MPN=parts[ref]["MPN"],
                         Basis=source, Scope=note))
    print(u, len(parts), "components,", len(names), "nets,", len(rows), "verified endpoints")
    return rows


if __name__ == "__main__":
    result = audit("U1") + audit("U2")
    with (HERE / "TI_connections.csv").open("w", newline="", encoding="utf-8") as dest:
        writer = csv.DictWriter(dest, fieldnames=result[0])
        writer.writeheader()
        writer.writerows(result)
