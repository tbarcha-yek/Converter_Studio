
/* exact.js - the exact model from a netlist: the circuit of every interval, the periodic operating
   point, and the small-signal response as the average over the cycle (Chapters 18 to 28 and Appendix A
   of the book). A port of the classes Net and Circuit of pcm_models.py. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { Cx, Mat, zeros, eye, put, mul, mv, dot, lin, addM, outer, cat, unit, maxabs, solve, inv, rankSolve, lsq, expm, expmv, norm1, eigvals, eigvec,
    CMat, CLU, cC, rC, rowC, cexp, brent, logspace, balance } = P;
  const RMIN = 1e-6;                            // resistance of an "ideal" closed device, Ohm
  const IN = { vg: 0, io: 1, one: 2 };          // the inputs u of every circuit: vg, io and 1
  const err = text => { throw new Error(text); };

  // ---------------------------------------------------------------- warnings
  /* Models speak of their limits through warn(). collect(fun) runs fun and gives what was said. */
  let heard = null;
  const warn = text => { if (heard && !heard.includes(text)) heard.push(text); };
  const quiet = fun => { const old = heard; heard = null; try { return fun(); } finally { heard = old; } };       // without a word
  function collect(fun) { const old = heard, mine = heard = []; try { return { value: fun(), warnings: mine }; } finally { heard = old; if (old) mine.forEach(t => warn(t)); } }

  // ---------------------------------------------------------------- the netlist
  /* Nodes are named by strings, "0" is ground. States: inductor currents and capacitor voltages. Inputs
     u = (vg, io, 1): a source is a weighted sum of them. Devices (diodes, transistors) have a state each:
     0 blocks, 1 conducts like a diode (v = VF + r i), 2 is a transistor whose gate is on (a resistance both
     ways). mode(key) gives the linear circuit dx/dt = A x + B u for the device states key. Blocking devices
     are open circuits, so a circuit may leave a current no path (an inductor in series with a blocking
     diode). Such a circuit keeps that current at zero, and a state entering it is first projected on what
     it allows (x -> P x + Pu u; flux is conserved). */
  class Net {
    constructor() { this.nodes = {}; this.nn = 0; this.el = []; this.st = []; this.dev = []; this.cache = new Map(); this.frozen = false; }
    _edit() { if (this.frozen) err("this netlist is in use by a Circuit: build a new Net to change it"); this.cache.clear(); }
    _n(name) { if (name === "0") return -1; if (!(name in this.nodes)) this.nodes[name] = this.nn++; return this.nodes[name]; }
    static co(co) { const v = new Float64Array(3); for (const k in co) v[IN[k]] = co[k]; return v; }
    R(a, b, r, name) { this._edit(); this.el.push({ t: "R", a: this._n(a), b: this._n(b), v: r, name, at: [a, b] }); }
    L(a, b, L, name, r) { this._edit(); this.st.push(name); this.el.push({ t: "L", a: this._n(a), b: this._n(b), v: L, r: r || 0, i: this.st.length - 1, name }); }   // state: current from a to b
    C(a, b, C, name, r) { this._edit(); this.st.push(name); this.el.push({ t: "C", a: this._n(a), b: this._n(b), v: C, r: r || 0, i: this.st.length - 1, name }); }   // state: its voltage; r: ESR
    V(a, b, name, co) { this._edit(); this.el.push({ t: "V", a: this._n(a), b: this._n(b), co: Net.co(co), name }); }       // v(a) - v(b) = co . u
    I(a, b, co, name) { this._edit(); this.el.push({ t: "I", a: this._n(a), b: this._n(b), co: Net.co(co), name }); }                   // from a to b in the source
    J(a, b, g, state, name) { this._edit(); const i = this.st.indexOf(state); if (i < 0) err("no state is called " + state); this.el.push({ t: "J", a: this._n(a), b: this._n(b), v: g, i, name }); }       // a current of g times a state, from a to b in the source
    /* Winding with its dot at a: v(a) - v(b) = turns x v(core). The windings of a core share its node, whose
       current is the sum of their ampere-turns: an inductance from that node to ground is the magnetizing
       inductance seen by a winding of one turn. */
    W(a, b, turns, name, core) { this._edit(); this.el.push({ t: "W", a: this._n(a), b: this._n(b), n: turns, core: this._n(core || "core"), name }); }
    D(a, k, name, vf, rf) { this._edit(); this.dev.push({ name, kind: "D", a: this._n(a), k: this._n(k), vf: vf || 0, r: Math.max(rf || 0, RMIN) }); }
    /* Transistor, drain d, source s. Gate on: ron in both directions. Gate off: it blocks from d to s and
       conducts from s to d like a diode with the drop vsd and the resistance rsd (vsd null: it blocks both ways). */
    Q(d, s, name, ron, vsd, rsd) { this._edit(); this.dev.push({ name, kind: "Q", a: this._n(s), k: this._n(d), vf: vsd === undefined ? null : vsd, r: Math.max(rsd || 0, RMIN), ron: Math.max(ron || 0, RMIN) }); }

    mode(key) {
      const ck = key.join("");
      if (this.cache.has(ck)) return this.cache.get(ck);
      const ne = this.nn, n = this.st.length, br = this.el.filter(e => e.t === "V" || e.t === "C" || e.t === "W"), drow = {};
      this.dev.forEach((d, j) => {                // a conducting device is a branch
        if (key[j]) { drow[j] = ne + br.length; br.push(key[j] === 2 ? { t: "S", a: d.k, b: d.a, r: d.ron, vf: 0 } : { t: "S", a: d.a, b: d.k, r: d.r, vf: d.vf }); }
      });
      const nz = ne + br.length, K = zeros(nz, nz), F = zeros(nz, n + 3), G = zeros(n, nz), Gx = zeros(n, n);
      for (const { t, a, b, v, r, i, co } of this.el) {
        if (t === "R") {
          if (a >= 0) K.plus(a, a, 1/v);
          if (b >= 0) K.plus(b, b, 1/v);
          if (a >= 0 && b >= 0) { K.plus(a, b, -1/v); K.plus(b, a, -1/v); }
        } else if (t === "L") {
          if (a >= 0) { F.plus(a, i, -1); G.plus(i, a, 1/v); }
          if (b >= 0) { F.plus(b, i, 1); G.plus(i, b, -1/v); }
          Gx.plus(i, i, -r/v);
        } else if (t === "I") for (let k = 0; k < 3; k++) { if (a >= 0) F.plus(a, n + k, -co[k]); if (b >= 0) F.plus(b, n + k, co[k]); }
        else if (t === "J") { if (a >= 0) F.plus(a, i, -v); if (b >= 0) F.plus(b, i, v); }
      }
      br.forEach((e, jb) => {                     // branches with a current of their own
        const row = ne + jb, { a, b } = e;
        if (a >= 0) { K.plus(a, row, 1); K.plus(row, a, 1); }
        if (b >= 0) { K.plus(b, row, -1); K.plus(row, b, -1); }
        if (e.t === "V") for (let k = 0; k < 3; k++) F.set(row, n + k, e.co[k]);
        else if (e.t === "C") { K.plus(row, row, -e.r); F.set(row, e.i, 1); G.set(e.i, row, 1/e.v); }
        else if (e.t === "S") { K.plus(row, row, -e.r); F.set(row, n + 2, e.vf); }
        else { K.plus(row, e.core, -e.n); K.plus(e.core, row, -e.n); }      // winding: its ampere-turns go to the core
      });
      // a singular K means that some current has no path: its null vectors Z are node potentials that
      // nothing ties down, and Z'(Fx x + Fu u) = 0 is the circuit's demand
      const sc = new Float64Array(nz).fill(1);
      for (let i = 0; i < ne; i++) if (K.get(i, i) > 0) sc[i] = 1/Math.sqrt(K.get(i, i));
      const Ks = K.copy(), Fs = F.copy();
      for (let i = 0; i < nz; i++) { for (let j = 0; j < nz; j++) Ks.a[i*nz + j] *= sc[i]*sc[j]; for (let j = 0; j < n + 3; j++) Fs.a[i*(n + 3) + j] *= sc[i]; }
      const sol = rankSolve(Ks, Fs, 1e-11), Kp = sol.X, Z = sol.Z, nc = Z.c;            // Kp: K^-1 (Fx, Fu)
      for (let i = 0; i < nz; i++) { for (let j = 0; j < n + 3; j++) Kp.a[i*(n + 3) + j] *= sc[i]; for (let j = 0; j < nc; j++) Z.a[i*nc + j] *= sc[i]; }
      const m = { key, nc, drow }, part = (M, a, b) => P.sub(M, 0, M.r, a, b);
      if (nc) {
        const Zt = zeros(nc, nz); for (let i = 0; i < nz; i++) for (let j = 0; j < nc; j++) Zt.set(j, i, Z.get(i, j));
        const Ca = mul(Zt, F), Cc = part(Ca, 0, n), Cu = part(Ca, n, n + 3);
        if (rankSolve(Cc, null, 1e-12, 1e-9*Math.max(1, maxabs(Cc.a))).rank < nc) err("a node floats in circuit " + ck + ": no state depends on its potential");
        const GZ = mul(G, Z), Mi = inv(mul(Cc, GZ)), GM = mul(GZ, Mi), ZM = mul(Z, Mi);      // the free potentials keep the demand met
        m.P = addM(eye(n), mul(GM, Cc), -1); m.Pu = P.scaleM(mul(GM, Cu), -1);
        const X = addM(Kp, mul(ZM, mul(Cc, mul(G, Kp))), -1);
        m.Zx = addM(part(X, 0, n), mul(ZM, mul(Cc, Gx)), -1); m.Zu = part(X, n, n + 3);
        m.Cx = Cc; m.Cu = Cu; m.Zimp = P.scaleM(ZM, -1);
      } else { m.P = eye(n); m.Pu = zeros(n, 3); m.Zx = part(Kp, 0, n); m.Zu = part(Kp, n, n + 3); m.Cx = zeros(0, n); m.Cu = zeros(0, 3); m.Zimp = zeros(nz, 0); }
      // (P once more in front: a current without a path stays at rest, where rounding would let it drift as soon as
      // an inductance is very small)
      const A0 = addM(mul(G, m.Zx), Gx);
      m.A = mul(m.P, mul(A0, m.P)); m.B = mul(m.P, addM(mul(G, m.Zu), mul(A0, m.Pu)));
      // condition of every device, g >= 0: its current if it conducts, VF - v if it blocks.
      // imp: its forward voltage in the impulse that a current without a path would cause
      const nd = this.dev.length;
      m.gx = zeros(nd, n); m.gu = zeros(nd, 3); m.imp = zeros(nd, nc); m.act = new Int8Array(nd);
      this.dev.forEach((d, j) => {
        if (key[j] === 1) { m.gx.setRow(j, m.Zx.row(drow[j])); m.gu.setRow(j, m.Zu.row(drow[j])); m.act[j] = 1; }
        else if (key[j] === 0 && d.vf !== null) {
          const [vx, vu] = this._dv(m, d.a, d.k);
          m.gx.setRow(j, vx.map(v => -v)); m.gu.setRow(j, vu.map(v => -v)); m.gu.plus(j, 2, d.vf); m.act[j] = -1;
          for (let k = 0; k < nc; k++) m.imp.set(j, k, (d.a >= 0 ? m.Zimp.get(d.a, k) : 0) - (d.k >= 0 ? m.Zimp.get(d.k, k) : 0));
        }
      });
      this.cache.set(ck, m);
      return m;
    }
    _dv(m, a, b) {                               // voltage from a to b as rows on x and on u
      const n = this.st.length, z = k => new Float64Array(k);
      return [lin(a >= 0 ? m.Zx.row(a) : z(n), b >= 0 ? m.Zx.row(b) : z(n), -1), lin(a >= 0 ? m.Zu.row(a) : z(3), b >= 0 ? m.Zu.row(b) : z(3), -1)];
    }
    vrow(key, a, b) { const g = q => typeof q === "number" ? q : this._n(q || "0"); return this._dv(this.mode(key), g(a), g(b)); }     // voltage of node a (against b)
    /* Current through the named element, as rows on x and on u. Resistor, source, capacitor, winding: from its
       first node to its second. Inductor: its state. Transistor: from drain to source. Diode: forward. */
    irow(key, name) {
      const m = this.mode(key), ne = this.nn, n = this.st.length, j = this.dev.findIndex(d => d.name === name);
      if (j >= 0) {
        if (!key[j]) return [new Float64Array(n), new Float64Array(3)];
        const sg = this.dev[j].kind === "Q" && key[j] === 1 ? -1 : 1;
        return [P.scaled(m.Zx.row(m.drow[j]), sg), P.scaled(m.Zu.row(m.drow[j]), sg)];
      }
      let jb = 0;
      for (const e of this.el) {
        const own = e.t === "V" || e.t === "C" || e.t === "W";
        if (e.name === name) {
          if (own) return [m.Zx.row(ne + jb), m.Zu.row(ne + jb)];
          if (e.t === "R") { const [vx, vu] = this._dv(m, e.a, e.b); return [P.scaled(vx, 1/e.v), P.scaled(vu, 1/e.v)]; }
          if (e.t === "L") return [unit(n, e.i), new Float64Array(3)];
          if (e.t === "I") return [new Float64Array(n), e.co.slice()];
        }
        if (own) jb++;
      }
      return err("no element is called " + name);
    }
    /* Input current in circuit key: what the sources made of vg deliver, each current weighted with the
       source's factor of vg, so that vg times the input current is the power that they give. */
    inrow(key) {
      const m = this.mode(key), ne = this.nn; let jb = 0, rx = new Float64Array(this.st.length), ru = new Float64Array(3);
      for (const e of this.el) if (e.t === "V" || e.t === "C" || e.t === "W") {
        if (e.t === "V" && e.co[0] !== 0) { rx = lin(rx, m.Zx.row(ne + jb), -e.co[0]); ru = lin(ru, m.Zu.row(ne + jb), -e.co[0]); }
        jb++;
      }
      return [rx, ru];
    }
    element(name) { return this.el.find(e => e.name === name) || this.dev.find(d => d.name === name); }
  }

  /* The frequency s for a cycle of the length T: a state that only integrates would divide by zero at s = 0, and at the multiples of
     1/T its response is found from 0/0. There a frequency is taken that is larger by a part in a billion. */
  P.aside = (s, T) => {
    if (s.re === 0 && s.im === 0) return new Cx(0, 1e-3);
    const m = s.im*T/(2*Math.PI);
    return s.re === 0 && Math.abs(m) > 0.5 && Math.abs(m - Math.round(m)) < 1e-9*Math.abs(m) ? new Cx(0, s.im*(1 + 1e-9)) : s;
  };

  // ---------------------------------------------------------------- compensator as state equations
  /* A compensator is [num, den], polynomials in s, highest power first. The integrator is the last state:
     nothing depends on its value but the output. */
  /* line: [R, tau, I0], a load line. The reference sinks by R times the current of the output inductors, behind a filter of the time constant
     tau; I0 is that current at the operating point, where the output stands at the reference voltage of the circuit. */
  function css(comp, sense, line) {
    let num = Array.from(comp[0], Number), den = Array.from(comp[1], Number);
    while (den.length && den[0] === 0) den.shift();
    while (num.length > 1 && num[0] === 0) num.shift();
    let ni = 0; while (ni < den.length && den[den.length - 1 - ni] === 0) ni++;
    if (ni !== 1) err("the compensator must contain exactly one integrator");
    if (num.length > den.length) err("the compensator's numerator is of a higher degree than its denominator");
    const n = den.length - 1, d0 = den[0], a = den.map(v => v/d0), b = new Array(den.length - num.length).fill(0).concat(num.map(v => v/d0));
    const A = zeros(n, n), B = unit(n, 0), C = new Float64Array(n), D = b[0];
    for (let j = 0; j < n; j++) { A.set(0, j, -a[j + 1]); C[j] = b[j + 1] - b[0]*a[j + 1]; if (j + 1 < n) A.set(j + 1, j, 1); }
    const d = balance(A);
    const ll = line && line[0] > 0 ? [Number(line[0]), Number(line[1]) || 0, Number(line[2]) || 0] : null;
    return { A, B: B.map((v, i) => v/d[i]), C: C.map((v, i) => v*d[i]), D, n, sense: sense || "load", line: ll, label: JSON.stringify([num, den, sense || "load", ll]) };
  }
  const Aof = (comp, s) => P.polyval(comp[0], s).div(P.polyval(comp[1], s));       // A(s)

  const rowS = (h, Sr, Si, W, k) => {            // k h (Sr + j Si) for a real row h
    const re = new Float64Array(W), im = new Float64Array(W);
    for (let i = 0; i < h.length; i++) { const v = k*h[i]; if (v !== 0) for (let j = 0, p = i*W; j < W; j++) { re[j] += v*Sr[p + j]; im[j] += v*Si[p + j]; } }
    return { re, im };
  };
  const isEye = M => { for (let i = 0; i < M.r; i++) for (let j = 0; j < M.c; j++) if (M.a[i*M.c + j] !== (i === j ? 1 : 0)) return false; return true; };

  // ---------------------------------------------------------------- the circuit with its controller
  /* A netlist with a gate program and a peak-current comparator: the exact model of a converter whose
     devices decide for themselves when they conduct.
       prog    for every clock period of a full cycle (one, or two for a push-pull or a bridge) a list of
               gate events [ref, offset, {transistor: 0 or 1}]; ref is "clk" (offset from the clock) or
               "trip" (offset from the instant the comparator trips)
       gates0  the gates just before the first clock
       sense   [[element, weight]]: the comparator sees Ri x sum(weight x current), through an RC filter if
               tf > 0, or through all that a Shunt in the place of tf brings along (z0: first values for the
               states of its network, tspike: how long a spike of the signal would trip the comparator), plus
               the ramp Se x (time since the clock); it is blind until tarm + tb after the clock. sees: a list of
               such {sense, Ri}, if there is a comparator for each of several phases (the simulation has them)
       Vref    mean value of the regulated node out; Vg: input voltage
       guess   {state: value} to start from; Vc0: a first control voltage
       first   behind a second filter stage the node of the first output capacitor, Vfirst its mean voltage
     solve() finds the periodic operating point, close(comp, sense) closes the voltage loop. Then Gvc(s), Gvg(s),
     Zo(s), Zin(s), Tv(s), Tm(s), Tstar(s), gainMargin(), gainRange(), multipliers(), SeMin(), ring(), wave(),
     outputRipple(). Gvc, Gvg and Zo take "first" as well and then give the voltage of the first of two stages.
     A perturbation is followed through one full cycle: it obeys the circuit of every interval; at an event
     whose instant depends on the state it is kicked by (velocity before - velocity after) x (shift of the
     instant); a device that takes a current's path away projects it. The response at the injected frequency
     is the average over the cycle of that solution times e^(-st). */
  class Circuit {
    constructor(net, prog, gates0, Ts, Ri, sense, Vg, Vref, opt) {
      opt = opt || {};
      [prog, gates0] = P.senseGate(net, prog, gates0);
      Object.assign(this, { net, prog, gates0, Ts, Ri, sense, Vg, Vref, Se: opt.Se || 0, tb: opt.tb || 0, tf: opt.tf || 0, tarm: opt.tarm || 0,
        Dmax: opt.Dmax === undefined ? 0.99 : opt.Dmax, out: opt.out || "out", nsub: opt.nsub || 6, guess: opt.guess || {}, Vc0: opt.Vc0 === undefined ? 1 : opt.Vc0,
        ptol: opt.ptol || 1e-11, tol: opt.tol || 1e-10, trace: 1e-6, valley: opt.valley === undefined ? null : opt.valley, first: opt.first || null, Vfirst: opt.Vfirst || 0 });
      this.Nph = prog.length; this.T = this.Nph*Ts;
      this.u = Float64Array.from([Vg, 0, 1]);
      this.names = net.dev.map(d => d.name);
      this.np = net.st.length;
      // between the current and the comparator: a shunt with all that it brings along, or the filter tf
      const sh = this.tf && typeof this.tf === "object" ? this.tf : null; this.lead = sh ? sh.lead : 0; this.lags = sh ? sh.lags : this.tf > 0 ? [this.tf] : []; this.held = sh && sh.place === "low" ? sh.ke : null;       // held: a value taken at the clock, and a ramp
      this.sees = opt.sees || [{ sense, Ri }]; this.ns = this.sees.length*(this.lags.length + (this.held === null ? 0 : 1));
      this.m = this.np + this.ns;                        // circuit and sense network, and its states to start from
      this.z0 = opt.z0 && opt.z0.length === this.ns ? opt.z0 : new Float64Array(this.ns); this.tspike = opt.tspike || 0;
      this.ext = new Map(); this.lost = 0; this.orbit = null; this.evCl = null; this.notes = new Set();
      net.frozen = true;
    }
    /* Circuit key with the sense filter and, comp null: the integral of vo - Vref (to find the operating
       point); comp "open": nothing more; else the compensator's states (from css). */
    sys(key, comp) {
      const ck = key.join("") + "|" + (comp === null || comp === undefined ? "" : comp === "open" ? "open" : comp.label);
      if (this.ext.has(ck)) return this.ext.get(ck);
      const pm = this.net.mode(key), n0 = this.np, m = this.m, [ox, ou] = this.net.vrow(key, this.out);
      const cs = comp && comp !== "open" ? comp : null, split = cs && Array.isArray(cs.sense), ll = cs ? cs.line : null, slow = ll && ll[1] > 0, mc = m + (split ? 1 : 0) + (slow ? 1 : 0), N = comp === "open" ? m : cs ? mc + cs.n : m + 1, e = { key, N };
      const A = zeros(N, N), B = zeros(N, 3), Pm = eye(N), Pu = zeros(N, 3), pad = v => cat(v, new Float64Array(N - v.length));
      put(A, pm.A, 0, 0); put(B, pm.B, 0, 0); put(Pm, pm.P, 0, 0); put(Pu, pm.Pu, 0, 0);
      e.ox = pad(ox); e.ou = ou;
      const [nx, nu] = this.net.inrow(key);
      const [ax, au] = this.first ? this.net.vrow(key, this.first) : [];                    // the outputs: vo, the input current, the voltage of the first capacitor
      e.O = P.fromRows([e.ox, pad(nx)].concat(ax ? [pad(ax)] : [])); e.Ou = P.fromRows([ou, nu].concat(ax ? [au] : []));
      e.sees = this.sees.map(({ sense, Ri }, k) => {                         // what every comparator is shown
        let cx = new Float64Array(n0), cu = new Float64Array(3), i = n0 + k*(this.ns/this.sees.length);
        for (const [name, wt] of sense) { const [rx, ru] = this.net.irow(key, name); cx = lin(cx, rx, Ri*wt); cu = lin(cu, ru, Ri*wt); }
        let sx = pad(cx), su = cu;
        if (this.lead && !this.lags.length) { sx = lin(sx, pad(P.vm(cx, pm.A)), this.lead); su = lin(su, P.vm(cx, pm.B), this.lead); }       // Rs i + Ls di/dt as it is
        this.lags.forEach((tau, j) => {            // one stage of the network after the other
          A.setRow(i, P.scaled(sx, 1/tau)); B.setRow(i, P.scaled(su, 1/tau)); A.plus(i, i, -1/tau);
          const q = j === 0 ? this.lead/tau : 0; sx = P.scaled(sx, q); su = P.scaled(su, q); sx[i] += 1 - q; i++;
        });
        if (this.held !== null) {                  // the value at the clock, and a ramp that is made from the voltages
          const il = this.net.st.indexOf("iL"); e.take = [sx, su]; A.setRow(i, P.scaled(pm.A.row(il), this.held*Ri)); B.setRow(i, P.scaled(pm.B.row(il), this.held*Ri)); sx = unit(N, i); su = new Float64Array(3);
        }
        return [sx, su];
      });
      [e.sx, e.su] = e.sees[0];
      let ref = Float64Array.from([0, 0, this.Vref]), fx = pad(ox), fu = ou;                 // what the compensator sees
      e.vx = e.vu = null;
      if (!cs && comp !== "open") { A.setRow(m, ox); B.setRow(m, lin(ou, ref, -1)); }
      else if (cs) {                               // vc = A(s) (Vref - vs); vs is vo, the voltage of the first capacitor, or v1 + w with (tau/k) dw/dt = vo/k - v1 - w
        if (cs.sense && cs.sense !== "load") {
          if (!this.first) err("there is no second filter stage from which the first capacitor could be told");
          const k = split && cs.sense.length > 2 ? cs.sense[2] : 1;
          fx = pad(ax); fu = au; ref = Float64Array.from([0, 0, split ? this.Vref/k : this.Vfirst]);
          if (split) { const g = k/cs.sense[1]; A.setRow(m, P.scaled(lin(P.scaled(ox, 1/k), ax, -1), g)); A.set(m, m, -g); B.setRow(m, P.scaled(lin(P.scaled(ou, 1/k), au, -1), g)); fx[m] = 1; }
        }
        if (ll) {                                  // a load line: what the compensator hears is the voltage and R times the current of the output inductors, behind the filter at its pin
          const coils = this.net.st.map((q, i) => /^iL\d*$/.test(q) ? i : -1).filter(i => i >= 0), at = m + (split ? 1 : 0);
          if (!coils.length) err("a load line follows the current of the output inductor, and this circuit has none");
          const RL = ll[0]/(split && cs.sense.length > 2 ? cs.sense[2] : 1);       // a divided feedback hears the output divided, and the line with it
          ref[2] += RL*ll[2];
          if (slow) { coils.forEach(i => A.set(at, i, RL/ll[1])); A.set(at, at, -1/ll[1]); fx[at] = 1; } else coils.forEach(i => { fx[i] += RL; });
        }
        for (let i = 0; i < cs.n; i++) { for (let j = 0; j < mc; j++) A.set(mc + i, j, -cs.B[i]*fx[j]); A.setRow(mc + i, cs.A.row(i), mc); B.setRow(mc + i, P.scaled(lin(ref, fu, -1), cs.B[i])); }
        e.vx = P.scaled(fx, -cs.D); e.vx.set(cs.C, mc); e.vu = P.scaled(lin(ref, fu, -1), cs.D);
      }
      e.fx = fx; e.fu = lin(ref, fu, -1);          // the error is fu.u - fx.x
      Object.assign(e, { A, B, P: Pm, Pu });
      e.M = put(put(zeros(N + 3, N + 3), A, 0, 0), B, 0, N); e.nM = norm1(e.M);
      e.g = put(put(zeros(pm.act.length, N + 3), pm.gx, 0, 0), pm.gu, 0, N);
      e.gr = Array.from({ length: pm.act.length }, (_, j) => e.g.row(j));
      e.act = pm.act; e.idx = Array.from(pm.act.keys()).filter(j => pm.act[j]); e.imp = pm.imp; e.nc = pm.nc;
      e.C = put(put(zeros(pm.nc, N + 3), pm.Cx, 0, 0), pm.Cu, 0, N);
      e.wosc = eigvals(A).reduce((w, z) => Math.max(w, Math.abs(z.im)), 0);          // its fastest oscillation, rad/s
      this.ext.set(ck, e);
      return e;
    }
    // ------------------------------------------------------------ which devices conduct
    /* Devices that must switch at this instant. One at a time, the worst first; if that goes round in
       circles, every combination is tried. Returns the device states and the state that the circuit allows.
       hold: devices that have stopped conducting at this very instant. They stay off. */
    settle(key, x, comp, hold, u) {
      hold = hold || new Set(); u = u || this.u; key = key.slice();
      const nd = key.length, seen = new Set(), free = (e, j) => !(e.act[j] === -1 && hold.has(j));
      while (!seen.has(key.join(""))) {
        seen.add(key.join(""));
        let e;
        try { e = this.sys(key.slice(), comp); } catch (why) { break; }
        if (e.nc) {
          const res = mv(e.C, cat(x, u));
          if (maxabs(res) > this.trace) {          // a current without a path: who takes it?
            const vi = mv(e.imp, res); let top = -1;
            for (let j = 0; j < nd; j++) if (e.act[j] === -1 && vi[j] > 0 && !hold.has(j) && (top < 0 || vi[j] > vi[top])) top = j;
            if (top >= 0) { key[top] = 1; continue; }
            this.lost++;                           // nobody: the current is cut off
          }
        }
        x = lin(mv(e.P, x), mv(e.Pu, u));
        const g = mv(e.g, cat(x, u)), bad = []; for (let j = 0; j < nd; j++) if (e.act[j] && g[j] < -this.tol && free(e, j)) bad.push(j);
        if (!bad.length) return [key, x];
        const on = bad.filter(j => e.act[j] === -1), j = (on.length ? on : bad).reduce((a, b) => g[b] < g[a] ? b : a);
        key[j] = e.act[j] === -1 ? 1 : 0;
      }
      let best = null, all = [[]];
      key.forEach((s, j) => { const o = s === 2 ? [2] : this.net.dev[j].vf !== null && !hold.has(j) ? [0, 1] : [0]; all = all.flatMap(k => o.map(v => k.concat(v))); });
      for (const k of all) {
        let e;
        try { e = this.sys(k, comp); } catch (why) { continue; }
        if (e.nc && maxabs(mv(e.C, cat(x, u))) > this.trace) continue;
        const xp = lin(mv(e.P, x), mv(e.Pu, u)), g = mv(e.g, cat(xp, u)); let w = 0;
        for (let j = 0; j < nd; j++) if (e.act[j] && free(e, j)) w = Math.max(w, -g[j]);
        if (!best || w < best[0]) best = [w, k, xp];
      }
      if (!best || best[0] > 1e-3) err("the devices do not settle: " + key.join(""));
      return [best[1], best[2]];
    }
    gate(key, gates, change) {
      key = key.slice();
      for (const name in change) { const j = this.names.indexOf(name), v = change[name]; gates[name] = v; key[j] = v ? 2 : key[j] === 2 ? 0 : key[j]; }
      return key;
    }
    /* Row c: the comparator's margin is c.y - Se t (t from the clock), y = (x, u); it trips at zero. */
    crow(e, Vc) {
      const c = cat(e.sx, e.su).map(v => -v);
      if (e.vx === null) c[e.N + 2] += Vc; else { for (let i = 0; i < e.N; i++) c[i] += e.vx[i]; for (let k = 0; k < 3; k++) c[e.N + k] += e.vu[k]; }
      return c;
    }
    /* First zero of row.y(tau) - slope tau + off on [0, h], y(tau) = e^(M tau) ya. */
    root(e, ya, h, row, slope, off) {
      const f = (y, tau) => dot(row, y) - slope*tau + off;
      let lo = 0, hi = h, glo = f(ya, 0), ghi = f(expmv(e.M, h, ya, e.nM), h);
      if (glo <= 0) {
        const up = dot(row, mv(e.M, ya)) - slope;
        if (up <= 0 || -glo > Math.max(this.tol, 1e-9*this.Ts*up)) return [0, ya];
        while (glo <= 0) {         // it starts at zero, but for rounding, and rises: a device that has just begun to conduct and stops within this step. Go back from h to an instant at which it does
          lo = 0.5*hi; if (lo < 1e-15*this.Ts) return [0, ya];
          glo = f(expmv(e.M, lo, ya, e.nM), lo); if (glo <= 0) { hi = lo; ghi = glo; }
        }
      }
      let tau = lo + (hi - lo)*glo/(glo - ghi);
      for (let it = 0; it < 60; it++) {
        const y = expmv(e.M, tau, ya, e.nM), g = f(y, tau);
        if (g > 0) lo = tau; else hi = tau;
        const dg = dot(row, mv(e.M, y)) - slope;
        let nw = dg !== 0 ? tau - g/dg : 0.5*(lo + hi);
        if (!(nw > lo && nw < hi)) nw = 0.5*(lo + hi);
        const done = Math.abs(nw - tau) < 1e-13*this.Ts || hi - lo < 1e-15*this.Ts;
        tau = nw;
        if (done) break;
      }
      return [tau, expmv(e.M, tau, ya, e.nM)];
    }
    /* Circuit e from t0 to t1. Returns [t, y, what]: what is null at t1, "trip", or the index of the device
       whose condition fails first. It looks for events at nsub instants, and at 8 or more per period of the
       fastest oscillation of this circuit, so that no zero crossing is passed over. */
    advance(e, y, t0, t1, armed, Vc) {
      if (t1 - t0 <= 0) return [t1, y, null];
      const want = Math.ceil(8*(t1 - t0)*e.wosc/(2*Math.PI));
      if (want > 4000) this.notes.add("step cap");
      const nsub = Math.max(this.nsub, Math.min(want, 4000)), h = (t1 - t0)/nsub, E = expm(e.M, h), crow = armed ? this.crow(e, Vc) : null;
      let ya = y, ta = t0;
      for (let i = 0; i < nsub; i++) {
        const yb = mv(E, ya); let best = null;
        for (const j of e.idx) if (dot(e.gr[j], yb) < -this.tol) { const [tau, yr] = this.root(e, ya, h, e.gr[j], 0, 0); if (!best || tau < best[0]) best = [tau, yr, j]; }
        if (armed && dot(crow, yb) - this.Se*(ta + h) < 0) { const [tau, yr] = this.root(e, ya, h, crow, this.Se, -this.Se*ta); if (!best || tau < best[0]) best = [tau, yr, "trip"]; }
        best = this.dip(e, ya, yb, h, ta, crow, best) || best;           // a condition may have failed before that and recovered within this step
        if (best) return [ta + best[0], best[1], best[2]];
        ya = yb; ta += h;
      }
      return [t1, ya, null];
    }
    /* A condition that falls and rises again inside one step can have crossed zero and come back unseen: look at its
       minimum. first: an event that is known already in this step; only what comes before it counts. */
    dip(e, ya, yb, h, ta, crow, first) {
      let end = first ? first[0] : h;
      const da = mv(e.M, ya), db = mv(e.M, yb), rows = e.idx.map(j => [e.gr[j], 0, 0, -this.tol, j]); let best = null;
      if (crow) rows.push([crow, this.Se, -this.Se*ta, 0, "trip"]);
      for (const [row, slope, off, floor, what] of rows) {
        if (!(dot(row, da) - slope < 0 && dot(row, db) - slope > 0)) continue;
        const dg = tau => dot(row, mv(e.M, expmv(e.M, tau, ya, e.nM))) - slope;
        let tm; try { tm = brent(dg, 0, h, 1e-12*this.Ts); } catch (why) { continue; }
        const gm = dot(row, expmv(e.M, tm, ya, e.nM)) - slope*tm + off, size = Math.max(Math.abs(dot(row, ya) + off), Math.abs(dot(row, yb) - slope*h + off));
        if (Math.abs(gm - floor) < 1e-3*size && tm > 1e-6*h && tm < end) this.notes.add("grazing");      // (a device that has just turned on is not)
        if (gm < floor) { const [tau, yr] = this.root(e, ya, tm, row, slope, off); if (tau < end) { end = tau; best = [tau, yr, what]; } }
      }
      return best;
    }
    /* Follow the converter for nper clock periods from the clock of period k0. x: state (with the
       controller's part), key: device states, gates: {name: 0 or 1}. log: an array that receives the
       intervals (circuit, duration, event at the end). Returns [x, key, gates]. */
    run(x, key, gates, o) {
      const { comp = null, Vc = null, k0 = 0, log = null, nper = this.Nph } = o || {}, N = x.length, Ts = this.Ts, u = this.u;
      gates = Object.assign({}, gates); this.lost = 0;
      if (log) this.notes = new Set();
      const bySched = (a, b) => a[0] - b[0] || a[1] - b[1];
      for (let k = k0; k < k0 + nper; k++) {
        const ph = k % this.Nph, sched = this.prog[ph].filter(q => q[0] === "clk").map(q => [q[1], 0, null, q[2]]);
        sched.push([this.tarm + this.tb, 1, null, "arm"], [this.Dmax*Ts, 2, null, "dmax"]);
        sched.sort(bySched);
        let t = 0, armed = false, tripped = false, zero = 0, held = new Set(), theld = -1;
        if (this.held !== null) { x = this.taken(this.sys(key, comp), x); if (log) log.push({ key, dur: 0, ev: ["take"], t: 0, xm: x.slice() }); }        // the clock takes over what the network shows
        for (;;) {
          const tn = sched.length ? sched[0][0] : Ts, last = tn >= Ts;
          if (last && sched.length && sched[0][2] !== null) err("a gate event falls behind the end of its period: the on-time and its delays do not fit into it. Either the converter cannot reach the output voltage at this input voltage and load, or its delays are too long for this clock");
          const e = this.sys(key, comp); let [t1, y, what] = this.advance(e, cat(x, u), t, Math.min(tn, Ts), armed && !tripped, Vc);
          x = y.slice(0, N);
          const seg = { key, dur: t1 - t, ev: ["none"], t: t1, xm: x.slice() };
          zero = t1 - t <= 0 ? zero + 1 : 0;
          if (zero > 200) err("events pile up at one instant");
          t = t1;
          if (what === null && last) { seg.ev = ["end"]; if (log) log.push(seg); break; }
          if (what === null) {                     // a scheduled event
            const [, , ref, ch] = sched.shift();
            if (ch === "arm") { armed = true; if (!tripped && dot(this.crow(e, Vc), y) - this.Se*t <= 0) what = "blank"; else seg.ev = ["arm"]; }
            else if (ch === "dmax") what = tripped ? null : "dmax";
            else { if (t - theld > 1e-12*Ts) held = new Set(); [key, x] = this.settle(this.gate(key, gates, ch), x, comp, held); seg.ev = ["gate", ref, key, x.slice()]; }
          }
          if (what === "trip" || what === "blank" || what === "dmax") {
            tripped = true; seg.ev = [what, ph];
            for (const [ref, off, ch] of this.prog[ph]) if (ref === "trip") sched.push([t + off, 3, [ph, off], ch]);
            sched.sort(bySched);
          } else if (what !== null) {              // a device's condition has failed
            const k2 = key.slice();
            if (t - theld > 1e-12*Ts) held = new Set();
            if (key[what] === 1) { k2[what] = 0; theld = t; held.add(what); } else k2[what] = 1;       // its current is zero: it stays off for as long as the clock stands
            [key, x] = this.settle(k2, x, comp, held);
            seg.ev = ["auto", what, key, x.slice()];
          }
          if (log) log.push(seg);
        }
      }
      return [x, key, gates];
    }

    taken(e, x) { x = x.slice(); x[this.m - 1] = dot(e.take[0], x) + dot(e.take[1], this.u); return x; }       // sample and hold: the last state of the network at the clock

    // ------------------------------------------------------------ periodic operating point
    /* What the small-signal analysis needs of every interval of a logged cycle. */
    events(log, comp) {
      const u = this.u;
      return log.map(sg => {
        const e = this.sys(sg.key, comp), ev = sg.ev, N = e.N, xm = sg.xm.slice(0, N), fm = lin(mv(e.A, xm), mv(e.B, u));      // velocity before the event
        const d = { e, dur: sg.dur, kind: ev[0], Phi: sg.dur > 0 ? expm(e.A, sg.dur) : eye(N) };
        if (ev[0] === "gate" || ev[0] === "auto") {
          const e2 = this.sys(ev[2], comp), xp = ev[3].slice(0, N);
          d.Pn = e2.P; d.Pun = e2.Pu; d.ref = ev[1];
          // the outputs may step at the event (vo: a capacitor's ESR; the input current: a switch): before minus after
          d.dout = lin(lin(mv(e.O, xm), mv(e.Ou, u)), lin(mv(e2.O, xp), mv(e2.Ou, u)), -1);
          d.kv = lin(mv(e2.P, fm), lin(mv(e2.A, xp), mv(e2.B, u)), -1);                     // the kick per second
          if (ev[0] === "auto") { const c = e.gr[ev[1]]; d.cx = c.slice(0, N); d.cu = c.slice(N); d.gd = dot(d.cx, fm); }
        } else if (ev[0] === "trip") {             // comparator: hi x + hv x + Se t = const
          const hi = e.sx, hv = e.vx === null ? new Float64Array(N) : P.scaled(e.vx, -1);
          Object.assign(d, { ph: ev[1], hi, hv, su: e.su, Si: dot(hi, fm) + this.Se, Sv: dot(hv, fm), vu: e.vu === null ? new Float64Array(3) : e.vu });
        } else if (ev[0] === "take") {             // state after = Pn state before + Pun u
          d.Pn = eye(N); d.Pn.setRow(this.m - 1, e.take[0]); d.Pun = zeros(N, 3); d.Pun.setRow(this.m - 1, e.take[1]); d.ref = null; d.kv = new Float64Array(N);
        } else if (ev[0] === "blank" || ev[0] === "dmax")
          err("the comparator does not decide the on-time (" + (ev[0] === "blank" ? "it waits for the end of the blanking time" : "the duty limit does") + "): there is no small-signal current loop");
        return d;
      });
    }
    /* Map of a small deviation over one cycle, and in the last column its sensitivity to a constant control
       voltage (vc). kgain scales the compensator, dSe is added to the ramp. */
    mono(evs, kgain, vc, dSe) {
      kgain = kgain === undefined ? 1 : kgain;
      const N = evs[0].e.N, c = N + 1, dts = {}; let S = put(zeros(N, c), eye(N), 0, 0);
      for (const d of evs) {
        S = mul(d.Phi, S);
        if (d.kind === "trip") {
          const h = lin(d.hi, d.hv, kgain), Sd = d.Si + (dSe || 0) + kgain*d.Sv, r = P.scaled(P.vm(h, S), -1/Sd);
          r[N] = vc ? r[N] + 1/Sd : 0; dts[d.ph] = r;
        } else if (d.kind === "auto" || d.kind === "gate" || d.kind === "take") {
          const r = d.kind === "auto" ? P.scaled(P.vm(d.cx, S), -1/d.gd) : d.ref === null ? null : dts[d.ref[0]];
          S = mul(d.Pn, S);
          if (r) for (let i = 0; i < N; i++) for (let j = 0; j < c; j++) S.a[i*c + j] += d.kv[i]*r[j];
        }
      }
      return { Phi: P.sub(S, 0, N, 0, N), phc: S.col(N) };
    }
    /* Periodic operating point with the mean of vo equal to Vref: Newton's method on the state at the clock
       and on the control voltage. If that leads nowhere, a second start lets the control voltage change by a
       fifth at most from step to step, a third one begins at the valley of iL besides, and the last one takes no step that
       makes the cycle close worse. */
    solve() {
      if (this.tspike > 0 && this.orbit === null) {
        // the search passes the spike at the turn-on with a longer blanking time, and what it finds is then followed once with the
        // true one
        const tb = this.tb; this.tb = Math.max(tb, 2*this.tspike); this.tspike = 0;
        try { this.solve(); } finally { this.tb = tb; }
        const need = this.spikeEnds() - this.tarm;
        if (need > tb) err("the inductance of the shunt turns the edge of the current into a spike that trips the comparator at once: a blanking time of at least " + Math.ceil(1e9*need) + " ns, or a filter nearer to Ls/Rs = " + P.said(1e9*this.lead) + " ns");
      }
      const starts = [[this.guess, null]];
      if (this.orbit === null) { starts.push([this.guess, 0.2]); if (this.valley !== null) starts.push([Object.assign({}, this.guess, { iL: this.valley }), 0.2]); starts.push([this.guess, "short"]); }
      let first = null, got = null;
      for (const [g, limit] of starts) { try { got = limit === "short" ? this.shortSteps(g) : this.newton(g, limit); break; } catch (why) { first = first || why; } }
      if (!got) throw first;
      const { x, key, gates, Vc, log } = got, m = this.m;
      this.ttrip = log.filter(s => s.ev[0] === "trip").map(s => s.t);
      const late = Math.max(...this.ttrip);
      if (late > this.Dmax*this.Ts) err("the comparator would have to trip at " + (late/this.Ts).toFixed(3) + " of the period, later than the duty limit Dmax = " + this.Dmax.toFixed(3) + " (the switch conducts td longer than the command)");
      if (this.notes.size) warn("the operating point of this circuit: " + [...this.notes].sort().join(", ") + " (grazing: a condition comes within 0.1 % of its threshold, and a small disturbance can change the sequence of events; step cap: an oscillation is tested at fewer than 8 instants per period)");
      this.orbit = { x: x.slice(0, m), key, gates, Vc, log };
      const cut = ev => ev[0] === "gate" || ev[0] === "auto" ? [ev[0], ev[1], ev[2], ev[3].slice(0, m)] : ev;
      this.evOpen = this.events(log.map(s => Object.assign({}, s, { xm: s.xm.slice(0, m), ev: cut(s.ev) })), "open");
      this.Vc = Vc;
      return this;
    }
    /* The last instant after a clock, and before the trip, at which signal and ramp together come down through the control voltage at
       the operating point; 0 if they do not. */
    spikeEnds() {
      let x = cat(this.orbit.x, [0]), last = 0, t0 = 0, trip = false;
      for (const sg of this.orbit.log) {
        if (sg.dur > 0 && !trip) {
          const e = this.sys(sg.key, null), row = this.crow(e, this.orbit.Vc), h = sg.dur/1000, E = expm(e.M, h); let y = cat(x, this.u), m0 = 0;
          for (let k = 0; k <= 1000; k++) { const m = dot(row, y) - this.Se*(t0 + k*h); if (k && m0 < 0 && m >= 0) last = Math.max(last, t0 + (k - m/(m - m0))*h); y = mv(E, y); m0 = m; }
        }
        t0 += sg.dur; trip = trip || sg.ev[0] === "trip"; if (sg.ev[0] === "end") { t0 = 0; trip = false; }
        x = (sg.ev[0] === "gate" || sg.ev[0] === "auto" ? sg.ev[3] : sg.xm).slice();
      }
      return last;
    }
    newton(guess, limit) {
      const m = this.m, dmax = this.Dmax, tol = this.ptol; let x, key, gates, Vc, res, bad, log;
      if (this.orbit) { ({ key, gates, Vc } = this.orbit); x = cat(this.orbit.x, [0]); }
      else {
        x = new Float64Array(m + 1); gates = Object.assign({}, this.gates0); Vc = this.Vc0;
        for (const name in guess) { const i = this.net.st.indexOf(name); if (i >= 0) x[i] = guess[name]; }
        x.set(this.z0, this.np);
        key = this.net.dev.map(d => d.kind === "Q" && gates[d.name] ? 2 : 0);
        [key, x] = this.settle(key, x, null);
      }
      this.Dmax = Math.max(dmax, 0.98);            // the duty limit is checked on the result
      try {
        for (let i = 0; i < (this.orbit ? 0 : 6); i++) { x[m] = 0; [x, key, gates] = this.run(x, key, gates, { Vc }); }
        for (let it = 0; it < 80; it++) {
          x[m] = 0; log = [];
          const [xT, keyT, gatesT] = this.run(x, key, gates, { Vc, log });
          res = new Float64Array(m + 1); bad = 0;
          for (let i = 0; i < m; i++) { res[i] = xT[i] - x[i]; bad = Math.max(bad, Math.abs(res[i])/(1 + Math.abs(x[i]))); }
          res[m] = xT[m]/this.T; bad = Math.max(bad, Math.abs(res[m]));
          if (bad < (it < 40 ? tol : Math.max(tol, 1e-7)) && keyT.join() === key.join()) return { x, key, gates, Vc, log };
          const { Phi, phc } = this.mono(this.events(log, null), 1, true), J = zeros(m + 1, m + 1);
          for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) J.set(i, j, Phi.get(i, j) - (i === j ? 1 : 0)); J.set(i, m, phc[i]); }
          for (let j = 0; j < m; j++) J.set(m, j, Phi.get(m, j)/this.T);
          J.set(m, m, phc[m]/this.T);
          let dx = solve(J, P.scaled(res, -1));
          if (limit !== null && Math.abs(dx[m]) > limit*Math.abs(this.Vc0)) dx = P.scaled(dx, limit*Math.abs(this.Vc0)/Math.abs(dx[m]));
          x = x.slice(); for (let i = 0; i < m; i++) x[i] += dx[i];
          Vc += dx[m];
          try { [key, x] = this.settle(keyT, x, null); } catch (why) { [key, x] = this.settle(keyT, xT, null); }     // the step went past the boundary of discontinuous conduction
          gates = gatesT;
        }
      } finally { this.Dmax = dmax; }
      return err("no periodic operating point found: the cycle closes to " + bad.toExponential(1) + ", with the events " + log.map(s => s.ev[0] === "auto" ? "auto " + this.names[s.ev[1]] : s.ev[0]).join(", "));
    }
    /* The same search without a run-up and with steps that are halved until the cycle closes better than before: for a very
       large ripple, and for a current loop that is unstable, so that a run-up leads away from the operating point. */
    shortSteps(guess) {
      const m = this.m, dmax = this.Dmax; let x = new Float64Array(m + 1), key = this.net.dev.map(d => d.kind === "Q" && this.gates0[d.name] ? 2 : 0);
      const look = (x, key, gates, Vc) => {
        x = x.slice(); x[m] = 0; const log = [], [xT, keyT, gatesT] = this.run(x, key, gates, { Vc, log }), res = new Float64Array(m + 1); let bad = 0, far = 0;
        for (let i = 0; i <= m; i++) { res[i] = i < m ? xT[i] - x[i] : xT[m]/this.T; const r = Math.abs(res[i])/(i < m ? 1 + Math.abs(x[i]) : 1); bad = Math.max(bad, r); far += r*r; }
        return { x, key, gates, Vc, log, keyT, gatesT, res, bad, far: Math.sqrt(far), ev: this.events(log, null) };
      };
      for (const name in guess) { const i = this.net.st.indexOf(name); if (i >= 0) x[i] = guess[name]; }
      x.set(this.z0, this.np);
      this.Dmax = Math.max(dmax, 0.98);            // the duty limit is checked on the result
      try {
        [key, x] = this.settle(key, x, null);
        let s = look(x, key, Object.assign({}, this.gates0), this.Vc0);
        for (let it = 0; it < 80; it++) {
          if (s.bad < (it < 40 ? this.ptol : Math.max(this.ptol, 1e-7)) && s.keyT.join() === s.key.join()) return s;
          const { Phi, phc } = this.mono(s.ev, 1, true), J = zeros(m + 1, m + 1);
          for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) J.set(i, j, Phi.get(i, j) - (i === j ? 1 : 0)); J.set(i, m, phc[i]); }
          for (let j = 0; j < m; j++) J.set(m, j, Phi.get(m, j)/this.T);
          J.set(m, m, phc[m]/this.T);
          const dx = solve(J, P.scaled(s.res, -1)); let best = null;
          for (let part = 1; part > 1e-3 && (!best || best.far > 0.95*s.far); part /= 2) {
            try {
              x = s.x.slice(); for (let i = 0; i < m; i++) x[i] += part*dx[i];
              [key, x] = this.settle(s.keyT, x, null);
              const q = look(x, key, s.gatesT, s.Vc + part*dx[m]);
              if (!best || q.far < best.far) best = q;
            } catch (why) { continue; }            // a cycle without a trip: this step is too long
          }
          if (!best) break;
          s = best;
        }
      } finally { this.Dmax = dmax; }
      return err("no periodic operating point found");
    }
    /* Close the voltage loop: vc = A(s) (Vref - vo), comp = [num, den] with one integrator; sense: with a second filter
       stage, where the output is sensed ("load", "first" or ["split", tau, k]). The compensator's
       periodic state follows from the known operating point; Newton on the closed loop itself then covers a
       cycle with more than one trip, whose instants the compensator's ripple can move. */
    close(comp, sense, line) {
      const cs = css(comp, sense, line), m = this.m, u = this.u, o = this.orbit, N = this.sys(o.key, cs).N, nc = N - m, seen = this.first && cs.sense !== "load" ? 2 : 0;
      if (cs.D !== 0 && this.evOpen.some(d => d.dout && Math.abs(d.dout[seen]) > 1e-9*Math.max(Math.abs(this.Vref), 1)))
        err("this compensator has a direct path from the output voltage to the control voltage, and the output voltage of this converter steps at the switching instants: give the compensator its high-frequency pole");
      let Pp = eye(N + 3), trip = null;
      for (const sg of o.log) {
        const e = this.sys(sg.key, cs);
        Pp = mul(expm(e.M, sg.dur), Pp);
        if (sg.ev[0] === "trip" && !trip) trip = [P.vm(this.crow(e, null), Pp), sg.t];
        if (sg.ev[0] === "gate" || sg.ev[0] === "auto") { const e2 = this.sys(sg.ev[2], cs); Pp = mul(put(put(eye(N + 3), e2.P, 0, 0), e2.Pu, 0, N), Pp); }
        else if (sg.ev[0] === "take") { const J = eye(N + 3); J.setRow(m - 1, cat(...e.take)); Pp = mul(J, Pp); }
      }
      const xc = new Float64Array(nc), known = cat(o.x, new Float64Array(nc), u), rhs = mv(Pp, known).slice(m, N);     // x(T) = P x(0): the plant's part is known
      if (nc > 1) { const K = zeros(nc, nc - 1); for (let i = 0; i < nc; i++) for (let j = 0; j < nc - 1; j++) K.set(i, j, (i === j ? 1 : 0) - Pp.get(m + i, m + j)); xc.set(lsq(K, rhs)); }
      const [row, tt] = trip;                      // the integrator's state: the margin is zero at the first trip
      xc[nc - 1] -= (dot(row, cat(o.x, xc, u)) - this.Se*tt)/row[N - 1];
      let x = cat(o.x, xc), key = o.key, gates = o.gates, log = null, ok = false;
      for (let it = 0; it < 40; it++) {
        log = [];
        const [xT, keyT, gatesT] = this.run(x, key, gates, { comp: cs, log }); let bad = 0;
        for (let i = 0; i < N; i++) bad = Math.max(bad, Math.abs(xT[i] - x[i])/(1 + Math.abs(x[i])));
        if (bad < (it < 20 ? this.ptol : Math.max(this.ptol, 1e-7)) && keyT.join() === key.join()) { ok = true; break; }
        x = lin(x, solve(addM(this.mono(this.events(log, cs)).Phi, eye(N), -1), lin(x, xT, -1)));
        key = keyT; gates = gatesT;
      }
      if (!ok) err("no periodic operating point with the loop closed");
      this.comp = cs; this.cpair = comp; this.xcl = x; this.logCl = log; this.evCl = this.events(log, cs);
      return this;
    }

    // ------------------------------------------------------------ small-signal solution
    /* Periodic solution p(t) = x~(t) e^(-st) of the perturbed converter, for several causes at once. cols: a list
       of {chan: 0 (vg) or 1 (io), of unit amplitude; vc: a signal added to the control voltage}. opt.kg: factor
       on the compensator; opt.cur: the voltage loop is not in the comparator's row; opt.shift: move the trip of
       this clock period by one second and let no comparator react; opt.row: a row on the state, whose average is
       wanted instead of the outputs. Returns for every column p just before every trip (at) and the averages of
       vo e^(-st), of the input current times e^(-st) and, behind a second stage, of the first capacitor's voltage
       times e^(-st), or of the row (out). In every interval the state obeys
       p' = (A - s) p + b, so the integral of a row l of it is l (A - s)^-1 times what p gains less what b adds.
       An output is its own function of the state in every interval, and where it steps at an event, a shift of
       the event's instant adds that step times the shift. */
    lin(evs, s, cols, opt) {
      opt = opt || {};
      const N = evs[0].e.N, nq = cols.length, W = N + nq, kg = opt.cur ? 0 : opt.kg === undefined ? 1 : opt.kg, dts = {}, at = {}, K = opt.row ? 1 : evs[0].e.O.r, slow = s.abs()*this.T <= 1e-4;
      let Sr = new Float64Array(N*W), Si = new Float64Array(N*W), Tr = new Float64Array(N*W), Ti = new Float64Array(N*W);
      const Qr = new Float64Array(K*W), Qi = new Float64Array(K*W), xr = new Float64Array(N), xi = new Float64Array(N);
      for (let i = 0; i < N; i++) Sr[i*W + i] = 1;
      for (const d of evs) {
        const e = d.e, t = d.dur, rows = opt.row ? [opt.row] : e.Or || (e.Or = Array.from({ length: K }, (_, k) => e.O.row(k)));
        if (t > 0 && slow) {                       // near s = 0 a state that only integrates makes A - s singular
          const [E, G, H] = this.integrals(d, s), S = new CMat(N, W, Sr, Si), GS = cC(G, S), R = cC(E, S);
          for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const l = rows[k][i]; if (l) for (let j = 0; j < W; j++) { Qr[k*W + j] += l*GS.re[i*W + j]; Qi[k*W + j] += l*GS.im[i*W + j]; } }
          Sr = R.re; Si = R.im;
          cols.forEach((q, c) => {
            if (q.chan === undefined) return;
            const b = e.B.col(q.chan), g = cC(G, P.ccol(b)), h = cC(H, P.ccol(b));
            for (let k = 0; k < K; k++) { for (let i = 0; i < N; i++) { Qr[k*W + N + c] += rows[k][i]*h.re[i]; Qi[k*W + N + c] += rows[k][i]*h.im[i]; } if (!opt.row) Qr[k*W + N + c] += e.Ou.get(k, q.chan)*t; }
            for (let i = 0; i < N; i++) { Sr[i*W + N + c] += g.re[i]; Si[i*W + N + c] += g.im[i]; }
          });
        } else if (t > 0) {
          const F = (e.F || (e.F = new P.Shifted(e.A))).set(s), m = Math.exp(-s.re*t), zr = m*Math.cos(s.im*t), zi = -m*Math.sin(s.im*t), Ph = d.Phi.a;
          Tr.fill(0); Ti.fill(0);
          for (let i = 0; i < N; i++) {            // T = e^((A - s) t) S
            const o = i*W;
            for (let l = 0; l < N; l++) { const v = Ph[i*N + l]; if (v !== 0) for (let j = 0, p = l*W; j < W; j++) { Tr[o + j] += v*Sr[p + j]; Ti[o + j] += v*Si[p + j]; } }
            for (let j = o; j < o + W; j++) { const u = Tr[j], v = Ti[j]; Tr[j] = zr*u - zi*v; Ti[j] = zr*v + zi*u; }
          }
          const gs = [];
          cols.forEach((q, c) => {
            if (q.chan === undefined) return;
            const gr = new Float64Array(N), gi = new Float64Array(N), b = e.B.col(q.chan);
            for (let i = 0; i < N; i++) { let v = 0; for (let l = 0; l < N; l++) v += Ph[i*N + l]*b[l]; gr[i] = zr*v - b[i]; gi[i] = zi*v; }
            F.right(gr, gi); gs.push([c, gr, gi, b, q.chan]);
          });
          for (let k = 0; k < K; k++) {
            xr.set(rows[k]); xi.fill(0); F.left(xr, xi);
            for (let i = 0; i < N; i++) { const a = xr[i], b = xi[i]; if (a !== 0 || b !== 0) for (let j = 0, p = i*W, o = k*W; j < W; j++) { const u = Tr[p + j] - Sr[p + j], v = Ti[p + j] - Si[p + j]; Qr[o + j] += a*u - b*v; Qi[o + j] += a*v + b*u; } }
            for (const [c, gr, gi, b, chan] of gs) {
              let u = opt.row ? 0 : e.Ou.get(k, chan)*t, v = 0;
              for (let i = 0; i < N; i++) { const p = gr[i] - t*b[i], q = gi[i]; u += xr[i]*p - xi[i]*q; v += xr[i]*q + xi[i]*p; }
              Qr[k*W + N + c] += u; Qi[k*W + N + c] += v;
            }
          }
          for (const [c, gr, gi] of gs) for (let i = 0; i < N; i++) { Tr[i*W + N + c] += gr[i]; Ti[i*W + N + c] += gi[i]; }
          let q = Sr; Sr = Tr; Tr = q; q = Si; Si = Ti; Ti = q;
        }
        if (d.kind === "trip") {
          at[d.ph] = [Sr.slice(), Si.slice()];
          let row;
          if (opt.shift !== undefined) { row = { re: new Float64Array(W), im: new Float64Array(W) }; if (d.ph === opt.shift) for (let c = 0; c < nq; c++) row.re[N + c] = 1; }
          else {
            const h = lin(d.hi, d.hv, kg), Sd = d.Si + kg*d.Sv; row = rowS(h, Sr, Si, W, -1/Sd);
            for (let c = 0; c < nq; c++) { const q = cols[c]; row.re[N + c] -= ((q.vc ? -q.vc : 0) + (q.chan === undefined ? 0 : d.su[q.chan] - kg*d.vu[q.chan]))/Sd; }
          }
          dts[d.ph] = row;
        } else if (d.kind === "auto" || d.kind === "gate" || d.kind === "take") {
          let row = null;
          if (d.kind === "auto") { row = rowS(d.cx, Sr, Si, W, -1/d.gd); for (let c = 0; c < nq; c++) if (cols[c].chan !== undefined) row.re[N + c] -= d.cu[cols[c].chan]/d.gd; }
          else if (d.ref !== null) {               // slaved to a trip: it moves with it
            const l = cexp(s.mul(-d.ref[1])), r0 = dts[d.ref[0]]; row = { re: new Float64Array(W), im: new Float64Array(W) };
            for (let j = 0; j < W; j++) { row.re[j] = r0.re[j]*l.re - r0.im[j]*l.im; row.im[j] = r0.re[j]*l.im + r0.im[j]*l.re; }
          }
          const same = d.same === undefined ? (d.same = isEye(d.Pn)) : d.same;
          if (!same) {
            Tr.fill(0); Ti.fill(0); const Pn = d.Pn.a;
            for (let i = 0; i < N; i++) for (let l = 0; l < N; l++) { const v = Pn[i*N + l]; if (v !== 0) for (let j = 0, p = l*W, o = i*W; j < W; j++) { Tr[o + j] += v*Sr[p + j]; Ti[o + j] += v*Si[p + j]; } }
            let q = Sr; Sr = Tr; Tr = q; q = Si; Si = Ti; Ti = q;
          }
          if (row) {
            if (!opt.row) for (let k = 0; k < K; k++) { const v = d.dout[k]; if (v !== 0) for (let j = 0; j < W; j++) { Qr[k*W + j] += v*row.re[j]; Qi[k*W + j] += v*row.im[j]; } }
            for (let i = 0; i < N; i++) { const v = d.kv[i]; if (v !== 0) for (let j = 0; j < W; j++) { Sr[i*W + j] += v*row.re[j]; Si[i*W + j] += v*row.im[j]; } }
          }
          for (let c = 0; c < nq; c++) if (cols[c].chan !== undefined) for (let i = 0; i < N; i++) Sr[i*W + N + c] += d.Pun.get(i, cols[c].chan);
        }
      }
      const I = new CMat(N, N), q = new CMat(N, nq);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) { I.re[i*N + j] = (i === j ? 1 : 0) - Sr[i*W + j]; I.im[i*N + j] = -Si[i*W + j]; }
        for (let c = 0; c < nq; c++) { q.re[i*nq + c] = Sr[i*W + N + c]; q.im[i*nq + c] = Si[i*W + N + c]; }
      }
      const p0 = new CLU(I).solve(q);
      const close = (re, im, n, f) => {            // (re + j im)(p0, 1) for every column, times f
        const R = new CMat(n, nq);
        for (let i = 0; i < n; i++) for (let c = 0; c < nq; c++) {
          let a = re[i*W + N + c], b = im[i*W + N + c];
          for (let j = 0; j < N; j++) { const u = re[i*W + j], v = im[i*W + j], x = p0.re[j*nq + c], y = p0.im[j*nq + c]; a += u*x - v*y; b += u*y + v*x; }
          R.re[i*nq + c] = a*f; R.im[i*nq + c] = b*f;
        }
        return R;
      };
      const trips = {}; for (const ph in at) trips[ph] = close(at[ph][0], at[ph][1], N, 1);
      return { at: trips, out: close(Qr, Qi, K, 1/this.T) };
    }
    /* e^((A - s) t), its integral from 0 to t, and the integral of that, near s = 0: from the exponential of a larger
       matrix, without a division. Complex numbers as real 2 x 2 blocks. */
    integrals(d, s) {
      const A = d.e.A, N = A.r, t = d.dur, z = cexp(s.mul(-t)), E = new CMat(N, N);
      for (let i = 0; i < N*N; i++) { E.re[i] = z.re*d.Phi.a[i]; E.im[i] = z.im*d.Phi.a[i]; }
      const Z = zeros(6*N, 6*N), Ms = zeros(2*N, 2*N);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = A.get(i, j) - (i === j ? s.re : 0); Ms.set(i, j, v); Ms.set(N + i, N + j, v); }
      for (let i = 0; i < N; i++) { Ms.set(i, N + i, s.im); Ms.set(N + i, i, -s.im); }
      put(put(put(Z, Ms, 0, 0), eye(2*N), 0, 2*N), eye(2*N), 2*N, 4*N);
      const X = expm(Z, t), cut = j0 => { const M = new CMat(N, N); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { M.re[i*N + j] = X.get(i, j0 + j); M.im[i*N + j] = X.get(N + i, j0 + j); } return M; };
      return [E, cut(2*N), cut(4*N)];
    }
    evs(closed) { return closed || (closed === undefined && this.evCl) ? this.evCl : this.evOpen; }
    _s(s) { return P.aside(s, this.T); }
    _what(list) { let closed, k = 0; for (const v of list) if (typeof v === "string") k = v === "first" && this.first ? 2 : 0; else closed = v; return [closed, k]; }       // closed or not, load or "first", in either order
    Gvc(s, at) { return this.lin(this.evOpen, this._s(s), [{ vc: 1 }]).out.get(this._what([at])[1], 0); }                 // vo/vc with the voltage loop open
    Gvg(s, ...what) { const [closed, k] = this._what(what); return this.lin(this.evs(closed), this._s(s), [{ chan: 0 }]).out.get(k, 0); }   // vo/vg; closed loop once close() was called, unless false is given
    Zo(s, ...what) { const [closed, k] = this._what(what); return this.lin(this.evs(closed), this._s(s), [{ chan: 1 }]).out.get(k, 0); }    // vo/io, io fed into the load node
    Zin(s, closed) { return this.lin(this.evs(closed), this._s(s), [{ chan: 0 }]).out.get(1, 0).inv(); }     // vg/iin
    three(s) { const r = this.lin(this.evOpen, this._s(s), [{ vc: 1 }, { chan: 0 }, { chan: 1 }]).out; return [r.get(0, 0), r.get(0, 1), r.get(0, 2)]; }
    state(s, name, chan) { return this.lin(this.evOpen, this._s(s), [chan === undefined ? { vc: 1 } : { chan }], { row: unit(this.m, this.net.st.indexOf(name)) }).out.get(0, 0); }       // of one state
    loop() { if (!this.evCl) err("the voltage loop is open: this needs a compensator"); return this.evCl; }
    Tv(s) { const ev = this.loop(); return this.lin(ev, this._s(s), [{ vc: 1 }], { cur: true, row: ev[0].e.vx }).out.get(0, 0).neg(); }      // ordinary loop gain
    Tm(s) { const ev = this.loop(), Y = this.lin(ev, this._s(s), [{ vc: 1 }], { row: ev[0].e.vx }).out.get(0, 0); return Y.neg().div(Y.add(1)); }    // what a network analyzer reads
    // With one unloaded voltage tap, a unit AC series source before the
    // compensator is equivalent to an additive command of -A(s). If U is
    // the closed-loop tap voltage per unit command, either source returns
    // Y = -A(s) U and signed T = -Y / (1 + Y), including sampled dynamics.
    // Real input loading can break this equivalence. A separate droop path
    // or an open loop must never inherit this approximation.
    get Tdivider() {
      const cs = this.comp;
      if (!this.evCl || !cs || cs.line) return undefined;
      const tap = cs.sense;
      if (tap === "load" || (tap === "first" && this.first)) return this.Tm;
      // A two-element TL431 split is the parallel LED / divider model.
      // Only a specified, loaded Rh-Ch junction has a physical FBM here.
      return this.first && Array.isArray(tap) && tap[0] === "split" && tap.length === 3 &&
        Number.isFinite(tap[1]) && tap[1] > 0 && Number.isFinite(tap[2]) && tap[2] > 1
        ? this._splitDivider : undefined;
    }
    _splitDivider(s) {
      // u = FBT - FBM, tau = Rh Ch, k = 1 + Rh / Rin. KCL gives
      // (k+s*tau) FBT = OUT + s*tau V1 + (1+s*tau) u.
      // Thus FBT/u = (1+s*tau) / [(k+s*tau)(1+Tm)], and the signed
      // probe is -FBM/FBT = u/FBT - 1. As for BuckExact, retain local
      // divider loading and neglect current taken from the two rails.
      const [,tau,k] = this.comp.sense, t = Circuit.prototype.Tm.call(this,s);
      return t.add(t.add(1).mul(k-1).div(this._s(s).mul(tau).add(1)));
    }
    /* Folded loop gain. With two trips in a cycle it is a matrix over them; returned is its eigenvalue for a
       perturbation that moves both trips alike. */
    Tstar(s) {
      const ev = this.loop(), tr = ev.filter(d => d.kind === "trip"), n = tr.length, Di = [], Dv = [];
      s = this._s(s);
      for (let i = 0; i < n; i++) { Di.push([]); Dv.push([]); }
      tr.forEach((dm, c) => {
        const at = this.lin(ev, s, [{}], { shift: dm.ph }).at;
        tr.forEach((dj, j) => { const p = at[dj.ph]; Di[j][c] = rowC(dj.hi, p)[0].add(j === c ? dj.Si : 0); Dv[j][c] = rowC(dj.hv, p)[0].add(j === c ? dj.Sv : 0); });
      });
      if (n === 1) return Dv[0][0].div(Di[0][0]);
      if (n > 2) err("the folded loop gain is worked out for one or two trips in a cycle");
      const det = Di[0][0].mul(Di[1][1]).sub(Di[0][1].mul(Di[1][0])), M = [0, 1].map(c => [       // Di^-1 Dv
        Di[1][1].mul(Dv[0][c]).sub(Di[0][1].mul(Dv[1][c])).div(det), Di[0][0].mul(Dv[1][c]).sub(Di[1][0].mul(Dv[0][c])).div(det)]);
      const a = M[0][0], c = M[0][1], b = M[1][0], d = M[1][1], h = a.sub(d).mul(0.5), q = h.mul(h).add(b.mul(c)), ra = q.abs(), root = new Cx(Math.sqrt((ra + q.re)/2), (q.im < 0 ? -1 : 1)*Math.sqrt(Math.max(0, (ra - q.re)/2)));
      let best = null;
      for (const l of [a.add(d).mul(0.5).add(root), a.add(d).mul(0.5).sub(root)]) {
        const v = b.abs() + l.sub(a).abs() > c.abs() + l.sub(d).abs() ? [b, l.sub(a)] : [l.sub(d), c], w = v[0].add(v[1]).abs()/Math.hypot(v[0].abs(), v[1].abs());
        if (!best || w > best[0]) best = [w, l];
      }
      return best[1];
    }
    multipliers(kgain, closed) {
      const ev = closed === undefined ? (this.evCl || this.evOpen) : closed ? this.evCl : this.evOpen; if (kgain !== undefined && kgain !== 1) return eigvals(this.mono(ev, kgain).Phi);
      return ev.mu || (ev.mu = eigvals(this.mono(ev).Phi));                 // of the converter as it is: asked for again and again
    }
    radius(kgain) { return this.multipliers(kgain)[0].abs(); }
    stable(tol) { return this.radius() < 1 - (tol || 1e-9); }
    /* Factors on the compensator gain between which the loop is stable, and the frequency at the upper limit:
       [lower, upper, Hz]. [NaN, NaN, null]: the converter is unstable as it stands. */
    gainRange(kmax, npts) {
      this.loop(); kmax = kmax || 1e3; npts = npts || 241;
      const rho = k => this.radius(k) - 1; let up = Infinity, fz = null, lo = 0;
      if (rho(1) > -1e-9) return [NaN, NaN, null];
      const ks = logspace(1, kmax, npts);
      for (let i = 0; i + 1 < npts; i++) if (rho(ks[i + 1]) > 0) { up = brent(rho, ks[i], ks[i + 1], 1e-12, 1e-12); fz = this.ring(up); break; }
      for (let i = 0; i + 1 < npts; i++) if (rho(1/ks[i + 1]) > 0) { lo = brent(rho, 1/ks[i + 1], 1/ks[i], 1e-12, 1e-12); break; }
      return [lo, up, fz];
    }
    gainMargin() { return this.gainRange().slice(1); }                      // [factor, Hz]
    /* Frequency (Hz) of the least damped deviation, as the output voltage shows it. In a cycle of several clock
       periods the deviation is e^(lambda t) times a function that repeats with the cycle, so the output voltage
       shows lines at the multiplier's frequency plus whole multiples of 1/T: the strongest is returned. */
    ring(kgain) {
      kgain = kgain === undefined ? 1 : kgain;
      const evs = this.evCl || this.evOpen, Phi = this.mono(evs, kgain).Phi, z = eigvals(Phi)[0];
      if (this.Nph < 2) return Math.abs(z.arg())/(2*Math.PI*this.T);
      const v = eigvec(Phi, z), lam = new Cx(Math.log(z.abs())/this.T, z.arg()/this.T), [t, y] = this.modeShape(evs, v, kgain); let best = [-1, 0];
      for (let k = -2*this.Nph; k <= 2*this.Nph; k++) {
        const p = lam.add(new Cx(0, 2*Math.PI*k/this.T)); let sum = new Cx(0, 0), last = null;
        t.forEach((tk, i) => { const w = y[i].mul(cexp(p.mul(-tk))); if (last) sum = sum.add(w.add(last).mul(0.5*(tk - t[i - 1]))); last = w; });
        if (sum.abs() > best[0]) best = [sum.abs(), k];
      }
      return Math.abs(lam.im/(2*Math.PI) + best[1]/this.T);
    }
    modeShape(evs, v, kgain) {
      let x = v; const dts = {}, ts = [], ys = []; let t = 0;
      for (const d of evs) {
        const e = d.e, val = h => { const r = rowC(h, x)[0]; return r; };
        if (d.dur > 0) { const E = expm(e.A, d.dur/16); let w = x; for (let i = 0; i <= 16; i++) { ts.push(t + d.dur*i/16); ys.push(rowC(e.ox, w)[0]); w = rC(E, w); } t += d.dur; }
        x = rC(d.Phi, x);
        if (d.kind === "trip") dts[d.ph] = val(lin(d.hi, d.hv, kgain)).mul(-1/(d.Si + kgain*d.Sv));
        else if (d.kind === "auto" || d.kind === "gate" || d.kind === "take") {
          const r = d.kind === "auto" ? val(d.cx).mul(-1/d.gd) : d.ref === null ? null : dts[d.ref[0]];
          x = rC(d.Pn, x);
          if (r) for (let i = 0; i < d.kv.length; i++) { x.re[i] += d.kv[i]*r.re; x.im[i] += d.kv[i]*r.im; }
        }
      }
      return [ts, ys];
    }
    /* Smallest external ramp slope for which no multiplier leaves the unit circle. */
    SeMin() {
      const evs = this.evCl || this.evOpen, rho = d => eigvals(this.mono(evs, 1, false, d).Phi)[0].abs() - 1, step0 = Math.max(Math.abs(this.Se), 1e3), far = 1e4*step0;
      let lo = 0, hi, step = step0, n = 0; while (rho(lo) < 0 && lo > -far) { lo -= step; if (++n > 9) step *= 1.2; }
      if (rho(lo) < 0) return -Infinity;
      step = step0; hi = lo + step; while (rho(hi) > 0) { step *= 1.2; hi += step; if (hi > lo + far) return Infinity; }
      return this.Se + brent(rho, Math.max(lo, hi - step), hi, 1e-9*step0);
    }

    // ------------------------------------------------------------ waveforms and means
    /* Waveforms over one cycle of the periodic operating point. rows: {label: a state's name, or a function of
       the device states that gives the rows [on x, on u] of a signal}. Returns {t, label: values, events}. */
    wave(rows, npts, closed) {
      npts = npts || 40;
      const log = closed ? this.logCl : this.orbit.log, cs = closed ? this.comp : null, out = { t: [], events: [] }; let x = closed ? this.xcl : cat(this.orbit.x, [0]), t0 = 0;
      const fast = this.net.st.some(q => /^ivC/.test(q)) ? [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 9, 14].map(k => k/(2*Math.PI*100e6)) : [];
      for (const lab in rows) out[lab] = [];
      for (const sg of log) {
        const e = this.sys(sg.key, cs);
        if (sg.dur > 0) {
          const h = sg.dur/(npts - 1), E = expm(e.M, h), rr = {}, y0 = cat(x, this.u); let y = y0;
          for (const lab in rows) if (typeof rows[lab] !== "string") rr[lab] = rows[lab](sg.key, e); else rr[lab] = [unit(this.np, this.net.st.indexOf(rows[lab])), new Float64Array(3)];
          // where capacitors have an inductance in series, a signal may step within a few times 1/(2 pi FESL) of a switching instant: more points there
          const offs = Array.from({ length: npts }, (_, k) => [h*k, k]).concat(fast.filter(t => t < sg.dur && Math.abs(t/h - Math.round(t/h)) > 1e-6).map(t => [t, -1])).sort((a, b) => a[0] - b[0]);
          for (const [off, k] of offs) {
            const z = k < 0 ? mv(expm(e.M, off), y0) : y; out.t.push(t0 + off);
            for (const lab in rows) { const [rx, ru] = rr[lab]; let v = 0; for (let i = 0; i < rx.length; i++) v += rx[i]*z[i]; for (let i = 0; i < 3; i++) v += ru[i]*this.u[i]; out[lab].push(v); }
            if (k >= 0) y = mv(E, y);
          }
          t0 += sg.dur;
        }
        out.events.push({ t: t0, kind: sg.ev[0], key: sg.key, dur: sg.dur, dev: sg.ev[0] === "auto" ? this.names[sg.ev[1]] : null });
        x = (sg.ev[0] === "gate" || sg.ev[0] === "auto" ? sg.ev[3] : sg.xm).slice();
      }
      return out;
    }
    /* Ripple at the operating point, V peak to peak: [of the first output capacitor's voltage, of the load voltage], one and the
       same without a second filter stage. */
    outputRipple(npts) {
      const w = this.wave({ v1: k => this.net.vrow(k, this.first || this.out), vo: k => this.net.vrow(k, this.out) }, npts || 200), pp = v => v.reduce((a, x) => Math.max(a, x), -Infinity) - v.reduce((a, x) => Math.min(a, x), Infinity);
      return [pp(w.v1), pp(w.vo)];
    }
    /* Mean of a signal over the cycle; row(e): the signal as one row on states and inputs in the circuit e. */
    meanOf(row) {
      let q = 0, x = this.orbit.x;
      for (const sg of this.orbit.log) {
        const e = this.sys(sg.key, "open"), N = e.N + 3;
        if (sg.dur > 0) {
          const Z = put(put(zeros(2*N, 2*N), e.M, 0, 0), eye(N), 0, N), X = expm(Z, sg.dur), y = cat(x, this.u), r = row(e);
          for (let i = 0; i < N; i++) if (r[i]) for (let j = 0; j < N; j++) q += r[i]*X.get(i, N + j)*y[j];
        }
        x = (sg.ev[0] === "gate" || sg.ev[0] === "auto" ? sg.ev[3] : sg.xm).slice(0, this.m);
      }
      return q/this.T;
    }
    Iin() { return this.meanOf(e => cat(e.O.row(1), e.Ou.row(1))); }
    mean(node) { return this.meanOf(e => { const [rx, ru] = this.net.vrow(e.key, node); return cat(rx, new Float64Array(this.m - this.np), ru); }); }
    /* Behind an input filter: ripple of the converter's input voltage (V, peak to peak), current in the filter's
       capacitor (A, rms), and the amplitude of the current at the clock frequency that is left in the source (A). */
    inputRipple(npts) {
      const net = this.net, C = net.el.find(e => e.t === "C" && e.name === "vF");
      if (!C) err("there is no input filter");
      const w = this.wave({ v: k => net.vrow(k, C.a, C.b), i: k => net.irow(k, "vF"), s: k => net.irow(k, "Vg") }, npts || 200), n = w.t.length;
      let ii = 0, a = 0, b = 0; const q = -2*Math.PI/this.Ts;
      for (let k = 1; k < n; k++) {
        const dt = w.t[k] - w.t[k - 1]; ii += 0.5*dt*(w.i[k]**2 + w.i[k - 1]**2);
        a += 0.5*dt*(w.s[k]*Math.cos(q*w.t[k]) + w.s[k - 1]*Math.cos(q*w.t[k - 1])); b += 0.5*dt*(w.s[k]*Math.sin(q*w.t[k]) + w.s[k - 1]*Math.sin(q*w.t[k - 1]));
      }
      return [Math.max(...w.v) - Math.min(...w.v), Math.sqrt(ii/this.T), 2/this.T*Math.hypot(a, b)];
    }
    /* Mean power in every transistor and diode over the cycle, W: {name: [in its channel, while it conducts with
       its gate off or as a diode]}, and the power that the model takes away at once where a gate leaves an
       inductance without a path (cut). Conduction only: the model has no capacitances. */
    losses(npts) {
      npts = npts || 80;
      const out = {}, n0 = this.np, energy = x => this.net.el.reduce((s, e) => e.t === "L" || e.t === "C" ? s + 0.5*e.v*x[e.i]**2 : s, 0);
      this.names.forEach(k => { out[k] = [0, 0]; });
      let x = cat(this.orbit.x, [0]), cut = 0;
      for (const sg of this.orbit.log) {
        if (sg.dur > 0) {
          const dt = sg.dur/(npts - 1), E = expm(this.sys(sg.key, null).M, dt); let y = cat(x, this.u);
          const on = this.net.dev.map((d, j) => sg.key[j] ? [d, sg.key[j], ...this.net.irow(sg.key, d.name)] : null).filter(Boolean);
          for (let k = 0; k < npts; k++) {
            const w = dt*(k === 0 || k === npts - 1 ? 0.5 : 1);
            for (const [d, s, rx, ru] of on) { let i = 0; for (let q = 0; q < n0; q++) i += rx[q]*y[q]; for (let q = 0; q < 3; q++) i += ru[q]*this.u[q]; if (s === 2) out[d.name][0] += w*d.ron*i*i; else out[d.name][1] += w*(d.vf + d.r*Math.abs(i))*Math.abs(i); }
            y = mv(E, y);
          }
        }
        if (sg.ev[0] === "gate" || sg.ev[0] === "auto") { cut += energy(sg.xm) - energy(sg.ev[3]); x = sg.ev[3].slice(); } else x = sg.xm.slice();
      }
      for (const k in out) out[k] = out[k].map(v => v/this.T);
      return { parts: out, cut: cut/this.T };
    }
  }

  // ---------------------------------------------------------------- crossover
  /* Crossover of the loop gain of an exact model whose voltage loop is closed, and the phase margin there:
     {fx, pm, all}. The first downward crossing of 0 dB below half the switching frequency counts (NaN if there is
     none). The phase is followed from fmin upward, where it is taken between -360 and 0 degrees, so a loop whose
     phase has passed -180 degrees gets a negative margin. all: every crossing, [Hz, degrees, "down" or "up"].
     least: where the loop gain comes closest to -1 on the unit circle, [Hz, degrees from there]. Of several crossings
     this is the one that counts, whether the gain falls or rises there. The gain is looked at on a grid and where
     the converter rings with its voltage loop open, so that a narrow resonance does not slip through.
     which: "Tv" (default), "Tm" or a function of s. */
  function crossover(e, o) {
    o = o || {};
    const Ts = e.Ts || e.T, fmin = o.fmin || 10, npts = o.npts || 600, fun = typeof o.which === "function" ? o.which : s => e[o.which || "Tv"](s);
    const f = o.f || withRings(logspace(fmin, 0.499/Ts, npts), e, true), T = o.T || f.map(x => fun(P.jw(x))), lg = lf => Math.log(fun(P.jw(Math.exp(lf))).abs());
    const ph = unwrap(T.map(z => z.arg()*180/Math.PI)), off = 360*Math.ceil(ph[0]/360), all = [];
    for (let i = 0; i + 1 < f.length; i++) {
      const a = T[i].abs() >= 1, b = T[i + 1].abs() >= 1;
      if (a === b) continue;
      const fx = Math.exp(brent(lg, Math.log(f[i]), Math.log(f[i + 1]), 1e-12)), w = (Math.log(fx) - Math.log(f[i]))/(Math.log(f[i + 1]) - Math.log(f[i])), near = ph[i] + w*(ph[i + 1] - ph[i]) - off;
      let px = fun(P.jw(fx)).arg()*180/Math.PI; px += 360*Math.round((near - px)/360);
      all.push([fx, 180 + px, a ? "down" : "up"]);
    }
    const d = all.find(c => c[2] === "down"), away = c => Math.abs(c[1] - 360*Math.round(c[1]/360)), q = all.reduce((m, c) => !m || away(c) < away(m) ? c : m, null);
    return { fx: d ? d[0] : NaN, pm: d ? d[1] : NaN, all, least: q ? [q[0], away(q)] : [NaN, NaN] };
  }
  /* The frequencies in Hz between a and b at which a converter rings: they belong to the multipliers mu of its map over the
     cycle T. Each comes with two neighbors at half its width. A narrow peak of a response stands at one of them, where a plain
     grid may step over it. merge puts them into a rising grid; a frequency that is there already is not taken twice, as with the
     two multipliers of a conjugate pair. */
  const merge = list => list.sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 1e-7*x);
  function rings(mu, T, a, b) {
    const out = [];
    for (const z of mu) {
      const r = z.abs(), g = Math.abs(z.arg())/(2*Math.PI); if (!(r > 0.2) || g < 1e-6) continue;
      const w = Math.abs(Math.log(r))/(2*Math.PI);
      for (let k = 0; k <= b*T; k++) for (const x of [k + g, k + 1 - g]) for (const y of [x - w, x, x + w]) if (y > a*T && y < b*T) out.push(y/T);
    }
    return merge(out);
  }
  /* The grid f of frequencies with those at which the exact model e rings, its voltage loop open or as it is. */
  function withRings(f, e, open) {
    let mu; try { mu = open && e instanceof Circuit ? e.multipliers(undefined, false) : (open && e.open || e).multipliers(); } catch (err) { return f; }
    const more = rings(mu, e.T || e.Ts, f[0], f[f.length - 1]); return more.length ? merge(f.concat(more)) : f;
  }
  function unwrap(deg) { const out = deg.slice(); for (let i = 1; i < out.length; i++) out[i] += 360*Math.round((out[i - 1] - out[i])/360); return out; }

  // Bode margin of the injected fundamental. This is separate from the
  // gain multiplier for loss of stability of the sampled periodic orbit.
  function tmGainMargin(e,lo,hi) {
    if(!(lo>0 && hi>lo))return null;
    const fun=s=>e.Tm(s),critical=[];
    const grid=P.withRings(P.withRings(P.logspace(lo,hi,Math.max(160,Math.ceil(90*Math.log10(hi/lo)))),e,true),e,false);
    const consider=(f,z)=>{
      if(!(z.re<0)||!Number.isFinite(z.abs())||Math.abs(z.im)>1e-6*z.abs())return;
      if(critical.some(a=>Math.abs(f-a.f)<1e-8*f))return;
      critical.push({f,db:-20*Math.log10(z.abs())});
    };
    let prev=fun(P.jw(grid[0]));
    if(Math.abs(prev.im)<1e-13*prev.abs())consider(grid[0],prev);
    for(let j=1;j<grid.length;j++){
      const a=grid[j-1],b=grid[j],z=fun(P.jw(b));
      if(Math.abs(z.im)<1e-13*z.abs())consider(b,z);
      else if(prev.im*z.im<0){
        const f=P.brent(x=>fun(P.jw(x)).im,a,b,1e-12*a);
        consider(f,fun(P.jw(f)));
      }
      prev=z;
    }
    return critical.length?{...critical.reduce((a,b)=>a.db<=b.db?a:b),all:critical}:null;
  }
  // Inputs must be sorted, one trace, in Hz/dB/degrees with Studio phase.
  // Interpolate along the shorter phase arc. A jump at +180/-180 is a
  // valid crossing, whereas a wrap across zero is not a phase crossover.
  function traceGainMargin(rows){
    const hits=[],wrap=t=>t-360*Math.floor((t+180)/360);
    for(let i=0;i<rows.length;i++){
      const [f,g,p]=rows[i],a=wrap(p-180);
      if(Math.abs(a)<1e-9){hits.push({f,db:-g});continue;}
      if(i+1===rows.length)break;
      const [f1,g1,p1]=rows[i+1],d=wrap(p1-p);
      if(!d||Math.abs(wrap(p1-180))<1e-9||Math.abs(d)>=180-1e-9)continue;
      const w=-a/d;
      if(w>0&&w<1)hits.push({f:f*(f1/f)**w,db:-(g+w*(g1-g))});
    }
    return hits.length?{...hits.reduce((a,b)=>a.db<=b.db?a:b),all:hits}:null;
  }
  Object.assign(P,{tmGainMargin,traceGainMargin});
  Object.assign(P, { RMIN, Net, Circuit, css, Aof, warn, collect, quiet, crossover, rings, merge, withRings, unwrap });
});

