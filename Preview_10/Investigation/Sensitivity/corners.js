"use strict";
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {P,w,v,names,limits,at,ends,make,solve}=require('./solve');
const k0=Number(process.argv[2]||0),k1=Number(process.argv[3]||4);
for(let k=k0;k<k1;k++){
 const rows=[];
 for(let mask=0;mask<4096;mask++){
   const r=solve(k,mask);
   assert.ok(Number.isFinite(r.gm_sampled_dB)&&Number.isFinite(r.pm_deg));
   rows.push(r);
   if((mask+1)%512===0) console.log('loaded',k,mask+1);
 }
 fs.writeFileSync(path.join(__dirname,'endpoints_'+k+'.csv'),[Object.keys(rows[0]).join(','), ...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n');
}

