"""Small vector display list shared by the native schematic and SVG export."""
import math
from html import escape

INK = "#18364a"
MUTED = "#526c80"
TEAL = "#00796b"
LIGHT = "#e1f5ef"


class Diagram:
    def __init__(self):
        self.items = []
        self.hits = []
        self.buttons = []
        self.pos = [0,0,0,0]

    def _extend(self, coords):
        for x,y in zip(coords[::2], coords[1::2]):
            self.pos[0] = min(self.pos[0], x)
            self.pos[1] = min(self.pos[1], y)
            self.pos[2] = max(self.pos[2], x)
            self.pos[3] = max(self.pos[3], y)

    def wire(self, *xy, part=None):
        self._extend(xy)
        self.items.append(("line",part,xy,None))

    def circle(self,x,y,r,part=None,filled=False):
        self._extend((x-r,y-r,x+r,y+r))
        self.items.append(("circle",part,(x,y,r),filled))

    def dot(self,x,y,r=3.7):
        self.circle(x,y,r,filled=True)

    def text(self,x,y,string,size=15,anchor='center',part=None,muted=False,bold=False):
        string=str(string)
        w=max(12,len(string)*size*.60)
        x0=x if anchor=='w' else x-w if anchor=='e' else x-w/2
        self._extend((x0,y-size*.62,x0+w,y+size*.62))
        self.items.append(('text',part,(x,y),(string,size,anchor,muted,bold)))

    def hit(self,part,x1,y1,x2,y2):
        if part:
            self.hits.append((part,min(x1,x2),min(y1,y2),max(x1,x2),max(y1,y2)))

    def label(self,part,x,y,title,value='',anchor='center'):
        self.text(x,y,title,16,anchor,part,bold=True)
        if value!='':
            self.text(x,y+20,value,14,anchor,part,muted=True)
        w=max(len(title)*10,len(str(value))*8,24)
        a=x if anchor=='w' else x-w if anchor=='e' else x-w/2
        self.hit(part,a-4,y-11,a+w+4,y+(31 if value!='' else 11))

    def add(self,key,x,y):
        self.buttons.append((key,x,y))
        self._extend((x-18,y-18,x+18,y+18))

    def ground(self,x,y):
        self.wire(x,y,x,y+12)
        for i,r in enumerate((14,9,4)):
            v=y+12+5*i
            self.wire(x-r,v,x+r,v)

    def arc(self,x1,y1,x2,y2,start,extent,part=None):
        pts=[]
        for j in range(25):
            a=math.radians(start+extent*j/24)
            pts.extend(((x1+x2)/2+(x2-x1)/2*math.cos(a),(y1+y2)/2-(y2-y1)/2*math.sin(a)))
        self.wire(*pts,part=part)

    def jump(self,x,y,vertical=True):
        self.arc(x-6,y-6,x+6,y+6,90 if vertical else 180,-180)

    def symbol(self,kind,part,x,y,angle=0):
        """Local axis left to right with terminals at +/-30. Angles clockwise."""
        r=math.radians(angle)
        co,si=round(math.cos(r),8),round(math.sin(r),8)
        def xy(a,b):
            return x+co*a-si*b, y+si*a+co*b
        def line(*args):
            self.wire(*(c for a,b in zip(args[::2],args[1::2]) for c in xy(a,b)),part=part)
        def dot(a,b):
            self.circle(*xy(a,b),3,part,True)
        def lead(w):
            line(-30,0,-w,0)
            line(w,0,30,0)
        if kind in ('L','coil'):
            lead(28)
            for j in range(4):
                pts=[]
                for i in range(15):
                    a=math.pi*i/14
                    pts.extend((-21+14*j-7*math.cos(a),-7*math.sin(a)))
                line(*pts)
        elif kind=='R':
            lead(21)
            line(-21,0,-17.5,-7,-10.5,7,-3.5,-7,3.5,7,10.5,-7,17.5,7,21,0)
        elif kind=='C':
            lead(4)
            line(-4,-14,-4,14)
            line(4,-14,4,14)
        elif kind=='D':
            lead(10)
            line(-10,-12,-10,12,10,0,-10,-12)
            line(10,-12,10,12)
        elif kind=='Q':
            lead(18)
            dot(-18,0)
            dot(18,0)
            line(-18,0,15,-16)
        elif kind in ('F','G'):
            lead(16)
            line(-16,0,-16,-7,16,-7,16,0)
            line(-17,-13,17,-13)
            line(12,-13,12,-21)
            if kind=='F':
                line(-16,0,-16,12,16,12,16,0)
                line(-6,5,-6,19)
                line(6,5,-6,12,6,19,6,5)
                dot(-16,0)
                dot(16,0)
        elif kind=='V':
            lead(21)
            self.circle(x,y,21,part)
            self.wire(x-6,y-8,x+6,y-8,part=part)
            self.wire(x,y-14,x,y-2,part=part)
            self.wire(x-6,y+8,x+6,y+8,part=part)
        else:
            raise ValueError('Unknown symbol '+str(kind))
        a=27 if kind in ('F','G','V') else 21
        w,h=(a,32) if si else (32,a)
        self.hit(part,x-w,y-h,x+w,y+h)

    @property
    def bounds(self):
        x,y,u,v=self.pos
        return x-20,y-20,u+20,v+20

    def pick(self,x,y,tolerance=0):
        for k,a,b in self.buttons:
            if math.hypot(x-a,y-b)<=17+tolerance:
                return '+',k
        hits=[(abs((u-a)*(v-b)),k) for k,a,b,u,v in self.hits
              if a-tolerance<=x<=u+tolerance and b-tolerance<=y<=v+tolerance]
        return ('part', min(hits)[1]) if hits else (None,None)

    def paint(self,canvas,scale,ox,oy,font,selected='',hover='',plus='',dots=True):
        """Paint in logical units. Mouse positions use the same transform in reverse."""
        def point(x,y):
            return ox+scale*x,oy+scale*y
        thick=max(1.35,2.2*scale)
        canvas.delete('all')
        if dots:
            dx=24*scale
            while dx<16: dx*=2
            for i in range(int(canvas.winfo_width()/dx)+1):
                x=ox%dx+i*dx
                canvas.create_line(x,oy%dx,x,canvas.winfo_height(),fill='#d8e3e8',dash=(1,max(1,round(dx)-1)))
        for key,a,b,u,v in self.hits:
            if key in (selected,hover):
                canvas.create_rectangle(*point(a,b),*point(u,v),fill=LIGHT if key==selected else '#edf6f7',outline='')
        for kind,key,coords,detail in self.items:
            color=TEAL if key and key in (selected,hover) else INK
            if kind=='line':
                canvas.create_line(*(c for a,b in zip(coords[::2],coords[1::2]) for c in point(a,b)),
                                   fill=color,width=thick,joinstyle='round',capstyle='round')
            elif kind=='circle':
                x,y,r=coords
                canvas.create_oval(*point(x-r,y-r),*point(x+r,y+r),outline=color,
                                   width=1 if detail else thick,fill=color if detail else 'white')
            else:
                s,size,anchor,muted,bold=detail
                canvas.create_text(*point(*coords),text=s,anchor=anchor,
                                   font=(font,-max(5,round(size*scale)),'bold' if bold else 'normal'),
                                   fill=MUTED if muted and color==INK else color)
        for key,a,b in self.buttons:
            x,y=point(a,b)
            r=max(10,13.5*scale)
            canvas.create_oval(x-r,y-r,x+r,y+r,outline=TEAL,width=1.6,fill=TEAL if key==plus else LIGHT)
            color='white' if key==plus else TEAL
            for dx,dy in ((r*.42,0),(0,r*.42)):
                canvas.create_line(x-dx,y-dy,x+dx,y+dy,fill=color,width=max(1.6,r*.15),capstyle='round')

    def svg(self,title):
        x,y,u,v=self.bounds
        out=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{u-x:.1f}" height="{v-y:.1f}" viewBox="{x:.1f} {y:.1f} {u-x:.1f} {v-y:.1f}">',
             '<title>'+escape(title)+'</title>',
             f'<rect x="{x}" y="{y}" width="{u-x}" height="{v-y}" fill="white"/>',
             f'<g stroke="{INK}" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">']
        for kind,key,p,d in self.items:
            if kind=='line':
                points=' '.join(f'{a:.2f},{b:.2f}' for a,b in zip(p[::2],p[1::2]))
                out.append(f'<polyline points="{points}"/>')
            elif kind=='circle':
                a,b,r=p
                color=INK if d else 'white'
                out.append(f'<circle cx="{a}" cy="{b}" r="{r}" fill="{color}"/>')
            else:
                s,fs,anchor,muted,bold=d
                anchor={'w':'start','e':'end'}.get(anchor,'middle')
                weight=650 if bold else 400
                out.append(f'<text x="{p[0]}" y="{p[1]+.33*fs}" fill="{MUTED if muted else INK}" stroke="none" text-anchor="{anchor}" font-size="{fs}" font-family="Segoe UI,Arial,sans-serif" font-weight="{weight}">{escape(s)}</text>')
        return '\n'.join(out+['</g>','</svg>',''])

