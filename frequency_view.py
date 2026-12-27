"""Native frequency workspace. Worker threads only touch numerical data."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import threading
from tkinter import filedialog,messagebox
from ui import (tk,txt,box,button,combo,clear,ft,separator,INK,MINT,SUB,LINE,
                TEAL,WASH,WARN,PAPER)
from bode_view import BodeView,_parse_hz,_hz
from math_view import MathView,event_equation,tex_document
from symbolic import transfer
from frequency import (channels,combinations,methods,explanation,sweep,
                       frequency_grid,UNITS,LABELS)
from event_response import event_note
import design

_POOL=ThreadPoolExecutor(max_workers=1,thread_name_prefix='converter_response')
_CACHE=threading.local()


def _worker(doc,args,stop):
    from analysis import analyze
    if getattr(_CACHE,'doc',None)!=doc:
        _CACHE.result=analyze(doc)
        _CACHE.doc=doc
    return sweep(doc,_CACHE.result,*args,cancel=stop)


class FrequencyView(tk.Frame):
    def __init__(self,parent,results):
        super().__init__(parent,bg=PAPER)
        self.results=results
        self.d,self.r=results.d,results.r
        self.fs=self.r.values['Fs']
        self.ch='Gvc'
        self.at='load'
        self.models=('pocket',)
        self.eq_method='pocket'
        self.span=self.defaults()
        saved=getattr(results.app,'frequency_settings',None)
        if saved:
            ch,models,at,eq,span=saved
            if ch in channels(self.d,self.r):
                self.ch,self.models,self.at,self.eq_method=ch,models,at,eq
            if span is not None:
                self.span=span
        self.pending=self.pending_id=self.cancel=None
        self.data=self.expr=self.cache_key=None
        self.toolbar=box(self,WASH)
        self.toolbar.pack(fill='x')
        separator(self)
        self.body=box(self)
        self.body.pack(fill='both',expand=True)
        self.plot=BodeView(self.body)
        self.math=self.notice=None
        self.bind('<Destroy>',self.destroyed)

    def defaults(self):
        return min(10.,self.fs/10000),.499*self.fs,401

    def destroyed(self,event):
        if event.widget is self:
            self.stop()

    def stop(self):
        if self.cancel:
            self.cancel.set()
        if self.pending:
            self.pending.cancel()
        if self.pending_id:
            self.after_cancel(self.pending_id)
        self.pending=self.pending_id=self.cancel=None

    def switch(self,what,value):
        if what=='ch':
            self.ch=value
        elif what=='at':
            self.at=value
        elif what=='models':
            self.models=value
            self.eq_method=value[0]
        elif what=='eq':
            self.eq_method=value
            if value not in self.models:
                self.models=(value,)
        self.show(self.page)

    def show(self,page):
        self.page=page
        self.stop()
        self.plot.pack_forget()
        for w in (self.math,self.notice):
            if w is not None:
                w.destroy()
        self.math=self.notice=None
        self.expr=None
        clear(self.toolbar)
        row=box(self.toolbar)
        row.pack(fill='x',padx=12,pady=7)
        def pick(key,items,value,width):
            field=combo(row,items,value,lambda v:self.switch(key,v),width)
            field.pack(side='left',padx=(0,8))
            return field
        self.channel_pick=pick('ch',channels(self.d,self.r),self.ch,25)
        self.node_pick=self.method_pick=None
        if 'lf' in self.d['parts'] and self.ch in ('Gvc','Gvg','Zo'):
            self.node_pick=pick('at',{'load':'Load','first':'First bank'},self.at,10)
        else:
            self.at='load'
        options=combinations(self.d,self.r,self.ch,self.at)
        if not options:
            self.message(explanation(self.d,self.r,self.ch,(),self.at))
            self.status('Choose another response or adjust the schematic.')
            return
        if self.models not in options:
            self.models=next(iter(options))
            self.eq_method=self.models[0]
        if self.eq_method not in self.models:
            self.eq_method=self.models[0]
        def act(label,fun,primary=False):
            button(row,label,fun,'primary' if primary else 'regular',12,10,7).pack(side='right',padx=(6,0))
        self.results.app.frequency_settings=(self.ch,self.models,self.at,self.eq_method,
                                             None if self.span==self.defaults() else self.span)
        if page=='Equations':
            opts=methods(self.d,self.r,self.ch,self.at)
            self.method_pick=pick('eq',opts,self.eq_method,14)
            act('Save LaTeX…',lambda:self.export('tex'),True)
            act('Copy text',self.copy_text)
            self.equation()
        else:
            self.method_pick=pick('models',options,self.models,19)
            act('CSV…',lambda:self.export('csv'),True)
            act('SVG…',lambda:self.export('svg'))
            act('Sweep…',self.sweep_dialog)
            self.calculate()

    def status(self,text):
        if self.results.active==self.page:
            self.results.app.status(text)

    def message(self,value,loading=False):
        if self.notice is not None:
            self.notice.destroy()
        self.notice=box(self.body,WASH)
        self.notice.pack(fill='both',expand=True)
        center=box(self.notice,PAPER,highlightthickness=1,highlightbackground=LINE)
        center.place(relx=.5,rely=.5,anchor='center')
        txt(center,'Calculating the frequency response…' if loading else 'Response unavailable',
            16,TEAL if loading else WARN,True).pack(anchor='w',padx=24,pady=(20,8))
        txt(center,value,14,SUB,wraplength=580).pack(anchor='w',padx=24,pady=(0,20))

    def equation(self):
        exact=self.eq_method=='exact'
        try:
            t=(event_equation(self.ch,self.at) if exact else
               transfer(self.d,self.r,self.ch,self.eq_method,self.at))
            note=(event_note(self.d,self.r,self.ch,self.at) if exact else
                  explanation(self.d,self.r,self.ch,(self.eq_method,),self.at))
            self.expr=t
            self.math=MathView(self.body,t,note)
            self.math.pack(fill='both',expand=True)
            self.status('Event response from the periodic state equation.' if exact else
                        'The plot evaluates these expressions at s = j 2π f. Parameter values use SI units.')
        except (ValueError,ArithmeticError) as exc:
            self.message(str(exc))

    def calculate(self):
        key=self.ch,self.models,self.at,*self.span
        if key==self.cache_key and self.data:
            self.show_data(self.data,key,True)
            return
        self.data=self.cache_key=None
        if 'exact' not in self.models:
            try:
                self.show_data(sweep(self.d,self.r,*key),key)
            except (ValueError,RuntimeError,ArithmeticError) as exc:
                self.message(str(exc))
                self.status('Check the frequency range and model limits.')
            return
        self.message('The exact model follows switching events at each frequency. You can change the selection during this calculation.',True)
        self.status('Calculating '+str(self.span[-1])+' frequency points…')
        self.cancel=threading.Event()
        self.pending=_POOL.submit(_worker,deepcopy(self.d),key,self.cancel)
        self.pending_id=self.after(35,lambda:self.poll(key))

    def poll(self,key):
        self.pending_id=None
        if not self.pending.done():
            self.pending_id=self.after(45,lambda:self.poll(key))
            return
        job=self.pending
        self.pending=self.cancel=None
        try:
            data=job.result()
        except Exception as exc:
            self.message(str(exc))
            self.status('The selected model could not be evaluated. Try another model or operating point.')
        else:
            self.show_data(data,key)

    def show_data(self,data,key,reuse=False):
        if self.notice is not None:
            self.notice.destroy()
            self.notice=None
        if not reuse:
            self.plot.set_data(data.hz,data.responses,unit=UNITS[self.ch],title=self.ch,fs=self.fs)
        self.data,self.cache_key=data,key
        self.plot.pack(fill='both',expand=True)
        note=data.notes[0]
        if self.span[1]>self.fs/2 and 'lg' not in self.d['parts'] and self.ch not in ('Hs','Zs'):
            note='Above Fs/2 this is the injected-frequency response. Sidebands are excluded.'
        if len(data.hz)!=self.span[2] and 'lg' not in self.d['parts']:
            note='Extra samples bracket clock harmonics. Probe values between samples are interpolated.'
        self.status(f'{len(data.hz)} points   ·   '+note)

    def sweep_dialog(self):
        win=tk.Toplevel(self,bg=PAPER)
        win.transient(self.winfo_toplevel())
        win.title('Frequency sweep')
        win.resizable(False,False)
        outer=box(win)
        outer.pack(padx=21,pady=19)
        txt(outer,'Logarithmic sweep',18,INK,True).pack(anchor='w')
        txt(outer,'Fs = '+_hz(self.fs)+'    ·    Fs/2 = '+_hz(self.fs/2),13,TEAL).pack(anchor='w',pady=(5,12))
        fields=[]
        for name in ['Start frequency','Stop frequency','Samples']:
            row=box(outer)
            row.pack(fill='x',pady=4)
            txt(row,name,14).pack(side='left')
            e=tk.Entry(row,font=ft(14),relief='flat',highlightbackground=LINE,highlightcolor=TEAL,
                       highlightthickness=1,width=16,bd=5,fg=INK)
            e.pack(side='right')
            fields.append(e)
        def populate(span):
            for field,value in zip(fields,span):
                field.delete(0,'end')
                field.insert(0,f'{value:.12g}')
        populate(self.span)
        txt(outer,'Use Hz, kHz or MHz and 31 to 5001 samples. The sweep adds points around clock harmonics and avoids the singularities.',12,SUB,wraplength=350).pack(anchor='w',pady=(9,6))
        error=txt(outer,'',12,WARN,wraplength=345)
        error.pack(anchor='w')
        def submit(e=None):
            try:
                span=_parse_hz(fields[0].get()),_parse_hz(fields[1].get()),int(fields[2].get())
                frequency_grid(*span,self.fs,self.d['top'] in ('bridge','push'))
            except (ValueError,OverflowError) as exc:
                error.configure(text='Enter a whole number of samples.' if 'int()' in str(exc) else str(exc))
                return
            self.span=span
            win.destroy()
            self.show('Bode plots')
        row=box(outer)
        row.pack(fill='x',pady=(8,0))
        button(row,'Defaults',lambda:populate(self.defaults()),'light').pack(side='left')
        button(row,'Apply',submit,'primary').pack(side='right')
        button(row,'Cancel',win.destroy).pack(side='right',padx=6)
        win.update_idletasks()
        win.geometry('+%d+%d'%(max(0,self.winfo_rootx()+(self.winfo_width()-win.winfo_width())//2),
                               max(0,self.winfo_toplevel().winfo_rooty()+(self.winfo_toplevel().winfo_height()-win.winfo_height())//2)))
        win.grab_set()
        win.bind('<Return>',submit)
        win.bind('<Escape>',lambda e:win.destroy())
        fields[0].select_range(0,'end')
        fields[0].focus_set()

    def copy_text(self):
        if self.expr:
            self.clipboard_clear()
            self.clipboard_append(self.expr.text())
            self.status('Copied transfer function, definitions and SI parameter values.')

    def export(self,kind):
        if kind!='tex' and self.data is None:
            self.status('Choose a valid response and let the calculation finish before exporting.')
            return
        if kind=='tex' and not self.expr:
            return
        name={'csv':'Bode samples','svg':'Bode plot','tex':'LaTeX document'}[kind]
        path=filedialog.asksaveasfilename(parent=self,initialfile=f"{self.d['top']}_{self.ch}.{kind}",
                title='Export '+name,defaultextension='.'+kind,filetypes=[(name,'*.'+kind)])
        if not path:
            return
        content={'csv':lambda:self.data.csv(),'svg':self.plot.svg,
                 'tex':lambda:tex_document(self.expr)}[kind]()
        try:
            design.save_file(path,content)
            self.status('Exported '+name+' to '+path)
        except OSError as exc:
            messagebox.showerror('Export failed',str(exc),parent=self)
