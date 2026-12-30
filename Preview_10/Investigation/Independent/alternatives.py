"""One-value changes on the physical endpoint grid. No redesign or retuning."""
from buck import Buck, corner, replace, np
from sweep import save
from itertools import product

cases={
    'unchanged':{},
    '55 mV/us nominal, +/-20%':dict(Se=55/50),
    'C2 nominal 120 pF, same spread':dict(C2=120/100),
    'C nominal 330 uF, same ESR and spread':dict(C=330/220),
    'L nominal 12 uH, same spread':dict(L=12/10),
    'ESR 9-18 mOhm':dict(Rc=None)
}
def run():
    rows=[]
    for name,factors in cases.items():
        stats=[]
        for load,vin,mask in product((.5,5.),(9.,14.),range(2048)):
            p=corner(mask,vin,load)
            u=replace(p,**{k:getattr(p,k)*s if s is not None else min(.018,p.Rc) for k,s in factors.items()})
            b=Buck(u)
            assert b.pretrip_bound()>0
            z=b.spectrum()
            critical=sum(b.alternating())
            assert (abs(z[0])>=1-1e-9)==(u.Se<critical)
            stats.append((abs(z[0]),min(a.real for a in z),u.Se-critical,load,vin,mask))
        r=min(stats,key=lambda r:r[2])
        rows.append(dict(change=name,tested=len(stats),unstable=sum(row[0]>=1-1e-9 for row in stats),
                 max_abs_mu=max(row[0] for row in stats),lowest_real_mu=min(row[1] for row in stats),
                 minimum_slope_reserve_V_per_s=r[2],least_reserve_load_A=r[3],least_reserve_line_V=r[4],least_reserve_mask=r[5]))
        print(rows[-1],flush=True)
    save('alternatives.csv',rows)
if __name__=='__main__':
    run()
