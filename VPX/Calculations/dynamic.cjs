const {gen,P}=require('./higher.cjs'),fs=require('fs')
const i=+process.argv[2],c=require('./rencfg.json')[i]
let first=true,file='phases'+i+'.csv', k=0
for(let frac of [0,.125,.25,.375,.5,.625,.75,.875])for(let h of [true,false]){
 let f=i===3?1.074:.942,g=8.5,Rs=c.own.Rsh*.99
 let {job,v,info:m}=gen({...c,at:{Vg:c.Vg2,Io:c.Io},gmEA:.0025/c.N,controller:{...c.controller,gain:g,syncHz:1e6*f,Rs},gmPS:1/(g*Rs),SC:c.SC*(.15/.098)*c.own.Rsh*8/(g*Rs),L:c.L*(h?1.2:i===3?.72:.64),RL:c.RL*1.4,Cone:c.Cone*.8,Lone:2e-9,td:65e-9,tb:115e-9,minOn:135e-9,minOff:135e-9,RS:c.RS*.99,CP:c.CP*1.05,CS:c.CS*.95,own:{...c.own,Rsh:Rs,Ccer1:6.9e-6,Lcer1:.8e-9}})
 let restore=95/v.Fs
 let w=P.TASKS.step({...job,from:c.Io,to:c.Io/2,rate:c.dI/c.tI,cycles:200,phase:frac/c.N,exportPre:5,restore})
 let r={Rail:c.id,F_Hz:v.Fs,L_uH:v.L*1e6,Phase_frac:frac,Total_step_mV:(w.over+w.dip)*1e3,Rise_mV:w.over*1000,Fall_mV:w.dip*1000,Peak_I_A:w.ip,Complete:w.whole&&!w.limits&&!w.tripped&&!w.refinementLimited,Notes:w.notes.join(' ').replaceAll(',',' ')}
 for(let L of (i===4?[0,5,10,15,20,25,30,40]:[0,100,300])){
 let mi=100,ma=-100
 for(let j=0;j<w.t.length;j++){
 let t=w.t[j],dj=c.dI/c.tI*L*1e-12
 let vt=w.vo[j]+((t>=0&&t<c.tI)?dj:(t>=restore&&t<restore+c.tI)?-dj:0)
 ma=Math.max(ma,vt);mi=Math.min(mi,vt)
 }
 r['Series_'+L+'pH_mV']=(ma-mi)*1000
 }
 if(first){fs.writeFileSync(file,Object.keys(r).join(',')+'\r\n');first=false}
 fs.appendFileSync(file,Object.values(r).join(',')+'\r\n')
}
