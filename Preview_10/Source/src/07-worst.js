
/* worst.js - the worst case of a voltage loop over the spread of its parts (Chapter 30). A port of the class Worst of
   pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { fmin, linspace, crossover } = P;
  const err = text => { throw new Error(text); };

  /* The assumptions of Table 30.1; use those of your parts. name: [tolerance, drift by temperature, bias and age], each a
     pair of factors on the nominal value. */
  const SPREADS = {
    C: [[0.80, 1.20], [0.80, 1.10]],               // output capacitor, polymer tantalum
    Rc: [[0.50, 1.00], [1.00, 2.00]],              // its ESR, the limit of the data sheet as nominal value
    Ccer: [[0.90, 1.10], [0.85, 1.15]],            // ceramic capacitors beside it, X7R: +-15 % over temperature, around the value at their voltage
    Rcer: [[0.50, 1.00], [1.00, 2.00]],            // their ESR
    L: [[0.80, 1.20], [0.90, 1.00]],               // inductor with a powder core at its current
    Lg: [[0.90, 1.10], [0.95, 1.00]],              // inductance of a gapped core (flyback transformer)
    Lm: [[0.75, 1.25], [1.00, 1.00]],              // magnetizing inductance without a gap
    Llk: [[0.70, 1.30], [1.00, 1.00]],             // leakage inductance
    Ri: [[0.97, 1.03], [0.98, 1.02]],              // current sense
    Se: [[0.80, 1.20], [1.00, 1.00]],              // ramp generator
    Fs: [[0.90, 1.10], [1.00, 1.00]],              // clock
    td: [[0.50, 2.00], [1.00, 1.00]],              // delay from the comparator to the switch
    R1: [[0.999, 1.001], [0.99575/0.999, 1.00425/1.001]], R2: [[0.999, 1.001], [0.99575/0.999, 1.00425/1.001]], C1: [[0.95, 1.05], [0.98, 1.02]], C2: [[0.95, 1.05], [0.98, 1.02]],     // parts around the error amplifier
    kr: [[0.80, 1.20], [0.80, 1.40]],              // all resistances of windings and switches together
    VF: [[0.90, 1.10], [0.75, 1.15]]               // drop of the rectifiers
  };

  // Use the point plot's low edge everywhere. The upper edge approaches fs/2
  // from below to avoid evaluating exactly on the sampling discontinuity.
  // The peak is an estimate over this finite interval, not a bound outside it.
  const zoBand = Fs => [Fs/5000, Fs*(0.5 - 1e-9)];
  function peaksOf(e, _fx, npts) {
    const T = e.Ts || e.T, Fs = 1/T, [a, b] = zoBand(Fs);
    const z = f => {
      const value = e.Zo(P.jw(f)).abs();
      if (!Number.isFinite(value)) err("The output impedance is unresolved at " + f + " Hz.");
      return value;
    };
    // The multiplier frequencies bracket narrow resonances. Resolve the last
    // few percent geometrically, including peaks tending to a negative real pole.
    const seed = P.logspace(a, b, npts || 64).concat(P.rings(e.multipliers(), e.T || T, a, b));
    for (let offset = .01; offset > 1e-9; offset *= .1) seed.push(Fs*(.5 - offset));
    const f = [...new Set(seed)].sort((u, v) => u - v), y = f.map(z);
    const out = [[y[0], a], [y[y.length - 1], b]];
    for (let i = 1; i < f.length - 1; i++) {
      if (y[i - 1] > y[i] || y[i + 1] >= y[i]) continue;
      // Fit the peak in a local coordinate so tolerance scales with bandwidth.
      const lo = f[i - 1], span = f[i + 1] - lo;
      const [x, objective] = fmin(u => -z(lo + u*span), 0, 1, 1e-7, 32);
      out.push(-objective > y[i] ? [-objective, lo + x*span] : [y[i], f[i]]);
    }
    return out.sort((p, q) => q[0] - p[0]);
  }
  const peakZo = (e, fx, npts) => peaksOf(e, fx, npts)[0][0];
  const random = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; };

  const FEW = 512, UNSTABLE = "the loop is unstable";                       // up to so many corners the search looks at all of them
  /* build(values) makes the design and returns {c: converter, comp, opt: further arguments of exact()}. nominal: {name:
     value}; limits: {name: [low, high]} or {name: [[low, high], [low, high]]}, the tolerance and the drift that all units
     share; at: the operating points, [{name: value}, ...]. Quantities: fx (crossover, high is bad) and slow (the same, low
     is bad), pm (degrees, at the crossover), gm (dB), zo (peak of the closed loop's |Zo|, Ohm). An unstable loop has a
     negative gm, the change in gain that would make it stable, and an infinite zo. A corner without an operating point has
     margins of -Infinity. Where the gain comes back above 0 dB, behind the crossover, the phase margin jumps from corner to
     corner, and no search can follow it: later() has the smallest one of these among all corners that were looked at. */
  class Worst {
    constructor(build, nominal, limits, at, onlook) {
      this.build = build; this.values = Object.assign({}, nominal); this.at = (at || [{}]).map(a => Object.assign({}, a)); this.names = Object.keys(limits); this.tol = {}; this.drift = {}; this.onlook = onlook || null;
      for (const k of this.names) {
        if (!(k in this.values)) err("a spread is given for " + k + ", which is not among the nominal values");
        const v = Array.isArray(limits[k][0]) ? limits[k] : [limits[k], [1, 1]];
        for (const [lo, hi] of v) if (!(lo > 0 && lo <= 1 && hi >= 1 && isFinite(hi))) err("the spread of " + k + " is a pair of factors around 1, such as 0.8 and 1.2");
        [this.tol[k], this.drift[k]] = v;
      }
      this.bad = { fx: "high", slow: "low", pm: "low", gm: "low", zo: "high" }; this.seen = new Map(); this.why = new Map(); this.found = {}; this.first = {};
    }
    factor(name, t, d) { let f = 1; for (const [x, [lo, hi]] of [[t, this.tol[name]], [d, this.drift[name]]]) f *= x >= 0 ? 1 + x*(hi - 1) : 1 - x*(lo - 1); return f; }       // tolerance at t, drift at d, both from -1 to 1
    set(k, t, d) { t = t || {}; d = d || t; const p = Object.assign({}, this.values, this.at[k]); for (const n of this.names) p[n] = p[n]*this.factor(n, t[n] || 0, d[n] || 0); return p; }
    key(k, t, d) { return k + "|" + this.names.map(n => (t[n] || 0) + "," + (d[n] || 0)).join(";"); }
    look(k, t, d) {                                // all quantities at one set of values
      t = t || {}; d = d || t; const key = this.key(k, t, d);
      if (this.seen.has(key)) return this.seen.get(key);
      const lost = {}; for (const q in this.bad) lost[q] = this.bad[q] === "low" ? -Infinity : Infinity;
      let out = lost;
      P.collect(() => {
        try {
          const made = this.build(this.set(k, t, d)), e = made.c.exact(made.comp, made.opt);
          out = Object.assign({}, lost);
          const { fx, pm, all } = crossover(e, { npts: 120 }), away = x => Math.abs(x - 360*Math.round(x/360));
          if (isFinite(fx)) Object.assign(out, { fx, slow: fx, pm });
          if (e.stable()) { Object.assign(out, { gm: 20*Math.log10(e.gainMargin(800)[0]), zo: peakZo(e, fx) }); if (all.length > 1) out.later = Math.min(...all.slice(1).map(c => away(c[1]))); }
          else { this.why.set(key, UNSTABLE); out.gm = this.short(made); }
          const mode = P.Switched && e instanceof P.Switched ? true : e.ccm; if (typeof mode === "boolean") out.ccm = mode;      // the mode of conduction, if the converter can have both
        } catch (e) { if (e instanceof TypeError || e instanceof ReferenceError) throw e; this.why.set(key, e.message); out = lost; }
      });
      this.seen.set(key, out);
      if (this.onlook) this.onlook(this.seen.size);
      return out;
    }
    /* The gain margin in dB of a loop that is unstable: how far the gain has to come down before it is stable. */
    short(made) {
      const ok = x => { try { return made.c.exact([made.comp[0].map(v => v*Math.pow(10, x/20)), made.comp[1]], made.opt).stable(); } catch (e) { return false; } };
      let lo = -40, hi = 0; if (!ok(lo)) return -Infinity;
      while (hi - lo > 0.005) { const x = lo > -40 || hi < -3 ? 0.5*(lo + hi) : Math.max(hi - 1, lo); if (ok(x)) lo = x; else hi = x; }
      return 0.5*(lo + hi);
    }
    worse(q, a, b) { return this.bad[q] === "low" ? a < b : a > b; }
    pick(q, rows) { return rows.reduce((m, r) => this.worse(q, r[0], m[0]) ? r : m); }
    nominal(q) { return this.pick(q, this.at.map((_, k) => [this.look(k)[q], k])); }                          // the least good nominal value and its operating point
    each(q, k) { if (k === undefined) k = this.nominal(q)[1]; const out = {}; for (const n of this.names) out[n] = [this.look(k, { [n]: -1 })[q], this.look(k, { [n]: 1 })[q]]; return out; }      // one part at a time
    climb(q, k, ends) {                            // the worst corner at operating point k, from the signs of each() or from given ends
      const one = this.each(q, k), size = n => { const d = Math.abs(one[n][1] - one[n][0]); return isFinite(d) ? d : 0; };
      if (!ends) { ends = {}; for (const n of this.names) ends[n] = this.worse(q, one[n][0], one[n][1]) ? -1 : 1; }
      const order = this.names.slice().sort((a, b) => size(b) - size(a)); let now = this.look(k, ends)[q], turned = true;
      while (turned && isFinite(now)) {
        turned = false;
        for (const n of order) { const other = Object.assign({}, ends, { [n]: -ends[n] }), v = this.look(k, other)[q]; if (this.worse(q, v, now)) { now = v; ends = other; turned = true; } }
      }
      return [now, ends, k];
    }
    /* Corners that look at all parts evenly, the rows of a two-level orthogonal array: every part stands at each of its ends
       equally often, and every pair of parts in each combination of its ends. */
    evenly() {
      const n = this.names.length, odd = x => { let p = 0; while (x) { p ^= x & 1; x >>= 1; } return p; }; let m = 1; while (m <= n) m *= 2;
      return Array.from({ length: m }, (_, i) => Object.fromEntries(this.names.map((k, j) => [k, odd(i & (j + 1)) ? -1 : 1])));
    }
    signs(q) { return this.first[q] || (this.first[q] = this.at.map((_, i) => this.climb(q, i))); }         // the climbs from the signs of each(), one at every operating point
    /* The worst corner over all operating points. With few parts every corner is looked at. With more the search climbs at
       every point from the signs of each(). Then it climbs again from the best two of all these corners, from whatever point
       they are, and of the corners of evenly(). At last it turns the parts of the worst corner around two at a time. |Zo| can
       have two peaks, at the crossover and at half the switching frequency, so for zo it also starts from the corners of the
       gain margin. */
    corner(q) {
      if (!this.found[q]) {
        const n = this.names, all = Math.pow(2, n.length)*this.at.length <= FEW, name = e => n.map(k => e[k] > 0 ? "+" : "-").join(""), better = (m, r) => !m || this.worse(q, r[0], m[0]) ? r : m; let best = null;
        if (all) this.at.forEach((_, k) => { for (let i = 0; i < Math.pow(2, n.length); i++) { const e = Object.fromEntries(n.map((x, j) => [x, (i >> j) & 1 ? 1 : -1])); best = better(best, [this.look(k, e)[q], e, k]); } });
        else {
          const pool = new Map(), put = e => { if (!pool.has(name(e))) pool.set(name(e), e); }; this.signs(q).forEach(r => put(r[1])); if (q === "zo") this.signs("gm").forEach(r => put(r[1])); this.evenly().forEach(put);
          best = this.signs(q).reduce(better, null);
          this.at.forEach((_, k) => { [...pool.values()].map(e => [this.look(k, e)[q], e]).sort((a, b) => this.worse(q, a[0], b[0]) ? -1 : this.worse(q, b[0], a[0]) ? 1 : 0).slice(0, 2).forEach(r => { best = better(best, this.climb(q, k, r[1])); }); });
          for (let turned = isFinite(best[0]); turned;) {
            turned = false;
            for (let i = 0; i < n.length && !turned; i++) for (let j = i + 1; j < n.length; j++) { const e = Object.assign({}, best[1], { [n[i]]: -best[1][n[i]], [n[j]]: -best[1][n[j]] }); if (this.worse(q, this.look(best[2], e)[q], best[0])) { best = this.climb(q, best[2], e); turned = true; break; } }
          }
        }
        const [value, ends, at] = best;
        this.found[q] = { value, ends, at, all, values: this.set(at, ends), others: this.look(at, ends) };
      }
      return this.found[q];
    }
    /* How many corners there are, over all operating points, how many of them were looked at, and how many of these have no
       operating point. */
    count() { const full = [...this.seen.keys()].filter(k => k.slice(k.indexOf("|") + 1).split(/[;,]/).every(x => x === "1" || x === "-1")); return { of: Math.pow(2, this.names.length)*this.at.length, looked: full.length, lost: full.filter(k => this.why.has(k) && this.why.get(k) !== UNSTABLE).length }; }
    /* Where the gain comes back above 0 dB behind the crossover: the smallest phase margin of these later crossings among the
       corners that were looked at, unstable ones left out, and at how many of them there are any; null if there are none. */
    later() {
      let out = null, n = 0; for (const [key, x] of this.seen) if (x.later !== undefined) { const i = key.indexOf("|"), t = key.slice(i + 1).split(";").map(q => q.split(",").map(Number)); if (!t.every(([a, b]) => Math.abs(a) === 1 && a === b)) continue; n++; if (!out || x.later < out.worst) out = { worst: x.later, at: Number(key.slice(0, i)), ends: Object.fromEntries(this.names.map((k, j) => [k, t[j][0]])) }; }
      return out && Object.assign(out, { n });
    }
    back(q) { const r = this.corner(q), out = {}; for (const n of this.names) out[n] = this.look(r.at, Object.assign({}, r.ends, { [n]: 0 }))[q]; return out; }       // with one part at a time back at its nominal value
    /* The root-sum-square estimate: the drifts stand at their ends of the worst corner, and the changes by each tolerance
       alone from there are added as the root of the sum of their squares. */
    rss(q) {
      const r = this.corner(q), base = this.look(r.at, {}, r.ends)[q]; let s = 0;
      for (const n of this.names) if (this.tol[n][0] !== 1 || this.tol[n][1] !== 1) s += (this.look(r.at, { [n]: r.ends[n] }, r.ends)[q] - base)**2;
      return base + (this.bad[q] === "low" ? -1 : 1)*Math.sqrt(s);
    }
    sample(n, seed, q) {                           // n random units, their drifts at the ends of the worst corner of q: all quantities of each
      const r = this.corner(q || "pm"), rnd = random(seed || 1), out = [];
      for (let i = 0; i < n; i++) { const t = {}; for (const k of this.names) t[k] = 2*rnd() - 1; out.push(this.look(r.at, t, r.ends)); }
      return out;
    }
  }
  Object.assign(P, { SPREADS, Worst, peakZo, peaksOf, zoBand, random });
});

