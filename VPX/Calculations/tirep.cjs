"use strict";
const {gen,P,T,U}=require('./studio.cjs'),fs=require('fs'),assert=require('node:assert/strict');
const cfgs=require('./configs.json'),all=[],logs=[];
const save=(p,s)=>fs.writeFileSync('outputs/'+p,s);
const obj=(p,j)=>save(p,JSON.stringify(j,null,2)+'\n');
const csv=(p,h,r)=>{assert(r.every(row=>row.length===h.length&&row.every(x=>typeof x==='string'||Number.isFinite(x))));save(p,[h,...r].map(a=>a.join(',')).join('\r\n')+'\r\n')};
for(const cfg of cfgs){
  const {id,Vo}=cfg;
  const {file,info,sheet,job,pt,v,O,X}=gen(cfg),s=sheet();
  assert(X.stable&&X.warnings.length===0);
  const q=s.K.stimulus;
  assert(q.change===-v.Io/2 && q.ramp===1e-6 && q.restore>0 && q.cycles===200);
  const r=P.TASKS.step({...job,from:pt.Io,to:pt.Io+q.change,rate:Math.abs(q.change)/q.ramp,cycles:q.cycles,phase:0,exportPre:q.pre,restore:q.restore});
  const cuts=P.TASKS.compareCuts({...job,min:X.f[0],max:v.Fs*.499999});
  const b=cuts.find(e=>e.name==='Tdivider');
  assert(r.whole&&!r.tripped&&!r.refinementLimited&&r.tOver<q.restore&&r.tDip>q.restore);
  assert(!r.limits&&!r.notes.length);
  console.log("display vs refined",Math.abs(Math.max(...r.vo)-r.Vref-r.over));
  console.log("display vs refined",Math.abs(Math.min(...r.vo)-r.Vref+r.dip));
  const row={Project:id,Revision:file.revision,VIN_V:pt.Vg,Target_V:Vo,PredictedDC_V:v.Vo,Iout_A:v.Io,N:v.N,RT_ohm:cfg.controller.Rosc,Fsw_Hz:v.Fs,SC_A_per_us:info.SC*1e-6,Ri_V_per_A:v.Ri,Se_V_per_s:v.Se,gmEA_total_S:v.gm,Total_C_F:v.C+v.Ccer,Duty:info.D,Phase_pk_A:info.Ipk,Pre_step_ripple_mVpp:r.ripple*1e3,Tv_fc_Hz:info.fx,Tv_PM_deg:info.pm,Sampled_GM_dB:info.gmDB,Max_multiplier:info.radius,Divider_fc_Hz:b.fx,Divider_PM_deg:b.pm,Divider_GM_dB:b.gm?.db??'',Divider_GM_Hz:b.gm?.f??'',Start_s:q.start,Return_s:q.start+q.restore,Edge_s:q.ramp,Post_A:v.Io+q.change,Pre_mean_V:r.Vref,Peak_V:r.Vref+r.over,Excursion_up_mV:r.over*1e3,Peak_delay_s:r.tOver,Trough_V:r.Vref-r.dip,Excursion_down_mV:r.dip*1e3,Trough_delay_from_return_s:r.tDip-q.restore,Peak_vs_target_pct:100*((r.Vref+r.over)/Vo-1),Trough_vs_target_pct:100*((r.Vref-r.dip)/Vo-1),Estimated_SS_s:file.design.extra.controller121.softTime};
  all.push(row);logs.push({info,q,cuts,row});
  obj(id+'.cstudio',file);
  save(id+'_equivalent.net',s.K.text);save(id+'_equivalent.sxsch',s.text);
  csv(id+'_step.csv',['time_s','OUT_V','VC_equiv_V'],Array.from(r.t,(t,i)=>[t+q.start,r.vo[i],r.vc[i]]).filter((z,i,a)=>{if(i&&z[0]===a[i-1][0]){assert(Math.abs(z[1]-a[i-1][1])<1e-12&&Math.abs(z[2]-a[i-1][2])<1e-12);return false}assert(!i||z[0]>a[i-1][0]);return true}));
  const model=O.c.exact(O.comp,O.opt),fmin=Number(s.K.text.match(/\.AC DEC \d+ (\S+)/)[1]),fmax=v.Fs*.499999;
  const f=[...P.logspace(fmin,fmax,700),b.fx,b.gm?.f??b.fx].sort((a,b)=>a-b);
  csv(id+'_divider.csv',['frequency_Hz','OUT_over_FBT_dB','raw_phase_deg'],f.map(freq=>{
      const z=model.Tdivider(P.jw(freq));return[freq,20*Math.log10(z.abs()),Math.atan2(-Math.sin(z.arg()),-Math.cos(z.arg()))*180/Math.PI];
    }));
  const read=T.decode(JSON.parse(fs.readFileSync('outputs/'+id+'.cstudio','utf8')),U.readDesign);
  assert(!read.fail&&!read.warn);assert.equal(T.revision(read.current,pt),file.revision);assert.equal(U.circuit.resolve(read.current).v.Se,v.Se);
  console.log(JSON.stringify(row));
}
fs.writeFileSync('report.json',JSON.stringify(logs,null,2)+'\n');
csv('Studio_predictions.csv',Object.keys(all[0]),all.map(q=>Object.values(q)));
