"""Power-stage primitives for the desktop sketch and the exported drawing.

All coordinates are logical pixels. Source and return enter at y=100 and 340.
Transformer ratios refer to the winding in use, as in Chapters 18–24.
"""

TOP, RET = 100, 340
HALF = 30  # every two-terminal symbol spans 60 units


def _value(v, unit):
    return f"{v:.5g} {unit}"


def _switch(g, d, number, x, y, vertical=False, caption=None, below=False):
    part = f"q{number}"
    g.symbol("Q", part, x, y, 90 if vertical else 0)
    if vertical:
        g.label(part, x - 22, y, part.upper(), anchor="e")
    else:
        g.label(part, x, y + (34 if below else -49), part.upper(),
                d["parts"][part]["type"] if caption is None else caption)


def _rect(g, d, number, x, y, angle=0, left=False, below=False):
    """Angle is defined by anode-to-cathode flow, including in synchronous mode."""
    part = f"d{number}"
    kind = d["parts"][part]["type"]
    diode = kind == "Diode"
    glyph = {"Diode": "D", "MOSFET": "F", "GaN FET": "G"}[kind]
    g.symbol(glyph, part, x, y, angle if diode else (angle + 180) % 360)
    title = ("D" if diode else "SR") + str(number)
    if angle % 180 == 0:
        g.label(part, x, y + (34 if below else -49), title, "" if below else kind)
    elif left:
        g.label(part, x - 23, y, title, anchor="e")
    else:
        g.label(part, x + 27, y - 10, title, kind, anchor="w")


def _inductor(g, d, n, x, y, vertical=False):
    part = f"l{n}"
    value = _value(d["parts"][part]["uh"], "µH")
    g.symbol("L", part, x, y, 90 if vertical else 0)
    if vertical:
        g.label(part, x + 22, y - 10, part.upper(), value, anchor="w")
    else:
        g.label(part, x, y - 49, part.upper(), value)


def _cross(g, x, start, end, at):
    """Vertical pass over an unrelated horizontal wire."""
    g.wire(x, start, x, at - 6)
    g.jump(x, at)
    g.wire(x, at + 6, x, end)


def _coil(g, x, start, end, primary, top_dot):
    """A winding, or one half of a center-tapped winding."""
    cy = (start + end) / 2
    g.wire(x, start, x, cy - HALF, part="xfmr")
    g.symbol("coil", "xfmr", x, cy, 90 if primary else 270)
    g.wire(x, cy + HALF, x, end, part="xfmr")
    g.dot(x + (-15 if primary else 15), cy + (-30 if top_dot else 30), 3.3)


def _buck(g, d, x):
    n = d["phases"]
    split, q, node, l, merge = x + 41, x + 125, x + 211, x + 323, x + 402
    end = merge + 13
    def phase_y(index):
        # Leave space below the shared return for the third row of labels.
        return TOP + 145 * index + (29 if index > 1 else 0)

    g.wire(x, TOP, split, TOP)
    g.wire(x, RET, end, RET)
    if n > 1:
        last = phase_y(n - 1)
        for bus in (split, merge):
            if last > RET:
                _cross(g, bus, TOP, last, RET)
            else:
                g.wire(bus, TOP, bus, last)
    for j in range(n):
        y = phase_y(j)
        if n > 1 and j < n - 1:
            g.dot(split, y)
            g.dot(merge, y)
        g.wire(split, y, q - HALF, y)
        _switch(g, d, j+1, q, y, caption=None if n == 1 else f"{360*j/n:.4g}°")
        g.wire(q + HALF, y, l - HALF, y)
        _inductor(g, d, j+1, l, y)
        g.wire(l + HALF, y, merge, y)
        g.dot(node, y)
        cy = y + (120 if n == 1 else 47)
        g.wire(node, y, node, cy - HALF)
        _rect(g, d, j+1, node, cy, 270)
        if n == 1 or j == 1:
            g.wire(node, cy + HALF, node, RET)
            g.dot(node, RET)
        else:
            g.wire(node, cy + HALF, node, cy + 42)
            g.ground(node, cy + 42)
    g.wire(merge, TOP, end, TOP)
    return end, TOP, RET


def _indirect(g, d, x):
    """Boost and inverting buck-boost share the same three positions."""
    boost = d["top"] == "boost"
    left, branch, right = x + 93, x + 195, x + 295
    mid, end = (TOP + RET) / 2, right + HALF
    g.wire(x, TOP, left - HALF, TOP)
    g.wire(left + HALF, TOP, right - HALF, TOP)
    g.dot(branch, TOP)
    g.wire(branch, TOP, branch, mid - HALF)
    g.wire(branch, mid + HALF, branch, RET)
    g.wire(x, RET, end, RET)
    g.dot(branch, RET)
    if boost:
        _inductor(g, d, 1, left, TOP)
        _switch(g, d, 1, branch, mid, vertical=True)
    else:
        _switch(g, d, 1, left, TOP)
        _inductor(g, d, 1, branch, mid, vertical=True)
    _rect(g, d, 1, right, TOP, 0 if boost else 180)
    return end, TOP, RET


def _flyback_leakage(g, d, x1, y, x2):
    """Llk is referred to the primary and is edited with T1."""
    center = (x1 + x2) / 2
    g.wire(x1, y, center - HALF, y)
    g.symbol("L", "xfmr", center, y)
    g.wire(center + HALF, y, x2, y)
    g.label("xfmr", center, y - 49, "Llk", _value(d["parts"]["xfmr"]["llk"], "nH"))


def _two_switch(g, d, x):
    """Figures 18.1b and 24.8. Both clamp diodes point toward the positive bus."""
    dc2, dc1, xp = x + 64, x + 142, x + 227
    a, b = 181, 259
    g.wire(x, TOP, xp, TOP, xp, 110)
    g.wire(x, RET, xp, RET, xp, 330)
    _switch(g, d, 1, xp, 140, vertical=True)
    _switch(g, d, 2, xp, 300, vertical=True)
    g.wire(xp, 170, xp, a)
    g.wire(xp, 270, xp, b)
    winding = xp
    if d["top"] == "fly" and d["parts"]["xfmr"]["llk"] > 0:
        winding += 110
        _flyback_leakage(g, d, xp, a, winding)
        g.wire(xp, b, winding, b)
    _coil(g, winding, a, b, True, True)
    g.dot(xp, a)
    g.dot(xp, b)
    g.wire(dc2, TOP, dc2, 149)
    g.dot(dc2, TOP)
    g.symbol("D", "reset", dc2, 179, 270)
    g.label("reset", dc2 - 20, 179, "Dc2", anchor="e")
    g.wire(dc2, 209, dc2, b, xp, b)
    g.wire(xp, a, dc1, a)
    _cross(g, dc1, a, 266, b)
    g.symbol("D", "reset", dc1, 296, 270)
    g.label("reset", dc1 - 20, 296, "Dc1", anchor="e")
    g.wire(dc1, 326, dc1, RET)
    g.dot(dc1, RET)
    return winding


def _reset_winding(g, d, x):
    xr, xp = x + 117, x + 205
    g.wire(x, TOP, xp, TOP)
    g.wire(x, RET, xp, RET)
    g.dot(xr, TOP)
    g.dot(xr, RET)
    _coil(g, xr, TOP, 236, True, False)
    _coil(g, xp, TOP, 236, True, True)
    g.label("xfmr", xr - 24, 156, "Nr / Np", f"{d['parts']['xfmr']['nr']:.4g}", anchor="e")
    for xx in (xr, xp):
        g.wire(xx, 236, xx, 258)
        g.wire(xx, 318, xx, RET)
    g.symbol("D", "reset", xr, 288, 270)
    g.label("reset", xr - 22, 288, "Dr", anchor="e")
    _switch(g, d, 1, xp, 288, vertical=True)
    return xp


def _clamped(g, d, x):
    """Figure 19.1 active clamp or Figure 24.1 RCD clamp."""
    active = d["top"] == "forward"
    xr, xc, xd, xp = x + 45, x + 162, x + 235, x + 308
    c = d["parts"]["clamp"]
    if not active and d["parts"]["xfmr"]["llk"] > 0:
        g.wire(x, TOP, xc, TOP)
        _flyback_leakage(g, d, xc, TOP, xp)
    else:
        g.wire(x, TOP, xp, TOP)
    g.wire(x, RET, xp, RET, xp, 320)
    _coil(g, xp, TOP, 240, True, True)
    g.wire(xp, 240, xp, 260)
    _switch(g, d, 1, xp, 290, vertical=True)
    g.dot(xp, 240)
    g.wire(xc, TOP, xc, 140)
    g.symbol("C", "clamp", xc, 170, 90)
    g.wire(xc, 200, xc, 240, xd - HALF, 240)
    g.wire(xd + HALF, 240, xp, 240)
    g.label("clamp", xc + 22, 160, "Ccl", _value(c["uf"], "µF"), anchor="w")
    g.dot(xc, TOP)
    if active:
        _switch(g, d, 2, xd, 240, below=True, caption="")
        if "clamp_rc" not in d["options"]:
            g.add("clamp_rc", xr + 9, 170)
            return xp
        rc = d["parts"]["clamp_rc"]
        g.wire(xr, TOP, xr, 105)
        g.symbol("R", "clamp_rc", xr, 135, 90)
        g.label("clamp_rc", xr + 18, 125, "Rd", _value(rc["ohm"], "Ω"), anchor="w")
        g.wire(xr, 165, xr, 175)
        g.symbol("C", "clamp_rc", xr, 205, 90)
        g.label("clamp_rc", xr + 18, 195, "Cd", _value(rc["uf"], "µF"), anchor="w")
        g.wire(xr, 235, xr, 240)
    else:
        g.symbol("D", "clamp", xd, 240, 180)
        g.label("clamp", xd, 274, "Dc")
        g.wire(xr, TOP, xr, 140)
        g.symbol("R", "clamp", xr, 170, 90)
        g.label("clamp", xr + 18, 160, "Rcl", _value(c["ohm"], "Ω"), anchor="w")
        g.wire(xr, 200, xr, 240)
    g.wire(xr, 240, xc, 240)
    g.dot(xr, TOP)
    g.dot(xc, 240)
    return xp


def _push_pull(g, d, x):
    """The source feeds the center tap. Each primary half has its dot below."""
    xp, common, q, step = x + 235, x + 77, x + 155, x + 28
    g.wire(x, TOP, step, TOP, step, 195, xp, 195)
    g.wire(x, RET, common, RET, common, 290)
    _cross(g, common, TOP, 290, 195)
    g.dot(common, 290)
    for i, y in enumerate((TOP, 290)):
        g.wire(common, y, q-HALF, y)
        _switch(g, d, i+1, q, y, below=bool(i), caption="")
        g.wire(q+HALF, y, xp, y)
    _coil(g, xp, TOP, 195, True, False)
    _coil(g, xp, 195, 290, True, False)
    g.dot(xp, 195)
    return xp


def _bridge(g, d, x):
    a, c, xp = x + 67, x + 155, x + 367
    g.wire(x, TOP, c, TOP)
    g.wire(x, RET, c, RET)
    g.dot(a, TOP)
    g.dot(a, RET)
    for j, leg in enumerate((a, c)):
        g.wire(leg, TOP, leg, 107)
        _switch(g, d, 2*j+1, leg, 137, vertical=True)
        if j:
            _cross(g, leg, 167, 273, 192)
        else:
            g.wire(leg, 167, leg, 273)
        _switch(g, d, 2*j+2, leg, 303, vertical=True)
        g.wire(leg, 333, leg, RET)
    g.dot(a, 192)
    g.dot(c, 248)
    g.wire(a, 192, x+188, 192, x+188, 150)
    g.wire(c, 248, x+188, 248, x+188, 277, xp, 277)
    edge = x+188
    for key, position, kind, ref, unit in (
            ("resonant", x+228, "L", "Lr", "µH"),
            ("blocking", x+316, "C", "Cb", "µF")):
        if key in d["options"]:
            g.wire(edge, 150, position-HALF, 150)
            g.symbol(kind, key, position, 150)
            value = d["parts"][key]["uh" if kind == "L" else "uf"]
            g.label(key, position, 101, ref, _value(value, unit))
            edge = position+HALF
        else:
            g.add(key, position, 150)
    g.wire(edge, 150, xp, 150)
    _coil(g, xp, 150, 240, True, True)
    g.wire(xp, 240, xp, 277)
    return xp


def _center_tap(g, d, xs):
    """Fig. 20.1. Rectified current enters a common inductor."""
    ct, di, join, out = xs+43, xs+110, xs+168, xs+240
    _coil(g, xs, TOP, 195, False, True)
    _coil(g, xs, 195, 290, False, True)
    g.dot(xs, 195)
    for i, y in enumerate((TOP, 290)):
        g.wire(xs, y, di-HALF, y)
        _rect(g, d, i+1, di, y, below=bool(i))
        g.wire(di+HALF, y, join, y)
    g.wire(join, 290, join, TOP, out-HALF, TOP)
    g.dot(join, TOP)
    _inductor(g, d, 1, out, TOP)
    g.wire(xs, 195, ct, 195)
    _cross(g, ct, 195, RET, 290)
    g.wire(ct, RET, out+HALF, RET)
    return out + HALF


def _doubler(g, d, xs):
    """Fig. 20.4b. Both rectifier anodes connect to the secondary return."""
    leg, ret, l, join = xs+88, xs+133, xs+198, xs+270
    _coil(g, xs, TOP, 290, False, True)
    for i, y in enumerate((TOP, 290)):
        g.wire(xs, y, l-HALF, y)
        _inductor(g, d, i+1, l, y)
        g.wire(l+HALF, y, join, y)
        g.dot(leg, y)
    g.wire(leg, TOP, leg, 118)
    _rect(g, d, 1, leg, 148, 270, left=True)
    g.wire(leg, 178, leg, 212)
    _rect(g, d, 2, leg, 242, 90, left=True)
    g.wire(leg, 272, leg, 290)
    g.dot(leg, 195)
    g.wire(leg, 195, ret, 195)
    _cross(g, ret, 195, RET, 290)
    g.wire(join, 290, join, TOP, join+8, TOP)
    g.dot(join, TOP)
    g.wire(ret, RET, join+8, RET)
    return join+8


def _single_secondary(g, d, xs):
    fly = d["top"] == "fly"
    di, shunt, l = xs + 81, xs + 140, xs + 237
    end_coil = {"reset": 236, "two": RET}.get(d["variant"], 240)
    _coil(g, xs, TOP, end_coil, False, not fly)
    if end_coil != RET:
        g.wire(xs, end_coil, xs, RET)
    g.wire(xs, TOP, di-HALF, TOP)
    _rect(g, d, 1, di, TOP)
    if fly:
        g.label("xfmr", xs+25, 228, "Lm", _value(d["parts"]["xfmr"]["lm"], "µH"), anchor="w")
        end = di+HALF
    else:
        g.wire(di+HALF, TOP, l-HALF, TOP)
        g.dot(shunt, TOP)
        g.wire(shunt, TOP, shunt, 190)
        _rect(g, d, 2, shunt, 220, 270)
        g.wire(shunt, 250, shunt, RET)
        g.dot(shunt, RET)
        _inductor(g, d, 1, l, TOP)
        end = l+HALF
    g.wire(xs, RET, end, RET)
    return end


def draw_stage(g, d, x):
    """Append the editable power stage, returning the output rail coordinates."""
    topology, variant = d["top"], d["variant"]
    if topology == "buck":
        return _buck(g, d, x)
    if topology in ("boost", "bb"):
        return _indirect(g, d, x)
    if topology == "push":
        xp = _push_pull(g, d, x)
    elif topology == "bridge":
        xp = _bridge(g, d, x)
    elif variant == "two":
        xp = _two_switch(g, d, x)
    elif variant == "reset":
        xp = _reset_winding(g, d, x)
    else:
        xp = _clamped(g, d, x)
    xs = xp + 48
    if topology in ("push", "bridge"):
        end = _doubler(g, d, xs) if d["secondary"] == "doubler" else _center_tap(g, d, xs)
        mid, half = 195, 76
    else:
        end = _single_secondary(g, d, xs)
        mid, half = {"reset": 168, "two": 220}.get(variant, 170), 56
    for xx in (xp+21, xp+27):
        g.wire(xx, mid-half, xx, mid+half, part="xfmr")
    g.hit("xfmr", xp-8, mid-half, xs+8, mid+half)
    g.label("xfmr", xp+24, 40, "T1", f"n = {d['parts']['xfmr']['n']:.4g}")
    return end, TOP, RET
