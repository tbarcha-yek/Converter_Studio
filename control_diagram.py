"""Signal paths of the selected peak-current-mode converter.

The continuous-conduction view shows the signed feedforward terms *inside*
the comparator sum. Complex topologies retain their extra dynamics in the
power stage. In DCM we show actual trip signals instead of CCM gains.
Both the native canvas and the vector export render the same graph.
"""
from dataclasses import dataclass
from html import escape
from math import hypot
from tkinter import filedialog, font, messagebox
import textwrap

import design
import pcm_models as pcm
from loop_settings import normalize, REVERSE, TAPS, attach
from provenance import design_id
from ui import (tk, box, txt, ft, button, separator, INK, SUB, LINE, WASH, PAPER, TEAL)

W, H = 1200, 403
BLUE, COPPER = '#275ca4', '#a14d13'
# Colors indicate a signal family, independent of the active highlight.
COLORS = {'plant':INK, 'current':BLUE, 'voltage':TEAL, 'feed':COPPER, 'return':COPPER}
FILL = {'plant':'#f0f5f8', 'current':'#eef5ff', 'voltage':'#e8f8f2', 'feed':'#fff5e9','return':'#fff5e9'}
PATHS = {
    'all': ('All paths', set(COLORS)),
    'current': ('Current loop', {'current','plant','return'}),
    'voltage': ('Voltage loop', {'voltage','plant'}),
    'feed': ('Feedforward', {'feed','plant','return'})
}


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
        self.d=d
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
        self.height=H
        self.opto=opto=p.get('opto') if p else None
        self.tap=tap=p['sense'] if p else REVERSE[ct['sense']]
        post='lf' in parts
        if not post:
            self.tap=tap='load'
        self.heading=design.descriptor(d)+'   /   '+r.mode
        if self.dc:
            self.default='The trip occurs when the sensed current signal plus Se × t reaches vc. Current resets each cycle, so CCM feedforward gains do not apply.'
        elif d['top']=='buck':
            self.default=('Current cell   ·   d = Fm [exp(−s td) vc − Ri He(s) iL + kf vg + kr '+('v1' if post else 'vo')+']'
                          +('   ·   One cell per phase' if d['phases']>1 else ''))
        else:
            self.default='Signed kf and kr enter before Fm. '+c.detail.partition('. ')[2]
        if p is None:
            self.default='The dashed voltage path is open. Design a Type II compensator under Voltage loop to close it. Select a block for details.'
        self.subtitle=('DCM trip signals' if self.dc else c.origin+' slope cell')+'   ·   '+freq(m.Fs)+' clock'
        self.note=c.detail
        # Port layout. A shared voltage node feeds the stage and kr. A post
        # filter always follows this node, regardless of the selected tap.
        x1=1034 if post else 1095
        y=156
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
            self.height+=67
            width=min(275,(W-30)/len(legs))
            for idx,(key,title) in enumerate(legs):
                part=parts[key]
                value=resistance(part['ohm'])
                series='uf' in part
                if series:
                    value+=' + '+fmt(part['uf'])+' µF'
                name=title+(' RC' if series else '')
                note=('Series RC damping across the '+title.lower()+' capacitor.' if series
                      else 'Damping resistance in parallel with the post-filter inductor.')
                x=(W-len(legs)*width)/2+idx*width
                self.blocks[key]=(x,H+3,width-7,56,name,note+'   '+value+'.',g)
                self.items.append(('damping',g,key,name,value,series))
        # Line and the disturbance port. The return current loads an optional LC.
        if 'lg' in parts:
            self.text(40,49,'vs',g,18,True)
            self.path(g,58,49,89,49)
            self.block('source',89,25,146,48,g,'Input LC','fg  '+freq(r.values['fg']),
                       note='The converter draws input current from Lg and Cg. The switching solution includes source interaction when supported. Analytical stage gains start at vg.')
            self.path(g,235,49,700,49,700,116)
            self.path(g,774,116,774,9,183,9,183,25)
            self.text(809,11,'iin',g,16,True)
        else:
            self.text(46,49,'vg',g,18,True)
            self.path(g,69,49,700,49,700,116)
        self.text(316,32,('vg   ' if 'lg' in parts else '')+fmt(r.values['Vg'])+' V',g,16,True)
        # Main chain. VC is the loop test point, downstream of the controller.
        self.text(36,y-2,'0' if opto else 'vref',v,17,True)
        self.path(v,59,y,83,y,dashed=off)
        self.summer(100,y,v)
        self.text(73,y-13,'+',v,18,True)
        self.text(117,y+27,'−',v,18,True)
        self.path(v,117,y,147,y,dashed=off)
        self.text(133,y-14,'e',v,15,True)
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
        self.block('controller',147,116,166,80,v,*ctl,note=detail,dashed=off)
        self.path(v,313,y,390,y,dashed=off)
        self.dot(351,y,v)
        self.text(350,y-17,'vc',v,17,True)
        if p:
            self.blocks['injection']=(333,y-28,32,43,'Control port',
                    'Tv is the open-loop gain with the current loop closed. Tm is the network analyzer reading. Tstar combines responses at switching sidebands.',v)
        self.summer(407,y,'plant')
        self.text(378,y-14,'+',i,17,True)
        self.path(g,424,y,458,y)
        if self.dc:
            pwm=('Peak PWM','Trip + delay','D  '+fmt(100*m.D)+' %')
        else:
            pwm=('Modulator','Fm  '+(fmt(c.fm)+' V⁻¹' if c.fm is not None else '—'),'Se  '+fmt(ct['se'])+' kV/s')
        self.block('pwm',458,116,159,80,g,*pwm,
                   note=('A pulse ends after the comparator trips and the turn-off delay elapses.' if self.dc else
                         'Fm = 1 / [(Sn + Sm + Se − Sd) Ts] at the comparator. Sm is the added magnetizing slope where applicable.')+
                         '  td = '+fmt(ct['td'])+' ns, blanking = '+fmt(ct['tb'])+' ns.')
        self.path(g,617,y,661,y)
        self.text(639,y-16,'d',g,17,True)
        title,detail=_power(d,r)
        label='Lm' if d['top']=='fly' else 'L'
        value=parts['xfmr']['lm'] if d['top']=='fly' else parts['l1']['uh']
        self.block('power',661,116,166,80,g,'Power stage',title,label+'  '+fmt(value)+' µH',
                   note=detail+' Nominal duty is '+fmt(100*m.D)+' %.')
        self.path(g,827,y,876,y)
        self.text(851,y-16,'iout',g,15,True)
        # Output network. The load is part of the second stage when present.
        load=parts['load']['type']
        output='C1  '+fmt(_capacity(d))+' µF'
        self.block('output',876,116,133 if post else 182,80,g,'Output stage',output,
                   'First bank' if post else load,
                   note='The output current drives parallel capacitor and ESR branches.'+
                   (' Lf and the load draw current from this first bank.' if post else
                    ' The load is '+load.lower()+'. The ratio Vo/Io is '+fmt(r.values['R'])+' Ω.'))
        self.path(g,x1,y,x1,79,797,79,797,116)
        self.text(916,63,('v1' if post else 'vo')+' to stage',g,15)
        self.dot(x1,y,g)
        if post:
            self.path(g,1009,y,1054,y)
            self.text(1021,y-15,'v1',g,13,True)
            self.block('post',1054,116,120,80,g,'Post LC','Cf '+fmt(_capacity(d,True))+' µF',freq(r.values['ff']),
                       note='Lf = '+fmt(parts['lf']['uh'])+' µH. The second bank feeds the '+load.lower()+
                       ' load. The undamped output-filter frequency is '+freq(r.values['ff'])+'.')
            xo=1186
            self.path(g,1174,y,xo,y,arrow=False)
            self.text(1141,97,'vo  '+fmt(r.values['VL'])+' V',g,16,True)
        else:
            xo=x1
            self.path(g,1058,y,1178,y)
            self.text(1145,y-18,('|vo|' if d['top']=='bb' else 'vo')+'  '+fmt(r.values['VL'])+' V',g,16,True)
        # Current pickoff and negative return.
        self.path(i,747,196,747,242,708,242)
        self.text(783,220,'ip' if d['top'] in design.ISOLATED else 'iL',i,16,True)
        sec=d['top'] in design.ISOLATED
        spot='Primary' if sec else 'Per phase' if d['phases']>1 else 'Switch'
        self.block('sense',565,215,143,54,i,'Sense gain','Ri  '+fmt(m.Ri)+' V/A',
                   note=spot+' current sense gain = '+fmt(m.Ri,7)+' V/A.'+
                   (' The gain referred to the secondary is Rs = n Ri = '+fmt(c.rs,7)+' V/A.' if sec else '')+
                   ' Sense-filter time constant = '+fmt(ct['tf'])+' ns.')
        self.path(i,565,242,538,242)
        if self.dc:
            sample=('Trip signal','τf  '+fmt(ct['tf'])+' ns')
            detail='The comparator sees the sensed switch current after filtering. The current resets before the next clock.'
        else:
            sample=('Sampling','He(s)')
            detail='He(s) = sT / [exp(sT) − 1]. Here T = '+fmt(1e6*c.T)+' µs per inductor. The exact switching model times individual trips.'
        self.block('sample',421,215,117,54,i,*sample,note=detail)
        self.path(i,421,242,407,242,407,173)
        self.text(423,185,'−',i,18,True)
        ti=(type(m) is pcm.Buck and m.ccm and m.N==1 and m.Lf is None and m.td==0)
        self.text(873,241,'Current loop  ·  Ti' if ti else 'Current loop',i,17,True)
        if self.dc:
            self.block('ramp',439,65,178,42,i,'Ramp · Se',fmt(ct['se'])+' kV/s',
                       note='The added ramp starts at the clock. A faster rising ramp advances the comparator trip for the same control voltage.')
            self.path(i,439,86,407,86,407,139)
            self.text(426,129,'−',i,18,True)
            self.text(681,309,'Current resets each cycle   ·   No CCM kf or kr',g,17)
        else:
            self.dot(407,49,g)
            self.path(k,407,49,407,65)
            self.block('kf',319,65,176,45,k,'Line · kf',fmt(c.kf,5)+' V/V',note=
                       'kon = Rs [δ − T D (1 − D/2)] / L.  koff = Rs T (1 − D)² / (2L).  '+c.detail)
            self.path(k,407,110,407,139)
            self.text(424,127,'+',k,18,True)
            k='return'
            self.path(k,x1,y,x1,302,717,302)
            self.block('kr',542,277,175,50,k,'Output · kr',fmt(c.kr,5)+' V/V',note=
                       'The positive input uses the signed kr coefficient from '+('the first bank, before Lf.' if post else 'the output.')+
                       ' δ is td + τf, or td in the two-pulse cell. '+c.detail)
            self.path(k,542,302,366,302,366,197,395,168)
            self.text(391,192,'+',k,18,True)
            self.text(862,286,'Voltage feedforward',k,16)
        # The previous paths are independent of the selected feedback network.
        # Connect only live taps. Split sense has two inputs.
        if post:
            self.dot(xo,y,g)
        if opto:
            # Both branches originate at vo. RLED is output fed, so the
            # fast path has unit weight before the common gain.
            if not self.dc:
                xo+=29
                self.dot(xo,y,g)
            self.path(v,xo,y,xo,366,1003,366,arrow=False)
            self.dot(1003,366,v)
            self.text(1056,350,'vo',v,16,True)
            self.summer(536,366,v)
            self.path(v,1003,366,1003,347,953,347)
            self.path(v,1003,366,1003,385,953,385)
            self.block('fast',622,332,331,30,v,'Fast · LED feed    × 1',
                       note='RLED = '+resistance(opto['RLED'])+'. A change of output voltage drives the LED directly. The fast path sets the gain above the compensator zero.')
            self.block('feedback',622,370,331,30,v,'Slow · TL431 divider    × ωz/s',
                       note='Ru = '+resistance(opto['Ru'])+', C1 = '+fmt(opto['C1']*1e9)+
                       ' nF. With R2 = 0, the slow path contributes 1/(s Ru C1) before the common gain.')
            self.path(v,622,347,584,347,551,358)
            self.path(v,622,385,584,385,551,374)
            self.text(556,340,'+',v,16,True)
            self.text(556,392,'+',v,16,True)
            self.path(v,519,366,100,366,100,173)
            self.text(128,309,'vfb',v,17,True)
            self.text(285,350,'Voltage loop  ·  Tv',v,17,True)
            self.note+='   The output drives both RLED and the TL431 divider.'
            return
        if tap in ('load','split'):
            if not post and not self.dc:
                xo+=29
                self.dot(xo,y,g)
            self.path(v,xo,y,xo,369,947,369,dashed=off)
        if post and tap in ('first','split'):
            # Branch from the first bank at the kr turn, avoiding the load path.
            self.path(v,x1,302 if not self.dc else y,x1,326,889,326,889,345,dashed=off)
            self.dot(x1,302 if not self.dc else y,g)
            self.text(1050,321,'v1',v,15,True)
        if tap=='split':
            fb='(vo + sτ v1) / (k + sτ)'
            detail='The first-bank path dominates at high frequency. The load supplies DC feedback.'
            if p:
                detail+='  k = '+fmt(p['k'])+', τ = '+fmt(p['tau']*1e6)+' µs.'
        else:
            fb='vfb = '+('v1' if tap=='first' else 'vo')
            detail='Sense the first capacitor voltage upstream of the post-filter.' if tap=='first' else 'Sense the load voltage'+(' after the post-filter.' if post else '.')
        self.block('feedback',679,345,268,49,v,TAPS[tap]+' feedback',fb,note=detail,dashed=off)
        self.path(v,679,369,100,369,100,173,dashed=off)
        self.text(123,309,'vfb',v,17,True)
        self.text(322,354,'Voltage loop  ·  Tv' if p else 'Voltage loop open',v,17,True)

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
    def __init__(self,graph,canvas=None,focus='all',selected=None):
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
            self.sx=min(w/W,1.35*h/graph.height)
            self.sy=min(h/graph.height,1.16*self.sx)
            self.scale=min(self.sx,self.sy*1.12)
            self.x0,self.y0=(w-W*self.sx)/2,(h-graph.height*self.sy)/2
        self.render()
        if self.selected=='injection':
            self.circle(351,156,6,PAPER,TEAL)
        if canvas is None:
            self.footer()

    def header(self):
        height=self.g.height+218
        self.svg += [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{height}" viewBox="0 0 {W} {height}">',
            '<title>'+escape(self.g.heading)+' — Control diagram</title>',
            '<desc>'+escape(self.g.note)+'</desc>',
            '<rect width="100%" height="100%" fill="white"/>',
            '<rect width="100%" height="94" fill="#172f42"/>']
        self.text(25,-75,self.g.heading,PAPER,20,True,anchor='w')
        self.text(25,-48,self.g.subtitle+'   ·   '+self.g.operating,'#abe8d8',15,anchor='w')
        self.text(25,-23,self.g.state+'    ·    ID '+self.g.identity+'    ·    Converter Studio '+design.VERSION,
                  PAPER,15,True,anchor='w')
        for x,k,s in ((705,'current','Current loop'),(856,'voltage','Voltage loop'),(1009,'feed','Feedforward' if not self.g.dc else 'Ramp')):
            if k=='feed' and self.g.dc:
                continue
            self.rect(x,-75,12,12,{'current':'#82b9ff','voltage':'#63e2c8','feed':'#ffc592'}[k],None)
            self.text(x+20,-68,s,PAPER,15,anchor='w')

    def footer(self):
        base=self.g.height+7
        self.rect(0,base,W,112,WASH,None)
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
        self.text(26,base+24,main,INK,16,True,W-52,anchor='w')
        desc=self.g.note
        if not self.g.dc:
            desc+='   Gains enter before Fm. T = '+fmt(c.T*1e6)+' µs, Rs = '+fmt(c.rs)+' V/A.'
        for j,line in enumerate(textwrap.wrap(desc,136)):
            self.text(26,base+51+20*j,line,SUB,15,False,W-52,anchor='w')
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
            size=min(size,maximum/(.64*len(value))) if maximum else size
            self.svg.append(f'<text x="{x}" y="{y+size*.345:.2f}" font-size="{size:.2f}" fill="{col}" '
                            f'font-family="DejaVu Sans,Segoe UI,Arial,sans-serif" font-weight="{700 if bold else 400}" '
                            f'text-anchor="{pos}">{escape(value)}</text>')
        else:
            px=max(8,round(size*self.scale))
            if maximum:
                while px>8 and font.Font(self.canvas,font=ft(px,bold)).measure(value)>maximum*self.sx:
                    px-=1
            self.canvas.create_text(x,y,text=value,font=ft(px,bold),fill=col,anchor=anchor)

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
    def __init__(self,parent):
        super().__init__(parent,bg=PAPER)
        self.graph=self.diagram=None
        self.focus_path='all'
        self.selected=None
        self.bar=box(self,WASH)
        self.bar.pack(fill='x')
        separator(self)
        self.cv=tk.Canvas(self,width=1,height=1,bg=PAPER,bd=0,highlightthickness=0,takefocus=1)
        self.cv.pack(fill='both',expand=True)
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
        self.cv.bind('<Right>',lambda e:self.next(1))
        self.cv.bind('<Left>',lambda e:self.next(-1))

    def set_data(self,d,r,p=None,state=None):
        self.graph=Graph(d,r,p,state)
        self.selected=None
        if self.graph.dc and self.focus_path=='feed':
            self.focus_path='all'
        for child in self.bar.winfo_children():
            child.destroy()
        self.buttons={}
        for key,(label,_) in PATHS.items():
            if key=='feed' and self.graph.dc:
                continue
            b=button(self.bar,label,lambda k=key:self.highlight(k),'regular',12,10,6)
            b.pack(side='left',padx=(14 if key=='all' else 4,0),pady=6)
            b.unbind('<Enter>')
            b.unbind('<Leave>')
            self.buttons[key]=b
        button(self.bar,'Export SVG…',self.export,'regular',12,10,6).pack(side='right',padx=14)
        txt(self.bar,self.graph.subtitle,12,SUB).pack(side='right')
        self.highlight(self.focus_path)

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
            self.desc.configure(text=name+'   ·   '+detail,fg=COLORS[kind])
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
            else:
                note=self.graph.default
            self.desc.configure(text=note,fg=SUB)
        self.redraw()

    def next(self,step):
        if self.graph:
            choices=list(self.graph.blocks)
            n=choices.index(self.selected) if self.selected else -1 if step>0 else 0
            self.choose(choices[(n+step)%len(choices)])
        return 'break'

    def click(self,event):
        if self.diagram:
            self.cv.focus_set()
            self.choose(self.diagram.hit(event.x,event.y))

    def hover(self,event):
        if self.diagram:
            self.cv.configure(cursor='hand2' if self.diagram.hit(event.x,event.y) else '')

    def redraw(self,event=None):
        if self.graph and self.cv.winfo_width()>5 and self.cv.winfo_height()>5:
            self.diagram=Renderer(self.graph,self.cv,self.focus_path,self.selected)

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
