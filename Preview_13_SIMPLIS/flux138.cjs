"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync("Converter_Studio_Preview_11.html","utf8");
const env=vm.createContext({console,TextEncoder,TextDecoder,performance,structuredClone,setTimeout,clearTimeout});
env.self=env;
for(const [,code] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
  if(code.includes("/* refs.js"))break;
  if(code.startsWith("/*"))vm.runInContext(code,env);
}
vm.runInContext(html.split('<script id="flux138">')[1].split('</script>')[0],env);
const {defaults,solve,igse,integral}=env.BridgeLab.flux;
function near(x,y,tol=1e-10){assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+" differs from "+y)}

// Analytical square-voltage drive. Linear primary current crosses zero
// twice inside the sample intervals, exactly at both charge extrema.
const v={Fs:200000,td:50e-9,dt:0,Np:10,Lm:250e-6},T=10e-6;
const m={T,pt:{Vg:10},rho:.98,t:[0,T/2,T/2,T],ip:[-2,2,2,-2],vwp:[10,10,-10,-10],im:[-.1,.1,.1,-.1]};
const settings={...defaults(v),ae:50,bsat:70,ve:1000,k:1e-6,alpha:2,beta:3,cycles:10,residualNs:100};
const q=solve(m,v,settings);
near(q.peak,50);near(q.swing,100);near(q.plus,50e-6);near(q.minus,-50e-6);
near(q.meanB,0);near(q.delta,0);near(q.closure,0);near(q.error,0);
near(q.margin,20);near(q.drift,2);near(q.after,70);assert.equal(q.hit,10);
near(q.rmsIp,2/Math.sqrt(3));near(q.qpp,5e-6);near(q.cmin,5);
near(q.loss.density,1e-6*20000**2*100/(4*Math.PI**2));
near(q.coreW,q.loss.density*.001);
const biased={...m,im:m.im.map(x=>x+.02)};
const neg=solve(biased,v,{...settings,residualNs:-100}),pos=solve(biased,v,settings);
near(neg.hi,60);near(neg.lo,-40);near(neg.meanB,10);near(neg.centerIm,.02);
near(neg.coreW,q.coreW);near(neg.drift,-2);assert.equal(neg.hit,15);assert.equal(pos.hit,5);
assert.equal(solve(m,v,{...settings,bsat:40}).coreW,null);
assert.equal(solve(m,v).coreW,null);assert.equal(solve(m,v).hit,null);
const trial={...m,t:[0,T/4,T/2,T/2,3*T/4,T],vwp:[10,10,10,-10,-10,-10],
  im:[-.1,0,.1,.1,0,-.1],ip:[-2,0,2,2,0,-2],vcb:[0,-.5,0,0,.5,0]};
const cap=solve(trial,v,{...settings,cb:5}).cap;
near(cap.ripple,1);near(cap.peak,.5);near(cap.mean,0);
near(integral([0,2],[-1,3]).pos,2.25);near(integral([0,2],[-1,3]).neg,-.25);

// Sinusoidal reduction, using a displaced sine, three material fits,
// and a peak value in mT. The period is in seconds, fit frequency in kHz.
const t=Array.from({length:8193},(_,i)=>i*T/8192),B=t.map(x=>15+82*Math.sin(2*Math.PI*x/T));
for(const [a,b] of [[1,1],[1.42,2.65],[2.3,3.8]]){
  const z=igse(t,B,.005,a,b);
  near(z.density,.005*100**a*82**b,2e-7);assert.equal(z.loops,1);
}
// A reversal from 6 to 4 closes 1/3 of the way up the following edge.
// Slope-squared areas are 16 on the inner loop and 160 on the outer.
function rotated(w,expected) {
  const t=w.map((_,i)=>i*.001).concat([w.length*.001]);
  for(let j=0;j<w.length;j++){
    for(const s of [-1,1]){
      const z=igse(t,w.concat([w[0]]).map(x=>s*x),1,2,3);
      near(z.density,expected/(4*Math.PI**2*w.length));assert.equal(z.loops,2);
    }
    w.push(w.shift());
  }
}
rotated([0,6,4,10],16*2+160*10);
rotated([0,10,0,5],200*10+50*5);
assert.equal(igse([0,T],[15,15],1,1.4,2.7).density,0);
assert.throws(()=>igse([0,T/2,T],[0,10,1],1,2,3),/closed/);
assert.throws(()=>igse([0,0,T],[0,10,0],1,2,3),/Discontinuous/);
for(const bad of [{k:null},{ve:0},{ae:0},{cycles:3.5},{alpha:.5},{beta:1.9},{cb:5},{skewNs:-60},{ripple:0}])
  assert.throws(()=>solve(m,v,{...settings,...bad}));
for(const bad of [{rho:1},{t:[0,T,T/2,T]},{vwp:[10,10,-12,-12]},{im:[-.1,.1,.1,0]},{ip:[0,NaN,0,0]}])
  assert.throws(()=>solve({...m,...bad},v,settings));
assert.throws(()=>solve({...trial,vcb:trial.vcb.map(x=>2*x)},v,{...settings,cb:5}),/charge/);

// Real Studio model checks. These regression targets assume Ae = 60 mm².
// Fit values here are synthetic and do not represent any particular material.
const P=env.PCM;
for(const [name,peak] of [["A_FB_22V",79.50979],["B_PSFB_22V",79.59554],["C_FB_350V",238.42479],["D_PSFB_350V",238.8711]]){
  const file=JSON.parse(fs.readFileSync("Preview_13_SIMPLIS/"+name+"/"+name+".cstudio","utf8"));
  const design=file.design,v=P.values(design).v,at={kind:design.kind,v,pt:file.at};
  const z=solve(P.TASKS.bridgeSnapshot(at),v,{k:1e-5,alpha:1.7,beta:2.6,ve:1200});
  near(z.peak,peak,1e-6);assert(z.coreW>0&&z.loss.loops>=1&&z.margin>0);
  assert(Math.abs(z.net)<1e-5*z.plus&&Math.abs(z.meanB)<.001);
  if(name==="B_PSFB_22V"){
    const w=P.TASKS.bridgeSnapshot({...at,delta:{dt:10e-9,Cb:20e-6}});
    const shifted=solve(w,v,{skewNs:10,cb:20});
    near(shifted.cap.ripple,.900267,1e-4);
    near(shifted.meanIm,-.00244456,1e-6);
    assert(w.rho<1&&shifted.meanB<0);
  }
}
console.log("PASS bridge flux, volt-seconds, charge, walking, sinusoidal iGSE, loop splitting, saturation guards and A–D orbits");
