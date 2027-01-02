const {gen,P}=require('./studio.cjs'),fs=require('fs'), assert=require('assert/strict')
let c=require('./configs.json')[Number(process.argv[2])];
let csv=['Rail,Fsw_Hz,Bus_V,Load_A,Cbank_ratio,L_ratio,gmEA_each_uS,gmPS_each_S,polymer_ESR_mohm,COMP_R_ratio,Czero_ratio,Cpole_ratio,fc_Tv_Hz,PM_Tv_deg,GM_sampled_dB,Pole_radius,Stable'];
for(let vf of [.942,1.074])for(let Vin of [5.7,6.3])for(let Io of [c.Io/2,c.Io])for(let lr of [.8,1.2])for(let poly of [2.5,5])for(let high of [true,false])for(let cr of [.8,1.2]){
const [ge,gp,rc]=high?[2630,10.46,1.01]:[1029,5.78,.99],cz=.95,cp=1.05;
const {info:m,v}=gen({...c,Fs:c.Fs*vf,controller:{...c.controller,clock:'sync',syncHz:c.Fs*vf*4},at:{Vg:Vin,Io},RS:c.RS*rc,CS:c.CS*cz,CP:c.CP*cp,Rone:poly*.001,gmEA:ge*1e-6,gmPS:gp,Cone:c.Cone*cr,own:{...c.own,Ccer1:c.own.Ccer1*cr},L:c.L*lr});
assert(Math.abs(v.Fs-c.Fs*vf)<1e-6&&Math.abs(v.Rc-poly*.001/c.nC)<1e-8&&Math.abs(v.R2-c.RS*rc)<1e-6);
csv.push([c.id,v.Fs,Vin,Io,cr,lr,ge,gp,poly,rc,cz,cp,m.fx,m.pm,m.gmDB,m.radius,m.stable].join(','));
}
fs.writeFileSync(c.id+'.csv',csv.join('\r\n')+'\r\n');
