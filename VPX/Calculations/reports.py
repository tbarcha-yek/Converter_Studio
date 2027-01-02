from pathlib import Path
import math,os,sys,fitz,csv,numpy as np,io
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
sys.path.insert(0,str(Path(__file__).resolve().parent))
from summary import *
for key,name in [('R','DejaVuSans'),('B','DejaVuSans-Bold')]:fm.registerFont(TTFont(key,'/usr/share/fonts/truetype/dejavu/'+name+'.ttf'))
navy='#102C45';slate='#486275';blue='#23679B';sea='#03796F';pale='#EDF4F6';line='#CAD9E0';rust='#A74012';amber='#FFF0E2';white='#FFFFFF';mint='#E0F3EF'
H=792;X=40;W=532
def label(x,y,t,z=9,b=0,c=navy,align='l',maxw=None):
 t=str(t);ft='B' if b else 'R'
 if maxw and fm.stringWidth(t,ft,z)>maxw:z=min(z,maxw/fm.stringWidth(t,ft,1));assert z>=6.3,(t,z)
 width=fm.stringWidth(t,ft,z);x-=width*{'l':0,'r':1,'c':.5}[align]
 assert x+width<=603 and x>=9 and y<788,(x,y,t)
 pdf.setFillColor(HexColor(c));pdf.setFont(ft,z);pdf.drawString(x,H-y,t)
def box(x,y,w,h,c):pdf.setFillColor(HexColor(c));pdf.rect(x,H-y-h,w,h,stroke=0,fill=1)
def stroke(x,y,u,v,c=line,w=.6):
 pdf.setStrokeColor(HexColor(c));pdf.setLineWidth(w);pdf.line(x,H-y,u,H-v)
def para(y,t,w=W,x=X,z=9.4,ld=13.3,c=slate,b=0):
 for s in simpleSplit(t,'B' if b else 'R',z,w):
  label(x,y,s,z,b,c);y+=ld
 return y
def new():
 global pdf,stream
 stream=io.BytesIO();pdf=canvas.Canvas(stream,pagesize=(612,H),pageCompression=1)
def done():
 pdf.save();return fitz.open(stream=stream.getvalue(),filetype='pdf')
def heading(cat,title,sub,tok):
 box(0,0,612,5,sea);label(X,32,'VPX    /    POWER ENGINEERING',8,1,sea);label(208,32,cat,8,1,sea,maxw=218)
 label(572,32,'REV 22     •     02 JAN 2027',8,1,slate,'r');stroke(40,44,572,44)
 label(X,77,title,23,1,maxw=525)
 label(X,98,sub,9.3,0,slate,maxw=532)
 stroke(40,748,572,748)
 label(40,767,'CONVERTER STUDIO     /     ENGINEERING REVIEW     •     RELEASE ON HOLD',7.5,1,slate)
 label(572,767,tok,8,1,sea,'r')
def sec(y,t):label(X,y,t,12.2,1,navy);return y+12
def bar(y,items):
 w=W/len(items)
 for i,(u,v) in enumerate(items):
  x=X+w*i;box(x,y,w-3,50,pale);label(x+9,y+15,u.upper(),7.3,1,slate,maxw=w-18);label(x+9,y+37,v,14,1,sea,maxw=w-18)
def call(y,title,t,warn=False):
 z=9.25;ll=13;lines=simpleSplit(t,'R',z,W-25);a=rust if warn else sea;h=34+ll*len(lines)
 box(X,y,W,h,amber if warn else mint);box(X,y,3,h,a);label(X+12,y+16,title,9.8,1,a)
 para(y+32,t,W-25,X+12,z,ll,navy);assert y+h<745,(title,y+h);return y+h
def table(y,width,head,data,rh=20,z=8.6,align=None):
 assert sum(width)==532,width
 al=align or 'l'+'r'*(len(width)-1)
 for j,rr in enumerate([head]+data):
  x=X;box(x,y,W,rh,navy if not j else (pale if j%2 else white))
  for a,w,t in zip(al,width,rr):
   label(x+(6 if a=='l' else w-6 if a=='r' else w/2),y+rh/2+3,t,z if j else min(z,8.35),not j or x==X,white if not j else navy,a,w-11);x+=w
  y+=rh
 stroke(X,y,572,y);return y
def draw(x,y,w,h,xx,yy,title,unit,color,ticks,log=False):
 label(x,y,title,9,1,navy);label(x+w,y,unit,7.7,1,slate,'r')
 xx=np.array(xx); yy=np.array(yy);x+=29;w-=39;y+=11;h-=27;lo=min(yy);hi=max(yy)
 if log:xx=np.log10(xx)
 scale=10**math.floor(math.log10((hi-lo)/3));delta=next(i*scale for i in [1,2,2.5,5,10,20] if i*scale>=(hi-lo)/4)
 a=math.floor(lo/delta)*delta;b=math.ceil(hi/delta)*delta
 tx=lambda q:x+w*(q-xx.min())/(xx.max()-xx.min());ty=lambda q:y+h*(1-(q-a)/(b-a))
 for q in np.arange(a,b+delta*.1,delta):
  stroke(x,ty(q),x+w,ty(q),line if q!=0 else slate,.45);label(x-4,ty(q)+2.5,f'{q:g}',7,0,slate,'r')
 for q,lbl in ticks:
  xxv=tx(math.log10(q) if log else q)
  if x-.05<=xxv<=x+w+.05:stroke(xxv,y,xxv,y+h,line,.35);label(xxv,y+h+11,lbl,7,0,slate,'c')
 if len(xx)>2000:
  a1=np.searchsorted(xx,np.linspace(xx.min(),xx.max()+.00001,int(w*2)))
  ii=[j for l,r in zip(a1,a1[1:]) if r>l for j in sorted(set([l,l+np.argmin(yy[l:r]),l+np.argmax(yy[l:r]),r-1]))]
 else:ii=range(len(xx))
 path=pdf.beginPath()
 for k,j in enumerate(ii):(path.lineTo if k else path.moveTo)(tx(xx[j]),H-ty(yy[j]))
 pdf.setLineWidth(.85);pdf.setStrokeColor(HexColor(color));pdf.drawPath(path)
def save(doc,p,title):
 doc.set_metadata(dict(title=title+'  |  VPX 22',author='Converter Studio',subject='VPX power conversion engineering study'));doc.save(p,garbage=4,deflate=True)
B=read('Hardware/BOM.csv');A=by('Hardware/Area.csv','Assembly');pl=read('Hardware/Placement.csv')
def block(a,x,y,w,h):
 d=A[a];u=float(d['Block_W']);v=float(d['Block_H']);s=min(w/u,h/v);x+=(w-u*s)/2;y+=(h-v*s)/2
 box(x,y,u*s,v*s,navy)
 for r in pl:
  if r['Assembly']!=a:continue
  xx,yy,ww,hh=[float(r[k])*s for k in ['Left_mm','Top_mm','Width_mm','Height_mm']]
  c={'C':'#91C9CB','U':'#4678A3','L':'#EBAC60','R':'#D5DEE7','Q':'#9FC890'}[r['Ref'][0]];box(x+xx,y+yy,ww,hh,c)
  if ww>23 and hh>9:label(x+xx+ww/2,y+yy+hh/2+2,r['Ref'],6.4,1,white if r['Ref'][0]=='U' else navy,'c')
def gm(r):return 'NC' if r['GM_min_dB']=='NC' else f"{r['GM_min_dB']:.2f}"
def worst(i):
 g=[]
 for tag in ['steps','phase','esr']+(['sense'] if i<5 else ['channel'])+(['extended'] if i==4 else [])+(['settled'] if i==6 else []):
  for k,row in enumerate(read(f'Audit/{i}_{tag}.csv')):g.append((float(row['pp_mV']),tag,k+2,row))
 return max(g),g
AA=ids[:5]+['U1','U2','U2'];titles=['6 V intermediate bus','3.3 V output','2.5 V output','1.2 V output','0.8 V processor core','1.8 V output','1.0 V output','0.9 V output']
offset=['0°','90°','300°','285°','0° and 180°','315°','135°','135°']
ctrl=['ISL73847SEHMF + ISL73041SEHML']*5+['TPS7H4104-SP   •   U1, all four channels','TPS7H4104-SP   •   U2, channels 1 + 4','TPS7H4104-SP   •   U2, channels 2 + 3']
ss_ms=[6,3.5,3.5,3,5,3.5,3.5,3.5];cc=by('Parts/Current_limits.csv');gg=by('Parts/GaN_drive.csv')
def rail(i):
 c=cs[i];d=der[i];r=ss[i];id=ids[i];a=AA[i];ti=i>=5;v=c['Vo'];N=c['N'];nom=read(f'Audit/{i}_steps.csv')[0];V=f'{v:g} V';name=titles[i];T=1e6/c['Fs'];gm0=gm(r)
 new();heading('REQUIREMENTS   /   STABILITY',name+'   •   '+str(c['Io'])+' A',ctrl[i]+f"     /     {N} phases at {c['Fs']/1000:g} kHz     /     {c['Vg']:g} V input",id+'    01')
 bar(115,[('Output rating',f"{v*c['Io']:g} W"),('Load release',f"{c['Io']:g} → {c['Io']-c['dI']:g} A"),('Edge time',f"{r['edge_us']:g} µs"),('Slew magnitude',f"{r['slew_A_us']:g} A/µs")])
 sec(189,'Worst-case analysis of the electrical requirements')
 head=['Metric','Nominal','Sampled extreme','Criterion','Result']
 rows=[['Ripple, mVpp',f"{float(nom['ripple_mV']):.2f}",f"{r['ripple']:.2f}",f"≤ {r['ripple_max']:g}",'Within' if r['ripple']<=r['ripple_max'] else 'Miss'],
 ['Release + return, mVpp',f"{float(nom['pp_mV']):.2f}",f"{r['step']:.2f}",'Waived' if i==0 else f"≤ {r['step_max']:g}",'Record' if not i else 'Within' if r['step']<=r['step_max'] else 'Miss'],
 ['Phase margin, °',f"{float(nom['PM']):.1f}",f"{r['PM_min']:.1f}",'≥ 45','Within' if r['PM_min']>=45 else 'Miss'],
 ['Gain margin, dB',('NC' if nom['GM']=='NC' else f"{float(nom['GM']):.2f}"),gm0,'≥ 6','Open' if gm0=='NC' else 'At crossings' if r['NC_cases'] else 'Within'],
 ['Max. pole magnitude',f"{float(nom['rho']):.4f}",f"{r['radius']:.4f}",'< 1','Within' if r['radius']<1 else 'Miss'],
 ['Crossover, kHz',f"{r['fc']:.2f}",f"{r['fc_lo']:.2f} – {r['fc_hi']:.2f}",'Reported','Record']]
 table(200,[153,76,119,87,97],head,rows,18)
 (pv,mode,k,row),samples=worst(i)
 para(341,f"{r['loops']} loop cases and {r['pulses']} pulses. Peak span is in Audit/{i}_{mode}.csv, row {k}, at {float(row['Vin']):g} V, {float(row['F_kHz']):g} kHz, {float(row['Lratio']):g} × L and {float(row['ESRratio']):g} × ESR. The peak-to-peak value includes ripple within one pulse. Across all pulses the separate extrema are +{r['up']:.2f} and −{r['down']:.2f} mV.",z=8.7,ld=12)
 data=np.loadtxt(D/'Studio'/(c['id']+'_step.csv'),delimiter=',',skiprows=1);f=np.loadtxt(D/'Studio'/(c['id']+'_loop.csv'),delimiter=',',skiprows=1)
 tt=data[:,0]*1e6;target=c['Vref']*(1+c['Rtop']/c['Rbot']);dy=1e3*(data[:,1]-target)
 draw(40,392,532,105,tt,dy,'Nominal load release and restoration','mV relative to setpoint   /   µs',sea,[(T*x,str(int(T*x))) for x in (0,25,50,75,95,125,150,175,195)])
 ticks=[(x*1e3,str(x)) for x in [.1,1,10,100]]
 draw(40,520,255,102,f[:,0],f[:,1],'Loop gain','dB   /   kHz',blue,ticks,True)
 draw(315,520,257,102,f[:,0],np.unwrap(f[:,2]*math.pi/180)*180/math.pi,'Loop phase','degrees   /   kHz',sea,ticks,True)
 para(642,f"Curves use nominal Studio models. NC means no −180° crossing was found in the search band ({r['NC_cases']} cases). Gain margin covers detected crossings only. Pulse skipping appeared in {r['skip']} runs.",z=8.8,ld=12)
 note=['No acceptance limit applies to this bus step. Confirm the bus stays within 5.7–6.3 V with the actual downstream demand, enable sequence and distribution impedance. A full-capacity test is diagnostic.',
 'The lower ESR bank increased the maximum excursion. Check the assembled capacitor impedance and repeat the load pulse at the load connector. Only a fixed 12 V input was specified.',
 'Some runs lacked a phase crossing. Validate loop gain around the high-frequency crossings, including the shunt and sense filter. The input is a fixed 12 V in this study.',
 'No finite gain margin was measured. Doubling outer-loop gain retained sampled stability. Verify minimum on-time and cycle skipping at high clock speed, particularly during recovery.',
 f"The 20 A edge lasts 400 ns. The largest bank span leaves {48-r['step']:.2f} mV. A 40 pH path estimate gives {max(float(q[-1].get('via_40pH_mV',0)) for q in samples):.2f} mVpp. Verify at the processor pads, including the package, routing and any local bypass.",
 'The independent hot-channel ripple calculation includes phase-current and inductance mismatch. Split analog branches and their output filters would need a fresh calculation.',
 'The two 470 µF parts lower the hot-switch ripple estimate from 14.32 to 6.99 mVpp. A same-size 330 µF pair fell to 37.96° phase margin. Retain the 806 kΩ slope resistors and verify U2 sharing.',
 'This rail uses the other two channels of U2. Apply the load step with the 1.0 V output active and idle. Check cross-regulation and acquisition because the equivalent model treats each rail separately.'][i]
 call(672,'Validation priority',note,True)
 pdf.showPage()
 heading('IMPLEMENTATION   /   PART STRESS',name+'   •   Hardware',f"Assembly {a}     /     {ctrl[i]}     /     {N} interleaved phases",id+'    02')
 sec(127,'Parts and control settings')
 l=c['coil'];p=c['poly'];own=c['own'];nml=own['ncer'];rs=c.get('slope') if not ti else c['RSC']/1000
 rr=[['Inductor',f"{N} × {l[0]}",f"{l[1]:g} µH each, {l[3]:g} mΩ max at 25 °C"],
 ['Output bulk',f"{c['nC']} × {p[0]}",f"{p[1]} µF each, ±10%, {p[2]:g} V, {p[3]} mΩ"],
 ['Output ceramic',('None' if i==4 else f"{nml} × C3225X7R1E106K250AC"),'No processor bypass credit' if i==4 else f"10 µF each, {nml*6.9:.1f} µF bank at 6.9 µF each"],
 ['Switch pair', 'Integrated' if ti else f"{2*N} × {gg[id]['FET']}",'High and low side per phase' if not ti else 'Internal high and low side'],
 ['Current sense','Integrated sensing' if ti else f"{N} × {part[id]['MPN']}",'Verify channel sharing' if ti else f"{part[id]['R_mohm']} mΩ each, {part[id]['Terminals']} terminals"],
 ['Type II network',f"{c['RS']/1e3:g} kΩ  /  {c['CS']*1e9:g} nF  /  {c['CP']*1e12:g} pF",'Series R and C, parallel pole capacitor'],
 ['Feedback',f"{c['Rtop']/1e3:g} kΩ  /  {c['Rbot']/1e3:g} kΩ",'Upper total and lower resistance'],
 ['Clock and ramp',f"1 MHz at {offset[i]}",('RT 200' if ti else 'FS 137')+f" kΩ, slope {rs:g} kΩ"],
 ['Soft start',f"{c['Css']*1e9:g} nF"+(' per IC' if i==4 else ''),f"{ss_ms[i]:g} ms nominal, external enable"]]
 table(138,[106,204,222],['Function','Selection','Design value'],rr,18.2,8.25,'lll')
 sec(345,'Component screen at 80 °C')
 pks=(f"{float(part[id]['Peak_envelope_mV']):.2f} / {float(part[id]['V_power_limit_mV']):.2f} mV" if not ti else '')
 checks=[['AE current',f"{d['Icoil']:.2f} A rms, {d['Peak']:.2f} A peak",f"{d['Iknee']:g} A at {l[5]}% typical L loss"],
 ['M1 winding proxy',f"{d['Est_hot_C']:.1f} °C",f"116.25 °C, verify DWV ≥ {d['DWV_min_V']:g} V"],
 ['T541 voltage',f"{d['Vpeak']:.3f} V with excursion",f"{d['Limit_V']:.2f} V, C1 solid proxy"],
 ['T541 ripple',f"{d['Polymer_A']:.3f} A rms each",f"{d['Limit_A']:.3f} A per part at 80 °C"]]
 if not ti:checks +=[['Shunt power',f"{float(part[id]['P_hot_W']):.3f} W per phase",f"{float(part[id]['Derated_80C_W']):.3f} W derated, R2"],['Peak shunt voltage',pks,'Estimate / √(Pder × R), check pulses'],['Gate drive',f"5.11 V vs 3.60 V MOS proxy",f"Resolve GaN limit, HS VDS ≤ {gg[id]['VDS_derated_V']} V"]]
 else:
  tirows=[x for x in read('Parts/TI_packages.csv') if x['Chip']==a];cj=[x for x in read('Parts/TI_channels.csv') if x['Rail']==id]
  checks +=[['IC junction',f"{hi(tirows,'Tj_C'):.1f} °C at 19 °C/W",'85 °C PEM screen, check package'],['Channel average',f"{hi(cj,'I_A'):.2f} A with 10% imbalance",'2.10 A at 70% of 3 A'],['Low-side average',f"{hi(cj,'LS_avg_A'):.2f} A",'1.75 A at 70% of 2.5 A']]
 table(356,[134,170,228],['Check','Calculated stress','Comparison or action'],checks,17.8,8.25,'lll')
 sec(526,'Placement and losses')
 z=A[a];block(a,40,540,165,107)
 para(553,f"{z['Block_W']} × {z['Block_H']} mm  •  {float(z['Block_mm2'])/100:.2f} cm²  •  {z['Fitted']} fitted positions",347,225,9.4,13,navy,1)
 para(572,(f"One shared block for both U2 rails. " if a=='U2' else '')+f"Component envelopes occupy {z['Used_pct']}% of this unrouted block. Clock circuits and shared clearances are separate.",347,225,8.9,12.7)
 para(610,f"Rail loss is {d['Loss_W']:.2f} W nominal and {d['Hot_W']:.2f} W in the high-loss model. "+('The package temperature includes both outputs.' if a=='U2' else 'Add core, AC winding and distribution losses.'),347,225,8.9,12.7)
 tail=['Verify 109.9 °C driver junction against 110 °C and the AE winding at low cooling margin. Check pulse energy in the 5 mΩ VMP. Enable this converter first after the 12 V clock is valid.',
 'Take independent Kelvin traces from each SMT pad. Check current limit and the 6 V-derived driver supply during a bus dip. Verify switch-node excursions at the IC pins.',
 'The VPG shunt requires separate force and sense pads. The peak exceeds the R2 proxy. Confirm pulse and short-circuit ratings before choosing this footprint.',
 'Reserve 3 A for the deferred DDR terminator. Verify slope, current-sense response and minimum on-time with the actual inductors. Check termination inrush with load held off.',
 'Check the AE541PYA hot spot and 303416 fault energy. The AE613PMM171MSH saves about 0.68 W for 7.56 cm² more block area. Keep SS separate and share EN and COMP. Validate the mounted bank impedance.',
 'A 1.89 V provisional T541 ceiling leaves little DC and pulse margin. Validate channel imbalance and junction temperatures before fixing the footprint.',
 'Check tied channels 1 and 4, common COMP and the dedicated external EN_1V0. U2 thermal results include the 0.9 V load. Confirm that channel 2 and 3 startup does not disturb this rail.',
 'Use EN_0V9 independently of EN_1V0. The assumed phase imbalance exceeds the average switch and low-side screens. Verify measured sharing before allocating full current.'][i]
 call(662,'Release hold   /   '+('TPS7H4104-SP' if ti else 'GaN gate approval required'),tail,True)
 pdf.showPage();s=done();s.insert_pdf(fitz.open(next((D/'Hardware'/a).glob('*.pdf'))))
 s.set_toc([[1,name,1],[2,'Parts and stress',2],[2,a+' schematic',3]])
 save(s,D/'Reports'/('VPX_'+id+'.pdf'),name)
 return s
def title(i,name,sub,cat='SYSTEM REVIEW'):
 heading(cat,name,sub,'SYSTEM    %02d'%i)
def page():pdf.showPage()
def system():
 new()
 title(1,'VPX power converter audit','Eight buck outputs   /   Seven power assemblies   /   Two clock sources   /   Area first, then efficiency')
 bar(117,[('Final rail capacity','167.3 W'),('Placement reserve','208.25 cm²'),('Core load step','20 A / 400 ns'),('6 V headroom','3.93 W')])
 y=call(181,'Hold hardware release','The seven final outputs meet sampled bank ripple and step limits. The core exceeds 48 mVpp with a 40 pH shared path estimate. TI junction temperatures exceed the derating screen. The GaN gate limits, shunt pulse ratings and 1.2 V gain margin need resolution.',True)
 sec(282,'Requirements and stability by converter')
 rr=[]
 for i,r in enumerate(ss):
  rr.append([ids[i],f"{r['I']:g}",f"{r['slew_A_us']:g}",f"{r['ripple']:.2f} / {r['ripple_max']:g}",f"{r['step']:.2f} / "+(f"{r['step_max']:g}" if i else 'waived'),f"{r['PM_min']:.1f}",gm(r),f"{r['radius']:.4f}"])
 table(295,[60,39,58,98,108,55,58,56],['Rail','A','A/µs','Ripple / limit','Step / limit','PM °','GM dB','Max |λ|'],rr,19.5,8.45)
 para(489,'Voltages are mV peak-to-peak. PM and GM are minimum modeled margins. NC indicates no −180° crossing. Cases without crossings are counted in the individual reports. Each |λ| is a sampled closed-loop pole magnitude. The 6 V pulse is informational.',z=8.7,ld=12.6)
 sec(550,'What changed the design')
 y=para(571,'The 0.8 V rail retains its 60 A rating. The maximum step is 20 A in 400 ns, or 50 A/µs. Twelve 680 µF T541s form the entire converter output bank. The 59.96 kHz network uses 4.42 kΩ, 10 nF and 510 pF. Pages 10 and 11 cover magnetics, the bank and load timing.')
 y=para(y+8,'The 1.0 V rail uses two 470 µF T541s in place of one 1,000 µF part. The independent hot-channel ripple estimate drops from 14.32 to 6.99 mVpp. All other rails retain 2 µs edges. The 6 V bus retains its 16.5 A allocation and the diagnostic 8.25 A pulse.')
 para(y+8,'The following pages cover area, timing, power, analysis, parts and verification. Each rail chapter includes its loop and transient plots, component screen, placement estimate and schematic. The final section contains the clock review and architecture drawing.',z=9.15)
 page()
 title(2,'How much board area is recoverable?','Single-side planning allowances   /   Component envelopes and empty space are counted separately')
 sec(129,'Reserved area by assembly')
 rr=[]
 for a,d in A.items():
  if a=='U2':continue
  ti=a=='U1';old=2820 if ti else int(d['Area_old_mm2']);n=2820 if ti else int(d['Block_mm2']);label0='TI pair + lane' if ti else a
  rr.append([label0,'94 × 30' if ti else d['Block_W']+' × '+d['Block_H'],f'{old/100:.2f}',f'{n/100:.2f}',f'{(old-n)/100:.2f}',f'{100*(old-n)/old:.1f}%'])
 rr.extend([['Clocks','8 zones','20.43','20.43','0.00','0.0%'],['Total','—','208.25','208.25','0.00','0.0%']])
 table(143,[106,77,95,87,84,83],['Block','mm','Rev 20 cm²','Rev 22 cm²','Saved cm²','Reduction'],rr,19)
 sec(342,'Component count and density')
 para(362,'Regulator envelopes total 133.45 cm². The core bank occupies 730.80 mm² versus 702.36 mm² in Rev 20. It removes 18 placements while retaining the same block size. Packing rotates rectangles and groups phases. Allow 0.2 mm between parts and 0.45 mm at the outside edge.')
 for j,a in enumerate(['6V_IBC','3V3','2V5','1V2','0V8','U1','U2']):
  x=X+j*76;block(a,x,416,71,74);label(x+35.5,505,a,7.8,1,slate,'c')
 para(525,'Relative shapes only. Blue denotes ICs, gold inductors, green transistors, teal capacitors and gray resistors. U1 and U2 use 38 × 30 and 52 × 28 mm. A 4 × 30 mm lane and 52 × 2 mm alignment allowance complete the TI rectangle. The core has the largest remaining block at 56.28 cm².',z=9,ld=12.5)
 y=call(578,'Keep the output bank close to the load','The 56.28 cm² core block includes 7.31 cm² for twelve polymers. No processor decoupling is counted. Preserve any required processor bypasses. Place sense taps at the load and verify the supply and return inductance.')
 para(y+16,'This is a packing estimate for seven converters and eight clock zones. It excludes the VTT circuit, sequencer, connectors, board-edge keep-outs, routed power planes and extra thermal area. No PCB outline or stack-up was supplied. A routable layout may need more space.',z=8.9,ld=12.6)
 page()
 title(3,'Clock phases and external enables','Angles describe the 1 MHz pins on each local fanout. Measure switch-node timing after each startup.')
 table(122,[97,118,75,78,78,86],['Leader','Receiver','SYNC °','Delay ns','PWM kHz','Offset °'],[[r['Fanout'],r['Net'].removeprefix('CLK_'),r['Sync_deg'],f"{float(r['Delay_nom_ns']):.1f}",r['PWM_kHz'],f"{float(r['Offset_in_PWM_deg_before_latency_and_divider_state']):g}"] for r in read('Clocks/Clock_sync.csv')],19,8.5,'llrrrr')
 y=para(313,'Offset is relative to that fanout’s origin, before divider state and propagation delay. The two leaders are independent. Renesas Fig. 48 requires 180° between the two core SYNC inputs. At 1 MHz that is 500 ns, one quarter of the 2 µs switching period. Expect A1, B1, A2, B2 at 0°, 90°, 180°, 270°.')
 y=para(y+7,'TI divides by four. Its order is CH1, CH2, CH4, CH3. U2 pairs CH1 + CH4 for 1.0 V and CH2 + CH3 for 0.9 V. U1 powers 1.8 V from all four. U2 and U1 receive provisional 135° and 315° delays. They do not set the core interleaving.')
 y=call(417,'Why the TI offsets are provisional','At an estimated −120 ns relative delay the stage 2 bus AC current falls from 7.85 to 6.98 A rms. Across the delay sweep the maximum falls from 8.13 to 7.79 A. With zero relative delay the previous settings win, 7.02 versus 7.27 A. Retain tuning access and measure the actual edges.')
 sec(516,'Sequencing by a supervisor outside the power assemblies')
 y=para(537,'1. Hold all enables low. Bring up 12 V and check the first fanout. Enable the 6 V converter alone using a 5 V command. Wait for power good, a settled bus and valid stage 2 clocks. Do not assume a fixed wait covers a slow input ramp.')
 y=para(y+6,'2. Observe the processor’s rail order. Apply one command at a time and qualify both voltage and power good before advancing. Use one common 5 V core command and separate 83.3 nF soft-start capacitors. Core ramp is 5 ms nominal and its power-good threshold is reached near 7.5 ms.')
 y=para(y+6,'3. Allow the two 470 nF EN_SEQ networks to settle in parallel, about 75.7 ms nominal after bias. Drive 1.8 V, 1.0 V and 0.9 V separately at 3.3 V. TI power-good pull-ups return to the monitored outputs. Check that the supervisor recognizes their low high-state voltages.')
 para(y+6,'Keep loads inhibited during ramp. Test prebias, restart, faults and clock loss. The clock appendix covers the receiver thresholds, trim options and local power domains.',z=9)
 page()
 title(4,'Bus allocation and heat','The high-loss case uses the largest modeled contributions. It is a planning budget, separate from WCA.')
 rr=[]
 for key,t in [('Secondary_W','Secondary output power'),('Core_loss_W','Core conversion loss'),('TI_loss_W','Combined TI loss'),('Bias_from_6V_W','Bias for 3.3, 2.5 and 1.2 V'),('S2_clock_incl_receivers_W','Stage 2 clocks and receivers'),('Bus_W','6 V bus demand'),('Reserve_low_W','Reserve at 5.7 V × 16.5 A'),('Direct_load_W','Direct outputs from 12 V'),('Direct_loss_ex_bias_W','Direct losses apart from 6 V bias'),('Bus_loss_at_16p5A_W','Intermediate converter loss at 16.5 A'),('S1_clock_incl_receivers_W','Stage 1 clocks and receivers'),('Backplane_W','12 V input at operating demand'),('Full_W','12 V input with 99 W allocated')]:
  rr.append([t,*[f'{v[key]:.3f}' for v in sumw]])
 table(119,[281,124,127],['Power term','Nominal W','High loss W'],rr,17.8)
 y=para(389,'Use 98.3 W for the direct loads and 69 W for the downstream loads. The 6 V converter feeds the latter plus their conversion losses, three other bias supplies and the second clock. Its output is counted once. At 5.7 V the high-loss demand is 15.81 A. Only 0.69 A remains before the bus reaches 16.5 A.')
 y=para(y+8,'At 12 V the nominal and high-loss input currents are 16.00 and 17.12 A. At full bus allocation allow 17.86 A before extra losses. The 6 V conversion loss is evaluated at rated load in both budgets. Core and AC winding losses, plane drops, connector loss and external supervisor power remain additional.')
 sec(498,'Thermal feasibility of the compact TI pair')
 tt=[]
 for a in ('U1','U2'):
  h=[x for x in read('Parts/TI_packages.csv') if x['Chip']==a]
  tt.append([a,f"{hi(h,'IC_W'):.3f}",f"{hi(h,'Tj_C'):.1f}",f"{lo(h,'Theta85_K_W'):.2f}",f"{lo(h,'Theta110_K_W'):.2f}"])
 table(511,[93,90,101,122,126],['Package','IC loss W','Tj at 19 °C/W','°C/W for 85 °C','°C/W for 110 °C'],tt,19)
 para(589,'At 80 °C ambient, Tj = 80 + θ × PIC. The maximum path resistance is (Tlimit − 80) / PIC. Use the thermal path to the actual sink. The data-sheet 19 °C/W test board is only a comparison. Both packages exceed even the 110 °C power-device ceiling under these assumptions.')
 call(642,'Hold the TI placement for thermal validation','Demonstrate the required thermal path or lower the local sink temperature. Measure current balance at full load. The 1.8 and 0.9 V rails reach 2.2 A on a channel against a 2.1 A screen. The 0.9 V low-side average reaches 1.79 A against 1.75 A.',True)
 page()
 title(5,'Requirements and stability WCA','The model evaluates specified waveforms and control-loop stability. Parts and efficiency have separate ledgers.')
 sec(127,'Load and loop criteria')
 y=para(147,'The core changes by 20 A. Other loads halve and recover. For each run, step excursion equals max(v) − min(v) across both edges, including ripple. The 2% ripple and 6% transient limits use nominal voltage. No percentage DC regulation test is applied. The 6 V ripple limit is 120 mVpp. Its 360 mV step field is informational.')
 y=para(y+7,'Screen the sampled-data return ratio for at least 45° phase margin and 6 dB gain margin at detected crossings. Require closed-loop multipliers inside the unit circle. A missing crossing leaves the corresponding gain margin unmeasured. The 1.2 V loop has no −180° crossing in all 209 cases.')
 y=call(273,'Independent gain perturbation on 1.2 V','Increasing the outer-loop transconductance through +1 to +6 dB and finally doubling it gives a largest pole magnitude of 0.97005 at 2× gain. This supports stability under the tested gain change. Verify frequency response, minimum on-time and pulse skipping on hardware.')
 sec(375,'What the sample covers')
 y=para(395,f"The {sum(q['loops'] for q in ss):,} loop tests and {sum(q['pulses'] for q in ss):,} pulses use Converter Studio 13.10. Saved nominal files were decoded again and compared. The headless runner extends the refinement limit and skips unused plots and impedance peaks. These are equivalent controller calculations. No vendor switching simulation or physical measurement is implied.")
 y=para(y+6,'Sweep 12 V fixed or 5.7 and 6.3 V, 50% and 100% load plus 0, 20 and 40 A for the core, frequency at 0.942 and 1.074 times nominal, bulk C at 90% and 110%, ESR at 50% and 100%, and L from the rail-specific 0.56–0.72 factor to 1.20. The 6 V loop also includes a constant-power endpoint. Sample shunt inductance at 0.21, 0.30 and 0.39 nH on the discrete stages.')
 y=para(y+6,'Pulse subsets vary phase, ESR and switch resistance. The 0.8 and 1.0 V runs include long holds of about 480 cycles. The 6,144-case TI Fourier study checks hot switches and mismatch. Another 768 cases examine the earlier 1.0 V bank. Each TI summary uses the higher ripple estimate.')
 y=para(y+6,'The sweep combines selected tolerance directions, including four controller combinations. It does not exhaust process, dose, aging, ceramic bias, filter mismatch, coupled loads or route parasitics. The gain and timing constants are model inputs. Test full line range when the backplane tolerance is known.')
 v=worst(4)[1]
 def vp(n):return max(float(q[-1][f'via_{n}pH_mV']) for q in v)
 call(653,'0.8 V load connection',f'A 50 A/µs ramp adds 0.050 mV per pH per edge. The largest estimated spans are {vp(10):.2f} mVpp at 10 pH, {vp(20):.2f} at 20 pH and {vp(40):.2f} at 40 pH. Extract the loaded supply path, including package and local bypass.',True)
 page()
 title(6,'Power parts selected for area','Order-code candidates for evaluation   /   Check lead time, screening, radiation data and lot acceptance')
 rr=[]
 for i,c in enumerate(cs):rr.append([ids[i],f"{c['N']} × {c['coil'][0]}",f"{c['coil'][1]:g}",f"{c['nC']} × {c['poly'][0]}",'None' if i==4 else str(c['own']['ncer'])+' × 10'])
 table(120,[61,151,50,193,77],['Rail','Coilcraft AE','µH','KEMET T541','MLCC, µF'],rr,18.6,8.4,'llrlr')
 y=para(307,'Quantities are per output. Each inductor value is per phase. AE suffix H denotes the selected Group A screening option. T541 uses K for ±10%, H for SnPb finish and 67 for ten cold and hot cycles. The A field adds no graded reliability option. Confirm K-order acceptance separately from any DLA-listed M code.')
 y=para(y+6,'The smaller 220 nH core candidate reached 124.0 °C against a 116.25 °C winding screen. The selected 160 nH inductor reaches 109.8 °C. Moving the 6 V supply to AE524PYA reduced the winding estimate from 117.1 to 115.1 °C. Require installed loss and hot-spot measurements.')
 sec(420,'Discrete switches and sense resistors')
 rr=[[a,gg[a]['FET'],part[a]['MPN'],part[a]['Control'],part[a]['R_mohm']] for a in ids[:5]]
 table(433,[50,106,139,183,54],['Rail','HS and LS','Per-phase shunt','Procurement basis','mΩ'],rr,18.8,8.1,'llllr')
 y=para(566,'The EPC review covers 23 active or preferred Space entries, 18 JANSH entries and one TXV entry. The 7050 and 7066 each use 10.89 mm² of body area. The 7050 limits combined losses at 6 V. Use the lower 15 V catalog limit while the 18 V production-sheet discrepancy remains unresolved. At 75% this gives 11.25 V, excluding the 7050 on 12 V.')
 y=para(y+6,'Use 25 V EPC7066PCSH on 12 V. The 7065 sheet remains preliminary. Confirm final revisions, dynamic VDS, gate stresses and radiation evidence. TI uses internal switches and sensing. All 24 external switch positions need a project decision on gate derating.')
 para(y+6,'The VPG order codes follow the manufacturer’s ordering scheme. Confirm screening by quotation. The two-node logical symbols require split force and sense lands on the four-terminal parts. Use Parts/Kelvin_routing.csv to implement those connections.',z=9)
 page()
 title(7,'NASA component derating','EEE-INST-002 with Addendum 1   /   Separate component review at 80 °C   /   Open items block release')
 def detail(y,title,t):
  sec(y,title);return para(y+18,t,z=9.1,ld=12.9)+13
 y=detail(127,'C1   /   Polymer and ceramic capacitors','Table 4 names CSR, CSS and CWR solid tantalum. Use the conservative 0.30 factor at 80 °C for T541 as a proxy. Check DC plus peak excursion. Note 4 calls for at least 1 Ω of effective series resistance with grade-dependent limits. Low-impedance polymer operation needs a documented applicability decision. Adding 1 Ω would invalidate the design. The 1.8 V bank reaches 1.881 V against 1.890 V.')
 y=para(y-5,'Use 0.60 voltage for ceramics. The 100 V minimum below 10 V applies to CCR, CKR and CDR. The commercial candidates need qualification. Use ≥6.9 µF effective per fitted 10 µF output part at bias and temperature.',z=9.1,ld=12.9)+13
 y=detail(y,'M1 and R2   /   Magnetics and shunts','Use 0.75 of the assumed 155 °C class and 0.50 of dielectric withstand. The winding estimate is 80 + 10 + 20 × 1.393 × (Irms / I20)² °C. It requires confirmation of insulation, AC loss and saturation. For shunts, derate rated power by 0.50 through T1 then linearly to zero at the midpoint of T1 and T3. Limit voltage to the lower of 0.80 rated or √(Pder × R). All five pass RMS heat. Peak voltage exceeds the proxy on 6, 2.5 and 0.8 V. The core’s 44.4 A filtered upper trip estimate exceeds the 38 A shunt DC rating. Check pulse duration, hiccup and fault energy.')
 y=detail(y,'S1 and M3   /   GaN and hermetic ICs','S1 general transistor factors are 0.60 power, 0.75 current and voltage, 0.80 junction temperature with the additional temperature cap. GaN is unlisted. The 5.11 V upper drive exceeds both 0.60 × 6 V and 0.75 × 6 V. Obtain a tailored gate limit and measure gate ringing. For M3 linear ICs use 0.80 supply, output current and frequency, 0.75 power and operating temperature, plus the lower of 110 °C or rating less 40 °C. The 6 V stage driver reaches 109.9 °C.')
 y=detail(y,'M4   /   Plastic ICs and clock receivers','Use 0.70 current and frequency for mixed-signal plastic parts. Apply Vnom + 0.8 × (Vmax − Vnom) to the supply. Check the 85 °C ceiling and the power-device note separately. On six EP receivers a digital M4 interpretation gives 5.25 V against a 5.3 V LDO upper test value. Resolve the voltage basis, radiation approval and the TI thermal and sharing issues.')
 assert y<711,y
 para(y+1,'Parts/Reference_derating.csv and Clocks/Clock_stress.csv record estimates and missing evidence by reference. Device_review.md gives the assumptions and primary links. A conditional entry still requires part and board verification.',z=8.5,ld=12,c=sea,b=1)
 page()
 title(8,'Verification and simulation handoff','Independent reviews covered clock timing, power devices, schematic connectivity and simulation exports.')
 sec(125,'What was actually checked')
 table(139,[127,135,270],['Review','Coverage','Outcome'],[
 ['Electrical rules','9 KiCad projects','Zero reported errors and warnings'],
 ['Regulator wiring','1,614 endpoints','1,332 Renesas and 282 TI endpoints checked'],
 ['Clock wiring','232 electrical pins','Fanout straps, receivers and enable interfaces'],
 ['Reference checks','558 power + 58 clock','BOM, logical identity and stress coverage'],
 ['Studio model','8 design files','Round-trip and nominal waveform export'],
 ['SIMPLIS files','30 schematic / net pairs','21 active POP, 9 transient-only startup benches'],
 ['Simulation engine','No SIMPLIS execution','Parsing, convergence and waveforms remain open']],20,8.4,'lll')
 sec(328,'Where to start in SIMPLIS')
 y=para(348,'For the five discrete converters use SIMPLIS/Renesas/POP/. Each sheet embeds ISL73847 V2 and ISL73041 with simplified FETs. The Studio driver repair fixes an invalid R8 source token at STAT = 0. Check the actual PWM period of 2 µs against the separate 500 kHz trigger. Use the Startup folder for external enable tests.')
 y=para(y+7,'For the two TI packages use SIMPLIS/TI/POP/ and select the TI_RevA_POP sheets. The !D_POP comparator watches the rising SW1 edge near 3.05 V. The active .POP statement specifies 0_TO_1. Confirm a 4 µs repeating frame and all channels firing in order. A SYNC trigger alone would select one quarter of the intended cycle.')
 y=para(y+7,'At 50% sync duty, the Rev A decoder replay gives 0°, 45°, 135°, 90° for channels 1–4. TI specifies 0°, 90°, 270°, 180°. PhaseTrial and Locked_POP are diagnostic only. Verify native switching edges. The 3.3, 2.5 and 1.2 V benches now feed VDD from 6 V with 12 V at the switches.')
 sec(536,'Recommended release sequence')
 y=para(555,'1. Resolve the GaN gate rule, pulse stress, polymer acceptance and TI thermal path before committing footprints. Verify the bias supplies, receiver power sequencing, low-voltage PG thresholds and fault response.')
 y=para(y+6,'2. Load the native models, check POP, run startup with enables staggered and measure the controller delays. Exercise both U2 outputs. Confirm divider acquisition after brownout and restart.')
 y=para(y+6,'3. Route a compact test layout, extract parasitics and repeat the core pulse at the processor. Measure loop gain, phase balance, thermal margins and loss at low and high line. Include the cascaded bus impedance.')
 para(y+6,'Each individual report includes its schematic. The combined volume shows U2 once, after the 1.0 V chapter. Its bookmarks also lead to the deferred DDR interface, clock notes, two clock sheets and the power architecture.',z=8.8,ld=12.4,c=sea)
 page()
 title(9,'Engineering references','Open a source by selecting its name. Procurement status and revisions need confirmation at the order date.')
 sources=[
 ('NASA GSFC   /   EEE-INST-002, Addendum 1','Table 4 in C1, M1, M3, M4, R2 and S1. Use M2 for a hybrid classification.','https://nepp.nasa.gov/docuploads/FFB52B88-36AE-4378-A05B2C084B5EE2CC/EEE-INST-002_add1.pdf'),
 ('Renesas   /   ISL73847SEH','Current sense, ramp, fault thresholds and external synchronization, Figures 45–49.','https://www.renesas.com/en/document/dst/isl73847seh-datasheet'),
 ('Renesas   /   ISL73847SEHEV3Z manual','Four-phase interconnection and individual soft-start components.','https://www.renesas.com/en/document/mat/isl73847sehev3z-evaluation-board-manual'),
 ('Renesas   /   ISL73041SEH','Gate drive, supply, bootstrap and radiation operating conditions.','https://www.renesas.com/en/document/dst/isl73041seh-datasheet'),
 ('Texas Instruments   /   TPS7H4104-SP','Pin definitions, Table 5-1, thermal data, clock order and multiphase guidance.','https://www.ti.com/lit/ds/symlink/tps7h4104-sp.pdf'),
 ('EPC Space   /   Radiation-hardened GaN portfolio','See Parts/EPC_screen.csv for individual candidates and Device_review.md for production data.','https://epc.space/products/rad-hard-gan-hemts/'),
 ('EPC Space   /   GaN derating','Gate-drive trade and application-specific qualification.','https://epc.space/documents/downloads/Derating.pdf'),
 ('KEMET   /   T540 and T541, T2077','Ordering codes, ESR, dimensions and ripple current over temperature.','https://content.kemet.com/datasheets/KEM_T2077_T540-541.pdf'),
 ('VPG   /   303416','Core Kelvin shunt, 2 mΩ. Check mission screening, pulse duty and mounting.','https://vpgfoilresistors.com/products/current-sense-resistors/303416/datasheet')]
 for name in ['AE524PYA','AE526PGA','AE541PYA','AE465PGA','AE613PMM']:
  sources.append(('Coilcraft CPS   /   '+name,'Inductance, DCR, current versus temperature rise, saturation and screening options.','https://cps.coilcraft.com/getmedia/7aed22f6-602b-4692-a37f-79c039e5cdd5/ae613pmm.pdf' if name=='AE613PMM' else 'https://cps.coilcraft.com/en-us/products/power/shielded-inductors/molded-inductors/'+name[-3:].lower()+'/'+name.lower()+'/'))
 for j,(txt,desc,url) in enumerate(sources):
  y=130+37*j;label(40,y,txt,10,1,blue);pdf.linkURL(url,(40,H-y-4,560,H-y+12),relative=0)
  label(40,y+14,desc,8.7,0,slate,maxw=530);stroke(40,y+23,572,y+23)
 para(662,'The clock chapter gives the ISL74420 and receiver references. Parts/Device_review.md links the Isabellenhütte VMP, SMT and VMK data, VPG 303415 and 303416 sheets and exact EPC production sheets. This review incorporates the Rev 20 design, case C from the Rev 21 study and the revised 20 A limit.',z=9,ld=13)
 page()
 title(10,'Core inductors at 500 kHz per phase','First minimize placement area. Then reduce conversion loss at 30 A and 60 A.','DESIGN DECISION')
 bar(117,[('Selected','AE541PYA'),('Core block','56.28 cm²'),('Nominal η at 60 A','85.54%'),('Alternative gain','1.04 points')])
 sec(195,'One inductor per phase, same switch pair and output bank')
 table(209,[198,167,167],['Quantity','AE541PYA161MSH','AE613PMM171MSH'],[
 ['Inductance per phase','160 nH','170 nH'],
 ['DCR typical / max at 25 °C','0.750 / 0.830 mΩ','0.180 / 0.211 mΩ'],
 ['Body height, max','7 mm','8 mm'],
 ['Four reserved envelopes','345.6 mm²','879.2 mm²'],
 ['Repacked core block','67 × 84 mm','84 × 76 mm'],
 ['Ripple per phase at 60 A','9.58 App','8.93 App'],
 ['Winding I²R at 60 A','0.849 W','0.203 W'],
 ['Loss / efficiency at 30 A','4.159 W / 85.23%','3.957 W / 85.85%'],
 ['Loss / efficiency at 60 A','8.114 W / 85.54%','7.438 W / 86.58%'],
 ['High-loss model at 60 A','12.768 W / 78.99%','11.876 W / 80.17%']],18,8.55)
 y=para(430,'The PMM saves 0.646 W in winding loss at full load and 0.676 W overall. The added placement area is 5.34 cm² for the parts and 7.56 cm² after packing. Keep the PYA with the area priority. Consider the PMM if thermal measurements justify the extra space. Recheck compensation and fault response before a substitution.')
 y=para(y+7,'The model uses the 6 V input and 48 W output, 80 °C nominal copper and the EPC7050PCSH pair in each phase. Efficiency equals output power divided by output plus losses. Core loss, AC winding and distribution loss remain open. Just 169 mW of extra omitted loss per PMM phase would erase its modeled advantage.')
 y=call(y+6,'First efficiency experiment at fixed area','The model assigns 2.80 W to reverse conduction and 1.86 W to shunts. Reducing reverse conduction by 10 ns after high-side turn-off could save 0.67 W. Keep the current delay resistors. Measure both gates and the switch node over load, temperature and propagation spread before changing timing.')
 y=para(y+18,'Winding hot-spot projections using the two PYA temperature-rise data points are 109.8 and 118.3 °C. They straddle the provisional M1 limit of 116.25 °C. Verify the construction, insulation, saturation and actual hot spot. The PMM data sheet excludes DWV and insulation-resistance specifications.',z=9,ld=12.5)
 para(y+5,'Trades/Magnetics compares 13 values, including the 150 and 230 nH PMM alternatives, and records loss terms, limits, placement and timing sensitivities.',z=8.8,ld=12,c=sea,b=1)
 page()
 title(11,'0.8 V at the revised 20 A load step','Core capacitor bank   /   60 A rating   /   400 ns linear edges   /   No ceramic output branch','CORE   /   VALIDATION')
 bar(117,[('Slew','50 A/µs'),('Polymer bank','12 × 680 µF'),('Tolerance floor','7.344 mF'),('Crossover','59.96 kHz')])
 sec(192,'Pulse timing and starting current')
 raw=read('Audit/4_extended.csv')
 rows=[]
 for pair in [(60,40),(40,60),(40,20),(20,40),(20,0),(0,20)]:
  d=[r for r in raw if (int(r['load']),int(r['target_A']))==pair]
  rows.append([' → '.join(map(str,(*pair,pair[0])))+' A',str(len(d))]+[f'{hi(d,k):.2f}' for k in ['pp_mV','via_10pH_mV','via_20pH_mV','via_40pH_mV']])
 table(204,[137,61,76,86,86,86],['Current command','Tests','Bank','+10 pH','+20 pH','+40 pH'],rows,17.5,8.7)
 y=para(344,'Peak-to-peak mV. These 350 extended tests include PWM timing offsets, both polarities and up to 480.125 clocks between edges. Coverage varies by row. The signed path estimate applies L × di/dt during each ramp. A distributed supply and return network can change these results.',z=8.95,ld=12.5)
 y=para(y+6,'The four-phase model uses 0.8 V divided by the initial load as its bias resistance, or 1 MΩ at zero load, with an added current source. Synchronous switching permits negative current. The light-load result assumes the rail is already enabled. Startup is a separate test.',z=8.95,ld=12.5)
 ww=max(raw,key=lambda t:float(t['pp_mV']))
 y=call(y+4,'Verify the processor path before release',f"The largest extended pulse is {float(ww['pp_mV']):.2f} mVpp with {ww['ESL_nH']} nH per part. The 20 pH estimate leaves {48-hi(raw,'via_20pH_mV'):.2f} mV of margin. The 40 pH estimate exceeds the 48 mVpp limit. Measure across the processor supply and return pads and include any required package bypasses.",True)
 y=sec(y+23,'What the lower step changes')
 y=para(y+6,'The 30 A crossover study could not establish margin with the polymer bank. The 20 A requirement reduces both the ESR and inductive edge terms by one third. The new study re-solves the loop and the switched waveforms. It retains the 160 nH coils and takes no credit for processor decoupling.',z=8.95,ld=12.6)
 y=para(y+6,'At 2 nH and 5 mΩ per part, twelve identical paths give 167 pH and 0.417 mΩ. Each contributes about 8.33 mV for the applied edge if considered separately. The timing of the extrema and PWM ripple determine the final span. Confirm mounted impedance over frequency, bias and temperature.',z=8.95,ld=12.6)
 y=para(y+7,'See Transient/Results/light.csv and low_2.csv for the long-hold 0 → 20 → 0 A case. The 1.0 V rail retains C224 and C225 at 470 µF each. See Trades/1V0_choice.md.',z=8.6,ld=12,c=sea,b=1)
 assert y<747, y
 page()
 return done()

def deferred():
 new();heading('INTERFACE RESERVE','0.6 V DDR termination','The ISL75055SLH tracking LDO remains deferred in the project architecture.','0V6_VTT    01')
 bar(118,[('Source','1.2 V'),('Bias','3.3 V'),('Nominal VTT','0.60 V'),('Load','±3 A')])
 sec(201,'Retained interface')
 table(215,[168,364],['Attribute','Allocation'],[['Setpoint','Half the actual VDDQ voltage'],['Source current','3 A reserved inside the 1.2 V, 15 A allocation'],['Sink current','3 A, verify return current and thermal path'],['Ripple','12 mVpp inherited target'],['Transient','1.5 A step and 36 mVpp inherited target'],['Enable','External sequencing subject to DDR tracking requirements']],23,9.2,'ll')
 sec(411,'How the reserve affects the budget')
 y=para(432,'At +3 A the upstream 1.2 V converter allocates 3.6 W. The 0.6 V load receives 1.8 W and an ideal series regulator dissipates 1.8 W, excluding bias. Adding the 1.8 W output again to the board budget would count it twice. A sink test requires a separate heat and current-path analysis.')
 y=para(y+9,'The 1.2 V converter includes the 3 A allocation in its 15 A rating. The 3.3 V bias draw, tracking behavior, local capacitors and physical area are unallocated. Verify whether the tolerances apply relative to VDDQ/2 at the memory pins.')
 call(565,'Deferred scope','The prior architecture defers this LDO. No schematic, component selection, loop, derating or measured performance is claimed for VTT. Preserve the upstream reserve until the DDR termination design is released.',True)
 page();q=done();save(q,D/'Reports/VPX_0V6_VTT_deferred.pdf','DDR termination interface');return q
def main():
 m=system()
 toc=[[1,'System review',1]]+[[2,t,j+2] for j,t in enumerate(['Board area','Clocks and enable sequence','Bus power and heat','WCA method','Power components','EEE-INST-002','Verification and SIMPLIS','Sources','Core magnetics and efficiency','Capacitors and 400 ns step'])]
 for i in range(8):
  a=rail(i);n=len(m)+1;toc+=[[1,titles[i],n],[2,'Components and placement',n+1]]
  if i!=7:toc+=[[2,AA[i]+' schematic',n+2]]
  m.insert_pdf(a,to_page=1 if i==7 else -1)
  if i==4:
   excerpt=fitz.open();excerpt.insert_pdf(a,to_page=1);excerpt.insert_pdf(m,from_page=10,to_page=10);excerpt.insert_pdf(a,from_page=2)
   excerpt.set_toc([[1,'0.8 V processor core',1],[2,'Components and placement',2],[2,'Load edge at the processor',3],[2,'0V8 schematic',4]])
   save(excerpt,D/'Reports/VPX_0V8.pdf','0.8 V processor core')
 for title0,a in [('0.6 V DDR termination • deferred',deferred()),('Clock review',fitz.open(D/'Clocks/Clock_notes.pdf')),('Stage 1 schematic',fitz.open(D/'Clocks/Clock_S1.pdf')),('Stage 2 schematic',fitz.open(D/'Clocks/Clock_S2.pdf')),('Power architecture',fitz.open(D/'VPX_Power_Architecture_v22.pdf'))]:
  toc.append([1,title0,len(m)+1]);m.insert_pdf(a)
 m.set_toc(toc);save(m,D/'VPX_Converter_Audit_v22.pdf','Converter engineering review')
 print(len(m),'pages',len(toc),'bookmarks')
if __name__=='__main__':main()
