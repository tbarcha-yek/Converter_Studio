"""Nominal switching waveforms. The plot and cursor share piecewise linear data.

An edge can have two samples at exactly the same instant. The plot shows both,
the cursor reads the value just after the edge, and CSV keeps both rows.
"""
import csv
import io
import math
from bisect import bisect_left, bisect_right
from tkinter import filedialog, messagebox

from design import save_file
from ui import (tk, box, txt, ft, button, combo, separator, Pane, clear,
                INK, SUB, LINE, PAPER, WASH, TEAL, MINT)

_COLORS = (TEAL, '#265db0', '#b74d18', '#7843a2')
_GRID = '#e4edf0'
_CLOCK = '#a8bfca'
_ZERO = '#afc3cd'
_PANEL = 245


def waveform_csv(time, traces):
    """All channels in the supplied record, at original resolution, time in seconds."""
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(['Time (s)'] + [f'{name} ({unit})' if unit else name
                                    for name, (unit, _) in traces.items()])
    writer.writerows(zip(time, *(y for _, y in traces.values())))
    return '\ufeff' + out.getvalue()


def _at(t, time, values):
    """Right-continuous linear interpolation, including coincident edge times."""
    i = bisect_right(time, t) - 1
    if i < 0:
        return values[0]
    if i >= len(time) - 1 or t == time[i]:
        return values[i]
    fraction = (t - time[i]) / (time[i+1] - time[i])
    return values[i] + fraction * (values[i+1] - values[i])


def _window(time, values, start, stop):
    """Clip a repeating trace without losing narrow pulses or vertical edges."""
    length = time[-1]
    for k in range(math.floor(start / length), math.ceil(stop / length)):
        offset = k * length
        lo, hi = max(0., start-offset), min(length, stop-offset)
        if lo >= hi:
            continue
        first, last = bisect_left(time, lo), bisect_right(time, hi)
        if time[first] > lo:
            yield start, _at(lo, time, values)
        for index in range(first, last):
            yield time[index] + offset, values[index]
        if time[last-1] < hi:
            yield stop, _at(hi, time, values)


def _time_unit(span):
    for scale, unit in ((1, 's'), (1e3, 'ms'), (1e6, 'µs'), (1e9, 'ns')):
        if span * scale >= .9999999:
            return scale, unit
    return 1e12, 'ps'


def _num(v, digits=5):
    text = f'{float(v):.{digits}g}' if v else '0'
    if 'e' in text:
        number, exponent = text.split('e')
        text = f'{number}e{int(exponent)}'
    return text.replace('-', '−')


class ScopeView(tk.Frame):
    """A shared time axis for one to four channels of a periodic record."""

    def __init__(self, parent, time, traces, period):
        self.period = float(period)
        self.time = tuple(map(float, time))
        self.traces = traces
        if (not traces or len(self.time) < 2 or self.period <= 0 or
                not math.isfinite(self.period) or self.time[0] != 0 or
                not all(math.isfinite(t) and t >= t0
                        for t0, t in zip(self.time, self.time[1:]))):
            raise ValueError('Expected a periodic waveform starting at zero.')
        self.length = self.time[-1]
        self.clocks = round(self.length / self.period)
        if self.clocks < 1 or not math.isclose(self.length, self.clocks * self.period):
            raise ValueError('The waveform must cover a whole number of clocks.')
        self.bounds = {}
        for name, (_, y) in traces.items():
            if len(y) != len(self.time) or not all(map(math.isfinite, y)):
                raise ValueError(f'Check waveform samples for {name}.')
            self.bounds[name] = float(min(y)), float(max(y))

        super().__init__(parent, bg=PAPER)
        self.channels = list(traces)[:len(_COLORS)]
        self.count = len(self.channels)
        self.span = self.clocks
        self.start, self.duration, self.zoom = 0., self.length, 1
        self.cursor = .25 * self.period
        self.locked = False
        self.pending = None
        self.rows = []
        self._toolbar()

        # Keep controls usable even on a short desktop window.
        self.pane = Pane(self)
        self.pane.pack(fill='both', expand=True)
        self.pane.cv.bind('<Configure>', self._size_rows, add='+')
        self.stack = box(self.pane.body)
        self.stack.pack(fill='x')
        self.stack.pack_propagate(False)
        self.controls = box(self.stack, width=_PANEL)
        self.controls.pack(side='left', fill='y')
        self.cv = tk.Canvas(self.stack, width=1, height=1, bg=PAPER, bd=0,
                            highlightthickness=0, cursor='crosshair', takefocus=1)
        self.cv.pack(side='left', fill='both', expand=True)
        self.cv.bind('<Configure>', self._schedule)
        self.cv.bind('<Motion>', self._move)
        self.cv.bind('<Button-1>', self._click)
        self.cv.bind('<Left>', lambda e: self._step(-1))
        self.cv.bind('<Right>', lambda e: self._step(1))
        self.cv.bind('<space>', lambda e: self._lock(not self.locked))
        self.cv.bind('<Escape>', lambda e: self._lock(False) if self.locked else None)
        for event in ('<MouseWheel>', '<Button-4>', '<Button-5>'):
            self.cv.bind(event, self._wheel)
        self._channels(self.count)

    def _toolbar(self):
        bar = box(self, WASH)
        bar.pack(fill='x')
        row = box(bar)
        row.pack(fill='x', padx=12, pady=7)
        button(row, 'Export all CSV…', self.export, 'regular', 12, 11, 7).pack(side='right')
        sizes = {n: f'{n} trace' + ('s' if n != 1 else '') for n in range(1, self.count+1)}
        self.trace_picker = combo(row, sizes, self.count, self._channels, 8)
        self.trace_picker.pack(side='left')
        # One complete record (two clocks in an alternating converter) is
        # always shown initially. Repetition leaves the original record intact.
        spans = {n: f'{n} clock' + ('s' if n != 1 else '')
                 for n in sorted({1, 2, 4, self.clocks})}
        self.spans = list(spans)
        self.span_picker = combo(row, spans, self.span, self._set_span, 8)
        self.span_picker.pack(side='left', padx=8)
        button(row, 'Fit', self.fit, 'regular', 12, 10, 7).pack(side='left', padx=(0, 12))
        factor, unit = _time_unit(self.period)
        txt(row, f'Tclk  {_num(self.period * factor)} {unit}', 13, SUB).pack(side='left')
        self.time_label = txt(row, '', 13, TEAL, True, width=19)
        self.time_label.pack(side='left', padx=(14, 0))
        self.hint = txt(row, 'Click to lock  ·  Wheel to zoom', 12, SUB)
        self.hint.pack(side='left')
        separator(self)

    def _size_rows(self, event=None):
        h = max(self.count * 63 + 32, self.pane.cv.winfo_height() - 1)
        self.stack.configure(height=h)
        self._schedule()

    def _channels(self, count):
        self.trace_picker.current(count-1)
        self.count = count
        clear(self.controls)
        self.rows.clear()
        options = {key: key for key in self.traces}
        for i, key in enumerate(self.channels[:count]):
            col = _COLORS[i]
            row = box(self.controls, PAPER)
            row.pack_propagate(False)
            separator(row).pack_configure(side='bottom')
            strip = box(row, col, width=4)
            strip.pack(side='left', fill='y', padx=(13, 10), pady=10)
            content = box(row)
            content.pack(side='left', fill='x', expand=True, padx=(0, 7))
            picker = combo(content, options, key, lambda name, j=i: self._choose(j, name))
            picker.pack(fill='x', pady=(0, 4))
            numbers = box(content)
            numbers.pack(fill='x')
            value = txt(numbers, '', 14, col, True)
            value.pack(side='left')
            ripple = txt(numbers, '', 12, SUB)
            ripple.pack(side='right')
            self.rows.append((row, picker, value, ripple))
        self._size_rows()

    def _choose(self, i, name):
        if name in self.channels:
            j = self.channels.index(name)
            self.channels[j] = self.channels[i]
            if j < self.count:
                self.rows[j][1].current(list(self.traces).index(self.channels[j]))
        self.channels[i] = name
        self.rows[i][1].current(list(self.traces).index(name))
        self._schedule()

    def _set_span(self, clocks):
        self.span_picker.current(self.spans.index(clocks))
        self.span = clocks
        if self.cursor > self.period * clocks:
            self.cursor %= self.period * clocks
        self.fit()

    def fit(self):
        self.zoom = 1
        self.start = 0.
        self.duration = self.period * self.span
        self._schedule()

    def _wheel(self, event):
        if not hasattr(self, 'width') or not self.left <= event.x <= self.right:
            return
        inward = event.num == 4 or getattr(event, 'delta', 0) > 0
        self.zoom = min(1024, self.zoom * 2) if inward else max(1, self.zoom // 2)
        # Zoom at the pointer, or at the pinned time when the cursor is locked.
        self._move(event)
        frac = (self.cursor - self.start) / self.duration
        full = self.period * self.span
        self.duration = full / self.zoom
        self.start = max(0., min(self.cursor - frac * self.duration, full - self.duration))
        self._schedule()
        return 'break'

    def _schedule(self, event=None):
        if self.pending is None:
            self.pending = self.after_idle(self._draw)

    def destroy(self):
        if self.pending is not None:
            self.after_cancel(self.pending)
            self.pending = None
        super().destroy()

    def _draw(self):
        self.pending = None
        self.maps = []
        cv = self.cv
        w, h = cv.winfo_width(), cv.winfo_height()
        if w < 210 or h < 100:
            return
        cv.delete('all')
        self.left, self.right = 99, w - 33
        self.width = self.right - self.left
        self.base = h - 31
        self.factor, self.unit = _time_unit(self.span * self.period)
        # Align the time divisions with clock boundaries, including the
        # alternating pulses of a bridge. Mark whole clock periods more strongly.
        per = 4 if self.width >= self.span * 4 * 64 else 2 if self.width >= self.span * 2 * 55 else 1
        ticks = self.span * per if self.zoom == 1 else max(1, min(8, self.width // 88))
        for j in range(ticks+1):
            x = self.left + self.width * j / ticks
            cv.create_line(x, 0, x, self.base, fill=_GRID)
            cv.create_text(x, self.base+15, fill=SUB, font=ft(12),
                           text=_num((self.start + self.duration * j / ticks) * self.factor, 6))
        for j in range(self.span+1):
            frac = (j * self.period - self.start) / self.duration
            if 0 <= frac <= 1:
                x = self.left + self.width * frac
                cv.create_line(x, 0, x, self.base, fill=_CLOCK)
        cv.create_text(4, self.base+15, anchor='w', font=ft(12, True),
                       fill=INK, text=f'Time ({self.unit})')

        # Use full-record limits so zooming in time never rescales amplitudes.
        for i, name in enumerate(self.channels[:self.count]):
            unit, y = self.traces[name]
            col = _COLORS[i]
            row, _, _, ripple = self.rows[i]
            a, b = (round(self.base * j / self.count) for j in (i, i+1))
            row.place(x=0, y=a, width=_PANEL, height=b-a)
            lo, hi = self.bounds[name]
            ripple.config(text=f'{_num(hi-lo, 4)} {unit} p-p')
            pad = min(20, max(13, (b-a)*.14))
            # Avoid stretching floating-point noise into a full-height trace
            # when interleaved phases cancel. Raw data and p-p are unchanged.
            flat = hi-lo <= 64 * math.ulp(max(abs(lo), abs(hi)))
            scale = 0. if flat else (b - a - 2*pad) / (hi-lo)
            top = (a+b)/2 if flat else a + pad
            self.maps.append((top, hi, scale))
            cv.create_line(0, b-1, w, b-1, fill=LINE)
            labels = (hi,) if flat else (lo, hi)
            if lo < 0 < hi and min(-lo, hi) * scale > 17:
                labels += (0.,)
            for v in labels:
                level = top + (hi-v) * scale
                cv.create_line(self.left, level, self.right, level, fill=_ZERO if not v else _GRID)
                digits = 8 if not flat and _num(lo) == _num(hi) else 5
                cv.create_text(self.left-9, level, text=_num(v, digits), anchor='e', fill=SUB, font=ft(12))
            coords = []
            for t, v in _window(self.time, y, self.start, self.start + self.duration):
                x = self.left + self.width * (t - self.start) / self.duration
                coords.extend((x, top + (hi - float(v)) * scale))
            cv.create_line(*coords, fill=col, width=2, joinstyle='round', capstyle='round')
        self._read()

    def _read(self):
        if not hasattr(self, 'maps') or self.pending is not None:
            return
        self.time_label.config(text=f'Cursor   {_num(self.cursor * self.factor, 6)} {self.unit}')
        hint = 'Locked  ·  Click to unlock' if self.locked else 'Click to lock  ·  Wheel to zoom'
        if self.zoom > 1:
            hint = f'{self.zoom}×   ·   ' + ('Click to unlock' if self.locked else 'Click to lock')
        self.hint.config(text=hint, fg=INK if self.locked else SUB, bg=MINT if self.locked else WASH)
        cv = self.cv
        cv.delete('cursor')
        t = self.cursor % self.length
        if self.cursor == self.period * self.span and self.span % self.clocks == 0:
            t = self.length
        x = self.left + self.width * (self.cursor - self.start) / self.duration
        cv.create_line(x, 0, x, self.base, fill=INK, dash=() if self.locked else (4, 3), tags='cursor')
        for i, (top, hi, scale) in enumerate(self.maps):
            unit, samples = self.traces[self.channels[i]]
            v = _at(t, self.time, samples)
            y = top + (hi-v) * scale
            self.rows[i][2].config(text=f'{_num(v)} {unit}')
            cv.create_oval(x-4, y-4, x+4, y+4, fill=_COLORS[i], outline=PAPER, width=1.5, tags='cursor')

    def _move(self, e):
        if not self.locked and hasattr(self, 'width') and self.left <= e.x <= self.right:
            self.cursor = self.start + self.duration * (e.x-self.left) / self.width
            self._read()

    def _click(self, e):
        if hasattr(self, 'width') and self.left <= e.x <= self.right:
            self.cv.focus_set()
            self._move(e)
            self._lock(not self.locked)
            if not self.locked:
                self._move(e)

    def _lock(self, state):
        self.locked = state
        self._read()
        return 'break'

    def _step(self, direction):
        if hasattr(self, 'width'):
            dt = self.duration / self.width
            self.cursor = max(self.start, min(self.cursor + dt * direction, self.start+self.duration))
            self._lock(True)
        return 'break'

    def export(self):
        path = filedialog.asksaveasfilename(
            parent=self, title='Export all channels at original resolution',
            initialfile='nominal_waveforms.csv', defaultextension='.csv',
            filetypes=[('CSV', '*.csv')])
        if path:
            try:
                save_file(path, waveform_csv(self.time, self.traces))
            except OSError as exc:
                messagebox.showerror('Could not export waveforms', str(exc), parent=self)
