
/* bank.js - the output capacitor as so many pieces of one capacitor, side by side: your own, given by its capacitance and its ESR, or one
   out of the library. A design has bank: the part number, "own", or nothing, and then one value for C and one for its ESR as in the book.

   The recipe (sized() in design.js) asks here for the piece. Capacitance times ESR is the same for one piece and for many of them, so
   the capacitance that the step and the ripple take follows from the piece alone, and with it the number of pieces. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { has, SYM } = P, LIB = P.LIBRARY, S = P.show, O = "\u03a9", F = (a, b) => "\\frac{" + a + "}{" + b + "}", row = (l, t, o) => Object.assign({ l, t }, o || {});
  Object.assign(SYM, {
    Cone: ["C_{\\mathrm{one}}", "F", "Capacitance of one capacitor"], Rone: ["R_{\\mathrm{one}}", O, "ESR of one capacitor"], nC: ["n_C", "", "Capacitors in parallel"], Cneed: ["C_{\\mathrm{need}}", "F", "Capacitance needed with this kind of capacitor"],
    Cbk: ["C", "F", "Capacitance of all together"], Rbk: ["R_c", O, "ESR of all together"], fesr: ["f_{\\mathrm{ESR}}", "Hz", "Above it the capacitor is a resistor"],
    Lone: ["L_{\\mathrm{one}}", "H", "Inductance in series with one capacitor"], Lesl: ["L_c", "H", "Inductance in series with the output capacitor"], ncer: ["n_{\\mathrm{cer}}", "", "Ceramic capacitors beside them"],
    Ccer1: ["C_{\\mathrm{cer},1}", "F", "Capacitance of one ceramic capacitor, at the voltage it works at"], Rcer1: ["R_{\\mathrm{cer},1}", O, "ESR of one ceramic capacitor"], Lcer1: ["L_{\\mathrm{cer},1}", "H", "Inductance in series with one ceramic capacitor"],
    Ccer: ["C_{\\mathrm{cer}}", "F", "Capacitance of the ceramic capacitors"], Rcer: ["R_{\\mathrm{cer}}", O, "ESR of the ceramic capacitors together"], Lcer: ["L_{\\mathrm{cer}}", "H", "Inductance in series with the ceramic capacitors together"],
    fres: ["f_{\\mathrm{res}}", "Hz", "Where the ceramic capacitors resonate with the inductance of the others"], Qres: ["Q_{\\mathrm{res}}", "", "Q of that resonance"],
    fesl: ["f_L", "Hz", "Above it the output capacitor is an inductor"], tI: ["t_{\\Delta I}", "s", "Time that a load step takes; 0: none"]
  });
  P.WHOLE.add("nC"); P.WHOLE.add("ncer"); for (const k of ["Rone", "Lone", "Lesl", "ncer", "Rcer1", "Lcer1", "Rcer", "Lcer", "tI"]) P.MAYZERO.add(k);
  const known = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null, allowed = kind => kind !== "flybuck";       // the flybuck has two outputs with a capacitor each
  /* The piece that a design is built with: {own} or {id, part}, or null. */
  const bankOf = d => !d.bank || !allowed(d.kind) ? null : d.bank === "own" ? { own: true } : known(LIB.capacitor, d.bank) ? { id: d.bank, part: LIB.capacitor[d.bank] } : null;
  /* The ripple current that a part may take with surroundings of T degrees C. */
  const rippleOf = (p, T) => { const q = seriesOf(p), z = q.heat.find(x => T <= x[0]); return p.Irms*(z ? z[1] : 0); };
  const partOf = v => v && v.bank && v.bank !== "own" ? LIB.capacitor[v.bank] : null, seriesOf = p => LIB.series[p.series];
  /* A capacitor in words: 220 uF, 10 V, 6 mohm. */
  const words = p => S(p.C, "F") + ", " + S(p.V, "V") + ", " + S(p.R, O);

  /* The library against a design: for every part with enough voltage the number of pieces, what they make together, the board that
     they cover in m2, fz, the frequency above which its ESR counts, and heat: the ripple current decides about the number, by hand and at the largest
     load. The best ones first: those whose ESR stays out of the loop, that is with
     fz at 1.5 times the crossover or more, and among them the smallest board. Parts that would take more than 40 pieces are left out. */
  function bankList(R) {
    const v = R && R.v; if (!v || !R.need) return []; const V = P.held(v, v.Vo/v.Io), out = [], T = has(v.Tmax) ? v.Tmax : 85;
    for (const id in LIB.capacitor) { const p = LIB.capacitor[id], top = seriesOf(p).use(p.V, T)*p.V*(1 + 1e-9); if (V > top) continue; const C = R.need(p.C*p.R), some = Math.ceil(C/p.C - 1e-6), many = v.Icr > 0 ? Math.ceil(v.Icr/rippleOf(p, T) - 1e-6) : 0, n = Math.max(1, some, many); if (!isFinite(C) || !(C > 0) || n > 40) continue;
      // Apply the same peak-voltage test as bankChecks, with this candidate's own ESR and ESL.
      if (R.rippleFor && !(V + R.rippleFor(n*p.C, p.R/n, (seriesOf(p).esl || 0)/n)/2 <= top)) continue;
      const fz = 1/(2*Math.PI*p.C*p.R); out.push({ id, p, n, heat: many > some, C: n*p.C, R: p.R/n, area: n*p.size[0]*p.size[1]*1e-6, fz, clear: fz >= 1.5*v.fx }); }
    return out.sort((a, b) => b.clear - a.clear || a.area - b.area || a.n - b.n || b.p.V - a.p.V || a.p.R - b.p.R);
  }
  /* The formulas from the design to the number of pieces, and back. */
  const bankRows = { rows: [row("nC", F("{Cneed}", "{Cone}"), { rel: "\\ge", note: "rounded up" })], gives: [row("Cbk", "{nC}*{Cone}"), row("Rbk", F("{Rone}", "{nC}")), row("fesr", F("1", "2*\\pi*{Cone}*{Rone}"), { note: "the same for one and for many" })] };

  /* What the data sheet says about the pieces of a design. rate: the largest rms current of all of them together, if it is known; v.Tmax: the hottest surroundings. */
  function bankChecks(v, more, kind) {
    const all = more && more["c.rms"] ? more["c.rms"][0] : 0, rate = more && more["c0.rms"] ? more["c0.rms"][0] : all, shared = rate !== all;        // with ceramic capacitors beside them: their share
    const p = partOf(v), out = [], say = (ok, text) => out.push({ ok, page: "stage", text, fit: "cap" }); if (!p) return out; const q = seriesOf(p), T = has(v.Tmax) ? v.Tmax : 85, V = P.held(v, v.Vo/v.Io) + (v.vrip || 0)/2, top = q.use(p.V, T)*p.V, part = v.bank, hot = P.fix(T, 0) + " \u00b0C";
    say(V <= top*(1 + 1e-9) ? "ok" : "bad", "The " + part + " is rated " + S(p.V, "V") + ". " + p.maker + " recommends no more than " + S(top, "V") + " all the time with " + hot + " around it. It gets " + S(V, "V") + " at the top of the ripple, " + P.fix(100*V/p.V, 0) + " % of its rating" + (V > p.V ? ": **this can destroy it.**" : "."));
    if (rate > 0) { const I = rate/v.nC, most = rippleOf(p, T); say(I <= most ? "ok" : "bad", (v.nC === 1 ? "Ripple current of the output capacitor: " : "Ripple current of each of the " + v.nC + " output capacitors: ") + S(I, "A") + " rms. The " + part + " may have " + S(most, "A") + " with " + hot + " around it, " + S(p.Irms, "A") + " up to " + q.heat[0][0] + " \u00b0C, both at 100 kHz." + (shared ? " The ceramic capacitors take the rest of the " + S(all, "A") + "." : "") + (I <= most ? "" : " " + Math.ceil(rate/most) + " of them could take it.")); }
    /* What stands in series with every piece: where the slope of the ripple current changes, it makes a step at the output. Behind an inductor the slope changes by the voltage of the
       switch node over the inductance, whatever the number of phases. */
    const F = v.Fs*(v.N || 1), told = "The ripple runs at " + S(F, "Hz") + ", and the data sheet gives ESR and ripple current for 100 kHz. By its typical curves the ESR stays the same up to 2 MHz, but the capacitance falls to a quarter at 1 MHz, and about " + S(q.esl, "H") + " stands in series with each capacitor. ";
    if (q.esl && F > 300e3 && P.lists(kind)) out.push({ ok: "info", page: "stage", fit: "cap", text: "The ripple runs at " + S(F, "Hz") + ", and the data sheet gives ESR and ripple current for 100 kHz. By its typical curves the ESR stays the same up to 2 MHz, but the capacitance falls to a quarter at 1 MHz. The models here keep the capacitance; the " + S(q.esl, "H") + " in series with each capacitor are in them." });
    else if (q.esl && F > 300e3) { const coil = v.L > 0 && !v.two && ["buck", "forward1", "forward2", "clamp", "pushpull", "bridge", "psfb"].includes(kind), step = coil ? q.esl/v.nC*v.Vg2*(v.n > 0 ? v.n : 1)/v.L : 0; out.push({ ok: step + (v.vrip || 0) > v.dR ? "warn" : "info", page: "stage", fit: "cap", text: told + (coil ? "The corners of the ripple current then make steps of about " + S(step, "V") + " at the output, on top of the ripple that is given here. Ceramic capacitors beside them take these steps." : "The ripple that is given here does not have it. Ceramic capacitors beside them take the fast part.") }); }
    return out;
  }
  /* Tolerance and drift of the pieces for the worst case, as pairs of factors: {C, Rc}. at: "cold" or "hot" for one end of the temperatures, or nothing for the worst of
     both. Aging is controlled only by the separate, zero-default EOL field. */
  function bankSpreads(v, at) {
    const p = partOf(v); if (!p) return {}; const q = seriesOf(p), T = has(v.Tmax) ? v.Tmax : 85, cold = q.drift.cold(p.V), hot = q.drift[T <= 85 ? 85 : 125](p.V), x = at === "cold" ? cold : at === "hot" ? hot : Math.max(cold, hot);
    return { C: [q.tol, [1-x, 1+x]], Rc: [[0.5, 1], [1, 1]] };
  }
  /* What stands in series with the output capacitors and beside them, for the converters whose models take it (P.lists): the formulas, and what the exact
     waveform says. more: the ratings over line and load (seen.rate.more). */
  function besideRows(v) {
    const out = [], Cs = F("{C}*{Ccer}", "{C}+{Ccer}"); if (!v) return out;
    if (v.bank && v.Lone > 0) out.push(row("Lesl", F("{Lone}", "{nC}")));
    if (v.Lesl > 0 && has(v.fesl)) out.push(row("fesl", F("{Rc}", "2*\\pi*{Lesl}")));
    if (v.ncer > 0) {
      out.push(row("Ccer", "{ncer}*{Ccer1}"), row("Rcer", F("{Rcer1}", "{ncer}"))); if (v.Lcer1 > 0) out.push(row("Lcer", F("{Lcer1}", "{ncer}")));
      if (has(v.fres)) out.push(row("fres", F("1", "2*\\pi*\\sqrt{({Lesl}+{Lcer})*" + Cs + "}")), row("Qres", F("1", "{Rc}+{Rcer}") + "*\\sqrt{" + F("{Lesl}+{Lcer}", Cs) + "}"));
    }
    if (out.length && has(v.vrip)) out.push(row("vrip", null, { note: "ripple with all of this, by hand" }));
    return out;
  }
  function besideChecks(v, more, kind) {
    const out = [], say = (ok, text) => out.push({ ok, page: "stage", text, fit: "cap" }); if (!v || !P.lists(kind)) return out; const F1 = v.Fs*(v.N || 1);
    if (v.ncer > 0) {
      const I = more && more["c1.rms"] ? more["c1.rms"][0] : 0;
      if (I > 0) say("info", "Ripple current of " + (v.ncer === 1 ? "the ceramic capacitor: " : "each of the " + v.ncer + " ceramic capacitors: ") + S(I/v.ncer, "A") + " rms, " + S(I, "A") + " in all of them. Their data sheet says what one may take at " + S(F1, "Hz") + ".");
      if (has(v.fres) && v.Qres > 1) { const k = Math.max(1, Math.round(v.fres/F1)), off = Math.abs(v.fres/(k*F1) - 1); if (off < 0.25) say(v.Qres > 2 ? "warn" : "info", "The ceramic capacitors and the inductance of the others resonate at " + S(v.fres, "Hz") + " with a Q of " + P.plain(v.Qres, 2) + ", and the ripple current has a part at " + S(k*F1, "Hz") + (k > 1 ? ", harmonic number " + k : "") + ". There the ripple and the currents of the capacitors grow. More or fewer ceramic capacitors move the resonance away."); }
    }
    if ((v.Lesl > 0 || v.Lcer > 0) && !(v.tI > 0)) say("warn", "With an inductance in series with the capacitors, a load that steps in no time makes a spike that no real load makes. Give the time that the load step takes.");
    if (v.Lesl > 0 && !(v.ncer > 0) && v.L > 0) { const step = v.Lesl*v.Vg2*(v.n > 0 ? v.n : 1)/v.L; say(has(v.vrip) && v.vrip > v.dR*(1 + 1e-9) && step > 0.25*v.dR ? "warn" : "info", S(v.Lesl, "H") + " in series with the output capacitor: where the slope of the ripple current changes, the output steps by " + S(step, "V") + ". The ripple, the loop and the load step here have it. Ceramic capacitors beside the others take these steps."); }
    return out;
  }
  /* Tolerance and drift of the ceramic capacitors, where a design has them: nothing but the assumptions of the table (P.SPREADS). */
  Object.assign(P, { rippleOf, bankOf, bankList, bankRows, bankChecks, besideRows, besideChecks, bankSpreads, capacitorOf: partOf, capacitorWords: words, hasBank: allowed });
});

