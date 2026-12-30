// Run with Node from Source on a trusted build. These are periodic solver
// checks. No SIMPLIS execution, fitted calibration, or waveform mockups.
"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.resolve(__dirname,"../..");
const args=process.argv.slice(2);
const html=fs.readFileSync(args.find(a=>a!=="--extended")||path.join(root,"Converter_Studio.html"),"utf8");
const ctx=vm.createContext({console});ctx.self=ctx;
for(const [,script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
 if(script.includes("/* refs.js")) break;
 if(script.startsWith("/*")) vm.runInContext(script,ctx);
}
const P=ctx.PCM;
assert(P?.period&&P?.TASKS?.point);
const projects=fs.readdirSync(path.join(root,"examples")).filter(f=>f.endsWith(".cstudio")).map(f=>JSON.parse(fs.readFileSync(path.join(root,"examples",f),"utf8")));
const fixtures=P.EXAMPLES.map(design=>({design})).concat(projects);
for(const kind of Object.keys(P.KIND)){
 const cases=[{}];
 if(kind==="buck")cases.push({rect:"diode"},{side:"switch"},{side:"low"},{side:"winding"},{N:3,two:true},{N:2,cpl:.5,two:true},{N:1,rect:"diode",RL:.03,two:true});
 if(["bridge","psfb","pushpull"].includes(kind))cases.push({rect:"sr",doubler:true},{rect:"sr"});
 for(const own of cases) fixtures.push({design:{kind,spec:P.KIND[kind].spec,own}});
}
const real=projects.find(a=>a.design.own.N===4);
for(const N of [2,6]){
 const d=JSON.parse(JSON.stringify(real));
 Object.assign(d.design.own,{N});
 fixtures.push(d);
}
// Exact simultaneous transitions and a discontinuous buck at reduced load.
fixtures.push({design:{kind:"buck",spec:P.KIND.buck.spec,own:{N:2}},at:{Vg:10,Io:5}});
fixtures.push({design:{kind:"buck",spec:P.KIND.buck.spec,own:{rect:"diode"}},at:{Vg:12,Io:0.5}});
// --extended repeats every design at four high-line load points.
if(args.includes("--extended"))for(const {design} of fixtures.slice()){
 for (const load of [1,.75,.25,.1]){
   const {Vg2,Io}=design.spec;
   fixtures.push({design,at:{Vg:Vg2,Io:load*Io}});
 }
}
let channels=0,samples=0,intervals=0,checks=0;
const kinds=new Set();
let tag="";
function near(a,b,msg,limit=2e-7) {
 checks++;
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>limit)
  assert.fail(tag+" "+msg+" "+a+" vs "+b+" ± "+limit);
}
for(const {design,at} of fixtures){
 const {kind,id}=design,v=P.values(design).v,pt=at||{Vg:v.Vg1,Io:v.Io};
 tag=id||design.name||kind+JSON.stringify(design.own);
 const {c,comp,opt}=P.build(kind,v,pt),e=c.exact(comp,opt),w=P.period(c,e,opt.cpl,v),sig=w.probes;
 const {T,t}=w,raw=P.period(c,e,opt.cpl,null);
 const y=key=>{assert.ok(sig[key],tag+": missing "+key);return sig[key].y};
 const avg=q=>q.reduce((a,x,i)=>i?a+(x+q[i-1])*(t[i]-t[i-1])/(2*T):a,0);
 const main=w.v1?"v1":"vo",sg=kind==="buckboost"?-1:1,buck=kind==="buck";
 assert(!raw.probes);
 for(const key of ["vo","vc","cs","iL","v1","iLf","im","i","stress","gates","states"])
   assert.deepEqual(w[key],raw[key],tag+": solver values changed for "+key);
 assert(t.length>1&&t[0]===0&&t[t.length-1]===T);
 assert(t.slice(1).every((q,i)=>q>=t[i]));
 for(const [key,a] of Object.entries(sig)){
   assert(a.name&&a.y.length===t.length&&a.y.every(Number.isFinite),tag+" "+key+" samples");
   if(key==="vrb"){
     assert.equal(a.domain,"CT");
     assert.equal(a.isolated,true);
     assert(c.ct&&v.side==="ct");
     for(let j=0;j<t.length;j++)near(a.y[j],v.Ri*v.Nct*y("ib")[j],"raw CT burden",1e-9);
   }else assert(["primary","secondary","common"].includes(a.domain));
   if(key==="ib")assert(sig.vrb,tag+" burden current without voltage");
   assert(a.unit==="V"||a.unit==="A"&&a.direction);
   channels++;samples+=a.y.length;
 }
 for(const key of ["vc","cs","ramp","sum"])assert(sig[key].isolated);
 if(P.KIND[kind].iso)assert.notEqual(sig.vin.domain,kind==="flybuck"?sig.v2.domain:sig.vo.domain);
 near(avg(y("vo")),sg*pt.Io*c.R,"Vout",1e-4);
 near(avg(y("io")),pt.Io,"load current",1e-4);
 near(avg(y("icap")),0,"charge balance",1e-4);
 if(!(e instanceof P.BuckExact))near(avg(y("iin")),e.Iin(),"input current",3e-5);
 near(Math.max(...y("ramp")),Math.max(0,v.Se*c.Ts),"ramp peak",1e-8);
 for(const q of w.trips){
   const a=t.findIndex(x=>x>=q*(1-1e-14));
   assert(a>0&&t[a]>t[a-1]);
   const f=(q-t[a-1])/(t[a]-t[a-1]),res=i=>y("sum")[i]-y("vc")[i];
   near(res(a-1)+f*(res(a)-res(a-1)),0,"comparator at trip",1e-4);
 }
 let end=0;
 for(const q of w.intervals){
   near(q.t0,end,"coverage",1e-12*T);
   assert(q.t1>q.t0);
   for(const k of q.on) assert(sig["i"+k],tag+" interval "+k);
   end=q.t1;intervals++;
 }
 near(end,T,"complete span",1e-12*T);
 for(let j=0;j<t.length;j++){
   const x=key=>y(key)[j];
   near(x("vin"),pt.Vg,"supply");
   if(!v.cpl)near(x("io"),sg*x("vo")/c.R,"load law");
   if(w.iLf)near(x("iLf"),x("io")+x("icf")+(sig.idamp?x("idamp"):0),"filter KCL");
   const feed=kind==="flybuck"?x("ip"):c instanceof P.Boost||c instanceof P.Flyback?x("iD1"):x("iL");
   near(feed,x("icap")+(w.iLf?x("iLf"):x("io")),"rail KCL");
   if(sig.ic1)near(x("icap"),x("ic0")+x("ic1"),"split bank KCL");
   if(kind==="flybuck")near(x("iD2"),x("io2")+x("ic2aux"),"auxiliary KCL");
   if(kind==="boost")near(x("iin"),x("iL"),"boost input KCL");
   if(kind==="buckboost")near(x("iin"),x("iQ1"),"inverting input KCL");
   if(c instanceof P.Forward||c instanceof P.ActiveClamp)
     near(x("iL"),v.rect==="sr"?x("iQF")+x("iQW"):x("iD1")+x("iD2"),"rectifier KCL");
   if(c instanceof P.PushPull){
     const keys=v.doubler?(v.rect==="sr"?["iQS1","iQS2"]:["iD1","iD2"]):(v.rect==="sr"?["iQSA","iQSB"]:["iDA","iDB"]);
     near(x("iL"),x(keys[0])+x(keys[1]),"secondary KCL",1e-5);
   }
   if(c.kind==="two"){
     near(x("iQ1"),x("iQ2"),"series primary");
     near(x("iDr1"),x("iDr2"),"series reset");
     near(x("iin"),x("iQ1")-x("iDr1"),"energy return");
     assert(!sig.sw,"no guessed midpoint for a collapsed pair");
   }
   if(buck){
     let i=0,l=0;
     for(let n=1;n<=v.N;n++){
       const phase=x("iL"+n),hi=x("iQ"+(2*n-1)),low=c.diode?x("iD2"):x("iQ"+(2*n));
       i+=hi;l+=phase;
       near(phase,hi+low,"phase branch KCL");
       near(x("vdcr"+n)-x("vsh"+n),phase*c.RL,"DCR");
       near(x("vsh"+n)-x(main),phase*c.Rsense,"shunt");
     }
     near(x("iL"),l,"total current");near(x("iin"),i,"pulsed input");
   }
   if(j&&t[j]>t[j-1]){
     const mid=(t[j-1]+t[j])/2;
     const active=w.intervals.find(q=>q.t0<=mid&&q.t1>mid);
     assert(active,tag+" between intervals");
     if(e instanceof P.BuckExact){
       assert.equal(active.on.length,v.N);
       for(let n=1;n<=v.N;n++){
         const paired=v.ic==="ISL73847SEH";
         const shift=paired?((n-1)%2)/2+Math.floor((n-1)/2)/v.N:(n-1)/v.N;
         const hi=(mid/T+1-shift)%1<e.D;
         assert(active.on.includes("Q"+(2*n-(hi?1:0))),tag+" phase order");
         near(y("sw"+n)[j-1],hi?pt.Vg:0,"right limit");
         near(y("sw"+n)[j],hi?pt.Vg:0,"left limit");
       }
     }
   }
 }
 if(buck&&v.N===4&&v.ic&&at.Io===60&&at.Vg===6){
   const computed=P.TASKS.point({kind,v,pt}).wave;
   assert.deepEqual(computed.probes,w.probes);
   assert.deepEqual(computed.intervals,w.intervals);
   near(avg(y("vdcr1"))-avg(y("vsh1")),.015,"phase 1 DCR drop",1e-7);
   near(avg(y("vsh1"))-avg(y(main)),.03,"phase 1 shunt drop",1e-7);
 }
 kinds.add(kind);
}
assert.deepEqual([...kinds].sort(),Object.keys(P.KIND).sort());
console.log("PASS",fixtures.length,"cases,",kinds.size,"topologies,",intervals,"periodic intervals,",channels,"probe IDs,",samples,"channel samples,",checks,"numerical checks.");
console.log("PASS unchanged legacy signals, operating points, current directions, switched-node timing, paired phase order, charge and branch balance, DCR and shunt drops, signed outputs, control trips and isolation metadata.");
console.log("Studio analytical signals only. No external simulator run.");

