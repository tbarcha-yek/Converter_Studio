"""Nonlinear cycle propagation. Draw a short trapezoid from a resistor-loaded output."""
from buck import Buck, replace, corner, np, expm, brentq
from sweep import approximate, save
from scipy.optimize import root

def cycle(b,x,n,pulse):
    p=b.p
    # Extra state is a current sink at the load (positive draws more current).
    # The augmented vector ends in [constant 1, imposed current].
    def advance(M,z,t0,t1):
        if t1<=t0:
            return z
        edges=[t0]+[q for q in pulse[0] if t0<q<t1]+[t1]
        for t,tend in zip(edges[:-1],edges[1:]):
            start,stop=np.interp([t,tend],*pulse)
            if start==stop==0.:
                z=expm(M*(tend-t))@z
                continue
            mat=np.pad(M,((0,1),(0,1)))
            gain=1/(1+p.Rc*(p.load/5+float(p.draw)/p.R1))
            mat[:,5]=np.array([p.Rc*gain/p.L,-gain/p.C,0,p.Rc*gain/(p.R1*p.C2),0,0])/p.Fs
            mat[5,4]=(stop-start)/(tend-t)
            z=(expm(mat*(tend-t))@np.r_[z,start])[:5]
        return z
    def gap(t):
        return b.h@advance(b.on,x,n,n+t)+b.ramp*t
    lo,hi=150e-9*p.Fs,.95
    if gap(lo)>=0:
        t,mode=lo,"blank"
    elif gap(hi)<=0:
        t,mode=hi,"dmax"
    else:
        t=brentq(gap,lo,hi,xtol=2e-14)
        mode="cross"
    d=t+b.delay
    peak=advance(b.on,x,n,n+d)
    end=advance(b.off,peak,n+d,n+1)
    return end,d,peak[0],mode

def trace(p,number,export=False):
    b=Buck(approximate(p) if export else p)
    # As in the export, initialize from ideal values. For finite gain the cap
    # voltage is preserved while the algebraic output changes minutely.
    x=Buck(p).x.copy()
    pulse=([t*1e-6*p.Fs for t in (30.,30.1,31.,31.1)], [0.,.02 if p.load<5 else -.02,.02 if p.load<5 else -.02,0.])
    rows=[]
    for n in range(int(round(.0025*p.Fs))):
        xn,d,ip,mode=cycle(b,x,n,pulse)
        rows.append(dict(case=number,model="variant" if export else "ideal",load_A=p.load,cycle=n,t_start_s=n/p.Fs,
                         Istart_A=x[0],Ipeak_A=ip,duty=d,t_on_s=d/p.Fs,Vout_start_V=b.vo@x,VC_start_V=b.cmd@x,trip=mode))
        x=xn
    return rows,x,b

def two_period(b,seed):
    """Solve x[n+2] = x[n] and independently check the two-edge stability."""
    def pair(x):
        first,d1,ip1=b.step(np.r_[x,1.])
        second,d2,ip2=b.step(first)
        return second[:4],(d1,d2)
    result=root(lambda x:pair(x)[0]-x,seed[:4],tol=5e-13)
    assert np.max(abs(result.fun))<1e-10
    x=result.x
    _,d=pair(x)
    assert abs(d[1]-d[0])>.1
    dx=1e-5
    J2=np.array([(pair(x+dx*e)[0]-pair(x-dx*e)[0])/(2*dx) for e in np.eye(4)]).T
    radius=max(abs(np.linalg.eigvals(J2)))
    assert radius<1
    return dict(Dshort=min(d),Dlong=max(d),two_cycle_radius=radius,max_residual=max(abs(result.fun)))

def report():
    allrows=[]
    orbits=[]
    for a in (.5,5):
        for m in (778,779,776,794,'ramp50'):
            p=corner(m if m!='ramp50' else 778,load=a)
            if m=='ramp50':
                p=replace(p,Se=50000.)
            for export in (False,True):
                rows,x,b=trace(p,m,export)
                allrows.extend(rows)
                D=np.array([r['duty'] for r in rows])
                alt=np.diff(D)
                early=alt[12:60]
                fitted=np.polyfit(np.arange(len(early)),np.log(abs(early)),1)[0]
                assert all(r['trip']=='cross' for r in rows)
                print(a,m,export,'late',D[-2:],flush=True)
                if m==778:
                    z=b.spectrum()[0]
                    orbits.append(dict(load_A=a,model=rows[0]["model"],pulse_mu_magnitude=np.exp(fitted),**two_period(b,x)))
                    assert abs(abs(z)-np.exp(fitted))<5e-4
                    assert min(-early[1:]*early[:-1])>0
                else:
                    assert abs(alt[-1])<abs(early[0])*.01
    save("cycles.csv",allrows)
    save("two_period.csv",orbits)
if __name__=='__main__':
    report()
