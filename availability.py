"""Fast advisory checks for the architecture chooser and schematic editor.

Use the same model constructors and channel eligibility rules as analysis. No
switching orbit, Bode sweep or compensator tuning runs during an edit. The DC
input is provisional until F5 iterates any input-filter voltage drop.
"""
from dataclasses import dataclass
from types import SimpleNamespace
import warnings

from loop_settings import feedback_issue,stored,DEFAULT,REVERSE


@dataclass(frozen=True)
class Availability:
    summary: str
    details: str
    limited: bool


def preflight(d):
    conflict=feedback_issue(d)
    try:
        from analysis import _base
        from event_response import event_options
        from frequency import methods,channels
        from loop_event import event_channels
        import numpy as np
    except ImportError:
        return Availability('Editor only',conflict or 'Install the analysis dependencies to check model support.',True)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore',RuntimeWarning)
            model,_,_=_base(d,d['parts']['vg']['v'],[])
        r=SimpleNamespace(model=model)
        plant=methods(d,r,'Gvc')
        current=channels(d,r)
        events=event_options(d,r)
        cfg=stored(d) or dict(DEFAULT,sense=REVERSE[d['parts']['control']['sense']])
        closed=event_channels(d,r,cfg)
    except (ValueError,ArithmeticError,RuntimeError,np.linalg.LinAlgError) as exc:
        return Availability('Check design',conflict or str(exc),True)
    reason=conflict or events['Gvc'] or closed['Tv']
    summary=('Controller conflict' if conflict else
             'Analytical only' if events['Gvc'] and 'pocket' in plant else
             'Check loop' if reason else 'Check model support')
    items=[]
    if reason:items.extend([reason,''])
    def add(label,available):
        items.append(label+'   ·   '+('Eligible' if available else 'Unavailable'))
    add('Analytical Gvc, Gvg and Zo','pocket' in plant)
    add('Refined feedforward','refined' in plant)
    add('Event plant',not events['Gvc'])
    add('Closed event loop and cycle stability',not reason)
    add('Analyzer injection Tm',not (reason or closed['Tm']))
    add('Current-loop injection Ti','Ti' in current)
    zin=methods(d,r,'Zin')
    add('Analytical Zin, open and closed','pocket' in zin and not conflict)
    add('Switching Zin, open','exact' in zin)
    add('Switching Zin, closed',not (reason or closed['Zin']))
    if closed['Zin'] and not reason:items.extend(['',closed['Zin']])
    if 'lg' in d['parts']:
        items.extend(['','Analytical plant and loop gains omit source-filter dynamics. Zin includes the filter at the bus.'])
    if 'blocking' in d['parts']:items.extend(['','Analytical curves omit blocking-capacitor dynamics.'])
    items.extend(['','This is a structural check at the entered line voltage. Press F5 to solve the operating point. A supported model can still fail to converge.'])
    return Availability(summary,'\n'.join(items),bool(reason))
