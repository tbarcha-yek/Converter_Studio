"""Create editable board-level TI benches with the supplied TI macro and an explicit cycle detector.
Run after build.cjs. The left-hand pin cluster and model are read from the original or existing POP sheets.
"""
from pathlib import Path
import sys,re,json,math,hashlib
from collections import defaultdict
here=Path(__file__).resolve().parent
cfg={c['id'].split('_')[1].replace('V',''):c for c in json.loads((here/'../Calculations/configs.json').read_text())}
blocks=lambda name,t:re.findall(r'(?ms)^\.'+name+r'\n.*?^\.End'+name+r'\n',t)
def attrs(t):return {k.lower():v for k,v in re.findall('(?im)^Property name="(.*?)" value="(.*?)"',t)}
def position(t):return tuple(map(int,re.search(r' x=(-?\d+) y=(-?\d+) orient=',t).groups()))
def stype(t):return re.search('name="([^"]+)"',t)[1]
def prop(t,key,value):
 t,n=re.subn(f'(?im)^(Property name="{key}" value=")[^"]*"',lambda m:m[1]+str(value)+'"',t); assert n==1,(key,n);return t
def num(x):return f'{x:.10g}'
def eng(x):
 if x==0:return '0'
 e=max(-12,min(3,math.floor(math.log10(abs(x))/3+1e-6)*3));return num(x/10**e)+{-12:'p',-9:'n',-6:'u',-3:'m',0:'',3:'k'}[e]
def style(iname='Instance'):
 return ''.join(f'Property name="Style{kind}" value="Default{custom}" autopos=1 normal=Left rotated=Left visible=0 font=Default order=-1\n' for kind,custom in [('Normal',iname),('Selected','Selected' if iname=='Instance' else 'Selected'+iname)])
def symbol(name,x,y,ref='',value='',label='',o=0):
 t=f'.Instance\nAttributes type=symbol name="{name}" selected=0 protected=0 x={x} y={y} orient=N{o} \n'+style()
 def p(k,v,fmt='autopos=1 normal=Left rotated=Left visible=0'):return f'Property name="{k}" value="{v}" {fmt} font=Default order=-1\n'
 pos=lambda dy:f'autopos=0 x=150 y={dy} align=LeftBase linear=1'
 if name in ('gnd','term'):
  t+=p('netname','')
  if name=='term':t+=p('VALUE',value,'autopos=1 normal=Right rotated=Bottom')
 else:
  if name!='probev_new':t+=p('MODEL',ref[0])
  t+=p('REF',ref,pos(-180 if name=='cs_comp' else 180) if name!='probev_new' else 'autopos=1 normal=Left rotated=Left visible=0')
  t+=p('VALUE',value)
  if name=='cs_ind_s':t+=p('IC',0)
  if label:t+=p('LABEL',label,pos(315 if name!='cs_comp' else -330))
 return t+'.EndInstance\n'
def annotation(x,y,msg,bold=False,size=9):return f'.TextAnnotation\nAttributes orient=N0 x={x} y={y}  \nTextInfo text="{msg}" font="arial" size="{size}" italics="false" bold="{str(bold).lower()}" \n'+style('Text')+'Property name="TextAlignment" value="AlignLeft" autopos=1 normal=Left rotated=Left visible=0 font=Default order=-1\n.EndTextAnnotation\n'
def wire(x1,y1,x2,y2):
 assert x1==x2 or y1==y2
 a=f'x1={x1} y1={y1} x2={x2} y2={y2}'
 return f'Wire {a}\n.Wire\nAttributes {a} \n'+style('Wire').replace('normal=Left rotated=Left','normal=Bottom rotated=Bottom').replace('font=Default','font=User4')+'.EndWire\n'
def inspect(t):
 # Independently derive electrical connectivity from actual drawn geometry, ignoring any cached names.
 si={stype(s):sorted([(int(p),int(x),int(y),k) for k,p,x,y in re.findall('(?m)^Pin name="(.*?)" order=(\\d+) x=(-?\\d+) y=(-?\\d+)',s)]) for s in blocks('Symbol',t)}
 wires=[tuple(map(int,w)) for w in re.findall('(?m)^Wire x1=(-?\\d+) y1=(-?\\d+) x2=(-?\\d+) y2=(-?\\d+)',t)]
 graph={}; pins={}; comp={}; names=defaultdict(set)
 def root(x):
  while x in graph:x=graph[x]
  return x
 def join(a,b):
  if root(a)!=root(b):graph[root(b)]=root(a)
 for x,y,z,w in wires:join((x,y),(z,w))
 allpins=[]
 for i,s in enumerate(blocks('Instance',t)):
  k=stype(s);x,y=position(s);a=attrs(s);ori=int(re.search(' orient=N(\\d+)',s)[1]);ref=a.get('ref','@'+str(i));assert ref not in comp;comp[ref]=(k,a);pins[ref]=[]
  for order,xp,yp,p in si[k]:
   for _ in range(ori//90):xp,yp=-yp,xp
   pt=x+xp,y+yp;allpins.append(pt);pins[ref].append((pt,p))
   if k in ('term','gnd'):names[pt].add(a['value'] if k=='term' else '0')
 for (x,y) in set(allpins+[p for a,b,c,d in wires for p in [(a,b),(c,d)]]):
  for a,b,c,d in wires:
   if (a==c==x and min(b,d)<=y<=max(b,d)) or (b==d==y and min(a,c)<=x<=max(a,c)):join((x,y),(a,b))
 labels=defaultdict(set)
 for pt,ns in names.items():labels[root(pt)]|=ns
 assert all(len(v)==1 for v in labels.values()),labels
 internal={};nodes={'0':0};devs={};counts=defaultdict(int)
 for ref,ps in pins.items():
  if ref.startswith('@'):continue
  ns=[];k,a=comp[ref]
  for pt,p in ps:
   n=root(pt); name=next(iter(labels[n])) if n in labels else internal.setdefault(n,'INT'+str(len(internal)+1))
   nodes.setdefault(name,len(nodes));ns.append(name)
   if k!='probev_new':counts[name]+=1
  devs[ref]=(k,a,ns)
 assert not [n for n,i in counts.items() if i<2 and n!="POPOUT"],[(n,[d for d,(_,_,ns) in devs.items() if n in ns]) for n,i in counts.items() if i<2 and n!="POPOUT"]
 return devs,nodes
def get_model(txt):
 return txt.split('Text value=".simulator',1)[1].split('"\nSimulatorMode',1)[0].split('* TPS7H4104 SIMPLIS Model',1)[1].replace(r'\n','\n')
def make(source,u,variant,start,locked):
 prefix=u+('_1V8' if u=='U1' else '_1V0_0V9'); rows=['18'] if u=='U1' else ['10','09']
 clk=875 if u=='U1' else 375
 phys={1:rows[0],4:rows[0],2:rows[-1],3:rows[-1]}
 base=source.read_text(); header=base.split('.Instance\n',1)[0]
 lib=(here/'Renesas/Equivalent/0V8_Equivalent.sxsch').read_text()
 extra=''.join(s for s in blocks('Symbol',lib) if stype(s) in ('cs_comp','cs_vsrc_s','cs_ind_s') and 'name="'+stype(s)+'"' not in header)
 header=header.replace('.EndSymbolLibrary',extra+'.EndSymbolLibrary')
 inst=[];ww=[];tt=[]
 add=lambda k,x,y,*args,**kw: inst.append(symbol(k,x,y,*args,**kw))
 def line(x,y,x2,y2):ww.append(wire(x,y,x2,y2))
 def note(*args):tt.append(annotation(*args))
 def flag(x,y,n):add('term',x-240,y,value=n,o=180);line(x-240,y,x,y)
 def src(x,y,n,ref,val,lab,kind='cs_vsrc_s'):
  flag(x,y,n);line(x,y,x,y+240);add(kind,x,y+240,ref,val,lab);line(x,y+720,x,y+960);add('gnd',x,y+960)
 def cap(x,y,ref,c,ic=0):add('cap',x,y,ref,eng(c)+' IC='+eng(ic),eng(c))
 def res(x,y,ref,r):add('res',x,y,ref,eng(r),eng(r))
 def bank(x,y,ref,c,r,l=0):
  line(x,y,x,y+240);cap(x,y+240,'C'+ref,c);line(x,y+480,x,y+720);res(x,y+720,'RE'+ref,r)
  if l>0:
   line(x,y+1080,x,y+1320);add('cs_ind_s',x,y+1320,'LE'+ref,eng(l),eng(l))
   # Explicitly damp high-frequency simulation path. Same 100 MHz corner as Studio.
   line(x,y+1200,x+960,y+1200);line(x+960,y+1200,x+960,y+1440);res(x+960,y+1440,'RL'+ref,2*math.pi*100e6*l)
   line(x+960,y+1800,x+960,y+2040);line(x,y+1800,x,y+2040);line(x,y+2040,x+960,y+2040);add('gnd',x,y+2040)
  else:line(x,y+1080,x,y+1200);add('gnd',x,y+1200)
 for s in blocks('Instance',base):
  x,y=position(s)
  if x>=6400:continue
  s=re.sub('(?m)^Netnames .*\n','',s)
  p=attrs(s);r=p.get('ref','')
  if re.fullmatch('L[1-4]',r):
   c=cfg[phys[int(r[1])]];s=prop(prop(s,'IND',eng(c['L'])),'RSERIES',eng(c['RL']))
  elif r.startswith('RSC'):s=prop(s,'value',eng(cfg[phys[int(r[-1])]]['RSC']))
  elif r=='CSEQ':s=prop(s,'value','470n IC='+('0' if start else '3'))
  elif r=='RT':s=prop(s,'value',eng(cfg[rows[0]]['controller']['Rosc']))
  if p.get('value','')=='ENABLE':s=prop(s,'value','EN'+(rows[0] if y<=6000 else rows[-1]))
  inst.append(s)
 for m in re.finditer(r'(?m)^Wire x1=(\d+) y1=(\d+) x2=(\d+) y2=(\d+)',base):
  a,b,c,d=map(int,m.groups())
  if max(a,c)<6400:line(a,b,c,d)
 mode='STARTUP' if start else ('LOCKED POP' if locked else 'POP')
 note(240,240,f'{u}    /    TPS7H4104-SP    /    {mode}',True,12)
 note(240,660,'TI Rev A decoder' if variant=='TI_RevA' else 'Local phase trial decoder',True,10)
 note(240,960,'Forced VCO for diagnosis only' if locked else 'Internal oscillator retained')
 note(7200,240,'01     SUPPLY AND TIMING',True,11)
 note(7200,660,'6 V input ramp in 200 us. SYNC begins after 1 ms.' if start else '6 V DC. EN_SEQ initialized to 3 V. External enables asserted.')
 src(7800,1200,'VIN','V_IN','PWL NSEG=2 X0=0 Y0=0 X1=200u Y1=6 X2=155m Y2=6' if start else 'DC 6','200 us' if start else '6 V')
 for j in range(6):
  x=9600+j*1560;line(7800 if not j else x-1560,1200,x,1200);bank(x,1200,'BULK' if not j else 'IN'+str(j),100e-6 if not j else 10e-6,.035 if not j else .003)
 src(19680,1200,'SYNC','V_SYNC',f'PUL V1=0 V2=3.3 FREQ=1e6 DRATIO=0.5 DELAY={clk+1000000*start}n OFF_UNTIL_DELAY=YES',f'1 MHz +{clk} ns','cs_pulse_s')
 note(23040,240,'02     POP TRIGGER',True,11)
 note(23040,660,'SW1 rising at 3.05 V. Cold start uses transient only.' if start else 'SW1 rising at 3.05 V. Check 4 us repetition.')
 flag(23760,1200,'SW1');line(23760,1200,24480,1200)
 add('cs_comp',24480,1200,'D_POP','VPXDET IC=0');line(25080,1320,25440,1320);add('term',25440,1320,value='POPOUT')
 line(24480,1440,23760,1440);line(23760,1440,23760,1680);add('cs_vsrc_s',23760,1680,'V_POP','DC 3','3 V');line(23760,2160,23760,2400);add('gnd',23760,2400)
 for i,r in enumerate(rows):
  c=cfg[r];y=3720+i*6120;rail='V'+r;en_time={'18':100,'10':110,'09':120}[r]
  note(7200,y-720,f'0{i+3}     {c["Vo"]} V   /   {c["Io"]} A    /    CH '+', '.join(str(k) for k,n in phys.items() if n==r)+f'    /    {c["nC"]} bulk and {c["own"]["ncer"]} ceramic branches',True,11)
  flag(7680,y,rail);add('probev_new',7680,y,'Probe'+str(i+1),f'curveLabel= {rail} nowarn=true ylog=auto xlog=auto analysis=tran|pop')
  prev=7680
  for j in range(c['nC']+c['own']['ncer']):
   x=8880+2280*j;b=j<c['nC'];line(prev,y,x,y);bank(x,y,r+str(j+1),c['Cone'] if b else c['own']['Ccer1'],c['Rone'] if b else c['own']['Rcer1'],c['Lone'] if b else c['own']['Lcer1']);prev=x
  x=max(prev+2520,21600);line(prev,y,x,y);line(x,y,x,y+240);res(x,y+240,'RLOAD'+r,c['Vref']*(1+c['Rtop']/c['Rbot'])/c['Io']);line(x,y+600,x,y+960);add('gnd',x,y+960)
  t1=(130000+5000*i) if start else (20+880*i);t2=t1+380;dt=round(c['tI']*1e6,6)
  line(x,y,x+2400,y);x+=2400;line(x,y,x,y+240)
  val=f'PWL NSEG=5 X0=0 Y0=0 X1={t1}u Y1=0 X2={t1+dt:g}u Y2=-{c["dI"]} X3={t2}u Y3=-{c["dI"]} X4={t2+dt:g}u Y4=0 X5=155m Y5=0'
  add('cs_isrc_s',x,y+240,'I_STEP'+r,val,f'-{c["dI"]} A, {dt:g} us');line(x,y+720,x,y+960);add('gnd',x,y+960)
  y+=3120
  for px,st in [(7320,'EXTERNAL EN'),(12600,'FEEDBACK'),(15840,'PG'),(18480,'SOFT START'),(21120,'TYPE II COMPENSATION')]:note(px,y-480,st,True)
  src(7800,y,'EN'+r,'V_EN'+r,f'PWL NSEG=3 X0=0 Y0=0 X1={en_time}m Y1=0 X2={en_time*1000+1}u Y2=3.3 X3=155m Y3=3.3' if start else 'DC 3.3',f'{en_time} ms' if start else '3.3 V')
  line(7800,y,10080,y);line(10080,y,10080,y+240);res(10080,y+240,'REB'+r,1e4);line(10080,y+600,10080,y+960);add('gnd',10080,y+960)
  x=12960;flag(x,y,rail);line(x,y,x,y+120);res(x,y+120,'RFT'+r,c['Rtop']);line(x,y+480,x,y+600);flag(x,y+600,'FB'+r);line(x,y+600,x,y+720);res(x,y+720,'RFB'+r,c['Rbot']);line(x,y+1080,x,y+1200);add('gnd',x,y+1200)
  x=16080;flag(x,y,rail);line(x,y,x,y+240);res(x,y+240,'RPG'+r,1e4);line(x,y+600,x,y+960);flag(x,y+960,'PG'+r)
  x=18840;flag(x,y,'SS'+r);line(x,y,x,y+240);cap(x,y+240,'CSS'+r,c['Css']);line(x,y+480,x,y+960);add('gnd',x,y+960)
  x=22080;flag(x,y,'COMP'+r);line(x,y,x,y+240);res(x,y+240,'RS'+r,c['RS']);line(x,y+600,x,y+840);cap(x,y+840,'CS'+r,c['CS']);line(x,y+1080,x,y+1200);add('gnd',x,y+1200)
  line(x,y,x+2280,y);x+=2280;line(x,y,x,y+240);cap(x,y+240,'CP'+r,c['CP']);line(x,y+480,x,y+960);add('gnd',x,y+960)
  note(7560,y+1680,f'External EN at {en_time} ms. Load release at {t1/1000:g} ms, restore at {t2/1000:g} ms, {dt:g} us edges.' if start else f'After POP, load release at {t1} us, restore at {t2} us, {dt:g} us edges. Check SW1 to SW4.')
 core=header+''.join(inst+ww+tt)
 model=get_model(base)
 if locked:
  s='X$U44 254 348 255 331 327 SIMPLIS_VCO_BB  vars: FREQ0=1.66Meg VTOP=5 VBOT=0'
  assert model.count(s)==1
  model=model.replace(s,'* LOCAL DIAGNOSTIC. Internal VCO replaced by a delayed copy of SYNC.\nRLOCALIN 254 327 1G\nRLOCALOFF 348 327 1G\nRLOCALRAMP 255 327 1G\nX$U44 331 255 327 326 SIMPLIS_DIGI1_BUF_Y vars: IC=0 RIN=100Meg ROUT=10 HYSTWD=1 VOL=0\n+ VOH=5 DELAY=137n TH=2.5')
 pop='.POP TRIG_GATE=!D_POP TRIG_COND=0_TO_1 MAX_PERIOD=20m\n+ CYCLES_BEFORE_LAUNCH=2500 CONVERGENCE=1n TD_RUN_AFTER_POP_FAILS=0'
 analysis='.options\n+ PSP_NPT='+('1450001' if start else '170001')+'\n+ POP_ITRMAX=100\n+ POP_OUTPUT_CYCLES=8\n+ SNAPSHOT_INTVL=0\n+ SNAPSHOT_NPT=11\n+ MIN_AVG_TOPOLOGY_DUR=1a\n+ AVG_TOPOLOGY_DUR_MEASUREMENT_WINDOW=128\n'+('.tran 145m 0' if start else pop+'\n.tran 1.7m 0')
 m='.MODEL VPXDET COMP RIN=1e12 ROUT=10 VOL=0 VOH=5 HYSTWD=100m DELAY=0\n* TPS7H4104 SIMPLIS Model'+model
 tail='.simulator SIMPLIS\n.keep *V\n.keep *I\n'+analysis+'\n.simulator DEFAULT\n'+m
 sx=core+'Text value="'+tail.replace('\n',r'\n')+'"\nSimulatorMode value="Simplis"\nView x=-360 y=-240 zoom=8 snapgrid=120\n.EndSchematic\n.EndComponent\n'
 devs,nodes=inspect(sx);cfgpins=devs[u][2]
 assert [cfgpins[p-1] for p in (19,20,38,39)]==['EN'+phys[k] for k in (1,2,3,4)]
 assert cfgpins[6]=='SW1' and devs['D_POP'][2][1:]==['SW1',devs['V_POP'][2][0]] and cfgpins[28]=='SYNC'
 assert all(devs[f'L{i}'][2]==[f'SW{i}','V'+phys[i]] for i in range(1,5))
 assert all(devs[f'V_EN{r}'][2]==['EN'+r,'0'] for r in rows)
 for r in rows:
   points={int(k):float(v) for k,v in re.findall(r'X(\d)=([\d.]+)u',devs['I_STEP'+r][1]['value'])}
   assert points[2]-points[1]==points[4]-points[3]==2
 rel='Startup' if start else 'Locked_POP' if locked else 'POP'
 target=here/'TI'/rel/(prefix+'_'+variant+'_'+rel)
 target.parent.mkdir(exist_ok=True,parents=True)
 target.with_suffix('.sxsch').write_bytes(sx.replace('\n','\r\n').encode())
 # Direct numerical-net alternative independently obtained from the drawing.
 lines=['* VPX   '+target.name,'* Standalone bench. Read README.md before interpreting switching waveforms.']
 for ref,(k,a,ns) in devs.items():
  nw=' '.join(str(nodes[n]) for n in ns)
  if k=='probev_new':continue
  if k=='TPS7H4104_ASCII':lines.append('X'+ref+' '+nw+' TPS7H4104')
  elif k=='cs_comp':lines.append('!'+ref+' '+nw.split()[0]+' 0 '+' '.join(nw.split()[1:])+' '+a['value'])
  elif k=='rcw_ind_lossy':
   left,right=nw.split();node=len(nodes)+int(ref[-1]);lines.extend([f'{ref} {left} {node} '+a['ind'],f'RDC{ref} {node} {right} '+a['rseries'],f'RSH{ref} {left} {node} '+a['rshunt']])
  else:lines.append(ref+' '+nw+' '+a['value'])
 lines.extend(f'.NODE_MAP {n} {b}' for n,b in nodes.items() if not n.startswith('INT') and n!='0')
 lines.append('.PRINT '+' '.join('V('+str(nodes[n])+')' for n in nodes if not n.startswith('INT') and n!='0')+' I(L1) I(L2) I(L3) I(L4)')
 lines.append(analysis)
 def fold(s):
  if len(s)<98 or '\n' in s:return s
  out=['']
  for word in s.split():
   if len(out[-1])+len(word)>95:out.append('+')
   out[-1]=(out[-1]+' '+word).lstrip()
  return '\n'.join(out)
 target.with_suffix('.net').write_text('\n'.join(map(fold,lines))+'\n'+m.replace(r'\t','\t')+'\n.END\n')
 print(target.name,len(devs),'devices',len(nodes),'nodes',hashlib.sha256(model.encode()).hexdigest()[:16])
if __name__=='__main__':
 for u in ('U1','U2'):
  for k in ('TI_RevA','PhaseTrial'):
   source=next((Path(sys.argv[1]) if len(sys.argv)>1 else here/'TI/POP').glob(f'{u}_*{k}*.sxsch'))
   for st,lk in [(True,False),(False,True),(False,False)]:make(source,u,k,st,lk)
