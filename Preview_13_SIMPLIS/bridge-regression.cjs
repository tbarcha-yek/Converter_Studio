#!/usr/bin/env node
// Node 18+ from the repository root. Optional arguments are the HTML file and the fixture folder.
// Exercises Studio's embedded engine. SIMPLIS observations are frozen reference values.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(process.argv[2] || 'Converter_Studio_Preview_11.html', 'utf8');
const folder = process.argv[3] || 'Preview_13_SIMPLIS';
const sandbox = vm.createContext({console, TextEncoder, TextDecoder, structuredClone, performance, setTimeout, clearTimeout});
sandbox.self = sandbox;
for (const [, code] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (code.includes('/* refs.js')) break;
  if (code.startsWith('/*')) vm.runInContext(code, sandbox);
}
const P = sandbox.PCM;

// Divider probe and load-release peak from the SIMPLIS imports, with VC measured before release.
// The restore minimum and gate intervals below are design regression targets, in V, us and ns.
// nominalW and predictionW freeze the original baseline and export calculations.
// pin, dissipation and efficiency come from the SIMPLIS Efficiency Calculator
// with I_STEP disabled. Keep its independently rounded readings intact.
const cases = [
  {name:'A_FB_22V', id:'9A714E2E', vin:22, kind:'bridge', fc:15046, pm:77.93, gm:13.5092, f180:73260.5,
    peak:5.1047117, tPeak:18.086, vc:0.98488532, valley:4.9016651, tValley:15.01436, gate:3490.623, nominalW:57.323593, predictionW:57.325275,
    pin:57.325, dissipation:7.32497, efficiency:87.22},
  {name:'B_PSFB_22V', id:'0FA77F06', vin:22, kind:'psfb', fc:14720, pm:78.10, gm:13.9174, f180:73427.8,
    peak:5.1063377, tPeak:18.279, vc:1.0007153, valley:4.8766984, tValley:20.32109, gate:3858.526, nominalW:57.804959, predictionW:57.806692,
    pin:57.8051, dissipation:7.80513, efficiency:86.50},
  {name:'C_FB_350V', id:'CABD98EC', vin:350, kind:'bridge', fc:14130, pm:79.34, gm:13.8162, f180:74712.1,
    peak:5.1100377, tPeak:23.086, vc:1.0328378, valley:4.90387, tValley:30.01487, gate:3251.607, nominalW:56.609275, predictionW:56.651481,
    pin:56.6513, dissipation:6.65132, efficiency:88.26},
  {name:'D_PSFB_350V', id:'9D49E952', vin:350, kind:'psfb', fc:13783, pm:79.39, gm:14.4008, f180:74964.3,
    peak:5.1120525, tPeak:23.29, vc:1.0490639, valley:4.9001422, tValley:25.3611, gate:3641.855, nominalW:56.823881, predictionW:56.874585,
    pin:56.8739, dissipation:6.87387, efficiency:87.91}
];

function near(label, got, expected, tolerance) {
  assert(Number.isFinite(got) && Math.abs(got - expected) <= tolerance,
    `${label} = ${got}, expected ${expected} ± ${tolerance}`);
}

// Keep the exact exported topology, loss paths, probes and programmed stimulus. A solver change can
// affect the initial estimates for inductors and capacitors. Preserve the existence of those fields.
function circuit(net) {
  return net.split(/\r?\n/).filter(x => x && !x.startsWith('*'))
    .map(x => x.replace(/^(L_|C_)(.+) IC=-?[\d.e+\-]+$/, '$1$2 IC=<initial>'));
}

// Frozen current targets from an independent quadrature of the 13.1 export orbits.
// The checks used 392 samples per state plus commutation refinement, V/R for each
// switch and the separate reverse VPWLR. A second, 512-point baseline replay
// supplies the device and storage voltages. These are internal regression targets.
// The SIMPLIS observations in cases[] cover the converter terminals only.
const stress = {
  A_FB_22V:    {primary:3.138190, peak:4.137969, secondary:6.519156, choke:10.006833, cap:0.357258,
    switchA:2.216882, switchC:2.216882, reverseA:0.097809, reverseC:0.097809, capV:5.000930, qaV:24.08276,
    rectR:15.690595, rectF:0.606272, chokeV:2.486604},
  B_PSFB_22V:  {primary:3.684916, peak:4.132124, secondary:6.975278, choke:10.006533, cap:0.348990,
    switchA:2.599357, switchC:2.595940, reverseA:0.180732, reverseC:0.224509, capV:5.000912, qaV:24.07249,
    rectR:15.526420, rectF:0.606127, chokeV:2.404410},
  C_FB_350V:   {primary:0.201981, peak:0.277096, secondary:6.428581, choke:10.009046, cap:0.412963,
    switchA:0.142704, switchC:0.142704, reverseA:0.006909, reverseC:0.006909, capV:5.001045, qaV:352.00554,
    rectR:16.860327, rectF:0.607259, chokeV:3.072118},
  D_PSFB_350V: {primary:0.247295, peak:0.276529, secondary:6.997295, choke:10.008595, cap:0.402186,
    switchA:0.174467, switchC:0.174231, reverseA:0.012608, reverseC:0.015124, capV:5.001020, qaV:352.00498,
    rectR:16.651742, rectF:0.607069, chokeV:2.967699}
};

function checkComponents({name,kind}, net, p) {
  // Exact references from the shipped power stage. The source, load, ideal
  // transformer, current readers and control network have their own accounting.
  const expected = new Map();
  const deviceModels = new Map();
  for (const m of net.matchAll(/^\.MODEL (\S+) VCSW ROFF=(\S+) RON=(\S+)/gm))
    deviceModels.set(m[1], {off:Number(m[2]), on:Number(m[3])});
  for (const line of net.split('pulse-width modulators')[0].split(/\r?\n/)) {
    const [ref,,,value,,modelName] = line.split(/\s+/);
    if (ref === 'R_RLOAD') continue;
    const group = ref.startsWith('R_NUM') ? 'bias' : ref.startsWith('R_') ? 'resistor'
      : /^[CL]_/.test(ref) ? 'storage' : ref.startsWith('S_') ? 'switch'
      : ref.startsWith('!R_') ? 'diode' : null;
    if (group) expected.set(ref, {group, ohm:Number(value), modelName});
  }
  const parts = p.components;
  assert(Array.isArray(parts), 'missing components');
  assert.deepEqual(Array.from(parts, x => x.ref).sort(), [...expected.keys()].sort(), 'power stage reference set');
  const byRef = new Map(parts.map(x => [x.ref,x]));
  const sum = (key, filter=()=>true) => parts.reduce((a,x) => a + (filter(x) ? x[key] : 0), 0);
  for (const x of parts) {
    const {ref, group} = x, model = expected.get(ref);
    assert.equal(group, model.group, ref);
    const isResistance = group === 'resistor' || group === 'bias';
    assert.equal(x.voltageSource, isResistance && !(ref==='R_NUM1' && kind==='psfb') ? 'export' : 'baseline', ref+' voltage source');
    for (const key of ['rmsA','peakA','minV','maxV','peakV','lossW','stageW','numericalW'])
      assert(Number.isFinite(x[key]), ref+' invalid '+key);
    assert(x.minV <= x.maxV && x.rmsA >= 0 && x.peakA >= x.rmsA-1e-12, ref+' invalid extrema');
    near(ref+' peak V', x.peakV, Math.max(Math.abs(x.minV), Math.abs(x.maxV)), 1e-9);
    near(ref+' total W', x.lossW, x.stageW+x.numericalW, 1e-10);
    assert(x.lossW>=0 && x.stageW>=0, ref+' negative loss');
    if (isResistance) {
      near(ref+' RMS loss W', x.lossW, model.ohm*x.rmsA**2, 1e-10);
      near(ref+' peak V from I R', x.peakV, x.peakA*model.ohm, 1e-8);
      near(ref+' loss assignment', group === 'bias' ? x.stageW : x.numericalW, 0, 1e-12);
    }
    if (group === 'switch') {
      // Off-state RMS current squared is Poff / Roff. Only the remaining
      // mean square current contributes to the channel's on-state loss.
      const {off, on} = deviceModels.get(model.modelName);
      near(ref+' channel W', x.stageW, on*(x.rmsA**2 - x.numericalW/off), 1e-10);
    }
    if (group === 'storage') {
      near(ref+' ideal loss W', x.lossW, 0, 1e-12);
      const esr = byRef.get('R_S_'+ref.slice(2));
      if (esr) {
        near(ref+' series RMS A', x.rmsA, esr.rmsA, 1e-10);
        near(ref+' series peak A', x.peakA, esr.peakA, 1e-10);
      }
    }
  }
  near('parts stage sum W', sum('stageW'), p.stageW, 1e-9);
  near('parts numerical sum W', sum('numericalW'), p.numericalW, 1e-9);
  near('total from parts W', sum('lossW')+p.feedbackW+p.residualW, p.lossW, 1e-9);
  near('winding voltage consistency', byRef.get('R_NUM1').peakV, byRef.get('L_IM').peakV, 0.0001);
  near('winding shunt W', byRef.get('R_NUM1').lossW, p.windingW, 1e-11);
  near('off paths W', sum('numericalW', x=>x.group==='switch'), p.switchOffW, 1e-10);
  near('blocked paths W', sum('numericalW', x=>x.group==='diode'), p.blockingW, 1e-10);
  near('resistance loss W', sum('stageW', x=>x.group==='resistor'), p.passiveW, 1e-10);

  const t = stress[name], pri = kind === 'bridge' ? 'R_R10' : 'R_S_IP';
  const rms = (ref, target) => near(ref+' RMS A', byRef.get(ref).rmsA, target, 5e-5);
  rms(pri,t.primary);
  near(pri+' peak A', byRef.get(pri).peakA, t.peak, 5e-5);
  rms('L_IL',t.choke);
  rms('C_VC',t.cap);
  near('C_VC excludes ESR', byRef.get('C_VC').maxV, t.capV, 2e-5);
  near('L_IL excludes series resistance', byRef.get('L_IL').maxV, t.chokeV, .001);
  near('S_QA blocking V', byRef.get('S_QA').maxV, t.qaV, .001);
  for (const leg of 'ABCD') {
    const q = 'S_Q'+leg, rev = '!R_REV_Q'+leg, first = 'AB'.includes(leg);
    rms(q, first ? t.switchA : t.switchC);
    rms(rev, first ? t.reverseA : t.reverseC);
    near(rev+' minimum V', byRef.get(rev).minV, -byRef.get(q).maxV, 1e-9);
    near(rev+' maximum V', byRef.get(rev).maxV, -byRef.get(q).minV, 1e-9);
  }
  for (const leg of 'AB') {
    const rect = '!R_D'+leg, d = byRef.get(rect);
    rms('L_I'+leg,t.secondary);
    rms(rect,t.secondary);
    // Each diode conducts about 5 A on average. Forward current through
    // 10 milliohms adds to the 0.5 V knee. Negative voltage is reverse bias.
    near(rect+' reverse blocking V', d.minV, -t.rectR, 0.001);
    near(rect+' forward peak V', d.maxV, t.rectF, 1e-6);
    near(rect+' conduction W', d.stageW, 2.5+0.01*t.secondary**2, 0.0002);
  }
  // The two center-tapped legs must agree after half-cycle translation.
  near('matched rectifier blocking V', byRef.get('!R_DA').minV, byRef.get('!R_DB').minV, 1e-5);
}


function exercise(row) {
  const {name, kind, vin, id} = row;
  const read = suffix => fs.readFileSync(path.join(folder, name, name + suffix), 'utf8');
  const {design, at:pt, revision, fitted} = JSON.parse(read('.cstudio'));
  assert.equal(design.kind, kind);
  assert.equal(design.name, name);
  assert.equal(revision, id);
  assert.deepEqual(pt, {Vg:vin, Io:10});
  const pop = read('_POP.csv');
  assert(pop.includes('revision,id,r' + id + ',') && pop.includes('injection,id,B_OUT_FBT_raw,'));
  const drawing = read('.sxsch').toUpperCase(), net = read('.net');
  assert.equal(drawing.split('ATTRIBUTES TYPE=SYMBOL NAME="BODE_PROBE2"').length-1, 3);
  for (const directive of ['.POP TRIG_GATE=!D_POP TRIG_COND=0_TO_1 MAX_PERIOD=3E-5',
    '.AC DEC 200 40 100000', '.TRAN 0.001 0']) {
    assert(drawing.includes(directive) && net.toUpperCase().includes(directive), name+' '+directive);
  }
  const v = P.values(design).v;
  for (const key of ['Np','Ns','Lm','Llk','L','C','Ri','Rpri','R1','R2','C1','C2','Se','td','Fs']) {
    near(key, v[key], fitted[key], 1e-10 * Math.abs(fitted[key]));
  }
  const s = P.simplis.spec(kind, v, pt, {level:'model'});
  const deck = P.simplis.deck(s, {name, density:200, linkedPort:'Tdivider', dividerInjection:true,
    f2:0.5/s.Ts, step:{dI:v.dI, tI:v.tI || 0, Io:pt.Io, back:true}});
  assert.deepEqual(circuit(deck.text), circuit(net));
  const e = s.e;
  assert.equal(s.Nph, 2);
  near('clock period', s.Ts, 5e-6, 1e-15);
  near('switch period', e.T, 10e-6, 1e-15);
  assert(Math.max(...e.multipliers().map(z => z.abs())) < 1, 'unstable periodic orbit');
  near('regulated voltage', e.mean('out'), 5, 2e-5);
  near('mean primary voltage', e.mean('pl') - e.mean('p2'), 0, vin*1e-6);
  for (const leg of ['p1','p2']) near(leg + ' common mode', e.mean(leg), vin/2, 1e-3);

  // Integrate both diagonal overlaps from the closed-loop orbit itself. State 1 is a diode,
  // state 2 is a conducting gate. PSFB transfer duty includes the leading leg dead time.
  const overlap = [0, 0];
  let off = 0;
  for (const {key, dur} of e.logCl) {
    if (dur <= 0) continue;
    const [a,b,c,d] = ['QA','QB','QC','QD'].map(k => key[e.names.indexOf(k)] === 2);
    assert(!(a && b || c && d), 'same-leg cross conduction');
    if (a && d) overlap[0] += dur;
    if (b && c) overlap[1] += dur;
    if (!a && !b && !c && !d) off += dur;
  }
  if (kind === 'bridge') {
    // With all four gates open, the two equal bias dividers fix the midpoint.
    // Check the instantaneous common mode, since a cycle mean can hide drift.
    const n = e.net;
    for (const {key,dur} of e.logCl) {
      if (dur <= 0 || ['QA','QB','QC','QD'].some(id => key[e.names.indexOf(id)] !== 0)) continue;
      const [ax,au] = n.vrow(key,'p1','0'), [bx,bu] = n.vrow(key,'p2','0');
      for (let i=0; i<ax.length; ++i) near('isolated midpoint state term',ax[i]+bx[i],0,1e-5);
      near('isolated midpoint V', (au[0]+bu[0])*vin + au[2]+bu[2], vin, 5e-5);
    }
  }
  const dead = kind === 'psfb' ? 30 : 0;
  near('dead time ns', (v.tdz ?? 0)*1e9, dead, 0.01);
  near('duty time ns', e.D*s.Ts*1e9, row.gate, 0.5);
  for (const duration of overlap) near('diagonal overlap ns', duration*1e9, row.gate-dead, 0.5);
  assert.equal(off > 0, kind === 'bridge');

  const divider = Object.assign(Object.create(e), {Tm:z => e.Tdivider(z)});
  const ac = P.crossover(divider, {which:'Tm', fmin:40, npts:320});
  const gm = P.tmGainMargin(divider, 40, 0.499999/s.Ts);
  assert.equal(ac.all.length, 1);
  assert.equal(gm.all.length, 1);
  near('crossover Hz', ac.fx, row.fc, 3);
  near('phase margin deg', ac.pm, row.pm, 0.03);
  near('gain margin dB', gm.db, row.gm, 0.004);
  near('phase crossing Hz', gm.f, row.f180, 12);

  const q = deck.stimulus;
  const y = P.TASKS.step({kind, v, pt, from:pt.Io, to:pt.Io+q.change, rate:Math.abs(q.change)/q.ramp,
    cycles:q.cycles, phase:0, exportPre:q.pre, restore:q.restore});
  assert(y.whole && !y.tripped && !y.limits, 'incomplete or current-limited transient');
  near('release from run start', -y.t[0], 50e-6, 1e-12);
  near('restore from release', q.restore, 450e-6, 1e-12);
  near('end from release', y.t.at(-1), 950e-6, 1e-12);
  let hi = -1, lo = -1;
  for (let i=0; i<y.t.length; ++i) {
    assert(Number.isFinite(y.vo[i]) && Number.isFinite(y.vc[i]) && Number.isFinite(y.t[i]));
    if (y.t[i] < 0) continue;
    if (y.t[i] < q.restore) {
      if (hi < 0 || y.vo[i] > y.vo[hi]) hi = i;
    } else if (lo < 0 || y.vo[i] < y.vo[lo]) lo = i;
  }
  near('release peak V', y.vo[hi], row.peak, 20e-6);
  near('time to peak us', y.t[hi]*1e6, row.tPeak, 0.03);
  near('restore minimum V', y.vo[lo], row.valley, 20e-6);
  near('time to minimum us', (y.t[lo]-q.restore)*1e6, row.tValley, 0.03);

  const {studio, exported, windingEstimate} = P.TASKS.bridge131({kind, v, pt, level:"model"});
  assert.equal(windingEstimate, kind === 'psfb');
  for (const p of [studio, exported]) {
    near('loss at terminals W', p.inputW-p.outputW, p.lossW, 1e-8);
    near('numerical paths W', p.tieW+p.windingW+p.switchOffW+p.blockingW, p.numericalW, 1e-9);
    near('converter stage W', p.passiveW+p.conductionW, p.stageW, 1e-9);
    // A missing 1 GΩ winding branch at 350 V contributed about 76 µW. Demand closure
    // finer than the branch itself, even when the reported branch field is nonzero.
    const bound = vin === 350 && p === exported ? Math.min(60e-6, 0.8*p.windingW) : 100e-6;
    near('power balance W', p.stageW+p.numericalW+p.feedbackW, p.lossW, bound);
    near('efficiency %', p.efficiencyPct, 100*p.outputW/p.inputW, 1e-6);
    near('load W', p.outputW, 50, 2e-4);
    assert(p.lossW > p.tieW && p.tieW > 0);
  }
  near('nominal artificial paths W', studio.numericalW, studio.tieW, 1e-12);
  near('exported divider W', exported.feedbackW, 1.25e-3, 1e-6);
  assert(exported.switchOffW > 0 && exported.blockingW > 0 && exported.windingW > 0);
  if (vin === 350) near('winding shunt µW', exported.windingW*1e6, 80, 7);
  near('Studio input W', studio.inputW, row.nominalW, 2e-4);
  // Check that this baseline uses the same source convention as Parts stress.
  near('source mean W', studio.inputW, vin*e.Iin(), 25e-6);
  near('VC against SIMPLIS V', exported.vcV, row.vc, 25e-6);
  near('export prediction W', exported.inputW, row.predictionW, 0.0001);
  near('SIMPLIS input W', exported.inputW, row.pin, 0.002);
  near('SIMPLIS dissipation W', exported.lossW, row.dissipation, 0.002);
  assert.equal(exported.efficiencyPct.toFixed(2), row.efficiency.toFixed(2), 'displayed SIMPLIS efficiency');
  const expectedBias = vin === 350 ? (kind === 'bridge' ? 10.131 : 12.2488) : (kind === 'bridge' ? 0.04093 : 0.04817);
  for (const p of [studio, exported]) near('bias mW', p.tieW*1e3, expectedBias, expectedBias*0.001);
  checkComponents(row, net, exported);
  if (process.env.BRIDGE_JSON === '1') {
    console.log(JSON.stringify({name, id, studio, exported, windingEstimate, observedInputW:row.pin,
      observedOutputW:50, observedLossW:row.dissipation, observedEfficiencyPct:row.efficiency,
      fx:ac.fx, pm:ac.pm, gm:gm.db, phaseCross:gm.f, duty:e.D,
      preRipple:y.vo.reduce((x,a,i)=>y.t[i]<0?Math.max(x,a):x,-Infinity)
                -y.vo.reduce((x,a,i)=>y.t[i]<0?Math.min(x,a):x,Infinity),
      peak:y.vo[hi], tPeak:y.t[hi], valley:y.vo[lo], tValley:y.t[lo]-q.restore}));
    return;
  }
  console.log(`PASS ${name} ${id}   ${ac.fx.toFixed(2)} Hz   ${ac.pm.toFixed(3)}°   ${gm.db.toFixed(4)} dB` +
    `   peak ${y.vo[hi].toFixed(7)} V   Studio ${studio.inputW.toFixed(6)} W   export prediction ${exported.inputW.toFixed(6)} W   measured ${row.pin} W` +
    `   loss ${exported.lossW.toFixed(6)} W   efficiency ${exported.efficiencyPct.toFixed(2)}%`);
}

for (const row of cases) {
  try { exercise(row); }
  catch (err) {
    console.error('FAIL', row.name, err.stack);
    process.exitCode = 1;
  }
}
