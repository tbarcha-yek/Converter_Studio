"""Type II component synthesis and open-voltage-loop design calculations."""
from math import pi, tau, atan, degrees, radians, tan, isfinite
import numpy as np

import pcm_models as pcm
from symbolic import transfer, compute, tree
from frequency import curve, methods
from loop_settings import normalize, REVERSE, DEFAULT


def compensator(par,s):
    """Controller gain magnitude convention of Eq. 10.3. Inversion is in feedback."""
    return pcm.A_of_s(pcm.type2(par['wi'],tau*par['fz'],tau*par['fp']),s)


def components(par):
    """Figure 10.1b, R2 and C1 in series, C2 shunting the pair."""
    p=normalize(par)
    if 'opto' in p:
        o=p['opto']
        return {'ru':o['Ru'],'rled':o['RLED'],'c1':o['C1'],'rpu':o['Rpu'],'rb':1000.}
    ct=1/(p['r1']*p['wi'])
    c2=ct*p['fz']/p['fp']
    c1=ct-c2
    if min(ct,c1,c2)<=0 or not isfinite(ct):
        raise ValueError('The requested capacitance cannot be represented.')
    out={'r1':p['r1'],'c1':c1,'c2':c2,'r2':1/(tau*p['fz']*c1),'ct':ct}
    if p['sense']=='split' and p['k']>1:
        out['rh']=p['r1']*(p['k']-1)
        out['ch']=p['tau']/out['rh']
    if not all(isfinite(v) and v>0 for v in out.values()):
        raise ValueError('The component values must be positive and finite.')
    return out


def from_components(par,r1,r2,c1,c2):
    if not all(isfinite(v) and v>0 for v in (r1,r2,c1,c2)):
        raise ValueError('Use positive finite resistances and capacitances.')
    ct=c1+c2
    return normalize(dict(par,r1=r1,wi=1/(r1*ct),fz=1/(tau*r2*c1),fp=ct/(tau*r2*c1*c2)))


def combine(a,b,s,par):
    """Load and first-bank responses to the same disturbance, Chapter 16."""
    if par['sense']=='load':return a
    if par['sense']=='first':return b
    x=s*par['tau']
    return (a+x*b)/(par['k']+x)


def sensed(d,r,p,hz,method='pocket',ch='Gvc'):
    base=curve(d,r,ch,method,hz)
    if p['sense']=='load':
        return base
    first=curve(d,r,ch,method,hz,'first')
    return combine(base,first,2j*pi*hz,p)


def ordinary(d,r,p,hz):
    s=2j*pi*hz
    return sensed(d,r,p,hz)*compensator(p,s)


def closed(d,r,p,hz,ch):
    """Rank-one feedback. Retain both measurement nodes for a post-filter."""
    s=2j*pi*hz
    a=compensator(p,s)
    plant=curve(d,r,'Gvc','pocket',hz)
    meas=sensed(d,r,p,hz)
    out=curve(d,r,ch,'pocket',hz)
    feed=sensed(d,r,p,hz,'pocket',ch)
    return out-plant*a*feed/(1+a*meas)


def _bank(d):
    import design
    p=d['parts']
    parts=[p[k] for k in design.bank(d,False)]
    caps=[(v['uf']*1e-6*v['qty'],v['esr']*1e-3/v['qty']) for v in parts]
    c=sum(v for v,_ in caps)
    return c,sum(v*v*res for v,res in caps)/c**2


def _pole(d,r,c,rc):
    """DC admittance driving the main bank, plus the bank ESR."""
    m=r.model
    resistive=d['parts']['load']['type']=='Resistive'
    if resistive and getattr(m,'wp',0)>0 and (not m.ccm or d['top'] in ('boost','bb','fly')):
        return float(m.wp/tau)
    try:
        t=transfer(d,r,'Zo')
        vals={**t.params,'s':1e-9j}
        for key in t.order:
            vals[key]=compute(tree(t.formulas[key]),vals)
        # Same incremental conductance and load transformation as the
        # symbolic network. A negative estimate identifies a growing pole.
        g=float((vals['U']/vals['A']).real)+float(vals['G'])
        if 'J' in vals:
            g=float((vals['U']/vals['A']+vals['Y2']/vals['J']).real)
        pole=g/(tau*c*(1+g*rc))
        if isfinite(pole):return pole
    except (ValueError,ArithmeticError,KeyError):
        pass
    return 1/(tau*c*(r.values['R']+rc)) if resistive else None


def placement_warning(d,r):
    pole=_pole(d,r,*_bank(d))
    if pole is not None and pole>0:return ''
    reason=(f'The low-frequency estimate has a right-half-plane pole at {abs(pole):.5g} Hz.'
            if pole is not None and pole<0 else 'No positive low-frequency pole estimate is available.')
    return reason+' The initial zero uses one fifth of the starting crossover, capped at half the pole frequency. Check placement manually and verify cycle stability.'


def proposal(d,r):
    """Starting frequencies. A full loop solve always follows the synthesis."""
    m,fs=r.model,r.values['Fs']
    c,rc=_bank(d)
    fz=_pole(d,r,c,rc)
    frz=getattr(m,'wrz',np.inf)/tau if m.ccm else np.inf
    if frz<=0:frz=np.inf
    fp=min(1/(tau*c*rc) if rc else fs/2,fs/2,frz)
    target=min(fs/(10 if m.ccm else 20),frz/4)
    if 'lf' in d['parts']:
        target=min(target,r.values['ff']/5)
    if d['top'] in ('forward','push','bridge'):
        target=min(target,.075*fs)
    if fz is None or fz<=0:fz=target/5
    fz=min(fz,fp*.5)
    return normalize({**DEFAULT,'fz':float(fz),'fp':float(fp),'target':float(target),
                      'sense':REVERSE[d['parts']['control']['sense']]})


def synthesize(d,r,params,mode='gain'):
    """Solve unity magnitude at the selected frequency with no fitted constants.

    'gain' keeps user break frequencies. 'auto' estimates them from the circuit.
    'phase' centers the Type II phase lead at the requested crossover.
    """
    p={**DEFAULT,**params}
    if mode=='manual':
        return normalize(p),'Manual Type II values.'
    if mode not in ('gain','phase','auto'):
        raise ValueError('Choose a Type II synthesis method.')
    if mode=='auto':
        hints=proposal(d,r)
        p.update(fz=hints['fz'],fp=hints['fp'])
    if mode=='phase':
        p.update(fz=1.,fp=2.)
    p=normalize(p)
    fc=p['target']
    if fc>=.499*r.values['Fs']:
        raise ValueError('Choose a target below 0.499 times the comparator clock.')
    if 'lf' not in d['parts'] and p['sense']!='load':
        raise ValueError('This circuit has only one output bank.')
    choices=methods(d,r,'Gvc')
    use_event=('pocket' not in choices or ('lg' in d['parts'] and 'exact' in choices))
    method='exact' if use_event else 'pocket'
    if method not in choices:
        raise ValueError('No compatible plant model at this operating point.')
    hz=np.geomspace(min(1.,fc/1000),fc,241) if mode=='phase' else np.array([fc])
    gain=sensed(d,r,p,hz,method)
    value=gain[-1]
    if not np.isfinite(value) or abs(value)==0:
        raise ValueError('The sensed transfer is zero or nonfinite at the target.')
    if mode=='phase':
        angles=np.degrees(np.unwrap(np.angle(gain)))
        plant_angle=angles[-1]-360*np.ceil(angles[0]/360)
        if angles[0]>0 and angles[0]<90 and r.values['R']>0:
            # An ordinary plant can lead slightly at low frequency.
            plant_angle=angles[-1]
        lead=p['pm']-90-plant_angle
        if not 0<lead<90:
            raise ValueError(f'The target needs {lead:.2f}° of lead. A Type II section requires between 0° and 90°. Change the target or use fixed corners.')
        ratio=tan(pi/4+radians(lead)/2)
        p.update(fz=fc/ratio,fp=fc*ratio)
    unit_gain=compensator(dict(p,wi=1.),1j*tau*fc)
    p['wi']=float(1/abs(unit_gain*value))
    label='switching' if use_event else 'analytical'
    note=f'Unity gain set at {fc:.6g} Hz using the {label} plant.'
    if mode=='phase':
        note+=f' The zero and pole give {lead:.3g}° of lead at that frequency.'
    return normalize(p),note


def optocoupler(d,r,settings,design=False):
    """Chapter 28, output-fed LED, no R2 and no external C2.

    For this network t.comp reduces exactly to the Type II equation with
    wi = kp*wz. Re-evaluate kp from the control pin bias on every solve.
    """
    # Size from the visible zero and the physical network. The equivalent
    # Type II pole and gain are outputs and are validated after biasing.
    from loop_settings import DERIVED,feedback_issue
    active={k:v for k,v in settings.items() if k not in DERIVED}
    if design:active['fz']=settings.get('fz')
    p=normalize(active,solved=False)
    issue=feedback_issue(dict(d,loop=p))
    if issue:raise ValueError(issue)
    if p['sense']!='load':raise ValueError('This TL431 circuit requires load sensing.')
    opt=p['opto']
    # The active clamp exposes its primary peak and slopes instead of c.Vc.
    # Use the same comparator command as the operating-point readout.
    bias={}
    if isinstance(r.model,pcm.ActiveClamp):
        vc=r.values.get('Vc')
        if vc is None or not isfinite(vc) or vc<=0:
            raise ValueError('The active clamp requires a positive finite comparator command for TL431 bias.')
        bias['Vc']=vc
    if design:
        if p['target']>=.499*r.values['Fs']:
            raise ValueError('Select a crossover below half the clock frequency.')
        if d['parts']['load']['type']!='Resistive' or 'lg' in d['parts'] or 'rc1' in d['parts'] or d['counts'][0]>1:
            raise ValueError('Automatic TL431 sizing requires a resistive load and one output capacitor branch without an input filter. Use fixed parts to evaluate other designs.')
        t=pcm.TL431.design(r.model,fx=p['target'],wz=tau*p['fz'],**bias,
                           **{k:v for k,v in opt.items() if k not in ('RLED','C1')})
    else:
        t=pcm.TL431(r.model,**bias,**opt)
    p.update(opto={**opt,'C1':float(t.C1),'RLED':float(t.RLED)},r1=float(t.Ru),
             wi=float(t.kp*t.wz),fz=float(t.wz/tau),fp=float(t.wo/tau))
    return normalize(p),t
