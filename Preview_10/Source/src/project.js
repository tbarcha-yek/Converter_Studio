"use strict";
// Typed analysis lifecycle. The existing model implements the circuit equations.
var Studio;
(function (Studio) {
    const describeError = (e) => e instanceof Error ? e.message : String(e);
    function installAnalysis(u, p) {
        const s = u.S;
        u.version = 0;
        u.corners = null;
        u.cornerState = "unavailable";
        u.X = null;
        u.Xold = false;
        u.cornerError = "";
        u.compute = whole => {
            u.W.xb = null;
            u.W.calcKey = "";
            u.W.basestate = "";
            const d = s.design, r = { v: null, err: null };
            u.R = r;
            u.version++;
            if (!d)
                return;
            if (u.X && u.X.kind !== d.kind)
                u.X = null;
            const report = p.collect(() => {
                try {
                    Object.assign(r, p.values(d));
                }
                catch (e) {
                    r.err = describeError(e);
                }
            });
            const v = r.v;
            if (v) {
                if (d.lib?.clock && v.ck !== d.lib.clock) {
                    d.lib = { ...d.lib, clock: v.ck };
                    u.say(v.N + " phases need an external clock. Selected " + v.ck + ".");
                }
                if (d.fixed)
                    d.own = p.fixed(d, r).own;
                const bad = p.badValues(v).filter(k => r.keys?.includes(k) || k === "wI" || k === "wzc");
                if (!s.pt || whole)
                    s.pt = { Vg: v.Vg1, Io: v.Io };
                const pt = s.pt;
                pt.Vg = Math.min(Math.max(pt.Vg, v.Vg1), v.Vg2);
                pt.Io = Math.min(Math.max(pt.Io, Math.min(v.Iom, v.Io)), v.Io);
                if (bad.length)
                    r.err = r.why ? p.explain(r.why, v, { Vg: v.Vg1, Io: v.Io }) :
                        "The recipe finds no value for " + bad.map(p.inText).slice(0, 3).join(", ");
                u.fill(d, r, pt);
                if (!r.err && r.op?.error)
                    r.opError = r.op.error;
            }
            r.warnings = report.warnings;
            u.exact();
        };
        u.fill = (d, r, pt) => {
            const v = r.v;
            if (!v)
                return r;
            function evaluate(bias, values) {
                try {
                    const evaluation = p.collect(() => p.build(d.kind, values, bias));
                    return Object.assign(evaluation.value, { warnings: evaluation.warnings });
                }
                catch (e) {
                    return { error: p.explain(describeError(e), values, bias) };
                }
            }
            r.lo = evaluate({ Vg: v.Vg1, Io: v.Io }, v);
            r.hi = evaluate({ Vg: v.Vg2, Io: v.Io }, v);
            r.op = pt ? evaluate(pt, v) : r.lo;
            r.w = p.view(r);
            return r;
        };
        u.look = (pt, mode) => {
            if (!s.pt)
                return;
            const next = { ...s.pt }, v = u.R.v;
            if (Number.isFinite(pt.Vg))
                next.Vg = pt.Vg;
            if (Number.isFinite(pt.Io))
                next.Io = pt.Io;
            if (v) {
                next.Vg = Math.min(Math.max(next.Vg, v.Vg1), v.Vg2);
                next.Io = Math.min(Math.max(next.Io, Math.min(v.Iom, v.Io)), v.Io);
            }
            if (next.Vg === s.pt.Vg && next.Io === s.pt.Io)
                return;
            if (mode !== "transaction")
                u.rememberBias(next, mode === "continuous");
            u.was = null;
            s.pt = next;
            u.compute();
            u.refresh();
        };
        u.limits = () => {
            const r = u.R;
            if (r.v?.ic)
                return p.limitsOf(r.v);
            const custom = s.design?.extra.limits;
            if (Studio.record(custom) && typeof custom.high === "number")
                return { ...custom, high: custom.high };
            return { high: 1.3 * Math.max(r.lo?.c?.Vc ?? 0, r.hi?.c?.Vc ?? 0) };
        };
        u.keyNow = () => s.design ? JSON.stringify([u.idOf(s.design), s.pt]) : "";
        u.ready = () => !!u.X && !u.Xold && !u.X.error && u.X.key === u.keyNow();
        let pointTimer = 0, sideTimer = 0, sideKey = "", sideSequence = 0;
        function invalidate() {
            clearTimeout(sideTimer);
            u.stop("side");
            sideSequence++;
            sideKey = "";
            u.corners = null;
            u.cornerState = "unavailable";
            u.cornerError = "";
        }
        function scheduleCorners(d, v) {
            const limits = u.limits(), key = JSON.stringify([u.idOf(d), limits]);
            // Bias changes can share the same range analysis. Limit changes cannot.
            if (key === sideKey && (u.cornerState === "complete" || u.cornerState === "pending"))
                return;
            invalidate();
            const seq = sideSequence;
            sideKey = key;
            u.cornerState = "pending";
            const job = { kind: d.kind, v, limits, Vgs: [...new Set([v.Vg1, v.Vg2])], Ios: [...new Set([Math.min(v.Iom, v.Io), v.Io])] };
            const accept = (r, state) => {
                if (seq !== sideSequence || sideKey !== key || !r)
                    return;
                u.corners = { map: r.map, rate: r.rate, dips: r.dips.slice() };
                u.cornerState = state;
                u.refresh(false, true);
            };
            sideTimer = window.setTimeout(async () => {
                try {
                    accept(await u.run("verify", job, "side", (_, part) => accept(part, "pending")), "complete");
                }
                catch (e) {
                    if (seq !== sideSequence)
                        return;
                    u.corners = null;
                    u.cornerState = "failed";
                    u.cornerError = describeError(e);
                    u.refresh(false, true);
                }
            }, 450);
        }
        u.exact = () => {
            clearTimeout(pointTimer);
            const d = s.design, r = u.R, v = r.v, version = u.version, bias = s.pt;
            const key = u.keyNow();
            u.Xold = true;
            if (!d || !v || !bias || !(r.lo?.c || r.hi?.c || r.op?.c)) {
                u.stop("quick");
                invalidate();
                u.X = d && v ? { error: r.op?.error ?? r.err ?? "No operating point", kind: d.kind, key } : null;
                u.Xold = false;
                return;
            }
            if (!r.op?.c) {
                u.stop("quick");
                u.X = { error: r.op?.error ?? "No operating point", kind: d.kind, key };
                u.Xold = false;
            }
            else {
                const job = { kind: d.kind, v, pt: { ...bias } };
                pointTimer = window.setTimeout(async () => {
                    let result;
                    try {
                        result = await u.run("point", job, "quick");
                    }
                    catch (e) {
                        if (describeError(e) === "replaced")
                            return;
                        result = { error: p.explain(describeError(e), v, job.pt) };
                    }
                    if (version !== u.version || key !== u.keyNow())
                        return;
                    u.X = { ...result, kind: job.kind, key };
                    u.Xold = false;
                    u.refresh(false, true);
                }, 60);
            }
            scheduleCorners(d, v);
        };
    }
    Studio.installAnalysis = installAnalysis;
})(Studio || (Studio = {}));
var Studio;
(function (Studio) {
    const parts = new Map();
    function loadCoils(data) {
        parts.clear();
        for (const s of data.series)
            for (const p of s.parts)
                parts.set(p.id, { s, p });
    }
    Studio.loadCoils = loadCoils;
    Studio.coilList = () => Array.from(parts.values());
    // Coilcraft, Current and Temperature Ratings, Eq. 4. Temperature is
    // explicitly supplied at the winding, independent of the WCA ambient.
    function coilData(a) {
        if (!Studio.record(a) || typeof a.id !== "string" || (a.basis !== "typ" && a.basis !== "max") ||
            typeof a.temp !== "number" || !Number.isFinite(a.temp))
            return;
        const row = parts.get(a.id);
        if (!row)
            return;
        const { s, p } = row;
        if (a.temp < s.ambientMin_C || a.temp > s.maxPart_C)
            return;
        const R25 = (a.basis === "typ" ? p.dcrTyp_mOhm : p.dcrMax_mOhm) * 1e-3;
        return { p, s, L: p.uH * 1e-6, R: R25 * (1 + 0.00385 * (a.temp - 25)),
            pk: p.isat10_A ?? p.isat20_A ?? p.isat30_A, drop: p.isat10_A ? 10 : p.isat20_A ? 20 : 30,
            rms: p.irms20_A ?? p.irmsRef_A, rise: p.irms20_A ? 20 : null };
    }
    Studio.coilData = coilData;
    // Numeric parameters remain authoritative. Changing a fitted value by hand
    // detaches only that part. Project import checks the part and both values.
    function matches(d, k, a) {
        const q = coilData(a);
        if (!q || !Studio.record(a) || Object.keys(a).length !== 3)
            return false;
        const near = (x, y) => typeof x === "number" && Math.abs(x - y) <= 1e-10 * y;
        const o = d.own;
        if (k === "Lf")
            return d.kind !== "flybuck" && o.two === true && near(o.Lf, q.L) && near(o.RLf, q.R);
        return k === "L" && !d.kind.startsWith("fly") && near(o.L, q.L) &&
            (o.Rwi === undefined ? near(o.RL, q.R) : o.RL === undefined && near(o.Rwi, q.R));
    }
    function syncCoils(d) {
        const c = d.extra?.coils;
        if (c === undefined)
            return true;
        let ok = Studio.record(c);
        if (Studio.record(c))
            for (const [k, a] of Object.entries(c)) {
                if (!matches(d, k, a)) {
                    delete c[k];
                    ok = false;
                }
            }
        if (!Studio.record(c) || !Object.keys(c).length)
            delete d.extra.coils;
        return ok;
    }
    Studio.syncCoils = syncCoils;
})(Studio || (Studio = {}));
// Contracts at the boundary with the existing switched-model and rendering modules.
var Studio;
(function (Studio) {
    function copy(v) { return JSON.parse(JSON.stringify(v)); }
    Studio.copy = copy;
    function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    Studio.hasOwn = hasOwn;
})(Studio || (Studio = {}));
// Periodic operating point checks for the same circuit as the AC trace.
// Keep observations separate from the solver. No fitted value is inferred from an import.
var StudioPop;
(function (StudioPop) {
    StudioPop.fmt = (a) => typeof a === "number" ? String(+a.toPrecision(8)) : a;
    function stats(t, y) {
        if (t.length < 2 || t.length !== y.length)
            throw Error("No complete interval.");
        let low = y[0], high = low, area = 0;
        for (let i = 1; i < t.length; i++) {
            const dt = t[i] - t[i - 1];
            if (dt < 0)
                throw Error("Time must increase through the capture.");
            low = Math.min(low, y[i]);
            high = Math.max(high, y[i]);
            area += dt * (y[i] + y[i - 1]) / 2;
        }
        const mean = area / (t[t.length - 1] - t[0]);
        if (!Number.isFinite(mean) || !Number.isFinite(high - low))
            throw Error("No finite time average.");
        return { mean, ripple: high - low };
    }
    function targets(s, w, pedestal) {
        const list = [], alt = s.Nph > 1;
        let group = "Bias";
        function number(id, label, unit, target, sample, min, max) {
            if (Number.isFinite(target))
                list.push({ id, label, unit, target, group, sample, min, max });
        }
        function choice(id, label, target, choices) {
            list.push({ id, label, target, unit: "state", choices, group });
        }
        const load = s.v.cpl || 0, ccm = s.e.ccm ?? s.conv.ccm;
        choice("pop", "Required POP", "Converged", ["Converged", "Failed"]);
        choice("load", "Load type", load === 0 ? "Resistor" : load === 1 ? "Power" : "Mixed", ["Resistor", "Current", "Power", "Mixed", "Other"]);
        if (load > 0 && load < 1)
            number("power", "Constant power share", "%", 100 * load, undefined, 0, 100);
        if (typeof ccm === "boolean")
            choice("mode", "Conduction", ccm ? "CCM" : "DCM", ["CCM", "DCM", "Skipping"]);
        number("vin", "Input", "V", s.pt.Vg, "vin_V", 0);
        const output = stats(w.t, w.vo).mean;
        number("vout", "Output magnitude", "V", output, "vout_V", 0);
        // A first-stage pickoff can leave the load below the selected voltage.
        // At bias the exported linearized load draws Vload/R.
        number("iout", "Load current", "A", output / s.conv.R, "iout_A", 0);
        number("fs", alt ? "Pulse clock" : "Per-phase rate", "kHz", 1e-3 / s.Ts, undefined, 0);
        number("duty", alt ? "Transfer duty · first pulse" : "Main switch duty", "%", s.D * 100, undefined, 0, 100);
        number("vc", pedestal ? "COMP estimate" : "VC mean", "V", stats(w.t, w.vc).mean + pedestal, pedestal ? "comp_V" : "vc_V");
        group = "Currents";
        const coils = w.coils?.length ? w.coils : [w.iL];
        coils.forEach((y, k) => {
            const name = ["flyback", "flyback2", "flybuck"].includes(s.kind) ? "Magnetizing" : coils.length > 1 ?
                (s.kind === "buck" ? "Phase " : "L") + (k + 1) : "Inductor";
            // Time order and physical driver order can differ on paired PWM controllers.
            const physical = s.kind === "buck" ? w.probes?.["iL" + (k + 1)]?.y : undefined;
            const { mean, ripple } = stats(w.t, physical ?? y), sample = "il" + (k + 1) + "_A";
            number("i" + (k + 1), name + " mean", "A", mean, sample);
            number("pp" + (k + 1), name + " ripple", "A pp", ripple, sample, 0);
        });
        group = "Control";
        number("ri", "Sense gain", "mV/A", s.v.Ri * 1000, undefined, 0);
        number("se", "Added ramp", "mV/us", s.v.Se / 1000);
        number("td", "Trip to switch off", "ns", s.v.td * 1e9, undefined, 0);
        return list;
    }
    StudioPop.targets = targets;
    const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
    const valid = (s) => numeric.test(s) && Number.isFinite(+s) && Math.abs(+s) <= 1e15;
    function check(f, raw, tolerance) {
        const v = raw.trim();
        if (!v)
            return { status: "unknown", text: "—" };
        if (f.choices)
            return !f.choices.includes(v) ? { status: "invalid", text: "Invalid" } :
                v === f.target ? { status: "near", text: "Same" } : { status: "far", text: "Differs" };
        if (!valid(v) || +v < (f.min ?? -Infinity) || +v > (f.max ?? Infinity) || f.id === "fs" && +v === 0)
            return { status: "invalid", text: "Invalid" };
        const goal = +f.target, delta = +v - goal, percent = goal === 0 ? null : 100 * delta / Math.abs(goal);
        const signed = (n) => n === 0 ? "0" : (n > 0 ? "+" : "−") + Number(Math.abs(n).toPrecision(3));
        const text = percent === null ? signed(delta) + " " + f.unit : signed(percent) + "%";
        return { status: Math.abs(delta) <= Math.abs(goal) * tolerance / 100 + 1e-12 ? "near" : "far", text };
    }
    StudioPop.check = check;
    // Tagged summaries: row order may change. Measurements are the only trusted inputs;
    // reference numbers and comparisons are always regenerated for the active model.
    const head = "parameter,unit,observed,studio,delta,status";
    StudioPop.tolerances = ["0.5", "1", "2", "5", "10"];
    function sheet(meta, fields, values, tolerance, model) {
        const rows = Object.entries(meta).map(([key, value]) => [key, "id", value, "", "", ""]);
        rows.push(["reference", "id", "", model, "", ""], ["tolerance", "%", "", String(tolerance), "", ""]);
        for (const f of fields) {
            const value = (values[f.id] || "").trim(), r = check(f, value, tolerance);
            if (r.status === "invalid")
                throw Error("Correct " + f.label + " first.");
            const delta = value && !f.choices ? StudioPop.fmt(+value - Number(f.target)) : "";
            rows.push([f.id, f.unit, value, StudioPop.fmt(f.target), delta, r.status]);
        }
        return head + "\r\n" + rows.map(r => r.join(",")).join("\r\n") + "\r\n";
    }
    StudioPop.sheet = sheet;
    const cells = (s, delimiter) => s.split(delimiter).map(v => v.trim().replace(/^"([^"]*)"$/, "$1").trim());
    function summary(text, meta, fields) {
        const lines = text.trim().split(/\r\n?|\n/), first = lines.shift() || "", delim = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
        if (cells(first, delim).join(",") !== head)
            throw Error("Choose the POP template and keep its six header columns.");
        const found = new Set(), out = {};
        let reference = "", tolerance = "";
        for (const line of lines) {
            if (!line.trim())
                continue;
            const row = cells(line, delim), [id = "", unit = "", raw = ""] = row;
            if (row.length !== 6 || found.has(id))
                throw Error("Duplicate field or wrong column count in the POP file.");
            found.add(id);
            if (Object.hasOwnProperty.call(meta, id)) {
                if (unit !== "id" || raw !== meta[id])
                    throw Error("Different " + id + ". Download the template for the active circuit.");
                continue;
            }
            if (id === "reference") {
                reference = row[3] || "";
                if (unit !== "id" || raw || !["V2", "nominal"].includes(reference))
                    throw Error("Invalid POP reference. Keep nominal or V2 in the studio column.");
                continue;
            }
            if (id === "tolerance") {
                tolerance = row[3] || "";
                if (unit !== "%" || raw || !StudioPop.tolerances.includes(tolerance))
                    throw Error("Invalid POP tolerance. Keep the saved percentage in the studio column.");
                continue;
            }
            const f = fields.find(q => q.id === id);
            if (!f || f.unit !== unit)
                throw Error("Unexpected POP field or unit. Use the matching template.");
            if (!raw)
                continue;
            const v = f.choices?.find(s => s.toLowerCase() === raw.toLowerCase()) || raw;
            if (check(f, v, 0).status === "invalid")
                throw Error("Check " + f.label + " in the observed column.");
            out[id] = v;
        }
        if (Object.keys(meta).some(k => !found.has(k)))
            throw Error("Missing circuit identity. Keep the template metadata.");
        if (!Object.keys(out).length)
            throw Error("No observations. Fill the observed column first.");
        if (!reference || !tolerance)
            throw Error("Missing POP reference or tolerance. Keep both rows in the saved check.");
        return { out, estimate: reference === "V2", tolerance };
    }
    StudioPop.summary = summary;
    function sampleNames(fields) {
        return Array.from(new Set(fields.flatMap(f => f.sample ? [f.sample] : [])));
    }
    StudioPop.sampleNames = sampleNames;
    // Time samples may be nonuniform and can share an edge timestamp.
    // Require explicit units and full periods, never infer these from an AC file.
    function capture(text, fields, periods, nph) {
        if (!Number.isInteger(periods) || periods < 1 || periods > 10000)
            throw Error("Enter 1 to 10,000 full periods.");
        const lines = text.trim().split(/\r\n?|\n/), first = lines.shift() || "", delim = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
        const names = cells(first, delim), validNames = sampleNames(fields);
        if (names.length < 2 || names[0] !== "time_s" || names.slice(1).some(q => !validNames.includes(q)) || new Set(names).size !== names.length)
            throw Error("Use time_s first, then one or more of the listed channels, once each.");
        const cols = names.map(() => []);
        for (const line of lines) {
            if (!line.trim())
                continue;
            const row = cells(line, delim);
            if (row.length !== names.length || !row.every(valid))
                throw Error("Check numeric samples and column count on line " + (cols[0].length + 2) + ".");
            row.forEach((v, k) => cols[k].push(+v));
        }
        const t = cols[0], span = t[t.length - 1] - t[0];
        if (t.length < 3 || !(span > 0))
            throw Error("Include at least three time samples over a full period.");
        const out = { fs: StudioPop.fmt(periods * nph / (span * 1000)) };
        for (const f of fields) {
            if (!f.sample)
                continue;
            const y = cols[names.indexOf(f.sample)];
            if (!y)
                continue;
            const r = stats(t, y);
            out[f.id] = StudioPop.fmt(f.id.startsWith("pp") ? r.ripple : r.mean);
        }
        for (const f of fields)
            if (check(f, out[f.id] || "", 0).status === "invalid")
                throw Error("Check the polarity, time scale or units for " + f.label + ".");
        return { out, points: t.length };
    }
    StudioPop.capture = capture;
    async function read(file) {
        if (file.size > 4_000_000)
            throw Error("Use a file smaller than 4 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
        return new TextDecoder(encoding).decode(bytes);
    }
    StudioPop.read = read;
})(StudioPop || (StudioPop = {}));
// Only allow project fields used by the model. Preserve the distinction between
// legacy imports with user-reviewed substitutions and complete version-2 projects.
var Studio;
(function (Studio) {
    const labels = { pre: "Prescaler", rect: "Rectifiers", amp: "Error amplifier", side: "Current sensing",
        fb: "Feedback", mode: "Conduction", two: "Second filter stage", doubler: "Current doubler", mst: "MASTER pin of the clock generator",
        Tmax: "Hottest surroundings", clock: "Clock", lib: "Chips", bank: "Output capacitor", limits: "Controller limits", temp: "Worst-case temperature" };
    const filterKeys = ["Pmax", "dVg", "Cg", "Rcg", "Ibus", "Lg", "RLg", "Lbus", "Cdg", "Rdg"];
    const positive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
    const choice = (q, list) => typeof q === "string" && list.includes(q);
    const settings = {
        mode: q => choice(q, ["up", "down", "line"]), edge: q => choice(q, ["late", "clock"]), rate: positive, lim: positive, dVg: positive
    };
    function parseChips(q) {
        if (!Studio.record(q))
            return null;
        const { controller, driver, fet } = q;
        return typeof controller === "string" && typeof driver === "string" && typeof fet === "string" ?
            { controller, driver, fet } : null;
    }
    function validPair(q) {
        return Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) && q[0] > 0 && q[0] <= 1 && q[1] >= 1 && q[1] < 1e3;
    }
    function validCount(q) {
        return Array.isArray(q) && q.length === 2 && q.every(t => Number.isSafeInteger(t) && t > 0) && q[0] <= q[1];
    }
    function asNames(q) { return Array.isArray(q) && q.every(k => typeof k === "string"); }
    function readInputs(x, U, P) {
        if (!Studio.record(x) || typeof x.kind !== "string" || !Studio.hasOwn(P.KIND, x.kind))
            return { fail: "Choose a Converter Studio project with a recognized topology." };
        if (x.format != null && x.format !== U.FORMAT)
            return { fail: "Unsupported design format. This release reads format 1 inputs and format 2 projects." };
        const d = U.fresh(x.kind), bad = [];
        const symbol = (k) => Studio.hasOwn(P.SYM, k) ? P.SYM[k] : undefined;
        const display = (k, v) => v === undefined ? "–" : typeof v === "number" ?
            P.show(v, symbol(k)?.[1] ?? "") : (JSON.stringify(v) ?? "").slice(0, 60);
        const issue = (k, v, why, fallback = "nothing") => {
            const field = Studio.hasOwn(labels, k) ? labels[k] : symbol(k)?.[2] ?? "“" + k.slice(0, 40) + "”";
            bad.push([field, display(k, v), why, fallback]);
        };
        function group(parent, k) {
            const q = parent[k];
            if (q == null)
                return {};
            if (Studio.record(q))
                return q;
            issue(k, q, "Expected a group of settings.");
            return {};
        }
        const invalidNumber = (k, n) => typeof n !== "number" || !Number.isFinite(n) ? "Expected a finite number." : P.refuse(k, n);
        const recipe = "the recipe";
        if (x.lib != null) {
            const lib = parseChips(x.lib);
            if (lib && P.chipsOf(lib, x.kind)) {
                d.lib = lib;
                if (Studio.record(x.lib) && x.lib.clock != null) {
                    const c = x.lib.clock;
                    if (typeof c === "string" && P.clocksOf(lib.controller, 1).some(q => q[0] === c))
                        lib.clock = c;
                    else
                        issue("clock", c, "Unknown clock.", "default clock");
                }
            }
            else
                issue("lib", x.lib, "Parts missing or incompatible with this converter.", "generic parts");
        }
        if (x.bank != null) {
            if (typeof x.bank === "string" && P.bankOf({ kind: x.kind, bank: x.bank }))
                d.bank = x.bank;
            else
                issue("bank", x.bank, "Unknown capacitor selection.", "equivalent bank");
        }
        for (const k of Object.keys(x))
            if (!["app", "format", "name", "kind", "spec", "own", "extra", "parts", "lib", "bank", "fixed"].includes(k))
                issue(k, x[k], "Unknown design field.");
        if (x.name != null) {
            if (typeof x.name !== "string" || !x.name.trim())
                issue("name", x.name, "Expected a design name.", d.name);
            else {
                d.name = x.name.slice(0, 80);
                if (x.name.length > 80)
                    issue("name", x.name, "Name exceeds 80 characters.", "first 80 characters");
            }
        }
        const spec = group(x, "spec"), own = group(x, "own"), extra = group(x, "extra");
        for (const [k, v] of Object.entries(spec)) {
            const required = P.SPEC.includes(k), why = required ? invalidNumber(k, v) : "Unknown requirement.";
            if (why)
                issue(k, v, why, required ? display(k, d.spec[k]) : "nothing");
            else if (typeof v === "number")
                d.spec[k] = v;
        }
        for (const k of P.SPEC)
            if (!Studio.hasOwn(spec, k))
                issue(k, undefined, "Missing requirement.", display(k, d.spec[k]));
        for (const [k, v] of Object.entries(own)) {
            if (v === null || ["Rosc2", "Rslp2"].includes(k))
                continue;
            const why = Studio.hasOwn(P.CHOICES, k) ? (P.choicesOf(d.kind, k).includes(v) ? null : "Unavailable choice.") :
                Studio.hasOwn(P.SYM, k) ? invalidNumber(k, v) : "Unknown parameter.";
            if (why)
                issue(k, v, why, recipe);
            else
                d.own[k] = v;
        }
        const held = x.fixed;
        if (held != null) {
            if (Studio.record(held) && asNames(held.mine) && asNames(held.filter)) {
                d.fixed = { mine: held.mine.slice(), filter: held.filter.slice() };
                // Recompute bank equivalents and fitted targets from the saved hardware
                // and manual inputs, including for the comparison baseline.
                P.trimHeldDerived(d);
            }
            else
                issue("fixed", held, "Invalid list of held values.");
        }
        for (const [k, v] of Object.entries(extra)) {
            if (k === "coils")
                d.extra.coils = Studio.copy(v);
            else if (k === "psa") {
                if (Studio.validStress(v))
                    d.extra.psa = Studio.copy(v);
                else
                    issue(k, v, "Invalid stress settings.", "design defaults");
            }
            else if (k === "wca") {
                if (Studio.validProfile(v, P.SYM))
                    d.extra.wca = Studio.copy(v);
                else
                    issue(k, v, "Invalid resistor, temperature or EOL settings.", "design defaults");
            }
            else if (k === "impedance") {
                const z = U.readImpedance(v);
                if (z)
                    d.extra.impedance = z;
                else
                    issue(k, v, "Invalid impedance settings.", "design defaults");
            }
            else if (k === "temp") {
                if (choice(v, ["cold", "hot"]))
                    d.extra.temp = v;
                else if (v !== null)
                    issue(k, v, "Invalid temperature selection.", "worst for each part");
            }
            else if (k === "limits") {
                if (Studio.record(v) && positive(v.high) && (v.peak == null || positive(v.peak)) && (v.count == null || validCount(v.count)))
                    d.extra.limits = { high: v.high, peak: v.peak, count: v.count, name: typeof v.name === "string" ? v.name.slice(0, 40) : undefined };
                else
                    issue(k, v, "Invalid current-limit settings.", "default limits");
            }
            else if (!["filter", "spreads", "step"].includes(k))
                issue(k, v, "Unknown setting.");
        }
        for (const [k, v] of Object.entries(group(extra, "filter"))) {
            const why = filterKeys.includes(k) ? invalidNumber(k, v) : "Unknown input-filter setting.";
            if (why)
                issue(k, v, why, recipe);
            else
                (d.extra.filter ??= {})[k] = v;
        }
        for (const [k, v] of Object.entries(group(extra, "spreads"))) {
            if ((Studio.hasOwn(P.SYM, k) || k === "kr") && Array.isArray(v) && v.length === 2 && v.every(validPair))
                (d.extra.spreads ??= {})[k] = Studio.copy(v);
            else
                issue(k, v, "Expected two tolerance intervals containing 1.", "default tolerances");
        }
        for (const [k, v] of Object.entries(group(extra, "step"))) {
            if (Studio.hasOwn(settings, k) && settings[k](v))
                (d.extra.step ??= {})[k] = v;
            else
                issue(k, v, "Invalid load-step setting.", "default value");
        }
        for (const [k, v] of Object.entries(group(x, "parts"))) {
            if (v === null)
                continue;
            if (!Studio.hasOwn(U.SLOTS, k))
                issue(k, v, "Unknown component slot.");
            else if (typeof v !== "string")
                issue(k, v, "Part numbers must be text.");
            else {
                d.parts[k] = v.slice(0, 80);
                if (v.length > 80)
                    issue(k, v, "Part number exceeds 80 characters.", "first 80 characters");
            }
        }
        // A fitted clock or part range can depend on other settings. Re-evaluate the
        // complete design after each removal so a single failure cannot mask the next.
        const fit = () => { try {
            return P.values(d).v;
        }
        catch {
            return null;
        } };
        if (d.lib?.clock) {
            const n = fit()?.N;
            if (n) {
                const clock = P.clockIn(d.lib, n);
                if (clock !== d.lib.clock) {
                    issue("clock", d.lib.clock, n + " phases require another clock.", clock);
                    delete d.lib.clock;
                }
            }
        }
        while (d.lib && Object.keys(d.own).length) {
            const v = fit();
            if (!v)
                break;
            let removed = false;
            for (const [k, val] of Object.entries(d.own)) {
                if (typeof val !== "number")
                    continue;
                const why = P.outside(k, val, v);
                if (!why)
                    continue;
                issue(k, val, why, recipe);
                delete d.own[k];
                U.trackManual(d, []);
                removed = true;
                break;
            }
            if (!removed)
                break;
        }
        if (!Studio.syncCoils(d))
            issue("coils", extra.coils, "Unknown inductor or inconsistent L/DCR.", "numeric values");
        return { design: d, bad };
    }
    function designReader(u, p) {
        return (x) => {
            try {
                return readInputs(x, u, p);
            }
            catch {
                return { fail: "The design values could not be read. The current design is unchanged." };
            }
        };
    }
    Studio.designReader = designReader;
})(Studio || (Studio = {}));
var Studio;
(function (Studio) {
    function currentView(u) {
        const w = u.W;
        return Studio.view({ page: u.S.page, part: w.part, eq: w.eq, tab: w.tab, scopeBack: w.scopeBack, channels: w.channels, cut: w.cut, compare: w.compare,
            depth: u.S.depth, sim: u.simExport, level: u.simLevel });
    }
    Studio.currentView = currentView;
    function installEditor(u, p) {
        const s = u.S, w = u.W;
        u.past = [];
        u.future = [];
        let tag = null, stamp = 0;
        const entry = (design) => ({
            design, baseline: w.base, pt: s.pt && { ...s.pt }, view: currentView(u)
        });
        function remember(t) {
            u.past.push(t);
            if (u.past.length > 200)
                u.past.shift();
        }
        u.idOf = d => [d.kind, d.spec, d.own, d.lib || 0, d.bank || 0, ...(d.extra?.coils ? [d.extra.coils] : [])];
        u.resumeDesign = d => {
            while (d?.unit?.back && Studio.record(d.unit.back))
                d = d.unit.back;
            return d;
        };
        u.fresh = (kind, spec, own, name, lib, bank) => {
            const def = p.KIND[kind];
            if (!def)
                throw Error("Unknown converter topology.");
            return { app: "Converter Studio", format: u.FORMAT, name: name || def.name, kind, spec: { ...def.spec, ...spec },
                own: { ...own }, extra: {}, parts: Object.fromEntries(Object.keys(u.SLOTS).map(k => [k, null])),
                ...(lib ? { lib: { ...lib } } : {}), ...(bank ? { bank } : {}) };
        };
        u.example = ex => {
            const d = u.fresh(ex.kind, ex.spec, ex.own, ex.name);
            if (ex.spreads)
                d.extra.spreads = Studio.copy(ex.spreads);
            return d;
        };
        u.restoreView = opts => {
            const v = Studio.view(opts);
            u.simExport = v.sim;
            u.simLevel = v.level;
            Object.assign(w, { cut: v.cut, part: v.part, topic: v.part, eq: v.eq, compare: v.compare, tab: v.tab, scopeBack: v.scopeBack, channels: v.channels, pin: null, label: "", returnTo: null });
            if (opts)
                u.setDepth(v.depth);
        };
        u.open = (d, page, pt, opts) => {
            const next = Object.assign(u.fresh(d.kind), Studio.copy(d));
            // A successful open begins a new project history. File validation
            // occurs before this point, so rejected imports leave Undo intact.
            tag = null;
            u.past.length = 0;
            u.future.length = 0;
            // Detach the preceding run even when opening another file of the same topology.
            u.stop("long");
            s.worst = undefined;
            u.stop("e8-check");
            Reflect.deleteProperty(s, "endpoints");
            u.startWorkspace(next);
            s.design = next;
            u.restoreView(opts);
            if (opts?.base)
                u.checkWorkspace(opts.base);
            s.pt = pt && Studio.isBias(pt) ? { Vg: pt.Vg, Io: pt.Io } : null;
            u.was = null;
            u.X = null;
            u.compute(!s.pt);
            u.go(page || "workbench");
            u.keep("design", u.resumeDesign(next));
        };
        u.change = (mutate, key, light) => {
            const d = s.design;
            if (!d)
                return;
            const now = Date.now(), old = JSON.stringify(d), hadParts = !!d.lib;
            mutate(d);
            Studio.syncCoils(d);
            if (old === JSON.stringify(d))
                return;
            if (!key || key !== tag || now - stamp > 1500) {
                if (!light && u.X && !u.Xold && !u.X.error)
                    u.was = { Q: u.R.op?.c?.Qp ?? null, ...u.X };
                remember(entry(old));
            }
            if (!!d.lib !== hadParts)
                u.simLevel = "auto";
            tag = key || null;
            stamp = now;
            u.future.length = 0;
            if (!light)
                u.compute();
            u.refresh();
        };
        u.rememberBias = (next, continuous) => {
            if (!s.pt || !s.design)
                return;
            const key = continuous ? "bias:" + (next.Io !== s.pt.Io ? "load" : "line") : null;
            if (!key || tag !== key || Date.now() - stamp > 1500)
                remember({ ...entry(JSON.stringify(s.design)), bias: true });
            tag = key;
            stamp = Date.now();
            u.future.length = 0;
        };
        if (typeof document !== "undefined")
            document.addEventListener("change", () => { if (tag?.startsWith("bias:"))
                tag = null; });
        u.historyLabel = back => {
            const action = back ? "Undo" : "Redo", stack = back ? u.past : u.future, target = stack[stack.length - 1];
            if (!target)
                return action;
            const a = back ? target.pt : s.pt, b = back ? s.pt : target.pt;
            if (!target.bias || !a || !b)
                return action + " design edit";
            const details = [];
            if (a.Vg !== b.Vg)
                details.push("input " + p.show(a.Vg, "V", 5) + " → " + p.show(b.Vg, "V", 5));
            if (a.Io !== b.Io)
                details.push("load " + p.show(a.Io, "A", 5) + " → " + p.show(b.Io, "A", 5));
            return action + " " + (details.join(", ") || "operating point");
        };
        u.undo = back => {
            const label = u.historyLabel(back);
            const take = back ? u.past : u.future, put = back ? u.future : u.past;
            const former = take.pop();
            if (!former)
                return;
            put.push({ ...entry(JSON.stringify(s.design)), bias: !!former.bias });
            s.pt = former.pt && { ...former.pt };
            // A line or load change must not close the active measurement,
            // replace the chosen injection or reset a newly captured baseline.
            if (!former.bias) {
                s.design = JSON.parse(former.design);
                u.checkWorkspace(former.baseline);
                u.restoreView(former.view);
            }
            tag = null;
            u.was = null;
            u.compute();
            if (s.page === "choose")
                u.go(former.view.page);
            else
                u.refresh(!former.bias);
            u.say(label);
        };
        u.trackManual = (d, keys, section = "mine") => {
            if (!d.fixed)
                return;
            const src = section === "filter" ? d.extra.filter ?? {} : d.own;
            const manual = new Set(d.fixed[section].filter(k => Studio.hasOwn(src, k)));
            for (const k of keys)
                if (Studio.hasOwn(src, k))
                    manual.add(k);
            d.fixed[section] = [...manual];
        };
        u.anew = (d, k) => { if (!d.fixed)
            for (const part of p.MADE[k] ?? [])
                delete d.own[part]; };
        u.set = (k, val, live) => u.change(d => {
            // A winding has one physical resistance even when it doubles as the sensor.
            if (k === "side") {
                const winding = u.R.v?.side === "winding", next = val === "winding";
                if (winding !== next) {
                    const from = winding ? "Rwi" : "RL", to = next ? "Rwi" : "RL", value = d.own[from] ?? d.own[to];
                    if (typeof value === "number" && (value > 0 || !next))
                        d.own[to] = value;
                    else
                        delete d.own[to]; // A zero-ohm winding cannot serve as a sensor.
                    delete d.own[from];
                    if (d.fixed?.mine.includes(from))
                        d.fixed.mine = [...new Set(d.fixed.mine.map(x => x === from ? to : x))];
                }
            }
            if (k === "RL" || k === "Rwi")
                delete d.own[k === "RL" ? "Rwi" : "RL"];
            if (val == null)
                delete d.own[k];
            else
                d.own[k] = val;
            u.trackManual(d, [k]);
            u.anew(d, k);
        }, live ? "own:" + k : null);
        u.fix = () => {
            const d = s.design;
            if (!d || !u.R.v)
                return;
            const fixed = p.fixed(d, u.R), filter = p.filterOf(d.kind, u.R, d.extra.filter ?? {});
            const keys = filter ? Object.keys(filter.auto) : [];
            const valid = filter && keys.every(k => Number.isFinite(filter.v[k]));
            u.change(n => {
                n.fixed ??= { mine: Object.keys(n.own), filter: Object.keys(n.extra.filter ?? {}) };
                n.own = fixed.own;
                if (filter && valid)
                    n.extra.filter = Object.fromEntries(keys.map(k => [k, filter.v[k]]));
            });
            u.say(valid ? "Values fixed, including the input filter." : "Design values fixed. The input filter needs a valid operating point.");
        };
        u.unfix = () => {
            u.change(d => {
                if (!d.fixed)
                    return;
                for (const k of Object.keys(d.own))
                    if (!d.fixed.mine.includes(k))
                        delete d.own[k];
                const f = d.extra.filter;
                if (f) {
                    for (const k of Object.keys(f))
                        if (!d.fixed.filter.includes(k))
                            delete f[k];
                    if (!Object.keys(f).length)
                        delete d.extra.filter;
                }
                delete d.fixed;
            });
            u.say("Automatic sizing restored. Your manual values are unchanged.");
        };
        // Compare the two independent designs at the same bias. A late worker must
        // match both the baseline generation and the current edit before it may paint.
        const comparisonKey = () => w.epoch + JSON.stringify(s.pt) + "|" + u.version;
        u.comparePoint = () => {
            const b = w.bv, pt = s.pt, base = w.base, d = s.design;
            if (!u.R.v || !d || !pt || !base || !b || !u.ready()) {
                w.xb = null;
                w.calcKey = "";
                w.basestate = "";
                return;
            }
            const key = comparisonKey();
            if (key === w.calcKey)
                return;
            w.calcKey = key;
            w.xb = null;
            w.basestate = "";
            if (pt.Vg < b.Vg1 || pt.Vg > b.Vg2 || pt.Io < Math.min(b.Iom, b.Io) || pt.Io > b.Io) {
                w.basestate = "Bias outside baseline range";
                return;
            }
            if (JSON.stringify(u.idOf(base)) === JSON.stringify(u.idOf(d))) {
                w.xb = u.X;
                return;
            }
            const cache = w.epoch + ":" + JSON.stringify(pt);
            if (w.cache?.id === cache) {
                w.xb = w.cache.x;
                return;
            }
            w.basestate = "Computing baseline";
            u.run("point", { kind: base.kind, v: b, pt: { ...pt } }, "wsBaseline").then(x => {
                if (w.calcKey !== key || !u.ready() || key !== comparisonKey())
                    return;
                if (x.error)
                    throw Error(x.error);
                w.xb = x;
                w.cache = { id: cache, x };
                w.basestate = "";
                w.redraw?.();
            }).catch(() => {
                if (w.calcKey === key) {
                    w.basestate = "Baseline unavailable here";
                    w.redraw?.();
                }
            });
        };
    }
    Studio.installEditor = installEditor;
})(Studio || (Studio = {}));
var Studio;
(function (Studio) {
    const prefix = "converter-studio-layout-preview:";
    const maxBytes = 8 * 1024 * 1024;
    const lowLine = "Legacy inputs opened at low line and full load. Verify the operating point before comparison.";
    function installFiles(u, p) {
        const h = u.h, B = u.wbButton, s = u.S, w = u.W;
        let last = "", warned = false, request = 0;
        u.keep = (key, x) => {
            try {
                localStorage.setItem(prefix + key, JSON.stringify(x));
                return true;
            }
            catch {
                return false;
            }
        };
        u.kept = k => {
            try {
                const t = localStorage.getItem(prefix + k);
                return t ? JSON.parse(t) : null;
            }
            catch {
                return null;
            }
        };
        function message(label, detail) {
            const d = u.dialog(label, h("p", { text: detail }), B("Close", () => d.close(), ".btn.main"));
            return false;
        }
        const validate = () => {
            const invalid = Array.from(document.querySelectorAll('input[aria-invalid="true"]')).find(q => q.getClientRects().length);
            if (!invalid)
                return true;
            invalid.focus();
            u.say("Download paused. Fix the highlighted entry or press Escape to keep the previous value.");
            return false;
        };
        function download(name, text, type = "text/plain") {
            if (!validate())
                return;
            const a = document.createElement("a");
            a.download = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-");
            try {
                const url = URL.createObjectURL(new Blob([text], { type }));
                a.href = url;
                document.body.append(a);
                try {
                    a.click();
                }
                finally {
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                }
            }
            catch {
                message("Download unavailable", "Your browser could not start the download. Check local file permissions.");
            }
        }
        u.save = download;
        u.projectRevision = () => s.design ? Studio.revision(s.design, s.pt) : "";
        u.snapshotProject = () => {
            if (!s.design)
                throw Error("Select a design first.");
            return Studio.capture(s.design, w.base ?? s.design, s.pt, u.R?.v, Studio.currentView(u));
        };
        u.saveProject = () => {
            if (!s.design || !validate())
                return;
            const data = u.snapshotProject(), file = data.design.name.trim() || "Project";
            u.save(file + ".studio.json", JSON.stringify(data, null, 2), "application/json");
        };
        function storageStatus(working) {
            const badge = document.getElementById("cs-save");
            if (badge) {
                badge.classList.toggle("cs-unavailable", !working);
                badge.title = working ? "Save project file  ·  Ctrl+S" : "Local recovery unavailable. Use Save to keep a project file.";
            }
            if (!working && !warned) {
                warned = true;
                u.say("Browser recovery is unavailable. Use Save to keep a project file.");
            }
        }
        u.persistProject = () => {
            if (!s.design || s.design.unit || !w.base || s.page === "choose")
                return;
            const project = u.snapshotProject(), text = JSON.stringify(project);
            if (text === last)
                return;
            // Keep one prior validated snapshot on a design or bias change. A write to
            // the primary slot must still be tried when the backup would exceed quota.
            const old = last ? JSON.parse(last) : null;
            const ok = u.keep("project2", project);
            if (ok) {
                if (old && old.revision !== project.revision)
                    u.keep("project2-previous", old);
                last = text;
            }
            storageStatus(ok);
        };
        u.saveWorkspace = u.persistProject;
        u.readDesign = Studio.designReader(u, p);
        u.loadProject = (data, silent = false) => {
            const r = Studio.decode(data, u.readDesign);
            if (r.fail !== undefined)
                return silent ? false : message("Project could not be opened", r.fail);
            const before = r.at;
            u.open(r.current, r.view.page, before, { ...r.view, base: r.baseline });
            const point = s.pt;
            if (before && (!point || before.Vg !== point.Vg || before.Io !== point.Io))
                u.say("Saved bias outside design limits. Check the displayed operating point.");
            else if (r.warn)
                u.say(r.warn);
            else if (!silent)
                u.say("Opened " + r.current.name + "  ·  " + u.projectRevision());
            return true;
        };
        u.load = x => {
            if (Studio.record(x) && x.format === 2)
                return u.loadProject(x);
            const r = u.readDesign(x);
            if ("fail" in r)
                return message("This file cannot be opened", r.fail);
            function openLegacy(d) { u.open(d, "workbench"); u.say(lowLine); }
            if (!r.bad.length) {
                openLegacy(r.design);
                return true;
            }
            const dlg = u.dialog("Review imported values", h("p", "The following legacy inputs need changes. Review the proposed values before opening the file."), h("div.scroll", h("table.facts", h("thead", h("tr", ["Setting", "File value", "Problem", "Replacement"].map(t => h("th.t", { text: t })))), h("tbody", r.bad.map(row => h("tr", row.map(t => h("td.t", { text: t }))))))), h("div.row", B("Cancel", () => dlg.close(), ".btn.main"), B("Open with replacements", () => { dlg.close(); openLegacy(r.design); }, ".btn")));
            return false;
        };
        u.openFile = () => {
            const picker = document.createElement("input");
            picker.type = "file";
            picker.accept = ".json,.cstudio,application/json";
            picker.hidden = true;
            picker.addEventListener("cancel", () => picker.remove());
            picker.onchange = async () => {
                const f = picker.files?.[0];
                picker.remove();
                if (!f)
                    return;
                const token = ++request;
                if (f.size > maxBytes) {
                    message("Project too large", "Choose a project smaller than 8 MiB.");
                    return;
                }
                let x;
                try {
                    x = JSON.parse(await f.text());
                }
                catch {
                    if (token === request)
                        message("Unreadable project", "Choose a valid .studio.json or .cstudio file. Your open design is unchanged.");
                    return;
                }
                if (token === request)
                    u.load(x);
            };
            document.body.append(picker);
            picker.click();
        };
        u.startProject = () => {
            const saved = u.kept("project2");
            if (saved && u.loadProject(saved, true))
                return;
            const backup = u.kept("project2-previous");
            if (backup && u.loadProject(backup, true)) {
                u.say("Recovered the previous working copy. Check the bias and latest changes.");
                return;
            }
            const old = u.kept("design"), prior = u.kept("ws1");
            if (Studio.record(old)) {
                const legacy = u.readDesign(u.resumeDesign(old));
                if ("design" in legacy && !legacy.bad.length) {
                    const options = Studio.record(prior) && prior.design === JSON.stringify(old) ? prior : null;
                    const b = options ? u.readDesign(options.base) : null;
                    const prefs = b && "design" in b && !b.bad.length && b.design.kind === legacy.design.kind ?
                        { ...Studio.view(options), base: b.design } : undefined;
                    u.open(legacy.design, "workbench", options && Studio.isBias(options.pt) ? options.pt : null, prefs);
                    u.say("Restored legacy data. Check the input voltage and load.");
                    return;
                }
            }
            u.startBuck();
            if (saved || old)
                u.say("Stored project could not be restored. Showing the starter buck.");
        };
        let timer = 0;
        const remember = () => {
            clearTimeout(timer);
            timer = window.setTimeout(u.persistProject, 80);
        };
        document.addEventListener("change", remember);
        document.addEventListener("click", e => {
            if (e.target instanceof Element && e.target.closest(".wb-dockbar,.wb-tabs,.depth,.wb-zoom"))
                remember();
        });
        window.addEventListener("pagehide", u.persistProject);
        document.addEventListener("keydown", e => {
            if (document.querySelector("dialog[open]"))
                return;
            if (e.key === "Escape" && w.zoom === "circuit") {
                w.toggleZoom?.("circuit");
                return;
            }
            if (!(e.ctrlKey || e.metaKey) || e.altKey)
                return;
            const k = e.key.toLowerCase();
            if (k !== "o" && k !== "s")
                return;
            e.preventDefault();
            if (e.repeat)
                return;
            const el = document.activeElement;
            if (el instanceof HTMLInputElement)
                el.blur();
            if (k === "o")
                u.openFile();
            else
                u.saveProject();
        });
    }
    Studio.installFiles = installFiles;
})(Studio || (Studio = {}));
// The passive screen is shared by the editor, report and CSV. All values use SI units.
// Reference workbook: ISL73847x Main G14, G24, G30 and COUT Network Design BC29, BC32, BC35.
var StudioImpedance;
(function (StudioImpedance) {
    const tau = 2 * Math.PI;
    function positive(x) {
        return typeof x === "number" && Number.isFinite(x) && x > 0;
    }
    StudioImpedance.positive = positive;
    function valid(k, x) {
        if (k === "method")
            return x === "one" || x === "pp" || x === "reserve";
        if (k === "bulk" || k === "sheet")
            return typeof x === "boolean";
        if (k === "at")
            return x === "first" || x === "load";
        if (typeof x !== "number" || !Number.isFinite(x))
            return false;
        switch (k) {
            case "n": return Number.isInteger(x) && x >= 0 && x <= 1e6;
            case "lo":
            case "hi": return x >= 1e-4 && x <= 1e10;
            case "tr": return x >= 3.5e-11 && x <= 3500;
            case "pct": return x > 0 && x <= 200;
            case "r":
            case "l": return x >= 0 && x <= 1e6;
            case "dv":
            case "di":
            case "c": return x >= 1e-15 && x <= 1e9;
            default: return false;
        }
    }
    StudioImpedance.valid = valid;
    function record(x) {
        return typeof x === "object" && x !== null && !Array.isArray(x);
    }
    function trialGroup(x) {
        return record(x) && Object.keys(x).length === 5 &&
            ["n", "c", "r", "l", "at"].every(k => Object.prototype.hasOwnProperty.call(x, k) && valid(k, x[k]));
    }
    function readOptions(obj) {
        if (!record(obj))
            return null;
        const result = {};
        for (const [key, value] of Object.entries(obj)) {
            if (key === "extra") {
                if (!Array.isArray(value) || value.length > 3)
                    return null;
                result.extra = [];
                for (const group of value) {
                    if (!trialGroup(group))
                        return null;
                    result.extra.push({ ...group });
                }
            }
            else if (!valid(key, value))
                return null;
            else if (key === "method" && (value === "one" || value === "pp" || value === "reserve")) {
                result.method = value;
            }
            else if ((key === "sheet" || key === "bulk") && typeof value === "boolean") {
                result[key] = value;
            }
            else if ((key === "lo" || key === "hi" || key === "tr" || key === "pct" ||
                key === "dv" || key === "di") && typeof value === "number") {
                result[key] = value;
            }
            else
                return null;
        }
        return result;
    }
    StudioImpedance.readOptions = readOptions;
    const exceeds = (value, limit) => value > limit * (1 + 1e-9);
    function limits(v, X, o = {}) {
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
    StudioImpedance.limits = limits;
    function shunt(y, series) {
        // At an exact series resonance the LC branch shorts this port. Inverting
        // a zero impedance would turn a notch into an apparent infinite peak.
        return series.abs() === 0 ? series : y.add(series.inv()).inv();
    }
    function ports(s, y1, y2, link) {
        const z1 = y1.inv();
        if (!link)
            return [z1, z1];
        const z2 = y2.inv(), zl = s.mul(link.l).add(link.r);
        // Drive one port with current while the converter and external load are disconnected.
        return [shunt(y2, z1.add(zl)), shunt(y1, z2.add(zl))];
    }
    function network(P, v, kind, opts) {
        const q = P.caps(v), bank = P.bank(q.C, q.Rc, q.Lesl), two = !!v.two;
        const [cd, rd] = P.dampOf(kind === "clamp");
        const rows = bank.map((g, i) => ({
            name: i ? "Ceramic" : v.bank ? "Bulk" : two ? "First bank" : "Output bank",
            n: i ? v.ncer ?? 1 : v.nC || 1, g, side: 1, col: i ? "purple" : "gray"
        }));
        let link = null;
        if (two) {
            if (!positive(v.Lf) || v.RLf == null || !Number.isFinite(v.RLf) || v.RLf < 0)
                throw Error("Check Lf and its winding resistance.");
            const c = v[cd], r = v[rd];
            if (v.Cf == null || v.Rcf == null || c == null || r == null)
                throw Error("Check the filter capacitor and its damping branch.");
            P.bank([v.Cf, c], [v.Rcf, r]);
            link = { l: v.Lf, r: v.RLf };
            rows.push({ name: "Filter capacitor", n: 1, g: [v.Cf, v.Rcf, 0], side: 2, col: "amber" }, { name: "RC damping", n: 1, g: [c, r, 0], side: 2, col: "black" });
        }
        const count = rows.length;
        for (const [j, g] of (opts.extra ?? []).entries()) {
            if (g.n === 0)
                continue;
            rows.push({ name: "Trial " + (j + 1), n: g.n, g: [g.n * g.c, g.r / g.n, g.l / g.n],
                side: two && g.at === "load" ? 2 : 1, col: "trial" + j, trial: true });
        }
        const trial = count !== rows.length;
        function get(f, all = false) {
            const s = P.jw(f), w = tau * f, list = [];
            let y1 = P.cx(0), y2 = P.cx(0), sum = 0, fitted;
            for (const [i, row] of rows.entries()) {
                const [c, r, l] = row.g, y = P.Ybank([row.g], s);
                if (row.side === 1)
                    y1 = y1.add(y);
                else
                    y2 = y2.add(y);
                if (all)
                    list.push(1 / y.abs());
                // The workbook comparison adds magnitudes and ignores the ESL shunt.
                // It never supplies the screened impedance or a design decision.
                if (opts.sheet && !two)
                    sum += 1 / Math.hypot(r, w * l - 1 / (w * c));
                if (i === count - 1)
                    fitted = ports(s, y1, y2, link);
            }
            if (!fitted)
                throw Error("The output network needs a fitted capacitor bank.");
            const [total, up] = trial ? ports(s, y1, y2, link) : fitted;
            return { total: total.abs(), up: up.abs(), fitted: fitted[0].abs(), pre: fitted[1].abs(),
                legacy: sum > 0 ? 1 / sum : null, phase: total.arg() * 180 / Math.PI, list };
        }
        return { rows, get, trial, cd, rd };
    }
    StudioImpedance.network = network;
    function order(frequencies, lo, hi) {
        const inRange = (f) => typeof f === "number" && f >= lo && f <= hi;
        return [...new Set(frequencies.filter(inRange))].sort((a, b) => a - b);
    }
    // Endpoints and component resonances are explicit samples. Local refinement
    // reduces grid error, although an arbitrarily narrow resonance can still escape.
    function extrema(freq, get, trial) {
        const samples = freq.map(f => get(f)), points = [];
        const keys = trial ? ["total", "fitted"] : ["total"];
        for (const k of keys) {
            for (let i = 1; i < freq.length - 1 && points.length < 64; i++) {
                const left = samples[i - 1], middle = samples[i], right = samples[i + 1];
                if (!left || !middle || !right)
                    continue;
                const a = left[k], b = middle[k], c = right[k];
                const sign = a < b && b >= c ? 1 : a > b && b <= c ? -1 : 0;
                if (!sign)
                    continue;
                let x = Math.log(freq[i - 1]), y = Math.log(freq[i + 1]);
                for (let n = 0; n < 32; n++) {
                    const m = (2 * x + y) / 3, p = (x + 2 * y) / 3;
                    if (sign * get(Math.exp(m))[k] < sign * get(Math.exp(p))[k])
                        x = m;
                    else
                        y = p;
                }
                points.push(Math.exp((x + y) / 2));
            }
        }
        return points;
    }
    function top(x, y, lo, hi) {
        let peak = null;
        for (const [i, f] of x.entries()) {
            if (!(f >= lo && f <= hi))
                continue;
            const z = y[i];
            if (z == null || !Number.isFinite(z))
                return { f, z: Infinity };
            if (!peak || peak.z < z)
                peak = { f, z };
        }
        return peak;
    }
    function regulated(X, fs) {
        const f = [], closed = [], open = [];
        const magnitude = (z, i) => Math.hypot(z.re[i] ?? NaN, z.im[i] ?? NaN);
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
    function data(P, v, kind, X, opts = {}) {
        const o = readOptions(opts) ?? {}, s = limits(v, X, o), { lo, hi } = s;
        const { rows, get, trial } = network(P, v, kind, o);
        const a = Math.max(1e-5, Math.min(1e3, positive(lo) ? lo / 6 : 1e3, positive(hi) ? hi / 6 : 1e3, v.Fs / 10));
        const b = Math.min(1e11, Math.max(1e7, (hi || 0) * 2, (lo || 0) * 2, v.Fs * 2));
        if (!positive(a) || !positive(b) || b <= a)
            throw Error("Check the switching frequency.");
        const hints = [lo, hi, v.Fs, v.fr, v.fres];
        for (const { g: [c, , l] } of rows)
            if (l)
                hints.push(1 / (tau * Math.sqrt(l * c)));
        const coarse = order([a, b, ...hints, ...P.logspace(a, b, Math.ceil(148 * Math.log10(b / a)) + 1)], a, b);
        const x = order([...coarse, ...extrema(coarse, get, trial)], a, b);
        const samples = x.map(f => get(f, true));
        const curves = {
            total: samples.map(t => t.total), up: samples.map(t => t.up),
            fitted: samples.map(t => t.fitted), pre: samples.map(t => t.pre),
            legacy: samples.map(t => t.legacy), phase: samples.map(t => t.phase)
        };
        const inBand = (y) => s.band && lo !== null && hi !== null ? top(x, y, lo, hi) : null;
        const peak = inBand(curves.total), fittedPeak = inBand(curves.fitted);
        const r = regulated(X, v.Fs), zmax = top(r.f, r.closed, 0, Infinity);
        const groups = rows.map((row, i) => ({ ...row, i, y: samples.map(t => t.list[i]) }));
        const compare = (p) => p && s.target !== null ?
            { ratio: p.z / s.target, over: exceeds(p.z, s.target), below: positive(lo) && p.f < lo } : null;
        return { ...s, x, curves, groups, peak, fittedPeak, trial, r, zmax, X, v, kind, o, get,
            atFs: get(v.Fs, true), passive: compare(peak), regulated: compare(zmax) };
    }
    StudioImpedance.data = data;
})(StudioImpedance || (StudioImpedance = {}));
// The child document inherits the opener's origin even for a local file.
// Only the main document owns electrical state and executes the solver.
var Studio;
(function (Studio) {
    let live;
    function refreshLive() { live?.update(); }
    Studio.refreshLive = refreshLive;
    function openLive(u, initial = "loop") {
        if (live && !live.win.closed) {
            live.view(initial);
            live.win.focus();
            return;
        }
        live?.close();
        const child = window.open("", "_blank", "popup,width=1100,height=815,resizable=yes,scrollbars=yes");
        if (!child) {
            u.say("Your browser blocked the plot window. Allow pop-ups for this local file and try again.");
            return;
        }
        const doc = child.document;
        doc.title = "Live plots · Converter Studio";
        doc.documentElement.lang = "en";
        doc.documentElement.dataset.theme = "dark";
        for (const id of ["base-styles", "osc-styles", "preview8-styles"]) {
            const css = document.getElementById(id);
            if (css)
                doc.head.append(css.cloneNode(true));
        }
        doc.body.className = "live8";
        function element(tag, cls = "", text = "") {
            const node = doc.createElement(tag);
            node.className = cls;
            node.textContent = text;
            return node;
        }
        function pick(label, options) {
            const el = element("select");
            el.setAttribute("aria-label", label);
            for (const [k, v] of options)
                el.add(new Option(v, k));
            return el;
        }
        const header = element("header"), brand = element("b", "", "Converter Studio"), name = element("strong"), status = element("span", "l8-dot", "Live");
        const nav = element("div", "l8-nav"), tabs = element("div", "l8-tabs"), strip = element("div", "l8-strip"), area = element("main"), plot = element("div", "l8-plot"), scope = element("div", "l8-osc"), footer = element("footer"), ref = element("span"), note = element("span");
        header.append(brand, name, status);
        area.append(plot, scope);
        footer.append(ref, note);
        const cut = pick("Loop measurement", [["Tv", "Tᵥ · Design"], ["Tm", "A · Command"], ["Tdivider", "B · Divider"]]);
        const phase = pick("Phase display", [["dc", "DC 180°"], ["signed", "Signed T"], ["raw", "Raw return"]]);
        const hold = element("button", "", "Pin reference"), bias = element("form", "l8-bias"), vin = element("input"), amps = element("input");
        for (const [el, title] of [[vin, "Input V"], [amps, "Load A"]]) {
            const label = element("label", "", title);
            el.type = "number";
            el.step = "any";
            el.required = true;
            label.append(el);
            bias.append(label);
        }
        const apply = element("button", "", "Apply");
        bias.append(apply);
        nav.append(tabs, cut, phase, hold, bias);
        doc.body.replaceChildren(header, nav, strip, area, footer);
        let mode = initial, key = "", generation = 0, disposed = false, timer = 0, rendered = null;
        let disposePlot = () => { }, disposeOsc = () => { };
        let snapshot;
        let lastBias = "", oscState = {};
        const hz = (n) => n >= 1e6 ? +(n / 1e6).toPrecision(5) + " MHz" : n >= 1e3 ? +(n / 1e3).toPrecision(5) + " kHz" : +n.toPrecision(5) + " Hz";
        const show = (v) => { mode = v; key = ""; update(); };
        for (const [id, label] of [["loop", "Loop"], ["scope", "Scope"], ["both", "Both"], ["z", "Impedance"]]) {
            const b = element("button", "", label);
            b.dataset.key = id;
            b.onclick = () => show(id);
            tabs.append(b);
        }
        function stop() {
            if (disposed)
                return;
            disposed = true;
            clearInterval(timer);
            generation++;
            disposePlot();
            disposeOsc();
            u.stop("live-port");
            window.removeEventListener("pagehide", detach);
            if (live?.win === child)
                live = undefined;
        }
        function detach() {
            stop();
            if (!child.closed) {
                doc.body.replaceChildren(element("p", "l8-message", "Studio closed. Reopen Live plots from the main file."));
            }
        }
        child.addEventListener("pagehide", stop, { once: true });
        window.addEventListener("pagehide", detach, { once: true });
        function metric(label, text, warn = false) {
            const block = element("div", warn ? "l8-warn" : "");
            block.append(element("span", "", label), element("b", "", text));
            strip.append(block);
        }
        function update() {
            if (disposed)
                return;
            if (child.closed) {
                stop();
                return;
            }
            if (!u.S.design || !u.R?.v || !u.S.pt || !u.ready() || !u.X || u.S.page === "choose") {
                if (key === "wait" && status.textContent === (u.Xold ? "Solving" : "Paused"))
                    return;
                generation++;
                disposePlot();
                disposeOsc();
                disposePlot = disposeOsc = () => { };
                key = "wait";
                rendered = null;
                plot.hidden = false;
                scope.hidden = true;
                area.dataset.mode = "loop";
                strip.replaceChildren();
                cut.disabled = phase.disabled = apply.disabled = hold.disabled = true;
                name.textContent = u.S.design?.name || "Live plots";
                status.textContent = u.Xold ? "Solving" : "Paused";
                ref.textContent = "";
                note.textContent = "";
                scope.replaceChildren();
                plot.replaceChildren(element("p", "l8-message", u.Xold ? "Calculating response…" : u.R?.err || "Waiting for a valid operating point in Studio."));
                return;
            }
            const v = u.R.v, x = u.X, plan = u.injectionState(), port = plan.view, pt = u.S.pt, w = u.W;
            const phaseMode = w.phaseView || "dc", next = [u.version, port, phaseMode, plan.tap, plan.model, mode, w.channels?.join(","), u.S.design.name].join("|");
            if (rendered === x && key === next)
                return;
            const id = ++generation;
            key = next;
            rendered = x;
            disposePlot();
            disposeOsc();
            disposePlot = disposeOsc = () => { };
            plot.replaceChildren();
            scope.replaceChildren();
            strip.replaceChildren();
            const rev = u.projectRevision(), context = rev + " · " + pt.Vg + " V / " + pt.Io + " A", pin = [port, plan.tap, plan.model, u.S.design.kind].join("/");
            name.textContent = u.S.design.name + " · " + rev;
            status.textContent = x.stable ? "Live" : "Unstable";
            status.classList.toggle("l8-warn", !x.stable);
            const binding = [pt.Vg, pt.Io, rev].join("|");
            if (binding !== lastBias) {
                vin.value = String(pt.Vg);
                amps.value = String(pt.Io);
                lastBias = binding;
            }
            vin.min = String(v.Vg1);
            vin.max = String(v.Vg2);
            amps.min = String(Math.max(.01 * v.Io, v.Iom));
            amps.max = String(v.Io);
            apply.disabled = false;
            for (const item of Array.from(tabs.children))
                item.setAttribute("aria-pressed", String(item.dataset.key === mode));
            const both = mode === "both", loop = mode === "loop" || both, osc = mode === "scope" || both;
            area.dataset.mode = mode;
            plot.hidden = mode === "scope";
            scope.hidden = !osc;
            cut.hidden = phase.hidden = hold.hidden = !loop;
            cut.disabled = phase.disabled = false;
            cut.value = port;
            phase.value = phaseMode;
            for (const a of Array.from(cut.options))
                a.disabled = a.value !== "Tv" && !u.injectionState(undefined, a.value).active;
            phase.options[2].disabled = plan.matched && plan.model === "reference";
            note.textContent = loop ? (port === "Tv" ? "Analytical design loop" : plan.ratio + " · " + plan.tap + " · " + plan.modelName) : osc ? "One steady-state period · shared probe list" : "Output network · load node";
            ref.textContent = context;
            hold.textContent = snapshot ? "Clear reference" : "Pin reference";
            hold.disabled = !snapshot && (!x[port] || plan.blocked);
            hold.onclick = () => { if (rendered !== x || !u.ready() || u.X !== x)
                return; snapshot = snapshot ? undefined : { data: x, fs: v.Fs, label: context, port: pin }; show(mode); };
            function base() {
                strip.replaceChildren();
                metric("Bias", pt.Vg + " V / " + pt.Io + " A");
                metric("Switching", hz(v.Fs));
                if (typeof x.gm === "number" && Number.isFinite(x.gm))
                    metric("Sampled GM", x.gm.toFixed(2) + " dB", x.gm < 6);
            }
            base();
            if (osc) {
                if (!x.wave?.probes)
                    scope.textContent = "No periodic waveforms available.";
                else {
                    const wave = x.wave, { channels, probes } = Studio.scopeRecords(wave.probes, w.channels || []);
                    if (!channels.length)
                        channels.push(...["vo", probes.iL1 ? "iL1" : probes.iL ? "iL" : "im"].filter(k => !!probes[k]));
                    const change = (ids) => {
                        if (u.X !== x || !ids.length)
                            return;
                        if (ids.length > 6) {
                            note.textContent = "Remove a trace before adding a seventh.";
                            return;
                        }
                        w.channels = ids;
                        u.saveWorkspace();
                        w.redraw?.();
                        update();
                    };
                    const local = u.oscillator(scope, { ...wave, probes }, channels, { state: oscState, add: k => change([...channels, k]), remove: k => change(channels.filter(p => p !== k)), cursor: () => { } });
                    disposeOsc = () => local.dispose();
                }
            }
            if (mode === "z") {
                try {
                    const data = u.impedanceData(v, u.S.design.kind, x, u.S.design.extra.impedance), spec = u.impedanceSpec(data, "load", true);
                    if (!spec)
                        throw Error("This topology has no load-node impedance plot.");
                    const plt = new u.Plot(plot, { toggle: true });
                    const resize = () => { if (spec.panels[0])
                        spec.panels[0].h = Math.max(200, plot.clientHeight - 110); plt.set(spec); };
                    const ro = new ResizeObserver(resize);
                    ro.observe(plot);
                    resize();
                    disposePlot = () => { ro.disconnect(); plt.obs.disconnect(); };
                }
                catch (e) {
                    plot.textContent = e instanceof Error ? e.message : "Impedance unavailable";
                }
                return;
            }
            if (!loop)
                return;
            if (plan.blocked || !x[port]) {
                plot.textContent = plan.fault || "This measurement is unavailable.";
                return;
            }
            const axis = Studio.phaseAxis(phaseMode, x.lowAngle?.[port]);
            const read = (d, fs) => ({ f: d.f, gain: u.dB(d[port]), phase: u.loopPhase(d[port], axis.shift), end: fs / 2 });
            const current = read(x, v.Fs);
            let baseline;
            if (snapshot) {
                if (snapshot.port === pin && snapshot.data[port]) {
                    baseline = read(snapshot.data, snapshot.fs);
                    ref.textContent = "Dashed reference · " + snapshot.label;
                }
                else
                    ref.textContent = "Reference hidden · different topology or measurement";
            }
            function draw(r) {
                if (id !== generation || u.X !== x || !u.ready() || disposed)
                    return;
                disposePlot();
                disposePlot = Studio.dualScope(plot, { ...current, baseline, phaseAxis: axis, cross: r?.cross, stable: x.stable });
                if (!r)
                    return;
                const { rows, first, closest } = StudioTrace.crossingRows(r.cross);
                base();
                metric("First fall", first ? hz(first.f) : "—");
                metric("Min clearance", closest ? closest.clearance.toFixed(2) + "°" : "—", !!closest && closest.clearance < 45);
                if (r.gm)
                    metric("Bode GM", r.gm.db.toFixed(2) + " dB", r.gm.db < 6);
                metric("Crossings", String(rows.length), rows.length > 1);
            }
            if (port === "Tv")
                draw({ cross: x.cross });
            else {
                draw();
                u.run("wbTm", { which: port, kind: u.S.design.kind, v, pt: { ...pt }, min: x.f[0], max: v.Fs * .499999 }, "live-port").then(draw).catch(e => {
                    if (id === generation && !disposed && e.message !== "replaced")
                        note.textContent = "Crossings unavailable";
                });
            }
        }
        cut.onchange = () => { u.selectInjection(cut.value); update(); };
        phase.onchange = () => {
            u.W.phaseView = phase.value;
            u.keep("loop-phase", phase.value);
            const p = u.injectionState();
            if (p.matched && p.model !== "reference" && phase.value !== "dc")
                u.simExport.phase = phase.value === "raw" ? "raw" : "studio";
            u.updatePorts();
            update();
        };
        bias.onsubmit = e => { e.preventDefault(); if (u.ready() && bias.reportValidity())
            u.look({ Vg: vin.valueAsNumber, Io: amps.valueAsNumber }); };
        live = { win: child, update, close: stop, view: show };
        timer = window.setInterval(update, 250);
        update();
        child.focus();
    }
    Studio.openLive = openLive;
})(Studio || (Studio = {}));
/** Time-domain scope math. Samples at a switching edge may share the same
 * timestamp. They describe a discontinuity, never a ramp of invented width. */
var StudioOsc;
(function (StudioOsc) {
    function timebase(t) {
        if (t.length < 2 || !(t[t.length - 1] > t[0]))
            return false;
        for (let i = 0; i < t.length; i++)
            if (!Number.isFinite(t[i]) || (i > 0 && t[i] < t[i - 1]))
                return false;
        return true;
    }
    StudioOsc.timebase = timebase;
    function valid(y, n) {
        if (y.length !== n)
            return false;
        for (let i = 0; i < n; i++)
            if (!Number.isFinite(y[i]))
                return false;
        return true;
    }
    StudioOsc.valid = valid;
    // First sample strictly after x. Thus a cursor at an edge reads the new state.
    function after(t, x) {
        let a = 0, b = t.length;
        while (a < b) {
            const m = (a + b) >>> 1;
            if (t[m] <= x)
                a = m + 1;
            else
                b = m;
        }
        return a;
    }
    function between(a, b, y0, y1, x) {
        return x === a ? y0 : x === b ? y1 : y0 + (x - a) / (b - a) * (y1 - y0);
    }
    function value(t, y, x) {
        const j = after(t, x);
        return j === 0 ? y[0] : j === t.length ? y[j - 1] : between(t[j - 1], t[j], y[j - 1], y[j], x);
    }
    StudioOsc.value = value;
    /** Exact time integrals of the piecewise-linear samples, clipped to the time
     * window. Only nonzero segments contribute to extrema at window boundaries.
     * A single instant has no time average. The offset is the full record mean
     * for AC coupling, independent of zoom and cursor order. */
    function moments(t, y, from, to, offset = 0) {
        const a = Math.max(t[0], Math.min(from, to)), b = Math.min(t[t.length - 1], Math.max(from, to));
        if (!(b > a) || !Number.isFinite(offset))
            return null;
        let mn = Infinity, mx = -Infinity, avg = 0, square = 0;
        // Accumulate area around a nearby level to retain small ripple on a DC rail.
        const ref = value(t, y, a) - offset;
        for (let j = after(t, a); j < t.length && t[j - 1] < b; j++) {
            const x0 = t[j - 1], x1 = t[j], l = Math.max(x0, a), r = Math.min(x1, b);
            if (!(r > l))
                continue;
            const p = between(x0, x1, y[j - 1], y[j], l) - offset;
            const q = between(x0, x1, y[j - 1], y[j], r) - offset;
            const weight = (r - l) / (b - a);
            mn = Math.min(mn, p, q);
            mx = Math.max(mx, p, q);
            avg += weight * ((p - ref) + (q - ref)) * 0.5;
            square += weight * (p * p + p * q + q * q) / 3;
        }
        if (!Number.isFinite(mn) || !Number.isFinite(mx))
            return null;
        return { min: mn, max: mx, avg: ref + avg, rms: Math.sqrt(Math.max(0, square)), pp: mx - mn };
    }
    StudioOsc.moments = moments;
    // Keep duplicate timestamps and original SI values for external analysis.
    function csv(t, channels) {
        if (!timebase(t) || channels.some(c => !valid(c.y, t.length)))
            throw Error("Invalid waveform sample data.");
        const col = (c, i) => '"CH' + (i + 1) + ' ' + c.name.replace(/[\r\n]/g, " ").replace(/"/g, '""') + ' [' + c.unit + ']"';
        const lines = [["time_s", ...channels.map(col)].join(",")];
        for (let j = 0; j < t.length; j++)
            lines.push([t[j], ...channels.map(c => c.y[j])].join(","));
        return lines.join("\r\n") + "\r\n";
    }
    StudioOsc.csv = csv;
})(StudioOsc || (StudioOsc = {}));
var Studio;
(function (Studio) {
    const defaults = { studio: { width: 66, height: 57 }, quad: { width: 50, height: 50 }, focus: { width: 68, height: 57 } };
    const between = (v, a, b) => Math.min(b, Math.max(a, v));
    class SplitLayout {
        constructor(saved, store) {
            this.store = store;
            this.parts = structuredClone(defaults);
            this.active = "studio";
            if (!Studio.record(saved))
                return;
            const p = saved.active;
            if (p === "studio" || p === "quad" || p === "focus")
                this.active = p;
            if (!Studio.record(saved.parts))
                return;
            for (const key of ["studio", "quad", "focus"]) {
                const data = saved.parts[key];
                if (Studio.record(data) && typeof data.width === "number" && typeof data.height === "number")
                    this.parts[key] = { width: between(data.width, 37, 78), height: between(data.height, 35, 75) };
            }
        }
        save() { this.store({ active: this.active, parts: this.parts }); }
        choose(p) { this.active = p; this.save(); }
        mount(host) {
            const handles = [];
            const keys = ["width", "height"];
            const bounds = (key) => {
                const { clientWidth: w, clientHeight: h } = host;
                if (key === "width")
                    return [Math.min(48, 100 * 455 / w), Math.max(50, Math.min(78, 100 - 100 * 340 / w))];
                // Reserve the two trace rows and cursor readouts even with six
                // channels. Keep the saved split so closing probes restores it.
                if (host.dataset.probing === "true") {
                    const floor = Math.min(47, 100 * 247 / h);
                    return [floor, Math.max(floor, Math.min(75, 100 - 100 * 285 / h))];
                }
                return [Math.min(49, 100 * 247 / h), Math.max(51, Math.min(75, 100 - 100 * 224 / h))];
            };
            const measure = () => {
                host.dataset.preset = this.active;
                keys.forEach((key, i) => {
                    const bar = handles[i], b = bounds(key), p = between(this.parts[this.active][key], ...b);
                    host.style.setProperty("--split-" + key, p + "%");
                    bar.setAttribute("aria-valuenow", String(Math.round(p)));
                    bar.setAttribute("aria-valuemin", String(Math.round(b[0])));
                    bar.setAttribute("aria-valuemax", String(Math.round(b[1])));
                    bar.setAttribute("aria-valuetext", Math.round(p) + " percent");
                });
            };
            for (const key of keys) {
                const row = key === "height";
                const bar = document.createElement("div");
                handles.push(bar);
                bar.className = "split-handle " + (row ? "rows" : "cols");
                host.append(bar);
                bar.setAttribute("role", "separator");
                bar.tabIndex = 0;
                bar.setAttribute("aria-label", row ? "Resize upper and lower panels" : "Resize left and right panels");
                bar.setAttribute("aria-orientation", row ? "horizontal" : "vertical");
                bar.title = "Drag to resize · Double-click to reset · Arrow keys to adjust";
                const change = (v) => { this.parts[this.active][key] = between(v, ...bounds(key)); measure(); };
                const reset = () => { change(defaults[this.active][key]); this.save(); };
                bar.ondblclick = reset;
                bar.onkeydown = e => {
                    const n = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
                    if (e.key === "Home") {
                        reset();
                        e.preventDefault();
                        return;
                    }
                    if (!n)
                        return;
                    e.preventDefault();
                    change(Number(bar.getAttribute("aria-valuenow")) + n * (e.shiftKey ? 5 : 1));
                    this.save();
                };
                bar.onpointerdown = e => { if (e.button !== 0)
                    return; bar.setPointerCapture(e.pointerId); host.dataset.drag = key; };
                bar.onpointermove = e => {
                    if (!bar.hasPointerCapture(e.pointerId))
                        return;
                    const b = host.getBoundingClientRect();
                    change(100 * (row ? (e.clientY - b.top) / b.height : (e.clientX - b.left) / b.width));
                };
                bar.onlostpointercapture = () => { delete host.dataset.drag; this.save(); };
            }
            measure();
            const obs = new ResizeObserver(() => { if (host.isConnected)
                measure();
            else
                obs.disconnect(); });
            obs.observe(host);
            return measure;
        }
    }
    Studio.SplitLayout = SplitLayout;
})(Studio || (Studio = {}));
// One pairing of a physical AC source and a Studio fundamental response.
// T_v is a synthesis view. It has no pair of simulator terminals.
var Studio;
(function (Studio) {
    Studio.circuitNames = {
        chips: "Renesas AC", startup: "Renesas startup", model: "Studio model",
        reference: "Studio reference", built: "As built", caps: "As built + FET capacitance"
    };
    function injectionPlan(i) {
        const model = i.level, ref = model === "reference", chip = model === "chips";
        const active = model !== "startup" && i.closed;
        const tap = Array.isArray(i.sense) ? "FBM" : i.sense === "first" ? "V1" : "OUT";
        const command = active && !chip;
        const canB = i.dividerSolved && i.dividerPhysical;
        const divider = active && !ref && canB;
        const view = i.view === "Tm" || i.view === "Tdivider" ? i.view : "Tv";
        // Earlier projects could store a plot and an unrelated export. A named
        // physical plot wins. Never silently substitute a different port for it.
        const key = view !== "Tv" ? view : chip ? "Tdivider" : ref ? "Tm" :
            i.plane === "divider" && canB ? "Tdivider" : "Tm";
        const div = key === "Tdivider", prefix = div ? "B" : "A";
        const available = div ? divider : command;
        const drive = div ? "FBT" : "VC", ret = div ? tap : "VCA", signed = ref || i.phase === "studio";
        const ratio = (signed ? "−" : "") + ret + "/" + drive;
        const name = div ? (i.opto ? "Sense input" : "Divider") : "Command";
        const fault = !active ? "" : available ? "" : chip ?
            "The embedded controller exposes the feedback input only. Choose B or switch to the Studio reference circuit." :
            ref ? "The buffered reference circuit uses A. Choose A or switch to a circuit with a feedback input." :
                "This model has no supported divider measurement at this operating point. Choose A to compare the command return.";
        return { key, view, model, modelName: Studio.circuitNames[model] || model, opto: i.opto, tap, command, divider,
            canB, closed: i.closed, active: active && available, matched: available && view === key, blocked: !!fault,
            fault, drive, ret, signed, ratio, prefix, name, plane: div ? "divider" : "command",
            fileTag: active ? prefix + "_" + ret + "_" + drive + "_" + (signed ? "signed" : "raw") : "transient" };
    }
    Studio.injectionPlan = injectionPlan;
    // Validate the generated numeric connections against the *requested* cut.
    // Checking a drawing against its source netlist alone cannot detect a
    // generator that silently moved the source before drawing the schematic.
    function checkInjection(plan, deck, read) {
        if (plan.blocked)
            throw Error(plan.fault);
        // Model subcircuits can reuse names such as OUT. Keep top-level nodes
        // before and after every model so a second source cannot escape the check.
        let depth = 0;
        const main = [];
        for (const line of deck.text.split(/\r?\n/)) {
            if (/^\s*\.subckt\b/i.test(line)) {
                depth++;
                continue;
            }
            if (/^\s*\.ends\b/i.test(line)) {
                if (depth > 0)
                    depth--;
                continue;
            }
            if (depth === 0)
                main.push(line.trimStart());
        }
        const top = main.join("\n");
        const source = Array.from(top.matchAll(/^V_INJ[ \t]+(\d+)[ \t]+(\d+)[ \t]+AC[ \t]+1[ \t]+0[ \t]*\r?$/gmi));
        const count = Array.from(top.matchAll(/^V_INJ[ \t]/gmi)).length;
        const ac = /^\.AC[ \t]/mi.test(top);
        const parts = read?.parts.filter(q => q.ref === "V_INJ") ?? [];
        if (!plan.active) {
            if (deck.loop || count || ac || parts.length || read?.probes.length)
                throw Error("Unexpected loop injection in a transient circuit.");
            return;
        }
        const { drive, ret } = plan;
        const nodes = new Map(Array.from(top.matchAll(/^\.NODE_MAP[ \t]+(\S+)[ \t]+(\d+)/gmi), m => [m[1].toUpperCase(), m[2]]));
        const src = source[0];
        if (!ac || count !== 1 || !src || deck.loop?.join("/") !== drive + "/" + ret ||
            src[1] !== nodes.get(drive) || src[2] !== nodes.get(ret) || src[1] === src[2])
            throw Error("AC source mismatch. Expected one V_INJ from " + drive + " (+) to " + ret + " (−).");
        if (!read)
            return;
        const loops = read.probes.filter(q => q.props.GRAPH_NAME === "Loop gain");
        const p = loops[0];
        if (parts.length !== 1 || parts[0]?.nets.join("/") !== drive + "/" + ret ||
            loops.length !== 1 || !p || p.ref !== "PROBE_LOOP" || p.nets.join("/") !== ret + "/" + drive ||
            p.props.TEXT !== plan.ratio.replace("−", "-") || p.props.PHASE_VERTICAL !== (plan.signed ? "1" : "0") ||
            p.props.PROBE_DISABLED !== "false")
            throw Error("Schematic source or probe mismatch. Expected " + plan.ratio + ".");
    }
    Studio.checkInjection = checkInjection;
})(Studio || (Studio = {}));
// Project format 2. The original engine owns all domain-specific validation and derivation.
// Status and calculated curves are intentionally recomputed on every reopen.
var Studio;
(function (Studio) {
    Studio.release = "1.0.0-preview.10";
    // This release includes copper and inline shunt resistance in the buck state equations.
    Studio.engine = "1.0.0-preview.3";
    const sim = { plane: ["divider", "command"], phase: ["studio", "raw"], cap: ["native", "discrete"],
        sweep: ["half", "wide"], reset: ["pair", "equiv"], sense: ["native", "discrete"] };
    Studio.pages = ["workbench", "need", "stage", "real", "current", "diagram", "plant", "voltage", "impedance", "map", "step", "filter", "worst", "stress", "report"];
    Studio.record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    const pick = (v, list) => typeof v === "string" && list.includes(v) ? v : list[0];
    Studio.isBias = (v) => Studio.record(v) && Number.isFinite(v.Vg) && Number.isFinite(v.Io) && Number(v.Vg) > 0 && Number(v.Io) >= 0;
    function view(data) {
        const x = Studio.record(data) ? data : {}, prefs = Studio.record(x.sim) ? x.sim : {};
        const channels = Studio.savedChannels(x.channels);
        const back = pick(x.scopeBack, ["step", "control", "z", "wave", "parts", "learn", "changes"]);
        const cut = pick(x.cut, ["Tv", "Tm", "Tdivider"]);
        const settings = Object.fromEntries(Object.entries(sim).map(([key, choices]) => [key, pick(prefs[key], choices)]));
        // Keep the field optional so historical 50-point settings round-trip unchanged.
        if (prefs.density !== undefined)
            settings.density = pick(prefs.density, ["50", "200", "500", "1000"]);
        if (cut !== "Tv")
            settings.plane = cut === "Tm" ? "command" : "divider";
        return { page: pick(x.page, Studio.pages), part: typeof x.part === "string" && /^[a-zA-Z0-9_+. -]{1,60}$/.test(x.part) ? x.part : "C",
            tab: pick(x.tab, ["Tv", "control", "z", "step", "wave", "parts", "learn", "changes", "scope"]), ...(channels.length ? { channels } : {}),
            ...(x.tab === "scope" && back !== "step" ? { scopeBack: back } : {}), cut, eq: x.eq === true,
            compare: x.compare !== false, depth: pick(x.depth, ["guided", "designer", "expert"]),
            level: pick(x.level, ["auto", "model", "reference", "built", "caps", "chips", "startup"]),
            sim: settings };
    }
    Studio.view = view;
    function source(d) {
        const { unit: ignored, ...plain } = d;
        return JSON.parse(JSON.stringify(plain));
    }
    // Short stable display label only. Solver readiness always compares the full input key.
    function revision(d, at) {
        // A legacy trace can no longer validate the changed series power path.
        const series = d.kind !== "buck" && (d.own.side === "winding" || d.own.side === "inductor");
        const electrical = source(d);
        if (electrical.extra)
            delete electrical.extra.psa;
        const s = JSON.stringify([series ? "1.0.0-preview.8" : Studio.engine, electrical, at], (_k, v) => Studio.record(v) ?
            Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
        let n = 2166136261;
        for (let j = 0; j < s.length; j++)
            n = Math.imul(n ^ s.charCodeAt(j), 16777619);
        return (n >>> 0).toString(16).padStart(8, "0").toUpperCase();
    }
    Studio.revision = revision;
    function capture(d, b, at, v, state) {
        const fitted = {};
        if (v)
            for (const [key, val] of Object.entries(v)) {
                if (typeof val === "string" || typeof val === "boolean" || (typeof val === "number" && Number.isFinite(val)))
                    fitted[key] = val;
            }
        return { app: "Converter Studio", format: 2, engine: Studio.engine, revision: revision(d, at), design: source(d), baseline: source(b || d),
            at: at && Studio.isBias(at) ? { Vg: at.Vg, Io: at.Io } : null, view: view(state), fitted };
    }
    Studio.capture = capture;
    function decode(x, read) {
        if (!Studio.record(x) || x.app !== "Converter Studio" || x.format !== 2)
            return { fail: "Unrecognized project version." };
        const current = read(x.design), base = read(x.baseline);
        if ("fail" in current || "fail" in base || current.bad.length || base.bad.length)
            return { fail: "The project contains unsupported design or baseline values. Your open design has been kept." };
        if (current.design.kind !== base.design.kind)
            return { fail: "The baseline uses a different topology." };
        if (x.at !== null && !Studio.isBias(x.at))
            return { fail: "The saved operating point is invalid." };
        const bias = x.at && { Vg: x.at.Vg, Io: x.at.Io };
        const settings = view(x.view);
        if (Studio.record(x.view)) {
            if (x.view.level !== undefined && x.view.level !== settings.level)
                return { fail: "Unsupported SIMPLIS circuit setting. The project was not opened." };
            if (x.view.sim !== undefined && (!Studio.record(x.view.sim) || Object.entries(x.view.sim).some(([k, v]) => settings.sim[k] !== v)))
                return { fail: "Unsupported SIMPLIS export settings. Check the project version." };
        }
        if (x.engine !== Studio.engine && current.design.lib && settings.level === "model")
            settings.level = "auto";
        const warn = x.engine !== Studio.engine ? "Recalculated with the current engine. Buck designs now include inline shunt loss. Check per-phase DCR and the SIMPLIS circuit selection." :
            revision(current.design, bias) !== x.revision ? (current.design.kind !== "buck" && ["winding", "inductor"].includes(String(current.design.own.side)) ?
                "Recalculated the power path. Winding sensing uses Rwi as the copper resistance. For an inline shunt, enter copper alone in RL. Studio adds Rsh." : current.design.fixed ?
                "Check the recalculated design. Held capacitor totals now follow the individual parts." :
                "The inputs have changed since this file was created. Check the recalculated design.") : "";
        return { current: current.design, baseline: base.design, at: bias, view: settings, warn };
    }
    Studio.decode = decode;
})(Studio || (Studio = {}));
// ISL73847 V2 nominal sensitivity only. No fitted design values or measured loop data enter the coefficients.
var StudioTrace;
(function (StudioTrace) {
    function v2Estimate(v) {
        const sense = (v.side === "winding" ? v.Rwi : v.Rsh) ?? 0;
        if (v.ic !== "ISL73847SEH" || !(sense > 0 && v.Rosc > 0 && v.Rslp > 0))
            return null;
        // OSCSLP, nominal 1 V reference, R3 positive segment and R6 inverse VPWLR.
        // Current in µA and node 133 voltage in µV. Do not extrapolate beyond the model table.
        const i = 12 * v.Rslp / (v.Rosc + 1), segments = [[0, 0], [2.0396, 2.15], [4.439, 4.439], [11.3, 10.2], [25.0364, 17.9]];
        const k = segments.findIndex(([u]) => i <= u);
        if (k <= 0)
            return null;
        const [a, y] = segments[k - 1], [b, z] = segments[k], control = y + (i - a) * (z - y) / (b - a);
        // G3 or G4 = 1/3 S. C2 or C3 = 18.5 pF. PWMX G1 x R7 = 390 µS x 20 kΩ.
        return { Se: control * 1e-6 / 3 / 18.5e-12, Ri: 7.8 * sense };
    }
    StudioTrace.v2Estimate = v2Estimate;
})(StudioTrace || (StudioTrace = {}));
/** Two synchronized, sampled Bode plots. Values are interpolated in log Hz.
 * Every crossing annotation uses the solved crossing, never the nearest grid node.
 */
var Studio;
(function (Studio) {
    // Signed loop T has a critical angle of -180 degrees. Rotating the view
    // rotates this angle as well. It never changes the loop seen by the solver.
    function phaseAxis(view, low) {
        const valid = typeof low === "number" && Number.isFinite(low);
        const mode = view === "dc" && valid ? "dc" : view === "signed" ? "signed" : "raw";
        const shift = mode === "dc" && valid ? 180 - low : mode === "raw" ? 180 : 0;
        return { mode, shift, critical: shift - 180, fallback: view === "dc" && mode !== "dc" };
    }
    Studio.phaseAxis = phaseAxis;
    function dualScope(host, specs) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const bg = "#121f34", axis = "#a8bad1", white = "#f0f5ff", ref = "#93a8c0";
        const mint = "#56e1c4", lilac = "#b7a6ff";
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        const number = (v, digits = 2) => Number.isFinite(v) ?
            v.toFixed(digits).replace(/^-0\.00$/, "0.00").replace("-", "−") : "—";
        const hz = (f, n = 4) => {
            const [unit, scale] = f >= 1e6 ? ["MHz", 1e6] : f >= 1e3 ? ["kHz", 1e3] : ["Hz", 1];
            return +(f / scale).toPrecision(n) + " " + unit;
        };
        const tick = (f) => hz(f, 3).replace(/ ?Hz$/, "").replace(" ", "");
        const xy = (x, y) => x.toFixed(2) + " " + y.toFixed(2);
        const interpolate = (a, b, f) => {
            const z = Math.log(f / a.f) / Math.log(b.f / a.f);
            return { f, gain: a.gain + (b.gain - a.gain) * z, phase: a.phase + (b.phase - a.phase) * z };
        };
        function windowed(data) {
            const out = [];
            if (!(data.end > 0))
                return out;
            for (let i = 0; i < data.f.length; i++) {
                const f = data.f[i], a = out[out.length - 1];
                if (f === undefined || !Number.isFinite(f) || f <= 0 || a && a.f >= f)
                    continue;
                const b = { f, gain: data.gain[i] ?? NaN, phase: data.phase[i] ?? NaN };
                if (f > data.end) {
                    if (a && a.f < data.end)
                        out.push(interpolate(a, b, data.end));
                    break;
                }
                out.push(b);
            }
            return out;
        }
        function at(data, f) {
            let lo = 0, hi = data.length - 1;
            if (hi < 0 || f < data[0].f || f > data[hi].f)
                return null;
            while (hi - lo > 1) {
                const m = (lo + hi) >> 1;
                if (data[m].f <= f)
                    lo = m;
                else
                    hi = m;
            }
            const a = data[lo], b = data[hi];
            return f === a.f ? a : f === b.f ? b : interpolate(a, b, f);
        }
        const axisInfo = specs.phaseAxis;
        const main = windowed(specs);
        const start = main[0]?.f ?? 1, end = main[main.length - 1]?.f ?? 1;
        const prior = specs.baseline ? windowed({ ...specs.baseline, end: Math.min(end, specs.baseline.end) }) : [];
        const base = prior.filter(p => p.f >= start);
        if (base.length && base[0].f > start) {
            const edge = at(prior, start);
            if (edge)
                base.unshift(edge);
        }
        const crossings = (specs.cross ?? []).filter(([f, m]) => f >= start && f <= end && Number.isFinite(m))
            .map(([f, pm, slope]) => ({ f, pm, slope, clear: Math.abs(pm - 360 * Math.round(pm / 360)) }));
        const first = crossings.find(r => r.slope === "down");
        const closest = crossings.slice().sort((a, b) => a.clear - b.clear)[0];
        const multiple = crossings.length > 1;
        const panels = [];
        let width = -1, height = -1, freq = null;
        svg.style.cssText = 'display:block;width:100%;height:100%;background:' + bg +
            ';font-family:"Source Sans","Segoe UI",sans-serif;font-variant-numeric:tabular-nums;touch-action:pan-y;cursor:crosshair';
        svg.setAttribute("class", "cs-bode-scope");
        svg.dataset.phase = axisInfo.mode;
        svg.dataset.critical = String(axisInfo.critical);
        svg.setAttribute("role", "slider");
        svg.setAttribute("tabindex", "0");
        svg.setAttribute("aria-label", "Bode plot. Use arrow keys to inspect gain and phase, Escape to reset.");
        svg.setAttribute("aria-valuemin", String(start));
        svg.setAttribute("aria-valuemax", String(end));
        host.replaceChildren(svg);
        function plot(k, x0, y0, w, h, stack) {
            const gain = k === "gain", unit = gain ? " dB" : "°", color = gain ? mint : lilac;
            const tight = h < 124, small = w < 345, mini = w < 260, mid = y0 + (tight ? 12 : 19);
            const pad = small ? 12 : 16, zt = gain ? 0 : axisInfo.critical;
            const left = x0 + (small ? 40 : 46), right = x0 + w - pad;
            const top = y0 + (tight ? 22 : 33), bottom = y0 + h - (stack && gain ? 10 : tight ? 17 : 25);
            const H = bottom - top, W = right - left, axisSize = small || tight ? 11 : 12;
            const px = (f) => left + W * Math.log(f / start) / Math.log(end / start);
            const points = main.concat(base).map(p => p[k]).filter(Number.isFinite);
            const tickLeft = left - 8;
            const g = document.createElementNS(ns, "g");
            svg.append(g);
            let buf = "";
            function text(x, y, s, c, a = "start", size = axisSize, bold = 450) {
                buf += '<text x="' + x + '" y="' + y + '" text-anchor="' + a + '" fill="' + c + '" font-size="' + size + '" font-weight="' + bold + '">' + s + '</text>';
            }
            function rule(x, y, x2, y2, c, dash = "2 3", alpha = 1) {
                buf += '<path d="M' + xy(x, y) + ' L' + xy(x2, y2) + '" fill="none" stroke="' + c + '" stroke-opacity="' + alpha + '" stroke-dasharray="' + dash + '"/>';
            }
            if (!gain) {
                if (stack)
                    rule(13, y0, w - 13, y0, "#2a3b55", "none");
                else
                    rule(x0, 11, x0, h - 11, "#2a3b55", "none");
            }
            const titleX = x0 + pad;
            buf += '<circle cx="' + (titleX + 3) + '" cy="' + (mid - 4) + '" r="3.5" fill="' + color + '"/>';
            const label = axisInfo.mode === "dc" ? "Relative" : axisInfo.mode === "raw" ? "Return" : "Signed";
            const phaseTitle = (w < 290 ? "Phase" : label) + " · " + (w < 290 ? "crit. " : "critical ") + zt + "°";
            text(titleX + 14, mid, gain ? "Gain (dB)" : phaseTitle, white, "start", tight || mini || !gain && w < 360 ? 12 : 14, 600);
            if (points.length === 0 || W < 36 || H < 15) {
                text((left + right) / 2, (top + bottom) / 2, "No samples", axis, "middle");
                g.innerHTML = buf;
                return { left, right, center: y0 + h / 2, read: () => { } };
            }
            let lo = Infinity, hi = -Infinity;
            for (const v of points) {
                lo = Math.min(lo, v);
                hi = Math.max(hi, v);
            }
            if (!gain) {
                lo = Math.min(lo, zt);
                hi = Math.max(hi, axisInfo.mode === "signed" ? 0 : 180);
            }
            const range = hi - lo || Math.max(1, Math.abs(hi) * .1);
            lo -= .075 * range;
            hi += .075 * range;
            const py = (v) => bottom - H * (v - lo) / (hi - lo);
            const target = (hi - lo) / Math.max(1.6, Math.min(7, H / 24));
            const tickBase = 10 ** Math.floor(Math.log10(target));
            const steps = gain ? [1, 2, 2.5, 5, 10] : [1, 1.5, 2, 3, 4.5, 6, 9, 10];
            const step = gain ? (steps.find(r => r * tickBase >= target * .86) ?? 10) * tickBase :
                [15, 30, 45, 90, 180, 360, 720].find(r => r >= target * .78) ?? 720;
            for (let i = Math.ceil(lo / step), last = Math.floor(hi / step); i <= last && i < Math.ceil(lo / step) + 20; i++) {
                const v = i * step, y = py(v);
                if (Math.abs(y - py(zt)) > 14 || Math.abs(v - zt) < 1e-8 || zt < lo || zt > hi) {
                    if (Math.abs(v - zt) > 1e-8)
                        rule(left, y, right, y, "#35455d");
                    text(tickLeft, y + 3.75, String(+v.toPrecision(5)).replace("-", "−"), axis, "end");
                }
            }
            if (zt >= lo && zt <= hi) {
                rule(left, py(zt), right, py(zt), "#7184a2", "5 4", .83);
                if (Math.abs(zt / step - Math.round(zt / step)) > 1e-8)
                    text(tickLeft, py(zt) + 3.75, number(zt, 0), axis, "end");
            }
            const dx = W / Math.log10(end / start);
            const tickLabel = (x, label, anchor = "middle") => {
                buf += '<g data-tick-x="' + x + '">';
                text(x, bottom + (tight ? 13 : 17), label, axis, anchor);
                buf += '</g>';
            };
            let lastX = -Infinity;
            for (let i = Math.floor(Math.log10(start)); i <= Math.ceil(Math.log10(end)); i++) {
                for (const m of [1, 2, 5]) {
                    const f = m * 10 ** i;
                    if (f < start || f > end)
                        continue;
                    const x = px(f);
                    if (m === 1 || dx >= 56)
                        rule(x, top, x, bottom, m === 1 ? "#35465e" : "#283951", m === 1 ? "3 3" : "1 4");
                    if (stack && gain)
                        continue;
                    if ((m === 1 || dx > 160) && x - lastX > 38 && x < right - 23) {
                        tickLabel(x, tick(f));
                        lastX = x;
                    }
                }
            }
            if (!stack || !gain)
                tickLabel(right, "Hz", "end");
            rule(left, top, left, bottom, "#3d4e68", "none");
            rule(left, bottom, right, bottom, "#3d4e68", "none");
            function curve(data, prior) {
                let d = "", move = true;
                for (const p of data) {
                    if (!Number.isFinite(p[k])) {
                        move = true;
                        continue;
                    }
                    d += (move ? "M" : "L") + xy(px(p.f), py(p[k]));
                    move = false;
                }
                if (!d)
                    return;
                const shape = 'd="' + d + '" fill="none" stroke-linejoin="round" stroke-linecap="round" ';
                if (prior)
                    buf += '<path ' + shape + 'stroke="' + ref + '" stroke-width="1.6" stroke-dasharray="5 5" opacity=".9"/>';
                else
                    buf += '<path ' + shape + 'stroke="' + color + '" stroke-width="5" opacity=".065"/><path ' + shape + 'stroke="' + color + '" stroke-width="2.1"/>';
            }
            curve(base, true);
            curve(main, false);
            const focus = gain ? first : closest;
            for (const row of crossings) {
                const x = px(row.f), sample = at(main, row.f), strong = row === focus;
                if (!sample || !Number.isFinite(sample[k]))
                    continue;
                // The plotted phase branch may differ from the signed margin by full turns.
                const mark = row.pm + axisInfo.critical;
                const value = gain ? 0 : mark + 360 * Math.round((sample.phase - mark) / 360);
                if (value < lo || value > hi)
                    continue;
                const y = py(value);
                rule(x, top, x, bottom, color, "3 4", strong ? .55 : .26);
                if (strong)
                    buf += '<circle cx="' + x + '" cy="' + y + '" r="7.5" fill="' + color + '" opacity=".14"/>';
                buf += '<circle cx="' + x + '" cy="' + y + '" r="' + (strong ? 3.6 : 2.9) + '" fill="' + bg + '" stroke="' + color + '" stroke-width="2"/>';
            }
            const rightEdge = x0 + w - pad;
            const rest = !specs.stable ? (gain ? "Unstable" : "") : gain ?
                (first ? (multiple && !mini ? "First " : "") + "fc  " + hz(first.f) : specs.cross ? "No falling fc" : "") :
                closest ? (multiple ? (mini ? "Min " + number(closest.clear, 1) + "° @ " + hz(closest.f, 3) : "Min  " + number(closest.clear) + "° at " + hz(closest.f)) : "PM  " + number(closest.pm) + "°") : "";
            g.innerHTML = buf;
            const ticks = Array.from(g.querySelectorAll("[data-tick-x]"));
            const key = document.createElementNS(ns, "text"), guide = document.createElementNS(ns, "g");
            key.setAttribute("x", String(rightEdge));
            key.setAttribute("y", String(mid));
            key.setAttribute("font-weight", "600");
            key.setAttribute("font-size", mini ? "11" : tight ? "12" : "13.5");
            key.setAttribute("text-anchor", "end");
            guide.setAttribute("pointer-events", "none");
            g.append(key, guide);
            function read(f) {
                guide.replaceChildren();
                if (f === null) {
                    for (const tick of ticks)
                        tick.style.visibility = "";
                    key.textContent = rest;
                    key.setAttribute("fill", specs.stable ? color : "#ffb180");
                    return;
                }
                const v = at(main, f)?.[k], prior = at(base, f)?.[k], x = px(f);
                const arrow = v !== undefined && Number.isFinite(v) ? number(v) + unit : "—";
                const refOK = prior !== undefined && Number.isFinite(prior);
                key.setAttribute("fill", color);
                key.innerHTML = (refOK && w >= (gain ? 310 : 363) ? '<tspan fill="' + ref + '" font-weight="450">' + number(prior) + unit + '   /   </tspan>' : "") + arrow;
                let line = '<path stroke="#e0efff" stroke-opacity=".74" stroke-dasharray="3 3" d="M' + xy(x, top) + 'V' + bottom + '"/>';
                if (refOK)
                    line += '<circle cx="' + x + '" cy="' + py(prior) + '" r="3.1" stroke="' + ref + '" fill="' + bg + '" stroke-width="1.5"/>';
                if (v !== undefined && Number.isFinite(v)) {
                    line += '<path stroke="' + color + '" stroke-opacity=".46" stroke-dasharray="2 4" d="M' + xy(left, py(v)) + 'H' + right + '"/>';
                    line += '<circle cx="' + x + '" cy="' + py(v) + '" r="4" stroke="' + bg + '" fill="' + color + '" stroke-width="1.6"/>';
                }
                if (!stack || !gain) {
                    const tx = clamp(x, left + 18, right - 40), ty = bottom + (tight ? 10 : 13);
                    for (const tick of ticks)
                        tick.style.visibility = Math.abs(Number(tick.dataset.tickX) - tx) < 55 ? "hidden" : "";
                    line += '<rect x="' + (tx - 40) + '" y="' + (ty - 9) + '" width="80" height="18" rx="4" fill="#e1eefe"/>' +
                        '<text x="' + tx + '" y="' + (ty + 4) + '" text-anchor="middle" fill="' + bg + '" font-size="11.5" font-weight="650">' + hz(f, 5) + '</text>';
                }
                guide.innerHTML = line;
            }
            return { left, right, center: y0 + h / 2, read };
        }
        const inspect = (f) => {
            freq = f;
            panels.forEach(p => p.read(f));
            const q = f ?? first?.f ?? start, s = at(main, q);
            svg.setAttribute("aria-valuenow", String(q));
            svg.setAttribute("aria-valuetext", hz(q, 5) + (s ? ", gain " + number(s.gain) + " dB, " + axisInfo.mode + " phase " + number(s.phase) + " degrees, critical " + axisInfo.critical + " degrees" : ""));
        };
        function draw() {
            const w = host.clientWidth, h = host.clientHeight;
            if (w === width && h === height)
                return;
            width = w;
            height = h;
            panels.length = 0;
            svg.replaceChildren();
            if (!w || !h)
                return;
            svg.setAttribute("viewBox", "0 0 " + width + " " + height);
            if (!main.length || end <= start) {
                svg.innerHTML = '<text x="50%" y="50%" text-anchor="middle" font-size="13" fill="' + axis + '">No frequency sweep available</text>';
                return;
            }
            const stacked = w < 570;
            const W = stacked ? w : w / 2, H = stacked ? h / 2 : h;
            panels.push(plot("gain", 0, 0, W, H, stacked), plot("phase", w - W, h - H, W, H, stacked));
            inspect(freq);
        }
        function move(e) {
            if (!panels.length)
                return;
            const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * width / r.width, y = (e.clientY - r.top) * height / r.height;
            const p = panels[width < 570 ? (y < height / 2 ? 0 : 1) : (x < width / 2 ? 0 : 1)];
            if (x < p.left || x > p.right)
                return inspect(null);
            const u = (x - p.left) / (p.right - p.left);
            inspect(clamp(start * Math.pow(end / start, u), start, end));
        }
        const reset = () => inspect(null);
        function key(e) {
            if (!panels.length)
                return;
            if (e.key === "Escape")
                return reset();
            if (!["Home", "End", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"].includes(e.key))
                return;
            e.preventDefault();
            const step = Math.pow(end / start, (e.shiftKey ? 10 : 1) / 400);
            const q = freq ?? first?.f ?? Math.sqrt(start * end);
            inspect(e.key === "Home" ? start : e.key === "End" ? end : clamp(e.key === "ArrowLeft" || e.key === "ArrowDown" ? q / step : q * step, start, end));
        }
        svg.addEventListener("pointermove", move);
        svg.addEventListener("pointerdown", move);
        svg.addEventListener("pointerleave", reset);
        svg.addEventListener("pointercancel", reset);
        svg.addEventListener("keydown", key);
        svg.addEventListener("blur", reset);
        const observer = new ResizeObserver(draw);
        observer.observe(host);
        draw();
        return () => {
            observer.disconnect();
            svg.removeEventListener("pointermove", move);
            svg.removeEventListener("pointerdown", move);
            svg.removeEventListener("pointerleave", reset);
            svg.removeEventListener("pointercancel", reset);
            svg.removeEventListener("keydown", key);
            svg.removeEventListener("blur", reset);
            svg.remove();
            panels.length = 0;
        };
    }
    Studio.dualScope = dualScope;
})(Studio || (Studio = {}));
var Studio;
(function (Studio) {
    Studio.areas = [
        ["Design", ["workbench", "need", "real", "stage", "current"]],
        ["Analyze", ["diagram", "plant", "voltage", "impedance", "map"]],
        ["Verify", ["step", "filter", "worst", "stress"]],
        ["Report", ["report"]]
    ];
    Studio.tools = {
        workbench: "Circuit", need: "Requirements", real: "Real parts", stage: "Power stage", current: "Current loop",
        diagram: "Control diagram", plant: "Plant", voltage: "Voltage loop", impedance: "Output impedance", map: "Line & load",
        step: "Load step", filter: "Input filter", worst: "Worst case", stress: "Parts stress", report: "Report"
    };
    const area = (id) => Studio.areas.findIndex(([, items]) => items.includes(id));
    function button(title, action) {
        const b = document.createElement("button"), caption = document.createElement("span");
        caption.textContent = title;
        b.type = "button";
        b.onclick = action;
        b.append(caption, document.createElement("span"));
        return b;
    }
    function badge(b, status = 0) {
        if (b.lastElementChild)
            b.lastElementChild.className = status ? "flag " + (status === 2 ? "bad" : "warn") : "";
    }
    function initNav(u, nav) {
        const group = u.h("div.cs-families", { "aria-label": "Workspaces" }), list = u.h("div.cs-pages");
        const select = document.createElement("select");
        select.className = "cs-jump";
        select.setAttribute("aria-label", "Current tool");
        select.onchange = () => u.go(select.value);
        Studio.areas.forEach(([name, pages], i) => {
            const g = button(name, () => u.go(i === 0 && !u.R.v ? "need" : pages[0]));
            g.dataset.group = String(i);
            group.append(g);
            const options = document.createElement("optgroup");
            options.label = name;
            pages.forEach(id => {
                const tool = button(Studio.tools[id], () => u.go(id));
                tool.dataset.page = id;
                list.append(tool);
                options.append(new Option(Studio.tools[id], id));
            });
            select.append(options);
        });
        list.append(u.wbButton("SIMPLIS", () => document.querySelector(".sx-box")?.scrollIntoView({ block: "start" }), ".cs-quick"), u.wbButton("Notebook", () => u.learnBook(u.W.part), ".cs-quick"));
        nav.append(group, list, select, u.h("div.cs-project", u.wbButton("Open", () => u.openFile(), "#cs-open", "Open a project  ·  Ctrl+O"), u.wbButton("Save", () => u.saveProject(), "#cs-save", "Save project file  ·  Ctrl+S"), u.h("span#cs-rev", { title: "Revision of the design and operating point" })));
    }
    function installExamples(u) {
        const data = document.getElementById("studio-examples")?.textContent;
        const examples = data ? JSON.parse(data) : [];
        const labels = [
            "Single-phase buck", "Two-phase buck", "Two-switch forward", "Two-switch forward with CT",
            "Center-tapped push-pull", "Buck with second LC", "Active-clamp forward", "Four-phase buck · 0.8 V"
        ];
        const notes = ["200 kHz · Tm reference", "ISL73847 · 4 mΩ DCR per phase", "Direct sensing", "1:100 CT · synchronous rectifiers",
            "Primary polarity", "Split feedback", "Clamp and LC damping", "ISL74420 · 1 mΩ DCR per phase"];
        u.exampleNames = examples.map((x, i) => [labels[i], notes[i], x.design.name, x.at?.Vg + " V", x.design.spec.Vo + " V", x.at?.Io + " A"].join(" ")).join(" ");
        u.showExamples = () => {
            const list = u.h("div.cs-examples");
            const dlg = u.dialog("SIMPLIS examples", u.h("p.dim", "Open a design, select a part on the schematic and edit its values. Undo returns to your previous project."), list, u.wbButton("Close", () => dlg.close(), ".btn"));
            examples.forEach((x, i) => {
                const b = u.wbButton("", () => { dlg.close(); u.loadProject(x); }, ".btn");
                b.append(u.h("span", u.h("strong", labels[i] ?? x.design.name), u.h("small", notes[i])), u.h("span", x.at ? x.at.Vg + " V → " + x.design.spec.Vo + " V  ·  " + x.at.Io + " A" : ""));
                list.append(b);
            });
        };
    }
    function install(u, p) {
        Studio.installEditor(u, p);
        Studio.installAnalysis(u, p);
        Studio.installFiles(u, p);
        installExamples(u);
        Studio.installWorkbench(u);
        u.order = Studio.areas.flatMap(q => q[1]);
        u.navigation = (nav, flags) => {
            if (!nav.firstChild)
                initNav(u, nav);
            const active = area(u.S.page);
            nav.querySelectorAll("[data-group]").forEach((b, i) => {
                b.setAttribute("aria-pressed", String(i === active));
                b.disabled = i !== 0 && !u.R.v;
                badge(b, Math.max(...Studio.areas[i][1].map(k => flags[k] || 0)));
            });
            nav.querySelectorAll("[data-page]").forEach(b => {
                const k = b.dataset.page;
                b.hidden = area(k) !== active || active === 3;
                if (k === u.S.page)
                    b.setAttribute("aria-current", "page");
                else
                    b.removeAttribute("aria-current");
                b.disabled = !u.R.v && k !== "need";
                badge(b, flags[k]);
            });
            const sel = nav.querySelector(".cs-jump");
            sel.value = u.S.page;
            sel.disabled = !u.R.v;
            nav.querySelectorAll(".cs-quick").forEach(b => b.hidden = active !== 3);
            nav.querySelector("#cs-rev").textContent = u.projectRevision();
        };
    }
    Studio.install = install;
})(Studio || (Studio = {}));
// Ratings are per physical item. Only thermal POWER derating is interpolated.
// A rating or a missing estimate never silently becomes a zero measurement.
var Studio;
(function (Studio) {
    Studio.stressAxes = ["V", "pk", "rms", "W"];
    const fraction = { V: "fv", pk: "fi", rms: "fi", W: "fp" };
    function validStress(input) {
        if (!Studio.record(input) || Object.keys(input).length > 600)
            return false;
        return Object.entries(input).every(([key, set]) => /^p_[a-zA-Z0-9_.-]{1,125}$/.test(key) && Studio.record(set) &&
            Object.entries(set).every(([k, x]) => typeof x === "number" && Number.isFinite(x) && (["hot", "start", "max"].includes(k) ? x >= -273.15 && x <= 2000 :
                ["fv", "fi", "fp"].includes(k) ? x > 0 && x <= 100 :
                    ["manualV", "manualPk", "manualRms", "extra", "r"].includes(k) ? x >= 0 && x < 1e10 :
                        ["V", "pk", "rms", "W"].includes(k) && x > 0 && x < 1e10)) &&
            (set.start === undefined || typeof set.max === "number" && typeof set.start === "number" && set.start < set.max)
            && !(typeof set.manualPk === "number" && typeof set.manualRms === "number" && set.manualRms > set.manualPk));
    }
    Studio.validStress = validStress;
    function stressReport(items, points, config, ambient) {
        const skipped = points.filter(p => p.error || !(typeof p.mu === "number" && p.mu < 1 - 1e-9));
        const sums = points.map(() => 0), count = points.map(() => 0);
        const rows = items.map(item => {
            const custom = config[item.key] || {}, s = { ...item.base, ...custom }, hot = s.hot ?? ambient;
            const tempScale = s.start != null && s.max != null ? Math.min(1, Math.max(0, (s.max - hot) / (s.max - s.start))) : 1;
            const values = points.map((p, j) => {
                if (p.error || !(typeof p.mu === "number" && p.mu < 1 - 1e-9))
                    return {};
                const z = { ...p.data[item.id] };
                if (z.V == null && custom.manualV != null)
                    z.V = custom.manualV;
                if (z.pk == null && custom.manualPk != null)
                    z.pk = custom.manualPk;
                if (z.rms == null && custom.manualRms != null)
                    z.rms = custom.manualRms;
                if (z.rms != null && s.r != null)
                    z.W = (z.W ?? 0) + z.rms * z.rms * s.r * 1e-3;
                if (s.extra != null)
                    z.W = (z.W ?? 0) + s.extra;
                if (z.W != null && !z.bound && Number.isFinite(z.W)) {
                    sums[j] += item.n * z.W;
                    count[j] += item.n;
                }
                return z;
            });
            const checks = Studio.stressAxes.map(axis => {
                const rated = s[axis], factor = s[fraction[axis]] ?? 100;
                let at = -1, applied = null, known = 0;
                values.forEach((value, j) => {
                    const a = value[axis];
                    if (typeof a === "number" && Number.isFinite(a)) {
                        known++;
                        if (applied === null || a > applied) {
                            at = j;
                            applied = a;
                        }
                    }
                });
                const thermal = axis === "W" ? tempScale : axis === "V" ? item.curve?.v ?? 1 : axis === "rms" ? item.curve?.i ?? 1 : 1;
                const allowed = rated == null ? null : rated * thermal * factor / 100;
                const ratio = applied == null || allowed == null ? null : allowed === 0 ? (applied > 0 ? Infinity : 0) : applied / allowed;
                return { axis, at, applied: applied, rated, factor, thermal, allowed, ratio, known };
            });
            const overT = s.max !== undefined && hot > s.max;
            const worst = checks.filter(a => a.ratio !== null).sort((a, b) => b.ratio - a.ratio)[0];
            const over = overT || !!worst && worst.ratio > 1 + 1e-10;
            const bound = values.some(x => x.bound);
            const nominal = bound ? null : (values[0]?.W ?? null);
            const incomplete = checks.some(a => a.known !== points.length || a.rated == null) || s.max == null || !!skipped.length;
            const status = over ? "Over limit" : !worst ? "Unrated" : incomplete ? "Partial" : "Within limits";
            return { ...item, s, custom, hot, tempScale, nominal, checks, over, overT, worst, bound, status, incomplete };
        });
        const nominal = points[0]?.error || !count[0] ? null : sums[0];
        const highest = sums.reduce((a, b, i) => count[i] && (a < 0 || b > sums[a]) ? i : a, -1);
        return { rows, skipped, sums, count, highest, nominal, over: rows.filter(x => x.over).length, unrated: rows.filter(x => !x.worst).length };
    }
    Studio.stressReport = stressReport;
})(Studio || (Studio = {}));
var Studio;
(function (Studio) {
    Studio.defaultLimits = { initial: 0.1, bonding: 0.2, ppm: 25, ambient: 25, min: -25, max: 75, eol: {} };
    Studio.resistors = new Set(["R1", "R2", "Ru", "Rpu", "RLED", "Rd", "Rdf", "Rcl", "Rh", "Rdv", "Rfs", "Rsh", "Rrt", "Rtop", "Rbot", "Rslp", "Rosc", "Rdu", "Rdl", "Rtn", "Rdrp", "Rpf", "Rpg", "Rgl", "Rgk", "Rgu", "Rgd", "Rdh", "Ren1", "Ren2", "Rdg", "RLL"]);
    function tempCost(a, mode) {
        const dt = mode === "cold" ? a.ambient - a.min : mode === "hot" ? a.max - a.ambient : Math.max(a.ambient - a.min, a.max - a.ambient);
        return dt * a.ppm / 10000;
    }
    Studio.tempCost = tempCost;
    function validProfile(x, keys) {
        if (!Studio.record(x) || !Studio.record(x.eol))
            return false;
        if (Object.keys(x).some(k => k !== "held" && !Object.hasOwnProperty.call(Studio.defaultLimits, k)))
            return false;
        if (!Object.keys(Studio.defaultLimits).every(k => k === "eol" || Number.isFinite(x[k])))
            return false;
        const a = x;
        if (a.held !== undefined && (!Array.isArray(a.held) || a.held.length > 128 || !a.held.every(k => typeof k === "string" && (k === "kr" || Object.hasOwnProperty.call(keys, k)))))
            return false;
        if (a.min < -273.15 || a.max > 1500 || a.ambient < a.min || a.ambient > a.max || Math.min(a.ppm, a.initial, a.bonding) < 0 || a.ppm > 100000)
            return false;
        const cost = a.initial + a.bonding + tempCost(a);
        return cost < 100 && Object.entries(a.eol).every(([k, v]) => (k === "kr" || Object.hasOwnProperty.call(keys, k)) && Number.isFinite(v) && v >= 0 && v + ((Studio.resistors.has(k) || k === "Ri") ? cost : 0) < 100);
    }
    Studio.validProfile = validProfile;
    // The existing solver multiplies independent factor pairs. Normalize the second
    // pair so that the specified absolute worst-case resistor terms add at each end.
    function resistanceLimits(a, mode, eol = 0) {
        const i = a.initial / 100, t = (a.initial + a.bonding + tempCost(a, mode) + eol) / 100;
        return [[1 - i, 1 + i], [(1 - t) / (1 - i), (1 + t) / (1 + i)]];
    }
    Studio.resistanceLimits = resistanceLimits;
    function applyLimits(k, base, a, mode, custom) {
        const life = a.eol[k] ?? 0;
        if (!custom && Studio.resistors.has(k))
            return resistanceLimits(a, mode, life);
        if (!life)
            return base;
        return [[...base[0]], [base[1][0] * (1 - life / 100), base[1][1] * (1 + life / 100)]];
    }
    Studio.applyLimits = applyLimits;
})(Studio || (Studio = {}));
// SIMPLIS loop comparison. The solver receives the negative return at the selected injection point.
// Keep the exact model's crossover and gain-margin solvers shared with the dashboard.
var StudioTrace;
(function (StudioTrace) {
    const maxBytes = 4_000_000, maxPoints = 10_000;
    const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
    const wrap = (degrees) => degrees - 360 * Math.floor((degrees + 180) / 360);
    // The column roles, tap, sign and revision must agree before any rows can be shown.
    function labels(fields, expected) {
        const [freq = "", gain = "", phase = ""] = fields;
        const hz = /^(?:freq(?:uency)?[ _/\[(]*)?([kmM]?hz)[\])]?\s*$/i.exec(freq);
        if (fields.length !== 3 || (!hz && !/^freq(?:uency)?$/i.test(freq)))
            throw Error("Use three columns in order. Label frequency in Hz, kHz or MHz, gain in dB and phase in degrees.");
        const unit = hz?.[1] || "Hz";
        const scale = /^k/i.test(unit) ? 1000 : unit.startsWith("M") ? 1e6 : unit.startsWith("m") ? .001 : 1;
        const tagged = /^(Tm|Divider(?: V2)?)(?:_(VCA|FBM|V1|OUT)_(VC|FBT)_([a-z]+)_([0-9A-F]{8}))?_(dB|deg)$/i;
        const a = tagged.exec(gain), b = tagged.exec(phase);
        if (a || b || [gain, phase].some(s => /^(?:Tm|Divider(?: V2)?)_(?:OUT|V1|VCA|FBM|[^_]+_(?:VC|FBT)_)/i.test(s))) {
            if (!a || !b || a[6]?.toLowerCase() !== "db" || b[6]?.toLowerCase() !== "deg" ||
                a.slice(1, 6).join("|").toUpperCase() !== b.slice(1, 6).join("|").toUpperCase())
                throw Error("Gain and phase must share the same Studio metric, injection point, circuit and revision in dB, degrees order.");
            if (scale !== 1)
                throw Error("Keep Studio prediction frequencies in Hz.");
            const [, kind = "", ret, drive, model, rev] = a;
            const command = kind.toLowerCase() === "tm";
            const location = ret && drive ? (ret + "/" + drive).toUpperCase() : command ? "VCA/VC" : "divider";
            if (expected) {
                if ((expected.drive === "VC") !== command || ret && location !== expected.ret + "/" + expected.drive)
                    throw Error("Different injection point. The file uses " + location + " and this comparison uses " + expected.ret + "/" + expected.drive + ".");
                if (model && model.toLowerCase() !== expected.model.toLowerCase())
                    throw Error("Different simulation circuit. The file uses " + model + " and this comparison uses " + expected.model + ".");
                if (rev && rev.toUpperCase() !== expected.revision.toUpperCase())
                    throw Error("Different design or operating point. Reopen revision " + rev + " or export a fresh trace.");
            }
            return { scale, unit, analytical: kind + (rev ? " · " + rev : " · no revision"), fixed: "studio" };
        }
        let tap = "", fixed;
        for (const s of [gain, phase]) {
            const compact = s.toUpperCase().replace(/\s/g, "").replace(/−/g, "-")
                .replace(/V\((VCA|VC|FBM|V1|OUT|FBT)\)/g, "$1").replace(/-1\*/g, "-");
            const ratio = /(?:^|[^A-Z0-9_])(-?)((?:VCA|VC|FBM|V1|OUT|FBT)\/(?:VCA|VC|FBM|V1|OUT|FBT))(?![A-Z0-9])/.exec(compact);
            if (!ratio)
                continue;
            const location = ratio[2], sign = ratio[1] ? "studio" : "raw";
            if (expected && location !== expected.ret + "/" + expected.drive)
                throw Error("Different injection point. The trace header says " + location + ". This circuit uses " + expected.ret + "/" + expected.drive + ".");
            if (tap && (location !== tap || sign !== fixed))
                throw Error("Gain and phase have conflicting probe ratios or signs.");
            tap = location;
            fixed = sign;
        }
        if (!/(?:^|[^a-z])db(?:[^a-z]|$)/i.test(gain) || !/(?:°|(?:^|[^a-z])deg(?:ree)?s?(?:[^a-z]|$))/i.test(phase)
            || /rad(?:ian)?s?|deg|°/i.test(gain) || /rad(?:ian)?s?|(?:^|[^a-z])db(?:[^a-z]|$)/i.test(phase))
            throw Error("Order the columns as frequency, gain in dB and phase in degrees. Convert other units before importing.");
        return { scale, unit, fixed };
    }
    function decode(text, expected) {
        const rows = [];
        let header;
        let lineNumber = 0;
        for (const line of text.split(/\r\n?|\n/)) {
            ++lineNumber;
            const t = line.trim();
            if (!t || /^[#*]/.test(t))
                continue;
            const fields = t.split(/[,;\t]/.test(t) ? /[,;\t]/ : /\s+/, 4)
                .map(v => v.trim().replace(/^"([^"]*)"$/, "$1").trim());
            const [first = "", gain = "", phase = ""] = fields;
            if (!rows.length && !header && !numeric.test(first) && !numeric.test(gain) && !numeric.test(phase)) {
                header = labels(fields, expected);
                continue;
            }
            const f = Number(first) * (header?.scale ?? 1), db = Number(gain), deg = Number(phase);
            if (fields.length !== 3 || !fields.every(x => numeric.test(x)) || !(f > 0 && Number.isFinite(f))
                || Math.abs(db) > 1e5 || Math.abs(deg) > 1e8)
                throw Error("Check row " + lineNumber + ". Expected frequency in Hz, gain in dB and phase in degrees.");
            rows.push([f, db, deg]);
            if (rows.length > maxPoints)
                throw Error("Limit the trace to 10,000 frequency points.");
        }
        rows.sort((a, b) => a[0] - b[0]);
        if (rows.length < 2 || rows.some(([f], i) => rows[i - 1]?.[0] === f))
            throw Error("Select a single sweep with at least two distinct frequencies and no duplicates.");
        return { rows, analytical: !!header?.analytical, prediction: header?.analytical, fixed: header?.fixed, unit: header?.unit ?? "Hz" };
    }
    function parse(text) { return decode(text).rows; }
    StudioTrace.parse = parse;
    // Studio CSVs carry the specific return, drive, circuit and revision.
    // A plain instrument trace is still allowed. Its origin is unknown.
    async function readSweep(file, expected) {
        if (file.size > maxBytes)
            throw Error("Use a three-column trace under 4 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le"
            : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
        const text = new TextDecoder(encoding).decode(bytes);
        return decode(text, expected);
    }
    StudioTrace.readSweep = readSweep;
    async function read(file) {
        return (await readSweep(file)).rows;
    }
    StudioTrace.read = read;
    // Signed PM is 180° + unwrapped phase. The smallest angular clearance may
    // occur at a different (even rising) crossing than the first falling one.
    function crossingRows(crossings) {
        const rows = (crossings ?? []).map(([f, pm, slope]) => ({
            f, pm, phase: pm - 180, direction: slope === "down" ? "falling" : "rising",
            clearance: Math.abs(pm - 360 * Math.round(pm / 360))
        }));
        const first = rows.find(row => row.direction === "falling");
        const closest = rows.reduce((best, row) => !best || row.clearance < best.clearance ? row : best, null);
        return { rows, first, closest };
    }
    StudioTrace.crossingRows = crossingRows;
    // Advance along the shorter phase arc. A separate starting branch lets the
    // graph overlay a partial sweep on the reference without changing the CSV.
    function continuous(rows, previous) {
        return rows.map(([f, db, phase]) => {
            previous = previous === undefined ? phase : previous + wrap(phase - previous);
            return [f, db, previous];
        });
    }
    // Imported gain is linear in dB versus log-frequency between adjacent points.
    // Follow the same negative starting phase branch as the exact solver.
    function importedCrossings(rows) {
        const crossings = [];
        let previous = rows[0];
        if (!previous)
            return crossingRows(crossings);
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
    function sweep(text, fs, phases) {
        const ac = /^\.AC\s+DEC\s+(\d+)\s+(\S+)\s+(\S+)/im.exec(text);
        const n = Number(ac?.[1]), lo = Number(ac?.[2]), hi = Number(ac?.[3]);
        if (!Number.isFinite(fs) || fs <= 0 || !Number.isSafeInteger(phases) || phases < 1)
            throw Error("The switching period or number of clock phases is invalid.");
        if (!(n > 0 && Number.isSafeInteger(n) && lo > 0 && hi > lo && Number.isFinite(hi)))
            throw Error("The comparison circuit needs a valid .AC DEC sweep in Hz.");
        const count = Math.floor(n * Math.log10(hi / lo) + 1e-8) + 1;
        if (count > maxPoints)
            throw Error("The analytical sweep exceeds 10,000 frequency points.");
        const valid = (f) => f > 0 && f >= lo * (1 - 1e-7) && f <= hi * (1 + 1e-7)
            && !(phases > 1 && f >= fs / 2 * (1 - 1e-8));
        const base = Array.from({ length: count }, (_, j) => lo * 10 ** (j / n)).concat(hi);
        return { lo, hi, valid, base, density: n };
    }
    // This is a gain multiplier for loss of sampled stability, independent of
    // the phase crossings of the measured fundamental. Failure is non-fatal.
    function sampledMargin(model) {
        try {
            const [k, f] = model.gainMargin(500);
            if (k === Infinity)
                return Infinity;
            return Number.isFinite(k) && k > 0 && Number.isFinite(f) && f > 0
                ? { db: 20 * Math.log10(k), f } : null;
        }
        catch {
            return null;
        }
    }
    // Subtract Bode margins only when the shared band contains exactly one
    // phase crossover on each trace. Never compare a clipped sweep to a global minimum.
    function pairMargins(analytical, measured, lo, hi) {
        if (!measured || measured.all.length !== 1)
            return null;
        const band = (analytical?.all ?? []).filter(q => q.f >= lo * (1 - 1e-9) && q.f <= hi * (1 + 1e-9));
        const reference = band[0];
        if (band.length !== 1 || !reference)
            return null;
        return { reference, difference: measured.db - reference.db };
    }
    function analytical(engine, model, netlist, period, phases) {
        const fs = 1 / period;
        const { lo, hi, valid, base, density } = sweep(netlist, fs, phases);
        // Cover the actual AC band, including the wide sweep. Alternating-cycle
        // responses are meaningful only below half the clock frequency.
        const top = phases > 1 ? Math.min(hi, fs * .499999) : hi;
        const n = Math.max(240, Math.ceil(80 * Math.log10(top / lo)));
        // Match the workbench's resonance search. A plain logarithmic grid can
        // skip both sides of a narrow peak and leave no sign change to refine.
        const log = Array.from({ length: n + 1 }, (_, i) => lo * Math.pow(top / lo, i / n));
        const grid = engine.withRings(engine.withRings(log, model, true), model, false);
        const info = (which) => crossingRows(engine.crossover(model, { which, npts: n, f: grid }).all.filter(([f]) => valid(f)));
        const tmi = info("Tm"), tvi = info("Tv");
        const gm = engine.tmGainMargin(model, lo, phases > 1 ? Math.min(hi, fs * .499999) : hi);
        const sampled = sampledMargin(model);
        const roots = tmi.rows.map(r => r.f);
        // Keep at least four frequency intervals inside the tightest pair for
        // the suggested simulator setting. This is a sampling guide only.
        const gaps = roots.slice(1).map((right, i) => {
            const left = roots[i];
            return { left, right, count: base.filter(f => f > left && f < right).length,
                perDecade: Math.floor(4 / Math.log10(right / left)) + 1 };
        });
        const narrowest = gaps.sort((a, b) => b.perDecade - a.perDecade)[0];
        // Retain the peak, not just the two roots. Sample between consecutive
        // crossings and keep the same model frequencies in the plot and CSV.
        const extra = roots.slice(1).flatMap((right, i) => {
            const left = roots[i];
            return Array.from({ length: 15 }, (_, j) => left * (right / left) ** ((j + 1) / 16));
        });
        const detail = roots.flatMap(f => Array.from({ length: 41 }, (_, i) => f * (1 + (i - 20) / 400)));
        const frequencies = base.concat(grid, extra, detail, roots, tvi.rows.map(r => r.f), gm?.all.map(q => q.f) ?? [])
            .filter(valid).sort((a, b) => a - b)
            .filter((f, i, list) => f > (list[i - 1] ?? 0) * (1 + 1e-10));
        function response(f) {
            const z = model.Tm(engine.jw(f));
            const db = 20 * Math.log10(z.abs()), phase = wrap(z.arg() * 180 / Math.PI);
            if (!Number.isFinite(db) || !Number.isFinite(phase))
                throw Error("No finite analytical response at " + engine.show(f, "Hz"));
            return [f, db, phase];
        }
        const data = frequencies.map(response);
        if (data.length > maxPoints)
            throw Error("The refined trace exceeds 10,000 samples. Narrow the AC sweep.");
        if (data.length < 2)
            throw Error("There are too few points in the AC sweep.");
        const refs = continuous(data);
        const stable = model.stable?.() ?? true;
        function compare(samples, convention) {
            if (convention !== "studio" && convention !== "raw")
                throw Error("Select a valid imported phase convention.");
            const flip = convention === "raw" ? 180 : 0;
            const measured = [], delta = [];
            for (const [f, gain, phase] of samples) {
                if (!valid(f))
                    continue;
                // Evaluate the exact solution at every measured frequency, not at a nearby grid point.
                const [, db, angle] = response(f), a = wrap(phase + flip);
                measured.push([f, gain, a]);
                delta.push([f, db, angle, gain, a, gain - db, wrap(a - angle)]);
            }
            const first = measured[0], last = measured[measured.length - 1];
            if (!first || !last || measured.length < 2)
                throw Error("At least two frequencies must be inside the reference sweep.");
            const worst = (i) => {
                const row = delta.reduce((a, b) => Math.abs(b[i]) > Math.abs(a[i]) ? b : a);
                return { f: row[0], absolute: Math.abs(row[i]) };
            };
            const phaseConflict = delta.every(row => Math.abs(row[6]) > 150);
            // Test coverage against the analytical response at the *actual*
            // imported frequencies. Never fill a gap with analytical samples.
            const hidden = roots.slice(1).flatMap((right, i) => {
                const left = roots[i];
                if (first[0] > left * (1 + 1e-8) || last[0] < right * (1 - 1e-8))
                    return [];
                return measured.some(([f]) => f > left * (1 + 1e-8) && f < right * (1 - 1e-8)) ? [] : [{ left, right }];
            });
            const phaseGap = measured.find((r, i) => i > 0 && Math.abs(wrap(r[2] - measured[i - 1][2])) > 150)?.[0];
            const unresolved = phaseConflict || hidden.length > 0 || !!phaseGap;
            const imported = unresolved ? null : engine.traceGainMargin(measured);
            const paired = unresolved ? null : pairMargins(gm, imported, first[0], last[0]);
            const overlay = continuous(measured, refs.find(([f]) => f >= first[0] * .999)?.[2]);
            return { delta, overlay, imported, paired, phaseConflict, hidden, phaseGap, unresolved,
                partial: roots.some(f => f < first[0] * (1 - 1e-8) || f > last[0] * (1 + 1e-8)),
                crossings: unresolved ? crossingRows([]) : importedCrossings(measured),
                worstDb: worst(5), worstDeg: worst(6), skipped: samples.length - measured.length };
        }
        return { fs, lo, hi, valid, density, narrowest, tmi, tvi, gm, sampled, stable, data, refs, compare };
    }
    StudioTrace.analytical = analytical;
})(StudioTrace || (StudioTrace = {}));
// The saved view stores identifiers only. Never accept waveform samples from a project file.
var Studio;
(function (Studio) {
    Studio.savedChannels = (raw) => Array.isArray(raw) ?
        [...new Set(raw.filter((s) => typeof s === "string" && /^[a-zA-Z]\w{0,25}(?:\/[a-zA-Z]\w{0,25})?$/.test(s)))].slice(-6) : [];
    Studio.signal = (signals, id) => Object.prototype.hasOwnProperty.call(signals, id) ? signals[id] : undefined;
    function difference(signals, plus, minus) {
        const a = Studio.signal(signals, plus), b = Studio.signal(signals, minus);
        if (!a || !b || a.unit !== "V" || b.unit !== "V" || a.isolated || b.isolated)
            throw Error("Choose two node voltages. Internal control signals have no common reference here.");
        if (a.domain !== b.domain)
            throw Error("These nodes are on opposite sides of an isolation barrier. Select two nodes with the same return.");
        if (plus === minus || a === b || a.y === b.y)
            throw Error("Those points share a node. Select a different negative terminal.");
        if (!a.y.length || a.y.length !== b.y.length)
            throw Error("The node waveforms do not share a time base.");
        const y = Float64Array.from(a.y, (v, i) => v - b.y[i]);
        if (!y.every(Number.isFinite))
            throw Error("No finite waveform for this voltage pair.");
        return { name: a.name + " − " + b.name, unit: "V", domain: a.domain, isolated: true, y };
    }
    Studio.difference = difference;
    function scopeRecords(raw, ids) {
        const probes = { ...raw }, channels = [];
        for (const key of Studio.savedChannels(ids)) {
            if (key.includes("/")) {
                const [p, m] = key.split("/");
                try {
                    probes[key] = difference(raw, p, m);
                }
                catch {
                    continue;
                }
            }
            const probe = Studio.signal(probes, key);
            if (probe && !channels.some(id => probes[id] === probe || probes[id]?.name === probe.name))
                channels.push(key);
        }
        return { probes, channels };
    }
    Studio.scopeRecords = scopeRecords;
    // At a discontinuity the cursor takes the state immediately after the event.
    // At the last sample of the record it stays on the final interval.
    function instant(list, t) {
        return list.find(s => s.t0 <= t && t < s.t1) ?? (t >= 0 ? list[list.length - 1] : list[0]);
    }
    Studio.instant = instant;
})(Studio || (Studio = {}));
// Navigation, part search and local comparison controls. The UI can rebuild the active
// page while a worker is running, so result selection looks up the live workspace.
var Studio;
(function (Studio) {
    const partLabels = {
        RL: "DCR · Inductor winding", Rwi: "DCR · Winding sense", L: "L · Power inductor", Vg: "VIN · Input supply",
        Io: "Load · Output current", C: "COUT · Output capacitor bank", Ccer1: "MLCC · Ceramic bank", Rsh: "Rs · Current shunt",
        Lf: "Lf · Second-stage inductor", Cf: "Cf · Second-stage capacitor", Rfs: "Rf · Sense filter", Cfs: "Cf · Sense filter",
        R2: "R2 · Compensation resistor", C1: "C1 · Compensation capacitor", C2: "C2 · Compensation pole",
        Ccl: "Ccl · Clamp capacitor", Ri: "Current sensing", Se: "Slope compensation", driver: "Gate driver",
        controller: "PWM controller", switches: "Power switches", rectifiers: "Output rectifiers", Np: "Power transformer",
        Rtop: "Feedback · Top resistor", Rbot: "Feedback · Bottom resistor"
    };
    function partName(k, label) { return partLabels[k] || label.split(" · ")[0] || k; }
    Studio.partName = partName;
    const tagWords = {
        C: "capacitors quantity esr esl bulk count", Ccer1: "ceramic cap count quantity esr esl", L: "inductance ripple",
        RL: "dc resistance copper loss winding", Rwi: "dc resistance copper", Rsh: "sense resistor shunt", Lf: "post filter dcr",
        R2: "compensator feedback error amplifier", controller: "controller ic phases", switches: "transistor mosfet gan"
    };
    const aliases = { need: "specifications voltage load frequency phases converter topology", real: "EPC Renesas IC losses", current: "slope ramp current sensing", diagram: "transfer functions", plant: "input impedance AC", voltage: "bode gain margin phase margin crossover stability compensation", impedance: "PDN ESR ESL capacitor bank target output impedance", worst: "tolerances Monte Carlo corners", report: "export print pdf BOM csv Python MATLAB" };
    function installWorkbench(u) {
        const h = u.h, B = u.wbButton;
        const close = (d) => B("Close", () => d.close(), ".btn");
        u.sizing = () => {
            if (!u.S.design || !u.R.v)
                return;
            const fixed = !!u.S.design.fixed;
            const d = u.dialog("Component sizing", h("p", fixed ?
                "Parts are held. New targets keep the fitted values. You can still edit individual parts." :
                "Auto sizing is on. Changing one input can resize other parts, including the feedback network. The Changes tab lists those adjustments."), h("div.cs-tip", h("strong", "Changing one part at a time"), h("p", "Set a baseline, then hold the fitted parts. Bank totals and operating results still update. Resume auto sizing to keep manual overrides and recalculate the rest.")), h("div.row", B(fixed ? "Resume auto sizing" : "Hold fitted parts", () => { d.close(); if (fixed)
                u.unfix();
            else
                u.fix(); }, ".btn.main"), B("Review baseline", () => { d.close(); document.getElementById("wb-changes")?.click(); }, ".btn")));
            d.append(close(d));
            d.classList.add("cs-action");
        };
        u.openChecks = () => {
            if (!u.S.design)
                return;
            const body = h("div.cs-audit-rows"), status = h("p.dim"), d = u.dialog("Design checks", status, body);
            d.classList.add("cs-checks");
            d.append(close(d));
            const revision = u.projectRevision(), link = (id) => () => { d.close(); u.go(id); };
            let seen = "";
            function refresh() {
                if (!d.open)
                    return;
                const checks = u.reviewChecks(), state = u.cornerState;
                const key = JSON.stringify([checks, state]);
                if (seen === key)
                    return;
                if (revision !== u.projectRevision()) {
                    d.close();
                    return;
                }
                seen = key;
                const order = ["bad", "warn", "info", "ok"], labels = ["Needs attention", "Advisories", "Notes", "Passed"];
                status.textContent = state === "pending" ? "Checking input and load corners… Results update here." : state === "complete" ? "Line and load checks complete. Run Worst case separately to include component tolerances." : state === "failed" ? "Corner analysis failed. " + u.cornerError : "Only available model checks are shown.";
                if (state === "complete" && checks.some(q => q.text.startsWith("**Tolerance search**")))
                    status.textContent = "Line and load checks complete. Tolerance results are listed separately below.";
                const focus = document.activeElement?.dataset.check;
                const open = Array.from(body.querySelectorAll("details"), g => g.open);
                body.replaceChildren();
                for (const [i, rank] of order.entries()) {
                    const list = checks.filter(q => q.ok === rank);
                    if (!list.length)
                        continue;
                    const group = h("details", { "data-group": rank, open: open[body.childElementCount] ?? (i < 2 || list.length === checks.length) }, h("summary", labels[i] + " · " + list.length));
                    list.forEach((q, j) => {
                        const line = h("div.cs-rule", h("div", { html: u.rich(q.text) }));
                        const button = B(Studio.tools[q.page] || q.page, link(q.page), ".link");
                        button.dataset.check = rank + j;
                        line.append(button);
                        group.append(line);
                    });
                    body.append(group);
                }
                if (!checks.length)
                    body.append(h("p", "No checks are available for the current design."));
                if (focus)
                    body.querySelector('[data-check="' + focus + '"]')?.focus({ preventScroll: true });
            }
            refresh();
            const timer = window.setInterval(refresh, 500);
            d.addEventListener("close", () => clearInterval(timer), { once: true });
        };
        u.showVitals = () => {
            const d = u.dialog("Operating point");
            const rows = h("div.cs-point");
            for (const btn of Array.from(document.querySelectorAll("#vitals button.wb-stat,#vitals button.wb-bias"))) {
                const b = B("", () => { d.close(); btn.click(); }, ".btn");
                for (const el of Array.from(btn.children))
                    b.append(el.cloneNode(true));
                rows.append(b);
            }
            const checks = B("Design checks", () => { d.close(); u.openChecks(); }, ".btn");
            const refresh = () => {
                const status = document.querySelector("#vitals .cs-status");
                checks.textContent = status?.getAttribute("aria-label") || "Design checks";
                checks.className = "btn cs-alert " + (status?.classList.contains("bad") ? "bad" : status?.classList.contains("warn") ? "warn" : "");
            };
            refresh();
            const timer = window.setInterval(refresh, 500);
            d.addEventListener("close", () => clearInterval(timer), { once: true });
            d.append(rows, checks, close(d));
        };
        u.findItem = (mode = "all") => {
            if (document.querySelector("dialog[open]"))
                return;
            const search = document.createElement("input");
            search.type = "search";
            search.placeholder = "Find a part, tool or action";
            search.autocomplete = "off";
            search.setAttribute("aria-label", search.placeholder);
            const rows = h("div.cs-find-rows"), count = h("small", { role: "status" }), tabs = h("div.cs-find-tabs"), dlg = u.dialog("Find in Converter Studio", search, tabs, rows, h("div.cs-find-foot", count, h("span", "↑ ↓   Select     Enter   Open     Esc   Close")));
            dlg.classList.add("cs-find");
            dlg.querySelector("h3").append(B("Close", () => dlg.close(), ".link"));
            const items = [];
            const ready = !!u.R.v, available = !!u.S.design;
            if (ready)
                items.push({ name: "VOUT · Output setpoint", keywords: "output voltage Vo", hint: "Requirements", group: "Parts", go: () => u.jumpPart("Vo", "VOUT · Output setpoint") });
            if (ready)
                for (const part of u.listParts()) {
                    const { label, key } = part;
                    const name = partName(key, label);
                    items.push({ name, keywords: key + " " + label + " " + (tagWords[key] ?? "") + " " + (part.terms ?? ""), hint: label === name ? "In circuit" : label, group: "Parts", go: () => u.jumpPart(key, label) });
                }
            for (const [name, ids] of Studio.areas)
                for (const id of ids) {
                    if (!ready && id !== "need")
                        continue;
                    if (!available)
                        continue;
                    items.push({ name: Studio.tools[id], hint: name, keywords: aliases[id], group: "Tools", go: () => u.go(id) });
                }
            function action(name, hint, go, keys) { items.push({ name, hint, go, keywords: keys, group: "Actions" }); }
            if (ready) {
                action("SIMPLIS export", "Schematic, netlist and loop comparison", u.goSim, "Renesas bode gain compare import trace startup");
                action("Compare injections", "Loop phase, probe locations and margins", u.injections, "divider command Tv Tm raw signed 180 degrees frequency Bode");
                action("Design checks", "Advisories and limits", u.openChecks, "warnings violations");
                action("Component sizing", "Hold parts or resume automatic sizing", u.sizing, "freeze lock manual fixed");
                action("Equations and notebook", "Selected component", () => u.learnBook(u.W.part), "learn formulas");
                action("Review baseline", "Compare or restore", () => document.getElementById("wb-changes")?.click(), "changes");
            }
            action("Load example", "Eight complete projects", u.showExamples, "sample tutorial four phase 4-phase 4 phase " + u.exampleNames);
            action("New design", "Choose a topology", () => u.go("choose"));
            action("Open project", "From a file", u.openFile);
            if (available)
                action("Save project", "Download a local copy", u.saveProject);
            const views = [["all", "All"], ["parts", "Parts"], ["tools", "Tools & actions"]];
            if (mode === "parts" && !items.some(t => t.group === "Parts"))
                mode = "all";
            const buttons = views.map(([k, t]) => {
                const b = B(t, () => { mode = k; render(); search.focus(); });
                if (k === "parts" && !items.some(t => t.group === "Parts"))
                    b.hidden = true;
                tabs.append(b);
                return b;
            });
            let current = 0, options = [];
            function select(i) {
                if (!options.length)
                    return;
                current = (i + options.length) % options.length;
                options.forEach((b, n) => b.classList.toggle("active", current === n));
                options[current]?.scrollIntoView({ block: "nearest" });
            }
            function render() {
                buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(views[i][0] === mode)));
                const query = search.value.toLowerCase().trim(), terms = query.split(/\s+/);
                const matches = items.filter(q => mode === "all" || ((mode === "parts") === (q.group === "Parts"))).filter(q => terms.every(t => (q.name + " " + q.hint + " " + (q.keywords || "")).toLowerCase().includes(t)));
                if (query)
                    matches.sort((a, b) => Number(!a.name.toLowerCase().startsWith(query)) - Number(!b.name.toLowerCase().startsWith(query)));
                current = 0;
                rows.replaceChildren();
                options = matches.map((q, i) => {
                    const el = B("", () => { dlg.close(); q.go(); }, ".cs-option");
                    el.append(h("span", h("b", q.name), h("small", q.hint)), h("span", q.group));
                    el.onfocus = () => select(i);
                    rows.append(el);
                    return el;
                });
                if (!matches.length)
                    rows.append(h("p.dim", mode === "all" ? "No matches. Try a part reference or a tool name." : "No matches. Try searching All."));
                count.textContent = options.length + (options.length === 1 ? " result" : " results");
                select(0);
            }
            search.oninput = render;
            dlg.addEventListener("keydown", e => {
                if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    dlg.close();
                    return;
                }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    select(current + (e.key === "ArrowDown" ? 1 : -1));
                    search.focus({ preventScroll: true });
                }
                else if (e.key === "Enter" && e.target === search) {
                    e.preventDefault();
                    options[current]?.click();
                }
            });
            render();
            search.focus();
        };
        document.addEventListener("keydown", e => {
            if (document.querySelector("dialog[open]"))
                return;
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !e.altKey) {
                e.preventDefault();
                if (!e.repeat)
                    u.findItem();
            }
        });
    }
    Studio.installWorkbench = installWorkbench;
})(Studio || (Studio = {}));
// The numerical engine stays in JavaScript. The dispatcher owns transport, cancellation
// and ordering. A caller's lane name identifies the single calculation it still wants.
var Studio;
(function (Studio) {
    // Serialized into the offline worker. Keep this function independent of outer bindings.
    function serve(scope) {
        scope.onmessage = ({ data: { id, task, job } }) => {
            try {
                const done = scope.PCM.TASKS[task](job, (part, extra) => scope.postMessage({ id, part, extra }));
                scope.postMessage({ id, done });
            }
            catch (error) {
                scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
            }
        };
    }
    function isJob(value) {
        return typeof value === "object" && value !== null && !Array.isArray(value);
    }
    function isMessage(value) {
        if (typeof value !== "object" || value === null || !("id" in value) || typeof value.id !== "number")
            return false;
        if ("done" in value)
            return true;
        if ("error" in value)
            return typeof value.error === "string";
        return "part" in value && (typeof value.part === "number" || value.part === null);
    }
    function createWorkerPool(engine) {
        const lanes = new Map();
        let serial = 0;
        let script;
        const messageOf = (error) => error instanceof Error ? error.message : String(error);
        function terminate(lane) {
            const worker = lane.worker;
            if (!worker)
                return;
            lane.worker = undefined;
            worker.onmessage = worker.onmessageerror = worker.onerror = null;
            worker.terminate();
        }
        function remove(lane) {
            if (lanes.get(lane.name) !== lane)
                return;
            lanes.delete(lane.name);
            clearTimeout(lane.timer);
            terminate(lane);
        }
        function stop(name) {
            const lane = lanes.get(name);
            if (!lane)
                return;
            const pending = lane.active;
            lane.active = undefined;
            remove(lane);
            pending?.reject(new Error("replaced"));
        }
        function finish(lane, pending, reply) {
            if (lane.active !== pending)
                return;
            lane.active = undefined;
            if (lane.worker) {
                // Reuse the engine across rapid edits without retaining an idle worker for every view.
                lane.timer = setTimeout(() => { if (!lane.active)
                    remove(lane); }, 30000);
            }
            else
                remove(lane);
            if ("error" in reply)
                pending.reject(new Error(reply.error));
            else
                pending.resolve(reply.done);
        }
        function runLocally(lane, pending) {
            const { id, task, job } = pending.message;
            lane.timer = setTimeout(() => {
                if (lane.active !== pending)
                    return;
                try {
                    const done = engine.TASKS[task](job, (part, extra) => {
                        // On worker failure after partial delivery, avoid replaying earlier progress.
                        if (lane.active === pending && !pending.reported && pending.report) {
                            // verify() appends to dips after emitting its initial progress snapshot.
                            pending.report(part, typeof structuredClone === "function" ? structuredClone(extra) : extra);
                        }
                        if (lane.active !== pending)
                            throw new Error("replaced");
                    });
                    finish(lane, pending, { id, done });
                }
                catch (error) {
                    finish(lane, pending, { id, error: messageOf(error) });
                }
            }, 10);
        }
        function failed(lane, worker) {
            if (lane.worker !== worker)
                return;
            terminate(lane);
            if (lane.active)
                runLocally(lane, lane.active);
            else
                remove(lane);
        }
        function start(lane) {
            // Same bundled engine text as the page. No imports, fetch or separate worker file.
            script ??= new Blob(["self.PCM={parts:[]};[", engine.parts.map(String).join(",\n"),
                "].forEach(f=>f(self.PCM));(", String(serve), ")(self);"], { type: "text/javascript" });
            const url = URL.createObjectURL(script);
            let worker;
            try {
                worker = new Worker(url);
            }
            finally {
                URL.revokeObjectURL(url);
            }
            lane.worker = worker;
            worker.onmessage = ({ data }) => {
                const pending = lane.active;
                if (lane.worker !== worker || !pending)
                    return;
                if (!isMessage(data))
                    return failed(lane, worker);
                if (data.id !== pending.message.id)
                    return;
                if ("part" in data) {
                    pending.reported = true;
                    try {
                        pending.report?.(data.part, data.extra);
                    }
                    catch (error) {
                        terminate(lane);
                        finish(lane, pending, { id: data.id, error: messageOf(error) });
                    }
                }
                else
                    finish(lane, pending, data);
            };
            worker.onmessageerror = () => failed(lane, worker);
            worker.onerror = event => { event.preventDefault(); failed(lane, worker); };
            return worker;
        }
        function run(task, job, name, report) {
            return new Promise((resolve, reject) => {
                if (lanes.get(name)?.active)
                    stop(name);
                if (!Object.prototype.hasOwnProperty.call(engine.TASKS, task))
                    throw new Error("Unknown calculation");
                // Preserve the existing wire format. Snapshot before scheduling, even without workers.
                const copy = JSON.parse(JSON.stringify(job));
                if (!isJob(copy))
                    throw new Error("Invalid calculation inputs");
                const lane = lanes.get(name) ?? { name };
                clearTimeout(lane.timer);
                lanes.set(name, lane);
                const pending = { message: { id: ++serial, task, job: copy }, report, reported: false, resolve, reject };
                lane.active = pending;
                try {
                    (lane.worker ?? start(lane)).postMessage(pending.message);
                }
                catch {
                    terminate(lane);
                    runLocally(lane, pending);
                }
            });
        }
        return { run, stop, stopAll: () => lanes.forEach(lane => stop(lane.name)) };
    }
    Studio.createWorkerPool = createWorkerPool;
})(Studio || (Studio = {}));
