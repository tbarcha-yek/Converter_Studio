/* Parts stress page. Per-device rows follow the fitted BOM, never a hand-copied list. */
(()=>{
"use strict";
const U=self.UI,P=self.PCM,T=Studio,h=U.h;
const fmt=(n,u="",d=4)=>Number.isFinite(n)?P.show(n,u,d):"—",num=n=>Number.isFinite(n)?String(+n.toPrecision(6)):"—";
const pt=p=>p?num(p.Vg)+" V · "+num(p.Io)+" A":"—";
const pct=x=>x===Infinity?"No capacity":x==null?"—":num(+(100*x).toPrecision(3))+"%";
const btn=(t,f,c="")=>h("button.btn.slim"+c,{type:"button",text:t,onclick:f});
const limits=()=>U.S.design.extra.psa||{},maxAmbient=()=>U.S.design.extra.wca?.max??T.defaultLimits.max;
const names={V:"Peak voltage",pk:"Peak current",rms:"RMS current",W:"Mean power"},units={V:"V",pk:"A",rms:"A",W:"W"};
const titles={Q1:"High-side switch",Q2:"Low-side switch",L:"Inductor",C_o:"Output bank",C_cer:"Ceramic bank",Lf:"Post-filter inductor",Cf:"Post-filter bank",Cd:"Damping capacitor",Rd:"Damping resistor",Caux:"Auxiliary output",R_SEN:"Sense shunt",R_FIL:"Sense filter",C_FIL:"Sense filter",Ccl:"Clamp capacitor",Rcl:"Clamp resistor",Cd_cl:"Clamp damping",Rd_cl:"Clamp damping",Rb:"CT burden",Lr:"Series inductor",R_COMP:"Compensation",C_COMP:"Compensation",C_POLE:"HF pole",R_top:"Upper divider",R_bot:"Lower divider"};
function parts(kind,v,points,config,hot){
 const rows=[],q=v.ic?P.chips(v):{},N=v.N||1,got=Object.assign({},...points.map(p=>p.data));
 const keys=new Set();
 function add(id,ref,n,value,name,method,base={},cat="Control",slot=""){
   // L1 and L2 are separate windings in a current doubler. Each sees its own waveform.
   const keyL=/^L[12]?$/.test(id)?"coilL":id==="Lf"&&v.two?"coilLf":null;
   const coil=keyL&&v[keyL]&&T.coilData({id:v[keyL],basis:v[keyL+"Basis"],temp:v[keyL+"Temp"]});
   if(coil){
     const {s,p,pk,rms,drop,rise}=coil;
     value=p.id;
     base={...base,pk,rms,max:s.maxPart_C,hot:Math.max(hot,v[keyL+"Temp"])};
     if(s.voltageMax_V!=null)base.V=s.voltageMax_V;
     const main=keyL==="coilL", R=main?P.inductorDcr(kind,v):v.RLf;
     if(!v.ic)name+=" · Coilcraft "+fmt(main?v.L:v.Lf,"H")+" · DCR "+fmt(R,"Ω",5);
     method="Per winding, using terminal voltage and current. Copper loss uses RMS current squared times DCR at "+v[keyL+"Temp"]+" °C. AC winding and core losses are excluded. "+
       "Coilcraft screening references at 25 °C are "+pk+" A for a "+drop+"% inductance drop and "+rms+" A RMS "+
       (rise==null?"(temperature rise unspecified)":"for a "+rise+" °C rise")+". Verify saturation and heating under actual bias. "+
       "Ambient at rated RMS current is "+s.ambientMin_C+" to "+s.ambientMaxAtIrms_C+" °C. Check hottest part temperature separately.";
   }
   const model=[kind,slot,id,id==="C_o"?(v.bank||"equiv"):"",typeof value==="string"&&/^[A-Z]{2,}\d/.test(value)?value:""].join("_");
   let key="p_"+model.replace(/[^A-Za-z0-9_.-]/g,"");
   for(let j=2;keys.has(key);j++)key="p_"+model+"_"+j;
   keys.add(key);
   const row={id,key,ref,n,value,name,method,base,category:cat};
   if(id==="C_o"&&P.capacitorOf(v)){
     const a=P.capacitorOf(v),s=P.LIBRARY.series[a.series],t=config[key]?.hot??hot;
     row.base={V:a.V,rms:a.Irms,max:s.temp[1]};
     row.curve={v:s.use(a.V,t),i:P.rippleOf(a,t)/a.Irms};
     row.method+=" Catalog voltage and ripple factors follow the applied temperature. Ripple rating at 100 kHz.";
   }
   rows.push(row);
 }
 const method=id=>{
   if(got[id]?.bound)return "Held low or high for the entire cycle at the logic supply. Conservative resistor bound excluded from nominal heat.";
   if(/^Q|^D/.test(id))return (kind==="buck"?v.ic?"Integrated switch current. Studio conduction, transition, dead-time and output-charge model with internal gate loss. Continuous ID is an RMS screening reference only. Check SOA and pulse duration.":"Ideal switch model. Enter on-resistance and additional losses below.":"Solved blocking voltage and conduction loss only. Switching energy and overshoot excluded.")+(got[id]?.n===2?" Equal sharing of the series pair is assumed.":"")+(kind.startsWith("flyback")&&id==="Q1"?" The primary path resistance is assigned here.":"");
   if(id==="drv")return "Supply voltage and estimated driver package loss. External gate, internal FET gate and timing resistors are allocated separately.";
   if(id==="ctl"||id==="clk")return "Supply versus operating range. "+(got[id]?.W!=null?id==="ctl"?"Typical 12 mA at 500 kHz × VIN less SLOPE and IMON loads. Renesas IDDO at 100 pF. Supply power proxy, no current peaks.":"Typical 22 mA × VIN for 1 MHz leader mode. Renesas IPVIN_OPER4 at 12 V, four outputs. Approximate for other line voltages and phase settings.":"No matching supply-current estimate. Enter reviewed dissipation.");
   if(id==="R_IMON")return "Typical DC estimate from 0.39 µA/mV times the summed two-phase sense voltages. Check ripple separately.";
   if(/^W/.test(id))return "Winding terminal peak and RMS copper loss where a separate winding resistance is defined. No insulation, AC copper, flux or core check.";
   if(/^L/.test(id))return "Winding terminal voltage and current. RMS current squared times DCR. Enter a peak saturation rating and a separate RMS heating limit.";
   if(["C_o","C_cer","Cf","Caux","Ccl"].includes(id))return "Bank current divided equally among identical pieces. ESR heat per capacitor. Bank equivalents represent one item unless quantity is defined.";
   if(["Rd","Rd_cl","Rb","Rcl","R_SEN"].includes(id))return "Peak terminal drop and RMS current. Heat uses the resistive term only.";
   if(["Cd","Cd_cl"].includes(id))return "Damping branch current and capacitor voltage. Heat is assigned to the series resistor.";
   if(["R_UGH","R_UGL","R_LGH","R_LGL"].includes(id))return "Gate charge energy shared by series resistances. Peak current is an ideal resistive bound.";
   if(["R_FIL","C_FIL"].includes(id))return "Periodic series RC estimate from the sense signal. Edge parasitics and amplifier loading excluded.";
   if(["R_COMP","C_COMP","C_POLE"].includes(id))return "RC response using the solved command waveform. The real controller uses the embedded model offset. Check against physical pin waveforms.";
   if(id==="R_SLOPE"||id==="C_SLP")return "Model estimate using the embedded controller SLOPE bias.";
   if(got[id])return "Steady bias or supply estimate. Switching spikes, faults and startup excluded.";
   return "No direct branch measurement. Enter reviewed estimates below or leave the result open.";
 };
 const cat=id=>/^Q|^D/.test(id)?"Switches":/^L|^W/.test(id)?"Magnetics":["C_o","C_cer","Cf","Cd","Rd","Caux","Ccl","Rcl","Cd_cl","Rd_cl"].includes(id)?"Capacitors & damping":id==="R_SEN"||id==="Rb"?"Sensing":"Control";
 if(v.ic){
   const bom=P.bom(v);
   let slot="controller";
   bom.forEach((b,j)=>{
     if(b.ref==="R_DU")slot="driver";
     if(b.ref==="R_OSC")slot="clock";
     if(b.ref==="L")slot="filter";
     const value=b.unit?fmt(b.value,b.unit):String(b.value);
     if(b.ref==="Q"){
       for(const id of ["Q1","Q2"])add(id,id==="Q1"?"Q high":"Q low",b.n/2,value,titles[id],method(id),{V:q.q.vds,rms:q.q.id,max:q.q.tj},"Switches",v.iq);
       return;
     }
     let id=({L_f:"Lf",C_f:"Cf",C_d:"Cd",R_d:"Rd",R_h:"Rh",C_h:"Ch"})[b.ref]||b.ref,base={};
     if(b.ref.startsWith("U")){
       id=j===0?"ctl":j===1?"drv":"clk";
       const ic=({ctl:q.c,drv:q.g,clk:q.k})[id];
       base={V:ic.vdd[1],max:ic.temp[1]};
     }
     if(slot==="clock"&&id==="C_VCC")id="clk_VCC";
     add(id,b.ref,b.n,value,b.at+" · "+b.why,method(id),base,cat(id),slot);
   });
 }else{
   const set=new Set(Object.keys(got));
   if(kind==="buck")["L","Q1",v.rect==="diode"?"D2":"Q2","C_o"].forEach(id=>set.add(id));
   if(v.coilL)(v.doubler?["L1","L2"]:["L"]).forEach(id=>set.add(id));
   if(v.two)["Lf","Cf","Cd","Rd"].forEach(id=>set.add(id));
   for(const [key,id] of Object.entries({R1:"R_top",R2:"R_COMP",C1:"C_COMP",C2:"C_POLE",Rfs:"R_FIL",Cfs:"C_FIL",Rsh:"R_SEN",Rpu:"Rpu",Ru:"Ru",RLED:"RLED",Rh:"Rh",Ch:"Ch"}))if(v[key]>0)set.add(id);
   const vals={L:v.L,L1:v.L,L2:v.L,Lf:v.Lf,C_o:v.bank?v.Cone:v.C,C_cer:v.Ccer1,Cf:v.Cf,Cd:kind==="clamp"?v.Cdf:v.Cd,Rd:kind==="clamp"?v.Rdf:v.Rd,Cd_cl:v.Cd,Rd_cl:v.Rd,Caux:v.C21,Rb:v.Ri*v.Nct,R_SEN:v.Rsh,R_FIL:v.Rfs,C_FIL:v.Cfs,R_COMP:v.R2,C_COMP:v.C1,C_POLE:v.C2,R_top:v.R1,R_bot:got.R_bot?.value,Rr:v.Rrt};
   for(const id of set){
     const n=id==="C_o"&&v.bank?v.nC:id==="C_cer"?v.ncer:kind==="buck"&&["L","Q1","Q2","R_SEN","C_FIL","R_FIL"].includes(id)?N:got[id]?.n||1;
     const group=cat(id),name=group==="Switches"&&kind!=="buck"?(id.startsWith("Q")?"Switch":"Diode"):(titles[id]||(/^W/.test(id)?"Transformer winding":group));
     const value=id==="C_o"&&P.capacitorOf(v)?v.bank:fmt(vals[id]??v[id],({R:"Ω",L:"H",C:"F"})[id[0]]||"");
     add(id,n===2&&id==="Q1"&&kind!=="buck"?"Q1 / Q2":id==="Dc"&&n===2?"Dr1 / Dr2":id,n,value,name,method(id),{},group);
   }
 }
 const order=["Switches","Magnetics","Capacitors & damping","Sensing","Control"];
 return rows.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category));
}
U.stressItems=parts;
const result=(kind,v,points)=>T.stressReport(parts(kind,v,points,limits(),maxAmbient()),points,limits(),maxAmbient());
function save(rows,points,report){
 const lines=[["Revision","Topology","Reference","Name","Value","Quantity","Peak_V","Peak_A","RMS_A","Max_mean_W_each","Bias_W_each","Bias_W_group","Applied_degC","Rated_degC","Power_knee_degC","Thermal_factor","Status","Peak_V_at","Peak_A_at","RMS_A_at","Mean_W_at","Rated_V","Rated_peak_A","Rated_RMS_A","Rated_W","V_factor_pct","I_factor_pct","P_factor_pct","Allowed_V","Allowed_peak_A","Allowed_RMS_A","Allowed_W","Manual_input","Basis","Method","Unstable_or_missing","Tested","Selected_bias","Bias_total_known_W","Added_mOhm","Added_W","Manual_V","Manual_peak_A","Manual_RMS_A"]];
 const d=U.S.design,rev=T.revision(d,U.S.pt);
 for(const r of rows){
   lines.push([rev,d.kind,r.ref,r.name,r.value,r.n,...r.checks.map(a=>a.applied),r.nominal,r.nominal==null?null:r.n*r.nominal,r.hot,r.s.max,r.s.start,r.tempScale,r.status,...r.checks.map(a=>a.at<0?"":pt(points[a.at].pt)),...r.checks.map(a=>a.rated),r.s.fv??100,r.s.fi??100,r.s.fp??100,...r.checks.map(a=>a.allowed),Object.keys(r.custom).join(" "),r.bound?"Bound only":"Steady cycle",r.method,report.skipped.length,points.length,pt(points[0].pt),report.nominal,r.s.r,r.s.extra,r.s.manualV,r.s.manualPk,r.s.manualRms]);
 }
 const clean=x=>'"'+String(x??"").replaceAll('"','""')+'"';
 U.save("Parts_stress_"+rev+".csv","\ufeff"+lines.map(line=>line.map(clean).join(",")).join("\r\n"),"text/csv");
}

const csvLabel="Export stress CSV";
function detail(r,points,onCommit){
 const dialog=h("dialog.psa-modal",{"aria-label":"Ratings and applied stress"}),input={},err=h("div.psa-error",{role:"alert"});
 const close=()=>dialog.close();
 function field(key,label,hint){
   const elem=h("input",{type:"number",step:"any","aria-label":label,placeholder:String(hint??"—"),value:r.custom[key]??""});
   input[key]=elem;
   return h("label",label,elem);
 }
 const submit=e=>{
   e.preventDefault();
   const next={};
   for(const [k,f] of Object.entries(input)){
     if(f.validity.badInput){err.textContent="Check the numeric value.";return}
     if(f.value.trim())next[k]=Number(f.value);
   }
   if(next.start!=null&&next.max==null&&r.base.max!=null)next.max=r.base.max;
   if(!T.validStress({[r.key]:next})){err.textContent="Use positive ratings, factors above 0 through 100%, and a knee below the maximum temperature. Check peak ≥ RMS.";return}
   close();onCommit(next);
 };
 const form=h("form",{onsubmit:submit},h("div.psa-top",h("div",h("small",r.category+"  /  "+r.value+"  × "+r.n),h("h2",r.ref+" · "+r.name)),btn("Close",close)),
 h("p",r.method),
 h("div.psa-clip",h("table",h("thead",h("tr",["Per part","Max applied","At input · load","Allowed","Used"].map(x=>h("th",x)))),h("tbody",r.checks.map(a=>h("tr",h("td",names[a.axis]),h("td",fmt(a.applied,units[a.axis])),h("td",pt(points[a.at]?.pt)),h("td",fmt(a.allowed,units[a.axis])),h("td",{class:a.ratio>1?"psa-over":""},pct(a.ratio))))))),
 h("h3","Part ratings"),h("div.psa-fields",field("V","Voltage (V)",r.base.V),field("pk","Peak (A)",r.base.pk),field("rms","RMS (A)",r.base.rms),field("W","Power (W)",r.base.W)),
 h("p.dim","Leave a field blank to use the catalog value shown, if available. Confirm temperature, pulse duration, operating limits and mounting conditions for your part."),
 h("h3","Allowed fraction of rating"),h("div.psa-fields",field("fv","Voltage (%)",100),field("fi","Current (%)",100),field("fp","Power (%)",100)),
 h("div.psa-fields",field("hot","Max applied (°C)",r.base.hot??maxAmbient()),field("start","Power knee (°C)","Off"),field("max","Max rated (°C)",r.base.max)),
 h("p.dim","Applied temperature defaults to the project maximum or the selected winding temperature, whichever is higher. Enter the hottest expected case, junction or ambient appropriate to the rating. No self-heating is inferred. Above the knee the allowed power falls linearly to zero at the rated maximum."),
 h("h3","Additional dissipation per part"),
 h("div.psa-fields",field("r","Extra series R (mΩ)"),field("extra","Extra heat (W)")),
 h("p.dim","Added to the modeled loss at every bias. Use for missing terms only. An ideal switch can use a hot on-resistance here without changing the converter model."),
 h("div.psa-fields",r.checks.filter(a=>a.applied==null||r.custom[{V:"manualV",pk:"manualPk",rms:"manualRms"}[a.axis]]!=null).map(a=>a.axis==="W"?null:field({V:"manualV",pk:"manualPk",rms:"manualRms"}[a.axis],"Estimated "+names[a.axis].toLowerCase()+" ("+units[a.axis]+")"))),
 h("p.dim","Manual electrical estimates fill gaps only. They apply to every operating point without a solved value."),
 err,h("div.psa-top",btn("Reset this part",()=>{close();onCommit({})}),h("button.btn.primary",{type:"submit"},"Apply limits")));
 dialog.append(form);document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
}
function render(target,kind,v,points,state,short=false){
 const report=result(kind,v,points),{rows,skipped,nominal,highest,sums,over,count}=report;
 const totalN=rows.reduce((a,r)=>a+r.n,0),cap=points[0].pt;
 const title=(label,n,sub)=>h("div",h("small",label),h("strong",n),h("span",sub));
 const hot=maxAmbient(),valid=points.filter(p=>!p.error).length;
 const card=h("section.card.psa",h("div.psa-top",h("h3",short?"Parts stress and dissipation":"Parts stress"),h("div.row.noprint",
   short?btn("Review parts",()=>U.go("stress")):btn("Print sheet",()=>window.print()),
   btn(csvLabel,()=>save(rows,points,report),".primary"))),
   h("div.psa-kpis",title("Known dissipation",fmt(nominal,"W"),pt(cap)+" · active bias"),title("Highest subtotal",fmt(sums[highest],"W"),pt(points[highest]?.pt)),title("Part limits",over+" over",report.unrated+" unrated groups"),title("Hot ambient",hot+" °C",valid+" / "+points.length+" points solved")),
   h("div.psa-note",{class:skipped.length?"psa-note psa-risk":"psa-note"},skipped.length?"Incomplete screen. "+skipped.length+" operating points are unstable or unresolved. Those points are excluded from stress and heat estimates. ":"",
     count[0]+" of "+totalN+" items have an estimated loss at the active bias. The subtotal excludes missing losses. Maxima use the fitted design across line and load, without a component tolerance sweep."));
 if(skipped.length)card.append(h("details",h("summary","Review operating points"),skipped.map(s=>h("div",pt(s.pt)+" · "+(s.error||"unstable, |μ| = "+num(s.mu))))));
 const group=new Map();
 rows.forEach(r=>{if(r.nominal!=null)group.set(r.category,(group.get(r.category)||0)+r.nominal*r.n)});
 const bars=h("div.psa-bars",...[...group.entries()].sort((a,b)=>b[1]-a[1]).map(([k,x])=>h("div",h("span",k),h("span.psa-meter",h("i",{style:{width:nominal>0?100*x/nominal+"%":"0"}})),h("b",fmt(x,"W")))));
 card.append(h("div.psa-mid",h("div",h("h4","Dissipation by group · "+pt(cap)),bars),h("div",h("h4","What the totals include"),h("p.dim","Each subtotal adds losses at one operating point. Peak stress and average power can occur at different biases. Open a row for its calculation and limiting point."),
   h("p.dim",v.ic?"Switch and driver estimates include gate and transition losses. Controller and clock estimates use typical supply current only in supported modes.":"Ideal devices need a loss estimate. Add series resistance or fixed heat by part. Generic switches with finite modeled resistance include conduction only."))));
 if(short){
   const flagged=rows.filter(r=>r.over);
   if(flagged.length)card.append(h("p.psa-over","Over limit · "+flagged.map(r=>r.ref).join(", ")));
   target.replaceChildren(card);return;
 }
 const note=h("details.psa-method",h("summary","Method, coverage and limits"),h("p","Five input voltages × three loads, the active bias and a design ripple point when applicable. This grid cannot guarantee a continuous maximum. No startup, short circuit, switching overshoot, core loss or thermal network is included."),
 h("p","Stress uses absolute peak and cycle RMS. Copper and ESR heat use I²R with cycle RMS current. Fitted values are held constant with temperature. Parallel like parts share equally. Groups of identical phases use one representative phase."),
 h("p","Catalog values come from Studio's parts library. The separate Real parts temperature setting still applies to its own checks. This worksheet follows Worst case → maximum temperature unless you enter an applied value per row. Derating defaults to 100% of the applicable rating. Catalog capacitor limits also include the embedded temperature factors."),
 h("p","A partial row has missing ratings, measurements or unstable points. An unrated row has no comparable electrical limit. A blank cell indicates unavailable data. Values entered for a reference stay with the project. Review them after changing parts."),
 h("p",v.ic?"The parts list follows the fitted BOM. High and low switches are separate. Check supply and pin limits individually.":"Generic rows correspond to modeled devices and branches. Windings of a transformer are separate. Equivalent parts may represent multiple physical components."));
 card.append(note);
 const area=h("div.psa-area"),search=h("input",{type:"search",placeholder:"Find reference or part","aria-label":"Find reference or part",value:state.search||""}),sel=h("select",{"aria-label":"Parts filter"});
 for(const k of ["All parts","Over limit","Needs ratings","Has loss","Manual entries",...new Set(rows.map(r=>r.category))])sel.append(new Option(k,k));
 sel.value=state.filter||"All parts";if(sel.selectedIndex<0)sel.selectedIndex=0;
 const countBox=h("span.dim");
 card.append(h("div.psa-tools.noprint",search,sel,countBox,h("span.push","Select a row to edit limits and heat")),area);
 function redraw(){
   const filtered=rows.filter(r=>(sel.value==="All parts"||sel.value===r.category||sel.value==="Over limit"&&r.over||sel.value==="Needs ratings"&&r.incomplete||sel.value==="Has loss"&&r.nominal!=null||sel.value==="Manual entries"&&Object.keys(r.custom).length)&&[r.ref,r.name,r.value,r.category].join(" ").toLowerCase().includes(search.value.trim().toLowerCase()));
   countBox.textContent=filtered.length+" / "+rows.length+" groups";
   const t=h("table.psa-table",h("thead",h("tr",["Part · each","Qty","Peak V","Peak A","RMS A","Max W","At bias W","Hot °C","Limit used","Review"].map(x=>h("th",x)))));
   const body=h("tbody");t.append(body);
   let group;
   filtered.forEach(r=>{
     if(group!==r.category){group=r.category;body.append(h("tr.psa-section",h("th",{colSpan:10},group)))}
     const edit=()=>detail(r,points,next=>U.change(d=>{
       const a={...limits()};
       if(Object.keys(next).length)a[r.key]=next;else delete a[r.key];
       if(Object.keys(a).length)d.extra.psa=a;else delete d.extra.psa;
     },null,true));
     const mark=r.over?"psa-over":r.worst?"psa-partial":"psa-none";
     const f=h("button.psa-item",{type:"button","aria-label":"Edit "+r.ref+" "+r.name,onclick:edit},h("b",r.ref+(Object.keys(r.custom).length?" •":"")),h("span",r.value==="—"?"":r.value),h("small",r.name));
     body.append(h("tr.psa-line",{onclick:e=>{if(!e.target.closest("button"))edit()}},
       h("td",f),h("td",r.n),r.checks.map(a=>h("td",{class:a.ratio>1?"psa-over":"",title:names[a.axis]+" · "+pt(points[a.at]?.pt)+" · allowed "+fmt(a.allowed,units[a.axis])},fmt(a.applied,units[a.axis]))),
       h("td",fmt(r.nominal,"W")),h("td",{class:r.overT?"psa-over":""},num(r.hot)),h("td",r.overT?"Temp":r.worst?pct(r.worst.ratio)+" "+r.worst.axis:"—"),
       h("td",h("span",{class:mark},r.status))));
   });
   area.replaceChildren(filtered.length?h("div.psa-clip",t):h("p.why","No parts match this filter."));
 }
 search.oninput=()=>{state.search=search.value;redraw()};sel.onchange=()=>{state.filter=sel.value;redraw()};
 redraw();target.replaceChildren(card);
}
let cache=null;
function mount(target,short=false){
 let jobKey="",settingsKey="",batch,token=0;const state={};
 const refresh=()=>{
   if(!target.isConnected)return;
   const d=U.S.design,kind=d?.kind,v=U.R?.v,pt=U.S.pt;
   if(!d||!v||!pt){target.replaceChildren(h("p","Choose a valid design first."));return}
   const job={kind,v,pt},key=JSON.stringify(job),params=JSON.stringify([limits(),maxAmbient()]);
   if(jobKey===key&&params===settingsKey)return;
   settingsKey=params;
   if(jobKey===key&&batch){render(target,kind,v,batch,state,short);return}
   jobKey=key;const ticket=++token;
   const current=()=>target.isConnected&&ticket===token;
   const show=result=>{
     if(!current())return;
     batch=result;cache={key,result};render(target,kind,v,result,state,short);
   };
   if(cache?.key===key){show(cache.result);return}
   batch=null;
   const meter=h("progress",{max:1,value:0}),status=h("span","Solving fitted parts…");
   target.replaceChildren(h("section.card.psa",h("h3","Parts stress"),h("div.row",meter,status)));
   U.run("psa",job,"psa",f=>{if(current()){meter.value=f;status.textContent="Sweeping line and load · "+Math.round(100*f)+"%"}}).then(show).catch(e=>{
      if(current())target.replaceChildren(h("p.psa-over","Parts stress unavailable. "+e.message));
   });
 };
 U.live.push(refresh);refresh();
}
U.pages.push({id:"stress",title:"Parts stress",optional:true,build(m){const root=h("div");m.append(root);mount(root)}});
U.stressSummary=m=>{const a=h("div.psa-summary");m.append(a);mount(a,true)};
})();

