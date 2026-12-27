"""Native Tk integration tests. Skipped when no desktop display is available."""
import csv
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import xml.etree.ElementTree as ET

import converter_studio as studio
from converter_studio import tk, m


class WindowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            cls.root = tk.Tk()
        except tk.TclError as err:
            raise unittest.SkipTest(f"No desktop display available ({err})") from err
        cls.app = studio.Studio(cls.root)
        cls.root.geometry("1080x690+5+5")
        cls.errors = []
        cls.root.report_callback_exception = lambda *info: cls.errors.append(info[1])
        cls.root.update()

    @classmethod
    def tearDownClass(cls):
        cls.root.destroy()

    def setUp(self):
        self.app.doc = self.app.path = self.app.baseline = None
        self.app.past, self.app.future = [], []
        self.app.show_config()
        self.root.update()

    def tearDown(self):
        self.root.update()
        if self.errors:
            raise self.errors.pop(0)

    def click_text(self, value):
        queue = [self.root]
        while queue:
            w = queue.pop()
            if isinstance(w, tk.Label) and w.cget('text') == value:
                w.event_generate('<ButtonPress-1>', x=5, y=5)
                if w.winfo_exists():
                    w.event_generate('<ButtonRelease-1>', x=5, y=5)
                self.root.update()
                return
            queue.extend(w.winfo_children())
        self.fail(f'Missing control {value}')

    def click_canvas(self, key, plus=False):
        e = self.app.editor
        if plus:
            x, y = next((x, y) for k, x, y in e.g.buttons if k == key)
        else:
            x, y = next(((a+c)/2, (b+d)/2) for k, a, b, c, d in e.g.hits if k == key
                        and e.g.pick((a+c)/2, (b+d)/2) == ('part', key))
        pos = dict(x=round(e.ox + x*e.scale), y=round(e.oy + y*e.scale))
        e.canvas.event_generate('<ButtonPress-1>', **pos)
        e.canvas.event_generate('<ButtonRelease-1>', **pos)
        self.root.update()
        if not plus:
            self.assertEqual(e.inspector.key, key)

    def test_design_and_edit(self):
        a = self.app
        for name in ['Direct energy transfer', 'Buck', 'Multiphase', 'Build design  →']:
            self.click_text(name)
        self.assertEqual(a.doc['phases'], 4)
        e = a.editor
        self.click_canvas('vg')
        entry = e.inspector.entries['v']
        entry.delete(0, 'end')
        entry.insert(0, '12.3')
        self.click_text('Apply changes')
        self.assertEqual(a.doc['parts']['vg']['v'], 12.3)
        self.click_canvas('d2')
        c = e.inspector.entries['type']
        c.current(1)
        c.event_generate('<<ComboboxSelected>>')
        self.root.update()
        self.assertIn('ron', e.inspector.entries)
        self.click_text('Apply changes')
        self.assertEqual(a.doc['parts']['d2']['type'], 'MOSFET')
        self.assertEqual(a.doc['parts']['d1']['type'], 'Diode')
        e.inspector.all.set(True)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'saved design.json'
            with patch.object(studio.filedialog, 'asksaveasfilename', return_value=str(path)):
                self.assertTrue(a.save_as())
            self.assertEqual(m.read_project(path)['parts']['d1']['type'], 'Diode')
            self.click_text('Apply changes')
            self.assertEqual(a.doc['parts']['d1']['type'], 'MOSFET')
            self.click_text('↶  Undo')
            self.assertEqual(a.doc, m.read_project(path))
            self.click_text('↷  Redo')
            self.assertEqual(a.doc['parts']['d4']['type'], 'MOSFET')
            a.undo()
            a.open_project(path)
            self.root.update()
            self.assertEqual(a.doc, m.read_project(path))
            self.assertFalse(a.past)

    def test_network_insertion_and_removal(self):
        a = self.app
        a.open_buck()
        self.root.update()
        for key in ['post', 'parallel', 'bank', 'bank2', 'rc2', 'input', 'input_rc']:
            self.click_canvas(key, plus=True)
        self.assertEqual(a.doc['counts'], [2, 2])
        e = a.editor
        self.assertIn('parallel', e.d['parts'])
        self.assertIn('input_rc', e.d['parts'])
        self.click_canvas('c2')
        e.remove('cap')
        self.assertEqual(a.doc['counts'], [1, 2])
        self.root.update()
        self.click_canvas('lf')
        with patch('editor.messagebox.askyesno', return_value=True):
            e.remove('post')
        self.assertNotIn('parallel', a.doc['parts'])
        a.undo()
        self.root.update()
        self.assertIn('parallel', a.doc['parts'])
        self.assertEqual(a.doc['counts'], [1, 2])

    def test_invalid_edit_zoom_and_rebuild(self):
        a = self.app
        a.open_buck()
        self.root.update()
        e = a.editor
        e.inspector.vars['v'].set('-100')
        e.select('l1')
        self.assertEqual(e.selected, 'vg')
        self.assertIn('positive', e.inspector.state.cget('text'))
        e.inspector.revert()
        before = e.scale
        e.zoom(1.3)
        self.assertGreater(e.scale, before)
        e.fit()
        self.root.update()
        self.assertAlmostEqual(e.scale, before)
        a.configure()
        a.wizard.choose_family(False)
        a.wizard.choose_top('fly')
        a.wizard.set_variant('two')
        a.wizard.build()
        self.root.update()
        self.assertIn('reset', a.doc['parts'])
        self.assertEqual(a.doc['top'], 'fly')
        a.undo()
        self.assertEqual(a.doc['top'], 'buck')

    def test_example_library_and_exports(self):
        a = self.app
        files = sorted((studio.HERE/'examples').glob('*.json'))
        self.assertEqual(len(files), 14)
        for f in files:
            a.open_project(f)
            self.root.update()
            self.assertEqual(a.path, f)
            self.assertGreater(len(a.editor.canvas.find_all()), 30)
            self.assertGreater(a.editor.scale, 0)
        with tempfile.TemporaryDirectory() as folder:
            for kind in ['svg', 'csv']:
                out = Path(folder)/('drawing.'+kind)
                with patch.object(studio.filedialog, 'asksaveasfilename', return_value=str(out)):
                    a.export(kind)
            self.assertTrue(ET.parse(Path(folder)/'drawing.svg').getroot().tag.endswith('svg'))
            with (Path(folder)/'drawing.csv').open(encoding='utf-8-sig') as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual({r['ID'] for r in rows}, set(a.doc['parts']))
            self.assertIn('No', {r['Active'] for r in rows})

    def test_analyze_pending_and_back(self):
        a=self.app
        a.open_buck()
        self.root.update()
        self.assertIsNone(a.path)
        self.assertEqual(a.doc,a.baseline)
        a.editor.inspector.vars['v'].set('12')
        self.click_text('Analyze  →')
        self.assertAlmostEqual(a.results.r.values['D'],5/12)
        self.click_text('Component stresses')
        self.click_text('Waveforms')
        self.assertGreater(len(a.results.scope.traces),5)
        self.click_text('Model notes')
        self.click_text('Exact check')
        # The diode netlist uses RMIN even for ideal devices. Check the GUI
        # against an independently constructed operating point at the new input.
        import pcm_models as pcm
        ref=pcm.Exact(pcm.Buck(Vg=12,Vo=5,L=37.5e-6,C=400e-6,Rc=.02,
                               R=1,Fs=50000,Ri=.33,Se=26400,diode=True))
        self.assertAlmostEqual(a.results.comparison[0]['D'],ref.D,places=10)
        self.assertAlmostEqual(a.results.comparison[0]['Vc'],ref.Vc,places=9)
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'results.csv'
            with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                self.click_text('Export results…')
            self.assertIn('Nominal minus exact',path.read_text(encoding='utf-8-sig'))
        self.click_text('‹  Schematic')
        self.assertIsNone(a.results)
        self.assertEqual(a.doc['parts']['vg']['v'],12)
        a.undo()
        self.root.update()
        self.assertEqual(a.doc['parts']['vg']['v'],11)

    def test_reject_invalid_solve_and_stale_results(self):
        a=self.app
        a.open_buck()
        self.root.update()
        a.analyze()
        self.root.update()
        a.back_to_editor()
        a.editor.inspector.vars['v'].set('4')
        with patch.object(studio.messagebox,'showwarning') as alert:
            a.analyze()
            alert.assert_called_once()
        self.assertIsNone(a.results)
        self.assertEqual(a.doc['parts']['vg']['v'],4)
        self.assertTrue(a.editor.panel.winfo_manager())

    def test_book_navigation_stop_and_load(self):
        a=self.app
        a.book_checks()
        b=a.book
        b.stop()
        b.populate('fly')
        self.root.update()
        self.assertEqual(len(b.visible),6)
        self.assertEqual(b.current().key,'fly_a')
        b.start()
        b.open_case()
        self.root.update()
        self.assertIsNone(a.book)
        self.assertEqual(a.doc['top'],'fly')
        self.assertIsNone(a.path)
        a.analyze()
        self.root.update()
        self.assertEqual(a.results.r.mode,'CCM')
        a.results.select('Exact check')
        self.root.update()
        self.assertGreater(a.results.comparison[0]['Q1_blocking'],a.results.r.values['Q1_blocking'])
        a.back_to_editor()

    def test_bode_equations_and_exports(self):
        import time
        from book_cases import cases
        a=self.app
        a.build(next(x.design for x in cases() if x.key=='post'))
        a.analyze()
        self.root.update()
        self.click_text('Bode plots')
        v=a.results.frequency
        self.assertEqual(v.data.channel,'Gvc')
        v.switch('at','first')
        self.assertEqual(v.data.at,'first')
        v.switch('models',('pocket','exact','refined'))
        limit=time.monotonic()+25
        while v.pending and time.monotonic()<limit:
            self.root.update()
            time.sleep(.01)
        self.root.update()
        self.assertIsNotNone(v.data)
        self.assertEqual(set(v.data.responses),{'Analytical','Exact','Refined'})
        with tempfile.TemporaryDirectory() as folder:
            for kind in ['svg','csv','tex']:
                if kind=='tex':
                    self.click_text('Equations')
                    self.assertEqual(v.expr.channel,'Gvc')
                    self.assertEqual(v.expr.at,'first')
                    self.assertIn('Y2',v.expr.formulas)
                path=Path(folder)/('plant.'+kind)
                with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                    v.export(kind)
                self.assertGreater(path.stat().st_size,500)
            self.assertTrue(ET.parse(Path(folder)/'plant.svg').getroot().tag.endswith('svg'))
            with (Path(folder)/'plant.csv').open(encoding='utf-8-sig') as stream:
                data=list(csv.DictReader(stream))
            self.assertEqual(len(data),3*len(v.data.hz))
            self.assertTrue(all(row['Node']=='first' for row in data))
            self.assertIn('G_{vc}',(Path(folder)/'plant.tex').read_text(encoding='utf8'))
        v.switch('eq','exact')
        self.assertIn('p0',v.expr.formulas)
        v.switch('ch','Zin')
        self.assertEqual(v.expr.channel,'Zin')
        self.click_text('Bode plots')
        self.click_text('‹  Schematic')
        self.assertIsNone(a.results)
        self.assertIsNone(v.pending_id)

    def test_buck_input_impedance_plots(self):
        import time
        for variant in ('single','multi'):
            with self.subTest(variant=variant):
                a=self.app
                a.build(m.make('buck',variant,rect='MOSFET'))
                a.analyze()
                self.root.update()
                self.click_text('Bode plots')
                view=a.results.frequency
                view.switch('ch','Zin')
                view.span=(10.,20000.,41)
                models=('pocket','exact','refined') if variant=='single' else ('pocket','refined')
                view.switch('models',models)
                limit=time.monotonic()+15
                while view.pending and time.monotonic()<limit:
                    self.root.update()
                    time.sleep(.01)
                self.assertIsNone(view.notice)
                self.assertEqual(view.data.channel,'Zin')
                self.assertEqual(view.data.at,'source')
                self.assertEqual(len(view.data.responses),len(models))
                self.assertTrue(all(row[0].real<0 for row in view.data.responses.values()))
                a.back_to_editor()

    def test_select_unavailable_and_return(self):
        from book_cases import cases
        # A conventional forward with a second bank lacks an input-current
        # netlist. Balanced multiphase bucks now have an analytical Zin.
        d=m.toggle(next(x.design for x in cases() if x.key=='two'),'post',True)
        self.app.build(d)
        self.app.analyze()
        self.root.update()
        self.click_text('Bode plots')
        v=self.app.results.frequency
        v.switch('ch','Zin')
        self.assertIsNotNone(v.notice)
        v.switch('ch','Zo')
        self.assertIsNone(v.notice)
        self.assertEqual(v.data.channel,'Zo')
        self.root.update()
        self.click_text('Sweep…')
        win=next(w for w in v.winfo_children() if isinstance(w,tk.Toplevel))
        self.assertEqual(win.title(),'Frequency sweep')
        self.click_text('Apply')
        self.assertFalse(win.winfo_exists())
        v.span=(100.,10000.,111)
        v.show('Bode plots')
        self.app.analyze()
        self.root.update()
        self.assertEqual(self.app.results.frequency.ch,'Zo')
        self.assertEqual(len(self.app.results.frequency.data.hz),111)
        self.app.back_to_editor()

    def test_difference_navigation_and_open_bode(self):
        from verify_book import compare
        a=self.app
        a.book_checks()
        b=a.book
        b.stop()
        c=next(x for x in b.all if x.key=='forward_dcm')
        b.results[c.key]=compare(c)
        b.stop()
        b.review_difference()
        self.root.update()
        self.assertEqual(b.current().key,'forward_dcm')
        self.click_text('Open Bode plot')
        self.assertIsNone(a.book)
        self.assertEqual(a.results.active,'Bode plots')
        self.assertEqual(a.results.frequency.models,('pocket','exact'))
        a.back_to_editor()

    def wait_for_loop(self):
        import time
        stop=time.monotonic()+25
        view=self.app.results.loop
        while view.pending and not self.errors:
            self.root.update()
            self.assertLess(time.monotonic(),stop)
            time.sleep(.008)
        self.root.update()
        if self.errors:raise self.errors.pop(0)
        return view

    def test_open_after_save_uses_latest_file(self):
        a=self.app
        a.open_buck()
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'same.json'
            with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                self.assertTrue(a.save_as())
            alias=Path(temp)/'nested'
            alias.mkdir()
            target=alias/'..'/path.name
            a.editor.inspector.vars['v'].set('12')
            with patch.object(studio.messagebox,'askyesnocancel',return_value=None):
                a.open_project(target)
                self.assertTrue(a.editor.inspector.dirty)
            with patch.object(studio.messagebox,'askyesnocancel',return_value=True), \
                 patch.object(m,'save_project',side_effect=OSError('disk full')), \
                 patch.object(studio.messagebox,'showerror') as error:
                a.open_project(target)
                error.assert_called_once()
                self.assertNotEqual(a.doc,a.baseline)
            with patch.object(studio.messagebox,'askyesnocancel',return_value=True):
                a.open_project(target)
            self.assertEqual(a.doc['parts']['vg']['v'],12)
            self.assertEqual(a.doc,m.read_project(path))
            a.editor.select('load')
            a.editor.inspector.vars['io'].set('4')
            self.assertTrue(a.save())
            p=m.read_project(path)['parts']
            self.assertEqual((p['vg']['v'],p['load']['io']),(12,4))
            a.editor.inspector.vars['io'].set('3')
            with patch.object(studio.messagebox,'askyesnocancel',return_value=False):
                a.open_project(path)
            self.assertEqual(a.doc['parts']['load']['io'],4)

    def test_method_changes_drop_stale_data(self):
        from loop_settings import attach
        from loop_cases import loop_cases
        a=self.app
        case=next(c for c in loop_cases() if c.key=='two')
        a.use_example(attach(case.design,case.settings))
        a.analyze()
        a.results.select('Voltage loop')
        v=self.wait_for_loop()
        v.values['fz'].set('100')
        v.values['fp'].set('500')
        v.solve()
        self.wait_for_loop()
        self.assertIsNotNone(v.data)
        for key in ['opto_design','manual','rc','auto']:
            v.change_mode(key)
            self.assertTrue(v.values)
            self.assertIsNone(v.data)
            self.assertIsNone(v.curves)
            self.assertFalse(v.exports.winfo_children())
            if key=='manual':
                self.assertEqual(float(v.values['fp'].get()),500)
        self.assertNotEqual(a.doc['loop']['fp'],500)

    def test_incompatible_feedback_can_be_detached_and_restored(self):
        from loop_settings import attach
        from loop_cases import loop_cases
        a=self.app
        c=next(c for c in loop_cases() if c.key=='opto_a_22_15_10')
        a.use_example(attach(c.design,c.settings))
        a.editor.add('post')
        self.assertTrue(a.editor.support.limited)
        self.assertIn('detach',a.editor.support.details.lower())
        a.editor.detach_controller()
        self.assertIsNone(a.doc['loop'])
        a.undo()
        self.assertIn('opto',a.doc['loop'])
        a.undo()
        self.assertNotIn('lf',a.doc['parts'])
        self.assertFalse(a.editor.support.limited)

    def test_preview_stale_and_apply_and_save(self):
        from loop_settings import stored
        a=self.app
        a.open_buck()
        a.analyze()
        self.root.update()
        self.click_text('Voltage loop')
        view=self.wait_for_loop()
        self.assertIsNone(stored(a.doc))
        self.assertTrue(view.data.metrics['stable'])
        view.change_mode('phase')
        view.values['pm'].set('65')
        view.solve()
        self.wait_for_loop()
        self.assertAlmostEqual(view.data.metrics['analytical_pm'],65,places=5)
        self.assertIsNotNone(view.plot.crossings)
        self.assertTrue(view.curves)
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'voltage.csv'
            with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                view.csv()
            text=path.read_text(encoding='utf-8-sig')
            self.assertIn('Stability,stable,True',text)
            self.assertIn('Frequency (Hz)',text)
            path=path.with_suffix('.svg')
            with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                view.svg()
            ET.parse(path)
            self.click_text('Apply to design')
            self.assertAlmostEqual(stored(a.doc)['pm'],65)
            self.assertIs(a.doc,a.editor.d)
            path=path.with_suffix('.json')
            with patch.object(studio.filedialog,'asksaveasfilename',return_value=str(path)):
                self.assertTrue(a.save_as())
            self.assertEqual(m.read_project(path),a.doc)
        view.values['wi'].set('0')
        self.assertIsNone(view.data)
        view.solve()
        self.assertIsNone(view.curves)
        self.assertIn('positive',view.message.cget('text'))
        view.apply()
        self.assertGreater(stored(a.doc)['wi'],0)
        a.undo()
        self.root.update()
        self.assertIsNone(a.doc['loop'])

    def test_loop_and_diagram_linkage(self):
        from loop_settings import stored
        a=self.app
        a.book_checks()
        self.root.update()
        self.click_text('Loop examples')
        dialog=a.book
        dialog.select(next(i for i,c in enumerate(dialog.visible) if c.key=='post_split'))
        dialog.open_case()
        self.root.update()
        view=self.wait_for_loop()
        self.assertEqual(stored(a.doc)['sense'],'split')
        view.change_tap('first')
        view.solve()
        self.wait_for_loop()
        self.assertEqual(stored(a.doc)['sense'],'split')
        self.assertEqual(view.data.params['sense'],'first')
        a.results.select('Control diagram')
        self.root.update()
        self.assertEqual(a.results.diagram.graph.tap,'first')
        self.assertIn('Preview',a.results.diagram_label.cget('text'))
        self.assertIn('kr',a.results.diagram.svg())
        a.results.select('Voltage loop')
        view.apply()
        self.assertEqual(a.doc['parts']['control']['sense'],'First bank')
        a.analyze()
        self.wait_for_loop()
        self.assertEqual(a.results.loop.data.params['sense'],'first')
        self.assertAlmostEqual(a.results.loop.data.metrics['gm'],11.45,delta=.005)
        a.back_to_editor()
        a.undo()
        self.assertEqual(stored(a.doc)['sense'],'split')

    def test_opto_example_and_switch_response(self):
        a=self.app
        a.loop_examples()
        dialog=a.book
        dialog.select(next(i for i,c in enumerate(dialog.visible) if c.key=='opto_a_22_15_10'))
        dialog.open_case()
        self.root.update()
        view=self.wait_for_loop()
        self.assertEqual(view.mode,'opto')
        view.show('network')
        self.root.update()
        view.show('paths')
        self.wait_for_loop()
        self.assertEqual(len(view.curves),3)
        a.results.select('Control diagram')
        self.root.update()
        self.assertIn('TL431',a.results.diagram.svg())
        a.results.select('Voltage loop')
        view.change_mode('gain')
        view.solve()
        self.wait_for_loop()
        self.assertEqual(view.view,'Tv')
        self.assertIsNone(view.data.opto)
        self.assertIn('opto',a.doc['loop'])
        view.apply()
        self.assertNotIn('opto',a.doc['loop'])
        a.back_to_editor()

    def test_popup_lifetime_x11(self):
        if self.root.tk.call('tk', 'windowingsystem') != 'x11':
            self.skipTest('Only X11 returns from tk_popup before the menu closes.')
        a = self.app
        for open_menu, count in [(a.examples, 14), (a.export_menu, 2)]:
            open_menu()
            self.root.update()
            self.assertTrue(a._menu.winfo_ismapped())
            self.assertEqual(a._menu.index('end') + 1, count)
            a._menu.event_generate('<Escape>')
            self.root.update()
            self.assertFalse(a._menu.winfo_ismapped())
            if not a.doc:
                a._menu.invoke(0)
                self.root.update()
        a.editor.popup((100, 120))
        self.root.update()
        menu = a._menu
        self.assertTrue(menu.winfo_ismapped())
        menu.event_generate('<Escape>')
        self.root.update()
        menu.invoke(0)
        self.root.update()
        self.assertIn('lg', a.doc['parts'])


if __name__ == '__main__':
    unittest.main()
