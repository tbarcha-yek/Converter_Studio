"""Tests for reconstruction independent of the book-case comparison runner."""
from copy import deepcopy
import unittest

import numpy as np

from analysis import analyze
from book_cases import cases
from design import insert_cap, toggle
from waves import _stats


class WaveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.designs = {c.key:c.design for c in cases()}

    def run_case(self, key):
        return analyze(deepcopy(self.designs[key]))

    def test_two_clocks_and_finite_edges(self):
        for key in ('buck','multi','two','reset','clamp','push','doubler','pwm','shift',
                    'boost','bb','fly_a','fly_b','fly_c'):
            with self.subTest(key=key):
                result = self.run_case(key)
                w = result.wave
                self.assertEqual(w.time[0],0.)
                self.assertEqual(w.time[-1],2*w.period)
                self.assertTrue((np.diff(w.time)>=0.).all())
                self.assertTrue((np.diff(w.time)==0.).any())
                for _,v in w.traces.values():
                    self.assertEqual(v.shape,w.time.shape)
                    self.assertTrue(np.isfinite(v).all())
                for stress in w.stresses:
                    self.assertGreaterEqual(stress.peak+1e-10,stress.rms)
                    self.assertGreaterEqual(stress.rms+1e-10,abs(stress.mean))
                self.assertAlmostEqual(result.values['Q1_blocking'],
                                       max(w.traces['Q1 voltage'][1]),places=8)

    def test_narrow_pulse_integral(self):
        dt = 1e-8
        t = np.array([0.,dt,dt,1.])
        self.assertEqual(_stats(t,np.array([0.,6.,0.,0.])),(6.,np.sqrt(12*dt),3*dt))

    def test_buck_rms_and_zero_current_interval(self):
        r = self.run_case('buck_dcm')
        v = r.values
        self.assertEqual(r.mode,'DCM')
        self.assertGreater(v['idle'],0.)
        self.assertAlmostEqual(v['Q1_rms'],v['Ipk']*np.sqrt(v['D']/3))
        self.assertAlmostEqual(v['D1_rms'],v['Ipk']*np.sqrt(v['Ds']/3))
        self.assertAlmostEqual(v['L1_mean'],v['Io'])
        self.assertAlmostEqual(v['L1_rms']**2,v['Q1_rms']**2+v['D1_rms']**2)
        self.assertAlmostEqual(min(r.wave.traces['L1 current'][1]),0.)

    def test_forced_ccm_keeps_negative_current(self):
        d = deepcopy(self.designs['buck_dcm'])
        d['parts']['d1'].update(type='MOSFET',ron=0.,dead=0.)
        r = analyze(d)
        self.assertEqual(r.mode,'Forced CCM')
        self.assertLess(min(r.wave.traces['SR1 current'][1]),0.)
        self.assertAlmostEqual(r.values['Io'],r.values['Q1_mean'] + r.values['SR1_mean'])

    def test_four_phase_example(self):
        # §17.8, p. 142. These compare the displayed waveforms including
        # phase cancellation, not values computed on a single phase.
        v = self.run_case('multi').values
        self.assertAlmostEqual(v['isum_pp'],1.75,places=2)
        self.assertAlmostEqual(v['iin_ac_rms'],4.89,places=2)
        self.assertAlmostEqual(v['vout_pp']*1e3,1.66,places=2)
        self.assertAlmostEqual(sum(v[f'L{i}_mean'] for i in range(1,5)),40.)

    def test_exact_interleaving_null(self):
        d = deepcopy(self.designs['multi'])
        d['parts']['vg']['v'] = 3.2  # 4D=1
        v = analyze(d).values
        self.assertEqual(v['isum_pp'],0.)
        self.assertEqual(v['vout_pp'],0.)
        self.assertGreater(v['iin_ac_rms'],1.)

    def test_bridge_balance_and_blocking(self):
        for key in ('push','doubler','pwm','shift','shift_dbl','sr_shift'):
            with self.subTest(key=key):
                r = self.run_case(key)
                v = r.values
                rect = 'SR' if key.startswith('sr_') else 'D'
                self.assertAlmostEqual(v[rect+'1_mean'],v['Io']/2)
                self.assertAlmostEqual(v[rect+'2_mean'],v['Io']/2)
                self.assertAlmostEqual(v['Q1_rms'],v['Q2_rms'])
                self.assertAlmostEqual(v['Q1_blocking'],v['Vsw'])
                self.assertAlmostEqual(v[rect+'1_blocking'],v['Vrr'])
                traces = r.wave.traces
                output = 'Total inductor' if r.model.doubler else 'L1 current'
                np.testing.assert_allclose(traces[rect+'1 current'][1]+traces[rect+'2 current'][1],
                                           traces[output][1],rtol=1e-12)

    def test_synchronous_bridge_reversal(self):
        for key in ('sr_push','sr_doubler','sr_pwm'):
            with self.subTest(key=key):
                d=deepcopy(self.designs[key])
                d['parts']['load']['io']=.1
                result=analyze(d)
                self.assertEqual(result.mode,'Forced CCM')
                self.assertLess(min(result.wave.traces['Q1 current'][1]),0.)
                self.assertAlmostEqual(result.values['Q1_peak'],result.model.Ip,places=8)

    def test_flyback_without_leakage(self):
        d=deepcopy(self.designs['fly_c'])
        d['parts']['xfmr']['llk']=0.
        r=analyze(d)
        self.assertEqual(r.values['Dc1_rms'],0.)
        self.assertAlmostEqual(r.values['Q1_blocking'],(r.model.Vg+r.model.Vor)/2)
        self.assertAlmostEqual(r.values['Q1_blocking'],max(r.wave.traces['Q1 voltage'][1]))

    def test_flyback_charge_and_return(self):
        # §§24.7 and 24.12, pp. 296 and 307. Printed RMS currents of
        # the rectifier and corresponding output-bank ripple currents.
        for key,rect,rms in [('fly_a',2.78,1.9),('fly_b',3.33,2.7),('fly_c',2.55,None)]:
            with self.subTest(key=key):
                r = self.run_case(key)
                v = r.values
                self.assertAlmostEqual(v['D1_mean'],v['Io'])
                self.assertAlmostEqual(v['D1_rms'],rect,places=2)
                if rms:
                    self.assertAlmostEqual(v['ic_rms'],rms,places=1)
                    self.assertAlmostEqual(v['Dc_mean']*v['Vcl'],v['Pcl'])
                else:
                    self.assertAlmostEqual(v['Dc1_mean']*v['Vg'],v['Pret'])
                    self.assertLess(min(r.wave.traces['Input current'][1]),0.)

    def test_parallel_parts_and_rc_current_share(self):
        d,k = insert_cap(self.designs['boost'])
        d = toggle(d,'rc1',True)
        p = d['parts']
        p[k]['qty'] = 3
        for r1,r2 in ((20.,1.),(0.,0.),(20.,0.)):
            with self.subTest(r1=r1,r2=r2):
                p['c1']['esr'],p[k]['esr'] = r1,r2
                traces = analyze(d).wave.traces
                first = traces['C1 current'][1]
                other = traces['C2 each current'][1]
                damping = traces['RC1 current'][1]
                np.testing.assert_allclose(first+3*other+damping,traces['First bank current'][1],
                                           atol=1e-10)

    def test_input_and_post_network_kcl(self):
        d = toggle(toggle(self.designs['post'],'input',True),'input_rc',True)
        d = toggle(d,'parallel',True)
        w = analyze(d).wave
        trace = lambda k:w.traces[k][1]
        np.testing.assert_allclose(trace('Lg current')-trace('Input current'),
                                   trace('Cg current')+trace('Input RC current'),atol=1e-10)
        np.testing.assert_allclose(trace('Load bank current'),
                                   trace('Cf1 current')+trace('RC2 current'),atol=1e-10)
        self.assertGreater(w.metrics['vin_pp'],0.)
        self.assertLess(w.metrics['vout_pp'],w.metrics['v1_pp'])


if __name__=='__main__':
    unittest.main()
