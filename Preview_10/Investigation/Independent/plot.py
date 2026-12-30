"""Plot measured metrics from predicted switching cycles. No analytical overlay fits."""
import csv
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
from matplotlib.lines import Line2D
base=Path(__file__).resolve().parent
rows=[r for r in csv.DictReader((base/'cycles.csv').open()) if r['model']=='ideal']
navy='#163452'
blue='#12649B'
slate='#46607C'
rust='#BE471E'
teal='#007970'
violet='#6B4FA1'
fog='#E3ECF1'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':11,'axes.labelcolor':slate,'text.color':navy,'axes.spines.top':False,
       'axes.spines.right':False,'axes.spines.left':False,'axes.spines.bottom':False,'xtick.color':slate,'ytick.color':slate,
       'axes.axisbelow':True,'axes.grid':True,'grid.color':fog,'grid.linewidth':.8})
fig,ax=plt.subplots(2,2,figsize=(12.8,7.5),gridspec_kw={'height_ratios':[1.3,1.]})
fig.subplots_adjust(left=.106,right=.96,bottom=.16,top=.733,wspace=.18,hspace=.22)
fig.text(.057,.944,'BUCK 01     /     9 V INPUT     /     180 kHz CLOCK',color=teal,fontsize=10,weight='bold')
fig.text(.057,.88,'A brief load pulse reveals alternating switch widths',fontsize=22,weight='bold')
fig.text(.057,.832,'Independent circuit prediction   •   20 mA pulse at 30 µs, removed by 31.1 µs   •   The alternating component is at 90 kHz.',color=slate,fontsize=12)
for j,load in enumerate((.5,5)):
    top=ax[0,j]
    bottom=ax[1,j]
    for axis in (top,bottom):
        axis.set_xlim(0,2.52)
        axis.tick_params(which='both',length=0,pad=5)
    def data(k):
        s=[r for r in rows if r['case']==k and float(r['load_A'])==load]
        return np.array([float(r['t_start_s'])*1e3 for r in s]),np.array([float(r['duty'])*100 for r in s])
    t,d=data('778')
    top.plot(t[::2],d[::2],color=blue,linewidth=2.4)
    top.plot(t[1::2],d[1::2],color=rust,linewidth=2.4)
    top.set_ylim(38,73)
    top.set_xticks(np.arange(0,2.6,.5),labels=['']*6)
    top.set_yticks([40,50,60,70])
    top.set_title(f'{load:g} A load    /    {5/load:g} Ω',loc='left',weight='bold',color=navy,pad=12)
    top.text(2.48,54.4,'end of run',ha='right',va='bottom',color=slate,fontsize=10)
    top.text(2.48,52.1,f'{min(d[-2:]):.2f}% and {max(d[-2:]):.2f}%',ha='right',va='center',color=navy,weight='bold')
    if not j:top.set_ylabel('Duty cycle (%)')
    for k,color in [('778',rust),('779',violet),('ramp50',teal)]:
        t,d=data(k)
        dd=abs(np.diff(d))
        # Restrict to cycles after the pulse and above the display cutoff.
        dd[dd<1e-5]=np.nan
        dd[:6]=np.nan
        bottom.semilogy(t[1:],dd,color=color,linewidth=2.)
    bottom.set_ylim(1e-5,60)
    bottom.set_yticks([1e-5,1e-3,1e-1,10],labels=['0.00001','0.001','0.1','10'])
    bottom.set_xlabel('Elapsed time (ms)',labelpad=7)
    if not j:bottom.set_ylabel('Adjacent duty difference\n(percentage points)')
fig.legend(handles=[Line2D([0],[0],color=c,lw=3,label=l) for l,c in [('778   Worst corner',rust),('779   Only Cout raised to 290.4 µF',violet),('Only ramp restored to 50 mV/µs',teal)]],loc='lower center',ncol=3,bbox_to_anchor=(.5,.032),frameon=False)
fig.text(.51,.787,'Case 778',color=slate,ha='right',fontsize=10)
fig.text(.52,.787,'● Even cycles',color=blue,ha='left',fontsize=10)
fig.text(.615,.787,'● Odd cycles',color=rust,ha='left',fontsize=10)
fig.savefig(base/'duty_cycles.png',dpi=160)
