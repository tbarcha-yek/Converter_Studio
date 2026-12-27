"""Optional event-model comparison for a design that the companion code can represent."""
import math
import warnings
import numpy as np
import pcm_models as pcm
from checked_event import checked_event
from analysis import _base,source

def _eligible(d,m):
    p=d['parts']
    if p['load']['type']!='Resistive':
        raise ValueError('This comparison is for resistive loads. The nominal view still evaluates your selected load at its DC target.')
    if 'parallel' in p:
        raise ValueError('The event model has no parallel resistor across Lf. Remove it for a like-for-like comparison.')
    if d['phases']>1 and (not isinstance(m,pcm.Buck) or 'lg' in p):
        raise ValueError('The event model for interleaving requires ideal synchronous phases and no input filter.')
    if 'lf' in p and not isinstance(m,(pcm.Buck,pcm.Forward)):
        raise ValueError('The event model does not include this topology’s second LC stage.')
    if not isinstance(m,(pcm.Buck,pcm.Forward)) and (d['counts'][0]>1 or 'rc1' in p):
        raise ValueError('The event model requires a single output branch for this topology.')
    if isinstance(m,pcm.Forward) and (m.sr or not m.ccm or 'lg' in p) and ('lf' in p or np.ndim(m.C)):
        raise ValueError('The forward event netlist needs a single output bank with one branch and no post-filter.')
    if d['top']=='buck' and isinstance(m,pcm.Forward) and m.sr:
        raise ValueError('The unity-ratio forward equivalent is used for the nominal lossy buck. Its synchronous netlist has an extra switch and is excluded here.')

def _orbit(d,r):
    m=r.model
    _eligible(d,m)
    src=source(d)
    if src is not None:
        # The netlist includes source DCR itself. Do not give it a pre-reduced bus.
        m,_,_=_base(d,d['parts']['vg']['v'],[])
        return checked_event(d,m,src=src)
    return r.exact if r.exact is not None else checked_event(d,m)

def compare_exact(d,r):
    """Return comparable SI quantities only. Preserve the nominal solution."""
    with warnings.catch_warnings(record=True) as seen:
        warnings.simplefilter('always')
        e=_orbit(d,r)
        vals=dict(D=float(e.D),Vc=float(e.Vc))
        notes=[]
        if hasattr(e,'studio_diagnostic'):
            notes.append(e.studio_diagnostic)
        if isinstance(e,pcm.Circuit):
            if any(dev.get('ron')==pcm.RMIN or (dev['kind']=='D' and dev['r']==pcm.RMIN)
                   for dev in e.net.dev):
                notes.append('The switching netlist uses a minimum closed-device resistance of 1 µΩ, even for ideal devices. This can slightly shift duty.')
            names={x['name'] for x in e.net.dev}
            q='Q1' if 'Q1' in names else 'QA'
            rows={'v':lambda k:e.net.vrow(k,'out'),'i':lambda k:e.net.irow(k,q)}
            if d['top']=='fly' and d['variant']=='single':
                rows['sw']=lambda k:e.net.vrow(k,'sw')
            ts,w=e.wave(rows,npts=256)
            i=w['i']
            vals.update(iin_avg=float(e.Iin()),vout_pp=float(np.ptp(w['v'])),
                        Q1_peak=float(np.max(abs(i))),
                        Q1_rms=math.sqrt(np.dot(np.diff(ts),i[:-1]**2+i[1:]**2)/(2*e.T)))
            if 'sw' in w:vals['Q1_blocking']=float(max(w['sw']))
            if 'sw' in w:notes.append('Q1 voltage compares the nominal plateau at mean clamp voltage with the event-model peak, including clamp ripple.')
            notes.append('Current RMS and voltage extrema use 256 samples per switching interval, with both sides of every event retained.')
        elif isinstance(e,pcm.Switched):
            vals['tc']=float(e.tc)
        elif isinstance(e,pcm.Exact):
            notes.append('For an ideal synchronous buck, both models set D from volt-second balance. The event model computes the comparator command on the periodic orbit.')
        if r.exact is not None and 'lg' not in d['parts']:
            notes.append('The nominal DCM operating point already uses this event model for duty and command. The reconstructed ramp currents can still differ.')
        if not all(math.isfinite(x) for x in vals.values()):
            raise ValueError('The exact comparison did not produce finite values.')
        if 'lg' in d['parts']:notes.append('The event model includes the source LC network directly. The nominal calculation uses its DC drop and superimposes ripple.')
        notes.extend(dict.fromkeys(str(w.message) for w in seen if not issubclass(w.category,DeprecationWarning)))
    return vals,notes
