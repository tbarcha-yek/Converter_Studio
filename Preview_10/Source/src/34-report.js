
/* report.js - the design on paper: requirements, parts, what real parts have to stand, results at the corners, the formula
   sheet with its numbers; and its ways out: a file, a table, a session for Python and for MATLAB. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P, S = P.show, head = UI.head;

  // ---------------------------------------------------------------- sessions
  const num = x => { if (x === null || x === undefined) return null; if (typeof x === "boolean") return x; if (x === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(x)) + 1e-12); if (e >= -3 && e < 4) return String(Number(x.toPrecision(9))); const p = 3*Math.floor(e/3); return String(Number((x/Math.pow(10, p)).toPrecision(9))) + "e" + p; };
  const NAME = c => c.constructor.name === "Buck" ? "Buck" : c.constructor.name;
  /* The arguments of a converter that differ from the defaults: [[name, value], ...]; Vg and R are left out. */
  function given(c) {
    const { names, rest, p } = c.given, out = [], skip = new Set(["Vg", "R", "kind", "ct", "shunt"]);
    for (const k of [...names, ...Object.keys(rest)]) { const x = p[k]; if (skip.has(k) || x === undefined || x === null || (k in rest && x === rest[k])) continue; if (Array.isArray(x)) out.push([k, x]); else out.push([k, x]); }
    if (p.kind && p.kind !== rest.kind) out.push(["kind", p.kind]);
    return out;
  }
  /* What senses the current, as an argument of the converter in Python or in MATLAB: [class, text], or null for an ideal resistor. */
  function sensed(p, py) {
    const q = p.ct || p.shunt; if (!q) return null;
    const some = x => has(x) && x !== 0 && x !== false ? x : undefined, list = p.ct ? { N: q.N, L: q.L, VF: q.VF, rF: some(q.rF), Vz: has(q.Vz) ? q.Vz : null, sync: some(q.sync), Rr: some(q.Rr), Vr: some(q.Vr), Cw: some(q.Cw) } : { Rs: q.Rs, Ls: some(q.Ls), RC: some(q.RC), fa: some(q.fa), place: q.place, ke: q.place === "low" ? q.ke : undefined };
    const val = x => x === null ? (py ? "None" : "[]") : x === true ? (py ? "True" : "true") : typeof x === "string" ? (py ? '"' + x + '"' : "'" + x + "'") : num(x), cls = p.ct ? "CurrentTransformer" : "Shunt", key = p.ct ? "ct" : "shunt", all = Object.keys(list).filter(k => list[k] !== undefined).map(k => (py ? k + "=" : "'" + k + "', ") + val(list[k])).join(", ");
    return [cls, py ? key + "=" + cls + "(" + all + ")" : "'" + key + "', pcm." + cls + "(" + all + ")"];
  }
  /* A session for Python or MATLAB that computes the design again, at the four corners of input voltage and load. It needs the script and
     the MATLAB files that came with this app, says so if it finds others, and goes on to the next point if one has no answer. */
  /* The book's script has neither a load line nor an inductance in the capacitors. A design with one of them goes to the script without it: this gives
     that design and its values, with a note that says so (null: the design has neither). */
  UI.scripted = (d, R) => {
    if (!(R.v && (R.v.RLLg > 0 || R.v.Lesl > 0 || R.v.Lcer > 0))) return null;
    const q = JSON.parse(JSON.stringify(d)), note = P.notInScript(R.v); q.own = Object.assign({}, q.own, q.lib ? { RLL: 0, Rdrp: 0 } : {}, P.has(R.v.Lesl) ? { Lesl: 0 } : {}, R.v.ncer > 0 ? { Lcer1: 0 } : {}); for (const k of ["Cdrp", "RLLg", "tLL", "Lone", "Lcer"]) delete q.own[k];
    // Reducing the companion model must not redesign the fitted compensator.
    if(q.kind==="buck") for(const k of ["R2","C1","C2"]) if(has(R.v[k])) q.own[k]=R.v[k];
    const R2 = P.values(q), at = pt => { try { return P.build(q.kind, R2.v, pt); } catch (e) { return { error: e.message }; } }; if (!R2.v) throw new Error(R2.err || "there is no operating point");
    R2.lo = at({ Vg: R2.v.Vg1, Io: R2.v.Io }); R2.hi = at({ Vg: R2.v.Vg2, Io: R2.v.Io }); R2.op = R2.lo; R2.note = note; R2.omitted = sessionOmissions(R.v); return { d: q, R: R2 };
  };
  function sessionOmissions(v) {
    return [v.RLLg>0 && "load_line", v.Lesl>0 && "bulk_ESL", v.Lcer>0 && "ceramic_ESL"].filter(Boolean);
  }
  // Keep dependency and model exclusions with the script, even after the fitted model is reduced.
  UI.session = (lang, d, R) => {
    const less = UI.scripted(d, R); if (less) return UI.session(lang, less.d, less.R);
    const py = lang === "python", v = R.v, b = [R.lo, R.hi, R.op].find(q => q && q.c); if (!b) throw new Error((R.lo && R.lo.error) || "there is no operating point");
    const c = b.c, held = Math.abs(P.held(v, v.Vo/v.Io)/v.Vo - 1) > 1e-12, args = given(c).filter(q => !(held && q[0] === "Vo") && (py || d.kind!=="buck" || !["RL","Rsense"].includes(q[0]))), ct = sensed(c.given.p, py), val = x => x === true ? (py ? "True" : "true") : x === false ? (py ? "False" : "false") : typeof x === "string" ? "'" + x + "'" : Array.isArray(x) ? "[" + x.map(num).join(", ") + "]" : num(x), cls = NAME(c), pts = [[v.Vg1, v.Io], [v.Vg1, Math.min(v.Iom, v.Io)], [v.Vg2, v.Io], [v.Vg2, Math.min(v.Iom, v.Io)]].filter((q, i, a) => q[1] > 0 && a.findIndex(z => z[0] === q[0] && z[1] === q[1]) === i);
    const opto = v.amp === "opto", se = b.opt.sense, cp = v.cpl > 0 ? (py ? ", cpl=" : ", 'cpl', ") + num(v.cpl) : "", wrap = (list, first, pad, end) => { const lines = []; let now = first; for (const q of list) { if ((now + q).length > 92) { lines.push(now.trimEnd() + (end || "")); now = pad; } now += q; } lines.push(now); return lines.join("\n"); }, title = d.name.replace(/[^\x20-\x7e]/g, " "), rest = mark => (R.note || []).flatMap(t => t.replace(/\u2212/g, "-").replace(/\u202f/g, " ").replace(/\u00b5/g, "u").replace(/\u03a9/g, "Ohm").replace(/[^\x20-\x7e]/g, " ").match(/.{1,88}(\s|$)/g)).map(t => mark + t.trim() + "\n").join("");       // what is fitted and not in the models
    const T = b.iso ? b.iso.given.p : null, tkeys = T ? Object.keys(T).filter(k => has(T[k]) && !["RLED", "C1"].includes(k)) : [], first = Io => num(v.Vo) + " + " + num(v.RLf) + "*" + Io;       // the load is held, so the first capacitor stands higher by the drop of the second inductor
    if(!py && d.kind==="buck" && c.Rseries>0){
      R={...R,note:[...(R.note||[]),"The book MATLAB buck model omits phase copper and inline shunt losses. Studio includes "+num(c.Rseries)+" Ohm per phase."],omitted:[...(R.omitted||[]),"buck_series_resistance"]};
    }
    const manifest=JSON.stringify({
      schema:1,topology:d.kind,dependency:py?"pcm_models.py":"+pcm",omitted:R.omitted||[],
      model:"companion",frequency_Hz:v.Fs,points_V_A:pts,
      phase_margin:"degrees",gain_margin:"sampled_dB"
    });
    if (py) {
      const more = v.tx > 0 && !opto ? "from numpy import polymul\n" : "", imp = [cls, "Exact", "margins", opto ? "TL431" : "parts2"].concat(ct ? [ct[0]] : []).sort(), kw = args.map(([k, x], i) => k + "=" + val(x) + (i < args.length - 1 || ct ? ", " : ""));
      // Forward.exact uses the same circuit realization as Studio, including rectifier events.
      const solver = cls === "Forward" ? "c.exact(" : "Exact(c, ";
      return "# " + title + ": a design of Converter Studio, computed with the book's script\n" + "# ConverterStudio " + manifest + "\n" + rest("# ") + more + "try:\n    from pcm_models import " + imp.join(", ") + "\nexcept ImportError as why:\n    raise SystemExit(f\"Put the supplied pcm_models.py beside this script and install NumPy and SciPy. {why}\")\n\n" + wrap(kw.concat(ct ? [ct[1]] : []), "values = dict(", "              ") + ")\n" +
        (opto ? "" : "comp = parts2(R2=" + num(v.R2) + ", C1=" + num(v.C1) + ", C2=" + num(v.C2) + (v.amp === "gm" ? "" : ", R1=" + num(v.R1)) + (v.amp === "gm" || v.amp === "gmf" ? ", gm=" + num(v.gm) + ", beta=" + num(P.betaOf(v)) + (v.kd !== 1 ? ", kd=" + num(v.kd) : "") : "") + ")\n" + (v.tx > 0 ? "lag = " + num(v.tx) + "  # a delay that no data sheet names, as an all-pass\ncomp = polymul(comp[0], [-lag/2, 1]), polymul(comp[1], [lag/2, 1])\n" : "")) + (se && !opto ? "sense = " + (Array.isArray(se) ? "(" + se.map(x => typeof x === "string" ? '"' + x + '"' : num(x)).join(", ") + ")" : '"' + se + '"') + "\n" : "") +
        "for Vg, Io in [" + pts.map(q => "(" + num(q[0]) + ", " + num(q[1]) + ")").join(", ") + "]:\n    at = f\"{Vg:g} V, {Io:g} A: \"\n    try:\n        c = " + cls + "(Vg=Vg, " + (held ? "Vo=" + first("Io") + ", " : "") + "R=" + num(v.Vo) + "/Io, **values)\n" + (opto ? "        t = TL431(c, RLED=" + num(v.RLED) + ", C1=" + num(v.C1) + tkeys.map(k => ", " + k + "=" + num(T[k])).join("") + ")\n        e = " + solver + "t.comp" + (se ? ", sense=t.sense" : "") + cp + ")\n" : "        e = " + solver + "comp" + (se ? ", sense=sense" : "") + cp + ")\n") +
        "        fx, pm, gm = margins(e)\n    except (ValueError, RuntimeError) as why:\n        print(at + \"no operating point: \" + str(why))\n        continue\n    print(at + (f\"crossover {fx/1e3:.2f} kHz, phase margin {pm:.1f} deg, \"\n                f\"gain margin {gm:.2f} dB\" if e.stable() else \"unstable\")\n          + f\", Vc {e.Vc:.3f} V\")\n";
    }
    const pairs = args.map(([k, x], i) => "'" + k + "', " + val(x) + (i < args.length - 1 || ct ? ", " : ""));
    return "% " + title + ": a design of Converter Studio, computed with the book's MATLAB files\n" + "% ConverterStudio " + manifest + "\n" + rest("% ") + "if isempty(which('pcm.margins')) && ~exist(fullfile('+pcm', 'margins.m'), 'file')\n    error(['This session requires the separate book companion +pcm folder. ' ...\n        'Put their folder on the path first: addpath(...)'])\nend\n" + wrap(pairs.concat(ct ? [ct[1]] : []), "values = {", "    ", " ...") + "};\n" +
      (opto ? "" : "comp = pcm.parts2('R2', " + num(v.R2) + ", 'C1', " + num(v.C1) + ", 'C2', " + num(v.C2) + (v.amp === "gm" ? "" : ", 'R1', " + num(v.R1)) + (v.amp === "gm" || v.amp === "gmf" ? ", 'gm', " + num(v.gm) + ", 'beta', " + num(P.betaOf(v)) + (v.kd !== 1 ? ", 'kd', " + num(v.kd) : "") : "") + ");\n" + (v.tx > 0 ? "lag = " + num(v.tx) + ";  % a delay that no data sheet names, as an all-pass\ncomp = {conv(comp{1}, [-lag/2, 1]), conv(comp{2}, [lag/2, 1])};\n" : "")) + "for at = [" + pts.map(q => num(q[0])).join(", ") + "; " + pts.map(q => num(q[1])).join(", ") + "]\n    try\n        c = pcm." + cls + "('Vg', at(1), " + (held ? "'Vo', " + first("at(2)") + ", " : "") + "'R', " + num(v.Vo) + "/at(2), values{:});\n" +
      (opto ? "        t = pcm.TL431(c, 'RLED', " + num(v.RLED) + ", 'C1', " + num(v.C1) + tkeys.map(k => ", '" + k + "', " + num(T[k])).join("") + ");\n        e = pcm.Exact(c, t.comp" + (se ? ", 'sense', t.sense" : "") + cp + ");\n" : "        e = pcm.Exact(c, comp" + (se ? ", 'sense', " + (Array.isArray(se) ? "{" + se.map(x => typeof x === "string" ? "'" + x + "'" : num(x)).join(", ") + "}" : "'" + se + "'") : "") + cp + ");\n") +
      "        [fx, pm, gm] = pcm.margins(e);\n    catch why\n        fprintf('%g V, %g A: no operating point: %s\\n', at(1), at(2), why.message)\n        continue\n    end\n    if e.stable()\n        fprintf(['%g V, %g A: crossover %.2f kHz, phase margin %.1f deg, ' ...\n            'gain margin %.2f dB, Vc %.3f V\\n'], at(1), at(2), fx/1e3, pm, gm, e.Vc)\n    else\n        fprintf('%g V, %g A: unstable, Vc %.3f V\\n', at(1), at(2), e.Vc)\n    end\nend\n";
  };
  // Keep all response columns first, in their original order. Additional columns stay with
  // every sample, so that individual rows remain identifiable when combining sweeps.
  UI.csv = X => {
    const cols = [["frequency_Hz", X.f]], add = (n, z) => {
      cols.push([n + "_dB", UI.dB(z)], [n + "_deg", UI.deg(z, n === "Gvg" ? 180 : 90)]);
    };
    for (const [key, z] of Object.entries({Gvc:X.Gvc,Gvg:X.Gvg,Zo:X.Zo,Tv:X.Tv,Tm:X.Tm,Zo_closed:X.ZoC,Gvg_closed:X.GvgC})) add(key,z);
    if (!UI.ready() || X !== UI.X) throw Error("Wait for the matching operating point before exporting curves.");
    const v = UI.R.v, pt = UI.S.pt, provenance = {
      revision:"r"+UI.projectRevision(), topology:UI.S.design.kind, Vin_V:pt.Vg, load_A:pt.Io,
      switching_Hz:v.Fs, model:"exact_switched", periodic_orbit:X.stable?"stable":"unstable",
      Tv_probe:"voltage_loop", Tm_probe:"negative_VCA_over_VC", phase:"unwrapped_degrees",
      response_units:"gain_dB_impedance_dBOhm"
    };
    // Keep the existing signed columns usable. Explicit return and display
    // columns let a user reconstruct the scope without guessing its reference.
    if(X.Tdivider)add("Tdivider",X.Tdivider);
    for(const k of ["Tv","Tm","Tdivider"])if(X[k]){
      const axis=Studio.phaseAxis(UI.W.phaseView||UI.kept("loop-phase")||"dc", X.lowAngle?.[k]);
      cols.push([k+"_return_deg",UI.loopPhase(X[k])],[k+"_display_deg",UI.loopPhase(X[k],axis.shift)]);
      provenance[k+"_view"]=axis.mode;
      provenance[k+"_critical_deg"]=axis.critical;
    }
    const port=UI.injectionState();
    if(X.Tdivider)provenance.divider_probe="negative_"+port.tap+"_over_FBT";
    Object.assign(provenance,{plot_loop:port.view,export_circuit:port.model,export_injection:port.active?port.key:port.blocked?"blocked":"none",
      source_positive:port.active?port.drive:"",source_negative:port.active?port.ret:"",export_phase:port.active?(port.signed?"signed":"raw"):""});
    const header = cols.map(c=>c[0]).concat(Object.keys(provenance)).join(",");
    const suffix = "," + Object.values(provenance).join(",");
    return header + "\r\n" + Array.from(X.f, (_, i) =>
      cols.map(c=>Number.isFinite(c[1][i])?Number(c[1][i].toPrecision(12)):"").join(",")+suffix
    ).join("\r\n") + "\r\n";
  };
  const biasId=()=>UI.S.pt.Vg+"V_"+UI.S.pt.Io+"A_r"+UI.projectRevision();
  UI.exportCurves = () => {
    if (!UI.ready()) { UI.say("Wait for the operating point to finish computing."); return; }
    const name=UI.S.design.name.replace(/[^\w.-]+/g,"_").slice(0,72);
    return UI.save((name||"design")+"_"+biasId()+"_curves.csv",UI.csv(UI.X),"text/csv");
  };

  UI.loopCrossingRows = StudioTrace.crossingRows;
  // A manual, in-memory study reference. It never supplies imported samples.
  let pinnedLoop=null;
  UI.loopCrossingTable = (title,info) => h("div.cs-crossings",
    h("h4",title+" · 0 dB crossings"),
    info.rows.length ? UI.table(["Frequency","Gain","Signed ∠T","Return ∠R","Signed PM","Clearance*"],info.rows.map(r=>({
      on:r===info.closest, cells:[S(r.f,"Hz",5),r.direction,r.phase.toFixed(2)+"°",(r.phase+180).toFixed(2)+"°",r.pm.toFixed(2)+"°",
        r.clearance.toFixed(2)+"°"+(r===info.closest?" · least":"")]
    })), "fit") : h("p.dim","No crossing found in the analysis band."),
    info.rows.length ? h("p.dim","* Clearance is the angular distance to −180° for signed T or 0° for the return, modulo 360°. DC alignment applies only to the plot.") : null);

  // ---------------------------------------------------------------- what real parts have to stand
  /* For every kind of part what it has to do in this design: {slot: {rows: [[name, value, where], ...], dev: [device, ...]}}. where is the
     operating point {Vg, Io} at which a value is largest; a value without one holds everywhere. A device: {names, half, v, peak, rms, mean},
     each value as [size, Vg, Io], and back, if its mean current flows from source to drain. corners: what the exact model has found over line
     and load, or null while that is not known. The library of real parts will be searched by these lines. */
  const kindUp = ["buck", "buckboost", "flybuck"];     // their switch is the upper one
  UI.wanted = (d, R, corners) => {
    const v = R.v, K = P.KIND[d.kind], out = {}, rate = corners && corners.rate, dev = rate ? rate.dev : {}, two = ["forward2", "flyback2"].includes(d.kind), sr = v.rect === "sr" && d.kind !== "buck", at = q => q ? { Vg: q[1], Io: q[2] } : null, row = (name, q, unit) => q ? [[name, S(q[0], unit), at(q)]] : [];
    const PRIM = ["Q1", "Q2", "QA", "QB", "QC", "QD", "Dc", "Dr"], SEC = ["D1", "D2", "DA", "DB", "QF", "QW", "QSA", "QSB", "QS1", "QS2"], own = d.kind === "flybuck" || d.kind === "buck" ? ["Q1", "Q2", "Dc", "Dr"] : PRIM;
    const alike = (a, b) => ["v", "peak", "rms", "mean"].every(k => Math.abs(a[k][0] - b[k][0]) <= 2e-3*Math.max(a[k][0], b[k][0], 1e-12)), list = keys => { const l = []; for (const k of keys) if (dev[k]) { const q = dev[k], half = two && (k === "Q1" || k === "Dc"), same = l.find(z => z.sw === (k[0] === "Q") && alike(z, q)); if (same) same.names.push(UI.device(k)); else l.push({ sw: k[0] === "Q", names: [UI.device(k) + (half ? ", each" : "")], half, v: half ? [q.v[0]/2, q.v[1], q.v[2]] : q.v, peak: q.peak, rms: q.rms, mean: q.mean, back: !!q.back }); } return l; };
    const most = (keys, k) => keys.map(z => dev[z]).filter(Boolean).reduce((a, q) => !a || q[k][0] > a[0] ? q[k] : a, null), map = corners ? corners.map.flat().filter(q => !q.error) : [], Vc = map.reduce((a, q) => !a || q.Vc > a[0] ? [q.Vc, q.Vg, q.Io] : a, null);
    out.controller = { rows: [["Fixed frequency, peak current mode", S(v.Fs, "Hz")], ["Duty limit", has(v.Dmax) ? S(v.Dmax, "", 2) : "\u2013"], ["Ramp at the comparator", S(v.Se, "V/s")], ...row("Control voltage in steady state, at most", Vc, "V"), ["Blanking and delay", S(v.tb, "s") + ", " + S(v.td, "s")]] };
    out.switches = { rows: [], dev: list(own) };
    const gates = rate && rate.gates ? [...new Set(Object.keys(rate.gates).filter(k => /^Q/.test(k)).map(k => S(rate.gates[k], "Hz", 3)))] : []; out.driver = { rows: [["Every gate switches at", gates.length ? gates.join(", ") : S(v.Fs, "Hz")], ["Clock of the controller", S(v.Fs, "Hz")], ["Floating", two || K.bridge || K.clamp || ["buck", "buckboost", "flybuck"].includes(d.kind) ? "one or more gates" : "none"]] };
    const sec = SEC.filter(k => !own.includes(k)); if (d.kind !== "buck" || v.rect === "diode") out.rectifiers = { rows: [["Type", sr ? "GaN transistors" : "diodes"]], dev: list(sec) };
    if (K.iso) out.transformer = { rows: [["Turns", v.n > 0 ? v.Np + " : " + v.Ns : "\u2013"], ["Magnetizing inductance", S(v.Lm, "H")], ["Leakage, no more than", S(v.Llk, "H")], ...row("Peak current of the primary", most(["Q1", "QA"], "peak"), "A"), ...(K.fly && rate ? row("Peak of the magnetizing current", rate.coil.peak, "A") : [])] };
    if (!K.fly && !K.bias) out.inductor = { rows: [["Winding DCR per inductor", S(P.inductorDcr(d.kind,v),"Ω")],["Inductance", S(v.L, "H") + (v.N > 1 ? ", " + v.N + " times" : v.doubler ? ", twice" : "")], ...(rate ? [...row("Peak current" + (v.N > 1 || v.doubler ? " of each" : ""), rate.coil.peak, "A"), ...row("Rms current" + (v.N > 1 || v.doubler ? " of each" : ""), rate.coil.rms, "A")] : [])] };
    out.outputCapacitor = { rows: [...(v.bank ? [["In parallel", String(v.nC)], ["Each", S(v.Cone, "F") + ", " + S(v.Rone, "\u03a9")]] : []), ["Capacitance, no less than", S(v.C, "F")], ["ESR, no more than", S(v.Rc, "\u03a9")], ...(v.Lesl > 0 ? [["Inductance in series, all together", S(v.Lesl, "H")]] : []), ["Voltage", S(P.held(v, v.Vo/v.Io), "V")], ...(rate ? row(v.ncer > 0 ? "Rms current, with the ceramic ones" : "Rms current", rate.more["c.rms"], "A") : []), ...(rate && rate.more["c0.rms"] ? row("Rms current, these alone", rate.more["c0.rms"], "A") : [])] };
    if (v.ncer > 0) out.ceramicCapacitors = { rows: [["Beside the others", String(v.ncer)], ["Each, at " + S(v.Vo, "V"), S(v.Ccer1, "F") + ", " + S(v.Rcer1, "\u03a9") + (v.Lcer1 > 0 ? ", " + S(v.Lcer1, "H") : "")], ["Together", S(v.Ccer, "F") + ", " + S(v.Rcer, "\u03a9") + (v.Lcer > 0 ? ", " + S(v.Lcer, "H") : "")], ...(rate && rate.more["c1.rms"] ? row("Rms current, all of them", rate.more["c1.rms"], "A") : [])] };
    if (v.two) { const [kC, kR] = P.dampOf(!!K.clamp); out.secondStage = { rows: [["Inductor", S(v.Lf,"H")],["Second-stage DCR",S(v.RLf,"Ω")], ...(rate ? row("It carries, without saturating", rate.more["f.peak"], "A") : []), ["Capacitor", S(v.Cf, "F") + ", " + S(v.Rcf, "\u03a9")], ["Damping branch", S(v[kC], "F") + " and " + S(v[kR], "\u03a9")]].concat(v.fb === "split" ? [["R\u2095, C\u2095", S(v.Rh, "\u03a9") + ", " + S(v.Ch, "F")]] : []) }; }
    { const w = R.w || {}, wind = v.side === "winding", hi = kindUp.includes(d.kind) && v.side === "switch", mid = v.side === "inductor" || wind, reset = { clamp: () => ["Clamp across its winding", S(v.Vzt, "V")], resistor: () => ["Resistor across its winding", S(v.Rrt, "\u03a9")], supply: () => ["Reset supply", S(v.Vrt, "V") + " behind " + S(v.Rrt, "\u03a9")], swing: () => ["Resistor across its winding", S(v.Rrt, "\u03a9")] }[v.rst || "clamp"];
      const line = Vg => mid && d.kind === "boost" || hi ? S(v.Vg1, "V") + " to " + S(v.Vg2, "V") : mid && d.kind !== "buckboost" ? S(v.Vo, "V") : "0 V, ground";
      out.sense = { rows: P.shunted(v) ? [[wind ? "The winding of the inductor" : "Shunt", S(wind ? v.Rwi : v.Rsh, "\u03a9") + (v.N > 1 ? ", " + v.N + " times" : "")], ...(wind ? [] : [["Its inductance, no more than", S(v.Lsh, "H")], ...(w.Psh > 0 ? [["Loss in it", S(w.Psh, "W")]] : [])]), ...(v.Rfs > 0 && v.Cfs > 0 ? [["Filter", S(v.Rfs, "\u03a9") + ", " + S(v.Cfs, "F")]] : []), ["Gain of the amplifier", S(v.Ri/(wind ? v.Rwi : v.Rsh), "", 3)], ...(w.famin > 0 ? [["Its bandwidth at this gain, at least", S(w.famin, "Hz")]] : []), ...(w.slew > 0 ? [["Its slew rate, at least", S(w.slew, "V/s")]] : []), ["Voltage common to its inputs", line()]]
        : v.side === "ct" ? [["Turns", "1 : " + v.Nct], ["Inductance of its winding, no less than", S(v.Lct, "H")], ["Burden resistor", S(v.Nct*v.Ri, "\u03a9")], reset(), ...(v.Cwt > 0 ? [["Capacitance of its winding, no more than", S(v.Cwt, "F")]] : []), ...(w.Vbu > 0 ? [["Volt-seconds of the longest pulse", S((w.Vbu + v.VFs)*Math.min(v.Dmax, 0.95)/v.Fs, "V\u00b7s")]] : []), ...(w.Vwd > 0 ? [["Its diode blocks", S(w.Vwd, "V")]] : [])]
        : [["Volts per ampere at the comparator", S(v.Ri, "\u03a9")], ...(v.tf > 0 ? [["Filter", S(v.tf, "s")]] : [])] }; }
    out.feedback = { rows: v.amp === "opto" ? [["LED resistor", S(v.RLED, "\u03a9")], ["C\u2081", S(v.C1, "F")], ["Transfer ratio", S(v.CTR, "", 2)]] : [["R\u2082, C\u2081, C\u2082", S(v.R2, "\u03a9") + ", " + S(v.C1, "F") + ", " + S(v.C2, "F")], ...(v.amp === "gm" || v.amp === "gmf" ? [["Transconductance", S(v.gm, "S")], ["Divider of the pin", S(v.kd, "", 3)]] : []), ...(v.amp === "gm" ? [] : [["R\u2081", S(v.R1, "\u03a9")]])] };
    return out;
  };

  // ---------------------------------------------------------------- the page
  UI.pages.push({ id: "report", title: "Report", build(m) {
    const d = UI.S.design, kind = d.kind, K = P.KIND[kind];
    const title=h("span.cs-report-title",d.name);
    head(m,title,"Design conditions");
    const lead=m.querySelector(".pagehead .lead");
    const printReport=outPrint();
    function outPrint(){
      return h("button.btn.cs-report-print", {type:"button",text:"Print",disabled:true,onclick:()=>{
        if (UI.ready() && m.isConnected && m.dataset.solvedRevision===UI.projectRevision()) window.print();
        else UI.say("Please wait for a matching report.");
      }});
    }
    const pending=h("p.verdict.cs-report-pending",{role:"status"});
    m.append(pending);
    const pic = h("div.schem"), dia = h("div"), lg = h("div"), at = h("span"), corn = h("div"), wc = h("div"), chk = h("div"), parts = h("div"), want = h("div"), form = h("div"), real = h("div"), bom = h("div"), stop = h("div"), file = () => (d.name.replace(/[^\w\- ]+/g, "").trim() || "design");
    const out = (name, text) => h("button.btn", { type: "button", text: name, onclick: () => text() }), why = h("p.dim"), pt = () => P.plain(UI.S.pt.Vg, 4) + " V · " + P.plain(UI.S.pt.Io, 3) + " A", small = () => file().replace(/\W+/g, "_").toLowerCase();
    const csv=out("Curves as a table",()=>UI.exportCurves());
    const sessionInfo=h("p.dim.cs-session-info");
    const deps={
      python:"Place the companion pcm_models.py from the distribution beside this script. Install NumPy and SciPy.",
      matlab:"Supply the book’s separate +pcm folder and add its parent directory to the MATLAB path."
    };
    const reduced=()=>P.notInScript(UI.R.v).join(" ");
    const ses=[["python","Python session",".py"],["matlab","MATLAB session",".m"]].map(([l,t,end])=>out(t,()=>{
      try { UI.codeBox(t,[deps[l],l==="matlab"&&kind==="buck"&&UI.R.op?.c?.Rseries>0?"The MATLAB book model omits winding and inline shunt losses.":"",reduced()].filter(Boolean).join(" "),UI.session(l,d,UI.R),small()+end); }
      catch (e) { UI.say("Cannot export session. "+e.message); }
    }));
    // the circuit for SIMPLIS: as the app's models have it; a buck converter with chips also as it is built, without or with the capacitances of its transistors,
    // and around the makers' own SIMPLIS models when available for the selected real parts. As a netlist, or as a schematic made from the netlist.
    const simWhy = h("p.dim"), simNote = h("p.dim"), simPick = h("select.pick", { "aria-label": "Circuit for SIMPLIS" }), makers = v => { const L = P.LIBRARY, c = v && L.controller[v.ic], g = v && L.driver[v.ig]; return c && c.model && g && g.model ? { c, g } : null; };
    const simLevels = UI.exportModels;
    const simFill = () => {
      const list=simLevels(), now=list.some(row=>row[0]===UI.simLevel)?UI.simLevel:list[0][0];
      UI.put(simPick,list.map(([k,t])=>h("option",{value:k,text:t,selected:k===now})));
    };
    const pref=UI.simExport||(UI.simExport={plane:"divider",phase:"raw",cap:"native",sweep:"half",reset:"pair",sense:"native"});
    const setting=(title,key,items)=>{
      const sel=h("select.pick",{"aria-label":title,onchange:()=>{
        simWhy.textContent="";
        if(key==="plane"){
          const choice=sel.value==="divider"?"Tdivider":"Tm";
          sel.value=UI.injectionState().plane;
          UI.selectInjection(choice);return;
        }
        pref[key]=sel.value;
        if(key==="phase")UI.alignPlotPolarity();
        describe();UI.saveWorkspace?.();
      }},items.map(([v,t])=>h("option",{value:v,text:t,selected:v===pref[key]})));return sel;
    };
    const plane=setting("Injection point","plane",[["command","A · Command"],["divider","B · Feedback divider"]]),
      phase=setting("Loop phase","phase",[["raw","Raw return · 0° critical"],["studio","Signed T · −180° critical"]]),
      capsPick=setting("Output capacitors","cap",[["native","Multi-level with quantity"],["discrete","Discrete C, ESR and ESL"]]),
      sweep=setting("AC sweep limit","sweep",[["half","0.5 × switching frequency"],["wide","0.9 × switching frequency"]]),
      density=setting("AC points per decade","density",[["50","50 · standard"],["200","200"],["500","500 · dense"],["1000","1,000 · fine"]]);
    const resetPick=["forward2","flyback2"].includes(kind)?setting("Primary circuit","reset",[["pair","Two switches + diodes"],["equiv","Equivalent reset clamp"]]):null;
    const sensePick=setting("Current sensing","sense",[["native","Current amplifier"],["discrete","Reader and gain"]]);
    const simRead=h("p.dim"),simBank=h("span.dim"),simMode=h("p.dim");
    const simCase=h("span.sx-case"),simGuide=h("span.sx-guide"),simWarning=h("p.sx-warning",{role:"status"});
    const modelRead=h("span.dim"),useV2=h("input",{type:"checkbox","aria-label":"Estimate V2 ramp and current gain"}),
      nominal=h("div.ren-nominal",h("label",useV2,h("b","Estimate V2 ramp and current gain")),modelRead);
    function describe(){
      const v=UI.R.v;if(!v)return;
      const plan=UI.injectionState(),reference=plan.model==="reference",start=plan.model==="startup";
      const chip=start||plan.model==="chips",cmd=plan.key==="Tm";
      for(const [el,k,forced] of [[phase,"phase","studio"],[capsPick,"cap","discrete"],[resetPick,"reset","equiv"]])if(el){el.disabled=reference;el.value=reference?forced:pref[k];}
      plane.value=plan.plane;
      plane.options[0].textContent="A · Command"+(plan.command?"":plan.model==="chips"?" · change circuit":" · unavailable");
      plane.options[1].textContent="B · "+(plan.opto?"Sense input":"Divider")+" · "+plan.tap+(plan.divider?"":reference&&plan.canB?" · change circuit":" · unavailable");
      plane.disabled=!plan.closed||start;
      sensePick.disabled=chip;
      phase.disabled=start||reference;sweep.disabled=start;density.disabled=start;
      density.value=pref.density||"50";
      for (const field of [plane,phase,sweep,density])field.parentElement.hidden=start||!plan.closed;
      const text=cmd?"V_INJ drives VC (+) from VCA (−) at the PWM input.":
        "V_INJ drives FBT (+) from "+plan.tap+" (−) at the "+(plan.opto?"combined optocoupler input.":"feedback input.")+
        (plan.tap==="FBM"?" The return includes loading at the Rh–Ch junction.":"")+(v.RLLg>0?" Droop remains closed.":"");
      if(chip){
        if(!sensePick.querySelector('[value="isen"]'))sensePick.append(h("option",{value:"isen",text:"Controller ISEN pins"}));
        sensePick.value="isen";
      } else {sensePick.querySelector('[value="isen"]')?.remove();sensePick.value=pref.sense;}
      matched.hidden=!plan.active;
      matched.disabled=!UI.ready();
      matched.textContent=plan.model==="chips"?"Compare Renesas loop":cmd?"Compare loop (Tm)":"Compare divider loop";
      matched.id=plan.model==="chips"?"lab-compare-renesas":cmd?"lab-compare-tm":"lab-compare-divider";
      for(const a of [simBtn,previewBtn,simSheet])a.disabled=plan.blocked||!UI.R.op?.c;
      showMap.hidden=start||!plan.closed;
      align.hidden=!plan.active||plan.matched;
      align.textContent="Link plot to "+plan.prefix;
      linkRead.textContent=plan.blocked?plan.fault:!plan.active?"":plan.matched?
        "Studio and SIMPLIS use the same injection point.":"Studio shows the design loop Tᵥ. The export uses "+plan.prefix+".";
      linkRead.dataset.state=plan.matched?"linked":plan.blocked?"warn":"design";
      linkRead.hidden=!linkRead.textContent;
      
      const estimate=StudioTrace.v2Estimate(v);
      nominal.hidden=!chip||start||!estimate;
      if(estimate)modelRead.textContent="Comparison only · "+(v.Se/1e6).toFixed(5)+" → "+(estimate.Se/1e6).toFixed(5)+" V/µs and 8 → 7.8 V/V. Keeps the fitted components, switching frequency, timing and exported model unchanged.";
      const mk=makers(v), own=v.ck==="own";
      const operating=pt()+"  ·  "+S(v.Fs,"Hz",5)+" switching";
      simCase.textContent=start?"Startup  ·  "+operating:operating+"  ·  "+plan.modelName;
      simGuide.textContent=start?"Transient only. Choose embedded AC for a divider measurement.":
        plan.blocked?"Choose an available injection point.":!plan.closed?"Fixed command. No AC measurement.":
        "V_INJ   +"+plan.drive+"   −"+plan.ret+"   ·   "+(plan.signed?"Signed T":"Raw return");
      const badge=plan.active?plan.prefix+" · "+plan.ratio:start?"Startup":plan.blocked?"Check port":"Open loop";
      simGuide.prepend(h("b.sx-probe",badge));
      simWarning.textContent=chip && (UI.S.pt.Vg<4.75||UI.S.pt.Vg>13.2)?"Driver VDD is outside the recommended 4.75–13.2 V range. Check the input supply before simulation.":"";
      if(start&&v.cpl>0)simWarning.textContent+=" Startup needs a passive load. Set the constant-power fraction to zero.";
      const clock=own?"ISL73847 internal oscillator":start&&v.ck==="ISL74420SLH"?"ISL74420 clock model and READY interlock":"ideal external synchronization at twice the phase frequency";
      simNote.textContent=chip?"Embedded in both files · ISL73847 V2 + ISL73041 (nominal), "+clock+". "+v.iq+" uses Studio’s switch and capacitance model. The supplied driver has a malformed R8 expression. Its nominal branch is fixed at 0.9 Ω.":mk?"This selection uses Studio’s models. Choose Renesas for an embedded controller and driver.":"";


      simRead.textContent=reference?"Match the analytical Tm measurement with buffered voltage sensing, command injection and −VCA/VC. The comparison uses discrete capacitor branches and the Studio reset model.":text+" "+(pref.phase==="raw"?"The raw probe matches Return in Studio. Its critical phase is 0°.":"The signed probe matches Signed T in Studio. Its critical phase is −180°.");
      simRead.textContent = [simRead.textContent,P.electrical?.senseNote(kind,v,simPick.value)].filter(Boolean).join(" ");
      if(plan.blocked||!plan.closed)simRead.textContent="";
      if(plan.active&&UI.W.phaseView==="dc")simRead.textContent+=" DC 180° only changes the display. For a direct phase overlay, select "+(plan.signed?"Signed T":"Return")+" in the plot.";
      if(start)simRead.textContent="Startup transient at the selected DC input and resistive load. Output capacitors and inductors start at zero. POP, AC and load steps are off.";
      if(plan.active&&v.amp==="opto")simRead.textContent+=" B feeds the entire behavioral feedback input, including the optocoupler.";
      if(kind==="buck")simRead.textContent+=" Winding DCR per phase "+S(P.inductorDcr(kind,v),"Ω")+(v.two?" · Second stage "+S(v.RLf,"Ω"):"")+".";
      const coils=P.coilBom(v);
      if(coils.length)simRead.textContent+=" Coilcraft "+coils.map(b=>b.ref+" · "+b.n+" × "+b.value).join(", ")+". Both files use fixed inductance and winding DCR. Saturation and core loss are excluded.";
      simBank.textContent=(v.two?"First stage":"Output")+"  ·  "+(v.nC||1)+" × "+S(v.C/(v.nC||1),"F")+"    /    "+S(v.Rc*(v.nC||1),"Ω")+" ESR each"+(P.has(v.Lesl)?"    /    "+S((v.Lesl||0)*(v.nC||1),"H")+" ESL each":"")+
        (v.ncer>0?"    +    "+v.ncer+" × "+S(v.Ccer/v.ncer,"F")+" ceramic":"");
      simMode.textContent=capsPick.value==="native"?
        "Double-click a multi-level capacitor in SIMPLIS to edit its per-part values and quantity. Each lossy part has 1 TΩ leakage. The native model initializes ESL current. Branches with a monitored internal node stay discrete.":
        "Each bank uses the equivalent capacitance and parasitics of its parallel parts. This keeps the individual branch initial conditions from Studio.";
    }
    function editBank(){
      const v=UI.R.v;if(!v)return;
      const esl=P.has(v.Lesl),n=v.nC||1,fields={},indic=h("p.dim",{"aria-live":"polite"}),warn=h("p",{role:"alert",style:"color:var(--verm2)"}),specs=[
        ["Cone","Capacitance (µF)",v.C/n,1e-6],["Rone","ESR (mΩ)",v.Rc*n,1e-3],
        ...(esl?[["Lone","ESL (nH)",(v.Lesl||0)*n,1e-9]]:[]),["nC","Quantity",n,1]];
      const vals=()=>Object.fromEntries(specs.map(([key,label,x,u])=>[key,fields[key].valueAsNumber*u]));
      function update(){
        const a=vals();warn.textContent="";
        for(const [k,label] of specs){const why=Number.isFinite(a[k])?P.refuse(k,a[k]):"Enter a number.";
          if(why){warn.textContent=label+" — "+why;indic.textContent="";return null;}}
        indic.textContent="Parallel bank    "+S(a.Cone*a.nC,"F")+"    /    "+S(a.Rone/a.nC,"Ω")+" ESR"+(esl?"    /    "+S(a.Lone/a.nC,"H")+" ESL":"");
        return a;
      }
      const inputs=specs.map(([k,t,x,u])=>h("label.chipsel",h("span.dim",t),fields[k]=h("input.pick",{"aria-label":t,type:"number",min:k==="nC"?1:0,step:k==="nC"?1:"any",value:String(+(x/u).toPrecision(12)),oninput:update})));
      function apply(){
        const a=update();if(!a)return;
        const proposed={...d,bank:"own",own:{...d.own,...a}};
        for(const k of ["C","Rc","tc","Lesl"])delete proposed.own[k];
        try{const u=P.values(proposed).v;if(!u||!Number.isFinite(u.C)||!Number.isFinite(u.Rc))throw new Error("These bank values cannot be used for the design.");}
        catch(e){warn.textContent=e.message;return;}
        modal.close();UI.change(q=>{q.bank="own";q.own=proposed.own;UI.trackManual(q,Object.keys(a));});UI.go("report",true);
        UI.say("Custom bank applied to the design");
      }
      const modal=UI.dialog("Custom capacitor bank",h("p","Enter values for one part. Applying the bank replaces the bulk "+(v.two?"first-stage":"output")+" capacitor selection and recalculates the design. Other banks stay in place."),
        h("div.chiplists",inputs),indic,esl?null:h("p.dim","This topology uses C and ESR in Studio. Add ESL by selecting level 3 in the exported SIMPLIS capacitor dialog."),
        warn,h("div.row",out("Cancel",()=>modal.close()),h("button.btn.main",{type:"button",text:"Apply to design",onclick:apply})));
      update();
    }
    function editCeramics(){
      const v=UI.R.v;if(!v)return;
      const fields={},hint=h("p.dim",{"aria-live":"polite"}),warn=h("p",{role:"alert",style:"color:var(--verm2)"});
      const specs=[["Ccer1","Ceramic C (µF)",v.Ccer1??22e-6,1e-6],["Rcer1","Ceramic ESR (mΩ)",v.Rcer1??3e-3,1e-3],["Lcer1","Ceramic ESL (nH)",v.Lcer1??5e-10,1e-9],["ncer","Ceramic quantity",v.ncer||0,1]];
      function update(){
        const a=Object.fromEntries(specs.map(([key,label,x,u])=>[key,fields[key].valueAsNumber*u]));
        warn.textContent="";hint.textContent="";
        if(a.ncer===0){hint.textContent="Only the bulk bank will remain.";return {ncer:0};}
        for(const [k,label] of specs){const why=Number.isFinite(a[k])?P.refuse(k,a[k]):"Enter a number.";
          if(why){warn.textContent=label+" — "+why;return null;}}
        hint.textContent="Ceramic bank    "+S(a.Ccer1*a.ncer,"F")+"    /    "+S(a.Rcer1/a.ncer,"Ω")+" ESR    /    "+S(a.Lcer1/a.ncer,"H")+" ESL";
        return a;
      }
      const inputs=specs.map(([k,t,x,u])=>h("label.chipsel",h("span.dim",t),fields[k]=h("input.pick",{"aria-label":t,type:"number",min:0,step:k==="ncer"?1:"any",value:String(+(x/u).toPrecision(12)),oninput:update})));
      function apply(){
        const a=update();if(!a)return;
        const own={...d.own,...a};for(const k of ["Ccer","Rcer","Lcer"])delete own[k];
        if(!a.ncer)for(const k of ["Ccer1","Rcer1","Lcer1"])delete own[k];
        try{P.values({...d,own});}catch(e){warn.textContent=e.message;return;}
        modal.close();UI.change(q=>{q.own=own;UI.trackManual(q,Object.keys(a));});UI.go("report",true);UI.say("Ceramic bank updated");
      }
      const modal=UI.dialog("Parallel ceramic bank",h("p","Use the effective capacitance of one part at the operating voltage. A quantity of zero removes the ceramic branch. The bulk bank stays in place."),
        h("div.chiplists",inputs),hint,warn,h("div.row",out("Cancel",()=>modal.close()),h("button.btn.main",{type:"button",text:"Apply to design",onclick:apply})));
      update();
    }
    UI.refreshExport=()=>{simWhy.textContent="";simFill();describe();};
    simPick.addEventListener("change",()=>UI.chooseModel(simPick.value));
    UI.netlist = level => {
      level=level&&level!=="auto"?level:simPick.value;
      if(UI.S.design!==d||!simPick.isConnected)throw Error("Reopen the export for this project.");
      const vendor=level==="chips"||level==="startup",plan=UI.injectionState(level);
      if(plan.model!==level||plan.blocked)throw Error(plan.fault||"This simulation circuit is unavailable.");
      const v=UI.R.v,S2=P.simplis.spec(kind,v,{Vg:UI.S.pt.Vg,Io:UI.S.pt.Io},{level:level==="model"||level==="reference"?"model":"built",caps:level==="caps"||vendor});
      const K=P.simplis.deck(S2,{name:d.name,reference:level==="reference",chips:vendor,startup:level==="startup",explicitReset:!!resetPick&&pref.reset==="pair",
        density:Number(pref.density||"50"),
        linkedPort:plan.active?plan.key:null,dividerInjection:plan.active&&plan.key==="Tdivider",f2:pref.sweep==="wide"?0.9/S2.Ts:0.5/S2.Ts,
        step:level!=="startup"&&v.dI>0?{dI:v.dI,tI:v.tI||0,Io:UI.S.pt.Io,back:UI.S.pt.Io+v.dI>v.Io*(1+1e-9)&&UI.S.pt.Io>=v.dI}:null});
      Studio.checkInjection(plan,K);
      K.plan=plan;
      if(plan.active){
        // Distinguish the conventional definition from a raw SIMPLIS trace.
        const clarify=t=>t.replace(/Studio loop gain/g,"Signed loop gain").replace(/: loop gain =/g,": signed loop gain =");
        K.text=clarify(K.text);
        if(typeof K.about==="string")K.about=clarify(K.about);
        const note="* Selected port "+plan.prefix+"  V_INJ +"+plan.drive+" -"+plan.ret+
          "  Probe "+plan.ratio.replace("−","-")+"  "+(plan.signed?"signed T":"raw return")+
          "\n* For the signed analytical ratio use -V("+plan.ret+")/V("+plan.drive+").";
        K.text=K.text.replace(/^(V_INJ[ \t])/m,note+"\n$1");
      }
      return K;
    };
    const simName=(level=simPick.value)=>small()+"_"+(level||"model")+"_"+UI.injectionState(level).fileTag+"_"+biasId()+
      (level!=="startup"&&pref.density&&pref.density!=="50"?"_dec"+pref.density:"");
    const simBtn=out("Netlist for SIMPLIS",()=>{try{const K=UI.netlist(simPick.value||"model");
      UI.codeBox("Netlist for SIMPLIS","Run Netlist in SIMPLIS at "+pt()+". The text netlist always uses discrete capacitor branches. Bode probes are part of the schematic."+(K.chips?" Required Renesas models are embedded.":""),K.text,simName()+".net");}
      catch(e){simWhy.textContent=e.message;}});
    UI.sheet=level=>{level=level&&level!=="auto"?level:simPick.value;const K=UI.netlist(level);
      const R=P.sxsch.sheet(K.text,{subs:K.chips,more:K.about,discreteSense:pref.sense==="discrete",discreteCaps:level==="reference"||pref.cap==="discrete",bassoPhase:!K.plan.signed});
      const faults=P.sxsch.differs(K.text,R.text,K.chips);if(faults.length)throw new Error("Drawing check failed. "+faults.slice(0,3).join(" / "));
      const read=P.sxsch.read(R.text),measured=read.probes;
      Studio.checkInjection(K.plan,K,read);
      return Object.assign(R,{K,measured});};
    function compile(level=simPick.value||"model"){
      simWhy.textContent="";
      try{const R=UI.sheet(level);if(level===simPick.value)simWhy.textContent="Drawing checked at "+pt()+". "+(R.measured.length?R.measured.map(p=>p.props.GRAPH_NAME+"  "+p.props.TEXT).join("    ·    ")+".":level==="startup"?"Startup transient.":"Fixed command. No AC sweep.")+
        (R.K.chips?" "+Object.keys(R.K.chips).join(" + ")+" embedded and checked in F11.":"");return R;}
      catch(e){simWhy.textContent="Cannot export at "+pt()+". "+e.message;return null;}
    }
    function download(R){UI.save(simName()+".sxsch",R.text,"application/octet-stream");}
    function review(){
      const R=compile();if(!R)return;
      const viewport=h("div.sx-viewport",{tabIndex:0}),picker=h("select.pick",{"aria-label":"Section",onchange:()=>show()},
        h("option",{value:"-1",text:"Full sheet"}),R.cells.map((q,i)=>h("option",{value:String(i),text:q.sec})));
      const size=h("span.dim"),fit=out("Fit",()=>scale(1)),zoomOut=out("−",()=>scale(z/1.35)),zoomIn=out("+",()=>scale(z*1.35));
      let u,z=1;
      const scale=n=>{if(!u)return;z=Math.max(0.6,Math.min(12,n));const f=Math.min((viewport.clientWidth-32)/u.w,(viewport.clientHeight-24)/u.h);
        const svg=viewport.querySelector("svg");svg.style.width=Math.round(f*u.w*z)+"px";svg.style.height=Math.round(f*u.h*z)+"px";size.textContent=Math.round(z*100)+"%";};
      function show(){u=P.sxsch.preview(R,Number(picker.value));viewport.innerHTML=u.svg;scale(1);viewport.scrollTo(0,0);}
      const modal=UI.dialog("SIMPLIS schematic",h("div.sx-tools",picker,zoomOut,fit,zoomIn,size,
        out("Save SVG",()=>UI.save(simName()+(picker.value==="-1"?"":"_"+picker.value)+".svg",u.svg,"image/svg+xml")),
        h("button.btn.main",{type:"button",text:"Save .sxsch",onclick:()=>download(R)}),out("Close",()=>modal.close())),viewport,
        h("div.dim",{style:"margin-top:.5rem"},simWhy.textContent),h("div.dim","Preview from the exported coordinates. SIMetrix may render fonts and spacing differently. Scroll to pan when zoomed."));
      modal.classList.add("sx-modal");show();
      const obs=new ResizeObserver(()=>scale(z));obs.observe(viewport);modal.addEventListener("close",()=>obs.disconnect());
    }
    const field=(t,obj)=>h("label.chipsel",h("span.dim",t),obj);
    const previewBtn=h("button.btn.main",{type:"button",text:"Preview schematic",onclick:review}),
      simSheet=out("Save .sxsch",()=>{const R=compile();if(R)download(R);});
    // A comparison must use exactly the same deck as the main Save button.
    function compareLoop(){
      try {
        const level=simPick.value;
        if(!UI.ready())throw Error("Wait for the operating point to finish.");
        const chosen=UI.injectionState(level);
        if(!chosen.active)throw Error(chosen.fault||"Select a closed-loop AC simulation.");
        if(!chosen.matched){UI.selectInjection(chosen.key,compareLoop);return}
        const v=UI.R.v,bias={Vg:UI.S.pt.Vg,Io:UI.S.pt.Io};
        const R=compile(level);if(!R)return;
        const plan=R.K.plan,divider=plan.key==="Tdivider";
        const v2=level==="chips"?StudioTrace.v2Estimate(v):null;
        function solve(adjustment){
          const s=P.simplis.spec(kind,adjustment?{...v,...adjustment}:v,bias,{level:"model"}),e=s.e;
          if(!e||!s.comp||s.cs==="open")throw Error("A closed voltage loop is required for comparison.");
          if(divider&&typeof e.Tdivider!=="function")throw Error("This controller does not support divider injection.");
          const metric=adjustment?"Divider V2":divider?"Divider":"Tm";
          const probe=divider?"−"+(s.cs.sense==="first"?"V1":Array.isArray(s.cs.sense)?"FBM":"OUT")+"/FBT":"−VCA/VC";
          const expected=probe.replace("−",plan.signed?"-":"");
          if(!R.measured.some(p=>p.props.GRAPH_NAME==="Loop gain"&&p.props.TEXT===expected))
            throw Error("The schematic probe does not match the analytical measurement. Recheck the injection point and phase.");
          const compareModel=divider?Object.assign(Object.create(e),{Tm:z=>e.Tdivider(z)}):e;
          return {s,metric,probe,adjustment,dc:P.lowAngle(compareModel,"Tm",1/s.Ts),trace:StudioTrace.analytical(P,compareModel,R.K.text,s.Ts,s.Nph)};
        }
        let {s,metric,probe,adjustment,dc,trace}=solve(useV2.checked?v2:null);
        let {fs,lo,hi,valid,tmi,tvi,gm,sampled,stable,data,refs}=trace;
        const gainAt=t=>t?t.db.toFixed(4)+" dB at "+S(t.f,"Hz",6):"No phase crossing in range";
        const round=x=>Number(x.toPrecision(12));
        const fname=simName(level);
        const pop=UI.correlation({s,plan,pref,fname,v2,solve,adjustment,selectEstimate});
        const csv=(suffix,header,rows)=>UI.save(fname+(adjustment?"_V2_sensitivity":"")+suffix+".csv",header+"\r\n"+rows.map(r=>r.map(round).join(",")).join("\r\n")+"\r\n","text/csv");
        const summary=info=>{
          const f=info.first,q=info.closest;
          const primary=f?S(f.f,"Hz",5)+" / "+f.pm.toFixed(2)+"°":"No falling crossover";
          return primary+(q&&info.rows.length>1?" · Least "+q.clearance.toFixed(2)+"° at "+S(q.f,"Hz",5):"");
        };
        const graph=h("div.sx-bode"),feedback=h("div.sx-deltas",{"aria-live":"polite"}),phaseIn=h("select.pick",{"aria-label":"Imported phase convention"},
          h("option",{value:"studio",text:"Signed T · "+probe}),h("option",{value:"raw",text:"Raw return · 0° critical"}));
        phaseIn.value=plan.signed?"studio":"raw";
        let preferredPhase=phaseIn.value;
        const viewPhase=h("select.pick",{"aria-label":"Comparison phase display"},
          new Option("DC 180°","dc"),new Option("Return","raw"),new Option("Signed T","signed"));
        viewPhase.value=UI.W.phaseView||UI.kept("loop-phase")||"dc";
        if(!viewPhase.value)viewPhase.value="dc";
        viewPhase.onchange=()=>plot();
        const importedTable=h("div"),results=h("div.sx-readback"),stat=h("div.sx-tm-read");
        const lineLegend=h("div.sx-key"),details=h("div.sx-ref-detail"),danger=h("p.sx-warning",{role:"status"});
        const metricChoice=h("input",{type:"checkbox",checked:!!adjustment,"aria-label":"Use V2 estimate in this comparison"});
        const tag=()=>[metric,plan.ret,plan.drive,level,UI.projectRevision()].join("_");
        const saveRef=out("",()=>csv("_analytical","Hz,"+tag()+"_dB,"+tag()+"_deg",data));
        const status=h("span.sx-file-label","Choose one exported SIMPLIS trace");
        let fileLabel="",focusAt=null,showPin=false,gaps=[],importKind="";
        const focusBar=h("div.sx-focus",{"aria-label":"Unity gain crossings"}),snap=h("div.sx-pin");
        const cursor=h("output.sx-cursor",{"aria-label":"Nearest plotted samples"});
        const ret=plan.ret+"/"+plan.drive;
        const capture=()=>{
          pinnedLoop={ret,refs,desc:[UI.S.design.name,pt(),metric,level,ret,UI.projectRevision()].join(" · ")};
          showPin=true;render();plot();
        };
        function updateTools(){
          const which=(q,label)=>{
            const button=out(label,()=>{
              focusAt=q;updateTools();plot();
              [...focusBar.querySelectorAll("button")].find(b=>b.getAttribute("aria-pressed")==="true")?.focus({preventScroll:true});
            });
            button.setAttribute("aria-pressed",String(focusAt===q));
            if(q===tmi.closest)button.classList.add("closest");
            return button;
          };
          const pinOK=pinnedLoop?.ret===ret&&pinnedLoop.refs.some(r=>r[0]>=lo&&r[0]<=hi);
          if(!pinOK)showPin=false;
          UI.put(focusBar,which(null,"Full sweep"),tmi.rows.map(q=>which(q,
            (q.direction==="falling"?"↓ ":"↑ ")+S(q.f,"Hz",6)+" · "+q.pm.toFixed(2)+"°")),
            focusAt?h("span","Detail · ±5%"):tmi.rows.length>1?h("span",tmi.rows.length+" crossings · select to zoom"):null);
          UI.put(snap,out(pinnedLoop?"Replace snapshot":"Pin Studio trace",capture),
            pinnedLoop?[
              pinOK?out(showPin?"Hide snapshot":"Overlay snapshot",()=>{showPin=!showPin;render();plot()}):null,
              out("Discard snapshot",()=>{pinnedLoop=null;showPin=false;render();plot()}),
              h("span",(pinOK?"":"Different tap or band · ")+pinnedLoop.desc)
            ]:h("span","Keep this reference for comparison after editing. It lasts until you close or reload Studio."));
        }
        const render=()=>{
          saveRef.textContent="Save "+metric+" CSV";
          metricChoice.checked=!!adjustment;
          danger.textContent=stable?"":"The analytical periodic orbit is unstable. A converged POP alone does not establish stability.";
          const gap=trace.narrowest;
          if(gap&&gap.count<4){
            const n=gap.perDecade,choice=[50,200,500,1000].find(value=>value>=n);
            danger.textContent+=(danger.textContent?" ":"")+"The SIMPLIS sweep at "+trace.density+" points/decade puts "+
              (gap.count===0?"no samples":gap.count===1?"one sample":gap.count+" samples")+" between "+S(gap.left,"Hz",6)+" and "+S(gap.right,"Hz",6)+
              ". Studio refines this region. "+(choice?"In SIMPLIS export, set AC points per decade to "+choice+" or higher, then regenerate the sheet.":"Use a focused sweep around this peak.")+
              " Check convergence before comparing margins.";
          }
          UI.put(stat,
            h("div",h("span.dim",metric+" · crossover / PM"),h("b",summary(tmi))),
            h("div",h("span.dim","Bode gain margin · "+metric),h("b",gainAt(gm))),
            h("div",h("span.dim","Voltage loop Tv · crossover / PM"),h("b",summary(tvi))),
            h("div",h("span.dim",adjustment?"Sampled GM · V2 estimate":"Sampled GM · dashboard"),h("b",!stable?"Unstable orbit":sampled===Infinity?"No finite limit found":sampled?.f?gainAt(sampled):"Unavailable")));
          updateTools();
          UI.put(lineLegend,h("span",adjustment?"Studio · V2 estimate":"Studio · "+metric),
            h("span.sx-import-key",{hidden:!samples.length},importKind||"Imported trace"),
            showPin?h("span.sx-snap-key","Snapshot"):null);
          UI.put(details,(tmi.rows.length>1||tvi.rows.length>1)?
            [UI.loopCrossingTable("Injected "+metric,tmi),UI.loopCrossingTable("Voltage loop Tv",tvi)]:null,
            gm&&gm.all.length>1?h("p","The smallest of "+gm.all.length+" Bode gain margins is shown."):null,
            !gm&&s.Nph===1&&hi<=fs*.500001?h("p","A wider sweep may reveal a phase crossover."):null);
        };
        let samples=[],delta=[],oth=[],importedCrossings=null,readId=0;
        const saveDelta=out("Save differences",()=>csv("_difference","Hz,"+metric+"_dB,"+metric+"_deg,import_dB,import_deg,delta_dB,delta_deg",delta));
        saveDelta.disabled=true;
        function plot(){
          const axis=Studio.phaseAxis(viewPhase.value,dc);
          const adjust=([f,g,p])=>[f,g,p+axis.shift];
          const begin=focusAt?Math.max(data[0][0],focusAt.f*.95):data[0][0];
          const end=focusAt?Math.min(data.at(-1)[0],focusAt.f*1.05):data.at(-1)[0];
          const inRange=f=>f>=begin*(1-1e-9)&&f<=end*(1+1e-9);
          const section=rows=>rows.filter(row=>inRange(row[0])).map(adjust);
          const main=section(refs), imported=section(oth), pin=showPin?section(pinnedLoop.refs):[];
          graph.dataset.critical=String(axis.critical);
          graph.dataset.phase=axis.mode;
          const W=Math.min(1000,Math.max(260,graph.clientWidth||880)),H=324,l=W<480?49:65,sw=W-l-(W<480?10:22),height=108;
          const f0=Math.log10(begin),f1=Math.log10(end);
          const xx=f=>l+sw*(Math.log10(f)-f0)/(f1-f0),svg=[];
          const label=(x,y,txt,a="middle")=>svg.push('<text x="'+x+'" y="'+y+'" text-anchor="'+a+'">'+txt+'</text>');
          const line=(x,y,u,v,c="#d5dfe5")=>svg.push('<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="'+c+'"/>');
          for(const k of [1,2]){
            const top=k===1?23:171,values=main.concat(imported,pin).map(q=>q[k]),tick=k===1?(focusAt?3:10):45;
            if(k===2)values.push(axis.critical,axis.mode==="signed"?0:180);
            else values.push(0);
            const min=Math.floor((Math.min(...values)-(k===1?.001:0))/tick)*tick,max=Math.max(min+tick,Math.ceil((Math.max(...values)+(k===1?.001:0))/tick)*tick),yy=v=>top+(max-v)/(max-min)*height;
            const focus=k===1?0:axis.critical;
            const step=tick*Math.ceil((max-min)/(5*tick));
            for(let i=0;i<=5;i++){
              const a=min+step*i;
              if(a>max+.001)break;
              if(min<=focus&&max>=focus&&Math.abs(yy(a)-yy(focus))<14)continue;
              line(l,yy(a),l+sw,yy(a));label(l-8,yy(a)+4,a,"end");
            }
            if(min<=focus&&max>=focus){line(l,yy(focus),l+sw,yy(focus),"#748b9e");label(l-8,yy(focus)+4,focus,"end");}
            let prev=l;
            if(focusAt){
              const n=sw<360?2:sw<600?4:6;
              for(let j=1;j<n;j++){
                const x=l+sw*j/n;
                line(x,top,x,top+height,"#e5ecf3");
                if(k===2)label(x,top+height+22,S(10**(f0+(f1-f0)*j/n),"Hz",5));
              }
            }else for(let d=Math.floor(f0);d<=Math.ceil(f1);d++)for(const factor of [1,2,5]){
              const f=factor*10**d,x=xx(f);
              if(x<=l+.5||x>=l+sw-.5)continue;
              line(x,top,x,top+height,factor===1?"#ccd7e1":"#eff3f7");
              if(k===2&&(factor===1||sw/(f1-f0)>305)&&x-prev>80&&l+sw-x>86){
                label(x,top+height+22,S(f,"Hz",3));prev=x;
              }
            }
            for(const x of [l,l+sw])line(x,top,x,top+height);
            if(k===2){label(l,top+height+22,S(begin,"Hz",5),"start");label(l+sw,top+height+22,S(end,"Hz",5),"end");}
            for(const cross of tmi.rows){
              if(!inRange(cross.f))continue;
              const x=xx(cross.f);
              line(x,top,x,top+height,cross===tmi.closest?"#007469":"#8fb5d9");
              if(k===1)svg.push('<circle cx="'+x+'" cy="'+yy(0)+'" r="4" fill="#00629b"><title>'+cross.direction+" · "+S(cross.f,"Hz",5)+" · PM "+cross.pm.toFixed(2)+'°</title></circle>');
            }
            if(importedCrossings)for(const cross of importedCrossings.rows){
              if(!inRange(cross.f))continue;
              const x=xx(cross.f);
              svg.push('<path d="M'+x+' '+top+'v'+height+'" stroke="#b94716" stroke-dasharray="2 4"/>');
            }
            const phaseTitle=(axis.fallback?"Raw (DC unknown)":axis.mode==="dc"?"Relative":axis.mode==="raw"?"Return":"Signed")+" · critical "+axis.critical+"°";
            label(l,top-8,k===1?"Gain (dB)":phaseTitle,"start");
            if(gm&&valid(gm.f)&&inRange(gm.f)){
              const near=main.reduce((a,b)=>Math.abs(a[0]-gm.f)<Math.abs(b[0]-gm.f)?a:b)[2];
              const mark=k===1?-gm.db:axis.critical+360*Math.round((near-axis.critical)/360);
              svg.push('<circle cx="'+xx(gm.f)+'" cy="'+yy(mark)+'" r="4" fill="#00629b" stroke="white" stroke-width="1.2"><title>Phase crossover, '+gainAt(gm)+'</title></circle>');
            }
            for(const [list,color,dashed] of [[main,"#00629b",""],[pin,"#714fbc","2 4"],[imported,"#b94716","6 4"]])if(list.length){
              const d=list.map((r,i)=>{
                const gap=list===imported&&i&&gaps.some(g=>list[i-1][0]<=g.left*(1+1e-8)&&r[0]>=g.right*(1-1e-8));
                return (i&&!gap?"L":"M")+xx(r[0]).toFixed(2)+","+yy(r[k]).toFixed(2);
              }).join(" ");
              svg.push('<path stroke="'+color+'" stroke-width="2.4" fill="none" '+(dashed?'stroke-dasharray="'+dashed+'"':'')+' d="'+d+'"/>');
              if(list===imported&&list.length<80)for(const r of list)svg.push('<circle cx="'+xx(r[0])+'" cy="'+yy(r[k])+'" r="2.8" fill="'+color+'"/>');
            }
          }
          graph.innerHTML='<svg role="img" aria-label="Analytical loop gain and phase versus frequency" viewBox="0 0 '+W+' '+H+'" style="display:block;width:100%;background:white;font:13px system-ui;fill:#19344c">'+svg.join("")+'<path class="cursorLine" stroke="#52677b" stroke-dasharray="4 3"/></svg>';
          const canvas=graph.querySelector("svg"),mark=canvas.querySelector(".cursorLine");
          const read=f=>{
            const x=xx(f);mark.setAttribute("d","M"+x+" 23v108 M"+x+" 171v108");
            const item=(list,name)=>{
              if(!list.length)return null;
              const q=list.reduce((a,b)=>Math.abs(xx(a[0])-x)<Math.abs(xx(b[0])-x)?a:b);
              return h("span",name+" · "+S(q[0],"Hz",6)+" · "+q[1].toFixed(2)+" dB · "+q[2].toFixed(2)+"°");
            };
            UI.put(cursor,h("b","Nearest samples"),item(main,"Studio"),item(imported,"Import"),item(pin,"Snapshot"));
          };
          graph.onpointermove=graph.onpointerdown=e=>{
            const m=canvas.getScreenCTM();if(!m)return;
            const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()).x;
            if(x>=l&&x<=l+sw)read(10**(f0+(f1-f0)*(x-l)/sw));
          };
          if(focusAt)read(focusAt.f);else cursor.textContent="Move across the plot to read the nearest sample on each trace.";
        }
        const fileInput=h("input",{id:"sx-import",type:"file",accept:".csv,.txt,.tsv,.dat","aria-label":"SIMPLIS loop data"});
        function reset(msg){
          samples=[];delta=[];oth=[];importedCrossings=null;UI.clear(importedTable);
          phaseIn.disabled=false;phaseIn.value=preferredPhase;gaps=[];importKind="";
          fileLabel="";status.title="";status.textContent="Choose one exported SIMPLIS trace";
          UI.clear(results);saveDelta.disabled=true;feedback.textContent=msg;feedback.classList.toggle("error",!!msg);render();plot();
        }
        function compare(){
          if(!samples.length)return;
          try{
            const result=trace.compare(samples,phaseIn.value);
            const {imported:igm,paired,worstDb,worstDeg,skipped,phaseConflict,phaseGap,hidden,partial}=result;
            delta=result.delta;oth=result.overlay;importedCrossings=result.crossings;
            gaps=hidden.slice();
            if(phaseGap){
              const i=oth.findIndex(r=>r[0]===phaseGap);
              if(i>0)gaps.push({left:oth[i-1][0],right:phaseGap});
            }
            status.textContent=fileLabel;status.title=fileLabel;
            if(result.unresolved){
              UI.clear(importedTable);UI.clear(results);saveDelta.disabled=phaseConflict;
              const missing=hidden[0];
              feedback.classList.add("error");
              feedback.textContent=(phaseConflict?"Check the phase convention. All points differ by more than 150°.":
                missing?"More sweep points needed between "+S(missing.left,"Hz",6)+" and "+S(missing.right,"Hz",6)+". The import has no sample between two predicted unity crossings.":
                "More sweep points needed near "+S(phaseGap,"Hz",6)+". Adjacent phase samples differ by more than 150°.")+
                " Imported margins withheld. "+(phaseConflict?"Verify the sign and selected probe.":"Differences apply only to measured frequencies.");
              render();plot();return;
            }
            UI.put(importedTable,importedCrossings.rows.length?UI.loopCrossingTable("Imported trace",importedCrossings):null);
            // Only report differences for unambiguous pairs in the shared frequency range.
            const f0=delta[0][0],f1=delta.at(-1)[0];
            const inBand=tmi.rows.filter(q=>q.f>=f0*(1-1e-9)&&q.f<=f1*(1+1e-9));
            const match=inBand.length===1&&inBand[0].direction==="falling"&&importedCrossings.rows.length===1&&importedCrossings.first;
            const signed=(x,d,suffix)=>((Math.abs(x)<.5*10**(-d)?0:x)>0?"+":"")+(Math.abs(x)<.5*10**(-d)?0:x).toFixed(d).replace("-","−")+suffix;
            const dx=match?signed(100*(match.f/inBand[0].f-1),2,"%")+" / "+signed(match.pm-inBand[0].pm,2,"°"):"No unique pair";
            const dy=paired?signed(paired.difference,4," dB"):"No unique pair";
            const worst=(r,unit)=>Number(r.absolute.toPrecision(4))+unit+" at "+S(r.f,"Hz",4);
            UI.put(results,
              h("div",h("span.dim","Imported crossover / PM"),h("b",summary(importedCrossings))),
              h("div",h("span.dim","Imported Bode gain margin"),h("b",gainAt(igm))),
              h("div",h("span.dim","Δ crossover / PM"),h("b",dx)),
              h("div",h("span.dim","Δ Bode gain margin"),h("b",dy)));
            feedback.classList.toggle("error",partial);
            feedback.textContent=(partial?"Partial sweep. A predicted crossing falls outside this range. ":"")+
              delta.length+" points · peak |Δ| "+worst(worstDb," dB")+" and "+worst(worstDeg,"°")+". "+
              (skipped?skipped+" outside the reference band. ":"")+
              (!match||!paired?"Margin differences require one matching crossing on each trace in their shared band.":"");
            render();
            plot();saveDelta.disabled=false;
          }catch(err){reset(err.message);}
        }
        phaseIn.onchange=()=>{if(!phaseIn.disabled){preferredPhase=phaseIn.value;compare()}};
        fileInput.onclick=()=>{fileInput.value="";};
        fileInput.onchange=async()=>{
          const file=fileInput.files[0];if(!file)return;
          // A second selection supersedes both the result and errors from an earlier read.
          const id=++readId;reset("");
          try{
            const {rows,prediction,fixed,unit}=await StudioTrace.readSweep(file,{...plan,revision:UI.projectRevision()});
            if(id!==readId)return;
            phaseIn.value=fixed||preferredPhase;phaseIn.disabled=!!fixed;
            importKind=prediction?"Studio prediction · "+prediction:"External · "+unit+" · revision unverified";
            samples=rows;fileLabel=file.name+(fixed?" · sign from header":"");compare();
          }catch(err){if(id===readId)reset(err.message);}
        };
        function selectEstimate(enabled){
          const next=solve(enabled?v2:null);
          pop.update(next.s,next.adjustment);
          ({s,metric,probe,adjustment,dc,trace}=next);
          ({fs,lo,hi,valid,tmi,tvi,gm,sampled,stable,data,refs}=trace);
          focusAt=null;
          if(samples.length)compare();
          else{render();plot();}
        }
        metricChoice.onchange=()=>{
          try{
            selectEstimate(metricChoice.checked);
          }catch(err){
            metricChoice.checked=!!adjustment;
            danger.textContent="Could not apply the estimate. "+err.message;
          }
        };
        const close=out("Close",()=>modal.close());
        const context=plan.modelName+"  ·  Port "+plan.prefix+"  ·  V_INJ +"+plan.drive+" −"+plan.ret;
        const band=pt()+"  ·  "+S(fs,"Hz",5)+" switching  ·  "+S(lo,"Hz")+" to "+S(hi,"Hz")+" · "+trace.density+" points/decade";
        const modal=UI.dialog("Loop comparison · "+plan.prefix+" · "+plan.name,
          h("div.sx-context",h("strong","Export "+plan.ratio),h("span",context+"  ·  "+band+"  ·  "+UI.projectRevision())),
          h("p.dim.port-confirm","Verified schematic terminals and probe sign. Studio compares signed "+probe+". "+
            (["chips","built","caps"].includes(level)?"Device models, timing and loading can still differ. ":"")+
            "Confirm the trace came from this sheet. Three numeric columns cannot identify its source."),
          pop.root,
          h("div.sx-io",
            h("label.sx-file.btn.main",h("span","Import trace"),fileInput),
            h("div.sx-file-meta",status,h("span.dim","CSV or text · Hz, dB, degrees")),
            field("Imported phase",phaseIn),saveDelta),
          h("div.sx-legend",lineLegend,field("Plot phase",viewPhase),v2?h("label.sx-est",{title:modelRead.textContent},metricChoice,"Estimate V2 ramp and current gain"):null),
          danger,stat,results,feedback,focusBar,graph,cursor,snap,
          h("div.sx-actions",out("Save comparison .sxsch",()=>UI.save(fname+".sxsch",R.text,"application/octet-stream")),saveRef),
          h("p.dim","A tagged Studio CSV uses signed T. Explicit probe headers set the sign for that file only. For untagged data, select the instrument sign. Plot phase rotates all traces together. A snapshot is a visual reference only and never contributes to the imported margins."),
          importedTable,details,
          h("details",h("summary","Probe polarity, simulation and interpretation"),
            h("p","Verify POP frequency, load and phase currents. The signed comparison ratio is "+probe+". Set Imported phase to match the actual trace. Studio converts raw data to signed T before comparing. Plot phase is independent. DC 180° uses the analytical low-frequency limit as a shared reference for both curves."),
            h("p",divider?"Divider injection leaves droop connected. The analytical model neglects signal current drawn from the power rails. "+(Array.isArray(s.cs.sense)?"Local split-tap loading is included. ":"")+(v2?modelRead.textContent:""):
                "The probe measures the return from VCA to VC. Save comparison .sxsch uses the current simulation circuit, including its loading and reset settings."),
            h("p","Compare Bode gain margins at the marked critical line. Signed T crosses −180° where the raw return crosses 0°. The sampled margin measures the gain increase that destabilizes the periodic orbit. Crossover and signed phase margin are for the first falling crossing. Least indicates minimum angular clearance."),
            h("p","Δ means imported minus analytical. The crossover difference is relative to Studio. Imported crossings use log-frequency interpolation. Differences use the analytical response evaluated at each imported frequency. "+(s.Nph>1?"Alternating cycles are compared below half the clock frequency.":""))));
        modal.classList.add("sx-tm");
        modal.querySelector("h3").append(close);render();plot();
        let graphWidth=graph.clientWidth;
        const observer=new ResizeObserver(()=>{
          if(graph.clientWidth!==graphWidth&&modal.open){graphWidth=graph.clientWidth;plot();}
        });
        observer.observe(graph);
        modal.addEventListener("close",()=>observer.disconnect());
      } catch(err){simWhy.textContent="Cannot compare this operating point. "+err.message;}
    }
    const matched=out("Compare selected loop",compareLoop),showMap=out("Show on schematic",UI.showPortMap);
    matched.classList.add("port-match");
    const linkRead=h("span.port-link",{role:"status"});
    const align=out("Link plot",()=>UI.selectInjection(UI.injectionState().key));
    simWhy.setAttribute("role","status");
    const simCard=h("section.card.noprint.sx-box",{style:"margin-top:1.1rem"},h("h3","SIMPLIS schematic and netlist"),
      h("div.sx-primary",field("Circuit",simPick),simCase,
        h("div.sx-actions",previewBtn,simSheet,simBtn)),simWarning,simWhy,
      h("div.sx-compare",simGuide,h("div.sx-actions",matched,showMap,out("Injection guide",()=>UI.injections(UI.injectionState().key)))),
      h("div.port-sync",linkRead,align),nominal,
      h("div.sx-options",field("Injection point",plane),field("Loop phase",phase),field("AC sweep limit",sweep),field("AC points per decade",density),
        field("Current sensing",sensePick),resetPick?field("Primary circuit",resetPick):null),
      h("div.sx-bank",field("Output capacitors",capsPick),simBank,P.hasBank(kind)?out("Edit bank",editBank):null,["buck","forward1","forward2"].includes(kind)?out("Ceramics",editCeramics):null),
      simNote,simRead,
      h("details",h("summary","Measurement and model notes"),simMode,
        UI.p("Compare uses the active circuit, AC sweep, source and sign. Select the buffered reference for −VCA/VC with discrete capacitors and equivalent reset. Embedded AC measures at the divider. Tᵥ is an analytical design loop only."),
        UI.p("Open the schematic in SIMetrix/SIMPLIS and press F9. A closed-loop run requests POP, an AC sweep and the transient. F11 lists the actual probe ratios. Voltage injection assumes that the driven feedback input presents a high impedance compared with the source at the break."),
        UI.p("The stage trace includes the modulator and inner current loop. An extra sense trace appears when the sensed voltage differs from OUT. The wider AC sweep is for investigating sampled behavior. Interpret phase and stability with the sampled model."),
        UI.p("AC points per decade sets the logarithmic sweep in the netlist and schematic. Increasing it takes longer in SIMPLIS. For a narrow peak, use Compare to check the spacing and repeat with a finer sweep until the results converge. Studio adds analytical samples near resonances and crossings."),
        UI.p("In the two-switch forward and flyback, the explicit pair shares a drive signal and splits the combined switch resistance and diode drops equally. Leakage and stress can differ from the equivalent clamp. Studio calculations keep the original equivalent model. The power transformer and any sense transformer are native Ideal DC Transformers. Magnetizing inductance and its initial current refer to the first primary. R_NUM is the original 1 GΩ numerical shunt. Leakage, copper resistance, burden and reset remain external where specified. The inverting converter uses the output magnitude as its voltage reference."),
        UI.p("The native four-terminal current amplifier replaces a zero-volt reader and its controlled current source at the same terminals. Its gain is in A/A. The existing shunt or burden and filter set the voltage. Shared readers stay separate. Vendor controllers keep their own sense pins."),
        UI.p("The exporter checks connectivity, values and probe ratios by reading its own drawing. POP convergence and the plotted results still require a SIMPLIS run.")));
    m.append(h("section.card.noprint",h("h3","Save and export"),
      h("div.row",h("button.btn.main",{type:"button",text:"Save project",onclick:()=>UI.saveProject()}),
        out(d.fixed?"Release fixed values":"Fix every value",()=>d.fixed?UI.unfix():UI.fix()),csv,ses,self===top?printReport:null),
      h("p.dim","The project keeps the selected input and load. Fix every value to hold the fitted components while requirements change."),
      why,sessionInfo),simCard,
      h("div.cards2", { style: "margin-top:1.1rem" }, h("section.card", h("h3", "Circuit and controller"), pic), h("section.card", h("h3", "Control diagram"), dia), h("section.card", h("h3", "Loop gain at ", at), lg), h("section.card", h("h3", "Checks"), chk), h("section.card", h("h3", "At the corners of line and load"), corn), h("section.card", h("h3", "Worst case"), wc), ...(UI.R.v && UI.R.v.ic ? [h("section.card.long", h("h3", "From the values to the parts"), real), h("section.card.long", h("h3", "List of parts"), stop, bom)] : []), h("section.card.long", h("h3", "Values"), UI.R.v?.ic ? null : bom, parts), h("section.card.long", h("h3", "What to look for in the data sheets"), want)), h("section.card", { style: "margin-top:1.1rem" }, h("h3", "Formula sheet, with your numbers"), form));
    if(UI.stressSummary && UI.R.v) UI.stressSummary(m);
    if(UI.impedanceReport && UI.R.v) UI.impedanceReport(m);
    UI.reportChanges(m);
    const gone=h("p.dim"),crossTable=h("div"),map=new UI.LoopMap(dia),pl=new UI.Plot(lg,{});
    lg.prepend(gone);lg.append(crossTable);
    let sheet=null,drawn=null,lastPlot=null,checkedRevision=null;
    UI.follow(()=>{
      title.textContent=d.name;
      const ready=UI.ready(),revision=UI.projectRevision();
      if(checkedRevision!==revision){simWhy.textContent="";checkedRevision=revision;}
      lead.textContent=K.name+" · "+S(d.spec.Vg1,"V")+" to "+S(d.spec.Vg2,"V")+" in · "+
        (kind==="buckboost"?"−":"")+S(d.spec.Vo,"V")+" / "+S(d.spec.Io,"A")+" out · "+
        "Target "+S(d.spec.Fs,"Hz",4)+" · Fitted "+S(UI.R.v.Fs,"Hz",4)+" per phase · Revision "+revision;
      m.dataset.solvedRevision=ready?revision:"";
      printReport.disabled=!ready;
      pending.hidden=ready;
      pending.style.display=ready?"none":"";
      pending.textContent=ready?"":UI.X?.error&&!UI.Xold?
        "Report incomplete. "+UI.X.error:"Report pending. The active operating point is still being solved. Previous loop results are hidden.";
      sessionInfo.textContent="Python requires pcm_models.py, NumPy and SciPy. MATLAB needs the separate +pcm folder. Both sessions evaluate the line and load corners. "+reduced();
      sessionInfo.style.color=reduced()?"var(--verm2)":"";
      simFill();describe();
      const op = UI.R.op, dk = JSON.stringify([UI.R.v, UI.S.pt, pic.clientWidth]); if (UI.R.v && drawn !== dk) { drawn = dk; pic.innerHTML = UI.controlSvg(kind, UI.R.v, Math.max(300, pic.clientWidth || 440), d.spec); if (op && op.c) { const q = P.loop(kind, UI.R.v, op.c, { comp: op.comp, sense: op.opt.sense, line: op.opt.line, opto: UI.R.v.amp === "opto" }); if (q.name) map.set(q, null, null, true); else { map.key = null; UI.put(dia, h("p.dim", { text: q.why })); } } else { map.key = null; UI.put(dia, h("p.dim", { text: "No operating point at " + S(UI.S.pt.Vg, "V") + " and " + S(UI.S.pt.Io, "A") + "." })); } }
      at.textContent=S(UI.S.pt.Vg,"V")+", "+S(UI.S.pt.Io,"A");
      if(ready){
        gone.style.display="none";
        if(lastPlot!==UI.X){
          UI.loopGain(pl,UI.X,190);
          const info=UI.loopCrossingRows(UI.X.cross);
          // Include intermediate crossings as well as the first and the limiting crossing.
          if(info.rows.length>1&&pl.spec){
            for(const panel of pl.spec.panels)for(const row of info.rows){
              if(!(panel.marks||[]).some(mark=>mark.type==="v"&&Math.abs(mark.x-row.f)<1e-8)){
                panel.marks.push({type:"v",x:row.f,c:row===info.closest?"amber":"blue"});
              }
            }
            pl.draw();
          }
          UI.put(crossTable,info.rows.length>1?UI.loopCrossingTable("Voltage loop Tv",info):null);
          lastPlot=UI.X;
        }
      }else{
        lastPlot=null;pl.none();UI.clear(crossTable);gone.style.display="";gone.textContent=pending.textContent;
      }
      const R = UI.R, v = R.v, point = [R.lo, R.hi, R.op].find(q => q && q.c), none = (R.lo && R.lo.error) || R.err || "there is no operating point";
      csv.disabled = !UI.ready(); ses.forEach(q => { q.disabled = !point; }); const noPoint=!(UI.R.op&&UI.R.op.c); simBtn.disabled=previewBtn.disabled=simSheet.disabled=noPoint||UI.injectionState().blocked; if (noPoint) simWhy.textContent = "No netlist at " + pt() + ": there is no operating point."; else if (/there is no operating point\.$/.test(simWhy.textContent)) simWhy.textContent = ""; why.textContent = [csv.disabled ? UI.X && UI.X.error && !UI.Xold ? "No table of curves at " + S(UI.S.pt.Vg, "V") + " and " + S(UI.S.pt.Io, "A") + ": " + UI.X.error + "." : "The curves are being computed." : "The table holds the curves at " + S(UI.S.pt.Vg, "V") + " and " + S(UI.S.pt.Io, "A") + ".", point ? "" : "No sessions: " + none + "."].filter(Boolean).join(" ");
      UI.put(chk,UI.checkList(UI.checks(),true));
      const dock=UI.currentStepNotice?.();
      if(dock)chk.prepend(h("p.verdict",UI.mark(dock.tripped?"bad":"warn"),h("span",dock.text)));
      if(!v)return;
      const found=UI.worstNow();
      if(!found)UI.put(wc,h("p.dim","No tolerance search has been run at this revision."));
      else {
        const status=found.r.status||"incomplete",complete=status==="complete";
        UI.put(wc,
          h("p.dim",{text:complete?"Search complete.":"Search "+status+". Partial values are excluded from the report."}),
          d.extra.temp?h("p.dim","All parts at the "+d.extra.temp+" temperature limit where specified."):null,
          complete?UI.worstTable(found.r,found.at):null,
          UI.worstSays(found.r).filter(([mark])=>complete||mark!=="ok").map(([mark,text])=>h("p.verdict",UI.mark(mark),h("span",{text}))),
          ...P.unsearched(v).map(t=>h("p.dim",{text:t})));
      }
      wc.append(UI.wcaReport());
      const c = UI.corners && UI.corners.map;
      const incomplete = UI.cornerState==="failed"?"Corner verification failed. "+UI.cornerError: UI.cornerState==="pending"?"Corner verification is in progress. Stress and load-step results are incomplete.":"";
      UI.put(corn, incomplete ? h("p.dim.cs-corner-state",{text:incomplete}) : null, c ? UI.table(["", "D", "First fall", "PM / frequency", "Sampled GM", UI.math("V_c")], c.flat().map(q => q.error ? [S(q.Vg, "V") + ", " + S(q.Io, "A"), { t: UI.esc(q.error), span: 5 }] : [S(q.Vg, "V") + ", " + S(q.Io, "A"), S(q.D, "", 3), S(q.fx, "Hz"), q.stable&&Number.isFinite(q.pm)?S(q.pm, "°")+(q.fpm>0&&Math.abs(q.fpm-q.fx)>1e-5?" at "+S(q.fpm,"Hz"):""):"—", q.stable ? S(q.gm, "dB") : "unstable", S(q.Vc, "V")])) : incomplete?null:h("p.dim", point ? "Being computed with the exact model." : "No operating point: " + none + "."));
      if (v.ic) { UI.put(real, UI.lineTable(v)); UI.put(bom, UI.bomTable(v)); const no = UI.failed().length; UI.put(stop, no ? h("p.verdict", UI.mark("bad"), h("span", { text: (no === 1 ? "One check fails" : no + " checks fail") + ". Do not order these parts yet." })) : null); }
      else UI.put(bom, P.coilBom(v).length ? h("div", h("h4", "Fitted inductors"), UI.bomTable(v)) : null);
      const st = P.steps(kind, v), keys = [...new Set([...st.stage, ...st.current, ...st.voltage].flatMap(s => [...s.keys, ...(s.more || []), ...(s.bank && v.bank ? ["nC", "Cone", "Rone", "C", "Rc"] : [])]).concat(P.fits(v).flatMap(f => f.keys).filter(k => !P.PARTKEYS.includes(k))))].filter(k => has(v[k]) && typeof v[k] === "number");
      UI.put(parts, UI.table(["", "", "value", ""], keys.map(k => [UI.sym(k), { t: UI.esc(P.SYM[k][2]) }, "<b>" + UI.show(k, v[k], 4) + "</b>", has(d.own[k]) ? "yours" : '<span class="dim">recipe</span>'])));
      if (!want.contains(document.activeElement)) {
        const chosen = Object.assign(v.ic ? { controller: v.ic, driver: v.ig, switches: v.iq } : {}, P.capacitorOf(v) ? { outputCapacitor: v.nC + " \u00d7 " + v.bank } : {}), w = UI.wanted(d, R, UI.corners), rate = UI.corners && UI.corners.rate, where = q => " <small>at " + S(q.Vg, "V") + ", " + S(q.Io, "A") + "</small>", cell = (q, u) => "<b>" + S(q[0], u, 3) + "</b><br><small>" + S(q[1], "V") + ", " + S(q[2], "A") + "</small>", lost = rate ? rate.lost.filter(q => !q.skip) : [], back = Object.values(w).some(q => (q.dev || []).some(z => z.back));
        for (const b of P.coilBom(v)) chosen[b.ref === "L" ? "inductor" : "secondStage"] = b.value;
        UI.put(want, h("p.why", "What each part has to bear in this design, over the whole range of input voltage and load: the largest values, without margin, ringing or spikes. The small print says at which input voltage and load each one occurs. Note the parts you choose; they are kept with the design."), rate ? null : h("p.dim", UI.corners || !point ? "The stresses cannot be computed: there is no operating point." : "The stresses are being computed over the whole range."), lost.length ? h("p.verdict", UI.mark("warn"), h("span", { text: "Not in it, because there is no operating point: " + lost.map(q => S(q.Vg, "V") + ", " + S(q.Io, "A")).join("; ") + ". " + lost[0].why[0].toUpperCase() + lost[0].why.slice(1) + "." })) : null,
          Object.keys(w).map(k => h("div", { style: "border-top:1px solid var(--rule2);padding:.45rem 0" }, h("div.row", h("b", UI.SLOTS[k]), h("input.txt.push", { type: "text", placeholder: "part number", maxlength: 80, "aria-label": UI.SLOTS[k] + ", part number", disabled: !!chosen[k], value: chosen[k] || UI.S.design.parts[k] || "", style: "width:11rem", onchange: e => { const x = e.target.value.trim() || null; UI.change(z => { z.parts[k] = x; }, null, true); } })), w[k].rows.length ? h("div.dim", { html: w[k].rows.map(q => UI.esc(q[0]) + " <b style=\"color:var(--ink)\">" + UI.esc(q[1]) + "</b>" + (q[2] ? where(q[2]) : "")).join(" \u00b7 ") }) : null, w[k].dev && w[k].dev.length ? UI.table(["", "blocks", "peak", "rms", "mean"], w[k].dev.map(q => [q.names.join(", "), cell(q.v, "V"), cell(q.peak, "A"), cell(q.rms, "A"), cell(q.mean, "A")]), "fit") : null)), back ? h("p.dim", "The mean current of the synchronous rectifiers flows from source to drain.") : null);
      }
      const key = JSON.stringify(UI.idOf(d)); if (key === sheet) return; sheet = key; const wv = R.w; UI.clear(form); for (const [name, list] of [["Power stage", st.stage], ["Current loop", st.current], ["Voltage loop", st.voltage]]) { const col = h("div.sheet"); form.append(h("h4", { style: "margin-top:1rem" }, name), col); for (const s of list) { const rows = [...s.rows, ...(s.after || [])]; if (!rows.length) continue; col.append(h("div.formula", h("div.row", h("b", s.title), h("span", { html: UI.ref(s.ref) })), h("div.eq", { html: rows.map(r => { try { return '<div style="margin:.3rem 0">' + UI.eq(r, wv) + "</div>"; } catch (e) { return ""; } }).join("") }))); } }
    });
  } });
})();

