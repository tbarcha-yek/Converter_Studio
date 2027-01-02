"""Revise original Rev 18 vector architecture PDF, preserving its topology and fonts.
Run after regenerating Rail_summary.csv, System_power.csv and Clock_sync.csv.
Requires PyMuPDF 1.26.6 and an unmodified revision 18 PDF as the first argument.
"""
import csv,sys
from pathlib import Path
import fitz
here=Path(__file__).resolve().parent
out=here.parent/'VPX_Power_Architecture_v22.pdf'
src=Path(sys.argv[1]) if len(sys.argv)>1 else here/'Architecture_source_v18.pdf'
def read(p):
    with p.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
power={row['Case']:{k:float(v) for k,v in row.items() if k!='Case'} for row in read(here.parent/'System_power.csv')}
rails={row['Rail']:row for row in read(here.parent/'Rail_summary.csv')}
clock=read(here/'Clock_sync.csv')
nom,hot=power['nominal'],power['hot']
doc=fitz.open(src)
p=doc[0]
assert len(doc)==1 and p.rect.width==3082.5 and p.rect.height==2137.5
spans={(i,j):l['spans'][0] for i,b in enumerate(p.get_text('dict',flags=0)['blocks']) for j,l in enumerate(b['lines'])}
assert spans[173,0]['text'].find('Rev 18')>0
fonts={'NimbusSans-Regular':34,'NimbusSans-Bold':39,'DejaVuSansMono':49}
buffers={name:doc.extract_font(xref)[-1] for name,xref in fonts.items()}
fontobj={name:fitz.Font(fontbuffer=raw) for name,raw in buffers.items()}
edits=[]
removed=set()
def place(i,s,xc=None,y=None,sz=None,width=None,align='c',retain=False,color=None):
    key=i if isinstance(i,tuple) else (i,0)
    span=spans[key]
    box=fitz.Rect(span['bbox'])
    if not retain:
        assert key not in removed
        removed.add(key)
        p.add_redact_annot(fitz.Rect(box.x0+.2,box.y0+2,box.x1-.2,box.y1-2),fill=False,cross_out=False)
    xc=xc if xc is not None else ((box.x0+box.x1)/2 if align=='c' else box.x0 if align=='l' else box.x1)
    y=y if y is not None else span['origin'][1]
    font=span['font']
    fo=fontobj[font]
    assert all(fo.has_glyph(ord(a)) for a in s),s
    size=sz or span['size']
    length=fo.text_length(s,fontsize=size)
    if width and length>width:
        size=size*width/length
        length=width
    assert size>=13,(size,s)
    left=xc-({'c':.5,'l':0,'r':1}[align])*length
    assert left>=0 and left+length<=p.rect.width
    color=span['color'] if color is None else color
    edits.append((left,y,s,font,size,fitz.sRGB_to_pdf(color)))
def add(i,s,**kw):place(i,s,retain=True,**kw)
place(173,'Power, bias, enable, clock and current telemetry interfaces   ·   Rev 22   ·   Area study   ·   80 °C thermal screen   ·   Engineering candidate',align='l',width=1250)
place(158,'Load step on final rails')
place((158,1),'20 A core   ·   50% elsewhere',width=300)
place(159,'Transient limit on final rails (pk-pk)')
add(157,'Load-step edge time',xc=1840,width=322)
add((157,1),'0.4 µs core   ·   2 µs other rails',xc=1840,width=333)
add(157,'External enable order',xc=1437,width=401)
add((157,1),'6 V first   ·   One rail at a time',xc=1437,width=401)
for idx,key,case,prefix in [(176,'Backplane',nom,'Nominal'),(177,'Backplane',hot,'High loss'),(174,'Full',hot,'Full allocation')]:
    place(idx,f"{prefix}   {case[key+'_W']:.2f} W   /   {case[key+'_A']:.2f} A",xc=202.5,width=291)
place(175,f"Rail capacity   {hot['Final_W']:.1f} W",xc=202.5)
place(179,'Ripple ≤120 mVpp   ·   Load-step limit waived',xc=930,sz=15.75,width=342)
for rail,key in [('1V2',134),('2V5',137),('3V3',140),('0V8',146),('0V9',(147,2)),('1V0',149),('1V8',152)]:
    row=rails[rail]
    rr,step,slew,dv=[float(row[k]) for k in ['ripple_max','step_A','slew_A_us','step_max']]
    assert abs(step/slew-float(row['edge_us']))<1e-5
    place(key,f'Ripple ≤{rr:g} mVpp · {step:g} A at {slew:g} A/µs · ΔV ≤{dv:g} mVpp',width=352)
place(84,'EN_1V0',xc=1657.5)
place(81,'EN1+4',align='l',sz=14.5)
add(84,'EN_0V9',xc=1657.5,y=609.0)
add(81,'EN2+3',xc=1776,y=625.5,align='l',sz=14.5)
place(91,'U2   ·   TPS7H4104-SP')
place(102,'U1   ·   TPS7H4104-SP')
for i,source,rx in [(1,12,55),(3,18,42),(6,190,193),(7,191,194)]:
    freq=f"1 MHz · {clock[i]['Sync_deg']}°"
    place(source,freq)
    place(rx,clock[i]['Net']+' · '+freq,align='l')
for row in clock:assert float(row['Sync_kHz'])==1000
place(130,'Stage 1 clock fanout')
place(162,'Stage 2 clock fanout')
add(6,'Four local 5 V receivers',xc=930,y=712.5,width=310)
add(6,'Two local 5 V receivers   ·   TI direct',xc=930,y=1027.5,width=310)
add(6,'90° apart at 500 kHz',xc=2017.5,y=314.75,width=212,color=0x6c2ce6)
add(6,'Clock phase is local to each 1 MHz fanout. Renesas PWM runs at 500 kHz per phase and TI PWM at 250 kHz. Check propagation delay on the assembled board.',xc=1655,y=2045.25,width=1660)
place(183,f"6 V demand including bias and clocks is {nom['Bus_W']:.2f} W nominal and {hot['Bus_W']:.2f} W at high loss. Available power is 99 W at 6 V and 94.05 W at 5.7 V. Low-line reserve is {hot['Reserve_low_W']:.2f} W before unmodeled losses.",align='l',width=1570)
place(184,'The 12 V estimates use bus converter losses at 16.5 A. Full allocation includes 99 W on the bus plus direct loads at high loss. The 1.2 V rail reserves 3 A for the deferred DDR termination stage.',align='l',width=1570)
place(185,'SS is nominal ramp time. Start both 0.8 V controllers together with separate SS capacitors. Sum their current telemetry after calibration. Qualify each output before the next enable.',align='r',width=1360)
place(186,'Each TI EN_SEQ pin has a separate 470 nF capacitor to GND. Allow both to settle after bus startup, about 75.7 ms nominal. Check actual timing before enabling TI outputs.',align='r',width=1360)
p.apply_redactions(images=0,graphics=0,text=0)
# Copy the original enable arrow geometry to the second independent U2 pair.
grey=fitz.sRGB_to_pdf(0x63748a)
p.draw_line((1552.5,620.25),(1762.5,620.25),color=grey,width=1.725)
p.draw_polyline([(1753.875,615.938),(1762.5,620.25),(1753.875,624.562)],color=None,fill=grey,closePath=True)
for name,raw in buffers.items():p.insert_font(fontname='rev'+str(fonts[name]),fontbuffer=raw)
for x,y,s,font,size,color in edits:
    p.insert_text((x,y),s,fontname='rev'+str(fonts[font]),fontsize=size,color=color)
doc.set_metadata(dict(title='VPX power conversion and distribution | Rev 22',subject='Area study, two-stage clocks, stepped loads and external enable interfaces',author='Converter Studio'))
doc.save(out,garbage=4,deflate=True,clean=True)
with fitz.open(out) as result:
    t=result[0].get_text()
    for old in ('Rev 18','EN_0V9_1V0','8.25 A','213.84 W','90.49 W','205.33 W','190.02 W','1 MHz · 45°','1 MHz · 270°'):assert old not in t,old
    for new in ('Rev 22','EN_0V9','EN_1V0','50 A/µs','Load-step limit waived'):assert new in t,new
    for row in clock:assert row['Net']+' · 1 MHz · '+row['Sync_deg']+'°' in t,row['Net']
    for key,span in spans.items():
        if key not in removed:assert span['text'] in t,key
    for x,y,s,*_ in edits:assert s in t,s
    assert not result[0].get_images()
    print(len(edits),'text insertions checked.',len(result[0].get_drawings()),'vector shapes.')
