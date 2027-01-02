from pathlib import Path
from math import sqrt
import csv,json
D=Path(__file__).resolve().parents[1]
def read(p):return list(csv.DictReader(open(D/p,encoding='utf-8-sig')))
def write(p,r):
 with open(D/p,'w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(r[0]));w.writeheader()
  for a in r:w.writerow({k:round(v,8) if type(v)==float else v for k,v in a.items()})
cs=json.load(open(D/'Calculations/rencfg.json'))+json.load(open(D/'Calculations/configs.json'))
ids=[c['id'].replace('TPS7H4104_','') for c in cs]
def hi(u,k):return max(float(x[k]) for x in u)
def lo(u,k):return min(float(x[k]) for x in u)
def by(p,col='Rail'):return {v[col]:v for v in read(p)}
rp=by('Parts/Power.csv');tp=read('Parts/TI_rail_loss.csv')
loss={};ss=[];sumw=[];part=by('Parts/Shunts.csv')
for hot in [False,True]:
 mode='hot' if hot else 'nominal';k='Hot_balanced_W' if hot else 'Nom_W';bias='Max_balanced_bias_W' if hot else 'Nom_bias_W'
 lost={id:float(rp[id][k]) if id in rp else hi([x for x in tp if x['Case']==mode and x['Rail']==id],'Loss_W') for id in ids}
 loss[mode]=lost
 direct=sum(lost[a] for a in ids[1:4]);b=sum(float(rp[a][bias]) for a in ids[1:4]);clk2=(.2394 if hot else .132)+.0315;clk1=(.456 if hot else .264)+.012
 demand=69+sum(lost[a] for a in ids[4:])+b+clk2
 sys=98.3+direct-b+demand+lost['6V_IBC']+clk1;alloc=sys+(99-demand)
 sumw.append(dict(Case=mode,Final_W=167.3,Direct_load_W=98.3,Secondary_W=69,Core_loss_W=lost['0V8'],TI_loss_W=sum(lost[a] for a in ids[5:]),Bias_from_6V_W=b,S2_clock_incl_receivers_W=clk2,Bus_W=demand,Bus_A=demand/6,Bus_A_low=demand/5.7,Reserve_low_W=5.7*16.5-demand,Direct_loss_ex_bias_W=direct-b,Bus_loss_at_16p5A_W=lost['6V_IBC'],S1_clock_incl_receivers_W=clk1,Backplane_W=sys,Backplane_A=sys/12,Efficiency_pct=16730/sys,Full_W=alloc,Full_A=alloc/12))
write('System_power.csv',sumw)
for i,c in enumerate(cs):
 a=ids[i];p=[r for suff in ['steps','phase','esr']+(['sense'] if i<5 else ['channel'])+(['extended'] if i==4 else [])+(['settled'] if i==6 else []) for r in read(f'Audit/{i}_{suff}.csv')];q=read(f'Audit/{i}_loops.csv');u=q+p+(read(f'Audit/{i}_joined.csv') if i<5 else [])+(read('Audit/4_expanded_loops.csv') if i==4 else []);nom=p[0];gm=[float(x['GM']) for x in u if x['GM']!='NC'];peak=hi(p,'pp_mV')
 assert len(p)==[49,49,49,49,423,97,101,97][i] and len(q)==[256,128,128,128,256,256,256,256][i]
 assert len(u)-len(p)==[320,160,160,160,1184,256,256,256][i]
 assert all(__import__('math').isfinite(float(x[t])) for x in u for t in ['PM','rho','ripple_mV'])
 assert all(int(x['nC'])==c['nC'] and int(x['nMLCC'])==c['own']['ncer'] and float(x['Rcomp'])==c['RS'] for x in u)
 assert all(x['complete']=='true' and abs(float(x['edge_us'])-c['tI']*1e6)<1e-6 for x in p)
 ext=hi([z for z in read('Trades/TI_hot_ripple.csv') if z['Selection']=='selected' and z['Rail']==a],'Ripple_mVpp') if i>=5 else 0
 rip=max(hi(u,'ripple_mV'),ext)
 valid=all(x['stable']=='true' for x in u) and lo(u,'PM')>=45 and (not gm or min(gm)>=6) and rip<=1000*c['dR'] and (not i or peak<=1000*c['dV'])
 ss.append(dict(Rail=a,V=c['Vo'],I=c['Io'],step_A=c['dI'],edge_us=c['tI']*1e6,slew_A_us=c['dI']/c['tI']/1e6,loops=len(u)-len(p),pulses=len(p),ripple=rip,ripple_studio=hi(u,'ripple_mV'),ripple_hot_fourier=ext if i>=5 else '',ripple_max=1000*c['dR'],step=peak,step_max=c['dV']*1000 if i else 'waived',up=hi(p,'up_mV'),down=hi(p,'down_mV'),independent_span=hi(p,'up_mV')+hi(p,'down_mV'),fc=float(nom['fc_kHz']),fc_lo=lo(u,'fc_kHz'),fc_hi=hi(u,'fc_kHz'),PM_min=lo(u,'PM'),GM_min_dB=min(gm) if gm else 'NC',NC_cases=len(u)-len(gm),radius=hi(u,'rho'),skip=sum('skip' in x['notes'] for x in p),result='FAIL' if not valid else 'GM open' if not gm else 'GM partial' if len(gm)<len(u) else 'Within sampled limits'))
 iw=float(part[a]['Irms_A']) if i<5 else hi([x for x in read('Parts/TI_channels.csv') if x['Rail']==a],'rms_A')
 ip=float(by('Parts/Current_limits.csv')[a]['Ipk_envelope_A']) if i<5 else max(hi([x for x in read('Parts/TI_channels.csv') if x['Rail']==a],'pk_A'),hi(p,'ip')+.1*c['Io']/c['N'])
 l=c['coil'];poly=c['poly'];vhi=[6.064,3.335,2.526,1.212,.808,1.823,1.0113,.910][i]+hi(p,'up_mV')/1000
 it=hi([r for r in read('Parts/Power_breakdown.csv') if r['Rail']==a and r['Case']!='all-heavy sensitivity'],'CoutPoly_one_rms_A') if i<5 else sqrt(hi([x for x in tp if x['Rail']==a],'Cout_proxy_W')/c['Rone']/c['nC'])
 temp=90+20*(iw/l[6])**2*1.393
 if i==0:der=[]
 der.append(dict(Rail=a,AE=l[0],Icoil=iw,Iknee=l[4],Peak=ip,Knee_margin=l[4]-ip,Est_hot_C=temp,Limit_C=.75*155,DWV_min_V=2*max(c['Vg2']-c['Vo'],c['Vo']),Bulk=poly[0],Vpeak=vhi,Limit_V=.3*poly[2],Polymer_A=it,Limit_A=poly[4]*.70,Loss_W=loss['nominal'][a],Hot_W=loss['hot'][a]))
write('Rail_summary.csv',ss);write('Parts/Derating.csv',der)
