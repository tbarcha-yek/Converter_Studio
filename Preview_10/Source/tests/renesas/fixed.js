// Offline checks of held component values, format-2 migration and bank equations.
// Run from the source tree after rebuilding the standalone HTML.
"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs");
const path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, "../..");
const html = fs.readFileSync(process.argv[2] || path.join(root, "Converter_Studio.html"), "utf8");
const ctx = vm.createContext({ console });
ctx.self = ctx;
for (const [, script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (script.includes("/* refs.js")) continue;
  if (script.includes("var Studio;")) { vm.runInContext(script, ctx); break; }
  if (script.startsWith("/*")) vm.runInContext(script, ctx);
}
const P = ctx.PCM, S = ctx.Studio;
assert(P && S && P.simplis);
const example = JSON.parse(fs.readFileSync(path.join(root, "examples/08_Buck_FourPhase_DCR.cstudio"), "utf8"));
const copy = x => JSON.parse(JSON.stringify(x));
const near = (actual, expected) => assert.ok(Number.isFinite(actual) &&
  Math.abs(actual - expected) <= Math.max(1e-24, Math.abs(expected) * 1e-9), actual + " vs " + expected);
function hold(d) {
  const q = P.fixed(d, P.values(d));
  q.fixed = {mine: Object.keys(d.own), filter: []};
  return q;
}
function checkTotals(v) {
  if (v.bank) {
    near(v.C, v.Cone * v.nC);
    near(v.Rc, v.Rone / v.nC);
    near(v.Lesl, v.Lone / v.nC);
  }
  if (v.ncer > 0) {
    near(v.Ccer, v.Ccer1 * v.ncer);
    near(v.Rcer, v.Rcer1 / v.ncer);
    near(v.Lcer, v.Lcer1 / v.ncer);
  }
}
const original = copy(example.design), nominal = P.values(original);
let d = hold(original);
for (const k of ["Ccer", "Rcer", "Lcer", "Lesl"]) assert(!Object.hasOwn(d.own, k));
for (const k of ["L", "RL", "Rsh", "R2", "C1", "C2", "Rfs", "Cfs", "Lone", "Ccer1", "Lcer1", "Rcer1"]) near(d.own[k], nominal.v[k]);
for (const [nC, ncer] of [[5,6], [6,9], [3,0], [2,12]]) {
  Object.assign(d.own, {nC, ncer});
  const R = P.values(d), v = R.v;
  checkTotals(v);
  for (const k of ["R2", "C1", "C2"]) near(v[k], nominal.v[k]);
  const caps = P.caps(v);
  if (ncer) near(caps.C[1], ncer * 22e-6);
  else assert.equal(typeof caps.C, "number");
  d = P.fixed(d, R);
}
Object.assign(d.own, {nC:6, Lone:1e-9, ncer:9, Ccer1:22e-6, Rcer1:.002, Lcer1:.4e-9});
const changed = P.values(d);
checkTotals(changed.v);
near(changed.v.Ccer,198e-6);
near(changed.v.Lesl,1e-9/6);
// Verify the values used in both simulator decks, beyond the UI labels.
for (const chips of [false, true]) {
  const spec = P.simplis.spec("buck", changed.v, example.at, {level:chips?"built":"model",caps:chips});
  const deck = P.simplis.deck(spec, {chips});
  const net = P.renesas.separate(deck.text,deck.chips).top;
  for (const [ref, value] of [["C_VC1",198e-6],["R_S_VC1",.002/9],["L_IVC1",.4e-9/9],["L_IVC0",1e-9/6]]) {
    const row = net.split("\n").find(l=>l.startsWith(ref+" "));
    assert.ok(row,ref);
    near(Number(row.trim().split(/\s+/)[3]),value);
  }
}
console.log("PASS count changes, per-part changes, disabled and re-enabled ceramics, compensation and two netlists");
// Legacy snapshots pinned stale bank totals. Reopen the design and its baseline
// through the TypeScript validator without retaining those redundant values.
const legacy = copy(d);
Object.assign(legacy.own,{Ccer:132e-6,Rcer:.002/6,Lcer:.4e-9/6,Lesl:1e-9/5,Se:nominal.v.Se});
const u = {S:{},W:{},FORMAT:1,SLOTS:legacy.parts};
S.installEditor(u, P);
const read = S.designReader(u, P);
const recovered = S.decode({...example, design:legacy, baseline:copy(legacy)},read);
assert.ok(recovered.current,recovered.fail);
for (const q of [recovered.current,recovered.baseline]) {
  checkTotals(P.values(q).v);
  assert.equal(q.own.RL, d.own.RL);
  assert.equal(q.own.R2, d.own.R2);
  assert.equal(q.own.ncer,9);
  assert(!Object.hasOwn(q.own, "Se"));
  for (const k of ["Ccer","Rcer","Lcer","Lesl"]) assert(!Object.hasOwn(q.own,k));
}
assert.equal(legacy.own.Ccer,132e-6);
const single = copy(original);
delete single.bank;
Object.assign(single.own,{C:2.72e-3,Rc:.0015,Lesl:320e-12});
for (const k of ["nC","Cone","Rone","Lone"]) delete single.own[k];
const pinned = hold(single);
near(pinned.own.Lesl,320e-12);
const reload = read(pinned);
assert.equal(reload.bad.length,0);
near(P.values(reload.design).v.Lesl,320e-12);
console.log("PASS legacy project and baseline recovery, explicit equivalent ESL preserved");
// Worst-case coordinates use total bank tolerances. Reconstructing a physical
// unit must distribute them across the same number of capacitors exactly once.
for (const ends of [{},{Ccer:-1},{Ccer:-1,Rcer:1}]) {
  const unit = P.unit(d, changed, {Ccer:[[.9,1.1],[.8,1.2]], Rcer:[[.5,1],[1,2]]}, ends);
  const v = P.values(unit).v;
  checkTotals(v);
  near(v.Ccer,198e-6*(ends.Ccer ? .72 : 1));
  near(v.Rcer,.002/9*(ends.Rcer?2:1));
  near(v.Lcer,.4e-9/9);
  near(v.Lesl,1e-9/6);
}
console.log("PASS nominal and one- and two-parameter ceramic tolerance corners");
for (const target of [undefined, 10000]) {
  const manual = copy(original);
  if(target!==undefined) manual.own.Se=target;
  const fitted = P.values(manual).v, fixed = hold(manual), actual = P.values(fixed);
  assert.equal(fixed.own.Se, target);
  near(actual.v.Se0,fitted.Se0);
  near(actual.v.Se,fitted.Se);
  near(actual.v.Rslp,fitted.Rslp);
  const decoded=read(fixed);
  assert.equal(decoded.bad.length,0);
  assert.equal(decoded.design.own.Se,target);
  const unit=P.unit(fixed,actual,{Se:[[.8,1.2],[1,1]]},{Se:-1});
  near(P.values(unit).v.Se,.8*fitted.Se);
}
console.log("PASS automatic and manual slope requests, hardware ramp and low ramp corner");
const examples = JSON.parse(html.match(/<script type="application\/json" id="studio-examples">([\s\S]*?)<\/script>/)[1]);
assert.ok(examples.length >= 8);
for (const {design} of examples) {
  const before = P.values(design).v;
  const decoded = read(hold(design));
  assert.equal(decoded.bad?.length,0,design.name);
  const after = P.values(decoded.design).v;
  for (const [k, v] of Object.entries(before)) {
    if (typeof v === "number" && Number.isFinite(v)) near(after[k],v);
    else if (typeof v === "boolean" || typeof v === "string") assert.equal(after[k],v,design.name + " " + k);
  }
}
console.log("PASS",examples.length,"built-in designs keep their fitted values after hold and reload");
