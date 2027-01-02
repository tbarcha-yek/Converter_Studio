"""Render the design note with Python, reportlab, and Inter static fonts.
Override INTER_DIR to use locally installed Inter_400Regular and Inter_700Bold TTF."""
from pathlib import Path
import os, csv
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as pm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
from phase_search import s1init,s1choice,s2init,s2choice
from clock_parts import read
R=Path(__file__).resolve().parent
F=Path(os.environ.get('INTER_DIR','/usr/share/fonts/truetype/artifacts/inter'))
for f,n in [('Body','400Regular'),('Head','700Bold')]:pm.registerFont(TTFont(f,str(F/('Inter_'+n+'.ttf'))))
W,H=612,792
c=canvas.Canvas(str(R/'Clock_notes.pdf'),pagesize=(W,H),pageCompression=1)
c.setTitle('VPX   /   Clock distribution and startup audit')
c.setAuthor('Converter Studio')
navy='#132B43';teal='#006D6F';pale='#E9F5F2';blue='#305F9C';slate='#47647A';light='#D3DFE5';amber='#914515';sand='#FFF0DE';grey='#F1F5F7'
def rect(x,y,w,h,col):
    c.setFillColor(HexColor(col));c.rect(x,H-y-h,w,h,fill=1,stroke=0)
def ln(x1,y1,x2,y2,col=light,w=.6):
    c.setStrokeColor(HexColor(col));c.setLineWidth(w);c.line(x1,H-y1,x2,H-y2)
def txt(x,y,t,sz=10,f='Body',col=navy,align='l'):
    w=pm.stringWidth(str(t),f,sz)
    x-={'l':0,'r':w,'c':w/2}[align]
    assert 0<=x and x+w<=W,(x,w,t)
    c.setFillColor(HexColor(col));c.setFont(f,sz);c.drawString(x,H-y,str(t))
def para(y,t,x=39,w=534,sz=10.1,ld=14.5,col=navy,f='Body'):
    for line in simpleSplit(t,f,sz,w):txt(x,y,line,sz,f,col);y+=ld
    return y
def start(n,group,title,s):
    rect(0,0,W,5,teal)
    txt(39,32,'CONVERTER STUDIO    /    VPX    +    '+group,9,'Head',teal)
    txt(573,32,'CLOCKS     /     REVIEW C      •      0%d   /   04'%n,8.5,'Head',slate,'r')
    ln(39,43,573,43)
    txt(39,77,title,24,'Head')
    para(99,s,sz=10.5,col=slate)
    ln(39,746,573,746)
    txt(39,765,'ENGINEERING CANDIDATE      /      02 JAN 2027',8,'Head',slate)
    txt(573,765,'Electrical review only     •     Layout and hardware validation pending',8,'Body',slate,'r')
def head(y,t):
    txt(39,y,t,14,'Head',teal)
def table(y,cols,data,widths,row=22,sz=9.45):
    assert sum(widths)==534
    for j,line in enumerate([cols]+data):
        rect(39,y,534,row,navy if not j else grey if j%2 else '#FFFFFF')
        x=39
        for i,(s,w) in enumerate(zip(line,widths)):
            f='Head' if i==0 or not j else 'Body'
            size=sz if j else sz-.45
            assert pm.stringWidth(str(s),f,size)<=w-10,(s,w,pm.stringWidth(str(s),f,size))
            txt(x+6,y+row*.655,s,size,f,'#FFFFFF' if not j else navy)
            x+=w
        y+=row
    ln(39,y,573,y)
    return y
def callout(y,msg,danger=False):
    rows=simpleSplit(msg,'Body',10.1,507)
    h=len(rows)*14.6+17
    rect(39,y,534,h,sand if danger else pale)
    rect(39,y,3,h,amber if danger else teal)
    end=para(y+17.7,msg,52,507,10.1,14.6,amber if danger else teal)
    assert y+h<=741,(y,h,msg)
    return y+h
start(1,'TIMING','Why the core clocks are 180° apart','The two 0.8 V controllers each divide SYNC by two. A 500 ns delay spans 180° of the 1 MHz clock and 90° of the 500 kHz switching period.')
rows=[]
for r in read('Clock_sync.csv'):
    rows.append([r['Fanout']+' • '+r['Channel'],r['Net'],r['Remote_pin'],r['PH210'],r['Sync_deg']+'°',('%g'%float(r['Delay_nom_ns'])),str(r['PWM_kHz'])])
table(138,['Source','Receiver net','Pin','PH210','SYNC','Delay, ns','PWM, kHz'],rows,[79,119,64,52,58,81,81],row=21)
para(346,'U900 runs from 12V_BUS. U930 runs from 6V_IBC. Both use ISL74420SLHMF in leader mode, PRESCL low, FREQ[2:0] = LFH and 12.7 kΩ trim. L is GND, H is the local 3.3 V VCC, and F is an unrouted pin. Each clock has its own zero reference. Relative phase between stages drifts.',sz=9.7,ld=13.7)
head(408,'One 2 µs core switching period')
txt(39,427,'Ideal rising edges at nominal frequency. Common path delay is removed.',9.3,'Body',slate)
for k in range(5):
    x=188+k*90
    ln(x,445,x,545)
    txt(x,559,str(k*500),8.8,'Body',slate,'c')
txt(571,559,'ns',8,'Body',slate,'r')
for y,name,idx,col in [(455,'SYNC A  /  1 MHz',[0,2,4],teal),(480,'SYNC B  /  1 MHz',[1,3],blue),(506,'A  /  phase pair',[0,2,4],teal),(531,'B  /  phase pair',[1,3],blue)]:
    txt(39,y+3,name,9.5,'Head',col)
    ln(188,y,548,y,light,.85)
    for k in idx:
        x=188+90*k
        if y<500:
            ln(x,y+5,x,y-7,col,1.5);ln(x,y-7,x+10,y-7,col,1.5)
        else:
            c.setFillColor(HexColor(col));c.circle(x,H-y,3.5,fill=1,stroke=0)
            if k<4:txt(x+7,y-4,str(k*90)+'°',8.5,'Head',col)
para(587,'A supplies the 0° and 180° pair. B supplies the 90° and 270° pair. Divider state can exchange the two channel labels within a pair. The set of edge times remains interleaved. Match the A and B routes, load and receiver logic. Probe all four switch nodes after startup and fault recovery. [2, 3]',sz=10)
callout(641,'TI clock offsets are adjustable. A 375 ns delay corresponds to 33.75° at 250 kHz and an 875 ns delay to 78.75°. The TPS7H4104-SP sets CH1, CH2, CH3 and CH4 internally to 0°, 90°, 270° and 180°. U2 pairs 1+4 for 1.0 V and 2+3 for 0.9 V. U1 uses all four for 1.8 V. [4]')
c.showPage()

def waveform(x,y,p,clr):
    sam=[sum(i/2 for a,v,i in zip(p,(6,2.5,3.3,1.2),(16.5,11,16,15)) if ((t+.5)/360-a/360)%1<2*v/12) for t in range(360)]
    xx=lambda t:x+t*216/360
    yy=lambda a:y+76-76*a/32
    for val in range(0,31,10):
        ln(x,yy(val),x+216,yy(val))
        txt(x-6,yy(val)+2.5,str(val),7.8,'Body',slate,'r')
    for t in [0,180,360]:txt(xx(t),y+91,str(round(t*1000/360)),8,'Body',slate,'c')
    for k,v in enumerate(sam):
        if k and sam[k-1]!=v:ln(xx(k),yy(sam[k-1]),xx(k),yy(v),clr,1.6)
        ln(xx(k),yy(v),xx(k+1),yy(v),clr,1.7)
start(2,'PHASE SWEEP','Less overlap on the 12 V input','The primary phase plan lowers modeled AC input current from 7.44 A to 2.45 A RMS at full allocation. The smaller secondary improvement depends on signal delays.')
head(146,'Stage 1  /  summed high-side current, A')
txt(65,169,'Previous   0° / 45° / 90° / 135°',10,'Head',slate)
txt(341,169,'Selected   0° / 300° / 90° / 285°',10,'Head',teal)
waveform(65,179,s1init,slate);waveform(341,179,s1choice,teal)
txt(306,291,'Time from OUT0 in ns, with equal propagation delay removed',8.8,'Body',slate,'c')
table(311,['Stage / case','OUT0 through OUT3, °','Nominal AC','Grid max AC','Peak, nominal'],[
['S1  /  previous','0, 45, 90, 135','7.441 A','8.084 A','29.25 A'],
['S1  /  equal slots','0, 90, 180, 270','5.533 A','5.832 A','23.75 A'],
['S1  /  selected','0, 300, 90, 285','2.452 A','2.651 A','23.75 A'],
['S2  /  previous','0, 180, 90, 270','7.853 A','8.133 A','21.00 A'],
['S2  /  selected','0, 180, 135, 315','6.979 A','7.786 A','21.00 A']],[110,133,91,94,106],row=20.7)
y=para(459,'The model assigns each high-side pulse a width of (Vout / Vin) × Tsw and a height of Iout / N. The code integrates the sum and its square at every edge. Subtracting the square of mean current before taking the square root gives AC RMS. Each rail runs at rated load, including 16.5 A on the bus.')
y=para(y+9,'With OUT0 fixed, 24 choices per remaining output give 13,824 S1 plans. The score is maximum AC RMS over 5.7, 6.0 and 6.3 V bus setpoint scenarios at 12 V input. Independent ±25 ns timing perturbations plus zero across all four channels raise the selected maximum to 4.438 A versus 8.534 A previously.')
y=para(y+9,'S2 fixes the two core inputs and sweeps 576 TI pairs. Each plan covers three bus voltages, three oscillator frequencies and independent TI path offsets of −180, −120, −60, 0 and +60 ns relative to the core. With ±14 ns extra B skew the maxima become 7.786 A selected and 8.162 A previously.')
callout(y+1,'With zero path difference, S2 at 6 V worsens from 7.020 A to 7.269 A. Measure delays before freezing the TI straps. The model omits inductor ripple, switch drops, routing and individual capacitor sharing. Retain local input bypass until impedance and ripple measurements support a reduction.',True)
c.showPage()

start(3,'IMPLEMENTATION','Clock acquisition and external enable','Use one enable command per converter. Keep both core controllers on one command, with independent soft-start capacitors. The two TI pairs on U2 need separate commands.')
head(144,'Start only one rail at a time')
y=para(165,'1. Establish GND, 12 V and the stage 1 fanout. Keep all converter enables low. Check READY_S1 and the fanout clocks first. READY is open drain. The 2.7 ms startup maximum is for a 2 V to 4 V test step. Use measured readiness on the actual ramp. [1]')
y=para(y+7,'2. Enable the 6 V converter first. Verify the bus, its power-good indication, and stable stage 2 clocks. Logic A requires the fanout VCC before or with local B bias. If B appears only after EN, verify the local clock is valid before PWM starts. Check discharge and brownout for backfeed. [2, 5]')
y=para(y+7,'3. The external sequencer selects the remaining order according to load constraints. Before each next command, qualify the preceding output and status. Start A and B of 0.8 V together. Keep U501.7 and U502.7 separate. Each has 83.3 nF to VFB− for 5.00 ms nominal at 10 µA. Tying SS pins can inhibit FLT release. Power-good waits for about 0.9 V on SS, roughly 7.50 ms plus initialization. [2, 3]')
y=para(y+7,'4. On U2 drive pins 2 and 47 together for 1.0 V, and 15 and 34 for 0.9 V. Drive all four U1 EN pins together. Hold low on reset. Each EN_SEQ pin 41 has 470 nF to GND per Table 5-1 with no DC strap. This also meets §8.3.4’s 100 pF minimum. Allow both pins to settle after bus startup before the first TI enable. Eq. 14 gives 75.7 ms nominal for both in parallel. Verify actual delay. Disable loads before the bus. [4]')
head(y+15,'Timing margins and fallback')
y=table(y+29,['Operating point','Low','Nominal','High'],[
['Core oscillator, MHz','45.25','48.00','51.50'],
['SYNC, kHz','942.71','1,000.00','1,072.92'],
['Renesas PWM, kHz','471.35','500.00','536.46'],
['TI PWM, kHz','235.68','250.00','268.23']],[195,110,115,114],row=20.7)
y=para(y+18,'The divider uses option 5 at nominal trim. The data sheet gives a similar −5.7% / +7.3% envelope in §5.5. Verify drift and mission dose without double counting. A 137 kΩ FS gives 715.3 kHz nominal internal clock. Assuming −0.6% resistor drift and +10% oscillator spread gives 791.0 kHz, only 10.3 kHz below 0.85 × 942.71 kHz. Renesas specifies other resistor values, so test sync loss and restart. [1, 2]',sz=9.8,ld=13.6)
y=para(y+7,'TI RT = 200 kΩ predicts 251.0 kHz from Eq. 15 against the 250 kHz target. Require 40–60% duty at pin 40 and verify lock at both limits. The −120 ns model offset uses about 190 ns TI delay versus 260 ns SYNC to PWM, 29 ns driver delay and about 21 ns for logic, dead time and edges. These values are estimates. The ±7 ns fanout skew test uses follower mode. The ±14 ns core stress includes 6.7 ns translator spread. [1, 2, 4–6]',sz=9.8,ld=13.6)
y=callout(y+3,'The 0.8 V zero-droop option joins pin 9 to pin 10 on A and through R565 on B. Connect U502.12 to common DROOP and U501.12 to the feedback divider. Share COMP and the negative sense return. Use R523 to join the two fault nets with R507 as the only pull-up. Leave R516 unpopulated. Short pins 4 and 5 on each controller locally and keep the two 5 V supplies separate. [2, 3]')
assert y<741
c.showPage()
def zone(name,x,y,scale):
    for r in read('Clock_zones.csv'):
        if r['Island']!=name:continue
        l,t,w,h=[float(r[k])*scale for k in ['X_mm','Y_mm','W_mm','H_mm']]
        ref=r['Reference']
        col={'R':'#9AC4C6','C':'#83A9D8','U':navy,'T':'#FFB868'}[ref[0]]
        rect(x+l+.35,y+t+.35,w-.7,h-.7,col)
        if ref[0]=='U':txt(x+l+w/2,y+t+h/2+3,ref,9,'Head','#FFFFFF','c')
        elif scale>7:txt(x+l+w/2,y+t+h/2+3,ref,7.3,'Head',navy,'c')
start(4,'PARTS AND AREA','Clock footprint and derating','A tighter component arrangement saves 267 mm² across the two sources and six receivers. These rectangle checks leave routing, connector space, lead forming and thermal vias open.')
for n,x in [(1,39),(2,189)]:
    txt(x,145,'Stage '+str(n)+'   /   30 × 30 mm',9.3,'Head',navy)
    rect(x,155,126,126,grey);zone(f'Stage {n} source',x,155,4.2)
txt(344,145,'Local receiver   /   9 × 4.5 mm each',9.3,'Head',navy)
rect(344,155,108,54,grey)
zone('0V8_A',344,155,12)
txt(465,170,'2 × 900 mm²',10,'Head',teal)
txt(465,187,'6 × 40.5 mm²',10,'Head',teal)
txt(465,204,'2,043 mm² total',10,'Head',teal)
para(230,'The 26 × 26 mm fanout zone includes unformed leads. Green blocks are resistors, blue blocks are capacitors and orange marks are probe pads.',344,228,9.2,12.5,slate)
head(309,'EEE-INST-002 component screen  /  80°C ambient  [7]')
y=para(329,'U900 and U930 use the M3 linear factors conservatively. At 38 mA per source including overhead, the estimates are 456 and 239.4 mW at 12 and 6.3 V. Using the 24°C/W test board gives 90.9 and 85.7°C. Check actual junction temperature, rated power and radiation. Allow 1 mA extra per local B supply.',sz=9.65,ld=13.6)
y=para(y+7,'C1 ceramics use 0.60 times rated voltage, DC plus peak AC, at up to 110°C. CCR, CKR and CDR below 10 V need 100 V ratings under note 2. Lower voltage X7R values are conditional. Verify actual styles, effective capacitance and local heat. R2 RM film resistors at 80°C allow 47.5 mW from a 100 mW part. Use the lesser of 80% rated volts and the square root of derated watts times resistance. Check pulses separately.',sz=9.65,ld=13.6)
y=para(y+7,'The 470 Ω source resistors limit the ideal 3.6 V edge to 7.74 mA at −1%. The 10 mA fanout test point is a proxy. At 12 pF, RC rise time is about 12.4 ns. Check translator input slew against 10 ns/V. For the B-side edge stress test, 240 Ω limits 5.5 V to 23.15 mA, below 0.8 × 32 mA. At 15 pF the rise time is about 7.9 ns. Check overshoot at every SYNC-I against local VCC + 0.3 V. Both resistor choices require routed signal-integrity checks.',sz=9.65,ld=13.6)
y=callout(y+1,'Hold the six SN74LVC1T45-EP receivers for review. Using the 5.5 V recommended maximum in M4 gives 5.25 V, below the controller LDO’s 5.3 V upper test value. Using 6.5 V absolute maximum instead gives 5.75 V before the 5.5 V operating cap. Confirm the rating basis, EP qualification, temperature and radiation. [2, 5, 7]',True)
head(y+24,'Primary sources  /  select a title to open')
src=[
('Renesas ISL74420SLH  •  Tables 1 and 4, §§3, 5, 7','https://www.renesas.com/en/document/dst/isl74420slh-datasheet'),
('Renesas ISL73847SEH  •  Fig. 48, §§5.2, 5.12–15, 6.1, 6.10–11','https://www.renesas.com/en/document/dst/isl73847seh-datasheet'),
('Renesas ISL73847SEHEV3Z  •  §§1.2, 1.6–7, Figs. 6 and 7','https://www.renesas.com/en/document/mat/isl73847sehev3z-evaluation-board-manual'),
('TI TPS7H4104-SP Rev E  •  Table 5-1, §6.5, Fig. 7-5, §§8.3.4–6','https://www.ti.com/lit/ds/symlink/tps7h4104-sp.pdf'),
('TI SN74LVC1T45-EP  •  SCES768, pp. 3–8','https://www.ti.com/lit/ds/symlink/sn74lvc1t45-ep.pdf'),
('Renesas ISL73041SEH  •  PWM propagation and dead time, p. 12','https://www.renesas.com/en/document/dst/isl73041seh-datasheet'),
('NASA GSFC EEE-INST-002 with Addendum 1  •  C1, R2, M3 and M4, Table 4','https://nepp.nasa.gov/docuploads/FFB52B88-36AE-4378-A05B2C084B5EE2CC/EEE-INST-002_add1.pdf')]
y+=30
for j,(t,url) in enumerate(src,1):
    y+=14.3;txt(39,y,f'[{j}]  '+t,8.8,'Body',blue)
    c.linkURL(url,(39,H-y-2,45+pm.stringWidth('['+str(j)+']  '+t,'Body',8.8),H-y+10),relative=0)
print('4 end',y)
assert y<740
c.showPage();c.save()
