"""Numerical voltage-loop analysis. No GUI dependencies or shared orbit caches."""
from dataclasses import dataclass, field
import math
import warnings
import numpy as np
from scipy.optimize import brentq

from analysis import analyze
from frequency import methods
from symbolic import transfer
from loop_design import synthesize, components, ordinary, compensator, closed, optocoupler
from loop_event import solve_event, event_channels, event_metrics, event_series
from loop_settings import attach

ERRORS=(ValueError, ArithmeticError, RuntimeError, np.linalg.LinAlgError)

@dataclass
class LoopResult:
    design: dict
    r: object
    params: dict
    parts: dict
    hz: np.ndarray
    notes: list
    metrics: dict
    channels: dict
    orbit: object = None
    opto: object = None
    reserves: list = field(default_factory=list)
    crossings: dict = field(default_factory=dict)
    series: dict = field(default_factory=dict)


def crossings(freq, values, response):
    """Follow the branch of pcm.crossover and refine every unity crossing.

    response takes an array of real frequencies in Hz. Works on analytical
    expressions, the event return ratio and the analyzer reading alike.
    """
    mag=np.abs(values)
    if not np.all(np.isfinite(mag)):
        raise ValueError('The requested gain is nonfinite.')
    phase=np.degrees(np.unwrap(np.angle(values)))
    phase-=360*math.ceil(phase[0]/360)
    log=np.log(freq)
    out=[]
    for i in np.flatnonzero((mag[:-1]>=1)!=(mag[1:]>=1)):
        def sample(x):
            return response(np.array([math.exp(x)]))[0]
        # Keep the bracket exact at sampled endpoints, including exact unity.
        if abs(mag[i]-1)<1e-13: x=log[i]
        elif abs(mag[i+1]-1)<1e-13: x=log[i+1]
        else: x=brentq(lambda t:abs(sample(t))-1,log[i],log[i+1],xtol=1e-12)
        angle=float(np.angle(sample(x),deg=True))
        angle+=360*round((np.interp(x,log[i:i+2],phase[i:i+2])-angle)/360)
        out.append((math.exp(x),180+angle,'down' if mag[i]>=1 else 'up'))
    return out


def phase_crossings(hz,values,response):
    """Negative-real-axis intersections of the analytical loop up to Fs/2.

    Conventional Bode reserves are kept separate from the actual event
    stability limits. A phase wrap or an imaginary-axis pole is not a root.
    """
    out=[]
    im=values.imag
    def test(x):
        return response(np.array([x]))[0]
    for i in np.flatnonzero((im[1:]>=0)!=(im[:-1]>=0)):
        root=brentq(lambda f:test(f).imag,hz[i],hz[i+1],rtol=1e-12)
        y=test(root)
        if y.real<0 and abs(y.imag)<1e-7*abs(y):
            out.append((root,-20*math.log10(abs(y))))
    y=values[-1]
    if y.real<0 and abs(y.imag)<1e-10*abs(y) and not (out and math.isclose(out[-1][0],hz[-1])):
        out.append((hz[-1],-20*math.log10(abs(y))))
    return out


def _refine_intervals(values):
    """Find rapid phase changes and underresolved local gain extrema.

    Inspect both peaks and notches, even when no sampled point has yet
    crossed unity. Tighten the curvature threshold close to 0 dB so that
    a shallow excursion there can still expose two distinct crossings.
    """
    db=20*np.log10(np.maximum(np.abs(values),1e-300))
    slope=np.diff(db)
    turns=(slope[:-1]>0)!=(slope[1:]>0)
    curvature=np.abs(np.diff(slope))
    cutoff=np.clip(.1*np.abs(db[1:-1]),1e-8,.08)
    idx=np.flatnonzero(turns & (curvature>cutoff))
    refine=np.abs(np.diff(np.unwrap(np.angle(values))))>math.pi/6
    refine[idx]=refine[idx+1]=True
    return refine


def _sweep(result,responses):
    """Share each refinement among the traces, plot, crossing list and CSV."""
    series=result.series

    def sample(extra):
        # Evaluate only new points. Keep the common Hz axis even if one
        # response becomes unavailable, e.g. at a switching singularity.
        hz=np.r_[result.hz,extra]
        order=np.argsort(hz)
        for key,fn in list(responses.items()):
            try:
                values=fn(extra)
                if not np.all(np.isfinite(values)):
                    raise ValueError('The requested gain is nonfinite.')
                series[key]=np.r_[series.get(key,[]),values][order]
            except ERRORS as exc:
                result.notes.append(f'{key} unavailable. {exc}')
                responses.pop(key)
                series.pop(key,None)
        result.hz=hz[order]

    initial=result.hz
    result.hz=np.empty(0)
    sample(initial)
    # Extend a decade at a time if a response is already below unity at
    # the left edge. The lower bound matches the companion's DC proxy.
    floor=.001/math.tau
    while any(abs(y[0])<=1 for y in series.values()):
        edge=result.hz[0]
        if edge<=floor:
            result.notes.append(f'Lower sweep limit {edge:.6g} Hz reached. A crossing below this frequency may be unresolved.')
            break
        sample(np.geomspace(max(floor,edge/10),edge,81)[:-1])
    for _ in range(7):
        if not series:break
        idx=np.flatnonzero(np.logical_or.reduce([_refine_intervals(v) for v in series.values()]))
        if not len(idx):break
        hz=result.hz
        # Bound runtime and memory for a noisy or singular spectrum.
        if len(hz)+3*len(idx)>5000:
            result.notes.append('Adaptive refinement reached its sample limit. Verify the reported crossings.')
            break
        extra=np.geomspace(hz[idx],hz[idx+1],5,axis=0)[1:-1].ravel()
        extra=np.setdiff1d(extra,hz)
        if not len(extra):break
        sample(extra)
    else:
        result.notes.append('Adaptive refinement reached its depth limit. Inspect sharp features near unity gain.')

    for key,fn in responses.items():
        try:
            points=crossings(result.hz,series[key],fn)
            result.crossings[key]=points
            fx,pm=next(((f,a) for f,a,direction in points if direction=='down'),(None,None))
            prefix={'Analytical':'analytical_','Tv':'','Tm':'tm_'}[key]
            result.metrics.update({prefix+'fc':fx,prefix+'pm':pm})
        except ERRORS as exc:
            series.pop(key)
            result.notes.append(f'{key} unavailable. {exc}')


def calculate(d,settings,mode='manual',verification=False):
    """Solve an editable design. Keep printed targets outside the calculation."""
    r=analyze(d)
    t=None
    initial=[]
    if 'opto' in settings:
        if mode not in ('manual','opto_design'):
            raise ValueError('Choose TL431 sizing or fixed optocoupler parts.')
        with warnings.catch_warnings(record=True) as captured:
            warnings.simplefilter('always')
            p,t=optocoupler(d,r,settings,mode=='opto_design')
        initial=[str(w.message) for w in captured]
        note=('RLED and C1 sized for the gain at the selected CTR.' if mode=='opto_design'
              else 'Output-fed TL431 and optocoupler. The small-signal gain follows the bias point.')
    else:
        p,note=synthesize(d,r,settings,mode)
    doc=attach(d,p)
    fs=r.values['Fs']
    start=min(10.,fs/1000.)
    if mode!='manual':
        start=min(start,p['target']/100.)
    hz=np.geomspace(start,.499*fs,600)
    if mode!='manual':
        hz=np.union1d(hz,[p['target']])
    parts=components(p)
    notes=[note]+initial
    if mode=='auto':
        from loop_design import placement_warning
        advice=placement_warning(d,r)
        if advice:notes.append(advice)
    metrics=dict(parts,fc=None,pm=None,gm=None,fgm=None,lower=None,upper=None,
                 stable=None,radius=None,min_real=None,tm_fc=None,tm_pm=None,
                 multipliers=np.array([],dtype=complex))
    options=event_channels(doc,r,p)
    result=LoopResult(doc,r,p,parts,hz,notes,metrics,options)
    if t is not None:
        result.opto=t
        metrics.update(led_i=t.IF,kp=t.kp,vk=t.Vk,rd=t.rd,rl=t.Rl,pin=t.pin,ik=t.IK,
                       ic=t.IC,rlmax=t.RLmax,opto_pole=t.wo/math.tau)
        parts['rl']=t.Rl
    if 'lf' in doc['parts'] and p['sense']=='split' and p['k']==1:
        notes.append('k = 1 is a limiting transfer. Use k above one for a finite Rh and Ch.')
    if 'lg' in doc['parts']:
        notes.append('The analytical loop gain omits the input filter. The switching solution includes its dynamics.')
    if doc['top']=='buck' and r.model.ccm:
        notes.append('Analytical Zin uses the averaged switch current of Eq. 25.2, including the selected feedback tap and any input filter. Switching Zin retains pulse timing.')
    if 'blocking' in doc['parts']:
        notes.append('The analytical curve omits the DC blocking capacitor dynamics.')
    if doc['top']=='bb':
        notes.append('The voltage variable is the magnitude of the negative rail.')
    if any(v.get('esl') for v in doc['parts'].values()):
        notes.append('Capacitor ESL is excluded from the loop models.')
    with warnings.catch_warnings(record=True) as collected:
        warnings.simplefilter('always')
        responses={}
        if 'pocket' in methods(doc,r,'Gvc'):
            responses['Analytical']=lambda f:ordinary(doc,r,p,f)
        if not options['Tv']:
            try:
                result.orbit=solve_event(doc,r,p)
                ev=event_metrics(result.orbit)
                notes.extend(ev.pop('notes'))
                metrics.update(ev,min_real=float(ev['multipliers'].real.min()))
            except ERRORS as exc:
                if result.orbit is None:
                    options.update(dict.fromkeys(options,str(exc)))
                notes.append(str(exc))
        else:
            notes.append(options['Tv'])
        if result.orbit is not None:
            for key in ('Tv','Tm'):
                responses[key]=lambda f,k=key:event_series(result.orbit,k,f)
            if r.model.ccm and not hasattr(result.orbit,'ev_cl'):
                try:
                    limit=float(result.orbit.Se_min())
                    if math.isfinite(limit):metrics['se_min']=limit
                except ERRORS as exc:
                    notes.append(f'The period-doubling ramp limit was unresolved. {exc}')
            if verification:
                if t is not None:
                    sf=np.array([300.,3000.])
                    total=event_series(result.orbit,'Tv',sf)
                    _,_,divider,led=t.loops(total,1j*math.tau*sf)
                    for label,response in [('whole',total),('div',divider),('led',led)]:
                        for f0,value in zip(sf,response):
                            metrics[f'{label}_{int(f0)}']=20*math.log10(abs(value))
            for key in ['Tv','Tm','Tstar']:
                try:
                    v=event_series(result.orbit,key,[.5*fs])[0]
                    metrics[key.lower()+'_half_db']=20*math.log10(abs(v))
                except ERRORS as exc:
                    notes.append(f'{key} at half clock unavailable. {exc}')
        _sweep(result,responses)
        if 'Analytical' in result.series:
            try:
                response=lambda f:ordinary(doc,r,p,f)
                result.reserves=phase_crossings(np.r_[result.hz,.5*fs],
                    np.r_[result.series['Analytical'],response(np.array([.5*fs]))],response)
                if result.reserves:
                    metrics['analytical_fgm'],metrics['analytical_gm']=result.reserves[0]
            except ERRORS as exc:
                notes.append(f'Analytical phase crossing unresolved. {exc}')
        notes.extend(str(w.message) for w in collected if not issubclass(w.category,DeprecationWarning))
    if not result.series:
        raise ValueError('No compatible loop response. '+' '.join(notes[1:]))
    if 'Tv' not in result.series and 'Analytical' in result.series:
        notes.append('Crossover and phase margin use the analytical plant only.')
        for k in ('fc','pm'):metrics[k]=metrics['analytical_'+k]
    metrics.update(status='Unverified',dominant=None)
    if metrics['stable'] is not None and metrics['radius'] is not None:
        boundary=abs(metrics['radius']-1)<=1e-9
        metrics['status']='Boundary' if boundary else ('Stable' if metrics['stable'] else 'Unstable')
        metrics['dominant']=max(metrics['multipliers'],key=abs)
    if metrics['stable'] is None:
        notes.append('Cycle stability is unverified. A positive phase margin alone is insufficient.')
    if metrics['fc'] is None:
        notes.append('No downward unity crossing of Tv was resolved in this span.')
    if any(len(points)>1 for points in result.crossings.values()):
        notes.append('Multiple crossings detected. The summary uses the first downward crossing.')
        if mode!='manual' and metrics['fc'] is not None:
            notes.append(f"Sizing target {p['target']:.6g} Hz. First downward crossing {metrics['fc']:.6g} Hz.")
    result.notes=list(dict.fromkeys(notes+r.alerts))
    return result


def plot_data(result,kind):
    """Return series, unit, primary crossings (or None), plus plot title."""
    d,r,p,hz=result.design,result.r,result.params,result.hz
    data=result.series
    def trace(key):
        if key in data:return data[key]
        if result.channels.get(key) or result.orbit is None:
            raise ValueError(result.channels.get(key) or 'No switching solution for this circuit.')
        return event_series(result.orbit,key,hz)
    if kind=='Tv':
        if 'Tv' not in data and 'Analytical' not in data:trace('Tv')
        series={k:data[k] for k in ('Tv','Analytical') if k in data}
        return series,'1',result.crossings[next(iter(series))],'Tv'
    if kind=='Tm':
        if 'Tm' not in result.crossings:
            raise ValueError(result.channels['Tm'] or 'Analyzer response unavailable for this operating point.')
        return {'Tm':trace('Tm'),'Tv':trace('Tv'),'T★':trace('Tstar')},'1',result.crossings['Tm'],'Tm'
    if kind in ('feed','paths'):
        if result.opto is None:
            raise ValueError('Choose TL431 and optocoupler feedback to inspect its two paths.')
        if 'Tv' not in result.crossings:
            raise ValueError(result.channels['Tv'] or 'The event model could not resolve Tv.')
        direct=trace('Tv')
        fast,slow,div,led=result.opto.loops(direct,1j*math.tau*hz)
        other={'Divider break':div,'LED break':led} if kind=='feed' else {'Fast LED':fast,'Slow divider':slow}
        return {'Tv':direct,**other},'1',result.crossings['Tv'],'Tv'
    if kind=='A':
        return {'Type II':compensator(p,1j*math.tau*hz)},'V/V',None,'A(s)'
    if kind not in ('Zo','Gvg','Zin'):
        raise ValueError('Choose a valid closed-loop response.')
    series={}
    if result.orbit is not None and not result.channels[kind]:
        series['Switching']=trace(kind)
    if kind=='Zin' and d['top']=='buck' and r.model.ccm and 'Analytical' in data:
        # Eq. 25.2. Close the voltage loop at the converter cut before
        # connecting the filter. This uses the same tap as the Tv plot.
        series['Analytical']=transfer(d,r,'Zin').evaluate(1j*math.tau*hz,Tv=data['Analytical'])
    elif kind!='Zin' and 'Analytical' in data:
        series['Analytical']=closed(d,r,p,hz,kind)
    if not series:trace(kind)
    return series,'V/V' if kind=='Gvg' else 'Ω',None,kind
