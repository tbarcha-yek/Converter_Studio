
/* boost.js - the converters with a right-half-plane zero: boost (Chapter 22), buck-boost (23), flyback (24); the
   flybuck bias supply (28); the input filter (25); the TL431 with its optocoupler (29); compensators from their parts.
   A port of pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { cx, cexp, he, ex, brent, fmin, logspace, linspace, Net, Circuit, warn, has, need, nonneg, given, finite, part, one, take, stage2, blank, command, setQp, undamped, bank, Zload, behind, feeds, firstOf, beyond, znet, outlet, source, load, second, side, droop,
    solved, start, lagOf, powerDevices, where, between, behindShunt } = P;
  const err = text => { throw new Error(text); };
  const PI = Math.PI;

  // ---------------------------------------------------------------- boost
  /* Peak current-mode control in continuous conduction. The inductor lies in the input, and the output is fed only while
     the switch is off. Ri: volts per ampere of switch current. Attributes: D, IL, dIL, Ipk, Iv, Von and Voff, Vc, the
     slopes Sn and Sf, mcDp, Qp, and the constants of the model: gon and Roff of the one-line law in von and voff, Re
     (resistance in the inductor's path), eps, Gp (the stage as a load on its own output), wrz (the right-half-plane zero,
     rad/s), Kdc, wp, wz, geq (one volt more at the input acts on the output as geq amperes less load would), Iocrit. */
  class Boost {
    constructor(p) {
      take(this, p, "Vg Vo L C Rc R Fs Ri", { Se: 0, RL: 0, Ron: 0, VF: 0, rF: 0, td: 0, tb: 0, tf: 0, Dmax: 0.9, Lf: null, RLf: 0, Cf: null, Rcf: 0, shunt: null });
      const { Vg, Vo, L, C, Rc, R, Fs, Ri, Se, RL, Ron, VF, rF, td, tb } = lagOf(this);
      one({ C, Rc }); need({ Vg, Vo, L, C, R, Fs, Ri }); nonneg({ Rc, RL, Ron, VF, rF, td, tb }); stage2(this); finite({ Se }); part({ Dmax: this.Dmax });
      this.Ts = 1/Fs; this.N = 1; behind(this); this.cg = this.gain();
      this.byHand();
      behindShunt(this);
    }
    gain() { return 1; }                           // voff = vo - cg vg + drops
    volts(D) {                                     // inductor voltages for a duty cycle D
      const IL = this.Io/(1 - D);
      return [IL, this.Vg - (this.RL + this.Ron)*IL, this.Vo + this.Rc*D*IL + this.VF + (this.rF + this.RL)*IL - this.cg*this.Vg];
    }
    byHand() {
      const { Ts, L, Ri, Se, td, tf } = this, bal = D => { const [, a, b] = this.volts(D); return D*a - (1 - D)*b; }, ds = linspace(1e-4, 0.995, 400), b = ds.map(bal), k = b.findIndex((v, i) => i + 1 < b.length && v < 0 && b[i + 1] >= 0);
      if (this.cg && this.Vo <= this.Vg) err("a boost converter needs Vo above Vg");
      if (k < 0) err("no operating point: the losses are too high for this output");
      const D = this.D = brent(bal, ds[k], ds[k + 1], 1e-14), Dp = this.Dp = 1 - D, [IL, Von, Voff] = this.volts(D), Vap = Von + Voff;
      Object.assign(this, { IL, Von, Voff, Vap }); this.dIL = Von*D*Ts/L; this.Ipk = IL + this.dIL/2; this.Iv = IL - this.dIL/2; this.ccm = this.Iv > 0;
      this.Sn = Ri*Von/L; this.Sf = Ri*Voff/L; this.ton = D*Ts;
      this.Vc = Ri*this.Ipk - this.Sn*(td + tf) + Se*(D*Ts - td);
      this.mcDp = (this.Sn + Se)/(this.Sn + this.Sf); this.mc = 1 + Se/this.Sn;
      setQp(this, this.mcDp, Se !== 0);
      this.gon = (D*Ts/L)*(this.mcDp - 1 + D/2) + (td + tf)/L; this.Roff = L/(Dp*Ts*(this.mcDp - Dp/2));
      const ron = this.RL + this.Ron, roff = this.rF + this.RL + this.Rc*D;
      this.Re = D*ron + Dp*roff; this.eps = this.gon*ron + roff/this.Roff; this.Gp = Dp*IL/Vap; this.Do = Dp - this.Re*IL/Vap; this.wrz = this.Do*Vap/(L*IL);
      this.ag = D + this.cg*Dp; this.gg = this.gon + this.cg/this.Roff;    // what vg adds to the volt-seconds, and to the law
      const gl = 1/this.Rdc + this.Gp + this.Do/(this.Roff*(1 + this.eps));
      this.Kdc = this.Do/(Ri*(1 + this.eps)*gl)*(this.R/this.Rdc); this.wp = gl/this.Cdc; this.wz = this.Rc > 0 ? 1/(this.Rc*this.C) : Infinity;
      this.geq = this.ag*IL/Vap + this.Do*this.gg/(1 + this.eps); this.Iocrit = Dp*this.dIL/2;
    }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (0.5 + 1/(PI*(Qp || 1)))*(this.Sn + this.Sf) - this.Sn; }
    Znet(s) { return znet(this, s); }
    /* Hand model: the one-line law in von and voff, and the output current D' iL - IL d with its right-half-plane zero. */
    pocket(s, at) {
      if (this.twin) return this.twin.pocket(s, at);
      if (!this.ccm) err("below " + this.Iocrit.toFixed(2) + " A the inductor current reaches zero: the hand model is for continuous conduction, use the exact model");
      blank(this.D*this.Ts - this.td, this.tb); command(this, this.D*this.Ts - this.td); undamped(this);
      const Zn = this.Znet(s), Z = Zn[0], fol = P.settling(this, s), He = he(s.mul(this.Ts)), q = (fol ? He.mul(fol[0]) : He).add(s.mul(this.Ts*this.mcDp)).add(this.eps), N = s.mul(-1/this.wrz).add(1).mul(this.Do), den = q.mul(Z.mul(this.Gp).add(1)).add(Z.mul(N).mul(1/this.Roff));
      return beyond(this, Zn, at, [cexp(s.mul(-this.td)).mul(Z).mul(N).div(den.mul(this.Ri)), Z.mul(N.mul(this.gg).add(q.mul(this.ag*this.IL/this.Vap))).div(den), Z.mul(q).div(den)]);
    }
    place(net, src, guess, cpl) {
      source(net, src, guess, this.Vg, this.Vo*this.Io);
      net.L("in", "sw", this.L, "iL", this.RL); net.Q("sw", "0", "Q1", this.Ron); net.D("sw", feeds(this), "D1", this.VF, this.rF); outlet(net, this, cpl, guess);
    }
    circuit(src, cpl) {
      const net = new Net(), guess = { iL: Math.max(this.Iv, 0) };
      this.place(net, src, guess, cpl);
      return new Circuit(net, [[["clk", 0, { Q1: 1 }], ["trip", this.td, { Q1: 0 }]]], { Q1: 0 }, this.Ts, this.Ri, where(this, [["Q1", 1]], [["iL", 1]]), this.Vg, this.Vload, Object.assign(between(this), { Se: this.Se, tb: this.tb, Dmax: this.Dmax, guess, Vc0: this.Vc }, firstOf(this)));
    }
    exact(comp, o) {
      const c = start(solved(this, o)), k = c.names.indexOf("D1"); c.D = (c.ttrip[0] + this.td)/this.Ts;
      c.Ds = c.orbit.log.reduce((a, sg) => a + (sg.key[k] ? sg.dur : 0), 0)/this.Ts;
      return comp ? c.close(comp, o && o.sense) : c;
    }
  }
  /* Inverting buck-boost (Chapter 23). Vo is the magnitude of the output voltage, which is negative against the input's
     return; IL is the sum of the input current and the load current. */
  class BuckBoost extends Boost {
    gain() { return 0; }
    /* Node a is the common rail, node "0" the negative output: v(a) = |vo|. A second stage has its inductor in the common rail here;
       it belongs into the other one, and for the load, which has no other connection, that is the same circuit. */
    place(net, src, guess, cpl) {
      const a = feeds(this);
      source(net, src, guess, this.Vg, this.Vo*this.Io, a);
      net.Q("in", "sw", "Q1", this.Ron); net.L("sw", a, this.L, "iL", this.RL); net.D("0", "sw", "D1", this.VF, this.rF); outlet(net, this, cpl, guess);
    }
  }

  // ---------------------------------------------------------------- flyback
  /* Continuous or discontinuous conduction. n = Ns/Np. Lm, Llk: magnetizing and leakage inductance, both seen from the
     primary. Ri: volts per ampere of primary current. Rcl, Ccl: resistor and capacitor of the clamp between the switch node
     and the input (needed if Llk > 0 and kind is "clamp"; "two": two switches, whose clamp diodes return the energy).
     Attributes, primary side: Ipk and Iv (peak and valley of the magnetizing current), D and ton, Vc, the slopes Sn and Sf,
     mc, Vcl (clamp voltage above the input), Pcl, fcl, tc and tc2 (commutation after turn-off and after turn-on). Seen from
     the secondary, as the converter of Chapter 23 with n Vg, n Ri and L = n^2 Lm: IL, Von, Voff, Vap, Vor = Voff/n; Ds is the
     part of the period in which the rectifier conducts. n2 ... rF2: a second, isolated output. */
  class Flyback {
    constructor(p) {
      take(this, p, "Vg Vo n Lm C Rc R Fs Ri", { Se: 0, Llk: 0, Rpri: 0, Rsec: 0, VF: 0, rF: 0, Rcl: null, Ccl: null, td: 0, tb: 0, tf: 0, Dmax: 0.9, kind: "clamp", ct: null, n2: null, C2: null, Rc2: 0, R2: null,
        Llk1: 0, Llk2: 0, Rsec2: 0, VF2: 0, rF2: 0, Lf: null, RLf: 0, Cf: null, Rcf: 0, shunt: null });
      const { Vg, Vo, n, Lm, C, Rc, R, Fs, Ri, Se, Llk, Rpri, Rsec, VF, rF, Rcl, Ccl, td, tb, kind, n2, C2, Rc2, R2, Llk1, Llk2, Rsec2, VF2, rF2 } = lagOf(this);
      one({ C, Rc }); need({ Vg, Vo, n, Lm, C, R, Fs, Ri }); nonneg({ Rc, Llk, Rpri, Rsec, VF, rF, td, tb }); given({ Rcl, Ccl }); stage2(this); finite({ Se }); part({ Dmax: this.Dmax });
      if (kind !== "clamp" && kind !== "two") err("the flyback converter has one switch with its clamp, or two switches");
      this.side = "primary"; side(this); this.N = 1;
      this.firstOut = { C, Rc, R }; this.second = null;
      if (has(n2)) {
        if (has(this.Lf)) err("a second filter stage is worked out for a flyback converter with one output");
        need({ n2, C2, R2 }); nonneg({ Rc2, Llk1, Llk2, Rsec2, VF2, rF2 }); one({ C2, Rc2 });
        const k = n2/n;                            // both outputs as one, at the voltage Vo
        this.R = 1/(1/R + k*k/R2); this.C = C + k*k*C2; this.Rc = (C*C*Rc + k**2*C2*C2*Rc2)/(C + k*k*C2)**2;
        this.second = { n2, C2, Rc2, R2, Llk1, Llk2, Rsec2, VF2, rF2 }; this.V2 = k*(Vo + VF) - VF2;
      } else if (has(C2) || has(R2) || Llk1 || Llk2) err("a second output needs its turns ratio n2, C2 and R2");
      this.Ts = 1/Fs;
      if (Llk > 0 && kind === "clamp" && !(Rcl && Ccl)) err("with a leakage inductance the converter needs its clamp: give Rcl and Ccl");
      behind(this); this.L = n*n*Lm; this.byHand();
      behindShunt(this);
    }
    /* Clamp voltage above the input and commutation time after turn-off: the resistor takes away the charge that the
       leakage inductance delivers, Vcl/Rcl = Ipk tc/(2 Ts). */
    clamp(Ipk, Vor) {
      if (this.kind === "two") return [this.Vg, this.Llk*Ipk/Math.max(this.Vg - Vor, 1e-3*this.Vg)];          // the diodes hold the winding at -Vg
      if (this.Llk <= 0) return [Infinity, 0];
      const x = 2*this.Llk*Ipk*Ipk*this.Fs*this.Rcl, Vcl = 0.5*(Vor + Math.sqrt(Vor*Vor + x));
      if (x < 1e-9*Vor*Vor) return [Vcl, Ipk > 0 ? 2*Vor/(Ipk*this.Fs*this.Rcl) : 0];                          // hardly any energy in Llk: Vcl near Vor
      return [Vcl, this.Llk*Ipk/(Vcl - Vor)];
    }
    reflected(Is, Io) { return (this.Vo + this.VF + (this.rF + this.Rsec)*Is + this.Rc*(Is - Io))/this.n; }
    onCcm(Io) {                                    // continuous conduction by hand for a load current Io
      const { n, Lm, Llk, Ts, Vg, Vo } = this; let Im = n*Io/(1 - Vo/(Vo + n*Vg)), r, nw;
      for (let it = 0; it < 400; it++) {
        const Vor = this.reflected(Im/n, Io), Vonp = (Vg - this.Rpri*Im)*Lm/(Lm + Llk), De = Vor/(Vonp + Vor), dIm = Vor*(1 - De)*Ts/Lm, Ipk = Im + dIm/2, Iv = Im - dIm/2, [Vcl, tc] = this.clamp(Ipk, Vor), tc2 = Llk*Math.max(Iv, 0)/(Vg + Vor);
        r = { Im, De, Ipk, Iv, Vor, Vonp, Vcl, tc, tc2, D: De + tc2/Ts, Ds: 1 - De, over: null };
        // The charge that two switches send back grows with the square of the peak current: there is a largest load, at
        // which the leakage inductance takes the whole off-time to hand its current over
        if (this.kind === "two") { r.over = Vor >= Vg ? "Vor" : tc + tc2 >= (1 - De)*Ts ? "tc" : null; if (r.over) { r.Iv = Infinity; return r; } }
        nw = (n*Io + 0.5*(Ipk*tc + Iv*tc2)/Ts)/(1 - De);
        if (Math.abs(nw - Im) < 1e-13*Math.abs(Im)) return r;
        Im = it < 60 ? nw : Im + 0.3*(nw - Im);
      }
      // What the resistances and the leakage inductance take grows with the current: there is a largest load, and beyond it
      // no current feeds the output
      if (!(Math.abs(nw - Im) < 1e-6*Math.abs(Im) && r.De > 0 && r.De < 1)) { r.over = "drops"; r.Iv = Infinity; }
      return r;
    }
    onDcm(Io) {                                    // discontinuous conduction by hand
      const { n, Lm, Llk, Ts, Vg } = this, Lp = Lm + Llk;
      if (this.Vo + this.VF <= this.Rc*Io) err("no operating point: the load current takes " + Number((this.Rc*Io).toPrecision(3)) + " V in the resistance of the output capacitor, more than the output voltage");
      const out = Ipk => { const Vor = this.reflected(Ipk/(2*n), Io), [Vcl, tc] = this.clamp(Ipk, Vor), t2 = Lm*Ipk/Vor; return [Ipk*(t2 - tc)/(2*n*Ts), Vor, Vcl, tc, t2]; };
      let lo = 1e-9, top = 1e4;
      if (this.kind === "two") {
        // The output gets nothing once Vor has reached Vg Lm/(Lm + Llk): the packets grow with the peak current up to a
        // largest one and shrink again. The operating point is on the rising side, found by a scan from below.
        const v0 = (this.Vo + this.VF - this.Rc*Io)/n, dv = (this.rF + this.Rsec + this.Rc)/(2*n*n), vmax = Vg*Lm/Lp;
        if (v0 >= vmax) this.noPass(v0);
        if (dv > 0) top = Math.min(top, (vmax - v0)/dv);
        const xs = logspace(1e-6, 1, 241).map(x => x*top), k = xs.findIndex(x => out(x)[0] > Io);
        if (k < 0) this.noPass(vmax);
        lo = k ? xs[k - 1] : 1e-9; top = xs[k];
      }
      else if (out(top)[0] <= Io) err("no operating point at this load: " + (this.Rcl ? "the clamp resistor, Rcl = " + Number(this.Rcl.toPrecision(3)) + " ohm, or " : "") + "the resistances of the secondary side take the energy meant for the output");
      const Ipk = brent(x => out(x)[0] - Io, lo, top, 1e-15, 1e-14), [, Vor, Vcl, tc, t2] = out(Ipk), Vonp = (Vg - this.Rpri*Ipk/2)*Lm/Lp, ton = Lm*Ipk/Vonp;
      return { Ipk, Iv: 0, Vor, Vonp, Vcl, tc, tc2: 0, ton, D: ton/Ts, Ds: t2/Ts, Im: Ipk/2 };
    }
    noPass(Vor) { err("the reflected output voltage, " + Vor.toFixed(2) + " V, is not below the input voltage, " + this.Vg.toFixed(2) + " V: the clamp diodes of a two-switch flyback converter would send the stored energy back to the input. Give the secondary more turns"); }
    byHand() {
      const { n, Lm, Ts, Ri, Se, td, tf, Io, Vg, Vo, Llk } = this, two = this.kind === "two";
      if (two && (Vo + this.VF)/n >= Vg) this.noPass((Vo + this.VF)/n);
      let o = this.onCcm(Io);
      if (o.over === "Vor") this.noPass(o.Vor);
      if (o.over === "tc") err("the hand model finds no operating point at this load: the leakage inductance would take the whole off-time to hand its current over to the secondary. Give the secondary more turns");
      this.ccm = o.Iv > 0 && !o.over;
      if (o.over) {                                // discontinuous, or not at all
        const d = this.onDcm(Io);
        if (!(d.Vonp > 0 && d.D + d.Ds <= 1)) err("no operating point at this load: with more current the resistances, the leakage inductance and its clamp take more than the output gains. Lower them or the load, or raise the input voltage");
      }
      this.Iocrit = NaN;                           // the load at which the mode changes, searched around the ideal converter's
      const Dp0 = n*Vg/(n*Vg + Vo), xs = logspace(1e-2, 1e2, 81).map(x => x*Vo*Dp0**2*Ts/(2*this.L)), iv = xs.map(x => this.onCcm(x).Iv), k = iv.findIndex((v, i) => i + 1 < iv.length && v <= 0 && iv[i + 1] > 0);
      if (k >= 0) this.Iocrit = brent(x => { const v = this.onCcm(x).Iv; return isFinite(v) ? v : 1e9; }, xs[k], xs[k + 1], 1e-12);
      if (!this.ccm) o = this.onDcm(Io);
      for (const q of ["Ipk", "Iv", "Vcl", "tc", "tc2", "D", "Ds", "Vor", "Vonp"]) this[q] = o[q];
      if (two && this.Vor >= Vg) this.noPass(this.Vor);
      this.ton = this.D*Ts; this.Von = n*o.Vonp; this.Voff = n*o.Vor; this.Vap = this.Von + this.Voff;         // across Lm, seen from the secondary
      this.Sn = Ri*o.Vonp/Lm; this.Sf = Ri*o.Vor/Lm;
      droop(this, this.Ipk, this.Sn, this.ton, Ts - this.ton);
      this.mc = 1 + (Se - this.Sd)/this.Sn; this.wz = this.Rc > 0 ? 1/(this.Rc*this.C) : Infinity;
      this.Vc = Ri*this.Ipk - this.Vd - this.Sn*(td + tf) + Se*(this.ton - td);
      // The clamp. Its resistor carries Icl. Per ampere of peak current and per volt of Vor it keeps tc/Ts and acl from the
      // output while its voltage is held; that voltage follows slowly, and the part Hcl0/(1 + s/(2 pi fcl)) is given back.
      this.Pret = this.avg = this.Icl = this.Pcl = this.acl = this.Hcl0 = 0; this.fcl = 1;
      if (Llk > 0 && two) {                        // two switches: the clamp diodes carry Icl back into the input
        this.Icl = this.Ipk*this.tc/(2*Ts); this.Pret = this.Vcl*this.Icl; this.acl = this.Icl/(this.Vcl - this.Vor); this.avg = this.acl/n;
      } else if (Llk > 0) {
        this.Icl = this.Vcl/this.Rcl; this.Pcl = this.Vcl*this.Icl; this.acl = this.Icl/(this.Vcl - this.Vor);
        const g = 1/this.Rcl + this.acl; this.Hcl0 = this.acl/g; this.fcl = g/(2*PI*this.Ccl);
      }
      if (this.ccm) this.smallCcm(o); else this.smallDcm();
      if (two) {
        const span = this.ccm ? (1 - o.De)*Ts : this.Ds*Ts;
        if (this.tc > 0.1*span) warn("the leakage inductance takes " + (100*this.tc/span).toFixed(0) + " % of the rectifier's conduction time to hand its current over: Vg - Vor = " + (Vg - this.Vor).toFixed(2) + " V is small, and the hand model of two switches is no longer accurate there: use the exact model");
      }
    }
    Hcl(s) { return s.mul(1/(2*PI*this.fcl)).add(1).inv().mul(this.Hcl0); }
    /* Warn, once, that two outputs are not one above a few kilohertz. Each capacitor then has only its own share of the
       current, and the regulated one's share of the current may be larger or smaller than its share of the capacitance. */
    parted() {
      if (!this.second || this.told) return;
      this.told = true;
      const off = 20*Math.log10(this.R*this.C/(this.firstOut.R*this.firstOut.C)), way = Math.abs(off) < 1 ? "" : ", and vo/vc is " + (off > 0 ? "higher" : "lower") + " than this model says, by something like " + Math.abs(off).toFixed(0) + " dB";
      warn("the hand model takes the two outputs for one. Above a few kilohertz, at light load far below that, their capacitors part" + way + ": use the exact model there");
    }
    smallCcm(o) {                                  // constants of the model of Chapter 23, seen from the secondary
      const { n, Lm, Llk, Ts, L, Se, Vap } = this, De = this.De = o.De, Dp = this.Dp = 1 - De, IL = this.IL = o.Im/n;
      this.kL = Lm/(Lm + Llk); this.dIL = this.Voff*Dp*Ts/L; this.mcDp = (this.Sn + Se - this.Sd)/(this.Sn + this.Sf);
      setQp(this, this.mcDp, Se !== 0);
      this.gon = (De*Ts/L)*(this.mcDp - 1 + De/2) + (this.td + this.tf)/L; this.Roff = L/(Dp*Ts*(this.mcDp - Dp/2));
      const ron = n*n*this.Rpri*this.kL, roff = this.rF + this.Rsec + this.Rc*De;
      this.Re = De*ron + Dp*roff; this.eps = this.gon*ron + roff/this.Roff;
      this.a2 = this.Iv*this.tc2/(2*(this.Vg + this.Vor)*n*Ts);            // what the commutation after turn-on gives back per volt of Vg + Vor
      this.Do = Dp - (this.tc + this.tc2)/Ts - this.Re*IL/Vap; this.Gp = Dp*IL/Vap + this.acl/n**2 - this.a2/n;       // with the clamp voltage held (above fcl); at dc: Do0, Gp0
      this.Do0 = this.Do + this.tc/Ts*this.Hcl0; this.Gp0 = this.Gp - this.acl/n**2*this.Hcl0; this.wrz = this.Do*Vap/(L*IL);
      const gl = 1/this.Rdc + this.Gp0 + this.Do0/(this.Roff*(1 + this.eps));
      this.Kdc = this.Do0/(n*this.Ri*(1 + this.eps)*gl)*(this.R/this.Rdc); this.wp = gl/this.Cdc;
      this.geq = n*this.kL*(De*IL/Vap + this.Do0*this.gon/(1 + this.eps)) + this.a2 + this.avg;
    }
    /* The converter as a source of charge packets: the peak current sets the charge, and the rectifier delivers it in the
       time Ds Ts after the switch has opened. */
    smallDcm() {
      const { n, Lm, Llk, Ts, td, tf, Ri, Ipk } = this, Lp = Lm + Llk;
      this.IL = Ipk/(2*n); this.dIL = Ipk/n;
      // The mean output current is Ipk (Lm Ipk/Vor - tc)/(2 n Ts). An ampere more of peak current raises Vor by rv ohm (the
      // drops of the secondary), a volt more at the output by 1/n. With the clamp voltage held, a volt more of Vor costs
      // aor + acl/n amperes at the output. kpk: output current per ampere of peak current; Gp: the stage as a load on its
      // output. Where the clamp voltage follows, it gives back kcl and acl/n^2.
      const rv = (this.rF + this.Rsec + this.Rc)/(2*n*n), aor = Lm*(Ipk/this.Vor)**2/(2*n*Ts);
      this.kcl = this.tc/(n*Ts) + this.acl/n*rv; this.kpk = Lm*Ipk/(this.Vor*n*Ts) - aor*rv - this.kcl;
      this.Gp = (aor + this.acl/n)/n;
      this.kpk0 = this.kpk + this.kcl*this.Hcl0; this.Gp0 = this.Gp - this.acl/n**2*this.Hcl0;
      this.t1 = this.ton - td; this.gvc = 1/(Ri*this.mc);                  // the comparator trips; peak current per volt of control
      this.gpk = (this.t1*(1 - 1/this.mc) + td + tf/this.mc)/Lp;           // and per volt of input: a sense filter makes the comparator see the ramp tf late
      this.rho = this.Sf/this.Sn;                  // on-time over fall time
      const gl = 1/this.Rdc + this.Gp0;
      this.Kdc = this.kpk0*this.gvc/gl*(this.R/this.Rdc); this.wp = gl/this.Cdc; this.geq = this.kpk0*this.gpk + this.avg; this.wrz = Infinity; this.Qp = 0; this.tlag = td + 0.5*(this.ton + this.Ds*Ts);
    }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (0.5 + 1/(PI*(Qp || 1)))*(this.Sn + this.Sf) - this.Sn + this.Sd; }
    /* Hand model of Chapter 24. Continuous conduction: the model of Chapter 23 through the turns ratio. Discontinuous
       conduction: charge packets, a first-order plant with the delay of a packet. */
    Znet(s) { return znet(this, s); }
    pocket(s, at) {
      if (this.twin) return this.twin.pocket(s, at);
      blank(this.ton - this.td, this.tb); command(this, this.ton - this.td); this.parted();
      const { n, Ts, td, tf } = this, Zn = this.Znet(s), Z = Zn[0], H = this.Hcl(s), Gp = H.mul(-this.acl/n**2).add(this.Gp), dly = cexp(s.mul(-td));
      if (this.ccm) {
        undamped(this);
        const q = he(s.mul(Ts)).add(s.mul(Ts*this.mcDp)).add(this.eps), N = H.mul(this.tc/Ts).add(this.Do).sub(s.mul(this.L*this.IL/this.Vap)), den = q.mul(Z.mul(Gp).add(1)).add(Z.mul(N).mul(1/this.Roff)), kg = n*this.kL;       // volts at Lm, seen from the secondary
        return beyond(this, Zn, at, [dly.mul(Z).mul(N).div(den.mul(n*this.Ri)), Z.mul(N.mul(this.gon).add(q.mul(this.De*this.IL/this.Vap)).mul(kg).add(q.mul(this.a2 + this.avg))).div(den), Z.mul(q).div(den)]);
      }
      const kpk = H.mul(this.kcl).add(this.kpk), E = ex(s.mul(this.Ds*Ts)), phi = ex(s.mul(this.t1)), Lp = this.Lm + this.Llk;       // a packet is spread over Ds Ts; vg acts all through the on-time
      const gI = phi.mul(this.t1*(1 - 1/this.mc)).add(td + tf/this.mc).div(Lp), gt = phi.mul(this.t1).sub(tf).mul(this.rho/(Lp*this.mc)), den = Z.mul(Gp).add(1), a = dly.mul(Z).mul(kpk);       // gt: what shifting the packet does
      return beyond(this, Zn, at, [a.mul(this.gvc).mul(E.mul(1 + this.rho).sub(this.rho)).div(den), a.mul(gI.mul(E).add(gt.mul(E.neg().add(1)))).add(Z.mul(this.avg)).div(den), Z.div(den)]);
    }
    circuit(src, cpl) {
      const net = new Net(), { n, Llk, Rsec } = this, two = this.kind === "two", guess = { im: Math.max(this.Iv, 0) }, q = this.second, o = this.firstOut;
      if (Llk > 0 && !two) guess.vcl = this.Vcl;
      source(net, src, guess, this.Vg, this.Vo*this.Io, "0", two ? "cl" : null);
      if (Llk > 0) net.L("in", "p", Llk, "ilk");   // leakage in series with the primary
      if (two) net.D("sw", "cl", "Dc");            // the two switches as one device and the two clamp diodes as one, which ties the winding's end to 2 Vg
      else if (Llk > 0) { net.D("sw", "cl", "Dc"); net.C("cl", "in", this.Ccl, "vcl"); net.R("cl", "in", this.Rcl); }
      net.W(Llk > 0 ? "p" : "in", "sw", 1, "Wp"); net.Q("sw", "0", "Q1", this.Rpri); net.L("core", "0", this.Lm, "im");
      net.W("0", "s1", n, "Ws"); let a = "s1";     // dot at the return: it conducts when the switch is off
      if (q && q.Llk1 > 0) { net.L("s1", "s2", q.Llk1, "i1", Rsec); a = "s2"; } else if (Rsec > 0) { net.R("s1", "s2", Rsec); a = "s2"; }
      net.D(a, feeds(this), "D1", this.VF, this.rF);
      if (!q) outlet(net, this, cpl, guess);
      else { net.C("out", "0", o.C, "vC", o.Rc); load(net, o.R, this.Vo, cpl); second(net, q); guess.vC = this.Vo; guess.v2 = this.V2; }        // the first output alone, and the second one
      let sense = [["Q1", 1]];
      if (this.ct) sense = this.ct.place(net, sense, this.Ri, guess);
      return new Circuit(net, [[["clk", 0, { Q1: 1 }], ["trip", this.td, { Q1: 0 }]]], { Q1: 0 }, this.Ts, this.Ri, sense, this.Vg, this.Vload, Object.assign(between(this), { Se: this.Se, tb: this.tb, Dmax: this.Dmax, guess, Vc0: this.Vc, ptol: 1e-8 }, firstOf(this)));
    }
    exact(comp, o) {
      const c = start(solved(this, o)), i1 = c.names.indexOf("D1"), pw = powerDevices(c), sum = f => c.orbit.log.reduce((a, sg) => a + (f(sg.key) ? sg.dur : 0), 0);
      c.D = (c.ttrip[0] + this.td)/this.Ts; c.Ds = sum(k => k[i1])/this.Ts; c.ccm = sum(k => !pw.some(j => k[j])) < 1e-12*this.Ts;
      if (this.second) c.V2 = c.mean("out2");
      return comp ? c.close(comp, o && o.sense) : c;
    }
  }

  // ---------------------------------------------------------------- flybuck
  /* A synchronous buck converter whose inductor carries a second winding. The output Vo on the primary side (C, Rc, load R)
     is regulated; the isolated output (C2, Rc2, load R2) is fed through a diode while the lower switch is on. n = Ns/Np.
     Attributes: V2 and I2 of the isolated output; R12: the resistance through which it hangs on the regulated one; I2pk; Im,
     dIm, Ipk, Iv of the magnetizing current; Ineg: the lowest primary current; pulse: the factor by which the second winding
     raises the loop gain at half the switching frequency; full: whether the diode conducts all through the off-time. */
  class Flybuck {
    constructor(p) {
      take(this, p, "Vg Vo n Lm C Rc R C2 Rc2 R2 Fs Ri", { Se: 0, Llk: 0, Rpri: 0, Rsec: 0, Ron: 0, Rlo: 0, VF: 0, rF: 0, td: 0, tb: 0, tf: 0, Dmax: 0.7, shunt: null });
      const { Vg, Vo, n, Lm, C, Rc, R, C2, Rc2, R2, Fs, Ri, Se, Llk, Rpri, Rsec, Ron, Rlo, VF, rF, td, tb } = lagOf(this);
      one({ C, Rc, C2, Rc2 }); need({ Vg, Vo, n, Lm, C, R, C2, R2, Fs, Ri }); nonneg({ Rc, Rc2, Llk, Rpri, Rsec, Ron, Rlo, VF, rF, td, tb }); finite({ Se }); part({ Dmax: this.Dmax });
      if (Vo >= Vg) err("the primary side is a buck converter: Vo has to be below Vg");
      if (n*Vo <= VF) err("the secondary winding gives " + (n*Vo).toFixed(2) + " V, which the diode takes");
      this.Ts = 1/Fs; this.N = 1; this.byHand();
      behindShunt(this);
    }
    byHand() {
      const { Vg, Vo, n, Lm, Ri, Llk } = this, T = this.Ts, ru = this.Ron + this.Rpri, rl = this.Rlo + this.Rpri, r2 = Math.max(this.Rsec + this.rF + n*n*rl, 1e-9, 1e-5*Llk/T), tau = Llk/r2, I1 = this.Io = Vo/this.R;
      let D = Vo/Vg, V2 = n*Vo - this.VF, z = {};
      for (let it = 0; it < 500; it++) {
        const toff = (1 - D)*T, I2 = V2/this.R2, Im = I1 + n*I2, Von = Vg - ru*Im - Vo, Voff = Vo + rl*(Im - n*I2/(1 - D));
        if (Von <= 0) err("no operating point: Vg less the drops is below the output");
        const Ipk = Im + 0.5*Voff*toff/Lm, x = tau > 0 ? Math.exp(-toff/tau) : 0, u = tau*(1 - x);              // u: integral of e^(-t/tau)
        // i2 = (E/r2)(1 - e^(-t/tau)) - (e1/r2)(t - tau (1 - e^(-t/tau))): the winding drives it with E, and less as im falls
        const e1 = n*rl*Voff/Lm, i2 = E => (E*(1 - x) - e1*(toff - u))/r2, tc = E => Llk*Math.max(i2(E), 0)/(n*Von + V2 + this.VF), q = E => (E*(toff - u) - e1*(0.5*toff**2 - tau*(toff - u)))/r2 + 0.5*i2(E)*tc(E);
        const Emax = n*Vo + n*rl*Ipk - this.VF, f = V => q(Emax - V)/T - V/this.R2; if (!(f(-10*Emax) > 0 && f(Emax) < 0)) err("no operating point: the resistance of the lower switch and of the windings takes more than the outputs leave. Lower it or the loads");
        const Vn = brent(f, -10*Emax, Emax, 1e-14, 1e-14), Dn = Voff/(Von + Voff), step = Math.abs(Vn - V2) + Math.abs(Dn - D);
        z = { toff, Im, Von, Voff, x, u, i2, tc, Emax };
        V2 = Vn; D += 0.7*(Dn - D);
        if (step < 1e-13) break;
      }
      const { toff, Im, Von, Voff, x, u } = z, E = z.Emax - V2;
      Object.assign(this, { D, V2, I2: V2/this.R2, Im, toff, tau2: tau, x2: x, I2pk: z.i2(E), tc2: z.tc(E), r2, Von, Voff, Vap: Von + Voff, ru, rl });
      this.full = this.I2pk > 0; this.R12 = r2*T/((toff - u) + (1 - x)*this.tc2);      // one volt more of the winding: how much more current reaches the isolated output
      this.dIm = this.dIL = Voff*toff/Lm; this.Ipk = Im + this.dIm/2; this.Iv = Im - this.dIm/2; this.Ineg = Math.min(this.Iv - n*Math.max(this.I2pk, 0), this.Iv);
      this.Sn = Ri*Von/Lm; this.Sf = Ri*Voff/Lm; this.mc = 1 + this.Se/this.Sn; this.mcDp = (this.Sn + this.Se)/(this.Sn + this.Sf); this.ccm = true;
      setQp(this, this.mcDp, this.Se !== 0);
      this.ton = D*T; this.Vc = Ri*this.Ipk - this.Sn*(this.td + this.tf) + this.Se*(this.ton - this.td);
      const th = (this.td + this.tf)/T;
      this.inv_Rx = (T/Lm)*(this.mcDp - 0.5 + th); this.gx = (T/Lm)*(D*(this.mcDp - 1 + D/2) + th); this.Rx = this.inv_Rx !== 0 ? 1/this.inv_Rx : Infinity;
      this.eps = rl*(this.inv_Rx - this.gx) + this.gx*ru; this.pulse = 1 + 4*D*n*this.I2/this.dIm;
      this.Kdc = this.both(cx(0, 1e-3))[0].re;
    }
    ramp(Qp) { if (this.twin) return this.twin.ramp(Qp) - this.extra; return (0.5 + 1/(PI*(Qp || 1)))*(this.Sn + this.Sf) - this.Sn; }        // the rule of the buck converter with Lm
    both(s) {                                      // the two outputs: v1/vc, v1/vg, v1/io and v2/vc
      const { n, Lm, D, Vap } = this, T = this.Ts, A = he(s.mul(T)).add(s.mul(T*this.mcDp)).add(this.eps), Z2 = Zload(this.R2, this.C2, this.Rc2, s), Y1 = Zload(this.R, this.C, this.Rc, s).inv();
      // what a longer on-time takes from the secondary pulse: I2pk per second of it, spread over the off-time as the
      // leakage inductance lets it fade
      const E = cexp(s.mul(-this.toff)).mul(-this.x2).add(1).div(s.mul(this.tau2).add(1).mul(1 - this.x2)), Yt = Z2.add(this.R12).inv(), K = Yt.mul(E).mul(n*Math.max(this.I2pk, 0)*this.R12);
      const Zd = s.mul(Lm).add(D*this.ru + (1 - D)*this.rl), N = Yt.mul(-n*n*this.rl).add(1).add(K.mul(Zd).div(Vap)), lag = cexp(s.mul(-this.td));       // Zd: im per unit of duty cycle is Vap/Zd; N: im to the current into output 1
      const den = Y1.add(Yt.mul(n*n)).sub(K.div(Vap)).add(N.mul(this.inv_Rx).div(A)), v1 = lag.mul(N).div(A.mul(den).mul(this.Ri)), im = lag.div(this.Ri).sub(v1.mul(this.inv_Rx)).div(A);
      const v2 = Z2.mul(Yt.mul(n).mul(v1.add(im.mul(this.rl))).sub(K.div(n*Vap).mul(Zd.mul(im).add(v1))));
      return [v1, N.mul(this.gx).div(A).sub(K.mul(D/Vap)).div(den), den.inv(), v2];
    }
    ready() {
      blank(this.ton - this.td, this.tb); command(this, this.ton - this.td); undamped(this);
      if (!this.full) err("at this load the diode of the isolated output stops conducting before the off-time ends: use the exact model");
    }
    pocket(s) { this.ready(); return this.both(s).slice(0, 3); }           // hand model of Chapter 28 for the regulated output
    isolated(s) { this.ready(); return this.both(s)[3]; }                  // and for the isolated one: v2/vc
    circuit(src, cpl) {
      const net = new Net(), guess = { im: this.Iv, vC: this.Vo, v2: this.V2 };
      source(net, src, guess, this.Vg, this.Vo*this.Io + this.V2*this.I2);
      net.Q("in", "sw", "Q1", this.Ron); net.Q("sw", "0", "Q2", this.Rlo); net.R("sw", "w", Math.max(this.Rpri, 1e-9)); net.W("w", "out", 1, "Wp"); net.L("core", "0", this.Lm, "im"); net.C("out", "0", this.C, "vC", this.Rc);
      load(net, this.R, this.Vo, cpl);
      second(net, { n2: this.n, C2: this.C2, Rc2: this.Rc2, R2: this.R2, Llk2: this.Llk, Rsec2: this.Rsec, VF2: this.VF, rF2: this.rF });
      return new Circuit(net, [[["clk", 0, { Q2: 0, Q1: 1 }], ["trip", this.td, { Q1: 0, Q2: 1 }]]], { Q1: 0, Q2: 1 }, this.Ts, this.Ri, [["Q1", 1]], this.Vg, this.Vo, Object.assign(between(this), { Se: this.Se, tb: this.tb, Dmax: this.Dmax, guess, Vc0: this.Vc, ptol: 1e-8 }));
    }
    exact(comp, o) { const c = start(solved(this, o)); c.D = (c.ttrip[0] + this.td)/this.Ts; c.V2 = c.mean("out2"); return comp ? c.close(comp) : c; }
  }

  // ---------------------------------------------------------------- input filter (Chapter 25)
  /* Inductor L, with RL for all the resistance in series with it (the source's included); capacitor C with its ESR Rc
     across the converter's input, all of its input capacitors included; and a damping branch across C, the capacitor Cd in
     series with Rd. before: another InputFilter ahead of this one, on the side of the source. */
  class InputFilter {
    constructor(p) {
      take(this, p, "L C", { RL: 0, Rc: 0, Cd: null, Rd: 0, before: null });
      const { L, C, RL, Rc, Cd, Rd } = this;
      need({ L, C }); nonneg({ RL, Rc, Rd }); if (has(Cd)) need({ Cd, Rd });
      this.Z0 = Math.sqrt(L/C); this.f0 = 1/(2*PI*Math.sqrt(L*C));
    }
    /* The filter L, C with the smallest damping capacitor that holds |Zs| to Zpk, and the best resistor for it. */
    static damped(L, C, Zpk, RL, Rc) {
      need({ Zpk });
      const z2 = Zpk*Zpk*C/L, n = (1 + Math.sqrt(1 + 4*z2))/z2, Rd = Math.sqrt(L/C*(2 + n)*(4 + 3*n)/(2*n*n*(4 + n)));                       // Zpk/Z0 = sqrt(2 (2 + n))/n
      return new InputFilter({ L, C, RL: RL || 0, Rc: Rc || 0, Cd: n*C, Rd });
    }
    ladder(s) {                                    // impedance ahead of the capacitors, admittance across the converter's input
      let Z = s.mul(this.L).add(this.RL), Y = s.mul(this.C).div(s.mul(this.C*this.Rc).add(1));
      if (this.before) Z = Z.add(this.before.Zs(s));
      if (this.Cd) Y = Y.add(s.mul(this.Cd).div(s.mul(this.Cd*this.Rd).add(1)));
      return [Z, Y];
    }
    Zs(s) { const [Z, Y] = this.ladder(s); return Z.div(Z.mul(Y).add(1)); }                  // output impedance, as the converter sees it
    H(s) { const [Z, Y] = this.ladder(s), a = Z.mul(Y).add(1).inv(); return this.before ? this.before.H(s).mul(a) : a; }       // voltage transfer from the source with nothing connected
    peak() {                                       // [largest |Zs|, its frequency in Hz]
      const f = []; for (let q = this; q; q = q.before) f.push(q.f0);
      const zs = x => this.Zs(P.jw(Math.exp(x))).abs(), lf = linspace(Math.log(Math.min(...f)/30), Math.log(Math.max(...f)*30), 4001), v = lf.map(zs); let i = 0;
      v.forEach((y, k) => { if (y > v[i]) i = k; }); i = Math.min(Math.max(i, 1), lf.length - 2);
      const x = fmin(q => -zs(q), lf[i - 1], lf[i + 1], 1e-9)[0];
      return [zs(x), Math.exp(x)];
    }
    place(net, a, b, ret, guess, Vg, Ig, k) {      // its elements between node a (source) and node b (converter), return ret
      if (this.before) { this.before.place(net, a, "f" + k + "0", ret, guess, Vg, Ig, k + "0"); a = "f" + k + "0"; }
      net.L(a, b, this.L, "iF" + k, this.RL); net.C(b, ret, this.C, "vF" + k, this.Rc); guess["iF" + k] = Ig; guess["vF" + k] = Vg;
      if (this.Cd) { net.C(b, ret, this.Cd, "vD" + k, this.Rd); guess["vD" + k] = Vg; }
    }
  }

  // ---------------------------------------------------------------- compensators
  /* Type II compensator A(s) = wI (1 + s/wz)/(s (1 + s/wpc)), as [num, den]. */
  const type2 = (wI, wz, wpc) => [[wI/wz, wI], [1/wpc, 1, 0]];
  /* The Type II compensator from its parts: R2 in series with C1, C2 across the two (Chapters 10, 29 and 30). With R1, the
     input resistor, it is built around an operational amplifier; with gm around a transconductance amplifier, behind a divider
     of the ratio beta = Vref/Vo, the parts from its output to ground. With both, the parts go from the output of the
     transconductance amplifier to its inverting input, and R1 is the upper resistor of the divider. Between zero and pole the
     gain is R2/R1, or beta gm R2, or R2/(R1 + 1/(beta gm)), times C1/(C1 + C2). kd: what the controller divides the output of
     the amplifier by before it compares. */
  function parts2(p) {
    const { R2, C1, C2 = 0, R1 = null, gm = null, beta = 1, kd = 1 } = p;
    if (!has(R1) && !has(gm)) err("give R1 (operational amplifier), gm (transconductance amplifier), or both");
    need({ R2, C1, beta, kd }); given({ R1, gm }); nonneg({ C2 });
    const k = 1/(kd*((has(R1) ? R1 : 0) + (has(gm) ? 1/(beta*gm) : 0))), num = [k*R2*C1, k], den = [R2*C1*C2, C1 + C2, 0];
    return [num, C2 ? den : den.slice(1)];
  }

  // ---------------------------------------------------------------- TL431 and optocoupler (Chapter 29)
  /* Between the output of the converter c and a controller on the primary side. Secondary side: a divider Ru, Rl holds the
     output at Vo; C1, with R2 in series, from the cathode to the reference pin; from the cathode the LED, bridged by Rb, and
     RLED to the output voltage (feed "output") or to a quiet supply (feed: its voltage). Primary side: the phototransistor
     pulls the control pin down, against Rpu from Vdd, with C2 at the pin. The comparator sees Vc = (pin - Voff)/kd.
     Small signals: vc/vo = -kp (1 + R2/Ru + wz/s)/(1 + s/wo), wz = 1/(Ru C1); with a quiet supply the 1 is missing. comp is
     this A(s), kmid its gain between zero and pole. sense: what the exact model wants to hear if RLED hangs on the first
     capacitor of two. */
  const OC = { Ru: 10e3, R2: 0, Rb: 1e3, CTR: 1, alpha: 0, Rpu: 1e3, C2: 0, Co: 4.2e-9, tau0: 1.6e-6, Vdd: 5, Voff: 1.4, kd: 3, feed: "output", VF: 1.1, nVT: 45e-3, Vref: 2.495, Vkmin: 2.5, Ikmin: 1e-3, Vc: null };
  class TL431 {
    constructor(c, p) {
      take(this, p, "RLED C1", OC);
      const { RLED, C1, Ru, R2, Rb, CTR, alpha, Rpu, C2, Co, tau0, Vdd, Voff, kd, VF, nVT, Vref, Vkmin, Ikmin } = this, out = this.feed === "output", Vs = this.Vs = out ? c.Vo : this.feed;
      need({ RLED, C1, Ru, Rb, CTR, Rpu, Vdd, kd, VF, nVT, Vref, Vkmin, feed: Vs }); nonneg({ R2, alpha, C2, Co, tau0, Voff, Ikmin }); given({ Vc: this.Vc });
      const Vl = has(c.Vload) ? c.Vload : c.Vo;    // the divider hangs on the load
      if (Vl <= Vref) err("the output, " + Vl.toFixed(2) + " V, is not above the reference, " + Vref.toFixed(3) + " V: there is no divider that would fit");
      this.c = c; if (!has(this.Vc)) this.Vc = c.Vc;
      this.Rl = Ru*Vref/(Vl - Vref); this.pin = Voff + kd*this.Vc; this.IC = (Vdd - this.pin)/Rpu;
      if (this.IC <= 0) err("at Vc = " + this.Vc.toFixed(3) + " V the pin has to be at " + this.pin.toFixed(2) + " V, above its supply of " + Vdd.toFixed(2) + " V: more Vdd, less kd or a smaller Ri");
      [this.IF, this.VLED, this.Vk] = this.led(this.IC, RLED); this.IK = this.IF + this.VLED/Rb; this.RLmax = this.largest();
      if (this.Vk < Vkmin) err("the TL431 has no room: its cathode would have to go down to " + this.Vk.toFixed(2) + " V (RLED " + this.largest(this.IC).toFixed(0) + " Ohm at most)");
      if (RLED > this.RLmax) warn("with RLED = " + RLED.toFixed(0) + " Ohm the LED cannot pull the pin down to Voff at this transfer ratio: " + this.RLmax.toFixed(0) + " Ohm at most (Chapter 29)");
      if (this.IK < Ikmin) warn("the TL431 gets " + (1e3*this.IK).toFixed(2) + " mA and needs " + (1e3*Ikmin).toFixed(2) + " mA: a smaller Rb (Chapter 29)");
      this.rd = nVT/this.IF; this.wz = 1/(Ru*C1); this.wo = 1/Math.max(tau0 + Rpu*(Co + C2), 1e-12); this.kp = this.gain(RLED); this.kmid = this.kp*((out ? 1 : 0) + R2/Ru);
      this.sense = out && R2 === 0 ? ["split", 1/this.wz] : null;
      const den = [tau0*Rpu*C2, tau0 + Rpu*(Co + C2), 1, 0]; while (den[0] === 0) den.shift();
      this.comp = [this.kmid ? [this.kmid, this.kp*this.wz] : [this.kp*this.wz], den];
    }
    led(IC, RLED) {                                // LED current, its voltage and the cathode's for the collector current IC
      const IF = (IC/this.IC)**(1/(1 + this.alpha))*this.IC/this.CTR, V = this.VF + this.nVT*Math.log(IF/1e-3);
      return [IF, V, this.Vs - V - RLED*(IF + V/this.Rb)];
    }
    largest(IC) { const [IF, V, Vk] = this.led(IC === undefined ? (this.Vdd - this.Voff)/this.Rpu : IC, 0); return (Vk - this.Vkmin)/(IF + V/this.Rb); }       // the largest RLED for a collector current
    gain(RLED) { const rd = this.nVT/this.IF; return (1 + this.alpha)*this.CTR*this.Rpu/(this.kd*(RLED*(1 + rd/this.Rb) + rd)); }
    /* Parts of the loop gain T that has both paths in it: [fast, slow, what is read with the divider's feed broken, what is
       read with the LED's feed broken]. */
    loops(T, s) {
      const f = this.feed === "output" ? s.inv().mul(this.wz).add(1 + this.R2/this.Ru).inv() : cx(0), a = T.mul(f), w = T.sub(a);
      return [a, w, w.div(a.add(1)), a.div(w.add(1))];
    }
    /* RLED and C1 for a crossover at fx (Hz) by the hand model of c, with the zero at wz (rad/s; the pole of the plant) and
       the LED on the output, or on the first capacitor if there are two filter stages. Give the largest CTR. */
    static design(c, fx, wz, p) {
      need({ fx, wz }); p = Object.assign({}, p); const Ru = p.Ru || OC.Ru, C1 = 1/(wz*Ru), t = P.collect(() => new TL431(c, Object.assign({}, p, { RLED: 1e-3, C1 }))).value;
      if (t.feed !== "output" || t.R2) err("this design is for RLED on the output and no R2");
      const s = P.jw(fx), G = P.pocket(c, s)[0], T1 = has(c.Lf) ? P.pocket(c, s, "first")[0].add(G.mul(t.wz).div(s)).mul(t.kp).div(s.mul(1/t.wo).add(1)) : G.mul(P.Aof(t.comp, s)), want = t.kp/T1.abs(), R = ((1 + t.alpha)*t.CTR*t.Rpu/(t.kd*want) - t.rd)/(1 + t.rd/t.Rb);       // kp for |T(fx)| = 1
      if (R <= 0) err("no RLED is small enough: the LED's own resistance, " + t.rd.toFixed(1) + " Ohm at " + (1e3*t.IF).toFixed(2) + " mA, leaves a gain of " + t.gain(0).toFixed(2) + ", and this crossover needs " + want.toFixed(2));
      return new TL431(c, Object.assign({}, p, { RLED: R, C1 }));
    }
  }

  Object.assign(P, { Boost, BuckBoost, Flyback, Flybuck, InputFilter, type2, parts2, TL431 });
});

