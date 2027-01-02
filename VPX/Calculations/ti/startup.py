from pathlib import Path
import csv,re,math,json,itertools,hashlib,heapq
src=Path('icloss.py').read_text()
exec(src[src.index('def ccm('):src.index('d=read(')])
p=Path('../../TI');k=p/'Checks'
def read(file):return list(csv.DictReader(open(file,encoding='utf-8-sig')))
def write(file,rows):
 with open(k/(file+'.csv'),'w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader()
  for r in rows:w.writerow({k:format(v,'.10g') if isinstance(v,float) else v for k,v in r.items()})
cfg=json.load(open('../configs.json'))
rails=read(k/'Rail_envelopes.csv');first=read(k/'First_order_checks.csv')
steps=read(p.parent/'Studio/Step_corners.csv')
startup=[]
for j,(c,x,b) in enumerate(zip(cfg,rails,first)):
 a=1.2*(c['nC']*c['Cone']+2*c['own']['Ccer1'])
 t=float(b['Soft_start_min_ms'])/1000; v=float(x['High_DC_V']); ich=a*v/t
 target=1.1*(c['Io']+ich)/c['N']
 dr=4.8 if not j else 5.5
 test=[r for r in steps if r['Rail']==c['id']]
 ihi=max(float(r['max_I_A']) for r in test);ilo=min(float(r['min_I_A']) for r in test)
 trials=[ccm(vin,v,target,250e3*f/48,c['L']*.8,(.0125 if not j else .0088)*1.393,.092,.080,50e-9,.90,.03) for vin,f in itertools.product([5.7,6.3],[45.25,51.50])]
 pk=max(i['I_pk_A'] for i in trials);hs=max(i['HS_avg_A'] for i in trials);ls=max(i['LS_avg_incl_diode_A'] for i in trials)
 startup.append(dict(Rail=c['id'],C_hi_uF=a*1e6,SS_fast_ms=t*1000,DC_hi_V=v,Full_load_A=c['Io'],I_charge_A=ich,Heavy_phase_avg_A=target,HS_avg_max_A=hs,LS_avg_max_A=ls,SW_avg_margin_A=3-target,HS_avg_margin_A=2.18-hs,LS_avg_margin_A=2.5-ls,Hypothetical_all_current_in_LS_margin_A=2.5-target,Peak_at_end_of_ramp_A=pk,HS_trip_margin_A=5-pk,LS_source_trip_margin_A=4.2-pk,L_10pct_drop_25C_A=dr,Peak_to_25C_ratio=pk/dr,Step_min_model_A=ilo,Step_max_model_A=ihi,Step_LS_sink_margin_A=1.5+ilo,Step_LS_source_margin_A=4.2-ihi,Scope='Hot static approximation at end of ramp. Full load plus charge, 110% assigned. Step extrema separately use equal sharing. Verify hardware startup, OCP and phase balance.'))
write('Startup_and_peak_current',startup)
print(*startup,sep='\n')
