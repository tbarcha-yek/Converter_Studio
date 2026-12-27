"""Headless regression tests. Run from the application directory with python -m unittest."""
import csv
import io
import itertools
import json
import math
import tempfile
import unittest
import xml.etree.ElementTree as ET
from copy import deepcopy
from pathlib import Path
from unittest.mock import Mock

import design as model
from drawing import Diagram


def builds():
    """Exercise each architecture with a bare stage and all compatible add-ons."""
    for top, variants in model.VARIANTS.items():
        secondaries = model.SECONDARIES if top in model.BRIDGES else ('center',)
        for v, sec, rect, expanded in itertools.product(
                variants, secondaries, model.DEVICES, (False, True)):
            yield model.make(top, v, phases=4 if v == 'multi' else 1,
                             secondary=sec, rect=rect,
                             options=model.allowed(top, v) if expanded else (),
                             banks=(2, 2) if expanded else (1, 1))


class DocumentTests(unittest.TestCase):
    def test_families_and_power_stages(self):
        self.assertEqual(set(model.DIRECT), {'buck', 'forward', 'push', 'bridge'})
        self.assertEqual(set(model.INDIRECT), {'boost', 'bb', 'fly'})
        self.assertEqual(set(model.NAMES), set(model.DIRECT) | set(model.INDIRECT))
        self.assertEqual(set(model.VARIANTS['forward']), {'reset', 'two', 'clamp'})
        self.assertEqual(set(model.VARIANTS['bridge']), {'pwm', 'shift'})
        self.assertEqual(set(model.VARIANTS['fly']), {'single', 'two'})
        self.assertEqual(set(model.SECONDARIES), {'center', 'doubler'})

    def test_book_examples(self):
        p = model.make()['parts']
        self.assertEqual((p['vg']['v'], p['load']['vo'], p['load']['io']), (11, 5, 5))
        self.assertEqual((p['l1']['uh'], p['c1']['uf'], p['c1']['esr']), (37.5, 400, 20))
        self.assertEqual(p['control']['fs'], 50)
        self.assertEqual(p['control']['se'], 26.4)
        a = model.make('forward', 'clamp', options=['clamp_rc'])['parts']
        self.assertIn('q2', a)
        self.assertEqual(a['clamp']['uf'], .1)
        self.assertIn('clamp_rc', a)
        self.assertNotIn('reset', a)
        single = model.make('fly', 'single')['parts']
        two = model.make('fly', 'two')['parts']
        self.assertEqual(single['clamp']['ohm'], 1000)
        self.assertIn('reset', two)
        self.assertNotIn('clamp', two)
        self.assertNotIn('q2', single)
        self.assertIn('q2', two)
        self.assertEqual((single['xfmr']['lm'], two['xfmr']['lm']), (60, 36))
        for p in (single, two):
            self.assertNotIn('l1', p)
        for top in ('push', 'bridge'):
            ct = model.make(top, secondary='center')['parts']
            db = model.make(top, secondary='doubler')['parts']
            self.assertEqual(ct['xfmr']['n'], .375)
            self.assertEqual(db['xfmr']['n'], .75)
            self.assertNotIn('l2', ct)
            self.assertEqual((db['l1']['uh'], db['l2']['uh']), (22, 22))
            self.assertIsNot(db['l1'], db['l2'])

    def test_round_trip(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'design with spaces.json'
            for d in builds():
                d['title'] = 'Power & controls <A> – 47 µF'
                with self.subTest(top=model.descriptor(d), options=d['options'],
                                  rect=d['parts']['d1']['type']):
                    model.save_project(path, d)
                    self.assertEqual(model.read_project(path), d)
                    self.assertEqual(json.loads(path.read_text(encoding='utf-8')), d)
            self.assertEqual(list(Path(folder).iterdir()), [path])

    def test_corrupt_or_incompatible_projects(self):
        d = model.make()
        bad_parts = deepcopy(d['parts'])
        del bad_parts['vg']
        for change in ({'format': 'unknown'}, {'parts': bad_parts}, {'extra': 1},
                       {'counts': [1, 1]}, {'title': ''}, {'title': 'bad\0name'},
                       {'phases': True}, {'phases': 0}, {'phases': 2},
                       {'variant': 'two'}, {'top': 'missing'}, {'secondary': 'doubler'},
                       {'options': ['post', 'unknown']}, {'options': ['input_rc']},
                       {'options': ['rc2']}, {'options': ['blocking']}):
            with self.subTest(keys=list(change)), self.assertRaises(ValueError):
                model.validate(dict(d, **change))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'broken.json'
            for raw in ('{', 'null', '{}', '[]', '"text"', ' ' * 1000001):
                path.write_text(raw, encoding='utf-8')
                with self.assertRaises(ValueError):
                    model.read_project(path)

    def test_failed_save_cannot_replace_valid_file(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'saved.json'
            d = model.make()
            model.save_project(path, d)
            original = path.read_bytes()
            d['parts']['vg']['v'] = float('nan')
            with self.assertRaises(ValueError):
                model.save_project(path, d)
            self.assertEqual(path.read_bytes(), original)

    def test_invalid_component_values(self):
        for part, field, value in [
                ('vg', 'v', 0), ('load', 'vo', -1), ('l1', 'uh', math.nan),
                ('l1', 'dcr', -1), ('control', 'fs', math.inf), ('control', 'limit', 1.01),
                ('control', 'limit', 0), ('control', 'sense', 'Split'), ('c1', 'esr', '3'),
                ('c1', 'qty', 1.3), ('c1', 'qty', 0), ('c1', 'qty', True),
                ('c1', 'type', 'unknown'), ('q1', 'type', 'Diode'), ('d1', 'type', None)]:
            d = model.make()
            d['parts'][part][field] = value
            with self.subTest(part=part, field=field, value=value), self.assertRaises(ValueError):
                model.validate(d)

    def test_reconfigure_remains_reversible(self):
        d = model.make('buck', 'multi', phases=2)
        d['parts']['vg']['v'] = 8
        d['parts']['l1']['uh'] = 3
        d['parts']['l2']['uh'] = 2
        d['parts']['d2']['type'] = 'GaN FET'
        old = deepcopy(d)
        expanded = model.transform(d, phases=5)
        self.assertEqual(expanded['parts']['l2']['uh'], 2)
        self.assertEqual(expanded['parts']['d2']['type'], 'GaN FET')
        self.assertEqual(expanded['parts']['vg']['v'], 8)
        expanded['parts']['l1']['uh'] = 7
        expanded['parts']['c1']['uf'] = 33
        self.assertEqual(d, old)
        converted = model.transform(expanded, rect='MOSFET')
        for i in range(1, 6):
            self.assertEqual(converted['parts'][f'd{i}']['type'], 'MOSFET')
        reduced = model.transform(converted, variant='single')
        self.assertEqual(reduced['phases'], 1)
        self.assertNotIn('l2', reduced['parts'])
        self.assertEqual(reduced['parts']['l1']['uh'], 7)
        self.assertNotIn('xfmr', model.transform(model.make('fly'), top='boost')['parts'])
        for snapshot in (d, expanded, converted, reduced):
            model.validate(snapshot)

    def test_dependent_networks(self):
        d = model.make(options=('post', 'parallel', 'rc2', 'rc1', 'input', 'input_rc'))
        d['parts']['control']['sense'] = 'Split'
        without_post = model.toggle(d, 'post', False)
        self.assertEqual(without_post['parts']['control']['sense'], 'Load')
        self.assertEqual(without_post['counts'][1], 0)
        for k in ('parallel', 'rc2', 'lf', 'cf1'):
            self.assertNotIn(k, without_post['parts'])
        self.assertIn('rc1', without_post['parts'])
        self.assertIn('rc2', d['parts'])
        without_both = model.toggle(without_post, 'input', False)
        for k in ('input_rc', 'cg', 'lg'):
            self.assertNotIn(k, without_both['parts'])
        self.assertNotIn('input_rc', model.compatible_adds(without_both))
        self.assertNotIn('bank2', model.compatible_adds(without_both))
        self.assertIn('bank2', model.compatible_adds(model.toggle(without_both, 'post', True)))
        model.validate(without_both)

    def test_capacitor_banks(self):
        with self.assertRaises(ValueError):
            model.insert_cap(model.make(), second=True)
        for second in (False, True):
            d = model.make(options=['post'])
            original = model.bank(d, second)[0]
            with self.assertRaises(ValueError):
                model.remove_cap(d, original)
            new, key = model.insert_cap(d, second)
            new['parts'][key].update(uf=31.7, esr=4, qty=3, type='Polymer')
            updated = model.remove_cap(new, original)
            self.assertEqual(updated['parts'][original], new['parts'][key])
            self.assertNotEqual(d['parts'][original], updated['parts'][original])
            self.assertEqual(model.bank(updated, second), [original])
            self.assertIsNot(updated['parts'][original], new['parts'][key])
            model.validate(updated)
            full = model.make(options=['post'], banks=(model.MAX_BANK, model.MAX_BANK))
            with self.assertRaises(ValueError):
                model.insert_cap(full, second)

    def test_csv_contains_every_parameter(self):
        d = model.make('bridge', 'shift', secondary='doubler', options=['blocking', 'resonant'])
        rows = list(csv.DictReader(io.StringIO(model.schedule(d).lstrip('\ufeff'))))
        self.assertEqual(len(rows), sum(len(v) for v in d['parts'].values()))
        self.assertEqual({r['ID'] for r in rows}, set(d['parts']))
        self.assertIn('µH', {r['Unit'] for r in rows})


class DiagramTests(unittest.TestCase):
    def test_hit_priority_and_svg_escaping(self):
        g = Diagram()
        g.hit('outer', -10, -10, 100, 100)
        g.symbol('C', 'inner', 50, 50)
        self.assertEqual(g.pick(50, 50), ('part', 'inner'))
        g.add('bank', 50, 50)
        self.assertEqual(g.pick(50, 50), ('+', 'bank'))
        self.assertEqual(g.pick(5, 5), ('part', 'outer'))
        self.assertEqual(g.pick(110, 110), (None, None))
        g.text(10, 10, '<rated & nominal>')
        root = ET.fromstring(g.svg('Test <design>'))
        self.assertEqual(root.find('{*}title').text, 'Test <design>')
        self.assertEqual(root.find('.//{*}text').text, '<rated & nominal>')

    def test_context_controls_follow_networks(self):
        from schematic import render
        for d in [model.make(), model.make('bridge', 'shift'), model.make('forward', 'clamp')]:
            for key in ('input', 'input_rc', 'post', 'parallel', 'rc1', 'rc2'):
                g = render(d)
                self.assertIn(key, {k for k, _, _ in g.buttons})
                d = model.toggle(d, key, True)
                g = render(d)
                self.assertNotIn(key, {k for k, _, _ in g.buttons})
                self.assertEqual({k for k, _, _ in g.buttons}, set(model.compatible_adds(d)))

    def test_paint_interface_without_display(self):
        from schematic import render
        for load in ('Resistive', 'Constant current', 'Constant power'):
            d = model.make('bb')
            d['parts']['load']['type'] = load
            g = render(model.validate(d))
            canvas = Mock()
            canvas.winfo_width.return_value = 950
            canvas.winfo_height.return_value = 420
            g.paint(canvas, .8, -5, 18, 'Arial', selected='vg', hover='load', plus='input')
            canvas.delete.assert_called_once_with('all')
            self.assertTrue(canvas.create_text.called)
            self.assertTrue(canvas.create_line.called)
            self.assertTrue(canvas.create_oval.called)
            self.assertTrue(canvas.create_rectangle.called)
            self.assertIn('28 V', g.svg(d['title']))

    def test_schematic_matrix(self):
        from schematic import render
        for d in itertools.chain(builds(), [model.make('buck', 'multi', phases=12,
                                   options=['post'], banks=(model.MAX_BANK, model.MAX_BANK))]):
            with self.subTest(top=model.descriptor(d), options=d['options'],
                              rect=d['parts']['d1']['type']):
                original = deepcopy(d)
                g = render(d)
                self.assertEqual(d, original)
                root = ET.fromstring(g.svg(d['title']))
                self.assertEqual(root.tag, '{http://www.w3.org/2000/svg}svg')
                self.assertTrue(root.findall('.//{*}polyline'))
                x, y, w, h = map(float, root.attrib['viewBox'].split())
                self.assertTrue(all(math.isfinite(v) for v in (x, y, w, h)))
                self.assertTrue(w > 0 and h > 0)
                accessible = set()
                for part, x1, y1, x2, y2 in g.hits:
                    self.assertIn(part, d['parts'])
                    if g.pick((x1+x2)/2, (y1+y2)/2) == ('part', part):
                        accessible.add(part)
                self.assertFalse(set(d['parts']) - {'control'} - accessible)
                self.assertEqual({k for k, _, _ in g.buttons}, set(model.compatible_adds(d)))
                for key, x, y in g.buttons:
                    self.assertIn(key, model.compatible_adds(d))
                    self.assertEqual(g.pick(x, y), ('+', key))


if __name__ == '__main__':
    unittest.main()
