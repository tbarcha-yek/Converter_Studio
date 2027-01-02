"""Check the 0.8 V rail evidence and write the operating-point summaries."""
import csv
import json
import math
from pathlib import Path
from collections import Counter

base = Path(__file__).resolve().parents[1]
out = base / 'Results'
cfg = json.loads((base / 'Calculations/core.json').read_text())
assert (cfg['dI'], cfg['tI'], cfg['Io'], cfg['N'], cfg['nC'], cfg['own']['ncer']) == (20, 4e-7, 60, 4, 12, 0)
assert (cfg['RS'], cfg['CS'], cfg['CP']) == (4420, 1e-8, 510e-12)
expected = {'key': 8, 'corners': 576, 'phase': 60, 'lines': 128, 'timing': 66, 'light': 216,'passive0':192}
def write(name, data):
    with (out/name).open('w', newline='') as fh:
        writer = csv.DictWriter(fh, fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)
def read(name):
    with (out/name).open() as fh:
        return list(csv.DictReader(fh))
def values(rows, col):
    return [float(r[col]) for r in rows if r[col] not in ('','NC')]
def peak(rows, col):
    return max(values(rows, col))
def low(rows, col):
    return min(values(rows, col))
def number(v):
    return round(v, 8)
def status(ok):
    return 'Within sampled limits' if ok else 'Review'
def summarize(key, group):
    p = [a for a in group if a['span_mV']]
    gm = values(group, 'GM_dB')
    un = sum(a['stable'] != 'true' or float(a['rho']) >= 1 for a in group)
    nskip = sum('skip' in a['notes'].lower() for a in p)
    incomplete = sum(a['complete'] != 'true' for a in p)
    ok = not (un or nskip or incomplete) and len(gm) == len(group) and min(gm) >= 6 and low(group,'PM_deg') >= 45 and peak(group,'ripple_mVpp') <= cfg['dR']*1000 and peak(p,'span_mV') <= cfg['dV']*1000
    return dict(condition=key, loop_only=len(group)-len(p), pulses=len(p), incomplete=incomplete, skip=nskip, unstable=un, GM_no_cross=len(group)-len(gm), fc_min_kHz=low(group,'fc_kHz'), fc_max_kHz=peak(group,'fc_kHz'), PM_min_deg=low(group,'PM_deg'), GM_min_dB=min(gm) if gm else 'NC', rho_max=peak(group,'rho'), ripple_max_mVpp=peak(group,'ripple_mVpp'), up_max_mV=peak(p,'up_mV'), down_max_mV=peak(p,'down_mV'), span_max_mVpp=peak(p,'span_mV'), separate_extrema_mVpp=number(peak(p,'up_mV')+peak(p,'down_mV')), path10_max_mVpp=peak(p,'ind10'), path20_max_mVpp=peak(p,'ind20'), path40_max_mVpp=peak(p,'ind40'),bank_result=status(ok))

rows = []
for name, count in expected.items():
    rows_i = read(name+'.csv')
    assert len(rows_i)==count, (name,len(rows_i),count)
    for i,r in enumerate(rows_i,2):
        assert (r['n'],r['MLCC'],r['R'],r['Cs_nF'],r['Cp_pF']) == ('12','0','4420','10','510'), r
        assert all(math.isfinite(float(r[k])) for k in ['fc_kHz','PM_deg','rho','ripple_mVpp'])
        assert r['GM_dB']=='NC' or math.isfinite(float(r['GM_dB']))
        assert r['stable'] in ['true','false']
        if r['span_mV']:
            assert r['edge_ns']=='400' and abs(float(r['load_A'])-float(r['target_A']))==20
            assert all(math.isfinite(float(r[k])) for k in ['up_mV','down_mV','Ipk_A','Imin_A','span_mV','ind10','ind20','ind40'])
            assert abs(float(r['up_mV'])+float(r['down_mV'])-float(r['span_mV']))<1e-6
            assert r['complete'] in ['true','false']
            assert abs((float(r['hold_clocks'])-round(float(r['hold_clocks'])))*4-(float(r['restore'])-float(r['release'])))<1e-6
        r.update(source_file=name+'.csv',source_row=i)
    rows.extend(rows_i)
pulses = [a for a in rows if a['span_mV']]
assert len(pulses)==350 and len(rows)==1246
assert set((r['load_A'],r['target_A']) for r in pulses)=={('0','20'),('20','0'),('20','40'),('40','20'),('40','60'),('60','40')}
nominal = rows[0]
assert nominal['test']=='nominal' and nominal['load_A']=='60' and nominal['target_A']=='40'
bode = min(read('loop_C.csv'),key=lambda x:abs(float(x['Tv_dB'])))
assert abs(float(bode['Tv_dB']))<0.001 and abs(float(bode['Hz'])*.001-float(nominal['fc_kHz'])) < .001
assert abs(float(bode['Tv_deg'])+180-float(nominal['PM_deg']))<.01
design = json.loads((out/'0V8.cstudio').read_text())['design']
assert design['spec']['dI']==20 and design['spec']['Io']==60
summaries = [summarize('All',rows),summarize('Nominal', [nominal])]
for I in ['0','20','40','60']:
    summaries.append(summarize('Start '+I+' A',[r for r in rows if r['load_A']==I]))
for L in ['1','1.5','2']:
    summaries.append(summarize('Branch ESL '+L+' nH',[r for r in rows if r['ESL_nH']==L]))
write('limits.csv',summaries)
current = []
for a,b in [('0','20'),('20','0'),('20','40'),('40','20'),('40','60'),('60','40')]:
    q=[r for r in pulses if (r['load_A'],r['target_A'])==(a,b)]
    current.append(dict(start_A=a,next_A=b,phase_min_A=low(q,'Imin_A'),phase_max_A=peak(q,'Ipk_A'),records=len(q),reversal_records=sum(float(r['Imin_A'])<0 for r in q)))
write('phase_current.csv',current)
extrema = []
for field in ['PM_deg','GM_dB','rho','ripple_mVpp','span_mV','ind10','ind20','ind40','Imin_A','Ipk_A']:
    vals=[r for r in rows if r[field] not in ('','NC')]
    r=(min if field in ['PM_deg','GM_dB','Imin_A'] else max)(vals,key=lambda r:float(r[field]))
    extrema.append(dict(metric=field,value=r[field],**r))
write('extremes.csv',extrema)
# Check saved traces against their full-resolution extrema. Single-pulse metrics include the initial ripple.
def check_trace(name,row):
    with (out/(name+'.csv')).open() as fh:
        v=[float(v['output_mV']) for v in csv.DictReader(fh)]
    assert abs(max(v)-min(v)-float(row['span_mV']))<.01,name
for row in pulses:
    if row['test']=='nominal':check_trace('nominal',row)
    if row['test']=='offset':check_trace('edge_'+row['ESL_nH'],row)
    if row['test']=='rise':check_trace('up_'+row['load_A'],row)
    if row['test']=='rise_settled':check_trace('low_'+row['ESL_nH'],row)
    if row['test']=='long':check_trace('settled',row)
print(summaries[0])
print('Verified',len(rows),'records including',len(pulses),'pulses and 11 edge traces.')
print('Pulses by load pair',Counter((a['load_A'],a['target_A']) for a in pulses))
