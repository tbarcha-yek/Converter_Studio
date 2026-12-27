"""Check the same equations and controls a designer sees when inspecting a block."""
from copy import deepcopy
import unittest
import tkinter as tk
import numpy as np

from analysis import analyze
from block_models import block_page, MODELS
from block_inspector import open_inspector
from control_diagram import Graph
from loop_cases import loop_cases
from symbolic import tree, compute
from verify_blocks import verify
from verify_book import catalogue
import design


class InspectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases={c.key:c for c in loop_cases()}

    def graph(self,name):
        c=self.cases[name]
        return Graph(c.design,analyze(c.design),c.settings)

    def test_displayed_ports_and_gates(self):
        for case in catalogue():
            with self.subTest(case=case.key):
                rows=list(verify(case,points=17))
                self.assertTrue(rows)
                self.assertTrue(all(row[-1]=='PASS' for row in rows))

    def test_inspector_coverage(self):
        keys=set()
        extra=design.make('forward','clamp',options=design.allowed('forward','clamp'),banks=(12,12))
        items=[(c.design,c.settings) for c in self.cases.values()]+[(extra,None)]
        for d,p in items:
            g=Graph(d,analyze(d),p)
            for key in g.blocks:
                keys.add(key)
                for mode in MODELS:
                    with self.subTest(design=d['title'],key=key,mode=mode):
                        page=block_page(g,key,mode)
                        self.assertTrue(page.reference and page.sketch and page.status)
                        self.assertTrue(page.sections[0].equations)
                        for section in page.sections:
                            for a,b in section.equations:
                                tree(a)
                                tree(b)
        self.assertTrue({'power','opposition','drive','pwm','controller','ramp',
                         'sense','sample','feedback','injection','fast','kf','kr',
                         'output','post','source','rc1','rc2','clamp_rc','input_rc','parallel'}<=keys)

    def test_refined_slope_gains(self):
        # Eq. 13.3 in the inspector versus the stable implementation used
        # by the companion, including a delayed comparator.
        for case in ('buck','buck_td2','multi','two','reset'):
            g=self.graph(case)
            m=g.r.model
            b=m.buck() if hasattr(m,'buck') else m
            x=2j*np.pi*np.array([.001,.1,.25,.5])
            v=dict(T=b.Ts,s=x/b.Ts,Rs=b.Ri,L=b.L,D=b.D,n=getattr(m,'n',1.),
                   delta=b.td,W=np.expm1(-x*b.D)/np.expm1(-x),H=b.He(x/b.Ts))
            for key in ('kf','kr'):
                expr=block_page(g,key,'refined').sections[0].equations[0][1]
                calc=compute(tree(expr.replace('He(s)','H')),v)
                from symbolic import _bf, _br
                lag=-np.expm1(-x*b.td/b.Ts)/x
                want=b.Ri*b.Ts/b.L*((lag-_bf(x,b.D))*v['n'] if key=='kf' else _br(x)-lag)
                np.testing.assert_allclose(calc,want,rtol=1e-10,atol=1.e-12)
        self.assertTrue(block_page(self.graph('boost'),'power','refined').unavailable)
        self.assertTrue(block_page(self.graph('boost_dcm'),'power','pocket').unavailable)

    def test_switching_controller_and_loss_terms(self):
        g=self.graph('boost')
        p=block_page(g,'pwm')
        self.assertIn('kdrop*iLHat',p.plain())
        g=self.graph('opto_a_22_15_10')
        self.assertIn('Gsense(s) = voHat/vcHat',block_page(g,'injection').plain())
        self.assertIn('1/(s*Ru*C1)',block_page(g,'feedback').plain())
        d=design.make('buck',rect='MOSFET')
        g=Graph(d,analyze(d),None)
        self.assertIn('1/(s*L+Re)',block_page(g,'power').plain())
        self.assertIn('1/(s*L)',block_page(g,'power','simple').plain())
        self.assertIn('dphHat = deHat/2',block_page(self.graph('doubler'),'drive').plain())

    def test_window_fidelity_changes_and_reductions(self):
        try:
            root=tk.Tk()
        except tk.TclError as exc:
            self.skipTest(str(exc))
        try:
            initial=self.graph('sr_two')
            original=deepcopy(initial.d)
            win=open_inspector(root,initial,'drive')
            win.geometry('690x510+10+10')
            root.update()
            self.assertIsInstance(win,tk.Toplevel)
            for method in MODELS:
                win.show(method)
                root.update()
                self.assertTrue(win.page)
                self.assertTrue(win.body.sb.winfo_ismapped())
            win.variant('timing')
            win.show('pocket')
            self.assertEqual(win._active()[0].r.model.td,0.)
            self.assertEqual(initial.d,original)
            win.resize(4)
            self.assertEqual(win.size,26)
            win.copy()
            self.assertIn('vxHat',root.clipboard_get())
            win.destroy()
        finally:
            root.destroy()


if __name__=='__main__':
    unittest.main()
