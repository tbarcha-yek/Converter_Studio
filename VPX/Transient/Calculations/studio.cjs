'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const app=process.env.STUDIO_HTML||path.join(__dirname,'../../Studio/Converter_Studio_13_10.html');
// Omit two unused display curves computed after the transient integration.
const html=fs.readFileSync(app,'utf8').replace('linear.exact = safe(() => ts.map','linear.exact = false && safe(() => ts.map').replace('linear.pocket = safe(() => ts.map','linear.pocket = false && safe(() => ts.map').replace('if (job.curves === false) return out;', 'if (job.curves === false) {out.wave=period(c,e,opt.cpl,job.v);return out;}').replace('const peaks = out.stable ? P.peaksOf(e, x.fx) : [];','const peaks = out.stable && job.curves!==false ? P.peaksOf(e, x.fx) : [];').replace('depth>=14 || extra>=176000','depth>=18 || extra>=1200000')
 .replace('thin: cycles > 1500 ? 16 : cycles > 400 ? 2 : 1, dense: pre','thin: cycles > 1500 ? 16 : cycles > 640 ? 2 : 1, dense: pre')
 .replace('refine: capture && cycles<=400 ?', 'refine: capture && cycles<=640 ?')
 .replace('refinementLimited:!!w.refinementLimited||cycles>400','refinementLimited:!!w.refinementLimited||cycles>640'),ctx=vm.createContext({Math,Number,Array,ArrayBuffer,Float64Array,Object,Map,Set,Error,JSON,Float32Array,Int32Array,Uint8Array,console,TextEncoder,TextDecoder,structuredClone,performance,setTimeout,clearTimeout});
ctx.self=ctx;vm.runInContext('const {Math,Number,Array,ArrayBuffer,Float64Array,Object,Map,Set,Error,JSON,Float32Array,Int32Array,Uint8Array,isFinite,parseFloat,parseInt}=globalThis',ctx);
let setup=true;
for(const [,tag,s] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
  if(s.includes("/* refs.js")) setup=false;
  if(!tag.includes('application/json')&&((setup&&s.trim().startsWith("/*"))||s.includes('// Typed analysis lifecycle.')||tag.includes('id="'))) vm.runInContext(s,ctx);
}
function extract(start,end){let i=html.indexOf(start),j=html.indexOf(end,i);assert(i!==-1&&j>i);return html.slice(i,j)}
const P=ctx.PCM,T=ctx.Studio,A=P.controller126;
const U=vm.runInContext('(function(p){const UI={S:{},W:{}},u=UI;'+extract('  UI.SLOTS = {','  // ---------------------------------------------------------------- the background worker')+extract('        u.fresh = (','        u.example = ex => {')+' return UI;})(PCM)',ctx);
U.circuit=T.circuitService(P);U.readDesign=T.designReader(U,P);
const doExport=vm.runInContext('(function(d,v,pt,pref,level,view,X,op,step){const kind=d.kind,P=PCM,resetPick=false,simPick={value:level,isConnected:true},UI={S:{design:d,pt},R:{v,op},ready:()=>true,X,simExport:pref,W:{cut:view}},U=UI;'+extract(" U.exportModels=()=>{"," U.updatePorts=()=>{")+extract("    const activePair=level=>","    const recipe=setting(")+extract("    UI.netlist = (level,stepOnly=false) => {","    const simName=")+extract("    UI.sheet=(level,stepOnly=false)=>","    function compile(level=simPick.value")+'return UI.sheet(level,step)})',ctx);
function gen(cfg){
const {name,N,Io,L,RL,Fs=250000,Vg=6,Vg1=5.7,Vg2=6.3,Iom=0,dI=Io/2,dV=.03*cfg.Vo,dR=.01*cfg.Vo,fx=25000,tI=1e-6,Cone,Rone,nC=1,Lone=0,Rtop,Rbot,RSC,Css,CS,CP,RS,Vref=.5975,gmPS=8.35,gmEA=.001672,td=0,tb=0,minOn=320e-9,minOff=216e-9,limitA=5,sync=true}=cfg;
const Vo=Rtop?Vref*(1+Rtop/Rbot):cfg.Vo, Ri=1/gmPS, SC=cfg.SC??428e6/(RSC/1e3+20245/(Fs/1e3)+51.1), Se=SC*Ri;
const spec={Vg1,Vg2,Vo,Io,Iom,Fs,dI,dV,dR,...cfg.spec};
const own={N,L,RL,rect:"sr",side:"primary",two:false,Ri,Se,td,tb,Dmax:1-Fs*minOff,C1:CS,C2:CP,R2:RS,Vref,gm:N*gmEA,amp:"gm",kd:1,fx,tI,nC,Cone,Rone,Lone,ncer:0,cpl:0,Rdv:Rtop?Rtop+Rbot:10000,...cfg.own};
for(const [k,v] of Object.entries({...spec,...own}))if(v==null||typeof v==='number'&&!Number.isFinite(v))throw Error('Bad input '+k);
let d=U.fresh('buck',spec,own,name??'VPX PCM · equivalent '+N+' phase',null,'own');
d.extra={step:{mode:'down',edge:'clock',rate:spec.dI/tI},...cfg.extra};
const init=U.circuit.resolve(d);assert(init.v,init.error||init.why||'no circuit');
const {v:v0}=init;
const controller={...A.seed(d,v0),name:'VPX PCM · equivalent '+N+' phase',phases:'set',N,minOn,minOff,limitMode:'peak',limitA,...(Css?{soft:'charge',softC:Css,softI:N*2.28e-6}:{}),...(sync?{clock:'sync',syncHz:4*Fs,divider:4,syncLo:4e5,syncHi:4e6}:{}),...(RSC&&cfg.SC==null?{ramp:'fromR',Rslp:RSC,rampEq:'428000/('+gmPS+'*(R+20245/F+51.1))'}:{}),...cfg.controller};
d=A.apply(d,v0,controller);Object.assign(d.parts,{controller:'TPS7H4104-SP · generic equivalent',switches:'Integrated MOSFETs · ideal channels',driver:'Integrated · ideal timing',sense:'Internal · effective gain from gmPS',...cfg.parts});
const pt={Vg,Io,...cfg.at};
const {v}=U.circuit.resolve(d);assert(v);assert(A.matches(v,d.extra.controller121));
const view={page:"workbench",part:"controller",tab:"Tv",cut:"Tv",level:"model",...cfg.view};
const file=T.capture(d,d,pt,v,view);const read=U.readDesign(file.design);assert(!read.fail,read.fail);assert.deepEqual(Array.from(read.bad),[]);
const restored=T.decode(JSON.parse(JSON.stringify(file)),U.readDesign);assert(!restored.fail,restored.fail);assert.equal(restored.warn,'');assert.equal(T.revision(restored.current,pt),file.revision);
const job={kind:'buck',v,pt,curves:!cfg.brief};const X=P.TASKS.point(job);const O=P.build('buck',v,pt);
const {wave}=X;
const info={name:d.name,revision:file.revision,release:T.release,Vo:v.Vo,Io:v.Io,Fs:v.Fs,N:v.N,Ri:v.Ri,Se:v.Se,SC:v.Se/v.Ri,gm:v.gm,C:v.C,Rc:v.Rc,R2:v.R2,C1:v.C1,C2:v.C2,Vref:v.Vref,Rdv:v.Rdv,Vc:X.Vc,D:X.D,fx:X.fx,pm:X.pm,gmDB:X.gm,stable:X.stable,radius:X.radius,Ipk:O.c.Ipk,dIL:v.dIL,vrip:v.vrip,ripple:wave&&Math.max(...wave.vo)-Math.min(...wave.vo),screen:A.describe(d,v,pt,X).checks,problem:X.problem};
const sheet=(step=false)=>doExport(d,v,pt,file.view.sim,file.view.level,file.view.cut,X,O,step);
return {file,d,pt,v,X,O,info,job,sheet};
}
module.exports={gen,U,T,P,A};
if(require.main===module){
const [src,dest='.',...flags]=process.argv.slice(2);const configs=JSON.parse(fs.readFileSync(src,'utf8'));
fs.mkdirSync(dest,{recursive:true});
for(const cfg of Array.isArray(configs)?configs:[configs]){
  const {file,info,sheet}=gen(cfg);const base=path.join(dest,cfg.id||'TPS_'+cfg.N+'P_'+cfg.Vo);
  fs.writeFileSync(base+'.cstudio',JSON.stringify(file,null,2)+'\n');
  if(flags.includes('--sheet')){const s=sheet(false);fs.writeFileSync(base+'_equivalent.sxsch',s.text);fs.writeFileSync(base+'_equivalent.net',s.K.text)}
  console.log(JSON.stringify(info));
}
}
