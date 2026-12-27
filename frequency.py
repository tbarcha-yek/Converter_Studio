"""Frequency-domain models for the solved, voltage-loop-open converter."""
from dataclasses import dataclass
import csv
import io
import math
import warnings
import numpy as np

import pcm_models as pcm
from event_response import event_curve, event_note, event_options
from symbolic import transfer

CHANNELS = {
    'Gvc':'Control to output', 'Gvg':'Line to output', 'Zo':'Output impedance',
    'Zin':'Input impedance', 'Ti':'Current-loop gain', 'Hs':'Input filter gain',
    'Zs':'Source impedance',
}
UNITS = {'Gvc':'V/V','Gvg':'V/V','Zo':'Ω','Zin':'Ω','Ti':'1','Hs':'V/V','Zs':'Ω'}
LABELS = {'pocket':'Analytical', 'refined':'Refined', 'exact':'Exact'}
RATIOS = {'Gvc':'Output voltage / command voltage','Gvg':'Output voltage / line voltage',
          'Zo':'Output voltage / current injected at load','Zin':'Source voltage / input current',
          'Ti':'Return ratio at the duty injection point',
          'Hs':'Open-circuit filter output / source voltage',
          'Zs':'Filter impedance seen by the converter'}


def channels(d,r):
    m=r.model
    items=['Gvc','Gvg','Zo','Zin']
    if type(m) is pcm.Buck and m.ccm and m.N==1 and m.Lf is None and m.td==0:
        items.append('Ti')
    if 'lg' in d['parts']:
        items+=['Hs','Zs']
    return {k:k+'   ·   '+CHANNELS[k] for k in items}


def methods(d,r,ch,at='load'):
    if ch not in channels(d,r):
        return {}
    if ch in ('Hs','Zs','Ti'):
        return {'pocket':'Analytical'}
    m=r.model
    allowed={}
    analytical = (d['top']=='buck' and m.ccm if ch=='Zin'
                  else m.ccm or not isinstance(m,pcm.Boost))
    if analytical:
        allowed['pocket']='Analytical'
        if isinstance(m,(pcm.Buck,pcm.Forward)) and m.ccm:
            allowed['refined']='Refined'
    if not event_options(d,r,at)[ch]:
        allowed['exact']='Exact'
    return allowed


def combinations(d,r,ch,at='load'):
    names=methods(d,r,ch,at)
    result={(k,):v for k,v in names.items()}
    if 'pocket' in names and 'exact' in names:
        result['pocket','exact']='Analytical + exact'
    if 'refined' in names:
        result['pocket','refined']='Analytical + refined'
    if len(names)==3:
        result['pocket','exact','refined']='All three models'
    return result


def explanation(d,r,ch,models,at='load'):
    p=d['parts']
    if not models:
        return event_options(d,r,at).get(ch,'No compatible model for this configuration.')
    if ch in ('Hs','Zs'):
        return 'Unloaded input network. The converter is disconnected.'
    if ch=='Zin' and d['top']=='buck' and r.model.ccm:
        port='Upstream of the input filter.' if 'lg' in p else 'At the converter input.'
        if models==('exact',):
            return port+' Switching response, voltage loop open.'
        return port+' Voltage loop open. Analytical and refined average the input pulses (§25.2).'
    if 'lg' in p:
        if models==('exact',):
            return 'Exact includes the input filter and source resistance. Voltage loop open.'
        if 'exact' in models:
            return 'Analytical and refined curves use the stage input. Exact includes the input filter and source.'
        return ('Stage response only. Choose Exact for the complete circuit with the input filter.'
                if 'exact' in methods(d,r,ch,at) else 'Stage response only. This transfer excludes the input filter.')
    if d['top'] in ('boost','bb') and not r.model.ccm:
        return 'DCM uses the switching model only. The CCM expression is outside its range.'
    if 'blocking' in p and models!=('exact',):
        return 'The analytical curve omits the DC blocking capacitor.'+(' Exact includes its dynamics.' if 'exact' in models else '')
    if d['top']=='bb' and ch!='Zin':
        return 'Output is the positive magnitude of the negative rail, following Chapter 23.'
    if ch in ('Ti','Zin'):
        return RATIOS[ch]+'. Voltage loop open.'
    if models==('exact',):
        return 'Periodic switching solution at the injected frequency. Voltage loop open.'
    if at=='first':
        return 'Measuring the first bank. The current injection for Zo stays at the load.'
    return RATIOS[ch]+'. Voltage loop open.'


def frequency_grid(start, stop, count, fs, bridge=False):
    """Logarithmic grid, with one-sided samples around sampling singularities."""
    if not (math.isfinite(start) and math.isfinite(stop) and 0 < start < stop):
        raise ValueError('Start must be positive and below stop. Use finite frequencies in Hz.')
    if not np.isfinite(stop/start) or not 1e-15<start<stop<1e20:
        raise ValueError('Use a range between 10⁻¹⁵ Hz and 10²⁰ Hz.')
    if stop/start < 1.0001:
        raise ValueError('Choose a wider interval to resolve the two endpoints.')
    if not 31<=count<=5001 or count!=int(count):
        raise ValueError('Choose 31 to 5001 frequency samples.')
    grid=np.geomspace(start,stop,int(count))
    step=fs/(2 if bridge else 1)
    if stop>=step:
        # The closed forms contain He at its poles. Do not present a
        # floating-point residue at exactly k Fs as a physical notch depth.
        harmonics=np.rint(grid/step)
        hit=(harmonics>0)&np.isclose(grid,step*harmonics,rtol=2e-13,atol=0.)
        extra=[]
        # Add samples close to harmonic notches even when no log sample lands
        # on them. Limit the insertions over very large requested spans.
        lo=max(1,math.ceil(start/step))
        hi=math.floor(stop/step)
        if hi-lo<60:
            for k in range(lo,hi+1):
                h=k*step
                for fraction in (1e-6,1e-4,.002,.01):
                    delta=min(step*fraction,(stop-start)/10)
                    extra.extend(x for x in (h-delta,h+delta) if start<=x<=stop)
        grid=np.unique(np.r_[grid[~hit],extra])
    if len(grid)<2 or np.any(np.diff(grid)<=0):
        raise ValueError('Choose a wider frequency interval or fewer samples.')
    return grid


def curve(d,r,ch,method,hz,at='load'):
    if method=='exact':
        return event_curve(d,r,ch,hz,at)
    values=transfer(d,r,ch,method,at).response(hz)
    if not np.all(np.isfinite(values)):
        raise ValueError('The transfer function is singular at a requested frequency.')
    return values


def feature(r,metric):
    """Chapter corner estimates. These are not roots of the full delay model."""
    m=r.model
    if metric=='kdc':
        return float(m.Kdc)
    if metric=='fp' and isinstance(m,pcm.Buck) and m.ccm:
        g=1/m.R+m.N*(m.Ts*(m.mcDp-.5)+m.td)/m.L
        return g/(math.tau*m.C*(1+m.Rc*g))
    if metric=='fz' and not hasattr(m,'wz'):
        return 1/(math.tau*m.C*m.Rc)
    return float(getattr(m,{'fp':'wp','fz':'wz','frz':'wrz'}[metric]))/math.tau


@dataclass
class Sweep:
    channel:str
    at:str
    hz:np.ndarray
    responses:dict
    notes:list
    title:str=''
    fs:float=0.

    def csv(self):
        from bode_view import bode_arrays
        arrays=bode_arrays(self.responses)
        dest=io.StringIO()
        w=csv.writer(dest)
        w.writerow(['Design','Response','Node','Clock (Hz)','Frequency (Hz)','Model',
                    'Reference unit','Real','Imaginary','Magnitude','Magnitude (dB)',
                    'Unwrapped phase (deg)','Scope'])
        for j,hz in enumerate(self.hz):
            for model,row in self.responses.items():
                z=row[j]
                db,ang=arrays[model]
                w.writerow([self.title,self.channel,self.at,self.fs,hz,model,UNITS[self.channel],
                            z.real,z.imag,abs(z),db[j] if z else '-inf',ang[j] if z else '',
                            ' '.join(self.notes)])
        return '\ufeff'+dest.getvalue()


def sweep(d,r,ch,models,at,start,stop,count,cancel=None):
    fs=r.values['Fs']
    hz=frequency_grid(start,stop,count,fs,d['top'] in ('bridge','push'))
    if ch in ('Zin','Hs','Zs'):
        at='source'
    node=at if at!='source' else 'load'
    out=Sweep(ch,at,hz,{},[explanation(d,r,ch,models,node)],d['title'],fs)
    if not models:
        raise ValueError(out.notes[0])
    with warnings.catch_warnings(record=True) as log:
        warnings.simplefilter('always')
        for key in models:
            if cancel is not None and key=='exact':
                chunks=[]
                for i in range(0,len(hz),80):
                    if cancel.is_set():
                        raise ValueError('Sweep cancelled.')
                    chunks.append(curve(d,r,ch,key,hz[i:i+80],node))
                data=np.concatenate(chunks)
            else:
                data=curve(d,r,ch,key,hz,node)
            out.responses[LABELS[key]]=data
        out.notes+=list(dict.fromkeys(str(w.message) for w in log if not issubclass(w.category,DeprecationWarning)))
    if 'exact' in models:
        out.notes.append(event_note(d,r,ch,node))
    if stop>fs/2:
        out.notes.append('Above half the clock rate only the injected-frequency response is shown. Sidebands and stability require separate analysis.')
    if any(x.get('esl',0.) for x in d['parts'].values()):
        out.notes.append('ESR is included. Capacitor ESL is omitted.')
    return out
