// Typed analysis lifecycle. The existing model implements the circuit equations.
namespace Studio {
  export interface OperatingPoint {
    c?:{Qp?:number;Vc:number}; warnings?:unknown; error?:string;
  }
  export interface Values {
    lo?:OperatingPoint;hi?:OperatingPoint;opError?:string;err?:string|null;why?:string;
    keys?:string[];warnings?:unknown;w?:unknown;
  }
  type Protection={high:number;peak?:number;count?:[number,number];name?:string};
  interface CornerJob { kind:string;v:Fitted;limits:Protection;Vgs:number[];Ios:number[] }
  interface Corners {map:Plot[][];rate:unknown;dips:Bag[]}
  export interface Domain {
    collect<T>(action:()=>T):{value:T;warnings:unknown};
    build(kind:string,v:Fitted,bias:Bias):OperatingPoint;
    view(r:Values):unknown;
    limitsOf(v:Fitted):Protection;
    badValues(v:Fitted):string[];
    inText(key:string):string;
    explain(reason:string,v:Fitted,bias:Bias):string;
  }
  export interface Editor {
    run(task:"verify",job:CornerJob,lane:string,report:(progress:number,part:Corners)=>void):Promise<Corners>;
    corners:Corners|null; cornerState:"pending"|"complete"|"failed"|"unavailable";
    cornerError:string; limits:()=>Protection;
    fill:(d:Inputs,r:Values,pt?:Bias)=>Values;
    look:(bias:Partial<Bias>,mode?:"continuous"|"transaction")=>void; keyNow:()=>string;exact:()=>void;
  }
  const describeError=(e:unknown)=>e instanceof Error?e.message:String(e);
  export function installAnalysis(u:Editor,p:Domain):void {
    const s=u.S;
    u.version=0;u.corners=null;u.cornerState="unavailable";
    u.X=null;u.Xold=false;u.cornerError="";
    u.compute=whole=>{
      u.W.xb=null;u.W.calcKey="";u.W.basestate="";
      const d=s.design,r:Values={v:null,err:null};u.R=r;u.version++;
      if(!d)return;
      if(u.X&&u.X.kind!==d.kind)u.X=null;
      const report=p.collect(()=>{
        try{Object.assign(r,p.values(d));}
        catch(e){r.err=describeError(e);}
      });
      const v=r.v;
      if(v){
        if(d.lib?.clock&&v.ck!==d.lib.clock){
          d.lib={...d.lib,clock:v.ck};
          u.say(v.N+" phases need an external clock. Selected "+v.ck+".");
        }
        if(d.fixed)d.own=p.fixed(d,r).own;
        const bad=p.badValues(v).filter(k=>r.keys?.includes(k)||k==="wI"||k==="wzc");
        if(!s.pt||whole)s.pt={Vg:v.Vg1,Io:v.Io};
        const pt=s.pt;
        pt.Vg=Math.min(Math.max(pt.Vg,v.Vg1),v.Vg2);
        pt.Io=Math.min(Math.max(pt.Io,Math.min(v.Iom,v.Io)),v.Io);
        if(bad.length)r.err=r.why?p.explain(r.why,v,{Vg:v.Vg1,Io:v.Io}):
          "The recipe finds no value for "+bad.map(p.inText).slice(0,3).join(", ");
        u.fill(d,r,pt);
        if(!r.err&&r.op?.error)r.opError=r.op.error;
      }
      r.warnings=report.warnings;u.exact();
    };
    u.fill=(d,r,pt)=>{
      const v=r.v;if(!v)return r;
      function evaluate(bias:Bias,values:Fitted):OperatingPoint {
        try{
          const evaluation=p.collect(()=>p.build(d.kind,values,bias));
          return Object.assign(evaluation.value,{warnings:evaluation.warnings});
        }catch(e){return {error:p.explain(describeError(e),values,bias)};}
      }
      r.lo=evaluate({Vg:v.Vg1,Io:v.Io},v);r.hi=evaluate({Vg:v.Vg2,Io:v.Io},v);
      r.op=pt?evaluate(pt,v):r.lo;
      r.w=p.view(r);return r;
    };
    u.look=(pt,mode)=>{
      if(!s.pt)return;
      const next={...s.pt},v=u.R.v;
      if(Number.isFinite(pt.Vg))next.Vg=pt.Vg!;
      if(Number.isFinite(pt.Io))next.Io=pt.Io!;
      if(v){
        next.Vg=Math.min(Math.max(next.Vg,v.Vg1),v.Vg2);
        next.Io=Math.min(Math.max(next.Io,Math.min(v.Iom,v.Io)),v.Io);
      }
      if(next.Vg===s.pt.Vg&&next.Io===s.pt.Io)return;
      if(mode!=="transaction")u.rememberBias(next,mode==="continuous");
      u.was=null;
      s.pt=next;
      u.compute();u.refresh();
    };
    u.limits=()=>{
      const r=u.R;
      if(r.v?.ic)return p.limitsOf(r.v);
      const custom=s.design?.extra.limits;
      if(record(custom)&&typeof custom.high==="number")return { ...custom,high:custom.high };
      return {high:1.3*Math.max(r.lo?.c?.Vc??0,r.hi?.c?.Vc??0)};
    };
    u.keyNow=()=>s.design?JSON.stringify([u.idOf(s.design),s.pt]):"";
    u.ready=()=>!!u.X&&!u.Xold&&!u.X.error&&u.X.key===u.keyNow();
    let pointTimer=0,sideTimer=0,sideKey="",sideSequence=0;
    function invalidate(){
      clearTimeout(sideTimer);u.stop("side");sideSequence++;sideKey="";
      u.corners=null;u.cornerState="unavailable";u.cornerError="";
    }
    function scheduleCorners(d:Inputs,v:Fitted){
      const limits=u.limits(),key=JSON.stringify([u.idOf(d),limits]);
      // Bias changes can share the same range analysis. Limit changes cannot.
      if(key===sideKey&&(u.cornerState==="complete"||u.cornerState==="pending"))return;
      invalidate();
      const seq=sideSequence;
      sideKey=key;u.cornerState="pending";
      const job:CornerJob={kind:d.kind,v,limits,Vgs:[...new Set([v.Vg1,v.Vg2])],Ios:[...new Set([Math.min(v.Iom,v.Io),v.Io])]};
      const accept=(r:Corners,state:"pending"|"complete")=>{
        if(seq!==sideSequence||sideKey!==key||!r)return;
        u.corners={map:r.map,rate:r.rate,dips:r.dips.slice()};
        u.cornerState=state;u.refresh(false,true);
      };
      sideTimer=window.setTimeout(async()=>{
        try{accept(await u.run("verify",job,"side",(_,part)=>accept(part,"pending")),"complete");}
        catch(e){
          if(seq!==sideSequence)return;
          u.corners=null;u.cornerState="failed";u.cornerError=describeError(e);u.refresh(false,true);
        }
      },450);
    }
    u.exact=()=>{
      clearTimeout(pointTimer);
      const d=s.design,r=u.R,v=r.v,version=u.version,bias=s.pt;
      const key=u.keyNow();
      u.Xold=true;
      if(!d||!v||!bias||!(r.lo?.c||r.hi?.c||r.op?.c)){
        u.stop("quick");invalidate();
        u.X=d&&v?{error:r.op?.error??r.err??"No operating point",kind:d.kind,key}:null;
        u.Xold=false;return;
      }
      if(!r.op?.c){
        u.stop("quick");u.X={error:r.op?.error??"No operating point",kind:d.kind,key};u.Xold=false;
      }else{
        const job={kind:d.kind,v,pt:{...bias}};
        pointTimer=window.setTimeout(async()=>{
          let result:Plot;
          try{result=await u.run("point",job,"quick");}
          catch(e){
            if(describeError(e)==="replaced")return;
            result={error:p.explain(describeError(e),v,job.pt)};
          }
          if(version!==u.version||key!==u.keyNow())return;
          u.X={...result,kind:job.kind,key};u.Xold=false;u.refresh(false,true);
        },60);
      }
      scheduleCorners(d,v);
    };
  }
}
