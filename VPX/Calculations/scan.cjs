const {gen,P}=require('./studio.cjs'),fs=require('fs'),assert=require('assert/strict')
const i=+process.argv[2], c=require('./rencfg.json')[i], q=process.argv[3]||'all'
function run(vin,f,L,cb,gm,g,ramp,esr,load,phase,nom){
 const high=gm>=4, edge=nom?0:high?1:-1, Rs=c.own.Rsh*(1+.01*edge),td=nom?45e-9:high?65e-9:35e-9
 const cfg=nom?c:{...c,at:{Vg:vin,Io:load},gmEA:gm*.001/c.N,controller:{...c.controller,gain:g,syncHz:1e6*f,Rs},gmPS:1/(g*Rs),SC:c.SC*(ramp/.098)*c.own.Rsh*8/(g*Rs),L:c.L*L,RL:c.RL*(high?1:1.4),Cone:c.Cone*cb,Rone:c.Rone*esr,Lone:2e-9,RS:c.RS*(1+.01*edge),CP:c.CP*1.05,CS:c.CS*.95,td,own:{...c.own,Rsh:Rs,Ccer1:6.9e-6,Lcer1:.8e-9}};
 const {info:m,v,job,file,X,sheet}=gen(cfg)
 assert(Math.abs(m.Ri-Rs*g)<1e-7&&Math.abs(v.Fs-5e5*f)<1e-5&&Math.abs(m.Se-(c.SC*8*c.own.Rsh*ramp/.098))<1e-4)
 const row={Rail:c.id,Mode:nom?'Nominal':phase===null?'Loop':'Pulse',Vin_V:vin,I_A:load,F_Hz:v.Fs,L_uH:v.L*1e6,Cbank_ratio:cb,ESR_mohm:v.Rone*1e3,EA_mS:v.gm*1e3,Gain:g,Shunt_mohm:Rs*1000,Slope_kV_s:m.Se/1000,Delay_ns:td*1e9,FC_Hz:m.fx,PM_deg:m.pm,GM_sampled_dB:Number.isFinite(m.gmDB)?m.gmDB:'no crossing',Max_pole:m.radius,Stable:m.stable,Iphase_A:m.Ipk,Ripple_mVpp:m.ripple*1e3,Duty:m.D};
 if(phase!==null){
 const cycles=nom?200:140,restore=(nom?95:67)/v.Fs;
 let w=P.TASKS.step({...job,from:c.Io,to:c.Io-c.dI,rate:c.dI/c.tI,cycles,phase,exportPre:5,restore})
 Object.assign(row,{Offset_cycles:phase,Edge_s:c.tI,Rise_mV:w.over*1000,Fall_mV:w.dip*1000,Step_mVpp:(w.dip+w.over)*1000,Imax_A:w.ip,Imin_A:w.im,Complete:w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited,Notes:w.notes.join(' ').replaceAll(',',' ')})
 if(nom){
 fs.writeFileSync('../Studio/'+c.id+'.cstudio',JSON.stringify(file,null,2))
 fs.writeFileSync('../Studio/Traces/'+c.id+'_step.csv','time_from_step_s,Output_V,COMP_equivalent_V\r\n'+Array.from(w.t,(t,n)=>[t,w.vo[n],w.vc[n]].join(',')).join('\r\n')+'\r\n')
 try{let sh=sheet(); fs.writeFileSync('../Studio/Equivalent/'+c.id+'_equivalent.sxsch',sh.text);fs.writeFileSync('../Studio/Equivalent/'+c.id+'_equivalent.net',sh.K.text)}catch(err){console.log(err.toString())}
 }
 }
 return row
}
let out=[],name='scan'+i+'_'+q+'.csv'
function add(...p){const row=run(...p);if(!out.length)fs.writeFileSync(name,Object.keys(row).join(',')+'\r\n');out.push(row);fs.appendFileSync(name,Object.values(row).join(',')+'\r\n');}
if(q==='run'){
 add(c.Vg,1,1,1,3.57,8,.098,1,c.Io,0,true)
 for(let vin of [...new Set([c.Vg1,c.Vg2])])for(let phase of [0,.45/c.N])for(let [l,g,ramp,esr,gm] of [[1.2,8.5,.15,1,2.5],[.8,8.5,.15,.5,2.5],[.8,7.5,.065,1,4.5],[1.2,7.5,.15,.5,2.5]]){
  add(vin,.942,l,.8,gm,g,ramp,esr,c.Io,phase,false)
 }
}else{
 for(let vin of [...new Set([c.Vg1,c.Vg2])])for(let f of [.942,1.074])for(let Io of [c.Io/2,c.Io])for(let l of [.8,1.2])for(let cc of [.8,1.2])for(let [gm,g,r] of [[2.5,8.5,.15],[4.5,7.5,.065],[2.5,7.5,.065],[4.5,8.5,.15]])for(let e of [.5,1])add(vin,f,l,cc,gm,g,r,e,Io,null,false)
}
console.log(c.id,q,out.length,Math.min(...out.map(r=>r.PM_deg)),Math.max(...out.map(r=>r.Max_pole)),Math.max(...out.map(r=>r.Step_mVpp||0)))
