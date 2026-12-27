"""Physical voltage returns, drawing geometry and desktop navigation."""
import itertools
import unittest
from unittest.mock import patch

import numpy as np

import analysis
import design
import pcm_models as pcm
from control_diagram import Graph, Renderer, ControlDiagram, tk
from loop_cases import loop_cases


class VoltageBalanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases={c.key:c for c in loop_cases()}

    def graph(self,key):
        c=self.cases[key]
        return Graph(c.design,analysis.analyze(c.design),c.settings)

    def test_power_return_plus_comparator_reproduces_book(self):
        # Eliminate d at the two summing junctions. The subtractive branch
        # minus the positive kr correction is the one-line law, per L.
        # Check the base law before magnetizing, clamp and loss corrections.
        for key in ('buck','buck_td1','multi','two','reset','clamp','push',
                    'doubler','shift','sr_two','sr_reset','sr_clamp','sr_pwm',
                    'sr_shift_dbl','boost','bb','fly_a','fly_c'):
            with self.subTest(key=key):
                g=self.graph(key)
                m,c,K=g.r.model,g.cell,g.opposition.gain
                self.assertTrue(m.ccm)
                self.assertIn('−',g.balance)
                self.assertIn('v̂o',g.balance)
                self.assertIn('drive',g.blocks)
                self.assertIn('opposition',g.blocks)
                if isinstance(m,(pcm.Boost,pcm.Flyback)):
                    # Eqs. 22.5–8, §23.2 and §§24.2–3, secondary-referred.
                    self.assertAlmostEqual(K,m.Dp)
                    slope=m.mcDp
                    target=1/m.Roff
                else:
                    # Eq. 1.2 and §§17.4, 18.3, 19.3–4, 20.4–5.
                    self.assertEqual(K,1)
                    if isinstance(m,pcm.PushPull):
                        slope=m.mS-m.mm/2
                        target=m.inv_Rx
                    elif isinstance(m,pcm.ActiveClamp):
                        slope=m.mcDp
                        target=1/m.Rx+(m.td+m.tf)/m.L
                    else:
                        b=m.buck() if isinstance(m,pcm.Forward) else m
                        slope=b.mcDp
                        _,_,zo=pcm.pocket(b,0j)
                        target=(1/zo-1/b.R)*(1+b.eps)/b.N
                self.assertAlmostEqual(K*slope*c.T/m.L-c.kr/c.rs,target)

    def test_boost_and_inverting_command_response_with_both_returns(self):
        # Chapter 22, Eqs. 22.7–10, §22.5 and §23.2. Solve for iL, duty,
        # vo directly instead of using a reduced transfer-function formula.
        for key in ('boost','boost_36','bb','bb_36'):
            with self.subTest(key=key):
                g=self.graph(key)
                m,c,K=g.r.model,g.cell,g.opposition.gain
                ron=m.RL+m.Ron
                roff=m.RL+m.rF+m.Rc*m.D
                kon=c.kf+m.cg*c.kr
                s=2j*np.pi*np.geomspace(1,m.Fs/2,201)
                Z=1/(1/m.R+s*m.C/(1+s*m.C*m.Rc))
                matrix=np.empty((len(s),3,3),complex)
                matrix[:,0,0]=m.Ri*pcm._he(s*m.Ts)+kon*ron-c.kr*roff
                matrix[:,0,1:]=[1/c.fm,-c.kr]
                matrix[:,1,0]=s*m.L+m.Re
                matrix[:,1,1:]=[-m.Vap,K]
                matrix[:,2,0]=-Z*m.Dp
                matrix[:,2,1]=Z*m.IL
                matrix[:,2,2]=1
                command=np.zeros((len(s),3,1),complex)
                command[:,0,0]=np.exp(-s*m.td)
                measured=np.linalg.solve(matrix,command)[:,2,0]
                np.testing.assert_allclose(measured,m.pocket(s)[0],rtol=2e-12)
                if key=='boost':
                    # Worked example, Chapter 22, p. 247.
                    self.assertAlmostEqual(m.Kdc,31.0,delta=.05)
                    self.assertAlmostEqual(m.wp/(2*np.pi),76,delta=.5)
                    self.assertAlmostEqual(m.wrz/(2*np.pi),16400,delta=50)

    def test_reset_intervals_and_first_bank_taps(self):
        for key in ('buck_dcm','forward_dcm','boost_dcm','bb_dcm','fly_b'):
            with self.subTest(key=key):
                g=self.graph(key)
                self.assertLess(g.r.model.D+g.r.model.Ds,1)
                self.assertIsNone(g.opposition.gain)
                self.assertIn('q̂',g.balance)
                self.assertNotIn('D′',g.balance)
                self.assertNotIn('kr',g.blocks)
        for key in ('post_load','post_first','post_split'):
            with self.subTest(key=key):
                g=self.graph(key)
                self.assertEqual(g.bank_signal,'v̂1')
                self.assertLess(g.bank_node[0],g.blocks['post'][0])
                self.assertIn('v̂1',g.balance)
                self.assertNotIn('v̂o',g.balance)

    def test_signal_paths_and_extra_components(self):
        g=self.graph('boost')
        svg='\n'.join(Renderer(g).svg)
        for label in ('d̂','v̂g','v̂o','v̂fb','v̂c','îout','îL','v̂ref','ê','D′ = 1 − D'):
            self.assertIn(label,svg)
        self.assertNotIn('vo to stage',svg)
        x,y=g.plant_sum
        self.assertIn(('sum','plant',x,y),g.items)
        self.assertIn(('text','plant',x+17,y-29,'−',22,True),g.items)
        self.assertTrue(any(a[0]=='path' and a[1]=='plant' and a[2][-1]==(x,y-17)
                            and a[3] for a in g.items))
        parts=design.allowed('forward','clamp')
        d=design.make('forward','clamp',options=parts,banks=(12,12))
        wide=Graph(d,analysis.analyze(d),dict(self.cases['clamp'].settings,sense='split'))
        for key in ('rc1','rc2','parallel','input_rc','clamp_rc','post','source'):
            self.assertIn(key,wide.blocks)
        for graph in (wide,g,self.graph('opto_a_22_15_10'),self.graph('post_split')):
            for a,b in itertools.combinations(graph.blocks,2):
                x,y,w,h,*_=graph.blocks[a]
                u,v,r,s,*_=graph.blocks[b]
                self.assertTrue(x+w<=u or u+r<=x or y+h<=v or v+s<=y,(a,b))
            for x,y,w,h,*_ in graph.blocks.values():
                self.assertLessEqual(x+w,graph.width)
                self.assertLessEqual(y+h,graph.height)


class DiagramInteractionTests(unittest.TestCase):
    def test_scrolled_hit_testing_fit_keyboard_and_stale_window(self):
        try:
            root=tk.Tk()
        except tk.TclError as e:
            self.skipTest(str(e))
        try:
            root.geometry('940x390+0+0')
            v=ControlDiagram(root)
            v.pack(fill='both',expand=True)
            cs={c.key:c for c in loop_cases()}
            c=cs['post_split']
            v.set_data(c.design,analysis.analyze(c.design),c.settings)
            root.update()
            neutral=v.svg()
            v.change_zoom(1)
            root.update()
            self.assertLess(v.cv.xview()[1],1)
            v.cv.xview_moveto(1)
            v.cv.yview_moveto(0)
            x,y,w,h,*_=v.graph.blocks['opposition']
            a,b=v.diagram.point(x+w/2,y+h/2)
            click=dict(x=round(a-v.cv.canvasx(0)),y=round(b-v.cv.canvasy(0)))
            with patch('block_inspector.open_inspector',side_effect=lambda *args:tk.Toplevel(v)) as open_page:
                v.cv.event_generate('<Motion>',**click)
                self.assertEqual(open_page.call_count,0)
                v.cv.event_generate('<Button-1>',**click)
                root.update()
                self.assertEqual(v.selected,'opposition')
                first=v.inspector
                open_page.assert_called_once_with(v,v.graph,'opposition')
                v.next(1)
                v.cv.focus_force()
                root.update()
                v.cv.event_generate('<Return>')
                root.update()
                self.assertEqual(open_page.call_count,2)
                self.assertFalse(first.winfo_exists())
                self.assertTrue(v.inspector.winfo_exists())
            v.change_zoom(0)
            root.update()
            self.assertEqual(v.cv.xview(),(0.,1.))
            self.assertEqual(v.cv.yview(),(0.,1.))
            self.assertEqual(neutral,v.svg())
            v.expand()
            root.update()
            self.assertTrue(v.window.winfo_exists())
            c=cs['boost']
            v.set_data(c.design,analysis.analyze(c.design),c.settings)
            root.update()
            self.assertFalse(v.window.winfo_exists())
            self.assertIsNone(v.inspector)
        finally:
            root.destroy()


if __name__=='__main__':
    unittest.main()
