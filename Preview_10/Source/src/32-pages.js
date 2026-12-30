
/* pages.js - the pages from the first question to the plant: choose, requirements, power stage, current loop, models. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P, PI = Math.PI, S = P.show;
  const head = (m, title, lead) => { m.append(h("div.pagehead", h("h2", UI.S.no ? h("span.no", UI.S.no) : null, title), lead ? h("p.lead", { html: UI.rich(lead) }) : null)); if (["current", "plant", "voltage", "diagram", "map", "step", "filter", "worst", "report"].includes(UI.S.page)) m.append(UI.scope()); };
  /* What is fitted and yet not in the models, above every page whose results lack it. */
  UI.scope = () => { const el = h("div.scope"); UI.follow(() => { const t = UI.R.v ? P.leftOut(UI.R.v) : []; el.style.display = t.length ? "" : "none"; UI.put(el, t.map(q => h("p.verdict", UI.mark("warn"), h("span", { text: q })))); }); return el; };
  UI.head = head;

  // ---------------------------------------------------------------- choose
  UI.ask = { Vg1: 22, Vg2: 36, Vo: 5, Io: 10, iso: true, neg: false, many: false, quiet: false };
  UI.pages.push({ id: "choose", title: "Choose", always: true, build(m) {
    const a = UI.ask, kept = !UI.S.design && UI.resumeDesign(UI.kept("design"));
    const art = h("div.art"), pic = h("div"); art.append(pic);
    m.append(h("div.hero", h("div", h("h1", "Converter Studio"), h("p.lead", "Design a DC/DC converter with peak current-mode control. Choose a controller first, and every value comes with the resistor or capacitor that gives it. Or start with what you need, and choose the controller later. Either way there is a reason and a formula for every value, and models from the back of an envelope to the exact one and a switching simulation."), h("div.row", h("button.btn.main", { type: "button", text: "Start with a controller", onclick: () => document.getElementById("chips").scrollIntoView({ behavior: "smooth" }) }), h("button.btn", { type: "button", text: "Start with what you need", onclick: () => document.getElementById("ask").scrollIntoView({ behavior: "smooth" }) }), kept ? h("button.btn", { type: "button", text: "Go on with \u201c" + kept.name + "\u201d", onclick: () => UI.load(kept) }) : null, UI.S.design ? h("button.btn", { type: "button", text: "Back to \u201c" + UI.S.design.name + "\u201d", onclick: () => UI.go("workbench") }) : null, h("button.btn", { type: "button", text: "Open project", onclick: UI.openFile })), h("p.dim", { style: "margin-top:.8rem", html: "New here? " + UI.ref("app:studio") + " of the book takes one design through every page of this app." })), art));
    m.querySelector(".hero .lead").textContent="Start with a controller, choose from twelve topologies or explore a worked example. Click any component in the circuit to see its values and equations.";
    m.querySelector(".hero .row").prepend(h("button.btn",{type:"button",onclick:()=>UI.startBuck()},"5 V buck example"));
    m.querySelector(".hero .row").append(h("button.btn",{type:"button",onclick:()=>UI.showExamples()},"SIMPLIS examples"));
    const ex = P.EXAMPLES[3], v = P.values(ex).v, sch = new UI.Schematic(pic, { small: true }); sch.set(ex.kind, v, ex.spec); const show = [new Set(["Q1", "D1"]), new Set(["D2", "Dc"]), new Set(["D2"])]; let k = 0; sch.state(show[0]); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) UI.every(1400, () => sch.state(show[++k % 3]));
    m.append(h("div", { id: "chips", style: "margin-bottom:1.6rem" }, UI.startCard()));
    const num = (key, get, set) => { const s = P.SYM[key]; return UI.number({ unit: s[1], label: s[2], sym: UI.sym(key), get, set, check: x => P.refuse(key, x) }); }, tell = h("div.advice"), put = (k2, x) => { a[k2] = x; if (k2 === "Vg1" && a.Vg2 < x) a.Vg2 = x; if (k2 === "Vg2" && a.Vg1 > x) a.Vg1 = x; draw(); UI.live.forEach(f => f()); };
    const draw = () => {
      UI.clear(tell); let list = []; try { list = P.advise(Object.assign({ Fs: 200e3 }, a), a); } catch (e) { /* no advice */ }
      list.forEach((q, i) => tell.append(h("div.card" + (i ? "" : ".best"), h("h3", P.KIND[q.kind].name, h("span.ref", "Chapter " + P.KIND[q.kind].ch)), h("div", { html: UI.rich(q.why) }), q.but ? h("div.dim", { html: UI.rich(q.but) }) : null, h("div.row", h("button.btn" + (i ? "" : ".main"), { type: "button", text: "Design it", onclick: () => UI.open(UI.fresh(q.kind, P.specFrom(q.kind, a), q.own), "need") })))));
    };
    m.append(h("div.cols", { id: "ask", style: "margin-top:.5rem" }, h("div.left", h("section.card", h("h3", "What do you need?"), h("div.fields", num("Vg1", () => a.Vg1, x => put("Vg1", x)), num("Vg2", () => a.Vg2, x => put("Vg2", x)), num("Vo", () => a.Vo, x => put("Vo", x)), num("Io", () => a.Io, x => put("Io", x))),
      h("p", { style: "margin-top:.8rem" }, "May input and output share a return?"), UI.seg("Isolation", [[false, "Yes"], [true, "No, isolate them"]], () => a.iso, x => put("iso", x)), h("p", "The output is"), UI.seg("Sign", [[false, "of the same sign"], [true, "of the opposite sign"]], () => a.neg, x => put("neg", x)), h("p", "Anything special?"), h("div.row", UI.seg("Outputs", [[false, "One output"], [true, "Several"]], () => a.many, x => put("many", x)), UI.seg("Ripple", [[false, "Normal ripple"], [true, "Very little"]], () => a.quiet, x => put("quiet", x))))),
      h("div.right", h("h3", { style: "color:var(--blue)" }, "Then the book would take"), tell)));
    draw();
    const tiles = h("div.tiles"); for (const id in P.KIND) { const K = P.KIND[id], box = h("div"), t = h("button.tile", { type: "button", onclick: () => UI.open(UI.fresh(id), "workbench") }, box, h("b", K.short), h("span", K.text), h("span.tag", "Chapter " + K.ch)); tiles.append(t); let vv = {}; try { vv = P.values({ kind: id, spec: K.spec, own: {} }).v; } catch (e) { /* drawn without values */ } new UI.Schematic(box, { small: true }).set(id, vv, K.spec); }
    m.append(h("h2", { style: "margin:2rem 0 .3rem" }, "Or pick a converter yourself"), h("p.lead", "Each one opens with the requirements of its example in the book, and a complete first design."), tiles);
    m.append(h("h2", { style: "margin:2rem 0 .3rem" }, "The designs of the book"), h("p.lead", "With the values printed there, to follow a chapter or to change one thing at a time."), h("section.card.list", P.EXAMPLES.map(e => h("button", { type: "button", onclick: () => UI.open(UI.example(e), "workbench") }, h("span.ref", (e.ch > "9" ? "App. " : "Ch. ") + e.ch), h("span", { html: "<b>" + UI.esc(e.name) + "</b> <span class=\"dim\">" + S(e.spec.Vg1, "V") + " to " + S(e.spec.Vg2, "V") + " in, " + (e.kind === "buckboost" ? "\u2212" : "") + S(e.spec.Vo, "V") + " and " + S(e.spec.Io, "A") + " out, " + S(e.spec.Fs, "Hz") + "</span>" })))));
  } });

  // ---------------------------------------------------------------- requirements
  UI.pages.push({ id: "need", title: "Requirements", build(m) {
    const d = UI.S.design, K = P.KIND[d.kind];
    head(m, "What the converter has to do", "These numbers are yours. Everything after this page follows from them by the recipe of Chapter " + K.ch + " until you say otherwise.");
    const pick = h("select.pick", { "aria-label": "Converter", onchange: e => { const to = e.target.value; UI.change(q => { const was = P.KIND[q.kind].name; if (q.name === was) q.name = P.KIND[to].name; q.kind = to; const keep = {}; for (const key of ["td", "tb"]) if (has(q.own[key])) keep[key] = q.own[key]; q.own = keep; q.extra = {}; if (!P.chipsOf(q.lib, to)) delete q.lib; if (!P.hasBank(to)) delete q.bank; if (to === "flybuck" || has(q.spec) && q.spec.Io < 0.2) q.spec = Object.assign({}, P.KIND[to].spec); }); } }, Object.keys(P.KIND).map(k => h("option", { value: k, text: P.KIND[k].name, selected: k === d.kind })));
    const plot = h("div"), facts = h("div"), checks = h("div"), of = UI.R.v ? P.steps(d.kind, UI.R.v).stage.flatMap(s => s.picks || []) : [], N = of.find(q => q.key === "N"), two = of.find(q => q.key === "two");       // what this converter can be built with
    const forms = N || two ? h("div", N ? UI.pick(N) : null, two ? UI.pick(Object.assign({}, two, { label: "Output filter" })) : null, h("p.why", { text: (N ? "Several phases share a large current. " : "") + "A second filter stage takes the ripple away where the load is sensitive. The next page sizes " + (N ? "both." : "it.") })) : null;
    m.append(h("div.cols", h("div.left", h("section.card", h("h3", "Converter"), pick, h("p.why", { html: UI.rich(K.text) }), P.forKind(d.kind).length ? h("div", { style: "margin:.2rem 0 .7rem" }, UI.chipLists(d.kind, () => P.chipsOf(d.lib, d.kind) ? d.lib : null, lib => UI.useChips(lib), UI.R.v ? UI.R.v.N : d.own.N || 1)) : null, forms),
      h("section.card", h("h3", "Input and output"), h("div.fields", UI.specField("Vg1"), UI.specField("Vg2"), UI.specField("Vo", d.kind === "flybuck" ? "The regulated output on the primary side. The isolated one is set on the next page." : null), UI.specField("Io"), UI.specField("Iom", "At light load the converter may behave quite differently. The checks look at both ends."), UI.specField("Fs")), UI.R.v && UI.R.v.ic ? UI.fit("clock") : null),
      h("section.card", h("h3", "What the load may see"), h("div.fields", UI.specField("dI"), UI.specField("dV"), UI.specField("dR", "Peak to peak.")), h("div.fields.d2", UI.field("cpl"), h("p.dim", "A regulated converter as the load takes constant power. Only the exact model and the simulation know it."))) ),
      h("div.right.stay", UI.fig(null, "What these numbers mean", plot, "A drawing, not a simulation: the load current jumps by $\\Delta I$, the output dips and recovers. The dip counts from the average down to the lowest point, ripple included."), h("section.card", h("h3", "What follows at once"), facts), h("section.card", h("h3", "Checks"), checks))));
    const p = new UI.Plot(plot);
    UI.follow(() => {
      const s = UI.S.design.spec, n = 1400, t = P.linspace(-4, 16, n), Io0 = s.Io - s.dI, saw = x => { const u = P.mod(x*1.6, 1); return (u < 0.4 ? u/0.4 : 1 - (u - 0.4)/0.6) - 0.5; }, dip = x => x < 0 ? 0 : (s.dV - s.dR/2)*2.42*Math.exp(-x/2.6)*(1 - Math.exp(-x/0.9))/1.0;
      const peak = Math.max(...t.map(dip)), v = t.map(x => s.Vo + s.dR*saw(x) - dip(x)*(s.dV - s.dR/2)/peak); const lo = s.Vo - 1.35*Math.max(s.dV, s.dR), hi = s.Vo + 0.9*Math.max(s.dR, 0.5*s.dV);
      p.set({ alt: "Output voltage and load current around a load step", x: { min: -4, max: 16, fmt: () => "", label: "time" }, legend: false, panels: [{ h: 190, y: { min: lo, max: hi, unit: "V", label: "output voltage" }, lines: [{ x: t, y: v, c: "blue", w: 1.6 }], marks: [{ type: "h", y: s.Vo - s.dV, c: "verm", text: S(s.dV, "V") + " below " + S(s.Vo, "V") + ": the dip allowed", an: "end" }, { type: "area", x0: -4, x1: 0, y0: s.Vo - s.dR/2, y1: s.Vo + s.dR/2, c: "green" }, { type: "note", x: -3.8, y: s.Vo + s.dR/2, dy: -6, text: "ripple " + S(s.dR, "V"), c: "green" }] }, { h: 92, y: { min: 0, max: 1.25*s.Io, unit: "A", label: "load current" }, lines: [{ x: [-4, 0, 0, 16], y: [Io0, Io0, s.Io, s.Io], c: "verm" }], marks: [{ type: "note", x: 0.4, y: s.Io - s.dI/2, text: "step of " + S(s.dI, "A"), c: "verm" }] }] });
      const R = UI.R, w = R.w, rows = [["Output power", S(s.Vo*s.Io, "W")], ["Load resistance at full load", S(s.Vo/s.Io, "\u03a9")], ["Input current at the lowest input voltage, without losses", S(s.Vo*s.Io/s.Vg1, "A")]]; if (R.lo && R.lo.c) rows.push(["Duty cycle over the input range", S(R.lo.c.D, "", 3) + (R.hi.c ? " to " + S(R.hi.c.D, "", 3) : "")]); if (w && w.wrz && isFinite(w.wrz)) rows.push(["Right-half-plane zero, at its lowest", S(w.wrz/2/PI, "Hz")]);
      UI.put(facts, UI.table(["", ""], rows, "facts")); UI.put(checks, UI.checkList(UI.checks(), true));
    });
  } });

  // ---------------------------------------------------------------- power stage
  const DEV = { Q1: "Q\u2081", Q2: "Q\u2082", QA: "Q\u2090", QB: "Q_B", QC: "Q_C", QD: "Q_D", Dc: "clamp diode", D1: "D\u2081", D2: "D\u2082", Dr: "reset diode", QF: "Q_F", QW: "Q_W", DA: "D_A", DB: "D_B", QSA: "Q_A of the secondary", QSB: "Q_B of the secondary", QS1: "rectifier Q\u2081", QS2: "rectifier Q\u2082" };
  const nice = id => { const kind = UI.S.design.kind, two = ["forward2", "flyback2"].includes(kind); if (id === "Q1" && two) return "both switches"; if (id === "Dc" && two) return "both clamp diodes"; return (DEV[id] || id).replace("\u2090", "_A"); };
  const label = id => UI.esc(nice(id)).replace(/_(\w)/g, "<sub>$1</sub>");
  UI.device = label;                               // the name of a device as markup, for the report too
  const SENSE = new Set(["Dct", "Dz"]);                                        // the diodes of a current transformer carry milliamperes: not shown
  // Use the same signed probe data as the oscilloscope. Raw coil arrays
  // stay in solver time order for internal calculations.
  UI.phaseCurrents = w => w.coils ? w.coils.map((a,p)=>w.probes?.["iL"+(p+1)]?.y ?? a) : [w.iL || w.im];
  UI.acRipple = (w,node) => {
    const y=w.probes?.[node]?.y ?? w[node];
    const mean=StudioOsc.moments(w.t,y,0,w.T).avg;
    return Array.from(y,q=>q-mean);
  };
  UI.pages.push({ id: "stage", title: "Power stage", build(m) {
    const d = UI.S.design, v = UI.R.v || {}, kind = d.kind;
    head(m, "Power stage", "Values in the fields come from the recipe. Type over any of them: the figures and the vital signs follow, and the recipe computes the rest around your value.");
    const left = h("div.left"), sBox = h("div"), wBox = h("div"), now = h("div.dim", { style: "min-height:3em" }), slide = h("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Instant of the period" }), play = h("button.btn.icon", { type: "button", "aria-label": "Play or pause" }), tab = h("div"); let steps = [];
    UI.coilPanel(left,true);
    try { steps = P.steps(kind, v).stage; } catch (e) { /* nothing to show */ }
    steps.forEach((s, i) => left.append(UI.step(() => P.steps(kind, UI.R.v).stage[i] || s, String(i + 1))));
    m.append(h("div.cols.figfirst", left, h("div.right.stay", h("section.card", h("h3", "Who conducts when"), UI.point(), sBox, h("div.row.noprint", play, h("div", { style: "flex:1" }, slide)), now, wBox, h("p.dim", "Tap a part to go to its step.")), h("section.card", h("h3", "What the parts have to take"), tab))));
    const jump = { L: "ind", RL: "ind", RLf: "second", Lm: "ind", C: "cap", Rc: "cap", Lf: "second", Cf: "second", Ccl: "clampc", Rcl: "clampc", Lr: "trafo", V2t: "duty", C21: "cap", load: null }, sch = new UI.Schematic(sBox, { onpick: k => { if (k === "load") { UI.go("need"); return; } const el = document.getElementById("step-" + (jump[k] || "ind")); if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.animate && el.animate([{ background: "var(--bgblue)" }, { background: "var(--paper)" }], 1400); } } });
    const plot = new UI.Plot(wBox, { toggle: true, onread: t => { if (t !== null) { stop(); at(t); } } }); let W = null, run = null;
    const icon = on => { play.innerHTML = on ? '<svg viewBox="0 0 24 24" class="ico"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24" class="ico"><path d="M7 4l13 8-13 8z"/></svg>'; }, stop = () => { if (run) { clearInterval(run); run = null; } icon(false); };
    const at = t => { if (!W) return; const u = P.mod(t, W.T), states = W.phases && W.intervals || W.states, s = states.find(q => u >= q.t0 && u < q.t1) || states[states.length - 1]; const on = s.on.filter(k => !SENSE.has(k)); sch.state(new Set(on)); slide.value = Math.round(1000*u/W.T); now.innerHTML = (W.phases ? "Diagram shows phase 1. All phases · " : "") + "<b style=\"color:var(--ink)\">" + S(s.t0, "s") + " to " + S(s.t1, "s") + "</b>: " + (on.length ? on.map(label).join(", ") + (on.length > 1 ? " conduct." : " conducts.") : "nothing conducts; the output capacitor feeds the load."); };
    slide.addEventListener("input", () => { stop(); at(slide.value/1000*0.9999*W.T); }); play.addEventListener("click", () => { if (run) { stop(); return; } icon(true); run = UI.every(60, () => { slide.value = (+slide.value + 9) % 1000; at(slide.value/1000*0.9999*W.T); }); }); icon(false);
    let drawn = null;
    UI.follow(() => {
      const R = UI.R, X = UI.ready() ? UI.X : null, key = JSON.stringify([R.v && [R.v.L, R.v.RL, R.v.Rwi, R.v.RLf, R.v.C, R.v.Rc, R.v.Lm, R.v.N, R.v.two, R.v.rect, R.v.doubler, R.v.Np, R.v.Ns, R.v.Ccl, R.v.Lf, R.v.Cf, R.v.Lr, R.v.V2t, R.v.I2], UI.S.pt, UI.S.design.spec.Vo, sBox.clientWidth]);
      if (R.v && key !== drawn) { sch.set(kind, R.v, UI.S.design.spec); drawn = key; if (W) at(slide.value/1000*0.9999*W.T); }
      play.disabled = slide.disabled = !X?.wave;
      if (!X?.wave) {
        W = null; stop(); sch.state(new Set());
        now.textContent = UI.Xold ? "Computing the switching waveform…" : "No operating point. " + (UI.X?.error || "");
        UI.clear(tab); plot.none(); return;
      }
      W = X.wave; if (!run) at(slide.value/1000*0.9999*W.T);
      const us = W.t, lines = [], cols = ["verm", "green", "purple", "amber", "gray"], secd = Object.keys(W.i).filter(k => !SENSE.has(k) && Math.max(...W.i[k].map(Math.abs)) > 1e-6), fwd = kind !== "boost" && kind !== "buckboost" && !P.KIND[kind].fly; lines.push({ x: us, y: W.iL, c: "blue", w: 2.4, name: P.KIND[kind].fly ? "magnetizing current" : kind === "flybuck" ? "winding current" : v.doubler || W.phases ? "both together".replace("both", W.phases ? "all phases" : "both inductors") : "inductor" }); void fwd;
      if (W.phases) UI.phaseCurrents(W).forEach((y, i) => lines.push({ x: us, y, c: cols[i%cols.length], w: 1.4, dash: ["", "6 3", "2 3", "8 3 2 3"][i%4], name: "phase " + (i + 1) })); else secd.slice(0, 5).forEach((k, i) => lines.push({ x: us, y: W.i[k], c: cols[i], w: 1.6, dash: ["", "7 3", "2 3", "8 3 2 3", "4 4"][i], name: nice(k), html: label(k) }));
      const ac = UI.acRipple(W, "vo"), [a, b] = UI.range(lines.map(q => q.y), 0.08), [c, e] = UI.range([ac], 0.15), panels = [{ h: 190, y: { min: Math.min(a, 0), max: b, unit: "A", label: "currents" }, lines }, { h: 88, y: { min: c, max: e, unit: "V", label: "output ripple, " + S(Math.max(...ac) - Math.min(...ac), "V") + " peak to peak" }, lines: [{ x: us, y: ac, c: "black", name: "output voltage, without its mean" }] }];
      if (W.v1) { const y1 = UI.acRipple(W, "v1"), [p0, p1] = UI.range([y1], 0.15); panels.push({ h: 88, y: { min: p0, max: p1, unit: "V", label: "first capacitor, " + S(Math.max(...y1) - Math.min(...y1), "V") + " peak to peak" }, lines: [{ x: us, y: y1, c: "gray", dash: "7 3", name: "ahead of the second stage" }] }); }
      if (W.vcl) { const [p0, p1] = UI.range([W.vcl], 0.2); panels.push({ h: 80, y: { min: p0, max: p1, unit: "V", label: "clamp voltage" }, lines: [{ x: us, y: W.vcl, c: "purple", dash: "7 3", name: "clamp capacitor" }] }); }
      plot.set({ alt: "Currents and output ripple over one period", x: { min: 0, max: W.T, unit: "s", label: "one switching period" }, panels });
      const two = ["forward2", "flyback2"].includes(kind), rows = Object.keys(W.stress).filter(k => !SENSE.has(k)).map(k => { const q = W.stress[k], half = two && (k === "Q1" || k === "Dc"); return [label(k) + (half ? ", each" : ""), S(half ? q.v/2 : q.v, "V"), S(q.peak, "A"), S(q.rms, "A"), S(q.mean, "A"), q.p === null || q.p < 1e-5 ? "\u2013" : S(half ? q.p/2 : q.p, "W", 2)]; });
      const top = y => Math.max(...y.map(Math.abs));
      const coil = (name, y, resistance, suffix=" · DCR ") => {
        const rms = rmsOf(us, y, W.T);
        const meanI = y.reduce((s, z, i) => i ? s + (z+y[i-1])*(us[i]-us[i-1])/2 : s, 0)/W.T;
        const dcr = Number.isFinite(resistance);
        rows.push([name + (dcr ? suffix + S(resistance, "Ω") : ""), "", S(top(y),"A"), S(rms,"A"), S(meanI,"A"), dcr ? S(rms*rms*resistance,"W") : ""]);
      };
      const winding = Number.isFinite(R.v.RL) ? P.inductorDcr(kind, R.v) : undefined;
      if (W.coils) {
        coil("Inductor, each of the " + (R.v.doubler ? "two" : R.v.N), W.coils.reduce((a, y) => top(y) > top(a) ? y : a), winding);
        coil(R.v.doubler ? "Both together" : "All phases together", W.iL);
      } else if (kind !== "flybuck") coil(P.KIND[kind].fly ? "Magnetizing inductance" : "Inductor", W.iL, winding);
      if (R.v.side === "inductor") {
        const sensed = UI.phaseCurrents(W).reduce((a,y)=>rmsOf(us,y,W.T)>rmsOf(us,a,W.T)?y:a);
        coil(W.phases ? "Inline shunt, per phase" : "Inline shunt", sensed, R.v.Rsh, " · Rs ");
      }
      if (W.icap) rows.push([R.v.two ? "First output capacitor" : "Output capacitor", "", "", S(rmsOf(us, W.icap, W.T), "A"), "", ""]);
      if (W.iLf) coil("Second inductor", W.iLf, R.v.RLf);
      const lossy = R.v.side === "inductor" || winding > 0 || R.v.two && R.v.RLf > 0 || Object.keys(W.stress).some(k => W.stress[k].p !== null); UI.put(tab, UI.table(["", "blocks", "peak", "rms", "mean"].concat(lossy ? ["loss"] : []), lossy ? rows : rows.map(r => r.slice(0, 5))), h("p.dim", { html: UI.rich("At " + S(UI.S.pt.Vg, "V") + " and " + S(UI.S.pt.Io, "A") + ", without ringing and spikes." + (R.v.side === "switch" || R.v.side === "low" ? " Switch shunt series loss is excluded." : "") + (lossy ? " The loss is that of conduction, with the resistances and drops of this page. Switching losses are not in it." : "") + (Object.keys(W.stress).some(k => !SENSE.has(k) && W.stress[k].mean < -1e-3*W.stress[k].peak && /^Q/.test(k)) ? " A mean with a minus sign flows from source to drain." : "") + " The largest values over line and load are on the page Report.") }));
    });
  } });
  const rmsOf = (t, y, T) => { let a = 0; for (let k = 1; k < t.length; k++) a += (t[k] - t[k - 1])*(y[k]**2 + y[k]*y[k - 1] + y[k - 1]**2)/3; return Math.sqrt(a/T); };       // of a current that is straight between its samples

  // ---------------------------------------------------------------- current loop
  UI.pages.push({ id: "current", title: "Current loop", build(m) {
    const kind = UI.S.design.kind, v0 = UI.R.v || {}, dcm = v0.mode === "dcm";
    head(m, "Current loop", "The control voltage commands a current. A comparator ends the on-time when the current gets there, once per period. That \u201conce per period\u201d is what makes peak current mode different, and it is all on this page.");
    const left = h("div.left"), A = h("div"), B = h("div"), C = h("div"), said = h("div"), said2 = h("p.big"); P.steps(kind, v0).current.forEach((s, i) => left.append(UI.step(() => P.steps(kind, UI.R.v).current[i] || s, String(i + 1))));
    m.append(h("div.cols", left, h("div.right.stay", h("section.card", h("h3", "What the comparator compares"), UI.point(), h("figure", A, h("figcaption", { html: UI.rich("The switch turns on with the clock. The sensed current climbs until it meets the control voltage less the ramp; a delay $t_d$ later the switch turns off.") }))),
      dcm ? h("section.card", h("h3", "Every period starts from zero"), UI.box("key", "The current is back at zero before the next clock. A disturbance of one packet does not reach the next one, whatever the duty cycle. So there is no ramp to find here, and no double pole at half the switching frequency.")) : h("section.card", h("h3", "A disturbance, period after period"), said2, h("figure", B, h("figcaption", { html: UI.rich("The inductor between two fixed voltages, as the comparator sees it. The dashed curve is the steady state, the other one starts with an error.") })), said),
      dcm ? null : h("section.card", h("h3", { html: UI.rich("$Q_p$ over the input voltage") }), h("figure", C, h("figcaption", { html: UI.rich("The shaded part is your input range. $Q_p$ is the height of the peak at half the switching frequency; above 1.6 or so the current rings for many periods, and beyond the edge it never settles.") }))))));
    const pa = new UI.Plot(A), pb = new UI.Plot(B), pc = new UI.Plot(C, { toggle: true });
    UI.follow(() => {
      const R = UI.R, X = UI.ready() ? UI.X : null;
      if (!R.v || !R.op?.c) {
        pa.none(); pb.none(); pc.none(); UI.clear(said); UI.clear(said2); return;
      }
      const v = R.v, c = R.op.c, T = c.Ts;
      if (X && X.wave) {
        const W = X.wave, { t, cs, cmd, trips, clocks } = UI.comparator(W, T, c.td, v.Se), [a, b] = UI.range([cs, cmd.map(q => q[1]).filter(isFinite)].concat(W.ci ? [Array.from(W.ci)] : []), 0.1), marks = trips.flatMap(x => [{ type: "v", x, c: "gray" }, { type: "note", x, y: b, dy: 28, dx: 5, text: "trip", c: "gray" }]); if (W.arm > 0) clocks.forEach(x => marks.push({ type: "area", x0: x, x1: x + W.arm, c: "gray" }));
        pa.set({ alt: "Sensed current and control voltage over two periods", x: { min: 0, max: 2*T, unit: "s", label: "two clock periods" }, panels: [{ h: 215, y: { min: Math.min(0, a), max: b, unit: "V" }, marks, lines: (W.ci ? [{ x: t, y: UI.twice(W, T, W.ci), c: "gray", w: 1.5, dash: "2 3", name: "the current itself, times the gain" }] : []).concat([{ x: t, y: cs, c: "blue", w: 2.2, name: W.ci ? "what the comparator gets of it" : "sensed current" }, { x: cmd.map(q => q[0]), y: cmd.map(q => q[1]), c: "verm", w: 2, dash: "7 3", name: v.Se > 0 ? "control voltage less the ramp" : "control voltage" }]) }] });
      } else if (!X || X.error) pa.none();
      if (dcm || !c.ccm) { if (!dcm) { UI.put(said2, "At this load the inductor current reaches zero: nothing is carried into the next period."); UI.clear(B); pb.spec = null; UI.clear(said); } return; }
      // the current cell of Chapter 4: only slopes, a ramp and a comparator
      const Sn = (c.Sn + (has(c.Sm) && !(c instanceof P.PushPull) ? c.Sm : 0)) - (c.Sd || 0), Sf = c.Sf + (has(c.Sr) ? c.Sr : 0) - (has(c.Sm) && !has(c.Sr) && !(c instanceof P.PushPull) ? c.Sm : 0) + (c.Sd || 0), m0 = c.mcDp, al = 1/m0 - 1, Se = Math.max(m0*(Sn + Sf) - Sn, 0), D = Sf/(Sn + Sf), Vp = 1, per = 9, half = c.doubler ? 2 : 1, TT = T*half; void Vp;
      const dI = Sn*D*TT, x0 = 0, err0 = 0.3*dI, run = e0 => { const t = [0], y = [e0], ends = [e0]; let i = e0; for (let k = 0; k < per; k++) { const room = dI + Se*D*TT; let on = (room - i)/(Sn + Se); on = Math.min(Math.max(on, 0), TT); const pk = i + Sn*on; t.push(k*TT + on, (k + 1)*TT); i = pk - Sf*(TT - on); y.push(pk, i); ends.push(i); } return { t, y, ends }; }, s0 = run(x0), s1 = run(err0), [lo, hi] = UI.range([s0.y, s1.y], 0.1);
      const kp = 1/(TT), xs = q => q.map(z => z*kp), tooMuch = Math.abs(al) > 1;
      if (!B.contains(pb.svg)) B.append(pb.head, pb.svg);
      pb.set({ alt: "Sensed current with and without a disturbance", x: { min: 0, max: per, label: "period", step: 1 }, panels: [{ h: 175, y: { min: lo, max: hi + 0.2*(hi - lo), unit: "V", label: "sensed current" }, lines: [{ x: xs(s0.t), y: s0.y, c: "gray", dash: "5 4", w: 1.6, name: "steady state" }, { x: xs(s1.t), y: s1.y, c: "verm", w: 2, name: "with an error at the start" }] }] });
      UI.put(said2, h("span", { html: UI.rich(tooMuch ? "Every period turns the error around and makes it **" + S(Math.abs(al), "", 3) + " times** as large. This is the subharmonic oscillation." : "Every period leaves " + S(100*Math.abs(al), "", 2) + " % of the error" + (al > 0 ? " and turns its sign." : ".") + (Math.abs(al) < 0.35 ? " It is gone after two or three periods." : Math.abs(al) > 0.7 ? " It rings for many periods." : "")) }));
      // Qp over the input voltage, with the ramp and without
      const V1 = 0.7*v.Vg1, V2 = 1.15*v.Vg2, xsV = P.linspace(Math.max(V1, kind === "buck" || kind === "flybuck" ? 1.03*v.Vo : V1), kind === "boost" ? Math.min(V2, 0.97*v.Vo) : V2, 40), qp = se => xsV.map(Vg => { try { const q = P.collect(() => P.KIND[kind].make(Object.assign({}, v, { Se: se, Dmax: kind === "clamp" ? v.Dmax : 0.999, tb: 0 }), { Vg, Io: v.Io })).value; return q.ccm && q.mcDp > 0.5 ? Math.min(q.Qp, 9) : NaN; } catch (e) { return NaN; } });
      const lines = [{ x: xsV, y: qp(v.Se), c: "blue", w: 2.4, name: v.Se > 0 ? "with your ramp" : "without a ramp" }]; if (v.Se > 0) lines.push({ x: xsV, y: qp(0), c: "verm", w: 1.6, dash: "7 3", name: "without a ramp" });
      const top = 4, edge = lines[0].y.findIndex(q => !Number.isNaN(q)), marks = [{ type: "area", x0: v.Vg1, x1: v.Vg2, c: "blue" }, { type: "h", y: 1, c: "green", text: "1: a good middle", an: "end" }, { type: "h", y: 1.6, c: "amber" }, { type: "v", x: UI.S.pt.Vg, c: "gray" }]; if (edge > 0) marks.push({ type: "area", x0: xsV[0], x1: xsV[edge], c: "verm" }, { type: "note", x: xsV[0], y: 3.4, dx: 5, text: "unstable", c: "verm" });
      pc.set({ alt: "Q of the double pole over the input voltage", x: { min: xsV[0], max: xsV[xsV.length - 1], unit: "V", label: "input voltage" }, panels: [{ h: 170, y: { min: 0, max: top }, lines, marks }] });
    });
  } });

  /* What the comparator sees over two clock periods: the sensed signal, and from every clock until the switch is off the control
     voltage less the ramp, which starts anew with the clock. A wave of one clock period T is drawn twice; one that takes two of them,
     because its two half-cycles take turns, fills the picture by itself. */
  UI.twice = (W, T, y) => { const each = Math.round(W.T/T), out = []; for (let k = 0; k < 2/each; k++) for (let i = 0; i < y.length; i++) out.push(y[i]); return out; };
  UI.comparator = (W, T, td, Se) => {
    const each = Math.round(W.T/T), t = [], cs = [], cmd = [], trips = [], clocks = [0, T]; for (let k = 0; k < 2/each; k++) for (let i = 0; i < W.t.length; i++) { t.push(W.t[i] + k*W.T); cs.push(W.cs[i]); }
    clocks.forEach((t0, n) => {
      const own = P.mod(n, each)*T, trip = W.trips[P.mod(n, each)] - own, end = trip + td, at = x => { let i = 1; while (i < W.t.length - 1 && W.t[i] < own + x) i++; const a = W.t[i - 1], b = W.t[i]; return b > a ? W.vc[i - 1] + (W.vc[i] - W.vc[i - 1])*(own + x - a)/(b - a) : W.vc[i]; };
      trips.push(t0 + trip); for (let k = 0; k <= 24; k++) { const x = end*k/24; cmd.push([t0 + x, at(x) - Se*x]); } cmd.push([t0 + end, NaN]);
    });
    return { t, cs, cmd, trips, clocks };
  };

  // ---------------------------------------------------------------- the plant and its models
  const MODELS = [
    { id: "ideal", name: "Ideal current source", c: "gray", dash: "2 4", w: 1.8, ref: "@3.2", what: "The inductor delivers exactly the commanded current. What is left is the output capacitor with its ESR and the load.", what2: "The inductor delivers exactly the commanded current. What is left is both filter stages and the load.", leaves: "The ripple, the ramp, and everything that happens once per period.", good: "Good for a first idea of the slope." },
    { id: "factored", name: "Hand formula", c: "green", dash: "8 3 2 3", w: 1.8, ref: "sec:models", what: "One gain, one pole, one zero, and the double pole at half the switching frequency: $K_{dc}\\,(1+s/\\omega_z)/(1+s/\\omega_p)\\cdot F_h(s)$.", leaves: "How the poles shift each other, and what the line does.", leaves2: "How the poles shift each other, the resonance of the second filter stage, and what the line does.", good: "Good for a design on paper." },
    { id: "pocket", name: "Pocket model", c: "purple", dash: "7 3", w: 1.9, ref: "sec:models", what: "The averaged power stage with the sampling gain $H_e(s)$ and two constants $k_f$ and $k_r$, solved without shortcuts.", leaves: "That the feedforward gains change with frequency, and what the sampler folds back.", good: "Good for the loop up to half the switching frequency, together with the rule for $\\kappa$. Poor for the line response above a few kilohertz." },
    { id: "refined", name: "Refined model", c: "verm", dash: "12 3", w: 1.9, ref: "sec:refined", what: "The same block diagram with $k_f$ and $k_r$ as functions of frequency.", leaves: "The sidebands that every sampler makes.", good: "Good up to half the switching frequency, for buck and forward converters." },
    { id: "exact", name: "Exact model", c: "blue", dash: "", w: 2.6, ref: "sec:exact", what: "The switched circuit itself, followed through one period and linearized about it. No averaging and no approximation.", leaves: "Only what the circuit leaves out: ringing, saturation, a duty limit that is reached.", good: "Good at every frequency, for small signals." }
  ];
  UI.MODELS = MODELS;
  /* The responses of all models at the frequencies of the exact one: {id: {Gvc, Gvg, Zo}} as {re, im}. */
  UI.ladder = (X, c) => {
    const out = { exact: { Gvc: X.Gvc, Gvg: X.Gvg, Zo: X.Zo } }, f = X.f, run = (id, fun) => { try { const q = f.map(x => { try { return fun(P.jw(x)); } catch (e) { return [null, null, null]; } }); if (q.some(z => z[0])) out[id] = { Gvc: UI.cplx(q.map(z => z[0])), Gvg: UI.cplx(q.map(z => z[1])), Zo: UI.cplx(q.map(z => z[2])) }; } catch (e) { /* this model has no answer here */ } };
    if (P.handless(c)) return out; run("ideal", s => P.ideal(c, s)); run("factored", s => [P.factored(c, s), null, null]); run("pocket", s => P.pocket(c, s)); if ((c instanceof P.Buck || c instanceof P.Forward) && c.ccm) run("refined", s => P.refined(c, s));
    return out;
  };
  const QUANT = { Gvc: ["Control to output", "V/V", "What the voltage loop has to work with: how the output answers the control voltage."], Zo: ["Output impedance", "\u03a9", "How far the output gives way when the load current changes, with the current loop closed and the control voltage held."], Gvg: ["Input to output", "V/V", "How much of a disturbance of the input voltage reaches the output, with the control voltage held."] };
  UI.pages.push({ id: "plant", title: "Plant and models", build(m) {
    const kind = UI.S.design.kind; let what = "Gvc", meas = {}, busy = false;
    head(m, "The plant, from the simplest model to the exact one", "Five models of the same converter, and a measurement on the switching simulation as the judge. Look where they part, and take the simplest one that is still right where you need it.");
    const A = h("div"), B = h("div"), tab = h("div"), about = h("p.why"), loop = h("div"), dia = h("div"), info = h("div"), C = h("div"), btn = h("button.btn", { type: "button" }), prog = h("div.bar2", { style: "flex:1;min-width:80px" }, h("i"));
    m.append(h("section.card", h("div.row", UI.seg("Response", Object.keys(QUANT).map(k => [k, QUANT[k][0]]), () => what, k => { what = k; UI.live.forEach(f => f()); }), h("span.push"), btn, prog), about, UI.point(), h("figure", A), h("h3", { style: "margin-top:.6rem" }, "What the simpler models get wrong"), h("figure", B, h("figcaption", { html: UI.rich("Each model less the exact one. The shaded band is 1 dB and 5\u00b0.") }))),
      h("section.card", { style: "margin-top:1.1rem" }, h("h3", "The five models"), tab), h("section.card", { style: "margin-top:1.1rem" }, h("h3", "Inside the model: the block diagram with your numbers"), h("p.why", { html: UI.rich("Tap a block to see what it stands for.") }), h("div.cols.even", h("div", dia, info), h("figure", C, h("figcaption", { html: UI.rich("The sampling gain $H_e$, the loop gain $T_i$ of the current loop, and what is left when it is closed: $F_h$. Its value at half the switching frequency is $Q_p$.") })))),
      h("section.card", { style: "margin-top:1.1rem" }, h("h3", "What each of them would tell you about the voltage loop"), loop));
    const pa = new UI.Plot(A, { toggle: off => { pb.off = off; pb.draw(); } }), pb = new UI.Plot(B), pc = new UI.Plot(C); let block = null; const diagram = new UI.Diagram(dia, id => { block = id; blocks(); });
    const blocks = () => {
      const c = UI.R.op && UI.R.op.c;
      const clear = () => { diagram.key = null; UI.clear(dia); UI.clear(info); pc.none(); };
      if (!c) { clear(); return; }
      let q; try { q = P.blocks(kind, UI.R.v, c); } catch (e) { clear(); return; } if (!q.type) { UI.put(dia, h("p.dim", { text: q.why })); diagram.key = null; UI.clear(info); pc.none(); C.parentNode.style.display = "none"; return; } const keys = UI.diagramKeys(q); if (!keys.includes(block)) block = keys.includes("He") ? "He" : keys.includes("Fh") ? "Fh" : keys[0]; diagram.set(q, block); const b = q.blocks[block];
      info.innerHTML = '<div class="blkinfo"><h4>' + UI.esc(b.title) + " " + UI.ref(b.ref) + "</h4><p>" + UI.rich(b.text) + '</p><div class="eq">' + (b.tex ? UI.math(b.tex, true) : "") + b.rows.map(r => UI.eq(r, q.w)).join('<div style="height:.3rem"></div>') + "</div></div>";
      C.parentNode.style.display = q.type === "packet" ? "none" : ""; if (q.type === "packet") return;
      const T = c.Ts*(c.doubler ? 2 : 1), f = P.logspace(0.005/T, 0.98/T, 160), z = f.map(x => P.diagramGvc(q, c, x, true)), get = k => UI.cplx(z.map(y => y[k])), lines = k => [["He", "sampling gain", "verm", "8 3"], ["Ti", "current loop, open", "gray", "2 3"], ["Fh", "current loop, closed", "blue", ""]].map(([id, name, col, dash]) => ({ x: f, y: k ? UI.deg(get(id), id === "He" ? 90 : 0) : UI.dB(get(id)), c: col, dash, w: id === "Fh" ? 2.4 : 1.8, name, id })), half = { type: "v", x: 0.5/T, c: "gray" }, dBx = { unit: "dB", say: y => S(y, "dB") }, dgx = { unit: "\u00b0", say: y => S(y, "\u00b0") };
      pc.set({ alt: "Sampling gain and current loop", x: { min: f[0], max: f[f.length - 1], log: true, unit: "Hz", label: "frequency" }, panels: [{ h: 190, y: Object.assign({ min: -30, max: 40, step: 10, label: "magnitude" }, dBx), lines: lines(false), marks: [half, { type: "h", y: 0, c: "gray" }].concat(c.Qp > 0 ? [{ type: "note", x: 0.5/T, y: Math.min(36, 20*Math.log10(c.Qp)), dx: 6, dy: -8, text: "Q\u209a = " + S(c.Qp, "", 2), c: "blue" }] : []) }, { h: 150, y: Object.assign({ min: -270, max: 0, step: 90, label: "phase" }, dgx), lines: lines(true), marks: [half] }] });
    };
    const keyNow = () => JSON.stringify([UI.R.v, UI.S.pt, what]);
    btn.addEventListener("click", async () => {
      if (busy) { UI.stop("long"); return; } const Fs = UI.R.v.Fs, k = keyNow(), n = 13; busy = true; label2(); const f = P.logspace(Fs/600, 0.93*Fs, n).map(x => Math.abs(x - Fs/2) < 0.02*Fs ? 0.46*Fs : x);
      try { const r = await UI.run("measure", { kind, v: UI.R.v, pt: UI.S.pt, what, f }, "long", (part, extra) => { if (keyNow() !== k) return; meas = { k, r: extra }; prog.firstChild.style.width = 100*part + "%"; draw(); }); if (keyNow() === k) { meas = { k, r }; if (r.left > 0.01) UI.say("This converter forgets its start so slowly that the points may be off by a few percent."); } } catch (e) { if (e.message !== "replaced" && A.isConnected) UI.dialog("No measurement here", h("p", { text: e.message[0].toUpperCase() + e.message.slice(1) + "." }), h("button.btn.main", { type: "button", text: "Close", onclick: ev => ev.target.closest("dialog").close() })); }
      busy = false; prog.firstChild.style.width = 0; label2(); if (A.isConnected) draw();
    });
    const label2 = () => { btn.textContent = busy ? "Stop" : "Measure on the simulation"; prog.style.visibility = busy ? "visible" : "hidden"; }; label2();
    const draw = () => {
      const X = UI.ready() ? UI.X : null, R = UI.R;
      about.innerHTML = UI.rich(QUANT[what][2]);
      btn.disabled = !busy && !X;
      if (!X?.f || !R.op?.c) {
        pa.none(); pb.none(); UI.clear(loop);
        UI.put(tab, h("p.dim", UI.Xold ? "Computing the exact response…" : "No operating point. " + (UI.X?.error || "")));
        return;
      }
      const c = R.op.c, Fs = 1/c.Ts, L = UI.ladder(X, c), f = X.f, unit = QUANT[what][1], mags = [], phs = [], dm = [], dp = [], ex = L.exact[what], zeroLine = what === "Gvg" && Math.max(...UI.dB(ex)) < -200;
      const em = UI.dB(ex), ep = UI.deg(ex, what === "Gvg" ? 180 : 90), rows = [], fx = X.fx, near = q => { let k = 0; f.forEach((x, i) => { if (Math.abs(Math.log(x/q)) < Math.abs(Math.log(f[k]/q))) k = i; }); return k; }, ix = isFinite(fx) ? near(fx) : near(Fs/20);
      for (const q of MODELS) {
        const z = L[q.id] && L[q.id][what], none = !z || z.re.every(x => Number.isNaN(x) || x === 0); if (none) { rows.push({ q, none: true }); continue; }
        const a = UI.dB(z), raw = UI.deg(z, what === "Gvg" ? 180 : 90), off = 360*Math.round((raw[4] - ep[4])/360), b = raw.map(x => x - off), e1 = a.map((x, i) => x - em[i]), e2 = b.map((x, i) => { let y = x - ep[i]; y -= 360*Math.round(y/360); return y; });
        mags.push({ x: f, y: a, c: q.c, dash: q.dash, w: q.w, name: q.name, id: q.id }); phs.push({ x: f, y: b, c: q.c, dash: q.dash, w: q.w, name: q.name, id: q.id });
        if (q.id !== "exact") { dm.push({ x: f, y: e1, c: q.c, dash: q.dash, w: q.w, name: q.name, id: q.id }); dp.push({ x: f, y: e2, c: q.c, dash: q.dash, w: q.w, name: q.name, id: q.id }); }
        const get = (y, x) => UI.at({ x: f, y }, x, true), xx = isFinite(fx) ? fx : f[ix], xh = 0.45*Fs; let good = f.findIndex((x, i) => !(Math.abs(e1[i]) <= 1 && Math.abs(e2[i]) <= 5)); if (good > 0) { const i = good, part = (y, lim) => { const a = Math.abs(y[i - 1]), b = Math.abs(y[i]); return b > lim ? (lim - a)/(b - a) : 1; }, t = Math.min(part(e1, 1), part(e2, 5)); good = f[i - 1]*Math.pow(f[i]/f[i - 1], isFinite(t) ? t : 0); }
        rows.push({ q, a: get(a, xx), b: get(b, xx), e1: get(e1, xx), e2: get(e2, xx), h1: get(e1, xh), h2: get(e2, xh), good: good < 0 ? f[f.length - 1] : good });
      }
      const dots = [], dots2 = [], dd = [], dd2 = []; if (meas.r && meas.k === keyNow() && meas.r.f.length) { const g = UI.dB(meas.r), hh = meas.r.f.map((x, i) => { let y = Math.atan2(meas.r.im[i], meas.r.re[i])*180/PI; const e = UI.at({ x: f, y: ep }, x, true); return y - 360*Math.round((y - e)/360); }), o = { x: meas.r.f, c: "black", hollow: true, name: "measured on the simulation", id: "meas" }; dots.push(Object.assign({ y: g }, o)); dots2.push(Object.assign({ y: hh }, o)); dd.push(Object.assign({}, o, { y: g.map((y, i) => y - UI.at({ x: f, y: em }, o.x[i], true)) })); dd2.push(Object.assign({}, o, { y: hh.map((y, i) => y - UI.at({ x: f, y: ep }, o.x[i], true)) })); }
      const marks = [{ type: "v", x: Fs/2, c: "gray", text: "half of F\u209b", dy: 15, an: "end" }]; if (isFinite(fx)) marks.push({ type: "v", x: fx, c: "green", text: "crossover", dy: 15, an: "end" }); const bare = marks.map(q => Object.assign({}, q, { text: null }));
      const main = mags.filter(q => q.id !== "ideal"), [lo, hi] = UI.range((zeroLine ? mags : main).map(q => q.y.filter(y => y > -160)), 0.06, 10), [p0, p1] = UI.range(phs.map(q => q.y), 0.02, 45), xax = { min: f[0], max: f[f.length - 1], log: true, unit: "Hz", label: "frequency" }, dB = { unit: "dB", say: y => S(y, "dB") }, dg = { unit: "\u00b0", say: y => S(y, "\u00b0") };
      pa.set({ alt: QUANT[what][0] + " of all models", x: xax, panels: [{ h: 230, y: Object.assign({ min: lo, max: hi, label: "magnitude in dB" + (unit === "\u03a9" ? " of 1 \u03a9" : "") }, dB), lines: mags, dots, marks }, { h: 170, y: Object.assign({ min: Math.max(p0, -540), max: Math.min(p1, 270), label: "phase", step: p1 - p0 > 300 ? 90 : 45 }, dg), lines: phs, dots: dots2, marks: bare }] });
      pb.set({ alt: "Differences of the models", legend: false, x: xax, panels: [{ h: 120, y: Object.assign({ min: -6, max: 6, step: 3, label: "error in dB" }, dB), lines: dm, dots: dd, marks: [{ type: "area", y0: -1, y1: 1, c: "green" }, ...bare] }, { h: 120, y: Object.assign({ min: -40, max: 40, step: 20, label: "error of the phase" }, dg), lines: dp, dots: dd2, marks: [{ type: "area", y0: -5, y1: 5, c: "green" }, ...bare] }] });
      const sw = q => '<span class="sw"><svg width="30" height="10"><path class="line c-' + q.c + '" d="M1 5H29"' + (q.dash ? ' stroke-dasharray="' + q.dash + '"' : "") + ' stroke-width="' + q.w + '"/></svg></span>', sg = (x, u) => (x > 0 ? "+" : "") + S(Math.abs(x) < 0.05 ? 0 : x, u), at = isFinite(fx) ? S(fx, "Hz") : S(f[ix], "Hz");
      UI.put(tab, UI.table(["Model", "at " + at, "off by", "off at 0.45 " + UI.math("F_s"), "within 1 dB and 5\u00b0 up to"], rows.map(r => r.none ? [sw(r.q) + r.q.name, "\u2013", "\u2013", "\u2013", "says nothing here"] : [sw(r.q) + r.q.name, S(r.a, "dB") + ", " + S(r.b, "\u00b0"), r.q.id === "exact" ? "\u2013" : sg(r.e1, "dB") + ", " + sg(r.e2, "\u00b0"), r.q.id === "exact" ? "\u2013" : sg(r.h1, "dB") + ", " + sg(r.h2, "\u00b0"), r.q.id === "exact" ? "everywhere" : r.good === 0 ? "nowhere" : r.good >= f[f.length - 1]*0.999 ? "everywhere" : S(r.good, "Hz") + " (" + S(r.good/Fs, "", 2) + "\u202f" + UI.math("F_s") + ")"])));
      tab.append(h("div.cards2.d1only", { style: "margin-top:1rem" }, MODELS.map(q => h("div", h("h4", { html: sw(q) + " " + q.name + " " + UI.ref(q.ref) }), h("p", { html: UI.rich(R.v.two && q.what2 || q.what) }), h("p.dim", { html: UI.rich("It leaves out: " + (t => t.charAt(0).toLowerCase() + t.slice(1))(R.v.two && q.leaves2 || q.leaves) + " " + q.good) })))));
      // the same compensator with every model: where they put the crossover and the margins
      { const sense = R.op.opt.sense, lim = (c.N || 1)*Fs/2, A = f.map(x => { const s = P.jw(x); return P.Aof(R.op.comp, s).mul(P.heard(c, sense, s, R.op.opt.line)); }), says = z => { const T = UI.cplx(f.map((x, i) => A[i].mul(P.cx(z.re[i], z.im[i])))), a = UI.dB(T), b = UI.deg(T, 0), cr = (y, lev) => { for (let i = 1; i < f.length && f[i] <= lim*1.0001; i++) if (y[i - 1] > lev && y[i] <= lev) return f[i - 1]*Math.pow(f[i]/f[i - 1], (y[i - 1] - lev)/(y[i - 1] - y[i])); return null; }, x0 = cr(a, 0), g0 = cr(b, -180); return [x0, x0 ? 180 + UI.at({ x: f, y: b }, x0, true) : null, g0 ? -UI.at({ x: f, y: a }, g0, true) : null]; };
        const crossings = UI.loopCrossingRows(X.cross), first = crossings.first;
        const out = MODELS.filter(q => L[q.id]?.Gvc).map(q => {
          const exact = q.id === "exact";
          const [fx, pm, gm] = exact ? [first?.f, first?.pm, X.gm] : says(L[q.id].Gvc);
          return [sw(q) + q.name, fx ? S(fx, "Hz") : "–", Number.isFinite(pm) ? S(pm, "°") : "–",
            exact ? "<b>" + (X.stable ? S(gm, "dB") : "unstable") + "</b>" : gm === null ? "No crossing" : S(gm, "dB")];
        });
        UI.put(loop, UI.table(["", "First fall", "Signed PM there", "Gain margin"], out, "facts"),
          crossings.rows.length > 1 ? UI.loopCrossingTable("Exact voltage loop", crossings) : null,
          h("p.why", { html: UI.rich("The exact model uses sampled gain margin. Simpler models estimate gain margin at the first falling −180° crossing of signed T (0° on the return plot). The rule $\\kappa\\,(2f_x/F_s)\\,Q_p\\le0.3$ brings sampling into a design by hand [[sec:kappa]].") }));
      }
      const w = R.w, pl = P.plant(c); if (!P.handless(c)) tab.append(h("div.d2", { style: "margin-top:.8rem" }, h("h4", "Constants of the hand formula, at this operating point"), UI.table(["", "", ""], [["Kr", pl.K, "", "dc gain"], ["wp", pl.wp/2/PI, "Hz", "pole, as a frequency"], ["wz", pl.wz/2/PI, "Hz", "ESR zero"], pl.wrz ? ["wrz", pl.wrz/2/PI, "Hz", "right-half-plane zero"] : null, c.ccm ? ["Qp", c.Qp, "", "Q of the double pole"] : null, pl.Rx ? ["Rx", pl.Rx, "\u03a9", "output resistance of the current source"] : null].filter(Boolean).map(q => [UI.sym(q[0]), S(q[1], q[2]), { t: UI.esc(q[3]) }])))); void w;
    };
    UI.follow(() => { draw(); blocks(); });
  } });
})();

