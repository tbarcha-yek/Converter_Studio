"""Reference integrity and reporting tests for voltage-loop verification."""
import csv
from dataclasses import replace
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import design
from loop_cases import loop_cases
from loop_settings import attach
from verify_loops import METRICS, preview_case, verify_case, write_csv


class LoopVerification(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = {case.key: case for case in loop_cases()}

    def test_independent_documents_and_coverage(self):
        self.assertEqual(len(loop_cases()), len(self.cases))
        self.assertEqual(set(design.NAMES), {c.design["top"] for c in self.cases.values()})
        self.assertEqual(set(METRICS), {k for c in self.cases.values() for k in c.expected})
        for c in self.cases.values():
            with self.subTest(c.key):
                d = design.validate(attach(c.design, c.settings))
                self.assertEqual(d["parts"]["control"]["sense"], c.design["parts"]["control"]["sense"])
                self.assertTrue(c.reference and c.expected)
                self.assertTrue(all(r.actual is None and not r.passed for r in preview_case(c)))
        fresh = loop_cases()[0]
        fresh.design["parts"]["vg"]["v"] = 100
        fresh.settings["wi"] = 5
        fresh.expected.clear()
        old = self.cases[fresh.key]
        self.assertEqual(old.design["parts"]["vg"]["v"], 11)
        self.assertEqual(old.settings["wi"], 11941.13)
        self.assertTrue(old.expected)

    def test_scaled_units_and_strict_tolerances(self):
        rows = {r.key: r for r in verify_case(self.cases["buck"])}
        self.assertTrue(all(r.passed for r in rows.values()))
        for key, unit, value, tol in (("c1", "nF", 8.18, .005), ("c2", "pF", 191, .5),
                                      ("r2", "kΩ", 42.8, .05), ("fc", "Hz", 5000, 50)):
            row = rows[key]
            self.assertEqual(row.unit, unit)
            self.assertAlmostEqual(row.expected, value)
            self.assertAlmostEqual(row.tolerance, tol)
            self.assertTrue(replace(row, actual=value+tol).passed)
            self.assertFalse(replace(row, actual=value+tol*1.01).passed)
            self.assertFalse(replace(row, actual=math.nan).passed)

    def test_failed_analyzer_rounding_is_retained(self):
        # Reproduced directly with the printed script on p. 187 and e.Tm.
        # Never silently substitute Tv, or relax the last-digit criterion.
        rows = verify_case(self.cases["clamp_36"])
        self.assertEqual([r.key for r in rows if not r.passed], ["tm_fc"])
        crossing = next(r for r in rows if r.key == "tm_fc")
        self.assertAlmostEqual(crossing.actual, 15146.9556, delta=.01)
        self.assertEqual(crossing.tolerance, 50)
        self.assertEqual(crossing.expected, 15200)

    def test_reference_multiphase_and_minimum_ramps(self):
        d = self.cases["buck_four"].design
        self.assertEqual(d["phases"], 4)
        self.assertEqual(d["parts"]["c1"]["qty"], 4)
        for name in "qdl":
            for i in range(2, 5):
                self.assertEqual(d["parts"][name + "1"], d["parts"][name + str(i)])
        for key, ramp in (("buck", 3066), ("buck_td1", 3217), ("buck_four", 1630)):
            rows = verify_case(self.cases[key])
            self.assertTrue(all(r.passed for r in rows))
            self.assertAlmostEqual(next(r.actual for r in rows if r.key == "se_min"), ramp, delta=.5)

    def test_opto_bias_recomputed_and_partial_loop_readings(self):
        case = self.cases["opto_a_22_15_10"]
        s = case.settings
        # A stale preview cannot change the gain of a fixed set of optocoupler parts.
        changed = replace(case, settings=dict(s, wi=1.5*s["wi"]))
        checks = {r.key: r for r in verify_case(changed)}
        self.assertTrue(all(r.passed for r in checks.values()))
        self.assertAlmostEqual(checks["div_3000"].actual, -19.4, delta=.05)
        self.assertAlmostEqual(checks["led_3000"].actual, 16.2, delta=.05)
        self.assertAlmostEqual(checks["whole_3000"].actual, 11.5, delta=.05)

    def test_opto_report_parts_and_units(self):
        rows = verify_case(self.cases["opto_b_15"])
        self.assertTrue(all(r.passed for r in rows))
        with TemporaryDirectory() as folder:
            path = Path(folder) / "opto.csv"
            write_csv(path, rows)
            with path.open(encoding="utf-8-sig", newline="") as stream:
                led = next(r for r in csv.DictReader(stream) if r["Metric"] == "led_i")
        self.assertEqual(led["CTR"], "1.5")
        self.assertEqual(led["RLED (Ω)"], "120")
        self.assertEqual(led["Ru (Ω)"], "38300")
        self.assertEqual(led["Rpu (Ω)"], "2200")
        self.assertEqual(led["C1 (nF)"], "27")
        self.assertEqual(led["Unit"], "mA")
        self.assertAlmostEqual(float(led["Studio"]), .33, delta=.005)

    def test_unavailable_or_failed_solver_never_certified(self):
        case = self.cases["buck_no_ramp"]
        fallback = SimpleNamespace(series={"Analytical": []}, metrics={"fc": 5100}, notes=[])
        with patch("loop_analysis.calculate", return_value=fallback):
            rows = verify_case(case)
            self.assertTrue(all(not r.passed and r.actual is None and r.error for r in rows))
        with patch("loop_analysis.calculate", side_effect=ValueError("no orbit")):
            rows = verify_case(case)
            self.assertTrue(all(not r.passed and "no orbit" in r.error for r in rows))

    def test_csv_values_and_boolean_result(self):
        case = self.cases["buck_no_ramp"]
        rows = verify_case(case)
        self.assertTrue(all(r.passed for r in rows))
        self.assertIs(next(r.actual for r in rows if r.key == "stable"), False)
        self.assertGreater(next(r.actual for r in rows if r.key == "pm"), 87)
        with TemporaryDirectory() as folder:
            path = Path(folder) / "verification.csv"
            write_csv(path, rows)
            with path.open(encoding="utf-8-sig", newline="") as stream:
                data = {r["Metric"]: r for r in csv.DictReader(stream)}
        self.assertEqual(data["stable"]["Studio"], "False")
        self.assertEqual(data["stable"]["Result"], "PASS")
        self.assertEqual(data["stable"]["Absolute tolerance"], "exact")
        self.assertEqual(data["stable"]["Studio minus book"], "")
        self.assertEqual(data["pm"]["Unit"], "°")
        self.assertEqual(float(data["pm"]["ωzc (rad/s)"]), 2857.4)
        self.assertAlmostEqual(float(data["fc"]["Studio minus book"]),
                               float(data["fc"]["Studio"]) - 5100)


if __name__ == "__main__":
    unittest.main()
