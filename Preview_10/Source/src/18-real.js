
/* real.js - from the values of a design to the resistors and capacitors around real chips, and back: every part that is fitted
   returns to the design with the value that it really gives. The numbers of the data sheets are in library.js.

   A design with real parts has lib: {controller, driver, fet, clock}. clock is "own" for the oscillator of the controller, the name of a clock
   generator of the library, "other" for any other clock from outside, or nothing: then the controller clocks itself as long as it is alone, and
   more than one of them get their clocks from the first generator that goes with them. The recipe asks here (realOf) in three places: before it starts
   (the clock comes from a resistor), at every value (some are fixed by a chip, some come from a part), and at its end (the parts
   that nothing else depends on). fits() says what every part is for, with its formula; checks, losses and the list of parts follow. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { has, e12, e6up, e12up, e96, e192, sig, SYM } = P, LIB = P.LIBRARY, O = "\u03a9", S = P.show, R = s => "R_{\\mathrm{" + s + "}}", C = s => "C_{\\mathrm{" + s + "}}";
  const row = (l, t, o) => Object.assign({ l, t }, o || {}), F = (a, b) => "\\frac{" + a + "}{" + b + "}";

  // ---------------------------------------------------------------- symbols: the names of the pins stand upright
  Object.assign(SYM, {
    Vo0: ["V_o", "V", "Output voltage wanted"], Rdv: ["R_{\\mathrm{top}}+R_{\\mathrm{bot}}", O, "Both resistors of the output divider"], kh: ["k_h", "", "What R_h adds to the fast part of the feedback"], Icr: ["I_{C}", "A", "Ripple current of all output capacitors, rms"], Ione: ["I_{\\mathrm{one}}", "A", "Ripple current that one capacitor may take"], Fsl: ["F_{s,\\mathrm{min}}", "Hz", "Switching frequency by the clock at its slowest"], dck: ["\\delta_{\\mathrm{CLK}}", "", "Tolerance of the clock from outside, as a part"], mst: ["\\mathrm{MASTER}", "", "Where the clock generator gets its clock"], tx: ["t_x", "s", "Delay that no data sheet names"], Tmax: ["T_{max}", "", "Hottest surroundings of the parts, in \u00b0C"],
    Fs0: ["F_s", "Hz", "Switching frequency wanted"], Rosc: [R("FS"), O, "Resistor at FS"], Fsg: ["F_s", "Hz", "Switching frequency"], Fin: ["f_{\\mathrm{own}}", "Hz", "Switching frequency by the controller's own oscillator"],
    fck: ["f_{\\mathrm{CLK}}", "Hz", "Clock at SYNC-I"], phc: ["\\varphi_{\\mathrm{CLK}}", "\u00b0\u00b0", "Angle between the clocks of two controllers"], phs: ["\\varphi_s", "\u00b0\u00b0", "The same step at the switching frequency"], tck: ["t_{\\varphi}", "s", "The same step as a time"],
    turn: ["360^\\circ", "", "One period", "360^\\circ"], turn2: ["720^\\circ", "", "Two periods", "720^\\circ"],
    pre: ["\\mathrm{PRESCL}", "", "Prescaler"], ndv: ["n_{\\mathrm{div}}", "", "Division from the oscillator to the output"], fcx: ["f_{\\mathrm{CLKIN}}", "Hz", "Clock at CLKIN; 0 for none"], Rtn: [R("OSC"), O, "Resistor at OSCTUNE"], fop: ["\\mathrm{FREQ}", "", "Frequency option of the clocks for the controllers"], fcn: ["f_{\\mathrm{osc}}", "Hz", "Oscillator that it takes"], fco: ["f_{\\mathrm{osc}}", "Hz", "Oscillator of the clock generator"], fcg: ["f_{\\mathrm{CLK}}", "Hz", "Clock that it gives"],
    kFS: ["56\\,497\\,\\mathrm{k\\Omega\\,kHz}", "", "Constant of the oscillator", "56\\,497\\,\\mathrm{k\\Omega\\,kHz}"], rFS: ["20.96\\,\\mathrm{k\\Omega}", "", "Constant of the oscillator", "20.96\\,\\mathrm{k\\Omega}"],
    Se0: ["S_e", "V/s", "Ramp wanted"], Rslp: [R("SLOPE"), O, "Resistor at SLOPE"], Seg: ["S_e", "V/s", "Ramp that it gives"], kS: ["k_S", "V/s", "Ramp of the chip when both resistors are equal"], k13: ["k", "V/s", "Constant of Renesas's equation (13)"], Rsl13: [R("SLOPE"), O, "The same by Renesas's equation (13)"],
    Gcs: ["G", "", "Gain from the sense pins to the comparator"], vsen: ["v_s", "V", "Signal at the mean current of a phase"], Iph: ["I_o/N", "A", "Mean current of a phase"], Ilc: ["I_{lim}", "A", "Peak current at which the chip ends the pulse"], vlim: ["v_{lim}", "V", "Its limit at the pins"], Rig: ["R_i", "V/A", "Current-sense gain"],
    Rbot: [R("bot"), O, "Lower resistor of the output divider"], Rtop: [R("top"), O, "Upper resistor of the output divider"], Vog: ["V_o", "V", "Output voltage that it gives"], fTr: ["f_T", "Hz", "Crossover by Renesas's equation (16)"], Rcomp: [R("COMP"), O, "Resistor at COMP"], Ccomp: [C("COMP"), "F", "Capacitor in series with it"], Cpole: [C("POLE"), "F", "Capacitor from COMP to ground"],
    tss: ["t_{\\mathrm{SS}}", "s", "Soft-start time wanted"], Css: [C("SS"), "F", "Capacitor at SS"], tssg: ["t_{\\mathrm{SS}}", "s", "Soft-start time"], Iss: ["I_{\\mathrm{SS}}", "A", "Current of the SS pin"], Iup: ["I", "A", "Current that charges the output capacitor"],
    Von: ["V_{g,\\mathrm{on}}", "V", "Input voltage at which it starts"], Ren1: [R("EN1"), O, "Upper resistor at EN"], Ren2: [R("EN2"), O, "Lower resistor at EN"], Vong: ["V_{g,\\mathrm{on}}", "V", "It starts at"], Voffg: ["V_{g,\\mathrm{off}}", "V", "It stops at"], ven: ["V_{\\mathrm{EN}}", "V", "Threshold of EN, rising"], voff: ["V_{\\mathrm{EN}}", "V", "Threshold of EN, falling"],
    RLL: [R("LL"), O, "Load line wanted; 0 for none"], Rdrp: [R("DROOP"), O, "Resistor between VREF and DROOP"], Cdrp: [C("DROOP"), "F", "Capacitor at DROOP"], RLLg: [R("LL"), O, "Load line that it gives"], tLL: ["\\tau_{LL}", "s", "Time constant of the load line"], kD: ["k_D", "", "Droop current per volt at the sense pins", "0.398\\,\\mathrm{\\mu A/mV}"], Nc: ["N_c", "", "Controllers"],
    Vdr: ["V_{\\mathrm{PVCC}}", "V", "Gate voltage wanted"], Rpf: [R("FB1"), O, "Upper resistor at FB of the driver"], Rpg: [R("FB2"), O, "Lower resistor at FB of the driver"], Vdrg: ["V_{\\mathrm{PVCC}}", "V", "Gate voltage"], Vpf: ["V_{\\mathrm{FB}}", "V", "Reference of the driver's regulator"],
    tdu: ["t_{\\mathrm{DU}}", "s", "Dead time before the upper transistor"], tdl: ["t_{\\mathrm{DL}}", "s", "Dead time before the lower transistor"], Rdu: [R("DU"), O, "Resistor at RDU"], Rdl: [R("DL"), O, "Resistor at RDL"], tdug: ["t_{\\mathrm{DU}}", "s", "Dead time that it gives"], tdlg: ["t_{\\mathrm{DL}}", "s", "Dead time that it gives"], kdt: ["5\\,\\mathrm{ns/k\\Omega}", "", "Dead time per kilohm", "5\\,\\mathrm{ns/k\\Omega}"],
    Qg: ["Q_G", "C", "Gate charge of the transistor"], Qbt: ["Q_{\\mathrm{BOOT}}", "C", "Charge that a pulse takes out of the boot capacitor"], tonl: ["t_{on,max}", "s", "Longest on-time"], Ibt: ["I_{\\mathrm{BOOT}}", "A", "Current of the driver's upper part"], rg1: ["1\\,\\mathrm{k\\Omega}", O, "Resistor from UGL to PHS inside the driver", "1\\,\\mathrm{k\\Omega}"], cpvm: ["1\\,\\mathrm{\\mu F}", "F", "Least capacitance at PVCC", "1\\,\\mathrm{\\mu F}"],
    tgu: ["t_{\\mathrm{off},1}", "s", "Turn-off of the upper transistor, slowest"], tgk: ["t_{\\mathrm{off},2}", "s", "Turn-off of the lower transistor, slowest"], Vth: ["V_{th}", "V", "Its gate threshold, lowest"], rugm: ["r_{\\mathrm{UGL}}", O, "Output resistance of the driver there, largest"], rlgm: ["r_{\\mathrm{LGL}}", O, "Output resistance of the driver there, largest"], Qgd: ["Q_{GD}", "C", "Gate charge of the plateau"], Call: ["C_{\\Sigma}", "F", "All output capacitors together"], Cbt: [C("BOOT"), "F", "Capacitor between BOOT and PHS"], Cpv: [C("PVCC"), "F", "Capacitor at PVCC"], sag: ["a", "", "Part of the gate voltage that a pulse may take"], sagg: ["\\Delta V/V", "", "What a pulse takes of the gate voltage"], kpv: ["10", "", "Factor of the data sheet", "10"],
    Rgu: [R("UGH"), O, "Gate resistor, upper transistor on"], Rgd: [R("UGL"), O, "Gate resistor, upper transistor off"], Rgl: [R("LGH"), O, "Gate resistor, lower transistor on"], Rgk: [R("LGL"), O, "Gate resistor, lower transistor off"], rug: ["r_{\\mathrm{UGL}}", O, "Output resistance of the driver there"], rgi: ["r_g", O, "Gate resistance of the transistor"], Ciss: ["C_{iss}", "F", "Input capacitance of the transistor"], Vpl: ["V_{pl}", "V", "Its gate voltage at the plateau"], Lgu: ["L_g", "H", "Largest inductance of the upper gate's loop without overshoot, turning on"], Lgl: ["L_g", "H", "The same at the lower gate"], ruh: ["r_{\\mathrm{UGH}}", O, "Output resistance of the driver"], rlh: ["r_{\\mathrm{LGH}}", O, "Output resistance of the driver"],
    tctl: ["t_{\\mathrm{PWM}}", "s", "From the comparator to the PWM pin"], tpd: ["t_{\\mathrm{PD}}", "s", "Through the driver"], tgo: ["t_{\\mathrm{off}}", "s", "Turn-off of the transistor"], tpwm: ["t_{\\mathrm{PWM}}", "s", "Shortest pulse at the PWM pin, at full load"],
    Rdh: ["R_{\\mathrm{DS(on)}}", O, "On-resistance, hot"], Isen: ["I_{pk}", "A", "Peak current of a phase"]
  });
  for (let i = 1; i < 4; i++) { SYM["chf" + i] = ["k_{" + i + "}", "", "Frequency option of CLKOUT" + i]; SYM["chp" + i] = ["m_{" + i + "}", "", "Phase option of CLKOUT" + i]; for (const k of ["chf", "chp"]) P.MAYZERO.add(k + i); }
  for (const k of ["RLL", "Rdrp", "Rgu", "Rgd", "Rgl", "Rgk", "Rtop", "fcx", "tx", "dck", "fop"]) P.MAYZERO.add(k);
  P.CHOICES.pre = [0, 1, 2]; P.CHOICES.fop = Array.from({ length: 14 }, (_, k) => k); P.CHOICES.mst = ["leader", "follower"]; P.CHOICES.Tmax = [45, 85, 105, 125]; for (let i = 1; i < 4; i++) { P.CHOICES["chf" + i] = Array.from({ length: 14 }, (_, k) => k); P.CHOICES["chp" + i] = Array.from({ length: 24 }, (_, k) => k); }

  // ---------------------------------------------------------------- which chips, and what they fix
  const known = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null;
  /* The entries of the library for {controller, driver, fet}, or null if one of them is not in it or they do not go together. */
  function chipsOf(lib, kind) { const c = lib && known(LIB.controller, lib.controller), g = lib && known(LIB.driver, lib.driver), q = lib && known(LIB.fet, lib.fet); return c && g && q && c.drivers.includes(lib.driver) && (!kind || c.kinds.includes(kind)) ? { c, g, q } : null; }
  const chips = v => ({ c: LIB.controller[v.ic], g: LIB.driver[v.ig], q: LIB.fet[v.iq], k: known(LIB.clock, v.ck) });       // k: the clock generator, or null
  /* The value of the series of 96 that is nearest to x and lies inside the range of the pin. */
  const within = (x, [a, b]) => { if (!(x >= 0)) return NaN; let y = e96(Math.min(Math.max(x, a), b)); if (y < a*(1 - 1e-9)) y = e96(1.025*y); if (y > b*(1 + 1e-9)) y = e96(y/1.025); return y; };
  /* The lower resistor of the output divider for the ratio k of the two: 4.99 k, or where the series of 192 has no good partner for it, the
     value of the series of 96 between 4 k and 8 k that has the best one. Rh: what stands in series with the upper one. */
  function lower(k, Rh) { Rh = Rh || 0; const miss = x => k*x > Rh ? Math.abs((e192(k*x - Rh) + Rh)/x - k)/(1 + k) : Infinity; if (!(k > 1e-9) || miss(4990) < 1.5e-3) return 4990; let best = 4990; for (let x = 4020; x <= 8060; x = e96(1.0245*x)) if (miss(x) < miss(best) - 1e-12) best = x; return best; }
  /* The same above x or at it: for a resistor that must not make its oscillator faster. */
  const above = x => { let y = e96(x); for (let q = x; y < x*(1 - 1e-9); q *= 1.006) y = e96(q); return y; };

  // ---------------------------------------------------------------- a clock from outside
  /* Which clocks a controller can have with N phases: [[name, text], ...]. More than the phases of one controller need one from outside. */
  const clocksOf = (id, N) => { const c = LIB.controller[id]; return (N > c.pair ? [] : [["own", "Its own oscillator"]]).concat(c.clocks.map(k => [k, k + ", " + LIB.clock[k].maker]), [["other", "Another clock from outside"]]); };
  /* The clock of a design: "own", "other" or the name of a generator. */
  const clockIn = (lib, N) => { const list = clocksOf(lib.controller, N).map(q => q[0]); return list.includes(lib.clock) ? lib.clock : list[0]; };
  /* The oscillator of a generator with the resistor x at its tuning pin, and the resistor for the frequency f: between the points of the data sheet's
     table on a line over 1/x, which misses none of them by more than 0.2 %. */
  const onLine = (pts, x) => { let i = pts.findIndex((q, j) => j && x <= q[0] || j === pts.length - 1); i = Math.max(i, 1); const [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1])*(x - a[0])/(b[0] - a[0]); };
  const tuned = (k, x) => onLine(k.tune.map(([r, f]) => [1/r, f]).sort((a, b) => a[0] - b[0]), 1/x), tuner = (k, f) => 1/onLine(k.tune.map(([r, y]) => [y, 1/r]).sort((a, b) => a[0] - b[0]), f);
  /* The setting of a generator for n clocks of the frequency f, evenly spread: {p: level at PRESCL, o: option of the frequency, div, need: what its
     oscillator has to run at}. p: the level that is wanted, or null; fcx: the clock at CLKIN, 0 if there is none. null: there is no setting. */
  function clockFit(k, f, n, p, fcx) {
    let best = null; const tune = k.tune.map(q => q[1]), lo = Math.min(...tune), hi = Math.max(...tune);
    for (const i of p === null ? [0, 1, 2] : [p]) for (let o = 0; o < k.div.length; o++) { if (k.steps[o] % n) continue; const div = o ? k.div[o]*k.pre[i] : 1, need = f*div, miss = fcx > 0 ? Math.abs(Math.log(fcx/need)) : need < lo*(1 - 1e-9) || need > hi*(1 + 1e-9) ? Infinity : Math.abs(Math.log(need/k.core)); if (miss < (best ? best.miss - 1e-9 : Infinity)) best = { p: i, o, div, need, miss }; }
    return best;
  }
  /* The clock that CLKIN needs where the oscillator inside cannot make the frequency: if possible one with which the part stays leader. */
  function clockFrom(k, f, n, p) { const list = []; for (const i of p === null ? [0, 1, 2] : [p]) k.div.forEach((d, o) => { const need = f*(o ? d*k.pre[i] : 1); if (k.steps[o] % n === 0 && o && need <= k.clkin[1]*(1 + 1e-9)) list.push(need); }); const top = list.filter(x => x >= k.clkin[0]); return (top.length ? top : list).reduce((a, x) => Math.max(a, x), 0); }
  /* The four outputs of the generator: {i, to: the controller that it clocks or null, o and a: options of frequency and phase, f, deg, and the
     levels at their pins [2], [1], [0]: 0 to ground, 1 open, 2 to VCC}. An output that no controller needs is free. */
  const levels = x => [Math.floor(x/9), Math.floor(x/3) % 3, x % 3];
  /* Which outputs may shift their phase, by the frequency options o of all four (section 5.1.3 of the data sheet): equal ones have to stand on
     CLKOUT0, 1 and 2, or on 0 and 1, or in the two pairs 0, 1 and 2, 3. Everywhere else the chip ignores the phase and gives 0 degrees.
     {ok: the outputs are grouped as the chip wants it, free: for each output whether its phase counts, pairs: there are two pairs, and nothing is said about the phase between them}. */
  function groups(o) {
    const [a, b, c, d] = o; if (a === b && b === c) return { ok: true, free: [true, true, true, c === d], pairs: false };
    if (a === b) return c === d ? { ok: true, free: [true, true, true, true], pairs: true } : { ok: d !== a, free: [true, true, false, false], pairs: false };
    return { ok: new Set(o).size === 4, free: [false, false, false, false], pairs: false };
  }
  function outputs(v) {
    const { k } = chips(v); if (!k) return []; const opts = Array.from({ length: k.outputs }, (_, i) => i < v.Nc ? v.fop : v["chf" + i]), g = groups(opts);
    return opts.map((o, i) => { const used = i < v.Nc, a0 = used ? Math.round(24*i/v.Nc) : v["chp" + i], a = !g.free[i] || a0*k.steps[o] % 24 ? 0 : a0; return { i, to: used ? i : null, o, a, f: v.fco/(o ? k.div[o]*k.pre[v.pre] : 1), deg: 15*a, freq: levels(o), ph: levels(a), free: g.free[i], asked: a0 }; });
  }
  /* Every strap of the generator, in the order of its pins: [[pin, name, level], ...]. */
  function straps(v) { const { k } = chips(v); if (!k) return []; const out = [[k.pins.PRESCL, "PRESCL", v.pre], [k.pins.MASTER, "MASTER", v.mst === "follower" ? 0 : 2], [k.pins.OUTEN, "OUTEN", 2]].concat(v.fcx > 0 ? [] : [[k.pins.CLKIN, "CLKIN", 0]]); for (const q of outputs(v)) for (const [name, list, lev] of [["FREQ", k.pins.freq, q.freq], ["PH", k.pins.ph, q.ph]]) list[q.i].forEach((pin, j) => out.push([pin, "CH" + q.i + " " + name + "[" + (2 - j) + "]", lev[j]])); return out.sort((a, b) => a[0] - b[0]); }
  /* What the switching frequency may be, as factors: of the clock that the design has. */
  const jitter = v => { const { c, k } = chips(v); return v.ck === "own" ? [1 - c.dFs, 1 + c.dFs] : k && !(v.fcx > 0) ? [k.osc[0]/k.osc[1], k.osc[2]/k.osc[1]] : [1 - v.dck, 1 + v.dck]; };
  /* What the resistor at FS may be: its oscillator has to stay in the range of the controller, also when it only stands by for a clock from outside. */
  const rangeFS = c => [c.kFS/c.fs[1] - c.rFS, c.kFS/c.fs[0] - c.rFS];
  /* The clocks that a generator gives if its clock at CLKIN stops, over the spread of its own oscillator: [least, largest], or null where it then gives none. */
  const without = v => { const { k } = chips(v); return k && v.fcx > 0 && v.mst === "leader" ? [k.osc[0]/v.ndv, k.osc[2]/v.ndv] : null; };
  const Rsen = v => v.side === "winding" ? v.Rwi : v.Rsh;
  /* Values of the design, and the parts that make them. Whoever sets the value anew gives up the parts chosen for the old one. */
  const MADE = { Fs: ["Rosc", "pre", "fop", "fcx", "Rtn", "mst"], N: ["Rosc", "pre", "fop", "Rtn"], pre: ["fop", "Rtn"], fcx: ["pre", "fop", "Rtn", "mst"], Rtn: ["Rosc"], Se: ["Rslp"], Qpt: ["Rslp"], Vo: ["Rtop"], tss: ["Css"], Von: ["Ren1"], RLL: ["Rdrp", "Cdrp"], tdu: ["Rdu"], tdl: ["Rdl"], Vdr: ["Rpf"] };
  const RANGE = { Rslp: ["c", "Rslp", "SLOPE"], Rtn: ["k", "Rtn", "OSCTUNE"], Rdu: ["g", "Rdt", "RDU"], Rdl: ["g", "Rdt", "RDL"], Vdr: ["g", "vdr", "PVCC"], tss: ["c", "tss", "SS"] };
  /* What is wrong with the value x of a part, by the data sheet, or null. */
  function outside(key, x, v) {
    if (!v || !v.ic) return null; const { c, g, q: fet, k } = chips(v), q = RANGE[key], of = q && chips(v)[q[0]], w = Object.assign({}, v, { [key]: x }), miss = (y, [a, b]) => y < a*(1 - 1e-9) || y > b*(1 + 1e-9);
    if (of) { const u = SYM[key][1]; return miss(x, of[q[1]]) ? "The data sheet allows " + S(of[q[1]][0], u) + " to " + S(of[q[1]][1], u) + " at " + q[2] + "." : null; }
    if (key === "Rosc") { const r = rangeFS(c); return miss(x, r) ? "Makes the controller's own oscillator switch at " + S(c.kFS/(x + c.rFS), "Hz") + ". It works from " + S(c.fs[0], "Hz") + " to " + S(c.fs[1], "Hz") + ", that is from " + S(r[1], O) + " to " + S(r[0], O) + "." : null; }
    if (key === "Rpf" || key === "Rpg") { const y = g.Vpf*(1 + w.Rpf/w.Rpg); return miss(y, g.vdr) ? "Makes " + S(y, "V") + " at PVCC. The driver allows " + S(g.vdr[0], "V") + " to " + S(g.vdr[1], "V") + " there, and the gates of the transistors stand " + S(fet.vgs[1], "V") + "." : null; }
    if (k && (key === "Ren1" || key === "Ren2")) { const y = v.Vg2*w.Ren2/(w.Ren1 + w.Ren2); return y > k.readyV[0]*(1 + 1e-9) ? "Puts " + S(y, "V") + " on the EN pins at the highest input voltage. The READY pin of the " + v.ck + " hangs there too, and it takes " + S(k.readyV[0], "V") + "." : null; }
    if (key === "Cpv") return x < g.cpv*(1 - 1e-9) ? "The regulator of the driver needs " + S(g.cpv, "F") + " or more here to be stable." : null;
    return null;
  }

  function realOf(d) {
    const z = chipsOf(d.lib, d.kind); if (!z) return null; const { c, g, q } = z, name = d.lib.controller;
    const fixed = new Set(["rect", "amp", "kd", "Vref", "Ri"]), among = { N: c.N, side: c.sides };
    return {
      takes: (key, x) => !fixed.has(key) && (!among[key] || among[key].includes(x)),                     // what a chip fixes, nobody sets
      given: {                                     // what the chips say in the place of the recipe
        N: v => c.N.find(n => v.Io/n <= 25) || c.N[c.N.length - 1], rect: () => "sr", side: () => c.sides[0], amp: () => c.amp, kd: () => c.kd, Vref: () => c.Vref[1], gm: () => c.gm[1], fa: () => c.fa, tb: () => c.tb[1],
        Dmax: v => Math.floor(100*(1 - c.tdmax*v.Fs) + 1e-9)/100, td: v => sig(v.tctl + v.tpd + v.tgo, 2),
        fb: v => (v.Vo0/c.Vref[1] - 1)*4990 > 400 ? "split" : "first", Rh: v => Math.min(1e3, e12(0.6*Math.max(v.Vo0/c.Vref[1] - 1, 0.01)*4990)),       // behind two filter stages: R_h is a part of the upper resistor of the divider
        Rsh: v => P.shuntDown(Math.min(c.vsen*v.N/v.Io, c.vlim[0]/(1.1*v.Ipk))), Ri: v => c.gain[1]*Rsen(v)
      },
      /* A value that a part makes: from what is wanted to what the fitted part gives. */
      fit: { Se: (want, r) => { const v = r.v; r.q("Se0", want); r.p("Rslp", () => within(v.Rosc*want/c.kS[1], c.Rslp)); return c.kS[1]*v.Rslp/v.Rosc; } },
      auto: { Se: (a, r) => c.kS[1]*within(r.v.Rosc*a/c.kS[1], c.Rslp)/r.v.Rosc },
      before(r) {
        const v = r.v; r.q("ic", name); r.q("ig", d.lib.driver); r.q("iq", d.lib.fet); r.p("Tmax", () => 85); r.p("tx", () => 0);
        // the divider comes first, because the converter works at the voltage that it really gives. Behind a second filter stage with both voltages in the
        // feedback R_h stands in series with its upper resistor
        const k0 = v.Vo/c.Vref[1] - 1; r.q("Vo0", v.Vo); r.p("two", () => false); if (v.two) { r.p("fb"); r.p("Rh"); }
        const Rh = v.two && v.fb === "split" ? v.Rh : 0; r.p("Rbot", () => lower(k0, Rh)); r.p("Rtop", () => { const x = v.Rbot*k0 - Rh; return x > 1e-6 ? e192(x) : 0; }); r.q("Vog", c.Vref[1]*(1 + (v.Rtop + Rh)/v.Rbot)); r.q("Rdv", v.Rtop + v.Rbot); if (k0 >= -1e-9) r.q("Vo", v.Vog);
        r.p("N", () => 1); const ck = r.q("ck", clockIn(d.lib, v.N)), own = ck === "own", [f1, f2] = own ? c.fs : c.sync.map(f => f/2);
        if (!(v.Fs >= f1*(1 - 1e-9) && v.Fs <= f2*(1 + 1e-9))) throw new Error((own ? "The " + name + " switches at " : "With a clock from outside the " + name + " takes " + S(c.sync[0], "Hz") + " to " + S(c.sync[1], "Hz") + " at SYNC-I, so it switches at ") + S(f1, "Hz") + " to " + S(f2, "Hz") + ". Choose a frequency in this range, or another controller");
        r.q("Fs0", v.Fs); r.q("kFS", c.kFS); r.q("rFS", c.rFS); r.q("Nc", v.N/c.pair); r.q("fck", 2*v.Fs0); r.q("turn", 360); r.q("turn2", 720); r.q("phc", 360/v.Nc); r.q("phs", 180/v.Nc); r.q("tck", v.phc/(720*v.Fs0)); if (!own) r.p("dck", () => 1e-3);
        if (own) { r.p("Rosc", () => e96(c.kFS/v.Fs0 - c.rFS)); r.q("Fs", c.kFS/(v.Rosc + c.rFS)); }
        else {
          const k = known(LIB.clock, ck);
          if (k) {                                   // the generator: its straps, its oscillator, and what comes out
            const p0 = has(d.own.pre) ? d.own.pre : null; r.p("fcx", () => clockFit(k, v.fck, v.Nc, p0, 0) ? 0 : sig(clockFrom(k, v.fck, v.Nc, p0), 5));
            const free = clockFit(k, v.fck, v.Nc, null, v.fcx), o0 = d.own.fop, z = has(o0) && k.steps[o0] % v.Nc === 0 ? { p: p0 !== null ? p0 : free ? free.p : 0, o: o0 } : clockFit(k, v.fck, v.Nc, p0, v.fcx) || free; if (z) z.div = z.o ? k.div[z.o]*k.pre[z.p] : 1; if (!z || !(v.fcx <= k.clkin[1]*(1 + 1e-9))) throw new Error("The " + ck + " cannot make " + v.Nc + " clocks of " + S(v.fck, "Hz") + " out of " + (v.fcx > 0 ? S(v.fcx, "Hz") + " at CLKIN; " + S(k.clkin[1], "Hz") + " is the most that it takes" : "its oscillator"));
            r.p("pre", () => (free || z).p); r.q("pre", z.p); r.p("fop", () => z.o); r.q("fop", z.o); r.q("ndv", z.div); r.q("fcn", v.fck*v.ndv); r.p("Rtn", () => v.fcx > 0 ? k.tune.find(q => q[1] === k.core)[0] : e96(tuner(k, v.fcn))); r.q("fco", v.fcx > 0 ? v.fcx : tuned(k, v.Rtn)); r.q("fcg", v.fco/v.ndv); r.q("Fs", v.fcg/2);
            for (let i = v.Nc; i < k.outputs; i++) { r.p("chf" + i, () => v.fop); r.p("chp" + i, () => 0); }
            // with a clock at CLKIN: leader, and its own oscillator steps in if that clock stops, unless the controllers could not take what it then gives
            r.p("mst", () => v.fcx > 0 && (v.fcx < k.clkin[0]*(1 - 1e-9) || k.osc[0]/v.ndv < c.sync[0] || k.osc[2]/v.ndv > c.sync[1]) ? "follower" : "leader");
          }
          r.q("Fsl", v.Fs*jitter(v)[0]); r.p("Rosc", () => Math.min(above(c.kFS/(c.slow*v.Fsl) - c.rFS), within(rangeFS(c)[1], rangeFS(c))));
        }
        r.q("Fin", c.kFS/(v.Rosc + c.rFS)); r.q("Fsg", v.Fs);
        r.q("kS", c.kS[1]); r.q("k13", c.k13); r.q("Gcs", c.gain[1]); r.q("vsen", c.vsen); r.q("vlim", c.vlim[1]); r.q("Iss", c.Iss[1]); r.q("ven", c.ven[1]); r.q("voff", c.voff[1]); r.q("kD", c.kD); r.q("Vpf", g.Vpf); r.q("kdt", g.kdt); r.q("sag", g.sag); r.q("kpv", g.kpv); r.q("Qg", q.Qg[0]); r.q("Ciss", q.Ciss); r.q("rgi", q.rg); r.q("rug", g.ugl); r.q("ruh", g.ugh); r.q("rlh", g.lgh);
        // the driver and its transistors: what they need does not depend on the converter, but the delay of the loop depends on them
        r.p("Vdr", () => q.vdr); r.p("Rpg", () => 10e3); r.p("Rpf", () => e96(v.Rpg*(v.Vdr/g.Vpf - 1))); r.q("Vdrg", g.Vpf*(1 + v.Rpf/v.Rpg));
        for (const k of ["Rgu", "Rgd", "Rgl", "Rgk"]) r.p(k, () => 0);
        // turning off, by the slowest driver and down to the lowest threshold: the upper transistor carries current and has its plateau to cross, the lower one
        // hands its current to its own reverse conduction. The dead time has to outlast it
        const V = v.Vdrg, slowest = V > q.vths[0] ? Math.log(V/q.vths[0]) : 0; r.q("Vpl", q.Qgs/q.Ciss); r.q("Vth", q.vths[0]); r.q("rugm", g.most.ugl); r.q("rlgm", g.most.lgl); r.q("Qgd", q.Qgd);
        r.q("tgu", (g.most.ugl + v.Rgd + q.rg)*(q.Ciss*slowest + q.Qgd/v.Vpl)); r.q("tgk", (g.most.lgl + v.Rgk + q.rg)*q.Ciss*slowest);
        const enough = t => Math.max(10e-9, Math.ceil(1e9*t/g.dts[0] - 1e-6)*1e-9); r.p("tdu", () => enough(v.tgk)); r.p("tdl", () => enough(v.tgu));
        for (const [a, b] of [["tdu", "Rdu"], ["tdl", "Rdl"]]) { r.p(b, () => within(v[a]/g.kdt, g.Rdt)); r.q(a + "g", g.kdt*v[b]); }
        r.q("tonl", Math.min(v.Vo/v.Vg1, 1)/(v.Fs*jitter(v)[0])); r.q("Ibt", g.ibt[0]); r.q("rg1", g.rg1); r.q("cpvm", g.cpv); r.q("Qbt", v.Qg + (V/g.rg1 + g.ibt[0])*v.tonl);
        r.p("Cbt", () => e12up(v.Qbt/(g.sag*V))); r.q("sagg", v.Qbt/(v.Cbt*V)); r.p("Cpv", () => e6up(Math.max(g.cpv, g.kpv*v.Cbt))); r.q("Lgu", (g.ugh + v.Rgu + q.rg)**2*q.Ciss/4); r.q("Lgl", (g.lgh + v.Rgl + q.rg)**2*q.Ciss/4);
        r.q("tctl", c.ton[1] - c.tb[1]); r.q("tpd", g.tpd[1]); r.q("tgo", V > v.Vpl ? (g.ugl + v.Rgd + q.rg)*q.Ciss*Math.log(V/v.Vpl) : 0); r.p("Rdh", () => sig(1.5*q.ron[0], 2));
      },
      after(r) {
        const v = r.v, Rs = Rsen(v); r.q("Iph", v.Io/v.N); r.q("Ilc", c.vlim[1]/Rs); r.q("Rig", v.Ri); r.q("Seg", v.Se);
        r.q("Rsl13", Rs*v.Rosc*v.Vo/(c.k13*v.L));
        r.q("Rcomp", v.R2); r.q("Ccomp", v.C1); r.q("Cpole", v.C2); r.q("fTr", v.N*v.R2*v.gm*v.Vref/(2*Math.PI*v.C*c.gain[1]*Rs*v.Vo));
        // soft start: slow enough that the output capacitors, on top of the full load, take no more than half of the way to the current limit
        r.q("Call", v.C + (v.Ccer || 0) + (v.two ? (v.Cf || 0) + (v.Cd || 0) : 0)); const room = v.N*(c.vlim[0]/Rs - v.dIL/2) - v.Io;
        r.p("tss", () => room > 0 ? Math.max(5e-3, Math.min(c.tss[1], sig(1.1*v.Call*v.Vo/(0.5*room), 2))) : 5e-3); r.p("Css", () => e12(v.tss*c.Iss[1]/v.Vref)); r.q("tssg", v.Css*v.Vref/c.Iss[1]); r.q("Iup", v.Call*v.Vo/v.tssg);
        r.p("Von", () => sig(Math.max(0.9*v.Vg1, c.vdd[0]), 2)); r.p("Ren2", () => 10e3); r.p("Ren1", () => e96(v.Ren2*(v.Von/c.ven[1] - 1))); r.q("Vong", c.ven[1]*(1 + v.Ren1/v.Ren2)); r.q("Voffg", c.voff[1]*(1 + v.Ren1/v.Ren2));
        r.p("RLL", () => 0); r.p("Rdrp", () => v.RLL > 0 ? e96(v.Nc*v.RLL*v.Vref/(v.Vo*c.kD*Rs)) : 0); if (v.Rdrp > 0) { r.p("Cdrp", () => e12(v.R2*v.C1/v.Rdrp)); } r.q("RLLg", v.Rdrp*v.Vo*c.kD*Rs/(v.Vref*v.Nc)); r.q("tLL", v.Rdrp > 0 ? v.Rdrp*(v.Cdrp || 0) : 0);
      }
    };
  }

  /* The gate voltage at both ends of the spread of the driver reference and the two divider resistor envelopes. */
  const resSpan=(v,k)=>v.resistorSpan?.(k)??.00425;
  const gates = v => { const {g}=chips(v),r=v.Rpf/v.Rpg,a=resSpan(v,"Rpf"),b=resSpan(v,"Rpg");return [g.Vpfs[0]*(1+r*(1-a)/(1+b)),g.Vpfs[2]*(1+r*(1+a)/(1-b))]; };
  /* What the boot capacitor has to give and what is left for the upper gate, with the largest charges and currents of the data sheets and nine tenths of the capacitance:
     {Q, sag, left: the voltage at the end of the longest on-time, ton, toff: the time in which it is filled again}. */
  function bootWorst(v) { const { g, q } = chips(v), V = gates(v)[0], [j1, j2] = jitter(v), ton = v.tonl, toff = Math.max((1 - v.Vo/v.Vg1)/(v.Fs*j2) - g.dts[2]*(v.tdug + v.tdlg), 1e-10), Q = q.Qg[1] + (V/g.rgs[0] + g.ibt[1] + q.igss)*ton; void j1; return { Q, sag: Q/(0.9*v.Cbt*V), left: V - Q*g.rsw[1]/toff - Q/(0.9*v.Cbt), ton, toff }; }

  // ---------------------------------------------------------------- what every part is for
  const to = (a, b, u) => S(a, u) === S(b, u) ? S(a, u) : S(a, u) + " to " + S(b, u), tween = (a, b, u) => S(a, u) + " and " + S(b, u);
  /* The parts, one entry for every value of the design that they make: chip (whose pins), title, pin, why, rows (formulas from the
     value to the part), keys (what can be set), gives (what comes back), note, second (the same at the follower), tries. at: the
     page of the app where the value belongs. */
  function fits(v) {
    if (!v || !v.ic) return []; const { c, g, q } = chips(v), Rs = Rsen(v), wind = v.side === "winding", rs = wind ? "{Rwi}" : "{Rsh}", two = v.N > c.pair, out = [], put = z => out.push(z), pin = k => c.pins[k];
    const own = v.ck === "own", [j1, j2] = jitter(v), many = v.Nc > 1, split = v.two && v.fb === "split";
    if (own) put({ id: "clock", at: "need", chip: "c", title: "Switching frequency", pin: "FS, pin " + pin("FS"), why: "One resistor sets the oscillator, which runs at twice the switching frequency.",
      rows: [row("Rosc", F("{kFS}", "{Fs0}") + "-{rFS}")], keys: ["Rosc"], gives: [row("Fsg", F("{kFS}", "{Rosc}+{rFS}"), { note: to(v.Fs*j1, v.Fs*j2, "Hz") + " over parts and temperature" })] });
    else put({ id: "clock", at: "need", chip: "c", title: "Clock from outside", pin: "SYNC-I, pin " + pin("SYNCI") + "; FS, pin " + pin("FS"), pic: "clocks",
      why: "The controller divides the clock at SYNC-I by two and starts its two phases half a period apart. So the clock runs at twice the switching frequency." + (many ? " The clocks of " + v.Nc + " controllers stand $360^\\circ/" + v.Nc + "$ of *their own* period apart. At the switching frequency that is half the angle, because the period there is twice as long, and it spreads the " + v.N + " phases evenly." : "") + " Its own oscillator stands by, " + S(100*(1 - c.slow), "", 2) + " % below that clock at its slowest, and steps in if the clock stops.",
      rows: [row("fck", "2*{Fs0}")].concat(many ? [row("phc", F("{turn}", "{Nc}"), { note: "between the clocks" }), row("phs", F("{phc}", "2"), { note: "between the phases of one controller and the next" }), row("tck", F("{phc}", "{turn2}*{Fs0}"), { note: "Renesas's equation (2)" })] : []).concat([row("Fsl", null, { note: "by the clock at its slowest, " + S(100*(1 - j1), "", 2) + " % below" }), row("Rosc", F("{kFS}", P.plain(c.slow, 2) + "*{Fsl}") + "-{rFS}", { rel: "\\ge", note: many ? "at every controller" : null })]), keys: ["Rosc"].concat(v.ck === "other" || v.fcx > 0 ? ["dck"] : []),
      gives: [row("Fin", F("{kFS}", "{Rosc}+{rFS}"), { note: "on its own, " + to(v.Fin*(1 - c.dFs), v.Fin*(1 + c.dFs), "Hz") + " over its spread" + (many ? ". Each controller then goes its own way, and the phases are no longer spread evenly" : "") })] });
    put({ id: "times", at: "stage", chip: "c", title: "Delay and blanking", pin: "inside the chips", why: "No part sets these times. The blanking is built into the controller, " + to(c.tb[0], c.tb[2], "s") + ". The delay goes through the controller, through the driver, and into the gate." + (c.lag ? " On two of its own boards Renesas measured loops that lose more phase than that explains, as if " + S(c.lag[1], "s") + " more stood somewhere in the loop, " + to(c.lag[0], c.lag[2], "s") + " from one loop to the next. Put it in as $t_x$, and all models, the load step and the worst case have it." : ""),
      rows: [], keys: ["tx"], tries: c.lag ? [v.tx > 0 ? { text: "Without it", set: {}, clear: ["tx"] } : { text: S(c.lag[1], "s") + " more, as on Renesas's boards", set: { tx: c.lag[1] } }] : [], gives: [row("td", "{tctl}+{tpd}+{tgo}"), row("tgo", "({rug}+{Rgd}+{rgi})*{Ciss}*\\ln(" + F("{Vdrg}", "{Vpl}") + ")", { note: "the gate falls to its plateau" })] });
    put({ id: "sense", at: "current", chip: "c", title: "Current sense", pin: "ISEN1\u00b1, pins " + pin("ISEN1P") + " and " + pin("ISEN1N") + "; ISEN2\u00b1, pins " + pin("ISEN2P") + " and " + pin("ISEN2N"), why: "The gain from the pins to the comparator is " + c.gain[1] + " and cannot be changed, so " + (wind ? "the winding" : "the shunt") + " alone makes $R_i$. The controller is made for " + S(c.vsen, "V") + " at the mean current of a phase, and it ends every pulse that reaches " + S(c.vlim[1], "V") + ".",
      rows: wind ? [] : [row("Rsh", F("{#vsen}", "{Iph}"), { rel: "\\le", note: "and small enough to keep the peak below the limit" })], keys: [wind ? "Rwi" : "Rsh"], gives: [row("Rig", "{Gcs}*" + rs), row("Ilc", F("{#vlim}", rs), { note: "peak of a phase, " + to(c.vlim[0]/Rs, c.vlim[2]/Rs, "A") + " over the spread" })], note: "Reached in " + c.hiccup + ", the limit switches the converter off for a while, and it starts anew.",
      tries: wind ? [] : [1.5e-3, 2e-3, 3e-3, 4e-3, 5e-3].filter(x => x !== v.Rsh && x <= 1.05*c.vsen*v.N/v.Io && x > 0.35*c.vsen*v.N/v.Io).slice(-2).map(x => ({ text: "A shunt of " + S(x, O), set: { Rsh: x } })) });
    put({ id: "filter", at: "current", chip: "c", title: wind ? "Filter across the inductor" : "Sense filter", pin: "one at each pair of ISEN pins", why: wind ? "Resistor and capacitor take the voltage of the winding alone out of the voltage of the inductor. Renesas does not recommend it where phases have to share their current." : "The same time constant as shunt and its inductance: then the pins see the current alone.",
      rows: v.Cfs > 0 && (wind || v.Lsh > 0) ? [row("Rfs", wind ? F("{L}", "{Rwi}*{Cfs}") : F("{Lsh}", "{Rsh}*{Cfs}"))] : [], keys: ["Cfs", "Rfs"], gives: [row("tauf", "{Rfs}*{Cfs}", { note: "against " + S(v.taus, "s") + " of the " + (wind ? "inductor" : "shunt") })] });
    const least = c.kS[1]*within(c.Rslp[0], c.Rslp)/v.Rosc, most = c.kS[1]*within(c.Rslp[1], c.Rslp)/v.Rosc, r13 = within(v.Rsl13, c.Rslp);
    put({ id: "ramp", at: "current", chip: "c", title: "Ramp", pin: "SLOPE, pin " + pin("SLOPE"), why: "The resistor at SLOPE sets the height of the ramp, the one at FS its pace. So the slope at the comparator follows the ratio of the two.",
      rows: [row("Rslp", F("{Rosc}*{Se0}", "{#kS}"), { note: v.Se0 < 0.999*least ? (v.Se0 > 0 ? "" : "no ramp is needed here; ") + "the pin takes " + S(c.Rslp[0], O) + " or more, so the least one is fitted" : v.Se0 > 1.001*most ? "the pin takes " + S(c.Rslp[1], O) + " at the most. A smaller shunt or a larger inductor needs less ramp" : null })], keys: ["Rslp"],
      gives: [row("Seg", "{#kS}*" + F("{Rslp}", "{Rosc}"), { note: "typical; " + to(c.kS[0]*v.Rslp/v.Rosc, c.kS[2]*v.Rslp/v.Rosc, "V/s") + " over the spread of the data sheet" })],
      after: [row("Rsl13", F(rs + "*{Rosc}*{Vo}", "{#k13}*{L}"), { note: "Renesas's equation (13), for a ramp as steep as the down slope" })], note: "Its constant, " + S(c.k13, "V/s") + " at the pins or " + S(c.k13*c.gain[1], "V/s") + " at the comparator, lies near the weak end of the spread. So a typical chip makes the ramp " + S(c.kS[1]/(c.k13*c.gain[1]), "", 2) + " times as steep as that equation says.",
      second: two ? { why: "The same resistors at FS and SLOPE as at the leader, and so the same ramp.", rows: [], keys: [] } : null,
      tries: [{ text: "Renesas's value, " + S(r13, O), set: { Rslp: r13 }, clear: ["Se"] }, { text: "The least, " + S(within(c.Rslp[0], c.Rslp), O), set: { Rslp: within(c.Rslp[0], c.Rslp) }, clear: ["Se"] }] });
    put({ id: "divider", at: "voltage", chip: "c", title: "Output voltage", pin: "VFB+, pin " + pin("VFBP") + "; VFB\u2212, pin " + pin("VFBN"), why: "The upper resistor goes to the output at the load, the lower one to the ground at the load, and VFB\u2212 with it. In the data sheet they are R2 and R1. The whole design works at the voltage that the fitted pair gives." + (v.two ? v.fb === "split" ? " Behind the second filter stage $R_h$ stands in series with the upper resistor: it comes from the load, and $C_h$ brings the voltage of the first capacitor to the same node." : v.fb === "first" ? " Here the upper resistor goes to the first capacitor, ahead of the second filter stage: what drops behind it is not corrected." : "" : ""),
      rows: [row("Rtop", "{Rbot}*\\Big(" + F("{Vo0}", "{Vref}") + "-1\\Big)" + (split ? "-{Rh}" : ""))], keys: ["Rbot", "Rtop"], gives: [row("Vog", "{Vref}*\\Big(1+" + F(split ? "{Rtop}+{Rh}" : "{Rtop}", "{Rbot}") + "\\Big)", { note: S(v.Vog*c.Vref[0]/c.Vref[1], "V", 4) + " to " + S(v.Vog*c.Vref[2]/c.Vref[1], "V", 4) + " with the spread of the reference" })],
      second: two ? { why: "The divider stands at the leader only. At the follower VFB+ goes to its own DROOP pin. Its amplifier then sees no error and leaves COMP alone, so the loop has one $g_m$, not two.", rows: [], keys: [] } : null });
    if (v.two) { const [kC, kR] = P.dampOf(false); put({ id: "two", at: "stage", chip: "c", title: "Second filter stage", pin: "between the output capacitors and the load", why: "It stands behind the shunts and the first output capacitors. " + ({ split: "$R_h$ goes from the load to the upper resistor of the divider, and $C_h$ from the first capacitor to the same node. So the output is held exact at the load, and the loop does not see the resonance.", first: "The upper resistor of the divider goes to the first capacitor, ahead of $L_f$.", load: "The upper resistor of the divider goes to the load, so the resonance stands inside the loop." }[v.fb]) + " The page on the power stage works its values out.", rows: [], keys: ["Lf", "RLf", "Cf", "Rcf", kC, kR].concat(v.fb === "split" ? ["Rh", "Ch"] : []), gives: [row("fr", F("1", "2*\\pi*\\sqrt{{Lf}*{Cs}}"), { note: "its resonance" }), row("vo2", "2*{I1f}*{Z21}", { note: "ripple at the load, peak to peak" })] }); }
    const low = Number((v.Fs/16).toPrecision(2));
    put({ id: "comp", at: "voltage", chip: "c", title: "Compensator", pin: "COMP, pin " + pin("COMP"), why: "The parts $R_2$, $C_1$ and $C_2$ of the book are called $" + R("COMP") + "$, $" + C("COMP") + "$ and $" + C("POLE") + "$ here. The first two stand in series from COMP to ground, the third one beside them.",
      rows: [], keys: ["R2", "C1", "C2"], as: { R2: "Rcomp", C1: "Ccomp", C2: "Cpole" }, gives: [], after: [row("fTr", F("{N}*{R2}*{gm}*{Vref}", "2*\\pi*{C}*{Gcs}*" + rs + "*{Vo}"), { note: "crossover by Renesas's equation (16), as a cross-check" })],
      note: "The data sheet lets $g_m$ run " + "from " + to(c.gm[0], c.gm[2], "S") + " over parts and temperature, " + S(c.gm[0]/c.gm[1], "", 2) + " to " + S(c.gm[2]/c.gm[1], "", 3) + " times the typical value, and the crossover goes with it. The page on the worst case shows what this and the other spreads leave of the margins.",
      tries: [low < 0.9*v.fx ? { text: "Cross over at " + S(low, "Hz") + ", for this spread", set: { fx: low }, clear: ["R2", "C1", "C2"] } : { text: "Back to the usual crossover", set: {}, clear: ["fx", "R2", "C1", "C2"] }],
      second: two ? { why: "The COMP pins are tied together. The three parts stand at the leader only.", rows: [], keys: [] } : null });
    put({ id: "soft", at: "real", chip: "c", title: "Soft start", pin: "SS, pin " + pin("SS"), why: "A current charges the capacitor, and the reference follows it up.", rows: [row("Css", F("{tss}*{#Iss}", "{Vref}"))], keys: ["tss", "Css"],
      gives: [row("tssg", F("{Css}*{Vref}", "{#Iss}"), { note: to(v.tssg*c.Iss[1]/c.Iss[2], v.tssg*c.Iss[1]/c.Iss[0], "s") + " over the spread of the current" }), row("Call", "{C}" + (v.ncer > 0 ? "+{Ccer}" : "") + (v.two ? "+{Cf}+{Cd}" : "")), row("Iup", F("{Call}*{Vo}", "{tssg}"), { note: "into " + (v.two || v.ncer > 0 ? "all output capacitors" : "the output capacitor") + " meanwhile, on top of the load" })], second: two ? { why: "The follower gets the same capacitor.", rows: [], keys: [] } : null });
    put({ id: "enable", at: "real", chip: "c", title: "Turn-on voltage", pin: "EN, pin " + pin("EN"), why: "A divider from the input. The pin switches on at " + S(c.ven[1], "V") + " and off at " + S(c.voff[1], "V") + "." + (chips(v).k ? " The READY pin of the " + v.ck + " hangs on the same node and holds it down until the clocks run. It takes " + S(chips(v).k.readyV[0], "V") + ", so the divider has to keep the node below that at the highest input voltage." : ""), rows: [row("Ren1", "{Ren2}*\\Big(" + F("{Von}", "{#ven}") + "-1\\Big)")], keys: ["Von", "Ren2", "Ren1"],
      gives: [row("Vong", "{#ven}*\\Big(1+" + F("{Ren1}", "{Ren2}") + "\\Big)", { note: to(v.Vong*c.ven[0]/c.ven[1], v.Vong*c.ven[2]/c.ven[1], "V") }), row("Voffg", "{#voff}*\\Big(1+" + F("{Ren1}", "{Ren2}") + "\\Big)", { note: to(v.Voffg*c.voff[0]/c.voff[1], v.Voffg*c.voff[2]/c.voff[1], "V") })], second: two ? { why: "One divider serves both EN pins.", rows: [], keys: [] } : null });
    put({ id: "droop", at: "real", chip: "c", title: "Load line", pin: "DROOP, pin " + pin("DROOP") + "; VREF, pin " + pin("VREF"), why: v.Rdrp > 0 ? "The pin takes a current that grows with the load. In the resistor to VREF it lowers the reference, so the output sinks along a load line. After a load step it stays down, and as long as the line takes less than the dip, the dip itself is hardly deeper for it." : "Without a load line VREF and DROOP are tied together. With one, the output sinks with the load and stays down after a load step, so the whole window is used on both sides.",
      rows: v.Rdrp > 0 ? [row("Rdrp", F("{Nc}*{RLL}*{Vref}", "{Vo}*{kD}*" + rs), { note: two ? "one at each controller" : null }), row("Cdrp", F("{R2}*{C1}", "{Rdrp}"))] : [], keys: ["RLL"].concat(v.Rdrp > 0 ? ["Rdrp", "Cdrp"] : []), gives: v.Rdrp > 0 ? [row("RLLg", F("{Rdrp}*{Vo}*{kD}*" + rs, "{Vref}*{Nc}"), { note: "that is " + S(v.RLLg*v.Io, "V") + " lower at full load" })].concat(v.tLL > 0 ? [row("tLL", "{Rdrp}*{Cdrp}", { note: "the current reaches the reference behind this filter" })] : []) : [], note: v.Rdrp > 0 ? "The loop, the load step and the worst case have the load line. The pages show the loop at COMP, which holds the way of the voltage and that of the current." : null });
    // the driver
    put({ id: "dead", at: "real", chip: "g", title: "Dead times", pin: "RDU and RDL", why: "Each resistor keeps one transistor waiting after the other one has been told to turn off: RDU the upper one, RDL the lower one. So RDU has to outlast the turn-off of the lower transistor, and RDL that of the upper one, which carries the current and has a plateau to cross. Both are counted with the weakest driver and down to the lowest threshold.",
      rows: [row("tgk", "({rlgm}+{Rgk}+{rgi})*{Ciss}*\\ln(" + F("{Vdrg}", "{Vth}") + ")", { note: "lower transistor" }), row("tgu", "({rugm}+{Rgd}+{rgi})*\\Big({Ciss}*\\ln(" + F("{Vdrg}", "{Vth}") + ")+" + F("{Qgd}", "{Vpl}") + "\\Big)", { note: "upper transistor" }), row("Rdu", F("{tdu}", "{kdt}")), row("Rdl", F("{tdl}", "{kdt}"))], keys: ["tdu", "Rdu", "tdl", "Rdl"],
      gives: [row("tdug", "{kdt}*{Rdu}", { note: to(v.tdug*g.dts[0], v.tdug*g.dts[2], "s") }), row("tdlg", "{kdt}*{Rdl}", { note: to(v.tdlg*g.dts[0], v.tdlg*g.dts[2], "s") + ". The driver counts between its own outputs, without a load" })], tries: [{ text: "Twice the dead time", set: { tdu: 2*v.tdug, tdl: 2*v.tdlg }, clear: ["Rdu", "Rdl"] }] });
    put({ id: "gate", at: "real", chip: "g", title: "Gate voltage", pin: "PVCC and FB", why: "A regulator in the driver makes the gate voltage. The transistor wants " + S(q.vdr, "V") + " and may see " + S(q.vgs[1], "V") + " at the most. In the data sheet the two resistors are $R_F$ and $R_G$.", rows: [row("Rpf", "{Rpg}*\\Big(" + F("{Vdr}", "{#Vpf}") + "-1\\Big)")], keys: ["Vdr", "Rpg", "Rpf"],
      gives: [row("Vdrg", "{#Vpf}*\\Big(1+" + F("{Rpf}", "{Rpg}") + "\\Big)", { note: to(...gates(v), "V") + " with the driver and divider limits from Worst case; it takes an input of at least " + S(v.Vdrg + g.drop, "V") })] });
    put({ id: "boot", at: "real", chip: "g", title: "Boot capacitor", pin: "BOOT to PHS; PVCC to ground", why: "At every turn-on the upper gate takes its charge out of the boot capacitor, and as long as it is up, the driver's upper part and a resistor inside, from UGL to PHS, go on taking current. All of it may cost " + S(100*g.sag, "", 2) + " % of the voltage. The capacitor at PVCC has to fill it again.",
      rows: [row("tonl", null, { note: "at the lowest input voltage and the slowest clock" }), row("Qbt", "{Qg}+\\Big(" + F("{Vdrg}", "{rg1}") + "+{Ibt}\\Big)*{tonl}", { note: "equation (4) of the data sheet" }), row("Cbt", F("{Qbt}", "{#sag}*{Vdrg}"), { rel: "\\ge" }), row("Cpv", "{kpv}*{Cbt}", { rel: "\\ge", note: "and " + S(g.cpv, "F") + " or more, or the regulator is not stable" })], keys: ["Cbt", "Cpv"], gives: [row("sagg", F("{Qbt}", "{Cbt}*{Vdrg}"))],
      note: "These are the capacitances that have to be left with " + S(v.Vdrg, "V") + " on them. A small ceramic capacitor loses a part of its value there." });
    put({ id: "gres", at: "real", chip: "g", title: "Gate resistors", pin: "UGH, UGL, LGH, LGL", why: "The driver has one output for each direction, so every edge can have its own resistor. Begin with 0 \u03a9 and keep the places on the board. The resistance that is already there damps the gate as long as its loop stays below the inductance given here.", rows: [], keys: ["Rgu", "Rgd", "Rgl", "Rgk"],
      gives: [row("Lgu", F("({ruh}+{Rgu}+{rgi})^2*{Ciss}", "4"), { rel: "\\le", note: "upper gate, turning on" }), row("Lgl", F("({rlh}+{Rgl}+{rgi})^2*{Ciss}", "4"), { rel: "\\le", note: "lower gate, turning on" })], note: "The resistor at UGL is a part of the delay $t_d$: every ohm adds " + S(q.Ciss*Math.log(v.Vdrg/v.Vpl), "s") + " to it." });
    return out;
  }

  // ---------------------------------------------------------------- the steps of the other pages, for a design with real parts
  const steps0 = P.steps;
  P.steps = (kind, v) => {
    const st = steps0(kind, v); if (!v || !v.ic) return st; const { c } = chips(v), name = v.ic, wind = v.side === "winding", all = [...st.stage, ...st.current, ...st.voltage], of = id => all.find(s => s.id === id) || {}, only = (s, key, list) => { s.picks = (s.picks || []).map(p => p.key !== key ? p : Object.assign({}, p, { options: p.options.filter(o => list.includes(o[0])) })).filter(p => p.options.length > 1); }, no = key => t => !(t.set && key in t.set);
    const duty = of("duty"); only(duty, "N", c.N); duty.picks = duty.picks.filter(p => p.key !== "rect");
    of("delay").fits = ["times"]; of("delay").tries = [];
    const sense = of("sense"); only(sense, "side", c.sides); sense.fits = ["sense"]; sense.keys = []; sense.more = []; sense.tries = []; sense.after = sense.after.filter(r => r.l !== "Gsa");
    sense.why = "$R_i$ says how many volts the comparator sees for an ampere of the sensed current. In the " + name + " the amplifier is inside and its gain is fixed, so the resistor in the current's way decides alone.";
    const chain = of("chain"); if (chain.id) { chain.fits = ["filter"]; chain.keys = chain.keys.filter(k => k !== "fa" && k !== (wind ? "Rwi" : "Rsh") && k !== "Cfs" && k !== "Rfs"); chain.tries = chain.tries.filter(no("fa")).filter(no("Rsh")); }
    const ramp = of("ramp"); if (ramp.id) { ramp.fits = ["ramp"]; ramp.tries = ramp.tries.filter(no("Se")).map(t => Object.assign({}, t, { clear: (t.clear || []).concat("Rslp") })); }
    const amp = of("amp"); amp.picks = []; amp.keys = ["gm"]; amp.more = []; amp.fits = ["divider"]; amp.box = ["key", "Nothing divides the output of this amplifier before the comparator, so $k_d=1$. The spread of its $g_m$, " + S(c.gm[0], "S") + " to " + S(c.gm[2], "S") + " over temperature, is the spread of your crossover."];
    const parts = of("parts"); parts.fits = ["comp"]; parts.keys = [];
    return st;
  };

  // ---------------------------------------------------------------- checks against the data sheets
  /* Q of the double pole at both ends of the input range, for a ramp Se: [least, largest], or null where the loop is unstable. */
  function spreadOfQ(kind, v, Se) { let a = Infinity, b = 0; for (const Vg of [v.Vg1, v.Vg2]) { let z; try { z = P.KIND[kind].make(Object.assign({}, v, { Se }), { Vg, Io: v.Io }); } catch (e) { continue; } if (!z.ccm) continue; if (!(z.Qp > 0) || !isFinite(z.Qp)) return null; a = Math.min(a, z.Qp); b = Math.max(b, z.Qp); } return b > 0 ? [a, b] : null; }
  /* The limits of the chip for the switching simulation: high and low, what its amplifier can give at COMP; peak, the signal at the comparator at which the current limit
     ends a pulse, without the ramp; count: so many of these pulses of a phase within so many clock periods stop the converter. */
  const limitsOf = v => { const { c } = chips(v); return { high: c.comp[1], peak: c.gain[1]*c.vlim[1], count: c.count, name: v.ic }; };
  /* Pulse and pause at the PWM pin for the duty cycle D of the switch node and a clock period T: both together are the period. The driver holds the upper gate back by its dead
     time, x times the nominal one, so the pulse is longer by that. */
  const pwm = (v, D, T, x) => { const t = (has(x) ? x : 1)*v.tdug; return { on: D*T + t, off: (1 - D)*T - t }; };
  const checks0 = P.checks, pct = (x, n) => P.fix(100*x, n || 0) + " %";
  /* Every line names the card (fit) of the part that it is about, so that it also stands beside the field there. */
  P.checks = (kind, Q, seen) => {
    const out = checks0(kind, Q, seen), v = Q && Q.v; if (v && v.bank) out.push(...P.bankChecks(v, seen && seen.rate ? seen.rate.more : null, kind)); if (v) out.push(...P.besideChecks(v, seen && seen.rate ? seen.rate.more : null, kind)); if (!v || !v.ic) return out;
    const { c, g, q, k } = chips(v), Rs = Rsen(v), say = (ok, text, fit, page) => out.push({ ok, page: page || "real", text, fit: fit || null }), a = v.ic, b = v.ig, t = v.iq, [j1, j2] = jitter(v), T = 1/(v.Fs*j2), lim = c.vlim[0], split = v.two && v.fb === "split";
    // pulse and pause at the PWM pins: together one period, the dead time ahead of the upper transistor is a part of the pulse
    const on = pwm(v, v.D2, T, g.dts[0]).on, off = pwm(v, v.D1, T, g.dts[2]).off, short = [c.ton[2], c.toff[2]], room = Math.min(on/short[0], off/short[1]);
    say(room > 1.3 ? "ok" : room > 1 ? "warn" : "bad", "At the PWM pins a pulse is no shorter than " + S(on, "s") + " and a pause no shorter than " + S(off, "s") + ", at full load, with the fastest clock and the dead time counted. The " + a + " can always make pulses of " + S(short[0], "s") + " and pauses of " + S(short[1], "s") + (room > 1 ? "." : on < short[0] ? ". The output would rise. A lower switching frequency makes the pulse longer." : ". The output would sag. A lower switching frequency makes the pause longer."), "dead");
    // supplies, gates, switch node, transistors
    const need = v.Vdrg + g.drop, lo = Math.max(c.vdd[0], g.vdd[0], need), hi = [[a, c], [b, g]].filter(x => v.Vg2 > x[1].vdd[1]*(1 + 1e-9)), G = gates(v);
    say(v.Vg1 >= lo*(1 - 1e-9) && !hi.length ? "ok" : "bad", v.Vg1 < lo*(1 - 1e-9) ? "The input falls to " + S(v.Vg1, "V") + ", and " + (lo === need ? "the driver needs " + S(lo, "V") + " for " + S(v.Vdrg, "V") + " at the gates. Lower the gate voltage, or give the driver a supply of its own." : "the chips need " + S(lo, "V") + ".") : hi.length ? "The input rises to " + S(v.Vg2, "V") + ". The supply pin of the " + hi.map(x => x[0] + " takes " + S(x[1].vdd[1], "V")).join(", that of the ") + ": it needs a supply of its own, " + to(lo, Math.min(...hi.map(x => x[1].vdd[1])), "V") + "." : "The input, " + to(v.Vg1, v.Vg2, "V") + ", can feed both chips directly. For " + S(v.Vdrg, "V") + " at the gates the driver needs " + S(need, "V") + ".", "gate");
    const over = v.Vdrg > g.vdr[1]*(1 + 1e-9), under = v.Vdrg < g.vdr[0]*(1 - 1e-9), top = q.vgs[1], edge = G[1] > g.vdr[1] || G[0] < g.vdr[0];
    say(over || under || G[1] > top ? "bad" : edge ? "warn" : "ok", "The divider at FB makes " + S(v.Vdrg, "V") + " for the gates, " + to(G[0], G[1], "V") + " with its spread. The driver works from " + S(g.vdr[0], "V") + " to " + S(g.vdr[1], "V") + ", and the gates of the " + t + " stand " + S(top, "V") + " at the very most" + (G[1] > top ? ": **this can destroy them.**" : over ? ": too much for the driver." : under ? ": too little for the driver." : edge ? ". At one end of the spread it leaves the range of the driver." : "."), "gate");
    const phs = v.Vg2 > g.phs[0]*(1 + 1e-9), part = v.Vg2/q.vds;
    say(phs || part > 1 ? "bad" : part > 0.75 ? "warn" : "ok", "The switch node swings up to the input voltage, " + S(v.Vg2, "V") + ", ringing not counted. The PHS pin of the " + b + " takes " + S(g.phs[0], "V") + (phs ? ", " + S(g.phs[1], "V") + " at the very most, and no other supply of the chip changes that: a lower input voltage or another driver does" : "") + ". The transistors block " + S(q.vds, "V") + "." + (v.Vg2 + G[1] > g.bootAbs ? " And BOOT, above it, would see more than the " + S(g.bootAbs, "V") + " that it stands." : ""), "gate");
    if (v.Vo > c.isen[1]) say(v.Vo > c.isen[0] ? "bad" : "warn", "The sense pins stand at the output voltage. They take " + S(c.isen[0], "V") + ", and " + S(c.isen[1], "V") + " where heavy ions hit the chip.", "sense");
    if (seen && seen.rate && seen.rate.dev.Q2) {
      const [Iu, Il] = ["Q1", "Q2"].map(z => seen.rate.dev[z]), I = Math.max(Iu.rms[0], Il.rms[0]), pk = Math.max(Iu.peak[0], Il.peak[0]), W = losses(v, { Vg: v.Vg2, Io: v.Io }), Wlo = losses(v, { Vg: v.Vg1, Io: v.Io }), heat = Math.max(W.upper, W.lower, Wlo.upper, Wlo.lower), dT = heat*q.theta, hot = v.Tmax + dT;
      if (W.unavailable) say("bad", W.unavailable, "gate");
      else say(I > q.id || pk > q.idp || hot > q.tj ? "bad" : I > 0.8*q.id || hot > q.tj - 25 ? "warn" : "ok", "The lower transistor carries " + S(Il.rms[0], "A") + " rms, the upper one " + S(Iu.rms[0], "A") + ", with peaks of " + S(pk, "A") + ". The " + t + " is rated " + S(q.id, "A") + " all the time and " + S(q.idp, "A") + " for 300 \u00b5s" + (I > q.id || pk > q.idp ? ". **Current rating exceeded.**" : ".") + " At full load across the two input endpoints the highest estimated transistor loss is " + S(heat, "W") + ". Assuming a board at " + P.fix(v.Tmax, 1) + " \u00b0C gives an estimated junction temperature of " + P.fix(hot, 1) + " \u00b0C against a " + P.fix(q.tj, 0) + " \u00b0C limit." + (hot > q.tj ? " **Junction temperature exceeds its limit.**" : ""), "gate");
    }
    // current limit, soft start, load step
    const pk = v.Ipk*Rs; say(pk <= 0.95*lim ? "ok" : pk <= lim ? "warn" : "bad", "Peak of full load at the ISEN pins: " + S(pk, "V") + ". The current limit stands between " + tween(c.vlim[0], c.vlim[2], "V") + ", that is " + to(c.vlim[0]/Rs, c.vlim[2]/Rs, "A") + " a phase" + (pk <= 0.95*lim ? "." : pk <= lim ? ", and a load step may reach it. A smaller shunt gives room." : ". It would end the pulses at full load. Take a smaller shunt."), "sense");
    const Iup = v.Iup*c.Iss[2]/c.Iss[1], full = ((v.Io + Iup)/v.N + v.dIL/2)*Rs, bare = (Iup/v.N + v.dIL/2)*Rs;
    say(full <= lim ? "ok" : bare <= lim ? "warn" : "bad", "During soft start the output capacitors take " + S(Iup, "A") + (bare > lim ? ", and that alone puts " + S(bare, "V") + " at the pins of a phase. The current limit begins at " + S(lim, "V") + ": **it does not start,** it tries again and again. A larger capacitor at SS makes it slower." : ". With the full load on at the same time a phase peaks at " + S(full, "V") + " at its pins" + (full <= lim ? ", below the " + S(lim, "V") + " at which the current limit begins." : ". The current limit begins at " + S(lim, "V") + ", so it starts only with less load. A larger capacitor at SS helps.")), "soft");
    const runs = seen && seen.dips ? seen.dips.filter(z => !z.error && has(z.ip)) : [];       // the current of every phase, followed through the simulated load steps
    if (runs.length) {
      const top = runs.reduce((x, z) => z.ip > x.ip ? z : x), low = runs.reduce((x, z) => z.im < x.im ? z : x), y = top.ip*Rs, back = -low.im*Rs, stop = runs.filter(z => z.stop > 0);
      say(stop.length ? "bad" : y <= lim ? "ok" : "warn", "Largest peak of a phase while the load steps by " + S(runs[0].dI, "A") + ", in the simulation: " + S(top.ip, "A") + " or " + S(y, "V") + " at the pins" + (stop.length ? ". The current limit ends pulses, and " + c.hiccup + " are enough to stop the converter: " + S(Math.min(...stop.map(z => z.stop)), "s") + " after the step it would start anew. A smaller shunt, a larger inductor or a smaller step keeps away from it." : y <= lim ? ". The current limit begins at " + S(lim, "V") + "." : ". The current limit may begin at " + S(lim, "V") + ", and in " + c.hiccup + " it stops the converter. A smaller shunt, a larger inductor or a smaller step keeps away from it."), "sense", "step");
      if (back > 0.8*c.vnoc[0]) say(back > c.vnoc[0] ? "bad" : "warn", "When the load goes, the current of a phase runs backwards to " + S(low.im, "A") + ", " + S(-back, "V") + " at the pins. At " + S(-c.vnoc[0], "V") + " the " + a + " may stop at once.", "sense", "step");
    }
    const weak = c.kS[0]/c.kS[1]*v.Se, strong = c.kS[2]/c.kS[1]*v.Se, w = spreadOfQ(kind, v, weak), z = spreadOfQ(kind, v, strong); say(!w || !z ? "bad" : w[1] > 1.6 || z[0] < 0.35 ? "warn" : "ok", !w || !z ? "With the weakest ramp that the data sheet allows, " + S(weak, "V/s") + ", the current loop is unstable. Take a larger $R_{\\mathrm{SLOPE}}$." : "The ramp of the chip lies between " + tween(weak, strong, "V/s") + ". $Q_p$ then lies between " + S(Math.min(w[0], z[0]), "", 2) + " and " + S(Math.max(w[1], z[1]), "", 2) + (w[1] > 1.6 ? ": the double pole rings with the weakest one. A larger $R_{\\mathrm{SLOPE}}$ helps." : z[0] < 0.35 ? ": with the strongest one the current loop hardly shows." : "."), "ramp");
    for (const [key, fit] of [["Rosc", "clock"], ["Rslp", "ramp"], ["Rtn", "clkgen"], ["Rdu", "dead"], ["Rdl", "dead"], ["Cpv", "boot"]]) { const no = has(v[key]) && outside(key, v[key], v); if (no) say("bad", "$" + SYM[key][0] + "$ is " + S(v[key], SYM[key][1]) + ". " + no, fit); }
    // the driver: its regulator, its heat, the dead times, the boot capacitor
    const I = 2*v.Qg*v.Fs, Im = 2*q.Qg[1]*v.Fs*j2, W = losses(v, { Vg: v.Vg2, Io: v.Io }), dT = W.pack*g.theta, dM = W.packMost*g.theta, Tj = v.Tmax + dM;
    say(Im > g.imax || Tj > g.tj ? "bad" : Im > 0.8*g.imax || Tj > g.tj - 25 ? "warn" : "ok", "The gates of a phase take " + S(I, "A") + " out of the driver's regulator, " + S(Im, "A") + " at the most, and it gives " + S(g.imax, "A") + ". The driver takes " + S(W.driver, "W") + " from the input, " + S(W.driverMost, "W") + " with the largest currents of the data sheets. What stays in its package warms it by about " + P.fix(dT, 0) + " K, " + P.fix(dM, 0) + " K at the most: a junction of " + P.fix(Tj, 0) + " \u00b0C with " + P.fix(v.Tmax, 0) + " \u00b0C around it, on the board of the data sheet. " + S(g.tj, "") + " \u00b0C is the limit.", "gate");
    const spare = [["RDU", v.tdug, v.tgk, "lower"], ["RDL", v.tdlg, v.tgu, "upper"]].map(x => x.concat(g.dts[0]*x[1] - x[2])), worse = spare.reduce((x, y) => y[4] < x[4] ? y : x);
    say(worse[4] >= -1e-12 ? "ok" : worse[1] >= worse[2] ? "warn" : "bad", worse[4] >= -1e-12 ? "The dead times, " + S(v.tdug, "s") + " and " + S(v.tdlg, "s") + ", outlast the turn-off of the transistor before them, " + S(v.tgk, "s") + " and " + S(v.tgu, "s") + ", also at the short end of their spread. The inductance of the gate loops is not counted." : "The dead time at " + worse[0] + ", " + S(worse[1], "s") + " or " + S(g.dts[0]*worse[1], "s") + " at the least, is " + (worse[1] >= worse[2] ? "hardly longer" : "shorter") + " than the " + S(worse[2], "s") + " that the " + worse[3] + " transistor may need to turn off: both could conduct at once, from the input to ground. The losses given here know nothing of it. " + (worse[3] === "lower" ? "A smaller $R_{\\mathrm{LGL}}$" : "A smaller $R_{\\mathrm{UGL}}$") + " or a larger $R_{\\mathrm{" + (worse[0] === "RDU" ? "DU" : "DL") + "}}$ helps.", "dead");
    const B = bootWorst(v), little = v.Cpv < g.kpv*v.Cbt*(1 - 1e-6);
    say(B.left < g.uvb ? "bad" : v.sagg > 1.05*g.sag || little ? "warn" : "ok", "A pulse takes " + S(v.Qbt, "C") + " out of the boot capacitor, " + P.fix(100*v.sagg, 1) + " % of its voltage; " + S(B.Q, "C") + " and " + P.fix(100*B.sag, 1) + " % with the largest charges of the data sheets and a tenth less capacitance. The upper gate then still has " + S(B.left, "V") + " at the end of the pulse" + (B.left < g.uvb ? ", and below " + S(g.uvb, "V") + " the driver lets it fall. A larger boot capacitor or a longer pause helps." : v.sagg > 1.05*g.sag ? ". " + pct(g.sag) + " is what the data sheet goes for." : little ? ". The capacitor at PVCC should be " + P.plain(g.kpv, 2) + " times as large as this one." : "."), "boot");
    if (Math.abs(v.Vog/v.Vo0 - 1) > 5e-3) say(Math.abs(v.Vog/v.Vo0 - 1) > 0.02 ? "bad" : "warn", "The divider at VFB+ gives " + S(v.Vog, "V", 4) + ", and " + S(v.Vo0, "V", 4) + " is wanted. Everything here is worked out for the voltage that it gives.", "divider");
    if (v.tssg < c.tss[0]*0.999 || v.tssg > c.tss[1]*1.001) say("warn", "Soft start in " + S(v.tssg, "s") + ". The data sheet gives " + to(c.tss[0], c.tss[1], "s") + ".", "soft");
    if (v.Vong*c.ven[2]/c.ven[1] > v.Vg1) say(v.Vong > v.Vg1 ? "bad" : "warn", "The divider at EN lets the converter start at up to " + S(v.Vong*c.ven[2]/c.ven[1], "V") + ", above the lowest input voltage.", "enable");
    // the clock
    if (v.ck === "own" && Math.abs(v.Fs/v.Fs0 - 1) > 0.02) say(Math.abs(v.Fs/v.Fs0 - 1) > 0.1 ? "bad" : "warn", "The resistor at FS gives a switching frequency of " + S(v.Fs, "Hz") + ", and " + S(v.Fs0, "Hz") + " is wanted. Everything here is worked out for the frequency that it gives.", "clock");
    if (v.ck === "own" && (v.Fs < c.fs[0]*(1 - 1e-9) || v.Fs > c.fs[1]*(1 + 1e-9))) say("bad", "The resistor at FS makes " + S(v.Fs, "Hz") + ". The " + a + " switches at " + to(c.fs[0], c.fs[1], "Hz") + ".", "clock");
    if (v.ck !== "own") {
      const low = 2*v.Fs*j1, few = 2*v.Fs*j2, own = 2*v.Fin, fast = own*(1 + c.dFs), gap = 1 - own/low, left = 1 - fast/low;
      say(gap > 1 - c.slow - 5e-4 ? "ok" : left > 0 ? "warn" : "bad", "The controller's own oscillator is set to " + S(own, "Hz") + ", " + P.fix(100*gap, 1) + " % below the clock at its slowest, " + S(low, "Hz") + ". The data sheet asks for " + S(100*(1 - c.slow), "", 2) + " %. " + (left > 0 ? "At the fast end of its own spread " + P.fix(100*left, 1) + " % are left, so the clock always comes first." : "At the fast end of its own spread the two meet, and the controller changes from one to the other and back.") + (gap > 1 - c.slow - 5e-4 ? "" : " A larger $R_{\\mathrm{FS}}$ keeps them apart."), "clock");
      if (low < c.sync[0]*(1 - 1e-9) || few > c.sync[1]*(1 + 1e-9)) say("bad", "The clock runs at " + to(low, few, "Hz") + ", and SYNC-I takes " + S(c.sync[0], "Hz") + " to " + S(c.sync[1], "Hz") + ".", "clock");
      const alone = ", every controller goes on with its own oscillator, at " + S(v.Fin, "Hz") + (v.Nc > 1 ? ", and the phases are no longer spread evenly: more ripple, and beats between the controllers." : ".");
      if (k) {
        const lost = without(v), out4 = outputs(v), G4 = groups(out4.map(q => q.o)), idle = out4.filter(q => q.to === null && q.asked && !q.free);
        if (Math.abs(v.Fs/v.Fs0 - 1) > 0.02) say(Math.abs(v.Fs/v.Fs0 - 1) > 0.1 ? "bad" : "warn", "The " + v.ck + " gives a switching frequency of " + S(v.Fs, "Hz") + ", and " + S(v.Fs0, "Hz") + " is wanted.", "clkgen");
        if (v.Vg1 < k.vdd[0] || v.Vg2 > k.vdd[1]) say("bad", "The " + v.ck + " takes a supply of " + S(k.vdd[0], "V") + " to " + S(k.vdd[1], "V") + ".", "clkgen");
        if (!G4.ok) say("bad", "The frequencies of its outputs are spread in a way that the " + v.ck + " does not know. Equal ones have to stand on CLKOUT0, 1 and 2, or on CLKOUT0 and 1, or in the pairs 0, 1 and 2, 3.", "clkgen"); else if (idle.length) say("info", idle.map(q => "CLKOUT" + q.i).join(" and ") + (idle.length > 1 ? " run at frequencies" : " runs at a frequency") + " that no other output has, or in no pair: the chip then ignores the phase and starts at 0\u00b0.", "clkgen");
        if (v.mst === "leader" && v.fcx > 0 && v.fcx < k.clkin[0]*(1 - 1e-9)) say("bad", "As leader the " + v.ck + " takes " + to(k.clkin[0], k.clkin[1], "Hz") + " at CLKIN. With " + S(v.fcx, "Hz") + " MASTER has to go to ground.", "clkgen");
        if (v.mst === "follower" && !(v.fcx > 0)) say("bad", "With MASTER at ground the " + v.ck + " has no oscillator of its own, and there is no clock at CLKIN: it gives none.", "clkgen");
        if (lost) { const wrong = lost[0] < c.sync[0] || lost[1] > c.sync[1]; say(wrong ? "bad" : Math.abs(k.core/v.ndv/v.fck - 1) > 0.02 ? "warn" : "info", "If the clock at CLKIN stops or is late, the " + v.ck + " goes on with its own oscillator. The controllers then get " + to(lost[0], lost[1], "Hz") + (wrong ? ", and SYNC-I takes " + to(c.sync[0], c.sync[1], "Hz") + ". Tie MASTER to ground: then its outputs stop, and the controllers go on by themselves." : ", and the converter switches at about " + S(k.core/v.ndv/2, "Hz") + " in place of " + S(v.Fs, "Hz") + ". It is not designed for that."), "clkgen"); }
        else say("info", (v.mst === "follower" ? "If the clock at CLKIN stops, so do the outputs of the " + v.ck + ". Then" : "If the " + v.ck + " stops") + alone, "clkgen");
        if (v.Nc > 1) { const same = v.phc % 360 === 0, z = v.mst === "follower" && v.fcx === k.skew.at ? k.skew.rows.find(q => Math.abs(q[0]/v.fck - 1) < 1e-6 && q[1] === same && v.phc % 90 === 0) : null, x = z ? z[2] : Math.max(...k.skew.rows.map(q => q[2])); say(z ? "ok" : "info", z ? "Two outputs of the " + v.ck + " are off by " + S(x, "s") + " at the most, " + S(360*x*v.Fs, "\u00b0", 2) + " of a switching period." : "How far two outputs of the " + v.ck + " may be off is given only for 1 MHz made from a clock of 48 MHz at CLKIN: " + S(x, "s") + ". Taken as an estimate here, that is " + S(360*x*v.Fs, "\u00b0", 2) + " of a switching period.", "clkgen"); }
        const r = (1-resSpan(v,"Ren1"))*v.Ren1/((1+resSpan(v,"Ren2"))*v.Ren2), y = v.Vg2/(1 + r), sink = v.Vg2/((1-resSpan(v,"Ren1"))*v.Ren1), tooMuch = y > k.readyV[0] || sink > k.readyI;
        say(tooMuch ? "bad" : "ok", "The READY pin of the " + v.ck + " hangs at the EN pins. " + (y > k.readyV[0] ? "The divider lets it rise to " + S(y, "V") + ", and it takes " + S(k.readyV[0], "V") + (y > k.readyV[1] ? ", " + S(k.readyV[1], "V") + " at the very most: **this can destroy it.**" : ".") + " A larger $R_{\\mathrm{EN1}}$ helps, or a transistor between the two." : "It sees " + S(y, "V") + " at the most, of " + S(k.readyV[0], "V") + ".") + " While it holds them down it sinks " + S(sink, "A") + (sink > k.readyI ? ", more than the " + S(k.readyI, "A") + " for which its low level is given: take larger resistors." : "."), "enable");
        say("info", "The " + v.ck + " needs up to " + S(k.ready[2], "s") + " from its supply to its first clock. With READY at the EN pins no controller starts before, on its own oscillator and out of step.", "clkgen");
      } else say("info", (v.Nc > 1 ? "It takes " + v.Nc + " clocks of " + S(v.fck, "Hz") + ", " + Math.round(v.phc) + "\u00b0 apart" : "It takes a clock of " + S(v.fck, "Hz")) + ", below " + S(c.vsync[0], "V") + " and above " + S(c.vsync[1], "V") + ". If it stops" + alone, "clock");
    }
    // what stands in no data sheet
    const corners = seen && seen.map ? seen.map.flat().filter(x => x && !x.error && x.stable && isFinite(x.pm) && x.fx > 0) : [], n = corners.length ? corners.reduce((x, y) => y.pm < x.pm ? y : x) : null;
    if (n && c.lag) { const more = c.lag.map(x => 360*n.fx*Math.max(x - (v.tx || 0), 0)); if (more[1] > 1) say(n.pm - more[1] < 45 ? "warn" : "info", "Renesas measured the loops of two of its own boards. They lose more phase than this model says, as if " + S(c.lag[1], "s") + " more delay stood in the loop, " + to(c.lag[0], c.lag[2], "s") + " from loop to loop. No data sheet names it. At your crossover, " + S(n.fx, "Hz") + ", that would be " + P.fix(more[1], 0) + "\u00b0: " + P.fix(n.pm - more[1], 0) + "\u00b0 would be left of your phase margin of " + S(n.pm, "\u00b0") + ". Measure your board, or cross over lower.", "comp"); }
    if (v.RLLg > 0) { const f = seen && seen.map ? seen.map.flat().find(x => x && x.div && x.Io === v.Io) : null; say("info", "With the load line of " + S(v.RLLg, O) + " the output stands at " + S(P.sunk(v, (v.Vo - v.RLLg*v.Io)/v.Io), "V", 4) + " at full load, " + S(v.RLLg*v.Io, "V") + " below its value without load. The loop, the load step and the worst case have it." + (f ? " A network analyzer at the divider reads another loop than the pages show, the way of the voltage alone: at " + S(f.Vg, "V") + " and full load it crosses over at about " + S(f.div.fx, "Hz") + " with " + S(f.div.pm, "\u00b0") + " of phase margin." : ""), "droop"); }
    if (!(v.side === "winding") && W.shunt > 0.03*v.Vo*v.Io) say("info", "The shunts take " + S(v.N*W.shunts, "W") + " at full load, " + P.fix(100*v.N*W.shunts/(v.Vo*v.Io), 0) + " % of the output power.", "sense");
    if (split && v.Rtop <= 0) say("bad", "$R_h$ is larger than the upper resistor of the divider has to be, so the output cannot come down to " + S(v.Vo0, "V") + ". Take a smaller one.", "divider");
    const cold = Math.max(c.temp[0], g.temp[0], q.temp[0]), who = [[c, a], [g, b], [q, t]].filter(x => x[0].temp[0] === cold)[0][1]; if (cold > -55) say("info", "The " + who + " is rated down to " + P.fix(cold, 0) + " \u00b0C, the other parts further.");
    return out;
  };
  /* What is fitted and yet unknown to the models, for every page and export that shows a result. */
  const leftOut = () => [];                        // (the load line stood here until the models had it)
  /* What the book's script does not have, for the sessions that are written for it. */
  const notInScript = v => !v ? [] : (v.RLLg > 0 ? ["The load line of " + S(v.RLLg, O) + " is not in the book's script: these lines reckon without it, so their numbers differ from those of the app."] : []).concat(v.Lesl > 0 || v.Lcer > 0 ? ["The inductance in series with the capacitors (" + [v.Lesl > 0 ? S(v.Lesl, "H") : null, v.Lcer > 0 ? S(v.Lcer, "H") + " at the ceramic ones" : null].filter(Boolean).join(", ") + ") is not in the book's script: these lines reckon without it, so their numbers differ a little from those of the app."] : []);

  // ---------------------------------------------------------------- losses
  // A buck winding is shared with the sense model when side === "winding".
  // Only one Lf sits downstream of the combined phase current.
  function inductorLosses(v, pt, c) {
    const N = v.N || 1, R = P.inductorDcr("buck", v);
    const load = c?.Io ?? pt.Io, I = load/N, D = c?.D ?? v.Vo/pt.Vg;
    const dI = c?.dIL ?? v.Vo*(1 - D)*v.Ts/v.L;
    const I2 = c?.ccm === false ? c.Ipk**2*(c.D+c.Ds)/3 : I*I + dI*dI/12;
    const drop = I*R, phase = I2*R, filterDrop = v.two ? load*v.RLf : 0, filter = load*filterDrop;
    return {R, I, D, dI, I2, drop, phase, filterDrop, filter, total: N*phase + filter};
  }
  /* Losses of one phase at an operating point {Vg, Io}, as [name, watts, how]. Estimates from the numbers of the data sheet. */
  function losses(v, pt) {
    let c;
    try { c = P.KIND.buck.make(v, pt); } catch { /* Keep the estimate available for incomplete designs. */ }
    const copper = inductorLosses(v, pt, c), {I, D, dI, I2} = copper;
    const { g, q } = chips(v), Rs = v.side === "winding" ? 0 : Rsen(v), lo = Math.abs(I - dI/2), hi = I + dI/2, f = v.Fs, V = v.Vdrg;
    const validGate = V > v.Vpl && V > q.vth;
    const Qsw = Math.max(q.Qgd + q.Qgs - q.Ciss*q.vth, q.Qgd), Ion = Math.min((V - v.Vpl)/(g.ugh + v.Rgu + q.rg), g.peak[0]*2), Ioff = Math.min(v.Vpl/(g.ugl + v.Rgd + q.rg), g.peak[1]), k = 1/(q.ron[0]*(V - q.vth)), rev = i => q.vsd + Math.sqrt(2*i/k);       // rev: drop of a transistor that conducts backwards with its gate off, by the square law through its data
    const cond = v.Rdh*I2, gate = 2*v.Qg*V*f, oss = pt.Vg*pt.Vg*q.Coss*f, edge = validGate ? 0.5*pt.Vg*(lo*Qsw/Ion + hi*Qsw/Ioff)*f : null, dead = validGate ? (rev(lo)*lo*v.tdug + rev(hi)*hi*v.tdlg)*f : null, shunts = Rs*I2;
    /* The driver: what it takes from the input, by equations (5) to (7) of its data sheet and its own charge, and the part of it that stays in its package: the resistors at the
       gates and in them take their share of the gate charge's energy. With the largest numbers of the data sheets as well. */
    const drive = (Qg, own, base, r1, r2, f) => { const Idd = base + g.vdt/v.Rdu + g.vdt/v.Rdl + (own + 2*Qg)*f + V/r1*D + V/r2*(1 - D), away = 0.5*Qg*V*f*[[g.ugh, v.Rgu], [g.ugl, v.Rgd], [g.lgh, v.Rgl], [g.lgl, v.Rgk]].reduce((a, [r, x]) => a + (x + q.rg)/(r + x + q.rg), 0); return [Idd, pt.Vg*Idd, pt.Vg*Idd - away]; };
    const [Idd, driver, pack] = drive(v.Qg, g.qsw[0], g.idd, g.rg1, g.rg2, f), [, driverMost, packMost] = drive(q.Qg[1], g.qsw[1], g.idd + 0.8e-3, g.rgs[0], g.rgs[1], f*jitter(v)[1]);
    if (!validGate) return { unavailable: "Gate voltage must exceed both the transistor threshold and the plateau voltage to estimate switching losses and junction temperatures.", list: [], total: null, copper, system: null, cond, gate, driver, pack, driverMost, packMost, upper: null, lower: null, shunts, shunt: v.N*shunts, fets: null };
    const list = [["Conduction of both transistors", cond, "with " + S(v.Rdh, O)], ["Dead time, current through the lower one backwards", dead, S(rev(hi), "V") + " for " + S(v.tdug + v.tdlg, "s")], ["Edges of the upper transistor", edge, S(Qsw/Ion, "s") + " and " + S(Qsw/Ioff, "s")], ["Output charge, every period", oss, S(q.Coss*pt.Vg, "C") + " at " + S(pt.Vg, "V")], ["Driver with the gate charge", driver, S(Idd, "A") + " from the input, typical"], ["Inductor copper" + (v.side === "winding" ? " · DCR sensing" : ""), copper.phase, S(copper.R, O) + " · " + S(copper.drop, "V") + " DC drop"]];
    if (v.side !== "winding") list.push(["Current shunt", shunts, S(Rs, O) + " · " + S(I*Rs, "V") + " DC drop"]);
    const on2 = v.Rdh*D*I2, upper = on2 + edge + 0.5*oss, lower = cond - on2 + dead + 0.5*oss;       // what each transistor takes; the energy in the capacitance of both goes about half and half
    const total = list.reduce((s, x) => s + x[1], 0);
    return { list, total, copper, system: v.N*total + copper.filter, cond, gate, driver, pack, driverMost, packMost, upper, lower, shunts, shunt: v.N*shunts, fets: cond + dead + edge + oss };
  }

  // ---------------------------------------------------------------- the list of parts
  const label = k => SYM[k][0].replace(/\\mathrm\{([^}]*)\}/, "$1").replace(/[{}]/g, "");
  // Use the actual circuit values so winding sensing and corner exports share the same DCR.
  function coilBom(v) {
    const rows = [];
    for (const slot of ["L", "Lf"]) {
      const key = "coil" + slot, main = slot === "L", id = v[key];
      if (!id || !/^AE[A-Z0-9]+$/.test(id) || (!main && !v.two)) continue;
      const n = main ? (v.doubler ? 2 : v.N || 1) : 1;
      const at = !main ? "C_o to the load" : v.doubler ? "current doubler" : n > 1 ? "each phase" : "power stage";
      const R = main ? P.inductorDcr(null, v) : v.RLf, basis = v[key + "Basis"] === "max" ? "max" : "typ";
      const why = "Coilcraft · " + S(v[slot], "H", 4) + " · DCR " + S(R, O, 5) + " (" + basis + " at 25 °C, winding " + v[key + "Temp"] + " °C)" + (main && v.side === "winding" ? " · also used for current sensing" : "");
      rows.push({ ref: main ? "L" : label("Lf"), value: id, unit: "", n, at, why });
    }
    return rows;
  }
  /* Every part around the chips: {ref, value, unit, n, at, why}. */
  function bom(v) {
    const fitted = coilBom(v);
    if (!v.ic) return fitted;  // Generic circuits list only their fitted inductors here.
    const { c, g, k } = chips(v), nc = v.Nc, two = v.N > c.pair, all = two ? "each controller, " : "controller, ", cap = P.capacitorOf(v), out = [], put = (ref, value, unit, n, at, why) => out.push({ ref, value, unit, n, at, why }), L = k => label(k);
    put("U1" + (two ? " to U" + nc : ""), v.ic, "", nc, two ? nc > 2 ? "leader and followers" : "leader and follower" : "controller", c.maker); put("U" + (nc + 1) + " to U" + (nc + v.N), v.ig, "", v.N, "one per phase", g.maker); if (k) put("U" + (nc + v.N + 1), v.ck, "", 1, "clocks for SYNC-I", k.maker); put("Q", v.iq, "", 2*v.N, "two per phase", chips(v).q.maker);
    put(L("Rosc"), v.Rosc, O, nc, all + "FS", v.ck === "own" ? "switching frequency" : "its own oscillator, " + P.fix(100*(1 - c.slow), 0) + " % or more below the clock at its slowest"); put(L("Rslp"), v.Rslp, O, nc, all + "SLOPE", "ramp");
    const wind = v.side === "winding", R1 = v.two ? { load: "the output at the load", first: "C_o, ahead of L_f", split: "the node of R_h and C_h" }[v.fb] : "the output at the load";
    if (!wind) put("R_SEN", v.Rsh, O, v.N, "each phase, from the inductor to C_o", "current sense, four terminals. Verify actual shunt limits"); put("R_FIL", v.Rfs, O, v.N, wind ? "switch node to ISEN+ of each phase" : "shunt to ISEN+ of each phase", "sense filter"); put("C_FIL", v.Cfs, "F", v.N, "ISEN+ to ISEN\u2212 of each phase" + (wind ? ", and that to the inductor's output end" : ""), "sense filter");
    put(L("Rcomp"), v.R2, O, 1, "leader, COMP", "compensator"); put(L("Ccomp"), v.C1, "F", 1, "leader, COMP", "compensator"); put(L("Cpole"), v.C2, "F", 1, "leader, COMP", "compensator");
    put(L("Rtop"), v.Rtop, O, 1, "leader, VFB+ to " + R1, "output voltage divider"); put(L("Rbot"), v.Rbot, O, 1, "leader, VFB+ to VFB\u2212", "output voltage divider"); if (v.two && v.fb === "split") { put(L("Rh"), v.Rh, O, 1, "the output at the load to R_TOP", "output voltage divider"); put(L("Ch"), v.Ch, "F", 1, "C_o, ahead of L_f, to R_TOP", "fast part of the feedback"); }
    put(L("Rdrp"), v.Rdrp, O, nc, "VREF to DROOP" + (two ? " at each controller" : ""), v.Rdrp > 0 ? "load line" : "no load line: a link"); if (v.Rdrp > 0) put(L("Cdrp"), v.Cdrp, "F", nc, "DROOP to VFB\u2212" + (two ? " at each controller" : ""), "load line");
    put(L("Css"), v.Css, "F", nc, "SS to VFB\u2212" + (two ? " at each controller" : ""), "soft start"); put(L("Ren1"), v.Ren1, O, 1, "EN to the input", "turn-on voltage"); put(L("Ren2"), v.Ren2, O, 1, "EN to ground", "turn-on voltage");
    for (const [ref, unit, x, at, why] of c.fixed) put(ref, x, unit, nc, at + (two ? " of each controller" : ""), why); for (const [ref, unit, x, at, why] of c.shared) put(ref, x, unit, 1, at, why);
    put(L("Rdu"), v.Rdu, O, v.N, "RDU of each driver", "dead time before the upper transistor"); put(L("Rdl"), v.Rdl, O, v.N, "RDL of each driver", "dead time before the lower transistor"); put(L("Rpf"), v.Rpf, O, v.N, "PVCC to FB of each driver", "gate voltage"); put(L("Rpg"), v.Rpg, O, v.N, "FB to ground of each driver", "gate voltage");
    put(L("Cbt"), v.Cbt, "F", v.N, "BOOT to PHS of each driver", "supply of the upper gate"); put(L("Cpv"), v.Cpv, "F", v.N, "PVCC of each driver", "supply of the gates"); for (const [ref, unit, x, at, why] of g.fixed) put(ref, x, unit, v.N, at + " of each driver", why);
    for (const k of ["Rgu", "Rgd", "Rgl", "Rgk"]) put(L(k), v[k], O, v.N, "each driver", v[k] > 0 ? "gate resistor" : "place for a gate resistor");
    if (k) { put(L("Rtn"), v.Rtn, O, 1, v.ck + ", OSCTUNE", "internal oscillator, " + S(tuned(k, v.Rtn), "Hz") + (v.fcx > 0 ? ", external CLKIN " + S(v.fcx, "Hz") : "")); for (const [ref, unit, x, at, why] of k.fixed) put(ref, x, unit, 1, v.ck + ", " + at, why); }
    put("L", v.L, "H", v.N, "each phase", "Inductor DCR " + S(P.inductorDcr("buck", v), O) + (wind ? " · also used for current sensing" : "")); const first = v.two ? "output, ahead of L_f" : "output"; if (cap) put("C_o", v.bank, "", v.nC, first, P.capacitorWords(cap) + " each"); else if (v.bank) put("C_o", v.Cone, "F", v.nC, first, "ESR " + S(v.Rone, O) + " or less, each"); else put("C_o", v.C, "F", 1, first + ", all together", "ESR " + S(v.Rc, O) + " or less");
    if (v.ncer > 0) put("C_cer", v.Ccer1, "F", v.ncer, first + ", close to the others", "ceramic: this capacitance at " + S(v.Vo, "V") + ", ESR " + S(v.Rcer1, O) + (v.Lcer1 > 0 ? ", " + S(v.Lcer1, "H") + " in series" : "") + ", each");
    if (v.two) { const [kC, kR] = P.dampOf(false); put(L("Lf"), v.Lf, "H", 1, "C_o to the load", "second filter stage, DCR " + S(v.RLf, O)); put(L("Cf"), v.Cf, "F", 1, "at the load, all together", "second filter stage, ESR " + S(v.Rcf, O)); put(L(kC), v[kC], "F", 1, "at the load, in series with " + L(kR), "damping"); put(L(kR), v[kR], O, 1, "at the load, in series with " + L(kC), "damping"); }
    return fitted.length ? out.map(row => fitted.find(p => p.ref === row.ref) || row) : out;
  }

  // ---------------------------------------------------------------- words about the chips
  /* What a chip fixes: [name, value, spread]. */
  function facts(v) {
    const { c, g, q, k } = chips(v), span = (a, u) => S(a[0], u) + " to " + S(a[2], u);
    return {
      k: k ? [["Oscillator", S(k.core, "Hz"), S(k.osc[0], "Hz") + " to " + S(k.osc[2], "Hz")], ["at 25 \u00b0C", S(k.osc25[1], "Hz"), span(k.osc25, "Hz")], ["Outputs", String(k.outputs), "each with its own frequency and phase"], ["Between two of its outputs at 1 MHz", "", "up to " + S(k.skew.rows[1][2], "s") + " in phase, " + S(k.skew.rows[2][2], "s") + " shifted, both with " + S(k.skew.at, "Hz") + " at CLKIN"], ["READY pin", "", "takes " + S(k.readyV[0], "V") + ", " + S(k.readyV[1], "V") + " at the very most"], ["From its supply to its first clock", S(k.ready[1], "s"), span(k.ready, "s")], ["Supply", "", S(k.vdd[0], "V") + " to " + S(k.vdd[1], "V")]] : [],
      c: [["Transconductance", S(c.gm[1], "S"), span(c.gm, "S")], ["Reference", S(c.Vref[1], "V"), span(c.Vref, "V")], ["Gain from the ISEN pins to the comparator", String(c.gain[1]), c.gain[0] + " to " + c.gain[2]], ["Its bandwidth", S(c.fa, "Hz"), ""], ["Current limit at the ISEN pins", S(c.vlim[1], "V"), span(c.vlim, "V")], ["The same, backwards", S(-c.vnoc[1], "V"), S(-c.vnoc[0], "V") + " to " + S(-c.vnoc[2], "V")], ["Blanking", S(c.tb[1], "s"), span(c.tb, "s")], ["Shortest pulse", S(c.ton[1], "s"), span(c.ton, "s")], ["Duty limit", S(v.Dmax, "", 2), "at " + S(v.Fs, "Hz")], ["Switching frequency", "\u00b1" + S(100*c.dFs, "", 2) + " %", S(c.fs[0], "Hz") + " to " + S(c.fs[1], "Hz")], ["Clock at SYNC-I", "", S(c.sync[0], "Hz") + " to " + S(c.sync[1], "Hz")], ["Supply", "", S(c.vdd[0], "V") + " to " + S(c.vdd[1], "V")]],
      g: [["Delay", S(g.tpd[1], "s"), "up to " + S(g.tpd[2], "s")], ["Outputs, upper gate", S(g.ugh, O) + ", " + S(g.ugl, O), "on, off"], ["Outputs, lower gate", S(g.lgh, O) + ", " + S(g.lgl, O), "on, off"], ["Gate voltage", "", S(g.vdr[0], "V") + " to " + S(g.vdr[1], "V")], ["Current of its regulator", S(g.imax, "A"), ""], ["Dead times", "", P.fix(100*(g.dts[0] - 1), 0).replace("-", "\u2212") + " % to +" + P.fix(100*(g.dts[2] - 1), 0) + " %"], ["Switch node at PHS", "", "up to " + S(g.phs[0], "V")], ["Supply", "", S(g.vdd[0], "V") + " to " + S(g.vdd[1], "V")]],
      q: [["Voltage", S(q.vds, "V"), ""], ["Current", S(q.id, "A"), S(q.idp, "A") + " for 300 \u00b5s"], ["Gate voltage", S(q.vdr, "V"), S(q.vgs[0], "V") + " to " + S(q.vgs[1], "V") + " at the very most"], ["On-resistance at 25 \u00b0C", S(q.ron[0], O), "up to " + S(q.ron[1], O)], ["Gate charge", S(q.Qg[0], "C"), "up to " + S(q.Qg[1], "C")], ["Input capacitance", S(q.Ciss, "F"), ""], ["Effective output capacitance", S(q.Coss, "F"), ""], ["Temperature", "", P.fix(q.temp[0], 0) + " \u00b0C to " + q.temp[1] + " \u00b0C"]]
    };
  }
  /* What the data sheets do not say, and what is assumed here in its place. */
  function open(v) {
    const { c, q, k } = chips(v), out = [];
    if (v.N > c.pair) out.push("**The follower.** The text of the data sheet says how SYNC, COMP, DROOP, VFB and FLT of a follower are wired. For SS, EN, PG and IMON it says nothing. Renesas's own four-phase board answers most of it: there every controller has a capacitor of its own at SS and a resistor of its own at IMON, and all FLT pins hang together, as here. At EN each of its controllers has a resistor of its own; here one divider serves all EN pins.");
    if (k) out.push("**The straps of the " + v.ck + ".** For the middle level a pin stays open. The data sheet does not say how little disturbs it there: keep these pins short and away from the switch nodes.", "**Its READY pin.** For a part that stands alone the data sheet does not say where it goes. It is an open drain that lets go when the clocks can run, so here it holds the EN pins of the controllers down until then.");
    if (P.capacitorOf(v)) out.push("**The ESR of the " + v.bank + ".** The loop uses the data sheet limit. The search assumes a new unit between half the limit and the limit. Enter any additional lifetime drift under Worst case.");
    if (c.lag) out.push("**The last degrees of phase.** On two boards that Renesas has measured, the loop loses more phase than the data sheets explain: as if " + to(c.lag[0], c.lag[2], "s") + " of delay were added, " + S(c.lag[1], "s") + " in the mean. A part of it may be an ESR below its limit. To design with it, put an extra delay in; the check on the crossover says what it would cost here.");
    out.push("**Light load.** Nothing is said about a mode for light load. The app reckons with a lower transistor that is on whenever the upper one is off, so the inductor current may run backwards.", "**The voltage at COMP.** An offset between COMP and the comparator is not given. There has to be one, because the pin does not go below " + S(c.comp[0], "V") + " and a light load asks for less. It does not touch the loop, but the pin stands higher than the control voltage in this app.", "**The delay of the controller.** It is taken as the shortest pulse less the blanking, " + S(v.tctl, "s") + ".", "**The transistor in reverse.** Its drop is given at 0.5 A only. For the current of a phase it is estimated. So is the on-resistance hot: 1.5 times the typical value.");
    if (q.doubt) out.push("**The " + v.iq + ".** " + q.doubt);
    return out;
  }
  /* The lines of the table from the values to the parts: {id, name, want: [symbol, text], parts: [[symbol, text]], gives: [symbol, text] or null, more}. */
  const NAMES = { clock: "Switching frequency", clkgen: "Clock from outside", cap: "Output capacitor", two: "Second filter stage", sense: "Current of a phase", filter: "Inductance of the shunt", ramp: "Ramp", comp: "Crossover", divider: "Output voltage", soft: "Soft start", enable: "Turn-on", droop: "Load line", dead: "Dead time", gate: "Gate voltage", boot: "Gate charge" };
  function lines(v) {
    const { c } = chips(v), two = v.N > c.pair, val = k => S(v[k], SYM[k][1], 3), L = k => [k, val(k)], wind = v.side === "winding", out = [], put = (id, want, parts, gives, more, name) => out.push({ id, name: name || (wind && id === "filter" ? "Inductor and winding" : NAMES[id]), want, parts, gives, more });
    const { k } = chips(v), [j1, j2] = jitter(v);
    if (v.ck === "own") put("clock", ["Fs0", val("Fs0")], [L("Rosc")], ["Fsg", val("Fsg")], "\u00b1" + S(100*c.dFs, "", 2) + " %");
    else {
      const each = Array.from({ length: v.Nc }, (_, i) => Math.round(i*v.phc) + "\u00b0");
      put(k ? "clkgen" : "clock", ["fck", val("fck")], k ? [["text", v.ck, "at " + each.join(" and ").replace(/ and (?=.* and )/g, ", ")]].concat(v.fcx > 0 ? [L("fcx")] : [L("Rtn")]) : [["text", "clock", "at " + each.join(" and ")]], ["Fsg", val("Fsg")], to(v.Fs*j1, v.Fs*j2, "Hz"), "Clock from outside");
      put("clock", ["Fin", S(c.slow*v.Fsl, "Hz")], [["Rosc", val("Rosc"), two ? "each" : undefined]], ["Fin", val("Fin")], "if the clock stops", "Own oscillator");
    }
    put("sense", wind ? ["Rig", val("Rig")] : ["Iph", val("Iph")], [wind ? L("Rwi") : L("Rsh")], ["Rig", val("Rig")], "limit " + S(v.Ilc, "A"));
    put("filter", ["taus", val("taus")], [L("Rfs"), L("Cfs")], ["tauf", val("tauf")]);
    put("ramp", ["Se0", v.Se0 > 0 ? val("Se0") : "none needed"], [["Rslp", val("Rslp"), two ? "each" : undefined]], ["Seg", val("Seg")], to(c.kS[0]*v.Rslp/v.Rosc, c.kS[2]*v.Rslp/v.Rosc, "V/s"));
    put("comp", ["fx", val("fx")], [["Rcomp", val("R2")], ["Ccomp", val("C1")], ["Cpole", val("C2")]], null);
    if (v.bank) put("cap", ["Cneed", val("Cneed")], [["text", v.nC + "\u2009\u00d7\u2009" + (P.capacitorOf(v) ? v.bank : S(v.Cone, "F")), P.capacitorOf(v) ? P.capacitorWords(P.capacitorOf(v)) : S(v.Rone, O)]], ["Cbk", val("Cbk")], S(v.Rc, O));
    if (v.two) { const [kC, kR] = P.dampOf(false); put("two", ["dR", val("dR")], [L("Lf").concat("with " + S(v.RLf, O)), L("Cf").concat("with " + S(v.Rcf, O)), L(kC), L(kR)], ["vo2", val("vo2")], "ripple at the load"); }
    put("divider", ["Vo0", S(v.Vo0, "V", 4)], (v.two && v.fb === "split" ? [L("Rh"), L("Ch")] : []).concat([L("Rtop"), L("Rbot")]), ["Vog", S(v.Vog, "V", 4)]);
    put("soft", ["tss", val("tss")], [L("Css")], ["tssg", val("tssg")]); put("enable", ["Von", val("Von")], [L("Ren1"), L("Ren2")], ["Vong", val("Vong")], "off at " + S(v.Voffg, "V"));
    put("droop", ["RLL", v.RLL > 0 ? val("RLL") : "none"], v.Rdrp > 0 ? [L("Rdrp"), L("Cdrp")] : [["Rdrp", "0 " + O]], v.Rdrp > 0 ? ["RLLg", val("RLLg")] : null);
    put("dead", ["tdu", val("tdu")], [L("Rdu")], ["tdug", val("tdug")], null, "Dead time, upper"); put("dead", ["tdl", val("tdl")], [L("Rdl")], ["tdlg", val("tdlg")], null, "Dead time, lower"); put("gate", ["Vdr", val("Vdr")], [L("Rpf"), L("Rpg")], ["Vdrg", val("Vdrg")]);
    put("boot", ["Qg", val("Qg")], [L("Cbt"), L("Cpv")], ["sagg", P.fix(100*v.sagg, 1) + " %"]);
    return out;
  }

  /* Tolerances of the data sheets for the search of the worst case: {value: [[at 25 degrees C], [over temperature]]}, as factors. at: "cold" or "hot" for one end of the
     temperatures, where the data sheet knows both; else each part at the end that is worse for it. The limits of the transconductance are those of the chip, whatever value the
     design reckons with. A range always holds the value of the design. */
  function spreadsOf(v, at) {
    const own = v.bank ? P.bankSpreads(v, at) : {}; if (!v.ic) return own; const { c, g } = chips(v), a = c.gm25, b = c.gmT[at] || c.gm, td = v.td, slack = Math.max(v.tpd - g.tpd[0], g.tpd[2] - v.tpd) + 5e-9;       // 5 ns more for the comparator and the gate
    const lo = Math.min(1, a[0]/v.gm), hi = Math.max(1, a[2]/v.gm), gm = c.gmT[at] ? [[Math.min(1, b[0]/v.gm), Math.max(1, b[2]/v.gm)], [1, 1]] : [[lo, hi], [Math.min(1, b[0]/v.gm/lo), Math.max(1, b[2]/v.gm/hi)]];
    return Object.assign(own, { gm, Se: [[c.kS[0]/c.kS[1], c.kS[2]/c.kS[1]], [1, 1]], Fs: [jitter(v), [1, 1]], Ri: [[c.gain[0]/c.gain[1], c.gain[2]/c.gain[1]], [1, 1]], td: [[1 - slack/td, 1 + slack/td], [1, 1]] }, v.tx > 0 ? { tx: [[c.lag[0]/c.lag[1], c.lag[2]/c.lag[1]], [1, 1]] } : {});
  }
  /* What the search of the worst case does not turn, with real parts: sentences. */
  const unsearched = v => (v && (v.Lesl > 0 || v.Lcer > 0) ? ["The inductances in series with the capacitors keep their values: " + [v.Lesl > 0 ? S(v.Lesl, "H") : null, v.Lcer > 0 ? S(v.Lcer, "H") + " at the ceramic ones" : null].filter(Boolean).join(", ") + "."] : []).concat(unsearched0(v));
  const unsearched0 = v => {
    if (!v || !v.ic) return []; const { c } = chips(v), Rs = Rsen(v);
    return ["It gives all phases the same parts. The two phases of a controller may be off by " + S(c.share, "V") + " at their pins, " + S(c.share/Rs, "A") + " with this " + (v.side === "winding" ? "winding" : "shunt") + ".", "The divider resistors set the voltage at each corner. The controller reference voltage stays nominal."].concat(v.RLLg > 0 ? ["Load-line gain follows the divider, droop resistor and sensing resistance. The internal DROOP coefficient and droop capacitor stay fixed."] : []);
  };

  /* The values that only a design with real parts has. */
  const CLOCKS = ["Rosc", "pre", "fop", "mst", "dck", "fcx", "Rtn", "chf1", "chp1", "chf2", "chp2", "chf3", "chp3"], OWN = CLOCKS.concat("Rslp", "Rbot", "Rtop", "tss", "Css", "Von", "Ren1", "Ren2", "RLL", "Rdrp", "Cdrp", "Vdr", "Rpf", "Rpg", "tdu", "tdl", "Rdu", "Rdl", "Rgu", "Rgd", "Rgl", "Rgk", "Cbt", "Cpv", "Rdh");
  /* Gives the design d the chips lib, or takes them away: the values that a chip decides are given up, all others stay. Where nothing changes but
     the clock, only its parts are given up. */
  function fitChips(d, lib) {
    const only = d.lib && lib && ["controller", "driver", "fet"].every(k => d.lib[k] === lib[k]); for (const k of only ? CLOCKS : OWN) delete d.own[k];
    if (!lib) { delete d.lib; return d; }
    const c = LIB.controller[lib.controller], first = !d.lib; d.lib = Object.assign({}, lib); if (first) for (const k of ["rect", "amp", "kd", "Vref", "gm", "Ri", "Vct", "tb", "td", "fa", "Dmax", "Rsh", "Rfs", "Cfs", "R1", "R2", "C1", "C2", "tf"]) delete d.own[k];
    if (has(d.own.side) && !c.sides.includes(d.own.side)) delete d.own.side; if (has(d.own.N) && !c.N.includes(d.own.N)) delete d.own.N; return d;
  }
  /* The controllers for a converter, and for the first of them the parts that go with it. */
  const forKind = kind => Object.keys(LIB.controller).filter(k => LIB.controller[k].kinds.includes(kind)), withParts = id => ({ controller: id, driver: LIB.controller[id].drivers[0], fet: Object.keys(LIB.fet)[0] });
  Object.assign(P, { realOf, chipsOf, chips, fits, losses, inductorLosses, bom, coilBom, facts, openPoints: open, partLines: lines, leftOut, notInScript, unsearched, pwm, bootWorst, gateRange: gates, spreadsOf, limitsOf, clockGroups: groups, clockLost: without, clockSpread: jitter, outside, MADE, Rsen, withinRange: within, fitChips, forKind, withParts, PARTKEYS: OWN, clocksOf, clockIn, clockFit, clockFrom, clockTuned: tuned, clockTuner: tuner, clockOutputs: outputs, clockStraps: straps, jitter });
});

