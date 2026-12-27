"""Closed voltage-loop event responses and cycle stability from the pocketbook.

The returned object is the companion's Exact, Switched or Circuit instance.
Each call constructs its own orbit. Closing a cached open-loop Circuit in place
would change its subsequent frequency responses and multipliers.
"""
import math

import numpy as np

import pcm_models as pcm
from checked_event import checked_event
from analysis import _base, source
from event_response import _CPL, event_options


_CHANNELS = ('Tv', 'Tm', 'Tstar', 'Zo', 'Gvg', 'Zin')
_NUMERIC = (ArithmeticError, np.linalg.LinAlgError, RuntimeError, ValueError)


def _positive(settings, key):
    try:
        x = float(settings[key])
    except (KeyError, ValueError, TypeError, OverflowError):
        x = math.nan
    if not math.isfinite(x) or x <= 0:
        raise ValueError(f'Enter a finite positive value for {key}.')
    return x


def _configuration(d, r, settings):
    """Validate the feedback path before dispatching to a companion solver."""
    why = event_options(d, r)['Gvc']
    if why:
        raise ValueError(why)
    wi = _positive(settings, 'wi')
    wz = math.tau*_positive(settings, 'fz')
    wp = math.tau*_positive(settings, 'fp')
    if not all(math.isfinite(x) and x > 0 for x in (wz, wp, wi/wz, 1/wp)):
        raise ValueError('The Type II coefficients are outside the numerical range.')
    comp = pcm.type2(wi, wz, wp)
    sense = settings.get('sense', 'load')
    if sense == 'load':
        return comp, sense
    if sense not in ('first', 'split'):
        raise ValueError('Choose load, first-bank or split feedback.')
    p, m = d['parts'], r.model
    if 'lf' not in p:
        raise ValueError('First-bank and split feedback require a second LC stage.')
    if 'lg' in p or p['load']['type'] != 'Resistive':
        raise ValueError('With an input filter or a nonresistive load, the event model requires load feedback.')
    if isinstance(m, pcm.Buck) and m.diode:
        raise ValueError('The diode buck event netlist supports load feedback only.')
    if isinstance(m, pcm.Forward) and (m.sr or not m.ccm):
        stage='synchronous buck' if d['top']=='buck' else 'forward'
        raise ValueError(f'The {stage} event netlist supports load feedback only.')
    if sense == 'split':
        tau, k = _positive(settings, 'tau'), _positive(settings, 'k')
        if k < 1:
            raise ValueError('The split network needs k = 1 + Rh/R1 of at least one.')
        sense = ('split', tau, k)
    return comp, sense


def event_reason(d, r, settings):
    """Cheap structural check. A supported design can still fail to converge."""
    try:
        _configuration(d, r, settings)
    except ValueError as exc:
        return str(exc)
    return ''


def event_channels(d, r, settings):
    """Empty strings for available responses, otherwise the reason for exclusion."""
    why = event_reason(d, r, settings)
    options = dict.fromkeys(_CHANNELS, why)
    if not why:
        options['Zin'] = event_options(d, r)['Zin']
        if settings.get('sense', 'load') != 'load':
            options['Zin'] = 'The input-current netlist requires load feedback for Zin.'
    return options


def solve_event(d, r, settings):
    """Solve with wi in rad/s, fz and fp in Hz, and split-network tau in s."""
    comp, sense = _configuration(d, r, settings)
    try:
        src = source(d)
        # Source resistance belongs inside the event netlist exactly once.
        m = _base(d, d['parts']['vg']['v'], [])[0] if src else r.model
        if sense != 'load':
            return checked_event(d,m,comp,sense=sense)
        # The netlist backends accept only the default sensing node and have
        # no sense keyword, even for load feedback.
        return checked_event(d,m,comp,src=src,cpl=_CPL[d['parts']['load']['type']])
    except TypeError as exc:
        # Exact dispatches a near-boundary forward orbit to its DCM netlist
        # if the CCM trajectory actually reaches zero before the next clock.
        if sense != 'load' and 'sense' in str(exc):
            raise ValueError('The switching orbit requires the netlist solver, which supports only load feedback.') from exc
        raise
    except _NUMERIC as exc:
        raise ValueError(f'Closed-loop event solution failed. {exc}') from exc


def _require_closed(e):
    if isinstance(e, pcm.Circuit):
        closed = e.ev_cl is not None
    else:
        closed = getattr(e, 'vrow', None) is not None
    if not closed:
        raise ValueError('The voltage loop must be closed with a compensator.')


def event_metrics(e):
    """Stability over one complete cycle, and margin for scaling the compensator.

    gm is in dB, fgm in Hz. lower and upper are linear gain factors. None
    denotes an unavailable or unresolved boundary. For a Circuit, a zero
    lower factor is the companion's marker for no lower crossing found.
    """
    _require_closed(e)
    try:
        z = np.asarray(e.multipliers(), dtype=complex)
        if z.ndim != 1 or not z.size or not np.all(np.isfinite(z)):
            raise ValueError('Expected finite cycle multipliers.')
        radius = float(np.max(abs(z)))
    except _NUMERIC as exc:
        raise ValueError(f'Cannot evaluate the closed-loop cycle multipliers. {exc}') from exc
    # Same threshold as stable() in all three companion backends.
    notes = []
    if hasattr(e,'studio_diagnostic'):
        notes.append(e.studio_diagnostic)
    result = dict(radius=radius, stable=radius < 1. - 1e-9, multipliers=z,
                  gm=None, fgm=None, lower=None, upper=None, notes=notes)
    circuit = isinstance(e, pcm.Circuit)
    if circuit and e.Nph > 1:
        notes.append('Tstar shows the common trip mode. Stability uses all modes over the full switching cycle.')
    if not result['stable']:
        notes.append('At least one multiplier is on or outside the stability boundary within 1e−9. There is no gain margin at this setting.')
        return result
    try:
        if circuit:
            # gain_margin() would repeat the upper and lower searches.
            lower, upper, freq = e.gain_range()
            notes.append('The multiplier search samples gain factors from 0.001 to 1000. Narrow unstable bands can be missed.')
            if math.isfinite(lower):
                result['lower'] = float(lower)
                if lower == 0:
                    notes.append('No lower stability limit was found down to 0.001 times the selected gain.')
        else:
            upper, freq = e.gain_margin()
            notes.append('The upper limit uses the folded loop gain. This solver does not search for a lower gain limit.')
    except _NUMERIC as exc:
        notes.append(f'The gain search did not resolve a boundary. {exc}')
        return result
    if math.isfinite(upper) and upper > 0:
        result.update(upper=float(upper), gm=20*math.log10(upper))
        if freq is not None and math.isfinite(freq):
            result['fgm'] = float(freq)
    else:
        notes.append('No upper stability limit was resolved in the search range.')
    return result


def event_series(e, channel, freq):
    """Native gains and closed-loop load/source responses at given frequencies in Hz.

    Tv is the ordinary return ratio, Tm the analyzer reading, and Tstar the
    folded response. Zo and Gvg always measure the load, even for first-bank
    or split sensing. Inverting outputs use the book's magnitude convention.
    At DC the companion evaluates at 0.001 rad/s.
    """
    _require_closed(e)
    if channel not in _CHANNELS:
        raise ValueError('Choose Tv, Tm, Tstar, Zo, Gvg or Zin.')
    try:
        values = np.asarray(freq)
        if values.ndim > 1 or values.dtype.kind not in 'iuf':
            raise ValueError()
        hz = np.atleast_1d(values.astype(float, copy=False))
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError('Enter one frequency or a one-dimensional array in Hz.') from exc
    if not hz.size or not np.all(np.isfinite(hz)) or np.any(hz < 0):
        raise ValueError('Enter one or more finite nonnegative frequencies in Hz.')
    unique, order = np.unique(hz, return_inverse=True)
    try:
        with np.errstate(over='raise', invalid='raise', divide='raise'):
            z = np.asarray(getattr(e, channel)(1j*math.tau*unique), dtype=complex)
    except _NUMERIC as exc:
        raise ValueError(f'The event model could not evaluate {channel}. {exc}') from exc
    if z.shape != unique.shape or not np.all(np.isfinite(z)):
        raise ValueError(f'The event model gave a singular or nonfinite {channel} response.')
    return z[order].reshape(-1)
