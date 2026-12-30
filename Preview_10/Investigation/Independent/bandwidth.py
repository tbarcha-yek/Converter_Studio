"""Illustrative one-pole op amp. Applies only to the generic feedback circuit.
No vendor device properties or calibration data are used."""
from buck import Buck,corner,np,expm,brentq,root
from sweep import save

def one_pole(p,unity_Hz,gain=1e5):
    omega=2*np.pi*unity_Hz
    R=5/p.load
    i,v,y1,y2,vc,u=np.eye(6)
    vo=(v+p.Rc*i)/(1+p.Rc/R)
    # y2 = Vcomp - Vinv + Vref, Vinv = Vcomp + Vref - y2.
    inv=vc+2.5*u-y2
    off=np.array([-vo/p.L,(i-vo/R)/p.C,
                  (y2-y1)/(p.R2*p.C1),
                  ((2*inv-vo)/p.R1-(y2-y1)/p.R2)/p.C2,
                  omega*(2.5*u-inv-vc/gain),
                  np.zeros(6)])/p.Fs
    on=off.copy()
    on[0,5]=p.vin/(p.L*p.Fs)
    h=p.Ri*i-vc
    m=p.Se/p.Fs
    td=p.td*p.Fs
    def conditions(q):
        x=np.r_[q[:5],1.]
        d=q[5]
        peak=expm(on*d)@x
        z=expm(off*(1-d))@peak-x
        z[5]=h@(expm(on*(d-td))@x)+m*(d-td)
        return z
    ref=Buck(p)
    seed=np.r_[ref.x[:4],ref.x[3],ref.d]
    sol=root(conditions,seed,tol=1e-12)
    assert max(abs(sol.fun))<1e-9
    x=np.r_[sol.x[:5],1.]
    d=sol.x[5]
    t=d-td
    M=expm(on*t)
    slope=h@on@M@x+m
    assert slope>0
    # Verify first crossing and monotone approach numerically.
    grid=np.linspace(150e-9*p.Fs,t,65)
    gap=[h@expm(on*tj)@x+m*tj for tj in grid]
    assert min(np.diff(gap))>0
    F=expm(off*(1-d))@(expm(on*d)-np.outer((on-off)@expm(on*d)@x,h@M)/slope)
    def advance(x):
        x=np.r_[x,1.]
        t=brentq(lambda tj:h@expm(on*tj)@x+m*tj,150e-9*p.Fs,.95,xtol=1e-14)
        return (expm(off*(1-td-t))@expm(on*(t+td))@x)[:5]
    dx=1e-5
    numeric=np.array([(advance(x[:5]+dx*e)-advance(x[:5]-dx*e))/(2*dx) for e in np.eye(5)]).T
    radius=max(abs(np.linalg.eigvals(numeric)))
    z=np.linalg.eigvals(F[:5,:5])
    assert abs(max(abs(z))-radius)<1e-5
    return min(z.real),max(abs(z)),radius,d
def main():
    rows=[]
    for load in (.5,5):
        for f in (50e3,100e3,200e3,500e3,1e6,2e6,5e6,10e6,20e6,50e6,100e6):
            low,r,rn,d=one_pole(corner(load=load),f)
            rows.append(dict(load_A=load,unity_gain_parameter_Hz=f,DC_gain_V_per_V=100000,
                  duty=d,lowest_real_part=low,radius=r,radius_numeric=rn))
    save('bandwidth.csv',rows)
if __name__=='__main__':
    main()
