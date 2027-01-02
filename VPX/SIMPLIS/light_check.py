"""Generate an optional unloaded core pulse bench from the delivered startup netlist."""
from pathlib import Path
from argparse import ArgumentParser
from math import pi, isclose
import re

def build(esl):
    source=Path(__file__).resolve().parent/'Renesas/Startup/0V8_Startup.net'
    delim='* BEGIN CONVERTER STUDIO EMBEDDED MODELS'
    top,models=source.read_text().split(delim,1)
    def change(pattern,value):
        nonlocal top
        top,n=re.subn(pattern,value,top,flags=re.M)
        assert n==1,(pattern,n)
    def part(name,val):
        change(r'^('+name+r' \d+ \d+ )\S+',lambda m:m[1]+f'{val:.13g}')
    def read(name):
        return float(re.search(r'^'+name+r' \d+ \d+ (\S+)',top,re.M)[1])
    assert 'V_VG 1 0 DC 6\n' in top and 'I_STEP 7 0 ' in top
    change(r'^V_VG 1 0 DC 6$','V_VG 1 0 DC 6.3')
    change(r'^\* Buck converter,.*$',f'* Unloaded diagnostic. 6.3 V, 471 kHz PWM, {esl:g} nH per part, nominal chip models.')
    change(r'^\* Per-phase winding DCR.*$','* R and L passives stressed. Controller gain and timing remain in STAT=0.')
    change(r'^\* Startup transient.*$','* Startup followed by a 20 A pulse. External inductors and output')
    change(r'^\* No load step.*$','* 400 ns edges. Nominally unloaded before and after a 480.125-cycle dwell.')
    change('1 MHz at SYNC-I', '942 kHz at SYNC-I')
    part('R_RLOAD',1e6)
    part('C_VC0',12*.9*680e-6);part('R_S_VC0',.005/12)
    part('L_IVC0',esl*1e-9/12);part('R_RSVC0',2*pi*100e6*esl*1e-9/12)
    part('R_COMP',4420*.99);part('C_COMP',10e-9*.95);part('C_POLE',510e-12*1.05)
    for i in range(4):
        part(f'L_IL{i}',160e-9*.72);part(f'R_S_IL{i}',.00083*1.393)
        part(f'R_SEN_{i}',.00204);part(f'L_SEN_{i}',.39e-9)
    f=471e3
    for i in range(2):
        change(r'^V_CLK_U'+str(i+1)+r' (\d+) 0 PUL .*$',lambda m:f'V_CLK_U{i+1} {m[1]} 0 PUL V1=0 V2=5 FREQ=942000 DRATIO=0.5 DELAY={i/(4*f):.12g} OFF_UNTIL_DELAY=NO')
    t=(7065+.25/4)/f
    u=t+480.125/f
    change(r'^I_STEP .*$',f'I_STEP 7 0 PWL NSEG=4 X0=0 Y0=0 X1={t:.15g} Y1=0 X2={t+400e-9:.15g} Y2=20\n+ X3={u:.15g} Y3=20 X4={u+400e-9:.15g} Y4=0')
    change(r'^\.OPTIONS .*$', '.OPTIONS PSP_NPT=3300001')
    change(r'^\.TRAN .*$', '.TRAN 16.5m 0')
    change(r'^\.PRINT ALL$', '.PRINT V(7) V(2) V(9) V(15) V(21) V(37) V(38) V(52) V(41)\n+ I(L_IL0) I(L_IL1) I(L_IL2) I(L_IL3)')
    assert '.NODE_MAP OUT 7' in top and top.count('FREQ=942000')==2
    assert read('R_RLOAD')==1e6 and isclose(read('L_IVC0')*12,esl*1e-9) and isclose(read('C_VC0'),.007344)
    a,b,c,d=[float(v) for v in re.findall(r'X[1-4]=(\S+)',top.split('I_STEP 7 0 ',1)[1].split('\n\n',1)[0])]
    assert isclose((c-a)*f,480.125) and all(isclose(dt,400e-9) for dt in (b-a,d-c))
    assert 0<a<b<c<d<.0165 and '.POP ' not in top and '.AC ' not in top
    return top+delim+models

if __name__=='__main__':
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('destination',type=Path,help='New .net output file')
    ap.add_argument('--esl',type=float,choices=[1,1.5,2],default=2,help='Per-branch nH')
    args=ap.parse_args()
    if args.destination.suffix!='.net':ap.error('Use a new .net file')
    output=build(args.esl)
    with args.destination.open('x') as out:out.write(output)
    print('Generated', args.destination,'for native SIMPLIS verification. No simulator was run.')
