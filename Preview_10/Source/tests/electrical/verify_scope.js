// From Source, node tests/electrical/verify_scope.js [trusted build.html].
// Use the actual bundled TypeScript and independent waveform identities.
"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../..");
const html=fs.readFileSync(process.argv[2]||path.join(root,"Converter_Studio.html"),"utf8");
const scripts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=vm.createContext({console});ctx.self=ctx;
for(const script of scripts){
  if(script.includes("/* refs.js"))break;
  if(script.startsWith("/*"))vm.runInContext(script,ctx);
}
vm.runInContext(scripts.find(s=>s.includes("var StudioOsc;")),ctx);
const M=ctx.StudioOsc,P=ctx.PCM;
assert(M?.moments && P?.TASKS,"Load a Preview 7 or later build");
let n=0;
function near(actual,target,scale=2e-12){
  assert(Math.abs(actual-target)<=scale*Math.max(1,Math.abs(target)),actual+" vs "+target);
  n++;
}
function check(r,mean,rms,min,max){
  assert(r);
  for(const [x,y] of [[r.avg,mean],[r.rms,rms],[r.min,min],[r.max,max],[r.pp,max-min]])near(x,y);
}
for(const t of [[],[0],[1,1],[0,3,2],[0,NaN,2],[0,1,Infinity]])assert(!M.timebase(t));
assert(!M.valid([0,1],3)&&!M.valid([0,NaN,1],3));
const t=Float64Array.from([0,1,1,1,2,4]),y=Float64Array.from([2,2,-8,-1,-1,-1]);
assert(M.timebase(t)&&M.valid(y,t.length));
check(M.moments(t,y,0,4),-.25,Math.sqrt(7/4),-1,2);
check(M.moments(t,y,1,0),2,2,2,2);
check(M.moments(t,y,1,4),-1,1,-1,-1);
check(M.moments(t,y,.5,1.5),.5,Math.sqrt(2.5),-1,2);
check(M.moments(t,y,0,4,-.25),0,Math.sqrt(7/4-.25**2),-.75,2.25);
assert.equal(M.moments(t,y,1,1),null);
assert.equal(M.moments(t,y,5,6),null);
near(M.value(t,y,1),-1);near(M.value(t,y,.9999),2);near(M.value(t,y,4),-1);
const u=[0,.01,.6,.68,.95,1],v=u.map(q=>-3+6*q);
check(M.moments(u,v,0,1),0,Math.sqrt(3),-3,3);
check(M.moments(u,v,.75,.25),0,Math.sqrt(.75),-1.5,1.5);
check(M.moments(u,v,.5,2),1.5,Math.sqrt(3),0,3);
near(M.value(u,v,.125),-2.25);
const str=M.csv(t,[{y,name:'V(OUT, "load")',unit:"V"}]);
assert(str.includes('"CH1 V(OUT, ""load"") [V]"') && str.includes('1,2\r\n1,-8\r\n1,-1'));
assert.throws(()=>M.csv(t,[{y:v.slice(1),name:"Bad",unit:"A"}]));
console.log("PASS edge continuity, clipped windows, nonuniform linear ramps, AC coupling and raw CSV");
let count=0;
for(const file of fs.readdirSync(path.join(root,"examples")).filter(q=>q.endsWith(".cstudio"))){
  const {design,at}=JSON.parse(fs.readFileSync(path.join(root,"examples",file),"utf8"));
  const v=P.values(design).v;
  const w=P.TASKS.point({kind:design.kind,v,pt:at}).wave;
  assert(M.timebase(w.t));
  for(const c of Object.values(w.probes)){
    assert(M.valid(c.y,w.t.length));
    const r=M.moments(w.t,c.y,0,w.T),ac=M.moments(w.t,c.y,0,w.T,r.avg);
    // Simpson quadrature integrates the squared interpolated ramp exactly.
    let power=0,area=0;
    for(let j=1;j<w.t.length;j++){
      const dt=w.t[j]-w.t[j-1],p=c.y[j-1],q=c.y[j],m=(p+q)/2;
      area+=dt*m;power+=dt*(p*p+4*m*m+q*q)/6;
    }
    near(r.avg,area/w.T);near(r.rms,Math.sqrt(power/w.T));
    near(ac.avg,0,1e-10);near(Math.hypot(ac.rms,r.avg),r.rms);
    near(ac.pp,r.pp);count++;
  }
}
console.log("PASS",count,"solved channels and",n,"numerical assertions");
