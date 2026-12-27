"""Voltage-loop checks against the worked designs of Pocketbook (13).

Run python verify_loops.py [output.csv] to repeat the checks from the GUI.
Exit code 1 indicates at least one out-of-tolerance or unresolved result.
The printed table and the solver are independent. In particular, the
controller is never tuned to the expected crossover during verification.
"""
import os
if __name__ == "__main__":
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import argparse
import csv
from dataclasses import dataclass
import io
import math
from pathlib import Path

import design
from loop_cases import LoopCase, loop_cases
from loop_settings import TAPS

# Display units and SI-to-display multipliers for both the GUI and the report.
METRICS = {
    "fc": ("Tv crossover", "Hz", 1),
    "pm": ("Tv phase margin", "°", 1),
    "analytical_pm": ("Analytical phase margin", "°", 1),
    "analytical_gm": ("Analytical gain margin", "dB", 1),
    "analytical_fgm": ("Analytical −180° point", "Hz", 1),
    "tm_fc": ("Tm crossover", "Hz", 1),
    "tm_pm": ("Tm phase margin", "°", 1),
    "gm": ("Gain margin", "dB", 1),
    "fgm": ("Stability boundary", "Hz", 1),
    "upper": ("Upper gain factor", "×", 1),
    "lower": ("Lower gain factor", "×", 1),
    "stable": ("Stable", "", 1),
    "radius": ("Largest |λ|", "", 1),
    "min_real": ("Minimum Re(λ)", "", 1),
    "se_min": ("Minimum ramp", "V/s", 1),
    "tv_half_db": ("Tv at Fs/2", "dB", 1),
    "tm_half_db": ("Tm at Fs/2", "dB", 1),
    "tstar_half_db": ("T★ at Fs/2", "dB", 1),
    "r2": ("R2", "kΩ", 1e-3),
    "c1": ("C1", "nF", 1e9),
    "c2": ("C2", "pF", 1e12),
    "ct": ("C1 + C2", "nF", 1e9),
    "rh": ("Rh", "kΩ", 1e-3),
    "ch": ("Ch", "nF", 1e9),
    "kp": ("Midband gain", "V/V", 1),
    "led_i": ("LED current", "mA", 1e3),
    "rd": ("LED resistance", "Ω", 1),
    "vk": ("Cathode voltage", "V", 1),
    "rl": ("Lower divider Rl", "kΩ", 1e-3),
    "rlmax": ("RLED limit", "Ω", 1),
    "opto_pole": ("Optocoupler pole", "kHz", 1e-3),
    "whole_300": ("Whole loop at 300 Hz", "dB", 1),
    "whole_3000": ("Whole loop at 3 kHz", "dB", 1),
    "div_300": ("Divider at 300 Hz", "dB", 1),
    "div_3000": ("Divider at 3 kHz", "dB", 1),
    "led_300": ("LED at 300 Hz", "dB", 1),
    "led_3000": ("LED at 3 kHz", "dB", 1),
}


@dataclass(frozen=True)
class Row:
    """A comparison, including its tolerance, in the indicated display units."""
    case: LoopCase
    key: str
    label: str
    unit: str
    expected: bool | float
    tolerance: float
    actual: bool | float | None = None
    error: str = ""

    @property
    def passed(self):
        if self.error or self.actual is None or not math.isfinite(self.actual):
            return False
        if isinstance(self.expected, bool):
            return self.actual is self.expected
        return abs(self.actual - self.expected) <= self.tolerance + 4*math.ulp(self.expected)


def _rows(case, result=None, error=""):
    rows = []
    for key, (expected, tol) in case.expected.items():
        label, unit, scale = METRICS[key]
        actual, issue = None, error
        boolean = isinstance(expected, bool)
        if result is not None:
            value = result.metrics.get(key)
            if key in ("fc", "pm") and "Tv" not in result.series:
                # Some designs have an analytical-only fallback in the studio.
                # The book values here require the exact event return ratio.
                issue = "No switching-model Tv response."
            elif value is None or not math.isfinite(value):
                issue = f"No finite result for {label}."
            elif boolean:
                actual = bool(value)
            else:
                actual = float(value)*scale
            if issue:
                issue = " ".join([issue, *result.notes])
        rows.append(Row(case, key, label, unit, expected if boolean else expected*scale,
                        tol*scale, actual, issue))
    return rows


def preview_case(case):
    """Display printed checks before the solver runs."""
    return _rows(case)


def verify_case(case):
    """Run the same fixed-controller calculation as the voltage-loop view."""
    from loop_analysis import calculate
    try:
        result = calculate(case.design, case.settings, mode="manual", verification=True)
    except Exception as exc:
        return _rows(case, error=f"{type(exc).__name__}: {exc}")
    return _rows(case, result)


def _number(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "True" if value else "False"
    return format(value, ".13g")


def write_csv(path, rows):
    """Atomically save one row per printed quantity, retaining failures."""
    text = io.StringIO()
    writer = csv.writer(text)
    writer.writerow(["Case", "Topology", "Design", "Chapter / printed page", "Metric", "Quantity",
                     "Unit", "Book", "Studio", "Studio minus book", "Absolute tolerance", "Result",
                     "Input (V)", "Output magnitude (V)", "Load (A)", "Load type", "Clock (kHz)",
                     "Feedback", "ωI (rad/s)", "ωzc (rad/s)", "ωpc (rad/s)", "R1 (Ω)",
                     "Split τ (s)", "Split k", "Controller", "CTR", "RLED (Ω)", "C1 (nF)",
                     "Ru (Ω)", "Rpu (Ω)", "Notes", "Error"])
    for row in rows:
        c = row.case
        d, s = c.design, c.settings
        p = d["parts"]
        load = p["load"]
        x, y = row.expected, row.actual
        boolean = isinstance(x, bool)
        split = s["sense"] == "split"
        o = s.get("opto")
        writer.writerow([c.key, design.NAMES[d["top"]], c.title, c.reference, row.key, row.label,
                         row.unit, _number(x), _number(y),
                         "" if boolean or y is None else _number(y-x),
                         "exact" if boolean else _number(row.tolerance),
                         "PASS" if row.passed else "FAIL",
                         _number(p["vg"]["v"]), _number(abs(load["vo"])), _number(load["io"]),
                         load["type"], _number(p["control"]["fs"]), TAPS[s["sense"]],
                         _number(s["wi"]), _number(math.tau*s["fz"]), _number(math.tau*s["fp"]),
                         "" if o else _number(s["r1"]), _number(s["tau"]) if split else "",
                         _number(s["k"]) if split else "", "TL431 + optocoupler" if o else "Type II",
                         _number(o["CTR"]) if o else "", _number(o["RLED"]) if o else "",
                         _number(1e9*o["C1"]) if o else "", _number(o["Ru"]) if o else "",
                         _number(o["Rpu"]) if o else "", c.note, row.error])
    design.save_file(path, "\ufeff" + text.getvalue())


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", nargs="?", type=Path)
    args = parser.parse_args(argv)
    cases = loop_cases()
    rows = []
    for case in cases:
        checks = verify_case(case)
        rows.extend(checks)
        for row in checks:
            if not row.passed:
                failure = row.error or (f"{_number(row.actual)} {row.unit} vs "
                                        f"{_number(row.expected)} ± {_number(row.tolerance)} {row.unit}")
                print(f"FAIL  {case.key}  {row.label}  {failure}", flush=True)
    for top, name in design.NAMES.items():
        group = [r for r in rows if r.case.design["top"] == top]
        print(f"{name:23s} {sum(r.passed for r in group):3d}/{len(group)}")
    count = sum(r.passed for r in rows)
    print(f"{count}/{len(rows)} checks across {len(cases)} voltage-loop examples")
    if args.report is not None:
        write_csv(args.report, rows)
    return int(count != len(rows))


if __name__ == "__main__":
    raise SystemExit(main())
