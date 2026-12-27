"""Saved hardware and controller proposals across edits and operating points."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

import design
from availability import preflight
from analysis import analyze
from loop_analysis import calculate
from loop_design import _bank, _pole, placement_warning, proposal
from loop_cases import loop_cases
from loop_settings import attach, stored, same_controller, feedback_issue


class OperatingStateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases={c.key:c for c in loop_cases()}

    def test_sizing_depends_only_on_visible_inputs(self):
        c=self.cases['opto_slow_22']
        s=deepcopy(c.settings)
        s['opto']['Rpu']=1000.
        s['fz']=5000.
        lo,hi=[calculate(c.design,dict(s,fp=f),'opto_design') for f in (3650.,50000.)]
        self.assertEqual(lo.params,hi.params)
        self.assertAlmostEqual(lo.params['fp'],27440.50743,places=4)
        self.assertAlmostEqual(lo.parts['rled'],372.397,places=3)
        self.assertAlmostEqual(lo.parts['c1']*1e9,3.1831,places=4)
        with self.assertRaises(ValueError):
            calculate(c.design,dict(s,fz=40000.),'opto_design')

    def test_stored_hardware_refresh_on_load_edit(self):
        c=self.cases['opto_a_22_15_10']
        d=attach(c.design,c.settings)
        d['parts']['load']['io']=2.5
        with tempfile.TemporaryDirectory() as temp:
            file=Path(temp)/'opto.json'
            design.save_project(file,d)
            saved=design.read_project(file)
            self.assertAlmostEqual(saved['loop']['wi'],16259.2678,places=3)
            self.assertEqual(saved,json.loads(file.read_text()))
            self.assertEqual(saved['loop']['opto'],d['loop']['opto'])
            self.assertTrue(same_controller(d,saved))
            self.assertEqual(saved,calculate(saved,stored(saved)).design)
            # Unsupported drafts keep parts and omit unavailable coefficients.
            draft=design.toggle(saved,'post',True)
            self.assertTrue(feedback_issue(draft))
            design.save_project(file,draft)
            invalid=design.read_project(file)
            self.assertNotIn('wi',invalid['loop'])
            self.assertEqual(invalid['loop']['opto'],d['loop']['opto'])
            self.assertTrue(preflight(invalid).limited)
            self.assertIn("detach",preflight(invalid).details.lower())
            restored=design.toggle(invalid,'post',False)
            design.save_project(file,restored)
            self.assertEqual(stored(design.read_project(file)),stored(saved))

    def test_signed_estimate_and_automatic_zero(self):
        d=deepcopy(self.cases['buck'].design)
        for kind,expected in [('Resistive',454.769),('Constant current',67.292),('Constant power',-335.946)]:
            d['parts']['load']['type']=kind
            r=analyze(d)
            p=proposal(d,r)
            self.assertAlmostEqual(_pole(d,r,*_bank(d)),expected,places=3)
            if expected>0:
                self.assertAlmostEqual(p['fz'],expected,places=3)
                self.assertFalse(placement_warning(d,r))
            else:
                self.assertTrue(p['fz']>0)
                self.assertNotAlmostEqual(p['fz'],abs(expected),places=2)
                self.assertIn('right-half-plane',placement_warning(d,r))
                a=calculate(d,p,'auto')
                self.assertIn('right-half-plane',' '.join(a.notes))

    def test_model_support_before_solving(self):
        d=deepcopy(self.cases['buck'].design)
        self.assertFalse(preflight(d).limited)
        d=design.toggle(design.toggle(d,'post',True),'parallel',True)
        check=preflight(d)
        self.assertTrue(check.limited)
        self.assertIn('parallel resistor',check.details)
        self.assertIn('Tm',check.details)
        self.assertIn('Zin',check.details)
        self.assertIn('Analytical',check.details)
        d['parts']['control']['mode']='Voltage mode'
        self.assertIn('Peak current mode',preflight(d).details)


if __name__=='__main__':unittest.main()
