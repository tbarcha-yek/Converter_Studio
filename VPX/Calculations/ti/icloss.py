"""TPS7H4104-SP power and rating screen. All source values documented in IC_loss_method.csv."""
from pathlib import Path
import math,csv,itertools
base=Path(__file__).resolve().parent.parent.parent/'TI'
checks=base/'Checks'
def read(p):
 with open(p,encoding='utf-8-sig') as f:return list(csv.DictReader(f))
def write(suffix,rows):
 with open(checks/f'IC_loss_{suffix}.csv','w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader()
  for r in rows:w.writerow({k:format(v,'.10g') if isinstance(v,float) else v for k,v in r.items()})
def ccm(vin,vo,target,F,L,rcu,rh,rl,td,vf,rd):
 # Constant R per interval, A = driving voltage prior to resistive drops.
 dead=td*F
 def orbit(D):
  parts=[(D,vin-vo,rh+rcu),(dead,-vo-vf,rd+rcu),(1-D-2*dead,-vo,rl+rcu),(dead,-vo-vf,rd+rcu)]
  trans=[(f,A/R,-math.expm1(-f*R/(L*F)),F*L/R) for f,A,R in parts]
  i=0;mult=1
  for f,eq,h,tau in trans:i+=(eq-i)*h;mult*=1-h
  start=i=i/(1-mult)
  out=[]
  for f,eq,h,tau in trans:
   diff=i-eq
   j=i-diff*h;avg=eq*f+diff*tau*h
   sq=eq*eq*f+2*eq*diff*tau*h+diff*diff*tau*h*(1-h*.5)
   out.append((avg,sq,i,j))
   i=j
  assert abs(start-i)<1e-9
  return sum(r[0] for r in out),out
 lo,hi=0,1-2*dead
 for _ in range(46):
  D=(lo+hi)*.5
  avg,out=orbit(D)
  if avg>target:hi=D
  else:lo=D
 hs,d1,ls,d2=out;mn=hs[2];pk=hs[3];m2=sum(x[1] for x in out)
 lossHS=rh*hs[1];lossLS=rl*ls[1];lossBD=vf*(d1[0]+d2[0])+rd*(d1[1]+d2[1])
 res=vin*hs[0]-vo*avg-lossHS-lossLS-lossBD-rcu*m2
 assert mn>0 and abs(avg-target)<1e-9 and abs(res)<1e-8
 return dict(I_avg_A=avg,I_rms_A=math.sqrt(m2),I_min_A=mn,I_pk_A=pk,D_HS=D,HS_avg_A=hs[0],LS_avg_incl_diode_A=avg-hs[0],HS_rms_A=math.sqrt(hs[1]),LS_rms_channel_A=math.sqrt(ls[1]),P_HS_W=lossHS,P_LS_W=lossLS,P_diode_W=lossBD,Power_check_residual_W=res)
d=read(base.parent/'Studio/Studio_predictions.csv')
w=read(checks/'First_order_checks.csv')
ch=[(1,2,4,3),(1,4),(2,3)]
def simulate(IC,profile,vin,factor):
 hot=profile!='Nominal'
 rh,rl,iq,tdead,vf,rd,trf,qeq=(.092,.080,.0187,50e-9,.90,.030,25e-9,30e-9) if hot else (.0605,.0545,.0088,33e-9,.7,.020029,12e-9,15e-9)
 data=[]
 for j in ([0] if IC=='U1' else [1,2]):
  row=d[j];params=w[j]
  F=float(row['Fsw_Hz'])*factor
  V=(float(params['Vdiv_high'])+float(params['Vsense_leakage_bound_V'])) if hot else float(row['PredictedDC_V'])
  I=float(row['Iout_A'])/len(ch[j]);L=(3.3e-6 if not j else 2.2e-6)*(.8 if hot else 1.)
  rcu=(.0125 if not j else .0088)*1.393 if hot else (.0104 if not j else .0073)
  for idx,channel in enumerate(ch[j]):
   target=I*((1.1 if idx%2==0 else .9) if hot else 1.)
   m=ccm(vin,V,target,F,L,rcu,rh,rl,tdead,vf,rd)
   # Equal effective turn-on and turn-off overlap durations, lower current on turn-on.
   p_cross=.25*vin*F*trf*(m['I_min_A']+m['I_pk_A'])
   p_charge=vin*qeq*F
   data.append(dict(IC=IC,Scenario=profile,Channel=channel,Output=row['Project'],Vin_V=vin,Vout_V=V,F_kHz=F/1000,L_uH=L*1e6,DCR_mohm=rcu*1e3,HS_mohm=rh*1000,LS_mohm=rl*1000,Dead_each_ns=tdead*1e9,Diode_V=vf,Diode_mohm=rd*1000,Overlap_sum_ns=trf*1e9,Other_charge_nC=qeq*1e9,**m,P_overlap_W=p_cross,P_charge_W=p_charge,P_channel_before_Iq_W=m['P_HS_W']+m['P_LS_W']+m['P_diode_W']+p_cross+p_charge))
 assert len(data)==4
 for id in set(x['Output'] for x in data): assert abs(sum(x['I_avg_A'] for x in data if x['Output']==id)-float(next(x['Iout_A'] for x in d if x['Project']==id)))<1e-8
 watts=sum(r['P_channel_before_Iq_W'] for r in data)+iq*vin
 fields=['P_HS_W','P_LS_W','P_diode_W','P_overlap_W','P_charge_W']
 totals={k:sum(r[k] for r in data) for k in fields}
 assert abs(sum(totals.values())+iq*vin-watts)<1e-10
 hu=max(x['HS_avg_A'] for x in data);lu=max(x['LS_avg_incl_diode_A'] for x in data);su=max(x['I_avg_A'] for x in data);pu=max(x['I_pk_A'] for x in data)
 s=dict(IC=IC,Scenario=profile,Vin_V=vin,F_kHz=F/1000,**totals,Iq_package_mA=iq*1000,P_bias_W=iq*vin,P_package_W=watts,DeltaT_at_19_CperW=19*watts,Tj_at_80C_19CperW_C=80+19*watts,Allowable_theta_at_80C_for_Tj125_CperW=45/watts,Allowable_TA_at_19_for_Tj125_C=125-19*watts,Max_HS_avg_A=hu,Max_LS_avg_incl_diode_A=lu,Max_SW_avg_A=su,Max_peak_A=pu,HS_avg_margin_A=2.18-hu,LS_avg_margin_A=2.5-lu,SW_avg_margin_A=3-su,HS_trip_min_minus_peak_A=5-pu,LS_source_trip_min_minus_peak_A=4.2-pu,Package_mW_per_extra_nC_each=4*vin*F*1e-6,Package_mW_per_extra_ns_total_each=.25*vin*F*sum(r['I_min_A']+r['I_pk_A'] for r in data)*1e-6)
 return s,data
profiles=[('Nominal',6.,1.)]+[('Hot '+('low' if v<6 else 'high')+' line '+('slow' if f<1 else 'fast'),v,f) for v,f in itertools.product([5.7,6.3],[45.25/48,51.50/48])]
sums=[];rows=[]
for ic in ['U1','U2']:
 for p,v,f in profiles:
  s,a=simulate(ic,p,v,f);sums.append(s);rows.extend(a)
  print(ic,p,'P %.4f W   T %.2f   HS %.3f LS %.3f SW %.3f Ipk %.3f'%(s['P_package_W'],s['Tj_at_80C_19CperW_C'],s['Max_HS_avg_A'],s['Max_LS_avg_incl_diode_A'],s['Max_SW_avg_A'],s['Max_peak_A']))
write('packages',sums);write('channels',rows)
# Independent comparison with TI channel data. No fit to these reference curves.
cmp=[]
for v,vo,ia,fig,eta in [(5.,1.8,2.,'6-29',89),(7.,1.8,2.,'6-35',88),(5.,1.2,1.5,'6-27',87),(7.,1.2,1.5,'6-33',84),(5.,.8,2.,'6-26',79)]:
 rh,rl=(.062,.055) if v==5 else (.059,.054)
 F=500e3;rcu=.0064
 m=ccm(v,vo,ia,F,3.3e-6,rcu,rh,rl,33e-9,.7,.020029)
 watt=m['P_HS_W']+m['P_LS_W']+m['P_diode_W']+v*F*(.25*12e-9*(m['I_min_A']+m['I_pk_A'])+15e-9)+v*.0088/4
 copper=rcu*m['I_rms_A']**2
 eff=100*vo*ia/(vo*ia+watt+copper)
 cmp.append(dict(Figure='TI SLVSH61E '+fig,Vin_V=v,Vout_V=vo,Iphase_A=ia,f_kHz=500,Ta_C=25,L_uH=3.3,IC_per_channel_incl_quarter_Iq_W=watt,TI_test_inductor_DCR_heat_W=copper,Estimated_eff_pct=eff,Approx_TI_graph_pct=eta,Approx_delta_pp=round(eff-eta,1)))
write('crosscheck',cmp)
ds='https://www.ti.com/lit/ds/symlink/tps7h4104-sp.pdf'
coil='https://www.coilcraft.com/getmedia/63e6e233-cff1-40b9-9e5d-f0f490094f44/xgl7030.pdf'
kem='https://www.tti.com/content/dam/tti-commons/supplier/kemet/doc/kemet-metcom-mpx-metal-composite-power-inductors-datasheet-specifications.pdf#page=5'
mac='https://www.ti.com/lit/zip/SLVMED0'
method=[
('Scope','Full-load losses in each IC package. Both U2 rails active. Excludes board losses and all external parts. Add each package once.','Engineering estimate'),
('Operating points','The nominal case uses 6 V, nominal clock and component values, equal sharing and Studio DC. Hot cases use 5.7 or 6.3 V, clock factors 45.25/48 or 51.50/48 per ISL74420 oscillator, 80% inductance and the high divider voltage plus sense leakage.','Studio_predictions.csv and First_order_checks.csv'),
('Current allocation','The hot sensitivity uses alternating 110% and 90% current shares within each rail. Their sum preserves the commanded load. This is an assumed stress test. The device data do not guarantee sharing at these values.','Assumption'),
('Periodic solution','For each phase solve L di/dt = E - Ri over HS, diode, LS and diode intervals, where E is Vin - Vo, -Vf - Vo or -Vo. R includes the external winding plus the active path. Impose periodic current and iterate duty until the specified average flows.','Exact exponential segments for prescribed currents, without controller dynamics'),
('Rds on','At 6 V interpolate the 5 and 7 V typical 25 °C resistances, giving 60.5 and 54.5 mΩ. Use the larger 5 V maxima at 125 °C, 92 and 80 mΩ, for all hot cases. These test values at 500 mA are proxies at the design currents.','SLVSH61E §6.5 p11 '+ds),
('DCR','Resistance influences current ripple and duty only. At 25 °C use typical 10.4 / 7.3 mΩ. Multiply maximum 12.5 / 8.8 mΩ by 1.393 for a 100 °C rise using a 0.00393 per °C copper coefficient.','Coilcraft XGL7030 '+coil),
('Channel conduction','Integrate R i² separately over each MOSFET on interval. Divide the energy by the switching period. HS and LS currents are cycle averages. The LS stress column includes diode time. The channel RMS excludes diode time.','Model'),
('Diode conduction','Integrate Vf i + rd i² over both dead intervals. The nominal 0.700 V and 20.029 mΩ use TI Rev A D19. Dead time is 33 ns per edge from the datasheet. The macro instead uses 36 ns. Hot 0.90 V, 30 mΩ and 50 ns are assumptions.','SLVSH61E §6.5 p10 '+ds+' and SLVMED0A '+mac),
('Power closure','Power_check_residual_W is Vin times HS cycle average minus Vo times phase average, winding DCR loss, HS, LS and diode losses. It checks the periodic conduction calculation before adding the separate dynamic and bias budgets.','Numerical check'),
('Transition overlap','P = Vin f (Imin + Ipk) (tr + tf) / 4. Use equal rise and fall durations with assumed total overlap of 12 ns nominal and 25 ns hot per cycle. These values need hardware confirmation.','Assumption'),
('Other switching energy','P = Vin f Qeq per channel. The assumed 15 nC nominal or 30 nC hot combines residual Coss, recovery and incremental gate drive energy divided by Vin. Excludes the conduction, overlap and static bias terms. Replace with device data when available.','Assumption'),
('Bias current','Vin times combined non-switching IQ_VIN and IQ_PVIN once per package. Use 6.7 + 2.1 mA nominal or 15 + 3.7 mA hot. Verify supply partition and bias in switching operation.','SLVSH61E §6.5 p9 '+ds),
('Package','Sum four channel powers plus one bias term. The sensitivity columns give additional package mW per nC or ns applied to every channel. No guaranteed switching loss maximum is available.','Model'),
('Electrical limits','Per channel, compare HS, LS and total SW averages against 2.18, 2.5 and 3 A. Instantaneous peaks are compared separately against 5 A HS and 4.2 A LS minimum sourcing trip thresholds. Test conditions and detection delays differ from actual switching.','SLVSH61E §§6.3, 6.5 '+ds),
('Thermal','Illustrative Tj = 80 °C + 19 °C/W times package power. Required effective thermal resistance is (125 - 80) / P. Parameters are fixed to the stated temperature screens without thermal iteration. Exceeding 125 °C flags insufficient margin.','SLVSH61E §§6.3–6.4 '+ds),
('Thermal verification','The 80 °C ambient is the design screen. TI thermal metrics apply to a test board. Use actual board thermal paths, neighbor heating, exposed-pad attachment, airflow or vacuum conditions. Confirm losses and junction temperature on hardware.','Engineering requirement'),
('Crosscheck','Compare a separate 500 kHz channel model with the nearest typical 25 °C graphs, visually rounded to about 1 percentage point. Apply the same switching assumptions, exact 5 or 7 V nominal resistances, one quarter of bias, and external MPX1D1250L3R3 DCR only.','SLVSH61E §6.7 pp17–18 '+ds),
('Crosscheck scope','The TI test inductor DCR is 6.4 mΩ typical. Core and AC copper, capacitors and board losses are absent. The test conditions differ from these designs. No empirical adjustment was applied. Verify actual switching losses and sharing on the intended board.','KEMET MPX table 1 '+kem)]
write('method',[dict(Item=a,Calculation_or_limit=b,Source_or_status=c) for a,b,c in method])
