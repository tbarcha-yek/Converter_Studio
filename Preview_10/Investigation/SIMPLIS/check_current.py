"""Estimate alternating-mode growth for the supplied 180 kHz transient only.
Input is an unsmoothed two-column SIMPLIS export of time and I(L_IL0).
No dependencies outside Python 3.10+. Does not run a simulator.
"""
from pathlib import Path
import argparse, bisect, csv, io, math, re, statistics

T = 1/180000
SCALE = {'s':1.,'ms':1e-3,'us':1e-6,'ns':1e-9,'A':1.,'mA':1e-3}
def read_current(path, unit_t, unit_i):
    raw = path.read_bytes()
    enc = 'utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig'
    content = raw.decode(enc)
    times, amps = [], []
    header = False
    for n,line in enumerate(io.StringIO(content),start=1):
        line=line.strip()
        if not line or line.startswith(('#','*')): continue
        values = next(csv.reader([line], delimiter=next((k for k in (',','\t',';') if k in line),','))) if re.search('[,;\t]',line) else line.split()
        if len(values)!=2:
            raise ValueError(f'Row {n} must have exactly two columns. Use decimal points and numeric values.')
        try:
            t,a=map(float,values)
        except ValueError:
            if not times and not header and all(re.search('[a-zA-Z]',v) for v in values):
                header=True
                continue
            raise ValueError(f'Non-numeric data on row {n}. Export plain decimal or scientific notation.') from None
        t*=SCALE[unit_t]; a*=SCALE[unit_i]
        if not math.isfinite(t) or not math.isfinite(a): raise ValueError(f'Nonfinite input on row {n}.')
        if times and t<times[-1]: raise ValueError(f'Time decreased on row {n}. Export one transient alone.')
        if times and t==times[-1]:
            amps[-1]=a
        else:
            times.append(t);amps.append(a)
    if not times or times[0]>T*.01 or times[-1]<449.9*T or times[-1]>451*T:
        raise ValueError('Supply the full record from 0 to 2.5 ms. Check --time-unit.')
    if max(b-a for a,b in zip(times,times[1:]))>T/32:
        raise ValueError('Record too sparse. Export the full series without decimation, at least 32 samples per period.')
    def point(t):
        idx=bisect.bisect_left(times,t)
        l,r=times[idx-1],times[idx]
        return amps[idx-1]+(amps[idx]-amps[idx-1])*(t-l)/(r-l)
    return [point((k+.1)*T) for k in range(450)]

def estimate(a):
    if len(a)!=450: raise ValueError('Expected 450 cycle samples.')
    ds=[a[k+1]-a[k] for k in range(12,60)]
    turns=sum(x*y<0 for x,y in zip(ds,ds[1:]))/(len(ds)-1)
    late=[abs(z-y) for z,y in zip(a[-9:-1],a[-8:])]
    result={'turns':turns,'late':statistics.median(late),'fit':None}
    if turns<.95 or min(map(abs,ds))<=1e-10:
        return result
    ys=list(map(lambda x:math.log(abs(x)),ds))
    ybar=statistics.mean(ys)
    xs=[i-(len(ys)-1)/2 for i in range(len(ys))]
    slope=sum(x*(y-ybar) for x,y in zip(xs,ys))/sum(x*x for x in xs)
    total=sum((y-ybar)**2 for y in ys)
    r2=1-sum((y-ybar-x*slope)**2 for x,y in zip(xs,ys))/total if total>1e-15 else 0.
    result['r2']=r2
    if r2>=.95:
        result['fit']=-math.exp(slope)
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('csv',type=Path)
    p.add_argument('--time-unit',choices=('s','ms','us','ns'),default='s')
    p.add_argument('--current-unit',choices=('A','mA'),default='A')
    args=p.parse_args()
    try:
        a=read_current(args.csv,args.time_unit,args.current_unit)
        q=estimate(a)
    except (ValueError,UnicodeError,csv.Error,OSError) as err:
        p.error(str(err))
    print('180 kHz. Current sampled at +0.1 T. Rising clock at time zero.')
    print(f"Early adjacent differences with alternating sign   {q['turns']*100:.2f}%")
    print(f"Median absolute cycle difference in last 9 cycles   {q['late']:.6g} A")
    if q['fit'] is None:
        print('No reliable single alternating exponential on cycles 12-60.')
        print('Check the late waveform. A fast-decaying control can reach the noise floor early.')
    else:
        state='grows' if q['fit']<-1 else 'decays'
        print(f"Estimated alternating multiplier   {q['fit']:.6f}   log fit R^2   {q['r2']:.6f}")
        print(f"Early alternating component {state}. Compare with the paired control and inspect late gate widths.")
    print('This diagnostic checks one mode. It cannot certify overall stability.')

if __name__=='__main__':main()
