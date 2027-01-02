"""Cross-check revision-specific deliverables. Passing here means consistency only."""
import csv,json,math,re
from pathlib import Path
import fitz
import numpy as np
D=Path(__file__).resolve().parents[1]
def rows(path):
    with (D/path).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))
checks=[]
def check(tag,condition,detail):
    if not condition:
        raise ValueError(f'{tag} failed — {detail}')
    checks.append([tag,'PASS',detail])
def same(x,y):
    return math.isclose(float(x),float(y),rel_tol=1e-6,abs_tol=1e-9)
if not __debug__:
    raise RuntimeError('Rerun with assertions enabled')
rr=rows('Rail_summary.csv')
check('Coverage',len(rr)==8 and sum(int(x['loops']) for x in rr)==2752 and sum(int(x['pulses']) for x in rr)==914,'8 rails, 2752 stability cases and 914 complete pulses')
for i,a in enumerate(rr):
    rail=a['Rail']
    f,=(D/'Studio').glob('*'+rail+'.cstudio')
    z=json.loads(f.read_text())['design']
    c=json.loads((D/'Calculations'/('configs.json' if i>=5 else 'rencfg.json')).read_text())[i-5 if i>=5 else i]
    setpoint=c['Vref']*(1+c['Rtop']/c['Rbot']) if c.get('Rtop') else c['Vo']
    check(rail+' model',same(z['spec']['Io'],a['I']) and same(z['spec']['dI'],a['step_A']) and same(z['own']['tI']*1e6,a['edge_us']) and same(c['Vo'],a['V']) and same(z['spec']['Vo'],setpoint) and same(z['spec']['dR']*1000,a['ripple_max']),f"{setpoint:.7g} V divider setpoint, {a['I']} A, {a['step_A']} A change, {a['edge_us']} us")
    q=rows(f'Audit/{i}_loops.csv')
    if i<=4:q.extend(rows(f'Audit/{i}_joined.csv'))
    if i==4:q.extend(rows('Audit/4_expanded_loops.csv'))
    p=[r for name in ['steps','phase','esr','sense' if i<5 else 'channel']+(['extended'] if i==4 else ['settled'] if i==6 else []) for r in rows(f'Audit/{i}_{name}.csv')]
    u=q+p
    g=[float(r['GM']) for r in u if r['GM']!='NC']
    check(rail+' coverage',len(p)==int(a['pulses']) and len(q)==int(a['loops']) and all(v['complete']=='true' and same(v['edge_us'],a['edge_us']) for v in p),f'{len(q)} loop cases, {len(p)} pulses')
    check(rail+' results',same(max(float(r['pp_mV']) for r in p),a['step']) and same(max(float(r['ripple_mV']) for r in u),a['ripple_studio']) and float(a['ripple'])<=float(a['ripple_max']) and (a['step_max']=='waived' if i==0 else float(a['step'])<=float(a['step_max'])),'Bank ripple and step summary checked. Bus step waived.')
    check(rail+' stability traceability',all(r['stable']=='true' and float(r['rho'])<1 for r in u) and same(min(float(r['PM']) for r in u),a['PM_min']) and (same(min(g),a['GM_min_dB']) if g else a['GM_min_dB']=='NC') and int(a['NC_cases'])==len(u)-len(g),f"{a['NC_cases']} without phase crossover. NC excluded from numeric gain minimum.")
    name=str(f.with_suffix(''))
    t=np.loadtxt(name+'_step.csv',delimiter=',',skiprows=1)
    b=np.loadtxt(name+'_loop.csv',delimiter=',',skiprows=1)
    db=np.interp(float(a['fc'])*1e3,b[:,0],b[:,1])
    difference=np.ptp(t[:,1])*1e3-float(p[0]['pp_mV'])
    check(rail+' nominal traces',np.isfinite(t).all() and np.isfinite(b).all() and abs(db)<.001 and abs(difference)<.01,f'Curve gain at crossover {db:.7f} dB. Exported span minus solver extrema {difference:.6f} mV, tolerance 0.010 mV.')
    with fitz.open(D/f'Reports/VPX_{rail}.pdf') as doc:
        first=doc[0].get_text()
        check(rail+' report',len(doc)>=3 and f"{float(a['step']):.2f}" in first and f"{float(a['ripple']):.2f}" in first,'First page matches ripple and pulse extrema')
x=rows('Audit/4_extended.csv')
w=max(x,key=lambda r:float(r['pp_mV']))
check('Core current range',{(int(r['load']), int(r['target_A'])) for r in x}=={(i,j) for i in (0,20,40,60) for j in (0,20,40,60) if abs(i-j)==20} and all(r['edge_us']=='0.4' for r in x),'All 6 start and target pairs represented at 400 ns')
check('Light-load span',w['source']=='light.csv' and w['row']=='217' and same(w['pp_mV'],rr[4]['step']) and float(w['via_20pH_mV'])<48<float(w['via_40pH_mV']),'20 pH below 48 mVpp, 40 pH above, in overlay only')
check('1.2 V gain test',len(rows('Audit/1V2_gain.csv'))==209 and max(float(r['db6p02_rho']) for r in rows('Audit/1V2_gain.csv'))<1,'209 doubled-gain checks, gain margin remains open')
b=rows('Hardware/BOM.csv')
core=[r for r in b if r['Rail']=='0V8' and r['Role'].startswith('Output') and r['Ref'].startswith('C')]
check('Core capacitors',len(core)==12 and {r['MPN'] for r in core}=={'T541X687K004AH6730'} and all(r['Qty']=='1' for r in core) and all(r['nMLCC']=='0' for r in x),'12 polymer, 0 output MLCC')
check('1.0 V capacitors',{r['Ref'] for r in b if r['Rail']=='1V0' and r['Role']=='Output bulk' and r['MPN']=='T541X477K006AH6730'}=={'C224','C225'},'Two 470 uF T541 capacitors')
logs=list(D.rglob('*_erc.txt'))
check('KiCad ERC',len(logs)==9 and all('Errors 0  Warnings 0' in f.read_text() for f in logs),'7 power and 2 clock projects')
check('Connections',sum(int(r['Pins_checked']) for r in rows('Parts/Connection_audit.csv'))==1332 and len(rows('Parts/TI_connections.csv'))==282 and all(x['Result']=='PASS' for x in rows('Parts/TI_connections.csv')) and len(rows('Hardware/Connected_pins.csv'))==1614 and len(rows('Clocks/Clock_connections.csv'))==232,'1614 power pins and 232 clock endpoints')
check('Power and clock screens',sum(r['Disposition']=='EXCEEDS' for r in rows('Parts/Reference_derating.csv'))==38 and sum(r['Status']=='HOLD' for r in rows('Clocks/Clock_stress.csv'))==6,'38 power metrics over screen and 6 clock holds retained')
a=rows('SIMPLIS/SIMPLIS_index.csv')
check('Deck count',len(a)==30 and sum('POP' in r['Analyses'] for r in a)==21 and all(r['Static checks']=='PASS' and r['Simulator']=='UNRUN' and all((D/'SIMPLIS'/r[k]).is_file() for k in ['Schematic','Netlist']) for r in a),'21 POP and 9 startup pairs. Native engine unrun.')
with fitz.open(D/'VPX_Converter_Audit_v22.pdf') as f:
    check('Audit',len(f)==42 and len(f.get_toc())==39 and all(p.get_text().strip() for p in f) and '45.70' in f[0].get_text(),'42 pages, 39 bookmarks')
with fitz.open(D/'VPX_Power_Architecture_v22.pdf') as f:
    text=f[0].get_text()
    check('Architecture',len(f)==1 and '20 A at 50 A/µs' in text and '20 A core' in text,'20 A step and 50 A/us')
page=(D/'Start_here.html').read_text()
refs=re.findall('href="([^"]+)"',page)
check('Offline links',all((D/p).is_file() for p in refs),f'{len(refs)} linked targets')
check('Offline parts',page.split('<tbody id="parts">')[1].split('</tbody>')[0].count('<tr>')==len(b)+len(rows('Clocks/Clock_BOM.csv'))==616,'616 positions')
for f in D.rglob('*.md'):
    if 'History' in f.parts:continue
    for dest in re.findall(r'\]\(([^)]+)\)',f.read_text()):
        if dest.startswith(('http','#')):continue
        assert (f.parent/dest).is_file(),(f,dest)
check('References',all(r['status']=='PASS' for r in rows('Audit/Checks.csv')),'Ledger and local Markdown links')
with (D/'Audit/Delivery_checks.csv').open('w',newline='') as f:
    writer=csv.writer(f)
    writer.writerow(['Scope','Consistency','Detail'])
    writer.writerows(checks)
print(len(checks),'consistency checks passed. Engineering holds remain open.')
