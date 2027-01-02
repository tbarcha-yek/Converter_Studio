from pathlib import Path
import json,csv,math,shutil
def read(p):return list(csv.DictReader(open(p,encoding='utf-8-sig')))
def write(p,rows):
 with open(p,'w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)));w.writeheader()
  for r in rows:w.writerow({k:(f'{v:.9g}' if isinstance(v,float) else v) for k,v in r.items()})
def col(a,k):return [float(r[k]) for r in a if r.get(k) not in (None,'','no crossing','Infinity')]
def mx(a,k):return max(col(a,k))
def mn(a,k):return min(col(a,k)or[float('inf')])
def named(p):return [r for r in read(p) if r['Rail']==c['id']]
s=Path('../Studio');sums=[];ac=[];rl=[];rp=[];tm=[];summ=[];tri=[];aux=[]
for idx,c in enumerate(json.load(open('rencfg.json'))+json.load(open('configs.json'))):
 name=c['id'].split('_')[-1] if idx>=5 else c['id']
 if idx<5:
  lo=read('scan'+str(idx)+'_loop.csv')
  ru=read(f'scan{idx}_run.csv');de=read(f'scan{idx}_deep.csv')
  if idx==2:
   alt=read('scan2_higher.csv')
   for j,r in enumerate(de):
    if r['Complete']!='true':
     assert alt[j]['Complete']=='true' and abs(float(r['Step_mVpp'])-float(alt[j]['Step_mVpp']))<.01
     de[j]=dict(alt[j],Notes='Higher refinement budget')
  for r in ru:r['Blank_ns']=99
  for r in de:r['Blank_ns']=115
  rl+=lo;rp+=ru+de;tp=ru+de
  if idx in (3,4):
   dyn=read(f'phases{idx}.csv')
   for r in dyn:assert r['Complete']=='true'
   aux+=dyn
  for r in tp+lo:assert r['Stable']=='true' and r.get('Complete','true')=='true'
  ss=lo+tp;gc=col(ss,'GM_sampled_dB');fc=col(ss,'FC_Hz');rad=mx(ss,'Max_pole');pm=mn(ss,'PM_deg')
  ripple=mx(ss,'Ripple_mVpp');step=mx(tp,'Step_mVpp')
  if idx in (3,4):step=max(step,mx(dyn,'Total_step_mV'),mx(dyn,'Series_0pH_mV'))
  t=ru[0];fn=float(t['FC_Hz']);pn=float(t['PM_deg']);gn=t['GM_sampled_dB'];rn=float(t['Ripple_mVpp']);tn=float(t['Step_mVpp'])
  rise=mx(tp,'Rise_mV');drop=mx(tp,'Fall_mV')
  if idx in (3,4):rise=max(rise,mx(dyn,'Rise_mV'));drop=max(drop,mx(dyn,'Fall_mV'))
 else:
  ti=named(s/'TI_sensitivity.csv');st=named(s/'Step_corners.csv')
  t=next(q for q in read(s/'Studio_predictions.csv') if q['Project']==c['id'])
  he=read('mounted_'+c['id']+'.csv')
  for j,r in enumerate(he):
   if r['Complete']!='true':
    b=next(h for h in read('high_'+c['id']+'.csv') if (h['Vin_V'],h['F_Hz'])==(r['Vin_V'],r['F_Hz']))
    assert abs(float(b['Step_mVpp'])-float(r['Step_mVpp']))<.01 and b['Complete']=='true' and b['Gps']==r['Gps'] and b['L_uH']==r['L_uH']
    he[j]=dict(b,Notes='Higher refinement budget')
  assert all(r['converged']=='true' for r in st) and all(r['Stable']=='true' for r in ti+he)
  tm+=he;gc=col(ti+he,'GM_sampled_dB');fc=col(ti,'fc_Tv_Hz')+col(he,'FC_Hz');rad=max(mx(ti,'Pole_radius'),mx(he,'Max_pole'));pm=min(mn(ti,'PM_Tv_deg'),mn(he,'PM_deg'))
  step=max(max(float(r['rise_mV'])+float(r['fall_mV']) for r in st),mx(he,'Step_mVpp'))
  rise=max(mx(st,'rise_mV'),mx(he,'Rise_mV'));drop=max(mx(st,'fall_mV'),mx(he,'Fall_mV'))
  ripple=max(mx(st,'ripple_mV_pp'),mx(he,'Ripple_mVpp'))
  fn=float(t['Tv_fc_Hz']);pn=float(t['Tv_PM_deg']);gn=t['Sampled_GM_dB'];rn=float(t['Pre_step_ripple_mVpp']);tn=sum(float(t[k]) for k in ('Excursion_up_mV','Excursion_down_mV'))
 gm=min(gc) if gc else None
 passed=step<=c['Vo']*60 and ripple<=c['Vo']*20 and pm>=45 and (gm==None or gm>=6) and rad<1
 result='FAIL' if not passed else 'PASS*' if gm==None else 'PASS'
 sums.append(dict(Rail=name,Supply_V=c['Vg'],I_A=c['Io'],F_kHz=c['Fs']/1000,N=c['N'],Ripple_mV=ripple,Allowed_ripple_mV=c['Vo']*20,Step_mV=step,Allowed_step_mV=c['Vo']*60,Min_PM_deg=pm,Min_GM_dB=gm,Max_radius=rad,Screen=result))
 summ.append(dict(Rail=name,Nom_Fc_kHz=fn/1000,Nom_PM_deg=pn,Nom_GM_dB=gn,Nom_ripple_mV=rn,Nom_step_mV=tn,Min_Fc_kHz=min(fc)/1000,Max_Fc_kHz=max(fc)/1000,Worst_rise_mV=rise,Worst_dip_mV=drop,Separate_sum_mV=rise+drop,Step_margin_mV=c['Vo']*60-step,Nominal_SS_ms=c['Css']*.6e8 if idx<5 else 3.497,Step_A=c['Io']/2))
write('../Rail_summary.csv',sums);write(s/'Nominal_and_ranges.csv',summ);write(s/'Renesas_sensitivity.csv',rl);write(s/'Renesas_steps.csv',rp);write(s/'Phase_and_distribution.csv',aux);write(s/'TI_mounted.csv',tm);shutil.copy('Bus_corners.csv',s/'Bus_corners.csv')
b=read('../Renesas/Power.csv');pr=read('../TI/Checks/Parts_stress.csv');pwr=[]
for hot in [False,True]:
 k='Hot_balanced_W' if hot else 'Nom_W';h='Hot_bias_W' if hot else 'Nom_bias_W'
 ti=sum(col(pr,'Screen_mW' if hot else 'Nom_mW'))/1e3
 bi=sum(col(b[1:4],h));p8=float(b[4][k]);p1=sum(col(b[1:4],k))
 clk= .2394 if hot else .132
 cap=max(float(x['Total_W']) for x in read('../Renesas/Bus_capacity.csv') if x['Heavy']=='False') if hot else float(b[0][k])
 p6=69+ti+p8+bi+clk+.0315
 p12=167.3+ti+p8+p1+cap+clk+(.456 if hot else .264)+.0315+.012
 pwr.append(dict(Case='High loss' if hot else 'Nominal',Useful_W=167.3,TI_loss_W=ti,Core_loss_W=p8,Direct_bias_W=bi,Stage2_clock_W=clk,Receiver_6V_allow_W=.0315,Demand_6V_W=p6,Margin_to_83_32_W=83.32-p6,Current_A_at_6V=p6/6,Current_A_at_5V7=p6/5.7,Direct_loss_incl_bias_W=p1,IBC_loss_W=cap,Stage1_clock_W=.456 if hot else .264,Receiver_12V_allow_W=.012,Input_W=p12,Input_A=p12/12,Conversion_loss_W=p12-167.3,Eff_pct=16730/p12))
write('../System_power.csv',pwr)
print(len(rl),len(rp),len(tm),len(aux))
