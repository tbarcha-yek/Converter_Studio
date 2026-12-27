"""Typeset the same expression trees evaluated by symbolic.Transfer."""
import ast
from dataclasses import dataclass
from tkinter import font
import platform

from ui import tk,box,txt,separator,ft,Pane,INK,TEAL,LINE,SUB,PAPER,WASH,MINT,MONO
from symbolic import tree, Transfer
from frequency import RATIOS, LABELS, UNITS

GREEK={'Delta':'Δ','eps':'ε','theta':'θ','rho':'ρ','phi':'φ','beta':'β','wrz':'ω','wcl':'ω'}
TEX={'Delta':r'\Delta','eps':r'\varepsilon','theta':r'\theta','rho':r'\rho',
     'phi':r'\phi','beta':r'\beta','wrz':r'\omega','wcl':r'\omega'}
for word,letter in [('pi','π'), ('omega','ω'), ('alpha','α'),('tau','τ'),('delta','δ'),('gamma','γ')]:
    GREEK[word]=letter
    TEX[word]='\\'+word
for name in ('wn','wp','wz','wpc','wI','wr','wf','ws'):
    GREEK[name]='ω'
    TEX[name]=r'\omega'
GREEK['Dp']='D′'
TEX['Dp']=r"D'"
GREEK['dIL']='ΔI'
GREEK['dIm']='ΔI'
TEX['dIL']=TEX['dIm']=r'\Delta I'
PRIOR={ast.Add:1,ast.Sub:1,ast.Mult:2,ast.Div:2,ast.Pow:4}
SIGNS={ast.Add:'+',ast.Sub:'−',ast.Mult:'·'}
SERIF='Cambria' if platform.system()=='Windows' else ('Times New Roman' if platform.system()=='Darwin' else 'DejaVu Serif')


def subs(k):
    if k in ('dIL','dIm'):
        return GREEK[k],k[2:]
    if k in GREEK:
        return GREEK[k],k[1:] if k.startswith('w') else ''
    if k in ('exp','Br','Bf'):
        return k,''
    return k[:1],k[1:]


def texvar(k):
    hat=k.endswith("Hat")
    if hat:
        k=k[:-3]
    base,idx=subs(k)
    name=TEX.get(k,base)
    if hat:
        name=r'\hat{'+(r'\imath' if name=='i' else name)+'}'
    return name+('_{'+idx+'}' if idx else '')


def latex(t,prec=0):
    if isinstance(t,ast.Name):
        return texvar(t.id)
    if isinstance(t,ast.Constant):
        return str(t.value)
    if isinstance(t,ast.UnaryOp):
        return '-'+latex(t.operand,3)
    if isinstance(t,ast.Call):
        name=t.func.id
        args=', '.join(latex(a) for a in t.args)
        if name=='exp':
            return 'e^{'+args+'}'
        return texvar(name)+r'\left('+args+r'\right)'
    op=type(t.op)
    if op is ast.Div:
        return r'\frac{'+latex(t.left)+'}{'+latex(t.right)+'}'
    if op is ast.Pow:
        return '{'+latex(t.left,5)+'}^{'+latex(t.right)+'}'
    sign={ast.Mult:r'\,',ast.Add:' + ',ast.Sub:' - '}[op]
    result=latex(t.left,PRIOR[op])+sign+latex(t.right,PRIOR[op]+int(op is ast.Sub))
    return r'\left('+result+r'\right)' if PRIOR[op]<prec else result


def equations(t):
    main=t.principal()
    yield 'Transfer function',t.channel+'(s)',main,''
    for key,expr in reversed(tuple(t.formulas.items())):
        if key!=t.channel:
            yield t.groups[key],key,expr,''
    for lhs,expr,limit in t.functions.values():
        yield 'Sampling and delay functions',lhs,expr,limit


def tex_document(t):
    lines=[r'\documentclass[11pt]{article}',r'\usepackage{amsmath}',r'\usepackage[margin=22mm]{geometry}',
           r'\allowdisplaybreaks',r'\begin{document}',r'\section*{Converter Studio '+LABELS[t.method]+' transfer function}',
           RATIOS[t.channel]+r'. Voltage loop open. $s=j 2\pi f$ with $f$ in Hz.',
           r'\begin{align*}']
    for group,lhs,expr,limit in equations(t):
        lines.append(latex(tree(lhs))+' &= '+latex(tree(expr))+
                     (r'\qquad \text{'+limit.replace('−','-')+'}' if limit else '')+r' \\')
    lines.append(r'\end{align*}')
    if t.params:
        lines.extend([r'\subsection*{Operating point in SI units}',r'\begin{align*}'])
        for name,value in sorted(t.params.items()):
            s=f'{value:.14g}'.split('e')
            number=s[0]+(r'\times 10^{'+str(int(s[1]))+'}' if len(s)>1 else '')
            lines.append(texvar(name)+' &= '+number+r' \\')
        lines.append(r'\end{align*}')
    lines.append(r'\subsection*{Model scope}')
    for note in t.notes:
        clean=note.translate(str.maketrans({'−':'-', '₀':'0', 'ₒ':'o', '′':"'",'ω':'omega ', 'µ':'micro ', 'π':'pi ', 'Δ':'Delta ', '–':'-'}))
        lines.append(clean.replace('_',r'\_').replace('%',r'\%').replace('&',r'\&')+r'\par')
    lines.extend([r'\end{document}',''])
    return '\n'.join(lines)


@dataclass
class Glyph:
    width:int
    up:int
    down:int
    # (x, y, text, font) or (x, y, None, line end x)
    marks:list

    def moved(self,x,y):
        return [(u+x,v+y,s,f if s else f+x) for u,v,s,f in self.marks]


def join(*parts,gap=1):
    x=0
    marks=[]
    for p in parts:
        marks.extend(p.moved(x,0))
        x+=p.width+gap
    return Glyph(x-gap,max(p.up for p in parts),max(p.down for p in parts),marks)


class Typesetter:
    def __init__(self,root):
        self.root=root
        self.fonts={}

    def token(self,text,size,italic=False):
        key=size,italic
        if key not in self.fonts:
            self.fonts[key]=font.Font(root=self.root,family=SERIF,size=-size,
                                      slant='italic' if italic else 'roman')
        f=self.fonts[key]
        h=f.metrics('linespace')//2+1
        return Glyph(f.measure(text)+int(italic)*2,h,h,[(0,0,text,f)])

    def variable(self,name,size):
        hat=name.endswith('Hat')
        main,idx=subs(name[:-3] if hat else name)
        if hat:
            main=('ı' if main=='i' else main)+'\u0302'
        base=self.token(main,size,main not in ('Δ','exp','Br','Bf'))
        if not idx:
            return base
        sub=self.token(idx,max(10,int(.71*size)))
        dy=int(.32*size)
        return Glyph(base.width+sub.width,base.up,max(base.down,sub.down+dy),
                     base.marks+sub.moved(base.width,dy))

    def parens(self,p,size):
        tall=min(2*size,max(size,int((p.up+p.down)*.85)))
        return join(self.token('(',tall),p,self.token(')',tall))

    def render(self,t,size=17,prec=0):
        if isinstance(t,ast.Name):
            return self.variable(t.id,size)
        if isinstance(t,ast.Constant):
            return self.token(str(t.value),size)
        if isinstance(t,ast.UnaryOp):
            return join(self.token('−',size),self.render(t.operand,size,3))
        if isinstance(t,ast.Call):
            args=[]
            for a in t.args:
                if args:
                    args.append(self.token(', ',size))
                args.append(self.render(a,size))
            return join(self.variable(t.func.id,size),self.parens(join(*args),size))
        op=type(t.op)
        if op is ast.Div:
            a,b=[self.render(v,max(size-1,13)) for v in (t.left,t.right)]
            w=max(a.width,b.width)+8
            return Glyph(w,a.up+a.down+3,b.up+b.down+3,
                         a.moved((w-a.width)//2,-a.down-2)+b.moved((w-b.width)//2,b.up+2)+[(0,0,None,w)])
        if op is ast.Pow:
            a=self.render(t.left,size,5)
            b=self.render(t.right,max(10,int(.7*size)))
            return Glyph(a.width+b.width,max(a.up,b.up+size//2),a.down,
                         a.marks+b.moved(a.width,-size//2))
        level=PRIOR[op]
        a=self.render(t.left,size,level)
        b=self.render(t.right,size,level+int(op is ast.Sub))
        result=join(a,self.token(SIGNS[op],size),b,gap=3 if op is not ast.Mult else 2)
        return self.parens(result,size) if level<prec else result

    def line(self,parent,lhs,expr,limit='',main=False,size=None):
        bg=MINT if main else PAPER
        f=box(parent,bg)
        f.pack(fill='x')
        size=size or (24 if main else 20)
        eq=join(self.render(tree(lhs),size),self.token('=',size),
                self.render(tree(expr),size),gap=10)
        if limit.endswith('(s)'):
            eq=join(self.render(tree(limit),size),self.token('=',size),eq,gap=10)
        elif limit:
            eq=join(eq,self.token('     '+limit,15))
        c=tk.Canvas(f,width=1,height=eq.up+eq.down+(30 if main else 18),
                    bg=bg,highlightthickness=0,bd=0)
        c.pack(fill='x')
        y=eq.up+(15 if main else 9)
        for u,v,text,fo in eq.moved(16,y):
            color=TEAL if main else INK
            if text:
                c.create_text(u,v,anchor='w',text=text,font=fo,fill=color)
            else:
                c.create_line(u,v,fo,v,fill=color,width=1.35)
        c.configure(scrollregion=(0,0,eq.width+40,eq.up+eq.down+30))
        from tkinter import ttk
        bar=ttk.Scrollbar(f,orient='horizontal',command=c.xview)
        c.configure(xscrollcommand=bar.set)
        def fit(e):
            if eq.width+35>e.width:
                if not bar.winfo_manager():
                    bar.pack(fill='x')
            else:
                c.xview_moveto(0)
                bar.pack_forget()
        c.bind('<Configure>',fit)
        separator(parent)


def event_equation(channel,at):
    """Display the linear periodic boundary condition used in event calculations."""
    t=Transfer(channel,'exact',at)
    t.section='Periodic state and output'
    t.put('p0','(I-P)**(-1)*q')
    t.put('W','(Qo*p0+wo)/T')
    t.put(channel,'1/W' if channel=='Zin' else 'W')
    t.notes=[
        'At a unit injection, propagate the demodulated state through a complete switching pattern. P and q give its final value P p₀ + q. Periodicity fixes p₀.',
        'The selected output integral is Qₒ p₀ + wₒ. It includes the changes in event timing. T is the pattern period. All four coefficients depend on s.',
        'For Zin the excitation is one volt at the source and W is the input current. Other channels read voltage at the selected node.',
        'This is the matrix form of the event solution. The companion computes the matrices at each frequency. There is no fixed rational polynomial for this model.']
    t.functions={}
    return t


def _tex_text(s):
    translate={'−':'-','₀':'0','ₒ':'o','′':"'",'ω':'omega ','µ':'micro ','π':'pi ','Δ':'Delta ',
               '–':'--','·':' - ','Ω':r'$\Omega$','²':'2','§':'Sec. ','×':r'$\times$',
               '’':"'",'ε':r'$\varepsilon$','α':'alpha','≥':r'$\ge$','≤':r'$\le$'}
    translate.update({c:'\\'+c for c in '_%#&{}$'})
    return ''.join(translate.get(c,c if ord(c)<128 else ' ') for c in s)


def sheets_tex(sheets):
    """Export each displayed model and its assumptions together in one document."""
    lines=[r'\documentclass[11pt]{article}',r'\usepackage{amsmath,graphicx}',
           r'\usepackage[margin=20mm]{geometry}',r'\newsavebox{\displayformula}',r'\allowdisplaybreaks',r'\begin{document}']
    for s in sheets:
        lines.append(r'\section*{'+_tex_text(s.title)+'}')
        lines.append(_tex_text(s.detail)+r'\par')
        group=''
        for g,lhs,rhs,limit in s.rows:
            if g!=group:
                group=g
                lines.append(r'\subsection*{'+_tex_text(group)+'}')
            formula=latex(tree(lhs))+' = '+latex(tree(rhs))
            if limit.endswith('(s)'):
                formula=latex(tree(limit))+' = '+formula
            elif limit:
                formula+=r'\qquad \text{'+_tex_text(limit)+'}'
            # Resize only the equations that exceed the page width.
            lines.extend([r'\par\medskip\noindent\sbox{\displayformula}{$\displaystyle '+formula+r'$}%',
                          r'\ifdim\wd\displayformula>\linewidth\resizebox{\linewidth}{!}{\usebox{\displayformula}}\else\usebox{\displayformula}\fi\par'])
        if s.params:
            lines.extend([r'\subsection*{Parameters in SI units}',r'\begin{align*}'])
            for name,value in sorted(s.params.items()):
                parts=f'{value:.14g}'.split('e')
                number=parts[0]+(r'\times 10^{'+str(int(parts[1]))+'}' if len(parts)>1 else '')
                lines.append(texvar(name)+' &= '+number+r' \\')
            lines.append(r'\end{align*}')
        for note in s.notes:
            lines.append(_tex_text(note)+r'\par')
    return '\n'.join(lines+[r'\end{document}',''])


class SheetView(Pane):
    """One vertical reading surface with independently scrollable long equations."""
    def __init__(self,parent,sheets,offset=0):
        super().__init__(parent,WASH,1380)
        self.sheets=sheets
        self.typesetter=Typesetter(self)
        for sheet in sheets:
            panel=box(self.body,PAPER)
            panel.pack(fill='x',padx=14,pady=(12,2))
            left=box(panel,PAPER)
            left.pack(side='left',fill='both',expand=True)
            if sheet.params or sheet.notes:
                right=box(panel,WASH)
                right.pack(side='right',fill='y',padx=(10,0))
                values=box(right,PAPER)
                values.pack(fill='both',expand=True,padx=(1,0))
                if sheet.params:
                    txt(values,'Parameters  ·  SI',14,INK,True).pack(anchor='w',padx=14,pady=(14,10))
                    separator(values)
                    for i,(key,val) in enumerate(sorted(sheet.params.items())):
                        row=box(values,PAPER if i%2==0 else '#f7fafb')
                        row.pack(fill='x')
                        txt(row,key,13,TEAL,True,width=7).pack(side='left',padx=(14,0),pady=5)
                        lab=txt(row,f'{val:.9g}',13,INK,width=17)
                        lab.configure(anchor='e',font=(MONO,-13))
                        lab.pack(side='right',padx=(3,12))
                for note in dict.fromkeys(sheet.notes):
                    txt(values,note,13,SUB,wraplength=223).pack(anchor='w',padx=12,pady=(12,3))
                txt(values,'',10).pack()
            head=box(left)
            head.pack(fill='x',padx=15,pady=(12,9))
            title=txt(head,sheet.title,16,INK,True,wraplength=535)
            title.pack(anchor='w')
            description=txt(head,sheet.detail,13,SUB,wraplength=535)
            description.pack(anchor='w',pady=(5,0))
            def wrap(event,a=title,b=description):
                for w in (a,b):
                    w.configure(wraplength=max(180,event.width-4))
            head.bind('<Configure>',wrap)
            group=None
            for ix,(g,lhs,expr,limit) in enumerate(sheet.rows):
                if g!=group:
                    hh=box(left,WASH)
                    hh.pack(fill='x')
                    txt(hh,g,13,SUB,True,wraplength=550).pack(anchor='w',padx=12,pady=(9,7))
                    group=g
                self.typesetter.line(left,lhs,expr,limit,ix==0,(24 if ix==0 else 20)+offset)


class MathView(SheetView):
    """Compatibility entry point for a single full transfer-function sheet."""
    def __init__(self,parent,t,detail):
        from equation_models import Sheet
        self.t=t
        result=Sheet(RATIOS[t.channel]+'   ·   '+UNITS[t.channel],detail,
                     list(equations(t)),dict(t.params),list(t.notes))
        super().__init__(parent,[result])
