"""Native dialog checks. Numerical verification has its own test suite."""
import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import time
import unittest
from unittest.mock import Mock, patch

from converter_studio import Studio, tk
from loop_book_view import LoopExamples, filedialog
from loop_settings import stored


class LoopExampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            cls.root=tk.Tk()
        except tk.TclError as err:
            raise unittest.SkipTest(f'No desktop display available ({err})') from err
        cls.app=Studio(cls.root)
        cls.errors=[]
        cls.root.report_callback_exception=lambda *info:cls.errors.append(info[1])
        cls.root.update()

    @classmethod
    def tearDownClass(cls):
        cls.root.destroy()

    def setUp(self):
        self.view=LoopExamples(self.app)
        self.view.window.geometry('900x530+5+5')
        self.root.update()

    def tearDown(self):
        if self.view.window.winfo_exists():
            self.view.close()
        self.root.update()
        if self.errors:
            raise self.errors.pop(0)

    def wait_for_checks(self):
        stop=time.monotonic()+25
        while self.view.pending and not self.errors:
            self.root.update()
            self.assertLess(time.monotonic(),stop)
            time.sleep(.01)
        self.root.update()

    def test_selected_check_and_csv(self):
        b=self.view
        self.wait_for_checks()
        self.assertTrue(b.results['buck'])
        self.assertTrue(all(r.passed for r in b.results['buck']))
        b.populate('forward')
        self.assertTrue(all(c.design['top']=='forward' for c in b.visible))
        b.select(next(i for i,c in enumerate(b.visible) if c.key=='clamp_36'))
        b.start(selected=True)
        self.wait_for_checks()
        b.populate('fly')
        b.review_difference()
        self.assertEqual(b.current().key,'clamp_36')
        with TemporaryDirectory() as folder:
            path=Path(folder)/'checks.csv'
            with patch.object(filedialog,'asksaveasfilename',return_value=str(path)):
                b.export()
            with path.open(encoding='utf-8-sig') as stream:
                rows=list(csv.DictReader(stream))
            self.assertEqual({r['Case'] for r in rows},{'clamp_36','buck'})
            self.assertEqual([r['Metric'] for r in rows if r['Result']=='FAIL'],['tm_fc'])

    def test_stop_cancel_and_open_split(self):
        b=self.view
        b.stop()
        b.start()
        b.stop()
        self.assertIsNone(b.timer)
        self.assertIsNone(b.pending)
        b.populate('buck')
        b.select(next(i for i,c in enumerate(b.visible) if c.key=='post_split'))
        with patch.object(self.app,'may_leave',return_value=False):
            b.open_case()
        self.root.update()
        self.assertIs(self.app.book,b)
        self.assertEqual(b.window.grab_current(),b.window)
        results=Mock()
        with patch.object(self.app,'analyze',side_effect=lambda:setattr(self.app,'results',results)):
            b.open_case()
        results.select.assert_called_once_with('Voltage loop')
        self.app.results=None
        self.assertIsNone(self.app.book)
        self.assertEqual(stored(self.app.doc)['sense'],'split')
        self.assertEqual(stored(self.app.doc)['wi'],11941.13)
        self.assertIsNone(self.app.path)
