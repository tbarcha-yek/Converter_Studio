"""Frequency-axis, phase, probe, navigation and vector export checks."""
import math
import unittest
import xml.etree.ElementTree as ET

import numpy as np

import ui
from bode_view import BodeView, bode_arrays, _parse_hz, _sample


class ResponseMath(unittest.TestCase):
    def test_unwrap_and_register_overlays(self):
        angles = np.array([-179., -190., -260., -370., -480., -590.])
        values = np.exp(1j*np.deg2rad(angles))
        series = {'Analytical': values, 'Exact': 10*values*np.exp(-1j*np.deg2rad(2.))}
        curves = bode_arrays(series)
        np.testing.assert_allclose(curves['Analytical'][0], 0., atol=1e-12)
        np.testing.assert_allclose(curves['Analytical'][1], angles)
        np.testing.assert_allclose(curves['Exact'][0], 20.)
        np.testing.assert_allclose(curves['Exact'][1], angles-2.)

    def test_phase_sign_and_missing_values(self):
        data = np.array([1., 0., -1., complex(np.nan, 0), -1.+1e-12j])
        mag, phase = bode_arrays({'test': data})['test']
        self.assertTrue(np.isneginf(mag[1]))
        self.assertTrue(np.isnan(mag[3]))
        self.assertTrue(np.isnan(phase[[1, 3]]).all())
        np.testing.assert_allclose(phase[[0, 2, 4]], [0, -180, -180], atol=1e-9)
        x = np.arange(len(data))
        self.assertTrue(math.isnan(_sample(x, mag, .5)))
        self.assertTrue(math.isnan(_sample(x, phase, 1.5)))
        self.assertEqual(_sample(x, mag, 1.), -math.inf)
        self.assertEqual(_sample(x, mag, 2.), 0.)

    def test_probe_input_and_curve_lengths(self):
        for text in ('2500', '2.5e3 Hz', '2.5kHz', '2.5 k', '.0025 MHz'):
            self.assertAlmostEqual(_parse_hz(text), 2500.)
        self.assertEqual(_parse_hz('300 mHz'), .3)
        for text in ('1+2', '3 V', '', 'nan', '25 kW'):
            with self.assertRaises(ValueError):
                _parse_hz(text)
        with self.assertRaises(ValueError):
            bode_arrays({'a': [1, 2], 'b': [1]})


class BodeDisplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            cls.root = ui.tk.Tk()
        except ui.tk.TclError as exc:
            raise unittest.SkipTest('Needs a desktop display') from exc
        ui.setup(cls.root)
        cls.root.geometry('940x315+0+0')
        cls.errors = []
        cls.root.report_callback_exception = lambda *args: cls.errors.append(args[1])

    @classmethod
    def tearDownClass(cls):
        cls.root.destroy()

    def setUp(self):
        self.view = BodeView(self.root)
        self.view.pack(fill='both', expand=True)
        self.freq = np.array([10., 100., 1000., 10000., 100000.])
        self.response = np.array([1., -10j, -100., 10j, 1.])
        self.view.set_data(self.freq, {'Analytical': self.response}, fs=50000)
        self.root.update()

    def tearDown(self):
        self.view.destroy()
        self.root.update()
        if self.errors:
            raise self.errors.pop(0)

    def test_cursor_probe_and_clock_zoom(self):
        b = self.view
        db, phase = b.probe(math.sqrt(1000.))['Analytical']
        self.assertAlmostEqual(db, 10.)
        self.assertAlmostEqual(phase, -45.)
        self.assertIn('Interpolated', b.status.cget('text'))
        self.assertEqual(len(b.cv.find_withtag('probe')), 3)
        b.entry.delete(0, 'end')
        b.entry.insert(0, '1 kHz')
        b._enter()
        self.assertTrue(b.locked)
        self.assertEqual(b.cursor, 1000.)
        self.assertIn('Sweep sample', b.status.cget('text'))
        b.cv.event_generate('<MouseWheel>', delta=120, x=200, y=80)
        self.root.update()
        self.assertAlmostEqual(b.right-b.left, 2.)
        self.assertEqual(b.cursor, 1000.)
        b.fit()
        b._step(1)
        self.root.update()
        self.assertEqual((b.left, b.right), (1., 5.))
        self.assertEqual(b.cursor, 10000.)
        b.cv.event_generate('<Button-1>', x=200, y=80)
        self.assertFalse(b.locked)

    def test_svg_and_zero_phase(self):
        view = self.view
        data = {'Analytical': self.response, 'Refined': 1.2*self.response,
                'Exact': np.zeros_like(self.response)}
        view.set_data(self.freq, data, unit='Ω', title='Zo <load> & ESR', fs=50000)
        self.root.update()
        self.assertEqual(view.readouts[-1][1].cget('text'), '—')
        doc = ET.fromstring(view.svg())
        text = ''.join(doc.itertext())
        for label in ('Zo <load> & ESR', 'Ω', 'Fs/2', 'Phase (°)', *data):
            self.assertIn(label, text)
        for el in doc.iter('{http://www.w3.org/2000/svg}polyline'):
            self.assertTrue(all(math.isfinite(float(n)) for n in el.get('points').replace(',', ' ').split()))
        view.set_data(self.freq, {'Zero': np.zeros_like(self.response)})
        self.root.update()
        self.assertIn('No finite response', view.svg())
        self.assertEqual(view.probe(2500.)['Zero'][0], -math.inf)
        self.assertEqual(len(view.cv.find_withtag('probe')), 0)

    def test_invalid_request_leaves_current_data_intact(self):
        with self.assertRaises(ValueError):
            self.view.probe(1.)
        self.view.entry.delete(0, 'end')
        self.view.entry.insert(0, '0 Hz')
        self.view._enter()
        self.root.update()
        self.assertEqual(self.view.status.cget('fg'), ui.WARN)
        self.assertIn('10 Hz', self.view.status.cget('text'))
        for bad in ([10, 10], [2, 1], [0, 2], [1, np.nan]):
            with self.assertRaises(ValueError):
                self.view.set_data(bad, {'x': [1, 2]})
        with self.assertRaises(ValueError):
            self.view.set_data([1, 2], {'x': [1]})
        self.assertIn('Analytical', self.view.probe(250.))


if __name__ == '__main__':
    unittest.main()
