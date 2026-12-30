"""Offline topology, reference loop, design roundtrip, pane and detail-page smoke test."""
import os,sys,json,time,math
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as playwright:
 b=playwright.chromium.launch(executable_path=os.environ.get('BROWSER'),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768})
 t.set_default_timeout(20000);errors=[]
 t.on('pageerror',lambda e:errors.append(e.stack[:250]))
 t.on('console',lambda e:errors.append(e.text[:190]) if e.type=='error' else None)
 t.on('request',lambda q:errors.append(q.url[:135]) if q.url.startswith('http') else None)
 t.context.set_offline(True)
 t.goto(Path(sys.argv[1] if len(sys.argv)>1 else 'Converter_Studio.html').resolve().as_uri())
 e=t.evaluate;wait=t.wait_for_function;wait("UI.ready()")
 print('Chromium',b.version, 'offline')
 fail=[];warn=[]
 for i in e('PCM.EXAMPLES.map(q=>q.id)'):
    sol=e("""async id=>{const P=PCM,d=P.EXAMPLES.find(q=>q.id===id),v=P.values(d).v,
      r=await UI.run("point",{kind:d.kind,v,pt:{Vg:v.Vg1,Io:v.Io},curves:false},"validation");
      return [[r.fx,r.pm,r.gm],self.SELFTEST[id],r.error]}""",i)
    a,r,err=sol
    ok=not err and a[0] and abs(a[0]/r[0]-1)<2e-3 and abs(a[1]-r[1])<.06 and abs(a[2]-r[2])<.06
    print('Reference', i,'PASS' if ok else 'FAIL',a,r,err or '')
    if not ok:fail.append(i)
 pages=e('UI.order')
 for k in e('Object.keys(PCM.KIND)'):
    e("k=>UI.open(UI.fresh(k),'workbench')",k)
    wait('UI.ready()||(!UI.Xold&&!!UI.X?.error)')
    rev=e('UI.projectRevision()'); state=e('UI.snapshotProject()')
    err=e('[UI.R.err,UI.X?.error,UI.X?.stable]')
    if err[0] or err[1]: fail.append((k,err))
    if not e('s=>UI.loadProject(s,true)',state) or e('UI.projectRevision()')!=rev:fail.append((k,'save'))
    wait('UI.ready()||(!UI.Xold&&!!UI.X?.error)')
    for page in pages:
      try:
        e("s=>UI.go(s)",page);t.wait_for_timeout(45)
        st=e(r"""()=>({page:UI.S.page,rev:UI.projectRevision(),rg:document.documentElement.scrollWidth-innerWidth,
         miss:document.querySelector('#main').innerText.match(/.{0,25}(?:\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]).{0,30}/)?.[0]})""")
        if st['rev']!=rev or st['page']!=page or st.get('miss'): fail.append((k,page,st))
        if st['rg']>1: warn.append((k,page,st['rg']))
      except Exception as ex: fail.append([k,page,str(ex)[:300]])
      if errors:fail.append([k,page,errors[:2]]);errors.clear()
    print(k,len(pages),'panels. Saved and reopened',rev,err,'failures',len(fail))
 print('Width warnings',warn)
 print('Failures',fail)
 b.close()
 assert not fail and not warn
 print('PASS')

