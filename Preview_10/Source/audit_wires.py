"""End-to-end offline wire probes, scope synchronization, saved projects and export identity.
From Source run BROWSER=/path/to/chromium python audit_wires.py
Optional argument writes a measured example and its raw Studio CSV.
"""
from pathlib import Path
import os,sys,csv,io,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 t.set_default_timeout(12000)
 errors=[]
 t.on("pageerror",lambda ex:errors.append(ex.stack[:420]))
 t.on("console",lambda m:errors.append(m.text[:190]) if m.type=="error" else None)
 t.on("request",lambda r:errors.append(r.url[:120]) if r.url.startswith('http') else None)
 t.context.set_offline(True)
 t.goto(Path("Converter_Studio.html").resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function;L=t.locator
 def ready():wait("UI.ready()&&!UI.X.error&&!!document.querySelector('.wb-stage .w7.usable')")
 def load(n):
    project=json.loads(next(Path('examples').glob(n+'*.cstudio')).read_text())
    assert e("d=>UI.loadProject(d,true)",project)
    ready()
 def view(v):e("v=>document.querySelector('.wb-stage [data-canvas-view='+v+']').click()",v)
 def channel():return e("UI.W.channels||[]")
 def click(k):L(k).first.click()
 def label(k):return L(k).first.text_content()
 def point(k,a='wire'):
    pos=e(r"""([k,a])=>{
     for (const g of document.querySelectorAll('.wb-stage .w7.usable')) {
       if(g.dataset[a]!==k)continue;
       const l=g.querySelector('.w7-hit');
       for(const f of [.5,.32,.68,.15,.85]){
        const p=l.getPointAtLength(l.getTotalLength()*f).matrixTransform(l.getScreenCTM());
        if(document.elementFromPoint(p.x,p.y)?.closest('.w7')?.dataset[a]===k)return [p.x,p.y];
       }
     }
    }""",[k,a])
    assert pos,(k,a)
    return pos
 def tap(k,shift=False,a='wire'):
    if shift:t.keyboard.down('Shift')
    t.mouse.click(*point(k,a))
    if shift:t.keyboard.up('Shift')
 def drag(k,j):
    t.mouse.move(*point(k));t.mouse.down()
    t.mouse.move(*point(j),steps=8);t.mouse.up()
 def pull(name):
    with t.expect_download() as f:click(name)
    return f.value.path().read_bytes()
 ready()
 refs=e("PCM.EXAMPLES.map(q=>q.id)")
 issues=[];counts=[0,0,0];types=set()
 for ref in refs+['kind:'+k for k in e("Object.keys(PCM.KIND)")]+["file:0"+str(n) for n in range(1,9)]:
    if ref.startswith("kind:"):e("k=>UI.open(UI.fresh(k),'workbench')",ref[5:])
    elif ref.startswith("file:"):load(ref[5:])
    else:e("id=>UI.open(UI.example(PCM.EXAMPLES.find(q=>q.id===id)),'workbench')",ref)
    ready()
    types.add(e("UI.S.design.kind"))
    if not L('.osc7').count():click('.w7-open')
    for v in ['all','power','sense','feedback','injections']:
      view(v)
      count,unknown,err=e("""()=>{
       const wire=[...document.querySelectorAll('.wb-stage .w7')],w=UI.X.wave;
       const ids=wire.flatMap(g=>[g.dataset.wire,g.dataset.amps]).filter(Boolean);
       const unknown=[...new Set(ids.filter(k=>!w.probes[k]))];
       const errors=wire.filter(g=>g.classList.contains('usable')!==!!(w.probes[g.dataset.wire]||w.probes[g.dataset.amps])||g.dataset.wire&&w.probes[g.dataset.wire]?.unit==='A'||g.dataset.amps&&w.probes[g.dataset.amps]?.unit==='V');
       return [[1,wire.length,ids.length],unknown,errors.length];
      }""")
      if unknown or err:issues.append([ref,v,unknown,err])
      counts=[a+b for a,b in zip(counts,count)]
    if errors:break
 print(len(refs),'recipes',len(types),'topologies. Drawings, segments and signal references',counts)
 print("Missing or incorrectly typed signals",issues,"errors",errors)
 assert not issues and not errors and len(refs)==20

 assert len(types)==12
 # The workspace remembers the last auxiliary pane across projects. Start the click test with it closed.
 L('.lab-extra').select_option('step')
 load("08");view("power")
 # Bind a physical loop port. Waveform probes may not change the sheet or revision.
 L('.lab-measure').select_option("Tdivider")
 wait("UI.injectionState().matched && UI.injectionState().key==='Tdivider'")
 click('.lab-tool[aria-label=SIMPLIS]')
 e("window._deck=UI.sheet().text;window._rev=UI.projectRevision();true")
 e("UI.go('workbench')"); ready(); view('power')
 assert not L(".osc7").count()
 tap("sw1")
 wait("!!document.querySelector('.osc7-trace')")
 assert channel()==['sw1'],channel()
 tap('iL1',True,'amps')
 assert channel()==['sw1','iL1'],channel()
 drag('vdcr1','vsh1')
 assert channel()[-1]=='vdcr1/vsh1',channel()
 print("Drag DCR",label('.osc7-stat'))
 click('.w7-d');tap('vsh1');tap('vo')
 assert channel()[-1]=='vsh1/vo',channel()
 print("Tap shunt",label('.osc7-stat'))
 click(".w7-i");tap("io",False,"amps")
 click(".w7-v");tap("vo")
 assert channel()==['sw1','iL1','vdcr1/vsh1','vsh1/vo','io','vo'],channel()
 tap('vin')
 assert len(channel())==6 and 'vin' not in channel()
 click('[data-id="vdcr1/vsh1"] .osc7-focus')
 assert '15' in label('.osc7-stat') and 'mV' in label('.osc7-stat')
 raw=pull('.osc7-csv')
 rows=list(csv.reader(io.StringIO(raw.decode())))
 assert len(rows)==e("UI.X.wave.t.length")+1
 data=[list(map(float,row)) for row in rows[1:]]
 assert len(rows[0])==7 and rows[0][0]=='time_s' and any(a[0]==b[0] for a,b in zip(data,data[1:]))
 def avg(j):return sum((a[j]+b[j])*(b[0]-a[0])/2 for a,b in zip(data,data[1:]))/(data[-1][0]-data[0][0])
 for j,v in [(2,15),(3,.015),(4,.030),(5,60)]:
    assert abs(avg(j)-v)<max(1e-6,v*1e-5),(j,avg(j))
 for row in data:
    assert abs(row[3]-row[2]*.001)<1e-12 and abs(row[4]-row[2]*.002)<1e-12
 print("PASS pointer wire selection, six-channel cap, mean L1/DCR1/Rs1/load from CSV",*[round(avg(i),9) for i in range(2,6)])
 click(".osc7-solo")
 assert L('.osc7-plot [data-probe]').count()==1 and L('.osc7-plot [data-probe="vdcr1/vsh1"]').count()==1
 assert pull('.osc7-csv')==raw
 click(".osc7-solo")
 assert L('.osc7-plot [data-probe]').count()==6
 click(".osc7-ac")
 assert label(".osc7-ac")=="AC" and "0" in label('.osc7-stat')
 click('.osc7-region');click('.osc7-zoom')
 assert raw==pull(".osc7-csv")
 click('.osc7-reset');click('.osc7-region');click(".osc7-ac")
 click('.osc7-mark[data-cursor=b]')
 assert label('.w7-time').startswith("B")
 L('.osc7-plot svg').press("Home")
 assert label('.w7-state').startswith("Q1,") and L('.cxPart.w7-on').count()>=1,label('.w7-state')
 click('.w7-next')
 assert label('.w7-time').startswith("A") and label('.w7-state').startswith("Q2,"),label('.w7-state')
 click('.w7-back')
 assert label('.w7-state').startswith("Q1,")
 L('.w7-clock').press('End')
 assert label('.w7-state').startswith("Q2,")
 L('.osc7-plot svg').click(position={"x":60,"y":35},modifiers=["Shift"])
 assert label('.w7-time').startswith("B") and label('.w7-state').startswith("Q1,")
 saved=json.loads(pull("#lab-save"))
 assert saved["view"]["tab"]=="scope" and saved["view"]["channels"]==channel()
 click(".lab-tool[aria-label=SIMPLIS]")
 assert e("UI.sheet().text===window._deck&&window._rev===UI.projectRevision()&&UI.injectionState().key==='Tdivider'")
 print("PASS Solo, AC/DC, A–B region, zoom, raw CSV invariance, cursor synchronization in both directions, switching states and unchanged divider sheet")
 if len(sys.argv)>1:
    folder=Path(sys.argv[1]);folder.mkdir(parents=True,exist_ok=True)
    (folder/'08_Probe_DCR.cstudio').write_text(json.dumps(saved,ensure_ascii=False,indent=2))
    (folder/'08_Studio_Scope.csv').write_bytes(raw)
 load("01")
 assert e('x=>UI.loadProject(x,true)',saved)
 ready();wait("document.querySelectorAll('.osc7-trace').length===6")
 assert e('UI.snapshotProject()')==saved
 assert pull('.osc7-csv')==raw
 view("power")
 L('.cxPhases').select_option("3")
 wait("!!document.querySelector('.wb-stage [data-wire=sw3]')")
 click('[data-id="vo"] .osc7-remove');tap('sw3')
 assert channel()[-1]=='sw3'
 view("all")
 assert not e("!!document.querySelector('.wb-stage .w7[data-amps=iL3]')")
 print("PASS six traces and circuit settings restored from file, raw data regenerated, phase 3 selection and collapsed overview")
 click('.w7-close')
 assert L('.osc7').count()==0 and e("UI.injectionState().key==='Tdivider'")
 load('04');view('power');click('.w7-open')
 before=channel()
 drag('vin','vo')
 assert channel()==before
 assert e("""()=>{try {Studio.difference(UI.X.wave.probes,'vin','vo')}catch(x){return x.message.includes('isolation barrier')}}""")
 click('.w7-d');tap('vin');tap('vin')
 assert channel()==before and L(".w7.positive").count()
 t.keyboard.press("Escape")
 assert L(".w7.positive").count()==0
 view("sense")
 click(".w7-v")
 tap("vrb");tap("cs")
 assert channel()[-2:]==["vrb","cs"]
 assert e("""()=>{try {Studio.difference(UI.X.wave.probes,'cs','vc')}catch(x){return true}}""")
 print("PASS isolation, identical terminals, control signal guard, cancel, current transformer burden and sense path")
 load("06");view("power");click(".w7-open")
 drag("v1","vo");assert channel()[-1]=="v1/vo"
 el=L(".w7.aim[tabindex='0']").first;el.focus();el.press("ArrowRight")
 assert e("document.activeElement.classList.contains('aim')")
 want=e("document.activeElement.dataset.wire");t.keyboard.press("Enter")
 assert channel()[-1]==want
 assert e("""()=>{const s={unit:'V',name:'A',domain:'x',y:[.1,.2]},q=Studio.scopeRecords({a:s,b:s},['a','b','b/a','missing','constructor']);
    return q.channels.join(',')==='a'}""")
 print("PASS second-stage differential, keyboard probe selection and alias/unknown ID filters")
 for width,height in [(1920,1080),(1366,768),(1280,720),(800,900),(390,830),(320,680)]:
    t.set_viewport_size({'width':width,'height':height});t.wait_for_timeout(210)
    fail=e("""()=>Array.from(document.querySelectorAll('.w7-bar,.osc7,.osc7-plot,.osc7-read,.osc7-stats')).filter(x=>x.clientWidth<=0||x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1).map(x=>[x.className,x.clientWidth,x.scrollWidth,x.clientHeight,x.scrollHeight])""")
    assert not fail,(width,fail)
 assert not errors,errors
 print("PASS 6 viewport widths, 320–1920 px. Offline, no JS errors or web requests.")
 b.close()
