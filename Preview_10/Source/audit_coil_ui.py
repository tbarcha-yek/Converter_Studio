"""End-to-end offline checks on the Coilcraft dialog, BOM, reports, PSA and examples."""
import csv, json, os, math
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
cases=root.parent/'Examples/Coilcraft_SIMPLIS/Runs'
catalog=json.loads((root/'catalog/coilcraft.json').read_text())['series']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("BROWSER"),args=["--disable-gpu"])
    t=b.new_page(viewport={"width":1366,"height":768})
    t.context.set_offline(True)
    errors=[]
    t.on("pageerror",lambda x:errors.append(x.stack[:300]))
    t.on("console",lambda x:errors.append(x.text[:180]) if x.type=="error" else None)
    t.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") else None)
    t.set_default_timeout(30000)
    t.goto((root/'Converter_Studio.html').as_uri())
    E=t.evaluate;wait=t.wait_for_function;L=t.locator
    wait('UI.ready()')
    E("UI.go('real')")
    L('[data-coil=L]').first.click()
    assert L('.coil-option').count()==56
    assert 'null' not in L('.coil-modal').inner_text()
    for s in catalog:
        L('.coil-modal [aria-label=Series]').select_option(s['id'])
        assert L('.coil-option').count()==len(s['parts'])
        assert L('.coil-facts a').get_attribute('href')==s['pdf']
        assert 'undefined' not in L('.coil-modal').inner_text()
    L('.coil-modal [aria-label=Series]').select_option('')
    query=t.get_by_label('Search parts')
    query.fill("wrong")
    assert L('.coil-apply').is_disabled()
    query.fill("0.30 µH")
    assert L('.coil-option').count()==2
    query.fill('ae611pya682')
    L('.coil-option').click()
    L('.coil-modal label select').select_option('max')
    temp=L('.coil-modal input[type=number]')
    temp.fill('156')
    assert L('.coil-apply').is_disabled()
    temp.fill('100')
    for width,height in [(1366,768),(1024,700),(800,650),(390,765)]:
        t.set_viewport_size({'width':width,'height':height})
        assert L('.coil-modal').evaluate('el=>el.scrollWidth<=el.clientWidth+1'),width
    t.set_viewport_size({'width':1366,'height':768})
    L('.coil-apply').click();wait("UI.ready()")
    assert E('UI.R.v.coilL')=='AE611PYA682MSZ'
    assert math.isclose(E('UI.R.v.RL'),.0089*(1+.00385*75))
    assert E('PCM.bom(UI.R.v).filter(x=>x.value==="AE611PYA682MSZ").length')==1
    E("UI.go('workbench');UI.wbSelect('L')")
    L('.wb-edit [data-coil=L]').first.click()
    L('.coil-reset').click()
    wait('UI.ready()')
    assert not E('UI.R.v.coilL') and math.isclose(E('UI.R.v.RL'),.0089*(1+.00385*75))
    print('PASS Series, part/µH search, applied copper, invalid states, four widths and manual detach')
    for path in sorted(cases.glob('*/*.cstudio')):
        obj=json.loads(path.read_text())
        assert E("x=>UI.loadProject(x,true)",obj)
        wait("UI.ready() && UI.injectionState().matched")
        part=next(iter(obj['design']['extra']['coils'].values()))['id']
        count=4 if path.stem[0] in 'CDEG' else 1
        row=E("PCM.bom(UI.R.v)").copy()
        assert [x['n'] for x in row if x['value']==part]==[count],row
        E("UI.go('stress')")
        L('.psa-item').filter(has_text=part).first.wait_for()
        with t.expect_download() as down:
            t.get_by_role('button',name="Export stress CSV",exact=True).first.click()
        with down.value.path().open(encoding="utf-8-sig") as f:
            entry,=[q for q in csv.DictReader(f) if q['Value']==part]
        assert int(entry["Quantity"])==count and float(entry['Rated_degC'])==155
        assert float(entry["Peak_A"])>=float(entry["RMS_A"])>0
        assert math.isclose(float(entry["Bias_W_group"]),count*float(entry["Bias_W_each"]),rel_tol=1.e-8)
        L('.psa-item').filter(has_text=part).first.click()
        assert 'inductance drop' in L('.psa-modal').inner_text()
        t.keyboard.press('Escape')
        E("UI.go('report')")
        wait('UI.ready()')
        assert part in L('body').text_content()
        assert part in E('UI.sheet().text')
        print("PASS",path.stem,part,"quantity",count,"PSA, BOM, report, schematic")
    E("UI.go('stage')")
    L('[data-coil=L]').first.click();t.keyboard.press('Escape')
    obj=json.loads(next(cases.glob('F*/*.cstudio')).read_text())
    assert E("x=>UI.loadProject(x,true)",obj)
    wait("UI.ready()"); E("UI.go('real')")
    L('[data-coil=Lf]').first.click()
    assert "AE526PGA102MSZ" in L('.coil-modal').inner_text()
    t.keyboard.press('Escape')
    assert not errors,errors
    print("PASS Main and second-stage controls, offline, no page or console errors")
    b.close()
