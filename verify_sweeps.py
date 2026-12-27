"""Compare complex responses with direct calls to the supplied companion.

Run python verify_sweeps.py [report.csv]. These are software consistency checks.
Only verify_book.py uses printed and graph-derived targets from the book.
"""
import os
if __name__=='__main__':
    os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
from pathlib import Path
import sys
import math
import csv
import io
import numpy as np

import analysis
import design
from frequency import methods,channels,curve,LABELS
from symbolic import compute,tree,transfer
from verify_book import catalogue
import pcm_models as pcm


def display_values(t,hz):
    """Independently evaluate the factored first line shown above the definitions."""
    s=2j*np.pi*hz
    values={**t.params,'s':np.where(s==0,1e-9j,s) if t.clamp else s}
    for key in t.order:
        if key==t.channel:
            break
        values[key]=compute(tree(t.formulas[key]),values)
    return compute(tree(t.principal()),values)


def reference(d,r,at,ch,method,hz,cache):
    m=r.model
    s=2j*np.pi*hz
    src=analysis.source(d)
    if ch in ('Hs','Zs'):
        return (src.H if ch=='Hs' else src.Zs)(s)
    if ch=='Ti':
        z=m.Znet(s)[0]
        return (m.L*m.He(s)/m.Ts-z/2)/(m.mcDp*(s*m.L+z))
    if ch=='Zin' and method!='exact':
        # Eq. 25.2. Recover inductor current from the companion's Gvg
        # and driving-point impedance, independently of the symbolic graph.
        line=getattr(pcm,method)(m,s,'first')[1]
        z=m.Znet(s)[0]
        n=d['phases']
        if isinstance(m,pcm.Forward):
            # Unity-ratio lossy hand model uses the network of one phase.
            z=z/n
            vap=m.Von+m.Voff
            re=m.RL+m.D*m.Ron+(1-m.D)*m.rF2
        else:
            vap,re=m.Vg,0.
        il=r.values['Io']
        y=-m.D*il/vap+(m.D+il/vap*(z+(s*m.L+re)/n))*line/z
        if src:
            series,shunt=src._ladder(s)
            return series+1/(shunt+y)
        return 1/y
    if method!='exact':
        values=getattr(pcm,method)(m,s,at)
        return values[('Gvc','Gvg','Zo').index(ch)]
    if 'orbit' not in cache:
        stage=analysis._base(d,d['parts']['vg']['v'],[])[0] if src else m
        cache['orbit']=pcm.Exact(stage,src=src)
    e=cache['orbit']
    if ch=='Zin':
        return e.Zin(s,closed=False)
    if isinstance(e,pcm.Circuit):
        if at=='first':
            raise ValueError('First-bank reference needs a model with a selectable output.')
        return getattr(e,ch)(s)
    return getattr(e,ch)(s,at=at)


def rows(cases,points=121,with_events=True):
    for case in cases:
        d=case.design
        r=analysis.analyze(d)
        # Include DC, a logarithmic sweep through Fs/2, and selected values
        # beyond the first band. Avoid sampling singularities at exact harmonics.
        hz=np.r_[0.,r.model.Fs*np.geomspace(1e-6,.499,points),r.model.Fs*np.array([.531,.81,1.133,1.506])]
        cache={}
        for ch in channels(d,r):
            for at in (('load','first') if 'lf' in d['parts'] and ch in ('Gvc','Gvg','Zo') else ('load',)):
                for method in methods(d,r,ch,at):
                    if method=='exact' and not with_events:
                        continue
                    result=[case.key,design.NAMES[d['top']],ch,LABELS[method],
                            at if ch not in ('Zin','Hs','Zs') else 'source',len(hz)]
                    try:
                        actual=curve(d,r,ch,method,hz,at)
                        book=reference(d,r,at,ch,method,hz,cache)
                        delta=abs(actual-book)
                        if method!='exact':
                            shown=display_values(transfer(d,r,ch,method,at),hz)
                            delta=np.maximum(delta,abs(shown-book))
                        scaled=delta/np.maximum(abs(book),1e-12)
                        j=int(np.argmax(scaled))
                        ok=np.all(np.isfinite(scaled)) and np.all(delta<=1e-11+1e-8*abs(book))
                        yield result+[np.max(delta),scaled[j],hz[j],'PASS' if ok else 'FAIL','']
                    except Exception as exc:
                        yield result+['','','','FAIL',str(exc)]


def main():
    f=io.StringIO()
    wr=csv.writer(f)
    wr.writerow(['Case','Topology','Channel','Method','Measurement','Points',
                 'Max abs complex error','Max relative error (floor 1e-12)','Hz at max relative error','Result','Error'])
    tests=list(rows(catalogue()))
    failed=[x for x in tests if x[-2]!='PASS']
    wr.writerows(tests)
    for x in failed:
        print('FAIL',x)
    print(f'{len(tests)-len(failed)}/{len(tests)} curves with {sum(x[5] for x in tests)} complex samples')
    if len(sys.argv)>1:
        design.save_file(Path(sys.argv[1]),'\ufeff'+f.getvalue())
    return int(bool(failed))


if __name__=='__main__':
    raise SystemExit(main())
