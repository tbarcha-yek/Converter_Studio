// Run with Node 18+ against a trusted build only.
// node tests/electrical/verify_native.js [Converter_Studio.html] [directory with netlists/ and schematics/]
// The SHA-256 list identifies the 34 release reference pairs. Only CRLF is normalized.
// Supplying the optional reference directory also compares the actual file contents.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const {createHash} = require("node:crypto");
// Legacy approvals are retained. Case 25 has corrected shunt-aware bias values.
// Case 26 also changes from external dependencies to embedded Renesas subcircuits.
// Preview 8 adds two physical phase mapping comments to each Renesas pair
// and one DCR/shunt comment to case 25. Removing those comments, including
// their copies in the schematic control text, reproduced Preview 7 exactly.
const legacy = require("./native_sha256.json"), revised = require("./renesas_sha256.json");
const expected = {...legacy,...revised};
const html = process.argv[2] || path.resolve(__dirname, "../../Converter_Studio.html");
const originals = process.argv[3];
const normalize = s => s.replace(/\r\n/g, "\n");
const digest = s => createHash("sha256").update(normalize(s)).digest("hex");
const stems = Object.keys(expected).sort();
assert.equal(stems.length, 34);
if (originals) {
  for (const [folder, ext] of [["netlists", ".net"], ["schematics", ".sxsch"]]) {
    const files = fs.readdirSync(path.join(originals, folder)).filter(name => name.endsWith(ext));
    assert.deepEqual(files.sort(), stems.map(name => name + ext));
  }
}
function checkFile(stem, ext, generated) {
  const file = stem + "." + ext, hash = expected[stem][ext];
  if (originals) {
    const source = fs.readFileSync(path.join(originals, ext === "net" ? "netlists" : "schematics", file), "utf8");
    assert.equal(digest(source), hash, file + " original differs from the saved fingerprint");
    const a = normalize(source), b = normalize(generated);
    if (a !== b) {
      const before = a.split("\n"), after = b.split("\n");
      let i = 0;
      while (before[i] === after[i]) i++;
      throw Error(file + " first difference on line " + (i + 1) + "\n  before " +
        String(before[i]).slice(0,180) + "\n  after  " + String(after[i]).slice(0,180));
    }
  }
  assert.equal(digest(generated), hash, file + " content drift");
}

// Load the shipped numerical and export modules from the artifact being tested.
const context = vm.createContext({console});
context.self = context;
for (const [,script] of fs.readFileSync(html, "utf8").matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (script.includes("/* refs.js")) break;
  if (script.startsWith("/*")) vm.runInContext(script, context);
}
const P = context.PCM, X = P.sxsch;
assert(X && P.simplis, "The bundled app must contain the SIMPLIS exporter and schematic reader");
const make = (kind, own = {}, spec = {}, lib, bank) => ({kind, own, spec:{...P.KIND[kind].spec, ...spec}, lib, bank});
const book = id => {
  const d = P.EXAMPLES.find(d => d.id === id);
  assert(d, "Missing example " + id);
  return d;
};
const real = make("buck", {N:2, ncer:5}, {Fs:500e3},
  {controller:"ISL73847SEH", driver:"ISL73041SEH", fet:"EPC7066PCSH", clock:"ISL74420SLH"}, "own");
const bank = make("buck", {nC:4, Cone:100e-6, Rone:4e-3, Lone:1e-9,
  ncer:2, Ccer1:10e-6, Rcer1:.8e-3, Lcer1:.5e-9, tI:1e-6}, {}, null, "own");
const stage = make("buck", {N:1, rect:"sr", L:100e-6, C:100e-6, Rc:.1, Ri:.25, Se:2500, fx:3000, td:0, tb:0},
  {Vg1:10, Vg2:12, Vo:5, Fs:100000, Io:5, Iom:.5, dI:2.5, dV:.25, dR:.1});
const designs = [
  ..."buck two rail forward clamp pushpull doubler psfb sr boost buckboost flya flytwo flyb flyc flybuck opto optob walk real".split(" ").map(book),
  make("forward1"), make("bridge"), bank, book("buck"), real, real, stage, make("buck", {amp:"gm"}),
  book("forward"), book("buck"), book("forward"), book("walk"), make("buck"), make("forward2")
];
assert.equal(designs.length, stems.length);

function measure(sheet, raw) {
  const read = X.read(sheet);
  assert.equal(read.faults.length, 0, read.faults.join(" / "));
  const probes = Object.fromEntries(read.probes.map(p => [p.ref, p]));
  const {PROBE_STAGE:stage, PROBE_COMP:comp, PROBE_LOOP:loop, PROBE_SENSE:sense} = probes;
  assert(stage && comp && loop);
  assert.equal(read.probes.length, sense ? 4 : 3);
  assert.equal(stage.props.PHASE_VERTICAL, "0");
  assert.equal(loop.props.PHASE_VERTICAL, raw ? "0" : "1");
  assert.equal(comp.props.PHASE_VERTICAL, loop.props.PHASE_VERTICAL);
  // Power-stage × compensator × optional sense path must give the loop ratio.
  const factors = sense ? [stage, comp, sense] : [stage, comp];
  const a = factors.map(p => p.nets[0]).concat(loop.nets[1]).sort();
  const b = factors.map(p => p.nets[1]).concat(loop.nets[0]).sort();
  assert.deepEqual(a, b, "Probe ratios disagree");
  return loop.props.TEXT;
}
let pairs = 0, variants = 0;
for (const [i, d] of designs.entries()) {
  const n = i + 1, stem = stems[i];
  try {
    assert.equal(Number(stem.slice(0, 2)), n);
    const reference = n >= 30 && n <= 32, command = n === 24 || reference;
    const caps = n === 25 || n === 26, chips = n === 26;
    const name = n === 33 ? "Buck converter" : n === 34 ? "Two-switch forward converter" :
      d.name || stem.slice(3).replaceAll("_", " ");
    const v = P.values(d).v, pt = {Vg:v.Vg1, Io:v.Io};
    const spec = P.simplis.spec(d.kind, v, pt, {level:caps ? "built" : "model", caps});
    const step = v.dI > 0 ? {dI:v.dI, tI:v.tI || 0, Io:pt.Io, back:pt.Io + v.dI > v.Io * (1 + 1e-9) && pt.Io >= v.dI} : null;
    const k = P.simplis.deck(spec, {name, reference, chips, explicitReset:n !== 29,
      dividerInjection:!command, f2:(n === 3 || n === 33 ? .9 : .5) / spec.Ts, step});
    const net = k.text, opts = {subs:k.chips, more:k.about};
    const sheet = X.sheet(net, {...opts, bassoPhase:!command, discreteCaps:command});
    if(n===25||n===26){
      assert.equal(spec.conv.Rseries,v.Rsh);
      assert.equal(spec.built.rl,v.Rsh);
      assert.equal(net.includes(".subckt ISL73847 "),n===26);
      assert(!/^\.include /im.test(net));
    }
    checkFile(stem, "net", net);
    checkFile(stem, "sxsch", sheet.text);
    function readback(text) {
      const diff = X.differs(net, text, k.chips);
      assert.equal(diff.length, 0, diff.join(" / "));
    }
    readback(sheet.text);
    const ratio = measure(sheet.text, !command);
    if (reference) {
      assert.equal(ratio, "-VCA/VC");
      assert(net.includes("E_BUF_OUT ") && !net.includes("S_QH "));
    }
    assert(!/^(?:E_W_|F_W_|V_S_W_)/m.test(net));
    const amps = (net.match(/^F_CS_/gm) || []).length, transformers = (net.match(/^!T\$/gm) || []).length;
    for (const bassoPhase of [true,false]) for (const discreteCaps of [true,false]) for (const discreteSense of [true,false]) {
      const draw = X.sheet(net, {...opts, bassoPhase, discreteCaps, discreteSense});
      readback(draw.text);
      measure(draw.text, bassoPhase);
      assert.equal(draw.currentAmps.length, discreteSense ? 0 : amps);
      assert.equal(draw.devs.filter(x => x.kind === "transformer").length, transformers);
      if (discreteCaps) assert.equal(draw.banks.length, 0);
      else if (n === 23) {
        const [bulk, cer] = draw.banks.map(b => b.props);
        assert.deepEqual([bulk.QTY, bulk.C, bulk.ESL, cer.QTY, cer.C, cer.ESL], [4, "100u", "1n", 2, "10u", "500p"]);
      }
      variants++;
    }
    pairs++;
    console.log("PASS", stem, ratio, transformers, "native transformer(s),", amps, "current amplifier(s)");
  } catch (e) {
    console.error("FAIL", stem, e.message);
    process.exitCode = 1;
  }
}
console.log(pairs + "/34 netlist and schematic pairs match normalized SHA-256 identities" +
  (originals ? " and archived contents." : "."));
console.log(variants + "/272 additional schematic combinations passed static readback and probe checks.");
console.log("Windows rendering, SIMPLIS operating points and AC responses require separate simulator tests.");
