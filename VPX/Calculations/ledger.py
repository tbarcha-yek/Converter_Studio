"""Link each schematic item and applicable derating rules to a quantitative screen or open evidence."""
from summary import *
import xml.etree.ElementTree as ET, re
B=read('Hardware/BOM.csv');checks=[];ledger=[];net=[]
def check(a,title,z):
 assert z,(a,title)
 checks.append(dict(scope=a,test=title,status='PASS'))
for a in dict.fromkeys(x['Assembly'] for x in B):
 p=D/'Hardware'/a;t=ET.parse(next(p.glob('*.xml')));s={v.attrib['ref']:v for v in t.findall('./components/comp')};bb={v['Ref']:v for v in B if v['Assembly']==a}
 check(a,'KiCad ERC','Errors 0  Warnings 0' in next(p.glob('*erc.txt')).read_text())
 check(a,'reference set and count '+str(len(bb)),set(s)==set(bb))
 for j,x in bb.items():
  v=s[j]
  assert x['Value']==v.findtext('value'),(a,j,x['Value'],v.findtext('value'))
  m=v.findtext('fields/field[@name="MPN"]')
  if x['MPN']!='Select to specification':assert x['MPN']==m,(a,j,m,x['MPN'])
 check(a,'Value and selected MPN per KiCad symbol',True)
 for v in t.findall('./nets/net'):
  for y in v.findall('node'):
   net.append(dict(Assembly=a,Net=v.attrib['name'].lstrip('/'),Ref=y.attrib['ref'],Pin=y.attrib['pin']))
write('Hardware/Connected_pins.csv',net)
G=by('Parts/GaN_drive.csv');derate=by('Parts/Derating.csv');px=read('Parts/Power_breakdown.csv');tc=read('Parts/TI_packages.csv');ga={x['Pin']:x for x in read('Parts/Gate_resistors.csv') if x['Status']=='baseline'}
for r in B:
 a=r['Assembly'];ti=a in ('U1','U2');Ref=r['Ref'];role=r['Role'];id=r['Rail'];idx=ids.index(id) if id in ids else 6;c=cs[idx];v=c['Vo'];din=derate[id] if id in ids else None
 stress=allowed='';flag='OPEN';add='';u='';rule='';b=12 if a=='6V_IBC' else 6.3;pv=6.3 if a=='0V8' or ti else 12
 if not ti:rr=[x for x in px if x['Rail']==id and x['Case']=='hot balanced']
 def record():
  ledger.append(dict(Assembly=a,Rail=id,Ref=Ref,Qty=r['Qty'],Role=role,Value=r['Value'],MPN=r['MPN'],Table=rule,Metric=u,Stress=stress,Limit=allowed,Disposition=flag,Review=add))
 def screen(metric,x,y,note,ref):
  global u,stress,allowed,flag,add,rule
  u=metric;stress=round(float(x),7);allowed=round(float(y),7);flag='EXCEEDS' if float(x)>float(y) else 'CONDITIONAL';add=note;rule=ref;record()
 if r['Qty']=='0':flag='DNI';add='Leave unpopulated';record();continue
 if Ref[0]=='L':
  screen('Hot spot proxy C',din['Est_hot_C'],din['Limit_C'],'20 K rise curve, DCR allowance, +10 C hot spot. Verify winding class and core heat.','M1')
  screen('Peak A',din['Peak'],din['Iknee'],f"{c['coil'][5]}% typical L drop, 25 C. Check differential L and fault peak.",'AE')
  u='Minimum DWV V';stress=din['DWV_min_V'];allowed='supplier DWV needed';flag='OPEN';rule='M1';add='2 x maximum ideal terminal differential, add ringing';record()
 elif Ref[0]=='Q':
  t=G[id];k='HS' if role=='High side' else 'LS'
  screen('VDS V',t['VDS_'+k+'_screen_V'],t['VDS_derated_V'],'Before overshoot. Check overshoot and radiation curve.','S1 analogous')
  screen('VGS V',t['PVCC_screen_max_V'],t['VG_MOS_proxy_max_V'],'MOS proxy. Obtain GaN-specific approval.','S1 analogous')
  screen('Peak A',din['Peak'],t['ID_derated_A'],'Repetitive SOA and fault energy outstanding.','S1 analogous')
  screen('Tj proxy C',hi(rr,k+'_Tj_est_C'),110,'Local board at 80 C assumed. Power screen requires installed thermal impedance.','S1 analogous')
 elif role=='Shunt':
  t=part[id]
  screen('Dissipation W',t['P_hot_W'],t['Derated_80C_W'],'80 C at part, check pulse energy.','R2')
  screen('Peak mV',t['Peak_envelope_mV'],t['V_power_limit_mV'],'sqrt(Pder x R), check vendor voltage limit and irregular pulses.','R2')
 elif role=='Four-channel buck':
  h=[x for x in tc if x['Chip']==a];screen('Tj C',hi(h,'Tj_C'),85,'Conservative PEM screen. Also above 110 C power ceiling.','M4')
  for key,n in [('SW_A',3),('HS_A',2.18),('LS_A',2.5)]:screen(key,hi(h,key),.70*n,'Phase average under 10% sharing error. Verify limit basis.','M4')
  screen('Vin V',6.3,5+.8*(7-5),'Assume 5 V nominal rated point. Confirm with parts engineer.','M4')
  screen('SYNC MHz',1.074,.70*4,'4 x PWM. Check lock on all channels.','M4')
  screen('EN or SYNC V',3.3,.80*7,'Logic only, use measured peak.','M4')
 elif Ref[0]=='U':
  dr=role=='Driver'
  screen('Bias V',b,min(.8*20,13.2 if dr else 19),'20 V absolute max, stay within recommended. Check LET-specific conditions.','M3')
  screen('Tj C',hi(rr,'Tj_drv_est_C' if dr else 'Tj_ctl_est_C'),110,'80 C ambient. Confirm installed thermal resistance and absolute power dissipation.','M3')
  if not dr:screen('SYNC MHz',1.074,.8*3,'Check actual trim and clock extremes.','M3')
  else:screen('PVCC mA',G[id]['PVCC_load_est_mA'],120,'150 mA test load proxy. Gate pulse levels in Gate_resistors.csv.','M3')
 elif Ref[0]=='C':
  if role=='Output bulk':
   screen('Vdc + peak V',din['Vpeak'],din['Limit_V'],'Solid proxy at 80 C. Resolve C1 note 4 for this polymer separately.','C1 analogous')
   screen('Arms',din['Polymer_A'],din['Limit_A'],'100 kHz rating x 0.70. Verify installed sharing, inrush and harmonics.','T2077')
  elif role=='Input bulk':
   if pv==12:rule='C1 unlisted';u='Voltage V';stress=12;add='Al polymer to spec. Select approved technology and verify input ripple.';record()
   else:screen('Input V',6.3,7.5,'Allow ringing, polymer applicability open.','C1 analogous')
   if not ti:
    screen('Input Arms',hi(rr,'CinPoly_one_rms_A'),1.9439 if a=='0V8' else 4.5,'No interleave credit. Common node '+str(round(hi(rr,'CinPoly_one_common_A'),3))+' A. 12 V target 4.5 A at temperature is a procurement allocation.','Input')
   else:
    u='Input Arms';rule='T2077';flag='OPEN';allowed=1.9439;stress='';add='Verify distribution among input bypass, plane and T541.';record()
  else:
   name=role.lower();vol=float(re.search(r'([\d.]+)\s*V',r['Specification'])[1]) if re.search(r'([\d.]+)\s*V',r['Specification']) else 16
   x=pv if ('input' in name or 'vin' in name) else float(din['Vpeak']) if name in ('output mlcc','hf bypass') else 3.3 if ti and name!='en_seq ac bypass' else b if 'bias' in name or 'controller' in name or 'driver' in name or 'seq' in name else 5.3
   screen('Voltage proxy V',x,.60*vol,'Supply or node envelope. Check peak, effective C, ripple, class and 100 V note for CCR/CKR/CDR below 10 V.','C1 analogous')
 elif Ref[0]=='R':
  if role in ga:screen('W mean',ga[role]['Mean_W'],.10,'0.25 W part, 0.40 planning factor. Verify pulse and drive current.','R2')
  elif r['Value']=='0R':rule='R2 link';add='Verify current, contact loss and fault transients.';record()
  elif role=='ISEN R':rule='R2';add='Check transient voltage across filter and clamp current. 40 mW planning limit.';record()
  else:
   R=float(r['Value'].rstrip('k'))*(1000 if r['Value'].endswith('k') else 1)
   V=3.3 if ti else 5.3
   if role in ('Feedback upper','Feedback top'):V=float(din['Vpeak'])-c['Vref']
   if role=='Upper divider trim / FRA injection':V=.00007*R
   if role in ('Feedback bottom','Feedback lower'):V=.62
   if role=='PG pullup' or role=='FLT pullup':V=5.3
   if role=='EN default':V=5
   if role=='IMON':V=2.5
   screen('W proxy',V*V/(R*.98),.04,'0.1 W floor and generic T1=70, T3=170 assumption. Check pulse, voltage, actual detail spec.','R2')
 else:raise ValueError(r)
write('Parts/Reference_derating.csv',ledger)
check('Regulators','Every reference in derating ledger',{(x['Assembly'],x['Ref']) for x in B}=={(x['Assembly'],x['Ref'])for x in ledger})
check('Clocks','58 positions represented',len(read('Clocks/Clock_BOM.csv'))==58)
check('Power','Final rail sum excludes bus and future LDO output',sum(x['Io']*x['Vo'] for x in cs[1:])==167.3)
check('SIMPLIS','30 schematic pairs with 21 active POP analyses',len(read('SIMPLIS/SIMPLIS_index.csv'))==30 and len(list((D/'SIMPLIS').rglob('*.sxsch')))==30 and sum('POP' in x['Analyses'] for x in read('SIMPLIS/SIMPLIS_index.csv'))==21)
write('Audit/Checks.csv',checks)
