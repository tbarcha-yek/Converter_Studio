
/* loops.js - the complete control diagram of every converter: the power stage opened up into its blocks, the modulator with its
   feedforward gains, the sampled current loop, the voltage loop, and every disturbance. The description of a diagram serves three
   times: the page draws it, the test solves it as it is drawn, and the book has the same drawing. */
(function () {
  "use strict";
  const P = self.PCM = self.PCM || {};
  /* A diagram: blocks {id: [x, y, w, h, group]}, sums {id: [x, y]}, ins and outs {id: [x, y]}, wires as text:
       "group  source > ... > target sign"
     A source is an input, a block's or a sum's side (D.r), or a node (@g) of an earlier wire; on the way stand corners "x,y"
     (an empty number repeats the last one) and new nodes "@name x,y"; the target is a block's side, a sum's side with its sign,
     or an output. Groups: p power stage, s second stage, second winding or input filter,
     m modulator, i current loop, h sampling gain, f feedforward, c core and clamp, v voltage loop, d disturbance. */
  const X = { g: 36, D: 80, L: 134, l: 206, t: 256, P: 292, o: 336, Z: 388, v: 438 }, Y = { fb: 24, io: 60, P: 92, V: 144, d: 178, F: 212, a: 268, b: 326, e: 378, c: 432, r: 468 };

  /* The voltage loop at the foot of a diagram: from the wire of the sensed voltage at xv to the column of the comparator at xl.
     kind: "amp" (an amplifier with its network) or "opto" (TL431 and optocoupler with their two paths). */
  function voltage(g, kind, from, xl, xv, y, xs) {
    const b = g.blocks, W = g.wires;
    if (kind === "opto") {
      b.fast = [xs - 14, y - 26, 58, 28, "v"]; b.slow = [xs - 40, y + 30, 40, 42, "v"]; b.A = [xs - 134, y, 74, 44, "v"]; g.sums.Sv = [xs + 12, y + 30]; g.sums.Sk = [xs - 78, y]; g.ins.vref = [xs + 12, y + 60, "b"];
      W.push("v " + from + " > @c " + xv + "," + (y - 26) + " > fast.r", "v @c > ," + (y + 30) + " > Sv.r -", "v fast.l > " + (xs - 78) + ", > Sk.t -", "v vref > Sv.b +", "v Sv.l > slow.r", "v slow.l > " + (xs - 78) + ", > Sk.b +", "v Sk.l > A.r", "v A.l > " + xl + ", > lag.b"); g.h = y + 84; g.labels.push(["vc", (xs - 171 + xl)/2, y - 13, "c"]);
    } else { b.A = [xs - 80, y, 58, 34, "v"]; g.sums.Sv = [xs, y]; g.ins.vref = [xs, y + 36, "b"]; W.push("v " + from + " > ," + y + " > Sv.r -", "v vref > Sv.b +", "v Sv.l > A.r", "v A.l > " + xl + ", > lag.b"); g.h = y + 60; g.labels.push(["vc", (xs - 109 + xl)/2, y - 13, "c"]); }
  }
  const blank = (w, h) => ({ w, h, blocks: {}, sums: {}, ins: {}, outs: {}, wires: [], labels: [], frames: [], notes: [] });
  /* The second filter stage goes down the right side of a diagram, in the column x: from the voltage of the first capacitor (the
     node @o) to the load. back: the way of its current to the sum in front of the first capacitor; xr: where the load voltage
     goes up again. */
  function column(g, x, xr, back) {
    const b = g.blocks; g.sums.Sf = [x, 142]; g.sums.S2 = [x, 262]; b.Yf = [x, 189, 88, 46, "s"]; b.Zb = [x, 308, 52, 32, "s"]; g.ins.io = [x + 30, 262, "r"]; g.outs.vo = [x + 30, 346, "r"];
    g.wires.push("s Sf.b > Yf.t", "s Yf.b > @if " + x + ",228 > S2.t +", "d io > S2.r +", "s S2.b > Zb.t", "s Zb.b > @o2 " + x + ",346 > vo", "s @if > " + back + " -", "s @o2 > " + xr + ", > ,142 > Sf.l -");
  }
  /* The voltage loop behind two stages. The wire of the first capacitor's voltage goes down in the column q.x and feeds the block
     q.to on the row q.at from a node q.node, in any case; what else hangs on it depends on where the feedback comes from. */
  function feedback(g, o, q) {
    const b = g.blocks, W = g.wires, y = q.y, down = "v @o > @" + q.node + " " + q.x + "," + q.at, side = q.group + " @" + q.node + " > " + q.to;
    if (o.comp === "opto") {                       // the LED's resistor hangs on the first capacitor, the divider on the load
      const xs = q.xs - 6; b.fast = [xs - 14, y - 26, 58, 28, "v"]; b.slow = [xs - 40, y + 30, 40, 42, "v"]; b.A = [xs - 134, y, 74, 44, "v"]; g.sums.Sv = [xs + 12, y + 30]; g.sums.Sk = [xs - 78, y]; g.ins.vref = [xs + 12, y + 60, "b"]; g.h = y + 84; g.labels.push(["vc", (xs - 171 + q.xl)/2, y - 13, "c"]);
      W.push(down + " > ," + (y - 26) + " > fast.r", side, "v @o2 > ," + (y + 30) + " > Sv.r -", "v fast.l > " + (xs - 78) + ", > Sk.t -", "v vref > Sv.b +", "v Sv.l > slow.r", "v slow.l > " + (xs - 78) + ", > Sk.b +", "v Sk.l > A.r", "v A.l > " + q.xl + ", > lag.b");
    } else if (o.second === "load") { W.push(q.group + " @o > ," + q.at + " > " + q.to); voltage(g, o.comp, "@o2", q.xl, q.x2, y, q.xs + 52); }
    else if (o.second === "split") {
      const x = q.xs; b.tau = [q.x, y - 54, 38, 30, "v"]; b.mix = [x - 12, y, 62, 44, "v"]; g.sums.Ss = [q.x, y]; b.A = [x - 138, y, 58, 34, "v"]; g.sums.Sv = [x - 70, y]; g.ins.vref = [x - 70, y + 36, "b"]; g.h = y + 60; g.labels.push(["vc", (x - 167 + q.xl)/2, y - 13, "c"]);
      W.push(down + " > tau.t", side, "v tau.b > Ss.t +", "v @o2 > ," + y + " > Ss.r +", "v Ss.l > mix.r", "v mix.l > Sv.r -", "v vref > Sv.b +", "v Sv.l > A.r", "v A.l > " + q.xl + ", > lag.b");
    } else { W.push(down + " > ," + y + " > Sv.r -", side); const n = W.length; voltage(g, o.comp, "@" + q.node, q.xl, q.x, y, q.xs); W.splice(n, 1); }
  }

  /* The skeleton that all converters in continuous conduction share. o.D: the input voltage reaches the inductor through a gain;
     o.off: only the off-time connects the inductor to the output (boost, buck-boost, flyback); o.core: "reset" or "flux";
     o.N: several phases; o.second: "load", "first" or "split", a second filter stage and where the feedback comes from. */
  function skeleton(o) {
    const g = blank(o.second ? 560 : 484, 492), b = g.blocks, W = g.wires, core = !!o.core, two = o.second;
    g.ins = { vg: [22, Y.P, "l"] }; g.sums = { SL: [X.L, Y.P], So: [X.o, Y.P], Sa: [X.L, Y.a], Sb: [X.L, Y.b] };
    // power stage
    if (o.D) { b.D = [X.D, Y.P, o.doubler ? 44 : 36, 30, "p"]; W.push("p vg > @g " + X.g + "," + Y.P + " > D.l", "p D.r > SL.l +"); } else W.push("p vg > @g " + X.g + "," + Y.P + " > SL.l +");
    b.Il = [X.l, Y.P, 72, 46, "p"]; b.Z = [X.Z, Y.P, 48, 32, "p"]; b.Vap = [X.L, Y.V, 44, 28, "p"];
    W.push("p SL.r > Il.l");
    if (o.off) {
      b.Dout = [X.P + 1, Y.P, 34, 30, "p"]; b.Dfb = [240, Y.fb, 36, 28, "p"]; b.IL = [X.P + 1, Y.d, 36, 28, "p"];
      W.push("p Il.r > @iL " + X.t + "," + Y.P + " > Dout.l", "p Dout.r > So.l +", "p Fm.t > @d " + X.L + "," + Y.d + " > Vap.b", "p @d > IL.l", "p IL.r > " + X.o + ", > So.b -");
    } else if (o.N > 1) { b.N = [X.P + 5, Y.P, 28, 28, "p"]; W.push("p Il.r > @iL " + X.t + "," + Y.P + " > N.l", "p N.r > So.l +"); }
    else W.push("p Il.r > @iL " + X.t + "," + Y.P + " > So.l +");
    W.push("p Vap.t > SL.b +");
    if (!o.off) W.push(o.core === "flux" ? "p Fm.t > @d " + X.L + ",164 > Vap.b" : "p Fm.t > Vap.b");
    if (two) {
      const above = o.off || o.core === "flux";    // the lower side of the sum, or the way to it, is taken: its current comes from above
      W.push("p So.r > Z.l", "p Z.r > @o " + X.v + "," + Y.P + " > 504, > Sf.t +"); column(g, 504, 454, above ? "426, > ,58 > " + X.o + ", > So.t" : X.o + ", > So.b");
      g.labels.push(["v1", X.v + 14, Y.P - 13, "c"], above ? ["if", 381, 46, "c"] : ["if", 388, 215, "c"]);
    } else { g.ins.io = [X.o, Y.io, "t"]; g.outs.vo = [462, Y.P, "r"]; W.push("d io > So.t +", "p So.r > Z.l", "p Z.r > @o " + X.v + "," + Y.P + " > vo"); }
    if (o.off) W.push("p @o > ," + Y.fb + " > Dfb.r", "p Dfb.l > " + X.L + ", > SL.t -"); else W.push("p @o > ," + Y.fb + " > " + X.L + ", > SL.t -");
    // modulator
    b.Fm = [X.L, core ? 206 : Y.F, 46, 30, "m"]; b.lag = [X.L, Y.e, 60, 30, "m"];
    W.push("m Sa.t > Fm.b", "m Sb.t > Sa.b +", "m lag.t > Sb.b +");
    // the sensed current
    if (core) {
      b.n = [X.t, 132, 28, 24, "i"]; b.He = [X.t, 190, 74, 30, "h"]; b.Ri = [196, Y.a, 36, 28, "i"]; g.sums.Sp = [X.t, 238]; b.Gm = [78, 238, 56, o.core === "flux" ? 34 : 42, "c"];
      W.push("i @iL > n.t", "i n.b > He.t", "i He.b > Sp.t +", "i Sp.b > ," + Y.a + " > Ri.r", "i Ri.l > Sa.r -", "f @g > @g2 " + X.g + ",238 > ," + Y.b + " > kf.l", "c @g2 > Gm.l", "c Gm.r > Sp.l +");
      if (o.core === "flux") { b.Gx = [X.o, 200, 56, 34, "c"]; W.push("c @d > " + X.o + ", > Gx.t", "c Gx.b > ,238 > Sp.r -"); }
    } else {
      b.Ri = [X.t, o.off ? 224 : 184, 42, 28, "i"]; b.He = [201, Y.a, 74, 30, "h"];
      W.push("i @iL > Ri.t", "i Ri.b > ," + Y.a + " > He.r", "i He.l > Sa.r -", "f @g > ," + Y.b + " > kf.l");
    }
    // feedforward and the voltage loop
    b.kf = [80, Y.b, 40, 30, "f"]; b.kr = [201, Y.b, 40, 30, "f"]; W.push("f kf.r > Sb.l +");
    g.labels = g.labels.concat([["d", X.L - 12, core ? 177 : o.off ? 180 : 180, "r"], ["iL", X.t + 2, Y.P - 13, "c"]]);
    if (two) feedback(g, o, { x: X.v, at: Y.b, node: "b", group: "f", to: "kr.r", x2: 504, xl: X.L, y: Y.c, xs: 378 });
    else W.push("v @o > @b " + X.v + "," + Y.b + (o.comp === "opto" ? " > @c " + X.v + "," + (Y.c - 26) + " > fast.r" : " > ," + Y.c + " > Sv.r -"), "f @b > kr.r");
    W.push("f kr.l > Sb.r +");
    if (!two) { const n = W.length; voltage(g, o.comp, "@b", X.L, X.v, Y.c, 378); W.splice(n, 1); }     // its first wire is the one that the feedforward branches from
    if (o.line && !core && !o.off && o.comp !== "opto") {       // a load line: the current of all inductors lowers the reference
      const i = W.findIndex(t => / > So\.l \+$/.test(t)), sx = g.sums.Sv[0]; W[i] = W[i].replace(/ > So\.l \+$/, " > @iT 319," + Y.P + " > So.l +");
      b.LL = [319, Y.e, 64, 34, "v"]; W.push("v @iT > LL.t", sx > 360 ? "v LL.r > " + sx + ", > Sv.t -" : "v LL.b > ,405 > " + sx + ", > Sv.t -");
    }
    if (o.N > 1 && !core) { g.frames.push({ x: 52, y: 56, w: 224, h: 350, n: 3 }); g.notes.push([232, 36, ["one phase, N of them side by side"]]); }
    return g;
  }

  /* The active clamp: two inductors on one comparator, and the clamp capacitor between them. */
  function clamp(o) {
    const two = o.second, g = blank(two ? 676 : 588, 650), b = g.blocks, W = g.wires, x = 230, m = 120; g.ins = { vg: [18, 92, "l"], io: [432, 60, "t"] }; g.outs = { vo: [560, 92, "r"] };
    g.sums = { SL: [x, 92], So: [432, 92], SM: [m, 196], Sc: [m, 352], Sp: [356, 282], Sa: [x, 434], Sb: [x, 486] };
    Object.assign(b, { D: [176, 92, 42, 30, "p"], Il: [303, 92, 80, 46, "p"], Z: [484, 92, 48, 32, "p"], Vap: [x, 144, 44, 28, "p"], DM: [m, 143, 34, 26, "c"], VS: [181, 196, 62, 28, "c"], ILm: [m, 243, 90, 44, "c"], Dc: [m, 312, 36, 26, "c"], Zcl: [m, 392, 62, 30, "c"], Df: [60, 316, 34, 26, "c"], glk: [288, 230, 54, 30, "c"],
      n: [356, 144, 30, 26, "i"], Ri: [356, 350, 40, 28, "i"], He: [298, 434, 62, 30, "h"], Fm: [x, 374, 46, 30, "m"], kc: [178, 434, 36, 28, "f"], kf: [130, 486, 40, 30, "f"], kr: [298, 486, 40, 30, "f"], lag: [x, 536, 60, 30, "m"] });
    W.push("p vg > @g 32,92 > @g1 " + m + ",92 > D.l", "p D.r > SL.l +", "p SL.r > Il.l", "p Il.r > @iL 356,92 > So.l +", "p So.r > Z.l", two ? "p Z.r > @o 534,92 > 620, > Sf.t +" : "p Z.r > @o 534,92 > vo", "p @o > ,24 > " + x + ", > SL.t -", "p Vap.t > SL.b +", "p Fm.t > @d " + x + ",196 > Vap.b",
      "c @g1 > DM.t", "c DM.b > SM.t +", "c @d > VS.r", "c VS.l > SM.r +", "c SM.b > ILm.t", "c ILm.b > @im " + m + ",282 > Dc.t", "c Dc.b > Sc.t +", "c Sc.b > Zcl.t", "c Zcl.b > @vcl " + m + ",434 > 60, > Df.b", "c Df.t > ,196 > SM.l -",
      "i @iL > n.t", "i n.b > @ip 356,230 > Sp.t +", "c @ip > glk.r", "c glk.l > 190, > ,352 > Sc.r +", "c @im > Sp.l +", "i Sp.b > Ri.t", "i Ri.b > ,434 > He.r", "i He.l > Sa.r -", "f @vcl > kc.l", "f kc.r > Sa.l +", "m Sa.t > Fm.b", "m Sb.t > Sa.b +", "m lag.t > Sb.b +", "f @g > ,486 > kf.l", "f kf.r > Sb.l +", "f kr.l > Sb.r +");
    g.labels = [["d", x + 9, 212, "l"], ["iL", 358, 79, "c"], ["im", m + 27, 287, "c"], ["vcl", 92, 447, "c"]];
    if (two) { column(g, 620, 570, "432, > So.b"); g.labels.push(["v1", 548, 79, "c"], ["if", 476, 215, "c"]); feedback(g, o, { x: 534, at: 486, node: "b", group: "f", to: "kr.r", x2: 620, xl: x, y: 590, xs: 474 }); return g; }
    W.push("d io > So.t +", "v @o > @b 534,486 > ,590 > Sv.r -", "f @b > kr.r"); const n = W.length; voltage(g, o.comp, "@b", x, 534, 590, 474); if (o.comp === "opto") W[W.findIndex(t => /^v @o/.test(t))] = "v @o > @b 534,486 > @c 534,564 > fast.r"; W.splice(n, 1); return g;
  }

  /* Discontinuous conduction: no current is left at the clock, so nothing of the current loop remains. */
  function packets(o) {
    const two = o.second, g = blank(two ? 560 : 484, 492), b = g.blocks, W = g.wires; g.ins = { vg: [22, 40, "l"], io: [348, Y.io, "t"] }; g.outs = { vo: [462, Y.P, "r"] }; g.sums = { S1: [288, Y.P], So: [348, Y.P] };
    Object.assign(b, { geq: [206, 40, 46, 30, "f"], kpk: [210, Y.P, 86, 34, "p"], Z: [394, Y.P, 46, 32, "p"], Gp: [394, 168, 46, 30, "p"], gvc: [X.L, 236, 72, 46, "m"], lag: [X.L, 330, 60, 30, "m"] });
    W.push("f vg > geq.l", "f geq.r > 288, > S1.t +", "p gvc.t > ," + Y.P + " > kpk.l", "p kpk.r > S1.l +", "p S1.r > So.l +", "d io > So.t +", "p So.r > Z.l", "p Z.r > @o " + X.v + "," + Y.P + " > vo", "p @p > Gp.r", "p Gp.l > 348, > So.b -", "m lag.t > gvc.b");
    g.labels = [["ipk", X.L + 16, 150, "l"]]; g.notes = [[290, 262, ["No current is left at the clock:", "nothing to sample, no feedback of the", "inductor current, no double pole at half", "the switching frequency."]]];
    if (two) {
      W.splice(W.indexOf("d io > So.t +"), 1); W.splice(W.indexOf("p @p > Gp.r"), 1); W[W.findIndex(t => /^p Z\.r/.test(t))] = "p Z.r > @o " + X.v + "," + Y.P + " > 504, > Sf.t +"; g.notes[0][0] = 274;
      column(g, 504, 454, "428, > ,58 > 348, > So.t"); g.labels.push(["v1", X.v + 14, Y.P - 13, "c"], ["if", 388, 46, "c"]); feedback(g, o, { x: X.v, at: 168, node: "p", group: "p", to: "Gp.r", x2: 504, xl: X.L, y: Y.c, xs: 378 }); return g;
    }
    W.splice(8, 0, "v @o > @p " + X.v + ",168 > ," + Y.c + " > Sv.r -");
    const n = W.length; voltage(g, o.comp, "@p", X.L, X.v, Y.c, 378); if (o.comp === "opto") W[8] = "v @o > @p " + X.v + ",168 > @c " + X.v + "," + (Y.c - 26) + " > fast.r"; W.splice(n, 1); return g;
  }

  /* The flybuck: a buck converter whose off-time also feeds a second winding. */
  function flybuck(o) {
    const g = skeleton({ D: true, off: true, comp: o.comp }), b = g.blocks, W = g.wires; delete b.Dout; delete b.Dfb; delete b.IL; g.sums.S2 = [X.o, Y.d]; b.K = [X.P + 1, Y.d, 40, 28, "s"]; b.rl = [X.P + 10, 214, 50, 26, "s"]; b.Ri = [X.t, 239, 42, 26, "i"]; b.Yt = [388, Y.d, 56, 30, "s"]; b.Z2 = [388, 132, 48, 28, "s"]; g.outs.v2 = [462, 132, "r"];
    g.wires = W.filter(t => !/Dout|Dfb|IL\./.test(t)).concat(["p Il.r > @iL " + X.t + "," + Y.P + " > So.l +", "s @iL2 > rl.l", "s rl.r > " + X.o + ", > S2.b +", "p @o > ," + Y.fb + " > " + X.L + ", > SL.t -", "s @d > K.l", "s K.r > S2.l -", "s S2.t > @i2 " + X.o + ",132 > So.b -", "s @i2 > Z2.l", "s Z2.r > v2", "s @y > Yt.r", "s Yt.l > S2.r +"]);
    const i = g.wires.findIndex(t => /^v @o/.test(t)), j = g.wires.findIndex(t => /^i @iL/.test(t)); g.wires[j] = "i @iL > @iL2 " + X.t + ",214 > Ri.t"; g.wires[i] = g.wires[i].replace("v @o >", "v @o > @y " + X.v + "," + Y.d + " >"); const w = g.wires.splice(g.wires.findIndex(t => /Il\.r/.test(t)), 1)[0]; g.wires.splice(j < 0 ? 0 : 4, 0, w); g.labels.push(["i2", X.o - 18, 128, "c"]); return g;
  }

  /* What an input filter adds: the input voltage is no longer given from outside, the converter's own current moves it. */
  function filter(o) {
    const g = blank(590, 524), b = g.blocks, W = g.wires, x = 240, t = 362, v = 544, y = 30; void o; g.ins = { vs: [18, 92, "l"], io: [442, 60, "t"] }; g.outs = { vo: [568, 92, "r"] };
    g.sums = { Sg: [112, 92], Si: [112, 178], SL: [x, 92], So: [442, 92], Sa: [x, 268 + y], Sb: [x, 326 + y] };
    Object.assign(b, { Hg: [62, 92, 54, 32, "s"], Zs: [112, 135, 50, 30, "s"], Di: [184, 238, 36, 28, "s"], Ig: [184, 178, 36, 28, "s"], D: [190, 92, 34, 30, "p"], Il: [312, 92, 70, 46, "p"], Z: [494, 92, 48, 32, "p"], Vap: [x, 140, 44, 26, "p"], Fm: [x, 206, 46, 28, "m"], Ri: [t, 264, 42, 26, "i"], He: [306, 268 + y, 62, 30, "h"], kf: [186, 326 + y, 40, 30, "f"], kr: [306, 326 + y, 40, 30, "f"], lag: [x, 378 + y, 60, 30, "m"] });
    W.push("s vs > Hg.l", "s Hg.r > Sg.l +", "p Sg.r > @g 147,92 > D.l", "p D.r > SL.l +", "p SL.r > Il.l", "p Il.r > @iL " + t + ",92 > So.l +", "d io > So.t +", "p So.r > Z.l", "p Z.r > @o " + v + ",92 > vo", "p @o > ,24 > " + x + ", > SL.t -", "p Vap.t > SL.b +", "p Fm.t > @d " + x + ",178 > Vap.b", "s @d > Ig.r", "s Ig.l > Si.r +", "i @iL > @iL2 " + t + ",238 > Ri.t", "s @iL2 > Di.r", "s Di.l > 112, > Si.b +", "s Si.t > Zs.b", "s Zs.t > Sg.b -",
      "i Ri.b > ," + (268 + y) + " > He.r", "i He.l > Sa.r -", "m Sa.t > Fm.b", "m Sb.t > Sa.b +", "m lag.t > Sb.b +", "f @g > ," + (326 + y) + " > kf.l", "f kf.r > Sb.l +", "v @o > @b " + v + "," + (326 + y) + " > ," + (432 + y) + " > Sv.r -", "f @b > kr.r", "f kr.l > Sb.r +");
    g.labels = [["d", x + 12, 164, "l"], ["iL", t + 2, 79, "c"], ["vg", 149, 79, "c"], ["iin", 93, 159, "c"]]; const n = W.length; voltage(g, "amp", "@b", x, v, 432 + y, 484); W.splice(n, 1); return g;
  }
  /* The diagram that belongs to a design: name and options. */
  const MAKE = { buck: o => skeleton({ D: true, comp: o.comp, second: o.second, N: o.N, line: o.line }), forward: o => skeleton({ D: true, core: "reset", comp: o.comp, second: o.second }), flux: o => skeleton({ D: true, core: "flux", comp: o.comp, second: o.second, N: o.N, doubler: o.doubler }), clamp, boost: o => skeleton({ off: true, comp: o.comp, second: o.second }), buckboost: o => skeleton({ D: true, off: true, comp: o.comp, second: o.second }), flybuck, packets, filter }, store = {};
  const make = (name, o) => { o = Object.assign({ comp: "amp" }, o || {}); const key = name + JSON.stringify(o); return store[key] = store[key] || MAKE[name](o); };

  /* Turns a description into points and connections: {nodes, wires: [{group, from, to, sign, pts, net}]}. kx and ky stretch the
     distances between the parts, not the parts (the book's pages are wider than a phone). */
  const SIDE = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] }, SUM = 11;
  function read(g, kx, ky) {
    kx = kx || 1; ky = ky || 1; const plain = kx === 1 && ky === 1; if (plain && g.read) return g.read; const nodes = {}, wires = [], num = (t, last, k) => t === "" ? last : t*k;
    const port = t => { const m = /^(\w+)\.([lrtb])$/.exec(t); if (!m) return null; const s = SIDE[m[2]], q = g.blocks[m[1]], u = g.sums[m[1]]; if (q) return { id: m[1], side: m[2], p: [q[0]*kx + s[0]*q[2]/2, q[1]*ky + s[1]*q[3]/2] }; if (u) return { id: m[1], side: m[2], sum: true, p: [u[0]*kx + s[0]*SUM, u[1]*ky + s[1]*SUM] }; throw new Error("no part " + t); };
    g.wires.forEach((line, k) => {
      const m = /^(\w)\s+(.*?)(?:\s([+-]))?$/.exec(line), at = m[2].split(">").map(t => t.trim()), w = { group: m[1], sign: m[3] || "", pts: [], k }; let net = null;
      at.forEach((t, i) => {
        const last = w.pts[w.pts.length - 1]; let q;
        if ((q = /^@(\w+)(?:\s+(-?[\d.]*),(-?[\d.]*))?$/.exec(t))) { if (q[2] === undefined) { const n = nodes[q[1]]; if (!n) throw new Error("no node " + t); net = n.net; w.from = n.src; w.pts.push(n.p); return; } const p = [num(q[2], last[0], kx), num(q[3], last[1], ky)]; nodes[q[1]] = { p, wire: k, net, src: w.from }; w.pts.push(p); return; }
        if ((q = /^(-?[\d.]*),(-?[\d.]*)$/.exec(t))) { w.pts.push([num(q[1], last[0], kx), num(q[2], last[1], ky)]); return; }
        const pt = port(t);
        if (pt) { w.pts.push(pt.p); if (!i) { net = pt.id; w.from = pt.id; w.out = pt.side; } else { w.to = pt.id; w.side = pt.side; w.sum = !!pt.sum; } return; }
        const e = (i ? g.outs : g.ins)[t]; if (!e) throw new Error("no such end: " + t + " in " + line); 
        w.pts.push([e[0]*kx, e[1]*ky]); if (!i) { net = t; w.from = t; w.input = true; } else { w.to = t; w.output = true; }
      });
      if (w.sum && !w.sign) throw new Error("no sign: " + line); w.net = net; wires.push(w);
    });
    const r = { nodes, wires }; if (plain) g.read = r; return r;
  }
  /* The same as a picture: paths with a small arc where a wire crosses another one that it is not connected to, and the places
     of the signs. bad lists what a drawing must not have: slanted wires, wires through parts, crossings too close to a corner. */
  const HOP = 5;
  function scene(g, kx, ky) {
    const r = read(g, kx, ky), bad = [], seg = []; kx = kx || 1; ky = ky || 1;
    r.wires.forEach((w, i) => { for (let k = 1; k < w.pts.length; k++) { const a = w.pts[k - 1], b = w.pts[k], h = Math.abs(a[1] - b[1]) < 1e-6, v = Math.abs(a[0] - b[0]) < 1e-6; if (!h && !v) bad.push("slanted: " + g.wires[w.k]); seg.push({ i, k, a, b, h, net: w.net }); } });
    const inside = (x, a, b, m) => x > Math.min(a, b) + m && x < Math.max(a, b) - m, box = q => [q[0]*kx - q[2]/2, q[1]*ky - q[3]/2, q[0]*kx + q[2]/2, q[1]*ky + q[3]/2];
    const parts = Object.keys(g.blocks).map(id => [id, box(g.blocks[id])]).concat(Object.keys(g.sums).map(id => [id, box([g.sums[id][0], g.sums[id][1], 2*SUM, 2*SUM])]));
    seg.forEach(s => parts.forEach(([id, q]) => { const x0 = Math.min(s.a[0], s.b[0]), x1 = Math.max(s.a[0], s.b[0]), y0 = Math.min(s.a[1], s.b[1]), y1 = Math.max(s.a[1], s.b[1]); if (x1 > q[0] + 0.5 && x0 < q[2] - 0.5 && y1 > q[1] + 0.5 && y0 < q[3] - 0.5) bad.push("through " + id + ": " + g.wires[r.wires[s.i].k]); }));
    parts.forEach(([a, p], i) => parts.slice(i + 1).forEach(([b, q]) => { if (p[2] > q[0] && p[0] < q[2] && p[3] > q[1] && p[1] < q[3]) bad.push(a + " on " + b); }));
    const hops = {}; seg.forEach(s => { if (s.h) seg.forEach(t => { if (t.h || t.net === s.net) return; const x = t.a[0], y = s.a[1]; if (x > Math.min(s.a[0], s.b[0]) - 0.5 && x < Math.max(s.a[0], s.b[0]) + 0.5 && y > Math.min(t.a[1], t.b[1]) - 0.5 && y < Math.max(t.a[1], t.b[1]) + 0.5) { if (inside(x, s.a[0], s.b[0], HOP + 2) && inside(y, t.a[1], t.b[1], HOP + 1)) (hops[s.i + "," + s.k] = hops[s.i + "," + s.k] || []).push(x); else bad.push("touch at " + x + "," + y + ": " + g.wires[r.wires[s.i].k] + " | " + g.wires[r.wires[t.i].k]); } }); });
    const paths = r.wires.map((w, i) => { const steps = [["M", w.pts[0]]]; for (let k = 1; k < w.pts.length; k++) { const a = w.pts[k - 1], b = w.pts[k], xs = (hops[i + "," + k] || []).filter((x, j, u) => u.indexOf(x) === j), dir = b[0] > a[0] ? 1 : -1; xs.sort((x, y) => dir*(x - y)).forEach(x => { steps.push(["L", [x - dir*HOP, a[1]]], ["A", [x + dir*HOP, a[1]], dir]); }); steps.push(["L", b]); } return { group: w.group, steps, arrow: true, sign: w.sign, side: w.side, end: w.pts[w.pts.length - 1], k: w.k }; });
    const signs = paths.filter(p => p.sign && p.side).map(p => { const [x, y] = p.end, o = { l: [-8, -8], r: [8, -8], t: [9, -7], b: [9, 7] }[p.side]; return { x: x + o[0], y: y + o[1], t: p.sign === "-" ? "\u2212" : "+", k: p.k }; });
    return { paths, signs, nodes: Object.keys(r.nodes).filter(q => r.wires.some(w => w.k !== r.nodes[q].wire && w.pts[0] === r.nodes[q].p)).map(q => ({ id: q, x: r.nodes[q].p[0], y: r.nodes[q].p[1] })), bad: bad.filter((q, i) => bad.indexOf(q) === i) };
  }
  /* What stands on the blocks and at the wires. name: the diagram; o.fly: a flyback converter, o.doubler: a current doubler. */
  const FACE = { D: "D", Il: "\\dfrac{1}{sL}", Z: "Z(s)", Vap: "V_g", Fm: "F_m", Ri: "R_i", n: "n", He: "H_e(s)", kf: "k_f", kr: "k_r", lag: "e^{-st_d}", A: "A(s)", LL: "\\dfrac{R_{LL}}{1+s\\tau_{LL}}", N: "N", Dout: "D_o", Dfb: "D'", IL: "I_L", Gm: "\\dfrac{DT_s}{L_m}", Gx: "M_d(s)",
    Yf: "\\dfrac{1}{sL_f+R_{Lf}}", Zb: "Z_b(s)", tau: "s\\tau", mix: "\\dfrac{1}{k+s\\tau}", fast: "1", slow: "\\dfrac{\\omega_z}{s}", DM: "D", VS: "V_g{+}V_{cl}", ILm: "\\dfrac{1}{sL_m+R_m}", Dc: "D_{cl}", Df: "D_{cl}", Zcl: "Z_{cl}(s)", kc: "k_c", glk: "g_{lk}/n", geq: "g_{eq}", kpk: "k_{pk}\\,F_d(s)", Gp: "G_p", gvc: "\\dfrac{1}{R_i\\,m_c}", K: "K(s)", Yt: "n^2Y_t", rl: "n^2r_lY_t", Z2: "Z_2/n", Hg: "H_g(s)", Zs: "Z_s(s)", Di: "D", Ig: "I_L" };
  const SIG = { vg: "\\hat v_g", vs: "\\hat v_s", io: "\\hat\\imath_o", vref: "\\hat v_{ref}", vo: "\\hat v_o", v1: "\\hat v_1", v2: "\\hat v_2", d: "\\hat d", iL: "\\hat\\imath_L", vc: "\\hat v_c", if: "\\hat\\imath_f", im: "\\hat\\imath_m", vcl: "\\hat v_{cl}", ipk: "\\hat\\imath_{pk}", i2: "n\\hat\\imath_2", iin: "\\hat\\imath_{in}" };
  const faces = (name, o) => {
    o = o || {}; const f = Object.assign({}, FACE), s = Object.assign({}, SIG), e = "H_e(s){+}\\varepsilon";
    if (name === "buck" && o.seriesLoss) f.He = e;
    if (o.second) { f.Z = "Z_C(s)"; } if (o.line === "fast") f.LL = "R_{LL}"; if (o.comp === "opto") f.A = "\\dfrac{k_p}{1+s\\tau_o}";
    if (name === "forward" || name === "flux" || o.tr) Object.assign(f, { D: "nD_e", Vap: "V_{ap}", He: e }); if (o.tr) f.Ri = "R_s"; if (o.tr === "clamp") Object.assign(f, { Il: "\\dfrac{1}{sL+R_{Le}}", He: "H_e(s)" }); if (name === "flux") f.Gm = "M_g(s)"; if (o.doubler) Object.assign(f, { D: "nD_e/2", Vap: "V_{ap}/2", N: "2" });
    if (name === "clamp") Object.assign(f, { D: "nD_e", Vap: "V_{ap}", Il: "\\dfrac{1}{sL+R_{Le}}" });
    if (name === "boost" || name === "buckboost") Object.assign(f, { Vap: "V_{ap}", He: e }); if (o.fly) Object.assign(f, { D: "nD_e", Dfb: "D_e'", Ri: "nR_i" });
    if (name === "flybuck") { Object.assign(f, { Vap: "V_{ap}", Il: "\\dfrac{1}{sL_m}", Z: "Z_1(s)", He: e }); Object.assign(s, { vo: "\\hat v_1", iL: "\\hat\\imath_m" }); }
    if (o.behind) f.gvc = "\\dfrac{1}{nR_i\\,m_c}"; return { face: f, sig: s };
  };
  /* The blocks that a buck converter with one filter stage does not have: they get a heavier frame. */
  const NEW = { buck: ["N", "Yf", "Zb", "tau", "mix", "LL"], forward: ["n", "Gm"], flux: ["n", "Gm", "Gx", "N"], clamp: ["n", "DM", "VS", "ILm", "Dc", "Df", "Zcl", "kc", "glk"], boost: ["Dout", "Dfb", "IL"], buckboost: ["Dout", "Dfb", "IL"], flybuck: ["K", "Yt", "rl", "Z2"], packets: ["gvc", "kpk", "Gp", "geq"], filter: ["Hg", "Zs", "Di", "Ig"] };
  const isNew = (name, o, id) => (NEW[name] || []).includes(id) || !!(o && o.comp === "opto") && ["fast", "slow", "A"].includes(id) || !!(o && o.second) && ["Z", "Yf", "Zb", "tau", "mix"].includes(id);
  P.LOOPS = { make, read, scene, faces, isNew, SUM, HOP };

  /* Solves a diagram as it is drawn: gain(id, s) gives the transfer function of a block. Returns every signal per unit of one input.
     cut: a block whose output is cut and fed with 1 instead; its own answer comes back as out.back. */
  P.solveLoop = (g, gain, s, input, cut) => {
    const r = read(g), ids = Object.keys(g.blocks).concat(Object.keys(g.sums)), at = {}, n = ids.length, cx = P.cx; ids.forEach((q, i) => { at[q] = i; });
    const A = ids.map(() => Array.from({ length: n + 1 }, () => cx(0, 0))); ids.forEach((q, i) => { A[i][i] = cx(1, 0); });
    r.wires.forEach(w => { if (w.output || w.to === cut) return; const i = at[w.to], k = g.blocks[w.to] ? gain(w.to, s) : cx(w.sign === "-" ? -1 : 1, 0); if (w.net in at) A[i][at[w.net]] = A[i][at[w.net]].sub(k); else if (w.net === input) A[i][n] = A[i][n].add(k); });
    if (cut) A[at[cut]][n] = cx(1, 0);
    for (let c = 0; c < n; c++) {
      let p = c; for (let i = c + 1; i < n; i++) if (A[i][c].abs() > A[p][c].abs()) p = i; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c].inv(); for (let j = c; j <= n; j++) A[c][j] = A[c][j].mul(d);
      for (let i = 0; i < n; i++) if (i !== c && A[i][c].abs() > 0) { const f = A[i][c]; for (let j = c; j <= n; j++) A[i][j] = A[i][j].sub(f.mul(A[c][j])); }
    }
    const out = {}; ids.forEach((q, i) => { out[q] = A[i][n]; }); r.wires.forEach(w => { if (w.output) out[w.to] = out[w.net]; else if (w.to === cut) out.back = gain(cut, s).mul(out[w.net]); }); return out;
  };
})();
(function () {
  "use strict";
  const P = self.PCM, { has, cx, cexp } = P;
  /* What each block of the diagram does at the operating point c, as a transfer function of s. o: {comp, sense, opto, src}. */
  P.loop = (kind, v, c, o) => {
    const no = P.handless(c); if (no) return { name: null, why: no };
    c = c.twin || c;                               // behind a shunt: the converter that the comparator sees. What the network does to a change of the current, against what it does to the ripple, stands with the sampling gain
    const shown = s => c.follow ? P.settling(c, s) : [cx(1), cx(0)], r0 = c.ramped ? c.ramped[0] : 0, r1 = c.ramped ? c.ramped[1] : 0;
    o = o || {}; const T = c.Ts, tf = c.tf || 0, td = c.td || 0, G = {}, k = x => () => cx(x, 0), over = x => s => s.mul(x).inv(), bank = b => s => P.Ybank(b, s), lag = s => cexp(s.mul(-td)), opt = {}, he = P.he, ex = P.ex;
    const load = c.bank1 ? s => { const y = bank(c.bank1)(s); return (has(c.Lf) ? y : y.add(1/c.R)).inv(); } : s => P.Zload(c.R, c.C, c.Rc, s); let name;       // with two stages the first capacitor alone
    if (o.comp) {
      const [[a1, a0], den] = o.comp, poles = s => den.slice(0, -1).reduce((y, x) => y.mul(s).add(x), cx(0, 0));       // den is s times the poles that both paths share
      if (o.opto) { opt.comp = "opto"; G.fast = k(1); G.slow = s => s.inv().mul(a0/a1); G.A = s => poles(s).inv().mul(a1); } else G.A = s => P.Aof(o.comp, s);
    } else G.A = k(0);
    if (has(c.Lf)) { opt.second = o.opto ? "load" : Array.isArray(o.sense) ? "split" : o.sense === "first" ? "first" : "load"; Object.assign(G, { Yf: s => s.mul(c.Lf).add(c.RLf).inv(), Zb: s => bank(c.bank2)(s).add(1/c.R).inv() }); if (opt.second === "split") { const [, tau, kk] = o.sense; G.tau = s => s.mul(tau); G.mix = s => s.mul(tau).add(has(kk) ? kk : 1).inv(); } }
    if (!c.ccm) { name = "packets"; if (c instanceof P.Flyback) opt.fly = true; if (c instanceof P.Forward) opt.behind = true; const n = has(c.kpk0) ? 1 : 0, E = s => ex(s.mul(c.Ds*T)); Object.assign(G, { gvc: k(c.gvc), kpk: s => n ? E(s).mul(1 + c.rho).sub(c.rho).mul(c.Hcl(s).mul(c.kcl).add(c.kpk)) : E(s).mul(c.kpk), Z: load, lag });
      const own = f => s => { const z = P.pocket(c, s, "first"), Z = c.Znet(s); return f(z, Z[0], Z[1].div(z[2])); }; G.Gp = own((z, Z, q) => q.sub(1).div(Z)); G.geq = own((z, Z, q) => z[1].mul(q).div(Z));      // whole functions of the frequency; the page shows their values at dc
      return { name, opt, G };
    }
    if (c instanceof P.Buck || c instanceof P.Forward) {
      const f = c instanceof P.Forward, n = f ? c.n : 1, prim = !f || c.side === "primary", Rs = f ? c.Rs : c.Ri, D = f ? c.De : c.D, a = (td + tf)/T, S = f ? c.Sn + c.Sm + c.Se - c.Sd : c.Sn + c.Se, Vap = f ? c.Von + c.Voff : c.Vg; name = f ? "forward" : "buck"; if (c.N > 1) opt.N = c.N;
      Object.assign(G, { D: k(n*D), Il: over(c.L), Vap: k(Vap), Fm: k(1/(S*T)), He: s => he(s.mul(T)).mul(shown(s)[0]).add(c.eps || 0), kf: k(-(n*Rs*T/c.L)*(D*(1 - D/2) - a) - Rs*r0), kr: c.follow ? s => shown(s)[1].neg().add(0.5 - a).mul(Rs*T/c.L) : k((Rs*T/c.L)*(0.5 - a) - Rs*(r1 - r0)), lag, Z: load, N: k(c.N || 1) });
      if (!f && c.Rseries) opt.seriesLoss = true;
      if (!f && o.line && o.line[0] > 0 && !o.opto) { const kk = Array.isArray(o.sense) && has(o.sense[2]) ? o.sense[2] : 1; opt.line = o.line[1] > 0 ? "slow" : "fast"; G.LL = s => s.mul(o.line[1] || 0).add(1).inv().mul(o.line[0]/kk); }       // a load line; a divided feedback hears it divided
      if (f && prim && c.Lm) { const t1 = c.D*T - td - tf; Object.assign(G, { n: k(n), Ri: k(c.Ri), Gm: s => ex(s.mul(t1)).mul(cexp(s.mul(-td - tf))).mul(t1/c.Lm) }); } else { name = "buck"; if (f) opt.tr = true; G.Ri = k(Rs); }
      return { name, opt, G };
    }
    // sensed on the secondary side: the comparator sees the inductor current alone, and neither core nor clamp
    if ((c instanceof P.ActiveClamp || c instanceof P.PushPull) && c.side !== "primary") {
      const cl = c instanceof P.ActiveClamp, D = cl ? c.De : c.Dph, a = (td + tf)/T, TL = cl ? T : c.TL; opt.tr = cl ? "clamp" : true;
      Object.assign(G, { D: k(c.n*D), Il: s => s.mul(c.L).add(cl ? c.RLe : 0).inv(), Vap: k(c.Von + c.Voff), Fm: k(1/((c.Sn + (c.Sm || 0) + c.Se - (c.Sd || 0))*T)), He: s => he(s.mul(TL)).mul(shown(s)[0]).add(cl ? 0 : c.eps), Ri: k(c.Rs), kf: k(-(c.n*c.Rs*T/c.L)*(D*(1 - D/2) - a) + c.Rs*(c.gxc || 0)), kr: cl && c.follow ? s => shown(s)[1].neg().add(0.5 - a).mul(c.Rs*T/c.L) : k((c.Rs*T/c.L)*(0.5 - a)), lag, Z: load }); return { name: "buck", opt, G };
    }
    if (c instanceof P.ActiveClamp) {
      name = "clamp"; const n = c.n, D = c.De, a = (td + tf)/T, Vsw = c.Vg + c.Vcl, m = c.D, Dc = c.Dcl, Zcl = s => { let y = s.mul(c.Ccl).add(1/c.Rlk); if (c.Cd) y = y.add(s.mul(c.Cd).div(s.mul(c.Cd*c.Rd).add(1))); return y.inv(); };
      const g1 = c.Llk*c.Ipk/(T*c.Vcl); Object.assign(G, { glk: k(g1/n), D: k(n*D), Il: s => s.mul(c.L).add(c.RLe).inv(), Vap: k(c.Von + c.Voff), DM: k(m), VS: k(Vsw), ILm: s => s.mul(c.Lm).add(m*c.Rpri + Dc*c.Rcl).inv(), Dc: k(Dc), Df: k(Dc), Zcl, n: k(n), Ri: k(c.Ri), He: s => he(s.mul(T)), Fm: k(1/((c.Sn + c.Sm + c.Se - c.Sd)*T)), kc: k(c.Ri*T*Dc*Dc/(2*c.Lm)), kf: k(-c.Ri*T*(n*n*(D*(1 - D/2) - a)/c.L + (m*(1 - m/2) - a)/c.Lm)), kr: k(n*c.Ri*T/c.L*(0.5 - a)), lag, Z: load }); return { name, opt, G };
    }
    if (c instanceof P.PushPull) {
      name = "flux"; const n = c.n, TL = c.TL, D = c.Dph, a = (td + tf)/TL; if (c.N > 1) { opt.N = c.N; opt.doubler = true; } const S = c.Sn + c.Sm + c.Se - c.Sd;
      Object.assign(G, { D: k(n*D), Il: over(c.L), Vap: k((c.Von + c.Voff)*T/TL), Fm: k(1/(S*T)), He: s => he(s.mul(TL)).add(c.eps), n: k(n), Ri: k(c.Ri), kf: k(-(n*c.Rs*TL/c.L)*(D*(1 - D/2) - a) + c.Rs*(c.gxc || 0)), kr: k((c.Rs*TL/c.L)*(0.5 - a)), lag, Z: load, N: k(c.N), Gx: s => cexp(s.mul(T)).add(1).inv().mul(c.Sm/c.Ri*T), Gm: s => cexp(s.mul(-T)).add(1).inv().mul(c.De*T).sub(td).div(c.Lm) }); return { name, opt, G };
    }
    if (c instanceof P.Boost || c instanceof P.Flyback) {
      const f = c instanceof P.Flyback, n = f ? c.n : 1, Rs = n*c.Ri, L = c.L, D = f ? c.De : c.D, Dp = 1 - D, a = (td + tf)/T, kg = f ? n*c.kL : 1, up = !f && !(c instanceof P.BuckBoost); if (f) opt.fly = true; const kon = -(Rs*T/L)*(D*(1 - D/2) - a), koff = Rs*T*Dp*Dp/(2*L); name = up ? "boost" : "buckboost";
      Object.assign(G, { D: k(kg*D), Il: over(L), Vap: k(c.Vap), Dfb: k(Dp), Dout: f ? s => c.Hcl(s).mul(c.tc/T).add(c.Do) : k(c.Do), IL: k(c.IL), Fm: k(1/((c.Sn + c.Se - (c.Sd || 0))*T)), Ri: k(Rs), He: s => he(s.mul(T)).mul(shown(s)[0]).add(c.eps), kf: k(up ? kon - koff : kg*kon), kr: k(koff), lag, Z: f && c.acl && !c.Hcl0 ? s => load(s).inv().add(c.acl/(n*n)).inv() : load }); return { name, opt, G };     // two switches: a higher output voltage lengthens the commutation, a conductance across the output
    }
    name = "flybuck"; const n = c.n, L = c.Lm, D = c.D, a = (td + tf)/T, Z2 = s => P.Zload(c.R2, c.C2, c.Rc2, s), Yt = s => Z2(s).add(c.R12).inv();
    Object.assign(G, { D: k(D), Il: over(L), Vap: k(c.Vap), Fm: k(1/((c.Sn + c.Se)*T)), Ri: k(c.Ri), He: s => he(s.mul(T)).add(c.eps), kf: k(-(c.Ri*T/L)*(D*(1 - D/2) - a)), kr: k((c.Ri*T/L)*(0.5 - a)), lag, Z: s => P.Zload(c.R, c.C, c.Rc, s), K: s => Yt(s).mul(n*Math.max(c.I2pk, 0)*c.R12).mul(cexp(s.mul(-c.toff)).mul(-c.x2).add(1)).div(s.mul(c.tau2).add(1).mul(1 - c.x2)), Yt: s => Yt(s).mul(n*n), rl: s => Yt(s).mul(n*n*c.rl), Z2: s => Z2(s).div(n) }); return { name, opt, G };
  };
  /* The loop gain at the output of a block: what comes back there, with the sign of a negative feedback taken out. open: a block
     that is taken out of the diagram meanwhile, to open another loop. */
  P.loopCut = (q, s, block, open) => P.solveLoop(q.geo || (q.geo = P.LOOPS.make(q.name, q.opt)), (id, z) => id === open ? cx(0, 0) : q.G[id](z), s, null, block).back.mul(-1);
  P.loopSolve = (q, s, input) => P.solveLoop(q.geo || (q.geo = P.LOOPS.make(q.name, q.opt)), (id, z) => q.G[id](z), s, input);
})();

