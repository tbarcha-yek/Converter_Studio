"""Run the same end-to-end worked-example checks as the Book checks window.

Usage: python verify_book.py [report.csv]. A printed mismatch is retained as
a failed comparison even where a direct call to the companion reproduces it.
"""
import os
if __name__=="__main__":
    os.environ.setdefault("OPENBLAS_NUM_THREADS","1")
from dataclasses import dataclass
from pathlib import Path
import csv
import io
import math
import sys

import numpy as np
import design
from book_cases import cases
from frequency_cases import extra_cases, frequency_targets
from analysis import analyze,pcm
from exact_check import compare_exact
from frequency import curve,feature,LABELS
from event_response import event_pole
from quantities import quantity


def catalogue():
    return cases()+extra_cases()


METRICS={'db':'Magnitude','mag':'Magnitude','phase':'Phase','real':'Real part',
         'imag':'Imaginary part','fp':'Output pole','fz':'ESR zero',
         'frz':'RHP zero','kdc':'DC estimate'}


@dataclass
class Check:
    key:str
    expected:float
    actual:float | None
    tolerance:float
    error:str=''
    nominal:float | None=None
    target:dict | None=None

    @property
    def method(self):
        if self.target:
            return LABELS[self.target['method']]
        if self.key.startswith('exact_'):return 'Exact event model'
        if self.key.endswith(('_pp','_peak','_blocking','_rms')):return 'Nominal waveform'
        if self.key in ('ff','fQf','Qf','Zpk'):return 'Filter network'
        if self.key in ('Gvc0','Gvc15k_dB'):return 'Analytical plant'
        return 'Analytical operating point'

    @property
    def passed(self):
        if self.error or self.actual is None or not math.isfinite(self.actual):return False
        if isinstance(self.expected,bool):return self.actual is self.expected
        return abs(self.actual-self.expected)<=self.tolerance+4*math.ulp(self.expected)


def frequency_check(case,r,t,cache):
    ch,m,meas,f=t['channel'],t['method'],t['metric'],t['f']
    check=Check('_'.join((ch,m,meas)),t['value'],None,t['tol'],target=t)
    try:
        if r is None:
            raise ValueError('No valid operating point.')
        if meas in ('fp','fz','frz','kdc'):
            value=event_pole(case.design,r) if m=='exact' else feature(r,meas)
        else:
            if (ch,m,f) not in cache:
                cache[ch,m,f]=curve(case.design,r,ch,m,[f])[0]
            z=cache[ch,m,f]
            if meas=='phase':
                # Express equivalent angles on the branch of the printed phase.
                value=t['value']+((np.angle(z,deg=True)-t['value']+180)%360-180)
            elif meas=='db':
                value=20*math.log10(abs(z))
            elif meas=='mag':
                value=abs(z)
            else:
                value={'real':z.real,'imag':z.imag}[meas]
        check.actual=float(value)
    except Exception as exc:
        check.error=str(exc)
    return check


def compare(case,include_frequency=True):
    targets=frequency_targets(case) if include_frequency else []
    items=[]
    try:
        result=analyze(case.design)
        data=dict(result.values)
    except Exception as exc:
        items=[Check(key,value,None,tol,str(exc)) for key,(value,tol) in case.expected.items()]
        return items+[frequency_check(case,None,t,{}) for t in targets]
    exact=None
    for key,(value,tol) in case.expected.items():
        try:
            if key.startswith('exact_'):
                if exact is None:exact=compare_exact(case.design,result)[0]
                val=exact[key[6:]]
            elif key=='Gvc15k_dB':
                z=curve(case.design,result,'Gvc','pocket',[15000])[0]
                val=20*math.log10(abs(z))
            elif key=='Gvc0':
                val=curve(case.design,result,'Gvc','pocket',[0])[0].real
            else:val=data[key]
            items.append(Check(key,value,val,tol,nominal=data.get(key[6:]) if key.startswith("exact_") else None))
        except Exception as exc:items.append(Check(key,value,None,tol,str(exc)))
    cache={}
    return items+[frequency_check(case,result,t,cache) for t in targets]


def csv_text(entries):
    out=io.StringIO()
    writer=csv.writer(out)
    writer.writerow(['Case','Chapter / printed page','Design','Metric','Quantity','Unit','Book','Studio',
                     'Studio minus book','Absolute tolerance','Result','Calculation','Nominal counterpart for exact rows',
                     'Assumptions','Error','Section','Reference type','Channel','Frequency (Hz)','Topology'])
    for case,checks in entries:
        for check in checks:
            t=check.target
            if t:
                name,unit,scale=METRICS[t['metric']],t['unit'],1.
            else:
                name,unit,scale=quantity(check.key,case.design)
            x,y=check.expected,check.actual
            boolean=isinstance(x,bool)
            fmt=lambda v: '' if v is None else v if boolean else format(float(v)*scale,'.13g')
            freq=t['f'] if t and t['metric'] not in ('fp','fz','frz','kdc') else ''
            writer.writerow([case.key,t['reference'] if t else case.reference,case.design['title'],
                check.key,name,unit,fmt(x),fmt(y),'' if boolean or y is None else fmt(y-x),
                'exact' if boolean else fmt(check.tolerance),'PASS' if check.passed else 'FAIL',
                check.method,fmt(check.nominal),' '.join(x for x in (case.note,t['note'] if t else '') if x),
                check.error,'Frequency' if t else 'Baseline',t['origin'] if t else 'Printed / defined',
                t['channel'] if t else '',freq,design.NAMES[case.design['top']]])
    return '\ufeff'+out.getvalue()


def main():
    entries=[]
    for c in catalogue():
        checks=compare(c)
        entries.append((c,checks))
        print(f"{c.key:20s} {sum(x.passed for x in checks):2d}/{len(checks):2d}  {c.reference}")
        for x in checks:
            if not x.passed:print('   FAIL',x)
    all_checks=[x for c,results in entries for x in results]
    passed=sum(x.passed for x in all_checks)
    for category in ('Baseline','Printed','Graph'):
        sub=[x for x in all_checks if (x.target['origin'] if x.target else 'Baseline')==category]
        print(f'{category:15s} {sum(x.passed for x in sub)}/{len(sub)}')
    print(f'{passed}/{len(all_checks)} checks across {len(entries)} published operating conditions')
    if len(sys.argv)>1:design.save_file(Path(sys.argv[1]),csv_text(entries))
    return int(passed!=len(all_checks))


if __name__=='__main__':raise SystemExit(main())
