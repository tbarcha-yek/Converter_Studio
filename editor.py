"""Schematic view, topology-aware additions and component property editor."""
import re
from tkinter import messagebox
from ui import (tk,ttk,box,txt,button,combo,clear,Pane,separator,ft,FONT,
                TEAL,MINT,SUB,LINE,INK,PAPER,WASH,WARN)
import design as m
from schematic import render,num

DEFAULT_PART={'input':'lg','post':'lf'}
def group(d,k):
    if re.fullmatch(r'[dql][0-9]+',k):
        return [x for x in d['parts'] if re.fullmatch(k[0]+r'[0-9]+',x)]
    return [k]

class Inspector:
    def __init__(self,editor,parent):
        self.editor=editor
        self.panel=parent
        self.key=None
        self.dirty=False
        self.changed=set()
        self.vars={}
        self.all=tk.BooleanVar(value=False)

    def reset(self,k):
        self.key=k
        self.all.set(False)
        self.dirty=False
        self.changed=set()
        self.vars={}
        self.show()

    def changed_field(self,f):
        self.changed.add(f)
        self.dirty=True
        self.editor.app.caption()
        if hasattr(self,'state') and self.state.winfo_exists():
            self.state.configure(text='Press Enter or Apply changes',fg=TEAL)

    def choice(self,f,value):
        self.vars[f].set(value)
        if f in ('type','mode'):self.show()

    def show(self):
        clear(self.panel)
        k=self.key
        d=self.editor.d
        p=d['parts'][k]
        for f,v in p.items():
            if f not in self.vars:
                sv=tk.StringVar(value=str(v))
                sv.trace_add('write',lambda *a,key=f:self.changed_field(key))
                self.vars[f]=sv
        top=box(self.panel)
        top.pack(fill='x',pady=(16,11),padx=16)
        txt(top,'PROPERTIES',12,TEAL,True).pack(anchor='w',pady=(0,8))
        labels={key:m.label(d,key) for key in d['parts']}
        self.picker=combo(top,labels,k,self.editor.select)
        self.picker.pack(fill='x')
        separator(self.panel)
        foot=box(self.panel)
        foot.pack(side='bottom',fill='x')
        separator(foot)
        self.state=txt(foot,'Press Enter or Apply changes' if self.dirty else 'Edit values in the units shown.',12,TEAL if self.dirty else SUB,wraplength=276)
        self.state.pack(anchor='w',padx=15,pady=(10,7))
        btns=box(foot)
        btns.pack(fill='x',padx=14,pady=(0,13))
        button(btns,'Apply changes',lambda:self.apply(True,explicit=True),'primary',13,10,8).pack(side='left',fill='x',expand=True)
        button(btns,'Revert',self.revert,'regular',13,11,8).pack(side='right',padx=(8,0))
        pane=Pane(self.panel)
        pane.pack(fill='both',expand=True)
        body=box(pane.body)
        body.pack(fill='x',padx=16,pady=(9,0))
        kind=self.vars.get('type')
        mode=self.vars.get('mode')
        self.visible=m.fields(d,k,kind.get() if kind else '',mode.get() if mode else '')
        self.entries={}
        for f in self.visible:
            name,unit=m.FIELDS[f]
            opts=m.choices(d,k,f)
            if k=='load' and f=='vo' and d['top']=='bb':name='Output magnitude |Vo|'
            if f=='type' and k.startswith('c'):name='Technology'
            if f=='type' and k=='load':name='Load model'
            if k=='xfmr' and f=='llk':name='Primary leakage' if d['top']=='fly' else 'Secondary leakage'
            if f=='uf' and 'qty' in p:name='Capacitance per part'
            row=box(body)
            row.pack(fill='x',pady=(5,6))
            if opts:
                txt(row,name,12,SUB).pack(anchor='w',pady=(0,4))
                widget=combo(row,dict(zip(opts,opts)),self.vars[f].get(),lambda v,a=f:self.choice(a,v))
                widget.pack(fill='x')
            else:
                txt(row,name,12,SUB).pack(anchor='w',pady=(0,4))
                fr=box(row,PAPER,highlightthickness=1,highlightbackground=LINE)
                fr.pack(fill='x')
                txt(fr,unit,12,SUB).pack(side='right',padx=(4,8))
                widget=tk.Entry(fr,bd=0,relief='flat',bg=PAPER,fg=INK,insertbackground=TEAL,
                                textvariable=self.vars[f],font=ft(14),width=9,highlightthickness=0)
                widget.pack(side='left',fill='x',expand=True,padx=8,pady=7)
                widget.bind('<FocusIn>',lambda e,frame=fr:frame.config(highlightbackground=TEAL))
                widget.bind('<FocusOut>',lambda e,frame=fr:frame.config(highlightbackground=LINE))
                widget.bind('<Return>',lambda e:self.apply(True,explicit=True))
                widget.bind('<Escape>',lambda e:self.revert())
            self.entries[f]=widget
        similar=group(d,k)
        if len(similar)>1:
            what={'d':'rectifiers','q':'power switches','l':'main inductors'}[k[0]]
            ttk.Checkbutton(body,text=f'Apply edits to all {len(similar)} {what}',variable=self.all).pack(anchor='w',pady=6)
        hint=''
        if 'qty' in p:
            hint='Bank branch  ·  '+num(p['qty']*p['uf'])+' µF, '+num(p['esr']/p['qty'])+' mΩ ESR. Values above are per part.'
        if k=='vg':hint='Nominal source voltage before the input network.'
        if k=='load':hint='Voltage is a design target. A constant-power load uses the specified watts.'
        if k=='xfmr':hint='Use the active winding ratio. '+('Leakage refers to the primary.' if d['top']=='fly' else 'Leakage refers to the secondary.')
        if k=='control':hint='The duty limit applies to comparator trip. The switch opens after the turn-off delay.'+(' Each device runs at half the clock frequency.' if d['top'] in m.BRIDGES else '')
        if k=='lf':hint='The first bank stays upstream of Lf. Set the feedback tap under PWM control.'
        if k=='parallel':hint='A parallel resistor bypasses Lf at high frequency.'
        if re.fullmatch('d[0-9]+',k):hint='Choose a diode or synchronous switch. Dead time is per edge.'
        if k in ('rc1','rc2','input_rc','clamp_rc'):hint='Series RC damping branch across the associated capacitor bank.'
        if k=='reset':hint='Shared clamp diode characteristics.' if d['variant']=='two' else 'Reset winding diode.'
        if hint:txt(body,hint,12,SUB,wraplength=251).pack(anchor='w',pady=(7,9))
        kadd={'vg':['input'],'lg':['input_rc'],'cg':['input_rc'],'lf':['parallel','bank2','rc2'],
              'clamp':['clamp_rc'],'load':['bank2','rc2'] if 'post' in d['options'] else ['bank','rc1','post']}
        relevant=kadd.get(k,[])
        if re.fullmatch('c[0-9]+',k):relevant=['bank','rc1','post']
        elif re.fullmatch('cf[0-9]+',k):relevant=['bank2','rc2']
        elif re.fullmatch('l[0-9]+',k):relevant=['post']
        for add in relevant:
            if add in m.compatible_adds(d):
                button(body,'+  '+m.ADD[add],lambda a=add:self.editor.add(a),'regular',12,6,7).pack(fill='x',pady=3)
        remove=m.remove_key(d,k)
        if remove:
            caption='Remove '+(m.OPTIONS[remove] if remove!='cap' else 'capacitor branch')
            button(body,caption,lambda:self.editor.remove(remove),'danger',12,5,7).pack(fill='x',pady=6)

    def revert(self):
        self.reset(self.key)
        self.editor.app.caption()

    def apply(self,refresh=False,explicit=False):
        if not self.dirty and not (explicit and self.all.get()):return True
        d=m.deepcopy(self.editor.d)
        k=self.key
        p=d['parts'][k]
        for f in self.visible:
            try:
                value=self.vars[f].get().strip()
                if m.choices(d,k,f) is None:
                    try:value=int(value) if f=='qty' else float(value)
                    except (ValueError,OverflowError):raise ValueError('Enter a number for '+m.FIELDS[f][0]+'.')
                m.check_value(d,k,f,value)
                if f in self.changed:p[f]=value
            except ValueError as exc:
                self.state.config(text=str(exc),fg=WARN)
                self.entries[f].focus_set()
                return False
        if self.all.get():
            for other in group(d,k):
                otherpart=d['parts'][other]
                if self.changed:
                    for f in self.changed.intersection(self.visible):otherpart[f]=p[f]
                else:otherpart.update(p)
        self.dirty=False
        self.changed.clear()
        self.editor.set_document(d)
        if refresh:
            self.reset(k)
            self.state.configure(text='Applied to the schematic.',fg=TEAL)
        return True

class Editor:
    def __init__(self,app,initial='vg'):
        self.app=app
        self.d=app.doc
        self.panel=box(app.main,PAPER)
        self.panel.pack(fill='both',expand=True)
        self.top=box(self.panel)
        self.top.pack(fill='x',padx=15,pady=9)
        button(self.top,'‹  Topology',app.configure,'regular').pack(side='left')
        self.heading=txt(self.top,'',15,INK,True)
        self.heading.pack(side='left',padx=14)
        button(self.top,'Analyze  →',app.analyze,'primary').pack(side='right')
        button(self.top,'+  Add network',self.popup).pack(side='right',padx=(0,8))
        button(self.top,'Export…',app.export_menu).pack(side='right',padx=8)
        separator(self.panel)
        properties=box(self.panel,PAPER,width=308)
        properties.pack(side='right',fill='y')
        properties.pack_propagate(False)
        box(self.panel,LINE,width=1).pack(side='right',fill='y')
        stack=box(self.panel)
        stack.pack(side='left',fill='both',expand=True)
        self.tools=box(stack,WASH)
        self.tools.pack(fill='x')
        separator(stack)
        self.readout=box(stack,WASH)
        self.readout.pack(side='bottom',fill='x')
        self.control=box(stack)
        self.control.pack(side='bottom',fill='x')
        self.canvas=tk.Canvas(stack,bd=0,bg=PAPER,highlightthickness=0,width=200,height=175)
        self.canvas.pack(fill='both',expand=True)
        self.inspector=Inspector(self,properties)
        self.selected=initial if initial in self.d['parts'] else 'vg'
        self.hover=self.plus=''
        self.drag=None
        self.scale=1
        self.ox=self.oy=0
        self.fitmode=True
        self.pending=None
        self.canvas.bind('<Configure>',lambda e:self.schedule())
        self.canvas.bind('<Motion>',self.motion)
        self.canvas.bind('<Leave>',self.leave)
        self.canvas.bind('<ButtonPress-1>',self.press)
        self.canvas.bind('<ButtonRelease-1>',self.release)
        self.canvas.bind('<B1-Motion>',self.pan)
        self.canvas.bind('<Button-3>',self.context)
        self.canvas.bind('<MouseWheel>',self.wheel)
        self.canvas.bind('<Button-4>',self.wheel)
        self.canvas.bind('<Button-5>',self.wheel)
        self.refresh()
        self.inspector.reset(self.selected)

    def set_document(self,d):
        changed=d!=self.d
        self.app.commit(d)
        self.d=self.app.doc
        if changed:self.refresh()
        self.app.caption()

    def detach_controller(self):
        if not self.inspector.apply():return
        d=m.deepcopy(self.d)
        d['loop']=None
        self.set_document(d)
        self.inspector.reset(self.selected)
        self.app.status('Controller detached. Ctrl+Z restores the fitted parts.')

    def model_support(self):
        if not self.inspector.apply(refresh=True):return
        messagebox.showinfo('Model support',self.support.details,parent=self.app.root)

    def refresh(self):
        from availability import preflight
        from loop_settings import feedback_issue
        self.support=preflight(self.d)
        self.g=render(self.d)
        self.hover=self.plus=''
        self.heading.config(text=m.descriptor(self.d))
        clear(self.tools)
        f=box(self.tools)
        f.pack(fill='x',padx=12,pady=7)
        for sym,cmd,enable in [('↶  Undo',self.app.undo,bool(self.app.past)),('↷  Redo',self.app.redo,bool(self.app.future))]:
            button(f,sym,cmd,'regular',12,9,5,enable).pack(side='left',padx=(0,5))
        button(f,'Fit',self.fit,'regular',12,10,5).pack(side='right',padx=(7,0))
        button(f,'+',lambda:self.zoom(1.23),'regular',13,9,4).pack(side='right')
        self.percent=txt(f,'100%',12,SUB)
        self.percent.pack(side='right',padx=9)
        button(f,'−',lambda:self.zoom(1/1.23),'regular',13,9,4).pack(side='right')
        button(f,self.support.summary+'…',self.model_support,'regular',12,7,5).pack(side='left',padx=(4,0))
        clear(self.readout)
        clear(self.control)
        separator(self.control)
        if self.support.limited:
            warning=box(self.control)
            warning.pack(fill='x',padx=14,pady=(5,0))
            if feedback_issue(self.d):
                button(warning,'Detach controller',self.detach_controller,'regular',12,7,5).pack(side='right')
            txt(warning,self.support.details.splitlines()[0],12,WARN,wraplength=413).pack(side='left')
        t=box(self.control)
        t.pack(fill='x',padx=15,pady=9)
        p=self.d['parts']
        cfg=p['control']
        button(t,'PWM  ·  '+cfg['mode'],lambda:self.select('control'),
               'selected' if self.selected=='control' else 'regular',12,9,7).pack(side='left')
        txt(t,num(cfg['fs'])+' kHz   /   '+cfg['sense']+' sense',12,SUB).pack(side='left',padx=11)
        txt(t,'Ch. '+m.chapter(self.d),12,TEAL,True).pack(side='right')
        separator(self.readout)
        values=box(self.readout)
        values.pack(fill='x',padx=15,pady=13)
        vo=p['load']['vo']
        io=p['load']['watts']/vo if p['load']['type']=='Constant power' else p['load']['io']
        cap=sum(p[x]['uf']*p[x]['qty'] for x in m.bank(self.d))
        for i,(name,val) in enumerate([('Input',num(p['vg']['v'])+' V'),('Output target',('−' if self.d['top']=='bb' else '')+num(vo)+' V'),
                                       ('Load',num(io)+' A'),('Power target',num(io*vo)+' W'),('First bank',num(cap)+' µF')]):
            values.columnconfigure(i,weight=1,uniform='v')
            txt(values,name,12,SUB).grid(row=0,column=i,sticky='w')
            txt(values,val,15,INK,True).grid(row=1,column=i,sticky='w',pady=(4,0))
        self.schedule()

    def select(self,k):
        if not self.inspector.apply():
            self.inspector.picker.current(list(self.d['parts']).index(self.inspector.key))
            return
        prev=self.selected
        self.selected=k
        self.inspector.reset(k)
        if prev=='control' or k=='control':self.refresh()
        if not self.fitmode and k!='control':
            region=next((p for p in self.g.hits if p[0]==k),None)
            if region:
                _,a,b,c,e=region
                x=(a+c)/2*self.scale+self.ox
                y=(b+e)/2*self.scale+self.oy
                w,h=self.canvas.winfo_width(),self.canvas.winfo_height()
                if not (20<x<w-20 and 15<y<h-15):
                    self.ox+=w/2-x
                    self.oy+=h/2-y
        self.schedule()
        self.app.status(m.label(self.d,k)+'   ·   Edit properties on the right.')

    def add(self,k):
        if not self.inspector.apply() or k not in m.compatible_adds(self.d):return
        if k in ('bank','bank2'):new,key=m.insert_cap(self.d,k=='bank2')
        else:new,key=m.toggle(self.d,k,True),DEFAULT_PART.get(k,k)
        self.fitmode=True
        self.set_document(new)
        self.select(key)

    def remove(self,k):
        key=self.inspector.key
        if k in ('post','input') and not messagebox.askyesno('Remove network','Remove this filter and its attached branches? Undo will restore them.',parent=self.app.root):return
        if not self.inspector.apply():return
        new=m.remove_cap(self.d,key) if k=='cap' else m.toggle(self.d,k,False)
        self.fitmode=True
        self.set_document(new)
        self.select('c1' if k!='input' else 'vg')

    def popup(self,point=None):
        if not self.inspector.apply(refresh=True):return
        menu=tk.Menu(self.app.root,tearoff=False)
        for k in m.compatible_adds(self.d):menu.add_command(label=m.ADD[k],command=lambda a=k:self.add(a))
        if menu.index('end') is None:menu.add_command(label='All available options installed',state='disabled')
        self.app.dropdown(menu,point)

    def context(self,e):
        kind,k=self.pick(e)
        if kind=='part':self.select(k)
        else:self.popup((e.x_root,e.y_root))

    def schedule(self):
        if self.pending is None:self.pending=self.canvas.after_idle(self.paint)

    def dispose(self):
        if self.pending is not None:
            self.canvas.after_cancel(self.pending)
            self.pending=None

    def paint(self):
        self.pending=None
        w,h=self.canvas.winfo_width(),self.canvas.winfo_height()
        if self.fitmode:
            x,y,u,v=self.g.bounds
            self.scale=min(1.65,max(.01,min((w-20)/(u-x),(h-18)/(v-y))))
            self.ox=w/2-self.scale*(x+u)/2
            self.oy=h/2-self.scale*(y+v)/2
        self.g.paint(self.canvas,self.scale,self.ox,self.oy,FONT,self.selected,self.hover,self.plus)
        for k,x,y in self.g.buttons:
            if k==self.plus:
                cx,cy=self.ox+self.scale*x,self.oy+self.scale*y
                r=max(10,13.5*self.scale)
                cy+=(-1 if cy>r+40 else 1)*(r+20)
                tip=self.canvas.create_text(cx,cy,text=m.ADD[k],font=ft(12,True),fill=PAPER)
                left,_,right,_=self.canvas.bbox(tip)
                self.canvas.move(tip,max(10-left,min(0,w-right-10)),0)
                a,b,c,d=self.canvas.bbox(tip)
                bg=self.canvas.create_rectangle(a-7,b-4,c+7,d+4,fill=INK,outline='')
                self.canvas.tag_lower(bg,tip)
                break
        self.percent.configure(text=f'{self.scale*100:.0f}%')

    def fit(self):
        self.fitmode=True
        self.schedule()

    def zoom(self,factor,x=None,y=None):
        x=self.canvas.winfo_width()/2 if x is None else x
        y=self.canvas.winfo_height()/2 if y is None else y
        self.fitmode=False
        scale=max(.075,min(4.5,self.scale*factor))
        self.ox=x-(x-self.ox)*scale/self.scale
        self.oy=y-(y-self.oy)*scale/self.scale
        self.scale=scale
        self.schedule()

    def wheel(self,e):
        self.zoom(1.16 if e.num==4 or e.delta>0 else 1/1.16,e.x,e.y)
        return 'break'

    def pick(self,e):
        return self.g.pick((e.x-self.ox)/self.scale,(e.y-self.oy)/self.scale,
                           max(0,10/self.scale-15))

    def motion(self,e):
        kind,k=self.pick(e)
        hover=k if kind=='part' else ''
        plus=k if kind=='+' else ''
        if (hover,plus)!=(self.hover,self.plus):
            self.hover,self.plus=hover,plus
            self.canvas.configure(cursor='hand2' if kind else 'fleur')
            self.app.status('Add  ·  '+m.ADD[plus] if plus else m.label(self.d,hover) if hover else '')
            self.schedule()

    def leave(self,e):
        self.hover=self.plus=''
        self.app.status('')
        self.schedule()

    def press(self,e):
        self.canvas.focus_set()
        self.drag=e.x,e.y,self.ox,self.oy

    def pan(self,e):
        if self.drag:
            x,y,a,b=self.drag
            if max(abs(e.x-x),abs(e.y-y))>3:
                self.fitmode=False
                self.hover=self.plus=''
                self.ox=a+e.x-x
                self.oy=b+e.y-y
                self.schedule()

    def release(self,e):
        if not self.drag:return
        x,y,*_=self.drag
        self.drag=None
        if max(abs(e.x-x),abs(e.y-y))>3:return
        kind,k=self.pick(e)
        self.hover=self.plus=''
        if kind=='part':self.select(k)
        elif kind=='+':self.add(k)

