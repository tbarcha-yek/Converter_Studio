// Periodic operating point checks for the same circuit as the AC trace.
// Keep observations separate from the solver. No fitted value is inferred from an import.
namespace StudioPop {
  export type Observed = Record<string,string>;
  type Field = {id:string; label:string; unit:string; target:number|string;
    choices?:string[]; min?:number; max?:number; sample?:string; group:string};
  type Vector = ArrayLike<number>;
  interface Wave {t:Vector; vo:Vector; vc:Vector; coils?:Vector[]; iL:Vector; probes?:Studio.Signals}
  interface Spec {
    conv:{ccm?:boolean;R:number}; e:{ccm?:boolean};
    v:{Ri:number;Se:number;td:number;cpl?:number}; pt:{Vg:number;Io:number};
    Ts:number;Nph:number;kind:string;D:number
  }
  export const fmt=(a:number|string)=>typeof a==="number"?String(+a.toPrecision(8)):a;
  function stats(t:Vector,y:Vector) {
    if (t.length<2||t.length!==y.length) throw Error("No complete interval.");
    let low=y[0]!,high=low,area=0;
    for(let i=1;i<t.length;i++){
      const dt=t[i]!-t[i-1]!;
      if(dt<0)throw Error("Time must increase through the capture.");
      low=Math.min(low,y[i]!);high=Math.max(high,y[i]!);
      area+=dt*(y[i]!+y[i-1]!)/2;
    }
    const mean=area/(t[t.length-1]!-t[0]!);
    if(!Number.isFinite(mean)||!Number.isFinite(high-low))throw Error("No finite time average.");
    return {mean,ripple:high-low};
  }
  export function targets(s:Spec,w:Wave,pedestal:number) {
    const list:Field[]=[],alt=s.Nph>1;
    let group="Bias";
    function number(id:string,label:string,unit:string,target:number,sample?:string,min?:number,max?:number) {
      if(Number.isFinite(target))list.push({id,label,unit,target,group,sample,min,max});
    }
    function choice(id:string,label:string,target:string,choices:string[]) {
      list.push({id,label,target,unit:"state",choices,group});
    }
    const load=s.v.cpl||0,ccm=s.e.ccm??s.conv.ccm;
    choice("pop","Required POP","Converged",["Converged","Failed"]);
    choice("load","Load type",load===0?"Resistor":load===1?"Power":"Mixed",["Resistor","Current","Power","Mixed","Other"]);
    if(load>0&&load<1)number("power","Constant power share","%",100*load,undefined,0,100);
    if(typeof ccm==="boolean")choice("mode","Conduction",ccm?"CCM":"DCM",["CCM","DCM","Skipping"]);
    number("vin","Input","V",s.pt.Vg,"vin_V",0);
    const output=stats(w.t,w.vo).mean;
    number("vout","Output magnitude","V",output,"vout_V",0);
    // A first-stage pickoff can leave the load below the selected voltage.
    // At bias the exported linearized load draws Vload/R.
    number("iout","Load current","A",output/s.conv.R,"iout_A",0);
    number("fs",alt?"Pulse clock":"Per-phase rate","kHz",1e-3/s.Ts,undefined,0);
    number("duty",alt?"Transfer duty · first pulse":"Main switch duty","%",s.D*100,undefined,0,100);
    number("vc",pedestal?"COMP estimate":"VC mean","V",stats(w.t,w.vc).mean+pedestal,pedestal?"comp_V":"vc_V");
    group="Currents";
    const coils=w.coils?.length?w.coils:[w.iL];
    coils.forEach((y,k)=>{
      const name=["flyback","flyback2","flybuck"].includes(s.kind)?"Magnetizing":coils.length>1?
        (s.kind==="buck"?"Phase ":"L")+(k+1):"Inductor";
      // Time order and physical driver order can differ on paired PWM controllers.
      const physical=s.kind==="buck"?w.probes?.["iL"+(k+1)]?.y:undefined;
      const {mean,ripple}=stats(w.t,physical??y),sample="il"+(k+1)+"_A";
      number("i"+(k+1),name+" mean","A",mean,sample);
      number("pp"+(k+1),name+" ripple","A pp",ripple,sample,0);
    });
    group="Control";
    number("ri","Sense gain","mV/A",s.v.Ri*1000,undefined,0);
    number("se","Added ramp","mV/us",s.v.Se/1000);
    number("td","Trip to switch off","ns",s.v.td*1e9,undefined,0);
    return list;
  }
  const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const valid=(s:string)=>numeric.test(s)&&Number.isFinite(+s)&&Math.abs(+s)<=1e15;
  export function check(f:Field,raw:string,tolerance:number){
    const v=raw.trim();
    if(!v)return {status:"unknown",text:"—"};
    if(f.choices)return !f.choices.includes(v)?{status:"invalid",text:"Invalid"}:
      v===f.target?{status:"near",text:"Same"}:{status:"far",text:"Differs"};
    if(!valid(v)||+v<(f.min??-Infinity)||+v>(f.max??Infinity)||f.id==="fs"&&+v===0)
      return {status:"invalid",text:"Invalid"};
    const goal=+f.target,delta=+v-goal,percent=goal===0?null:100*delta/Math.abs(goal);
    const signed=(n:number)=>n===0?"0":(n>0?"+":"−")+Number(Math.abs(n).toPrecision(3));
    const text=percent===null?signed(delta)+" "+f.unit:signed(percent)+"%";
    return {status:Math.abs(delta)<=Math.abs(goal)*tolerance/100+1e-12?"near":"far",text};
  }
  // Tagged summaries: row order may change. Measurements are the only trusted inputs;
  // reference numbers and comparisons are always regenerated for the active model.
  const head="parameter,unit,observed,studio,delta,status";
  export const tolerances=["0.5","1","2","5","10"];
  export function sheet(meta:Observed,fields:Field[],values:Observed,tolerance:number,model:string) {
    const rows=Object.entries(meta).map(([key,value])=>[key,"id",value,"","",""]);
    rows.push(["reference","id","",model,"",""],["tolerance","%","",String(tolerance),"",""]);
    for(const f of fields){
      const value=(values[f.id]||"").trim(),r=check(f,value,tolerance);
      if(r.status==="invalid")throw Error("Correct "+f.label+" first.");
      const delta=value&&!f.choices?fmt(+value-Number(f.target)):"";
      rows.push([f.id,f.unit,value,fmt(f.target),delta,r.status]);
    }
    return head+"\r\n"+rows.map(r=>r.join(",")).join("\r\n")+"\r\n";
  }
  const cells=(s:string,delimiter:string)=>s.split(delimiter).map(v=>v.trim().replace(/^"([^"]*)"$/,"$1").trim());
  export function summary(text:string,meta:Observed,fields:Field[]) {
    const lines=text.trim().split(/\r\n?|\n/),first=lines.shift()||"",delim=first.includes("\t")?"\t":first.includes(";")?";":",";
    if(cells(first,delim).join(",")!==head)throw Error("Choose the POP template and keep its six header columns.");
    const found=new Set<string>(),out:Observed={};
    let reference="",tolerance="";
    for(const line of lines){
      if(!line.trim())continue;
      const row=cells(line,delim),[id="",unit="",raw=""]=row;
      if(row.length!==6||found.has(id))throw Error("Duplicate field or wrong column count in the POP file.");
      found.add(id);
      if(Object.hasOwnProperty.call(meta,id)){
        if(unit!=="id"||raw!==meta[id])throw Error("Different "+id+". Download the template for the active circuit.");
        continue;
      }
      if(id==="reference"){
        reference=row[3]||"";
        if(unit!=="id"||raw||!["V2","nominal"].includes(reference))throw Error("Invalid POP reference. Keep nominal or V2 in the studio column.");
        continue;
      }
      if(id==="tolerance"){
        tolerance=row[3]||"";
        if(unit!=="%"||raw||!tolerances.includes(tolerance))throw Error("Invalid POP tolerance. Keep the saved percentage in the studio column.");
        continue;
      }
      const f=fields.find(q=>q.id===id);
      if(!f||f.unit!==unit)throw Error("Unexpected POP field or unit. Use the matching template.");
      if(!raw)continue;
      const v=f.choices?.find(s=>s.toLowerCase()===raw.toLowerCase())||raw;
      if(check(f,v,0).status==="invalid")throw Error("Check "+f.label+" in the observed column.");
      out[id]=v;
    }
    if(Object.keys(meta).some(k=>!found.has(k)))throw Error("Missing circuit identity. Keep the template metadata.");
    if(!Object.keys(out).length)throw Error("No observations. Fill the observed column first.");
    if(!reference||!tolerance)throw Error("Missing POP reference or tolerance. Keep both rows in the saved check.");
    return {out,estimate:reference==="V2",tolerance};
  }
  export function sampleNames(fields:Field[]){
    return Array.from(new Set(fields.flatMap(f=>f.sample?[f.sample]:[])));
  }
  // Time samples may be nonuniform and can share an edge timestamp.
  // Require explicit units and full periods, never infer these from an AC file.
  export function capture(text:string,fields:Field[],periods:number,nph:number) {
    if(!Number.isInteger(periods)||periods<1||periods>10000)throw Error("Enter 1 to 10,000 full periods.");
    const lines=text.trim().split(/\r\n?|\n/),first=lines.shift()||"",delim=first.includes("\t")?"\t":first.includes(";")?";":",";
    const names=cells(first,delim),validNames=sampleNames(fields);
    if(names.length<2||names[0]!=="time_s"||names.slice(1).some(q=>!validNames.includes(q))||new Set(names).size!==names.length)
      throw Error("Use time_s first, then one or more of the listed channels, once each.");
    const cols:number[][]=names.map(()=>[]);
    for(const line of lines){
      if(!line.trim())continue;
      const row=cells(line,delim);
      if(row.length!==names.length||!row.every(valid))throw Error("Check numeric samples and column count on line "+(cols[0]!.length+2)+".");
      row.forEach((v,k)=>cols[k]!.push(+v));
    }
    const t=cols[0]!,span=t[t.length-1]!-t[0]!;
    if(t.length<3||!(span>0))throw Error("Include at least three time samples over a full period.");
    const out:Observed={fs:fmt(periods*nph/(span*1000))};
    for(const f of fields){
      if(!f.sample)continue;
      const y=cols[names.indexOf(f.sample)];
      if(!y)continue;
      const r=stats(t,y);
      out[f.id]=fmt(f.id.startsWith("pp")?r.ripple:r.mean);
    }
    for(const f of fields)if(check(f,out[f.id]||"",0).status==="invalid")
      throw Error("Check the polarity, time scale or units for "+f.label+".");
    return {out,points:t.length};
  }
  export async function read(file:Blob) {
    if(file.size>4_000_000)throw Error("Use a file smaller than 4 MB.");
    const bytes=new Uint8Array(await file.arrayBuffer());
    const encoding=bytes[0]===255&&bytes[1]===254?"utf-16le":bytes[0]===254&&bytes[1]===255?"utf-16be":"utf-8";
    return new TextDecoder(encoding).decode(bytes);
  }
}
