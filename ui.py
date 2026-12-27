"""Shared native desktop controls and responsive scrolling forms."""
import tkinter as tk
from tkinter import ttk, font
import platform

INK='#172f42'
SUB='#506778'
MUT='#637d8d'
LINE='#d6e1e6'
PAPER='#ffffff'
WASH='#f2f6f8'
TEAL='#00796c'
MINT='#e1f5ef'
TINT='#b2ddd3'
WARN='#a8491c'
FONT='Segoe UI' if platform.system()=='Windows' else ('Helvetica Neue' if platform.system()=='Darwin' else 'DejaVu Sans')
MONO='Consolas' if platform.system()=='Windows' else 'DejaVu Sans Mono'

def ft(px=14,bold=False):
    return (FONT,-px,'bold' if bold else 'normal')

def setup(root):
    root.configure(bg=WASH)
    style=ttk.Style(root)
    if 'clam' in style.theme_names():style.theme_use('clam')
    style.configure('TCombobox',font=ft(13),fieldbackground=PAPER,background=PAPER,
                    foreground=INK,padding=(7,6),arrowsize=13,bordercolor=LINE,
                    darkcolor=LINE,lightcolor=LINE,arrowcolor=SUB)
    style.map('TCombobox',fieldbackground=[('readonly',PAPER)],
              foreground=[('readonly',INK)],selectbackground=[('readonly',PAPER)],
              selectforeground=[('readonly',INK)],bordercolor=[('focus',TEAL)])
    style.configure('Vertical.TScrollbar',background='#c9d7df',troughcolor=WASH,
                    lightcolor=WASH,darkcolor=WASH,bordercolor=WASH,arrowsize=11,arrowcolor=SUB)
    style.configure('TCheckbutton',background=PAPER,foreground=INK,font=ft(13))
    style.map('TCheckbutton',background=[('active',PAPER)])
    root.option_add('*TCombobox*Listbox.font',ft(13))
    root.option_add('*Menu.font',ft(13))
    root.option_add('*Menu.tearOff',0)

def box(parent,bg=None,**kw):
    return tk.Frame(parent,bg=bg or parent.cget('bg'),bd=0,**kw)

def txt(parent,text,size=14,color=INK,bold=False,**kw):
    return tk.Label(parent,text=text,font=ft(size,bold),fg=color,bg=parent.cget('bg'),
                    padx=0,pady=0,bd=0,anchor='w',justify='left',**kw)

def separator(parent):
    f=box(parent,LINE,height=1)
    f.pack(fill='x')
    return f

def clear(parent):
    for w in parent.winfo_children():w.destroy()

def button(parent,name,cmd,style='regular',size=13,padx=12,pady=8,enabled=True):
    # Native focus traversal and Space/Return activation with cross-platform flat borders.
    palettes={'regular':(PAPER,INK,LINE,'#edf5f6'), 'quiet':(WASH,SUB,WASH,'#e0ebef'),
              'selected':(MINT,TEAL,TEAL,'#d2efe9'), 'primary':(TEAL,PAPER,TEAL,'#00645b'),
              'danger':(PAPER,WARN,LINE,'#fff2ea'), 'light':(PAPER,TEAL,PAPER,MINT),
              'top':('#244456','#eff9fb','#3c5b6e','#305568')}
    bg,fg,edge,hover=palettes[style]
    b=tk.Label(parent,text=name,bg=bg,fg=fg if enabled else '#92a4ad',padx=padx,pady=pady,bd=0,
               font=ft(size,style in ('selected','primary')),cursor='hand2' if enabled else '',
               highlightthickness=1,highlightbackground=edge,highlightcolor='#3d9fcc',
               takefocus=1 if enabled else 0)
    if enabled:
        b.bind('<Enter>',lambda e:b.configure(bg=hover))
        b.bind('<Leave>',lambda e:b.configure(bg=bg))
        b.bind('<Button-1>',lambda e:b.focus_set())
        def go(e):
            if e.keysym in ('space','Return') or (0<=e.x<b.winfo_width() and 0<=e.y<b.winfo_height()):cmd()
            return 'break'
        for seq in ('<ButtonRelease-1>','<space>','<Return>'):b.bind(seq,go)
    return b

def combo(parent,items,current,callback,width=18):
    values=list(items.values())
    c=ttk.Combobox(parent,values=values,font=ft(13),state='readonly',width=width)
    c.current(list(items).index(current))
    def changed(e):
        value=list(items)[c.current()]
        c.selection_clear()
        callback(value)
    c.bind('<<ComboboxSelected>>',changed)
    c.bind('<MouseWheel>',lambda e:'break')
    c.bind('<Button-4>',lambda e:'break')
    c.bind('<Button-5>',lambda e:'break')
    c.bind('<FocusIn>',lambda e:c.selection_clear())
    return c

class Pane(tk.Frame):
    def __init__(self,parent,bg=PAPER,maxwidth=None):
        super().__init__(parent,bg=bg)
        self.cv=tk.Canvas(self,bg=bg,highlightthickness=0,bd=0,width=1,height=1,yscrollincrement=16)
        self.sb=ttk.Scrollbar(self,orient='vertical',command=self.cv.yview)
        self.cv.configure(yscrollcommand=self.sb.set)
        self.cv.pack(side='left',fill='both',expand=True)
        self.body=box(self.cv,bg)
        self.item=self.cv.create_window(0,0,anchor='nw',window=self.body)
        self.maxwidth=maxwidth
        self.cv.bind('<Configure>',self.refresh)
        self.body.bind('<Configure>',self.refresh)
    def refresh(self,event=None):
        w=max(1,self.cv.winfo_width())
        content=min(w,self.maxwidth or w)
        self.cv.coords(self.item,(w-content)//2,0)
        self.cv.itemconfigure(self.item,width=content)
        h=self.body.winfo_reqheight()
        self.cv.configure(scrollregion=(0,0,w,max(self.cv.winfo_height(),h+10)))
        if h>self.cv.winfo_height()+2:
            if not self.sb.winfo_manager():self.sb.pack(side='right',fill='y')
        else:
            self.sb.pack_forget()
            self.cv.yview_moveto(0)

def scroll(e):
    widget=e.widget
    while widget:
        if isinstance(widget,Pane):
            if widget.sb.winfo_manager():
                widget.cv.yview_scroll(-3 if e.num==4 or getattr(e,'delta',0)>0 else 3,'units')
            return 'break'
        widget=getattr(widget,'master',None)

def mark(parent):
    c=tk.Canvas(parent,width=32,height=32,bg='#77e2cb',bd=0,highlightthickness=0)
    c.create_line(4,18,9,18,13,7,19,25,23,14,28,14,fill=INK,width=2.6,capstyle='round',joinstyle='round')
    return c

def energy_icon(parent,direct):
    c=tk.Canvas(parent,height=112,width=1,bg=WASH,highlightthickness=0,bd=0)
    def draw(event):
        c.delete('all')
        w=event.width
        for i in range(10,w,15):c.create_line(i,6,i,111,fill='#d4e2e7',dash=(1,14))
        offset=(w-292)/2
        def line(*xy,col=TEAL):
            c.create_line(*[a+(offset if i%2==0 else 0) for i,a in enumerate(xy)],
                          fill=col,width=2,joinstyle='round',capstyle='round')
        def dot(x,y,col=TEAL):
            c.create_oval(offset+x-3,y-3,offset+x+3,y+3,fill=col,outline=col)
        a=126 if direct else 64
        for j in range(4):
            x=a+j*15+offset
            c.create_arc(x,30,x+15,46,start=0,extent=180,style='arc',outline=TEAL,width=2)
        z=114 if direct else 150
        q=TEAL if direct else SUB
        line(24,50,24,38,66 if direct else a,38)
        if direct:
            line(66,38,96,38,a,38)
        line(a+60,38,z if not direct else 222,38)
        line(24,80,24,93,z,93)
        line(z,93,267,93,267,78,261,74,273,68,261,62,273,56,267,52,267,38,222,38,col=q)
        if direct:
            dot(66,38);dot(96,38)
            line(z,38,z,60,col=SUB)
            line(z,75,z,93,col=SUB)
            line(z-9,60,z+9,60,col=SUB)
            line(z,60,z-9,75,z+9,75,z,60,col=SUB)
        else:
            line(z,38,z,54,z-12,77)
            line(z,79,z,93)
            dot(z,54);dot(z,79)
            line(z,38,175,38,col=SUB)
            line(190,38,222,38,col=SUB)
            line(175,29,190,38,175,47,175,29,col=SUB)
            line(190,29,190,47,col=SUB)
        dot(z,38);dot(z,93)
        for y in (38,93):dot(222,y,q)
        line(222,38,222,62,col=SUB);line(222,69,222,93,col=SUB)
        for y in (62,69):line(210,y,234,y,col=SUB)
        c.create_oval(offset+9,50,offset+39,80,outline=TEAL,width=2,fill=PAPER)
        line(19,60,29,60);line(24,55,24,65);line(19,71,29,71)
        for a in ([45,214] if direct else [45]):
            line(a,17,a+46,17,a+39,12);line(a+46,17,a+39,22)
    c.bind('<Configure>',draw)
    return c

