"""Run one or more named groups. Each worker uses one isolated Studio instance."""
from pathlib import Path
import concurrent.futures
import csv
import os
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
out = here.parent/'Results'
out.mkdir(exist_ok=True)
names = ('key', 'corners', 'phase', 'lines', 'timing', 'light', 'passive0')

def write(name):
    if name not in names:
        raise ValueError('Choose one or more of '+', '.join(names))
    n = min(8,max(1,int(os.environ.get('WORKERS','8'))))
    with tempfile.TemporaryDirectory() as td:
        def one(j):
            f = Path(td)/str(j)
            with f.open('w') as x:
                subprocess.run(['node','screen.cjs',name,str(j),str(n)],check=True,stdout=x,cwd=here)
            return f.read_text().splitlines()
        with concurrent.futures.ThreadPoolExecutor(n) as pool:
            blocks = list(pool.map(one,range(n)))
        assert all(a and a[0] == blocks[0][0] for a in blocks)
        z = [blocks[0][0]]+[a[i] for i in range(1,max(map(len,blocks))) for a in blocks if len(a)>i]
        lines = list(csv.DictReader(z))
        (out/(name+'.csv')).write_text('\n'.join(z)+'\n')
        print(name,len(lines),flush=True)
        assert all(o['complete']!='false' and o['MLCC']=='0' for o in lines)

for item in sys.argv[1:] or names:
    write(item)
