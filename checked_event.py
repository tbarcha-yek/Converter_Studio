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


def direct_sync_buck(d, m):
    """The nominal model is a unity-ratio forward, the hardware is Q1/Q2."""
    return (d['top']=='buck' and d['phases']==1 and
            isinstance(m,pcm.Forward) and m.sr)


def _sync_buck(m, comp, src, cpl):
    """Companion Buck.netlist with separate switch losses, DCR and sense RC.

    A unity-ratio Forward.circuit adds rectifiers and a reset network that
    do not exist in a buck. Keep complementary gates as in the hand model.
    """
    net=pcm.Net()
    vo=m.Io*m.R
    guess={'iL':m.Io-m.dIL/2}
    pcm._source(net,src,guess,m.Vg,m.Vo*m.Io)
    net.Q('in','x','Q1',ron=m.Ron)
    net.Q('x','0','Q2',ron=m.rF2)
    first='v1' if m.Lf is not None else 'out'
    net.L('x',first,m.L,'iL',r=m.RL)
    def bank(node, branches, prefix, dc):
        for k,(c,esr) in enumerate(branches):
            name=prefix+str(k)
            net.C(node,'0',c,name,r=esr)
            guess[name]=dc
    bank(first,m.bank1,'vC',m.Vo)
    if m.Lf is not None:
        net.L('v1','out',m.Lf,'iLf',r=m.RLf)
        guess['iLf']=m.Io
        bank('out',m.bank2,'vCf',vo)
    pcm._load(net,m.R,vo,cpl)
    off={'Q1':0,'Q2':1}
    gates=[[('clk',0.,{'Q2':0,'Q1':1}),('trip',m.td,off.copy())]]
    e=pcm.Circuit(net,gates,off,m.Ts,m.Ri,[('Q1',1.)],m.Vg,vo,
                  Se=m.Se,tb=m.tb,tf=m.tf,Dmax=m.Dmax,guess=guess,Vc0=m.Vc).solve()
    e.D=(e.ttrip[0]+m.td)/m.Ts
    e.studio_diagnostic='Direct synchronous buck with complementary gates. Dead-time diode conduction is omitted.'
    return e.close(comp) if comp is not None else e


def checked_event(d, model, comp=None, *, src=None, cpl=0., sense='load'):
    """Return only an orbit whose actual comparator events respect the project."""
    shifted = isinstance(model, pcm.FullBridge) and model.shifted
    limit = d['parts']['control']['limit']
    try:
        retry = False
        try:
            if direct_sync_buck(d,model):
                if sense != 'load':
                    raise ValueError('The synchronous buck switching netlist requires load feedback.')
                e = _sync_buck(model,comp,src,cpl)
            elif sense != 'load':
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
