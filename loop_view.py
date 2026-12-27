"""Interactive Type II design and gain plots. Only the UI thread owns Tk objects."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import math
from tkinter import filedialog,messagebox

from ui import (tk,box,txt,button,combo,clear,Pane,separator,ft,INK,LINE,PAPER,
                WASH,SUB,TEAL,MINT,WARN)
from bode_view import BodeView
from loop_settings import TAPS, OPTO, stored, same_controller
from loop_design import proposal, components, from_components, placement_warning
from loop_analysis import calculate,plot_data
from loop_details import stability,network,freq,fmt,part_label
from loop_report import report
import design

_POOL=ThreadPoolExecutor(max_workers=1,thread_name_prefix='voltage_loop')
MODES={'auto':'Automatic corners','gain':'Fixed zero and pole','phase':'Target phase margin',
       'manual':'Fixed Type II','rc':'Component values'}
VIEWS={'Tv':'Tv   ·   Voltage loop','Tm':'Tm   ·   Analyzer and folded gain',
       'A':'A   ·   Compensator','Zo':'Zo   ·   Closed output impedance',
       'Gvg':'Gvg   ·   Closed line response','Zin':'Zin   ·   Closed input impedance',
       'stability':'Stability details','network':'Compensator circuit'}
FIELDS={'target':('Target fc','Hz',1),'pm':('Target PM','°',1),
        'fz':('Zero','Hz',1),'fp':('Pole','Hz',1),'wi':('ωI','rad/s',1),
        'r1':('R1','kΩ',.001),'r2':('R2','kΩ',.001),'c1':('C1','nF',1e9),
        'c2':('C2','pF',1e12),'k':('Split k','',1),'tau':('Split τ','µs',1e6)}
ORDER={'auto':['target','r1'],'gain':['target','fz','fp','r1'],
       'phase':['target','pm','r1'],'manual':['wi','fz','fp','r1'],
       'rc':['r1','r2','c1','c2']}
EXPLAIN={'auto':'Estimate corners from the plant and set gain at the target.',
         'gain':'Set the integrator gain for unity at the target.',
         'phase':'Center the phase lead at the target, then set gain.',
         'manual':'Keep the same controller as the operating point changes.',
         'rc':'Recover the pole, zero and gain from fitted components.'}


ISOLATED={'opto':'TL431 + optocoupler','opto_design':'Size TL431 network'}
FIELDS.update(RLED=('RLED','Ω',1),Ru=('Ru','kΩ',.001),Rpu=('Rpu','kΩ',.001),
              CTR=('CTR','×',1),C1=('C1','nF',1e9))
ORDER.update(opto=['CTR','RLED','C1','Ru','Rpu'],opto_design=['target','fz','CTR','Ru','Rpu'])
EXPLAIN.update(opto='Output-fed LED. Enter 0.5 for a current-transfer ratio of 50%.',
               opto_design='Size RLED and C1 at the selected CTR. Check the fitted parts at both CTR limits.')


class LoopView(tk.Frame):
    def __init__(self,parent,results):
        super().__init__(parent,bg=PAPER)
        self.results,self.app=results,results.app
        self.pending=self.job_id=self.data=self.curves=None
        self.cache={}
        self.view='Tv'
        self.warning=placement_warning(results.d,results.r)
        self.p=stored(results.d)
        self.mode='manual' if self.p else 'auto'
        self.p=self.p or proposal(results.d,results.r)
        self.opts=self.p.get('opto',dict(OPTO))
        self.modes=dict(MODES)
        if results.d['top'] in design.ISOLATED and ('lf' not in results.d['parts'] or 'opto' in self.p):
            self.modes.update(ISOLATED)
        if 'opto' in self.p:self.mode='opto'
        self.views=dict(VIEWS)
        self.sense=self.p['sense']
        self.build()
        self.form()
        self.solve()

    def build(self):
        strip=box(self,INK)
        strip.pack(fill='x')
        self.cards=[]
        for i,title in enumerate(['Cycle stability','Tv crossover','Phase margin','Gain margin','Peak |λ|']):
            strip.columnconfigure(i,weight=1,uniform='card')
            cell=box(strip)
            cell.grid(row=0,column=i,sticky='nsew',padx=(16,0),pady=11)
            if i<4:box(cell,'#385063',width=1).pack(side='right',fill='y')
            head=txt(cell,title,12,'#bed1dc')
            head.pack(anchor='w')
            value=txt(cell,'—',18,PAPER,True)
            value.pack(anchor='w',pady=(3,0))
            self.cards.append((head,value))
        outer=box(self,PAPER,width=256)
        outer.pack(side='left',fill='y')
        outer.pack_propagate(False)
        box(self,LINE,width=1).pack(side='left',fill='y')
        actions=box(outer)
        actions.pack(side='bottom',fill='x')
        separator(actions)
        self.buttons=box(actions)
        self.buttons.pack(fill='x',padx=12,pady=9)
        self.side=Pane(outer)
        self.side.pack(fill='both',expand=True)
        left=box(self.side.body)
        left.pack(fill='x',padx=13,pady=(11,0))
        row=box(left)
        row.pack(fill='x',pady=(0,6))
        txt(row,'TYPE II',12,TEAL,True).pack(side='left')
        self.state=txt(row,'',12,SUB,True)
        self.state.pack(side='right')
        self.selector=combo(left,self.modes,self.mode,self.change_mode)
        self.selector.pack(fill='x')
        if 'lf' in self.results.d['parts']:
            f=box(left)
            f.pack(fill='x',pady=(7,0))
            txt(f,'Feedback',12,SUB).pack(side='left')
            self.tap=combo(f,TAPS,self.sense,self.change_tap,10)
            self.tap.pack(side='right')
        self.fields=box(left)
        self.fields.pack(fill='x',pady=(6,0))
        self.summary=box(left)
        self.summary.pack(fill='x')
        right=box(self)
        right.pack(fill='both',expand=True)
        head=box(right)
        head.pack(fill='x',padx=10,pady=7)
        self.exports=box(head)
        self.exports.pack(side='right')
        button(head,'Loop examples',self.app.loop_examples,'regular',12,8,6).pack(side='right',padx=7)
        self.choose=combo(head,self.views,self.view,self.show,27)
        self.choose.pack(side='left')
        for title,key in [('Circuit','network'),('Stability','stability')]:
            button(head,title,lambda k=key:self.show(k),'light',12,7,6).pack(side='left',padx=(5,0))
        separator(right)
        self.panel=box(right,WASH)
        self.panel.pack(fill='both',expand=True)
        self.plot=BodeView(self.panel)
        self.details=Pane(self.panel,WASH,1150)
        self.message=txt(self.panel,'',14,SUB,wraplength=515)

    def form(self):
        # Compute only values used by this form. A sizing suggestion must never
        # overwrite the fitted pole/zero pair or invalidate a later manual form.
        equivalent={k:v for k,v in self.p.items() if k!='opto'}
        values={**equivalent,**self.opts}
        if self.mode=='rc':
            values.update(components(equivalent))
        if self.mode=='opto_design' and 'opto' not in self.p:
            values['fz']=proposal(self.app.doc,self.results.r)['fz']
        clear(self.fields)
        self.values={}
        self.initial={}
        for k in ORDER[self.mode]+(['k','tau'] if self.sense=='split' else []):
            label,unit,scale=FIELDS[k]
            row=box(self.fields)
            row.pack(fill='x',pady=3)
            txt(row,label,13,INK,width=9).pack(side='left')
            txt(row,unit,12,SUB,width=5).pack(side='right',padx=(4,0))
            v=tk.StringVar(self,value=f'{values[k]*scale:.10g}')
            self.initial[k]=(v.get(),values[k])
            e=tk.Entry(row,textvariable=v,width=8,font=ft(13),relief='flat',bd=5,fg=INK,
                       highlightthickness=1,highlightbackground=LINE,highlightcolor=TEAL,justify='right')
            e.pack(side='left',fill='x',expand=True)
            e.bind('<Return>',lambda event:self.solve())
            v.trace_add('write',self.changed)
            self.values[k]=v
        txt(self.fields,EXPLAIN[self.mode],12,SUB,wraplength=209).pack(anchor='w',pady=(6,5))
        if self.warning and self.mode=='auto':
            txt(self.fields,self.warning,12,WARN,wraplength=209).pack(anchor='w',pady=5)
        self.side.cv.yview_moveto(0)

    def read(self):
        raw={}
        for k,v in self.values.items():
            label,unit,scale=FIELDS[k]
            original,value=self.initial[k]
            try:
                n=value if v.get()==original else float(v.get())/scale
                if not math.isfinite(n) or n<=0:raise ValueError
            except (ValueError,OverflowError):
                raise ValueError(f'Enter a positive number for {label} in {unit or "the split network"}.') from None
            raw[k]=n
        p=dict(self.p,sense=self.sense)
        p.pop('opto',None)
        if self.mode in ISOLATED:
            return {**p,**{k:v for k,v in raw.items() if k not in OPTO},
                    'opto':{**self.opts,**{k:v for k,v in raw.items() if k in OPTO}}}
        if self.mode=='rc':
            return from_components({**p,**{k:raw[k] for k in ('tau','k') if k in raw}},
                                   *[raw[k] for k in ORDER['rc']])
        return {**p,**raw}

    def change_mode(self,key):
        if self.mode==key:return
        self.changed()
        self.mode=key
        self.selector.current(list(self.modes).index(key))
        if key in ISOLATED and self.app.doc['top']=='fly' and self.opts==OPTO:
            self.opts.update(RLED=120.,Ru=38300.,Rpu=2200.,C1=27e-9)
        self.form()

    def change_tap(self,key):
        old={k:v.get() for k,v in self.values.items()}
        self.sense=key
        self.tap.current(list(TAPS).index(key))
        self.form()
        for k,text in old.items():
            if k in self.values and self.values[k].get()!=text:self.values[k].set(text)
        self.changed()

    def changed(self,*args):
        self.stop()
        self.data=None
        self.cache.clear()
        self.cards_update('Edited')
        self.refresh_actions('Edited')
        self.status()
        self.notice('Select Calculate or press Enter to update the loop and control diagram.')

    def stop(self):
        if self.job_id:self.after_cancel(self.job_id)
        if self.pending:self.pending.cancel()
        self.pending=self.job_id=None

    def destroy(self):
        self.stop()
        super().destroy()

    def refresh_actions(self,state):
        self.state.config(text=state,fg=TEAL if state=='In project' else SUB)
        clear(self.buttons)
        button(self.buttons,'Calculate',self.solve,'primary',13,11,7).pack(side='left')
        active=self.data is not None and not same_controller(self.data.design,self.app.doc)
        button(self.buttons,'Apply to design',self.apply,'regular',13,9,7,active).pack(side='right')
        clear(self.summary)
        if self.data:
            separator(self.summary)
            txt(self.summary,'NETWORK',11,TEAL,True).pack(anchor='w',pady=(9,3))
            keys=['rled','c1','ru','rl','rpu'] if self.data.opto else ['r2','c1','c2','rh','ch']
            for k in keys:
                if k not in self.data.parts:continue
                row=box(self.summary)
                row.pack(fill='x',pady=2)
                txt(row,"RLED" if k=="rled" else k.capitalize(),13,SUB).pack(side='left')
                txt(row,part_label(k,self.data.parts[k]),13,INK,True).pack(side='right')
            if active:
                txt(self.summary,'Apply to design before saving the project.',12,WARN,wraplength=203).pack(anchor='w',pady=(8,0))

    def cards_update(self,status=None):
        m=self.data.metrics if self.data else {}
        st=m.get('stable')
        source='Tm' if self.view=='Tm' else 'Tv' if self.data and 'Tv' in self.data.series else 'Analytical'
        prefix='tm_' if source=='Tm' else ''
        self.cards[1][0].config(text=source+' crossover')
        values=[status or m.get('status','Unverified'),
                freq(m.get(prefix+'fc')),fmt(m.get(prefix+'pm'),'°'),
                fmt(m.get('gm'),' dB'),fmt(m.get('radius'),'',6)]
        color=PAPER if status else '#7ce4cd' if st else '#ffbc8f'
        for i,(_,label) in enumerate(self.cards):
            label.config(text=values[i],fg=PAPER if i else color)

    def notice(self,message,error=False):
        self.plot.pack_forget()
        self.details.pack_forget()
        self.curves=None
        clear(self.exports)
        self.message.config(text=message,fg=WARN if error else SUB)
        self.message.pack(expand=True,padx=20,pady=20)

    def solve(self):
        self.stop()
        self.data=None
        self.cache.clear()
        self.cards_update('Calculating…')
        self.refresh_actions('Calculating')
        self.notice('Solving the switching cycle and gain limits…')
        try:p=self.read()
        except (ValueError,ArithmeticError) as exc:
            self.fail(str(exc))
            return
        mode='manual' if self.mode in ('rc','opto') else self.mode
        self.pending=_POOL.submit(calculate,deepcopy(self.app.doc),p,mode)
        self.job_id=self.after(30,self.poll)

    def fail(self,message):
        self.cards_update('Check inputs')
        self.refresh_actions('Check inputs')
        self.notice(message,True)
        self.update_diagram()

    def poll(self):
        self.job_id=None
        if not self.pending.done():
            self.job_id=self.after(40,self.poll)
            return
        task=self.pending
        self.pending=None
        try:out=task.result()
        except Exception as exc:
            if self.data is None:self.fail(str(exc))
            else:self.notice(str(exc),True)
            return
        if self.data is None:
            self.data=out
            self.p=out.params
            self.views.clear()
            self.views.update(VIEWS)
            if out.opto:
                self.opts=out.params['opto']
                self.views.update(paths='LED and divider paths',feed='Feedback injection points')
            if self.view not in self.views:self.view='Tv'
            self.choose.config(values=list(self.views.values()))
            self.refresh_actions('In project' if same_controller(self.app.doc,out.design) else 'Preview')
            self.show(self.view)
            self.update_diagram()
        else:
            self.cache[self.view]=out
            self.display_plot(out)

    def apply(self):
        if not self.data:return
        editor=self.app.editor
        editor.set_document(deepcopy(self.data.design))
        editor.inspector.reset(editor.selected)
        self.results.d=self.app.doc
        self.mode='opto' if self.data.opto else 'manual'
        self.selector.current(list(self.modes).index(self.mode))
        self.form()
        self.refresh_actions('In project')
        self.update_diagram()
        self.app.status('Controller applied. Save the project to retain this network. Ctrl+Z undoes the change.')

    def update_diagram(self):
        if self.results.active=='Control diagram':self.results.refresh_diagram()

    def status(self):
        if self.results.active!='Voltage loop':return
        if self.data is None:
            text='Calculate to preview the network. Apply to design keeps the controller fixed when the power stage changes.'
        elif self.data.metrics['stable'] is None:
            text='Cycle stability unverified. See Stability for the model limits.'
        elif self.data.metrics['status']=='Boundary':
            text='Stability boundary. A mode is within 1e−9 of the unit circle. See Stability for the signed multiplier.'
        elif not self.data.metrics['stable']:
            text='Unstable cycle. See Stability for the multipliers and every unity crossing.'
        elif self.view=='Tm':
            text='Crossover and phase margin follow the analyzer trace. The gain limit comes from cycle stability.'
        elif not same_controller(self.data.design,self.app.doc):
            text='Preview only. Apply to design before saving. Control diagram follows this preview.'
        else:text='The controller is fixed in this design. See Stability for the gain limits and all unity crossings.'
        self.app.status(text)

    def show(self,key):
        self.view=key
        self.choose.current(list(self.views).index(key))
        if self.data is None:return
        self.stop()
        self.cards_update()
        self.status()
        self.notice('Computing the selected response…')
        if key in ('network','stability'):
            self.message.pack_forget()
            self.details.pack(expand=True,fill='both')
            clear(self.details.body)
            body=box(self.details.body)
            body.pack(fill='x',padx=14,pady=7)
            if key=='network' and self.data.opto:
                from opto_view import network as opto_network
                opto_network(body,self.data)
            else:(network if key=='network' else stability)(body,self.data)
            self.details.cv.yview_moveto(0)
            self.export_buttons()
        elif key in self.cache:self.display_plot(self.cache[key])
        else:
            self.pending=_POOL.submit(plot_data,self.data,key)
            self.job_id=self.after(25,self.poll)

    def display_plot(self,out):
        series,unit,cross,title=out
        self.message.pack_forget()
        self.plot.pack(fill='both',expand=True)
        self.plot.set_data(self.data.hz,series,unit,title,self.data.r.values['Fs'])
        if cross is not None:
            self.plot.set_crossings([(f,pm) for f,pm,_ in cross])
            hit=next((v for v in cross if v[2]=='down'),None)
            if hit:self.plot.probe(hit[0])
        self.curves=series
        self.export_buttons()

    def export_buttons(self):
        clear(self.exports)
        button(self.exports,'CSV',self.csv,'regular',12,7,6).pack(side='left')
        if self.curves:
            button(self.exports,'SVG',self.svg,'regular',12,7,6).pack(side='left',padx=(5,0))

    def csv(self):
        from results_view import save_csv
        save_csv(self,self.app.doc['top']+'_loop_'+self.view+'.csv',
                 report(self.data,self.plot if self.curves else None,self.curves,
                        channel=self.view,applied=same_controller(self.data.design,self.app.doc)))

    def svg(self):
        path=filedialog.asksaveasfilename(parent=self,initialfile=self.app.doc['top']+'_loop_'+self.view+'.svg',
                                          defaultextension='.svg',filetypes=[('SVG drawing','*.svg')])
        if path:
            try:design.save_file(path,self.plot.svg())
            except OSError as exc:messagebox.showerror('Export failed',str(exc),parent=self)
