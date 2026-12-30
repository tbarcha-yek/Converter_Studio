"use strict";
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {P,w,v,names,limits,at,ends,make,solve}=require('./solve');
const rows=[];
for(let k=0;k<4;k++){
  for(const mask of [0,2,778,834,1364,2047,2826,4095]){
    const job={kind:'buck',v,limits,at,offset:k*4096+mask,length:1,metrics:true};
    const r=P.TASKS.endpoints(job)[0], actual=solve(k,mask);
    assert.equal(r.issue,undefined);
    assert.equal(r.stable,!!actual.stable);
    assert.ok(Math.abs(r.pm-actual.pm_deg)<1e-7);
    assert.ok(Math.abs(r.fx-actual.fc_Hz)<1e-5);
    assert.ok(Math.abs(r.radius-actual.radius)<1e-10);
    assert.ok(Math.abs(r.gm-actual.gm_sampled_dB)<1e-7);
    const dense=solve(k,mask,{},1200,3200);
    assert.equal(dense.roots,actual.roots);
    assert.ok(Math.abs(dense.pm_deg-actual.pm_deg)<1e-7);
    assert.ok(Math.abs(dense.gm_sampled_dB-actual.gm_sampled_dB)<1e-7);
  }
  for(const change of [{},{Se:60000},{C:2*v.C,Rc:v.Rc/2}]){
    const {Vin_V,load_A,C,Rc,Se,radius,fc_Hz,pm_deg,gm_sampled_dB}=solve(k,null,change);
    rows.push({Vin_V,load_A,C,Rc,Se,radius,fc_Hz,pm_deg,gm_sampled_dB});
  }
}
fs.writeFileSync(path.join(__dirname,'alternative_nominals.csv'),[Object.keys(rows[0]).join(','), ...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n');
console.log('32 endpoint engine checks passed, including both masks of the worst case. Same results with denser grids.');

