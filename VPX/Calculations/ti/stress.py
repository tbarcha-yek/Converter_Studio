import numpy as np, math, csv, json, itertools, re
from pathlib import Path
P=Path('../../TI');K=P/'Checks'
def read(x):return list(csv.DictReader(open(x,encoding='utf-8-sig')))
def write(n,rows):
 with open(K/(n+'.csv'),'w',newline='',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader()
  for r in rows:w.writerow({k:format(v,'.10g') if isinstance(v,float) else v for k,v in r.items()})
def nums(x):
 try:return float(x)
 except:return x
def load(n):return [{k:nums(v) for k,v in a.items()} for a in read(K/(n+'.csv'))]
chan=load('IC_loss_channels');pack=load('IC_loss_packages');fo=load('First_order_checks')
step=[{k:nums(v) for k,v in a.items()} for a in read(P.parent/'Studio'/'Step_corners.csv')];base=read(P/'Parts.csv');conf=json.load(open('../configs.json'))
keys=['V1V8','V1V0','V0V9'];env={}
for k,a,c in zip(keys,fo,conf):
 s=[x for x in step if x['Rail']==a['Rail']]
 assert len(s)>=32 and all(x['converged']=='true' for x in s)
 low=a['Vdiv_low']-a['Vsense_leakage_bound_V'];high=a['Vdiv_high']+a['Vsense_leakage_bound_V']
 en=lambda v,r,sign:v*(1+10000*(1+sign*.01)/(1470*(1-sign*.01)))+sign*154e-9*4*10000*(1+sign*.01)
 up=max(x['rise_mV'] for x in s);dn=max(x['fall_mV'] for x in s)
 stepmax=max(x['rise_mV']+x['fall_mV'] for x in s)
 ripmax=max(x['ripple_mV_pp'] for x in s)
 env[k]=dict(Rail=k,Step_screen_mVpp=stepmax,Step_limit_mVpp=1000*c['dV'],Step_screen='PASS' if stepmax<=1000*c['dV'] else 'FAIL',Ripple_limit_mVpp=1000*c['dR'],Ripple_screen='PASS' if ripmax<=1000*c['dR'] else 'FAIL',Low_DC_V=low,High_DC_V=high,Max_release_mV=up,Max_return_mV=dn,Dynamic_min_V=low-dn/1000,Dynamic_max_V=high+up/1000,Max_steady_pp_mV=max(x['ripple_mV_pp'] for x in s),Earliest_EN_V=en(.573,0,-1),Latest_EN_V=en(.645,0,1),Fall_min_V=en(.473,0,-1),Fall_max_V=en(.532,0,1),PG_high_min_V=low-c['N']*520e-9*10100,Min_ideal_ton_ns=low/6.3/(c['Fs']*(51.5/48))*1e9,Startup_phase_avg_10pct_A=1.1*a['Full_load_plus_charge_avg_per_phase_A'],Worst_full_load_peak_A=max(h['I_pk_A'] for h in chan if h['Output']==c['id']))
write('Rail_envelopes',list(env.values()))
print(*env.values(),sep='\n')
# Repeat the analytical orbital solution over one switching cycle to partition capacitor rms by frequency.
def wave(x,T):
 v=x['Vin_V'];o=x['Vout_V'];fs=x['F_kHz']*1e3;L=x['L_uH']*1e-6
 d=x['D_HS'];dead=x['Dead_each_ns']*1e-9*fs;vf=x['Diode_V']
 st=x['I_min_A'];i=np.empty_like(T);dt=0.
 for length,src,r in [(d,v-o,x['HS_mohm']),(dead,-o-vf,x['Diode_mohm']),(1-d-2*dead,-o,x['LS_mohm']),(dead,-o-vf,x['Diode_mohm'])]:
  R=.001*(r+x['DCR_mohm']);eq=src/R;g=R/(fs*L)
  use=(T>=dt)&(T<dt+length)
  i[use]=st+(eq-st)*(-np.expm1(-g*(T[use]-dt)))
  st+=(eq-st)*(-math.expm1(-g*length));dt+=length
 assert abs(st-x['I_min_A'])<1e-6 and abs(np.mean(i*i)**.5-x['I_rms_A'])<1e-6
 return i,np.where(T<d,i,0)
def share(i,fs,banks):
 w=2*np.pi*fs*np.arange(1,len(i)//2+1)
 A=np.fft.rfft(i)[1:]
 Ys=np.array([1/(r+1/(1j*w*c)) for n,c,r in banks])
 Y=sum(y*item[0] for y,item in zip(Ys,banks))
 items=[]
 for y,(_,C,r) in zip(Ys,banks):
  res=np.fft.irfft(np.r_[0,A*y/Y])
  items.append((float(np.mean(res**2)**.5),float(np.max(abs(res))),float(1e3*r*np.mean(res**2)),res))
 assert np.max(np.abs(sum(n*item[3] for item,(n,c,r) in zip(items,banks))-(i-i.mean())))<1e-8
 return [x[:3] for x in items]
def capacitors(npt):
 T=(np.arange(npt)+.5)/npt
 caps=[]
 for x in pack:
  ic=x['IC'];s=x['Scenario'];hot=s!='Nominal';fs=x['F_kHz']*1e3
  data=[i for i in chan if i['IC']==ic and i['Scenario']==s]
  inp=0;out={};local=0
  for q in data:
   i,sw=wave(q,(T-[0,.25,.75,.5][int(q['Channel'])-1])%1)
   local=max(local,float(np.std(sw)))
   id='V'+q['Output'][-3:]
   out[id]=out.get(id,0)+i;inp+=sw
  for k,i in {'Input':inp,**out}.items():
   cin=k=='Input'
   n=1 if cin else conf[keys.index(k)]['nC']
   banks=[(n,(100e-6 if cin else 470e-6)*(.8 if hot else 1),.050 if cin else .005),(5 if cin else 2,6.885e-6 if hot else 10e-6,.003)]
   v=share(i,fs,banks)
   for j,(irms,ipk,mw) in enumerate(v):
    caps.append(dict(IC=ic,Scenario=s,Bank=k,Type='MLCC' if j else 'Polymer',Count=banks[j][0],C_each_uF=banks[j][1]*1e6,ESR_mohm=banks[j][2]*1e3,Bank_ac_rms_A=float(np.std(i)),Each_rms_A=irms,Each_peak_A=ipk,Each_mW=mw,Local_PVIN_if_one_MLCC_Arms=local if cin and j else ''))
 return caps
caps=capacitors(65536);cmp=capacitors(16384)
assert max(abs(i['Each_rms_A']-j['Each_rms_A']) for i,j in zip(caps,cmp))<.0003
write('Capacitor_sharing',caps)
def edgechecks(c):
 tag=c['id']
 t,out,vc=np.genfromtxt(P.parent/'Studio'/'Traces'/(tag+'_step.csv'),delimiter=',',skip_header=1,unpack=True)
 net=(P.parent/'Studio'/'Equivalent'/(tag+'_equivalent.net')).read_text()
 assert np.all(np.diff(t)>0) and t[-1]>.0004
 dt=np.diff(t)
 def rc(v,r,cap,name):
  x=float(re.search(r'(?m)^'+name+r' [^\n]+ IC=([^\s]+)',net).group(1));tau=r*cap
  current=[(v[0]-x)/r]
  for s,h in zip(np.diff(v)*cap/dt,-np.expm1(-dt/tau)):
   current.append(current[-1]+(s-current[-1])*h)
  cur=np.array(current)
  return (cur[1:]+cur[:-1])*.5,np.max(abs(cur))
 branches=[]
 for key,v,r,cap,ref,esr in [('Output bulk',out,.005,.00047,'C_VC0',.005),('HF bypass',out,.003,10e-6,'C_VC1',.003),('COMP lead',vc,c['RS'],c['CS'],'C_COMP',c['RS']),('COMP series zero',vc,c['RS'],c['CS'],'C_COMP',1.),('COMP shunt pole',vc,None,c['CP'],'C_POLE',1.)]:
  if r is None:
   amps=cap*np.diff(v)/dt;ip=max(abs(amps))
  else: amps,ip=rc(v,r,cap,ref)
  rms=lambda cond:np.sqrt(np.average(amps[cond]**2,weights=dt[cond]))
  before=rms(t[1:]<19.9e-6);whole=rms(t[1:]>0)
  branches.append(dict(Rail='V'+tag[-3:],Part_family=key,R_ESR_or_R_ohm=esr,Before_Arms=before,Full_step_file_Arms=whole,Peak_A=ip,Before_mW=before**2*esr*1000,Full_step_file_mW=whole**2*esr*1000,Scope='Nominal Studio step trajectory. Per part. Signal capacitor ESR 1 ohm assumed. Sample-based estimates without ESL or leakage.'))
 return branches
dyna=sum([edgechecks(c) for c in conf],[])
write('Load_step_RC',dyna)
rows=[]
for b in base:
 ic=b['Sheet'][:2];ref=b['Ref'];role=b['Role'];val=b['Value'];rr=b['Rail'];k=rr if rr in keys else 'V1V8' if ic=='U1' else 'V1V0'
 j=keys.index(k);e=env[k];cfg=conf[j];n=cfg['N'];vhi=e['Dynamic_max_V'];vnom=cfg['Vref']*(1+cfg['Rtop']/10000);dyn=next((d for d in dyna if d['Part_family']==role and d['Rail']==rr),None)
 def row(v,nom,hot,pk,p,h,limit,ratio,note):
  rows.append(dict(IC=ic,Ref=ref,Rail=rr,Value=val,Role=role,Vmax_V=v,Nom_RMS_A=nom,Hot_RMS_A=hot,Peak_A=pk,Nom_mW=p,Screen_mW=h,Rating=limit,Screen_ratio=ratio,Basis=note))
 if ref.startswith('U'):
  a=[x for x in pack if x['IC']==ic];ch=[x for x in chan if x['IC']==ic]
  row(6.3,max(x['I_rms_A'] for x in ch[:4]),max(x['I_rms_A'] for x in ch),max(x['I_pk_A'] for x in ch),a[0]['P_package_W']*1e3,max(x['P_package_W']*1e3 for x in a),'7 V input',6.3/7,'Package heat. Current columns show the most loaded phase. See IC loss tables for average switch limits and temperature.')
 elif ref.startswith('L'):
  a=[x for x in chan if x['Output']==cfg['id']];x=a[0];h=max(a,key=lambda q:q['I_rms_A']);pk=max(t['I_pk_A'] for t in a)
  dr=4.8 if j==0 else 5.5
  row(max(6.3-e['Dynamic_min_V'],vhi+.9+.03*pk),x['I_rms_A'],h['I_rms_A'],pk,x['I_rms_A']**2*x['DCR_mohm'],h['I_rms_A']**2*h['DCR_mohm'],f'{dr} A at 10% L drop',pk/dr,'Highest phase applied to every inductor. 25 °C saturation reference. Copper I²DCR only. AC winding and core losses pending.')
 elif ref.startswith('C'):
  if 'bulk' in role or role.startswith(('PVIN','VIN','HF')):
   cin=rr=='6V input';tp='Polymer' if 'bulk' in role else 'MLCC'
   a=[x for x in caps if x['IC']==ic and x['Bank']==('Input' if cin else rr) and x['Type']==tp]
   v=6.3 if cin else vhi;vr=25 if tp=='MLCC' else 16 if cin else 6.3
   ir=max(x['Each_rms_A'] for x in a[1:]);pk=max(x['Each_peak_A'] for x in a);pw=max(x['Each_mW'] for x in a)
   if dyn:pk=max(pk,dyn['Peak_A'])
   ilim=.7*(2.121 if cin else 7.348)
   ex=(' At 80 °C, check against %.3f Arms at 100 kHz after 0.70 derating. Estimate at actual switching spectrum.' % ilim) if tp=='Polymer' else ' Verify ripple and local self heating.'
   row(v,a[0]['Each_rms_A'],ir,pk,a[0]['Each_mW'],pw,f'{vr} V',v/vr,'Parallel RC periodic sharing. Output peak includes nominal load step. Excludes ESL, leakage and inrush.'+ex)
  else:
   v=6.3 if 'EN_SEQ' in role else 1.248 if 'REFCAP' in role else 1.7 if 'Soft' in role else 2.13
   pk=n*2.83e-6 if 'Soft' in role else 6.3/200e3 if 'EN_SEQ' in role else ''
   ht=dyn['Full_step_file_Arms'] if dyn else ''
   row(v,dyn['Before_Arms'] if dyn else 0,'',dyn['Peak_A'] if dyn else pk,dyn['Before_mW'] if dyn else 0,v**2/100e6*1000+(max(dyn['Before_mW'],dyn['Full_step_file_mW']) if dyn else 0),'16 V',v/16,('Studio AC current with 1 ohm ESR assumption.' if dyn else 'Ideal DC model. AC pending.')+' Screen adds assumed leakage at 100 Mohm insulation. Verify at bias and temperature.'+(' Peak column is charging current only.' if pk else ''))
 else:
  R=float(val.replace('k',''))*(1000 if val.endswith('k') else 1);tol=.001 if '0.1%' in b['Design specification'] else .01
  In=Ih=why=None
  if 'Enable' in role:
   In=6/11470;Ih=6.3/(10000*.99) if 'upper' in role else 6.3/(11470*.99)+4*154e-9;why='EN divider includes a low clamp for upper resistor or pin leakage for lower resistor.'
  if 'divider' in role or 'Feedback' in role:
   In=.59948/10000;Ih=vhi/((10000+cfg['Rtop'])*.999)+n*30e-9;why='Divider including transient voltage and sense leakage.'
  if 'Power-good' in role:
   In=n*2e-9;Ih=vhi/(R*.99);why='Nominal open-drain high at typical leakage. Screen assumes a sustained low with rail up.'
  if 'Slope' in role or 'RT ' in role:
   In=1.235/(R+(11000 if 'RT ' in role else 0));Ih=3.3/(R*.999);why='REFCAP proxy per TI macro. Screen uses the 3.3 V input limit.'
  if 'COMP' in role:
   In=dyn['Before_Arms'];Ih=min(2.13/(R*.99),n*200e-6);why='Studio AC pre-step estimate. Screen assumes all EA output current at the tabulated test point reaches the lead resistor.'
  assert In is not None and Ih is not None and why,role
  v=min(3.3,Ih*R*(1+tol)) if 'Slope' in role or 'RT ' in role else min(2.13,Ih*R*(1+tol)) if 'COMP' in role else min(vhi if 'Power-good' in role else 6.3,Ih*R*(1+tol))
  p=1000*Ih**2*R*(1+tol)
  row(v,In if In!=None else '',Ih,Ih,In**2*R*1000 if In!=None else '',p,'100 mW',p/100,why+' Verify temperature derating.')
assert all(t['Nom_mW']!='' and t['Screen_mW']!='' and math.isfinite(t['Nom_mW']) for t in rows)
assert len(rows)==len(set(t['Ref'] for t in rows))==len(base)
write('Parts_stress',rows)
for ic in ['U1','U2']:
 for a in 'ULRC':
  print(ic,a,sum(r['Nom_mW'] or 0 for r in rows if r['IC']==ic and r['Ref'].startswith(a)))
