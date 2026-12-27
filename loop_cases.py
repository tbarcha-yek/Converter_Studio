"""Worked Type II and TL431 examples for the voltage loop in Pocketbook (13).

All expected results come from printed values, independent of the app and
solver. A string retains the last significant digit, including trailing zeros.
Each absolute tolerance is one half-unit at that digit. Frequencies are in Hz,
phase margins in degrees, gain margins in dB, resistances in ohms and
capacitances in farads and currents in A. The gain factors are dimensionless.

The crossover and phase margin of the ordinary loop use fc and pm. Chapters
18–21 use the analyzer reading Tm, identified here by tm_fc and tm_pm. See
the explicit measurement convention on p. 154 and Figs. 18.7, 19.7 and 20.8.
"""
from copy import deepcopy
from dataclasses import dataclass
from math import tau

from book_cases import _fixed, _rounded, cases
from design import toggle, transform, validate
from frequency_cases import extra_cases


@dataclass(frozen=True)
class LoopCase:
    key: str
    base: str
    design: dict
    title: str
    reference: str
    note: str
    settings: dict
    expected: dict


def _settings(wi, wz, wp, target, sense="load"):
    """Convert the printed angular frequencies once, retaining unrounded Hz."""
    return dict(wi=wi, fz=wz/tau, fp=wp/tau, target=target, sense=sense,
                tau=330e-6, k=1.1, r1=10000.0)


def loop_cases():
    """Independent editable documents paired with the book's controller settings."""
    catalogue = {c.key: c.design for c in cases() + extra_cases()}
    out = []

    def put(key, ref, settings, *, base=None, title=None, note="", doc=None, **targets):
        base = base or key
        d = deepcopy(catalogue[base] if doc is None else doc)
        title = title or d["title"]
        d["title"] = title
        d["parts"]["control"]["sense"] = {
            "first": "First bank", "split": "Split", "load": "Load"
        }[settings["sense"]]
        expected = {k: _rounded(v) if isinstance(v, str) else _fixed(v)
                    for k, v in targets.items()}
        out.append(LoopCase(key, base, validate(d), title, ref, note, dict(settings), expected))

    def reload(base, io, kind="Resistive"):
        d = deepcopy(catalogue[base])
        load = d["parts"]["load"]
        load.update(io=io, watts=io*load["vo"], type=kind)
        return d

    # The Chapter 10 buck uses complementary ideal switches. Chapter 26
    # explicitly uses a diode, including where it still operates in CCM.
    def synchronous(base="buck"):
        d = deepcopy(catalogue[base])
        d["parts"]["d1"]["type"] = "MOSFET"
        return d

    selftest = "§13.4, p. 86"
    buck = _settings(11941.13, 2857.40, 125000, 5000)
    put("buck", "§10.5, p. 62 · §13.4, p. 86 · §14.8, pp. 101–102", buck,
        doc=synchronous(), title="Buck · Type II at 5 kHz",
        note="The integrator uses the trimmed gain. R1 is 10 kΩ. The three loop gains are read at 25 kHz.",
        fc="5.0e3", pm="78", gm="12.19", fgm="25.0e3", upper="4.07",
        tv_half_db="-14.10", tm_half_db="-13.67", tstar_half_db="-12.19",
        radius="0.9445", min_real="-0.262", stable=True, se_min="3066",
        r2="42.8e3", c1="8.18e-9", c2="191e-12", ct="8.37e-9")
    # The 5 kHz design frequency is specified in §10.8. Synthesize the four
    # networks from the plant, independent of the printed margins below.
    from analysis import analyze
    from loop_design import proposal, synthesize
    ceramic = synchronous()
    ceramic['parts']['c1'].update(esr=2.0, type='Ceramic')
    result = analyze(ceramic)
    hint = proposal(ceramic,result)
    for key,fp,label,pm,gm,boundary,exact in (
        ('esr', 1/(tau*400e-6*.002), 'ESR zero', '78', '14.1', '25e3', '12.2'),
        ('fs', 50e3, '50 kHz', '74', '12.8', '21.9e3', '12.2'),
        ('half', 25e3, '25 kHz', '68', '12.5', '19.0e3', '14.7'),
        ('quarter', 12500., '12.5 kHz', '58', '12.5', '15.5e3', '14.0')):
        par,_=synthesize(ceramic,result,dict(hint,fp=fp,target=5000.),'gain')
        put('low_esr_'+key,'§10.8, p. 66',par,base='buck',doc=ceramic,
            title='Buck · 2 mΩ ESR, pole at '+label,
            note='Target 5 kHz with the zero on the plant pole. Compare analytical margins with the exact switching gain margin.',
            analytical_pm=pm,analytical_gm=gm,analytical_fgm=boundary,gm=exact,stable=True)

    no_ramp = synchronous()
    no_ramp["parts"]["control"]["se"] = 0
    put("buck_no_ramp", "§14.8, pp. 101–102", buck, base="buck", doc=no_ramp,
        title="Buck · No compensating ramp",
        note="Despite the positive phase margin, the negative multiplier lies outside the unit circle.",
        fc="5.1e3", pm="88", min_real="-1.132", stable=False)
    for us, pm, gm in ((1, "77", "12.03"), (2, "75", "11.9")):
        base = f"buck_td{us}"
        ref = "§15.6, p. 111" + (" · " + selftest if us == 1 else "")
        put(base, ref, buck, doc=synchronous(base), fc="5.0e3", pm=pm, gm=gm,
            note="The compensator is unchanged as the turn-off delay increases.",
            **({"se_min": "3217"} if us == 1 else {}))
    four = transform(synchronous(), variant="multi", phases=4)
    four["parts"]["load"].update(io=20, watts=100)
    four["parts"]["c1"]["qty"] = 4
    put("buck_four", selftest, buck, doc=four, base="buck",
        title="Buck · Four phases, 5 V at 20 A",
        note="Four identical 5 A phases share four 400 µF capacitors and the Chapter 10 compensator.",
        gm="14.05", fgm="25.03e3", se_min="1630")
    for key, io, fc, pm, gm in (
        ("buck_diode_5", 5, "4989", "78", "12.2"),
        ("buck_diode_072", .72, "3351", "77", "18.7"),
        ("buck_dcm", .2, "1813", "74.9", "28.31"),
        ("buck_diode_005", .05, "972", "65", "37.8"),
        ("buck_diode_001", .01, "522", "49", "47.5"),
    ):
        ref = ("§13.4, p. 86 · " if io == .2 else "") + "§26.13, pp. 349–350"
        put(key, ref, buck, base="buck_dcm", doc=reload("buck_dcm", io),
            title=f"Buck · Diode at {io:g} A",
            note="The same compensator drives the ideal diode buck through the conduction boundary.",
            fc=fc, pm=pm, gm=gm)
    for name, sense, gm, upper, fgm in (
        ("Load", "load", "7.25", "2.30", "13.2e3"),
        ("First bank", "first", "11.45", "3.74", "25.0e3"),
        ("Split", "split", "11.60", "3.80", "25.0e3"),
    ):
        more = {}
        if sense == "first":
            more.update(fc="2.8e3", pm="84")
        elif sense == "split":
            more.update(fc="2.7e3", pm="84", rh="1e3", ch="0.33e-6")
        put("post_"+sense, "§13.4, p. 86 · §§16.10–11, pp. 124–126",
            dict(buck, sense=sense), base="post", title=f"Filtered buck · {name} feedback",
            note="The damped second stage and the Type II network stay fixed while the feedback tap changes.",
            gm=gm, upper=upper, fgm=fgm, **more)
    put("multi", "§§17.8–9, pp. 142–145", _settings(269.7e3, 36.7e3, 666.7e3, 60e3),
        note="Four equal, interleaved phases with a common error signal. The script uses 269.7 krad/s.",
        fc="59.8e3", pm="75", gm="13.30", fgm="250.8e3", radius="0.929", upper="4.62")

    fw = _settings(14800, 4670, 266e3, 15e3)
    put("two", "§13.4, p. 86 · §18.9, p. 162", fw,
        tm_fc="15.0e3", tm_pm="81", gm="14.22", fgm="100.0e3", radius="0.9769")
    put("two_36", "§§18.9–11, pp. 163–164", fw,
        tm_fc="14.9e3", tm_pm="79", gm="14.6", fgm="100e3", radius="0.977")
    put("reset", "§18.10, p. 163", fw, gm="14.24")
    put("half", "§18.10, p. 163", dict(fw, wi=11000), tm_fc="15.0e3", tm_pm="81", gm="14.8")
    put("forward_1a", "§26.8, p. 344", fw, fc="10.3e3", pm="81", gm="20.0")
    put("forward_dcm", "§26.8, p. 344 · §26.13, p. 350", fw,
        fc="3340", pm="77", gm="28.9")
    clamp = dict(fw, wi=17600)
    put("clamp", "§13.4, p. 86 · §19.10, p. 185", clamp,
        tm_fc="14.1e3", tm_pm="78", gm="15.01", fgm="100.0e3", radius="0.9769")
    put("clamp_36", "§§19.10–11, pp. 186–187", clamp,
        note="The crossover is read on Tm using the coefficients printed on p. 187.",
        tm_fc="15.2e3", tm_pm="73", gm="15.4", fgm="100e3", radius="0.977")
    light_clamp = reload("clamp", 2.5)
    put("clamp_light", "§§19.10–11, pp. 186–187", clamp, doc=light_clamp, base="clamp",
        title="Active clamp · Damped at 2.5 A", tm_fc="14.3e3", tm_pm="75", gm="15.3",
        fgm="100e3", radius="0.976")
    put("clamp_undamped", "§19.11, p. 187", clamp, doc=toggle(light_clamp, "clamp_rc", False),
        base="clamp", title="Active clamp · Undamped at 2.5 A",
        note="Only the damping branch is removed from the 22 V, 2.5 A example.",
        radius="1.016", stable=False)

    push = _settings(16400, 4840, 266e3, 15e3)
    doubler = _settings(11100, 4940, 266e3, 10e3)
    put("push", "§20.11, p. 211", push,
        tm_fc="15.0e3", tm_pm="78", gm="13.45", fgm="73.4e3", radius="0.953")
    put("push_36", "§20.11, p. 211", push,
        tm_fc="14.9e3", tm_pm="76", gm="15.33", fgm="73.4e3")
    put("push_36_light", "§20.11, p. 211", push,
        tm_fc="15.1e3", tm_pm="74", gm="15.28", fgm="73.3e3")
    put("doubler", "§§20.11–12, pp. 213–214", doubler,
        tm_fc="10.0e3", tm_pm="75", gm="14.63", fgm="45.5e3")
    put("doubler_36_light", "§20.11, p. 213", doubler,
        tm_fc="10.0e3", tm_pm="70", gm="16.10", fgm="45.2e3")
    put("shift", "§20.11, p. 213", push, tm_fc="14.7e3", tm_pm="78", gm="13.77", fgm="73.5e3")
    put("shift_36_light", "§20.11, p. 213", push,
        tm_fc="14.9e3", tm_pm="74", gm="15.53", fgm="73.5e3")

    sr_fw = dict(fw, wi=14700)
    put("sr_two", "§21.10, pp. 236–237", sr_fw,
        tm_fc="15.0e3", tm_pm="81", gm="13.86", radius="0.977")
    put("sr_reversal", "§21.11, p. 238", sr_fw, gm="13.88",
        note="At 1 A the synchronous rectifier allows the inductor current to reverse.")
    for key, network, fc, pm, gm in (
        ("sr_reset", sr_fw, "15.0e3", "81", "13.88"),
        ("sr_clamp", dict(fw, wi=17900), "14.6e3", "77", "14.62"),
        ("sr_push", push, "15.1e3", "78", "13.87"),
        ("sr_doubler", _settings(11200, 4950, 266e3, 10e3), "10.1e3", "75", "14.86"),
        ("sr_pwm", push, "15.1e3", "78", "13.85"),
        ("sr_shift", push, "14.8e3", "78", "14.16"),
        ("sr_shift_dbl", dict(doubler, wi=11200), "10.0e3", "75", "14.91"),
    ):
        put(key, "§21.10, p. 237", network, tm_fc=fc, tm_pm=pm, gm=gm)

    boost = _settings(810, 477, 103e3, 4000)
    put("boost", "§13.4, p. 86 · §22.12, p. 260", boost,
        fc="4.00e3", pm="63.7", gm="12.26", fgm="17.6e3")
    put("boost_36", "§22.12, p. 260", boost, fc="6.24e3", pm="59.9", gm="15.2", fgm="25e3")
    put("boost_dcm", "§22.12, p. 260", boost, fc="1.86e3", pm="81.7", gm="37.1", fgm="100e3")
    bb = _settings(1206, 621, 111e3, 4400)
    put("bb", "§13.4, p. 86 · §23.10, p. 276", bb,
        fc="4.41e3", pm="63.0", gm="11.90", fgm="18.6e3")
    put("bb_36", "§23.10, p. 276", bb, fc="5.50e3", pm="65.2", gm="16.0", fgm="27e3")
    put("bb_dcm", "§23.10, p. 276", bb, fc="1.52e3", pm="82.0")
    a = _settings(2790, 1237, 130e3, 5000)
    b = _settings(4380, 1000, 452e3, 10e3)
    put("fly_a", "§13.4, p. 86 · §24.11, p. 304", a,
        fc="4.94e3", pm="63.5", gm="12.46", fgm="22.2e3")
    put("fly_b", "§13.4, p. 86 · pp. 292, 304", b,
        note="At half the clock, the analyzer reading differs from the folded loop gain.",
        fc="9.86e3", pm="81.3", gm="13.15", tm_half_db="-17.4", tstar_half_db="-13.15")
    put("fly_c", "§24.12, p. 307", _settings(4650, 1177, 170e3, 6700),
        fc="6.73e3", pm="63.3", gm="12.01", fgm="30.7e3")
    put("fly_a_36", "§24.11, p. 304", a, fc="5.97e3", pm="65.9", gm="16.6")
    put("fly_b_36", "§24.11, p. 304", b, fc="9.84e3", pm="82.8", gm="14.2")
    put("fly_a_dcm", "§24.11, p. 304", a, base="fly_a_36", doc=reload("fly_a_36", .2),
        title="Flyback A · 36 V, 0.2 A in DCM", fc="3.20e3", pm="77.7", gm="33.6")

    # With an input filter the controller still sees the same output tap.
    # Feed the upstream voltage into the event model exactly once.
    for key, radius, fc, stable in (
        ("input_68_0", "1.0089", "15.0e3", False),
        ("input_68_15", "0.9769", "15.1e3", True),
        ("input_68_82", "0.9769", "15.1e3", True),
        ("input_1068_0", "1.0139", "15.1e3", False),
        ("input_1068_15", "1.0040", "15.1e3", False),
        ("input_1068_82", "0.9769", "15.1e3", True),
    ):
        put(key, "§§25.10–11, pp. 327–329", fw, radius=radius, fc=fc, pm="81", stable=stable,
            note="The multiplier covers the input network and converter together.",
            **({"gm": "14.3"} if stable else {}))
    cpl = synchronous()
    cpl["parts"]["load"]["type"] = "Constant power"
    put("buck_cpl", "§13.4, p. 86 · pp. 325, 329", buck, base="buck", doc=cpl,
        title="Buck · Constant power at 25 W", lower="0.067", upper="3.91",
        fc="5207", pm="69.2", gm="11.83", radius="0.9337",
        note="The load has negative incremental conductance. Both gain limits matter.")
    aux = _settings(62.8e3, 12.57e3, 628e3, 20000)
    put("aux", "§26.13, p. 350", aux, fc="18.6e3", pm="72.0", gm="16.0")
    put("aux_cpl", "§26.13, p. 350", aux, base="aux", doc=reload("aux", .3, "Constant power"),
        title="Buck · Auxiliary rail at 4.5 W", fc="18.6e3", pm="71.6", gm="16.0",
        note="The constant-power rail is unstable with its voltage loop open.")

    # The printed TL431 results below are fixed. Only the preview's equivalent
    # Type II settings are derived from the LED bias, never from a target result.
    def opto(d, target, *, RLED, C1, CTR, Ru=1e4, Rpu=1e3):
        from analysis import analyze, pcm
        parts = dict(RLED=RLED, C1=C1, CTR=CTR, Ru=Ru, Rpu=Rpu)
        t = pcm.TL431(analyze(d).model, **parts)
        return dict(_settings(float(t.kp*t.wz), t.wz, t.wo, target), r1=Ru, opto=parts)

    # The two end cases have extra significant digits in the p. 86 self-test.
    for vg, ctr, io, kp, fc, pm, gm, bias in (
        (22, .5, 10, "2.74", "6.43e3", "82.0", "24.65",
         dict(led_i="2.14e-3", rd="21", vk="3.74", rl="9.96e3", rlmax="156")),
        (22, .5, 2.5, "3.49", "8.17e3", "78", "22.7", {}),
        (22, 1.5, 10, "4.78", "10.95e3", "76", "19.8",
         dict(whole_300="31.0", whole_3000="11.5", div_300="0.8", div_3000="-19.4",
              led_300="-0.8", led_3000="16.2")),
        (22, 1.5, 2.5, "7.64", "16.92e3", "68.9", "15.85",
         dict(led_i="1.77e-3", rd="25", vk="3.76", opto_pole="27.4e3")),
        (36, .5, 10, "2.74", "6.4e3", "81", "25.0", {}),
        (36, .5, 2.5, "3.49", "8.2e3", "77", "22.9", {}),
        (36, 1.5, 10, "4.78", "10.9e3", "75", "20.2", {}),
        (36, 1.5, 2.5, "7.64", "16.8e3", "66", "16.1", {}),
    ):
        d = reload("two", io)
        d["parts"]["vg"]["v"] = vg
        d["parts"]["c1"]["qty"] = 2
        s = opto(d, 17e3, RLED=39, C1=47e-9, CTR=ctr)
        ref = "§§28.13–14, pp. 400–403" if vg == 22 else "§28.13, p. 401"
        if "led_i" in bias:
            ref = "§13.4, p. 86 · " + ref
        key = f"opto_a_{vg}_{int(ctr*10):02d}_{io:g}".replace(".", "p")
        put(key, ref, s, doc=d, base="two",
            title=f"TL431 A · {vg} V, {io:g} A, CTR {ctr:g}",
            note="Forward converter with two 470 µF capacitors in parallel. The LED is fed from the output.",
            kp=kp, fc=fc, pm=pm, gm=gm, **bias)
    for ctr, fc, pm, gm, bias in (
        (.5, "4.64e3", "72", "30.9", dict(kp="2.15", rl="10.05e3", rlmax="1.9e3")),
        (1.5, "8.05e3", "60", "25.4", dict(led_i="0.33e-3", opto_pole="14.7e3")),
    ):
        d = catalogue["fly_b"]
        s = opto(d, 8e3, RLED=120, C1=27e-9, Ru=38.3e3, Rpu=2.2e3, CTR=ctr)
        put(f"opto_b_{int(ctr*10):02d}", "§§28.13–14, pp. 401–403", s, base="fly_b",
            title=f"TL431 B · Flyback, CTR {ctr:g}",
            note="Flyback B at 22 V and 2 A with a 2.2 kΩ pull-up and the LED fed from the output.",
            fc=fc, pm=pm, gm=gm, **bias)
    for nf, fc, pm in ((22, "6.40e3", "35"), (220, "6.38e3", "41")):
        d = catalogue["two"]
        s = opto(d, 6.4e3, RLED=745, C1=nf*1e-9, CTR=1.5, Rpu=10e3)
        put(f"opto_slow_{nf}", "§28.14, p. 403", s, base="two",
            title=f"TL431 · Slow optocoupler, {nf} nF",
            note="With one 470 µF capacitor, the 10 kΩ pull-up lowers the optocoupler pole.",
            fc=fc, pm=pm, gm="36.4")
    return out
