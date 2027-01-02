"""Static checks, independent of the Studio schematic reader run by build.cjs.
Run with python3 audit.py. No simulator is invoked.
"""
import csv,json,re,sys,math,hashlib
from pathlib import Path
sys.dont_write_bytecode=True
import ti
here=Path(__file__).resolve().parent
config={c['id']:c for p in ('configs','rencfg') for c in json.loads((here/f'../Calculations/{p}.json').read_text())}
clocks={c['Net']:float(c['Delay_nom_ns'])*1e-9 for c in csv.DictReader((here/'../Clocks/Clock_sync.csv').open(encoding='utf-8-sig'))}
def val(num):
 try:return float(num)
 except ValueError:return float(num[:-1])*dict(k=1e3,m=1e-3,u=1e-6,n=1e-9,p=1e-12)[num[-1]]
def near(a,b):assert math.isclose(a,b,rel_tol=2e-7,abs_tol=1e-16),(a,b)
def stimulus(s,c):
 xy=dict((k,val(v)) for k,v in re.findall(r'([XY][0-9]+)=(\S+)',s))
 for idx in (1,3):near(xy[f'X{idx+1}']-xy[f'X{idx}'],c['tI'])
 for idx in (2,3):near(xy[f'Y{idx}'],-c['dI'])
 assert xy['Y1']==0==xy['Y4'] and xy['Y0']==0
 assert 0==xy['X0']<xy['X1']<xy['X2']<xy['X3']<xy['X4']
 if c['id']=='0V8':
  near(c['dI'],20);near(c['Io'],60);near(c['Io']-c['dI'],40)
  near(c['tI'],400e-9);near(c['dI']/c['tI'],50e6)
 return xy['X4']
def gate(s):
 vals={k:val(v) for k,v in re.findall(r'\b(FREQ|DRATIO|DELAY|V2)=(\S+)',s)}
 return vals
def lines(t):return re.sub(r'\n\+\s*',' ',t)
def check(f):
 text=f.read_text();s=f.with_suffix('.sxsch').read_text();board=f.name.startswith(('U1_','U2_'));ren='Renesas' in f.parts
 cold=f.parent.name=='Startup';equiv=f.parent.name=='Equivalent'
 top=lines(text.split('* BEGIN CONVERTER STUDIO EMBEDDED MODELS')[0].split('* TPS7H4104 SIMPLIS Model')[0]);d={};nodes={}
 for line in top.splitlines():
  if not line.strip() or line.startswith(('*','+')):continue
  r,*v=line.split()
  if r=='.NODE_MAP':nodes[v[0]]=v[1];continue
  if r.startswith('.'):continue
  assert r not in d,r;d[r]=[r]+v
 assert not re.search(r'(?im)^\.(include|lib)\s+',text)
 assert text.strip().endswith('.END') and 'SimulatorMode value="Simplis"' in s
 stop=val(re.findall(r'(?im)^\.tran\s+(\S+)',top)[0])
 assert ('.AC ' in top.upper())==(not cold and not board)
 assert s.count('TRIG_GATE=!D_POP')==int(not cold)
 assert s.count('TRIG_COND=0_TO_1')>=int(not cold)
 assert 'NaN' not in top and 'undefined' not in top
 trig=''
 if cold:assert '.pop ' not in top.lower() and '.ac ' not in top.lower()
 else:
  p=re.findall(r'(?im)^\.POP TRIG_GATE=(\S+) TRIG_COND=(\S+)',top);assert p==[('!D_POP','0_TO_1')],p
  assert top.lower().index('.pop ')<top.lower().index('.tran ') and s.count('TRIG_GATE=!D_POP')==1
  comp=d['!D_POP'];assert comp[2]=='0' and comp[4]==d['V_POP'][1] and 'value="D_POP"' in s
  trig='SW1' if board else 'CK_0' if equiv else 'CKP'
  assert comp[3]==nodes[trig] and d['V_POP'][3]=='DC'
  near(val(d['V_POP'][4]),3 if board else 2.5)
  assert comp[5]==('VPXDET' if board else 'G_COMP')
  assert f'.MODEL {comp[5]} COMP' in top
  if not board:
   assert '.AC DEC 200' in top and d['V_INJ'][1:3]==[nodes['FBT'],nodes['OUT']]
   near(gate(' '.join(d['V_'+trig]))['FREQ'],500000 if ren else 250000)
 def value(r,expect):near(val(d[r][3]),expect)
 if board:
  u=f.name[:2];rows=['18'] if u=='U1' else ['10','09'];ids=[ti.cfg[r]['id'] for r in rows]
  ph={1:rows[0],4:rows[0],2:rows[-1],3:rows[-1]};inst,_=ti.inspect(s)
  model=ti.get_model(s).replace(r'\t','\t')
  assert model in text
  if f.parent.name!='Locked_POP':assert hashlib.sha256(ti.get_model(s).encode()).hexdigest()[:16]==('7373c395bd4b8785' if 'PhaseTrial' in f.name else '9d7c5f3fc7d30734')
  assert ('X$U44 254 348 255 331 327 SIMPLIS_VCO_BB' in model)==(f.parent.name!='Locked_POP')
  assert len(d['X'+u])==44
  assert inst['D_POP'][2][1]=='SW1'
  assert inst['D_POP'][2][-1]==inst['V_POP'][2][0]
  assert d['X'+u][29]==nodes['SYNC']
  assert d['X'+u][7]==nodes['SW1']
  value('REBULK',.035);value('CBULK',100e-6)
  for serial in range(1,6):value('CIN'+str(serial),10e-6)
  value('RT',200e3);value('CREF',470e-9);value('CSEQ',470e-9)
  assert d['CSEQ'][1]==d['X'+u][42] and d['CSEQ'][4]==('IC=0' if cold else 'IC=3')
  assert d['CREF'][1]==d['X'+u][3] and d['RT'][1]==d['X'+u][4]
  assert all(d['X'+u][p]==nodes['VIN'] for p in (2,5,6,23,24))
  assert all(d['X'+u][p]=='0' for p in (1,21,22,40,41))
  assert d['!D_POP'][1]!=d['!D_POP'][3] and d['!D_POP'][3]==d['L1'][1]
  if not cold:
   assert 'CYCLES_BEFORE_LAUNCH=2500' in top
   assert 'TD_RUN_AFTER_POP_FAILS=0' in top
   near(val(d['V_IN'][4]),6)
  else:assert 'X1=200u' in d['V_IN'] and 'Y1=6' in d['V_IN']
  g=gate(' '.join(d['V_SYNC']));assert g['FREQ']==1e6 and g['DRATIO']==.5 and g['V2']==3.3
  assert abs(g['DELAY']-clocks['CLK_1V8' if u=='U1' else 'CLK_0V9_1V0']-(1e-3 if cold else 0))<1e-12
  for j,r in ph.items():
   c=ti.cfg[r];k=str(j)
   assert inst['L'+k][2]==['SW'+k,'V'+r]
   assert d['X'+u][[0,7,8,25,26][j]]==d['L'+k][1]==nodes['SW'+k]
   assert d['X'+u][[0,16,18,35,37][j]]==d['RSC'+k][1]
   assert d['X'+u][[0,13,14,32,33][j]]==nodes['PG'+r]
   for pin,net in zip(({1:(19,9,11,15),2:(20,10,12,17),3:(38,27,30,34),4:(39,28,31,36)})[j],['EN','SS','COMP','FB']):
    assert d['X'+u][pin]==nodes[net+r] and inst[u][2][pin-1]==net+r
   value('L'+k,c['L']);value('RDCL'+k,c['RL']);value('RSC'+k,c['RSC'])
  assert len(set(d['V_EN'+r][1] for r in rows))==len(rows)
  for r in rows:
   c=ti.cfg[r];assert stimulus(' '.join(d['I_STEP'+r]),c)<stop
   value('RLOAD'+r,c['Vref']*(1+c['Rtop']/c['Rbot'])/c['Io'])
   assert d['I_STEP'+r][1:3]==d['RLOAD'+r][1:3]==[nodes['V'+r],'0']
   for k,item in [('RS','RS'),('CP','CP'),('CS','CS'),('RFT','Rtop'),('RFB','Rbot'),('CSS','Css')]: value(k+r,c[item])
   value('REB'+r,1e4)
   if cold:assert 'X1='+{'18':'100m','10':'110m','09':'120m'}[r] in d['V_EN'+r]
   else:assert d['V_EN'+r][3:]==['DC','3.3']
   count=c['nC']+c['own']['ncer']
   assert len([k for k in d if re.fullmatch('C'+r+r'\d+',k)])==count
   for i in range(count):
    k=r+str(i+1);b=i<c['nC'];value('C'+k,c['Cone'] if b else c['own']['Ccer1']);value('RE'+k,c['Rone'] if b else c['own']['Rcer1']);value('LE'+k,c['Lone'] if b else c['own']['Lcer1'])
 else:
  k=next(key for key in config if f.name.startswith(key+'_'));ids=[k];c=config[k]
  assert len([dev for dev in d if re.fullmatch(r'L_IL\d+',dev)])==c['N']
  for j in range(c['N']):
   value('L_IL'+str(j),c['L']);value('R_S_IL'+str(j),c['RL']+(c['own'].get('Rsh',0) if equiv else 0))
   if equiv:
    g=gate(' '.join(d['V_CK_'+str(j)]))
    near(g['DELAY'],j/(c['N']*c['Fs']));near(g['FREQ'],c['Fs'])
   if ren:
    for e,v in [(('R_SH_' if equiv else 'R_SEN_'),'Rsh'),(('L_SH_' if equiv else 'L_SEN_'),'Lsh'),(('R_F_' if equiv else 'R_FIL_'),'Rfs'),(('C_F_' if equiv else 'C_FIL_'),'Cfs')]:
     value(e+str(j),c['own'][v])
  n=c['nC'];m=c['own']['ncer']
  assert re.findall(r'(?m)^\* CS_BANK VC\d (\d+)',top)==[str(n)]+([str(m)] if m else [])
  value('C_VC0',n*c['Cone']);value('R_S_VC0',c['Rone']/n);value('L_IVC0',c['Lone']/n)
  if m:
   value('C_VC1',m*c['own']['Ccer1']);value('R_S_VC1',c['own']['Rcer1']/m);value('L_IVC1',c['own']['Lcer1']/m)
  else:assert not any(q in d for q in ('C_VC1','R_S_VC1','L_IVC1','R_RSVC1'))
  assert d['V_VG'][3]=='DC';near(val(d['V_VG'][4]),c['Vg'])
  value('R_RLOAD',c['Vref']*(1+c['Rtop']/c['Rbot'])/c['Io'])
  if k=='0V8':
   assert n==12 and not m and c['N']==4
   for key,num in [('Cone',680e-6),('Rone',.005),('Lone',1.5e-9),('RS',4420),('CS',10e-9),('CP',510e-12)]:near(c[key],num)
  for r,item in [('R_COMP','RS'),('C_POLE','CP'),('C_COMP','CS'),('R_TOP','Rtop'),('R_BOT','Rbot')]:value(r,c[item])
  if not cold:
   assert stimulus(' '.join(d['I_STEP']),c)<stop
   assert d['I_STEP'][1:3]==d['R_RLOAD'][1:3]==[nodes['OUT'],'0']
  if ren and not equiv:
   assert 'R8 50 49 0.9' in text and 'R8 50 49 0.9' in s
   assert c['parts']['switches'].split()[0] in text
   split=k in ('3V3','1V2','2V5')
   assert ('V_BIAS' in d)==split
   if split:assert d['V_BIAS'][1]!=d['V_VG'][1] and d['V_BIAS'][2:]==['0','DC','6']
   bias=d['V_BIAS' if split else 'V_VG'][1]
   assert ('V_BIAS' in s)==split
   if not cold:
    g=gate(' '.join(d['V_CKP']))
    assert abs(g['DELAY']-clocks['CLK_'+k+('_A' if c['N']==4 else '')])<1e-12
   chips=[x for x in d if x.startswith('X_U')]
   assert len(chips)==3*c['N']//2
   assert sum('ISL73041' in d[k] for k in chips)==c['N']
   for j in range(1,1+c['N']//2):
    r='_U'+str(j);a=d['X'+r];assert len(a)==28 and a[25]=='ISL73847'
    assert a[4]==d['V_EN1'][1] and a[3]==d['V_CLK'+r][1] and a[13]==d['C_SS'+r][1]
    assert a[12]==d['R_SLOPE'+r][1] and a[1]==bias
    for prefix,num in [('C_SLP',100e-12),('C_VCC',1e-6),('R_IMON',10000),('C_IMON',10e-9),('R_PG',10000),('R_SYNC',100000),('C_VREF',100e-9),('R_PWM1',100000),('R_PWM2',100000)]:value(prefix+r,num)
    assert a[7]==a[9] and a[7]==d['C_VCC'+r][1]
    if c['N']==4:near(gate(' '.join(d['V_CLK'+r]))['DELAY'],(j-1)*500e-9)
    value('C_SS'+r,c['Css']);value('R_FS'+r,137000);value('R_SLOPE'+r,c['slope']*1000)
    g=gate(' '.join(d['V_CLK'+r]));assert g['FREQ']==1e6 and g['DRATIO']==.5 and g['V2']==5
    expected=clocks['CLK_'+k+(('_'+('A' if j==1 else 'B')) if c['N']==4 else '')]
    assert abs(g['DELAY']-expected)<1e-12
    for h,(p,sp,sn) in enumerate([(2,6,8),(24,20,18)]):
     branch=str((j-1)+h*c['N']//2);driver=d['X_U'+str(c['N']//2+(j-1)*2+1+h)]
     assert len(driver)==21 and driver[18]=='ISL73041'
     assert a[p]==driver[1] and driver[8]==nodes['X'+branch] and a[sp]==d['C_FIL_'+branch][1] and a[sn]==nodes['OUT']
     assert d['R_FIL_'+branch][1]==d['R_SEN_'+branch][1]
     assert driver[13]==bias and driver[2]==driver[11] and driver[5]==a[14]
     for prefix,num in [('R_DU',3570),('R_DL',6490),('C_AVCC',2.2e-6),('C_BOOT',330e-9),('C_PVCC',4.7e-6),('R_FB1',31600),('R_FB2',10000),('R_UGH',1.8),('R_UGL',.68),('R_LGH',.75),('R_LGL',.33),('C_FLT',10e-12)]:value(prefix+driver[0][1:],num)
   if c['N']==4:
    assert d['X_U1'][13]!=d['X_U2'][13] and d['X_U1'][7]!=d['X_U2'][7]
    for pin in [4,14,15,17,19,21]:assert d['X_U1'][pin]==d['X_U2'][pin]
    assert d['X_U2'][23]==d['X_U1'][17] and d['X_U1'][23]!=d['X_U2'][23]
   assert ('PWL' in d['V_EN1'])==cold
 return [str(f.with_suffix('.sxsch').relative_to(here)),str(f.relative_to(here)),' + '.join(ids),trig or 'off for startup',len(d),'POP, AC, step' if not board and not cold else 'POP, step' if not cold else 'enable + steps' if board else 'enable','PASS','UNRUN']
def studio_check():
 for key,c in config.items():
  q=json.loads((here/'../Studio'/f'{key}.cstudio').read_text())
  d=q['design']; assert q['baseline']==d and d['kind']=='buck'
  for k in ('Io','Vg'):near(q['at'][k],c[k])
  for k in ('Io','Fs','dI','dV','dR','Vg1','Vg2'):
   near(d['spec'][k],c[k]);near(q['fitted'][k],c[k])
  x={k:c[k] for k in ('N','L','RL','tI','nC','Cone','Rone','Lone')}
  x.update(C1=c['CS'],C2=c['CP'],R2=c['RS'],ncer=c['own']['ncer'])
  if x['ncer']:x.update({k:c['own'][k] for k in ('Ccer1','Rcer1','Lcer1')})
  for k,v in x.items():
   near(d['own'][k],v);near(q['fitted'][k],v)
  for k in ('inductor','outputCapacitor'):assert d['parts'][k]==c['parts'][k]
  st=d['extra']['step'];ctrl=d['extra']['controller121']
  assert st['mode']=='down' and ctrl['N']==c['N']
  near(st['rate'],c['dI']/c['tI']);near(ctrl['syncHz'],1e6);near(ctrl['syncHz']/ctrl['divider'],c['Fs'])
 print(f'{len(config)} Studio project definitions and fitted settings match the rail configurations.')
def bomcheck():
 parts=list(csv.DictReader((here/'../Hardware/BOM.csv').open(encoding='utf-8-sig')))
 for key,c in config.items():
  ren=not key.startswith('TPS')
  rail=key if ren else key.split('_')[-1]
  items=[x for x in parts if x["Rail"]==rail and float(x['Qty'])]
  def group(*roles):return [x for x in items if x["Role"] in roles]
  def count(*roles):return sum(int(x['Qty']) for x in group(*roles))
  def check(expected,*roles):near(sum(val(x['Value'])*int(x['Qty']) for x in group(*roles)),expected)
  assert count('Output bulk')==c['nC'] and count('Output MLCC','HF bypass')==c['own']['ncer']
  assert all(x['MPN']==c['parts']['outputCapacitor'] for x in group('Output bulk'))
  assert sum(x['MPN']==c['parts']['inductor'] for x in items)==c['N']
  check(c['RS'],'COMP R','COMP lead');check(c['CS'],'COMP C','COMP series zero');check(c['CP'],'COMP pole','COMP shunt pole')
  check(c['Rtop'],'Feedback top','Feedback upper','Upper divider trim / FRA injection');check(c['Rbot'],'Feedback bottom','Feedback lower')
  check(c['Css']*(c["N"]//2 if ren else 1),'Soft start','Soft start trim')
  if ren:
   check(c["N"]*c['own']['Rsh'],'Shunt');check(c['N']*c['own']['Rfs'],'ISEN R');check(c['N']*c['own']['Cfs'],'ISEN C')
   check(c['N']//2*100000,'EN default');check(c['N']//2*137000,'FS');check(c['N']//2*c['slope']*1e3,'SLOPE')
   assert all(x['MPN'] in c['parts']['switches'] for x in group('High side','Low side'))
   for role,e in [('AVCC bypass',2.2e-6),('PVCC bypass',4.7e-6),('Bootstrap',330e-9),('RDU',3570),('RDL',6490),('UGH',1.8),('UGL',.68),('LGH',.75),('LGL',.33)]:check(c["N"]*e,role)
  else:
   check(1e4,'EN pull-down '+rail);check(c['N']*c['RSC'],'Slope CH1','Slope CH2','Slope CH3','Slope CH4')
 print('Checked key component values and quantities against the hardware BOM for all 8 rails.')
studio_check()
bomcheck()
rows=[]
for f in sorted(here.glob('*/*/*.net')):
 try:rows.append(check(f))
 except Exception:print(f);raise
assert len(rows)==30 and len(list(here.glob('*/*/*.sxsch')))==30
from collections import Counter
assert Counter(r[3] for r in rows)=={'CK_0':8,'CKP':5,'SW1':8,'off for startup':9}
assert sum('AC' in r[5] for r in rows)==13
assert sum('step' in r[5] for r in rows)==25
with (here/'SIMPLIS_index.csv').open('w',newline='') as out:
 w=csv.writer(out);w.writerow(['Schematic','Netlist','Rails','POP source','Top-level elements','Analyses','Static checks','Simulator']);w.writerows(rows)
print(f'{len(rows)} pairs checked. {sum(r[3]!="off for startup" for r in rows)} active POP triggers. No SIMPLIS run.')
