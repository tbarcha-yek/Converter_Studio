"""Open-voltage-loop responses from the pocketbook's event models.

The selected output is a measurement node. Zo always injects current into
the load, even when measuring at the first bank. Zin is always measured at
the source. The inverting stage uses positive output magnitude throughout.
"""
from copy import deepcopy
from threading import local

import numpy as np

import pcm_models as pcm
from checked_event import checked_event, direct_sync_buck
from analysis import _base, source
from exact_check import _eligible, _orbit


_CHANNELS = ('Gvc', 'Gvg', 'Zo', 'Zin')
# The companion places conductance (1 - 2*cpl)/R across the output and
# draws a constant 2*cpl*Vo/R in parallel. Thus cpl=1/2 is pure current.
_CPL = {'Resistive': 0., 'Constant current': .5, 'Constant power': 1.}
_worker = local()


def _ports(d, r, at):
    """Check the available companion implementations without solving an orbit."""
    if at not in ('load', 'first'):
        raise ValueError('Choose the load or first capacitor bank as the measurement node.')
    p, m = d['parts'], r.model
    load = p['load']['type']
    if load not in _CPL:
        raise ValueError('Unsupported load characteristic for the event response.')
    if _CPL[load]:
        # Reuse all structural restrictions of the nominal comparison. CC
        # and CPL then select the companion netlist explicitly in _solve.
        if d['phases'] > 1:
            raise ValueError('The event model of a constant-current or constant-power load needs a single phase.')
        if isinstance(m, pcm.Forward) and not direct_sync_buck(d,m) and ('lf' in p or np.ndim(m.C)):
            raise ValueError('The forward netlist for this load requires one capacitor branch and no second LC stage.')
        p_check = dict(p, load=dict(p['load'], type='Resistive'))
        _eligible(dict(d, parts=p_check), m)
    else:
        _eligible(d, m)
    if isinstance(m, (pcm.Buck, pcm.Forward)):
        for bank in (m.bank1, m.bank2):
            if bank and sum(r == 0. for _, r in bank) > 1:
                raise ValueError('Combine parallel ideal capacitors into one zero-ESR branch per bank.')
    options = dict.fromkeys(_CHANNELS, '')
    if d['phases'] > 1:
        options['Zin'] = 'The interleaved event model does not calculate source current. Switching Zin requires one phase.'
    elif isinstance(m, pcm.Forward) and not direct_sync_buck(d,m) and ('lf' in p or np.ndim(m.C)):
        options['Zin'] = 'Zin uses the forward netlist, which needs one output capacitor branch and no second LC stage.'
    return options


def event_options(d, r, at='load'):
    """Map each channel to an empty string if applicable, else an explanation.

    Eligibility does not guarantee convergence at a particular operating point.
    """
    try:
        return _ports(d, r, at)
    except ValueError as exc:
        return dict.fromkeys(_CHANNELS, str(exc))


def _check(d, r, channel, at):
    if channel not in _CHANNELS:
        raise ValueError('Choose Gvc, Gvg, Zo or Zin for the event response.')
    why = event_options(d, r, at)[channel]
    if why:
        raise ValueError(why)


def event_note(d, r, channel, at='load'):
    """Measurement conventions and scope, with no hidden event solve."""
    if channel not in _CHANNELS:
        return 'Choose Gvc, Gvg, Zo or Zin for the event response.'
    reason = event_options(d, r, at)[channel]
    if reason:
        return reason
    p = d['parts']
    notes = ['Voltage loop open. The event model reports the response at the injected frequency.']
    if any(part.get('esl', 0.) for part in p.values()):
        notes.append('Both models omit capacitor ESL. Above self-resonance this approximation may be inaccurate.')
    if channel == 'Zin':
        notes.append('Zin uses current drawn from the source.')
    elif channel == 'Zo':
        notes.append('Positive test current flows into the load node.')
    if 'lg' in p:
        notes.append('The source port includes the input filter and its DC drop.')
    if channel != 'Zin':
        if at == 'first' and 'lf' in p:
            notes.append('Voltage is measured upstream of Lf.')
        if d['top'] == 'bb':
            notes.append('The inverting stage uses output magnitude.')
    if p['load']['type'] == 'Constant power':
        notes.append('Constant power is linearized at the target with incremental conductance −P/V².')
    elif p['load']['type'] == 'Constant current':
        notes.append('The load draws fixed current with zero incremental conductance.')
    if d['top'] in ('boost', 'bb', 'fly') and p['d1']['type'] != 'Diode':
        notes.append('The rectifier uses a one-way channel resistance and stops conducting at zero current.')
    if d['top'] == 'buck' and p['d1']['type'] != 'Diode' and p['d1']['dead']:
        notes.append('The buck model uses complementary switches without dead time.')
    notes.append('The companion evaluates DC at 0.001 rad/s.')
    return ' '.join(notes)


def _solve(d, r):
    # The circuit can cache extra matrices while answering Zin. Keep one
    # orbit per worker, never shared across unrelated designs or workers.
    cached = getattr(_worker, 'orbit', None)
    if cached is not None and cached[0] is r and cached[1] == d:
        return cached[2]
    cpl = _CPL[d['parts']['load']['type']]
    if cpl:
        src = source(d)
        # The filter is part of the netlist. Start it at the upstream bus
        # voltage so its winding resistance is included exactly once.
        m = _base(d, d['parts']['vg']['v'], [])[0] if src else r.model
        e = checked_event(d,m,src=src,cpl=cpl)
    else:
        e = _orbit(d, r)
    _worker.orbit = (r, deepcopy(d), e)
    return e


def _sample(e, m, channel, s, at):
    if channel == 'Zin':
        return e.Zin(s, closed=False)
    if not isinstance(e, pcm.Circuit):
        return getattr(e, channel)(s, at=at)
    if at == 'first' and getattr(m, 'Lf', None) is not None:
        # The buck Circuit exposes capacitor voltages as states. The first
        # branch sees exactly the bank voltage, so v1 = vC0 + ESR*C*dvC0/dt.
        # vC0 is continuous at gate events. This identity holds for each
        # injected harmonic even when other ESR branches share the node.
        chan = {'Gvc': None, 'Gvg': 0, 'Zo': 1}[channel]
        c, esr = m.bank1[0]
        vc = e.state(s, 'vC0', chan=chan)
        return vc*(1. + np.where(s == 0., 1e-3j, s)*c*esr)
    if channel == 'Gvc':
        return e.Gvc(s)
    return getattr(e, channel)(s, closed=False)


def event_curve(d, r, channel, freq, at='load'):
    """Return complex, open-voltage-loop samples in caller order. freq is in Hz.

    Pass r = analysis.analyze(d) for the same, unchanged project. No
    interpolation or nominal transfer function replaces an event solution.
    """
    _check(d, r, channel, at)
    try:
        supplied = np.asarray(freq)
        if supplied.ndim > 1 or supplied.dtype.kind not in 'iuf':
            raise ValueError()
        hz = np.atleast_1d(supplied.astype(float, copy=False))
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError('Supply real frequencies in Hz as a scalar or one-dimensional array.') from exc
    if not hz.size or not np.all(np.isfinite(hz)) or np.any(hz < 0.):
        raise ValueError('Supply one or more finite, nonnegative frequencies in Hz.')
    unique, indices = np.unique(hz, return_inverse=True)
    try:
        with np.errstate(over='raise', invalid='raise', divide='raise'):
            s = 2j*np.pi*unique
            e = _solve(d, r)
            values = np.asarray(_sample(e, r.model, channel, s, at), dtype=complex)
    except (ArithmeticError, np.linalg.LinAlgError, RuntimeError, ValueError) as exc:
        raise ValueError(f'Event model could not evaluate {channel}. {exc}') from exc
    if values.shape != unique.shape or not np.all(np.isfinite(values)):
        raise ValueError(f'The event model gave a singular or nonfinite {channel} response.')
    return values[indices].reshape(-1)


def event_pole(d, r):
    """Signed real-pole frequency in Hz on the book's one-clock buck/forward cases.

    For x[k+1]=z*x[k] and exp(-2*pi*f*T)=z, take the largest positive
    real z. A negative f denotes growth. This excludes oscillatory modes
    and is not a test of full stability or transfer-function observability.
    """
    if d['top'] not in ('buck', 'forward') or d['phases'] != 1:
        raise ValueError('This real-pole extraction requires a single-phase buck or forward converter.')
    _check(d, r, 'Gvc', 'load')
    try:
        e = _solve(d, r)
        z = np.asarray(e.multipliers(), dtype=complex)
    except (ArithmeticError, np.linalg.LinAlgError, RuntimeError, ValueError) as exc:
        raise ValueError(f'Cannot calculate event multipliers. {exc}') from exc
    if not np.all(np.isfinite(z)) or not np.isclose(e.T, r.model.Ts, rtol=1e-10, atol=0.):
        raise ValueError('A finite single-period event map is required.')
    # Projection at a switching event can leave numerical zeros in the map.
    tol = 100*np.finfo(float).eps*max(1., float(np.max(abs(z), initial=0.)))
    positive = z.real[(abs(z.imag) <= tol) & (z.real > tol)]
    if not positive.size:
        raise ValueError('The event map has no resolvable positive real multiplier.')
    return float(-np.log(positive.max())/(2*np.pi*e.T))
