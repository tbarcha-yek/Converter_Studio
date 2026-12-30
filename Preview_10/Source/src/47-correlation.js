// Compare a measured periodic operating point against the model underlying the current Bode overlay.
(()=>{
"use strict";
const U=self.UI, P=self.PCM, C=StudioPop, h=U.h;
const notes=new Map();
const action=(label,f)=>h("button.btn",{type:"button",text:label,onclick:f});
const fmt=x=>typeof x==="number"?String(+x.toPrecision(6)):x;
const choose=(choices,title)=>h("select",{"aria-label":title},choices.map(t=>new Option(t||"Unknown",t)));
const file=(label,title,change)=>h("label.sx-file.btn",label,h("input",{type:"file",accept:".csv,.txt,.tsv","aria-label":title,
  onclick:e=>{e.target.value=""},onchange:e=>{if(e.target.files[0])change(e.target.files[0])}}));
function sensitivity(v2,solve){
  const body=h("div.pop-trials"),run=action("Calculate four cases",async()=>{
    run.disabled=true;run.textContent="Calculating…";
    const rows=[];
    for(const [label,change] of [["Studio",{}],["Gain only",{Ri:v2.Ri}],["Ramp only",{Se:v2.Se}],["Both",v2]]){
      await new Promise(done=>setTimeout(done,10));
      if(!body.isConnected)return;
      try{
        const {trace,s:trial}=solve(change),first=trace.tmi.first;
        rows.push([label+(trace.stable?"":" · unstable"),fmt(trial.v.Ri*1000),fmt(trial.v.Se/1000),
          first?fmt(first.f/1000):"—",first?first.pm.toFixed(2):"—",trace.gm?trace.gm.db.toFixed(3):"—"]);
      }catch(err){rows.push([label,"—","—","—","—",err.message]);}
    }
    const cells=(items,tag)=>h("tr",items.map(x=>h(tag,String(x))));
    U.put(body,h("table",h("thead",cells(["Assumption","mV/A","mV/µs","fc · kHz","PM · °","GM · dB"],"th")),h("tbody",rows.map(r=>cells(r,"td")))));
    run.hidden=true;
  });
  return h("details.pop-guide",h("summary","Isolate V2 current gain and ramp effects"),h("p",
    "These four analytical predictions use the same divider, fitted parts and sweep. Compare the first falling crossover, its phase margin and the smallest resolved Bode gain margin. This check leaves the export and overlay unchanged."),run,body);
}
U.correlation=({s,plan,pref,fname,v2,solve,adjustment,selectEstimate})=>{
  const vendor=plan.model==="chips",alt=s.Nph>1;
  const ped=vendor?P.LIBRARY.controller[s.v.ic].model.ped:0;
  const targets=x=>C.targets(x,P.period(x.conv,x.e,x.opt.cpl,x.v),ped);
  let fields=targets(s),estimate=!!adjustment,serial=0;
  const meta={
    revision:"r"+U.projectRevision(),circuit:plan.model,
    injection:[plan.prefix,plan.ret,plan.drive,plan.signed?"signed":"raw"].join("_"),
    settings:[pref.sweep,plan.model==="reference"?"discrete":pref.cap,vendor?"pins":pref.sense,
      plan.model==="reference"?"equiv":pref.reset].join("_")
  };
  const key=JSON.stringify(meta);
  let values={...notes.get(key)?.values},source=notes.get(key)?.source||"";
  const summary=h("span.pop-summary",{role:"status"}),flag=h("span.pop-flag"),info=h("span.pop-info"),
    feedback=h("div.pop-message",{role:"status"}),rows=h("div.pop-lists"),balance=h("div.pop-share");
  const tolerance=choose(C.tolerances,"Allowed relative difference in percent");
  tolerance.value=notes.get(key)?.tolerance||"2";
  const count=h("input",{type:"number",step:"1",min:1,max:10000,value:"1","aria-label":"Complete periods in time capture"});
  const reset=action("Clear",()=>{serial++;values={};source="";say("");fill()});
  const save=(blank)=>{
    try{
      const csv=C.sheet(meta,fields,blank?{}:values,+tolerance.value,estimate?"V2":"nominal");
      U.save(fname+(blank?"_POP_template":"_POP_check")+".csv",csv,"text/csv");
    }catch(err){say(err.message,true)}
  };
  const saveCheck=action("Save POP check",()=>save(false));
  const controls=new Map();
  function say(text,error=false){feedback.textContent=text;feedback.classList.toggle("error",error)}
  function paint(){
    let near=0,far=0,invalid=0;
    for(const f of fields){
      const {row,ref,input,delta}=controls.get(f.id);
      const result=C.check(f,values[f.id]||"",+tolerance.value);
      ref.textContent=fmt(f.target);
      row.dataset.result=result.status;
      delta.textContent=result.text;
      delta.title={near:"Within the selected tolerance",far:"Check the circuit and the measurement",unknown:"No measurement",invalid:"Check the value or unit"}[result.status];
      input.setAttribute("aria-invalid",String(result.status==="invalid"));
      near+=+(result.status==="near");far+=+(result.status==="far");invalid+=+(result.status==="invalid");
    }
    const unknown=fields.length-near-far-invalid;
    const warning=invalid>0||far>0;
    summary.dataset.state=warning?"alert":unknown?"waiting":"near";
    const parts=[];
    if(invalid)parts.push(invalid+" invalid");
    if(values.pop==="Failed")parts.push("POP failed · AC unreliable");
    if(far)parts.push(far===1?"1 differs":far+" differ");
    if(near)parts.push(near+" within limits");
    if(unknown)parts.push(unknown+" unchecked");
    summary.textContent=unknown===fields.length?"Unchecked · enter or import POP":parts.join(" · ");
    flag.textContent=(estimate?"Studio with V2 estimate":"Studio")+" · ±"+tolerance.value+"%";
    info.textContent=source;
    saveCheck.disabled=!!invalid||unknown===fields.length;
    reset.disabled=!source&&!Object.values(values).some(Boolean);
    const il=fields.filter(f=>/^i\d+$/.test(f.id));
    const have=il.every(f=>["near","far"].includes(controls.get(f.id).row.dataset.result));
    balance.textContent="";
    if(s.kind==="buck"&&il.length>1&&have){
      const samples=il.map(f=>+values[f.id]),mean=samples.reduce((a,b)=>a+b,0)/samples.length;
      const spread=Math.max(...samples)-Math.min(...samples);
      balance.textContent="Measured phase spread · max − min = "+fmt(spread)+" A"+(mean>0?" ("+fmt(100*spread/mean)+"% of the mean)":"");
    }
    if(reset.disabled)notes.delete(key);
    else{
      notes.set(key,{values:{...values},tolerance:tolerance.value,source,estimate});
      if(notes.size>20)notes.delete(notes.keys().next().value);
    }
  }
  function fill(){
    for(const [id,q] of controls)q.input.value=values[id]||"";
    paint();
  }
  const layout=group=>{
    const header=h("div.pop-row.pop-head",h("strong",group),h("span","Studio"),h("span","Observed"),h("span","Δ"));
    const list=fields.filter(f=>f.group===group).map(f=>{
      const title=f.label+(f.choices?"":" · "+f.unit.replace("us","µs"));
      const input=f.choices?choose(["",...f.choices],"Observed "+title):
        h("input",{type:"text",inputmode:"decimal",maxlength:32,autocomplete:"off",placeholder:"—","aria-label":"Observed "+title});
      const ref=h("span"),delta=h("span.pop-delta"),row=h("div.pop-row",h("span",title),ref,input,delta);
      row.dataset.popId=f.id;
      controls.set(f.id,{row,ref,input,delta});
      input.addEventListener("input",()=>{serial++;values[f.id]=input.value;source=source&&source!=="Manual"?"Edited observations":"Manual";say("");paint()});
      return row;
    });
    return h("div.pop-list",header,list);
  };
  const sources=vendor?fields.filter(f=>/^i\d+$/.test(f.id)).map((f,p)=>
    "il"+(p+1)+"_A ← V_S_IL"+P.phaseIndex(s.v,p)).join("   ·   "):"";
  const guide=h("details.pop-guide",h("summary","What to measure"),
    h("p","Use load current drawn from OUT, the output magnitude and a time average over full steady periods. With two LC stages measure OUT even when feedback uses V1. Match the incremental load model as well as its DC current. Mixed means a resistive load with a constant-power fraction."),
    h("p",alt?"One period includes both alternating pulses. Enter the pulse clock, twice the repetition rate of one primary transistor. Duty is the first transfer pulse width divided by one clock interval. For a phase-shift bridge use the overlap of the active diagonal.":
      "Enter the switching frequency of one phase and the main switch on-time divided by its period. Compare effective on-time at the power switch. Controller outputs can precede gate transitions."),
    h("p",vendor?"Compare COMP with the analytical mean VC plus the nominal "+fmt(ped)+" V pedestal. Compare current gain after the sense resistor and amplifier in mV/A. Use physical phase order. "+sources:
      "Compare mean VC at the PWM input. Use gain in mV at the comparator per ampere in the sensed branch. With a current transformer, refer the gain to its primary."),
    h("p","Use positive current toward the output or into the dotted primary. Ripple means maximum minus minimum. The ramp is the added slope alone. Delay runs from the comparator trip to switch turn-off. Leave inaccessible quantities blank."),
    h("p","On screen Δ is observed minus Studio, divided by the magnitude of the reference. A zero reference uses absolute units and requires a zero measurement. The saved CSV reports absolute-unit deltas. The tolerance is a screening aid. Matching values alone cannot establish loop stability or confirm file provenance."));
  async function read(file,raw){
    const id=++serial;
    say("Reading "+file.name+"…");
    try{
      const text=await C.read(file);
      if(serial!==id||!rows.closest("dialog[open]"))return;
      if(raw){
        const result=C.capture(text,fields,count.valueAsNumber,s.Nph);
        values=result.out;
        source="Time capture · "+file.name+" · "+result.points+" samples · "+count.value+" periods";
        say("Confirm the circuit, time window and POP status manually. Sample files have no revision tag.");
      }else{
        const restored=C.summary(text,meta,fields);
        if(restored.estimate&&!v2)throw Error("The saved V2 reference is unavailable for this circuit.");
        if(restored.estimate!==estimate)selectEstimate(restored.estimate);
        tolerance.value=restored.tolerance;
        values=restored.out;
        source="POP file · "+file.name;
        say("Template identity checked. Restored "+(estimate?"V2":"nominal")+" and ±"+tolerance.value+"%. Confirm that the AC trace came from the same run.");
      }
      fill();
    }catch(err){if(serial===id)say(err.message+" Existing observations unchanged.",true)}
  }
  const capture=h("details.pop-guide",h("summary","Import steady-state time samples"),
    h("p","Trim the transient to complete periods before the load step, including both endpoints at the same switching phase. Rename columns to the labels below. Keep time_s and any subset of the other channels. Use commas, tabs or semicolons and a decimal point."),
    h("code",["time_s",...C.sampleNames(fields)].join(",")),
    sources?h("p.pop-map","Physical phase order · "+sources):null,
    h("p","Studio derives frequency from the count and time span, and computes time-weighted means and sampled current ripple. "+(alt?"Count each pair of alternating pulses as one full period. ":"")+"Start il1_A at the first inductor or magnetizing branch. Import replaces all observations."),
    h("div.pop-tools",h("label","Full periods ",count),file("Import time samples","Steady cycle CSV",f=>read(f,true))));
  rows.append(h("div",layout("Bias")),h("div",layout("Currents"),balance,layout("Control")));
  function recalculated(){
    if(source)say("Recalculated the current observations with "+(estimate?"V2":"nominal")+" and ±"+tolerance.value+"%.");
    paint();
  }
  tolerance.onchange=()=>{serial++;recalculated()};
  const root=h("details.pop-check",h("summary","Check operating point",summary),
    h("div.pop-body",h("div.pop-tools",
      action("POP template",()=>save(true)),file("Import POP","POP summary CSV",f=>read(f,false)),saveCheck,reset,
      h("label","Tolerance ± ",tolerance," %")),
      h("p","Use settled periods after POP"+(s.v.dI>0?", before the first load step near "+P.show(5*s.Nph*s.Ts,"s",5):"")+
        ". Type values or fill the template’s observed column. Only enter measurements taken at this bias. Imports replace all entries. Save a check for the next session."),
      capture,feedback,h("div.pop-source",flag,info),rows,guide,v2?sensitivity(v2,solve):null,
      h("div.pop-tools",action("Return to loop comparison",()=>{root.open=false;root.scrollIntoView({block:"nearest"})}))));
  if(source&&notes.get(key)?.estimate!==estimate)
    say("Recalculated retained observations with the current "+(estimate?"V2":"nominal")+" reference and ±"+tolerance.value+"%.");
  fill();
  return {root,update:(next,a)=>{fields=targets(next);estimate=!!a;recalculated()}};
};
})();
