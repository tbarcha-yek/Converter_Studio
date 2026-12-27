"""Progressive selection with a draft that never mutates an open design."""
from tkinter import messagebox
from ui import (tk,box,txt,button,combo,clear,Pane,separator,energy_icon,ft,
                TEAL,MINT,SUB,LINE,INK,PAPER,WASH,WARN)
import design as m

class Configurator:
    def __init__(self,app,current=None):
        self.app=app
        self.before=current
        self.draft=m.deepcopy(current)
        self.family=None if not current else current['top'] in m.DIRECT
        self.rect=None
        self.footer=box(app.main,PAPER)
        self.footer.pack(side='bottom',fill='x')
        separator(self.footer)
        self.foot=box(self.footer)
        self.foot.pack(fill='x',padx=28,pady=13)
        self.view=Pane(app.main,WASH,950)
        self.view.pack(fill='both',expand=True)
        self.root=box(self.view.body,WASH)
        self.root.pack(fill='x',padx=26,pady=20)
        self.draw()

    def choose_family(self,flag):
        if flag!=self.family:
            self.family=flag
            self.draft=m.deepcopy(self.before) if self.before and (self.before['top'] in m.DIRECT)==flag else None
            self.rect=None
            self.draw()

    def choose_top(self,t):
        if not self.draft or self.draft['top']!=t:
            self.draft=m.deepcopy(self.before) if self.before and self.before['top']==t else m.make(t)
            self.rect=None
            self.draw()

    def set_variant(self,v):
        d=self.draft
        if d['variant']==v:return
        if self.before and self.before['top']==d['top']:
            self.draft=m.transform(d,variant=v)
        else:
            self.draft=m.make(d['top'],v,secondary=d['secondary'],options=d['options'],
                             rect=d['parts']['d1']['type'],banks=d['counts'])
        if v=='shift':self.draft=m.toggle(self.draft,'resonant',True)
        self.draw()

    def set_secondary(self,v):
        d=self.draft
        if self.before and self.before['top']==d['top']:
            self.draft=m.transform(d,secondary=v)
        else:self.draft=m.make(d['top'],d['variant'],secondary=v,options=d['options'],
                               rect=d['parts']['d1']['type'],banks=d['counts'])
        self.draw()

    def change(self,**kw):
        self.draft=m.transform(self.draft,**kw)
        self.draw()

    def option(self,k):
        d=self.draft
        if k=='bank':
            if d['counts'][0]>1:
                if self.before and not messagebox.askyesno('Simplify output bank','Keep only the first capacitor branch? You can undo this after building.',parent=self.app.root):return
                self.change(banks=(1,d['counts'][1]))
            else:self.change(banks=(2,d['counts'][1]))
            return
        self.draft=m.toggle(d,k,k not in d['options'])
        self.draw()

    def section(self,title):
        f=box(self.root)
        f.pack(fill='x',pady=(15,0))
        txt(f,title,14,INK,True).pack(anchor='w',pady=(0,7))
        row=box(f)
        row.pack(fill='x')
        return row

    def group(self,row,choices,selected,callback,cols=None):
        columns=cols or len(choices)
        for i,(key,label) in enumerate(choices.items()):
            a,b=divmod(i,columns)
            row.columnconfigure(b,weight=1,uniform='choices')
            button(row,label,lambda k=key:callback(k),'selected' if selected==key else 'regular',14,6,9).grid(
                row=a,column=b,sticky='ew',padx=(0 if not b else 8,0),pady=(6 if a else 0,0))

    def draw(self):
        clear(self.root)
        clear(self.foot)
        d=self.draft
        pair={True:'Direct energy transfer',False:'Indirect energy transfer'}
        if self.family is None:
            txt(self.root,'NEW DESIGN',12,TEAL,True).pack(anchor='w',pady=(20,7))
        txt(self.root,'Choose topology' if not self.before else 'Configure topology',26,INK,True).pack(anchor='w')
        if self.family is None:
            txt(self.root,'How does energy reach the output?',15,SUB).pack(anchor='w',pady=(5,21))
            cards=box(self.root)
            cards.pack(fill='x')
            for j,(flag,title) in enumerate(pair.items()):
                cards.columnconfigure(j,weight=1,uniform='family')
                tile=box(cards,PAPER,highlightthickness=1,highlightbackground=LINE,highlightcolor=TEAL,takefocus=1)
                tile.grid(row=0,column=j,sticky='nsew',padx=(0,8) if not j else (8,0))
                energy_icon(tile,flag).pack(fill='x')
                txt(tile,title,18,INK,True).pack(anchor='w',padx=18,pady=(16,5))
                desc=('Source feeds the load during the on-time.' if flag else 'Stored energy feeds the output during off-time.')
                txt(tile,desc,13,SUB,wraplength=318).pack(anchor='w',padx=18)
                txt(tile,'Select family  →',13,TEAL,True).pack(anchor='w',padx=18,pady=(12,17))
                for w in [tile]+tile.winfo_children():
                    w.configure(cursor='hand2')
                    w.bind('<Button-1>',lambda e,k=flag:self.choose_family(k))
                    w.bind('<Enter>',lambda e,x=tile:x.config(highlightbackground=TEAL))
                    w.bind('<Leave>',lambda e,x=tile:x.config(highlightbackground=LINE))
                for key in ('<Return>','<space>'):tile.bind(key,lambda e,k=flag:self.choose_family(k))
        else:
            row=box(self.root)
            row.pack(fill='x',pady=(14,0))
            self.group(row,pair,self.family,self.choose_family)
            tops=m.DIRECT if self.family else m.INDIRECT
            self.group(self.section('Converter'),{t:m.NAMES[t] for t in tops},
                       d['top'] if d else None,self.choose_top)
        if d is None:
            f=box(self.root,PAPER,highlightthickness=1,highlightbackground=LINE)
            f.pack(fill='x',pady=(25,4))
            button(f,'Open example  →',self.app.open_buck,'regular',13,12,9).pack(side='right',padx=13,pady=14)
            left=box(f)
            left.pack(side='left',padx=17,pady=13)
            txt(left,'Section 11.3   /   Single-phase buck',14,INK,True).pack(anchor='w')
            txt(left,'11 V to 5 V    ·    5 A    ·    50 kHz',13,SUB).pack(anchor='w',pady=(3,0))
            txt(self.foot,'Open a project or start with a converter family.',13,SUB).pack(side='left')
            button(self.foot,'Open project…',self.app.open_project).pack(side='right')
        else:
            t,v=d['top'],d['variant']
            if len(m.VARIANTS[t])>1:
                section=self.section({'buck':'Phase arrangement','forward':'Transformer reset','bridge':'Modulation','fly':'Primary circuit'}[t])
                if v=='multi':
                    combo(section,{q:f'{q} phases' for q in range(2,13)},d['phases'],
                          lambda x:self.change(phases=x),12).pack(side='right',padx=(10,0))
                row=box(section)
                row.pack(side='left',fill='x',expand=True)
                self.group(row,m.VARIANTS[t],v,self.set_variant)
            if t in m.BRIDGES:
                self.group(self.section('Secondary'),m.SECONDARIES,d['secondary'],self.set_secondary)
            kinds={p['type'] for k,p in d['parts'].items() if k.startswith('d')}
            self.group(self.section('Output rectification' if len(kinds)==1 else 'Output rectification  ·  Mixed devices'),
                       {'Diode':'Diode','MOSFET':'Synchronous MOSFET','GaN FET':'Synchronous GaN'},
                       next(iter(kinds)) if len(kinds)==1 else None,lambda x:self.change(rect=x))
            options=self.section('Optional networks')
            keys=['input','bank']
            if t in m.DIRECT:keys.append('post')
            if v=='clamp':keys.append('clamp_rc')
            if t=='bridge':keys+=['blocking','resonant']
            keys+=['rc1']
            if 'input' in d['options']:keys+=['input_rc']
            if 'post' in d['options']:keys+=['parallel','rc2']
            cols=3
            for idx,k in enumerate(keys):
                a,c=divmod(idx,cols)
                options.columnconfigure(c,weight=1,uniform='modules')
                on=d['counts'][0]>1 if k=='bank' else k in d['options']
                text=m.OPTIONS.get(k,'Mixed capacitor bank')
                button(options,('✓  ' if on else '+  ')+text,lambda key=k:self.option(key),
                       'selected' if on else 'regular',13,2,7).grid(row=a,column=c,sticky='ew',padx=(8 if c else 0,0),pady=(7 if a else 0,0))
            msg='Every component can be edited after the design opens.'
            if self.before and self.before['top']!=t:msg='Changing family or converter starts a fresh power stage. Undo restores the previous one.'
            elif self.before:msg='Check turns ratio and other retained values after changing the configuration.'
            from availability import preflight
            support=preflight(d)
            check=box(self.root,WASH)
            check.pack(fill='x',pady=(11,0))
            button(check,support.summary+'…',lambda:messagebox.showinfo(
                'Model support',support.details,parent=self.app.root),'regular',12,7,5).pack(side='left')
            txt(check,support.details.splitlines()[0] if support.limited else msg,
                12,WARN if support.limited else SUB,wraplength=540).pack(side='left',padx=10)
            button(self.foot,'Update design  →' if self.before else 'Build design  →',self.build,'primary',14,18,10).pack(side='right')
            txt(self.foot,m.descriptor(d),14,INK,True,wraplength=500).pack(side='left')
        if self.before:button(self.foot,'Cancel',self.app.show_editor,'regular',13,12,10).pack(side='right',padx=10)
        self.view.refresh()

    def build(self):
        if self.draft:
            self.app.build(self.draft,self.before is not None)

