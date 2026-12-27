"""Linked magnitude and phase plots for converter frequency responses.

Complex input is already signed according to the selected book response.
A zero has -infinite dB and undefined phase. Neither trace crosses such a
sample. Frequency probes interpolate only within an uninterrupted run.
"""
import math
import re
from html import escape

import numpy as np

from ui import (tk, box, txt, ft, button, separator, INK, SUB, LINE, PAPER,
                WASH, TEAL, WARN)

_STYLES = ((TEAL, ()), ('#285bb0', (9, 6)), ('#ba501b', (2, 6)))
_FAINT = '#eaf0f3'
_STRONG = '#9ab3c1'
_MARK = '#9c5b23'
_CROSS = '#783f91'
_NEGATIVE = '#ad354d'
_GUIDE = '#6e8091'


def _runs(valid):
    """Slices of contiguous valid samples, including isolated points."""
    edges = np.flatnonzero(np.diff(np.r_[False, valid, False]))
    return (slice(i, j) for i, j in zip(edges[::2], edges[1::2]))


def bode_arrays(series):
    """Map each curve name to its (dB, unwrapped degrees) arrays, in input order.

    Establish the first curve's branch at its first nonzero frequency. Each
    overlay starts on the nearest branch at the first common finite sample.
    Subsequent turns are preserved, including physical lags beyond −180°.
    A NaN or a zero starts a new run, with no phase assigned in the gap.
    """
    result = {}
    reference = None
    for name, response in series.items():
        z = np.asarray(response, dtype=complex)
        if z.ndim != 1 or (reference is not None and z.shape != reference.shape):
            raise ValueError('Expected equal-length, one-dimensional response arrays.')
        if reference is None:
            reference = np.full(len(z), np.nan)
        with np.errstate(divide='ignore', invalid='ignore', over='ignore'):
            mag = 20 * np.log10(np.abs(z))
        mag[~np.isfinite(z)] = np.nan
        phase = np.full(len(z), np.nan)
        previous = None
        for run in _runs(np.isfinite(mag)):
            angles = np.degrees(np.angle(z[run]))
            # Prefer −180° at the negative real axis. Unwrap from there,
            # retaining a lead if the preceding phase was already positive.
            angles[angles >= 179.5] -= 360.
            angles = np.unwrap(angles, period=360.)
            together = np.flatnonzero(np.isfinite(reference[run]))
            if len(together):
                j = together[0]
                turns = round((reference[run][j] - angles[j]) / 360)
            elif previous is not None:
                turns = round((previous - angles[0]) / 360)
            else:
                turns = 0
            phase[run] = angles + 360 * turns
            previous = phase[run.stop - 1]
        valid = ~np.isfinite(reference)
        reference[valid] = phase[valid]
        result[name] = mag, phase
    return result


def _sample(logf, values, x):
    """Linear interpolation on the displayed axes, never across a gap."""
    j = int(np.searchsorted(logf, x))
    if j < len(logf) and logf[j] == x:
        return values[j]
    if j == 0 or j == len(logf):
        return values[0] if j == 0 else values[-1]
    if values[j] == values[j-1]:
        return values[j]
    if not (np.isfinite(values[j-1]) and np.isfinite(values[j])):
        return math.nan
    fraction = (x - logf[j-1]) / (logf[j] - logf[j-1])
    return values[j-1] + fraction * (values[j] - values[j-1])


def _parse_hz(text):
    token = re.fullmatch(r'\s*([+\-\d.eE]+)\s*([mkKMGµu]?)\s*(?:[Hh][Zz])?\s*', text)
    if not token:
        raise ValueError('Enter Hz, kHz or MHz.')
    suffix = {'': 1, 'm': 1e-3, 'µ': 1e-6, 'u': 1e-6, 'k': 1e3,
              'K': 1e3, 'M': 1e6, 'G': 1e9}
    return float(token[1]) * suffix[token[2]]


def _hz(hz, digits=5):
    for scale, prefix in ((1e9, 'G'), (1e6, 'M'), (1e3, 'k'), (1., ''), (1e-3, 'm'), (1e-6, 'µ')):
        if hz >= scale * (1-1e-12):
            return f'{hz/scale:.{digits}g} {prefix}Hz'
    return f'{hz:.{digits}g} Hz'


def _step(target, phase=False):
    if phase and 10 <= target <= 360:
        return next(v for v in (10, 15, 30, 45, 60, 90, 120, 180, 270, 360) if v >= target)
    decade = 10. ** math.floor(math.log10(target))
    return next(n*decade for n in (1, 2, 5, 10) if n*decade >= target)


def _vertical(arrays, height, phase):
    """Choose readable spacing and fixed margins for all curves on a panel."""
    parts = [y[np.isfinite(y)] for y in arrays if np.isfinite(y).any()]
    if not parts:
        return None
    lo, hi = min(float(y.min()) for y in parts), max(float(y.max()) for y in parts)
    center = (hi + lo)/2
    span = max(hi-lo, 10. if phase else 1.)
    step = _step(span * 1.15 / max(2, height/27), phase)
    bottom, top = center - .575*span, center + .575*span
    ticks = np.arange(math.ceil(bottom/step), math.floor(top/step)+1) * step
    return bottom, top, ticks


def _xticks(lo, hi, width):
    """Major decades, logarithmic subdivisions, and denser ticks on zoom."""
    decades = hi-lo
    if decades < 1.1:
        start, end = 10.**lo, 10.**hi
        step = _step((end-start)/max(2, width/88))
        ticks = np.arange(math.ceil(start/step), math.floor(end/step)+1) * step
        candidates = [(math.log10(f), 1) for f in ticks if f > 0]
    else:
        pw = width/decades
        parts = range(1, 10) if pw > 69 else (1, 2, 5) if pw > 26 else (1,)
        candidates = [(p + math.log10(k), 2 if k == 1 else 1 if k in (2, 5) else 0)
                      for p in range(math.floor(lo), math.ceil(hi)+1) for k in parts]
    # Reserve both endpoints before placing internal labels. Do not hide
    # the user's frequency limits because they fall between decade marks.
    labels = [lo, hi]
    gap = min(.44, (76 if decades >= 1.1 else 90) / width)*decades
    inside = [(x, priority) for x, priority in candidates if lo+1e-12 < x < hi-1e-12]
    for x, priority in sorted(inside, key=lambda pair: -pair[1]):
        if priority and min(abs(x-k) for k in labels) >= gap:
            labels.append(x)
    return inside, sorted(labels)


def _readout(value, suffix):
    if np.isneginf(value):
        return '−∞' + suffix
    if not np.isfinite(value):
        return '—'
    digits = 2 if suffix == '°' else 3
    return f'{0. if abs(value) < .5*10**-digits else value:.{digits}f}'.replace('-', '−') + suffix


def _slots(points, left, right, spacing):
    """Shift labels only as far as necessary to separate adjacent crossings."""
    result = []
    for i, point in enumerate(points):
        minimum = result[-1]+spacing if result else left+spacing/2
        maximum = right-(len(points)-i-.5)*spacing
        result.append(min(maximum, max(minimum, point)))
    return result


def _phase_branch(series, logf, crossings):
    """Follow the loop's numerical PM convention even for negative DC gain.

    An unstable plant can give a starting phase near −270° that would
    otherwise be drawn at +90°. Apply a common integer turn to the view
    only. The numerical arrays of the original sweep remain unmodified.
    """
    if crossings:
        primary = next(iter(series.values()))[1]
        for hz, pm in crossings:
            x = math.log10(hz)
            if logf[0] <= x <= logf[-1]:
                angle = _sample(logf, primary, x)
                if np.isfinite(angle):
                    shift = 360*round((pm-180-angle)/360)
                    if shift:
                        return {key: (mag, phase+shift) for key, (mag, phase) in series.items()}
                    break
    return series


class _Surface:
    """Minimal vector primitives shared by the Tk display and standalone SVG."""
    def __init__(self, canvas=None):
        self.cv = canvas
        self.elements = []

    def line(self, coords, color, width=1, dash=()):
        if self.cv is not None:
            self.cv.create_line(*coords, fill=color, width=width, dash=dash,
                                capstyle='round', joinstyle='round')
        else:
            pts = ' '.join(f'{x:.3f},{y:.3f}' for x, y in zip(coords[::2], coords[1::2]))
            style = f' stroke-dasharray="{" ".join(map(str, dash))}"' if dash else ''
            self.elements.append(f'<polyline points="{pts}" stroke="{color}" stroke-width="{width}"{style} fill="none"/>')

    def text(self, x, y, label, anchor='center', size=12, color=SUB, bold=False, vertical=False):
        if self.cv is not None:
            self.cv.create_text(x, y, text=label, fill=color, anchor=anchor,
                                font=ft(size, bold), angle=90 if vertical else 0)
        else:
            pos = {'w': 'start', 'e': 'end'}.get(anchor, 'middle')
            rot = f' transform="rotate(-90 {x:.3f} {y:.3f})"' if vertical else ''
            self.elements.append(f'<text x="{x:.3f}" y="{y+size*.34:.3f}" fill="{color}"'
                                 f' text-anchor="{pos}" font-size="{size}" font-weight="{700 if bold else 400}"'
                                 f'{rot}>{escape(label)}</text>')

    def diamond(self, x, y, radius, color, description):
        coords = (x, y-radius, x+radius, y, x, y+radius, x-radius, y)
        if self.cv is not None:
            self.cv.create_polygon(*coords, fill=color, outline=PAPER, width=1.5, tags='crossover')
        else:
            pts = ' '.join(f'{a:.3f},{b:.3f}' for a, b in zip(coords[::2], coords[1::2]))
            self.elements.append(f'<polygon points="{pts}" fill="{color}" stroke="white" stroke-width="1.6">'
                                 f'<title>{escape(description)}</title></polygon>')


class BodeView(tk.Frame):
    """Interactive frequency response display with a linked logarithmic probe."""

    def __init__(self, parent):
        super().__init__(parent, bg=PAPER)
        self.series = {}
        self.crossings = None
        self.targets = []
        self.pending = None
        self.axes = None
        self.locked = False
        self.editing = False
        self.readouts = []
        rail = box(self, WASH, width=222)
        rail.pack(side='right', fill='y')
        rail.pack_propagate(False)
        box(self, LINE, width=1).pack(side='right', fill='y')
        head = box(rail)
        head.pack(fill='x', padx=12, pady=(8, 5))
        txt(head, 'PROBE', 12, TEAL, True).pack(side='left')
        button(head, 'Fit', self.fit, 'regular', 12, 10, 4).pack(side='right')
        row = box(rail)
        row.pack(fill='x', padx=12)
        button(row, 'Go', self._enter, 'primary', 12, 11, 6).pack(side='right', padx=(6, 0))
        self.entry = tk.Entry(row, font=ft(13), relief='flat', bg=PAPER, fg=INK,
                              bd=5, highlightthickness=1, highlightcolor=TEAL,
                              highlightbackground=LINE, insertbackground=TEAL, width=10)
        self.entry.pack(side='left', fill='x', expand=True)
        self.entry.bind('<FocusIn>', self._edit)
        self.entry.bind('<Return>', self._enter)
        self.entry.bind('<Escape>', self._cancel)
        self.status = txt(rail, 'Enter a frequency', 12, SUB)
        self.status.pack(anchor='w', padx=12, pady=(5, 7))
        separator(rail)
        self.hint = txt(rail, 'Click to pin  ·  Wheel to zoom', 12, SUB)
        self.hint.pack(side='bottom', pady=8)
        self.legend = box(rail)
        self.legend.pack(fill='both', expand=True)
        self.cv = tk.Canvas(self, bg=PAPER, width=1, height=1, highlightthickness=0,
                            bd=0, cursor='crosshair', takefocus=1)
        self.cv.pack(fill='both', expand=True)
        self.cv.bind('<Configure>', self._schedule)
        self.cv.bind('<Motion>', self._motion)
        self.cv.bind('<Button-1>', self._click)
        self.cv.bind('<Escape>', self._cancel)
        self.cv.bind('<Left>', lambda e: self._step(-1))
        self.cv.bind('<Right>', lambda e: self._step(1))
        self.cv.bind('<space>', self._toggle)
        for event in ('<MouseWheel>', '<Button-4>', '<Button-5>'):
            self.cv.bind(event, self._wheel)

    def set_data(self, freq, series, unit='V/V', title='Gvc', fs=None):
        """Supply one to three complex responses sampled on a common Hz axis."""
        freq = np.asarray(freq, dtype=float)
        if (freq.ndim != 1 or len(freq) < 2 or not np.isfinite(freq).all()
                or np.any(freq <= 0) or np.any(np.diff(freq) <= 0)):
            raise ValueError('Use strictly increasing positive frequencies in Hz.')
        if np.log10(freq[-1]) <= np.log10(freq[0]):
            raise ValueError('Frequency samples are too close to resolve on a log axis.')
        if not 1 <= len(series) <= len(_STYLES):
            raise ValueError('Choose one to three responses.')
        arrays = bode_arrays(series)
        if len(next(iter(arrays.values()))[0]) != len(freq):
            raise ValueError('Each response needs one value per frequency.')
        if fs is not None and (not math.isfinite(fs) or fs <= 0):
            raise ValueError('The clock frequency must be positive.')
        pinned = bool(self.series and self.locked and freq[0] <= self.cursor <= freq[-1])
        self.freq, self.logf = freq.copy(), np.log10(freq)
        self.series, self.title, self.unit, self.fs = arrays, str(title), str(unit), fs
        self._base_series, self.crossings, self.targets = arrays, None, []
        # Preserve model colors as overlays are enabled or removed. Use a
        # continuous line when showing one model in isolation.
        fixed = {'Analytical': 0, 'Exact': 1, 'Refined': 2}
        unused = iter(sorted(set(range(3)) - {fixed[k] for k in arrays if k in fixed}))
        self.styles = [_STYLES[fixed[name] if name in fixed else next(unused)] for name in arrays]
        if len(self.styles) == 1:
            self.styles[0] = (self.styles[0][0], ())
        self.locked, self.editing = pinned, False
        if not pinned:
            self.cursor = float(freq[len(freq)//2])
        self._legend()
        self.fit()

    def set_crossings(self, crossings):
        """Overlay the first loop's supplied unity crossings (Hz, phase margin in °).

        Call after set_data. An empty sequence draws only the loop guides.
        Pass None to return to a plain response. A new sweep clears prior markers.
        """
        if not self.series:
            raise ValueError('Choose a response before setting crossover markers.')
        pairs = None
        if crossings is not None:
            try:
                pairs = sorted((float(hz), float(pm)) for hz, pm in crossings)
            except (TypeError, ValueError, OverflowError) as exc:
                raise ValueError('Supply crossover frequencies and margins as pairs.') from exc
            if any(not (math.isfinite(f) and f > 0 and math.isfinite(pm)) for f, pm in pairs):
                raise ValueError('Use positive crossover frequencies and finite phase margins.')
        self.series = _phase_branch(self._base_series, self.logf, pairs)
        self.crossings = pairs
        self.targets.clear()
        self._schedule()

    def _legend(self):
        for widget in self.legend.winfo_children():
            widget.destroy()
        self.readouts.clear()
        for i, name in enumerate(self.series):
            col, dash = self.styles[i]
            block = box(self.legend, PAPER)
            block.pack(fill='both', expand=True)
            separator(block).pack_configure(side='bottom')
            middle = box(block)
            middle.pack(fill='x', padx=12, expand=True)
            row = box(middle)
            row.pack(fill='x')
            key = tk.Canvas(row, width=34, height=16, highlightthickness=0, bd=0, bg=PAPER)
            key.pack(side='left', padx=(0, 7))
            key.create_line(1, 8, 33, 8, fill=col, dash=dash, width=2.5)
            txt(row, name, 13, col, True).pack(side='left')
            values = box(middle)
            values.pack(fill='x', pady=(5, 0))
            db, phase = txt(values, '', 13, INK), txt(values, '', 13, INK)
            db.pack(side='left')
            phase.pack(side='right')
            self.readouts.append((db, phase))

    def fit(self):
        if self.series:
            self.left, self.right = self.logf[0], self.logf[-1]
            self._schedule()

    def _schedule(self, event=None):
        if self.pending is None:
            self.pending = self.after_idle(self._draw)

    def destroy(self):
        if self.pending is not None:
            self.after_cancel(self.pending)
        super().destroy()

    def _draw(self):
        self.pending = None
        self.cv.delete('all')
        self.axes = None
        self.targets.clear()
        w, h = self.cv.winfo_width(), self.cv.winfo_height()
        if w < 265 or h < 160:
            return
        if not self.series:
            self.cv.create_text(w/2, h/2, text='No sweep selected', font=ft(14), fill=SUB)
            return
        self.axes = self._plot(_Surface(self.cv), w, h)
        self._read()

    def _plot(self, surface, w, h, svg=False):
        line, text = surface.line, surface.text
        x0, x1 = (94, w-56) if svg else (80, w-46)
        y0, y1 = (80, h-47) if svg else (34, h-33)
        gap = 30 if svg else 20
        size = 15 if svg else 12
        visible = [(i, hz, pm) for i, (hz, pm) in enumerate(self.crossings or (), 1)
                   if self.left-1e-12 <= math.log10(hz) <= self.right+1e-12]
        if visible:
            gap = (44 if svg else 34) if len(visible) == 1 else (66 if svg else 54)
        width, height = x1-x0, (y1-y0-gap)/2
        def xpix(x):
            return x0 + width * (x-self.left) / (self.right-self.left)

        title = self.title + ('   ·   dB re 1 ' + self.unit if self.unit not in ('', '1') else '   ·   dB')
        text(17 if svg else 13, 24 if svg else 15, title, 'w', 18 if svg else 13, INK, True)
        if svg:
            for i, name in enumerate(self.series):
                x = w - (len(self.series)-i)*197
                col, dash = self.styles[i]
                line((x, 24, x+37, 24), col, 2.5, dash)
                text(x+46, 24, name, 'w', 14, col, True)

        ticks, labels = _xticks(self.left, self.right, width)
        for x in labels:
            text(xpix(x), y1+(22 if svg else 17), _hz(10.**x, 6), size=size)
        markers = []
        last_mark = -100.
        if self.fs:
            for value, name in ((self.fs/2, 'Fs/2'), (self.fs, 'Fs')):
                x = math.log10(value)
                if self.left-1e-12 <= x <= self.right+1e-12:
                    pixel = xpix(x)
                    markers.append(pixel)
                    if (svg or pixel > 20+len(title)*8) and pixel-last_mark >= 37:
                        text(pixel, y0-16, name, size=size, color=_MARK, bold=True)
                        last_mark = pixel

        # Include the interpolated values at both zoom boundaries. Drawing an
        # arbitrarily long segment through a zero would imply a finite gain.
        selected = (self.logf > self.left) & (self.logf < self.right)
        xs = xpix(np.r_[self.left, self.logf[selected], self.right])
        axes = []
        for index, label in enumerate(('Magnitude (dB)', 'Phase (°)')):
            top = y0 + index*(height+gap)
            base = top + height
            axis_label = label if height >= 102 else ('dB' if index == 0 else 'Phase (°)')
            text(17, (top+base)/2, axis_label, size=size, color=INK, bold=True, vertical=True)
            for x, priority in ticks:
                xp = xpix(x)
                line((xp, top, xp, base), LINE if priority == 2 else _FAINT)
            line((x0, top, x1, top, x1, base, x0, base, x0, top), LINE)
            for pixel in markers:
                line((pixel, top, pixel, base), '#bf996d', 1, (4, 4))
            curves = []
            for pair in self.series.values():
                y = pair[index]
                curves.append(np.r_[_sample(self.logf, y, self.left), y[selected],
                                    _sample(self.logf, y, self.right)])
            # Keep a crossing visible even when a narrow peak between sweep
            # samples only just reaches unity. Never force −180° into view.
            extents = list(curves)
            if visible and any(np.isfinite(curve).any() for curve in curves):
                extents.append(np.array([pm-180 if index else 0. for _, _, pm in visible]))
            limits = _vertical(extents, height, index == 1)
            if limits is None:
                text((x0+x1)/2, (top+base)/2, 'No finite response in this interval', size=size)
                axes.append(None)
                continue
            low, high, yticks = limits
            scale = height/(high-low)
            axes.append((base, low, scale))
            guide = -180. if index else 0.
            if self.crossings is not None and low <= guide <= high:
                # Replace (rather than overlap) grid labels near the reference.
                keep = np.abs(yticks-guide)*scale >= size+5
                yticks = np.r_[yticks[keep], guide]
            for val in yticks:
                ypix = base - scale*(val-low)
                strong = val == 0 or (index == 1 and val == -180)
                reference = self.crossings is not None and val == guide
                if reference:
                    line((x0, ypix, x1, ypix), _GUIDE, 1.3, (5, 4))
                else:
                    line((x0, ypix, x1, ypix), _STRONG if strong else LINE)
                text(x0-9, ypix, f'{val:g}'.replace('-', '−'), 'e', size, INK if strong else SUB,
                     bold=reference)
            # Draw solids before dashed overlays when two responses coincide.
            for k in sorted(range(len(curves)),key=lambda j:bool(self.styles[j][1])):
                curve=curves[k]
                col, dash = self.styles[k]
                for run in _runs(np.isfinite(curve)):
                    points = np.column_stack((xs[run], base-scale*(curve[run]-low)))
                    if len(points) == 1:
                        x, y = points[0]
                        line((x-1, y, x+1, y), col, 3)
                    else:
                        line(points.ravel().tolist(), col, 2.5 if svg else 2.1, dash)
        if visible and all(axes):
            centers = [xpix(math.log10(hz)) for _, hz, _ in visible]
            self._markers(surface, visible, centers, x0, x1, axes, height, gap, svg)
        return x0, width, y0, y1, axes, y0+height, y1-height

    def _markers(self, surface, visible, centers, x0, x1, axes, height, gap, svg):
        """Link each unity point to its phase with a label between the plots."""
        (upper, low_db, gain), (bottom, low_phase, degrees) = axes
        lower = bottom-height
        mag_y = upper + low_db*gain
        ref_y = bottom + (180+low_phase)*degrees
        mid = (upper+lower)/2
        size = 14 if svg else 12
        single = len(visible) == 1
        spacing = 21*size if single else 9.8*size
        available = (x1-x0)/len(visible)
        compact = not single and spacing > available
        if compact:
            spacing = min(available, 3.5*size)
        slots = _slots(centers, x0, x1, min(spacing, available))
        stride = max(1, math.ceil(2.9*size/spacing)) if compact else 1
        radius = 6.7 if svg else 5.7
        for j, ((num, hz, pm), x, slot) in enumerate(zip(visible, centers, slots)):
            color = _CROSS if pm >= 0 else _NEGATIVE
            y = bottom - (pm-180-low_phase)*degrees
            tag = f'#{num}' if len(self.crossings) > 1 else 'fx'
            freq = _hz(hz, 5 if single or svg else 4)
            margin = 'PM '+_readout(pm, '°')
            description = f'{tag}   {freq}   ·   {margin}'
            # Marks remain at their true frequencies when captions move apart.
            surface.line((x, mag_y, x, upper), color, 1, (2, 4))
            surface.line((x, lower, x, y), color, 1, (2, 4))
            if lower <= ref_y <= bottom and abs(y-ref_y) > 7:
                surface.line((x, y, x, ref_y), color, 1.6)
                surface.line((x-4, ref_y, x+4, ref_y), color, 1.6)
            for ordinate in (mag_y, y):
                surface.diamond(x, ordinate, radius, color, description)
                if not svg:
                    self.targets.append((x-7, ordinate-7, x+7, ordinate+7, hz))
            if j % stride:
                continue
            dy = gap/2 - (size*.78 if single or compact else size*1.42)
            surface.line((x, upper, slot, upper+dy), color)
            surface.line((x, lower, slot, lower-dy), color)
            if single or compact:
                surface.text(slot, mid, tag if compact else description, size=size,
                             color=color, bold=True)
            else:
                surface.text(slot, mid-size*.68, tag+'  '+freq, size=size, color=color, bold=True)
                surface.text(slot, mid+size*.68, margin, size=size, color=color)
            if not svg:
                self.targets.append((slot-spacing/2, upper, slot+spacing/2, lower, hz))

    def svg(self):
        """A standalone vector of the displayed interval, without the moving cursor."""
        if not self.series:
            raise ValueError('Calculate a sweep before exporting.')
        surface = _Surface()
        self._plot(surface, 1280, 700, svg=True)
        return '\n'.join([
            '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="700" viewBox="0 0 1280 700">',
            '<title>'+escape(self.title)+' — frequency response</title>',
            '<rect width="1280" height="700" fill="white"/>',
            '<g font-family="Segoe UI,DejaVu Sans,sans-serif" stroke-linecap="round" stroke-linejoin="round">',
            *surface.elements, '</g></svg>', ''])

    def probe(self, hz, lock=True):
        """Select a frequency and return interpolated (dB, degree) pairs by name."""
        if not self.series or not self.freq[0] <= hz <= self.freq[-1]:
            raise ValueError('Choose a frequency in the sweep.')
        self.cursor, self.locked, self.editing = float(hz), lock, False
        x = float(np.log10(hz))
        if not self.left <= x <= self.right:
            self.fit()
        self._read()
        return self.values

    def _read(self):
        x = float(np.log10(self.cursor))
        self.values = {name: tuple(_sample(self.logf, y, x) for y in arrays)
                       for name, arrays in self.series.items()}
        mark = next(((i, pm) for i, (hz, pm) in enumerate(self.crossings or (), 1)
                     if self.cursor == hz), None)
        if mark:
            # The supplied root is more accurate than the sweep interpolation.
            self.values[next(iter(self.values))] = (0., mark[1]-180.)
        if not self.editing:
            self.entry.delete(0, 'end')
            self.entry.insert(0, _hz(self.cursor, 8))
            source = 'Sweep sample' if np.any(self.logf == x) else 'Interpolated'
            if mark:
                source = f'#{mark[0]}   PM '+_readout(mark[1], '°')
            self.status.config(text=source + ('  ·  Pinned' if self.locked else ''), fg=SUB)
        self.hint.config(text='Click to release  ·  ← → step' if self.locked else 'Click to pin  ·  Wheel to zoom')
        for (mag, phase), (db, deg) in zip(self.values.values(), self.readouts):
            db.configure(text=_readout(mag, ' dB'))
            deg.configure(text=_readout(phase, '°'))
        if self.axes is None or self.pending is not None:
            return
        cv = self.cv
        cv.delete('probe')
        start, width, top, base, axes, upper, lower = self.axes
        if not any(axes):
            return
        xpos = start + width*(x-self.left)/(self.right-self.left)
        bounds = [(top, upper), (lower, base)] if self.targets else [(top, base)]
        for a,b in bounds:
            cv.create_line(xpos, a, xpos, b, fill=INK, tags='probe',
                           dash=() if self.locked else (3, 3))
        for i, pair in enumerate(self.values.values()):
            for val, axis in zip(pair, axes):
                if axis is not None and np.isfinite(val):
                    bottom, low, scale = axis
                    ypos = bottom - scale*(val-low)
                    cv.create_oval(xpos-4, ypos-4, xpos+4, ypos+4, outline=PAPER,
                                   fill=self.styles[i][0], width=1.5, tags='probe')
        if self.targets:
            cv.tag_raise('crossover')

    def _edit(self, event):
        if not self.editing:
            self.status.config(text='Hz, kHz, MHz or 1e3', fg=SUB)
        self.editing = True
        self.entry.selection_range(0, 'end')

    def _enter(self, event=None):
        if self.series:
            try:
                typed = self.entry.get()
                # Re-accepting a displayed sample keeps its full precision.
                self.probe(self.cursor if typed == _hz(self.cursor, 8) else _parse_hz(typed))
            except ValueError:
                self.editing = True
                self.entry.focus_set()
                self.status.config(text='Use '+_hz(self.freq[0], 4)+' – '+_hz(self.freq[-1], 4), fg=WARN)
            else:
                self.cv.focus_set()
        return 'break'

    def _cancel(self, event):
        self.cv.focus_set()
        self.locked = self.editing = False
        if self.series:
            self._read()
        return 'break'

    def _step(self, direction):
        if self.series:
            side = 'right' if direction > 0 else 'left'
            j = np.searchsorted(self.freq, self.cursor, side=side) - (direction < 0)
            self.probe(self.freq[max(0, min(j, len(self.freq)-1))])
        return 'break'

    def _point(self, event):
        if self.axes is None:
            return None
        for a, b, c, d, hz in self.targets:
            if a <= event.x <= c and b <= event.y <= d:
                return hz
        x0, width, top, bottom = self.axes[:4]
        if x0 <= event.x <= x0+width and top <= event.y <= bottom:
            x = self.left + (event.x-x0)/width * (self.right-self.left)
            return max(self.freq[0], min(self.freq[-1], 10.**x))

    def _motion(self, event):
        if not self.locked and not self.editing:
            f = self._point(event)
            if f is not None:
                self.probe(f, lock=False)

    def _toggle(self, event):
        if self.series:
            self.locked = not self.locked
            self._read()
        return 'break'

    def _click(self, event):
        f = self._point(event)
        if f is not None:
            self.cv.focus_set()
            mark = any(f == hz for _, _, _, _, hz in self.targets)
            self.probe(f, lock=not self.locked or (mark and self.cursor != f))

    def _wheel(self, event):
        f = self._point(event)
        if f is None:
            return
        if not self.locked and not self.editing:
            self.probe(f, lock=False)
        pivot = math.log10(self.cursor)
        inward = event.num == 4 or getattr(event, 'delta', 0) > 0
        span = self.right - self.left
        full = self.logf[-1] - self.logf[0]
        new = max(full/min(256, len(self.freq)-1), min(full, span*(.5 if inward else 2)))
        start = pivot - (pivot-self.left)*new/span
        self.left = max(self.logf[0], min(start, self.logf[-1]-new))
        self.right = self.left + new
        self._schedule()
        return 'break'
