// Project format 2. The original engine owns all domain-specific validation and derivation.
// Status and calculated curves are intentionally recomputed on every reopen.
namespace Studio {
  export type Bias = { Vg:number; Io:number };
  export type Bag = Record<string,unknown>;
  export type Chips = {controller:string;driver:string;fet:string;clock?:string};
  export interface Inputs {
    kind:string;
    name:string;
    spec:Record<string,number>;
    own:Bag;
    format:number;
    extra:Bag & {filter?:Bag;step?:Bag;spreads?:Bag};
    parts:Record<string,string|null>;
    lib?:Chips;
    bank?:string;
    fixed?:{mine:string[];filter:string[]};
    unit?:{back?:Inputs};
  }
  export type Settings = Record<string,string>;
  export type View = { page:string; part:string; tab:string; scopeBack?:string; channels?:string[]; cut:string; eq:boolean; depth:string; compare:boolean; level:string; sim:Settings };
  export type Project = {app:"Converter Studio"; format:2; engine:string; revision:string; design:Inputs;
    baseline:Inputs; at:Bias|null; view:View; fitted:Record<string,string|number|boolean>};
  export const release = "1.0.0-preview.10";
  // This release includes copper and inline shunt resistance in the buck state equations.
  export const engine = "1.0.0-preview.3";
  const sim:Record<string,string[]>={plane:["divider","command"],phase:["studio","raw"],cap:["native","discrete"],
      sweep:["half","wide"],reset:["pair","equiv"],sense:["native","discrete"]};
  export const pages=["workbench","need","stage","real","current","diagram","plant","voltage","impedance","map","step","filter","worst","stress","report"];
  export const record=(v:unknown): v is Record<string,unknown>=>!!v && typeof v==="object" && !Array.isArray(v);
  const pick=(v:unknown,list:string[])=>typeof v==="string"&&list.includes(v)?v:list[0]!;
  export const isBias=(v:unknown):v is Bias=>record(v)&&Number.isFinite(v.Vg)&&Number.isFinite(v.Io)&&Number(v.Vg)>0&&Number(v.Io)>=0;
  export function view(data:unknown):View{
    const x=record(data)?data:{},prefs=record(x.sim)?x.sim:{};
    const channels=savedChannels(x.channels);
    const back=pick(x.scopeBack,["step","control","z","wave","parts","learn","changes"]);
    const cut=pick(x.cut,["Tv","Tm","Tdivider"]);
    const settings=Object.fromEntries(Object.entries(sim).map(([key,choices])=>[key,pick(prefs[key],choices)]));
    // Keep the field optional so historical 50-point settings round-trip unchanged.
    if(prefs.density!==undefined)settings.density=pick(prefs.density,["50","200","500","1000"]);
    if(cut!=="Tv")settings.plane=cut==="Tm"?"command":"divider";
    return {page:pick(x.page,pages),part:typeof x.part==="string"&&/^[a-zA-Z0-9_+. -]{1,60}$/.test(x.part)?x.part:"C",
      tab:pick(x.tab,["Tv","control","z","step","wave","parts","learn","changes","scope"]),...(channels.length?{channels}:{}),
      ...(x.tab==="scope"&&back!=="step"?{scopeBack:back}:{}),cut,eq:x.eq===true,
      compare:x.compare!==false,depth:pick(x.depth,["guided","designer","expert"]),
      level:pick(x.level,["auto","model","reference","built","caps","chips","startup"]),
      sim:settings};
  }
  function source(d:Inputs):Inputs{
    const {unit:ignored,...plain}=d;
    return JSON.parse(JSON.stringify(plain)) as Inputs;
  }
  // Short stable display label only. Solver readiness always compares the full input key.
  export function revision(d:Inputs,at:Bias|null):string{
    // A legacy trace can no longer validate the changed series power path.
    const series=d.kind!=="buck"&&(d.own.side==="winding"||d.own.side==="inductor");
    const electrical=source(d);if(electrical.extra)delete electrical.extra.psa;
    const s=JSON.stringify([series?"1.0.0-preview.8":engine,electrical,at],(_k,v:unknown)=>record(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    let n=2166136261;
    for(let j=0;j<s.length;j++) n=Math.imul(n^s.charCodeAt(j),16777619);
    return (n>>>0).toString(16).padStart(8,"0").toUpperCase();
  }
  export function capture(d:Inputs,b:Inputs,at:Bias|null,v:Record<string,unknown>|null,state:unknown):Project {
    const fitted:Project["fitted"]={};
    if(v)for(const [key,val] of Object.entries(v)){
      if(typeof val==="string"||typeof val==="boolean"||(typeof val==="number"&&Number.isFinite(val)))fitted[key]=val;
    }
    return {app:"Converter Studio",format:2,engine,revision:revision(d,at),design:source(d),baseline:source(b||d),
      at:at&&isBias(at)?{Vg:at.Vg,Io:at.Io}:null,view:view(state),fitted};
  }
  export type Parsed = {design:Inputs;bad:string[][]} | {fail:string};
  export function decode(x:unknown,read:(obj:unknown)=>Parsed) {
    if(!record(x)||x.app!=="Converter Studio"||x.format!==2)return {fail:"Unrecognized project version."} as const;
    const current=read(x.design),base=read(x.baseline);
    if("fail" in current||"fail" in base||current.bad.length||base.bad.length)
      return {fail:"The project contains unsupported design or baseline values. Your open design has been kept."} as const;
    if(current.design.kind!==base.design.kind)return {fail:"The baseline uses a different topology."} as const;
    if(x.at!==null&&!isBias(x.at))return {fail:"The saved operating point is invalid."} as const;
    const bias=x.at&&{Vg:x.at.Vg,Io:x.at.Io};
    const settings=view(x.view);
    if(record(x.view)){
      if(x.view.level!==undefined&&x.view.level!==settings.level)
        return {fail:"Unsupported SIMPLIS circuit setting. The project was not opened."} as const;
      if(x.view.sim!==undefined && (!record(x.view.sim)||Object.entries(x.view.sim).some(([k,v])=>settings.sim[k]!==v)))
        return {fail:"Unsupported SIMPLIS export settings. Check the project version."} as const;
    }
    if(x.engine!==engine && current.design.lib && settings.level==="model") settings.level="auto";
    const warn=x.engine!==engine?"Recalculated with the current engine. Buck designs now include inline shunt loss. Check per-phase DCR and the SIMPLIS circuit selection.":
      revision(current.design,bias)!==x.revision?(current.design.kind!=="buck"&&["winding","inductor"].includes(String(current.design.own.side))?
         "Recalculated the power path. Winding sensing uses Rwi as the copper resistance. For an inline shunt, enter copper alone in RL. Studio adds Rsh.":current.design.fixed?
         "Check the recalculated design. Held capacitor totals now follow the individual parts.":
         "The inputs have changed since this file was created. Check the recalculated design."):"";
    return {current:current.design,baseline:base.design,at:bias,view:settings,warn} as const;
  }
}
