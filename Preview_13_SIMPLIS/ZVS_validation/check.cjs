// Run node Preview_13_SIMPLIS/ZVS_validation/check.cjs at the repository root.
// --refresh updates only Studio CSVs, embedded predictions and comparison.csv.
// observations.csv contains rounded readings from photos, one row per leg.
// Both directions were visible. They share a prediction by symmetry and
// must not be treated as independent operating points. Blank = no observation.
// independent.csv consists of both independent_zvs.py runs, one header.
"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),app=path.resolve(root,"..","Converter_Studio_Preview_11.html");
const text=f=>fs.readFileSync(f,"utf8"),src=text(app),refresh=process.argv.includes("--refresh");
const ctx=vm.createContext({console,TextEncoder,TextDecoder,structuredClone,performance,setTimeout,clearTimeout,BridgeLab:{}});
ctx.self=ctx;
for(const [,script] of src.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)){
  if(script.includes("/* refs.js"))break;
  if(script.startsWith("/*"))vm.runInContext(script,ctx);
}
for(const id of ["loss136","zvs137"])vm.runInContext(src.split('<script id="'+id+'">')[1].split('</script>')[0],ctx);
const P=ctx.PCM,Z=ctx.BridgeLab.zvs;
function rows(file){
  const [names,...rows]=text(path.join(__dirname,file)).trim().split(/\r?\n/);
  const keys=names.split(",");
  return rows.map(line=>{
    const values=line.split(",");assert.equal(values.length,keys.length);
    return Object.fromEntries(keys.map((name,i)=>[name,values[i]===""?null:isNaN(+values[i])?values[i]:+values[i]]));
  });
}
const obs=rows("observations.csv"),ind=rows("independent.csv");
assert.equal(obs.length,10);assert.equal(ind.length,20);
const near=(a,b,t)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,a+" vs "+b+" (tolerance "+t+")");
const num=x=>x==null?null:+x.toPrecision(10);
function artifact(f,content){
  if(refresh)fs.writeFileSync(f,content);
  else assert.equal(text(f).replace(/\r\n/g,"\n"),content.replace(/\r\n/g,"\n"),"Stale "+f);
}
const refs={},checks=["case,leg,gap_ns,SIMPLIS_residual_V,fixed_13_9_V,periodic_13_10_V,old_minus_SIMPLIS_mV,new_minus_SIMPLIS_mV,SIMPLIS_arrival_ns,fixed_arrival_in_gap_ns,periodic_arrival_ns,old_minus_SIMPLIS_ps,new_minus_SIMPLIS_ps,SIMPLIS_directed_A,fixed_directed_A,periodic_directed_A,SIMPLIS_min_positive_V,periodic_min_signed_V,SIMPLIS_turn_ns,periodic_min_time_ns,independent_PWLC_residual_V,independent_continuous_residual_V,periodic_state,evidence"];
let matched=0,peakV=0,peakOld=0,peakTime=0,peakOldTime=0,peakOracle=0,peakTight=0;
for(const k of ["B","D","D2","D3","D4"]){
  const code=k==="D"?"D1":k,name=k+"_PSFB_"+(k==="B"?"22":"350")+"V";
  const file=path.join(root,name.replace(/^D\d/,"D"),name);
  const pr=JSON.parse(text(file+".cstudio")),v=P.values(pr.design).v,s=P.TASKS.bridgeSnapshot({kind:"psfb",v,pt:pr.at});
  const c={v,base:s,rev:pr.revision,settings:{}},cfg=Z.defaults(c),before=JSON.stringify(s);
  const r=Z.analyze(s,v,cfg),fixed=Z.analyze(s,v,{...cfg,model:"ideal"}),tight=Z.analyze(s,v,cfg,{tolerance:3e-10});
  assert.equal(JSON.stringify(s),before);assert(r.periodic&&r.closure<1e-7&&r.minIL>0&&r.circW>0);
  assert.equal(r.rows.length,4);assert.equal(r.rows.map(x=>x.incoming).join(","),"QA,QC,QB,QD");
  const edges=[],paths={},ns=cfg.lagNs;
  for(const [j,e] of r.rows.entries()){
    const o=obs.find(x=>x.case===code&&x.leg===e.leg);
    const find=law=>ind.find(x=>x.case===code&&x.leg===e.leg.toLowerCase()&&x.midpoint_law===law);
    const a=find("continuous"),pw=find("PWLC"),f=fixed.rows[j],t=tight.rows[j],sim=Math.max(0,o.raw_gate_V);
    assert.equal(o.gap_ns,ns);near(e.dt*1e9,ns,1e-8);assert.equal(cfg.leadNs,ns);
    const zvs=o.arrival_ns!=null;
    assert.equal(e.mode==="ZVS",zvs);assert.equal(e.first!=null,zvs);assert.equal(f.mode==="ZVS",zvs);
    matched++;
    const arrival=e.first==null?null:e.first*1e9,old=zvs?f.first*1e9:null;
    const diff=(e.residual-sim)*1e3,prev=(f.residual-sim)*1e3;
    peakV=Math.max(peakV,Math.abs(diff));peakOld=Math.max(peakOld,Math.abs(prev));
    peakOracle=Math.max(peakOracle,Math.abs(e.raw-a.raw_VDS_V)*1e3);
    peakTight=Math.max(peakTight,Math.abs(e.raw-t.raw)*1e3);
    near(e.raw,o.raw_gate_V,.012);near(e.I,o.directed_A,.000025);near(e.raw,t.raw,.0003);
    near(e.raw,a.raw_VDS_V,.0003);near(e.I,a.directed_A,2e-6);near(r.phase*1e9,a.lead_off_ns,.002);
    near(pw.raw_VDS_V,o.raw_gate_V,.001);near(e.minimum,a.min_raw_VDS_V,.0003);
    near(e.iaGate,j<2?a.ia_before_gate_A:a.ib_before_gate_A,2e-5);
    near(e.ibGate,j<2?a.ib_before_gate_A:a.ia_before_gate_A,2e-5);
    if(zvs){
      near(arrival,o.arrival_ns,.004);near(arrival,a.arrival_ns,.0001);near(arrival,t.first*1e9,.0001);
      peakTime=Math.max(peakTime,Math.abs(arrival-o.arrival_ns)*1e3);
      peakOldTime=Math.max(peakOldTime,Math.abs(old-o.arrival_ns)*1e3);
    }
    if(o.turn_ns!=null){
      assert.equal(e.mode,"Rebound");near(e.at*1e9,o.turn_ns,.02);near(e.minimum,o.positive_minimum_V,.006);
      assert(e.raw>e.minimum&&e.first==null);
    }
    if(!j&&k!=="B")assert(e.activeDiodes===1&&e.overlap&&e.iaGate>0&&e.ibGate>0);
    near(e.path[160],e.raw,1e-7);assert(e.path.every(Number.isFinite));
    if(j<2){
      paths[e.leg]=e.path.map(x=>+x.toFixed(6));
      checks.push([code,e.leg,ns,sim,f.residual,e.residual,prev,diff,o.arrival_ns,old,arrival,
        zvs?(old-o.arrival_ns)*1e3:null,zvs?(arrival-o.arrival_ns)*1e3:null,o.directed_A,f.I,e.I,
        o.positive_minimum_V,e.minimum,o.turn_ns,e.at*1e9,pw.residual_V,a.residual_V,e.mode,o.evidence]
        .map(x=>typeof x==="number"?num(x):x).join(","));
    }
    edges.push({off:e.q,on:e.incoming,pair:e.q+" → "+e.incoming,leg:e.leg,sign:[-1,1,1,-1][j],high:j<2,
      I:num(e.I),first:num(arrival),res:num(e.residual),mode:e.mode,warn:false,turn:e.mode==="Rebound"?num(e.at*1e9):null,
      floor:num(Math.max(0,e.minimum)),min:num(e.minimum),at:num(e.at*1e9),raw:num(e.raw),
      iaGate:num(e.iaGate),ibGate:num(e.ibGate)});
  }
  refs[k]={name,code,rev:pr.revision,ns,v:s.pt.Vg,q:num(r.rows[0].requiredQ*1e9),phase:num(r.phase*1e9),edges,paths};
  const csv=Z.csv(c,cfg,[r]);
  assert(!/Unavailable|NaN|Infinity|undefined/.test(csv));
  assert.equal(new Set(csv.trim().split(/\r?\n/).map(t=>t.split('","').length)).size,1);
  artifact(file+"_ZVS_Studio.csv",csv);
  console.log(code,r.rows.slice(0,2).map(e=>[e.mode,num(e.residual),num(e.first==null?null:e.first*1e9)]));
  if(k==="B"){
    const zero=Z.analyze(s,v,{...cfg,lagNs:0,leadNs:0});
    assert(zero.rows.every(e=>e.mode!=="ZVS"&&e.raw>0&&e.first==null));
    const late=Z.analyze(s,v,{...cfg,lagNs:200,leadNs:200});
    assert(late.rows[0].mode==="Released"&&late.rows[0].raw>22&&late.lossW===null);
    for(const bad of [{lagNs:-1},{leadNs:5000},{parPf:-1},{coss:"0,12\n1,5"},{model:"unknown"}])
      assert.throws(()=>Z.analyze(s,v,{...cfg,...bad}));
    for(const bad of [{doubler:true},{dt:1e-9},{RLLg:.01},{side:"secondary"},{Cb:1e-6}])
      assert.throws(()=>Z.analyze(s,{...v,...bad},cfg));
  }
}
assert.equal(matched,20);
const page=path.join(root,"ZVS_compare.html"),old=text(page);
assert(/const references=\{.*\};/.test(old));
artifact(page,old.replace(/const references=\{.*\};/,"const references="+JSON.stringify(refs)+";"));
artifact(path.join(__dirname,"comparison.csv"),checks.join("\n")+"\n");
console.log({matched,peakOld_mV:peakOld,peakNew_mV:peakV,peakOld_ps:peakOldTime,peakNew_ps:peakTime,
  peakIndependent_mV:peakOracle,peakRefinement_mV:peakTight});
