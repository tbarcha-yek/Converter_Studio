"""Run with Python 3 from the directory containing rencfg.json."""
import csv,json,math,cmath,collections,os
from math import sqrt,pi
from pathlib import Path
dest=Path("../Renesas")
def read(p):return list(csv.DictReader(open(p,encoding='utf-8-sig')))
def write(p,rows):
 with open(p,'w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader()
  for r in rows:w.writerow({k:(f'{v:.9g}' if isinstance(v,float) else v) for k,v in r.items()})
parts=read(dest/'Parts.csv');allp=[]; sums=[];heat=[]; protection=[];gate=[];scenarios=[]
# DCR maximum in mOhm, DC bias at 10 and 20 percent roll-off, 20 K rise current
ind=[(5.7,10.9,18.1,16.1),(2.8,16.5,28,22.8),(2.8,16.5,28,22.8),(2,19.3,33,29.2),(1.3,17.8,28.5,35.5)]
for idx,c in enumerate(json.load(open('rencfg.json'))):
 name=c['id'];a=[x for x in parts if x['Rail']==name];n=c['N'];vo=c['Vo'];Io=c['Io'];rs=c['own']['Rsh'];I=Io/n
 counts=collections.Counter(x['Role'] for x in a); lim=ind[idx]; vs=c['Vg2']
 readings=[r for suff in ['run','deep'] for r in read(f'scan{idx}_{suff}.csv')]
 simpk=max(float(r['Imax_A']) for r in readings);up=max(float(r['Rise_mV'])/1000 for r in readings)
 bmin=(.596-.001-.00075)*(1+c['Rtop']*.999/(6000*1.001));bmax=(.604+.0006+.00075)*(1+c['Rtop']*1.001/(6000*.999))
 ssmin=c['Css']*.98*.596/10.5e-6; ssmax=c['Css']*1.02*.604/9.2e-6
 charge=(c['Cone']*c['nC']+10e-6*c['own']['ncer'])*1.2*bmax/ssmin
 delta=.004/rs+(.10*I if n==4 else 0)
 def case(hot,heavy,vin,f):
  vb=12 if idx==0 else (6.3 if hot else 6);vg=5.06 if hot else 4.992
  cc=5.3 if hot else 5.0
  Rsh=rs*(1.015 if hot else 1);dcr=lim[0]*1e-3*1.393 if hot else c['RL']
  L=c['L']*((.64 if idx==4 else .72) if hot else 1)
  dc=I+(delta if heavy else 0);D=(vo+dc*(dcr+Rsh))/vin;pp=vin*D*(1-D)/L/f;irms=sqrt(dc**2+pp**2/12)
  ip=max(dc+pp/2,simpk+delta if heavy else 0);tss=dc+pp/2+charge/n
  hi=ip-pp;dr=1.1 if hot else 1
  qh=(39 if hot else 34)*1e-9;ql=(39 if hot else 32)*1e-9
  gd={'UGH':(1.8,.9,qh,2),'UGL':(.68,.5,qh,4),'LGH':(.75,.56,ql,4),'LGL':(.33,.27,ql,8)}
  gw={k:.5*vg*f*q*r/(r+rr+.1) for k,(r,rr,q,_) in gd.items()}
  gin=sum(.5*vg*f*q*.1/(r+rr+.1) for r,rr,q,m in gd.values())
  Id=((.032 if hot else .021)*f/500000+(qh+ql)*f+(.004 if hot else .00018)+vg/41600)
  pdrv=vb*Id-sum(gw.values())-gin-vg*(.004 if hot else .00018)-3.6**2*(1/3570+1/6490)-vg**2/41600
  ctl=(.016 if hot else .012)*f/500000
  rds=.001 if hot else .00041*(1+.006*(80-25))
  overlap=.5*vin*dc*f*(12e-9 if hot else 6e-9)
  pq=vin*(31 if hot else 26*vin/12)*1e-9*f
  reverse=(2.5 if hot else 1.5)*f*dr*5e-9*(3.57*(dc-pp/2)+6.49*(dc+pp/2))
  # Harmonic division with identical parallel branches. Triangular inductor as two linear segments.
  def coeff(h,lo,k,d):
   z=2j*pi*h; e=cmath.exp(-z*d)
   return (lo-(lo+k*d)*e+k*(1-e)/z)/z
  def caps(inp):
   if inp:
    types={'Input bulk':(80e-6 if hot else 100e-6,.020,5e-9),'Input MLCC':(5e-6 if hot else 7e-6,.003,.8e-9),'Input bypass':(80e-9,.01,.5e-9)}
   else:
    types={'Output bulk':(c['Cone']*(.8 if hot else 1),c['Rone'],2e-9 if hot else 1.5e-9),'Output MLCC':(6.9e-6 if hot else 9e-6,.003,.8e-9 if hot else .55e-9)}
   v2=dict.fromkeys(types,0); vmax=dict.fromkeys(types,0)
   for h in range(1,121):
    z=2j*pi*h*f
    y={k:1/(r+z*l+1/(z*cb)) for k,(cb,r,l) in types.items()}
    s=coeff(h,dc-pp/2,pp/D,D)
    if not inp:s+=cmath.exp(-2j*pi*h*D)*coeff(h,dc+pp/2,-pp/(1-D),1-D)
    # local input capacitors carry one phase independently. Output bank sees interleaving.
    if inp:mult=1;den=sum(j*counts[k]/n for k,j in y.items())
    else:mult=n if h%n==0 else 0;den=sum(j*counts[k] for k,j in y.items())
    for k,j in y.items():
     mag=abs(s*mult*j/den);v2[k]+=2*mag**2;vmax[k]+=2*mag
   return {k:(sqrt(v2[k]),vmax[k],types[k][1]) for k in types}
  capsA={**caps(True),**caps(False)};res={}
  vout=bmax+up if hot else vo
  im=2*dc*Rsh*(.00047 if hot else .00039)*10000
  for x in a:
   role=x['Role'];ref=x['Ref'];sv=float(x['SI'] or 0);wat=0;v=ir=pk=ratio=None;msg='';stat='Screen';rating='';feed='Power';tj=''
   if not int(x['Qty']):stat='DNI';msg='Unpopulated second pull-up on common fault bus.'
   elif role in ('FLT option','Reference link'):
    ir=pk=.0011 if role=='FLT option' else .001;v=ir*.02;wat=ir*v if hot else 0;rating='20 mOhm link';stat='Review';feed='Bias';msg='Common FLT. Low-state pullup current.' if role=='FLT option' else '1 mA allocation only. Verify parallel reference cross-current.'
   elif role in ('High side','Low side'):
    high=role=='High side';k=D if high else 1-D;v=vin+(2.5 if hot else 1.5) if high else vin;pk=ip;ir=irms*sqrt(k)
    path=list(gd.values())[:2] if high else list(gd.values())[2:]
    wat=rds*ir**2+(.004 if hot else .00018)*vg*k+sum(.5*vg*f*q*.1/(r+rr+.1) for r,rr,q,m in path)+(overlap+pq if high else reverse)
    rating='25 V pulse, 101 A DC';ratio=v/25;stat='Review';tj=80+1.6*wat
    msg='VDS excludes ringing. Confirm repetitive SOA, +6/-4 V gate and radiation derating. '+('Pair charge and edge overlap assigned here.' if high else 'Reverse conduction during both gaps.')
   elif role=='Controller':
    v=vb;ir=ctl;wat=v*ir;feed='Bias';rating='19 V operating';ratio=v/19;msg='Supply average, 16 mA at 500 kHz scaled with f in screen. Check VCC loads.';tj=80+23*wat
   elif role=='Driver':
    v=vb;ir=Id;pk=max(vg/(r+rr+.1) for r,rr,q,m in gd.values());wat=pdrv;feed='Bias';tj=80+37*wat
    rating='13.2 V operating';ratio=vb/13.2;stat='Review';msg=f'Supply average and peak sink. PHS to {vs:.1f} V plus ringing, BOOT to {vs+vg:.2f} V plus ringing. Validate gate pulses.'
   elif role=='Phase inductor':
    v=max(vin-vo,vo+(2.5 if hot else 1.5));ir=irms;pk=ip;wat=dcr*ir*ir
    rating=f'{lim[2]} A at -20% L';ratio=ip/lim[2];stat='Review';msg=f'Copper only. -10% L at {lim[1]} A DC, +20 K at {lim[3]} Arms. Add winding AC and core loss.'
   elif role=='Shunt':
    v=ip*Rsh;ir=irms;pk=ip;wat=ir**2*Rsh;rating='2 W';ratio=wat/2;msg='Hot resistance +1.5%. Check Kelvin inductance and power derating at pad temperature.'
   elif role in gd:
    rg,rr,q,m=gd[role];pk=vg/(rg*(.99 if hot else 1)+rr+.1);v=pk*rg;wat=gw[role];ir=sqrt(wat/rg);rating=f'{m} A driver, 0.25 W';ratio=max(pk/m,wat/.25);stat='Review';feed='Bias'
    msg='Peak with typical driver resistance. Verify pulse SOA and driver tolerance. Energy = 0.5 Qg V times external R share.'
   elif ref[0]=='R':
    feed='Power' if role in ['ISEN R','Feedback top','Feedback bottom','Kelvin return'] else 'Bias'
    volt={'FS':1.2,'SLOPE':sv*12e-6*94.2/137,'SYNC output':cc,'PWM default':cc,'PG pullup':cc,'FLT pullup':cc,'EN default':cc,'IMON':im,'Feedback top':vout-.6,'Feedback bottom':.606 if hot else .6,'COMP R':.3 if hot else .02,'PVCC top':vg-1.2,'PVCC bottom':1.212 if hot else 1.2,'RDU':3.6,'RDL':3.6,'ISEN R':.3e-9*(vin-vo)/L,'Kelvin return':.00002}
    v=volt[role];r=(sv or .02)*(.99 if hot else 1);pk=v/r
    ratioOn={'SYNC output':.5,'PWM default':D,'PG pullup':float(hot),'FLT pullup':float(hot),'ISEN R':D/(1-D)}.get(role,1)
    ir=pk*sqrt(ratioOn);wat=r*ir**2;rating='0.1 W';ratio=wat/.1
    msg={'COMP R':'Assumed 20/300 mV RMS signal.','PG pullup':'Low-state screen only.','FLT pullup':'Fault-low screen only.','FS':'Assumed 1.2 V programming bias.','ISEN R':'Matched 0.30 nH sense compensation, ideal triangular ripple.','IMON':'Per controller pair. Confirm ADC input loading.','Kelvin return':'1 mA allowance at 20 mOhm.'}.get(role,'V²/R with duty factor where applicable.')
   elif ref[0]=='C':
    ratingV=float(x['Spec'].split()[0]);rating=f'{ratingV:g} V'
    if role in capsA:
     ir,pk,esr=capsA[role];v=vout if 'Output' in role else vin;wat=ir*ir*esr
     msg='120 harmonics, AC peak sum bound, no inrush. Verify bias, ripple rating and layout.';stat='Review'
     if 'Output' in role:
      b=c['nC'];m=c['own']['ncer'];k=(.8e-9 if hot else .55e-9)/(2e-9 if hot else 1.5e-9)
      pk+=.5*Io*max((k if role=='Output bulk' else 1)/(b*k+m),(c['Cone'] if role=='Output bulk' else 10e-6)/(b*c['Cone']+m*10e-6))
      msg='AC harmonic bound plus step share from ESL or capacitance. Confirm inrush, ESR and ripple ratings.'
    else:
     feed='Bias';v={'Controller bias':vb,'Controller bypass':vb,'VCC bypass':cc,'SLOPE filter':1,'Soft start':cc,'Reference':.61,'IMON filter':im,'COMP C':4.1,'COMP pole':4.1,'ISEN C':ip*Rsh,'Driver bias':vb,'Driver bypass':vb,'AVCC bypass':vg,'PVCC bypass':vg,'Bootstrap':vg,'FLT filter':cc}[role]
     wat=v*v/1e8 if hot else 0;msg='DC only. Screen assumes 100 MOhm insulation. Check mounted bypass current and capacitance.';stat='Review'
     if role in ['Bootstrap','PVCC bypass']:
      pk=vg/(.75+.56+.1) if role=='PVCC bypass' else vg/(1.8+.9+.1)
      ir=sqrt(pk*(qh if role=='Bootstrap' else qh+ql)*f);wat+=ir*ir*.01
      msg='Gate pulse RMS allowance at 10 mOhm ESR. Verify retained C, boot recharge and droop.'
     if role=='ISEN C':ir=.3e-9*sqrt((vin-vo)*vo)/L/10;pk=.3e-9*(vin-vo)/L/10;wat+=ir**2*.01;msg='Matched shunt ESL. 10 mOhm ESR allowance.'
    ratio=v/ratingV
   else:raise ValueError(role)
   if ratio and ratio>=1:stat='Exceeds'
   res[ref]=dict(Volt_V=v,Irms_A=ir,Peak_A=pk,W=wat,Limit=rating,Use_pct=ratio*100 if ratio is not None else None,Disposition=stat,Note=msg,Feed=feed,T_est_C=tj)
  return res,dict(Rail=name,Vin_V=vin,f_Hz=f,Heavy=heavy,Hot=hot,Avg_A=dc,Phase_rms_A=irms,Ripple_pp_A=pp,Peak_A=ip,Start_pk_A=tss,High_cond_W=irms**2*D*rds,Low_cond_W=irms**2*(1-D)*rds,Dead_W=reverse,Overlap_W=overlap,Qoss_pair_W=pq,Driver_supply_A=Id,Driver_heat_W=pdrv,Bias_W=sum(x['W'] for x in res.values() if x['Feed']=='Bias'),Total_W=sum(x['W'] for x in res.values()))
 b,y=case(False,False,c['Vg'],5e5);heat.append(y)
 sets=[];bal=[]
 for vv in sorted(set([c['Vg1'],c['Vg2']])):
  for f in [471000,537000]:
   s,j=case(True,True,vv,f);sets.append(s);heat.append(j)
   a2,j2=case(True,False,vv,f);bal.append(j2);heat.append(j2)
 for x in a:
  ref=x['Ref'];q=max((s[ref] for s in sets),key=lambda x:x['W']).copy()
  for col in ['Volt_V','Irms_A','Peak_A','Use_pct']:
   q[col]=max([s[ref][col] for s in sets if s[ref][col]!=None] or [None])
  p={k:x[k] for k in ['Rail','Ref','Role','Value','MPN']};p.update({k:q[k] for k in ['Volt_V','Irms_A','Peak_A']});p.update(Nom_W=b[ref]['W'],Screen_W=q.pop('W'))
  p.update(q);allp.append(p)
 if idx==0:
  I=16.5/n
  for f in (471000,537000):
   for heavy in (False,True):
    reserve,term=case(True,heavy,12,f)
    scenarios.append(dict(term,Rated_trial_A=16.5,Sense_mV=term['Start_pk_A']*rs*1015,Shunt_W=max(d['W'] for d in reserve.values() if d['Limit']=='2 W')))
  I=Io/n
 hs=[p for p in heat if p['Rail']==name and p['Heavy']]
 pk=max(p['Peak_A'] for p in hs);spk=max(p['Start_pk_A'] for p in hs)
 sums.append(dict(Rail=name,Pout_W=vo*Io,Nom_W=y['Total_W'],Nom_bias_W=y['Bias_W'],Efficiency_pct=100*vo*Io/(vo*Io+y['Total_W']),Hot_balanced_W=max(j['Total_W'] for j in bal),Hot_bias_W=max(j['Bias_W'] for j in bal),Stress_sum_W=sum(p['Screen_W'] for p in allp if p['Rail']==name)))
 protection.append(dict(Rail=name,DC_min_V=bmin,DC_max_V=bmax,SS_min_ms=ssmin*1e3,SS_nom_ms=c['Css']*.6e8,SS_max_ms=ssmax*1e3,Charge_avg_A=charge,Share_increment_A=delta,Stress_pk_A=pk,Startup_pk_A=spk,Inductor_10pct_A=lim[1],Inductor_20pct_A=lim[2],Sense_pk_mV=pk*rs*1.015*1e3,Min_trip_A=.0675/(rs*1.015),Max_trip_A=.0825/(rs*.985),Full_start_headroom_A=.0675/(rs*1.015)-spk,Ton_fast_ideal_ns=vo/vs/537e3*1e9,IMON_nom_V_per_pair=I*2*rs*.00039*10000))
write(dest/'Bus_capacity.csv',scenarios);write(dest/'Stress.csv',allp);write(dest/'Per_phase_loss.csv',heat);write(dest/'Power.csv',sums);write(dest/'Setpoint_and_limits.csv',protection)
