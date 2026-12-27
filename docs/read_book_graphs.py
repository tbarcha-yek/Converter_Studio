"""Read Bode point estimates from vector traces in the supplied Pocketbook (13) PDF.

Run python read_book_graphs.py "path to PDF". Requires PyMuPDF and NumPy. No converter
model or Converter Studio code is used. Indices below are manual selections in
page.get_drawings() for this particular edition. A PDF page's zero-based index
equals its printed page number. Every graph's x values are interpolated logarithmically
between major grid lines, y values linearly from a labelled pair of grid lines.
Both the hand and exact curves are sampled only where explicitly identified.
A table entry takes priority over the corresponding plot at the same frequency.
"""
import fitz, sys, hashlib
from pathlib import Path
import numpy as np
if len(sys.argv)!=2:
    raise SystemExit("Give the full path to Pocketbook (13).pdf")
source=Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest()!="6270e50076d73587c8953a40971fd99d7018ea1e2566953820e2d6161c6584b6":
    raise SystemExit("This reproducer uses the vector object order in the supplied Pocketbook (13) PDF.")
doc=fitz.open(source)
# printed page, panel, x grid lines (1 kHz, 10 kHz), y grid lines
# (0 dB,+20 dB), (0°,−90°), then (hand gain, hand phase, exact gain, exact phase).
# Fig. 18.5: omit idealized lossless dashed version. Fig. 19.4: right, damped.
# Fig. 20.3: omit grey reduced versions. Figs. 22.5, 23.3: blue 22 V full load.
# Fig. 24.4: blue and orange 22 V full load, skip green 36 V light load.
panels = [
    (337,'buck_dcm', (5,7),   (42,46), (127,131), (52,137,59,144)),
    (156,'two',      (14,18), (54,56), (128,126), (None,None,61,133)),
    (174,'clamp',    (72,74), (105,109),(241,237),(114,246,113,245)),
    (197,'push',     (12,14), (48,50), (166,164), (53,169,52,168)),
    (197,'doubler',  (73,75), (109,111),(221,219),(114,224,113,223)),
    (248,'boost',    (8,10),  (50,54), (140,138), (60,142,61,143)),
    (268,'bb',       (8,10),  (52,56), (142,140), (62,144,63,145)),
    (289,'fly_a',    (10,12), (56,60), (160,158), (66,162,67,163)),
    (289,'fly_b',    (10,12), (56,60), (160,158), (94,190,95,191)),
]
for page,key,xgrid,maggrid,phasegrid,traces in panels:
    drawings=doc[page].get_drawings()
    def axis(pair,idx):
        return [drawings[n]['rect'][idx] for n in pair]
    x1,x2=axis(xgrid,0)
    def read(row,k):
        if row is None:
            return None
        lines = drawings[row]['items']
        assert all(l[0]=='l' for l in lines)
        x,y = np.array([lines[0][1]]+[l[2] for l in lines]).T
        assert np.all(np.diff(x)>=0)
        xt=x1+np.log10(f/1000)*(x2-x1)
        assert x[0]<=xt<=x[-1]
        yt=np.interp(xt,x,y)
        ya,yb=axis(phasegrid if k%2 else maggrid,1)
        # On p.174 the phase points are actually −30° and −90°.
        if page==174 and k%2:
            return round(-30-60*(yt-ya)/(yb-ya))
        return round(-90*(yt-ya)/(yb-ya)) if k%2 else round(20*(yt-ya)/(yb-ya),1)
    print(key)
    for f in ((100,1000,10000) if page == 337 else (1000,10000,30000)):
        print(f, [v if v is None else float(v) for v in (read(row,k) for k,row in enumerate(traces))])

# Other channels use their own vertical scales. Fig. 8.1: black phase, common
# to all ramps. Fig. 8.6: lower gold line for mc = 1.5, open loop. Fig. 25.3:
# dashed light blue trace for voltage loop open. Both impedances have log y axes.
for page, channel, xgrid, ygrid, row in [
        (49,'Ti phase', (6,8), (198,194),202),
        (54,'Zo mag', (11,13), (36,34),99),
        (315,'Zin mag', (5,7), (34,40),63),
        (315,'Zin phase', (5,7), (120,118),126)]:
    drawings = doc[page].get_drawings()
    x1,x2=axis(xgrid,0)
    ya,yb=axis(ygrid,1)
    lines=drawings[row]['items']
    x,y = np.array([lines[0][1]]+[l[2] for l in lines]).T
    assert np.all(np.diff(x)>=0)
    print(page,channel)
    for f in (1000,5000,10000):
        xt=x1+np.log10(f/1000)*(x2-x1)
        assert x[0]<=xt<=x[-1]
        yt=np.interp(xt,x,y)
        val=(yt-ya)/(yb-ya)
        if channel.endswith('phase'):
            print(f,round(-90*val))
        else:
            print(f,round(10**(-val if page==54 else val),3))
