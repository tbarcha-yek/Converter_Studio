"""Voltage-loop readouts, component network and event stability tables."""
from math import tau
from ui import tk,box,txt,ft,INK,SUB,TEAL,PAPER,WASH,LINE,WARN
from results_view import row,note


def freq(x):
    if x is None:return '—'
    return f'{x/1000:.5g} kHz' if x>=1000 else f'{x:.5g} Hz'


def fmt(value,suffix='',places=2):
    return f'{value:.{places}f}'+suffix if value is not None else '—'


def heading(body,title):
    txt(body,title,15,INK,True).pack(anchor='w',pady=(8,8))


def stability(body,result):
    m=result.metrics
    stable=m['stable']
    if stable is None:
        note(body,'Cycle stability is unverified. '+(result.channels['Tv'] or 'The event solver did not resolve the orbit.'),True)
    elif m['status']=='Boundary':
        note(body,'Stability boundary. The largest multiplier magnitude is within 1e−9 of unity. '
             'A neutral mode cannot be distinguished reliably from growth or decay at this tolerance.',True)
    elif not stable:
        note(body,'Unstable. Growth from cycle to cycle is possible even at positive phase margin.',True)
    else:
        note(body,'All closed-loop cycle multipliers lie inside the unit circle. '
             'The gain margin applies to scaling the controller with its zero and pole held fixed.')
    z=m.get('dominant')
    if z is not None:
        signed=f'{z.real:+.12g}'+(f' {z.imag:+.12g}j' if z.imag else '')
        note(body,f'Dominant multiplier λ = {signed}    ·    |λ| = {abs(z):.12g}    ·    |λ| − 1 = {abs(z)-1:+.4g}')
    heading(body,'Stability limits')
    widths=[32,21,22,25]
    row(body,('Peak |λ|','Lower gain','Upper gain','Limit frequency'),widths,True,px=8)
    lower='None found¹' if m['lower']==0 else fmt(m['lower'],' ×',5)
    row(body,(fmt(m['radius'],'',7),lower,fmt(m['upper'],' ×',5),freq(m['fgm'])),widths,px=8)
    if m['lower']==0:note(body,'¹ No lower boundary found down to 0.001 times the present gain.')
    if 'se_min' in m:
        ramp=m['se_min']
        note(body,f'Predicted period-doubling boundary for the external ramp is {ramp:.6g} V/s. '
             f'The selected ramp is {result.r.values["Se"]:.6g} V/s. '
             'A negative threshold requires no added ramp for this mode.')
    heading(body,'Unity crossings')
    row(body,('Response','Direction','Frequency','Phase margin'),widths,True,px=8)
    for name in ['Tv','Tm','Analytical']:
        if name not in result.crossings:continue
        points=result.crossings[name]
        for i,(fx,pm,direction) in enumerate(points,1):
            row(body,(name+f'   #{i}',direction,freq(fx),fmt(pm,'°',3)),widths,
                stripe=i%2==0,accent=WARN if pm<0 else None,px=8)
        if not points:row(body,(name,'—','—','—'),widths)
    for line in ('Tv is the ordinary voltage return ratio. Tm is the network analyzer reading. '
                 'The folded gain T★ includes sampled aliases. In multiphase cases it describes the common mode.',
                 f'Crossings use {len(result.hz)} samples with adaptive refinement from {freq(result.hz[0])} to {freq(result.hz[-1])}, '
                 'with a root solve on each bracket. Narrow peaks can evade a finite sweep.'):
        note(body,line)
    if 'tv_half_db' in m:
        heading(body,'Gains at half the comparator clock')
        row(body,('Frequency','Tv','Tm','T★'),widths,True)
        row(body,(freq(.5*result.r.values['Fs']),*(fmt(m.get(k+'_half_db'),' dB',3)
            for k in ('tv','tm','tstar'))),widths)
    if result.reserves:
        heading(body,'Analytical gain margin through half the clock')
        for i,(fx,db) in enumerate(result.reserves,1):
            row(body,(f'Phase crossing {i}',freq(fx),fmt(db,' dB',3)),[50,25,25],stripe=i%2==0)
        note(body,'These values come from negative-real-axis crossings of the analytical Tv curve. '
             'The gain margin in the summary uses sampled switching dynamics, including aliasing.')
    if len(m['multipliers']):
        heading(body,'Closed-loop cycle multipliers')
        row(body,('Mode','Real','Imaginary','Magnitude'),widths,True,px=8)
        for i,z in enumerate(sorted(m['multipliers'],key=abs,reverse=True),1):
            row(body,(str(i),fmt(z.real,'',7),fmt(z.imag,'',7),fmt(abs(z),'',7)),widths,
                stripe=i%2==0,accent=WARN if abs(z)>=1-1e-9 else None,px=8)
    heading(body,'Calculation notes')
    for text in result.notes:note(body,text,text in result.r.alerts)


def part_label(key,num):
    units=[(1e6,'MΩ'),(1e3,'kΩ'),(1,'Ω')] if key.startswith('r') else [
        (.001,'mF'),(1e-6,'µF'),(1e-9,'nF'),(1e-12,'pF')]
    scale,unit=next(((v,u) for v,u in units if num>=v),units[-1])
    return f'{num/scale:.5g} {unit}'


def circuit(body,parts):
    c=tk.Canvas(body,height=207,bg=PAPER,width=1,bd=0,highlightthickness=0)
    c.pack(fill='x')
    def draw(event):
        c.delete('all')
        w=event.width
        def line(*coords):c.create_line(*coords,fill=INK,width=1.8,joinstyle='round')
        def text(x,y,s,hi=False):c.create_text(x,y,text=s,fill=TEAL if hi else INK,font=ft(13,hi))
        def value(x,y,k):text(x,y,k.upper()+'   '+part_label(k,parts[k]),True)
        def dot(x,y):c.create_oval(x-3,y-3,x+3,y+3,outline=INK,fill=INK)
        def cap(x,y,k):
            for i in [-4,4]:line(x+i,y-12,x+i,y+12)
            value(x,y-24,k)
        def resistor(x,y,k):
            c.create_rectangle(x-25,y-7,x+25,y+7,outline=INK,width=1.8,fill=WASH)
            value(x,y-24,k)
        a,b,m=w*.305,w*.824,w*.535
        # Series R₂ C₁ branch with C₂ across both components.
        x,y=w*.43,w*.693
        line(a,135,a,42,m-4,42)
        cap(m,42,'c2')
        line(m+4,42,b,42,b,155)
        line(a,89,x-25,89)
        resistor(x,89,'r2')
        line(x+25,89,y-4,89)
        cap(y,89,'c1')
        line(y+4,89,b,89)
        text(.055*w,135,'vₛ')
        line(.08*w,135,m,135)
        resistor(.186*w,135,'r1')
        c.create_polygon(m,114,m,196,m+82,155,outline=INK,width=1.8,fill=WASH)
        text(m+12,135,'−')
        text(m+12,175,'+')
        line(m+82,155,.91*w,155)
        text(.94*w,155,'v꜀')
        line(m,175,m-55,175)
        text(m-82,175,'Vref')
        for xy in [(a,135),(a,89),(b,89),(b,155)]:dot(*xy)
    c.bind('<Configure>',draw)


def network(body,result):
    p,c=result.params,result.parts
    heading(body,'Type II compensator    ·    Figure 10.1b')
    circuit(body,c)
    note(body,'A(s) = ωI (1 + s/ωz) / [s (1 + s/ωp)]      ·      The inverting sign is included at the feedback summing node.')
    widths=[40,30,30]
    row(body,('Parameter','Frequency','Angular rate'),widths,True)
    for key,label in [('wi','Integrator coefficient'),('fz','Zero'),('fp','High-frequency pole')]:
        rate=p[key] if key=='wi' else p[key]*tau
        row(body,(label,freq(rate/tau),f'{rate:.7g} rad/s'),widths,stripe=key=='fz')
    if p['sense']=='split':
        note(body,f'Split sensing uses (vload + sτ v₁) / (k + sτ) with k = {p["k"]:.6g} and τ = {1e6*p["tau"]:.6g} µs. '
             'The drawing shows the equivalent sensed input. Rh and Ch implement the extra path to the first bank.')
    row(body,('Component','Value','Base units'),widths,True)
    for i,k in enumerate(('r1','r2','c1','c2','ct','rh','ch')):
        if k in c:
            label='C1 + C2' if k=='ct' else k[0].upper()+k[1:]
            row(body,(label,part_label(k,c[k]),f'{c[k]:.8g} '+('F' if k[0]=='c' else 'Ω')),widths,stripe=i%2==1)
    note(body,'R1 is the input resistor to the virtual ground. Choose the DC reference and lower divider separately. '
         'The model assumes an ideal error amplifier. Enter fitted component values to check the realized response.')
