"""Map an editable project to the pocketbook's unmodified Python models.

All adapters use SI. Calculations are independent of Tk and of the reference
tables. A loaded project is never modified by a solve.
"""
from dataclasses import dataclass
from copy import copy
from math import isfinite, pi, sqrt
import warnings

import numpy as np
import design
import pcm_models as pcm

@dataclass
class Result:
    model: object
    wave: object
    values: dict
    notes: list
    alerts: list
    method: str
    mode: str
    exact: object = None

def _cap(part):
    return part['uf']*part['qty']*1e-6, part['esr']*1e-3/part['qty']

def _bank(d, second=False, scalar=False):
    p=d['parts']
    pairs=[_cap(p[k]) for k in design.bank(d,second)]
    rc=p.get('rc2' if second else 'rc1')
    if rc:pairs.append((rc['uf']*1e-6,rc['ohm']))
    if len(pairs)==1:return pairs[0]
    if not scalar:return tuple(map(list,zip(*pairs)))
    # Series expansion of the parallel admittance about s=0.
    c=sum(x for x,r in pairs)
    return c,sum((x/c)**2*r for x,r in pairs)

def source(d):
    p=d['parts']
    if 'lg' not in p:return None
    c,r=_cap(p['cg'])
    dam=p.get('input_rc')
    return pcm.InputFilter(p['lg']['uh']*1e-6,c,p['lg']['dcr']*1e-3,r,
                           dam['uf']*1e-6 if dam else None,dam['ohm'] if dam else 0.)

def _check_symmetry(d):
    p,t=d['parts'],d['top']
    device=lambda x:{k:p[x][k] for k in design.fields(d,x)}
    if t=='buck' and d['phases']>1:
        for i in range(2,d['phases']+1):
            for key in ('l','q','d'):
                if device(key+str(i))!=device(key+'1'):
                    raise ValueError('The interleaved hand model needs equal phases. Select '
                                     +key.upper()+'1 and apply its settings to all phases.')
    if t in design.BRIDGES:
        if device('d1')!=device('d2'):
            raise ValueError('Use matching rectifiers for the two half-cycles.')
        if 'l2' in p and p['l1']!=p['l2']:
            raise ValueError('The current-doubler hand model requires equal L1 and L2, including DCR.')
        if p['control']['skew']!=0:
            raise ValueError('Set timing skew to 0 ns for a balanced two-pulse operating point.')
        rq=lambda i:p['q'+str(i)]['ron']
        if (t=='push' and rq(1)!=rq(2)) or (t=='bridge' and not np.isclose(rq(1)+rq(4),rq(2)+rq(3),rtol=1e-10,atol=0)):
            raise ValueError('Match the two conducting primary path resistances for balanced operation.')
        if d['variant']=='shift' and len({rq(i) for i in range(1,5)})!=1:
            raise ValueError('Match all four primary on-resistances for phase-shift operation. '
                             'The bridge model uses identical switches for driven and freewheel paths.')
    if d['variant'] in ('shift','clamp') and len({x['dead'] for k,x in p.items() if k.startswith('q')})!=1:
        raise ValueError('Give the primary switches equal dead times for this model.')
    if t=='forward':
        a,b=p['d1'],p['d2']
        if (a['type']=='Diode')!=(b['type']=='Diode') or (a['type']!='Diode' and a['dead']!=b['dead']):
            raise ValueError('Select two diodes or two synchronous rectifiers with the same dead time.')

def _base(d,vg,notes):
    p,t,v,N=d['parts'],d['top'],d['variant'],d['phases']
    ctrl,load=p['control'],p['load']
    vo=load['vo']
    io=load['watts']/vo if load['type']=='Constant power' else load['io']
    if ctrl['mode']!='Peak current mode':
        raise ValueError('Select Peak current mode under PWM control. Voltage-mode projects can be edited, but this solver requires a current comparator.')
    _check_symmetry(d)
    if load['type']!='Resistive':
        notes.append('The nominal load uses V/I at the target. Ripple uses the local incremental conductance. Use Voltage loop to check cycle stability where a switching model is available.')
    if any(x.get('esl',0)>0 for x in p.values()):
        notes.append('The operating-point equations use C and ESR. They omit capacitor ESL.')
    two_banks=t=='buck' or (t=='forward' and v!='clamp')
    c,r=_bank(d,scalar=not two_banks)
    if not two_banks and ('rc1' in p or d['counts'][0]>1):
        notes.append('This model accepts one capacitor. The operating point uses total capacitance and low-frequency equivalent ESR, including the RC branch.')
    args=dict(Vg=vg,Vo=vo,R=vo/io,Fs=ctrl['fs']*1e3,Ri=ctrl['ri'],Se=ctrl['se']*1e3,
              C=c,Rc=r,td=ctrl['td']*1e-9,tb=ctrl['tb']*1e-9)
    if 'lf' in p:
        rf=p['lf']['dcr']*1e-3
        if 'parallel' in p:rf=rf/(1+rf/p['parallel']['ohm'])
        args['Vo']+=io*rf
        if two_banks:
            cf,rcf=_bank(d,True)
            args.update(Lf=p['lf']['uh']*1e-6,RLf=rf,Cf=cf,Rcf=rcf)
        else:
            args['R']=args['Vo']/io
            notes.append('The hand model sees the first bank and the DC load including the post-filter drop. The second network is evaluated separately for ripple.')
        notes.append('Vo in the model is the first-bank voltage. The specified target is downstream of Lf. Feedback selection affects closed-loop dynamics only.')
    if 'l1' in p:args['L']=p['l1']['uh']*1e-6
    sr=p['d1']['type']!='Diode'
    def diode(i):
        x=p['d'+str(i)]
        return (0.,x['ron']*1e-3) if sr else (x['vf'],x['rf']*1e-3)
    q=lambda i:p['q'+str(i)]['ron']*1e-3
    vf,rf=diode(1)
    tf=ctrl['tf']*1e-9
    if t=='buck':
        if vg<=args['Vo']:raise ValueError('A buck needs the converter input above the first-bank voltage.')
        rl=p['l1']['dcr']*1e-3
        if sr and p['d1']['dead']:
            notes.append('Synchronous buck uses the channel drop with complementary gates. Dead-time diode conduction is omitted.')
        ideal=not(q(1) or vf or rf or rl or tf)
        if ideal and (N==1 or sr):
            return pcm.Buck(**args,phases=N,diode=not sr), 'Buck',1
        if N>1:
            # One of N identical phases supplies 1/N of the output current.
            # Referring the shared network to that phase multiplies all Z by N.
            args['R']*=N
            for k,scale in [('C',1/N),('Rc',N),('Cf',1/N),('Rcf',N),('Lf',N),('RLf',N)]:
                if k in args:
                    a=np.asarray(args[k])*scale
                    args[k]=a.tolist()
            notes.append('The balanced solution uses one phase at Io/N, with the shared impedances referred to it. Clocks are interleaved for ripple and stresses.')
        # Ch. 18 explicitly permits n=1 with no magnetizing or leakage path.
        # The series switch contributes Rpri. There is no forward diode.
        m=pcm.Forward(**args,n=1.,Rpri=q(1),RL=rl,VF=(0.,vf),rF=(0.,rf),
                      Dmax=ctrl['limit'],tf=tf,sr=sr,tsr=0.)
        notes.append('Buck with conduction drops uses the Chapter 18 unity-ratio equivalent, without magnetizing or leakage inductance.')
        return m, 'Buck · unity-ratio Forward',N
    args.update(Dmax=ctrl['limit'],tf=tf)
    if t in design.INDIRECT and sr:
        notes.append('The synchronous rectifier is modeled as a one-way, zero-drop device with channel resistance. It turns off at zero current. Gate timing is omitted.')
    if t in ('boost','bb'):
        if t=='boost' and vg>=vo+vf:raise ValueError('Use an output above the input for boost operation.')
        cls=pcm.Boost if t=='boost' else pcm.BuckBoost
        return cls(**args,RL=p['l1']['dcr']*1e-3,Ron=q(1),VF=vf,rF=rf),cls.__name__,1
    xf=p['xfmr']
    rw=xf['rp']*1e-3
    if 'resonant' in p:rw+=p['resonant']['dcr']*1e-3
    if 'blocking' in p:rw+=p['blocking']['esr']*1e-3
    args.update(n=xf['n'],Lm=xf['lm']*1e-6,Llk=xf['llk']*1e-9,Rsec=xf['rs']*1e-3,
                Rpri=rw+q(1)+(q(2) if v=='two' else q(4) if t=='bridge' else 0.))
    if 'reset' in p:notes.append('The reset path uses ideal diodes in the book model. Reset diode drops are excluded.')
    if t=='fly':
        if v=='single':
            args.update(Rcl=p['clamp']['ohm'],Ccl=p['clamp']['uf']*1e-6)
            notes.append('The clamp model omits the RCD diode drop. Leakage is primary-referred.')
        return pcm.Flyback(**args,kind='two' if v=='two' else 'clamp',VF=vf,rF=rf),'Flyback',1
    args.update(RL=p['l1']['dcr']*1e-3,sr=sr,tsr=p['d1']['dead']*1e-9 if sr else 0.,
                Vsd=ctrl['vsd'],rsd=ctrl['rsd']*1e-3)
    dead=p['q1']['dead']*1e-9
    if t=='forward':
        vf2,rf2=diode(2)
        args.update(VF=(vf,vf2),rF=(rf,rf2))
        if v=='clamp':
            if 'clamp_rc' in p:args.update(Cd=p['clamp_rc']['uf']*1e-6,Rd=p['clamp_rc']['ohm'])
            return pcm.ActiveClamp(**args,Rw=rw,tdz=dead,Ccl=p['clamp']['uf']*1e-6,
                                   Rcl=q(2)+p['clamp']['esr']*1e-3),'ActiveClamp',1
        return pcm.Forward(**args,kind=v,nr=xf.get('nr',1.)),'Forward',1
    args.update(doubler=d['secondary']=='doubler',VF=vf,rF=rf,Rw=rw)
    if t=='push':return pcm.PushPull(**args),'PushPull',1
    if 'blocking' in p:args['Cb']=p['blocking']['uf']*1e-6
    if 'resonant' in p:args['Lr']=p['resonant']['uh']*1e-6
    if v=='shift' and sr and args['Llk']==0 and not args.get('Lr'):
        raise ValueError('A synchronous phase-shifted bridge requires leakage or primary series inductance.')
    return pcm.FullBridge(**args,shifted=v=='shift',tdz=dead if v=='shift' else 0.),'FullBridge',1

def _exact_boost(m):
    """The Ch. 22/23 CCM expression for D ceases to apply below the boundary."""
    e=pcm.Exact(m)
    t,channels=e.wave({'i':'iL'},npts=64)
    i=channels['i']
    idx=[x['name'] for x in e.net.dev].index('D1')
    ds=sum(ev['dur'] for ev in e.orbit['log'] if ev['key'][idx])/m.Ts
    m=copy(m)
    m.D,m.Ds,m.Vc=e.D,ds,e.Vc
    m.ccm=bool(m.D+ds>=1-1e-10)
    m.Iv,m.Ipk=max(0.,float(i.min())),float(i.max())
    m.dIL=m.Ipk-m.Iv
    m.IL=float(sum(np.diff(t)*(i[1:]+i[:-1])/2)/m.Ts)
    return m,e

def _post(d, vals, alerts):
    """Find peaks of |Vo/V1|² by bracketing zeros of its derivative.

    KCL gives H=(1+Gp ZL)/(1+ZL(Gp+Y)), where ZL includes winding
    resistance and Y comprises the load and all downstream RC branches.
    The pole locations anchor the search near narrow resonances.
    """
    from numpy.polynomial import Polynomial as Poly
    p = d['parts']
    if 'lf' not in p:
        return
    lf = p['lf']['uh']*1e-6
    rl = p['lf']['dcr']*1e-3
    gp = 1/p['parallel']['ohm'] if 'parallel' in p else 0.
    branches = [_cap(p[k]) for k in design.bank(d,True)]
    omega = 1/sqrt(lf*sum(c for c,r in branches))
    vals['ff'] = omega/(2*pi)
    if 'rc2' in p:
        branches.append((p['rc2']['uf']*1e-6,p['rc2']['ohm']))
    g = {'Resistive':1.,'Constant current':0.,'Constant power':-1.}[p['load']['type']]/vals['R']
    # Scale by the nominal LC frequency and combine identical RC time
    # constants to avoid introducing unnecessary repeated poles.
    groups = {}
    for c,r in branches:
        groups[c*r] = groups.get(c*r,0.)+c
    s = Poly([0.,omega])
    yn, yd = Poly([g]), Poly([1.])
    for rc,c in groups.items():
        factor = 1.+rc*s
        yn, yd = yn*factor + yd*c*s, yd*factor
    zl = rl+s*lf
    num = yd*(1.+gp*zl)
    den = num + zl*yn
    poles = den.roots()
    if not len(poles) or np.any(poles.real > 1e-12*abs(poles)):
        alerts.append('The isolated post-filter has an unstable or singular incremental load. Peak gain is withheld.')
        return
    if np.any(poles.real >= -1e-12*abs(poles)):
        alerts.append('The post-filter resonance is undamped or numerically marginal. Peak gain may be unbounded.')
        return

    # Differentiate the actual admittance. Forming the high-order squared
    # numerator and denominator can lose peaks for widely separated ESRs.
    from scipy.optimize import brentq
    def response(w):
        jw = 1j*w
        z = rl+jw*lf
        path = z/(1+gp*z)
        y = sum(jw*c/(1+jw*c*r) for c,r in branches)+g
        dy = sum(1j*c/(1+jw*c*r)**2 for c,r in branches)
        inv = 1+path*y
        dinv = dy*path + y*1j*lf/(1+gp*z)**2
        # Sign of the slope of |H|² without dividing by |inv|⁴.
        return np.abs(1/inv), -(dinv*inv.conjugate()).real

    anchors = [omega,*abs(poles),*(1/t for t in groups if t>0)]
    lo,hi = min(anchors)/100,max(anchors)*100
    w = np.unique(np.r_[0.,anchors,np.geomspace(lo,hi,1200)])
    peaks, slope = response(w)
    best = peaks.argmax()
    peak, at = peaks[best], w[best]
    for i in np.flatnonzero((slope[:-1]>0)&(slope[1:]<=0)):
        root = brentq(lambda f:response(f)[1],w[i],w[i+1],xtol=1e-12)
        gain = response(root)[0]
        if gain > peak:
            peak,at = gain,root
    vals['Qf'] = float(peak)
    vals['fQf'] = float(at/(2*pi))
    if num.degree() == den.degree():
        limit = abs(num.coef[-1]/den.coef[-1])
        if limit > vals['Qf']:
            vals['Qf'] = float(limit)
            vals.pop('fQf')
            alerts.append('The ideal post-filter reaches its peak gain only in the high-frequency limit.')

def _solve(d,vg):
    import waves
    p,t=d['parts'],d['top']
    ctrl=p['control']
    notes=[]
    m,method,scale=_base(d,vg,notes)
    if not (0<m.D<1) or getattr(m,'Dcl',1.)<=0:
        raise ValueError('Duty and the available off-time must both be positive. Check the voltage ratio, losses and dead time.')
    exact=None
    if isinstance(m,pcm.Boost) and not m.ccm:
        m,exact=_exact_boost(m)
        method+=' · exact orbit'
        notes.append('Below the hand model’s CCM range, the book’s event-driven solver supplies duty, conduction intervals and peak current. The displayed traces still use linear segments.')
    elif not m.ccm and isinstance(m,(pcm.ActiveClamp,pcm.PushPull)):
        raise ValueError('The diode handover assumed by the hand model is absent at this load. Light-load clamp and bridge operation requires an event solution. Increase the load or select a synchronous pair.')
    if m.ccm and getattr(m,'De',m.D)>=1:
        raise ValueError('The effective energy-transfer interval fills the clock. Check turns ratio and input voltage.')
    start=0.
    if isinstance(m,pcm.ActiveClamp):start=m.tdz
    elif isinstance(m,pcm.Forward) and m.sr:start=m.tsr
    elif isinstance(m,pcm.PushPull) and not m.shifted:start=m.ton
    trip=m.D*m.Ts-m.td+start
    arm=getattr(m,'ton',0.) if isinstance(m,pcm.PushPull) else start
    blank=trip-arm-m.tb
    head=ctrl['limit']*m.Ts-trip
    if blank<=0:raise ValueError('Comparator trip falls inside blanking. Reduce the blanking time or turn-off delay.')
    if head< -1e-12*m.Ts:raise ValueError(f'Comparator trip needs {trip/m.Ts:.3%} of the clock, above the {ctrl["limit"]:.3%} duty limit.')
    if m.D*m.Ts+start>=m.Ts or (getattr(m,'shifted',False) and m.D*m.Ts+m.tdz>=m.Ts):
        raise ValueError('The commanded pulse and dead time do not fit in a clock period.')
    if ctrl['tf']*1e-9>=trip-arm:raise ValueError('The sense-filter time constant reaches the trip time. The short-delay approximation cannot be used.')
    if exact is None:
        # Evaluating pocket also invokes the book's model-domain checks.
        g=float(np.real(pcm.pocket(m,0j)[0]))
    io=m.Io*scale
    load=p['load']['vo']
    vals=dict(Vg=vg,VL=load,Vo=m.Vo,Io=io,Po=load*io,R=load/io,Fs=m.Fs,Ts=m.Ts,
              D=m.D,ccm=bool(m.ccm),ton=m.D*m.Ts,trip=trip,blank=blank,headroom=max(0,head),
              Dcmd=trip/m.Ts,limit=ctrl['limit'],Ipk=m.Ipk)
    keys='Iocrit tc tc2 Vc Ds Ip Im Imv Imp Vsw Vrr Vcl Pcl Pret Vor Dcl fr Dreset Icl'
    if not exact:
        keys+=' Sn Sf Sm Sr Se Vap Vdt mc Qp Kdc wp wz wrz kpk Kinf mS mm fcl'
        if m.ccm:keys+=' De mcDp'
        if t!='fly':keys+=' Von Voff'
        vals['Gvc0']=g
    for key in keys.split():
        if hasattr(m,key) and isfinite(getattr(m,key)):vals[key]=float(getattr(m,key))
    if 'Iocrit' in vals:vals['Iocrit']*=scale
    if t=='buck':
        for key in ('Ip','Im','Sm','Dreset','tc','Vdt'):vals.pop(key,None)
        if not hasattr(m,'Von'):
            vals['Von'],vals['Voff']=m.Vg-m.Vo,m.Vo
    if t=='fly':
        vals.update(Von=m.Vonp,Voff=m.Vor)
        vals.pop('Vap',None)  # model Vap is secondary-referred, unlike the displayed primary slopes
        if m.kind=='two' or not m.Llk:vals.pop('fcl',None)
        if not m.Llk and m.kind!='two':notes.append('No leakage energy is present. Blocking uses reflected output voltage.')
    if isinstance(m,pcm.ActiveClamp):
        vals['Vc']=m.Ri*m.Ip-(m.Sn+m.Sm)*(m.td+m.tf)+m.Se*trip
        notes.append('The active-clamp command is estimated from the primary peak, slopes and delay. Clamp resonance fr uses Ccl alone.')
    if t in design.BRIDGES:vals['Fdevice']=m.Fs/2
    if hasattr(m,'IL'):vals['IL']=m.IL
    if getattr(m,'sr',False):vals['rev']=bool(m.rev)
    if not m.ccm:
        if m.D+m.Ds>1+1e-9:raise ValueError('The rising and falling intervals exceed one period.')
        vals['idle']=max(0,1-m.D-m.Ds)
        vals.pop('Qp',None)
    if t=='fly':iv=m.Iv
    else:iv=m.Ipk-m.dIL if m.ccm else 0.
    vals['Iv'],vals['dIL']=iv,m.Ipk-iv
    if isinstance(m,pcm.Forward) and t=='forward':
        vals['reset_margin']=(1-m.D/m.Dreset)*m.Ts
    if not all(isfinite(x) for x in vals.values()):raise ValueError('A calculated value is not finite. Check the operating point.')
    if scale>1:
        # The waveform builder expects total load current for all phases.
        wm=copy(m)
        wm.Io=io
    else:wm=m
    wave=waves.build(d,wm)
    if 'Vc' in vals:
        waves.add_sense(wave,d,vals['Vc'])
    vals.update(wave.metrics)
    for part in wave.stresses:
        for attr in ('peak','rms','mean','blocking'):
            x=getattr(part,attr)
            if x is not None:vals[part.part+'_'+attr]=x
    alerts=[]
    _post(d,vals,alerts)
    mode='CCM' if m.ccm else 'DCM'
    if m.ccm and iv< -1e-10:mode='Forced CCM'
    if not m.ccm and vals['idle']<1e-9:mode='Boundary'
    if m.ccm and iv>=-1e-10 and iv<=1e-10 and p['d1']['type']=='Diode':mode='Boundary'
    return Result(m,wave,vals,notes+wave.notes,alerts,method,mode,exact)

def analyze(d):
    """Solve the high-input-voltage branch and keep only final-point diagnostics."""
    design.validate(d)
    p=d['parts']
    src=source(d)
    vin=p['vg']['v']
    vg=vin
    try:
        for _ in range(40):
            with warnings.catch_warnings(record=True) as captured, np.errstate(over='raise',invalid='raise'):
                warnings.simplefilter('always')
                out=_solve(d,vg)
            if vg*out.values['iin_avg'] < out.values['Po']*(1-1e-4):
                msg=('The reconstructed current implies input power below load power. '
                     'Near cancellation of forward and reverse current can make the mean unreliable. ')
                if src and src.RL:raise ValueError(msg+'The input-filter DC drop cannot be calculated reliably.')
                out.alerts.append(msg+'Mean input current and dependent Lg stresses are withheld. '
                                  'Only AC input currents are shown. Use an event solution at this point.')
                from waves import withhold_input_mean
                withhold_input_mean(out.wave,out.values)
            if src is None or not src.RL:break
            update=vin-src.RL*out.values['iin_avg']
            if update<=0:raise ValueError('Input-filter DC drop exceeds the source voltage.')
            if abs(vg-update)<=1e-9*vin:break
            vg=update
        else:raise ValueError('Input-filter DC drop did not converge. Check source resistance and requested power.')
        if src:
            out.values.update(Vsource=vin,fg=src.f0)
            if src.RL or src.Rc or src.Cd:
                out.values['Zpk'],out.values['fpk']=src.peak()
            else:out.alerts.append('The ideal input LC has no damping and an unbounded impedance peak.')
            out.notes.append('Lg DCR uses the mean stage current iteratively. The input impedance peak is for the passive filter alone. See Voltage loop for supported closed-loop interaction checks.')
        out.alerts.extend(dict.fromkeys(str(w.message) for w in captured if not issubclass(w.category,DeprecationWarning)))
        if out.exact is not None:out.alerts=[a for a in out.alerts if 'Q_p' not in a]
        if out.values.get('Qp',1.)>2:out.alerts.append('Qp exceeds 2. Check current-loop peaking near half the switching frequency.')
        if out.values['vout_pp']>=0.1*out.values['VL'] or out.values.get('vin_pp',0)>=0.1*vg:
            out.alerts.append('Estimated ripple is at least 10% of its DC level. Fixed-voltage slopes and linear ripple estimates may be inaccurate.')
        if p['control']['tf']*1e-9>0.2*out.values['trip']:
            out.alerts.append('The filter time constant is a substantial part of the trip interval. The hand estimate assumes a short sense delay.')
        return out
    except (ArithmeticError,np.linalg.LinAlgError) as exc:
        raise ValueError('No finite solution at these settings. Check the conversion ratio, timing and component values. '+str(exc)) from exc
