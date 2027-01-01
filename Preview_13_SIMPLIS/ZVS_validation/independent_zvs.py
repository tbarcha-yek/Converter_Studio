"""Independent SciPy check for the five symmetric PSFB ZVS experiments.

Run python independent_zvs.py [--root REPO] [--continuous] [B D1 D2 D3 D4]
with NumPy and SciPy. Default mode integrates each deck's PWLC table.
--continuous integrates the per-device Coss curve in the deck header.
Reads only the *_ZVS_flat.net files. Writes CSV to stdout. Each row covers
one direction. The other direction follows by half-cycle symmetry.

This is a power-stage boundary-value solve. The mean-output condition fixes
the phase shift. It assumes ideal regulation and does not test the control
loop, convergence to the periodic solution, startup or stability. The parser
is specific to the paired decks, not a general SIMPLIS interpreter.
"""
import argparse
import csv
from pathlib import Path
import re
import sys

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq, minimize_scalar, root


CASES = ("B", "D1", "D2", "D3", "D4")


def deck_path(repo, case):
    base = "B_PSFB_22V" if case == "B" else "D_PSFB_350V"
    name = base if case in ("B", "D1") else case + "_PSFB_350V"
    return repo / "Preview_13_SIMPLIS" / base / (name + "_ZVS_flat.net")


def check(test, message):
    if not test:
        raise ValueError(message)


def solve(deck, continuous=False):
    text = deck.read_text(encoding="ascii")
    lines = [row.split() for row in text.splitlines() if row and row[0] not in "*+"]
    parts = {p[0]: p for p in lines if not p[0].startswith(".")}
    models = {p[1]: p for p in lines if p[0] == ".MODEL"}

    def number(name, pos=3):
        return float(parts[name][pos])

    def field(tokens, key):
        return float(next(t.split("=")[1] for t in tokens if t.startswith(key + "=")))

    def ic(name):
        return field(parts[name], "IC")

    def pwlr(name):
        p = models[parts[name][3]]
        check(p[2] == "VPWLR" and field(p, "NSEG") == 2 and field(p, "Y1") == 0,
              f"Unexpected {name} characteristic")
        knee = field(p, "X1")
        return (knee, (field(p, "X2") - knee) / field(p, "Y2"),
                (field(p, "X0") - knee) / field(p, "Y0"))

    # Parse the symmetric switch, reverse diode and secondary rectifier paths.
    sw = models[parts["S_QA"][5]]
    ron, roff = field(sw, "RON"), field(sw, "ROFF")
    vsd, rsd, rsd_off = pwlr("!R_REV_QA")
    vf, rd, rd_off = pwlr("!R_DA")
    bias = number("R_NUM_A")
    for leg in "ABCD":
        check(number("R_NUM_" + leg) == bias and models[parts["S_Q" + leg][5]] == sw
              and pwlr("!R_REV_Q" + leg) == (vsd, rsd, rsd_off), "Asymmetric bridge")
    tx = parts["!T$TX1"]
    n = field(tx, "N2") / field(tx, "N1")
    rx = number("R_NUM1")
    lk, rs = number("L_IA"), number("R_S_IA")
    check(field(tx, "N2") == field(tx, "N3") and number("L_IB") == lk
          and number("R_S_IB") == rs and pwlr("!R_DB") == (vf, rd, rd_off),
          "Asymmetric secondary")
    lr, rp, lm = number("L_IP"), number("R_S_IP"), number("L_IM")
    lo, rl = number("L_IL"), number("R_S_IL")
    co, rc, load = number("C_VC"), number("R_S_VC"), number("R_RLOAD")
    vbus, ref, rin = number("V_VG", 4), number("V_REF", 4), number("R_IN")
    target = ref * (1 + rin / number("R_BOT"))
    check(parts["I_STEP"][3] == "DC" and number("I_STEP", 4) == 0, "Disable load step")

    # PWLC table is Q(v), not C(v). State is nC, independent variable ns.
    model = parts["!C_ZVS_P1"][3]
    check(parts["!C_ZVS_P2"][3] == model and models[model][2] == "PWLC",
          "Mismatched midpoint charge tables")
    table = re.search(r"^\.MODEL " + re.escape(model) + r" PWLC .*\n((?:^\+ .*\n)+)", text, re.M)
    grid = np.array([[float(x), float(y) * 1e9] for x, y in
                     re.findall(r"X\d+=(\S+) Y\d+=(\S+)", table[1])])
    volts, charge = grid.T
    rail = np.interp(vbus, volts, charge)
    check(len(grid) == field(models[model], "NSEG") + 1 and min(np.diff(volts)) > 0
          and min(np.diff(charge)) > 0 and np.allclose(volts+volts[::-1], vbus)
          and np.allclose(charge+charge[::-1], rail) and np.interp(0, volts, charge) == 0,
          "Check charge table and symmetry")

    if continuous:
        # Change the independent midpoint states from nC to volts. This
        # avoids using Studio's inverse-charge algorithm in the reference.
        # At either rail freeze the pair's summed differential capacitance.
        pairs = re.findall(r"\(([0-9.eE+-]+),([0-9.eE+-]+)\)", text.split("!T$TX1")[0])
        check(len(pairs) >= 2, "Missing per-device (volts,pF) points")
        cv, cp = np.asarray(pairs, dtype=float).T
        check(cv[0] == 0 and cv[-1] >= vbus and min(np.diff(cv)) > 0 and min(cp) > 0,
              "Check header Coss curve")
        cuts = np.append(cv[cv < vbus], vbus)
        caps = np.interp(cuts, cv, cp)
        # Two devices per node. Convert pF*V to nC.
        check(np.isclose(np.dot(caps[1:]+caps[:-1], np.diff(cuts))*1e-3, rail),
              "Charge table and Coss header disagree")

        def midpoint_c(v):
            v = min(vbus, max(0., v))
            return 1e-3*(np.interp(v, cv, cp) + np.interp(vbus-v, cv, cp))  # nF

    span = vbus if continuous else rail

    def voltage(state):
        return state if continuous else np.interp(state, charge, volts)

    def midpoint_ic(part):
        v = ic(part)
        return v if continuous else np.interp(v, volts, charge)

    # Derive both dead times from each half-cycle's timing components.
    period = 1e9 / field(parts["V_CK"], "FREQ")
    slope = number("G_TT", 5) * field(models["G_SRFF"], "VOH") / number("C_TT") * 1e-9
    ce = [1e9 * field(parts[f"V_CE_{i}"], "DELAY") for i in range(4)]
    tl = [number(f"V_TL_{i}", 4) / slope for i in range(4)]
    lag, lead = ce[1]-ce[0], tl[1]-tl[0]
    check(min(lag, lead) > 0 and np.allclose([ce[2]-ce[0], ce[3]-ce[2], tl[3]-tl[2]],
                                             [period, lag, lead]), "Check gate sequence")

    # State is [ia, ib, im, vc, q1, q2, vp, integrated output error].
    # q1 and q2 are replaced by V1 and V2 in continuous mode.
    # KCL gives IL=ia+ib and IP=im+n*(ia-ib)+vp/R_NUM1. Differentiating
    # the second relation accounts for the finite transformer shunt.
    def primary(y):
        return y[2] + n * (y[0]-y[1]) + y[6] / rx

    def equations(g1, g2):
        # +1 high side, -1 low side, 0 neither. Reverse paths stay connected.
        def branch(on):
            return 1/(ron if on else roff) + 1/bias

        def current(v, g):
            return v*g + (v+vsd)/(rsd if v < -vsd else rsd_off)

        h1, l1 = branch(g1 == 1), branch(g1 == -1)
        h2, l2 = branch(g2 == 1), branch(g2 == -1)

        def f(t, y):
            a, b, m, vc, q1, q2, vp, _ = y
            ip, il = primary(y), a+b
            v1, v2 = voltage(q1), voltage(q2)
            dq1 = current(vbus-v1, h1) - current(v1, l1) - ip
            dq2 = current(vbus-v2, h2) - current(v2, l2) + ip
            if continuous:
                dq1 /= midpoint_c(v1)
                dq2 /= midpoint_c(v2)
            out = (vc + rc*(il + ref/rin)) / (1 + rc*(1/load + 1/rin))
            dvc = (il - out/load - (out-ref)/rin) / co
            # Add and subtract the two winding KVLs, keeping each diode's
            # finite off slope. Reverse current is allowed by these decks.
            va = n*vp - (out + rl*il + vf + (rs + (rd if a >= 0 else rd_off))*a)
            vb = -n*vp - (out + rl*il + vf + (rs + (rd if b >= 0 else rd_off))*b)
            common = (va + vb) / (lk + 2*lo)
            diff = (va - vb) / lk
            dm = vp / lm
            dip = (v1 - v2 - rp*ip - vp) / lr
            dvp = rx * (dip - dm - n*diff)
            return [(common+diff)*5e-10, (common-diff)*5e-10, dm*1e-9, dvc*1e-9,
                    dq1, dq2, dvp*1e-9, (out-target)/period]

        return f

    system = [equations(0, -1), equations(1, -1), equations(1, 0), equations(1, 1)]

    def measurement(sol, k):
        j = 4 + k//2
        end = sol.t[-1]
        # Both transitions in this half-cycle turn on the high-side device.
        def raw(t):
            return vbus - voltage(sol.sol(t)[j])

        v = vbus - voltage(sol.y[j])
        crossings = np.flatnonzero((v[1:] <= 0) & (v[:-1] > 0))
        first = None
        if len(crossings):
            i = crossings[0]
            first = brentq(raw, sol.t[i], sol.t[i+1])
        i = np.argmin(v)
        tm = sol.t[i]
        if 0 < i < len(v)-1:
            tm = minimize_scalar(raw, method="bounded", bounds=(sol.t[i-1], sol.t[i+1]),
                                 options={"xatol": 1e-10}).x
        return ["lagging" if k == 0 else "leading", end, (-1 if k == 0 else 1)*primary(sol.y[:, 0]),
                raw(end), max(0, raw(end)), first, raw(tm), tm, *sol.y[:2, -1]]

    def propagate(x, report=None):
        a, b, m, vc, time, q1, q2, vp = x
        y = np.array([a, b, m, vc, q1, q2, vp, 0])
        for k, duration in enumerate((lag, time-lag, lead, period-time-lead)):
            check(duration > 0, "Overlapping gate commands")
            sol = solve_ivp(system[k], (0, duration), y, method="LSODA",
                            rtol=5e-10, atol=[1e-11, 1e-11, 1e-12, 1e-11, 1e-10, 1e-10, 3e-6, 1e-12],
                            dense_output=report is not None and k % 2 == 0)
            check(sol.success, sol.message)
            if report is not None:
                if not continuous:
                    check(np.min(sol.y[4:6]) >= charge[0] and np.max(sol.y[4:6]) <= charge[-1],
                          "Charge outside table")
                if k % 2 == 0:
                    report.append(measurement(sol, k))
            y = sol.y[:, -1]
        # Half-cycle symmetry swaps secondaries, complements midpoint voltages
        # and reverses primary quantities. VC repeats and mean Vout is regulated.
        return np.array([y[0]-b, y[1]-a, 100*(y[2]+m), 1e4*(y[3]-vc), 10*y[7],
                         y[4]+q1-span, y[5]+q2-span, y[6]+vp])

    # ICs and timing capacitor initialize the solver only. Scale independent
    # coordinates and residuals for the finite-difference Jacobian.
    initial = np.array([ic("L_IA"), ic("L_IB"), ic("L_IM"), ic("C_VC"),
                        period - ic("C_TT")/slope, midpoint_ic("!C_ZVS_P1"),
                        midpoint_ic("!C_ZVS_P2"), 0.0])
    scale = np.array([1, 1, .01, 1, 1000, 1, 1, 1])

    def errors(z):
        return propagate(initial + scale*z)

    def jacobian(z):
        h = 1e-4
        return np.column_stack([(errors(z+d)-errors(z-d))/(2*h) for d in h*np.eye(len(z))])

    result = root(errors, np.zeros(len(initial)), jac=jacobian, tol=1e-6)
    orbit = initial + scale*result.x
    rows = []
    error = np.max(np.abs(propagate(orbit, rows)))
    check(error < 2e-6, f"Shooting residual {error} exceeds tolerance. {result.message}")
    return [[orbit[4], *row, error] for row in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="Repository root")
    parser.add_argument("--continuous", action="store_true",
                        help="Use the header Coss(v) curve instead of PWLC charge segments")
    parser.add_argument("cases", nargs="*", help="One or more of " + ", ".join(CASES))
    args = parser.parse_args()
    repo = args.root or next((p for p in Path(__file__).resolve().parents
                              if (p / "Preview_13_SIMPLIS").is_dir()), Path.cwd())
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(["case", "midpoint_law", "lead_off_ns", "leg", "gap_ns", "directed_A", "raw_VDS_V",
                     "residual_V", "arrival_ns", "min_raw_VDS_V", "time_to_min_ns",
                     "ia_before_gate_A", "ib_before_gate_A", "max_scaled_closure_error"])
    for case in args.cases or CASES:
        if case not in CASES:
            parser.error("Unknown experiment " + case)
        for row in solve(deck_path(repo, case), args.continuous):
            writer.writerow([case, "continuous" if args.continuous else "PWLC",
                             *(f"{v:.10g}" if isinstance(v, (float, np.floating)) else v
                               for v in row)])
        sys.stdout.flush()


if __name__ == "__main__":
    main()
