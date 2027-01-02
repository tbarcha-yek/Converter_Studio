"""Refresh the offline dashboard from the release data and existing page template."""
from pathlib import Path
from html import escape
import re,csv
D=Path(__file__).resolve().parents[1]
def read(name):
    with (D/name).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))
p=D/'Start_here.html'
s=p.read_text().replace('_v20.pdf','_v22.pdf').replace('REVISION 20','REVISION 22').replace('design • 20','design • 22')
if 'Audit/Findings.md' not in s:
    s=s.replace('<a href="README.md">Reproduction</a>', '<a href="Audit/Findings.md">Release findings</a><a href="Transient/README.md">20 A study</a><a href="Rail_summary.csv">Results</a><a href="README.md">Reproduction</a>')
s=re.sub('<aside>.*?</aside>', '<aside><strong>Engineering hold.</strong> The 60 A core uses 12 × 680 µF with no output ceramics. The 20 A change in 400 ns produces up to 45.70 mVpp at the bank. At 40 pH the load-path estimate reaches 49.70 mVpp, above 48 mVpp. Check the processor pads, TI thermal and phase behavior, 1.2 V gain margin and part stresses. SIMPLIS checks are static only.</aside>',s)
for a in read('Rail_summary.csv'):
    key='Reports/VPX_'+a['Rail']+'.pdf'
    x=s.index('</a></td>',s.index(key))+9
    y=s.index('<td><a',x)
    lim=a['step_max'].removesuffix('.0')
    s=s[:x]+f"<td>{a['I']} A</td><td>{float(a['ripple']):.2f}</td><td>{float(a['step']):.2f} / {lim}</td>"+s[y:]
records=[]
for power in [True,False]:
    statuses={}
    for a in read('Parts/Reference_derating.csv' if power else 'Clocks/Clock_stress.csv'):
        key=(a['Assembly' if power else 'Sheet'],a['Ref'])
        statuses.setdefault(key,set()).add(a['Disposition' if power else 'Status'])
    for a in read('Hardware/BOM.csv' if power else 'Clocks/Clock_BOM.csv'):
        if power:
            fields=[a[k] for k in ('Assembly','Rail','Ref','Role','Value','MPN')]
        else:
            fields=[a['Sheet'],'Clock',a['Reference'],a['Function'],a['Value'],a['Part']]
        marks=statuses[fields[0],fields[2]]
        status=next(m for m in ('EXCEEDS','HOLD','OPEN','CONDITIONAL','MODEL','DNI','N/A') if m in marks)
        tag='bad' if status in ('EXCEEDS','HOLD') else ''
        records.append('<tr>'+''.join('<td>'+escape(v)+'</td>' for v in fields)+f'<td class="{tag}">{status}</td></tr>')
assert len(records)==616
start='<tbody id="parts">'
s=s[:s.index(start)+len(start)]+''.join(records)+s[s.index('</tbody>',s.index(start)):]
p.write_text(s)
