"""Offline test of the three phase frames, measurement switches and raw import.
Run from Source after python build.py. Requires Playwright Chromium.
"""
import os, re, csv, io, json, math
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p, TemporaryDirectory() as tmp:
 b=p.chromium.launch(executable_path=os.getenv("BROWSER") or None,args=['--disable-gpu'])
 t=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
 t.set_default_timeout(30000)
 t.context.set_offline(True)
 problems=[]
 t.on("pageerror",lambda ex: problems.append(ex.stack[:350]))
 t.on('console',lambda m: problems.append(m.text[:170]) if m.type=='error' else None)
 t.on("request",lambda r:problems.append(r.url[:100]) if r.url.startswith("http") else None)
 t.goto(Path('Converter_Studio.html').resolve().as_uri())
 e=t.evaluate; wait=t.wait_for_function; L=t.locator
 wait("UI.ready()")
 def btn(name):return t.get_by_role('button',name=name,exact=True)
 def saved(n,droop=False):
    file=next(Path('examples').glob('%02d_*.cstudio'%n))
    d=json.loads(file.read_text())
    if droop:d['design']['own'].update(Rdrp=392,Cdrp=47e-9)
    assert e("d=>UI.loadProject(d,true)",d)
    wait("UI.ready()&&!UI.X.error")
    e("UI.go('workbench')")
    wait("!!document.querySelector('.cs-bode-scope')")
 def snap():return e("[UI.projectRevision(),UI.X.fx,UI.X.pm,UI.X.gm,UI.X.D,UI.X.stable,UI.R.v.Fs]")
 def header():
    data=e(r"""UI.csv(UI.X).split('\r\n').slice(0,2)""")
    return next(csv.DictReader(data))
 def frame(mode,crit,k='Tv'):
    L(".lab-phase").select_option(mode)
    scope=L('.cs-bode-scope')
    wait("""([m,c])=>{const s=document.querySelector('.cs-bode-scope');return s?.dataset.phase===m&&+s.dataset.critical===c}""",arg=[mode,crit])
    scope.press('Home')
    label=scope.get_attribute('aria-valuetext').replace('−','-')
    val=float(re.search('phase ([-.0-9]+) degrees',label)[1])
    r=header()
    assert r[k+'_view']==mode and float(r[k+'_critical_deg'])==crit
    signed=float(r[k+'_deg'])
    assert abs(signed+180-float(r[k+'_return_deg']))<2e-7
    assert abs(signed+180+crit-float(r[k+'_display_deg']))<2e-7
    assert abs(val-float(r[k+'_display_deg']))<.0051,(label,r[k+'_display_deg'])
    return val
 def guide():
    L('.cs-margins').click()
    wait("!!document.querySelector('.inj-info p')")
    return L('.inj-table tbody tr').all_inner_texts()
 def choose(k):
    L(f'dialog.inj-dialog button[data-key={k}]').click()
    btn("Show on circuit").click()
    wait("k=>UI.W.cut===k&&!!document.querySelector('.cs-bode-scope')",arg=k)
    if k!='Tv':
       wait("k=>(k==='Tm'?UI.W.tm:UI.W.divMeasure)?.x===UI.X",arg=k)
 assert L('.lab-phase').input_value()=='dc'
 assert e("Studio.phaseAxis('dc',null).fallback&&Studio.phaseAxis('dc',null).mode==='raw'")
 for n in range(1,9):
    saved(n)
    original=snap()
    low=e("UI.X.lowAngle")
    assert low["Tv"] is not None
    assert L('.lab-measure').input_value()=='Tv'
    dc=frame('dc',-low["Tv"]); raw=frame('raw',0); signed=frame('signed',-180)
    assert abs((raw-signed)-180)<.011 and abs((dc-signed)-(180-low['Tv']))<.011
    frame('dc',-low['Tv'])
    rows=guide()
    assert len(rows)==(3 if "Tdivider" in low else 2)
    if n==3:
        assert L('.lab-measure option[value=Tdivider]').is_enabled()
        assert low["Tm"]==low["Tdivider"]
        assert rows[1].split('\t')[1:]==rows[2].split('\t')[1:]
        print('03 ideal unloaded divider agrees with command PASS')
    if n==7:
        assert "Tdivider" in low
        assert rows[1].split('\t')[1:]!=rows[2].split('\t')[1:]
        print('07 split divider includes local loading PASS')
    if n==1:
        print("01 guide", rows)
        assert '18.784' in rows[1] and '13.9395' in rows[1] and rows[1].split('\t')[1:]==rows[2].split('\t')[1:]
        choose('Tm')
        assert abs(frame('dc',90,'Tm')-180)<1
        L('.lab-measure').select_option('Tv')
    else:btn('Close').click()
    assert snap()==original
    print('%02d low limit'%n,low,'first sample, relative / raw / signed',dc,raw,signed,'PASS')
 saved(8,True); original=snap()
 assert e("UI.X.lowAngle.Tdivider===0 && UI.X.lowAngle.Tm===-90")
 rows=guide()
 print('08 droop guide',rows)
 assert '60.034' in rows[1] and '60.406' in rows[2]
 for w in (390,320,1366):
    t.set_viewport_size({'width':w,'height':800})
    assert e("['.inj-dialog','.inj-table'].every(s=>{const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+2})")
 L('dialog summary').filter(has_text='Compare gain and phase').click()
 t.wait_for_selector('.inj-read tr')
 hz=L('[aria-label="Test frequency in Hz"]')
 hz.fill("10000")
 at10=L('.inj-read tbody tr').all_inner_texts()
 print("08 droop @10 kHz",at10)
 def raw_deg(row):return float(row.split('\t')[-1].replace('°','').replace('−','-'))
 assert abs(raw_deg(at10[2])-raw_deg(at10[1])-10.36621)<.011
 hz.fill('250000')
 assert 'Enter a frequency' in L('.inj-read').inner_text()
 hz.fill('1000')
 assert L('.inj-read tbody tr').count()==3
 choose('Tdivider')
 f=frame('dc',0,'Tdivider')
 assert abs(f-180)<15,f
 assert snap()==original
 print("Droop finite divider limit, compact layout and unchanged solution PASS")
 L('.lab-measure').select_option('Tv')
 for mode,crit in [('signed',-180),('raw',0),('dc',90)]:
    frame(mode,crit)
    result=e("""()=>{let spec;UI.loopGain({set:s=>spec=s},UI.X,190);const {lines,marks}=spec.panels[1];return [marks[0].y,lines[0].y[0]]}""")
    assert result[0]==crit and abs(result[1]-float(header()['Tv_display_deg']))<1e-6
 print("Detailed voltage and report reference PASS")
 saved(2)
 L('.lab-tool[aria-label=SIMPLIS]').click()
 btn('Compare Renesas loop').click()
 t.wait_for_selector('dialog.sx-tm')
 def download(label):
    with t.expect_download() as d:btn(label).click()
    fn=Path(tmp)/'out.csv'
    d.value.save_as(fn)
    return fn.read_text()
 initial=snap()
 rows=list(csv.reader(io.StringIO(download("Save Divider CSV"))))
 # Make an equivalent raw return sweep independent of the display setting.
 rawcsv='Hz,dB,deg\n'+'\n'.join(f'{f},{g},{(float(ph)+360)%360-180}' for f,g,ph in rows[1:])
 L('[aria-label="Imported phase convention"]').select_option('raw')
 L('[aria-label="SIMPLIS loop data"]').set_input_files({'name':'raw.csv','mimeType':'text/csv','buffer':rawcsv.encode()})
 t.wait_for_selector('dialog.sx-tm button:has-text("Save differences"):enabled')
 saved_diff=None
 for mode,crit in [('dc',90),('raw',0),('signed',-180)]:
    L('[aria-label="Comparison phase display"]').select_option(mode)
    assert L('.sx-bode').get_attribute('data-critical')==str(crit)
    diff=download('Save differences')
    if saved_diff is None:saved_diff=diff
    assert saved_diff==diff
    delta=list(csv.reader(io.StringIO(diff)))[1:]
    assert len(delta)>100 and max(abs(float(x)) for row in delta for x in row[-2:])<1e-6
 assert snap()==initial
 print("Synthetic raw CSV, common rotation, identical signed residuals in each view PASS")
 t.keyboard.press("Escape")
 e("UI.go('workbench')")
 assert L('.lab-measure').input_value()=='Tdivider'
 frame('raw',0,'Tdivider')
 t.reload();wait("UI.ready()")
 e("UI.go('workbench')")
 assert L('.lab-phase').input_value()=='raw'
 assert not problems,problems
 print("Remembered phase, offline, no errors PASS",b.version)
 b.close()

