"""Nominal two-clock waveforms reconstructed from the pocketbook hand solution.

Time is in seconds. Each segment includes both endpoints. A repeated timestamp is
an ideal step, not a sampling error. Integration uses actual segment lengths and
the integral of a linear ramp squared, including pulses shorter than a pixel.
Ripple is a one-way periodic passive-network calculation, not a switched solve.
"""
from dataclasses import dataclass, field

import numpy as np

from design import bank


@dataclass
class Stress:
    part: str
    peak: float | None  # absolute current
    rms: float | None
    mean: float | None         # signed current
    blocking: float | None = None


@dataclass
class Waveform:
    time: np.ndarray
    period: float
    traces: dict = field(default_factory=dict)
    stresses: list = field(default_factory=list)
    metrics: dict = field(default_factory=dict)
    notes: list = field(default_factory=list)


def withhold_input_mean(wave, values):
    """Keep only AC traces when reconstructed input power fails its balance check."""
    mean = wave.metrics.pop('iin_avg')
    values.pop('iin_avg')
    for name in ('Input current', 'Lg current'):
        if name in wave.traces:
            unit, trace = wave.traces.pop(name)
            wave.traces[name+' (AC only)'] = unit, trace-mean
    for part in wave.stresses:
        if part.part=='Lg':
            part.mean = part.peak = part.rms = None
            for suffix in ('mean','peak','rms'):
                values.pop('Lg_'+suffix,None)


def _grid(events):
    """Two clocks in clock units. Midpoint tags disambiguate left/right limits."""
    edges = sorted({0., 1., 2., *(round(float(t % 1), 14) + k
                                  for t in events for k in (0, 1))})
    spans = [(a, b) for a, b in zip(edges, edges[1:]) if b > a]
    groups = [np.linspace(a, b, max(2, int(np.ceil((b-a)*320))+1)) for a, b in spans]
    t = np.concatenate(groups)
    tag = np.concatenate([np.full_like(g, (g[0]+g[-1])/2) for g in groups])
    return t, tag


def _phase(t, tag, start, length=1.):
    k = np.floor((tag-start)/length)
    offset = start + length*k
    return t-offset, tag-offset


def _triangle(t, tag, start, up, down, valley, peak, length=1.):
    x, z = _phase(t, tag, start, length)
    if up <= 0 or down <= 0 or up+down > length+1e-10:
        raise ValueError('Invalid conducting intervals for the triangular current.')
    h = np.where(z < up, x/up, 1.-(x-up)/down)
    return valley + (peak-valley)*np.clip(h, 0., 1.)


def _stats(t, i):
    dt = np.diff(t)/(t[-1]-t[0])
    a, b = i[:-1], i[1:]
    mean = np.sum(dt*(a+b)/2)
    rms = np.sqrt(np.sum(dt*(a*a+a*b+b*b)/3))
    return float(np.max(abs(i))), float(rms), float(mean)


class _Scope:
    def __init__(self, d, m, events):
        self.d, self.m = d, m
        self.t, self.tag = _grid(events)
        self.w = Waveform(self.t*m.Ts, m.Ts)

    def trace(self, name, unit, vals):
        self.w.traces[name] = (unit, np.asarray(vals, dtype=float))

    def current(self, name, vals, blocking=None):
        self.trace(name+' current', 'A', vals)
        self.w.stresses.append(Stress(name, *_stats(self.t, vals), blocking))

    def rect(self, i, vals, blocking):
        k = str(i)
        name = 'D' if self.d['parts']['d'+k]['type']=='Diode' else 'SR'
        self.current(name+k, vals, blocking)

    def finish(self, supply, to_bank):
        w, d = self.w, self.d
        self.trace('Input current', 'A', supply)
        w.metrics['iin_avg'] = _stats(self.t, supply)[2]
        w.metrics['iin_ac_rms'] = _stats(self.t, supply-w.metrics['iin_avg'])[1]
        if d['top'] in ('buck', 'forward', 'push', 'bridge'):
            w.metrics['isum_pp'] = float(np.ptp(to_bank))
            if d['phases']>1 or d['secondary']=='doubler':
                self.trace('Total inductor', 'A', to_bank)
        self.trace('External ramp', 'V', self.m.Se*self.m.Ts*(self.t-np.floor(self.tag)))
        _networks(self, to_bank, supply)
        w.notes.insert(0, 'Nominal ramps and ideal edges from the operating point. '
                       'Blocking levels omit ringing, spikes and switching losses. '
                       'Peak and RMS use the full two-clock record.')
        first = ['L1 current', 'Magnetizing' if d['top']=='fly' else 'Total inductor',
                 'Q1 current', 'Q1 voltage', 'Output ripple']
        keys = dict.fromkeys(first + list(w.traces))
        w.traces = {k:w.traces[k] for k in keys if k in w.traces}
        if any(a.shape!=w.time.shape or not np.all(np.isfinite(a)) for _,a in w.traces.values()):
            raise ValueError('The waveform calculation exceeded its numerical range.')
        return w


def _buck(d, m):
    N, D = d['phases'], m.D
    starts = np.arange(N)/N
    Ds = 1-D if m.ccm else m.Ds
    b = _Scope(d, m, [s+a for s in starts for a in (0., D, D+Ds)])
    supply = np.zeros_like(b.t)
    total = np.zeros_like(b.t)
    ripple = np.full(N, m.dIL if m.ccm else m.Ipk)
    peaks = np.full(N, m.Io/N + ripple[0]/2 if m.ccm else m.Ipk)
    if N>1 and hasattr(m, 'Ls') and not m.equal:
        # Equal comparator command, equal on-time, unequal inductor slopes.
        rises = (m.Vg-m.Vo)/m.Ls
        ripple = rises*D*m.Ts
        vtrip = (m.Io + sum(ripple)/2 - sum(rises)*m.td)/sum(1/m.Ris)
        peaks = vtrip/m.Ris + rises*m.td
        b.w.notes.append('Unequal phases use a common peak command and fixed DC voltages.')
    for j, s in enumerate(starts):
        k = str(j+1)
        il = _triangle(b.t, b.tag, s, D, Ds, peaks[j]-ripple[j], peaks[j])
        _, z = _phase(b.t, b.tag, s)
        on = z<D
        off = (z>=D) & (z<D+Ds)
        if il.min() < -1e-9 and d['parts']['d'+k]['type']=='Diode':
            raise ValueError('A buck phase crosses zero. The interleaved diode model requires CCM.')
        b.current('L'+k, il)
        vf = d['parts']['d'+k]['vf'] if d['parts']['d'+k]['type']=='Diode' and hasattr(m,'VF2') else 0
        b.current('Q'+k, on*il, m.Vg+vf)
        b.rect(j+1, off*il, m.Vg)
        b.trace('Q'+k+' voltage', 'V', np.where(on, 0, np.where(off, m.Vg+vf, m.Vg-m.Vo)))
        supply += on*il
        total += il
    if N>1 and m.ccm and getattr(m,'equal',True) and abs(N*D-round(N*D))<=4*np.spacing(N*D):
        # At integral N*D an equal-phase bank has exactly zero ripple. Do
        # not display floating-point summation noise as an AC waveform.
        total.fill(m.Io)
    return b.finish(supply, total)


def _boost(d, m):
    D = m.D
    Ds = 1-D if m.ccm else m.Ds
    b = _Scope(d, m, [D, D+Ds])
    on = b.tag % 1 < D
    off = (~on) & (b.tag % 1 < D+Ds)
    il = _triangle(b.t, b.tag, 0, D, Ds, m.Iv if m.ccm else 0., m.Ipk)
    boost = d['top']=='boost'
    v = m.Vo + (0 if boost else m.Vg)
    b.current('L1', il)
    b.current('Q1', il*on, v+m.VF)
    b.rect(1, il*off, v)
    b.trace('Q1 voltage', 'V', np.where(on, 0., np.where(off, v+m.VF, m.Vg)))
    return b.finish(il if boost else on*il, off*il)


def _fly(d, m):
    D, n, vg = m.D, m.n, m.Vg
    tc, t2 = m.tc/m.Ts, m.tc2/m.Ts
    if tc > 1-D+1e-10 or t2 >= D or tc > m.Ds:
        raise ValueError('Leakage commutation consumes a full flyback interval.')
    b = _Scope(d, m, [t2, D, D+tc, D+m.Ds])
    x, z = _phase(b.t, b.tag, 0)
    im = _triangle(b.t, b.tag, t2, D-t2, m.Ds, m.Iv, m.Ipk)
    # During each handover the untransferred current is the leakage
    # triangle subtracted from delivered charge in Chapter 24.
    clamp = np.where(z>=D, m.Ipk*np.clip(1-(x-D)/tc, 0, 1), 0.) if tc>0 else np.zeros_like(x)
    on = z<D
    iq = np.where(on, im, 0.)
    if t2>0:
        iq = np.where(z<t2, m.Iv*x/t2, iq)
    ir = (im-iq-clamp)/n
    two = d['variant']=='two'
    vcl = m.Vcl if np.isfinite(m.Vcl) else m.Vor
    vq = (vg if tc>0 else (vg+m.Vor)/2) if two else vg+vcl
    b.trace('Magnetizing','A',im)
    b.current('Q1',iq,vq)
    if two:
        b.current('Q2',iq,vq)
        b.current('Dc1',clamp,vg)
        b.current('Dc2',clamp,vg)
    elif tc>0:
        b.current('Dc',clamp,vq)
    b.rect(1,ir,m.Vo+n*vg)
    demag = np.where(z<D+tc, vcl, np.where(z<D+m.Ds, m.Vor, 0.))
    b.trace('Q1 voltage','V',np.where(on, 0., (vg+demag)/(2 if two else 1)))
    if two:
        b.w.notes.append('Two-switch flyback assumes equal sharing after the clamp releases. '
                         'Negative input current returns leakage energy to the source.')
    else:
        b.w.notes.append('Flyback blocking uses the mean clamp level. Clamp capacitor ripple is omitted.')
    return b.finish(iq-clamp if two else iq, ir)


def _forward(d, m):
    D, n, vg = m.D, m.n, m.Vg
    active, two = d['variant']=='clamp', d['variant']=='two'
    tc = m.tc/m.Ts
    tf = m.Dcl if active else D*(1 if two else m.nr)
    start = (m.tdz if active else (m.tsr if m.sr else 0))/m.Ts
    # In a synchronous reverse interval, effective delivery begins before the gate.
    up = D if not m.ccm else m.De
    down = 1-up if m.ccm else m.Ds
    a = D-up
    vreset = m.Vcl if active else vg/(1 if two else m.nr)
    tlead = m.Llk*m.Ipk/(n*vreset*m.Ts) if active else 0.
    if tf<=0 or tf+D>1+1e-9 or tlead>=tf:
        raise ValueError('The reset or clamp transition does not fit in the available off-time.')
    b = _Scope(d, m, [start+u for u in (0.,a,D,D+tf,D+down,D+tlead)])
    x,z = _phase(b.t,b.tag,start)
    iv = m.Ipk-m.dIL if m.ccm else 0.
    il = _triangle(b.t,b.tag,start+a,up,down,iv,m.Ipk)
    im = _triangle(b.t,b.tag,start,D,tf,m.Imv if active else 0.,m.Imp if active else m.Im)
    on = z<D
    reset = (~on) & (z<D+tf)
    # At the start of commutation all primary current is zero. The negative
    # magnetizing current of an active clamp circulates in the secondary.
    frac = np.clip(x/tc,0,1) if tc>0 else 1.
    sec = np.where(on, il*frac-im/n*(1-frac), 0.)
    if active:
        if tlead:
            sec += np.where(reset,m.Ipk*np.clip(1-(x-D)/tlead,0.,1.),0.)
        sec = np.where(~(reset|on), -im/n, sec)
    if a<0:
        sec = np.where(z>1+a,il,sec)
    conducting = on | (z>1+a if a<0 else False)
    iq = np.where(conducting, n*sec+im, 0.)
    block = vg if two else vg+vreset
    b.current('L1',il)
    b.current('Q1',iq,block)
    b.trace('Magnetizing','A',im)
    b.trace('Q1 voltage','V',np.where(conducting,0.,np.where(reset,block,vg/2 if two else vg)))
    b.rect(1,sec,n*vreset)
    b.rect(2,il-sec,n*vg)
    supply = iq
    if active:
        b.current('Q2', np.where(reset,-(im+n*sec),0.),block)
        b.w.notes.append('Clamp Q2 is positive from capacitor to switch node. The leakage '
                         'pulse uses a linear handover at the mean clamp voltage.')
    elif two:
        b.current('Q2',iq,block)
        b.current('Dc1',reset*im,vg)
        b.current('Dc2',reset*im,vg)
        supply = iq-reset*im
        b.w.notes.append('The two switches share the bus equally after reset. '
                         'Reset diodes carry the magnetizing triangle only.')
    else:
        b.current('Dr',reset*im/m.nr,(1+m.nr)*vg)
        supply = iq-reset*im/m.nr
        b.w.notes.append('The reset winding returns magnetizing current to the input. '
                         'Leakage turn-off spikes are excluded.')
    return b.finish(supply, il)


def _bipolar(d, m):
    # Ch. 20: the clock advances the primary polarity. The output of a
    # center tap is fed on every clock, each doubler arm on alternate clocks.
    T, n = m.Ts, m.n
    start = 0. if m.shifted else m.ton/T
    end, up = start+m.D, m.De
    rise = end-up
    b = _Scope(d, m, [start,rise,end])
    # With synchronous reversal the primary already conducts in reverse
    # between rectifier turn-off and the primary gate (Sec. 21.4).
    conduction = min(start,rise)
    x,z = _phase(b.t,b.tag,conduction)
    pos = (b.tag-conduction)%2 < 1
    sgn = np.where(pos,1.,-1.)
    on = z<end-conduction
    tc = max(0.,m.D-up)
    Lperiod = 2 if m.doubler else 1
    il1 = _triangle(b.t,b.tag,rise,up,Lperiod-up,m.Iv,m.Ipk,Lperiod)
    b.current('L1',il1)
    if m.doubler:
        il2 = _triangle(b.t,b.tag,1+rise,up,2-up,m.Iv,m.Ipk,2)
        b.current('L2',il2)
        total = il1+il2
    else:
        il2 = il1
        total = il1
    bias = m.bias() if m.dtd and m.side=='primary' else 0.
    f = (m.phi*np.minimum(x,tc)+np.maximum(x-tc,0.))/(up+m.phi*tc)
    im = bias+sgn*m.dIm*(np.clip(f,0.,1.)-.5)
    b.trace('Magnetizing','A',im)
    if m.shifted:
        # Eq. 21.4: decay in the shorted primary. Limit the resulting
        # secondary current by the available diode paths below.
        rs = (m.Rsec+2*m.rF) if m.doubler else (m.Rsec+m.rF)/2
        Lp = m.Lc/n**2
        rate = T*(m.Rpri+rs/n**2)/Lp if Lp>0 else np.inf
        decay = np.exp(-np.maximum(x-m.D,0)*rate) if Lp>0 else np.zeros_like(x)
        gamma = np.exp(-(1-m.D)*rate)
        previous = (bias-sgn*m.Ip)*gamma
        free = (bias+sgn*m.Ip)*decay
    else:
        previous = free = 0.
    # Signed current delivered by secondary winding. In hard-switching
    # freewheel only the magnetizing imbalance remains in that winding.
    delivered = np.where(pos,il1,-il2)
    frac = np.clip(x/tc,0.,1.) if tc>0 else 1.
    sec = np.where(on, frac*delivered+(1-frac)*(previous-im)/n, (free-im)/n)
    if not m.sr:
        sec = np.clip(sec,-il2,il1)
    ip = n*sec+im
    if not m.shifted:
        ip = np.where(on,ip,0.)
    if m.doubler:
        b.rect(1,il1-sec,m.Vrr)
        b.rect(2,il2+sec,m.Vrr)
    else:
        b.rect(1,(il1+sec)/2,m.Vrr)
        b.rect(2,(il1-sec)/2,m.Vrr)
    b.current('Q1',pos*ip,m.Vsw)
    b.current('Q2',(~pos)*-ip,m.Vsw)
    if d['top']=='bridge':
        q4 = (pos==on) if m.shifted else pos
        b.current('Q3',(~q4)*-ip,m.Vsw)
        b.current('Q4',q4*ip,m.Vsw)
        b.trace('Primary current','A',ip)
    if m.shifted:
        vq = np.where(pos,0.,m.Vsw)
        b.w.notes.append('Phase shift includes circulating current in the shorted leg. '
                         'Freewheel decay uses Eq. 21.4 with diode limits where applicable.')
    else:
        vq = np.where(on,np.where(pos,0.,m.Vsw),m.Vsw/2)
    b.trace('Q1 voltage','V',vq)
    b.w.notes.append('Two alternating pulses per transformer cycle. Rectifier current is '
                     'positive in the diode direction. Commutation uses a linear handover.')
    if m.dtd:
        b.w.notes.append('Skew adds the predicted DC magnetizing bias to the symmetric pulse pattern.')
    return b.finish(sgn*ip*on, total)


class _Spectrum:
    """Periodic current source into a linear passive network.

    Compute complex Fourier coefficients directly from jumps and changes in
    slope at the event boundaries. Subtract the high-frequency feedthrough
    before Fourier synthesis and restore it at the original edge times.
    This preserves ESR steps without Gibbs overshoot at an ideal edge.
    """
    _size = 8192

    def __init__(self, scope, current):
        t = scope.t/2
        self.t = t
        self.ac = current-_stats(t,current)[2]
        self.s = 2j*np.pi*np.arange(1,self._size//2)/(scope.m.Ts*2)
        # Integrating by parts twice leaves two weighted impulse trains.
        starts = np.r_[0,np.flatnonzero(np.diff(t)==0)+1]
        ends = np.r_[starts[1:]-1,len(t)-1]
        a,b = current[starts],current[ends]
        slopes = (b-a)/(t[ends]-t[starts])
        dv = a-np.roll(b,1)
        ds = slopes-np.roll(slopes,1)
        w = 2j*np.pi*np.arange(1,self._size//2)
        self.coef = sum(np.exp(-w*u)*(v+s/w) for u,v,s in zip(t[starts],dv,ds))/w
        self.grid = np.linspace(0.,1.,self._size+1)

    def response(self, gain, direct=0.):
        ac = np.fft.irfft(np.r_[0.,self.coef*(gain-direct),0.],n=self._size,norm='forward')
        return direct*self.ac + np.interp(self.t,self.grid,np.r_[ac,ac[0]])


def _bank(parts, keys, damping, s):
    """Parallel series-RC branches. Return admittance and the ESR limit."""
    rc = [(parts[k]['esr']*1e-3/parts[k]['qty'], parts[k]['uf']*1e-6*parts[k]['qty'])
          for k in keys]
    if damping in parts:
        rc.append((parts[damping]['ohm'],parts[damping]['uf']*1e-6))
    y = sum(s*c/(1+s*c*r) for r,c in rc)
    esr = 0. if any(r==0 for r,_ in rc) else 1./sum(1/r for r,_ in rc)
    return y,esr


def _branches(b, source, transimpedance, rlimit, keys, damping, ideal_share=1.):
    """Every displayed bank has an aggregate row. Mixed banks additionally
    expose current through one physical capacitor of each populated type.
    rlimit is the high-frequency transimpedance of the node to the stimulus.
    """
    p=b.d['parts']
    if len(keys)==1 and damping not in p and p[keys[0]]['qty']==1:
        return
    ideal=sum(p[k]['qty']*p[k]['uf'] for k in keys if p[k]['esr']==0.)
    for k in keys:
        part=p[k]
        qty=part['qty']
        label=k.capitalize()+(' each' if qty>1 else '')
        r,c=part['esr']*1e-3,part['uf']*1e-6
        y=source.s*c/(1+source.s*c*r)
        # With zero ESR, a step splits in proportion to the ideal C.
        direct=rlimit/r if r else ideal_share*part['uf']/ideal
        i=source.response(transimpedance*y,direct)
        b.current(label,i)
    if damping in p:
        r,c=p[damping]['ohm'],p[damping]['uf']*1e-6
        tag={'rc1':'RC1','rc2':'RC2','input_rc':'Input RC'}[damping]
        y=source.s*c/(1+source.s*c*r)
        b.current(tag,source.response(transimpedance*y,rlimit/r))


def _networks(b, injected, supply):
    d,w = b.d,b.w
    p = d['parts']
    output = _Spectrum(b, injected)
    s = output.s
    y1,r1 = _bank(p,bank(d),'rc1',s)
    load = p['load']
    gl = {'Resistive':1.,'Constant current':0.,'Constant power':-1.}[load['type']]*b.m.Io/load['vo']
    if 'lf' in p:
        y2,r2 = _bank(p,bank(d,True),'rc2',s)
        rl = p['lf']['dcr']*1e-3
        yl = 1./(rl+s*p['lf']['uh']*1e-6)
        gp = 1./p['parallel']['ohm'] if 'parallel' in p else 0.
        path = yl+gp
        z1 = 1./(y1 + path*(y2+gl)/(path+y2+gl))
        zo = z1*path/(path+y2+gl)
        # Direct stages have continuous injection. The series inductance or
        # shunt damping resistor separates the first bank from the load.
        gpath=gp/(1.+gp*r2/(1.+r2*gl))
        rfirst=r1/(1.+r1*gpath)
        rload=rfirst*gp*r2/(1.+r2*(gl+gp))
        v1 = output.response(z1,rfirst)
        vo = output.response(zo,rload)
        i1 = output.response(y1*z1,1.-gpath*rfirst)
        b.trace('First bank ripple','mV',v1*1e3)
        b.current('Lf', b.m.Io/(1.+rl*gp)+output.response((z1-zo)*yl))
        b.current('Load bank',output.response(y2*zo,gpath*rfirst-rload*gl))
        _branches(b,output,zo,rload,bank(d,True),'rc2',ideal_share=gp*rfirst)
        w.metrics['v1_pp'] = float(np.ptp(v1))
    else:
        zo = 1./(y1+gl)
        z1=zo
        rfirst=r1/(1.+r1*gl)
        vo = output.response(zo,rfirst)
        i1 = output.ac - gl*vo
    b.current('First bank', i1)
    _branches(b,output,z1,rfirst,bank(d),'rc1')
    b.trace('Output ripple','mV',vo*(-1e3 if d['top']=='bb' else 1e3))
    w.metrics.update(vout_pp=float(np.ptp(vo)), ic_rms=_stats(b.t,i1)[1])
    if 'lg' in p:
        # AC-wise the bus is a short. A positive input demand pulls the
        # converter-side voltage down, so the transimpedance is negative.
        src = _Spectrum(b, supply)
        yg,rg = _bank(p,['cg'],'input_rc',s)
        yl = 1./(p['lg']['dcr']*1e-3+s*p['lg']['uh']*1e-6)
        zs = 1./(yg+yl)
        vg = src.response(-zs,-rg)
        ig = src.response(yl*zs)
        b.trace('Input ripple','mV',vg*1e3)
        b.current('Lg',w.metrics['iin_avg']+ig)
        b.current('Input bank',ig-src.ac)
        # Use a negative source so ideal capacitor sharing keeps the same
        # convention as the output branches (current into the bank).
        _branches(b,_Spectrum(b,-supply),zs,rg,['cg'],'input_rc')
        w.metrics['vin_pp'] = float(np.ptp(vg))
    w.notes.append('Ripple uses nominal current harmonics through the edited LC and ESR networks '
                   'with local load conductance. Bank currents include RC damping. '
                   'ESL and feedback of ripple into switching times are excluded.')


def build(d, m):
    """Reconstruct from the hand model passed by the Studio electrical adapter."""
    if not 0 < m.D < 1:
        raise ValueError('The conducting interval must be shorter than one clock period.')
    stage = {'buck':_buck,'forward':_forward,'push':_bipolar,'bridge':_bipolar,
             'boost':_boost,'bb':_boost,'fly':_fly}[d['top']]
    with np.errstate(divide='raise', invalid='raise', over='raise'):
        try:
            return stage(d, m)
        except ArithmeticError as exc:
            raise ValueError('Waveform reconstruction is singular at this operating point.') from exc


def _rc_pwl(t, values, tau):
    """Periodic first-order sensor response at each linear segment endpoint."""
    if not tau:return values
    h=np.diff(t)/tau
    a=np.exp(-h)
    b=-np.expm1(-h)
    c=np.empty_like(h)
    short=h<1e-4
    c[short]=h[short]*(0.5-h[short]*(1/6-h[short]/24))
    c[~short]=1-b[~short]/h[~short]
    offset=b*values[:-1]+c*np.diff(values)
    y=np.zeros_like(t)
    for j in range(len(h)):
        y[j+1]=a[j]*y[j]+offset[j]
    return y+np.exp(-t/tau)*y[-1]/(-np.expm1(-t[-1]/tau))


def add_sense(w,d,vc):
    """Reconstruct the comparator path without using it to force a duty cycle."""
    ctrl=d['parts']['control']
    path={'push':(1,2),'bridge':(2,4)}.get(d['top'],(1,))
    raw=sum(w.traces[f'Q{i} current'][1] for i in path)*ctrl['ri']
    sense=_rc_pwl(w.time,raw,ctrl['tf']*1e-9)
    w.traces['Sense voltage']=('V',sense)
    w.traces['Sense + ramp']=('V',sense+w.traces['External ramp'][1])
    w.traces['Command Vc']=('V',np.full_like(w.time,vc))
    w.notes.append('Sense voltage uses '+('phase 1' if d['phases']>1 else ' + '.join('Q'+str(i) for i in path))+
                   ' current and the specified sense filter. The plotted signal includes blanking intervals. '
                   'Its intersection with Vc can differ slightly from the calculated trip time because the switching traces are reconstructed.')
