import subprocess,concurrent.futures as cf,os
from pathlib import Path
os.chdir(Path(__file__).parent)
def job(x):
 i,k=x
 return subprocess.check_output(['node','settled.cjs',str(abs(i)),str(k),'prior' if i<0 else 'selected'],text=True).splitlines()
with cf.ThreadPoolExecutor(8) as pool:
 jobs={i:[pool.submit(job,(i,k)) for k in range(4)] for i in [6,-6]}
 for i,fs in jobs.items():
  s=[f.result() for f in fs]; assert len(set(v[0] for v in s))==1
  Path(f'../Audit/{i}_settled.csv' if i>0 else '../Trades/1V0_initial_pair_settled.csv').write_text(s[0][0]+'\n'+'\n'.join(z[1] for z in s)+'\n')
  print(i,[v[1].split(',')[v[0].split(',').index('pp_mV')] for v in s],flush=True)
