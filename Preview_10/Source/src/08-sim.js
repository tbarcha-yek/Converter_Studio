
/* sim.js - the switching simulation: the circuit of every interval followed through time with its exact solution, for
   load steps, for large signals and for responses measured as a network analyzer measures them. Steps are taken from a
   table of matrix exponentials for h, h/2, h/4, ... of every circuit; an event (the comparator, a diode) is located by
   going forward in ever smaller steps as long as its condition still holds. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { cx, zeros, put, dot, cat, expm, Net, Circuit, css, has } = P;
  const err = text => { throw new Error(text); };
  const PI = Math.PI, LEVELS = 36;

  /* N interleaved phases of a buck converter as one netlist: each phase has its switches Q1_k, Q2_k, its inductor and a
     comparator of its own, with clocks T/N apart. o: {src: an input filter, guess, cpl: the part of the load that takes constant
     power}. */
  function phases(b, o) {
    o = o || {};
    const net = new Net(), two = has(b.Lf), vref = two ? b.Vo*b.R/(b.R + b.RLf) : b.Vo, a = two ? "v1" : "out", N = b.N, g0 = {}, ctl = [];
    P.source(net, o.src || null, o.guess || {}, b.Vg, vref*vref/b.R);
    for (let k = 0; k < N; k++) {
      net.Q("in", "x" + k, "Q1_" + k); net.Q("x" + k, "0", "Q2_" + k); net.L("x" + k, a, b.Ls[k], "iL" + k, b.Rseries);
      ctl.push({ offset: k*b.Ts/N, prog: [[["clk", 0, { ["Q2_" + k]: 0, ["Q1_" + k]: 1 }], ["trip", b.td, { ["Q1_" + k]: 0, ["Q2_" + k]: 1 }]]], sense: [["Q1_" + k, 1]], Ri: b.Ris[k] });
      g0["Q1_" + k] = 0; g0["Q2_" + k] = 1;
    }
    P.branches(net, a, b.bank1, k => "vC" + k);
    if (two) { net.L("v1", "out", b.Lf, "iLf", b.RLf); b.bank2.forEach(([C, r], k) => net.C("out", "0", C, "vCf" + k, r)); }
    P.load(net, b.R, vref, o.cpl || 0, P.slowOf(b, k => "vC" + k));
    if (b.shunt) ctl.forEach((q, k) => { q.sense = [["iL" + k, 1]]; });       // shunts in line, each with its filter and amplifier
    const c = new Circuit(net, [[]], g0, b.Ts, b.Ri, ctl[0].sense, b.Vg, vref, { tf: b.shunt || 0, sees: ctl, Se: b.Se, tb: b.tb, Dmax: b.Dmax || 0.99, first: two ? "v1" : null, Vfirst: b.Vo });
    return { c, ctl, g0 };
  }

  /* What a simulation needs of a converter: its circuit, comparators, compensator and the state at the clock from which it
     starts, the periodic operating point. e: the exact model of the converter, with or without a voltage loop. */
  function setup(conv, e) {
    if (e instanceof P.BuckExact) {
      const { c, ctl, g0 } = phases(conv, { cpl: e.cpl }), cs = e.comp ? css(e.comp, e.sense, e.line ? [e.line[0], e.line[1], conv.Vload/conv.R] : null) : "open", gates = Object.assign({}, g0), key = c.net.dev.map(d => gates[d.name] ? 2 : 0), T = e.T, D = e.D;
      ctl.forEach((q, k) => { if (k && P.mod(-k*T/conv.N, T) < D*T) { gates["Q1_" + k] = 1; gates["Q2_" + k] = 0; } });          // these phases are in their on-time at the clock of phase 0
      const kk = c.net.dev.map(d => gates[d.name] ? 2 : 0);
      return { c, ctl, cs, x: e.x0.slice(), key: kk, gates, Vc: e.comp ? null : e.Vc, Nph: 1, key0: key };
    }
    const ctl = [{ offset: 0, prog: e.prog, sense: e.sense, Ri: e.Ri }];
    if (e.evCl) return { c: e, ctl, cs: e.comp, x: e.xcl.slice(), key: e.orbit.key, gates: Object.assign({}, e.orbit.gates), Vc: null, Nph: e.Nph };
    return { c: e, ctl, cs: "open", x: e.orbit.x.slice(), key: e.orbit.key, gates: Object.assign({}, e.orbit.gates), Vc: e.Vc, Nph: e.Nph };
  }

  /* o.cycles: clock periods to follow. o.steps: [{t, what: "io" or "vg", to: value, rate}], changes of the load current drawn
     in addition (A) or of the input voltage (V), with rate per second. o.inject: {into: "vc", "vg" or "io", amp, f}: a sine.
     o.signals: {name: function of the device states that gives the rows on x and u, or "vc", or "sense" (the sensed signal
     with the ramp)}. o.per: samples per period. o.demod: {name, f}: the Fourier component of this signal at the frequency f, from
     the clock period o.from on, by integration over every interval (out.F, a complex amplitude; with o.demod.windows, a list of
     them, one for each of so many equal stretches). o.thin: only every so many samples are kept, but for the
     first o.dense clock periods. o.high, o.low: limits of the control voltage; below low no pulse is given. o.from: samples are kept from
     this clock period on. o.extremes: [{name, from, to}], the lowest and the highest value of a signal between two instants, looked for at the
     samples and on both sides of every event, where a ripple has its corners. o.peak: a limit of the sensed signal itself, without the ramp: it ends a pulse as the comparator
     does. o.count [n, m]: with n of these pulses of one phase within m clock periods a chip would stop; out.stop records that instant. o.stopOnTrip ends the simulation at that instant. Returns
     {t, name: samples, trips, notes, x, extremes, limits: [[phase, instant], ...], stop}. */
  function simulate(set, o) {
    const { c, ctl, cs } = set, Ts = c.Ts, inj = o.inject || null, N = set.x.length, W = N + 3 + (inj ? 2 : 0), tol = Math.max(c.tol, 1e-9), high = has(o.high) ? o.high : Infinity, low = has(o.low) ? o.low : -Infinity, peak = has(o.peak) ? o.peak : null;
    const per = o.per || 64, hg = Ts/per, names = Object.keys(o.signals), cyc = o.cycles, chan = inj ? { vg: 0, io: 1, vc: -1 }[inj.into] : -1, sgn = inj && inj.into === "io" ? 1 : 1;
    let y = new Float64Array(W), key = set.key.slice(), hold = false, rate = [0, 0]; const gates = Object.assign({}, set.gates);
    y.set(set.x); y[N] = c.Vg; y[N + 1] = 0; y[N + 2] = 1; if (inj) { y[N + 3] = 1; y[N + 4] = 0; }        // cos and sin of the injected signal
    const tables = o.tables || new Map(), closed = cs !== "open";          // o.tables: a map that is kept between runs of one circuit with the same signals
    function table() {
      const id = key.join("") + (hold ? "h" : "") + "|" + rate.join();
      let T = tables.get(id);
      if (T) return T;
      const e = c.sys(key, cs), M = put(put(zeros(W, W), e.A, 0, 0), e.B, 0, N);
      if (hold) for (let j = 0; j < W; j++) M.set(N - 1, j, 0);            // the integrator stands still at the limit of its output
      M.set(N, N + 2, rate[0]); M.set(N + 1, N + 2, rate[1]);
      if (inj) { const w = 2*PI*inj.f; M.set(N + 3, N + 4, -w); M.set(N + 4, N + 3, w); if (chan >= 0) for (let i = 0; i < N; i++) M.plus(i, N + 4, e.B.get(i, chan)*inj.amp*sgn); }
      const wide = r => { const v = new Float64Array(W); v.set(r); return v; }, onU = (v, ru) => { for (let k = 0; k < 3; k++) v[N + k] += ru[k]; if (chan >= 0) v[N + 4] += ru[chan]*inj.amp*sgn; return v; };
      let level = 0; while (hg/Math.pow(2, level) > 2*PI/(10*Math.max(e.wosc, 1e-9)) && level < 12) level++;
      T = { e, M, level, E: new Array(LEVELS + level), g: e.idx.map(j => { const v = wide(e.g.row(j).slice(0, N)); return [j, onU(v, e.g.row(j).slice(N))]; }), sig: {}, comp: [] };
      const vcRow = v => { if (closed) { for (let i = 0; i < N; i++) v[i] += e.vx[i]; onU(v, e.vu); } else v[N + 2] += set.Vc; if (inj && inj.into === "vc") v[N + 4] += inj.amp; return v; };
      const senseRow = k => onU(wide(e.sees[k][0]), e.sees[k][1]);
      T.vc = closed ? onU(wide(e.vx), e.vu) : (() => { const v = new Float64Array(W); v[N + 2] = set.Vc; return v; })();
      T.err = closed ? onU(wide(e.fx.map(z => -z)), e.fu) : null;
      T.comp = ctl.map((q, k) => { const s = senseRow(k), a = vcRow(new Float64Array(W)), top = new Float64Array(W); for (let i = 0; i < W; i++) { a[i] -= s[i]; top[i] = -s[i]; } top[N + 2] += isFinite(high) ? high : 1e30; const lim = peak === null ? null : s.map(x => -x); if (lim) lim[N + 2] += peak; return { s, a, top, lim }; });
      for (const n of names) {
        const f = o.signals[n];
        if (f === "vc") T.sig[n] = T.vc; else if (f === "sense") T.sig[n] = T.comp[0].s;
        else { const [rx, ru] = f(key); T.sig[n] = onU(wide(rx), ru); }
      }
      tables.set(id, T);
      return T;
    }
    const onUnits = (rx, ru) => { const v = new Float64Array(W); v.set(rx); for (let k = 0; k < 3; k++) v[N + k] += ru[k]; if (chan >= 0) v[N + 4] += ru[chan]*inj.amp*sgn; return v; };
    const step = (T, k) => T.E[k] || (T.E[k] = expm(T.M, hg/Math.pow(2, k)).a), go = (E, v) => { const r = new Float64Array(W); for (let i = 0, p = 0; i < W; i++) { let s = 0; for (let j = 0; j < W; j++, p++) s += E[p]*v[j]; r[i] = s; } return r; };
    const state = ctl.map(() => ({ armed: false, tripped: true, clock: 0, k: 0 })), queue = [], add = (t, pr, f) => { let i = queue.length; while (i && (queue[i - 1].t > t || (queue[i - 1].t === t && queue[i - 1].pr > pr))) i--; queue.splice(i, 0, { t, pr, f }); };
    // the first condition that fails at the time t in the state v: [margin, what]
    function fails(T, v, t) {
      let bad = null;
      for (const [j, row] of T.g) { const g = dot(row, v); if (g < -tol && (!bad || g < bad[0])) bad = [g, j]; }
      state.forEach((s, k) => { if (!s.armed || s.tripped) return; const ramp = c.Se*(t - s.clock), g = Math.min(dot(T.comp[k].a, v), dot(T.comp[k].top, v)) - ramp, y = T.comp[k].lim ? dot(T.comp[k].lim, v) : 1; if (g < 0 && (!bad || g < bad[0])) bad = [g, "trip" + k]; if (y < 0 && y < g && (!bad || y < bad[0])) bad = [y, "lims" + k]; });
      return bad;
    }
    const out = { t: [], trips: [], notes: [], limits: [], stop: null }; for (const n of names) out[n] = [];
    const u3 = () => { const u = y.slice(N, N + 3); if (chan >= 0) u[chan] += inj.amp*sgn*y[N + 4]; return u; };
    let t = 0, held = new Set(), theld = -1;
    const devices = change => {                    // the devices settle after a gate event or after one of them has switched
      if (t - theld > 1e-12*Ts) held = new Set();
      const [k2, x2] = c.settle(change, y.slice(0, N), cs, held, u3());
      key = k2; y = y.slice(); y.set(x2);
    };
    const limited = k => {                         // the current limit has ended this pulse
      const s = state[k]; out.limits.push([k, t]); s.hits = (s.hits || []).filter(z => z > s.k - (o.count ? o.count[1] : 8)); s.hits.push(s.k); if (o.count && out.stop === null && s.hits.length >= o.count[0]) out.stop = t; if (!out.notes.includes("current")) out.notes.push("current"); trip(k);
    };
    const trip = k => { const s = state[k], q = ctl[k], ph = s.ph; s.tripped = true; out.trips.push([k, t - s.clock, t]); for (const [ref, off, ch] of q.prog[ph]) if (ref === "trip") add(t + off, 3, () => devices(c.gate(key, gates, ch))); };
    const clock = k => {                           // a clock period of comparator k begins
      const s = state[k], q = ctl[k]; s.clock = t; s.ph = s.k % q.prog.length; s.k++; s.armed = false; s.tripped = false;
      if (s.k*Ts + q.offset < (cyc + 1)*Ts) add(q.offset + s.k*Ts, 0, () => clock(k));
      const T = table(); if (c.held !== null) { y = y.slice(); y[c.m - 1] = dot(onUnits(T.e.take[0], T.e.take[1]), y); }        // the valley of the lower switch is sampled
      if (closed && k === 0) {                     // an integrator that has reached a limit of its output stands still
        const vc = dot(T.vc, y), e = dot(T.err, y), h = (vc > high && e > 0) || (vc < low && e < 0);
        if (h !== hold) { hold = h; if (h && !out.notes.includes("limit")) out.notes.push("limit"); }
      }
      if (closed && dot(T.vc, y) <= low) { s.tripped = true; if (!out.notes.includes("skip")) out.notes.push("skip"); return; }
      for (const [ref, off, ch] of q.prog[s.ph]) if (ref === "clk") { if (off <= 0) devices(c.gate(key, gates, ch)); else add(t + off, 1, () => devices(c.gate(key, gates, ch))); }
      add(t + c.tarm + c.tb, 2, () => { s.armed = true; if (!s.tripped) { const T2 = table(), g = Math.min(dot(T2.comp[k].a, y), dot(T2.comp[k].top, y)) - c.Se*(t - s.clock); if (T2.comp[k].lim && dot(T2.comp[k].lim, y) <= Math.min(g, 0)) limited(k); else if (g <= 0) trip(k); } });
      const at = s.clock; add(t + c.Dmax*Ts, 2, () => { if (!s.tripped && s.clock === at) { trip(k); if (!out.notes.includes("duty")) out.notes.push("duty"); } });
    };
    ctl.forEach((q, k) => {                        // phases other than the first may be in their on-time at the start
      add(q.offset, 0, () => clock(k));
      if (k && gates["Q1_" + k]) { state[k] = { armed: true, tripped: false, clock: q.offset - Ts, k: 0, ph: 0 }; }
    });
    for (const s of o.steps || []) {               // sources that change
      const ch = s.what === "vg" ? 0 : 1, sign = ch ? -1 : 1;
      add(s.t, 4, () => {
        const from = y[N + ch], to = sign*s.to, dt = s.rate ? Math.abs(to - from)/s.rate : 0;
        if (dt <= 1e-12) { y = y.slice(); y[N + ch] = to; devices(key); return; }
        rate = rate.slice(); rate[ch] = (to - from)/dt;
        add(t + dt, 4, () => { rate = rate.slice(); rate[ch] = 0; y = y.slice(); y[N + ch] = to; });
      });
    }
    const keep = (o.from || 0)*per, total = cyc*per, dm = o.demod || null, w0 = dm ? 2*PI*dm.f : 0, tq = (o.from || 0)*Ts, parts = dm && dm.windows || 1, len = (cyc*Ts - tq)/parts, thin = o.thin || 1, dense = (o.dense || 0)*per, Fr = new Float64Array(parts), Fi = new Float64Array(parts); let n = 0, stuck = 0, qa = 0, qy = null, qT = null;
    // the integral of signal x e^(-j w t) from the last node to here, by the trapezoidal rule with the slopes at both ends
    const node = (T, on) => {
      if (!dm) return;
      if (on && qy && t > qa && qa >= tq - 1e-9*Ts) {
        const r = T.sig[dm.name], d = T.slope || (T.slope = P.vm(r, T.M)), h = t - qa, w = Math.min(parts - 1, Math.max(0, Math.floor((0.5*(t + qa) - tq)/len))), ends = [[qa, qy, 1], [t, y, -1]];
        for (const [tk, v, sg] of ends) { const x = dot(r, v), dx = dot(d, v), co = Math.cos(w0*tk), si = -Math.sin(w0*tk), a = h/2*x + sg*h*h/12*dx, b = -sg*h*h/12*w0*x; Fr[w] += a*co - b*si; Fi[w] += a*si + b*co; }
      }
      qa = t; qy = y; qT = T;
    };
    // extremes: at an event the signal may have a corner or a jump, so it is looked at before and after
    const ext = (o.extremes || []).map(q => Object.assign({ lo: Infinity, hi: -Infinity, tlo: 0, thi: 0 }, q)), seen = (T, after) => { for (const q of ext) if (t < (q.to === undefined ? Infinity : q.to) + (after ? -1e-9 : 1e-9)*Ts && t > (q.from || 0) + (after ? -1e-9 : 1e-9)*Ts) { const v = dot(T.sig[q.name], y); if (v < q.lo) { q.lo = v; q.tlo = t; } if (v > q.hi) { q.hi = v; q.thi = t; } } };
    const record = () => { if (n >= keep && (n % thin === 0 || n < dense)) { const T = table(); out.t.push(n*hg); for (const k of names) out[k].push(dot(T.sig[k], y)); } n++; };
    const flush = () => { let guard = 0; while (queue.length && queue[0].t <= t + 1e-15*Ts) { if (++guard > 400) err("events pile up at one instant"); queue.shift().f(); } };
    flush(); record(); node(table(), false);
    while (n <= total && !(o.stopOnTrip && out.stop !== null)) {
      const goal = n*hg, tn = queue.length && queue[0].t < goal ? queue[0].t : goal; let T = table(), rem = tn - t, k = T.level, what = null; const K = LEVELS + T.level;
      while (rem > 0 && k < K) {
        const h = hg/Math.pow(2, k);
        if (rem < h*(1 - 1e-9)) { k++; continue; }
        const z = go(step(T, k), y); let bad = fails(T, z, t + h);
        if (!bad) { y = z; t += h; rem -= h; if (dm && k === T.level) node(T, true); continue; }
        for (let q = k + 1; q < K; q++) { const hq = hg/Math.pow(2, q), v = go(step(T, q), y), b = fails(T, v, t + hq); if (!b) { y = v; t += hq; } else bad = b; }
        what = bad[1]; break;
      }
      if (dm) node(T, true);
      if (what === null) { t = tn; if (ext.length) seen(T, false); stuck = 0; if (tn === goal) { record(); } flush(); if (ext.length) seen(table(), true); if (dm) node(table(), false); continue; }
      if (ext.length) seen(T, false);
      if (++stuck > 60) err("the simulation finds no way on: the devices switch again and again at one instant");
      if (typeof what === "string") (what.startsWith("lims") ? limited : trip)(+what.slice(4));
      else {
        const k2 = key.slice(); if (t - theld > 1e-12*Ts) held = new Set();
        if (key[what] === 1) { k2[what] = 0; theld = t; held.add(what); } else k2[what] = 1;
        const [k3, x3] = c.settle(k2, y.slice(0, N), cs, held, u3()); key = k3; y = y.slice(); y.set(x3);
      }
      flush(); if (ext.length) seen(table(), true); if (dm) node(table(), false);
    }
    if (o.stopOnTrip && out.stop !== null && t > out.t[out.t.length - 1]) {
      // A limit may trip between plot samples. Keep this exact final point.
      const T = table();
      out.t.push(t);
      for (const k of names) out[k].push(dot(T.sig[k], y));
    }
    if (dm) { const F = Array.from(Fr, (x, k) => cx(x, Fi[k]).mul(2/len)); out.F = dm.windows ? F : F[0]; }
    void qT; if (ext.length) out.extremes = ext; out.x = y; out.key = key; out.per = per; out.Ts = Ts;
    return out;
  }

  /* N phases behind an input filter: the exact model has one comparator, so the simulation itself is followed through one clock
     period. Newton's method makes its state periodic, and differences give the map from clock to clock, whose multipliers say what
     is stable. conv: a buck converter with N phases; comp, opt: its compensator and the further arguments of its exact model; src: the
     filter. Returns {mu: the multipliers, the largest first, x, trips, res}, or throws with the reason. */
  function behind(conv, comp, opt, src) {
    const { fromRows, solve, eigvals } = P, guess = {}, { c, ctl, g0 } = phases(conv, { src, guess, cpl: opt.cpl || 0 }), T = conv.Ts, gates = Object.assign({}, g0), all = conv.exact(comp, opt), base = phases(conv, {}).c.net.st, st = c.net.st, ns = st.length;
    ctl.forEach((q, k) => { if (k && P.mod(-k*T/conv.N, T) < conv.D*T) { gates["Q1_" + k] = 1; gates["Q2_" + k] = 0; } });
    const set = { c, ctl, cs: css(comp, opt.sense || "load", opt.line ? [opt.line[0], opt.line[1], conv.Vload/conv.R] : null), key: c.net.dev.map(d => gates[d.name] ? 2 : 0), gates, Vc: null, Nph: 1 }, tables = new Map(), signals = { vin: k => c.net.vrow(k, "in") };
    const go = (x, cycles) => simulate(Object.assign({}, set, { x }), { cycles, per: 4, signals, tables }), n = all.x0.length - base.length + ns, take = r => Array.from(r.x).slice(0, n);
    let x = st.map(k => { const j = base.indexOf(k); return j >= 0 ? all.x0[j] : guess[k]; }).concat(Array.from(all.x0).slice(base.length)), best = null;
    const newton = x => {
      let old = Infinity;
      for (let it = 0; it < 14; it++) {
        const size = x.map((z, i) => i < ns ? Math.max(1, Math.abs(z)) : Math.abs(z) || 1), r = go(x, 1), F = take(r), res = Math.max(...F.map((z, i) => Math.abs(z - x[i])/size[i])), J = x.map(() => new Array(n));
        for (let j = 0; j < n; j++) { const h = 1e-4*size[j], a = x.slice(), z = x.slice(); a[j] += h; z[j] -= h; const Fa = take(go(a, 1)), Fz = take(go(z, 1)); for (let i = 0; i < n; i++) J[i][j] = (Fa[i] - Fz[i])/(2*h); }
        if (res < 1e-6 && (!best || res < best.res)) best = { mu: Array.from(eigvals(fromRows(J))).sort((a, b) => b.abs() - a.abs()), x, res, trips: r.trips, notes: r.notes };
        if (res < 1e-8 || !(res < 1e3) || best && res > 0.3*old) break;
        old = res; const d = solve(fromRows(J.map((r, i) => r.map((z, j) => z - (i === j ? 1 : 0)))), fromRows(F.map((z, i) => [x[i] - z]))); x = x.map((z, i) => z + d.get(i, 0));
      }
    };
    newton(x); if (!best) { x = take(go(x, 600)); newton(x); }          // a stable converter also finds there by itself
    if (!best) err("the search for the periodic state of the " + conv.N + " phases did not converge");
    if (best.notes.includes("duty")) err("at this input voltage a phase runs into its duty limit behind this filter");
    if (best.notes.includes("skip")) err("a phase skips pulses behind this filter");
    return best;
  }

  /* Signals of a circuit for simulate() and wave(): output voltage, inductor currents, input current, control voltage. */
  function signals(set) {
    const c = set.c, net = c.net, s = { vo: k => net.vrow(k, "out"), vc: "vc", sense: "sense", iin: k => net.inrow(k) }, own = net.st.filter(n => /^iL\d*$/.test(n));
    if (own.length) s.iL = () => { const r = new Float64Array(net.st.length); own.forEach(n => { r[net.st.indexOf(n)] = 1; }); return [r, new Float64Array(3)]; };
    else if (net.st.includes("im")) s.iL = () => { const r = new Float64Array(net.st.length); r[net.st.indexOf("im")] = 1; return [r, new Float64Array(3)]; };
    if ("out2" in net.nodes) s.v2 = k => net.vrow(k, "out2");
    return s;
  }

  /* The response at the frequency f measured as a network analyzer measures it: a small sine is added to the control voltage
     ("Gvc", "Tm"), to the input voltage ("Gvg", "Zin") or to the load current ("Zo"), and the answer at that frequency is
     taken out of the samples. The frequency is moved a little, so that a whole number of its periods fits into a whole
     number of clock periods. The converter first has to forget its start. If one slow mode takes too long for that (o.slow), the
     signal is taken out of three stretches in a row: what is left of the mode shrinks by the same factor from one to the next,
     and that leads to the value without it (Aitken). Returns [frequency, complex response]. */
  function measure(set, what, f, o) {
    o = o || {};
    const Ts = set.c.Ts, r = f*Ts; let best = null;
    for (let q = Math.max(40, Math.ceil(1/r)); q <= Math.max(260, Math.ceil(3/r)); q++) { const p = Math.max(1, Math.round(q*r)), d = Math.abs(p/q - r)/r; if ((2*p) % q && (!best || d < best[0] - 1e-4)) best = [d, p, q]; }
    const [, p, q] = best, fm = p/(q*Ts), even = set.Nph > 1 ? 2 : 1, Q = q*even, into = { Gvc: "vc", Tm: "vc", Gvg: "vg", Zin: "vg", Zo: "io" }[what], c = set.c;
    const amp = o.amp || (into === "vc" ? 1e-4*Math.max(Math.abs(o.Vc || set.Vc || 1), 0.05) : into === "vg" ? 1e-4*c.Vg : 1e-4*Math.max(o.Io || 1, 0.01));
    const settle = o.settle || 300, all = signals(set), sig = what === "Tm" ? { vc: "vc" } : what === "Zin" ? { y: all.iin } : { y: all.vo };
    const name = what === "Tm" ? "vc" : "y", slow = !!o.slow, w = simulate(set, { cycles: settle + (slow ? 3 : 1)*Q, from: settle, inject: { into, amp, f: fm }, signals: sig, per: 32, demod: { name, f: fm, windows: slow ? 3 : 0 } });
    const limit = F => { const a = F[1].sub(F[0]), b = F[2].sub(F[1]), d = b.sub(a); return d.abs() > 1e-9*F[2].abs() ? F[2].sub(b.mul(b).div(d)) : F[2]; }, X = (slow ? limit(w.F) : w.F).div(cx(0, -amp));                                        // a sine is the real part of -j e^(jwt)
    if (what === "Zin") return [fm, X.inv()];
    if (what === "Tm") return [fm, X.neg().div(X.add(1))];
    return [fm, X];
  }
  Object.assign(P, { phases, setup, simulate, behind, signals, measure });
});

