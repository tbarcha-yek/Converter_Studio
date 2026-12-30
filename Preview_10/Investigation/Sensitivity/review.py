"""Verify the example 01 data and calculate paired effects. Python 3.10+, standard library."""
import csv, math
from statistics import mean
from pathlib import Path
base=Path(__file__).parent.resolve()
keys="C Rc L Ri Se Fs td R1 R2 C1 C2 kr".split()
measures="pm_deg gm_sampled_dB radius".split()
def checkpoint(prefix):
    out=base/(prefix+'.csv')
    parts=[base/f'{prefix}_{i}.csv' for i in range(4)]
    if any(p.exists() for p in parts):
        assert all(p.exists() for p in parts), 'Finish all four line/load blocks first'
        lines=[]
        for item in parts:
            rows=item.read_text().splitlines()
            if lines: assert rows[0]==lines[0]
            lines.extend(rows[1:] if lines else rows)
        out.write_text('\n'.join(lines)+'\n')
        for item in parts: item.unlink()
    with out.open(newline='') as f:
        return [{k:(float(v) if v else None) for k,v in r.items()} for r in csv.DictReader(f)]
def write(name,rows):
    with (base/(name+'.csv')).open('w',newline='') as f:
        z=csv.DictWriter(f,fieldnames=rows[0]); z.writeheader(); z.writerows(rows)
orig=checkpoint('endpoints')
assert len(orig)==16384
ref=base.parent.parent/'Examples/Tolerance_Lab/01_Flagged.csv'
idx=lambda r:(float(r['Vin_V']),float(r['load_A']),int(r['mask']))
with ref.open(encoding='utf-8-sig') as f:
    bad={(float(r['vin_V']),float(r['load_A']),int(r['mask'])):float(r['radius']) for r in csv.DictReader(f)}
rec={idx(r):r['radius'] for r in orig if not r['stable']}
assert len(rec)==112 and rec.keys()==bad.keys()
err=max(abs(rec[k]-bad[k]) for k in rec)
assert err<1e-10
print('112 failure identities matched. Largest absolute radius difference',err)
assert all(r['roots']==1 for r in orig)
assert all((r['Se']>r['SeMin_Vps'])==bool(r['stable']) for r in orig)
assert all(r['Se']>r['SeMin_open_Vps'] for r in orig)
assert all((r['gm_sampled_dB']>0)==bool(r['stable']) for r in orig)
assert all(r['mu_re']<-1 and abs(r['mu_im'])<1e-8 and abs(r['gm_flip_dB']-r['gm_sampled_dB'])<.0025 for r in orig if not r['stable'])
print('Largest critical ramp with loop closed',max(r['SeMin_Vps'] for r in orig),'V/s')
print('Largest critical ramp with loop open',max(r['SeMin_open_Vps'] for r in orig),'V/s')
paired=[];summary=[];interactions=[]
def summarize(D,rate,V,A,count=1):
    lo=lambda key:min(D,key=lambda r:r[key])
    hi=lambda key:max(D,key=lambda r:r[key])
    fail=[r for r in D if not r['stable']]
    result=dict(Vin_V=V,load_A=A,parallel_caps=count,Se_nominal_Vps=rate,tested=len(D),unstable=len(fail),
        distinct_failures_ignoring_kr=len(set(int(r['mask'])%2048 for r in fail)),
        max_radius=hi('radius')['radius'],max_radius_mask=int(hi('radius')['mask']),
        min_Tv_pm_deg=lo('pm_deg')['pm_deg'],min_pm_mask=int(lo('pm_deg')['mask']),
        min_sampled_gm_dB=lo('gm_sampled_dB')['gm_sampled_dB'],min_gm_mask=int(lo('gm_sampled_dB')['mask']),
        max_critical_ramp_Vps=hi('SeMin_Vps')['SeMin_Vps'])
    summary.append(result)
    print(f"{V:>2} V, {A:>3} A, {count} cap(s), nominal slope {rate/1000:g} kV/s, checked {len(D)}, flagged {len(fail)}, minimum PM {result['min_Tv_pm_deg']:.3f}°, minimum GM {result['min_sampled_gm_dB']:.3f} dB")
for k,(V,A) in enumerate(((9,5),(9,.5),(14,5),(14,.5))):
    rows=orig[4096*k:4096*(k+1)]
    for i,r in enumerate(rows):
        assert idx(r)==(V,A,i)
        if i<2048:
            assert all(value==rows[i+2048][key] for key,value in r.items() if key not in ('kr','mask'))
    summarize(rows,50000,V,A)
    for i,key in enumerate(keys):
        pairs=[(rows[j],rows[j+2**i]) for j in range(4096) if not (j>>i)&1]
        effects=dict(Vin_V=V,load_A=A,parameter=key,low=rows[0][key],high=rows[-1][key],
           paired_tests=len(pairs),failures_low=sum(1 for a,b in pairs if not a['stable']),
           failures_high=sum(1 for a,b in pairs if not b['stable']),
           stability_changed=sum(1 for a,b in pairs if a['stable']!=b['stable']))
        for measure in measures:
            diff=[b[measure]-a[measure] for a,b in pairs]
            effects.update({measure+'_mean_change':mean(diff),measure+'_mean_abs_change':mean(map(abs,diff)),
                     measure+'_min_change':min(diff),measure+'_max_change':max(diff)})
        paired.append(effects)
    for i,ki in enumerate(keys):
        for j in range(i):
            kj=keys[j]
            pairs=[(rows[m],rows[m+(1<<i)],rows[m+(1<<j)],rows[m+(1<<i)+(1<<j)])
                for m in range(4096) if not ((m>>i)&1 or (m>>j)&1)]
            values=dict(Vin_V=V,load_A=A,first=ki,second=kj)
            for measure in measures:
                diff=[d[measure]-c[measure]-b[measure]+a[measure] for a,b,c,d in pairs]
                values.update({measure+'_mean_interaction':mean(diff),measure+'_mean_abs_interaction':mean(map(abs,diff))})
            interactions.append(values)
write('paired_effects',paired);write('pair_interactions',interactions)
if (base/'alternative.csv').exists() or (base/'alternative_3.csv').exists():
    alt=checkpoint('alternative')
    assert len(alt)==8192
    for k,(V,A) in enumerate(((9,5),(9,.5),(14,5),(14,.5))):
        rows=alt[2048*k:2048*(k+1)]
        for i,r in enumerate(rows):
            assert idx(r)==(V,A,i)
            assert r['roots']==1
            old=orig[4096*k+i]
            assert abs(old['SeMin_Vps']-r['SeMin_Vps'])<1e-5
            assert abs(old['Se']*1.2-r['Se'])<1e-6
        summarize(rows,60000,V,A)
else:
    print('Alternative data pending')
if (base/'parallel.csv').exists() or (base/'parallel_3.csv').exists():
    alt=checkpoint('parallel')
    assert len(alt)==8192
    for k,(V,A) in enumerate(((9,5),(9,.5),(14,5),(14,.5))):
        rows=alt[2048*k:2048*(k+1)]
        for i,r in enumerate(rows):
            assert idx(r)==(V,A,i)
            assert r['roots']==1
            old=orig[4096*k+i]
            assert old['Se']==r['Se']
            assert old['C']*2==r['C'] and old['Rc']==2*r['Rc']
        summarize(rows,50000,V,A,2)
else:
    print('Parallel data pending')
write('summary',summary)

