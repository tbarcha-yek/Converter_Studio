"use strict";
// Two identical 220 µF branches in parallel, common fractional variation. Original ramp and compensation.
// The kr bit contributes zero series impedance. Its equivalence is checked in review.py.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {P,w,v,names,limits,at,ends,make,solve}=require('./solve');
const k0=Number(process.argv[2]||0),k1=Number(process.argv[3]||4);
for(let k=k0;k<k1;k++){
 const rows=[];
 for(let mask=0;mask<2048;mask++){
   const d=make(k,mask).p;
   const {Vin_V,load_A,C,Rc,Se,stable,radius,SeMin_Vps,fc_Hz,pm_deg,gm_sampled_dB,fcrit_Hz,roots}=
       solve(k,mask,{C:2*d.C,Rc:d.Rc/2});
   rows.push({Vin_V,load_A,mask,C,Rc,Se,stable,radius,SeMin_Vps,fc_Hz,pm_deg,gm_sampled_dB,fcrit_Hz,roots});
   if((mask+1)%512===0) console.log('parallel',k,mask+1);
 }
 fs.writeFileSync(path.join(__dirname,'parallel_'+k+'.csv'),[Object.keys(rows[0]).join(','), ...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n');
}

