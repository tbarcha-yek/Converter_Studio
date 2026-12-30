// Only allow project fields used by the model. Preserve the distinction between
// legacy imports with user-reviewed substitutions and complete version-2 projects.
namespace Studio {
  export interface Domain {
    trimHeldDerived(d:Inputs):void;
  }
  const labels:Record<string,string>={pre:"Prescaler",rect:"Rectifiers",amp:"Error amplifier",side:"Current sensing",
    fb:"Feedback",mode:"Conduction",two:"Second filter stage",doubler:"Current doubler",mst:"MASTER pin of the clock generator",
    Tmax:"Hottest surroundings",clock:"Clock",lib:"Chips",bank:"Output capacitor",limits:"Controller limits",temp:"Worst-case temperature"};
  const filterKeys=["Pmax","dVg","Cg","Rcg","Ibus","Lg","RLg","Lbus","Cdg","Rdg"];
  const positive=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0;
  const choice=(q:unknown,list:string[])=>typeof q==="string"&&list.includes(q);
  const settings:Record<string,(q:unknown)=>boolean>={
    mode:q=>choice(q,["up","down","line"]),edge:q=>choice(q,["late","clock"]),rate:positive,lim:positive,dVg:positive
  };
  function parseChips(q:unknown):Chips|null {
    if(!record(q))return null;
    const {controller,driver,fet}=q;
    return typeof controller==="string"&&typeof driver==="string"&&typeof fet==="string"?
      {controller,driver,fet}:null;
  }
  function validPair(q:unknown):boolean {
    return Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)&&q[0]>0&&q[0]<=1&&q[1]>=1&&q[1]<1e3;
  }
  function validCount(q:unknown):boolean {
    return Array.isArray(q)&&q.length===2&&q.every(t=>Number.isSafeInteger(t)&&t>0)&&q[0]<=q[1];
  }
  function asNames(q:unknown):q is string[]{ return Array.isArray(q)&&q.every(k=>typeof k==="string"); }
  function readInputs(x:unknown,U:Editor,P:Domain):Parsed {
    if(!record(x)||typeof x.kind!=="string"||!hasOwn(P.KIND,x.kind))
      return {fail:"Choose a Converter Studio project with a recognized topology."};
    if(x.format!=null&&x.format!==U.FORMAT)
      return {fail:"Unsupported design format. This release reads format 1 inputs and format 2 projects."};
    const d=U.fresh(x.kind),bad:string[][]=[];
    const symbol=(k:string)=>hasOwn(P.SYM,k)?P.SYM[k]:undefined;
    const display=(k:string,v:unknown)=>v===undefined?"–":typeof v==="number"?
      P.show(v,symbol(k)?.[1]??""):(JSON.stringify(v)??"").slice(0,60);
    const issue=(k:string,v:unknown,why:string,fallback="nothing")=>{
      const field=hasOwn(labels,k)?labels[k]!:symbol(k)?.[2]??"“"+k.slice(0,40)+"”";
      bad.push([field,display(k,v),why,fallback]);
    };
    function group(parent:Bag,k:string):Bag {
      const q=parent[k];
      if(q==null)return {};
      if(record(q))return q;
      issue(k,q,"Expected a group of settings.");
      return {};
    }
    const invalidNumber=(k:string,n:unknown)=>typeof n!=="number"||!Number.isFinite(n)?"Expected a finite number.":P.refuse(k,n);
    const recipe="the recipe";
    if(x.lib!=null){
      const lib=parseChips(x.lib);
      if(lib&&P.chipsOf(lib,x.kind)){
        d.lib=lib;
        if(record(x.lib)&&x.lib.clock!=null){
          const c=x.lib.clock;
          if(typeof c==="string"&&P.clocksOf(lib.controller,1).some(q=>q[0]===c))lib.clock=c;
          else issue("clock",c,"Unknown clock.","default clock");
        }
      } else issue("lib",x.lib,"Parts missing or incompatible with this converter.","generic parts");
    }
    if(x.bank!=null){
      if(typeof x.bank==="string"&&P.bankOf({kind:x.kind,bank:x.bank}))d.bank=x.bank;
      else issue("bank",x.bank,"Unknown capacitor selection.","equivalent bank");
    }
    for(const k of Object.keys(x))if(!["app","format","name","kind","spec","own","extra","parts","lib","bank","fixed"].includes(k))
      issue(k,x[k],"Unknown design field.");
    if(x.name!=null){
      if(typeof x.name!=="string"||!x.name.trim())issue("name",x.name,"Expected a design name.",d.name);
      else {
        d.name=x.name.slice(0,80);
        if(x.name.length>80)issue("name",x.name,"Name exceeds 80 characters.","first 80 characters");
      }
    }
    const spec=group(x,"spec"),own=group(x,"own"),extra=group(x,"extra");
    for(const [k,v] of Object.entries(spec)){
      const required=P.SPEC.includes(k),why=required?invalidNumber(k,v):"Unknown requirement.";
      if(why)issue(k,v,why,required?display(k,d.spec[k]):"nothing");
      else if(typeof v==="number")d.spec[k]=v;
    }
    for(const k of P.SPEC)if(!hasOwn(spec,k))issue(k,undefined,"Missing requirement.",display(k,d.spec[k]));
    for(const [k,v] of Object.entries(own)){
      if(v===null||["Rosc2","Rslp2"].includes(k))continue;
      const why=hasOwn(P.CHOICES,k)?(P.choicesOf(d.kind,k).includes(v)?null:"Unavailable choice."):
        hasOwn(P.SYM,k)?invalidNumber(k,v):"Unknown parameter.";
      if(why)issue(k,v,why,recipe);
      else d.own[k]=v;
    }
    const held=x.fixed;
    if(held!=null){
      if(record(held)&&asNames(held.mine)&&asNames(held.filter)){
        d.fixed={mine:held.mine.slice(),filter:held.filter.slice()};
        // Recompute bank equivalents and fitted targets from the saved hardware
        // and manual inputs, including for the comparison baseline.
        P.trimHeldDerived(d);
      }else issue("fixed",held,"Invalid list of held values.");
    }
    for(const [k,v] of Object.entries(extra)){
      if(k==="coils")d.extra.coils=copy(v);
      else if(k==="psa"){
        if(validStress(v))d.extra.psa=copy(v);
        else issue(k,v,"Invalid stress settings.","design defaults");
      }else if(k==="wca"){
        if(validProfile(v,P.SYM))d.extra.wca=copy(v);
        else issue(k,v,"Invalid resistor, temperature or EOL settings.","design defaults");
      }else if(k==="impedance"){
        const z=U.readImpedance(v);
        if(z)d.extra.impedance=z;
        else issue(k,v,"Invalid impedance settings.","design defaults");
      }else if(k==="temp"){
        if(choice(v,["cold","hot"]))d.extra.temp=v;
        else if(v!==null)issue(k,v,"Invalid temperature selection.","worst for each part");
      }else if(k==="limits"){
        if(record(v)&&positive(v.high)&&(v.peak==null||positive(v.peak))&&(v.count==null||validCount(v.count)))
          d.extra.limits={high:v.high,peak:v.peak,count:v.count,name:typeof v.name==="string"?v.name.slice(0,40):undefined};
        else issue(k,v,"Invalid current-limit settings.","default limits");
      }else if(!["filter","spreads","step"].includes(k))issue(k,v,"Unknown setting.");
    }
    for(const [k,v] of Object.entries(group(extra,"filter"))){
      const why=filterKeys.includes(k)?invalidNumber(k,v):"Unknown input-filter setting.";
      if(why)issue(k,v,why,recipe);
      else (d.extra.filter??={})[k]=v;
    }
    for(const [k,v] of Object.entries(group(extra,"spreads"))){
      if((hasOwn(P.SYM,k)||k==="kr")&&Array.isArray(v)&&v.length===2&&v.every(validPair))
        (d.extra.spreads??={})[k]=copy(v);
      else issue(k,v,"Expected two tolerance intervals containing 1.","default tolerances");
    }
    for(const [k,v] of Object.entries(group(extra,"step"))){
      if(hasOwn(settings,k)&&settings[k]!(v))(d.extra.step??={})[k]=v;
      else issue(k,v,"Invalid load-step setting.","default value");
    }
    for(const [k,v] of Object.entries(group(x,"parts"))){
      if(v===null)continue;
      if(!hasOwn(U.SLOTS,k))issue(k,v,"Unknown component slot.");
      else if(typeof v!=="string")issue(k,v,"Part numbers must be text.");
      else {
        d.parts[k]=v.slice(0,80);
        if(v.length>80)issue(k,v,"Part number exceeds 80 characters.","first 80 characters");
      }
    }
    // A fitted clock or part range can depend on other settings. Re-evaluate the
    // complete design after each removal so a single failure cannot mask the next.
    const fit=()=>{try{return P.values(d).v;}catch{return null;}};
    if(d.lib?.clock){
      const n=fit()?.N;
      if(n){
        const clock=P.clockIn(d.lib,n);
        if(clock!==d.lib.clock){
          issue("clock",d.lib.clock,n+" phases require another clock.",clock);
          delete d.lib.clock;
        }
      }
    }
    while(d.lib&&Object.keys(d.own).length){
      const v=fit();if(!v)break;
      let removed=false;
      for(const [k,val] of Object.entries(d.own)){
        if(typeof val!=="number")continue;
        const why=P.outside(k,val,v);
        if(!why)continue;
        issue(k,val,why,recipe);
        delete d.own[k];U.trackManual(d,[]);removed=true;break;
      }
      if(!removed)break;
    }
    if(!syncCoils(d))issue("coils",extra.coils,"Unknown inductor or inconsistent L/DCR.","numeric values");
    return {design:d,bad};
  }
  export function designReader(u:Editor,p:Domain) {
    return (x:unknown):Parsed=>{
      try{return readInputs(x,u,p);}
      catch{return {fail:"The design values could not be read. The current design is unchanged."};}
    };
  }
}
