"""Reconstruct the inspector's power port on the pocketbook example designs.

Check the local voltage coefficient independently from the switch intervals.
For analytical stages, close the displayed port through the actual passive
network and compare control, line and injection responses with the companion.
For event-only DCM, verify the interval gate and idle fraction alone.
"""
import csv
import io
import sys
from pathlib import Path

import numpy as np
import pcm_models as pcm
import design
from analysis import analyze
from block_models import block_page
from control_diagram import Graph
from symbolic import compute, tree, transfer, Transfer
from verify_book import catalogue

HEADER=['Case','Topology','Variant','Mode','Book reference','Model','Return factor',
        'Voltage path','Max complex error','Frequencies','Check','Result']


def feedback_check(g,page):
    """Unit change at the local bank. Hold the duty and the other ports fixed."""
    m=g.r.model
    direct=g.d['top'] in ('buck','forward','push','bridge')
    if not m.ccm:
        assert g.opposition.gain is None and 0 < m.Ds < 1-m.D
        gates=dict(page.sections[0].equations)['q(t)']
        for a,b,want in ((1,0,int(direct)),(0,1,1),(0,0,0)):
            got=compute(tree(gates.replace('a(t)','a').replace('b(t)','b')),dict(a=a,b=b))
            assert got==want
        return 'gated'
    # Per-phase bank voltage acts in both intervals of a direct stage.
    # In an indirect stage it acts only while the rectifier delivers energy.
    duty=m.De if isinstance(m,pcm.Flyback) else m.D
    expected=-duty*int(direct)-(1-duty)
    lhs,expr=page.sections[0].equations[0]
    assert lhs=='vrHat/'+('v1Hat' if 'lf' in g.d['parts'] else 'voHat')
    k=compute(tree(expr),dict(D=m.D,De=duty))
    net=dict(page.sections[1].equations)['vnetHat']
    np.testing.assert_allclose([compute(tree(net),dict(vxHat=0,vrHat=k)),
                                -g.opposition.gain],expected,rtol=1e-12)
    return f'{-k:.10g}'


def _inspect(t, pages, s):
    """Evaluate the printed expressions, using unrounded SI parameters."""
    for page in pages:
        for part in page.sections:
            if part.title=='Definitions':
                for name,expr in part.equations:
                    if '(' not in name and t.formulas.get(name)!=expr:
                        t.put(name,expr)
    return t.resolve().evaluate(s)


def responses(g, method, s):
    d,r=g.d,g.r
    power=block_page(g,'power',method)
    out=block_page(g,'output',method)
    pages=[power,out]
    post='lf' in d['parts']
    if post:
        pages.append(block_page(g,'post',method))
    # Read the stage and network as two distinct blocks. The power block
    # provides an outward Norton current, including its signed return term.
    port=next(x for x in power.sections if x.title.startswith('Equivalent port'))
    rhs=dict(port.equations)['ioutHat']
    node='v1Hat' if post else 'voHat'
    # Evaluate short-circuit transconductances and the driving-point admittance.
    def coeff(**stimulus):
        t=Transfer('Itest',method,'load')
        t.const(**{**params,'vcHat':0.,'vgHat':0.,node:0.,**stimulus})
        t.put('Itest',rhs)
        return _inspect(t,[power],s)
    params={}
    for ch in ('Gvc','Gvg','Zo'):
        params.update(transfer(d,r,ch,method).params)
    gc,gg,ys=coeff(vcHat=1.),coeff(vgHat=1.),-coeff(**{node:1.})
    def network(expr):
        t=Transfer('outputLaw',method,'load')
        t.const(**params)
        t.put('outputLaw',expr)
        return _inspect(t,pages[1:],s)
    z=network(out.sections[0].equations[0][1])
    # Close with the return current. For the load injection, keep the
    # test current at the far bank and use its own Thevenin impedance.
    z1=z/(1+z*ys)
    if post:
        h=network(pages[2].sections[0].equations[0][1])
        return gc*z1*h,gg*z1*h,z1*h*h+network('Zf')*h
    return gc*z1,gg*z1,z1


def verify(case,points=61):
    d=case.design
    r=analyze(d)
    m=r.model
    g=Graph(d,r,None)
    variant=design.descriptor(d)
    base=[case.key,design.NAMES[d['top']],variant,r.mode,g.opposition.reference]
    gate=feedback_check(g,block_page(g,'opposition'))
    if not m.ccm and isinstance(m,pcm.Boost):
        yield base+['Event',g.opposition.formula,gate,'',0,'Rise, fall and idle gate only','PASS']
        return
    s=2j*np.pi*m.Fs*np.geomspace(1.e-5,.47,points)
    models=['pocket']
    if m.ccm and isinstance(m,(pcm.Buck,pcm.Forward)):
        models.append('refined')
    for model in models:
        actual=responses(g,model,s)
        expected=getattr(pcm,model)(m,s)
        err=max(np.max(abs(x-y)) for x,y in zip(actual,expected))
        ok=all(np.allclose(x,y,atol=1.e-10,rtol=1.e-8) for x,y in zip(actual,expected))
        yield base+[model,g.opposition.formula,gate,err,points,
                    'Voltage path and reconstructed Gvc, Gvg, Zo','PASS' if ok else 'FAIL']


def main():
    rows=[]
    for case in catalogue():
        try:
            rows.extend(verify(case))
        except Exception as exc:
            rows.append([case.key]+['']*9+[f'{type(exc).__name__} {exc}','FAIL'])
    fails=[r for r in rows if r[-1]=='FAIL']
    for bad in fails:
        print(bad)
    print(f'{len(rows)-len(fails)}/{len(rows)} diagram checks across {len(catalogue())} designs.')
    if len(sys.argv)>1:
        dest=io.StringIO()
        csv.writer(dest).writerows([HEADER]+rows)
        design.save_file(Path(sys.argv[1]),'\ufeff'+dest.getvalue())
    return int(bool(fails))


if __name__=='__main__':
    raise SystemExit(main())
