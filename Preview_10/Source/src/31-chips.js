
/* chips.js - the pages and boxes for real parts: which chips, the resistor or capacitor beside every value of the design, the clocks, the
   output capacitor in pieces, the pins with what hangs on them, checks against the data sheets, losses and the list of parts. What it says comes
   from real.js and bank.js. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P, S = P.show, O = "\u03a9";
  const CHIP = '<svg viewBox="0 0 20 20" class="chipico" aria-hidden="true"><path d="M6 2.5h8v15H6zM6 6H2.5M6 10H2.5M6 14H2.5M14 6h3.5M14 10h3.5M14 14h3.5"/></svg>';
  const CAP = '<svg viewBox="0 0 20 20" class="chipico" aria-hidden="true"><path d="M10 2v6.2M3.5 8.2h13M3.5 11.8h13M10 11.8V18"/></svg>';
  UI.CHIP = CHIP;
  const nameOf = (v, chip) => v[{ c: "ic", g: "ig", q: "iq" }[chip]], WHERE = { need: "Requirements", stage: "Power stage", current: "Current loop", voltage: "Voltage loop" };
  const EXACTLY = "The chips decide some values of the design. For the others they need resistors and capacitors at their pins.";

  // ---------------------------------------------------------------- one value and its parts
  const formulas = (rows, w) => rows.map(r => { try { return UI.eq(r, w); } catch (e) { return ""; } }).filter(Boolean).join('<div style="height:.45rem"></div>'), block = (el, rows, w) => { const t = rows && rows.length ? formulas(rows, w) : ""; el.style.display = t ? "" : "none"; if (el.told !== t) { el.told = t; el.innerHTML = t; } };
  /* What the checks against the data sheets say about one part, beside it: what is wrong, and what is close. id: that of its card. */
  const says = id => { const el = h("div.fitsays"); let told = null; UI.follow(() => { const list = UI.checks().filter(q => q.fit === id && (q.ok === "bad" || q.ok === "warn")).sort((a, b) => (b.ok === "bad") - (a.ok === "bad")), key = JSON.stringify(list); if (key === told) return; told = key; el.style.display = list.length ? "" : "none"; UI.put(el, list.map(q => h("p.verdict", UI.mark(q.ok), h("span", { html: UI.rich(q.text) })))); }); return el; };
  /* What stands at a pin and why: from the value to the part, the part itself, and what it gives. whole: as a card with its own title, on the
     page of the real parts; otherwise as a box inside the step that the value belongs to. */
  UI.fit = (id, whole) => {
    const get = () => P.fits(UI.R.v).find(f => f.id === id), f0 = get(); if (!f0) return null; const v0 = UI.R.v, words = (el, s) => { const t = s || ""; el.style.display = t ? "" : "none"; if (el.told !== t) { el.told = t; el.innerHTML = UI.rich(t); } };
    const why = h("p.why"), want = h("div.eq"), gives = h("div.eq"), out = h("div.gives", h("div.givest", "This gives"), gives), after = h("div.eq"), note = h("p.dim"), tries = h("div.row.noprint", { style: "margin-top:.6rem" }), fields = f0.keys.length ? h("div.fields", f0.keys.map(k => UI.field(k, f0.as && f0.as[k]))) : null, s0 = f0.second, why2 = h("p"), eq2 = h("div.eq"), second = s0 ? h("div.second", h("b", v0.Nc > 2 ? "Followers" : "Follower"), why2, eq2, s0.keys.length ? h("div.fields", s0.keys.map(k => UI.field(k))) : null) : null;
    const head = whole ? h("summary", h("h3", f0.title), h("span.pin", { html: CHIP + UI.esc(f0.pin) })) : h("div.fithead", h("b", { html: CHIP + (f0.chip === "c" ? "On the " : "On the driver ") + UI.esc(nameOf(v0, f0.chip)) }), h("span.pin", { text: f0.pin }));
    const pic = f0.pic ? h("div.schem.chain") : null, cap = f0.pic ? h("p.dim", { html: UI.rich(CLOCKCAP) }) : null;
    const box = h(whole ? "details.card.fitcard" : "div.chipfit", { id: "fit-" + id, open: whole ? innerWidth > 820 : null }, head, why, pic, cap, want, fields, out, says(id), after, note, second, tries); let told = "";
    if (pic) drawn(pic, w => UI.clocks(UI.R.v, w));
    UI.follow(() => {
      const f = get(), w = UI.R.w; if (!f || !w) return; words(why, f.why); block(want, f.rows, w); block(gives, f.gives, w); out.style.display = f.gives.length ? "" : "none"; block(after, f.after, w); words(note, f.note); if (second && f.second) { words(why2, f.second.why); block(eq2, f.second.rows, w); }
      const t = f.tries || [], key = t.map(q => q.text).join("|"); if (key === told && key) return; told = key; UI.put(tries, t.length ? [h("span.dim", "Try it:"), t.map((q, i) => h("button.btn.slim", { type: "button", html: UI.rich(q.text), onclick: () => { const z = get().tries[i]; UI.change(d => { (z.clear || []).forEach(k => delete d.own[k]); for (const k in z.set) d.own[k] = z.set[k]; UI.trackManual(d, Object.keys(z.set || {})); }); UI.say("Changed. Undo takes it back."); } }))] : null); tries.style.display = t.length ? "" : "none";
    });
    return box;
  };
  /* A drawing that follows the design and the width of its place. draw(width) gives its markup. */
  const drawn = (el, draw) => { let last = null; const put = () => { const v = UI.R.v, w = el.clientWidth || (el.parentNode && el.parentNode.clientWidth) || 400, key = JSON.stringify([v, w]); if (!v || key === last) return; last = key; el.innerHTML = draw(w) || ""; }; UI.follow(put); if (!el.clientWidth) requestAnimationFrame(put); };

  // ---------------------------------------------------------------- the clocks
  const CLOCKCAP = "Two switching periods. An angle at a clock counts in periods of the clock, an angle at a phase in switching periods. From SYNC-I to the pulse it takes about 0.26 \u00b5s more, the same at every controller.";
  /* The clocks of the controllers and the pulses that they start, over two switching periods. */
  UI.clocks = (v, width) => {
    if (!v || !v.ic || v.ck === "own") return ""; const n = v.Nc, W = 440, X0 = 96, X1 = 432, k = Math.min(width/W, 1.35), fs = Math.max(12.5, Math.min(16, 12.4/k)), A = -0.14, B = 2, x = t => X0 + (X1 - X0)*(t - A)/(B - A), ROW = 31, out = [], cols = ["blue", "verm", "green"], chip = v.ck !== "other", D = Math.min(Math.max(v.Vo/v.Vg1, 0.05), 0.95), f1 = q => q.toFixed(1);
    const text = (px, y, t, an, cls) => out.push('<text class="lab' + (cls ? " " + cls : "") + '" x="' + f1(px) + '" y="' + f1(y) + '" text-anchor="' + an + '">' + t + "</text>");
    const wave = (y, first, every, wide, c) => { let d = "M" + f1(x(A)) + " " + y, up = null; for (let t = first - every*Math.ceil((first - A)/every); t < B; t += every) { const a = Math.max(t, A), b = Math.min(t + wide, B); if (b <= A) continue; if (t >= A) d += "H" + f1(x(a)) + "V" + (y - 17); else d = "M" + f1(x(A)) + " " + (y - 17); if (t + wide < B) d += "H" + f1(x(b)) + "V" + y; else up = 1; } out.push('<path d="' + d + "H" + f1(x(B)) + '" style="fill:none;stroke:var(--' + c + ');stroke-width:2;stroke-linejoin:round"/>'); void up; };
    const shift = (y, t, deg) => { if (t <= 0) return; out.push('<path class="wire" d="M' + f1(x(0) + 1) + " " + (y - 8) + "H" + f1(x(t) - 2) + "M" + f1(x(t) - 7) + " " + (y - 11) + "l5 3l-5 3" + '"/>'); };
    let y = 26; const top = y - 20; for (let c = 0; c < n; c++) {
      const col = cols[c], d = 0.5*c/n, rows = [[chip ? "CLKOUT" + c : "clock " + (c + 1), d, 0.5, 0.25, Math.round(360*c/n), true], ["phase " + (2*c + 1), d, 1, D, Math.round(180*c/n)], ["phase " + (2*c + 2), d + 0.5, 1, D, Math.round(180*c/n) + 180]];
      for (const [name, t, every, wide, deg, clk] of rows) { wave(y, t, every, wide, col); text(X0 - 40, y - 3, name, "end", clk ? "b" : ""); text(X0 - 4, y - 3, deg + "\u00b0", "end", clk ? "b" : ""); shift(y, t, deg); y += ROW; } y += 7;
    }
    const low = y - ROW + 8; out.unshift('<path class="wire" style="stroke-dasharray:3 3;opacity:.6" d="M' + f1(x(0)) + " " + top + "V" + low + '"/>'); out.push('<path class="wire" d="M' + f1(x(0)) + " " + (low + 10) + "H" + f1(x(1)) + "M" + f1(x(0)) + " " + (low + 5) + "v10M" + f1(x(1)) + " " + (low + 5) + 'v10"/>'); text((x(0) + x(1))/2, low + 14 + fs*0.95, "switching period, " + S(1/v.Fs, "s"), "middle", "soft");
    return '<svg viewBox="0 0 ' + W + " " + Math.ceil(low + 22 + fs) + '" style="font-size:' + fs.toFixed(1) + "px;max-width:" + Math.round(W*1.35) + 'px" role="img" aria-label="Clocks at SYNC-I and the pulses of the ' + v.N + ' phases over two switching periods">' + out.join("") + "</svg>";
  };
  const TIE = ["to GND", "open", "to VCC"], tied = l => l.map(q => P.TRI[q]).join(", ");
  /* The card of the clock generator: what it divides, its straps, and the outputs that are still free. */
  UI.clkgen = () => {
    const v0 = UI.R.v, k = v0 && v0.ic ? P.chips(v0).k : null; if (!k) return null; const rows = { rows: [{ l: "fcn", t: "{fck}*{ndv}" }], gives: [{ l: "fcg", t: "\\frac{{fco}}{{ndv}}" }, { l: "Fsg", t: "\\frac{{fcg}}{2}" }] };
    const eq = h("div.eq"), eq2 = h("div.eq"), note = h("p.dim"), tab = h("div"), say = h("p.why"), pick = UI.pick({ key: "pre", label: "PRESCL", options: [[0, "GND"], [1, "open"], [2, "VCC"]] }), master = v0.fcx > 0 ? UI.pick({ key: "mst", label: "MASTER", options: [["leader", "VCC, leader"], ["follower", "GND, follower"]] }) : null; let told = "";
    const choose = (key, list, now, clear) => h("select.pick.mini", { "aria-label": P.SYM[key][2], onchange: e => UI.change(d => { const x = Number(e.target.value); d.own[key] = x; if (clear) clear(d, x); UI.trackManual(d, [key]); }) }, list.map(([a, t, off]) => h("option", { value: a, text: t, selected: a === now, disabled: !!off && a !== now })));
    UI.follow(() => {
      const v = UI.R.v, w = UI.R.w; if (!v || !w || v.ck !== v0.ck) return; block(eq, v.fcx > 0 ? [] : rows.rows, w); block(eq2, rows.gives, w); const j = P.jitter(v);
      const lead = !(v.fcx > 0) ? "" : v.mst === "leader" ? " The clock at CLKIN takes the place of the oscillator. With MASTER at VCC the oscillator takes over again if that clock stops, and gives " + S(k.core/v.ndv, "Hz") + " at the outputs." : " With MASTER at GND its oscillator is off: without the clock at CLKIN there is none at the outputs, and every controller goes on with its own oscillator." + (v.fcx < k.clkin[0] ? " A clock below " + S(k.clkin[0], "Hz") + " needs that." : "");
      UI.put(say, h("span", { html: UI.rich("Its oscillator runs at " + S(k.core, "Hz") + ". Every output divides it and shifts it. The straps choose both: to ground, open, or to VCC." + lead) }));
      UI.put(note, h("span", { html: UI.rich("Over temperature " + S(v.Fs*j[0], "Hz") + " to " + S(v.Fs*j[1], "Hz") + (v.fcx > 0 ? ", with a clock at CLKIN that is off by " + S(100*v.dck, "", 2) + " % at the most." : ".")) }));
      const key = JSON.stringify([v.fop, v.pre, v.fcx, v.fco, v.Nc, v.mst, [1, 2, 3].map(i => [v["chf" + i], v["chp" + i]])]); if (key === told || tab.contains(document.activeElement) && document.activeElement.tagName === "SELECT" && !tab.isConnected) return; told = key; const at = document.activeElement && document.activeElement.getAttribute && tab.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
      UI.put(tab, UI.table([{ t: "Output" }, { t: "FREQ [2], [1], [0]" }, { t: "PH [2], [1], [0]" }], P.clockOutputs(v).map(q => {
        const free = q.to === null, f = o => v.fco/(o ? k.div[o]*k.pre[v.pre] : 1), now = P.clockOutputs(v).map(z => z.o), fits = o => P.clockGroups(now.map((z, i) => i === q.i ? o : z)).ok, pins = (list, l) => '<br><span class="dim">pins ' + list.join(", ") + "</span><br>" + tied(l), cell = (sel, big, list, l) => h("div", sel || h("b", big), h("span", { html: pins(list, l) }));
        return [{ t: "<b>CLKOUT" + q.i + '</b><br><span class="dim">pin ' + k.pins.out[q.i] + "</span><br>" + (free ? "free" : q.to ? "follower" + (v.Nc > 2 ? " " + q.to : "") : v.Nc > 1 ? "leader" : "controller") }, cell(free ? choose("chf" + q.i, k.div.map((_, o) => [o, S(f(o), "Hz"), !fits(o)]), q.o, (d, o) => { if (d.own["chp" + q.i]*k.steps[o] % 24) delete d.own["chp" + q.i]; }) : null, S(q.f, "Hz"), k.pins.freq[q.i], q.freq), cell(free && q.free ? choose("chp" + q.i, Array.from({ length: k.steps[q.o] }, (_, m) => [24*m/k.steps[q.o], 360*m/k.steps[q.o] + "\u00b0"]), q.a) : null, q.deg + "\u00b0" + (free && !q.free ? " fixed" : ""), k.pins.ph[q.i], q.ph)];
      }), "straps")); tab.querySelectorAll("tbody td").forEach(td => td.classList.add("t")); if (at) { const el = tab.querySelector('[aria-label="' + at + '"]'); if (el) el.focus(); }
    });
    return h("details.card.fitcard", { id: "fit-clkgen", open: innerWidth > 820 }, h("summary", h("h3", "Clock generator"), h("span.pin", { html: CHIP + UI.esc(v0.ck) })), say, eq, pick, master, h("div.fields", v0.fcx > 0 ? null : UI.field("Rtn"), UI.field("fcx")), h("div.gives", h("div.givest", "This gives"), eq2), note, says("clkgen"), tab, h("p.dim", { html: UI.rich("An output that is free can clock another converter. All outputs share PRESCL. Outputs of one frequency have to stand together, CLKOUT0, 1 and 2 first, or in the pairs 0, 1 and 2, 3. A frequency that would break this is grayed out: to give CLKOUT2 another one, begin with CLKOUT3. An output whose frequency no other one has starts at 0\u00b0, whatever its PH pins say.") }));
  };

  // ---------------------------------------------------------------- the output capacitor in pieces
  /* A list with one value, your own capacitor, and those of the library, by their voltage. */
  UI.bankSelect = (now, set, none) => {
    const L = P.LIBRARY.capacitor, sets = {}; for (const id in L) (sets[L[id].maker + " " + L[id].series + ", " + S(L[id].V, "V")] = sets[L[id].maker + " " + L[id].series + ", " + S(L[id].V, "V")] || []).push(id);
    return h("label.chipsel", h("span.dim", "Capacitor"), h("select.pick", { "aria-label": "Capacitor", onchange: e => set(e.target.value || null) }, none ? h("option", { value: "", text: none, selected: !now }) : null, h("option", { value: "own", text: "Your own: capacitance and ESR", selected: now === "own" }), Object.keys(sets).map(t => h("optgroup", { label: t }, sets[t].map(id => h("option", { value: id, text: S(L[id].C, "F") + ", " + S(L[id].R, O) + ", " + id, selected: now === id }))))));
  };
  /* The hottest surroundings that the parts get. The library knows what the capacitors may do there, and the checks what the driver and the transistors get. */
  UI.pickTmax = () => UI.pick({ key: "Tmax", label: "Hottest surroundings", options: [[45, "45 \u00b0C"], [85, "85 \u00b0C"], [105, "105 \u00b0C"], [125, "125 \u00b0C"]] });
  UI.useBank = id => { UI.change(d => { for (const k of ["nC", "Cone", "Rone", "Lone", "Lesl"]) delete d.own[k]; if (id) { d.bank = id; for (const k of ["C", "Rc", "tc"]) delete d.own[k]; } else delete d.bank; UI.trackManual(d, []); }); UI.go(UI.S.page, true); UI.say(!id ? "One value for the output capacitor" : id === "own" ? "Give its capacitance and its ESR, and the app says how many it takes" : "The output capacitor is made of " + UI.R.v.nC + " \u00d7 " + id); };
  /* The box of the output capacitor: which one, how many, and what they make together. whole: as a card with its own title. */
  UI.bank = whole => {
    if (!UI.R.v || !P.hasBank(UI.S.design.kind)) return null; const v0 = UI.R.v, on = !!v0.bank, part = P.capacitorOf(v0), q = part && P.LIBRARY.series[part.series], sel = UI.bankSelect(v0.bank || "", UI.useBank, "One value for all of it");
    const want = h("div.eq"), gives = h("div.eq"), note = h("p.dim"), list = h("div"), head = whole ? h("summary", h("h3", "Output capacitor"), h("span.pin", { html: CAP + "at the output" })) : h("div.fithead", h("b", { html: CAP + "Real capacitors" }));
    const box = h(whole ? "details.card.fitcard" : "div.chipfit", { id: "fit-cap", open: whole ? innerWidth > 820 : null }, head, h("p.why", on ? "Capacitance times ESR is the same for one capacitor and for many in parallel. So the type decides how much capacitance the load step takes, and that decides how many it takes." : "The two values below stand for all capacitors together. Choose a capacitor instead, or give your own, and the app says how many it takes."), sel);
    /* What the models of the buck and the forward converters take besides: an inductance in series with the capacitors, and ceramic capacitors beside them. */
    const beside = () => {
      if (!P.lists(UI.S.design.kind)) return null; const eq = h("div.eq"), gives = h("div.gives", h("div.givest", "This gives"), eq), cer = v0.ncer > 0;
      UI.follow(() => { const v = UI.R.v, w = UI.R.w; if (!v || !w) return; const rows = P.besideRows(v); block(eq, rows, w); gives.style.display = rows.length ? "" : "none"; });
      return h("div.second", h("b", "In series and beside " + (on ? "them" : "it")), h("p", { html: UI.rich("Every capacitor has an inductance in series: its own and that of its pads. Where the slope of the ripple current changes, it makes a step at the output. Ceramic capacitors beside the others take these steps. Both are in the ripple, in the loop and in the load step." + (part ? " The data sheet of the " + v0.bank + " shows about " + S(q.esl, "H") + " for each; its pads and vias add to that." : "")) }),
        h("div.fields", on ? UI.field("Lone") : UI.field("Lesl"), UI.field("ncer"), cer ? [UI.field("Ccer1"), UI.field("Rcer1"), UI.field("Lcer1")] : null, UI.field("tI")), cer ? h("p.dim", "Give a ceramic capacitor the capacitance that it has at the output voltage, not the one printed on it: a capacitor of class 2 loses a large part of it with voltage.") : null, gives, on ? null : says("cap"));
    };
    if (!on) { const b = beside(); if (b) box.append(b); return box; } box.append(want, h("div.fields", v0.bank === "own" ? [UI.field("Cone"), UI.field("Rone")] : null, UI.field("nC")), h("div", part && !whole ? UI.pickTmax() : null), h("div.gives", h("div.givest", "This gives"), gives), says("cap"), note); if (part) box.append(h("p.doc", h("a", { href: q.url, target: "_blank", rel: "noopener", text: v0.bank }), " " + P.capacitorWords(part) + ", " + part.size.map(x => P.plain(x, 2)).join(" \u00d7 ") + " mm. ", h("span.dim", q.doc + ". The number stands for 20 % tolerance, no reliability level (A), solder finish (H) and a surge test at \u221255 \u00b0C and +85 \u00b0C. Other letters change none of the values here.")));
    { const b = beside(); if (b) box.append(b); }
    const more = h("details", { open: whole ? true : null }, h("summary", "Which " + Object.keys(P.LIBRARY.series).join(", ") + " would do it"), list); box.append(more); let told = "";
    UI.follow(() => {
      const v = UI.R.v, w = UI.R.w; if (!v || !w || !v.bank) return; block(want, P.bankRows.rows, w); block(gives, P.bankRows.gives, w);
      const near = v.fesr < 1.5*v.fx; UI.put(note, h("span", { html: UI.rich(near ? "**The ESR counts at the crossover,** " + S(v.fx, "Hz") + ". The loop then follows the ESR, which spreads more than the capacitance does and grows with age. A type with less capacitance for the same ESR keeps it out." : "At the crossover, " + S(v.fx, "Hz") + ", the capacitance decides, not the ESR.") }));
      const rows = P.bankList(UI.R), a = rows.filter(r => r.clear).slice(0, 7), b = rows.filter(r => !r.clear).slice(0, 4), key = JSON.stringify([a, b, v.bank, v.Tmax].map(x => x.map ? x.map(r => [r.id, r.n]) : x)); if (key === told) return; told = key;
      const line = r => ({ on: r.id === v.bank, cells: [{ t: "<b>" + S(r.p.C, "F") + ", " + S(r.p.R, O) + '</b><br><span class="dim">' + S(r.p.V, "V") + "<br>" + r.id + "</span>" }, "<b>" + r.n + "\u2009\u00d7</b><br>" + S(r.C, "F") + "<br>" + S(r.R, O, 2) + (r.heat ? '<br><span class="dim">for the current</span>' : ""), h("div", P.plain(r.area*1e4, 2) + "\u00a0cm\u00b2", h("br"), h("br"), r.id === v.bank ? h("span.dim", "chosen") : h("button.link", { type: "button", text: "Take it", onclick: () => UI.useBank(r.id) }))] });
      UI.put(list, a.length + b.length ? UI.table(["", "together", "board"], [...a.map(line), ...(b.length ? [[{ span: 3, t: '<span class="dim">Fewer of them, but their ESR counts at the crossover:</span>' }]] : []), ...b.map(line)], "facts.capfit") : h("p.dim", "None of them has the voltage, or it would take more than 40."), h("p.dim", "The smallest board first. The number is that of the recipe: enough for the load step, for the ripple, and for the ripple current of each one with " + P.fix(v.Tmax, 0) + " \u00b0C around it, estimated by hand. For the ones that you take, the exact waveform is checked again. The page on the worst case shows what tolerance, temperature and age leave."));
    });
    return box;
  };

  UI.toFit = id => { const el = document.getElementById("fit-" + id); if (!el) return; el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); if (el.animate) el.animate([{ background: "var(--bgpurple)" }, { background: "var(--paper)" }], 1400); };

  // ---------------------------------------------------------------- a chip with its pins
  /* The chip as a box with its pins on both sides, and on every pin the parts that hang on it. who: "leader", "follower", "driver" or "clock". */
  UI.pins = (v, who, width) => {
    const { c, g, k: gen } = P.chips(v), w = who === "driver" ? g.wires(v) : who === "clock" ? gen.wires(v) : c.wires(v, who === "follower"), name = who === "driver" ? v.ig : who === "clock" ? v.ck : v.ic, W = 440, wide = who === "clock", X0 = wide ? 132 : 152, X1 = wide ? 292 : 288, PITCH = 39, k = Math.min(width/W, 1.35), fs = Math.max(12.5, Math.min(16.2, 12.4/k)), out = [], sub = UI.sub, tex = q => P.SYM[q][0].replace(/\\mathrm\{([^}]*)\}/g, "$1").replace(/\\/g, "");
    const line = (...p) => out.push('<path class="wire" d="M' + p.map(q => q.join(" ")).join("L") + '"/>'), text = (x, y, t, an, cls) => out.push('<text class="lab' + (cls ? " " + cls : "") + '" x="' + x + '" y="' + y + '" text-anchor="' + an + '">' + t + "</text>");
    const what = q => typeof q === "string" ? [sub(tex(q)) + " ", S(v[{ Rcomp: "R2", Ccomp: "C1", Cpole: "C2" }[q] || q], P.SYM[q][1], 3), P.SYM[q][1] === "F"] : ["", [].concat(q[2]).map(x => S(x, q[1], 3)).join(" \u2225 "), q[1] === "F"];
    const side = (pins, left) => {
      const s = left ? -1 : 1, X = left ? X0 : X1, at = d => X + s*d, an = left ? "end" : "start"; let y = 58;
      for (const [pin, no, branches] of pins) {
        const y0 = y, rows = branches.length; text(at(-7), y + 5, UI.esc(pin), left ? "start" : "end", "b"); if (no) text(at(-7), y + 5 + fs*0.98, no, left ? "start" : "end", "dim tiny");
        branches.forEach((b, i) => {
          const open = b.fit ? '<g class="pickable" data-fit="' + b.fit + '">' : "<g>"; out.push(open); if (i) line([at(9), y0], [at(9), y]); if (i === 0 && rows > 1) out.push('<circle class="node" cx="' + at(9) + '" cy="' + y + '" r="2.4"/>');
          let x = i ? 9 : 0; const parts = b.parts || [], n = parts.length;
          parts.forEach((q, j) => { const [nm, val, cap] = what(q), mid = n > 1 ? (j ? 96 : 46) : 52, hl = cap ? 3 : 15; line([at(x), y], [at(mid - hl), y]); out.push('<g class="part" transform="translate(' + at(mid) + " " + y + ')">' + UI.SHAPE[cap ? "C" : "R"][1].replace("M-3-11V11M3-11V11", "M-3-8V8M3-8V8") + "</g>"); x = mid + hl; text(n > 1 ? at(j ? 80 : 62) : at(60), j ? y + fs + 7 : y - 13, nm + "<tspan class=\"b\">" + val + "</tspan>", "middle"); });
          const earth = b.to === "gnd" || b.to === "sgnd", end = n > 1 ? 118 : n ? earth ? 104 : 84 : wide && !left ? 12 : 24; line([at(x), y], [at(end), y]);
          if (b.to === "sgnd") out.push('<path class="wire" d="M' + at(end) + " " + (y - 7) + "v14L" + at(end + 10) + " " + y + 'z"/>'); else if (b.to === "gnd") out.push('<path class="wire" d="M' + at(end) + " " + (y - 8) + "v16M" + at(end + 4) + " " + (y - 5) + "v10M" + at(end + 8) + " " + (y - 2) + 'v4"/>'); else { out.push('<circle class="term" cx="' + at(end + 3) + '" cy="' + y + '" r="3"/>'); text(at(end + 9), y + 5, sub(UI.esc(b.to)), an, n ? "" : "soft"); }
          out.push("</g>"); y += n > 1 ? PITCH*1.32 : PITCH;
        });
      }
      return y;
    };
    const yl = side(w.left, true), yr = side(w.right, false), H = Math.max(yl, yr) - PITCH + 24; out.unshift('<rect class="chip" x="' + X0 + '" y="30" width="' + (X1 - X0) + '" height="' + (H - 30) + '" rx="6"/>');
    text((X0 + X1)/2, 21, UI.esc(name) + (who === "driver" || who === "clock" ? "" : ", " + who), "middle", "b"); return '<svg viewBox="0 0 ' + W + " " + (H + 8) + '" style="font-size:' + fs.toFixed(1) + "px;max-width:" + Math.round(W*1.35) + 'px" role="img" aria-label="' + UI.esc(name) + ", " + who + ', with the parts at its pins">' + out.join("") + "</svg>";
  };

  // ---------------------------------------------------------------- choosing the chips
  /* Gives the open design other chips, or none. */
  UI.useChips = (lib, page) => { const old = UI.S.design.lib, clock = old && lib && ["controller", "driver", "fet"].every(k => old[k] === lib[k]); UI.change(d => P.fitChips(d, lib)); UI.go(page || UI.S.page, true); const v = UI.R.v; UI.say(!lib ? "No particular controller: the values are those of the book" : clock && v ? "Clock: " + (v.ck === "own" ? "the controller's own oscillator" : v.ck === "other" ? "from outside" : "the " + v.ck) : "The design now stands on the " + lib.controller); };
  const select = (label, options, now, onchange) => h("label.chipsel", h("span.dim", label), h("select.pick", { "aria-label": label, onchange: e => onchange(e.target.value) }, options.map(([k, t]) => h("option", { value: k, text: t, selected: k === now }))));
  /* The lists: controller, driver, transistor, clock. get() gives the chips as they are now, or null; set(lib) takes others. N: the number of
     phases, on which the choice of clocks depends. */
  UI.chipLists = (kind, get, set, N) => {
    const L = P.LIBRARY, lib = get(), list = P.forKind(kind), text = (o, k) => k + ", " + o[k].maker, c = lib && L.controller[lib.controller];
    return h("div.chiplists", select("Controller", [["", "No particular one"]].concat(list.map(k => [k, text(L.controller, k)])), lib ? lib.controller : "", k => set(k ? Object.assign(P.withParts(k), lib ? { fet: lib.fet } : {}) : null)), lib ? select("Gate driver", c.drivers.map(k => [k, text(L.driver, k)]), lib.driver, k => set(Object.assign({}, lib, { driver: k }))) : null, lib ? select("GaN transistor", Object.keys(L.fet).map(k => [k, text(L.fet, k)]), lib.fet, k => set(Object.assign({}, lib, { fet: k }))) : null, lib ? h("div", select("Clock", P.clocksOf(lib.controller, N), P.clockIn(lib, N), k => set(Object.assign({}, lib, { clock: k }))), N > c.pair ? h("p.dim.under", "More than " + (c.pair === 2 ? "two" : c.pair) + " phases need a clock from outside.") : null) : null);
  };

  // ---------------------------------------------------------------- the start with a controller
  /* What the card asks for. own: values that its user has set; bank: the capacitor, chosen by the app as long as mine is false. */
  UI.askChip = { Vg1: 5.9, Vg2: 6.1, Vo: 0.8, Io: 60, Fs: 500e3, dI: 20, dV: 0.04, own: { N: 4 }, bank: null, mine: false };
  UI.startCard = () => {
    const a = UI.askChip, all = () => UI.live.slice().forEach(f => f()); if (!a.lib) a.lib = P.withParts(P.forKind("buck")[0]); const c = P.LIBRARY.controller[a.lib.controller], N = () => a.own.N, own = () => P.clockIn(a.lib, N()) === "own";
    const design = bank => ({ kind: "buck", spec: Object.assign(P.specFrom("buck", a), { Fs: a.Fs, dI: a.dI, dV: a.dV }), own: Object.assign({}, a.own), lib: a.lib, bank: bank || a.bank }), words = (x, u) => S(x, u).replace(/\u202f/g, " ");
    const check = (key, x) => { const why = P.refuse(key, x); if (why) return why; if (key === "Fs") { const [f1, f2] = own() ? c.fs : c.sync.map(f => f/2); return x < f1 || x > f2 ? (own() ? "The " + a.lib.controller : "With a clock from outside the " + a.lib.controller) + " switches at " + S(f1, "Hz") + " to " + S(f2, "Hz") + "." : null; } return key === "Vo" && x < c.Vref[1] ? "Has to be " + S(c.Vref[1], "V") + ", the reference, or more." : key === "dI" && x > a.Io ? "Has to be " + S(a.Io, "A") + " or less, the largest load current." : null; };
    const num = key => { const s = P.SYM[key]; return UI.number({ unit: s[1], label: s[2], sym: UI.sym(key), get: () => a[key], set: x => { a[key] = x; if (key === "Vg1" && a.Vg2 < x) a.Vg2 = x; if (key === "Vg2" && a.Vg1 > x) a.Vg1 = x; if (key === "Io" && a.dI > x) a.dI = x; if (key === "Vo") a.dV = P.sig(0.05*x, 2); all(); }, check: x => check(key, x) }); };
    let R = null; const part = key => { const s = P.SYM[key], int = P.WHOLE.has(key); return UI.number({ unit: s[1], label: s[2], sym: UI.sym(key), int, get: () => R && R.v ? R.v[key] : NaN, set: x => { a.own[key] = x; all(); }, clear: () => { delete a.own[key]; all(); }, own: () => has(a.own[key]) && !(R && R.auto && Math.abs(a.own[key] - R.auto[key]) <= 1e-9*a.own[key]), auto: () => R && R.auto ? R.auto[key] : null, check: x => P.refuse(key, x) }); };
    const lists = h("div"), caps = h("div"), table = h("div"); let told = "";
    const drawLists = () => { UI.put(lists, UI.chipLists("buck", () => a.lib, l => { a.lib = l; drawLists(); all(); }, N())); lists.querySelector("option[value='']").remove(); };
    const drawCaps = () => UI.put(caps, UI.bankSelect(a.bank, id => { a.bank = id; a.mine = true; for (const k of ["nC", "Cone", "Rone", "Lone", "Lesl"]) delete a.own[k]; count(); drawCaps(); all(); }), h("div.fields", { style: "margin-top:.4rem" }, a.bank === "own" ? [part("Cone"), part("Rone")] : null, part("nC")));
    const count = () => { let why = null; R = null; try { if (!a.mine) { const best = P.bankList(P.values(design("own")))[0]; a.bank = best ? best.id : "own"; } R = P.values(design()); why = R.why; } catch (e) { why = e.message; } return why; };
    /* What the data sheets say against it at once, before it is open. */
    const wrong = () => { const q = P.checks("buck", UI.fill(design(), R), null).filter(z => z.ok === "bad"); return q.slice(0, 3).map(z => h("p.verdict", UI.mark("bad"), h("span", { html: UI.rich(z.text) }))); };
    count(); drawLists(); drawCaps();
    UI.follow(() => {
      const key = JSON.stringify(a); if (key === told) return; const was = a.bank, why = count(); told = JSON.stringify(a); if (a.bank !== was) drawCaps();
      UI.put(table, why ? h("p.verdict", UI.mark("bad"), h("span", { text: why[0].toUpperCase() + why.slice(1) + "." })) : [wrong(), UI.lineTable(R.v, false, true)]);
    });
    const open = () => { const d = design(); UI.open(UI.fresh("buck", d.spec, d.own, words(a.Vo, "V") + ", " + words(a.Io, "A") + " with the " + a.lib.controller, a.lib, a.bank), "workbench"); };
    return h("div.cols.even.startchip", h("section.card", h("h3", h("span", { html: CHIP + "Start with a controller" })), h("p.why", "Choose the chips first. Beside every value that the app recommends stands the resistor or capacitor that gives it, at its pin."),
      h("div.row", { style: "margin:.2rem 0 .6rem" }, h("span.dim", "Phases"), UI.seg("Phases", c.N.map(n => [n, String(n)]), N, n => { a.own.N = n; drawLists(); all(); })), lists, h("div.fields", { style: "margin-top:.6rem" }, ["Vg1", "Vg2", "Vo", "Io", "Fs", "dI", "dV"].map(num)), h("h4", { style: "margin-top:.7rem" }, "Output capacitor"), caps, h("p.dim", "Until you choose one, the app takes the smallest that keeps its ESR out of the loop."), h("button.btn.main", { type: "button", text: "Open this design", onclick: open })),
      h("section.card", h("h3", "The parts that follow"), table, h("p.dim", { html: UI.rich("In the library so far: " + Object.keys(P.LIBRARY.controller).concat(Object.keys(P.LIBRARY.clock), Object.keys(P.LIBRARY.driver), Object.keys(P.LIBRARY.fet), Object.keys(P.LIBRARY.series).map(q => P.LIBRARY.series[q].maker + " " + q)).join(", ") + ". Without a controller the app works as the book does, with the values of a typical one.") })));
  };

  // ---------------------------------------------------------------- the page
  const factTable = rows => UI.table(["", "typical", "spread"], rows.map(r => [UI.esc(r[0]), r[1] ? "<b>" + r[1] + "</b>" : "", { t: r[2] || "" }]), "facts.fit");
  const sym = k => k === "text" ? "" : UI.math(P.SYM[k][0]);
  /* The list of parts as a table for another program, and under it the straps of the clock generator. */
  const inWords = t => t.replace(/\*\*/g, "").replace(/\$([^$]*)\$/g, (_, x) => x.replace(/\\mathrm\{([^}]*)\}/g, "$1").replace(/\\Delta\s*/g, "\u0394").replace(/\^\\circ/g, "\u00b0").replace(/[{}\\]/g, ""));
  /* What the checks have against ordering these parts: sentences in plain words, without formulas. And what the models do not know of them. */
  UI.failed = () => UI.checks().filter(q => q.ok === "bad").map(q => inWords(q.text));
  UI.partsCsv = v => { const bad = UI.failed(), first = bad.length ? [["NOT READY TO ORDER: " + (bad.length === 1 ? "one check fails" : bad.length + " checks fail")]].concat(bad.map(t => [t])).concat([[]]) : [], rest = P.leftOut(v); return csv(first, v, rest); };
  const csv = (first, v, rest) => { const q = x => /[",\n]/.test(x) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x); return "\ufeff" + first.concat([["Reference", "Value", "Quantity", "Place", "What for"]]).concat(P.bom(v).map(b => [b.ref, b.unit ? S(b.value, b.unit, 3).replace(/\u202f/g, " ") : b.value, b.n, b.at, b.why]), P.clockStraps(v).length ? [[], ["Pin of the " + v.ck, "Name", "Strap"]].concat(P.clockStraps(v).map(z => [z[0], z[1], TIE[z[2]]])) : [], rest.length ? [[]].concat(rest.map(t => [t])) : []).map(r => r.map(q).join(",")).join("\r\n") + "\r\n"; };
  const low = t => t.replace(/\b([A-Z])_(\w+)/g, "$1<sub>$2</sub>");       // C_o, R_TOP and their like inside a text
  UI.bomTable = v => UI.table(["", "value", "", { t: "where" }], P.bom(v).map(b => ["<b>" + UI.esc(b.ref).replace(/_(\w+)/g, "<sub>$1</sub>") + "</b>", b.unit ? S(b.value, b.unit, 3) : UI.esc(b.value).replace(/\b([A-Z]\w{7})(?=\w{6})/, "$1<wbr>").replace(/(\d)(?=[A-Z]{3})/, "$1<wbr>"), "\u00d7\u2009" + b.n, { t: low(UI.esc(b.at)) + ' <span class="dim">' + low(UI.esc(b.why)) + "</span>" }]), "fit.bom");
  /* The table from the values to the parts. go: its first column leads to the card of the part. early: a design that is not open yet. */
  UI.lineTable = (v, go, early) => UI.table([{ t: "wanted" }, { t: "part" }, { t: "gives" }], P.partLines(v).map(r => { const val = q => '<span class="val' + (q[0] === "text" ? " free" : "") + '">' + sym(q[0]) + " <b>" + (q[0] === "text" ? q[1].replace(/\b([A-Z]\w{7})(?=\w{6})/, "$1<wbr>") : q[1]) + "</b></span>", name = '<span class="nm">' + UI.esc(r.name) + "</span>", gives = r.id === "comp" ? early ? "" : (UI.ready() && UI.X.stable ? '<span class="val">' + UI.math("f_x") + " <b>" + S(UI.X.fx, "Hz") + '</b></span> <span class="dim">by the exact model</span>' : "\u2026") : (r.gives ? val(r.gives) : "") + (r.more ? '<br><span class="dim">' + r.more + "</span>" : ""); return { cells: [{ t: go ? '<button type="button" class="link plain" data-fit="' + r.id + '">' + name + val(r.want) + "</button>" : name + val(r.want) }, { t: r.parts.map(q => val(q) + (q[2] ? ' <span class="dim">' + q[2] + "</span>" : "")).join("<br>") }, { t: gives }] }; }), "lines");

  UI.pages.push({ id: "real", title: "Real parts", build(m) {
    const d = UI.S.design, kind = d.kind, v0 = UI.R.v, on = !!v0.ic, L = P.LIBRARY, any = P.forKind(kind).length;
    UI.head(m, "Real parts", on ? "The other pages say what the converter needs. This page turns it into resistors and capacitors at the pins of real chips, and every part goes back into the design with the value that it really gives." : any ? "Choose a controller, and every value of the design comes with the resistor or capacitor that gives it." : "The library has no controller for this converter yet, so the design goes on with typical values.");
    UI.coilPanel(m);
    const lists = h("section.card", h("h3", "The chips"), any ? UI.chipLists(kind, () => d.lib && v0.ic ? d.lib : null, lib => UI.useChips(lib), v0.N || 1) : h("p", "No controller for this converter yet. So far the library has the " + Object.keys(L.controller).join(", ") + ", for buck converters."));
    if (!on) { m.append(h("div.cols", h("div.left", lists), h("div.right", h("section.card", h("h3", "What changes with a controller"), h("p", EXACTLY), h("p.why", "Until then the app works as the book does: you set the current-sense gain, the ramp and the amplifier as you like, and look for a controller that can do it."))))); return; }
    const doc = (o, k) => h("p.doc", h("a", { href: o[k].url, target: "_blank", rel: "noopener", text: k }), " " + o[k].what + ". ", h("span.dim", o[k].doc)), f = P.facts(v0); lists.append(h("div.docs", doc(L.controller, v0.ic), doc(L.driver, v0.ig), doc(L.fet, v0.iq), L.clock[v0.ck] ? doc(L.clock, v0.ck) : null, P.capacitorOf(v0) ? doc(L.series, P.capacitorOf(v0).series) : null));
    lists.append(h("div", { style: "margin-top:.5rem" }, UI.pickTmax()), h("details", h("summary", "What the chips fix"), h("h4", v0.ic), factTable(f.c), h("h4", { style: "margin-top:.6rem" }, v0.ig), factTable(f.g), h("h4", { style: "margin-top:.6rem" }, v0.iq), factTable(f.q), f.k.length ? [h("h4", { style: "margin-top:.6rem" }, v0.ck), factTable(f.k)] : null));
    const table = h("div"), jump = [["pins", "At the pins"], ["each", "Every part"], ["checks", "Checks"], ["loss", "Losses"], ["list", "List of parts"]], nav = h("div.row.noprint.jump", jump.map(([id, t]) => h("button.btn.slim", { type: "button", text: t, onclick: () => document.getElementById("part-" + id).scrollIntoView({ behavior: "smooth", block: "start" }) })));
    const tapped = e => { const b = e.target.closest && e.target.closest("[data-fit]"); if (b) UI.toFit(b.dataset.fit); };
    m.append(nav, h("div.cols.even.realtop", h("div.left", lists), h("div.right", h("section.card", { onclick: tapped }, h("h3", "From your values to the parts"), h("p.why", "Left what the design wants, right what the part gives. The pages on the loop reckon with the right side. Tap a value to see how its part follows."), table))));
    // the pins
    const draws = [["leader", "Controller" + (v0.Nc > 1 ? ", leader" : "")]].concat(v0.Nc > 1 ? [["follower", "Controller, " + (v0.Nc > 2 ? "first follower" : "follower")]] : [], [["driver", "Gate driver, one for each phase"]], L.clock[v0.ck] ? [["clock", "Clock generator"]] : []).map(([who, t]) => [who, t, h("div.schem", { onclick: tapped })]), shunt = h("div.schem.chain");
    const title = (id, t) => h("h2.part", { id: "part-" + id }, t); m.append(title("pins", "At the pins"), h("div.cards2", draws.map(([who, t, el]) => h("section.card", h("h3", t), el, who === "clock" ? h("p.dim", "L: to GND, F: left open, H: to VCC, in the order of the pin numbers.") : who === "driver" ? h("p.dim", "Triangle: SGND, the signal ground under its pad. Three lines: PGND, the return of the gate currents.") : who === "leader" ? h("p.dim", "The capacitors at SS, VREF and DROOP go to VFB\u2212, the line from the ground at the load, and not to the ground plane.") : null)), h("section.card", h("h3", v0.side === "winding" ? "Winding, filter and amplifier" : "Shunt and filter, one for each phase"), shunt, h("p.dim", { html: UI.rich("The amplifier is inside the " + v0.ic + ". $Q_1$ is the upper transistor, $Q_2$ the lower one.") }))));
    // every part
    m.append(title("each", "Every part and why"), h("p.lead", "The formula, the exact value and the standard value next to it. Type another value over it, and see what it does."), h("div.pack", ["clock", "clkgen", "sense", "filter", "ramp", "cap", "two", "comp", "divider", "soft", "enable", "droop", "dead", "gate", "boot", "gres", "times"].map(id => id === "clkgen" ? UI.clkgen() : id === "cap" ? UI.bank(true) : UI.fit(id, true))));
    // checks, losses, list
    const chk = h("div"), loss = h("div"), bom = h("div"), stop = h("div"), file = () => (UI.S.design.name.replace(/[^\w\- ]+/g, "").trim() || "design");
    m.append(h("div.pack", { style: "margin-top:1.6rem" }, h("section.card", { id: "part-checks" }, h("h3", "Checks against the data sheets"), chk, h("h4", { style: "margin-top:.9rem" }, "What the data sheets leave open"), h("ul.plainlist", P.openPoints(v0).map(t => h("li", { html: UI.rich(t) })))), h("section.card", { id: "part-loss" }, h("h3", "Power loss by component"), UI.point(), loss, h("p.dim", "The per-phase estimates include triangular ripple in winding loss. A shared filter inductor contributes once at DC. Core and PCB losses are excluded."))),
      h("section.card", { id: "part-list", style: "margin-top:1.1rem" }, h("h3", "List of parts", h("button.btn.slim.push.noprint", { type: "button", text: "Save as a table", onclick: () => UI.save(file() + " parts.csv", UI.partsCsv(UI.R.v), "text/csv") })), stop, bom));
    let drawn = "";
    UI.follow(() => {
      const v = UI.R.v; if (!v || !v.ic) return; const w0 = draws[0][2].clientWidth || 380, key = JSON.stringify([v, w0]);
      if (!table.contains(document.activeElement)) UI.put(table, UI.lineTable(v, true));
      if (key !== drawn) { drawn = key; for (const [who, , el] of draws) el.innerHTML = UI.pins(v, who, el.clientWidth || w0); shunt.innerHTML = UI.sensing(kind, v, shunt.clientWidth || w0); UI.put(bom, UI.bomTable(v)); }
      UI.put(chk, UI.checkList(UI.checks().filter(q => q.page === "real" || q.fit))); const no = UI.failed().length; UI.put(stop, no ? h("p.verdict", UI.mark("bad"), h("span", { text: (no === 1 ? "One check fails" : no + " checks fail") + ". Do not order these parts yet. The saved table says so on its first lines." })) : null);
      const L = P.losses(v, UI.S.pt);
      if (L.unavailable) { UI.put(loss, h("p.dim", L.unavailable)); return; }
      const top = Math.max(...L.list.map(q => q[1])); UI.put(loss, h("table.losses", h("tbody", L.list.map(q => h("tr", h("td.t", { html: UI.esc(q[0]) + '<br><span class="dim">' + UI.esc(q[2]) + "</span>" }), h("td", { style: "width:30%" }, h("div.bar2", { style: "height:10px" }, h("i", { style: "width:" + 100*q[1]/top + "%" }))), h("td", h("b", S(q[1], "W"))))), h("tr.sum", h("td.t", "One phase"), h("td"), h("td", h("b", S(L.total, "W")))), v.two ? h("tr", h("td.t", "Shared filter inductor · " + S(v.RLf, "Ω") + " · " + S(L.copper.filterDrop, "V") + " DC drop"), h("td"), h("td", S(L.copper.filter, "W"))) : null, h("tr.sum", h("td.t", "All " + v.N + " phases" + (v.two ? " and shared filter" : "")), h("td"), h("td", h("b", S(L.system, "W")))))));
    });
    if (!draws[0][2].clientWidth) requestAnimationFrame(() => { drawn = ""; UI.live.slice().forEach(q => q()); });
  } });
})();

