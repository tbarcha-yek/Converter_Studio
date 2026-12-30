"""Regression checks for project-local history, scope restoration and keyboard probe travel.
Run from Source after building. Set BROWSER to an existing Chromium executable if needed.
"""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

app = Path("Converter_Studio.html").resolve().as_uri()
projects = {n: json.loads(next(Path("examples").glob("0%d_*.cstudio" % n)).read_bytes()) for n in [1, 8]}
channels = ["sw1", "iL1", "vdcr1/vsh1", "vsh1/vo", "io", "vo"]
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("BROWSER") or None, args=["--disable-gpu"])

    def page():
        t = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        t.context.set_offline(True)
        t.set_default_timeout(30000)
        t.on("pageerror", lambda exc: errors.append(str(exc)))
        t.on("request", lambda req: errors.append(req.url[:100]) if req.url.startswith("http") else None)
        t.goto(app)
        t.wait_for_function("UI.ready()")
        return t

    t = page()
    e, wait, loc = t.evaluate, t.wait_for_function, t.locator
    def click(selector):
        loc(selector).first.click()

    def load(d):
        assert e("d=>UI.loadProject(d,true)", d)
        wait("UI.ready()")

    def bias(amps):
        click('.wb-bias[title="Change operating load"]')
        loc("dialog[open] input").fill(str(amps))
        t.get_by_role("button", name="Apply", exact=True).click()
        wait(f"UI.ready()&&UI.S.pt.Io==={amps}")

    load(projects[1])
    load(projects[8])
    assert e("!UI.past.length&&!UI.future.length&&UI.S.pt.Io===60")
    original = e("UI.projectRevision()")
    bias(18)
    assert e("UI.past.length===1&&UI.historyLabel(true).includes('60')")
    assert e("!UI.loadProject({app:'invalid'},true)&&UI.past.length===1")
    loc(".lab-measure").select_option("Tdivider")
    click(".w7-open")
    click("button[aria-label='Undo']")
    wait("UI.ready()&&UI.S.pt.Io===60")
    assert e("UI.projectRevision()") == original
    assert e("UI.W.tab==='scope'&&UI.W.cut==='Tdivider'&&UI.future.length===1&&!UI.past.length")
    click("button[aria-label='Redo']")
    wait("UI.ready()&&UI.S.pt.Io===18")
    assert e("UI.W.tab==='scope'&&UI.W.cut==='Tdivider'")
    click("button[aria-label='Undo']")
    wait("UI.ready()&&UI.S.pt.Io===60")
    bias(25)
    assert e("!UI.future.length")
    load(projects[1])
    assert e("!UI.past.length&&!UI.future.length")
    e("UI.look({Io:3},'continuous'); UI.look({Io:2},'continuous'); UI.look({Io:1},'continuous')")
    wait("UI.ready()&&UI.S.pt.Io===1")
    assert e("UI.past.length===1")
    e("UI.undo(true)")
    wait("UI.ready()&&UI.S.pt.Io===5")
    print("PASS opening, rejected file, bias, Undo, Redo and slider history")

    t.set_viewport_size({"width": 1720, "height": 980})
    e("UI.keep('scope2','scope')")
    load(projects[8])
    assert loc(".lab-extra").input_value()=="step" and loc(".osc7").count()==0
    loc(".lab-extra").select_option("z")
    click(".quick7")
    wait("!!document.querySelector('.osc7-plot')")
    saved = e("UI.snapshotProject()")
    assert saved["view"]["scopeBack"]=="z"
    click(".w7-close")
    assert loc(".lab-extra").input_value()=="z"
    saved["view"]["channels"] = channels
    other = page()
    other.evaluate("p=>UI.loadProject(p,true)",saved)
    other.wait_for_function("UI.ready()&&document.querySelector('.osc7-plot')?.clientWidth>200")
    assert other.evaluate("UI.snapshotProject().view")==saved["view"]
    other.locator(".w7-close").click()
    assert other.locator(".lab-extra").input_value()=="z"
    other.close()
    click("[data-layout=focus]")
    load(saved)
    wait("document.querySelector('.osc7-plot')?.clientWidth>200")
    assert e("document.querySelector('.lab-grid').dataset.preset==='focus'")
    click(".wb-dock .lab-zoom")
    assert e("document.querySelector('.osc7-plot').clientWidth>500")
    t.keyboard.press("Escape")
    click(".w7-close")
    assert loc(".lab-pane:visible").count()==2
    click(".w7-open")
    wait("document.querySelector('.osc7-plot')?.clientWidth>200")
    print("PASS saved scope, stale pane preference, quick return and Focus visibility")

    for layout in ["studio", "quad", "focus"]:
        click("[data-layout="+layout+"]")
        for w,h in [(1366,768),(1280,720),(1024,768),(912,602),(390,844),(320,568)]:
            t.set_viewport_size({"width":w,"height":h})
            t.wait_for_timeout(110)
            click('[data-id="vdcr1/vsh1"] .osc7-focus')
            t.wait_for_timeout(75)
            labels = loc(".osc7-focus span").all_text_contents()
            assert len(set(labels))==6, (layout,w,labels)
            assert "DCR1" in loc(".osc7-current").text_content()
            assert e("document.querySelector('.osc7-plot').clientHeight>=80")
            overflow=e("""()=>[...document.querySelectorAll(
                '.osc7,.osc7-traces,.osc7-current,.osc7-focus span,.osc7-stats,.osc7-stat,.osc7-read>*'
              )].filter(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1)
                .map(x=>[x.className,x.clientWidth,x.scrollWidth,x.clientHeight,x.scrollHeight,x.textContent.slice(0,50)])""")
            assert not overflow,(layout,w,h,overflow)
        t.set_viewport_size({"width":1366,"height":768})
    print("PASS six visible trace identifiers, full selected name, cursors and statistics at 18 layout/size combinations")

    click("[data-layout=studio]")
    click(".w7-close")
    load(projects[8])
    click(".w7-open")
    for _ in range(4):
        click(".wb-stage [aria-label='Zoom in']")
    for fit in [False, True]:
        if fit:
            click(".wb-stage .cxLevel")
        count = loc(".wb-stage .w7.aim").count()
        assert count>=10
        loc(".wb-stage .w7.aim[tabindex='0']").first.focus()
        for _ in range(count):
            assert e("""()=>{
               const a=document.activeElement,r=a.getBoundingClientRect(),
                     p=document.querySelector('.wb-stage .cxPane').getBoundingClientRect();
               return a.matches('.w7.aim')&&r.top<=p.bottom&&r.bottom>=p.top&&r.left<=p.right&&r.right>=p.left;
            }""")
            t.keyboard.press("ArrowRight")
        print("PASS",count,"keyboard targets visible", "fit" if fit else "zoomed")
    assert not errors, errors
    browser.close()
