
/* control.js - the circuit of a converter together with its whole controller: error amplifier with its network, current sense,
   blanking, ramp, comparator, latch, clock and the logic that turns one decision per period into the signals of all gates. The
   result is a list of shapes without markup, so that the page and the book can draw the same picture. */
(function () {
  "use strict";
  const UI = self.UI, P = self.PCM, BAR = "\u2032";      // the complement of a signal: d and d prime, as D and D prime
  /* Which signal drives which transistor, and what the logic between latch and drivers has to do. */
  const GATES = {
    buck: v => v.rect === "diode" && !(v.N > 1) ? [{ Q1: "d" }, ["gate", "drive"]] : [{ Q1: "d", Q2: "d" + BAR }, ["dead", "time"]], boost: () => [{ Q1: "d" }, ["gate", "drive"]], buckboost: () => [{ Q1: "d" }, ["gate", "drive"]], flyback: () => [{ Q1: "d" }, ["gate", "drive"]], flyback2: () => [{ Q1: "d" }, ["gate", "drive"]], flybuck: () => [{ Q1: "d", Q2: "d" + BAR }, ["dead", "time"]],
    forward1: v => v.rect === "sr" ? [{ Q1: "d", QF: "d", QW: "d" + BAR }, ["dead", "time"]] : [{ Q1: "d" }, ["gate", "drive"]], forward2: v => v.rect === "sr" ? [{ Q1: "d", QF: "d", QW: "d" + BAR }, ["dead", "time"]] : [{ Q1: "d" }, ["gate", "drive"]],
    clamp: v => [Object.assign({ Q1: "d", Q2: "d" + BAR }, v.rect === "sr" ? { QF: "d", QW: "d" + BAR } : {}), ["dead", "time"]],
    pushpull: v => [Object.assign({ QA: "a", QB: "b" }, v.rect !== "sr" ? {} : v.doubler ? { QS1: "a" + BAR, QS2: "b" + BAR } : { QSA: "b" + BAR, QSB: "a" + BAR }), ["toggle", "turns", "about"]],
    bridge: v => [Object.assign({ QA: "a", QD: "a", QC: "b", QB: "b" }, v.rect !== "sr" ? {} : v.doubler ? { QS1: "a" + BAR, QS2: "b" + BAR } : { QSA: "b" + BAR, QSB: "a" + BAR }), ["toggle", "turns", "about"]],
    psfb: v => [Object.assign({ QA: "a", QB: "a" + BAR, QC: "c", QD: "c" + BAR }, v.rect !== "sr" ? {} : v.doubler ? { QS1: "s_1", QS2: "s_2" } : { QSA: "s_2", QSB: "s_1" }), ["2 \u00d7", "toggle"]]
  };
  const DOWN = { buck: [238, 58], boost: [160, 152, 198], buckboost: [40, 50], flybuck: [40, 122], forward2: [98, 236], forward1: [98, 236], clamp: [98, 236], flyback: [98, 236], flyback2: [98, 236], pushpull: [38, 250], bridge: [36, 250], psfb: [36, 250] };   // where the current is sensed: x, y, and the x at which its wire goes down
  const COIL = { buck: [[240, 58], [1, 0]], boost: [[40, 50], [1, 0]], buckboost: [[150, 160, 188], [0, 1]] };         // the same in line with the inductor, with the direction of its current
  const LEAD = { switch: [[36, 58], [1, 0]], low: [[150, 160, 190], [0, -1]] };                        // and in the leads of the two switches of a buck converter
  const FLOW = { buck: [1, 0], boost: [0, 1], buckboost: [1, 0], flybuck: [1, 0] };       // direction of the sensed current, else to the left

  UI.controlled = (kind, v) => {
    const s = UI.DRAW[kind](v), parts = s.rec.filter(q => q[0] === "part"), load = parts.find(q => q[6].load === true), out = [], N = v.N || 1, two = !!v.two, amp = v.amp || "op", fb = two && amp !== "opto" ? v.fb || "first" : "load", gap = fb === "split" || two && amp === "opto" ? 46 : 20;
    const fx = load[2] + 16, fy = load[3], W = fx + (amp === "opto" ? 24 : 10), Y = s.h + gap, first = two ? parts.find(q => q[6].name === "C") : null;
    const line = (g, pts, o) => out.push(["line", g, pts, o || {}]), text = (x, y, t, an, cls) => out.push(["text", x, y, t, an || "middle", cls || "m"]), box = (g, x, y, w, h, t, id) => out.push(["box", g, x, y, w, h, t, id]), part = (g, type, a, b, c, d, name, side) => out.push(["part", g, type, a, b, c, d, name, side]), dot = (g, x, y) => out.push(["dot", g, x, y]), gnd = (x, y, g) => out.push(["gnd", x, y, g || "v"]);
    const side = v.side || "primary", sh = P.shunted(v), wind = side === "winding", coil = side === "inductor" || wind, iso = P.KIND[kind].iso, sec = side === "secondary" || coil && iso, own = coil && !iso ? COIL[kind] : kind === "buck" ? LEAD[side] : null, tap = own ? own[0].slice() : sec ? (() => { const L = parts.find(q => q[1] === "L" && q[6].name === "L" && Math.abs(q[3] - q[5]) < 1); return [L[4] - 12, L[5]]; })() : DOWN[kind].slice();     // where the current is sensed
    const flow = own ? own[1] : sec ? [1, 0] : FLOW[kind] || [-1, 0], end = sh && !wind ? [tap[0] + 10*(N > 1 || sec ? -1 : 1)*flow[0], tap[1] + 10*flow[1]] : [tap[0], tap[1]], xf = first ? first[2] - (sec && sh ? 14 : 19) : 0, xd = tap[2] || end[0];       // and, behind a shunt, the end of it from which the wire goes
    const y = q => Y + q, x0 = Math.min(186 + Math.max(0, (fx - 404)*0.35), 206) + 30, xs = Math.abs(x0 - xd) < 10 ? xd : x0, xc = xs - 30, yk = 96;            // sum and comparator
    // the voltage loop: sensed output, divider, amplifier and its network
    const xn = fx - 52, xo = xn - 74; let xvc = xo;
    const feed = (x0, y0, to) => { if (fb === "split") { const x1 = xf; line("v", [[load[2], load[3]], [fx, load[3]], [fx, Y - 34]]); part("v", "R", fx, Y - 34, fx, Y - 2, "R_h", "left"); line("v", [[first[2], first[3]], [x1, first[3]], [x1, Y - 26], [fx - 62, Y - 26]]); part("v", "C", fx - 62, Y - 26, fx - 30, Y - 26, "C_h", "top"); line("v", [[fx - 30, Y - 26], [fx - 30, Y + 2], [fx, Y + 2]]); line("v", [[fx, Y - 2], [fx, y(to)]]); dot("v", fx, Y + 2); dot("v", first[2], first[3]); }
      else if (fb === "first") { const x1 = xf; dot("v", first[2], first[3]); line("v", [[first[2], first[3]], [x1, first[3]], [x1, Y - 6], [fx, Y - 6], [fx, y(to)]]); }
      else { line("v", [[x0, y0], [fx, y0], [fx, y(to)]]); dot("v", x0, y0); } };
    if (amp === "opto") {
      const xl = fx - 42, xt = fx - 92; feed(load[2], fy, 22); part("v", "R", fx, y(22), fx, y(54), "R_u", "right"); line("v", [[fx, y(54)], [fx, y(104)]]); part("v", "R", fx, y(104), fx, y(136), "R_l", "right"); gnd(fx, y(136)); if (two) { const x1 = xf; line("v", [[first[2], first[3]], [x1, first[3]], [x1, Y - 26], [xl, Y - 26], [xl, y(14)]]); dot("v", first[2], first[3]); } else { dot("v", fx, y(8)); line("v", [[fx, y(8)], [xl, y(8)], [xl, y(14)]]); } part("v", "R", xl, y(14), xl, y(46), "R_{LED}", "right"); part("v", "D", xl, y(46), xl, y(76), "", ""); out.push(["glow", xl - 10, y(61)]);
      line("v", [[xl, y(76)], [xl, y(106)]]); out.push(["tl431", xl, y(116)]); line("v", [[xl, y(126)], [xl, y(136)]]); gnd(xl, y(136)); dot("v", xl, y(84)); part("v", "C", xl, y(84), fx, y(84), "C_1", "top"); dot("v", fx, y(84)); dot("v", fx, y(98)); line("v", [[fx, y(98)], [xl + 22, y(98)], [xl + 22, y(116)], [xl + 8, y(116)]]);
      out.push(["npn", xt, y(61)]); line("v", [[xt, y(47)], [xt, y(40)]]); part("v", "R", xt, y(8), xt, y(40), "R_{pu}", "left"); text(xt, y(2), "V_{dd}", "middle", "m"); line("v", [[xt, y(75)], [xt, y(84)]]); gnd(xt, y(84)); dot("v", xt, y(40)); out.push(["dash", "k", [[(xl + xt)/2 - 5, y(-6)], [(xl + xt)/2 - 5, y(152)]]]);
      xvc = xt - 26; line("v", [[xt, y(40)], [xvc, y(40)], [xvc, y(66)]]); box("v", xvc, y(77), 24, 22, ["m:k_d"], "A"); line("v", [[xvc, y(88)], [xvc, y(108)], [xc, y(108)]], { arrow: true });
    } else {
      feed(load[2], fy, yk); part("v", "R", fx, y(yk), xn, y(yk), "R_1", "top"); dot("v", xn, y(yk)); line("v", [[xn, y(yk)], [xn - 22, y(yk)]]); line("v", [[xn - 22, y(yk + 24)], [xn - 13, y(yk + 24)], [xn - 13, y(yk + 40)]]); text(xn - 13, y(yk + 54), "V_{ref}", "middle", "m"); part("v", "R", xn + 6, y(yk + 6), xn + 6, y(yk + 40), "R_b", "right"); line("v", [[xn, y(yk)], [xn + 6, y(yk)], [xn + 6, y(yk + 6)]]); gnd(xn + 6, y(yk + 40));
      out.push(["tri", "v", xn - 22, y(yk + 12), 40, 48, amp === "gm" || amp === "gmf" ? "m:g_m" : "", "A"]); text(xn - 28, y(yk + 5), "\u2212", "middle", "s"); text(xn - 28, y(yk + 28), "+", "middle", "s"); if (amp !== "op" && v.kd !== 1) { const xd = Math.round(((amp === "gm" ? xo - 25 : xo) + xc)/2); line("v", [[xn - 62, y(yk + 12)], [xd + 12, y(yk + 12)]]); box("v", xd, y(yk + 12), 24, 20, ["m:k_d"], "A"); line("v", [[xd - 12, y(yk + 12)], [xc, y(yk + 12)]], { arrow: true }); } else line("v", [[xn - 62, y(yk + 12)], [xc, y(yk + 12)]], { arrow: true });
      if (amp !== "gm") { line("v", [[xn, y(yk)], [xn, y(34)]]); part("v", "R", xn, y(62), xn - 40, y(62), "R_2", "top"); part("v", "C", xn - 40, y(62), xo, y(62), "C_1", "top"); part("v", "C", xn, y(34), xo, y(34), "C_2", "top"); line("v", [[xo, y(34)], [xo, y(yk + 12)]]); dot("v", xn, y(62)); dot("v", xo, y(62)); dot("v", xo, y(yk + 12)); }
      else { const a = xo, b = xo - 25; dot("v", a, y(yk + 12)); part("v", "R", a, y(yk + 12), a, y(yk + 44), "R_2", "right"); part("v", "C", a, y(yk + 44), a, y(yk + 62), "C_1", "right"); gnd(a, y(yk + 62)); dot("v", b, y(yk + 12)); part("v", "C", b, y(yk + 12), b, y(yk + 62), "C_2", "left"); gnd(b, y(yk + 62)); xvc = b; }
    }
    text(xs + 8, y(yk + 28), "v_c", "middle", "m v"); if (kind === "buckboost") box("v", fx, y(amp === "opto" ? -8 : 30), 20, 18, ["m:\u22121"], "inv");
    // the sensed current
    const yh = Y - (fb === "split" ? 40 : fb === "first" ? 12 : 8);
    line("i", [end].concat(tap[2] ? [[xd, end[1]]] : [], [[xd, yh]], Math.abs(xd - xs) > 1 ? [[xs, yh]] : [], [[xs, y(10)]]), { arrow: true, over: true }); out.push(["tap", tap[0], tap[1], flow, side === "ct", sh && !wind]);
    if (sh) { const right = end[0] > tap[0]; if (flow[1]) text(tap[0] - 9, tap[1] + 5, "R_s", "end", "m i"); else text(wind ? tap[0] - 6 : right ? tap[0] - 12 : tap[0] - 5, tap[1] + 18, wind ? "R_w" : "R_s", wind ? "end" : "start", "m i"); } else if (N > 1 && !sec) text(tap[0] - 9, tap[1] + 16, "i_L" + (side === "ct" ? ", 1:" + (v.Nct || "N") : ""), "end", "m i"); else { const what = sec || kind === "buck" ? "i_L" : FLOW[kind] ? "i_{Q1}" : "i_p", up = flow[0] === 1; text(tap[0] + (up ? (kind === "buck" || sec ? 7 : -7) : flow[1] ? -9 : -11), tap[1] + (up ? -9 : flow[1] ? 5 : 17), what + (side === "ct" ? ", 1:" + (v.Nct || "N") : ""), up && (kind === "buck" || sec) ? "start" : "end", "m i"); }
    if (sh && side !== "switch") box("i", xs, y(37), 62, 54, side === "low" ? ["amplifier", "hold", "+ ramp"] : ["filter", "amplifier"], "Ri");
    else { if (sh) { box("i", xs, y(24), 62, 28, ["filter", "amplifier"], "Ri"); line("i", [[xs, y(38)], [xs, y(44)]]); } else { box("i", xs, y(21), 56, 22, ["m:R_i"], "Ri"); line("i", [[xs, y(32)], [xs, y(44)]], { arrow: true }); } box("i", xs, y(54), 56, 20, ["blanking"], "tb"); }
    line("i", [[xs, y(64)], [xs, y(76)]], { arrow: true });
    // ramp, comparator, latch, clock
    out.push(["sum", xs, y(84)]); line("i", [[xs - 8, y(84)], [xc, y(84)]], { arrow: true }); text(xs + 9, y(75), "+", "middle", "s"); text(xs + 13, y(94), "+", "middle", "s"); out.push(["ramp", xs + 26, y(91), 27, 15]); line("m", [[xs + 24, y(84)], [xs + 8, y(84)]], { arrow: true }); text(xs + 41, y(70), "S_e", "middle", "m");
    out.push(["tri", "m", xc, y(yk), 40, 50, "", "Fm"]); text(xc - 7, y(88), "+", "middle", "s"); text(xc - 7, y(113), "\u2212", "middle", "s");
    const xg = xc - 56, xl = xg - 50, xk = xg + 2; out.push(["or", xg, y(yk + 6)]); line("m", [[xc - 40, y(yk)], [xg + 10, y(yk)]]);
    out.push(["latch", xl, y(yk + 6), 34, 50]); line("m", [[xg - 11, y(yk + 6)], [xl + 17, y(yk + 6)]], { arrow: true }); box("m", xk, y(156), 92, 22, ["clock"], "Fs");
    line("m", [[xk - 46, y(156)], [xl, y(156)], [xl, y(yk + 31)]], { arrow: true }); line("m", [[xg + 16, y(145)], [xg + 16, y(yk + 12)], [xg + 10, y(yk + 12)]]); text(xg + 20, y(136), "D_{max}", "start", "m"); line("m", [[xk + 46, y(156)], [xs + 30, y(156)], [xs + 30, y(93)]], { dash: true, arrow: true });
    // logic and gates
    const [sig, say] = GATES[kind](v), names = Object.values(sig).filter((q, i, a) => a.indexOf(q) === i && !/^s_/.test(q)), xb = Math.max(27, xl - 54), wb = Math.min(54, 2*(xb - 2)); box("m", xb, y(yk + 6), wb, 48, say, "gates"); line("m", [[xl - 17, y(yk + 6)], [xb + wb/2, y(yk + 6)]], { arrow: true });
    names.forEach((q, i) => { const x = xb + (i - (names.length - 1)/2)*(names.length > 2 ? 15 : 22); line("m", [[x, y(yk - 18)], [x, y(yk - 44)]], { arrow: true }); text(x, y(yk - 49), q, "middle", "m m g"); });
    if (Object.values(sig).includes("s_1")) { text(xl + 3, y(yk - 49), "s_1 = (ac" + BAR + ")" + BAR, "start", "m m g"); text(xl + 3, y(yk - 34), "s_2 = (a" + BAR + "c)" + BAR, "start", "m m g"); }
    for (const q of parts) { const o = q[6], g = o.id && sig[o.id]; if (q[1] !== "Q" || !g) continue; const mx = (q[2] + q[4])/2, my = (q[3] + q[5])/2, a = Math.atan2(q[5] - q[3], q[4] - q[2]), vert = Math.abs(Math.abs(a) - Math.PI/2) < 0.01, flip = o.side === "right" && vert ? a > 0 : !!o.flip, l = flip ? 1 : -1, dx = -Math.sin(a)*l, dy = Math.cos(a)*l; if (o.id === "QS1") text(mx - 18, my + 18, g, "middle", "m m g"); else if (!vert && dy > 0 && o.side === "bottom") text(mx + 9, my + 23, g, "start", "m m g"); else if (vert && o.side === "left") text(mx + 23*dx, my - 12, g, "middle", "m m g"); else text(mx + 27*dx, my + 27*dy + (vert ? 4 : dy < 0 ? 0 : 9), g, "middle", "m m g"); }
    if (N > 1) out.push(["frame", 3, Y + 3, xs + 57, Y + 176, "one of these for each phase, clocks T_s/N apart"]);
    return { w: W, h: Y + 178, power: s, list: out, Y, kind };
  };
})();

