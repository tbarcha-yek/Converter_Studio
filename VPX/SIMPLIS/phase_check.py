"""Inspect measured switching edges. This reader performs no simulation and sets no acceptance limits."""
from argparse import ArgumentParser
from math import isfinite
from statistics import median
from bisect import bisect_left
import csv,io
PLAN={'ti':(['SW1','SW2','SW3','SW4'],[0,90,270,180],6,250000),
      'core':(['X0','X2','X1','X3'],[0,180,90,270],6,500000),
      'dual':(['X0','X1'],[0,180],12,500000)}
def analyze(csvfile,mode,begin=0,end=float('inf'),vin=None):
 names,targets,nom,fs=PLAN[mode];vin=vin or nom
 rows=csv.DictReader(csvfile)
 if not rows.fieldnames:raise ValueError('Empty file')
 norm=lambda s:s.strip().upper().replace('V(','').replace(')','')
 cols={norm(x):x for x in rows.fieldnames}
 if not set(names+['TIME']).issubset(cols):raise ValueError('Use comma separated headers Time,'+','.join(names))
 pulses={n:[] for n in names};armed={n:False for n in names};last=None;peakdt=0
 for row in rows:
  t=float(row[cols['TIME']])
  if not isfinite(t):raise ValueError('Invalid time')
  if t<begin or t>end:continue
  if last is not None and t<last:raise ValueError('Time must be monotonic')
  if last is not None:peakdt=max(peakdt,t-last)
  for n in names:
   y=float(row[cols[n]])
   if not isfinite(y):raise ValueError('Invalid input for '+n)
   if y<=.3*vin:armed[n]=True
   if armed[n] and y>=.7*vin:pulses[n].append(t);armed[n]=False
  last=t
 if any(len(p)<6 for p in pulses.values()):raise ValueError('Provide at least six complete steady cycles on every channel')
 ref=pulses[names[0]];result=[]
 for n,target in zip(names,targets):
  p=pulses[n];periods=[b-a for a,b in zip(p,p[1:])]
  if min(periods)<=0:raise ValueError('Duplicate edge time')
  T=median(periods);errors=[];counts=[]
  for i in range(1,len(ref)-2):
   a,b=ref[i:i+2];u=a+(b-a)*target/360
   l=bisect_left(p,u-(b-a)*.5);r=bisect_left(p,u+(b-a)*.5)
   counts.append(r-l)
   if r-l==1:errors.append((p[l]-u)*360/(b-a))
  if not errors:raise ValueError('No valid cycles for '+n+' in the requested window')
  signed=median(errors);angle=(target+signed)%360
  result.append(dict(node=n,edges=len(p),nominal_kHz=fs/1e3,median_kHz=round(1e-3/T,5),min_period_us=round(min(periods)*1e6,6),max_period_us=round(max(periods)*1e6,6),ideal_deg=target,median_deg=round(angle,4),signed_error_deg=round(signed,4),max_abs_error_deg=round(max(map(abs,errors)),4),ambiguous_cycles=sum(i!=1 for i in counts),max_sample_gap_ns=round(peakdt*1e9,3)))
 return result
def selftest():
 for mode in PLAN:
  for bad in [False,True]:
   names,deg,v,f=PLAN[mode];T=1/f;out=io.StringIO();wr=csv.writer(out);wr.writerow(['Time']+names)
   for i in range(10000):
    ang=i%360;wr.writerow([T*i/360]+[v if (ang-(a/2 if bad else a))%360<40 else 0 for a in deg])
   out.seek(0);r=analyze(out,mode)
   assert [q['median_deg'] for q in r]==[a/2 if bad else a for a in deg]
   assert all(q['ambiguous_cycles']==0 and q['median_kHz']==f/1000 for q in r)
 print('Six synthetic timing cases passed. These are reader tests only.')
if __name__=='__main__':
 p=ArgumentParser(description=__doc__);p.add_argument('mode',choices=[*PLAN,'test']);p.add_argument('input',nargs='?');p.add_argument('--start',type=float,default=0);p.add_argument('--stop',type=float,default=float('inf'));p.add_argument('--vin',type=float);a=p.parse_args()
 if a.mode=='test':selftest()
 else:
  if not a.input:p.error('Specify a trace CSV')
  with open(a.input,encoding='utf-8-sig') as fi:r=analyze(fi,a.mode,a.start,a.stop,a.vin)
  import sys
  w=csv.DictWriter(sys.stdout,fieldnames=list(r[0]));w.writeheader();w.writerows(r)
