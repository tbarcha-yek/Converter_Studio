"use strict";
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {P,w,v,names,limits,at,ends,make,solve}=require('./solve');
function save(name,rows){
 const csv=[Object.keys(rows[0]).join(','), ...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n';
 fs.writeFileSync(path.join(__dirname,name+'.csv'),csv);
}
const curves=[],changed=[],local=[],crossings=[],limitsAt778=[],work=[],grid=[];
const metrics=['fc_Hz','pm_deg','gm_sampled_dB','radius'];
const high=make(0,4095).p, low=make(0,0).p;
for(let k=0;k<4;k++){
 const base=solve(k,null);
 const {Vin_V,load_A}=base;
 for(const key of names){
  const nominal=base[key],lo=low[key],hi=high[key];
  const sample=value=>solve(k,null,{[key]:value});
  const a=sample(lo),b=sample(hi);
  const fraction=.001,m=sample(nominal*(1-fraction)),p=sample(nominal*(1+fraction));
  const params={Vin_V,load_A,parameter:key,low:lo,nominal,high:hi};
  const endpoints={...params},slope={...params};
  for(const metric of metrics){
    endpoints[metric+'_lo']=a[metric];endpoints[metric+'_nom']=base[metric];endpoints[metric+'_hi']=b[metric];
    endpoints[metric+'_hi_minus_lo']=b[metric]-a[metric];
    slope[metric+'_per_percent']=(p[metric]-m[metric])/(200*fraction);
  }
  changed.push(endpoints);local.push(slope);
 }
 for(const mask of [null,778]){
   const {p,b,e}=make(k,mask);
   const head={Vin_V,load_A,corner:mask??'nominal'};
   const r=solve(k,mask);
   assert.ok(Math.abs(r.gm_sampled_dB-w.look(k,mask===null?{}:ends(mask)).gm)<1e-5);
   work.push({...r,D:e.D,Vramp_V:p.Se/p.Fs,current_only_radius:e.open.radius()});
   for(const which of ['Tv','Tm','Tdivider']){
     const ds=Object.assign(Object.create(e),{Tm:s=>e[which](s)});
     const gain=P.tmGainMargin(ds,p.Fs/5000,p.Fs*.499999);
     const cross=P.crossover(e,{which,npts:2000,fmin:p.Fs/5000,f:P.logspace(p.Fs/5000,p.Fs*.499999,2000)});
     for (const [fc_Hz,pm_deg,direction] of cross.all){
       crossings.push({...head,cut:which,direction,fc_Hz,pm_deg,bode_gm_dB:gain?.db??null,phase_cross_Hz:gain?.f??null,gm_sampled_dB:r.gm_sampled_dB});
     }
   }
 }
 if(k>1) continue;
 const worst=solve(k,778);
 for(const key of names){
    const initial=worst[key],nominal=base[key],opposite=ends(778)[key]===1?low[key]:high[key];
    const corrected=solve(k,778,{[key]:nominal});
    const contrast=solve(k,778,{[key]:opposite});
    let threshold=null;
    if(contrast.stable){
      let bad=initial,good=opposite;
      for(let i=0;i<40;i++){
        const next=.5*(bad+good);
        if(make(k,778,{[key]:next}).e.radius()<1)good=next;else bad=next;
      }
      threshold=.5*(bad+good);
      const {e}=make(k,778,{[key]:threshold});
      assert.ok(Math.abs(e.multipliers()[0].re+1)<1e-9);
    }
    limitsAt778.push({Vin_V,load_A,parameter:key,worst:initial,nominal,opposite,threshold,
     nominal_only_radius:corrected.radius,nominal_only_pm_deg:corrected.pm_deg,
     nominal_only_gm_dB:corrected.gm_sampled_dB,nominal_only_SeMin_Vps:corrected.SeMin_Vps,
     opposite_only_radius:contrast.radius,opposite_only_gm_dB:contrast.gm_sampled_dB});
 }
 for(const C of [low.C,v.C,high.C])for(const Rc of [low.Rc,v.Rc,high.Rc]){
   const r=solve(k,778,{C,Rc});
   grid.push({Vin_V,load_A,C_uF:C*1e6,ESR_mOhm:Rc*1e3,radius:r.radius,pm_deg:r.pm_deg,gm_sampled_dB:r.gm_sampled_dB,SeMin_Vps:r.SeMin_Vps});
 }
}
for(const [file,rows] of Object.entries({working_points:work,nominal_to_limits:changed,local_slopes:local,restore_778:limitsAt778,bode_crossings:crossings,C_ESR_778:grid}))save(file,rows);

