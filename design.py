"""Versioned converter document, topology rules, component library and validation.
Field names carry engineering units. Editors and drawing share this document.
"""
from copy import deepcopy
import csv
import json
import math
import os
from pathlib import Path
import re
import tempfile

VERSION='0.4.2'
FORMAT='converter-studio/3'
NAMES={'buck':'Buck','forward':'Forward','push':'Push-pull','bridge':'Full bridge',
       'boost':'Boost','bb':'Inverting buck-boost','fly':'Flyback'}
DIRECT=('buck','forward','push','bridge')
INDIRECT=('boost','bb','fly')
ISOLATED=('forward','push','bridge','fly')
BRIDGES=('push','bridge')
VARIANTS={
 'buck':{'single':'Single phase','multi':'Multiphase'},
 'forward':{'two':'Two-switch','reset':'Reset winding','clamp':'Active clamp'},
 'push':{'center':'Push-pull'},
 'bridge':{'pwm':'Hard-switched PWM','shift':'Phase-shifted'},
 'boost':{'single':'Step-up'}, 'bb':{'single':'Inverting'},
 'fly':{'single':'Single switch + RCD','two':'Two-switch'}}
SECONDARIES={'center':'Center tap','doubler':'Current doubler'}
DEVICES=('Diode','MOSFET','GaN FET')
CAP_TYPES=('Bulk','Ceramic','Polymer','Tantalum','Aluminum','Film')
OPTIONS={'input':'Input LC filter','input_rc':'Input RC damping','post':'Second LC stage',
         'parallel':'Resistor across Lf','rc1':'RC at first bank','rc2':'RC at load bank',
         'blocking':'DC blocking capacitor','resonant':'Primary series inductor',
         'clamp_rc':'Clamp RC damping'}
ADD={**OPTIONS,'bank':'Parallel capacitor at C1','bank2':'Parallel capacitor at Cf'}
CHAPTERS={'buck':'1–15','forward':'18','push':'20','bridge':'20','boost':'22','bb':'23','fly':'24'}
MAX_BANK=12
DEF_ROT={'two':.7,'reset':.7,'clamp':.5}

def chapter(d):
    primary='17' if d['phases']>1 else '19' if d['variant']=='clamp' else CHAPTERS[d['top']]
    chapters=[primary]
    if 'post' in d['options']:chapters.append('16')
    if any(p['type']!='Diode' for k,p in d['parts'].items() if k.startswith('d')):chapters.append('21')
    if 'input' in d['options'] or d['parts']['load']['type']=='Constant power':chapters.append('25')
    return ', '.join(chapters)

def descriptor(d):
    t=d['top']
    pieces=[NAMES[t]]
    if d['phases']>1: pieces.append(str(d['phases'])+' phases')
    elif len(VARIANTS[t])>1: pieces.append(VARIANTS[t][d['variant']])
    if t in BRIDGES: pieces.append(SECONDARIES[d['secondary']])
    return ' · '.join(pieces)

def allowed(t,v):
    keys=['input','input_rc','rc1']
    if t in DIRECT: keys+=['post','parallel','rc2']
    if v=='clamp': keys+=['clamp_rc']
    if t=='bridge': keys+=['blocking','resonant']
    return keys

def normalized(t,v,options):
    chosen=set(options)
    if 'input' not in chosen: chosen.discard('input_rc')
    if 'post' not in chosen: chosen-= {'rc2','parallel'}
    return [k for k in OPTIONS if k in chosen and k in allowed(t,v)]

def counts(t,v,n,secondary):
    # Primary switches, output rectifiers, main inductors.
    if t=='buck': return n,n,n
    if t=='forward': return (1 if v=='reset' else 2),2,1
    if t in BRIDGES: return (2 if t=='push' else 4),2,(2 if secondary=='doubler' else 1)
    if t=='fly': return (2 if v=='two' else 1),1,0
    return 1,1,1

def bank(d,second=False):
    return [('cf' if second else 'c')+str(i+1) for i in range(d['counts'][int(second)])]

def compatible_adds(d):
    keys=allowed(d['top'],d['variant'])
    opts=d['options']
    return [k for k in keys if k not in opts and not
            (k=='input_rc' and 'input' not in opts or k in ('parallel','rc2') and 'post' not in opts)] + [
            item for i,item in enumerate(['bank','bank2']) if 0<d['counts'][i]<MAX_BANK]

def cap(uf,esr,kind='Bulk'):
    return {'type':kind,'uf':uf,'esr':esr,'qty':1,'esl':0.0}
def inductor(uh,dcr=0.0):
    return {'uh':uh,'dcr':dcr}
def device(typ):
    if typ not in DEVICES: raise ValueError('Unknown rectifier type.')
    return {'type':typ,'ron':4.0,'vf':0.5,'rf':10.0,'dead':20.0}
def rc(r,c):
    return {'ohm':r,'uf':c}

def make(top='buck',variant=None,phases=1,secondary='center',rect='Diode',options=(),banks=(1,1)):
    """Create a self-contained editable power stage using book-inspired starting values."""
    t=top
    if t not in NAMES: raise ValueError('Unknown converter')
    v=variant or next(iter(VARIANTS[t]))
    if v not in VARIANTS[t]: raise ValueError('Invalid variant')
    n=phases if v=='multi' else 1
    if v=='multi' and n==1: n=4
    sec=secondary if t in BRIDGES else 'center'
    opt=normalized(t,v,options)
    b1,b2=banks
    if 'post' not in opt: b2=0
    if sec not in SECONDARIES or not (1<=n<=12 and 1<=b1<=MAX_BANK and 0<=b2<=MAX_BANK):
        raise ValueError('Check phase count, rectification and bank sizes.')
    if 'post' in opt and not b2: b2=1
    p={}
    d={'format':FORMAT,'title':NAMES[t]+' design','top':t,'variant':v,'phases':n,'secondary':sec,
       'options':opt,'counts':[b1,b2],'parts':p,'loop':None}
    vg,vo,io,fs,uh,uf,esr,ri,se={
       'buck':(11,5,5,50,37.5,400,20,.33,26.4) if n==1 else (5,.8,40,500,.33,1500,1,.05,0),
       'forward':(22,5,10,200,6.8,470,8,.1,47 if v=='clamp' else 22),
       'push':(22,5,10,200,6.8,470,8,.2,22),'bridge':(22,5,10,200,6.8,470,8,.2,22),
       'boost':(22,48,2,200,47,200,12,.1,22),'bb':(22,28,1.5,200,56,150,15,.1,22),
       'fly':(22,12,2,200,0,220,10,.1,22)
       }[t]
    p['vg']={'v':vg}
    p['load']={'vo':vo,'io':io,'type':'Resistive','watts':vo*io}
    p['control']={'mode':'Peak current mode','fs':fs,'ri':ri,'se':se,'td':0,'tb':0,
                  'limit':.48 if t=='forward' and v=='two' else .9,'sense':'Load'}
    p['control']['tf']=0
    if t in ('forward','push','bridge'):p['control'].update(vsd=2.,rsd=20.)
    if t in BRIDGES: p['control']['skew']=0
    if t in ISOLATED:
        if t=='fly':
            turns=1 if v=='two' else 2/3
            lm,ll=(36,360) if v=='two' else (60,600)
        elif t=='forward':
            turns,lm,ll=DEF_ROT[v],250,(60 if v=='clamp' else 100)
        else:
            turns,lm,ll=(.75,250,120) if sec=='doubler' else (.375,250,30)
            if sec=='doubler': uh=22
        p['xfmr']={'n':turns,'lm':lm,'llk':ll,'rp':0,'rs':0}
        if v=='reset': p['xfmr']['nr']=1.0
    if v=='reset' or v=='two': p['reset']={'vf':.55,'rf':12}
    if v=='clamp': p['clamp']={'uf':.1,'esr':10}
    if t=='fly' and v=='single': p['clamp']={'uf':.1,'ohm':1000,'vf':.55}
    nq,nd,nl=counts(t,v,n,sec)
    for i in range(1,nq+1):
        p['q'+str(i)]={'type':'MOSFET','ron':8,'dead':30}
    for i in range(1,nd+1): p['d'+str(i)]=device(rect)
    for i in range(1,nl+1): p['l'+str(i)]=inductor(uh)
    for j in (0,1):
        for i,k in enumerate(bank(d,j)):
            p[k]=(cap(100,5) if j else cap(uf,esr)) if not i else cap(22,3,'Ceramic')
    blocks={'input':{'lg':inductor(6.8,12),'cg':cap(20,3,'Ceramic')},
            'input_rc':{'input_rc':rc(1.5,82)},'post':{'lf':inductor(1,3)},
            'parallel':{'parallel':{'ohm':1.2}},'rc1':{'rc1':rc(.1,220)},
            'rc2':{'rc2':rc(.1,220)},'clamp_rc':{'clamp_rc':rc(39,1)},
            'blocking':{'blocking':{'uf':22,'esr':0}},'resonant':{'resonant':inductor(1)}}
    for k in opt: p.update(blocks[k])
    return d

def transform(old,**change):
    """Keep the user's compatible values when changing the architecture."""
    t=change.get('top',old['top'])
    v=change.get('variant',old['variant'] if t==old['top'] else None)
    args=dict(top=t,variant=v,phases=old['phases'],secondary=old['secondary'],
              rect=old['parts']['d1']['type'],options=old['options'],banks=old['counts'])
    args.update(change)
    new=make(**args)
    if t!=old['top']: return new
    new['title']=old['title']
    new['loop']=deepcopy(old.get('loop'))
    oldp=old['parts']
    for k,a in new['parts'].items():
        use=k
        if use not in oldp and re.fullmatch('[qdl][0-9]+',k) and t=='buck':
            use=k[0]+'1'
        if use in oldp:
            for prop in a:
                if prop in oldp[use]:
                    if prop=='type' and re.fullmatch('d[0-9]+',k) and 'rect' in change:continue
                    a[prop]=deepcopy(oldp[use][prop])
    if 'post' not in new['options']: new['parts']['control']['sense']='Load'
    return new

def toggle(d,k,enable):
    if k not in OPTIONS: raise ValueError('Unknown network')
    opts=set(d['options'])
    if enable: opts.add(k)
    else: opts.discard(k)
    return transform(d,options=opts)

def insert_cap(d,second=False):
    count=d['counts'].copy()
    j=int(second)
    if not 0<count[j]<MAX_BANK: raise ValueError('Capacitor bank unavailable or full')
    count[j]+=1
    new=transform(d,banks=count)
    return new,bank(new,second)[-1]

def remove_cap(d,key):
    second=key.startswith('cf')
    keys=bank(d,second)
    if len(keys)<2 or key not in keys: raise ValueError('Keep one branch in each output bank')
    vals=[d['parts'][k] for k in keys if k!=key]
    count=d['counts'].copy()
    count[int(second)]-=1
    new=transform(d,banks=count)
    for k,p in zip(bank(new,second),vals):new['parts'][k]=deepcopy(p)
    return new

def remove_key(d,k):
    if k in ('lg','cg'): return 'input'
    if k=='lf': return 'post'
    if k in OPTIONS: return k
    if re.fullmatch('cf?[0-9]+',k) and len(bank(d,k.startswith('cf')))>1:return 'cap'
    return None

LABELS={'control':'PWM control','vg':'Vg  ·  DC source','load':'Load  ·  Output target',
        'xfmr':'T1  ·  Transformer','lg':'Lg  ·  Input inductor','cg':'Cg  ·  Input capacitor',
        'lf':'Lf  ·  Filter inductor','parallel':'R  ·  Across Lf','reset':'Reset diodes',
        'blocking':'Cb  ·  DC blocking','resonant':'Lr  ·  Primary series','rc1':'RC  ·  First bank',
        'rc2':'RC  ·  Load bank','input_rc':'RC  ·  Input damping','clamp_rc':'RC  ·  Clamp damping'}

def label(d,k):
    if k in LABELS:return LABELS[k]
    if k=='clamp':return 'RCD clamp' if d['top']=='fly' else 'Ccl  ·  Clamp capacitor'
    if k.startswith('cf'):return 'Cf'+k[2:]+'  ·  Load bank'
    if k.startswith('c'):return k.upper()+'  ·  First bank'
    if k.startswith('l'):return k.upper()+'  ·  Inductor'
    if k.startswith('d'):return ('D' if d['parts'][k]['type']=='Diode' else 'SR')+k[1:]+'  ·  Rectifier'
    return k.upper()+'  ·  Primary switch' if d['top'] in ISOLATED else k.upper()+'  ·  Power switch'

FIELDS={'v':('Input voltage','V'),'vo':('Output voltage','V'),'io':('Output current','A'),
 'watts':('Load power','W'),'type':('Device type',''),'mode':('Control law',''),
 'fs':('Clock frequency','kHz'),'ri':('Sense gain','V/A'),'se':('External ramp','kV/s'),
 'td':('Turn-off delay','ns'),'tb':('Blanking','ns'),'limit':('Duty limit','ratio'),
 'tf':('Sense filter time constant','ns'),'vsd':('Gate-off reverse drop','V'),'rsd':('Gate-off resistance','mΩ'),
 'sense':('Feedback tap',''),'skew':('Timing skew','ns'),'n':('Turns Ns/Np','ratio'),
 'nr':('Reset Nr/Np','ratio'),'lm':('Magnetizing L','µH'),'llk':('Leakage L','nH'),
 'rp':('Primary DCR','mΩ'),'rs':('Secondary DCR','mΩ'),'rf':('Slope resistance','mΩ'),
 'ron':('On-resistance','mΩ'),'vf':('Forward drop','V'),'dead':('Dead time','ns'),
 'ohm':('Resistance','Ω'),'uf':('Capacitance','µF'),'qty':('Quantity','pcs'),
 'esr':('ESR','mΩ'),'esl':('ESL','nH'),'uh':('Inductance','µH'),'dcr':('DCR','mΩ')}

def choices(d,k,field):
    if field=='type':
        if k=='load':return ('Resistive','Constant power','Constant current')
        if k.startswith('c'):return CAP_TYPES
        if k.startswith('q'):return DEVICES[1:]
        return DEVICES
    if field=='mode':return ('Peak current mode','Voltage mode')
    if field=='sense':return ('Load','First bank','Split') if 'post' in d['options'] else ('Load',)
    return None

def check_value(d,k,f,v):
    opts=choices(d,k,f)
    if opts:
        if v not in opts:raise ValueError('Invalid '+FIELDS[f][0])
        return v
    msg=FIELDS[f][0]
    if type(v) not in (int,float) or not math.isfinite(v) or abs(v)>1e12:raise ValueError(msg+' must be a finite number in range.')
    if f=='qty' and (type(v)!=int or v<1 or v>100000):raise ValueError('Use a whole quantity from 1 to 100000.')
    if f=='limit' and not 0<v<=1:raise ValueError('Duty limit must be above zero and at most 1.')
    if f in ('v','io','watts','vo','fs','ri','limit','n','nr','lm','ohm','uf','uh') and v<1e-12:
        raise ValueError(msg+' must be positive.')
    if f!='skew' and v<0:raise ValueError(msg+' cannot be negative.')
    return v

def validate(d):
    if type(d)!=dict or d.get('format')!=FORMAT:raise ValueError('Expected a Converter Studio project.')
    try:
        if type(d['title'])!=str or not 1<=len(d['title'])<=100 or not d['title'].isprintable():
            raise ValueError('Invalid design title')
        if type(d['phases'])!=int or type(d['counts'])!=list or len(d['counts'])!=2 or any(type(i)!=int for i in d['counts']):
            raise ValueError('Invalid bank or phase count.')
        if type(d['options'])!=list or any(type(k)!=str for k in d['options']):raise ValueError('Invalid options.')
        base=make(d['top'],d['variant'],d['phases'],d['secondary'],options=d['options'],banks=d['counts'])
        if set(d)!=set(base) or any(d[k]!=base[k] for k in base if k not in ('parts','title','loop')):
            raise ValueError('Incompatible options in design.')
        p=d['parts']
        if type(p)!=dict or set(p)!=set(base['parts']):raise ValueError('The parts do not match the topology.')
        for k,part in p.items():
            if type(part)!=dict or set(part)!=set(base['parts'][k]):raise ValueError('Check component '+k)
            for f,x in part.items():check_value(d,k,f,x)
        from loop_settings import stored
        stored(d)
    except (KeyError,TypeError,OverflowError) as err:
        raise ValueError('Incomplete or malformed project.') from err
    return d

def save_file(path,text):
    path=Path(path)
    fd,name=tempfile.mkstemp(dir=path.parent,prefix='.cs-')
    try:
        with os.fdopen(fd,'w',encoding='utf-8',newline='') as f:
            f.write(text)
        os.replace(name,path)
    finally:
        if os.path.exists(name):os.unlink(name)

def save_project(path,d):
    from loop_settings import refresh_bias
    saved=refresh_bias(validate(d))
    save_file(path,json.dumps(saved,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
    return saved

def read_project(path):
    if Path(path).stat().st_size>1000000: raise ValueError('The project exceeds 1 MB.')
    d=json.loads(Path(path).read_text(encoding='utf-8-sig'))
    if type(d)==dict and d.get('format')=='converter-studio/1':
        # Preserve all original settings. No changes are written until the user saves.
        try:
            ctrl=d['parts']['control']
            ctrl.setdefault('tf',0)
            if d['top'] in ('forward','push','bridge'):
                ctrl.setdefault('vsd',2.)
                ctrl.setdefault('rsd',20.)
            d['format']='converter-studio/2'
        except (AttributeError,KeyError,TypeError) as exc:
            raise ValueError('Incomplete v0.1 project.') from exc
    if type(d)==dict and d.get('format')=='converter-studio/2':
        d['format']=FORMAT
        d.setdefault('loop',None)
    from loop_settings import refresh_bias
    return refresh_bias(validate(d))

def fields(d,k,kind=None,mode=None):
    """Parameters in use. The project also keeps defaults for alternate devices."""
    part=d['parts'][k]
    keys=list(part)
    if k=='control':
        if (mode or part['mode'])=='Voltage mode':
            keys=[f for f in keys if f not in ('ri','se','tb','tf')]
    elif k=='load':
        keys.remove('io' if (kind or part['type'])=='Constant power' else 'watts')
    elif re.fullmatch('d[0-9]+',k):
        keys=['type','vf','rf'] if (kind or part['type'])=='Diode' else ['type','ron','dead']
    return keys

def schedule(d):
    import io
    s=io.StringIO()
    writer=csv.writer(s)
    from provenance import design_id
    identity=design_id(d)
    scope='Power stage only'
    controller='None' if not d.get('loop') else 'TL431' if 'opto' in d['loop'] else 'Type II'
    writer.writerow(['ID','Component','Parameter','Value','Unit','Active','Scope','Design ID','Applied controller','Version'])
    for k,p in d['parts'].items():
        active=fields(d,k)
        for f,val in p.items():
            writer.writerow([k,label(d,k),FIELDS[f][0],val,FIELDS[f][1],'Yes' if f in active else 'No',scope,identity,controller,VERSION])
    return '\ufeff'+s.getvalue()

