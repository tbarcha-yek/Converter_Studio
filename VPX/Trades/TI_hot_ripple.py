"""Independent hot-channel harmonic balance screen. Usage: python TI_hot_ripple.py"""
from pathlib import Path
from itertools import product
import csv
import json
import math

import numpy as np
from scipy.optimize import root

HERE = Path(__file__).resolve().parent
CONFIG = json.loads((HERE.parent / "Calculations/configs.json").read_text())
VOUT = {"1V8": 1.82283, "1V0": 1.01128, "0V9": 0.90998}
PHASE = {"1V8": "1 2 4 3", "1V0": "1 4", "0V9": "2 3"}
SHARES = {2: [(1, 1), (1.1, .9)],
          4: [(1, 1, 1, 1), (1.1, .9, 1.1, .9), (1.1, 1.1, .9, .9)]}
SAMPLES = 16384
CAP_CASES = tuple(product((.9, 1.1), (.5, 1.), (6.9, 9., 10.)))


def current(vin, vo, fs, amps, inductance, dcr, samples):
    """Positive-frequency series of a periodic phase, including each dead time."""
    dead = 50e-9 * fs

    def cycle(duty, initial):
        # Time is in switching periods. Both diodes stop at zero current.
        intervals = ((duty, vin - vo, .092), (dead, -.9 - vo, .030),
                     (1 - duty - 2 * dead, -vo, .080), (dead, -.9 - vo, .030))
        i, avg, start, parts = initial, 0., 0., []
        for index, (length, voltage, channel) in enumerate(intervals):
            diode = index in (1, 3)
            if diode and i < 0.:
                voltage = vin + .9 - vo
            alpha = (dcr + channel) / (fs * inductance)
            target = voltage / (dcr + channel)
            span = min(length, math.log1p(-i / target) / alpha) if diode else length
            step = (i - target) * math.expm1(-alpha * span)
            avg += target * span - step / alpha
            parts.append((start, span, i, target, alpha))
            i = 0. if diode and span < length else i + step
            start += length
        return i, avg, parts

    def residual(x):
        end, avg, _ = cycle(*x)
        return [end - x[1], avg - amps]

    guess = [vo / vin + .03, amps - vo * (1 - vo / vin) / (2 * inductance * fs)]
    x = root(residual, guess, tol=1e-11).x
    assert 0 < x[0] < 1 - 2 * dead and max(map(abs, residual(x))) < 1e-8
    z = 2j * math.pi * np.arange(1, samples // 2)
    result = np.zeros_like(z)
    # Analytic integration of i(t) exp(-j 2 pi n t) on each conduction segment.
    for start, span, i0, target, alpha in cycle(*x)[2]:
        dc = -np.expm1(-z * span) / z
        exp = -np.expm1(-(z + alpha) * span) / (z + alpha)
        result += np.exp(-z * start) * (target * dc + (i0 - target) * exp)
    return result


def transfer(c, vo, amps, fs, samples, cases):
    """One transfer function per bulk capacitance, ESR and MLCC case."""
    jw = 2j * math.pi * fs * np.arange(1, samples // 2)
    factors = np.asarray(cases, float)
    cb, rb, cm = (a[:, None] for a in factors.T)
    ybulk = c["nC"] / (rb * c["Rone"] + jw * 2e-9 + 1 / (jw * cb * c["Cone"]))
    ycer = c["own"]["ncer"] / (.003 + jw * .8e-9 + 1 / (jw * cm * 1e-6))
    return 1 / (amps / vo + ybulk + ycer)


def ripple(spectrum, impedance, samples):
    # Real inverse Fourier series. Drop the DC and Nyquist bins.
    out = np.zeros((len(impedance), samples // 2 + 1), complex)
    out[:, 1:-1] = spectrum * impedance
    return np.ptp(np.fft.irfft(out, axis=-1), axis=-1) * samples * 1e3


def combine(spectra, ratios, shares, samples):
    # Interleaving with exact fractional-period shifts.
    n = np.arange(1, samples // 2)
    return sum(spectra[r, s] * np.exp(-2j * np.pi * k * n / len(shares))
               for k, (r, s) in enumerate(zip(ratios, shares)))


def summarize(c, coil, selection):
    rail, n = c["id"][-3:], c["N"]
    vo, ln, dcr = VOUT[rail], coil[1] * 1e-6, coil[3] * 1.393e-3
    assert n == len(PHASE[rail].split()) and math.isclose(coil[8], .64)
    for load in (1., .5):
        amps = c["Io"] * load
        best, count = {}, {"matched": 0, "skewed": 0}

        def spectrum(r, s, samples):
            return current(vin, vo, fs, amps * s / n, ln * r, dcr, samples)

        for vin, ratio in product((5.7, 6.3), (.942, 1.074)):
            fs = c["Fs"] * ratio
            spectra = {(r, s): spectrum(r, s, SAMPLES)
                       for r, s in product((.64, 1.2), (.9, 1., 1.1))}
            z = transfer(c, vo, amps, fs, SAMPLES, CAP_CASES)
            for ratios in product((.64, 1.2), repeat=n):
                kind = "matched" if len(set(ratios)) == 1 else "skewed"
                for shares in SHARES[n]:
                    data = ripple(combine(spectra, ratios, shares, SAMPLES), z, SAMPLES)
                    count[kind] += len(data)
                    index = int(np.argmax(data))
                    if kind not in best or data[index] > best[kind][0]:
                        best[kind] = data[index], vin, fs, ratios, shares, CAP_CASES[index]
        for kind, (raw, vin, fs, ratios, shares, cap) in best.items():
            # Repeat each selected maximum at twice the Fourier cutoff and grid density.
            fine = 2 * SAMPLES
            spectra = {(r, s): spectrum(r, s, fine) for r, s in set(zip(ratios, shares))}
            z = transfer(c, vo, amps, fs, fine, [cap])
            pp = float(ripple(combine(spectra, ratios, shares, fine), z, fine)[0])
            assert abs(pp - raw) < .05
            limit = 1000 * c["dR"]
            yield dict(Rail=rail,Selection=selection,N_bulk=c["nC"],uF_each=round(c["Cone"]*1e6),ESR_mOhm_each=c["Rone"]*1e3,N_MLCC=c["own"]["ncer"],Inductor=coil[0],L_uH=coil[1],
                       L_match=kind,Load_A=amps,Cases=count[kind],Vin_V=vin,Vout_V=vo,
                       Phase_kHz=fs / 1000,Channels=PHASE[rail],
                       L_factors=" ".join(map(str,ratios)),I_factors=" ".join(map(str,shares)),
                       DCR_mOhm=round(dcr * 1000, 6),Bulk_C_factor=cap[0],Bulk_ESR_factor=cap[1],
                       MLCC_each_uF=cap[2],Ripple_mVpp=round(pp, 5),Limit_mVpp=round(limit, 4),
                       Margin_mV=round(limit - pp, 5),Screen="within" if pp <= limit else "exceeds",
                       Grid_change_mV=round(abs(pp - raw), 6))


def main():
    rows = []
    for c in CONFIG:
        if c["id"].endswith("1V0"):
            assert c["coil"][0] == "AE465PGA332MSH"
            # Rev 19 used the same inductors and a different output bank.
            old = dict(c, nC=1, Cone=1e-3, Rone=6e-3, own=dict(c['own'], ncer=3))
            rows.extend(summarize(old, old["coil"], "prior"))
        rows.extend(summarize(c, c["coil"], "selected"))
    assert len(rows) == 16
    with (HERE / "TI_hot_ripple.csv").open("w",newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    for row in rows:
        print(*(row[k] for k in ("Rail","Selection","L_match","Load_A","Ripple_mVpp","Grid_change_mV")))
    print("Total cases",sum(a["Cases"] for a in rows))


if __name__ == "__main__":
    main()
