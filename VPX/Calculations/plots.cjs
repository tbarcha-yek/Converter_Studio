const {gen,P}=require('./studio.cjs'),fs=require('fs')
for(let c of [...require('./rencfg.json'),...require('./configs.json')]){
 let {O,v,info:m,file}=gen(c);
 if(file.revision!==JSON.parse(fs.readFileSync('../Studio/'+c.id+'.cstudio')).revision)throw Error(c.id)
 let mdl=O.c.exact(O.comp,O.opt);let rows=['Frequency_Hz,Tv_dB,Tv_phase_deg,Raw_OUT_FBT_dB,Raw_OUT_FBT_phase_deg']
 for(let f of [...P.logspace(50,v.Fs*.49999,360),m.fx].sort((a,b)=>a-b)){
 let z=mdl.Tv(P.jw(f)),b=mdl.Tdivider(P.jw(f))
 rows.push([f,20*Math.log10(z.abs()),z.arg()*180/Math.PI,20*Math.log10(b.abs()),Math.atan2(-Math.sin(b.arg()),-Math.cos(b.arg()))*180/Math.PI].join(','))
 }
 fs.writeFileSync('../Studio/Traces/'+c.id+'_loop.csv',rows.join('\r\n')+'\r\n')
 console.log(c.id,file.revision)
}
