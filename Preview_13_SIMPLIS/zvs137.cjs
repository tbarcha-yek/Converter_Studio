/* Run node Preview_13_SIMPLIS/zvs137.cjs at the repository root.
   Uses only the shipped application and the unchanged B and D projects. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("Converter_Studio_Preview_11.html","utf8");
const ctx=vm.createContext({console,TextEncoder,TextDecoder,structuredClone,performance,setTimeout,clearTimeout,BridgeLab:{}});
ctx.self=ctx;
for(const [,script] of src.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
  if(script.includes("/* refs.js"))break;
  if(script.startsWith("/*"))vm.runInContext(script,ctx);
}
for(const id of ["loss136","zvs137"])vm.runInContext(src.split('<script id="'+id+'">')[1].split('</script>')[0],ctx);
const P=ctx.PCM,Z=ctx.BridgeLab.zvs;
const near=(a,b,tol=2e-7)=>assert(Number.isFinite(a)&&Math.abs(a-b)<=tol, a+" versus "+b);
// Two 500 pF devices. Constant C, U=0 yields u/V = k sin(t/τ)
// where k=I/Imin, τ=√LC, Imin=V√(C/L). After first reaching the rail,
// current ramps to zero at V/L, then the residual rebounds as 1−cos.
const V=10,C=1e-9,L=1e-6,tau=Math.sqrt(L*C),Imin=V*Math.sqrt(C/L);
const profile=Z.nodeProfile(V,[[0,500],[V,500]]);
near(profile.q,V*C,1e-22);
let trials=0;
for(const k of [.01,.2,.7,.995,1.00001,1.2,2,3,22])for(const t of [0,.02,.5,1,1.35,1.6,2,2.9,3.5,4.2]){
  const r=Z.transition(profile,{L,U:0,I:Imin*k,dt:t*tau,cap:5*tau});
  near(r.minI,Imin,1e-11);
  if(t>0)near(r.timedI,Imin/Math.sin(Math.min(t,Math.PI/2)),2e-6);
  else assert.equal(r.timedI,null);
  let expect;
  if(k<1){
    assert.equal(r.first,null);
    expect=t<=Math.PI?1-k*Math.sin(t):null;
  }else{
    const a=Math.asin(1/k),b=a+Math.sqrt(k*k-1);
    near(r.first/tau,a);
    near(r.release/tau,b);
    near(r.last/tau,Math.min(b,5));
    expect=t<a?1-k*Math.sin(t):t<=b?0:t<=b+Math.PI/2?1-Math.cos(t-b):null;
    assert.equal(r.mode==="ZVS",t>=a&&t<b);
  }
  if(expect==null){assert.equal(r.residual,null);assert.equal(r.loss,null)}
  else {near(r.residual/V,expect);near(r.loss/r.hard,expect**2)}
  trials++;
}
// Independent RK4 integration of nonlinear CΣ dynamics with a separate curve
// evaluator and both source offsets. All sampled points precede the first clamp.
const nodes=[[0,1200],[3,530],[18,180],[24,150]],bus=24,extra=17e-12;
const n=Z.nodeProfile(bus,nodes,extra);
const cv=x=>{const j=x<3?0:x<18?1:2,[a,A]=nodes[j],[b,B]=nodes[j+1];return (A+(B-A)*(x-a)/(b-a))*1e-12};
for(const U of [0,5,14])for(const I of [.4,1,2]){
  const dt=6e-9,step=dt/2500;
  let x=0,i=I;
  const f=(x,i)=>[i/(cv(x)+cv(bus-x)+extra),(U-x)/L];
  for(let j=0;j<2500;j++){
    const a=f(x,i),b=f(x+a[0]*step/2,i+a[1]*step/2),c=f(x+b[0]*step/2,i+b[1]*step/2),d=f(x+c[0]*step,i+c[1]*step);
    x+=step*(a[0]+2*b[0]+2*c[0]+d[0])/6;i+=step*(a[1]+2*b[1]+2*c[1]+d[1])/6;
  }
  const r=Z.transition(n,{L,U,I,dt,cap:1e-6});
  assert(x>0&&x<bus);near(r.residual,bus-x,2e-6);
  near(r.hard,bus*n.device.q(bus)+extra*bus*bus/2,1e-19);
  near(r.need,Math.max(0,(bus/2-U)*n.q),1e-19);
  assert(r.loss>0&&r.loss<r.hard);
}
const r0={L,U:0,I:.2,dt:1e-8,cap:1e-6};
for(const bad of [{L:0},{U:V},{U:-1},{I:Infinity},{dt:-1e-9},{dt:1e-6}])
  assert.throws(()=>Z.transition(profile,{...r0,...bad}));
assert.equal(Z.transition(profile,{...r0,I:-1}).mode,"Check polarity");
const knot=Z.nodeProfile(12,[[0,500],[12,500]]);
const hit=Z.transition(knot,{L:1e-9,U:0,I:1,dt:Math.PI*0.5e-9,cap:20e-9});
near(hit.peakQ,1e-9,1e-20);near(hit.residual,11,1e-7);
assert.throws(()=>Z.nodeProfile(10,[[0,500],[9,500]]));
assert.throws(()=>Z.nodeProfile(10,[[0,500],[10,500]],-1));
for(const name of ["B_PSFB_22V","D_PSFB_350V"]){
  const file=JSON.parse(fs.readFileSync("Preview_13_SIMPLIS/"+name+"/"+name+".cstudio","utf8"));
  const s=P.TASKS.bridgeSnapshot({kind:"psfb",v:file.fitted,pt:file.at});
  const c={base:s,v:file.fitted,rev:file.revision,settings:{}},cfg={...Z.defaults(c),model:"ideal"};
  const r=Z.analyze(s,c.v,cfg),q=r.rows;
  assert.equal(q.map(x=>x.incoming).join(","),"QA,QC,QB,QD");
  assert.equal(q.map(x=>x.leg).join(","),"Lagging,Leading,Lagging,Leading");
  near(q[0].I,-s.ip[0]);near(q[2].I,s.ip[s.t.findIndex(t=>Math.abs(t-s.T/2)<1e-15)]);
  for(const x of q){
    assert(x.I>0&&x.requiredQ>0&&x.energy>0&&x.minI>=0);
    assert(x.loss!=null&&x.loss>=0&&x.loss<=x.hard);
  }
  near(q[0].I,q[2].I);near(q[1].I,q[3].I);
  near(r.hardW,4*s.pt.Vg*r.qoss/s.T,1e-11);
  near(r.circW,2*s.dev.QA.ron*r.circRms**2,1e-12);
  assert(r.circDuty>0&&r.circDuty<.5&&r.circRms<r.circOnRms);
  assert.equal(r.all,name[0]==="B");
  const noTime=Z.analyze(s,c.v,{...cfg,lagNs:0,leadNs:0});
  near(noTime.lossW,r.hardW,1e-11);
  if(name[0]==="B"){
    const lagHard=Z.analyze(s,c.v,{...cfg,lagNs:0});
    near(lagHard.lossW,r.hardW/2,1e-11);
    near(q[0].first*1e9,2.950919,1e-4);near(q[1].first*1e9,2.581670,1e-4);
    assert(!r.approximate);
  }else{
    assert.equal(q[0].mode,"Insufficient energy");assert.equal(q[1].mode,"Too early");
    assert(r.approximate);
  }
  assert.throws(()=>Z.analyze({...s,il:[0]},c.v,cfg));
  assert.throws(()=>Z.analyze({...s,kind:"bridge"},c.v,cfg));
  const lines=Z.csv(c,cfg,[r,{pt:s.pt,error:"Check point."}]).trim().split("\r\n");
  assert.equal(lines.length,6);assert(lines.every(x=>x.split('","').length===lines[0].split('","').length));
}
console.log("PASS PSFB ZVS ·",trials,"lossless LC and clamp cases, 9 independent nonlinear RK4 checks, B and D gate sequencing, power, limits, guards and CSV");
