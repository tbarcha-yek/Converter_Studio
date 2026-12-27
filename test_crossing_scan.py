"""Regressions for the sampled loop response and its unity crossings."""
from copy import deepcopy
import unittest
import numpy as np

from design import toggle
from loop_analysis import calculate, plot_data
from loop_cases import loop_cases


class CrossingScan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples={c.key:c for c in loop_cases()}

    def test_fixed_network_ignores_inactive_target(self):
        c=self.examples['buck']
        fast,slow=(calculate(c.design,dict(c.settings,wi=10.,target=f)) for f in (5000.,100.))
        np.testing.assert_array_equal(fast.hz,slow.hz)
        self.assertLess(fast.hz[0],4.)
        self.assertEqual(fast.crossings,slow.crossings)
        self.assertAlmostEqual(fast.metrics['fc'],4.123898,places=5)
        self.assertAlmostEqual(fast.metrics['pm'],89.9907,places=3)

    def test_multiple_decades_and_scan_limit(self):
        c=self.examples['buck']
        small=calculate(c.design,dict(c.settings,wi=.01))
        self.assertLess(small.hz[0],small.metrics['fc'])
        self.assertLess(small.metrics['fc'],.01)
        tiny=calculate(c.design,dict(c.settings,wi=1e-6))
        self.assertIsNone(tiny.metrics['fc'])
        self.assertTrue(any('Lower sweep limit' in note for note in tiny.notes))

    def test_narrow_resonance(self):
        c=self.examples['post_load']
        d=toggle(deepcopy(c.design),'rc2',False)
        d['parts']['load']['io']=.1
        for name,field in [('lf','dcr'),('c1','esr'),('cf1','esr')]:
            d['parts'][name][field]=.1  # mΩ
        sized=calculate(d,dict(c.settings,target=17820.),'gain')
        self.assertIn(17820.,sized.hz)
        # Reopen fixed hardware with an unrelated target. The resonance
        # must be found by the scan itself, without the design hint.
        fixed=calculate(d,dict(sized.params,target=5000.))
        for result in (sized,fixed):
            self.assertTrue(np.all(np.diff(result.hz)>0))
            for key,roots in [('Tv',[233.840725,17788.217602,17805.419679]),
                              ('Analytical',[234.068577,17779.625323,17820.])]:
                f,pm,dirs=zip(*result.crossings[key])
                self.assertEqual(dirs,('down','up','down'))
                np.testing.assert_allclose(f,roots,rtol=0.,atol=.001)
                self.assertLess(pm[-1],-100.)
            self.assertTrue(any('Multiple crossings' in note for note in result.notes))
            self.assertAlmostEqual(result.metrics['fc'],233.840725,places=4)
            data=plot_data(result,'Tv')[0]
            for y in data.values():self.assertEqual(y.shape,result.hz.shape)
            # The exported response must actually show the excursion.
            region=(result.hz>17788)&(result.hz<17806)
            self.assertGreater(np.max(abs(data['Tv'][region])),1.01)


if __name__=='__main__':
    unittest.main()
