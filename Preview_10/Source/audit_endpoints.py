"""Run a complete UI sweep on the generic buck and a short one on all 8 projects.
Set CS_WCA to a folder for the failed units. Use --two-stage for 262144 more cases."""
import os,json,sys,csv
from pathlib import Path
from playwright.sync_api import sync_playwright
def load(n):
 a=json.loads(next(Path("examples").glob(f"{n:02}*.cstudio")).read_text())
 assert e("x=>UI.loadProject(x,true)",a)
 wait("UI.ready()")
 e("UI.go('worst')")
 wait("!!document.querySelector('.e8-check button')")
def check(val):
 return abs(val-.00425)<1e-10
def fill(label,num):
 inp=t.get_by_label(label,exact=True)
 inp.fill(str(num));inp.press("Tab")
 wait("UI.ready()")
def run(n):
 load(n)
 t.get_by_text("Check all endpoints",exact=True).click()
 while e("UI.batchBusy()"):
  t.wait_for_timeout(1000)
  x=e("UI.batchNow().done")
  if x%20000<1400:print("progress",x)
 print(e("UI.endpointSummary()"))
 z=e("()=>{const r=UI.batchNow();return [r.done,r.unstable,r.issues,r.status,r.per.map(p=>p.bad)]}")
 if n==6:
  assert z[:4]==[262144,0,0,'complete'],z
  return
 assert z==[16384,112,0,"complete",[48,0,64,0]],z
 if out:
  t.screenshot(path=str(out/'Endpoint_summary.png'))
 with t.expect_download() as f:t.get_by_text('Save flagged CSV',exact=True).click()
 path=f.value.path()
 bad=list(csv.DictReader(path.open()))
 assert len(bad)==112 and all(x['vin_V']=='9' and float(x['radius'])>1 for x in bad)
 assert all(float(x["dominant_mu_real"])<-1 and abs(float(x["dominant_mu_imag"]))<1e-8 and abs(float(x["mode_Hz"])-90000)<1e-6 for x in bad)
 assert set(x['R1_factor'] for x in bad)=={'0.99575','1.00425'}
 if out:f.value.save_as(out/'01_Flagged.csv')
 q=e("UI.batchNow().bad[0]")
 t.locator('.e8-bad button').first.click()
 wait("UI.ready()&&!!UI.S.design.unit")
 assert not e("UI.X.stable")
 val=e("()=>{let b=UI.R.op;return b.c.exact(b.comp,b.opt).radius()}")
 assert abs(val-q['radius'])<1e-7
 if out:(out/'01_Full_load_corner.cstudio').write_text(json.dumps(e("UI.snapshotProject()"),indent=2))
 t.get_by_text('Back to the design',exact=True).click()
 wait("UI.ready()&&!UI.S.design.unit")
 assert e("UI.X.stable&&UI.batchNow().unstable===112")
 e("UI.go('report')")
 assert "112 unstable" in L("#main").inner_text()
 e("UI.go('worst')")
 fill("R1 EOL ±%",0.5)
 assert not e("UI.batchNow()")
 print("PASS full buck endpoint coverage, flagged CSV, exact unit reproduction, return, report and invalidation.")
with sync_playwright() as p:
 out=Path(os.environ['CS_WCA']) if 'CS_WCA' in os.environ else None
 if out:out.mkdir(parents=True,exist_ok=True)
 b=p.chromium.launch(executable_path=os.getenv("BROWSER"),args=["--disable-gpu"])
 t=b.new_page(viewport={"width":1440,"height":920},accept_downloads=True)
 t.context.set_offline(True);t.set_default_timeout(45000)
 errors=[];t.on('pageerror',lambda x:errors.append(str(x)))
 t.on('request',lambda r:errors.append(r.url[:70]) if r.url.startswith('http') else None)
 t.goto(Path("Converter_Studio.html").resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function;L=t.locator;wait("UI.ready()")
 if '--two-stage' in sys.argv:
  run(6);assert not errors,errors;b.close();sys.exit()
 run(1)
 load(1)
 def cost(k):
  return e("k=>UI.spreads()[k].reduce((a,b)=>a*b[1],1)-1",k)
 assert check(cost('R1')) and check(cost('R2'))
 assert e("Array.from(document.querySelectorAll('input[aria-label*=EOL]')).every(q=>q.value==='0')")
 fill("Max °C",105);assert abs(cost('R1')-.005)<1e-10
 fill("R1 EOL ±%",.3);fill("C EOL ±%",1)
 assert abs(cost('R1')-.008)<1e-10 and abs(cost('C')-.3332)<1e-10
 t.get_by_label("Temperature evaluation").select_option("cold");wait("UI.ready()")
 assert abs(cost('R1')-.00725)<1e-10
 d=e("UI.snapshotProject()")
 assert e("x=>UI.loadProject(x,true)",d);wait("UI.ready()")
 assert abs(cost('R1')-.00725)<1e-10
 d['design']['extra']['wca']['min']=60
 assert not e("x=>UI.loadProject(x,true)",d)
 e("document.querySelectorAll('dialog').forEach(q=>q.close())")
 print("PASS resistor defaults, temperature selection, additive tolerance, independent EOL, reload and invalid range rejection")
 for n in range(1,9):
  load(n)
  vals=e("""()=>{const v=UI.R.v,k=UI.S.design.kind,limits=UI.spreads(),at=[{Vg:v.Vg1,Io:v.Io},{Vg:v.Vg2,Io:Math.max(v.Iom,.01*v.Io)}],stride=2**Object.keys(limits).length;
   let tested=0;
   for(let a=0;a<2;a++)for(const mask of [0,stride-1,Math.floor(stride/3)]){
     const [row]=PCM.TASKS.endpoints({kind:k,v,limits,at,offset:a*stride+mask,length:1,metrics:true});
     if(row.radius==null)continue;
     const u=PCM.unit(UI.S.design,UI.R,limits,Object.fromEntries(Object.keys(limits).map((k,j)=>[k,mask&(1<<j)?1:-1])));
     const r=PCM.values(u),b=PCM.build(k,r.v,at[a]),ex=b.c.exact(b.comp,b.opt);
     if(Math.abs(ex.radius()-row.radius)>1e-7)throw Error(k+' '+mask+' '+ex.radius()+' vs '+row.radius);
     tested++;
   }
   return [tested,stride*new Set([v.Vg1,v.Vg2]).size*(v.Iom<v.Io?2:1)];}""")
  if n==4:assert check(cost("Ri"))
  assert vals[0]>0
  print('PASS',n,vals[0],'reproduced endpoint solves out of',vals[1],'possible cases')
 t.get_by_text("Check all endpoints",exact=True).click()
 wait("UI.batchNow().done>0")
 t.get_by_text("Stop check",exact=True).click()
 assert e("UI.batchNow().status==='stopped'&&UI.batchNow().done<UI.batchNow().total")
 load(1)
 for k in list(e("Object.keys(UI.spreads())")):
  if k not in ("R1","R2"):t.get_by_label("Vary "+k,exact=True).uncheck()
 t.get_by_label("Endpoint metrics").select_option("full")
 t.get_by_text("Check all endpoints",exact=True).click()
 wait("UI.batchNow()?.status==='complete'")
 assert e("UI.batchNow().done===16&&Object.keys(UI.batchNow().best).length===4")
 assert not errors,errors
 print("PASS cancellation, fixed parameters, full loop metrics and offline session")
 b.close()
