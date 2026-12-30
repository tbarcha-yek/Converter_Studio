"""Exercise the child document from a local file with all HTTP blocked."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("BROWSER"),args=["--disable-gpu"])
 c=b.new_context(viewport={"width":1440,"height":900});c.set_offline(True);c.set_default_timeout(45000)
 errors=[];c.on("page",lambda t:t.on("pageerror",lambda x:errors.append(str(x))))
 c.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") else None)
 t=c.new_page();t.goto(Path("Converter_Studio.html").resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function
 def load(n):
  path=next(Path("examples").glob(f"{n:02}*.cstudio"))
  assert e("x=>UI.loadProject(x,true)",json.loads(path.read_bytes()))
  wait("UI.ready()")
 def sync():
  wait("UI.ready()")
  v=e("UI.projectRevision()")
  w.wait_for_function("s=>document.querySelector('header strong').textContent.includes(s)",arg=v)
  return v
 def pop():
  with t.expect_popup() as ew:t.locator(".l8-open").click()
  return ew.value
 load(1);w=pop();r0=sync()
 w.locator("svg.cs-bode-scope").wait_for()
 old=w.locator(".l8-strip").inner_text()
 w.get_by_text("Pin reference",exact=True).click()
 e("UI.set('R2',UI.R.v.R2*1.15)")
 assert sync()!=r0
 w.wait_for_function("()=>document.querySelector('.l8-strip').textContent.includes('Crossings')")
 assert old!=w.locator(".l8-strip").inner_text() and r0 in w.locator('footer').inner_text()
 w.get_by_label("Loop measurement").select_option("Tm")
 wait("UI.W.cut==='Tm'&&UI.simExport.plane==='command'")
 assert "hidden" in w.locator('footer').inner_text()
 w.get_by_label("Phase display").select_option("signed")
 wait("UI.W.phaseView==='signed'&&UI.simExport.phase==='studio'")
 w.locator(".l8-bias input").last.fill("3");w.get_by_text("Apply",exact=True).click()
 wait("UI.S.pt.Io===3");sync()
 print("PASS linked component change, pinned reference, port guard, phase and bidirectional operating point")
 w.get_by_text("Both",exact=True).click()
 a=json.loads(Path("../Examples/Probe_Lab/08_Probe_DCR.cstudio").read_bytes())
 assert e("x=>UI.loadProject(x,true)",a);sync();w.wait_for_function("document.querySelectorAll('.osc7-trace').length===6")
 assert w.locator('.cs-bode-scope').is_visible()
 w.get_by_text("Clear reference",exact=True).click()
 w.wait_for_function("document.querySelector('.l8-strip').innerText.includes('Crossings')")
 if os.getenv('CS_LIVE'):
  w.set_viewport_size({"width":1300,"height":900});w.wait_for_timeout(500)
  w.screenshot(path=os.getenv("CS_LIVE"))
 w.locator(".osc7-remove").first.click()
 wait("UI.W.channels.length===5 && document.querySelectorAll('.osc7-trace').length===5")
 t.locator(".osc7-remove").first.click()
 w.wait_for_function("document.querySelectorAll('.osc7-trace').length===4")
 w.get_by_text("Impedance",exact=True).click();w.locator(".plot > svg g[clip-path] path.line").first.wait_for()
 e("UI.go('worst')")
 e("UI.look({Io:30})");sync()
 w.get_by_text("Loop",exact=True).click();w.locator(".cs-bode-scope").wait_for()
 w.close();load(6);w=pop();sync();w.locator(".cs-bode-scope").wait_for()
 t.locator(".l8-open").click()
 assert len(c.pages)==2
 print("PASS 6-trace project switch, bidirectional channel selection, impedance, navigation, close, reopen, window reuse")
 w.close()
 e("()=>{const open=window.open;try{window.open=()=>null;Studio.openLive(UI)}finally{window.open=open}}")
 assert "blocked" in t.locator("#toast").inner_text()
 w=pop();sync()
 t.close();w.wait_for_function("document.body.innerText.includes('Studio closed')||window.closed")
 assert not errors,errors
 print("PASS simulated pop-up denial, visible disconnect after parent close, no page errors or network requests")
 b.close()
