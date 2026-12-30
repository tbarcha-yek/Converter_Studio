// Node, from a trusted Preview 8 kit. Evaluates the compiled HTML locally.
// Tests analytical and static export consistency only.
"use strict";
const fs=require("node:fs"), vm=require("node:vm"), path=require("node:path"), assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../..");
const html=fs.readFileSync(process.argv[2]||path.join(root,"Converter_Studio.html"),"utf8");
const scope=vm.createContext({console});scope.self=scope;
for(const [,script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
  if(script.includes("/* refs.js"))break;
  if(script.startsWith("/*"))vm.runInContext(script,scope);
}
const P=scope.PCM;
let checked=0;
function near(x,y,tol=1e-11) {
  assert.ok(Number.isFinite(x)&&Math.abs(x-y)<tol,x+" vs "+y+" ± "+tol);
  ++checked;
}
function solve(kind,own) {
  const design={kind,spec:P.KIND[kind].spec,own};
  const recipe=P.values(design), v=recipe.v, pt={Vg:v.Vg1,Io:v.Io};
  const S=P.simplis.spec(kind,v,pt,{level:"model"});
  const w=P.period(S.conv,S.e,S.e.cpl,v);
  const y=id=>w.probes[id].y;
  const avg=a=>a.reduce((s,q,i)=>i?s+(q+a[i-1])*(w.t[i]-w.t[i-1])/(2*w.T):s,0);
  const k=P.simplis.deck(S,{}), r=P.sxsch.sheet(k.text,{subs:k.chips,more:k.about});
  assert.equal(P.sxsch.differs(k.text,r.text,k.chips).length,0);
  return {v,recipe,design,S,w,y,avg,deck:k.text};
}
for(const kind of ["forward1","forward2","clamp","boost","buckboost"]) {
  for(const side of ["winding","inductor"]) {
    // Conflicting DCR fields deliberately simulate older saved designs.
    const {v,recipe,design,S,w,y,avg,deck}=solve(kind,{side,RL:.005,Rwi:.015,Rsh:.003});
    const dcr=side==="winding"?.015:.005, sh=side==="inductor"?.003:0;
    near(v.RL,dcr);near(S.conv.RL,dcr+sh);
    near(S.e.net.element("iL").r,dcr+sh);
    near(S.conv.shunt.Rs,sh||dcr);
    if(side==="winding")near(v.Rwi,dcr);
    near(P.values(P.fixed(design,recipe)).v.RL,dcr);
    const powerR=deck.match(/^R_S_IL \S+ \S+ (\S+)$/m), senseR=deck.match(/^R_SH \S+ \S+ (\S+)$/m);
    assert(powerR&&senseR,kind+" "+side);
    near(+powerR[1],dcr+sh);near(+senseR[1],sh||dcr);
    const left=kind==="boost"?y("vin"):kind==="buckboost"?y("sw"):y("vrect");
    const right=kind==="boost"?y("sw"):kind==="buckboost"?w.t.map(()=>0):y("vo");
    // Independent volt-second balance between the solved terminals, allowing
    // for numerical integration of the sampled waveforms.
    near(avg(left)-avg(right),avg(y("iL"))*(dcr+sh),3e-6);
    for(let j=0;j<w.t.length;j++) {
      near(y("vdcr1")[j]-right[j],y("iL")[j]*(dcr+sh));
      if(sh) near(y("vsh1")[j]-right[j],y("iL")[j]*sh);
    }
    console.log("PASS",kind,side,"DCR",dcr,"shunt",sh,"mean drop V",avg(left)-avg(right));
  }
}
for(const [kind,legs] of [["pushpull",["iQA","iQB"]],["bridge",["iQB","iQD"]]]) {
  const {w,y,v}=solve(kind,{side:"switch"});
  assert.equal(w.probes.iRsh.domain,"primary");
  for(let j=0;j<w.t.length;j++) {
    near(y("iRsh")[j],y(legs[0])[j]+y(legs[1])[j]);
    near(y("iRsh")[j]*v.Ri,w.ci[j]);
  }
  console.log("PASS",kind,"signed return current",legs.join(" + "));
}
const saved=JSON.parse(fs.readFileSync(path.join(root,"examples/08_Buck_FourPhase_DCR.cstudio"),"utf8"));
for(const N of [2,4,6]){
  const d=structuredClone(saved.design);d.own.N=N;
  const v=P.values(d).v, pt=saved.at;
  const S=P.simplis.spec("buck",v,pt,{level:"built",caps:true}), deck=P.simplis.deck(S,{chips:true}).text;
  const {c,comp,opt}=P.build("buck",v,pt), e=c.exact(comp,opt), w=P.period(c,e,opt.cpl,v);
  for(let n=0;n<N;n++) {
    const k=Math.floor(n/2)+(n%2)*N/2;
    assert.equal(P.phaseIndex(v,n),k);
    assert(deck.includes("U"+(N/2+n+1)+": phase "+(n+1)+", transistors Q1_"+k+" and Q2_"+k+", switch node X"+k+"."));
    assert(deck.includes("Physical phase "+(n+1)+" maps to X"+k+" and L_IL"+k+", current reader V_S_IL"+k+"."));
    assert(deck.includes("\nV_S_IL"+k+" "));
    const init=deck.split("\n").find(r=>r.startsWith("L_IL"+k+" ")).split("IC=")[1];
    near(+init,w.probes["iL"+(n+1)].y[0],1e-8);
  }
  console.log("PASS",N,"physical phases checked against drivers, readers and inductor ICs");
}
console.log("PASS",checked,"numerical comparisons. No SIMPLIS execution.");
