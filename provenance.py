"""Stable identifiers for cross-referencing an electrical design across exports."""
import hashlib
import json


def _number(value):
    # Reading JSON and editing the same field can turn 11 into 11.0.
    if isinstance(value, dict):
        return {k:_number(v) for k,v in value.items()}
    if isinstance(value, list):
        return [_number(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def design_id(d):
    """Fingerprint the component and controller settings, independent of UI state."""
    data={k:d[k] for k in ('top','variant','secondary','phases','parts')}
    loop=d.get('loop')
    if loop:
        # An optocoupler's equivalent Type II parameters change with bias.
        # Compare physical parts, not targets or cached equivalent values.
        if 'opto' in loop:
            data['loop']={'opto':loop['opto']}
        else:
            keys=['r1','wi','fz','fp']
            if d['parts']['control']['sense']=='Split':
                keys.extend(['k','tau'])
            data['loop']={k:loop[k] for k in keys}
    encoded=json.dumps(_number(data),sort_keys=True,separators=(',',':'),allow_nan=False)
    return hashlib.sha256(encoded.encode()).hexdigest()[:12]
