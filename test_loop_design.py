"""End-to-end numerical tests of fixed controllers, synthesis and persistence."""
import json
import math
from pathlib import Path
import tempfile
import unittest
from copy import deepcopy
import numpy as np

from analysis import analyze
import design
import pcm_models as pcm
from loop_analysis import calculate,plot_data
from loop_cases import loop_cases
from loop_settings import attach,normalize,stored
from loop_design import (synthesize,proposal,compensator,ordinary,components,
                         from_components,closed,sensed)
from loop_report import report
from frequency import curve


class Synthesis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples={c.key:c for c in loop_cases()}

    def test_clamp_tl431_sizing_and_fixed_bias(self):
        from loop_settings import OPTO
        for key in ('clamp','sr_clamp'):
            c=self.examples[key]
            r=analyze(c.design)
            p=dict(proposal(c.design,r),opto=dict(OPTO))
            a=calculate(c.design,p,'opto_design')
            b=calculate(a.design,stored(a.design))
            for out in (a,b):
                self.assertAlmostEqual(out.opto.Vc,r.values['Vc'])
                self.assertAlmostEqual(out.opto.pin,1.4+3*r.values['Vc'])
                self.assertGreater(out.opto.Vk,out.opto.Vkmin)
                self.assertGreater(out.opto.IK,out.opto.Ikmin)
                self.assertAlmostEqual(out.metrics['analytical_fc'],p['target'],places=4)
            self.assertEqual(a.params,b.params)

    def test_signed_dominant_mode_and_boundary(self):
        root=Path(__file__).resolve().parent/'examples'
        for name,verdict in (('08_doubler','Boundary'),('09_pwm','Unstable'),
                             ('10_shift','Boundary'),('02_interleaved','Unverified')):
            d=design.read_project(root/(name+'.json'))
            metrics=calculate(d,proposal(d,analyze(d)),'auto').metrics
            self.assertEqual(metrics['status'],verdict)
            if verdict=='Unverified':
                self.assertIsNone(metrics['dominant'])
            else:
                self.assertAlmostEqual(metrics['dominant'].real,metrics['radius'])
                self.assertFalse(metrics['stable'])
        c=self.examples['buck_no_ramp']
        self.assertLess(calculate(c.design,c.settings).metrics['dominant'].real,-1)

    def test_hand_trim_and_network(self):
        c=self.examples['buck']
        r=analyze(c.design)
        a=calculate(c.design,proposal(c.design,r),'auto')
        self.assertAlmostEqual(a.params['wi'],11941.13,delta=.005)
        self.assertAlmostEqual(a.metrics['analytical_fc'],5000,places=6)
        self.assertAlmostEqual(a.metrics['fc'],4988.88,delta=.02)
        self.assertAlmostEqual(a.metrics['gm'],12.19,delta=.005)
        self.assertAlmostEqual(a.parts['r2']/1000,42.8,delta=.05)
        self.assertAlmostEqual(a.parts['c2']*1e12,191,delta=.5)
        self.assertAlmostEqual(a.parts['c1']*1e9,8.18,delta=.005)
        self.assertTrue(a.metrics['stable'])
        self.assertIsNone(c.design['loop'])

    def test_phase_design_by_family(self):
        for key in ('buck','two','clamp','multi','push','shift','boost','bb','fly_a','fly_b','post_split'):
            with self.subTest(case=key):
                c=self.examples[key]
                d=c.design
                r=analyze(d)
                # Select a target clear of the active-clamp resonance.
                q=proposal(d,r)
                if key=='clamp':q['target']=3000
                p,_=synthesize(d,r,q,'phase')
                y=ordinary(d,r,p,np.array([p['target']]))[0]
                self.assertAlmostEqual(abs(y),1,places=10)
                self.assertAlmostEqual(np.angle(y,deg=True)+180,p['pm'],places=9)
                self.assertAlmostEqual(math.sqrt(p['fz']*p['fp']),p['target'])
                rc=components(p)
                restored=from_components(q,*(rc[k] for k in ('r1','r2','c1','c2')))
                for name in ('wi','fz','fp'):self.assertAlmostEqual(restored[name],p[name],places=7)

    def test_design_from_event_plant_in_dcm(self):
        for key in ('boost_dcm','bb_dcm'):
            c=self.examples[key]
            r=analyze(c.design)
            q=proposal(c.design,r)
            p,note=synthesize(c.design,r,q,'auto')
            self.assertIn('switching',note)
            f=np.array([p['target']])
            g=sensed(c.design,r,p,f,'exact')
            self.assertAlmostEqual(abs(g*compensator(p,2j*math.pi*f))[0],1.)

    def test_negative_multiplier_and_multiple_crossovers(self):
        c=self.examples['buck_no_ramp']
        a=calculate(c.design,c.settings)
        m=a.metrics
        self.assertGreater(m['pm'],87)
        self.assertFalse(m['stable'])
        self.assertAlmostEqual(m['min_real'],-1.132,delta=.0005)
        self.assertIsNone(m['gm'])
        self.assertEqual([x[2] for x in a.crossings['Tv']],['down','up'])
        ref=pcm.crossover(a.orbit,every=True)
        for x,y in zip(a.crossings['Tv'],ref,strict=True):
            np.testing.assert_allclose(x[:2],y[:2],rtol=1e-10)
        self.assertIn('Stability,stable,False',report(a))

    def test_post_filter_closure(self):
        f=np.geomspace(30.,20e3,54)
        for key in ('post_load','post_first','post_split'):
            c=self.examples[key]
            d,p=c.design,c.settings
            r=analyze(d)
            # Solve command and both output equations simultaneously.
            for name in ('Gvg','Zo'):
                g=curve(d,r,'Gvc','pocket',f)
                g1=curve(d,r,'Gvc','pocket',f,'first')
                x=curve(d,r,name,'pocket',f)
                x1=curve(d,r,name,'pocket',f,'first')
                v=[]
                for i,hz in enumerate(f):
                    s=1j*math.tau*hz
                    z=s*p['tau']
                    load,first={'load':(1,0),'first':(0,1),'split':(1/(p['k']+z),z/(p['k']+z))}[p['sense']]
                    A=compensator(p,s)
                    mat=np.array([[1,0,-g[i]],[0,1,-g1[i]],[A*load,A*first,1]])
                    v.append(np.linalg.solve(mat,[x[i],x1[i],0])[0])
                np.testing.assert_allclose(closed(d,r,p,f,name),v,atol=1e-13,rtol=1e-9)

    def test_opto_design_and_bias_follow_load(self):
        c=self.examples['opto_a_22_15_2p5']
        a=calculate(c.design,dict(c.settings,fz=2335/math.tau),'opto_design')
        self.assertAlmostEqual(a.parts['rled'],38.7,delta=.05)
        self.assertAlmostEqual(a.parts['c1']*1e9,42.8,delta=.05)
        d=deepcopy(a.design)
        d['parts']['load']['io']=10
        b=calculate(d,stored(d))
        self.assertNotAlmostEqual(a.params['wi'],b.params['wi'])
        self.assertEqual(a.params['opto'],b.params['opto'])
        s=1j*math.tau*a.hz
        np.testing.assert_allclose(compensator(a.params,s),pcm.A_of_s(a.opto.comp,s),rtol=1e-12)
        paths=plot_data(a,'paths')[0]
        np.testing.assert_allclose(paths['Fast LED']+paths['Slow divider'],paths['Tv'],rtol=1e-12)
        with self.assertRaises(ValueError):calculate(d,dict(c.settings,opto=dict(a.params['opto'],RLED=50000.)))

    def test_no_event_model_no_verdict(self):
        c=self.examples['post_load']
        d=design.toggle(c.design,'parallel',True)
        a=calculate(d,c.settings)
        self.assertIsNone(a.metrics['stable'])
        self.assertIsNone(a.metrics['gm'])
        self.assertIn('Analytical',a.series)
        self.assertIn('unverified',' '.join(a.notes))
        with self.assertRaises(ValueError):plot_data(a,'Tm')

    def test_annotations_references_and_phase_reserves(self):
        for key in ('low_esr_esr','low_esr_fs','low_esr_half','low_esr_quarter'):
            c=self.examples[key]
            a=calculate(c.design,c.settings)
            self.assertTrue(a.reserves)
            for name,(target,tol) in c.expected.items():
                self.assertLessEqual(abs(a.metrics[name]-target),tol)
        c=self.examples['two']
        a=calculate(c.design,c.settings)
        self.assertGreater(a.metrics['fc']-a.metrics['tm_fc'],20)
        for plot in ('Tm','Tv','A','Gvg','Zo','Zin'):
            traces,unit,points,_=plot_data(a,plot)
            self.assertTrue(all(y.shape==a.hz.shape and np.all(np.isfinite(y)) for y in traces.values()))
            if plot in ('Tv','Tm'):self.assertEqual(points,a.crossings[plot])

    def test_migration_and_edits(self):
        c=self.examples['post_split']
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'sample.json'
            old=deepcopy(c.design)
            old.pop('loop')
            old['format']='converter-studio/2'
            path.write_text(json.dumps(old))
            doc=design.read_project(path)
            self.assertIsNone(stored(doc))
            updated=attach(doc,c.settings)
            design.save_project(path,updated)
            self.assertEqual(updated,design.read_project(path))
            stripped=design.toggle(updated,'post',False)
            self.assertEqual(stored(stripped)['sense'],'load')
            self.assertEqual(stored(stripped)['wi'],c.settings['wi'])
            self.assertIsNone(design.transform(stripped,top='boost')['loop'])
            for change in ({'wi':0},{'fz':1e8},{'r1':True},{'opto':{}},{'k':.5},{'target':float('nan')}):
                with self.assertRaises(ValueError):normalize(dict(c.settings,**change))
            with self.assertRaises(ValueError):attach(stripped,c.settings)
        buck=self.examples['buck']
        for opts,method in ((dict(target=25e3),'auto'),(dict(pm=170.),'phase')):
            with self.assertRaises(ValueError):
                synthesize(buck.design,analyze(buck.design),dict(buck.settings,**opts),method)


if __name__=='__main__':unittest.main()
