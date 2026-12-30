
/* simplis.js - a design as a circuit for SIMPLIS: the netlist of the power stage that the exact model and the switching simulation of this
   app use, and around it the controller as hardware, built from the parts that SIMPLIS itself brings along: sources, switches, piecewise-linear
   resistors, comparators, gates and set-reset flip-flops. Nothing in it is code.

     spec(kind, v, pt, o)   the circuit as it is exported: netlist, gate programs, comparators, error amplifier, state at the first clock
     deck(S, o)             the text of the netlist
   o.level "model": the circuit of the app's own models. "built" (a buck converter): with the on-resistance and the reverse conduction of its
   transistors, the resistance in line with every inductor, and the delays and dead times of driver and controller. o.caps: every transistor of
   a built circuit with its output capacitance, and a gate that is charged through the driver's resistance.

   How the controller is built. Every comparator has a clock (a pulse source), a ramp (a sawtooth source), a blanking window and a duty limit
   (pulse sources), and a flip-flop that the clock sets and the comparator resets. A timer starts when that flip-flop falls: a current into a
   capacitor, which a switch keeps empty during the on-time. Comparators on its ramp mark the instants "so long after the comparator has tripped"
   that the gate programs of the app name: the delay of controller and driver, and the dead times. Every transistor has a flip-flop of its
   own, set and reset by those marks or by pulses "so long after the clock". */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const has = P.has, err = text => { throw new Error(text); };
  const VH = 5, CT = 1e-9, RSW = 1e-5;           // logic high, V; the capacitor of every timer, F; the least resistance of a closed switch, Ohm
  const num = x => {
    if (!isFinite(x)) err("a value of the circuit is not a number");
    if (x === 0) return "0";
    const s = Number(x.toPrecision(10)), a = Math.abs(s);
    return a >= 1e-3 && a < 1e6 ? String(s) : s.toExponential().replace("e+", "e");
  };

  // ---------------------------------------------------------------- the text
  class Deck {
    constructor() { this.out = []; this.node = new Map([["0", 0]]); this.used = new Set(); this.models = new Map(); this.probe = new Map(); this.count = {}; }
    n(name) { name = String(name); if (!this.node.has(name)) this.node.set(name, this.node.size); return this.node.get(name); }
    id(name, kind) { const s = String(name).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase() || "X"; let q = s, k = 2; while (this.used.has(kind + q)) q = s + "_" + k++; this.used.add(kind + q); return q; }
    rem(text) { for (const line of String(text).split("\n")) this.out.push(("* " + line).trimEnd()); }
    gap() { if (this.out.length && this.out[this.out.length - 1] !== "") this.out.push(""); }
    line(kind, name, nodes, rest) { const id = kind + "_" + this.id(name, kind); this.out.push([id].concat(nodes.map(q => this.n(q)), rest).join(" ")); this.count[kind] = (this.count[kind] || 0) + 1; return id; }
    model(name, body) { if (!this.models.has(name)) this.models.set(name, body); return name; }
    R(name, a, b, r) { return this.line("R", name, [a, b], [num(r)]); }
    C(name, a, b, c, ic) { return this.line("C", name, [a, b], [num(c), "IC=" + num(ic || 0)]); }
    L(name, a, b, l, ic) { return this.line("L", name, [a, b], [num(l), "IC=" + String(Number((ic || 0).toPrecision(15)))]); }
    V(name, a, b, v) { return this.line("V", name, [a, b], ["DC", num(v)]); }
    I(name, a, b, i) { return this.line("I", name, [a, b], ["DC", num(i)]); }
    E(name, a, b, cp, cn, k) { return this.line("E", name, [a, b, cp, cn], [num(k)]); }
    G(name, a, b, cp, cn, g) { return this.line("G", name, [a, b, cp, cn], [num(g)]); }
    F(name, a, b, vname, k) { return this.line("F", name, [a, b], [vname, num(k)]); }
    /* A source of 0 V that reads the current from a into the part behind it: gives the node behind it and the name of the source. */
    amm(name, a) { const b = "m_" + name, id = this.V("S_" + name, a, b, 0); this.probe.set(name, id); return b; }
    pulse(name, a, lo, hi, f, duty, delay) {       // hi for duty x T from the instant delay on, every 1/f
      const T = 1/f, d = ((delay % T) + T) % T;
      return this.line("V", name, [a, "0"], ["PUL", "V1=" + num(lo), "V2=" + num(hi), "FREQ=" + num(f), "DRATIO=" + num(duty), "DELAY=" + num(d < 1e-9*T || T - d < 1e-9*T ? 0 : d), "OFF_UNTIL_DELAY=NO"]);
    }
    saw(name, a, b, top, f, delay) {
      const T = 1/f, d = ((delay % T) + T) % T;
      return this.line("V", name, [a, b], ["SAW", "V1=0", "V2=" + num(top), "FREQ=" + num(f), "DELAY=" + num(d < 1e-9*T || T - d < 1e-9*T ? 0 : d), "OFF_UNTIL_DELAY=NO"]);
    }
    sw(name, a, b, ctl, ron, closed, roff, th) {   // a switch that is closed while the logic signal ctl is high; th: closed above this voltage instead, the gate voltage of a transistor
      const m = this.model("SW_" + this.mname(ron) + (roff ? "_" + this.mname(roff) : "") + (th ? "_T" + this.mname(Number(th.toPrecision(4))) : ""), "VCSW ROFF=" + num(roff || 1e7) + " RON=" + num(ron) + " TH=" + num(th ? Number(th.toPrecision(4)) : VH/2) + " HYSTWD=" + (th ? "0.2" : "1") + " LOGIC=POS");
      return this.line("S", name, [a, b, ctl, "0"], [m, "IC=" + (closed ? "CLOSE" : "OPEN")]);
    }
    mname(x) { return num(x).replace("-", "M").replace("+", "").replace(".", "P").toUpperCase(); }
    /* The call of a model that somebody else wrote: its nodes in the order of its .subckt line, its name, what it is told. */
    X(name, nodes, sub, vars) { const id = "X_" + this.id(name, "X"); this.out.push([id].concat(nodes.map(q => this.n(q)), [sub], vars ? ["vars:", vars] : []).join(" ")); this.count.X = (this.count.X || 0) + 1; return id; }
    /* A rectifier from a to k: it blocks below vf and conducts above it with the resistance r. */
    diode(name, a, k, vf, r, on) {
      const big = 1e3, m = this.model("PWL_" + this.id(name, "model"), "VPWLR NSEG=2 X0=" + num(vf - 100) + " Y0=" + num(-100/1e7) + " X1=" + num(vf) + " Y1=0 X2=" + num(vf + r*big) + " Y2=" + num(big));
      this.out.push(["!R_" + this.id(name, "!R"), this.n(a), this.n(k), m, "IC=" + (on ? 2 : 1)].join(" ")); this.count.PWL = (this.count.PWL || 0) + 1;
    }
    gate(type, name, outs, ins, ic) {
      const m = { SRFF: "SRFF RIN=1e12 ROUT=10 VOL=0 VOH=" + VH + " HYSTWD=1 DELAY=0 TH=" + num(VH/2) + " LOGIC=POS", COMP: "COMP RIN=1e12 ROUT=10 VOL=0 VOH=" + VH + " HYSTWD=100u DELAY=0", PWM: "COMP RIN=1e12 ROUT=10 VOL=0 VOH=" + VH + " HYSTWD=2u DELAY=0" }[type] ||
        /* the parameters that SIMetrix itself writes for these gates; LOGIC stands on the continuation line of its model statements, and SIMPLIS 9.3 refuses a gate model without it (message 1046) */
        type + " RIN=1e12 ROUT=10 VOL=0 VOH=" + VH + " HYSTWD=1 DELAY=0 TH=" + num(VH/2) + " LOGIC=POS";
      const id = "!D_" + this.id(name, "!D");
      this.out.push([id].concat(outs.map(q => this.n(q)), 0, ins.map(q => this.n(q)), this.model("G_" + type, m), "IC=" + (ic ? 1 : 0)).join(" ")); this.count.gate = (this.count.gate || 0) + 1;
      return id;
    }
    and(name, out, ins, ic) { if (ins.length < 2 || ins.length > 9) err("a gate has two to nine inputs"); return this.gate("AND" + ins.length, name, [out], ins, ic); }
    or(name, out, ins, ic) { if (ins.length === 1) { this.R("J_" + name, ins[0], out, 1e-3); return null; } return this.gate("OR" + ins.length, name, [out], ins, ic); }
    /* The circuit rules of the SIMetrix/SIMPLIS user manual. No loop of voltage sources and capacitors may be without resistance: a capacitor that
       would close one gets a resistor in series, for a time constant of 20 ps. And no node may hang on current sources and inductors alone: such a
       node (the core of a transformer) gets 1 GOhm to ground. Gives a sentence on what it added, or nothing. */
    mend() {
      const U = new Map(), root = k => { while (U.has(k)) k = U.get(k); return k; }, join = (a, b) => { a = root(a); b = root(b); if (a !== b) U.set(a, b); return a !== b; }, dev = l => l && !"*.X".includes(l[0]) ? l.split(" ") : null, caps = [], more = [];      // (the call of a model, X, says nothing about what holds its nodes)
      for (const l of this.out) { const w = dev(l); if (w && /^[VE]_/.test(w[0])) join(w[1], w[2]); }
      this.out.forEach((l, i) => { const w = dev(l); if (!w || !/^C_/.test(w[0]) || join(w[1], w[2])) return; const mid = String(this.n("rc_" + w[0])), r = Math.min(10, Math.max(1e-3, 20e-12/Math.abs(Number(w[3]))));
        this.out[i] = [w[0], mid, w[2]].concat(w.slice(3)).join(" "); more.push("R_" + this.id("RC " + w[0].slice(2), "R") + " " + w[1] + " " + mid + " " + num(r)); caps.push(w[0]); });
      const held = new Set(["0"]), all = new Set();
      for (const l of this.out.concat(more)) { const w = dev(l); if (!w) continue; const k = w[0][0] === "!" ? w[0].slice(0, 2) : w[0][0], pins = k === "!T" ? w.slice(2).filter((_,i)=>i%3!==2) : k === "!D" ? w.slice(1).filter(x => /^\d+$/.test(x)) : "EGS".includes(k) ? w.slice(1, 5) : w.slice(1, 3);
        pins.forEach(x => all.add(x)); (k === "!D" || k==="!T" ? pins : "RCVES".includes(k) || k === "!R" ? w.slice(1, 3) : []).forEach(x => held.add(x)); }
      const bare = [...all].filter(x => !held.has(x)); for (const x of bare) more.push("R_" + this.id("BARE " + x, "R") + " " + x + " 0 1e9");
      if (!more.length) return "";
      this.gap(); this.rem("---------------------------------------------------------------- for the circuit rules of SIMPLIS"); more.forEach(l => this.out.push(l));
      const names = new Map(Array.from(this.node, ([n, k]) => [String(k), n.toUpperCase()]));
      return "For the circuit rules of the SIMetrix/SIMPLIS manual, which the app's own models do not need: " + [caps.length ? (caps.length > 1 ? "the capacitors " : "the capacitor ") + caps.join(", ") + (caps.length > 1 ? " have each" : " has") + " a small resistor in series (a time constant of 20 ps), so that no loop of voltage sources and capacitors is without resistance" : "", bare.length ? (bare.length > 1 ? "the nodes " : "the node ") + bare.map(x => names.get(x) || x).join(", ") + (bare.length > 1 ? " have each" : " has") + " 1 GOhm to ground, because only current sources and inductors reach " + (bare.length > 1 ? "them" : "it") : ""].filter(Boolean).join("; ") + ".";
    }
    text(head, tail) {
      const map = []; for (const [name, k] of this.node) if (k && /^[A-Za-z][A-Za-z0-9_]*$/.test(name) && !/^(m|rc)_/.test(name)) map.push(".NODE_MAP " + name.toUpperCase() + " " + k);
      const plain = t => t.replace(/\u00b5|\u03bc/g, "u").replace(/\u03a9/g, "Ohm").replace(/[\u2009\u202f\u00a0]/g, " ").replace(/\u2212/g, "-").replace(/\u00d7/g, "x").replace(/\u00b0/g, " deg").replace(/[^\x20-\x7e\n]/g, "?");
      /* No line longer than 100 characters, as in the files that SIMetrix itself writes: a comment goes on in a new comment, a statement in a line that begins with "+". */
      const fold = line => { if (line.length <= 100) return [line]; const rem = line[0] === "*", w = (rem ? line.slice(1).trim() : line).split(" "), lines = []; let cur = rem ? "*" : w.shift();
        for (const x of w) { if (cur.length + 1 + x.length > 100 && cur.length > 1) { lines.push(cur); cur = (rem ? "* " : "+ ") + x; } else cur += " " + x; } lines.push(cur); return lines; };
      return plain(head.concat(this.out, [""], Array.from(this.models, ([k, b]) => ".MODEL " + k + " " + b), [""], map, [""], tail).join("\n")).split("\n").flatMap(fold).join("\n") + "\n";
    }
  }

  // ---------------------------------------------------------------- the circuit as it is exported
  /* The buck converter as it is built: N phases with the resistances of the transistors and of what lies in line with every inductor, the
     reverse conduction of the transistors, and the delays between the comparator and the gates. q: {ron, vsd, rsd, rl, ton, tdu, toff, tdl}:
     the upper transistor turns on ton + tdu after the clock (the lower one off after ton), and off toff after the comparator has tripped (the
     lower one on after toff + tdl). */
  function builtBuck(b, q, cpl) {
    const net = new P.Net(), two = has(b.Lf), vref = two ? b.Vo*b.R/(b.R + b.RLf) : b.Vo, a = two ? "v1" : "out", N = b.N, g0 = {}, ctl = [];
    P.source(net, null, {}, b.Vg, vref*vref/b.R);
    for (let k = 0; k < N; k++) {
      const hi = "Q1_" + k, lo = "Q2_" + k;
      net.Q("in", "x" + k, hi, q.ron, q.vsd, q.rsd); net.Q("x" + k, "0", lo, q.ron, q.vsd, q.rsd); net.L("x" + k, a, b.Ls[k], "iL" + k, q.rl);
      ctl.push({ offset: k*b.Ts/N, prog: [[["clk", q.ton, { [lo]: 0 }], ["clk", q.ton + q.tdu, { [hi]: 1 }], ["trip", q.toff, { [hi]: 0 }], ["trip", q.toff + q.tdl, { [lo]: 1 }]]], sense: [["iL" + k, 1]], Ri: b.Ris[k] });
      g0[hi] = 0; g0[lo] = 1;
    }
    P.branches(net, a, b.bank1, k => "vC" + k);
    if (two) { net.L("v1", "out", b.Lf, "iLf", b.RLf); b.bank2.forEach(([C, r], k) => net.C("out", "0", C, "vCf" + k, r)); }
    P.load(net, b.R, vref, cpl || 0, P.slowOf(b, k => "vC" + k));
    const c = new P.Circuit(net, [[]], g0, b.Ts, b.Ri, ctl[0].sense, b.Vg, vref, { tf: b.shunt || 0, sees: ctl, Se: b.Se, tb: b.tb, Dmax: b.Dmax || 0.99, first: two ? "v1" : null, Vfirst: b.Vo });
    return { c, ctl, g0 };
  }
  /* What the parts of a design say about a buck converter as it is built. */
  function builtOf(v, b) {
    const fet = v.iq && P.LIBRARY && P.LIBRARY.fet ? P.LIBRARY.fet[v.iq] : null, ron = has(v.Rdh) ? v.Rdh : has(v.Ron) ? v.Ron : fet ? fet.ron[1] : 0;
    const inline = b.shunt && b.shunt.place === "inductor" ? b.shunt.Rs : 0, tdu = has(v.tdug) ? v.tdug : has(v.tdu) ? v.tdu : 0, tdl = has(v.tdlg) ? v.tdlg : has(v.tdl) ? v.tdl : 0;
    return { ron: Math.max(ron, RSW), vsd: fet && has(fet.vsd) ? fet.vsd : has(v.Vsd) ? v.Vsd : 0, rsd: Math.max(ron, RSW), rl: (v.side === "winding" ? v.Rwi : (v.RL || 0) + inline), ton: has(v.tpd) ? v.tpd : 0, tdu, toff: b.td, tdl, fet };
  }
  /* The gate of a transistor with its capacitance: the driver's voltage, the resistances through which the upper and the lower gate are charged and
     discharged, the plateau at which the transistor switches, and the time that the upper gate takes to fall to it. */
  function gateOf(v, fet) {
    const drv = v.ig && P.LIBRARY && P.LIBRARY.driver ? P.LIBRARY.driver[v.ig] : null, r = (a, b, c) => (has(a) ? a : has(b) ? b : 1) + (has(c) ? c : 0) + fet.rg;
    const g = { Vdr: has(v.Vdrg) ? v.Vdrg : fet.vdr || VH, Vpl: has(v.Vpl) ? v.Vpl : fet.vth, Ciss: fet.Ciss, Coss: fet.Coss,
      hi: [r(v.ruh, drv && drv.ugh, v.Rgu), r(v.rug, drv && drv.ugl, v.Rgd)], lo: [r(v.rlh, drv && drv.lgh, v.Rgl), r(drv && drv.lgl, v.rlgm, v.Rgk)] };
    g.fall = g.Vdr > g.Vpl ? g.hi[1]*g.Ciss*Math.log(g.Vdr/g.Vpl) : 0;
    return g;
  }

  /* S: all that the netlist is written from.
       c, ctl, cs, x, gates   the circuit in the form of the switching simulation (P.setup), so that this very circuit can be simulated here
       amp                    the error amplifier as parts, or null: then the compensator is written as its transfer function
       notes                  what the reader of the netlist has to know */
  function spec(kind, v, pt, o) {
    o = o || {};
    const built = o.level === "built", { c: conv, comp, opt } = P.build(kind, v, pt), e = conv.exact(comp, opt); let set = P.setup(conv, e);
    const S = { kind, v, pt, conv, e, comp, opt, level: built ? "built" : "model", caps: !!(built && o.caps), notes: [], D: has(e.D) ? e.D : conv.D };
    if (built) {
      if (!(e instanceof P.BuckExact)) err("only a buck converter has a second circuit, as built: the netlists of the other converters hold their resistances, drops and dead times already");
      const q = builtOf(v, conv); if (o.caps && !q.fet) err("the transistor of this design is not one of the library: its capacitances are not known");
      if (o.caps) { S.gate = gateOf(v, q.fet); q.toff = Math.max(q.toff - S.gate.fall, 0); }          // the gate now takes this time by itself
      const B = builtBuck(conv, q, e.cpl), gates = Object.assign({}, set.gates);
      set = { c: B.c, ctl: B.ctl, cs: set.cs, x: set.x.slice(), key: B.c.net.dev.map(d => gates[d.name] ? 2 : 0), gates, Vc: set.Vc, Nph: 1 };
      S.built = q;
    }
    Object.assign(S, { set, c: set.c, ctl: set.ctl, cs: set.cs, Ts: set.c.Ts, Nph: set.ctl[0].prog.length });
    S.amp = ampOf(S);
    return S;
  }

  // Shared circuit semantics. Positive sign means the upper end of a vertical
  // winding is dotted. The exact netlist supplies W(a,b) with a dotted.
  function windingSign(name, fly = false) {
    return ["WPA", "WPB", "WR", "WS2"].includes(name) || (name === "WS" && fly) ? -1 : 1;
  }
  // Keep the fitted total when an inspected unit has no chip library. A
  // generic gm recipe is the only case where 10 kOhm is the declared default.
  function divider(v, heard = v.Vo, split = v.two && v.fb === "split") {
    if (v.amp === "op") {
      const reference = Math.min(2.5, Number((heard/2).toPrecision(2)));
      const bottom = reference*((split ? v.Rh : 0) + v.R1)/(heard - reference);
      return { top: v.R1, bottom, reference };
    }
    const beta = P.betaOf(v);
    if (v.amp === "gmf") return { top: v.R1, bottom: v.R1*beta/(1-beta), beta };
    if (v.Rtop > 0 && v.Rbot > 0) return { top: v.Rtop, bottom: v.Rbot, beta };
    const total = has(v.Rdv) ? v.Rdv : 10e3, bottom = beta*total;
    return { top: total - bottom, bottom, beta };
  }
  // Names represent command channels, not physical gate-driver part numbers.
  // The two switches of a two-switch primary intentionally share one command.
  function gates(kind, v) {
    const paired = ["bridge","psfb","pushpull"].includes(kind);
    const primary = paired ? (kind === "pushpull" ? ["GA","GB"] : ["GA","GB","GC","GD"]) :
                    ["clamp","flybuck"].includes(kind) ? ["GH","GL"] : ["GH"];
    const secondary = v.rect !== "sr" ? {} : paired ? (v.doubler ?
      { QS1:"S1", QS2:"S2" } : { QSA:"S1", QSB:"S2" }) :
      ["forward1","forward2","clamp"].includes(kind) ? { QF:"GF", QW:"GW" } : {};
    return { primary, secondary };
  }
  // Both versions include inductor copper and a separate inline shunt if used.
  function buckSense(v, level) {
    const built = ["built","caps","chips","startup"].includes(level);
    const branch = built || v.side === "inductor" || v.side === "winding" ? "iL" : v.side === "low" ? "Q2" : "Q1";
    const sign = branch === "Q2" ? -1 : 1;
    return { built, branch, sign, shunt: v.side === "winding" ? v.Rwi : v.Rsh };
  }
  function senseNote(kind, v, level = "model") {
    if (!v) return "";
    if (kind !== "buck") {
      if (v.side === "winding") return "The sense circuit and the power stage share a single winding DCR of " + P.show(v.Rwi,"Ω") + ".";
      if (v.side === "inductor") return "Power path includes " + P.show(v.RL,"Ω") + " winding DCR and a separate " + P.show(v.Rsh,"Ω") + " inline shunt. Enter copper only in DCR. Shunt inductance affects the sense path only.";
      if (v.side === "switch") return "Switch shunt uses a signal copy. Its series loss is excluded from the power stage.";
      return "";
    }
    const { built, branch, sign, shunt } = buckSense(v, level);
    const source = ({ iL:"iL (inductor)", Q1:"Q1 (high-side switch)", Q2:"Q2 (low-side switch)" })[branch];
    const label = (sign < 0 ? "−" : "+") + source;
    const tau = P.shunted(v) ? v.Rfs*v.Cfs : v.tf;
    const filter = (tau > 0 ? " Filter time constant " + P.show(tau, "s") + "." : "") +
      (P.shunted(v) && v.fa > 0 && !["chips","startup"].includes(level) ? " Amplifier bandwidth " + P.show(v.fa, "Hz") + "." : "");
    if (!P.shunted(v)) return "Sense uses " + label + " with no series shunt." + (branch === "Q1" ? " The switch signal is zero during off-time." : "") + filter;
    const part = v.side === "winding" ? "winding DCR" : "shunt";
    return "Sense uses " + label + ". " + (built || branch==="iL" ?
      "The power path includes the " + P.show(shunt, "Ω") + " " + part + "." :
      "Studio uses a signal copy for the " + P.show(shunt, "Ω") + " " + part + " and omits its series loss.") +
      (branch === "Q2" ? " The valley is held and ramped." : "") + filter;
  }
  P.electrical = { divider, windingSign, gates, buckSense, senseNote };

  /* The error amplifier of the design as parts. type "gm": divider, transconductance amplifier, R2 and C1 in series to ground, C2 beside them.
     "gmf": the same amplifier with these parts back to its inverting input. "op": an operational amplifier with R1, R2, C1, C2. null: none of them. */
  function ampOf(S) {
    const v = S.v, cs = S.cs;
    if (cs === "open" || !["op", "gm", "gmf"].includes(v.amp) || !(v.R2 > 0) || !(v.C1 > 0)) return null;
    const split = Array.isArray(cs.sense) ? cs.sense : null, k = split && split.length > 2 ? split[2] : 1, ref0 = cs.sense && cs.sense !== "load" ? (split ? S.c.Vref/k : S.c.Vfirst) : S.c.Vref, RL = cs.line ? cs.line[0]/k : 0;
    const a = { type: v.amp, R2: v.R2, C1: v.C1, C2: v.C2 || 0, kd: has(v.kd) ? v.kd : 1, tx: v.tx || 0, ref: ref0 + (cs.line ? RL*cs.line[2] : 0), split, k };
    if (split) { a.Rh = v.Rh; a.Ch = v.Ch; if (!(a.Rh > 0 && a.Ch > 0)) return null; }
    const div = divider(v, a.ref*k, !!split);
    if (v.amp === "gm") { a.Rtop = div.top; a.Rbot = div.bottom; }
    else { a.R1 = div.top; a.Rb = div.bottom; }
    if (v.amp === "op") a.Vr = div.reference;
    else { a.gm = v.gm; a.beta = div.beta; a.Vr = div.bottom/(div.top + div.bottom)*a.ref; }
    return a;
  }
  /* The amplifier as state equations on the error (reference - what it hears), states: the voltages of C1 and C2 (C1 alone without C2), and the
     state of the delay tx behind it. Returns {A, B, C, D}: vc = C.x + D err. For "gmf" this leaves out what goes forward through the network. */
  function ampStates(a) {
    const g = a.type === "op" ? 1/a.R1 : a.type === "gmf" ? 1/(a.R1 + 1/(a.beta*a.gm)) : a.gm*a.beta, R2 = a.R2, C1 = a.C1, C2 = a.C2, kd = a.kd; let A, B, C, D;
    if (C2 > 0) { A = [[-1/(R2*C1), 1/(R2*C1)], [1/(R2*C2), -1/(R2*C2)]]; B = [0, g/C2]; C = [0, 1/kd]; D = 0; }
    else { A = [[0]]; B = [g/C1]; C = [1/kd]; D = g*R2/kd; }
    if (a.tx > 0) { const n = A.length, w = 2/a.tx; A = A.map(r => r.concat(0)); A.push(C.map(y => y*w).concat(-w)); B = B.concat(D*w); C = C.map(y => -y).concat(2); D = -D; }
    return { A, B, C, D };
  }
  /* The states x of the engine's compensator as the states of the parts: both are realizations of one transfer function, and the matrices that
     lead from the input into the states (B, AB, A²B ...) tell how one is turned into the other. */
  function ampStart(a, cs, xe) {
    const h = ampStates(a), n = h.A.length;
    if (cs.n !== n) return null;
    const col = (A, B) => { const K = P.zeros(n, n); let b = Array.from(B); for (let j = 0; j < n; j++) { b.forEach((y, i) => K.set(i, j, y)); b = b.map((_, i) => { let s = 0; for (let m = 0; m < n; m++) s += A(i, m)*b[m]; return s; }); } return K; };
    try {
      const Kh = col((i, j) => h.A[i][j], h.B), Ke = col((i, j) => cs.A.get(i, j), cs.B), T = P.mul(Kh, P.inv(Ke)), x = Array.from(P.mv(T, Float64Array.from(xe)));
      return x.every(isFinite) ? x : null;
    } catch (why) { return null; }
  }

  // ---------------------------------------------------------------- the netlist
  function canDivider(S, o) {
    if(!S?.cs||S.cs==="open"||o?.buffer)return false;
    if(!S.cs.line&&!Array.isArray(S.cs.sense))return true;
    // The UI explicitly requests this extended cut. Existing automation can
    // still request its historical command deck by leaving linkedPort unset.
    if(o?.linkedPort!=="Tdivider"||typeof S.e?.Tdivider!=="function")return false;
    if(Array.isArray(S.cs.sense)){
      if(!S.amp||!["op","gm"].includes(S.amp.type)||!(S.amp.Rh>0&&S.amp.Ch>0))return false;
      if(S.cs.line&&S.amp.type==="op")return false;
    }
    return true;
  }
  function deck(S, o) {
    o = o || {};
    if(o.reference){
      if(o.chips||S.level!=="model"||S.cs==="open")err("The Tm comparison requires the closed-loop Studio circuit.");
      o={...o,buffer:true,dividerInjection:false,explicitReset:false};
      S={...S,amp:S.amp?.type==="gmf"?null:S.amp,notes:S.notes.concat("Analytical comparison. Buffered sense pickoff, command injection, Tm = -V(VCA)/V(VC). Verify POP, DC bias and waveform timing first. The dashboard crossover normally uses Tv."+ (S.amp?.type==="gmf"?" The feedback OTA is represented by the analytical state equations.":""))};
    }
    const cold=!!o.startup;
    if(cold && !o.chips) err("Startup requires the embedded Renesas models.");
    const D = new Deck(), c = S.c, net = c.net, Ts = c.Ts, Fs = 1/Ts, x = S.set.x, np = c.np, st = net.st, at = name => { const i = st.indexOf(name); return i < 0 ? 0 : x[i]; };
    const nodeOf = i => i < 0 ? "0" : Object.keys(net.nodes).find(k => net.nodes[k] === i), gates = S.set.gates, closed = S.cs !== "open", notes = S.notes.slice();
    if(o.linkedPort&&(cold||!closed||!["Tm","Tdivider"].includes(o.linkedPort)||(o.chips&&o.linkedPort!=="Tdivider")))
      err("A matched AC injection is unavailable in this simulation circuit.");
    const sensed = new Set(); for (const q of S.ctl) for (const [name] of q.sense) sensed.add(name);
    const coils = st.filter(q => /^iL\d*$/.test(q)), line = closed && S.cs.line ? S.cs.line : null; if (line) coils.forEach(q => sensed.add(q));
    const Jst = new Set(net.el.filter(q => q.t === "J").map(q => st[q.i])); Jst.forEach(q => { if (net.el.some(z => z.t === "L" && z.name === q)) sensed.add(q); });
    const front = (name, a) => sensed.has(name) ? D.amm(name, a) : a, capNodes = {};
    const divider = !o.chips && o.dividerInjection && canDivider(S,o), V = o.chips ? vendorOf(S) : null, shV = V ? c.tf : null, wind = S.v.side === "winding";       // around the makers' own models of controller and driver
    if(cold && S.v.cpl>0)err("Cold startup requires a passive load. A linearized constant-power load is valid only near bias.");
    if (V) {
      V.cold=cold;
      V.clock=cold && S.v.ck==="ISL74420SLH";
      if(cold) {
        D.L=(name,a,b,l)=>Deck.prototype.L.call(D,name,a,b,l,0);
        D.C=(name,a,b,cap)=>Deck.prototype.C.call(D,name,a,b,cap,/^oss_Q1_/.test(name)?c.Vg:0);
      }
    }
    for (const k in net.nodes) if (/^(q|qn|ck|cs|csl|csx|csf|csa|csp|csb|sum|cmp|arm|hit|dmax|rst|smp|csh|csz|tt|tl|th|tc|tn|tp|sel|ce|g|gn|on|off|gs|gg|drv|vpl|vc|vca|vck|vcd|txl|ref|ref0|fb|fbt|fbm|fbk|fb1|inv|comp|nc1|xd|hear|buf|xs\d+|popref|popout)(_.*)?$/.test(k)) err("the node " + k + " of the power stage bears a name that the controller of the netlist needs");

    // Resolve the existing combined primary switch and 2*Vin clamp into a symmetric pair
    // for the optional physical schematic. Leave Studio's analysis model unchanged.
    const pairReset=!!o.explicitReset&&["forward2","flyback2"].includes(S.kind)&&net.el.some(q=>q.name==="Vcl"&&q.t==="V")&&net.dev.some(d=>d.name==="Dc");
    if(pairReset)notes.push("Explicit two-switch primary. Two synchronous ideal controls share G_Q1. On-resistance and the reverse path are split equally, as is the reset diode drop. The clamp returns energy to IN. Off-state leakage and individual stresses may differ from the combined model. No high-side driver is modeled.");
    // ------------------------------------------------------------ power stage
    D.rem("---------------------------------------------------------------- power stage"); D.rem(V ? "The power stage as it is built: " + builtWords(S, true) + "." : (pairReset ? "Studio with two primary switches and reset diodes" : "Studio model") + (S.level === "built" ? ", as built: " + builtWords(S) : "") + ".");
    // Each W branch in the event model has v_w = n_w * v_core, with current
    // measured into the dotted end. Eliminate that internal node once per core.
    const txs=new Map(), magnetic=new Map();
    for(const q of net.el)if(q.t==="W"){
      const key=nodeOf(q.core), ws=txs.get(key)||[];txs.set(key,ws);
      if(!(q.n>0&&isFinite(q.n)))err("Invalid winding ratio for "+q.name);
      ws.push({name:q.name,ratio:q.n,a:pairReset&&nodeOf(q.a)==="in"&&q.name==="Wp"?"pri_hi":nodeOf(q.a),b:nodeOf(q.b)});
    }
    for(const [key,ws] of txs){
      const ct=key==="ct_c",id=ct?2:1,p=ws[0],t0=ct?1:(S.v.Np||1);
      if(!["core","ct_c"].includes(key)||p.ratio!==1||ws.length<2||!["Wp","WpA","Wct"].includes(p.name))err("Unsupported primary reference for "+key);
      const turns=ws.map(w=>Number((w.ratio*t0).toPrecision(15)));
      if(ws.some(w=>sensed.has(w.name)))err("A winding-only measurement needs an explicit branch probe.");
      magnetic.set(key,{a:p.a,b:p.b});
      D.rem("CS_TX TX"+id+" "+ws.map(w=>w.name.toUpperCase()).join(" "));
      D.out.push(["!T$TX"+id,"N_WIND="+ws.length,...ws.flatMap((w,i)=>[D.n(w.a),D.n(w.b),"N"+(i+1)+"="+turns[i]])].join(" "));
      D.count["!T"]=(D.count["!T"]||0)+1;
      // Preserve the previous high impedance core tie between the same voltage terminals.
      D.R("NUM"+id,p.a,p.b,1e9);
      notes.push("TX"+id+" is a native Ideal DC Transformer. "+ws.map((w,i)=>w.name+"="+turns[i]).join(", ")+". R_NUM"+id+" is the original 1 GOhm numerical shunt referred across winding 1, not a measured core loss."+
        (ct?" L_ICT and its initial current are primary-referred. The rectifier, burden and reset are external.":
         " The Studio magnetizing branch, if specified, is across winding 1. Series leakage and copper resistance stay on the modeled side."));
    }
    for(const q of net.el)if(q.t==="C"&&/^vC\d*$/i.test(q.name)){
      const qty=/^vC1$/i.test(q.name)?S.v.ncer:S.v.nC;
      if(Number.isInteger(qty)&&qty>1)D.rem("CS_BANK "+q.name.toUpperCase()+" "+qty);
    }
    for (const q of net.el) {
      if(pairReset&&q.name==="Vcl"&&q.t==="V")continue;
      if(q.t==="W")continue;
      const core=magnetic.get(nodeOf(q.a));
      if(core&&(q.t!=="L"||nodeOf(q.b)!=="0"))err("Unknown parallel transformer branch "+q.name);
      const a = core?core.a:pairReset&&nodeOf(q.a)==="in"&&q.t==="L"?"pri_hi":nodeOf(q.a), b = core?core.b:nodeOf(q.b), name = q.name || q.t + D.out.length;
      if (q.t === "R") { D.R(name, front(name, a), b, q.v); if (q.v < 0 && !notes.some(t => /negative resistance/.test(t))) notes.push("A load of constant power is written as the app's models have it, for small changes around the operating point: a current source and a negative resistance."); }
      else if (q.t === "L" && V && coils.includes(name)) {       // the controller feels this current: the shunt in line or the winding itself, and the filter to its pins
        const a2 = front(name, a), k = coils.indexOf(name), RL = P.inductorDcr("buck",S.v), end = wind ? b : "sa_" + k, i0 = at(name);
        if (RL > 0) { D.L(name, a2, "r_" + name, q.v, i0); D.R("s_" + name, "r_" + name, end, RL); } else D.L(name, a2, end, q.v, i0);
        if (!wind) { if (shV.Ls > 0) { D.R("sen_" + k, end, "sb_" + k, shV.Rs); D.L("sen_" + k, "sb_" + k, b, shV.Ls, i0); } else D.R("sen_" + k, end, b, shV.Rs); }
        D.R("fil_" + k, wind ? a : end, "isp_" + k, S.v.Rfs); D.C("fil_" + k, "isp_" + k, b, S.v.Cfs, (wind ? RL : shV.Rs)*i0); V.isn[k] = b;
      }
      else if (q.t === "L") { const a2 = front(name, a); if (q.r > 0) { D.L(name, a2, "r_" + name, q.v, at(name)); D.R("s_" + name, "r_" + name, b, q.r); } else D.L(name, a2, b, q.v, at(name)); }
      else if (q.t === "C") { const a2 = front(name, a); if (q.r > 0) { D.C(name, a2, "r_" + name, q.v, at(name)); D.R("s_" + name, "r_" + name, b, q.r); capNodes[name] = [a2, "r_" + name]; } else { D.C(name, a2, b, q.v, at(name)); capNodes[name] = [a2, b]; } }
      else if (q.t === "V") { if (q.co[1] !== 0) err("a voltage source that follows the test current cannot be written"); D.V(name, front(name, a), b, q.co[0]*c.Vg + q.co[2]); }
      else if (q.t === "I") { if (q.co[1] === 0) D.I(name, a, b, q.co[0]*c.Vg + q.co[2]); else if (!(a === "0" && b === c.out && q.co[1] === 1)) err("the test current is expected at the output"); }

    }
    for (const q of net.el) if (q.t === "J") {      // a current that follows a state
      const a = nodeOf(q.a), b = nodeOf(q.b), sname = st[q.i];
      if (capNodes[sname]) D.G(q.name || "J", a, b, capNodes[sname][0], capNodes[sname][1], q.v); else D.F(q.name || "J", a, b, D.probe.get(sname), q.v);
    }
    const key = cold ? S.set.key.map(()=>0) : S.set.key, fet = S.built ? S.built.fet : null, caps = S.caps && fet;
    net.dev.forEach((d, j) => {
      const a = nodeOf(d.a), k = nodeOf(d.k);
      if(pairReset&&d.name==="Dc"){
        D.diode("Dc",a,"in",d.vf/2,d.r/2,key[j]===1);
        D.diode("Dreset","0","pri_hi",d.vf/2,d.r/2,key[j]===1);return;
      }
      if(pairReset&&d.name==="Q1"){
        const dr=front(d.name,k),r=Math.max(d.ron,RSW)/2;
        for(const [id,top,bottom] of [["QH","in","pri_hi"],["Q1",dr,a]]){
          D.sw(id,top,bottom,"g_Q1",r,key[j]===2,5e6);
          if(d.vf!==null)D.diode("rev_"+id,bottom,top,d.vf/2,d.r/2,key[j]===1);
        }
        return;
      }
      if (d.kind === "D") D.diode(d.name, front(d.name, a), k, d.vf, d.r, key[j] === 1);
      else {                                       // a transistor: drain k, source a
        const dr = front(d.name, k);
        D.sw(d.name, dr, a, caps || V ? "gs_" + d.name : "g_" + d.name, Math.max(d.ron, RSW), key[j] === 2, 0, V ? V.G.Vpl : 0);
        if (V) V.fets.push({ name: d.name, src: a, on: key[j] === 2 });
        if (d.vf !== null) D.diode("rev_" + d.name, a, dr, d.vf, d.r, key[j] === 1);
        if (caps) D.C("oss_" + d.name, dr, a, S.gate.Coss, key[j] ? 0 : Math.max(c.Vg, 0));
      }
    });

    if (V) vendor(D, S, V, notes);
    else {
    // ------------------------------------------------------------ comparators, clocks, timers
    D.gap(); D.rem("---------------------------------------------------------------- pulse-width modulators"); D.rem("Per comparator: clock, blanking, duty limit, ramp; the flip-flop Q that the clock sets and the comparator resets;\nand a timer that starts when Q falls. Its comparators mark the instants after the trip that the gates need.");
    const w = Ts/1000, slope = 4/Ts, sets = {}, resets = {}, many = S.ctl.length > 1, onAt0 = S.ctl.map((q, k) => many && k > 0 && !!gates["Q1_" + k]), Dn = S.D || 0.3;
    const add = (to, name, node) => { (to[name] = to[name] || []).push(node); };
    const sh = c.tf && typeof c.tf === "object" ? c.tf : null, tf = sh ? 0 : c.tf || 0;
    S.ctl.forEach((q, k) => {
      const s = many ? "_" + k : "", off = q.offset, Q = "q" + s, QN = "qn" + s, sinceTrip = onAt0[k] ? 0 : (k === 0 ? 1 - Dn : (Ts - off)/Ts - Dn)*Ts;
      D.gap(); D.rem("comparator " + (k + 1) + (many ? ", clock " + P.show(off, "s") + " after the first" : ""));
      D.pulse("ck" + s, "ck" + s, 0, VH, Fs, w/Ts, off);
      // what the comparator sees: the current, as a copy that runs through a copy of the shunt
      const cs0 = "cs" + s; let sig = cs0;
      for (const [name, wt] of q.sense) { if (!D.probe.has(name)) err("the netlist has no element " + name + " whose current could be sensed"); D.F("cs" + s + "_" + name, "0", cs0, D.probe.get(name), wt); }
      /* Where the network starts: the app's simulation has a state z for every lag, the slowest first, and the lead of the shunt's inductance goes
         with the first: what leaves that stage is q Ri i + (1 - q) z, q = lead/lag. Here the filter at the shunt comes first, whatever its lag. */
      const e0 = c.sys(S.set.key, S.cs), i0 = P.dot(e0.sees[k][0].slice(0, np), x.slice(0, np))/q.Ri + (c.lead && !c.lags.length ? 0 : 0), per = c.ns/S.ctl.length, z = c.lags.map((_, j) => x[np + k*per + j]);
      const iNow = (() => { let y = 0; for (const [name, wt] of q.sense) { const [rx, ru] = net.irow(S.set.key, name); y += wt*(P.dot(rx, x.slice(0, np)) + P.dot(ru, c.u)); } return y; })();
      const lagsA = sh && has(sh.fa) ? P.arr(sh.fa).map(f => 1/(2*Math.PI*f)).sort((a, b) => b - a) : [], q0 = c.lags.length ? c.lead/c.lags[0] : 0, o0 = c.lags.length ? q0*q.Ri*iNow + (1 - q0)*z[0] : q.Ri*iNow;
      let uF = sh ? sh.Rs*iNow : 0; const yA = lagsA.map(() => q.Ri*iNow);
      if (sh && sh.RC > 0) {
        if (c.lags[0] === sh.RC) { uF = sh.Rs/q.Ri*o0; lagsA.forEach((_, j) => { if (has(z[j + 1])) yA[j] = z[j + 1]; }); }
        else if (c.lags.length === 2 && lagsA.length === 1) { yA[0] = z[1]; uF = sh.Rs/q.Ri*(z[1] + lagsA[0]/sh.RC*(o0 - z[1])); }
      } else if (sh && lagsA.length) { yA[0] = o0; lagsA.forEach((_, j) => { if (j && has(z[j])) yA[j] = z[j]; }); }
      if (sh) {
        /* A copy of the current runs through a copy of the shunt with its inductance; a buffer keeps the filter from taking a part of that copy. */
        if (sh.Ls > 0) { D.R("sh" + s, cs0, "csl" + s, sh.Rs); D.L("sh" + s, "csl" + s, "0", sh.Ls, iNow); D.R("shp" + s, cs0, "0", 1e4*Math.max(sh.Rs, 2*Math.PI*50*Fs*sh.Ls)); } else D.R("sh" + s, cs0, "0", sh.Rs);
        if (sh.RC > 0) { const real = has(S.v.Rfs) && has(S.v.Cfs) && Math.abs(S.v.Rfs*S.v.Cfs/sh.RC - 1) < 1e-6, Rf = real ? S.v.Rfs : 1e3; D.E("sh" + s, "csx" + s, "0", cs0, "0", 1); D.R("f" + s, "csx" + s, "csf" + s, Rf); D.C("f" + s, "csf" + s, "0", sh.RC/Rf, uF); sig = "csf" + s; }
        D.E("cs" + s, "csa" + s, "0", sig, "0", q.Ri/sh.Rs); sig = "csa" + s;
        lagsA.forEach((tau, j) => { const R = 1e3, n1 = "csp" + s + "_" + j, n2 = "csb" + s + "_" + j; D.R("a" + s + "_" + j, sig, n1, R); D.C("a" + s + "_" + j, n1, "0", tau/R, yA[j]); D.E("a" + s + "_" + j, n2, "0", n1, "0", 1); sig = n2; });
        if (c.held !== null) {                     // under the lower switch: the valley is taken over just before the clock, and a ramp made from the voltage of the inductor continues it
          const coil = net.el.find(z => z.t === "L" && z.name === "iL"), e0 = c.sys(S.set.key, S.cs), z0 = P.dot(e0.take[0], x) + P.dot(e0.take[1], c.u), hold = "csh" + s, a2 = D.probe.has("iL") ? "m_iL" : nodeOf(coil.a);
          if (!coil || many) err("a valley that is held and continued is written for one phase only");
          D.rem("The valley of the lower switch is taken over just before the clock; a current into the holding capacitor, made from the voltage of the inductor, continues it " + num(c.held) + " times as steep as the inductor current.");
          D.pulse("smp" + s, "smp" + s, 0, VH, Fs, w/Ts, off - w); D.sw("smp" + s, sig, hold, "smp" + s, 0.01, false, 1e12); D.C("hold" + s, hold, "0", CT, z0);
          D.G("emu" + s, "0", hold, a2, coil.r > 0 ? "r_iL" : nodeOf(coil.b), CT*c.held*q.Ri/coil.v); D.E("hold" + s, "csz" + s, "0", hold, "0", 1); sig = "csz" + s;
        }
      } else {
        D.R("ri" + s, cs0, "0", q.Ri);
        if (tf > 0) { D.E("cs" + s, "csa" + s, "0", cs0, "0", 1); D.R("f" + s, "csa" + s, "csf" + s, 1e3); D.C("f" + s, "csf" + s, "0", tf/1e3, has(z[0]) ? z[0] : q.Ri*iNow); D.E("f" + s, "csb" + s, "0", "csf" + s, "0", 1); sig = "csb" + s; }
      }
      let sum = sig; if (c.Se > 0) { sum = "sum" + s; D.saw("ramp" + s, sum, sig, c.Se*Ts, Fs, off); }
      D.gate("PWM", "pwm" + s, ["cmp" + s], [sum, "vc"], 0);
      const blank = c.tarm + c.tb; let hit = "cmp" + s;
      if (blank > 0) { D.pulse("arm" + s, "arm" + s, VH, 0, Fs, blank/Ts, off); D.and("arm" + s, "hit" + s, ["cmp" + s, "arm" + s], 0); hit = "hit" + s; }
      /* The duty limit is a pulse that has to end before the next clock pulse begins: a latch with both inputs high keeps its state. Where the limit leaves no room for it, there is none. */
      const room = 1 - c.Dmax - w/Ts;
      if (room >= 1e-4) { D.pulse("dmax" + s, "dmax" + s, 0, VH, Fs, Math.min(Math.max(1 - c.Dmax - 2*w/Ts, w/Ts), room), off + c.Dmax*Ts); D.or("rst" + s, "rst" + s, [hit, "dmax" + s], 0); hit = "rst" + s; }
      else if (!notes.some(t => /no duty limit/.test(t))) notes.push("This netlist has no duty limit: at D_max = " + num(c.Dmax) + " its pulse would run into the next clock pulse, and the latch stays set through the clock anyway.");
      D.gate("SRFF", "ff" + s, [Q, QN], ["ck" + s, hit], onAt0[k]);
      // the timer
      const tt = "tt" + s, v0 = slope*sinceTrip; D.G("tt" + s, "0", tt, QN, "0", slope*CT/VH); D.C("tt" + s, tt, "0", CT, v0); D.sw("tt" + s, tt, "0", Q, 0.1, onAt0[k], 1e9);
      const marks = new Map();
      const mark = (t, ph) => {                    // a short pulse so long after the trip (in the clock period ph of a program of several)
        const id = Math.round(t*1e12) + (S.Nph > 1 ? "_" + ph : ""); if (marks.has(id)) return marks.get(id);
        const j = marks.size, ins = [QN], out = "tp" + s + "_" + j;
        if (t > 1e-6*Ts) { D.V("tl" + s + "_" + j, "tl" + s + "_" + j, "0", slope*t); D.gate("COMP", "tl" + s + "_" + j, ["tc" + s + "_" + j], [tt, "tl" + s + "_" + j], v0 > slope*t); ins.push("tc" + s + "_" + j); }
        D.V("th" + s + "_" + j, "th" + s + "_" + j, "0", slope*(t + w)); D.gate("COMP", "th" + s + "_" + j, ["tn" + s + "_" + j], ["th" + s + "_" + j, tt], v0 < slope*(t + w)); ins.push("tn" + s + "_" + j);
        if (S.Nph > 1) ins.push("sel" + s + "_" + ph);
        D.and("tp" + s + "_" + j, out, ins, 0); marks.set(id, out); return out;
      };
      if (S.Nph > 1) for (let ph = 0; ph < S.Nph; ph++) D.pulse("sel" + s + "_" + ph, "sel" + s + "_" + ph, 0, VH, Fs/S.Nph, 1/S.Nph, off + ph*Ts - w);
      const ticks = new Map();
      q.prog.forEach((events, ph) => {
        for (const [ref, t, change] of events) for (const g in change) {
          let node;
          if (ref === "clk") { const id = ph + "_" + Math.round(t*1e12); node = ticks.get(id); if (!node) { node = t === 0 && S.Nph === 1 ? "ck" + s : "ce" + s + "_" + ticks.size; if (node !== "ck" + s) D.pulse(node, node, 0, VH, Fs/S.Nph, w/(S.Nph*Ts), off + ph*Ts + t); ticks.set(id, node); } }
          else node = mark(t, ph);
          add(change[g] ? sets : resets, g, node);
        }
      });
    });

    // ------------------------------------------------------------ gates
    D.gap(); D.rem("---------------------------------------------------------------- gates"); D.rem("A flip-flop for every transistor, set and reset by the pulses above.");
    for (const d of net.dev) if (d.kind === "Q") {
      const g = d.name, on = !!gates[g];
      if (!sets[g] && !resets[g]) { D.V("g_" + g, "g_" + g, "0", on ? VH : 0); continue; }
      const one = (list, tag) => { if (!list || !list.length) { D.V(tag + "_" + g, tag + "_" + g, "0", 0); return tag + "_" + g; } if (list.length === 1) return list[0]; D.or(tag + "_" + g, tag + "_" + g, list, 0); return tag + "_" + g; };
      D.gate("SRFF", "g_" + g, ["g_" + g, "gn_" + g], [one(sets[g], "on"), one(resets[g], "off")], on);
      if (caps) {                                   // the driver charges the gate through its resistance, and the transistor switches at the plateau
        const G = S.gate, [up, dn] = /^Q1/.test(g) ? G.hi : G.lo;
        D.E("drv_" + g, "drv_" + g, "0", "g_" + g, "0", G.Vdr/VH); D.diode("up_" + g, "drv_" + g, "gg_" + g, 0, up, false); D.diode("dn_" + g, "gg_" + g, "drv_" + g, 0, dn, false);
        D.C("iss_" + g, "gg_" + g, "0", G.Ciss, on ? G.Vdr : 0); D.V("vpl_" + g, "vpl_" + g, "0", G.Vpl); D.gate("COMP", "gs_" + g, ["gs_" + g], ["gg_" + g, "vpl_" + g], on);
      }
    }

    // ------------------------------------------------------------ voltage loop
    D.gap(); D.rem("---------------------------------------------------------------- voltage loop");
    if (!closed) { D.rem("No compensator: the control voltage is held."); D.V("vc", "vc", "0", S.set.Vc); }
    else {
      if(o.linkedPort && (o.linkedPort==="Tdivider")!==!!divider)
        err("The requested injection point is unavailable. Choose another circuit or probe.");
      if (o.dividerInjection && !divider) notes.push("Injection stays at VC because the feedback is split, buffered or includes a load line.");
      loop(D, S, coils, line, notes, !!o.buffer, divider);
    }
    }

    // ------------------------------------------------------------ load step and analyses
    /* The load step. From the load of this operating point it goes up by dI. If that load is already the full one (back), the load first lets go of dI and takes
       it back half way through the run: the second of the two is then the step of the requirements, up to this load. */
    const step = cold ? null : o.step || null, tI = step ? Math.max(step.tI || 0, 1e-9) : 0, t1 = 5*Ts*S.Nph, requestedCycles = o.cycles || (step ? 200 : 20), back = !!(step && step.back);
    // Allow each finite ramp to finish before its return edge or the end of the run.
    const cycles = step ? Math.max(requestedCycles, (back ? 2 : 1)*(Math.ceil((t1+tI)/Ts) + Math.max(10,5*S.Nph))) : requestedCycles, t2 = Math.round(cycles/2)*Ts;
    if (cycles > requestedCycles) notes.push("Transient extended to " + cycles + " switching periods to include the full load ramp and a hold interval.");
    D.gap(); D.rem("---------------------------------------------------------------- load step"); D.rem(!step ? "No load step: a source that stays at zero, to be edited." : back ? "The load lets go of " + P.show(step.dI, "A") + ", " + P.show(t1, "s") + " after the start of the transient run, within " + P.show(tI, "s") + ", and takes them back at " + P.show(t2, "s") + ": the step of the requirements" + (has(step.Io) ? ", from " + P.show(step.Io - step.dI, "A") + " up to " + P.show(step.Io, "A") : "") + "." : "The load draws " + P.show(step.dI, "A") + " more, " + P.show(t1, "s") + " after the start of the transient run, within " + P.show(tI, "s") + ".");
    D.out.push(["I_STEP", D.n(c.out), 0, back ? "PWL NSEG=4 X0=0 Y0=0 X1=" + num(t1) + " Y1=0 X2=" + num(t1 + tI) + " Y2=" + num(-step.dI) + " X3=" + num(t2) + " Y3=" + num(-step.dI) + " X4=" + num(t2 + tI) + " Y4=0" : "PWL NSEG=2 X0=0 Y0=0 X1=" + num(t1) + " Y1=0 X2=" + num(t1 + (tI || 1e-9)) + " Y2=" + num(step ? step.dI : 0)].join(" "));
    let tail;
    const local=V && S.v.ck==="own";
    if(cold){
      const runTime=Math.max(.006,.004+2*(S.v.Css*.6/10e-6)+200*Ts);
      tail=[".OPTIONS PSP_NPT=20001",".PRINT ALL",".TRAN "+num(runTime)+" 0",".END"];
    } else {
    if(!local) { D.gap(); D.rem("---------------------------------------------------------------- trigger of the periodic operating point"); }
    const trig = V ? "ckp" : S.Nph > 1 ? "sel" + (S.ctl.length > 1 ? "_0" : "") + "_0" : "ck" + (S.ctl.length > 1 ? "_0" : "");
    if (V && !local) { D.rem("A clock of its own for the search: one edge in every switching period, with the first clock edge of the leader."); D.pulse("ckp", "ckp", 0, VH, Fs, 0.5, 0); }
    let pop="X_U1.XPOP.!D_CYCLE";
    if(!local){D.V("pop", "popref", "0", VH/2); pop=D.gate("COMP", "pop", ["popout"], [trig, "popref"], 0);}
    const T = Ts*S.Nph, f1 = o.f1 || Math.max(10, Number((Fs/5000).toPrecision(1))), f2 = o.f2 || Fs/2;
    tail = [".OPTIONS PSP_NPT=10001 POP_ITRMAX=200 POP_OUTPUT_CYCLES=5", ".PRINT ALL", ".POP TRIG_GATE=" + pop + " TRIG_COND=0_TO_1 MAX_PERIOD=" + num(3*T) + " CONVERGENCE=1p CYCLES_BEFORE_LAUNCH=10 TD_RUN_AFTER_POP_FAILS=" + num(2000*T)];
    if (closed) {
      const density=o.density??50;
      if (!Number.isInteger(density)||density<1||density>1000) throw Error("Use 1 to 1,000 AC points per decade.");
      tail.push(".AC DEC " + density + " " + num(f1) + " " + num(f2));
    }
    tail.push(".TRAN " + num(cycles*Ts) + " 0", ".END");
    }
    const chips = V ? { [V.ic.model.sub]: V.ic.model, [V.dr.model.sub]: V.dr.model, ...(V.clock?{[P.renClockModel.sub]:P.renClockModel}:{}) } : null;
    if(V){
      notes.push("ISL73041 nominal mode only. In the supplied library line 131 contains 0.1.3. R8 is fixed to the STAT=0 branch value of 0.9 Ohm.");
      if(c.Vg<4.75||c.Vg>13.2)notes.push("Driver VDD outside the recommended 4.75 to 13.2 V range. Check the bias supply.");
      if(!cold && S.v.ck!=="own")notes.push("Ideal external clocks at twice per-phase fSW for POP and AC. A separate phase-aligned source marks one complete switching period.");
    }
    const mended = D.mend(); if (mended) notes.push(mended);
    if (V && V.ic.model.differs) notes.unshift(V.ic.model.differs);
    const text=D.text(head(S,D,notes,o,V),tail);
    return { text: V ? P.renesas.insert(text,chips) : text, about: head(S, D, notes, o, V, true), nodes: D.node, count: D.count, notes, probe: D.probe, chips, loop: cold ? null : V ? ["FBT", V.hear] : D.loop || null };
  }
  const builtWords = (S, chips) => { const q = S.built; if (chips) return "transistors of " + P.show(q.ron, "\u03a9") + " that conduct backwards above " + P.show(q.vsd, "V") + (S.caps ? ", with their output capacitance" : "") + ", each closed while its gate stands above " + P.show(Number(S.v.Vpl.toPrecision(3)), "V") + "; " + (S.v.side === "winding" ? "the winding of every inductor with its resistance, which the controller feels through a filter" : "a shunt in line with every inductor, with its inductance, and the filter to the controller's pins"); return "transistors of " + P.show(q.ron, "\u03a9") + " that conduct backwards above " + P.show(q.vsd, "V") + ", " + P.show(q.rl, "\u03a9") + " in line with every inductor, the upper gate on " + P.show(q.ton + q.tdu, "s") + " after the clock and off " + P.show(q.toff, "s") + " after the comparator, dead times of " + P.show(q.tdu, "s") + " and " + P.show(q.tdl, "s") + (S.caps ? ", output capacitance and gate charge" : ""); };

  /* The voltage loop: what the amplifier hears, the load line, the amplifier, and the place where the loop is cut for the frequency response. */
  function loop(D, S, coils, line, notes, buffer, divider) {
    const c = S.c, cs = S.cs, a = S.amp, x = S.set.x, split = Array.isArray(cs.sense) ? cs.sense : null, k = split && split.length > 2 ? split[2] : 1, m = c.m, at = m + (split ? 1 : 0), mc = at + (line && line[1] > 0 ? 1 : 0);
    const tap = name => { if (!buffer) return name; D.E("buf_" + name, "buf_" + name, "0", name, "0", 1); return "buf_" + name; };
    const outT = tap(c.out), firstT = c.first ? tap(c.first) : null;
    const src = cs.sense && cs.sense !== "load" ? firstT : outT, RL = line ? line[0]/k : 0, I0 = line ? line[2] : 0, xe = Array.from(x.slice(mc, mc + cs.n));
    const cmd = divider ? "vc" : "vca";
    let hear = divider ? "fbt" : src, ref = cs.sense && cs.sense !== "load" ? (split ? c.Vref/k : c.Vfirst) : c.Vref;
    if (split && a) {                              // (an operational amplifier holds its input at its reference, and that lifts the node between R_h and R1)
      D.rem("Behind two filter stages: R_h from the load, C_h from the first capacitor."); D.R("h", outT, "fbm", a.Rh); D.C("h", firstT, "fbm", a.Ch, -x[m] - (a.type === "op" ? a.Vr*(1 - 1/k) : 0)); hear = "fbm";
    }
    else if (split) { D.rem("Behind two filter stages: the steady part from the load, the fast part from the first capacitor."); D.E("fbk", "fbk", "0", outT, "0", 1/k); D.E("fb1", "fb1", "0", firstT, "0", 1); D.R("h", "fbk", "fbm", 1e3); D.C("h", "fb1", "fbm", split[1]/k/1e3, x[m] !== undefined ? -x[m] : 0); hear = "fbm"; }
    // FBM is on the return side of a series test source. Only the
    // compensator sees FBT. The droop path stays connected around the break.
    if(divider && split)hear="fbt";
    const atRef = line && a && a.type !== "op";          // the load line lowers the reference of a transconductance amplifier
    if (line) {
      if (a && a.type === "op" && split) err("a load line with an operational amplifier behind two filter stages is not written");
      D.rem("Load line: " + P.show(line[0], "\u03a9") + (line[1] > 0 ? " behind " + P.show(line[1], "s") : "") + ". A copy of the inductor currents runs through a resistance, and its voltage " + (atRef ? "lowers the reference of the amplifier." : "is added to what the amplifier hears."));
      coils.forEach(q => D.F("ll_" + q, "0", "xd", D.probe.get(q), 1)); D.R("ll", "xd", "0", RL); if (line[1] > 0) D.C("ll", "xd", "0", line[1]/RL, x[at]);
      if (!atRef) { D.E("ll", "hear", hear, "xd", "0", 1); hear = "hear"; } ref += RL*I0;
    }
    const refTo = (name, Vr, pass) => { if (atRef) { D.V("ref", "ref0", "0", Vr); D.E("ll", name, "ref0", "xd", "0", -pass); } else D.V("ref", name, "0", Vr); };
    if (!a) {                                      // the compensator as its transfer function: integrators made of a capacitor and controlled sources
      D.rem("The compensator as its transfer function: every state is the voltage of a capacitor of 1 nF, charged by controlled sources.");
      notes.push("The compensator is written as its transfer function, not as parts: the design gives none that could be drawn" + (S.v.amp === "opto" ? " for a TL431 with its optocoupler" : "") + ".");
      D.V("ref", "ref", "0", ref); const n = cs.n, C0 = 1e-9;
      for (let i = 0; i < n; i++) { D.C("xs" + i, "xs" + i, "0", C0, xe[i]); if (cs.B[i] !== 0) D.G("xs" + i + "_e", "0", "xs" + i, "ref", hear, C0*cs.B[i]); for (let j = 0; j < n; j++) if (cs.A.get(i, j) !== 0) D.G("xs" + i + "_" + j, "0", "xs" + i, "xs" + j, "0", C0*cs.A.get(i, j)); }
      D.R("vca", cmd, "0", 1); for (let j = 0; j < n; j++) if (cs.C[j] !== 0) D.G("vca_" + j, "0", cmd, "xs" + j, "0", cs.C[j]); if (cs.D !== 0) D.G("vca_e", "0", cmd, "ref", hear, cs.D);
    } else {
      const h0 = ampStart(a, cs, xe), kdvc = h0 ? null : 0;
      const u = h0 || (a.C2 > 0 ? [0, 0] : [0]).concat(a.tx > 0 ? [0] : []), comp0 = a.type === "op" ? -a.Vr : 0;       // an operational amplifier: its capacitors are counted from the inverting input
      if (a.type === "gm") {
        D.rem("Transconductance amplifier, " + P.show(a.gm, "S") + ": divider, reference of " + P.show(a.Vr, "V") + ", R2 and C1 to ground" + (a.C2 > 0 ? ", C2 beside them." : "."));
        D.R("top", hear, "fb", a.Rtop); D.R("bot", "fb", "0", a.Rbot); refTo("ref", a.Vr, a.Rbot/(a.Rtop + a.Rbot)); D.G("ea", "0", "comp", "ref", "fb", a.gm);
        D.R("comp", "comp", "nc1", a.R2); D.C("comp", "nc1", "0", a.C1, u[0]); if (a.C2 > 0) D.C("pole", "comp", "0", a.C2, u[1]);
      } else if (a.type === "gmf") {
        D.rem("Transconductance amplifier, " + P.show(a.gm, "S") + ", with R2, C1" + (a.C2 > 0 ? ", C2" : "") + " back to its inverting input; R1 is the upper resistor of the divider.");
        notes.push("With the parts back to the inverting input a small part of the signal goes forward through them, past the amplifier. The app's formula leaves that out, so the loop of this netlist differs a little from the app's above the compensator's pole.");
        D.R("top", hear, "fb", a.R1); D.R("bot", "fb", "0", a.Rb); refTo("ref", a.Vr, a.Rb/(a.R1 + a.Rb)); D.G("ea", "0", "comp", "ref", "fb", a.gm);
        D.R("comp", "comp", "nc1", a.R2); D.C("comp", "nc1", "fb", a.C1, u[0] - a.Vr); if (a.C2 > 0) D.C("pole", "comp", "fb", a.C2, u[1] - a.Vr);
      } else {
        D.rem("Operational amplifier with R1, R2, C1" + (a.C2 > 0 ? ", C2" : "") + "; its reference is " + P.show(a.Vr, "V") + ", and a resistor to ground at the inverting input sets the level.");
        D.R("in", hear, "inv", a.R1); D.R("bot", "inv", "0", a.Rb); D.V("ref", "ref", "0", a.Vr); D.E("ea", "comp", "0", "ref", "inv", 1e8);
        D.R("comp", "inv", "nc1", a.R2); D.C("comp", "comp", "nc1", a.C1, u[0] + comp0); if (a.C2 > 0) D.C("pole", "comp", "inv", a.C2, u[1] + comp0);
      }
      let out = "comp";
      if (a.kd !== 1 || a.tx > 0) { D.E("kd", "vck", "0", "comp", "0", 1/a.kd); out = "vck"; }          // (a buffer too: what follows takes no current from the amplifier's network)
      if (a.tx > 0) { D.rem("A delay of " + P.show(a.tx, "s") + " that no data sheet names, as an all-pass."); D.R("tx", out, "txl", 1e3); D.C("tx", "txl", "0", a.tx/2/1e3, u[u.length - 1]); D.E("tx", "vcd", out, "txl", out, 2); out = "vcd"; }
      D.R("j_vca", out, cmd, 1e-3);
    }
    const drive = divider ? "fbt" : "vc", ret = divider ? (split ? "fbm" : src) : "vca";
    D.loop = [drive.toUpperCase(),ret.toUpperCase()];
    if (divider) notes.push("Voltage injection at the feedback input assumes its impedance is high compared with the output impedance at the tap. Loading can change the measured return and stage ratios.");
    D.rem("AC injection between " + D.loop.join(" and ") + ". Studio loop gain = -V(" + D.loop[1] + ")/V(" + D.loop[0] + ").");
    D.out.push(["V_INJ", D.n(drive), D.n(ret), "AC 1 0"].join(" "));
  }

  // ---------------------------------------------------------------- around the makers' own models
  /* What a netlist around the makers' own SIMPLIS models needs: controller and driver of the design with a model that the library knows, the
     transistor, a clock from outside, and a compensator made of parts. Throws a sentence that says what is missing. */
  function vendorOf(S) {
    const v = S.v, L = P.LIBRARY || {}, ic = L.controller && L.controller[v.ic], dr = L.driver && L.driver[v.ig], fet = S.built ? S.built.fet : null;
    if (S.kind !== "buck" || !S.built) err("only a buck converter as it is built is written around the makers' models");
    if (!ic || !ic.model || !dr || !dr.model) err("the library knows no SIMPLIS model of the maker for this controller and this driver");
    if (!fet) err("the transistor of this design is not one of the library: its gate is not known");
    if (v.ck==="own" && v.N!==ic.pair) err("Multiple controllers require external synchronization.");
    if (!ic.N.includes(v.N) || !ic.sides.includes(v.side)) err("Unsupported Renesas phase count or sense connection.");
    if (!S.amp || S.amp.type !== "gm" || S.cs === "open") err("the compensator of this design is not one of parts at the controller's pins");
    if (v.N % ic.pair || !(v.N >= ic.pair)) err("the controller drives " + ic.pair + " phases: " + v.N + " phases cannot be shared out");
    if (!(S.c.tf && typeof S.c.tf === "object" && S.c.tf.Rs > 0) || !(v.Rfs > 0 && v.Cfs > 0)) err("the design names no shunt or winding with its filter for the controller's current pins");
    return { ic, dr, fet, G: gateOf(v, fet), M: v.N/ic.pair, isn: [], fets: [] };
  }
  /* Controllers, drivers and gates of a buck converter with the makers' models, and the parts of the design at their pins, named as in the list of
     parts (P.bom) with the chip behind: U1 the leader, then the followers, then the drivers in the order of the data sheet's phases. Controller c
     drives the phases c and c + M of the power stage, half a period apart: these are the phases 2c + 1 and 2c + 2 of the data sheet. */
  function vendor(D, S, V, notes) {
    const v = S.v, c = S.c, a = S.amp, x = S.set.x, cs = S.cs, Fs = 1/c.Ts, M = V.M, N = v.N, G = V.G, im = V.ic.model, dm = V.dr.model, IN = "in", two = M > 1;
    const fixed = (list, ref) => { const r = list.find(q => q[0] === ref); if (!r) err("the library names no part " + ref); return r[2]; }, call = (m, at) => m.pins.map(p => at[p] !== undefined ? at[p] : err("the pin " + p + " of " + m.sub + " is not wired"));
    const clk = P.LIBRARY.clock && P.LIBRARY.clock[v.ck], hi = clk ? 5 : 3.3, phc = has(v.phc) ? v.phc : 360/M, U = n => "U" + n, pw = (cc, h) => "pwm_" + (2*cc + h + 1);
    // ------------------------------------------------------------ clock
    D.gap(); D.rem("---------------------------------------------------------------- clock");
    if (V.clock) P.renClock(D,S,V,notes);
    else if(v.ck==="own"){
      D.rem("Free-running ISL73847. The 1 GOhm termination leaves SYNC-I effectively open.");
      D.R("idle", "sync_U1", "0", 1e9);
    } else {
    D.rem("In place of the clock generator" + (clk ? " " + v.ck : "") + ": " + P.show(2*Fs, "Hz") + " at SYNC-I of every controller, twice the switching frequency, 0 V and " + P.show(hi, "V") + (two ? "; from one controller to the next " + num(phc) + " deg later." : "."));
    for (let cc = 0; cc < M; cc++) D.pulse("clk_" + U(cc + 1), "sync_" + U(cc + 1), 0, hi, 2*Fs, 0.5, cc*phc/360/(2*Fs));
    }
    // ------------------------------------------------------------ controllers
    D.gap(); D.rem("---------------------------------------------------------------- controllers"); D.rem("The maker's model " + im.sub + " (" + v.ic + "), once for every pair of phases, with the parts of the design at its pins.\nPins in the order of its .subckt line: " + im.pins.join(" ") + ". " + im.vars + " selects nominal operation. The input is an ideal DC supply.");
    if (!V.cold) D.rem("External capacitors start at their operating estimates. VCC is "+num(im.vcc)+" V and VREF is "+num(a.Vr)+" V.");
    D.R("en1", IN, "en", v.Ren1); D.R("en2", "en", "0", v.Ren2);
    D.rem("VFB- of all controllers goes to ground at the load: 1 mOhm here, as in Renesas's own test circuits.");
    D.R("vfbn", "vfbn", "0", 1e-3);
    D.R("flt", "flt", "vcc_" + U(1), fixed(V.ic.shared, "R_FLT"));
    for (let cc = 0; cc < M; cc++) {
      const u = U(cc + 1), n = t => t + "_" + u, k1 = P.phaseIndex(v,2*cc), k2 = P.phaseIndex(v,2*cc+1), lead = cc === 0;
      D.rem(u + ", " + (lead ? (two ? "the leader" : "the controller") : M > 2 ? "follower " + cc : "the follower") + ": PWM1 to the driver of phase " + (2*cc + 1) + " (transistors Q1_" + k1 + ", Q2_" + k1 + "), PWM2 to that of phase " + (2*cc + 2) + " (Q1_" + k2 + ", Q2_" + k2 + ").");
      D.C(n("vcc"), n("vcc"), "0", fixed(V.ic.fixed, "C_VCC"), im.vcc); D.R(n("fs"), n("fs"), "0", v.Rosc); D.R(n("slope"), n("slope"), "0", v.Rslp); D.C(n("slp"), n("slope"), "0", fixed(V.ic.fixed, "C_SLP"), im.islope*v.Rslp);
      D.C(n("ss"), n("ss"), "vfbn", v.Css, im.vcc); D.C(n("vref"), n("vref"), "vfbn", fixed(V.ic.fixed, "C_VREF"), a.Vr);
      if (v.Rdrp > 0) { D.R(n("droop"), n("vref"), two ? "droop" : n("droop"), v.Rdrp); D.C(n("droop"), two ? "droop" : n("droop"), "vfbn", v.Cdrp, a.Vr); }
      D.R(n("sync"), n("synco"), "0", fixed(V.ic.fixed, "R_SYNC")); D.R(n("imon"), n("imon"), "0", fixed(V.ic.fixed, "R_IMON")); D.R(n("pg"), n("pg"), n("vcc"), fixed(V.ic.fixed, "R_PG"));
      D.R(n("pwm1"), pw(cc, 0), "0", fixed(V.ic.fixed, "R_PWM1")); D.R(n("pwm2"), pw(cc, 1), "0", fixed(V.ic.fixed, "R_PWM2"));
      const droop = v.Rdrp > 0 ? (two ? "droop" : n("droop")) : "vref_U1";
      D.X(u, call(im, { VDD: IN, PWM1: pw(cc, 0), SYNC_I: n("sync"), EN: "en", SYNC_O: n("synco"), ISEN1P: "isp_" + k1, VCC1: n("vcc"), ISEN1N: V.isn[k1], VCC2: n("vcc"), GND: "0", FS: n("fs"), SLOPE: n("slope"), SS: n("ss"), _FLT: "flt", COMP: "comp", IMON: n("imon"), VREF: n("vref"),
        ISEN2N: V.isn[k2], DROOP: droop, ISEN2P: "isp_" + k2, VFBN: "vfbn", PG: n("pg"), VFBP: lead ? "fb" : droop, PWM2: pw(cc, 1) }), im.sub, im.vars);
    }
    if (!(v.Rdrp > 0) && two) notes.push("With zero droop resistance the leader VREF alone drives DROOP. Each follower uses its own reference bypass.");
    // ------------------------------------------------------------ drivers
    D.gap(); D.rem("---------------------------------------------------------------- drivers"); D.rem("The maker's model " + dm.sub + " (" + v.ig + "), once for every phase. Pins in the order of its .subckt line:\n" + dm.pins.join(" ") + ".\nEN at AVCC; the dead times by R_DU and R_DL; the gate supply PVCC by its divider to FB, " + P.show(G.Vdr, "V") + "; all FLT pins on one line. The capacitors at VDD are left out.");
    const gres = [["ugh", "Rgu", "gu"], ["ugl", "Rgd", "gu"], ["lgh", "Rgl", "gl"], ["lgl", "Rgk", "gl"]];
    for (let cc = 0; cc < M; cc++) for (let h = 0; h < 2; h++) {
      const k = P.phaseIndex(v,2*cc+h), u = U(M + 2*cc + h + 1), n = t => t + "_" + u, pin = {};
      D.rem(u + ": phase " + (2*cc + h + 1) + ", transistors Q1_" + k + " and Q2_" + k + ", switch node X" + k + ".");
      D.C(n("avcc"), n("avcc"), "0", fixed(V.dr.fixed, "C_AVCC"), dm.avcc); D.C(n("flt"), "flt", "0", fixed(V.dr.fixed, "C_FLT"), im.vcc); D.R(n("du"), n("rdu"), "0", v.Rdu); D.R(n("dl"), n("rdl"), "0", v.Rdl);
      D.C(n("boot"), n("boot"), "x" + k, v.Cbt, G.Vdr); D.C(n("pvcc"), n("pvcc"), "0", v.Cpv, G.Vdr); D.R(n("fb1"), n("pvcc"), n("pfb"), v.Rpf); D.R(n("fb2"), n("pfb"), "0", v.Rpg);
      for (const [p, key, g] of gres) { if (v[key] > 0) { D.R(n(p), n(p), g + "_" + k, v[key]); pin[p] = n(p); } else pin[p] = g + "_" + k; }
      D.X(u, call(dm, { PWM: pw(cc, h), EN: n("avcc"), BOOT: n("boot"), UGH: pin.ugh, _FLT: "flt", UGL: pin.ugl, RDU: n("rdu"), PHS: "x" + k, RDL: n("rdl"), LGH: pin.lgh, AVCC: n("avcc"), LGL: pin.lgl, VDD: IN, FB: n("pfb"), PVCC: n("pvcc"), PGND: "0", SGND: "0" }), dm.sub, dm.vars);
    }
    // ------------------------------------------------------------ gates
    D.gap(); D.rem("---------------------------------------------------------------- gates of the transistors"); D.rem("Every gate is its input capacitance of " + P.show(G.Ciss, "F") + " behind the transistor's own gate resistance. The switch of the power stage closes\nwhile the voltage from gate to source, GS_..., stands above " + P.show(Number(G.Vpl.toPrecision(3)), "V") + " (0.2 V of hysteresis).");
    const rg = Math.max(V.fet.rg || 0, 1e-3);
    for (const f of V.fets) {
      const m = /^Q([12])_(\d+)$/.exec(f.name) || err("the transistor " + f.name + " is not one of a phase"), pinNode = (m[1] === "1" ? "gu_" : "gl_") + m[2], gi = f.src === "0" ? "gs_" + f.name : "gi_" + f.name;
      D.R("g_" + f.name, pinNode, gi, rg); D.C("iss_" + f.name, gi, f.src, G.Ciss, f.on ? G.Vdr : 0); if (f.src !== "0") D.E("gs_" + f.name, "gs_" + f.name, "0", gi, f.src, 1);
    }
    // ------------------------------------------------------------ voltage loop
    D.gap(); D.rem("---------------------------------------------------------------- voltage loop");
    const split = a.split, line = cs.line || null, m = c.m, at = m + (split ? 1 : 0), mc = at + (line && line[1] > 0 ? 1 : 0), u0 = ampStart(a, cs, Array.from(x.slice(mc, mc + cs.n))) || [0, 0];
    let hear = cs.sense && cs.sense !== "load" ? c.first : c.out;
    if (split) { D.rem("Behind two filter stages: R_h from the load, C_h from the first capacitor."); D.R("h", c.out, "fbm", a.Rh); D.C("h", c.first, "fbm", a.Ch, has(x[m]) ? -x[m] : 0); hear = "fbm"; notes.push("R_h and C_h join at FBM. In an AC test, measure B from FBM to FBT before R_top. Check the effect of loading at this junction."); }
    if(!V.cold) D.rem("Divider and compensator at the leader: R_top to VFB+, R_bot from there to VFB-; R_comp and C_comp, C_pole beside them, at COMP.\nCOMP of all controllers is one line. It starts " + num(im.ped) + " V above the control voltage of the app's models: there the model's ramp begins.");
    D.R("top", V.cold ? hear : "fbt", "fb", a.Rtop); D.R("bot", "fb", "vfbn", a.Rbot); D.R("comp", "comp", "nc1", a.R2); D.C("comp", "nc1", "0", a.C1, im.ped + u0[0]); if (a.C2 > 0) D.C("pole", "comp", "0", a.C2, im.ped + (has(u0[1]) ? u0[1] : u0[0]));
    if (V.cold) return;
    if (line) notes.push("The load line is the controller's own, by R_DROOP and C_DROOP. Use B at the divider in Studio. Droop remains closed and the command response can differ.");
    V.hear = hear.toUpperCase();
    D.rem("The loop is cut here for the frequency response, by a source between " + V.hear + " and FBT, the upper end of R_top: loop gain = -V(" + V.hear + ")/V(FBT).");
    D.out.push(["V_INJ", D.n("fbt"), D.n(hear), "AC 1 0"].join(" "));
  }

  const SEEN = "The exported wiring can be checked in Studio. Validate the operating point, waveforms and AC traces in SIMPLIS.";
  /* What stands above the netlist; sheet: the same for the simulator window of the schematic, which is run and named otherwise. */
  function head(S, D, notes, o, V, sheet) {
    const v = S.v, K = P.KIND[S.kind], out = [], run = sheet ? "To run it: menu Simulator > Run Schematic (F9). It finds the periodic operating point (POP)," : "To run it: in the command shell of SIMetrix/SIMPLIS, menu SIMPLIS > Run Netlist... It finds the periodic operating point (POP),",
      named = sheet ? "Read the signal names from their flags. Signals include " : "Named nets are listed in .NODE_MAP. Signals include ";
    const say = t => out.push(("* " + t).trimEnd());
    say((o.title || "Converter Studio Real Parts") + ": " + (o.name || K.name || S.kind) + ", as a circuit for SIMPLIS" + (V ? " around " + V.ic.maker + "'s own models" : ""));
    say((K.name || S.kind) + (S.ctl.length > 1 ? ", " + S.ctl.length + " phases" : "") + ", " + P.show(S.c.Vg, "V") + " in, " + P.show(S.c.Vref, "V") + " and " + P.show(S.pt.Io, "A") + " out, " + P.show(1/S.Ts, "Hz") + ".");
    const fitted = P.coilBom(v);
    for (const b of fitted) {
      const slot = b.ref === "L" ? "L" : "Lf", key = "coil" + slot;
      const R = slot === "L" ? P.inductorDcr(S.kind, v) : v.RLf;
      say("Coilcraft " + b.ref + " = " + b.n + " x " + b.value + ", each " + num(v[slot]) + " H, DCR " + num(R) + " Ohm (" + (v[key + "Basis"] === "max" ? "max" : "typ") + " at 25 C, winding " + num(v[key + "Temp"]) + " C).");
    }
    if (fitted.length) say("Linear inductance and winding DCR only. Bias dependence, saturation, AC copper and core loss are excluded.");
    if (V) {
      const im = V.ic.model, dm = V.dr.model;
      say("Embedded Renesas models. " + V.M + " x " + im.sub + " and " + v.N + " x " + dm.sub + (V.clock?" plus ISL74420_CHIP.":"."));
      say("V2 controller and 20260818 driver. The selected "+v.iq+" uses a Studio switch, reverse path and capacitances. No separate .lb files are required.");
      say("Per-phase winding DCR "+num(v.side==="winding"?v.Rwi:v.RL||0)+" Ohm. "+(v.side==="winding"?"The RC network senses the whole winding.":"Separate sense shunt "+num(v.Rsh)+" Ohm."));
      if (V.cold) say("Startup transient at fixed input voltage with a resistive load. External inductors and output capacitors start at zero. No POP or AC sweep.");
      else {
        say(run);
        say("then an AC sweep and a transient run" + (o.step ? " with a load step." : "."));
        say("Initial operating estimates apply to the external passives. The supplied models set their internal states.");
      }
      say(named + "OUT output, COMP the control voltage, PWM_1 ... what the controllers give the drivers, GS_Q1_0 ... the gate voltages, X0 ... the switch nodes, FLT the fault line of all chips. The inductor");
      say("currents run through the sources V_S_... at 0 V."+(V.cold?"":" Studio loop gain is minus the voltage of " + V.hear + " over that of FBT."));
      say("The chip models supply their own internal dynamics. Confirm their pinouts, model revisions and startup behavior before interpreting results.");
    } else {
      say(S.level === "built" ? "As-built circuit with device resistances and gate timing." : "Studio switching model. See notes below for any circuit substitutions.");
      say("");
      say(run);
      say((S.cs === "open" ? "then a transient run" : "then the AC sweep and a transient run") + (o.step ? " with the load step." : "."));
      say("Studio supplies the initial voltages and currents for discrete capacitors and inductors.");
      say(named + "OUT output, VC control voltage, " + (S.ctl.length > 1 ? "Q_0" : "Q") + " the flip-flop of the " + (S.ctl.length > 1 ? "first " : "") + "comparator, G_... the gates. Current sensing uses");
      say("zero-volt readers, either separate or inside four-terminal amplifiers. " + (S.cs === "open" ? "VC is fixed. There is no AC injection or loop measurement." : "Studio loop gain is minus the voltage of " + D.loop[1] + " over that of " + D.loop[0] + "."));
      say("Use POP to establish the operating point before interpreting the AC results.");
      say(SEEN);
    }
    if (S.kind === "buck" && v.N > 1 && v.ic === "ISL73847SEH") {
      for (let p=0;p<v.N;p++) {
        const k=P.phaseIndex(v,p);
        say("Physical phase " + (p+1) + " maps to X" + k + " and L_IL" + k + (V ? ", current reader V_S_IL" + k : "") + ".");
      }
    }
    if (!V && v.side === "inductor") say("Power path per inductor = winding " + num(v.RL||0) + " Ohm + shunt " + num(v.Rsh) + " Ohm. The sense copy adds no second drop.");
    if (!V && v.side === "winding") say("Power path and sense copy share " + num(v.Rwi) + " Ohm winding DCR. No separate shunt.");
    if (!V && (v.side === "switch" || v.side === "low") && !S.built) say("Switch shunt is a signal copy only. Its series loss is excluded.");
    for (const t of notes) { say(""); say("Note: " + t); }
    say("");
    return out;
  }

  P.simplis = { spec, deck, canDivider, ampOf, ampStates, Deck, builtBuck, builtOf, gateOf, vendorOf, SEEN };
});

