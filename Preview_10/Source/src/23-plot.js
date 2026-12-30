
/* plot.js - charts as SVG: panels that share their horizontal axis, linear or logarithmic, with a cursor that reads the
   curves. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h, NS = "http://www.w3.org/2000/svg";
  const nice = (span, n) => { const r = span/Math.max(n, 1), p = Math.pow(10, Math.floor(Math.log10(r))), q = r/p; return p*(q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10); };
  const f1 = x => x.toFixed(1);

  /* spec: {x: {min, max, log, unit, label}, panels: [{h, y: {min, max, unit, label, step, log}, lines: [{x, y, c, dash, w, name,
     id}], dots: [...], marks: [{type: "v" | "h" | "area" | "note", ...}]}], legend: false to leave it out, read: how the cursor
     names the horizontal value}. c: a colour name of the style sheet. */
  UI.Plot = class {
    constructor(host, opt) {
      this.host = host; this.opt = opt || {}; host.classList.add("plot"); this.head = h("div.legend"); this.svg = document.createElementNS(NS, "svg"); this.svg.setAttribute("role", "img"); host.append(this.head, this.svg); this.off = new Set();
      this.obs = new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && w !== this.w) this.draw(); }); this.obs.observe(host);
      const move = e => { const b = this.svg.getBoundingClientRect(); this.cursor((e.clientX - b.left)*this.w/b.width); };
      this.svg.addEventListener("pointermove", move); this.svg.addEventListener("pointerdown", move); this.svg.addEventListener("pointerleave", () => this.cursor(null));
    }
    set(spec) { this.spec = spec; this.draw(); }
    /* Nothing to show: the last curves go, so that they cannot be taken for the present ones. */
    none() { this.spec = null; UI.clear(this.head); this.svg.innerHTML = ""; this.svg.setAttribute("height", 0); }
    draw() {
      const s = this.spec, w = this.w = Math.round(this.host.clientWidth); if (!s || !w) return;
      const small = w < 520, L = s.left || (small ? 44 : 54), Rr = 10, T = 8, B = 40, gap = 14, x = s.x, px = this.px = v => L + (w - L - Rr)*(x.log ? Math.log(v/x.min)/Math.log(x.max/x.min) : (v - x.min)/(x.max - x.min)); this.inv = p => { const q = (p - L)/(w - L - Rr); return x.log ? x.min*Math.pow(x.max/x.min, q) : x.min + q*(x.max - x.min); };
      this.L = L; let top = T, out = "", id = "c" + Math.random().toString(36).slice(2, 8); this.panels = [];
      // ticks of the horizontal axis
      const xt = [], xm = [];
      if (x.log) { for (let e = Math.floor(Math.log10(x.min)); e <= Math.ceil(Math.log10(x.max)); e++) for (let m = 1; m < 10; m++) { const v = m*Math.pow(10, e); if (v < x.min*0.9999 || v > x.max*1.0001) continue; if (m === 1) xt.push(v); else xm.push(v); } if (xt.length < 2) xt.push(...xm.filter(v => [2, 5].includes(Math.round(v/Math.pow(10, Math.floor(Math.log10(v)*1.0000001)))))); }
      else { const st = x.step || nice(x.max - x.min, small ? 4 : 7); for (let v = Math.ceil(x.min/st - 1e-9)*st; v <= x.max + 1e-9*st; v += st) xt.push(Math.abs(v) < 1e-12*st ? 0 : v); }
      s.panels.forEach((p, k) => {
        const hh = Math.round((p.h || 180)*(small ? 0.86 : 1)), y = p.y, py = v => top + hh*(1 - (y.log ? Math.log(v/y.min)/Math.log(y.max/y.min) : (v - y.min)/(y.max - y.min))), t0 = top;
        const lim = v => Math.max(-1e4, Math.min(1e4, py(v)));
        out += '<clipPath id="' + id + k + '"><rect x="' + L + '" y="' + top + '" width="' + (w - L - Rr) + '" height="' + hh + '"/></clipPath><rect class="bg" x="' + L + '" y="' + top + '" width="' + (w - L - Rr) + '" height="' + hh + '"/>';
        for (const v of xm) out += '<path class="g2" d="M' + f1(px(v)) + " " + top + "v" + hh + '"/>';
        for (const v of xt) out += '<path class="g1" d="M' + f1(px(v)) + " " + top + "v" + hh + '"/>';
        const ys = []; if (y.log) { for (let e = Math.floor(Math.log10(y.min)); e <= Math.ceil(Math.log10(y.max)); e++) { const v = Math.pow(10, e); if (v >= y.min*0.999 && v <= y.max*1.001) ys.push(v); } }
        else { const st = y.step || nice(y.max - y.min, hh/42); for (let v = Math.ceil(y.min/st - 1e-9)*st; v <= y.max + 1e-9*st; v += st) ys.push(Math.abs(v) < 1e-9*st ? 0 : v); }
        const base = Math.max(...ys.map(Math.abs));
        for (const v of ys) out += '<path class="g1' + (v === 0 && !y.log ? " zero" : "") + '" d="M' + L + " " + f1(py(v)) + "H" + (w - Rr) + '"/><text class="ty" x="' + (L - 5) + '" y="' + f1(py(v) + 4) + '">' + this.tick(v, y, base) + "</text>";
        out += '<g clip-path="url(#' + id + k + ')">';
        for (const m of p.marks || []) if (m.type === "area") { const a = m.x0 === undefined ? L : px(Math.max(m.x0, x.min)), b = m.x1 === undefined ? w - Rr : px(Math.min(m.x1, x.max)), c = m.y1 === undefined ? top : lim(m.y1), d = m.y0 === undefined ? top + hh : lim(m.y0); out += '<rect class="area c-' + m.c + '" x="' + f1(a) + '" y="' + f1(c) + '" width="' + f1(Math.max(0, b - a)) + '" height="' + f1(Math.max(0, d - c)) + '"/>'; }
        for (const m of p.marks || []) if (m.type === "h") out += '<path class="mark c-' + m.c + '" d="M' + L + " " + f1(lim(m.y)) + "H" + (w - Rr) + '"/>'; else if (m.type === "v" && m.x >= x.min && m.x <= x.max) out += '<path class="mark c-' + m.c + '" d="M' + f1(px(m.x)) + " " + top + "v" + hh + '"/>';
        for (const q of p.lines || []) if (!this.off.has(q.id || q.name)) out += '<path class="line c-' + q.c + (q.cls ? " " + q.cls : "") + '"' + (q.dash ? ' stroke-dasharray="' + q.dash + '"' : "") + (q.w ? ' stroke-width="' + q.w + '"' : "") + ' d="' + this.path(q, px, lim, w) + '"/>';
        for (const q of p.dots || []) if (!this.off.has(q.id || q.name)) for (let i = 0; i < q.x.length; i++) if (isFinite(q.y[i])) out += '<circle class="dot c-' + q.c + (q.hollow ? " hollow" : "") + '" cx="' + f1(px(q.x[i])) + '" cy="' + f1(lim(q.y[i])) + '" r="' + (q.r || 3.6) + '"/>';
        out += "</g>";
        // the name of the panel stands at the top left; where the curves need that place, at the bottom left, at the bottom right or at the top right
        const ruled = (a, b) => (p.marks || []).some(m => m.type === "h" && lim(m.y) > a && lim(m.y) < b); let ny = top + 15, nx = L + 6, na = "start"; if (y.label) {
          const long = 7.2*y.label.length + 14, R = w - Rr, reach = (l, e) => { let up = 1e9, dn = -1e9; for (const q of p.lines || []) if (!this.off.has(q.id || q.name)) for (let i = 1; i < q.x.length; i++) { const a = px(q.x[i - 1]), b = px(q.x[i]), c = lim(q.y[i - 1]), d = lim(q.y[i]); if (b < l || a > e || !isFinite(c + d)) continue; const g = X => b > a ? c + (d - c)*(X - a)/(b - a) : d, r = [g(Math.max(a, l)), g(Math.min(b, e))]; up = Math.min(up, ...r); dn = Math.max(dn, ...r); } return [up, dn]; };
          const [up, dn] = reach(L, L + long); if (up < top + 20 || ruled(top + 3, top + 20)) {
            if (dn < top + hh - 22) ny = top + hh - 7;
            else { const [u2, d2] = reach(R - long, R); if (d2 < top + hh - 22 && !ruled(top + hh - 22, top + hh)) { ny = top + hh - 7; nx = R - 6; na = "end"; } else if (u2 > top + 20 && !ruled(top, top + 20)) { nx = R - 6; na = "end"; } }
          }
        }
        const placed = [];
        if (y.label) placed.push(na === "end" ? [nx - 7*y.label.length, nx + 6, ny] : [L, L + 7*y.label.length, ny]);
        for (const m of p.marks || []) if (m.text && (m.type === "note" || m.type === "v" || m.type === "h")) {
          let mx, my, an = m.an || "start"; if (m.type === "v") { if (m.x < x.min || m.x > x.max) continue; mx = px(m.x) + (an === "end" ? -5 : 5); my = top + (m.dy || 14); } else if (m.type === "h") { mx = an === "end" ? w - Rr - 5 : L + 6; my = lim(m.y) - 5; if (my < top + 10) my += 19; } else { mx = px(m.x) + (m.dx || 0); my = lim(m.y) + (m.dy || 0); }
          if (m.type === "v" && an === "start" && mx > w - 90) { an = "end"; mx = px(m.x) - 5; } if (my < top || my > top + hh) continue;
          const wide = 6.6*m.text.length + 6, x0 = an === "end" ? mx - wide : mx, x1 = x0 + wide; for (let k2 = 0; k2 < 4 && placed.some(q => x0 < q[1] && x1 > q[0] && Math.abs(my - q[2]) < 14); k2++) my += 15; placed.push([x0, x1, my]);
          out += '<text class="note c-' + m.c + '" text-anchor="' + an + '" x="' + f1(mx) + '" y="' + f1(my) + '">' + UI.esc(m.text) + "</text>";
        }
        if (y.label) out += '<text class="yl"' + (na === "end" ? ' text-anchor="end"' : "") + ' x="' + nx + '" y="' + ny + '">' + UI.esc(y.label) + "</text>";
        this.panels.push({ p, py: lim, top, hh }); top += hh + gap; void t0;
      });
      const end = top - gap; let last = -1e9;
      for (const v of xt) { const q = px(v), t = this.tick(v, x, x.max); if (q - last < (small ? 34 : 40)) continue; out += '<text class="tx" x="' + f1(Math.min(q, w - Rr - 8)) + '" y="' + (end + 16) + '">' + t + "</text>"; last = q; }
      if (x.label) out += '<text class="xl" x="' + f1((L + w - Rr)/2) + '" y="' + (end + 34) + '">' + UI.esc(x.label) + "</text>";
      const H = end + (x.label ? B : 22); this.H = H; this.end = end;
      this.svg.setAttribute("viewBox", "0 0 " + w + " " + H); this.svg.setAttribute("width", w); this.svg.setAttribute("height", H); if (s.alt) this.svg.setAttribute("aria-label", s.alt);
      this.svg.innerHTML = out + '<g class="cur"></g>'; this.cur = this.svg.lastChild; this.legend(null);
    }
    tick(v, a, base) {
      if (a.fmt) return UI.esc(a.fmt(v));
      if (a.unit === undefined || a.unit === null) return UI.esc(P.plain(Number(v.toPrecision(4)), 4));
      if (a.unit === "dB" || a.unit === "\u00b0" || a.unit === "") return UI.esc(P.plain(Number(v.toPrecision(5)), 5));
      if (v === 0) return "0";
      const [, u] = P.eng(base, a.unit, 3), [n, u2] = P.eng(v, a.unit, 3); void u; void u2;
      return UI.esc(a.log || a.short ? n + (u2.length > a.unit.length ? u2[0] : "") : n + (u2.length > a.unit.length ? u2[0] : ""));
    }
    path(q, px, py, w) {
      const n = q.x.length; if (n > 3*w) {         // many samples: the lowest and the highest of every pixel column
        let d = "", col = null, lo = 0, hi = 0, first = true;
        const put = () => { if (col === null) return; d += (first ? "M" : "L") + col + " " + f1(py(lo)) + "L" + col + " " + f1(py(hi)); first = false; };
        for (let i = 0; i < n; i++) { const c = Math.round(px(q.x[i])*2)/2, y = q.y[i]; if (!isFinite(y)) continue; if (c !== col) { put(); col = c; lo = hi = y; } else { if (y < lo) lo = y; if (y > hi) hi = y; } }
        put(); return d;
      }
      let d = "", up = true; for (let i = 0; i < n; i++) { const y = q.y[i]; if (y === null || !isFinite(y)) { up = true; continue; } d += (up ? "M" : "L") + f1(px(q.x[i])) + " " + f1(py(y)); up = false; } return d;
    }
    legend(at) {
      const s = this.spec; UI.clear(this.head); if (s.legend === false) return;
      if (at !== null) this.head.append(h("span.at", (s.read ? s.read(at) : P.show(at, s.x.unit || "", 3))));
      const seen = new Set();
      s.panels.forEach(p => [...(p.lines || []), ...(p.dots || [])].forEach(q => {
        const key = q.id || q.name; if (!q.name || seen.has(key)) return; seen.add(key);
        const vals = at === null || this.off.has(key) ? "" : s.panels.map(z => { const l = [...(z.lines || [])].find(a => (a.id || a.name) === key); if (!l) return null; const y = UI.at(l, at, s.x.log); return y === null ? null : (z.y.say ? z.y.say(y) : P.show(y, z.y.unit || "", 3)); }).filter(Boolean).join(", ");
        const dot = !(p.lines || []).includes(q), chip = h(this.opt.toggle ? "button.lk" : "span.lk", { type: this.opt.toggle ? "button" : null, "aria-pressed": this.opt.toggle ? String(!this.off.has(key)) : null, onclick: this.opt.toggle ? () => { if (this.off.has(key)) this.off.delete(key); else this.off.add(key); this.draw(); if (this.opt.toggle !== true) this.opt.toggle(this.off); } : null },
          h("span.sw", { html: '<svg width="26" height="10" aria-hidden="true">' + (dot ? '<circle class="dot c-' + q.c + (q.hollow ? " hollow" : "") + '" cx="13" cy="5" r="3.6"/>' : '<path class="line c-' + q.c + '" d="M1 5H25"' + (q.dash ? ' stroke-dasharray="' + q.dash + '"' : "") + (q.w ? ' stroke-width="' + q.w + '"' : "") + "/>") + "</svg>" }), q.html ? h("span", { html: q.html }) : q.name, vals ? h("b", " " + vals) : null);
        if (this.off.has(key)) chip.classList.add("off"); this.head.append(chip);
      }));
    }
    cursor(p) {
      if (!this.spec || !this.cur) return;
      if (p === null || p < this.L || p > this.w - 10) { this.cur.innerHTML = ""; this.legend(null); if (this.opt.onread) this.opt.onread(null); return; }
      const at = this.inv(p); let out = '<path class="cursor" d="M' + f1(p) + " " + this.panels[0].top + "V" + this.end + '"/>';
      for (const z of this.panels) for (const q of z.p.lines || []) { if (this.off.has(q.id || q.name) || !q.name) continue; const y = UI.at(q, at, this.spec.x.log); if (y !== null) { const v = z.py(y); if (v >= z.top - 1 && v <= z.top + z.hh + 1) out += '<circle class="dot c-' + q.c + '" cx="' + f1(p) + '" cy="' + f1(v) + '" r="3.2"/>'; } }
      this.cur.innerHTML = out; this.legend(at); if (this.opt.onread) this.opt.onread(at);
    }
  };
  /* The value of a curve at x, between its samples. */
  UI.at = (q, x, log) => {
    const X = q.x, n = X.length; if (!n || x < X[0] || x > X[n - 1]) return null; let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; }
    const y0 = q.y[a], y1 = q.y[b]; if (y0 === null || y1 === null || !isFinite(y0) || !isFinite(y1)) return null; if (X[b] === X[a]) return y1;
    const w = log ? Math.log(x/X[a])/Math.log(X[b]/X[a]) : (x - X[a])/(X[b] - X[a]); return y0 + w*(y1 - y0);
  };
  // magnitude in dB and phase in degrees of complex numbers {re, im}, the phase followed from the first sample on
  UI.dB = z => Array.from(z.re, (r, i) => 20*Math.log10(Math.hypot(r, z.im[i])));
  UI.deg = (z, top) => { const a = P.unwrap(Array.from(z.re, (r, i) => Number.isNaN(r) ? NaN : Math.atan2(z.im[i], r)*180/Math.PI)); const f = a.findIndex(x => !Number.isNaN(x)); if (f < 0) return a; const off = 360*Math.ceil((a[f] - (top === undefined ? 90 : top))/360); return a.map(x => x - off); };
  // Apply a display convention only to loop ratios. Transfer-function phases
  // such as plant gain, impedance and input disturbance stay in their own frame.
  UI.loopPhase=(z,shift=180,top=90)=>UI.deg(z,top).map(angle=>angle+shift);
  UI.voltageAxis=X=>{
    const a=Studio.phaseAxis(UI.W?.phaseView||UI.kept("loop-phase")||"dc",X?.lowAngle?.Tv);
    const label=a.fallback?"return (DC unresolved)":a.mode==="dc"?"relative phase":a.mode==="raw"?"return phase":"signed phase";
    return {...a,label};
  };
  UI.cplx = list => ({ re: list.map(z => z ? z.re : NaN), im: list.map(z => z ? z.im : NaN) });
  UI.range = (ys, pad, step) => { let a = Infinity, b = -Infinity; for (const y of ys) for (const v of y) if (v !== null && isFinite(v)) { if (v < a) a = v; if (v > b) b = v; } if (!isFinite(a)) return [0, 1]; const q = (b - a || Math.abs(b) || 1)*(pad === undefined ? 0.06 : pad); a -= q; b += q; if (step) { a = Math.floor(a/step)*step; b = Math.ceil(b/step)*step; } return [a, b]; };
})();

