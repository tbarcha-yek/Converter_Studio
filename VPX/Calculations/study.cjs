const {gen,P}=require('./studio.cjs'),fs=require('fs'),assert=require('assert/strict')
const i=+process.argv[2],std=[...require('./rencfg.json'),...require('./configs.json')][i],mode=process.argv[3]||'probe',ti=i>=5
const c={...std,...JSON.parse(process.argv[4]||'{}')};c.own={...std.own,...c.own};c.brief=true
function run({vin=c.Vg,f=1,l=1,b=1,r=1,corner=-1,h=1,phase=0,cpl=0,sh=.3,save=false,rhot=0,cer=6.9e-6,esl=.8e-9,sgn=null,cpf=1.05,csf=.95,rcer=.003}={}){
 const high=corner>0 && corner%2===1,nom=corner<0,s=high?1:-1
 let cfg=nom?c:{...c,at:{Vg:vin,Io:c.Io*h},L:c.L*l,RL:c.coil[3]*.001*1.393+rhot,Cone:c.Cone*b,Rone:c.Rone*r,Lone:2e-9,RS:c.RS*(1+.01*s),CP:c.CP*cpf,CS:c.CS*csf,own:{...c.own,cpl,Ccer1:cer,Lcer1:esl,Rcer1:rcer},controller:{...c.controller,syncHz:1e6*f},Fs:c.Fs*f}
 if(i===4){assert(cfg.own.ncer===0 && cfg.dI===20 && cfg.nC===12);for(const k of ['Ccer1','Rcer1','Lcer1'])delete cfg.own[k]}
 if(!nom&&!ti){
 let g=[8.5,7.5,7.5,8.5][corner],rs=c.own.Rsh*(1+(sgn??s)*([.015,.025,.020,.025,.020][i])),ramp=[.15,.065,.065,.15][corner];
 Object.assign(cfg,{tb:115e-9,minOn:135e-9,minOff:135e-9,gmEA:(high?.0045:.0025)/c.N,gmPS:1/(g*rs),SC:c.SC*(ramp/.098)*c.own.Rsh*8/(g*rs),td:corner>=2?35e-9:65e-9})
 Object.assign(cfg.controller,{gain:g,Rs:rs});Object.assign(cfg.own,{Rsh:rs,Lsh:sh*1e-9})
 } else if(!nom)Object.assign(cfg,{gmEA:high?.00263:.001029,gmPS:[5.78,10.46,10.46,5.78][corner]})
 let {info:m,v,job,file,X,O}=gen(cfg);assert(Math.abs(v.Fs-c.Fs*f)<1e-5)
 let row={id:c.id,Vin:vin,load:c.Io*h,F_kHz:v.Fs/1000,Lratio:l,Cratio:b,ESRratio:r,corner,cpl,Lsh_nH:ti?'':sh,nC:c.nC,nMLCC:v.ncer,Rcomp:c.RS,fc_kHz:m.fx/1e3,PM:m.pm,GM:Number.isFinite(m.gmDB)?m.gmDB:'NC',rho:m.radius,stable:m.stable,Ipk:m.Ipk,ripple_mV:m.ripple*1e3,D:m.D,offset:phase}
 if(mode==="ceramic"||mode==="stress"||mode==="dwell")Object.assign(row,{Ccer_uF:cer*1e6,Rcer_mohm:rcer*1e3,ESL_nH:esl*1e9,CP_factor:cpf,CS_factor:csf})
 if(mode==="channel")Object.assign(row,{Rsw:rhot,Ccer:cer})
 if(phase!==null){
 const long=mode==='dwell'
 let cycles=long?300:save?200:140,restore=(long?210:save?95:67)/v.Fs
 if(long)Object.assign(row,{Rsh_factor:1+sgn*.02,half_cycles:210})
 let w=P.TASKS.step({...job,from:c.Io,to:c.Io-c.dI,rate:c.dI/c.tI,cycles,phase,exportPre:5,restore})
 Object.assign(row,{edge_us:c.tI*1e6,up_mV:w.over*1000,down_mV:w.dip*1000,pp_mV:(w.dip+w.over)*1000,ip:w.ip,im:w.im,complete:w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited,notes:w.notes.join(' ').replaceAll(',',' ')})
 if(i===4)for(let L of [5,10,15,20,30,40,80,120,160,200,250,300]){
 let mi=100,ma=-100;for(let j=0;j<w.t.length;j++){let t=w.t[j],dj=c.dI/c.tI*L*1e-12,vt=w.vo[j]+((t>=0&&t<c.tI)?dj:(t>=restore&&t<restore+c.tI)?-dj:0);ma=Math.max(ma,vt);mi=Math.min(mi,vt)}row['via_'+L+'pH_mV']=(ma-mi)*1000}
 if(save){
 const path='../Studio/'+c.id;fs.writeFileSync(path+'.cstudio',JSON.stringify(file,null,2));fs.writeFileSync(path+'_step.csv','time_s,output_V,COMP_V\n'+Array.from(w.t,(t,j)=>[t,w.vo[j],w.vc[j]].join(',')).join('\n')+'\n')
 let model=O.c.exact(O.comp,O.opt),data=['Hz,Tv_dB,Tv_deg']
 for(let f of [...P.logspace(50,v.Fs*.49999,360),m.fx].sort((a,b)=>a-b)){let z=model.Tv(P.jw(f));data.push([f,20*Math.log10(z.abs()),z.arg()*180/Math.PI].join(','))}
 fs.writeFileSync(path+'_loop.csv',data.join('\n')+'\n')
 }
 }
 return row
}
let fresh=true,idx=0;function add(o){if(idx++%(+process.env.PARTS||1)!==(+process.env.PART||0))return;let a=run(o);if(fresh)console.log(Object.keys(a).join(','));fresh=false;console.log(Object.values(a).map(x=>typeof x==='number'?+x.toPrecision(10):x).join(','))}
let lines=[...new Set([c.Vg1,c.Vg2])],Lmin=c.coil[8]
if(mode==='probe'){
for(let l of [Lmin,1.2])for(let corner of [1,0])add({vin:c.Vg2,f:.942,l,b:.9,corner,phase:corner===1?null:.7/c.N})
}else if(mode==='loops'){
for(let vin of lines)for(let h of [.5,1])for(let f of [.942,1.074])for(let l of [Lmin,1.2])for(let b of [.9,1.1])for(let r of [.5,1])for(let corner of [0,1,2,3])for(let cpl of (i===0?[0,1]:[0]))add({vin,h,f,l,b,r,corner,cpl,phase:null})
}else if(mode==='steps'){
add({save:true})
for(let vin of lines)for(let f of [.942,1.074])for(let l of [Lmin,1.2])for(let corner of [0,1,2,3])add({vin,f,l,b:.9,corner,phase:(corner%2?.25:.7)/c.N})
}else if(mode==='phase'){
for(let l of [Lmin,1.2])for(let frac of [0,.125,.25,.375,.5,.625,.75,.875])add({vin:c.Vg2,f:i===3?1.074:.942,l,b:.9,corner:0,phase:frac/c.N})
}else if(mode==='sense'){
for(let l of [Lmin,1.2])for(let sh of [.21,.39])for(let corner of [0,1])add({vin:c.Vg2,f:.942,l,b:.9,corner,sh,phase:.7/c.N})
}
if(mode==='joined'){
for(let sh of [.21,.39])for(let h of [.5,1])for(let f of [.942,1.074])for(let r of [.5,1])for(let b of [.9,1.1])for(let cpl of (i===0?[0,1]:[0]))add({vin:c.Vg1,h,f,l:Lmin,b,r,corner:1,cpl,sh,phase:null})
}
if(mode==='tune'){
 for(let sh of [.21,.39])for(let b of [1.1])for(let r of [.5,1])for(let f of [1.074,.942])add({vin:c.Vg1,h:.5,f,l:Lmin,b,r,corner:1,cpl:0,sh,phase:null})
}
if(mode==='esr'){
for(let vin of lines)for(let f of [.942,1.074])for(let l of [Lmin,1.2])for(let corner of [0,1])add({vin,f,l,b:.9,r:.5,corner,phase:(corner===1?.25:.7)/c.N})
}
if(mode==='channel'){
for(let val of [6.9,9])for(let f of [.942,1.074])for(let l of [Lmin,1.2])for(let corner of [0,1])for(let r of [.5,1])add({vin:c.Vg2,f,l,b:.9,r,corner,phase:(corner===1?.25:.7)/c.N,rhot:.08+.012*c.Vo/6.3,cer:val*1e-6})
}
