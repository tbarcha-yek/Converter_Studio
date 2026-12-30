
/* parts.js - what the pages are built from: values that can be set, choices, steps with their formulas, tables, checks. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P;
  const PRE = { H: ["n", "\u00b5", "m", ""], F: ["p", "n", "\u00b5", "m", ""], "\u03a9": ["\u00b5", "m", "", "k", "M"], V: ["m", "", "k"], A: ["m", "", "k"], Hz: ["", "k", "M"], s: ["n", "\u00b5", "m", ""], "V/s": ["", "k", "M", "G"], S: ["\u00b5", "m", ""], "V/A": ["m", ""], W: ["m", "", "k"] }, TEN = { f: 1e-15, p: 1e-12, n: 1e-9, "\u00b5": 1e-6, m: 1e-3, "": 1, k: 1e3, M: 1e6, G: 1e9 };
  const PART = { Rosc: P.e96, Rtn: P.e96, Rslp: P.e96, Rtop: P.e192, L: P.e12, Lm: P.e12, Lf: P.e12, C: P.e12, Cf: P.e12, Cd: P.e12, Cdf: P.e12, Ccl: P.e12, Cfs: P.e12, Rfs: P.e96, Rrt: P.e12, Rsh: P.shuntDown, C1: P.e12, C2: P.e12, C21: P.e12, R1: P.e96, R2: P.e96, RLED: P.e96, Rcl: P.e96, Ch: P.e12 };
  UI.live = [];                                    // what has to follow a change of the design: functions, called by UI.refresh
  const onLive = f => { UI.live.push(f); f(); };
  UI.follow = onLive;

  /* A field for a number with its unit. o: {get, set, unit, label, sym, own(): is it the user's, auto(): the recipe's value,
     clear(), slide: [lo, hi] as factors of auto, or {min, max, step}, int, note, check(x): what is wrong with x, or null}. Whatever way a
     value comes in, typed or by another unit, it goes through the same check. */
  UI.number = o => {
    const id = "f" + (UI.count = (UI.count || 0) + 1), pre = PRE[o.unit], inp = h("input", { type: "text", id, "aria-label":o.label, inputmode: "decimal", autocomplete: "off", spellcheck: "false", "aria-describedby": id + "s" }), sel = pre ? h("select.unit", { "aria-label": "Unit for "+o.label }, pre.map(q => h("option", { value: q, text: q + o.unit }))) : h("span.unit", { text: o.unit || "" }), src = h("div.src", { id: id + "s" }), lab = h("label", { for: id, html: (o.sym ? o.sym + " " : "") + UI.esc(o.label) }), box = h("div.field", lab, h("div.in", inp, sel), src); let slider = null, wrong = null;       // wrong: [the value of the design when a wrong one was typed]
    if(o.key)inp.dataset.field=o.key;
    const bad = text => { wrong = [o.get()]; inp.setAttribute("aria-invalid", "true"); UI.put(src, h("b", { role:"alert", text:text+" Previous value still applied." })); src.style.display = ""; };
    const commit = x => { const why = o.check ? o.check(x) : Number.isFinite(x) ? null : "Not a number."; if (why) { bad(why); return; } wrong = null; inp.removeAttribute("aria-invalid"); o.set(x); };
    const take = () => {
      const t = inp.value.trim(); if (t === "" && o.clear) { wrong = null; o.clear(); return; }
      const r = P.read(t, o.unit); if (r.why) { bad(r.why); return; } commit(r.bare && pre ? Number((r.x*TEN[sel.value]).toPrecision(14)) : r.x);        // a number alone is in the unit beside the field
    };
    let cancel=false;inp.addEventListener("change",()=>{if(!cancel)take()}); inp.addEventListener("keydown", e => { if(e.key==="Enter"){e.preventDefault();inp.blur();if(wrong)take()} if(e.key==="Escape"){e.preventDefault();e.stopPropagation();cancel=true;put(true);inp.blur();cancel=false} }); inp.addEventListener("focus", () => inp.select()); inp.addEventListener("blur", () => put());
    if (pre) sel.addEventListener("change", take);
    if (o.slide) {
      slider = h("input", { type: "range", min: 0, max: 1000, step: 1, "aria-label": o.label + ", slider" }); box.append(h("div.slide", slider));
      const ends = () => { const s = o.slide; if (!Array.isArray(s)) return [s.min, s.max, s.log]; const a = o.auto(); const m = a > 0 ? a : o.get() || 1; return [m*s[0], m*s[1], true]; };
      slider.addEventListener("input", () => { const [a, b, lg] = ends(), q = slider.value/1000; let x = lg ? a*Math.pow(b/a, q) : a + (b - a)*q; x = o.round ? o.round(x) : P.sig(x, 3); o.set(x, true); });
      slider.follow = () => { const [a, b, lg] = ends(), x = o.get(); slider.value = Math.round(1000*Math.min(1, Math.max(0, lg ? Math.log(Math.max(x, 1e-30)/a)/Math.log(b/a) : (x - a)/(b - a)))); };
    }
    const put = force => {
      const x = o.get(), own = o.own && o.own(); box.classList.toggle("mine", !!own);
      if (slider && document.activeElement !== slider) slider.follow();
      if (!force && (document.activeElement === inp || wrong && Object.is(wrong[0], x))) return;                              // what is typed stays, and so does the word on a wrong value
      wrong = null; inp.removeAttribute("aria-invalid");
      if (!has(x) || Number.isNaN(x)) { inp.value = ""; inp.placeholder = "\u2013"; } else if (pre) { let [n, u] = P.eng(x, o.unit, 4); u = u.slice(0, u.length - o.unit.length); if (x === 0 && o.zero === 1e-3 && o.unit === "Ω") u = "m"; if (!pre.includes(u)) { u = x === 0 ? (P.eng(o.auto && o.auto() || o.zero || 1, o.unit)[1].replace(o.unit, "")) : pre.reduce((a, q) => Math.abs(Math.log(TEN[q]/x)) < Math.abs(Math.log(TEN[a]/x)) ? q : a); if (!pre.includes(u)) u = ""; n = P.plain(x/TEN[u], 4); } inp.value = n.replace("\u2212", "-"); if (document.activeElement !== sel) sel.value = u; } else inp.value = o.int ? String(x) : P.plain(x, 4).replace("\u2212", "-");
      UI.clear(src); const a = o.auto ? o.auto() : null;
      if (own && has(a) && !Number.isNaN(a)) src.append(h("span", "Auto estimate  " + P.show(a, o.unit)), h("button.link", { type: "button", text: "Use auto", title: "Use the calculated value for this field", onclick: () => o.clear() }));
      if (o.note) { const t = o.note(); if (t) src.append(h("span", { html: UI.rich(t) })); }
      src.style.display = src.childNodes.length ? "" : "none";
    };
    onLive(() => put()); return box;                 // not onLive(put): the refresh passes an argument of its own, and what is being typed has to stay
  };
  /* The field of a value of the design. */
  const SLIDE = { L: [0.2, 5], C: [0.1, 10], fx: [0.2, 5], Ri: [0.1, 5], Se: [0.05, 10], Lm: [0.2, 5], Rc: [0.05, 20], kz: { min: 0.3, max: 10, log: true }, rip: { min: 0.05, max: 1 }, Qpt: { min: 0.3, max: 2 }, CTR: { min: 0.2, max: 4, log: true }, Rd: [0.05, 20], Cd: [0.05, 10], Rdf: [0.05, 20], Cdf: [0.05, 10], Rsh: [0.2, 5], fa: [0.05, 20], Rfs: [0.1, 10], ke: { min: 0.5, max: 1.5 }, Rrt: [0.1, 10], Vzt: [0.2, 10] };
  /* What is wrong with a value of the design, by the rules that hold for it alone and by what stands beside it. */
  /* A value that a part makes is what the part gives. Where that is not what was wanted, the field says so. */
  const madeNote = { Se: v => v.ic && Math.abs(v.Se - v.Se0) > 5e-3*v.Se ? (v.Se0 > 0 ? P.show(v.Se0, "V/s") + " is wanted. " : "None is needed. ") + "This is what the resistor at SLOPE gives." : null };
  const wrongFor = (key, x) => {
    const v = UI.R.v, why = P.refuse(key, x) || P.outside(key, x, v); if (why || !v) return why; const shifted = ["clamp", "psfb"].includes(UI.S.design.kind) && v.rect === "sr";
    if (shifted && key === "tsr" && x > v.tdz) return "Has to be " + P.show(v.tdz, "s") + " or less, the dead time of the primary side: a rectifier would turn off late.";
    if (shifted && key === "tdz" && has(UI.S.design.own.tsr) && x < v.tsr) return "Has to be " + P.show(v.tsr, "s") + " or more, the dead time of the rectifiers: they would turn off late.";
    if (key === "Vref" && x > v.Vo) return "Has to be " + P.show(v.Vo, "V") + " or less: a divider can only make the output voltage smaller.";
    return null;
  };
  /* as: another name for the same value, that of a pin for example. A value that a part makes is its user's own if the part is. */
  UI.field = (key, as) => { const name = typeof as === "string" ? as : key, s = P.SYM[name], S = UI.S, int = P.WHOLE.has(key), made = P.MADE[key] || []; return UI.number({ key, unit: s[1], label: s[2], sym: UI.sym(name), get: () => UI.R.v ? UI.R.v[key] : NaN, set: (x, live) => UI.set(key, x, live), own: () => { const o = S.design.own, x = UI.R.v ? UI.R.v[key] : o[key]; return (has(o[key]) || UI.R.v && UI.R.v.ic && made.some(k => has(o[k]))) && !(UI.R.auto && Math.abs(x - UI.R.auto[key]) <= 1e-6*Math.abs(UI.R.auto[key])); }, auto: () => UI.R.auto ? UI.R.auto[key] : null, clear: () => UI.set(key, null), slide: SLIDE[key], round: PART[key] || (int ? Math.round : null), int, zero: key === "tx" ? 1e-6 : ["RL", "RLf"].includes(key) ? 1e-3 : null, check: x => wrongFor(key, x), note: madeNote[key] ? () => UI.R.v ? madeNote[key](UI.R.v) : null : null }); };
  UI.specField = (key, note) => { const s = P.SYM[key]; return UI.number({ key, unit: s[1], label: s[2], sym: UI.sym(key), get: () => UI.S.design.spec[key], set: x => UI.change(d => { d.spec[key] = x; if (key === "Io" && d.spec.Iom > x) d.spec.Iom = x; UI.anew(d, key); }, "spec:" + key), check: x => P.refuse(key, x), note: note ? () => note : null }); };

  // ---------------------------------------------------------------- choices
  UI.seg = (label, options, get, set, cls) => {
    const el = h("div.seg" + (cls ? "." + cls : ""), { role: "group", "aria-label": label }), bs = options.map(([v, t]) => { const b = h("button", { type: "button", html: UI.rich(String(t)), onclick: () => set(v) }); el.append(b); return [v, b]; });
    onLive(() => bs.forEach(([v, b]) => b.setAttribute("aria-pressed", String(get() === v)))); return el;
  };
  UI.pick = q => h("div.row", { style: "margin:.45rem 0" }, q.label ? h("span.dim", { text: q.label }) : null, UI.seg(q.label || q.key, q.options, () => UI.R.v ? UI.R.v[q.key] : null, v => UI.set(q.key, v === UI.R.auto[q.key] ? null : v), q.options.length > 4 ? "chips" : ""));
  UI.slider = (label, unit, get, set, ends) => { const val = h("b"), s = h("input", { type: "range", min: 0, max: 200, step: 1, "aria-label": unit === "V" ? "Input voltage" : "Load current" }); s.addEventListener("input", () => { const [a, b] = ends(); set(a + (b - a)*s.value/200); }); onLive(() => { const [a, b] = ends(), x = get(); val.textContent = P.show(x, unit, 3); s.disabled = !(b > a); if (document.activeElement !== s) s.value = b > a ? Math.round(200*(x - a)/(b - a)) : 200; }); return h("div", h("label", h("span", { html: label }), val), s); };
  /* The operating point at which the pages show the converter. */
  UI.point = () => { const v = () => UI.R.v || UI.S.design.spec; return h("div.card.flat.noprint", h("div.op", UI.slider("<span class=\"long\">Input voltage </span>" + UI.sym("Vg"), "V", () => UI.S.pt.Vg, x => UI.look({ Vg: P.sig(x, 3) }, "continuous"), () => [v().Vg1, v().Vg2]), UI.slider("<span class=\"long\">Load current </span>" + UI.math("I_o"), "A", () => UI.S.pt.Io, x => UI.look({ Io: P.sig(x, 3) }, "continuous"), () => [Math.min(v().Iom, v().Io), v().Io]))); };

  // ---------------------------------------------------------------- steps
  UI.eq = (r, w, spec) => {                        // one formula: with its symbols, and with numbers put in
    const s = P.SYM[r.l] || ["", "", ""], u = r.u || s[1], sym = r.sym || s[0], rel = r.rel || "="; let x = r.x ? r.x(w) : undefined;
    if (r.t) try { const y = P.evaluate(r.t, w); if (x === undefined) x = y; } catch (e) { /* the value is not there yet */ }
    if (x === undefined) x = w[r.l]; const num = P.texVal(x, u, 3), note = r.note ? '<span class="dim">\u2002' + UI.rich(r.note) + "</span>" : "";
    if (!r.t) return '<div class="nums"><span style="color:var(--eq)">' + UI.math(sym + " " + rel) + "</span> " + UI.math(num) + note + "</div>";
    const one = P.tex(r.t, null, w), two = P.tex(r.t, w), same = one === two; void spec;
    return UI.math((r.bare ? "" : sym + " " + rel + " ") + one, true) + '<div class="nums">' + UI.math((same ? "" : "\\displaystyle = " + two) + (rel === "\\ge" || !same ? " = " : " = ") + num) + note + "</div>";
  };
  const keysOf = rows => { const k = new Set(); rows.forEach(r => { if (P.SYM[r.l] && !r.sym) k.add(r.l); (r.t || "").replace(/\{[=#]?([A-Za-z][A-Za-z0-9]*)\}/g, (_, q) => { if (P.SYM[q]) k.add(q); }); }); return [...k]; };
  const VERDICT = {
    slew: (v, w) => !has(v.sup) ? null : v.sup >= v.need ? ["ok", "Fast enough. The loop decides about the dip."] : v.sup <= 0 ? ["bad", "No headroom at all. More turns on the secondary, or a higher duty limit."] : w.dipS + v.dR/2 <= v.dV ? ["ok", "The inductor sets the dip here, not the loop. Together with half the ripple it stays inside the " + P.show(v.dV, "V") + " allowed."] : ["warn", "The inductor sets the dip here, and with half the ripple it is deeper than the " + P.show(v.dV, "V") + " allowed. More secondary turns, a smaller inductor or a larger capacitor help. A faster loop does not."],
    second: v => {
      if (!v.two || !has(v.fr)) return null; const rhp = has(v.yrz), first = v.fb !== "load", y = P.show(v.yrz, "", 2);
      if (rhp) return v.yrz >= 2.5 ? ["ok", "The resonance lies at " + y + " times the right-half-plane zero. The loop hardly notices it."] : first && v.high <= 1.3 && v.fr < v.Fs/4 ? ["ok", "The resonance lies at only " + y + " times the right-half-plane zero, but the damping keeps it flat, and the fast part of the feedback comes from the first capacitor."] : ["warn", "The resonance lies at only " + y + " times the right-half-plane zero, where the loop still has gain. " + (first ? "A smaller second stage puts it higher, a better damping branch makes it flat." : "Take the fast part of the feedback from the first capacitor, or a smaller second stage.")];
      if (first) return ["ok", "The fast part of the feedback comes from the first capacitor. Its voltage lags its current by 90\u00b0 at the most, whatever the resonance does."];
      const x = v.fxE/v.fr*Math.max(v.Qr, 1); return ["warn", "The resonance stands inside the loop." + (x > 0.25 ? " Without the damping branch the crossover would have to come down to " + P.show(0.25*v.fr/Math.max(v.Qr, 1), "Hz") + " for 10 dB of gain margin." : "") + " Look at the gain margin on the page of the voltage loop, and look at it again for every capacitance that the load may add."];
    },
    cap: v => P.capSays(v), turns: v => P.turnsSay(v), chain: (v, w) => P.chainSays(UI.S.design.kind, v, w), reset: (v, w) => P.resetSays(v, w),
    dcm: v => !has(v.busy) ? null : v.busy < 0.97 ? ["ok", "The current is back at zero after " + P.fix(100*v.busy, 0) + " % of the period."] : v.busy < 1 ? ["warn", "The current is back at zero only after " + P.fix(100*v.busy, 0) + " % of the period: a little less input voltage or a little more load, and the conduction is continuous."] : ["bad", "The current does not come back to zero before the next period: this is continuous conduction, and the recipe does not hold. Take less than " + P.show(v.Lmax, "H") + "."],
    ontime: (v, w) => !(w.ton2 > 0) ? null : w.ton2 > 1.3*w.tmin ? ["ok", "Long enough. At light load it may still fall below, and then pulses are skipped."] : w.ton2 > w.tmin ? ["warn", "Long enough, but with little to spare."] : ["bad", "Too short: the controller cannot make this on-time. The output would rise until it skips pulses."]
  };
  const MARK = { ok: "\u2713", warn: "!", bad: "\u2715", info: "i" };
  UI.mark = k => h("span.st." + k, { text: MARK[k], "aria-label": { ok: "fine", warn: "look at this", bad: "a problem", info: "note" }[k] });
  /* A step as a card. get(): the step as it is now (its texts may depend on the values). */
  UI.step = (get, no) => {
    const s = get(), eqs = h("div"), ver = h("div"), card = h("section.card" + (s.designer ? ".d2" : ""), { id: "step-" + s.id }, h("h3", no ? h("span.no", { text: no }) : null, s.title, h("span", { html: UI.ref(s.ref) })), h("div.why", { html: "<p>" + UI.rich(s.why) + "</p>" }));
    (s.picks || []).forEach(q => card.append(UI.pick(q)));
    if (s.pic) { const pic = h("div.schem.chain"); let last = null; card.append(pic); const draw = () => { const v = UI.R.v, w = pic.clientWidth || card.clientWidth || 420, key = JSON.stringify([v, w]); if (!v || key === last) return; last = key; pic.innerHTML = UI.sensing(UI.S.design.kind, v, w); }; onLive(draw); if (!pic.clientWidth) requestAnimationFrame(draw); }
    const all = () => { const q = get(); return [q.rows, q.after || []]; };
    onLive(() => {
      const w = UI.R.w; if (!w) { UI.clear(eqs); return; }
      const [a, b] = all(), out = r => { try { return UI.eq(r, w); } catch (e) { return ""; } }; eqs.innerHTML = a.length || b.length ? '<div class="eq">' + a.map(out).join('<div style="height:.55rem"></div>') + (b.length ? (a.length ? '<div style="height:.4rem;border-bottom:1px solid var(--rule);margin-bottom:.4rem"></div>' : "") + b.map(out).join('<div style="height:.25rem"></div>') : "") + "</div>" : "";
      const q = s.verdict && VERDICT[s.verdict](UI.R.v, w); UI.clear(ver); if (q) ver.append(h("p.verdict", UI.mark(q[0]), h("span", { text: q[1] })));
    });
    card.append(eqs, ver);
    const keys = keysOf([...s.rows, ...(s.after || [])]); if (keys.length > 2) { const d = h("details.d1only", h("summary", "What do the symbols mean?")), body = h("div"); d.append(body); d.addEventListener("toggle", () => { if (d.open) body.innerHTML = "<table>" + keys.map(k => "<tr><td>" + UI.sym(k) + '</td><td class="t">' + UI.esc(P.SYM[k][2]) + "</td><td>" + (UI.R.w && has(UI.R.w[k]) && typeof UI.R.w[k] === "number" ? P.show(UI.R.w[k], P.SYM[k][1]) : "") + "</td></tr>").join("") + "</table>"; }); card.append(d); }
    if (s.bank) { const b = UI.bank(false); if (b) card.append(b); }
    if (s.keys.length) card.append(h("div.fields", s.keys.map(UI.field)));
    if (s.more && s.more.length) card.append(h("div.fields" + (s.designer ? "" : ".d2"), s.more.map(UI.field)));
    (s.fits || []).forEach(id => card.append(UI.fit(id)));
    if (s.box) card.append(h("div.d1only", { style: "margin-top:.6rem" }, UI.box(s.box[0], s.box[1])));
    if (s.tries && s.tries.length) card.append(UI.tries(() => get().tries));
    return card;
  };
  /* Things to try: buttons that change values. The last change can be taken back with one tap. */
  UI.tries = get => h("div.row.noprint", { style: "margin-top:.6rem" }, h("span.dim", "Try it:"), get().map((t, i) => h("button.btn.slim", { type: "button", html: UI.rich(t.text), onclick: () => { const q = get()[i]; UI.change(d => { (q.clear || []).forEach(k => delete d.own[k]); for (const k in q.set) d.own[k] = q.set[k]; UI.trackManual(d, Object.keys(q.set || {})); }); UI.say("Changed. Undo takes it back."); } })));

  UI.checkList = (list, go) => h("ul.checks", list.map(q => h("li", UI.mark(q.ok), h("div", h("span", { html: UI.rich(q.text) }), go && q.ok !== "ok" && q.page !== UI.S.page ? h("button.link", { type: "button", text: "Show me", style: "margin-left:.4rem", onclick: () => UI.go(q.page) }) : null))));
  /* Empties an element and puts something else into it. */
  UI.put = (el, ...kids) => { UI.clear(el); const add = k => { if (k === null || k === undefined || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.append(k); }; kids.forEach(add); return el; };
  UI.table = (head, rows, cls) => h("div.scroll", h("table" + (cls ? "." + cls : ""), h("thead", h("tr", head.map(x => h("th" + (x && x.t !== undefined ? ".t" : ""), { html: x && x.t !== undefined ? x.t : x })))), h("tbody", rows.map(r => h("tr" + (r.on ? ".on" : ""), (r.cells || r).map((c, i) => h("td" + (typeof c === "object" && c && c.t ? ".t" : ""), c && c.span ? { colspan: c.span, html: c.t } : c instanceof Node ? c : { html: typeof c === "object" && c ? c.t || c.h : i ? String(c) : String(c) })))))));
  UI.fig = (no, title, body, cap) => h("section.card", h("h3", title), h("figure", body, cap ? h("figcaption", { html: UI.rich(cap) }) : null));
})();

