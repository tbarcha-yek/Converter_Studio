
/* more.js - the pages behind the plant: voltage loop, line and load, load step, input filter, worst case. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P, PI = Math.PI, S = P.show, head = UI.head;
  const dB = { unit: "dB", say: y => S(y, "dB") }, dg = { unit: "\u00b0", say: y => S(y, "\u00b0") };
  const wait = text => h("p.dim", { text: text || "The exact model is being computed." });

  /* A phase margin as it is read from the phase, and what of it counts: the distance to the nearest odd multiple of 180 degrees. */
  const turnOf = m => 360*Math.round(m/360), away = m => Math.abs(m - turnOf(m));
  /* The crossings of 0 dB in words, and the crossing with the smallest margin. */
  UI.crossings = X => {
    const all = X.cross || [], q = all.length ? all.reduce((m, c) => away(c[1]) < away(m[1]) ? c : m) : null, say = all.map(c => S(c[0], "Hz") + " (" + (c[2] === "down" ? "falling" : "rising") + ", " + S(c[1], "\u00b0") + ")");
    return { all, q, text: say.length > 1 ? say.slice(0, -1).join(", ") + " and " + say[say.length - 1] : say.join("") };
  };
  /* The loop gain as designed, as the sampler sees it, and as an analyzer reads it: for the voltage loop and for the report. */
  UI.loopGain = (plot, X, tall) => {
    const {shift,critical,label}=UI.voltageAxis(X), phase=z=>UI.loopPhase(z,shift);
    const Fs = UI.R.v.Fs, f = X.f, Tv = X.Tv, Ts = X.Ts, a = UI.dB(Tv), b = phase(Tv), c = UI.dB(Ts), e = phase(Ts), a2 = UI.dB(X.Tm), b2 = phase(X.Tm), [lo, hi] = UI.range([a.filter((y, i) => f[i] < 1.6*Fs), c], 0.05, 20), [p0, p1] = UI.range([b.filter((y, i) => f[i] < 1.3*Fs), e, b2.filter((y,i)=>f[i]<1.3*Fs)], 0.03, 45), marks = [{ type: "h", y: 0, c: "gray" }, { type: "v", x: Fs/2, c: "gray", text: "half of F\u209b", dy: 15, an: "start" }];
    if (isFinite(X.fx)) marks.push({ type: "v", x: X.fx, c: "green", text: "f\u2093 = " + S(X.fx, "Hz"), dy: 15, an: "end" }); const m2 = [{ type: "h", y: critical, c: "verm", text: critical+"° critical", an: "start" }, { type: "v", x: Fs/2, c: "gray" }]; 
    const cr = UI.crossings(X), q = cr.q && X.stable ? cr.q : [X.fx, X.pm], other = cr.all.length > 1 && X.stable && Math.abs(q[0]/X.fx - 1) > 1e-6; if (isFinite(X.fx)) m2.push({ type: "v", x: X.fx, c: "green" }, { type: "note", x: q[0], y: critical+0.5*(turnOf(q[1]) + q[1]), dx: 6, text: S(X.stable ? away(q[1]) : q[1], "\u00b0"), c: other ? "amber" : "green" });
    if (other) { m2.push({ type: "v", x: q[0], c: "amber" }); marks.push({ type: "v", x: q[0], c: "amber", text: "smallest margin", dy: 31, an: "start" }); } if (X.fz) m2.push({ type: "v", x: X.fz, c: "verm" }); if (X.fz && isFinite(X.gm)) marks.push({ type: "note", x: X.fz, y: -X.gm/2, dx: -8, an: "end", text: S(X.gm, "dB"), c: "verm" }, { type: "v", x: X.fz, c: "verm" });
    // Include rising and intermediate crossings on both panels.
    for (const [x] of cr.all) for (const panel of [marks, m2]) {
      if (!panel.some(m => m.type === "v" && Math.abs(m.x - x) < 1e-8)) panel.push({type:"v", x, c:"blue"});
    }
    const past = (k, fun) => !tall && UI.was && UI.was.f && UI.was[k] ? [{ x: UI.was.f, y: fun(UI.was[k]), c: "gray", w: 3.4, cls: "ghost", name: "before the last change", id: "was" }] : [];
    plot.set({ alt: "Loop gain of the voltage loop", x: { min: f[0], max: f[f.length - 1], log: true, unit: "Hz", label: "frequency" }, panels: [{ h: tall || 215, y: Object.assign({ min: Math.max(lo, -80), max: Math.max(hi, -60), label: "magnitude", step: 20 }, dB), marks, lines: [...past("Tv", UI.dB), { x: f, y: a, c: "blue", w: 2.4, name: "T\u1d65, as designed", id: "tv" }, { x: f, y: c, c: "verm", w: 2, dash: "8 3", name: "T*, what the sampler sees", id: "ts" }, { x: f, y: a2, c: "gray", w: 1.5, dash: "2 3", name: "T\u2098, what an analyzer reads", id: "tm" }] }, { h: 165, y: Object.assign({ min: Math.min(critical,p0), max: Math.max(shift?180:0,p1), label, step: 90 }, dg), marks: m2, lines: [...past("Tv", phase), { x: f, y: b, c: "blue", w: 2.4, name: "T\u1d65, as designed", id: "tv" }, { x: f, y: e, c: "verm", w: 2, dash: "8 3", name: "T*, what the sampler sees", id: "ts" }, { x: f, y: b2, c: "gray", w: 1.5, dash: "2 3", name: "T\u2098, what an analyzer reads", id: "tm" }] }] });
  };

  // ---------------------------------------------------------------- voltage loop
  UI.pages.push({ id: "voltage", title: "Voltage loop", build(m) {
    const kind = UI.S.design.kind, v0 = UI.R.v || {};
    head(m, "Voltage loop", "The current loop has turned the inductor into a source that the control voltage commands. The error amplifier now has to hold the output voltage: high gain where the load is slow, and little enough gain at half the switching frequency.");
    const left = h("div.left"), A = h("div"), said = h("div"), Z = h("div");
    P.steps(kind, v0).voltage.forEach((s, i) => left.append(UI.step(() => P.steps(kind, UI.R.v).voltage[i] || s, String(i + 1))));
    m.append(h("div.cols", left, h("div.right.stay", h("section.card", h("h3", "Loop gain"), UI.wbButton("Compare injections",()=>UI.injections(),".btn.slim"), UI.point(), h("figure", A, h("figcaption", { html: UI.rich("The curves share the voltage loop’s phase reference. Change it on the Circuit plot. Read phase margin from the marked critical line. The dashboard uses $T_v$ for crossover and phase margin. Its sampled gain margin is the compensator gain increase that causes loss of cycle stability [[sec:fold]]. To check the Bode gain margin measured by SIMPLIS, choose SIMPLIS and compare at the same probe. The two margins can differ near half the clock frequency.") }))), h("section.card", h("h3", "What the loop says"), said),
      h("section.card.d2", h("h3", "What is left of a disturbance after one period"), h("p.why", { html: UI.rich("Each dot is a multiplier of the exact model: one per state of the circuit. Inside the circle everything dies out; a dot on it would mean an oscillation that lives on, on the left side at half the switching frequency.") }), Z))));
    const pa = new UI.Plot(A, { toggle: true });
    UI.follow(() => {
      const X = UI.ready() ? UI.X : null;
      if (!X?.f) {
        UI.put(said, wait(!UI.Xold && UI.X?.error ? "No operating point. " + UI.X.error : null));
        pa.none(); UI.clear(Z); return;
      }
      UI.loopGain(pa, X);
      const R = UI.R, Fs = R.v.Fs, rows = []; if (!X.stable) rows.push(["bad", "**This loop is unstable.** The largest multiplier is " + S(X.radius, "", 3) + ": every period makes a disturbance larger."]); else {
        const cr = UI.crossings(X), many = cr.all.length > 1, tail = X.pm >= 54.5 ? "." : X.pm >= 40 ? ": the output will overshoot after a step." : ": it will ring.";
        if (many) rows.push(["warn", "The loop gain crosses 0 dB " + cr.all.length + " times: at " + cr.text + ". The values above are signed. The least angular clearance to the critical phase sets the margin."]);
        rows.push([X.pm >= 54.5 ? "ok" : X.pm >= 40 ? "warn" : "bad", many ? "The least phase clearance is **" + S(X.pm, "\u00b0") + "**, at " + S(X.fpm, "Hz") + tail : "Crossover at " + S(X.fx, "Hz") + " with **" + S(X.pm, "\u00b0") + "** of phase margin" + tail]);
        rows.push([X.gm >= 9.5 ? "ok" : X.gm >= 6 ? "warn" : "bad", "Gain margin **" + S(X.gm, "dB") + "**: " + (X.gm > 60 ? "no gain makes this loop oscillate that you could build." : "with " + S(Math.pow(10, X.gm/20), "", 3) + " times the gain it would oscillate" + (X.fz ? " at " + S(X.fz, "Hz") + (Math.abs(X.fz/Fs - 0.5) < 0.004 ? ", half the switching frequency." : ".") : "."))]);
      }
      if (R.v.flim > 0 && isFinite(R.v.flim)) { const slower = R.v.two && has(R.v.yrz), fx = slower ? R.v.fxE : R.v.fx; rows.push([fx <= R.v.flim ? "ok" : "warn", "The rule allows " + S(R.v.flim, "Hz") + ", " + (slower ? "and " + S(fx, "Hz") + " is to be expected with the second stage." : "you ask for " + S(fx, "Hz") + ".")]); }
      UI.put(said, h("ul.checks", rows.map(q => h("li", UI.mark(q[0]), h("div", { html: UI.rich(q[1]) })))),
        X.cross?.length > 1 ? UI.loopCrossingTable("Voltage loop Tv", UI.loopCrossingRows(X.cross)) : null);
      const w = Math.min(300, Z.clientWidth || 300), r = w/2 - 16, C = w/2, u = X.mult; Z.innerHTML = '<svg width="' + w + '" height="' + w + '" viewBox="0 0 ' + w + " " + w + '" class="circle" role="img" aria-label="Multipliers in the unit circle"><circle cx="' + C + '" cy="' + C + '" r="' + r + '" fill="var(--bggreen)" stroke="var(--rule)" stroke-width="1.5"/><path d="M0 ' + C + "H" + w + "M" + C + " 0V" + w + '" stroke="var(--rule)"/>' + u.map(z => { const k = Math.min(1.12, Math.hypot(z[0], z[1])), g = Math.atan2(z[1], z[0]), out = Math.hypot(z[0], z[1]) >= 1; return '<circle cx="' + (C + r*k*Math.cos(g)).toFixed(1) + '" cy="' + (C - r*k*Math.sin(g)).toFixed(1) + '" r="5" fill="var(--' + (out ? "verm" : "blue") + ')" stroke="var(--paper)" stroke-width="1.5"/>'; }).join("") + '</svg><p class="dim">Largest: ' + S(X.radius, "", 4) + (X.radius < 1 && X.radius > 0 ? ". It needs " + S(Math.log(0.1)/Math.log(X.radius), "", 2) + " periods to fall to a tenth." : "") + "</p>";
    });
  } });

  // ---------------------------------------------------------------- line and load
  const MAPQ = { pm: ["Phase margin", "\u00b0", x => x >= 60 ? 3 : x >= 54.5 ? 2 : x >= 40 ? 1 : 0], gm: ["Gain margin", "dB", x => x >= 12 ? 3 : x >= 9.5 ? 2 : x >= 6 ? 1 : 0], fx: ["Crossover", "Hz", null], zpk: ["Peak output impedance", "\u03a9", null], D: ["Duty cycle", "", null], Vc: ["Control voltage", "V", null] };
  UI.pages.push({ id: "map", title: "Line and load", build(m) {
    const kind = UI.S.design.kind; let q = "pm", rows = null, of = null, busy = null;
    head(m, "Over line and load", "A design is made at one operating point and has to work at all of them. This is the exact model over the whole range. Tap a field to take its operating point to all pages.");
    const tab = h("div"), A = h("div"), B = h("div"), say = h("p.why");
    m.append(h("section.card", h("div.row", UI.seg("Quantity", Object.keys(MAPQ).map(k => [k, MAPQ[k][0]]), () => q, k => { q = k; UI.live.forEach(f => f()); })), say, tab), h("div.cards2", { style: "margin-top:1.1rem" }, UI.fig(null, "Output impedance with the loop closed", A, "Multiply it by a change of the load current, and you have the change of the output voltage, at every frequency."), UI.fig(null, "Input voltage to output, with the loop closed", B, "What is left at the output of a ripple or a hum on the input.")), h("div", { style: "margin-top:.6rem" }, UI.point()));
    const pa = new UI.Plot(A), pb = new UI.Plot(B);
    UI.follow(() => {
      const R = UI.R, v = R.v; if (!v) return; const key = JSON.stringify(UI.idOf(UI.S.design));
      const Vs = v.Vg1 === v.Vg2 ? [v.Vg1] : P.linspace(v.Vg1, v.Vg2, 4).map(x => P.sig(x, 3)), lo = Math.min(v.Iom || v.Io/100, v.Io), Is = lo === v.Io ? [v.Io] : P.logspace(lo, v.Io, 5).map(x => P.sig(x, 2)); Is[Is.length - 1] = v.Io; Vs[Vs.length - 1] = v.Vg2;
      if (of !== key) { of = key; rows = null; clearTimeout(busy); busy = setTimeout(async () => { if (!tab.isConnected || of !== key) return; try { const r = await UI.run("map", { kind, v, Vgs: Vs, Ios: Is }, "long"); if (of === key && tab.isConnected) { rows = r; paint(); } } catch (e) { if (of === key && e.message !== "replaced") say.textContent = e.message; } }, 350); }
      const [name, unit, grade] = MAPQ[q];
      const paint = () => {
        const [nm, un, gr] = MAPQ[q]; say.innerHTML = UI.rich({ pm: "60\u00b0 is a calm answer, 45\u00b0 overshoots, below 30\u00b0 it rings. Green begins at 54.5\u00b0, yellow at 40\u00b0. Each margin is paired with its own frequency. For multiple crossings the least angular clearance is shown.", gm: "How much the gain may grow before the loop oscillates. 10 dB is the aim of the recipes. Green begins at 9.5 dB, yellow at 6 dB.", fx: "How fast the loop is. It moves with the load where the load is a part of the plant.", zpk: "Estimated peak of closed-loop output impedance from fs/5000 to just below fs/2. The search refines resonances and evaluates both band edges.", D: "It has to stay below the limit of the controller, with room for a load step.", Vc: "The command for the peak current. It has to fit into the range of the controller." }[q]);
        const pt = UI.S.pt, held = [...tab.querySelectorAll("button")].indexOf(document.activeElement); UI.put(tab, h("div.scroll", h("table.map", h("thead", h("tr", h("th", "Load"), Vs.map(x => h("th", { style: "text-align:center", text: S(x, "V") })))), h("tbody", Is.map((I, j) => h("tr", h("td", { style: "text-align:left;cursor:default", text: S(I, "A") }), Vs.map((V, i) => {
          const z = rows && rows[i] && rows[i][j], here = Math.abs(V - pt.Vg) < 1e-6*V + 0.02*(v.Vg2 - v.Vg1) && Math.abs(I - pt.Io) < 0.03*I; if (!z) return h("td", "\u2026"); const bad = z.error || z.stable === false, said = z.skip ? "the converter skips pulses" : z.error ? "no operating point" : z.stable === false && gr ? "the loop is unstable" : nm.toLowerCase() + " " + S(z[q], un, 3);
          const at = q === "pm" ? z.fpm : q === "gm" ? z.fz : null;
          const frequency = !bad && at > 0 && Number.isFinite(at) ? "at " + S(at, "Hz") : "";
          return h("td" + (z.skip ? ".g1" : bad ? ".g0" : gr ? ".g" + gr(z[q]) : "") + (here ? ".here" : ""), h("button", { type: "button", "aria-pressed": String(here), "aria-label": S(V, "V") + ", " + S(I, "A") + ": " + said + (frequency ? " " + frequency : ""), title: z.error || null, onclick: () => UI.look({ Vg: V, Io: I }) }, h("b", bad && (gr || z.error) ? (z.skip ? "skips" : z.error ? "no point" : "unstable") : S(z[q], un, 3)), h("small", z.skip ? "pulses" : z.error ? "" : frequency || (z.ccm === false ? "discontinuous" : "\u2009"))));
        }))))))); if (held >= 0) { const b = tab.querySelectorAll("button")[held]; if (b) b.focus({ preventScroll: true }); }
      };
      void name; void unit; void grade; paint();
      const X = UI.ready() ? UI.X : null;
      if (!X?.f || !R.op?.c) { pa.none(); pb.none(); return; }
      const f = X.f, c = R.op.c, comp = R.op.comp, hand = P.handless(c) ? null : f.map(x => P.closedHand(c, comp, R.op.opt.sense, P.jw(x), R.op.opt.line)), xax = { min: f[0], max: f[f.length - 1], log: true, unit: "Hz", label: "frequency" };
      const z1 = UI.dB(X.ZoC).map(y => Math.pow(10, y/20)), z0 = UI.dB(X.Zo).map(y => Math.pow(10, y/20)), z2 = hand ? UI.dB(UI.cplx(hand.map(q2 => q2[0]))).map(y => Math.pow(10, y/20)) : null, all = [z1, z0].map(y => y.filter((_, i) => f[i] < UI.R.v.Fs/2)), a = Math.min(...all.flat()), b = Math.max(...all.flat());
      pa.set({ alt: "Closed-loop output impedance", x: xax, panels: [{ h: 200, y: { min: Math.pow(10, Math.floor(Math.log10(a))), max: Math.pow(10, Math.ceil(Math.log10(b))), log: true, unit: "\u03a9" }, marks: [{ type: "v", x: UI.R.v.Fs/2, c: "gray" }], lines: [{ x: f, y: z1, c: "blue", w: 2.4, name: "loop closed, exact" }].concat(z2 ? [{ x: f, y: z2, c: "purple", w: 1.7, dash: "7 3", name: "loop closed, pocket model" }] : [], [{ x: f, y: z0, c: "gray", w: 1.5, dash: "2 3", name: "loop open" }]) }] });
      const g1 = UI.dB(X.GvgC), g0 = UI.dB(X.Gvg), g2 = hand ? UI.dB(UI.cplx(hand.map(q2 => q2[1]))) : null, some = [g1, g0].filter(y => Math.max(...y.filter(isFinite)) > -200), [l2, h2] = UI.range((some.length ? some : [[-120, 0]]).map(y => y.filter(x => x > -160)), 0.05, 20);
      pb.set({ alt: "Closed-loop line response", x: xax, panels: [{ h: 200, y: Object.assign({ min: l2, max: h2, step: 20 }, dB), marks: [{ type: "v", x: UI.R.v.Fs/2, c: "gray" }], lines: [{ x: f, y: g1, c: "blue", w: 2.4, name: "loop closed, exact" }].concat(g2 ? [{ x: f, y: g2, c: "purple", w: 1.7, dash: "7 3", name: "loop closed, pocket model" }] : [], [{ x: f, y: g0, c: "gray", w: 1.5, dash: "2 3", name: "loop open" }]) }] });
    });
  } });

  // ---------------------------------------------------------------- load step
  UI.pages.push({ id: "step", title: "Load step", build(m) {
    const kind = UI.S.design.kind, K = P.KIND[kind], v0 = UI.R.v || {}, plain0 = { mode: "up", edge: "late", rate: null, lim: null, dVg: null }, J = () => Object.assign({}, plain0, UI.S.design.extra.step);
    /* The settings of this page belong to the design, and are saved with it: another design has its own. */
    const keep = (k, x) => UI.change(d => { const s = Object.assign({}, d.extra.step); if (x === plain0[k]) delete s[k]; else s[k] = x; if (Object.keys(s).length) d.extra.step = s; else delete d.extra.step; }, "step:" + k, true);
    head(m, "Load step", "The switching simulation follows every period of the converter with its loop closed. Beside it stand the linear models. Where they part, a limit has been reached that no linear model knows: the duty cycle at its end, or a control voltage at the current limit.");
    const A = h("div"), said = h("div"), slow = h("span", " Shaded: while the load changes."), prog = h("div.bar2", h("i")), v = () => UI.R.v, dIo = () => Math.min(UI.S.design.spec.dI, v().Io);
    const N = (label, unit, k, get, o) => UI.number(Object.assign({ unit, label, get, set: x => keep(k, x), clear: () => keep(k, null), check: x => x > 0 && isFinite(x) ? null : "Has to be above zero." }, o || {}));
    const chipOf = () => P.LIBRARY.controller[UI.limits().name] || null, auto = () => P.sig(UI.limits().high, chipOf() ? 3 : 2), jump = () => P.sig(0.3*(v().Vg2 - v().Vg1) || 0.1*v().Vg1, 2);
    const edge = h("div", { style: "margin-top:.7rem" }, h("div.dim", "The load jumps"), UI.seg("The load jumps", [["late", "just after the turn-off"], ["clock", "with the clock"]], () => J().edge, k => keep("edge", k)), h("p.why", { html: UI.rich("Just after the turn-off the converter cannot answer before the next clock. That is the worst instant, or within about one percent of it: the ripple decides about the rest. [[sec:fw_head]]") })); UI.follow(() => { edge.style.display = J().mode === "line" ? "none" : ""; });
    const result = h("section.card", { style: "order:3" }, h("h3", "Result"), prog, said), plain = h("div.d1only", { style: "order:4" }, UI.box("plain", "At the first instant the inductor cannot help: its current needs time. The capacitor gives the whole step, and its voltage falls. Then the loop raises the control voltage, the inductor current climbs above the load, and the capacitor is filled again."));
    m.append(h("div.cols.mix", h("div.left", h("section.card", { style: "order:1" }, h("h3", "What happens"), UI.seg("Event", [["up", "Load up"], ["down", "Load off"], ["line", "Input voltage jumps"]], () => J().mode, k => keep("mode", k)), edge, h("div.fields", { style: "margin-top:.6rem" }, UI.specField("dI"), N("Slope of the load step (empty: " + (v().tI > 0 ? "within " + S(v().tI, "s") : "at once") + ")", "A/s", "rate", () => has(J().rate) ? J().rate : v().tI > 0 ? dIo()/v().tI : undefined, { own: () => has(J().rate), auto: () => v().tI > 0 ? dIo()/v().tI : null }), N("Jump of the input voltage", "V", "dVg", () => has(J().dVg) ? J().dVg : jump(), { own: () => has(J().dVg), auto: jump }), N(v0.ic || UI.S.design.extra.limits ? "Largest control voltage, at COMP" : "Control voltage at the current limit", "V", "lim", () => has(J().lim) ? J().lim : auto(), { own: () => has(J().lim), auto })), UI.point()), result, plain),
      h("div.right.stay", h("section.card", { style: "order:2" }, h("h3", "What the output does"), h("figure", A, h("figcaption", { html: UI.rich("Blue: the switching simulation, with its ripple. Dashed: the answer of the exact linear model, and of the pocket model, without ripple.") }, slow))))));
    const p = new UI.Plot(A, { toggle: true }), MOST = 6000; let of = null, r = null, old = null, timer = null;
    UI.follow(() => {
      if (UI.Xold) {
        clearTimeout(timer); of = null; prog.firstChild.style.width = 0;
        p.none(); UI.put(said, wait()); return;
      }
      const R = UI.R, q = R.v, j = J(); if (!q || !R.op || !R.op.c) { clearTimeout(timer); of = r = null; p.none(); UI.put(said, wait("No operating point.")); return; } const pt = UI.S.pt, dI = dIo(), least = Math.max(1e-3*q.Io, Math.min(q.Iom, q.Io - dI)), low = pt.Io - dI >= least ? pt.Io - dI : Math.max(least, Math.min(pt.Io, q.Io - dI)), top = j.mode === "line" ? pt.Io : Math.min(low + dI, Math.max(q.Io, pt.Io)), from = j.mode === "down" ? top : j.mode === "up" ? low : top, to = j.mode === "down" ? low : top, fx = UI.X && UI.X.fx > 0 ? UI.X.fx : q.fx, lims = UI.limits(), high = has(j.lim) ? j.lim : auto(), dVg = j.mode === "line" ? (has(j.dVg) ? j.dVg : jump()) : null, rate = dVg ? null : j.rate,
        cycles = Math.min(MOST, Math.round(Math.min(700, Math.max(70, 9*q.Fs/(2*PI*fx)*2.2))) + (rate ? Math.ceil(Math.abs(to - from)/rate*q.Fs) : 0)), at = j.mode === "line" ? { Vg: Math.min(pt.Vg, q.Vg2 - Math.min(dVg, q.Vg2 - q.Vg1)), Io: pt.Io } : { Vg: pt.Vg, Io: Math.max(from, to) };
      const job = { kind, v: q, pt: at, from, to, rate, cycles, most: MOST, high, peak: lims.peak, count: lims.count, dVg, late: !dVg && j.edge !== "clock" }, key = JSON.stringify(job), own = { rate: has(rate), lim: has(j.lim) };
      if (key === of) return;
      of = key; clearTimeout(timer); prog.firstChild.style.width = "8%";
      p.none(); UI.put(said, wait("Computing the switching transient…"));
      const current = () => of === key && A.isConnected;
      timer = setTimeout(async () => {
        if (!current()) return;
        try {
          const z = await UI.run("step", job, "long", x => { if (current() && x) prog.firstChild.style.width = 100*x + "%"; });
          if (!current()) return;
          old = r && r.job.from === job.from && r.job.to === job.to && r.job.dVg === job.dVg && r.job.pt.Vg === job.pt.Vg && r.job.late === job.late && r.job.rate === job.rate ? r : null;
          r = Object.assign(z, { job, own }); draw();
        } catch (e) {
          if (current()) { r = null; p.none(); UI.put(said, wait(e.message === "replaced" ? "Simulation stopped." : "The simulation could not start. " + e.message)); }
        } finally { if (current()) prog.firstChild.style.width = 0; }
      }, 250);
    });
    const draw = () => {
      if (!r) return; const q = UI.R.v, line = !!r.job.dVg, t1 = r.t[r.t.length - 1], [lo, hi] = UI.range([r.vo, r.linear.exact || [], old ? old.vo : []], 0.06), [a, b] = UI.range([r.iL], 0.06), [d, e] = UI.range([r.vc], 0.08), lines = (old ? [{ x: old.t, y: old.vo, c: "gray", w: 1.2, cls: "ghost", name: "before the last change" }] : []).concat([{ x: r.t, y: r.vo, c: "blue", w: 1.3, name: "switching simulation" }]); if (r.linear.exact) lines.push({ x: r.tl, y: r.linear.exact, c: "verm", w: 2, dash: "8 3", name: "exact model, linear" }); if (r.linear.pocket) lines.push({ x: r.tl, y: r.linear.pocket, c: "purple", w: 1.8, dash: "2 3", name: "pocket model" });
      const dV = UI.S.design.spec.dV, up = r.job.to > r.job.from, marks = line ? [] : [{ type: "h", y: r.Vref + (up ? -1 : 1)*dV, c: "verm", text: "allowed: " + S(dV, "V"), an: "end" }].concat(r.ramp ? [{ type: "area", x0: 0, x1: Math.min(r.ramp, t1), c: "gray" }] : []), y0 = line ? lo : Math.min(lo, r.Vref - (up ? 1.12*dV : 0)), y1 = line ? hi : Math.max(hi, r.Vref + (up ? 0 : 1.12*dV));
      p.set({ alt: "Answer to the step", x: { min: r.t[0], max: t1, unit: "s", label: "time after the step" }, panels: [{ h: 230, y: { min: y0, max: y1, unit: "V", label: "output voltage", fmt: x => P.plain(Number(x.toPrecision(5)), 5) }, lines, marks }, { h: 110, y: { min: Math.min(a, 0), max: b, unit: "A", label: K.fly ? "magnetizing current" : "inductor current" }, lines: [{ x: r.t, y: r.iL, c: "green", w: 1.1, name: K.fly ? "magnetizing current" : "inductor current" }] }, { h: 92, y: { min: d, max: r.job.peak ? e : Math.max(e, 1.03*r.job.high), unit: "V", label: "control voltage" }, lines: [{ x: r.t, y: r.vc, c: "black", w: 1.3, name: "control voltage" }], marks: r.job.peak && r.job.high > e ? [] : [{ type: "h", y: r.job.high, c: "gray", text: r.job.peak ? "the most that COMP gives" : "current limit", an: "end" }] }] });
      const dI = Math.abs(r.job.to - r.job.from), fx = UI.X && UI.X.fx || q.fx, C = q.two ? q.C*q.CtC : q.C, w = 2*PI*fx, hand = dI*Math.hypot(1/(w*C), q.two ? q.Rcf : q.Rc) + r.ripple/2, dip = up ? r.dip : r.over, rows = [line ? ["The input voltage jumps", S(r.job.pt.Vg, "V") + "\u00a0\u2192\u00a0" + S(r.job.pt.Vg + r.job.dVg, "V")] : ["The load at " + S(r.job.pt.Vg, "V"), S(r.job.from, "A") + "\u00a0\u2192\u00a0" + S(r.job.to, "A")]];
      if (line) rows.push(["Lowest point below the average", S(r.dip, "V")], ["Highest point above it", S(r.over, "V")]); else { rows.push([up ? "Dip in the simulation, ripple included" : "Rise in the simulation, ripple included", S(dip, "V")], ["Allowed", S(dV, "V")]); if (kind !== "flybuck" && !r.ramp) rows.push(["Estimate by hand: " + UI.math(q.two ? "\\Delta I\\sqrt{1/(2\\pi f_xC_{tot})^2+R_{cf}^2}+\\tfrac12\\Delta V_o" : "\\Delta I\\sqrt{1/(2\\pi f_xC)^2+R_c^2}+\\tfrac12\\Delta V_o"), S(hand, "V")]); rows.push([r.ramp ? "The change begins" : "The load jumps", r.job.late ? "just after the turn-off" : "with the clock"], ["Slope of the load", r.ramp ? S(r.job.rate, "A/s") + ", set by you: it takes " + S(r.ramp, "s") : "at once"]); }
      rows.push(["Control voltage, at most", S(r.job.high, "V") + (r.own.lim ? ", set by you" : r.job.peak ? ", the most that the amplifier gives" : "")]);
      const chip = r.job.peak ? chipOf() : null, atPins = x => x*q.Ri/chip.gain[1]; if (has(r.ip)) rows.push([(r.N > 1 ? "Largest peak of a phase" : "Largest peak of the inductor current"), S(r.ip, "A") + (chip ? ", " + S(atPins(r.ip), "V") + " at the ISEN pins" : "")], ["Lowest current of " + (r.N > 1 ? "a phase" : "the inductor"), S(r.im, "A") + (chip && r.im < 0 ? ", " + S(atPins(r.im), "V") + " at the ISEN pins" : "")]);
      const inside = dip <= dV, ok = line ? "info" : inside ? r.whole ? "ok" : "warn" : dip < 1.25*dV ? "warn" : "bad", notes = (r.notes || []); const text = [];
      if (r.tripped) text.push(["bad", "Switching stopped " + S(r.stop,"s") + " after the step. The trace and extrema end at shutdown. No transient pass can be established."]);
      if (!r.tripped && !line && !r.whole) text.push(["warn", "This run is not complete: it ends " + S(r.time, "s") + " after the start of the change, " + (r.time < r.ramp ? "and the load needs " + S(r.ramp, "s") + " to change. " : "and the output is still moving away. ") + (inside ? "The largest deviation may still come, so it decides nothing." + (r.time < r.ramp ? " A steeper slope makes the run short enough." : "") : "The limit is broken all the same.")]);
      if (!r.tripped && !line && (!inside || r.whole)) text.push([ok, inside ? "The output stays inside its limit." : (up ? "Deeper" : "Higher") + " than allowed by " + S(dip - dV, "V") + ". " + (up && notes.includes("duty") ? "More headroom, or more capacitance." : up && notes.includes("limit") ? "A higher current limit, or more capacitance." : "More capacitance, or a faster loop.")]);
      if (chip) {
        const y = atPins(r.ip), a = chip.vlim[0], back = -atPins(r.im); text.push(r.stop > 0 ? ["bad", "The current limit ends pulses, and after " + S(r.stop, "s") + " it has done so in " + chip.hiccup + ". Restart behavior is outside this model."] : r.limits > 0 ? ["warn", "The current limit has ended " + (r.limits === 1 ? "one pulse" : r.limits + " pulses") + ", too few for the chip to stop."] : y <= a ? ["ok", "The current limit, " + S(a, "V") + " at the least, is not touched."] : ["warn", "The peak may touch the current limit, which begins between " + S(a, "V") + " and " + S(chip.vlim[2], "V") + ". Here it begins at " + S(chip.vlim[1], "V") + ". Reached in " + chip.hiccup + ", it stops the converter."]);
        if (back > chip.vnoc[0]) text.push([back > chip.vnoc[1] ? "bad" : "warn", "The current of a phase runs backwards so far that the chip may stop: between " + S(-chip.vnoc[0], "V") + " and " + S(-chip.vnoc[2], "V") + " at the pins it does so at once. The simulation goes on all the same."]);
      }
      if (notes.includes("limit")) text.push(["info", r.job.peak ? "The amplifier reached the most that it can give at COMP for a while." : "The control voltage reached the current limit for a while."]); if (notes.includes("duty")) text.push(["info", "The duty cycle ran into its limit: the inductor set the dip, not the loop."]); if (notes.includes("skip")) text.push(["info", "Pulses were skipped: the command fell below what the shortest on-time delivers."]);
      slow.style.display = r.ramp ? "" : "none"; said.classList.remove("stale"); UI.put(said, UI.table(["", ""], rows, "facts"), h("ul.checks", text.map(z => h("li", UI.mark(z[0]), h("div", { html: UI.rich(z[1]) })))));
    };
  } });

  // ---------------------------------------------------------------- input filter
  UI.pages.push({ id: "filter", title: "Input filter", optional: true, build(m) {
    const kind = UI.S.design.kind, own = () => (UI.S.design.extra.filter || {}), F = () => P.filterOf(kind, UI.R, own());
    head(m, "Input filter", "A regulated converter takes less current when its input voltage rises: to a filter it looks like a negative resistance. A filter that is quiet alone can oscillate with the converter behind it. Damping prevents that, and the recipe finds it.");
    const A = h("div"), res = h("div"), set = (k, x) => UI.change(d => { d.extra.filter = Object.assign({}, own()); if (x === null) delete d.extra.filter[k]; else d.extra.filter[k] = x; UI.trackManual(d, [k], "filter"); }, "filter:" + k);
    const fld = (key, label) => { const s = P.SYM[key]; return UI.number({ unit: s[1], label: label || s[2], sym: UI.sym(key), get: () => { const f = F(); return f ? f.v[key] : NaN; }, set: x => set(key, x), own: () => has(own()[key]), auto: () => { const f = F(); return f ? f.auto[key] : null; }, clear: () => set(key, null), check: x => P.refuse(key, x) }); };
    const eq = rows => { const box = h("div.eq"); UI.follow(() => { const f = F(); if (!f) return; box.innerHTML = rows().map(r => UI.eq(r, f.v)).join('<div style="height:.5rem"></div>'); }); return box; }, R = (l, t, o) => Object.assign({ l, t }, o || {});
    m.append(h("div.cols", h("div.left",
      h("section.card", h("h3", h("span.no", "1"), "Negative resistance", h("span", { html: UI.ref("sec:if_power") })), h("p.why", { html: UI.rich("The converter keeps its output power, whatever the input voltage. So the input current falls as the voltage rises. The lowest input voltage and the largest power make the smallest, and worst, resistance.") }), eq(() => [R("Rin", "\\frac{{Vg1}^2}{{Pmax}}")]), h("div.fields", fld("Pmax"))),
      h("section.card", h("h3", h("span.no", "2"), "Input capacitor", h("span", { html: UI.ref("sec:if_recipe") })), h("p.why", { html: UI.rich(kind === "boost" ? "The input current of a boost converter only has the ripple of its inductor, so a small capacitor does." : "The converter takes its current in pulses. The capacitor next to the switch has to deliver them, and its voltage sags meanwhile.") }), eq(() => [kind === "boost" ? R("Cg", "\\frac{{Ipu}}{8*{Fpu}*{dVg}}", { rel: "\\ge", u: "F" }) : R("Cg", "\\frac{{Ipu}*{Dpu}*(1-{Dpu})}{{Fpu}*{dVg}}", { rel: "\\ge" })]), h("div.fields", fld("dVg"), fld("Cg"), fld("Rcg"))),
      h("section.card", h("h3", h("span.no", "3"), "Filter inductor", h("span", { html: UI.ref("sec:if_recipe") })), h("p.why", { html: UI.rich("How much current of the switching frequency may the bus see? That gives the attenuation, the corner frequency and the inductor.") }), eq(() => [R("a1", "\\frac{{Ibus}}{{I1}}"), R("fg0", "{Fpu}*\\sqrt{\\frac{{a1}}{1+{a1}}}", { rel: F().v.fg0 >= 0.199*F().v.Fs ? "\\le" : "=" }), R("Lg", "\\frac{1}{(2*\\pi*{fg0})^2*{Cg}}", { rel: "\\ge" })]), h("div.fields", fld("Ibus"), fld("Lg"), fld("RLg"))),
      h("section.card", h("h3", h("span.no", "4"), "Damping", h("span", { html: UI.ref("sec:if_damp") })), h("p.why", { html: UI.rich("Without damping the peak of the filter is $Z_g^2/(R_{Lg}+R_{cg})$. It has to stay below the negative resistance, and a third of it is a good aim. A resistor with a capacitor beside the input capacitor does it. Count the inductance of the cable, and of the networks in an emission test, with the filter.") }), eq(() => [R("Zg", "\\sqrt{\\frac{{Lg}}{{Cg}}}"), R("Zpk", "\\frac{{Zg}^2}{{RLg}+{Rcg}}", { note: "without damping" }), R("Zw", "\\frac{{Rin}}{3}", { note: "wanted" }), R("nd", null, { note: "times the input capacitor, for the worse of both cases" })]), h("div.fields", fld("Lbus"), fld("Cdg"), fld("Rdg")), h("div.row", { style: "margin-top:.6rem" }, h("span.dim", "Try it:"), h("button.btn.slim", { type: "button", text: "Far too little damping capacitance", onclick: () => set("Cdg", F().v.Cg/10) }), h("button.btn.slim", { type: "button", text: "No inductance ahead", onclick: () => set("Lbus", 0) })))),
      h("div.right.stay", h("section.card", h("h3", "Filter against converter"), h("figure", A, h("figcaption", { html: UI.rich("Where the filter's impedance passes above the converter's input impedance, both can oscillate together. Lowest input voltage, full load.") }))), h("section.card", h("h3", "Both together, by the exact model"), res))));
    const p = new UI.Plot(A, { toggle: true }); let of = null, r = null, timer = null;
    UI.follow(() => {
      const f = F(), v = UI.R.v; if (!f || !UI.R.lo.c) { clearTimeout(timer); of = r = null; p.none(); UI.put(res, wait(UI.R.lo && UI.R.lo.error ? "No operating point at " + S(v.Vg1, "V") + ": " + UI.R.lo.error : "No operating point.")); return; } const q = f.v, job = { kind, v, pt: { Vg: v.Vg1, Io: v.Io }, filter: { L: q.Lg, C: q.Cg, RL: q.RLg, Rc: q.Rcg, Cd: q.Cdg, Rd: q.Rdg, Lbus: q.Lbus } }, key = JSON.stringify(job);
      if (key === of) return;
      of = key; clearTimeout(timer); p.none();
      UI.put(res, wait("Converter and filter are being computed together. This takes a few seconds."));
      const current = () => of === key && A.isConnected;
      timer = setTimeout(async () => {
        if (!current()) return;
        try {
          const z = await UI.run("filter", job, "long");
          if (current()) { r = z; draw(q); }
        } catch (e) {
          if (current()) { r = null; p.none(); UI.put(res, wait(e.message === "replaced" ? "Analysis stopped." : "Filter unavailable. " + e.message)); }
        }
      }, 400);
    });
    const draw = q => {
      const f = r.f, mag = z => Array.from(z.re, (x, i) => Math.hypot(x, z.im[i])), name = x => (x.name === "bus" ? S(x.Lb, "H") + " ahead" : "Stiff source") + (x.damp ? ", damped" : ", no damping"), lines = [{ x: f, y: mag(r.Zin), c: "blue", w: 2.5, name: "converter's input impedance" }]; r.rows.forEach(x => lines.push({ x: f, y: mag(x.Zs), c: x.name === "bus" ? "verm" : "green", w: x.damp ? 2 : 1.4, dash: x.damp ? (x.name === "bus" ? "9 3" : "5 3") : "2 3", name: name(x) }));
      const ys = lines.map(z => z.y), lo = Math.min(...ys.slice(1).map(y => Math.min(...y))), hi = Math.max(...ys.flat().filter(isFinite)); p.set({ alt: "Impedances of filter and converter", x: { min: f[0], max: f[f.length - 1], log: true, unit: "Hz", label: "frequency" }, panels: [{ h: 260, y: { min: Math.pow(10, Math.floor(Math.log10(Math.max(lo, hi/1e6)))), max: Math.pow(10, Math.ceil(Math.log10(hi))), log: true, unit: "\u03a9" }, lines, marks: [{ type: "h", y: q.Rin/3, c: "gray", text: "aim: below " + S(q.Rin/3, "\u03a9"), an: "end" }] }] });
      const say = (n, ok, bad) => n + '<br><span class="' + (ok ? "st ok" : "st bad") + '" style="white-space:normal">' + (ok ? "✓ stable" : "✕ " + bad) + "</span>";
      const calm = r.alone.radius < 1 - 1e-9;
      const margins = (x, stable) => [
        Number.isFinite(x.fx) ? S(x.fx, "Hz") : "–",
        stable && Number.isFinite(x.pm) && x.fpm > 0 ? S(x.pm, "°") + " at " + S(x.fpm, "Hz") : "–",
        stable && x.gm !== null ? S(x.gm, "dB") : "–"
      ];
      const rows = [[say("The converter alone", calm, "unstable"), "–", ...margins(r.alone, calm)]];
      for (const x of r.rows) {
        const stable = !x.error && x.radius < 1 - 1e-9;
        const bad = x.error ? UI.esc(x.error) : x.ring > 1e-6*UI.R.v.Fs ? "rings at " + S(x.ring, "Hz") : "a disturbance grows, without ringing";
        rows.push([say(UI.esc(name(x)), stable, bad), S(x.peak[0], "Ω"), ...margins(x, stable)]);
      }
      UI.put(res, UI.table(["", "Peak", "First fall", "Least PM / frequency", "Sampled GM"], rows, "facts"), calm ? null : h("ul.checks", h("li", UI.mark("bad"), h("div", { html: UI.rich("**The converter is unstable without any filter.** Repair its voltage loop first: a filter cannot help here.") }))), r.N > 1 ? h("p.dim", { html: UI.rich("What is stable is decided by all " + r.N + " phases, followed through the switching simulation. Crossover and phase are those of one phase with $L/N$ and $R_i/N$, which does the same in a loop that is slow against the clock." + (r.rows.some(x => !x.error && !isFinite(x.fx)) ? " It draws its current in a single pulse, and behind one of these filters it finds no operating point: then they are missing." : "") + " The gain margin is decided at half the switching frequency, where one phase is not like " + r.N + ", so none is given with the filter.") }) : null, h("p.dim", { html: UI.rich("Input power in the exact model at this point: " + S(r.Iin*UI.R.v.Vg1, "W") + ", so " + UI.math("R_{in}") + " is " + S(r.Rin, "\u03a9") + ". The recipe used " + S(q.Pmax, "W") + ", with room for the current limit.").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&") }));
    };
  } });

  // ---------------------------------------------------------------- worst case
  const NAMES = { kr: ["all resistances of windings and switches", "\\rho"], Fs: ["Switching frequency", "F_s"] };
  const MORE = { gm: [[0.64, 1.39], [1, 1]], kd: [[0.97, 1.03], [1, 1]], Lct: [[0.7, 1.3], [1, 1]], Lsh: [[0.7, 1.3], [1, 1]], Cfs: [[0.9, 1.1], [1, 1]], fa: [[0.7, 1.3], [1, 1]], ke: [[0.8, 1.2], [0.9, 1]] };        // of the controller and the current transformer of Chapter 31, and of a shunt with its filter and amplifier (Section 27.12)
  /* The spreads that count for a design, with the assumptions of Tables 30.1 and 31.1 unless its user has others. */
  UI.baseSpreads = () => {
    const d = UI.S.design, v = UI.R.v, K = P.KIND[d.kind], own = d.extra.spreads || {}, chip = P.spreadsOf(v, d.extra.temp), out = {}, put = (k, src) => { if (has(v[k]) && v[k] > 0 || k === "kr") out[k] = own[k] || chip[k] || P.SPREADS[src || k] || MORE[k]; };
    ["C", "Rc"].forEach(k => put(k)); if (v.ncer > 0) { put("Ccer"); if (v.Rcer > 0) put("Rcer"); } if (K.fly) put("Lm", "Lg"); else if (!K.bias) put("L"); else put("Lm"); if (K.iso && !K.fly && !K.bias) put("Lm"); if (K.iso) put("Llk"); ["Ri", "Se", "Fs", "td"].forEach(k => put(k)); if (chip.tx) put("tx");
    const resist=k=>{if(v[k]>0)out[k]=own[k]||P.SPREADS.R1;};
    if(P.shunted(v)){resist("Rfs");if(v.side!=="winding")resist("Rsh");}
    if(v.side==="ct"&&v.rst&&v.rst!=="clamp")resist("Rrt");
    if(v.amp==="opto")resist("Rpu");
    if(v.two){
      resist(P.dampOf(!!K.clamp)[1]);
      if(v.fb==="split"){resist("Rh");if(!v.ic&&v.amp==="gm")resist("Rdv");}
    }
    if(K.clamp)resist("Rd");
    if(K.fly)resist("Rcl");
    if(v.ic)for(const k of ["Rslp","Rosc","Rtop","Rbot","Rdrp"])resist(k);
     if (P.shunted(v)) (v.side === "winding" ? ["Cfs", "fa"] : v.side === "low" ? ["Lsh", "Cfs", "fa", "ke"] : ["Lsh", "Cfs", "fa"]).forEach(k => put(k)); if (v.amp === "opto") { out.CTR = own.CTR || [[0.6, 1.6], [0.6, 1]]; put("Ru", "R1"); put("RLED", "R1"); put("C1"); } else { if (v.amp !== "gm") put("R1"); if (v.amp === "gm" || v.amp === "gmf") { put("gm"); if (v.kd !== 1) put("kd"); } put("R2"); put("C1"); put("C2"); } if (v.two) { ["Lf"].forEach(k => put(k, "L")); ["Cf", P.dampOf(!!K.clamp)[0]].forEach(k => put(k, "C")); } put("kr"); if (v.VF > 0 && v.rect !== "sr") put("VF"); for (const k in own) if (!(k in out)) put(k); return out;
  };
  /* Opens the unit at a worst corner as a design of its own, so that every page can show it. The way back is in the strip above the pages. */
  UI.openUnit = (q, x, pt) => { const d = UI.S.design, u = P.unit(d, UI.R, UI.spreads(), x.ends), back = JSON.parse(JSON.stringify(d)); UI.change(z => { z.own = u.own; z.spec = u.spec; z.extra = u.extra; delete z.lib; delete z.bank; delete z.fixed; z.name = (d.name + (q==="endpoint"?", endpoint":", worst " + QW[q][0].toLowerCase())+(d.lib?" (equivalent)":"")).slice(0, 80); z.unit = { of: QW[q][0].toLowerCase(), back, pt: { Vg: UI.S.pt.Vg, Io: UI.S.pt.Io } }; }); UI.look(pt,"transaction"); UI.go(q==="endpoint"?"workbench":"step"); };
  const QW = { endpoint:["Selected tolerance endpoint",""], pm: ["Phase margin", "\u00b0", "Phase margin at the crossover"], later: ["Later crossing", "\u00b0", "Phase margin where the gain comes back to 0 dB"], gm: ["Gain margin", "dB"], zo: ["Peak output impedance", "\u03a9"], slow: ["Slowest crossover", "Hz"], dip: ["Deepest dip", "V"] };
  const worstKey = UI.worstKey = () => JSON.stringify([UI.idOf(UI.S.design), UI.spreads(),UI.S.design.extra?.wca, UI.S.design.extra?.limits, UI.S.design.extra?.temp]);
  /* What the last search has found, if it still belongs to the design: {r, at}. */
  UI.worstNow = () => UI.S.worst && UI.S.design && UI.R.v && UI.S.worst.key === worstKey() ? UI.S.worst : null;
  UI.worstTable = (r, at) => UI.table(["", "nominal", '<span class="rss" title="root sum square"><span>root sum square</span></span>', "worst corner", "at"], Object.keys(QW).filter(q => r.q[q]).map(q => { const x = r.q[q], u = QW[q][1]; return [QW[q][2] || QW[q][0], has(x.nominal) ? S(x.nominal, u) : "\u2013", has(x.rss) ? S(x.rss, u) : !["dip", "later"].includes(q) && isFinite(x.worst) ? "\u2026" : "\u2013", "<b>" + (isFinite(x.worst) ? S(x.worst, u) : "unstable") + "</b>", S(at[x.at].Vg, "V") + ", " + S(at[x.at].Io, "A")]; }), "fit");
  const many = n => n < 1e4 ? String(n) : n < 1e9 ? String(n).replace(/\B(?=(\d{3})+$)/g, "\u2009") : S(n, "", 2);
  /* What the search says about the design: [[mark, sentence], ...]. With many parts it looks at some of the corners only, and what it finds is an estimate. */
  UI.worstSays = r => {
    const out = [], pm = r.q.pm, gm = r.q.gm, later = r.q.later, dip = r.q.dip, dV = UI.S.design.spec.dV, all = r.all, n = r.count || { of: 0, looked: 0, lost: 0 }, where = all ? "at every corner" : "at every corner that was looked at";
    const sc = r.stepCoverage;
    const pending = (r.requested || []).filter(k => !r.q[k]).map(k => QW[k]?.[0] || k);
    const blocked = r.status !== "complete" || pending.length > 0 || n.lost > 0 ||
      (sc && (!sc.attempted || sc.completed !== sc.attempted));
    if (r.status !== "complete" || pending.length) {
      const status = ({ pending: "Search in progress", stopped: "Search stopped", failed: "Search failed" })[r.status] || "Search incomplete";
      out.push([r.status === "failed" ? "bad" : "warn", status + ". Results are partial. " +
        (pending.length ? "Missing " + pending.join(", ").toLowerCase() + ". " : "") + (r.reason || "")]);
    }
    if (sc && sc.completed !== sc.attempted) {
      const item = sc.issues[0];
      out.push([sc.tripped || sc.failed ? "bad" : "warn", "Load-step coverage is incomplete. " + sc.completed + " of " + sc.attempted +
        " trials finished, with " + sc.tripped + " protection stops, " + sc.failed + " simulation errors and " + sc.incomplete +
        " unfinished ramps or extrema. " + (item ? "At " + S(item.Vg, "V") + " the first issue was recorded. " + item.reason : "")]);
      const breach = sc.issues.find(item => item.dip > dV);
      if (breach) out.push(["bad", "An unfinished run already exceeds the voltage budget at " + S(breach.Vg, "V") + "."]);
    }
    if (r.q.zo) out.push(["info", "The impedance search spans fs/5000 to just below fs/2 at each corner, including resonances and band edges."]);
    if (blocked && pm && gm && (!(pm.worst > 0) || !(gm.worst > 0))) out.push(["bad", "At least one tested corner is unstable or has no operating point."]);
    if (pm && gm && !blocked) { const none = [pm, gm].some(q => q.worst === -Infinity), bad = !(pm.worst > 0) || !(gm.worst > 0), low = pm.worst < 45 || gm.worst < 6 || later && later.worst < 45; out.push([bad ? "bad" : low ? "warn" : "ok", bad ? none && n.lost ? "There are corners at which the converter has no operating point" + (r.why && r.why[0] ? ": " + P.explain(r.why.find(t => !/unstable/.test(t)) || r.why[0], UI.R.v, null) : "") + "." : "There are corners at which the loop is unstable." : low ? "Stable " + where + ", but with little margin at the worst one." : "Stable " + where + ", with margin."]); }
    if (later) out.push([later.worst < 45 ? "warn" : "info", "At " + (later.n === 1 ? "one" : later.n) + " of these corners the loop gain comes back above 0 dB behind the crossover, at a resonance or close to half the switching frequency. The least phase margin that was met there is " + S(later.worst, "\u00b0") + ". It jumps from corner to corner, so there may be corners with less: let the gain margin decide."]);
    const say = { pm: "phase margin", gm: "gain margin", zo: "output impedance", slow: "crossover" }, moved = Object.keys(r.q).filter(q => r.q[q].mode), mode = moved.length && r.q[moved[0]].mode, list = moved.map(q => say[q]).join(" and ").replace(/ and (?=.* and )/g, ", ");
    if (moved.length) out.push([UI.S.design.own.mode === "dcm" || UI.R.v.mode === "dcm" ? "warn" : "info", "At the worst corner of the " + list + " the converter is in " + mode + " conduction, and at nominal values it is not." + (mode === "continuous" && UI.R.v.mode === "dcm" ? " Every part there takes a little of the way to the border. A smaller magnetizing inductance keeps it on the right side." : "")]);
    if (n.of) out.push(["info", all ? "The search has computed all " + n.of + " corners." : "The search has computed " + n.looked + " of the " + many(n.of) + " corners. It climbs from many of them to the worst it can reach, so its result is an estimate, not a proof."]);
    if (n.lost) out.push(["warn", n.lost + " of these corners have no operating point."]);
    if (dip && blocked && dip.worst <= dV) out.push(["warn", "No load-step pass can be established with missing or incomplete runs."]);
    if (dip && (!blocked || dip.worst > dV)) out.push(dip.worst <= dV ? ["ok", "The deepest dip that was found after a load step stays inside the " + S(dV, "V") + " allowed. This search is an estimate too, and it does not look at the release of the load."] : ["bad", "In the worst unit that was found the load step dips by " + S(dip.worst, "V") + ", and " + S(dV, "V") + " is allowed. " + (dip.duty ? "Its duty cycle is at the limit then: more headroom or more capacitance helps, a faster loop does not." : "More capacitance or a faster loop helps.")]);
    if (dip && dip.limits > 0) out.push([dip.stop > 0 ? "bad" : "warn", "In that unit the current limit ends pulses" + (dip.stop > 0 ? ", and so many in a row that the chip stops." : ", too few in a row to stop the chip.") + " A smaller shunt gives room."]);
    return out;
  };
  UI.pages.push({ id: "worst", title: "Worst case", optional: true, build(m) {
    const kind = UI.S.design.kind; let busy = false;
    head(m,"Worst case","Choose component limits, then run a fast search or verify every high and low combination at the line and load limits.");
    const tab=h("div"),res=h("div"),prog=h("div.bar2",h("i")),info=h("p.dim"),go=h("button.btn.main",{type:"button"}),more=h("button.btn",{type:"button"});
    const verify=h("section.card.e8-check");
    m.append(h("div.cols.e8-page",h("div.left",h("section.card",h("h3","Component limits"),tab)),
      h("div.right",verify,h("section.card",h("h3","Fast search"),h("p.dim","Search the least favorable component combinations, then simulate selected load steps. The random option samples initial tolerances at the worst drift settings."),h("div.row",go,more),h("div",{style:"margin:.6rem 0"},prog),info,res))));
    const table=()=>UI.limitEditor(tab);
    const updateBatch=UI.endpointPanel(verify,()=>busy);
    const keyOf = worstKey, W = () => { const w = UI.worstNow(); return w ? w.r : null; };
    const run = async samples => {
      if (busy) { UI.stop("long"); return; } busy = true; label();updateBatch(); const v = UI.R.v, key = keyOf(), at = [{ Vg: v.Vg1, Io: v.Io }, { Vg: v.Vg2, Io: v.Io }]; if (v.Iom < v.Io) at.push({ Vg: v.Vg1, Io: Math.max(v.Iom, 0.01*v.Io) }, { Vg: v.Vg2, Io: Math.max(v.Iom, 0.01*v.Io) }); const n = Object.keys(UI.spreads()).length, guess = Math.pow(2, n)*at.length <= 512 ? Math.pow(2, n)*at.length + 6*n : 19*n*at.length; prog.firstChild.style.width = "2%"; const Vgs = v.Vg1 === v.Vg2 ? [v.Vg1] : [v.Vg1, v.Vg2], lims = UI.limits(), step = v.dI > 0 && lims.high > 0 ? { Vgs, high: lims.high, peak: lims.peak, count: lims.count } : null, guess2 = Vgs.length*(5 + 1.2*n);
      const quantities = ["pm", "gm", "zo", "slow"], requested = quantities.concat(step ? ["dip"] : []);
      const runState = UI.S.worst = { key, at, r: { q: {}, requested, status: "pending" } };
      info.textContent = "Starting search…"; UI.refreshStatus();
      show();
      try {
        const r = await UI.run("worst", { kind, v, limits: UI.spreads(), at, quantities, samples: samples || 0, step }, "long", (part, x) => {
          if (UI.S.worst !== runState) return;
          if (keyOf() !== key) { UI.stop("long"); return; }
          const c = (x && x.looks) || 0, z = (x && x.steps) || 0;
          prog.firstChild.style.width = Math.min(97, z ? 60 + 37*z/(2*guess2) : 60*c/guess) + "%";
          info.textContent = c + " converters computed" + (z ? ", " + z + " load steps simulated" : "");
          if (x?.partial) { runState.r = fix(x.partial); if (res.isConnected) show(); }
        });
        if (UI.S.worst === runState && keyOf() === key) {
          runState.r = r;
          info.textContent = r.looks + " converters computed with the exact model" + (r.steps ? ", " + r.steps + " load steps simulated." : ".");
        } else runState.r.status = "stopped";
      } catch (e) {
        const stopped = e.message === "replaced";
        runState.r.status = stopped ? "stopped" : "failed";
        runState.r.reason = stopped ? "" : e.message;
        info.textContent = stopped ? "Stopped." : "Simulation error.";
        if (!stopped && res.isConnected) UI.say(e.message);
      }
      busy = false;
      prog.firstChild.style.width = 0;
      if (res.isConnected) { label();updateBatch(); show(); }
      else if (UI.S.worst === runState && UI.S.page === "report") UI.refresh(false, true);
      if (UI.S.worst === runState) UI.refreshStatus();
    };
    const fix = o => JSON.parse(JSON.stringify(o), (k, x) => x === "Infinity" ? Infinity : x === "-Infinity" ? -Infinity : x), label = () => { go.textContent = busy ? "Stop" : W() ? "Search again" : "Find the worst case"; more.textContent = "200 random units"; more.disabled = busy || ![UI.R.lo, UI.R.hi].some(q => q && q.c); };
    go.addEventListener("click", () => run(0)); more.addEventListener("click", () => run(200));
    const show = () => {
      const r = W(); UI.clear(res); if (!r) { if (!busy) info.textContent = "The fast search estimates worst margins, peak impedance and load-step response. Use the endpoint check above to measure coverage."; return; } const at = UI.S.worst.at;
      res.append(UI.worstTable(r, at)); UI.worstSays(r).forEach(z => res.append(h("p.verdict", UI.mark(z[0]), h("span", { text: z[1] })))); const left = P.unsearched(UI.R.v); if (left.length) res.append(h("details", h("summary", "What the search leaves out"), h("ul.plainlist", left.map(t => h("li", { text: t })))));
      if (!busy && r.status === "complete") res.append(h("div.row", h("span.dim", "Open one of these units, and step its load:"), Object.keys(r.q).filter(q => r.q[q].ends && isFinite(r.q[q].worst)).map(q => h("button.btn.slim", { type: "button", text: QW[q][0], onclick: () => UI.openUnit(q, r.q[q], at[r.q[q].at]) }))));
      for (const q of ["pm", "gm"]) if (r.q[q] && r.q[q].each) {
        const x = r.q[q], u = QW[q][1], gain = Object.keys(x.each).map(k => [k, x.each[k], Math.max(0, x.nominal - Math.min(x.each[k][0], x.each[k][1]))]).filter(z => isFinite(z[2])).sort((a, b) => b[2] - a[2]).slice(0, 6), top = Math.max(gain[0] ? gain[0][2] : 1, 1e-9);
        res.append(h("h4", { style: "margin-top:.9rem" }, "What costs " + QW[q][0].toLowerCase() + ", one part at a time"), h("div.scroll", h("table", h("tbody", gain.map(z => h("tr", h("td", { html: NAMES[z[0]] ? UI.math(NAMES[z[0]][1]) : UI.sym(z[0]) }), h("td", { style: "width:55%" }, h("div.bar2", { style: "height:10px" }, h("i", { style: "width:" + 100*z[2]/top + "%" }))), h("td", "\u2212" + S(z[2], u)), h("td.dim", x.ends ? (x.ends[z[0]] > 0 ? "high" : "low") + " at the worst corner" : "")))))));
      }
      const dip = r.q.dip; if (dip && dip.back) { const gain = Object.keys(dip.back).map(k => [k, dip.back[k]]).filter(z => z[1] > 5e-3*dip.worst).sort((a, b) => b[1] - a[1]).slice(0, 6), top = gain[0] ? gain[0][1] : 1; if (gain.length) res.append(h("h4", { style: "margin-top:.9rem" }, "What the deepest dip hangs on"), h("div.scroll", h("table", h("tbody", gain.map(z => h("tr", h("td", { html: NAMES[z[0]] ? UI.math(NAMES[z[0]][1]) : UI.sym(z[0]) }), h("td", { style: "width:55%" }, h("div.bar2", { style: "height:10px" }, h("i", { style: "width:" + 100*z[1]/top + "%" }))), h("td", "\u2212" + S(z[1], "V")), h("td.dim", "if " + (dip.ends[z[0]] > 0 ? "low" : "high") + " instead"))))))); }
      if (r.samples) { const good = r.samples.filter(z => z[0] !== null && isFinite(z[0])), box = h("div"); res.append(h("h4", { style: "margin-top:.9rem" }, good.length + " units with random parts, their drifts at the ends of the worst corner"), box); const p = new UI.Plot(box), [a, b] = UI.range([good.map(z => z[0]), [r.q.pm.worst, r.q.pm.nominal]], 0.08), [c, d] = UI.range([good.map(z => z[1]).filter(isFinite), [r.q.gm.worst, r.q.gm.nominal]], 0.08); p.set({ alt: "Phase margin and gain margin of random units", x: { min: a, max: b, unit: "\u00b0", label: "phase margin" }, panels: [{ h: 210, y: Object.assign({ min: c, max: d, label: "gain margin" }, dB), dots: [{ x: good.map(z => z[0]), y: good.map(z => z[1]), c: "blue", r: 2.6, name: "random units" }, { x: [r.q.pm.worst], y: [r.q.pm.others.gm], c: "verm", r: 5, name: "worst corner of the phase margin" }, { x: [r.q.pm.nominal], y: [r.q.gm.nominal], c: "green", r: 5, name: "smallest nominal margins" }] }] }); }
    };
    UI.follow(() => { if (!UI.R.v) return; table(); label();updateBatch();
      go.disabled = !busy && (!Object.keys(UI.spreads()).length||UI.batchBusy()||![UI.R.lo,UI.R.hi].some(q=>q&&q.c));
      more.disabled ||= UI.batchBusy()||!Object.keys(UI.spreads()).length;
      if (busy && !W()) { UI.stop("long"); UI.clear(res); }
      if (!busy) show(); });
  } });
})();

