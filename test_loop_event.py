"""Closed-loop event regressions against printed references and the native API."""
from copy import deepcopy
from math import tau
import unittest

import numpy as np

import analysis
from book_cases import cases
import design
from loop_event import event_channels, event_metrics, event_reason, event_series, solve_event
import pcm_models as pcm


# Coefficients from the supplied script, all angular frequencies in rad/s.
COMP = {
    'buck': (11941.13, 2857.40, 125000.), 'multi': (269700., 36700., 666700.),
    'two': (14800., 4670., 266000.), 'clamp': (17600., 4670., 266000.),
    'push': (16400., 4840., 266000.), 'shift': (16400., 4840., 266000.),
    'boost': (810., 477., 103000.), 'bb': (1206., 621., 111000.),
    'fly_a': (2790., 1237., 130000.), 'fly_b': (4380., 1000., 452000.),
    'fly_c': (4650., 1177., 170000.),
}


def settings(key='buck', **changes):
    wi, wz, wp = COMP[key]
    p = dict(wi=wi, fz=wz/tau, fp=wp/tau, sense='load', tau=330e-6, k=1.1)
    p.update(changes)
    return p


class ClosedLoopEvent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.designs = {c.key:c.design for c in cases()}

    def design(self, key):
        return deepcopy(self.designs[key])

    def test_printed_margins_all_families(self):
        # §13.4, p. 86. Multiphase uses the separate 500 kHz design of §17.8.
        targets = {'buck':(12.19,25.), 'two':(14.22,100.), 'clamp':(15.01,100.),
                   'push':(13.45,73.4), 'shift':(13.77,73.5), 'boost':(12.26,17.6),
                   'bb':(11.90,18.6), 'fly_a':(12.46,22.2), 'fly_b':(13.15,None),
                   'fly_c':(12.01,None), 'buck_dcm':(28.31,None), 'multi':(13.30,250.8)}
        for key, (margin, khz) in targets.items():
            with self.subTest(key=key):
                d = self.design(key)
                cfg = settings('buck' if key == 'buck_dcm' else key)
                e = solve_event(d, analysis.analyze(d), cfg)
                m = event_metrics(e)
                self.assertTrue(m['stable'])
                self.assertEqual(m['stable'], e.stable())
                self.assertAlmostEqual(m['radius'], e.radius(), places=10)
                self.assertTrue(np.iscomplexobj(m['multipliers']))
                self.assertAlmostEqual(m['gm'], margin, delta=.005)
                self.assertAlmostEqual(m['upper'], 10**(m['gm']/20))
                if khz is not None:
                    self.assertAlmostEqual(m['fgm']/1000, khz, delta=.05)

    def test_buck_loop_definitions_and_closed_input(self):
        # p. 86. The reference buck here uses a complementary lower switch.
        d = self.design('buck')
        d['parts']['d1']['type'] = 'MOSFET'
        e = solve_event(d, analysis.analyze(d), settings())
        m = event_metrics(e)
        np.testing.assert_allclose(np.sort(m['multipliers'].real),
                                   [-.2624, .0821, .4511, .9445], rtol=0., atol=.00005)
        for ch, db in zip(('Tv','Tm','Tstar'), (-14.10,-13.67,-12.19)):
            z = event_series(e,ch,25000.)
            self.assertEqual(z.shape, (1,))
            self.assertAlmostEqual(20*np.log10(abs(z[0])), db, delta=.005)
        zin = event_series(e, 'Zin', [100., 5000.])
        np.testing.assert_allclose(abs(zin), [4.84,4.71], rtol=0., atol=.005)
        self.assertLess(zin[0].real, 0.)
        self.assertIsNone(m['lower'])
        # At the selected limiting gain the folded loop passes through −1.
        self.assertAlmostEqual(abs(event_series(e,'Tstar',m['fgm'])[0]*m['upper']+1), 0., places=10)

    def test_feedback_nodes_and_split_weight(self):
        # §13.4, §16.11. A split input senses (vo + s*tau*v1)/(k+s*tau).
        for key in ('post', 'two'):
            d = self.design(key)
            if key == 'two':
                d = design.toggle(d, 'post', True)
            r = analysis.analyze(d)
            hz = np.array([83., 1233., .27*r.model.Fs])
            s = 1j*tau*hz
            for sense, gm in (('load',7.25), ('first',11.45), ('split',11.60)):
                with self.subTest(key=key,sense=sense):
                    cfg = settings('buck' if key=='post' else 'two',sense=sense)
                    e = solve_event(d, r, cfg)
                    if key == 'post':
                        self.assertAlmostEqual(event_metrics(e)['gm'],gm,delta=.005)
                    vo, v1 = e.Gvc(s), e.Gvc(s,at='first')
                    vs = {'load':vo,'first':v1,'split':(vo+s*330e-6*v1)/(1.1+s*330e-6)}[sense]
                    a = cfg['wi']*(1+s/(tau*cfg['fz']))/(s*(1+s/(tau*cfg['fp'])))
                    np.testing.assert_allclose(event_series(e,'Tv',hz),a*vs,rtol=1e-9)
                    np.testing.assert_allclose(event_series(e,'Zo',hz),e.Zo(s,at='load'))
                    if sense != 'load':
                        self.assertTrue(event_channels(d,r,cfg)['Zin'])
                        with self.assertRaises(ValueError):
                            event_series(e,'Zin',hz)

    def test_channels_against_companion_and_open_orbit_isolation(self):
        for key, comp in (('buck','buck'), ('two','two'), ('push','push'), ('shift','shift'),
                          ('boost_dcm','boost'), ('bb_dcm','bb'), ('fly_b','fly_b')):
            with self.subTest(key=key):
                d = self.design(key)
                r = analysis.analyze(d)
                cfg = settings(comp)
                e = solve_event(d, r, cfg)
                if r.exact is not None:
                    self.assertIsNone(r.exact.ev_cl)
                    self.assertIsNot(e, r.exact)
                # Keep the same binary coefficients for the DC integrator.
                # Tm divides by 1+Y with Y close to −1 at 0.001 rad/s.
                ref = pcm.Exact(r.model, pcm.type2(cfg['wi'],tau*cfg['fz'],tau*cfg['fp']))
                hz = np.array([1900., 0., 31., 1900., .314*r.model.Fs])
                for ch, reason in event_channels(d,r,cfg).items():
                    self.assertFalse(reason)
                    z = event_series(e,ch,hz)
                    self.assertTrue(np.iscomplexobj(z))
                    self.assertEqual(z[0],z[3])
                    np.testing.assert_allclose(z,getattr(ref,ch)(1j*tau*hz),rtol=1e-8,atol=1e-10)

    def test_incremental_load_and_lower_gain_boundary(self):
        for load, cpl in (('Constant current',.5),('Constant power',1.)):
            with self.subTest(load=load):
                d = self.design('buck')
                d['parts']['d1']['type'] = 'MOSFET'
                d['parts']['load']['type'] = load
                r = analysis.analyze(d)
                e = solve_event(d,r,settings())
                m = event_metrics(e)
                ref = pcm.Exact(r.model,pcm.type2(*COMP['buck']),cpl=cpl)
                np.testing.assert_allclose(m['multipliers'],ref.multipliers(),rtol=1e-9)
                if cpl == 1:
                    self.assertAlmostEqual(m['lower'],.067,delta=.0005)
                    self.assertAlmostEqual(m['gm'],11.83,delta=.005)
                    self.assertFalse(solve_event(d,r,settings(wi=COMP['buck'][0]*.05)).stable())
                else:
                    self.assertEqual(m['lower'],0.)

    def test_source_dcr_once_and_filter_stability(self):
        # §13.4, p. 86. Same stage and controller, with and without RC damping.
        d = design.toggle(self.design('buck'),'input',True)
        d['parts']['d1']['type'] = 'MOSFET'
        d['parts']['lg'].update(uh=10,dcr=8)
        d['parts']['cg'].update(uf=100,esr=5)
        for damped, radius in ((False,1.0083),(True,.9480)):
            if damped:
                d = design.toggle(d,'input_rc',True)
                d['parts']['input_rc'].update(uf=47,ohm=.82)
            e = solve_event(d,analysis.analyze(d),settings())
            m = event_metrics(e)
            self.assertAlmostEqual(m['radius'],radius,delta=.00005)
            self.assertEqual(m['stable'],damped)
            if not damped:
                self.assertIsNone(m['gm'])

    def test_unstable_and_unresolved_margins_are_distinct(self):
        d = self.design('boost')
        r = analysis.analyze(d)
        for wi, stable in ((4050., False),(.081, True)):
            m = event_metrics(solve_event(d,r,settings('boost',wi=wi)))
            self.assertEqual(m['stable'],stable)
            for k in ('gm','fgm','upper'):
                self.assertIsNone(m[k])
            self.assertTrue(m['notes'])

    def test_eligibility_and_input_validation(self):
        d = self.design('post')
        r = analysis.analyze(d)
        for change in (dict(wi=0),dict(fz=np.inf),dict(fp=-1),dict(sense='bad'),
                       dict(sense='split',k=.5),dict(sense='split',tau=0)):
            cfg = settings(**change)
            self.assertTrue(event_reason(d,r,cfg))
            with self.assertRaises(ValueError):
                solve_event(d,r,cfg)
        for opt in ('parallel','input'):
            edited = design.toggle(d,opt,True)
            self.assertTrue(event_reason(edited,analysis.analyze(edited),settings(sense='split')))
        multi = self.design('multi')
        limits = event_channels(multi,analysis.analyze(multi),settings('multi'))
        self.assertTrue(limits['Zin'])
        self.assertFalse(limits['Tv'])
        e = solve_event(d,r,settings())
        for bad in (-1, float('nan'), [], [[1]], '5', 100j):
            with self.assertRaises(ValueError):
                event_series(e,'Tv',bad)
        with self.assertRaises(ValueError):
            event_series(e,'Gvc',100)
        with self.assertRaises(ValueError):
            event_metrics(pcm.Exact(r.model))


if __name__ == '__main__':
    unittest.main()
