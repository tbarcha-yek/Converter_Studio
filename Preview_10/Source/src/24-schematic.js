
/* schematic.js - the circuit of every converter, drawn from a list of parts and wires. A part knows the values that belong
   to it, a switch or diode its name in the exact model, so that the picture can show which of them conduct and where the
   current runs in every interval of the period. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h;
  const COIL = n => { let d = "M" + (-4.5*n) + " 0"; for (let i = 0; i < n; i++) d += "a4.5 4.5 0 0 1 9 0"; return d; };
  const SHAPE = {                                  // [half length, picture along the x axis]
    L: [18, '<path d="' + COIL(4) + '"/>'], coil: [27, '<path d="' + COIL(6) + '"/>'], R: [15, '<path d="M-15 0l2.5-5l5 10l5-10l5 10l5-10l5 10l2.5-5"/>'], C: [3, '<path class="thick" d="M-3-11V11M3-11V11"/>'],
    D: [8, '<path class="fill" d="M-8-8L8 0L-8 8Z"/><path class="thick" d="M8-8V8"/>'],
    Q: [14, '<path d="M-14 0H-8V-9M14 0H8V-9M0-9V0H8M0-14V-20"/><path class="thick" d="M-11-9H-5M-3-9H3M5-9H11M-9-14H9"/><path class="fill" d="M0-8L-3-3H3Z"/>'],
    load: [18, '<rect x="-18" y="-7" width="36" height="14" rx="2"/>']
  };
  class Sheet {
    constructor(w, hh) { this.w = w; this.h = hh; this.items = []; this.lead = []; this.loops = []; this.top = []; this.rec = []; }      // rec: the same without markup, for the drawings of the book
    wire(...pts) { this.rec.push(["wire", pts]); this.lead.push("M" + pts.map(p => p.join(" ")).join("L")); return this; }
    dot(x, y) { this.rec.push(["dot", x, y]); this.top.push('<circle class="node" cx="' + x + '" cy="' + y + '" r="2.6"/>'); return this; }
    pol(x, y) { this.rec.push(["pol", x, y]); this.top.push('<circle class="pol" cx="' + x + '" cy="' + y + '" r="2.2"/>'); return this; }
    term(x, y) { this.rec.push(["term", x, y]); this.top.push('<circle class="term" cx="' + x + '" cy="' + y + '" r="3.4"/>'); return this; }
    core(x, y0, y1) { this.rec.push(["core", x, y0, x, y1]); this.top.push('<path class="core" d="M' + (x - 2.5) + " " + y0 + "V" + y1 + "M" + (x + 2.5) + " " + y0 + "V" + y1 + '"/>'); return this; }
    hcore(y, x0, x1) { this.rec.push(["core", x0, y, x1, y]); this.top.push('<path class="core" d="M' + x0 + " " + (y - 2.5) + "H" + x1 + "M" + x0 + " " + (y + 2.5) + "H" + x1 + '"/>'); return this; }
    /* o: {id: device name, keys: values, name: TeX-like name, side: where the label stands, flip, lab: false} */
    part(type, x1, y1, x2, y2, o) {
      const s = SHAPE[type], mx = (x1 + x2)/2, my = (y1 + y2)/2, a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), q = Math.sin(a);
      this.rec.push(["part", type, x1, y1, x2, y2, o || {}]); this.lead.push("M" + x1 + " " + y1 + "L" + (mx - s[0]*c) + " " + (my - s[0]*q) + "M" + (mx + s[0]*c) + " " + (my + s[0]*q) + "L" + x2 + " " + y2);
      this.items.push(Object.assign({ type, mx, my, a: a*180/Math.PI }, o || {})); return this;
    }
    text(x, y, t, an, cls) { this.rec.push(["text", x, y, t, an || "start", cls || "lab"]); this.top.push('<text class="' + (cls || "lab") + '" x="' + x + '" y="' + y + '" text-anchor="' + (an || "start") + '">' + t + "</text>"); return this; }
    loop(when, ...pts) { this.loops.push({ when, d: "M" + pts.map(p => p.join(" ")).join("L") }); return this; }
  }
  const sub = s => s.replace(/_(\{([^}]*)\}|(\w))/g, (_, a, b, c) => '<tspan class="sub" dy="4">' + (b || c) + '</tspan><tspan dy="-4">\u200a</tspan>');

  // ---------------------------------------------------------------- the pieces that several circuits share
  const Vin = (s, x, y0, y1) => s.term(x, y0).term(x, y1).text(x - 2, (y0 + y1)/2 + 1, sub("V_g"), "start", "lab b vin");
  function output(s, x, y0, y1, o) {               // the output capacitor and the load behind the node at x
    o = o || {}; s.wire([x, y0], [x + 134, y0]).wire([x, y1], [x + 134, y1]);
    s.part("C", x + 20, y0, x + 20, y1, { keys: ["C", "Rc"].concat(o.v && o.v.Lesl > 0 ? ["Lesl"] : []), name: "C", side: "right", more: beside(o.v) }).dot(x + 20, y0).dot(x + 20, y1);
    s.part("load", x + 134, y0, x + 134, y1, { keys: ["load"], name: o.name || "V_o", side: "left", load: true });
  }
  const beside = v => v && v.ncer > 0 ? ["+ " + v.ncer + "\u2009\u00d7\u2009" + P.show(v.Ccer1, "F")] : null;       // ceramic capacitors beside the others: a line under their values
  function outlet(s, v, x, y0, y1, o) { o = Object.assign({}, o, { v }); if (v.two) twoStage(s, x, y0, y1, o); else output(s, x, y0, y1, o); return x + (v.two ? 216 : 134); }       // one stage or two; returns where the load stands
  const wider = v => v.two ? v.doubler ? 98 : 82 : 0;
  function twoStage(s, x, y0, y1, o) {             // the second filter stage
    s.part("C", x + 14, y0, x + 14, y1, { keys: ["C"], name: "C", side: "right", more: beside(o && o.v) }).dot(x + 14, y0).dot(x + 14, y1).part("L", x + 34, y0, x + 92, y0, { keys: ["Lf"], name: "L_f", side: "top" }).wire([x, y0], [x + 34, y0]);
    s.part("C", x + 104, y0, x + 104, y1, { keys: ["Cf"], name: "C_f", side: "right" }).dot(x + 104, y0).dot(x + 104, y1).wire([x + 92, y0], [x + 216, y0]).wire([x, y1], [x + 216, y1]).part("load", x + 216, y0, x + 216, y1, { keys: ["load"], name: o && o.name || "V_o", side: "left", load: true });
  }
  const rail = (s, x0, x1, y) => s.wire([x0, y], [x1, y]);
  const rectifier = (s, sr, x1, y1, x2, y2, o) => sr ? s.part("Q", x2, y2, x1, y1, Object.assign({}, o, { id: o.sr, flip: o.flip })) : s.part("D", x1, y1, x2, y2, Object.assign({}, o, { id: o.d }));

  const DRAW = {
    buck(v) {
      const s = new Sheet(420 + wider(v), 226), t = 58, b = 186, n = v.N > 1;
      Vin(s, 16, t, b); s.wire([16, t], [56, t]); rail(s, 16, 170, b);
      s.part("Q", 56, t, 112, t, { id: "Q1", name: "Q_1", side: "bottom" }).wire([112, t], [150, t]).dot(150, t);
      if (v.rect === "diode" && !n) s.part("D", 150, b, 150, t, { id: "D2", name: "D_2", side: "right" }); else s.part("Q", 150, t, 150, b, { id: "Q2", name: "Q_2", side: "right" });
      s.dot(150, b).part("L", 150, t, 262, t, { keys: ["L"], name: "L", side: "top" }); rail(s, 150, 262, b);
      if (n) s.text(150, 22, v.N + " of these in parallel", "middle", "lab dim").wire([40, 32], [252, 32], [252, 206], [40, 206], [40, 32]);
      const end = outlet(s, v, 262, t, b);
      s.loop(on => on.has("Q1"), [16, t], [end, t], [end, b], [16, b]).loop(on => on.has("Q2") || on.has("D2"), [150, b], [150, t], [end, t], [end, b], [150, b]);
      if (n) s.boxed = 1; return s;
    },
    boost(v) {
      const s = new Sheet(420 + wider(v), 216), t = 50, b = 180, c = v.two ? 276 : 282; Vin(s, 16, t, b); rail(s, 16, 262, b); s.part("L", 16, t, 140, t, { keys: ["L"], name: "L", side: "top" }).wire([140, t], [160, t]).dot(160, t).dot(160, b);
      s.part("Q", 160, t, 160, b, { id: "Q1", name: "Q_1", side: "right" }).part("D", 160, t, 262, t, { id: "D1", name: "D_1", side: "top" }); const e = outlet(s, v, 262, t, b);
      s.loop(on => on.has("Q1"), [16, t], [160, t], [160, b], [16, b]).loop(on => on.has("Q1"), [c, t], [e, t], [e, b], [c, b], [c, t]).loop(on => on.has("D1"), [16, t], [e, t], [e, b], [16, b]); return s;
    },
    buckboost(v) {
      const s = new Sheet(420 + wider(v), 216), t = 50, b = 180, c = v.two ? 276 : 282; Vin(s, 16, t, b); rail(s, 16, 262, b); s.part("Q", 16, t, 120, t, { id: "Q1", name: "Q_1", side: "bottom" }).wire([120, t], [150, t]).dot(150, t).dot(150, b);
      s.part("L", 150, t, 150, b, { keys: ["L"], name: "L", side: "right" }).part("D", 262, t, 150, t, { id: "D1", name: "D_1", side: "top" }); const e = outlet(s, v, 262, t, b, { name: "\u2212V_o" });
      s.loop(on => on.has("Q1"), [16, t], [150, t], [150, b], [16, b]).loop(on => on.has("Q1"), [c, b], [e, b], [e, t], [c, t], [c, b]).loop(on => on.has("D1"), [150, t], [150, b], [e, b], [e, t], [150, t]); return s;
    },
    primaryTwo(s, x, t, b, fly) {                  // two switches and two clamp diodes around the primary winding
      const y0 = 104, y1 = 158; Vin(s, 14, t, b); rail(s, 14, x, t); rail(s, 14, x, b);
      s.part("Q", x, t, x, y0 - 8, { id: "Q1", name: "Q_1", side: "right" }).part("coil", x, y0 - 8, x, y1 + 8, {}).part("Q", x, y1 + 8, x, b, { id: "Q1", name: "Q_1'", side: "right" });
      const p = x - 67, q = x - 41;                  // the upper diode sits above the wire that crosses its lead
      s.part("D", p, b, p, y0 - 8, { id: "Dc", lab: false }).wire([p, y0 - 8], [x, y0 - 8]).wire([q, y1 + 8], [q, 88]).part("D", q, 88, q, t, { id: "Dc", lab: false }).wire([q, y1 + 8], [x, y1 + 8]).dot(x, y0 - 8).dot(x, y1 + 8).dot(p, b).dot(q, t);
      s.loop(on => on.has("Q1"), [14, t], [x, t], [x, b], [14, b]).loop(on => on.has("Dc"), [14, b], [p, b], [p, y0 - 8], [x, y0 - 8], [x, y1 + 8], [q, y1 + 8], [q, t], [14, t]); void fly;
    },
    turnsText(s, v, x, y, room) { const t = v.n > 0 ? v.Np + ":" + v.Ns : ""; s.text(x, y, t, "middle", t.length > 4 && !room ? "lab tight" : "lab"); },
    apart(v) { return (v.Np + ":" + v.Ns).length > 4 ? 8 : 0; },      // two-digit turns on both sides need more room between the windings
    forwardSecondary(s, v, x, b) {                 // winding, forward and freewheel rectifier, inductor
      const t = 62, sr = v.rect === "sr"; s.part("coil", x, 96, x, 166, {}).wire([x, 96], [x, t]).wire([x, 166], [x, b - 28]).pol(x + 9, 100);
      rectifier(s, sr, x, t, x + 74, t, { d: "D1", sr: "QF", name: sr ? "Q_F" : "D_1", side: "top" }); rectifier(s, sr, x + 74, b - 28, x + 74, t, { d: "D2", sr: "QW", name: sr ? "Q_W" : "D_2", side: "right" }); s.dot(x + 74, t).dot(x + 74, b - 28);
      s.part("L", x + 74, t, x + 160, t, { keys: ["L"], name: "L", side: "top" }); rail(s, x, x + 160, b - 28); const e = x + 160;
      const end = outlet(s, v, e, t, b - 28), f = sr ? "QF" : "D1", w = sr ? "QW" : "D2";
      s.loop(on => on.has(f), [x, 166], [x, t], [end, t], [end, b - 28], [x, b - 28], [x, 166]).loop(on => on.has(w), [x + 74, b - 28], [x + 74, t], [end, t], [end, b - 28], [x + 74, b - 28]);
    },
    forward2(v) { const g = DRAW.apart(v), s = new Sheet(470 + g + wider(v), 252), t = 26, b = 236; DRAW.primaryTwo(s, 118, t, b); s.core(136 + g/2, 98, 164).pol(109, 100); DRAW.turnsText(s, v, 136 + g/2, 90, true); DRAW.forwardSecondary(s, v, 154 + g, b); return s; },
    forward1(v) {
      const g = DRAW.apart(v), s = new Sheet(470 + g + wider(v), 252), t = 26, b = 236, x = 118; Vin(s, 14, t, b); rail(s, 14, x, t); rail(s, 14, x, b);
      s.part("coil", x, 96, x, 166, {}).wire([x, t], [x, 96]).part("Q", x, 166, x, b, { id: "Q1", name: "Q_1", side: "right" }).part("coil", 74, 96, 74, 166, {}).wire([74, t], [74, 96]).part("D", 74, b, 74, 166, { id: "Dr", lab: false }).dot(74, t).dot(74, b).pol(109, 100).pol(83, 162).core(136 + g/2, 98, 164); DRAW.turnsText(s, v, 136 + g/2, 184, true);
      s.loop(on => on.has("Q1"), [14, t], [x, t], [x, b], [14, b]).loop(on => on.has("Dr"), [14, b], [74, b], [74, t], [14, t]); DRAW.forwardSecondary(s, v, 154 + g, b); return s;
    },
    clamp(v) {
      const g = DRAW.apart(v), s = new Sheet(470 + g + wider(v), 252), t = 26, b = 236, x = 118; Vin(s, 14, t, b); rail(s, 14, x, t); rail(s, 14, x, b);
      s.wire([x, t], [x, 96]).part("coil", x, 96, x, 166, {}).part("Q", x, 166, x, b, { id: "Q1", name: "Q_1", side: "right" }).dot(x, 172).wire([x, 172], [66, 172]).part("Q", 66, 96, 66, 172, { id: "Q2", name: "Q_2", side: "right" }).part("C", 66, 96, 66, t, { keys: ["Ccl"], name: "C_{cl}", side: "right" }).dot(66, t).pol(109, 100).core(136 + g/2, 98, 164); DRAW.turnsText(s, v, 136 + g/2, 184, true);
      s.loop(on => on.has("Q1"), [14, t], [x, t], [x, b], [14, b]).loop(on => on.has("Q2"), [66, t], [x, t], [x, 172], [66, 172], [66, t]); DRAW.forwardSecondary(s, v, 154 + g, b); return s;
    },
    fedSecondary(s, v, x, b) {                     // behind a push-pull or a bridge: center tap or current doubler
      const sr = v.rect === "sr", r = b - 6;
      if (v.doubler) {
        const t = 50, m = 184; s.part("coil", x, 90, x, 146, {}).wire([x, 90], [x, t], [x + 62, t]).wire([x, 146], [x, m], [x + 62, m]).pol(x + 9, 94);
        rectifier(s, sr, x + 26, r, x + 26, t, { d: "D1", sr: "QS1", name: sr ? "Q_{S1}" : "D_1", side: "right" }); rectifier(s, sr, x + 62, r, x + 62, m, { d: "D2", sr: "QS2", name: sr ? "Q_{S2}" : "D_2", side: "right" }); s.dot(x + 26, t).dot(x + 62, m).dot(x + 62, r).dot(x + 26, r);
        s.part("L", x + 62, t, x + 150, t, { keys: ["L"], name: "L", side: "top" }).part("L", x + 62, m, x + 150, m, { keys: ["L"], name: "L", side: "top" }).wire([x + 150, m], [x + 150, t]).dot(x + 150, t); rail(s, x + 26, x + 150, r); const o = v.two ? x + 166 : x + 150; if (v.two) s.wire([x + 150, t], [o, t]).wire([x + 150, r], [o, r]);
        const e = outlet(s, v, o, t, r), A = sr ? "QS1" : "D1", B = sr ? "QS2" : "D2"; s.loop(on => on.has(A), [x + 26, r], [x + 26, t], [e, t], [e, r], [x + 26, r]).loop(on => on.has(B), [x + 62, r], [x + 62, m], [x + 150, m], [x + 150, t], [e, t], [e, r], [x + 62, r]);
      } else {
        const t = 40, m = 200; s.part("coil", x, 62, x, 118, {}).part("coil", x, 118, x, 174, {}).wire([x, 62], [x, t]).wire([x, 174], [x, m]).pol(x + 9, 66).pol(x + 9, 122).dot(x, 118);
        rectifier(s, sr, x, t, x + 70, t, { d: "DA", sr: "QSA", name: sr ? "Q_{SA}" : "D_A", side: "top" }); rectifier(s, sr, x, m, x + 70, m, { d: "DB", sr: "QSB", name: sr ? "Q_{SB}" : "D_B", side: "bottom" }); s.wire([x + 70, m], [x + 70, t]).dot(x + 70, t).wire([x, 118], [x + 92, 118], [x + 92, r]).dot(x + 92, r);
        s.part("L", x + 70, t, x + 150, t, { keys: ["L"], name: "L", side: "top" }); rail(s, x + 92, x + 150, r);
        const e = outlet(s, v, x + 150, t, r), A = sr ? "QSA" : "DA", B = sr ? "QSB" : "DB"; s.loop(on => on.has(A), [x, 118], [x, t], [e, t], [e, r], [x + 92, r], [x + 92, 118], [x, 118]).loop(on => on.has(B), [x, 118], [x, m], [x + 70, m], [x + 70, t], [e, t], [e, r], [x + 92, r], [x + 92, 118], [x, 118]);
      }
    },
    pushpull(v) {
      const s = new Sheet(464 + wider(v), 262), b = 250, x = 132; s.term(14, 118).term(14, b).text(12, 186, sub("V_g"), "start", "lab b vin").wire([14, 118], [x, 118]).dot(x, 118); rail(s, 14, 104, b);
      s.part("coil", x, 62, x, 118, {}).part("coil", x, 118, x, 174, {}).pol(x - 9, 66).pol(x - 9, 122).wire([x, 62], [62, 62], [62, 176]).part("Q", 62, 176, 62, b, { id: "QA", name: "Q_A", side: "left", flip: true }).wire([x, 174], [104, 174], [104, 182]).part("Q", 104, 182, 104, b, { id: "QB", name: "Q_B", side: "right" }).dot(62, b); s.core(150, 58, 178); DRAW.turnsText(s, v, 150, 196);
      s.loop(on => on.has("QA"), [14, 118], [x, 118], [x, 62], [62, 62], [62, b], [14, b]).loop(on => on.has("QB"), [14, 118], [x, 118], [x, 174], [104, 174], [104, b], [14, b]); DRAW.fedSecondary(s, v, 168, b); return s;
    },
    bridge(v, shifted) {
      const s = new Sheet(492 + wider(v), 262), b = 250, t = 14, x = 160, p = 92, q = 150; Vin(s, 14, t, b); rail(s, 14, 108, t); rail(s, 14, 108, b);
      s.part("Q", 58, t, 58, p, { id: "QA", name: "Q_A", side: "left", flip: true }).part("Q", 58, p, 58, b, { id: "QB", name: "Q_B", side: "left", flip: true }).part("Q", 108, t, 108, p, { id: "QC", name: "Q_C", side: "right" }).wire([108, p], [108, q]).part("Q", 108, q, 108, b, { id: "QD", name: "Q_D", side: "right" }).dot(58, p).dot(108, q).dot(58, t).dot(58, b);
      if (shifted) s.wire([58, p], [112, p]).part("L", 112, p, x, p, { keys: ["Lr"], name: "L_r", side: "bottom" }); else s.wire([58, p], [x, p]);
      s.part("coil", x, p, x, q, {}).wire([108, q], [x, q]).pol(x - 9, p + 12).core(178, 88, 154); DRAW.turnsText(s, v, 178, 172);
      s.loop(on => on.has("QA") && on.has("QD"), [14, t], [58, t], [58, p], [x, p], [x, q], [108, q], [108, b], [14, b]).loop(on => on.has("QC") && on.has("QB"), [14, t], [108, t], [108, q], [x, q], [x, p], [58, p], [58, b], [14, b])
        .loop(on => on.has("QA") && on.has("QC") && !on.has("QD") && !on.has("QB"), [58, t], [58, p], [x, p], [x, q], [108, q], [108, t], [58, t]).loop(on => on.has("QB") && on.has("QD") && !on.has("QA") && !on.has("QC"), [58, b], [58, p], [x, p], [x, q], [108, q], [108, b], [58, b]); DRAW.fedSecondary(s, v, 196, b); return s;
    },
    psfb(v) { return DRAW.bridge(v, true); },
    flySecondary(s, v, x, b) {
      const t = 62, c = v.two ? x + 118 : x + 124; s.part("coil", x, 96, x, 166, {}).wire([x, 96], [x, t]).wire([x, 166], [x, b - 28]).pol(x + 9, 162).part("D", x, t, x + 104, t, { id: "D1", name: "D_1", side: "top" }); rail(s, x, x + 104, b - 28);
      const e = outlet(s, v, x + 104, t, b - 28); s.loop(on => on.has("D1"), [x, 166], [x, t], [e, t], [e, b - 28], [x, b - 28], [x, 166]).loop(on => !on.has("D1"), [c, t], [e, t], [e, b - 28], [c, b - 28], [c, t]);
    },
    flyback(v) {
      const g = DRAW.apart(v), s = new Sheet(412 + g + wider(v), 252), t = 26, b = 236, x = 122; Vin(s, 14, t, b); rail(s, 14, x, t); rail(s, 14, x, b);
      s.wire([x, t], [x, 96]).part("coil", x, 96, x, 166, {}).part("Q", x, 166, x, b, { id: "Q1", name: "Q_1", side: "right" }).dot(x, 172).wire([x, 172], [84, 172]).part("D", 84, 172, 84, 112, { id: "Dc", lab: false }).wire([84, 112], [84, 104]).part("C", 84, 104, 84, t, { keys: ["Ccl"], lab: false }).wire([84, 104], [54, 104]).part("R", 54, 104, 54, t, { keys: ["Rcl"], lab: false }).dot(84, 104).dot(84, t).dot(54, t).text(47, 69, "clamp", "end", "lab dim").pol(113, 100).core(140 + g/2, 98, 164); DRAW.turnsText(s, v, 140 + g/2, 184, true);
      s.loop(on => on.has("Q1"), [14, t], [x, t], [x, b], [14, b]).loop(on => on.has("Dc"), [84, t], [x, t], [x, 172], [84, 172], [84, t]); DRAW.flySecondary(s, v, 158 + g, b); return s;
    },
    flyback2(v) { const g = DRAW.apart(v), s = new Sheet(410 + g + wider(v), 252), t = 26, b = 236; DRAW.primaryTwo(s, 118, t, b, true); s.core(136 + g/2, 98, 164).pol(109, 100); DRAW.turnsText(s, v, 136 + g/2, 90, true); DRAW.flySecondary(s, v, 154 + g, b); return s; },
    flybuck(v) {
      const s = new Sheet(430, 250), t = 122, b = 230; Vin(s, 16, t, b); s.wire([16, t], [52, t]); rail(s, 16, 280, b); s.part("Q", 52, t, 106, t, { id: "Q1", name: "Q_1", side: "bottom" }).wire([106, t], [140, t]).dot(140, t).part("Q", 140, t, 140, b, { id: "Q2", name: "Q_2", side: "right" }).dot(140, b);
      s.part("coil", 140, t, 262, t, { keys: ["Lm"], name: "L_m", side: "bottom" }).hcore(106, 172, 230).pol(172, 114); s.wire([172, 92], [150, 92], [150, 44], [398, 44]).part("coil", 230, 92, 172, 92, {}).pol(172, 100).part("D", 230, 92, 300, 92, { id: "D2", name: "D_2", side: "top" }).wire([300, 92], [398, 92]);
      s.part("C", 318, 92, 318, 44, { keys: ["C21"], lab: false }).dot(318, 92).dot(318, 44).part("load", 398, 92, 398, 44, { keys: ["V2t"], name: "V_2", side: "left", load: "V2" }); s.wire([262, t], [398, t]); rail(s, 280, 398, b); s.part("C", 290, t, 290, b, { keys: ["C", "Rc"], name: "C", side: "right" }).dot(290, t).dot(290, b).part("load", 398, t, 398, b, { keys: ["load"], name: "V_o", side: "left", load: true });
      s.loop(on => on.has("Q1"), [16, t], [398, t], [398, b], [16, b]).loop(on => on.has("Q2"), [140, b], [140, t], [398, t], [398, b], [140, b]).loop(on => on.has("D2"), [150, 92], [398, 92], [398, 44], [150, 44], [150, 92]); void v; return s;
    }
  };

  /* The inside of the picture of a sheet: wires, current loops, parts with their names and values. fs: size of the letters. */
  function picture(s, v, spec, fs, small) {
    let out = "";
    out += '<path class="wire" d="' + s.lead.join("") + '"/>';
    out += '<g class="loops">' + s.loops.map((l, i) => '<path class="loop" data-loop="' + i + '" d="' + l.d + '"/>').join("") + "</g>";
    for (const q of s.items) {
      if (q.type === "Q" && q.side === "right" && Math.abs(Math.abs(q.a) - 90) < 1) q.flip = q.a > 0;                         // the gate away from the name
      out += '<g class="part" ' + (q.id ? 'data-id="' + q.id + '" ' : "") + (q.keys ? 'data-key="' + q.keys[0] + '" ' : "") + 'transform="translate(' + q.mx + " " + q.my + ") rotate(" + q.a + ")" + (q.flip ? " scale(1 -1)" : "") + '">' + SHAPE[q.type][1] + "</g>";
      if (small || q.lab === false || !q.name) continue;
      const val = q.load ? (q.load === "V2" ? [P.show(v.V2t, "V"), P.show(v.I2, "A")] : spec ? [P.show(spec.Vo, "V"), P.show(UI.S.pt ? UI.S.pt.Io : spec.Io, "A")] : []) : (q.keys || []).map(key => v[key] === undefined || !P.SYM[key] ? null : UI.show(key, v[key])).filter(Boolean), lines = ["<tspan class=\"b\">" + sub(q.name) + "</tspan>"].concat(val, q.more || []), lh = fs*1.12, vert = Math.abs(Math.abs(q.a) - 90) < 1;
      let x = q.mx, y = q.my, an = "middle"; const off = q.type === "Q" ? 24 : q.type === "L" || q.type === "coil" ? 12 : 16;
      if (q.side === "right") { x += vert ? (q.type === "Q" ? 13 : off - 2) : off; an = "start"; y += lh*(1 - lines.length)/2 + fs*0.35; } else if (q.side === "left") { x -= q.type === "Q" ? 24 : off - 2; an = "end"; y += lh*(1 - lines.length)/2 + fs*0.35; } else if (q.side === "bottom") y += (q.type !== "Q" ? 12 : Math.abs(q.a) > 90 !== !!q.flip ? 22 : 14) + fs*0.7; else y -= (q.type === "Q" ? 26 : 12) + lh*(lines.length - 1);
      if (q.side === "top" || q.side === "bottom") { if (lines.length > 1 && q.side === "top" && s.boxed) { lines.splice(0, lines.length, lines[0] + "\u2002" + val.join(", ")); y = q.my - 12; } }
      out += '<text class="lab" text-anchor="' + an + '"' + (q.keys ? ' data-key="' + q.keys[0] + '"' : "") + ">" + lines.map((l, i) => '<tspan x="' + x + '" y="' + (y + i*lh).toFixed(1) + '">' + l + "</tspan>").join("") + "</text>";
    }
    out += small ? s.top.filter(q => !q.startsWith("<text")).join("") : s.top.join("");
    return out;
  }
  Object.assign(UI, { DRAW, SHAPE, Sheet, sub, picture });


  // ---------------------------------------------------------------- on the page
  UI.Schematic = class {
    constructor(host, opt) { this.host = host; this.opt = opt || {}; host.classList.add("schem"); }
    set(kind, v, spec) {
      const s = DRAW[kind](v || {}), w = this.host.clientWidth || s.w, k = Math.min(w/s.w, 1.45), fs = this.opt.small ? 15 : Math.max(13, Math.min(19.5, 12.4/k)), out = picture(s, v || {}, spec, fs, this.opt.small);
      this.sheet = s;
      this.host.innerHTML = '<svg viewBox="0 0 ' + s.w + " " + s.h + '" style="font-size:' + fs.toFixed(1) + 'px;max-width:' + Math.round(s.w*(this.opt.small ? 1 : 1.45)) + 'px" role="img" aria-label="Circuit of the ' + UI.esc(P.KIND[kind].name) + '">' + out + "</svg>";
      if (this.opt.onpick) this.host.querySelectorAll("[data-key]").forEach(e => { e.classList.add("pick"); e.addEventListener("click", () => this.opt.onpick(e.getAttribute("data-key"))); });
    }
    /* Shows which devices conduct: on is a set of device names, or null for a circuit at rest. */
    state(on) {
      const svg = this.host.firstChild; if (!svg || !this.sheet) return;
      svg.classList.toggle("live", !!on);
      svg.querySelectorAll(".part[data-id]").forEach(e => { const y = on && on.has(e.getAttribute("data-id")); e.classList.toggle("on", !!y); e.classList.toggle("off", !!on && !y); });
      svg.querySelectorAll(".loop").forEach(e => e.classList.toggle("on", !!on && !!this.sheet.loops[+e.getAttribute("data-loop")].when(on)));
    }
  };
})();

