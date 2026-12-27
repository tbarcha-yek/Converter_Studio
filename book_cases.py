"""Editable checks against printed numbers in Peak Current-Mode Control, edition (13).

The references use the page numbers printed in the book. Each design is built from the
published inputs. This module deliberately never calls a model to obtain a reference.
A decimal string sets both the expected value and its last significant place. For an
analytical equality or a mode use _fixed. The expected pairs are (value, absolute
tolerance), with the same units as the respective companion-model attributes.
"""
from dataclasses import dataclass
from decimal import Decimal
from math import tau

from design import make, validate


@dataclass(frozen=True)
class Case:
    key: str
    reference: str
    design: dict
    expected: dict
    note: str = ""


def _rounded(text, scale=1.0):
    """Nearest printed digit, with unit conversion applied to both limits."""
    number = Decimal(text)
    return float(number) * scale, 0.5 * 10.0 ** number.as_tuple().exponent * scale


def _fixed(value):
    return value, 0.0 if isinstance(value, bool) else max(abs(value), 1e-12) * 1e-12


def _case(key, reference, title, d, note="", **values):
    d["title"] = title
    expected = {k: _rounded(v) if isinstance(v, str) else v for k, v in values.items()}
    return Case(key, reference, validate(d), expected, note)


def _stage(top, variant, vg, vo, io, fs, ri, se, uf, esr, *, limit=.9, td=50, tb=150,
           rect="Diode", options=(), phases=1, secondary="center"):
    d = make(top, variant, phases, secondary, rect, options)
    p = d["parts"]
    p["vg"]["v"] = vg
    p["load"].update(vo=vo, io=io, watts=vo*io, type="Resistive")
    p["control"].update(fs=fs, ri=ri, se=se, td=td, tb=tb, limit=limit, tf=0)
    if top in ("forward", "push", "bridge"):
        p["control"].update(vsd=2, rsd=20)
    p["c1"].update(uf=uf, esr=esr, qty=1)
    if "reset" in p:
        p["reset"].update(vf=0, rf=0)
    return d


def _buck(*, multi=False, post=False, io=5):
    vo = 5
    if post:
        # §16.11 gives V1=5 V, R=1 ohm and RLf=3 milliohms. The editor targets the load.
        vo = io = 5 / 1.003
    if multi:
        d = _stage("buck", "multi", 5, .8, 40, 500, .05, 0, 1500, 1,
                   td=0, tb=0, rect="MOSFET", phases=4)
    else:
        d = _stage("buck", "single", 11, vo, io, 50, .33, 26.4, 400, 20,
                   td=0, tb=0, rect="MOSFET" if post else "Diode",
                   options=("post", "rc2") if post else ())
    p = d["parts"]
    for i in range(1, d["phases"] + 1):
        p[f"q{i}"].update(ron=0, dead=0)
        p[f"d{i}"].update(ron=0, vf=0, rf=0, dead=0)
        p[f"l{i}"].update(uh=.33 if multi else 37.5, dcr=0)
    if post:
        p["lf"].update(uh=1, dcr=3)
        p["cf1"].update(uf=100, esr=5)
        p["rc2"].update(uf=220, ohm=.1)
        p["control"]["sense"] = "Split"
    return d


def _isolated(kind, *, sr=False, vg=22, io=10, options=()):
    """Chapters 18–21 share a 5 V output and a 200 kHz comparator clock."""
    clamp = kind == "clamp"
    bridge = kind in ("pwm", "shift", "shift_dbl")
    doubler = kind in ("doubler", "shift_dbl")
    shift = kind in ("shift", "shift_dbl")
    if kind in ("two", "reset", "half", "clamp"):
        top = "forward"
        variant = "reset" if kind == "half" else kind
        n, llk, rs, ri, se, limit = .7, 100, 5, .1, 16 if sr else 22, .48
        if kind == "half":
            n, se, limit = .52, 19, .64
        if clamp:
            n, llk, rs, ri, se, limit = .5, 60, 3, .14, 39 if sr else 47, .68*22/vg
            options = ("clamp_rc",)
    else:
        top, variant = ("bridge", "shift" if shift else "pwm") if bridge else ("push", "center")
        n, llk, rs, ri, se, limit = .375, 30, 3, .2, 40 if sr else 46, .9
        if doubler:
            n, llk, rs, se = .75, 120, 6, 15 if sr else 18
        if shift:
            options = ("resonant",)
    d = _stage(top, variant, vg, 5, io, 200, ri, se, 470, 8, limit=limit,
               rect="GaN FET" if sr else "Diode", options=options,
               secondary="doubler" if doubler else "center")
    p = d["parts"]
    p["xfmr"].update(n=n, lm=250, llk=llk, rp=20, rs=rs)
    if variant == "reset":
        p["xfmr"]["nr"] = .5 if kind == "half" else 1
    for key in ("q1", "q2", "q3", "q4"):
        if key in p:
            # The bridge has two series channels. Rpri=20+25+25=70 milliohms.
            p[key].update(ron=25 if bridge else 30, dead=30 if shift or clamp else 0)
    for key in ("d1", "d2"):
        p[key].update(vf=.5, rf=10, ron=4, dead=20 if sr else 0)
    for key in ("l1", "l2"):
        if key in p:
            p[key].update(uh=22 if doubler else 6.8, dcr=12 if doubler else 5)
    if clamp:
        # The example specifies total Rcl=100 milliohms. Split it between Q2 and Ccl.
        p["q2"]["ron"] = 90
        p["clamp"].update(uf=.1, esr=10)
        p["clamp_rc"].update(uf=1, ohm=39)
    if shift:
        p["resonant"].update(uh=1, dcr=0)
    return d


def _indirect(top, io, vg=22):
    if top == "boost":
        vo, ri, se, uf, esr, uh, dcr = 48, .15, 57, 200, 12, 47, 20
    else:
        vo, ri, se, uf, esr, uh, dcr = 28, .2, 70, 150, 15, 56, 25
    d = _stage(top, "single", vg, vo, io, 200, ri, se, uf, esr)
    p = d["parts"]
    p["l1"].update(uh=uh, dcr=dcr)
    p["q1"].update(ron=25, dead=0)  # 15 mΩ switch plus 10 mΩ sense resistor
    p["d1"].update(vf=.6, rf=20)
    return d


def _flyback(letter, vg=22):
    n, lm, llk, ri, se, uf, esr, rpri, rsec = {
        "A": (2/3, 60, 600, .25, 48, 220, 10, 80, 20),
        "B": (2/3, 8, 160, .15, 0, 330, 6.7, 50, 10),
        "C": (1, 36, 360, .25, 45, 220, 10, 100, 20),
    }[letter]
    two = letter == "C"
    d = _stage("fly", "two" if two else "single", vg, 12, 2, 200, ri, se, uf, esr)
    p = d["parts"]
    # Use the book's total primary resistance. The split is illustrative.
    p["xfmr"].update(n=n, lm=lm, llk=llk, rp=rpri - (40 if two else 20), rs=rsec)
    p["q1"].update(ron=20, dead=0)
    p["d1"].update(vf=.5, rf=20)
    if two:
        p["q2"].update(ron=20, dead=0)
    else:
        p["clamp"].update(uf=.1, ohm=1000, vf=0)
    return d


def cases():
    """Fresh documents on every call so edits in the studio never change a fixture."""
    out = []
    add = out.append
    yes, no = _fixed(True), _fixed(False)
    add(_case("buck", "§11.3, p. 70 and §16.1, p. 112", "Buck · 11 V to 5 V, 5 A", _buck(),
              "Ideal devices. The ramp corresponds to mc = 1.5.",
              D=_fixed(5/11), Sn="52800", Sf="44000", mc="1.50", mcDp="0.818",
              dIL="1.45", Qp="1.00", Vc="2.13", Gvc0="2.59", vout_pp="28.6e-3"))
    add(_case("post", "§§16.10–11, pp. 124–126", "Buck · Damped output filter", _buck(post=True),
              "The first bank is at 5 V with a 1 Ω load. ff excludes the RC branch. "
              "Qf includes it and uses the stationary points of the filter magnitude response.",
              Vo=_fixed(5), VL="4.985", ff="15.9e3", Qf="1.64", fQf="9.3e3", vout_pp="2.54e-3"))
    add(_case("multi", "§17.8, p. 142", "Buck · Four phases, 0.8 V at 40 A", _buck(multi=True),
              "Ripple, peak and slopes refer to a single phase.",
              D="0.16", dIL="4.07", Ipk="12.04", Vc="0.60", Sn="636e3", Sf="121e3",
              Qp="0.94", mcDp="0.84", ton="320e-9", Gvc0="1.37", isum_pp="1.75",
              iin_ac_rms="4.89", vout_pp="1.66e-3"))
    add(_case("two", "§§18.9, 18.11, pp. 161–164", "Forward · Two switches", _isolated("two"),
              "The primary path includes two 30 mΩ switches and 20 mΩ of copper.",
              D="0.392", exact_D="0.393", Von="9.17", Voff="5.65", De="0.381",
              dIL="2.57", Im="0.17", Q1_peak="8.07", Qp="0.99", Sn="94.4e3", Sf="58.2e3",
              Sm="8.8e3", Gvc0="6.34"))
    add(_case("reset", "§18.10, p. 163 and §21.10, p. 237", "Forward · Equal reset winding",
              _isolated("reset"), "Nr = Np. The four-digit value is the diode row on p. 237.",
              exact_D="0.3889"))
    add(_case("half", "§§18.10–11, pp. 163–164", "Forward · Half-turns reset winding",
              _isolated("half"), "Nr/Np = 0.5 and Ns/Np = 0.52.",
              D="0.521", Dreset=_fixed(2/3), Q1_peak="6.0"))
    add(_case("clamp", "§§19.10–11, pp. 185–187", "Forward · Damped active clamp",
              _isolated("clamp"), "Rcl is 100 mΩ in total. Q2 and capacitor ESR use a 90/10 mΩ split.",
              D="0.5326", exact_D="0.5325", Vcl="25.1", Dcl="0.461", De="0.523",
              tc="47e-9", Q1_peak="5.55", dIL="1.98", Qp="1.01", Kdc="6.12", Gvc0="6.11",
              D1_blocking="13"))
    add(_case("push", "§§20.11–12, pp. 210–214", "Push-pull · Center tap", _isolated("push"),
              "The clock is 200 kHz. Each primary switch operates at 100 kHz.",
              D="0.6957", exact_D="0.6957", tc="16.3e-9", Q1_peak="4.14",
              mS="1.020", mm="0.197", Qp="0.99", dIL="1.27", Kdc="5.72", Gvc15k_dB="-10.05"))
    bridge_note = "The two conducting switches share 50 mΩ equally. The primary winding adds 20 mΩ."
    add(_case("doubler", "§§20.11–12, pp. 212–214", "Push-pull · Current doubler",
              _isolated("doubler"), "Each branch uses 22 µH and 12 mΩ.",
              D="0.6996", exact_D="0.700", tc="29e-9", Q1_peak="4.53",
              Von="10.61", Voff="5.64", Qp="1.01", Kdc="5.61"))
    add(_case("pwm", "§20.11, p. 212", "Full bridge · Hard PWM, center tap",
              _isolated("pwm"), bridge_note,
              D="0.698", exact_D="0.698", tc="16e-9", Q1_peak="4.14",
              Von="2.46", Voff="5.60", Kdc="5.72"))
    add(_case("shift", "§20.11, pp. 212–213", "Full bridge · Phase shift, center tap",
              _isolated("shift"), bridge_note,
              D="0.773", exact_D="0.772", tc="354e-9", Q1_peak="4.13",
              Von="2.38", Voff="5.60", Qp="0.99", Kdc="5.62"))
    add(_case("shift_dbl", "§20.11, p. 213 and §21.10, p. 237",
              "Full bridge · Phase shift, current doubler", _isolated("shift_dbl"),
              "The four-digit duty comes from the diode row on p. 237. " + bridge_note,
              exact_D="0.7875"))

    # All eight columns of §21.10. Values are printed in V, ns and mV.
    synchronous = [
        # kind, title, hand D, exact D, Qp, Von, Voff, tc, Vdt, Gvc(0)
        ("two", "Forward · Two switches", "0.3562", "0.3563", "1.01", "9.72", "5.09", "50", "38", "6.35"),
        ("reset", "Forward · Reset winding", "0.3529", "0.3529", "1.00", "9.87", "5.09", "50", "38", "6.35"),
        ("clamp", "Forward · Active clamp", "0.4827", "0.4825", "1.01", "5.70", "5.09", "40", "34", "6.16"),
        ("push", "Push-pull · Center tap", "0.6291", "0.6291", "0.99", "3.05", "5.07", "14", "11", "5.73"),
        ("doubler", "Push-pull · Doubler", "0.6330", "0.6330", "0.99", "11.17", "5.09", "26", "14", "5.60"),
        ("pwm", "Full bridge · Hard PWM", "0.6313", "0.6313", "0.99", "3.02", "5.07", "14", "11", "5.73"),
        ("shift", "Full bridge · Phase shift", "0.7046", "0.7046", "1.00", "2.93", "5.07", "313", "62", "5.65"),
        ("shift_dbl", "Phase shift · Doubler", "0.7192", "0.7191", "1.00", "10.77", "5.09", "345", "68", "5.57"),
    ]
    for kind, title, duty, exact, qp, on, off, tc, vdt, gain in synchronous:
        add(_case("sr_" + kind, "§21.10, p. 237", title + " · GaN SR", _isolated(kind, sr=True),
                  "GaN rectifiers with 4 mΩ channels, 20 ns dead time and a 2 V + 20 mΩ reverse path.",
                  D=duty, exact_D=exact, Qp=qp, Von=on, Voff=off,
                  tc=_rounded(tc, 1e-9), Vdt=_rounded(vdt, 1e-3), Gvc0=gain))
    add(_case("sr_reversal", "§21.11, p. 238", "Forward · GaN SR at 1 A",
              _isolated("two", sr=True, io=1), "Current reverses during synchronous conduction.",
              D="0.3249", exact_D="0.3250", rev=yes, tc=_fixed(0), Vdt="-7.7e-3", Gvc0="31.75"))

    path_note = "Q1 resistance includes 15 mΩ in the switch and 10 mΩ in the shunt."
    add(_case("boost", "§§22.11–12, pp. 258–260", "Boost · 48 V at 2 A", _indirect("boost", 2),
              path_note, D="0.5515", exact_D="0.5515", IL="4.46", L1_peak="5.10", Von="21.80",
              Voff="26.81", Qp="1.01", wrz=_rounded("16.4", tau*1e3),
              wp=_rounded("75.9", tau), Kdc="31.02", ic_rms="2.2", vout_pp="73e-3"))
    add(_case("bb", "§§23.9–10, pp. 275–276", "Inverting buck-boost · −28 V at 1.5 A",
              _indirect("bb", 1.5), path_note, D="0.5688", exact_D="0.5688", IL="3.48",
              L1_peak="4.03", Vap="50.6", Qp="1.00", wrz=_rounded("17.7", tau*1e3),
              wp=_rounded("98.8", tau), Kdc="22.93", ic_rms="1.7", vout_pp="72e-3"))
    light_note = "Only the exact switching model supplies the DCM duty. " + path_note
    add(_case("boost_dcm", "§22.12, p. 260", "Boost · 0.2 A DCM", _indirect("boost", .2),
              light_note, ccm=no, Iocrit="0.29", exact_D="0.4554"))
    add(_case("bb_dcm", "§23.10, p. 276", "Inverting buck-boost · 0.1 A DCM",
              _indirect("bb", .1), light_note, ccm=no, Iocrit="0.24", exact_D="0.3643"))

    fly_note = "The specified Rpri includes the winding, shunt and switch path. Each Q is assigned 20 mΩ."
    add(_case("fly_a", "Ch. 24, p. 296 and §§24.10–11, pp. 301–304", "Flyback A · RCD, continuous",
              _flyback("A"), fly_note,
              ccm=yes, D="0.4747", exact_D="0.4746", Iocrit="0.31", IL="3.88", Ipk="3.01",
              Iv="2.17", Vcl="34.7", Pcl="1.20", tc=_rounded("115", 1e-9), tc2=_rounded("32", 1e-9),
              Qp="1.01", wrz=_rounded("20.7", tau*1e3), wp=_rounded("196.8", tau), Kdc="11.27",
              Q1_rms="1.78", D1_rms="2.78", ic_rms="1.9", vout_pp="54e-3"))
    add(_case("fly_b", "Ch. 24, p. 296 and §§24.10–11, pp. 302–304", "Flyback B · RCD, discontinuous",
              _flyback("B"), fly_note + " Linear ramps give 2.143 A primary RMS. "
              "The 2.15 A reference uses the exact switching waveform.",
              ccm=no, D="0.4251", exact_D="0.4259", Ds="0.4804", Iocrit="2.45", Ipk="5.69",
              Vcl="34.2", Pcl="1.17", tc="60e-9", wp=_rounded("159.4", tau), Kdc="14.33",
              exact_Q1_rms="2.15", D1_rms="3.33", ic_rms="2.7", vout_pp="56e-3"))
    add(_case("fly_c", "§24.12, pp. 306–307", "Flyback C · Two switches",
              _flyback("C"), fly_note,
              ccm=yes, D="0.3764", exact_D="0.3764", Ipk="3.83", Vor="12.64",
              tc="147e-9", Pret="1.24", wrz=_rounded("27.0", tau*1e3), Kdc="9.06",
              Q1_rms="2.01", D1_rms="2.55"))

    for lg, peaks in ((6.8, ("20.61", "1.72", "1.41")), (106.8, ("323.64", "14.47", "1.98"))):
        for (cd, rd), peak in zip(((0, 0), (15, 1.2), (82, 1.5)), peaks):
            d = _isolated("two", options=("input", "input_rc") if cd else ("input",))
            p = d["parts"]
            p["lg"].update(uh=lg, dcr=12)
            p["cg"].update(uf=22, esr=3)
            if cd:
                p["input_rc"].update(uf=cd, ohm=rd)
            add(_case(f"input_{round(lg*10)}_{cd}", "§§25.10–11, pp. 327–329",
                      f"Forward · Input {lg} µH, damping {cd} µF", d,
                      "Lg includes any bus inductance. Zpk is the peak unloaded source impedance.",
                      Zpk=peak))

    add(_case("buck_dcm", "§26.13, pp. 349–350", "Buck · Diode at 0.2 A",
              _buck(io=.2), "Ideal diode. DCM pole converted from Hz to rad/s.",
              ccm=no, exact_D="0.238", Vc="0.378", Kdc="15.4", wp=_rounded("27.4", tau)))
    add(_case("forward_dcm", "§26.13, pp. 349–350", "Forward · 36 V, 0.1 A DCM",
              _isolated("two", vg=36, io=.1), "The switch opens after the command delay.",
              ccm=no, Iocrit="1.58", ton=_rounded("279", 1e-9)))
    aux = _stage("buck", "single", 22, 15, .3, 200, .5, 75, 44, 10, tb=100)
    p = aux["parts"]
    p["q1"].update(type="GaN FET", ron=150, dead=0)
    p["d1"].update(vf=.5, rf=60)
    p["l1"].update(uh=27, dcr=80)
    add(_case("aux", "§§26.12–13, pp. 348–350", "Buck · 15 V auxiliary rail",
              aux, "Lossy buck represented by the unity-ratio forward model without magnetizing current.",
              ccm=no, exact_D="0.569", Iocrit="0.44", Vc="0.568", mc="1.59"))

    # Use the actual high-line designs for the rating and ripple calculations.
    add(_case("two_36", "§§18.9, 18.11, pp. 161–164", "Forward · Two switches at 36 V",
              _isolated("two", vg=36), "Each switch blocks one input voltage.",
              D="0.237", exact_D="0.238", De="0.231", Qp="0.77", dIL="3.20", vout_pp="25.2e-3",
              Q1_peak="8.29", Q1_blocking="36", Q2_blocking="36", D1_blocking="25.2",
              D2_blocking="25.2", Gvc0="6.15"))
    add(_case("reset_36", "§18.10, p. 163", "Forward · Equal reset winding at 36 V",
              _isolated("reset", vg=36), "The leakage spike is excluded.", Q1_blocking="72"))
    add(_case("half_36", "§18.10, p. 163", "Forward · Half-turns reset winding at 36 V",
              _isolated("half", vg=36), "The leakage spike is excluded.",
              D="0.32", Q1_blocking="108", D1_blocking="37", D2_blocking="18.7"))
    add(_case("clamp_36", "§§19.10–11, pp. 185–187", "Forward · Active clamp at 36 V",
              _isolated("clamp", vg=36), "The command limit scales as 0.68 × 22 V / Vg.",
              D="0.3240", exact_D="0.3239", Vcl="17.3", D2_blocking="18",
              dIL="2.83", Qp="0.79", Kdc="6.05", Gvc0="6.04"))
    add(_case("push_36", "§20.11, pp. 210–211", "Push-pull · Center tap at 36 V",
              _isolated("push", vg=36), "Static blocking excludes reverse conduction and spikes.",
              D="0.423", exact_D="0.423", Qp="0.81", dIL="2.39",
              Q1_blocking="72", Q2_blocking="72", D1_blocking="27", D2_blocking="27"))
    add(_case("boost_36", "§§22.11–12, pp. 259–260", "Boost · 36 V input, 2 A load",
              _indirect("boost", 2, vg=36), path_note,
              D="0.262", exact_D="0.2617", L1_peak="3.21", Qp="0.53"))
    add(_case("bb_36", "§23.9, p. 275", "Inverting buck-boost · 36 V input, 1.5 A load",
              _indirect("bb", 1.5, vg=36), path_note,
              D="0.445", L1_peak="3.41", Qp="0.89", D1_blocking="64"))
    add(_case("fly_a_36", "§§24.10–12, pp. 302–307", "Flyback A · 36 V input",
              _flyback("A", vg=36), "The mean clamp level gives a 67.83 V plateau. "
              "The 68.5 V peak includes clamp ripple in the exact switching model.",
              D="0.352", exact_D="0.352", Q1_peak="2.61", Qp="0.88",
              exact_Q1_blocking="68.5", D1_blocking="36"))
    add(_case("fly_b_36", "§§24.10–11, pp. 303–304", "Flyback B · 36 V input",
              _flyback("B", vg=36), "The mean clamp level gives a 70.15 V plateau. "
              "The 71 V peak includes clamp ripple in the exact switching model.",
              ccm=no, exact_D="0.260", exact_Q1_blocking="71"))
    add(_case("fly_c_36", "§24.12, p. 307", "Flyback C · Two switches at 36 V",
              _flyback("C", vg=36), "The reset diodes are ideal.",
              Q1_blocking="36", Q2_blocking="36", D1_blocking="48"))
    return out
