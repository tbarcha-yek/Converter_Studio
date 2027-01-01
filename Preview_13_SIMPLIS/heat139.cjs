// Run node Preview_13_SIMPLIS/heat139.cjs from the repository root.
"use strict";
const fs=require("node:fs"),vm=require("node:vm"),A=require("node:assert/strict");
const html=fs.readFileSync("Converter_Studio_Preview_11.html","utf8");
const env=vm.createContext({console,TextEncoder,TextDecoder,performance,structuredClone,setTimeout,clearTimeout});
env.self=env;
for(const [,code] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
 if(code.includes("/* refs.js"))break;
 if(code.startsWith("/*"))vm.runInContext(code,env);
}
for(const name of ["loss136","flux138","heat139"])vm.runInContext(html.split('<script id="'+name+'">')[1].split('</script>')[0],env);
const {heat:H,loss:L,flux:F}=env.BridgeLab;
const near=(x,y,tol=1e-10)=>A.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,x+" vs "+y);
const s=H.defaults(),constant=x=>Object.fromEntries(H.ids.map(k=>[k,x]));
(async()=>{
 for(let k=1;k<=100;k++){
   const n=k*.1;
   near(H.ms({t:[0,.2,.2,.5,1],T:1,a:[0,.2*n,.2*n,.5*n,n]},"a"),n*n/3);
   const p=constant(n),t=H.thermal(s,p);
   near(t.plate,s.ambient+13*s.plate*n);
   near(t.temp.QA,t.plate+n*s.q);near(t.temp.iB,t.plate+n*s.w);
 }
 A.throws(()=>H.thermal(s,{...constant(1),QB:-.1}),/Invalid loss/);
 A.throws(()=>H.ms({t:[0,1],T:1,a:[1,NaN]},"a"),/Invalid mean/);
 // One temperature-dependent heat source, all others at plate temperature.
 for(const b of [0,.002,.01,.025,.05]){
   const t=await H.iterate(s,T=>H.thermal(s,{...constant(0),QA:1+b*T.QA}));
   const r=s.q+s.plate;
   near(t.temp.QA,(s.ambient+r)/(1-r*b),.012);
   near(t.temp.DB,t.plate);
   A.ok(t.err<=.025);
 }
 await A.rejects(()=>H.iterate(s,T=>H.thermal(s,{...constant(0),QA:T.QA})),/excursion/);
 await A.rejects(()=>H.iterate(s,(_,j)=>H.thermal(s,constant(.1+.01*(j%2)))),/converge/);
 await A.rejects(()=>H.iterate(s,()=>{},()=>false),/stopped/);
 await A.rejects(()=>H.iterate({...s,limit:NaN},()=>{}),/limit/);
 for(const name of ["A_FB_22V","B_PSFB_22V","C_FB_350V","D_PSFB_350V"]){
   const j=JSON.parse(fs.readFileSync("Preview_13_SIMPLIS/"+name+"/"+name+".cstudio","utf8"));
   const pt=j.at,v=j.fitted,kind=j.design.kind;
   const run=delta=>env.PCM.TASKS.bridgeSnapshot({kind,pt,v,delta});
   const base=run({}),loss=L.defaults(base);
   const cold=H.hot(base,s,loss,constant(25));
   near(cold.pri,base.rw);near(cold.QA,base.dev.QA.ron);near(cold.DBvf,base.dev.DB.vf);
   const temp={...constant(70),QB:90,DB:60,iA:50};
   const hot=H.hot(base,s,loss,temp),w=run({hot});
   for(const k of ["QA","QB","QC","QD","DA","DB"]){
     near(w.dev[k].vf,hot[k+"vf"]);if(k.startsWith("Q"))near(w.dev[k].ron,hot[k]);
   }
   near(w.rw,hot.pri);
   for(const k of ["iA","iB","iL"])near(w.passive.find(x=>x.key===k.toLowerCase()).r,hot[k]);
   const p=H.evaluate(w,s,loss,temp,hot,.6),l=L.solve(w,loss,temp);
   near(p.output,50,.001);near(p.watts.drive,l.gateW);
   near(p.total,l.totalW+.6+["pri","iA","iB","iL","cap"].reduce((a,k)=>a+p.watts[k],0));
   near(p.eff,100*p.output/(p.output+p.total));
   near(base.dev.QA.ron,cold.QA);
   A.ok(w.dev.QB.ron>w.dev.QA.ron&&hot.iA<hot.iB);
   const ctx={rev:"123",base,pt,v,settings:{loss},point:async()=>w};
   await A.rejects(()=>H.solve(ctx,{...s,includeCore:true}),/material/);
   ctx.settings.flux={...F.defaults(v),bsat:500,ve:1000,k:1e-9,alpha:2,beta:3};
   const fitted=await H.solve(ctx,{...s,includeCore:true});
   A.ok(fitted.watts.core>0);
   const z=await H.solve(ctx,{...s,limit:35});
   A.ok(z.over.includes("QA")&&z.watts.core===0);
   const lines=H.exportRows(ctx,s,[{...z,io:10},{ambient:10,io:5,failed:"invalid"}]).split("\r\n");
   A.equal(lines.length,14);A.ok(lines.every(a=>a.split('","').length===lines[0].split('","').length));
   A.ok(lines.at(-1).includes("unresolved"));
 }
 console.log("PASS thermal analytic checks, runaway, cancellation, limits, A–D hot electrical stamps, energy, core, CSV");
})().catch(e=>{console.error(e);process.exitCode=1});
