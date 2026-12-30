
/* base.js - the small tools under the pages: elements, formulas, the design with its history, and the background worker. */
(function () {
  "use strict";
  const P = self.PCM, UI = self.UI = { pages: [], S: null, R: null };

  // ---------------------------------------------------------------- elements
  /* h("div.card", {onclick: f, text: "..."}, children) */
  UI.h = (tag, at, ...kids) => {
    const m = tag.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i), el = document.createElement(m[1] || "div");
    for (const q of (m[2] || "").match(/[.#][\w-]+/g) || []) if (q[0] === ".") el.classList.add(q.slice(1)); else el.id = q.slice(1);
    if (at && (at instanceof Node || Array.isArray(at) || typeof at !== "object")) { kids.unshift(at); at = null; }
    for (const k in at || {}) {
      const v = at[k]; if (v === null || v === undefined || v === false) continue;
      if (k === "text") el.textContent = v; else if (k === "html") el.innerHTML = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "style" && typeof v === "object") Object.assign(el.style, v); else if (k in el && k !== "list" && typeof v !== "string") el[k] = v; else el.setAttribute(k, v === true ? "" : v);
    }
    const put = c => { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) c.forEach(put); else el.append(c instanceof Node ? c : String(c)); };
    kids.forEach(put);
    return el;
  };
  const h = UI.h;
  UI.clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };
  UI.esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------------------------------------------------------------- formulas and text
  const cache = new Map();
  UI.math = (tex, block) => {                      // a formula as HTML
    const k = (block ? "b" : "i") + tex;
    if (!cache.has(k)) { let s; try { s = self.katex.renderToString(tex, { displayMode: !!block, throwOnError: false, strict: false }); } catch (e) { s = UI.esc(tex); } if (cache.size > 3000) cache.clear(); cache.set(k, s); }
    return cache.get(k);
  };
  /* Text with formulas between dollar signs, *stressed* words and [[label]] for a section or equation of the book. */
  UI.rich = s => s.split(/(\$[^$]+\$)/).map(q => q[0] === "$" && q.length > 2 ? '<span class="im">' + UI.math(q.slice(1, -1)) + "</span>" : UI.esc(q).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>").replace(/\[\[([\w:@.]+)\]\]/g, (_, l) => UI.ref(l))).join("");
  UI.ref = l => { if (l[0] === "!") return '<span class="ref">' + UI.esc(l.slice(1)) + "</span>"; if (l[0] === "@") return '<span class="ref">Section ' + l.slice(1) + "</span>"; const n = (self.BOOKREFS || {})[l], kind = l.split(":")[0]; return '<span class="ref">' + (kind === "eq" ? "Eq. (" + (n || "?") + ")" : kind === "ch" ? "Chapter " + n : kind === "app" ? "Appendix " + n : kind === "tab" ? "Table " + n : kind === "fig" ? "Fig. " + n : "Section " + (n || "?")) + "</span>"; };
  UI.p = (s, cls) => h("p" + (cls ? "." + cls : ""), { html: UI.rich(s) });
  /* The boxes of the book: plain (In plain words), key (Key idea), watch (Watch out), check (Checked ...). */
  const BOX = { plain: "In plain words", key: "Key idea", watch: "Watch out", check: "Checked", tryit: "Try it" };
  UI.box = (kind, text, title, more) => h("aside.box." + kind, h("strong.boxt", title || BOX[kind]), typeof text === "string" ? UI.p(text) : text, more || null);
  UI.sym = k => { const s = P.SYM[k]; return s ? '<span class="im">' + UI.math(s[0]) + "</span>" : UI.esc(k); };
  UI.show = (k, x, n) => P.show(x, (P.SYM[k] || ["", ""])[1], n);

  // ---------------------------------------------------------------- the design, its history, and what is computed from it
  const FIRST = { depth: "guided", page: "choose", pt: null, theme: null };
  UI.S = Object.assign({ design: null }, FIRST);
  /* The places for real parts in a design: one list for the report, for saving and for reading. */
  UI.SLOTS = { controller: "Controller", switches: "Transistors", driver: "Gate driver", rectifiers: "Rectifiers", transformer: "Transformer", inductor: "Inductor", outputCapacitor: "Output capacitor", ceramicCapacitors: "Ceramic capacitors", secondStage: "Second filter stage", sense: "Current sense", feedback: "Feedback" };
  UI.FORMAT = 1;
  // ---------------------------------------------------------------- the background worker
  const pool = Studio.createWorkerPool(P);
  UI.run = pool.run;
  UI.stop = pool.stop;
  self.addEventListener("pagehide", event => { if (!event.persisted) pool.stopAll(); });

  // ---------------------------------------------------------------- what the browser keeps, where it may
  UI.say = text => { const t = document.getElementById("toast"); t.textContent = text; t.classList.add("on"); clearTimeout(UI.sayT); UI.sayT = setTimeout(() => t.classList.remove("on"), text.length>70?5200:2200); };
})();

