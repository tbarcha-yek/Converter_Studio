"""Signed buck input impedance, measured at the source with current into the stage."""
from copy import deepcopy
from math import tau
import unittest

import numpy as np

import analysis
from availability import preflight
from book_cases import cases
import design
from event_response import event_curve, event_options
from exact_check import _orbit
from frequency import curve, methods, sweep
from loop_analysis import calculate, plot_data
from loop_cases import loop_cases
from loop_design import compensator
import pcm_models as pcm
from symbolic import transfer


class BuckInput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.projects={c.key:c.design for c in cases()}
        cls.settings={c.key:c.settings for c in loop_cases()}

    def test_eq_25_2_pocket_and_book_measurements(self):
        d=deepcopy(self.projects['buck'])
        r=analysis.analyze(d)
        m=r.model
        hz=np.geomspace(60,m.Fs/10,80)
        s=1j*tau*hz
        z=m.R*(1+s*m.Rc*m.C)/(1+s*(m.Rc+m.R)*m.C)
        fh=1/(m.He(s)+s*m.Ts*m.mcDp)
        gx=m.Ts*m.D*(m.mcDp-1+m.D/2)/m.L
        rx=m.L/(m.Ts*(m.mcDp-.5))
        y=-m.Vo*m.Io/m.Vg**2+(m.D+m.Io/m.Vg*(s*m.L+z))*gx*fh/(1+z*fh/rx)
        pocket=curve(d,r,'Zin','pocket',hz)
        np.testing.assert_allclose(pocket,1/y,rtol=1e-12)
        exact=event_curve(d,r,'Zin',hz)
        # Chapter 25, p. 316 gives the range of the averaged approximation.
        self.assertLess(np.max(abs(abs(pocket/exact)-1)),.04)
        self.assertLess(np.max(abs(np.angle(pocket/exact,deg=True))),3.)
        self.assertTrue(np.all(exact.real < 0))
        # At the null of the line gain Eq. 25.2 gives -Vg²/P exactly.
        d['parts']['control']['se']=m.Sf/2000
        null=curve(d,analysis.analyze(d),'Zin','pocket',hz)
        np.testing.assert_allclose(null,-11**2/25,rtol=1e-12)

    def test_default_sync_sweeps_and_port_sign(self):
        d=design.make('buck',rect='MOSFET')
        r=analysis.analyze(d)
        self.assertFalse(preflight(d).limited)
        self.assertEqual(set(methods(d,r,'Zin')),{'pocket','refined','exact'})
        a=sweep(d,r,'Zin',('pocket','refined','exact'),'first',5,24500,61)
        self.assertEqual(a.at,'source')
        self.assertEqual(len(a.responses),3)
        for x in a.responses.values():
            self.assertTrue(np.all(np.isfinite(x)))
            self.assertLess(x[0].real,0)
        # The companion uses 1 µΩ minimum. With those two channel
        # resistances this new circuit must match Buck.netlist exactly.
        d['parts']['q1']['ron']=d['parts']['d1']['ron']=pcm.RMIN*1000
        r=analysis.analyze(d)
        ref=pcm.Buck(Vg=11,Vo=5,L=37.5e-6,C=400e-6,Rc=.02,R=1,
                     Fs=50000,Ri=.33,Se=26400).netlist()
        hz=np.geomspace(1,24000,17)
        for name in ('Zin','Gvc','Gvg','Zo'):
            np.testing.assert_allclose(event_curve(d,r,name,hz),getattr(ref,name)(1j*tau*hz),
                                       rtol=1e-8,atol=1e-11)

    def test_sync_direct_switches_and_power(self):
        for load in (5.,.1):
            d=design.make('buck',rect='MOSFET')
            d['parts']['load']['io']=load
            d['parts']['l1']['dcr']=35.
            d['parts']['control'].update(tf=50.,td=90.)
            r=analysis.analyze(d)
            e=_orbit(d,r)
            self.assertEqual(e.names,['Q1','Q2'])
            self.assertAlmostEqual(e.D,(e.ttrip[0]+90e-9)/r.model.Ts)
            self.assertAlmostEqual(e.tf,50e-9)
            t,w=e.wave({'i':'iL','v':lambda k:e.net.vrow(k,'out'),
                        'q1':lambda k:e.net.irow(k,'Q1'),'q2':lambda k:e.net.irow(k,'Q2')},
                       npts=257)
            def mean(x):
                return np.dot(np.diff(t),(x[:-1]+x[1:])/2)/e.T
            self.assertEqual(min(w['i'])<0,load==.1)
            self.assertAlmostEqual(mean(w['v']),5.,places=6)
            self.assertAlmostEqual(mean(w['q1']),e.Iin(),places=6)
            load_power=w['v']**2/r.model.R
            losses=(.008*w['q1']**2+.004*w['q2']**2+.035*w['i']**2
                    +.02*(w['i']-w['v']/r.model.R)**2)
            self.assertAlmostEqual(mean(load_power+losses),e.Iin()*e.Vg,delta=2e-6)

    def test_filtered_input_plane_and_capacitor_branches(self):
        d=design.make('buck',rect='MOSFET',options=['input','input_rc','post','rc1','rc2'],banks=(2,2))
        p=d['parts']
        p['load'].update(type='Constant current')
        r=analysis.analyze(d)
        self.assertLess(r.model.Vg,p['vg']['v'])
        source=analysis.source(d)
        unfiltered=design.toggle(d,'input',False)
        unfiltered['parts']['vg']['v']=r.model.Vg
        bare=analysis.analyze(unfiltered)
        hz=np.r_[0.,np.geomspace(20,20000,25)]
        series,shunt=source._ladder(1j*tau*hz)
        for method in ('pocket','refined'):
            z=curve(unfiltered,bare,'Zin',method,hz)
            np.testing.assert_allclose(curve(d,r,'Zin',method,hz),series+1/(shunt+1/z),rtol=1e-11)
        self.assertTrue(np.isfinite(event_curve(d,r,'Zin',hz)).all())
        self.assertTrue(np.isfinite(event_curve(d,r,'Gvg',hz,'first')).all())

    def test_closed_voltage_loop_and_multiphase(self):
        for case,tap in [('buck','load'),('multi','load'),('post','split')]:
            d=deepcopy(self.projects[case])
            settings=self.settings['post_split' if tap=='split' else case]
            result=calculate(d,settings)
            m=result.r.model
            s=1j*tau*result.hz
            first=pcm.pocket(m,s,at='first')
            sensed=pcm.pocket(m,s)[0]
            if tap=='split':
                p=result.params
                sensed=(sensed+s*p['tau']*first[0])/(p['k']+s*p['tau'])
            tv=sensed*compensator(result.params,s)
            z=m.Znet(s)[0]
            gain=first[1]/(z*(1+tv))
            expected=1/(-m.D*m.Io/m.Vg+(m.D+m.Io/m.Vg*(s*m.L/m.N+z))*gain)
            traces,unit,_,_=plot_data(result,'Zin')
            self.assertEqual(unit,'Ω')
            np.testing.assert_allclose(traces['Analytical'],expected,rtol=1e-9)
            self.assertEqual('Switching' in traces,case=='buck')
            if case=='multi':
                self.assertEqual(set(methods(d,result.r,'Zin')),{'pocket','refined'})
                self.assertTrue(event_options(d,result.r)['Zin'])

    def test_dcm_stays_in_the_switching_model(self):
        d=deepcopy(self.projects['buck_dcm'])
        r=analysis.analyze(d)
        self.assertEqual(set(methods(d,r,'Zin')),{'exact'})
        with self.assertRaisesRegex(ValueError,'CCM'):
            transfer(d,r,'Zin')
        self.assertTrue(np.isfinite(event_curve(d,r,'Zin',[100.,1000.])).all())


if __name__=='__main__':
    unittest.main()
