"""Checks for switching edges, scope navigation and exported waveform records."""
import csv
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import ui
from scope_view import ScopeView, waveform_csv, _at, _window

TIME = (0., .5, .5, 1., 1., 1.5, 1.5, 2.)
CURRENT = (1., 3., 0., 0., 0., 0., 0., 0.)
TRACES = {
    'Q1 current': ('A', CURRENT),
    'Q2 current': ('A', CURRENT[4:] + CURRENT[:4]),
    'Output ripple': ('mV', tuple(x - 1. for x in TIME)),
    'Drive': ('V', (1.,) * len(TIME)),
    'Input current': ('A', CURRENT[:4] * 2),
}


class TraceTests(unittest.TestCase):
    def test_read_after_switching_edge(self):
        self.assertEqual(_at(.25, TIME, CURRENT), 2.)
        self.assertAlmostEqual(_at(.5 - 1e-9, TIME, CURRENT), 3.)
        self.assertEqual(_at(.5, TIME, CURRENT), 0.)
        self.assertEqual(_at(2., TIME, CURRENT), 0.)

    def test_clipping_keeps_both_sides_and_correct_order(self):
        self.assertEqual(list(_window(TIME, CURRENT, .25, .75)),
                         [(.25, 2.), (.5, 3.), (.5, 0.), (.75, 0.)])
        self.assertEqual(list(_window(TIME, CURRENT, 1.75, 2.25)),
                         [(1.75, 0.), (2., 0.), (2., 1.), (2.25, 2.)])
        self.assertEqual(list(_window(TIME, CURRENT, .125, .375)),
                         [(.125, 1.5), (.375, 2.5)])

    def test_csv_retains_coincident_samples_and_all_channels(self):
        stream = io.StringIO(waveform_csv(TIME, TRACES).lstrip('\ufeff'))
        data = list(csv.reader(stream))
        self.assertEqual(data[0][0], 'Time (s)')
        self.assertEqual(data[0][-1], 'Input current (A)')
        self.assertEqual(len(data), len(TIME) + 1)
        self.assertEqual(tuple(float(r[0]) for r in data[1:]), TIME)
        self.assertEqual(tuple(float(r[1]) for r in data[1:]), CURRENT)


class ScopeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            cls.root = ui.tk.Tk()
        except ui.tk.TclError as exc:
            raise unittest.SkipTest('Needs a desktop display') from exc
        ui.setup(cls.root)
        cls.root.geometry('900x425+0+0')
        cls.errors = []
        cls.root.report_callback_exception = lambda *args: cls.errors.append(args[1])

    @classmethod
    def tearDownClass(cls):
        cls.root.destroy()

    def setUp(self):
        self.view = ScopeView(self.root, TIME, TRACES, 1.)
        self.view.pack(fill='both', expand=True)
        self.root.update()

    def tearDown(self):
        self.view.destroy()
        self.root.update()
        if self.errors:
            raise self.errors.pop(0)

    def select(self, picker, index):
        picker.current(index)
        picker.event_generate('<<ComboboxSelected>>')
        self.root.update()

    def test_change_and_swap_channels(self):
        view = self.view
        self.select(view.rows[1][1], 0)
        self.assertEqual(view.channels[:2], ['Q2 current', 'Q1 current'])
        self.select(view.rows[0][1], 4)
        self.select(view.trace_picker, 1)
        self.assertEqual(len(view.rows), 2)
        self.assertEqual(view.rows[0][1].get(), 'Input current')
        self.assertEqual(view.rows[0][2].cget('text'), '2 A')
        self.assertEqual(view.rows[0][3].cget('text'), '3 A p-p')

    def test_cursor_zoom_fit_and_export(self):
        view = self.view
        self.select(view.span_picker, 2)
        self.assertEqual(view.duration, 4.)
        point = dict(x=view.left + view.width // 3, y=50)
        view.cv.event_generate('<Button-1>', **point)
        pinned = view.cursor
        view.cv.event_generate('<Motion>', x=view.right, y=20)
        self.assertTrue(view.locked)
        self.assertEqual(view.cursor, pinned)
        view.cv.event_generate('<MouseWheel>', delta=120, **point)
        self.root.update()
        self.assertEqual(view.duration, 2.)
        self.assertAlmostEqual((pinned - view.start) / view.duration, pinned / 4.)
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'scope.csv'
            with patch('scope_view.filedialog.asksaveasfilename', return_value=str(path)):
                view.export()
            self.assertEqual(path.read_bytes(), waveform_csv(TIME, TRACES).encode())
        view.fit()
        self.root.update()
        self.assertEqual((view.start, view.duration), (0., 4.))
        self.assertEqual(len(view.cv.find_withtag('cursor')), 5)


if __name__ == '__main__':
    unittest.main()
