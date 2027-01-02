"""Check the TI decoder topology and replay its digital state transitions.

Only the periodic digital divider is examined. The clock mux is already locked to
SYNC and the divider is enabled. This does not simulate acquisition or switching.
"""
from pathlib import Path
from collections import defaultdict
import csv, re

BASE = Path(__file__).resolve().parent
PHASES = (0, 90, 270, 180)
SW = (325, 338, 352, 344)
P = 'SIMPLIS_DIGI1_'

def extract(file):
    text = re.sub(r'\n\+\s*', ' ', file.read_text())
    top = text.split('.subckt TPS7H4104 ', 1)[1].split('.subckt SIMPLIS_DIGI1_DFF_SR_Y', 1)[0]
    pins = {name: int(node) for name, node in re.findall(r'(?mi)^\.node_map (\w+) (\d+)', top)}
    parts = {int(idx): body for idx, body in re.findall(r'(?m)^X\$U(\d+) (.+)$',top)}
    assert pins['CLK_MAIN']==330 and pins['SYNCI']==326 and pins['OSC_ON']==333
    assert tuple(pins['CLK_SW'+str(i)] for i in range(1,5))==SW
    assert parts[26].startswith('330 322 331 326 327 '+P+'D_MUX_')
    for i in range(4):
        assert ' TPS7H4104_CHAN' in parts[i+55] and int(parts[i+55].split()[5])==SW[i]
    def logic(i,key,n):
        body,attr=parts[i].split(' vars:')
        pp=body.split()
        assert pp[-1]==P+key and int(pp[2])==327 and len(pp)==n+1
        assert 'IC=0 ' in attr
        if key=='DFF_SR_Y':
            for test in ["TRIG_COND='0_TO_1'","CLK_TO_OUT_DELAY=20p","SET_RESET_LEVEL=0"]:
                assert test in attr
        elif key=='AND2_Y':
            assert 'NumInv=0' in attr and 'DELAY=2p' in attr
        elif key=='BUF_Y':
            assert 'DELAY=20p' in attr
        return tuple(map(int,pp[:-1]))
    if 'PhaseTrial' in file.name:
        ff=[logic(i,'DFF_SR_Y',7) for i in (9,3)]
        assert ff==[(325,344,327,352,330,340,333),(338,352,327,325,330,340,333)]
        return 'PhaseTrial',ff,None
    ff=[logic(i,'DFF_SR_Y',7) for i in (6,9,3,1,53)]
    assert ff[0]==(328,339,327,339,330,333,333)
    assert logic(30,'BUF_Y',4)==(323,332,327,330)
    assert all(q[1]==q[3] and q[5:]==(333,333) for q in ff)
    assert tuple(q[0] for q in ff[1:])==SW
    decode=[logic(i,'AND2_Y',5) for i in (28,27,10,29)]
    assert tuple(q[0] for q in decode)==tuple(q[4] for q in ff[1:])
    assert [q[3:] for q in decode]==[(323,328),(332,328),(332,339),(323,339)]
    return 'TI_RevA',ff,decode

def replay(parts,duty):
    # Simultaneous transitions of the 20 ps main clock buffer and divide-by-2 FF.
    # Common propagation delays cancel from relative edge spacings.
    kind,ff,decode=parts
    x=defaultdict(int)
    for q,qn,*_ in ff:
        x[qn]=1
    rises=[[] for _ in SW]
    def sample(regs):
        data={q:x[d] for q,qn,ref,d,clk,st,rst in regs}
        for q,qn,*_ in regs:
            x[q]=data[q];x[qn]=1-data[q]
    for i in range(16):
        for a,t in ((1,i),(0,i+duty)):
            before=[x[q] for q in SW]
            if kind=='TI_RevA':
                if a:sample(ff[0:1])
                x[323]=a;x[332]=1-a
                active=[]
                for gate,toggle in zip(decode,ff[1:]):
                    g,_,_,in1,in2=gate
                    new=x[in1] & x[in2]
                    if not x[g] and new:active.append(toggle)
                    x[g]=new
                sample(active)
            elif a:sample(ff)
            for k,q in enumerate(SW):
                if x[q] and not before[k]:rises[k].append(t)
    for wave in rises:
        assert len(wave)>=3 and all(abs(t-u-4)<1e-10 for t,u in zip(wave[1:],wave))
    return [round(((q[1]-rises[0][1]) % 4)*90,6) for q in rises]

def main():
    rows=[]
    for name in ['TI_RevA','PhaseTrial']:
        benches=sorted((BASE/'TI').glob('*/*_'+name+'_*.net'))
        assert len(benches)==6
        parts=[extract(f) for f in benches]
        assert all(e==parts[0] for e in parts)
        for duty in [40,50,60]:
            angles=replay(parts[0],duty/100)
            assert angles==([0,duty*.9,90+duty*.9,90] if name=='TI_RevA' else list(PHASES))
            rows.append([name, len(benches), duty, *angles, 'matches' if tuple(angles)==PHASES else 'differs'])
    with (BASE/'TI_decoder.csv').open('w',newline='') as f:
        w=csv.writer(f)
        w.writerow(['Model','Decks','Duty_pct','CLK_SW1_deg','CLK_SW2_deg','CLK_SW3_deg','CLK_SW4_deg','Compared_with_target'])
        w.writerows(rows)
    for r in rows:print(*r)

if __name__=='__main__':main()
