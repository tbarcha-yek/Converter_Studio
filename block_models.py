"""Block-level equations for the control diagram, including multiport and event laws.

A block is not necessarily an LTI system. Keep the physical transfer, the
eliminated current-loop port law and a periodic state response separate.
Equations use the same restricted expression syntax as the Equations tab.
"""
from dataclasses import dataclass, field
from math import tau
import design
import pcm_models as pcm
from event_response import event_options
from loop_design import components
from symbolic import transfer, DEFINITIONS, Transfer, _output, _source, identifiers

MODELS = {'pocket':'Pocket', 'refined':'Refined', 'exact':'Exact', 'simple':'Simplified'}
POWER = {'drive', 'opposition', 'power'}
CELL = {'pwm', 'kf', 'kr', 'sense', 'sample', 'ramp'}
TIMED = POWER | CELL | {'injection'}


@dataclass
class Section:
    title: str
    equations: list
    note: str = ''


@dataclass
class Page:
    reference: str
    sketch: tuple
    sections: list = field(default_factory=list)
    values: list = field(default_factory=list)
    status: str = ''
    unavailable: bool = False

    def add(self, title, *equations, note=''):
        self.sections.append(Section(title, list(equations), note))

    def value(self, symbol, number, unit=''):
        self.values.append((symbol, f'{number:.6g} {unit}'.strip()))

    def plain(self):
        lines=[self.reference, self.status]
        for part in self.sections:
            lines.extend(['',part.title])
            lines.extend(f'{lhs} = {rhs}' for lhs,rhs in part.equations)
            if part.note:
                lines.append(part.note)
        return '\n'.join(lines+['']+[f'{k} = {v}' for k,v in self.values])


def _terms(pg, t, *names):
    """Only include dependencies reachable from this block's output ports."""
    seen=set()
    defs=[]
    def visit(k):
        if k in seen:
            return
        seen.add(k)
        if k in t.formulas:
            defs.append((k,t.formulas[k]))
            for v in identifiers(t.formulas[k]):
                visit(v)
        elif k in DEFINITIONS:
            lhs,rhs,_=DEFINITIONS[k]
            defs.append((lhs,rhs))
            for v in identifiers(rhs):
                visit(v)
        elif k in t.params and not any(label==k for label,_ in pg.values):
            pg.value(k,t.params[k])
    for name in names:
        visit(name)
    if defs:
        pg.add('Definitions',*defs,note='Parameters below use SI units unless marked.')


def _port(pg, g, method):
    """Use the same stage coefficients that drive the open-loop plots."""
    cmd=transfer(g.d,g.r,'Gvc',method)
    line=transfer(g.d,g.r,'Gvg',method)
    cmd.formulas.update(line.formulas)
    cmd.params.update(line.params)
    pg.add('Equivalent port  ·  inner current loop closed',
           ('ioutHat','(B*vcHat+P*vgHat-U*'+_node(g)+')/A'),
           ('Ystage','U/A'),('Gic','B/A'),('Gig','P/A'),
           note='Duty and sensed current have been eliminated here. The minus sign on the voltage term means a higher bank voltage opposes delivery. Use this port in place of the entire current loop and power stage, never in series with them.')
    _terms(pg,cmd,'A','B','P','U')


def _node(g):
    return 'v1Hat' if 'lf' in g.d['parts'] else 'voHat'


def _timing(pg, m):
    pg.value('td',m.td*1e9,'ns')
    pg.value('τf',getattr(m,'tf',0.)*1e9,'ns')
    for k in ('tsr','tdz'):
        if hasattr(m,k):
            pg.value(k,getattr(m,k)*1e9,'ns')


def _scope(pg, g, method, key):
    m=g.r.model
    if method=='exact':
        why=event_options(g.d,g.r)['Gvc']
        if key=='injection':
            from loop_event import event_channels
            why=event_channels(g.d,g.r,g.p)['Tm']
        if why:
            pg.status='Exact circuit unavailable here. '+why+' The equations below describe the local law only.'
            pg.unavailable=True
        elif key in CELL|POWER:
            pg.status='Exact uses switch intervals and moving event times. The averaged blocks need not have separate scalar gains.'
        else:
            pg.status='The local circuit law is preserved in the periodic solution. Sidebands can change the complete response.'
    elif method=='refined':
        if (not m.ccm or not isinstance(m,(pcm.Buck,pcm.Forward))):
            pg.unavailable=True
            pg.status='No refined plant for this operating point. Refinement is defined for CCM buck and conventional forward stages. Showing the local circuit law only.'
        else:
            pg.status='Chapter 13 replaces the two constant feedforward gains by functions of frequency. The passive network is unchanged.'
    elif method=='simple':
        pg.status='Reference limit only. The project, fitted controller and plotted data are unchanged.'
    elif not m.ccm and isinstance(m,pcm.Boost):
        pg.unavailable=True
        pg.status='No pocket transfer for this discontinuous stage. The conduction intervals below explain the physics. Use Exact for the response.'
    else:
        pg.status='The pocket model uses the solved operating point and the analytical laws of the selected topology.'
    if g.d['top']=='bb' and key in POWER|{'output','kr','post','feedback'}:
        pg.status+=' Output variables refer to the magnitude of the negative rail.'


def _periodic(pg, label='Gvc', output='output voltage'):
    pg.add('Periodic response  ·  complete plant',
           ('p0','(I-P)**(-1)*q'),(label+'(s)','(Qo*p0+wo)/T'),
           note='Inject a unit command perturbation. P and q propagate the demodulated state over the repeating pattern T. Qₒ and wₒ integrate the '+output+' with moving edges. This is a circuit response at the injected frequency. The matrices depend on s.')


def _power(g, key, method, pg):
    m=g.r.model
    top=g.d['top']
    indirect=top in design.INDIRECT
    fly=top=='fly'
    bridge=top in design.BRIDGES
    ncap=_node(g)
    node='v̂₁' if ncap=='v1Hat' else 'v̂ₒ'
    isolated=top in design.ISOLATED
    simple=method=='simple'
    exact=method=='exact'
    pg.reference=g.opposition.reference
    duty='De' if fly else 'D'
    dvar='deHat' if fly else 'dHat'
    if not indirect and isolated:
        duty='Dph' if bridge else 'De'
        dvar='dphHat' if bridge else 'deHat'
    gain='1-'+duty if indirect else '1'
    gline={'boost':'1','bb':'D','fly':'n*De' if simple else 'n*kL*De'}.get(top,('n*' if isolated else '')+duty)
    drive={'boost':'Vo','bb':'Vg+Vo','fly':'n*Vg+Vo'}.get(top,'n*Vg' if isolated else 'Vg')
    lossless=simple or type(m) is pcm.Buck
    lossy_buck=top=='buck' and not lossless
    has_re=(indirect or lossy_buck) and not lossless
    if not lossless:
        drive='Vap'
    node_gain='D′' if indirect else '1'
    if exact or not m.ccm:
        node_gain='q(t)' if indirect or not m.ccm else '1'
    st='1 / (sL + Rₑ)' if has_re and m.ccm and not exact else ('1 / (s n² Lₘ)' if fly else '1 / (sL)')
    pg.sketch=('balance',node,node_gain,st)
    pg.value('L (referred)' if fly else 'L',m.L*1e6,'µH')
    pg.value('Vg',m.Vg,'V')
    if isolated:
        pg.value('n',m.n)
    if fly:
        pg.value('Lm',m.Lm*1e6,'µH')
    if exact or not m.ccm:
        # This is an interval relation, not multiplication by a DC duty in DCM.
        qon='a(t)'
        drive_wave={'boost':'(a(t)+b(t))*vg(t)','bb':'a(t)*vg(t)','fly':'a(t)*n*vg(t)'}.get(top,
                    qon+('*n' if isolated else '')+'*vg(t)')
        coeff='b(t)' if indirect else ('1' if m.ccm else 'a(t)+b(t)')
        eq={'drive':('vx(t)',drive_wave),'opposition':('vr(t)','q(t)*'+ncap[:-3]+'(t)'),
            'power':('iLHat(s)/vLHat(s)','1/(s*L)')}[key]
        pg.add('Conduction intervals  ·  ideal switching core',eq,
               ('q(t)',coeff),('vL(t)','vx(t)-q(t)*'+ncap[:-3]+'(t)'),
               *([('vx(t)',drive_wave)] if key!='drive' else []),
               note='a and b are the rising and falling conduction indicators per inductor. Both vanish during an idle interval. Here vL is the voltage across the ideal inductance. The circuit solver also accounts for its modeled drops, leakage and commutations.')
        if not m.ccm:
            pg.value('D',m.D)
            pg.value('Ds',m.Ds)
            pg.value('Idle',max(0.,1-m.D-m.Ds))
            pg.add('One switching period',('Tidle','(1-D-Ds)*Ts'),
                   ('iavgHat','QoutHat/Ts'),
                   note='This is a cycle average per phase. Qout is charge delivered per pulse. The frequency response also depends on delivery time and pulse width. The boundary times move with the signals, so a fixed CCM multiplier would give the wrong feedback.')
        pg.add('Linearization of the return path',
               ('vrHat','q0(t)*'+ncap+'+v0(t)*qHat'),
               note='The nominal voltage v₀ multiplies the timing perturbation. The return enters the inductor voltage with a minus sign. A moving edge gives an impulse in q̂.')
        if exact:
            if not pg.unavailable:
                _periodic(pg)
        elif method=='pocket' and not pg.unavailable:
            _port(pg,g,method)
        return
    # Average volt-second balance, before auxiliary state and loss corrections.
    D=m.Dph if bridge else (m.De if isolated else m.D)
    if isinstance(m,pcm.Forward):
        D=m.buck().D
    pg.value(duty,D)
    pg.value('Return gain',g.opposition.gain,'V/V')
    if not lossless:
        pg.value('Vap',m.Von+m.Voff,'V')
    if fly and not simple:
        pg.value('kL',m.kL)
    if has_re:
        pg.value('Re',m.RL+D*m.Ron+(1-D)*m.rF2 if lossy_buck else m.Re,'Ω')
    if not simple:
        _timing(pg,m)
    drive_eq=('vxHat','('+drive+')*'+dvar+'+'+('' if gline=='1' else gline+'*')+'vgHat')
    op_eq=('vrHat/'+ncap,gain)
    impedance='s*L+Re' if has_re else 's*L'
    storage=('iLHat/vnetHat','1/('+impedance+')')
    roles={'drive':('Duty and line drive',drive_eq),'opposition':('Output return  ·  subtracted at the summer',op_eq),
           'power':('Inductor current per volt of net drive',storage)}
    label,eq=roles[key]
    direct_note='The output voltage opposes the inductor in both intervals.'
    if indirect:
        direct_note='Output voltage opposes the inductor only during energy delivery. The coefficient is the fraction of that interval.'
    if fly:
        direct_note+=' L = n² Lm and iL is referred to the secondary. De is the effective charging duty.'
    elif bridge:
        direct_note+=' Dph is the effective pulse fraction per output inductor. The doubler uses half the rectified duty and twice the clock period.'
    elif isinstance(m,pcm.Forward) and isolated:
        direct_note+=' De is the equivalent buck duty, after commutation and dead time.'
    pg.add(label,eq,note=direct_note)
    balance=[drive_eq,op_eq,('vnetHat','vxHat-vrHat'),storage]
    if not lossless:
        balance.append(('Vap','Von+Voff'))
    if lossy_buck:
        balance.append(('Re','RL+D*Ron+(1-D)*Rw'))
        pg.value('Ron',m.Ron,'Ω')
        pg.value('Rw',m.rF2,'Ω')
        pg.value('RL',m.RL,'Ω')
    if bridge:
        balance.extend([('dphHat','deHat/2' if m.doubler else 'deHat'),
                        ('TL','2*Ts' if m.doubler else 'Ts')])
    if fly:
        balance.append(('L','n**2*Lm'))
    if not indirect:
        balance.append(('ioutHat','N*iLHat'))
        pg.value('N',m.N if bridge else g.d['phases'])
    else:
        balance.append(('ioutHat','('+gain+')*iLHat-IL*'+dvar))
        pg.value('IL',m.IL,'A')
    detail=('This view drops conduction losses and auxiliary states. The annotated duty is the local operating coordinate.' if simple else
            'This is the switch-cell contribution. The equivalent port below includes the loss and auxiliary-state corrections retained by the model.')
    if isolated and not fly:
        detail+=' For the direct stage, winding drops, leakage voltage and commutation are separate terms outside the ideal inductor integrator.'
    if lossy_buck:
        detail+=' Rw is the freewheeling path resistance. The complementary buck switches omit diode conduction during dead time.'
    if fly:
        detail+=' The rectifier relation above precedes the corrections for commutation and clamp current.'
    pg.add('Volt-second balance  ·  switching core',*[e for e in balance if e!=eq],note=detail)
    if not simple and not pg.unavailable:
        _port(pg,g,method)
    elif simple:
        pg.add('Partial transfer  ·  imposed bank voltage',
               ('iLHat/'+ncap,'-('+gain+')/(s*L)'),
               note='Partial transfer with line and duty held fixed and the bank voltage imposed independently. This is the plant path alone.')


def _event_trip(pg, g):
    pg.add('Trip-time sensitivity  ·  fixed command at bias',
           ('ttripHat','(vcHat-vsenseHat)/(Srise+Se)'),
           ('dHat','exp(-s*td)*ttripHat/Ts'),
           note='Srise is the local slope of the sensed waveform immediately before the trip. The sensed perturbation is evaluated at the unperturbed crossing. Duty here refers to the delayed turn-off edge. The turn-on edge is fixed. Blanking and limiting must be inactive.')
    if g.p:
        pg.add('With a moving control voltage',
               ('ttripHat','(vcHat-vsenseHat)/(Srise+Se-Sc)'),
               note='Sc is the nominal time derivative of the command at the crossing. Use this denominator when closing the voltage loop around the periodic waveform.')
    pg.add('Comparator boundary',('vc(ttrip)','vsense(ttrip)+Se*ttrip'),
           note='The event solver times a crossing on each active pulse and propagates the resulting state. There is no independent sampling or feedforward circuit to cascade with it.')


def _cell(g, key, method, pg):
    m,c=g.r.model,g.cell
    simple=method=='simple'
    pg.reference='Chs. 5–7, 13 and 15' if m.ccm else ('Ch. 24' if g.d['top']=='fly' else 'Ch. 26' if g.d['top'] not in ('boost','bb') else 'Chs. 22–23')
    pg.sketch={'kf':('path','v̂g','Line slope','kf','Σ +'),
               'kr':('path','v̂₁' if _node(g)=='v1Hat' else 'v̂ₒ','Off slope','kr','Σ +'),
               'sample':('path','v̂sense','Peak trip' if g.dc or method=='exact' else 'Sampling','Event time' if g.dc or method=='exact' else 'He(s)','Σ −'),
               'sense':('path','îp' if g.d['top'] in design.ISOLATED else 'îL','Sense gain','Ri','v̂sense'),
               'ramp':('path','Clock','Ramp','Se × t','Σ −'),
               'pwm':('path','êpwm','Comparator','Turn-off','d̂')}[key]
    pg.value('Ri',m.Ri,'V/A')
    pg.value('Ts',m.Ts*1e6,'µs')
    if not simple:
        _timing(pg,m)
    if key=='sense':
        # The average comparator correction uses a delay, not another RC
        # in series. The physical filter is integrated in the event netlist.
        pg.add('Current pickup',('viHat/isHat','Ri'),
               note='The pickup sees switch current during the active pulse. In an isolated stage the primary pickup can include magnetizing current.')
        if g.d['top'] in design.ISOLATED:
            pg.add('Secondary reference',('Rs','n*Ri'),note='Rs scales the secondary-referred current contribution alone.')
            pg.value('Rs',c.rs,'V/A')
        if not simple:
            pg.add('Sense filter  ·  physical pole',('vsenseHat/viHat','1/(1+s*tf)'),
                   note='At τf = 0 the filter is a wire. The analytical slope correction already includes the effective lag where modeled. Do not append this pole to that expression.')
        return
    if key=='ramp':
        pg.value('Se',m.Se/1e3,'kV/s')
        pg.add('Clock-reset ramp',('vramp(t)','Se*t'),('vrampHat/tHat','Se'),
               note='Local timing sensitivity from clock to trip. The ramp resets at each clock. Its slope has units of volts per second.')
        if not simple:
            _event_trip(pg,g)
        return
    if method=='exact' or g.dc:
        if key in ('kf','kr'):
            name='vgHat' if key=='kf' else _node(g)
            pg.add('Effective timing contribution',
                   ('ttripHat/'+name,'-(vsenseHat/'+name+')/(Srise+Se)'),
                   note='Hold the command fixed. Voltage acts through the switching trajectory up to the trip. This sensitivity replaces a separate '+key+' block.')
            pg.sketch=('path','v̂g' if key=='kf' else ('v̂₁' if _node(g)=='v1Hat' else 'v̂ₒ'),'State response','Trip edge','d̂')
        _event_trip(pg,g)
        if g.dc and method=='pocket' and not pg.unavailable:
            pg.add('Isolated pulse  ·  fixed rise slope',('ipkHat/vcHat','Sn/(Rs*(Sn+Sm+Se))' if g.d['top']=='forward' else 'Sn/(Ri*(Sn+Se))'),
                   note='Local ideal ramp limit with fixed slopes and no turn-off delay. The packet model then evaluates the delivered charge.')
        return
    direct=g.d['top'] not in design.INDIRECT
    if key=='sample':
        if simple:
            pg.add('Quadratic approximation  ·  Ch. 5',('He(s)','1+s/(wn*Qz)+(s/wn)**2'),
                   ('wn','pi/T'),('Qz','-2/pi'),note='Low-order fit through half the inductor sampling frequency. The zero pair is in the right half-plane.')
        else:
            pg.add('Sampling gain',('He(s)','s*T/(exp(s*T)-1)'),
                   note='The removable limit at DC is 1. This gain relates the sampled and averaged current within the current-loop model.')
        pg.value('T per inductor',c.T*1e6,'µs')
        return
    if key=='pwm':
        pg.add('Duty gain  ·  comparator input',('dHat/epwmHat','1/(Ts*(Sn+Se))' if simple else '1/(Ts*(Sn+Sm+Se-Sd))'),
               note='The command enters with a positive sign. Sn is the sensed on-slope, Sm the added magnetizing slope, Se the external ramp and Sd the droop correction. Absent terms are zero.')
        if not simple and c.fm is not None:
            pg.value('Fm',c.fm,'1/V')
        for k in ('Sn','Sm','Se','Sd'):
            pg.value(k,getattr(m,k,0.)/1e3,'kV/s')
        vc='vcHat' if simple else 'exp(-s*td)*vcHat'
        correction=isinstance(m,pcm.Boost) and not simple
        terms=vc+'-Ri*He(s)*isHat+kf*vgHat+kr*'+_node(g)
        if correction:
            terms+='+kdrop*iLHat'
        pg.add('Comparator sum  ·  slope cell',('epwmHat',terms),
               note='Both signed gains act before Fm. The variable îs is the current referred to the pickup. '+
                    ('This limit removes delay, magnetizing ramp and droop.' if simple else
                     'Additional transformer, loss and commutation terms, where present, are included in the equivalent power-stage port.'))
        if correction:
            pg.add('Conduction-drop correction  ·  §22.5',
                   ('kdrop','koff*roff-kon*ron'),('kon','kf+kr' if m.cg else 'kf'),
                   ('koff','kr'),('ron','RL+Ron'),('roff','RL+rF+Rc*D'),
                   note='At fixed duty, a change of inductor current alters both slope voltages. The capacitor ESR term uses the off-interval capacitor current.')
            for k in ('RL','Ron','rF','Rc'):
                pg.value(k,getattr(m,k),'Ω')
            pg.value('D',m.D)
            pg.value('kf',c.kf)
            pg.value('kr',c.kr)
        return
    # Coefficients for the two feedforward paths, referred to one inductor.
    bridge=isinstance(m,pcm.PushPull)
    isolated=g.d['top'] in design.ISOLATED
    fly=g.d['top']=='fly'
    D=m.Dph if bridge else m.De if isinstance(m,(pcm.ActiveClamp,pcm.Flyback)) else m.buck().D if isinstance(m,pcm.Forward) else m.D
    pg.value('D (cell)',D)
    pg.value('T',c.T*1e6,'µs')
    pg.value('Rs',c.rs,'V/A')
    pg.value('L',m.L*1e6,'µH')
    if isolated:
        pg.value('n',m.n)
    if fly and not simple:
        pg.value('kL',m.kL)
    mult='n*kL*' if fly and not simple else 'n*' if isolated else ''
    if method=='refined' and not pg.unavailable:
        x='s*T'
        expr=mult+'Rs*(D*He(s)-W+1-exp(-s*delta))/(s*L)' if key=='kf' else 'Rs*(exp(-s*delta)-He(s))/(s*L)'
        pg.add('Frequency-dependent gain  ·  Eq. 13.3',(key+'(s)',expr),
               ('W','(1-exp(-D*s*T))/(1-exp(-s*T))'),('He(s)',x+'/(exp(s*T)-1)'),('delta','td+tf'),
               note='The low-frequency limit is the pocket value below. A forward stage uses its equivalent buck duty and secondary reference.')
    expr=('koff-kon' if direct else 'koff') if key=='kr' else ('kon-koff' if g.d['top']=='boost' else mult+'kon')
    if simple and direct:
        pg.add('Zero delay', (key, mult+'(-Rs*T*D*(1-D/2)/L)' if key=='kf' else 'Rs*T/(2*L)'))
    else:
        pg.add('Signed slope contribution  ·  DC limit',(key,expr),
               ('kon','-Rs*T*D*(1-D/2)/L' if simple else 'Rs*(delta-T*D*(1-D/2))/L'),
               ('koff','Rs*T*(1-D)**2/(2*L)'),
               *([] if simple else [('delta','td' if bridge else 'td+tf')]),
               note='D and T belong to one inductor. The turns ratio and effective duty are applied before summing the line contribution.')
    if not simple:
        pg.value(key,getattr(c,key),'V/V')


def _network(g,key,method,pg):
    d,r=g.d,g.r
    p=d['parts']
    simple=method=='simple'
    post='lf' in p
    t=Transfer('Gvc',method,'load')
    if key in ('rc1','rc2','clamp_rc','input_rc','parallel'):
        part=p[key]
        pg.reference={'clamp_rc':'Ch. 19','input_rc':'Ch. 25'}.get(key,'Ch. 16')
        pg.value('Rd',part['ohm'],'Ω')
        if 'uf' in part:
            pg.sketch=('series','v̂d','Rd','Cd','îd')
            pg.value('Cd',part['uf'],'µF')
            pg.add('Series damping branch',('idHat/vdHat','s*Cd/(1+s*Cd*Rd)'),
                   ('wd','1/(Rd*Cd)'),note='The branch is connected across the indicated bank. It draws no DC current.')
        else:
            pg.sketch=('path','Δv̂','Shunt','Rd','îd')
            pg.add('Shunt across the post-filter inductor',('idHat','(v1Hat-voHat)/Rd'),
                   ('Yd','1/Rd'),note='The resistor bypasses the series combination of winding DCR and inductance.')
        return
    if key=='source':
        pg.reference='Ch. 25'
        pg.sketch=('network','v̂s','Lg + Rg','Cg ∥ RC' if 'input_rc' in p else 'Cg','v̂g')
        if simple:
            pg.add('Undamped, unloaded LC',('vgHat/vsHat','1/(1+s**2*Lg*Cg)'),
                   note='Series resistance, capacitor ESR, the damping branch and converter current are omitted.')
            pg.value('Lg',p['lg']['uh'],'µH')
            pg.value('Cg',p['cg']['uf']*p['cg']['qty'],'µF')
        else:
            _source(t,d)
            pg.add('Loaded line and output impedance',('vgHat','Hs*vsHat-Zs*iinHat'),
                   note='Positive input current is drawn by the stage. Hs is measured with the converter disconnected. Zs uses a shorted source.')
            _terms(pg,t,'Hs','Zs')
        return
    _output(t,d,r)
    if key=='post':
        pg.reference='Ch. 16'
        pg.sketch=('network','v̂₁','Lf ∥ Rp' if 'parallel' in p else 'Lf + Rf','Cf ∥ load','v̂ₒ')
        if simple:
            pg.add('Lossless series element and ideal load bank',
                   ('voHat/v1Hat','1/(1+s*Lf*G+s**2*Lf*Cf)'),
                   note='The incremental load is retained. Capacitor ESR, winding DCR and damping branches are omitted.')
            pg.value('Lf',p['lf']['uh'],'µH')
            pg.value('Cf',sum(p[k]['uf']*p[k]['qty'] for k in design.bank(d,True)),'µF')
            _terms(pg,t,'G')
        else:
            pg.add('Transfer from the first bank',('voHat/v1Hat','1/J'),
                   ('voHat','(v1Hat+Zf*iinjHat)/J'),
                   note='The first ratio sets load injection to zero. Positive test current enters the load node.')
            _terms(pg,t,'J')
    else:
        pg.reference='Ch. 16' if post else 'Chs. 1, 7 and 25'
        pg.sketch=('shunt','îout','C₁ + ESR','Post LC' if post else 'Load','v̂₁' if post else 'v̂ₒ')
        ratio=_node(g)+'/ioutHat'
        if simple:
            pg.add('One ideal capacitor bank', (ratio,'1/(s*C)' if post else '1/(G+s*C)'),
                   note='Capacitances add. This limit omits ESR and damping.'+(' The second LC and its load are disconnected.' if post else ' G is the local load conductance.'))
            pg.value('C',sum(p[k]['uf']*p[k]['qty'] for k in design.bank(d,False)),'µF')
            if not post:
                _terms(pg,t,'G')
        else:
            pg.add('Impedance seen by the delivered current',(ratio,'1/(Y1+Y2/J)' if post else '1/Y1'),
                   note='With zero external injection, each capacitor branch contributes sC/(1 + sCRc). G is the differential load conductance. A constant-power load has negative G. ESL is omitted.')
            _terms(pg,t,'Y1',*(['Y2','J'] if post else []))


def _control(g,key,method,pg):
    p=g.p
    simple=method=='simple'
    pg.reference='Ch. 28' if g.opto else 'Ch. 10'
    if key=='injection':
        pg.reference='Chs. 10 and 14'
        pg.sketch=('path','v̂test','Current loop','A · Gsense','v̂return')
        pg.add('Ordinary return ratio',('Tv(s)','A(s)*Gsense(s)'),
               ('Gsense(s)','voHat/vcHat' if g.opto else 'vfbHat/vcHat'),
               note='The external minus sign is removed in the return ratio. The current loop stays closed. A is the complete compensator, including both LED paths when fitted.')
        if not simple and method=='exact':
            pg.add('Analyzer measurement',('Tm(s)','-Y/(1+Y)'),
                   note='Y is the signed closed-loop voltage returned per volt injected in series at the control port. The event solver includes sideband coupling. A single analyzer return is unavailable for some interleaved designs.')
        return
    if g.opto:
        op=g.opto
        pg.sketch=('path','v̂ₒ','LED + TL431','Common pole','v̂c')
        forms={'controller':('Acommon(s)','kp/(1+s/wp)'),
               'feedback':('Hslow(s)','1/(s*Ru*C1)'), 'fast':('Hfast(s)','1')}
        pg.add('Selected path  ·  output-fed LED',forms[key],
               note='The LED path and the divider path add before the shared gain and pole. The reference perturbation is zero.')
        pg.add('Combined response',('vcHat/voHat','-kp*(1+wz/s)/(1+s/wp)'),
               ('wz','1/(Ru*C1)'),('kp','wI/wz'),
               note='The minus sign is supplied by the return summer. This network assumes zero R₂ and no external C₂.')
        pg.value('Ru',op['Ru'],'Ω')
        pg.value('C1',op['C1']*1e9,'nF')
        pg.value('RLED',op['RLED'],'Ω')
        pg.value('CTR',op['CTR'])
        pg.value('kp',p['wi']/(tau*p['fz']))
    elif key=='feedback':
        if g.tap=='split':
            pg.reference='Ch. 16'
            pg.sketch=('split','v̂ₒ','1 / (k + sτ)','sτ / (k + sτ)','v̂fb')
            pg.add('Two independent sense ports',
                   ('vfbHat','(voHat+s*tau*v1Hat)/(k+s*tau)'),
                   ('Ho(s)','1/(k+s*tau)'),('H1(s)','s*tau/(k+s*tau)'),
                   note='The load provides the DC signal. The first capacitor bank dominates at high frequency.')
            if p:
                pg.value('k',p['k'])
                pg.value('τ',p['tau']*1e6,'µs')
        else:
            first=g.tap=='first'
            pg.sketch=('path','v̂₁' if first else 'v̂ₒ','Sense tap','Unity','v̂fb')
            pg.add('Selected voltage tap',('vfbHat/'+('v1Hat' if first else 'voHat'),'1'),
                   note='The feedback sign is applied at the error summer. This is the normalized tap used by the model.')
        return
    else:
        pg.sketch=('path','ê','Integrator','Lead' if simple else 'Zero + pole','v̂c')
        expr='wI*(1+s/wz)/s' if simple else 'wI*(1+s/wz)/(s*(1+s/wp))'
        pg.add('Type II compensator'+('  ·  PI limit' if simple else ''),
               ('vcHat/eHat',expr),('eHat','vrefHat-vfbHat'),
               note=('Only valid well below the high-frequency pole.' if simple else 'The error summer supplies the negative feedback sign.')+
                    ('' if p else ' The voltage loop is open. This is the design template until a controller has been calculated.'))
        if not simple:
            pg.add('Component form  ·  Eq. 10.4',('wI','1/(R1*(C1+C2))'),('wz','1/(R2*C1)'),
                   ('wp','(C1+C2)/(R2*C1*C2)'),
                   note='R₂ in series with C₁ is shunted by C₂. The amplifier is ideal.')
            if p:
                c=components(p)
                for k in ('r1','r2','c1','c2'):
                    pg.value(k.upper(),c[k],'Ω' if k[0]=='r' else 'F')
    if p:
        pg.value('ωI',p['wi'],'rad/s')
        pg.value('fz',p['fz'],'Hz')
        pg.value('fp',p['fp'],'Hz')


def block_page(graph,key,method='pocket'):
    """Bind a selected block to the active design without solving a new orbit."""
    if method not in MODELS or key not in graph.blocks:
        raise ValueError('Unknown block or model.')
    pg=Page('',())
    _scope(pg,graph,method,key)
    if key in POWER:
        _power(graph,key,method,pg)
    elif key in CELL:
        _cell(graph,key,method,pg)
    elif key in ('controller','feedback','fast','injection'):
        _control(graph,key,method,pg)
    else:
        _network(graph,key,method,pg)
    return pg
