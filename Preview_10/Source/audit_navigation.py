"""Offline regression of direct part search, keyboard focus, alerts and panel anchors."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768})
 t.set_default_timeout(15000)
 t.context.set_offline(True)
 errors=[]
 t.on('pageerror',lambda e:errors.append(e.stack[:300]))
 t.on('console',lambda m:errors.append(m.text[:170]) if m.type=='error' else None)
 t.on('request',lambda q:errors.append(q.url[:130]) if q.url.startswith('http') else None)
 L=t.locator;e=t.evaluate;wait=t.wait_for_function
 def search(s):
    t.keyboard.press("Control+k")
    L(".cs-find input").fill(s)
    rows=L('.cs-option b').all_text_contents()
    print(s,rows[:3])
    assert rows,s
 def close():
    t.keyboard.press("Escape")
    assert not L('dialog[open]').count()
 def load():
    wait('UI.ready()')
    e("UI.loadProject(JSON.parse(document.getElementById('studio-examples').textContent)[7])")
    wait('UI.ready()')
 t.goto(Path('Converter_Studio.html').resolve().as_uri())
 load()
 for s,k in [('C2','C2'),('DCR','RL'),('Rs1','Rsh'),('MLCC','ncer'),('VOUT','Vo')]:
    search(s)
    t.keyboard.press("Enter");t.wait_for_timeout(100)
    assert e("document.activeElement.dataset.field")==k,(s,e("document.activeElement.outerHTML.slice(0,220)"))
 for s in ['U1','U3','Q1','Q2','ISL73847','ISL73041','VOUT','phase margin','crossover','setpoint','0.8','four-phase']:
    search(s);close()
 print("PASS Direct input focus, schematic references, example aliases and Escape")
 for w,h in [(390,844),(320,568)]:
    t.set_viewport_size(dict(width=w,height=h))
    for title in ('Editor','Circuit','Loop','Results','Editor','Circuit'):
       L('.cs-pane-jump button').filter(has_text=title).click()
       t.wait_for_timeout(160)
       assert L('.cs-pane-jump button[aria-current]').inner_text()==title,title
    assert e("document.documentElement.scrollWidth<=innerWidth")
    print(w,h,'PASS mobile pane anchors')
 e("UI.set('L',.001)");wait('UI.ready()')
 wait("!!document.querySelector('.cs-status.bad')")
 for w,h in [(320,568),(390,844)]:
    t.set_viewport_size(dict(width=w,height=h))
    status=L('.cs-status').get_attribute('aria-label')
    print(w,status)
    assert status.split(' · ')[-1] in L('.cs-all.bad').get_attribute('aria-label')
    L('.cs-all.bad').click()
    assert status==L('.cs-alert.bad').inner_text()
    L('.cs-alert.bad').click()
    assert L('.cs-checks').is_visible()
    close()
 print('PASS mobile summary and flagged checks')
 assert not errors,errors
 b.close()
