"""Normalize core coverage into the common report columns without changing source data."""
import csv,json,math
from pathlib import Path
top=Path(__file__).resolve().parents[1]
ref=json.loads((top/'Calculations/rencfg.json').read_text())[4]
x=json.loads((top/'Transient/Calculations/core.json').read_text())
for k in ('dI','tI','Io','Vo','Fs','L','nC','RS','CS','CP','Rone','Cone','Lone','SC'):
 assert math.isclose(ref[k],x[k]),k
assert ref['own']['ncer']==x['own']['ncer']==0
loops=[];pulses=[]
for file in 'key corners phase lines timing light passive0'.split():
 for ix,r in enumerate(csv.DictReader((top/'Transient/Results'/(file+'.csv')).open()),2):
  a=dict(id='0V8',Vin=r['vin'],load=r['load_A'],target_A=r['target_A'],F_kHz=r['F_kHz'],Lratio=r['Lratio'],Cratio=r['Cratio'],ESRratio=float(r['ESR_mohm'])/5,ESL_nH=r['ESL_nH'],corner=r['corner'],cpl=0,Lsh_nH=r['Lsh_nH'],Rsh_mohm=r['Rsh_mohm'],nC=r['n'],nMLCC=r['MLCC'],Rcomp=r['R'],fc_kHz=r['fc_kHz'],PM=r['PM_deg'],GM=r['GM_dB'],rho=r['rho'],stable=r['stable'],ripple_mV=r['ripple_mVpp'],test=r['test'],source=file+'.csv',row=ix)
  assert (r['n'],r['R'],r['Cs_nF'],r['Cp_pF'],r['MLCC'])==('12','4420','10','510','0')
  if not r['span_mV']:
   loops.append(a)
   continue
  assert abs(float(r['load_A'])-float(r['target_A']))==20 and float(r['edge_ns'])==400 and r['complete']=='true'
  a.update(edge_us=.4,up_mV=r['up_mV'],down_mV=r['down_mV'],pp_mV=r['span_mV'],ip=r['Ipk_A'],im=r['Imin_A'],complete=r['complete'],notes=r['notes'])
  for h in (10,20,40):a[f'via_{h}pH_mV']=r['ind'+str(h)]
  pulses.append(a)
for name,rows in [('extended',pulses),('expanded_loops',loops)]:
 with (top/f'Audit/4_{name}.csv').open('w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
print(len(loops),'loop evaluations and',len(pulses),'additional core pulses')
