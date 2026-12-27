"""Type II settings stored in SI units. No numerical dependencies to open JSON."""
from copy import deepcopy
import math

TAPS={'load':'Load','first':'First bank','split':'Split'}
REVERSE={v:k for k,v in TAPS.items()}
DEFAULT={'wi':10000.,'fz':450.,'fp':20000.,'target':5000.,'pm':65.,'r1':1e4,
         'tau':330e-6,'k':1.1,'sense':'load'}
FIELDS=set(DEFAULT)-{'sense'}
DERIVED={'wi','fz','fp','r1'}
OPTO={'RLED':39.,'C1':47e-9,'CTR':1.,'Ru':10000.,'Rpu':1000.}


def normalize(settings, *, solved=True):
    if type(settings)!=dict or set(settings)-set(DEFAULT)-{'opto'}:
        raise ValueError('Unknown Type II setting.')
    out={**DEFAULT,**settings}
    if out['sense'] not in TAPS:
        raise ValueError('Choose a valid feedback tap.')
    for key in FIELDS:
        v=out[key]
        if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or v<=0:
            raise ValueError(key+' must be a positive finite number.')
        out[key]=float(v)
    if 'opto' in out:
        o=out['opto']
        if type(o)!=dict or set(o)!=set(OPTO):
            raise ValueError('Incomplete TL431 network.')
        if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or v<=0 for v in o.values()):
            raise ValueError('Use positive finite TL431 and optocoupler values.')
        out['opto']={k:float(v) for k,v in o.items()}
    if solved and out['fp']<=out['fz']:
        raise ValueError('The Type II high-frequency pole must lie above its zero.')
    if out['k']<1:
        raise ValueError('The split factor k must be at least 1.')
    if out['pm']>=180:
        raise ValueError('Target phase margin must be below 180°.')
    return out


def stored(d):
    if d.get('loop') is None:
        return None
    loop=d['loop']
    if type(loop)!=dict:raise ValueError('Incomplete Type II compensator.')
    if set(loop)-{'opto'}!=FIELDS and not ('opto' in loop and set(loop)-{'opto'}==FIELDS-DERIVED):
        raise ValueError('Incomplete Type II compensator.')
    return normalize({**d['loop'],'sense':REVERSE[d['parts']['control']['sense']]})


def attach(d,settings):
    """Store the actual design, not a request to retune after each circuit change."""
    par=normalize(settings)
    result=deepcopy(d)
    if 'lf' not in d['parts'] and par['sense']!='load':
        raise ValueError('First-bank or split sensing requires the second LC stage.')
    result['parts']['control']['sense']=TAPS[par['sense']]
    result['loop']={k:v for k,v in par.items() if k!='sense'}
    return result


def feedback_issue(d):
    """An incompatible edit keeps the attached parts until the user detaches them."""
    if 'opto' in (d.get('loop') or {}):
        if d['top'] not in ('forward','push','bridge','fly'):
            return 'TL431 feedback requires isolation. Detach the controller or undo the topology change.'
        if 'lf' in d['parts'] or d['parts']['control']['sense']!='Load':
            return 'TL431 feedback requires one output bank. Undo the post-filter or detach the controller to use Type II.'
    return ''


def same_controller(a,b):
    """Derived TL431 gain and design targets are not fitted components."""
    first,second=a.get('loop') or {},b.get('loop') or {}
    if 'opto' in first and 'opto' in second:
        return first['opto']==second['opto'] and a['parts']['control']['sense']==b['parts']['control']['sense']
    return first==second and a['parts']['control']['sense']==b['parts']['control']['sense']


def refresh_bias(d):
    """Recompute an optocoupler's equivalent Type II values without resizing parts.

    The editor can also save a draft with no valid bias, or run without SciPy.
    In that case leave the derived fields absent instead of recording stale data.
    """
    if 'opto' not in (d.get('loop') or {}):return d
    p=stored(d)
    if not feedback_issue(d):
        try:
            import warnings
            from analysis import analyze
            from loop_design import optocoupler
            with warnings.catch_warnings():
                warnings.simplefilter('ignore',RuntimeWarning)
                params,_=optocoupler(d,analyze(d),p)
            return attach(d,params)
        except (ImportError,ArithmeticError,RuntimeError,ValueError):
            # Bias problems are reported in Voltage loop and Control diagram.
            pass
    copy=deepcopy(d)
    for k in DERIVED:copy['loop'].pop(k,None)
    return copy
