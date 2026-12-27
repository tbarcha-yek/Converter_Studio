"""Open-loop event responses against printed values and the companion API."""
from copy import deepcopy
import unittest
from unittest.mock import patch

import numpy as np

import analysis
from book_cases import cases
import design
from event_response import event_curve, event_note, event_options, event_pole
from exact_check import _orbit
import pcm_models as pcm


class EventResponses(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.projects = {c.key:c.design for c in cases()}

    def solve(self, key):
        d = deepcopy(self.projects[key])
        return d, analysis.analyze(d)

    def check_printed(self, measured, expected):
        # Every reference below is printed to two places.
        np.testing.assert_allclose(measured, expected, atol=.005, rtol=0.)

    def test_printed_buck_exact_columns_and_input_impedance(self):
        # Pocketbook (13), p. 86. Include injections above Fs/2 and Fs.
        d, r = self.solve('buck')
        hz = np.array([100, 1000, 5000, 20000, 24900, 40000, 75300])
        self.check_printed(20*np.log10(abs(event_curve(d, r, 'Gvc', hz))),
                           [8.06, .63, -12.21, -20.61, -22.36, -35.34, -33.84])
        self.check_printed(20*np.log10(abs(event_curve(d, r, 'Gvg', hz))),
                           [-40.83, -48.08, -57.77, -55.56, -54.72, -58.11, -62.56])
        self.check_printed(abs(event_curve(d, r, 'Zin', [100,5000])), [5.04,4.86])

    def test_printed_two_stage_and_push_pull(self):
        # p. 86 and the output of the example script in Chapter 20.
        d, r = self.solve('post')
        self.check_printed(20*np.log10(abs(event_curve(d, r, 'Gvc', 15000))), [-19.21])
        d, r = self.solve('push')
        hz = [1000,15000,50000,90000]
        self.check_printed(20*np.log10(abs(event_curve(d, r, 'Gvc', hz))),
                           [10.86,-10.06,-16.54,-24.44])

    def test_printed_exact_dc_gains(self):
        # Direct stages in Chapters 18 through 20, indirect and DCM on p. 86.
        refs = {'two':6.34, 'clamp':6.11, 'push':5.73, 'doubler':5.61,
                'pwm':5.73, 'shift':5.61, 'boost':31.01, 'bb':22.92,
                'fly_a':11.25, 'fly_b':14.31, 'fly_c':9.04, 'buck_dcm':15.39}
        for key, expected in refs.items():
            with self.subTest(key=key):
                d,r = self.solve(key)
                x = event_curve(d,r,'Gvc',0)
                self.assertEqual(x.shape,(1,))
                # Inverting buck-boost: output magnitude, without sign flip.
                self.check_printed(x.real, [expected])

    def test_complex_signs_units_order_and_repeated_samples(self):
        for key in ('post','two','bb','boost_dcm','bb_dcm','fly_b','forward_dcm'):
            with self.subTest(key=key):
                d, r = self.solve(key)
                expected = pcm.Exact(r.model)
                f = np.array([1e3, 0., 43., 1e3, .497*r.model.Fs])
                for ch in ('Gvc','Gvg','Zo','Zin'):
                    actual = event_curve(d,r,ch,f)
                    self.assertTrue(np.iscomplexobj(actual))
                    np.testing.assert_allclose(actual, getattr(expected,ch)(2j*np.pi*f),
                                               rtol=1e-9, atol=1e-11)
                    self.assertEqual(actual[0],actual[3])

    def test_first_bank_matches_secondary_filter_equation(self):
        for choice in ('diode', 'ideal', 'input', 'constant current', 'constant power'):
            with self.subTest(choice=choice):
                d = deepcopy(self.projects['post'])
                if choice=='diode':
                    d['parts']['d1']['type']='Diode'
                if choice=='input':
                    d = design.toggle(d,'input',True)
                if choice.startswith('constant'):
                    d['parts']['load']['type'] = choice.capitalize()
                r = analysis.analyze(d)
                m = r.model
                hz = np.array([0.,120.,15e3,50e3])
                s = 2j*np.pi*hz
                s[0] = .001j
                g = {'constant current':0.,'constant power':-1.}.get(choice,1.)/m.R
                y = g+sum(s*c/(1.+s*c*esr) for c,esr in m.bank2)
                z = m.RLf+s*m.Lf
                for channel in ('Gvc','Gvg','Zo'):
                    vo = event_curve(d,r,channel,hz)
                    v1 = event_curve(d,r,channel,hz,at='first')
                    # I_Lf equals the current into the load and the load bank
                    # less the independent test current into the load node.
                    expected = vo+z*(y*vo-int(channel=='Zo'))
                    np.testing.assert_allclose(v1, expected, rtol=1e-8, atol=1e-11)
                np.testing.assert_allclose(event_curve(d,r,'Zin',hz,'first'),
                                           event_curve(d,r,'Zin',hz))

    def test_input_filter_uses_upstream_voltage(self):
        d,r = self.solve('input_68_82')
        bus = d['parts']['vg']['v']
        self.assertLess(r.model.Vg,bus)
        m = analysis._base(d,bus,[])[0]
        e = pcm.Exact(m,src=analysis.source(d))
        f = np.array([0.,1e3,10e3])
        for channel in ('Gvg','Zin'):
            np.testing.assert_allclose(event_curve(d,r,channel,f),getattr(e,channel)(2j*np.pi*f),
                                       rtol=1e-8,atol=1e-11)
        self.assertIn('input filter',event_note(d,r,'Gvg'))

    def test_cc_cpl_linearized_load(self):
        for load,cpl in [('Constant current',.5),('Constant power',1.)]:
            with self.subTest(load=load):
                d = deepcopy(self.projects['boost'])
                d['parts']['load']['type'] = load
                r = analysis.analyze(d)
                f = np.array([0.,100,10e3])
                expected = pcm.Exact(r.model,cpl=cpl).Zo(2j*np.pi*f)
                np.testing.assert_allclose(event_curve(d,r,'Zo',f),expected)
                self.assertIn('conductance',event_note(d,r,'Zo'))

    def test_invalid_frequency_and_channel(self):
        d,r = self.solve('buck')
        for invalid in (-1.,np.nan,np.inf,[],[1.,-1.],[[1.,3.]],2j,'100',True):
            with self.subTest(invalid=invalid),self.assertRaises(ValueError):
                event_curve(d,r,'Zo',invalid)
        with self.assertRaisesRegex(ValueError,'Gvc'):
            event_curve(d,r,'Tv',100.)
        with self.assertRaisesRegex(ValueError,'measurement'):
            event_curve(d,r,'Gvg',100.,at='split')

    def test_model_limitations_are_explicit(self):
        d, r = self.solve('multi')
        options = event_options(d,r)
        self.assertEqual([k for k,v in options.items() if v],['Zin'])
        self.assertTrue(np.isfinite(event_curve(d,r,'Gvc',[0.,1e3])).all())
        d2 = design.toggle(self.projects['two'],'post',True)
        r2 = analysis.analyze(d2)
        self.assertTrue(event_options(d2,r2)['Zin'])
        self.assertFalse(event_options(d2,r2,'first')['Zo'])
        self.assertTrue(np.isfinite(event_curve(d2,r2,'Zo',1e3,'first')).all())
        mixed,_ = design.insert_cap(self.projects['boost'])
        lossy = design.make('buck','multi',rect='MOSFET')
        esl = deepcopy(self.projects['buck'])
        esl['parts']['c1']['esl']=1.
        esl_result = analysis.analyze(esl)
        self.assertIn('ESL',event_note(esl,esl_result,'Gvc'))
        np.testing.assert_allclose(event_curve(esl,esl_result,'Gvc',[1000]),
                                   event_curve(*self.solve('buck'),'Gvc',[1000]))
        for project in (mixed,lossy,design.toggle(self.projects['post'],'parallel',True)):
            with self.subTest(project=project['title']):
                result = analysis.analyze(project)
                self.assertTrue(all(event_options(project,result).values()))
                with self.assertRaises(ValueError):
                    event_curve(project,result,'Gvc',1e3)

    def test_real_pole_from_open_loop_map(self):
        # Chapter 26 gives 27.3 Hz for the exact model, 27.4 Hz by hand.
        d, r = self.solve('buck_dcm')
        self.assertAlmostEqual(event_pole(d,r),27.3,places=1)
        self.assertAlmostEqual(r.model.wp/(2*np.pi),27.4,places=1)
        for key in ('two','forward_dcm'):
            d, r = self.solve(key)
            e = pcm.Exact(r.model)
            z = max(a.real for a in e.multipliers() if a.imag==0 and a.real>0)
            self.assertAlmostEqual(np.exp(-2*np.pi*event_pole(d,r)*e.T),z)
        # No ramp at 80% conversion and light load gives a growing real mode.
        d = deepcopy(self.projects['buck_dcm'])
        d['parts']['load'].update(io=.1,watts=.5)
        d['parts']['vg']['v'] = 6.25
        d['parts']['control']['se'] = 0.
        self.assertLess(event_pole(d,analysis.analyze(d)),0.)
        with self.assertRaises(ValueError):
            event_pole(*self.solve('push'))

    def test_reuse_single_orbit_and_reject_failed_solve(self):
        d, r = self.solve('buck')
        old = deepcopy(d)
        with patch('event_response._orbit',wraps=_orbit) as orbit:
            event_curve(d,r,'Gvc',1e3)
            event_curve(d,r,'Zo',2e3)
            self.assertEqual(orbit.call_count,1)
        self.assertEqual(d,old)
        d, r = self.solve('buck')
        with patch('event_response._orbit',side_effect=RuntimeError('no periodic point')):
            with self.assertRaisesRegex(ValueError,'no periodic point'):
                event_curve(d,r,'Gvc',1e3)


if __name__=='__main__':
    unittest.main()
