const {gen,P}=require('./higher.cjs'),fs=require('fs')
for(let c of require('./configs.json')){
let dst='high_'+c.id+'.csv', h=true
for(let Vin of [5.7,6.3])for(let f of [.942,1.074])for(let l of [.8,1.2])for(let hi of [false,true]){
if(!hi||l!==.8||c.Vo>1.1)continue;let temp={...c,at:{Vg:Vin,Io:c.Io},Fs:c.Fs*f,L:c.L*l,RL:c.RL*1.4,gmEA:hi?.00263:.001029,gmPS:hi?10.46:5.78,Cone:c.Cone*.8,Lone:2e-9,own:{...c.own,Ccer1:6.9e-6,Lcer1:.8e-9}}
let {info:m,v,job}=gen(temp)
let w=P.TASKS.step({...job,from:c.Io,to:c.Io/2,rate:c.Io/2/1e-6,cycles:180,phase:.45/c.N,exportPre:5,restore:86/v.Fs})
let r={Rail:c.id,Mode:'ESL',Vin_V:Vin,I_A:c.Io,F_Hz:v.Fs,L_uH:v.L*1e6,Cbank_ratio:.8,EA_mS:v.gm*1000,Gps:temp.gmPS,FC_Hz:m.fx,PM_deg:m.pm,GM_sampled_dB:Number.isFinite(m.gmDB)?m.gmDB:'no crossing',Max_pole:m.radius,Stable:m.stable,Iphase_A:m.Ipk,Ripple_mVpp:w.ripple*1e3,Duty:m.D,Offset_cycles:.45/c.N,Edge_s:c.tI,Rise_mV:w.over*1e3,Fall_mV:w.dip*1e3,Step_mVpp:(w.over+w.dip)*1e3,Imax_A:w.ip,Imin_A:w.im,Complete:w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited,Notes:w.notes.join(' ').replaceAll(',',' ')}
if(h){fs.writeFileSync(dst,Object.keys(r).join(',')+'\r\n');h=false}
fs.appendFileSync(dst,Object.values(r).join(',')+'\r\n')
}}
