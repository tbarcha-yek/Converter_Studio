"""Sweep independent circuit limits. Uses Studio's failure list ONLY to test computed results."""
import csv,sys
from pathlib import Path
from buck import Buck, Parts, corner, replace, np, brentq, limits
base=Path(__file__).resolve().parent
def save(name,rows):
    with (base/name).open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

def approximate(p):
    return replace(p,finite=1e-8,r=1e-5,draw=False,threshold=1e-6,td=p.td+50e-6/(4*p.Fs))

def summary():
    cases=[]
    def add(p,k):
        b=Buck(p)
        z=b.spectrum()
        cases.append(dict(case=k,vin_V=p.vin,load_A=p.load,mu_low=min(a.real for a in z),
                          abs_mu_max=abs(z[0]),negative_mode_at_fixed_COMP=min(a.real for a in b.spectrum(True)),
                          min_ramp_fixed_COMP_V_per_s=b.alternating()[0],COMP_contribution_V_per_s=b.alternating()[1],min_ramp_total_V_per_s=sum(b.alternating()),Ivalley_A=b.x[0],Ipeak_A=b.peak[0],t_trip_s=b.t/p.Fs,t_on_s=b.d/p.Fs,
                          VCtrip_V=b.ref,OUTtrip_V=b.vo@b.trip,sense_slope_V_per_s=b.seen,COMP_slope_V_per_s=b.ea,net_slope_V_per_s=b.slope))
    bounds=[]
    for a in (.5,5):
        p=corner(load=a)
        add(Parts(load=a),"Nominal")
        add(p,"778")
        add(approximate(p),"778 incl. estimated timer and PWM offsets + finite gain + Ron")
        add(replace(approximate(p),draw=True),"778 with unbuffered divider as well")
        add(replace(p,td=0.),"778 - zero comparator delay")
        add(replace(p,r=.02),"778 + 20 mOhm series path")
        for j,key in enumerate(limits):
            add(replace(p,**{key:getattr(Parts(),key)}),"778 w/ nominal "+key)
            add(corner(mask=778^(1<<j),load=a),str(778^(1<<j))+" flip "+key)
        for key,x0,x1 in [('Se',4e4,6e4),('C',140.8e-6,290.4e-6),('C2',93.1e-12,160e-12),('vin',9,14),('L',7.2e-6,12e-6),('Rc',.009,.036),('Fs',180e3,220e3)]:
            def f(x):
                return np.linalg.det(np.eye(4)+Buck(replace(p,**{key:x})).jac())
            x=brentq(f,x0,x1,xtol=1e-21)
            z=Buck(replace(p,**{key:x})).spectrum()
            assert abs(z[0]+1)<1e-9 and abs(z[1])<1
            bounds.append(dict(load_A=a,parameter=key,actual_SI=getattr(p,key),mu_minus_one_SI=x,stable_direction="up" if x>getattr(p,key) else "down"))
    save("interventions.csv",cases)
    save("boundaries.csv",bounds)

def sweep(reference):
    rows=list(csv.DictReader(reference.open()))
    reference={(float(r['vin_V']),float(r['load_A']),int(r['mask'])):float(r['radius']) for r in rows}
    direct={}
    groups=[]
    cross=[]
    for vin in (9.,14.):
        for load in (.5,5.):
            tests=[]
            slopes=[]
            for mask in range(2048):
                b=Buck(corner(mask,vin,load))
                z=b.spectrum()
                r=abs(z[0])
                pre=b.pretrip_bound()
                assert pre>0
                crit=sum(b.alternating())
                assert (r>=1-1e-9)==(b.p.Se<crit)
                slopes.append((pre,crit,mask))

                if r>=1-1e-9:
                    assert z[0].real < -1 and abs(z[0].imag)<1e-10 and abs(z[1])<1
                    for m in (mask,mask+2048):
                        direct[vin,load,m]=r
                # Independent finite difference only needs to run for each physical case once.
                j=b.numeric()
                zj=max(abs(np.linalg.eigvals(j)))
                errj=np.max(abs(b.jac()-j))
                assert (zj>=1-1e-9)==(r>=1-1e-9)
                tests.append((mask,r,zj,errj,b.err))
                if r>=1-1e-9:
                    cross.append(dict(vin_V=vin,load_A=load,mask=mask,duplicate_mask=mask+2048,
                              mu_real=z[0].real,mu2=z[1].real,mu3=z[2].real,mu4=z[3].real,
                              radius_by_finite_difference=zj,max_abs_jacobian_error=errj,
                              radius_in_reference=reference.get((vin,load,mask))))
            fails=[r for r in tests if r[1]>=1-1e-9]
            stable=[r for r in tests if r[1]<1-1e-9]
            weakest=max(stable,key=lambda row:row[1])
            g=dict(vin_V=vin,load_A=load,physical_tests=len(tests),flagged=len(fails),highest_radius=max(row[1] for row in tests),
                   smallest_flagged_radius=min([row[1] for row in fails],default=""),largest_stable_radius=weakest[1],largest_stable_mask=weakest[0],
                   max_abs_numeric_radius_error=max(abs(r[1]-r[2]) for r in tests),max_abs_jacobian_error=max(r[3] for r in tests),
                   max_cycle_residual=max(r[4] for r in tests),min_comparator_slew_bound_V_per_s=min(r[0] for r in slopes),
                   highest_critical_ramp_V_per_s=max(r[1] for r in slopes))
            print(g,flush=True)
            groups.append(g)
    assert direct.keys()==reference.keys()
    assert len(reference)==112 and len(cross)==56
    assert max(abs(r-reference[k]) for k,r in direct.items())<1e-10
    save("coverage.csv",groups)
    save("flagged_cases.csv",cross)
    print('All flags matched. Max discrepancy',max(abs(r-reference[k]) for k,r in direct.items()))
if __name__=='__main__':
    summary()
    sweep(Path(sys.argv[1]) if len(sys.argv)>1 else base/'preview8_flags.csv')
