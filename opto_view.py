"""Output-fed TL431 and optocoupler, Chapter 28 of the pocketbook."""
from math import tau

from loop_details import freq, heading, part_label
from results_view import note, row
from ui import tk, ft, INK, PAPER, WASH, SUB, TEAL, WARN


FAST='#ad4b16'
SLOW='#1b658c'


def _circuit(body,t):
    """Figure 28.5 for R2=0, C2=0. The two grounds remain isolated."""
    canvas=tk.Canvas(body,width=1,height=350,bg=PAPER,bd=0,highlightthickness=0)
    canvas.pack(fill='x')

    def draw(event):
        c=canvas
        c.delete('all')
        w=event.width
        if w<200:return
        def line(*coords,col=INK,**options):
            c.create_line(*coords,fill=col,width=1.8,joinstyle='round',**options)
        def text(x,y,label,col=INK,bold=False,anchor='center',size=12):
            c.create_text(x,y,text=label,fill=col,font=ft(size,bold),anchor=anchor)
        def dot(x,y,col=INK):
            c.create_oval(x-3,y-3,x+3,y+3,fill=col,outline=col)
        def ground(x,y):
            line(x,y,x,y+9)
            for i,width in enumerate((12,8,4)):
                line(x-width,y+9+4*i,x+width,y+9+4*i)
        def resistor(x,y,top,bottom,name,col=INK,side=1):
            line(x,top,x,y-16,col=col)
            c.create_rectangle(x-6,y-16,x+6,y+16,outline=col,width=1.8,fill=WASH)
            line(x,y+16,x,bottom,col=col)
            text(x+13*side,y,name,col,True,'w' if side>0 else 'e')
        def arrow(*xy,col=INK):
            line(*xy,col=col,arrow='last',arrowshape=(8,9,4))
        barrier=.44*w
        c.create_rectangle(0,0,w,32,fill='#e8f1f4',outline='')
        c.create_line(barrier,32,barrier,337,dash=(5,4),width=1.4,fill='#91a6b0')
        text(15,16,'Primary',INK,True,'w',13)
        text(barrier,16,'Optical barrier',SUB,True)
        text(w-15,16,'Secondary',INK,True,'e',13)

        # Pull-up, optotransistor, control offset, and current comparator.
        pu=.30*w
        tx=barrier-.086*w
        text(pu,51,f'Vdd   {t.Vdd:g} V',TEAL,True)
        resistor(pu,89,61,128,'Rpu',side=-1)
        line(pu,128,tx,128,tx,148)
        dot(pu,128)
        text(pu+8,113,'Vpin',TEAL,True,'w')
        line(tx,148,tx+17,159)
        line(tx+17,147,tx+17,188)
        arrow(tx+17,176,tx,187)
        line(tx,187,tx,318)
        ground(tx,318)
        text(tx-12,166,'IC',SUB,True,'e')
        text((tx+barrier)/2,224,'CTR',TEAL,True)
        ratio=f'{t.CTR:.3g}'
        if len(ratio)<=5:text((tx+barrier)/2,242,ratio,TEAL,True)
        left,right=.083*w,.25*w
        arrow(pu,128,right,128)
        c.create_rectangle(left,104,right,152,outline=INK,width=1.6,fill=WASH)
        mid=(left+right)/2
        text(mid,117,'Vpin − Voff')
        line(mid-36,128,mid+36,128)
        text(mid,140,'kd')
        comp=.132*w
        line(left,128,.033*w,128,.033*w,206,comp,206)
        text(.033*w+8,178,'Vc',TEAL,True,'w')
        c.create_polygon(comp,185,comp,253,comp+57,219,outline=INK,fill=WASH,width=1.7)
        text(comp+12,206,'−',INK,True)
        text(comp+12,232,'+',INK,True)
        arrow(comp+57,219,comp+86,219)
        text(comp+74,202,'Trip',INK,True)
        line(comp,232,.033*w,232,.033*w,265)
        text(.033*w-3,279,'Sensed current',SUB,False,'w')
        text(.033*w-3,296,'+ ramp',SUB,False,'w')

        # One output feeds the LED branch and the divider. Rb bypasses
        # only the LED. The TL431 cathode connects directly to C1.
        led,bypass,div=.533*w,.681*w,.898*w
        line(led,60,div,60,.964*w,60)
        dot(div,60)
        text(.957*w,47,f'Vo   {t.Vs:.5g} V',TEAL,True,'e')
        resistor(led,94,60,126,'RLED',FAST)
        text(bypass,78,'Fast path',FAST,True)
        arrow(bypass,90,bypass,114,col=FAST)
        line(led,126,bypass,126,col=FAST)
        resistor(bypass,166,126,206,'Rb',side=1)
        line(led,206,bypass,206)
        line(led,126,led,156,col=FAST)
        c.create_polygon(led-12,156,led+12,156,led,176,outline=FAST,fill='#fff0dd',width=1.8)
        line(led-13,176,led+13,176,col=FAST)
        text(led+18,166,'LED',FAST,True,'w')
        for y in (158,173):arrow(led-17,y,tx+25,y+3,col=FAST)
        line(led,176,led,206,col=FAST)
        dot(led,126,FAST)
        dot(led,206)
        line(led,206,led,276,col=SLOW)
        text(led-8,236,'VK',SLOW,True,'e')
        resistor(div,148,60,236,'Ru',SLOW)
        text(.821*w,98,'Slow path',SLOW,True)
        arrow(.821*w,110,.821*w,192,col=SLOW)
        cap=.686*w
        line(led,236,cap-4,236,col=SLOW)
        for dx in (-4,4):line(cap+dx,224,cap+dx,248,col=SLOW)
        text(cap+12,222,'C1',SLOW,True,'w')
        line(cap+4,236,div,236,col=SLOW)
        # TL431 symbol. REF drives the shunt, with the same DC reference
        # as the divider midpoint and a separate secondary return.
        ref=.826*w
        line(led-16,270,led-10,276,led+10,276,led+16,282,col=SLOW)
        c.create_polygon(led-11,294,led+11,294,led,276,outline=SLOW,width=1.8,fill='#e5f2f9')
        line(led,294,led,318,div,318)
        line(led+6,285,ref,285,ref,236,col=SLOW)
        text(led+22,303,'TL431',SLOW,True,'w')
        text((ref+led)/2+3,269,f'REF   {t.Vref:g} V',SLOW,True)
        resistor(div,278,236,318,'Rl',SLOW)
        for x in (led,ref,div):dot(x,236,SLOW)
        ground((led+div)/2,318)
    canvas.bind('<Configure>',draw)


def network(body,result):
    t=result.opto
    heading(body,'TL431 and optocoupler    ·    Figure 28.5')
    _circuit(body,t)
    note(body,'The output feeds the LED directly through RLED. The slower feedback path runs through Ru, '
         'the TL431 and C1. Both paths drive the same phototransistor.')
    if result.design['variant']=='clamp' and result.design['top']=='forward':
        note(body,f'TL431 bias uses the estimated active-clamp command of {t.Vc:.6g} V from the primary peak, slopes and delay.')
    if t.RLED>t.RLmax:
        note(body,'RLED exceeds the pull-down limit at this CTR. The LED cannot bring the control pin down to Voff.',True)
    if t.IK<t.Ikmin:
        note(body,f'The cathode current is below the modeled minimum of {t.Ikmin*1e3:g} mA. Check the bypass resistor Rb.',True)
    heading(body,'Operating point    ·    Equation 28.5')
    widths=[38,24,38]
    row(body,('Quantity','Value','Relation or limit'),widths,True)
    for i,(label,value,details) in enumerate((
            ('Comparator command',f'{t.Vc:.5g} V','Vc'),
            ('Controller pin',f'{t.pin:.5g} V','Voff + kd Vc'),
            ('Collector current',f'{1e3*t.IC:.5g} mA','(Vdd − Vpin) / Rpu'),
            ('LED current',f'{1e3*t.IF:.5g} mA','IC / CTR'),
            ('LED voltage',f'{t.VLED:.5g} V','VF at this current'),
            ('Dynamic LED resistance',part_label('rd',t.rd),'rd = nVT / IF'),
            ('Cathode current',f'{1e3*t.IK:.5g} mA',f'≥ {1e3*t.Ikmin:g} mA'),
            ('Cathode voltage',f'{t.Vk:.5g} V',f'≥ {t.Vkmin:g} V'),
            ('RLED limit at this CTR',part_label('rled',t.RLmax),'Full pull-down to Voff'))):
        row(body,(label,value,details),widths,stripe=i%2==1,
            accent=WARN if (i==6 and t.IK<t.Ikmin) or (i==8 and t.RLED>t.RLmax) else None)
    note(body,'The RLED limit uses the selected CTR. Check pull-down at the lowest expected CTR and stability across the full range.')
    heading(body,'Equivalent Type II    ·    Equation 28.6')
    note(body,'A(s) = kp (1 + ωz / s) / (1 + s / ωp)     ·     vc / vo = −A(s)\n'
         'kp = CTR Rpu / {kd [RLED (1 + rd / Rb) + rd]}')
    row(body,('Term','Frequency','Angular rate'),widths,True)
    for i,(label,rate) in enumerate((('ωI = kp ωz',t.kp*t.wz),('ωz = 1 / (Ru C1)',t.wz),('ωp = 1 / (τ₀ + Rpu Co)',t.wo))):
        row(body,(label,freq(rate/tau),f'{rate:.7g} rad/s'),widths,stripe=i%2==1)
    heading(body,'Circuit values')
    row(body,('Component','Setting','Role'),widths,True)
    for i,(label,value,role) in enumerate((
            ('RLED',part_label('rled',t.RLED),'LED feed'),
            ('C1',part_label('c1',t.C1),'Compensation'),
            ('Ru',part_label('ru',t.Ru),'Upper divider'),
            ('Rl',part_label('rl',t.Rl),'Lower divider'),
            ('Rb',part_label('rb',t.Rb),'LED bypass'),
            ('Rpu',part_label('rpu',t.Rpu),'Collector pull-up'),
            ('CTR',f'{t.CTR:.5g} ×','Current transfer'),
            ('kp',f'{t.kp:.6g} V/V','Midband gain'),
            ('Vref',f'{t.Vref:g} V','TL431 reference'),
            ('Vdd',f'{t.Vdd:g} V','Controller supply'),
            ('Voff',f'{t.Voff:g} V','Control offset'),
            ('kd',f'{t.kd:g} ×','Control divider'),
            ('τ₀',f'{1e6*t.tau0:g} µs','Base time constant'),
            ('Co',part_label('co',t.Co),'Effective capacitance'))):
        row(body,(label,value,role),widths,stripe=i%2==1)
    note(body,'The LED is fed from the regulated output. R2 and C2 are omitted. The model keeps CTR constant at '
         'the selected value and includes the phototransistor pole. It assumes an ideal TL431 in small signal.')
