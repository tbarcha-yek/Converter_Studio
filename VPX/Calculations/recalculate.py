"""Recalculate tables from supplied simulation cases. Use a working copy. Python 3.11+ and NumPy."""
from pathlib import Path
import sys,subprocess
base=Path(__file__).resolve().parent
for s in ['ti/icloss.py','ti/stress.py','ti/startup.py','renloss.py','summarize.py']:
 p=base/s
 subprocess.run([sys.executable,p.name],cwd=p.parent,check=True)
