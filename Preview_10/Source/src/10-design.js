
/* design.js - the recipes of the book as first designs. A design is {kind, spec, own}: the converter, its requirements, and
   the values that its user has set. Every other value comes from the recipe of the converter's chapter, in the order of its
   steps. build() makes the converter and its compensator from the values, for any input voltage and load. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { has, e12, e6up, e12up, e96, sig, sigDown, SYM } = P, PI = Math.PI;
  const err = text => { throw new Error(text); };

  // ---------------------------------------------------------------- rules that several chapters share
  const kappa = D => PI*PI/4*(D*D + (1 - D)*(1 - D));                       // Eq. (14.x): the sampling factor
  function kappaN(D, N) { const m = Math.floor(N*D + 1e-12); return PI*PI/(4*N*N*Math.sin(PI/(2*N))**2) - PI*PI/2*(D - m/N)*((m + 1)/N - D); }          // for N interleaved phases
  const cancel = (D, N) => { const m = Math.floor(N*D + 1e-12); return N*(D - m/N)*((m + 1)/N - D)/(D*(1 - D)); };                                        // K_N: ripple of the sum over that of one phase
  /* Ripple voltage of a capacitor with ESR that takes a triangular current, over the ripple with the ESR alone (Section 11.1). */
  function rippleBuck(dI, D, T, C, Rc) { const u = Rc*C/T, p = x => Math.max(x, 0)**2; return dI*T/C*(u + p(D/2 - u)/(2*D) + p((1 - D)/2 - u)/(2*(1 - D))); }
  /* Whole turns for a turns ratio nt: [primary, secondary], the ratio at the wanted value or a little above. own: what the user
     has fixed of the two, {Np, Ns}; the other one then follows from it, however far off the ratio comes out. */
  const SHORT = 0.985;                             // the ratio may be this much too low
  function turns(nt, own) {
    own = own || {}; if (!(nt > 0) || !isFinite(nt)) return [NaN, NaN];
    if (has(own.Np)) return [own.Np, Math.max(1, Math.ceil(SHORT*nt*own.Np - 1e-9))];
    if (has(own.Ns)) return [Math.max(1, Math.floor(own.Ns/(SHORT*nt) + 1e-9)), own.Ns];
    let best = [Infinity, 1, 1];
    for (let p = 8; p <= 16; p++) for (let s = 1; s <= 200; s++) { const r = s/p/nt; if (r < SHORT) continue; if (r > 1.25) break; const cost = r - 1 + 0.004*p; if (cost < best[0]) best = [cost, p, s]; }
    if (best[0] < Infinity) return best.slice(1);
    return nt < 1 ? [Math.floor(1/(SHORT*nt) + 1e-9), 1] : [1, Math.ceil(SHORT*nt - 1e-9)];        // a ratio beyond what 8 to 16 primary turns can do: one turn on one side
  }
  /* The least capacitance at which fun(C), which falls with C, is no more than the limit; Infinity if 0.1 F does not do it. */
  function least(fun, limit) { let a = Math.log(1e-9), b = Math.log(0.1); if (!(fun(0.1) <= limit)) return Infinity; for (let i = 0; i < 60; i++) { const m = 0.5*(a + b); if (fun(Math.exp(m)) <= limit) b = m; else a = m; } return Math.exp(b); }
  /* Gain of the compensator for a crossover at fx: the integrator's wI for a zero wz and a pole wp (Eq. 10.x). */
  function gainFor(c, fx, wz, wp) { const s = P.jw(fx), g = P.pocket(c, s)[0].abs(); return s.abs()*s.div(wp).add(1).abs()/s.div(wz).add(1).abs()/g; }
  /* Constants of the plant written by hand: dc gain, pole, zero, right-half-plane zero (rad/s), double pole and its Q. */
  function plant(c) {
    c = c.twin || c; const fol = c.follow ? P.settling(c, P.cx(0, 1e-3)) : null, d0 = fol ? fol[0].re : 1, m0 = fol ? fol[1].re : 0, r0 = c.ramped ? c.ramped[1] - c.ramped[0] : 0;       // a network behind the current follows a slow change in full
    const N = c.N || 1, Ts = c.Ts, out = { wn: PI/Ts, Qp: c.Qp, td: c.td, wrz: isFinite(c.wrz) ? c.wrz : null };
    const caps = c.bank1 ? c.bank1.concat(c.bank2 || []) : [[c.C, c.Rc]], C = caps.reduce((a, q) => a + q[0], 0), Rc = c.bank1 ? c.bank1.reduce((a, q) => a + q[0]*q[1], 0)/c.bank1.reduce((a, q) => a + q[0], 0) : c.Rc;
    out.C = C; out.wz = Rc > 0 ? 1/((c.bank1 ? c.bank1.reduce((a, q) => a + q[0], 0) : c.C)*Rc) : Infinity;
    if (c instanceof P.Boost || c instanceof P.Flyback || !c.ccm) { out.K = c.Kdc; out.wp = c.wp; if (!c.ccm) { out.wn = null; out.td = c.tlag; } }
    else if (c instanceof P.Flybuck) { out.K = c.Kdc; const g = 1/c.R + c.inv_Rx, C2 = c.n*c.n*c.C2; out.wp = g/(c.C + C2); out.C = c.C + C2; }
    else {
      let Rs = c.Rs || c.Ri/N, Rx; const Rl = c.Rdc || c.R;       // what loads the stage at dc: the load, with the second inductor's resistance in series
      if (c instanceof P.ActiveClamp) { out.Rx = c.Rx; out.K = 1/((1/Rl + 1/c.Rx)*Rs)*c.Kinf*c.R/Rl; out.wp = (1/Rl + 1/c.Rx)/C; out.K0 = c.Kdc; }
      else {
        if (c instanceof P.PushPull) { Rx = c.Rx; out.K = c.Kdc; if (c.doubler) out.wn = PI/c.TL; }
        else { const L = c.L/N, th = (c.td + (c.tf || 0))/Ts; Rx = 1/(Ts/L*(c.mcDp - 0.5 + th + m0) + r0); out.K = 1/(Rs*((d0 + (c.eps || 0))/(c.R + (has(c.Lf) ? c.RLf : 0)) + 1/Rx)); if (has(c.Lf)) out.K *= c.R/(c.R + c.RLf); }
        out.Rx = Rx; const dLoss = d0 + (c instanceof P.Buck ? c.eps : 0); out.wp = (1/c.R + 1/(Rx*dLoss))/C;
        out.wp /= 1 + Rc*(1/c.R + 1/(Rx*dLoss))*(has(c.Lf) ? 0 : 1);
      }
    }
    return out;
  }
  /* Models for the ladder, from the simplest on. Each gives [Gvc, Gvg, Zo] at s (null where the model says nothing). */
  function ideal(c, s) {                           // the inductor as an ideal current source: no ripple, no ramp, no sampling
    if (has(c.Lf) && c.Znet) { const Zn = c.Znet(s); return P.beyond(c, Zn, "load", source(c, s, Zn[0])); }
    return source(c, s, P.Zload(c.R, c.C, c.Rc, s, c.Lesl));
  }
  function source(c, s, Z) {                       // the same, feeding the impedance Z
    const one = P.cx(1);
    if (c instanceof P.Boost) { const Dp = 1 - c.D, V = c.Vap, G = Dp*c.IL/V, N = one.mul(Dp).sub(s.mul(c.L*c.IL/V)), d = Z.mul(G).add(1); return [Z.mul(N).div(d.mul(c.Ri)), Z.mul(c.ag*c.IL/V).div(d), Z.div(d)]; }
    if (c instanceof P.Flyback) {
      if (!c.ccm) { const d = Z.mul(c.Gp0).add(1); return [Z.mul(c.kpk0*c.gvc).div(d), Z.mul(c.kpk0*c.gpk + c.avg).div(d), Z.div(d)]; }
      const Dp = c.Dp, V = c.Vap, G = Dp*c.IL/V, N = one.mul(Dp).sub(s.mul(c.L*c.IL/V)), d = Z.mul(G).add(1); return [Z.mul(N).div(d.mul(c.n*c.Ri)), Z.mul(c.n*c.De*c.IL/V).div(d), Z.div(d)];
    }
    if (!c.ccm) { const d = Z.mul(c.Gp).add(1); return [Z.mul(c.kpk*c.gvc).div(d), Z.mul(c.geq).div(d), Z.div(d)]; }
    const N = c instanceof P.PushPull ? c.N : 1, Rs = c.Rs || (c.Ri/(c.N || 1));
    if (c instanceof P.Flybuck) { const Y = P.Zload(c.R, c.C, c.Rc, s).inv().add(P.Zload(c.R2, c.C2, c.Rc2, s).inv().mul(c.n*c.n)); return [Y.inv().div(c.Ri), P.cx(0), Y.inv()]; }
    return [Z.mul(N/Rs), P.cx(0), Z];
  }
  function factored(c, s) {                        // the hand formula: K (1 + s/wz)(1 - s/wrz)/(1 + s/wp) Fh(s) e^(-s td)
    const p = plant(c), one = P.cx(1); let g = one.mul(p.K);
    if (isFinite(p.wz)) g = g.mul(s.div(p.wz).add(1));
    if (p.wrz) g = g.mul(s.div(-p.wrz).add(1));
    g = g.div(s.div(p.wp).add(1));
    if (p.wn) g = g.div(s.mul(s).div(p.wn*p.wn).add(s.div(p.wn*p.Qp)).add(1));
    return g.mul(P.cexp(s.mul(-(p.td || 0))));
  }

  // ---------------------------------------------------------------- the recipe as a sequence of values
  class Recipe {
    constructor(d) { this.d = d; this.v = {}; this.auto = {}; this.keys = []; this.notes = []; this.real = d.lib ? P.realOf(d) : null; }       // real: the chips that the design is built with (real.js)
    q(key, x) { this.v[key] = x; return x; }       // a value that follows from others
    p(key, make) {                                 // a value that the user may set: the recipe's own, unless he has
      const z = this.real, x = this.d.own[key], o = z && has(x) && !z.takes(key, x) ? undefined : x, how = z && z.given[key] || make; let a;       // a chip may give the value in the place of the recipe, and refuse another one
      try { a = how(this.v); } catch (e) { a = NaN; if (!has(o)) this.why = this.why || e.message; }
      this.auto[key] = z && z.auto[key] ? z.auto[key](a, this) : a; if (!this.keys.includes(key)) this.keys.push(key);
      return this.q(key, z && z.fit[key] ? z.fit[key](has(o) ? o : a, this) : has(o) ? o : a);                   // and what a part makes is what that part gives
    }
  }
  const SPEC = ["Vg1", "Vg2", "Vo", "Io", "Iom", "Fs", "dI", "dV", "dR"];
  function begin(r) {
    const s = r.d.spec;
    for (const k of SPEC) { if (!(s[k] >= 0) || !isFinite(s[k])) err(SYM[k][2] + " is missing"); r.q(k, s[k]); }
    for (const k of SPEC) if (k !== "Iom" && !(s[k] > 0)) err(SYM[k][2] + " has to be above zero");
    if (s.Vg1 > s.Vg2) err("The lowest input voltage is above the highest one");
    if (s.Iom > s.Io) err("The smallest load is above the largest one");
    if (r.d.kind !== "flybuck" && s.dV <= s.dR/2) err("The dip allowed at the load step has to be larger than half the ripple, which is a part of it");
    if (r.real) r.real.before(r);
    else for (const k of ["Rdv", "tx", "RLLg", "tLL"]) if (has(r.d.own[k])) r.q(k, r.d.own[k]);        // a unit of a design with real chips (unit, below) keeps what they made of its feedback
    r.q("Ts", 1/r.v.Fs); r.q("R", r.v.Vo/s.Io);
    r.p("cpl", () => 0); r.p("td", v => sig(Math.min(100e-9, 0.01*v.Ts), 1)); r.p("tb", v => sig(3*v.td, 2));
  }
  /* Capacitance and ESR go together: a type of capacitor has a product of the two, tc, so that more capacitance is less ESR. But
     an ESR that the user gives alone stays what it is, however large the capacitor (v.esr is true then). The capacitance is the
     largest of three: for the load step, for the ripple and behind a slow inductor. size(tc, Rc) gives them, for a type (Rc null)
     or for a given ESR; one that no capacitance fulfills is infinite. The recipe then goes on with that of the type, and the
     checks say what is wrong. With pieces of one capacitor (bank.js) the product is that of the piece, and only whole pieces add up; and there have to be
     so many that each can take its part of the ripple current. rms(): the largest one of all together, by hand. */
  function sized(r, type, size, rms) { sized0(r, type, size, rms); if (lists(r.d.kind)) beside(r); }
  /* The converters whose models take a list of output capacitors: these can have an inductance in series with them and ceramic capacitors beside them. */
  const lists = kind => ["buck", "forward1", "forward2"].includes(kind);
  /* What stands in series with the output capacitors, and ceramic capacitors beside them. Lone: the inductance in series with one piece of a bank, out of the library or
     your own; Lesl: that of all together. ncer ceramic capacitors of Ccer1 (at the voltage that they work at), Rcer1 and Lcer1 each make Ccer, Rcer and Lcer. */
  function beside(r) {
    const v = r.v, part = P.capacitorOf ? P.capacitorOf(v) : null;
    if (v.bank) { r.p("Lone", () => part ? P.LIBRARY.series[part.series].esl || 0 : 0); r.p("Lesl", () => v.Lone/v.nC); } else r.p("Lesl", () => 0);       // (the pads and vias of a board add to what the data sheet shows)
    r.p("ncer", () => 0);
    if (v.ncer > 0) { r.p("Ccer1", () => 22e-6); r.p("Rcer1", () => 3e-3); r.p("Lcer1", () => 0.5e-9); r.p("Ccer", () => v.ncer*v.Ccer1); r.p("Rcer", () => v.Rcer1/v.ncer); r.p("Lcer", () => v.Lcer1/v.ncer); }
    r.p("tI", () => v.Lesl > 0 || v.Lcer > 0 ? 1e-6 : 0);       // a load that steps at once would make a spike without end in an inductance: it takes some time
    if (v.Lesl > 0) r.q("fesl", v.Rc/(2*PI*v.Lesl));
    if (v.ncer > 0 && v.Lesl + v.Lcer > 0) { const Cs = v.C*v.Ccer/(v.C + v.Ccer), Ls = v.Lesl + v.Lcer; r.q("fres", 1/(2*PI*Math.sqrt(Ls*Cs))); r.q("Qres", v.Rc + v.Rcer > 0 ? Math.sqrt(Ls/Cs)/(v.Rc + v.Rcer) : Infinity); }
  }
  /* The capacitors of a design with what stands beside them as [[C, ESR, ESL], ...], or null if it is one capacitance with its ESR as in the book. */
  const bankFor = v => { const q = caps(v); return has(q.Lesl) || Array.isArray(q.C) ? P.bank(q.C, q.Rc, q.Lesl) : null; };
  /* The output capacitors of a design as the models take them: one capacitance and one ESR as in the book, or lists with the ceramic ones and the inductances. */
  const caps = v => { const cer = v.ncer > 0 && v.Ccer > 0, L0 = v.Lesl || 0, L1 = cer ? v.Lcer || 0 : 0; return Object.assign(cer ? { C: [v.C, v.Ccer], Rc: [v.Rc, v.Rcer] } : { C: v.C, Rc: v.Rc }, L0 > 0 || L1 > 0 ? { Lesl: cer ? [L0, L1] : L0 } : {}); };
  function sized0(r, type, size, rms) {
    const most = q => Math.max(...q.map(y => y || 0)), bank = P.bankOf && P.bankOf(r.d); r.need = tc => most(size(tc, null));
    if (bank) {
      if (bank.part) { r.q("Cone", bank.part.C); r.q("Rone", bank.part.R); } else { r.p("Cone", () => 220e-6); r.p("Rone", () => 6e-3); }
      const v = r.v, want = size(r.q("tc", v.Cone*v.Rone), null); r.q("bank", bank.id || "own"); r.q("esr", false); ["Cstep", "Cripple", "Cslew"].forEach((k, i) => r.q(k, want[i] || 0));
      r.q("Cneed", most(want)); r.p("Tmax", () => 85); r.q("Icr", rms ? rms() : 0); r.q("Ione", bank.part ? P.rippleOf(bank.part, v.Tmax) : Infinity); r.p("nC", () => Math.max(1, Math.ceil(v.Cneed/v.Cone - 1e-6), Math.ceil(v.Icr/v.Ione - 1e-6))); r.q("C", v.nC*v.Cone); r.q("Rc", v.Rone/v.nC); r.q("Cbk", v.C); r.q("Rbk", v.Rc); r.q("fesr", v.tc > 0 ? 1/(2*PI*v.tc) : Infinity); return;
    }
    const own = r.d.own, alone = has(own.Rc) && !has(own.C); r.p("tc", v => has(own.C) && has(own.Rc) ? own.C*own.Rc : type(v)); r.q("esr", alone);
    const byType = size(r.v.tc, null), want = alone ? size(r.v.tc, own.Rc) : byType; ["Cstep", "Cripple", "Cslew"].forEach((k, i) => r.q(k, want[i] || 0));
    r.p("C", () => { const x = Math.max(...want.map(y => y || 0)); return e6up(isFinite(x) ? x : Math.max(...byType.map(y => y || 0))); }); r.p("Rc", v => sigDown(v.tc/v.C, 2));
  }
  /* Output capacitor for a source that feeds it all the time (buck family): the load step and the ripple (Section 11.1).
     ripple(C, Rc): the ripple voltage at the input voltage where it is largest. */
  function capacitor(r, ripple, rms) {
    sized(r, v => sig(Math.min(4e-6, 0.5/(2*PI*v.fx)), 2), (tc, Rc) => {        // a type that suits the crossover
      const { dI, dV, dR, fx, sup, need } = r.v, V = dV - dR/2, z = V/dI, w = 2*PI*fx, dR1 = r.v.two ? dR/r.v.att : dR, slow = sup > 0 && sup < need;      // a second stage attenuates the ripple of the first; an inductor that is slower than the loop: Section 18.7
      r.q("Zdip", z);
      if (Rc === null) return [Math.sqrt(1/(w*w) + tc*tc)/z, ripple(1, tc)/dR1, slow ? (dI*dI/(2*sup) + 0.5*sup*tc*tc)/V : 0];
      return [Rc < z ? 1/(w*Math.sqrt(z*z - Rc*Rc)) : Infinity, least(C => ripple(C, Rc), dR1), !slow ? 0 : Rc*dI < V ? (Rc > 0 ? (V - Math.sqrt(V*V - Rc*Rc*dI*dI))/(sup*Rc*Rc) : dI*dI/(2*sup*V)) : Infinity];
    }, rms);
    r.rippleFor = (C, Rc, Lesl) => ripple(C, Rc, lists(r.d.kind) ? bankFor({ ...r.v, C, Rc, Lesl }) : null);
    const bk = lists(r.d.kind) ? bankFor(r.v) : null;
    r.q("vrip", bk ? ripple(r.v.C, r.v.Rc, bk) : ripple(r.v.C, r.v.Rc)); r.q("vesr", ripple(10, r.v.Rc));      // and what its ESR alone would leave
  }
  /* The same behind a rectifier that feeds it in pulses: during the on-time D T it carries the load alone, and then it takes the
     whole current Ipk at once (Section 22.8). ripple(C, Rc) as above. */
  function pulsed(r, ripple, type, rms) {
    sized(r, () => type || 2.4e-6, (tc, Rc) => {
      const { dI, dV, dR, fx } = r.v, V = dV - dR/2, w = 2*PI*fx, dR1 = r.v.two ? dR/r.v.att : dR;
      return Rc === null ? [dI/(w*V), ripple(1, tc)/dR1] : [Rc*dI < V ? 1/(w*Math.sqrt((V/dI)**2 - Rc*Rc)) : Infinity, least(C => ripple(C, Rc), dR1)];
    }, rms);
    r.rippleFor = ripple;
    r.q("vrip", ripple(r.v.C, r.v.Rc)); r.q("vesr", ripple(10, r.v.Rc));      // and what its ESR alone would leave
  }
  /* ---- what stands between the current and the comparator (Chapter 27) */
  const PLACE = { switch: "switch", inductor: "inductor", winding: "inductor", low: "low" };        // the choices of "side" that are a resistor, and where it lies
  const SIDES = { buck: ["primary", "inductor", "winding", "low", "switch"], boost: ["primary", "switch", "inductor", "winding"], buckboost: ["primary", "switch", "inductor", "winding"], pushpull: ["primary", "switch", "ct"], bridge: ["primary", "switch", "ct"], psfb: ["primary", "ct"], flyback: ["primary", "switch", "ct"], flyback2: ["primary", "switch", "ct"], flybuck: ["primary", "switch"] };       // the others: all that a converter with an output inductor has
  const shunted = v => v.side in PLACE, sideOf = v => ["secondary", "inductor", "winding"].includes(v.side) ? "secondary" : "primary", tfOf = v => shunted(v) ? 0 : v.tf || 0;
  // p is a zero-based physical driver number. The solver and SIMPLIS switch
  // and coil suffixes index time slots. PWM2 is half a period behind PWM1.
  const phaseIndex = (v, p) => v?.ic === "ISL73847SEH" && 2*v.Nc === v.N ? Math.floor(p/2) + (p%2)*v.Nc : p;
  // In winding mode Rwi is the only editable copper value, including old
  // projects that stored an independent RL. All other modes keep RL.
  const inductorDcr = (kind, v) => v.side === "winding" ? (v.Rwi ?? v.RL ?? 0) : (v.RL ?? 0);
  function windingValue(r, defaultR) {
    const v = r.v;
    if (v.side === "winding") {
      const old = r.d.own.RL;
      r.q("RL", r.p("Rwi", () => old > 0 ? old : defaultR() || sig(0.01*v.Vo*(v.N || 1)/v.Io, 1)));
      P.need({ Rwi: v.Rwi });
    } else {
      r.p("RL", () => r.d.own.Rwi ?? defaultR());
      P.nonneg({ RL: v.RL });
    }
  }
  // The forward and boost models take the entire series branch in RL. The
  // buck has its own Rsense argument. A switch shunt is a signal copy only.
  const seriesPath = v => inductorDcr(null, v) + (v.side === "inductor" ? v.Rsh : 0);
  const shuntOf = v => !shunted(v) ? null : v.side === "winding" ? P.Shunt.winding(v.L, v.Rwi, v.Rfs*v.Cfs, v.fa > 0 ? v.fa : null) : new P.Shunt({ Rs: v.Rsh, Ls: v.Lsh, RC: v.Rfs*v.Cfs, fa: v.fa > 0 ? v.fa : null, place: PLACE[v.side], ke: v.side === "low" ? v.ke : 1 });
  /* The usual shunt that is not above x: 1, 1.5, 2, 3, 4, 5, 6 or 7.5 times a power of ten. */
  const shuntDown = x => { if (!(x > 0) || !isFinite(x)) return NaN; const e = Math.pow(10, Math.floor(Math.log10(x) + 1e-9)), m = x/e; return sig(e*[1, 1.5, 2, 3, 4, 5, 6, 7.5].filter(q => q <= m*(1 + 1e-9)).pop(), 2); };
  /* Its recipe (Section 27.12): 50 mV at a peak that is a quarter above that of full load, a filter that matches the inductance, an
     amplifier that settles in time. q: {Ipk: the peak of the sensed current, ton: the shortest on-time, toff: the shortest off-time}. */
  function shuntSense(r, q) {
    const v = r.v, wind = v.side === "winding", low = v.side === "low"; if (!shunted(v)) return;
    if (v.side !== "switch") r.p("tb", () => 0);                            // no edge, nothing to blank
    if (wind) { if (!has(v.Rwi)) r.p("Rwi", () => v.RL > 0 ? v.RL : sig(0.01*v.Vo*(v.N || 1)/v.Io, 1)); } else { if (!has(v.Rsh)) r.p("Rsh", () => shuntDown(1.1*0.05/(1.25*q.Ipk))); r.p("Lsh", () => sig(Math.min(3e-9, Math.max(0.2e-9, 100e-9*v.Rsh)), 1)); }
    r.q("taus", wind ? v.L/v.Rwi : v.Lsh/v.Rsh); r.p("Cfs", () => wind ? 100e-9 : 1e-9); r.p("Rfs", () => v.taus > 0 && v.Cfs > 0 ? e96(v.taus/v.Cfs) : 0); r.q("tauf", v.Rfs*v.Cfs);
    if (low) { r.p("ke", () => 1); r.p("kem", () => 0.8); }
    const t1 = low ? q.toff : q.ton - v.td; if (!(t1 > 0)) r.why = r.why || "at the highest input voltage the on-time, " + P.show(q.ton, "s") + ", is over before the comparator could act: the delay alone takes " + P.show(v.td, "s") + (r.real ? ". Take a lower switching frequency" : ". Sense the current in the off-time, at the lower switch, or take a lower switching frequency");
    r.p("fa", () => t1 > 0 ? e6up(1.25*(low ? 1.1 : 0.8)/t1) : NaN);
  }
  /* Current sense and ramp: the gain that puts the control voltage at full load at Vct, with the ramp for the wanted Q_p at
     the lowest input voltage. at(v, Vg): the converter there, or at Vg; the slopes and the ramp are proportional to Ri. What a filter
     has not settled is worst where the on-time is shortest, and a built ramp may be too flat, so with a shunt both ends count. */
  function senseAndRamp(r, at) {
    r.p("Vct", () => 1); r.p("Qpt", () => 1);
    const probe = Object.assign({}, r.v, { Ri: 1, Se: 0, C: r.v.C || 1e-4, Rc: 0, tb: 0 });
    let c = null, se = 0, vc = NaN;
    const sh = shunted(r.v), need = Vg => { const z = at(r.v.side === "low" ? Object.assign({}, probe, { ke: r.v.kem }) : probe, Vg); return z.ccm ? z.ramp(r.v.Qpt) : -Infinity; };
    if (r.v.side === "ct") {
      // A temporary burden for estimating V/A can violate the CT reset bound
      // before the actual gain has even been chosen. Preserve the normal 1
      // and 0.1 V/A trials. If both fail, include a specified smaller gain
      // and continue down in decades. The selected gain is checked below.
      const requested = r.d.own.Ri;
      const trials = [1, 0.1, ...(requested > 0 && requested < 0.1 ? [requested] : []), 0.01, 0.001, 1e-4, 1e-5, 1e-6];
      for (const trial of trials) {
        probe.Ri = trial;
        try { at(probe); break; }
        catch (e) { if (!e.message.includes("current transformer cannot reset")) break; }
      }
    }
    try { c = at(probe); se = c.ccm ? Math.max(0, c.ramp(r.v.Qpt)) : 0; if (sh) { const a = need(r.v.Vg1), b = need(r.v.Vg2); se = Math.max(0, a, b); r.q("VgR", b > a ? r.v.Vg2 : r.v.Vg1); } probe.Se = se; vc = at(probe).Vc/probe.Ri; se /= probe.Ri; } catch (e) { r.why = r.why || e.message; }
    if (vc <= 0) r.why = r.why || "at the lowest input voltage the current passes its peak within the turn-off delay, before a comparator can act. A larger inductance, a shorter delay or a lower switching frequency helps";
    r.p("Ri", v => vc > 0 ? sig(v.Vct/vc, 2) : NaN);
    r.p("Se", v => {                               // with the gain chosen: the droop of a current transformer is not proportional to it
      let x = se*v.Ri; if (v.side === "ct" && c && c.ccm) try { x = Math.max(0, at(Object.assign({}, probe, { Ri: v.Ri, Se: 0 })).ramp(v.Qpt)); } catch (e) { /* the first value stays */ }
      return x > 0 ? sig(x, 2) : 0;
    });
    if (r.v.side === "switch") {                   // the blanking has to outlast the spike that the filter leaves
      let t = 0; for (const Vg of [r.v.Vg1, r.v.Vg2]) try { t = Math.max(t, at(Object.assign({}, probe, { Ri: r.v.Ri, Se: r.v.Se }), Vg).tbmin || 0); } catch (e) { /* said elsewhere */ }
      r.q("tspk", t); r.p("tb", v => Math.max(sig(3*v.td, 2), t > 0 ? sig(1.1*t, 2) : 0));
    }
    return c;
  }
  /* The compensator from its three numbers to its parts, with an operational amplifier (op), a transconductance amplifier with
     the parts to ground (gm) or back to its inverting input (gmf), or a TL431 with an optocoupler. at: the converter for which
     the crossover is set. */
  const hasGm = v => v.amp === "gm" || v.amp === "gmf";
  /* Behind two filter stages R_h stands in series with the divider of real parts, and C_h goes around it: the fast part of the feedback, which decides about the crossover,
     then meets the divider alone, and that passes more than the direct voltage gets. By how much: 1 + R_h/(R_top + R_bot). */
  const splitGain = v => v.two && v.fb === "split" && v.amp === "gm" && has(v.Rdv) ? 1 + v.Rh/v.Rdv : 1;
  const TOO_HIGH = v => "the reference, " + P.show(v.Vref, "V") + ", lies above the output voltage of " + P.show(v.Vo, "V") + ". A divider of two resistors can only make the voltage smaller: take a controller with a lower reference";
  function compensator(r, c, wzc, wpc) {
    r.p("amp", () => "op"); r.p("kz", () => 1);
    const v = r.v;
    r.q("wzc", wzc*v.kz); r.q("wpc", wpc); try { const p = plant(c); r.q("wpr", p.wp); r.q("Kr", p.K); } catch (e) { r.why = r.why || e.message; }
    let wI = NaN; try { wI = gainFor(c, v.fx, v.wzc, v.wpc); } catch (e) { r.why = r.why || e.message; }
    r.q("wI", wI);
    if (v.amp === "opto") return opto(r, c, v.wzc);
    const g = hasGm(v);
    if (g) { r.p("gm", () => 1e-3); r.p("Vref", () => Math.min(2.5, sig(v.Vo/2, 2))); r.p("kd", () => 1); r.q("kh", splitGain(v)); r.q("Rg", v.Vo/(v.gm*v.Vref*v.kh)); }       // Rg: the input resistance that the amplifier brings along (Section 31.8)
    const fits = !g || v.Vref <= v.Vo*(1 + 1e-9); if (!fits) r.why = r.why || TOO_HIGH(v);
    if (v.amp !== "gm") r.p("R1", () => g ? sig(5*v.Rg, 1) : 10e3);
    const k = g ? 1/(v.kd*((v.amp === "gmf" ? v.R1 : 0) + v.Rg)) : 1/v.R1, Ct = k/v.wI, C2 = Ct*v.wzc/v.wpc;       // C1 + C2 = k/wI
    if (v.wzc >= v.wpc) r.why = r.why || "the zero of the compensator, " + P.show(v.wzc/(2*PI), "Hz") + ", has to lie below its pole, " + P.show(v.wpc/(2*PI), "Hz") + ". Put the zero lower, or take a capacitor with less ESR";
    r.p("R2", () => v.wzc < v.wpc && fits ? e96(1/(v.wzc*(Ct - C2))) : NaN); r.p("C1", () => e12(1/(v.wzc*v.R2)));
    r.p("C2", () => { const x = v.R2*v.C1*v.wpc - 1; if (x <= 0) r.why = r.why || "with these values of R\u2082 and C\u2081 the zero lies above the pole wanted, " + P.show(v.wpc/(2*PI), "Hz") + ", and no C\u2082 puts it there"; return x > 0 ? e12(v.C1/x) : NaN; });       // with the parts chosen: the pole is that of C1 and C2 in series
    return null;
  }
  function opto(r, c, wp) {
    const v = r.v;
    r.p("CTR", () => 1); r.p("Vdd", () => 5); r.p("Voff", () => 1.4); r.p("kd", () => 3); r.p("Rpu", () => 1e3); r.p("Coc", () => 4.2e-9); r.p("tau0", () => 1.6e-6); r.p("Ru", () => 10e3); r.p("C2", () => 0);
    r.p("C1", () => e12(1/(wp*v.Ru)));
    r.p("RLED", () => e96(P.TL431.design(c, v.fx, wp, { CTR: v.CTR, Vdd: v.Vdd, Voff: v.Voff, kd: v.kd, Rpu: v.Rpu, Co: v.Coc, tau0: v.tau0, Ru: v.Ru, C2: v.C2 }).RLED));
  }
  const dampOf = clamp => clamp ? ["Cdf", "Rdf"] : ["Cd", "Rd"];             // the damping branch of a second filter stage: C_d and R_d, but behind an active clamp, whose own branch has these names
  const behind = (v, clamp) => { const [a, b] = dampOf(clamp); return v.two && has(v.Lf) ? { Lf: v.Lf, RLf: v.RLf, Cf: [v.Cf, v[a]], Rcf: [v.Rcf, v[b]] } : null; };          // as the converters take it
  const alone = v => Object.assign({}, v, { two: false });                  // the converter without it: the compensator is designed for the first capacitor alone
  /* The dc voltage of the first capacitor, which every converter takes as its Vo. Behind a second stage it is the output voltage
     wanted only if the feedback is taken there; if the load is held, it is higher by the drop of the second inductor. */
  /* With a load line the output sinks with its current: at the load R it stands at this voltage. */
  const sunk = (v, R) => v.RLLg > 0 ? v.Vo/(1 + v.RLLg/R) : v.Vo;
  const held = (v, R) => v.two && has(v.Lf) && (v.fb !== "first" || v.amp === "opto") ? sunk(v, R)*(1 + (v.RLf || 0)/R) : sunk(v, R);
  /* A compensator behind a delay t, which is written as an all-pass: (1 - s t/2)/(1 + s t/2) has its phase up to a third of 1/t, and leaves the gain alone. */
  const later = (comp, t) => { if (!(t > 0)) return comp; const mul = (a, [p, q]) => { const r = new Array(a.length + 1).fill(0); a.forEach((x, i) => { r[i] += x*p; r[i + 1] += x*q; }); return r; }, [n, d] = comp.map(x => Array.from(x)); return [mul(n, [-t/2, 1]), mul(d, [t/2, 1])]; };
  const betaOf = v => v.Vref/v.Vo*(has(v.Lf) ? splitGain(v) : 1);         // what the divider passes to a transconductance amplifier
  function amplifier(v, c) {                       // [compensator, sensing] of the values v
    if (v.amp === "opto") { const t = new P.TL431(c, { RLED: v.RLED, C1: v.C1, Ru: v.Ru, CTR: v.CTR, Rpu: v.Rpu, Co: v.Coc, tau0: v.tau0, Vdd: v.Vdd, Voff: v.Voff, kd: v.kd, C2: v.C2 }); return [t.comp, has(v.Lf) ? t.sense : null, t]; }
    const two0 = has(v.Lf), p = { R2: v.R2, C1: v.C1, C2: v.C2 }; if (hasGm(v) && v.Vref > v.Vo*(1 + 1e-9)) err(TOO_HIGH(v)); if (hasGm(v)) { p.gm = v.gm; p.beta = betaOf(v); p.kd = v.kd; } if (v.amp !== "gm") p.R1 = v.R1;
    const two = two0 && v.fb && v.fb !== "load";
    return [later(P.parts2(p), v.tx), two ? (v.fb === "first" ? "first" : ["split", v.Rh*v.Ch, 1 + v.Rh/(v.amp === "gm" ? v.Rdv || 10e3 : v.R1)]) : null, null];
  }
  /* The crossover for a converter whose loop is that of a buck converter: 0.15 Fs/(kappa Qp) is the limit for 10 dB. */
  function crossoverBuck(r, cs, want, of) {
    let lim = Infinity; for (const c of cs) if (c && c.ccm && c.Qp > 0) lim = Math.min(lim, of(c));
    const on = cs.filter(c => c); if (lim === Infinity && on.length) { r.v.nolim = on.some(c => c.ccm) ? "unstable" : "stops"; if (r.v.nolim === "stops") lim = r.v.Fs/10; }       // no ramp, or a current that stops at full load too: Section 26.9
    r.q("flim", lim); r.p("fx", v => sig(Math.min(want*v.Fs, 0.8*v.flim), 2));
  }
  /* A second filter stage behind a finished design (Sections 16.8 and 24.13). I1: the fundamental of the current that the power
     stage delivers, its peak, and F its frequency; clamp: the converter has an active clamp. */
  function stages(r) { r.p("two", () => false); if (r.v.two) r.p("att", () => 0.1); }
  function secondStage(r, I1, F, clamp) {
    if (!r.v.two) return;
    const v = r.v, [kC, kR] = dampOf(clamp);
    r.q("ff", v.Fs*Math.sqrt(v.att/(1 + v.att)));
    r.p("Cf", () => e6up(v.C/4)); r.p("Rcf", () => 5e-3); r.p("Lf", () => e12(1/((2*PI*v.ff)**2*v.Cf))); r.p("RLf", () => sig(0.003*v.R, 2));
    const Cs = v.C*v.Cf/(v.C + v.Cf); r.q("Cs", Cs); r.q("fr", 1/(2*PI*Math.sqrt(v.Lf*Cs))); r.q("Zr", Math.sqrt(v.Lf/Cs));
    r.p(kC, () => e6up(2.5*Cs)); r.q("CtC", (v.C + v.Cf + v[kC])/v.C); r.q("fxE", v.fx/v.CtC); const n = v[kC]/Cs; r.p(kR, () => sig(v.Zr*Math.sqrt((2 + n)*(4 + 3*n)/(2*n*n*(4 + n))), 2));
    r.p("fb", () => "split"); r.p("Rh", () => 1e3);
    const net = { R: v.R, Lf: v.Lf, RLf: v.RLf, bank1: bankFor(v) || [[v.C, v.Rc, 0]], bank2: [[v.Cf, v.Rcf, 0], [v[kC], v[kR], 0]] };
    r.q("Qr", 1/((v.Rc + v.RLf + v.Rcf)/v.Zr + v.Zr/v.R*(v.C/(v.C + v.Cf))**2));                                    // of the two capacitors, without the damping branch
    r.q("high", Math.max(...P.logspace(v.ff/4, v.Fs/2, 160).map(f => { const s = P.jw(f); return P.znet(net, s)[0].mul(P.Ybank(net.bank1, s)).abs(); })));        // with it: the impedance that the first capacitor shows, over its own
    r.q("I1f", I1); r.q("Z21", P.znet(net, P.jw(F))[1].abs()); r.q("vo2", 2*v.I1f*v.Z21);
    if (v.fb === "split") {                        // R_h C_h: three times Q_f/w_f of the voltage from the first to the second node
      const g = f => { const Z = P.znet(net, P.jw(f)); return Z[1].div(Z[0]).abs(); };
      const f = P.logspace(v.ff/20, v.ff*5, 200); let k = 0; f.forEach((x, i) => { if (g(x) > g(f[k])) k = i; });
      r.q("Qf", Math.max(g(f[k]), 1)); r.q("fpk", f[k]); r.p("Ch", () => e12up(3*v.Qf/(2*PI*v.fpk)/v.Rh*1.5));
    }
  }
  const ripple1 = (dI, D) => dI*Math.sin(PI*D)/(PI*PI*D*(1 - D));           // Eq. (16.3): the fundamental of a triangular current
  const pulse1 = (IL, D) => 2/PI*IL*Math.sin(PI*D);                         // and of a current that is chopped (Section 24.13)
  const packet1 = (Io, Ds) => { const x = PI*Ds; return 2*Io*Math.sqrt(x*x + Math.sin(x)**2 - x*Math.sin(2*x))/(x*x); };       // and of a triangle that ends at zero
  const loadPoints = v => [[v.Vg1, v.Io], [v.Vg1, v.Iom], [v.Vg2, v.Io], [v.Vg2, v.Iom]].filter(q => q[1] > 0 || q[1] === 0);
  const load = (v, pt) => { const I = pt.Io > 0 ? pt.Io : 0; return I > 0 ? Math.max(v.Vo - (v.RLLg > 0 ? v.RLLg*I : 0), 1e-3*v.Vo)/I : 1e6; };       // the resistor that draws this current, from an output that a load line lets sink

  // ---------------------------------------------------------------- the converters
  const KIND = {};

  /* ---- buck, with N phases and a second stage */
  KIND.buck = {
    name: "Buck converter", short: "Buck", ch: 11, text: "Output below the input. Nothing stands in the way of the loop.", recipe: ["sec:sizing", "sec:recipe"], example: "sec:example11", sheet: "sec:sheet11",
    spec: { Vg1: 9, Vg2: 14, Vo: 5, Io: 5, Iom: 0.5, Fs: 200e3, dI: 2.5, dV: 0.15, dR: 0.03 },
    make(v, pt) {
      const R = load(v, pt), c = Object.assign({ Vg: pt.Vg, Vo: held(v, R), L: v.L, RL: inductorDcr("buck", v), Rsense: v.side === "inductor" ? v.Rsh : 0, R, Fs: v.Fs, Ri: v.Ri, Se: v.Se, td: v.td, tb: v.tb, phases: v.N, diode: v.N === 1 && v.rect === "diode", Dmax: v.Dmax, shunt: shuntOf(v) }, caps(v));
      return new P.Buck(Object.assign(c, behind(v)));
    },
    run(r) {
      begin(r); const v = r.v;
      if (v.Vo >= v.Vg1) err("A buck converter needs its output below the lowest input voltage: take a boost, a buck-boost or a converter with a transformer");
      r.p("N", () => 1); r.p("rect", () => "sr"); r.p("Dmax", () => 0.95);
      r.p("side", () => "primary");
      windingValue(r, () => 0);
      r.p("rip", () => v.N > 1 ? 0.4 : 0.3); r.q("dIw", v.rip*v.Io/v.N);
      // An automatic shunt is chosen from the initial peak. Re-evaluate the sizing point with its actual drop.
      function sizeBuck(rs) {
        const u = v.Vo + (v.RL + rs)*v.Io/v.N;
        if (u >= v.Vg1) err("The lowest input voltage cannot support the requested load and the buck series resistance");
        r.q("D1", u/v.Vg1); r.q("D2", u/v.Vg2); r.q("Dp1", 1 - v.D1); r.q("Dp2", 1 - v.D2);
        r.p("L", () => e12(u*v.Dp2*v.Ts/v.dIw)); r.q("dIL", u*v.Dp2*v.Ts/v.L); r.q("dIL1", u*v.Dp1*v.Ts/v.L); r.q("Ipk", v.Io/v.N + v.dIL/2);
        return u;
      }
      let u = sizeBuck(v.side === "inductor" ? (r.d.own.Rsh || 0) : 0);
      if (v.side === "inductor") {
        r.p("Rsh", () => shuntDown(1.1*0.05/(1.25*v.Ipk)));
        u = sizeBuck(v.Rsh);
      }
      shuntSense(r, { Ipk: v.Ipk, ton: v.D2*v.Ts, toff: v.Dp1*v.Ts });
      const at = (x, Vg) => this.make(Object.assign({}, x, { two: false, rect: "sr" }), { Vg: Vg || x.Vg1, Io: x.Io });
      senseAndRamp(r, at);
      const pr = Object.assign({}, v, { C: 1e-4, Rc: 0, two: false, tb: 0, Dmax: 1 }), mk = (x, pt) => { try { return this.make(x, pt); } catch (e) { r.why = r.why || e.message; return null; } }, c1 = mk(pr, { Vg: v.Vg1, Io: v.Io }), c2 = mk(pr, { Vg: v.Vg2, Io: v.Io });
      crossoverBuck(r, [c1, c2], v.N > 1 ? 0.125 : 0.1, c => 0.15*v.Fs/((v.N > 1 ? kappaN(c.D, v.N) : kappa(c.D))*c.Qp));
      const { N, Ts } = v, sum = D => { const x = N > 1 ? P.mod(N*D, 1) : D; return [cancel(D, N)*u*(1 - D)*Ts/v.L, Math.min(Math.max(x, 1e-9), 1 - 1e-9)]; };       // the ripple of all phases together, and the part of T/N in which it rises
      const worst = f => { if (N === 1) return v.D2; const D = P.linspace(v.D2, v.D1, 1201); return D.reduce((a, b) => f(b) > f(a) ? b : a); };                                      // with N phases it vanishes at some duty cycles, and between them it does not
      const volts = (D, C, Rc, bk) => { const [dI, x] = sum(D); return bk ? P.rippleBank(dI, x, Ts/N, bk)[0] : rippleBuck(dI, x, Ts/N, C, Rc); }, base = D => N > 1 ? u*Ts*Math.sin(PI*N*D)/(PI*PI*N*D*v.L) : ripple1(v.dIL, D);
      r.q("dIs", sum(worst(D => sum(D)[0]))[0]); r.q("sup", N*(Math.min(v.Dmax + v.td/Ts, 1)*v.Vg1 - u)/v.L); r.q("sdn", N*u/v.L); r.q("need", 2*PI*v.fx*v.dI); stages(r);
      capacitor(r, (C, Rc, bk) => volts(worst(D => volts(D, C, Rc)), C, Rc, bk), () => v.dIs/Math.sqrt(12)); r.q("Vrip", u/worst(D => volts(D, v.C, v.Rc)));        // (with inductances and ceramic capacitors: at the duty cycle where the capacitance and its ESR alone have their largest ripple)
      secondStage(r, Math.abs(base(worst(D => Math.abs(base(D))))), N*v.Fs);
      const c = mk(Object.assign({}, v, { two: false, rect: "sr", Dmax: 1 }), { Vg: v.Vg1, Io: v.Io }), p = c ? plant(c) : { wp: NaN, wz: NaN, wn: NaN };
      compensator(r, c, p.wp, Math.min(p.wz, p.wn));
    }
  };

  /* ---- forward converters */
  function sizeForwardWinding(r) {
    const v = r.v;
    r.p("rip", () => 0.3);
    // Same initial current estimate as behindCore(). The selected shunt
    // contributes to headroom, inductor sizing and the subsequent solve.
    if (v.side === "inductor") r.p("Rsh", () => shuntDown(1.1*0.05/(1.25*v.Io*(1 + v.rip/2))));
    r.q("Voff0", v.Vo + v.VF + (v.rF + seriesPath(v))*v.Io);
    enough(r, 1);
    r.q("dIw", v.rip*v.Io);
  }
  function forwardRun(r, two) {
    begin(r); const v = r.v;
    if (!two) r.p("nr", () => 1);
    r.p("rect", () => "diode"); r.p("Dmax", () => two ? 0.48 : Math.floor(100*(1/(1 + v.nr) - 0.02))/100);
    r.p("VF", () => v.rect === "sr" ? 0 : 0.5); r.q("nt", (v.Vo + v.VF + 0.08*v.Vo)/((v.rect === "sr" ? 0.74 : 0.8)*v.Dmax*v.Vg1));
    transformerTurns(r); parasitics(r);
    sizeForwardWinding(r);
    r.p("L", () => e12(v.Voff0*(1 - v.Voff0/(v.n*v.Vg2))*v.Ts/v.dIw));
    primary(r, 0.8*v.Dmax);
    const kind = two ? KIND.forward2 : KIND.forward1, lo = (x, Vg) => kind.make(x, { Vg: Vg || x.Vg1, Io: x.Io });
    r.p("tf", () => 0); r.p("Vsd", () => 2); r.p("rsd", () => 0.02); r.p("tsr", () => v.rect === "sr" ? 20e-9 : 0);
    if (v.side === "ct") transformerSense(r, v.n*v.Io); shuntSense(r, behindCore(v));
    r.q("Vsf", two ? v.Vg2 : v.Vg2*(1 + 1/v.nr));  // while the core resets, the reset winding holds V_g, and the primary N_p/N_r of it
    const c1 = senseAndRamp(r, lo); afterRamp(r, kind, c1);
  }
  /* Does the secondary give more than the output needs, with its drops? */
  function enough(r, k) { const v = r.v; if (v.n*v.Vg1 <= k*v.Voff0) r.why = r.why || "at the lowest input voltage the secondary gives " + P.show(v.n*v.Vg1, "V") + ", and the output with its drops needs more than " + P.show(k*v.Voff0, "V") + ": more turns on the secondary, or smaller drops"; }
  function transformerTurns(r) { const own = r.d.own; r.p("Np", v => turns(v.nt, { Ns: own.Ns })[0]); r.p("Ns", v => turns(v.nt, { Np: v.Np })[1]); r.q("n", r.v.Ns/r.v.Np); }
  function parasitics(r, k) {                      // typical shares of voltage and current, until the parts are known
    const v = r.v, Ro = v.Vo/v.Io;
    r.p("Rpri", () => sig((k || 0.025)*v.Vg1/(v.n*v.Io), 2)); r.p("Rsec", () => sig(0.01*Ro, 2)); r.p("side", () => "primary"); windingValue(r, () => sig(0.01*Ro, 2)); r.p("rF", () => sig((v.rect === "sr" ? 0.008 : 0.02)*Ro, 2));
  }
  function primary(r, D) {                         // magnetizing and leakage inductance, until the transformer is measured
    const v = r.v;
    r.p("Lm", () => sig(v.Vg1*D*v.Ts/(0.022*v.n*v.Io), 2)); r.p("Llk", () => sig(0.0008*v.n*v.n*v.Lm, 2));
  }
  /* What shuntSense wants to know of a converter with an output inductor behind its transformer. */
  function behindCore(v) { const k = v.doubler ? 2 : 1, D = Vg => Math.min(k*v.Voff0/(v.n*Vg), 0.98), I = v.Io/k*(1 + v.rip/2); return { Ipk: sideOf(v) === "secondary" ? I : 1.05*v.n*I, ton: D(v.Vg2)*v.Ts, toff: (1 - D(v.Vg1))*v.Ts }; }
  /* A current transformer, and what resets its core (Section 27.10): a clamp, a resistor across the winding, a supply behind a
     resistor, or the swing with the capacitance of the winding. */
  function transformerSense(r, Ip) {
    const v = r.v; r.p("Nct", () => 100); r.p("Lct", () => sig(8*v.Nct*0.1*(1 + 0.6)/(0.1*Ip*0.2/v.Ts), 1)); r.p("VFs", () => 0.6); r.p("rFs", () => 0); r.p("rst", () => "clamp");
    const swing = v.rst === "swing", toff = (1 - 0.85*Math.min(v.Dmax, 0.95))*v.Ts;
    if (v.rst === "clamp") r.p("Vzt", () => 10);
    r.p("Cwt", () => swing ? 10e-12 : 0);
    if (v.rst !== "clamp") r.p("Rrt", () => swing ? 47e3 : e12(Math.max(5*v.Lct/toff*(v.rst === "supply" ? 2 : 1), Math.sqrt(5*v.Lct/toff*0.5*Math.sqrt(v.Lct/(v.Cwt || 10e-12))))));
    if (v.rst === "supply") r.p("Vrt", () => 12);
  }
  function afterRamp(r, kind, c0) {
    const v = r.v, pr = Object.assign({}, v, { C: 1e-4, Rc: 0, tb: 0, Dmax: kind.clamp ? 0.99 : Math.max(v.Dmax, kind.bridge || kind.push ? 0.99 : v.Dmax) }), at = pt => { try { return kind.make(pr, pt); } catch (e) { r.why = r.why || e.message; return null; } };
    const c1 = at({ Vg: v.Vg1, Io: v.Io }), c2 = at({ Vg: v.Vg2, Io: v.Io });
    if (c1) { r.q("D1", c1.D); r.q("De", c1.De); r.q("dIL1", c1.dIL); r.q("Ip", c1.Ip); r.q("Impk", c1.Im || c1.Imp || c1.dIm/2 || 0); r.q("tcom", c1.tc); r.q("Von1", c1.Von); r.q("Voff1", c1.Voff); r.q("Sm", c1.Sm); }
    if (c2) { r.q("D2", c2.D); r.q("dIL", c2.dIL); r.q("Ip2", c2.Ip); }
    const dbl = !!v.doubler;
    crossoverBuck(r, [c1, c2], dbl ? 0.05 : 0.075, c => dbl ? 0.075*v.Fs/(kappaN(c.De/2, 2)*c.Qp) : 0.15*v.Fs/(kappa(c.De)*c.Qp));
    if (c1) { r.q("sup", (((dbl ? 0.5 : 1)*(Math.min(v.Dmax, kind.push ? 1 : c1.Dreset || 1) - (c1.tc || 0)/v.Ts))*(c1.Von + c1.Voff) - c1.Voff)/v.L*(dbl ? 2 : 1)); r.q("need", 2*PI*v.fx*v.dI); r.q("sdn", c1.Voff/v.L*(dbl ? 2 : 1)); }
    stages(r); const sum = dbl ? (v.dIL || 1)*(1 - v.D2)/(1 - v.D2/2) : v.dIL || 1, D2 = dbl ? v.D2 : v.D2 || 0.3;       // the ripple current of both inductors together
    capacitor(r, (C, Rc, bk) => bk ? P.rippleBank(sum, D2, v.Ts, bk)[0] : rippleBuck(sum, D2, v.Ts, C, Rc), () => sum/Math.sqrt(12)); secondStage(r, ripple1(sum, D2), v.Fs, kind.clamp);
    let c = null, p = { wp: NaN, wz: NaN, wn: NaN };
    try { c = kind.make(alone(v), { Vg: kind.clamp ? v.Vg2 : v.Vg1, Io: v.Io }); p = plant(c); } catch (e) { r.why = r.why || e.message; }
    r.p("amp", () => "op");
    if (v.amp === "opto" && c) c = kind.make(alone(v), { Vg: v.Vg1, Io: v.Iom > 0.05*v.Io ? v.Iom : v.Io });
    compensator(r, c, p.wp, Math.min(p.wz, p.wn || PI*v.Fs));       // no double pole in discontinuous conduction
    void c0;
  }
  /* With synchronous rectifiers a transistor takes the place of its diode, so that the signal also holds where the current runs
     backwards; not with a reset supply, whose diode sits in the ground lead. */
  const ctOf = v => v.side === "ct" ? new P.CurrentTransformer({ N: v.Nct, L: v.Lct, VF: has(v.VFs) ? v.VFs : 0.6, rF: v.rFs || 0, Vz: v.rst === "clamp" || !v.rst ? v.Vzt || 10 : null, sync: v.rect === "sr" && v.rst !== "supply", Rr: v.rst && v.rst !== "clamp" ? v.Rrt : null, Vr: v.rst === "supply" ? v.Vrt : 0, Cw: v.Cwt || 0 }) : null;
  function forwardMake(kindName) {
    return function (v, pt) {
      const sr = v.rect === "sr", R = load(v, pt), c = Object.assign({ Vg: pt.Vg, Vo: held(v, R), n: v.n, L: v.L, R, Fs: v.Fs, Ri: v.Ri, Se: v.Se, Lm: v.Lm, Llk: v.Llk, Rpri: v.Rpri, Rsec: v.Rsec, RL: seriesPath(v), VF: sr ? 0 : v.VF, rF: v.rF, td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v),
        Dmax: v.Dmax, sr, tsr: sr ? v.tsr : 0, Vsd: has(v.Vsd) ? v.Vsd : 2, rsd: v.rsd || 0, kind: kindName, nr: v.nr || 1, side: sideOf(v), ct: ctOf(v) }, caps(v));
      return new P.Forward(Object.assign(c, behind(v)));
    };
  }
  const SPEC50 = { Vg1: 22, Vg2: 36, Vo: 5, Io: 10, Iom: 2.5, Fs: 200e3, dI: 5, dV: 0.15, dR: 0.05 };
  KIND.forward2 = { name: "Two-switch forward converter", short: "Two-switch forward", ch: 18, iso: true, text: "A buck converter behind a transformer. Its switches see the input voltage and no more.", recipe: ["sec:fw_recipe"], example: "sec:fw_example", sheet: "sec:fw_sheet", spec: SPEC50, make: forwardMake("two"), run(r) { forwardRun(r, true); } };
  KIND.forward1 = { name: "Forward converter with a reset winding", short: "Forward, reset winding", ch: 18, iso: true, text: "One switch, which sees twice the input voltage and a spike, and a third winding.", recipe: ["sec:fw_recipe"], example: "sec:fw_reset", sheet: "sec:fw_sheet", spec: SPEC50, make: forwardMake("reset"), run(r) { forwardRun(r, false); } };

  /* ---- active clamp */
  KIND.clamp = {
    name: "Active-clamp forward converter", short: "Active-clamp forward", ch: 19, iso: true, clamp: true, text: "The duty cycle may pass one half. The clamp makes a resonance that has to be damped.", recipe: ["sec:ac_recipe"], example: "sec:ac_example", sheet: "sec:ac_sheet", spec: SPEC50,
    make(v, pt) {
      const sr = v.rect === "sr", R = load(v, pt), Dm = Math.min(v.Dmax*v.Vg1/pt.Vg, 0.98);        // the volt-second limit of the controller
      return new P.ActiveClamp(Object.assign({ Vg: pt.Vg, Vo: held(v, R), n: v.n, L: v.L, C: v.C, Rc: v.Rc, R, Fs: v.Fs, Ri: v.Ri, Se: v.Se, Lm: v.Lm, Ccl: v.Ccl, Cd: v.Cd || null, Rd: v.Cd ? v.Rd : 0, Llk: v.Llk, Rpri: v.Rpri, Rw: 0.4*v.Rpri, Rcl: v.Rcl, Rsec: v.Rsec, RL: seriesPath(v), VF: sr ? 0 : v.VF, rF: v.rF,
        td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v), tdz: v.tdz, Dmax: Dm, Vsd: v.Vsd, rsd: v.rsd, sr, tsr: sr ? v.tsr : null, side: sideOf(v), ct: ctOf(v) }, behind(v, true)));
    },
    run(r) {
      begin(r); const v = r.v;
      r.p("Vsw", () => { const list = [40, 60, 80, 100, 150, 200, 350, 650]; for (const V of list) { const u = 0.7*V, D = 1 - v.Vg1/u; if (D > 0.6 && v.Vg2/(1 - D*v.Vg1/v.Vg2) < 0.95*u) return u; } return 3.2*v.Vg1; });
      r.p("rect", () => "diode"); r.p("Dmax", () => Math.floor(100*(1 - v.Vg1/v.Vsw))/100); r.p("VF", () => v.rect === "sr" ? 0 : 0.5);
      r.q("nt", (v.Vo + v.VF + 0.08*v.Vo)/((v.rect === "sr" ? 0.74 : 0.8)*v.Dmax*v.Vg1)); transformerTurns(r); parasitics(r, 0.012);
      sizeForwardWinding(r); r.p("L", () => e12(v.Voff0*(1 - v.Voff0/(v.n*v.Vg2))*v.Ts/v.dIw));
      primary(r, 0.8*v.Dmax); r.p("tdz", () => 30e-9); r.p("tf", () => 0); r.p("Rcl", () => sig(2*v.Rpri, 1)); r.p("Vsd", () => 2); r.p("rsd", () => 0.02); r.p("tsr", () => Math.min(20e-9, v.tdz));
      const D2 = v.Voff0/(v.n*v.Vg2)*1.04, V2 = v.Vg2*D2/(1 - D2), dIm = v.Vg2*D2*v.Ts/v.Lm, Ipk = v.Io*(1 + v.rip/2), Q = v.Llk*Ipk*Ipk/(2*V2), D1 = v.Voff0/(v.n*v.Vg1)*1.05;
      r.q("Qlk", Q); r.q("dvcl", 0.17*V2); r.p("Ccl", () => e12((dIm*(1 - D2)*v.Ts/8 + Q)/v.dvcl)); r.p("Cd", () => sig(10*v.Ccl, 2)); r.p("Rd", () => e12(0.38*Math.sqrt(v.Lm/v.Ccl)/(1 - D1)));
      if (v.side === "ct") transformerSense(r, v.n*v.Io); shuntSense(r, behindCore(v));
      const c1 = senseAndRamp(r, (x, Vg) => this.make(x, { Vg: Vg || x.Vg1, Io: x.Io })); afterRamp(r, this, c1);
      try { const a = this.make(v, { Vg: v.Vg1, Io: v.Io }), b = this.make(v, { Vg: v.Vg2, Io: v.Io }); r.q("Vcl1", a.Vcl); r.q("Vcl2", b.Vcl); r.q("Vsf", v.Vg2 + a.Vcl + v.Vsd); r.q("fcr", (1 - a.D)/(2*PI*Math.sqrt(v.Lm*(v.Ccl + (v.Cd || 0))))); } catch (e) { r.why = r.why || e.message; }
    }
  };

  /* ---- push-pull and bridges */
  function pushRun(r, kind) {
    begin(r); const v = r.v;
    r.p("doubler", () => false); r.p("rect", () => "diode"); r.p("Dmax", () => 0.9); r.p("VF", () => v.rect === "sr" ? 0 : 0.5);
    r.q("nt", (v.doubler ? 2 : 1)*(v.Vo + v.VF + 0.05*v.Vo)/((v.rect === "sr" ? 0.72 : 0.78)*v.Dmax*v.Vg1)); transformerTurns(r); parasitics(r, 0.01);
    r.q("Voff0", v.Vo + v.VF + (v.rF + v.RL)*v.Io/2); enough(r, v.doubler ? 2 : 1); r.p("rip", () => v.doubler ? 0.4 : 0.3);
    if (v.doubler) { const D = 2*v.Voff0/(v.n*v.Vg2); r.p("L", () => e12up(v.Voff0*(2 - D)*v.Ts/Math.min(v.rip*v.Io/2, v.Iom > 0 ? 0.9*v.Iom : Infinity))); }
    else { r.q("dIw", v.rip*v.Io); r.p("L", () => e12(v.Voff0*(1 - v.Voff0/(v.n*v.Vg2))*v.Ts/v.dIw)); }
    r.p("Lm", () => sig(v.Vg1*0.8*v.Dmax*v.Ts/(0.08*v.n*v.Io/(v.doubler ? 2 : 1)), 2)); r.p("Llk", () => sig(0.0009*v.n*v.n*v.Lm, 2));
    if (kind.shifted) { r.p("tdz", () => 30e-9); r.p("Lr", () => { const Iv = v.doubler ? v.Io/2 : v.Io*(1 - v.rip/2); const x = (0.07*v.Ts*v.n*v.Vg1/(2*Iv) - (v.doubler ? 1 : 0.5)*v.Llk)/(v.n*v.n); return x > 0 ? sig(x, 1) : 0; }); }
    r.p("tf", () => 0); r.p("Vsd", () => 2); r.p("rsd", () => 0.02); r.p("tsr", () => kind.shifted ? Math.min(20e-9, v.tdz) : 20e-9); r.p("dt", () => 0);
    if (v.side === "ct") transformerSense(r, v.n*v.Io); shuntSense(r, behindCore(v));
    const c1 = senseAndRamp(r, (x, Vg) => kind.make(x, { Vg: Vg || x.Vg1, Io: x.Io })); afterRamp(r, kind, c1);
    r.q("Vsf", kind.push ? 2*v.Vg2 : v.Vg2);
  }
  function pushMake(cls, extra) {
    return function (v, pt) {
      const sr = v.rect === "sr", R = load(v, pt), c = { Vg: pt.Vg, Vo: held(v, R), n: v.n, L: v.L, C: v.C, Rc: v.Rc, R, Fs: v.Fs, Ri: v.Ri, Se: v.Se, Lm: v.Lm, Llk: v.Llk, Rpri: v.Rpri, Rw: (cls === "PushPull" ? 0.4 : 0.285)*v.Rpri, Rsec: v.Rsec, RL: seriesPath(v), VF: sr ? 0 : v.VF, rF: v.rF, td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v),
        Dmax: v.Dmax, Vsd: v.Vsd, rsd: v.rsd, doubler: !!v.doubler, dtd: v.dt || 0, sr, tsr: sr ? v.tsr : null, side: sideOf(v), ct: ctOf(v) };
      if (extra) { c.shifted = true; c.Lr = v.Lr; c.tdz = v.tdz; }
      return new P[cls](Object.assign(c, behind(v)));
    };
  }
  KIND.pushpull = { name: "Push-pull converter", short: "Push-pull", ch: 20, iso: true, push: true, text: "Two switches on the return, a center tap, and the core driven both ways.", recipe: ["sec:pp_recipe"], example: "sec:pp_example", sheet: "sec:pp_sheet", spec: SPEC50, make: pushMake("PushPull"), run(r) { pushRun(r, this); } };
  KIND.bridge = { name: "Full bridge", short: "Full bridge", ch: 20, iso: true, bridge: true, push: false, text: "Four switches that see the input voltage and no more.", recipe: ["sec:pp_recipe"], example: "sec:pp_example", sheet: "sec:pp_sheet", spec: SPEC50, make: pushMake("FullBridge"), run(r) { pushRun(r, this); } };
  KIND.psfb = { name: "Phase-shifted full bridge", short: "Phase-shifted bridge", ch: 20, iso: true, bridge: true, shifted: true, push: false, text: "The bridge with soft switching, paid for with duty cycle.", recipe: ["sec:pp_recipe"], example: "sec:pp_example", sheet: "sec:pp_sheet", spec: SPEC50, make: pushMake("FullBridge", true), run(r) { pushRun(r, this); } };

  /* ---- boost and buck-boost */
  function rhpRun(r, kind) {
    begin(r); const v = r.v, bo = kind === KIND.boost;
    if (bo && v.Vo <= v.Vg2) err("A boost converter needs its output above the highest input voltage");
    r.q("D1", bo ? 1 - v.Vg1/v.Vo : v.Vo/(v.Vg1 + v.Vo)); r.q("D2", bo ? 1 - v.Vg2/v.Vo : v.Vo/(v.Vg2 + v.Vo)); r.q("Dp1", 1 - v.D1); r.q("Dp2", 1 - v.D2); r.q("IL", v.Io/v.Dp1);
    r.p("Dmax", () => Math.min(0.95, Math.ceil(20*(v.D1 + 0.15))/20)); r.p("rip", () => 0.3); r.q("dIw", v.rip*v.IL);
    r.p("L", () => e12(v.Vg1*v.D1*v.Ts/v.dIw)); r.q("dIL1", v.Vg1*v.D1*v.Ts/v.L); r.q("dIL", v.Vg2*v.D2*v.Ts/v.L); r.q("Ipk", v.IL + v.dIL1/2);
    r.q("frz", v.Vg1**2/(2*PI*v.L*(bo ? v.Vo : v.Vg1 + v.Vo)*v.Io));
    const Ro = v.Vg1/v.IL; r.p("side", () => "primary"); windingValue(r, () => sig(0.0045*Ro, 2)); r.p("Ron", () => sig(0.005*Ro, 2)); r.p("VF", () => 0.6); r.p("rF", () => sig(0.0042*Ro, 2)); r.p("tf", () => 0); shuntSense(r, { Ipk: v.Ipk, ton: v.D2*v.Ts, toff: v.Dp1*v.Ts });
    const c1 = senseAndRamp(r, (x, Vg) => kind.make(x, { Vg: Vg || x.Vg1, Io: x.Io })); rhpAfter(r, kind, c1, v.Ipk, v.D1);
  }
  function rhpAfter(r, kind, c1, Ipk, D) {
    const v = r.v; let wrz = 2*PI*v.frz*0.96;
    try { const c = kind.make(Object.assign({}, v, { C: 1e-4, Rc: 0, tb: 0 }), { Vg: v.Vg1, Io: v.Io }); if (isFinite(c.wrz)) wrz = c.wrz; r.q("kapR", kappa(c.D)); r.q("QpR", Math.max(c.Qp, 0.3)); } catch (e) { r.why = r.why || e.message; r.q("kapR", NaN); r.q("QpR", NaN); }
    r.q("frzx", wrz/(2*PI)); r.q("flim", 0.316/(1/v.frzx + 2*v.kapR*v.QpR/v.Fs));       // Eq. (22.20) for a gain margin of 10 dB
    r.p("fx", () => { const x = sig(Math.min(v.frzx/4, v.flim), 2); return x > v.flim ? sigDown(v.flim, 2) : x; });
    stages(r); pulsed(r, (C, Rc) => v.Io*D*v.Ts/C + Rc*Ipk, null, () => { const IL = v.Io/(1 - D), dI = 2*(Ipk - IL); return Math.sqrt(Math.max((1 - D)*(IL*IL + dI*dI/12) - v.Io*v.Io, 0)); });
    secondStage(r, pulse1(v.IL, D), v.Fs); if (v.two) r.q("yrz", v.fr/v.frzx);
    let c = null, p = { wp: NaN, wz: NaN, wrz: NaN };
    try { c = kind.make(alone(v), { Vg: v.Vg1, Io: v.Io }); p = plant(c); r.q("Do", c.Do); } catch (e) { r.why = r.why || e.message; }
    compensator(r, c, p.wp, Math.min(p.wz, p.wrz || Infinity, 2*PI*v.Fs/2));
    r.q("need", 2*PI*v.fx*v.dI); void c1;
  }
  const rhpMake = cls => (v, pt) => new P[cls](Object.assign({ Vg: pt.Vg, Vo: held(v, load(v, pt)), L: v.L, C: v.C, Rc: v.Rc, R: load(v, pt), Fs: v.Fs, Ri: v.Ri, Se: v.Se, RL: seriesPath(v), Ron: v.Ron, VF: v.VF, rF: v.rF, td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v), Dmax: v.Dmax }, behind(v)));
  KIND.boost = { name: "Boost converter", short: "Boost", ch: 22, rhp: true, text: "Output above the input. A right-half-plane zero limits the loop.", recipe: ["sec:bo_recipe"], example: "sec:bo_example", sheet: "sec:bo_sheet", spec: { Vg1: 22, Vg2: 36, Vo: 48, Io: 2, Iom: 0.5, Fs: 200e3, dI: 1, dV: 0.25, dR: 0.1 }, make: rhpMake("Boost"), run(r) { rhpRun(r, this); } };
  KIND.buckboost = { name: "Buck-boost converter", short: "Buck-boost", ch: 23, rhp: true, text: "An output of the opposite sign. Switch and diode see the sum of both voltages.", recipe: ["sec:bb_recipe"], example: "sec:bb_example", sheet: "sec:bb_sheet", spec: { Vg1: 22, Vg2: 36, Vo: 28, Io: 1.5, Iom: 0.5, Fs: 200e3, dI: 0.75, dV: 0.25, dR: 0.1 }, make: rhpMake("BuckBoost"), run(r) { rhpRun(r, this); } };

  /* ---- flyback */
  function flybackRun(r, kind) {
    begin(r); const v = r.v, two = !!kind.twoSwitch;
    r.p("mode", () => "ccm"); r.p("Dmax", () => two ? 0.65 : 0.7); r.p("VF", () => 0.5);
    const Dt = 0.45, nmin = two ? (v.Vo + v.VF)*1.35/v.Vg1 : 0; r.q("nt", Math.max((v.Vo + v.VF)*(1 - Dt)/(Dt*v.Vg1), nmin)); transformerTurns(r);
    r.q("Vor", (v.Vo + v.VF)/v.n); r.q("D1", v.Vo/(v.n*v.Vg1 + v.Vo)); r.q("D2", v.Vo/(v.n*v.Vg2 + v.Vo)); r.q("Dp1", 1 - v.D1); r.q("Dp2", 1 - v.D2);
    if (v.mode === "dcm") {
      r.q("Pp", 1.04*(v.Vo + v.VF)*v.Io); r.q("Vpar", v.Vg1*v.Vor/(v.Vg1 + v.Vor)); const top = v.Vpar**2*v.Ts/(2*v.Pp); r.q("Lmax", top); r.p("Lm", () => { const x = sigDown(0.8*top, 1); return x >= 0.65*top ? x : sigDown(0.8*top, 2); });       // always rounded down: the tolerances need all of the way to the border (Section 30.11)
      r.q("Ipk", Math.sqrt(2*v.Pp/(v.Lm*v.Fs))); r.q("IL", v.Ipk/2/v.n); r.q("ton1", v.Lm*v.Ipk/v.Vg1); r.q("ts1", v.Lm*v.Ipk/v.Vor); r.q("D1", v.ton1/v.Ts); r.q("Ds", v.ts1/v.Ts); r.q("busy", v.D1 + v.Ds);
    } else {
      r.q("IL", v.Io/v.Dp1); r.p("rip", () => 0.34); r.q("dIw", v.rip*v.IL); r.p("Lm", () => sig(v.Vo*v.Dp1*v.Ts/v.dIw/v.n**2, 1)); r.q("dIL1", v.Vo*v.Dp1*v.Ts/(v.n**2*v.Lm)); r.q("Ipk", v.n*(v.IL + v.dIL1/2)); r.q("frz", v.Vg1**2/(2*PI*v.Lm*(v.n*v.Vg1 + v.Vo)*v.Io));
    }
    r.q("L", v.n**2*v.Lm); r.p("Llk", () => sig((v.mode === "dcm" ? 0.02 : 0.01)*v.Lm, 2));
    const Rp = v.Vg1/(v.n*v.IL); r.p("Rpri", () => sig(0.0095*Rp, 1)); r.p("Rsec", () => sig(0.003*v.Vo/v.Io, 1)); r.p("rF", () => sig(0.0035*v.Vo/v.Io, 1));
    if (!two && v.Llk===0) {
      r.q("Wlk",0);r.q("Pcl",0);r.q("Vsf",v.Vg2+v.Vor);
    } else if (!two) { r.p("kcl", () => 1.8); const Vor = v.Vor*1.012, W = 0.5*v.Llk*v.Ipk**2*v.Fs; r.q("Wlk", W); r.p("Rcl", () => e12(v.kcl*Vor*(v.kcl*Vor - Vor)/W)); r.p("Ccl", () => e12(20*v.Ts/v.Rcl)); r.q("Vcl", 0.5*(Vor + Math.sqrt(Vor*Vor + 4*W*v.Rcl))); r.q("Pcl", v.Vcl**2/v.Rcl); r.q("Vsf", v.Vg2 + v.Vcl); }
    else r.q("Vsf", v.Vg2);
    r.p("tf", () => 0); r.p("side", () => "primary"); if (v.side === "ct") transformerSense(r, v.Ipk); shuntSense(r, { Ipk: v.Ipk, ton: v.mode === "dcm" ? v.Lm*v.Ipk/v.Vg2 : v.D2*v.Ts, toff: v.Dp1*v.Ts });
    const c1 = senseAndRamp(r, (x, Vg) => kind.make(x, { Vg: Vg || x.Vg1, Io: x.Io }));
    if (v.mode !== "dcm") { r.q("D1x", v.D1); return rhpAfter(r, kind, c1, v.Ipk/v.n, v.D1); }
    // packets of charge: the crossover follows from the gain margin wanted, the capacitor from its ripple
    r.q("flim", v.Fs/(PI*(1 + v.D1)*3.2)); r.p("fx", () => { const x = sig(Math.min(v.Fs/20, v.flim), 2); return x > v.flim ? sigDown(v.flim, 2) : x; }); 
    const Isp = v.Ipk/v.n; stages(r); pulsed(r, (C, Rc) => { const x = Math.max(Isp - v.Io - Rc*C*Isp/(v.Ds*v.Ts), 0); return Rc*Isp + x*x*v.Ds*v.Ts/(2*C*Isp); }, 2.2e-6, () => Math.sqrt(Math.max(Isp*Isp*v.Ds/3 - v.Io*v.Io, 0)));
    secondStage(r, packet1(v.Io, v.Ds), v.Fs);
    let c = null, p = { wp: NaN, wz: NaN }; try { c = kind.make(alone(v), { Vg: v.Vg1, Io: v.Io }); p = plant(c); } catch (e) { r.why = r.why || e.message; }
    compensator(r, c, p.wp, Math.min(p.wz, 2*PI*v.Fs)); r.q("need", 2*PI*v.fx*v.dI);
    return null;
  }
  const flyMake = two => (v, pt) => new P.Flyback(Object.assign({ Vg: pt.Vg, Vo: held(v, load(v, pt)), n: v.n, Lm: v.Lm, C: v.C, Rc: v.Rc, R: load(v, pt), Fs: v.Fs, Ri: v.Ri, Se: v.Se, Llk: v.Llk, Rpri: v.Rpri, Rsec: v.Rsec, VF: v.VF, rF: v.rF, Rcl: two ? null : v.Rcl, Ccl: two ? null : v.Ccl, td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v), Dmax: v.Dmax, kind: two ? "two" : "clamp", ct: ctOf(v) }, behind(v)));
  const SPECF = { Vg1: 22, Vg2: 36, Vo: 12, Io: 2, Iom: 0.2, Fs: 200e3, dI: 1, dV: 0.2, dR: 0.1 };
  KIND.flyback = { name: "Flyback converter", short: "Flyback", ch: 24, iso: true, rhp: true, fly: true, text: "One magnetic part, one switch, one diode; a few amperes, high voltages, several outputs.", recipe: ["sec:fl_recipe"], example: "sec:fl_example", sheet: "sec:fl_sheet", spec: SPECF, make: flyMake(false), run(r) { flybackRun(r, this); } };
  KIND.flyback2 = { name: "Two-switch flyback converter", short: "Two-switch flyback", ch: 24, iso: true, rhp: true, fly: true, twoSwitch: true, text: "The leakage energy goes back to the input, and the switches see the input voltage and no more.", recipe: ["sec:fl_two"], example: "sec:fl_two", sheet: "sec:fl_sheet", spec: SPECF, make: flyMake(true), run(r) { flybackRun(r, this); } };

  /* ---- flybuck, the bias supply */
  KIND.flybuck = {
    name: "Flybuck bias supply", short: "Flybuck", ch: 28, iso: true, bias: true, text: "A buck converter whose inductor has a second winding: a small isolated supply for a controller on the secondary side.", recipe: ["sec:se_recipe"], example: "sec:se_example", sheet: "sec:se_sheet",
    spec: { Vg1: 18, Vg2: 36, Vo: 9, Io: 0.05, Iom: 0.05, Fs: 400e3, dI: 0.05, dV: 0.3, dR: 0.05 },
    make(v, pt) { return new P.Flybuck({ Vg: pt.Vg, Vo: v.Vo, n: v.n, Lm: v.Lm, C: v.C, Rc: v.Rc, R: load(v, pt), C2: v.C21, Rc2: v.Rc2, R2: v.V2t/v.I2, Fs: v.Fs, Ri: v.Ri, Se: v.Se, Llk: v.Llk, Rpri: v.Rpri, Rsec: v.Rsec, Ron: v.Ron, Rlo: v.Rlo, VF: v.VF, rF: v.rF, td: v.td, tb: v.tb, tf: tfOf(v), shunt: shuntOf(v), Dmax: v.Dmax }); },
    run(r) {
      begin(r); const v = r.v;
      if (v.Vo > 0.7*v.Vg1) err("The regulated output of a flybuck converter should lie at half the lowest input voltage or below");
      r.p("V2t", () => 10); r.p("I2", () => 0.1); r.p("VF", () => 0.5); r.p("Dmax", () => 0.7); r.q("D1", v.Vo/v.Vg1); r.q("D2", v.Vo/v.Vg2); r.q("Dp1", 1 - v.D1);
      r.q("nt", (v.V2t*1.03 + v.VF)/v.Vo); transformerTurns(r); r.q("Im", v.Io + v.n*v.I2); r.p("rip", () => 0.6); r.p("Lm", () => e12(v.Vo*v.Dp1*v.Ts/(v.rip*v.Im))); r.q("dIL1", v.Vo*v.Dp1*v.Ts/v.Lm); r.q("Ipk", v.Im + v.dIL1/2); r.q("L", v.Lm);
      const Rb = v.Vo/v.Im; r.p("Llk", () => sig(0.008*v.n**2*v.Lm, 1)); r.p("Rpri", () => sig(0.004*Rb, 1)); r.p("Rsec", () => sig(0.005*Rb, 1)); r.p("Ron", () => sig(0.005*Rb, 1)); r.p("Rlo", () => sig(0.005*Rb, 1)); r.p("rF", () => sig(0.004*Rb, 1)); r.p("tf", () => 0);
      r.p("C21", () => e6up(v.I2*v.D1*v.Ts/(0.005*v.V2t))); r.p("Rc2", () => 5e-3); r.p("Rc", () => 5e-3);
      r.p("C", () => e6up(1.1*(v.n*v.I2*v.D1*v.Ts + v.dIL1*v.Ts/8)/v.dR)); r.q("vrip", (v.n*v.I2*v.D1*v.Ts + v.dIL1*v.Ts/8)/v.C);       // a tenth more, for the ESR and the leakage inductance, which the formula leaves out
      r.p("side", () => "primary"); shuntSense(r, { Ipk: v.Ipk, ton: v.D2*v.Ts, toff: v.Dp1*v.Ts });
      senseAndRamp(r, (x, Vg) => this.make(x, { Vg: Vg || x.Vg1, Io: x.Io }));
      let c = null; try { c = this.make(Object.assign({}, v, { tb: 0 }), { Vg: v.Vg1, Io: v.Io }); } catch (e) { r.why = r.why || e.message; }
      r.q("k2", c ? c.pulse : NaN); r.q("flim", c ? 0.15*v.Fs/(kappa(c.D)*c.Qp*c.pulse) : NaN); r.p("fx", () => sig(Math.min(0.8*v.flim, v.Fs/10), 2));
      const wx = 2*PI*v.fx; compensator(r, c, wx/5, PI*v.Fs); r.q("need", 2*PI*v.fx*v.dI);
    }
  };

  // ---------------------------------------------------------------- a design from its values
  /* Runs the recipe of a design: {v: all values, auto: what the recipe says, keys: the values that can be set, why}. */
  function values(d) {
    const kind = KIND[d.kind]; if (!kind) err("no converter of this kind");
    const r = new Recipe({ kind: d.kind, spec: d.spec, own: d.own || {}, lib: d.lib, bank: d.bank });
    kind.run(r); if (r.real) r.real.after(r);
    for(const slot of ["L","Lf"]){
      const a=d.extra?.coils?.[slot],tag="coil"+slot;
      if(a&&r.v[slot]>0){r.v[tag]=a.id;r.v[tag+"Basis"]=a.basis;r.v[tag+"Temp"]=a.temp;}
    }
    if(d.lib)Object.defineProperty(r.v,"resistorSpan",{value:key=>{
      const a=d.extra?.wca;
      if(!a||typeof Studio==="undefined")return .00425;
      return (a.initial+a.bonding+Studio.tempCost(a,d.extra.temp)+(a.eol[key]||0))/100;
    }});
    return { kind: d.kind, v: r.v, auto: r.auto, keys: r.keys, why: r.why || null, rippleFor: r.rippleFor || null, need: r.need || null };       // need: the capacitance that it takes with a capacitor of the product C times ESR
  }
  /* The converter and its compensator at an operating point {Vg, Io}, for the values v: {c, comp, opt, iso}. */
  function build(kindName, v, pt, src) {
    const c = KIND[kindName].make(v, pt), [comp, sense, iso] = amplifier(v, c), opt = {};
    if (comp && ![].concat(comp[0], comp[1]).every(Number.isFinite)) err("the recipe finds no values for the parts of the compensator");
    if (sense) opt.sense = sense; if (src) opt.src = src; if (v.cpl) opt.cpl = v.cpl; if (v.RLLg > 0 && comp && kindName === "buck") opt.line = [v.RLLg, v.tLL || 0];
    return { c, comp, opt, iso };
  }
  // ---------------------------------------------------------------- a design whose values the recipe no longer moves
  const COPPER = ["Rpri", "Rsec", "RL", "RLf", "rF", "rsd", "Ron", "Rlo", "Rwi"];
  /* All resistances of a set of values times x. Where the winding of the inductor is the sensor, its reading goes with it. */
  const warm = (v, x, kind) => {
    for (const k of COPPER) if (has(v[k])) v[k] *= x;
    // Rcl represents a transistor in the active clamp and the RCD resistor in a flyback.
    if (has(v.Rcl) && (kind ? kind === "clamp" : !has(v.kcl))) v.Rcl *= x;
    if (v.side === "winding") v.Ri *= x;
    return v;
  };
  // Lock component values and quantities. Bank equivalents must follow later
  // changes to those physical parts. Older projects stored both sets of values.
  function trimHeldDerived(d) {
    // Rslp and Rosc set the actual hardware slope. In a fitted design own.Se
    // is the user's target, which may differ substantially from that slope.
    if (d.lib && d.fixed && !d.fixed.mine.includes("Se")) delete d.own.Se;
    if (!lists(d.kind)) return;
    const totals = ["Ccer", "Rcer", "Lcer"];
    if (d.bank) totals.push("Lesl"); // a single equivalent has its own editable ESL
    for (const key of totals) delete d.own[key];
    if (d.fixed) d.fixed.mine = d.fixed.mine.filter(key => !totals.includes(key));
  }
  const fixed = (d, R) => {
    const q = JSON.parse(JSON.stringify(d));
    for (const k of R.keys) if (has(R.v[k]) && !(d.lib && k === "Se")) q.own[k] = R.v[k];
    // Do not put a stale second copy of the same winding into a held design.
    if (has(R.v.RL)) delete q.own[R.v.side === "winding" ? "RL" : "Rwi"];
    trimHeldDerived(q);
    return q;
  };
  // All three paths (search, transient and opened unit) must use the same part ratios.
  // Ri is the nominal transfer of the electronics including the nominal shunt.
  function biasParts(v,base) {
    if(v.Rsh>0 && base.Rsh>0 && shunted(base) && base.side!=="winding") v.Ri*=v.Rsh/base.Rsh;
    if(base.ic){
      if(v.Rosc>0 && base.Rosc>0){
        if(v.Rslp>0 && base.Rslp>0)v.Se*=v.Rslp/base.Rslp*base.Rosc/v.Rosc;
        if(base.ck==="own")v.Fs*=(base.Rosc+base.rFS)/(v.Rosc+base.rFS);
      }
      if(v.Rbot>0 && v.Rtop>=0){
        v.Rdv=v.Rtop+v.Rbot;
        v.Vo=base.Vref*(1+(v.Rtop+(base.two&&base.fb==="split"?v.Rh:0))/v.Rbot);
      }
      if(base.Rdrp>0){
        const key=base.side==="winding"?"Rwi":"Rsh";
        v.RLLg=base.RLLg*(v.Rdrp/base.Rdrp)*(v.Vo/base.Vo)*(v[key]/base[key]);
        v.tLL=v.Rdrp*(v.Cdrp||0);
      }
    }
    return v;
  }
  P.biasParts=biasParts;
  /* One unit of a design at a corner of its spreads: ends = {name: 1 or -1}, tolerance and drift both at that end. */
  const unit = (d, R, spreads, ends) => {
    const q = fixed(d, R), at = k => ends[k] > 0 ? 1 : 0, x = k => spreads[k][0][at(k)]*spreads[k][1][at(k)];
    if(q.extra)delete q.extra.coils; // inspected units use the actual corner values
    if (d.lib) { q.spec.Fs = R.v.Fs; delete q.lib; q.spec.Vo = R.v.Vo; for (const k of ["N", "rect", "amp", "side", "two", "Se"].concat(R.v.two ? ["fb", "Rh"] : [])) q.own[k] = R.v[k]; if (R.v.tx > 0) q.own.tx = R.v.tx; if (R.v.RLLg > 0) { q.own.RLLg = R.v.RLLg; q.own.tLL = R.v.tLL || 0; } if (R.v.two) q.own.Rdv = R.v.Rdv; q.extra = Object.assign({}, q.extra, { limits: P.limitsOf(R.v) }); }       // its parts are what they are: no chip decides about their values any more
    if (d.bank) { delete q.bank; for (const k of ["C", "Rc"].concat(has(R.v.Lesl) ? ["Lesl"] : [])) q.own[k] = R.v[k]; for (const k of ["nC", "Cone", "Rone", "Lone"]) delete q.own[k]; }
    // Corner tolerances are defined on bank equivalents. Seed even the ones
    // with no spread so the conversion to per-part values below stays finite.
    if (R.v.ncer > 0) for (const key of ["Ccer", "Rcer", "Lcer"]) q.own[key] = R.v[key];
    for (const k in spreads) { if (!ends[k]) continue; if (k === "kr") warm(q.own, x(k), d.kind); else if (k === "Fs") q.spec.Fs *= x(k); else q.own[k] = (has(q.own[k]) ? q.own[k] : R.v[k])*x(k); }
    const u=biasParts({...R.v,...q.own,Fs:q.spec.Fs},R.v);
    if(shunted(R.v) && R.v.Rsh>0 && R.v.side!=="winding")q.own.Ri=u.Ri;
    if(d.lib){
      q.spec.Vo=u.Vo;q.spec.Fs=u.Fs;q.own.Se=u.Se;
      if(R.v.two)q.own.Rdv=u.Rdv;
      if(R.v.Rdrp>0){q.own.RLLg=u.RLLg;q.own.tLL=u.tLL;}
    }
    if (R.v.ncer > 0) {
      const z = q.own;
      z.Ccer1 = z.Ccer/z.ncer; z.Rcer1 = z.Rcer*z.ncer; z.Lcer1 = z.Lcer*z.ncer;
      delete z.Ccer; delete z.Rcer; delete z.Lcer;
    }
    return q;
  };
  // ---------------------------------------------------------------- the examples of the book
  /* The compensators of the book are given by three numbers; with R1 = 10 k they are these parts, not rounded. */
  function partsOf(wI, wz, wpc) { const R1 = 10e3, Ct = 1/(wI*R1), C2 = Ct*wz/wpc, C1 = Ct - C2; return { R1, R2: 1/(wz*C1), C1, C2 }; }
  const io = (Io, Iom, dI, dV, dR) => ({ Io, Iom, dI, dV, dR }), line = (Vg1, Vg2, Vo, Fs) => ({ Vg1, Vg2, Vo, Fs });
  const FW = { rect: "diode", Dmax: 0.48, VF: 0.5, Np: 10, Ns: 7, Rpri: 0.08, Rsec: 5e-3, RL: 5e-3, rF: 0.01, L: 6.8e-6, Lm: 250e-6, Llk: 100e-9, Ri: 0.1, Se: 22e3, fx: 15e3, C: 470e-6, Rc: 8e-3, td: 50e-9, tb: 150e-9 };
  const PU = { rect: "diode", Dmax: 0.9, VF: 0.5, Np: 8, Ns: 3, Rpri: 0.05, Rsec: 3e-3, RL: 5e-3, rF: 0.01, L: 6.8e-6, Lm: 250e-6, Llk: 30e-9, Ri: 0.2, Se: 46e3, fx: 15e3, C: 470e-6, Rc: 8e-3, td: 50e-9, tb: 150e-9 };
  const FA = { mode: "ccm", VF: 0.5, Np: 12, Ns: 8, Lm: 60e-6, Llk: 0.6e-6, Rpri: 0.08, Rsec: 0.02, rF: 0.02, Rcl: 1e3, Ccl: 100e-9, Ri: 0.25, Se: 48e3, fx: 5e3, C: 220e-6, Rc: 10e-3, td: 50e-9, tb: 150e-9, Dmax: 0.9 };
  const FB = Object.assign({}, FA, { mode: "dcm", Lm: 8e-6, Llk: 0.16e-6, Rpri: 0.05, Rsec: 0.01, Ri: 0.15, Se: 0, fx: 10e3, C: 330e-6, Rc: 6.7e-3 });
  const BK = { N: 1, rect: "sr", L: 37.5e-6, C: 400e-6, Rc: 0.02, Ri: 0.33, Se: 26.4e3, fx: 5e3, td: 0, tb: 0 };
  const OPT = { amp: "opto", CTR: 1, Ru: 10e3, Coc: 4.2e-9, tau0: 1.6e-6, Vdd: 5, Voff: 1.4, kd: 3, C2: 0 };
  const EXAMPLES = [
    { id: "buck", ch: "1\u201315", name: "The buck converter of the first chapters", kind: "buck", spec: Object.assign(line(11, 14, 5, 50e3), io(5, 0.5, 2.5, 0.22, 0.035)), own: Object.assign({}, BK, partsOf(11941.13, 2857.4, 125e3)) },
    { id: "two", ch: "16", name: "The same with a second filter stage", kind: "buck", spec: Object.assign(line(11, 14, 5, 50e3), io(5, 0.5, 2.5, 0.25, 0.0035)), own: Object.assign({}, BK, partsOf(11941.13, 2857.4, 125e3), { two: true, Lf: 1e-6, RLf: 3e-3, Cf: 100e-6, Rcf: 5e-3, Cd: 220e-6, Rd: 0.1, fb: "split", Rh: 1e3, Ch: 330e-9 }) },
    { id: "rail", ch: "17", name: "0.8 V, 40 A from four phases", kind: "buck", spec: Object.assign(line(4.5, 5.5, 0.8, 500e3), io(40, 10, 20, 0.04, 0.004)), own: Object.assign({ N: 4, rect: "sr", L: 0.33e-6, C: 1500e-6, Rc: 1e-3, Ri: 0.05, Se: 0, fx: 60e3, td: 40e-9, tb: 100e-9 }, partsOf(269.7e3, 36.7e3, 666.7e3)) },
    { id: "forward", ch: "18", name: "Two-switch forward, 5 V, 10 A", kind: "forward2", spec: SPEC50, own: Object.assign({}, FW, partsOf(14.8e3, 4670, 266e3)) },
    { id: "clamp", ch: "19", name: "Active-clamp forward, 5 V, 10 A", kind: "clamp", spec: SPEC50, own: Object.assign({}, FW, { Vsw: 70, Dmax: 0.68, Np: 10, Ns: 5, Rpri: 0.05, Rcl: 0.1, Rsec: 3e-3, Llk: 60e-9, Ri: 0.14, Se: 47e3, Ccl: 100e-9, Cd: 1e-6, Rd: 39, tdz: 30e-9 }, partsOf(17.6e3, 4670, 266e3)) },
    { id: "pushpull", ch: "20", name: "Push-pull with a center tap", kind: "pushpull", spec: SPEC50, own: Object.assign({}, PU, partsOf(16.4e3, 4840, 266e3)) },
    { id: "doubler", ch: "20", name: "Push-pull with a current doubler", kind: "pushpull", spec: SPEC50, own: Object.assign({}, PU, { doubler: true, Ns: 6, L: 22e-6, RL: 12e-3, Llk: 120e-9, Rsec: 6e-3, Se: 18e3, fx: 10e3 }, partsOf(11.1e3, 4940, 266e3)) },
    { id: "psfb", ch: "20", name: "Phase-shifted full bridge", kind: "psfb", spec: SPEC50, own: Object.assign({}, PU, { Rpri: 0.07, Lr: 1e-6, tdz: 30e-9 }, partsOf(16.4e3, 4840, 266e3)) },
    { id: "sr", ch: "21", name: "Two-switch forward with GaN rectifiers", kind: "forward2", spec: Object.assign({}, SPEC50, { Iom: 0.1 }), own: Object.assign({}, FW, { rect: "sr", rF: 4e-3, Se: 16e3, tsr: 20e-9, VF: 0 }, partsOf(14.7e3, 4670, 266e3)) },
    { id: "boost", ch: "22", name: "Boost, 48 V, 2 A", kind: "boost", spec: KIND.boost.spec, own: Object.assign({ L: 47e-6, C: 200e-6, Rc: 12e-3, Ri: 0.15, RL: 0.02, Ron: 0.025, VF: 0.6, rF: 0.02, Se: 57e3, fx: 4e3, td: 50e-9, tb: 150e-9 }, partsOf(810, 477, 103e3)) },
    { id: "buckboost", ch: "23", name: "Buck-boost, \u221228 V, 1.5 A", kind: "buckboost", spec: KIND.buckboost.spec, own: Object.assign({ L: 56e-6, C: 150e-6, Rc: 15e-3, Ri: 0.2, RL: 0.025, Ron: 0.025, VF: 0.6, rF: 0.02, Se: 70e3, fx: 4.4e3, td: 50e-9, tb: 150e-9 }, partsOf(1206, 621, 111e3)) },
    { id: "flya", ch: "24", name: "Flyback A, continuous conduction", kind: "flyback", spec: SPECF, own: Object.assign({}, FA, partsOf(2790, 1237, 130e3)) },
    { id: "flytwo", ch: "24", name: "Flyback A with a second filter stage", kind: "flyback", spec: Object.assign({}, SPECF, { dR: 3.5e-3 }), own: Object.assign({}, FA, partsOf(2790, 1237, 130e3), { two: true, att: 0.065, Lf: 0.22e-6, RLf: 3e-3, Cf: 47e-6, Rcf: 3e-3, Cd: 100e-6, Rd: 0.06, fb: "split", Rh: 1e3, Ch: 33e-9 }) },
    { id: "flyb", ch: "24", name: "Flyback B, discontinuous at every load", kind: "flyback", spec: SPECF, own: Object.assign({}, FB, partsOf(4380, 1000, 452e3)) },
    { id: "flyc", ch: "24", name: "Two-switch flyback", kind: "flyback2", spec: SPECF, own: Object.assign({}, FA, { Np: 10, Ns: 10, Lm: 36e-6, Llk: 0.36e-6, Rpri: 0.1, Se: 45e3, fx: 6.7e3 }, partsOf(4650, 1177, 170e3)) },
    { id: "flybuck", ch: "28", name: "Flybuck bias supply, 11 V, 0.1 A", kind: "flybuck", spec: Object.assign(line(22, 36, 10, 400e3), io(0.05, 0.05, 0.05, 0.3, 0.05)), own: Object.assign({ V2t: 10.9, I2: 0.1, VF: 0.5, Dmax: 0.6, Np: 10, Ns: 12, Lm: 150e-6, Llk: 2.5e-6, C: 10e-6, Rc: 5e-3, C21: 10e-6, Rc2: 5e-3, Ri: 2, Se: 80e3, Rpri: 0.3, Rsec: 0.4, Ron: 0.1, Rlo: 0.1, rF: 0.2, fx: 10e3, td: 50e-9, tb: 100e-9 }, partsOf(18.3e3, 12.6e3, 1.26e6)) },
    { id: "opto", ch: "29", name: "Two-switch forward behind an optocoupler", kind: "forward2", spec: SPEC50, own: Object.assign({}, FW, OPT, { C: 940e-6, Rc: 4e-3, fx: 8e3, RLED: 39, C1: 47e-9, Rpu: 1e3 }) },
    { id: "optob", ch: "29", name: "Flyback B behind an optocoupler", kind: "flyback", spec: SPECF, own: Object.assign({}, FB, OPT, { fx: 8e3, RLED: 120, C1: 27e-9, Ru: 38.3e3, Rpu: 2.2e3 }) },
    { id: "walk", ch: "D", name: "The walk-through: two-switch forward, 12 V, 6 A", kind: "forward2", spec: Object.assign(line(22, 36, 12, 200e3), io(6, 0.6, 3, 0.36, 0.12)), own: { rect: "sr", side: "ct", Dmax: 0.48, VF: 0, Np: 11, Ns: 20, Rpri: 0.05, Rsec: 0.02, RL: 0.02, rF: 0.016, tsr: 20e-9, L: 27e-6, Lm: 180e-6, Llk: 480e-9, C: 188e-6, Rc: 20e-3, Nct: 100, Lct: 3e-3, Ri: 0.078, Se: 20e3, fx: 10e3, td: 50e-9, tb: 150e-9, R1: 10e3, R2: 16.9e3, C1: 22e-9, C2: 220e-12 } },
    { id: "real", ch: "31", name: "Two-switch forward with real parts", kind: "forward2", spec: Object.assign(line(22, 36, 4.992, 200e3), io(10, 0.05, 5, 0.15, 0.02)), own: { rect: "sr", side: "ct", amp: "gm", Dmax: 0.48, VF: 0, Np: 7, Ns: 5, Rpri: 0.052, Rsec: 0.011, RL: 5.5e-3, rF: 5.6e-3, tsr: 60e-9, Vsd: 2.1, rsd: 0.013, L: 6.8e-6, Lm: 390e-6, Llk: 30e-9, C: 990e-6, Rc: 1.667e-3, Nct: 100, Lct: 2e-3, VFs: 0.8, rFs: 6.2, Ri: 0.1, Se: 34e3, fx: 9.7e3, td: 96e-9, tb: 102e-9, gm: 1.8e-3, Vref: 0.613, kd: 2.06, R2: 40.2e3, C1: 10e-9, C2: 38e-12 },
      spreads: { C: [[0.8, 1.2], [0.72, 1.2]], Rc: [[0.5, 1], [1, 2]], L: [[0.8, 1.2], [0.93, 1]], Lm: [[0.6, 1.25], [1, 1]], Llk: [[0.7, 1.3], [1, 1]], Ri: [[0.985, 1.015], [1, 1]], Se: [[0.85, 1.15], [0.91, 1.12]], Fs: [[0.905, 1.095], [1, 1]], td: [[0.48, 1.41], [1, 1]], gm: [[1150/1800, 2500/1800], [1, 1]], kd: [[2.00/2.06, 2.12/2.06], [1, 1]], C1: [[0.93, 1.07], [1, 1]], C2: [[0.83, 1.18], [1, 1]], kr: [[0.85, 1.2], [0.75, 1.4]], Lct: [[0.7, 1.3], [1, 1]], Vsd: [[0.8, 1.4], [1, 1]], tsr: [[0.28, 1.75], [1, 1]] } }        // Table 31.1
  ];

  /* The values that are choices, with what they may be. All others are numbers. */
  const CHOICES = { rect: ["diode", "sr"], amp: ["op", "gm", "gmf", "opto"], side: ["primary", "switch", "ct", "secondary", "inductor", "winding", "low"], rst: ["clamp", "resistor", "supply", "swing"], fb: ["load", "first", "split"], mode: ["ccm", "dcm"], two: [true, false], doubler: [true, false] };
  const choicesOf = (kind, k) => k === "rst" && (KIND[kind].push || KIND[kind].bridge) ? ["clamp"] : k !== "side" ? CHOICES[k] : SIDES[kind] || ["primary", "switch", "ct", "secondary", "inductor", "winding"];       // those that this converter offers
  const bad = v => Object.keys(v).filter(k => typeof v[k] === "number" && Number.isNaN(v[k]));

  /* The instant in the clock period at which the comparator ends the on-time at the operating point c: what the duty limit of
     the controller is about. */
  const tripOf = c => has(c.ttrip) ? c.ttrip : (has(c.ton) && !c.ccm ? c.ton : c.D*c.Ts) - (c.td || 0) + (c instanceof P.Forward && c.sr && c.ccm ? c.tsr || 0 : 0);

  /* Why there is no hand model at the operating point c, as a sentence, or null if there is one. In discontinuous conduction
     the book has them for buck, forward and flyback converters (Chapters 24 and 26). */
  const silent = c => { try { P.pocket(c, P.jw(1)); return null; } catch (e) { return c.unsettled ? "At this load the inductor current comes to rest in every period, and what the filter behind the shunt has not settled by then it carries into the next one. The hand model does not follow that. The exact model and the simulation do." : "At this operating point the comparator does not decide the on-time, so there is no current loop and there are no numbers to put in here: " + e.message + "."; } };
  const handless = c => c.ccm || c instanceof P.Buck || c instanceof P.Forward || c instanceof P.Flyback ? silent(c) : "At this load the inductor current comes to rest in every period. For this converter the book has no hand model of that, so there are no numbers to put in here. The exact model and the simulation follow it." + (c.Iocrit > c.Io ? " Above " + P.show(c.Iocrit, "A") + " of load the hand models are back." : "");

  Object.assign(P, { phaseIndex, inductorDcr, lists, caps, bankFor, sunk, betaOf, shunted, shuntOf, shuntDown, warm, SIDES, handless, tripOf, held, alone, least, fixed, trimHeldDerived, unit, COPPER, dampOf, KIND, CHOICES, choicesOf, EXAMPLES, partsOf, SPEC, values, build, amplifier, plant, ideal, factored, kappa, kappaN, cancel, rippleBuck, turns, gainFor, loadPoints, badValues: bad });
});

