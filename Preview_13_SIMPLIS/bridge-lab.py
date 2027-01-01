import sys,json,os
from pathlib import Path as P
from playwright.sync_api import sync_playwright
d=P(__file__).resolve().parents[1]
import re
version=re.search(r'Preview 13\.(\d+)</title>',(d/'Converter_Studio_Preview_11.html').read_text(encoding='utf8')).group(1)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':1420,'height':960},offline=True)
 p.set_default_timeout(360000)
 errors=[]
 p.on("pageerror",lambda e: (print('ERROR',e,flush=True),errors.append(str(e))))
 p.goto((d/'Converter_Studio_Preview_11.html').as_uri())
 name="B_PSFB_22V"
 q=json.loads((d/'Preview_13_SIMPLIS'/name/(name+'.cstudio')).read_text(encoding='utf8'))
 assert p.evaluate('q=>UI.loadProject(q,true)', q)
 p.wait_for_function("UI.ready()")
 p.evaluate("UI.go('report')")
 p.wait_for_function("UI.ready() && document.querySelector('#lab-compare-components') && !document.querySelector('#lab-compare-components').disabled")
 p.get_by_text('Bridge lab',exact=True).first.click()
 lab=p.locator('.bl-lab')
 p.wait_for_function("document.querySelector('.bl-lab .bl-note')?.textContent.indexOf('Solving')===-1")
 print(lab.inner_text()[:250],flush=True)
 assert lab.locator('.bl-tabs button').count()==int(version)-4
 lab.get_by_label("Time samples").fill('time,voltage,current,gate\n'+'\n'.join(f'{j*.5},2,{3+j*.125},{int(j%20>=5 and j%20<15)*5}' for j in range(80)))
 lab.get_by_text("Read columns").click()
 lab.get_by_label('Time unit').select_option(label='µs')
 lab.get_by_label('Gate channel').select_option('3')
 lab.get_by_text('Analyze cycles').click()
 print(lab.inner_text()[-600:],flush=True)
 assert '3 cycles' in lab.inner_text() and '100 kHz measured' in lab.inner_text()
 for x in ['Save cycle CSV','Save transition CSV']:
    with p.expect_download() as e:lab.get_by_text(x).click()
    assert len(e.value.path().read_text(encoding='utf8').splitlines())== (4 if 'cycle' in x else 7)
 for tab in lab.locator('.bl-tabs button').all():
    t=tab.inner_text()
    if t!='Waveforms':tab.click()
    p.wait_for_timeout(200)
    print(t,lab.locator('section').first.inner_text()[:180],flush=True)
    assert lab.locator("section input").count(), (t,lab.locator("section").inner_text())
    if t=="Thermal":
      lab.get_by_text("Solve temperatures",exact=True).click()
      lab.get_by_text("Save thermal CSV",exact=True).wait_for()
      print("RESULT",lab.locator("section").inner_text()[-1100:],flush=True)
      assert "1 of 1 points converged" in lab.inner_text()
      with p.expect_download() as hot:lab.get_by_text("Save thermal CSV",exact=True).click()
      import csv
      rows=list(csv.DictReader(hot.value.path().read_text(encoding='utf8').splitlines()))
      assert len(rows)==12 and all(49.99<float(r["load_W"])<50.01 and float(r["part_C"])>=45 and 0<float(r["efficiency_pct"])<100 for r in rows)
      assert abs(sum(float(r["part_W"]) for r in rows)-float(rows[0]["heat_W"]))<1e-8
      assert len({round(float(r["resistance_ohm"]),9) for r in rows[:4]})>1
    for width in [390,1400]:
      p.set_viewport_size(dict(width=width,height=920))
      p.wait_for_timeout(150)
      assert lab.evaluate("e=>e.scrollWidth<=e.clientWidth+2"),(width,t,lab.evaluate("e=>[e.scrollWidth,e.clientWidth]"))
 assert not errors,errors
 print('PASS lab',version,flush=True)
 b.close()
