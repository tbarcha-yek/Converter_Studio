
/* Output network. The screen and printed report share one computation.
   ISL73847x design workbook, Main!G14,G24,G30 and COUT Network Design!BC29,BC32,BC35.
   The worksheet magnitude sum is for comparison only. All decisions use phasors. */
(() => {
  "use strict";
  const P = self.PCM, UI = self.UI, h = UI.h, S = P.show, T = String.raw, tau = 2*Math.PI;
  const { positive: ok, valid, readOptions, limits } = StudioImpedance;
  const data = (v, kind, sweep, opts) => StudioImpedance.data(P, v, kind, sweep, opts);
  UI.readImpedance = readOptions;
  UI.impedanceData = data;
  const actual = () => UI.ready() ? UI.X : null;
  const settings = () => readOptions(UI.S.design.extra.impedance) || {};
  const Z = z=>z>=1e-5&&z<1e-3?P.plain(z*1000,4)+" mΩ":S(z,"Ω",4), Hz = f=>S(f,"Hz",4);
  const generate=()=>data(UI.R.v,UI.S.design.kind,actual(),settings());
  // Plot data are in ohms throughout. The worksheet-like overlay uses ideal series ESLs and reciprocal magnitudes.
  const targetLine=(D,a,b)=>({name:"Target",id:"zTarget",x:[a,b],y:[D.target,D.target],c:"verm",dash:"8 4",w:2});
  function plotSpec(D,mode="load",print=false) {
    const {x,curves:C,groups:G,trial,r,lo,hi,band,two,target,v}=D,feedback=mode==="loop",pre=mode==="first";
    const a=feedback?r.f[0]:x[0],b=feedback?r.f.at(-1):x.at(-1);
    if(!ok(a)||!ok(b)||a>=b)return null;
    const lines=[], marks=[], dots=[];
    const add=(id,name,y,c,w,dash)=>lines.push({id,name,x:feedback?r.f:x,y,c,w,dash});
    if(feedback){
      add("zopen","Loop open",r.open,"gray",1.7,"5 3");
      add("zclosed","Closed loop",r.closed,"blue",2.6);
      const pk=D.zmax;
      if(pk&&ok(pk.z))dots.push({id:"zclosed",x:[pk.f],y:[pk.z],c:"blue",r:3.8});
    } else {
      for(const [i,g] of G.entries())add("zg"+i,g.name+(two?g.side===1?" · V1":" · V2":""),g.y,g.col,1.6,g.trial?"5 2":"");
      if(D.o.sheet&&!two)add("zsheet","Worksheet magnitudes",C.legacy,"amber",1.8,"3 3");
      if(trial)add("zbase","Design as fitted",pre?C.pre:C.fitted,"green",2.2,"7 2");
      add("ztotal",trial?"Trial total":pre?"Total at V1":"Total at load",pre?C.up:C.total,"blue",2.7);
      if(!pre&&D.peak&&ok(D.peak.z))dots.push({id:"ztotal",x:[D.peak.f],y:[D.peak.z],c:"blue",r:3.8});
    }
    if(!pre&&target)lines.push(targetLine(D,a,b));
    if(!pre&&band&&lo<b&&hi>a)marks.push({type:"area",x0:lo,x1:hi,c:"blue"});
    const bar=(f,c,text)=>{if(f>=a&&f<=b)marks.push({type:"v",x:f,c,text,dy:16,an:f>Math.sqrt(a*b)?"end":"start"});};
    if(!pre) {bar(lo,"blue",D.o.lo?"Low":"fₜ");bar(hi,"blue",D.o.hi?"High":"fstep");}
    if(!feedback)bar(v.Fs,"gray","fsw");
    let mn=Infinity,mx=-Infinity;
    for (const l of lines)for(const y of l.y)if(ok(y)){mn=Math.min(mn,y);mx=Math.max(mx,y);}
    if(mx<mn)return null;
    const bottom=Math.max(1e-18,Math.min(mn*.56,mx/10)),top=Math.min(1e22,mx*1.8);
    const y={min:bottom,max:top,unit:"Ω",log:true,say:Z,fmt:t=>S(t,"Ω",2).replace(/\s/g,"")};
    return {alt:feedback?"Closed- and open-loop output impedances at the load":"Output capacitor group and combined impedance magnitudes",left:60,
      x:{min:a,max:b,log:true,unit:"Hz",label:"Frequency (Hz)"}, panels:[{h:print?180:276,y,lines,dots,marks}]};
  }
  UI.impedanceSpec=plotSpec;
  const nstr=x=>Number.isFinite(x)?String(+x.toPrecision(10)):"";
  UI.impedanceCSV=D=>{
    const {groups,curves,x,r,target,lo,hi,band}=D,rows=[];
    const head=["passive_Hz",...groups.map(g=>g.name.replaceAll(" ","_")+"_V"+g.side+"_ohm"),"design_load_ohm"];
    if(D.two)head.push("design_V1_ohm");
    if(D.trial){head.push("trial_load_ohm");if(D.two)head.push("trial_V1_ohm");}
    if(!D.two&&D.o.sheet)head.push("worksheet_magnitude_only_ohm");
    head.push("target_ohm","within_frequency_band","selected_passive_phase_deg","exact_Hz","exact_closed_ohm","exact_open_ohm");
    rows.push(head.join(","));
    for(let i=0;i<Math.max(x.length,r.f.length);i++){
      const a=[x[i],...groups.map(g=>g.y[i]),curves.fitted[i]];
      if(D.two)a.push(curves.pre[i]);
      if(D.trial){a.push(curves.total[i]);if(D.two)a.push(curves.up[i]);}
      if(!D.two&&D.o.sheet)a.push(curves.legacy[i]);
      a.push(x[i]?target:null,band&&x[i]?+(x[i]>=lo&&x[i]<=hi):null,curves.phase[i],r.f[i],r.closed[i],r.open[i]);
      rows.push(a.map(nstr).join(","));
    }
    return rows.join("\r\n")+"\r\n";
  };
  const btn=(label,fn,cls="")=>h("button.btn.slim"+cls,{type:"button",text:label,onclick:fn});
  const eq=t=>h("div.zMath",{html:UI.math(t,true)});
  const badges=list=>h("div.zStats",list.map(([label,value,tip])=>h("div",h("small",label),h("b",value),h("small",tip))));
  const summary=(D,mode)=>{
    const {v,X,lo,hi,tr,peak,target,band,trial,zmax}=D, loop=mode==="loop",first=mode==="first", p=loop?zmax:peak;
    const head=loop?"Regulated peak":trial?"Trial peak in band":"Design peak in band";
    const zsw=first?D.atFs.up:D.atFs.total;
    const status=badges([
      ["Target |Z|",target?Z(target):"—",S(D.available,"V",4)+" / "+S(D.di,"A")],
      ["Low edge",ok(lo)?Hz(lo):"—",D.o.lo?"Manual":D.bulk?"Bulk estimate":"Tᵥ crossover"],
      ["High edge",ok(hi)?Hz(hi):"—",D.o.hi?"Manual":ok(tr)?"0.35 / "+S(tr,"s"):"Enter rise time"],
      first?["At V1, fsw",Z(zsw),Hz(v.Fs)]:[head,p?Z(p.z):"—",p?"at "+Hz(p.f):loop?"No stable result":"Awaiting band"]]);
    const list=[];
    const msg=(t,style="")=>list.push(h("p.zCall"+style,t));
    if (!X?.stable)msg(X?"The voltage loop is unstable. Passive impedances cannot certify this design.":UI.Xold?"Calculating the loop for the selected operating point…":"No stable voltage-loop result. Only the passive network is available.",".warn");
    if ((X?.cross||[]).length>1&&!D.o.lo&&!D.bulk)msg("Multiple unity crossings. The lower marker uses the first falling crossing. Inspect all margins and the closed-loop response.",".warn");
    if(D.dcHigh)msg("The estimated DC shift of "+S(D.dc,"V")+" across the step exceeds the one-sided budget. Review load-line droop and any unsensed filter resistance.",".warn");
    if(D.two&&zmax&&target){
      const {below,over:high,ratio}=D.regulated;
      msg(feedback(D)+" The fitted closed-loop load impedance peaks at "+Z(zmax.z)+" at "+Hz(zmax.f)+(below?", below the low edge":"")+" ("+P.plain(ratio,3)+"× target). This check spans the available sweep below fsw/2. Verify the actual excursion in Load step.",high?".warn":"");
    }
    if(!first&&!loop&&D.groups.every(g=>!g.g[2])&&ok(hi)&&hi>v.Fs)msg("All plotted capacitor ESL values are zero. Add realistic series inductance where supported before relying on the high-frequency result.");
    if(first)msg("V1 sees the downstream capacitors through the filter inductor. The load budget applies at V2. Choose “At load” to compare it.");
    else if(!target)msg("There is no positive voltage budget for this step. Check the ripple and allowed excursion.",".warn");
    else if(loop){
      if(p)msg("The plotted peak covers the available sweep below fsw/2, including the incremental load. Look for resonances below crossover as well as in the shaded band. The capacitor screen uses a separate passive network.");
    } else if(!ok(hi))msg("Enter a finite load rise time or set the upper frequency. An instantaneous step has no finite upper marker.");
    else if(!ok(lo))msg("The lower edge needs a stable loop crossover or an explicit frequency.");
    else if(!band)msg("The edge bandwidth is at or below the lower marker. Review the load step directly or set the band required by the load.",".warn");
    else if(p){
      const {over,ratio}=D.passive;
      msg((trial?"Trial network":"Passive network")+" at the load peaks at "+(isFinite(ratio)?P.plain(ratio,4)+"× target":"an unresolved resonance")+" in the shaded band. "+(over?"The peak exceeds the limit. ":"The sampled curve stays at or below the line. ")+(trial?"The fitted design peaks at "+Z(D.fittedPeak.z)+". ":"")+"Confirm the transient with the load-step simulation.",over?".warn":"");
    }
    if(D.trial)msg("Trial groups affect only the passive comparison and CSV. The crossover, exact loop, hardware and SIMPLIS export still use the fitted design.",".trial");
    return [status,...list];
  };
  const branchTable=D=>{
    const top=["Group",...(D.two?["Node"]:[]),"Qty","Group C","Group ESR","Group ESL","Ideal SRF","|Z| at fsw"];
    const rows=D.groups.map(g=>{
      const [C,R,L]=g.g,f=L?Hz(1/(tau*Math.sqrt(C*L))):"—";
      return h("tr",h("td",h("span.zDot.z"+g.col),g.name),D.two?h("td","V"+g.side):null,
        [g.n,S(C,"F",4),Z(R),S(L,"H"),f,Z(D.atFs.list[g.i]??0)].map(x=>h("td",x)));
    });
    const n=top.length-1;
    const sum=(name,value)=>h("tr.zTotal",h("td",{colspan:n},name),h("td",Z(value)));
    return h("div.scroll",h("table",h("thead",h("tr",top.map(x=>h("th",x)))),h("tbody",rows,
      D.two?sum("V1 · design at fsw",D.atFs.pre):null,sum("Load · design at fsw",D.atFs.fitted),
      D.trial?sum("Load · trial at fsw",D.atFs.total):null)));
  };
  const feedback=D=>D.v.amp==="opto"?"Optocoupler feedback combines the TL431 and LED supply paths.":D.first?"The regulator senses V1. Lf winding resistance adds "+S(D.v.RLf*D.di,"V")+" of DC change across this step at V2.":D.v.fb==="split"?"Split feedback senses V2 at DC and emphasizes V1 at high frequency.":"The regulator senses V2, so the second stage affects loop phase directly.";
  const explain=D=>{
    const {v,method,two,tr,target}=D;
    const t=h("div.zTheory");
    t.append(h("h4","Where the line comes from"),
      eq(T`Z_{\rm target}=\frac{\Delta V_{\rm allowed}}{\Delta I}=\frac{${P.texVal(D.available,"V",4)}}{${P.texVal(D.di,"A",4)}}`+(target?"="+P.texVal(target,"Ω",4):"")),
      h("p",method==="pp"?"A symmetric "+P.plain(D.pct,4)+"% peak-to-peak window at "+S(v.Vo,"V",5)+" gives half that span for undershoot. The fitted output is the no-load reference. Load-line droop consumes part of the window.":method==="reserve"?"Reserve half the allowed peak-to-peak ripple for an edge starting at its trough. The remaining dip budget follows Studio’s capacitor sizing calculation.":"Use the entire one-sided dip allowance for this impedance screen. Select “Reserve ripple” to subtract half the allowed peak-to-peak ripple first."),
      h("p","For a single bank, feedback supplies much of the slow current change. Above crossover the capacitors supply more of it. The rapid end of the screen uses the approximate bandwidth of a first-order edge."),
      eq(T`f_{\rm step}\simeq\frac{0.35}{t_{10\text{–}90}}`+(ok(tr)?"="+P.texVal(.35/tr,"Hz",4):"")),
      h("p","The Renesas ISL73847x workbook uses Main G14 and G24 for the line, G30 for the bulk crossover estimate and COUT Network Design BC29, BC32 and BC35 for the three markers. Studio defaults to the first falling crossover of the stable voltage loop at the selected bias. The switching marker uses the per-phase clock."),
      ok(v.fTr)?eq(T`f_{T,\rm bulk}\simeq\frac{N V_{\rm ref}g_m R_{\rm COMP}}{2\pi C_{\rm bulk}V_o R_i}=`+P.texVal(v.fTr,"Hz",4)):nullNode(),
      h("h4","Why a parallel bank can have a peak"),
      eq(T`Z_k=\frac{R_k+sL_k+1/(sC_k)}{N_k},\qquad Z_{\rm bank}=\left(\sum_k\frac{1}{Z_k}\right)^{-1}`),
      h("p","Use each part’s effective capacitance at bias. ESR and ESL divide by total quantity. In the plotted Studio model, a resistor of 2π × 100 MHz × L shunts each ESL, matching the circuit model. The ideal series resonance in the table omits this shunt."),
      h("p","One group can be inductive while another is capacitive. Their admittances can cancel, producing an antiresonance. The worksheet uses the reciprocal sum of impedance magnitudes with ideal series ESL. Its optional overlay can miss this peak. The main curve always sums complex admittances."));
    if(two){
      const g=D.groups.filter(g=>g.side===1&&!g.trial), ca=g.reduce((s,b)=>s+b.g[0],0),cb=v.Cf, cs=ca*cb/(ca+cb);
      t.append(h("h4","A second stage creates two distinct ports"),
        h("p","V1 is the regulator side. V2 is the load. Z₁ contains the first bank and Z₂ the local filter capacitor and series RC damper. With the converter current held fixed and the external load removed, the passive driving-point impedances are"),
        eq(T`Z_f=R_{Lf}+sL_f,\quad Z_{\rm load}=Z_2\parallel(Z_f+Z_1)`),
        eq(T`Z_{\rm pre}=Z_1\parallel(Z_f+Z_2)`),
        h("p","The first bank and the filter capacitor exchange energy through Lf. The lossless resonance estimate for the fitted design neglects damping, load and ESL."),
        eq(T`C_s=\frac{C_{\rm pre}C_f}{C_{\rm pre}+C_f},\quad f_r=\frac{1}{2\pi\sqrt{L_f C_s}}=`+P.texVal(1/(tau*Math.sqrt(v.Lf*cs)),"Hz",4)),
        h("p",feedback(D)+" The load budget and edge speed still belong to V2. A resonance below the lower marker can violate the transient limit. Check the regulated output and the simulated step even when the passive curve stays below target."));
    }
    t.append(h("h4","What the regulated sweep includes"),
      h("p","The switched model injects a small current at the load. It includes the operating load, current loop and actual sense point. The closed curve also includes voltage feedback. The plotted range stops below half the switching frequency. The passive curves exclude both the converter and incremental load conductance. A high-frequency prediction also depends on real mounting inductance, package parasitics, traces and frequency-dependent capacitor data."));
    t.append(sources());
    return t;
  };
  function nullNode(){return document.createDocumentFragment();}
  const announce=D=>{
    if(D.kind==="flybuck")return "Only the regulated primary output is shown. The isolated secondary has its own capacitor.";
    return D.two?"V1 is before Lf. V2 is at the load. "+feedback(D):"Each quantity is the total across the rail. ESR and ESL are effective group values. A single entered capacitance represents one equivalent branch.";
  };
  const set=(fn)=>UI.change(d=>{
    const o=UI.readImpedance(d.extra.impedance)||{};
    fn(o);
    if(Object.keys(o).length)d.extra.impedance=o;
    else delete d.extra.impedance;
  },null,true);
  const field=(key,label,unit,get,auto=()=>null,idx=null)=>{
    const state=()=>idx===null?settings():settings().extra?.[idx]||{};
    const save=x=>set(o=>{const q=idx===null?o:o.extra?.[idx];if(q){if(x==null)delete q[key];else q[key]=x;}});
    const f=UI.number({label,unit,get:()=>state()[key]??get(),own:()=>idx===null&&state()[key]!=null,set:save,
      clear:idx===null?()=>save(null):null,auto:idx===null?auto:null,int:key==="n",
      check:x=>valid(key,x)?null:key==="n"?"Use a whole quantity between 0 and 1,000,000.":key==="pct"?"Enter a percentage above 0 and up to 200.":key==="tr"?"Enter a finite rise time of 35 ps to 3,500 s.":key==="lo"||key==="hi"?"Use a frequency between 0.1 mHz and 10 GHz.":"Check the value and units."});
    if(key==="pct"){
      // UI.number interprets an explicit percent as a fraction. This field displays percentage points.
      const input=f.querySelector("input"), trim=()=>{ input.value=input.value.replace(/%\s*$/,""); };
      input.addEventListener("change",trim,true);
      input.addEventListener("keydown",e=>{if(e.key==="Enter")trim();},true);
    }
    f.dataset.zkey=key;
    return f;
  };
  function options() {
    const v=()=>UI.R.v||{}, defaults=()=>limits(v(),actual(),{}), base=(k,t,u,fn)=>field(k,t,u,fn,fn);
    const reset=btn("Use design values",()=>set(o=>{for(const k of Object.keys(o))if(k!=="extra"&&k!=="sheet")delete o[k];}));
    const method=UI.seg("Transient budget",[["one","One-sided"],["pp","Peak-to-peak %"],["reserve","Reserve ripple"]],()=>settings().method||"one",v=>set(o=>o.method=v));
    const dv=base("dv","Allowed dip","V",()=>v().dV);
    const pct=base("pct","Peak-to-peak (%)","",()=>defaults().pct);
    const di=base("di","Load step","A",()=>v().dI);
    const tr=base("tr","Rise time, 10–90%","s",()=>defaults().tr);
    const manual=(k,t)=>base(k,t,"Hz",()=>limits(v(),actual(),{...settings(),[k]:undefined})[k]);
    const start=manual("lo","Lower frequency"),end=manual("hi","Upper frequency");
    const choose=UI.seg("Lower edge source",[[false,"Loop crossover"],[true,"Bulk estimate"]],()=>!!settings().bulk,x=>set(o=>{o.bulk=x;delete o.lo;}));
    const caption=h("p.dim");
    const display=(a,b)=>a.style.display=b?"":"none";
    UI.follow(()=>{
      const o=settings(), q=o.method==="pp";
      display(pct,q);display(dv,!q);display(choose,!v().two&&ok(v().fTr));
      caption.textContent=(o.tr?"Using an independent 10–90% edge. ":v().tI>0?"10–90% is 80% of the design’s linear ramp duration. ":"Enter the 10–90% edge or a manual upper frequency. ")+(o.hi?"The manual upper edge overrides rise time. ":"")+(o.lo?"The manual lower edge overrides crossover. ":"")+"These settings affect this screen only.";
    });
    return h("section.card.zInputs.noprint",h("div.zTitle",h("h3","Target and band"),reset),method,h("div.fields",dv,pct,di,tr),caption,
      h("details",h("summary","Adjust the frequency limits"),choose,h("div.fields",start,end),h("p.dim","Clear a field to restore the calculated edge.")));
  }
  function bankEditor(){
    const v=UI.R.v,d=UI.S.design, details=h("details.card.zInputs.noprint"), second=P.steps(d.kind,v).stage.find(q=>q.id==="second");
    details.open=!!UI.zKeepEditor;UI.zKeepEditor=false;
    details.ontoggle=()=>{if(details.isConnected)UI.zKeepEditor=details.open;};
    const bank=v.bank?v.bank==="own"?["nC","Cone","Rone"]:["nC"]:["C","Rc"];
    if(P.lists(d.kind))bank.push(v.bank?"Lone":"Lesl","ncer",...(v.ncer?["Ccer1","Rcer1","Lcer1"]:[]),"tI");
    details.append(h("summary","Edit fitted capacitors and filter"),h("p.dim","Changes here update the design and its analyses."));
    if(P.hasBank(d.kind))details.append(UI.bankSelect(v.bank||"",id=>{UI.zKeepEditor=true;UI.useBank(id);},"One equivalent capacitor"));
    details.append(h("div.fields",bank.map(k=>UI.field(k))));
    if(second){
      for(const p of second.picks||[])details.append(UI.pick(p));
      if(v.two)details.append(h("div.fields",["Lf","RLf","Cf","Rcf",...P.dampOf(d.kind==="clamp")].map(k=>UI.field(k))));
    }
    return details;
  }
  function trialEditor(){
    const trial=settings().extra||[],d=h("details.card.zInputs.noprint",{open:trial.length>0},h("summary","Try extra capacitor groups"),
      h("p.dim","Add up to three groups to the passive plot. Values are per capacitor. Zero quantity disconnects a group. Trial parts are saved with this analysis only."));
    const update=fn=>{set(o=>{o.extra=o.extra||[];fn(o.extra);if(!o.extra.length)delete o.extra;});UI.go("impedance",true);};
    trial.forEach((g,i)=>{
      const fieldFor=(k,t,u)=>field(k,t,u,()=>g[k],null,i);
      d.append(h("div.zTitle",h("h4","Trial "+(i+1)),btn("Remove",()=>update(a=>a.splice(i,1)))),
        UI.R.v.two?UI.seg("Location of trial "+(i+1),[["first","Before Lf"],["load","At load"]],()=>settings().extra?.[i]?.at,v=>set(o=>o.extra[i].at=v)):null,
        h("div.fields",fieldFor("n","Quantity",""),fieldFor("c","Capacitance","F"),fieldFor("r","ESR","Ω"),fieldFor("l","ESL","H")));
    });
    if(trial.length<3)d.append(btn("Add trial group",()=>update(a=>a.push({n:1,c:22e-6,r:3e-3,l:.5e-9,at:"load"}))));
    return d;
  }
  const sources=()=>{
    const line=(label,url)=>h("li",h("a",{href:url,rel:"noopener noreferrer",target:"_blank",text:label}));
    return h("div",h("h4","Sources and further reading"),h("ul",
      h("li","Renesas ISL73847x Design Tool, release v5p2 (03/14/2025). Main C27 and G14, G24, G30. COUT Network Design C28:C35 and columns AA, AB and BC."),
      line("Ridley Engineering · Two-stage filter placement and output impedance","https://ridleyengineering.com/design-center-ridley-engineering/49-circuit-designs/86-052-designing-a-two-stage-output-filter-for-low-output-impedance.html"),
      line("Analog Devices · Current-mode control with a second LC filter","https://www.analog.com/en/resources/analog-dialogue/articles/modeling-and-control-for-current-mode-buck-converter-with-a-secondary-lc-filter.html")));
  };
  // Read-only worksheet illustration. No edits, no loop calls and no coupling to UI.S.design.
  function workbook(){
    const body=h("div.zTheory"), section=h("details.card.zNotes.noprint",h("summary","Renesas example · how a resonance can be missed"),body);
    let plotted=false;
    section.addEventListener("toggle",()=>{
      if(!section.open||plotted)return;
      plotted=true;
      const v={C:24*220e-6,Rc:.006/24,Lesl:5e-9/24,nC:24,ncer:80,Ccer:80e-6,Rcer:.010/80,Lcer:.6e-9/80,Fs:5e5,Vo:.6*(1+3.32/4.99),dI:25,dV:.02,dR:0};
      const fT=2*.6*.004*4220/(tau*v.C*v.Vo*.002*8);
      const D=data(v,"buck",null,{lo:fT,tr:10e-9,method:"pp",pct:4,di:25,sheet:true,extra:[{n:80,c:.047e-6,r:.010,l:.6e-9,at:"load"}]});
      const series=f=>P.cx(1).div(D.groups.reduce((a,g)=>{const [c,r,l]=g.g,w=tau*f;return a.add(P.cx(r,w*l-1/(w*c)).inv());},P.cx(0))).abs();
      const at=D.peak.f, w=D.get(at).legacy, raw=series(at), spec=plotSpec(D), p=spec.panels[0];
      p.lines=p.lines.filter(l=>["ztotal","zsheet","zTarget"].includes(l.id));
      p.lines.find(l=>l.id==="ztotal").name="Studio with ESL shunts";
      p.lines.unshift({id:"zideal",x:D.x,y:D.x.map(series),c:"purple",dash:"6 3",name:"Complex series RLC"});
      p.marks[1].text="fₜ";
      p.y.max=1;
      const fig=h("div.zChart");
      body.append(h("p.zCall","Read-only workbook example. These values and curves are independent of your design."),
        h("p","The ISL73847x worksheet places three groups on one rail. The quantities below include both phases. Each row gives the value of one component."),
        h("div.scroll",h("table",h("thead",h("tr",["Group","Qty","C","ESR","ESL"].map(q=>h("th",q)))),h("tbody",D.groups.map((g,i)=>h("tr",[
          ["Bulk","Mid-frequency","High-frequency"][i],g.n,S(g.g[0]/g.n,"F"),Z(g.g[1]*g.n),S(g.g[2]*g.n,"H")].map(q=>h("td",q))))))),
        h("p","A 4% peak-to-peak window at "+S(v.Vo,"V",4)+" gives 2% for a 25 A load step. The 10 ns edge sets the upper marker. The bulk estimate uses 4 mS transconductance, a 4.22 kΩ compensator resistor and 2 mΩ current shunts."),
        eq(T`Z_{\rm target}=\frac{0.02\,(0.9992\,\mathrm{V})}{25\,\mathrm{A}}\approx0.7994\,\mathrm{m}\Omega`),
        badges([["Target",Z(D.target),"one-sided"],["Bulk estimate",Hz(fT),"Main G30"],["Edge",Hz(D.hi),"0.35 / 10 ns"],["Per phase",Hz(v.Fs),"switching"]]),fig,
        h("p","At "+Hz(at)+", evaluating the worksheet formula gives "+Z(w)+". Adding the same branch admittances as complex numbers gives "+Z(raw)+". Studio’s ESL shunts reduce the modeled peak to "+Z(D.peak.z)+"."),
        eq(T`\underbrace{\frac{1}{\sum_k|Y_k|}}_{\rm worksheet}\leq\underbrace{\frac{1}{\left|\sum_k Y_k\right|}}_{\rm complex}`),
        h("p","With identical branch models the triangle inequality gives the relation above. At antiresonance, inductive and capacitive branch currents partially cancel. Taking each magnitude first hides that cancellation. These are passive calculations at the model’s peak frequency. They do not measure hardware performance."));
      new UI.Plot(fig,{toggle:true}).set(spec);
    });
    return section;
  }
  function panel(m,print){
    const two=!!UI.R.v?.two;
    const view=h("div.zChart"), info=h("div",{"aria-live":"polite"}), table=h("div.zTable"), caption=h("p.dim"), math=h("div"), title=h("h3","Impedance magnitude"), optionsRow=h("div.zTitle.noprint");
    const notes=h("div"),section=h("section.card.zPanel",h("div.zTitle",title,optionsRow),info,view,notes,caption,table);
    const plot=new UI.Plot(view,{toggle:!print});
    let D=null, mode="load", last=null;
    const redraw=()=>{
      if(!D)return;
      const spec=plotSpec(D,mode,print);
      if(spec)plot.set(spec);else plot.none();
      const [stats,...messages]=summary(D,mode);
      UI.put(info,stats);
      UI.put(notes,...messages);
      caption.textContent=(mode==="loop"?(spec?"Exact response of the fitted design, "+Hz(spec.x.min)+" to "+Hz(spec.x.max)+". ":"No stable operating-point sweep is available. "):"Passive curves exclude the regulator and external load. ")+announce(D);
      UI.put(table,branchTable(D));
    };
    if(print){
      title.textContent="Output network and target impedance";
      m.append(section);
    }else{
      const select=h("div.seg",{role:"group","aria-label":"Impedance measurement"}), tabs=[["load","At load"],...(two?[["first","Before Lf"]]:[]),["loop","Regulated output"]];
      const sheet=h("input",{type:"checkbox",onchange:()=>set(o=>o.sheet=sheet.checked)});
      const sheetLab=h("label.zSheet.noprint",sheet,"Compare worksheet magnitude sum");
      const drawTabs=()=>{
        for(const btn of select.children)btn.setAttribute("aria-pressed",String(btn.dataset.measure===mode));
        sheetLab.hidden=two||mode==="loop";
      };
      for(const [key,text] of tabs)select.append(h("button",{type:"button","data-measure":key,text,onclick:()=>{mode=key;plot.off.clear();drawTabs();redraw();}}));
      drawTabs();
      const save=btn("Save CSV",()=>{if(D)UI.save("Output_impedance.csv",UI.impedanceCSV(D),"text/csv");});
      optionsRow.append(select,save);
      section.insertBefore(sheetLab,notes);
      UI.follow(()=>{sheet.checked=!!settings().sheet;});
      const box=h("div.zMain",section,h("details.card.zNotes",h("summary","Equations and interpretation"),math),workbook());
      const editors=h("div.zSide",options(),bankEditor(),trialEditor(),h("section.card.noprint",h("h3","Verify the design"),UI.point(),
          h("div.row",btn("Loop gain",()=>UI.go("voltage")),btn("Load step",()=>UI.go("step")),btn("Worst case",()=>UI.go("worst")))));
      m.append(h("div.zContainer",h("div.zWorkspace",box,editors)));
    }
    UI.follow(()=>{
      const key=JSON.stringify([UI.version,UI.ready(),UI.Xold,settings()]);
      if(key===last)return;last=key;
      try{
        D=generate();redraw();
        if(!print)UI.put(math,explain(D));
      }catch(e){D=null;plot.none();UI.put(info,h("p.zCall.warn","Cannot evaluate this output network. "+e.message));UI.clear(notes);UI.clear(table);UI.clear(math);UI.clear(caption);}
    });
    return section;
  }
  UI.impedanceReport=m=>panel(m,true);
  UI.impedancePage=m=>{
    UI.head(m,"Output impedance","Select a curve name to hide it. Move across the plot to read values.");
    return panel(m,false);
  };
  UI.pages.push({id:"impedance",title:"Output impedance",build:UI.impedancePage});
})();

