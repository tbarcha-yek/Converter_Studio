"""Phase periodic loss model with two piecewise dead times. Run from Calculations."""
import math, csv, json, itertools
from pathlib import Path
D=Path(__file__).resolve().parent
def write(name,rows):
 with open(D.parent/'Parts'/name,'w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader()
  for row in rows:w.writerow({k:round(x,10) if type(x)==float else x for k,x in row.items()})
def solve(v,o,f,I,L,rc,hot):
 r1,r2,td,vf,rd,ts,q=(.092,.080,50e-9,.90,.030,25e-9,30e-9) if hot else (.0605,.0545,33e-9,.7,.020029,12e-9,15e-9)
 def orbit(d,i):
  rr=[];dc=td*f
  for m,t in enumerate([d,dc,1-d-2*dc,dc]):
   e,r=[(v-o,r1),(-vf-o,rd),(-o,r2),(-vf-o,rd)][m]
   if m%2 and i<0:e=v+vf-o
   a=e/(rc+r);b=f*L/(rc+r)
   if m%2:t=min(t,b*math.log1p(-i/a))
   p=-math.expm1(-t/b);delta=i-a;j=i-delta*p
   if m%2 and abs(j)<1e-10:j=0
   av=a*t+delta*b*p;sq=a*a*t+2*a*delta*b*p+delta*delta*b*p*(1-p/2)
   rr.append([av,sq,i,j]);i=j
  return rr
 def residual(x):
  rr=orbit(*x);return (rr[-1][3]-x[1],sum(a[0] for a in rr)-I)
 from scipy.optimize import root
 x=root(residual,[o/v+.03,I-o*(1-o/v)/(2*L*f)]).x
 assert max(map(abs,residual(x)))<1e-7 and 0<x[0]<1-2*td*f
 hs,b1,ls,b2=orbit(*x);md=b1,b2;ip=hs[3];imin=hs[2];sq=sum(a[1] for a in [hs,b1,ls,b2])
 high=hs[0]+sum(min(0,a[0]) for a in md);low=I-high
 ph=r1*hs[1];pl=r2*ls[1];pd=sum(abs(a[0])*vf+rd*a[1] for a in md);cu=rc*sq
 err=v*high-o*I-ph-pl-pd-cu
 assert abs(err)<1e-6
 edge=.25*v*f*ts*(abs(imin)+abs(ip));charge=v*q*f
 return dict(D=x[0],I_A=I,min_A=imin,pk_A=ip,rms_A=math.sqrt(sq),HS_avg_A=high,LS_avg_A=low,HS_W=ph,LS_W=pl,diode_W=pd,overlap_W=edge,Qeq_W=charge,IC_before_IQ_W=ph+pl+pd+edge+charge,copper_W=cu,residual_W=err)
cs=json.load(open(D/'configs.json'));channels=[];rails=[];pkg=[]
for case,v,rat in [('nominal',6,1)]+[('hot',v,r) for v in [5.7,6.3] for r in [.942,1.074]]:
 hot=case=='hot';f=250e3*rat
 for chip in ['U1','U2']:
  here=[]
  for j,c in enumerate(cs):
   if chip!=('U1' if j==0 else 'U2'):continue
   rail=c['id'][-3:];I=c['Io']/c['N'];o=[1.82283,1.01128,.90998][j] if hot else c['Vref']*(1+c['Rtop']/c['Rbot']);L=c['L']*(c['coil'][8] if hot else 1);r=c['coil'][3]*.001*1.393 if hot else c['RL']
   rr=[]
   for ix,k in enumerate([[1,2,4,3],[1,4],[2,3]][j]):
    a=solve(v,o,f,I*([1.1,.9][ix%2] if hot else 1),L,r,hot)
    row=dict(Chip=chip,Rail=rail,Case=case,Chan=k,Vin=v,kHz=f/1e3,L_uH=L*1e6,DCR_mohm=r*1e3,**a);rr.append(row);channels.append(row)
   here+=rr;assert abs(sum(z['I_A'] for z in rr)-c['Io'])<1e-7
   ic=sum(z['IC_before_IQ_W'] for z in rr)+v*(.0187 if hot else .0088)*len(rr)/4
   cu=sum(z['copper_W'] for z in rr)
   # Conservative capacitor RMS from uncancelled triangular ripple, equal division within a bank
   rip=sum(z['pk_A']-z['min_A'] for z in rr)/math.sqrt(12)
   cap=rip*rip*c['Rone']/c['nC']
   rails.append(dict(Rail=rail,Case=case,Vin=v,kHz=f/1e3,IC_W=ic,Cu_W=cu,Cout_proxy_W=cap,Loss_W=ic+cu+cap))
  power=sum(z['IC_before_IQ_W'] for z in here)+v*(.0187 if hot else .0088)
  pkg.append(dict(Chip=chip,Case=case,Vin=v,kHz=f/1e3,IC_W=power,Tj_C=80+19*power,Theta85_K_W=5/power,Theta110_K_W=30/power,HS_A=max(z['HS_avg_A'] for z in here),LS_A=max(z['LS_avg_A'] for z in here),SW_A=max(z['I_A'] for z in here)))
write('TI_channels.csv',channels);write('TI_rail_loss.csv',rails);write('TI_packages.csv',pkg)
