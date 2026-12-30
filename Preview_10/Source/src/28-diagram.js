
/* diagram.js - the block diagrams of the book, drawn with wires in SVG and blocks as buttons that hold formulas. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, h = UI.h;
  const FACE = { stage: null, Fm: "F_m", He: "H_e(s)", Ri: "R_i", kf: "k_f", kr: "k_r", lag: "e^{-st_d}", Z: "Z(s)", gRs: "\\frac{1}{R_s}\\,e^{-st_d}", Fh: "F_h(s)", gx: "g_x", Rx: "\\frac{1}{R_x}", share: "K(s)", cur: "\\frac{1}{R_s}F_h\\,e^{-st_d}", Do: "D_o\\Big(1-\\frac{s}{\\omega_{rz}}\\Big)", Roff: "\\frac{R_s}{R_{off}}", Gp: "G_p", geq: "g_{eq}", gvc: "g_{vc}", kpk: "k_{pk}" };
  /* blocks: [id, x, y, w, h] with the middle of the block at x, y; wires: paths, an arrow at the end of each; sums: [x, y];
     nodes: [x, y]; signs and labels: [x, y, text]. */
  const LAYOUT = {
    cell: { w: 420, h: 364, blocks: [["stage", 203, 44, 224, 66], ["Fm", 203, 128, 58, 32], ["kf", 92, 188, 52, 32], ["kr", 288, 188, 52, 32], ["He", 268, 246, 62, 32], ["Ri", 338, 246, 48, 32], ["lag", 203, 302, 64, 32]],
      wires: ["M30 32H91", "M52 32V188H66", "M118 188H190", "M203 175V144", "M203 112V77", "M315 28H392", "M356 28V188H314", "M262 188H216", "M315 60H392", "M378 60V246H362", "M314 246H299", "M237 246H216", "M203 233V201", "M203 286V259", "M203 336V318"], sums: [[203, 188], [203, 246]], nodes: [[52, 32], [356, 28], [378, 60]], signs: [[180, 180, "+"], [226, 180, "+"], [212, 212, "+"], [226, 238, "\u2212"], [212, 272, "+"]], labels: [[16, 32, "\\hat v_g"], [406, 28, "\\hat v_o"], [406, 60, "\\hat\\imath_L"], [217, 95, "\\hat d"], [203, 350, "\\hat v_c"]] },
    line: { w: 420, h: 240, blocks: [["gRs", 80, 124, 82, 46], ["Fh", 218, 124, 60, 34], ["Z", 334, 124, 52, 34], ["gx", 152, 56, 50, 32], ["Rx", 240, 204, 50, 44]], wires: ["M26 124H39", "M121 124H139", "M152 26V40", "M152 72V111", "M165 124H188", "M248 124H308", "M360 124H392", "M376 124V204H265", "M215 204H152V137"], sums: [[152, 124]], nodes: [[376, 124]], signs: [[133, 115, "+"], [162, 102, "+"], [162, 152, "\u2212"]], labels: [[14, 124, "\\hat v_c"], [152, 14, "\\hat v_g"], [276, 110, "\\hat\\imath_L"], [406, 124, "\\hat v_o"]] },
    share: { w: 420, h: 240, blocks: [["gRs", 76, 124, 78, 46], ["Fh", 194, 124, 54, 34], ["share", 266, 124, 48, 34], ["Z", 346, 124, 46, 34], ["gx", 138, 56, 50, 32], ["Rx", 240, 204, 50, 44]], wires: ["M26 124H37", "M115 124H125", "M138 26V40", "M138 72V111", "M151 124H167", "M221 124H242", "M290 124H323", "M369 124H396", "M383 124V204H265", "M215 204H138V137"], sums: [[138, 124]], nodes: [[383, 124]], signs: [[121, 112, "+"], [148, 102, "+"], [148, 152, "\u2212"]], labels: [[14, 124, "\\hat v_c"], [138, 14, "\\hat v_g"], [306, 110, "\\hat\\imath_L"], [408, 124, "\\hat v_o"]] },
    rhp: { w: 420, h: 262, blocks: [["cur", 108, 104, 94, 46], ["Do", 224, 104, 94, 48], ["Z", 348, 104, 42, 34], ["geq", 299, 44, 48, 30], ["Gp", 299, 168, 48, 32], ["Roff", 190, 232, 54, 44]], wires: ["M22 104H33", "M59 104H61", "M155 104H177", "M271 104H286", "M299 18V29", "M299 59V91", "M312 104H327", "M369 104H398", "M384 104V168H323", "M299 152V117", "M384 168V232H217", "M163 232H46V117"], sums: [[46, 104], [299, 104]], nodes: [[384, 104], [384, 168]], signs: [[30, 92, "+"], [56, 132, "\u2212"], [279, 92, "+"], [309, 82, "+"], [309, 132, "\u2212"]], labels: [[11, 104, "\\hat v_c"], [299, 10, "\\hat v_g"], [166, 90, "\\hat\\imath_L"], [409, 104, "\\hat v_o"]] },
    packet: { w: 420, h: 214, blocks: [["gvc", 74, 104, 56, 34], ["kpk", 166, 104, 56, 34], ["Z", 316, 104, 48, 34], ["geq", 238, 48, 48, 30], ["Gp", 238, 172, 48, 32]], wires: ["M28 104H46", "M102 104H138", "M194 104H225", "M238 20V33", "M238 63V91", "M251 104H292", "M340 104H392", "M370 104V172H262", "M238 156V117"], sums: [[238, 104]], nodes: [[370, 104]], signs: [[218, 92, "+"], [248, 82, "+"], [248, 132, "\u2212"]], labels: [[14, 104, "\\hat v_c"], [238, 10, "\\hat v_g"], [120, 90, "\\hat\\imath_{pk}"], [406, 104, "\\hat v_o"]] }
  };
  UI.Diagram = class {
    constructor(host, pick) { this.host = host; this.pick = pick; host.classList.add("diagram"); }
    set(q, on) {
      const kind = q.share ? "share" : q.type, L = LAYOUT[kind], k = Math.min(1, this.host.clientWidth/L.w || 1), key = kind + k.toFixed(3); if (this.key !== key) {
        this.key = key; const face = id => id === "stage" ? '<span class="small">Power stage</span>' + UI.math("sL\\,\\hat\\imath_L=D\\,\\hat v_g+V_g\\,\\hat d-\\hat v_o") : UI.math(FACE[id]);
        const svg = '<svg width="' + L.w + '" height="' + L.h + '" viewBox="0 0 ' + L.w + " " + L.h + '" aria-hidden="true"><defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker></defs>' + L.wires.map(d => '<path class="w" marker-end="url(#tip)" d="' + d + '"/>').join("") + L.nodes.map(p => '<circle class="n" cx="' + p[0] + '" cy="' + p[1] + '" r="2.8"/>').join("") + L.sums.map(p => '<circle class="s" cx="' + p[0] + '" cy="' + p[1] + '" r="13"/>').join("") + L.signs.map(p => '<text x="' + p[0] + '" y="' + (p[1] + 5) + '">' + p[2] + "</text>").join("") + "</svg>";
        const at = (x, y) => "left:" + x + "px;top:" + y + "px", inner = h("div.in", { style: "width:" + L.w + "px;height:" + L.h + "px;transform:scale(" + k + ")", html: svg }); L.labels.forEach(p => inner.append(h("span.sig", { style: at(p[0], p[1]), html: UI.math(p[2]) })));
        this.btn = {}; L.blocks.forEach(([id, x, y, w, hh]) => { const b = this.btn[id] = h("button.blk." + (id === "He" || id === "Fh" || id === "cur" ? "verm" : id === "kf" || id === "kr" || id === "gx" || id === "Rx" || id === "Roff" || id === "Gp" || id === "geq" ? "green" : "blue"), { type: "button", style: at(x, y) + ";width:" + w + "px;height:" + hh + "px", title: q.blocks[id] ? q.blocks[id].title : id, "aria-label": q.blocks[id] ? q.blocks[id].title : id, html: face(id), onclick: () => this.pick(id) }); inner.append(b); });
        UI.put(this.host, inner); this.host.style.height = Math.ceil(L.h*k) + "px"; this.host.style.width = Math.ceil(L.w*k) + "px";
      }
      for (const id in this.btn) this.btn[id].setAttribute("aria-pressed", String(id === on));
    }
  };
  UI.diagramKeys = q => LAYOUT[q.share ? "share" : q.type].blocks.map(b => b[0]);
  void P;
})();

