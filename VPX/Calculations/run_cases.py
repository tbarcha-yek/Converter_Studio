"""Optional full re-solve on a working copy. Requires Node 22+ and Python with NumPy. The saved viewer and PDF are snapshots."""
from pathlib import Path
import sys,subprocess
root=Path(__file__).resolve().parent
def node(f,*args):subprocess.run(['node',f+'.cjs',*map(str,args)],check=True,cwd=root)
for i in range(5):
 for mode in ('run','loop'):node('scan',i,mode)
 node('deep',i,'deep')
 if i in (3,4):node('dynamic',i)
node('refine2',2,'higher')
for name in ('shunt','cpl','mounted','recheck','plots'):node(name)
(root.parent/'Studio'/'Shunt_sensitivity.csv').write_bytes((root/'Shunt_sensitivity.csv').read_bytes())
(root/'outputs').mkdir(exist_ok=True)
node('tirep')
for i in range(3):
 node('tiloop',i)
 node('tistep',i)
for pattern,filename in [('TPS7H4104_*.csv','TI_sensitivity.csv'),('Step_*.csv','Step_corners.csv')]:
 out=[]
 for p in sorted(root.glob(pattern)):
  lines=p.read_text().splitlines()
  out.extend(lines[1:] if out else lines)
 (root.parent/'Studio'/filename).write_bytes(('\r\n'.join(out)+'\r\n').encode())
for p in (root/'outputs').iterdir():
 if p.suffix in ('.net','.sxsch'):folder='Equivalent'
 elif p.name.endswith(('_step.csv','_divider.csv')):folder='Traces'
 else:folder=''
 (root.parent/'Studio'/folder/p.name).write_bytes(p.read_bytes())
subprocess.run([sys.executable,str(root/'recalculate.py')],check=True)
