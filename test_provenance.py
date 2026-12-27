"""Check that compensation results can be traced back to the selected circuit."""
import csv
from copy import deepcopy
from io import StringIO
from types import SimpleNamespace
import unittest
from xml.etree import ElementTree

import numpy as np

import design
from analysis import analyze
from control_diagram import Graph,Renderer
from loop_analysis import calculate,plot_data
from loop_cases import loop_cases
from loop_report import report
from loop_settings import attach
from provenance import design_id


class ExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples={c.key:c for c in loop_cases()}

    def diagram(self,name,state='Applied',load=None):
        case=self.examples[name]
        d=attach(case.design,case.settings)
        if load is not None:
            d['parts']['load']['io']=load
        graph=Graph(d,analyze(d),case.settings,state)
        root=ElementTree.fromstring(''.join(Renderer(graph).svg))
        content=' '.join(root.itertext())
        self.assertIn(state,content)
        self.assertIn(design_id(d),content)
        return content

    def test_damping_circuits(self):
        for key,value,other in [
            ('clamp_light','Clamp RC','clamp_undamped'),
            ('input_68_82','82 µF','input_68_0'),
            ('input_1068_82','82 µF','input_1068_15'),
            ('post_split','Load bank RC',None),
        ]:
            with self.subTest(key=key):
                self.assertIn(value,self.diagram(key))
                if other:
                    self.assertNotIn(value,self.diagram(other))

    def test_diagram_state_and_current(self):
        before=self.diagram('buck','Preview')
        self.assertNotEqual(before,self.diagram('buck','Applied'))
        after=self.diagram('buck','Preview',3.)
        self.assertIn('Io 3 A',after)
        self.assertIn('Io 5 A',before)
        self.assertIn('Vin 11 V',before)
        self.assertIn('td 0 ns',before)
        self.assertIn('τf 0 ns',before)

    def test_identity_includes_applied_controller(self):
        case=self.examples['buck']
        d=attach(case.design,case.settings)
        before=design_id(d)
        self.assertNotEqual(before,design_id(case.design))
        self.assertEqual(before,design_id(dict(d,title='Copy')))
        changed=deepcopy(d)
        changed['parts']['vg']['v']=11.
        self.assertEqual(before,design_id(changed))
        self.assertNotEqual(before,design_id(attach(d,dict(case.settings,wi=80000))))
        self.assertNotEqual(before,design_id(design.toggle(d,'post',True)))

    def test_response_identity_sign_and_units(self):
        c=self.examples['buck']
        a=calculate(c.design,c.settings)
        for key in ['Zo','Gvg','Zin','Tm','A','Tv']:
            with self.subTest(channel=key):
                traces,unit,_,title=plot_data(a,key)
                vals={k:(20*np.log10(np.abs(x)),np.angle(x,deg=True)) for k,x in traces.items()}
                plot=SimpleNamespace(series=vals,unit=unit,title=title)
                raw=report(a,plot,traces,channel=key,applied=False)
                rows=list(csv.reader(StringIO(raw.lstrip('\ufeff'))))
                channel=next(r for r in rows if r[:2]==['Response','Channel'])
                self.assertEqual(channel[2:4],[key,unit])
                self.assertTrue(channel[4])
                head=next(r for r in rows if r[:1]==['Frequency (Hz)'])
                self.assertIn(key,head[1])
                self.assertIn('('+unit+')',head[1])
                self.assertIn('dB re 1 '+unit,head[3])
                self.assertIn('Design,Design ID,'+design_id(a.design),raw)
                self.assertIn('Design,Controller state,Preview',raw)
                self.assertIn('Stability,Classification,Stable',raw)
                self.assertIn('Stability,Dominant multiplier real,',raw)
        self.assertIn('Design,Controller state,Applied',report(a,applied=True))

    def test_inverting_output_convention(self):
        c=self.examples['bb']
        a=calculate(c.design,c.settings)
        self.assertIn('Design,Output,-28',report(a))


if __name__=='__main__':
    unittest.main()
