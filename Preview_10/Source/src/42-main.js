
/* main.js - the frame of the app: header, steps, vital signs, pages, files, and the start. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, { has } = P, S = P.show, $ = id => document.getElementById(id);
  const ORDER = ["choose", ...UI.order], pages = ORDER.map(id => UI.pages.find(p => p.id === id));
  const ICON = { undo: '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2"/>', redo: '<path d="M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2"/>', theme: '<path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>' }, icon = k => '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">' + ICON[k] + "</svg>";
  const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 27L10 9l4 13 7-18 4 13 4-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 7l26 9" stroke="var(--verm)" stroke-width="2.2" stroke-dasharray="4 3" stroke-linecap="round"/></svg>';

  // ---------------------------------------------------------------- timers that end with their page
  let timers = []; UI.every = (ms, f) => { const t = setInterval(f, ms); timers.push(t); return t; };

  // ---------------------------------------------------------------- header, steps, vital signs
  let nameBox, undoB, redoB;
  function header() {
    nameBox = h("input", { type: "text", "aria-label": "Name of the design", maxlength: 80, onchange: e => { const x = e.target.value.trim(); if (x) UI.change(d => { d.name = x; }, "name"); } });
    undoB = h("button.btn.icon", { type: "button", title: "Undo", "aria-label": "Undo", html: icon("undo"), onclick: () => UI.undo(true) }); redoB = h("button.btn.icon.wideonly", { type: "button", title: "Redo", "aria-label": "Redo", html: icon("redo"), onclick: () => UI.undo(false) });
    $("bar").replaceChildren(h("button.brand", { type: "button", html: LOGO + "<span>Converter Studio </span>", "aria-label": "Converter Studio, start", onclick: () => UI.go("choose") }), h("div.name", nameBox), undoB, redoB,
      h("div.depth", { role: "group", "aria-label": "How much to show" }, [["guided", "Guided"], ["designer", "Designer"], ["expert", "Expert"]].map(([k, t]) => h("button", { type: "button", "data-depth": k, text: t, onclick: () => depth(k) }))), h("button.btn.icon.wideonly", { type: "button", title: "Light or dark", "aria-label": "Light or dark", html: icon("theme"), onclick: theme }), h("button.btn.icon", { type: "button", "aria-label": "Menu", html: icon("menu"), onclick: menu })); UI.mountHeader();
  }
  const depth = UI.setDepth = k => { UI.S.depth = k; document.body.className = k; document.querySelectorAll(".depth button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.depth === k))); UI.keep("depth", k); };
  const theme = () => { const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; r.dataset.theme = dark ? "light" : "dark"; UI.keep("theme", r.dataset.theme); };
  let checked = null;                              // the checks are asked for by many places, and worked out once
  UI.checks = () => { const R = UI.R, c = UI.corners; if (!checked || checked[0] !== R || checked[1] !== R.op || checked[2] !== c || checked[3] !== UI.S.page) checked = [R, R.op, c, UI.S.page, P.checks(UI.S.design.kind, R, c)]; return checked[4]; };
  // Keep completed tolerance results visible across tools without turning a
  // corner failure into a nominal part-fit failure on the Real parts page.
  UI.reviewChecks = () => {
    const scan=UI.batchNow(), r=UI.worstNow()?.r;
    const base=scan?[...UI.checks(),{page:"worst",ok:scan.unstable?"bad":scan.issues||scan.status!=="complete"?"warn":"info",text:"**All endpoints** · "+UI.endpointSummary()}]:UI.checks();
    if (!r) return base;
    const row=(ok,text)=>({ok,page:"worst",text:"**Tolerance search** · "+text});
    if(r.status==="pending")return [...base,row("info","Running on the Worst case page.")];
    const note=UI.worstSays(r).filter(([mark])=>mark==="bad"||mark==="warn");
    const gm=r.q?.gm?.worst, pm=r.q?.pm?.worst;
    const summary=[];
    if(r.status==="complete"){
      if(Number.isFinite(gm))summary.push("Minimum sampled GM "+S(gm,"dB",4));
      if(Number.isFinite(pm))summary.push("minimum phase margin "+S(pm,"°",4));
    }
    if(!note.length)return [...base,row("info",summary.join(", ")+". Only the corners searched are covered.")];
    return [...base,...note.map(([mark,text],i)=>row(mark,text+(i===0&&summary.length?" "+summary.join(", ")+".":"")))];
  };
  UI.refreshStatus = () => { if(UI.S.design){steps();vitals()} };
  function steps() {
    const nav = $("steps"), d = UI.S.design; nav.hidden = !d || UI.S.page === "choose"; $("app").classList.toggle("start", nav.hidden); if (nav.hidden) return; const flags = {}, rank = { info: 0, ok: 0, warn: 1, bad: 2 }; UI.reviewChecks().forEach(c => { flags[c.page] = Math.max(flags[c.page] || 0, rank[c.ok]); });
    UI.navigation(nav, flags); UI.lFlags?.(flags);
  }
  function vitals() { UI.workspaceHeader(); }
  // ---------------------------------------------------------------- pages
  let built = null, shape = null;
  const shapeOf = () => { const d = UI.S.design, v = UI.R.v || {}; return JSON.stringify([d.kind, v.rect, v.two, v.fb, v.amp, v.side, v.rst, v.fa === 0, v.Cfs > 0, v.tspk > 0, v.mode, v.doubler, v.N > 1, !!UI.R.v, v.Se === 0, v.bank || 0, v.ncer > 0, v.ic ? [v.ic, v.ig, v.iq, v.ck, v.N, v.Rdrp > 0, v.fcx > 0] : 0, !!d.fixed]); };
  UI.go = (id, keep) => {
    if (UI.S.page==="worst"&&id!=="worst") UI.stopEndpoints(); const p = pages.find(q => q.id === id) || pages[0]; if (!p.always && !UI.S.design) return UI.go("choose"); if (UI.S.page === "worst" && id !== "worst" || UI.S.page === "plant" && id !== "plant") UI.stop("long");
    const sim=keep&&p.id==="report"&&$("app").dataset.section==="sim";UI.S.page = p.id; UI.S.no = ORDER.indexOf(p.id) < 2 ? "" : String(ORDER.indexOf(p.id) - 1); timers.forEach(clearInterval); timers = []; UI.live = []; built = p; shape = UI.S.design ? shapeOf() : null; const m = $("main"), root = h("div.page"), y = window.scrollY; steps(); UI.beforePage(p.id);m.replaceChildren(root);
    if (UI.S.design && !UI.R.v && p.id !== "need" && !p.always) root.append(h("section.card", h("h3", "Something is missing"), h("p", UI.R.err || ""), h("button.btn", { type: "button", text: "To the requirements", onclick: () => UI.go("need") }))); else p.build(root);
    if (UI.S.design && UI.S.design.unit && p.id !== "choose") root.prepend(h("div.strip.noprint", h("span", { html: "<b>Tolerance case</b> · " + UI.esc(UI.S.design.unit.of) + (UI.S.design.unit.back?.lib?" · Generic electrical equivalent. Export uses the equivalent circuit.":"") }), h("button.btn.slim", { type: "button", text: "Back to the design", onclick: () => { let pt; UI.change(d => { const b = d.unit.back; pt = d.unit.pt; for (const k in d) delete d[k]; Object.assign(d, b); }); if (pt) UI.look(pt, "transaction"); UI.go(UI.S.page === "step" ? "worst" : UI.S.page); } })));
    if (UI.S.design && UI.S.design.fixed && !["choose","workbench"].includes(p.id)) root.prepend(h("div.strip.noprint", h("span", { html: "<b>Fitted parts held.</b> Edit individual parts or resume automatic sizing." }), h("button.btn.slim", { type: "button", text: "Resume auto sizing", onclick: UI.unfix })));
    if (UI.S.design && p.id !== "choose" && p.id !== "workbench") root.append(turn(p)); UI.attachWorkspace(p.id,root); UI.syncLab(p.id,root); vitals(); names(); if(sim)UI.reinstateSim?.(); if (!keep) window.scrollTo(0, 0); else window.scrollTo(0, y);
    if (!keep) { try { history.replaceState(null, "", "#" + p.id); } catch (e) { /* not allowed here */ } }
  };
  /* The way on, below every page. */
  const turn = p => { const i = ORDER.indexOf(p.id), to = (k, cls, t) => h("button.btn" + cls, { type: "button", onclick: () => UI.go(ORDER[k]), text: t }); return h("div.row.noprint.turn", i > 1 ? to(i - 1, "", "\u2190 " + pages[i - 1].title) : h("span"), i < ORDER.length - 1 ? to(i + 1, ".main.push", pages[i + 1].title + " \u2192") : null); };
  const names = () => { const d = UI.S.design; nameBox.style.visibility = d ? "" : "hidden"; if (d && document.activeElement !== nameBox) nameBox.value = d.name; undoB.disabled = !UI.past.length; redoB.disabled = !UI.future.length; undoB.title=UI.historyLabel(true); redoB.title=UI.historyLabel(false); };
  UI.refresh = (whole, exactOnly) => {
    if (!built) return; if(UI.S.design&&UI.W.base)UI.comparePoint(); if (!UI.S.design) { UI.go("choose"); return; } if (whole || (!built.always && shapeOf() !== shape)) { UI.go(UI.S.page, true); } else UI.live.slice().forEach(f => { try { f(!!exactOnly); } catch (e) { console.error(e); } });
    vitals(); steps(); names(); if (!exactOnly) UI.keep("design", UI.resumeDesign(UI.S.design));
  };

  // ---------------------------------------------------------------- files
  UI.codeBox = (title, lead, text, name) => { const area = h("textarea", { readonly: true, spellcheck: "false", "aria-label": title, style: "width:100%;height:46vh;font:14px/1.45 ui-monospace,Consolas,monospace;border:1px solid var(--rule);border-radius:6px;background:var(--field);color:var(--ink);padding:.6rem;white-space:pre;overflow:auto" }); area.value = text; const d = dialog(title, h("p", lead), area, h("div.row", { style: "margin-top:.7rem" }, h("button.btn.main", { type: "button", text: "Copy", onclick: async () => { try { await navigator.clipboard.writeText(text); } catch (e) { area.select(); document.execCommand("copy"); } UI.say("Copied"); } }), h("button.btn", { type: "button", text: "Save", onclick: () => UI.save(name, text) }), h("button.btn", { type: "button", text: "Close", onclick: () => d.close() }))); };
  function dialog(title, ...kids) { document.querySelectorAll("dialog:not([open])").forEach(q => q.remove()); const d = h("dialog", { "aria-label": title }, h("h3", { style: "margin-bottom:.4rem" }, title), kids); d.addEventListener("close", () => d.remove()); d.addEventListener("click", e => { if (e.target === d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();} }); document.body.append(d); d.showModal(); return d; }
  UI.dialog = dialog;
  function menu() {
    const d = dialog("Converter Studio", h("div.menu", true ? h("div.row", h("span.dim", "Show"), h("div.depth", { role: "group" }, [["guided", "Guided"], ["designer", "Designer"], ["expert", "Expert"]].map(([k, t]) => h("button", { type: "button", "data-depth": k, "aria-pressed": String(UI.S.depth === k), text: t, onclick: () => depth(k) })))) : null, h("button.btn", { type: "button", text: "New design, or another converter", onclick: () => { d.close(); UI.go("choose"); } }), h("button.btn", { type:"button", text:"SIMPLIS examples",onclick:()=>{d.close();UI.showExamples();} }), UI.S.design ? h("button.btn", { type: "button", text: "Save the design as a file", onclick: () => { d.close(); UI.saveProject(); } }) : null, h("button.btn", { type: "button", text: "Open a design file", onclick: () => { d.close(); UI.openFile(); } }), UI.S.design ? h("button.btn", { type: "button", text: UI.S.design.fixed?"Resume auto sizing":"Hold fitted parts", onclick: () => { d.close(); if(UI.S.design.fixed)UI.unfix();else UI.fix(); } }) : null, UI.S.design ? h("button.btn", { type: "button", text: "Reset manual component values", onclick: () => { d.close(); const ask=dialog("Reset manual component values?",h("p","This clears component overrides and input filter settings. Your requirements and comparison baseline stay in place."),UI.wbButton("Cancel",()=>ask.close(),".btn"),UI.wbButton("Reset values",()=>{ask.close();UI.change(q=>{q.own={};delete q.extra.filter;delete q.fixed});UI.go(UI.S.page,true)},".btn.main")); } }) : null, h("button.btn", { type: "button", text: "Light or dark", onclick: theme }), h("button.btn", { type: "button", text: "About, and check the computations", onclick: () => { d.close(); about(); } }), h("button.btn.main", { type: "button", text: "Close", onclick: () => d.close() })));
  }
  function about() {
    const out = h("div"), go = h("button.btn.main", { type: "button", text: "Check the computations", onclick: async () => { go.disabled = true; let bad = 0, tested = 0; UI.clear(out); for (const e of P.EXAMPLES) { const want = (self.SELFTEST || {})[e.id]; if (!want) {bad++;continue;} if(!d.open)return; tested++;let r; try { const v = P.values(e).v; r = await UI.run("point", { kind: e.kind, v, pt: { Vg: v.Vg1, Io: v.Io }, curves: false }, "validation"); } catch (x) { r = { fx: NaN, pm: NaN, gm: NaN }; } const ok = Math.abs(r.fx/want[0] - 1) < 2e-3 && Math.abs(r.pm - want[1]) < 0.06 && Math.abs(r.gm - want[2]) < 0.06; if (!ok) bad++; out.append(h("div.verdict", UI.mark(ok ? "ok" : "bad"), h("span", e.name + ": " + S(r.fx, "Hz") + ", " + S(r.pm, "\u00b0") + ", " + S(r.gm, "dB")))); } out.append(h("p", h("b", bad ? bad + " checks failed or lack reference values." : tested + " designs passed the crossover, phase and sampled gain checks."))); go.disabled = false; } });
    const d = dialog("About Converter Studio",h("p",h("strong","Standalone "+Studio.release),"  ·  Circuit workspace"), h("p", "The companion of the book \u201cPeak Current-Mode Control Pocketbook\u201d by Atilla Asker. Its formulas, recipes and models are those of the book. They were ported from the book's Python script and compared with it number by number."), h("p", "The numbers of the real parts come from the data sheets named on the page Real parts, read on December 28, 2026. Part selection was checked with Renesas's four-phase design example and with the loops that it measured on two evaluation boards. There the crossover comes out up to a quarter lower than measured, and the phase margin 8 to 26 degrees higher. See Real parts for the design implications."), h("p", "The exact model is exact for the circuit that is written down, and for small signals. It knows nothing of ringing, saturation, temperature or noise. Confirm the design on the bench."), h("p", "Designs and calculations run locally. Save a project file to preserve your changes. Local browser storage may be cleared or unavailable."), h("div.row", go, h("button.btn", { type: "button", text: "Close", onclick: () => d.close() })), h("div", { style: "margin-top:.7rem" }, out), h("p.dim", "Fonts: Latin Modern Sans (GUST Font License), Source Sans 3 (SIL Open Font License). Formulas: KaTeX (MIT License)."));d.addEventListener("close",()=>UI.stop("validation"));
  }

  // ---------------------------------------------------------------- start
  document.addEventListener("keydown", e => { if (!(e.ctrlKey || e.metaKey) || document.querySelector("dialog[open]") || /input|textarea|select/i.test(document.activeElement.tagName) && document.activeElement.type !== "range") return; if (e.key.toLowerCase() === "z") { e.preventDefault(); UI.undo(!e.shiftKey); } else if (e.key.toLowerCase() === "y") { e.preventDefault(); UI.undo(false); } });
  let wide = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - wide) > 60) { wide = innerWidth; UI.live.slice().forEach(f => { try { f(true); } catch (e) { console.error(e); } }); } });
  const storedTheme=UI.kept("theme");
  if(["dark","light"].includes(storedTheme))document.documentElement.dataset.theme=storedTheme;
  header();UI.launchLab();depth(Studio.view({depth:UI.kept("depth")}).depth);UI.startProject();
})();
