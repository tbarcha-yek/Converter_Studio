"""App-level numerical checks. Run in this folder with unittest discovery."""
import copy
import csv
import io
from pathlib import Path
import tempfile
import unittest

import numpy as np

import design
from analysis import analyze
from book_cases import cases
from exact_check import compare_exact
from quantities import report_csv
from verify_book import compare,csv_text,Check
from waves import _rc_pwl

HERE=Path(__file__).parent

class AnalysisTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog={c.key:c for c in cases()}

    def project(self,key):
        return copy.deepcopy(self.catalog[key].design)

    def test_all_printed_targets(self):
        self.assertEqual(set(design.NAMES),{c.design['top'] for c in self.catalog.values()})
        self.assertEqual(len(self.catalog),47)
        results=[]
        for case in self.catalog.values():
            with self.subTest(key=case.key):
                checks=compare(case,include_frequency=False)
                results.append((case,checks))
                self.assertFalse([x for x in checks if not x.passed])
        rows=list(csv.DictReader(io.StringIO(csv_text(results).lstrip('\ufeff'))))
        self.assertEqual(len(rows),308)
        self.assertEqual(sum(x['Calculation']=='Exact event model' for x in rows),35)
        self.assertTrue(all(r['Result']=='PASS' and not r['Error'] for r in rows))
        self.assertTrue(all(r['Nominal counterpart for exact rows'] for r in rows if r['Metric'].startswith('exact_')))

    def test_checks_detect_drift(self):
        c=next(x for x in cases() if x.key=='buck')
        c.design['parts']['vg']['v']=12.
        self.assertTrue(any(not row.passed for row in compare(c)))
        self.assertFalse(Check('D',.5,float('nan'),.01).passed)
        self.assertFalse(Check('ccm',True,False,0).passed)
        self.assertFalse(Check('bad',0,None,0,'model error').passed)
        self.assertEqual(self.project('buck')['parts']['vg']['v'],11)

    def test_legacy_samples_are_read_only_on_load(self):
        for file in (HERE/'examples').glob('*.json'):
            with self.subTest(file=file),tempfile.TemporaryDirectory() as temp:
                old=file.read_bytes()
                d=design.read_project(file)
                self.assertEqual(d['parts']['control']['tf'],0)
                before=copy.deepcopy(d)
                self.assertGreater(analyze(d).values['D'],0.)
                self.assertEqual(d,before)
                dest=Path(temp)/'resaved.json'
                design.save_project(dest,d)
                self.assertEqual(design.read_project(dest),d)
                self.assertEqual(file.read_bytes(),old)

    def test_every_standard_build(self):
        from test_design import builds
        for d in builds():
            with self.subTest(name=design.descriptor(d),opt=d['options'],device=d['parts']['d1']['type']):
                r=analyze(d)
                self.assertTrue(0<r.values['D']<1)
                self.assertTrue(all(np.isfinite(x) for x in r.values.values()))
                self.assertTrue(r.wave.stresses)
                self.assertIn('Sense + ramp',r.wave.traces)

    def test_trip_limit_and_delay_are_distinct(self):
        d=self.project('buck')
        ctrl=d['parts']['control']
        ctrl['limit']=.45
        with self.assertRaisesRegex(ValueError,'duty limit'):analyze(d)
        ctrl['td']=100
        r=analyze(d)
        self.assertGreater(r.values['D'],ctrl['limit'])
        self.assertLess(r.values['Dcmd'],ctrl['limit'])
        ctrl['tb']=9100
        with self.assertRaisesRegex(ValueError,'blanking'):analyze(d)

    def test_core_reset_and_mode_guards(self):
        d=self.project('two')
        d['parts']['xfmr']['n']=.47
        with self.assertRaisesRegex(ValueError,'reset'):analyze(d)
        d=self.project('multi')
        d['parts']['l2']['uh']*=1.1
        with self.assertRaisesRegex(ValueError,'equal phases'):analyze(d)
        d=self.project('bb')
        d['parts']['control']['mode']='Voltage mode'
        with self.assertRaisesRegex(ValueError,'current mode'):analyze(d)
        d=self.project('push')
        d['parts']['load']['io']=.1
        with self.assertRaisesRegex(ValueError,'handover'):analyze(d)

    def test_capacitors_load_and_dcr(self):
        d=self.project('post')
        d['parts']['load'].update(type='Constant power',watts=20.)
        d['parts']['c1']['qty']=2
        r=analyze(d)
        self.assertAlmostEqual(r.model.C,800e-6)
        self.assertAlmostEqual(r.model.Rc,.01)
        self.assertAlmostEqual(r.values['Po'],20.)
        self.assertAlmostEqual(r.model.Vo-r.values['VL'],r.values['Io']*.003)
        d=self.project('input_68_15')
        r=analyze(d)
        self.assertAlmostEqual(22-r.values['Vg'],r.values['iin_avg']*.012,places=7)

    def test_voltage_and_current_stress_reference(self):
        d=self.project('fly_a_36')
        r=analyze(d)
        x,notes=compare_exact(d,r)
        self.assertAlmostEqual(x['Q1_blocking'],68.49,places=2)
        self.assertAlmostEqual(r.values['Q1_blocking'],67.83,places=2)
        self.assertIn('Nominal minus exact',report_csv(d,r,(x,notes)))
        self.assertIn('Q1',report_csv(d,r))

    def test_light_load_cancellation_and_ripple_warnings(self):
        d=self.project('sr_clamp')
        d['parts']['load']['io']=.01
        r=analyze(d)
        self.assertNotIn('iin_avg',r.values)
        self.assertIn('withheld',' '.join(r.alerts))
        with self.assertRaisesRegex(ValueError,'input-filter'):analyze(design.toggle(d,'input',True))
        d=self.project('buck')
        d['parts']['c1']['uf']=.01
        self.assertIn('ripple',' '.join(analyze(d).alerts))

    def test_sense_filter_periodicity(self):
        t=np.array([0.,.5,.5,1.])
        signal=np.array([1.,1.,0.,0.])
        response=_rc_pwl(t,signal,.5)
        self.assertAlmostEqual(response[0],response[-1])
        self.assertAlmostEqual(response[1],response[2])
        self.assertAlmostEqual(response[1],1/(1+np.exp(-1)))
        d=self.project('buck')
        r=analyze(d)
        self.assertAlmostEqual(max(r.wave.traces['Sense + ramp'][1]),r.values['Vc'])
        d['parts']['control']['tf']=65
        r=analyze(d)
        a=r.wave.traces['Sense voltage'][1]
        self.assertAlmostEqual(a[0],a[-1])
        self.assertAlmostEqual(r.model.tf,65e-9)

    def test_no_dcm_substitution_in_invalid_hand_ranges(self):
        for key in ('boost_dcm','bb_dcm'):
            r=analyze(self.project(key))
            self.assertEqual(r.mode,'DCM')
            self.assertIsNotNone(r.exact)
            self.assertNotIn('wrz',r.values)
            self.assertAlmostEqual(r.values['D']+r.values['Ds']+r.values['idle'],1.)
        for key in ('fly_b','buck_dcm','aux','forward_dcm'):
            r=analyze(self.project(key))
            self.assertEqual(r.mode,'DCM')
            self.assertEqual(r.values['Iv'],0.)
            self.assertNotIn('Qp',r.values)
            self.assertAlmostEqual(r.values['dIL'],r.values['Ipk'])

    def test_nominal_and_event_are_distinct(self):
        d=self.project('multi')
        d['parts']['l1']['uh']=.4
        with self.assertRaises(ValueError):analyze(d)
        d=design.toggle(self.project('post'),'parallel',True)
        with self.assertRaisesRegex(ValueError,'parallel'):compare_exact(d,analyze(d))
        d=self.project('fly_b')
        r=analyze(d)
        self.assertAlmostEqual(r.values['Q1_rms'],2.1433,places=4)
        self.assertAlmostEqual(compare_exact(d,r)[0]['Q1_rms'],2.1524,places=4)
