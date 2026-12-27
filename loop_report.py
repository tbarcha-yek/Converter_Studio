"""Portable CSV for solved voltage-loop designs and sampled plot data."""
from io import StringIO
import csv
import design
from loop_settings import TAPS
from provenance import design_id


_SIGNALS={
    'Zo': 'Output voltage per ampere injected into the load node',
    'Gvg': 'Output voltage per volt of line perturbation',
    'Zin': 'Source voltage per ampere drawn from the source',
    'A': 'Compensator gain. Inversion is represented at the feedback summer',
    'Tv': 'Ordinary voltage-loop return ratio at the control port, current loop closed',
    'Tm': 'Analyzer at the control port, ordinary return ratio and folded response',
    'feed': 'Whole return ratio and injections with the other feedback path closed',
    'paths': 'Whole return ratio and contributions of the LED and divider paths',
}


def report(result, plot=None, curves=None, *, channel=None, applied=None):
    s=StringIO()
    w=csv.writer(s)
    w.writerow(['Section','Parameter','Value','Unit','Details'])
    def put(section,key,value,unit='',extra=''):
        w.writerow([section,key,value,unit,extra])
    d,p,m=result.design,result.params,result.metrics
    v=result.r.values
    put('Design','Studio version',design.VERSION)
    put('Design','Design ID',design_id(d))
    put('Design','Controller state','Calculated' if applied is None else 'Applied' if applied else 'Preview')
    put('Design','Power stage',design.descriptor(d))
    put('Design','Source',d['parts']['vg']['v'],'V')
    put('Design','Converter input',v['Vg'],'V')
    put('Design','Output',-v['VL'] if d['top']=='bb' else v['VL'],'V')
    put('Design','Load',v['Io'],'A',d['parts']['load']['type'])
    put('Design','Operating model',result.r.method)
    put('Design','Family',d['top'],'',d['variant'])
    put('Design','Clock',result.r.values['Fs'],'Hz')
    put('Design','Conduction',result.r.mode)
    put('Design','Sense',TAPS[p['sense']])
    if plot is not None:
        channel=channel or ('A' if plot.title=='A(s)' else plot.title)
        put('Response','Channel',channel,plot.unit,_SIGNALS.get(channel,''))
        put('Response','Traces',' / '.join(curves))
        put('Response','dB reference',1,plot.unit,'20 log10 of relative magnitude')
        put('Response','Output convention','Negative rail magnitude' if d['top']=='bb' else 'Positive rail')
        if channel=='Gvg' and 'lg' in d['parts']:
            put('Response','Line injection','Switching at source, analytical at converter input')
    elif channel:
        put('Response','View',channel)
    put('Stability','Classification',m.get('status','Unverified'))
    put('Stability','Crossover source','Tv' if 'Tv' in result.series else 'Analytical')
    if m.get('dominant') is not None:
        put('Stability','Dominant multiplier real',m['dominant'].real)
        put('Stability','Dominant multiplier imaginary',m['dominant'].imag)
    for key,unit in [('wi','rad/s'),('fz','Hz'),('fp','Hz'),('target','Hz'),('pm','°'),('tau','s'),('k','')]:
        if key in ('tau','k') and p['sense']!='split':continue
        put('Controller',key,p[key],unit,'Design target only' if key in ('target','pm') else '')
    if result.opto:
        put('Optocoupler','CTR',p['opto']['CTR'],'×')
        for key,unit in [('led_i','A'),('kp',''),('vk','V'),('rd','Ω'),('pin','V'),('ik','A'),('ic','A'),('rlmax','Ω')]:
            put('Optocoupler',key,m[key],unit)
    for key,num in result.parts.items():
        put('Components',key.upper(),num,'Ω' if key.startswith('r') else 'F')
    for key,unit in [('stable',''),('radius',''),('min_real',''),('fc','Hz'),('pm','°'),
                     ('tm_fc','Hz'),('tm_pm','°'),('gm','dB'),('fgm','Hz'),('lower','×'),('upper','×')]:
        put('Stability',key,m[key],unit,'Unresolved' if m[key] is None else
            'No lower crossing found to ×0.001' if key=='lower' and m[key]==0 else '')
    for key in ('tv_half_db','tm_half_db','tstar_half_db'):
        if key in m:put('Half clock',key,m[key],'dB')
    if 'se_min' in m:put('Stability','Period-doubling ramp threshold',m['se_min'],'V/s')
    for i,(hz,db) in enumerate(result.reserves,1):
        put('Analytical','Phase crossing '+str(i),hz,'Hz')
        put('Analytical','Gain margin '+str(i),db,'dB')
    for name,points in result.crossings.items():
        for i,(hz,pm,direction) in enumerate(points,1):
            put(name,'Crossing '+str(i),hz,'Hz',direction)
            put(name,'Phase margin '+str(i),pm,'°')
    for i,z in enumerate(m['multipliers'],1):
        put('Multiplier '+str(i),'Real',z.real)
        put('Multiplier '+str(i),'Imaginary',z.imag)
        put('Multiplier '+str(i),'Magnitude',abs(z))
    for note in result.notes:put('Notes','',None,'',note)
    if plot is not None:
        w.writerow([])
        unit=plot.unit
        w.writerow(['Frequency (Hz)']+[f'{channel} {name} {k}' for name in curves for k in
                     [f'real ({unit})',f'imaginary ({unit})',f'magnitude (dB re 1 {unit})','phase (°)']])
        for i,f in enumerate(result.hz):
            line=[f]
            for key,z in curves.items():
                db,ph=plot.series[key]
                line.extend([z[i].real,z[i].imag,db[i],ph[i]])
            w.writerow(line)
    return '\ufeff'+s.getvalue()
