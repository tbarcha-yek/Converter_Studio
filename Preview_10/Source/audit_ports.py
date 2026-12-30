"""Test actual schematic interactions, project persistence, circuit readback and downloads.
Run from Source. Supply a directory argument to retain the paired example files.
"""
import json, os, csv, re, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
with sync_playwright() as p, TemporaryDirectory() as tmp:
 out=Path(sys.argv[1]) if len(sys.argv)>1 else Path(tmp)/"demo"
 out.mkdir(parents=True,exist_ok=True)
 b=p.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 t.context.set_offline(True)
 t.set_default_timeout(45000)
 errors=[]
 t.on("pageerror",lambda ex:errors.append(ex.stack[:420]))
 t.on("console",lambda m:errors.append(m.text[:190]) if m.type=="error" else None)
 t.on("request",lambda r:errors.append(r.url[:120]) if r.url.startswith('http') else None)
 t.goto(Path("Converter_Studio.html").resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function;L=t.locator
 def ready():wait("UI.ready()&&!UI.X.error")
 def btn(label):return t.get_by_role("button",name=label,exact=True)
 def field(label):return L('[aria-label="'+label+'"]')
 def state():return e("UI.injectionState()")
 def readout():return e("[UI.projectRevision(),UI.X.D,UI.X.fx,UI.X.pm,UI.X.gm,UI.X.stable]")
 def upload(d):
    assert e("x=>UI.loadProject(x,true)",d)
    ready()
 def load(n):
    upload(json.loads(next(Path("examples").glob(n+"*.cstudio")).read_text()))
 def marker(key):return L(".wb-stage [data-injection="+key+"]").first
 def model(level):field("Circuit for SIMPLIS").select_option(level)
 def sim():L(".lab-tool[aria-label=SIMPLIS]").click()
 def pull(click,path=None):
    with t.expect_download() as f:click()
    if path:f.value.save_as(path)
    return f.value.path().read_bytes()
 def linked(k):
    wait("k=>UI.injectionState().matched&&UI.injectionState().key===k",arg=k)
    assert L('.lab-measure').input_value()==k
    assert marker(k).get_attribute('aria-pressed')=='true'
    wait("k=>(k==='Tm'?UI.W.tm:UI.W.divMeasure)?.x===UI.X",arg=k)
    assert L(".wb-stage .piMatched").count()==1
    assert e("UI.snapshotProject().view.sim.plane")==('command' if k=="Tm" else "divider")
 def guards():
    # Mutate copies of the compiled metadata, the numeric source and the probe sign.
    return e(r"""()=>{
     const R=UI.sheet(), K=R.K,p=K.plan,read=PCM.sxsch.read(R.text);
     function fails(cb){try{cb()}catch{return true}return false}
     const wrong=K.text.replace(/^(V_INJ\s+)(\d+)(\s+)(\d+)/m,(m,x,a,s,b)=>x+b+s+a);
     const r=[fails(()=>Studio.checkInjection(p,{...K,loop:K.loop.slice().reverse()})),
       fails(()=>Studio.checkInjection(p,{...K,text:wrong})),
       fails(()=>Studio.checkInjection(p,{...K,text:K.text+'\nV_INJ 10 11 AC 1 0'})),
       fails(()=>Studio.checkInjection(p,{...K,text:K.text.replace(/^\.AC /mi,'* removed ')}))];
     const probe=read.probes.find(q=>q.ref==='PROBE_LOOP');
     probe.props.PHASE_VERTICAL=p.signed?'0':'1';
     r.push(fails(()=>Studio.checkInjection(p,K,read)));
     return r;
    }""")
 ready()
 print('Offline Chromium',b.version)
 # Check an inaccessible IC break, including Cancel. Confirmed switch changes
 # controller representation only. A return to B is also an explicit switch.
 load("08"); orig=readout()
 assert state()['model']=='chips'
 marker("Tm").click();btn('Cancel').click();assert readout()==orig and state()['model']=='chips' and state()['view']=='Tv'
 marker("Tdivider").focus();t.keyboard.press("Enter");linked("Tdivider")
 marker("Tm").click();btn("Use Studio reference").click();linked("Tm")
 assert state()['model']=='reference' and state()['signed']
 sim();assert all(guards())
 assert e("UI.sheet().K.loop")==['VC','VCA']
 field("Injection point").select_option("divider")
 btn("Use Studio model").click()
 assert state()['model']=='model' and state()['key']=='Tdivider'
 model("chips");assert state()['matched']
 model("startup");assert not state()['active'] and not L('.port-match').is_visible()
 assert e("!UI.sheet().K.loop&&UI.sheet().measured.length===0")
 e("UI.go('workbench')");L(".port-chip").click()
 assert L('.piHere').count()==0
 marker("Tdivider").click();btn("Use Renesas AC").click();linked("Tdivider")
 assert readout()==orig
 print('PASS Locked command and explicit circuit change, keyboard, no source in startup, five corrupt-pair guards')
 # This two-stage circuit has an accessible split tap. Select both locations
 # from the real UI, reopen the project, and compare both .sxsch downloads.
 load('06');orig=readout();L(".port-chip").click()
 assert state()['tap']=='FBM'
 first_csv=None
 for key,code,ratio in [('Tm','06A_Command','−VCA/VC'),('Tdivider','06B_Divider','−FBM/FBT')]:
    marker(key).click();linked(key)
    L('.lab-phase').select_option('signed')
    assert state()['ratio']==ratio and readout()==orig
    assert L('.piSignal:visible').count()==1
    project=e("UI.snapshotProject()")
    project_file=out/(code+".cstudio")
    project_file.write_text(json.dumps(project,ensure_ascii=False,indent=2)+'\n')
    upload(json.loads(project_file.read_text()))
    linked(key);assert readout()==orig
    sim()
    assert field('Injection point').input_value()==state()['plane']
    assert all(guards())
    sheet=pull(btn('Save .sxsch').click,out/(code+'.sxsch'))
    btn("Netlist for SIMPLIS").click()
    net=pull(L('dialog').get_by_role('button',name='Save',exact=True).click,out/(code+'.net')).decode()
    t.keyboard.press('Escape')
    assert ratio.replace('−','-') in net
    pair=e("UI.sheet().K.loop")
    assert pair==(['VC','VCA'] if key=='Tm' else ['FBT','FBM'])
    assert len(re.findall('^V_INJ ',net,re.M))==1
    L(".port-match").click();t.wait_for_selector("dialog.sx-tm")
    assert "Export "+ratio in L(".sx-context").inner_text()
    assert pull(btn("Save comparison .sxsch").click)==sheet
    label="Tm" if key=="Tm" else "Divider"
    path=out/(code+'_Analytical.csv')
    pull(btn("Save "+label+" CSV").click,path)
    if first_csv:
       field("SIMPLIS loop data").set_input_files(first_csv)
       t.get_by_text("Different injection point.",exact=False).first.wait_for()
       assert btn('Save differences').is_disabled()
       print("PASS Refused a command prediction in the divider comparison")
       field("SIMPLIS loop data").set_input_files(dict(name="instrument.csv",mimeType="text/csv",buffer=b"Hz,dB(-V(VCA)/V(VC)),deg\n10,20,30\n20,40,50\n"))
       t.get_by_text("The trace header says VCA/VC.",exact=False).first.wait_for()
       assert btn("Save differences").is_disabled()
       print("PASS Refused a differently labeled instrument header")
    first_csv=path
    field("SIMPLIS loop data").set_input_files(path)
    t.wait_for_selector('dialog button:has-text("Save differences"):enabled')
    diff=list(csv.reader(pull(btn("Save differences").click).decode().splitlines()))
    assert max(abs(float(q)) for line in diff[1:] for q in line[-2:])<1e-6
    print("PASS",code,len(sheet),"bytes",L(".sx-tm-read").inner_text().replace("\n"," "))
    t.keyboard.press('Escape')
    field('Loop phase').select_option('raw')
    assert not state()['signed']
    L('.port-match').click()
    assert field("Imported phase convention").input_value()=='raw'
    assert 'Export '+ratio[1:] in L('.sx-context').inner_text()
    t.keyboard.press('Escape')
    btn("Show on schematic").click()
    linked(key)
    assert L('.lab-phase').input_value()=='raw'
 assert readout()==orig
 print("PASS Both signed and raw, physical readback, main and comparison file identity, unchanged design, save/reload")
 # Change direction, choosing in the export UI and inspecting the live circuit.
 sim()
 for name,key in [('command','Tm'),('divider','Tdivider')]:
    field('Injection point').select_option(name)
    btn("Show on schematic").click();linked(key)
    assert 'Studio + SIMPLIS' in L(".piStatus").text_content()
    sim()
 print('PASS Export selector drives both graph and schematic')
 load('02')
 e("UI.set('Rdrp',392);UI.set('Cdrp',47e-9);UI.set('two',true);UI.set('fb','split')")
 ready();sim()
 for level in ["chips","model","built","caps"]:
    model(level)
    field('Injection point').select_option("divider")
    assert e("UI.sheet().K.loop")==['FBT','FBM']
    checks=guards()
    assert all(checks),(level,checks)
    if level!='chips':
       field('Injection point').select_option("command")
       assert e("UI.sheet().K.loop")==['VC','VCA']
 print("PASS Split feedback and droop for generic, as-built, FET capacitance and accessible Renesas terminals")
 assert not errors,errors
 print('PASS Offline. Simulation accuracy requires an external SIMPLIS run.')
 b.close()
