"""Browse the book designs and run fresh checks without modifying an open document."""
from ui import (tk,ttk,box,txt,button,separator,Pane,ft,clear,PAPER,INK,WASH,SUB,LINE,TEAL,
                MINT,WARN,combo)
import design
from frequency_cases import frequency_targets
from quantities import quantity,display
from results_view import note,row,save_csv
from verify_book import compare,csv_text,catalogue,METRICS

class BookView:
    def __init__(self,app):
        self.app=app
        self.all=catalogue()
        self.references={c.key:frequency_targets(c) for c in self.all}
        self.section='all'
        self.family='all'
        self.results={}
        self.pending=None
        self.window=tk.Toplevel(app.root,bg=PAPER)
        win=self.window
        win.title('Worked examples   —   Converter Studio')
        win.transient(app.root)
        width=min(win.winfo_screenwidth()-16,1210)
        height=min(win.winfo_screenheight()-80,808)
        win.geometry(f'{width}x{height}+{max(0,(win.winfo_screenwidth()-width)//2)}+{max(0,(win.winfo_screenheight()-height)//2-10)}')
        win.minsize(min(width,900),min(height,530))
        win.protocol('WM_DELETE_WINDOW',self.close)
        win.bind('<Escape>',lambda e:self.close())
        top=box(win,INK)
        top.pack(fill='x')
        inner=box(top)
        inner.pack(fill='x',padx=16,pady=13)
        txt(inner,'Book checks',19,PAPER,True).pack(side='left')
        self.status=txt(inner,'',13,'#9cebd8',True)
        self.status.pack(side='left',padx=18)
        button(inner,'Close',self.close,'top',13,12,7).pack(side='right')
        self.actions=box(inner)
        self.actions.pack(side='right',padx=8)
        footer=box(win,PAPER)
        footer.pack(side='bottom',fill='x')
        separator(footer)
        foot=box(footer)
        foot.pack(fill='x',padx=16,pady=10)
        button(foot,'Open editable copy  →',self.open_case,'primary').pack(side='right')
        button(foot,'Open Bode plot',lambda:self.open_case(True)).pack(side='right',padx=10)
        button(foot,'Loop examples',app.loop_examples,'selected',13,10,8).pack(side='right',padx=(0,2))
        self.review=box(foot)
        self.review.pack(side='left')
        txt(self.review,'Checks always use the published inputs.',12,SUB).pack(side='left')
        left=box(win,PAPER,width=322)
        left.pack(side='left',fill='y')
        left.pack_propagate(False)
        self.filterbar=box(left)
        self.filterbar.pack(fill='x',padx=10,pady=10)
        items={'all':'All converter families',**design.NAMES}
        self.filter=combo(self.filterbar,items,'all',self.populate)
        self.filter.pack(fill='x')
        self.view=combo(self.filterbar,{'all':'All checks','freq':'Frequency response','base':'Operating point and stresses'},'all',self.change_section)
        self.view.pack(fill='x',pady=(6,0))
        separator(left)
        box(win,LINE,width=1).pack(side='left',fill='y')
        self.listbox=tk.Listbox(left,font=ft(13),bg=PAPER,fg=INK,relief='flat',bd=0,highlightthickness=0,
                    activestyle='none',selectbackground=MINT,selectforeground=TEAL,exportselection=False)
        sb=ttk.Scrollbar(left,command=self.listbox.yview)
        sb.pack(side='right',fill='y')
        self.listbox.configure(yscrollcommand=sb.set)
        self.listbox.pack(side='left',fill='both',expand=True)
        self.listbox.bind('<<ListboxSelect>>',lambda e:self.draw())
        self.listbox.bind('<Double-Button-1>',lambda e:self.open_case())
        self.listbox.bind('<Return>',lambda e:self.open_case())
        self.body=Pane(win,WASH)
        self.body.pack(fill='both',expand=True)
        self.populate('all')
        win.grab_set()
        self.listbox.focus_set()
        self.start()

    def change_section(self,section):
        self.section=section
        self.populate(self.family)

    def populate(self,top):
        self.family=top
        self.visible=[c for c in self.all if (top=='all' or c.design['top']==top)
                      and (self.section=='all' or (self.section=='base' and c.expected)
                           or (self.section=='freq' and self.references[c.key]))]
        self.listbox.delete(0,'end')
        for i,case in enumerate(self.visible):
            label=case.design['title']
            self.listbox.insert('end','  '+label)
            self.paint(i,case)
        self.listbox.selection_set(0)
        self.listbox.activate(0)
        self.listbox.see(0)
        self.draw()

    def paint(self,index,c):
        if c.key in self.results:
            passed=all(x.passed for x in self.results[c.key] if self.shown(x))
            col=TEAL if passed else WARN
            self.listbox.itemconfigure(index,fg=col,selectforeground=col,
                background=PAPER if passed else '#fff1e7',selectbackground=MINT if passed else '#fce4d5')

    def current(self):
        pos=self.listbox.curselection()
        return self.visible[pos[0] if pos else 0]

    def shown(self,x):
        return self.section=='all' or bool(x.target)==(self.section=='freq')

    def review_difference(self):
        self.filter.current(0)
        self.view.current(0)
        self.section='all'
        self.populate('all')
        index=next(i for i,c in enumerate(self.visible) if any(not x.passed for x in self.results.get(c.key,[])))
        self.listbox.selection_clear(0,'end')
        self.listbox.selection_set(index)
        self.listbox.activate(index)
        self.listbox.see(index)
        self.draw()

    def draw(self):
        c=self.current()
        d,p=c.design,c.design['parts']
        checks=self.results.get(c.key)
        clear(self.body.body)
        self.body.cv.yview_moveto(0)
        f=box(self.body.body)
        f.pack(fill='x',padx=16,pady=15)
        txt(f,c.reference,13,TEAL,True).pack(anchor='w')
        txt(f,d['title'],17,INK,True,wraplength=505).pack(anchor='w',pady=(5,5))
        txt(f,f"{p['vg']['v']:g} V in    /    {p['load']['vo']*(-1 if d['top']=='bb' else 1):.5g} V out    /    {p['load']['io']:.5g} A    /    {p['control']['fs']:g} kHz",13,SUB).pack(anchor='w',pady=(0,12))
        if checks:
            for x in checks:
                if not x.passed and self.shown(x):
                    if x.error:
                        note(f,x.error,True)
                    else:
                        t=x.target
                        which=x.key if not t else t['reference']+'   ·   '+x.method+' '+t['channel']+'   ·   '+METRICS[t['metric']]
                        unit=(' '+t['unit']) if t else ''
                        note(f,f'{which}   ·   Book {x.expected:g}{unit} ± {x.tolerance:g}{unit}. Studio {x.actual:.8g}{unit}. Difference {x.actual-x.expected:+.6g}{unit}.',True)
        if c.note:note(f,c.note)
        if self.section!='base' and self.references[c.key]:
            txt(f,'Frequency response',15,INK,True).pack(anchor='w',pady=(8,4))
            note(f,'A table value uses half its last digit. Graph readings have a separate tolerance. The CSV includes the source page and notes for each point.')
            # Separate tables by page to keep the columns legible on small screens.
            groups={}
            for i,t in enumerate(self.references[c.key]):
                groups.setdefault((t['reference'],t['origin']),[]).append((i,t))
            for (ref,origin),entries in groups.items():
                txt(f,ref+'    ·    '+origin,12,TEAL,True).pack(anchor='w',pady=(8,0))
                g=box(f,PAPER,highlightbackground=LINE,highlightthickness=1)
                g.pack(fill='x',pady=(5,8))
                weights=[34,12,15,16,13,10]
                row(g,['Response','Hz','Book','Studio','± Tol.','Test'],weights,True,pad=7,px=4)
                separator(g)
                for j,(i,t) in enumerate(entries):
                    name={'pocket':'Analytical','refined':'Refined','exact':'Exact'}[t['method']]+' '+t['channel']
                    kind=t['metric']
                    suffix={'fp':'pole, Hz','fz':'ESR, Hz','frz':'RHP, Hz','kdc':'Kdc','real':'real','imag':'imag'}.get(kind,t['unit'])
                    label=name+' '+suffix
                    hz='—' if kind in ('fp','fz','frz','kdc') else f"{t['f']:g}" if t['f'] else 'DC'
                    test=checks[len(c.expected)+i] if checks else None
                    actual=f'{test.actual:.6g}' if test and test.actual is not None else '—'
                    state='—' if not test else 'Pass' if test.passed else 'Fail'
                    row(g,[label,hz,f"{t['value']:g}",actual,f"{t['tol']:.3g}",state],weights,stripe=j%2,
                        accent=SUB if not test else TEAL if test.passed else WARN,pad=6,px=4)
        if self.section!='freq' and c.expected:
            txt(f,'Operating point and stresses',15,INK,True).pack(anchor='w',pady=(8,4))
            g=box(f,PAPER,highlightbackground=LINE,highlightthickness=1)
            g.pack(fill='x',pady=(7,8))
            weights=[36,17,20,16,11]
            row(g,['Quantity','Book','Studio','± Tol.','Test'],weights,True,pad=8,px=6)
            separator(g)
            for i,(key,(x,tol)) in enumerate(c.expected.items()):
                name,unit,scale=quantity(key,d)
                if unit:name+=' ('+unit+')'
                ref=display(d,key,x,7,False)
                actual=display(d,key,checks[i].actual,7,False) if checks else '—'
                delta='exact' if isinstance(x,bool) else display(d,key,tol,3,False)
                state='—' if checks is None else ('Pass' if checks[i].passed else 'Fail')
                row(g,[name,ref,actual,delta,state],weights,stripe=i%2,
                    accent=SUB if not checks else TEAL if checks[i].passed else WARN,pad=7,px=6)
            note(f,'Defined ratios use a numerical tolerance. Exact duty and exact switch checks use the event model. Other rows use the analytical operating point, network or nominal waveform.')

    def start(self):
        if self.pending is not None:return
        clear(self.actions)
        button(self.actions,'Stop',self.stop,'top',13,14,7).pack(side='right')
        self.results={}
        self.queue=list(self.all)
        clear(self.review)
        txt(self.review,'Checks always use the published inputs.',12,SUB).pack(side='left')
        for i in range(len(self.visible)):
            self.listbox.itemconfigure(i,foreground=INK,background=PAPER,selectbackground=MINT)
        self.draw()
        self.status.configure(text='Calculating…',fg='#9cebd8')
        self.pending=self.window.after(1,self.next_case)

    def next_case(self):
        self.pending=None
        c=self.queue.pop(0)
        self.results[c.key]=compare(c)
        if c in self.visible:
            self.paint(self.visible.index(c),c)
            if c.key==self.current().key:self.draw()
        total=sum(len(v) for v in self.results.values())
        passed=sum(x.passed for v in self.results.values() for x in v)
        self.status.configure(text=f'{passed} / {total} passed    ·    {len(self.results)} / {len(self.all)} cases',
                              fg='#9cebd8' if passed==total else '#ffc798')
        if self.queue:self.pending=self.window.after(1,self.next_case)
        else:self.stop()

    def stop(self):
        if self.pending is not None:
            self.window.after_cancel(self.pending)
            self.pending=None
            self.status.configure(text=f'Stopped after {len(self.results)} cases')
        clear(self.actions)
        button(self.actions,'Run all',self.start,'top',13,12,7).pack(side='right')
        diffs=sum(not x.passed for batch in self.results.values() for x in batch)
        if diffs:
            clear(self.review)
            button(self.review,'Review '+str(diffs)+(' difference' if diffs==1 else ' differences'),self.review_difference,'danger').pack()
        if self.results:button(self.actions,'Export CSV…',self.export,'top',13,12,7).pack(side='right',padx=8)

    def export(self):
        data=csv_text((c,self.results[c.key]) for c in self.all if c.key in self.results)
        save_csv(self.window,'Converter_Studio_book_checks.csv',data)

    def close(self):
        if self.pending is not None:self.window.after_cancel(self.pending)
        self.window.grab_release()
        self.window.destroy()
        self.app.book=None

    def open_case(self,plot=False):
        d=self.current().design
        self.close()
        if self.app.use_example(d) and plot:
            self.app.analyze()
            if self.app.results:
                self.app.results.select('Bode plots')
                v=self.app.results.frequency
                from frequency import combinations
                opts=combinations(d,v.r,v.ch)
                if ('pocket','exact') in opts:
                    v.switch('models',('pocket','exact'))
