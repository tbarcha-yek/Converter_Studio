import concurrent.futures as cf,subprocess,sys,os
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
def run(pair):
 i,arg=pair
 out=Path(f'../Audit/{i}_{arg}.csv')
 with open(str(out)+'.tmp','w') as f:subprocess.run(['node','study.cjs',str(i),arg],stdout=f,check=True)
 os.replace(str(out)+'.tmp',out);print(i,arg,'ok',flush=True)
with cf.ThreadPoolExecutor(max_workers=8) as pool:
 list(pool.map(run,[(i,arg) for arg in ['loops','steps','phase','sense','joined','esr','channel'] for i in (list(map(int,sys.argv[1:])) if len(sys.argv)>1 else range(8)) if (arg not in ['sense','joined'] or i<5) and (arg!='channel' or i>=5)]))
