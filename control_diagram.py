"""Signal paths of the selected peak-current-mode converter.

The continuous-conduction view shows the signed feedforward terms *inside*
the comparator sum. Complex topologies retain their extra dynamics in the
power stage. In DCM we show actual trip signals instead of CCM gains.
Both the native canvas and the vector export render the same graph.
"""
from dataclasses import dataclass
from html import escape
from math import hypot
from tkinter import filedialog, font, messagebox, ttk
import textwrap

import design
import pcm_models as pcm
from loop_settings import normalize, REVERSE, TAPS, attach
from provenance import design_id
from ui import (tk, box, txt, ft, button, separator, INK, SUB, LINE, WASH, PAPER, TEAL)

W, H = 1460, 590
BLUE, COPPER = '#275ca4', '#a14d13'
# Colors indicate a signal family, independent of the active highlight.
COLORS = {'plant':INK, 'current':BLUE, 'voltage':TEAL, 'feed':COPPER, 'return':COPPER}
FILL = {'plant':'#f0f5f8', 'current':'#eef5ff', 'voltage':'#e8f8f2', 'feed':'#fff5e9','return':'#fff5e9'}
PATHS = {
    'all': ('All paths', set(COLORS)),
    'plant': ('Power stage', {'plant'}),
    'current': ('Current loop', {'current','plant','return'}),
    'voltage': ('Voltage loop', {'voltage','plant'}),
    'feed': ('Feedforward', {'feed','plant','return'})
}


@dataclass(frozen=True)
class Opposition:
    """Positive coefficient of bank voltage at the negative input of the sum.

    This is a voltage balance at the winding, upstream of leakage division,
    not the effective output admittance after eliminating duty and current.
    In DCM a fixed coefficient cannot describe the moving conduction edges.
    """
    gain: float | None
    formula: str
    detail: str
    reference: str


def opposition(d, m):
    t=d['top']
    direct=t in design.DIRECT
    refs={'buck':'Eq. 1.2' + (' · §17.4' if d['phases']>1 else ''),
          'forward':'Eq. 18.6' + {'clamp':' · §19.4','reset':' · §18.10'}.get(d['variant'],''),
          'push':'§20.4', 'bridge':'§20.7', 'boost':'Eq. 22.8',
          'bb':'§23.2 · Eq. 22.8', 'fly':'§§24.2–3'}
    ref=refs[t]
    if t in design.BRIDGES and d['secondary']=='doubler':
        ref+=' · §20.5'
    if t=='fly' and d['variant']=='two':
        ref+=' · §24.12'
    if 'lf' in d['parts']:
        ref+=' · §16.3'
    if not m.ccm:
        ref+=(' · §26.8' if t=='forward' else ' · §26.2' if t=='buck' else
              ' · §24.4' if t=='fly' else ' · switching orbit')
        when='the rising and falling intervals' if direct else 'the energy delivery interval'
        return Opposition(None,'q(t)',f'q(t) = 1 during {when} and 0 otherwise. '
                          'The zero-current interval ends the packet. The switching model also '
                          'includes the movement of the interval boundaries.',ref)
    if direct:
        detail=('Each output inductor sees the bank voltage with a minus sign during both '
                'the driven and freewheel intervals. The coefficient is one per inductor.')
        if t!='buck':
            detail+=' This balance precedes leakage voltage division and commutation corrections.'
        if 'lf' in d['parts']:
            detail+=' The opposing voltage comes from C1, independent of the feedback tap.'
        return Opposition(1.,'1',detail,ref)
    if t=='fly':
        return Opposition(1-m.De,'D′ = 1 − De',
              'Referred to the secondary, the output opposes the magnetizing current '
              'during reset. De is the effective rise fraction. Clamp and leakage '
              'corrections remain in the power stage.',ref)
    return Opposition(1-m.D,'D′ = 1 − D',
              'Only the off interval applies the output voltage against the inductor current. '+
              ('The model uses the magnitude of the negative output.' if t=='bb' else
               'The input drives the inductor in both intervals.'),ref)


def fmt(value, precision=4):
    return format(float(value), f'.{precision}g').replace('-', '−')


def resistance(value):
    return fmt(value/1000)+' kΩ' if value>=1000 else fmt(value)+' Ω'


def freq(hz):
    return fmt(hz/1000)+' kHz' if hz >= 1000 else fmt(hz)+' Hz'


@dataclass(frozen=True)
class Cell:
    """Slope cell at the operating point. No CCM terms for charge packets."""
    fm: float | None
    rs: float
    T: float
    kf: float | None
    kr: float | None
    origin: str
    detail: str


def cell(d,r):
    """Map the invariant slopes of §6.5 to vg and v1, before Fm.

    The gains describe the current cell. They are not fitted to the net
    line response, which has additional magnetizing, commutation, clamp,
    power-stage and source terms. See symbolic.py for those full equations.
    """
    m=r.model
    fly, bridge = isinstance(m,pcm.Flyback), isinstance(m,pcm.PushPull)
    rs = m.Ri*m.n if fly else getattr(m,'Rs',m.Ri)
    T = getattr(m,'TL',m.Ts)
    if not m.ccm:
        return Cell(None,rs,T,None,None,'Discontinuous conduction',
                    'The current returns to zero. The comparator times each pulse directly. '
                    'The CCM sampling and kf, kr blocks do not apply.')
    rising=m.Sn+getattr(m,'Sm',0)+m.Se-getattr(m,'Sd',0)
    fm=1/(rising*m.Ts) if rising else None
    delay=m.td+getattr(m,'tf',0.)
    # Eq. 6.12 with the Chapter 15 delay. Map von and voff to line
    # and first-bank voltage. Rs is referred to one energy storage inductor.
    L,D,n=m.L,m.D,1.
    if isinstance(m,pcm.Forward):
        D,n=m.buck().D,m.n
    elif isinstance(m,pcm.ActiveClamp):
        D,n=m.De,m.n
    elif bridge:
        # Chapter 20 uses the period of one output inductor and td in gx.
        D,n,delay=m.Dph,m.n,m.td
    elif fly:
        D,n=m.De,m.n*m.kL
    kon=rs*(delay-T*D*(1-D/2))/L
    koff=rs*T*(1-D)**2/(2*L)
    if isinstance(m,pcm.Boost):
        kf,kr=kon-m.cg*koff,koff
        origin='Boost' if m.cg else 'Buck-boost'
        mapping='kf = kon − koff' if m.cg else 'kf = kon'
        mapping+=', kr = koff. The off-time path feeds the output through the RHP zero.'
    elif fly:
        kf,kr=n*kon,koff
        origin='Flyback'
        mapping='kf = n kL kon, kr = koff. The cell uses secondary-referred L and Rs. The stage includes clamp dynamics.'
    else:
        kf,kr=n*kon,koff-kon
        origin='Buck' if d['top']=='buck' else 'Equivalent buck'
        mapping='kf = '+('n ' if d['top']!='buck' else '')+'kon, kr = koff − kon.'
        if bridge:
            mapping+=' The cell uses Dph and TL. Alternating flux and commutation remain in the stage.'
        elif isinstance(m,pcm.ActiveClamp):
            mapping+=' The cell uses De. The stage retains the magnetizing and clamp paths.'
        elif d['top']=='forward':
            mapping+=' The equivalent duty is used. The additional magnetizing path stays in the stage.'
        elif d['phases']>1:
            mapping+=' Each balanced phase has its own cell with the same command.'
    return Cell(fm,rs,T,kf,kr,origin,mapping)


def _capacity(d,second=False):
    p=d['parts']
    return sum(p[k]['uf']*p[k]['qty'] for k in design.bank(d,second))


def _power(d,r):
    t=d['top']
    m=r.model
    v=d['variant']
    if t=='buck':
        title='Buck' if d['phases']==1 else str(d['phases'])+' phases'
        detail='The inductor converts duty and line voltage to current. The bank voltage opposes the applied voltage.'
        if d['phases']>1:
            detail+=' The output sees the sum of the interleaved phase currents.'
    elif t=='forward':
        title={'clamp':'Active clamp','two':'Two-switch','reset':'Reset winding'}[v]
        detail='The transformer and rectifiers drive L. Primary current includes the reflected inductor and magnetizing currents.'
        if v=='clamp':
            detail+=' The clamp capacitor couples through the magnetizing branch.'
    elif t in design.BRIDGES:
        title={'center':'Push-pull','pwm':'Full bridge','shift':'Phase shift'}[v]
        detail=design.SECONDARIES[d['secondary']]+'. Alternating transformer flux and commutation are retained. '
        detail+='Each primary switch runs at '+freq(m.Fs/2)+'.'
    elif t=='fly':
        title='Flyback · '+('RCD' if v=='single' else '2 SW')
        detail='Energy builds in Lm while the primary switch conducts. The secondary delivers current during the off interval.'
    else:
        title='Boost' if t=='boost' else 'Buck-boost'
        detail='The output receives diode current during the off interval.'
        if t=='bb':
            detail+=' The block diagram uses the magnitude of the negative rail.'
    if t in design.INDIRECT and m.ccm and getattr(m,'wrz',0)>0:
        from math import tau
        detail+=' The RHP zero is at '+freq(m.wrz/tau)+'.'
    return title,detail


class Graph:
    """Small set of vector primitives with names for click and keyboard inspection."""
    def __init__(self,d,r,p,state=None):
        self.items=[]
        self.blocks={}
        self.d,self.r=d,r
        self.opposition=opposition(d,r.model)
        self.cell=c=cell(d,r)
        self.p=p=normalize(p) if p is not None else None
        m=r.model
        parts=d['parts']
        ct=parts['control']
        self.dc=not m.ccm
        if p and p.get('opto') and ('lf' in parts or p['sense']!='load' or d['top'] not in design.ISOLATED):
            self.p=p=None
        self.state=state or ('Calculated' if p else 'Open loop')
        self.identity=design_id(attach(d,p) if p else d)
        vo=r.values['VL']*(-1 if d['top']=='bb' else 1)
        self.operating=(f"Vin {fmt(parts['vg']['v'])} V   ·   Vo {fmt(vo)} V   ·   "
                        f"Io {fmt(r.values['Io'])} A   ·   td {fmt(ct['td'])} ns   ·   τf {fmt(ct['tf'])} ns")
        self.opto=opto=p.get('opto') if p else None
        self.tap=tap=p['sense'] if p else REVERSE[ct['sense']]
        post='lf' in parts
        self.width=W+175*post
        self.bank_signal=bank='v̂1' if post else 'v̂o'
        # Extra networks get their own row or column, never a smaller block.
        self.height=H+(44 if opto else 0)-(84 if self.dc else 0)
        base=self.height
        if not post:
            self.tap=tap='load'
        self.heading=design.descriptor(d)+'   /   '+r.mode
        if self.dc:
            self.default='The trip occurs when the sensed current signal plus Se × t reaches vc. Current resets each cycle, so CCM feedforward gains do not apply.'
        elif d['top']=='buck':
            self.default=('Current cell   ·   d̂ = Fm [exp(−s td) v̂c − Ri He(s) îL + kf v̂g + kr '+bank+']'
                          +('   ·   One cell per phase' if d['phases']>1 else ''))
        else:
            self.default='Signed kf and kr enter before Fm. '+c.detail.partition('. ')[2]
        if p is None:
            self.default='The dashed voltage path is open. Design a Type II compensator under Voltage loop to close it. Select a block for details.'
        self.subtitle=('DCM trip signals' if self.dc else c.origin+' slope cell')+'   ·   '+freq(m.Fs)+' clock'
        self.note=c.detail
        # Port layout. A shared voltage node feeds the stage and kr. A post
        # filter always follows this node, regardless of the selected tap.
        x1=1350
        y=220
        self.injection=(351,y)
        self.plant_sum=(864,y)
        self.bank_node=(x1,y)
        self.opposing_voltage='v̂r' if self.dc else ('D′ '+bank if d['top'] in design.INDIRECT else bank)
        self.balance='v̂net = v̂x − '+self.opposing_voltage
        if self.dc:
            self.balance+='     ·     v̂r = q₀(t) '+bank+' + v₀(t) q̂'
        if d['top']=='bb':
            self.balance+='   ·   v̂o denotes the perturbation of |vo|'
        self.default=self.balance+'     ·     '+self.default
        off=p is None
        v='voltage'
        i='current'
        g='plant'
        k='feed'
        # Each inset names its attachment point. Drawing passives as extra
        # signal-path gains would change the meaning of the block diagram.
        legs=[(key,title) for key,title in (
            ('input_rc','Input LC'),('clamp_rc','Clamp'),('rc1','First bank'),
            ('parallel','Across Lf'),('rc2','Load bank')) if key in parts]
        if legs:
            self.height+=112
            width=min(294,(self.width-50)/len(legs))
            self.text(self.width/2,base+14,'Damping branches  ·  connected across the named components',g,15,True)
            for idx,(key,title) in enumerate(legs):
                part=parts[key]
                value=resistance(part['ohm'])
                series='uf' in part
                if series:
                    value+=' + '+fmt(part['uf'])+' µF'
                name=title+(' RC' if series else '')
                note=('Series RC damping across the '+title.lower()+' capacitor.' if series
                      else 'Damping resistance in parallel with the post-filter inductor.')
                x=(self.width-len(legs)*width)/2+idx*width
                self.blocks[key]=(x,base+36,width-12,62,name,note+'   '+value+'.',g)
                self.items.append(('damping',g,key,name,value,series))
        # The input LC sees the current drawn by the switching port. The
        # source is labelled separately from the converter-side perturbation.
        if 'lg' in parts:
            self.text(40,76,'v̂s',g,19,True)
            self.path(g,58,76,97,76)
            self.block('source',97,45,157,62,g,'Input LC','fg  '+freq(r.values['fg']),
                       note='The converter draws input current from Lg and Cg. The switching solution includes source interaction when supported. Analytical stage gains start at v̂g.')
            self.path(g,254,76,705,76,705,y-44)
            self.path(g,956,y-44,956,20,177,20,177,45)
            self.text(987,22,'îin',g,18,True)
            self.text(308,56,'v̂g',g,19,True)
        else:
            self.text(41,76,'v̂g',g,19,True)
            self.path(g,62,76,705,76,705,y-44)
        # Main chain. The control perturbation is the loop test point.
        self.text(34,y,'0' if opto else 'v̂ref',v,18,True)
        self.path(v,60,y,83,y,dashed=off)
        self.summer(100,y,v)
        self.text(72,y-17,'+',v,19,True)
        self.text(118,y+28,'−',v,19,True)
        self.path(v,117,y,147,y,dashed=off)
        self.text(132,y-17,'ê',v,17,True)
        if opto:
            # Eq. 28.6, R2 = C2 = 0. Pull the common optocoupler dynamics
            # in front of both paths, holding the reference perturbation at 0.
            from math import tau
            kp=p['wi']/(tau*p['fz'])
            ctl=('TL431 + opto','kp  '+fmt(kp)+' V/V','fp  '+freq(p['fp']))
            detail=('Common gain kp / (1 + s/ωp) after summing the fast and slow paths. '
                    'Reference perturbation is zero. CTR = '+fmt(opto['CTR'])+
                    ', Rpu = '+resistance(opto['Rpu'])+'.')
        elif p:
            wi=(fmt(p['wi']/1000)+' krad/s' if p['wi']>=1000 else fmt(p['wi'])+' rad/s')
            ctl=('Type II · A(s)','ωI  '+wi,'fz  '+freq(p['fz']))
            detail=('A(s) = (ωI/s)(1 + s/ωz)/(1 + s/ωp).  ωI = '+fmt(p['wi'],7)+' rad/s, fz = '+freq(p['fz'])+
                    ', fp = '+freq(p['fp'])+'. The subtractor provides the feedback sign.')
        else:
            ctl=('Compensator','Unconfigured','Open loop')
            detail='Select the Voltage loop tab to synthesize a Type II controller or enter R and C values.'
        self.block('controller',147,y-44,166,88,v,*ctl,note=detail,dashed=off)
        self.path(v,313,y,390,y,dashed=off)
        self.dot(*self.injection,v)
        self.text(350,y-22,'v̂c',v,18,True)
        if p:
            self.blocks['injection']=(332,y-37,36,55,'Control port',
                    'Tv is the open-loop gain with the current loop closed. Tm is the network analyzer reading. Tstar combines responses at switching sidebands.',v)
        self.summer(407,y,g)
        self.text(378,y-17,'+',i,18,True)
        self.path(g,424,y,458,y)
        if self.dc:
            pwm=('Peak PWM','Trip + delay','D  '+fmt(100*m.D)+' %')
        else:
            pwm=('Modulator','Fm  '+(fmt(c.fm)+' V⁻¹' if c.fm is not None else '—'),'Se  '+fmt(ct['se'])+' kV/s')
        self.block('pwm',458,y-44,152,88,g,*pwm,
                   note=('A pulse ends after the comparator trips and the turn-off delay elapses.' if self.dc else
                         'Fm = 1 / [(Sn + Sm + Se − Sd) Ts] at the comparator. Sm is the added magnetizing slope where applicable.')+
                         '  td = '+fmt(ct['td'])+' ns, blanking = '+fmt(ct['tb'])+' ns.')
        self.path(g,610,y,658,y)
        self.text(633,y-20,'d̂',g,18,True)

        # The bank-voltage coefficient multiplies a voltage, not a duty.
        # First form the applied voltage from the line and duty ports.
        title,detail=_power(d,r)
        t=d['top']
        if self.dc:
            drive=('Pulse drive','Switch states','Rise / fall / idle')
        else:
            line={'buck':'D v̂g', 'boost':'v̂g', 'bb':'D v̂g', 'fly':'n kL De v̂g',
                  'forward':'n De v̂g', 'push':'n Dph v̂g', 'bridge':'n Dph v̂g'}[t]
            duty=('d̂ph' if t in design.BRIDGES else 'd̂e' if t in ('fly','forward') else 'd̂')
            swing='Vg' if type(m) is pcm.Buck else 'Vap'
            drive=('Switch drive',line+' +',swing+' '+duty)
        self.block('drive',658,y-44,145,88,g,*drive,
                   note='Duty and line perturbations produce the applied voltage v̂x. '
                        'The switch timing and the line also drive the auxiliary paths inside the stage.')
        self.path(g,803,y,847,y)
        self.text(821,y-19,'v̂x',g,17,True)
        self.summer(*self.plant_sum,g)
        self.text(840,y+18,'+',g,19,True)
        self.text(881,y-29,'−',g,22,True)
        self.path(g,881,y,925,y)
        self.text(902,y+21,'v̂net',g,16,True)
        label='Lm' if t=='fly' else 'L'
        value=parts['xfmr']['lm'] if t=='fly' else parts['l1']['uh']
        self.block('power',925,y-44,165,88,g,'Power stage',title,label+'  '+fmt(value)+' µH',
                   note=detail+' Nominal duty is '+fmt(100*m.D)+' %.')
        # For indirect converters the duty edge also changes the fraction
        # of current delivered to the output (e.g. Eq. 22.7). Isolated
        # stages additionally use line and timing in the magnetic branches.
        if t in design.INDIRECT or t in design.ISOLATED or 'lg' in parts:
            self.path(g,737,y+44,737,299,953,299,953,y+44)
            self.text(842,281,'d̂, v̂g' if t in design.ISOLATED else 'd̂',g,17,True)
        self.path(g,1090,y,1148,y)
        self.text(1119,y-21,'îout',g,17,True)
        load=parts['load']['type']
        output='C1  '+fmt(_capacity(d))+' µF'
        self.block('output',1148,y-44,166,88,g,'Output stage',output,
                   'First bank' if post else load,
                   note='The output current drives parallel capacitor and ESR branches.'+
                   (' Lf and the load draw current from this first bank.' if post else
                    ' The load is '+load.lower()+'. The ratio Vo/Io is '+fmt(r.values['R'])+' Ω.'))
        op=self.opposition
        factor=(op.formula+' = '+fmt(op.gain) if op.gain is not None and op.gain!=1.
                else 'K = 1' if op.gain is not None else 'q(t)  ·  conduction gate')
        self.path(g,x1,y,x1,91,1213,91)
        self.text(1280,71,bank,g,18,True)
        self.block('opposition',975,57,238,68,g,'Inductor feedback',factor,
                   note=self.balance+'. '+op.detail+' '+op.reference+'.')
        if 'lg' in parts:
            # No junction with the input current passing over this wire.
            self.path(g,975,91,961,91,arrow=False)
            self.path(g,951,91,864,91,864,y-17)
        else:
            self.path(g,975,91,864,91,864,y-17)
        self.text(907,71,self.opposing_voltage,g,17,True)
        self.dot(x1,y,g)
        if post:
            self.path(g,1314,y,1391,y)
            self.text(1369,y-21,'v̂1',g,17,True)
            self.block('post',1391,y-44,145,88,g,'Post LC','Cf '+fmt(_capacity(d,True))+' µF',freq(r.values['ff']),
                       note='Lf = '+fmt(parts['lf']['uh'])+' µH. The second bank feeds the '+load.lower()+
                       ' load. The undamped output-filter frequency is '+freq(r.values['ff'])+'.')
            xo=1570
            self.path(g,1536,y,1610,y)
            self.text(1571,y-21,'v̂o',g,18,True)
        else:
            xo=x1
            self.path(g,1314,y,1437,y)
            self.text(1408,y-21,'v̂o',g,18,True)
        # Current pickoff and negative return.
        self.path(i,1033,y+44,1033,351,876,351)
        self.text(947,331,'îp' if t in design.ISOLATED else 'îL',i,18,True)
        sec=t in design.ISOLATED
        spot='Primary' if sec else 'Per phase' if d['phases']>1 else 'Switch'
        self.block('sense',707,320,169,62,i,'Sense gain','Ri  '+fmt(m.Ri)+' V/A',
                   note=spot+' current sense gain = '+fmt(m.Ri,7)+' V/A.'+
                   (' The gain referred to the secondary is Rs = n Ri = '+fmt(c.rs,7)+' V/A.' if sec else '')+
                   ' Sense-filter time constant = '+fmt(ct['tf'])+' ns.')
        self.path(i,707,351,631,351)
        if self.dc:
            sample=('Trip signal','τf  '+fmt(ct['tf'])+' ns')
            detail='The comparator sees the sensed switch current after filtering. The current resets before the next clock.'
        else:
            sample=('Sampling','He(s)')
            detail='He(s) = sT / [exp(sT) − 1]. Here T = '+fmt(1e6*c.T)+' µs per inductor. The exact switching model times individual trips.'
        self.block('sample',469,320,162,62,i,*sample,note=detail)
        self.path(i,469,351,407,351,407,y+17)
        self.text(425,y+29,'−',i,19,True)
        ti=(type(m) is pcm.Buck and m.ccm and m.N==1 and m.Lf is None and m.td==0)
        self.text(569,294,'Current loop  ·  Ti' if ti else 'Current loop',i,18,True)
        if self.dc:
            self.block('ramp',466,103,174,61,i,'Ramp · Se',fmt(ct['se'])+' kV/s',
                       note='The added ramp starts at the clock. A faster rising ramp advances the comparator trip for the same control voltage.')
            self.path(i,466,133,407,133,407,y-17)
            self.text(425,y-27,'−',i,19,True)
        else:
            self.dot(407,76,g)
            self.path(k,407,76,407,102)
            self.block('kf',317,102,180,60,k,'Line · kf',fmt(c.kf,5)+' V/V',note=
                       'kon = Rs [δ − T D (1 − D/2)] / L.  koff = Rs T (1 − D)² / (2L).  '+c.detail)
            self.path(k,407,162,407,y-17)
            self.text(425,y-27,'+',k,18,True)
            k='return'
            self.path(k,x1,y,x1,441,763,441)
            self.block('kr',556,410,207,62,k,'Output · kr',fmt(c.kr,5)+' V/V',note=
                       'The positive input uses the signed kr coefficient from '+('the first bank, before Lf.' if post else 'the output.')+
                       ' δ is td + τf, or td in the two-pulse cell. '+c.detail)
            self.path(k,556,441,353,441,353,y+56,395,y+12)
            self.text(391,y+39,'+',k,18,True)
            self.text(984,420,'Voltage feedforward',k,17,True)
            self.text(x1-34,420,bank,k,17,True)
        # First-bank and load taps are separate wherever a post-filter is fitted.
        if post and tap in ('load','split'):
            self.dot(xo,y,g)
        row=536-(84 if self.dc else 0)
        if opto:
            if not self.dc:
                xo+=38
                self.dot(xo,y,g)
            self.path(v,xo,y,xo,row,1192,row,arrow=False)
            self.dot(1192,row,v)
            self.text(1269,row-19,'v̂o',v,18,True)
            self.summer(586,row,v)
            self.path(v,1192,row,1192,row-35,1100,row-35)
            self.path(v,1192,row,1192,row+35,1100,row+35)
            self.block('fast',690,row-57,410,44,v,'Fast · LED feed    × 1',
                       note='RLED = '+resistance(opto['RLED'])+'. A change of output voltage drives the LED directly. The fast path sets the gain above the compensator zero.')
            self.block('feedback',690,row+13,410,44,v,'Slow · TL431 divider    × ωz/s',
                       note='Ru = '+resistance(opto['Ru'])+', C1 = '+fmt(opto['C1']*1e9)+
                       ' nF. With R2 = 0, the slow path contributes 1/(s Ru C1) before the common gain.')
            self.path(v,690,row-35,643,row-35,598,row-12)
            self.path(v,690,row+35,643,row+35,598,row+12)
            self.text(600,row-40,'+',v,18,True)
            self.text(600,row+40,'+',v,18,True)
            self.path(v,569,row,100,row,100,y+17)
            self.text(134,row-77,'v̂fb',v,18,True)
            self.text(309,row-19,'Voltage loop  ·  Tv',v,18,True)
            self.note+='   The output drives both RLED and the TL431 divider.'
            return
        if tap in ('load','split'):
            if not post and not self.dc:
                xo+=38
                self.dot(xo,y,g)
            self.path(v,xo,y,xo,row,1100,row,dashed=off)
            self.text(xo-47,row-20,'v̂o',v,18,True)
        if post and tap in ('first','split'):
            # Branch at the kr turn. When kr is absent branch directly at C1.
            start=441 if not self.dc else y
            self.path(v,x1,start,x1,row-62,1040,row-62,1040,row-32,dashed=off)
            if not self.dc:self.dot(x1,start,g)
            self.text(1200,row-81,'v̂1',v,17,True)
        if tap=='split':
            fb='(v̂o + sτ v̂1) / (k + sτ)'
            detail='The first-bank path dominates at high frequency. The load supplies DC feedback.'
            if p:
                detail+='  k = '+fmt(p['k'])+', τ = '+fmt(p['tau']*1e6)+' µs.'
        else:
            fb='v̂fb = '+('v̂1' if tap=='first' else 'v̂o')
            detail='Sense the first capacitor voltage upstream of the post-filter.' if tap=='first' else 'Sense the load voltage'+(' after the post-filter.' if post else '.')
        self.block('feedback',759,row-32,341,64,v,TAPS[tap]+' feedback',fb,note=detail,dashed=off)
        self.path(v,759,row,100,row,100,y+17,dashed=off)
        self.text(134,row-80,'v̂fb',v,18,True)
        self.text(323,row-20,'Voltage loop  ·  Tv' if p else 'Voltage loop open',v,18,True)

    def text(self,x,y,s,family,size=15,bold=False):
        self.items.append(('text',family,x,y,s,size,bold))

    def block(self,key,x,y,w,h,family,*lines,note,dashed=False):
        self.blocks[key]=(x,y,w,h,lines[0],note,family)
        self.items.append(('block',family,key,lines,dashed))

    def summer(self,x,y,family):
        self.items.append(('sum',family,x,y))

    def dot(self,x,y,family):
        self.items.append(('dot',family,x,y))

    def path(self,family,*points,arrow=True,dashed=False):
        pts=list(zip(points[::2],points[1::2]))
        self.items.append(('path',family,pts,arrow,dashed))


class Renderer:
    """Canvas and SVG backend, coordinates in a common logical viewBox."""
    def __init__(self,graph,canvas=None,focus='all',selected=None,zoom=None):
        self.g=graph
        self.canvas=canvas
        self.focus=focus if canvas is not None else 'all'
        self.selected=selected
        self.svg=[]
        if canvas is None:
            self.sx=self.sy=self.scale=1.
            self.x0,self.y0=0,99
            self.header()
        else:
            canvas.delete('all')
            w,h=canvas.winfo_width(),canvas.winfo_height()
            fit=min(w/graph.width,h/graph.height)
            # Keep text readable in a short results pane. Fit is available
            # explicitly when the overview matters more than the text size.
            self.scale=max(.73,fit) if zoom is None else zoom or fit
            self.sx=self.sy=self.scale
            self.extent=(max(w,round(graph.width*self.scale)),
                         max(h,round(graph.height*self.scale)))
            self.x0,self.y0=max(0,(w-graph.width*self.scale)/2),max(0,(h-graph.height*self.scale)/2)
            canvas.configure(scrollregion=(0,0,*self.extent))
        self.render()
        if self.selected=='injection':
            self.circle(*self.g.injection,6,PAPER,TEAL)
        if canvas is None:
            self.footer()

    def header(self):
        height=self.g.height+254
        width=self.g.width
        self.svg += [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
            '<title>'+escape(self.g.heading)+' — Control diagram</title>',
            '<desc>'+escape(self.g.balance+'. '+self.g.opposition.detail+' '+self.g.note)+'</desc>',
            '<rect width="100%" height="100%" fill="white"/>',
            '<rect width="100%" height="94" fill="#172f42"/>']
        self.text(25,-75,self.g.heading,PAPER,20,True,anchor='w')
        self.text(25,-48,self.g.subtitle+'   ·   '+self.g.operating,'#abe8d8',15,anchor='w')
        self.text(25,-23,self.g.state+'    ·    ID '+self.g.identity+'    ·    Converter Studio '+design.VERSION,
                  PAPER,15,True,anchor='w')
        for x,k,s in ((width-613,'plant','Power stage'),(width-460,'current','Current loop'),
                      (width-305,'voltage','Voltage loop'),(width-152,'feed','Feedforward')):
            if k=='feed' and self.g.dc:
                continue
            self.rect(x,-75,12,12,{'plant':'#e1edf3','current':'#82b9ff','voltage':'#63e2c8','feed':'#ffc592'}[k],None)
            self.text(x+20,-68,s,PAPER,15,anchor='w')

    def footer(self):
        base=self.g.height+7
        width=self.g.width
        self.rect(0,base,width,148,WASH,None)
        p,c=self.g.p,self.g.cell
        main=('A(s) = (ωI/s)(1 + s/ωz)/(1 + s/ωp)     ·     fz = '+freq(p['fz'])+
              '     ·     fp = '+freq(p['fp'])+'     ·     R1 = '+fmt(p['r1']/1e3)+' kΩ' if p else
              'No compensator configured. The voltage loop is open.')
        if self.g.opto:
            o=self.g.opto
            main=('RLED = '+resistance(o['RLED'])+'   ·   Ru = '+resistance(o['Ru'])+'   ·   C1 = '+fmt(o['C1']*1e9)+
                  ' nF   ·   CTR = '+fmt(o['CTR'])+'   ·   Rpu = '+resistance(o['Rpu'])+'   ·   fz = '+freq(p['fz']))
        if p and p['sense']=='split':
            main+='     ·     k = '+fmt(p['k'])+'     ·     τ = '+fmt(p['tau']*1e6)+' µs'
        self.text(26,base+23,self.g.balance+'      ·      '+self.g.opposition.reference+
                  '      ·      Hats denote perturbations.',INK,17,True,width-52,anchor='w')
        self.text(26,base+52,main,TEAL,16,True,width-52,anchor='w')
        desc=self.g.note
        if not self.g.dc:
            desc+='   Gains enter before Fm. T = '+fmt(c.T*1e6)+' µs, Rs = '+fmt(c.rs)+' V/A.'
        for j,line in enumerate(textwrap.wrap(desc,136)):
            self.text(26,base+80+20*j,line,SUB,15,False,width-52,anchor='w')
        self.svg.append('</svg>')

    def color(self,kind):
        return COLORS[kind] if kind in PATHS[self.focus][1] else '#a6b4bf'

    def point(self,x,y):
        return self.x0+x*self.sx,self.y0+y*self.sy

    def rect(self,x,y,w,h,fill,col,dash=False,lw=1.5):
        a,b=self.point(x,y)
        if self.canvas is None:
            stroke=f' stroke="{col}" stroke-width="{lw}"' if col else ''
            style=' stroke-dasharray="7 4"' if dash else ''
            self.svg.append(f'<rect x="{a}" y="{b}" width="{w}" height="{h}" rx="6" fill="{fill}"{stroke}{style}/>')
        else:
            self.canvas.create_rectangle(a,b,a+w*self.sx,b+h*self.sy,fill=fill,outline=col or '',
                                         dash=(6,4) if dash else (),width=max(1,lw*self.scale))

    def circle(self,x,y,r,fill,col):
        x,y=self.point(x,y)
        if self.canvas is None:
            self.svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{col}" stroke-width="2"/>')
        else:
            r*=self.scale
            self.canvas.create_oval(x-r,y-r,x+r,y+r,fill=fill,outline=col,width=max(1,1.8*self.scale))

    def text(self,x,y,value,col,size=16,bold=False,maximum=None,anchor='center'):
        x,y=self.point(x,y)
        if self.canvas is None:
            pos='middle' if anchor=='center' else 'start'
            size=min(size,maximum/(.64*len(value.replace('\u0302','')))) if maximum else size
            self.svg.append(f'<text x="{x}" y="{y+size*.345:.2f}" font-size="{size:.2f}" fill="{col}" '
                            f'font-family="DejaVu Sans,Segoe UI,Arial,sans-serif" font-weight="{700 if bold else 400}" '
                            f'text-anchor="{pos}">{escape(value)}</text>')
        else:
            px=max(4,round(size*self.scale))
            if maximum:
                while px>4 and font.Font(self.canvas,font=ft(px,bold)).measure(value)>maximum*self.sx:
                    px-=1
            # Tk's core text engine places a combining hat *inside* the
            # ascender of d on some systems. Draw that hat above the letter.
            plain=value.replace('d̂','d')
            self.canvas.create_text(x,y,text=plain,font=ft(px,bold),fill=col,anchor=anchor)
            if plain!=value:
                f=font.Font(self.canvas,font=ft(px,bold))
                offset=f.measure(plain)/2 if anchor=='center' else 0
                cx=x-offset+f.measure(plain[:value.index('d̂')])+f.measure('d')/2
                cy=y-.52*px
                r=.19*px
                self.canvas.create_line(cx-r,cy,cx,cy-r*.6,cx+r,cy,fill=col,
                                        width=max(1.,.08*px))

    def path(self,pts,col,arrow,dashed):
        xy=[self.point(*p) for p in pts]
        if self.canvas is None:
            path=' '.join(f'{x:g},{y:g}' for x,y in xy)
            dash=' stroke-dasharray="6 5"' if dashed else ''
            self.svg.append(f'<polyline points="{path}" fill="none" stroke="{col}" stroke-width="2" stroke-linejoin="round"{dash}/>')
            if arrow:
                (a,b),(x,y)=xy[-2:]
                length=hypot(x-a,y-b)
                u,v=(x-a)/length,(y-b)/length
                self.svg.append(f'<polygon points="{x},{y} {x-u*10-v*5},{y-v*10+u*5} {x-u*10+v*5},{y-v*10-u*5}" fill="{col}"/>')
        else:
            self.canvas.create_line(*xy,fill=col,width=max(1,2*self.scale),joinstyle='round',
                                    arrow='last' if arrow else 'none',dash=(5,4) if dashed else (),
                                    arrowshape=tuple(max(3,round(self.scale*q)) for q in (9,10,4)))

    def render(self):
        for what,kind,*args in self.g.items:
            col=self.color(kind)
            if what=='text':
                x,y,s,size,bold=args
                self.text(x,y,s,col,size,bold)
            elif what=='dot':
                self.circle(*args,3,col,col)
            elif what=='sum':
                self.circle(*args,17,PAPER,col)
                self.text(*args,'Σ',col,19,True)
            elif what=='path':
                self.path(args[0],col,*args[1:])
            elif what=='damping':
                key,name,value,series=args
                x,y,w,h,*_=self.g.blocks[key]
                self.rect(x,y,w,h,WASH,col,lw=2.5 if key==self.selected else 1.)
                yy=y+h/2
                # The ends connect across the component named on the inset.
                self.path([(x+8,yy),(x+17,yy),(x+20,yy-6),(x+25,yy+6),
                           (x+30,yy-6),(x+35,yy+6),(x+38,yy),(x+48,yy)],col,False,False)
                if series:
                    for dx in (48,54):
                        self.path([(x+dx,yy-9),(x+dx,yy+9)],col,False,False)
                self.path([(x+(54 if series else 48),yy),(x+66,yy)],col,False,False)
                self.text(x+76,yy-10,name,col,15,True,w-81,'w')
                self.text(x+76,yy+10,value,col,15,False,w-81,'w')
            elif what=='block':
                key,lines,dashed=args
                x,y,w,h,*_=self.g.blocks[key]
                active=kind in PATHS[self.focus][1]
                self.rect(x,y,w,h,FILL[kind] if active else '#f7f9fa',col,dashed,3 if key==self.selected else 1.5)
                step=min(21,(h-5)/len(lines))
                for index,s in enumerate(lines):
                    yy=y+h/2+(index-(len(lines)-1)/2)*step
                    self.text(x+w/2,yy,s,col if index==0 or not active else INK,
                              16 if index else 17,index==0,w-15)

    def hit(self,x,y):
        if not self.sx or not self.sy:
            return None
        x,y=(x-self.x0)/self.sx,(y-self.y0)/self.sy
        for key,(a,b,w,h,*_) in self.g.blocks.items():
            if a<=x<=a+w and b<=y<=b+h:
                return key
        return None


class ControlDiagram(tk.Frame):
    def __init__(self,parent,*,expanded=False):
        super().__init__(parent,bg=PAPER)
        self.graph=self.diagram=None
        self.focus_path='all'
        self.selected=None
        self.inspector=None
        self.expanded=expanded
        self.window=None
        self.zoom=None
        self.zoom_label=tk.StringVar(self,'100%')
        self.bar=box(self,WASH)
        self.bar.pack(fill='x')
        separator(self)
        viewport=box(self)
        viewport.pack(fill='both',expand=True)
        viewport.columnconfigure(0,weight=1)
        viewport.rowconfigure(0,weight=1)
        self.cv=tk.Canvas(viewport,width=1,height=1,bg=PAPER,bd=0,highlightthickness=0,takefocus=1)
        self.cv.grid(row=0,column=0,sticky='nsew')
        self.hbar=ttk.Scrollbar(viewport,orient='horizontal',command=self.cv.xview)
        self.vbar=ttk.Scrollbar(viewport,orient='vertical',command=self.cv.yview)
        self.cv.configure(xscrollcommand=self.hbar.set,yscrollcommand=self.vbar.set)
        separator(self)
        self.info=box(self,WASH,height=49)
        self.info.pack(fill='x')
        self.info.pack_propagate(False)
        self.desc=txt(self.info,'',13,SUB)
        self.desc.pack(fill='both',expand=True,padx=16)
        self.info.bind('<Configure>',lambda e:self.desc.configure(wraplength=max(100,e.width-32)))
        self.cv.bind('<Configure>',self.redraw)
        self.cv.bind('<Motion>',self.hover)
        self.cv.bind('<Button-1>',self.click)
        self.cv.bind('<B1-Motion>',self.pan)
        self.cv.bind('<ButtonRelease-1>',self.release)
        self.cv.bind('<Right>',lambda e:self.next(1))
        self.cv.bind('<Left>',lambda e:self.next(-1))
        for key in ('Return','space','KP_Enter'):
            self.cv.bind('<'+key+'>',self.inspect)
        for key in ('<MouseWheel>','<Button-4>','<Button-5>'):
            self.cv.bind(key,self.wheel)
        self.cv.bind('<plus>',lambda e:self.change_zoom(1))
        self.cv.bind('<equal>',lambda e:self.change_zoom(1))
        self.cv.bind('<minus>',lambda e:self.change_zoom(-1))
        self.cv.bind('<0>',lambda e:self.change_zoom(0))
        self.panning=False

    def set_data(self,d,r,p=None,state=None):
        graph=Graph(d,r,p,state)
        if self.graph is None or (graph.identity,graph.state,graph.p)!=(self.graph.identity,self.graph.state,self.graph.p):
            self.close_inspector()
            if self.window and self.window.winfo_exists():
                self.window.destroy()
            self.cv.xview_moveto(0)
            self.cv.yview_moveto(0)
        self.graph=graph
        self.selected=None
        if self.graph.dc and self.focus_path=='feed':
            self.focus_path='all'
        for child in self.bar.winfo_children():
            child.destroy()
        self.buttons={}
        for key,(label,_) in PATHS.items():
            if key=='feed' and self.graph.dc:
                continue
            b=button(self.bar,label,lambda k=key:self.highlight(k),'regular',12,8,6)
            b.pack(side='left',padx=(10 if key=='all' else 4,0),pady=6)
            b.unbind('<Enter>')
            b.unbind('<Leave>')
            self.buttons[key]=b
        button(self.bar,'Export SVG…',self.export,'regular',12,9,6).pack(side='right',padx=10)
        if not self.expanded:
            button(self.bar,'Expand',self.expand,'regular',12,9,6).pack(side='right',padx=(5,0))
        button(self.bar,'Fit',lambda:self.change_zoom(0),'regular',12,10,6).pack(side='right')
        button(self.bar,'+',lambda:self.change_zoom(1),'regular',14,8,5).pack(side='right',padx=(0,4))
        zoom_text=txt(self.bar,'',12,INK,width=6,textvariable=self.zoom_label)
        zoom_text.configure(anchor='center')
        zoom_text.pack(side='right')
        button(self.bar,'−',lambda:self.change_zoom(-1),'regular',14,8,5).pack(side='right')
        self.highlight(self.focus_path)

    def expand(self):
        """A full-size view keeps the same circuit, taps and inspector."""
        if self.window is not None and self.window.winfo_exists():
            self.window.deiconify()
            self.window.lift()
            return
        g=self.graph
        self.close_inspector()
        win=self.window=tk.Toplevel(self,bg=WASH)
        win.title('Control diagram   ·   '+g.heading+'   ·   '+g.state)
        w,h=win.winfo_screenwidth(),win.winfo_screenheight()
        win.geometry(f'{max(780,w-70)}x{max(400,h-125)}+24+38')
        win.minsize(760,350)
        win.bind('<Escape>',lambda event:win.destroy())
        txt(win,g.operating+'    ·    ID '+g.identity,13,INK,True).pack(anchor='w',padx=14,pady=8)
        view=ControlDiagram(win,expanded=True)
        view.focus_path=self.focus_path
        view.pack(fill='both',expand=True)
        view.set_data(g.d,g.r,g.p,g.state)

    def highlight(self,key):
        self.focus_path=key
        for name,btn in self.buttons.items():
            color=COLORS.get(name,TEAL)
            btn.configure(bg=FILL.get(name,'#e1f5ef') if key==name else PAPER,
                          fg=color,highlightbackground=color if key==name else LINE)
        self.choose(None)

    def choose(self,key):
        self.selected=key
        if key:
            *_,name,detail,kind=self.graph.blocks[key]
            self.desc.configure(text=name+'   ·   Enter to inspect     '+detail,fg=COLORS[kind])
        else:
            if self.focus_path=='voltage' and self.graph.p:
                note='The outer loop returns vfb through A(s). Tv is the open-loop ratio. Tm is the analyzer reading at the injection point. Tstar folds the switching sidebands.'
                if self.graph.opto:
                    note='Output feedback splits into the fast LED and slow TL431 paths. They add before the common optocoupler gain and pole. The reference is held fixed.'
            elif self.focus_path=='current':
                note=('Sensed current and the ramp set the turn-off instant. The PWM turns on again at the next clock.' if self.graph.dc else
                      'With the voltage loop open, sense gain and sampling close the current loop. The output correction kr also returns to the modulator.')
            elif self.focus_path=='feed':
                note=self.graph.note
            elif self.focus_path=='plant':
                note=self.graph.balance+'    ·    '+self.graph.opposition.detail
            else:
                note=(self.graph.balance+'     ·     Click a block to see its equations. '
                      'Drag empty space to pan. Ctrl + wheel to zoom. '
                      +('Dashed lines show the open voltage path.' if not self.graph.p else ''))
            self.desc.configure(text=note,fg=SUB)
        self.redraw()

    def next(self,step):
        if self.graph:
            choices=list(self.graph.blocks)
            n=choices.index(self.selected) if self.selected else -1 if step>0 else 0
            self.choose(choices[(n+step)%len(choices)])
            if self.diagram:
                x,y,w,h,*_=self.graph.blocks[self.selected]
                a,b=self.diagram.point(x+w/2,y+h/2)
                for v,view,move,size in ((a,self.cv.xview,self.cv.xview_moveto,self.diagram.extent[0]),
                                         (b,self.cv.yview,self.cv.yview_moveto,self.diagram.extent[1])):
                    start,stop=view()
                    if not start<=v/size<=stop:
                        move(v/size-(stop-start)/2)
        return 'break'

    def close_inspector(self):
        if self.inspector is not None and self.inspector.winfo_exists():
            self.inspector.destroy()
        self.inspector=None

    def inspect(self,event=None):
        if self.selected:
            from block_inspector import open_inspector
            self.close_inspector()
            self.inspector=open_inspector(self,self.graph,self.selected)
        return 'break'

    def at(self,event):
        return self.diagram.hit(self.cv.canvasx(event.x),self.cv.canvasy(event.y))

    def click(self,event):
        if self.diagram:
            self.cv.focus_set()
            self.choose(self.at(event))
            if self.selected:
                self.inspect()
            else:
                self.panning=True
                self.cv.scan_mark(event.x,event.y)
                self.cv.configure(cursor='fleur')

    def pan(self,event):
        if self.panning:
            self.cv.scan_dragto(event.x,event.y,gain=1)

    def release(self,event):
        self.panning=False
        self.hover(event)

    def hover(self,event):
        if self.diagram and not self.panning:
            self.cv.configure(cursor='hand2' if self.at(event) else '')

    def wheel(self,event):
        up=event.num==4 or getattr(event,'delta',0)>0
        if event.state & 4:
            return self.change_zoom(1 if up else -1,event)
        move=self.cv.xview_scroll if event.state & 1 else self.cv.yview_scroll
        move(-1 if up else 1,'units')
        return 'break'

    def change_zoom(self,direction,event=None):
        if self.diagram:
            previous=self.diagram
            x,y=(event.x,event.y) if event else (self.cv.winfo_width()/2,self.cv.winfo_height()/2)
            u=(self.cv.canvasx(x)-previous.x0)/previous.scale
            v=(self.cv.canvasy(y)-previous.y0)/previous.scale
            self.zoom=min(3.,max(.2,previous.scale*1.2**direction)) if direction else 0.
            self.redraw()
            a,b=self.diagram.point(u,v)
            self.cv.xview_moveto((a-x)/self.diagram.extent[0])
            self.cv.yview_moveto((b-y)/self.diagram.extent[1])
        return 'break'

    def redraw(self,event=None):
        if self.graph and self.cv.winfo_width()>5 and self.cv.winfo_height()>5:
            self.diagram=Renderer(self.graph,self.cv,self.focus_path,self.selected,self.zoom)
            self.zoom_label.set(f'{self.diagram.scale:.0%}')
            w,h=self.diagram.extent
            if w>self.cv.winfo_width():
                self.hbar.grid(row=1,column=0,sticky='ew')
            else:
                self.hbar.grid_remove()
            if h>self.cv.winfo_height():
                self.vbar.grid(row=0,column=1,sticky='ns')
            else:
                self.vbar.grid_remove()

    def svg(self):
        return '\n'.join(Renderer(self.graph).svg)

    def export(self):
        path=filedialog.asksaveasfilename(parent=self,initialfile=self.graph.d['top']+'_control.svg',
                title='Export control diagram',defaultextension='.svg',filetypes=[('SVG diagram','*.svg')])
        if path:
            try:
                design.save_file(path,self.svg())
            except OSError as exc:
                messagebox.showerror('Export failed',str(exc),parent=self)
