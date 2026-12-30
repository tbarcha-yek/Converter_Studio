"""Verify the exact cases printed in the engineering review."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import math,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("BROWSER"),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768})
 t.context.set_offline(True)
 t.on('pageerror',lambda e:print(e.stack[:240]))
 t.goto(Path('Converter_Studio.html').resolve().as_uri())
 e=t.evaluate
 def ready():t.wait_for_function('UI.ready()')
 def example(n):
    e("n=>UI.loadProject(JSON.parse(document.getElementById('studio-examples').textContent)[n-1])",n);ready()
 def state(tag):
    v=e('[UI.R.v.RL,UI.R.v.Rsh,UI.R.v.Rfs,UI.R.v.R2,UI.R.v.C2,UI.R.v.ncer,!!UI.S.design.fixed]')
    print(tag,v);return v
 ready()
 example(8)
 e("UI.baseline()")
 original=state('Original')
 e("UI.fix()"); ready();e("UI.set('Rsh',.0022)");ready()
 held=state('Held')
 e("UI.unfix()");ready()
 auto=state('Resumed')
 assert original[2:5]==held[2:5] and held[1]==auto[1]==.0022
 assert original[0]==auto[0]==.001 and original[-2]==auto[-2]==4
 assert auto[2:5]!=original[2:5]
 e("UI.set('ncer',6)");ready();e("UI.fix()");ready()
 for n in [6,9]:
    e("n=>UI.set('ncer',n)",n);ready()
    nums=e("[UI.R.v.Ccer,UI.R.v.Rcer,UI.R.v.Lcer]")
    print(n,'ceramics while held',nums)
    assert all(math.isclose(x,y,rel_tol=1e-9) for x,y in zip(nums,[n*22e-6,.002/n,.4e-9/n]))
 for n in [5,6]:
    e("n=>UI.set('nC',n)",n);ready()
    esl=e("UI.R.v.Lesl");print(n,'bulk ESL',esl);assert math.isclose(esl,1e-9/n,rel_tol=1e-9)
 example(1)
 t.select_option('.lab-measure','Tm'); t.wait_for_function('UI.W.tm?.x===UI.X')
 row=t.locator('.lab-measurements').inner_text(); print(row,e('[UI.X.gm,UI.X.fz]'))
 t.locator('[aria-label="SIMPLIS"].lab-tool').click()
 t.get_by_role("button",name="Compare loop (Tm)",exact=True).click()
 detail=t.locator('.sx-tm-read').inner_text()
 print(detail)
 assert '13.939' in detail and abs(e('UI.X.gm')-12.57)<.001
 print('PASS Engineering review examples')
 b.close()
