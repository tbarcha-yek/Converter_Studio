#!/usr/bin/env python3
"""Converter Studio 0.4 • schematic editor and analytical models for Python 3.10+."""
import os
if __name__=="__main__":os.environ.setdefault("OPENBLAS_NUM_THREADS","1")
import sys
from pathlib import Path
from tkinter import filedialog, messagebox
import traceback
from ui import (tk,box,txt,button,clear,setup,mark,scroll,
                TEAL,SUB,LINE,INK,PAPER,WASH)
import design as m
from configure import Configurator
from editor import Editor

HERE=Path(__file__).resolve().parent

class Studio:
    def __init__(self,root):
        self.root=root
        setup(root)
        self.doc=self.editor=self.wizard=self.path=self.baseline=None
        self.past,self.future=[],[]
        self._menu=None
        self.results=self.book=None
        w,h=root.winfo_screenwidth(),root.winfo_screenheight()
        ww,hh=min(w-38,1320),min(h-94,864)
        root.geometry(f'{ww}x{hh}+{max(0,(w-ww)//2)}+{max(0,(h-hh)//2-16)}')
        root.minsize(min(w-10,940),min(h-70,600))
        root.protocol('WM_DELETE_WINDOW',self.close)
        root.report_callback_exception=self.on_error
        try:
            self.icon=tk.PhotoImage(file=str(HERE/'studio.png'))
            root.iconphoto(True,self.icon)
        except tk.TclError:pass
        nav=box(root,INK)
        nav.pack(fill='x')
        row=box(nav)
        row.pack(fill='x',padx=18,pady=11)
        mark(row).pack(side='left')
        txt(row,'Converter Studio',19,PAPER,True).pack(side='left',padx=(10,9))
        txt(row,'v'+m.VERSION,12,'#a6c1cd').pack(side='left')
        self.actions=box(row)
        self.actions.pack(side='right')
        self.bottom=box(root,PAPER)
        self.bottom.pack(side='bottom',fill='x')
        box(self.bottom,LINE,height=1).pack(fill='x')
        self.message=txt(self.bottom,'',12,SUB)
        self.message.pack(side='left',padx=16,pady=7)
        txt(self.bottom,'Converter Studio',12,TEAL,True).pack(side='right',padx=16,pady=7)
        self.main=box(root,WASH)
        self.main.pack(fill='both',expand=True)
        for ev in ('<MouseWheel>','<Button-4>','<Button-5>'):root.bind_all(ev,scroll,add='+')
        for key,fn in [('n',self.new),('o',self.open_project),('s',self.save),('z',self.undo),
                        ('y',self.redo),('0',lambda:self.editor and self.editor.fit()),
                        ('equal',lambda:self.editor and self.editor.zoom(1.25)),
                        ('minus',lambda:self.editor and self.editor.zoom(.8))]:
            root.bind('<Control-'+key+'>',lambda e,f=fn:self.shortcut(f))
        root.bind('<Control-Shift-S>',lambda e:self.shortcut(self.save_as))
        root.bind('<F1>',lambda e:self.help())
        root.bind('<F5>',lambda e:self.analyze())
        root.bind('<Escape>',lambda e:self.back_to_editor() if self.results else None)
        self.show_config()

    def on_error(self,kind,value,tb):
        traceback.print_exception(kind,value,tb)
        messagebox.showerror('Converter Studio',str(value),parent=self.root)

    def shortcut(self,fn):
        fn()
        return 'break'

    def header(self):
        clear(self.actions)
        cmds=[('New',self.new),('Open…',self.open_project),('Examples',self.examples),('Book checks',self.book_checks)]
        if self.editor:cmds+=[('Save',self.save),('Save as…',self.save_as)]
        cmds.append(('Help',self.help))
        for name,fn in cmds:button(self.actions,name,fn,'top',13,11,6).pack(side='left',padx=(6,0))
        self.caption()

    def caption(self):
        name=(self.path.stem if self.path else self.doc['title']) if self.doc else 'New design'
        dirty=bool(self.doc and (self.doc!=self.baseline or self.editor and self.editor.inspector.dirty))
        self.root.title(('* ' if dirty else '')+name+'   —   Converter Studio  '+m.VERSION)

    def status(self,text):
        if self.results and not text:text="F5 to recalculate   ·   Esc to return to the drawing   ·   Nominal estimates exclude switching spikes."
        self.message.configure(text=text or ('Click to edit   ·   + adds a network   ·   Wheel to zoom   ·   Drag to pan   ·   Ctrl+0 to fit' if self.editor else 'Choose a family or open a saved project.'))

    def show_config(self,current=None):
        self.results=None
        if self.editor:self.editor.dispose()
        self.editor=None
        clear(self.main)
        self.wizard=Configurator(self,current)
        self.header()
        self.status('')

    def configure(self):
        if self.editor and self.editor.inspector.apply():self.show_config(self.doc)

    def show_editor(self,part='vg'):
        self.results=None
        if self.editor:self.editor.dispose()
        self.wizard=None
        clear(self.main)
        self.editor=Editor(self,part)
        self.header()
        self.status('')

    def commit(self,d):
        m.validate(d)
        if self.doc!=d:
            if self.doc:self.past=(self.past+[self.doc])[-80:]
            self.doc=d
            self.future.clear()
        self.caption()

    def build(self,draft,update=False):
        if update:self.commit(draft)
        else:
            self.frequency_settings=None
            self.doc=m.validate(draft)
            self.baseline=self.path=None
            self.past,self.future=[],[]
        self.show_editor()

    def history(self,back):
        if not self.editor:return
        if self.editor.inspector.dirty:
            if back:
                self.editor.inspector.reset(self.editor.selected)
                self.caption()
                self.status('Unapplied property change reverted.')
            return
        a,b=(self.past,self.future) if back else (self.future,self.past)
        if not a:return
        b.append(self.doc)
        self.doc=a.pop()
        self.show_editor(self.editor.selected)
        self.status('Change undone.' if back else 'Change restored.')

    def undo(self):self.history(True)
    def redo(self):self.history(False)

    def may_leave(self):
        if self.wizard and self.wizard.draft and self.wizard.draft!=self.doc:
            if not messagebox.askyesno('Discard draft?', 'Discard the unbuilt configuration?',parent=self.root):return False
        if self.doc and (self.doc!=self.baseline or self.editor and self.editor.inspector.dirty):
            choice=messagebox.askyesnocancel('Save project?', 'Save your changes before continuing?', parent=self.root)
            if choice is None:return False
            if choice:return self.save()
        return True

    def new(self):
        if self.may_leave():
            self.doc=self.path=self.baseline=None
            self.past,self.future=[],[]
            self.show_config()

    def close(self):
        if self.may_leave():self.root.destroy()

    def open_project(self,path=None,as_copy=False):
        if not path:
            path=filedialog.askopenfilename(title='Open converter project',parent=self.root,
                filetypes=[('Converter Studio','*.json'),('All files','*')])
            if not path:return
        # Saving can replace this very path, including a Save As destination.
        # Read only after the user has finished saving or discarding the draft.
        if not self.may_leave():return
        try:
            d=m.read_project(path)
        except (ValueError,OSError,UnicodeError,RecursionError) as exc:
            messagebox.showerror('Could not open project',str(exc),parent=self.root)
            return
        self.frequency_settings=None
        self.doc=d
        self.baseline=None if as_copy else d
        self.path=None if as_copy else Path(path)
        self.past,self.future=[],[]
        self.show_editor()
        self.status('Opened '+d['title']+(' as a new design.' if as_copy else '.'))

    def use_example(self,d):
        if self.may_leave():
            self.build(m.deepcopy(d))
            self.baseline=self.doc
            self.caption()
            self.status('Editable example   ·   '+d['title']+'   ·   F5 to analyze')
            return True
        return False

    def open_buck(self):
        from book_cases import cases
        self.use_example(cases()[0].design)

    def missing_models(self,exc):
        messagebox.showerror('Analysis dependencies',
            'Analysis requires NumPy and SciPy. Start the Windows launcher and accept the local install, '
            'or run python -m pip install -r requirements.txt from the application folder.\n\n'+str(exc),
            parent=self.root)

    def book_checks(self):
        if self.book:
            self.book.window.lift()
            return
        try:
            from book_view import BookView
            self.book=BookView(self)
        except ImportError as exc:self.missing_models(exc)

    def loop_examples(self):
        if self.book:self.book.close()
        try:
            from loop_book_view import LoopExamples
            self.book=LoopExamples(self)
        except ImportError as exc:self.missing_models(exc)

    def analyze(self):
        if not self.editor or not self.editor.inspector.apply(refresh=True):return
        tab=self.results.active if self.results else 'Operating point'
        if self.results:self.back_to_editor()
        self.root.configure(cursor='watch')
        self.status('Solving the nominal operating point…')
        self.root.update_idletasks()
        try:
            from analysis import analyze
            from results_view import Results
            result=analyze(self.doc)
        except ImportError as exc:
            self.status('Analysis packages are missing.')
            self.missing_models(exc)
            return
        except (ValueError,RuntimeError,ArithmeticError) as exc:
            self.status('No result. Check the operating point and control settings.')
            messagebox.showwarning('Cannot solve this operating point',str(exc),parent=self.root)
            return
        finally:self.root.configure(cursor='')
        self.editor.dispose()
        self.editor.panel.pack_forget()
        self.results=Results(self,result)
        if tab!='Operating point':self.results.select(tab)
        self.results.tabs[tab].focus_set()

    def back_to_editor(self):
        if not self.results:return
        self.results.panel.destroy()
        self.results=None
        self.editor.panel.pack(fill='both',expand=True)
        self.editor.schedule()
        self.editor.canvas.focus_set()
        self.status('')

    def examples(self):
        menu=tk.Menu(self.root,tearoff=False)
        for f in sorted((HERE/'examples').glob('*.json')):
            try:name=m.read_project(f)['title']
            except (ValueError,OSError):continue
            menu.add_command(label=name,command=lambda p=f:self.open_project(p,True))
        if menu.index('end') is None:menu.add_command(label='Examples folder missing',state='disabled')
        self.dropdown(menu)

    def dropdown(self,menu,point=None):
        # Tk posts the menu asynchronously on X11. Let Tk manage the grab
        # until dismissal and retain the widget through the command callback.
        if self._menu is not None:self._menu.destroy()
        self._menu=menu
        menu.tk_popup(*(point or self.root.winfo_pointerxy()))

    def save_as(self):return self.save(True)

    def save(self,ask=False):
        if not self.doc:return False
        if self.editor and not self.editor.inspector.apply(refresh=True):return False
        path=self.path
        if ask or path is None:
            path=filedialog.asksaveasfilename(title='Save converter project',parent=self.root,
               initialfile=self.path.name if self.path else self.doc['top']+'_design.json',
               defaultextension='.json',filetypes=[('Converter Studio','*.json')])
            if not path:return False
            path=Path(path)
        try:saved=m.save_project(path,self.doc)
        except (OSError,ValueError) as exc:
            messagebox.showerror('Could not save project',str(exc),parent=self.root)
            return False
        self.path=path
        if self.doc!=saved:
            self.doc=saved
            if self.editor:self.editor.d=saved
            if self.results:self.results.d=saved
        self.baseline=self.doc
        self.caption()
        self.status('Saved '+str(path))
        return True

    def export_menu(self):
        menu=tk.Menu(self.root,tearoff=False)
        menu.add_command(label='Schematic drawing (.svg)',command=lambda:self.export('svg'))
        menu.add_command(label='Component parameters (.csv)',command=lambda:self.export('csv'))
        self.dropdown(menu)

    def export(self,kind):
        if not self.editor or not self.editor.inspector.apply(refresh=True):return
        path=filedialog.asksaveasfilename(title='Export '+kind.upper(),parent=self.root,
            initialfile=self.doc['top']+'_design.'+kind,defaultextension='.'+kind,
            filetypes=[(kind.upper(),'*.'+kind)])
        if not path:return
        data=self.editor.g.svg(m.descriptor(self.doc)) if kind=='svg' else m.schedule(self.doc)
        try:m.save_file(path,data)
        except OSError as exc:
            messagebox.showerror('Could not export',str(exc),parent=self.root)
            return
        self.status('Exported '+str(path))

    def help(self):
        messagebox.showinfo('Converter Studio  '+m.VERSION,
            'Configure the converter, then choose Build design. Choose Examples to open an editable copy.\n\n'
            'Select a symbol or label to edit it. Press Enter or Apply changes. Type values in the indicated units. '
            'Use the properties list to reach any component or the PWM settings.\n\n'
            'Use + to insert a network. Select an optional component to remove it. Drag the drawing to pan and use the mouse wheel to zoom.\n\n'
            'Ctrl+0   Fit drawing\nCtrl+Z / Ctrl+Y   Undo / redo\nCtrl+S   Save project\nCtrl+Shift+S   Save as\n\n'
            'F5   Analyze the current design. Esc returns to the schematic.\n'
            'Bode plots compares frequency responses. Use Sweep to change the span.\n'
            'Equations shows DC, book and full forms. Compare models or omit timing on a copy.\n'
            'Voltage loop designs and checks a Type II controller. Apply to design before saving.\n'
            'In Control diagram, click a block to inspect its equations. Drag to pan and Ctrl + wheel to zoom.\n'
            'Book checks recalculates the worked examples and opens editable copies.\n\n'
            'The operating point assumes a regulated output. Stresses and waveforms are nominal. '
            'Review Model notes for approximations before interpreting results.',parent=self.root)

def main():
    root=tk.Tk()
    app=Studio(root)
    if len(sys.argv)>1:app.open_project(sys.argv[1])
    root.mainloop()

if __name__=='__main__':main()

