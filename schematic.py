"""Compose the source, power stage and editable networks into one drawing."""
from design import ISOLATED, DIRECT, bank, compatible_adds
from drawing import Diagram
from stages import draw_stage

def num(x): return f'{x:.5g}'

def value(c):
    prefix=str(c['qty'])+'×' if c['qty']>1 else ''
    return prefix+num(c['uf'])+' µF'

def render(d):
    g=Diagram()
    p=d['parts']
    allowed=compatible_adds(d)
    def add(k,x,y):
        if k in allowed: g.add(k,x,y)
    def branch(x,k,cap,ref,series,rd=''):
        g.dot(x,100)
        g.dot(x,340)
        c=270 if series else 220
        if series:
            g.wire(x,100,x,140)
            g.symbol('R',k,x,170,90)
            g.label(k,x+23,160,'Rd' if rd else 'ESR',rd if rd else num(p[k]['esr'])+' mΩ','w')
            g.wire(x,200,x,c-30)
        else: g.wire(x,100,x,c-30)
        g.symbol('C',k,x,c,90)
        g.label(k,x+23,c-10,ref,cap,'w')
        g.wire(x,c+30,x,340)
    def rcd(x,key):
        branch(x,key,num(p[key]['uf'])+' µF','Cd',True,num(p[key]['ohm'])+' Ω')
    def capacitor(x,key):
        name='Cf'+key[2:] if key.startswith('cf') else key.capitalize()
        branch(x,key,value(p[key]),name,p[key]['esr']>0)
    def join(a,b):
        g.wire(a,100,b,100)
        g.wire(a,340,b,340)
    src=91
    g.wire(src,100,src,190)
    g.symbol('V','vg',src,220,90)
    g.wire(src,250,src,340)
    g.label('vg',src-31,210,'Vg',num(p['vg']['v'])+' V','e')
    g.ground(src,340)
    if 'lg' in p:
        x=src+75
        g.wire(src,100,x-30,100)
        g.symbol('L','lg',x,100)
        g.label('lg',x,51,'Lg',num(p['lg']['uh'])+' µH')
        a=x+81
        capacitor(a,'cg')
        if 'input_rc' in p:rcd(a+143,'input_rc')
        start=a+(280 if 'input_rc' in p else 144)
        g.wire(x+30,100,start,100)
        g.wire(src,340,start,340)
        add('input_rc',a+56,314)
    else:
        start=src+69
        join(src,start)
        add('input',src+35,100)
    out,top,ret=draw_stage(g,d,start)
    if (top,ret)!=(100,340):raise ValueError('Incompatible rail height')
    def output(start,second):
        x=start+(95 if not second and d['top']=='fly' else 72)
        for i,k in enumerate(bank(d,second)):
            if i:x+=145
            capacitor(x,k)
        add('bank2' if second else 'bank',x+50,314)
        key='rc2' if second else 'rc1'
        if key in p:
            x+=145
            rcd(x,key)
        else:add(key,x+113,220)
        return x
    end=output(out,False)
    if d['top'] in ISOLATED:
        # Separate secondary reference, distinct from the input return.
        ref=out+34
        g.dot(ref,340)
        g.wire(ref,340,ref,354,ref-10,354,ref,365,ref+10,354,ref,354)
    if 'lf' in p:
        xl=end+146
        g.wire(out,100,xl-30,100)
        g.symbol('L','lf',xl,100)
        g.label('lf',xl,133,'Lf',num(p['lf']['uh'])+' µH')
        if 'parallel' in p:
            for sign in (-1,1):
                a=xl+sign*60
                g.dot(a,100)
                g.wire(a,100,a,39,xl+sign*30,39)
            g.symbol('R','parallel',xl,39)
            g.label('parallel',xl,10,'Rp  '+num(p['parallel']['ohm'])+' Ω')
        else:add('parallel',xl,49)
        g.wire(out,340,xl+30,340)
        out=xl+30
        end=output(out,True)
    else:add('post',end+76,100)
    xx=end+175
    join(out,xx)
    load=p['load']
    g.wire(xx,100,xx,190)
    g.wire(xx,250,xx,340)
    if load['type']=='Resistive':
        g.symbol('R','load',xx,220,90)
    else:
        g.circle(xx,220,25,'load')
        g.wire(xx,190,xx,195,part='load')
        g.wire(xx,245,xx,250,part='load')
        if load['type']=='Constant power':
            g.text(xx,220,'P',18,part='load',bold=True)
        else:
            g.wire(xx,207,xx,232,part='load')
            sgn=-1 if d['top']=='bb' else 1
            g.wire(xx-6,220+5*sgn,xx,220+12*sgn,xx+6,220+5*sgn,part='load')
        g.hit('load',xx-28,190,xx+28,250)
    disp=num(load['watts'])+' W' if load['type']=='Constant power' else num(load['io'])+' A'
    g.label('load',xx+26,210,'Load',disp,'w')
    g.label('load',xx,51,'Vo',('−' if d['top']=='bb' else '')+num(load['vo'])+' V')
    return g

