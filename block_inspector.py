"""Resizable, nonmodal view of a single block and the selected fidelity."""
import tkinter as tk
from tkinter import font
from ui import (box, txt, ft, button, separator, combo, clear, Pane, scroll,
                WASH, PAPER, TEAL, INK, SUB, MINT, LINE, WARN)
from block_models import MODELS, TIMED, block_page
from math_view import Typesetter
from equation_models import simplifications, simplified


def _paragraph(parent, text, color=SUB, size=15, pad=(8,8)):
    line=txt(parent,text,size,color,wraplength=470)
    line.pack(fill='x',pady=pad)
    line.bind('<Configure>',lambda e:line.configure(wraplength=max(100,e.width-2)))
    return line


def _sketch(parent,spec):
    """Local signal diagram. Coordinates adapt to the user's window width."""
    kind,*parts=spec
    height=128 if kind in ('balance','split','shunt','network') else 90
    c=tk.Canvas(parent,width=1,height=height,bg=WASH,bd=0,highlightthickness=0)
    c.pack(fill='x',pady=(0,6))
    def draw(event):
        c.delete('all')
        width=event.width
        if width<320:
            return
        w=min(width-26,810)
        left=(width-w)/2
        def x(u):
            return left+w*u
        def label(u,v,s,col=INK,size=16):
            c.create_text(x(u),v,text=s,fill=col,font=ft(size,True))
        def wire(*coords,arrow=True,col=INK):
            c.create_line(*[x(t) if i%2==0 else t for i,t in enumerate(coords)],
                          width=2,fill=col,arrow='last' if arrow else 'none',arrowshape=(9,10,4))
        def node(u,v):
            c.create_oval(x(u)-3,v-3,x(u)+3,v+3,fill=INK,outline=INK)
        def gain(a,b,y,s):
            c.create_rectangle(x(a),y-19,x(b),y+19,fill=PAPER,outline=TEAL,width=1.6)
            size=17
            while size>11 and font.Font(root=c,font=ft(size,True)).measure(s)>w*(b-a)-9:
                size-=1
            label((a+b)/2,y,s,TEAL,size)
        if kind=='balance':
            node_name,coef,stage=parts
            label(.08,35,'v̂x')
            label(.08,95,node_name)
            wire(.13,35,.42-15/w,35)
            wire(.13,95,.19,95)
            gain(.19,.34,95,coef)
            wire(.34,95,.42,95,.42,50)
            c.create_oval(x(.42)-15,20,x(.42)+15,50,outline=INK,width=2,fill=PAPER)
            label(.42,35,'Σ')
            label(.42-26/w,19,'+')
            label(.42+18/w,61,'−',WARN,20)
            wire(.42+15/w,35,.59,35)
            label(.52,17,'v̂net',SUB,13)
            gain(.59,.83,35,stage)
            wire(.83,35,.91,35)
            label(.95,35,'îL')
            label(.7,93,'Per inductor',SUB,14)
            return
        a,b,d,out=parts
        if kind=='split':
            label(.075,31,a)
            label(.075,97,'v̂₁')
            for y,title in ((31,b),(97,d)):
                wire(.14,y,.25,y)
                gain(.25,.6,y,title)
                wire(.6,y,.72,y,.72,64+(15 if y>64 else -15))
            c.create_oval(x(.72)-15,49,x(.72)+15,79,outline=INK,width=2,fill=PAPER)
            label(.72,64,'Σ')
            wire(.72+15/w,64,.86,64)
            label(.93,64,out)
            return
        if kind in ('shunt','network'):
            label(.075,35,a)
            if kind=='network':
                wire(.14,35,.24,35)
                gain(.24,.51,35,b)
                wire(.51,35,.87,35)
                branches=[(.68,d)]
            else:
                wire(.14,35,.27,35)
                wire(.27,35,.87,35)
                branches=[(.36,b),(.68,d)]
            for u,name in branches:
                node(u,35)
                wire(u,35,u,55,arrow=False)
                gain(u-.13,u+.13,74,name)
                wire(u,93,u,105,arrow=False)
                for i in range(3):
                    h=(10-3*i)/w
                    wire(u-h,105+i*4,u+h,105+i*4,arrow=False)
            label(.935,35,out)
            return
        label(.082,45,a)
        wire(.162,45,.226,45)
        gain(.226,.44,45,b)
        wire(.44,45,.55,45)
        gain(.55,.754,45,d)
        wire(.754,45,.846,45)
        label(.923,45,out)
    c.bind('<Configure>',draw)
    return c


class Inspector(tk.Toplevel):
    def __init__(self,parent,graph,key):
        super().__init__(parent)
        self.graph=graph
        self.key=key
        self.case='actual'
        self.method='exact' if graph.dc and graph.d['top'] in ('boost','bb') else 'pocket'
        self.name=graph.blocks[key][4]
        self.size=22
        self.typeset=Typesetter(self)
        self.variants={'actual':(graph,'')}
        self.page=None
        self.title(self.name+'  ·  Converter Studio')
        self.transient(parent.winfo_toplevel())
        self.configure(bg=PAPER)
        sw,sh=self.winfo_screenwidth(),self.winfo_screenheight()
        w,h=min(1070,sw-36),min(820,sh-100)
        self.geometry(f'{w}x{h}+{(sw-w)//2}+{max(10,(sh-h)//2-14)}')
        self.minsize(min(640,w),min(420,h))
        title=box(self,INK)
        title.pack(fill='x')
        button(title,'Close',self.destroy,'top',14,15,7).pack(side='right',padx=(4,20))
        self.copy_btn=button(title,'Copy equations',self.copy,'top',14,13,7)
        self.copy_btn.pack(side='right',padx=4)
        txt(title,self.name,22,PAPER,True).pack(fill='x',padx=22,pady=(11,2))
        txt(title,graph.heading,14,'#b7e6df').pack(fill='x',padx=22,pady=(0,13))
        row=box(self,PAPER)
        row.pack(fill='x',padx=16,pady=10)
        self.menu=box(row)
        self.menu.pack(side='left')
        for lab,change in (('A +',2),('A −',-2)):
            button(row,lab,lambda k=change:self.resize(k),size=14,padx=8,pady=6).pack(side='right',padx=3)
        choices=simplifications(graph.d)
        if key in TIMED and len(choices)>1:
            self.choices=combo(row,choices,'actual',self.variant,14)
            self.choices.pack(side='right',padx=7)
        separator(self)
        self.body=Pane(self,PAPER)
        self.body.pack(fill='both',expand=True)
        separator(self)
        self.line=txt(self,'',13,SUB)
        self.line.pack(fill='x',padx=18,pady=8)
        self.bind('<Escape>',self.close)
        self.bind('<Control-plus>',lambda e:self.resize(2))
        self.bind('<Control-equal>',lambda e:self.resize(2))
        self.bind('<Control-minus>',lambda e:self.resize(-2))
        self.bind('<Next>',lambda e:self.body.cv.yview_scroll(1,'pages'))
        self.bind('<Prior>',lambda e:self.body.cv.yview_scroll(-1,'pages'))
        for seq in ('<MouseWheel>','<Button-4>','<Button-5>'):
            self.bind(seq,scroll)
        self.show(self.method)
        self.focus_set()

    def close(self,event):
        self.destroy()
        return 'break'

    def resize(self,delta):
        self.size=max(18,min(34,self.size+delta))
        self.show(self.method,reset=False)
        return 'break'

    def copy(self):
        if self.page:
            self.clipboard_clear()
            self.clipboard_append(self.name+' · '+MODELS[self.method]+' · '+self.case+'\n'+
                                  self.line.cget('text')+'\n'+self.page.plain())
            self.copy_btn.configure(text='Copied')

    def variant(self,case):
        self.case=case
        self.show(self.method)

    def _active(self):
        if self.case not in self.variants:
            from control_diagram import Graph
            doc,r,note=simplified(self.graph.d,self.graph.r,self.case)
            par=self.graph.p
            if self.graph.opto:
                from loop_design import optocoupler
                par,_=optocoupler(doc,r,par)
            self.variants[self.case]=Graph(doc,r,par,'Comparison'),note
        return self.variants[self.case]

    def show(self,method,reset=True):
        self.method=method
        clear(self.menu)
        for k,label in MODELS.items():
            button(self.menu,label,lambda name=k:self.show(name),
                   'selected' if k==method else 'regular',14,10,7).pack(side='left',padx=2)
        self.page=None
        self.copy_btn.configure(text='Copy equations')
        old=self.body.cv.yview()[0]
        clear(self.body.body)
        panel=box(self.body.body,PAPER)
        panel.pack(fill='x',padx=20,pady=10)
        try:
            g,note=self._active()
            if self.key not in g.blocks:
                raise ValueError('The comparison changed conduction mode. This block is absent in '+g.r.mode+'.')
            self.page=page=block_page(g,self.key,method)
        except (ArithmeticError,RuntimeError,ValueError) as exc:
            self.line.configure(text='The saved design has not changed.')
            _paragraph(panel,'This comparison is unavailable. '+str(exc),WARN,17)
            self.body.cv.yview_moveto(0)
            return
        self.line.configure(text=f'{page.reference}     ·     {g.identity}     ·     {g.r.mode}     ·     {self.size} px')
        if note:
            _paragraph(panel,note,TEAL,14,(0,6))
        _paragraph(panel,page.status,WARN if page.unavailable else SUB,15,(0,12))
        _sketch(panel,page.sketch)
        for i,part in enumerate(page.sections):
            txt(panel,part.title,16,INK,True).pack(fill='x',pady=(12,8))
            for j,(lhs,rhs) in enumerate(part.equations):
                first=i==j==0
                self.typeset.line(panel,lhs,rhs,main=first,size=self.size+(4 if first else 0))
            if part.note:
                _paragraph(panel,part.note)
            if not i and page.values:
                self._values(panel,page.values[:6],'Operating point')
        if len(page.values)>6:
            self._values(panel,page.values[6:],'Additional parameters')
        self.body.refresh()
        self.body.cv.yview_moveto(0 if reset else old)

    def _values(self,panel,pairs,title):
        group=box(panel,WASH)
        group.pack(fill='x',pady=6)
        txt(group,title,13,SUB,True).pack(fill='x',padx=12,pady=(10,4))
        grid=box(group)
        grid.pack(fill='x',padx=12,pady=(0,8))
        for j in range(3):
            grid.columnconfigure(j,weight=1,uniform='val')
        for i,(symbol,value) in enumerate(pairs):
            cell=box(grid)
            cell.grid(row=i//3,column=i%3,sticky='ew',pady=3)
            txt(cell,symbol,14,SUB).pack(side='left',padx=(0,8))
            txt(cell,value,14,INK,True).pack(side='left')


def open_inspector(parent,graph,key):
    return Inspector(parent,graph,key)
