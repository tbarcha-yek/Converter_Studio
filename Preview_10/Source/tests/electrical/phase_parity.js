// Run from Source. Pass the local, trusted Preview 6 HTML as the first argument.
// Compare the previous and current models using identical project data.
"use strict";
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
function model(filename){
  const ctx=vm.createContext({console});
  ctx.self=ctx;
  for(const [,script] of fs.readFileSync(filename,'utf8').matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
    if(script.includes('/* refs.js'))break;
    if(script.startsWith('/*'))vm.runInContext(script,ctx);
  }
  assert(ctx.PCM?.TASKS?.point);
  return ctx.PCM;
}
if(!process.argv[2]) throw Error("Pass the earlier trusted HTML as an argument");
const a=model(process.argv[2]),b=model('Converter_Studio.html');
function run(P,example){
  const {design,at}=JSON.parse(example);
  const v=P.values(design).v;
  const r=P.TASKS.point({kind:design.kind,v,pt:at});
  assert(!r.error,r.error);
  return r;
}
let count=0;
for(const file of fs.readdirSync("examples").filter(n=>n.endsWith(".cstudio")).sort()){
  const data=fs.readFileSync("examples/"+file,"utf8");
  const A=run(a,data),B=run(b,data);
  for(const key of ["D","fx","pm","gm","stable","radius","fz","Vc"]){
    assert(key in A);assert(Object.is(A[key],B[key]),file+' '+key);
  }
  function same(x,y,label){
    assert(x.length>0);assert.equal(x.length,y.length,label);
    for(let i=0;i<x.length;i++)assert(Object.is(x[i],y[i]),file+" "+label+" at "+i);
  }
  same(A.f,B.f,'frequency');
  for(const name of ["Tv","Tm","Ts","Gvc","Gvg","Zo","GvgC","ZoC"]){
    for(const k of ['re','im'])same(A[name][k],B[name][k],name+'.'+k);
    count+=A.f.length;
  }
  console.log("PASS",file,A.f.length,"frequencies, same complex values, operating point and margins");
}
console.log("PASS",count,"complex array entries including any out-of-band NaN placeholders");

