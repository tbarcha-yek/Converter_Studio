
/* control_svg.js - the circuit with its controller as plain shapes, and these as SVG. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, R = 4.5;
  /* A wire with a small arc where it crosses something that it is not connected to. walls: segments [a, b]. */
  const lay = (pts, walls) => {
    let d = "M" + pts[0].join(" ");
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], h = Math.abs(a[1] - b[1]) < 0.01, q = h ? 0 : 1, dir = b[q] > a[q] ? 1 : -1, at = [];
      const half = {};                       // a wall that ends here from one side only is a branch, not a crossing
      for (const [c, e] of walls) {
        const hh = Math.abs(c[1] - e[1]) < 0.01, vv = Math.abs(c[0] - e[0]) < 0.01; if (h ? !vv : !hh) continue;
        const x = h ? c[0] : c[1], y = h ? a[1] : a[0], lo = Math.min(h ? c[1] : c[0], h ? e[1] : e[0]), hi = Math.max(h ? c[1] : c[0], h ? e[1] : e[0]);
        if (!((x - a[q])*dir > R + 1 && (b[q] - x)*dir > R + 1 && y > lo - 0.5 && y < hi + 0.5)) continue;
        const k = Math.abs(y - lo) <= 0.5 ? 1 : Math.abs(y - hi) <= 0.5 ? 2 : 3, key = Math.round(x*10); half[key] = (half[key] || 0) | k; if (half[key] === 3) at.push(x);
      }
      at.sort((x, y) => dir*(x - y)).filter((x, j, u) => !j || Math.abs(x - u[j - 1]) > 1).forEach(x => { const from = x - dir*R, to = x + dir*R; d += h ? "L" + from + " " + a[1] + "A" + R + " " + R + " 0 0 " + (dir > 0 ? 1 : 0) + " " + to + " " + a[1] : "L" + a[0] + " " + from + "A" + R + " " + R + " 0 0 " + (dir > 0 ? 1 : 0) + " " + a[0] + " " + to; });
      d += "L" + b.join(" ");
    }
    return d;
  };
  /* Everything but the power stage: {back, front, text}. A shape: {d, g: group, dash, arrow, fill, w, at: [x, y, angle, scale], id};
     a text: {x, y, t, an, cls, size}; a word that would become too small in its box gives way to its symbol. Groups: i current loop, v voltage loop, m modulator, k ink, n neutral, b barrier. */
  UI.controlShapes = (c, f2) => {
    const walls = [], back = [], front = [], text = [], put = (d, g, o) => front.push(Object.assign({ d, g }, o || {})), say = (x, y, t, an, cls, size) => text.push({ x, y, t, an: an || "middle", cls, size: size || f2 }), segs = p => p.slice(1).map((q, i) => [p[i], q]), circle = (x, y, r) => "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + 2*r + " 0a" + r + " " + r + " 0 1 0 " + -2*r + " 0Z", rect = (x, y, w, h) => "M" + (x - w/2) + " " + (y - h/2) + "h" + w + "v" + h + "h" + -w + "Z";
    for (const q of c.power.rec) { if (q[0] === "wire") segs(q[1]).forEach(w => walls.push(w)); if (q[0] === "part") walls.push([[q[2], q[3]], [q[4], q[5]]]); }
    for (const q of c.list) {
      const g = q[1];
      if (q[0] === "frame") { const [, x0, y0, x1, y1, t] = q, box = (a, b) => rect((x0 + x1)/2 + a, (y0 + y1)/2 + b, x1 - x0, y1 - y0); back.push({ d: box(4, -4), g: "n", w: 0.8 }, { d: box(0, 0), g: "n", w: 0.9, dash: true, fill: true }); say(x0 + 3, y1 + 13, t, "start", "dim m", f2*0.95); c.h = Math.max(c.h, y1 + 18); }
      else if (q[0] === "line") { put(lay(q[2], walls), g, { dash: q[3].dash, arrow: q[3].arrow }); segs(q[2]).forEach(w => walls.push(w)); }
      else if (q[0] === "dash") put("M" + q[2].map(p => p.join(" ")).join("L"), "b", { dash: true });
      else if (q[0] === "part") {
        const [, , type, x1, y1, x2, y2, name, side] = q, s = UI.SHAPE[type], mx = (x1 + x2)/2, my = (y1 + y2)/2, a = Math.atan2(y2 - y1, x2 - x1), e = Math.cos(a), h = Math.sin(a), z = type === "C" ? 0.8 : type === "R" ? 0.86 : 1, L = s[0]*z;
        put("M" + x1 + " " + y1 + "L" + (mx - L*e) + " " + (my - L*h) + "M" + (mx + L*e) + " " + (my + L*h) + "L" + x2 + " " + y2, g); front.push({ g, sym: type, at: [mx, my, a*180/Math.PI, z] }); walls.push([[x1, y1], [x2, y2]]);
        if (name) side === "right" ? say(mx + 9, my + f2*0.35, name, "start", "m") : side === "left" ? say(mx - 9, my + f2*0.35, name, "end", "m") : side === "top" ? say(mx, my - (type === "C" ? 11 : 8), name, "middle", "m") : say(mx, my + 8 + f2*0.8, name, "middle", "m");
      } else if (q[0] === "dot") put(circle(q[2], q[3], 2.4), g, { solid: true });
      else if (q[0] === "gnd") put("M" + q[1] + " " + q[2] + "v4M" + (q[1] - 7) + " " + (q[2] + 4) + "h14M" + (q[1] - 4.5) + " " + (q[2] + 7) + "h9M" + (q[1] - 2) + " " + (q[2] + 10) + "h4", q[3]);
      else if (q[0] === "box") { const [, , x, y, w, h, t0] = q, t = t0[0] === "blanking" && (w - 6)/4 < 0.95*f2 ? ["m:t_b"] : t0.includes("amplifier") && (w - 6)/4.5 < 0.85*f2 ? ["m:H(s)"].concat(t0.filter(l => !/fi/.test(l))) : t0; put(rect(x, y, w, h), g, { fill: true, id: q[7] }); t.forEach((l, i) => { const m = l.startsWith("m:"), n = m ? l.slice(2) : l, z = Math.min(f2, t.includes("amplifier") ? (w - 6)/4.5 : f2, (w - 6)/((m ? n.replace(/[_{}]/g, "") : n).length*0.5)); say(x, y + (i - (t.length - 1)/2)*z*1.08 + z*0.34, n, "middle", m ? "m" : "w", z); }); }
      else if (q[0] === "tri") { const [, , x, y, w, h, t] = q; put("M" + x + " " + (y - h/2) + "V" + (y + h/2) + "L" + (x - w) + " " + y + "Z", g, { fill: true, id: q[7] }); if (t) say(x - w*0.42, y + f2*0.32, t.slice(2), "middle", "m", f2*0.9); }
      else if (q[0] === "or") { const [, x, y] = q; put("M" + (x + 12) + " " + (y - 12) + "Q" + (x + 6) + " " + y + " " + (x + 12) + " " + (y + 12) + "Q" + (x - 5) + " " + (y + 11) + " " + (x - 11) + " " + y + "Q" + (x - 5) + " " + (y - 11) + " " + (x + 12) + " " + (y - 12) + "Z", "m", { fill: true }); }
      else if (q[0] === "latch") { const [, x, y, w, h] = q; put(rect(x, y, w, h), "m", { fill: true, id: "gates" }); say(x + w/2 - 7, y + 3, "R", "middle", "w", f2*0.95); say(x, y + h/2 - 4, "S", "middle", "w", f2*0.95); say(x - w/2 + 7, y + 4, "Q", "middle", "w", f2*0.95); }
      else if (q[0] === "sum") put(circle(q[1], q[2], 8), "k", { fill: true });
      else if (q[0] === "ramp") { const [, x, y, w, h] = q; put("M" + x + " " + y + "l" + w/3 + " " + -h + "v" + h + "l" + w/3 + " " + -h + "v" + h + "l" + w/3 + " " + -h + "v" + h, "k"); }
      else if (q[0] === "tap") { const [, x, y, f, ct, res] = q; if (res) { put(rect(x, y, f[0] ? 18 : 8, f[0] ? 8 : 18), "k", { fill: true, w: 0.01 }); front.push({ g: "i", sym: "R", at: [x, y, f[0] ? 0 : 90, 0.62] }); } else put(circle(x, y, ct ? 7.5 : 4.2), "i", { fill: true }); if (ct) put("M" + (x - 11*Math.abs(f[0])) + " " + (y - 11*Math.abs(f[1])) + "L" + (x + 11*Math.abs(f[0])) + " " + (y + 11*Math.abs(f[1])), "k"); }
      else if (q[0] === "npn") { const [, x, y] = q; put(circle(x, y, 12), "v", { fill: true }); put("M" + (x + 4) + " " + (y - 7) + "V" + (y + 7) + "M" + (x + 4) + " " + (y - 3) + "L" + x + " " + (y - 8) + "V" + (y - 14) + "M" + (x + 4) + " " + (y + 3) + "L" + x + " " + (y + 8) + "V" + (y + 14), "v"); }
      else if (q[0] === "glow") for (const u of [-3, 5]) put("M" + q[1] + " " + (q[2] + u) + "h-13", "v", { arrow: true });
      else if (q[0] === "tl431") { const [, x, y] = q; put("M" + (x - 8) + " " + (y + 7) + "H" + (x + 8) + "L" + x + " " + (y - 7) + "Z", "v", { fill: true }); put("M" + (x - 9) + " " + (y - 4) + "V" + (y - 7) + "H" + (x + 9) + "V" + (y - 10) + "M" + x + " " + (y - 10) + "V" + (y - 7) + "M" + x + " " + (y + 7) + "V" + (y + 10), "v"); }
      else if (q[0] === "text") say(q[1], q[2], q[3], q[4], q[5]);
    }
    return { back, front, text };
  };
  const COL = { i: "var(--verm)", v: "var(--blue)", m: "var(--blue)", k: "var(--ink)", n: "var(--faint)", b: "var(--verm)" };
  UI.controlSvg = (kind, v, width, spec) => {
    const c = UI.controlled(kind, v), k = Math.min(width/c.w, 1.3), fs = Math.max(12.5, Math.min(18, 11.6/k)), q = UI.controlShapes(c, fs*0.94), body = UI.picture(c.power, v, spec, fs, false);
    const shape = s => s.sym ? '<g class="part cp" style="stroke:' + COL[s.g] + ";--f:" + COL[s.g] + '" transform="translate(' + s.at[0] + " " + s.at[1] + ") rotate(" + s.at[2] + ") scale(" + s.at[3] + ')">' + UI.SHAPE[s.sym][1] + "</g>" : '<path class="' + (s.fill ? "cb" : "cw") + '"' + (s.id ? ' data-id="' + s.id + '"' : "") + ' style="stroke:' + COL[s.g] + (s.solid ? ";fill:" + COL[s.g] : "") + (s.w ? ";stroke-width:" + s.w : "") + '"' + (s.dash ? ' stroke-dasharray="' + (s.g === "b" ? "7 5" : "4 3") + '"' : "") + (s.arrow ? ' marker-end="url(#ct' + (s.g === "i" ? "i" : "v") + ')"' : "") + ' d="' + s.d + '"/>';
    const txt = t => '<text class="lab ' + t.cls + '" x="' + t.x.toFixed(1) + '" y="' + t.y.toFixed(1) + '" text-anchor="' + t.an + '" style="font-size:' + t.size.toFixed(1) + 'px">' + (/\bm\b/.test(t.cls) ? UI.sub(t.t) : t.t) + "</text>";
    return '<div' + (k < 0.55 ? ' class="wide"' : "") + '><svg class="ctrl" viewBox="0 0 ' + c.w.toFixed(1) + " " + c.h.toFixed(1) + '" style="font-size:' + fs.toFixed(1) + "px;max-width:" + Math.round(c.w*1.3) + "px;min-width:" + (k < 0.55 ? Math.round(c.w*0.6) : 0) + 'px" role="img" aria-label="Circuit of the ' + UI.esc(P.KIND[kind].name) + ' with its controller"><defs>' + ["i", "v"].map(g => '<marker id="ct' + g + '" viewBox="0 0 8 8" refX="7.4" refY="4" markerWidth="7.5" markerHeight="7.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.6L8 4L0 7.4Z" style="fill:' + COL[g] + '"/></marker>').join("") + "</defs>" + q.back.map(shape).join("") + body + q.front.map(shape).join("") + q.text.map(txt).join("") + "</svg></div>";
  };
})();

