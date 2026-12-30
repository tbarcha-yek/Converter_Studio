/* Preview 8 · independent tolerance budget and bounded endpoint batches */
(()=>{
"use strict";
const U=self.UI,P=self.PCM,h=U.h,T=Studio,btn=(name,act,cls="")=>h("button.btn.slim"+cls,{type:"button",text:name,onclick:act});
const prof=()=>U.S.design.extra.wca||T.defaultLimits;
const fmt=(n,d=5)=>String(+n.toFixed(d));
const pct=f=>fmt(100*(f-1),6);
const pair=(v)=>pct(v[0])+" / +"+pct(v[1])+"%";
const budget=()=>{const a=prof(),t=T.tempCost(a,U.S.design.extra.temp);return "M55342E · ±"+fmt(a.initial)+"% initial + ±"+fmt(a.bonding)+"% bonding + ±"+fmt(t)+"% thermal = ±"+fmt(a.initial+a.bonding+t)+"% before EOL";};
U.spreads=(includeHeld=false)=>{
 const d=U.S.design.extra,base=U.baseSpreads();
 return Object.fromEntries(Object.entries(base).filter(([k])=>includeHeld||!prof().held?.includes(k)).map(([k,v])=>[k,burden(k)&&!d.spreads?.[k]?T.resistanceLimits(prof(),d.temp,prof().eol[k]||0):T.applyLimits(k,v,prof(),d.temp,!!d.spreads?.[k])]));
};
const field=(label,value,act)=>{
 const el=h("input.e8-in",{type:"text",inputmode:"decimal",value:fmt(value,8),"aria-label":label,title:label});
 el.onchange=()=>{
  const s=el.value.trim().replace(",",".").replace("−","-").replace(/%$/,"").trim(),x=Number(s);
  if(!s||!Number.isFinite(x)||!act(x)){
   el.value=fmt(value,8);
   U.say("Value rejected. Check the sign, a positive lower factor and min ≤ ambient ≤ max. Previous value retained.");
  }
 };
 return el;
};
function settings(edit){
 const a=JSON.parse(JSON.stringify(prof()));edit(a);
 if(!T.validProfile(a,P.SYM)||a.initial+a.bonding+T.tempCost(a)+(a.eol.Ri||0)>=100)return false;
 U.change(d=>d.extra.wca=a,null,false);return true;
}
const burden=k=>k==="Ri"&&U.R.v?.side==="ct";
const sym=k=>burden(k)?"CT burden":k==="kr"?"Copper & FETs":k==="Ri"?"Sense gain":k;
const product=([a,b])=>[a[0]*b[0],a[1]*b[1]];
U.limitEditor=host=>{
 const d=U.S.design.extra,own=d.spreads||{},a=prof(),raw=U.baseSpreads(),sp=U.spreads(true),v=U.R.v;
 const id=JSON.stringify([a,d.temp,sp,own,U.version]);
 if(host._key===id)return;
 host._key=id;
 const old=host.querySelector(".e8-scroll"),y=old?.scrollTop||0,x=old?.scrollLeft||0;
 const fields=[["initial","Initial ±%"],["bonding","Bonding ±%"],["ppm","TCR ±ppm/°C"],["min","Min °C"],["ambient","Ambient °C"],["max","Max °C"]];
 const controls=h("div.e8-fields",fields.map(([k,l])=>h("label",l,field(l,a[k],x=>settings(p=>p[k]=x)))));
 const choice=h("select",{"aria-label":"Temperature evaluation"},new Option("Both limits · worst per part",""),new Option("Cold limit","cold"),new Option("Hot limit","hot"));
 choice.value=d.temp||"";choice.onchange=()=>U.change(q=>{if(choice.value)q.extra.temp=choice.value;else delete q.extra.temp;},null,false);
 const rows=Object.keys(sp).map(k=>{
   const custom=!!own[k],isR=burden(k)||T.resistors.has(k),linked=isR&&!custom;
   const title=k==="kr"?"Common winding and switch resistance multiplier":P.SYM[k]?.[2]||k;
   const vals=linked?[[1-a.initial/100,1+a.initial/100],[1-(a.bonding+T.tempCost(a,d.temp))/100,1+(a.bonding+T.tempCost(a,d.temp))/100]]:raw[k];
   function cell(i,j){
     const label=k+(i?" drift ":" tolerance ")+(j?"up":"down"),amount=100*(vals[i][j]-1);
     return h("td",linked?h("span",{title:"Linked to the M55342E defaults"},fmt(amount,6)):field(label,amount,val=>{
       const y=1+val/100;
       if(!(y>0&&y<1000)||(j?y<1:y>1))return false;
       U.change(q=>{const copy=structuredClone(raw[k]);copy[i][j]=y;(q.extra.spreads??={})[k]=copy;},null,true);return true;
     }));
   }
   const toggle=custom||linked?btn(custom?"Reset":"Edit",()=>U.change(q=>{
     if(custom){delete q.extra.spreads[k];if(!Object.keys(q.extra.spreads).length)delete q.extra.spreads;}
     else (q.extra.spreads??={})[k]=T.resistanceLimits(a,d.temp);
   },null,true),".e8-link"):null;
   const on=h("input",{type:"checkbox",checked:!a.held?.includes(k),"aria-label":"Vary "+k});
   on.onchange=()=>{if(!on.checked&&Object.keys(U.spreads()).length===1){on.checked=true;U.say("Keep at least one variable selected.");return;}
     settings(p=>{p.held=[...(p.held||[]).filter(n=>n!==k),...(on.checked?[]:[k])];});};
   const parts=h("th",{scope:"row",title},h("label",on,h("b",sym(k))),h("small",k==="kr"?"×1":burden(k)?P.show(v.Ri*v.Nct,"Ω",4):P.show(v[k],P.SYM[k]?.[1]||"",4)),toggle);
   return h("tr"+(linked?".e8-linked":custom?".e8-custom":""),parts,cell(0,0),cell(0,1),cell(1,0),cell(1,1),
    h("td",field(k+" EOL ±%",a.eol[k]||0,val=>settings(p=>{if(val)p.eol[k]=val;else delete p.eol[k];}))),
    h("td.e8-total",pair(product(sp[k]))));
 });
 const table=h("div.e8-scroll",h("table",h("thead",h("tr",["Part","Init −%","Init +%","Drift −%","Drift +%","EOL ±%","Net − / +"].map(t=>h("th",t)))),h("tbody",rows)));
 const extra=[...T.resistors].filter(k=>v.ic&&v[k]>0&&P.SYM[k]&&!(k in sp)&&k!=="Rdv"&&k!=="RLL"&&k!=="Rcl");
 const aux=h("details.e8-aux",h("summary","Other fitted resistors · "+extra.length),
  h("p","These resistors follow the same limits. PVCC and enable divider checks use these bounds. Other drive and timing values are shown for component review only. They do not increase the loop sweep dimension."),
  h("div.e8-scroll",h("table",h("thead",h("tr",["Part","Nominal","EOL ±%","Limits"].map(t=>h("th",t)))),h("tbody",extra.map(k=>h("tr",h("th",k),h("td",P.show(v[k],"Ω")),h("td",field(k+" EOL ±%",a.eol[k]||0,val=>settings(p=>{if(val)p.eol[k]=val;else delete p.eol[k];}))),h("td",pair(product(T.resistanceLimits(a,d.temp,a.eol[k]||0))))))))));
 aux.open=host.querySelector(".e8-aux")?.open||false;
 const dtemp=T.tempCost(a,d.temp),sum=a.initial+a.bonding+dtemp;
 const more=h("details",h("summary","How the limits combine"),h("p","Linked resistor rows add initial, bonding, thermal and EOL tolerances as absolute percentages. Drift includes bonding and the largest |T − ambient| × TCR. TCR sign can differ between resistors. The solver normalizes its drift factor to preserve the exact sum. The initial tolerance alone varies in random sampling."),
  h("p","Edit detaches a resistor and keeps its effective endpoints before EOL. Independent rows multiply initial, drift and (1 ± EOL/100) factors. Reset links a resistor again. Legacy custom spreads are retained. The reference temperature is independent of a part’s stress rating."),
  h("p","The loop metrics use the design cut Tᵥ. Sampled stability requires max |μ| below 1 − 10⁻⁹. The minimum test load is floored at 1% of full load. CT burden is Ri × Nct. Only parameters used in the loop model are swept. Gain, copper DCR, device resistance and capacitor ESR keep their own spreads. Catalog temperature bands remain conservative where exact temperatures are unavailable. The search does not vary phases independently. A zero EOL term adds no aging."));
 more.open=host.querySelector("details")?.open||false;
 host.replaceChildren(h("div.e8-budget",h("div.row",h("b","M55342E resistors"),h("strong","±"+fmt(sum)+"% before EOL")),controls,
  h("div.row",choice,h("span","Thermal ±"+fmt(dtemp)+"%"))),h("p.dim","Untick a row to hold it nominal in both searches. Tinted resistors follow the profile. EOL starts at zero."),table,more,...(extra.length?[aux]:[]),
  h("div.row",btn("Restore all defaults",()=>U.change(q=>{delete q.extra.wca;delete q.extra.spreads;delete q.extra.temp;},null,false))));
 table.scrollTop=y;table.scrollLeft=x;
};
const points=v=>[...new Set([v.Io,Math.max(v.Iom,.01*v.Io)].map(x=>Math.min(v.Io,x)))].flatMap(Io=>[...new Set([v.Vg1,v.Vg2])].map(Vg=>({Vg,Io})));
const ends=(r,row)=>Object.fromEntries(r.names.map((k,j)=>[k,Math.floor(row.mask/2**j)%2?1:-1]));
const fail=row=>!row.stable||row.issue;
const wcKey=()=>U.worstKey();
U.batchNow=()=>U.S.design&&U.R?.v&&U.S.endpoints?.key===wcKey()?U.S.endpoints:null;
U.batchBusy=()=>U.batchNow()?.status==="running";
U.stopEndpoints=()=>{
 const r=U.S.endpoints;
 if(r?.status==="running"){r.status="stopped";U.stop("e8-check");}
};
const fmtN=n=>n.toLocaleString("en-US"),pt=x=>P.show(x.Vg,"V")+" · "+P.show(x.Io,"A");
const summary=r=>fmtN(r.done)+" / "+fmtN(r.total)+" endpoints · "+fmtN(r.unstable)+" unstable · "+fmtN(r.issues)+" unresolved · "+r.status;
U.endpointSummary=()=>{const r=U.batchNow();return r?summary(r):"";};
U.wcaReport=()=>{
 const a=prof(),d=U.S.design.extra,r=U.batchNow();
 const s=h("div.e8-print",h("p",budget()),h("p.dim","Tᵥ design loop · stable for max |μ| < 1 − 10⁻⁹ · minimum test load floored at 1% of rated load."),h("p.dim","Min / reference / max "+[a.min,a.ambient,a.max].join(" / ")+" °C · "+a.ppm+" ppm/°C · "+(d.temp||"worst per part")+" · EOL "+(Object.keys(a.eol).length?Object.entries(a.eol).map(([k,v])=>k+" ±"+v+"%").join(", "):"0% for all")));
 if(a.held?.length)s.append(h("p","Held at nominal · "+a.held.join(", ")));
 if(r)s.append(h("p",summary(r)),h("p.dim",(r.metrics?"Stability and loop metrics":"Sampled stability only")+" across the selected parameter endpoints. Intermediate values and load steps are outside this enumeration."));
 if(r||U.worstNow())s.append(U.table(["Parameter","Net endpoints","EOL"],Object.entries(U.spreads()).map(([k,z])=>[U.esc(sym(k)),pair(product(z)),"±"+(a.eol[k]||0)+"%"]),"fit"));
 return s;
};
const finite=x=>Number.isFinite(x)?x:"";
function download(r){
 const header=["revision","measurement","status","tested","total","vin_V","load_A","mask","stability","radius","first_fc_Hz","min_PM_deg","sampled_GM_dB","peak_Zo_ohm","issue",...r.names.map(k=>k+"_factor"),"dominant_mu_real","dominant_mu_imag","mode_Hz"];
 const list=[header.join(",")];
 for(const row of r.bad){
   const x=r.at[row.k],e=ends(r,row);
   const issue=String(row.issue||"").replace(/[\r\n,"]/g," ").replace(/^[=+@-]/,"'");
   list.push([r.revision,"Tv",r.status,r.done,r.total,x.Vg,x.Io,row.mask,row.stable==null?"unresolved":row.stable?"stable":"unstable",finite(row.radius),finite(row.fx),finite(row.pm),finite(row.gm),finite(row.zo),issue,...r.names.map(k=>product(r.limits[k])[e[k]>0?1:0]),finite(row.real),finite(row.imag),finite(row.modeHz)].join(","));
 }
 U.save("Endpoints_"+r.revision+"_"+r.status+".csv",list.join("\r\n"),"text/csv");
}
U.endpointPanel=(host,fastBusy)=>{
 const run=btn("Check all endpoints",start,".main"),mode=h("select",{"aria-label":"Endpoint metrics"},new Option("Sampled stability",""),new Option("Stability + loop metrics","full"));
 const note=h("p.dim"),bar=h("progress",{max:1,value:0,"aria-label":"Endpoint progress"}),body=h("div"),status=h("p.e8-status",{"aria-live":"polite"});
 host.append(h("h3","All endpoints"),h("div.row",mode,run),note,bar,status,body);
 let page=0,last="";
 function display(force=false){
  if(!host.isConnected||!U.R.v)return;
  if(U.S.endpoints?.status==="running"&&!U.batchNow())U.stopEndpoints();
  const r=U.batchNow(),running=U.batchBusy();
  const n=Object.keys(U.spreads()).length,at=points(U.R.v),total=at.length*2**n;
  run.textContent=running?"Stop check":"Check all endpoints";
  run.disabled=!running&&(fastBusy()||!Number.isSafeInteger(total));
  mode.disabled=running;
  if(n===0){run.disabled=true;note.textContent="Choose at least one variable.";return;}
  note.textContent=fmtN(total)+" cases · "+n+" parameters at "+at.length+" line/load points. "+(total>=1e6?"Large run. Hold rows nominal to shorten it. ":"")+(mode.value?"Includes first crossover, minimum phase margin, sampled GM and peak output impedance. Large sweeps can take hours.":"Checks the sampled loop poles at every combination. No transient simulation.")+" Counts are not probabilities.";
  status.textContent=r?summary(r):"";
  bar.hidden=!r;bar.value=r?r.done/r.total:0;
  const key=r?[r.revision,r.status,r.done,page].join(":"):"";
  if(!force&&key===last)return;last=key;body.replaceChildren();
  if(!r)return;
  const open=row=>{
    if(r!==U.batchNow()||r.status==="running")return;
    U.openUnit("endpoint",{ends:ends(r,row)},r.at[row.k]);
  };
  const action=(row,name)=>{const a=btn(name,()=>open(row),".e8-link");a.disabled=running;return a;};
  body.append(h("p.dim",(r.metrics?"Stability + loop metrics":"Sampled stability")+" · "+r.revision+(r.status!=="complete"?" · partial coverage":"")+(r.err?" · "+r.err:"")));
  body.append(h("div.e8-scroll",h("table",h("thead",h("tr",["Line · load","Tested","Unstable","Issues","Max |μ|"].map(x=>h("th",x)))),h("tbody",r.per.map((a,i)=>h("tr",h("th",pt(r.at[i])),h("td",fmtN(a.n)),h("td",a.bad),h("td",a.issue),h("td",a.max?action(a.max,fmt(a.max.radius,6)):"—")))))));
  if(r.metrics)body.append(h("div.row",Object.entries(r.best).map(([k,row])=>action(row,({gm:"GM ",pm:"PM ",fx:"Slowest ",zo:"Peak "})[k]+P.show(row[k],({pm:"°",gm:"dB",zo:"Ω",fx:"Hz"})[k])))));
  if(U.S.design.lib)body.append(h("p.dim","Opening an endpoint creates a generic electrical equivalent with the selected values. Return to the design for the original vendor export."));
  if(running)return;
  if(!r.bad.length){if(r.status==="complete")body.append(h("p","All tested endpoints were stable. This check cannot rule out an interior instability."));return;}
  const flips=r.bad.filter(row=>row.flip);
  if(flips.length)body.append(h("p.dim",fmtN(flips.length)+" endpoints show a period-doubling mode. A negative cycle multiplier below −1 makes a small error reverse sign and grow every period. Check alternating pulse widths in a closed-loop transient. The first phase margin alone cannot detect this mode."));
  const next=btn("Next",()=>{page++;display(true);}),prev=btn("Previous",()=>{page--;display(true);});
  prev.disabled=!page;next.disabled=(page+1)*6>=r.bad.length;
  const rows=r.bad.slice(page*6,page*6+6);
  body.append(h("div.row",btn("Save flagged CSV",()=>download(r)),prev,h("span",String(page+1)+" / "+Math.ceil(r.bad.length/6)),next),
    h("div.e8-bad",rows.map(row=>h("div",action(row,pt(r.at[row.k])+" · #"+row.mask),h("span",row.issue||(row.flip?"μ "+fmt(row.real,6)+" · "+P.show(row.modeHz,"Hz",4):"Unstable · |μ| "+fmt(row.radius,6)))))),
    h("p.dim","Select a case or a maximum to inspect its parts on the circuit. Use Back to the design to return."));
 }
 async function start(){
  if(U.batchBusy()){U.stopEndpoints();display(true);U.refresh(false,true);return;}
  if(fastBusy()||!U.R.v)return;
  const limits=U.spreads(),v=U.R.v,at=points(v),names=Object.keys(limits),metrics=!!mode.value,kind=U.S.design.kind;
  const r=U.S.endpoints={revision:U.projectRevision(),status:"running",metrics,at,limits,names,key:wcKey(),total:at.length*2**names.length,done:0,bad:[],best:{},issues:0,unstable:0,per:at.map(()=>({n:0,bad:0,issue:0}))};
  page=0;display(true);U.refresh(false,true);
  let len=metrics?3:64,stamp=performance.now();
  try{
   while(r.done<r.total){
    if(U.batchNow()!==r||r.status!=="running"||U.S.page!=="worst"){r.status="stopped";break;}
    const t=performance.now();
    const data=await U.run("endpoints",{kind,v,at,limits,metrics,offset:r.done,length:len},"e8-check");
    if(r.status!=="running"||U.batchNow()!==r){r.status="stopped";break;}
    for(const row of data){
      const a=r.per[row.k];a.n++;r.done++;
      if(row.stable===false){a.bad++;r.unstable++;}
      if(row.issue){r.issues++;a.issue++;}
      if(fail(row))r.bad.push(row);
      if(Number.isFinite(row.radius)&&(!a.max||a.max.radius<row.radius))a.max=row;
      if(metrics)for(const k of ["pm","gm","fx","zo"])if(Number.isFinite(row[k])&&(!r.best[k]||(k==="zo"?r.best[k][k]<row[k]:r.best[k][k]>row[k])))r.best[k]=row;
    }
    if(r.bad.length>=250000&&r.done<r.total){r.status="incomplete";r.err="250,000 flagged cases retained. Save these results and narrow the sweep before running again.";break;}
    len=Math.max(1,Math.min(metrics?32:512,Math.round(len*110/Math.max(1,performance.now()-t))));
    if(performance.now()-stamp>300){display();stamp=performance.now();}
   }
   if(r.done===r.total)r.status="complete";
  }catch(e){r.status=e.message==="replaced"?"stopped":"failed";if(r.status==="failed")r.err=e.message;}
  if(U.batchNow()===r){display(true);U.refresh(false,true);}
 }
 mode.onchange=()=>display();
 return display;
};
})();
