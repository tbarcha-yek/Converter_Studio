// Run with Node 18+ from a trusted build: node tests/renesas/verify.js [Converter_Studio.html]
// Offline static checks of the standalone artifact and both export formats.
// This does not run the SIMPLIS solver or predict agreement with a measured loop.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const text = file => fs.readFileSync(file, "utf8");
const normalize = s => s.replace(/\r\n?/g, "\n").trimEnd();
const unfold = s => normalize(s).replace(/\n\+\s*/g, " ");
const html = text(process.argv[2] || path.join(root, "Converter_Studio.html"));
const ctx = vm.createContext({console});
ctx.self = ctx;
for (const [, script] of html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
  if (script.includes("/* refs.js")) break;
  if (script.startsWith("/*")) vm.runInContext(script, ctx);
}
const P = ctx.PCM, X = P.sxsch;
assert(X && P.simplis, "Missing export engine");

// Derive pin order independently from the public model headers. Only one
// substitution is expected in the exported nominal driver copy.
function source(sub, file = sub + ".lb") {
  let body = normalize(text(path.join(root, "models", file)));
  if (sub === "ISL73041") {
    const typo = "R8 50 49 {S_OFF*0.9+S_ON*0.1.3}";
    assert.equal(body.split(typo).length, 2, "Re-audit the driver R8 correction");
    body = body.replace(typo, "R8 50 49 0.9");
  }
  const header = unfold(body).split(/^\.subckt\s+/mi)[1];
  const [name, ...nodes] = header.split("\n")[0].trim().split(/\s+/);
  assert.equal(name, sub);
  const map = new Map(Array.from(header.matchAll(/^\.node_map\s+(\S+)\s+(\d+)/gmi), m => [m[2], m[1]]));
  const pins = nodes.map(n => map.get(n));
  assert(pins.every(Boolean) && new Set(pins).size === nodes.length, "Missing or duplicate pin name in " + sub);
  return {sub, body, pins};
}
const controller = source("ISL73847"), driver = source("ISL73041"), clock = source("ISL74420_CHIP", "ISL74420_CHIP_iSim.lb");
function checkPayload(s, realClock, startup, own) {
  let plain = normalize(s);
  for (const m of [controller, driver, clock]) {
    const required = m !== clock || realClock;
    const count = plain.split(m.body).length - 1;
    assert.equal(count, Number(required), m.sub + " payload differs, duplicated or missing");
    plain = plain.replace(m.body, "");
    assert(!new RegExp("^\\.subckt\\s+" + m.sub + "\\b", "im").test(plain), "Unexpected extra " + m.sub);
  }
  plain = unfold(plain);
  assert.doesNotMatch(plain, /^\s*\.(?:include|inc|lib)\b/im, "External library dependency");
  assert.equal(/^\.ac\s/im.test(plain), !startup, "AC mode");
  assert.equal(/^\.pop\s/im.test(plain), !startup, "POP mode");
  assert.match(plain, /^\.tran\s/im);
  if (own && !startup) assert.match(plain, /TRIG_GATE=X_U1\.XPOP\.!D_CYCLE\b/i);
  return plain;
}
function verify(N, side, ck, Fs, settings = {}) {
  const d = {kind:"buck", own:{N, side, ncer:5, ...settings}, spec:{...P.KIND.buck.spec, Fs},
    lib:{controller:"ISL73847SEH", driver:"ISL73041SEH", fet:"EPC7066PCSH", clock:ck}, bank:"own"};
  const v = P.values(d).v;
  assert.equal(v.side, side);
  assert.equal(v.ck, ck);
  const own = ck === "own", M = N/2;
  for (const startup of [false, true]) {
    const label = [N + " phase", side, ck, Fs, startup ? "startup" : "AC"].join(" / ");
    console.log("Checking", label);
    const realClock = startup && ck === "ISL74420SLH";
    const spec = P.simplis.spec(d.kind, v, {Vg:v.Vg1, Io:v.Io}, {level:"built", caps:true});
    const k = P.simplis.deck(spec, {chips:true, startup});
    const net = checkPayload(k.text, realClock, startup, own);
    assert.match(net, /\n\.END$/i);
    assert.equal((net.match(/^\.end\s*$/gmi) || []).length, 1, "Premature .END before model definitions");
    const sheet = X.sheet(k.text, {subs:k.chips, more:k.about});
    const read = X.read(sheet.text);
    assert.equal(read.faults.length, 0, read.faults.join(" / "));
    checkPayload(read.f11, realClock, startup, own);
    const differences = X.differs(k.text, sheet.text, k.chips);
    assert.equal(differences.length, 0, differences.slice(0,8).join(" / "));
    if (realClock && N === 6) {
      // A missing model or modified in-memory deck must not pass the schematic check.
      assert.throws(() => X.sheet(k.text.replace("R8 50 49 0.9", "R8 50 49 0.8"), {subs:k.chips}), /model/i);
      assert.throws(() => X.sheet(k.text.replace(clock.body, ""), {subs:k.chips}), /model/i);
      for (const change of [{pre:3}, {fcx:0,mst:"follower"}, {Rtn:100}, {chf3:20}]) {
        const invalid = {...spec, v:{...v,...change}};
        assert.throws(() => P.simplis.deck(invalid,{chips:true,startup:true}), /ISL74420SLH/);
      }
    }
    const rows = net.split("\n").filter(l => /^[A-Z]_/.test(l)).map(l => l.trim().split(/\s+/));
    const dev = Object.fromEntries(rows.map(a => [a[0], a]));
    assert.equal(rows.length, Object.keys(dev).length, "Duplicate component reference");
    const chip = (id, m) => {
      const a = dev[id];
      assert(a && a[1 + m.pins.length] === m.sub, id + " subcircuit and node count");
      if (m !== clock) assert.match(a.join(" "), /\bSTAT=0\b/i);
      return Object.fromEntries(m.pins.map((name, i) => [name, a[i + 1]]));
    };
    const near = (x, y) => assert(Math.abs(x-y) <= Math.max(1e-15, Math.abs(y)*1e-8), x + " vs " + y);
    const field = (a,key) => Number(a.find(w => w.startsWith(key + "="))?.split("=")[1]);
    const pin = (id, a, b) => assert.deepEqual(dev[id]?.slice(1,3), [a,b], id + " connection");
    const lead = chip("X_U1", controller);
    const osc = realClock ? chip("X_UCLK", clock) : null;
    assert.equal(rows.filter(a => a.includes(controller.sub)).length, M);
    assert.equal(rows.filter(a => a.includes(driver.sub)).length, N);
    assert.equal(rows.filter(a => a.includes(clock.sub)).length, Number(realClock));
    if (!startup && !own) {
      assert.match(net, /TRIG_GATE=!D_POP\b/);
      near(field(dev.V_CKP, "FREQ"), v.Fs);
    } else assert(!dev.V_CKP);
    if (osc) {
      assert.equal(osc.PVIN, lead.VDD);
      assert.equal(osc.VCCEXT, osc.VCC);
      assert.equal(osc.OUTEN, osc.VCC);
      assert.equal(osc.READY_pin, lead.EN);
      assert.equal(osc.GND_pin, "0");
      pin("C_VCC_UCLK", osc.VCC, "0");
      pin("R_TUNE_UCLK", osc.OSCTUNE, "0");
      near(+dev.R_TUNE_UCLK[3], v.Rtn);
      if (v.fcx > 0) {
        pin("V_CLKIN_UCLK", osc.CLKIN, "0");
        near(field(dev.V_CLKIN_UCLK,"FREQ"), v.fcx);
      } else assert.equal(osc.CLKIN, "0");
      assert.equal(field(dev.X_UCLK,"MASTER_par"), Number(v.mst === "leader"));
      assert.equal(field(dev.X_UCLK,"PRESCL_par"), v.pre);
      for (let i = 0; i < 4; i++) {
        assert.equal(field(dev.X_UCLK,"CH"+i+"FREQ_par"), i < M ? v.fop : v["chf"+i]);
        assert.equal(field(dev.X_UCLK,"CH"+i+"PH_par"), i < M ? 24*i/M : v["chp"+i]);
      }
    }
    if (startup) for (const a of rows.filter(a => /^[LC]_/.test(a[0]))) {
      if (a.some(t => t.startsWith("IC="))) assert.equal(field(a,"IC"), a[0].startsWith("C_OSS_Q1_") ? v.Vg1 : 0, a[0]+" cold initial state");
    }
    const sync = new Set(), phases = new Set(), pwm = new Set();
    for (let i = 0; i < M; i++) {
      const suffix = "_U"+(i+1), ic = chip("X"+suffix, controller);
      assert.equal(ic.GND, "0");
      assert.equal(ic.VDD, dev.V_VG[1]);
      assert.equal(ic.VCC1, ic.VCC2);
      for (const key of ["COMP","EN","_FLT","VFBN","DROOP"]) assert.equal(ic[key], lead[key], key+" shared");
      if (i) assert.equal(ic.VFBP, lead.DROOP);
      pin("R_FS"+suffix, ic.FS, "0");
      near(+dev["R_FS"+suffix][3], v.Rosc);
      pin("C_VCC"+suffix, ic.VCC1, "0");
      sync.add(ic.SYNC_I);
      const pulse = dev["V_CLK"+suffix];
      if (osc || own) {
        assert(!pulse, "Unexpected ideal SYNC generator");
        if (osc) assert.equal(osc["CLKOUT"+i], ic.SYNC_I);
        else assert(rows.some(a => /^R_/.test(a[0]) && a[1] === ic.SYNC_I && a[2] === "0" && +a[3] === 1e9), "Missing SYNC_I pull-down");
      } else {
        pin("V_CLK"+suffix, ic.SYNC_I, "0");
        near(field(pulse,"V2"), ck === "ISL74420SLH" ? 5 : 3.3);
        near(field(pulse,"FREQ"), 2*v.Fs);
        near(field(pulse,"DRATIO"), 0.5);
        near(field(pulse,"DELAY"), i/(M*2*v.Fs));
      }
      for (let h=0; h<2; h++) {
        const phase = i + h*M, u = "_U"+(M+2*i+h+1), dr = chip("X"+u, driver);
        assert.equal(dr.PWM, ic["PWM"+(h+1)]);
        assert.equal(dr.EN, dr.AVCC);
        assert.equal(dr._FLT, ic._FLT);
        assert.equal(dr.VDD, ic.VDD);
        assert.equal(dr.PGND, "0");
        assert.equal(dr.SGND, "0");
        pin("C_BOOT"+u, dr.BOOT, dr.PHS);
        pin("R_DU"+u, dr.RDU, "0");
        pin("R_DL"+u, dr.RDL, "0");
        phases.add(dr.PHS); pwm.add(dr.PWM);
        const pos = ic["ISEN"+(h+1)+"P"], neg = ic["ISEN"+(h+1)+"N"];
        assert.notEqual(pos, neg);
        pin("C_FIL_"+phase, pos, neg);
        const shunt = side === "inductor";
        pin("R_FIL_"+phase, shunt ? dev["R_SEN_"+phase][1] : dr.PHS, pos);
        assert.equal(dev[shunt ? "L_SEN_"+phase : "R_S_IL"+phase][2], neg);
        assert.equal(dev["V_S_IL"+phase][1], dr.PHS);
      }
    }
    assert.equal(sync.size, M);
    assert.equal(phases.size, N);
    assert.equal(pwm.size, N);
  }
}
verify(2, "inductor", "own", 500e3);
verify(2, "winding", "ISL74420SLH", 500e3);
verify(4, "inductor", "ISL74420SLH", 1e6, {chp2:6, chp3:18});
verify(6, "winding", "ISL74420SLH", 500e3);
verify(4, "winding", "ISL74420SLH", 650e3, {fcx:31.2e6, mst:"follower"});
verify(2, "inductor", "other", 500e3);
console.log("PASS 12 Renesas netlist and schematic pairs. No simulator was run.");
