"""Verify physical phase identity, ripple polarity, return probes and DCR editing.
Run from a built kit's Source directory. BROWSER may point to a Chromium executable.
"""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("BROWSER") or None,args=["--disable-gpu"])
    t=b.new_page(viewport={"width":1440,"height":900})
    t.set_default_timeout(30000)
    errors=[]
    t.on("pageerror",lambda ex:errors.append(ex.stack[:380]))
    t.on("request",lambda r:errors.append(r.url[:120]) if r.url.startswith("http") else None)
    t.context.set_offline(True)
    t.goto(Path("Converter_Studio.html").resolve().as_uri())
    e=t.evaluate
    L=t.locator
    wait=t.wait_for_function
    def ready():
        wait("UI.ready() && !UI.X.error && !!UI.X.wave")
    def view(v):
        e("v=>document.querySelector('.wb-stage [data-canvas-view='+v+']').click()",v)
    def start(kind,side):
        e("([k,side])=>UI.open(UI.fresh(k,null,{side}),'workbench')",[kind,side])
        ready()
        if not L(".osc7").count():
            L(".w7-open").first.click()
        view("sense")
    ready()
    # Observe every point passed to both plotting paths. The hooked method
    # still runs the original renderer. Calculate the reference AC offset
    # independently from the signed, full-cycle scope voltage.
    e("""()=>{
      const draw=UI.Plot.prototype.set;
      window.seen={};
      UI.Plot.prototype.set=function(s,...rest){
        const r=draw.call(this,s,...rest), w=UI.X?.wave;
        if(!w||!s?.panels)return r;
        const err=(a,b,scale=1)=>a.length!==b.length?1e9:Math.max(...a.map((x,i)=>Math.abs(x/scale-b[i])));
        const coils=lines=>lines.map((l,i)=>err(l.y,w.probes['iL'+(i+1)].y));
        const y=w.probes.vo.y;
        const mean=y.reduce((z,u,i)=>i?z+(u+y[i-1])*.5*(w.t[i]-w.t[i-1])/w.T:z,0);
        const ac=y.map(u=>u-mean);
        if(s.alt==='Phase currents (A)')seen.wave=coils(s.panels[0].lines);
        if(s.alt==='Ripple (mV)')seen.waveAC=err(s.panels[0].lines[0].y,ac,1000);
        if(s.alt==='Currents and output ripple over one period'){
          if(w.phases)seen.stage=coils(s.panels[0].lines.slice(1));
          seen.stageAC=err(s.panels[1].lines[0].y,ac);
        }
        return r;
      };
    }""")
    for kind in ["buck","buckboost"]:
        e("window.seen={}")
        if kind=="buck":
            assert e("UI.loadProject(JSON.parse(document.getElementById('studio-examples').textContent)[7],true)")
        else:
            e("UI.open(UI.fresh('buckboost'),'workbench')")
        ready()
        L(".lab-extra").select_option("wave")
        wait("seen.waveAC !== undefined")
        e("UI.go('stage')")
        wait("seen.stageAC !== undefined")
        out=e("seen")
        for key in ["stageAC","waveAC"]:
            assert out[key]<1e-10,out
        if kind=="buck":
            for key in ["stage","wave"]:
                assert len(out[key])==4 and max(out[key])<1e-10,out
        print("PASS",kind,"maximum trace errors in SI units",out)
    for kind in ["pushpull","bridge"]:
        start(kind,"switch")
        L(".w7-i").first.click()
        assert L('.wb-stage .w7.aim[data-amps="iRsh"]').count()==3
        # A horizontal SVG path can have zero CSS height. Click its physical midpoint.
        xy=L('.wb-stage .w7.aim[data-amps="iRsh"] .w7-hit').first.evaluate(
            "path=>{const q=path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM());return [q.x,q.y]}")
        t.mouse.click(*xy)
        assert e("UI.W.channels.includes('iRsh')")
        view("power")
        assert L('.wb-stage .w7.usable[data-amps="iRsh"]').count()==2
        print("PASS",kind,"common shunt selectable in sense and power diagrams")
    start("forward2","winding")
    L(".wb-stage [data-component=Rwi]").first.click()
    field=L('.wb-content input[aria-label="Inductor DCR for sensing"]').first
    assert field.input_value()=="5"
    field.fill("15")
    field.press("Enter")
    ready()
    assert e("UI.R.v.Rwi===.015 && UI.R.v.RL===.015 && Math.abs(UI.X.D-.4007056847)<1e-8")
    view("power")
    L(".wb-stage [data-component=RL]").first.click()
    assert field.input_value()=="15"
    e("UI.set('side','inductor')")
    ready()
    assert e("UI.R.v.RL===.015 && UI.R.op.c.RL===UI.R.v.RL+UI.R.v.Rsh")
    e("UI.set('side','winding')")
    ready()
    assert e("UI.R.v.Rwi===.015 && UI.R.v.RL===.015")
    print("PASS 15 mΩ winding shared by power and sense editors, preserved through a change to an inline shunt and back")
    assert not errors,errors
    b.close()
