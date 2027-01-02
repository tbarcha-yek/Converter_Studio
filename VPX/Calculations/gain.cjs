// Replay all NC cases via an independent multiplicative sweep of the voltage gain.
const fs=require('fs'),{P,gen}=require('./studio.cjs'),assert=require('assert')
const i=3,c={...require('./rencfg.json')[3],brief:true};
const src=fs.readFileSync('study.cjs','utf8');const fn=src.slice(src.indexOf('function run('),src.indexOf('let fresh=true')).split(' let {info:m')[0];
const setup=Function('i','c','ti',fn+' return cfg} return run')(i,c,false)
function read(s){
 const [title,...rows]=fs.readFileSync('../Audit/3_'+s+'.csv','utf8').trim().split('\n');const keys=title.split(',')
 return rows.map(r=>Object.fromEntries(r.split(',').map((k,j)=>[keys[j],k])))
}
let out=['mode,row,db0_rho,db1_rho,db2_rho,db3_rho,db4_rho,db5_rho,db6_rho,db6p02_rho,db6p02_check_ratio']
for(let mode of ['loops','joined','steps','phase','sense','esr'])read(mode).forEach((r,ix)=>{
 const q=setup({vin:+r.Vin,h:+r.load/c.Io,l:+r.Lratio,b:+r.Cratio,f:+r.F_kHz/500,r:+r.ESRratio,corner:+r.corner,cpl:+r.cpl,sh:+r.Lsh_nH})
 const {v,pt}=gen(q);let y=[mode,ix+2],base,ratio
 for(let db of [0,1,2,3,4,5,6,20*Math.log10(2)]){
  let k=10**(db/20),{c:plant,comp,opt}=P.build('buck',{...v,gm:v.gm*k},pt),e=plant.exact(comp,opt),rho=e.multipliers()[0].abs(),mag=e.Tv(P.jw(1000)).abs()
  if(!db){base=mag;assert(Math.abs(rho-r.rho)<1e-6)}
  ratio=mag/base;assert(Math.abs(ratio-k)<.01)
  y.push(rho)
 }
 out.push(y.concat(ratio).join(','))
})
fs.writeFileSync('../Audit/1V2_gain.csv',out.join('\n')+'\n')
