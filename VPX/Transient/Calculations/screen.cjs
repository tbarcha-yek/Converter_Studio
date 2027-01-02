// All component values in JSON and the Studio interface use SI. The table uses named engineering units.
const {gen,P}=require('./studio.cjs'),fs=require('fs'),assert=require('assert/strict')
const ref=require('./core.json')
const fmt=x=>typeof x==='number'?+x.toPrecision(10):x
function run(o){
 const {test,id="C",vin=6,h=1,f=1,l=1,b=1,r=1,corner=-1,sh=.3,cpf=1.05,csf=.95,ps=null,rest=null,hold=100,save=false,rise=false}=o
 let [n,R,Cs,Cp]=[ref.nC,ref.RS,ref.CS*1e9,ref.CP*1e12],nom=corner<0,high=corner%2===1,s=high?1:-1,sgn=o.sgn??s
 let esl=o.esl??(nom?1.5:2)
 let cfg={...ref,brief:true,nC:n,RS:R,CS:Cs*1e-9,CP:Cp*1e-12,Lone:esl*1e-9,own:{...ref.own,ncer:0},parts:{...ref.parts,ceramicCapacitors:'None at output'},name:'VPX 0V8 polymer study '+id}
 const from=Math.round(60*h),sign=rise?-1:1,to=from-sign*ref.dI,slew=ref.dI/ref.tI
 cfg.at={Vg:vin,Io:from}
 let g=8,ramp=.098,rs=.002
 if(!nom){
  g=[8.5,7.5,7.5,8.5][corner];rs=.002*(1+sgn*.02);ramp=[.15,.065,.065,.15][corner]
  Object.assign(cfg,{at:{Vg:vin,Io:ref.Io*h},L:ref.L*l,RL:ref.coil[3]*.001*1.393,Cone:ref.Cone*b,Rone:ref.Rone*r,RS:R*(1+.01*s),CP:cfg.CP*cpf,CS:cfg.CS*csf,
    controller:{...ref.controller,syncHz:1e6*f,gain:g,Rs:rs},Fs:ref.Fs*f,tb:115e-9,minOn:135e-9,minOff:135e-9,gmEA:(high?.0045:.0025)/ref.N,gmPS:1/(g*rs),SC:ref.SC*(ramp/.098)*.002*8/(g*rs),td:corner>=2?35e-9:65e-9})
  Object.assign(cfg.own,{Rsh:rs,Lsh:sh*1e-9})
 }
 const {info:m,v,job,file,O}=gen(cfg)
 assert(v.ncer===0&&v.nC===n&&Math.abs(v.Fs-500e3*f)<1e-6)
 const row={test,id,n,R,Cs_nF:Cs,Cp_pF:Cp,MLCC:v.ncer,vin,load_A:from,target_A:ps===null?null:to,F_kHz:v.Fs/1000,Lratio:l,Cratio:b,ESR_mohm:5*r,ESL_nH:esl,corner,Lsh_nH:sh,Rsh_mohm:rs*1e3,CP_factor:nom?1:cpf,CS_factor:nom?1:csf,
  fc_kHz:m.fx/1e3,PM_deg:m.pm,GM_dB:Number.isFinite(m.gmDB)?m.gmDB:'NC',rho:m.radius,stable:m.stable,ripple_mVpp:m.ripple*1e3,release:ps,restore:rest??ps,hold_clocks:'',edge_ns:'',up_mV:'',down_mV:'',span_mV:'',ind10:'',ind20:'',ind40:'',Ipk_A:'',tmax_us:'',tmin_us:'',complete:'',Imin_A:'',notes:''}
 if(ps!==null){
  const dwell=hold+((rest??ps)-ps)/4,restore=dwell/v.Fs,phase=ps/4
  assert(from>=0&&from<=60&&to>=0&&to<=60&&slew===50e6)
  const w=P.TASKS.step({...job,from,to,rate:slew,cycles:hold+58,phase,exportPre:5,restore})
  Object.assign(row,{hold_clocks:dwell,edge_ns:w.ramp*1e9,up_mV:w.over*1000,down_mV:w.dip*1000,span_mV:(w.over+w.dip)*1000,Ipk_A:w.ip,complete:w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited,Imin_A:w.im,notes:w.notes.join(' ').replaceAll(',',' ')})
  for(let L of [0,10,20,40]){
   let mi=100,ma=-100,iu=0,il=0
   for(let j=0;j<w.t.length;j++){
    let t=w.t[j],d=sign*slew*L*1e-12,x=w.vo[j]+((t>=0&&t<4e-7)?d:(t>=restore&&t<restore+4e-7)?-d:0)
    if(x>ma){ma=x;iu=j}if(x<mi){mi=x;il=j}
   }
   if(L===0){row.tmax_us=w.t[iu]*1e6;row.tmin_us=w.t[il]*1e6}
   else row['ind'+L]=(ma-mi)*1e3
  }
  if(save){
   let out='time_us,output_mV\n'
   for(let j=0;j<w.t.length;j++){
    let t=w.t[j]*1e6
    if((t>=-1.5&&t<5)||(t>restore*1e6-1.5&&t<restore*1e6+5)||j%28===0)out+=fmt(t)+','+fmt(w.vo[j]*1000)+'\n'
   }
   fs.writeFileSync('../Results/'+save+'.csv',out)
  }
 }
 if(test==='nominal'){
  const model=O.c.exact(O.comp,O.opt);let out='Hz,Tv_dB,Tv_deg\n'
  for(let f of [...P.logspace(50,v.Fs*.49999,460),m.fx].sort((a,b)=>a-b)){let z=model.Tv(P.jw(f));out+=[f,20*Math.log10(z.abs()),z.arg()*180/Math.PI].map(fmt).join(',')+'\n'}
  fs.writeFileSync('../Results/loop_'+id+'.csv',out)
  fs.writeFileSync('../Results/0V8.cstudio',JSON.stringify(file,null,2))
 }
 return row
}
const hot={vin:6.3,f:.942,l:.72,b:.9,r:1,corner:0,sh:.39,sgn:1,ps:.75,rest:.25}
const cases=[]
const add=o=>cases.push(o)
const name=process.argv[2]
if(name==='key'){
 add({test:'nominal',ps:0,save:'nominal'})
 for(let esl of [1,1.5,2])add({...hot,test:'offset',esl,hold:210,save:'edge_'+esl})
 for(let h of [0,1/3,2/3])add({...hot,test:'rise',h,rise:true,ps:.25,rest:.75,esl:2,save:'up_'+Math.round(h*60)})
 add({...hot,test:'long',hold:480,esl:2,save:'settled'})
}
if(name==='corners'){
 for(let vin of [5.7,6.3])for(let h of [1/3,2/3,1])for(let f of [.942,1.074])for(let l of [.72,1.2])for(let b of [.9,1.1])for(let r of [.5,1])for(let corner of [0,1,2,3])add({test:'grid',vin,h,f,l,b,r,corner})
 for(let esl of [1,1.5,2])for(let f of [.942,1.074])for(let sh of [.21,.39])for(let l of [.72,1.2])for(let cpf of [.95,1.05])for(let csf of [.95,1.05])for(let r of [.5,1])add({test:'passive',vin:5.7,f,h:1/3,esl,sh,l,cpf,csf,r,b:.9,corner:1,sgn:-1})
}
if(name==='passive0'){
 for(let esl of [1,1.5,2])for(let f of [.942,1.074])for(let sh of [.21,.39])for(let l of [.72,1.2])for(let cpf of [.95,1.05])for(let csf of [.95,1.05])for(let r of [.5,1])add({test:'passive0',vin:5.7,f,h:0,esl,sh,l,cpf,csf,r,b:.9,corner:1,sgn:-1})
}
if(name==='phase'){
 for(let esl of [1,1.5,2]) for(let j=0;j<16;j++)add({...hot,test:'phase',esl,ps:j/16,rest:j/16})
 for(let esl of [1,1.5,2])for(let l of [.72,1.2])for(let r of [.5,1])add({...hot,test:'dwell',esl,l,r,hold:480})
}
if(name==='lines'){
 for(let esl of [1,2])for(let vin of [5.7,6.3])for(let f of [.942,1.074])for(let l of [.72,1.2])for(let corner of [0,1,2,3])for(let r of [.5,1])add({...hot,test:'line',esl,vin,f,l,r,corner,sh:corner%2?.21:.39,sgn:corner%2?-1:1})
}
if(name==='timing'){
 for(let esl of [1,1.5,2])for(let ps of [.70,.75,.76,.80])for(let rest of [.20,.24639,.25,.30])add({...hot,test:'offset_pairs',esl,ps,rest})
 for(let esl of [1,1.5,2])for(let r of [.5,.6,.7,.8,.9,1])add({...hot,test:'esr',esl,r,hold:210})
}
if(name==='light'){
 for(let vin of [5.7,6.3])for(let f of [.942,1.074])for(let l of [.72,1.2])for(let b of [.9,1.1])for(let r of [.5,1])for(let corner of [0,1,2,3])add({test:'zero_load_grid',vin,h:0,f,l,b,r,corner})
 for(let esl of [1,1.5,2])for(let h of [0,1/3,2/3])for(let corner of [0,1,2,3])add({...hot,test:'rise_corners',h,rise:true,ps:.24639,rest:.76,esl,corner,sh:corner%2?.21:.39,sgn:corner%2?-1:1})
 for(let esl of [1,1.5,2])for(let h of [1/3,2/3])add({...hot,test:'fall_corners',h,ps:.76,rest:.24639,esl})
 for(let esl of [1,1.5,2])for(let ps of [.21,.25,.27])for(let rest of [.72,.75,.78])add({...hot,test:'rise_offsets',h:0,rise:true,ps,rest,esl})
 for(let f of [.942,1.074])for(let vin of [5.7,6.3])for(let l of [.72,1.2])for(let r of [.5,1])add({...hot,test:'rise_line',h:0,rise:true,ps:.25,rest:.75,esl:2,vin,f,l,r})
 for(let esl of [1,1.5,2])add({...hot,test:'rise_settled',h:0,rise:true,ps:.25,rest:.75,esl,hold:480,save:'low_'+esl})
}
let p=+process.argv[3],n=+process.argv[4]
for(let i=p;i<cases.length;i+=n){
 let row=run(cases[i])
 if(i===p)console.log(Object.keys(row).join(','))
 console.log(Object.values(row).map(fmt).join(','))
}
