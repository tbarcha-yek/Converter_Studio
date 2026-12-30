"""Check serialized electrical equivalents with the live project reader."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get("BROWSER"),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1440,'height':900})
 t.context.set_offline(True);t.set_default_timeout(55000)
 err=[];t.on("pageerror",lambda ex:err.append(str(ex)))
 t.goto(Path("Converter_Studio.html").resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function
 files=sorted(Path('examples').glob('*.cstudio'))+[Path('../Examples/Injection_Lab/08B_Buck_Droop.cstudio')]
 for f in files:
  data=json.loads(f.read_bytes())
  check=e("""d=>{
   if(!UI.loadProject(d,true))throw Error('load failed');
   const {kind}=UI.S.design,v=UI.R.v,limits=UI.spreads(),keys=Object.keys(limits);
   const points=[{Vg:v.Vg1,Io:v.Io},{Vg:v.Vg2,Io:Math.max(v.Iom,.01*v.Io)}],stride=2**keys.length;
   let tested=0,error=0;
   for(let k=0;k<2;k++)for(const mask of [0,stride-1,Math.floor(stride/3)]){
     const [row]=PCM.TASKS.endpoints({kind,v,limits,at:points,offset:k*stride+mask,length:1,metrics:false});
     if(row.radius==null)throw Error(row.issue);
     let u=PCM.unit(UI.S.design,UI.R,limits,Object.fromEntries(keys.map((s,j)=>[s,mask&(1<<j)?1:-1])));
     delete u.fixed;delete u.bank;delete u.lib;
     const a=Studio.capture(u,UI.S.design,points[k],PCM.values(u).v,UI.snapshotProject().view);
     const restored=Studio.decode(JSON.parse(JSON.stringify(a)),q=>UI.readDesign(q));
     if(!restored.current)throw Error(restored.fail);
     const b=PCM.build(kind,PCM.values(restored.current).v,points[k]);
     const delta=Math.abs(b.c.exact(b.comp,b.opt).radius()-row.radius);
     error=Math.max(error,delta);tested++;
   }
   return [tested,error];
  }""",data)
  print(f.stem, check[0],'reopened, worst multiplier magnitude error',check[1]);assert check[0]==6 and check[1]<1e-7
 assert not err,err
 print("PASS eight examples and the droop project at six line, load and tolerance combinations each.")
 b.close()
