const fs=require('fs'),{gen,P}=require('./studio.cjs'),c=require('./rencfg.json')[0]
let out='Bus_corners.csv',first=true
for(let Io of [13.89,16.5,8.25])for(let cpl of [0,1])for(let f of [.942,1.074])for(let lc of [.72,1.2])for(let hi of [false,true]){
let g=hi?7.5:8.5,rs=c.own.Rsh*(hi?1.01:.99),cfg={...c,Io,Iom:0,dI:Io/2,at:{Vg:12,Io},gmEA:(hi?.0045:.0025)/2,controller:{...c.controller,gain:g,syncHz:1e6*f,Rs:rs},gmPS:1/(g*rs),SC:c.SC*((hi?.065:.15)/.098)*c.own.Rsh*8/(g*rs),L:c.L*lc,RL:c.RL*1.4,Cone:c.Cone*.8,Lone:2e-9,td:65e-9,tb:115e-9,own:{...c.own,cpl,Rsh:rs,Ccer1:6.9e-6,Lcer1:.8e-9}}
let {v,job,info:m,O}=gen(cfg)
if((O.opt.cpl||0)!==cpl)throw Error('CPL mode')
let r={Io,cpl,fs:v.Fs,L_factor:lc,gm_mS:v.gm*1000,fc_Hz:m.fx,PM_deg:m.pm,GM_dB:Number.isFinite(m.gmDB)?m.gmDB:'no crossing',Radius:m.radius,Stable:m.stable,Ip_A:m.Ipk,Ripple_mV:m.ripple*1000,Step_mV:'',Complete:''}
if(Io===16.5&&!cpl){let w=P.TASKS.step({...job,from:Io,to:Io/2,rate:Io/2e-6,cycles:140,phase:0,exportPre:5,restore:67/v.Fs});r.Step_mV=(w.over+w.dip)*1e3;r.Complete=w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited}
if(first){fs.writeFileSync(out,Object.keys(r).join(',')+'\r\n');first=false}
fs.appendFileSync(out,Object.values(r).join(',')+'\r\n')
}
