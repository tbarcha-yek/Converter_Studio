"""Verify the equation views, symbolic reductions and their selected scope."""
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import design
from analysis import analyze
from equation_models import book_sheet, book_transfer, dc_sheet, simplified
from frequency import channels, methods
from math_view import event_equation, sheets_tex, texvar
from symbolic import transfer
from test_design import builds
from verify_book import catalogue


class EquationTests(unittest.TestCase):
    def test_dc_operating_equations(self):
        # Each numeric annotation is recomputed from its RHS by dc_sheet.
        for d in [case.design for case in catalogue()]+list(builds()):
            r=analyze(d)
            s=dc_sheet(d,r)
            with self.subTest(stage=design.descriptor(d),mode=r.mode):
                self.assertTrue({'D','ttrip','Dcmd','Ts','R'} <= {row[1] for row in s.rows})
                self.assertIn('Vc',s.text())
                for _,key,_,value in s.rows:
                    measured={'ttrip':'trip','tmargin':'blank'}.get(key,key)
                    if measured in r.values:
                        expected=r.values[measured]
                        self.assertAlmostEqual(float(value.split()[0]),expected,
                                               delta=max(1e-12,abs(expected)*1e-6),msg=key)
                self.assertIn('DC equations',sheets_tex([s]))

    def test_factored_responses_agree_with_plotted_graph(self):
        records=0
        for d in [case.design for case in catalogue()]+list(builds()):
            r=analyze(d)
            freq=np.geomspace(1,.49*r.model.Fs,31)
            for ch in channels(d,r):
                for method in methods(d,r,ch):
                    if method=='exact':
                        eq=book_sheet(d,r,event_equation(ch,'load'),'')
                        self.assertIn('p0',eq.text())
                        continue
                    for at in (['load','first'] if 'lf' in d['parts'] else ['load']):
                        with self.subTest(stage=design.descriptor(d),ch=ch,method=method,node=at):
                            t=transfer(d,r,ch,method,at)
                            b=book_transfer(d,r,t)
                            np.testing.assert_allclose(b.response(freq),t.response(freq),
                                                       rtol=1e-8,atol=1e-10)
                            records+=1
        self.assertGreater(records,800)

    def test_sync_buck_book_form_and_preview(self):
        d=design.make(rect='MOSFET')
        d['parts']['control'].update(td=60.,tf=12.)
        base=deepcopy(d)
        r=analyze(d)
        for key in ('delay','dead','timing','ideal'):
            copy,rr,note=simplified(d,r,key)
            p=copy['parts']
            self.assertEqual(p['control']['td'],60 if key=='dead' else 0)
            self.assertEqual(p['control']['tf'],12 if key=='dead' else 0)
            self.assertEqual(p['d1']['dead'],20 if key=='delay' else 0)
            self.assertEqual(d,base)
            self.assertIn('unchanged',note)
        self.assertEqual(rr.model.D,5/11)
        for ch in ('Gvc','Gvg','Zo','Zin','Ti'):
            t=transfer(copy,rr,ch)
            b=book_sheet(copy,rr,t,'')
            x=sheets_tex([b])
            if ch=='Gvc':
                self.assertIn('Eq. 8.5',x)
                self.assertIn('F_{h}',x)
                self.assertIn('R_{x}',x)
                self.assertIn('Q_{p}',x)
                self.assertIn(r'\hat{v}_{o}',x)
                self.assertNotIn('eps',b.params)
                self.assertAlmostEqual(t.evaluate(0).real,2.59,delta=.005)
            if ch=='Zin':
                self.assertIn('Yin',b.text())
                self.assertIn('25.2',b.text())
        self.assertEqual(texvar('iLHat'),r'\hat{\imath}_{L}')
        self.assertEqual(texvar('dHat'),r'\hat{d}')


class EquationViewTests(unittest.TestCase):
    def test_views_preview_and_exports(self):
        import converter_studio as studio
        try:
            root=studio.tk.Tk()
        except studio.tk.TclError as err:
            raise unittest.SkipTest(str(err)) from err
        try:
            app=studio.Studio(root)
            root.geometry('940x600')
            d=design.make(rect='MOSFET')
            app.build(deepcopy(d))
            app.analyze()
            app.results.select('Equations')
            v=app.results.frequency
            root.update()
            self.assertEqual(v.eq_view,'book')
            self.assertIn('Eq. 8.5',v.sheets[0].text())
            v.switch('view','compare')
            root.update()
            self.assertIn('Exact',v.sheets[0].text())
            self.assertIn('Refined',v.sheets[0].text())
            v.switch('view','dc')
            v.switch('reduction','ideal')
            v.switch('size',2)
            root.update()
            self.assertIn('D = Vo/Vg',v.sheets[0].text())
            self.assertIn('unchanged',v.sheets[0].detail)
            v.copy_text()
            self.assertIn('Dcmd',root.clipboard_get())
            with tempfile.TemporaryDirectory() as folder:
                path=Path(folder)/'dc.tex'
                with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                    v.export('tex')
                self.assertIn('D_{cmd}',path.read_text(encoding='utf-8'))
            v.switch('view','full')
            self.assertEqual(v.expr.channel,'Gvc')
            app.results.select('Bode plots')
            self.assertEqual(app.doc,d)
            self.assertIs(v.eq_r,v.r)
        finally:
            root.destroy()
