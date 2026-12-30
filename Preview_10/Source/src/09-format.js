
/* format.js - numbers as an engineer writes them, the symbols of the book with their units, standard values of parts, and
   formulas that can be shown with symbols or with numbers put in. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";

  // ---------------------------------------------------------------- numbers
  const PREFIX = { "-15": "f", "-12": "p", "-9": "n", "-6": "\u00b5", "-3": "m", 0: "", 3: "k", 6: "M", 9: "G" };
  const SCALED = new Set(["V", "A", "H", "F", "\u03a9", "Hz", "s", "W", "S", "V/s", "V/A", "A/s", "J", "C", "Wb"]);
  const digits = (x, n) => { if (x === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(x)) + 1e-12), p = Math.max(0, Math.min(12, n - 1 - e)); return x.toFixed(p); };
  /* x with its unit and a prefix: ["37.5", "µH"]. n: significant digits. */
  function eng(x, unit, n) {
    n = n || 3;
    if (x === null || x === undefined || Number.isNaN(x)) return ["\u2013", ""];
    if (!isFinite(x)) return [x > 0 ? "\u221e" : "\u2212\u221e", unit === "\u00b0" || !unit ? "" : unit];
    if (unit === "\u00b0\u00b0") return [fix(x, Math.abs(x - Math.round(x)) < 1e-6 ? 0 : 1), "\u00b0"];          // an angle that is mostly a whole number
    if (unit === "\u00b0" || unit === "dB" || unit === "%") return [fix(unit === "%" ? 100*x : x, 1), unit];
    if (!unit || !SCALED.has(unit)) return [plain(x, n), unit || ""];
    if (x === 0) return ["0", unit];
    let v = Number(Math.abs(x).toPrecision(n)), e = Math.max(-15, Math.min(9, 3*Math.floor(Math.log10(v)/3 + 1e-9)));
    if (unit === "V/A" && e < 0 && v >= 0.01) e = 0;
    if (unit === "V" && e < 0 && v >= 0.1) e = 0;
    let s = digits(v/Math.pow(10, e), n);
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return [(x < 0 ? "\u2212" : "") + s, PREFIX[e] + unit];
  }
  const minus = s => s.replace("-", "\u2212");
  const fix = (x, d) => minus(Math.abs(x) < 0.5*Math.pow(10, -d) ? (0).toFixed(d) : x.toFixed(d));
  function plain(x, n) {                           // a number without a unit
    if (x === 0) return "0";
    const a = Math.abs(x); let s = a >= 1e5 || a < 1e-3 ? x.toExponential(n - 1) : digits(x, n);
    if (s.includes(".") && !s.includes("e")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return minus(s);
  }
  const show = (x, unit, n) => { const [a, b] = eng(x, unit, n); return b ? a + (b === "\u00b0" ? "" : "\u202f") + b : a; };
  /* A number as an engineer types it, with or without a prefix and the unit: 37.5u, 1e-3, 2k2, 4.7 \u00b5H, 26 mV/\u00b5s. unit: what
     it has to be; without it any unit is taken. Returns {x, bare} (bare: neither prefix nor unit was given) or {why}, what is
     wrong. Nothing is skipped or guessed: a text that cannot be read from its first to its last sign is refused. */
  const O1 = "\u03a9", TEN = { "": 1, f: 1e-15, p: 1e-12, n: 1e-9, u: 1e-6, "\u00b5": 1e-6, "\u03bc": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }, OHM = [O1, "\u2126", "ohms", "Ohms", "ohm", "Ohm", "R"].map(q => [q, 1]);
  const perTime = q => [[q + "/s", 1], [q + "/ms", 1e3], [q + "/us", 1e6], [q + "/\u00b5s", 1e6], [q + "/\u03bcs", 1e6], [q + "/ns", 1e9]];
  const UNITS = { V: [["V", 1]], A: [["A", 1]], H: [["H", 1]], F: [["F", 1]], [O1]: OHM, Hz: [["Hz", 1], ["hz", 1]], s: [["s", 1]], W: [["W", 1]], S: [["S", 1], ["A/V", 1]], "V/A": [["V/A", 1]].concat(OHM), "V/s": perTime("V"), "A/s": perTime("A"), "\u00b0": [["\u00b0", 1]], dB: [["dB", 1]], "": [["%", 0.01]] };
  const NONE = "Not a number. Write it like 4.7, 4.7u or 4k7.";
  function read(text, unit) {
    const t = String(text).trim().replace(/[\u2212\u2013]/g, "-").replace(/[\u00a0\u2009\u202f]/g, " "), m = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?/.exec(t); if (!m) return { why: NONE };
    let q = m[0]; const rest = t.slice(q.length);
    if (/^[\s.,'\u2019_]+\d/.test(rest)) return { why: "Write the number in one piece, like 50000 or 50k." };
    if (/^[+-]?[1-9]\d{0,2},\d{3}$/.test(q)) return { why: "\u201c" + q + "\u201d can be read in two ways. Write " + q.replace(",", "") + " or " + q.replace(",", ".") + "." };
    q = q.replace(",", "."); const u = rest.trim(); if (!u) return { x: Number(q), bare: true };
    const name = unit === undefined ? Object.values(UNITS).flat() : UNITS[unit] || [], pre = (a, f) => {        // a: what stands before the unit: nothing, a prefix, or a prefix in the place of the decimal point
      const z = /^([fpnu\u00b5\u03bcmkKMG]?)(\d*)$/.exec(a.trim()); if (!z || z[2] && (!z[1] || !/^[+-]?\d+$/.test(q) || /^\s/.test(rest))) return null; return { x: Number((Number(z[2] ? q + "." + z[2] : q)*TEN[z[1]]*f).toPrecision(14)), bare: false };
    };
    for (const [n, f] of name.slice().sort((a, b) => b[0].length - a[0].length)) if (u.endsWith(n)) { const r = pre(u.slice(0, u.length - n.length), f); if (r) return r; }
    const r = pre(u, 1); if (r) return r;
    const other = Object.values(UNITS).flat().filter(([n]) => u.endsWith(n) && pre(u.slice(0, u.length - n.length), 1));
    return { why: other.length ? unit ? "This is a value in " + unit + ", and \u201c" + t + "\u201d is none." : "This quantity has no unit." : NONE };
  }
  /* The same as a plain number, NaN if it is none. */
  const parse = (text, unit) => { const r = read(text, unit); return r.why ? NaN : r.x; };

  // ---------------------------------------------------------------- standard values
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2], E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];
  const E96 = Array.from({ length: 96 }, (_, i) => Number(Math.pow(10, i/96).toPrecision(3)));
  const E192 = Array.from({ length: 192 }, (_, i) => i === 185 ? 9.2 : Number(Math.pow(10, i/192).toPrecision(3)));       // the standard has 9.20 where the formula gives 9.19
  const near = (list, x, up) => {                  // the nearest value of a series, or the next one up
    if (!(x > 0) || !isFinite(x)) return x;
    const e = Math.floor(Math.log10(x)), all = [e - 1, e, e + 1].flatMap(k => list.map(v => v*Math.pow(10, k)));
    return Number((up ? all.find(v => v >= x*(1 - 1e-9)) : all.reduce((a, b) => Math.abs(Math.log(b/x)) < Math.abs(Math.log(a/x)) ? b : a)).toPrecision(3));
  };
  const e12 = x => near(E12, x), e6up = x => near(E6, x, true), e12up = x => near(E12, x, true), e96 = x => near(E96, x), e192 = x => near(E192, x), sig = (x, n) => isFinite(x) ? Number(x.toPrecision(n || 2)) : x;
  const sigDown = (x, n) => { let y = sig(x, n); if (y > x*(1 + 1e-9)) y = sig(y - Math.pow(10, Math.floor(Math.log10(x)) - (n || 2) + 1), n); return y; };       // with n digits, and never more than x

  // ---------------------------------------------------------------- the symbols: [TeX, unit, name]
  const O = "\u03a9", SYM = {
    Vg1: ["V_{g,min}", "V", "Lowest input voltage"], Vg2: ["V_{g,max}", "V", "Highest input voltage"], Vg: ["V_g", "V", "Input voltage"], Vo: ["V_o", "V", "Output voltage"],
    Io: ["I_o", "A", "Largest load current"], Iom: ["I_{o,min}", "A", "Smallest load current"], Fs: ["F_s", "Hz", "Switching frequency"], cpl: ["p_c", "", "Part of the load that takes constant power, from 0 to 1"], Ts: ["T_s", "s", "Switching period"],
    dI: ["\\Delta I", "A", "Largest load step"], dV: ["\\Delta V_{dip}", "V", "Dip allowed for it"], dR: ["\\Delta V_o", "V", "Output ripple allowed"], R: ["R", O, "Load resistance"],
    D1: ["D", "", "Duty cycle"], D2: ["D", "", "Duty cycle"], Dp1: ["D'", "", "1 \u2212 D"], Dp2: ["D'", "", "1 \u2212 D"], Dmax: ["D_{max}", "", "Duty limit of the controller"], De: ["D_e", "", "Part of the period in which the inductor current rises"],
    N: ["N", "", "Interleaved phases"], rip: ["\\Delta I_L/I_L", "", "Ripple of the inductor current, as a part of its mean"], dIL: ["\\Delta I_L", "A", "Ripple of the inductor current"], dIL1: ["\\Delta I_L", "A", "Ripple at the lowest input voltage"], IL: ["I_L", "A", "Mean inductor current"], Ipk: ["I_{pk}", "A", "Peak inductor current"], Ip: ["I_{p,pk}", "A", "Peak primary current"],
    L: ["L", "H", "Output inductor"], C: ["C", "F", "Output capacitor"], Rc: ["R_c", O, "ESR of the output capacitor"], tc: ["R_cC", "s", "ESR times capacitance of the capacitor type"], RL: ["R_L", O, "Inductor DCR per winding"],
    Ri: ["R_i", "V/A", "Current-sense gain"], Vct: ["V_c", "V", "Control voltage wanted at full load"], Vc: ["V_c", "V", "Control voltage"], Se: ["S_e", "V/s", "External ramp"], Sn: ["S_n", "V/s", "On-time slope of the sensed current"], Sf: ["S_f", "V/s", "Off-time slope of the sensed current"], Sm: ["S_m", "V/s", "Slope of the magnetizing current"], Sr: ["S_r", "V/s", "Fall of the magnetizing current"],
    Qpt: ["Q_p", "", "Q wanted for the current loop"], Qp: ["Q_p", "", "Q of the double pole at half the switching frequency"], mc: ["m_c", "", "Ramp factor"], mcDp: ["m_cD'", "", "The key number of the ramp"], al: ["\\alpha", "", "What is left of a disturbance after one cycle"], kap: ["\\kappa", "", "Sampling factor of the gain at half the switching frequency"],
    td: ["t_d", "s", "Delay from the comparator to the switch"], tb: ["t_b", "s", "Leading-edge blanking time"], tf: ["t_f", "s", "Time constant of the current-sense filter"], tdz: ["t_{dz}", "s", "Dead time of the primary side"], tsr: ["t_{sr}", "s", "Dead time of the synchronous rectifiers"],
    Np: ["N_p", "", "Primary turns"], Ns: ["N_s", "", "Secondary turns"], n: ["n", "", "Turns ratio, secondary to primary"], nt: ["n", "", "Turns ratio wanted"], nr: ["N_r/N_p", "", "Turns of the reset winding per primary turn"], Lm: ["L_m", "H", "Magnetizing inductance, seen from the primary"], Llk: ["L_{lk}", "H", "Leakage inductance"], Lr: ["L_r", "H", "Inductor in series with the primary"],
    Rpri: ["R_{pri}", O, "Resistance of the primary side: switches, winding, sense resistor"], Rsec: ["R_{sec}", O, "Resistance of the secondary winding"], Rw: ["R_w", O, "The winding's part of the primary resistance"], Ron: ["R_{on}", O, "Resistance of the switch with its sense resistor"], VF: ["V_F", "V", "Forward drop of the rectifier diode"], rF: ["r_F", O, "Resistance of the rectifier"], Vsd: ["V_{sd}", "V", "Reverse drop of a GaN transistor with its gate off"], rsd: ["r_{sd}", O, "Its resistance in reverse"],
    Vsw: ["V_{sw}", "V", "Voltage that the main transistor may see"], Ccl: ["C_{cl}", "F", "Clamp capacitor"], Cd: ["C_d", "F", "Capacitor of the damping branch"], Rd: ["R_d", O, "Resistor of the damping branch"], Rcl: ["R_{cl}", O, "Clamp resistance"], Vcl: ["V_{cl}", "V", "Clamp voltage"], Vor: ["V_{or}", "V", "Output voltage seen from the primary"], Pcl: ["P_{cl}", "W", "Loss in the clamp"], dIm: ["\\Delta I_m", "A", "Swing of the magnetizing current"], Impk: ["I_{m,pk}", "A", "Peak of the magnetizing current"], tcom: ["t_c", "s", "Commutation time"],
    fx: ["f_x", "Hz", "Crossover frequency wanted"], fxE: ["f_{x,2}", "Hz", "Crossover to expect with the second stage"], flim: ["f_{lim}", "Hz", "Limit of the crossover"], frzx: ["f_{rz}", "Hz", "Right-half-plane zero, with the losses"], kapR: ["\\kappa", "", "Sampling factor of the gain at half the switching frequency"], QpR: ["Q_p", "", "Q of the double pole at half the switching frequency"], frz: ["f_{rz}", "Hz", "Right-half-plane zero"], fp: ["f_p", "Hz", "Pole of the plant"], fz: ["f_z", "Hz", "ESR zero"], Kdc: ["K_{dc}", "", "Dc gain of the plant"], Rx: ["R_x", O, "Output resistance of the current source"], Roff: ["R_{off}", O, "Resistance that the off-time puts across the output"], Gp: ["G_p", "S", "The stage as a load on its own output"],
    wzc: ["\\omega_{zc}", "rad/s", "Zero of the compensator"], wpc: ["\\omega_{pc}", "rad/s", "Pole of the compensator"], wI: ["\\omega_I", "rad/s", "Integrator gain of the compensator"], kz: ["\\omega_{zc}/\\omega_p", "", "Zero of the compensator against the pole of the plant"],
    R1: ["R_1", O, "Input resistor"], R2: ["R_2", O, "Resistor that sets the gain"], C1: ["C_1", "F", "Capacitor that sets the zero"], C2: ["C_2", "F", "Capacitor that sets the pole"], gm: ["g_m", "S", "Transconductance of the amplifier"], Vref: ["V_{ref}", "V", "Reference voltage"], Rg: ["\\frac{1}{\\beta g_m}", O, "Input resistance that the amplifier brings along"],
    Lf: ["L_f", "H", "Second inductor"], RLf: ["R_{Lf}", O, "Second-stage DCR"], Cf: ["C_f", "F", "Second capacitor"], Rcf: ["R_{cf}", O, "Its ESR"], att: ["a", "", "Attenuation"], ff: ["f_f", "Hz", "Corner of the second stage"], fr: ["f_r", "Hz", "Resonance"], Zr: ["Z_r", O, "Impedance of the resonance"], Qr: ["Q_r", "", "Height of the resonance"], Cdf: ["C_{df}", "F", "Capacitor of the second stage's damping branch"], Rdf: ["R_{df}", O, "Resistor of the second stage's damping branch"], I1f: ["I_1", "A", "Fundamental of the current into the first capacitor, its peak"], Z21: ["|Z_{21}|", O, "What the filter makes of an ampere of it at the load"], vo2: ["\\Delta V_o", "V", "Ripple at the load"], yrz: ["f_r/f_{rz}", "", "The resonance against the right-half-plane zero"], CtC: ["C_{tot}/C", "", "All capacitors together against the first one"], Rh: ["R_h", O, "Resistor of the split feedback"], Ch: ["C_h", "F", "Capacitor of the split feedback"],
    Lg: ["L_g", "H", "Filter inductor"], Cg: ["C_g", "F", "Input capacitor"], RLg: ["R_{Lg}", O, "Resistance of the filter inductor"], Rcg: ["R_{cg}", O, "ESR of the input capacitor"], Lbus: ["L_{bus}", "H", "Inductance ahead of the filter"], dVg: ["\\Delta V_g", "V", "Ripple allowed at the input"], Ibus: ["I_{bus}", "A", "Switching-frequency current allowed on the bus"], fg: ["f_g", "Hz", "Corner of the input filter"], Zg: ["Z_g", O, "Its characteristic impedance"], Zpk: ["Z_{pk}", O, "Peak output impedance of the filter"], Rin: ["R_{in}", O, "Negative input resistance"], Pmax: ["P_{max}", "W", "Largest input power"], Ilim: ["I_{lim}", "A", "Load current at the current limit"], Rdg: ["R_d", O, "Resistor of the damping branch"], Cdg: ["C_d", "F", "Capacitor of the damping branch"],
    CTR: ["CTR", "", "Current transfer ratio"], RLED: ["R_{LED}", O, "Resistor in series with the LED"], Ru: ["R_u", O, "Upper resistor of the divider"], Rpu: ["R_{pu}", O, "Pull-up resistor of the control pin"], Coc: ["C_o", "F", "Capacitance of the phototransistor, times its gain"], tau0: ["\\tau_0", "s", "Time constant of its base"], Vdd: ["V_{dd}", "V", "Supply of the pull-up resistor"], Voff: ["V_{off}", "V", "Offset of the control pin"], kd: ["k_d", "", "Divider of the control pin"],
    Rsh: ["R_s", O, "Shunt"], Lsh: ["L_s", "H", "Inductance of the shunt"], Rwi: ["R_w", O, "Inductor DCR for sensing"], Rfs: ["R_f", O, "Resistor of the sense filter, both leads together"], Cfs: ["C_f", "F", "Capacitor of the sense filter"], fa: ["f_a", "Hz", "Bandwidth of the sense amplifier at its gain; 0 for one without a limit"], ke: ["k_e", "", "Built ramp against the true slope"], kem: ["k_{e,min}", "", "The least it may come to: inductor under load, tolerance of the ramp"],
    taus: ["\\tau_s", "s", "Time constant of the shunt"], tauf: ["\\tau_f", "s", "Time constant of the filter"], tset: ["t_1", "s", "Time that the signal has to settle"], famin: ["f_a", "Hz", "Bandwidth that this takes"], Gsa: ["G", "", "Gain of the sense amplifier"], Isp: ["I_{pk}", "A", "Largest peak of the sensed current at full load"], Vsp: ["v_s", "V", "Signal at that peak"], Psh: ["P_s", "W", "Loss in the shunt"], Pfs: ["P_f", "W", "Loss in the filter resistor"], tfn: ["t_f", "s", "What the comparator reads late by"], dIt: ["\\Delta I_{pk}", "A", "What the peak of the current runs on by"], slew: ["SR", "V/s", "Slew rate that the amplifier needs"], tspk: ["t_{b,min}", "s", "Blanking time that the spike asks for"], ton2: ["t_{on}", "s", "Shortest on-time at full load"], SnH: ["S_n", "V/s", "On-time slope at the highest input voltage"],
    chi: ["\\chi", "", "Part of the ripple that the comparator is shown"], Sx: ["S_x", "V/s", "What the network adds to the ramp"], SnR: ["S_n", "V/s", "On-time slope at the input voltage that asks for more ramp"], SfR: ["S_f", "V/s", "Off-time slope there"], Rhot: ["R_w", O, "The same at 100 \u00b0C"],
    Vzt: ["V_z", "V", "Clamp voltage"], Rrt: ["R_r", O, "Resistor across the winding"], Vrt: ["V_r", "V", "Reset supply"], Cwt: ["C_w", "F", "Capacitance of winding, diode and traces"], Vbu: ["V_b", "V", "Voltage of the burden at the peak"], Vzm: ["V_z", "V", "Clamp voltage that empties the core in time"], Rrm: ["R_r", O, "Least resistance that empties it in time"], Rrx: ["R_r", O, "Largest one that keeps the winding from swinging"], Cwr: ["C_w", "F", "Capacitance of the winding"], toffm: ["t_{\\mathit{off}}", "s", "Shortest off-time at full load"], tbk: ["t_{rest}", "s", "Time until the core is at rest"], Vwd: ["V_{ct}", "V", "Largest voltage across the winding"],
    Nct: ["N_{ct}", "", "Turns of the current transformer"], Lct: ["L_{ct}", "H", "Its inductance"], VFs: ["V_{F,ct}", "V", "Drop of its diode, or of a transistor in the diode's place while that is off"], rFs: ["r_{F,ct}", O, "Resistance in series with the burden: its winding, and a transistor in the diode's place"], Rbu: ["R_b", O, "Burden resistor of the current transformer"], dt: ["\\delta", "s", "Difference of the two turn-off delays"],
    V1: ["V_1", "V", "Regulated output on the primary side"], I1: ["I_1", "A", "Its load"], V2: ["V_2", "V", "Isolated output"], V2t: ["V_2", "V", "Isolated output wanted"], kcl: ["V_{cl}/V_{or}", "", "Clamp voltage against the reflected output voltage"], wpr: ["\\omega_p", "rad/s", "Pole of the plant"], Kr: ["K_{dc}", "", "Dc gain of the plant"], I2: ["I_2", "A", "Load of the isolated output"], C21: ["C_2", "F", "Capacitor of the isolated output"], Rc2: ["R_{c2}", O, "Its ESR"], Rlo: ["R_{lo}", O, "Resistance of the lower switch"],
    dIw: ["\\Delta I_L", "A", "Ripple current wanted"], Vn: ["V_{on}", "V", "Voltage on the inductor during the on-time"], Vf: ["V_{off}", "V", "Voltage on the inductor during the off-time"], wp: ["\\omega_p", "rad/s", "Pole of the plant"], wz: ["\\omega_z", "rad/s", "ESR zero of the plant"], wrz: ["\\omega_{rz}", "rad/s", "Right-half-plane zero"], wn: ["\\omega_n", "rad/s", "Half the switching frequency"], Zdip: ["Z_{dip}", O, "Impedance that the load step may see"], Cstep: ["C", "F", "Capacitance for the load step"], Cripple: ["C", "F", "Capacitance for the ripple"], Cslew: ["C", "F", "Capacitance for the slow inductor"], vrip: ["\\Delta V_o", "V", "Output ripple"], Vap: ["V_{ap}", "V", "Sum of both inductor voltages"], Do: ["D_o", "", "Part of the inductor current that reaches the output, after a change of it"], Rs: ["R_s", "V/A", "Sense gain seen from the output inductor"], Kinf: ["K_\\infty", "", "Gain that the clamp leaves above its resonance"], Cs: ["C_s", "F", "Both capacitors in series"], Qf: ["Q_f", "", "Peak of the second stage's gain"], fpk: ["f_f", "Hz", "Frequency of this peak"], Voff0: ["V_{off}", "V", "Voltage on the inductor during the off-time"], tmin: ["t_m", "s", "Shortest on-time that the controller can make"], Pp: ["P", "W", "Power that the primary stores and gives"], Vpar: ["V_\\parallel", "V", "Input and reflected output voltage in parallel"], Wlk: ["P_{lk}", "W", "Power that the leakage inductance hands over"], Qlk: ["Q_{lk}", "C", "Charge that the leakage inductance gives the clamp"], dvcl: ["\\Delta v_{cl}", "V", "Ripple of the clamp wanted"], fcr: ["f_{cr}", "Hz", "Clamp resonance with its damping branch"], k2: ["k_2", "", "Gain at half the switching frequency, against a buck converter"], Im: ["I_m", "A", "Mean magnetizing current"], Vcl1: ["V_{cl}", "V", "Clamp voltage at the lowest input"], Vcl2: ["V_{cl}", "V", "Clamp voltage at the highest input"], Iocrit: ["I_{o,crit}", "A", "Load at the boundary to discontinuous conduction"], geq: ["g_{eq}", "S", "Input voltage to output current"], ton1: ["t_{on}", "s", "On-time"], ts1: ["t_s", "s", "Time in which the secondary conducts"],
    sup: ["s_{up}", "A/s", "Fastest rise of the inductor current"], need: ["2\\pi f_x\\Delta I", "A/s", "Rise that the loop asks for"], dip: ["\\Delta V_{dip}", "V", "Dip of the output"], Vsf: ["V_{sw}", "V", "Voltage of a switch that is off"]
  };

  // ---------------------------------------------------------------- formulas
  const texUnit = u => u.replace("\u00b5", "\\mu ").replace(O, "\\Omega").replace("\u00b0", "^\\circ").replace("%", "\\%");
  const texNum = s => s.replace("\u2212", "-").replace("\u221e", "\\infty").replace("\u2013", "\\text{\u2013}").replace(/e([+-]?)(\d+)/, (_, a, b) => "\\times10^{" + (a === "-" ? "-" : "") + b + "}");
  const texVal = (x, unit, n) => { const [a, b] = eng(x, unit, n); return texNum(a) + (b ? (b === "\u00b0" ? "" : "\\,") + "\\mathrm{" + texUnit(b) + "}" : ""); };
  /* A formula in which every {key} stands for a symbol and * for a product. tex(t) puts the symbols in, tex(t, values) the
     numbers. A key that begins with = stands for its symbol in both, one that begins with # for its number (nums, if v is left
     out). */
  function tex(t, v, nums) {
    return t.replace(/\*/g, v ? "\\cdot " : "\\,").replace(/(\\[a-zA-Z]+)(?=\{[=#]?[A-Za-z][A-Za-z0-9]*\})/g, "$1 ").replace(/\{([=#]?)([A-Za-z][A-Za-z0-9]*)\}(\^?)/g, (m, eq, k, pow) => {
      const s = SYM[k]; if (!s) return m; if (s[3]) return s[3] + pow;                 // a constant of a data sheet, printed as it stands there
      if (eq === "#") return (v || nums)[k] === undefined ? m : texVal((v || nums)[k], s[1], 3) + pow;
      if (!v || eq) return s[0] + pow;
      const n = texVal(v[k], s[1], 3); return pow && (s[1] || n.includes("times")) || n[0] === "-" ? "(" + n + ")" + pow : n + pow;
    });
  }
  /* The value of such a formula: the formula that is shown is the one that is computed. Knows fractions, roots, powers,
     brackets, pi, arctan and the parallel sign; factors may stand side by side. */
  function evaluate(t, v) {
    const s = t.replace(/\\(left|right|Big|big|Bigl|Bigr|bigl|bigr|,|;|!|quad)(?![a-zA-Z])/g, " ").replace(/\\[dt]frac/g, "\\frac"); let i = 0;
    const blank = () => { while (s[i] === " " || s[i] === "~") i++; }, fail = () => { throw new Error("cannot read " + s.slice(i, i + 12) + " in " + t); };
    const group = () => { blank(); if (s[i] === "{") { const m = /^\{([=#]?)([A-Za-z][A-Za-z0-9]*)\}/.exec(s.slice(i)); if (m && SYM[m[2]]) { i += m[0].length; return v[m[2]]; } i++; const x = sum(); blank(); if (s[i] !== "}") fail(); i++; return x; } const c = s[i++]; if (/\d/.test(c)) return Number(c); i--; return fail(); };
    const atom = () => {
      blank(); const r = s.slice(i); let m;
      if ((m = /^\d+(\.\d+)?/.exec(r))) { i += m[0].length; return Number(m[0]); }
      if (r.startsWith("\\frac")) { i += 5; const a = group(); return a/group(); }
      if (r.startsWith("\\sqrt")) { i += 5; return Math.sqrt(group()); }
      if (r.startsWith("\\arctan")) { i += 7; return Math.atan(power()); }
      if (r.startsWith("\\ln")) { i += 3; return Math.log(power()); }
      if (r.startsWith("\\sin")) { i += 4; return Math.sin(power()); }
      if (r.startsWith("\\pi")) { i += 3; return PI; }
      if (r[0] === "(" || r[0] === "[") { i++; const x = sum(); blank(); if (s[i] !== ")" && s[i] !== "]") fail(); i++; return x; }
      if (r[0] === "{") return group();
      return fail();
    };
    const power = () => { let x = atom(); blank(); if (s[i] === "^") { i++; x = Math.pow(x, group()); } return x; };
    const product = () => { let x = power(); for (;;) { blank(); const c = s[i]; if (c === "*") { i++; x *= power(); } else if (c === "/") { i++; x /= power(); } else if (s.startsWith("\\parallel", i)) { i += 9; const y = power(); x = x*y/(x + y); } else if (c && (/[\d({[]/.test(c) || /^\\(frac|sqrt|pi|arctan|sin|ln)/.test(s.slice(i)))) x *= power(); else return x; } };
    const sum = () => { blank(); let x; if (s[i] === "-") { i++; x = -product(); } else x = product(); for (;;) { blank(); if (s[i] === "+") { i++; x += product(); } else if (s[i] === "-") { i++; x -= product(); } else return x; } };
    const x = sum(); blank(); if (i < s.length) fail(); return x;
  }
  const PI = Math.PI;
  // ---------------------------------------------------------------- what a value may be
  const WHOLE = new Set(["Np", "Ns", "N", "Nct"]), MAYZERO = new Set(["Iom", "cpl", "Se", "td", "tb", "tf", "tsr", "dt", "Rc", "C2", "VF", "RL", "rF", "Rpri", "Rsec", "Ron", "Rlo", "Llk", "Lr", "Rcl", "RLf", "Rcf", "Rc2", "Vsd", "rsd", "tau0", "Voff", "tdz", "Coc", "VFs", "rFs", "Lsh", "Rfs", "Cfs", "fa", "Cwt", "Lbus", "RLg", "Rcg"]), TOP = { Dmax: 1, cpl: 1, N: 12, nr: 10, ncer: 400 };
  /* What is wrong with the value x of a quantity, as a sentence, or null. The fields and the files of designs are held to the same
     rules. */
  function refuse(key, x) {
    if (typeof x !== "number" || !Number.isFinite(x)) return "Not a number.";
    if (WHOLE.has(key) && !Number.isInteger(x)) return "Has to be a whole number."; if (WHOLE.has(key) && x < 1 && !(x === 0 && MAYZERO.has(key))) return MAYZERO.has(key) ? "Has to be zero or more." : "Has to be 1 or more.";
    if (x < 0) return MAYZERO.has(key) ? "Has to be zero or more." : "Has to be above zero."; if (x === 0 && !MAYZERO.has(key)) return "Has to be above zero.";
    return x > TOP[key] ? "Has to be " + show(TOP[key], (SYM[key] || ["", ""])[1]) + " or less." : null;
  }
  /* The name of a value inside a sentence: "output capacitor", but "ESR of the output capacitor". */
  const inText = key => { const t = Object.prototype.hasOwnProperty.call(SYM, key) ? SYM[key][2] : key; return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; };
  Object.assign(P, { inText, evaluate, eng, show, read, parse, refuse, WHOLE, MAYZERO, fix, plain, e12, e6up, e12up, e96, e192, sig, sigDown, SYM, tex, texVal, digitsOf: digits });
});

