"""Offline release and example generator. Set BROWSER to use an existing Chromium binary."""
import csv,io,json,os,sys,shutil,hashlib,re
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
with sync_playwright() as p, TemporaryDirectory() as tmp:
 out=Path(sys.argv[1] if len(sys.argv)>1 else tmp)
 out.mkdir(exist_ok=True,parents=True)
 b=p.chromium.launch(executable_path=os.getenv("BROWSER") or None,args=["--disable-gpu"])
 t=b.new_page(viewport={"width":1536,"height":900},accept_downloads=True)
 t.context.set_offline(True);t.set_default_timeout(14000)
 errors=[]; t.on("pageerror",lambda e:errors.append(e.stack[:320]))
 t.on('request',lambda r: errors.append(r.url[:100]) if r.url.startswith('http') else None)
 t.on("console",lambda m:errors.append(m.text[:220]) if m.type=='error' else None)
 e=t.evaluate;wait=t.wait_for_function
 def ready():wait("UI.ready() && !UI.X.error")
 def btn(label):return t.get_by_role('button',name=label,exact=True)
 def download(click,path):
    with t.expect_download() as f:click()
    f.value.save_as(path);return path.read_text()
 t.goto(Path("Converter_Studio.html").resolve().as_uri());ready()
 print('Browser',b.version)
 e("UI.go('report')")
 pick=t.locator('[aria-label="Circuit for SIMPLIS"]')
 assert pick.input_value()=='chips'
 for num in ['02','08']:
    file=next(Path('examples').glob(num+'*.cstudio'))
    sub=out/file.stem;sub.mkdir(exist_ok=True)
    obj=json.loads(file.read_text()); assert e("x=>UI.loadProject(x,true)",obj)
    ready()
    if num=='08':
      field=t.locator('.wb-content input[type=text]').nth(1)
      assert field.input_value()=='1'
      field.fill('1.5');field.press("Enter")
      wait("UI.ready()&&Math.abs(UI.R.v.RL-.0015)<1e-12")
      assert abs(e('UI.R.op.c.Rseries')-.0035)<1e-10
      d=e("UI.snapshotProject()")
      assert d['design']['own']['RL']==.0015
      assert e("x=>UI.loadProject(x,true)",d)
      ready()
      assert e("UI.R.v.RL===.0015")
      e("UI.set('side','winding')");ready()
      assert e("UI.R.v.Rwi===.0015 && UI.R.op.c.Rseries===.0015")
      e("UI.set('side','inductor')");ready()
      assert e("UI.R.v.RL===.0015&&UI.R.op.c.Rsense===.002")
      assert e("x=>UI.loadProject(x,true)",obj);ready()
      print("DCR field, save/reopen, shunt to winding and back PASS")
    assert e('UI.snapshotProject()')==obj
    shutil.copy2(file,sub/file.name)
    t.locator('.lab-tool[aria-label=SIMPLIS]').click()
    assert pick.input_value()=='chips'
    session=e("UI.session('python',UI.S.design,UI.R)")
    (sub/"Companion.py").write_text(session)
    for k in ("R2","C1","C2","RL"):
       v=float(re.search(r"\b"+k+r"=([0-9.e+-]+)",session).group(1))
       assert abs(v-obj["fitted"][k])<1e-8*abs(v), (k,v,obj["fitted"][k])
    print("Companion fitted compensator and DCR PASS")
    for level,name in [('chips','Loop_AC'),('startup','Startup')]:
       pick.select_option(level)
       assert t.locator('[aria-label="Current sensing"]').input_value()=='isen'
       assert t.locator('#lab-compare-renesas').is_visible()==(level=='chips')
       sheet=download(btn("Save .sxsch").click,sub/(name+".sxsch"))
       btn('Netlist for SIMPLIS').click()
       net=download(t.locator("dialog").get_by_role("button",name="Save",exact=True).click,sub/(name+".net"))
       t.keyboard.press("Escape")
       for content in [sheet,net]:
          assert ('.subckt ISL74420_CHIP ' in content)==(num=='08' and level=='startup')
          assert content.count('.subckt ISL73847 ')==content.count('.subckt ISL73041 ')==1
          assert not '.INCLUDE ' in content.upper()
          assert 'R8 50 49 0.9' in content
       dcr=re.findall(r"^R_S_IL\d+ \d+ \d+ ([^ \n]+)$",net,re.M)
       assert [float(x) for x in dcr]==[obj['fitted']['RL']]*obj['fitted']['N'],dcr
       assert ('\n.AC DEC ' in net)==(level=='chips')
       assert ('\n.POP ' in net)==(level=='chips')
       print(file.stem,level,'actual UI downloads PASS. DCR in ohms',dcr)
    pick.select_option("chips")
    btn('Preview schematic').click();t.wait_for_selector('.sx-viewport svg');t.keyboard.press("Escape")
    for v2 in [False,True]:
       t.locator('.ren-nominal input').set_checked(v2)
       btn("Compare Renesas loop").click()
       t.wait_for_selector('dialog.sx-tm')
       metric="Divider V2" if v2 else "Divider"
       print(' '.join(t.locator('.sx-tm-read').inner_text().split()))
       path=sub/("Estimate_V2.csv" if v2 else "Studio_divider.csv")
       data=download(btn("Save "+metric+" CSV").click,path)
       t.locator('[aria-label="SIMPLIS loop data"]').set_input_files(path)
       t.wait_for_selector('dialog.sx-tm button:has-text("Save differences"):enabled')
       checks=download(btn("Save differences").click,Path(tmp)/"errors.csv")
       rows=list(csv.reader(io.StringIO(checks)))[1:]
       assert len(rows)>100 and max(abs(float(x)) for row in rows for x in row[-2:])<1e-6
       print("Analytical CSV round trip only",len(rows),"rows PASS")
       t.keyboard.press("Escape")
       assert pick.input_value()=="chips"
    assert not errors,errors
 if e('UI.R.v.N===4'):
   e("UI.set('Rdrp',392); UI.set('Cdrp',47e-9);UI.set('two',true); UI.set('fb','split');")
   ready()
   print('Split feedback with droop',e("""()=>{const R=UI.sheet('chips'),s=PCM.simplis.spec('buck',UI.R.v,UI.S.pt,{level:'model'});return [R.measured.map(p=>p.props.TEXT),s.e.Tdivider(PCM.jw(1e4)).abs(),s.e.Tm(PCM.jw(1e4)).abs()]}"""))
   assert e("UI.R.v.RLLg>0&&UI.R.v.two")
 assert not errors,errors
 print("No external requests or browser errors. Native solver not run.")
 b.close()
