"""Single source of display units for the UI, exports, and reference checks."""
import csv
import io
import math
import design

# Keys not present for a selected topology are hidden.
GROUPS = [
('Operating point',[
 ('Vsource','Source before filter','V'),('Vg','Converter input','V'),('Vo','First bank DC','V'),
 ('VL','Output target','V'),('Io','Load current','A'),('Po','Output power','W'),('R','Effective load','Ω'),
 ('iin_avg','Mean input current','A'),('Fs','Comparator clock','kHz',1e-3),('Fdevice','Primary switch rate','kHz',1e-3)]),
('Timing',[
 ('D','Duty ratio D',''),('De','Effective duty De',''),('Ds','Falling interval Ds',''),('idle','Zero-current interval',''),
 ('Ts','Clock period','µs',1e6),('ton','Power pulse D × Ts','µs',1e6),('trip','Trip after clock','µs',1e6),
 ('Dcmd','Comparator duty',''),('limit','Controller limit',''),('headroom','Time to duty limit','ns',1e9),
 ('blank','Time past blanking','ns',1e9),('tc','Commutation time','ns',1e9),('tc2','Turn-on commutation','ns',1e9),
 ('Dreset','Reset duty limit',''),('reset_margin','Time left after reset','ns',1e9)]),
('Current and ripple',[
 ('Ipk','Inductor peak','A'),('Iv','Inductor valley','A'),('dIL','Inductor ripple p-p','A'),
 ('Iocrit','CCM boundary at load','A'),('IL','Mean inductor current','A'),('isum_pp','Summed ripple p-p','A'),
 ('vout_pp','Output ripple p-p','mV',1e3),('ic_rms','First bank RMS','A'),
 ('v1_pp','First bank ripple p-p','mV',1e3),('iin_ac_rms','AC input RMS','A'),('vin_pp','Input ripple p-p','mV',1e3)]),
('Converter voltages',[
 ('Von','On-state voltage on L','V'),('Voff','Off-state magnitude on L','V'),
 ('Vap','Applied voltage sum','V'),('Vdt','Gate-off contribution','mV',1e3),
 ('Vsw','Switch blocking','V'),('Vrr','Rectifier blocking','V'),('Vor','Reflected output','V')]),
('Magnetics and clamp',[
 ('Ip','Primary peak','A'),('Im','Magnetizing peak','A'),('Imv','Magnetizing valley','A'),
 ('Imp','Magnetizing peak','A'),('Vcl','Clamp above input','V'),('Dcl','Clamp interval',''),
 ('fr','Clamp resonance','kHz',1e-3),('fcl','Clamp corner','kHz',1e-3),('Icl','Mean clamp current','A'),
 ('Pcl','Clamp dissipation','W'),('Pret','Power returned','W')]),
('Peak current control',[
 ('Vc','Comparator command','V'),('Sn','Sensed rising slope','kV/s',.001),('Sf','Falling slope magnitude','kV/s',.001),
 ('Se','External ramp','kV/s',.001),('Sm','Magnetizing slope','kV/s',.001),('Sr','Reset slope','kV/s',.001),
 ('mc','Ramp factor mc',''),('mcDp','Normalized slope',''),('mS','Combined slope mS',''),
 ('mm','Magnetizing term mm',''),('Qp','Sampling pair Qp',''),('Kdc','Book DC estimate','V/V'),
 ('Gvc0','Plant gain at DC','V/V'),('wrz','RHP zero','kHz',1/(2e3*math.pi)),
 ('wp','Output pole','Hz',1/(2*math.pi)),('wz','ESR zero','kHz',1/(2e3*math.pi)),
 ('kpk','Packet current ratio','A/A'),('Kinf','Fast current fraction','')]),
('Filter network',[
 ('ff','Undamped output LC','kHz',1e-3),('Qf','Peak |Vo / V1|','V/V'),('fQf','Output filter peak','kHz',1e-3),
 ('fg','Undamped input LC','kHz',1e-3),('Zpk','Peak source impedance','Ω'),('fpk','Input filter peak','kHz',1e-3)])]
EXTRA=[('ccm','Continuous conduction',''),('rev','Reversal at gate-off',''),('exact_D','Exact duty',''),
       ('Gvc15k_dB','Plant gain at 15 kHz','dB'),('exact_Q1_blocking','Exact Q1 peak','V'),
       ('exact_Q1_rms','Exact Q1 RMS','A')]
META={k:(name,unit,*scale) for _,items in GROUPS+[('',EXTRA)] for k,name,unit,*scale in items}

def quantity(key,d):
    name,unit,*scale=META.get(key,(key,''))
    suffix=key.split('_')[-1]
    if key not in META and suffix in ('peak','rms','blocking','mean'):
        name=key.rsplit('_',1)[0]+' '+dict(peak='peak',rms='RMS',blocking='blocking',mean='average')[suffix]
        unit='V' if suffix=='blocking' else 'A'
    if d['top']=='fly':
        name={'IL':'Mean current, secondary ref.','Ipk':'Magnetizing peak','Iv':'Magnetizing valley',
              'dIL':'Magnetizing ripple p-p','tc':'Turn-off commutation','Von':'On voltage on Lm',
              'Voff':'Off magnitude on Lm','Ds':'Secondary interval Ds'}.get(key,name)
    if d['top']=='bb' and key=='VL':name='Output magnitude'
    if d['top'] in design.BRIDGES and key=='mc':name='Net slope mS − mm'
    if d['phases']>1 or d['secondary']=='doubler':
        name={'Ipk':'Peak per inductor','Iv':'Valley per inductor','dIL':'Ripple per inductor'}.get(key,name)
    if d['variant']=='shift' and key=='D':name='Phase-shift duty D'
    if key=='Vo' and 'lf' not in d['parts']:name='Model output magnitude'
    return name,unit,scale[0] if scale else 1.

def display(d,key,x,digits=6,unit=True):
    if x is None:return '—'
    if isinstance(x,bool):return 'Yes' if x else 'No'
    _,symbol,factor=quantity(key,d)
    return f'{float(x)*factor:.{digits}g}'+(' '+symbol if unit and symbol else '')

def groups(d,result):
    for title,items in GROUPS:
        keys=[]
        for k,*_ in items:
            if k not in result.values:continue
            if k=='Vo' and 'lf' not in d['parts']:continue
            if k=='isum_pp' and d['phases']==1 and d['secondary']!='doubler':continue
            if k=='Gvc0' and ('Kdc' in result.values or 'parallel' in d['parts'] or d['parts']['load']['type']!='Resistive'):continue
            if k in ('Kdc','wp','wz','wrz') and d['parts']['load']['type']!='Resistive':continue
            if k=='Vdt' and d['parts']['d1']['type']=='Diode':continue
            keys.append(k)
        if keys:yield title,keys

def report_csv(d,r,comparison=None):
    s=io.StringIO()
    w=csv.writer(s)
    w.writerow(['Design',d['title'],design.descriptor(d),'Converter Studio '+design.VERSION])
    from provenance import design_id
    w.writerow(['Scope','Power stage only','Design ID',design_id(d)])
    w.writerow(['Model',r.method,r.mode])
    w.writerow(['Group','Quantity','Value','Unit','Key'])
    for title,keys in groups(d,r):
        for key in keys:
            name,unit,scale=quantity(key,d)
            w.writerow([title,name,float(r.values[key])*scale,unit,key])
    w.writerow([])
    w.writerow(['Component','Peak |I| (A)','RMS (A)','Signed mean (A)','Nominal blocking (V)'])
    for x in r.wave.stresses:w.writerow([x.part,x.peak,x.rms,x.mean,x.blocking])
    w.writerow([])
    if comparison:
        data,details=comparison
        w.writerow(['Quantity','Nominal','Exact event model','Nominal minus exact','Unit'])
        for key,x in data.items():
            name,unit,scale=quantity(key,d)
            left=r.values.get(key)
            w.writerow([name,'' if left is None else left*scale,x*scale,'' if left is None else (left-x)*scale,unit])
        for detail in details:w.writerow(['Comparison notes',detail])
        w.writerow([])
    for item in r.alerts:w.writerow(['Caution',item])
    for item in r.notes:w.writerow(['Model scope',item])
    w.writerow([])
    w.writerows(csv.reader(io.StringIO(design.schedule(d).lstrip('\ufeff'))))
    return '\ufeff'+s.getvalue()
