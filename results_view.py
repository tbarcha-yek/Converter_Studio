"""Desktop workspace for a nominal solution, stresses and linked switching traces."""
from tkinter import filedialog,messagebox
from ui import (tk,box,txt,button,separator,Pane,ft,clear,PAPER,INK,WASH,SUB,LINE,TEAL,
                MINT,WARN,MONO)
import design
from quantities import display,quantity,groups,report_csv
from scope_view import ScopeView

AMBER='#fff2e5'

def save_csv(parent,name,data):
    path=filedialog.asksaveasfilename(parent=parent,initialfile=name,defaultextension='.csv',
        filetypes=[('CSV table','*.csv')])
    if path:
        try:design.save_file(path,data)
        except OSError as exc:messagebox.showerror('Export failed',str(exc),parent=parent)

def row(parent,values,weights,head=False,stripe=False,accent=None,pad=9,px=12):
    bg=WASH if head else ('#f7fafb' if stripe else PAPER)
    frame=box(parent,bg)
    frame.pack(fill='x')
    for i,(value,weight) in enumerate(zip(values,weights)):
        frame.columnconfigure(i,weight=weight,uniform='cols')
        fg=SUB if head else accent if i==len(values)-1 and accent else INK
        label=txt(frame,str(value),12 if head else 13,fg,head or bool(accent and i==len(values)-1))
        if i and not head and not (accent and i==len(values)-1):
            label.configure(font=(MONO,-13))
        label.configure(anchor='e' if i else 'w')
        label.grid(row=0,column=i,sticky='ew',padx=px,pady=pad)

def note(parent,value,warning=False):
    f=box(parent,AMBER if warning else PAPER)
    f.pack(fill='x',pady=(0,6))
    box(f,'#da8048' if warning else '#afd8ce',width=3).pack(side='left',fill='y')
    line=txt(f,value,13,WARN if warning else INK,wraplength=770)
    line.pack(side='left',expand=True,fill='x',padx=14,pady=10)
    f.bind('<Configure>',lambda e:line.configure(wraplength=max(240,e.width-39)))

class Results:
    def __init__(self,app,result):
        self.app,self.r,self.d=app,result,app.doc
        self.panel=box(app.main,PAPER)
        self.panel.pack(fill='both',expand=True)
        self.tabs={}
        self.pages={}
        self.scope=None
        self.frequency=None
        self.loop=self.diagram=None
        self.comparison=None
        top=box(self.panel)
        top.pack(fill='x',padx=16,pady=10)
        button(top,'‹  Schematic',app.back_to_editor).pack(side='left',padx=(0,16))
        button(top,'Export results…',self.export).pack(side='right')
        txt(top,design.descriptor(self.d),16,INK,True).pack(side='left')
        separator(self.panel)
        self.summary()
        self.after_summary=separator(self.panel)
        bar=box(self.panel)
        bar.pack(fill='x',padx=16,pady=8)
        for title in ['Operating point','Component stresses','Waveforms','Bode plots','Equations','Voltage loop','Control diagram','Exact check','Model notes']:
            tab=button(bar,title,lambda t=title:self.select(t),'light',12,6,8)
            tab.pack(side='left',padx=(0,2))
            # Active styling must survive a pointer leaving the label.
            tab.unbind('<Enter>')
            tab.unbind('<Leave>')
            self.tabs[title]=tab
        if self.r.alerts:
            method=button(bar,f'{len(result.alerts)} caution'+('s' if len(result.alerts)>1 else ''),
                          lambda:self.select('Model notes'),'danger',12,8,6)
        else:method=txt(bar,'Nominal  ·  '+result.method,12,SUB)
        def fit_method(event):
            if event.width>sum(t.winfo_reqwidth()+2 for t in self.tabs.values())+method.winfo_reqwidth()+25:
                if not method.winfo_manager():method.pack(side='right')
            else:method.pack_forget()
        bar.bind('<Configure>',fit_method)
        separator(self.panel)
        self.area=box(self.panel,WASH)
        self.area.pack(fill='both',expand=True)
        self.select('Operating point')

    def summary(self):
        strip=self.strip=box(self.panel,INK)
        strip.pack(fill='x')
        v=self.r.values
        duty='Phase shift' if self.d['variant']=='shift' else 'Duty cycle'
        k='Magnetizing peak' if self.d['top']=='fly' else 'Peak per inductor' if (
            self.d['phases']>1 or self.d['secondary']=='doubler') else 'Inductor peak'
        signed=-1 if self.d['top']=='bb' else 1
        items=[('Conduction',self.r.mode),(duty,f"{v['D']*100:.4g} %"),
               ('Output target',f"{signed*v['VL']:.5g} V"),(k,f"{v['Ipk']:.5g} A"),
               ('Output ripple p-p',display(self.d,'vout_pp',v['vout_pp'],4))]
        for i,(title,value) in enumerate(items):
            strip.columnconfigure(i,weight=1,uniform='s')
            f=box(strip)
            f.grid(row=0,column=i,sticky='nsew',padx=(19,0),pady=14)
            if i<4:box(f,'#385063',width=1).pack(side='right',fill='y')
            txt(f,title,12,'#bed1dc').pack(anchor='w')
            txt(f,value,20,'#7ce4cd' if not i else PAPER,True).pack(anchor='w',pady=(4,0))

    def refresh_diagram(self):
        if not self.diagram:return
        data=self.loop.data
        if data:
            p=data.params
            from loop_settings import same_controller
            active=same_controller(data.design,self.app.doc)
            desc='In project' if active else 'Preview from Voltage loop'
            network='TL431 + optocoupler' if data.opto else 'Type II'
            self.diagram.set_data(data.design,data.r,p,'Applied' if active else 'Preview')
            graph=self.diagram.graph
            self.diagram_label.config(text=f'{desc}   ·   {network}   ·   fp {p["fp"]:.5g} Hz   ·   {graph.operating}   ·   ID {graph.identity}',fg=TEAL if active else SUB)
        else:
            from loop_settings import stored,feedback_issue
            p=stored(self.app.doc)
            problem=feedback_issue(self.app.doc)
            if problem:
                state,message='Incompatible controller',problem
                p=None
            elif self.loop.state.cget('text')=='Check inputs':
                state,message='Loop calculation failed',self.loop.message.cget('text')
                p=None
            elif self.loop.pending:
                state,message='Calculating','Updating the voltage loop…'
                p=None
            else:
                if p and 'opto' in p:p=None  # Recompute bias before displaying a controller.
                state='Applied controller' if p else ('Recalculate bias' if self.app.doc.get('loop') else 'No controller applied')
                message='Calculate in Voltage loop to update this diagram.'
            self.diagram_label.config(text=state+'    ·    '+message,
                                      fg=WARN if problem or state=='Loop calculation failed' else SUB)
            self.diagram.set_data(self.app.doc,self.r,p,state)

    def select(self,title):
        self.active=title
        if title in ('Voltage loop','Control diagram'):
            self.strip.pack_forget()
        elif not self.strip.winfo_manager():self.strip.pack(fill='x',before=self.after_summary)
        for name,tab in self.tabs.items():
            active=name==title
            tab.configure(fg=TEAL if active else SUB,bg=MINT if active else PAPER,
                          highlightbackground=TEAL if active else PAPER,font=ft(12,active))
        for old in self.pages.values():old.pack_forget()
        if title in ('Bode plots','Equations'):
            from frequency_view import FrequencyView
            if self.frequency is None:
                self.frequency=FrequencyView(self.area,self)
            self.frequency.pack(fill='both',expand=True)
            self.frequency.show(title)
            return
        if self.frequency:
            self.frequency.stop()
            self.frequency.pack_forget()
        if title in ('Voltage loop','Control diagram'):
            if not self.loop:
                from loop_view import LoopView
                self.loop=LoopView(self.area,self)
                self.pages['Voltage loop']=self.loop
            if title=='Control diagram':
                if self.diagram is None:
                    from control_diagram import ControlDiagram
                    frame=box(self.area,WASH)
                    self.pages[title]=frame
                    self.diagram_label=txt(frame,'',12,TEAL,True)
                    self.diagram_label.pack(fill='x',padx=16,pady=6)
                    self.diagram_label.bind('<Configure>',lambda e:self.diagram_label.configure(wraplength=max(200,e.width-4)))
                    self.diagram=ControlDiagram(frame)
                    self.diagram.pack(fill='both',expand=True)
                self.refresh_diagram()
                self.app.status('Choose a block to inspect its role. The diagram follows the calculated voltage-loop design.')
            else:self.loop.status()
            self.pages[title].pack(fill='both',expand=True)
            return
        if title not in self.pages:
            if title=='Waveforms':
                w=self.r.wave
                page=self.scope=ScopeView(self.area,w.time,w.traces,w.period)
            else:
                page=Pane(self.area,WASH,1320)
                body=box(page.body)
                body.pack(fill='x',padx=16,pady=14)
                if title=='Operating point':self.overview(body)
                elif title=='Component stresses':self.stresses(body)
                elif title=='Exact check':self.exact(body)
                else:self.notes(body)
            self.pages[title]=page
        self.pages[title].pack(fill='both',expand=True)
        self.app.status('F5 to recalculate   ·   Esc to return to the drawing   ·   Nominal estimates exclude switching spikes.')

    def overview(self,body):
        if self.r.alerts:note(body,self.r.alerts[0],True)
        body2=box(body)
        body2.pack(fill='x')
        totals=[0,0]
        for i in (0,1):body2.columnconfigure(i,weight=1,uniform='half')
        cols=[box(body2),box(body2)]
        for i,col in enumerate(cols):col.grid(row=0,column=i,padx=(0,7) if not i else (7,0),sticky='new')
        for title,keys in groups(self.d,self.r):
            j=int(totals[1]<totals[0])
            totals[j]+=len(keys)+2
            card=box(cols[j],PAPER,highlightthickness=1,highlightbackground=LINE)
            card.pack(fill='x',pady=(0,12))
            txt(card,title,15,TEAL,True).pack(anchor='w',padx=12,pady=10)
            separator(card)
            for i,key in enumerate(keys):
                label=quantity(key,self.d)[0]
                value=display(self.d,key,self.r.values[key])
                row(card,[label,value],[58,42],stripe=i%2,pad=6)

    def stresses(self,body):
        title=box(body)
        title.pack(fill='x',pady=(0,10))
        txt(title,'Nominal component stresses',16,INK,True).pack(side='left')
        txt(title,'Two clock periods   /   Ideal switching edges',12,SUB).pack(side='right')
        f=box(body,PAPER,highlightthickness=1,highlightbackground=LINE)
        f.pack(fill='x',pady=(0,10))
        widths=[26,17,17,18,22]
        row(f,['Component','Peak |I|  (A)','RMS  (A)','Mean  (A)','Blocking  (V)'],widths,True)
        separator(f)
        fmt=lambda x:'—' if x is None else f'{x:.6g}' if abs(x)>1e-13 else '0'
        for i,x in enumerate(self.r.wave.stresses):
            row(f,[x.part,*map(fmt,(x.peak,x.rms,x.mean,x.blocking))],widths,stripe=i%2)
        note(body,'Mean current is signed. The dash marks quantities that do not apply or are unavailable. Blocking values exclude ringing and overshoot. Allow for additional stress before selecting devices.')
        if self.d['top']=='fly' and self.d['variant']=='single':
            note(body,'Q1 blocking uses the mean clamp level. The peak including clamp ripple is available for the reference design in Book checks.')

    def exact(self,body):
        from exact_check import compare_exact
        txt(body,'Comparison with the switching model',17,INK,True).pack(anchor='w',pady=(0,10))
        self.panel.configure(cursor='watch')
        try:
            self.comparison=compare_exact(self.d,self.r)
        except (RuntimeError,ValueError,ArithmeticError) as exc:
            note(body,'Exact comparison unavailable. '+str(exc),True)
            return
        finally:self.panel.configure(cursor='')
        data,notes=self.comparison
        table=box(body,PAPER,highlightthickness=1,highlightbackground=LINE)
        table.pack(fill='x',pady=(0,10))
        weights=[34,22,22,22]
        row(table,['Quantity','Nominal','Exact','Nominal − exact'],weights,True)
        separator(table)
        for i,(key,x) in enumerate(data.items()):
            name,unit,scale=quantity(key,self.d)
            left=self.r.values.get(key)
            delta=left-x if left is not None else None
            label=name+(' ('+unit+')' if unit else '')
            row(table,[label,display(self.d,key,left,7,False),display(self.d,key,x,7,False),
                       display(self.d,key,delta,5,False)],weights,stripe=i%2)
        note(body,'The exact model follows switching events for this design at the nominal load, with the voltage loop open. The two columns share the same physical assumptions where applicable. The comparison does not set a pass threshold or predict hardware accuracy.')
        for text in notes:note(body,text)

    def notes(self,body):
        txt(body,'Model assumptions',18,INK,True).pack(anchor='w',pady=(0,5))
        txt(body,'Peak Current-Mode Control   /   Ch. '+design.chapter(self.d)+'   /   '+self.r.method,13,SUB).pack(anchor='w',pady=(0,13))
        for text in self.r.alerts:note(body,text,True)
        note(body,'The solver finds the duty needed for the requested load voltage. It assumes constant frequency and trailing-edge peak current control. Passing the timing checks does not establish closed-loop stability.')
        for text in self.r.notes:note(body,text)
        if self.d['top'] in design.BRIDGES:note(body,'A pulse is the energy-transfer interval of one polarity, including commutation. The transformer cycle takes two clocks. Phase-shift duty describes the bridge voltage pulse.')
        note(body,'The hand model uses the selected channel resistances and rectifier characteristics. Primary dead time is used on active-clamp and phase-shifted stages. Other primary dead times and switching, gate-drive and core losses are excluded.')

    def export(self):
        save_csv(self.panel,self.d['top']+'_results.csv',report_csv(self.d,self.r,self.comparison))
