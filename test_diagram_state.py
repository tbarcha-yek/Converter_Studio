"""A refused loop design must not leave an indefinitely pending diagram."""
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

import design
from loop_cases import loop_cases
from loop_settings import attach
from results_view import Results


class DiagramStateTests(unittest.TestCase):
    def refresh(self,d,error):
        loop=SimpleNamespace(data=None,pending=None,state={'text':'Check inputs'},
                             message={'text':error})
        loop.state=Mock(cget=loop.state.get)
        loop.message=Mock(cget=loop.message.get)
        view=SimpleNamespace(app=SimpleNamespace(doc=d),r=object(),loop=loop,
                             diagram_label=Mock(),diagram=Mock())
        Results.refresh_diagram(view)
        self.assertIsNone(view.diagram.set_data.call_args.args[2])
        text=view.diagram_label.config.call_args.kwargs['text']
        self.assertNotIn('pending',text.lower())
        return text

    def test_post_filter_and_failed_bias(self):
        c=next(c for c in loop_cases() if c.key=='opto_a_22_15_10')
        d=attach(c.design,c.settings)
        self.assertIn('Incompatible controller',self.refresh(design.toggle(d,'post',True),''))
        self.assertIn('No cathode headroom',self.refresh(d,'No cathode headroom'))


if __name__=='__main__':
    unittest.main()
