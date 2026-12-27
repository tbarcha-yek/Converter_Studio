"""Book notation and operating-point equations for the Equations tab.

A display change never mutates the design. The compiler in symbolic.py remains
the reference for the plotted transfer. The book expressions below factor the
same equations into current-source, feedforward and network terms.
"""
from copy import deepcopy
from dataclasses import dataclass, field
from math import isfinite, pi
import ast
import re

import design
import pcm_models as pcm
from analysis import analyze
from symbolic import compute, tree

VIEWS = {'book':'Book form', 'full':'Full equations', 'compare':'Compare models', 'dc':'DC equations'}


def simplifications(d):
    options = {'actual':'As designed'}
    p = d['parts']
    if any(x.get('dead', 0) for x in p.values()):
        options['dead'] = 'No dead time'
    if p['control']['td'] or p['control']['tf']:
        options['delay'] = 'No delays'
    if 'delay' in options and 'dead' in options:
        options['timing'] = 'Zero timing'
    if d['top']=='buck':
        options['ideal'] = 'Ideal buck stage'
    return options


def simplified(d, r, choice):
    """Re-solve a temporary design so D, slopes and conduction mode stay consistent."""
    if choice=='actual':
        return d, r, ''
    doc = deepcopy(d)
    p = doc['parts']
    if choice!='timing' and choice not in simplifications(doc):
        raise ValueError('Choose a simplification available for this topology.')
    if choice in ('dead','timing','ideal'):
        for part in p.values():
            if 'dead' in part:
                part['dead']=0.
        note='Switch and rectifier dead times are zero. Comparator and sense delays are unchanged.'
        if d['top'] in ('buck','boost','bb','fly') or (
                d['variant'] not in ('clamp','shift') and p['d1']['type']=='Diode'):
            note+=' These intervals are already omitted by the model for this design.'
    if choice in ('delay','timing','ideal'):
        p['control'].update(td=0.,tf=0.)
        note='Turn-off delay and sense-filter time constant are zero. Blanking and dead times are unchanged.'
    if choice=='timing':
        note='Dead times, turn-off delay and sense-filter time constant are zero. Blanking is unchanged.'
    if choice=='ideal':
        for k,part in p.items():
            if re.fullmatch('[qd][0-9]+',k):
                part['ron']=0.
                if k.startswith('d'):
                    part.update(vf=0.,rf=0.)
            elif re.fullmatch('l[0-9]+',k):
                part['dcr']=0.
        note=('Switch and rectifier drops, inductor DCR, dead time, turn-off delay and sense filter are zero. '
              'The ramp, blanking, capacitor ESR and external networks are retained.')
    rr=analyze(doc)
    return doc,rr,note+' Recalculated in '+rr.mode+'. The saved design and Bode plots are unchanged.'


@dataclass
class Sheet:
    title: str
    detail: str
    rows: list = field(default_factory=list)
    params: dict = field(default_factory=dict)
    notes: list = field(default_factory=list)

    def add(self,group,lhs,rhs,note=''):
        self.rows.append((group,lhs,rhs,note))

    def text(self):
        lines=[self.title,self.detail]
        previous=None
        for group,lhs,rhs,extra in self.rows:
            if group!=previous:
                lines.extend(['',group])
                previous=group
            if extra.endswith('(s)'):
                lines.append(f'{extra} = {lhs} = {rhs}')
            else:
                lines.append(f'{lhs} = {rhs}'+('    '+extra if extra else ''))
        if self.params:
            lines.extend(['','Parameters in SI units'])
            lines.extend(f'{k} = {v:.15g}' for k,v in sorted(self.params.items()))
        return '\n'.join(lines+['']+self.notes)


def dc_sheet(d,r):
    """Evaluate the same hand balances as the companion using solved DC quantities.

    Coupled balances are presented at their simultaneous solution. Numbers next
    to an equation are independently evaluated from its right-hand side.
    """
    m,p,v=r.model,d['parts'],r.values
    fly=isinstance(m,pcm.Flyback)
    boost=isinstance(m,pcm.Boost)
    bridge=isinstance(m,pcm.PushPull)
    clamp=isinstance(m,pcm.ActiveClamp)
    fwd=isinstance(m,pcm.Forward)
    ideal=isinstance(m,pcm.Buck)
    post='lf' in p
    sheet=Sheet('DC equations   ·   '+design.descriptor(d)+'   ·   '+r.mode,
                'Pocketbook chapters '+design.chapter(d)+('.' if m.ccm else ' and 26.')+
                ' Coupled equations are evaluated at the solved operating point.')
    if post:
        sheet.notes.append('V1 is the first capacitor voltage. Vo is the voltage downstream of the post-filter.')
    if d['top']=='bb':
        sheet.notes.append('Vo denotes the magnitude of the negative output.')
    if d['top']=='buck' and p['d1']['type']!='Diode' and p['d1']['dead']:
        sheet.notes.append('Synchronous buck gating is complementary. The model omits diode conduction during dead time.')
    if d['top'] in design.INDIRECT and p['d1']['type']!='Diode':
        sheet.notes.append('The rectifier is modeled as a one-way channel. Its gate timing is omitted.')
    vals=dict(Vo=v['VL'], V1=v['Vo'], Vg=v['Vg'], Io=v['Io'], Po=v['Po'], R=v['R'],
              Fs=m.Fs, Ts=m.Ts, D=m.D, N=d['phases'], Ipk=m.Ipk, Iv=v['Iv'],
              dIL=v['dIL'], Ri=m.Ri, td=m.td, tf=getattr(m,'tf',0.),
              Se=m.Se, tb=m.tb, Sn=m.Sn, Sf=m.Sf, Vc=v['Vc'])
    for k in ('n','Lm','Llk','L','RL','Ron','Rpri','Rsec','Rc','VF','rF','Voff','Von',
              'tc','tc2','De','Ds','Vdt','Sm','tsr','tdz','Vcl','Lr','TL','Rp','Ip','IL',
              'Im','Imv','Imp','Dcl','Dph','Vor','Vonp','Lt','Roff','Vsd','dIm','Rcl','nr'):
        value=getattr(m,k,None)
        if isinstance(value,(float,int)) and isfinite(value):
            vals[k]=value
    stage='V1' if post else 'Vo'
    rows=sheet.rows
    labels=set()
    referenced=set()
    def add(k,expr,units=''):
        tree_rhs=tree(expr)
        value=float(compute(tree_rhs,vals))
        if not isfinite(value):
            raise ValueError('Undefined DC balance for '+k)
        referenced.update(node.id for node in ast.walk(tree_rhs) if isinstance(node,ast.Name))
        labels.add(k)
        vals.setdefault(k,value)
        rows.append((group,k,expr,f'{value:.7g}'+(' '+units if units else '')))
    group='Load and DC operating point'
    if p['load']['type']=='Constant power':
        add('Io','Po/Vo','A')
    else:
        add('Po','Vo*Io','W')
    add('R','Vo/Io','Ω')
    add('Ts','1/Fs','s')
    if 'lg' in p and 'iin_avg' in v:
        vals.update(Vs=p['vg']['v'],Rg=p['lg']['dcr']*1e-3,Iin=v['iin_avg'])
        add('Vg','Vs-Rg*Iin','V')
    if post:
        vals['Rf']=p['lf']['dcr']*1e-3
        if 'parallel' in p:
            vals['Rp']=p['parallel']['ohm']
            add('Re','Rf/(1+Rf/Rp)','Ω')
        add('V1','Vo+Io*'+('Re' if 'parallel' in p else 'Rf'),'V')
    group='Volt-second balance and current'
    if r.exact is not None and boost:
        # The stored CCM slopes are stale once the DCM event solution takes over.
        # Avoid reconstructing this orbit from a CCM expression.
        vals.update(ttrip=v['trip'],tfall=m.Ds*m.Ts)
        add('D','(ttrip+td)/Ts')
        add('Ds','tfall/Ts')
        add('Idle','1-D-Ds')
        add('dIL','Ipk-Iv','A')
        sheet.notes.append('The event solver obtains the periodic state, comparator trip and diode turn-off. '
                           'The CCM volt-second law does not determine duty in this mode.')
        sheet.params.update(IL=m.IL,Vc=m.Vc)
    elif fly:
        vals.update(Rp=m.Rpri)
        if m.ccm:
            vals['Im']=m.n*m.IL
            add('Is','Im/n','A')
        else:
            add('Is','Ipk/(2*n)','A')
        add('Vor','(Vo+VF+(rF+Rsec)*Is+Rc*(Is-Io))/n','V')
        add('Vonp','(Vg-Rp*'+('Im' if m.ccm else 'Ipk/2')+')*Lm/(Lm+Llk)','V')
        if m.ccm:
            add('De','Vor/(Vonp+Vor)')
            add('D','De+tc2/Ts')
            add('Ds','1-De')
            add('Im','(n*Io+(Ipk*tc+Iv*tc2)/(2*Ts))/Ds','A')
            add('dIL','Vor*Ds*Ts/Lm','A')
            add('Ipk','Im+dIL/2','A')
            add('Iv','Im-dIL/2','A')
            add('tc2','Llk*Iv/(Vg+Vor)','s')
        else:
            add('D','Lm*Ipk/(Vonp*Ts)')
            add('Ds','Lm*Ipk/(Vor*Ts)')
            add('Idle','1-D-Ds')
            add('Ipk','2*n*Io/(Ds-tc/Ts)','A')
        if m.Llk:
            group='Leakage commutation and clamp'
            if m.kind=='two':
                add('Vcl','Vg','V')
                add('Pret','Vcl*Ipk*tc/(2*Ts)','W')
            else:
                add('Vcl','(Vor+(Vor**2+2*Rcl*Llk*Ipk**2/Ts)**0.5)/2','V')
                add('Pcl','Vcl**2/Rcl','W')
            add('tc','Llk*Ipk/(Vcl-Vor)','s')
        sheet.notes.append('Im and the ripple dIL refer to the magnetizing current on the primary. n = Ns/Np.')
    elif boost:
        add('Von','Vg-(RL+Ron)*IL','V')
        add('Voff','Vo+Rc*D*IL+VF+(rF+RL)*IL'+('-Vg' if m.cg else ''),'V')
        add('D','Voff/(Von+Voff)')
        add('IL','Io/(1-D)','A')
        add('dIL','Von*D*Ts/L','A')
        add('Ipk','IL+dIL/2','A')
        add('Iv','IL-dIL/2','A')
    else:
        N=m.N if bridge else d['phases']
        vals['N']=N
        add('IL','Io/N' if N>1 else 'Io','A')
        if ideal:
            add('Von','Vg-'+stage,'V')
            add('Voff',stage,'V')
        elif not m.ccm:
            vals.update(Vup=m.von,Vdown=m.voff)
            add('Von','Vup*L/Lt','V')
            add('Voff','Vdown','V')
            sheet.notes.append('Vup and Vdown include conduction and capacitor ESR drops at half the peak current.')
        elif d['top']=='buck':
            vals.update(rF2=m.rF2,VF2=m.VF2)
            add('Von','Vg-'+stage+'-(Ron+RL)*IL','V')
            add('Voff',stage+('' if m.sr else '+VF2')+'+(rF2+RL)*IL','V')
        elif bridge:
            vals.update(VF=0. if m.sr else m.VF)
            add('Ls','Llk+n**2*Lr','H')
            add('Vp','n*Vg*Lm/(Lm+Lr)','V')
            if m.doubler:
                add('Von','(Vp-VF-rF*Io-(n**2*Rpri+Rsec+RL)*IL-'+stage+')*L/(L+Ls)','V')
                add('Voff',stage+'+VF+RL*IL+rF*Io/(2-De)','V')
            else:
                add('Von','(Vp-VF-Ron*Io-'+stage+')*L/(L+Ls)','V')
                add('Voff','('+stage+'+VF+Roff*Io)*L/(L+'+('Llk/2' if m.both else 'Ls')+')','V')
        else:
            vals.update(VF1=m.VF[0] if clamp else m.VF1,VF2=m.VF[1] if clamp else m.VF2,
                        rF2=m.rF[1] if clamp else m.rF2)
            add('Von','(n*Vg-VF1-(Ron+RL)*IL-'+stage+')*L/(L+Llk)','V')
            add('Voff',stage+'+VF2+(rF2+RL)*IL','V')
        if not m.ccm:
            add('D','L*Ipk/(Von*Ts)')
            add('Ds','L*Ipk/(Voff*Ts)')
            add('Idle','1-D-Ds')
            add('Ipk','2*IL/(D+Ds)','A')
        else:
            if ideal:
                add('D',stage+'/Vg')
                add('dIL','Von*D*Ts/L','A')
            elif d['top']=='buck':
                add('D','Voff/(Von+Voff)')
                add('dIL','Von*D*Ts/L','A')
            else:
                duty='(Voff+Vdt)/(Von+Voff)' if m.Vdt else 'Voff/(Von+Voff)'
                if bridge:
                    add('TL','N*Ts','s')
                    add('Dph',duty)
                    add('De','N*Dph')
                else:
                    add('De',duty)
                rev=m.rev and not getattr(m,'shifted',False)
                add('D','De+(tc-tsr)/Ts' if rev and m.tsr else 'De+tc/Ts')
                add('dIL','Von*De*Ts/L','A')
                if m.sr and m.Vdt:
                    sheet.notes.append('Vdt is the average reverse-conduction correction in the synchronous handover model. '
                                       'tc is the commutation interval.')
            add('Ipk','IL+dIL/2','A')
            add('Iv','IL-dIL/2','A')
        if d['top'] in design.ISOLATED:
            group='Transformer and reset'
            if clamp:
                add('Dcl','1-D-tdz/Ts' if m.tdz else '1-D')
                add('Vcl','(Vg-Rpri*n*Io)*D/Dcl','V')
                add('Imv','-Vg*D*Ts/(2*Lm)-Llk*Ipk**2*Fs/(2*Vg*D)','A')
                add('Imp','Imv+Vg*D*Ts/Lm','A')
                add('Ip','n*Ipk+Imp','A')
            elif bridge:
                vals['phi']=m.phi
                add('dIm','(Vg-Rpri*n*IL)*(De*Ts+phi*tc)/(Lm+Lr)','A')
                add('Ip','n*Ipk+dIm/2','A')
                add('Vsw','Vg' if d['top']=='bridge' else '2*Vg','V')
                add('Vrr','n*Vg' if m.doubler else '2*n*Vg','V')
            else:
                add('Im','Vg*D*Ts/Lm','A')
                add('Ip','n*Ipk+Im','A')
                add('Dreset','1/2' if m.kind=='two' else '1/(1+nr)')
    group='Peak-current comparator'
    if not (r.exact is not None and boost):
        if fly:
            add('Sn','Ri*Vonp/Lm','V/s')
            add('Sf','Ri*Vor/Lm','V/s')
        else:
            turns='n*' if d['top'] in design.ISOLATED else ''
            add('Sn',turns+'Ri*Von/L','V/s')
            add('Sf',turns+'Ri*Voff/L','V/s')
        if d['top'] in design.ISOLATED and not fly:
            add('Sm','Ri*Vg/(Lm+Lr)' if bridge else 'Ri*Vg/Lm','V/s')
    start=''
    if clamp and m.tdz:
        start='+tdz'
    elif bridge and not m.shifted:
        vals['tstart']=m.ton
        start='+tstart'
    elif fwd and m.sr and m.tsr:
        start='+tsr'
    pulse='D*Ts-td' if m.td else 'D*Ts'
    add('ttrip',pulse+start,'s')
    add('Dcmd','ttrip/Ts')
    arm=start
    if bridge and m.shifted:
        vals['tarm']=m.ton
        arm='+tarm'
    add('tmargin','ttrip-tb'+('-'+arm[1:] if arm else ''),'s')
    if not (r.exact is not None and boost):
        iso=d['top'] in design.ISOLATED and not fly
        sense='Ri*Ip' if iso else 'Ri*Ipk'
        if m.td or vals['tf']:
            lag='(td+tf)' if m.td and vals['tf'] else ('tf' if vals['tf'] else 'td')
            sense+=('-(Sn+Sm)*' if iso else '-Sn*')+lag
        ramp='('+pulse+')' if fwd and start else 'ttrip'
        add('Vc',sense+'+Se*'+ramp,'V')
        if fwd and start:
            sheet.notes.append('The forward hand model references the ramp to primary turn-on. ttrip is measured from the clock.')
        if clamp:
            sheet.notes.append('Vc is estimated from the primary peak and the sum of the two rising slopes.')
    if d['top']=='buck' and m.ccm:
        add('Dp','1-D')
        add('mc','1+Se/Sn')
        if abs(m.mcDp-.5)>1e-12:
            vals['pi']=pi
            add('Qp','1/(pi*(mc*Dp-1/2))')
        if abs(m.mcDp-.5+(vals['td']+vals['tf'])/m.Ts)>1e-12:
            group='Current source at DC   ·   per phase'
            dt=('+td' if m.td else '')+('+tf' if vals['tf'] else '')
            add('Rx','L/(Ts*(mc*Dp-1/2)'+dt+')','Ω')
            add('gx','(D*Ts*(mc*Dp-1+D/2)'+dt+')/L','A/V')
    sheet.params.update({k:vals[k] for k in referenced-labels})
    return sheet


def _zero_timing(b):
    """Remove vanishing time terms only in book notation, retaining the full graph."""
    zero={name for name in ('td','tf','tdz','tsr') if b.params.get(name)==0}
    if not zero:
        return b
    class Reduce(ast.NodeTransformer):
        def visit_Name(self,node):
            return ast.Constant(0) if node.id in zero else node

        def visit_UnaryOp(self,node):
            node=self.generic_visit(node)
            return node.operand if self.iszero(node.operand) else node

        @staticmethod
        def iszero(node):
            return isinstance(node,ast.Constant) and node.value==0

        def visit_BinOp(self,node):
            node=self.generic_visit(node)
            left,right=node.left,node.right
            if isinstance(node.op,(ast.Sub,ast.Add)) and self.iszero(right):
                return left
            if isinstance(node.op,ast.Add) and self.iszero(left):
                return right
            if isinstance(node.op,ast.Mult):
                if self.iszero(left) or self.iszero(right):
                    return ast.Constant(0)
                if isinstance(left,ast.Constant) and left.value==1:
                    return right
                if isinstance(right,ast.Constant) and right.value==1:
                    return left
            if isinstance(node.op,ast.Div) and self.iszero(left):
                return ast.Constant(0)
            return node

        def visit_Call(self,node):
            node=self.generic_visit(node)
            if node.func.id in ('exp','E') and self.iszero(node.args[0]):
                return ast.Constant(1)
            return node

    for key in b.order:
        rhs=tree(b.formulas[key])
        if any(isinstance(n,ast.Name) and n.id in zero for n in ast.walk(rhs)):
            result=Reduce().visit(deepcopy(rhs))
            b.formulas[key]=ast.unparse(result)
            if Reduce.iszero(result):
                zero.add(key)
    return b.resolve()


def book_transfer(d,r,t):
    """The book form can omit timing factors that evaluate to unity."""
    return _factored(d,r,_zero_timing(deepcopy(t)) if t.method!='exact' else t)


def _factored(d,r,t):
    """Rewrite a *selected* transfer in the book's notation.

    This graph is executable for regression tests. Reciprocal impedances can
    diverge at isolated points. Plotting uses the non-divided form in symbolic.
    """
    ch=t.channel
    if t.method=='exact' or ch in ('Hs','Zs'):
        return t
    b=t
    m=r.model
    f=b.formulas
    def put(key,expr,section):
        f[key]=expr
        b.groups[key]=section
    post='lf' in d['parts']
    ccmbuck=m.ccm and isinstance(m,(pcm.Buck,pcm.Forward))
    basic=ccmbuck and d['top']=='buck'
    N=d['phases']
    net='Output network   ·   '+('§16.3' if post else 'Chapter 1')
    if post:
        put('Z11','J/(Y1*J+Y2)',net)
        put('Z21','1/(Y1*J+Y2)',net)
        put('Z22','(1+Y1*Zf)/(Y1*J+Y2)',net)
    else:
        if 'C' in t.params and t.formulas['G']=='1/R':
            put('Z','R*(1+s*C*Rc)/(1+s*C*(R+Rc))',net)
        else:
            put('Z','1/Y1',net)
    if ch=='Ti':
        put('Ti','(L*H(s*Ts)/Ts-Z/2)/(M*(s*L+Z))','Duty injection   ·   Eq. 8.1')
        return b.resolve()
    z1='Z11' if post else 'Z'
    zx='Z21' if post and b.at=='load' else z1
    if ccmbuck:
        # In the equivalent-buck reduction D is De and its ramp includes Sm.
        bb=m.buck() if isinstance(m,pcm.Forward) else m
        b.params.update(mc=bb.mc, D=bb.D)
        put('Dp','1-D','Current loop   ·   §7.3')
        loss='+eps' if t.params.get('eps',0) else ''
        put('Fh','1/(He+s*Ts*mc*Dp'+loss+')','Current loop   ·   §7.3')
        put('He','H(s*Ts)','Current loop   ·   §7.3')
        correction='+theta' if m.td or getattr(m,'tf',0.) else ''
        br='1/2' if t.method=='pocket' else 'br'
        bf='D*(1-D/2)' if t.method=='pocket' else 'bf'
        put('Rx','L/(Ts*(mc*Dp-'+br+correction+'))','Current-source resistance')
        put('gx','Ts*(D*mc*Dp-'+bf+correction+')/L','Input feedforward')
        den='(1+'+('N*' if N>1 else '')+z1+'*Fh/Rx)'
        num='B' if ch=='Gvc' else 'P'
        if basic:
            if ch=='Gvc':
                b.params['Ri']=m.Ri
                e='exp(-s*td)' if m.td else '1'
                mult='N*' if N>1 else ''
                num='('+mult+e+'/Ri)'
            else:
                num='(N*gx)' if N>1 else 'gx'
        if ch=='Zin':
            # Eq. 25.2, with the first-bank impedance and per-phase L.
            lossy=isinstance(m,pcm.Forward)
            applied='Vap' if lossy else 'Vg'
            path='(s*L+Re)' if lossy else 's*L'
            if N>1:
                path+='/N'
            put('Gi',num+'*Fh/((1+Tv)*'+den+')','Current per volt of line')
            put('Yin','-D*IL/'+applied+'+Gi*(D+IL*(%s+%s)/%s)'%(path,z1,applied),'Input admittance   ·   §25.2')
            return b.resolve()
        if ch=='Zo':
            if post and b.at=='load':
                expr='Z22-Z21**2*'+('N*' if N>1 else '')+'Fh/(Rx+'+('N*' if N>1 else '')+'Z11*Fh)'
            else:
                expr=('Z21' if post else 'Z')+'/'+den
        else:
            expr=num+'*('+zx+'*Fh/'+den+')'
        put(ch,expr,'Book form')
    elif isinstance(m,pcm.Boost) and m.ccm:
        put('Q','H(s*Ts)+s*Ts*M'+('+eps' if t.params.get('eps') else ''),'Current loop')
        num={'Gvc':('exp(-s*td)*' if m.td else '')+'Z*K/Ri',
             'Gvg':'Z*(K*gg+Q*ag*IL/Vap)','Zo':'Z*Q'}[ch]
        put(ch,'('+num+')/(Q*(1+Z*Gp)+Z*K/Roff)','Book form')
    else:
        # General current law A i = B vc + P vg - U v1, valid for the
        # current-doubler, clamp, flyback, and packet models alike.
        den='(A+'+z1+'*U)'
        if ch=='Zo':
            expr=('Z22-Z21**2*U/'+den if post and b.at=='load' else
                  ('Z21' if post else 'Z')+'*A/'+den)
        else:
            expr=zx+('*B' if ch=='Gvc' else '*P')+'/'+den
        put(ch,expr,'Book form')
    return b.resolve()


def book_sheet(d,r,t,detail):
    """Combine the executable expression with references and textbook approximations."""
    from frequency import RATIOS
    b=book_transfer(d,r,t)
    ch=t.channel
    f=b.formulas
    model={'pocket':'Pocket','refined':'Refined','exact':'Exact'}[t.method]
    header=RATIOS[ch]+'   ·   '+model
    att='v1Hat' if t.at=='first' and 'lf' in d['parts'] else 'voHat'
    line='vsHat' if t.method=='exact' and 'lg' in d['parts'] else 'vgHat'
    lhs={'Gvc':att+'/vcHat','Gvg':att+'/'+line,'Zo':att+'/ioHat','Zin':'vsHat/isrcHat' if 'lg' in d['parts'] else 'vgHat/iinHat',
         'Ti':'Ti(s)','Hs':'vgHat/vsHat','Zs':'Zs(s)'}[ch]
    sheet=Sheet(header,detail,params=dict(b.params))
    m=r.model
    if t.method=='exact':
        reference='Periodic event solution'
    elif ch=='Zin':
        reference='Input admittance   ·   §25.2'
    elif ch in ('Hs','Zs'):
        reference='Source filter   ·   Chapter 25'
    elif not m.ccm:
        reference='Discontinuous conduction   ·   '+('Chapter 24' if d['top']=='fly' else 'Chapter 26')
    elif d['top']=='buck':
        ref={'Gvc':'8.5','Gvg':'8.8','Zo':'8.9','Ti':'8.1'}[ch]
        reference='Eq. '+ref
        if 'lf' in d['parts']:
            reference+='   ·   Eqs. 16.10–11'
        if d['phases']>1:
            reference+='   ·   §17.4'
        if t.method=='refined':
            reference+='   ·   Chapter 13'
        if m.td or getattr(m,'tf',0):
            reference+='   ·   Chapter 15'
        if isinstance(m,pcm.Forward):
            reference+='   ·   Chapter 18 losses'
    else:
        reference='Pocketbook   ·   Chapter '+design.chapter(d)
    sheet.add(reference,lhs,f[ch],ch+'(s)' if lhs!=ch+'(s)' else '')
    if t.method=='exact':
        sheet.notes.extend(t.notes)
        sheet.add('Periodic orbit','p0','(I-P)**(-1)*q')
        sheet.add('Periodic orbit','W','(Qo*p0+wo)/T')
        return sheet
    if 'Fh' in f:
        if d['top']=='buck':
            sheet.notes.append('Fh includes the sampled current response. Rx and gx refer to one phase.'+
                               (' The loss term ε comes from the equivalent buck.' if b.params.get('eps') else ''))
        # Show the textbook factorization explicitly, plus its sampled H_e.
        if d['top']=='buck' and ch=='Gvg' and not m.td:
            sheet.add('Relation to the control response   ·   Eq. 8.8','Gvg(s)','gx*Ri*Gvc(s)')
            sheet.params['Ri']=m.Ri
        if d['top']=='buck' and d['phases']==1 and 'lf' not in d['parts'] and ch=='Gvc':
            group='Pole and zero approximation   ·   Eqs. 8.6–7'
            if t.method=='pocket' and 'C' in b.params and d['parts']['load']['type']=='Resistive':
                sheet.add(group,'Gapprox','Kdc*Fp*Fpair'+('*exp(-s*td)' if m.td else ''))
                sheet.add(group,'Kdc','Req/(Ri*(1+eps))' if b.params.get('eps') else 'Req/Ri')
                sheet.add(group,'Req','1/(1/R+1/(Rx*(1+eps)))' if b.params.get('eps') else '1/(1/R+1/Rx)')
                sheet.add(group,'Fp','(1+s*C*Rc)/(1+s/wp)')
                sheet.add(group,'wp','1/(C*(Rc+Req))')
                if b.params.get('eps'):
                    sheet.add(group,'Fpair','(1+eps)/(1+eps+s*Ts*(mc*Dp-1/2)+(s/wn)**2)')
                else:
                    sheet.add(group,'Fpair','1/(1+s/(wn*Qp)+(s/wn)**2)')
                    sheet.add(group,'Qp','1/(pi*(mc*Dp-1/2))')
                sheet.add(group,'wn','pi/Ts')
                sheet.notes.append('The factored approximation separates the output pole and ESR zero from the sampling pair. '
                                   'The plot uses the complete response above with the exponential He.')
        if d['top']=='forward' and isinstance(m,pcm.Forward):
            sheet.notes.append('For the Chapter 18 equivalent buck, D is the effective duty. Its equivalent ramp includes magnetizing current when present.')
    if ch not in ('Hs','Zs','Ti','Zin') and d['parts']['load']['type']!='Resistive':
        sheet.notes.append('If an intermediate impedance diverges, take the continuous limit using Full equations.')
    order=['Yin','Gi','Fh','He','Dp','Rx','gx','Z','Z11','Z21','Z22','Q','K','A','B','P','U']
    remaining=[k for k in reversed(tuple(f)) if k not in order and k!=ch]
    for k in [x for x in order if x in f]+remaining:
        group=b.groups[k]
        sheet.add(group,k,f[k])
    for left,right,limit in b.functions.values():
        sheet.add('Sampling and delay functions',left,right,limit)
    for note in t.notes:
        if (note.startswith('Stage law') and 'A' not in b.formulas or
                note.startswith(('M is','D and M')) and 'M' not in b.params):
            continue
        if note.startswith('Gi, Gv1'):
            note='Gi is the total inductor current per volt at the converter input. IL is the total DC current. Tv = 0 with the voltage loop open.'
        sheet.notes.append(note)
    return sheet
