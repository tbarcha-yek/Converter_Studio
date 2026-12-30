// SIMPLIS loop comparison. The solver receives the negative return at the selected injection point.
// Keep the exact model's crossover and gain-margin solvers shared with the dashboard.
namespace StudioTrace {
  export type Sample = readonly [Hz: number, gainDb: number, phaseDeg: number];
  export type Difference = readonly [Hz: number, studioDb: number, studioDeg: number,
    importedDb: number, importedDeg: number, deltaDb: number, deltaDeg: number];
  export type Convention = "studio" | "raw";
  type Crossing = readonly [Hz: number, signedMargin: number, slope: "down" | "up"];
  type Margin = { f: number; db: number };
  type BodeMargin = Margin & { all: readonly Margin[] };
  type CrossingRow = {
    f: number; pm: number; phase: number; direction: "falling" | "rising"; clearance: number;
  };
  interface Complex { abs(): number; arg(): number }
  interface Model {
    Tm(s: Complex): Complex;
    stable?(): boolean;
    gainMargin(points: number): readonly [factor: number, Hz: number];
  }
  export interface Engine {
    jw(Hz: number): Complex;
    show(value: number, unit: string): string;
    crossover(model: Model, options: { which: "Tm" | "Tv"; npts: number; f: number[] }): { all: readonly Crossing[] };
    tmGainMargin(model: Model, lo: number, hi: number): BodeMargin | null;
    traceGainMargin(rows: readonly Sample[]): BodeMargin | null;
    withRings(grid: number[], model: Model, open: boolean): number[];
  }

  const maxBytes = 4_000_000, maxPoints = 10_000;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const wrap = (degrees: number) => degrees - 360 * Math.floor((degrees + 180) / 360);

  type Expected = {ret:string; drive:string; model:string; revision:string};
  type Label = {scale:number; analytical?:string; fixed?:Convention; unit:string};
  // The column roles, tap, sign and revision must agree before any rows can be shown.
  function labels(fields:string[], expected?:Expected):Label {
    const [freq="",gain="",phase=""]=fields;
    const hz=/^(?:freq(?:uency)?[ _/\[(]*)?([kmM]?hz)[\])]?\s*$/i.exec(freq);
    if(fields.length!==3||(!hz&&!/^freq(?:uency)?$/i.test(freq)))
      throw Error("Use three columns in order. Label frequency in Hz, kHz or MHz, gain in dB and phase in degrees.");
    const unit=hz?.[1]||"Hz";
    const scale=/^k/i.test(unit)?1000:unit.startsWith("M")?1e6:unit.startsWith("m")?.001:1;
    const tagged=/^(Tm|Divider(?: V2)?)(?:_(VCA|FBM|V1|OUT)_(VC|FBT)_([a-z]+)_([0-9A-F]{8}))?_(dB|deg)$/i;
    const a=tagged.exec(gain),b=tagged.exec(phase);
    if(a||b||[gain,phase].some(s=>/^(?:Tm|Divider(?: V2)?)_(?:OUT|V1|VCA|FBM|[^_]+_(?:VC|FBT)_)/i.test(s))){
      if(!a||!b||a[6]?.toLowerCase()!=="db"||b[6]?.toLowerCase()!=="deg"||
         a.slice(1,6).join("|").toUpperCase()!==b.slice(1,6).join("|").toUpperCase())
        throw Error("Gain and phase must share the same Studio metric, injection point, circuit and revision in dB, degrees order.");
      if(scale!==1)throw Error("Keep Studio prediction frequencies in Hz.");
      const [,kind="",ret,drive,model,rev]=a;
      const command=kind.toLowerCase()==="tm";
      const location=ret&&drive?(ret+"/"+drive).toUpperCase():command?"VCA/VC":"divider";
      if(expected){
        if((expected.drive==="VC")!==command||ret&&location!==expected.ret+"/"+expected.drive)
          throw Error("Different injection point. The file uses "+location+" and this comparison uses "+expected.ret+"/"+expected.drive+".");
        if(model&&model.toLowerCase()!==expected.model.toLowerCase())
          throw Error("Different simulation circuit. The file uses "+model+" and this comparison uses "+expected.model+".");
        if(rev&&rev.toUpperCase()!==expected.revision.toUpperCase())
          throw Error("Different design or operating point. Reopen revision "+rev+" or export a fresh trace.");
      }
      return {scale,unit,analytical:kind+(rev?" · "+rev:" · no revision"),fixed:"studio"};
    }
    let tap="",fixed:Convention|undefined;
    for(const s of [gain,phase]){
      const compact=s.toUpperCase().replace(/\s/g,"").replace(/−/g,"-")
        .replace(/V\((VCA|VC|FBM|V1|OUT|FBT)\)/g,"$1").replace(/-1\*/g,"-");
      const ratio=/(?:^|[^A-Z0-9_])(-?)((?:VCA|VC|FBM|V1|OUT|FBT)\/(?:VCA|VC|FBM|V1|OUT|FBT))(?![A-Z0-9])/.exec(compact);
      if(!ratio)continue;
      const location=ratio[2]!,sign=ratio[1]?"studio":"raw";
      if(expected&&location!==expected.ret+"/"+expected.drive)
        throw Error("Different injection point. The trace header says "+location+". This circuit uses "+expected.ret+"/"+expected.drive+".");
      if(tap&&(location!==tap||sign!==fixed))throw Error("Gain and phase have conflicting probe ratios or signs.");
      tap=location;fixed=sign;
    }
    if(!/(?:^|[^a-z])db(?:[^a-z]|$)/i.test(gain)||!/(?:°|(?:^|[^a-z])deg(?:ree)?s?(?:[^a-z]|$))/i.test(phase)
      ||/rad(?:ian)?s?|deg|°/i.test(gain)||/rad(?:ian)?s?|(?:^|[^a-z])db(?:[^a-z]|$)/i.test(phase))
      throw Error("Order the columns as frequency, gain in dB and phase in degrees. Convert other units before importing.");
    return {scale,unit,fixed};
  }
  function decode(text:string,expected?:Expected) {
    const rows: Sample[] = [];
    let header:Label|undefined;
    let lineNumber = 0;
    for (const line of text.split(/\r\n?|\n/)) {
      ++lineNumber;
      const t = line.trim();
      if (!t || /^[#*]/.test(t)) continue;
      const fields = t.split(/[,;\t]/.test(t) ? /[,;\t]/ : /\s+/, 4)
        .map(v => v.trim().replace(/^"([^"]*)"$/, "$1").trim());
      const [first = "", gain = "", phase = ""] = fields;
      if(!rows.length&&!header&&!numeric.test(first)&&!numeric.test(gain)&&!numeric.test(phase)){
        header=labels(fields,expected);continue;
      }
      const f = Number(first)*(header?.scale??1), db = Number(gain), deg = Number(phase);
      if (fields.length !== 3 || !fields.every(x => numeric.test(x)) || !(f > 0 && Number.isFinite(f))
          || Math.abs(db) > 1e5 || Math.abs(deg) > 1e8)
        throw Error("Check row " + lineNumber + ". Expected frequency in Hz, gain in dB and phase in degrees.");
      rows.push([f, db, deg]);
      if (rows.length > maxPoints) throw Error("Limit the trace to 10,000 frequency points.");
    }
    rows.sort((a, b) => a[0] - b[0]);
    if (rows.length < 2 || rows.some(([f], i) => rows[i - 1]?.[0] === f))
      throw Error("Select a single sweep with at least two distinct frequencies and no duplicates.");
    return {rows,analytical:!!header?.analytical,prediction:header?.analytical,fixed:header?.fixed,unit:header?.unit??"Hz"};
  }
  export function parse(text:string):Sample[] { return decode(text).rows; }

  // Studio CSVs carry the specific return, drive, circuit and revision.
  // A plain instrument trace is still allowed. Its origin is unknown.
  export async function readSweep(file:Blob, expected?:Expected) {
    if (file.size > maxBytes) throw Error("Use a three-column trace under 4 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
    const text=new TextDecoder(encoding).decode(bytes);
    return decode(text,expected);
  }
  export async function read(file:Blob):Promise<Sample[]>{
    return (await readSweep(file)).rows;
  }

  // Signed PM is 180° + unwrapped phase. The smallest angular clearance may
  // occur at a different (even rising) crossing than the first falling one.
  export function crossingRows(crossings: readonly Crossing[] | null | undefined) {
    const rows = (crossings ?? []).map(([f, pm, slope]): CrossingRow => ({
      f, pm, phase: pm - 180, direction: slope === "down" ? "falling" : "rising",
      clearance: Math.abs(pm - 360 * Math.round(pm / 360))
    }));
    const first = rows.find(row => row.direction === "falling");
    const closest = rows.reduce<CrossingRow | null>((best, row) =>
      !best || row.clearance < best.clearance ? row : best, null);
    return { rows, first, closest };
  }

  // Advance along the shorter phase arc. A separate starting branch lets the
  // graph overlay a partial sweep on the reference without changing the CSV.
  function continuous(rows: readonly Sample[], previous?: number): Sample[] {
    return rows.map(([f, db, phase]) => {
      previous = previous === undefined ? phase : previous + wrap(phase - previous);
      return [f, db, previous];
    });
  }

  // Imported gain is linear in dB versus log-frequency between adjacent points.
  // Follow the same negative starting phase branch as the exact solver.
  function importedCrossings(rows: readonly Sample[]) {
    const crossings: Crossing[] = [];
    let previous = rows[0];
    if (!previous) return crossingRows(crossings);
    let phase = previous[2] - 360 * Math.ceil(previous[2] / 360);
    for (const next of rows.slice(1)) {
      const [f0, g0, p0] = previous, [f1, g1, p1] = next;
      const turn = wrap(p1 - p0);
      if ((g0 >= 0) !== (g1 >= 0)) {
        const w = g0 / (g0 - g1);
        crossings.push([f0 * (f1 / f0) ** w, 180 + phase + w * turn, g0 >= 0 ? "down" : "up"]);
      }
      phase += turn;
      previous = next;
    }
    return crossingRows(crossings);
  }

  function sweep(text: string, fs: number, phases: number) {
    const ac = /^\.AC\s+DEC\s+(\d+)\s+(\S+)\s+(\S+)/im.exec(text);
    const n = Number(ac?.[1]), lo = Number(ac?.[2]), hi = Number(ac?.[3]);
    if (!Number.isFinite(fs) || fs <= 0 || !Number.isSafeInteger(phases) || phases < 1)
      throw Error("The switching period or number of clock phases is invalid.");
    if (!(n > 0 && Number.isSafeInteger(n) && lo > 0 && hi > lo && Number.isFinite(hi)))
      throw Error("The comparison circuit needs a valid .AC DEC sweep in Hz.");
    const count = Math.floor(n * Math.log10(hi / lo) + 1e-8) + 1;
    if (count > maxPoints) throw Error("The analytical sweep exceeds 10,000 frequency points.");
    const valid = (f: number) => f > 0 && f >= lo * (1 - 1e-7) && f <= hi * (1 + 1e-7)
      && !(phases > 1 && f >= fs / 2 * (1 - 1e-8));
    const base = Array.from({ length: count }, (_, j) => lo * 10 ** (j / n)).concat(hi);
    return { lo, hi, valid, base, density:n };
  }

  // This is a gain multiplier for loss of sampled stability, independent of
  // the phase crossings of the measured fundamental. Failure is non-fatal.
  function sampledMargin(model: Model): Margin | number | null {
    try {
      const [k, f] = model.gainMargin(500);
      if (k === Infinity) return Infinity;
      return Number.isFinite(k) && k > 0 && Number.isFinite(f) && f > 0
        ? { db: 20 * Math.log10(k), f } : null;
    } catch {
      return null;
    }
  }

  // Subtract Bode margins only when the shared band contains exactly one
  // phase crossover on each trace. Never compare a clipped sweep to a global minimum.
  function pairMargins(analytical: BodeMargin | null, measured: BodeMargin | null, lo: number, hi: number) {
    if (!measured || measured.all.length !== 1) return null;
    const band = (analytical?.all ?? []).filter(q => q.f >= lo * (1 - 1e-9) && q.f <= hi * (1 + 1e-9));
    const reference = band[0];
    if (band.length !== 1 || !reference) return null;
    return { reference, difference: measured.db - reference.db };
  }

  export function analytical(engine: Engine, model: Model, netlist: string, period: number, phases: number) {
    const fs = 1 / period;
    const { lo, hi, valid, base, density } = sweep(netlist, fs, phases);
    // Cover the actual AC band, including the wide sweep. Alternating-cycle
    // responses are meaningful only below half the clock frequency.
    const top=phases>1?Math.min(hi,fs*.499999):hi;
    const n=Math.max(240,Math.ceil(80*Math.log10(top/lo)));
    // Match the workbench's resonance search. A plain logarithmic grid can
    // skip both sides of a narrow peak and leave no sign change to refine.
    const log=Array.from({length:n+1},(_,i)=>lo*Math.pow(top/lo,i/n));
    const grid=engine.withRings(engine.withRings(log,model,true),model,false);
    const info = (which: "Tm" | "Tv") =>
      crossingRows(engine.crossover(model, { which, npts: n, f:grid }).all.filter(([f]) => valid(f)));
    const tmi = info("Tm"), tvi = info("Tv");
    const gm = engine.tmGainMargin(model, lo, phases > 1 ? Math.min(hi, fs * .499999) : hi);
    const sampled = sampledMargin(model);
    const roots=tmi.rows.map(r=>r.f);
    // Keep at least four frequency intervals inside the tightest pair for
    // the suggested simulator setting. This is a sampling guide only.
    const gaps=roots.slice(1).map((right,i)=>{
      const left=roots[i]!;
      return {left,right,count:base.filter(f=>f>left&&f<right).length,
        perDecade:Math.floor(4/Math.log10(right/left))+1};
    });
    const narrowest=gaps.sort((a,b)=>b.perDecade-a.perDecade)[0];
    // Retain the peak, not just the two roots. Sample between consecutive
    // crossings and keep the same model frequencies in the plot and CSV.
    const extra=roots.slice(1).flatMap((right,i)=>{
      const left=roots[i]!;
      return Array.from({length:15},(_,j)=>left*(right/left)**((j+1)/16));
    });
    const detail=roots.flatMap(f=>Array.from({length:41},(_,i)=>f*(1+(i-20)/400)));
    const frequencies = base.concat(grid,extra,detail,roots, tvi.rows.map(r => r.f), gm?.all.map(q => q.f) ?? [])
      .filter(valid).sort((a, b) => a - b)
      .filter((f, i, list) => f > (list[i - 1] ?? 0) * (1 + 1e-10));
    function response(f: number): Sample {
      const z = model.Tm(engine.jw(f));
      const db = 20 * Math.log10(z.abs()), phase = wrap(z.arg() * 180 / Math.PI);
      if (!Number.isFinite(db) || !Number.isFinite(phase))
        throw Error("No finite analytical response at " + engine.show(f, "Hz"));
      return [f, db, phase];
    }
    const data = frequencies.map(response);
    if(data.length>maxPoints)throw Error("The refined trace exceeds 10,000 samples. Narrow the AC sweep.");
    if (data.length < 2) throw Error("There are too few points in the AC sweep.");
    const refs = continuous(data);
    const stable = model.stable?.() ?? true;

    function compare(samples: readonly Sample[], convention: Convention) {
      if (convention !== "studio" && convention !== "raw") throw Error("Select a valid imported phase convention.");
      const flip = convention === "raw" ? 180 : 0;
      const measured: Sample[] = [], delta: Difference[] = [];
      for (const [f, gain, phase] of samples) {
        if (!valid(f)) continue;
        // Evaluate the exact solution at every measured frequency, not at a nearby grid point.
        const [, db, angle] = response(f), a = wrap(phase + flip);
        measured.push([f, gain, a]);
        delta.push([f, db, angle, gain, a, gain - db, wrap(a - angle)]);
      }
      const first = measured[0], last = measured[measured.length - 1];
      if (!first || !last || measured.length < 2)
        throw Error("At least two frequencies must be inside the reference sweep.");
      const worst = (i: 5 | 6) => {
        const row = delta.reduce((a, b) => Math.abs(b[i]) > Math.abs(a[i]) ? b : a);
        return { f: row[0], absolute: Math.abs(row[i]) };
      };
      const phaseConflict=delta.every(row=>Math.abs(row[6])>150);
      // Test coverage against the analytical response at the *actual*
      // imported frequencies. Never fill a gap with analytical samples.
      const hidden=roots.slice(1).flatMap((right,i)=>{
        const left=roots[i]!;
        if(first[0]>left*(1+1e-8)||last[0]<right*(1-1e-8))return [];
        return measured.some(([f])=>f>left*(1+1e-8)&&f<right*(1-1e-8))?[]:[{left,right}];
      });
      const phaseGap=measured.find((r,i)=>i>0&&Math.abs(wrap(r[2]-measured[i-1]![2]))>150)?.[0];
      const unresolved=phaseConflict||hidden.length>0||!!phaseGap;
      const imported = unresolved?null:engine.traceGainMargin(measured);
      const paired = unresolved?null:pairMargins(gm, imported, first[0], last[0]);
      const overlay = continuous(measured, refs.find(([f]) => f >= first[0] * .999)?.[2]);
      return { delta, overlay, imported, paired,phaseConflict,hidden,phaseGap,unresolved,
        partial:roots.some(f=>f<first[0]*(1-1e-8)||f>last[0]*(1+1e-8)),
        crossings: unresolved?crossingRows([]):importedCrossings(measured),
        worstDb: worst(5), worstDeg: worst(6), skipped: samples.length - measured.length };
    }

    return { fs, lo, hi, valid, density, narrowest, tmi, tvi, gm, sampled, stable, data, refs, compare };
  }
}
