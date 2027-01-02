const {gen,P}=require('./studio.cjs'),fs=require('fs')
let first=true,log='Shunt_sensitivity.csv'
for(let c of require('./rencfg.json')) for(let mult of [1,.7,1.3]) for(let f of [1,.942,1.074]){
 const g=mult===1?8:mult<1?7.5:8.5,rs=c.own.Rsh
 const {file,info:m,v}=gen({...c,controller:{...c.controller,gain:g,syncHz:1e6*f},gmPS:1/(g*rs),SC:c.SC*8/g,own:{...c.own,Lsh:.3e-9*mult,Rfs:10,Cfs:c.own.Cfs*(mult===1?1:mult<1?1.05:.95)}})
 const r={Rail:c.id,Fs_Hz:v.Fs,G:g,Rsh_milliohm:1e3*v.Rsh,Lsh_nH:1e9*v.Lsh,Rf:v.Rfs,Cf_nF:v.Cfs*1e9,Fc_Hz:m.fx,PM_deg:m.pm,GM_sampled_dB:Number.isFinite(m.gmDB)?m.gmDB:'no crossing',Pole_radius:m.radius,Stable:m.stable}
 if(first){fs.writeFileSync(log,Object.keys(r).join(',')+'\r\n');first=false}
 fs.appendFileSync(log,Object.values(r).join(',')+'\r\n')
}
