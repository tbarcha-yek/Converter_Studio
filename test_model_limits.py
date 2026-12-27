"""Regression tests for event limits, winding losses and passive networks."""
import csv
from copy import deepcopy
from io import StringIO
import unittest
from unittest.mock import patch

import numpy as np

import design
from analysis import analyze
from exact_check import compare_exact
from event_response import event_curve
from loop_analysis import calculate
from loop_cases import loop_cases
from loop_design import proposal
from quantities import report_csv


class ModelLimits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = {case.key:case for case in loop_cases()}

    def test_comparator_limit_in_all_event_paths(self):
        case = self.cases['buck']
        d = design.toggle(case.design, 'input', True)
        p = d['parts']
        p['lg'].update(uh=3, dcr=120)
        p['cg'].update(uf=22, esr=50)
        p['control']['limit'] = .47
        r = analyze(d)
        self.assertLess(r.values['Dcmd'], .47)
        for read in (lambda: compare_exact(d, r), lambda: event_curve(d, r, 'Gvc', 1000.)):
            with self.assertRaisesRegex(ValueError, 'duty limit'):
                read()
        a = calculate(d, case.settings)
        self.assertIsNone(a.orbit)
        self.assertIsNone(a.metrics['stable'])
        self.assertIsNone(a.metrics['gm'])
        self.assertIn('duty limit', a.channels['Tv'])
        p['control']['limit'] = .48
        a = calculate(d, case.settings)
        self.assertTrue(a.metrics['stable'])
        self.assertAlmostEqual(a.orbit.Dmax, .48)
        self.assertAlmostEqual(max(a.orbit.ttrip)/a.orbit.Ts, .47325106, places=7)
        self.assertTrue(np.isfinite(event_curve(d, a.r, 'Gvc', 1000.)).all())
        self.assertAlmostEqual(compare_exact(d, a.r)[0]['D'],.47325106,places=7)

    def test_shift_freewheel_resistances(self):
        d = deepcopy(self.cases['shift'].design)
        self.assertGreater(analyze(d).values['D'], 0.)
        for i,r in enumerate((1,49,1,49),1):
            d['parts'][f'q{i}']['ron'] = r
        with self.assertRaisesRegex(ValueError, 'freewheel'):
            analyze(d)

    def test_post_filter_resonance_and_poles(self):
        d = design.toggle(self.cases['buck'].design, 'post', True)
        p = d['parts']
        p['lf'].update(uh=1, dcr=0)
        p['cf1'].update(uf=100, qty=1, esr=0)
        p['load'].update(io=.01)
        r = analyze(d)
        self.assertAlmostEqual(r.values['Qf'], 5000., delta=.001)
        self.assertAlmostEqual(r.values['fQf'], 15915.49, delta=.01)
        for kind,reason in [('Constant current','unbounded'), ('Constant power','unstable')]:
            p['load'].update(type=kind,io=5)
            r = analyze(d)
            self.assertNotIn('Qf', r.values)
            self.assertNotIn('fQf', r.values)
            self.assertIn(reason,' '.join(r.alerts))

    def test_invalid_lg_current_is_withheld_through_export(self):
        d = design.toggle(self.cases['sr_shift_dbl'].design, 'input', True)
        d['parts']['load']['io'] = .01
        d['parts']['lg']['dcr'] = 0.
        r = analyze(d)
        for name in ('Lg_mean','Lg_peak','Lg_rms','iin_avg'):
            self.assertNotIn(name,r.values)
        self.assertNotIn('Lg current',r.wave.traces)
        self.assertIn('Lg current (AC only)',r.wave.traces)
        self.assertIn('Lg stresses',' '.join(r.alerts))
        rows = csv.reader(StringIO(report_csv(d,r)))
        self.assertEqual(next(row for row in rows if row and row[0]=='Lg')[1:4], ['','',''])

    def test_shifted_bridge_cold_restart(self):
        d = design.make('bridge','shift',secondary='doubler')
        # Different BLAS stacks may or may not require a restart. Exercise
        # both paths with the same physical circuit and unchanged tolerances.
        params = proposal(d,analyze(d))
        for fail in (False,True):
            first = patch('checked_event.pcm.Exact',side_effect=ValueError('warm start failed'))
            if fail:
                with first:
                    a = calculate(d,params,'auto')
            else:
                a = calculate(d,params,'auto')
            self.assertAlmostEqual(a.metrics['radius'],1.,delta=1e-9)
            self.assertIn('Bridge residual',a.orbit.studio_diagnostic)
            self.assertIn('SciPy',a.orbit.studio_diagnostic)
            if fail:
                self.assertIn('Cold restart',a.orbit.studio_diagnostic)


if __name__ == '__main__':
    unittest.main()
