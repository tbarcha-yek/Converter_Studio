
/* sensing.js - what stands between the current and the comparator, as a small circuit with the values of the design: a shunt with
   its inductance, its filter and its amplifier, the winding of the inductor in its place, the held valley of the lower switch with
   the ramp that is built on it, and a current transformer with what resets its core (Chapter 27). */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM;
  const tri = (s, x, y, w, h) => { s.top.push('<path class="cb" style="stroke:var(--ink);fill:var(--paper)" d="M' + x + " " + (y - h/2) + "V" + (y + h/2) + "L" + (x + w) + " " + y + 'Z"/>'); }, arrow = (s, x, y, a) => { s.top.push('<path style="fill:var(--ink);stroke:none" d="M0 0L-8 -3.6V3.6Z" transform="translate(' + x + " " + y + ") rotate(" + (a || 0) + ')"/>'); };
  const boxed = (s, x, y, w, h, dash) => { s.top.push('<rect x="' + (x - w/2) + '" y="' + (y - h/2) + '" width="' + w + '" height="' + h + '" rx="3" style="fill:' + (dash ? "none" : "var(--paper)") + ";stroke:var(--" + (dash ? "faint" : "ink") + ')"' + (dash ? ' stroke-dasharray="4 3"' : "") + "/>"); };
  const say = (s, x, y, t, an, cls) => s.text(x, y, UI.sub(t), an || "middle", "lab" + (cls ? " " + cls : ""));

  /* The shunt, or the winding in its place, with filter and amplifier. */
  function shunt(kind, v) {
    const wind = v.side === "winding", low = v.side === "low", iso = P.KIND[kind].iso, y = 62, a = 112, b = 150, s = new UI.Sheet(440, low ? 292 : 206), who = v.side === "switch" ? (iso ? "i_p" : "i_{Q1}") : "i_L", end = v.side === "switch" ? (kind === "buck" ? "Q_1" : "ground") : low ? "ground" : kind === "boost" || kind === "buckboost" ? "switch node" : "output";
    s.wire([12, y], [40, y]).wire([160, y], [204, y]); arrow(s, 206, y); say(s, 12, y - 9, who, "start", "b"); say(s, 210, y + 5, end, "start", "dim");
    if (wind) boxed(s, 100, y - 6, 128, 78, true);
    s.part("L", 40, y, 100, y, { keys: [wind ? "L" : "Lsh"], name: wind ? "L" : "L_s", side: "top" }).part("R", 100, y, 160, y, { keys: [wind ? "Rwi" : "Rsh"], name: wind ? "R_w" : "R_s", side: "top" });
    s.dot(28, y).dot(172, y).wire([172, y], [172, a], [322, a]).wire([28, y], [28, b], [186, b]);
    if (v.Rfs > 0) s.part("R", 186, b, 246, b, { keys: ["Rfs"], name: "R_f", side: "bottom" }); else s.wire([186, b], [246, b]);
    s.wire([246, b], [322, b]); if (v.Cfs > 0) s.part("C", 262, a, 262, b, { keys: ["Cfs"], name: "C_f", side: "right" }).dot(262, a).dot(262, b);
    const G = v.Ri/(wind ? v.Rwi : v.Rsh); tri(s, 322, (a + b)/2, 50, 66); say(s, 338, (a + b)/2 + 5, "G"); say(s, 343, b + 34, P.show(G, "", 2) + (v.fa > 0 ? ", " + P.show(v.fa, "Hz") : ""));
    const m = (a + b)/2; if (v.ic) { say(s, 316, a - 8, "ISEN\u2212", "end", "dim"); say(s, 316, b + 17, "ISEN+", "end", "dim"); }
    if (!low) { s.wire([372, m], [430, m]); arrow(s, 432, m); say(s, 436, m - 36, "to the", "end", "dim"); say(s, 436, m - 20, "comparator", "end", "dim"); return s; }
    const z = 246; s.wire([372, m], [408, m], [408, z], [368, z]); arrow(s, 366, z, 180); boxed(s, 312, z, 108, 40); say(s, 312, z - 3, "held", "middle"); say(s, 312, z + 12, "at the clock", "middle");
    s.wire([258, z], [226, z]); arrow(s, 224, z, 180); s.top.push('<circle cx="214" cy="' + z + '" r="10" style="fill:var(--paper);stroke:var(--ink)"/>'); say(s, 214, z + 5, "+");
    boxed(s, 104, z, 124, 40); s.top.push('<path style="fill:none;stroke:var(--verm);stroke-width:1.6" d="M50 ' + (z + 12) + "l26 -24v24\"/>"); say(s, 84, z - 3, "ramp from", "start"); say(s, 84, z + 12, "v_g \u2212 v_o", "start"); s.wire([166, z], [200, z]); arrow(s, 204, z);
    s.wire([214, z + 10], [214, z + 32], [262, z + 32]); arrow(s, 264, z + 32); say(s, 270, z + 37, "to the comparator", "start", "dim"); return s;
  }

  /* The current transformer: its one turn, its winding, the diode or the transistor in its place, the burden, and the reset. */
  function transformer(kind, v) {
    const how = v.rst || "clamp", s = new UI.Sheet(440, 208), t = 46, b = 164, back = how === "supply", cw = v.Cwt > 0, sync = v.rect === "sr" && !back, x = 74;
    s.wire([24, 22], [24, 190]); arrow(s, 24, 112, 90); say(s, 14, 20, "i_p", "start", "b"); s.core(48, 74, 136);
    s.wire([x, t], [x, 74]).part("coil", x, 74, x, 136, { keys: ["Nct"], name: "N_{ct}", side: "right", lab: false }).pol(x - 11, 82); say(s, 34, 70, "1 :", "start"); say(s, x + 14, 102, v.Nct + " turns", "start"); say(s, x + 14, 118, P.show(v.Lct, "H"), "start");
    const xb = 318; s.wire([xb, t], [430, t]); arrow(s, 432, t); say(s, 436, t - 10, "to the comparator", "end", "dim"); s.part("R", xb, t, xb, b, { name: "R_b", side: "right", lab: false }).dot(xb, t); say(s, xb + 14, 102, "R_b", "start", "b"); say(s, xb + 14, 118, P.show(v.Nct*v.Ri, "\u03a9"), "start");
    const gnd = y => { s.wire([xb, y], [xb, y + 8]); s.top.push('<path style="fill:none;stroke:var(--ink);stroke-width:1.4" d="M' + (xb - 9) + " " + (y + 8) + "h18M" + (xb - 6) + " " + (y + 12) + "h12M" + (xb - 3) + " " + (y + 16) + 'h6"/>'); };
    gnd(b); s.wire([x, 136], [x, b]);
    const xr = cw ? 212 : back ? 170 : 196;        // with its capacitance there is one part more beside the winding
    if (back) {
      s.wire([x, t], [xb, t]).wire([x, b], [228, b]).part("D", xb, b, 228, b, { name: "", lab: false }).dot(xb, b).dot(xr, b);
      s.part("R", xr, 98, xr, b, { keys: ["Rrt"], name: "R_r", side: "right" }).wire([xr, 98], [xr, 84]); s.term(xr, 82); say(s, xr + 10, 80, "V_r = " + P.show(v.Vrt, "V"), "start");
    } else {
      s.wire([x, b], [xb, b]).dot(xb, b).wire([x, t], [236, t]); if (sync) s.part("Q", 236, t, 296, t, { name: "", lab: false, flip: false }).wire([296, t], [xb, t]); else s.part("D", 236, t, 296, t, { name: "", lab: false }).wire([296, t], [xb, t]);
      const one = how === "clamp" ? "clamp" : "R"; s.dot(xr, t).dot(xr, b);
      if (one === "clamp") { s.part("D", xr, b, xr, t, { keys: ["Vzt"], name: "V_z", side: "right" }); s.top.push('<path style="fill:none;stroke:var(--ink);stroke-width:2.2" d="M' + (xr - 8) + " " + ((t + b)/2 - 8) + "l-4 5M" + (xr + 8) + " " + ((t + b)/2 - 8) + 'l4 -5"/>'); }
      else s.part("R", xr, t, xr, b, { keys: ["Rrt"], name: "R_r", side: "right" });
    }
    if (cw) { const xc = 168; s.part("C", xc, t, xc, b, { keys: ["Cwt"], name: "C_w", side: "left", lab: false }).dot(xc, t).dot(xc, b); say(s, xc, t - 9, "C_w " + P.show(v.Cwt, "F")); }
    return s;
  }
  UI.sensing = (kind, v, width) => {
    const s = v.side === "ct" ? transformer(kind, v) : shunt(kind, v), k = Math.min(width/s.w, 1.35), fs = Math.max(12.5, Math.min(17, 12.4/k));
    return '<svg viewBox="0 0 ' + s.w + " " + s.h + '" style="font-size:' + fs.toFixed(1) + "px;max-width:" + Math.round(s.w*1.35) + 'px" role="img" aria-label="From the current to the comparator">' + UI.picture(s, v, null, fs, false) + "</svg>";
  };
})();

