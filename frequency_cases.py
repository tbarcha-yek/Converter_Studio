"""Open voltage-loop references for the worked examples in Pocketbook (13).

Printed references are transcriptions, independent of the analysis implementation.
The last decimal place sets an absolute half-digit tolerance, including scientific
notation for frequencies converted to Hz. Graphs have their own readout uncertainty.
Page numbers are the printed numbers in the book. No model is called here.
"""
from book_cases import _buck, _case, _isolated, _rounded


def extra_cases():
    """Additional operating points needed only for transfer-function checks."""
    result = []
    for us in (1, 2):
        design = _buck()
        design["parts"]["control"]["td"] = 1000*us
        result.append(_case(f"buck_td{us}", "§15.6, p. 111",
                            f"Buck · {us} µs turn-off delay", design,
                            "The comparator delay is included in the DC gain and pole."))
    result.append(_case("forward_1a", "§13.4, p. 86 · §26.8, p. 344",
                        "Two-switch forward · 22 V, 1 A", _isolated("two", io=1),
                        "The 1 A load puts the forward converter in discontinuous conduction."))
    for kind, label in (("push", "Push-pull"), ("doubler", "Push-pull with current doubler"),
                        ("pwm", "Hard-switched full bridge"), ("shift", "Phase-shifted full bridge")):
        result.append(_case(f"{kind}_36_light", "§20.6, p. 203", f"{label} · 36 V, 2.5 A",
                            _isolated(kind, vg=36, io=2.5), "High line at one quarter of rated load."))
    return result


_SELF_TEST = "§13.4, p. 86"
# Frequency in Hz, |Gvc| and |Gvg| in dB, each in pocket, refined, exact order.
_BUCK_DB = (
    (  100, "8.06 8.06 8.06",       "-40.72 -40.72 -40.83"),
    ( 1000, "0.64 0.63 0.63",       "-48.14 -47.97 -48.08"),
    ( 5000, "-12.19 -12.21 -12.21", "-60.98 -57.74 -57.77"),
    (20000, "-20.59 -20.62 -20.61", "-69.37 -55.60 -55.56"),
    (24900, "-22.32 -22.35 -22.36", "-71.11 -54.75 -54.72"),
    (40000, "-35.17 -35.17 -35.34", "-83.96 -58.10 -58.11"),
    (75300, "-33.80 -33.81 -33.84", "-82.59 -62.56 -62.56"),
)
# Control-to-output magnitudes, in V/V. The two forward scripts and the
# synchronous-rectifier script explicitly read the first point of a 1 Hz sweep.
_LOW_FREQUENCY = {
    # case           pocket  exact   Hz   reference
    "two":           ("6.34", "6.34", 1, "§18.11, p. 164"),
    "two_36":        ("6.15", "6.15", 1, "§18.11, p. 164"),
    "clamp":         ("6.11", "6.11", 1, "§19.11, p. 187"),
    "clamp_36":      ("6.04", "6.05", 1, "§19.11, p. 187"),
    "push":          ("5.72", "5.73", 0, "§20.11, p. 211"),
    "doubler":       ("5.61", "5.61", 0, "§20.11, p. 212"),
    "pwm":           ("5.72", "5.73", 0, "§20.11, p. 212"),
    "shift":         ("5.62", "5.61", 0, "§20.11, p. 212"),
    "push_36_light":    ("15.23", "15.25", 0, "§20.6, p. 203"),
    "doubler_36_light": ("14.25", "14.25", 0, "§20.6, p. 203"),
    "pwm_36_light":     ("15.22", "15.25", 0, "§20.6, p. 203"),
    "shift_36_light":   ("15.05", "15.25", 0, "§20.6, p. 203"),
    "sr_two":        ("6.35", "6.36", 1, "§21.11, p. 238"),
    "sr_reset":      ("6.35", "6.35", 0, "§21.10, p. 237"),
    "sr_clamp":      ("6.16", "6.18", 0, "§21.10, p. 237"),
    "sr_push":       ("5.73", "5.74", 0, "§21.10, p. 237"),
    "sr_doubler":    ("5.60", "5.60", 0, "§21.10, p. 237"),
    "sr_pwm":        ("5.73", "5.74", 0, "§21.10, p. 237"),
    "sr_shift":      ("5.65", "5.64", 0, "§21.10, p. 237"),
    "sr_shift_dbl":  ("5.57", "5.57", 0, "§21.10, p. 237"),
    "sr_reversal":   ("31.75", "31.84", 1, "§21.11, p. 238"),
}
# The self-test quotes the Kdc attribute, followed by |Exact.Gvc| at 0.1 Hz.
_KDC = {
    "boost": ("31.02", "31.01"), "bb": ("22.93", "22.92"),
    "fly_a": ("11.27", "11.25"), "fly_b": ("14.33", "14.31"),
    "fly_c": ("9.06", "9.04"), "buck_dcm": ("15.38", "15.39"),
    "forward_1a": ("28.97", "28.99"),
}
# The Gvc pole and zeros are hand-model features, not fitted from a sampled response.
_FEATURES = {
    "buck":     ("§11.3, p. 70",       dict(fp="455", fz="19.9e3")),
    "buck_td1": ("§15.6, p. 111",      dict(fp="465")),
    "buck_td2": ("§15.6, p. 111",      dict(fp="475")),
    "multi":    ("§17.8, p. 142",      dict(fp="5.84e3", fz="106e3")),
    "clamp":    ("§19.11, p. 187",     dict(kdc="6.12")),
    "clamp_36": ("§19.11, p. 187",     dict(kdc="6.05")),
    "boost":    ("§22.12, p. 260",     dict(fp="75.9", frz="16.4e3")),
    "boost_36": ("§22.5, p. 249",      dict(fp="99.7", frz="44.7e3", kdc="39.0")),
    "bb":       ("§23.10, p. 276",     dict(fp="98.8", frz="17.7e3")),
    "bb_36":    ("§23.3, p. 269",      dict(fp="98.3", frz="37.6e3", kdc="29.8")),
    "fly_a":    ("§24.11, p. 304",     dict(fp="196.8", frz="20.7e3")),
    "fly_a_36": ("§24.3, p. 285",      dict(fp="193", frz="42.7e3", kdc="14.32")),
    "fly_b":    ("§24.11, p. 304",     dict(fp="159.4")),
    "fly_c":    ("§24.12, p. 307",     dict(frz="27.0e3")),
    "buck_dcm": ("§26.13, p. 350",     dict(fp="27.4")),
    "forward_1a": ("§26.8, p. 344",    dict(fp="112")),
    "forward_dcm": ("§26.8, p. 344",   dict(fp="12.2", kdc="84.2")),
}
_EXACT_POLES = {
    "buck_dcm":    ("27.3", "§26.3, p. 335"),
    "two":         ("745",  "§26.8, p. 344"),
    "two_36":      ("768",  "§26.8, p. 344"),
    "forward_1a":  ("112",  "§26.8, p. 344"),
    "forward_dcm": ("12.2", "§26.8, p. 344"),
    "aux":         ("104",  "§26.12, p. 348"),
}
# Values digitized from vector paths. Each row is frequency in Hz followed by
# hand dB, hand degrees, exact dB, exact degrees. None skips a trace, including
# where a more precise number is already given in an adjacent table.
_GRAPHS = {
    "buck_dcm": ("Fig. 26.5, p. 337", "Diode buck at 0.2 A.", (
        (100, 12.2, -74, 12.2, -74),
        (1000, -7.5, -87, -7.5, -87),
        (10000, -26.6, -73, -26.6, -73))),
    "two": ("Fig. 18.5, p. 156", "Blue trace with parasitics.", (
        (1000, None, None, 11.6, -52),
        (10000, None, None, -6.3, -78),
        (30000, None, None, -14.1, -72))),
    "clamp": ("Fig. 19.4, p. 174", "Right panel with clamp damping.", (
        (1000, 11.1, -53, 11.1, -53),
        (10000, -8.3, -84, -8.3, -84),
        (30000, -16.1, -72, -16.1, -72))),
    "push": ("Fig. 20.3, p. 197", "Left panel with a center tap.", (
        (1000, None, -52, None, -52),
        (10000, -6.8, -80, -6.8, -80),
        (30000, -14.5, -78, -14.6, -78))),
    "doubler": ("Fig. 20.3, p. 197", "Right panel with a current doubler.", (
        (1000, 10.8, -52, 10.8, -52),
        (10000, -6.7, -87, -6.7, -87),
        (30000, -14.6, -104, -14.6, -104))),
    "boost": ("Fig. 22.5, p. 248", "22 V, 2 A traces.", (
        (1000, None, -89, None, -89),
        (10000, -11.1, -118, -11.1, -118),
        (30000, -14.7, -145, -14.7, -145))),
    "bb": ("Fig. 23.3, p. 268", "22 V, 1.5 A traces using output magnitude.", (
        (1000, 7.1, -87, 7.1, -87),
        (10000, -11.6, -117, -11.6, -117),
        (30000, -15.6, -145, -15.6, -145))),
    "fly_a": ("Fig. 24.4, p. 289", "Design A, 22 V, 2 A in CCM.", (
        (1000, 6.7, -82, 6.7, -82),
        (10000, -12.2, -113, -12.3, -113),
        (30000, -17.0, -141, -17.1, -141))),
    "fly_b": ("Fig. 24.4, p. 289", "Design B, 22 V, 2 A in DCM.", (
        (1000, 7.0, -81, 7.0, -81),
        (10000, -12.7, -90, -12.8, -90),
        (30000, -21.6, -92, -21.6, -92))),
}


def frequency_targets(case):
    """Return independent references for the selected, unedited example."""
    key, rows = case.key, []

    def add(reference, metric, text, f=0, method="pocket", channel="Gvc", note="", tol=None):
        origin = "Printed" if tol is None else "Graph"
        if tol is None:
            value, tol = _rounded(text)
        else:
            value = float(text)
        unit = {"db": "dB", "phase": "°", "fp": "Hz", "fz": "Hz", "frz": "Hz"}.get(metric)
        if unit is None:
            unit = "Ω" if channel in ("Zo", "Zin") else "V/V" if channel != "Ti" else ""
        rows.append(dict(channel=channel, method=method, f=f, metric=metric, value=value,
                         tol=tol, unit=unit, reference=reference, note=note, origin=origin))

    if key in _FEATURES:
        ref, features = _FEATURES[key]
        for metric, text in features.items():
            note = "Short-form gain of the active clamp." if key.startswith("clamp") else ""
            add(ref, metric, text, note=note)
    if key in _EXACT_POLES:
        value, ref = _EXACT_POLES[key]
        add(ref, "fp", value, method="exact",
            note="Dominant real pole from the open-loop characteristic multiplier.")
    if key in _LOW_FREQUENCY:
        pocket, exact, f, ref = _LOW_FREQUENCY[key]
        add(ref, "mag", pocket, f)
        add(ref, "mag", exact, f, "exact")
    if key in _KDC:
        hand, exact = _KDC[key]
        add(_SELF_TEST, "kdc", hand, note="Hand-model Kdc from the script.")
        add(_SELF_TEST, "mag", exact, 0.1, "exact",
            note="The self-test reads the exact low-frequency magnitude at 0.1 Hz.")
    if key == "buck":
        ref = "§11.3, p. 70"
        add(ref, "mag", "2.59")
        add(ref, "real", "0.0094", channel="Gvg")
        add(ref, "db", "-40.5", channel="Gvg")
        add(ref, "real", "0.855", channel="Zo", note="Output resistance R in parallel with Rx.")
        add(ref, "mag", "0.61", 25000, channel="Ti")
        add(ref, "db", "-4.3", 25000, channel="Ti")
        add("§8.1, Eq. (8.4), p. 48", "phase", "-180", 25000, channel="Ti",
            note="At half the switching frequency Ti is real and negative.")
        add("§8.2, p. 51", "phase", "-82", 5000, note="Complete model with mc = 1.5.")
        add("§14.8, p. 102", "real", "0.0093", method="exact", channel="Gvg",
            note="The book gives +9.3 mV/V at Se/Sf = 0.6.")
        add("§14.8, p. 102", "real", "0.86", method="exact", channel="Zo")
        for f, control, line in _BUCK_DB:
            for channel, series in (("Gvc", control), ("Gvg", line)):
                for method, val in zip(("pocket", "refined", "exact"), series.split()):
                    add(_SELF_TEST, "db", val, f, method, channel)
        for f, val in ((100, "5.04"), (5000, "4.86")):
            add(_SELF_TEST, "mag", val, f, "exact", "Zin", "Input impedance with the voltage loop open.")
        for f, val in ((1000, 34), (5000, -106), (10000, -125)):
            add("Fig. 8.1, p. 49", "phase", val, f, "pocket", "Ti",
                "Digitized from the common phase trace for all ramps.", tol=1.0)
        # Impedance plots have logarithmic vertical axes. Allow roughly 1.5%
        # for digitization, corresponding to half a point or less in the PDF.
        for f, val, uncertainty in ((1000, .355, .005), (5000, .080, .0012), (10000, .044, .0007)):
            add("Fig. 8.6, p. 54", "mag", val, f, "pocket", "Zo",
                "Digitized from the open-loop trace at mc = 1.5.", tol=uncertainty)
        for f, mag, phase in ((1000, 4.97, -180), (5000, None, -176), (10000, 4.54, -172)):
            note = "Digitized from the dashed peak current mode trace with the voltage loop open."
            if mag is not None:
                add("Fig. 25.3, p. 315", "mag", mag, f, "exact", "Zin", note, tol=.07)
            add("Fig. 25.3, p. 315", "phase", phase, f, "exact", "Zin", note, tol=1.0)
    elif key in ("buck_td1", "buck_td2"):
        gain, line = ("2.53", "-30.0") if key == "buck_td1" else ("2.48", "-25.6")
        add("§15.6, p. 111", "mag", gain)
        add("§15.6, p. 111", "db", line, channel="Gvg")
    elif key == "post":
        for method, val in (("pocket", "-19.19"), ("refined", "-19.22"), ("exact", "-19.21")):
            add(_SELF_TEST, "db", val, 15000, method, note="At the load after the damped second stage.")
    elif key == "multi":
        add("§17.8, p. 142", "mag", "1.37")
    elif key in ("push", "boost"):
        if key == "push":
            ref = "§20.12, p. 214"
            sweep = ((1000, "10.87", "10.86"), (15000, "-10.05", "-10.06"),
                     (50000, "-16.50", "-16.54"), (90000, "-24.45", "-24.44"))
        else:
            ref = "§22.12, p. 260"
            add("§22.11, p. 259", "fz", "66e3")
            sweep = ((100, "25.46", "25.46"), (1000, "7.42", "7.42"),
                     (4000, "-4.34", "-4.34"), (16000, "-13.43", "-13.44"),
                     (50000, "-13.83", "-13.90"))
        for f, hand, exact in sweep:
            add(ref, "db", hand, f)
            add(ref, "db", exact, f, "exact")
    elif key == "bb":
        add("§23.9, p. 275", "fz", "71e3")
    elif key in ("fly_a", "fly_b"):
        add("§24.4, p. 289", "real", "0.17" if key == "fly_a" else "0.013", channel="Gvg")
    elif key == "forward_dcm":
        add("§26.8, p. 344", "mag", "84.2", method="exact",
            note="36 V, 0.1 A. This comparison retains the single decimal place printed in the table.")
    if key in _GRAPHS:
        ref, panel, readings = _GRAPHS[key]
        note = "Digitized from the plotted curve. " + panel
        for f, pd, pp, ed, ep in readings:
            for method, db, phase in (("pocket", pd, pp), ("exact", ed, ep)):
                if db is not None:
                    add(ref, "db", db, f, method, note=note, tol=0.25)
                if phase is not None:
                    add(ref, "phase", phase, f, method, note=note, tol=1.0)
    return rows
