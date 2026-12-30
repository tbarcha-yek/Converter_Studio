// Run from Source with node tests/electrical/verify_injections.js [trusted build.html]
// Check the shipped worker tasks against the original exact model, independently
// of the plotting helpers. The comparison uses signed T internally and R = -T
// for the raw display. Never substitute an artificial sample at zero frequency.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../..");
const html = fs.readFileSync(process.argv[2] || path.join(root,"Converter_Studio.html"), "utf8");
const ctx = vm.createContext({console});
ctx.self = ctx;
for (const [,script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (script.includes("/* refs.js")) break;
  if (script.startsWith("/*")) vm.runInContext(script,ctx);
}
const P = ctx.PCM;
assert(P?.TASKS?.point && P.TASKS.compareCuts, "Missing loop comparison tasks");
const db = z => 20 * Math.log10(Math.hypot(z.re,z.im));
const deg = (x,y) => Math.atan2(y,x)*180/Math.PI;
const raw = z => deg(-z.re,-z.im);
const wrap = x => x - 360*Math.round(x/360);
const near = (a,b,tol,key) => assert.ok(Number.isFinite(a) && Math.abs(a-b) <= tol,
  key + " expected " + b + " ± " + tol + ", got " + a);

// Archived Preview 4 solver, measured at the saved project bias. Rows contain
// first falling crossover [Hz], PM [deg], Bode GM [dB] and critical frequency [Hz].
// The droop variant changes only Rdrp and Cdrp before fitting the design.
const cases = [
  {id:"01", sampled:12.56996275,
    Tv:[18839.3098,78.89655,14.27737,98899.1611],
    Tm:[18783.9737,78.18696,13.93955,99151.8469]},
  {id:"08", sampled:16.55111877,
    Tv:[59526.0968,63.07901,16.46197,244584.6822],
    Tm:[59514.5262,63.06246,16.47525,244647.0742]},
  {id:"08", droop:true, sampled:16.52597384,
    Tv:[60045.4988,61.99206,16.43816,243635.2008],
    Tm:[60033.9312,61.97562,16.45128,243696.7670],
    Tdivider:[60406.0129,62.91205,16.51073,244509.0502]}
];
function fixture(id,droop) {
  const dir = path.join(root,"examples");
  const file = fs.readdirSync(dir).find(f=>f.startsWith(id+"_") && f.endsWith(".cstudio"));
  const {design,at} = JSON.parse(fs.readFileSync(path.join(dir,file),"utf8"));
  if (droop) Object.assign(design.own,{Rdrp:392,Cdrp:47e-9});
  const v = P.values(design).v;
  return {kind:design.kind,v,pt:at,min:10,max:v.Fs*.499999};
}
for (const ref of cases) {
  const job = fixture(ref.id,ref.droop);
  const label = ref.id + (ref.droop ? " with droop" : " as saved");
  assert.equal(job.v.RLLg > 0, !!ref.droop);
  const saved = JSON.stringify(job);
  const {c,comp,opt} = P.build(job.kind,job.v,job.pt);
  const e = c.exact(comp,opt);
  const x = P.TASKS.point(job);
  const cuts = P.TASKS.compareCuts(job);
  const after = P.TASKS.point({...job,curves:false});
  assert.equal(JSON.stringify(job),saved,"Comparisons must not modify the design");
  assert.equal(x.stable,true);
  near(x.gm,ref.sampled,.0001,"archived sampled GM");
  const [factor,f] = e.gainMargin(500);
  near(x.gm,20*Math.log10(factor),1e-7,"sampled GM");
  near(x.fz,f,.001,"sampled instability frequency");
  for (const key of ["D","Vc","fx","pm","gm","fz","radius"])
    near(after[key],x[key],1e-7,"unchanged " + key);
  assert(x.f.every(f=>f>0));
  assert.deepEqual(Array.from(cuts,r=>r.name).sort(),["Tdivider","Tm","Tv"]);
  for (const r of cuts) {
    const name = r.name;
    assert(!r.error,r.error);
    const [fc,pm,gm,fg] = ref[name] || ref.Tm;
    near(r.fx,fc,.01,name+" crossover");
    near(r.pm,pm,.0001,name+" PM");
    near(r.gm.db,gm,.0001,name+" GM");
    near(r.gm.f,fg,.01,name+" phase crossing");
    assert.equal(r.cross.length,1);
    assert.equal(r.cross[0][2],"down");
    near(r.cross[0][0],r.fx,.001,"first crossing frequency");
    near(r.cross[0][1],r.pm,.0001,"first crossing PM");

    // Check the complex response directly at the reported frequencies.
    const at = hz => e[name](P.jw(hz));
    const start = at(.1), unity = at(r.fx), critical = at(r.gm.f);
    const finiteLF = name==="Tdivider" && ref.droop;
    const limit = finiteLF ? 180 : 90;
    assert(Number.isFinite(x.lowAngle[name]));
    near(x.lowAngle[name]+180,limit,1e-8,"raw low-frequency limit");
    near(wrap(raw(start)-limit),0,.02,"raw phase at 0.1 Hz");
    near(db(at(.01))-db(start),finiteLF?0:20,.01,"gain change one decade lower");
    near(db(unity),0,1e-6,"unity magnitude");
    near(180+deg(unity.re,unity.im),r.pm,1e-6,"signed PM");
    near(raw(unity),r.pm,1e-6,"raw PM");
    near(wrap(raw(critical)),0,1e-5,"positive-real raw crossing");
    near(-db(critical),r.gm.db,1e-6,"physical Bode GM");
    const i = x.f.findIndex(hz=>hz>=10000);
    const direct = at(x.f[i]);
    near(x[name].re[i],direct.re,1e-8,"signed real sample");
    near(x[name].im[i],direct.im,1e-8,"signed imaginary sample");
    console.log("PASS",label,name,"raw limit",limit,"deg, fc",r.fx.toFixed(3),
      "Hz, PM",r.pm.toFixed(3),"deg, Bode GM",r.gm.db.toFixed(4),"dB");
  }
  if (ref.droop) {
    const at = name=>e[name](P.jw(10000));
    near(raw(at("Tdivider"))-raw(at("Tm")),10.36621,.001,"10 kHz difference with droop");
  } else {
    for (const f of [100,1e4,.4*job.v.Fs])
      near(e.Tm(P.jw(f)).sub(e.Tdivider(P.jw(f))).abs(),0,1e-7,"single-path return");
  }
  console.log("PASS",label,"sampled GM",x.gm.toFixed(4),"dB, unchanged bias and stability");
}
// At a single unloaded tap, the ideal series-source analyzer gives the same
// return at either cut. Physical divider loading can alter this result.
// A sweep that ends before the critical phase must not claim a Bode GM.
const forward = fixture("03");
forward.max = 30000;
const point = P.TASKS.point(forward), rows = P.TASKS.compareCuts(forward);
const upper=0.5/P.build(forward.kind,forward.v,forward.pt).c.Ts;
assert(point.Tdivider && point.lowAngle.Tm===point.lowAngle.Tdivider);
assert.deepEqual(Array.from(rows,r=>r.name).sort(),["Tdivider","Tm","Tv"]);
for (const k of ["re","im"]) for (const [i,f] of point.f.entries()) {
  if (f<upper) assert.equal(point.Tdivider[k][i],point.Tm[k][i]);
}
for (const r of rows) {
  assert(!r.error,r.error);
  assert(Number.isFinite(r.fx) && r.fx<forward.max);
  assert.equal(r.gm,null);
}
console.log("PASS 03 ideal unloaded forward divider equals command, no phase crossing in limited sweep");

// Force a physical cut explicitly. Check both the numeric deck and the named
// pins recovered from the drawing, including any intermediary sense probe.
function checkExport(spec,port,explicitReset=false,raw=false){
  const divider=port==="Tdivider", sense=spec.cs.sense;
  const tap=Array.isArray(sense)?"FBM":sense==="first"?"V1":"OUT";
  const drive=divider?"FBT":"VC", ret=divider?tap:"VCA";
  const deck=P.simplis.deck(spec,{linkedPort:port,explicitReset,dividerInjection:divider});
  const X=P.sxsch, sheet=X.sheet(deck.text,{more:deck.about,subs:deck.chips,bassoPhase:raw});
  const read=X.read(sheet.text), pins=ref=>Array.from(read.parts.find(p=>p.ref===ref).nets);
  const diff=X.differs(deck.text,sheet.text,deck.chips);
  assert.equal(diff.length,0,diff.join(" / "));
  assert.equal(read.faults.length,0,read.faults.join(" / "));
  assert.equal(read.parts.filter(p=>p.ref==="V_INJ").length,1);
  assert.deepEqual(pins("V_INJ"),[drive,ret]);
  const loop=read.probes.find(r=>r.ref==="PROBE_LOOP");
  assert.equal(loop.props.TEXT,(raw?"":"-")+ret+"/"+drive);
  assert.equal(loop.props.PHASE_VERTICAL,raw?"0":"1");
  assert.equal(loop.props.PROBE_DISABLED,"false");
  assert.deepEqual(Array.from(loop.nets),[ret,drive]);
  assert.equal(typeof spec.e[port],"function");
  assert(Number.isFinite(spec.e[port](P.jw(.05/spec.Ts)).abs()));
  const factors=Array.from(read.probes).filter(p=>p!==loop);
  assert.deepEqual(factors.map(p=>p.nets[0]).concat(drive).sort(),
                   factors.map(p=>p.nets[1]).concat(ret).sort());
  return pins;
}

// Independently check the signed return against rail voltages from the closed
// switching model driven at the command. For a split, the test source first
// sees the physical divider impedance and the parallel Rh, Ch combination.
for (const [id,fb,amp] of [["03","load","op"],["07","first","op"],["07","load","op"],
                          ["07","split","op"],["07","split","gm"]]) {
  const job=fixture(id);
  job.v.fb=fb;
  if(amp==="gm")Object.assign(job.v,{amp,gm:.001,kd:1,Vref:2.5});
  const spec=P.simplis.spec(job.kind,job.v,job.pt,{level:"model"});
  const {e,comp,amp:a}=spec;
  assert.equal(typeof e.Tdivider,"function");
  for (const port of ["Tm","Tdivider"]) {
    const divider=port==="Tdivider", tap=fb==="split"?"FBM":fb==="first"?"V1":"OUT";
    const pins=checkExport(spec,port);
    assert.equal(pins(amp==="gm"?"R_TOP":"R_IN")[0],divider?"FBT":tap);
    if(fb==="split"){
      assert.deepEqual(pins("R_H"),["OUT","FBM"]);
      assert.deepEqual(pins("C_H"),["V1","FBM"]);
    }
  }
  let worst=0;
  for(const f of [100,1000,10000,.4*job.v.Fs]){
    const s=P.jw(f), z=e._s(s), output=e.lin(e.loop(),z,[{vc:1}]).out;
    const drive=P.polyval(comp[0],z).div(P.polyval(comp[1],z)).neg();
    const out=output.get(0,0).mul(drive), first=e.first && output.get(2,0).mul(drive);
    // V_INJ = FBT - tap = 1 V, T = -tap / FBT.
    const measured=e.Tdivider(s), fbt=measured.add(1).inv(), tap=fbt.sub(1);
    let residual;
    if(fb==="split"){
      const rin=amp==="gm" ? a.Rtop+a.Rbot : a.R1;
      const parallel=z.mul(a.Rh*a.Ch).add(1), attenuation=parallel.div(parallel.add(a.Rh/rin));
      const rCurrent=tap.sub(out.mul(attenuation)), cCurrent=tap.sub(first.mul(attenuation)).mul(z).mul(a.Rh*a.Ch);
      residual=rCurrent.add(cCurrent).add(fbt.mul(a.Rh/rin)); // sum of currents times Rh
      assert(measured.sub(e.Tm(s)).abs()>1e-6);
    }else residual=tap.sub(fb==="first" ? first : out);
    worst=Math.max(worst,residual.abs());
  }
  near(worst,0,1e-9,"independent KCL residual");
  console.log("PASS",id,fb,amp,"normalized residual",worst);
}
// A TL431 with a separate LED path and a generic current-dependent reference
// lack the one-port assumption used by the Circuit divider result.
for(const [id,changes] of [["07",{amp:"opto",RLED:200,C1:100e-9,Ru:10000,CTR:1,Rpu:1000,
  Coc:4.2e-9,tau0:1.6e-6,Vdd:5,Voff:1.4,kd:3,C2:0}],["01",{RLLg:.0002,tLL:1e-5,rect:"diode"}]]){
  const job=fixture(id);
  Object.assign(job.v,changes);
  const {c,comp,opt}=P.build(job.kind,job.v,job.pt),e=c.exact(comp,opt);
  assert.equal(typeof e.Tdivider,"undefined");
  const x=P.TASKS.point(job);
  assert(!x.error && x.Tm && !x.Tdivider && !("Tdivider" in x.lowAngle));
  console.log("PASS",id,"no unsupported divider trace");
}
// Every library recipe supports a generic AC model. Vary the explicit
// two-switch reset only on the topologies with that option.
let checked=0;
for(const design of P.EXAMPLES){
  const v=P.values(design).v;
  const spec=P.simplis.spec(design.kind,v,{Vg:v.Vg1,Io:v.Io},{level:"model"});
  const resets=["forward2","flyback2"].includes(design.kind)?[true,false]:[false];
  for(const explicit of resets)for(const port of ["Tm","Tdivider"])for(const raw of [false,true]){
    checkExport(spec,port,explicit,raw);
    checked++;
  }
}
assert(P.EXAMPLES.length>=20 && checked>=104);
console.log("PASS",P.EXAMPLES.length,"library recipes,",checked,"linked schematic readbacks with both phase signs");
console.log("PASS Standalone engine regressions. No SIMPLIS solver run.");
