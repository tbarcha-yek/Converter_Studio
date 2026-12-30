
/* forward.js - sources, loads, rectifiers and the current signal as pieces of a netlist, and the converters
   derived from the buck converter: forward (Chapter 18), active clamp (19), push-pull and full bridge (20), all of
   them with diodes or transistors as rectifiers (21). A port of pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { cx, cexp, he, ex, brent, Net, Circuit, RMIN, warn, has, need, nonneg, given, finite, part, one, take, stage2, blank, command, setQp, undamped, bank, Zload, pair, behind, feeds, firstOf, beyond, znet, Buck, outFilter, modeOf,
    triangle, packet, packets, noRefined, where, between, behindShunt } = P;
  const err = text => { throw new Error(text); };
  const PI = Math.PI;

  // ---------------------------------------------------------------- pieces of a netlist
  /* The input: the source vg at node "in", or an InputFilter src between the two, whose states are added to guess
     (Pin: about the power taken). ret: the input's return. clamp: a node that is held at twice the voltage of "in"
     (a winding that is clamped to the input rails, with the two diodes drawn as one). */
  function source(net, src, guess, Vg, Pin, ret, clamp) {
    ret = ret || "0";
    if (!src) { net.V("in", ret, "Vg", { vg: 1 }); if (clamp) net.V(clamp, "0", "Vcl", { vg: 2 }); return; }
    net.V("src", ret, "Vg", { vg: 1 });
    src.place(net, "src", "in", ret, guess, Vg, Pin/Vg, "");
    if (clamp) { net.W(clamp, "in", 1, null, "twice"); net.W("in", ret, 1, null, "twice"); }          // an ideal transformer, 1 to 1, holds it
  }
  /* What hangs on the node "out": the resistor R, or a load of the same power of which the part cpl is taken as
     constant power, around Vo a current 2 P/Vo less a conductance P/Vo^2; and the test current io. slow: [[state, weight], ...], given
     where every capacitor at this node has an inductance in series. A load that draws more current the instant the voltage steps down would be
     unstable against that inductance by itself, and no real load is that fast. So the constant power then follows the voltage behind the
     inductances: of every capacitor its own voltage and that across its ESR, the mean by capacitance; and the node has the resistor R alone.
     Without the inductances that is the voltage of the node. */
  function load(net, R, Vo, cpl, slow) {
    cpl = cpl || 0;
    if (!(cpl >= 0 && cpl <= 1)) err("the part of the load that is constant power lies between 0 and 1");
    if (cpl && slow) { net.R("out", "0", R, "Rload"); for (const [q, wt] of slow) net.J("out", "0", -2*cpl*wt/R, q, "Jcp_" + q); }
    else if (cpl !== 0.5) net.R("out", "0", R/(1 - 2*cpl), "Rload");            // at a half the conductances cancel
    if (cpl) net.I("out", "0", { one: 2*cpl*Vo/R }, "Icp");
    net.I("0", "out", { io: 1 }, "io");
  }
  /* Secondary of a forward converter: winding s1-0 with n turns, leakage inductance, forward and freewheel rectifier to
     node x: diodes D1, D2, or (sr) transistors QF, QW. */
  function rect(net, c) {
    net.W("s1", "0", c.n, "Ws");
    if (c.Llk > 0) net.L("s1", "a", c.Llk, "i1", c.Rsec); else if (c.Rsec > 0) net.R("s1", "a", c.Rsec);
    const a = c.Llk > 0 || c.Rsec > 0 ? "a" : "s1", [r1, r2] = pair(c.rF);
    if (c.sr) { net.Q("x", a, "QF", r1, c.Vsd, c.rsd); net.Q("x", "0", "QW", r2, c.Vsd, c.rsd); }
    else { const [v1, v2] = pair(c.VF); net.D(a, "x", "D1", v1, r1); net.D("0", "x", "D2", v2, r2); }
  }

  // ---------------------------------------------------------------- the current signal over the barrier (Chapters 27 and 28)
  /* The gate of the transistor in a current transformer: on from the turn-on of the primary switches after the clock to
     their turn-off after the trip. */
  P.senseGate = function (net, prog, gates0) {
    if (!net.dev.some(d => d.name === "Dct" && d.kind === "Q")) return [prog, Object.assign({}, gates0)];
    const prim = ["Q1", "QA", "QB", "QC", "QD"], pick = (p, f, better) => p.reduce((b, q, k) => f(q) && (b < 0 || better(q[1], p[b][1])) ? k : b, -1);
    return [prog.map(p => {
      const on = pick(p, q => q[0] === "clk" && prim.some(k => q[2][k]), (a, b) => a >= b), end = pick(p, q => q[0] === "trip" && prim.some(k => k in q[2]), (a, b) => a < b);
      return p.map((q, k) => k === on || k === end ? [q[0], q[1], Object.assign({}, q[2], { Dct: k === on ? 1 : 0 })] : q);
    }), Object.assign({}, gates0, { Dct: 0 })];
  };
  /* The time constant tf of a filter must not be negative. As {net: value} it may be: it then is the net lag of a shunt, behind which
     the signal can be ahead of the current (made by behindShunt). */
  function lagOf(c) { if (c.tf && typeof c.tf === "object") c.tf = c.tf.net; else nonneg({ tf: c.tf }); return c; }
  function side(c) {
    if (c.side !== "primary" && c.side !== "secondary") err("the current is sensed on the primary or on the secondary side");
    if (c.ct && c.side !== "primary") err("the current transformer carries the primary current over the barrier: with sensing on the secondary side there is none");
    c.Sd = 0; c.Vd = 0;
  }
  /* What a current transformer takes off the sensed signal: Sd, the slope of the droop at the instant at which the
     comparator trips (V/s), and Vd, what is missing by then (V). Ipk: peak of the primary current, slope: its rise in V/s
     as the comparator sees it, ton: on-time, Toff: the time left for the reset of its core. Qr: the charge (A s) that comes back
     through the one turn at every turn-off, in a push-pull converter or a bridge. */
  function droop(c, Ipk, slope, ton, Toff, Qr) {
    c.tneg = 0; c.Vzmax = Infinity;
    if (!c.ct) return;
    const ct = c.ct, Ri = c.Ri, t = Math.max(ton - c.td, 0), m = slope/Ri, i0 = Ipk - m*ton;
    if (i0 < -1e-3*Ipk && !ct.sync) { c.tneg = -i0/m; c.Vzmax = ct.VF*(ton + Toff - c.tneg)/c.tneg; }
    // what one pulse puts into an empty core has to be out of it again before the next one
    const full = Ipk/ct.N - ct.drawn(Ri, i0, m, ton, 0), [, wants, top] = ct.reset(Ri, full, Toff);
    if (wants > Toff && wants < Infinity) err("the core of the current transformer cannot reset: it needs " + (1e6*wants).toFixed(2) + " us at " + P.said(+top.toPrecision(3)) + " V, and the transistors are off for " + (1e6*Toff).toFixed(2) + " us");
    // the magnetizing current of the core at the turn-on and at the turn-off, the time in which it is empty, the largest voltage across the winding, and the time until the core is at rest
    [c.Ict0, c.Ict] = ct.steady(Ri, i0, m, ton, Toff); [, c.tct, c.Vct] = ct.reset(Ri, c.Ict, Toff); c.tback = ct.back(Ri, full);
    if (c.tback > Toff && c.Ict0 < 0 && !(ct.Vr > 0)) { const z = Math.sqrt(ct.L/ct.Cw); warn("the core of the current transformer is not back in time: it swings past zero, and needs " + (1e6*c.tback).toFixed(2) + " us where the transistors are off for " + (1e6*Toff).toFixed(2) + " us. It remembers the last pulse, which costs gain margin; the hand model does not know that, the exact model does (Section 27.10). A clamp of about " + P.said(+Math.sqrt(ct.VF*full*z).toPrecision(2)) + " V or a resistor of about " + P.said(+(0.5e-3*z).toPrecision(2)) + " kOhm across the winding cures it"); }
    // the diode blocks what comes back, and without a clamp it goes through Rr or into Cw: more volt-seconds the wrong way than the pulse has put into the core, and the core walks away
    { const Rz = Math.min(has(ct.Rr) ? ct.Rr : Infinity, ct.Cw > 0 ? Math.sqrt(ct.L/ct.Cw) : Infinity), n2 = x => P.said(+x.toPrecision(2)); if (!has(ct.Vz) && Rz*(Qr || 0)/ct.N > ct.L*full) warn("the core of the current transformer needs a clamp: at every turn-off the leakage inductance returns its current through the other transistors, " + n2(1e9*Qr) + " nC backwards through the current transformer. That is " + n2(1e6*Rz*Qr/ct.N) + " uVs at " + n2(1e-3*Rz) + " kOhm, more than the " + n2(1e6*ct.L*full) + " uVs of a pulse. The core comes to rest far on the other side, and the signal gets an offset that the hand model does not know; the exact model does (Section 27.10). Without a clamp the winding may see " + n2(1e-3*ct.L*full*ct.N/Qr) + " kOhm at most"); }
    const vb = ct.signal(Ri, i0, m, t, c.Ict0);
    c.Vd = Ri*(i0 + m*t) - vb; c.Sd = slope - ct.slope(Ri, m, vb);
  }
  function oneWay(c) {
    if (c.tneg > 0) err("the sensed current is negative for " + (1e6*c.tneg).toFixed(2) + " us after the turn-on, and the diode of the current transformer blocks it: the signal is not that of the hand model (Section 27.9). Use the exact model, with a clamp voltage below " + c.Vzmax.toFixed(1) + " V, or a transistor in the place of the diode");
  }
  /* A second, isolated output: a winding of n2 turns per primary turn that conducts while the switch is off, its leakage
     inductance, a rectifier, and node "out2" with a capacitor and a load. */
  function second(net, q) {
    net.W("0", "t1", q.n2, "Ws2"); let a = "t1";
    if (q.Llk2 > 0) { net.L("t1", "t2", q.Llk2, "i2", q.Rsec2); a = "t2"; } else if (q.Rsec2 > 0) { net.R("t1", "t2", q.Rsec2); a = "t2"; }
    net.D(a, "out2", "D2", q.VF2, q.rF2); net.C("out2", "0", q.C2, "v2", q.Rc2); net.R("out2", "0", q.R2, "Rload2");
  }
  /* What every converter with a netlist can do: exact(comp, {src, cpl}) solves it and closes the loop. */
  const solved = (c, o) => { o = o || {}; return c.circuit(o.src, o.cpl).solve(); };
  const start = e => { e.x0 = {}; e.net.st.forEach((k, i) => { e.x0[k] = e.orbit.x[i]; }); return e; };

  // ---------------------------------------------------------------- the forward converter
  /* Two-switch (kind "two") or with a reset winding (kind "reset", nr turns per primary turn), with peak current-mode
     control of the primary current. n = Ns/Np. Ri: volts per ampere of primary current. The attributes are the operating
     point by hand, with the drops taken at the average current: Von and Voff (voltage across L while the switch is on and
     off), De (part of the period in which iL rises), tc (commutation time), D (duty cycle of the switch), the slopes Sn,
     Sf and Sm, mc, Qp, Im and Ip (peaks of the magnetizing and of the primary current), eps (what the losses add to Z/Rx
     in the one-line model). side, ct, shunt: where and how the current is sensed; Rs is the sense gain per ampere of iL. */
  class Forward {
    constructor(p) {
      take(this, p, "Vg Vo n L C Rc R Fs Ri", { Se: 0, Lm: null, Llk: 0, Rpri: 0, Rsec: 0, RL: 0, VF: 0, rF: 0, td: 0, tb: 0, tf: 0, Dmax: 0.5, Lf: null, RLf: 0, Cf: null, Rcf: 0, Lesl: 0, sr: false, tsr: 0,
        Vsd: 2, rsd: 0, kind: "two", nr: 1, side: "primary", ct: null, shunt: null });
      const { Vg, Vo, n, L, R, Fs, Ri, nr, Lm, Llk, Rpri, Rsec, RL, td, tb, tf, tsr, rsd, Vsd, Se, sr, kind } = lagOf(this);
      need({ Vg, Vo, n, L, R, Fs, Ri, nr }); nonneg({ Llk, Rpri, Rsec, RL, td, tb, tsr, VF: this.VF, rF: this.rF, Vsd, rsd }); given({ Lm }); stage2(this); finite({ Se }); part({ Dmax: this.Dmax });
      if (kind !== "two" && kind !== "reset") err("the forward converter has two switches or a reset winding");
      const Ts = this.Ts = 1/Fs; this.N = 1;
      side(this);
      const prim = this.side === "primary";
      this.Rs = prim ? Ri*n : Ri;                  // volts per ampere of iL
      // the core resets against Vg (two switches) or against Vg/nr (reset winding): the switch may conduct for this part of the period at the most
      this.Dreset = Lm ? (kind === "two" ? 0.5 : 1/(1 + nr)) : 1;
      [this.VF1, this.VF2] = pair(sr ? 0 : this.VF); [this.rF1, this.rF2] = pair(this.rF);
      behind(this);
      const Io = this.Io, Ron = this.Ron = n*n*Rpri + Rsec + this.rF1;       // in the path of iL while on
      this.Voff = Vo + this.VF2 + (this.rF2 + RL)*Io;                                      // across L while off
      this.Von = (n*Vg - this.VF1 - (Ron + RL)*Io - Vo)*L/(L + Llk);                       // while on: Llk is in series and takes its share
      if (this.Von <= 0) err("no operating point: n Vg less the drops is below the output voltage");
      this.De = this.Voff/(this.Von + this.Voff); this.Dp = 1 - this.De; this.dIL = this.Voff*this.Dp*Ts/L;
      this.tc = Llk*(Io - this.dIL/2)/(n*Vg - this.VF1 + this.VF2); this.D = this.De + this.tc/Ts;
      this.Vdt = 0; this.rev = false;
      if (sr) this.rectify();
      this.ccm = !!sr || Io - this.dIL/2 > 0;      // with diodes the inductor current stops in every period if the load is below Iocrit
      if (!sr) this.Iocrit = this.crit();
      if (!this.ccm) {
        const Rc1 = 1/this.bank1.reduce((a, q) => a + 1/Math.max(q[1], 1e-12), 0);          // ESR of the capacitors
        triangle(this, n*Vg - this.VF1 - Vo + Rc1*Io, Ron + RL + Rc1, Vo + this.VF2 - Rc1*Io, this.rF2 + RL + Rc1, L + Llk);
        this.Von = this.von*L/(L + Llk); this.Voff = this.voff; this.De = this.D; this.Dp = 1 - this.D; this.tc = 0;
      }
      if (this.D > this.Dreset) err("the core cannot reset: the switch would be on for " + this.D.toFixed(3) + " of the period, and the reset allows " + this.Dreset.toFixed(3));
      this.Sn = this.Rs*this.Von/L; this.Sf = this.Rs*this.Voff/L;
      this.Sm = Lm && prim ? Ri*Vg/Lm : 0;         // the magnetizing current's own ramp
      this.Im = Lm ? Vg*this.D*Ts/Lm : 0;
      if (this.ccm) { this.ton = this.D*Ts; this.Ds = this.Dp; this.Ipk = Io + this.dIL/2; }
      this.Ip = n*this.Ipk + this.Im;
      droop(this, this.Ip, this.Sn + this.Sm, this.ton, Ts - this.ton);
      this.mc = 1 + (Se + this.Sm - this.Sd)/this.Sn; this.mcDp = this.mc*this.Dp;
      if (!this.ccm) { this.eps = 0; packet(this, n, tf, prim ? Lm : null); this.Vc += this.Sm*(this.ton - td - tf) - this.Vd; behindShunt(this); return; }
      setQp(this, this.mcDp, Se !== 0);
      this.Vc = (prim ? Ri*this.Ip : this.Rs*this.Ipk) - this.Vd - (this.Sn + this.Sm)*(td + tf) + Se*(this.ton - td);
      // The losses as the loop sees them: iL (He + s Ts mcD' + Z/Rx + eps) = vc/(n Ri). Resistance in the off-path is in
      // series with the load. The on-path's counts only through gx, because the comparator waits for the peak current.
      const gx = this.De*(this.mcDp - 1 + this.De/2)*Ts/L, vk = sr ? Vsd : this.VF2 - this.VF1, kcom = this.rev ? 0 : Llk/(n*Vg + vk);      // duration of the commutation per ampere
      this.eps = (this.rF2 + RL + (sr ? Vsd*kcom/Ts : 0))*((this.mcDp - 0.5)*Ts/L - gx) + gx*(Ron + RL) + (Se + this.Sm - this.Sd)*kcom/this.Rs;
      if (Lm && prim) this.eps -= Rpri*this.D*Ts/Lm;
      behindShunt(this);
    }
    Znet(s) { return znet(this, s); }
    crit() {                                       // the load current at which the inductor current just reaches zero
      const { n, L, Vg, Vo, Ts, VF1, VF2, Ron, RL, rF2 } = this, Lt = L + this.Llk;
      const valley = i => { const up = (n*Vg - VF1 - (Ron + RL)*i - Vo)/Lt, down = (Vo + VF2 + (rF2 + RL)*i)/L; return up > 0 ? i - 0.5*Ts*up*down/(up + down) : i; };
      let top = Vo*Ts/L + 1; while (valley(top) <= 0) top *= 2;                          // a low output voltage: the drop counts for more
      return brent(valley, 0, top, 1e-14);
    }
    /* Transistors as rectifiers (Chapter 21). While its gate is off the freewheel transistor conducts in reverse, with the
       drop Vsd in place of its channel's: for tsr before the switch closes, during the commutation, and for tsr after the
       switch has opened. Vdt is the mean voltage that this costs. rev: the inductor current is negative when that gate
       goes off, and returns to the input through the transformer at once. */
    rectify() {
      const { n, L, Ts, Io, tsr, Vsd, rsd, rF2, Llk, Vg } = this, kq = this.kind === "two" ? 2 : 1, vdt = i => Vsd + (rsd - rF2)*i;
      for (let it = 0; it < 6; it++) {
        const Iv = Io - this.dIL/2, Ipk = Io + this.dIL/2;
        this.rev = Iv < 0;
        if (this.rev) { this.tc = 0; this.Vdt = (vdt(Ipk) - n*kq*Vsd)*tsr/Ts + Llk*Iv/Ts; }                 // the leakage gives back what it would take
        else { this.tc = Llk*Iv/(n*Vg + Vsd); this.Vdt = (vdt(Iv)*tsr + vdt(Iv/2)*this.tc + vdt(Ipk)*tsr)/Ts; }
        this.De = (this.Voff + this.Vdt)/(this.Von + this.Voff); this.dIL = this.Von*this.De*Ts/L;
      }
      this.Dp = 1 - this.De; this.D = this.De + (this.tc - (this.rev ? tsr : 0))/Ts;
    }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (1/(PI*(Qp || 1)) + 0.5)*(this.Sn + this.Sf) - this.Sn - this.Sm + this.Sd; }
    circuit(src, cpl) {
      const net = new Net(), two = this.kind === "two", Rw = 0.25*this.Rpri, { tsr, td, Vsd, rsd, sr } = this, kq = two ? 2 : 1, guess = { iL: this.ccm ? this.Io - this.dIL/2 : 0 };
      source(net, src, guess, this.Vg, this.Vo*this.Io, "0", two ? "cl" : null);
      net.W("in", "pw", 1, "Wp"); net.R("pw", "p", Math.max(Rw, 1e-9)); net.Q("p", "0", "Q1", this.Rpri - Rw, kq*Vsd, kq*rsd);        // the two switches as one device
      if (two) net.D("p", "cl", "Dc"); else { net.W("r", "in", this.nr, "Wr"); net.D("0", "r", "Dr"); }
      if (this.Lm) { net.L("core", "0", this.Lm, "im"); guess.im = 0; }
      rect(net, this); outFilter(net, "x", this, cpl, guess, this.RL);
      // QW is on while Q1 is off, less the dead time tsr at either end; QF is on from QW's turn-off to the trip
      const g0 = sr ? { Q1: 0, QF: 0, QW: 1 } : { Q1: 0 }, prog = [sr ? [["clk", 0, { QW: 0, QF: 1 }], ["clk", tsr, { Q1: 1 }], ["trip", td, { Q1: 0, QF: 0 }], ["trip", td + tsr, { QW: 1 }]] : [["clk", 0, { Q1: 1 }], ["trip", td, { Q1: 0 }]]];
      let sense = this.side === "primary" ? [["Q1", 1]] : [["iL", 1]];
      if (this.ct) sense = this.ct.place(net, sense, this.Ri, guess);
      return new Circuit(net, prog, g0, this.Ts, this.Ri, sense, this.Vg, this.Vload, Object.assign(between(this), { Se: this.Se, tb: this.tb, tarm: sr ? tsr : 0, Dmax: this.Dmax, guess, ptol: 1e-8,
        Vc0: this.Rs*this.Ipk + (this.side === "primary" ? this.Ri*this.Im : 0) - this.Vd + this.Se*this.D*this.Ts }, firstOf(this)));
    }
    exact(comp, o) {
      const c = solved(this, o);
      if (!this.sr) modeOf(c, this.td, "D2");
      c.D = (c.ttrip[0] + this.td - (this.sr ? this.tsr : 0))/this.Ts;
      if (c.D > this.Dreset + 1e-9) err("the core cannot reset: the switch is on for " + c.D.toFixed(3) + " of the period, and the reset allows " + this.Dreset.toFixed(3));
      start(c);
      return comp ? c.close(comp, o && o.sense) : c;
    }
    /* Fastest rise of the average inductor current in A/s: the duty cycle of the switch at Dmax, or at the reset limit. */
    slew() { return (Math.min(this.Dmax, this.Dreset) - (this.ccm ? this.D : this.Voff/(this.Von + this.Voff)))*(this.Von + this.Voff)/this.L; }
    /* The buck converter that the output inductor sees. */
    buck() {
      if (this.twin) return this.twin.buck();
      if (this._buck) return this._buck;
      if (!this.ccm) err("the equivalent buck converter is one of continuous conduction: at this load the inductor current stops in every period");
      oneWay(this); undamped(this);
      const b = P.collect(() => new Buck({ Vg: this.Von + this.Voff, Vo: this.Voff + this.Vdt, L: this.L, C: this.C, Rc: this.Rc, R: this.R, Fs: this.Fs, Ri: this.Rs, Se: this.Se + this.Sm - this.Sd,
        td: this.td, tb: this.tb, Lf: this.Lf, RLf: this.RLf, Cf: this.Cf, Rcf: this.Rcf, Lesl: this.Lesl })).value;
      b.eps = this.eps; b.tf = this.tf; b.follow = this.follow; b._damp = ["", 1];                           // the forward converter speaks for it
      return (this._buck = b);
    }
    /* Equivalent buck, then what the transformer adds: vg acts through the turns ratio and, as it also sets the slope of
       the magnetizing current, on the comparator like a control voltage -Ri (1 - e^(-s t))/(s Lm). */
    hand(model, s, at) {
      if (!this.ccm) { command(this, this.ton - this.td); return packets(this, s, at); }
      blank(this.D*this.Ts - this.td, Math.max(this.tb, this.tc)); command(this, this.D*this.Ts - this.td + (this.sr ? this.tsr : 0));
      const [Gvc, G, Zo] = model(this.buck(), s, at); let Gvg = G.mul(this.n);
      if (this.Lm && this.side === "primary") { const t1 = this.D*this.Ts - this.td - this.tf; Gvg = Gvg.sub(ex(s.mul(t1)).mul(Gvc).mul(cexp(s.mul(-this.tf))).mul(this.Ri*t1/this.Lm)); }
      return [Gvc, Gvg, Zo];
    }
    pocket(s, at) { return this.hand(P.pocket, s, at); }
    refined(s, at) { if (!this.ccm) noRefined(); return this.hand(P.refined, s, at); }
  }

  // ---------------------------------------------------------------- forward converter with active clamp
  /* Peak current-mode control of the main transistor's current. Attributes: Von, Voff, De, tc and D as for a Forward; Dcl
     (part of the period in which the clamp conducts), Vcl, Imv and Imp (valley and peak of the magnetizing current), Ip,
     the slopes Sn, Sf, Sm and Sr (fall of the magnetizing current), mcDp (the common m_c D' of the two inductors), Qp, fr
     (clamp resonance), Kinf (share of a fast change of the commanded current that reaches the output inductor), Vsw, RLe,
     Rlk, Rx, Ry and Kdc = (R || Rx || Ry)/(n Ri). */
  class ActiveClamp {
    constructor(p) {
      take(this, p, "Vg Vo n L C Rc R Fs Ri Lm Ccl", { Se: 0, Llk: 0, Rpri: 0, Rw: 0, Rcl: 0, Rsec: 0, RL: 0, VF: 0, rF: 0, td: 0, tb: 0, tf: 0, tdz: 0, Dmax: 0.75, Cd: null, Rd: 0, Vsd: 2, rsd: 0,
        sr: false, tsr: null, side: "primary", ct: null, Lf: null, RLf: 0, Cf: null, Rcf: 0, shunt: null });
      const { Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Ccl, Se, Llk, Rpri, Rw, Rcl, Rsec, RL, td, tb, tf, tdz, Cd, Rd, Vsd, rsd, sr } = lagOf(this);
      one({ C, Rc }); need({ Vg, Vo, n, L, C, R, Fs, Ri, Lm, Ccl }); nonneg({ Rc, Llk, Rpri, Rsec, RL, td, tb, tdz, Rw, Rcl, VF: this.VF, rF: this.rF, Vsd, rsd, Rd });
      given({ Cd, tsr: this.tsr || null }); stage2(this); finite({ Se }); part({ Dmax: this.Dmax });
      if (!has(Cd) !== (Rd === 0)) err("the damping branch of the clamp needs both Cd and Rd");
      const Ts = this.Ts = 1/Fs; this.N = 1;
      side(this);
      const prim = this.side === "primary";
      this.Rs = prim ? Ri*n : Ri;
      this.VF = sr ? [0, 0] : pair(this.VF); this.rF = pair(this.rF);
      const tsr = this.tsr = has(this.tsr) ? this.tsr : tdz;
      if (sr && tsr > tdz) err("tsr must not exceed tdz: the rectifier would turn off late");
      if (Rw > Rpri) err("Rw is the winding's part of Rpri and cannot exceed it");
      behind(this);
      const [VF1, VF2] = this.VF, [rF1, rF2] = this.rF, Io = this.Io, Ron = this.Ron = n*n*Rpri + Rsec + rF1;
      this.Voff = Vo + VF2 + (rF2 + RL)*Io;
      this.Von = (n*Vg - VF1 - (Ron + RL)*Io - Vo)*L/(L + Llk);
      if (this.Von <= 0) err("no operating point: n Vg less the drops is below the output voltage");
      this.De = this.Voff/(this.Von + this.Voff); this.dIL = this.Voff*(1 - this.De)*Ts/L;
      let D = this.De, Ic = 0; this.Vdt = 0; this.rev = false;
      for (let it = 0; it < 8; it++) {             // the commutation needs D, and D it
        // valley of the magnetizing current: half its ripple, and the bias that returns the energy which the leakage
        // inductance sends into the clamp at every turn-off
        this.Imv = -Vg*D*Ts/(2*Lm) - Llk*(Io + this.dIL/2)**2*Fs/(2*Vg*D);
        Ic = Io - this.dIL/2 + this.Imv/n;         // what the winding has to take over
        if (!sr) { this.tc = Llk*Ic/(n*Vg - VF1 + VF2); D = this.De + this.tc/Ts; continue; }
        const Iv = Io - this.dIL/2, Ipk = Io + this.dIL/2, vdt = i => Vsd + (rsd - rF2)*i;
        this.rev = Ic < 0;                         // the current returns to the input as soon as that gate is off
        if (this.rev) { this.tc = 0; this.Vdt = (vdt(Ipk) - n*Vsd)*tsr/Ts + Llk*Ic/Ts; }
        else { this.tc = Llk*Ic/(n*Vg + Vsd); this.Vdt = (vdt(Iv)*tsr + vdt(Iv/2)*this.tc + vdt(Ipk)*tsr)/Ts; }
        this.De = (this.Voff + this.Vdt)/(this.Von + this.Voff); this.dIL = this.Von*this.De*Ts/L;
        D = this.De + (this.tc - (this.rev ? tsr : 0))/Ts;
      }
      this.RLe = this.De*(Ron + RL) + (1 - this.De)*(rF2 + RL);            // in series with L
      this.ccm = !!sr || Ic >= 0;                  // with diodes the hand values hold while the winding takes over a positive current
      this.D = D; this.Dcl = 1 - D - tdz/Ts;
      if (!(this.Dcl > 0)) err("no time is left for the clamp: the duty cycle would be " + D.toFixed(3));
      this.Vcl = (Vg - Rpri*n*Io)*D/this.Dcl; this.Imp = this.Imv + Vg*D*Ts/Lm; this.Ip = n*(Io + this.dIL/2) + this.Imp; this.Vsw = Vg + this.Vcl;
      this.Sn = this.Rs*this.Von/L; this.Sf = this.Rs*this.Voff/L; this.Sm = prim ? Ri*Vg/Lm : 0; this.Sr = prim ? Ri*this.Vcl/Lm : 0;
      droop(this, this.Ip, this.Sn + this.Sm, D*Ts, (1 - D)*Ts);
      this.mcDp = (this.Sn + this.Sm + Se - this.Sd)/(this.Sn + this.Sf + this.Sm + this.Sr);
      setQp(this, this.mcDp, Se !== 0);
      this.fr = this.Dcl/(2*PI*Math.sqrt(Lm*Ccl)); this.Kinf = prim ? this.Dcl*Lm/(this.Dcl*Lm + L/n**2) : 1; this.Ipk = Io + this.dIL/2;
      this.Rlk = Llk > 0 ? 2*this.Vcl**2/(Llk*Fs*this.Ipk**2) : Infinity;
      const gx_ = Ts*(this.mcDp - 0.5)/L, gy_ = prim ? Ts*(this.mcDp - this.Dcl/2)/(n*n*this.Dcl*Lm) : 0;
      this.Rx = gx_ !== 0 ? 1/gx_ : Infinity; this.Ry = gy_ !== 0 ? 1/gy_ : Infinity;
      this.Kdc = R/this.Rdc/((1/this.Rdc + gx_ + gy_)*this.Rs);
      this.ton = D*Ts; this.ttrip = D*Ts - td + tdz;                       // from the clock, where the ramp begins
      this.Vc = (prim ? Ri*this.Ip : this.Rs*this.Ipk) - this.Vd - (this.Sn + this.Sm)*(td + tf) + Se*this.ttrip;
      behindShunt(this);
    }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (1/(PI*(Qp || 1)) + 0.5)*(this.Sn + this.Sf + this.Sm + this.Sr) - this.Sn - this.Sm + this.Sd; }
    /* Hand model of Chapter 19. The sum of the reflected inductor current and the magnetizing current obeys the one-line
       law; the clamp branch (Lm in series with the clamp capacitor) takes its share of that sum. */
    Znet(s) { return znet(this, s); }
    pocket(s0, at) {
      if (this.twin) return this.twin.pocket(s0, at);
      if (!this.ccm) err("at this load the rectifiers do not change over as the hand model assumes (light load with diodes): use the exact model");
      oneWay(this); blank(this.D*this.Ts - this.td, this.tb); command(this, this.D*this.Ts - this.td + this.tdz); undamped(this);
      const s = s0.re === 0 && s0.im === 0 ? cx(0, 1e-9) : s0, { n, L, D, De, Lm, Vg, Rs } = this, T = this.Ts, m = this.mcDp, Dp = this.Dcl, th = (this.td + this.tf)/T, Zn = this.Znet(s), Z = Zn[0], fol = P.settling(this, s), He = he(s.mul(T)), A = (fol ? He.mul(fol[0]) : He).add(s.mul(T*m));
      const iR = (fol ? fol[1] : cx(0)).add(m - 0.5 + th).mul(T/L), gx = (T/L)*(De*(m - 1 + De/2) + th), glk = this.Llk*this.Fs*this.Ipk/this.Vcl, bz = glk*this.Ipk/(2*n*Vg*Dp);
      const Zcl = s.mul(this.Ccl).add(this.Cd ? s.mul(this.Cd).div(s.mul(this.Cd*this.Rd).add(1)) : 0).add(1/this.Rlk).inv();
      const LZ = s.mul(L).add(this.RLe).add(Z), beta = LZ.mul(bz).add(glk);                 // current into the clamp per ampere of iL
      const Zm = s.mul(Lm).add(D*this.Rpri + Dp*this.Rcl).add(Zcl.mul(Dp*Dp)), Y = Zm.mul(n*n*Dp).inv();       // the clamp branch
      const kcl = (T*Dp/Lm)*(m - Dp/2), rho = Zcl.mul(kcl*Dp), vk = this.sr ? this.Vsd : this.VF[1] - this.VF[0], kcom = this.rev ? 0 : this.Llk/(n*Vg + vk);
      const eps = iR.sub(gx).mul(this.rF[1] + this.RL + (this.sr ? this.Vsd*kcom/T : 0)).add(gx*(this.Ron + this.RL) + (this.Se - this.Sd)*kcom/Rs), lag = cexp(s.mul(-this.td)), Ae = A.add(eps);
      if (this.side === "secondary") { const q = Ae.add(Z.mul(iR)); return beyond(this, Zn, at, [lag.mul(Z).div(q.mul(Rs)), Z.mul(n*gx).div(q), Z.mul(Ae).div(q)]); }     // the comparator sees iL alone
      const Vb = LZ.sub(Zcl.mul(beta).mul(n*Dp*Dp)), YA = Y.mul(A.add(rho)), q = Ae.add(Z.mul(iR)).add(Zcl.mul(beta).mul(kcl/n)).add(YA.mul(Vb));
      const gg = Zcl.mul(kcl*bz*De).add(n*gx + (T/(n*Lm))*(D*(m - 1 + D/2) + th)).add(YA.mul(n).mul(Zcl.mul(-n*Dp*Dp*bz*De).add(De - D*Dp)));     // from the input voltage
      const Vz = Zcl.mul(-n*Dp*Dp*bz).add(1), num = Ae.add(Zcl.mul(beta.sub(Z.mul(bz))).mul(kcl/n)).add(YA.mul(Vb.sub(Z.mul(Vz)))), den = Zcl.mul(kcl*bz/n).add(iR).add(YA.mul(Vz));
      return beyond(this, Zn, at, [lag.mul(Z).div(q.mul(Rs)), Z.mul(gg).div(q), Z.mul(num).div(num.add(Z.mul(den)))]);
    }
    circuit(src, cpl) {
      const net = new Net(), { td, tdz, tsr, Vsd, rsd } = this, guess = { iL: this.Io, vcl: this.Vcl, im: this.Imv };
      source(net, src, guess, this.Vg, this.Vo*this.Io);
      net.W("in", "pw", 1, "Wp"); net.R("pw", "sw", Math.max(this.Rw, 1e-9)); net.Q("sw", "0", "Q1", this.Rpri - this.Rw, Vsd, rsd); net.Q("cl", "sw", "Q2", Math.max(this.Rcl, RMIN), Vsd, rsd);
      net.C("cl", "in", this.Ccl, "vcl"); if (this.Cd) { net.C("cl", "in", this.Cd, "vcd", this.Rd); guess.vcd = this.Vcl; }
      net.L("core", "0", this.Lm, "im"); rect(net, this);
      outFilter(net, "x", this, cpl, guess, this.RL);
      const prog = [[["clk", 0, { Q2: 0 }], ["clk", tdz, { Q1: 1 }], ["trip", td, { Q1: 0 }], ["trip", td + tdz, { Q2: 1 }]]], g0 = { Q1: 0, Q2: 1 };
      // QW is on while Q1 is off, less the dead time tsr at either end; QF is on from QW's turn-off to the trip
      if (this.sr) { g0.QF = 0; g0.QW = 1; prog[0].push(["clk", tdz - tsr, { QW: 0, QF: 1 }], ["trip", td, { QF: 0 }], ["trip", td + tsr, { QW: 1 }]); }
      let sense = this.side === "primary" ? [["Q1", 1]] : [["iL", 1]];
      if (this.ct) sense = this.ct.place(net, sense, this.Ri, guess);
      const top = this.side === "primary" ? this.Ri*this.Ip : this.Rs*this.Ipk;
      return new Circuit(net, prog, g0, this.Ts, this.Ri, sense, this.Vg, this.Vload, Object.assign(between(this), { Se: this.Se, tb: this.tb, tarm: tdz, Dmax: this.Dmax, guess, Vc0: top - this.Vd + this.Se*this.D*this.Ts,
        ptol: this.sr || this.ct ? 1e-8 : 1e-11, valley: this.Io - this.dIL/2 }, firstOf(this)));
    }
    exact(comp, o) { const c = start(solved(this, o)); c.D = (c.ttrip[0] + this.td - this.tdz)/this.Ts; return comp ? c.close(comp, o && o.sense) : c; }
  }

  // ---------------------------------------------------------------- push-pull converter
  /* Peak current-mode control of the sum of the two transistor currents. Fs is the clock frequency: comparator and ramp
     restart Fs times per second, each transistor switches at Fs/2, and the output filter sees Fs. n = Ns/Np of one half of
     the primary and one half of the secondary; with doubler the secondary is one winding with two inductors L. Rpri: in
     series with a half primary while its transistor is on (Rw of it is the winding's); Llk and Rsec: in series with each
     half of the secondary (or with the one winding). dtd: the turn-off of QB comes this much later than that of QA. */
  const PP = { Se: 0, Llk: 0, Rpri: 0, Rw: 0, Rsec: 0, RL: 0, VF: 0, rF: 0, td: 0, tb: 0, tf: 0, Dmax: 0.9, Vsd: 2, rsd: 0, doubler: false, dtd: 0, L2: null, RL2: null, sr: false, tsr: null, tsoff: null, side: "primary", ct: null, Lf: null, RLf: 0, Cf: null, Rcf: 0, shunt: null };
  class PushPull {
    constructor(p) {
      take(this, p, "Vg Vo n L C Rc R Fs Ri Lm", Object.assign({}, PP, this.more()));
      const { Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Se, Llk, Rpri, Rw, Rsec, RL, VF, rF, td, tb, tf, Vsd, rsd, Lr, tdz, doubler, sr, tsoff } = lagOf(this);
      one({ C, Rc }); need({ Vg, Vo, n, L, C, R, Fs, Ri, Lm }); nonneg({ Rc, Llk, Rpri, Rsec, RL, td, tb, Rw, VF, rF, Vsd, rsd, Lr, tdz, RL2: this.RL2 || 0 }); given({ L2: this.L2, Cb: this.Cb, tsr: this.tsr || null });
      stage2(this); finite({ Se, dtd: this.dtd, tsoff }); part({ Dmax: this.Dmax });
      this.Ts = 1/Fs; side(this); behind(this);
      if (doubler && this.side !== "primary") err("a current doubler has two inductor currents, and the comparator would have to see them in turn: that is not worked out here");
      this.Rs = this.side === "primary" ? Ri*n : Ri;                       // volts per ampere of iL
      if (!has(this.tsr)) this.tsr = this.shifted ? tdz : 0;
      if (sr && this.shifted && this.tsr > tdz) err("tsr must not exceed tdz: the rectifier would turn off late");
      if (has(tsoff) && !(sr && this.shifted)) err("tsoff is for a phase-shifted bridge with transistors as rectifiers");
      if (Rw > Rpri) err("Rw is the winding's part of Rpri and cannot exceed it");
      this.ton0 = this.shifted ? tdz : sr ? this.tsr : 0;                  // the primary's gate goes on this long after the clock
      this.toff = has(tsoff) ? tsoff : this.ton0 - this.tsr;               // and the gate of the rectifier that has to block goes off this long after it
      this.byHand();
      behindShunt(this);
    }
    more() { return { bridge: false, Lr: 0, shifted: false, tdz: 0, Cb: null }; }
    byHand() {
      const { n, L, Lm, Lr, Vg, Vo, Llk, Rpri, Rsec, RL, sr, Vsd, tsr, rF, rsd, doubler, shifted } = this, T = this.Ts, VF = sr ? 0 : this.VF, Io = this.Io, Ls = Llk + n*n*Lr, Vp = n*Vg*Lm/(Lm + Lr);       // Lr and Lm divide the input voltage
      this.both = true;                            // both rectifiers freewheel
      // transistors as rectifiers (Chapter 21): with its gate off one conducts in reverse, which puts kd (Vsd + ...) into
      // the inductor's path; Vdt is the mean of that
      const kd = doubler ? 1 : 0.5, vdt = i => sr ? kd*(Vsd + (rsd - rF)*kd*i) : 0;
      this.Vdt = 0; this.rev = false; this.tc = 0; let De, Iavg;
      for (let rnd = 0; rnd < (sr ? 6 : 1); rnd++) {
        const Vdt = this.Vdt;
        if (doubler) {
          this.N = 2; this.Lc = Llk + n*n*Lr; this.Ron = n*n*Rpri + Rsec + 2*rF + RL;       // for both currents rising alike
          this.Von = (Vp - VF - rF*Io - (n*n*Rpri + Rsec + RL)*Io/2 - Vo)*L/(L + Ls);
          De = 1;
          for (let it = 0; it < 12; it++) { this.Voff = Vo + VF + RL*Io/2 + rF*Io/(2 - De); De = 2*(this.Voff + Vdt)/(this.Von + this.Voff); if (this.Von <= 0 || De >= 2) err("no operating point: n Vg less the drops is below twice the output voltage"); }      // the diodes' drop depends on De
          this.Roff = RL + 2*rF/(2 - De); this.dIL = this.Von*De*T/L; Iavg = Io/2; this.TL = 2*T; this.Dph = De/2;
        } else {
          this.N = 1; this.Lc = Llk/2 + n*n*Lr; this.Ron = n*n*Rpri + Rsec + rF + RL;
          this.Von = (Vp - VF - this.Ron*Io - Vo)*L/(L + Ls);
          if (shifted && !sr) this.both = (Rpri + (rF + Rsec)/(2*n*n))*n*Io > (Lr + Llk/(2*n*n))*n*(Vo + VF)/L;      // does the shorted primary keep its current?
          if (this.both) { this.Roff = (rF + Rsec)/2 + RL; this.Voff = (Vo + VF + this.Roff*Io)*L/(L + Llk/2); }
          else { this.Roff = rF + Rsec + n*n*Rpri + RL; this.Voff = (Vo + VF + this.Roff*Io)*L/(L + Ls); }           // one half and the primary carry it
          De = (this.Voff + Vdt)/(this.Von + this.Voff); this.dIL = (this.Voff*(1 - De) + Vdt)*T/L; Iavg = Io; this.TL = T; this.Dph = De;
        }
        if (!(this.Von > 0)) err("no operating point: n Vg less the drops is below the output voltage");
        this.De = De; this.Iv = Iavg - this.dIL/2; this.Ipk = Iavg + this.dIL/2;
        // commutation: the rectifiers change over through Lc; the core sees the share phi of the input voltage meanwhile
        this.phi = this.Lc > 0 ? (this.Lc - n*n*Lr)/this.Lc : 1; this.kc = shifted ? 2 : 1;
        for (let it = 0; it < 8; it++) {
          this.dIm = (Vg - Rpri*n*Iavg)*(De*T + this.phi*this.tc)/(Lm + Lr); this.Imv = -this.dIm/2;
          if (sr) this.commute(Vp, vdt);
          else if (!shifted) this.tc = this.Lc*(this.Iv + this.Imv/n)/(n*Vg);              // from the magnetizing current to the valley
          else {                                   // the primary current reverses
            this.tc = this.Lc*(doubler ? Io - this.dIL*(1 - De)/(2 - De)/2 : 2*this.Iv)/(n*Vg);
            if (this.tc/2 < this.tdz) { this.tc = this.tdz + this.tc/2; this.kc = 1; }     // it is at zero before the gate is on
          }
        }
      }
      this.D = De + this.tc/T;
      if (this.rev && !shifted) this.D -= tsr/T;   // the on-state begins tsr before the gate
      this.Ip = n*this.Ipk + this.dIm/2;
      const prim = this.side === "primary", { Se, td, tf, TL, Dph, Rs, Ri } = this;
      this.Sn = Rs*this.Von/L; this.Sf = Rs*this.Voff/L; this.Sm = prim ? Ri*Vg/(Lm + Lr) : 0;
      // the energy of the leakage inductance goes back to the input through the transistors that are off; in a phase-shifted bridge Lr does the same at the start of every half-cycle
      droop(this, this.Ip, this.Sn + this.Sm, this.D*T, (1 - this.D)*T, 0.5*this.Lc*Math.pow(this.shifted ? this.Iv : this.Ipk, 2)/Vg);
      this.mS = (this.Sn + this.Sm + Se - this.Sd)/(this.Sn + this.Sf); this.mm = this.Sm/(this.Sn + this.Sf); this.mc = this.mS - this.mm; this.mcDp = this.mc;
      setQp(this, this.mc, Se !== 0, "m_S - m_m");
      this.ccm = !!sr || (this.Iv > 0 && this.tc >= 0);                    // with diodes the hand values hold while the rectifiers change over as assumed
      const th = (td + tf)/TL, vk = sr ? kd*Vsd : 0, kcom = (Se - this.Sd + this.phi*this.Sm/2)*this.kc*this.Lc/(Rs*(n*Vg + vk)), Rdt = vk*this.kc*this.Lc/((n*Vg + vk)*TL);       // what Vdt adds per ampere
      this.inv_Rx = (TL/L)*(this.mS - this.mm/2 - 0.5 + th);               // of one inductor
      this.gx = (TL/L)*(Dph*(this.mS - this.mm/2 - 1 + Dph/2) + th);
      this.eps = (this.Roff + Rdt)*(this.inv_Rx - this.gx) + this.gx*this.Ron + kcom - (prim ? Rpri*De*T/(2*Lm) : 0);
      this.gxc = kcom*this.Iv/Vg;                  // the commutation time falls as vg rises
      this.Rx = 1/(this.N*this.inv_Rx); this.Kdc = this.N/(Rs*((1 + this.eps)/this.Rdc + this.N*this.inv_Rx))*(this.R/this.Rdc);
      this.ttrip = this.D*T - td + (shifted ? 0 : this.ton0);              // from the clock
      this.ton = this.D*T;
      this.Vc = (prim ? Ri*this.Ip : Rs*this.Ipk) - this.Vd - (this.Sn + this.Sm)*(td + tf) + Se*this.ttrip;
      this.Vsw = this.bridge ? Vg : 2*Vg; this.Vrr = n*Vg*(doubler ? 1 : 2);                 // a transistor that is off sees this, and a rectifier that is off
    }
    /* Commutation and reverse conduction with transistors as rectifiers. The transistor that has to block turns off at toff
       after the clock. If its current is negative then (rev), the winding takes it over at once and the on-state begins
       there. Else it conducts in reverse until the commutation is over, and again for tsr after the turn-off (not in a
       phase-shifted bridge, whose shorted primary holds the current in the other transistor). */
    commute(Vp, vdt) {
      const { n, TL, Vsd, tsr, Lc, Iv, Ipk } = this, T = this.Ts, kd = this.doubler ? 1 : 0.5, vk = kd*Vsd;
      if (!this.shifted) {
        const kq = this.bridge ? 2 : 1, Ic = Iv + this.Imv/n;              // what the winding still has to take over
        this.rev = Ic < 0;
        if (this.rev) { this.tc = 0; this.kc = 0; this.Vdt = (vdt(Ipk) - n*kq*Vsd)*tsr/TL + Lc*Ic/TL; }
        else { this.tc = Lc*Ic/(Vp + vk); this.kc = 1; this.Vdt = (vdt(Iv)*tsr + vdt(Iv/2)*this.tc + vdt(Ipk)*tsr)/TL; }
        return;
      }
      // phase-shifted: the shorted primary keeps its current, less what resistance takes
      const Lp = this.Lr + kd*this.Llk/(n*n), Rs = this.doubler ? this.Rsec + 2*this.rF : (this.Rsec + this.rF)/2, dec = Math.exp(-(1 - this.De - this.tc/T)*T*(this.Rpri + Rs/(n*n))/Lp), Im = -this.Imv/n, I0 = Ipk*dec - Im*(1 - dec);
      // what turns the current around: Vp, n Vsd more while QA conducts in reverse (up to tz), and the rectifier's own drop vk
      // once its gate is off. In the design's timing vk is counted from the clock; a later turn-off moves it by as much
      const t0 = this.toff, tz = this.tdz, tv = Math.max(t0 - (this.ton0 - tsr), 0), ib = kd*(I0 + Iv - ((Vp + n*Vsd)*Math.min(t0, tz) + Vp*Math.max(t0 - tz, 0))/Lc);
      this.rev = ib < 0;                           // the rectifier's current at t0 is negative
      if (this.rev) { this.tc = t0; this.kc = 0; this.Vdt = -n*Vsd*Math.max(tz - t0, 0)/TL + Lc*(ib/kd)/TL; return; }
      const go = (dI, t) => {                      // the instant at which the winding current has changed by dI, counted on from t
        let need = Lc*dI; t = t || 0;
        for (const end of [Math.min(tz, tv), Math.max(tz, tv), Infinity]) if (end > t) { const v = Vp + (t >= tv ? vk : 0) + (t < tz ? n*Vsd : 0); if (need <= v*(end - t)) return t + need/v; need -= v*(end - t); t = end; }
        return NaN;
      };
      if (Iv > Im && go(I0 + Im) < tz) { this.tc = go(Iv - Im, tz); this.kc = 1; } else { this.tc = go(I0 + Iv); this.kc = 1 + dec; }       // the primary current waits at zero for QA
      this.Vdt = (vdt(Iv/2)*Math.max(this.tc - t0, 0) - n*Vsd*Math.max(tz - this.tc, 0))/TL;
    }
    /* The magnetizing ramp is not counted: it adds to the ramp in one clock period what it takes away in the next. */
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (1/(PI*(Qp || 1)) + 0.5)*(this.Sn + this.Sf) - this.Sn + this.Sd; }
    /* Mean magnetizing current that the control sets up if QB turns off dtd later than QA. */
    bias(dtd) { if (this.side !== "primary") err("with the current sensed on the secondary side the control sets no bias: nothing centers the flux"); return -(this.Sn + this.Sm + this.Se - this.Sd)*(has(dtd) ? dtd : this.dtd)/(2*this.Ri); }
    /* Hand model of Chapter 20, the one-line law with the flux term:
       iL [He + s T (mS - mm/(1 + e^(sTs)))] = e^(-s td) vc/(n Ri) - vo/Rx + gx vg, He and T those of one inductor. */
    Znet(s) { return znet(this, s); }
    pocket(s, at) {
      if (this.twin) return this.twin.pocket(s, at);
      if (!this.ccm) err("at this load the rectifiers do not change over as the hand model assumes (light load with diodes): use the exact model");
      oneWay(this); blank(this.ttrip - this.ton0, this.tb); command(this, this.ttrip); undamped(this);
      if (this.Cb) warn("the hand model leaves out the series capacitor Cb, and with it a slow state that peak current-mode control can make unstable (Section 20.7). Look at the multipliers of the exact model");
      if (this.side !== "primary") warn("the current is sensed on the secondary side: the hand model is that of the output voltage, and nothing centers the flux of the transformer (Chapter 28). Look at the multipliers of the exact model");
      const { n, TL, N } = this, T = this.Ts, Zn = this.Znet(s), Z = Zn[0], fol = P.settling(this, s), He = he(s.mul(TL)), Ae = (fol ? He.mul(fol[0]) : He).add(s.mul(TL).mul(cexp(s.mul(T)).add(1).inv().mul(-this.mm).add(this.mS))).add(this.eps);
      let gg = cx(n*this.gx + this.gxc);
      if (this.side === "primary") gg = gg.sub(cexp(s.mul(-T)).add(1).inv().mul(this.De*T).sub(this.td).div(n*this.Lm));       // the magnetizing current at the trip: its swing follows the whole on-time
      const q = Ae.add(Z.mul(N*this.inv_Rx));
      return beyond(this, Zn, at, [cexp(s.mul(-this.td)).mul(Z).mul(N/this.Rs).div(q), Z.mul(N).mul(gg).div(q), Z.mul(Ae).div(q)]);
    }
    winding() { return this.Rw > 0 ? Math.max(this.Rw, 1e-4) : this.shifted ? 0 : 0.25*this.Rpri; }           // the diodes of a netlist without any resistance there do not settle
    primary(net) {                                 // two halves of one turn each from the input, QA and QB from their ends to ground
      net.W("in", "pa", 1, "WpA"); net.W("pb", "in", 1, "WpB");
      const Rw = this.winding(), { td, ton0 } = this;
      for (const h of ["a", "b"]) { net.R("p" + h, h, Math.max(Rw, 1e-9)); net.Q(h, "0", "Q" + h.toUpperCase(), this.Rpri - Rw, this.Vsd, this.rsd); }
      return { prog: [[["clk", ton0, { QA: 1 }], ["trip", td, { QA: 0 }]], [["clk", ton0, { QB: 1 }], ["trip", td + this.dtd, { QB: 0 }]]], g0: { QA: 0, QB: 0 }, sense: [["QA", 1], ["QB", 1]], guess: {} };
    }
    startValues() {                                // valley and magnetizing current from which the search for the cycle starts; diodes at light load: the hand model's valley is negative there, so take currents that they can carry
      if (this.sr) return [this.Iv, this.Imv];
      const Iv = Math.max(this.Iv, 0); return [Iv, Math.min(Math.max(this.Imv, -this.n*Iv), this.n*Iv)];
    }
    circuit(src, cpl) {
      const net = new Net(), { n, Llk, Rsec, sr, Vsd, rsd } = this, dI = this.dIL, flt = {}, [Iv, Im] = this.startValues();
      source(net, src, flt, this.Vg, this.Vo**2/this.Rdc);
      const q = this.primary(net), prog = q.prog, g0 = q.g0, guess = Object.assign(q.guess, flt, { im: Im }); let sense = q.sense;
      net.L("core", "0", this.Lm, "im");
      if (this.doubler) {                          // one winding; from each end a rectifier to ground and an inductor to the output
        net.W("sx", "x2", n, "Ws");
        if (Llk > 0) { net.L("sx", "x1", Llk, "i1", Rsec); guess.i1 = this.shifted ? -(Iv + dI/(2 - this.De)) : 0; } else net.R("sx", "x1", Math.max(Rsec, 1e-9));
        for (const k of ["1", "2"]) if (sr) net.Q("x" + k, "0", "QS" + k, this.rF, Vsd, rsd); else net.D("0", "x" + k, "D" + k, this.VF, this.rF);
        outFilter(net, "x1", this, cpl, guess, this.RL, "iL1"); net.L("x2", feeds(this), has(this.L2) ? this.L2 : this.L, "iL2", has(this.RL2) ? this.RL2 : this.RL);
        guess.iL1 = Iv; guess.iL2 = Iv + dI/(2 - this.De);
      } else {                                     // two halves, center tap grounded
        net.W("sa", "0", n, "WsA"); net.W("0", "sb", n, "WsB");
        for (const [h, sg] of [["A", -1], ["B", 1]]) {
          const a = "s" + h.toLowerCase(), m = "m" + h.toLowerCase();
          if (Llk > 0) { net.L(a, m, Llk, "i" + h, Rsec); guess["i" + h] = this.both ? (Iv + sg*Im/n)/2 : h === "A" ? 0 : Iv; } else net.R(a, m, Math.max(Rsec, 1e-9));      // at the clock B carries the freewheeling current, or the two share it
          if (sr) net.Q("x", m, "QS" + h, this.rF, Vsd, rsd); else net.D(m, "x", "D" + h, this.VF, this.rF);
        }
        outFilter(net, "x", this, cpl, guess, this.RL); guess.iL = Iv;
      }
      if (sr) (this.doubler ? ["QS1", "QS2"] : ["QSB", "QSA"]).forEach((k, ph) => {        // a rectifier transistor is on except while it has to block
        prog[ph].push(["clk", this.toff, { [k]: 0 }], ["trip", this.td + (ph ? this.dtd : 0) + this.tsr, { [k]: 1 }]); g0[k] = 1;
      });
      if (this.side !== "primary") sense = [["iL", 1]];
      if (this.ct) sense = this.ct.place(net, sense, this.Ri, guess);
      // the ties that hold a floating leg of a bridge make the equations stiff: rounding is larger
      return new Circuit(net, prog, g0, this.Ts, this.Ri, sense, this.Vg, this.Vload, Object.assign(between(this), { Se: this.Se, tb: this.tb, tarm: this.ton0, Dmax: this.Dmax, guess, Vc0: this.Vc,
        tol: this.bridge ? 1e-8 : 1e-10, ptol: sr || this.ct ? 1e-8 : this.bridge ? 1e-9 : 1e-11 }, firstOf(this)));
    }
    exact(comp, o) { const c = start(solved(this, o)); c.D = (c.ttrip[0] + this.td - (this.shifted ? 0 : this.ton0))/this.Ts; return comp ? c.close(comp, o && o.sense) : c; }
  }

  // ---------------------------------------------------------------- full bridge
  /* QA (high) and QB (low) form one leg, QC and QD the other, the primary of one turn lies between them, the current is
     sensed in the common return of QB and QD. Rpri: in series with the primary while a diagonal is on. Lr: inductance in
     series with the primary. shifted false: the diagonal QA, QD is on from the clock to the trip, then all four are off; QC,
     QB in the next clock period. true (phase-shifted): the leg QA, QB changes over at the clock, the leg QC, QD at the trip,
     each after the dead time tdz; from trip to clock the primary is shorted. Cb: a capacitor in series with the primary. */
  class FullBridge extends PushPull {
    more() { return { bridge: true, Lr: 0, shifted: false, tdz: 0, Cb: null }; }
    primary(net) {
      const Rw = this.winding(), ron = 0.5*(this.Rpri - Rw), { Vsd, rsd, td } = this, [Iv, Im] = this.startValues(), tz = this.tdz, d = this.dtd, guess = {};
      net.Q("in", "p1", "QA", ron, Vsd, rsd); net.Q("p1", "0", "QB", ron, Vsd, rsd); net.Q("in", "p2", "QC", ron, Vsd, rsd); net.Q("p2", "0", "QD", ron, Vsd, rsd);
      for (const k of ["p1", "p2"]) { net.R(k, "in", 2e4); net.R(k, "0", 2e4); }          // with both transistors of a leg off it would float: weak ties hold it at Vg/2, as the capacitances of the transistors do
      if (this.Lr > 0) { net.L("p1", "pl", this.Lr, "ip", Math.max(Rw, 1e-9)); guess.ip = this.shifted ? Im - this.n*Iv : 0; } else net.R("p1", "pl", Math.max(Rw, 1e-9));
      if (this.Cb) { net.C("pl", "pw", this.Cb, "vcb"); guess.vcb = 0; }
      net.W(this.Cb ? "pw" : "pl", "p2", 1, "Wp");
      const sense = [["QB", 1], ["QD", 1]];
      if (this.shifted) return { prog: [[["clk", 0, { QB: 0 }], ["clk", tz, { QA: 1 }], ["trip", td, { QD: 0 }], ["trip", td + tz, { QC: 1 }]],
        [["clk", 0, { QA: 0 }], ["clk", tz, { QB: 1 }], ["trip", td + d, { QC: 0 }], ["trip", td + d + tz, { QD: 1 }]]], g0: { QA: 0, QB: 1, QC: 0, QD: 1 }, sense, guess };
      const t0 = this.ton0;
      return { prog: [[["clk", t0, { QA: 1, QD: 1 }], ["trip", td, { QA: 0, QD: 0 }]], [["clk", t0, { QC: 1, QB: 1 }], ["trip", td + d, { QC: 0, QB: 0 }]]], g0: { QA: 0, QB: 0, QC: 0, QD: 0 }, sense, guess };
    }
  }

  Object.assign(P, { source, load, rect, second, side, droop, oneWay, solved, start, lagOf, Forward, ActiveClamp, PushPull, FullBridge });
});

