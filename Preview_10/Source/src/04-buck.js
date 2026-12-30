
/* buck.js - arguments and their checks, the buck converter with its hand models (Chapters 5 to 12, 16, 17
   and 26) and its exact model in closed form (Chapters 13 and 14, Appendix A). A port of pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { Cx, cx, Mat, zeros, eye, put, mul, mv, dot, lin, scaled, cat, unit, maxabs, solve, lsq, expm, eigvals, fromRows, CMat, CLU, ccol, rowC, cexp, cexpm1, he, ex, ey, brent, logspace, linspace,
    Net, Circuit, css, warn } = P;
  const err = text => { throw new Error(text); };
  const PI = Math.PI;

  // ---------------------------------------------------------------- arguments
  const arr = v => Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v, Number) : [Number(v)];
  const said = v => v === null || v === undefined || v === "" ? "nothing" : Array.isArray(v) ? v.map(said).join(", ") : typeof v === "number" ? String(+v.toPrecision(6)) : String(v);
  const has = v => v !== null && v !== undefined;
  const each = (kw, bad, text) => { for (const k in kw) if (!has(kw[k]) || arr(kw[k]).some(v => !isFinite(v) || bad(v))) err(k + " " + text + " (got " + said(kw[k]) + ")"); };
  const need = kw => each(kw, v => v <= 0, "must be positive");
  const nonneg = kw => each(kw, v => v < 0, "must not be negative");
  const given = kw => { for (const k in kw) if (has(kw[k])) need({ [k]: kw[k] }); };
  const finite = kw => { for (const k in kw) if (has(kw[k])) each({ [k]: kw[k] }, () => false, "must be a finite number"); };
  const part = kw => { for (const k in kw) if (!(kw[k] > 0 && kw[k] <= 1)) err(k + " is a part of the period, above 0 and up to 1 (got " + said(kw[k]) + ")"); };
  const one = kw => { for (const k in kw) if (has(kw[k]) && typeof kw[k] === "object") err(k + " must be a single number for this converter: lists of capacitors are taken by the buck and the forward converter only"); };
  /* Copies the arguments p into self: names that have to be there, and others with their default. */
  function take(self, p, names, rest) {
    names = names.split(" ");
    for (const k in p) if (!names.includes(k) && !(k in rest)) err("there is no value called " + k + " here");
    for (const k of names) { if (!has(p[k])) err(k + " is missing"); self[k] = p[k]; }
    for (const k in rest) self[k] = p[k] === undefined ? rest[k] : p[k];
    Object.defineProperty(self, "given", { value: { names, rest, p }, configurable: true });       // for the sessions that the report writes
  }
  function stage2(c) {
    if (has(c.Lf) !== has(c.Cf)) err("a second filter stage needs both Lf and Cf");
    if (!has(c.Lf) && (c.RLf || arr(c.Rcf).some(Boolean))) err("RLf and Rcf belong to a second filter stage: give Lf and Cf");
    given({ Lf: c.Lf }); nonneg({ RLf: c.RLf });
  }
  /* What the power stage of the converter c feeds: its output capacitor and the load, or a second filter stage between the two
     (Chapters 16 and 24). Vo is the dc voltage of the first capacitor, Vload that of the load, Io the current that the stage
     delivers; Rdc loads it at dc, and Cdc is all the capacitance behind it. */
  function behind(c) {
    const two = has(c.Lf);
    c.bank1 = bank(c.C, c.Rc, c.Lesl); c.bank2 = two ? bank(c.Cf, c.Rcf) : null; c.esl = c.bank1.some(q => q[2] > 0); c.Rdc = c.R + (two ? c.RLf : 0); c.Cdc = c.bank1.concat(c.bank2 || []).reduce((a, q) => a + q[0], 0);
    c.Vload = two ? c.Vo*c.R/c.Rdc : c.Vo; c.Io = c.Vo/c.Rdc;
  }
  const feeds = c => has(c.Lf) ? "v1" : "out";                             // the node that the power stage feeds
  const firstOf = c => ({ first: has(c.Lf) ? "v1" : null, Vfirst: c.Vo });                          // and what a Circuit has to know of it
  /* The responses [Gvc, Gvg, Zo] of a power stage that feeds the impedance Z[0], carried on to the load. A second stage changes
     nothing else: the stage sees the voltage of the first capacitor, and the load gets the part Z[1]/Z[0] of it. */
  function beyond(c, Z, at, G) {
    if (!has(c.Lf)) return G;
    const h = Z[1].div(Z[0]);
    return at === "first" ? [G[0], G[1], h.mul(G[2])] : [h.mul(G[0]), h.mul(G[1]), Z[2].sub(h.mul(h).mul(Z[0].sub(G[2])))];
  }
  /* The comparator has to trip after the blanking time, or it does not decide the on-time. */
  function blank(ttrip, tb) { if (ttrip <= tb) err("the comparator would trip inside the blanking time: the on-time is pinned, the loop open"); }
  /* A hand model answers only for a command that the controller can give: the comparator has to trip before Dmax Ts. */
  function command(c, ttrip) {
    if (ttrip > c.Dmax*c.Ts*(1 + 1e-12)) err("the comparator would have to trip at " + (ttrip/c.Ts).toFixed(3) + " of the period, later than the duty limit Dmax = " + c.Dmax.toFixed(3));
  }
  /* c.Qp = 1/[pi (m - 1/2)] of the pole pair at half the switching frequency. If it is not positive the ramp does
     not damp that pair. The converter says so at once if a ramp was given and is too small, with a shunt when that has
     been reckoned in; without a ramp its hand model says so when it is used. */
  function setQp(c, m, given, name) { c.Qp = m !== 0.5 ? 1/(PI*(m - 0.5)) : Infinity; c._damp = [name || "m_c D'", m]; if (given && !c.shunt) undamped(c); }
  function undamped(c) { const [name, m] = c._damp; if (m <= 0.5) warn(name + " = " + m.toFixed(3) + " is not above 1/2, so Q_p is not positive: the ramp does not damp the current loop, and the rule for the gain margin does not apply"); }

  // ---------------------------------------------------------------- capacitors and loads
  /* The capacitors of a node as [C, ESR, ESL]. An inductance in series with a capacitor (Lesl) has a resistor across it, so that it stops
     counting above FESL: a capacitor is no inductor up there, and a node of nothing but inductors would have no voltage of its own.
     This is the capacitor of SIMPLIS at its level 3, with the shunt resistance 2 pi FESL Lesl. */
  const FESL = 100e6, shuntOf = l => 2*PI*FESL*l;
  function bank(C, Rc, Lesl) {
    C = arr(C); Rc = arr(Rc); Lesl = has(Lesl) ? arr(Lesl) : [0];
    if (Rc.length !== 1 && Rc.length !== C.length) err("give one ESR for all capacitors or one for each: " + C.length + " capacitors, " + Rc.length + " ESR values");
    if (Lesl.length !== 1 && Lesl.length !== C.length) err("give one series inductance for all capacitors or one for each: " + C.length + " capacitors, " + Lesl.length + " values of Lesl");
    need({ C }); nonneg({ Rc, Lesl });
    return C.map((c, k) => [c, Rc.length === C.length ? Rc[k] : Rc[0], Lesl.length === C.length ? Lesl[k] : Lesl[0]]);
  }
  const Ybank = (bk, s) => bk.reduce((y, [c, r, l]) => y.add(l > 0 ? s.mul(c).inv().add(r).add(s.mul(l).mul(shuntOf(l)).div(s.mul(l).add(shuntOf(l)))).inv() : s.mul(c).div(s.mul(c*r).add(1))), cx(0));
  const Zload = (R, C, Rc, s, Lesl) => Ybank(bank(C, Rc, Lesl), s).add(1/R).inv();
  /* The capacitors of a bank between the node a and ground in a netlist. The state of capacitor k is called name(k), the current of its
     inductance "i" + name(k); the capacitors come first and the inductances after them, as in the node equations (nodeL). */
  function branches(net, a, bk, name, guess, V) {
    const mid = k => a + "_" + name(k);
    bk.forEach(([C, r, l], k) => { net.C(l > 0 ? mid(k) : a, "0", C, name(k), r); if (guess) guess[name(k)] = V; });
    bk.forEach(([, , l], k) => { if (l > 0) { net.L(a, mid(k), l, "i" + name(k)); net.R(a, mid(k), shuntOf(l), "Rs" + name(k)); if (guess) guess["i" + name(k)] = 0; } });
  }
  const pair = v => { v = arr(v); return [v[0], v[v.length - 1]]; };

  /* What the power stage of c feeds, as a two-port: v1 = Z11 i + Z21 io, vo = Z21 i + Z22 io. */
  function znet(c, s) {
    const Y1 = Ybank(c.bank1, s);
    if (!has(c.Lf)) { const Z = Y1.add(1/c.R).inv(); return [Z, Z, Z]; }
    const Zb = Ybank(c.bank2, s).add(1/c.R).inv(), Zs = s.mul(c.Lf).add(c.RLf), den = Y1.mul(Zs.add(Zb)).add(1);
    return [Zs.add(Zb).div(den), Zb.div(den), Zb.mul(Y1.mul(Zs).add(1)).div(den)];
  }

  // ---------------------------------------------------------------- the buck converter
  /* Power stage, current sense and ramp. Give the ramp as Se (V/s) or as mc = 1 + Se/Sn.
     td: turn-off delay of comparator and driver. tb: leading-edge blanking time. Lf, RLf, Cf, Rcf: second filter
     stage. phases: number of interleaved phases; L, Ri and the ramp belong to one phase; L and Ri may each be a list
     with one value per phase. diode: the lower switch conducts one way only (one phase; Chapter 26). shunt: a Shunt,
     what stands between the current and the comparator (Chapter 27); for several phases in line with the inductors. */
  class Buck {
    constructor(p) {
      take(this, p, "Vg Vo L C Rc R Fs Ri", { Se: null, mc: null, td: 0, tb: 0, RL: 0, Rsense: 0, Lf: null, RLf: 0, Cf: null, Rcf: 0, phases: 1, diode: false, Dmax: 0.99, shunt: null, Lesl: 0 });
      const N = this.N = this.phases, Ls = arr(this.L), Ris = arr(this.Ri), { Vg, Vo, R, Fs, Se, mc, td } = this;
      if (N !== Math.floor(N) || N < 1) err("phases must be a whole number, 1 or more");
      for (const [k, v] of [["L", Ls], ["Ri", Ris]]) if (v.length !== 1 && v.length !== N) err(k + ": one value for all phases or one for each of the " + N);
      need({ Vg, Vo, L: Ls, R, Fs, Ri: Ris }); nonneg({ td, tb: this.tb }); stage2(this); finite({ Se, mc }); part({ Dmax: this.Dmax });
      if (has(Se) && has(mc)) err("the ramp is given twice, as Se and as mc");
      if (Vo >= Vg) err("a buck converter needs Vo below Vg (got " + said(Vo) + " V from " + said(Vg) + " V)");
      this.Ls = Ls.length === N ? Ls : new Array(N).fill(Ls[0]); this.Ris = Ris.length === N ? Ris : new Array(N).fill(Ris[0]);
      this.equal = this.Ls.every(v => v === this.Ls[0]) && this.Ris.every(v => v === this.Ris[0]);
      const har = v => N/v.reduce((a, x) => a + 1/x, 0), L = this.L = har(this.Ls), Ri = this.Ri = har(this.Ris), Ts = this.Ts = 1/Fs;
      const series = { RL: this.RL, Rsense: this.Rsense };
      one(series); nonneg(series);
      const r = this.Rseries = Number(this.RL) + Number(this.Rsense); // per phase, including only a distinct inline shunt
      this.tf = 0;
      behind(this);
      const vL = Vo + r*this.Io/N;
      if (vL >= Vg) err("The input voltage cannot support the requested load and the series drop across the buck inductor and sense resistor");
      const D = this.D = vL/Vg; this.Dp = 1 - D;
      this.Sn = Ri*(Vg - vL)/L; this.Sf = Ri*vL/L; // slopes at the mean phase current, V/s
      this.Se = has(mc) ? (mc - 1)*this.Sn : Se || 0;
      this.mc = 1 + this.Se/this.Sn; this.mcDp = this.mc*this.Dp;            // m_c D' = (Sn + Se)/(Sn + Sf)
      this.eps = r*(this.mcDp - 0.5 + td/Ts)*Ts/L; // first-order series loss in the sampled hand model
      this.dIL = vL*this.Dp*Ts/L;
      this.ccm = true;
      if (this.diode) {
        if (N > 1) err("a rectifier that conducts one way only is worked out for one phase");
        this.Iocrit = 0.5*this.dIL; this.ccm = this.Io > this.Iocrit;
      }
      if (this.ccm) {
        setQp(this, this.mcDp, this.Se !== 0);
        this.ton = D*Ts; this.Ds = this.Dp; this.Ipk = this.Io/N + 0.5*this.dIL;
        this.Vc = Ri*this.Ipk - this.Sn*td + this.Se*(this.ton - td);
      } else { triangle(this, Vg - Vo, r, Vo, r, L); packet(this, 1, 0, null); }
      P.behindShunt(this);
    }
    Znet(s) { return znet(this, s); }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (1/(PI*(Qp || 1)) + 0.5)*(this.Sn + this.Sf) - this.Sn; }       // external ramp slope for this Q_p
    /* The converter as a netlist with its gate program (a Circuit, not yet solved), for one phase. */
    circuit(src, cpl) {
      if (this.N > 1) err("this is worked out for one phase: for N equal phases take the equivalent one, with L/N and Ri/N");
      const net = new Net(), guess = { iL: this.ccm ? this.Io - this.dIL/2 : 0 };
      P.source(net, src, guess, this.Vg, this.Vo*this.Io);
      net.Q("in", "x", "Q1");
      if (this.diode) net.D("0", "x", "D2"); else net.Q("x", "0", "Q2");
      outFilter(net, "x", this, cpl, guess, this.Rseries);
      const g0 = this.diode ? { Q1: 0 } : { Q1: 0, Q2: 1 };
      const prog = [this.diode ? [["clk", 0, { Q1: 1 }], ["trip", this.td, { Q1: 0 }]] : [["clk", 0, { Q2: 0, Q1: 1 }], ["trip", this.td, { Q1: 0, Q2: 1 }]]];
      return new Circuit(net, prog, g0, this.Ts, this.Ri, P.where(this, [["Q1", 1]], [["iL", 1]]), this.Vg, this.Vload, Object.assign(P.between(this), { Se: this.Se, tb: this.tb, guess, Vc0: this.Vc, ptol: this.diode ? 1e-8 : 1e-11, Dmax: this.Dmax }, firstOf(this)));
    }
    exact(comp, o) {
      o = o || {};
      if (o.src || o.cpl && this.N === 1 || this.diode || o.net || this.N === 1 && this.shunt && (this.shunt.place !== "inductor" || !this.shunt.lags.length)) {        // (a shunt whose signal stops: from the netlist)
        const c = this.circuit(o.src, o.cpl).solve();
        if (this.diode) modeOf(c, this.td, "D2"); else c.D = (c.ttrip[0] + this.td)/c.Ts;
        return comp ? c.close(comp, o.sense, o.line ? [o.line[0], o.line[1], this.Vload/this.R] : null) : c;
      }
      return new BuckExact(this, comp, o.sense, o.D, o.cpl, o.line);
    }
  }
  /* What the power stage of c feeds, from the node feeds(c) on: its output capacitor, a second filter stage if there is one, and the
     load. Every state gets a first value. */
  /* The voltages that a load of constant power follows where the capacitors at its node have an inductance in series (see P.load): their names with their
     parts of the capacitance, or null. */
  const slowOf = (c, name) => { if (has(c.Lf) || !c.bank1.every(q => q[2] > 0)) return null; const Ct = c.bank1.reduce((a, q) => a + q[0], 0); return c.bank1.flatMap((q, k) => [[name(k), q[0]/Ct], ["i" + name(k), q[1]*q[0]/Ct]]); };
  function outlet(net, c, cpl, guess) {
    const a = feeds(c), own = c.bank1.length > 1 || c instanceof Buck;
    branches(net, a, c.bank1, k => own ? "vC" + k : "vC", guess, c.Vo);
    if (has(c.Lf)) {
      net.L(a, "out", c.Lf, "iLf", c.RLf); guess.iLf = c.Io;
      c.bank2.forEach(([C, r], k) => { net.C("out", "0", C, "vCf" + k, r); guess["vCf" + k] = c.Vload; });
    }
    P.load(net, c.R, c.Vload, cpl, slowOf(c, k => own ? "vC" + k : "vC"));
  }
  /* The same behind an inductor from node. */
  function outFilter(net, node, c, cpl, guess, RL, name) { net.L(node, feeds(c), c.L, name || "iL", RL); outlet(net, c, cpl, guess); }
  const power = c => c.net.dev.map((d, j) => j).filter(j => !["Dct", "Dz"].includes(c.net.dev[j].name));       // not those of a current transformer
  /* Gives a solved Circuit D (duty cycle of the switch), Ds (part of the period in which the rectifier called name
     conducts) and ccm: whether some device conducts at all times. */
  function modeOf(c, td, name) {
    const k = c.names.indexOf(name), pw = power(c), sum = f => c.orbit.log.reduce((a, sg) => a + (f(sg.key) ? sg.dur : 0), 0);
    c.D = (c.ttrip[0] + td)/c.Ts; c.Ds = sum(key => key[k])/c.Ts; c.ccm = sum(key => !pw.some(j => key[j])) < 1e-12*c.Ts;
    return c;
  }

  // ---------------------------------------------------------------- discontinuous conduction by hand (Chapter 26)
  /* The current of the inductor L rises from zero to Ipk in ton and falls to zero in Ds Ts. V1 - r1 i drives it up,
     through the inductance Lt (L and what is in series with it), V2 + r2 i takes it down. */
  function triangle(c, V1, r1, V2, r2, Lt) {
    const { Ts, L } = c, up = i => Lt*i/(V1 - 0.5*r1*i), down = i => L*i/(V2 + 0.5*r2*i), more = x => 0.5*x*(up(x) + down(x))/Ts - c.Io, most = r1 > 0 ? 2*V1/r1 : Infinity;
    let top = 1.02*c.dIL; while (top < most && more(top) < 0) top *= 2;                 // r1 leaves no more current than "most"
    const i = c.Ipk = brent(more, 0, Math.min(top, (1 - 1e-9)*most), 1e-15, 1e-14);
    c.ton = up(i); c.Lt = Lt; c.D = c.ton/Ts; c.Ds = down(i)/Ts; c.von = V1 - 0.5*r1*i; c.voff = V2 + 0.5*r2*i;
    c.kpk = c.D + c.Ds + 0.25*i*(c.D*r1/c.von - c.Ds*r2/c.voff);           // output current per ampere of peak current
  }
  /* Constants of the hand model in discontinuous conduction. n: amperes of sensed current per ampere of iL, and volts
     at L per volt of vg. t1: the comparator trips on the current that flows at this time after the clock. */
  function packet(c, n, tf, Lm) {
    c.t1 = c.ton - c.td - tf;
    const gi = (c.ton - c.t1/c.mc)/c.Lt, Rs = has(c.Rs) ? c.Rs : c.Ri*n;
    c.gvc = 1/(Rs*c.mc); c.gpk = n*gi - (Lm ? c.t1/(n*c.mc*Lm) : 0);
    c.Gp = c.kpk*gi + 0.5*c.Ipk*(c.Ds/c.voff - c.D/c.von);                 // the stage as a load
    c.geq = c.kpk*c.gpk - 0.5*n*c.Ipk*c.D/c.von;
    const gl = 1/c.Rdc + c.Gp;
    c.Kdc = c.kpk*c.gvc/gl*c.R/c.Rdc; c.wp = gl/c.Cdc; c.tlag = c.td + 0.5*c.Ds*c.Ts;
    c.Vc = Rs*c.Ipk - c.Sn*(c.td + tf) + c.Se*(c.ton - c.td);
    c.Qp = 0; c._light = [n, tf, Lm];
  }
  /* Hand model of Chapter 26: a current source that sends one packet of charge per period. Gvc, Gvg, Zo. */
  function packets(c, s, at) {
    blank(c.ton - c.td, c.tb); if (c instanceof Buck) command(c, c.ton - c.td);
    const [n, tf, Lm] = c._light, ton = c.ton, ts = c.Ds*c.Ts, t1 = c.t1, Ts = c.Ts, Eon = ex(s.mul(ton)), Ets = ex(s.mul(ts)), E1 = ex(s.mul(t1)).mul(t1);
    const kick = Ets.mul(cexp(s.mul(-(c.td + tf)))).mul(c.kpk*c.gvc);      // output current per volt of control
    // one volt more across the inductor: the packet at a fixed turn-off instant, and what the comparator does about it
    const on = ey(s.mul(ton)).mul(ton*ton).add(Ets.mul(Eon).mul(ts*ton)).div(Ts*c.Lt), off = ey(s.mul(ts)).mul(ts*ts/(Ts*c.L)), trip = kick.mul(E1).mul((has(c.Rs) ? c.Rs : c.Ri*n)/c.Lt);
    const Yo = on.add(off).sub(trip); let Yg = on.sub(trip).mul(n);
    if (Lm) Yg = Yg.sub(kick.mul(E1).mul(c.Ri/Lm));
    const [Z11, Z21, Z22] = c.Znet(s), q = Z11.mul(Yo).add(1), k0 = kick.mul(cexp(s.mul(tf)));
    if (at === "first") return [k0.mul(Z11).div(q), Yg.mul(Z11).div(q), Z21.div(q)];
    return [k0.mul(Z21).div(q), Yg.mul(Z21).div(q), Z22.sub(Z21.mul(Z21).mul(Yo).div(q))];
  }

  // ---------------------------------------------------------------- hand models of the buck converter
  /* iL (He + s Ts mcD') = e^(-s td) vc/Ri + gx vg - v1/Rx, with the filter as a two-port. th Ts/L is what the
     turn-off delay adds to gx and to 1/Rx. br, bf, th: complex numbers. */
  function oneLine(b, s, br, bf, th, at) {
    const [Z11, Z21, Z22] = b.Znet(s), fol = P.settling(b, s), He = he(s.mul(b.Ts)), den = (fol ? He.mul(fol[0]) : He).add(s.mul(b.Ts*b.mcDp)), Ri = b.Ri/b.N, k = b.Ts*b.N/b.L;      // N phases: the sum of their currents
    let iR = br.neg().add(b.mcDp).add(th).mul(k), gx = bf.neg().add(b.D*b.mcDp).add(th).mul(k); if (fol) iR = iR.add(fol[1].mul(k));
    if (b.ramped) { gx = gx.sub(b.ramped[0]); iR = iR.add(b.ramped[1] - b.ramped[0]); }                      // a ramp made from the voltages (a shunt under the lower switch)
    const q = den.add(Z11.mul(iR)).add(b.eps), lag = cexp(s.mul(-b.td));
    if (at === "first") return [lag.mul(Z11).div(q.mul(Ri)), gx.mul(Z11).div(q), Z21.mul(den.add(b.eps)).div(q)];
    return [lag.mul(Z21).div(q.mul(Ri)), gx.mul(Z21).div(q), Z22.sub(Z21.mul(Z21).mul(iR).div(q))];
  }
  function handOk(b) {
    if (!b.equal) err("the hand models are for equal phases: use the exact model for unequal ones");
    if (!b.ccm) noRefined();
    blank(b.D*b.Ts - b.td, b.tb); command(b, b.D*b.Ts - b.td); undamped(b);
  }
  const noRefined = () => err("there is no refined model for discontinuous conduction: the pocket model follows the packets at any frequency");
  /* The book's complete model (Ridley's), with the exact sampling gain: [Gvc, Gvg, Zo] at one s. */
  function pocket(c, s, at) {
    if (c.twin && !(c instanceof BuckExact)) return pocket(c.twin, s, at);                                   // a shunt with all that it brings along
    if (c.unsettled) err("in discontinuous conduction the hand model wants a signal that has settled before the next clock: use the exact model");
    if (!(c instanceof Buck)) return c.pocket(s, at);
    if (!c.ccm) return packets(c, s, at);
    handOk(c);
    return oneLine(c, s, cx(0.5), cx(c.D*(1 - c.D/2)), cx((c.td + c.tf)/c.Ts), at);
  }
  /* Feedforward gains as functions of frequency: k_r(s) = (Ri/sL)(1 - He), k_f(s) = (Ri/sL)(D He - W),
     W = (1 - e^(-s D Ts))/(1 - e^(-s Ts)). A turn-off delay takes (Ri/sL)(1 - e^(-s td)) from k_r and adds it to k_f. */
  function refined(c, s, at) {
    if (c.twin) return refined(c.twin, s, at);
    if (c.unsettled) noRefined();
    if (!(c instanceof Buck)) { if (!c.refined) err("there is no refined model for this converter: go from the pocket model to the exact one"); return c.refined(s, at); }
    handOk(c);
    const x = s.mul(c.Ts), D = c.D, a = (c.td + c.tf)/c.Ts;
    if (x.abs() < 1e-5) return oneLine(c, s, x.mul(-1/12).add(0.5), x.mul(-D*D*(3 - 2*D)/12).add(D*(1 - D/2)), x.mul(-a*a/2).add(a), at);
    const H = he(x), W = cexpm1(x.mul(-D)).div(cexpm1(x.neg()));
    return oneLine(c, s, H.neg().add(1).div(x), W.sub(H.mul(D)).div(x), cexpm1(x.mul(-a)).neg().div(x), at);
  }

  // ---------------------------------------------------------------- the filter as state equations
  /* A node fed by a current i, loaded by the conductance G and by the capacitors of a bank:
     v = a i + w.vC and dvC/dt = e i + F vC. */
  function node(bk, G) {
    if (bk.some(q => q[2] > 0)) return nodeL(bk, G);
    const n = bk.length, w = new Float64Array(n), e = new Float64Array(n), F = zeros(n, n), ideal = bk.map((q, k) => q[1] === 0 ? k : -1).filter(k => k >= 0);
    if (ideal.length > 1) err("add up the capacitors that have no ESR and give them as one");
    const g = G + bk.reduce((a, q) => a + (q[1] > 0 ? 1/q[1] : 0), 0); let a = 0;
    if (ideal.length) {
      const k0 = ideal[0], c0 = bk[k0][0];
      w[k0] = 1; e[k0] = 1/c0; F.set(k0, k0, -g/c0);
      bk.forEach(([cj, rj], j) => { if (j !== k0) { F.set(j, j, -1/(rj*cj)); F.set(j, k0, 1/(rj*cj)); F.set(k0, j, 1/(rj*c0)); } });
    } else {
      a = 1/g; bk.forEach((q, k) => { w[k] = a/q[1]; });
      bk.forEach(([ck, rk], k) => { for (let j = 0; j < n; j++) F.set(k, j, w[j]/(rk*ck)); e[k] = a/(rk*ck); F.plus(k, k, -1/(rk*ck)); });
    }
    return { a, w, e, F };
  }
  /* The same with inductances in series (and their shunts): after the n capacitor voltages come the currents of the inductances, one for
     every capacitor that has one. A branch carries ib = al iL + gb (v - vC), with al = Rs/(Rs + r) and gb = 1/(Rs + r); without an inductance
     al = 0 and gb = 1/r. Every quantity is a row over (the states, i). */
  function nodeL(bk, G) {
    const n = bk.length, coil = bk.map((q, k) => q[2] > 0 ? k : -1).filter(k => k >= 0), m = n + coil.length, at = k => n + coil.indexOf(k), row = () => new Float64Array(m + 1), plus = (y, x, f) => { for (let i = 0; i <= m; i++) y[i] += f*x[i]; return y; };
    const ideal = bk.map((q, k) => q[1] === 0 && !(q[2] > 0) ? k : -1).filter(k => k >= 0); if (ideal.length > 1) err("add up the capacitors that have no ESR and give them as one");
    const al = bk.map(([, r, l]) => l > 0 ? shuntOf(l)/(shuntOf(l) + r) : 0), gb = bk.map(([, r, l], k) => l > 0 ? 1/(shuntOf(l) + r) : ideal.includes(k) ? 0 : 1/r), v = row();
    if (ideal.length) v[ideal[0]] = 1;
    else { const g = G + gb.reduce((a, x) => a + x, 0); v[m] = 1/g; bk.forEach((q, k) => { v[k] += gb[k]/g; if (q[2] > 0) v[at(k)] -= al[k]/g; }); }
    const ib = bk.map((q, k) => { const y = row(); if (ideal.includes(k)) return y; plus(y, v, gb[k]); y[k] -= gb[k]; if (q[2] > 0) y[at(k)] += al[k]; return y; });
    const d = Array.from({ length: m }, row);
    bk.forEach(([c, r, l], k) => { if (!ideal.includes(k)) plus(d[k], ib[k], 1/c); if (l > 0) { const y = d[at(k)]; plus(y, v, 1/l); plus(y, ib[k], -r/l); y[k] -= 1/l; } });
    if (ideal.length) { const k0 = ideal[0], y = d[k0], c0 = bk[k0][0]; y[m] += 1/c0; plus(y, v, -G/c0); bk.forEach((q, k) => { if (k !== k0) plus(y, ib[k], -1/c0); }); }
    const F = zeros(m, m), e = new Float64Array(m); d.forEach((y, i) => { for (let j = 0; j < m; j++) F.set(i, j, y[j]); e[i] = y[m]; });
    return { a: v[m], w: v.slice(0, m), e, F };
  }
  /* Ripple voltage, peak to peak, of the capacitors bk = [[C, ESR, ESL], ...] that take a triangular current of dI peak to peak, rising for D T of
     every period T, beside a load of the conductance G: the periodic answer of the node equations above. With one capacitor and no inductance it is
     the closed form of Section 11.1 (rippleBuck in design.js). Returns [of the voltage, [rms current of every capacitor]]. */
  function rippleBank(dI, D, T, bk, G) {
    bk = bk.map(q => [q[0], q[1], q[2] || 0]); const Ct = bk.reduce((a, q) => a + q[0], 0); G = G > 0 ? G : 1e-7*Ct/T;        // no load: one that holds the mean and takes none of the ripple
    const { a, w, e, F } = node(bk, G), m = w.length, n = m + 2, seg = [[D*T, dI/(D*T)], [(1 - D)*T, -dI/((1 - D)*T)]], fast = bk.some(q => q[2] > 0) ? [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 9, 14].map(k => k/(2*PI*FESL)) : [];
    const Ms = seg.map(([, sl]) => { const M = put(zeros(n, n), F, 0, 0); for (let i = 0; i < m; i++) M.set(i, m, e[i]); M.set(m, m + 1, sl); return M; });       // the states, the current, and 1
    const Pt = mul(expm(Ms[1], seg[1][0]), expm(Ms[0], seg[0][0])), S = zeros(m, m), rhs = new Float64Array(m);
    for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) S.set(i, j, (i === j ? 1 : 0) - Pt.get(i, j)); rhs[i] = -Pt.get(i, m)*dI/2 + Pt.get(i, m + 1); }
    let z = cat(solve(S, rhs), [-dI/2, 1]); const t = [], v = [], ic = bk.map(() => []), q = 120;
    seg.forEach(([dur], j) => {
      const h = dur/q, E = expm(Ms[j], h), z0 = z, offs = Array.from({ length: q + 1 }, (_, k) => [h*k, k]).concat(fast.filter(x => x < dur && Math.abs(x/h - Math.round(x/h)) > 1e-6).map(x => [x, -1])).sort((p, r) => p[0] - r[0]); let y = z0;
      for (const [off, k] of offs) {
        const u = k < 0 ? mv(expm(Ms[j], off), z0) : y; t.push((j ? seg[0][0] : 0) + off); v.push(a*u[m] + dot(w, u.slice(0, m)));
        bk.forEach(([c], i) => { let d = e[i]*u[m]; for (let r = 0; r < m; r++) d += F.get(i, r)*u[r]; ic[i].push(c*d); });
        if (k >= 0 && k < q) y = mv(E, y);
      }
      z = mv(expm(Ms[j], dur), z0);
    });
    const rms = y => { let b = 0; for (let k = 1; k < t.length; k++) b += 0.5*(t[k] - t[k - 1])*(y[k]**2 + y[k]*y[k - 1] + y[k - 1]**2)/1.5; return Math.sqrt(b/T); };
    return [Math.max(...v) - Math.min(...v), ic.map(rms)];
  }
  /* States: iL, the voltages of the first capacitors and, with a second stage, iLf and the voltages of the second
     ones. Returns A, the rows that give v1 and vo, the input vector of io, and the direct gains of io to vo and v1.
     G: the conductance of the load, if it is not that of R. */
  function network(b, G) {
    G = has(G) ? G : 1/b.R; const two = has(b.Lf), slow = !two && b.bank1.every(q => q[2] > 0) && G < 1/b.R*(1 - 1e-12), p = node(b.bank1, two ? 0 : slow ? 1/b.R : G), j = 1 + p.w.length;
    if (slow) {                                    // the part of the load that is constant power follows the voltage behind the inductances of the capacitors (see P.load)
      const gc = G - 1/b.R, n = b.bank1.length, Ct = b.bank1.reduce((a, q) => a + q[0], 0), w = Float64Array.from(p.w), F = p.F.copy(), draw = (col, g) => { w[col] -= p.a*g; for (let i = 0; i < p.e.length; i++) F.plus(i, col, -p.e[i]*g); };
      b.bank1.forEach(([c, r], k) => { draw(k, gc*c/Ct); draw(n + k, gc*r*c/Ct); });       // its own voltage, and its current in its ESR
      p.w = w; p.F = F;
    }
    if (!two) {
      const A = zeros(j, j); A.set(0, 0, -p.a/b.L);
      for (let k = 1; k < j; k++) { A.set(0, k, -p.w[k - 1]/b.L); A.set(k, 0, p.e[k - 1]); }
      put(A, p.F, 1, 1);
      const row = cat([p.a], p.w);
      return { A, r1: row, ro: row, Bo: cat([-p.a/b.L], p.e), Do: p.a, D1: p.a, n1: p.w.length };
    }
    const q = node(b.bank2, G), n = j + 1 + q.w.length, A = zeros(n, n), r1 = new Float64Array(n), ro = new Float64Array(n), Bo = new Float64Array(n);
    r1[0] = p.a; p.w.forEach((v, k) => { r1[1 + k] = v; }); r1[j] = -p.a;
    ro[j] = q.a; q.w.forEach((v, k) => { ro[j + 1 + k] = v; });
    for (let k = 0; k < n; k++) { A.set(0, k, -r1[k]/b.L); A.set(j, k, (r1[k] - ro[k])/b.Lf); }
    A.plus(j, j, -b.RLf/b.Lf);
    p.e.forEach((v, k) => { A.set(1 + k, 0, v); A.set(1 + k, j, -v); }); put(A, p.F, 1, 1);
    q.e.forEach((v, k) => { A.set(j + 1 + k, j, v); Bo[j + 1 + k] = v; }); put(A, q.F, j + 1, j + 1);
    Bo[j] = -q.a/b.Lf;
    return { A, r1, ro, Bo, Do: q.a, D1: 0, n1: p.w.length };
  }

  /* The comparator's input row.x + slope t + off on the way from t0 to t1, with dx/dt = A x + c: the first instant at
     which it is not below zero before t1 (null: there is none), and the state at t1. */
  function early(A, c, x, row, slope, off, t0, t1) {
    const n = A.r, span = t1 - t0;
    if (span <= 0) return [null, x];
    const w = eigvals(A).reduce((m, z) => Math.max(m, Math.abs(z.im)), 0), k = Math.min(Math.max(Math.ceil(8*span*w/(2*PI)), 8), 4000), h = span/k, M = put(zeros(n + 1, n + 1), A, 0, 0);
    for (let i = 0; i < n; i++) M.set(i, n, c[i]);
    const nM = P.norm1(M), E = expm(M, h), r = cat(row, [off]), rise = v => dot(r, mv(M, v)) + slope; let y = cat(x, [1]);
    if (dot(r, y) + slope*t0 >= 0) return [t0, x];
    for (let i = 0; i < k; i++) {
      const t = t0 + i*h, z = mv(E, y), y0 = y, at = q => dot(r, P.expmv(M, q, y0, nM)) + slope*(t + q); let top = null;
      if (i < k - 1 && dot(r, z) + slope*(t + h) >= 0) top = h;
      else if (rise(y) > 0 && rise(z) < 0) top = brent(q => rise(P.expmv(M, q, y0, nM)), 0, h, 1e-12*span);
      if (top !== null && at(top) > 0) return [t + brent(at, 0, top, 1e-12*span), x];
      y = z;
    }
    return [null, y.slice(0, n)];
  }
  const notFirst = (t, t1, T) => err(t === null
    ? "at the trip instant that this duty cycle asks for, " + (t1/T).toFixed(3) + " of the period, the sensed signal is not rising: the comparator does not trip there"
    : "the comparator would trip at " + (t/T).toFixed(3) + " of the period already, not at the " + (t1/T).toFixed(3) + " that this duty cycle asks for: its input passes the control voltage earlier (a ringing output filter, or too little ramp)");

  /* Frequencies inside the grid f at which fun turns real, and its value there. */
  function reals(fun, f) {
    const im = x => fun(P.jw(x)).im, v = f.map(im), out = [];
    for (let i = 0; i + 1 < f.length; i++) if (Math.sign(v[i]) !== Math.sign(v[i + 1])) {
      const fz = brent(im, f[i], f[i + 1], 1e-9*f[i]);
      if (Math.abs(im(fz)) <= Math.max(Math.abs(v[i]), Math.abs(v[i + 1]))) out.push([fz, fun(P.jw(fz)).re]);       // else a pole
    }
    return out;
  }

  // ---------------------------------------------------------------- the exact model in closed form
  /* The circuit is linear between switching instants: dx/dt = A x + c + sum of bV_k q_k(t), q_k = 1 while the switch of
     phase k is on. Delaying one turn-off of phase k by dt adds the kick bV_k dt to the state. The comparator of a phase
     trips when h x + Se t + const = 0 (t from the clock of that phase), and the switch opens td later. The clocks of N
     phases are T/N apart. The phases are equal, so a common signal moves all of them alike and the comparator of one
     phase tells it all. sense: "load", "first" or ["split", tau, k]. cpl: the part of the load that takes constant power:
     around Vo a constant current 2 cpl Vo/R less a conductance. */
  class BuckExact {
    constructor(b, comp, sense, D, cpl, line) {
      cpl = cpl || 0; if (!(cpl >= 0 && cpl <= 1)) err("the part of the load that is constant power lies between 0 and 1");
      const N = b.N, T = b.Ts, td = b.td, net = network(b, (1 - 2*cpl)/b.R), Lk = b.Ls, io = -2*cpl*b.Vload/b.R; let { r1, ro, Bo, Do, D1 } = net, Ap = net.A;
      sense = sense || "load"; comp = comp || null;
      line = comp && line && line[0] > 0 ? [Number(line[0]), Number(line[1]) || 0] : null;       // a load line: [R, time constant of its filter]
      Object.assign(this, { b, T, Ts: T, td, N, comp, sense, cpl, line, twin: null, n1: net.n1 });
      const idx = new Array(N).fill(0).concat(Array.from({ length: Ap.r - 1 }, (_, i) => i + 1)), pick = v => Float64Array.from(idx, i => v[i]), A1 = zeros(idx.length, idx.length);
      idx.forEach((i, p) => idx.forEach((j, q) => A1.set(p, q, Ap.get(i, j)*(p < N ? b.L/Lk[p] : 1))));        // every phase has its own inductor
      Ap = A1; r1 = pick(r1); ro = pick(ro); Bo = pick(Bo); for (let k = 0; k < N; k++) Bo[k] *= b.L/Lk[k];
      // Copper belongs on each phase diagonal. Adding it before expanding A would couple the phases through the sum of their currents.
      if (b.Rseries && !b.equal) err("A buck with series resistance needs equal phases in the common-duty exact model");
      for (let k = 0; k < N; k++) Ap.plus(k, k, -b.Rseries/Lk[k]);
      let sees = b.Ris.map((r, k) => scaled(unit(Ap.r, k), r)), chain = null; const m0 = Ap.r;               // what the comparator of every phase sees
      if (b.shunt) {                               // shunts in line: every phase has its network
        chain = P.chain(b.shunt.lead, b.shunt.lags); const ns = chain.n, wide = N*ns, A2 = put(zeros(m0 + wide, m0 + wide), Ap, 0, 0);
        sees = sees.map((v, k) => { const at = m0 + k*ns; for (let i = 0; i < ns; i++) A2.setRow(at + i, scaled(v, chain.G[i])); put(A2, chain.F, at, at); const r = cat(scaled(v, chain.J), new Float64Array(wide)); r.set(chain.H, at); return r; });
        Ap = A2; [r1, ro, Bo] = [r1, ro, Bo].map(v => cat(v, new Float64Array(wide)));
      }
      this.D = D = has(D) ? D : b.D;
      blank(D*T - td, b.tb);
      if (D*T - td > b.Dmax*T*(1 + 1e-12)) err("the comparator would have to trip at " + (D - td/T).toFixed(3) + " of the period, later than the duty limit Dmax = " + b.Dmax.toFixed(3) + " (the switch conducts td longer than the command)");
      let vref = b.Vload, A, c, hv, n, hio = 0, Dc = 0;
      this.vrow = null;
      if (!comp) { n = Ap.r; A = Ap; c = scaled(Bo, io); hv = new Float64Array(n); }
      else {                                       // compensator states: vc = A(s) (vref - vs)
        let rs, Ds;
        if (sense === "load") { rs = ro; Ds = Do; } else if (sense === "first") { rs = r1; Ds = D1; vref = b.Vo; }
        else {                                     // split: vs = v1 + w, where w follows (tau/k) dw/dt = vo/k - v1 - w
          const tau = sense[1], k = sense.length > 2 ? sense[2] : 1, m = Ap.r, A2 = put(zeros(m + 1, m + 1), Ap, 0, 0);
          for (let i = 0; i < m; i++) A2.set(m, i, (ro[i]/k - r1[i])*k/tau);
          A2.set(m, m, -k/tau); Ap = A2; Bo = cat(Bo, [(Do/k - D1)*k/tau]);
          rs = cat(r1, [1]); Ds = D1; vref /= k; r1 = cat(r1, [0]); ro = cat(ro, [0]);
        }
        // A source at the divider top perturbs only this voltage. Droop still closes through the inductor currents.
        const tapRow=Float64Array.from(rs);
        if (line) {                                // the reference sinks by R times the current of all inductors, behind the filter at its pin; where the output stands, it is zero
          const RL = line[0]/(Array.isArray(sense) && sense.length > 2 ? sense[2] : 1), tau = line[1], q = Ap.r;       // a divided feedback hears the output divided, and the line with it
          if (tau > 0) { const A2 = put(zeros(q + 1, q + 1), Ap, 0, 0); for (let k = 0; k < N; k++) A2.set(q, k, RL/tau); A2.set(q, q, -1/tau); Ap = A2; Bo = cat(Bo, [0]); rs = cat(rs, [1]); r1 = cat(r1, [0]); ro = cat(ro, [0]); }
          else { rs = Float64Array.from(rs); for (let k = 0; k < N; k++) rs[k] += RL; }
          vref += RL*b.Vload/b.R;
        }
        const cs = css(comp), nc = cs.n, m = Ap.r;
        n = m + nc; A = put(put(zeros(n, n), Ap, 0, 0), cs.A, m, m); Dc = cs.D;
        for (let i = 0; i < nc; i++) A.setRow(m + i, scaled(rs, -cs.B[i]));
        vref -= Ds*io; c = cat(scaled(Bo, io), scaled(cs.B, vref));        // what the constant current brings to the sensed voltage goes with the reference
        this.tapRow = cat(tapRow,new Float64Array(n-tapRow.length));
        this.vrow = cat(scaled(rs, -Dc), cs.C); hv = scaled(this.vrow, -1); hio = Dc*Ds;
        Bo = cat(Bo, scaled(cs.B, -Ds)); r1 = cat(r1, new Float64Array(nc)); ro = cat(ro, new Float64Array(nc));
      }
      const bVs = Lk.map((l, k) => scaled(unit(n, k), b.Vg/l)), wide = v => cat(v, new Float64Array(n - v.length)), hk = sees.map(v => lin(hv, wide(v)));
      const Mb = put(put(zeros(2*n, 2*n), A, 0, 0), eye(n), 0, n);
      Object.assign(this, { A, c, n, bVs, hks: hk, h: hk[0], hio, Bo, Do, D1, Co: ro, C1: r1, vref, Dc, vdc: [D1*io, Do*io] });       // vdc: the constant part of v1 and vo
      this.step = t => { const M = expm(Mb, t); return [P.sub(M, 0, n, 0, n), P.sub(M, 0, n, n, 2*n)]; };        // e^(At) and its integral from 0 to t
      const [E, xT] = this.forced(T), S = zeros(n, n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S.set(i, j, (i === j ? 1 : 0) - E.get(i, j));
      // Only ideal inductors leave N - 1 current differences free. With resistance the periodic solve fixes every phase current.
      const free = Array.from({ length: b.Rseries ? 0 : N - 1 }, (_, k) => k + 1).concat(comp ? [n - 1] : []), keep = Array.from({ length: n }, (_, i) => i).filter(i => !free.includes(i));
      let x0 = new Float64Array(n);
      if (free.length) { const Sk = zeros(n, keep.length); keep.forEach((j, q) => { for (let i = 0; i < n; i++) Sk.set(i, q, S.get(i, j)); }); const y = lsq(Sk, xT); keep.forEach((j, q) => { x0[j] = y[q]; }); } else x0 = solve(S, xT);
      this.trips = Array.from({ length: N }, (_, k) => P.mod((k/N + D)*T - td, T) || T);
      let xt = this.trips.map(t => { const [Et, xf] = this.forced(t); return lin(mv(Et, x0), xf); });
      const rest = Array.from({ length: N }, (_, k) => { const v = unit(n, k); if (chain) v.set(scaled(solve(chain.F, chain.G), -b.Ris[k]), m0 + k*chain.n); return v; });       // a current that has another mean, and its network, which has settled
      const n0 = []; if (!b.Rseries) for (let k = 1; k < N; k++) n0.push(lin(rest[k], rest[0], -1)); if (comp) n0.push(unit(n, n - 1));
      const ramp = b.Se*(D*T - td), res = hk.map((h, k) => dot(h, xt[k]) + ramp); let y;
      if (b.Rseries) {
        // Equal phases are interleaved copies. There is at most one adjustable coordinate, the integrator.
        y = comp ? [(Dc*vref - res[0])/hk[0][n - 1]] : [];
      } else if (!comp) {                           // h_k x(trip_k) + ramp = Vc, the same for all
        const H = zeros(N, N); for (let k = 0; k < N; k++) { n0.forEach((v, q) => H.set(k, q, dot(hk[k], v))); H.set(k, N - 1, -1); }
        y = solve(H, scaled(res, -1)).slice(0, N - 1);
      } else { const H = zeros(N, N); for (let k = 0; k < N; k++) n0.forEach((v, q) => H.set(k, q, dot(hk[k], v))); y = solve(H, Float64Array.from(res, r => Dc*vref - r)); }
      const shift = new Float64Array(n); n0.forEach((v, q) => { for (let i = 0; i < n; i++) shift[i] += v[i]*y[q]; });
      xt = xt.map(x => lin(x, shift)); this.x0 = lin(x0, shift);
      const slope = k => {                         // velocity just before the trip of phase k
        const t = this.trips[k] - 1e-9*T; let v = lin(mv(A, xt[k]), c);
        for (let j = 0; j < N; j++) if (P.mod(t - j*T/N, T) < D*T) v = lin(v, bVs[j]);
        return v;
      };
      const fon = slope(0);
      this.Stots = hk.map((h, k) => dot(h, slope(k)) + b.Se);
      this.E = E; this.bsum = bVs.reduce((a, v) => lin(a, v)); this.E1 = this.step(D*T)[0];
      // from the turn-off of phase -m back to the trip of phase 0, m = 0 ... N-1
      this.dl = Array.from({ length: N }, (_, m) => P.mod(m*T/N - td, T) || T); this.Ed = this.dl.map(d => this.step(d)[0]);
      this.dg = this.dl.map(d => d - (1 - D)*T); this.Eg = this.dg.map(g => g > 0 ? this.step(g)[0] : null);       // > 0: it is on again
      this.hi = wide(sees[0]); this.shown = sees.map(wide); this.hv = lin(this.h, this.hi, -1);
      this.Si = dot(this.hi, fon) + b.Se; this.Sv = dot(this.hv, fon); this.Stot = this.Si + this.Sv;
      this.Vc = dot(this.hi, xt[0]) + ramp;        // control voltage at the trip of phase 0
      this.first(comp ? Dc*vref : this.Vc);
    }
    get open() { if (!this.comp) return this; return this._open || (this._open = new BuckExact(this.b, null, "load", this.D, this.cpl)); }       // (a load line belongs to the voltage loop)
    /* e^(At), and the state at time t that starts from zero at the clock of phase 0. */
    forced(t) {
      const { b, D, T, N, c, bVs } = this, [Et, G] = this.step(t); let x = mv(G, c);
      for (let k = 0; k < N; k++) for (const [a, e] of [[k*T/N, Math.min(k*T/N + D*T, T)], [0, k*T/N + D*T - T]])       // the on-time of phase k may wrap around T
        if (e > a && t > a) { const q = Math.min(e, t); x = lin(x, mv(this.step(t - q)[0], mv(this.step(q - a)[1], bVs[k]))); }
      return [Et, x];
    }
    /* The operating point wants the comparator's input to be zero at the trip instant. The comparator itself acts on the
       first crossing after the blanking time: its input has to be below zero until then, and rising. */
    first(level) {
      const { b, D, T, N } = this, tb = b.tb, t1 = D*T - this.td, w = q => P.mod(q, T);
      for (let k = 0; k < N; k++) {
        if (this.Stots[k] <= 0) notFirst(null, t1, T);
        const on = Array.from({ length: N }, (_, j) => P.mod((j - k)/N, 1)*T), cuts = [...new Set([tb, t1].concat(on.flatMap(a => [a, w(a + D*T)]).filter(q => q > tb && q < t1)))].sort((p, q) => p - q);
        const [Et, xf] = this.forced(w(k*T/N + tb)); let x = lin(mv(Et, this.x0), xf);
        for (let i = 0; i + 1 < cuts.length; i++) {
          let drive = this.c; const mid = 0.5*(cuts[i] + cuts[i + 1]);
          for (let j = 0; j < N; j++) if (w(mid - on[j]) < D*T) drive = lin(drive, this.bVs[j]);
          const [t, x2] = early(this.A, drive, x, this.hks[k], b.Se, -level, cuts[i], cuts[i + 1]);
          if (t !== null) notFirst(t, t1, T);
          x = x2;
        }
      }
    }
    eq() { if (!this.b.equal) err("this response is worked out for equal phases only; with unequal phases the exact model gives the currents, the multipliers and the gain margin"); }
    // building blocks at one complex frequency s; kept for the last s
    at(s) {
      if (this._s && this._s.re === s.re && this._s.im === s.im) return this._q;
      const n = this.n, F = new CMat(n, n), X = new CMat(n, n), z = cexp(s.mul(-this.T));
      for (let i = 0; i < n*n; i++) { F.re[i] = -this.A.a[i]; X.re[i] = -z.re*this.E.a[i]; X.im[i] = -z.im*this.E.a[i]; }
      for (let i = 0; i < n; i++) { F.re[i*n + i] += s.re; F.im[i*n + i] += s.im; X.re[i*n + i] += 1; }
      const q = { F: new CLU(F), X: new CLU(X), lag: cexp(s.mul(-this.td)) }, Xb = q.X.solve(ccol(...this.bVs)); q.Psi = new CMat(n, 1);
      this.dl.forEach((d, m) => { const col = (this.N - m) % this.N, e = cexp(s.mul(-d)), v = new CMat(n, 1); for (let i = 0; i < n; i++) { v.re[i] = Xb.re[i*this.N + col]; v.im[i] = Xb.im[i*this.N + col]; } P.cplus(q.Psi, P.zAB(e, this.Ed[m], v)); });
      q.Psi = P.zAB(q.lag, eye(n), q.Psi);         // state at a trip instant per second of delay of every phase
      q.Rb = q.F.solve(ccol(this.bsum));           // (sI - A)^-1 bsum
      q.den = rowC(this.h, q.Psi)[0].add(this.Stot).mul(this.T);
      this._s = s; this._q = q;
      return q;
    }
    _0(s) { return P.aside(s, this.T); }
    out(at) { return at === "first" ? [this.C1, this.D1] : [this.Co, this.Do]; }
    // responses at the injected frequency (what a network analyzer reads)
    Gvc(s, at) { this.eq(); s = this._0(s); const e = this.open, q = e.at(s); return rowC(e.out(at)[0], q.Rb)[0].mul(q.lag).div(q.den); }      // the voltage loop is open here
    Zo(s, at) {
      this.eq(); s = this._0(s);
      const q = this.at(s), [C, Dd] = this.out(at), R = q.F.solve(ccol(this.Bo)), trip = rowC(this.h, R)[0].add(this.hio).div(q.den);
      return rowC(C, R)[0].add(Dd).sub(rowC(C, q.Rb)[0].mul(q.lag).mul(trip));
    }
    Gvg(s, at) {
      this.eq(); s = this._0(s);
      const q = this.at(s), C = this.out(at)[0], N = this.N, n = this.n; let lam = cx(0);                       // state at a trip instant per volt of vg
      const e1 = cexp(s.mul(-this.D*this.T));
      for (let m = 0; m < N; m++) {
        const bg = scaled(this.bVs[(N - m) % N], 1/this.b.Vg), v = ccol(bg), w = mv(this.E1, bg);
        for (let i = 0; i < n; i++) { v.re[i] -= e1.re*w[i]; v.im[i] -= e1.im*w[i]; }
        lam = lam.add(rowC(P.vm(this.h, this.Ed[m]), q.X.solve(q.F.solve(v)))[0].mul(cexp(s.mul(-this.dl[m]))));   // on-times that have ended, and the one that is under way
        if (this.Eg[m]) { const eg = cexp(s.mul(-this.dg[m])), g = mv(this.Eg[m], bg), v2 = ccol(bg); for (let i = 0; i < n; i++) { v2.re[i] -= eg.re*g[i]; v2.im[i] -= eg.im*g[i]; } lam = lam.add(rowC(this.h, q.F.solve(v2))[0]); }
      }
      return rowC(C, q.Rb)[0].div(this.b.Vg).mul(lam.mul(q.lag).mul(this.b.Vg).div(q.den).neg().add(this.D));
    }
    three(s) { const e = this.open; return [e.Gvc(s), e.Gvg(s), e.Zo(s)]; }
    netlist() { return this.twin || (this.twin = this.b.exact(this.comp, { net: true, sense: this.sense, cpl: this.cpl, line: this.line })); }
    Zin(s, closed) { return this.netlist().Zin(s, closed); }
    Iin() { return this.netlist().Iin(); }
    // loop gains (need a compensator)
    loop() { this.eq(); if (!this.vrow) err("the voltage loop is open: this needs a compensator"); }
    Tv(s) { this.loop(); const q = this.at(this._0(s)); return rowC(this.hv, q.Rb)[0].mul(q.lag).div(rowC(this.hi, q.Psi)[0].add(this.Si).mul(this.T)); }
    Tm(s) { this.loop(); const q = this.at(this._0(s)), Y = rowC(this.vrow, q.Rb)[0].mul(q.lag).div(q.den); return Y.neg().div(Y.add(1)); }
    // At the fundamental, an external series voltage drives the linear compensator by -A(s).
    // Feedback tap response y to the source gives a measured return -y/(1+y).
    // The full switched dynamics in q.den still include the load-line path. As with
    // the ordinary injection, this ignores loading of the tap by the measuring fixture.
    Tdivider(s) {
      this.loop(); const z=this._0(s), q=this.at(z);
      const H=P.polyval(this.comp[0],z).div(P.polyval(this.comp[1],z));
      const y=rowC(this.tapRow,q.Rb)[0].mul(q.lag).mul(H).div(q.den).neg();
      const result=y.neg().div(y.add(1));
      // At a split tap, Rh and Ch see the current into the divider. KCL at FBM for
      // a 1 V injection across FBT-FBM gives FBT=(1+y)(1+s*tau)/(k+s*tau).
      // This includes the divider's local loading, neglecting its draw from the power rails.
      if(!Array.isArray(this.sense))return result;
      const [,tau,k=1]=this.sense;
      return result.add(result.add(1).mul(k-1).div(z.mul(tau).add(1)));
    }
    Tstar(s) { this.loop(); const q = this.at(this._0(s)); return rowC(this.hv, q.Psi)[0].add(this.Sv).div(rowC(this.hi, q.Psi)[0].add(this.Si)); }
    /* [factor, frequency in Hz]: the compensator gain can rise by this factor before the loop loses stability, and the
       oscillation starts at this frequency. [NaN, null]: the converter is unstable as it stands. N interleaved phases
       are sampled N times per period: the search goes to N Fs/2. */
    gainMargin(npts) {
      if (!this.vrow) err("the voltage loop is open: this needs a compensator");
      if (!this.stable()) return [NaN, null];
      if (!this.b.equal) return this.scan();
      const Fs = this.b.Fs, top = this.N*Fs/2, fun = s => this.Tstar(s), cross = reals(fun, logspace(Fs/5000, top, npts || 1500).slice(0, -1));
      if (this.N % 2) cross.push([top, fun(P.jw(top)).re]);        // real at N Fs/2 (zero there if N is even)
      const m = cross.filter(q => q[1] > -1).reduce((a, b) => b[1] < a[1] ? b : a, [null, 0]);       // below -1: the least gain that the loop needs, not the most that it bears
      return m[1] < 0 ? [-1/m[1], m[0]] : [Infinity, null];
    }
    scan() {                                       // unequal phases: from the multipliers
      const [num, den] = this.comp, mk = k => new BuckExact(this.b, [arr(num).map(x => x*k), den], this.sense, this.D, this.cpl, this.line), rho = k => mk(k).radius() - 1, ks = logspace(1, 1e3, 121);
      for (let i = 0; i + 1 < ks.length; i++) if (rho(ks[i + 1]) > 0) { const up = brent(rho, ks[i], ks[i + 1], 1e-10, 1e-10); return [up, Math.abs(mk(up).multipliers()[0].arg())/(2*PI*this.T)]; }
      return [Infinity, null];
    }
    /* Multipliers of the map over one period. Every phase trips once (its delay follows from the state at that instant)
       and its switch opens td later (the kick). */
    multipliers() { return this.mu || (this.mu = this.map()); }
    map() {
      const { n, N, T } = this, ev = []; let Phi = eye(n + N), last = 0;
      this.trips.forEach((t, k) => { ev.push([t, 0, k], [P.mod(t + this.td, T) || T, 1, k]); });
      ev.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
      const go = dt => { const E = this.step(dt)[0], top = mul(E, P.sub(Phi, 0, n, 0, n + N)); put(Phi, top, 0, 0); };
      for (const [t, kick, k] of ev) {
        go(t - last);
        if (kick) { const r = Phi.row(n + k); for (let i = 0; i < n; i++) for (let j = 0; j < n + N; j++) Phi.plus(i, j, this.bVs[k][i]*r[j]); }
        else Phi.setRow(n + k, scaled(P.vm(this.hks[k], P.sub(Phi, 0, n, 0, n + N)), -1/this.Stots[k]));
        last = t;
      }
      go(T - last);
      return eigvals(Phi).slice(0, n);
    }
    radius() { return this.multipliers()[0].abs(); }
    stable(tol) { return this.radius() < 1 - (tol || 1e-9); }
    ring() { return Math.abs(this.multipliers()[0].arg())/(2*PI*this.T); }
    /* Smallest external ramp slope that avoids period doubling. With N phases the pattern is no longer tied to Fs/2
       exactly: the largest ramp is returned for which a multiplier sits on the unit circle between Fs/4 and N Fs/2. */
    SeMin() {
      this.eq();
      const slope = this.Stot - this.b.Se, fun = s => rowC(this.h, this.at(s).Psi)[0].neg().sub(slope);
      if (this.N === 1) return fun(new Cx(0, PI/this.T)).re;
      const Fs = this.b.Fs, top = this.N*Fs/2, cand = reals(fun, linspace(Fs/4, top, 2000).slice(0, -1));
      if (this.N % 2) cand.push([top, fun(P.jw(top)).re]);
      return Math.max(...cand.map(q => q[1]));
    }
    /* Waveforms over one period: t, iL (one list per phase), v1, vo, the current iLf of a second stage, vc (the control
       voltage with its ripple), whether the switch of phase 0 is on, and ic, the current of every capacitor of the first node. Where capacitors
       have an inductance in series, the output steps at every corner of the inductor current within a few times 1/(2 pi FESL): there are more points there. */
    wave(npts, withFilterCurrents = false) {
      npts = npts || 60;
      const { T, D, N, n } = this, w = q => P.mod(q, T), cuts = [...new Set([0, T].concat(Array.from({ length: N }, (_, k) => [w(k*T/N), w(k*T/N + D*T)]).flat()))].sort((a, b) => a - b);
      const bk = this.b.bank1, fast = this.b.esl ? [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 9, 14].map(k => k/(2*PI*FESL)) : [];
      const out = { t: [], iL: Array.from({ length: N }, () => []), v1: [], vo: [], iLf: [], vc: [], on: [], cs: Array.from({ length: N }, () => []), ic: bk.map(() => []) }, kf = N + this.n1; let x = this.x0;
      // Optional output branches for the scope. Read C dv/dt from the same
      // propagated state as vOUT. No new states or integration steps are needed.
      const filter = withFilterCurrents && this.b.bank2;
      if (filter) { out.icf = []; if (filter.length > 1) out.idamp = []; }
      for (let i = 0; i + 1 < cuts.length; i++) {
        const a = cuts[i], dur = cuts[i + 1] - a; if (dur < 1e-9*T) continue;
        const M = put(zeros(n + 1, n + 1), this.A, 0, 0), q = Math.max(4, Math.round(npts*dur/T)); let drive = this.c;
        for (let k = 0; k < N; k++) if (w(a + dur/2 - k*T/N) < D*T) drive = lin(drive, this.bVs[k]);
        for (let j = 0; j < n; j++) M.set(j, n, drive[j]);
        const E = expm(M, dur/q), y0 = cat(x, [1]), offs = Array.from({ length: q + 1 }, (_, j) => [dur*j/q, j]).concat(fast.filter(t => t < dur && Math.abs(t/(dur/q) - Math.round(t/(dur/q))) > 1e-6).map(t => [t, -1])).sort((u, v) => u[0] - v[0]); let y = y0;
        for (const [off, j] of offs) {
          const z = (j < 0 ? mv(expm(M, off), y0) : y).slice(0, n); out.t.push(a + off);
          bk.forEach(([cap], k) => { let d = drive[N + k]; for (let i = 0; i < n; i++) d += this.A.get(N + k, i)*z[i]; out.ic[k].push(cap*d); });
          if (filter) filter.forEach(([C], k) => {
            if (k > 1) return;
            const row = kf + 1 + k;
            const current = C * (drive[row] + dot(this.A.row(row), z));
            (k ? out.idamp : out.icf).push(current);
          });
          for (let k = 0; k < N; k++) { out.iL[k].push(z[k]); out.cs[k].push(dot(this.shown[k], z)); }
          out.v1.push(dot(this.C1, z) + this.vdc[0]); out.vo.push(dot(this.Co, z) + this.vdc[1]); if (has(this.b.Lf)) out.iLf.push(z[kf]); out.vc.push(this.vrow ? dot(this.vrow, z) + this.Dc*this.vref : this.Vc);
          out.on.push(w(a + dur/2) < D*T ? 1 : 0);
          if (j >= 0) y = mv(E, y);
        }
        const last = mv(expm(M, dur), cat(x, [1])); x = last.slice(0, n);
      }
      return out;
    }
    /* Ripple at the operating point, V peak to peak: [of the first output capacitor's voltage, of the load voltage]. */
    outputRipple(npts) { const w = this.wave(npts || 240), pp = v => Math.max(...v) - Math.min(...v); return [pp(w.v1), pp(w.vo)]; }
    /* Mean inductor current of every phase and the peak-to-peak ripple of their sum. */
    currents() {
      const w = this.wave(240), mean = w.iL.map(v => { let a = 0; for (let i = 1; i < v.length; i++) a += 0.5*(v[i] + v[i - 1])*(w.t[i] - w.t[i - 1]); return a/this.T; }), tot = w.t.map((_, i) => w.iL.reduce((a, v) => a + v[i], 0));
      return [mean, Math.max(...tot) - Math.min(...tot)];
    }
  }

  P.mod = (a, b) => { const r = a % b; return r < 0 ? r + b : r; };
  Object.assign(P, { arr, said, has, need, nonneg, given, finite, part, one, take, stage2, blank, command, setQp, undamped, bank, Ybank, Zload, rippleBank, branches, slowOf, shuntOf, FESL, pair, behind, feeds, firstOf, beyond, znet, outlet, Buck, BuckExact, outFilter, modeOf, powerDevices: power,
    triangle, packet, packets, oneLine, pocket, refined, noRefined, network, reals });
});

