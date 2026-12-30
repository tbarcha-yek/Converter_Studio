"""Independent one-cycle model of example 01 only. SI values, peak current, forced synchronous. 
State (iL, vC, y1, y2) in A,V,V,V. The last two are the voltages on the 2
compensation capacitors with 2.5 V added. No Studio solver calls.
"""
from dataclasses import dataclass, replace
import numpy as np
from scipy.linalg import expm
from scipy.optimize import brentq, root

@dataclass(frozen=True)
class Parts:
    vin:float=9.
    load:float=.5
    C:float=220e-6
    Rc:float=.018
    L:float=10e-6
    Ri:float=.15
    Se:float=50e3
    Fs:float=200e3
    td:float=50e-9
    R1:float=10000.
    R2:float=40200.
    C1:float=4.7e-9
    C2:float=100e-12
    r:float=0.     # Total series DCR plus symmetric conduction resistance
    finite:float=0.     # Reciprocal of op-amp open-loop gain
    draw:bool=False     # Include current drawn from the output by R1
    threshold:float=0.  # Effective trip offset upward (volts)

limits=dict(C=(.64,1.32),Rc=(.5,2.),L=(.72,1.2),Ri=(.9506,1.0506),
            Se=(.8,1.2),Fs=(.9,1.1),td=(.5,2.),R1=(.99575,1.00425),
            R2=(.99575,1.00425),C1=(.931,1.071),C2=(.931,1.071))

def corner(mask=778,vin=9.,load=.5):
    defaults=Parts(vin,load)
    return replace(defaults,**{k:getattr(defaults,k)*pair[(mask>>j)&1] for j,(k,pair) in enumerate(limits.items())})

class Buck:
    """Direct fixed-frequency event-driven propagation. Time in periods internally."""
    def __init__(self,p):
        self.p=p
        R=5/p.load
        i,v,y1,y2,u=np.eye(5)
        self.cmd=y2/(1+p.finite)
        inv=2.5*u-p.finite*self.cmd
        g=float(p.draw)/p.R1
        vo=(v+p.Rc*(i+g*inv))/(1+p.Rc*(1/R+g))
        self.vo=vo
        self.h=p.Ri*i-self.cmd-p.threshold*u
        mat=np.array([(-vo-p.r*i)/p.L,
                      (i-vo/R-g*(vo-inv))/p.C,
                      (y2-y1)/(p.R2*p.C1),
                      ((2*inv-vo)/p.R1-(y2-y1)/p.R2)/p.C2,
                      np.zeros(5)])/p.Fs
        self.off=mat
        self.on=mat.copy()
        self.on[0,4]=p.vin/(p.L*p.Fs)
        self.ramp=p.Se/p.Fs
        self.delay=p.td*p.Fs
        d=(5+p.r*(p.load+2.5*g))/p.vin
        self.d=d
        # At prescribed duty solve for the periodic physical state. The charge
        # balance of C1+C2 follows from volt-second balance when gain is ideal.
        def matrices(d):
            trip=expm(self.on*(d-self.delay))
            period=expm(self.off*(1-d))@expm(self.on*d)
            z=period-np.eye(5)
            z[4]=self.h@trip
            z[4,4]+=self.ramp*(d-self.delay)
            return z
        z=matrices(d)[[0,1,2,4],:]
        x=np.linalg.solve(z[:,:4],-z[:,4])
        if p.finite:
            q=root(lambda q:matrices(q[4])@np.r_[q[:4],1.],np.r_[x,d],tol=2e-13)
            assert np.max(np.abs(q.fun))<1e-11
            x,d=q.x[:4],q.x[4]
        self.x=np.r_[x,1.]
        self.d=d
        self.t=d-self.delay
        self.trip=expm(self.on*self.t)@self.x
        self.peak=expm(self.on*self.d)@self.x
        self.err=np.linalg.norm(expm(self.off*(1-d))@self.peak-self.x,ord=np.inf)
        assert self.err<2e-11 and self.t>150e-9*p.Fs and self.t<.95
        self.ref=self.cmd@self.trip
        self.rate=self.on@self.trip
        self.slope=(self.h@self.rate+self.ramp)*p.Fs
        self.seen=p.Ri*self.rate[0]*p.Fs
        self.ea=self.cmd@self.rate*p.Fs
        self.hfix=p.Ri*i-(self.ref+p.threshold)*u

    def step(self,x,freeze=False):
        """Find crossing anew for this input state, then finish the on and off segments."""
        h=self.hfix if freeze else self.h
        t=brentq(lambda t:h@(expm(self.on*t)@x)+self.ramp*t,150e-9*self.p.Fs,.95,xtol=2e-15)
        d=t+self.delay
        assert 0<d<1
        peak=expm(self.on*d)@x
        return expm(self.off*(1-d))@peak,d,peak[0]

    def numeric(self,dx=1e-5,freeze=False):
        n=2 if freeze else 4
        return np.array([(self.step(self.x+dx*e,freeze)[0][:n]-self.step(self.x-dx*e,freeze)[0][:n])/(2*dx) for e in np.eye(5)[:n]]).T

    def jac(self,freeze=False):
        """Chain rule through event time. Turn-off and trip are distinct."""
        h=self.hfix if freeze else self.h
        n=2 if freeze else 4
        shift=-(h@expm(self.on*self.t))/(h@self.rate+self.ramp)
        turn=expm(self.on*self.d)+np.outer((self.on-self.off)@self.peak,shift)
        return (expm(self.off*(1-self.d))@turn)[:n,:n]

    def alternating(self):
        """Critical external slope split into current and command terms.
        Perturb the end of the on-time by alternating +1,-1 units and solve 
        for the corresponding alternating perturbation of the clock state.
        """
        e=expm(self.on*self.d)
        f=expm(self.off*(1-self.d))
        dx0=np.linalg.solve(np.eye(5)+f@e,-f@(self.on-self.off)@self.peak)
        dx=(expm(self.on*self.t)@dx0+self.rate)*self.p.Fs
        return -self.p.Ri*dx[0],self.cmd@dx

    def pretrip_bound(self,n=16):
        """Lower bound for comparator slew on the entire [0,t_trip] interval.
        For each subinterval the change in velocity is bounded componentwise
        by (exp(abs(A)*dt)-I) abs(velocity_at_left_endpoint).
        """
        dt=self.t/n
        e=expm(self.on*dt)
        bound=abs(self.h)@(expm(abs(self.on)*dt)-np.eye(5))
        v=self.on@self.x
        minimum=float("inf")
        for i in range(n):
            minimum=min(minimum,self.ramp+self.h@v-bound@abs(v))
            v=e@v
        return minimum*self.p.Fs

    def spectrum(self,freeze=False):
        return sorted(np.linalg.eigvals(self.jac(freeze)),key=abs,reverse=True)

if __name__=="__main__":
    for p in (corner(),corner(load=5),Parts(),Parts(load=5),replace(corner(),r=1e-5,finite=1e-8,draw=True)):
        b=Buck(p)
        print(p,b.spectrum(),b.spectrum(True),b.x,b.d,b.ref)
        print('sensed, command, net kV/s',b.seen/1000,b.ea/1000,b.slope/1000)
        print(np.linalg.eigvals(b.numeric()),np.max(abs(b.numeric()-b.jac())))
