"""Offline verification of the per-item workbook and integration."""
from pathlib import Path
import csv,json,os,math
from playwright.sync_api import sync_playwright
out=os.environ.get('PSA_EXAMPLES')
def projects(n):
 return json.loads(next(Path("examples").glob(f"{n:02}*.cstudio")).read_text())
def load(n):
 assert e("x=>UI.loadProject(x,true)",projects(n))
 wait("UI.ready()")
 e("UI.go('stress')")
 wait("!!document.querySelector('.psa-line')")
def data():
 with t.expect_download() as save:t.get_by_text("Export stress CSV",exact=True).first.click()
 if out:save.value.save_as(Path(out)/f"{number:02}_Stress.csv")
 with save.value.path().open(encoding="utf-8-sig") as f:return list(csv.DictReader(f))
def row(name):
 return next(x for x in values if x['Reference']==name)
def item(name):
 t.locator('.psa-item').filter(has_text=name).first.click()
def setfield(label,x):
 t.locator("dialog").get_by_label(label,exact=True).fill(str(x))
def apply():t.locator("dialog").get_by_text("Apply limits",exact=True).click()
def approx(x,y):
 assert abs(float(x)-y)<1e-8*max(1,abs(y)),(x,y)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("BROWSER"),args=["--disable-gpu"])
 c=b.new_context(viewport={"width":1440,"height":930});c.set_offline(True);c.set_default_timeout(60000)
 errors=[];t=c.new_page()
 t.on("pageerror",lambda x:errors.append(str(x)))
 t.on("console",lambda x:errors.append(x.text[:200]) if x.type=="error" else None)
 t.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") else None)
 t.goto(Path("Converter_Studio.html").resolve().as_uri());e=t.evaluate;wait=t.wait_for_function
 for number in range(1,9):
  load(number);values=data();qty=sum(int(x['Quantity']) for x in values)
  assert values and all('NaN' not in str(x) and 'undefined' not in str(x) and None not in x for x in values)
  assert all(int(x['Unstable_or_missing'])==0 for x in values)
  approx(values[0]['Bias_total_known_W'],sum(float(x['Bias_W_group'] or 0) for x in values))
  assert all(float(x['Max_mean_W_each'])+1e-9>=float(x['Bias_W_each']) for x in values if x['Bias_W_each'])
  assert all(float(x['Peak_A'])+1e-8>=float(x['RMS_A']) for x in values if x['RMS_A'] and x['Peak_A'])
  if number in [2,8]:
   assert qty==e('PCM.bom(UI.R.v).reduce((s,q)=>s+q.n,0)')
   assert len(values)==e('PCM.bom(UI.R.v).length+1')
   assert row("R_FIL")["RMS_A"]
  print(number,len(values),qty,round(float(values[0]['Bias_total_known_W']),6),flush=True)
  if number==1:
   approx(row("Q1")['Peak_V'],14)
   assert row("Q1")['Bias_W_each']=='' and row("L")['Bias_W_each']==''
   assert abs(float(row("L")['Peak_A'])-5.804)<.025
   assert abs(float(row("C_o")['Bias_W_each'])-.018*(5*(1-5/9)/(200000*10e-6))**2/12)<.0002
  if number==4:assert row("Rb")['Max_mean_W_each'] and row("Wct")['RMS_A']
  if number==6:assert row("Cf")['RMS_A'] and row("Lf")['RMS_A'] and row("Rd")['Max_mean_W_each']
 if out:t.screenshot(path=Path(out)/"Parts_stress.png")
 sh=row("R_SEN");approx(sh["Max_mean_W_each"],.002*float(sh['RMS_A'])**2)
 approx(row("L")["Max_mean_W_each"],.001*float(row("L")['RMS_A'])**2)
 approx(row("C_o")["Max_mean_W_each"],.006*float(row("C_o")['RMS_A'])**2)
 approx(row("U7")["Bias_W_each"],.022*6)
 print("PASS BOM coverage, phase shunt, DCR, capacitor sharing, CT burden, damping and selected-bias sum")
 out=None;rev=e("UI.projectRevision()")
 item("R_SEN")
 for label,x in [("Power (W)",1),("Power (%)",80),("Max applied (°C)",100),("Power knee (°C)",70),("Max rated (°C)",130),("RMS (A)",20),("Current (%)",70)]:setfield(label,x)
 apply();values=data();sh=row("R_SEN");approx(sh["Allowed_W"],.4);approx(sh["Allowed_RMS_A"],14)
 assert sh["Status"]=="Over limit" and e("UI.projectRevision()")==rev
 saved=e("UI.snapshotProject()");assert saved['view']['page']=='stress'
 e("UI.undo(true)");wait("!UI.S.design.extra.psa")
 e("UI.undo(false)");wait("!!UI.S.design.extra.psa")
 assert e("x=>UI.loadProject(x,true)",saved)
 wait("!!document.querySelector('.psa-line')");values=data();approx(row("R_SEN")["Allowed_W"],.4)
 item("R_SEN");setfield("Power knee (°C)",140);apply();assert t.locator('.psa-error').inner_text()
 t.keyboard.press("Escape");wait("!document.querySelector('dialog.psa-modal')")
 e("UI.go('report')");wait("!!document.querySelector('.psa-summary .psa-kpis')")
 assert 'R_SEN' in t.locator('.psa-summary').inner_text()
 print("PASS linear derating, invalid inputs, over-limit links, undo, redo, save, reload, report summary")
 load(1)
 item('Q1');setfield("Extra series R (mΩ)",10);setfield("Extra heat (W)",.1);apply()
 values=data();approx(row("Q1")["Max_mean_W_each"],float(row("Q1")["RMS_A"])**2*.01+.1)
 e("UI.look({Vg:14,Io:.5})");wait("document.querySelector('.psa-kpis')?.innerText.includes('14 V · 0.5 A')")
 for width in [1280,840,390]:
  t.set_viewport_size({"width":width,"height":860});t.wait_for_timeout(250)
  assert e("document.documentElement.scrollWidth")<=width+2
 d=next(Path("../Investigation/SIMPLIS/Generated").glob("*0p5A_778.cstudio"))
 assert e("x=>UI.loadProject(x,true)",json.loads(d.read_text()))
 e("UI.go('stress')");wait("!!document.querySelector('.psa-risk')")
 assert e("document.querySelector('.psa-kpis strong').innerText")=="—"
 print("PASS added heat, changed bias, desktop and small screens, unstable operating point exclusion")
 assert not errors,errors[:2]
 print("PASS No network requests, page or console errors.")
 b.close()
