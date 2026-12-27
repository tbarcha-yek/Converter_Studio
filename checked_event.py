"""Physical checks shared by Exact check, Bode plots and voltage-loop analysis."""
import platform

import numpy as np
import scipy

import pcm_models as pcm


_NUMERIC = (ArithmeticError, np.linalg.LinAlgError, RuntimeError, ValueError)


def _versions():
    return f'Python {platform.python_version()}, NumPy {np.__version__}, SciPy {scipy.__version__}'


def _trip_fractions(e, period):
    """Local clock fractions, excluding the propagation delay after each trip."""
    if isinstance(e, pcm.Circuit):
        trips = list(e.ttrip)
        if e.ev_cl is not None:
            closed = [step['t'] for step in e.log_cl if step['ev'][0] == 'trip']
            if len(closed) != e.Nph:
                raise ValueError('The closed cycle needs one comparator trip per clock.')
            trips.extend(closed)
        if len(e.ttrip) != e.Nph:
            raise ValueError('The open cycle needs one comparator trip per clock.')
        return np.asarray(trips)/period
    if isinstance(e, pcm.Switched):
        return np.array([e.ttrip/period])
    # Exact stores absolute times modulo the common switching period.
    return np.mod(np.asarray(e.trips)/period - np.arange(e.N)/e.N, 1.)


def _bridge_check(e, limit, retry):
    """Use the same normalized closure residual as the companion Newton solve."""
    o = e.orbit
    end = o['log'][-1]['xm']
    residual = max(np.max(abs(end[:e.m]-o['x'])/(1+abs(o['x']))), abs(end[e.m])/e.T)
    if e.ev_cl is not None:
        err = abs(e.log_cl[-1]['xm']-e.xcl)/(1+abs(e.xcl))
        residual = max(residual, np.max(err))
    if not np.isfinite(residual) or residual > e.ptol:
        raise ValueError(f'Bridge cycle residual {residual:.3g} exceeds {e.ptol:.3g}.')
    log = e.log_cl if e.ev_cl is not None else o['log']
    sequence = ' → '.join(''.join(map(str,step['key'])) for step in log if step['ev'][0]=='trip')
    margin = (limit-max(_trip_fractions(e,e.Ts)))*100
    init = 'Cold restart. ' if retry else ''
    e.studio_diagnostic = (f'{init}Bridge residual {residual:.2g}. Trip states {sequence} '
                           f'({", ".join(e.names)}). Duty headroom {margin:.4g} percentage points. '
                           + _versions())


def checked_event(d, model, comp=None, *, src=None, cpl=0., sense='load'):
    """Return only an orbit whose actual comparator events respect the project."""
    shifted = isinstance(model, pcm.FullBridge) and model.shifted
    limit = d['parts']['control']['limit']
    try:
        retry = False
        try:
            if sense != 'load':
                e = pcm.Exact(model, comp, sense=sense)
            else:
                e = pcm.Exact(model, comp, src=src, cpl=cpl)
        except _NUMERIC:
            if not shifted:
                raise
            # Floating bridge legs can drive the default warm start onto a
            # limiting event. Restart Newton directly at the analytical guess,
            # keeping the same circuit, duty limit, controller and tolerances.
            retry = True
            e = model.circuit(src, cpl).solve(warm=0)
            e.D = (e.ttrip[0]+model.td)/model.Ts
            e.x0 = dict(zip(e.net.st,e.orbit['x']))
            if comp is not None:
                e.close(comp)
        # Buck.netlist uses the companion's own 99% default. Its periodic
        # command can differ from the nominal command with a source filter.
        trips = _trip_fractions(e,model.Ts)
        if not trips.size or not np.all(np.isfinite(trips)) or min(trips) <= 0:
            raise ValueError('No valid comparator trip on every clock.')
        if max(trips) >= limit:
            raise ValueError(f'Event comparator trip at {max(trips):.5%} reaches or exceeds '
                             f'the configured duty limit of {limit:.5%}.')
        if isinstance(e,pcm.Circuit):
            e.Dmax = limit
            # The synchronous Buck netlist returns the raw Circuit without
            # a duty attribute. Compare switch on-time, not command duration.
            if isinstance(model,pcm.Buck) and not hasattr(e,'D'):
                e.D = (e.ttrip[0]+model.td)/model.Ts
        if shifted:
            _bridge_check(e,limit,retry)
        return e
    except _NUMERIC as exc:
        if shifted:
            raise ValueError(f'Phase-shift bridge orbit unresolved. {exc} ({_versions()})') from exc
        raise
