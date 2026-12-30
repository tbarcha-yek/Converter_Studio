// From a trusted build, run node tests/renesas/copper.js [Converter_Studio.html]
// Offline static checks of the standalone artifact and both export formats.
// This does not run the SIMPLIS solver or predict agreement with a measured loop.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const text = file => fs.readFileSync(file, "utf8");
const normalize = s => s.replace(/\r\n?/g, "\n").trimEnd();
const unfold = s => normalize(s).replace(/\n\+\s*/g, " ");
const html = text(process.argv[2] || path.join(root, "Converter_Studio.html"));
const ctx = vm.createContext({console});
ctx.self = ctx;
for (const [, script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (script.includes("/* refs.js")) break;
  if (script.startsWith("/*")) vm.runInContext(script, ctx);
}
const P = ctx.PCM, X = P.sxsch;
assert(X && P.simplis, "Missing export engine");

function near(x,y,rel=1e-9) {assert.ok(Number.isFinite(x)&&Math.abs(x-y)<rel*Math.max(1,Math.abs(y)),x+" versus "+y)}
const saved=JSON.parse(text(path.join(root,"examples/08_Buck_FourPhase_DCR.cstudio"))), pt=saved.at;
for(const N of [2,4,6])for(const side of ["inductor","winding"])for(const two of [false,true]){
 const d=JSON.parse(JSON.stringify(saved.design));
 Object.assign(d.own,{N,side,two,Rsh:.002,RL:.001,L:330e-9});
 if(side==="winding"){delete d.own.Rsh;delete d.own.RL;d.own.Rwi=.001;}
 if(two)Object.assign(d.own,{fb:"first",RLf:.00025});
 const v=P.values(d).v, {c,comp,opt}=P.build("buck",v,pt), e=c.exact(comp,opt), see=P.inductorLosses(v,pt,c);
 const R=side==="winding"?.001:.003;
 near(c.Rseries,R);near(c.D,(c.Vo+c.Io/N*R)/pt.Vg);near(see.drop,c.Io/N*.001);
 near(see.total,N*.001*((c.Io/N)**2+c.dIL**2/12)+(two?.00025*c.Io**2:0));
 for(const f of [250,10e3,50e3,200e3]) near(e.Tdivider(P.jw(f)).sub(e.Tm(P.jw(f))).abs(),0,1e-7);
 for(const built of [false,true]){
  const S=P.simplis.spec("buck",v,pt,{level:built?"built":"model",caps:built});
  const k=P.simplis.deck(S,{chips:built});
  const a=P.renesas.separate(k.text,k.chips).top;
  const matches=[...a.matchAll(/^R_S_IL\d+ \d+ \d+ (\S+)$/gm)];assert.equal(matches.length,N);
  matches.forEach(m=>near(+m[1],built?.001:R));
  assert.equal((a.match(/^R_SEN_\d+\b/gm)||[]).length,built&&side==="inductor"?N:0);
  assert.equal((a.match(/^R_S_ILF\b/gm)||[]).length,two?1:0);
  const r=X.sheet(k.text,{subs:k.chips,more:k.about});
  assert.equal(X.differs(k.text,r.text,k.chips).length,0);
 }
 console.log('PASS',N,side,two?'two-stage':'single-stage',c.Rseries,'Ohm in series per phase');
}
for(const [id,R] of [["buck",0],["buck",.04],["two",.04],["rail",.002]]){
 const d=JSON.parse(JSON.stringify(P.EXAMPLES.find(d=>d.id===id))); d.own.RL=R;
 const v=P.values(d).v, {c,comp,opt}=P.build("buck",v,{Vg:v.Vg1,Io:v.Io}),e=c.exact(comp,opt);
 const set=P.setup(c,e),sig=P.signals(set), w=P.simulate(set,{cycles:4,per:32,signals:{out:sig.vo}});
 const drift=Math.max(...set.x.map((x,i)=>Math.abs(x-w.x[i])/Math.max(1,Math.abs(x))));
 assert(drift<1e-5);
 if(v.N===1)near(c.exact(comp,{...opt,net:true}).Tm(P.jw(1e4)).sub(e.Tm(P.jw(1e4))).abs(),0,1e-5);
 console.log("PASS four-cycle state drift",id,R,drift);
}
for(const R of [-1,NaN,Infinity,1]) {
 const d=JSON.parse(JSON.stringify(saved.design)); d.own.RL=R;
 assert.throws(()=>P.values(d));
}
console.log("PASS invalid DCR guards. No SIMPLIS run.");
