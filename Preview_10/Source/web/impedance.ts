// The passive screen is shared by the editor, report and CSV. All values use SI units.
// Reference workbook: ISL73847x Main G14, G24, G30 and COUT Network Design BC29, BC32, BC35.
namespace StudioImpedance {
  const tau = 2 * Math.PI;
  type Branch = [capacitance: number, esr: number, esl: number];
  type Elements = number | number[];
  type DampingKeys = ["Cd", "Rd"] | ["Cdf", "Rdf"];

  export interface Values {
    Vo: number; Fs: number; dI: number; dV: number; dR: number;
    C: number; Rc: number; Lesl?: number; nC?: number; bank?: string;
    ncer?: number; Ccer?: number; Rcer?: number; Lcer?: number;
    two?: boolean; Lf?: number; RLf?: number; Cf?: number; Rcf?: number;
    Cd?: number; Rd?: number; Cdf?: number; Rdf?: number;
    tI?: number; RLLg?: number; fb?: string; amp?: string;
    fTr?: number; fr?: number; fres?: number;
  }
  interface Complex {
    add(b: Complex | number): Complex;
    mul(b: number): Complex;
    inv(): Complex;
    abs(): number;
    arg(): number;
  }
  // Keep the engine's device model, including its 100 MHz shunt across each ESL.
  export interface Engine {
    caps(v: Values): { C: Elements; Rc: Elements; Lesl?: Elements };
    bank(c: Elements, r: Elements, l?: Elements): Branch[];
    dampOf(activeClamp: boolean): DampingKeys;
    cx(re: number): Complex;
    jw(hz: number): Complex;
    Ybank(branches: Branch[], s: Complex): Complex;
    logspace(start: number, end: number, n: number): number[];
  }
  interface Series { re: ArrayLike<number>; im: ArrayLike<number> }
  export interface Sweep {
    stable: boolean; fx?: number; f?: ArrayLike<number>; ZoC?: Series; Zo?: Series;
  }
  interface Trial {
    n: number; c: number; r: number; l: number; at: "first" | "load";
  }
  export interface Options {
    method?: "one" | "pp" | "reserve"; bulk?: boolean; sheet?: boolean;
    lo?: number; hi?: number; tr?: number; pct?: number; dv?: number; di?: number;
    extra?: Trial[];
  }
  export function positive(x: unknown): x is number {
    return typeof x === "number" && Number.isFinite(x) && x > 0;
  }
  export function valid(k: string, x: unknown): boolean {
    if (k === "method") return x === "one" || x === "pp" || x === "reserve";
    if (k === "bulk" || k === "sheet") return typeof x === "boolean";
    if (k === "at") return x === "first" || x === "load";
    if (typeof x !== "number" || !Number.isFinite(x)) return false;
    switch (k) {
      case "n": return Number.isInteger(x) && x >= 0 && x <= 1e6;
      case "lo": case "hi": return x >= 1e-4 && x <= 1e10;
      case "tr": return x >= 3.5e-11 && x <= 3500;
      case "pct": return x > 0 && x <= 200;
      case "r": case "l": return x >= 0 && x <= 1e6;
      case "dv": case "di": case "c": return x >= 1e-15 && x <= 1e9;
      default: return false;
    }
  }
  function record(x: unknown): x is Record<string, unknown> {
    return typeof x === "object" && x !== null && !Array.isArray(x);
  }
  function trialGroup(x: unknown): x is Trial {
    return record(x) && Object.keys(x).length === 5 &&
      ["n", "c", "r", "l", "at"].every(k => Object.prototype.hasOwnProperty.call(x, k) && valid(k, x[k]));
  }
  export function readOptions(obj: unknown): Options | null {
    if (!record(obj)) return null;
    const result: Options = {};
    for (const [key, value] of Object.entries(obj)) {
      if (key === "extra") {
        if (!Array.isArray(value) || value.length > 3) return null;
        result.extra = [];
        for (const group of value) {
          if (!trialGroup(group)) return null;
          result.extra.push({ ...group });
        }
      } else if (!valid(key, value)) return null;
      else if (key === "method" && (value === "one" || value === "pp" || value === "reserve")) {
        result.method = value;
      } else if ((key === "sheet" || key === "bulk") && typeof value === "boolean") {
        result[key] = value;
      } else if ((key === "lo" || key === "hi" || key === "tr" || key === "pct" ||
                  key === "dv" || key === "di") && typeof value === "number") {
        result[key] = value;
      } else return null;
    }
    return result;
  }

  const exceeds = (value: number, limit: number) => value > limit * (1 + 1e-9);
  export function limits(v: Values, X: Sweep | null, o: Options = {}) {
    const two = !!v.two, method = o.method ?? "one";
    const di = o.di ?? v.dI, dv = o.dv ?? v.dV, pct = o.pct ?? 200 * v.dV / v.Vo;
    const available = method === "pp" ? v.Vo * pct / 200 : method === "reserve" ? dv - .5 * v.dR : dv;
    const target = positive(di) && positive(available) ? available / di : null;
    // v.tI is the full linear ramp. Manual tr is the 10 to 90 percent interval.
    const tr = o.tr ?? (positive(v.tI) ? .8 * v.tI : null);
    const bulk = !!(o.bulk && positive(v.fTr) && !two);
    const lo = o.lo ?? (bulk && positive(v.fTr) ? v.fTr : X?.stable && positive(X.fx) ? X.fx : null);
    const hi = o.hi ?? (positive(tr) ? .35 / tr : null);
    const band = positive(lo) && positive(hi) && lo < hi;
    const droop = (v.RLLg || 0) * di, first = two && v.fb === "first" && v.amp !== "opto";
    const dc = droop + (first ? (v.RLf ?? 0) * di : 0);
    return { two, method, di, dv, pct, available, target, tr, lo, hi, band, bulk, droop, dc, first,
             dcHigh: exceeds(dc, available) };
  }

  interface Row {
    name: string; n: number; g: Branch; side: 1 | 2; col: string; trial?: true;
  }
  interface Sample {
    total: number; up: number; fitted: number; pre: number; legacy: number | null;
    phase: number; list: number[];
  }
  interface Link { l: number; r: number }
  type Ports = [load: Complex, first: Complex];
  function shunt(y: Complex, series: Complex): Complex {
    // At an exact series resonance the LC branch shorts this port. Inverting
    // a zero impedance would turn a notch into an apparent infinite peak.
    return series.abs() === 0 ? series : y.add(series.inv()).inv();
  }
  function ports(s: Complex, y1: Complex, y2: Complex, link: Link | null): Ports {
    const z1 = y1.inv();
    if (!link) return [z1, z1];
    const z2 = y2.inv(), zl = s.mul(link.l).add(link.r);
    // Drive one port with current while the converter and external load are disconnected.
    return [shunt(y2, z1.add(zl)), shunt(y1, z2.add(zl))];
  }
  export function network(P: Engine, v: Values, kind: string, opts: Options) {
    const q = P.caps(v), bank = P.bank(q.C, q.Rc, q.Lesl), two = !!v.two;
    const [cd, rd] = P.dampOf(kind === "clamp");
    const rows: Row[] = bank.map((g, i) => ({
      name: i ? "Ceramic" : v.bank ? "Bulk" : two ? "First bank" : "Output bank",
      n: i ? v.ncer ?? 1 : v.nC || 1, g, side: 1, col: i ? "purple" : "gray"
    }));
    let link: Link | null = null;
    if (two) {
      if (!positive(v.Lf) || v.RLf == null || !Number.isFinite(v.RLf) || v.RLf < 0)
        throw Error("Check Lf and its winding resistance.");
      const c = v[cd], r = v[rd];
      if (v.Cf == null || v.Rcf == null || c == null || r == null)
        throw Error("Check the filter capacitor and its damping branch.");
      P.bank([v.Cf, c], [v.Rcf, r]);
      link = { l: v.Lf, r: v.RLf };
      rows.push({ name: "Filter capacitor", n: 1, g: [v.Cf, v.Rcf, 0], side: 2, col: "amber" },
                { name: "RC damping", n: 1, g: [c, r, 0], side: 2, col: "black" });
    }
    const count = rows.length;
    for (const [j, g] of (opts.extra ?? []).entries()) {
      if (g.n === 0) continue;
      rows.push({ name: "Trial " + (j + 1), n: g.n, g: [g.n * g.c, g.r / g.n, g.l / g.n],
                  side: two && g.at === "load" ? 2 : 1, col: "trial" + j, trial: true });
    }
    const trial = count !== rows.length;
    function get(f: number, all = false): Sample {
      const s = P.jw(f), w = tau * f, list: number[] = [];
      let y1 = P.cx(0), y2 = P.cx(0), sum = 0, fitted: Ports | undefined;
      for (const [i, row] of rows.entries()) {
        const [c, r, l] = row.g, y = P.Ybank([row.g], s);
        if (row.side === 1) y1 = y1.add(y);
        else y2 = y2.add(y);
        if (all) list.push(1 / y.abs());
        // The workbook comparison adds magnitudes and ignores the ESL shunt.
        // It never supplies the screened impedance or a design decision.
        if (opts.sheet && !two) sum += 1 / Math.hypot(r, w * l - 1 / (w * c));
        if (i === count - 1) fitted = ports(s, y1, y2, link);
      }
      if (!fitted) throw Error("The output network needs a fitted capacitor bank.");
      const [total, up] = trial ? ports(s, y1, y2, link) : fitted;
      return { total: total.abs(), up: up.abs(), fitted: fitted[0].abs(), pre: fitted[1].abs(),
               legacy: sum > 0 ? 1 / sum : null, phase: total.arg() * 180 / Math.PI, list };
    }
    return { rows, get, trial, cd, rd };
  }

  function order(frequencies: (number | null | undefined)[], lo: number, hi: number): number[] {
    const inRange = (f: number | null | undefined): f is number =>
      typeof f === "number" && f >= lo && f <= hi;
    return [...new Set(frequencies.filter(inRange))].sort((a, b) => a - b);
  }
  // Endpoints and component resonances are explicit samples. Local refinement
  // reduces grid error, although an arbitrarily narrow resonance can still escape.
  function extrema(freq: number[], get: (f: number) => Sample, trial: boolean): number[] {
    const samples = freq.map(f => get(f)), points: number[] = [];
    const keys: ("total" | "fitted")[] = trial ? ["total", "fitted"] : ["total"];
    for (const k of keys) {
      for (let i = 1; i < freq.length - 1 && points.length < 64; i++) {
        const left = samples[i - 1], middle = samples[i], right = samples[i + 1];
        if (!left || !middle || !right) continue;
        const a = left[k], b = middle[k], c = right[k];
        const sign = a < b && b >= c ? 1 : a > b && b <= c ? -1 : 0;
        if (!sign) continue;
        let x = Math.log(freq[i - 1]!), y = Math.log(freq[i + 1]!);
        for (let n = 0; n < 32; n++) {
          const m = (2 * x + y) / 3, p = (x + 2 * y) / 3;
          if (sign * get(Math.exp(m))[k] < sign * get(Math.exp(p))[k]) x = m;
          else y = p;
        }
        points.push(Math.exp((x + y) / 2));
      }
    }
    return points;
  }
  interface Peak { f: number; z: number }
  function top(x: number[], y: number[], lo: number, hi: number): Peak | null {
    let peak: Peak | null = null;
    for (const [i, f] of x.entries()) {
      if (!(f >= lo && f <= hi)) continue;
      const z = y[i];
      if (z == null || !Number.isFinite(z)) return { f, z: Infinity };
      if (!peak || peak.z < z) peak = { f, z };
    }
    return peak;
  }
  function regulated(X: Sweep | null, fs: number) {
    const f: number[] = [], closed: number[] = [], open: number[] = [];
    const magnitude = (z: Series, i: number) => Math.hypot(z.re[i] ?? NaN, z.im[i] ?? NaN);
    // The exact solver has already inserted its refined peak samples (including
    // the approach to fs/2). Do not downsample these onto the passive grid.
    if (X?.stable && X.f && X.ZoC && X.Zo) {
      for (let i = 0; i < X.f.length; i++) {
        const hz = X.f[i];
        if (hz != null && hz < fs / 2) {
          f.push(hz);
          closed.push(magnitude(X.ZoC, i));
          open.push(magnitude(X.Zo, i));
        }
      }
    }
    return { f, closed, open };
  }

  export function data(P: Engine, v: Values, kind: string, X: Sweep | null, opts: unknown = {}) {
    const o = readOptions(opts) ?? {}, s = limits(v, X, o), { lo, hi } = s;
    const { rows, get, trial } = network(P, v, kind, o);
    const a = Math.max(1e-5, Math.min(1e3, positive(lo) ? lo / 6 : 1e3, positive(hi) ? hi / 6 : 1e3, v.Fs / 10));
    const b = Math.min(1e11, Math.max(1e7, (hi || 0) * 2, (lo || 0) * 2, v.Fs * 2));
    if (!positive(a) || !positive(b) || b <= a) throw Error("Check the switching frequency.");
    const hints = [lo, hi, v.Fs, v.fr, v.fres];
    for (const { g: [c, , l] } of rows) if (l) hints.push(1 / (tau * Math.sqrt(l * c)));
    const coarse = order([a, b, ...hints, ...P.logspace(a, b, Math.ceil(148 * Math.log10(b / a)) + 1)], a, b);
    const x = order([...coarse, ...extrema(coarse, get, trial)], a, b);
    const samples = x.map(f => get(f, true));
    const curves = {
      total: samples.map(t => t.total), up: samples.map(t => t.up),
      fitted: samples.map(t => t.fitted), pre: samples.map(t => t.pre),
      legacy: samples.map(t => t.legacy), phase: samples.map(t => t.phase)
    };
    const inBand = (y: number[]) => s.band && lo !== null && hi !== null ? top(x, y, lo, hi) : null;
    const peak = inBand(curves.total), fittedPeak = inBand(curves.fitted);
    const r = regulated(X, v.Fs), zmax = top(r.f, r.closed, 0, Infinity);
    const groups = rows.map((row, i) => ({ ...row, i, y: samples.map(t => t.list[i]!) }));
    const compare = (p: Peak | null) => p && s.target !== null ?
      { ratio: p.z / s.target, over: exceeds(p.z, s.target), below: positive(lo) && p.f < lo } : null;
    return { ...s, x, curves, groups, peak, fittedPeak, trial, r, zmax, X, v, kind, o, get,
             atFs: get(v.Fs, true), passive: compare(peak), regulated: compare(zmax) };
  }
}

