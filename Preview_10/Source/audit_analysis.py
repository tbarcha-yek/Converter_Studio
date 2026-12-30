"""Exercise WCA with a real worker, then compare passive-network CSVs against a separate complex solve."""
import math,csv,io,os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('BROWSER'),args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 t.set_default_timeout(35000)
 t.context.set_offline(True);errors=[]
 t.on('pageerror',lambda e:errors.append(e.stack[:300]))
 t.on('console',lambda m:errors.append(m.text[:170]) if m.type=='error' else None)
 t.on('request',lambda q:errors.append(q.url[:130]) if q.url.startswith('http') else None)
 e=t.evaluate;wait=t.wait_for_function
 def open_example(i,page):
    e("q=>UI.loadProject(JSON.parse(document.getElementById('studio-examples').textContent)[q-1])",i)
    wait('UI.ready()')
    e('s=>UI.go(s)',page)
 def click(s):t.get_by_role('button',name=s,exact=True).first.click()
 t.goto(Path('Converter_Studio.html').resolve().as_uri())
 wait('UI.ready()')
 open_example(1,'worst')
 original=e('UI.projectRevision()')
 click('Find the worst case')
 print('Started example 01 tolerance search')
 wait('["stopped","failed","partial","complete","incomplete"].includes(UI.S.worst?.r.status)&&!Array.from(document.querySelectorAll("button")).some(b=>b.textContent==="Stop")',timeout=480000)
 record=e('''()=>{let {looks,steps,status,q,reason}=UI.worstNow().r;return {looks,steps,status,reason,quantities:Object.entries(q).map(([k,v])=>[k,v.nominal,v.worst])}}''')
 print(record)
 # Rebuild the suspected unstable combination separately from the search worker.
 # Verify the actual cycle multiplier, not just the reported Bode crossover.
 corner=e("""()=>{
    const P=PCM,z=UI.worstNow(),q=z.r.q.gm,v={kr:1,...UI.R.v,Vg:0,Io:0};
    const set=new P.Worst(null,v,UI.spreads(),z.at);
    function test(ends){
      const model=set.set(q.at,ends),pt=z.at[q.at];
      const values=Object.fromEntries([...set.names].map(k=>[k,model[k]]));
      P.warm(model,model.kr,UI.S.design.kind);
      const b=P.build(UI.S.design.kind,model,pt),s=b.c.exact(b.comp,b.opt),mu=s.multipliers()[0];
      return {pt,values,stable:s.stable(),radius:mu.abs(),mu:[mu.re,mu.im],ring:s.ring(),fs:model.Fs};
    }
    return {base:test({}),limit:test(q.ends),ends:q.ends,gm:q.worst,count:z.r.count};
 }""")
 print("Rebuilt sampled loop",corner)
 assert corner['base']['stable'] and corner['base']['radius']<1
 assert not corner['limit']['stable'] and corner['limit']['radius']>1 and corner['gm']<0
 print("PASS The negative sampled margin in example 01 is a reproduced model instability")
 assert record['status']=='complete' and record['looks']>0 and record['steps']>0
 assert e('UI.projectRevision()')==original
 assert e("UI.reviewChecks().some(q=>q.page==='worst'&&q.ok==='bad'&&q.text.includes('Minimum sampled GM'))")
 assert t.locator('.cs-status.bad').is_visible()
 e("UI.go('workbench')")
 t.locator('.cs-status.bad').click()
 print('Tolerance warning',t.locator('.cs-rule').filter(has_text="Minimum sampled GM").first.inner_text())
 assert 'Minimum sampled GM' in t.locator('dialog.cs-checks').inner_text()
 t.keyboard.press("Escape")
 e("UI.go('report')")
 assert e('UI.worstNow().r.status')=='complete'
 e("UI.go('workbench');UI.set('L',UI.R.v.L*1.1)")
 wait('UI.ready()')
 assert not e('!!UI.worstNow()')
 assert not e('UI.reviewChecks().some(q=>q.text.includes("Tolerance search"))')
 print('PASS Worst-case result follows project to Report, invalidated on physical edit')
 def parallel(*branches):return 1/sum(1/x for x in branches)
 for num in [6,8]:
    open_example(num,'impedance')
    with t.expect_download() as d:click('Save CSV')
    rows=list(csv.DictReader(io.StringIO(d.value.path().read_text(encoding='utf-8-sig'))))
    print(num,'columns',list(rows[0]))
    err=[]; count=0; undamped=[]
    for r in rows:
       if not r['passive_Hz']:continue
       count+=1
       s=2j*math.pi*float(r['passive_Hz'])
       def check(key,z):
         err.append(abs(float(r[key])/abs(z)-1))
       if num==8:
          # Use the Level 3 ESL shunt documented on the impedance page.
          # The simple series RLC alternative is recorded as a sensitivity check.
          def z(l):return parallel(s*l,2*math.pi*100e6*l)
          bulk=(.006+z(1e-9)+1/(680e-6*s))/4
          cer=(.002+z(.4e-9)+1/(22e-6*s))/4
          ideal=parallel((.006+s*1e-9+1/(680e-6*s))/4,(.002+s*.4e-9+1/(22e-6*s))/4)
          undamped.append((abs(abs(parallel(bulk,cer))/abs(ideal)-1),float(r['passive_Hz'])))
          check(list(r)[1],bulk)
          check(list(r)[2],cer)
          check('design_load_ohm',parallel(bulk,cer))
       else:
          v1=.020+1/(400e-6*s)
          v2=parallel(.005+1/(100e-6*s),.100+1/(220e-6*s))
          link=.003+1e-6*s
          check('design_V1_ohm',parallel(v1,link+v2))
          check('design_load_ohm',parallel(v2,link+v1))
    print(num,'passive points',count,'largest relative difference',max(err))
    if undamped:print('Difference from an unshunted load combination (max relative, Hz)',max(undamped))
    assert count>100 and max(err)<1e-6
 print('PASS Complex passive combinations. Excludes closed-loop prediction and target adequacy.')
 assert not errors,errors
 b.close()
