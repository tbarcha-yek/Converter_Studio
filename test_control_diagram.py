"""Check the illustrated comparator against the chapter-specific stage laws."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

import analysis
from control_diagram import ControlDiagram, Graph, Renderer, tk
from loop_cases import loop_cases
import pcm_models as pcm


class DiagramTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases={c.key:c for c in loop_cases()}

    def example(self,name):
        c=self.cases[name]
        r=analysis.analyze(c.design)
        return r.model, Graph(c.design,r,c.settings)

    def test_buck_values(self):
        _,g=self.example('buck')
        # Pocketbook p. 45, Fig. 7.1 and Eq. 7.1.
        self.assertAlmostEqual(g.cell.fm,.63,delta=.005)
        self.assertAlmostEqual(g.cell.kf,-.062,delta=.0005)
        self.assertAlmostEqual(g.cell.kr,.088,delta=.0005)
        self.assertEqual(g.cell.rs,.33)
        _,delayed=self.example('buck_td1')
        shift=.33*1e-6/37.5e-6
        self.assertAlmostEqual(delayed.cell.kf-g.cell.kf,shift)
        self.assertAlmostEqual(delayed.cell.kr-g.cell.kr,-shift)

    def test_cell_line_and_output_coefficients(self):
        # Eliminate duty in the diagram. Before extra state-dependent terms,
        # the resulting coefficients must recover the hand model, per inductor.
        for key in ('buck','buck_td2','two','multi','push','doubler','shift',
                    'boost','bb','fly_a','fly_c','clamp'):
            with self.subTest(key=key):
                m,g=self.example(key)
                c=g.cell
                self.assertTrue(m.ccm)
                T,L,rs=c.T,m.L,c.rs
                if isinstance(m,pcm.Boost):
                    self.assertAlmostEqual(c.kf/rs+m.ag*T*m.mcDp/L,m.gg)
                    self.assertAlmostEqual(m.Dp*T*m.mcDp/L-c.kr/rs,1/m.Roff)
                elif isinstance(m,pcm.Flyback):
                    self.assertAlmostEqual(c.kf/(rs*m.n*m.kL)+m.De*T*m.mcDp/L,m.gon)
                    self.assertAlmostEqual(m.Dp*T*m.mcDp/L-c.kr/rs,1/m.Roff)
                elif isinstance(m,pcm.PushPull):
                    slope=(m.mS-m.mm/2)*T/L
                    self.assertAlmostEqual(c.kf/(rs*m.n)+m.Dph*slope,m.gx)
                    self.assertAlmostEqual(slope-c.kr/rs,m.inv_Rx)
                elif isinstance(m,pcm.ActiveClamp):
                    M,D=m.mcDp,m.De
                    self.assertAlmostEqual(c.kf/(rs*m.n)+D*T*M/L,
                                           (D*T*(M-1+D/2)+m.td+m.tf)/L)
                    self.assertAlmostEqual(T*M/L-c.kr/rs,(T*(M-.5)+m.td+m.tf)/L)
                else:
                    b=m.buck() if isinstance(m,pcm.Forward) else m
                    gx=c.kf/(rs*getattr(m,'n',1))+b.D*T*b.mcDp/L
                    rx_inv=T*b.mcDp/L-c.kr/rs
                    Gvc,Gvg,Zo=pcm.pocket(b,0j)
                    self.assertAlmostEqual(gx,(Gvg/Gvc)/rs)
                    self.assertAlmostEqual(rx_inv,(1/Zo-1/b.R)*(1+b.eps)/b.N)

    def test_all_examples_and_taps(self):
        for case in self.cases.values():
            with self.subTest(case=case.key):
                m,g=self.example(case.key)
                self.assertEqual(g.tap,case.settings['sense'])
                for key in ('pwm','power','output','sense','feedback','controller'):
                    self.assertIn(key,g.blocks)
                self.assertEqual('post' in g.blocks,'lf' in case.design['parts'])
                self.assertEqual('source' in g.blocks,'lg' in case.design['parts'])
                self.assertEqual('ramp' in g.blocks,not m.ccm)
                self.assertEqual('kf' in g.blocks and 'kr' in g.blocks,m.ccm)
                self.assertIn('sample',g.blocks)
                for x,y,w,h,*_ in g.blocks.values():
                    self.assertGreater(min(x,y,w,h),0)
                svg='\n'.join(Renderer(g).svg)
                ET.fromstring(svg)
                self.assertIn('Current loop',svg)
                if case.settings.get('opto'):
                    self.assertIn('TL431',svg)
                    self.assertIn('fast',g.blocks)
                else:
                    self.assertIn('Type II',svg)
                self.assertNotIn('nan V/V',svg)


class DiagramWindowTests(unittest.TestCase):
    def test_paths_inspection_and_export(self):
        try:
            root=tk.Tk()
        except tk.TclError as e:
            raise unittest.SkipTest('No desktop display available') from e
        try:
            root.geometry('940x380+10+10')
            view=ControlDiagram(root)
            view.pack(fill='both',expand=True)
            cases={c.key:c for c in loop_cases()}
            c=cases['post_split']
            r=analysis.analyze(c.design)
            view.set_data(c.design,r)
            root.update()
            self.assertIn('Unconfigured',view.svg())
            view.set_data(c.design,r,c.settings)
            root.update()
            view.highlight('feed')
            for key,(x,y,w,h,*_) in view.graph.blocks.items():
                a,b=view.diagram.point(x+w/2,y+h/2)
                view.cv.event_generate('<Button-1>',x=int(a),y=int(b))
                root.update()
                self.assertEqual(view.selected,key)
            with tempfile.TemporaryDirectory() as folder:
                target=Path(folder)/'controller.svg'
                with patch('control_diagram.filedialog.asksaveasfilename',return_value=str(target)):
                    view.export()
                self.assertEqual(target.read_text(encoding='utf-8'),view.svg())
                self.assertIn('Split feedback',view.svg())
            c=cases['fly_b']
            view.set_data(c.design,analysis.analyze(c.design),c.settings)
            root.update()
            self.assertNotIn('feed',view.buttons)
            self.assertEqual(view.focus_path,'all')
        finally:
            root.destroy()
