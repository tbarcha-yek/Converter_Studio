const {gen,P}=require('./studio.cjs'), fs=require('fs'), assert=require('assert/strict')
const cases=require('./configs.json')
let csv=['Rail,Bus_V,Cbank_ratio,L_ratio,gmEA_each_uS,gmPS_each_S,ripple_mV_pp,rise_mV,fall_mV,converged,notes,frequency_Hz,max_I_A,min_I_A,phase_offset'];
for(let c of [cases[+process.argv[2]]]){
 let rows=[];
 for(let Vin of [5.7,6.3])for(let cr of [.8,1.2])for(let lr of [.8,1.2])for(let ge of [1029,2630])for(let gp of [5.78,10.46]){
  const {info:m,v,job}=gen({...c,Fs:c.Fs*.942,at:{Vg:Vin,Io:c.Io},gmEA:ge*1e-6,gmPS:gp,Cone:c.Cone*cr,own:{...c.own,Ccer1:c.own.Ccer1*cr},L:c.L*lr});
  let r=P.TASKS.step({...job,from:c.Io,to:c.Io/2,rate:c.Io/2/1e-6,cycles:200,phase:0,exportPre:5,restore:95/v.Fs})
  let good=!!r.whole&&!r.tripped&&!r.refinementLimited&&!r.limits
  csv.push([c.id,Vin,cr,lr,ge,gp,r.ripple*1000,r.over*1000,r.dip*1000,good,JSON.stringify((r.notes||[]).join(' ')),v.Fs,r.ip,r.im,0].join(','))
  rows.push(r);
  fs.writeFileSync('Step_'+process.argv[2]+'.csv',csv.join('\r\n')+'\r\n')
 }
 for(let k of ['over','dip','ripple'])console.log(c.id,k,Math.max(...rows.map(m=>m[k]))*1e3)
}
