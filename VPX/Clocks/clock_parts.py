"""Generate the clock derating and placement screens. See Clock_notes.pdf."""
from pathlib import Path
from math import sqrt
import csv
from itertools import combinations
ROOT=Path(__file__).resolve().parent
def read(name):
    with (ROOT/name).open(encoding='utf-8-sig') as f:return list(csv.DictReader(f))
def write(name,header,rows):
    with (ROOT/name).open('w',newline='') as f:
        out=csv.writer(f)
        out.writerow(header.split())
        for row in rows:out.writerow([round(v,6) if isinstance(v,float) else v for v in row])
def stress(ta=80):
    # Local supplies in V, RMS pulse power from CV²f and dc loads.
    fs=51.5e6/48
    rmax=.1*.60*max(0,min(1,(118-ta)/(118-70)))
    for r in read('Clock_BOM.csv'):
        ref=r['Reference']
        v=r['Value']
        role=r['Function']
        net=r['Net(s)']
        pvin=12 if r['Sheet']=='Clock_S1' else 6.3
        supply=5.5 if 'VCC_' in net and 'CLK_VCC' not in net else (pvin if net in ['12V_BUS','6V_IBC'] else 3.6)
        def entry(rule,stress,value,allowed,status,remark):
            load=100*value/allowed if allowed and value is not None else ''
            return (r['Sheet'],ref,v,role,rule,stress,value,allowed,load,status,remark)
        if ref.startswith('C'):
            rated=float(r['Specification'].split()[0])
            note='Verify effective capacitance and DC plus peak AC. C1 style and part number open.'
            if supply<10:note+=' CCR, CKR or CDR would require at least 100 V under note 2.'
            yield entry('C1 T4','DC_V',supply,.6*rated,'OPEN',note)
            yield entry('C1 T4','Ta_C',ta,110,'MODEL','Ceramic analog. Replace with local temperature.')
        elif ref.startswith('R'):
            res={'10k':10000,'12k7':12700,'240':240,'470':470}[v]
            minr=res*(.9975 if v=='12k7' else .99)
            dc=role not in ['Source damping','Receiver damping']
            V=5.5 if role in ['Receiver damping','SYNC hold low'] else 3.6
            if dc:
                p=V**2/minr
                rms=V
            else:
                # Engineering bound. 1 mA DC assigned to launch and 0.57 mA local.
                p=V**2*(12e-12 if v=='470' else 15e-12)*fs+res*1.01*(.001 if v=='470' else .00057)**2
                rms=sqrt(p*res*1.01)
            status='MODEL' if dc else 'OPEN'
            yield entry('R2 T4 RM','Load_mW',1000*p,1000*rmax,status,'0.1 W minimum, 70 to 118 C slope. '+('Continuous full bias.' if dc else 'CV^2 f plus DC allocation. Confirm repetitive pulses with vendor.'))
            yield entry('R2 T4 RM','DC_or_RMS_V',rms,min(.8*50,sqrt(rmax*minr)),status,'Continuous or regular AC check. Does not cover pulse rating.')
            if not dc:
                yield entry('R2 T4 note 2','Pulse_V',V,None,'OPEN','Verify pulse curve and board ringing. First-order peak power %.2f mW.'%(1000*V**2/minr))
                limit=8 if v=='470' else 25.6
                yield entry('M3/M4 T4','Source_peak_mA',1000*V/minr,limit,'OPEN' if v=='470' else 'MODEL','V/Rmin, no allowance for inductive overshoot. '+('0.8 times 10 mA static test point is a comparison only.' if v=='470' else '0.8 times 32 mA B-side rating.'))
        elif role=='Clock leader':
            p=.038*pvin
            yield entry('M3 T4 linear','PVIN_V',pvin,min(18,.8*20),'MODEL','Use the stricter linear supply factor for the mixed-function leader. Include actual bus transients at closeout.')
            yield entry('M3 T4 linear','VCCEXT_V',3.6,min(5.5,.8*6.5),'MODEL','Local VCC tied to VCCEXT. Check pin tracking.')
            yield entry('M3 T4 linear','Tj_C',ta+24*p,min(.75*150,150-40,110),'OPEN','Absolute Tj as rating proxy. No separate operating Tj maximum identified. Test-board thermal impedance only.')
            yield entry('M3 T4 linear','Budget_W',p,None,'OPEN','Need rated PD at installed conditions for 0.75 factor. Includes pull-ups and A-side taps.')
            yield entry('M3 T4','CLKOUT_MHz',fs/1e6,.8*48,'OPEN','48 MHz undivided output option used as a comparison. Fixed oscillator is internal. Verify applicability.')
        elif ref.startswith('U'):
            for name,V,N in [('VCCA_V',3.6,3.3),('VCCB_V',5.3,5.)]:
                yield entry('M4 T4 digital',name,V,N+.5*(5.5-N),'HOLD' if V>5.25 else 'MODEL','Use 5.5 V recommended max conservatively. If 6.5 V abs max is accepted, limit becomes %.2f V before recommended limit. VCCB uses the ISL73847SEH LDO upper test value. Confirm range, startup and overshoot.'%(N+.5*(6.5-N)))
            yield entry('M4 T4 digital','Tj_C',None,95,'OPEN','95 C ceiling. Also verify 0.8 times specified operating Tj. No Tj rating in SCES768.')
            yield entry('M4 T4 digital','Clock_MHz',fs/1e6,None,'OPEN','Need rated maximum toggle frequency for 0.8 rule. Confirm mixed-supply propagation, off-state, TID, SEE and PEM approval.')
        else:
            yield entry('PCB pad','Voltage_V',3.6,None,'N/A','Probe parasitics count against launch load budget.')
def pack():
    boxes=[]
    def put(island,ref,x,y,w,h):
        boxes.append((island,ref,x,y,w,h,w*h))
    for n,b in [(1,900),(2,930)]:
        island=f'Stage {n} source'
        put(island,'U'+str(b),2,3.5,26,26)
        for j,(x,y) in enumerate([(0.1,12),(0.1,17),(28.1,17),(28.1,12)]):
            inc=(5,8,11,14 if n==1 else 12)[j]
            put(island,'R'+str(b+inc),x,y,1.8,3)
        x=1.
        for ref,w in [('R4',3),('C3',4.4),('C4',3),('C2',3),('C1',4.4),('R1',3),('R2',3),('R3',3)]:
            put(island,ref[0]+str(b+int(ref[1])),x,.3,w,2.9 if w>4 else 1.8)
            x+=w+.12
        for j,island in enumerate([('6V_IBC','2V5','3V3','1V2'),('0V8_A','0V8_B')][n-1]):
            put(island,'U'+str(b+1+j),3,.25,3,4)
            put(island,'C'+str(b+5+2*j),0,.25,3,1.7)
            put(island,'C'+str(b+6+2*j),6,.25,3,1.7)
            put(island,'R'+str(b+6+j*3),6,2.55,3,1.7)
            put(island,'R'+str(b+7+j*3),0,2.55,3,1.7)
    # The two probe-only pads occupy reserved empty space in the S2 right strip.
    put('Stage 2 source','TP932',28.4,22,1.2,1.2)
    put('Stage 2 source','TP933',28.4,9,1.2,1.2)
    areas={r['Island']:(float(r['Width_mm']),float(r['Height_mm'])) for r in read('Clock_area.csv')}
    assert sorted(r['Reference'] for r in read('Clock_BOM.csv'))==sorted(b[1] for b in boxes)
    for k,r,x,y,w,h,a in boxes:
        assert min(x,y)>=0 and x+w<=areas[k][0] and y+h<=areas[k][1],(k,r,x,y,w,h)
    for a,b in combinations(boxes,2):
        if a[0]!=b[0]:continue
        assert any(a[i]+a[i+2]<=b[i] or b[i]+b[i+2]<=a[i] for i in (2,3)),(a,b)
    return boxes
if __name__=='__main__':
    rows=list(stress())
    for r in rows:
        if r[-2]=='MODEL':assert r[-3]<=100,r
    write('Clock_stress.csv','Sheet Ref Value Role Rule Quantity Estimate Allowed_or_proxy Percent Status Note',rows)
    boxes=pack()
    write('Clock_zones.csv','Island Reference X_mm Y_mm W_mm H_mm Envelope_mm2',boxes)
    print(len(boxes),'component envelopes verified,',len(rows),'stress rows')
