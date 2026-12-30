
/* sense.js - what stands between the current and the comparator (Chapter 27): a shunt with its inductance, its filter and its
   amplifier, and the current transformer with the ways to reset its core. A port of pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { Mat, cx, zeros, eye, put, mv, dot, lin, cat, solve, expm, he, brent, linspace, CMat, CLU, cexp, warn } = P;
  const err = text => { throw new Error(text); };
  const PI = Math.PI;

  // ---------------------------------------------------------------- the network by itself
  /* (1 + s lead)/((1 + s lag1)(1 + s lag2)...) as z' = F z + G w, v = H z + J w. Without a lag it has no such form, and
     v = w + lead dw/dt. */
  function chain(lead, lags) {
    const n = lags.length, F = zeros(n, n), G = new Float64Array(n), H = new Float64Array(n); let J = 1;
    lags.forEach((tau, j) => {                     // the input of a stage: H z + J w so far
      for (let i = 0; i < n; i++) F.set(j, i, H[i]/tau);
      F.plus(j, j, -1/tau); G[j] = J/tau;
      const k = j === 0 ? lead/tau : 0;            // the first stage takes the lead with it
      for (let i = 0; i < n; i++) H[i] *= k; J *= k; H[j] += 1 - k;
    });
    return { F, G, H, J, n };
  }
  /* The states of a chain after the time t with the input a + b t, from z on; exact. */
  function after(q, z, a, b, t) {
    const n = q.n, M = put(zeros(n + 2, n + 2), q.F, 0, 0); for (let i = 0; i < n; i++) M.set(i, n, q.G[i]); M.set(n, n + 1, 1);
    return mv(expm(M, t), cat(z, [a, b])).slice(0, n);
  }
  const plusI = (M, sg) => { const n = M.r, S = zeros(n, n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S.set(i, j, (i === j ? 1 : 0) + sg*M.get(i, j)); return S; };
  /* What a comparator behind such a chain gets of a signal w that rises by up volts per second from w0: at the trip t1 after the
     turn-on the signal v, its slope S, the part of an error of the current that it shows, and z0, the states of the chain at the
     turn-on. Without o w starts from nothing at every turn-on. With o = {ton, T, down} it falls with down after ton, never stops,
     and the error is one that changes its sign in every period (the pattern of a current loop on its limit). */
  function seen(lead, lags, w0, up, t1, o) {
    if (!lags.length) return { v: w0 + up*(t1 + lead), S: up, part: 1, z0: new Float64Array(0) };
    const q = chain(lead, lags), O = new Float64Array(q.n); let z0 = O, x0 = O, t = t1;
    if (o) {
      const Phi = expm(q.F, o.T);
      z0 = solve(plusI(Phi, -1), after(q, after(q, O, w0, up, o.ton), w0 + up*o.ton, -o.down, o.T - o.ton));
      x0 = P.scaled(solve(plusI(Phi, 1), after(q, O, 1, 0, o.T)), -1); t = o.T;
    }
    const x1 = after(q, x0, 1, 0, t), z = after(q, z0, w0, up, t1), w = w0 + up*t1;
    return { v: dot(q.H, z) + q.J*w, S: dot(q.H, lin(mv(q.F, z), q.G, w)) + q.J*up, part: dot(q.H, x1) + q.J, z0 };
  }
  /* The inductance of a shunt in the lead of the switch turns the edge of the current into a spike. The blanking time that the
     comparator needs because of it: up to the last instant before t1 at which signal and ramp together are at Vc. */
  function spike(lead, lags, w0, up, t1, Se, Vc) {
    if (!lags.length || lead <= lags[0]) return 0;                         // no spike, or one without a width
    const over = t => seen(lead, lags, w0, up, t).v + Se*t - Vc, ts = linspace(0, 0.98*t1, 200), hit = ts.map(t => over(t) >= 0), k = hit.lastIndexOf(true);
    return k < 0 ? 0 : k === ts.length - 1 ? ts[k] : brent(over, ts[k], ts[k + 1], 1e-13);
  }

  // ---------------------------------------------------------------- a shunt with filter and amplifier
  /* Rs: the resistor, Ls its inductance, RC the time constant of the filter, fa the bandwidth of the amplifier in Hz (-3 dB) or a
     list with one entry for every pole. place: "switch", in the lead of the switch, where the signal starts from zero in every
     period; "inductor", in line with the inductor, where it never stops; "low", under the lower switch of a synchronous buck
     converter, whose valley is held at the clock and continued with a ramp made from the voltages, ke times as steep as the true
     on-slope. Ri stays the volts per ampere at the comparator, and the amplifier's gain is Ri/Rs. */
  class Shunt {
    constructor(p) {
      P.take(this, p, "Rs", { Ls: 0, RC: 0, fa: null, place: "switch", ke: 1 });
      P.need({ Rs: this.Rs, ke: this.ke }); P.nonneg({ Ls: this.Ls, RC: this.RC }); P.given({ fa: this.fa });
      if (!["switch", "inductor", "low"].includes(this.place)) err("a shunt lies in the lead of the switch, in line with the inductor, or under the lower switch");
      this.lead = this.Ls/this.Rs;                 // by this time the inductance puts the signal ahead of the current, and by these it is held back
      this.lags = (this.RC > 0 ? [this.RC] : []).concat(P.has(this.fa) ? P.arr(this.fa).map(f => 1/(2*PI*f)) : []).sort((a, b) => b - a);
      this.late = this.lags.reduce((a, b) => a + b, 0) - this.lead;        // what is left: the comparator reads the current as it was so long ago
    }
    /* The winding resistance Rw of the inductor L in the place of a shunt, with a resistor and a capacitor across the inductor. */
    static winding(L, Rw, RC, fa) { return new Shunt({ Rs: Rw, Ls: L, RC, fa: fa || null, place: "inductor" }); }
    gain(Ri) { return Ri/this.Rs; }
  }
  const where = (c, sw, inductor) => !c.shunt || c.shunt.place === "switch" ? sw : c.shunt.place === "low" ? [["Q2", -1]] : inductor;       // what the comparator of c is connected to
  const between = c => c.shunt ? { tf: c.shunt, z0: c.z0, tspike: c.tbmin || 0 } : { tf: c.tf || 0 };                                       // and through what, for a Circuit
  /* Puts the shunt into the converter c, whose hand values have been worked out without it. The attributes then are what the
     comparator gets: Vc, mcDp, Qp and what follows from them. c.seen is the part of an error of the current that it is shown, and
     c.twin the converter without a shunt that the hand models take in the place of c: with the gain Ri seen, with a ramp that makes
     up for what the filter has not settled, and with the lag late. */
  function behindShunt(c) {
    const sh = c.shunt; c.twin = null; c.seen = 1; c.extra = 0; c.tbmin = 0; c.z0 = null;
    if (!P.has(sh)) return;
    const buck = c instanceof P.Buck, isolated = c instanceof P.Forward || c instanceof P.ActiveClamp || c instanceof P.PushPull, prim = !isolated || c.side === "primary", N = c.N || 1;
    if (!(sh instanceof Shunt)) err("a shunt is described by Rs, Ls, RC, fa and place");
    if (c.ct || c.tf) err("give the filter with the shunt, and not a filter or a current transformer beside it");
    if (sh.place === "low" && !(buck && !c.diode && N === 1)) err("the lower switch can carry the shunt of one phase of a synchronous buck converter");
    if (sh.place === "inductor" && !(buck || c instanceof P.Boost || !prim)) err(isolated ? "a shunt at the output inductor needs its controller on the secondary side" : "this converter has no inductor whose current could be sensed all the time: the shunt lies in the lead of the switch");
    if (sh.place === "switch" && !prim) err("on the secondary side the shunt is in line with the inductor");
    if (buck && N > 1 && sh.place === "inductor" && !sh.lags.length) err("several phases: give the shunt its filter or its amplifier");
    if (buck && N > 1 && sh.place === "switch") err("several phases have their shunts in line with the inductors here: for shunts in the leads of the switches take the equivalent phase, with L/N and Ri/N");
    const { lead, lags } = sh, { Ri, Se, td } = c, T = c.TL || c.Ts, Rs = isolated && !prim ? c.Rs : Ri, ton = c.ton, top = isolated && prim ? c.Ip : c.Ipk, up = c.Sn + (isolated ? c.Sm : 0), t1 = Math.max(ton - td, 0), w0 = Rs*top - up*ton, off = T - ton, ccm = c instanceof P.Flybuck || c.ccm;
    let q, late = sh.late, slow = false;
    if (sh.place === "low") {                      // the valley, late by the lags; then the ramp
      const a = seen(lead, lags, Rs*top, -c.Sf, off), S = sh.ke*c.Sn, k = chain(lead, lags), z = lags.length ? after(k, new Float64Array(k.n), Rs*top, -c.Sf, off) : [];
      q = { v: a.v + S*t1, S, part: a.part, z0: cat(z, [a.v]) }; late = 0;
      if (lags.length && Rs*top*dot(k.H, mv(expm(k.F, off), k.G)) > 0.03*(S + Se)) warn("the amplifier is too slow for a sample of the valley: the off-time is only " + (off/lags.reduce((x, y) => x + y, 0)).toFixed(1) + " of its time constants. Its output then depends on the instant at which the off-time has begun, which the hand model leaves out: use the exact model");
    } else if (sh.place === "inductor" && ccm) {
      // the network follows a slow change of the current in full, the ripple only as seen; one that is slow against the period
      // (the winding resistance behind its RC) is not late
      q = seen(lead, lags, w0, up, t1, { ton, T, down: c.Sf }); slow = lags.length > 0;
      if (slow && lags[0] > 3*T) late = lags.slice(1).reduce((x, y) => x + y, 0);
    } else {                                       // from nothing at every turn-on; t1 - late is how far a ramp has come
      q = seen(lead, lags, w0, up, t1);
      if (lags.length) late = t1 - seen(lead, lags, 0, 1, t1).v/q.part;
      if (sh.place === "inductor" && lags.length && lags[0] > 0.2*T) { c.unsettled = true; return; }        // it has not settled before the next clock
    }
    c.Vc += q.v - (Rs*top - up*td); c.seen = q.part; c.z0 = q.z0;
    if (sh.place === "switch") { c.tbmin = spike(lead, lags, w0, up, t1, Se, c.Vc); if (c.tbmin > 0) c.tbmin += Math.max(P.has(c.tc2) ? c.tc2 : c.tc || 0, 0); }        // and as long as the current needs to come up
    c.extra = q.S - q.part*up;                     // what the network adds to the ramp
    const h = c.twin = P.quiet(() => new c.constructor(Object.assign({}, c.given.p, { shunt: null, Ri: Ri*q.part, Se: Se + c.extra }, buck ? { mc: null } : { tf: { net: late } })));       // (c itself has said what there is to say)
    if (buck) { h.tf = late; h.eps += h.Rseries*late/h.L; if (!ccm) P.packet(h, 1, late, null); }
    if (sh.place === "low") h.ramped = [(sh.ke - 1)*t1/c.L, sh.late/c.L];                                   // the ramp follows vg - vo with ke, not with 1
    if (slow) { h.follow = Object.assign(chain(lead, lags), { seen: q.part, T, lead, lags, late }); if (P.has(h.Kdc)) h.Kdc = P.pocket(h, cx(0, 1e-3))[0].re; }
    for (const k of ["mcDp", "Qp", "mc", "Kdc", "eps", "gx", "Rx", "Ry", "inv_Rx", "gon", "Roff", "wp", "gvc", "gpk", "geq", "t1", "tlag", "_damp"]) if (P.has(h[k])) c[k] = h[k];
    if (Se !== 0 && c._damp) P.undamped(c);
  }
  /* What a network behind a current that never stops shows of a change of that current at the frequency s, against what it shows of
     the ripple (c.seen). The part of the current that the comparator sets moves in steps, one at every trip, and the network has the
     period in between to follow it: Hd. The part that the voltages set moves all the time: Hs. Returns [Hd/seen, what the difference
     of the two adds to m_c D' in 1/Rx], or null where nothing of the kind is there. */
  function settling(c, s) {
    const f = c.follow; if (!f) return null;
    if (s.re === 0 && s.im === 0) s = cx(0, 1e-3);
    const n = f.n, T = f.T, x = cexp(s.mul(-T)), Phi = f.Phi || (f.Phi = expm(f.F, T)), Gam = f.Gam || (f.Gam = solve(f.F, lin(mv(Phi, f.G), f.G, -1)));
    const K = new CMat(n, n), b = new CMat(n, 1); for (let i = 0; i < n; i++) { b.re[i] = Gam[i]; for (let j = 0; j < n; j++) { K.re[i*n + j] = (i === j ? 1 : 0) - x.re*Phi.get(i, j); K.im[i*n + j] = -x.im*Phi.get(i, j); } }
    const r = new CLU(K).solve(b); let Hd = cx(f.J), Hs = s.mul(f.lead).add(1); for (let i = 0; i < n; i++) Hd = Hd.add(cx(r.re[i], r.im[i]).mul(f.H[i]));
    for (const tau of f.lags) Hs = Hs.div(s.mul(tau).add(1));
    const He = he(s.mul(T)); return [Hd.mul(1/f.seen), He.mul(Hd).sub(Hs).mul(1/f.seen).sub(He).add(1).div(s.mul(T)).sub(f.late/T)];
  }

  // ---------------------------------------------------------------- the current transformer
  /* Current transformer for the sensed current of an isolated converter: one turn in the common return lead of the
     transistors whose current is sensed, and on the other side of the barrier a winding of N turns with the inductance
     L. A diode (VF, rF) leads its current to the burden resistor, and a clamp of the voltage Vz resets the core while
     the transistors are off. Ri stays the volts per ampere of primary current; the burden resistor is Rb = N Ri. sync: a
     transistor in the place of the diode, on together with the primary switches. Other ways to reset the core, alone (Vz null)
     or together with the clamp: Rr, a resistor across the winding; Vr behind Rr, a supply that drives the core below zero (the
     diode then sits in the ground lead of the winding); Cw, the capacitance of the winding, with which the core swings back by
     itself (Rr is then what damps that swing). */
  class CurrentTransformer {
    constructor(p) {
      P.take(this, p, "N L", { VF: 0.5, rF: 0, Vz: 10, sync: false, Rr: null, Vr: 0, Cw: 0 });
      const { N, L, VF, rF, Vz, Rr, Vr, Cw } = this;
      P.need({ N, L }); P.nonneg({ VF, rF, Vr, Cw }); P.given({ Vz, Rr });
      if (!P.has(Vz) && !P.has(Rr) && Cw === 0) err("nothing resets the core: give a clamp, a resistor across the winding or the capacitance of the winding");
      if (Vr > 0 && (!P.has(Rr) || this.sync)) err("a supply resets the core through a resistor, with a diode in the ground lead of the winding");
      if (Vr > 0 && P.has(Vz) && Vr >= Vz) err("the reset supply of " + P.said(Vr) + " V would stand at the clamp of " + P.said(Vz) + " V all the time");
      this.Von = this.sync ? 0 : VF;
      this.limit = P.has(Vz) ? Vz : Infinity;
      this.decays = P.has(Rr) && (Vr > 0 || Cw === 0 || Rr < 0.7*Math.sqrt(L/Cw));       // the resistor empties the core, or the winding swings with its capacitance
    }
    load(Ri) { const g = 1/(this.N*Ri + this.rF); return [g + (P.has(this.Rr) && !(this.Vr > 0) ? 1/this.Rr : 0), g]; }       // conductance that the winding sees during the pulse, and the burden's part of it
    tau(Ri) { return this.L*this.load(Ri)[0]; }                            // time constant with which the signal droops
    /* Voltage of the burden resistor at the time t after a transistor has closed on the primary current i0, which then
       rises with m amperes per second. im0: magnetizing current of the core at the turn-on, in the winding of N turns. */
    signal(Ri, i0, m, t, im0) {
      const [G, g] = this.load(Ri), tau = this.L*G, E = Math.exp(-t/tau), v = ((i0/this.N + this.Von*g - (im0 || 0))*E + m*tau/this.N*(1 - E))/G;
      return this.N*Ri*g*(v - this.Von);
    }
    slope(Ri, m, vb) { const [G, g] = this.load(Ri), Rb = this.N*Ri; return Rb*g/G*(m/this.N - (vb/(Rb*g) + this.Von)/this.L); }         // slope of that voltage when it is vb
    /* The off-time: [magnetizing current at its end if it begins with im, the time in which the core is empty for the first time,
       the largest voltage across the winding]. */
    reset(Ri, im, Toff) {
      const { L, Vr, limit: lim } = this;
      if (this.decays) {
        const R = this.Rr + (Vr > 0 ? this.N*Ri : 0), top = Vr + R*im; let t = 0, i = im;                   // towards -Vr/R, time constant L/R
        if (top > lim) { i = Math.max((lim - Vr)/R, 0); t = L*(im - i)/lim; }                               // first the clamp
        if (t >= Toff) return [im - lim*Toff/L, L*im/lim, lim];
        return [(i + Vr/R)*Math.exp(-(Toff - t)*R/L) - Vr/R, i > 0 ? (Vr > 0 ? t + L/R*Math.log1p(R*i/Vr) : Infinity) : 0, Math.min(Math.abs(top), lim)];
      }
      if (this.Cw > 0) {                           // it swings back, then through the diode back towards zero
        const [t, i, top] = this.swing(im); if (t >= Toff) return [i, t, top];
        const [G, g] = this.load(Ri); return [Math.min(this.VF*g - (this.VF*g - i)*Math.exp(-(Toff - t)/(G*L)), 0), t, top];
      }
      return [Math.max(im - lim*Toff/L, 0), L*im/lim, lim];
    }
    /* The winding and its capacitance, left alone with the current im: [the time until the voltage is back at zero, the current of
       the core then, which has changed its sign, the largest voltage]. A resistor takes a part away, and a clamp cuts the swing. */
    swing(im) {
      const { L, Cw, limit: lim } = this, z = Math.sqrt(L/Cw), d = P.has(this.Rr) ? 0.5*z/this.Rr : 0, q = Math.sqrt(1 - d*d), w = q/Math.sqrt(L*Cw), keep = a => Math.exp(-a*d/q), top = im*z*keep(Math.acos(d));
      return top <= lim ? [PI/w, -im*keep(PI), top] : [0.5*PI/w + L*im/lim, -lim/z*keep(0.5*PI), lim];
    }
    /* The time after the turn-off in which the core comes to rest if it was at im. If the off-time is shorter, the core remembers
       the last pulse. */
    back(Ri, im) {
      if (this.decays) return 5*this.L/(this.Rr + (this.Vr > 0 ? this.N*Ri : 0));
      if (this.Cw > 0) { const [t, i] = this.swing(im); return this.VF > 0 ? t + this.L*Math.abs(i)/this.VF : Infinity; }
      return this.L*im/this.Vz;
    }
    /* Magnetizing current at the turn-on and at the turn-off of every period. */
    steady(Ri, i0, m, ton, Toff) {
      let a = 0, b = 0;
      for (let k = 0; k < 200; k++) { b = (i0 + m*ton)/this.N - this.drawn(Ri, i0, m, ton, a); const last = a; a = this.reset(Ri, b, Toff)[0]; if (Math.abs(a - last) <= 1e-12*(Math.abs(b) + 1e-12)) break; }
      return [a, b];
    }
    drawn(Ri, i0, m, t, im0) { const [G, g] = this.load(Ri), v = this.signal(Ri, i0, m, t, im0)/(this.N*Ri*g) + this.Von; return v*G - this.Von*g; }        // current that leaves the winding: to the burden and into a resistor across it
    place(net, sense, Ri, guess) {                 // between the sources of the sensed transistors and the return
      const names = sense.map(q => q[0]), p = net._n("ct_p"), back = this.Vr > 0, [a, b] = back ? ["ct_b", "ct_2"] : ["ct_1", "0"];          // the ends of the winding
      for (const d of net.dev) if (names.includes(d.name)) { d.a = p; d.r = Math.max(d.r, 1e-4); }       // (0.1 mOhm: a reverse current through two ideal devices has no answer)
      net.W("ct_p", "0", 1, "Wct", "ct_c"); net.L("ct_c", "0", this.L/this.N**2, "ict"); net.W(a, b, this.N, "Wcs", "ct_c");
      if (this.sync) net.Q("ct_b", "ct_1", "Dct", Math.max(this.rF, 1e-3), this.VF);
      else if (back) { net.D("0", "ct_2", "Dct", this.VF, this.rF); net.V("ct_v", "0", "Vr", { one: this.Vr }); }
      else net.D("ct_1", "ct_b", "Dct", this.VF, this.rF);
      net.R("ct_b", "0", this.N*Ri, "Rb");
      if (P.has(this.Vz)) net.D(b, a, "Dz", this.Vz, this.Cw > 0 ? 10 : 0);                                 // (10 Ohm where a capacitance lies across it)
      if (P.has(this.Rr)) net.R(back ? "ct_v" : a, b, this.Rr, "Rr");
      if (this.Cw > 0) { net.C(a, b, this.Cw, "vct"); guess.vct = 0; }
      guess.ict = 0;
      return [["Rb", this.N]];
    }
  }

  Object.assign(P, { chain, after, seen, spike, Shunt, where, between, behindShunt, settling, CurrentTransformer });
});

