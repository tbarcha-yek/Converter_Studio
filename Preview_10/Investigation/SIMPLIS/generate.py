"""Reproduce the reference pair and matching transient diagnostics.
Use a scratch copy of this folder. Python 3.10+ and Playwright Chromium.
Run python generate.py path/to/Converter_Studio.html path/to/01_Buck_200kHz.cstudio
Set BROWSER to your local Chromium executable, or use Playwright's default.
The output directory must not exist. No external requests.
"""
from pathlib import Path
import csv, json, hashlib, os, re, sys, math
from playwright.sync_api import sync_playwright
app, example = (Path(p).resolve() for p in sys.argv[1:3])
out = Path('Generated');out.mkdir()
source = json.loads(example.read_text(encoding='utf8'))
assert source['revision']=='6F3127C5'
masks={778:'Worst',779:'C_high',776:'ESR_low',794:'Ramp_high','50mVus':'Ramp_nominal'}
def physical_ac(deck, io, C, esr, slope):
    text=deck.replace('\r','').replace('\n+ ',' ')
    names={n:k for n,k in re.findall(r'^\.NODE_MAP (\S+) (\d+)',text,re.M)}
    names['0']='0'
    lines={w[0]:w[1:] for w in (s.split() for s in text.split('\n')) if w and w[0][0] not in '.*'}
    def at(part,start,end,val=None):
        w=lines[part];assert w[0:2]==[names[start],names[end]],(part,w,start,end)
        if val is not None:assert math.isclose(float(w[2]),val,rel_tol=1e-10)
    at('L_IL0','X0','OUT',7.2e-6)
    at('C_VC0','OUT','R_VC0',C);at('R_S_VC0','R_VC0','0',esr)
    at('R_RLOAD','OUT','0',5/io)
    at('R_RI','CS','0',.15759)
    at('R_IN','BUF_OUT','INV',9957.5);at('R_BOT','INV','0',9957.5)
    at('R_COMP','INV','NC1',40370.85)
    at('C_COMP','COMP','NC1',5.0337e-9);at('C_POLE','COMP','INV',9.31e-11)
    at('V_RAMP','SUM','CS');at('V_INJ','VC','VCA')
    assert lines['V_INJ'][2:]==['AC','1','0']
    assert lines['V_VG']==[names['IN'],'0','DC','9']
    assert lines['E_BUF_OUT']==[names['BUF_OUT'],'0',names['OUT'],'0','1']
    assert lines['F_CS_Q1_0']==['0',names['CS'],'V_S_Q1_0','1']
    assert lines['V_S_Q1_0']==[names['IN'],lines['S_Q1_0'][0],'DC','0']
    assert lines['S_Q1_0'][1:4]==[names['X0'],names['G_Q1_0'],'0']
    assert lines['S_Q2_0'][:4]==[names['X0'],'0',names['G_Q2_0'],'0']
    assert lines['!D_PWM'][2:4]==[names['SUM'],names['VC']]
    assert 'FREQ=180000' in lines['V_CK'] and 'FREQ=180000' in lines['V_RAMP']
    assert abs(float(lines['V_RAMP'][4].split('=')[1])*180000-slope)<.00001
    assert abs(float(lines['V_TL_0'][3])/(4*180000)-25e-9)<1e-18
    assert 'MAX_PERIOD=8.333333333e-6' in text and '.AC DEC 500 40 90000' in text and '.POP TRIG_GATE=!D_POP' in text
    assert len([s for s in text.splitlines() if s.startswith('.TRAN ')])==1
    return names
def transient(deck,io,case,names):
    # Keep the Studio power stage, ICs, controller and gate timing unchanged.
    # Replace the AC signal with a zero-volt link. The excitation is a
    # one-shot 20 mA trapezoid with a signed direction and no final offset.
    core=deck.replace('\r','').replace('\n+ ',' ').split('* ---------------------------------------------------------------- power stage',1)[1]
    core=core.split('.OPTIONS ',1)[0].replace('* ---------------------------------------------------------------- trigger of the periodic operating point','')
    pulse=0.02 if io<1 else -0.02
    notes=[
        f'{case} | Closed-loop transient only, 9 V to 5 V at {io:g} A, 180 kHz.',
        'From the Studio reference circuit. Open the schematic in SIMPLIS and run F9.',
        'Start near the single-cycle orbit. No POP, AC sweep or cold startup.',
        f'One {pulse*1000:+g} mA pulse from 30.0 us to 31.1 us, 100 ns rising and falling ramps.',
        'Observe L_IL0 current, OUT voltage and G_Q1_0. Check for alternating cycles after 31.1 us.',
        'A negative inductor valley is allowed in this forced synchronous circuit.',
        'V_LINK is a zero-volt connection at the command injection port. The POP detector is idle.'
    ]
    kept=[]
    for line in core.splitlines():
        if line.startswith(('* AC injection','* Selected port','* For the signed','* The load','* trigger of','* point','* ---------------------------------------------------------------- trigger')):continue
        if line.startswith('V_INJ '):line=f"V_LINK {names['VC']} {names['VCA']} DC 0"
        if line.startswith('I_STEP '):line=f"I_STEP {names['OUT']} 0 PWL NSEG=4 X0=0 Y0=0 X1=3e-5 Y1=0 X2=3.01e-5 Y2={pulse:g} X3=3.1e-5 Y3={pulse:g} X4=3.11e-5 Y4=0"
        if line.startswith('V_POP '):kept.append('* ---------------------------------------------------------------- trigger of the periodic operating point')
        if len(line)>113 and not line.startswith('*'):
            prefix=line[:106].rsplit(' ',1)[0]
            line=prefix+'\n+ '+line[len(prefix)+1:]
        kept.append(line)
    text='\n'.join(['* '+n for n in notes]+['*','* ---------------------------------------------------------------- power stage']+kept+['.OPTIONS PSP_NPT=90001','.PRINT ALL','.TRAN 0.0025 0','.END',''])
    assert '.POP' not in text and '.AC ' not in text
    flat=text.replace('\n+ ',' ')
    def devices(q):
        return [x for x in q.splitlines() if x and x[0]!='*' and not x.startswith(('V_INJ ','I_STEP ','V_LINK ','.OPTIONS ','.POP ','.AC ','.TRAN '))]
    assert devices(flat)==devices(deck.replace('\r','').replace('\n+ ',' '))
    return text,notes
def write(path,s):
    Path(path).write_bytes(s.replace('\r','').replace('\n','\r\n').encode('ascii'))
def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('BROWSER'), args=['--disable-gpu'])
    t=b.new_page(viewport={'width':1480,'height':900})
    t.context.set_offline(True); t.set_default_timeout(30000)
    errors=[];t.on("pageerror",lambda q:errors.append(q.stack[:400]))
    t.on("request",lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    t.goto(app.as_uri());wait=t.wait_for_function;e=t.evaluate;wait('UI.ready()')
    release=e('Studio.release')
    print('Standalone',release,sha(app))
    rows=[];audit=[];cases=[]
    for mask,role in masks.items():
      for io in (0.5,5):
        key='Buck_9V_'+('0p5A' if io<1 else '5A')+'_'+str(mask)
        assert e('q=>UI.loadProject(q,true)',source); wait('UI.ready()')
        e("""([mask,io])=>{
          const names=['C','Rc','L','Ri','Se','Fs','td','R1','R2','C1','C2','kr'];
          const ends=Object.fromEntries(names.map((k,j)=>[k,mask&(1<<j)?1:-1]).filter(([k])=>UI.spreads()[k]));
          UI.openUnit('endpoint',{ends},{Vg:9,Io:io});
        }""",[778 if mask=='50mVus' else mask,io])
        wait("UI.ready() && !!UI.S.design.unit")
        if mask=='50mVus':
          e("UI.change(q=>{q.own.Se=50000})");wait("UI.ready() && UI.R.v.Se===50000")
        e("""key=>{UI.change(d=>{d.name=key});}""",key);wait("UI.ready()")
        e("""()=>{Object.assign(UI.simExport,{density:'500',sweep:'half',cap:'discrete',phase:'studio',sense:'native'});UI.chooseModel('reference')}""")
        wait("UI.ready() && UI.injectionState().matched && UI.injectionState().signed")
        project=e("UI.snapshotProject()")
        project['view']['page']='workbench'
        project['view']['tab']='scope'
        project['view']['channels']=['iL1','sw1','vo','cs','sum','vc']
        project['view']['compare']=False
        # Store and reopen exactly the file the reader will receive.
        f=out/(key+'.cstudio')
        f.write_text(json.dumps(project,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
        assert e("q=>UI.loadProject(q,true)",json.loads(f.read_text(encoding='utf8')))
        wait("UI.ready() && UI.injectionState().matched && UI.injectionState().signed")
        assert e("UI.projectRevision()")==project['revision']
        wait("document.querySelectorAll('.osc7-trace').length===6")
        assert e('UI.snapshotProject()')==project
        t.locator('.lab-tool[aria-label=SIMPLIS]').click()
        info=e(r"""()=>{
          const ref=UI.sheet(),K=ref.K;
          // Match one switching period and reject unintended subharmonic lock.
          K.text=K.text.replace(/MAX_PERIOD=\S+/g,'MAX_PERIOD=8.333333333e-6');
          const q=PCM.sxsch.sheet(K.text,{more:K.about,discreteCaps:true,discreteSense:false,bassoPhase:false});
          const read=PCM.sxsch.read(q.text); Studio.checkInjection(K.plan,K,read);
          const s=PCM.simplis.spec('buck',UI.R.v,{Vg:UI.S.pt.Vg,Io:UI.S.pt.Io},{level:'model'});
          const x=s.e,w=x.wave(480),z=StudioTrace.analytical(PCM,x,K.text,s.Ts,s.Nph);
          const m=x.multipliers(),neg=m.filter(a=>a.re<0&&Math.abs(a.im)<1e-10).map(a=>a.re).sort((a,b)=>a-b);
          const data=z.data.map(row=>row.map(k=>Number(k.toPrecision(12))).join(',')).join('\n');
          return {k:K.text,drawing:q.text,probe:read.probes.map(p=>p.props.TEXT),amps:q.currentAmps.length,
          id:UI.projectRevision(),sign:K.plan.ratio,mode:K.plan.model,data,
          stats:{radius:x.radius(),negative_mu:neg[0]??null,duty:x.D,trip_command_V:x.Vc,trip_us:x.trips[0]*1e6,
          valley_A:Math.min(...w.iL[0]),peak_A:Math.max(...w.iL[0]),Vout_pp_mV:(Math.max(...w.vo)-Math.min(...w.vo))*1000,
          Tm_first_Hz:z.tmi.first?.f,Tm_first_PM_deg:z.tmi.first?.pm,Tm_n_unity:z.tmi.rows.length,Tm_GM_dB:z.gm?.db,
          Tm_phase_cross_Hz:z.gm?.f,Tv_first_Hz:z.tvi.first?.f,Tv_first_PM_deg:z.tvi.first?.pm},
          cross:z.tmi.rows.map(t=>[t.f,t.pm,t.direction])}
        }""")
        assert info['sign']=='−VCA/VC' and info['mode']=='reference' and info['amps']==1
        assert '-VCA/VC' in info['probe']
        C,rc,slope=([project['fitted'][k] for k in ('C','Rc','Se')])
        assert abs(C-(290.4e-6 if mask==779 else 140.8e-6))<1e-12,(C,mask)
        assert abs(rc-(.009 if mask==776 else .036))<1e-12
        assert slope==(60000 if mask==794 else 50000 if mask=='50mVus' else 40000)
        names=physical_ac(info['k'],io,C,rc,slope)
        tr,notes=transient(info['k'],io,key,names)
        sheet=e("""([net,notes])=>{const P=PCM.sxsch;
          const s=P.sheet(net,{more:notes,discreteCaps:true,discreteSense:false,bassoPhase:false});
          const d=P.differs(net,s.text);if(d.length)throw Error(d.join('/'));
          const r=P.read(s.text);return {s:s.text,probes:r.probes.length,faults:r.faults,amp:s.currentAmps.length}
        }""",[tr,notes])
        assert sheet['probes']==0 and not sheet['faults'] and sheet['amp']==1
        write(out/(key+'_Transient.sxsch'),sheet['s']);write(out/(key+'_Transient.net'),tr)
        write(out/(key+'_AC.sxsch'),info['drawing']);write(out/(key+'_AC.net'),info['k'])
        tag='Tm_VCA_VC_reference_'+project['revision']
        write(out/(key+'_Prediction.csv'),'Hz,'+tag+'_dB,'+tag+'_deg\n'+info['data']+'\n')
        assert e("""async data=>{const z=await StudioTrace.readSweep(new Blob([data]),{...UI.injectionState(),revision:UI.projectRevision()});
          return z.fixed==='studio'&&z.rows.length>1600&&z.prediction?.includes(UI.projectRevision())} """,(out/(key+'_Prediction.csv')).read_text())
        for flavor in ('AC','Transient'):
          net=(out/(key+'_'+flavor+'.net')).read_text()
          sch=(out/(key+'_'+flavor+'.sxsch')).read_bytes().decode("ascii")
          result=e("""([net,sch])=>{
            const p=PCM.sxsch,d=p.differs(net,sch),r=p.read(sch),amp=r.parts.find(k=>k.ref==='F_CS_Q1_0');
            return [d,r.faults,r.parts.length,r.probes.length,amp?.nets,r.f11.includes('.tran ')]
          }""",[net,sch])
          assert not result[0] and not result[1] and result[-1] and result[4]==["0","CS","IN","#1"],result
          audit.append((key,flavor,*result[2:]))
        stats=info['stats'];assert (stats['radius']>1)==(mask==778)
        if mask==778:
          assert abs(stats['radius']-(1.04098377515261 if io<1 else 1.0217329179369985))<1e-10
        rows.append(dict(case=key,role=role,revision=project['revision'],load_A=io,C_uF=C*1e6,ESR_mohm=rc*1000,ramp_mV_per_us=slope/1000,**stats))
        print(key,project["revision"],stats['radius'],stats['negative_mu'],info['cross'])
        cases.append((key,info['cross']))
    assert not errors,errors
    b.close()
    with (out/'Predicted_cases.csv').open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
    with (out/'Check.txt').open('w',encoding='utf8') as f:
        f.write(f'Generated offline with Converter Studio {release}\nHTML SHA256 {sha(app)}\n')
        f.write('Verified after writing each schematic. Re-read by Studio and compared to its paired netlist. No native solver run.\n')
        f.write('Case, type, parts, Bode probes, native current amp pin nets, transient command present\n')
        for case in audit:f.write(str(case)+'\n')
        f.write('\nCommand A analytically predicted crossings, Hz / signed phase margin [degrees] / direction\n')
        for case in cases:f.write(str(case)+'\n')
    print(len(rows),'cases',len(audit),'schematics checked. No external requests or browser errors.')

