"""Compare all 24^3 S1 and 24^2 S2 phase settings without time discretization.
Time unit = one SYNC period. In a locked system,
one SYNC period equals half the Renesas PWM period, a quarter of TI PWM.
Each high-side pulse carries the per-phase DC current. See Clock_notes.pdf.
"""
from itertools import product
from math import sqrt
from pathlib import Path
import csv

base=Path(__file__).resolve().parent
def integrate(pulses,T):
    # Moment integration, splitting wrapped intervals and combining simultaneous edges.
    events = {0.:0.,T:0.}
    def step(t,di):
        t=round(t,10)
        events[t]=events.get(t,0)+di
    for t,dt,i in pulses:
        t %= T
        step(t,i)
        if t+dt > T:
            step(T,-i)
            step(0,i)
            step(t+dt-T,-i)
        else:
            step(t+dt,-i)
    x=mean=sq=peak=time=0.
    for t in sorted(events):
        if t-time>1e-9:
            peak=max(peak,x)
            mean+=x*(t-time)/T
            sq+=x*x*(t-time)/T
        x+=events[t]
        time=t
    assert abs(x)<1e-6
    return sqrt(max(0,sq-mean**2)),peak,mean

def s1(phases,vo6=6,io6=16.5,delay=(0,)*4):
    return integrate([((p/360)+d/1000,2*v/12,i/2)
                      for p,v,i,d in zip(phases,(vo6,2.5,3.3,1.2),(io6,11,16,15),delay)],1.)
def s2(phases,v=6,d2=-120,d3=-120,fs=1e6,ab=0):
    # All relative to Renesas SYNC-I→power pulse path, in ns.
    a,b,u2,u1=phases
    pulses=[(p/360+k+(ab*fs*1e-9 if p==b else 0),2*.8/v,15) for k in (0,1,2,3) for p in (a,b)]
    for k in range(4):
        pulses.append((u1/360+k+d3*fs*1e-9,4*1.8/v,2))
        pulses.append((u2/360+k+d2*fs*1e-9,4*(1 if k%2==0 else .9)/v,1.5 if k%2==0 else 2))
    return integrate(pulses,4.)
def gap(ps):
    p=sorted(ps)
    return min(b-a for a,b in zip(p,p[1:]+[p[0]+360]))
s1init=(0,45,90,135)
s1choice=(0,300,90,285)
s2init=(0,180,90,270)
s2choice=(0,180,135,315)
volts=[5.7,6,6.3]
freq=[45.25e6/48,1e6,51.5e6/48]
delays=[-180,-120,-60,0,60]
def encode(x):return '/'.join(map(str,x))
def summary(n,angles,rs,nom):
    win=max(range(len(rs)),key=lambda i:rs[i][0])
    return [encode(angles), n, round(nom[0],7),round(nom[1],7),round(max(r[0] for r in rs),7),round(sum(r[0] for r in rs)/len(rs),7),round(max(r[1] for r in rs),7),gap(angles),len(rs),win]
def generate():
    calc1=[]
    for extra in product(range(0,360,15),repeat=3):
        p=(0,)+extra
        rs=[s1(p,v) for v in volts]
        calc1.append(summary(1,p,rs,rs[1]))
    calc2=[]
    for extra in product(range(0,360,15),repeat=2):
        p=(0,180)+extra
        rs=[s2(p,v,d2,d3,f) for v,d2,d3,f in product(volts,delays,delays,freq)]
        calc2.append(summary(2,p,rs,s2(p)))
    # Worst case, then nominal AC RMS, then shortest phase gap, then angle order.
    with open(base/'Phase_search.csv','w',newline='') as f:
        out=csv.writer(f)
        out.writerow('Angles_OUT0_to_OUT3_deg Stage Nom_AC_RMS_A Nom_peak_A Max_AC_RMS_A Mean_AC_RMS_A Max_peak_A Min_gap_deg Case_count First_max_index0'.split())
        for runs,prior,new in [(calc1,s1init,s1choice),(calc2,s2init,s2choice)]:
            ordered=sorted(runs,key=lambda r:(r[4],r[2],-r[7],tuple(map(int,r[0].split('/')))))
            print('Nominal and maximum sampled AC RMS before / after')
            print(next(r for r in runs if r[0]==encode(prior)))
            print(ordered[0])
            assert ordered[0][0]==encode(new)
            out.writerows(ordered)
    with open(base/'Phase_sensitivity.csv','w',newline='') as f:
        out=csv.writer(f)
        out.writerow('Stage Angles_deg IBC_voltage_V Sync_kHz Delays_after_common_latency_ns AC_RMS_A Peak_A DC_A'.split())
        for p in [s1init,(0,90,180,270),s1choice]:
            results=[]
            for v,delay,fr in product(volts,product([-25,0,25],repeat=4),freq):
                r=s1(p,v,delay=[d*fr/1e6 for d in delay])
                results.append(r[0])
                out.writerow([1,encode(p),v,round(fr/1000,6),encode(delay),*[round(val,7) for val in r]])
            print('S1',p,'25 ns sensitivity, max',max(results))
        for p in [s2init,s2choice]:
            results=[]
            for v,d2,d3,fr,ab in product(volts,delays,delays,freq,[-14,0,14]):
                r=s2(p,v,d2,d3,fr,ab)
                results.append(r[0])
                out.writerow([2,encode(p),v,round(fr/1000,6),encode((0,ab,d2,d3)),*[round(val,7) for val in r]])
            print('S2',p,'14 ns paired skew sensitivity, max',max(results),'zero inter-family delay case',s2(p,6,0,0))
    for p in [s1init,s1choice]:
        rms,peak,avg=s1(p)
        assert abs(avg-(16.5*6+16*3.3+15*1.2+11*2.5)/12)<1e-6
    for p in [s2init,s2choice]:
        rms,peak,avg=s2(p)
        assert abs(avg-(60*.8+8*1.8+4*.9+3*1.0)/6)<1e-6
    # A uniform phase rotation must leave all moment results unchanged.
    for func,p in [(s1,s1choice),(s2,s2choice)]:
        for rot in range(0,360,15):
            assert all(abs(x-y)<1e-6 for x,y in zip(func(p),func([(a+rot)%360 for a in p])))
if __name__=='__main__':
    generate()
