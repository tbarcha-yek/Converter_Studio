"""Reproduce reported issues using real controls on the offline release."""
import os,json,math,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
 b=p.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
 t.set_default_timeout(19000)
 t.context.set_offline(True);errors=[];downloads=[]
 t.on('pageerror',lambda e:errors.append(e.stack[:300]))
 t.on('console',lambda m:errors.append(m.text[:170]) if m.type=='error' else None)
 t.on('request',lambda q:errors.append(q.url[:180]) if q.url.startswith('http') else None)
 t.on('download',lambda d:downloads.append(d.suggested_filename))
 L=t.locator;e=t.evaluate;wait=t.wait_for_function
 def click(s):t.get_by_role("button",name=s,exact=True).first.click()
 def ready(): wait('UI.ready()')
 def near(s,q):a=e(s);assert math.isclose(a,q,rel_tol=1e-8,abs_tol=1e-18),(s,a,q)
 def query(s):
    t.keyboard.press('Control+k');L('.cs-find input').fill(s);t.keyboard.press('Enter')
    t.wait_for_selector('dialog.cs-find',state='detached')
 def ex(i):
    L('.lab-tool[aria-label=Examples]').click()
    L('.cs-examples button').nth(i-1).click();ready()
 def part(k):L('.wb-stage [data-component='+k+']').first.click()
 def save():
    with t.expect_download() as download:click('Save project')
    return json.loads(download.value.path().read_bytes())
 def open_file(content):
    file=Path(tmp)/'open.studio.json'
    file.write_text(content)
    with t.expect_file_chooser() as c:click('Open project')
    c.value.set_files(str(file))
 def select(s):L('.lab-extra').select_option(s)
 def close():t.keyboard.press("Escape")
 def label(s):return t.get_by_role("button",name=s,exact=True)
 t.goto(Path('Converter_Studio.html').resolve().as_uri())
 ready();ex(8)
 rev=e("UI.projectRevision()")
 part('Ccer1')
 assert "Ceramic capacitor bank" in L(".wb-title").inner_text()
 assert L('.wb-quantity input').input_value()=='4'
 click('Increase ceramic quantity');ready()
 near('UI.R.v.Ccer',110e-6);near('UI.R.v.C',.00272)
 click('Undo');ready();assert e('UI.projectRevision()')==rev
 print('PASS Ceramic bank target, plus control, electrical totals and undo')
 query('DCR')
 assert e('UI.W.part')=='RL',e('UI.W.part')
 assert L('.cxOn[data-component=RL]').count()>0
 inp=L('.wb-edit input[aria-label*="DCR"]').first
 inp.fill('-1');t.keyboard.press('Control+s');t.wait_for_timeout(220)
 assert not downloads and inp.get_attribute('aria-invalid')=='true',downloads
 inp.press('Escape');near('UI.R.v.RL',.001)
 inp.fill('1.5');inp.press('Enter');ready();near('UI.R.v.RL',.0015)
 e('document.querySelector(".wb-stage .cxBoard").fit()')
 part('Rsh')
 sh=L('.wb-edit input[aria-label="Shunt"]')
 sh.fill("2.2");sh.press('Enter');ready()
 text=L('.cs-update').inner_text();print('Automatic changes',text)
 assert all(s in text for s in ['R2','Rfs','C2'])
 L('.lab-compare').click();wait("!!UI.W.xb")
 assert "Duty at minimum input" in L('.lab-diff').inner_text()
 print('PASS Search, invalid-entry guard, auto adjustments and same-point comparison')
 L('.v-tab').click()
 L('.cs-hold').click();click('Hold fitted parts');ready()
 assert e('!!UI.S.design.fixed')
 assert e('UI.wbDiff()[0].length')<12
 assert e('document.documentElement.scrollHeight===innerHeight')
 part('Ccer1');click('Increase ceramic quantity');ready()
 near('UI.R.v.Ccer',110e-6);near('UI.R.v.Lcer',.4e-9/5);near('UI.R.v.Rcer',.002/5)
 part('C');click('Increase main bank quantity');ready()
 near('UI.R.v.Lesl',1e-9/5)
 select('learn')
 old=save()
 assert old['view']['tab']=='learn'
 ex(1);open_file(json.dumps(old))
 wait('UI.S.design.fixed&&UI.W.tab==="learn"&&UI.ready()')
 assert e('UI.snapshotProject()')==old
 t.reload();ready()
 assert L('.lab-extra').input_value()=='learn'
 assert e('UI.snapshotProject()')==old
 open_file('{not JSON')
 t.wait_for_selector('dialog[aria-label="Unreadable project"]');close()
 assert e('UI.projectRevision()')==old['revision']
 L('.cs-hold').click();click('Resume auto sizing');ready()
 assert not e('!!UI.S.design.fixed')
 near('UI.R.v.RL',.0015);near('UI.R.v.Rsh',.0022)
 near('UI.R.v.Ccer',110e-6);near('UI.R.v.C',.0034)
 print('PASS Hold, bank ESR/ESL, save/reopen/reload with selected panel, invalid JSON and release')
 L('.cs-status').click();t.wait_for_selector('.cs-checks');close()
 L('.wb-gm').click();assert 'Bode gain margin' in L('dialog').inner_text();close()
 query('Output impedance');assert e("UI.S.page==='impedance'")
 query('MLCC');assert e("UI.W.part==='Ccer1' && UI.S.page==='workbench'")
 print('PASS Checks, margin explanation and cross-tool search')
 ex(8);L('.lab-tool[aria-label=SIMPLIS]').click()
 assert L('[aria-current=page][aria-label=SIMPLIS]').count()==1
 level=L('[aria-label="Circuit for SIMPLIS"]')
 modes=level.locator('option').evaluate_all('xx=>xx.map(q=>q.value)')
 assert len(modes)==6
 for mode in modes:
    level.select_option(mode)
    if mode=='startup':
       assert not L(".port-match").is_visible()
       assert e("UI.sheet().K.loop===null")
       continue
    expected=e("UI.injectionState().ratio")
    with t.expect_download() as f:click('Save .sxsch')
    main=f.value.path().read_bytes()
    L(".port-match").click();t.wait_for_selector("dialog.sx-tm")
    assert expected in L(".sx-context").inner_text()
    with t.expect_download() as f:click("Save comparison .sxsch")
    assert main==f.value.path().read_bytes()
    assert (b'.subckt ISL73847 ' in main)==(mode=="chips")
    close()
    assert e("UI.simLevel")==mode and level.input_value()==mode
 print('PASS All AC comparison downloads match main circuit byte for byte, startup has no AC',modes)
 level.select_option('chips');click('Compare Renesas loop')
 with t.expect_download() as d:click('Save Divider CSV')
 csv=Path(tmp)/'predicted.csv';d.value.save_as(csv)
 L('[aria-label="SIMPLIS loop data"]').set_input_files(csv)
 t.wait_for_selector('dialog button:has-text("Save differences"):enabled')
 L('dialog .sx-est input').check()
 assert '61.466' in L('.sx-tm-read').inner_text()
 assert label('Save differences').is_enabled()
 L('dialog .sx-est input').uncheck()
 assert '59.515' in L('.sx-tm-read').inner_text()
 close()
 for node,feedback in [('OUT','load'),('V1','first'),('FBM','split')]:
    e("q=>{UI.set('two',true);UI.set('fb',q)}",feedback)
    ready()
    for phase in ['raw','studio']:
       L('[aria-label="Loop phase"]').select_option(phase)
       click('Compare Renesas loop')
       assert ('Export '+('−' if phase=='studio' else '')+node+'/FBT') in L('.sx-context').inner_text()
       assert L('[aria-label="Imported phase convention"]').input_value()==phase
       close()
 print('PASS V2 trace retention, 3 tap points × 2 sign conventions')
 ex(2);click('Report')
 click('Fix every value');ready();assert e('!!UI.S.design.fixed')
 click('Release fixed values');ready();assert not e('!!UI.S.design.fixed')
 print('PASS Report fix/release')
 assert not errors,errors
 print('PASS No remote requests or JS errors. No SIMPLIS run.')
 b.close()
