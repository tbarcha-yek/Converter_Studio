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
// nominalW freezes the corrected Studio calculation. pin is independently read from the
// SIMPLIS Efficiency Calculator with the release disabled. Null means no observation yet.
const cases = [
  {name:'A_FB_22V', id:'9A714E2E', vin:22, kind:'bridge', fc:15046, pm:77.93, gm:13.5092, f180:73260.5,
    peak:5.1047117, tPeak:18.086, vc:0.98488532, valley:4.9016651, tValley:15.01436, gate:3490.623, nominalW:57.323593, predictionW:57.325275, pin:null},
  {name:'B_PSFB_22V', id:'0FA77F06', vin:22, kind:'psfb', fc:14720, pm:78.10, gm:13.9174, f180:73427.8,
    peak:5.1063377, tPeak:18.279, vc:1.0007153, valley:4.8766984, tValley:20.32109, gate:3858.526, nominalW:57.804959, predictionW:57.806692, pin:null},
  {name:'C_FB_350V', id:'CABD98EC', vin:350, kind:'bridge', fc:14130, pm:79.34, gm:13.8162, f180:74712.1,
    peak:5.1100377, tPeak:23.086, vc:1.0328378, valley:4.90387, tValley:30.01487, gate:3251.607, nominalW:56.609275, pin:56.6513},
  {name:'D_PSFB_350V', id:'9D49E952', vin:350, kind:'psfb', fc:13783, pm:79.39, gm:14.4008, f180:74964.3,
    peak:5.1120525, tPeak:23.29, vc:1.0490639, valley:4.9001422, tValley:25.3611, gate:3641.855, nominalW:56.823881, pin:56.8739}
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
  if (row.predictionW !== undefined) near('export prediction W', exported.inputW, row.predictionW, 0.0001);
  if (row.pin !== null) near('SIMPLIS input W', exported.inputW, row.pin, 0.002);
  const expectedBias = vin === 350 ? (kind === 'bridge' ? 10.131 : 12.2488) : (kind === 'bridge' ? 0.04093 : 0.04817);
  for (const p of [studio, exported]) near('bias mW', p.tieW*1e3, expectedBias, expectedBias*0.001);
  if (process.env.BRIDGE_JSON === '1') {
    console.log(JSON.stringify({name, id, studio, exported, windingEstimate, observedInputW:row.pin,
      fx:ac.fx, pm:ac.pm, gm:gm.db, phaseCross:gm.f, duty:e.D,
      preRipple:y.vo.reduce((x,a,i)=>y.t[i]<0?Math.max(x,a):x,-Infinity)
                -y.vo.reduce((x,a,i)=>y.t[i]<0?Math.min(x,a):x,Infinity),
      peak:y.vo[hi], tPeak:y.t[hi], valley:y.vo[lo], tValley:y.t[lo]-q.restore}));
    return;
  }
  console.log(`PASS ${name} ${id}   ${ac.fx.toFixed(2)} Hz   ${ac.pm.toFixed(3)}°   ${gm.db.toFixed(4)} dB` +
    `   peak ${y.vo[hi].toFixed(7)} V   Studio ${studio.inputW.toFixed(6)} W   export prediction ${exported.inputW.toFixed(6)} W   measured ${row.pin === null ? 'pending' : row.pin+' W'}`);
}

for (const row of cases) {
  try { exercise(row); }
  catch (err) {
    console.error('FAIL', row.name, err.stack);
    process.exitCode = 1;
  }
}
