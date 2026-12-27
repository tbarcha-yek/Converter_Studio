"""Numerical regression tests for transfer functions, sweeps and book targets."""
from collections import Counter
from copy import deepcopy
import csv
import io
import math
import unittest
import numpy as np

import design
from analysis import analyze
from frequency import curve,feature,frequency_grid,methods,sweep,channels
from symbolic import transfer
from math_view import tex_document,event_equation
from verify_book import catalogue,compare,csv_text
from verify_sweeps import rows,display_values


class FrequencyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases={c.key:c for c in catalogue()}

    def project(self,key):
        d=deepcopy(self.cases[key].design)
        return d,analyze(d)

    def test_published_frequency_targets(self):
        entries=[(c,compare(c)) for c in self.cases.values()]
        tests=[(c,x) for c,batch in entries for x in batch if x.target]
        self.assertEqual({c.design['top'] for c,x in tests},set(design.NAMES))
        self.assertEqual(len(self.cases),54)
        self.assertEqual(len({c.key for c,x in tests}),38)
        self.assertEqual(Counter(x.target['origin'] for c,x in tests),{'Printed':176,'Graph':109})
        failed=[(c.key,x) for c,batch in entries for x in batch if not x.passed]
        # Do not relax a book tolerance to force an apparent all-pass result.
        self.assertEqual([(k,x.key) for k,x in failed],[('forward_dcm','Gvc_exact_mag')])
        diff=failed[0][1]
        self.assertAlmostEqual(diff.actual,84.14694131,places=5)
        self.assertAlmostEqual(diff.tolerance,.05)
        self.assertEqual(diff.expected,84.2)
        report=list(csv.DictReader(io.StringIO(csv_text(entries).lstrip('\ufeff'))))
        self.assertEqual(len(report),593)
        self.assertEqual(sum(x['Result']=='PASS' for x in report),592)
        self.assertTrue(all(x['Studio'] and not x['Error'] for x in report))
        self.assertEqual(sum(x['Reference type']=='Graph' for x in report),109)

    def test_equations_match_independent_companion(self):
        records=list(rows(self.cases.values(),points=65,with_events=False))
        self.assertEqual({line[1] for line in records},set(design.NAMES.values()))
        self.assertFalse([line for line in records if line[-2]!='PASS'])

    def test_filter_nodes_and_admittance(self):
        d,r=self.project('post')
        d=design.toggle(d,'parallel',True)
        d['parts']['load']['type']='Constant power'
        r=analyze(d)
        p=d['parts']
        hz=np.geomspace(1,25000,71)
        s=2j*np.pi*hz
        y=-1/r.values['R']+s*100e-6/(1+s*100e-6*.005)+s*220e-6/(1+s*220e-6*.1)
        z=1/(1/(.003+s*1e-6)+1/p['parallel']['ohm'])
        for ch in ('Gvc','Gvg','Zo'):
            first=curve(d,r,ch,'pocket',hz,'first')
            load=curve(d,r,ch,'pocket',hz)
            np.testing.assert_allclose(first,load*(1+z*y)-(z if ch=='Zo' else 0),atol=1e-11)
        self.assertNotIn('exact',methods(d,r,'Gvc'))

    def test_current_loop_and_delay(self):
        d,r=self.project('buck')
        val=curve(d,r,'Ti','pocket',[25000])[0]
        self.assertAlmostEqual(val.real,-.5/r.model.mcDp)
        self.assertAlmostEqual(val.imag,0)
        for key,fp in [('buck',455),('buck_td1',465),('buck_td2',475)]:
            d,r=self.project(key)
            self.assertAlmostEqual(feature(r,'fp'),fp,delta=.5)
            self.assertEqual('Ti' in channels(d,r),key=='buck')

    def test_right_half_plane_and_discontinuous(self):
        for key in ('boost','bb'):
            d,r=self.project(key)
            z=transfer(d,r)
            self.assertLess(abs(z.evaluate(r.model.wrz)),1e-9)
            self.assertIn('wrz',z.text())
            d,r=self.project(key+'_dcm')
            self.assertEqual(set(methods(d,r,'Gvc')),{'exact'})
            with self.assertRaises(ValueError):transfer(d,r)
            self.assertTrue(np.isfinite(curve(d,r,'Gvc','exact',[1000])[0]))
        d,r=self.project('fly_b')
        self.assertNotIn('wrz',transfer(d,r).params)
        self.assertNotIn('refined',methods(d,r,'Gvc'))

    def test_typography_and_parameter_substitution(self):
        d,r=self.project('buck')
        t=transfer(d,r)
        self.assertIn(r'\frac',tex_document(t))
        self.assertIn('P',tex_document(event_equation('Zin','load')))
        self.assertAlmostEqual(t.evaluate(0,Rs=.66),t.evaluate(0)*.5)
        with self.assertRaises(KeyError):t.evaluate(0,unknown=0)
        self.assertIn('Gvc(s)',t.text())
        for key in ('two','clamp','shift_dbl','bb','fly_b','boost','multi','aux'):
            d,r=self.project(key)
            for ch in ('Gvc','Gvg','Zo'):
                t=transfer(d,r,ch)
                self.assertIn(r'\end{document}',tex_document(t))
                self.assertIn(ch+'(s)',t.text())

    def test_edited_models_and_rendered_formulas(self):
        from test_design import builds
        f=np.geomspace(1,17000,13)
        for d in builds():
            r=analyze(d)
            for ch in ('Gvc','Gvg','Zo'):
                for name in methods(d,r,ch):
                    if name=='exact':continue
                    t=transfer(d,r,ch,name)
                    np.testing.assert_allclose(t.response(f),display_values(t,f),rtol=1e-10,atol=1e-10)
                    self.assertIn(r'\begin{align*}',tex_document(t))

    def test_sweep_export_and_frequency_guards(self):
        d,r=self.project('shift')
        for span in [(0.,2.,33),(3.,1.,101),(1.,3.,1),(1.,np.inf,10),(1.,3.,5002)]:
            with self.assertRaises(ValueError):frequency_grid(*span,100)
        data=sweep(d,r,'Zo',('pocket','exact'),'load',1.,2*r.model.Fs,65)
        self.assertTrue(np.all(np.diff(data.hz)>0))
        self.assertFalse(any(data.hz%(r.model.Fs/2)==0))
        records=list(csv.DictReader(io.StringIO(data.csv().lstrip('\ufeff'))))
        self.assertEqual(len(records),2*len(data.hz))
        for row in records:
            z=complex(float(row['Real']),float(row['Imaginary']))
            self.assertAlmostEqual(20*math.log10(abs(z)),float(row['Magnitude (dB)']))
            angle=float(row['Unwrapped phase (deg)'])
            self.assertAlmostEqual(np.exp(1j*np.deg2rad(angle)),z/abs(z))

    def test_zero_leakage_and_interleaving(self):
        for key in ('clamp','fly_a'):
            d,_=self.project(key)
            d['parts']['xfmr']['llk']=0.
            r=analyze(d)
            for ch in ('Gvc','Gvg','Zo'):
                self.assertTrue(np.isfinite(transfer(d,r,ch).response([0,100,10000])).all())
        d,r=self.project('multi')
        self.assertEqual(set(methods(d,r,'Zin')),{'pocket','refined'})
        self.assertTrue(methods(d,r,'Gvc'))
