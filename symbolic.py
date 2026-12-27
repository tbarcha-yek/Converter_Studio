"""A small expression graph shared by the numerical and typeset transfer functions.

All equations are application constants. No project text is interpreted. Names are
bound to the solved operating point or to other symbolic equations, and only the
dependencies of the selected transfer function are traversed.
"""
import ast
import math
from functools import lru_cache
import operator
import numpy as np
import pcm_models as pcm

OPS = {ast.Add:operator.add, ast.Sub:operator.sub, ast.Mult:operator.mul,
       ast.Div:operator.truediv, ast.Pow:operator.pow}


def _br(x):
    x = np.asarray(x, dtype=complex)
    small = abs(x) < 1e-5
    safe = np.where(small, 1., x)
    return np.where(small, .5 - x/12, (1. - pcm._he(x))/safe)


def _bf(x, d):
    x = np.asarray(x, dtype=complex)
    small = abs(x) < 1e-5
    safe = np.where(small, 1., x)
    w = np.expm1(-safe*d)/np.expm1(-safe)
    return np.where(small, d*(1. - d/2.) - d*d*(3. - 2.*d)*x/12.,
                    (w - d*pcm._he(x))/safe)


FUNCTIONS = {'exp':np.exp, 'H':pcm._he, 'E':pcm._ex, 'F':pcm._ey, 'Br':_br, 'Bf':_bf}
# Separate definitions show the removable singularities. Use the stable limits
# above at and near DC, including the companion's low-frequency expansions.
DEFINITIONS = {
    'H': ('H(x)', 'x/(exp(x)-1)', 'H(0) = 1'),
    'E': ('E(x)', '(1-exp(-x))/x', 'E(0) = 1'),
    'F': ('F(x)', '(1-E(x))/x', 'F(0) = 1/2'),
    'Br': ('Br(x)', '(1-H(x))/x', 'Br(0) = 1/2'),
    'Bf': ('Bf(x,d)', '((1-exp(-d*x))/(1-exp(-x))-d*H(x))/x', 'Bf(0,d) = d(1 − d/2)'),
}


@lru_cache(maxsize=1024)
def tree(formula):
    return ast.parse(formula, mode='eval').body


def compute(t, values):
    if isinstance(t, ast.Name):
        return values[t.id]
    if isinstance(t, ast.Constant):
        return t.value
    if isinstance(t, ast.UnaryOp) and isinstance(t.op, ast.USub):
        return -compute(t.operand, values)
    if isinstance(t, ast.BinOp):
        return OPS[type(t.op)](compute(t.left, values), compute(t.right, values))
    if isinstance(t, ast.Call):
        return FUNCTIONS[t.func.id](*(compute(a, values) for a in t.args))
    raise ValueError('Invalid internal expression')


def identifiers(expr):
    return [n.id for n in ast.walk(tree(expr)) if isinstance(n,ast.Name)]


class Transfer:
    """Parametric Laplace expression, its definitions and SI operating-point values."""
    def __init__(self, channel, method, at):
        self.channel, self.method, self.at = channel, method, at
        self.formulas = {}
        self.params = {}
        self.notes = []
        self.groups = {}
        self.section = 'Stage'
        self.clamp = False

    def const(self, **params):
        for key,val in params.items():
            if key in self.formulas:
                raise ValueError('Duplicate definition '+key)
            self.params[key] = float(val)

    def put(self, key, expr):
        if key in self.params or key in self.formulas:
            raise ValueError('Duplicate definition '+key)
        self.formulas[key] = expr
        self.groups[key] = self.section

    def resolve(self):
        needed = []
        params, funcs = {}, {}
        def visit(key):
            if key in needed or key in ('s','x','d'):
                return
            if key in self.params:
                params[key] = self.params[key]
            elif key in self.formulas:
                for v in identifiers(self.formulas[key]):
                    visit(v)
                needed.append(key)
            elif key in FUNCTIONS:
                if key in DEFINITIONS and key not in funcs:
                    for v in identifiers(DEFINITIONS[key][1]):
                        visit(v)
                    funcs[key] = DEFINITIONS[key]
            else:
                raise ValueError('Undefined transfer-function symbol '+key)
        visit(self.channel)
        self.params, self.functions = params, funcs
        self.formulas = {k:v for k,v in self.formulas.items() if k in needed}
        self.order = needed
        return self

    def evaluate(self, s, **replace):
        """Compute the selected expression at complex s, optionally replacing symbols."""
        unknown = set(replace) - self.params.keys()
        if unknown:
            raise KeyError(next(iter(unknown)))
        s = np.asarray(s, dtype=complex)
        if self.clamp:
            s = np.where(s==0, 1e-9j, s)
        values = {**self.params,**replace,'s':s}
        with np.errstate(over='raise',divide='raise',invalid='raise'):
            for k in self.order:
                values[k] = compute(tree(self.formulas[k]),values)
        return np.broadcast_to(np.asarray(values[self.channel],complex),s.shape)

    def response(self, hz):
        return self.evaluate(2j*np.pi*np.asarray(hz,float))


    def principal(self):
        """Substitute stage terms into the headline transfer, preserving factors."""
        source=self.formulas[self.channel]
        if self.method=='exact' or self.channel not in ('Gvc','Gvg','Zo'):
            return source
        # Inline selected numerator and denominator factors. Keep the
        # larger dynamics in named subexpressions to avoid a wall of text.
        inline={'Delta'}
        if self.channel=='Gvc':
            inline.add('B')
            if 'wrz' in self.params:
                inline.add('K')
        if self.channel=='Gvg' and len(self.formulas['P'])<27:
            inline.add('P')
        if 'xT' in self.formulas and 'J' not in self.formulas:
            inline.add('A')
        if 'Yt' in self.formulas:
            inline.add('Yt')
        graph=self.formulas
        class Expand(ast.NodeTransformer):
            def visit_Name(self,node):
                if node.id in inline:
                    return self.visit(ast.parse(graph[node.id],mode='eval').body)
                return node
        expr=Expand().visit(ast.parse(source,mode='eval').body)
        # (x/y)/w and ((x/y)z)/w read better as a single fraction.
        if isinstance(expr,ast.BinOp) and isinstance(expr.op,ast.Div):
            n=expr.left
            multi=isinstance(n,ast.BinOp) and isinstance(n.op,ast.Mult)
            frac=n.left if multi else n
            if isinstance(frac,ast.BinOp) and isinstance(frac.op,ast.Div):
                expr.left=ast.BinOp(frac.left,ast.Mult(),n.right) if multi else frac.left
                expr.right=ast.BinOp(frac.right,ast.Mult(),expr.right)
        return ast.unparse(expr)

    def text(self):
        rows = [self.channel+'(s) = '+self.principal()]
        rows += [k+' = '+v for k,v in self.formulas.items() if k!=self.channel]
        rows += [a+' = '+b+'   ['+limit+']' for a,b,limit in self.functions.values()]
        rows += ['', 'Operating point in SI units']
        rows.extend(f'{k} = {v:.16g}' for k,v in sorted(self.params.items()))
        return '\n'.join(rows+['']+self.notes)


def _bank(t, parts, keys, damper, suffix):
    """Keep each ESR branch explicit, including optional series RC damping."""
    branches = []
    for i,k in enumerate(keys):
        x = parts[k]
        branches.append((x['uf']*x['qty']*1e-6, x['esr']*1e-3/x['qty']))
    if damper in parts:
        x = parts[damper]
        branches.append((x['uf']*1e-6, x['ohm']))
    terms = []
    for i,(c,r) in enumerate(branches,1):
        sub = suffix+(str(i) if len(branches)>1 else '')
        cap,esr = 'C'+sub,'Rc'+sub
        t.const(**{cap:c,esr:r})
        y = f's*{cap}/(1+s*{cap}*{esr})'
        if len(branches)>2:
            label = 'Yc'+sub
            t.put(label,y)
            y = label
        terms.append(y)
    return '+'.join(terms)


def _output(t, d, r):
    """Reduce both capacitor banks without assuming finite load impedance at DC.

    A i = B vc + P vg - U v1.  At the load, J vo = v1 + Zf io, where
    io is *injected* into the node. Multiplying out avoids pole cancellation.
    """
    import design
    p = d['parts']
    t.section = 'Output network'
    t.const(R=r.values['R'])
    slope = {'Resistive':'1/R','Constant power':'-1/R','Constant current':'0'}[p['load']['type']]
    t.put('G',slope)
    if slope!='1/R':
        t.notes.append('G is the incremental load conductance about the chosen DC operating point.')
    y1 = _bank(t,p,design.bank(d,False),'rc1','')
    if 'lf' in p:
        y2 = _bank(t,p,design.bank(d,True),'rc2','f')
        t.const(Lf=p['lf']['uh']*1e-6, Rf=p['lf']['dcr']*1e-3)
        if 'parallel' in p:
            t.const(Rp=p['parallel']['ohm'])
            t.put('Zf','(Rf+s*Lf)/(1+(Rf+s*Lf)/Rp)')
        else:
            t.put('Zf','Rf+s*Lf')
        t.put('Y1', y1)
        t.put('Y2', 'G+'+y2)
        t.put('J', '1+Zf*Y2')
        t.put('Yt', 'A*Y1+U')
        t.put('Delta','Yt*J+A*Y2')
        numer = ('B*J','P*J','A') if t.at=='first' else ('B','P','A+Yt*Zf')
        if t.channel!='Zin':
            t.notes.append('The injected current enters the load node. The first-bank view changes only the measured voltage.')
    else:
        t.put('Y1', 'G+'+y1)
        t.put('Delta','A*Y1+U')
        numer = ('B','P','A')
    if t.channel=='Zin':
        _buck_input(t,d,r)
    elif t.channel=='Ti':
        t.put('Ti','(L*H(s*Ts)*Y1/Ts-1/2)/(M*(s*L*Y1+1))')
        t.notes.append('Duty injection in the ideal single-phase CCM buck, including the output-voltage return path. See Eq. 8.1.')
    else:
        num = dict(zip(('Gvc','Gvg','Zo'),numer))[t.channel]
        t.put(t.channel,'('+num+')/Delta')


def _buck_input(t,d,r):
    """Eq. 25.2 at the converter terminals, then refer it to the source.

    Use total current and per-phase L. Write the two contributions to
    ig = d * sum(iL) explicitly, without dividing by load admittance
    (a current sink is open at DC). Tv is zero in the plant workspace.
    The voltage-loop plot supplies the sensed return ratio at the cut.
    """
    m=r.model
    t.section='Buck input port · §25.2'
    t.const(Tv=0.,IL=r.values['Io'],Vg=m.Vg)
    t.put('Gline','P/(Delta*(1+Tv))')
    if 'lf' in d['parts']:
        t.put('Gv1','J*Gline')
        t.put('Gi','(Y1*J+Y2)*Gline')
    else:
        t.put('Gv1','Gline')
        t.put('Gi','Y1*Gline')
    if isinstance(m,pcm.Forward):
        # Chapter 18 unity-ratio buck. The slope difference multiplies d̂.
        # Ron is the high-side path, rF2 the rectifying path.
        t.const(Ron=m.Ron,Rw=m.rF2,RL=m.RL,VF=m.VF2)
        t.put('Re','RL+D*Ron+(1-D)*Rw')
        t.put('Vap','Vg+VF+(Rw-Ron)*IL/N')
        t.put('Gd','((s*L+Re)*Gi/N+Gv1-D)/Vap')
        t.notes.append('The duty perturbation includes inductor DCR and both conduction paths. Vap is the difference of the two inductor voltages.')
    else:
        t.put('Gd','(s*L*Gi/N+Gv1-D)/Vg')
    t.put('Yin','D*Gi+IL*Gd')
    t.notes.append('Gi, Gv1 and Gd are total inductor current, first-bank voltage and duty per volt at the converter input. IL is the total DC current. Tv = 0 with the voltage loop open.')
    t.notes.append('Eq. 25.2 averages the switch input current. Refined changes the feedforward gains only. For high-frequency pulse timing use Exact where available (§25.2).')
    if 'lg' in d['parts']:
        _source(t,d)
        t.notes.append('Yin is the converter admittance at the cut in Fig. 25.2. Zin is measured at the bus, ahead of Lg, with the input network connected.')
        t.put('Zin','Zg+1/(Yg+Yin)')
    else:
        t.put('Zin','1/Yin')


def _source(t,d):
    p = d['parts']
    t.section = 'Input filter'
    t.put('Yg',_bank(t,p,['cg'],'input_rc','g'))
    t.const(Lg=p['lg']['uh']*1e-6,Rg=p['lg']['dcr']*1e-3)
    t.put('Zg','Rg+s*Lg')
    t.put('Hs','1/(1+Zg*Yg)')
    t.put('Zs','Zg*Hs')
    if t.channel!='Zin':
        t.notes.append('Unloaded input network from Chapter 25. The voltage source is shorted for Zs.')


def _buck(t,b,m,d):
    forward = isinstance(m,pcm.Forward)
    nphase = d['phases']
    t.const(Ts=b.Ts, D=b.D, M=b.mcDp, L=b.L, N=nphase, Rs=b.Ri, td=m.td,
            tf=getattr(m,'tf',0.), eps=b.eps)
    a = t.put
    a('xT','s*Ts')
    a('u','(td+tf)/Ts' if forward else 'td/Ts')
    if t.method=='refined':
        a('br','Br(xT)')
        a('bf','Bf(xT,D)')
        a('theta','u*E(xT*u)')
        t.notes.append('Refined feedforward uses the full frequency dependence of the input and output paths.')
    else:
        a('br','1/2')
        a('bf','D*(1-D/2)')
        a('theta','u')
    a('A','H(xT)+xT*M+eps' if forward else 'H(xT)+xT*M')
    a('U','N*Ts*(M-br+theta)/L')
    a('gx','Ts*(D*M-bf+theta)/L')
    a('B','N*exp(-s*td)/Rs')
    if forward:
        t.const(n=m.n)
        if m.Lm:
            t.const(Ri=m.Ri,Lm=m.Lm,Dpwm=m.D)
            a('t1','Dpwm*Ts-td-tf')
            a('P','N*(n*gx-Ri*t1*E(s*t1)*exp(-s*(td+tf))/(Lm*Rs))')
        else:
            a('P','N*n*gx')
        t.notes.append('D and M use the equivalent buck of Chapter 18. The physical pulse duty is Dpwm when the magnetizing term is present.')
    else:
        a('P','N*gx')
    if nphase>1:
        t.notes.append('N matched phases share the same command. L and the sense gain are per phase. The passive load is shared.')


def _packets(t,m,d):
    n, tf, lm = m._light
    t.const(Ts=m.Ts, L=m.L,Lt=m.Lt,td=m.td,tf=tf,ton=m.ton,Ds=m.Ds,
            t1=m.t1, n=n,kpk=m.kpk,gvc=m.gvc,Rs=getattr(m,'Rs',m.Ri*n),N=d['phases'])
    a = t.put
    a('ts','Ds*Ts')
    a('Es','E(s*ts)')
    a('E1','t1*E(s*t1)')
    a('K','kpk*gvc*Es*exp(-s*(td+tf))')
    a('Yon','(ton**2*F(s*ton)+ts*ton*Es*E(s*ton))/(Ts*Lt)')
    a('Yoff','ts**2*F(s*ts)/(Ts*L)')
    a('Ytrip','K*Rs*E1/Lt')
    a('A','1')
    a('U','N*(Yon+Yoff-Ytrip)')
    a('B','N*kpk*gvc*Es*exp(-s*td)')
    if lm:
        t.const(Lm=lm,Ri=m.Ri)
        a('P','N*(n*(Yon-Ytrip)-K*Ri*E1/Lm)')
    else:
        a('P','N*n*(Yon-Ytrip)')
    t.notes.append('Chapter 26 models the rise, decay and idle interval as a packet of charge. No CCM sampling pair is inserted.')


def _bridge(t,m):
    t.const(Ts=m.Ts, TL=m.TL, mS=m.mS, mm=m.mm, gx=m.gx, gxc=m.gxc, n=m.n,
            De=m.De,td=m.td,Lm=m.Lm,eps=m.eps,N=m.N,Rs=m.Rs,Gx=m.inv_Rx)
    a = t.put
    a('A','H(s*TL)+s*TL*(mS-mm/(1+exp(s*Ts)))+eps')
    a('U','N*Gx')
    a('B','N*exp(-s*td)/Rs')
    a('P','N*(n*gx+gxc-(De*Ts/(1+exp(-s*Ts))-td)/(n*Lm))')
    t.notes.append('The clock period is Ts. TL is the period seen by one output inductor. The alternating flux term retains the transformer memory.')
    if m.Cb:
        t.notes.append('The analytical model omits the series blocking capacitor. Its slow mode requires the switching model.')


def _clamp(t,m):
    # Separate all terms proportional to Z from the companion's clamp law.
    # YM is multiplied by Ycl/Ycl to keep the zero-leakage limit well conditioned.
    t.clamp = True
    vk = m.Vsd if m.sr else m.VF[1]-m.VF[0]
    kc = 0. if m.rev else m.Llk/(m.n*m.Vg+vk)
    t.const(Ts=m.Ts,D=m.D,De=m.De,Dcl=m.Dcl,n=m.n,M=m.mcDp,L=m.L,
            td=m.td,tf=m.tf,Lm=m.Lm,Ccl=m.Ccl,Rcl=m.Rcl,Rpri=m.Rpri,Glk=1/m.Rlk,
            Vg=m.Vg,Vcl=m.Vcl,Llk=m.Llk,Ipk=m.Ipk,RLe=m.RLe,Rs=m.Rs,
            Ron=m.Ron,RL=m.RL,Rw=m.rF[1]+(m.Vsd*kc/m.Ts if m.sr else 0.),
            Kc=kc,Se=m.Se,Sd=m.Sd)
    a = t.put
    a('q','H(s*Ts)+s*Ts*M')
    a('u','(td+tf)/Ts')
    a('Gx','Ts*(M-1/2+u)/L')
    a('gx','Ts*(De*(M-1+De/2)+u)/L')
    a('eps','(Rw+RL)*(Gx-gx)+gx*(Ron+RL)+(Se-Sd)*Kc/Rs')
    a('gk','Llk*Ipk/(Ts*Vcl)')
    a('bz','gk*Ipk/(2*n*Vg*Dcl)')
    extra=''
    if m.Cd:
        t.const(Cd=m.Cd,Rd=m.Rd)
        extra='+s*Cd/(1+s*Cd*Rd)'
    a('Ycl','s*Ccl+Glk'+extra)
    a('k','Ts*Dcl*(M-Dcl/2)/Lm')
    a('W','(q*Ycl+k*Dcl)/(n**2*Dcl*((s*Lm+D*Rpri+Dcl*Rcl)*Ycl+Dcl**2))')
    if m.Llk:
        a('beta','gk+bz*(s*L+RLe)')
        a('Vb','s*L+RLe-n*Dcl**2*beta/Ycl')
        a('Vz','1-n*Dcl**2*bz/Ycl')
        a('A','q+eps+k*beta/(n*Ycl)+W*Vb')
        a('U','Gx+k*bz/(n*Ycl)+W*Vz')
        a('Pc','k*bz*De/Ycl+W*n*(De*Vz-D*Dcl)')
    else:
        a('A','q+eps+W*(s*L+RLe)')
        a('U','Gx+W')
        a('Pc','W*n*(De-D*Dcl)')
    a('P','n*gx+Ts*(D*(M-1+D/2)+u)/(n*Lm)+Pc')
    a('B','exp(-s*td)/Rs')
    t.notes.append('The clamp branch includes magnetizing current and leakage charge. Dcl excludes dead time. The DC value uses the low-frequency limit.')


def _indirect(t,m):
    fly = isinstance(m,pcm.Flyback)
    t.const(Ts=m.Ts,td=m.td,Ri=m.Ri,Gp=m.Gp)
    a = t.put
    if fly:
        t.const(n=m.n,acl=m.acl,avg=m.avg,tc=m.tc,H0=m.Hcl0,wcl=math.tau*m.fcl)
        a('Hcl','H0/(1+s/wcl)' if m.Hcl0 else '0')
        a('Ge','Gp-acl*Hcl/n**2')
        if not m.ccm:
            t.const(kpk=m.kpk,t1=m.t1,mc=m.mc,tf=m.tf,Lm=m.Lm,Llk=m.Llk,
                    rho=m.rho,Ds=m.Ds,gvc=m.gvc)
            a('K','kpk+tc*Hcl/(n*Ts)')
            a('Es','E(s*Ds*Ts)')
            a('phi','E(s*t1)')
            a('Lp','Lm+Llk')
            a('gi','(t1*phi*(1-1/mc)+td+tf/mc)/Lp')
            a('gt','rho*(t1*phi-tf)/(Lp*mc)')
            a('A','1')
            a('U','Ge')
            a('B','exp(-s*td)*K*gvc*((1+rho)*Es-rho)')
            a('P','exp(-s*td)*K*(gi*Es+gt*(1-Es))+avg')
            t.notes.append('DCM flyback uses the packet delay and width of Chapter 24. The CCM right-half-plane zero is absent.')
            return
    if not m.ccm:
        raise ValueError('Use Exact for this DCM operating point. Chapters 22–23 give the analytical plant in CCM only.')
    t.const(M=m.mcDp,eps=m.eps,Do=m.Do,IL=m.IL,Vap=m.Vap,Roff=m.Roff)
    a('A','H(s*Ts)+s*Ts*M+eps')
    if fly:
        t.const(L=m.L,kL=m.kL,gon=m.gon,De=m.De,a2=m.a2)
        a('K','Do+tc*Hcl/Ts-s*L*IL/Vap')
        a('B','exp(-s*td)*K/(n*Ri)')
        a('P','n*kL*(K*gon+A*De*IL/Vap)+A*(a2+avg)')
        a('U','A*Ge+K/Roff')
        t.notes.append('L and IL are referred to the secondary. The clamp pole modifies the current transfer in CCM.')
    else:
        t.const(wrz=m.wrz,gg=m.gg,ag=m.ag)
        a('K','Do*(1-s/wrz)')
        a('B','exp(-s*td)*K/Ri')
        a('P','K*gg+A*ag*IL/Vap')
        a('U','A*Gp+K/Roff')
        t.notes.append('The factor 1 − s/ωrz places the zero in the right half-plane for positive ωrz.')


def transfer(d, r, channel='Gvc', method='pocket', at='load'):
    """Build a bound, yet substitutable symbolic transfer for this edited design."""
    m = r.model
    if method not in ('pocket','refined') or at not in ('load','first'):
        raise ValueError('Unknown analytical model or output node.')
    if channel=='Zin' and (d['top']!='buck' or not m.ccm):
        raise ValueError('The averaged input-current law of §25.2 requires a CCM buck. Use Exact where available.')
    if method=='refined' and (not isinstance(m,(pcm.Buck,pcm.Forward)) or not m.ccm or channel not in ('Gvc','Gvg','Zo','Zin')):
        raise ValueError('Refined feedforward is defined for CCM buck and conventional forward stages.')
    t = Transfer(channel,method,at)
    if channel in ('Hs','Zs'):
        if 'lg' not in d['parts']:
            raise ValueError('This design has no input filter.')
        _source(t,d)
        return t.resolve()
    if channel not in ('Gvc','Gvg','Zo','Ti','Zin'):
        raise ValueError('This channel requires the event model.')
    if channel=='Ti' and not (type(m) is pcm.Buck and m.ccm and m.N==1 and m.Lf is None and m.td==0):
        raise ValueError('Equation 8.1 requires the ideal single-phase CCM buck without delay or a second filter.')
    if isinstance(m,(pcm.Buck,pcm.Forward)):
        if m.ccm:
            _buck(t,m.buck() if isinstance(m,pcm.Forward) else m,m,d)
        else:
            _packets(t,m,d)
    elif isinstance(m,pcm.ActiveClamp):
        _clamp(t,m)
    elif isinstance(m,pcm.PushPull):
        _bridge(t,m)
    else:
        _indirect(t,m)
    _output(t,d,r)
    if channel!='Ti':
        t.notes.append('Stage law in small-signal variables, A i = B vc + P vg − U v1. The stage supplies current i into the first capacitor bank.')
    if any(x.get('esl',0.) for x in d['parts'].values()):
        t.notes.append('Capacitor ESR is included. ESL is excluded.')
    if 'M' in t.params:
        t.notes.append('M is the normalized slope used in the sampling term, mc D′ for the ideal buck. H is the exact sampling gain.')

    if 'lg' in d['parts'] and channel!='Zin':
        t.notes.insert(0,'Stage response at the DC converter input. This expression excludes the source filter.')
    if d['top']=='bb':
        t.notes.insert(0,'Output uses the positive magnitude of the negative rail, as in Chapter 23.')
    return t.resolve()
