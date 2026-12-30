"""Offline interaction checks for the layout study. Run from the source folder."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys,json,tempfile
app=Path(sys.argv[1] if len(sys.argv)>1 else 'Converter_Studio.html').resolve()
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
 b=p.chromium.launch(executable_path=os.getenv("BROWSER") or None,args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
 t.set_default_timeout(45000); errors=[]; net=[]
 t.on("pageerror",lambda e:errors.append(e.stack[:270]))
 t.on("console",lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
 t.on("request",lambda r:net.append(r.url[:95]) if r.url.startswith("http") else None)
 t.context.set_offline(True)
 t.goto(app.as_uri())
 e=t.evaluate;wait=t.wait_for_function
 def ready(): wait("UI.ready() && document.querySelector('.cs-bode-scope')")
 def mode(p):t.locator('[data-layout='+p+']').click()
 def check():
    assert not errors,errors
    assert not net,net
    assert e("document.documentElement.scrollWidth<=innerWidth"),e("[innerWidth,document.documentElement.scrollWidth, UI.S.page]")
    assert not e(r"/(?:\bundefined\b|\bNaN\b|\bnull\b|Changesnull|\[object Object\])/.test(document.querySelector('#main').innerText)"),e("document.querySelector('#main').innerText.slice(0,300)")
 ready();check(); print("Browser",b.version)
 t.wait_for_selector(".wb-dock .line")
 assert e("UI.S.pt.Vg===12&&UI.S.pt.Io===5&&UI.X.fx>53000&&UI.X.fx<54000")
 baseline=e("UI.projectRevision()")
 print("Initial",baseline)
 for w,h in [(1920,1080),(1536,864),(1366,768),(1280,720),(1100,700),(1024,768),(920,720),(768,920),(390,844),(360,760)]:
    t.set_viewport_size(dict(width=w,height=h))
    for layout in ["studio","quad","focus"]:
        mode(layout)
        t.wait_for_timeout(65);check()
        q=e("""()=>[...document.querySelectorAll('.lab-pane')].filter(n=>n.offsetWidth>0).map(n=>[n.offsetWidth,n.offsetHeight])""")
        assert len(q)==(2 if layout=="focus" else 4),(w,layout,q)
        if w>900 and layout=='quad':assert abs(q[0][0]-q[1][0])<2 and abs(q[0][1]-q[2][1])<2,q
        if w>900:assert e("document.documentElement.scrollHeight-innerHeight")<2,(w,h,e("document.documentElement.scrollHeight"))
        assert e("UI.projectRevision()")==baseline
    print("Layout presets",w,h,"PASS")
 t.set_viewport_size(dict(width=1366,height=768))
 mode('studio');t.wait_for_timeout(250)
 for key in ['cols','rows']:
    handle=t.locator('.split-handle.'+key)
    start=handle.get_attribute('aria-valuenow')
    handle.focus()
    handle.press('ArrowLeft')
    assert int(handle.get_attribute('aria-valuenow'))==int(start)-1
    handle.press('Home');assert handle.get_attribute('aria-valuenow')==start
    loc=handle.bounding_box()
    ax,ay=loc['x']+loc['width']*.3,loc['y']+loc['height']*.3
    t.mouse.move(ax,ay);t.mouse.down();t.mouse.move(ax-37,ay-30,steps=4);t.mouse.up()
    assert int(handle.get_attribute('aria-valuenow'))<int(start)
    handle.dblclick(position=dict(x=3,y=3));assert handle.get_attribute('aria-valuenow')==start
 print("Drag, keyboard resize and reset PASS")
 for selector in ['.cxExpand','.wb-tabs .lab-zoom','.lab-mainplot .lab-zoom','.wb-dock .lab-zoom']:
    t.locator(selector).click()
    assert t.locator('.lab-pane:visible').count()==1,selector
    t.keyboard.press('Escape')
    assert t.locator('.lab-pane:visible').count()==4,selector
 print("Expand and restore all four panes PASS")
 t.locator('.wb-quantity button').filter(has_text='+').first.click()
 wait('UI.ready()&&UI.R.v.nC===2&&UI.W.xb&&UI.W.xb!==UI.X')
 t.wait_for_selector(".wb-dock .line")
 assert e('UI.R.op.c.Rseries===0.02')  # Physical series shunt is now active.
 assert abs(e('UI.X.fx')-26746.54)<2
 print("Edited capacitor",e("[UI.R.v.nC,UI.W.xb.fx,UI.X.fx,UI.X.pm]"))
 t.locator('.lab-compare').click()
 assert '26.75' in t.locator('.lab-diff').inner_text()
 t.locator('.v-tab').click()
 for name in ['changes','learn','control','wave','parts','z','step']:
    t.select_option('.lab-extra',name)
    t.wait_for_timeout(200);check()
    if name=='step': t.wait_for_selector('.wb-dock .line')
    if name=='control':
       t.wait_for_selector('.wb-loop .lb')
       assert e('document.querySelector(".lmbox").offsetHeight>170')
    if name=='learn':
       t.wait_for_selector('.lab-special .katex')
       e("UI.wbSelect('L')");assert 'inductor' in t.locator('.lab-special').inner_text().lower()
       e("UI.wbSelect('C')")
    if name=='changes':assert '26.75' in t.locator('.lab-special').inner_text()
    print("Panel",name,"PASS")
 t.select_option(".lab-measure","Tm")
 if t.locator('dialog.port-choice').count():
    t.get_by_role('button',name="Use Studio reference",exact=True).click()
 wait("UI.W.tm?.x===UI.X")
 q=t.locator(".cs-bode-scope")
 q.focus();q.press('ArrowRight')
 assert 'gain' in q.get_attribute('aria-valuetext')
 t.locator(".lab-base").click();assert not e("UI.W.compare")
 t.locator(".lab-base").click()
 t.locator('.e-tab').click()
 t.wait_for_selector('.wb-content .ln-lesson')
 t.locator('.wb-pin').click()
 e("UI.wbSelect('L')")
 assert e("UI.W.pin==='C'&&UI.W.part==='L'")
 t.locator('.wb-pin').click();t.locator('.v-tab').click()
 print("Tm, linked cursor, comparison and equation pin PASS")
 rev=e("UI.projectRevision()")
 t.locator('.lab-tool[aria-label=Analyze]').click()
 t.locator('.lab-item').filter(has_text="Output impedance").click()
 assert e("UI.S.page==='impedance'")
 t.locator('.wb-compact button').filter(has_text="Show circuit").click()
 t.wait_for_selector('#wb-strip .cxDrawing')
 t.locator('.wb-compact button').filter(has_text="Hide").click()
 t.locator('.lab-return').click()
 ready();assert e("UI.projectRevision()")==rev
 t.locator('.lab-tool[aria-label=Learn]').click();t.wait_for_selector('dialog.ln-book')
 t.keyboard.press("Escape")
 print("Context and notebook PASS")
 for name in e("UI.order"):
    e("n=>UI.go(n)",name);t.wait_for_timeout(125);check()
    assert e("UI.S.page")==name
    print("Tool",name,"PASS")
 t.locator('.lab-return').click(); ready()
 with t.expect_download() as ev:t.locator('#lab-save').click()
 assert json.loads(ev.value.path().read_bytes())==e("UI.snapshotProject()")
 t.reload();ready();assert e("UI.projectRevision()")==rev
 print("Save, reload PASS")
 for k,path in enumerate(sorted(Path("examples").glob("*.cstudio"))):
    t.locator('.lab-tool[aria-label=Examples]').click()
    t.locator('.cs-examples button').nth(k).click()
    ready();check();a=json.loads(path.read_bytes())
    assert e("UI.snapshotProject()")==a,path
    print(path.name,a["revision"],"PASS")
    mode("quad");check();mode("studio")
    if k==0:
       t.select_option('.lab-measure','Tm');wait('UI.W.tm?.x===UI.X')
       assert 'Bode GM' in t.locator('.lab-measurements').inner_text()
       t.locator('.lab-mainplot .lab-title button[aria-label="Compare loop (Tm) in SIMPLIS"]').click()
       t.wait_for_selector('dialog.sx-tm')
       assert e('UI.simLevel')=='model'
       with t.expect_download() as file:t.get_by_role('button',name='Save comparison .sxsch',exact=True).click()
       assert file.value.path().stat().st_size>2000
       t.keyboard.press('Escape')
       print("SIMPLIS matched download",file.value.path().stat().st_size)
       t.locator('.lab-return').click();ready()
 check()
 print("PASS. No external requests, script or console errors.")
 b.close()
