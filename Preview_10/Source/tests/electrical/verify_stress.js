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
const bank={kind:"buck",spec:P.KIND.buck.spec,own:{Rwi:.003,side:"winding",N:2,two:true}};
for(const d of Object.keys(P.KIND).map(kind=>({kind,spec:P.KIND[kind].spec,own:{}})).concat([bank,{kind:"buck",spec:P.KIND.buck.spec,own:{rect:"diode"}}])){
 const v=P.values(d).v,pt={Vg:v.Vg1,Io:v.Io},sig=JSON.stringify(v);
 const list=P.TASKS.psa({kind:d.kind,v,pt});
 assert.equal(sig,JSON.stringify(v));
 assert(list.every(row=>!row.error),list.find(r=>r.error)?.error);
 assert(list[0].mu<1);
 const cells=list[0].data;
 assert(cells.C_o.rms>0&&cells.C_o.V>0);
 for(const r of list){
  for(const u of Object.values(r.data)){
   for(const k of ["V","W","rms","pk"])assert(u[k]==null||Number.isFinite(u[k])&&u[k]>=0,d.kind+":"+k);
   assert(u.pk==null||u.rms==null||u.pk>=u.rms-1e-9);
  }
 }
 if(d===bank)assert(Math.abs(cells.L.rms**2*.003-cells.L.W)<1e-7&&cells.R_FIL.W>0);
 if(d.kind==="buckboost")assert(Math.abs(cells.R_top.V-(v.Vo-2.5))<1);
 if(["forward2","flyback2"].includes(d.kind))assert(cells.Q1.n===2&&cells.Dc.n===2);
 console.log("PASS",d.kind,v.side,v.rect||"",list.length,"points",Object.keys(cells).length,"groups");
}
