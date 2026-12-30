"use strict";
// For the supplied, trusted source kit only. Uses the Studio analytical engine directly.
const path = require('node:path'), fs = require('node:fs'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../Source'), ctx={};
for (const key of fs.readdirSync(root+'/src').filter(s=>/^(0[1-9]|1[01])-.*\.js/.test(s)).sort())
   new Function('self',fs.readFileSync(root+'/src/'+key,'utf8'))(ctx);
const P=ctx.PCM, basic=JSON.parse(fs.readFileSync(root+'/examples/01_Buck_200kHz.cstudio'));
const v=basic.fitted, names="C Rc L Ri Se Fs td R1 R2 C1 C2 kr".split(" "), limits=Object.fromEntries(names.map(k=>[k,P.SPREADS[k]]));
const at=[{Vg:9,Io:5},{Vg:9,Io:.5},{Vg:14,Io:5},{Vg:14,Io:.5}];
function build(q){
  const pt={Vg:q.Vg, Io:q.Io};
  P.warm(q,q.kr,'buck');
  return P.build('buck',P.biasParts(q,v),pt);
}
const w=new P.Worst(build,{...v,kr:1,Vg:0,Io:0},limits,at);
function ends(mask){return Object.fromEntries(names.map((s,i)=>[s,(mask>>i)&1?1:-1]))}
function make(k,mask,override={}){
 const p=Object.assign(w.set(k, mask===null?{}:ends(mask)),override);
 const b=build({...p}),e=b.c.exact(b.comp,b.opt);
 return {p,b,e};
}
function solve(k,mask,override={},npts=120,ngm=800){
 const {p,b,e}=make(k,mask,override),mu=e.multipliers()[0],cross=P.crossover(e,{npts});
 const [factor,fcrit]=e.stable()?e.gainMargin(ngm):[null,null];
 const {Vg:Vin_V,Io:load_A}=p;
 const gm_sampled_dB=e.stable()?20*Math.log10(factor):w.short(b);
 return {
  Vin_V,load_A,mask,...Object.fromEntries(names.map(n=>[n,p[n]])),
  radius:mu.abs(),mu_re:mu.re,mu_im:mu.im,
  stable:+e.stable(),SeMin_Vps:e.SeMin(),SeMin_open_Vps:e.open.SeMin(),
  fc_Hz:cross.fx,pm_deg:cross.pm,roots:cross.all.length,gm_sampled_dB,fcrit_Hz:fcrit,
  gm_flip_dB:-20*Math.log10(-e.Tstar(P.jw(p.Fs/2)).re),
 };
}
module.exports={P,w,make,solve,v,at,names,limits,ends};

