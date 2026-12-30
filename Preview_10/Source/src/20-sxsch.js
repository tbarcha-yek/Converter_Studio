
/* sxsch.js - SIMetrix/SIMPLIS text format 1.0 revision 8. See the file format handbook.
   Topology-specific cells, closed-loop measurements, and a general layout for remaining parts.
   The file carries its own symbols. The reader verifies connectivity against the deck with
   eligible C/R/L branches folded into native models when selected. This does not simulate the file.
   What the writer relies on, each point seen in files written by SIMetrix 8.20 and 9.10 and in the test sheet:
   - a wire connects where one of its ENDS meets a pin or the end of another wire; the writer cuts every wire where something is attached;
   - a symbol with a property "netname" gives its name (property VALUE) to the net at its pin: ground is the name 0;
   - protected properties stay in the symbol, open ones are repeated on every instance;
   - a visible property may stand at a fixed place (autopos=0 x y align=LeftBase), counted from the origin of its symbol;
   - in a template only % < > { } ; are special (user manual of SIMetrix, "Template Property"): "!" is written as it stands, and
     <node[n]> is the net at the nth pin.
   Every symbol is drawn here, under a name of its own (cs_...), and stands unturned in the file (orientation N0): the four directions of
   a part are four symbols, turned by this code. The file needs no symbol library of SIMetrix. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const GRID = 120, LEN = 480;                     // sheet units in a grid step; from pin to pin of every part with two pins
  const err = t => { throw new Error(t); };
  const q = s => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\t/g, "\\t").replace(/\r?\n/g, "\\n") + '"';
  const unq = s => s.replace(/\\(.)/g, (m, c) => c === "n" ? "\n" : c === "t" ? "\t" : c);
  /* The width of a text on the sheet, in sheet units: 60 for a character is what capitals take in SIMetrix's own font; lower-case text is narrower. */
  const tw = s => 60*String(s).length, up = x => Math.ceil(x/GRID)*GRID;

  // ---------------------------------------------------------------- symbols
  const seg = (x1, y1, x2, y2) => ["s", x1, y1, x2, y2], cir = (x, y, r) => ["c", x, y, r], poly = pts => pts.slice(1).map((p, i) => seg(pts[i][0], pts[i][1], p[0], p[1]));
  const lead = [seg(0, 0, 120, 0), seg(360, 0, LEN, 0)], diamond = poly([[120, 0], [240, -120], [360, 0], [240, 120], [120, 0]]), arrow = [seg(180, 0, 300, 0), seg(300, 0, 266, -28), seg(300, 0, 266, 28)];
  const sense = [seg(120, 240, 120, 150), cir(120, 132, 18), seg(360, 240, 360, 150), cir(360, 132, 18), seg(150, 204, 186, 204), seg(168, 186, 168, 222)];
  /* Every part with two pins, drawn in the direction E: pin 1 at (0, 0), pin 2 at (LEN, 0); h: how far the drawing reaches above and below;
     side: pins below the drawing [name, x], at y = 240 (the control pins). letter: the letter of the device line; tail: what follows the nodes. */
  const TWO = {
    res: { h: 48, letter: "R", says: "Resistor", g: lead.concat(poly([[120, -48], [360, -48], [360, 48], [120, 48], [120, -48]])) },
    cap: { h: 84, letter: "C", says: "Capacitor", tail: "%VALUE% IC=%IC%", g: [seg(0, 0, 216, 0), seg(216, -84, 216, 84), seg(264, -84, 264, 84), seg(264, 0, LEN, 0)] },
    ind: { h: 56, letter: "L", says: "Inductor", tail: "%VALUE% IC=%IC%", g: lead.concat(poly([[120, 0], [132, -36], [160, -52], [188, -36], [200, 0], [212, -36], [240, -52], [268, -36], [280, 0], [292, -36], [320, -52], [348, -36], [360, 0]])) },
    vsrc: { h: 120, letter: "V", says: "Voltage source", g: lead.concat([cir(240, 0, 120), seg(164, 0, 212, 0), seg(188, -24, 188, 24), seg(292, -24, 292, 24)]) },
    isrc: { h: 120, letter: "I", says: "Current source", g: lead.concat([cir(240, 0, 120)], [seg(170, 0, 310, 0), seg(310, 0, 276, -28), seg(310, 0, 276, 28)]) },
    amm: { h: 84, letter: "V", says: "Source of 0 V that reads a current", g: [seg(0, 0, 156, 0), cir(240, 0, 84), seg(324, 0, LEN, 0), seg(192, 0, 288, 0), seg(288, 0, 262, -22), seg(288, 0, 262, 22)] },
    dio: { h: 72, letter: "!R", says: "Rectifier: a piecewise-linear resistor", g: [seg(0, 0, 180, 0), seg(180, -72, 180, 72), seg(180, -72, 300, 0), seg(180, 72, 300, 0), seg(300, -72, 300, 72), seg(300, 0, LEN, 0)] },
    sw: { h: 96, letter: "S", says: "Switch closed by a logic signal", side: [["C", 240]], tail: "0 %VALUE%", g: [seg(0, 0, 150, 0), seg(150, 0, 318, -84), seg(330, 0, LEN, 0), seg(240, 240, 240, 168), seg(240, 132, 240, 96), seg(240, 60, 240, 24), seg(240, -12, 240, -40)] },
    vcvs: { h: 120, letter: "E", says: "Voltage source that follows a voltage", side: [["CP", 120], ["CN", 360]], g: lead.concat(diamond, [seg(164, 0, 212, 0), seg(188, -24, 188, 24), seg(292, -24, 292, 24)], sense) },
    vccs: { h: 120, letter: "G", says: "Current source that follows a voltage", side: [["CP", 120], ["CN", 360]], g: lead.concat(diamond, arrow, sense) },
    cccs: { h: 120, letter: "F", says: "Current source that follows a current", g: lead.concat(diamond, arrow) }
  };
  const TURN = { E: (x, y) => [x, y], W: (x, y) => [LEN - x, y], S: (x, y) => [-y, x], N: (x, y) => [-y, LEN - x] };
  const PART = (letter, tail, places, more) => [["MODEL", letter.replace("!", ""), "hidden"], ["REF", letter.replace("!", "") + "?", places[0]], ["VALUE", "", places[1]]].concat(more || [],
    [["SIMPLIS_TEMPLATE", (letter === "!R" ? "!R_%REF%" : letter[0] === "!" ? "!%REF%" : "<ref>") + " " + tail, "hidden", { locked: true }], ["SIMULATOR", "SIMPLIS", "hidden", { locked: true }]]);
  const SYM = {};                                  // the symbols that have been asked for: name -> { says, draw, pins: [[name, order, x, y, label]], props, box: [l, t, r, b] }
  const boxOf = (g, pins) => { const xs = [], ys = []; for (const p of g) { if (p[0] === "s") { xs.push(p[1], p[3]); ys.push(p[2], p[4]); } else { xs.push(p[1] - p[3], p[1] + p[3]); ys.push(p[2] - p[3], p[2] + p[3]); } } for (const p of pins) { xs.push(p[2]); ys.push(p[3]); } return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  /* A part with two pins in one of the four directions: E and W lie (pin 1 left or right, control pins below), S and N stand (pin 1 above or below,
     control pins to the left). The pin where the drawing begins is at (0, 0), the other at (LEN, 0) or (0, LEN). */
  function two(kind, dir) {
    const name = "cs_" + kind + "_" + dir.toLowerCase(); if (SYM[name]) return name;
    const B = TWO[kind] || err("no such part: " + kind), T = TURN[dir] || err("no such direction: " + dir), lies = dir === "E" || dir === "W", side = B.side || [];
    const g = B.g.map(p => p[0] === "s" ? ["s"].concat(T(p[1], p[2]), T(p[3], p[4])) : ["c"].concat(T(p[1], p[2]), p[3]));
    const pins = [["P", 1].concat(T(0, 0)), ["N", 2].concat(T(LEN, 0))].concat(side.map((s, i) => [s[0], 3 + i].concat(T(s[1], 240))));
    const places = lies ? (side.length ? ["at:0:" + (-(B.h + 124)), "at:0:" + (-(B.h + 24))] : ["at:0:" + (-(B.h + 24)), "at:0:" + (B.h + 104)]) : ["at:" + (B.h + 36) + ":215", "at:" + (B.h + 36) + ":325"];
    const more = /IC=%IC%/.test(B.tail || "") ? [["IC", "0", "hidden"]] : [];
    SYM[name] = { says: B.says + " (Converter Studio)", draw: g, pins, props: PART(B.letter, "<nodelist> " + (B.tail || "%VALUE%"), places, more), box: boxOf(g, pins), kind, dir, places, h: B.h };
    return name;
  }
  /* The logic parts: inputs to the left, outputs to the right; their line names ground as the reference between outputs and inputs. */
  function gate(kind, n) {
    const name = "cs_" + kind + (n ? n : ""); if (SYM[name]) return name;
    let g, pins, tail, says;
    if (kind === "comp") {
      g = poly([[120, -120], [120, 360], [480, 120], [120, -120]]).concat([seg(0, 0, 120, 0), seg(0, 240, 120, 240), seg(480, 120, 600, 120), seg(150, 0, 190, 0), seg(170, -20, 170, 20), seg(150, 240, 190, 240)]);
      pins = [["OUT", 1, 600, 120], ["INP", 2, 0, 0], ["INN", 3, 0, 240]]; tail = "<node[1]> 0 <node[2]> <node[3]> %VALUE%"; says = "Comparator";
    } else if (kind === "srff") {
      g = poly([[120, -120], [480, -120], [480, 360], [120, 360], [120, -120]]).concat([seg(0, 0, 120, 0), seg(0, 240, 120, 240), seg(480, 0, 600, 0), seg(480, 240, 600, 240)]);
      pins = [["Q", 1, 600, 0, "r"], ["QN", 2, 600, 240, "r"], ["S", 3, 0, 0, "l"], ["R", 4, 0, 240, "l"]]; tail = "<node[1]> <node[2]> 0 <node[3]> <node[4]> %VALUE%"; says = "Set-reset flip-flop";
    } else if (kind === "and" || kind === "or") {
      if (!(n >= 2 && n <= 9)) err("a gate has two to nine inputs");
      const top = -120, bot = 240*(n - 1) + 120, mid = 120*(n - 1);
      g = kind === "and" ? poly([[330, top], [120, top], [120, bot], [330, bot], [420, bot - (bot - mid)*0.35], [480, mid], [420, top + (mid - top)*0.35], [330, top]])
        : poly([[120, top], [300, top], [400, top + (mid - top)*0.4], [480, mid], [400, bot - (bot - mid)*0.4], [300, bot], [120, bot], [180, mid], [120, top]]);
      g = g.map(p => p.map((x, i) => i ? Math.round(x) : x)); g.push(seg(480, mid, 600, mid));
      pins = [["OUT", 1, 600, mid]]; for (let i = 0; i < n; i++) { g.push(seg(0, 240*i, kind === "and" ? 120 : 150, 240*i)); pins.push(["IN" + (i + 1), 2 + i, 0, 240*i]); }
      tail = "<node[1]> 0 " + pins.slice(1).map(p => "<node[" + p[1] + "]>").join(" ") + " %VALUE%"; says = (kind === "and" ? "AND" : "OR") + " gate with " + n + " inputs";
    } else err("no such gate: " + kind);
    SYM[name] = { says: says + " (Converter Studio)", draw: g, pins, props: PART("!D", tail, ["at:120:-150", "hidden"]), box: boxOf(g, pins), kind };
    return name;
  }
  /* A model that is called as a subcircuit: a box with its pins left and right, their names inside. M: { pins: names in the order of the call,
     left, right: the same names as the drawing sets them out, from the top }. */
  function chip(sub, M) {
    const name = "cs_x_" + sub.toLowerCase().replace(/[^a-z0-9]+/g, "_"); if (SYM[name]) return name;
    const left = M.left || M.pins.slice(0, Math.ceil(M.pins.length/2)), right = M.right || M.pins.slice(left.length), longest = l => l.reduce((a, b) => a.length > b.length ? a : b, "");
    if (left.concat(right).slice().sort().join() !== M.pins.slice().sort().join()) err("the drawing of " + sub + " does not show every pin once");
    const wide = 2*120 + up(tw(longest(left)) + tw(longest(right)) + 600), rows = Math.max(left.length, right.length), bot = 480*(rows - 1) + 240, g = poly([[120, -240], [wide - 120, -240], [wide - 120, bot], [120, bot], [120, -240]]), P2 = [];
    left.forEach((p, i) => { g.push(seg(0, 480*i, 120, 480*i)); P2.push([p, M.pins.indexOf(p) + 1, 0, 480*i, "l"]); });
    right.forEach((p, i) => { g.push(seg(wide - 120, 480*i, wide, 480*i)); P2.push([p, M.pins.indexOf(p) + 1, wide, 480*i, "r"]); });
    SYM[name] = { says: "Model " + sub + " as a box (Converter Studio)", draw: g, pins: P2, props: PART("X", "<nodelist> %VALUE%", ["at:120:-390", "at:120:-280"]), box: boxOf(g, P2), kind: "chip", wide, pitch: 480 };
    return name;
  }
  const flag = { cs_gnd: { says: "Ground (Converter Studio)", pins: [["G", 1, 0, 0]], draw: [seg(0, 0, 0, 96)].concat(poly([[-84, 96], [84, 96], [0, 180], [-84, 96]])), props: [["netname", "", "hidden"], ["VALUE", "0", "hidden", { locked: true }]] },
    cs_net_l: { says: "Name of a net, flag to the left (Converter Studio)", pins: [["A", 1, 0, 0]], draw: poly([[0, 0], [-60, -48], [-180, -48], [-180, 48], [-60, 48], [0, 0]]), props: [["netname", "", "hidden"], ["VALUE", "NET", "left"]] },
    cs_net_r: { says: "Name of a net, flag to the right (Converter Studio)", pins: [["A", 1, 0, 0]], draw: poly([[0, 0], [60, -48], [180, -48], [180, 48], [60, 48], [0, 0]]), props: [["netname", "", "hidden"], ["VALUE", "NET", "right"]] } };
  for (const k in flag) SYM[k] = Object.assign(flag[k], { box: boxOf(flag[k].draw, flag[k].pins), kind: "flag" });

  // ---------------------------------------------------------------- the sheet and its text
  const AT = { hidden: "autopos=1 normal=Left rotated=Left", right: "autopos=1 normal=Right rotated=Bottom", left: "autopos=1 normal=Left rotated=Top" };
  const where = at => { const m = /^at:(-?\d+):(-?\d+)$/.exec(at); return m ? "autopos=0 x=" + m[1] + " y=" + m[2] + " align=LeftBase" : AT[at] || err("no such place: " + at); };
  const propLine = (name, value, at, o) => "Property name=" + q(name) + " value=" + q(value) + " " + where(at) + (o && o.locked ? " protected=1" : "") + (at === "hidden" ? " visible=0" : " linear=1") + " font=Default order=-1";
  const byName = (a, b) => a[0].toLowerCase() < b[0].toLowerCase() ? -1 : a[0].toLowerCase() > b[0].toLowerCase() ? 1 : 0;
  const STYLES = [   /* the styles that instances and wires name; the rest comes from the styles of the program */
    'Style name="DefaultInstance" lineColour="255" lineThickness="0" penstyle="solid" fontFamily="arial" fontSize="7" fontItalics="0" fontBold="0" fontColour="0" fontOverline="0" fontUnderline="0" propertyStyle=1',
    'Style name="DefaultSelected" lineColour="16711680" lineThickness="0" penstyle="solid" fontFamily="arial" fontSize="9" fontItalics="0" fontBold="0" fontColour="16711680" fontOverline="0" fontUnderline="0" propertyStyle=0',
    'Style name="DefaultWire" lineColour="39168" lineThickness="0" penstyle="solid" fontFamily="arial" fontSize="9" fontItalics="0" fontBold="0" fontColour="0" fontOverline="0" fontUnderline="0" propertyStyle=0'];
  class Sheet {
    constructor() { this.parts = []; this.wires = []; this.f11 = ""; this.refs = new Set(); }
    /* a part: symbol, place of its origin, properties that differ from the symbol's or are added ({REF, VALUE, IC, NOTE ...}), and places of texts that differ ({VALUE: "hidden", NOTE: "at:x:y"}) */
    add(symbol, x, y, set, place) {
      const S = SYM[symbol] || err("no symbol " + symbol);
      for (const v of [x, y]) if (!Number.isInteger(v) || v % GRID) err(symbol + ": a part sits on the grid of " + GRID + ", not at " + x + ", " + y);
      set = set || {}; place = place || {};
      for (const k of Object.keys(set)) if (S.props.some(p => p[0] === k && p[3] && p[3].locked)) err(symbol + ": the property " + k + " is not open");
      if (S.props.some(p => p[0] === "REF")) { if (!/^[A-Z][A-Z0-9_]*$/.test(set.REF || "")) err(symbol + ": a reference in capitals, digits and _, not " + set.REF); if (this.refs.has(set.REF)) err("the reference " + set.REF + " twice"); this.refs.add(set.REF); }
      for (const v of Object.values(set)) if (/[^\x20-\x7e]/.test(v)) err("only plain ASCII in a property: " + v);
      const p = { symbol, x, y, set, place, pin: {} }; for (const [n, , px, py] of S.pins) p.pin[n] = [x + px, y + py]; this.parts.push(p); return p;
    }
    /* a wire along a line of points; every piece runs level or upright; a piece of no length is left out */
    wire(...pts) {
      for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]];
        if (![...a, ...b].every(v => Number.isInteger(v) && v % GRID === 0)) err("a wire runs on the grid: " + JSON.stringify([a, b]));
        if (a[0] === b[0] && a[1] === b[1]) continue;
        if (a[0] !== b[0] && a[1] !== b[1]) err("a wire runs level or upright: " + JSON.stringify([a, b]));
        this.wires.push(a[0] < b[0] || a[1] < b[1] ? [a, b] : [b, a]); }
    }
    net(name, x, y, toLeft) { return this.add(toLeft ? "cs_net_l" : "cs_net_r", x, y, { VALUE: name }); }
    gnd(x, y) { return this.add("cs_gnd", x, y); }
    /* the wires as they are written: cut wherever a pin or the end of another wire sits on them; refuses what would be read otherwise than drawn */
    pieces() {
      const inside = (p, [a, b]) => a[0] === b[0] ? p[0] === a[0] && p[1] > a[1] && p[1] < b[1] : p[1] === a[1] && p[0] > a[0] && p[0] < b[0];
      const pins = this.parts.flatMap(p => Object.values(p.pin)), ends = this.wires.flat(), cols = new Map(), rows = new Map(), out = [];
      for (const p of pins.concat(ends)) { (cols.get(p[0]) || cols.set(p[0], []).get(p[0])).push(p); (rows.get(p[1]) || rows.set(p[1], []).get(p[1])).push(p); }
      for (const w of this.wires) {
        const cuts = (w[0][0] === w[1][0] ? cols.get(w[0][0]) : rows.get(w[0][1])).filter(p => inside(p, w)).sort((p, r) => p[0] - r[0] || p[1] - r[1]); let from = w[0];
        for (const c of cuts.concat([w[1]])) { if (c[0] !== from[0] || c[1] !== from[1]) out.push([from, c]); from = c; }
      }
      const key = w => w.flat().join(","), seen = new Set(), uniq = []; for (const w of out) { if (!seen.has(key(w))) { seen.add(key(w)); uniq.push(w); } }
      const ups = uniq.filter(w => w[0][0] === w[1][0]), levs = uniq.filter(w => w[0][0] !== w[1][0]);
      for (const list of [ups, levs]) { const k = list === ups ? 0 : 1, by = new Map(); for (const w of list) (by.get(w[0][k]) || by.set(w[0][k], []).get(w[0][k])).push(w);
        for (const g of by.values()) { g.sort((a, b) => a[0][1 - k] - b[0][1 - k]); for (let i = 1; i < g.length; i++) if (g[i][0][1 - k] < g[i - 1][1][1 - k]) err("two wires lie on each other: " + key(g[i - 1]) + " and " + key(g[i])); } }
      for (const v of ups) for (const h of levs) if (v[0][0] > h[0][0] && v[0][0] < h[1][0] && h[0][1] > v[0][1] && h[0][1] < v[1][1]) err("two wires cross: " + key(v) + " and " + key(h));
      return uniq.sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1] || a[1][0] - b[1][0] || a[1][1] - b[1][1]);
    }
    text() {
      const L = ["SIMetrixFile type=schematic format=1.0 revision=8", ".Component", ".Schematic", ".SymbolLibrary"], used = [...new Set(this.parts.map(p => p.symbol))].sort();
      for (const n of used) { const S = SYM[n];
        L.push(".Symbol", "Attributes format=1.0 revision=8 name=" + q(n) + " description=" + q(S.says) + ' catalog="Converter Studio"',
          ...S.draw.map(p => p[0] === "s" ? "Segment x1=" + p[1] + " y1=" + p[2] + " x2=" + p[3] + " y2=" + p[4] + " " : "Arc l=" + (p[1] - p[3]) + " t=" + (p[2] - p[3]) + " r=" + (p[1] + p[3]) + " b=" + (p[2] + p[3]) + " x1=" + p[1] + " y1=" + (p[2] + p[3]) + " x2=" + p[1] + " y2=" + (p[2] + p[3]) + " "),
          ...S.pins.slice().sort(byName).map(([pn, order, x, y, lab]) => "Pin name=" + q(pn) + " order=" + order + " x=" + x + " y=" + y + (lab === "l" ? " visible=1 xlabel=150 ylabel=0 align=LeftBase rotated=0" : lab === "r" ? " visible=1 xlabel=-150 ylabel=0 align=RightBase rotated=0" : " visible=0")),
          ...S.props.slice().sort(byName).map(p => propLine(...p)+bankAttr(n,p[0])), ".EndSymbol"); }
      L.push(".EndSymbolLibrary", ".StyleLibrary", ...STYLES, ".EndStyleLibrary");
      for (const p of this.parts) { const S = SYM[p.symbol], open = S.props.filter(r => !(r[3] && r[3].locked));
        const own = open.map(r => [r[0], p.set[r[0]] !== undefined ? p.set[r[0]] : r[1], p.place[r[0]] || r[2]]);
        for (const k of Object.keys(p.set)) if (!open.some(r => r[0] === k)) own.push([k, p.set[k], p.place[k] || "hidden"]);          // a property of this instance alone (a title)
        own.push(["StyleNormal", "DefaultInstance", "hidden"], ["StyleSelected", "DefaultSelected", "hidden"]);
        L.push(".Instance", "Attributes type=symbol name=" + q(p.symbol) + " selected=0 protected=0 x=" + p.x + " y=" + p.y + " orient=N0 ", ...own.sort(byName).map(r => propLine(...r)+bankAttr(p.symbol,r[0])), ".EndInstance"); }
      const style = (n, v) => "Property name=" + q(n) + " value=" + q(v) + " autopos=1 normal=Bottom rotated=Bottom visible=0 font=User4 order=-1";
      for (const [a, b] of this.pieces()) { const at = "x1=" + a[0] + " y1=" + a[1] + " x2=" + b[0] + " y2=" + b[1];
        L.push("Wire " + at, ".Wire", "Attributes " + at + " ", style("StyleNormal", "DefaultWire"), style("StyleSelected", "DefaultSelected"), ".EndWire"); }
      if (/[^\x09\x0a\x20-\x7e]/.test(this.f11)) err("only plain ASCII in the simulator text");
      const xs = this.parts.map(p => p.x).concat(this.wires.flat().map(p => p[0])), ys = this.parts.map(p => p.y).concat(this.wires.flat().map(p => p[1]));
      L.push("Text value=" + q(this.f11), 'SimulatorMode value="Simplis"', "View x=" + (Math.min(...xs) - 5*GRID) + " y=" + (Math.min(...ys) - 5*GRID) + " zoom=9 snapgrid=" + GRID, ".EndSchematic", ".EndComponent");
      return L.join("\r\n");
    }
  }

  // ---------------------------------------------------------------- reading a sheet back
  /* The netlist that the rules of the file format make of a sheet: { lines, parts: [{ref, symbol, nets, props}], f11, faults }. A net bears the name
     that a flag gives it, or "#" and a number. faults: pins that meet nothing, nets with two names, lines that the rules do not know. */
  function read(text) {
    const ATTR = /(\w+)=("(?:[^"\\]|\\.)*"|[^\s"]+)/g, kv = s => { const d = {}; for (const m of s.matchAll(ATTR)) d[m[1]] = m[2][0] === '"' ? unq(m[2].slice(1, -1)) : m[2]; return d; };
    const L = text.split("\r\n"), syms = {}, insts = [], wires = [], faults = []; let cur = null, kind = "", f11 = "";
    if (L[0] !== "SIMetrixFile type=schematic format=1.0 revision=8") faults.push("the first line");
    for (const l of L.slice(1)) {
      if (l === ".Symbol") { cur = { pins: [], props: {} }; kind = "sym"; } else if (l === ".EndSymbol") { syms[cur.name] = cur; kind = ""; }
      else if (l === ".Instance") { cur = { props: {} }; kind = "inst"; } else if (l === ".EndInstance") { insts.push(cur); kind = ""; }
      else if (l === ".Wire") { cur = {}; kind = "wire"; } else if (l === ".EndWire") { wires.push(cur.at); kind = ""; }
      else if (kind) { const w = l.split(" ", 1)[0], d = kv(l.slice(w.length));
        if (w === "Attributes") { if (kind === "sym") cur.name = d.name; else if (kind === "inst") { if (d.orient !== "N0") faults.push("a turned part"); cur.symbol = d.name; cur.x = Number(d.x); cur.y = Number(d.y); } else cur.at = [[Number(d.x1), Number(d.y1)], [Number(d.x2), Number(d.y2)]]; }
        else if (w === "Pin") cur.pins.push([d.name, Number(d.order), Number(d.x), Number(d.y)]);
        else if (w === "Property") { if (kind !== "wire") cur.props[d.name] = { value: d.value, locked: d.protected === "1" }; }
        else if (!(kind === "sym" && (w === "Segment" || w === "Arc"))) faults.push("a line that the reader does not know: " + l.slice(0, 40)); }
      else if (l.startsWith("Text ")) f11 = kv(l.slice(4)).value;
    }
    const U = new Map(), root = k => { while (U.has(k) && U.get(k) !== k) k = U.get(k); return k; }, join = (a, b) => { a = root(a); b = root(b); if (!U.has(a)) U.set(a, a); if (!U.has(b)) U.set(b, b); if (a !== b) U.set(a, b); }, pt = p => p[0] + "," + p[1];
    const ends = new Set(), touched = new Map();
    for (const [a, b] of wires) { join(pt(a), pt(b)); ends.add(pt(a)); ends.add(pt(b)); if (a[0] !== b[0] && a[1] !== b[1]) faults.push("a slanted wire"); }
    const P1 = [];                                 // every pin: [instance, order, point]
    for (const i of insts) { const S = syms[i.symbol]; if (!S) { faults.push("an instance of a symbol that the file does not hold: " + i.symbol); continue; }
      i.all = {}; for (const k in S.props) i.all[k] = S.props[k].value; for (const k in i.props) i.all[k] = i.props[k].value;
      for (const [, order, x, y] of S.pins) { const p = pt([i.x + x, i.y + y]); join(p, p); P1.push([i, order, p]); touched.set(p, (touched.get(p) || 0) + 1); } }
    for (const [i, , p] of P1) if ("netname" in i.all) join(p, "name:" + i.all.VALUE);
    for (const [i, order, p] of P1) if (!ends.has(p) && touched.get(p) < 2) faults.push("a pin that meets nothing: " + (i.all.REF || i.symbol) + ", pin " + order);
    const columns=new Map(),rows=new Map();
    for(const p of touched.keys()){
      const [x,y]=p.split(",").map(Number);
      (columns.get(x)||columns.set(x,[]).get(x)).push(y);
      (rows.get(y)||rows.set(y,[]).get(y)).push(x);
    }
    for(const [a,b] of wires){
      const k=a[0]===b[0]?0:1;
      for(const z of (k?rows:columns).get(a[k])||[])if(z>a[1-k]&&z<b[1-k])faults.push("A pin is inside a wire at "+(k?[z,a[1]]:[a[0],z]));
    }
    const names = new Map(), given = new Map(); for (const k of U.keys()) if (k.startsWith("name:")) { const r = root(k); if (given.has(r) && given.get(r) !== k.slice(5)) faults.push("two names on one net: " + given.get(r) + " and " + k.slice(5)); given.set(r, k.slice(5)); }
    const net = p => { const r = root(p); if (given.has(r)) return given.get(r); if (!names.has(r)) names.set(r, "#" + (names.size + 1)); return names.get(r); };
    const parts = [], lines = [], probes = [];
    for (const i of insts) { const S = syms[i.symbol]; if (!S || "netname" in i.all) continue;
      const nets = S.pins.slice().sort((a, b) => a[1] - b[1]).map(([, , x, y]) => net(pt([i.x + x, i.y + y]))), a = i.all, model = a.MODEL || "", ref = a.REF;
      if(i.symbol.startsWith("nonindTx_")){checkTx(i,S,nets,a,ref,parts,lines,faults);continue;}
      if(/^cccs_3(?:_inline)?(?:_flip)?$/.test(i.symbol)){
        // Expand the verified template, retaining the original current-reader
        // name only for comparison to the primitive netlist.
        const sensor=a.STUDIO_READER;
        if(i.symbol==="cccs_3"){
          // Do not validate the library origin against the exporter itself.
          const canonical={P:[1,240,120],N:[2,240,360],CP:[3,-120,120],CN:[4,-120,360]};
          if(S.pins.some(([name,order,x,y])=>canonical[name]?.join(",")!==[order,x,y].join(",")))
            faults.push("Native cccs_3 pin coordinate mismatch for "+ref);
        }
        if(model!=="X"||a.TYPE!=="F"||a.SIMPLIS_TEMPLATE!==cccsDeck||!/^V_S_/.test(sensor)||
           !/^F_CS_/.test(ref)||!Number.isFinite(value(a.VALUE))||nets.length!==4||
           S.pins.slice().sort((u,v)=>u[1]-v[1]).map(p=>p[0]+p[1]).join(" ")!=="P1 N2 CP3 CN4")
          faults.push("Invalid current amplifier "+ref);
        lines.push([sensor,nets[2],nets[3],"DC","0"].join(" "),[ref,nets[0],nets[1],sensor,a.VALUE].join(" "));
        parts.push({ref,symbol:i.symbol,nets,props:a,x:i.x,y:i.y});continue;
      }
      if (i.symbol === "Bode_Probe2") {
        if (a.CLASS !== "PROBE" || a.ProbeType !== "Bode" || nets.length !== 2) faults.push("Invalid Bode probe " + ref);
        probes.push({ref, symbol:i.symbol, nets, props:a, x:i.x, y:i.y}); continue;
      }
      const full = !model || (model.length === 1 && ref.toUpperCase().startsWith(model.toUpperCase())) ? ref : model + "$" + ref;
      const line = a.SIMPLIS_TEMPLATE.replace(/<ref>/gi, full).replace(/<nodelist>/gi, nets.join(" ")).replace(/<node\[(\d+)\]>/gi, (m, k) => nets[k - 1]).replace(/%(\w+)%/g, (m, k) => k in a ? a[k] : (faults.push("a template names the property " + k + ", which " + ref + " lacks"), ""));
      if (/[<>]/.test(line)) faults.push("a template with a keyword that the reader does not know: " + line);
      parts.push({ ref, symbol: i.symbol, nets, props: a, x: i.x, y: i.y }); lines.push(line.replace(/\s+/g, " ").trim()); }
    return { lines, parts, probes, f11, faults, syms, insts, wires };
  }

  // ---------------------------------------------------------------- the netlist as a list of devices
  /* A number of a netlist ("2.2e-7", "220n", "1Meg") as a number, and a number in the short form that reads best on a sheet, if that form is exact. */
  const SUF = { f: 1e-15, p: 1e-12, n: 1e-9, u: 1e-6, m: 1e-3, k: 1e3, meg: 1e6, g: 1e9 };
  const value = t => { const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[fpnumkg])?$/i.exec(String(t)); return m ? Number(m[1])*(m[2] ? SUF[m[2].toLowerCase()] : 1) : NaN; };
  const short = t => { const x = value(t); if (!isFinite(x) || x === 0) return t;
    for (const [suf, k] of [["Meg", 1e6], ["k", 1e3], ["", 1], ["m", 1e-3], ["u", 1e-6], ["n", 1e-9], ["p", 1e-12], ["f", 1e-15]]) { const m = Math.abs(x)/k; if (m >= 1 && m < 1000) { const s = String(Number((x/k).toPrecision(6))) + suf; return s.length <= String(t).length && Math.abs(value(s) - x) <= 1e-12*Math.abs(x) ? s : t; } }
    return t; };
  /* The text of a netlist of js/simplis.js as devices: { devs: [{id, kind, nodes, rest, sec, ...}], models, stmts, secs }. Nodes bear the names of
     the node map, in capitals; a node without a name is "N" and its number. sec: the heading under which the line stands. */
  function devices(text, subs) {
    const lines = text.replace(/\r/g, "").replace(/\n\+ /g, " ").split("\n"), name = new Map([["0", "0"]]), models = new Map(), devs = [], stmts = [], secs = []; let sec = "", sub = "";
    for (const l of lines) { const m = /^\.NODE_MAP (\S+) (\d+)$/.exec(l); if (m) name.set(m[2], m[1]); const k = /^\.MODEL (\S+) (\S+) ?(.*)$/.exec(l); if (k) models.set(k[1], { type: k[2], body: k[2] + " " + k[3] }); }
    const txNames=new Map(lines.filter(l=>l.startsWith("* CS_TX ")).map(l=>{const w=l.split(" ");return [w[2],w.slice(3)];}));
    const nn = t => /^\d+$/.test(t) ? name.get(t) || "N" + t : err("a node that is no number: " + t);
    for (const l of lines) {
      if (!l) continue;
      if (l[0] === "*") { const m = /^\* -{20,} (.*)$/.exec(l), c = /^\* (comparator \d+|U\d+)\b/.exec(l); if (m) { sec = m[1]; sub = ""; const next = lines[lines.indexOf(l) + 1] || ""; if (l.length >= 95 && /^\* [a-z]/.test(next) && !/^\* (comparator \d+|U\d+\b|-{20,})/.test(next)) sec += " " + next.slice(2); } else if (c) sub = c[1]; else continue; const t = sub ? sec + ", " + sub : sec; if (!secs.includes(t)) secs.push(t); continue; }
      if (l[0] === ".") { if (!/^\.(MODEL|NODE_MAP|END$)/.test(l)) stmts.push(l); continue; }
      const w = l.split(" "), id = w[0], d = { id, sec: sub ? sec + ", " + sub : sec }; let k;
      if (/^[RCL]_/.test(id)) { d.kind = { R: "res", C: "cap", L: "ind" }[id[0]]; k = 2; d.value = w[3]; const ic = w.slice(4).join(" "); if (id[0] !== "R") { if (!/^IC=\S+$/.test(ic)) err("a capacitor or inductor without its start value: " + l); d.ic = ic.slice(3); } else if (ic) err("more on the line of a resistor than its value: " + l); }
      else if (/^[VI]_/.test(id)) { k = 2; d.value = w.slice(3).join(" "); d.kind = id[0] === "I" ? "isrc" : /^V_S_/.test(id) && d.value === "DC 0" ? "amm" : "vsrc"; }
      else if (/^[EG]_/.test(id)) { d.kind = id[0] === "E" ? "vcvs" : "vccs"; k = 4; d.value = w.slice(5).join(" "); }
      else if (/^F_/.test(id)) { d.kind = "cccs"; k = 2; d.value = w.slice(3).join(" "); }
      else if (/^S_/.test(id)) { d.kind = "sw"; k = 3; if (w[4] !== "0") err("a switch whose control is not counted from ground: " + l); d.value = w.slice(5).join(" "); }
      else if (/^!T\$TX[12]$/.test(id)){
        const n=Number(w[1].split("=")[1]),labels=txNames.get(id.slice(3));
        if(!labels||labels.length!==n||w.length!==2+3*n)err("Missing transformer winding map for "+id);
        d.kind="transformer";d.nodes=[];d.turns=[];d.labels=labels;d.np=labels.filter(k=>/^(WP[AB]?|WR|WCT)$/.test(k)).length;
        for(let i=0;i<n;i++){
          const t=w[4+3*i].split("=");if(t[0]!=="N"+(i+1)||!(Number(t[1])>0))err("Invalid transformer turns");
          d.turns.push(Number(t[1]));d.nodes.push(nn(w[2+3*i]),nn(w[3+3*i]));
        }
        devs.push(d);continue;
      }
      else if (/^!R_/.test(id)) { d.kind = "dio"; k = 2; d.value = w.slice(3).join(" "); }
      else if (/^!D_/.test(id)) { const j = w.findIndex(t => models.has(t)); if (j < 0) err("a gate without a model: " + l); const T = models.get(w[j]).type, g = /^(AND|OR)(\d)$/.exec(T), nodes = w.slice(1, j);
        d.value = w.slice(j).join(" "); d.kind = "gate"; d.gate = T === "COMP" ? "comp" : T === "SRFF" ? "srff" : g ? g[1].toLowerCase() : err("a gate of an unknown kind: " + T); d.n = g ? Number(g[2]) : 0;
        const no = d.gate === "srff" ? 2 : 1; if (nodes[no] !== "0") err("a gate whose reference is not ground: " + l); d.nodes = nodes.slice(0, no).concat(nodes.slice(no + 1)).map(nn); devs.push(d); continue; }
      else if (/^X_/.test(id)&&w[3]==="MULTI_LEVEL_CAP_QTY") {
        d.kind="bank";d.nodes=w.slice(1,3).map(nn);d.fields=Object.fromEntries(w.slice(5).map(s=>s.replace(/'/g,"").split("=")));devs.push(d);continue;
      }
      else if (/^X_/.test(id)) { const j = w.findIndex((t, i) => i > 0 && subs && subs[t]); if (j < 0) err("a subcircuit that is not known: " + l); d.kind = "chip"; d.sub = w[j]; d.value = w.slice(j).join(" "); d.nodes = w.slice(1, j).map(nn); if (d.nodes.length !== subs[d.sub].pins.length) err("the call of " + d.sub + " has " + d.nodes.length + " nodes, the model " + subs[d.sub].pins.length); devs.push(d); continue; }
      else err("a line that the schematic writer does not know: " + l);
      d.nodes = w.slice(1, 1 + k + (d.kind === "vcvs" || d.kind === "vccs" ? 0 : 0)).map(nn); devs.push(d);
    }
    /* What was added for the circuit rules stands with the part that it serves: the resistor in series with a capacitor in that capacitor's section,
       the resistor that holds a bare node with the first part at that node. */
    for (const d of devs) if (/^for the circuit rules/.test(d.sec) && d.kind === "res") { const o = devs.find(e => e !== d && !/^for the circuit rules/.test(e.sec) && e.nodes.some(n => n !== "0" && d.nodes.includes(n) && /^N\d+$/.test(n))) || devs.find(e => e !== d && !/^for the circuit rules/.test(e.sec) && e.nodes.some(n => n !== "0" && d.nodes.includes(n))); if (o) d.sec = o.sec; }
    return { devs, models, stmts, secs: secs.filter(t => devs.some(d => d.sec === t)) };
  }

  // ---------------------------------------------------------------- the plan of the sheet
  const MAIN = new Set(["res", "cap", "ind", "vsrc", "isrc", "amm", "dio", "sw", "vcvs", "vccs", "cccs"]), SIDES = { sw: 1, vcvs: 2, vccs: 2 };
  /* Chains of parts in series, rows of chains, and what hangs on the nodes of a row. A node inside a chain is one at which exactly two parts of one
     section meet and nothing else. */
  function plan(devs, secs) {
    const inc = new Map(), add = (n, d, role) => (inc.get(n) || inc.set(n, []).get(n)).push({ d, role });
    for (const d of devs) { if (MAIN.has(d.kind)) { add(d.nodes[0], d, 0); add(d.nodes[1], d, 1); d.nodes.slice(2).forEach(n => add(n, d, "s")); } else d.nodes.forEach(n => add(n, d, "g")); }
    const named = new Set(); for (const d of devs) if (d.kind === "vsrc" && /^AC /.test(d.value)) d.nodes.forEach(n => named.add(n));          // the two ends of the source that cuts the loop are read by name
    const inner = n => { const a = inc.get(n); return n !== "0" && !named.has(n) && a.length === 2 && a[0].role !== "s" && a[0].role !== "g" && a[1].role !== "s" && a[1].role !== "g" && a[0].d !== a[1].d && a[0].d.sec === a[1].d.sec; };
    const chains = [], done = new Set();
    for (const d of devs) { if (!MAIN.has(d.kind) || done.has(d)) continue;
      const c = [{ d, rev: false }]; done.add(d); let n1 = d.nodes[0], n2 = d.nodes[1];
      const grow = (n, atEnd) => { for (;;) { if (!inner(n)) return n; const o = inc.get(n).find(q => !done.has(q.d)); if (!o) return n; done.add(o.d); const far = o.d.nodes[1 - o.role];
          if (atEnd) c.push({ d: o.d, rev: o.role === 1 }); else c.unshift({ d: o.d, rev: o.role === 0 }); n = far; } };
      n2 = grow(n2, true); n1 = grow(n1, false); chains.push({ c, n1, n2, sec: d.sec });
    }
    const flip = ch => ({ c: ch.c.slice().reverse().map(e => ({ d: e.d, rev: !e.rev })), j: ch.j ? ch.j.slice().reverse() : null, n1: ch.n2, n2: ch.n1, sec: ch.sec });
    /* Two chains that meet at a node which nothing else shares with them but pins of gates, models and controls become one chain with a tap: the
       node keeps its name as a flag between the two. Not if the chain would then begin and end at the same node, and not twice in one chain.
       j: the tap behind every part. */
    const kindAt = (ch, n) => (ch.n2 === n ? ch.c[ch.c.length - 1] : ch.c[0]).d.kind;
    for (const alike of [true, false]) for (let again = true; again;) { again = false;       // first where two parts of one kind meet (a divider), then the others
      for (const [n, at] of inc) { if (n === "0" || at.filter(q => q.role === 0 || q.role === 1).length !== 2) continue;
        const two2 = chains.filter(ch => ch.n1 === n || ch.n2 === n); if (two2.length !== 2 || two2[0].sec !== two2[1].sec || two2.some(ch => ch.n1 === ch.n2)) continue;
        if (alike && kindAt(two2[0], n) !== kindAt(two2[1], n)) continue;
        const A = two2[0].n2 === n ? two2[0] : flip(two2[0]), B = two2[1].n1 === n ? two2[1] : flip(two2[1]); if (A.n1 === B.n2 || two2.some(ch => ch.j && ch.j.some(Boolean))) continue;       // (one tap in a chain, no more: longer ones read badly)
        const blank = ch => ch.j || ch.c.slice(1).map(() => null), M = { c: A.c.concat(B.c), j: blank(A).concat([n], blank(B)), n1: A.n1, n2: B.n2, sec: A.sec };
        chains.splice(chains.indexOf(two2[0]), 1, M); chains.splice(chains.indexOf(two2[1]), 1); again = true; break; } }
    const units = [], touch = new Map(), tick = n => touch.set(n, (touch.get(n) || 0) + 1);
    for (const sec of secs) {
      const mine = chains.filter(ch => ch.sec === sec), shunt = [], series = [];
      for (const ch of mine) { if (ch.n1 === "0" && ch.n2 === "0") err("a chain of parts that begins and ends at ground: " + ch.c.map(e => e.d.id).join(", ")); if (ch.n1 === ch.n2) err("a chain of parts that closes on itself: " + ch.c.map(e => e.d.id).join(", ")); if (ch.n2 === "0") shunt.push(ch); else if (ch.n1 === "0") shunt.push(flip(ch)); else series.push(ch); }
      // chains between the same two nodes: the first is on the row, the others stand above it (or get a row of their own, if they have control pins)
      const first = new Map(), over = [], own = [];
      for (const ch of series) { const key = [ch.n1, ch.n2].sort().join("|"); if (!first.has(key)) first.set(key, ch); else if (ch.c.some(e => SIDES[e.d.kind])) own.push(ch); else over.push(ch); }
      const edges = [...first.values()], deg = new Map(); for (const ch of edges) for (const n of [ch.n1, ch.n2]) deg.set(n, (deg.get(n) || 0) + 1);
      const used = new Set(), rows = [];
      const walk = start => { for (;;) { const ch0 = edges.find(ch => !used.has(ch) && (ch.n1 === start || ch.n2 === start)); if (!ch0) return; const row = { pts: [start], chains: [] }; let n = start, ch = ch0;
          for (;;) { used.add(ch); const o = ch.n1 === n ? ch : flip(ch); row.chains.push(o); n = o.n2; row.pts.push(n); if (deg.get(n) !== 2 || n === start) break; ch = edges.find(e => !used.has(e) && (e.n1 === n || e.n2 === n)); if (!ch) break; }
          rows.push(row); } };
      const order = []; for (const ch of edges) for (const n of [ch.n1, ch.n2]) if (!order.includes(n)) order.push(n);
      for (const n of order) if (deg.get(n) !== 2) walk(n);
      for (const n of order) walk(n);              // what is left closes on itself
      /* A row runs away from the source: from the node at which a voltage source of this section stands against ground. */
      const src = shunt.filter(ch => ch.c.some(e => e.d.kind === "vsrc")).map(ch => ch.n1), dist = new Map(src.map(n => [n, 0])); let grown = src.length > 0;
      while (grown) { grown = false; for (const ch of edges) for (const [a, b] of [[ch.n1, ch.n2], [ch.n2, ch.n1]]) if (dist.has(a) && !dist.has(b)) { dist.set(b, dist.get(a) + 1); grown = true; } }
      for (const row of rows) { const a = dist.get(row.pts[0]), b = dist.get(row.pts[row.pts.length - 1]); if (a !== undefined && b !== undefined && a > b) { row.pts.reverse(); row.chains = row.chains.reverse().map(flip); } }
      for (const ch of own) rows.push({ pts: [ch.n1, ch.n2], chains: [ch] });
      for (const row of rows) { row.over = []; row.hang = row.pts.map(() => []); }
      for (const ch of over) { let put = false; for (const row of rows) { for (let i = 0; i < row.chains.length && !put; i++) { const m = row.chains[i]; if (m.n1 === ch.n1 && m.n2 === ch.n2) { row.over.push([i, ch]); put = true; } else if (m.n1 === ch.n2 && m.n2 === ch.n1) { row.over.push([i, flip(ch)]); put = true; } } if (put) break; } if (!put) rows.push({ pts: [ch.n1, ch.n2], chains: [ch], over: [], hang: [[], []] }); }
      for (const ch of shunt) { let row = rows.find(r => r.pts.includes(ch.n1)); if (!row) { row = { pts: [ch.n1], chains: [], over: [], hang: [[]] }; rows.push(row); } row.hang[row.pts.indexOf(ch.n1)].push(ch); }
      for (const row of rows) { row.type = "row"; row.sec = sec; row.pts.forEach(tick); units.push(row); }
      for (const d of devs) if (d.sec === sec && !MAIN.has(d.kind)) units.push({ type: d.kind, sec, d });
    }
    for (const d of devs) { if (MAIN.has(d.kind)) d.nodes.slice(2).forEach(tick); else d.nodes.forEach(tick); }
    return { units, touch, chains };
  }

  // ---------------------------------------------------------------- drawing
  /* What a part shows: its reference, its value in short, and what stays hidden in its properties. */
  function shown(d) {
    const ref = d.id[0] === "!" ? (d.kind === "dio" ? "PWL_" + d.id.slice(3) : d.id.slice(1)) : d.id, set = { REF: ref, VALUE: d.value }, place = {}, v = d.value;
    if (d.kind === "res" || d.kind === "cap" || d.kind === "ind") { set.VALUE = short(v); if (d.ic !== undefined) set.IC = d.ic; }
    else if (d.kind === "vcvs" || d.kind === "vccs") set.VALUE = short(v);
    else if (d.kind === "vsrc" || d.kind === "isrc") { if (v.length > 14) { const f = /FREQ=(\S+)/.exec(v), dl = /DELAY=(\S+)/.exec(v), dc = /^DC (\S+)$/.exec(v);
        set.LABEL = dc ? "DC " + Number(value(dc[1]).toPrecision(4)) : v.split(" ")[0] + (f ? " " + short(f[1]) : "") + (dl && value(dl[1]) ? " +" + short(String(Number(value(dl[1]).toPrecision(4)))) : ""); place.VALUE = "hidden"; } }
    else if (d.kind === "amm" || d.kind === "sw" || d.kind === "dio" || d.kind === "gate") place.VALUE = "hidden";
    const texts = [ref].concat(set.LABEL ? [set.LABEL] : place.VALUE === "hidden" ? [] : [set.VALUE]);
    return { set, place, texts, wide: Math.max(...texts.map(tw)) };
  }
  const pub = n => !/^(N\d+|M_|RC_|R_)/.test(n);
  /* A piece of the drawing with its own origin: parts, wires, flags, and the boxes that its drawings and texts take. */
  class Cell {
    constructor() { this.ops = []; this.boxes = []; this.box = [0, 0, 0, 0]; }
    ext(kind, who, l, t, r, b) { this.boxes.push({ kind, who, box: [l, t, r, b] }); const B = this.box; B[0] = Math.min(B[0], l); B[1] = Math.min(B[1], t); B[2] = Math.max(B[2], r); B[3] = Math.max(B[3], b); }
    part(sym, x, y, d) {
      const S = SYM[sym], q = shown(d), place = Object.assign({}, q.place); if (q.set.LABEL) place.LABEL = S.props.find(p => p[0] === "VALUE")[2];
      this.ops.push(["add", sym, x, y, q.set, place]); this.ext("body", q.set.REF, x + S.box[0], y + S.box[1], x + S.box[2], y + S.box[3]);
      const at = k => { const m = /^at:(-?\d+):(-?\d+)$/.exec(S.props.find(p => p[0] === k)[2]); return [Number(m[1]), Number(m[2])]; };
      q.texts.forEach((t, i) => { const [dx, dy] = at(i ? "VALUE" : "REF"); this.ext("text", q.set.REF, x + dx, y + dy - 90, x + dx + tw(t), y + dy + 20); });
      return S;
    }
    wire(...pts) { this.ops.push(["wire"].concat(pts)); for (let i = 1; i < pts.length; i++) this.ext("wire", "", Math.min(pts[i - 1][0], pts[i][0]), Math.min(pts[i - 1][1], pts[i][1]), Math.max(pts[i - 1][0], pts[i][0]), Math.max(pts[i - 1][1], pts[i][1])); }
    flag(name, x, y, left) { this.ops.push(["net", name, x, y, !!left]); if (left) { this.ext("body", "", x - 180, y - 48, x, y + 48); this.ext("text", name, x - 225 - tw(name), y - 60, x - 195, y + 50); } else { this.ext("body", "", x, y - 48, x + 180, y + 48); this.ext("text", name, x + 195, y - 60, x + 225 + tw(name), y + 50); } }
    gnd(x, y) { this.ops.push(["gnd", x, y]); this.ext("body", "", x - 84, y, x + 84, y + 180); }
  }
  /* A row: its nodes on a level line, the chains between them, what hangs on the nodes, and the chains that stand above others. */
  function drawRow(row, touch) {
    const C = new Cell(), last = row.pts.length - 1, need = n => pub(n) || touch.get(n) > 1; let x = 0, line = 0;
    const sides = (S, x0, y0, d, lies) => S.pins.slice(2).forEach(([, order, px, py], j, all) => { const n = d.nodes[order - 1];
      if (lies) { const yy = all.length === 1 ? 480 : px === Math.min(...all.map(a => a[2])) ? 720 : 480; C.wire([x0 + px, y0 + py], [x0 + px, y0 + yy]); if (n === "0") C.gnd(x0 + px, y0 + yy); else C.flag(n, x0 + px, y0 + yy, false); }
      else { C.wire([x0 + px, y0 + py], [x0 + px - 120, y0 + py]); if (n === "0") C.gnd(x0 + px - 120, y0 + py); else C.flag(n, x0 + px - 120, y0 + py, true); } });
    const taps = ch => (ch.j || []).filter(Boolean), tapW = t => up(225 + tw(t) + 180 + 60);
    const hangW = ch => { const side = ch.c.filter(e => SIDES[e.d.kind]).flatMap(e => e.d.nodes.slice(2)); return [Math.max(side.length ? 360 + 225 + Math.max(...side.map(tw)) + 60 : 180, ...taps(ch).map(t => 120 + 225 + tw(t) + 60)), Math.max(...ch.c.map(e => TWO[e.d.kind].h + 36 + shown(e.d).wide)) + 120]; };
    const lieW = e => { const side = e.d.nodes.slice(2); return up(Math.max(LEN, shown(e.d).wide, side.length ? 360 + 225 + Math.max(...side.map(tw)) : 0) + 120); };
    const lenOf = ch => ch.c.reduce((sum, e, i) => sum + lieW(e) + (ch.j && ch.j[i] ? tapW(ch.j[i]) : 0), 0);
    /* a chain that lies: its parts from x0 on at the height y; a tap stands behind its part, below the chain or (above another chain) above it. Gives where it ends. */
    const lay = (ch, x0, y, above) => { let xe = x0; ch.c.forEach((e, i) => { const S = C.part(two(e.d.kind, e.rev ? "W" : "E"), xe, y, e.d), w = lieW(e), t = ch.j && ch.j[i]; if (!above) sides(S, xe, y, e.d, true);
      C.wire([xe + LEN, y], [xe + w, y]); xe += w; if (t) { const yy = y + (above ? -240 : 240); C.wire([xe, y], [xe, yy]); C.flag(t, xe, yy, false); C.wire([xe, y], [xe + tapW(t), y]); xe += tapW(t); } }); return xe; };
    row.pts.forEach((n, i) => {
      const items = row.hang[i].map(ch => ({ ch })); if (need(n) && i > 0 && i < last) items.unshift({ flag: n });
      if (need(n) && i === 0) C.flag(n, 0, 0, true);
      for (const it of items) {
        const [lw, rw] = it.flag ? [180, 225 + tw(it.flag) + 180] : hangW(it.ch), xi = up(x + lw); let y = 240;
        C.wire([xi, 0], [xi, 240]);
        if (it.flag) C.flag(it.flag, xi, 240, false);
        else { it.ch.c.forEach((e, i2) => { const sym = two(e.d.kind, e.rev ? "N" : "S"), S = C.part(sym, xi, y, e.d), t = it.ch.j && it.ch.j[i2]; sides(S, xi, y, e.d, false); y += LEN;
            if (t) { C.wire([xi, y], [xi, y + 120], [xi - 120, y + 120]); C.flag(t, xi - 120, y + 120, true); C.wire([xi, y + 120], [xi, y + 240]); y += 240; } else { C.wire([xi, y], [xi, y + 120]); y += 120; } }); C.gnd(xi, y); }
        x = xi + rw; it.x = xi;
      }
      const reach = items.length ? items[items.length - 1].x : line;
      if (i < last) {
        const ch = row.chains[i], over = row.over.filter(o => o[0] === i).map(o => o[1]), xs = up(Math.max(x, reach)) + 240, xa = xs - 120;
        C.wire([line, 0], [xs, 0]); line = xs;
        const xe = lay(ch, xs, 0, false), span = Math.max(xe, ...over.map(o => xs + lenOf(o))); let yo = 0, tapped = false, lift = ch.c.some(e => SIDES[e.d.kind]) ? 120 : 0;       // (a part with control pins bears both its texts above it: the first chain above stands higher)
        for (const o of over) { const y = yo - 480 - (tapped ? 240 : 0) - lift; C.wire([xa, yo], [xa, y], [xs, y]); const xo = lay(o, xs, y, true); C.wire([xo, y], [span + 120, y], [span + 120, yo]); yo = y; tapped = taps(o).length > 0; lift = 0; }
        C.wire([xe, 0], [span + 240, 0]); line = span + 240; x = line;
      } else {
        if (last > 0 && need(n)) { const xf = up(Math.max(x, reach, line)) + (items.length ? 0 : 0); C.wire([line, 0], [Math.max(xf, line + 120), 0]); C.flag(n, Math.max(xf, line + 120), 0, false); }
        else if (reach > line) C.wire([line, 0], [reach, 0]);
      }
    });
    return C;
  }
  /* A logic part or the model of a chip: a flag with the name of its net at every pin. */
  function drawGate(d, subs) {
    const C = new Cell(), sym = d.kind === "chip" ? chip(d.sub, subs[d.sub]) : gate(d.gate, d.n), S = C.part(sym, 0, 0, d);
    for (const [, order, px, py] of S.pins) { const n = d.nodes[order - 1], left = px === 0, xf = px + (left ? -120 : 120); C.wire([px, py], [xf, py]); if (n === "0") C.gnd(xf, py); else C.flag(n, xf, py, left); }
    return C;
  }
  /* The simulator window: the analyses as the dialog of SIMetrix writes them, then the models. */
  function window11(D, more) {
    const st = k => D.stmts.find(t => t.toUpperCase().startsWith(k + " ")), opt = st(".OPTIONS"), pop = st(".POP"), ac = st(".AC"), tran = st(".TRAN"), L = [".simulator SIMPLIS"];
    if (ac) L.push(".ac " + ac.slice(4)); L.push(".print", "+ ALL", ".options");
    for (const t of (opt ? opt.split(" ").slice(1) : ["PSP_NPT=10001"]).concat(["SNAPSHOT_INTVL=0", "SNAPSHOT_NPT=11", "NEW_ANALYSIS", "MIN_AVG_TOPOLOGY_DUR=1a", "AVG_TOPOLOGY_DUR_MEASUREMENT_WINDOW=128"])) if (!L.includes("+ " + t)) L.push("+ " + t);
    if (pop) { L.push(".pop"); pop.split(" ").slice(1).forEach(t => L.push("+ " + t)); }
    if (tran) L.push(".tran " + tran.slice(6));
    L.push("", ".simulator DEFAULT", "* Converter Studio: the models that the parts of this sheet name");
    for (const [k, m] of D.models) L.push(".MODEL " + k + " " + m.body);
    for (const t of D.stmts) if (/^\.INCLUDE /i.test(t)) L.push(t);
    /* what the netlist says above its first line, for the reader of the sheet: comment lines, broken at 110 characters */
    for (const line of more || []) { const w = line.replace(/^\*\s?/, "").split(" "); let cur = "*"; for (const x of w) { if (cur.length + 1 + x.length > 110 && cur.length > 1) { L.push(cur); cur = "* " + x; } else cur += " " + x; } L.push(cur.trimEnd()); }
    return L.concat([""]).join("\n").replace(/\u00b5|\u03bc/g, "u").replace(/\u03a9/g, "Ohm").replace(/[\u2009\u202f\u00a0]/g, " ").replace(/\u2212/g, "-").replace(/\u00d7/g, "x").replace(/\u00b0/g, " deg").replace(/[^\x09\x0a\x20-\x7e]/g, "?");
  }
  /* The schematic of a netlist: { text, cells, sheet, devs, secs }. o.subs: the models that the netlist calls, { NAME: { pins, left, right } };
     o.wide: the width at which the cells of one section begin a new line; o.across: the width at which the sections begin a new band. Without
     o.across the sheet chooses it: at most 46000, and narrower where that brings the sheet clearly nearer to 1.8 times as wide as it is high,
     so that a small circuit is a page and not one long strip. */
  // SIMPLIS 8+ "Multi-Level Capacitor w/Quantity". The standalone .net stays primitive.
  // Only fold a closed two-terminal branch. No one may be sensing an internal node.
  const bankKeys = ["LEVEL","C","RLK","ESR","ESL","ESL_SHUNT","USEIC","IC","USE_QTY","QTY"];
  const bankParas = ["C","RLK","ESR","ESL","ESL_SHUNT"];
  const bankFields = bankKeys.concat(bankParas.map(k=>k+"_TOL"),bankParas.map(k=>k+"_DIST"));
  const bankTemplate = "<ref> <nodelist> %PARAM_MODEL_NAME% vars: " + bankFields.map(k=>k+"="+(k.endsWith("_DIST")?"'%"+k+"%'":"%"+k+"%")).join(" ");
  function bankSym() {
    const name="multi_level_cap_qty"; if(SYM[name])return name;
    const draw=[seg(0,0,0,96),seg(-95,96,95,96),seg(-95,144,95,144),seg(0,144,0,240),seg(32,45,80,45),seg(56,21,56,69),
      ...poly([[-130,52],[-130,4],[-108,33],[-86,4],[-86,52]]),seg(-68,4,-68,52),seg(-68,52,-37,52)];
    const pins=[["P",1,0,0],["N",2,0,240]];
    const lock=(k,v)=>[k,v,"hidden",{locked:true}];
    const props=[["MODEL","X","hidden"],["REF","X?","at:165:10"],lock("PARAM_MODEL_NAME","MULTI_LEVEL_CAP_QTY"),
      lock("SIMULATOR","DUAL"),lock("VALUESCRIPT","edit_multi_level_ind_or_cap"),lock("INIT_SCRIPT","ic_subckt 'IC_MAPPING;CAP=IC'"),
      ["SIMPLIS_TEMPLATE",bankTemplate,"hidden"],["TEMPLATE",bankTemplate.replace(" vars:", " <pinnames> vars:"),"hidden"],
      ...bankFields.map(k=>[k,k.endsWith("_DIST")?"None":({LEVEL:"2",C:"47u",RLK:"1e12",ESR:"3m",ESL:"500p",ESL_SHUNT:"0.314159",QTY:"1"}[k]||"0"),
        ({C:"at:165:120",QTY:"at:165:230",ESR:"at:165:340",ESL:"at:165:450"})[k]||"hidden"])];
    SYM[name]={draw,pins,props,kind:"bank",says:"Multi-Level Capacitor (Level 0-3 w/Quantity) (Version 8.0+)",box:boxOf(draw,pins)};
    return name;
  }
  function bankDeck(text) {
    const a=text.replace(/\r/g,"").replace(/\n\+ /g," ").split("\n"), idx=new Map(), qty=new Map(), nodes=new Map();
    for(const [i,l] of a.entries()){
      const w=l.split(" ");if(w[0]===".NODE_MAP")nodes.set(w[2],w[1]);
      if(l.startsWith("* CS_BANK "))qty.set(w[2],Number(w[3]));
      if(/^[RCL]_/.test(l))idx.set(w[0],{w,i});
    }
    const B=[],num=x=>{
      if(!x)return "0";
      const order=Math.min(3,Math.max(-5,Math.floor((Math.log10(Math.abs(x))+1e-10)/3)));
      return String(+(x/10**(3*order)).toPrecision(9))+["f","p","n","u","m","","k","Meg","G"][order+5];
    };
    for(const [id,c] of idx){
      if(!/^C_(VC\d*|VCF\d+|V2)$/.test(id))continue;
      const key=id.slice(2), r=idx.get("R_S_"+key), el=idx.get("L_I"+key), sh=idx.get("R_RS"+key);
      if((r?(r.w[1]!==c.w[2]||r.w[2]!=="0"):c.w[2]!=="0") || !!el!==!!sh)continue;
      if(el&&(el.w[2]!==c.w[1]||sh.w[1]!==el.w[1]||sh.w[2]!==c.w[1]))continue;
      const top=el?el.w[1]:c.w[1], rail=nodes.get(top);
      if(!["V1","OUT","OUT2"].includes(rail))continue;
      const group=[c,r,el,sh].filter(Boolean), internal=[r&&c.w[2],el&&c.w[1]].filter(Boolean);
      if(internal.some(n=>a.some((l,j)=>!group.some(d=>d.i===j)&&l&&!/^[*.]/.test(l)&&l.split(" ").slice(1,/^[EGS]_/.test(l)?5:/^(X_|!D_)/.test(l)?undefined:3).includes(n))))continue;
      const N=qty.get(key)||1;if(!Number.isSafeInteger(N)||N<1)err("Invalid output-capacitor quantity");
      const level=el?3:r?2:0;
      if(el&&!r)continue; // do not synthesize a nonzero ESR
      const props={LEVEL:level,C:num(value(c.w[3])/N),RLK:"1e12",ESR:r?num(value(r.w[3])*N):"0",ESL:el?num(value(el.w[3])*N):"0",ESL_SHUNT:sh?num(value(sh.w[3])*N):"1",USEIC:1,IC:c.w[4].slice(3),USE_QTY:1,QTY:N};
      const ref="X_"+(rail==="V1"?"CFILT":rail==="OUT2"?"CAUX":"COUT")+(B.filter(b=>b.rail===rail).length+1);
      const line=[ref,top,"0","MULTI_LEVEL_CAP_QTY","vars:",...bankFields.map(k=>k+"="+(k.endsWith("_DIST")?"'None'":k.endsWith("_TOL")?0:props[k]))].join(" ");
      for(const d of group)a[d.i]="";a[c.i]=line;B.push({rail,ref,props,el:!!el});
    }
    return {text:a.join("\n"),banks:B};
  }

  const bankAttr=(sym,k)=>sym==="multi_level_cap_qty"&&["QTY","ESR","ESL"].includes(k)?" displayName=1":"";
  // Power train. Coordinates in snap steps. Every branch follows the actual two-terminal
  // path (including its 0 V current readers), never a substitution based on a drawing.
  // Native SIMetrix nonindTx v3. Pin order is always dot first. The editor uses
  // signed turn arrays to choose the dots, SIMPLIS !T uses positive turn counts.
  function txSymbol(d,negative){
    const n=d.turns.length,p=d.np,m=n-p;
    const mask=negative.reduce((a,b,i)=>a+(b?(2<<i):0),0);
    const sym="nonindTx_"+p+"_"+m+"_v3"+(mask?"_"+mask:"");
    const ref=d.id.slice(3),w=d.turns.map((u,i)=>negative[i]?-u:u);
    const set={REF:ref,idealTxPrimaryRatios:"["+w.slice(0,p).join(", ")+"]",idealTxSecondaryRatios:"["+w.slice(p).join(", ")+"]",
      idealTxInd:"10u",idealTxKPP:"1",idealTxKPS:"1",idealTxKSS:"1",
      SIMPLIS_TEMPLATE:"!T$%ref% N_WIND="+n+d.turns.map((u,i)=>" <node["+(2*i+1)+"]> <node["+(2*i+2)+"]> N"+(i+1)+"="+u).join("")+";<t:INIT_COND>",
      TEMPLATE:"X$%ref% <nodelist> Nonind_Tx%ref% <pinnames> ;.subckt Nonind_Tx%ref% <pinlist> ;"+d.turns.map((v,i)=>{
        const k=i+1,u=String(v);return "F"+k+" 0 n1 E"+k+" "+u+";E"+k+" "+k+"0 "+k+"1 n1 0 "+u+";";}).join("")+".ends ;"};
    if(!SYM[sym]){
      const draw=[],pins=[],height=600+720*(Math.max(p,m)-1);
      const lock=(k,v)=>[k,v,"hidden",{locked:true}],props=[
        lock("version","3"),lock("numPrimaries",String(p)),lock("numSecondaries",String(m)),lock("INIT_SCRIPT","ic_generic"),
        lock("SIMULATOR","DUAL"),lock("VALUESCRIPT","edit_nonind_tx"),
        ...Object.keys(set).map(k=>[k,k==="REF"?"TX?":"","hidden"])];
      for(const x of [90,150])draw.push(seg(x,0,x,height));
      for(let i=0;i<n;i++){
        const left=i<p,side=left?1:-1,k=left?i:i-p,x=left?0:240,y=k*720,rev=negative[i],id=String(i+1);
        const a=(left?"P":"S")+(k+1);props.push(lock(a+"Label",a));
        pins.push([id+"0",i*2+1,x,y+(rev?600:0)],[id+"1",i*2+2,x,y+(rev?0:600)]);
        draw.push(seg(x,y,x,y+120),seg(x,y+480,x,y+600),cir(x-120*side,y+(rev?480:120),24));
        for(let j=0;j<3;j++){
          const pts=Array.from({length:11},(_,t)=>[x+Math.round(side*60*Math.sin(t*Math.PI/10)),y+180+j*120-Math.round(60*Math.cos(t*Math.PI/10))]);draw.push(...poly(pts));
        }
      }
      SYM[sym]={kind:"transformer",draw,pins,props,says:"Ideal DC Transformer",box:boxOf(draw,pins)};
    }
    return {sym,set};
  }
  function checkTx(i,S,nets,a,ref,parts,lines,faults) {
    const p=+a.numPrimaries,m=+a.numSecondaries,k=p+m, fail=s=>faults.push(ref+" transformer "+s);
    if(a.VALUESCRIPT!=="edit_nonind_tx"||a.SIMULATOR!=="DUAL"||k*2!==nets.length||![1,2].includes(p)||![1,2].includes(m)){fail("invalid native device metadata");return;}
    let turns;
    try{const left=JSON.parse(a.idealTxPrimaryRatios),right=JSON.parse(a.idealTxSecondaryRatios);
      if(left.length!==p||right.length!==m)throw Error();turns=left.concat(right);
    }catch(e){fail("invalid signed turn vector");return;}
    if(turns.some(v=>!Number.isFinite(v)||!v)){fail("invalid turns");return;}
    const expected=txSymbol({id:"!T$"+ref,turns:turns.map(Math.abs),np:p},turns.map(x=>x<0));
    if(i.symbol!==expected.sym||a.SIMPLIS_TEMPLATE!==expected.set.SIMPLIS_TEMPLATE)fail("inconsistent winding order, ratio or orientation");
    for(const [n,o,x,y] of S.pins){
      const pin=SYM[expected.sym].pins.find(q=>q[1]===o);
      if(!pin||pin[0]!==n||pin[2]!==x||pin[3]!==y)fail("pin position or dot on "+n);
    }
    const line=a.SIMPLIS_TEMPLATE.replace(/;<t:INIT_COND>$/i,"").replace(/%ref%/ig,ref).replace(/<node\[(\d+)\]>/ig,(v,n)=>nets[n-1]);
    lines.push(line);parts.push({ref,symbol:i.symbol,nets,props:a,x:i.x,y:i.y});
  }
  function powerLayout(D,o) {
    const list=D.devs.filter(d=>d.sec==="power stage"||d.id==="I_STEP"), by=new Map(list.map(d=>[d.id,d]));
    if(!by.has("V_VG"))return [];
    const blocks=[],used=new Set(),left=d=>d&&!used.has(d), get=id=>typeof id==="string"?by.get(id):id;
    const take=(...ids)=>ids.map(get).filter(left);
    const find=(a,b,kind)=>list.find(d=>left(d)&&d.kind===kind&&d.nodes.slice(0,2).includes(a)&&d.nodes.slice(0,2).includes(b));
    const ids=(...names)=>names.map(get).filter(Boolean);
    let C,devs;
    function start(sec){C=new Cell();devs=[];blocks.push({sec,C,devs});}
    const pt=([x,y])=>[x*GRID,y*GRID], wire=(...p)=>C.wire(...p.map(pt));
    function term(n,x,y,l){if(n==="0")C.gnd(x*GRID,y*GRID);else C.flag(n,x*GRID,y*GRID,l);}
    const mark=(n,x,y,dy,l=false)=>{wire([x,y],[x,y+dy]);term(n,x,y+dy,l);};
    function add(d,sym,x,y,set,place,labels){
      if(!left(d))err("Duplicate power part "+(d&&d.id));used.add(d);devs.push(d);
      x*=GRID;y*=GRID;const B=SYM[sym].box;
      C.ops.push(["add",sym,x,y,set,place]);
      if(d.kind==="transformer"){
        // A tap can leave the winding between stacked coils. Reserve the actual
        // occupied space of each coil, the polarity dots and the two core bars.
        C.ext("body",d.id,x+90,y,x+150,y+B[3]);
        const pins=SYM[sym].pins;
        for(let i=0;i<pins.length;i+=2){
          const [,order,u,v]=pins[i],t=Math.min(v,pins[i+1][3]),left=u===0;
          C.ext("body",d.id,x+u-(left?0:60),y+t,x+u+(left?60:0),y+t+600);
          const dotX=x+u+(left?-120:120),dotY=y+t+(t===v?120:480);
          C.ext("body",d.id,dotX-24,dotY-24,dotX+24,dotY+24);
        }
      }else C.ext("body",d.id,x+B[0],y+B[1],x+B[2],y+B[3]);
      for(const [k,txt,dx,dy] of labels){place[k]="at:"+dx+":"+dy;C.ext("text",d.id,x+dx,y+dy-90,x+dx+tw(txt),y+dy+20);}
    }
    function eng(t){const v=value(t);if(!Number.isFinite(v)||!v)return t;
      for(const [n,u] of [[1e9,"G"],[1e6,"Meg"],[1e3,"k"],[1,""],[1e-3,"m"],[1e-6,"u"],[1e-9,"n"],[1e-12,"p"],[1e-15,"f"]])
        if(Math.abs(v)>=n*0.9999999999)return String(+(v/n).toPrecision(4))+u;
      return t;
    }
    function body(d,x,y,dir){
      if(d.kind==="bank"){
        const s={REF:d.id,...d.fields},a={};const labels=[["REF",d.id,170,-45],["C",s.C,170,68],["QTY","QTY="+s.QTY,170,181]];
        for(const [k,min,dy] of [["ESR",2,294],["ESL",3,407]]){if(+s.LEVEL>=min)labels.push([k,k+"="+s[k],170,dy]);else a[k]="hidden";}
        add(d,bankSym(),x,y-1,s,a,labels);return;
      }
      const hor="EW".includes(dir), {set,place}=shown(d), sym=two(d.kind,dir), h=TWO[d.kind].h;
      const labels=[];let val=null;
      if(["res","cap","ind"].includes(d.kind))val=eng(d.value);
      if(d.kind==="vsrc"&&d.value.startsWith("DC "))val=eng(d.value.slice(3))+" V";
      if(d.kind==="isrc")val=d.id==="I_STEP"?"Load step":d.value;
      if(d.kind==="cccs")val=d.value.split(" ")[0];
      if(d.kind==="sw"){const m=D.models.get(d.value.split(" ")[0]),r=m&&/ RON=([^ ]+)/.exec(m.body);if(r)val=eng(r[1])+" Ohm";}
      const toLeft=!hor&&(/^V_S_W_W(P|CT)/.test(d.id)||/^R_R\d+$/.test(d.id)&&d.nodes[0]==="PW");
      const label=(key,t,y1)=>{labels.push([key,t,hor?240-Math.round(tw(t)*0.45):toLeft?-h-42-tw(t):h+46,y1]);};
      const ref=set.REF; label("REF",ref,hor?-(h+(d.kind==="sw"&&val?152:46)):val?212:275);
      if(val){
        if(set.VALUE===val)label("VALUE",val,hor?h+117:328);
        else{place.VALUE="hidden";set.LABEL=val;label("LABEL",val,hor?d.kind==="sw"?-(h+35):h+117:328);}
      }else place.VALUE="hidden";
      add(d,sym,hor?x-2:x,hor?y:y-2,set,place,labels);
      if(d.kind==="sw"){if(hor){wire([x,y+2],[x,y+4]);term(d.nodes[2],x,y+4,false);}
        else{wire([x-2,y],[x-3,y]);term(d.nodes[2],x-3,y,true);}}
    }
    // The main branch and its local antiparallel or capacitive path share actual wire ends.
    function chain(dd,x,y,end,n,vertical=false){
      const ds=take(...dd),from=vertical?y:x;
      if(!ds.length){wire([x,y],vertical?[x,end]:[end,y]);return n;}
      let a=from;
      const p=t=>vertical?[x,t]:[t,y];
      ds.forEach((d,j)=>{
        let rev=d.nodes[0]!==n;if(d.nodes[rev?1:0]!==n)err(d.id+" is not on rail "+n);
        const b=from+Math.round((end-from)*(j+1)/ds.length),mid=Math.floor((a+b)/2),half=d.kind==="bank"?1:2;
        if(b-a<2*half)err("No clearance for "+d.id);
        wire(p(a),p(mid-half));body(d,...p(mid),vertical?(rev?"N":"S"):(rev?"W":"E"));wire(p(mid+half),p(b));
        n=d.nodes[rev?0:1];a=b;
      });
      return n;
    }
    const down=(dd,x,y,end,n)=>chain(dd,x,y,end,n,true);
    function pass(dd,x,y,n,step=8){const ds=take(...dd);let a=x;
      for(const d of ds){const k=Math.max(step,Math.ceil((tw(shown(d).set.REF)+160)/GRID));n=chain([d],a,y,a+k,n);a+=k;
        if(/^V_S_IL/.test(d.id)&&D.devs.some(e=>/^G_EMU/.test(e.id)&&e.nodes.includes(n)))mark(n,a,y,-4,true);}
      return [a,n];
    }
    function parSwitch(d,x,y,span,n,horiz=false,extra){
      const r=get("!R_REV_"+d.id.slice(2)),co=get("C_OSS_"+d.id.slice(2)),rc=get("R_RC_OSS_"+d.id.slice(2));
      const end=chain([d],x,y,(horiz?x:y)+span,n,!horiz);
      let off=0;
      for(const ds of [[r],[rc,co],[extra]])if(ds.some(left)){
        off+=horiz?6:9;
        if(horiz){wire([x,y],[x,y-off]);chain(ds,x,y-off,x+span,n);wire([x+span,y-off],[x+span,y]);}
        else{wire([x,y],[x+off,y]);down(ds,x+off,y,y+span,n);wire([x+off,y+span],[x,y+span]);}
      }
      return end;
    }
    function port(n,x,y,left=false){if(n==="0")term(n,x,y);else{wire([x,y],[x+(left?-2:2),y]);term(n,x+(left?-2:2),y,left);}}
    const first=by.has("L_ILF")?"V1":"OUT";
    function tail(x,y,node=first){
      const start=x, esl=take(...list).some(d=>/^L_IVC/.test(d.id)), H=by.has("V_S_IVC0")?27:esl?21:16;
      let last=x,rail=node;const rails=[];
      function branch(ds,dx=9){x+=dx;wire([last,y],[x,y]);last=x;const z=down(ds,x,y,y+H,rail);
        if(z!=="0")err("Output return from "+ds[0].id+" goes to "+z);rails.push(x);}
      while(true){
        const caps=take(...list).filter(d=>d.kind==="bank"&&d.nodes[0]===rail||
          d.kind==="cap"&&/^C_(VC\d*|VCF\d+|V2)$/.test(d.id)&&(d.nodes[0]===rail||get("L_I"+d.id.slice(2))?.nodes[0]===rail||get("V_S_I"+d.id.slice(2))?.nodes[0]===rail));
        for(const d of caps){
          if(d.kind==="bank"){branch([d],x===start?4:15);continue;}
          const k=d.id.slice(2),es=get("L_I"+k),r=get("R_S_"+k),rs=get("R_RS"+k);
          const am=get("V_S_I"+k),watched=get("G_JCP_"+k);
          if(es&&rs){
            x+=x===start?4:12;wire([last,y],[x+9,y]);last=x+9;
            const split=y+(am?13:7);
            const mid=down([am,es],x,y,split,rail);down([rs],x+9,y,split,rail);
            wire([x,split],[x+9,split]);
            if(watched)term(mid,x+9,split);
            const neg=down([d],x,split,y+H-7,mid);
            if(r){if(watched)term(neg,x,y+H-7);down([r],x,y+H-7,y+H,neg);}
            else wire([x,y+H-7],[x,y+H]);
            rails.push(x);x+=9;
          }else if(r&&watched){
            x+=x===start?4:12;wire([last,y],[x,y]);last=x;
            const neg=down([d],x,y,y+8,rail);term(neg,x,y+8);down([r],x,y+8,y+H,neg);rails.push(x);
          }else branch(ids(d,r),x===start?4:12);
        }
        if(rail!=="V1")break;
        x+=13;wire([last,y],[x,y]);mark(rail,x,y,-3,true);
        [x,rail]=pass(["L_ILF","R_S_ILF"],x,y,rail);last=x;
        if(rail!=="OUT")err("Unexpected post-filter output");
      }
      const load=rail==="OUT2"?"R_RLOAD2":"R_RLOAD";
      if(left(get(load)))branch([get(load)],15);
      if(rail==="OUT"&&left(get("I_ICP")))branch([get("I_ICP")],12);
      if(rail==="OUT"&&left(get("I_STEP")))branch([get("I_STEP")],10);
      wire([last,y],[last+9,y]);term(rail,last+9,y);
      if(rails.length){wire([rails[0],y+H],[rails.at(-1),y+H]);term("0",rails.at(-1),y+H);}
      return {x:last,y:y+H,returnX:rails[0]};
    }
    function supply(x,y,H=14,join=false){down(["V_VG"],x,y,y+H,"IN");if(!join)port(get("V_VG").nodes[1],x,y+H,true);term("IN",x-(multiple>1?10:0),y,true);}
    function switchDown(z,x,y,n,span=10,extra,keep=false){
      const am=get("V_S_"+z),s=get("S_"+z);
      if(left(am)){n=down([am],x,y,y+6,n);y+=6;span-=6;}
      if(left(s))n=parSwitch(s,x,y,span,n,false,extra);
      else n=down([get("!R_"+z)],x,y,y+span,n);
      if(!keep)port(n,x,y+span,n!=="0");return n;
    }
    const ilNames=i=>["V_S_IL"+i,"L_IL"+i,"R_S_IL"+i];
    const multiple=take(...list).filter(d=>/^S_Q1_\d+$/.test(d.id)).length;
    const tx=get("!T$TX1"),ctTx=get("!T$TX2");
    const kind=tx?(tx.nodes[1]==="OUT"?"flybuck":by.has("S_QD")?"bridge":by.has("S_QA")?"pushpull":tx.nodes[3]==="S1"?"flyback":"forward"):
      by.has("S_Q1_0")||by.has("S_Q2")||by.has("L_IL")&&by.get("L_IL").nodes[0]==="X"?"buck":by.get("V_VG").nodes[1]!=="0"?"buckboost":by.has("!R_D2")?"buck":"boost";
    const title=({buck:multiple>1?multiple+"-phase buck":"Buck",boost:"Boost",buckboost:"Inverting buck-boost",flyback:"Flyback",flybuck:"Flybuck",forward:by.has("S_Q2")?"Active-clamp forward":"Forward",pushpull:"Push-pull",bridge:"Full bridge"})[kind];
    const modelHint=by.has("V_VCL")?"  /  equivalent reset clamp":by.has("S_QH")?"  /  two-switch reset":"";
    start(title+" power stage"+modelHint);
    if(kind==="flybuck")flybuck();else if(!tx){
      let pitch=by.has("C_OSS_Q1_0")?38:by.has("!R_REV_Q1_0")?31:23;
      const common=kind==="buck"&&multiple<=1, N=multiple||1, xb=0, xs=27, outs=[];
      for(let k=0;k<N;k++){
        const y=k*pitch,s=multiple?"_"+k:"",i=multiple?String(k):"";
        if(!k)supply(xb,y,common?16:14,common);
        if(k) { // The input bus runs to the left of the per-phase gate returns.
          wire([xb,y],[xb-10,y],[xb-10,y-pitch],[xb,y-pitch]); }
        let x=xs,n;
        if(kind==="boost"){
          const path=take(...ilNames(""));n=chain(path,xb,y,x,"IN");
          switchDown("Q1",x,y,n,15);mark(n,x,y,-3,true);
          [x,n]=pass(["V_S_D1","!R_D1"],x,y,n,10);
        }else{
          const hi=get("S_Q1"+s),amm=get("V_S_Q1"+s);
          let a="IN";
          if(amm)a=chain([amm],xb,y,11,a);else wire([xb,y],[11,y]);
          n=parSwitch(hi,11,y,14,a,true);wire([25,y],[x,y]);mark(n,x,y,-3,false);
          if(kind==="buckboost"){
            switchDown("D1",x,y,n,14);[x,n]=pass(ilNames(""),x,y,n,9);
          }else{
            const lo=get("S_Q2"+s)?"Q2"+s:"D2";
            switchDown(lo,x,y,n,16,null,common);
            const lowW=by.has("C_OSS_Q2"+s)?29:by.has("!R_REV_Q2"+s)?18:2;
            {
              const fil=get("R_FIL_"+k),sen=take("R_SEN_"+k,"L_SEN_"+k);
              const w=x;wire([x,y],[x+lowW,y]);x+=lowW;
              [x,n]=pass(ilNames(i),x,y,n,9);
              const tap=sen.length?x:w+lowW;
              if(sen.length)[x,n]=pass(sen,x,y,n,10);
              if(fil){
                const t=fil.nodes[0],b=fil.nodes[1],mid=Math.floor((x+tap)/2);
                wire([tap,y],[tap,y-7]);chain([fil],tap,y-7,mid,t);
                mark(b,mid,y-7,-3);chain(["C_FIL_"+k],mid,y-7,x,b);wire([x,y-7],[x,y]);
              }
            }
          }
        }
        outs.push({x:x+3,y,n});wire([x,y],[x+3,y]);
      }
      const x=Math.max(...outs.map(a=>a.x)),end=outs.at(-1).y,m=Math.floor(end/2);
      for(const j of outs)wire([j.x,j.y],[x,j.y]);
      wire([x,0],[x,end]);const output=tail(x,m,outs[0].n);
      if(common&&output.returnX)wire([0,16],[xs,16],[xs,output.y],[output.returnX,output.y]);
    }else transformer();
    // One native editable transformer per core. Keep each part on the side
    // where Studio defined it. The two vertical pin columns are two grid units apart.
    function txPart(d,x,y,negative){
      const {sym,set}=txSymbol(d,negative),pri=set.idealTxPrimaryRatios,sec=set.idealTxSecondaryRatios;
      add(d,sym,x,y,set,{},[["REF",set.REF,-tw(set.REF)-185,150],["idealTxPrimaryRatios",pri,-tw(pri)-180,398],["idealTxSecondaryRatios",sec,427,398]]);
    }
    function mag(d,x,y,flip=false){
      const ct=d===ctTx,u=ct?"L_ICT":"L_IM", sh=ct?"R_NUM2":"R_NUM1",top=d.nodes[flip?1:0];
      for(const [part,dx] of [[sh,20],[u,11]])if(left(get(part))){
        wire([x-dx,y],[x,y]);down([part],x-dx,y,y+5,top);wire([x-dx,y+5],[x,y+5]);
      }
    }
    function aux(x,y){
      let n="T1",a=x+10;wire([x,y],[a,y]);
      [a,n]=pass(["L_I2","R_S_I2",find("T1","T2","res"),"!R_D2"],a,y,n,10);tail(a,y,n);
    }
    function flybuck(){
      const x=76,y=5;
      supply(0,0);let n=chain(["V_S_Q1"],0,0,12,"IN");n=parSwitch(get("S_Q1"),12,0,14,n,true);
      wire([26,0],[28,0]);mark("SW",28,0,-4);switchDown("Q2",28,0,"SW",15);
      wire([28,0],[42,0]);chain([find("SW","W","res")],42,0,54,"SW");wire([54,0],[x,0],[x,y]);
      txPart(tx,x,y,[false,true]);mag(tx,x,y);
      wire([x,y+5],[x,25]);tail(x,25,"OUT");
      wire([x+2,y],[x+2,0]);aux(x+2,0);wire([x+2,y+5],[x+2,14]);term("0",x+2,14);
    }
    function transformer(){
      const push=kind==="pushpull",bridge=kind==="bridge",fly=kind==="flyback",center=tx.labels.includes("WSA"),db=by.has("L_IL2");
      const reset=tx.labels.includes("WR"),multi=tx.labels.includes("WS2"),cl=by.has("S_Q2"),sn=by.has("C_VCL"),pair=by.has("S_QH");
      const x=bridge?118:push?63:pair?74:62,y=push||bridge?7:5;
      txPart(tx,x,y,tx.labels.map(l=>P.electrical.windingSign(l,fly)<0));
      mag(tx,x,y,push);
      if(bridge){
        supply(0,0,28);wire([0,0],[42,0]);
        for(const [a,n,hi,lo] of [[11,"P1","QA","QB"],[42,"P2","QC","QD"]]){
          parSwitch(get("S_"+hi),a,0,12,"IN",false,find("IN",n,"res"));port(n,a,12,true);
          switchDown(lo,a,12,n,16);
          const tie=find(n,"0","res");if(tie){wire([a,12],[a+18,12]);down([tie],a+18,12,28,n);term("0",a+18,28);}
        }
        const z=take(find("P1","PL","res"),"L_IP","R_S_IP","R_RC_VCB","C_VCB");
        let a=x-23-z.length*10;term("P1",a,0,true);chain(z,a,0,x-23,"P1");wire([x-23,0],[x,0],[x,y]);
        wire([x-20,y+5],[x-23,y+5]);term("P2",x-23,y+5,true);
      }else if(push){
        supply(0,y+5,12);wire([0,y+5],[x,y+5],[x,y+6]);
        wire([x,y],[x,-6],[44,-6]);wire([15,-6],[30,-6]);chain([find("PA","A","res")],30,-6,44,"A");
        switchDown("QA",15,-6,"A",14);
        wire([x,y+11],[x,26]);chain([find("PB","B","res")],15,26,x,"B");switchDown("QB",15,26,"B",13);
      }else{
        supply(0,0,23);
        if(pair){
          wire([0,0],[13,0]);parSwitch(get("S_QH"),13,0,14,"IN",true);
          wire([27,0],[37,0]);down(["!R_DRESET"],32,0,11,"PRI_HI");term("0",32,11);
        }
        if(!pair)wire([0,0],[27,0]);chain(["L_ILK"],pair?37:27,0,x-23,pair?"PRI_HI":"IN");wire([x-23,0],[x,0],[x,y]);
        const n=fly||cl?"SW":"P",drainX=reset?x-23:x,drainY=reset?23:19;
        if(reset)wire([x-20,y+5],[drainX,y+5]);
        down([find("PW",n,"res")],drainX,y+5,drainY,tx.nodes[1]);
        switchDown("Q1",drainX,drainY,n,16);
        if(pair){
          down(["!R_DC"],9,0,drainY,"IN");wire([9,drainY],[x,drainY]);
        }else if(by.has("V_VCL")){
          wire([x,drainY],[28,drainY]);down(["!R_DC"],28,7,drainY,"CL");wire([28,7],[13,7]);down(["V_VCL"],13,7,23,"CL");term("0",13,23);term("CL",13,7,true);
        }else if(reset){
          wire([x,y+6],[x-6,y+6],[x-6,y+9]);term("IN",x-6,y+9,true);
          down(["!R_DR"],x,y+11,y+22,"R");term("0",x,y+22);
        }else if(sn){
          down(["C_VCL"],22,0,cl?9:7,"IN");
          // down([]) draws a wire. The optional clamp damper must omit
          // both wires when the netlist contains no branch.
          if(!cl || by.has("C_VCD")){
            if(cl)down(["R_S_VCD","C_VCD"],10,0,9,"IN");
            else down([find("CL","IN","res")],10,0,7,"IN");
            wire([10,cl?9:7],[22,cl?9:7]);
          }
          if(cl)parSwitch(get("S_Q2"),22,9,drainY-9,"CL");else down(["!R_DC"],22,7,drainY,"CL");wire([22,drainY],[x,drainY]);
        }
      }
      function leak(i,n,b){return take("L_I"+i,"R_S_I"+i,find(n,b,"res"));}
      function diode(a,t,n,z){
        const sel=get("S_Q"+z);
        if(left(sel)){const b=parSwitch(sel,a,t,12,n,true);return [a+12,b];}
        return pass(["V_S_D"+z,"!R_D"+z],a,t,n,10);
      }
      const r=x+2;
      if(center){
        const ends=[];wire([r,y+5],[r,y+6],[r+6,y+6]);term("0",r+6,y+6);
        for(const [letter,t,pin] of [["A",0,y],["B",26,y+11]]){
          let a=r+4,n="S"+letter;wire([r,pin],[r,t],[a,t]);
          [a,n]=pass(leak(letter,n,"M"+letter),a,t,n,9);
          [a,n]=diode(a,t,n,by.has("S_QS"+letter)?"S"+letter:letter);ends.push(a);
        }
        const a=Math.max(...ends)+3;wire([ends[0],0],[a,0],[a,26],[ends[1],26]);
        term("X",a,13,true);const [xc,out]=pass(ilNames(""),a,13,"X",9);tail(xc,13,out);
      }else if(db){
        wire([r,y],[r,0]);wire([r,y+5],[r,26]);
        let [a,n]=pass(leak("1","SX","X1"),r,0,"SX",9);
        a+=2;wire([a-2,0],[a,0]);wire([r,26],[a,26]);const outs=[];
        for(const i of [1,2]){const t=(i-1)*26;switchDown(by.has("S_QS"+i)?"QS"+i:"D"+i,a,t,"X"+i,12);
          wire([a,t],[a+13,t]);outs.push(pass(ilNames(i),a+13,t,"X"+i,9)[0]);}
        const xr=Math.max(...outs)+2;wire([outs[0],0],[xr,0],[xr,26],[outs[1],26]);tail(xr,13);
      }else{
        wire([r,y],[r,0],[r+3,0]);
        if(multi){
          wire([r,y+5],[r+6,y+5]);term("0",r+6,y+5);
          wire([r,y+6],[r+11,y+6],[r+11,32]);aux(r+11,32);
          wire([r,y+11],[r,y+15]);term("0",r,y+15);
        }else{wire([r,y+5],[r,y+10]);term("0",r,y+10);}
        let a=r+3,n="S1";[a,n]=pass(leak("1",n,fly?"S2":"A"),a,0,n,8);
        [a,n]=diode(a,0,n,by.has("S_QF")?"F":"1");
        if(!fly){
          wire([a,0],[a+3,0]);a+=3;switchDown(by.has("S_QW")?"QW":"D2",a,0,n,13);
          const sp=by.has("S_QW")?16:2;wire([a,0],[a+sp,0]);a+=sp;
          [a,n]=pass(ilNames(""),a,0,n,9);
        }
        tail(a,0,n);
      }
    }
    if(ctTx){
      start("Current transformer  /  burden and reset");
      const x=29,y=6,r=x+2,back=ctTx.nodes[3]!=="0",lo=back?"CT_2":"0";
      term("CT_P",0,0,true);wire([0,0],[x,0],[x,y]);txPart(ctTx,x,y,[false,false]);mag(ctTx,x,y);
      wire([x,y+5],[x,16]);term("0",x,16);wire([r,y],[r,0],[r+10,0]);
      wire([r,y+5],[r,16]);if(!back)term("0",r,16);
      let a=r+10,n=ctTx.nodes[2];
      mark(n,a,0,-3,true);
      for(const id of ["!R_DZ","C_VCT",...(!back?["R_RR"]:[])]){
        if(!get(id))continue;
        wire([a,0],[a+10,0]);a+=10;down([id],a,0,16,n);
        if(back)wire([r,16],[a,16]);else term("0",a,16);
      }
      const rect=get("S_DCT")||get("!R_DCT");
      if(back){
        let b=a+10;wire([r,16],[b,16]);down([rect],b,16,24,lo);term("0",b,24);
        if(get("V_VR")){
          wire([b,16],[b+12,16]);down(["R_RR","V_VR"],b+12,16,32,lo);term("0",b+12,32);
        }
      }else{
        wire([a,0],[a+6,0]);a+=6;
        n=rect.kind==="sw"?parSwitch(rect,a,0,12,n,true):chain([rect],a,0,a+12,n);a+=12;
      }
      const b=a+(back?28:12);wire([a,0],[b,0]);term(n,b,0);down(["V_S_RB","R_RB"],b,0,16,n);term("0",b,16);
    }
    const cpl=take(...list).filter(d=>/^[GF]_JCP_/.test(d.id));
    if(cpl.length){
      start("Constant-power load  /  incremental current");
      let x=0;term("OUT",x,0,true);
      for(const d of cpl){
        const k=x+(d.kind==="vccs"?19:12);
        wire([x,0],[k,0]);x=k;
        down([d],x,0,10,"OUT");term("0",x,10);
        if(d.kind==="vccs")for(const i of [0,1]){const y=4+2*i;wire([x-2,y],[x-3,y]);term(d.nodes[2+i],x-3,y,true);}
      }
    }
    return blocks;
  }
  // SIMPLIS Bode Plot Probe with Measurements. OUT is pin 1 even though IN is on the left.
  // The probe produces PRINT/GRAPH directives only. The source is the original V_INJ in the deck.
  // Properties follow the SIMetrix edit_bode_plot_probe2 dialog. Use unique graph names to keep
  // gain/phase pairs on independent grids, and keep the frequency axis tied to the AC sweep.
  function csBodeTemplate() {
    const ratio = ":<probe[1]>/:<probe[2]>";
    function graph(k) {
      const gain = k === "GAIN", upper = gain ? "1" : "0",
        expr = gain ? "<if:{'%GAIN_VERTICAL%'=='0'}:db:mag>(" + ratio + ")" : "ph(<if:{'%PHASE_VERTICAL%'=='1'}:->" + ratio + ")",
        unit = gain ? "<if:{'%GAIN_VERTICAL%'=='0'}:dB:V/V>" : "degrees",
        axis = gain ? "bodemag" : "bodephase", order = gain ? "{!%VERTICAL_ORDER%}" : "%VERTICAL_ORDER%",
        id = "%REF%$" + k + ".<block>", spec = "MEASURE_SPEC_" + k;
      return [
        '.GRAPH "' + expr + '"', 'analysis="<if:{\'%PLOT_' + k + '%\'==\'1\'}:ac:none>"', 'Curvelabel="%' + k + '_LABEL%"',
        'yunit="' + unit + '"', 'complete=true nowarn=true xlog=auto ylog=lin', 'persistence=%PERSISTENCE%',
        '<ifd:GRAPH_NAME:graphname="%GRAPH_NAME%">', "<if:{'%USE_GRAPH_NAME_AS_TITLE%'=='1'}:useNameAsTitle=true>",
        "<if:{'%SEPARATE_CURVES%'=='1'}:separateCurves=true>",
        "<if:{'%PLOT_GAIN%'=='1'&&'%PLOT_PHASE%'=='1'&&'%CURVE_LOCATION%'=='1'&&'%VERTICAL_ORDER%'=='" + upper + "'}:axistype=grid>",
        "axisname=" + axis, "order=" + order, '<ifd:' + k + '_AXIS_LABEL:ylabel="%' + k + '_AXIS_LABEL%">',
        "<if:{'%" + k + "_USE_AUTO_LIMITS%'=='0'}:ymax=%" + k + "_LIMIT_MAX% ymin=%" + k + "_LIMIT_MIN%>",
        "<if:{'%" + k + "_USE_AUTO_GRID%'=='0'}:ydelta=%" + k + "_GRID%>",
        "<if:{'%GAIN_COLOR%'=='-1'&&'%PHASE_COLOR%'=='-1'}:colourname=%REF%_bode_color>",
        "<if:{'%" + k + "_COLOR%'!='-1'}:colour=%" + k + "_COLOR%>",
        '<ifd:' + spec + ':userid=' + id + ' MeasureSpec="%' + spec + '%";.post_process probe_measure ' + id + ' %' + spec + '%>'
      ].join(" ");
    }
    return [".PRINT V(<probe[1]>)", ".PRINT V(<probe[2]>)", graph("GAIN"), graph("PHASE")].join(";");
  }
  function csBodeSymbol() {
    const key = "Bode_Probe2";
    if (SYM[key]) return key;
    const draw = [seg(0, 0, 120, 0), seg(840, 0, 960, 0)].concat(
      poly([[120,-120],[150,-150],[810,-150],[840,-120],[840,186],[810,216],[150,216],[120,186],[120,-120]]),
      poly([[360,-104],[360,34],[560,34]]), poly([[383,-75],[465,-75],[543,10]]));
    const pins = [["IN",2,0,0,"l"],["OUT",1,960,0,"r"]];
    const fixed = { CLASS:"PROBE", ProbeType:"Bode", SIMULATOR:"SIMPLIS", VALUESCRIPT:"edit_bode_plot_probe2",
      PARAMS_MENU:"Edit/Add Measurement...", PARAMSSCRIPT:"edit_probe_measure 'bode'", SIMPLIS_TEMPLATE:csBodeTemplate() };
    const edit = { REF:"PROBE?", GRAPH_NAME:"", PERSISTENCE:"1", CURVE_LOCATION:"1", VERTICAL_ORDER:"1",
      SEPARATE_CURVES:"0", USE_GRAPH_NAME_AS_TITLE:"1", PROBE_DISABLED:"false",
      PLOT_GAIN:"1", GAIN_LABEL:"Gain", GAIN_AXIS_LABEL:"", GAIN_COLOR:"0", GAIN_VERTICAL:"0",
      GAIN_USE_AUTO_LIMITS:"1", GAIN_LIMIT_MIN:"-80", GAIN_LIMIT_MAX:"80", GAIN_USE_AUTO_GRID:"1", GAIN_GRID:"20",
      PLOT_PHASE:"1", PHASE_LABEL:"Phase", PHASE_AXIS_LABEL:"", PHASE_COLOR:"255", PHASE_VERTICAL:"0",
      PHASE_USE_AUTO_LIMITS:"1", PHASE_LIMIT_MIN:"-180", PHASE_LIMIT_MAX:"180", PHASE_USE_AUTO_GRID:"1", PHASE_GRID:"45" };
    const props = Object.keys(fixed).map(k => [k,fixed[k],"hidden",{ locked:true }])
      .concat(Object.keys(edit).map(k => [k,edit[k],"hidden"]));
    SYM[key] = { says:"AC gain and phase with measurements", draw, pins, props, box:boxOf(draw,pins), kind:"probe" };
    return key;
  }
  function csInjectionSymbol() {
    const key = "cs_ac_inj";
    if (SYM[key]) return key;
    const draw = lead.concat([cir(240,0,120), seg(58,-76,110,-76), seg(84,-102,84,-50), seg(370,-76,422,-76)],
      poly([[159,0],[172,-27],[185,-40],[200,-46],[215,-39],[227,-26],[240,0],[253,26],[265,39],[280,46],[295,40],[308,27],[321,0]]));
    const pins = [["P",1,0,0],["N",2,480,0]], places = ["at:100:-163","at:79:228"];
    const props = PART("V","<nodelist> %VALUE%",places,[["VALUESCRIPT","edit_acsource","hidden",{locked:true}]]);
    SYM[key] = { says:"Loop injection, AC voltage source", draw, pins, props, box:boxOf(draw,pins), kind:"vsrc", dir:"E", places, h:120 };
    return key;
  }
  function csBodePlan(D, raw) {
    const inj = D.devs.find(d => d.id === "V_INJ" && d.kind === "vsrc" && /^AC\s/i.test(d.value));
    if (!inj || !D.stmts.some(t => /^\.AC\s/i.test(t))) return null;
    const [drive,ret] = inj.nodes, divider = drive === "FBT", vendor = divider && D.devs.some(d => d.kind === "chip"), command = vendor ? "COMP" : "VC";
    if (!divider && (drive !== "VC" || ret !== "VCA")) return null;
    const load = D.devs.find(d => d.id === "I_STEP"), out = load ? load.nodes[0] : "OUT";
    // Divider / op-amp input, or the negative control input of the state-space realization.
    const input = D.devs.find(d => /^(R_TOP|R_IN)$/.test(d.id) && /^(FB|INV)$/.test(d.nodes[1])),
      state = D.devs.find(d => /^G_(XS[0-9]+|VCA)_E$/.test(d.id) && d.nodes[2] === "REF");
    let tap = divider ? ret : input ? input.nodes[0] : state ? state.nodes[3] : out;
    if (tap === "BUF_OUT" || tap === "BUF_V1") tap = tap.slice(4);
    const atRef = vendor ? D.devs.some(d => /^R_DROOP_/.test(d.id) && value(d.value) > 1e-3)
      : D.devs.some(d => d.id === "E_LL" && d.nodes[0] === "REF");
    const response = (id,title,num,den,invert) => {
      const neg = invert && !raw;
      return { ref:"PROBE_" + id, title, num, den, neg, ratio:(neg ? "-" : "") + num + "/" + den };
    };
    const loop = response("LOOP","Loop gain",ret,drive,true),
      stage = response("STAGE","Power stage",out,command,false),
      comp = response("COMP",atRef ? "Comp + droop" : "Compensator",divider ? command : ret,divider ? drive : tap,true),
      sense = tap === out ? null : response("SENSE",tap === "HEAR" ? "Sense + droop" : "Sense path",tap,out,false);
    // Three sides of the measurement cell. The two rails are the two sides of the AC
    // source. A multi-point sense path contributes its own measured voltage ratio.
    const top = divider ? comp : stage, bottom = divider ? sense || stage : comp,
      extra = divider ? sense && stage : sense;
    return { inj, divider, vendor, atRef, loop, stage, comp, sense, top, bottom, extra, list:[top,loop,bottom].concat(extra ? [extra] : []) };
  }
  function probeComments(D, o) {
    const raw = !!(o && o.bassoPhase), b = csBodePlan(D,raw);
    if (!b) return [];
    const lines = ["* AC response at the V_INJ test plane. Ratios below use small-signal node voltages.",
      raw ? "* Basso phase convention. Loop gain here is the raw return. Its critical point is +1." :
        "* Studio phase convention. The loop is minus the return. Its critical point is -1.",
      raw ? "* Negate both loop and compensator for comparison with Studio. Magnitudes are unchanged." :
        "* At unity gain add 180 degrees to the loop phase on the branch near -180 degrees.",
      ...b.list.map(p => "* " + p.title + "   " + p.ratio)];
    if (b.atRef) lines.push("* The compensator ratio includes the load line acting on the reference.");
    if (b.sense) lines.push("* Sense path is the observed ratio during this injection, including any additional feedback.");
    if (b.vendor && b.sense && b.sense.num === "FBM") lines.push("* Divider loading at the split tap makes the voltage-injection estimate approximate.");
    if (b.vendor) lines.push("* COMP is the shared controller output. The injection is at the top of the divider.");
    else if (b.divider) lines.push("* FBT feeds the compensator input. VC drives the modulator directly.");
    else lines.push("* VC drives the modulator. VCA is the return after compensation and any command scaling or delay.");
    return lines.concat(["*"]);
  }
  function probeLayout(D, o) {
    const raw = !!(o && o.bassoPhase), b = csBodePlan(D,raw);
    if (!b) return [];
    const C = new Cell(), key = csBodeSymbol(), centre = s => Math.round(480 - tw(s)/2);
    function place(p,y) {
      const set = { REF:p.ref, GRAPH_NAME:p.title, TEXT:p.ratio, GAIN_LABEL:p.title + " gain",
        PHASE_LABEL:p.title + " phase", PHASE_VERTICAL:p.neg ? "1" : "0" };
      if (p === b.loop) {
        set.GAIN_LABEL = "Loop gain"; set.PHASE_LABEL = "Loop phase";
        set.MEASURE_SPEC_GAIN = "Gain\\sCrossover\\sFrequency\\s(dB\\sPlot)|0|0|0|0";
        if (raw) {
          set.MEASURE_SPEC_GAIN += "!Gain\\sMargin\\s(dB\\sPlot)|0|0|0|0";
          set.MEASURE_SPEC_PHASE = "Phase\\sMargin\\s(Phase\\sPlot)|0|0|0|0";
        }
      }
      C.ops.push(["add",key,0,y,set,{ GRAPH_NAME:"at:" + centre(p.title) + ":-190", TEXT:"at:" + centre(p.ratio) + ":163" }]);
      C.ext("body",p.ref,0,y-150,960,y+216);
      C.ext("text",p.ref,centre(p.title),y-280,centre(p.title)+tw(p.title),y-170);
      C.wire([-120,y],[0,y]); C.wire([960,y],[1080,y]);
    }
    // The loop probe straddles the source, with the IN pin on its positive side.
    // The two companion probes use those same wires and meet at the named third net.
    const top = -600, mid = 600, low = 1320, extra = 2040;
    C.part(csInjectionSymbol(),240,0,b.inj);
    C.wire([-120,0],[240,0]); C.wire([720,0],[1080,0]);
    C.wire([-120,top],[-120,0],[-120,mid]); C.wire([1080,0],[1080,mid],[1080,low]);
    C.flag(b.loop.den,-120,0,true); C.flag(b.loop.num,1080,0,false);
    place(b.top,top); C.flag(b.top.num,1080,top,false);
    place(b.loop,mid);
    place(b.bottom,low); C.flag(b.bottom.den,-120,low,true);
    if (b.extra) { place(b.extra,extra); C.flag(b.extra.den,-120,extra,true); C.flag(b.extra.num,1080,extra,false); }
    return [{ sec:raw ? "Bode plots / raw return" : "Bode plots / Studio", C, devs:[b.inj] }];
  }
  function csVerifyProbes(D,R,out) {
    const idx = new Map(R.probes.map(p => [p.ref,p])), loop = idx.get("PROBE_LOOP");
    const raw = !!(loop && loop.props.PHASE_VERTICAL === "0"), b = csBodePlan(D,raw);
    const actual = R.f11.replace(/\n\+ /g," ").toUpperCase().split("\n");
    for (const line of D.stmts) if (/^\.(AC|POP|TRAN)\s/i.test(line) && !actual.includes(line.toUpperCase())) out.push("Missing or modified " + line.split(" ")[0] + " analysis");
    if (!b) { if (R.probes.length) out.push("Bode probe without an AC injection"); return; }
    if (R.probes.length !== b.list.length) out.push("Wrong number of Bode probes");
    for (const p of b.list) {
      const r = idx.get(p.ref);
      if (!r) { out.push("Missing " + p.ref); continue; }
      const a = r.props;
      if (r.nets.join("/") !== p.num + "/" + p.den || a.PHASE_VERTICAL !== (p.neg ? "1" : "0") || a.TEXT !== p.ratio)
        out.push(p.ref + " should read " + p.ratio);
      if (a.SIMPLIS_TEMPLATE !== csBodeTemplate() || a.PROBE_DISABLED !== "false" || a.PLOT_GAIN !== "1" ||
          a.PLOT_PHASE !== "1" || a.GAIN_VERTICAL !== "0" || a.GRAPH_NAME !== p.title)
        out.push(p.ref + " has a missing or disabled AC plot");
      for (const n of [p.num,p.den]) if (!R.parts.some(d => d.ref !== "V_INJ" && d.nets.includes(n)))
        out.push(p.ref + " reads an unconnected " + n);
    }
  }
  /* Explicit controller schematics. These are still the devices of the exported
     deck. The custom three-terminal triangles have a grounded common, as do
     the comparators. Every cross-sheet connection is a named electrical net. */
  function controlLayout(D, o) {
    const cells = [], list = D.devs, index = new Map(list.map(d => [d.id, d])), taken = new Set(list.filter(d=>d.currentAmp));
    const get = id => typeof id === "string" ? index.get(id) : id, select = sec => list.filter(d => d.sec === sec && !taken.has(d));
    const grid = n => n*GRID, at = (x,y) => "at:" + Math.round(x) + ":" + Math.round(y);
    let C, devs;
    const begin = () => { C = new Cell(); devs = []; };
    const end = sec => { if (devs.length) cells.push({sec, C, devs}); };
    const wire = (...xy) => { const pts = []; for (let i=0; i<xy.length; i+=2) pts.push([grid(xy[i]),grid(xy[i+1])]); C.wire(...pts); };
    const port = (net,x,y,left=false) => net === "0" ? C.gnd(grid(x),grid(y)) : C.flag(net,grid(x),grid(y),left);
    const line = (net,x,y,dx=2) => { wire(x,y,x+dx,y); port(net,x+dx,y,dx<0); };
    const foot = (x,y,n=1) => { wire(x,y,x,y+n); port("0",x,y+n); };
    const display = n => {
      if (!Number.isFinite(n)) return String(n);
      if (n === 0) return "0";
      const p = Math.max(-5, Math.min(3, Math.floor((Math.log10(Math.abs(n))+1e-12)/3)));
      return Number((n/Math.pow(1e3,p)).toPrecision(5)) + ["f","p","n","u","m","","k","Meg","G"][p+5];
    };
    const def = (name,says,draw,pins,letter,tail) => {
      if (!SYM[name]) SYM[name] = {says:says + " (Converter Studio)", draw, pins, props:PART(letter,tail,["at:0:-200","hidden"]), box:boxOf(draw,pins), kind:"control"};
      return name;
    };
    /* The sign of the OTA is set by the direction of G_EA in the deck.
       Positive input error delivers current from common into COMP. */
    const triangle = (ota,diff=false) => {
      const body = poly([[120,-210],[120,690],[840,240],[120,-210]]).concat([
        seg(0,0,120,0),seg(0,480,120,480),seg(840,240,1080,240),
        seg(173,0,267,0),seg(173,480,267,480),seg(220,diff?-47:433,220,diff?47:527)]);
      if (ota) body.push(seg(970,240,910,200),seg(970,240,910,280));
      return def("cs_"+(ota?"ota":diff?"diff":"opamp"),ota?"Transconductance amplifier, common grounded":diff?"Differential voltage gain, common grounded":"Voltage error amplifier, common grounded",body,
        [["OUT",1,1080,240],["INP",2,0,diff?0:480],["INN",3,0,diff?480:0]],
        ota?"G":"E",(ota?"0 <node[1]> ":"<node[1]> 0 ")+"<node[2]> <node[3]> %VALUE%");
    };
    const gainSym = () => def("cs_gain","Noninverting voltage gain, both returns grounded",
      poly([[120,-168],[120,168],[456,0],[120,-168]]).concat([seg(0,0,120,0),seg(456,0,600,0)]),
      [["OUT",1,600,0],["IN",2,0,0]],"E","<node[1]> 0 <node[2]> 0 %VALUE%");
    const wave = (saw,horiz) => {
      const turn = (x,y) => horiz ? [x+240,y] : [x,y+240];
      const curve = saw ? [[-78,55],[-4,-55],[-4,55],[70,-55],[70,55]] : [[-76,44],[-37,44],[-37,-44],[37,-44],[37,44],[76,44]];
      const g = (horiz ? lead.concat([cir(240,0,120)]) : [seg(0,0,0,120),seg(0,360,0,480),cir(0,240,120)]).concat(poly(curve.map(p => turn(...p))));
      g.push(...(horiz?[seg(384,-68,448,-68),seg(416,-100,416,-36)]:[seg(36,64,100,64),seg(68,32,68,96)]));
      return def("cs_"+(saw?"saw":"pulse")+(horiz?"_w":"_s"),saw?"Series compensation ramp":"Pulse source",g,
        horiz?[["P",1,480,0],["N",2,0,0]]:[["P",1,0,0],["N",2,0,480]],"V","<nodelist> %VALUE%");
    };
    /* Part labels are independent of their netlist parameters. For long or
       waveform values the compact annotation leaves the exact VALUE intact. */
    function put(id,sym,x,y,pos="h",label,shift=0) {
      const d=get(id); if (!d || taken.has(d)) err("Unexpected controller reference "+(d?d.id:id));
      const s=SYM[sym], q=shown(d), set={...q.set}, place={...q.place}, px=grid(x), py=grid(y);
      const r=set.REF; let v=set.VALUE;
      delete set.LABEL;
      if (d.kind==="gate" || d.kind==="sw" || d.kind==="dio") v="";
      else if (label!==undefined) v=label;
      else if (d.kind==="vsrc") {
        const parm = k => value((new RegExp(k+"=(\\S+)").exec(d.value)||[])[1]);
        if (/^DC /.test(v)) v=display(value(v.slice(3)))+"V";
        else if (/^SAW /.test(v)) v=display(parm("V2"))+"V pk";
        else if (/^PUL /.test(v)) {
          const fs=parm("FREQ");
          if(/^V_ARM/.test(d.id)) v=display(parm("DRATIO")/fs)+"s blank";
          else if(/^V_DMAX/.test(d.id)) {
            const ck=get(d.id.replace("DMAX","CK")), t0=value((/DELAY=(\S+)/.exec(ck.value)||[])[1]);
            v=Number((100*((1+(parm("DELAY")-t0)*fs)%1)).toPrecision(5))+"% limit";
          } else v=display(fs).replace("Meg","M")+"Hz";
        }
      } else if (d.kind==="cccs") { const [probe,k]=d.value.split(" "); v=(+k===1?"":+k===-1?"-":display(+k)+"x")+"I("+probe+")"; }
      else if (d.kind==="chip") v=d.sub;
      else if (v.length>8 && isFinite(value(v))) v=display(value(v));
      const key = v===set.VALUE?"VALUE":"LABEL"; if (key==="LABEL") { place.VALUE="hidden"; if (v) set.LABEL=v; }
      if (!v) place.VALUE="hidden";
      let rx,ry,vx,vy;
      const center = (str,m) => m-tw(str)/2;
      if (pos==="v") { rx=vx=160; ry=213; vy=338; }
      else if (pos==="g") { rx=center(r,300); ry=-180; }
      else if (pos==="amp") { rx=center(r,450); ry=-295; vx=center(v,450); vy=825; }
      else if (pos==="buf") { rx=center(r,300); ry=-220; vx=center(v,300); vy=292; }
      else if (pos==="ic") { rx=120; ry=-470; vx=120; vy=-334; }
      else { rx=center(r,240); ry=-(d.kind==="vsrc"?178:141); vx=center(v,240); vy=(d.kind==="vsrc"?254:213); }
      const txt = (k,str,dx,dy) => { dx+=shift; place[k]=at(dx,dy); C.ext("text",r,px+dx,py+dy-90,px+dx+tw(str),py+dy+20); };
      txt("REF",r,rx,ry); if(v) txt(key,v,vx,vy);
      C.ops.push(["add",sym,px,py,set,place]); C.ext("body",r,px+s.box[0],py+s.box[1],px+s.box[2],py+s.box[3]);
      devs.push(d); taken.add(d); return s;
    }
    const h = (id,x,y,rev=false) => put(id,/^(PUL|SAW) /.test(get(id).value) && rev ? wave(/^SAW /.test(get(id).value),true) : two(get(id).kind,rev?"W":"E"),x,y);
    const v = (id,x,y,rev=false,label) => put(id,/^PUL /.test(get(id).value) && !rev ? wave(false,false) : two(get(id).kind,rev?"N":"S"),x,y,"v",label);
    const down = (id,x,y,n=2,rev=false,label) => { wire(x,y,x,y+n); v(id,x,y+n,rev,label); foot(x,y+n+4); };
    const gain = (id,x,y) => { const d=get(id); if(d.nodes[1]!=="0" || d.nodes[3]!=="0") err("Gain needs a common return at "+id); put(d,gainSym(),x,y,"buf","x"+display(value(d.value))); };
    const logic = (id,x,y) => { const d=get(id); return put(d,gate(d.gate,d.n),x,y,"g"); };
    const amp = d => put(d,triangle(d.kind==="vccs"),20,0,"amp",d.kind==="vccs" ? "gm "+display(value(d.value))+"S" : "A "+display(value(d.value)));
    const compToGround = (x,y) => { wire(x,y,x,y+3); v("R_COMP",x,y+3); wire(x,y+7,x,y+9); v("C_COMP",x,y+9); foot(x,y+13);
      if(get("C_POLE")) { wire(x,y,x+9,y); down("C_POLE",x+9,y,6); } };
    const phases = list.filter(d=>/^!D_PWM(?:_\d+)?$/.test(d.id));
    const vendor = list.some(d=>d.kind==="chip");
    const ea = get("E_EA") || get("G_EA");
    if (ea) {
      const op = ea.kind==="vcvs", feedback = op || get("C_COMP").nodes[1]==="FB", top = get(op?"R_IN":"R_TOP");
      begin();
      port(top.nodes[0],0,0,true); wire(0,0,2,0); h(top,2,0); wire(6,0,20,0);
      down("R_BOT",8,0,5);
      wire(12,0,12,-3); line(top.nodes[1],12,-3,-2);
      amp(ea); wire(20,4,17,4);
      if (get("V_REF").nodes[0]===ea.nodes[2]) down("V_REF",17,4,2); else line(ea.nodes[2],17,4,-1);
      if (feedback) {
        const y=-7;
        wire(12,-3,12,y,15,y); h(op?"R_COMP":"C_COMP",15,y,!op); wire(19,y,24,y); h(op?"C_COMP":"R_COMP",24,y,true);
        wire(28,y,32,y,32,2);
        if(get("C_POLE")) { wire(12,y,12,y-5,20,y-5); h("C_POLE",20,y-5,true); wire(24,y-5,32,y-5,32,y); }
      } else compToGround(32,2);
      let x=feedback?34:44;
      wire(29,2,x,2,x,-1); line("COMP",x,-1);
      if(get("E_KD")) { wire(x,2,x+3,2); gain("E_KD",x+3,2); x+=8; }
      if(get("E_TX")) {
        /* Vcd = Vck + 2(Vtxl - Vck), with the common and the
           negative input of the floating source on the same node. */
        const y=2; wire(x,y,x+3,y,x+3,y+4,x+18,y+4);
        wire(x+3,y,x+5,y); h("R_TX",x+5,y); wire(x+9,y,x+18,y);
        wire(x+12,y,x+12,y-8); v("C_TX",x+12,y-12,true); wire(x+12,y-12,x+12,y-14,x+9,y-14); port("0",x+9,y-14);
        const a=SYM[triangle(false,true)], sym=def("cs_allpass","All-pass voltage source with a shared negative terminal",a.draw,a.pins,"E","<node[1]> <node[3]> <node[2]> <node[3]> %VALUE%");
        put("E_TX",sym,x+18,y,"amp","2 Vin+ - Vin-"); x+=27; wire(x,y+2,x+2,y+2,x+2,y); x+=2;
      }
      wire(x,2,x+4,2); h("R_J_VCA",x+4,2); line(get("R_J_VCA").nodes[1],x+8,2);
      end((op?"Error amplifier":feedback?"OTA with feedback":"OTA with shunt compensation")+" and Type II network");
    }
    if(get("R_H") && get("C_H") && get("R_H").nodes[1]==="FBM") {
      begin();
      for(const [k,y] of [["R_H",0],["C_H",7]]) {
        const a=get(k), b=list.find(d=>d.sec==="voltage loop" && d.kind==="vcvs" && d.nodes[0]===a.nodes[0] && d.nodes[1]==="0" && d.nodes[3]==="0");
        if(b) { line(b.nodes[2],-7,y,-2); gain(b,-7,y); wire(-2,y,2,y); } else line(a.nodes[0],2,y,-2);
        h(a,2,y); wire(6,y,10,y);
      }
      wire(10,0,10,7); line("FBM",10,3); end("Split feedback");
    }
    for(const d of list.filter(d=>/^E_BUF_/.test(d.id) && !taken.has(d))) {
      begin(); line(d.nodes[2],0,0,-2); gain(d,0,0); line(d.nodes[0],5,0); end("Sense buffer");
    }
    if(get("E_LL")) {
      const f = get("E_LL"), refs = list.filter(d=>/^F_LL_/.test(d.id));
      begin();
      let x=0;
      for(const r of refs) { down(r,x,0,3,true); wire(x,0,x+10,0); x+=10; }
      down("R_LL",x,0,3);
      if(get("C_LL")) {wire(x,0,x+8,0); x+=8; down("C_LL",x,0,3);}
      const y=-6; wire(x,0,x,y,x+5,y); x+=3; v(f,x+4,y-1);
      wire(x+4,y-1,x+4,y-3); line(f.nodes[0],x+4,y-3);
      foot(x+2,y+2);
      if(f.nodes[1]==="REF0") down("V_REF",x+4,y+3,1); else line(f.nodes[1],x+4,y+3);
      end("Load-line feedback");
    }
    /* Compensators supplied only as transfer functions use the actual
       controlled-source realizations, without inventing an op-amp circuit. */
    if(!ea && !vendor) {
      const a=get("V_REF")||get("V_VC");
      if(a && !taken.has(a)) { begin(); down(a,0,0); line(a.nodes[0],0,0); end(a.id==="V_REF"?"Reference":"Fixed command"); }
      for(const cap of list.filter(d=>/^C_XS\d+$|^R_VCA$/.test(d.id))) {
        const n=cap.nodes[0]; begin(); let x=0;
        for(const r of list.filter(d=>d.sec==="voltage loop" && d.kind==="vccs" && d.nodes[1]===n)) {
          v(r,x,2,true); wire(x,0,x,2); foot(x,6);
          line(r.nodes[2],x-2,5,-1); line(r.nodes[3],x-2,3,-2);
          wire(x,0,x+14,0); x+=14;
        }
        down(cap,x,0); line(n,x,0); end(["VCA","VC"].includes(n)?"Compensator output":"Compensator state "+n);
      }
    }
    /* The mirror feeds the impedance that represents the shunt (and its
       inductance). Buffers are explicit so a filter cannot load the shunt. */
    for(const pwm of phases) {
      const s=pwm.id.slice("!D_PWM".length), suffix=phases.length>1 ? " / phase "+(1+Number(s.slice(1))) : "";
      const p=t=>get(t+s), group=select(pwm.sec), currents=group.filter(d=>/^F_CS_/.test(d.id));
      begin();
      let x=0;
      for(const src of currents) { down(src,x,0,3,true); const pitch=Math.max(10,Math.ceil(src.value.length/2)+5); wire(x,0,x+pitch,0); x+=pitch; }
      const sh=p("R_SH")||p("R_RI");
      if(p("L_SH")) {
        wire(x,0,x,3); v(sh,x,3); wire(x,7,x,9); v(p("L_SH"),x,9); foot(x,13);
        wire(x,0,x+8,0); x+=8; down(p("R_SHP"),x,0,3);
      } else down(sh,x,0,3);
      wire(x,0,x,-3); line(sh.nodes[0],x,-3,-1);
      let net=sh.nodes[0];
      /* Trace the control path by connectivity. Each amplifier can feed
         another RC section and each RC node can feed another amplifier. */
      for(;;) {
        const f=group.find(d=>!taken.has(d) && d.kind==="vcvs" && d.nodes[2]===net && d.nodes[3]==="0" && d.nodes[1]==="0");
        const r=group.find(d=>!taken.has(d) && d.kind==="res" && d.nodes[0]===net && /^R_[FA](?:_|$)/.test(d.id));
        if (x>68 && (f||r)) { line(net,x,0,4); end("Current sensing"+suffix); begin(); x=0; port(net,x,0,true); }
        if (f) { wire(x,0,x+5,0); gain(f,x+5,0); x+=10; net=f.nodes[0]; continue; }
        if(r) {
          const cap=group.find(d=>d.kind==="cap" && d.nodes[0]===r.nodes[1] && d.nodes[1]==="0");
          if(!cap) break;
          wire(x,0,x+3,0); h(r,x+3,0); wire(x+7,0,x+10,0); x+=10; down(cap,x,0,4); net=r.nodes[1]; continue;
        }
        break;
      }
      if(p("S_SMP")) {
        const sw=p("S_SMP"), src=p("G_EMU");
        line(net,x,0); end("Current sensing"+suffix); begin();
        line(net,0,0,-2); h(sw,0,0); down(p("V_SMP"),2,2,2);
        wire(4,0,25,0); down(p("C_HOLD"),10,0,3);
        v(src,23,3,true); wire(23,0,23,3); foot(23,7);
        line(src.nodes[2],21,6,-2); line(src.nodes[3],21,4,-2);
        wire(25,0,28,0); gain(p("E_HOLD"),28,0); x=33; net=p("E_HOLD").nodes[0];
      }
      const split=x>25, stretch=(p("!D_ARM")?12:0)+(p("!D_RST")?12:0);
      if(split) {
        line(net,x,0); end((p("S_SMP")?"Valley hold and emulation":"Current sensing and filtering")+suffix);
        begin(); port(net,0,0,true); x=0;
      }
      if(p("V_RAMP")) { wire(x,0,x+5,0); h(p("V_RAMP"),x+5,0,true); x+=9; }
      const run=p("V_RAMP")||split?9:14; wire(x,0,x+run,0); x+=run;
      if(p("V_RAMP")) { wire(x-3,0,x-3,-4); line(pwm.nodes[1],x-3,-4,-2); }
      logic(pwm,x,0); wire(x,2,x-2,2,x-2,5); line(pwm.nodes[2],x-2,5,-2);
      x+=5; let y=1;
      for(const [test,src] of [[p("!D_ARM"),p("V_ARM")],[p("!D_RST"),p("V_DMAX")]]) if(test) {
        wire(x,y,x+7,y); x+=7; logic(test,x,y);
        wire(x,y+2,x-2,y+2); down(src,x-2,y+2,3);
        x+=5; y+=1;
      }
      const ff=p("!D_FF"); wire(x,y,x+7,y); x+=7; logic(ff,x,y-2);
      wire(x,y-2,x-3,y-2,x-3,-7,x-6,-7);
      h(p("V_CK"),x-10,-7,true); wire(x-10,-7,x-14,-7); foot(x-14,-7); line(p("V_CK").nodes[0],x-3,-7,3);
      line(ff.nodes[0],x+5,y-2); line(ff.nodes[1],x+5,y);
      end((split?"Peak PWM":"Current sense and peak PWM")+(stretch?" / duty control":"")+suffix);

      /* Q resets the timing capacitor. A window comparator on the ramp
         generates each delayed event used by the gate latches. */
      const tt=p("G_TT"), marks=group.filter(d=>/^!D_TP_/.test(d.id));
      begin();
      v(tt,0,3,true); wire(0,3,0,0,18,0); foot(0,7);
      line(tt.nodes[2],-2,6,-1); line(tt.nodes[3],-2,4,-2);
      down(p("C_TT"),7,0,3); down(p("S_TT"),18,0,3); line(p("S_TT").nodes[2],16,5,-1);
      const trig=tt.nodes[1]; line(trig,18,0,3);
      let lane=0;
      for (let i=0; i<marks.length; i++) {
        const t=marks[i], tail=t.id.slice(5), lo=get("!D_TL"+tail), hi=get("!D_TH"+tail);
        if(i>0 && i%2===0) { end("Gate timing"+suffix+" / "+(i-1)+"-"+i); begin(); }
        lane=i%2; const a=i>=2?0:40, top=lane*19, mid=lo?2:0;
        const comp=(d,source,cy,high)=>{
          logic(d,a,cy);
          const ts=cy+(high?2:0), vs=cy+(high?0:2);
          line(trig,a,ts,-2);
          wire(a,vs,a-7,vs); h(source,a-11,vs,true); wire(a-11,vs,a-14,vs); foot(a-14,vs);
        };
        const gy=top+(lo?1:0);
        if(lo) comp(lo,"V_TL"+tail,gy+1,false);
        const hy=gy+(lo?8:2); comp(hi,"V_TH"+tail,hy,true);
        const gx=a+14;
        logic(t,gx,gy); line(t.nodes[1],gx,gy,-2);
        if(lo) wire(a+5,gy+2,gx,gy+2);
        wire(a+5,hy+1,gx-6,hy+1,gx-6,gy+2+mid,gx,gy+2+mid);
        if(t.n>(lo?3:2)) line(t.nodes[t.n],gx,gy+4+mid,-1);
        line(t.nodes[0],gx+5,gy+t.n-1);
      }
      end((marks.length>2?"Gate timing / last events":"Trip timer and delayed pulses")+suffix);
      const clocks=group.filter(d=>/^V_(?:CE|SEL)_/.test(d.id));
      if(clocks.length) {
        begin(); let x=0, y=0;
        for(const ck of clocks) {
          const delay=value((/DELAY=(\S+)/.exec(ck.value)||[])[1]);
          down(ck,x,y,2,false,display(delay)+"s"); line(ck.nodes[0],x,y,2);
          x+=11; if(x>=66) { y+=11; x=0; }
        }
        end("Clock events / delay from cycle start"+suffix);
      }
    }
    /* Gate latches, additional OR functions, and optional gate dynamics. */
    const switches=select("gates").filter(d=>/^!D_G_/.test(d.id));
    if(switches.length) {
      begin(); let y=0, x=0, rows=0;
      for(const ff of switches) {
        const name=ff.id.slice(4), drive=get("E_DRV"+name);
        const inputs=ff.nodes.slice(2).map(net=>list.find(d=>d.sec==="gates"&&d!==ff&&d.nodes[0]===net && /^(?:!D_|V_)(?:ON|OFF)_/.test(d.id) && !taken.has(d)));
        if(drive || inputs.some(Boolean)) {
          if (devs.length) { end("Gate latches / "+(++rows)); begin(); } x=0; y=0;
        }
        logic(ff,x,y);
        for(let k=0;k<2;k++) {
          const a=inputs[k], yy=y+2*k;
          if(!a) {line(ff.nodes[2+k],x,yy,-2); continue;}
          if(a.kind==="vsrc") { wire(x,yy,x-4,yy); h(a,x-8,yy,true); foot(x-8,yy); continue; }
          const ty=yy+(k?4:-4)-a.n+1;
          logic(a,x-14,ty); wire(x-9,ty+a.n-1,x-4,ty+a.n-1,x-4,yy,x,yy);
          a.nodes.slice(1).forEach((net,i)=>line(net,x-14,ty+2*i,-2));
        }
        line(ff.nodes[1],x+5,y+2);
        if(!drive) line(ff.nodes[0],x+5,y);
        else {
          wire(x+5,y,x+13,y); gain(drive,x+13,y);
          wire(x+18,y,x+23,y); h("!R_UP"+name,x+23,y); wire(x+27,y,x+43,y);
          wire(x+21,y,x+21,y-5,x+23,y-5); h("!R_DN"+name,x+23,y-5,true);
          wire(x+27,y-5,x+30,y-5,x+30,y); down("C_ISS"+name,x+32,y,4);
          const sw=get("!D_GS"+name); logic(sw,x+43,y); line(sw.nodes[0],x+48,y+1);
          wire(x+43,y+2,x+41,y+2); down("V_VPL"+name,x+41,y+2,2);
        }
        if(drive || inputs.some(Boolean)) {
          end((drive?"Gate drive and threshold":"Gate commands")+" / "+name.slice(1)); begin(); x=0; y=0;
        } else { x+=23; if(x>=69){x=0; y+=10;} }
      }
      end("Gate latches"+(rows?" / "+(++rows):""));
    }
    const pop=get("!D_POP");
    if(pop) {
      begin(); logic(pop,0,0); line(pop.nodes[0],5,1);
      if(get("V_CKP")) {wire(0,0,-10,0); down("V_CKP",-10,0,3); }
      else line(pop.nodes[1],0,0,-2);
      wire(0,2,-2,2); down("V_POP",-2,2,2);
      end("POP trigger");
    }
    /* The pin order in the .SUBCKT call is independent of physical
       placement. Slope, feedback, gate drive and bootstrap branches go by
       their pins. Vendor subcircuits are carried in the simulator text. */
    if(vendor && o && o.subs) {
      const icLayout = (d,left,right,w) => {
        const M=o.subs[d.sub], pins=[], g=[], loc={};
        const bot=grid(Math.max(...Object.values(left),...Object.values(right))+3);
        g.push(...poly([[120,-300],[grid(w)-120,-300],[grid(w)-120,bot],[120,bot],[120,-300]]));
        for (const [side,rows] of [[0,left],[1,right]]) for(const [name,y] of Object.entries(rows)) {
          const i=M.pins.indexOf(name), x=side*w;
          if(i<0) err("Unknown "+d.sub+" pin "+name);
          pins.push([name,i+1,grid(x),grid(y),side?"r":"l"]);
          g.push(seg(grid(x),grid(y),grid(x+(side?-1:1)),grid(y)));
          loc[name]={x,y,net:d.nodes[i],dir:side?1:-1};
        }
        if (pins.length!==M.pins.length || new Set(pins.map(p=>p[1])).size!==pins.length) err("Check "+d.sub+" pin map");
        const sym=def("cs_device_"+d.sub.toLowerCase(),d.sub+" embedded model",g,pins,"X","<nodelist> %VALUE%");
        put(d,sym,0,0,"ic");
        const tag = name=>{ const a=loc[name]; line(a.net,a.x,a.y,2*a.dir); };
        const branch=(name,id,space=5)=>{
          const a=loc[name], r=get(id), rev=r.nodes[0]!==a.net;
          if (r.nodes[rev?1:0]!==a.net) err("Check "+name+" connection for "+id);
          const t=a.x+a.dir*space;
          wire(a.x,a.y,t,a.y); h(id,a.dir<0?t-4:t,a.y,a.dir<0?!rev:rev);
          const b=t+a.dir*4; line(r.nodes[rev?0:1],b,a.y,3*a.dir);
        };
        return {loc,tag,branch};
      };
      for(const d of list.filter(d=>d.sub==="ISL74420_CHIP")){
        begin();
        const {tag,branch}=icLayout(d,{PVIN:0,VCC:8,VCCEXT:16,OUTEN:24,CLKIN:32,OSCTUNE:40,GND_pin:48},
          {CLKOUT0:0,CLKOUT1:8,CLKOUT2:16,CLKOUT3:24,READY_pin:36,CONFIG_ERROR:48},20);
        tag("PVIN"); branch("VCC","C_VCC_UCLK",8);
        wire(0,16,-4,16,-4,8);wire(0,24,-4,24,-4,16);line("VCC_UCLK",-4,8,-1);
        if(get("V_CLKIN_UCLK"))branch("CLKIN","V_CLKIN_UCLK");else tag("CLKIN");
        branch("OSCTUNE","R_TUNE_UCLK");tag("GND_pin");
        for(const k of ["CLKOUT0","CLKOUT1","CLKOUT2","CLKOUT3","READY_pin","CONFIG_ERROR"])tag(k);
        end("ISL74420SLH / startup clock and enable");
      }
      for(const d of list.filter(d=>d.sub==="ISL73847")) {
        begin();
        const u=d.id.slice(1), r=k=>k+u, lead=u==="_U1", N=16;
        const {loc,tag,branch}=icLayout(d,
          {VDD:0,EN:6,SYNC_I:12,SYNC_O:18,FS:24,SLOPE:30,SS:41,VREF:47,DROOP:54,VFBP:61,VFBN:68,COMP:74},
          {VCC1:0,VCC2:6,PWM1:13,ISEN1P:22,ISEN1N:28,PWM2:34,ISEN2P:43,ISEN2N:49,IMON:55,PG:61,_FLT:68,GND:74},N);
        if(lead) {
          line("IN",-15,0,-3); h("R_EN1",-15,0); wire(-11,0,-8,0,-8,6); tag("VDD");
          wire(0,6,-11,6); h("R_EN2",-15,6,true); wire(-15,6,-18,6); foot(-18,6);
          /* The input divider starts at VIN. Use its own name at the midpoint. */
          line("EN",-8,3,-2);
        } else { tag("VDD"); tag("EN"); }
        if(get(r("V_CLK"))) branch("SYNC_I",r("V_CLK")); else if(lead && get("R_IDLE"))branch("SYNC_I","R_IDLE");else tag("SYNC_I"); branch("SYNC_O",r("R_SYNC")); branch("FS",r("R_FS"));
        branch("SLOPE",r("R_SLOPE")); wire(-3,30,-3,35,-5,35); h(r("C_SLP"),-9,35,true); wire(-9,35,-12,35); port("0",-12,35);
        branch("SS",r("C_SS")); branch("VREF",r("C_VREF"),9);
        wire(0,47,-7,47); wire(0,54,-7,54);
        if(get(r("R_DROOP"))){wire(-7,47,-7,48); v(r("R_DROOP"),-7,48); wire(-7,52,-7,54);}
        else if(loc.VREF.net===loc.DROOP.net)wire(-7,47,-7,54);else line(loc.VREF.net,-7,47,-2);
        if(get(r("C_DROOP"))) {
          if(get(r("R_RC_DROOP"))) {
            wire(-7,54,-11,54); h(r("R_RC_DROOP"),-15,54,true); wire(-15,54,-20,54);
            h(r("C_DROOP"),-24,54,true); line(loc.VFBN.net,-24,54,-3);
          } else branch("DROOP",r("C_DROOP"),9);
          wire(-7,54,-7,57); line(loc.DROOP.net,-7,57,-2);
        } else line(loc.DROOP.net,-7,54,-2);
        if(lead) {
          branch("VFBP","R_TOP",13); wire(-5,61,-5,62); v("R_BOT",-5,62); wire(-5,66,-5,68);
          wire(-8,61,-8,58); line(loc.VFBP.net,-8,58,-2);
          branch("VFBN","R_VFBN",13); wire(-9,68,-9,70); line("VFBN",-9,70,-1);
          wire(0,74,-15,74); line("COMP",-15,74,-2); compToGround(-15,74);
        } else { tag("VFBP"); tag("VFBN"); tag("COMP"); }
        wire(N,6,N+3,6,N+3,0); branch("VCC1",r("C_VCC"),7); line(loc.VCC1.net,N+3,6);
        for (const k of ["PWM1","PWM2"]) {
          branch(k,r("R_"+k),8); const y=loc[k].y;
          wire(N+4,y,N+4,y+4); line(loc[k].net,N+4,y+4);
        }
        for(const k of ["ISEN1P","ISEN1N","ISEN2P","ISEN2N"]) tag(k);
        branch("IMON",r("R_IMON")); branch("PG",r("R_PG"));
        if(lead){branch("_FLT","R_FLT",8); wire(N+4,68,N+4,71); line("FLT",N+4,71);} else tag("_FLT");
        tag("GND");
        end("ISL73847 / "+u.slice(1)+(lead?" leader / feedback and compensation":" follower"));
      }
      for(const d of list.filter(d=>d.sub==="ISL73041")) {
        begin();
        const u=d.id.slice(1), r=k=>k+u, N=13;
        const {loc,tag,branch}=icLayout(d,
          {VDD:0,AVCC:6,EN:12,PWM:18,_FLT:24,RDU:30,RDL:36,FB:42,SGND:48},
          {BOOT:0,UGH:8,UGL:14,PHS:22,LGH:28,LGL:34,PVCC:40,PGND:46},N);
        tag("VDD"); branch("AVCC",r("C_AVCC"),7); wire(0,12,-4,12,-4,6); tag("PWM");
        const rc=get(r("R_RC_FLT"));
        let a=-9; wire(0,24,a,24); wire(-4,24,-4,21); line("FLT",-4,21,-2);
        if(rc){ h(rc,a-4,24,true);wire(a-4,24,a-9,24);a-=9; }
        h(r("C_FLT"),a-4,24,true); wire(a-4,24,a-7,24); foot(a-7,24);
        branch("RDU",r("R_DU")); branch("RDL",r("R_DL"));
        branch("FB",r("R_FB1"),10); down(r("R_FB2"),-7,42,3); tag("SGND");
        branch("BOOT",r("C_BOOT"));
        const m=/^X(\d+)$/.exec(loc.PHS.net);
        if(!m) err("Missing driver phase for "+d.id);
        const i=m[1];
        for (const [prefix,y,which] of [["U",8,"1"],["L",28,"2"]]) {
          for (const [key,yy] of [["GH",y],["GL",y+6]]) {
            const resistor=get(r("R_"+prefix+key));
            if(resistor) { wire(N,yy,N+4,yy); h(resistor,N+4,yy); wire(N+8,yy,N+12,yy); }
            else wire(N,yy,N+12,yy);
          }
          const name="_Q"+which+"_"+i, rg=get("R_G"+name);
          wire(N+12,y+6,N+12,y,N+15,y); h(rg,N+15,y);
          wire(N+19,y,N+23,y);
          if (which==="1") {
            wire(N+23,y,N+32,y); wire(N+23,y,N+23,y+5); v("C_ISS"+name,N+23,y+5);
            wire(N+23,y+9,N+23,22); wire(N,22,N+31,22,N+31,y+4,N+32,y+4);
            line(loc.PHS.net,N+31,22,3);
            const e=get("E_GS"+name); put(e,triangle(false,true),N+32,y,"amp","Vgs"); line(e.nodes[0],N+41,y+2);
          } else {down("C_ISS"+name,N+23,y,4); line(rg.nodes[1],N+23,y);}
        }
        branch("PVCC",r("C_PVCC"),10); wire(N+5,40,N+5,43); line(loc.PVCC.net,N+5,43); tag("PGND");
        end("ISL73041 / "+u.slice(1)+" / gate pair Q1_"+i+" and Q2_"+i);
      }
    }
    return cells;
  }

  // Four-terminal current amplifier as in the SIMPLIS source library, cccs_3.
  // Its own 0 V sensor carries CP to CN. The gain is in A/A; R_RI (or the
  // sensed impedance) in the PWM circuit still sets the transimpedance.
  const cccsDeck = ["<ref> <nodelist> V%REF%$TP_CCCS vars: gain=%VALUE%",
    ".subckt V%REF%$TP_CCCS 1 2 3 4", ".node_map P 1",".node_map N 2",".node_map CP 3",".node_map CN 4",
    "F1 1 2 V1 {{gain}}","V1 3 4 0",".ends"].join("\n");
  function cccsSymbol(east,mirror){
    // Use pre-oriented variants so that all property coordinates and text remain horizontal.
    const name="cccs_3"+(east?"_inline":"")+(mirror?"_flip":"");if(SYM[name])return name;
    // The standard cccs_3 uses the upper left of its triangle, not the
    // center between CP and CN, as the N0 instance origin. The editor may
    // use the library definition even if the sheet embeds a symbol.
    const tr=(i,j)=>name==="cccs_3"?[i,j]:east?[j-240,(mirror?-1:1)*(i+120)]:[(mirror?-1:1)*(i+120),j-240];
    const draw=poly([[0,0],[360,240],[0,480],[0,0]].map(p=>tr(...p))).concat(
      ...[[[-120,120],[60,120],[60,360],[-120,360]],[[36,204],[60,240],[84,204]],
          [[240,120],[240,168]],[[240,312],[240,360]],[[156,168],[156,312]],
          [[144,288],[156,312],[168,288]]].map(pp=>poly(pp.map(p=>tr(...p)))),
      [cir(...tr(240,216),48),cir(...tr(240,264),48)]);
    const pins=[["P",1,...tr(240,120)],["N",2,...tr(240,360)],["CP",3,...tr(-120,120)],["CN",4,...tr(-120,360)]];
    const fix=(k,v)=>[k,v,"hidden",{locked:true}];
    const props=[["MODEL","X","hidden"],fix("TYPE","F"),fix("SIMULATOR","DUAL"),fix("SIMPLIS_TEMPLATE",cccsDeck),
      fix("TEMPLATE","<ref> <nodelist> %REF%$TP_CCCS params: gain=<value> <pinnames>\n.subckt %REF%$TP_CCCS 1 2 3 4\nF1 1 2 V1 {{gain}} <paramsvalue>\nV1 3 4 0\n.ends"),
      ["REF","F?","at:0:-145"],["VALUE","1","at:0:-35"]];
    SYM[name]={says:"Current Controlled Current Source",kind:"sense",draw,pins,props,box:boxOf(draw,pins)};
    return name;
  }
  function attachCurrentAmps(D,cells,o){
    const amps=[];D.currentAmps=amps;
    if(o.discreteSense)return;
    function hit(a,b){
      // Include endpoint contacts and allow the two input leads to meet their source wires.
      const clear=a.kind==="wire"&&b.kind==="wire"?0:18;
      for(let i=0;i<2;++i)if(Math.min(a.box[i+2],b.box[i+2])+clear<Math.max(a.box[i],b.box[i]))return false;
      return true;
    }
    for(const f of D.devs){
      if(f.kind!=="cccs"||!/^F_CS_/.test(f.id)||f.nodes[0]!=="0")continue;
      const [id,k]=f.value.split(" ");
      if(!/^V_S_/.test(id)||!Number.isFinite(value(k)))continue;
      // A reader used by more than one branch must remain visible to the other dependent sources.
      if(D.devs.some(d=>d!==f&&d.value&&d.value.split(" ").includes(id)))continue;
      const block=cells.find(c=>c.devs.some(d=>d.kind==="amm"&&d.id===id));
      if(!block)continue;
      const C=block.C,op=C.ops.find(op=>op[0]==="add"&&op[4].REF===id);
      if(!op||!/^cs_amm_[es]$/.test(op[1]))continue;
      const east=op[1]==="cs_amm_e",x=op[2]+(east?240:0),y=op[3]+(east?0:240);
      const old=C.boxes.filter(b=>b.who!==id);
      function place(mirror){
        const fresh=new Cell(),sym=cccsSymbol(east,mirror),sgn=mirror?-1:1;
        const pt=(u,v)=>[x+u*GRID,y+v*GRID],wire=(...pts)=>fresh.wire(...pts.map(t=>pt(...t)));
        const set={REF:f.id,VALUE:k,STUDIO_READER:id},pos={};
        // Retain the conductor coordinates. Move the stock instance origin
        // and express its two text locations relative to that new origin.
        const ox=sym==="cccs_3"?120:0,oy=sym==="cccs_3"?-240:0;
        fresh.ops.push(["add",sym,x+ox,y+oy,set,pos]);
        // Bound the triangular tip separately. The two output leads run alongside it.
        for(const [near,far,half] of [[0,360,240],[360,480,80]]) {
          const lo=mirror?-far:near,hi=mirror?-near:far;
          if(east)fresh.ext("body",f.id,x-half,y+lo,x+half,y+hi);
          else fresh.ext("body",f.id,x+lo,y-half,x+hi,y+half);
        }
        if(east){
          wire([-1,0],[-2,0]);wire([1,0],[2,0]);
          if(!mirror){wire([-1,3],[-1,4]);fresh.gnd(...pt(-1,4));wire([1,3],[1,4],[2,4]);fresh.flag(f.nodes[1],...pt(2,4),false);}
          else{wire([-1,-3],[-3,-3]);fresh.gnd(...pt(-3,-3));wire([1,-3],[2,-3]);fresh.flag(f.nodes[1],...pt(2,-3),false);}
        }else{
          wire([0,-1],[0,-2]);wire([0,1],[0,2]);
          wire([sgn*3,-1],[sgn*5,-1]);fresh.gnd(...pt(sgn*5,-1));
          wire([sgn*3,1],[sgn*4,1]);fresh.flag(f.nodes[1],...pt(sgn*4,1),mirror);
        }
        for(const key of ["REF","VALUE"]){
          const w=tw(set[key]),ref=key==="REF";
          const dx=east?-Math.round(w/2):mirror?95:-w-95,dy=east?(mirror?(ref?129:242):(ref?-161:-48)):(ref?-42:76);
          pos[key]="at:"+(dx-ox)+":"+(dy-oy);fresh.ext("text",f.id,x+dx,y+dy-90,x+dx+w,y+dy+20);
        }
        if(fresh.boxes.some((a,idx)=>old.some(b=>{
          if(idx<=3&&b.kind==="wire"&&
             (east?b.box[1]===y&&b.box[3]===y:b.box[0]===x&&b.box[2]===x))return false;
          return hit(a,b);
        })))return false;
        C.ops.splice(C.ops.indexOf(op),1,...fresh.ops);
        C.boxes=old;
        for(const q of fresh.boxes)C.ext(q.kind,q.who,...q.box);
        f.currentAmp=true;block.devs.push(f);amps.push({ref:f.id,reader:id,gain:k,net:f.nodes[1]});
        return true;
      }
      place(false)||place(true);
    }
  }
  function sheet(text, o) {
    o = o || {};
    const bundled=P.renesas.separate(text,o.subs); text=bundled.top;
    const compact=o.discreteCaps?{text,banks:[]}:bankDeck(text), D=devices(compact.text,o.subs), S=new Sheet(), W=o.wide||10680, cells=[],blocks=[];
    const custom=powerLayout(D,o);attachCurrentAmps(D,custom,o);
    const probes=probeLayout(D,o), controls=controlLayout(D,o);
    custom.splice(1,0,...probes);custom.push(...controls);
    const consumed=new Set(custom.flatMap(b=>b.devs)), rest=D.devs.filter(d=>!consumed.has(d));
    for (const {sec,C,devs} of custom) {
      const w=up(Math.max(tw(sec)+240,C.box[2]-C.box[0])+720), h=up(C.box[3]-C.box[1]+960);
      blocks.push({sec,w,h,items:[{C,dx:up(-C.box[0]+120),dy:up(540-C.box[1])}],devs});
    }
    const Q=plan(rest.concat([{sec:"external",kind:"chip",nodes:[...new Set(Array.from(consumed).flatMap(d=>d.nodes))]}]),D.secs);
    for(const d of rest)for(const n of d.nodes)if(consumed.size&&Array.from(consumed).some(q=>q.nodes.includes(n)))Q.touch.set(n,9);
    const residual=D.secs.filter(s=>rest.some(d=>d.sec===s));
    for (const sec of residual) {                    // every section as a block of its own: its cells from left to right, line by line, under its title
      let x = 0, y = 480, deep = 0, wide = tw(sec) + 240; const items = [];
      for (const u of Q.units.filter(u => u.sec === sec)) {
        const C = u.type === "row" ? drawRow(u, Q.touch) : drawGate(u.d, o.subs), w = up(C.box[2] - C.box[0]) + 480, h = up(C.box[3] - C.box[1]) + 360;
        if (x > 0 && x + w > W) { x = 0; y += deep; deep = 0; }
        items.push({ C, dx: up(x - C.box[0]), dy: up(y - C.box[1]) }); x += w; deep = Math.max(deep, h); wide = Math.max(wide, x);
      }
      blocks.push({ sec, items, w: up(wide) + 600, h: y + deep + 360 });
    }
    const CAP = 46000, AIM = 1.8, size = ww => { let x = 0, y = 0, deep = 0, w = 0; for (const B of blocks) { if (x > 0 && x + B.w > ww) { x = 0; y += deep; deep = 0; } x += B.w; deep = Math.max(deep, B.h); w = Math.max(w, x); } return [w, y + deep]; };
    const off = ww => { const [w, h] = size(ww); return Math.abs(Math.log(w/h/AIM)); };
    let WW = o.across;
    if (!WW) {                                     // the width of a band: every run of neighbouring blocks is a candidate
      WW = CAP; let best = off(CAP), at = CAP;
      for (let i = 0; i < blocks.length; i++) { let s = 0; for (let j = i; j < blocks.length; j++) { s += blocks[j].w; if (s > CAP) break; const e = off(s); if (e < best - 1e-9 || (Math.abs(e - best) <= 1e-9 && s > at)) { best = e; at = s; } } }
      if (off(CAP) - best > 0.1) WW = at;
    }
    let bx = 0, by = 0, band = 0;                  // the blocks from left to right, band by band
    for (const B of blocks) {
      if (bx > 0 && bx + B.w > WW) { bx = 0; by += band; band = 0; }
      let first = true;
      for (const { C, dx, dy } of B.items) { const X0 = bx + dx, Y0 = by + dy;
        for (const op of C.ops) {
          if (op[0] === "add") { const set = Object.assign({}, op[4]), place = Object.assign({}, op[5]); if (first) { first = false; set.NOTE = B.sec.toUpperCase(); place.NOTE = "at:" + (bx - (op[2] + X0)) + ":" + (by + 120 - (op[3] + Y0)); } S.add(op[1], op[2] + X0, op[3] + Y0, set, place); }
          else if (op[0] === "wire") S.wire(...op.slice(1).map(p => [p[0] + X0, p[1] + Y0]));
          else if (op[0] === "net") S.net(op[1], op[2] + X0, op[3] + Y0, op[4]); else S.gnd(op[1] + X0, op[2] + Y0);
        }
        cells.push({ sec: B.sec, boxes: C.boxes.map(q => ({ kind: q.kind, who: q.who, box: [q.box[0] + X0, q.box[1] + Y0, q.box[2] + X0, q.box[3] + Y0] })).concat(cells.some(c => c.sec === B.sec) ? [] : [{ kind: "text", who: "title " + B.sec, box: [bx, by + 30, bx + tw(B.sec), by + 140] }]) });
      }
      bx += B.w; band = Math.max(band, B.h);
    }
    const bankInfo=compact.banks.length?["Native output capacitors use per-unit C, ESR, ESL and QTY. RLK=1e12 Ohm per capacitor at levels 2 and 3.",
     "The capacitor voltage IC is retained. The native model initializes internal ESL current itself. For all branch ICs, use discrete capacitors."]:[];
    S.f11 = window11(D, probeComments(D,o).concat(bankInfo,D.currentAmps.length?["* F_CS current amplifiers include the 0 V branch sensor. Each gain is in A/A.",
      "* R_RI or the shunt network converts the summed current into voltage.",
      ...D.currentAmps.map(a=>"* "+a.ref+" drives "+a.net+" at "+a.gain+" A/A. Equivalent netlist reader "+a.reader+".")]:[],o.more||[]));
    S.f11 += bundled.models;
    return { text: S.text(), cells, sheet: S, devs: D.devs, secs: blocks.map(b=>b.sec), residual, banks:compact.banks, currentAmps:D.currentAmps, blocks };
  }
  /* Is the sheet the netlist? Every device line of the netlist against the line that the sheet's part will write: the same name, the same nets, the
     same words behind them (numbers by their value). Gives the list of what differs, empty if nothing does. */
  function differs(text, sheetText, subs) {
    const bundled=P.renesas.separate(text,subs);text=bundled.top;
    if(sheetText.includes('name="multi_level_cap_qty"'))text=bankDeck(text).text;
    const D = devices(text, subs), R = read(sheetText), out = R.faults.slice(), map = new Map(), back = new Map();
    if(bundled.models&&!R.f11.endsWith(bundled.models))out.push("Modified or missing Renesas model in F11");
    const lines = text.replace(/\r/g, "").replace(/\n\+ /g, " ").split("\n").filter(l => l && l[0] !== "*" && l[0] !== "."), mine = new Map(R.lines.map(l => [l.split(" ")[0], l]));
    const names = new Map(); for (const l of text.replace(/\r/g, "").split("\n")) { const m = /^\.NODE_MAP (\S+) (\d+)$/.exec(l); if (m) names.set(m[2], m[1]); }
    if (lines.length !== R.lines.length) out.push("the netlist has " + lines.length + " devices, the sheet " + R.lines.length);
    for (const l of lines) { const w = l.split(" "), id = w[0].startsWith("!R_") ? "!R_PWL_" + w[0].slice(3) : w[0], m = mine.get(id); if (!m) { out.push("not on the sheet: " + w[0]); continue; }
      const v = m.split(" "); if (v.length !== w.length) { out.push("another line for " + w[0] + ": " + m); continue; }
      const device=D.devs.find(d=>d.id===w[0]), pins=device.nodes.length+(["sw","gate"].includes(device.kind)?1:0);
      for (let i = 1; i < w.length; i++) { const a = w[i], b = v[i];
        if (device.kind==="transformer"?i>=2&&(i-2)%3!==2:i<=pins) {
          const want=names.get(a)||"N"+a;
          if ((a==="0")!==(b==="0")||a!=="0"&&b!==want&&!/^#\d+$/.test(b))
            out.push(w[0]+": expected "+(a==="0"?"ground":want)+" at pin "+i+", read "+b);
          if ((map.has(a)&&map.get(a)!==b)||(back.has(b)&&back.get(b)!==a))
            out.push(w[0]+": split or shorted net "+want+" at pin "+i);
          map.set(a,b);back.set(b,a);continue;
        }
        const eq = (p, r) => isFinite(value(p)) && isFinite(value(r)) && Math.abs(value(p) - value(r)) <= 1e-12*Math.abs(value(p));
        if (a !== b && !eq(a, b) && !(/^IC=/.test(a) && /^IC=/.test(b) && eq(a.slice(3), b.slice(3)))) out.push(w[0] + ": " + b + " in place of " + a); }
    }
    csVerifyProbes(D,R,out); return out;
  }

  // Render the same instances, pin coordinates, wire segments and property offsets used in the SXSch.
  // Text widths, automated flag position and junction dots are estimates in the browser.
  function preview(R,index=-1) {
    const s=R.sheet, esc=t=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),
      e=[], degree=new Map(), wires=s.pieces(), hit=p=>degree.set(p.join(),1+(degree.get(p.join())||0));
    const txt=(x,y,t,cls="",align="start")=>e.push('<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" class="cs-'+cls+'">'+esc(t)+'</text>');
    const paths=[];
    for(const [a,b] of wires){paths.push("M"+a.join(" ")+"L"+b.join(" "));hit(a);hit(b);}
    e.push('<path class="cs-line" d="'+paths.join("")+'"/>');
    for(const p of s.parts){
      const b=SYM[p.symbol],kind=b.kind,cls=kind==="flag"?"port":kind==="probe"?"meter":"body",d=[];
      e.push('<g transform="translate('+p.x+' '+p.y+')"><title>'+esc([p.set.REF,p.set.VALUE,p.set.GRAPH_NAME,p.set.TEXT].filter(Boolean).join("  ")||b.says)+'</title>');
      for(const a of b.draw)if(a[0]==="s")d.push("M"+a[1]+" "+a[2]+"L"+a[3]+" "+a[4]);else e.push('<circle class="cs-'+cls+'" cx="'+a[1]+'" cy="'+a[2]+'" r="'+a[3]+'"/>');
      e.push('<path class="cs-'+cls+'" d="'+d.join("")+'"/>');
      for(const [k,i,x,y,lab] of b.pins){hit([x+p.x,y+p.y]);if(lab)txt(x+(lab==="r"?-150:150),y+26,k,"pin",lab==="r"?"end":"start");}
      const keys=new Set(b.props.map(a=>a[0]).concat(Object.keys(p.set)));
      for(const k of keys){
        const prop=b.props.find(a=>a[0]===k),at=p.place[k]||(prop&&prop[2])||"hidden",v=p.set[k]??(prop&&prop[1]);
        if(!v||at==="hidden")continue;
        if(at==="left"||at==="right"){const left=at==="left";txt(left?-215:215,29,v,"net",left?"end":"start");continue;}
        const [,x,y]=at.split(":").map(Number);
        const capTag=kind==="bank"&&["ESR","ESL","QTY"].includes(k);
        txt(x,y,(capTag?k+"=":"")+v,k==="NOTE"?"title":k==="REF"?"ref":k==="GRAPH_NAME"?"plot":k==="TEXT"?"ratio":"val");
      }
      e.push("</g>");
    }
    for(const [p,count] of degree)if(count>2){const [x,y]=p.split(",");e.push('<circle cx="'+x+'" cy="'+y+'" r="27" fill="#08784d"/>');}
    const bs=(index>=0?[R.cells[index]]:R.cells).flatMap(c=>c.boxes.map(b=>b.box)), min=i=>Math.min(...bs.map(a=>a[i])),max=i=>Math.max(...bs.map(a=>a[i]));
    const x=min(0)-280,y=min(1)-220,w=max(2)-x+280,h=max(3)-y+300;
    return {w,h,svg:'<svg class="cs-paper" xmlns="http://www.w3.org/2000/svg" viewBox="'+[x,y,w,h].join(" ")+'" width="'+Math.round(w/8)+'" height="'+Math.round(h/8)+'" role="img" aria-label="SIMPLIS schematic layout">'+
      '<style>.cs-paper text{font:96px Arial,sans-serif;fill:#1d2938}.cs-paper .cs-title{font-weight:700;font-size:104px;fill:#143453;letter-spacing:2px}.cs-line,.cs-port,.cs-body,.cs-meter{fill:none;stroke-linejoin:round;stroke-linecap:round;stroke-width:11}.cs-line{stroke:#08784d}.cs-body,.cs-meter,.cs-port{stroke:#bc3131}.cs-paper .cs-pin{font-size:78px}.cs-paper .cs-net{font-weight:600;fill:#125348}.cs-paper .cs-ref,.cs-paper .cs-plot{font-weight:bold}.cs-paper .cs-ratio{font-size:79px}.cs-paper .cs-val{fill:#344557}</style><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="white"/>'+e.join("")+'</svg>'};
  }

  P.sxsch = { preview, bankDeck, csBodePlan, Sheet, read, two, gate, chip, SYM, GRID, LEN, tw, up, value, short, devices, plan, sheet, differs, window11 };
});

