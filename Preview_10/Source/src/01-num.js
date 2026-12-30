
/* num.js - the arithmetic under the models: complex numbers, small matrices, root finders.
   Every file of the engine hands its content to PCM.parts as a function, so that a background
   worker can be made from the same text (see tasks.js). */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";

  // ---------------------------------------------------------------- complex numbers
  class Cx {
    constructor(re, im) { this.re = re; this.im = im || 0; }
    add(b) { return typeof b === "number" ? new Cx(this.re + b, this.im) : new Cx(this.re + b.re, this.im + b.im); }
    sub(b) { return typeof b === "number" ? new Cx(this.re - b, this.im) : new Cx(this.re - b.re, this.im - b.im); }
    mul(b) {
      return typeof b === "number" ? new Cx(this.re*b, this.im*b)
        : new Cx(this.re*b.re - this.im*b.im, this.re*b.im + this.im*b.re);
    }
    div(b) {
      if (typeof b === "number") return new Cx(this.re/b, this.im/b);
      if (Math.abs(b.re) >= Math.abs(b.im)) {
        const q = b.im/b.re, d = b.re + b.im*q;
        return new Cx((this.re + this.im*q)/d, (this.im - this.re*q)/d);
      }
      const q = b.re/b.im, d = b.re*q + b.im;
      return new Cx((this.re*q + this.im)/d, (this.im*q - this.re)/d);
    }
    neg() { return new Cx(-this.re, -this.im); }
    inv() { return new Cx(1, 0).div(this); }
    abs() { return Math.hypot(this.re, this.im); }
    arg() { return Math.atan2(this.im, this.re); }
  }
  const cx = (re, im) => new Cx(re, im);
  const cexp = z => { const m = Math.exp(z.re); return new Cx(m*Math.cos(z.im), m*Math.sin(z.im)); };
  const cexpm1 = z => {                      // e^z - 1 without loss of digits near zero
    const c = Math.sin(0.5*z.im), m = Math.exp(z.re);
    return new Cx(Math.expm1(z.re)*Math.cos(z.im) - 2*c*c, m*Math.sin(z.im));
  };
  const jw = f => new Cx(0, 2*Math.PI*f);
  const polyval = (p, s) => p.reduce((a, c) => a.mul(s).add(c), new Cx(0, 0));
  const dB = x => 20*Math.log10(typeof x === "number" ? Math.abs(x) : x.abs());

  // the sampling gain x/(e^x - 1) and two relatives, with their limits near x = 0
  const he = x => x.abs() < 1e-5 ? x.mul(x).div(12).sub(x.div(2)).add(1) : x.div(cexpm1(x));
  const ex = x => x.abs() < 1e-5 ? x.mul(-0.5).add(1) : cexpm1(x.neg()).neg().div(x);
  const ey = x => x.abs() < 1e-4 ? x.div(-6).add(0.5) : ex(x).neg().add(1).div(x);

  // ---------------------------------------------------------------- real matrices, stored by rows
  class Mat {
    constructor(r, c, a) { this.r = r; this.c = c; this.a = a || new Float64Array(r*c); }
    get(i, j) { return this.a[i*this.c + j]; }
    set(i, j, v) { this.a[i*this.c + j] = v; }
    plus(i, j, v) { this.a[i*this.c + j] += v; }
    row(i) { return this.a.slice(i*this.c, (i + 1)*this.c); }
    col(j) { const v = new Float64Array(this.r); for (let i = 0; i < this.r; i++) v[i] = this.a[i*this.c + j]; return v; }
    setRow(i, v, at) { for (let j = 0; j < v.length; j++) this.a[i*this.c + (at || 0) + j] = v[j]; }
    copy() { return new Mat(this.r, this.c, this.a.slice()); }
  }
  const zeros = (r, c) => new Mat(r, c);
  const eye = n => { const m = new Mat(n, n); for (let i = 0; i < n; i++) m.a[i*n + i] = 1; return m; };
  const fromRows = rows => { const m = new Mat(rows.length, rows.length ? rows[0].length : 0); rows.forEach((v, i) => m.setRow(i, v)); return m; };
  function put(D, S, i0, j0) { for (let i = 0; i < S.r; i++) for (let j = 0; j < S.c; j++) D.a[(i0 + i)*D.c + j0 + j] = S.a[i*S.c + j]; return D; }
  function sub(M, i0, i1, j0, j1) { const R = new Mat(i1 - i0, j1 - j0); for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) R.a[(i - i0)*R.c + j - j0] = M.a[i*M.c + j]; return R; }
  function mul(A, B) {
    const n = A.r, m = B.c, k = A.c, R = new Mat(n, m), a = A.a, b = B.a, r = R.a;
    for (let i = 0; i < n; i++) for (let l = 0; l < k; l++) {
      const v = a[i*k + l];
      if (v !== 0) for (let j = 0, p = i*m, q = l*m; j < m; j++) r[p + j] += v*b[q + j];
    }
    return R;
  }
  function mv(A, x) {
    const n = A.r, m = A.c, a = A.a, y = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0, p = i*m; j < m; j++) s += a[p + j]*x[j]; y[i] = s; }
    return y;
  }
  function vm(x, A) {
    const n = A.r, m = A.c, a = A.a, y = new Float64Array(m);
    for (let i = 0; i < n; i++) { const v = x[i]; if (v !== 0) for (let j = 0, p = i*m; j < m; j++) y[j] += v*a[p + j]; }
    return y;
  }
  const dot = (x, y) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]*y[i]; return s; };
  const lin = (x, y, k) => { const r = new Float64Array(x.length); for (let i = 0; i < r.length; i++) r[i] = x[i] + (k === undefined ? 1 : k)*y[i]; return r; };
  const scaled = (x, k) => Float64Array.from(x, v => v*k);
  const addM = (A, B, k) => new Mat(A.r, A.c, lin(A.a, B.a, k));
  const scaleM = (A, k) => new Mat(A.r, A.c, scaled(A.a, k));
  const outer = (x, y) => { const M = new Mat(x.length, y.length); for (let i = 0; i < x.length; i++) for (let j = 0; j < y.length; j++) M.a[i*M.c + j] = x[i]*y[j]; return M; };
  const cat = (...v) => { const n = v.reduce((s, x) => s + x.length, 0), r = new Float64Array(n); let p = 0; for (const x of v) { r.set(x, p); p += x.length; } return r; };
  const unit = (n, i) => { const v = new Float64Array(n); v[i] = 1; return v; };
  const maxabs = x => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; };

  /* A x = B with partial pivoting; B is a vector or a matrix. */
  function solve(A, B) {
    const vec = !(B instanceof Mat), n = A.r, L = A.a.slice(), m = vec ? 1 : B.c, X = vec ? Float64Array.from(B) : B.a.slice();
    for (let k = 0; k < n; k++) {
      let p = k, top = Math.abs(L[k*n + k]);
      for (let i = k + 1; i < n; i++) if (Math.abs(L[i*n + k]) > top) { p = i; top = Math.abs(L[i*n + k]); }
      if (!(top > 0)) throw new RangeError("singular matrix");
      if (p !== k) {
        for (let j = k; j < n; j++) { const t = L[k*n + j]; L[k*n + j] = L[p*n + j]; L[p*n + j] = t; }
        for (let j = 0; j < m; j++) { const t = X[k*m + j]; X[k*m + j] = X[p*m + j]; X[p*m + j] = t; }
      }
      for (let i = k + 1; i < n; i++) {
        const f = L[i*n + k]/L[k*n + k];
        if (f !== 0) {
          for (let j = k + 1; j < n; j++) L[i*n + j] -= f*L[k*n + j];
          for (let j = 0; j < m; j++) X[i*m + j] -= f*X[k*m + j];
        }
      }
    }
    for (let k = n - 1; k >= 0; k--) for (let j = 0; j < m; j++) {
      let s = X[k*m + j];
      for (let i = k + 1; i < n; i++) s -= L[k*n + i]*X[i*m + j];
      X[k*m + j] = s/L[k*n + k];
    }
    return vec ? X : new Mat(n, m, X);
  }
  const inv = A => solve(A, eye(A.r));

  /* Elimination with complete pivoting for matrices that may be singular: the rank, a solution X of
     A X = B (free unknowns zero) and a basis Z of what A sends to zero. tol: relative to the largest pivot,
     atol: a pivot below it counts as zero. */
  function rankSolve(A, B, tol, atol) {
    const n = A.r, c = A.c, L = A.a.slice(), m = B ? B.c : 0, X = B ? B.a.slice() : new Float64Array(0), col = Array.from({ length: c }, (_, i) => i);
    let r = 0, first = 0;
    for (; r < Math.min(n, c); r++) {
      let p = r, q = r, top = 0;
      for (let i = r; i < n; i++) for (let j = r; j < c; j++) { const v = Math.abs(L[i*c + j]); if (v > top) { top = v; p = i; q = j; } }
      if (r === 0) first = top;
      if (!(top > Math.max(tol*first, atol || 0))) break;
      if (p !== r) {
        for (let j = 0; j < c; j++) { const t = L[r*c + j]; L[r*c + j] = L[p*c + j]; L[p*c + j] = t; }
        for (let j = 0; j < m; j++) { const t = X[r*m + j]; X[r*m + j] = X[p*m + j]; X[p*m + j] = t; }
      }
      if (q !== r) { for (let i = 0; i < n; i++) { const t = L[i*c + r]; L[i*c + r] = L[i*c + q]; L[i*c + q] = t; } const t = col[r]; col[r] = col[q]; col[q] = t; }
      for (let i = r + 1; i < n; i++) {
        const f = L[i*c + r]/L[r*c + r];
        if (f !== 0) { for (let j = r; j < c; j++) L[i*c + j] -= f*L[r*c + j]; for (let j = 0; j < m; j++) X[i*m + j] -= f*X[r*m + j]; }
      }
    }
    const back = rhs => { const y = new Float64Array(r); for (let k = r - 1; k >= 0; k--) { let s = rhs(k); for (let i = k + 1; i < r; i++) s -= L[k*c + i]*y[i]; y[k] = s/L[k*c + k]; } return y; };
    const S = new Mat(c, m), Z = new Mat(c, c - r);
    for (let j = 0; j < m; j++) { const y = back(k => X[k*m + j]); for (let k = 0; k < r; k++) S.set(col[k], j, y[k]); }
    for (let f = r; f < c; f++) { const y = back(k => -L[k*c + f]); for (let k = 0; k < r; k++) Z.set(col[k], f - r, y[k]); Z.set(col[f], f - r, 1); }
    return { rank: r, X: S, Z };
  }

  /* Least squares for a tall matrix of full column rank (Householder). */
  function lsq(A, b) {
    const n = A.r, c = A.c, Q = A.copy(), y = Float64Array.from(b), a = Q.a;
    for (let k = 0; k < c; k++) {
      let s = 0;
      for (let i = k; i < n; i++) s += a[i*c + k]*a[i*c + k];
      s = Math.sqrt(s);
      if (s === 0) continue;
      const al = a[k*c + k] > 0 ? -s : s, v = new Float64Array(n);
      for (let i = k; i < n; i++) v[i] = a[i*c + k];
      v[k] -= al;
      const vv = dot(v, v);
      if (vv === 0) continue;
      for (let j = k; j < c; j++) { let t = 0; for (let i = k; i < n; i++) t += v[i]*a[i*c + j]; t *= 2/vv; for (let i = k; i < n; i++) a[i*c + j] -= t*v[i]; }
      let t = 0; for (let i = k; i < n; i++) t += v[i]*y[i]; t *= 2/vv; for (let i = k; i < n; i++) y[i] -= t*v[i];
    }
    const x = new Float64Array(c);
    for (let k = c - 1; k >= 0; k--) { let s = y[k]; for (let j = k + 1; j < c; j++) s -= a[k*c + j]*x[j]; x[k] = s/a[k*c + k]; }
    return x;
  }

  // ---------------------------------------------------------------- the matrix exponential
  const norm1 = A => { let m = 0; for (let j = 0; j < A.c; j++) { let s = 0; for (let i = 0; i < A.r; i++) s += Math.abs(A.a[i*A.c + j]); m = Math.max(m, s); } return m; };
  const PADE = {
    3: [120, 60, 12, 1], 5: [30240, 15120, 3360, 420, 30, 1], 7: [17297280, 8648640, 1995840, 277200, 25200, 1512, 56, 1],
    9: [17643225600, 8821612800, 2075673600, 302702400, 30270240, 2162160, 110880, 3960, 90, 1],
    13: [64764752532480000, 32382376266240000, 7771770303897600, 1187353796428800, 129060195264000, 10559470521600, 670442572800,
      33522128640, 1323241920, 40840800, 960960, 16380, 182, 1]
  };
  const THETA = [[3, 1.495585217958292e-2], [5, 2.539398330063230e-1], [7, 9.504178996162932e-1], [9, 2.097847961257068]];
  /* e^(A t), by Pade approximants with scaling and squaring (Higham 2005). A large matrix is balanced first: volts, amperes
     and nanohenries side by side make its norm large and its entries far apart, and every needless squaring costs digits. */
  function expm(A, t) {
    const n = A.r;
    let M = t === undefined || t === 1 ? A : scaleM(A, t), nrm = norm1(M);
    if (nrm > 5 && isFinite(nrm)) {
      const B = M.copy(), d = balance(B);
      if (d.some(v => v !== 1)) { const X = pade(B, norm1(B)); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) X.a[i*n + j] *= d[i]/d[j]; return X; }
    }
    return pade(M, nrm);
  }
  function pade(M, nrm) {
    const n = M.r;
    if (nrm === 0) return eye(n);
    if (!isFinite(nrm)) throw new RangeError("expm: not a number");
    const I = eye(n);
    for (const [d, th] of THETA) if (nrm <= th) {
      const b = PADE[d], M2 = mul(M, M);
      let U = scaleM(I, b[1]), V = scaleM(I, b[0]), Pw = I;
      for (let k = 2; k <= d; k += 2) { Pw = k === 2 ? M2 : mul(Pw, M2); V = addM(V, Pw, b[k]); U = addM(U, Pw, b[k + 1]); }
      U = mul(M, U);
      return solve(addM(V, U, -1), addM(V, U));
    }
    const s = Math.max(0, Math.ceil(Math.log2(nrm/5.371920351148152)));
    if (s) M = scaleM(M, Math.pow(2, -s));
    const b = PADE[13], M2 = mul(M, M), M4 = mul(M2, M2), M6 = mul(M4, M2);
    const comb = (c6, c4, c2, c0) => { const R = new Mat(n, n), r = R.a; for (let i = 0; i < r.length; i++) r[i] = c6*M6.a[i] + c4*M4.a[i] + c2*M2.a[i]; for (let i = 0; i < n; i++) r[i*n + i] += c0; return R; };
    const U = mul(M, addM(mul(M6, comb(b[13], b[11], b[9], 0)), comb(b[7], b[5], b[3], b[1])));
    const V = addM(mul(M6, comb(b[12], b[10], b[8], 0)), comb(b[6], b[4], b[2], b[0]));
    let X = solve(addM(V, U, -1), addM(V, U));
    for (let i = 0; i < s; i++) X = mul(X, X);
    return X;
  }
  /* e^(A t) y: by its series if A t is small, which is most of the work of finding events. */
  function expmv(A, t, y, nrm) {
    const z = Math.abs(t)*(nrm === undefined ? norm1(A) : nrm);
    if (!(z < 12)) return mv(expm(A, t), y);
    const m = Math.max(1, Math.ceil(z)), h = t/m;
    let x = y;
    for (let i = 0; i < m; i++) {
      let term = x; const sum = Float64Array.from(x);
      for (let k = 1; k < 40; k++) {
        term = mv(A, term);
        let big = 0;
        for (let j = 0; j < term.length; j++) { term[j] *= h/k; sum[j] += term[j]; big = Math.max(big, Math.abs(term[j])/(Math.abs(sum[j]) + 1e-300)); }
        if (big < 1e-17) break;
      }
      x = sum;
    }
    return x;
  }

  // ---------------------------------------------------------------- eigenvalues
  /* Scale rows and columns by powers of two until they are of like size. Returns the scale factors. */
  function balance(A) {
    const n = A.r, a = A.a, d = new Float64Array(n).fill(1);
    for (let done = false; !done;) {
      done = true;
      for (let i = 0; i < n; i++) {
        let c = 0, r = 0;
        for (let j = 0; j < n; j++) if (j !== i) { c += Math.abs(a[j*n + i]); r += Math.abs(a[i*n + j]); }
        if (c === 0 || r === 0) continue;
        let g = r/2, f = 1; const s = c + r;
        while (c < g) { f *= 2; c *= 4; }
        g = r*2;
        while (c >= g) { f /= 2; c /= 4; }
        if ((c + r)/f < 0.95*s) {
          done = false; d[i] *= f;
          for (let j = 0; j < n; j++) a[i*n + j] /= f;
          for (let j = 0; j < n; j++) a[j*n + i] *= f;
        }
      }
    }
    return d;
  }
  /* Eigenvalues of a real matrix: Hessenberg form by elimination, then the QR algorithm with double shifts. */
  function eigvals(A0) {
    const A = A0.copy(), n = A.r, a = A.a, out = [];
    balance(A);
    for (let m = 1; m < n - 1; m++) {
      let x = 0, p = m;
      for (let j = m; j < n; j++) if (Math.abs(a[j*n + m - 1]) > Math.abs(x)) { x = a[j*n + m - 1]; p = j; }
      if (p !== m) {
        for (let j = m - 1; j < n; j++) { const t = a[p*n + j]; a[p*n + j] = a[m*n + j]; a[m*n + j] = t; }
        for (let j = 0; j < n; j++) { const t = a[j*n + p]; a[j*n + p] = a[j*n + m]; a[j*n + m] = t; }
      }
      if (x !== 0) for (let i = m + 1; i < n; i++) {
        let y = a[i*n + m - 1];
        if (y !== 0) {
          y /= x; a[i*n + m - 1] = y;
          for (let j = m; j < n; j++) a[i*n + j] -= y*a[m*n + j];
          for (let j = 0; j < n; j++) a[j*n + m] += y*a[j*n + i];
        }
      }
    }
    for (let i = 2; i < n; i++) for (let j = 0; j < i - 1; j++) a[i*n + j] = 0;
    let nrm = 0;
    for (let i = 0; i < n; i++) for (let j = Math.max(i - 1, 0); j < n; j++) nrm += Math.abs(a[i*n + j]);
    let nn = n - 1, t = 0;
    while (nn >= 0) {
      let its = 0, l;
      do {
        for (l = nn; l >= 1; l--) {
          let s = Math.abs(a[(l - 1)*n + l - 1]) + Math.abs(a[l*n + l]);
          if (s === 0) s = nrm;
          if (Math.abs(a[l*n + l - 1]) + s === s || (its > 20 && Math.abs(a[l*n + l - 1]) < 1e-17*nrm)) { a[l*n + l - 1] = 0; break; }   // the second: between eigenvalues that are only rounding noise
        }
        let x = a[nn*n + nn];
        if (l === nn) { out.push(new Cx(x + t, 0)); nn--; }
        else {
          let y = a[(nn - 1)*n + nn - 1], w = a[nn*n + nn - 1]*a[(nn - 1)*n + nn];
          if (l === nn - 1) {
            const p = 0.5*(y - x), q = p*p + w, z = Math.sqrt(Math.abs(q));
            x += t;
            if (q >= 0) { const zz = p + (p >= 0 ? z : -z); out.push(new Cx(x + zz, 0)); out.push(new Cx(zz !== 0 ? x - w/zz : x + zz, 0)); }
            else { out.push(new Cx(x + p, z)); out.push(new Cx(x + p, -z)); }
            nn -= 2;
          } else {
            if (its === 90) throw new RangeError("eigenvalues: no convergence");
            if (its && its % 10 === 0) {
              t += x;
              for (let i = 0; i <= nn; i++) a[i*n + i] -= x;
              const s = Math.abs(a[nn*n + nn - 1]) + Math.abs(a[(nn - 1)*n + nn - 2]);
              y = x = 0.75*s; w = -0.4375*s*s;
            } else {                              // of two real shifts the nearer one, twice, as LAPACK does: with both, a matrix with two complex pairs can wander about
              const p0 = 0.5*(y - x), q0 = p0*p0 + w;
              if (q0 >= 0) { const z0 = p0 + (p0 >= 0 ? Math.sqrt(q0) : -Math.sqrt(q0)), e1 = z0, e2 = z0 !== 0 ? -w/z0 : 0; x += Math.abs(e1) < Math.abs(e2) ? e1 : e2; y = x; w = 0; }
            }
            its++;
            let m, p, q, r, z;
            for (m = nn - 2; m >= l; m--) {
              z = a[m*n + m]; r = x - z; let s = y - z;
              p = (r*s - w)/a[(m + 1)*n + m] + a[m*n + m + 1]; q = a[(m + 1)*n + m + 1] - z - r - s; r = a[(m + 2)*n + m + 1];
              s = Math.abs(p) + Math.abs(q) + Math.abs(r); p /= s; q /= s; r /= s;
              if (m === l) break;
              const u = Math.abs(a[m*n + m - 1])*(Math.abs(q) + Math.abs(r));
              const v = Math.abs(p)*(Math.abs(a[(m - 1)*n + m - 1]) + Math.abs(z) + Math.abs(a[(m + 1)*n + m + 1]));
              if (u + v === v) break;
            }
            for (let i = m + 2; i <= nn; i++) { a[i*n + i - 2] = 0; if (i !== m + 2) a[i*n + i - 3] = 0; }
            for (let k = m; k <= nn - 1; k++) {
              if (k !== m) {
                p = a[k*n + k - 1]; q = a[(k + 1)*n + k - 1]; r = k !== nn - 1 ? a[(k + 2)*n + k - 1] : 0;
                x = Math.abs(p) + Math.abs(q) + Math.abs(r);
                if (x !== 0) { p /= x; q /= x; r /= x; }
              }
              const s0 = Math.sqrt(p*p + q*q + r*r), s = p >= 0 ? s0 : -s0;
              if (s !== 0) {
                if (k === m) { if (l !== m) a[k*n + k - 1] = -a[k*n + k - 1]; }
                else a[k*n + k - 1] = -s*x;
                p += s; x = p/s; y = q/s; z = r/s; q /= p; r /= p;
                for (let j = k; j <= nn; j++) {
                  p = a[k*n + j] + q*a[(k + 1)*n + j];
                  if (k !== nn - 1) { p += r*a[(k + 2)*n + j]; a[(k + 2)*n + j] -= p*z; }
                  a[(k + 1)*n + j] -= p*y; a[k*n + j] -= p*x;
                }
                const mm = nn < k + 3 ? nn : k + 3;
                for (let i = l; i <= mm; i++) {
                  p = x*a[i*n + k] + y*a[i*n + k + 1];
                  if (k !== nn - 1) { p += z*a[i*n + k + 2]; a[i*n + k + 2] -= p*r; }
                  a[i*n + k + 1] -= p*q; a[i*n + k] -= p;
                }
              }
            }
          }
        }
      } while (l < nn - 1 && nn >= 0);
    }
    return out.sort((x, y) => y.abs() - x.abs());
  }

  // ---------------------------------------------------------------- complex matrices
  class CMat {
    constructor(r, c, re, im) { this.r = r; this.c = c; this.re = re || new Float64Array(r*c); this.im = im || new Float64Array(r*c); }
    get(i, j) { return new Cx(this.re[i*this.c + j], this.im[i*this.c + j]); }
    set(i, j, z) { this.re[i*this.c + j] = z.re; this.im[i*this.c + j] = z.im || 0; }
    copy() { return new CMat(this.r, this.c, this.re.slice(), this.im.slice()); }
  }
  const ceye = n => new CMat(n, n, eye(n).a);
  const csplit = M => ({ re: new Mat(M.r, M.c, M.re), im: new Mat(M.r, M.c, M.im) });
  /* (complex number z) x (real matrix A) x (complex matrix B) */
  function zAB(z, A, B) {
    const p = csplit(B), R = mul(A, p.re), J = mul(A, p.im), n = R.a.length, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { re[i] = z.re*R.a[i] - z.im*J.a[i]; im[i] = z.re*J.a[i] + z.im*R.a[i]; }
    return new CMat(A.r, B.c, re, im);
  }
  /* (real matrix A) x (complex matrix B), complex x complex, and sums */
  const rC = (A, B) => { const p = csplit(B); return new CMat(A.r, B.c, mul(A, p.re).a, mul(A, p.im).a); };
  function cC(A, B) {
    const p = csplit(A), q = csplit(B), R = mul(p.re, q.re), S = mul(p.im, q.im), T = mul(p.re, q.im), U = mul(p.im, q.re);
    return new CMat(A.r, B.c, lin(R.a, S.a, -1), lin(T.a, U.a));
  }
  const cplus = (A, B) => { for (let i = 0; i < A.re.length; i++) { A.re[i] += B.re[i]; A.im[i] += B.im[i]; } return A; };   // into A
  /* Complex linear equations: the constructor eliminates, solve() uses that for any right side B (CMat),
     left() for a row from the left. */
  class CLU {
    constructor(M) {
      const n = this.n = M.r, a = this.a = M.re.slice(), b = this.b = M.im.slice(), p = this.p = [];
      for (let k = 0; k < n; k++) {
        let q = k, top = Math.hypot(a[k*n + k], b[k*n + k]);
        for (let i = k + 1; i < n; i++) { const v = Math.hypot(a[i*n + k], b[i*n + k]); if (v > top) { top = v; q = i; } }
        if (!(top > 0)) throw new RangeError("singular matrix");
        p.push(q);
        if (q !== k) for (let j = 0; j < n; j++) {
          let t = a[k*n + j]; a[k*n + j] = a[q*n + j]; a[q*n + j] = t;
          t = b[k*n + j]; b[k*n + j] = b[q*n + j]; b[q*n + j] = t;
        }
        const d = a[k*n + k]*a[k*n + k] + b[k*n + k]*b[k*n + k], ir = a[k*n + k]/d, ii = -b[k*n + k]/d;
        for (let i = k + 1; i < n; i++) {
          const fr = a[i*n + k]*ir - b[i*n + k]*ii, fi = a[i*n + k]*ii + b[i*n + k]*ir;
          a[i*n + k] = fr; b[i*n + k] = fi;
          if (fr !== 0 || fi !== 0) for (let j = k + 1; j < n; j++) {
            const u = a[k*n + j], v = b[k*n + j];
            a[i*n + j] -= fr*u - fi*v; b[i*n + j] -= fr*v + fi*u;
          }
        }
      }
    }
    solve(B) {
      const n = this.n, a = this.a, b = this.b, m = B.c, x = B.re.slice(), y = B.im.slice();
      for (let k = 0; k < n; k++) {
        const q = this.p[k];
        if (q !== k) for (let j = 0; j < m; j++) { let t = x[k*m + j]; x[k*m + j] = x[q*m + j]; x[q*m + j] = t; t = y[k*m + j]; y[k*m + j] = y[q*m + j]; y[q*m + j] = t; }
      }
      for (let k = 0; k < n; k++) for (let i = k + 1; i < n; i++) {
        const fr = a[i*n + k], fi = b[i*n + k];
        if (fr !== 0 || fi !== 0) for (let j = 0; j < m; j++) { const u = x[k*m + j], v = y[k*m + j]; x[i*m + j] -= fr*u - fi*v; y[i*m + j] -= fr*v + fi*u; }
      }
      for (let k = n - 1; k >= 0; k--) {
        const d = a[k*n + k]*a[k*n + k] + b[k*n + k]*b[k*n + k], ir = a[k*n + k]/d, ii = -b[k*n + k]/d;
        for (let j = 0; j < m; j++) {
          let u = x[k*m + j], v = y[k*m + j];
          for (let i = k + 1; i < n; i++) { const fr = a[k*n + i], fi = b[k*n + i], p = x[i*m + j], q = y[i*m + j]; u -= fr*p - fi*q; v -= fr*q + fi*p; }
          x[k*m + j] = u*ir - v*ii; y[k*m + j] = u*ii + v*ir;
        }
      }
      return new CMat(n, m, x, y);
    }
    /* the row vector c M^-1 for a real row c, as [re, im] */
    left(c) {
      const n = this.n, a = this.a, b = this.b, x = Float64Array.from(c), y = new Float64Array(n);
      for (let k = 0; k < n; k++) {                    // U' z = c'
        let u = x[k], v = y[k];
        for (let i = 0; i < k; i++) { const fr = a[i*n + k], fi = b[i*n + k]; u -= fr*x[i] - fi*y[i]; v -= fr*y[i] + fi*x[i]; }
        const d = a[k*n + k]*a[k*n + k] + b[k*n + k]*b[k*n + k], ir = a[k*n + k]/d, ii = -b[k*n + k]/d;
        x[k] = u*ir - v*ii; y[k] = u*ii + v*ir;
      }
      for (let k = n - 1; k >= 0; k--) for (let i = k + 1; i < n; i++) { const fr = a[i*n + k], fi = b[i*n + k]; const u = x[i], v = y[i]; x[k] -= fr*u - fi*v; y[k] -= fr*v + fi*u; }
      for (let k = n - 1; k >= 0; k--) { const q = this.p[k]; if (q !== k) { let t = x[k]; x[k] = x[q]; x[q] = t; t = y[k]; y[k] = y[q]; y[q] = t; } }
      return [x, y];
    }
  }
  /* (A - s I) for a real matrix A, eliminated in storage that is used again for the next s. */
  class Shifted {
    constructor(A) { const n = this.n = A.r; this.A = A.a; this.a = new Float64Array(n*n); this.b = new Float64Array(n*n); this.p = new Int32Array(n); this.sr = this.si = NaN; }
    set(s) {
      if (this.sr === s.re && this.si === s.im) return this;
      const { n, a, b, p } = this; this.sr = s.re; this.si = s.im;
      a.set(this.A); b.fill(0); for (let i = 0; i < n; i++) { a[i*n + i] -= s.re; b[i*n + i] = -s.im; }
      for (let k = 0; k < n; k++) {
        let q = k, top = -1;
        for (let i = k; i < n; i++) { const v = a[i*n + k]*a[i*n + k] + b[i*n + k]*b[i*n + k]; if (v > top) { top = v; q = i; } }
        if (!(top > 0)) { this.sr = NaN; throw new RangeError("singular matrix"); }
        p[k] = q;
        if (q !== k) for (let j = 0; j < n; j++) { let t = a[k*n + j]; a[k*n + j] = a[q*n + j]; a[q*n + j] = t; t = b[k*n + j]; b[k*n + j] = b[q*n + j]; b[q*n + j] = t; }
        const ir = a[k*n + k]/top, ii = -b[k*n + k]/top;
        for (let i = k + 1; i < n; i++) {
          const x = a[i*n + k], y = b[i*n + k]; if (x === 0 && y === 0) continue;
          const fr = x*ir - y*ii, fi = x*ii + y*ir; a[i*n + k] = fr; b[i*n + k] = fi;
          for (let j = k + 1; j < n; j++) { const u = a[k*n + j], v = b[k*n + j]; a[i*n + j] -= fr*u - fi*v; b[i*n + j] -= fr*v + fi*u; }
        }
      }
      return this;
    }
    right(x, y) {                                  // solves in place for the column x + jy
      const { n, a, b, p } = this;
      for (let k = 0; k < n; k++) { const q = p[k]; if (q !== k) { let t = x[k]; x[k] = x[q]; x[q] = t; t = y[k]; y[k] = y[q]; y[q] = t; } }
      for (let k = 0; k < n; k++) { const u = x[k], v = y[k]; for (let i = k + 1; i < n; i++) { const fr = a[i*n + k], fi = b[i*n + k]; x[i] -= fr*u - fi*v; y[i] -= fr*v + fi*u; } }
      for (let k = n - 1; k >= 0; k--) {
        let u = x[k], v = y[k];
        for (let i = k + 1; i < n; i++) { const fr = a[k*n + i], fi = b[k*n + i]; u -= fr*x[i] - fi*y[i]; v -= fr*y[i] + fi*x[i]; }
        const c = a[k*n + k], d = b[k*n + k], m = c*c + d*d; x[k] = (u*c + v*d)/m; y[k] = (v*c - u*d)/m;
      }
    }
    left(x, y) {                                   // the row (x + jy)(A - s I)^-1, in place
      const { n, a, b, p } = this;
      for (let k = 0; k < n; k++) {
        let u = x[k], v = y[k];
        for (let i = 0; i < k; i++) { const fr = a[i*n + k], fi = b[i*n + k]; u -= fr*x[i] - fi*y[i]; v -= fr*y[i] + fi*x[i]; }
        const c = a[k*n + k], d = b[k*n + k], m = c*c + d*d; x[k] = (u*c + v*d)/m; y[k] = (v*c - u*d)/m;
      }
      for (let k = n - 1; k >= 0; k--) for (let i = k + 1; i < n; i++) { const fr = a[i*n + k], fi = b[i*n + k], u = x[i], v = y[i]; x[k] -= fr*u - fi*v; y[k] -= fr*v + fi*u; }
      for (let k = n - 1; k >= 0; k--) { const q = p[k]; if (q !== k) { let t = x[k]; x[k] = x[q]; x[q] = t; t = y[k]; y[k] = y[q]; y[q] = t; } }
    }
  }
  const csolve = (M, B) => new CLU(M).solve(B);
  const shiftI = (A, s) => { const n = A.r, M = new CMat(n, n, A.a.slice()); for (let i = 0; i < n; i++) { M.re[i*n + i] -= s.re; M.im[i*n + i] -= s.im; } return M; };   // A - s I
  const ccol = (...cols) => { const n = cols[0].length, M = new CMat(n, cols.length); cols.forEach((v, j) => { for (let i = 0; i < n; i++) M.re[i*M.c + j] = v[i]; }); return M; };
  /* real row x complex matrix: a complex number per column */
  const rowC = (row, M) => { const out = []; for (let j = 0; j < M.c; j++) { let u = 0, v = 0; for (let i = 0; i < M.r; i++) { u += row[i]*M.re[i*M.c + j]; v += row[i]*M.im[i*M.c + j]; } out.push(new Cx(u, v)); } return out; };

  /* The eigenvector that belongs to the eigenvalue z of a real matrix, by inverse iteration. */
  function eigvec(A, z) {
    const n = A.r, d = 1e-10*(z.abs() + 1e-6), F = new CLU(shiftI(A, new Cx(z.re + d, z.im + d)));
    let v = new CMat(n, 1, new Float64Array(n).map((_, i) => 1 + 0.1*i));
    for (let k = 0; k < 4; k++) {
      v = F.solve(v);
      let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.hypot(v.re[i], v.im[i]));
      for (let i = 0; i < n; i++) { v.re[i] /= m; v.im[i] /= m; }
    }
    return v;
  }

  // ---------------------------------------------------------------- roots and minima
  /* Brent's method between a and b, where f changes its sign. */
  function brent(f, a, b, xtol, rtol) {
    xtol = xtol === undefined ? 2e-12 : xtol; rtol = rtol === undefined ? 8.881784197001252e-16 : rtol;
    let xp = a, xc = b, fp = f(a), fc = f(b), xb = 0, fb = 0, sp = 0, sc = 0;
    if (fp === 0) return a;
    if (fc === 0) return b;
    if (fp*fc > 0 || !isFinite(fp) || !isFinite(fc)) throw new RangeError("no change of sign between the ends");
    for (let i = 0; i < 200; i++) {
      if (fp !== 0 && fc !== 0 && (fp > 0) !== (fc > 0)) { xb = xp; fb = fp; sp = sc = xc - xp; }
      if (Math.abs(fb) < Math.abs(fc)) { xp = xc; xc = xb; xb = xp; fp = fc; fc = fb; fb = fp; }
      const del = (xtol + rtol*Math.abs(xc))/2, half = (xb - xc)/2;
      if (fc === 0 || Math.abs(half) < del) return xc;
      if (Math.abs(sp) > del && Math.abs(fc) < Math.abs(fp)) {
        let st;
        if (xp === xb) st = -fc*(xc - xp)/(fc - fp);
        else { const dp = (fp - fc)/(xp - xc), db = (fb - fc)/(xb - xc); st = -fc*(fb*db - fp*dp)/(db*dp*(fb - fp)); }
        if (2*Math.abs(st) < Math.min(Math.abs(sp), 3*Math.abs(half) - del)) { sp = sc; sc = st; } else { sp = half; sc = half; }
      } else { sp = half; sc = half; }
      xp = xc; fp = fc;
      xc += Math.abs(sc) > del ? sc : (half > 0 ? del : -del);
      fc = f(xc);
    }
    return xc;
  }
  /* The lowest point of f between a and b (golden section and parabolas). Returns [x, f(x)]. */
  function fmin(f, a, b, xatol, maxit) {
    const g = 0.5*(3 - Math.sqrt(5)), eps = Math.sqrt(2.2e-16);
    let x = a + g*(b - a), w = x, v = x, fx = f(x), fw = fx, fv = fx, d = 0, e = 0;
    for (let i = 0; i < (maxit || 100); i++) {
      const m = 0.5*(a + b), t1 = eps*Math.abs(x) + (xatol || 1e-5)/3, t2 = 2*t1;
      if (Math.abs(x - m) <= t2 - 0.5*(b - a)) break;
      let golden = true;
      if (Math.abs(e) > t1) {
        const r0 = (x - w)*(fx - fv), q0 = (x - v)*(fx - fw); let p = (x - v)*q0 - (x - w)*r0, q = 2*(q0 - r0);
        if (q > 0) p = -p; q = Math.abs(q); const r = e; e = d;
        if (Math.abs(p) < Math.abs(0.5*q*r) && p > q*(a - x) && p < q*(b - x)) { d = p/q; const u = x + d; if (u - a < t2 || b - u < t2) d = x < m ? t1 : -t1; golden = false; }
      }
      if (golden) { e = x < m ? b - x : a - x; d = g*e; }
      const u = x + (Math.abs(d) >= t1 ? d : (d > 0 ? t1 : -t1)), fu = f(u);
      if (fu <= fx) { if (u >= x) a = x; else b = x; v = w; fv = fw; w = x; fw = fx; x = u; fx = fu; }
      else { if (u < x) a = u; else b = u; if (fu <= fw || w === x) { v = w; fv = fw; w = u; fw = fu; } else if (fu <= fv || v === x || v === w) { v = u; fv = fu; } }
    }
    return [x, fx];
  }
  const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => i === n - 1 ? b : a + (b - a)*i/(n - 1));
  const logspace = (a, b, n) => linspace(Math.log(a), Math.log(b), n).map((v, i) => i === 0 ? a : i === n - 1 ? b : Math.exp(v));   // from a to b

  Object.assign(P, { Cx, cx, cexp, cexpm1, jw, polyval, dB, he, ex, ey, Mat, zeros, eye, fromRows, put, sub, mul, mv, vm, dot, lin, scaled, addM, scaleM, outer, cat, unit,
    maxabs, solve, inv, rankSolve, lsq, norm1, expm, expmv, balance, eigvals, CMat, ceye, zAB, rC, cC, cplus, CLU, Shifted, csolve, shiftI, ccol, rowC, eigvec, brent, fmin, linspace, logspace });
});

