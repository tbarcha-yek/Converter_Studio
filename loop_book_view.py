"""Interactive, read-only verification of the worked voltage-loop designs."""
from concurrent.futures import ThreadPoolExecutor
from math import log10
from tkinter import filedialog, messagebox

import design
from loop_cases import loop_cases
from loop_settings import attach, TAPS
from results_view import note, row
from ui import (tk, ttk, Pane, box, txt, button, clear, combo, ft, separator,
                INK, LINE, MINT, PAPER, SUB, TEAL, WARN, WASH)
from verify_loops import preview_case, verify_case, write_csv


# Only data crosses the thread boundary. Closing or stopping the dialog
# detaches the current solve and leaves no other cases queued in the worker.
_POOL=ThreadPoolExecutor(max_workers=1,thread_name_prefix='converter_examples')


def _value(value,precision=7):
    if value is None:return '—'
    if isinstance(value,bool):return 'Stable' if value else 'Unstable'
    return f'{value:.{precision}g}'


def _printed(r):
    """Retain significant trailing decimals after converting to display units."""
    if not r.tolerance:return _value(r.expected)
    places=max(0,-round(log10(2*r.tolerance)))
    return f'{r.expected:.{places}f}'


class LoopExamples:
    def __init__(self,app):
        self.app=app
        self.all=loop_cases()
        self.results={}
        self.queue=[]
        self.pending=self.timer=self.checking=None
        self.visible=[]
        win=self.window=tk.Toplevel(app.root,bg=PAPER)
        win.title('Voltage-loop examples   —   Converter Studio')
        win.transient(app.root)
        width=min(win.winfo_screenwidth()-16,1190)
        height=min(win.winfo_screenheight()-80,812)
        x=max(0,(win.winfo_screenwidth()-width)//2)
        y=max(0,(win.winfo_screenheight()-height)//2-10)
        win.geometry(f'{width}x{height}+{x}+{y}')
        win.minsize(min(width,900),min(height,530))
        win.protocol('WM_DELETE_WINDOW',self.close)
        win.bind('<Escape>',lambda e:self.close())
        win.bind('<Destroy>',self._destroyed)
        head=box(win,INK)
        head.pack(fill='x')
        bar=box(head)
        bar.pack(fill='x',padx=16,pady=12)
        txt(bar,'Loop examples',19,PAPER,True).pack(side='left')
        button(bar,'Close',self.close,'top',13,12,7).pack(side='right')
        self.actions=box(bar)
        self.actions.pack(side='right',padx=(0,7))
        self.status=txt(bar,'',13,'#9cebd8',True)
        self.status.pack(side='left',padx=17)
        footer=box(win,PAPER)
        footer.pack(side='bottom',fill='x')
        separator(footer)
        bottom=box(footer)
        bottom.pack(fill='x',padx=16,pady=10)
        button(bottom,'Open in Studio  →',self.open_case,'primary').pack(side='right')
        self.review=box(bottom)
        self.review.pack(side='left',padx=(0,10))
        txt(bottom,'Open an editable copy with the published controller settings.',12,SUB).pack(side='left')
        left=box(win,PAPER,width=328)
        left.pack(side='left',fill='y')
        left.pack_propagate(False)
        self.filter=combo(left,{'all':'All converter families',**design.NAMES},'all',self.populate)
        self.filter.pack(fill='x',padx=12,pady=11)
        self.count=txt(left,'',12,SUB,True)
        self.count.pack(fill='x',padx=14,pady=(0,8))
        separator(left)
        self.listbox=tk.Listbox(left,font=ft(13),bg=PAPER,fg=INK,relief='flat',bd=0,
            highlightthickness=0,activestyle='none',selectbackground=MINT,
            selectforeground=TEAL,exportselection=False)
        sb=ttk.Scrollbar(left,command=self.listbox.yview)
        sb.pack(side='right',fill='y')
        self.listbox.configure(yscrollcommand=sb.set)
        self.listbox.pack(side='left',fill='both',expand=True)
        self.listbox.bind('<Configure>',lambda e:self.listbox.see('active'))
        self.listbox.bind('<<ListboxSelect>>',lambda e:self.draw())
        self.listbox.bind('<Double-Button-1>',lambda e:self.open_case())
        self.listbox.bind('<Return>',lambda e:self.open_case())
        box(win,LINE,width=1).pack(side='left',fill='y')
        self.body=Pane(win,WASH,1030)
        self.body.pack(fill='both',expand=True)
        self.populate('all')
        app.book=self
        win.grab_set()
        self.listbox.focus_set()
        self.start(selected=True)

    def populate(self,top):
        self.visible=[c for c in self.all if top=='all' or c.design['top']==top]
        self.count.configure(text=f'{len(self.visible)} worked designs')
        self.listbox.delete(0,'end')
        for i,c in enumerate(self.visible):
            self.listbox.insert('end','   '+c.title)
            self.paint(i,c)
        self.select(0)

    def select(self,i):
        self.listbox.selection_clear(0,'end')
        self.listbox.selection_set(i)
        self.listbox.activate(i)
        self.listbox.see(i)
        self.draw()

    def paint(self,i,c):
        records=self.results.get(c.key)
        flagged=records and any(not a.passed for a in records)
        color=WARN if flagged else TEAL if records else INK
        self.listbox.itemconfigure(i,foreground=color,background='#fff1e7' if flagged else PAPER,
            selectforeground=WARN if flagged else TEAL,selectbackground='#fce4d5' if flagged else MINT)

    def current(self):
        index=self.listbox.curselection()
        return self.visible[index[0] if index else 0]

    def review_difference(self):
        key=self.current().key
        at=next(i for i,c in enumerate(self.all) if c.key==key)
        ids=[i for i,c in enumerate(self.all) if any(not a.passed for a in self.results.get(c.key,()))]
        self.filter.current(0)
        self.populate('all')
        self.select(next((i for i in ids if i>at),ids[0]))

    def draw(self,reset=True):
        case=self.current()
        d,p,s=case.design,case.design['parts'],case.settings
        clear(self.body.body)
        if reset:self.body.cv.yview_moveto(0)
        f=box(self.body.body)
        f.pack(fill='x',padx=16,pady=14)
        txt(f,case.reference,13,TEAL,True,wraplength=500).pack(anchor='w')
        txt(f,case.title,18,INK,True,wraplength=500).pack(anchor='w',pady=(5,4))
        out=(-1 if d['top']=='bb' else 1)*p['load']['vo']
        txt(f,f"{p['vg']['v']:g} V in    /    {out:.5g} V out    /    {p['load']['io']:.5g} A    /    {p['control']['fs']:g} kHz",
            13,SUB).pack(anchor='w',pady=(0,12))
        controller=box(f,PAPER,highlightbackground=LINE,highlightthickness=1)
        controller.pack(fill='x',pady=(0,9))
        opto=s.get('opto')
        taps=TAPS[s['sense']]+' feedback'
        if s['sense']=='split':
            taps+=f"    ·    k = {s['k']:g}    ·    τ = {1e6*s['tau']:g} µs"
        title=('TL431 + optocoupler    /    Equivalent Type II' if opto else 'Type II    /    '+taps)
        txt(controller,title,13,TEAL,True).pack(anchor='w',padx=12,pady=(10,0))
        values=box(controller)
        values.pack(fill='x',padx=12,pady=(8,10))
        fields=[('Integrator ωI',f"{s['wi']:.7g} rad/s"),('Zero',f"{s['fz']:.6g} Hz"),
                ('Pole',f"{s['fp']:.6g} Hz")]
        if opto:
            fields.extend([('CTR',f"{opto['CTR']:.5g} ×"),('RLED',f"{opto['RLED']:.5g} Ω"),
                           ('C1',f"{opto['C1']*1e9:.5g} nF"),('Ru',f"{opto['Ru']*1e-3:.5g} kΩ"),
                           ('Rpu',f"{opto['Rpu']*1e-3:.5g} kΩ")])
        else:
            fields.append(('R1',f"{s['r1']/1e3:.5g} kΩ"))
        for i,(label,value) in enumerate(fields):
            y,x=divmod(i,4)
            values.columnconfigure(x,weight=1,uniform='settings')
            txt(values,label,12,SUB).grid(row=2*y,column=x,sticky='w',pady=(7 if y else 0,0))
            txt(values,value,13,INK,True).grid(row=2*y+1,column=x,sticky='w',pady=(2,0))
        if case.note:note(f,case.note)
        records=self.results.get(case.key)
        if records:
            flagged=[r for r in records if not r.passed]
            state=f'{len(records)-len(flagged)} of {len(records)} passed'
            color=WARN if flagged else TEAL
            for error in dict.fromkeys(r.error for r in records if r.error):
                note(f,error,True)
            for r in flagged:
                if not r.error and r.actual is not None and not isinstance(r.expected,bool):
                    suffix=' '+r.unit if r.unit else ''
                    delta=r.actual-r.expected
                    side='below' if delta<0 else 'above'
                    offset=abs(delta)-r.tolerance
                    note(f,f'{r.label} is {offset:.4g}{suffix} {side} the rounding interval '
                           f'of {_value(r.expected-r.tolerance)} to {_value(r.expected+r.tolerance)}{suffix}. '
                           f'The difference from the printed value is {delta:+.6g}{suffix}.',True)
        else:
            state='Calculating…' if case==self.checking else 'Ready to check'
            color=TEAL if case==self.checking else SUB
        title=box(f)
        title.pack(fill='x',pady=(7,6))
        txt(title,'Book comparison',15,INK,True).pack(side='left')
        txt(title,state,13,color,True).pack(side='right')
        table=box(f,PAPER,highlightbackground=LINE,highlightthickness=1)
        table.pack(fill='x')
        weights=[37,17,18,16,12]
        row(table,['Quantity','Book','Studio','± Tol.','Test'],weights,True,pad=8,px=6)
        separator(table)
        for i,r in enumerate(records or preview_case(case)):
            label=('Cycle stability' if r.key=='stable' else r.label)+(' ('+r.unit+')' if r.unit else '')
            tol='exact' if isinstance(r.expected,bool) else _value(r.tolerance,4)
            flag='—' if not records else 'Pass' if r.passed else 'Flag'
            row(table,[label,_printed(r),_value(r.actual),tol,flag],weights,stripe=i%2,
                accent=SUB if not records else TEAL if r.passed else WARN,pad=7,px=6)
        help_text='Numeric tolerances are half the last printed digit. A pass means agreement with the book, including an expected instability.'
        if any(k.startswith('tm_') for k in case.expected):
            help_text+=' Tm is the analyzer reading. Tv is the ordinary loop gain.'
        tx=txt(f,help_text,12,SUB,wraplength=465)
        tx.pack(fill='x',pady=(10,0))
        tx.bind('<Configure>',lambda e:tx.configure(wraplength=max(250,e.width-4)))

    def start(self,selected=False):
        if self.pending is not None:return
        self.queue=[self.current()] if selected else list(self.all)
        for c in self.queue:self.results.pop(c.key,None)
        for i,c in enumerate(self.visible):self.paint(i,c)
        clear(self.actions)
        clear(self.review)
        button(self.actions,'Stop',self.stop,'top',13,12,7).pack(side='right')
        self._next()
        self.draw(reset=False)

    def _next(self):
        case=self.checking=self.queue.pop(0)
        self.status.configure(text='Checking '+case.title+'…',fg='#9cebd8')
        self.pending=_POOL.submit(verify_case,case)
        self.timer=self.window.after(35,self._poll)

    def _poll(self):
        self.timer=None
        if not self.pending.done():
            self.timer=self.window.after(35,self._poll)
            return
        case=self.checking
        try:
            self.results[case.key]=self.pending.result()
        except Exception as exc:
            self.stop()
            messagebox.showerror('Could not check '+case.title,str(exc),parent=self.window)
            return
        self.pending=self.checking=None
        if case in self.visible:self.paint(self.visible.index(case),case)
        if not self.queue:
            self.stop()
            return
        self._next()
        if self.current() in (case,self.checking):self.draw(reset=False)
        self.status.configure(text=f'Checking {len(self.results)+1} / {len(self.all)}    ·    {self.checking.title}')

    def _cancel(self):
        if self.timer is not None:self.window.after_cancel(self.timer)
        if self.pending is not None:self.pending.cancel()
        self.timer=self.pending=self.checking=None
        self.queue=[]

    def stop(self):
        stopped=bool(self.pending)
        self._cancel()
        clear(self.actions)
        clear(self.review)
        total=sum(len(batch) for batch in self.results.values())
        flagged=sum(not r.passed for batch in self.results.values() for r in batch)
        state=f'{total-flagged} / {total} passed    ·    {len(self.results)} / {len(self.all)} designs'
        if stopped:state=f'Stopped    ·    {total-flagged} / {total} passed' if total else 'Stopped'
        self.status.configure(text=state,fg='#ffc798' if flagged else '#9cebd8')
        if flagged:
            button(self.review,'Review '+str(flagged)+(' flag' if flagged==1 else ' flags'),
                   self.review_difference,'danger').pack()
        if self.results:
            button(self.actions,'Export CSV…',self.export,'top',13,10,7).pack(side='right')
        button(self.actions,'Run all',self.start,'top',13,10,7).pack(side='right',padx=7)
        button(self.actions,'Check selected',lambda:self.start(True),'top',13,10,7).pack(side='right')
        self.draw(reset=False)

    def export(self):
        path=filedialog.asksaveasfilename(parent=self.window,initialfile='Converter_Studio_loop_checks.csv',
            defaultextension='.csv',filetypes=[('CSV table','*.csv')])
        if path:
            try:write_csv(path,[r for c in self.all for r in self.results.get(c.key,())])
            except OSError as exc:messagebox.showerror('Export failed',str(exc),parent=self.window)

    def _destroyed(self,event):
        if event.widget is self.window:
            self._cancel()
            if self.app.book is self:self.app.book=None

    def close(self):
        self._cancel()
        self.window.grab_release()
        self.window.destroy()

    def open_case(self):
        c=self.current()
        doc=attach(c.design,c.settings)
        self.window.grab_release()
        self.window.withdraw()
        if not self.app.use_example(doc):
            self.window.deiconify()
            self.window.grab_set()
            self.window.lift()
            self.listbox.focus_set()
            return
        self.close()
        self.app.analyze()
        if self.app.results:
            self.app.results.select('Voltage loop')
            if 'tm_fc' in c.expected:self.app.results.loop.show('Tm')
