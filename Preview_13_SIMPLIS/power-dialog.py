"""Offline power comparison and CSV checks. Requires Python 3, Playwright and Chromium.

Run python Preview_13_SIMPLIS/power-dialog.py from the repository root.
Set CHROMIUM_PATH to use an existing Chromium binary.
"""
import csv
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base = Path(__file__).resolve().parent
html = base.parent / 'Converter_Studio_Preview_11.html'

def report(p):
    p.evaluate("UI.go('report')")
    p.wait_for_function("UI.ready() && document.querySelector('#lab-compare-power') && !document.querySelector('#lab-compare-power').disabled")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--disable-dev-shm-usage', '--disable-gpu'])
    p = b.new_page(viewport=dict(width=1366, height=960), offline=True)
    p.set_default_timeout(180000)
    errors = []
    p.goto(html.as_uri())
    assert p.title().endswith('Preview 13.1')
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: print(m.type, m.text[:130]) if m.type == 'error' else None)
    for name, i, o in [
        ('C_FB_350V', '56.6513', '50'),
        ('D_PSFB_350V', '56.8739', '50'),
        ('A_FB_22V', None, None),
        ('B_PSFB_22V', None, None),
    ]:
        f = json.loads((base / name / (name + '.cstudio')).read_text(encoding='utf-8'))
        assert p.evaluate('q=>UI.loadProject(q,true)', f)
        p.wait_for_function('UI.ready()')
        report(p)
        print(name, p.evaluate('UI.projectRevision()'), flush=True)
        p.locator('#lab-compare-power').click()
        dialog = p.locator('dialog.pw131')
        p.wait_for_function("!document.querySelector('.pw131 .pw-msg')?.innerText.startsWith('Solving')", timeout=180000)
        print(dialog.locator('.pw-msg').inner_text(), flush=True)
        assert 'Predictions only' in dialog.inner_text()
        inputs = dialog.locator('.pw-fields input')
        check = dialog.locator('[type=checkbox]')
        save = dialog.get_by_text('Save comparison CSV')
        assert save.is_enabled() and (not check.is_checked()) and (not inputs.first.input_value())

        # Exercise forecast-only downloads separately from confirmed probe runs.
        if not i:
            with p.expect_download() as e:
                save.click()
            with open(e.value.path(), encoding='utf-8-sig', newline='') as data:
                saved = list(csv.DictReader(data))
            assert len(saved) == 14
            assert all((row['probe_source'] == 'unmeasured' and (not row['simplis']) and (not row['simplis_minus_export']) for row in saved))
            assert abs(float(saved[0]['export_prediction']) - {'A': 57.325275, 'B': 57.806692}[name[0]]) < 0.0001

        if i:
            inputs.first.fill(i)
            inputs.last.fill(o)
            assert save.is_disabled()
            check.check()
            assert save.is_enabled()
            delta = float(dialog.locator('.pw-table tr').nth(1).locator('td').last.inner_text().split()[0])
            assert abs(delta) < 1.5
            if name[0] == 'C':
                dialog.get_by_text('Where the power goes', exact=False).click()
                assert 'Balance residual' in dialog.inner_text()
                dialog.get_by_text('Where the power goes', exact=False).click()
            with p.expect_download() as e:
                save.click()
            path = e.value.path()
            with open(path, encoding='utf-8-sig', newline='') as data:
                rows = list(csv.DictReader(data))
            assert (
                len(rows) == 14
                and rows[0]['revision'] == f['revision']
                and (rows[0]['simplis'] == i)
                and (rows[3]['difference_unit'] == 'pp')
                and (rows[-1]['simplis'] == '')
            )
            assert abs(float(rows[0]['simplis_minus_export']) - delta / 1000) < 6e-07
            assert (rows[0]['winding_shunt'] == 'first order') == (name[0] == 'D')
            print('Checked CSV, input delta (mW)', delta, flush=True)
            dialog.get_by_text('Clear', exact=True).click()
            dialog.get_by_text('Paste Efficiency Calculator report').click()
            paste = dialog.locator('textarea')
            for t in [
                'Input power 1e308W\nOutput power 50W',
                'Input power 4W\nOutput power 2W\nOutput power 2W',
                'Input power 3W\nOutput power 5W',
                'Input power 1MW\nOutput power 50W',
                'Input power -3W\nOutput power 2W',
                'Input power 1e900W\nOutput power 1W',
            ]:
                paste.fill(t)
                dialog.get_by_text('Use reported watts').click()
                assert not inputs.first.input_value() and dialog.locator('.pw-msg').get_attribute('data-error') == 'true'
            paste.fill('Efficiency Summary:\nInput power     ' + i + 'W\n Output power 50000 mW')
            dialog.get_by_text('Use reported watts').click()
            assert inputs.first.input_value() == i and inputs.last.input_value() == '50'
            check.check()
            assert 'pasted summary' in dialog.inner_text()
            for width in [390, 340, 1440]:
                p.set_viewport_size(dict(width=width, height=900))
                print('viewport', width, dialog.evaluate('e=>[e.scrollWidth,e.clientWidth]'))
                assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            for num in ['1e308', '1e9999', '-3', 'NaN', '1,000', '.', '5', '0']:
                inputs.first.fill(num)
                assert save.is_disabled() and (not check.is_checked()) and (dialog.locator('.pw-msg').get_attribute('data-error') == 'true')
        dialog.get_by_text('Close', exact=True).click()
        assert not errors, errors
    print('PASS power UI, project changes, mobile, sign, units, invalid inputs, confirmation, CSV, mode and power predictions')
    b.close()
