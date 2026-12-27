"""
pcm_models.py

Small-signal models of converters with peak current-mode control: the buck converter,
with one or several phases and with or without a second filter stage, and the forward
converter with a reset winding, with two switches or with an active clamp, the push-pull
and full-bridge converters, with diodes or with transistors as rectifiers, the boost, the
inverting buck-boost and the flyback converter; of each of them behind an input filter or
with a load of constant power; of what a controller on the secondary side needs, a
current transformer or a sense resistor there, and a flybuck or flyback converter for its
supply; and of the TL431 and the optocoupler that lead the error signal to a controller on
the primary side. Companion to the pocketbook "Peak Current-Mode Control".

Scope: constant switching frequency, trailing-edge modulation (the clock turns the
switch on, the comparator turns it off), LC filter with capacitor ESR, resistive load.
The hand models are for continuous conduction, and those of the buck, the forward and the
flyback converter for discontinuous conduction as well; an exact model from a netlist
follows the converter into either. Symbols follow the pocketbook.

Buck(...) has ideal switches. Its options:
  td, tb     turn-off delay (comparator trips, the switch opens td later) and
             leading-edge blanking time, in seconds
  Lf, Cf     a second filter stage between the first capacitor and the load, with
             RLf the resistance of Lf and Rcf the ESR of Cf
  C and Cf may each be a list of capacitors in parallel, Rc and Rcf then being the
  list of their ESRs. A damping branch is one more capacitor with a large ESR.
  (Buck and Forward take such lists; the other converters take one capacitor.)
  phases     N phases with uncoupled inductors on one output capacitor, their clocks
             1/N of a period apart, all comparators on one control voltage (Chapter 17).
             L, Ri and the ramp are those of one phase, R is the load. L and Ri may each
             be a list with one value per phase. The hand models are for equal phases;
             for unequal ones Exact gives currents(), multipliers(), stable() and
             gain_margin().
  diode      True: the lower switch conducts one way only, a diode or a transistor that
             is turned off when its current reaches zero (Chapter 26; one phase). Below
             the load current Iocrit the inductor current then stops in every period, and
             ccm is False. pocket(b, s) is then the hand model of Chapter 26, Exact(b)
             the converter as a netlist. The operating point by hand: D and ton (duty
             cycle and on-time of the switch), Ds (part of the period in which the current
             falls), Ipk, Vc; the constants of the model: Kdc and wp (dc gain and pole of
             vo/vc, wp negative if the output runs away with the loop open), kpk (output
             current per ampere of peak current), Gp and geq (the stage as a load on its
             output; amperes at the output per volt at the input), tlag (delay of a packet)

Forward(...) is the forward converter of Chapter 18, two-switch or with a reset winding,
with the current sensed on the primary side. Besides td, tb, Lf and Cf it takes
  n          turns ratio Ns/Np
  Lm, Llk    magnetizing inductance seen from the primary; leakage inductance seen
             from the secondary
  Rpri, Rsec, RL   resistance in series with the primary (switches, winding, sense
             resistor), of the secondary winding and of the output inductor
  VF, rF     drop and resistance of the rectifiers: one value for both, or a pair
             (forward, freewheel); for transistors as rectifiers see sr below
  tf         time constant of an RC filter on the sensed current
  Dmax       the controller's duty limit: the comparator has to trip before Dmax Ts
             after the clock, and the switch conducts td longer. This is so in every
             class. The transformer's own limit, f.Dreset, is tested on the conduction:
             0.5 with two switches, 1/(1 + nr) with a reset winding (kind and nr, below)
Vo is the regulated voltage; the duty cycle follows from it and from the losses. With
n = 1 and without Lm and Llk a Forward is a buck converter with losses. With diodes its
inductor current stops in every period below the load current Iocrit; ccm is then False,
and it has the attributes that Buck has with diode=True, and the hand model of Chapter 26.
For transistors that are turned off at zero current give VF = 0 and their resistance as rF.

ActiveClamp(...) is the forward converter with an active clamp of Chapter 19: the main
transistor to ground, the clamp transistor and the clamp capacitor across the primary.
It takes the arguments of Forward and
  Ccl, Rcl   clamp capacitor; resistance of the clamp transistor and of that capacitor
  Cd, Rd     damping branch across the clamp capacitor: a capacitor in series with Rd
  Rw         the part of Rpri that is the winding's (the rest: transistor, sense resistor);
             a hard-switched PushPull or FullBridge without it takes a quarter of Rpri
  tdz        dead time before either transistor turns on
  Vsd, rsd   drop and resistance of a transistor that conducts in reverse, gate off
  Dmax       the controller's duty limit at this input voltage (with a volt-second
             limit it is a constant divided by Vg)
Its attributes are the operating point by hand. pocket(a, s) is the hand model of
Chapter 19; there is no refined model for it. Exact(a) and Exact(a, comp) return a
Circuit: the converter as a netlist, followed exactly from one switching event to the
next (the rectifiers' own events too), with the methods listed below and with wave() for
the waveforms of a period. Net and Circuit take other circuits as well: see their text.


PushPull(...) and FullBridge(...) are the converters of Chapter 20. Fs is the clock
frequency: comparator and ramp restart Fs times per second, each transistor switches at
Fs/2, and the output filter sees Fs. They take the arguments of ActiveClamp that apply
(Rpri: in series with the primary while it is fed; Llk, Rsec: of each half of the
secondary) and
  doubler    False: center-tapped secondary, two rectifiers, one inductor L. True: one
             secondary winding, two rectifiers and two inductors L (current doubler)
  dtd        the second half-cycle's turn-off comes this much later than the first's
  L2, RL2    the second inductor of a current doubler, if it differs from the first
  Lr, shifted, tdz, Cb   (FullBridge) inductance in series with the primary; phase-shifted
             operation with the dead time tdz; a capacitor in series with the primary
pocket(c, s) is the hand model of Chapter 20; Exact(c) and Exact(c, comp) return a Circuit.


Transistors as rectifiers (Chapter 21). Forward, ActiveClamp, PushPull and FullBridge take
  sr         True: a transistor in place of each rectifier diode. rF is then its
             on-resistance and VF is not used; Vsd and rsd are its drop and resistance
             while it conducts with its gate off
  tsr        its dead time: the transistor is on whenever a diode in its place would
             conduct in continuous conduction, less tsr at either end (ActiveClamp and
             a phase-shifted FullBridge: at most tdz, which is the default). One is
             timed differently: QF of a forward converter is switched with the primary,
             on when QW goes off and off when the switch does
  kind, nr   (Forward) "two" for two switches, "reset" for a reset winding of nr turns
             per primary turn: the netlist has to know which
  tsoff      (phase-shifted FullBridge) the rectifier that has to block is turned off
             this long after the clock, in place of tdz - tsr (Section 21.3)
The hand values then include Vdt, the mean voltage that conduction with the gate off
costs, and rev: True if the current of the rectifier that has to block is negative when
its gate goes off (light load: the current returns to the input at once; or a turn-off
that tsoff has made too late: the model then cuts that current off). Exact(f) and
Exact(f, comp) return a Circuit for all four, and hold down to no load (R = 1e6, say).
In the netlists the rectifier transistors are QF and QW (forward and freewheel), QSA and
QSB behind a center tap, QS1 and QS2 in a current doubler.
losses(c) takes such a Circuit, c = f.exact(), and returns the mean power in each of its
transistors and diodes: {name: (in its channel, while it conducts with its gate off or
as a diode)} in W, and the power that the model takes away at once where a gate leaves
an inductance without a path or switches it into a current. Conduction losses only.

Converters that store energy before they deliver it (Chapters 22 and 23). Boost takes
  Vg, Vo, L, C, Rc, R, Fs, Ri, Se, td, tb, tf, Dmax   as Buck does; Ri is volts per
             ampere of switch current
  RL, Ron    resistance of the inductor and of the switch
  VF, rF     drop and resistance of the diode
Its attributes are the operating point by hand, with the losses: D, IL (the mean
inductor current, which is the input current), dIL, Ipk, Von and Voff (the inductor's
voltage with the switch on and off), Vc, Qp, and the constants of the chapter's model:
wrz (the right-half-plane zero, rad/s), wp and wz (pole and zero of the output
capacitor), Kdc, Gp, Do, Roff, gon, geq; Iocrit is the load current below which the
inductor current reaches zero. pocket(b, s) is the hand model of Chapter 22, for
continuous conduction; Exact(b) and Exact(b, comp) return a Circuit, which follows the
converter below Iocrit as well. crossover(e) returns the crossover frequency (Hz) and
the phase margin (degrees) of any exact model with its voltage loop closed.
BuckBoost takes the same arguments and has the same attributes: the inverting
buck-boost converter of Chapter 23. Vo is the magnitude of its output voltage, IL the
sum of the input current and the load current, and Vap = Von + Voff is near Vg + Vo.

Flyback(...) is the converter of Chapter 24, in continuous or in discontinuous
conduction. It takes Vg, Vo, C, Rc, R, Fs, Ri, Se, td, tb, tf and Dmax as Boost does, and
  n          turns ratio Ns/Np
  Lm, Llk    magnetizing and leakage inductance, both seen from the primary
  Rpri, Rsec resistance in series with the primary (switch, winding, sense resistor)
             and of the secondary winding
  VF, rF     drop and resistance of the rectifier
  Rcl, Ccl   resistor and capacitor of the clamp between the switch node and the
             input; needed as soon as Llk is not zero
  kind       "clamp" (the default): one switch and that clamp. "two": the two-switch
             flyback converter, a switch at either end of the primary and two diodes
             that clamp the winding to the input rails. Its clamp voltage is the input
             voltage, the energy of the leakage inductance goes back to the input (Pret),
             and the reflected output voltage Vor has to stay below Vg, with room: the
             hand model warns when Vg - Vor is too small for it. Rcl and Ccl are not
             used; Rpri then includes both switches
Its attributes are the operating point by hand: ccm (True in continuous conduction),
Iocrit (the load current at which the mode changes), D, Ds (part of the period in which
the rectifier conducts), Ipk (peak of the primary current), Vc, Vcl and Pcl (clamp
voltage above the input, power in the clamp resistor), tc and tc2 (commutation after
turn-off and after turn-on), and Kdc, wp, wz, Gp and geq in both modes. In continuous
conduction the model is that of Chapter 23 seen from the secondary (n Vg, n Ri,
L = n^2 Lm), with IL, Von, Voff, Vap, De, Qp, gon, Roff, Do and wrz. In discontinuous
conduction the converter is a source of charge packets, with kpk, gpk and tlag.
pocket(f, s) is the hand model of the mode that the converter is in. Exact(f) and
Exact(f, comp) return a Circuit, which finds the mode for itself and has the two extra
attributes Ds and ccm.

The converter among its neighbors (Chapter 25). InputFilter(L, C, RL, Rc, Cd, Rd) is a filter
in front of a converter: an inductor L with RL for all the resistance in series with it, a
capacitor C with its ESR Rc across the converter's input, all of its input capacitors
included, and a damping branch across C, the capacitor Cd in series with Rd. What the bus and
the cables have of inductance is part of L. before=another InputFilter puts that one ahead of
it. flt.Zs(s) is the impedance that the converter sees, flt.peak() its largest value and
where, and InputFilter.damped(L, C, Zpk) chooses Cd and Rd for a wanted peak. The hand
models have no input side. The exact models have it, for every converter:
    e = Exact(c, comp, src=flt)   converter and filter together: multipliers, margins, and all
                    other results, Gvg and Zin being those seen from the source;
                    e.input_ripple() what the filter has to carry: ripple of the converter's
                    input voltage, current in C, clock frequency left in the source
    e = Exact(c, comp, cpl=1.0)   the load of power Vo^2/R takes this part of it as constant
                    power, whatever its voltage, and the rest as a resistor
    e.Zin(s)        input impedance vg/iin, of the closed voltage loop if a compensator was
                    given, unless closed=False; e.Iin() the mean input current
Both work with the voltage loop on the load voltage and, for a Buck, with one phase.

Voltage loop open (current loop closed), at complex frequencies s in rad/s:
    pocket(b, s)    the pocketbook's complete model: exact H_e, constant k_f and k_r
    refined(b, s)   the same block diagram with k_f and k_r made functions of frequency
    Exact(b)        the exact sampled-data model, with methods Gvc(s), Gvg(s), Zo(s)
Each gives Gvc = vo/vc, Gvg = vo/vg and Zo = vo/io, where vo is the load voltage and
io a current fed into the load node. With at="first" they give the same three for
v1, the voltage of the first capacitor. All can be evaluated at any frequency, also
above half the switching frequency; the result is the response at the frequency
that is injected. With N phases pocket and refined are the models of one phase with
L/N and Ri/N; Exact keeps the N comparators and their clocks. For a Forward, pocket and
refined are the models of the buck that its output inductor sees (f.buck()), at the real
duty cycle; Exact follows the circuits of commutation, on-time and off-time in turn. In
discontinuous conduction there is one hand model, pocket.

The controller on the secondary side (Chapter 27). Forward, ActiveClamp, PushPull, FullBridge
and Flyback take
  ct         a CurrentTransformer(N, L, VF, rF, Vz, sync): the current reaches the comparator
             through N turns of the inductance L, a diode with the drop VF (and rF) and the
             burden resistor N Ri; the clamp Vz resets the core while the switch is off. Its
             own magnetizing current makes the signal droop. Sd is the slope of the droop at
             the trip instant (V/s): the hand model takes it off the ramp, and ramp() adds it.
             tct is the time that the core needs for its reset. The diode blocks a negative
             current, as synchronous rectifiers make it at light load: then tneg is the time
             for which the sensed current is negative after the turn-on, and Vzmax the largest
             clamp voltage from which the core still comes back. With sync=True a transistor
             takes the diode's place, and the current passes both ways
and all of them but the Flyback
  side       "primary" (the default) or "secondary": the comparator sees the current of the
             secondary winding (forward converters) or of the output inductor (center tap),
             Ri is then volts per ampere of that current, and the magnetizing current is not
             in the signal. A push-pull or a bridge has nothing then that centers its flux:
             look at multipliers()
Flybuck(...) is the isolated buck converter that supplies such a controller, regulated on the
primary side: a synchronous buck converter whose inductor carries a second winding. It takes
Vg, Vo, C, Rc, R, Fs, Ri, Se, td, tb, tf and Dmax as Buck does (Vo, C, R: the regulated output,
on the primary side), and
  n, Lm, Llk turns ratio Ns/Np; inductance of the primary winding; leakage inductance seen
             from the secondary
  C2, Rc2, R2   capacitor, its ESR and the load of the isolated output
  Rpri, Rsec, Ron, Rlo   resistance of the two windings, of the upper and the lower switch
  VF, rF     drop and resistance of the diode at the isolated output
Its attributes are the operating point by hand, see the text of the class: V2, the isolated
output voltage, R12, the resistance through which it hangs on the regulated one, I2pk, Ineg,
and pulse, the factor by which the second winding raises the loop gain at Fs/2: divide the
gain margin of the buck rule by it. pocket(b, s) is the hand model of the regulated output,
b.second(s) that of the isolated one (v2/vc), Exact(b, comp) the exact model, whose V2 is the
mean voltage of the isolated output. A Flyback takes such an output as well: n2, C2, Rc2, R2,
Rsec2, VF2, rF2, with Llk1 and Llk2, the leakage inductances of the two outputs. c.mean(node)
is the mean voltage of a node of any solved Circuit.

TL431(c, RLED, C1, ...) is the compensator of a converter c whose controller sits on the
primary side: a TL431 at the output and an optocoupler across the barrier (Chapter 28).
t.comp goes into Exact(c, t.comp); t.kp, t.wz and t.wo are its gain, its zero and the pole of
the optocoupler; t.IF, t.IK and t.Vk say whether LED and TL431 have the current and the
voltage that they need, and t.RLmax is the largest LED resistor. TL431.design(c, fx, wz, ...)
finds RLED and C1 for a crossover. t.loops(T, s) splits a loop gain into its fast and slow
part and gives what an analyzer reads if only one of the two is broken. The transfer ratio
CTR is the one at the operating point: use the smallest and the largest.

Voltage loop closed: e = Exact(b, comp), comp = (numerator, denominator) of A(s).
The compensator acts on the load voltage. With a second stage, sense="first" lets it
act on the first capacitor's voltage. sense=("split", tau, k) is the network of
Chapter 16: a resistor R_h from the load and a capacitor C_h from the first capacitor,
joined in front of the compensator's input resistor R_1. The compensator then acts on
vs = (vo + s tau v1)/(k (1 + s tau/k)), with tau = R_h C_h and k = 1 + R_h/R_1 (k = 1
if left out): the load voltage at low frequency, the first capacitor's voltage above.
    e.Tv(s)          ordinary loop gain A(s) vs(s)/vc(s)
    e.Tm(s)          loop gain a network analyzer reads (injection at the compensator output)
    e.Tstar(s)       folded loop gain; the stability limit is where it equals -1
    e.gain_margin()  factor on the compensator gain at the stability limit, and frequency
    e.multipliers()  multipliers of the cycle-to-cycle map; stable if all are inside |z| = 1
    e.stable()       that test: True or False (a loop on its limit is not stable)
    e.radius()       the largest magnitude of a multiplier
    e.Se_min()       smallest external ramp slope that avoids period doubling
    e.Zo(s), e.Gvg(s)  closed-loop output impedance and audio susceptibility

e.Gvc(s) stays the plant (voltage loop open) when a compensator is given.
crossover(e) follows the phase of e.Tv from 10 Hz up and returns the first crossover and
its phase margin; crossover(e, every=True) lists every crossing of 0 dB that it finds at 600
frequencies between 10 Hz and 0.499 Fs (fmin and npts change that). With a filter in
front the loop gain looks healthy also when the converter oscillates: look at e.stable().

With a second stage Vo is the dc voltage of the first capacitor, D Vg; the load
voltage is lower by RLf times the load current.

What the script checks. It raises a ValueError that says why, and returns no number,
  - if an argument cannot be right: a value that has to be positive is not, or is no
    number, Vo is not below Vg in a buck converter, the lists of capacitors and of their
    ESRs differ in length, one half of a pair is missing, the ramp is given twice;
  - if the operating point does not exist as described: the comparator would trip
    inside the blanking time (the on-time is then pinned and there is no current loop),
    or later than the duty limit (the hand models test this as the exact ones do), or it
    would have tripped earlier in the period already, or the core of a forward converter
    or of a current transformer cannot reset;
  - if a model is asked for outside its range: a hand model at a load where the
    rectifiers no longer change over as it assumes (light load with diodes in an active
    clamp, a push-pull, a bridge or a boost converter), or for unequal phases. Exact
    covers those cases.
A RuntimeError is something else: the search for the periodic operating point of a
netlist did not converge.
It warns, and returns the result, if Q_p is not positive, that is, if the ramp does not
damp the current loop (look at e.multipliers() and e.stable() of the exact model): when
the converter is built if a ramp was given, and when its hand model is used if none was
given yet (c.ramp() returns the slope for a wanted Q_p). It also warns if an orbit only
just touches a switching condition, and if a hand model leaves out a part that was given
(the series capacitor of a bridge).
e.gain_margin() returns (nan, None) if the loop is unstable as it stands, and (inf, None)
if no limit was found up to a factor of 1000 on the gain (e.gain_range(kmax) searches
further, and e.searched says how far the search went).
A compensator is any proper A(s) with exactly one integrator: further poles and zeros
are allowed. One with a direct path from the output voltage to the control voltage
(numerator and denominator of equal degree, as in a PI) is refused where the output
voltage steps at a switching instant (boost, buck-boost, flyback): the control voltage
would step with it, and the model does not follow that.
All responses can be evaluated at s = 0. The exact models take 0.001 rad/s for it, so a
loop gain with its integrator is very large there and not infinite.

Requires numpy and scipy; tested with Python 3.13, numpy 2.5 and scipy 1.18, and with
Python 3.12, numpy 2.3 and scipy 1.17. Run the file to print a self-test on the pocketbook's
examples.
Its last line counts the cases of _checks(): inputs for which an earlier version of
this file returned a number that looked right and was not.
"""
import itertools
import sys
import warnings
import numpy as np
from scipy.linalg import expm, lstsq, matrix_balance
from scipy.optimize import brentq, fsolve, minimize_scalar
from scipy.signal import tf2ss


# ---------------------------------------------------------------- checks of the arguments
def _said(v):
    """A value as the caller wrote it, for a message."""
    if v is None or np.ndim(v) == 0:
        return repr(v)
    v = np.asarray(v).ravel().tolist()
    return repr(v[0] if len(v) == 1 else v)


def _need(**kw):
    """Arguments that have to be positive numbers."""
    for name, v in kw.items():
        if v is None or not np.all(np.isfinite(v)) or np.any(np.asarray(v, float) <= 0):
            raise ValueError("%s must be positive (got %s)" % (name, _said(v)))


def _nonneg(**kw):
    """Arguments that must not be negative."""
    for name, v in kw.items():
        if v is None or not np.all(np.isfinite(v)) or np.any(np.asarray(v, float) < 0):
            raise ValueError("%s must not be negative (got %s)" % (name, _said(v)))


def _given(**kw):
    """Arguments that may be left out (None), and have to be positive if they are there."""
    _need(**{name: v for name, v in kw.items() if v is not None})


def _finite(**kw):
    """Arguments of either sign: numbers, neither infinite nor NaN."""
    for name, v in kw.items():
        if v is not None and not np.all(np.isfinite(v)):
            raise ValueError("%s must be a finite number (got %s)" % (name, _said(v)))


def _part(**kw):
    """Arguments that are a part of the period."""
    for name, v in kw.items():
        if not 0.0 < v <= 1.0:
            raise ValueError("%s is a part of the period, above 0 and up to 1 (got %s)"
                             % (name, _said(v)))


def _stage2(Lf, RLf, Cf, Rcf):
    """The second filter stage is there, inductor and capacitor, or it is not."""
    if (Lf is None) != (Cf is None):
        raise ValueError("a second filter stage needs both Lf and Cf")
    if Lf is None and (RLf or np.any(Rcf)):
        raise ValueError("RLf and Rcf belong to a second filter stage: give Lf and Cf")
    _given(Lf=Lf)
    _nonneg(RLf=RLf)


def _one(**kw):
    """Arguments that have to be single numbers."""
    for name, v in kw.items():
        if v is not None and np.ndim(v) != 0:
            raise ValueError("%s must be a single number for this converter: lists of "
                             "capacitors are taken by Buck and Forward only" % name)


def _blank(ttrip, tb):
    """The comparator has to trip after the blanking time, or it does not decide the
    on-time and there is no current loop to describe."""
    if ttrip <= tb:
        raise ValueError("the comparator would trip inside the blanking time: the on-time "
                         "is pinned, the loop open")


def _command(c, ttrip):
    """A hand model answers only for a command that the controller can give, as the exact
    models do: the comparator has to trip before Dmax Ts."""
    if ttrip > c.Dmax*c.Ts*(1.0 + 1e-12):
        raise ValueError("the comparator would have to trip at %.3f of the period, later than "
                         "the duty limit Dmax = %.3f (to size a converter first, give it a "
                         "Dmax of 1)" % (ttrip/c.Ts, c.Dmax))


def _early(A, c, x, row, slope, off, t0, t1):
    """The comparator's input row.x + slope t + off on the way from t0 to t1, with
    dx/dt = A x + c and x the state at t0: the first instant at which it is not below zero
    before t1 (None: there is none), and the state at t1. It is looked at 8 times or more per
    period of the fastest oscillation, and at every maximum between two of these instants."""
    n, span = len(A), t1 - t0
    if span <= 0.0:
        return None, x
    w = abs(np.linalg.eigvals(A).imag).max()
    k = int(np.clip(np.ceil(8.0*span*w/(2.0*np.pi)), 8, 4000))
    h, M = span/k, np.zeros((n + 1, n + 1))
    M[:n, :n], M[:n, n] = A, c
    E, r, y = expm(M*h), np.append(row, off), np.append(x, 1.0)
    rise = lambda v: r @ (M @ v) + slope
    if r @ y + slope*t0 >= 0.0:
        return t0, x
    for i in range(k):
        t, z, top = t0 + i*h, E @ y, None
        at = lambda q: r @ (expm(M*q) @ y) + slope*(t + q)
        if i < k - 1 and r @ z + slope*(t + h) >= 0.0:
            top = h
        elif rise(y) > 0.0 > rise(z):            # a maximum inside this step
            top = brentq(lambda q: rise(expm(M*q) @ y), 0.0, h, xtol=1e-12*span)
        if top is not None and at(top) > 0.0:
            return t + brentq(at, 0.0, top, xtol=1e-12*span), x
        y = z
    return None, y[:n]


def _not_first(t, t1, T):
    """What is wrong with an operating point whose trip is not the comparator's first."""
    if t is None:
        return ValueError("at the trip instant that this duty cycle asks for, %.3f of the "
                          "period, the sensed signal is not rising: the comparator does not "
                          "trip there" % (t1/T))
    return ValueError("the comparator would trip at %.3f of the period already, not at the %.3f "
                      "that this duty cycle asks for: its input passes the control voltage "
                      "earlier (a ringing output filter, or too little ramp)" % (t/T, t1/T))


def _warn(text):
    """A warning that points at the line of the caller's own script."""
    f, level = sys._getframe(1), 2
    while f.f_back is not None and f.f_globals.get("__name__") == __name__:
        f, level = f.f_back, level + 1
    warnings.warn(text, stacklevel=level)


def _qp(c, m, given, name="m_c D'"):
    """Sets c.Qp = 1/[pi (m - 1/2)] of the pole pair at half the switching frequency. If it
    is not positive the ramp does not damp that pair: the rule for the gain margin does not
    apply, and a voltage loop can make the converter unstable even where the current loop
    alone is stable (the push-pull converter between its two limits, Chapter 20). The
    converter says so at once if a ramp was given and is too small. Without a ramp (the
    usual first step: build the converter, then ask it for ramp()) its hand model says
    so when it is used."""
    c.Qp = 1.0/(np.pi*(m - 0.5)) if m != 0.5 else np.inf
    c._damp = (name, m, False)
    if given:
        _undamped(c)


def _undamped(c):
    """Warn, once for a converter, that Q_p is not positive."""
    name, m, told = c._damp
    if m <= 0.5 and not told:
        c._damp = (name, m, True)
        _warn("%s = %.3f is not above 1/2, so Q_p is not positive: the ramp does not damp "
              "the current loop, and the rule for the gain margin does not apply"
              % (name, m))


def _he(x):
    """The sampling gain x/(e^x - 1), with its limit near x = 0."""
    x = np.asarray(x, dtype=complex)
    small = abs(x) < 1e-5
    xs = np.where(small, 1.0, x)
    return np.where(small, 1.0 - x/2.0 + x*x/12.0, xs/np.expm1(xs))


def _ex(x):
    """(1 - e^-x)/x, with its limit near x = 0."""
    x = np.asarray(x, dtype=complex)
    small = abs(x) < 1e-5
    xs = np.where(small, 1.0, x)
    return np.where(small, 1.0 - x/2.0, -np.expm1(-xs)/xs)


def _ey(x):
    """[1 - (1 - e^-x)/x]/x, with its limit near x = 0."""
    x = np.asarray(x, dtype=complex)
    small = abs(x) < 1e-4
    xs = np.where(small, 1.0, x)
    return np.where(small, 0.5 - x/6.0, (1.0 - _ex(xs))/xs)


_trapz = getattr(np, "trapezoid", None) or np.trapz


def _nint(comp):
    """Number of integrators of a compensator (num, den): the roots of den at zero."""
    den = np.trim_zeros(np.atleast_1d(np.asarray(comp[1], float)), "f")
    return len(den) - len(np.trim_zeros(den, "b"))


def _css(comp):
    """Compensator (num, den) as state equations with scaled states: Ac, Bc, Cc, Dc. The
    integrator is the last state: nothing depends on its value but the output."""
    if _nint(comp) != 1:
        raise ValueError("the compensator must contain exactly one integrator")
    Ac, Bc, Cc, Dc = tf2ss(*comp)
    Ab, T = matrix_balance(Ac, permute=False)
    d = np.diag(T)
    return Ab, Bc[:, 0]/d, Cc[0]*d, float(Dc[0, 0])


def _bank(C, Rc):
    """Capacitors in parallel as a list of (C, ESR): one ESR for all, or one for each."""
    C = np.atleast_1d(np.asarray(C, dtype=float))
    Rc = np.atleast_1d(np.asarray(Rc, dtype=float))
    if Rc.size not in (1, C.size):
        raise ValueError("give one ESR for all capacitors or one for each: %d capacitors, "
                         "%d ESR values" % (C.size, Rc.size))
    _need(C=C)
    _nonneg(Rc=Rc)
    return list(zip(C, Rc if Rc.size == C.size else np.full(C.size, Rc[0])))


def _Ybank(bank, s):
    """Admittance of capacitors in parallel, each with its ESR (zero at s = 0)."""
    return sum(s*c/(1.0 + s*c*r) for c, r in bank)


def _Zload(R, C, Rc, s):
    """The load R in parallel with the capacitors: finite at s = 0 as well."""
    return 1.0/(1.0/R + _Ybank(_bank(C, Rc), np.asarray(s, dtype=complex)))


class Buck:
    """Power stage, current sense and ramp. Give the ramp as Se (V/s) or as mc = 1 + Se/Sn,
    not as both.
    td: turn-off delay of comparator and driver. tb: leading-edge blanking time.
    Lf, RLf, Cf, Rcf: second filter stage (inductor, its resistance, capacitor, its ESR).
    phases: number of interleaved phases; L, Ri and the ramp belong to one phase. L and Ri
    may each be a list with one value per phase: Exact then follows the unequal phases
    (currents(), multipliers(), stable(), gain_margin()), and the hand values are those of
    the equal phase that gives the same sums, N/sum(1/L) and N/sum(1/Ri). The ramp is one
    slope for all phases: with unequal phases give it as Se (mc would refer to that equal
    phase).
    diode: the lower switch conducts one way only, a diode or a transistor that is turned off
    when its current reaches zero (one phase; Chapter 26). Below the load current Iocrit the
    inductor current then stops in every period: ccm is False, D and ton (duty cycle of the
    switch, on-time), Ds (part of the period in which the current falls), Ipk and Vc are the
    operating point, and kpk, Gp, geq, Kdc, wp and tlag the constants of the hand model."""

    def __init__(self, Vg, Vo, L, C, Rc, R, Fs, Ri, Se=None, mc=None, td=0.0, tb=0.0,
                 Lf=None, RLf=0.0, Cf=None, Rcf=0.0, phases=1, diode=False):
        if phases != int(phases) or phases < 1:
            raise ValueError("phases must be a whole number, 1 or more (got %r)" % (phases,))
        self.N = N = int(phases)                 # L, Ri and the ramp are those of one phase
        Ls, Ris = (np.atleast_1d(np.asarray(v, dtype=float)) for v in (L, Ri))
        for name, v in (("L", Ls), ("Ri", Ris)):
            if v.size not in (1, N):
                raise ValueError("%s: one value for all phases or one for each of the %d"
                                 % (name, N))
        _need(Vg=Vg, Vo=Vo, L=Ls, R=R, Fs=Fs, Ri=Ris)
        _nonneg(td=td, tb=tb)
        _stage2(Lf, RLf, Cf, Rcf)
        _finite(Se=Se, mc=mc)
        if Se is not None and mc is not None:
            raise ValueError("the ramp is given twice, as Se and as mc: give one of them (in a "
                             "copy of a set of values, set the other to None)")
        if Vo >= Vg:
            raise ValueError("a buck converter needs Vo below Vg (got %g V from %g V)"
                             % (Vo, Vg))
        self.Ls = Ls if Ls.size == N else np.full(N, Ls[0])
        self.Ris = Ris if Ris.size == N else np.full(N, Ris[0])
        self.equal = bool(np.ptp(self.Ls) == 0.0 and np.ptp(self.Ris) == 0.0)
        L, Ri = float(N/np.sum(1.0/self.Ls)), float(N/np.sum(1.0/self.Ris))
        self.Vg, self.Vo, self.L, self.C, self.Rc, self.R = Vg, Vo, L, C, Rc, R
        self.Fs, self.Ri, self.Ts = Fs, Ri, 1.0/Fs
        self.td, self.tb = td, tb
        self.Lf, self.RLf, self.Cf, self.Rcf = Lf, RLf, Cf, Rcf
        self.eps = 0.0                           # losses (a Forward sets it)
        self.bank1 = _bank(C, Rc)
        self.bank2 = _bank(Cf, Rcf) if Lf is not None else None
        self.D = Vo/Vg
        self.Dp = 1.0 - self.D
        self.Sn = Ri*(Vg - Vo)/L                 # on-time slope of the sensed current, V/s
        self.Sf = Ri*Vo/L                        # off-time slope (magnitude), V/s
        self.Se = (mc - 1.0)*self.Sn if mc is not None else (Se or 0.0)
        self.mc = 1.0 + self.Se/self.Sn
        self.mcDp = self.mc*self.Dp              # m_c D' = (Sn + Se)/(Sn + Sf)
        self.Io = Vo/(R + (RLf if Lf is not None else 0.0))
        self.dIL = Vo*self.Dp*self.Ts/L          # ripple of iL while it never stops
        self.diode, self.ccm = bool(diode), True
        if diode:
            if N > 1:
                raise ValueError("diode=True, a rectifier that conducts one way only, is "
                                 "worked out for one phase")
            self.Iocrit = 0.5*self.dIL
            self.ccm = self.Io > self.Iocrit
        if self.ccm:
            _qp(self, self.mcDp, self.Se != 0)
            self.ton, self.Ds, self.Ipk = self.D*self.Ts, self.Dp, self.Io/N + 0.5*self.dIL
            self.Vc = Ri*self.Ipk - self.Sn*td + self.Se*(self.ton - td)
        else:
            _triangle(self, Vg - Vo, 0.0, Vo, 0.0, L)
            _packet(self)

    def Znet(self, s):
        """The filter as the inductor sees it: v1 = Z11 iL + Z21 io, vo = Z21 iL + Z22 io."""
        s = np.asarray(s, dtype=complex)
        Y1 = _Ybank(self.bank1, s)
        if self.Lf is None:                      # single stage: one node, load included
            Z = 1.0/(1.0/self.R + Y1)
            return Z, Z, Z
        Zb = 1.0/(1.0/self.R + _Ybank(self.bank2, s))
        Zs = self.RLf + s*self.Lf
        den = 1.0 + Y1*(Zs + Zb)
        return (Zs + Zb)/den, Zb/den, Zb*(1.0 + Y1*Zs)/den

    def He(self, s):                             # sampling gain, exact form
        return _he(np.asarray(s, dtype=complex)*self.Ts)

    def netlist(self, comp=None, src=None, cpl=0.0):
        """The converter as a solved Circuit, for Chapter 25 (its input impedance, a filter src
        in front of it, a load of constant power) and with a diode as its lower switch. For
        one phase."""
        if self.N > 1:
            raise ValueError("this is worked out for one phase: for N equal phases take the "
                             "equivalent one, a Buck with L/N and Ri/N")
        vref = self.Vo if self.Lf is None else self.Vo*self.R/(self.R + self.RLf)
        Io = vref/self.R
        net, guess = Net(), {"iL": Io - self.dIL/2.0 if self.ccm else 0.0}
        _source(net, src, guess, self.Vg, self.Vo*Io)
        net.Q("in", "x", "Q1")
        if self.diode:
            net.D("0", "x", "D2")
        else:
            net.Q("x", "0", "Q2")
        a = "out" if self.Lf is None else "v1"
        net.L("x", a, self.L, "iL")
        for k, (c, r) in enumerate(self.bank1):
            net.C(a, "0", c, "vC%d" % k, r=r)
            guess["vC%d" % k] = self.Vo
        if self.Lf is not None:                  # Vo is the voltage of node v1
            net.L("v1", "out", self.Lf, "iLf", r=self.RLf)
            guess["iLf"] = Io
            for k, (c, r) in enumerate(self.bank2):
                net.C("out", "0", c, "vCf%d" % k, r=r)
                guess["vCf%d" % k] = vref
        _load(net, self.R, vref, cpl)
        if self.diode:
            g0, prog = {"Q1": 0}, [[("clk", 0.0, {"Q1": 1}), ("trip", self.td, {"Q1": 0})]]
        else:
            g0 = {"Q1": 0, "Q2": 1}
            prog = [[("clk", 0.0, {"Q2": 0, "Q1": 1}), ("trip", self.td, {"Q1": 0, "Q2": 1})]]
        c = Circuit(net, prog, g0, self.Ts, self.Ri, [("Q1", 1.0)], self.Vg, vref, Se=self.Se,
                    tb=self.tb, guess=guess, Vc0=self.Vc)
        if self.diode:
            c.ptol = 1e-8                        # see Forward.circuit
        c = _mode_of(c.solve(), self.td, "D2") if self.diode else c.solve()
        return c.close(comp) if comp is not None else c


def type2(wI, wz, wpc):
    """Type II compensator A(s) = wI (1 + s/wz) / (s (1 + s/wpc)), as (num, den)."""
    return [wI/wz, wI], [1.0/wpc, 1.0, 0.0]


def A_of_s(comp, s):
    return np.polyval(comp[0], s)/np.polyval(comp[1], s)


# ---------------------------------------------------------------- closed-form models
def _one_line(b, s, beta_r, beta_f, theta, at):
    """iL (He + s Ts mcD') = e^(-s td) vc/Ri + gx vg - v1/Rx,  with the filter as a two-port.
    theta Ts/L is what the turn-off delay adds to gx and to 1/Rx."""
    s = np.asarray(s, dtype=complex)
    Z11, Z21, Z22 = b.Znet(s)
    den = b.He(s) + s*b.Ts*b.mcDp
    L, Ri = b.L/b.N, b.Ri/b.N                    # N phases: the sum of their currents
    inv_Rx = (b.Ts/L)*(b.mcDp - beta_r + theta)
    gx = (b.Ts/L)*(b.D*b.mcDp - beta_f + theta)
    q = den + Z11*inv_Rx + b.eps                 # eps: what losses add (Chapter 18)
    lag = np.exp(-s*b.td)
    if at == "first":                            # responses of the first capacitor's voltage
        return lag*Z11/(Ri*q), gx*Z11/q, Z21*(den + b.eps)/q
    return lag*Z21/(Ri*q), gx*Z21/q, Z22 - Z21*Z21*inv_Rx/q      # Gvc, Gvg, Zo


def _triangle(c, V1, r1, V2, r2, Lt):
    """Operating point in discontinuous conduction (Chapter 26): the current of the inductor
    L rises from zero to Ipk in ton and falls to zero in Ds Ts. V1 - r1 i drives it up, through
    the inductance Lt (L and what is in series with it), V2 + r2 i takes it down."""
    Ts, L = c.Ts, c.L
    up = lambda i: Lt*i/(V1 - 0.5*r1*i)
    down = lambda i: L*i/(V2 + 0.5*r2*i)
    c.Ipk = i = brentq(lambda i: 0.5*i*(up(i) + down(i))/Ts - c.Io, 0.0, 1.02*c.dIL,
                       xtol=1e-15, rtol=1e-14)
    c.ton, c.Lt = up(i), Lt
    c.D, c.Ds = c.ton/Ts, down(i)/Ts
    c.von, c.voff = V1 - 0.5*r1*i, V2 + 0.5*r2*i
    # output current per ampere of peak current
    c.kpk = c.D + c.Ds + 0.25*i*(c.D*r1/c.von - c.Ds*r2/c.voff)


def _packet(c, n=1.0, tf=0.0, Lm=None):
    """Constants of the hand model in discontinuous conduction. n: amperes of sensed current
    per ampere of iL, and volts at L per volt of vg. t1: the comparator trips on the current
    that flows at this time after the clock."""
    c.t1 = c.ton - c.td - tf
    gi = (c.ton - c.t1/c.mc)/c.Lt                # peak current per volt across Lt
    Rs = getattr(c, "Rs", c.Ri*n)                # volts per ampere of iL
    c.gvc = 1.0/(Rs*c.mc)                        # and per volt of control
    c.gpk = n*gi - (c.t1/(n*c.mc*Lm) if Lm else 0.0)          # and per volt of input
    c.Gp = c.kpk*gi + 0.5*c.Ipk*(c.Ds/c.voff - c.D/c.von)     # the stage as a load
    c.geq = c.kpk*c.gpk - 0.5*n*c.Ipk*c.D/c.von
    Rx, cap = c.R + (c.RLf if c.Lf is not None else 0.0), sum(x for x, _ in c.bank1)
    if c.Lf is not None:
        cap += sum(x for x, _ in c.bank2)
    gl = 1.0/Rx + c.Gp
    c.Kdc, c.wp = c.kpk*c.gvc/gl*c.R/Rx, gl/cap
    c.tlag = c.td + 0.5*c.Ds*c.Ts                # delay of the packet at low frequency
    c.Vc = Rs*c.Ipk - c.Sn*(c.td + tf) + c.Se*(c.ton - c.td)
    c.Qp, c._light = 0.0, (n, tf, Lm)


def _packets(c, s, at):
    """Hand model of Chapter 26, for discontinuous conduction: a current source that sends one
    packet of charge per period. Gvc, Gvg, Zo."""
    _blank(c.ton - c.td, c.tb)
    s = np.asarray(s, dtype=complex)
    n, tf, Lm = c._light
    ton, ts, t1, Ts = c.ton, c.Ds*c.Ts, c.t1, c.Ts
    Eon, Ets, E1 = _ex(s*ton), _ex(s*ts), t1*_ex(s*t1)
    kick = c.kpk*c.gvc*Ets*np.exp(-s*(c.td + tf))      # output current per volt of control
    # one volt more across the inductor: the packet at a fixed turn-off instant (it grows
    # through the on-time and stays higher until the current is back at zero), and what the
    # comparator does about it
    on = (ton*ton*_ey(s*ton) + ts*ton*Ets*Eon)/(Ts*c.Lt)
    off = ts*ts*_ey(s*ts)/(Ts*c.L)
    trip = kick*getattr(c, "Rs", c.Ri*n)*E1/c.Lt
    Yo = on + off - trip
    Yg = n*(on - trip) - (kick*c.Ri*E1/Lm if Lm else 0.0)
    Z11, Z21, Z22 = c.Znet(s)
    q = 1.0 + Z11*Yo
    if at == "first":
        return kick*np.exp(s*tf)*Z11/q, Yg*Z11/q, Z21/q
    return kick*np.exp(s*tf)*Z21/q, Yg*Z21/q, Z22 - Z21*Z21*Yo/q


# ---------------------------------------------------------------- Chapter 27: the current signal
class CurrentTransformer:
    """Current transformer for the sensed current of an isolated converter (Chapter 27): one turn
    in the common return lead of the transistors whose current is sensed, and on the other side
    of the barrier a winding of N turns with the inductance L. A diode (VF, rF) leads its
    current to the burden resistor, and a clamp of the voltage Vz (a Zener diode with a diode
    against it) resets the core while the transistors are off. It is given to a converter as
    ct=...; Ri stays the volts per ampere of primary current, and the burden resistor is
    Rb = N Ri. tau(Ri): time constant with which the signal droops.
      sync    True: a transistor in the place of the diode, on together with the primary
              switches; it passes the current both ways. rF is then its resistance, and VF
              the drop with which it conducts while its gate is off"""

    def __init__(self, N, L, VF=0.5, rF=0.0, Vz=10.0, sync=False):
        _need(N=N, L=L, Vz=Vz)
        _nonneg(VF=VF, rF=rF)
        self.N, self.L, self.VF, self.rF, self.Vz, self.sync = N, L, VF, rF, Vz, bool(sync)
        self.Von = 0.0 if sync else VF           # what is lost on the way to the burden

    def tau(self, Ri):
        return self.L/(self.N*Ri + self.rF)

    def signal(self, Ri, i0, m, t):
        """Voltage of the burden resistor at the time t after a transistor has closed on the
        primary current i0, which then rises with m amperes per second."""
        Rb, tau = self.N*Ri, self.tau(Ri)
        E = np.exp(-t/tau)
        return Ri*i0*E + (Ri*m*tau - self.Von*Rb/(Rb + self.rF))*(1.0 - E)

    def _net(self, net, sense, Ri, guess):
        """Puts itself between the sources of the sensed transistors and the return, and gives
        what the comparator then sees: the current of the burden resistor times N."""
        names, p = [name for name, _ in sense], net._n("ct_p")
        for d in net.dev:
            if d["name"] in names:               # (0.1 mOhm: a reverse current through two
                d["a"], d["r"] = p, max(d["r"], 1e-4)        # ideal devices has no answer)
        net.W("ct_p", "0", 1.0, name="Wct", core="ct_c")
        net.L("ct_c", "0", self.L/self.N**2, "ict")
        net.W("ct_1", "0", self.N, name="Wcs", core="ct_c")
        if self.sync:                            # Circuit makes its gate signal
            net.Q("ct_b", "ct_1", "Dct", ron=max(self.rF, 1e-3), vsd=self.VF)
        else:
            net.D("ct_1", "ct_b", "Dct", vf=self.VF, rf=self.rF)
        net.R("ct_b", "0", self.N*Ri, "Rb")
        net.D("0", "ct_1", "Dz", vf=self.Vz)
        guess["ict"] = 0.0
        return [("Rb", float(self.N))]


def _side(c, side, ct):
    """Where the current is sensed: on the primary side (ct: by a current transformer), or on
    the secondary side."""
    if side not in ("primary", "secondary"):
        raise ValueError('side is "primary" or "secondary": the side of the barrier on which '
                         'the current is sensed')
    if ct is not None and side != "primary":
        raise ValueError("the current transformer ct carries the primary current over the "
                         "barrier: with side=\"secondary\" there is none")
    c.side, c.ct, c.Sd, c.Vd = side, ct, 0.0, 0.0


def _droop(c, Ipk, slope, ton, Toff):
    """What a current transformer takes off the sensed signal: Sd, the slope of the droop at
    the instant at which the comparator trips (V/s), and Vd, what is missing by then (V). Ipk:
    peak of the primary current, slope: its rise in V/s as the comparator sees it, ton: on-time,
    Toff: the time left for the reset of its core. A current that is negative at the turn-on:
    the clamp drives the core the wrong way for tneg, and the diode's drop has the rest of the
    period to bring it back, which it can if Vz is below Vzmax."""
    c.tneg, c.Vzmax = 0.0, np.inf
    if c.ct is None:
        return
    ct, Ri, t = c.ct, c.Ri, max(ton - c.td, 0.0)
    m = slope/Ri
    i0 = Ipk - m*ton
    if i0 < -1e-3*Ipk and not ct.sync:
        c.tneg = -i0/m
        c.Vzmax = ct.VF*(ton + Toff - c.tneg)/c.tneg
    vb = ct.signal(Ri, i0, m, t)
    c.Vd = Ri*(i0 + m*t) - vb
    c.Sd = (vb*(1.0 + ct.rF/(ct.N*Ri)) + ct.Von)/ct.L*ct.N*Ri
    # the magnetizing current of the core at the turn-off, and the time it takes to go
    c.Ict = Ipk/ct.N - ct.signal(Ri, i0, m, ton)/(ct.N*Ri)
    c.tct = ct.L*c.Ict/ct.Vz
    if c.tct > Toff:
        raise ValueError("the core of the current transformer cannot reset: it needs %.2f us "
                         "at %g V, and the transistors are off for %.2f us" % (
                             1e6*c.tct, ct.Vz, 1e6*Toff))


def _oneway(c):
    """The hand models want a sensed current that a current transformer can pass."""
    if c.tneg > 0:
        raise ValueError("the sensed current is negative for %.2f us after the turn-on, and the "
                         "diode of the current transformer blocks it: the clamp drives the core "
                         "the other way, and the signal is not that of the hand model "
                         "(Section 27.4). Use Exact, with a clamp voltage Vz below %.1f V, or "
                         "a transistor in the place of the diode: CurrentTransformer(..., "
                         "sync=True)" % (1e6*c.tneg, c.Vzmax))


def _sensegate(net, prog, gates0):
    """Adds the gate of the transistor in a current transformer to a gate program: on from the
    turn-on of the primary switches after the clock to their turn-off after the trip."""
    if not any(d["name"] == "Dct" and d["kind"] == "Q" for d in net.dev):
        return prog, dict(gates0)
    primary, out = {"Q1", "QA", "QB", "QC", "QD"}, []
    for p in prog:
        on = max((off, k) for k, (ref, off, ch) in enumerate(p)
                 if ref == "clk" and any(ch.get(q) for q in primary))[1]
        end = min((off, k) for k, (ref, off, ch) in enumerate(p)
                  if ref == "trip" and primary & set(ch))[1]
        out.append([(ref, off, dict(ch, Dct=int(k == on)) if k in (on, end) else ch)
                    for k, (ref, off, ch) in enumerate(p)])   # with the switches themselves
    return out, dict(gates0, Dct=0)


def _power(c):
    """The devices of a Circuit that carry power: not those of a current transformer."""
    return [j for j, d in enumerate(c.net.dev) if d["name"] not in ("Dct", "Dz")]


def _second(net, n2, C2, Rc2, R2, Llk1, Llk2, Rsec2, VF2, rF2):
    """The isolated output of a bias supply (Chapter 27): a winding of n2 turns per primary turn
    that conducts while the switch is off, its leakage inductance, a rectifier, and node
    "out2" with a capacitor and a load."""
    net.W("0", "t1", n2, name="Ws2")
    a = "t1"
    if Llk2 > 0:
        net.L("t1", "t2", Llk2, "i2", r=Rsec2)
        a = "t2"
    elif Rsec2 > 0:
        net.R("t1", "t2", Rsec2)
        a = "t2"
    net.D(a, "out2", "D2", vf=VF2, rf=rF2)
    net.C("out2", "0", C2, "v2", r=Rc2)
    net.R("out2", "0", R2)


def _norefined():
    raise ValueError("there is no refined model for discontinuous conduction: pocket follows "
                     "the packets at any frequency")


def _hand_ok(b):
    """The hand models of the buck converter hold for equal phases whose comparator
    decides the on-time. Exact makes the same test."""
    if not b.equal:
        raise ValueError("pocket and refined are for equal phases: use Exact for unequal "
                         "ones")
    if not b.ccm:
        _norefined()
    _blank(b.D*b.Ts - b.td, b.tb)
    _undamped(b)


def pocket(b, s, at="load"):
    """The pocketbook's complete model (Ridley's), with the exact sampling gain."""
    if isinstance(b, Forward):
        return _forward(pocket, b, s, at)
    if hasattr(b, "pocket"):                     # from Chapter 19 on: their own
        return b.pocket(s)
    if not b.ccm:
        return _packets(b, s, at)
    _hand_ok(b)
    return _one_line(b, s, 0.5, b.D*(1.0 - b.D/2.0), b.td/b.Ts, at)


def refined(b, s, at="load"):
    """Feedforward gains as functions of frequency:
    k_r(s) = (Ri/sL)(1 - He),  k_f(s) = (Ri/sL)(D He - W),  W = (1 - e^-sDTs)/(1 - e^-sTs).
    A turn-off delay takes (Ri/sL)(1 - e^-s td) from k_r and adds it to k_f."""
    if isinstance(b, Forward):
        return _forward(refined, b, s, at)
    if hasattr(b, "pocket"):
        raise ValueError("there is no refined model for this converter: use pocket or Exact")
    _hand_ok(b)
    s = np.asarray(s, dtype=complex)
    x, D, a = s*b.Ts, b.D, b.td/b.Ts
    small = abs(x) < 1e-5                        # the limits at low frequency: k_r and k_f
    xs = np.where(small, 1.0, x)                 # of the pocket model, and the delay
    He = b.He(s)
    W = np.expm1(-xs*D)/np.expm1(-xs)
    beta_r = np.where(small, 0.5 - x/12.0, (1.0 - He)/xs)
    beta_f = np.where(small, D*(1.0 - D/2.0) - D*D*(3.0 - 2.0*D)*x/12.0, (W - D*He)/xs)
    theta = np.where(small, a*(1.0 - a*x/2.0), -np.expm1(-xs*a)/xs)
    return _one_line(b, s, beta_r, beta_f, theta, at)


# ---------------------------------------------------------------- exact model
def _each(fun, s):
    """fun at every s of an array. Zero is taken as 0.001 rad/s: a state that only integrates
    (a magnetizing current, a compensator) would make the exact models divide by zero."""
    s = np.atleast_1d(np.asarray(s, dtype=complex))
    return np.array([fun(x if x != 0.0 else 1e-3j) for x in s])


def _integrals(A, s, t, E, T):
    """G, the integral of e^((A - s) x) from 0 to t (E is its value at t), and the integral of
    G. Near s = 0 a state that only integrates makes A - s singular; there the exponential
    of a larger matrix gives both without a division."""
    N = len(A)
    I = np.eye(N)
    Ms = A - s*I
    if abs(s)*T > 1e-4:
        G = np.linalg.solve(Ms, E - I)
        return G, np.linalg.solve(Ms, G - t*I)
    Z = np.zeros((3*N, 3*N), dtype=complex)
    Z[:N, :N], Z[:N, N:2*N], Z[N:2*N, 2*N:] = Ms, I, I
    X = expm(Z*t)
    return X[:N, N:2*N], X[:N, 2*N:]


def _node(bank, G):
    """A node fed by a current i, loaded by the conductance G and by the capacitors of bank:
    v = a i + w.vC   and   dvC/dt = e i + F vC   (vC: the capacitor voltages)."""
    n = len(bank)
    w, e, F = np.zeros(n), np.zeros(n), np.zeros((n, n))
    ideal = [k for k, (_, r) in enumerate(bank) if r == 0.0]
    if len(ideal) > 1:
        raise ValueError("add up the capacitors that have no ESR and give them as one")
    g = G + sum(1.0/r for _, r in bank if r > 0.0)
    if ideal:                                    # the node is at that capacitor's voltage
        k0 = ideal[0]
        c0 = bank[k0][0]
        a, w[k0], e[k0], F[k0, k0] = 0.0, 1.0, 1.0/c0, -g/c0
        for j, (cj, rj) in enumerate(bank):
            if j != k0:
                F[j, j], F[j, k0], F[k0, j] = -1.0/(rj*cj), 1.0/(rj*cj), 1.0/(rj*c0)
    else:
        a = 1.0/g
        w = np.array([a/r for _, r in bank])
        for k, (ck, rk) in enumerate(bank):
            F[k], e[k] = w/(rk*ck), a/(rk*ck)
            F[k, k] -= 1.0/(rk*ck)
    return a, w, e, F


def _network(b):
    """State-space form of the filter. States: iL, the voltages of the first capacitors and,
    with a second stage, iLf and the voltages of the second capacitors. Returns A, the rows
    that give v1 and vo, the input vector of io, and the direct gains of io to vo and v1."""
    a1, w1, e1, F1 = _node(b.bank1, 1.0/b.R if b.Lf is None else 0.0)
    j = 1 + len(w1)                              # index of iLf
    if b.Lf is None:
        A = np.zeros((j, j))
        A[0, 0], A[0, 1:], A[1:, 0], A[1:, 1:] = -a1/b.L, -w1/b.L, e1, F1
        row = np.concatenate([[a1], w1])
        return A, row, row, np.concatenate([[-a1/b.L], e1]), a1, a1
    a2, w2, e2, F2 = _node(b.bank2, 1.0/b.R)
    n = j + 1 + len(w2)
    A, r1, ro, Bo = np.zeros((n, n)), np.zeros(n), np.zeros(n), np.zeros(n)
    r1[0], r1[1:j], r1[j] = a1, w1, -a1          # v1 = a1 (iL - iLf) + w1.vC
    ro[j], ro[j + 1:] = a2, w2                   # vo = a2 (iLf + io) + w2.vCf
    A[0] = -r1/b.L
    A[1:j, 0], A[1:j, j], A[1:j, 1:j] = e1, -e1, F1
    A[j] = (r1 - ro)/b.Lf
    A[j, j] -= b.RLf/b.Lf
    A[j + 1:, j], A[j + 1:, j + 1:] = e2, F2
    Bo[j], Bo[j + 1:] = -a2/b.Lf, e2
    return A, r1, ro, Bo, a2, 0.0


def _real(fun, f):
    """Frequencies inside the grid f at which fun turns real, and its value there."""
    im = lambda x: fun(2j*np.pi*x).imag
    v, out = np.array([im(x) for x in f]), []
    for i in np.where(np.sign(v[:-1]) != np.sign(v[1:]))[0]:
        fz = brentq(im, f[i], f[i + 1])
        if abs(im(fz)) <= max(abs(v[i]), abs(v[i + 1])):        # no pole
            out.append((fz, fun(2j*np.pi*fz).real))
    return out


class _Discontinuous(ValueError):
    """The inductor current reaches zero: the three circuits of Switched do not hold."""


class Exact:
    """Exact small-signal model. The circuit is linear between switching instants:
    dx/dt = A x + c + sum of bV_k q_k(t), q_k = 1 while the switch of phase k is on.
    Delaying one turn-off of phase k by dt adds the kick bV_k dt to the state. The comparator
    of a phase trips when  h x + Se t + const = 0  (t from the clock of that phase), and the
    switch opens td later. The clocks of N phases are T/N apart. The phases are equal, so a
    common signal moves all of them alike and the comparator of one phase tells it all."""

    def __new__(cls, b, *args, src=None, cpl=0.0, **kw):
        if src is not None or cpl or getattr(b, "diode", False):    # input filter, load of
            # constant power, a rectifier that conducts one way only: from the netlist
            if kw.get("sense", args[1] if len(args) > 1 else "load") != "load":
                raise ValueError("with an input filter, a load of constant power or a diode "
                                 "as its lower switch the compensator has to act on the "
                                 "load voltage")
            comp = kw.get("comp", args[0] if args else None)
            return (b.netlist if isinstance(b, Buck) else b.exact)(comp, src, cpl)
        if isinstance(b, Forward):                   # for a Forward: a circuit of its own in
            if b.sr or not b.ccm or b.ct or b.side != "primary":     # every interval;
                return b.exact(*args, **kw)          # transistors as rectifiers, discontinuous
            # conduction, a current transformer, the current of the secondary side: netlist
            try:
                return Switched(b, *args, **kw)
            except _Discontinuous:
                return b.exact(*args, **kw)
        if hasattr(b, "exact"):                      # from Chapter 19 on: from a netlist
            return b.exact(*args, **kw)
        return super().__new__(cls)

    def __init__(self, b, comp=None, sense="load", D=None, src=None, cpl=0.0):
        self.b, self.T, self.td, self.twin = b, b.Ts, b.td, None
        N, T, td = b.N, b.Ts, b.td
        Ap, r1, ro, Bo, Do, D1 = _network(b)
        if N > 1:                                # one inductor current for every phase
            idx = np.r_[np.zeros(N, dtype=int), 1:Ap.shape[0]]
            Ap, r1, ro, Bo = Ap[np.ix_(idx, idx)], r1[idx], ro[idx], Bo[idx]
        for k in range(N):                       # every phase has its own inductor
            Ap[k], Bo[k] = Ap[k]*b.L/b.Ls[k], Bo[k]*b.L/b.Ls[k]
        self.D = D = b.D if D is None else D
        self.comp, self.sense = comp, sense
        _blank(D*T - td, b.tb)
        vref = b.Vo if b.Lf is None else b.Vo*b.R/(b.R + b.RLf)     # dc load voltage
        if comp is None:                         # voltage loop open: vc is a constant
            n = Ap.shape[0]
            A, c, hv = Ap, np.zeros(n), np.zeros(n)
            hio, Dc, self.vrow = 0.0, 0.0, None
        else:                                    # compensator states: vc = A(s)(vref - vs)
            if sense == "load":
                rs, Ds = ro, Do
            elif sense == "first":
                rs, Ds, vref = r1, D1, b.Vo
            else:                                # split: vs = v1 + w, where w follows
                tau, k = sense[1], (sense[2] if len(sense) > 2 else 1.0)
                m = Ap.shape[0]                  # (tau/k) dw/dt = vo/k - v1 - w
                Ap = np.block([[Ap, np.zeros((m, 1))],
                               [(ro/k - r1)[None, :]*k/tau, -np.ones((1, 1))*k/tau]])
                Bo = np.append(Bo, (Do/k - D1)*k/tau)
                rs, Ds, vref = np.append(r1, 1.0), D1, vref/k
                r1, ro = np.append(r1, 0.0), np.append(ro, 0.0)
            Ac, Bc, Cc, Dc = _css(comp)
            nc = Ac.shape[0]
            m = Ap.shape[0]
            n = m + nc
            A = np.zeros((n, n))
            A[:m, :m], A[m:, :m], A[m:, m:] = Ap, -np.outer(Bc, rs), Ac
            c = np.concatenate([np.zeros(m), Bc*vref])
            self.vrow = np.concatenate([-Dc*rs, Cc])       # vc = vrow x + Dc (vref - Ds io)
            hv = -self.vrow
            hio = Dc*Ds
            Bo = np.concatenate([Bo, -Bc*Ds])
            r1, ro = np.concatenate([r1, np.zeros(nc)]), np.concatenate([ro, np.zeros(nc)])
        I = np.eye(n)
        bVs = [b.Vg/b.Ls[k]*I[k] for k in range(N)]                 # kick of each phase
        hk = [hv + b.Ris[k]*I[k] for k in range(N)]                 # its comparator row
        h = hk[0]

        def step(t):                             # e^{At} and its integral from 0 to t
            M = expm(np.block([[A, I], [np.zeros((n, n)), np.zeros((n, n))]])*t)
            return M[:n, :n], M[:n, n:]

        def forced(t):                           # e^{At}, and the state at time t that starts
            Et, G = step(t)                      # from zero at the clock of phase 0
            x = G @ c
            for k in range(N):                   # the on-time of phase k may wrap around T
                for a, e in ((k*T/N, min(k*T/N + D*T, T)), (0.0, k*T/N + D*T - T)):
                    if e > a and t > a:
                        x = x + step(t - min(e, t))[0] @ (step(min(e, t) - a)[1] @ bVs[k])
            return Et, x

        E, xT = forced(T)
        x0 = lstsq(I - E, xT)[0]                 # periodic state at the clock of phase 0
        self.trips = [((k/N + D)*T - td) % T or T for k in range(N)]
        xt = [Et @ x0 + xf for Et, xf in map(forced, self.trips)]   # states at the trips
        # the circuit leaves N - 1 current differences free, and the integrator's state
        # (the compensator's last): the N comparators settle them
        n0 = np.array([I[k] - I[0] for k in range(1, N)]
                      + ([I[-1]] if comp is not None else [])).reshape(-1, n).T
        ramp = b.Se*(D*T - td)
        H0 = np.array([hk[k] @ n0 for k in range(N)]).reshape(N, -1)
        res = np.array([hk[k] @ xt[k] + ramp for k in range(N)])
        if comp is None:                         # h_k x(trip_k) + ramp = Vc, the same for all
            y = np.linalg.solve(np.column_stack([H0, -np.ones(N)]), -res)[:-1]
        else:                                    # ... = Dc vref
            y = np.linalg.solve(H0, Dc*vref - res)
        xt = [x + n0 @ y for x in xt]
        self.x0, self._forced = x0 + n0 @ y, forced      # state at the clock of phase 0

        def slope(k):                            # velocity just before the trip of phase k
            early = self.trips[k] - 1e-9*T
            on = [((early - j*T/N) % T) < D*T for j in range(N)]    # these switches are on
            return A @ xt[k] + c + sum(bVs[j] for j in range(N) if on[j])
        f_on = slope(0)
        self.hks = hk
        self.Stots = [hk[k] @ slope(k) + b.Se for k in range(N)]
        self.c = c
        self.A, self.I, self.E, self.h, self.hio, self.n, self.N = A, I, E, h, hio, n, N
        self.Bo, self.Co, self.Do, self.C1, self.D1 = Bo, ro, Do, r1, D1
        self.bVs, self.bsum, self.xt, self.step = bVs, sum(bVs), xt[0], step
        self.E1 = step(D*T)[0]                   # on-time
        # from the turn-off of phase -m back to the trip of phase 0, m = 0 ... N-1
        self.dl = [(m*T/N - td) % T or T for m in range(N)]
        self.Ed = [step(d)[0] for d in self.dl]
        self.dg = [d - (1.0 - D)*T for d in self.dl]                 # > 0: it is on again
        self.Eg = [step(g)[0] if g > 0 else None for g in self.dg]
        self.hi = np.zeros(n)
        self.hi[0] = b.Ris[0]                    # current-loop part of the comparator row
        self.hv = h - self.hi                    # voltage-loop part
        self.Si = self.hi @ f_on + b.Se          # comparator slope from current and ramp
        self.Sv = self.hv @ f_on                 # slope added by the compensator's ripple
        self.Stot = self.Si + self.Sv
        self.Vc = self.hi @ xt[0] + ramp         # control voltage at the trip of phase 0
        self._first(Dc*vref if comp is not None else self.Vc)
        # Gvc is the plant's, with the voltage loop open, whether or not a compensator
        # was given
        self._open = self if comp is None else Exact(b, None, "load", D)

    def _first(self, level):
        """The equations of the operating point want the comparator's input to be zero at the
        trip instant. The comparator itself acts on the first crossing after the blanking time:
        its input has to be below zero until then, and rising."""
        b, D, T, N = self.b, self.D, self.T, self.N
        tb, t1 = b.tb, D*T - self.td             # from the clock of the phase
        for k in range(N):
            if self.Stots[k] <= 0.0:
                raise _not_first(None, t1, T)
            on = [((j - k)/N % 1.0)*T for j in range(N)]           # the clocks of all phases
            cuts = sorted({tb, t1} | {q for a in on for q in (a, (a + D*T) % T) if tb < q < t1})
            Et, xf = self._forced((k*T/N + tb) % T)
            x = Et @ self.x0 + xf
            for a, e in zip(cuts[:-1], cuts[1:]):
                drive = self.c + sum(self.bVs[j] for j in range(N)
                                     if (0.5*(a + e) - on[j]) % T < D*T)
                t, x = _early(self.A, drive, x, self.hks[k], b.Se, -level, a, e)
                if t is not None:
                    raise _not_first(t, t1, T)

    def _eq(self):
        if not self.b.equal:
            raise ValueError("this response is worked out for equal phases only; with "
                             "unequal phases Exact gives currents(), multipliers() and "
                             "gain_margin()")

    # building blocks at one complex frequency s
    def _R(self, s, B):                          # (sI - A)^-1 B: ordinary frequency response
        return np.linalg.solve(s*self.I - self.A, B)

    def _X(self, s):                             # sums the kicks of all earlier periods
        return np.linalg.inv(self.I - np.exp(-s*self.T)*self.E)

    def _Psi(self, s):                           # state at a trip instant per second of delay
        X, N = self._X(s), self.N                # of every phase
        P = sum(np.exp(-s*self.dl[m])*(self.Ed[m] @ (X @ self.bVs[-m % N])) for m in range(N))
        return np.exp(-s*self.td)*P

    def _Lam(self, s):                           # state at a trip instant per volt of vg
        X, N, lam = self._X(s), self.N, 0.0
        E1s = np.exp(-s*self.D*self.T)*self.E1
        for m in range(N):
            bg = self.bVs[-m % N]/self.b.Vg      # on-times that have ended, and the one
            lam = lam + np.exp(-s*self.dl[m])*(self.Ed[m] @ (X @ self._R(s, bg - E1s @ bg)))
            if self.Eg[m] is not None:           # that is under way
                lam = lam + self._R(s, bg - np.exp(-s*self.dg[m])*(self.Eg[m] @ bg))
        return lam

    def _den(self, s):
        return self.T*(self.Stot + self.h @ self._Psi(s))

    def _kick(self, s):                          # response of the state to the kick trains
        return np.exp(-s*self.td)*self._R(s, self.bsum)

    def _out(self, at):                          # row and direct io gain of vo or of v1
        return (self.C1, self.D1) if at == "first" else (self.Co, self.Do)

    # responses at the injected frequency (what a network analyzer reads)
    def Gvc(self, s, at="load"):
        """vo/vc of the plant: the voltage loop is open here, compensator or not."""
        self._eq()
        e = self._open
        C = e._out(at)[0]
        return _each(lambda x: C @ e._kick(x)/e._den(x), s)

    def Zo(self, s, at="load"):
        self._eq()
        C, Dd = self._out(at)

        def f(x):
            trip = (self.h @ self._R(x, self.Bo) + self.hio)/self._den(x)
            return C @ self._R(x, self.Bo) + Dd - (C @ self._kick(x))*trip
        return _each(f, s)

    def Gvg(self, s, at="load"):
        self._eq()
        C = self._out(at)[0]

        def f(x):
            trip = self.b.Vg*np.exp(-x*self.td)*(self.h @ self._Lam(x))/self._den(x)
            return (C @ self._R(x, self.bsum/self.b.Vg))*(self.D - trip)
        return _each(f, s)

    def Zin(self, s, closed=None):
        """Input impedance vg/iin: with the voltage loop closed if a compensator was given,
        unless closed=False. From the converter's netlist."""
        return self._netlist().Zin(s, closed)

    def Iin(self):
        """Mean input current."""
        return self._netlist().Iin()

    def _netlist(self):
        if self.twin is None:
            self.twin = _twin(self.b.netlist, self.comp, self.sense)
        return self.twin

    # loop gains (need a compensator)
    def Tv(self, s):
        self._eq()

        def f(x):
            return (self.hv @ self._kick(x))/(self.T*(self.Si + self.hi @ self._Psi(x)))
        return _each(f, s)

    def Tm(self, s):
        self._eq()
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")

        def f(x):
            Y = (self.vrow @ self._kick(x))/self._den(x)
            return -Y/(1.0 + Y)
        return _each(f, s)

    def Tstar(self, s):
        self._eq()

        def f(x):
            P = self._Psi(x)
            return (self.Sv + self.hv @ P)/(self.Si + self.hi @ P)
        return _each(f, s)

    def stable(self, tol=1e-9):
        """True if every multiplier of the operating point lies inside the unit circle. A
        loop on its limit, within tol of it, is not stable. radius() is the largest of them."""
        return bool(self.radius() < 1.0 - tol)

    def radius(self):
        """Largest magnitude of a multiplier: below 1 the converter is stable."""
        return float(abs(self.multipliers()).max())

    def gain_margin(self, npts=4000):
        """Return (factor, frequency in Hz): the compensator gain can rise by this factor
        before the loop loses stability, and the oscillation starts at this frequency.
        (nan, None): the converter is unstable as it stands, there is no margin to give.
        (inf, None): the folded loop gain is never real and negative up to N Fs/2.
        N interleaved phases are sampled N times per period: the search goes to N Fs/2.
        Unequal phases: found by raising the gain until a multiplier reaches the unit
        circle (factors up to 1000); the frequency is that multiplier's, below Fs/2."""
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")
        if not self.stable():
            return np.nan, None
        if not self.b.equal:
            return self._gm_scan()
        Fs, top = self.b.Fs, self.N*self.b.Fs/2.0
        f = np.logspace(np.log10(Fs/5000.0), np.log10(top), npts)[:-1]
        fun = lambda x: self.Tstar(x)[0]
        cross = _real(fun, f)
        if self.N % 2:                           # real at N Fs/2 (zero there if N is even)
            cross.append((top, fun(2j*np.pi*top).real))
        fz, re = min(cross, key=lambda p: p[1])
        return (-1.0/re, fz) if re < 0 else (np.inf, None)

    def multipliers(self):
        """Multipliers of the map over one period. Every phase trips once (its delay follows
        from the state at that instant) and its switch opens td later (the kick)."""
        n, N, T = self.n, self.N, self.T
        ev = sorted([(t, 0, k) for k, t in enumerate(self.trips)] +
                    [((t + self.td) % T or T, 1, k) for k, t in enumerate(self.trips)])
        Phi, last = np.eye(n + N), 0.0           # state, and the pending delay of each phase
        for t, kick, k in ev:
            Phi[:n] = self.step(t - last)[0] @ Phi[:n]
            if kick:
                Phi[:n] += np.outer(self.bVs[k], Phi[n + k])
            else:
                Phi[n + k] = -(self.hks[k] @ Phi[:n])/self.Stots[k]
            last = t
        Phi[:n] = self.step(T - last)[0] @ Phi[:n]
        z = np.linalg.eigvals(Phi)
        return z[np.argsort(-abs(z))][:n]

    def _gm_scan(self, kmax=1e3, npts=121):
        """Gain margin of unequal phases, from the multipliers."""
        num, den = self.comp
        mk = lambda k: Exact(self.b, ([x*k for x in num], den), self.sense, self.D)
        rho = lambda k: abs(mk(k).multipliers()).max() - 1.0
        ks = np.logspace(0.0, np.log10(kmax), npts)
        for lo, hi in zip(ks[:-1], ks[1:]):
            if rho(hi) > 0:
                up = brentq(rho, lo, hi, xtol=1e-10, rtol=1e-10)
                return up, abs(np.angle(mk(up).multipliers()[0]))/(2*np.pi*self.T)
        return np.inf, None

    def currents(self, npts=480):
        """(mean inductor current of every phase over a period in A, peak-to-peak ripple
        of their sum): how unequal phases share the load."""
        N, T, D = self.N, self.T, self.D
        ts = np.concatenate([(np.arange(npts) + 0.5)*T/npts,
                             [((k/N + q)*T) % T for k in range(N) for q in (0.0, D)]])
        iL = np.array([(Et @ self.x0 + xf)[:N] for Et, xf in map(self._forced, ts)])
        tot = iL.sum(axis=1)
        return list(iL[:npts].mean(axis=0)), float(tot.max() - tot.min())

    def Se_min(self, npts=4000):
        """Smallest external ramp slope that avoids period doubling. With N phases the
        pattern is no longer tied to Fs/2 exactly: the largest ramp is returned for which
        a multiplier sits on the unit circle at a frequency between Fs/4 and N Fs/2."""
        self._eq()
        slope = self.Stot - self.b.Se            # comparator slope without the external ramp
        fun = lambda x: -(self.h @ self._Psi(x)) - slope
        if self.N == 1:                          # e^{sT} = -1
            return fun(1j*np.pi/self.T).real
        Fs, top = self.b.Fs, self.N*self.b.Fs/2.0
        cand = _real(fun, np.linspace(Fs/4.0, top, npts)[:-1])
        if self.N % 2:
            cand.append((top, fun(2j*np.pi*top).real))
        return max(v for _, v in cand)


# ---------------------------------------------------------------- the forward converter
def _twin(make, comp, sense):
    """The same converter as a netlist, whose input current the fast exact models lack."""
    if sense != "load":
        raise ValueError("the input impedance is worked out for a compensator that acts on the "
                         "load voltage")
    return make(comp)


def _pair(v):
    v = np.atleast_1d(np.asarray(v, dtype=float))
    return (float(v[0]), float(v[-1]))


class Forward:
    """Forward converter, two-switch or with a reset winding, with peak current-mode control
    of the primary current. n = Ns/Np. Ri: volts per ampere of primary current. Se: external
    ramp in V/s. The attributes are the operating point by hand, with the drops taken at the
    average current: Von and Voff (voltage across L while the switch is on and off), De
    (part of the period in which iL rises), tc (commutation time), D (duty cycle of the
    switch), the slopes Sn, Sf and Sm, mc, Qp, Im and Ip (peaks of the magnetizing and of
    the primary current), eps (what the losses add to Z/Rx in the one-line model). With
    diodes and a load below Iocrit the inductor current stops in every period (ccm False):
    the drops are then taken at half its peak, D and Ds are the parts of the period in which
    it rises and falls, and kpk, Gp, geq, Kdc, wp and tlag are the constants of Chapter 26,
    as Buck has them with diode=True. Ipk (peak of iL), ton and Vc are there in both modes.
    side, ct: where and how the current is sensed (Chapter 27); Rs is the sense gain per
    ampere of iL, Sd the droop of a current transformer."""

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Se=0.0, Lm=None, Llk=0.0, Rpri=0.0,
                 Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.5,
                 Lf=None, RLf=0.0, Cf=None, Rcf=0.0, sr=False, tsr=0.0, Vsd=2.0, rsd=0.0,
                 kind="two", nr=1.0, side="primary", ct=None):
        _need(Vg=Vg, Vo=Vo, n=n, L=L, R=R, Fs=Fs, Ri=Ri, nr=nr)
        _nonneg(Llk=Llk, Rpri=Rpri, Rsec=Rsec, RL=RL, td=td, tb=tb, tf=tf, tsr=tsr, VF=VF,
                rF=rF, Vsd=Vsd, rsd=rsd)
        _given(Lm=Lm)
        _stage2(Lf, RLf, Cf, Rcf)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        if kind not in ("two", "reset"):
            raise ValueError('kind is "two" (two switches) or "reset" (a reset winding)')
        self.Vg, self.Vo, self.n, self.L, self.C, self.Rc, self.R = Vg, Vo, n, L, C, Rc, R
        self.Fs, self.Ri, self.Se, self.Ts, self.N = Fs, Ri, Se, 1.0/Fs, 1
        self.Lm, self.Llk, self.Rpri, self.Rsec, self.RL = Lm, Llk, Rpri, Rsec, RL
        self.sr, self.tsr, self.Vsd, self.rsd = sr, tsr, Vsd, rsd
        self.kind, self.nr = kind, nr
        _side(self, side, ct)
        prim = side == "primary"
        self.Rs = Ri*n if prim else Ri           # volts per ampere of iL
        # the core resets against Vg (two switches) or against Vg/nr (reset winding): the
        # switch may conduct for this part of the period at the most
        self.Dreset = (0.5 if kind == "two" else 1.0/(1.0 + nr)) if Lm else 1.0
        (self.VF1, self.VF2), (self.rF1, self.rF2) = _pair(0.0 if sr else VF), _pair(rF)
        self.td, self.tb, self.tf, self.Dmax = td, tb, tf, Dmax
        self.Lf, self.RLf, self.Cf, self.Rcf = Lf, RLf, Cf, Rcf
        self.bank1 = _bank(C, Rc)
        self.bank2 = _bank(Cf, Rcf) if Lf is not None else None
        Ts = self.Ts
        self.Io = Io = Vo/(R + (RLf if Lf is not None else 0.0))
        self.Ron = n*n*Rpri + Rsec + self.rF1            # in the path of iL while on
        self.Voff = Vo + self.VF2 + (self.rF2 + RL)*Io   # across L while off
        # across L while on: Llk is in series and takes its share of the voltage
        self.Von = (n*Vg - self.VF1 - (self.Ron + RL)*Io - Vo)*L/(L + Llk)
        if self.Von <= 0:
            raise ValueError("no operating point: n Vg less the drops is below the output "
                             "voltage")
        self.De = self.Voff/(self.Von + self.Voff)
        self.Dp = 1.0 - self.De
        self.dIL = self.Voff*self.Dp*Ts/L                # ripple of iL
        self.tc = Llk*(Io - self.dIL/2.0)/(n*Vg - self.VF1 + self.VF2)
        self.D = self.De + self.tc/Ts
        self.Vdt, self.rev = 0.0, False
        if sr:
            self._sr()
        # with diodes the inductor current stops in every period if the load is below Iocrit
        self.ccm = bool(sr or Io - self.dIL/2.0 > 0)
        if not sr:
            self.Iocrit = self._crit()
        if not self.ccm:
            Rc1 = 1.0/sum(1.0/max(r, 1e-12) for _, r in self.bank1)    # ESR of the capacitors
            _triangle(self, n*Vg - self.VF1 - Vo + Rc1*Io, self.Ron + RL + Rc1,
                      Vo + self.VF2 - Rc1*Io, self.rF2 + RL + Rc1, L + Llk)
            self.Von, self.Voff = self.von*L/(L + Llk), self.voff
            self.De, self.Dp, self.tc = self.D, 1.0 - self.D, 0.0
        if self.D > self.Dreset:
            raise ValueError("the core cannot reset: the switch would be on for %.3f of the "
                             "period, and the reset allows %.3f" % (self.D, self.Dreset))
        self.Sn = self.Rs*self.Von/L                     # slopes of the sensed current, V/s
        self.Sf = self.Rs*self.Voff/L
        self.Sm = Ri*Vg/Lm if Lm and prim else 0.0       # the magnetizing current's own ramp
        self.Im = Vg*self.D*Ts/Lm if Lm else 0.0
        if self.ccm:
            self.ton, self.Ds, self.Ipk = self.D*Ts, self.Dp, Io + self.dIL/2.0
        self.Ip = n*self.Ipk + self.Im
        _droop(self, self.Ip, self.Sn + self.Sm, self.ton, Ts - self.ton)
        self.mc = 1.0 + (Se + self.Sm - self.Sd)/self.Sn
        self.mcDp = self.mc*self.Dp
        if not self.ccm:
            self.eps = 0.0
            _packet(self, n, tf, Lm if prim else None)
            self.Vc += (self.Sm*(self.ton - td - tf)) - self.Vd
            return
        _qp(self, self.mcDp, Se != 0)
        self.Vc = (Ri*self.Ip if prim else self.Rs*self.Ipk) - self.Vd \
            - (self.Sn + self.Sm)*(td + tf) + Se*(self.ton - td)
        # The losses as the loop sees them: iL (He + s Ts mcD' + Z/Rx + eps) = vc/(n Ri).
        # Resistance in the off-path is in series with the load. The on-path's counts
        # only through gx, because the comparator waits for the peak current. The leakage
        # inductance and the primary resistance act through the two ramps.
        gx = self.De*(self.mcDp - 1.0 + self.De/2.0)*Ts/L
        vk = Vsd if sr else self.VF2 - self.VF1          # drives the commutation with n Vg
        kcom = 0.0 if self.rev else Llk/(n*Vg + vk)      # its duration per ampere
        self.eps = (self.rF2 + RL + (Vsd*kcom/Ts if sr else 0.0)) \
            * ((self.mcDp - 0.5)*Ts/L - gx) + gx*(self.Ron + RL) \
            + (Se + self.Sm - self.Sd)*kcom/self.Rs
        if Lm and prim:
            self.eps -= Rpri*self.D*Ts/Lm

    Znet = Buck.Znet

    def _crit(self):
        """The load current at which the inductor current just reaches zero."""
        n, L, Lt = self.n, self.L, self.L + self.Llk

        def valley(i):
            up = (n*self.Vg - self.VF1 - (self.Ron + self.RL)*i - self.Vo)/Lt
            down = (self.Vo + self.VF2 + (self.rF2 + self.RL)*i)/L
            return i - 0.5*self.Ts*up*down/(up + down) if up > 0 else i
        return brentq(valley, 0.0, self.Vo*self.Ts/L + 1.0, xtol=1e-14)

    def _sr(self):
        """Transistors as rectifiers (Chapter 21). While its gate is off the freewheel
        transistor conducts in reverse, with the drop Vsd in place of its channel's: for tsr
        before the switch closes, during the commutation, and for tsr after the switch has
        opened. Vdt is the mean voltage that this costs. rev: the inductor current is negative
        when that gate goes off, and returns to the input through the transformer at once."""
        n, L, Ts, Io, tsr = self.n, self.L, self.Ts, self.Io, self.tsr
        kq = 2 if self.kind == "two" else 1              # transistors in the primary's path
        vdt = lambda i: self.Vsd + (self.rsd - self.rF2)*i
        for it in range(6):
            Iv, Ipk = Io - self.dIL/2.0, Io + self.dIL/2.0
            self.rev = Iv < 0
            if self.rev:                 # the leakage gives back what it would take
                self.tc = 0.0
                self.Vdt = (vdt(Ipk) - n*kq*self.Vsd)*tsr/Ts + self.Llk*Iv/Ts
            else:
                self.tc = self.Llk*Iv/(n*self.Vg + self.Vsd)
                self.Vdt = (vdt(Iv)*tsr + vdt(Iv/2.0)*self.tc + vdt(Ipk)*tsr)/Ts
            self.De = (self.Voff + self.Vdt)/(self.Von + self.Voff)
            self.dIL = self.Von*self.De*Ts/L
        self.Dp = 1.0 - self.De
        self.D = self.De + (self.tc - (tsr if self.rev else 0.0))/Ts

    def ramp(self, Qp=1.0):
        """External ramp slope in V/s for which the current loop has this Q_p."""
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf) - self.Sn - self.Sm + self.Sd

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved), for
        transistors as rectifiers: their reverse conduction is not among the three circuits
        of Switched; for a filter src at the input; and for a current that is sensed on the
        secondary side or by a current transformer. kind "two": the two switches as one
        device and the two clamp diodes as one, which ties the winding's end to 2 Vg; "reset":
        a reset winding of nr turns per primary turn. A quarter of Rpri is taken as the
        winding's."""
        if self.Lf is not None or np.ndim(self.C):
            raise ValueError("the netlist takes one output capacitor and no second stage")
        net, two, Rw, tsr, td = Net(), self.kind == "two", 0.25*self.Rpri, self.tsr, self.td
        kq = 2 if two else 1
        guess = {"iL": self.Io - self.dIL/2.0 if self.ccm else 0.0, "vC": self.Vo}
        _source(net, src, guess, self.Vg, self.Vo*self.Io, clamp="cl" if two else None)
        net.W("in", "pw", 1.0, name="Wp")
        net.R("pw", "p", max(Rw, 1e-9))
        net.Q("p", "0", "Q1", ron=self.Rpri - Rw, vsd=kq*self.Vsd, rsd=kq*self.rsd)
        if two:
            net.D("p", "cl", "Dc")
        else:
            net.W("r", "in", self.nr, name="Wr")
            net.D("0", "r", "Dr")
        if self.Lm:
            net.L("core", "0", self.Lm, "im")
            guess["im"] = 0.0
        _rect(net, self.n, self.Llk, self.Rsec, (self.VF1, self.VF2), (self.rF1, self.rF2),
              self.sr, self.Vsd, self.rsd)
        _filter(net, "x", self.L, self.C, self.Rc, self.R, self.RL, self.Vo, cpl)
        if self.sr:
            # QW is on while Q1 is off, less the dead time tsr at either end; QF is on from
            # QW's turn-off to the trip
            g0 = {"Q1": 0, "QF": 0, "QW": 1}
            prog = [[("clk", 0.0, {"QW": 0, "QF": 1}), ("clk", tsr, {"Q1": 1}),
                     ("trip", td, {"Q1": 0, "QF": 0}), ("trip", td + tsr, {"QW": 1})]]
        else:
            g0, tsr = {"Q1": 0}, 0.0
            prog = [[("clk", 0.0, {"Q1": 1}), ("trip", td, {"Q1": 0})]]
        sense = [("Q1", 1.0)] if self.side == "primary" else [("Ws", -1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vo,
                    Se=self.Se, tb=self.tb, tf=self.tf, tarm=tsr, Dmax=self.Dmax, guess=guess,
                    Vc0=self.Rs*self.Ipk + (self.Ri*self.Im if self.side == "primary" else 0.0)
                    - self.Vd + self.Se*self.D*self.Ts)
        c.ptol = 1e-8                # a current that a transistor cuts off leaves a trace of
        return c                     # rounding in the state: the orbit closes less sharply

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model from the netlist: the solved Circuit, with the voltage loop closed
        if a compensator is given, behind the filter src if one is given. D is the duty
        cycle of the switch."""
        c = self.circuit(src, cpl).solve()
        if not self.sr:
            _mode_of(c, self.td, "D2")
        c.D = (c.ttrip[0] + self.td - (self.tsr if self.sr else 0.0))/self.Ts
        if c.D > self.Dreset + 1e-9:
            raise ValueError("the core cannot reset: the switch is on for %.3f of the "
                             "period, and the reset allows %.3f" % (c.D, self.Dreset))
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp) if comp is not None else c

    def slew(self):
        """Fastest rise of the average inductor current in A/s: the duty cycle of the switch
        at Dmax, or at the reset limit if that is lower, with the drops and the commutation
        of the operating point. (The switch conducts td longer than the command that Dmax
        limits; that is left as a reserve.)"""
        D = self.D if self.ccm else self.Voff/(self.Von + self.Voff)
        return (min(self.Dmax, self.Dreset) - D)*(self.Von + self.Voff)/self.L

    def buck(self):
        """The buck converter that the output inductor sees: for pocket() and refined()."""
        if not self.ccm:
            raise ValueError("the equivalent buck converter is one of continuous conduction: "
                             "at this load the inductor current stops in every period")
        _oneway(self)
        _undamped(self)                          # the forward converter speaks for it
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            b = Buck(self.Von + self.Voff, self.Voff + self.Vdt, self.L, self.C, self.Rc,
                     self.R, self.Fs, self.Rs, Se=self.Se + self.Sm - self.Sd,
                     td=self.td + self.tf, tb=self.tb, Lf=self.Lf, RLf=self.RLf, Cf=self.Cf,
                     Rcf=self.Rcf)
        b._damp = b._damp[:2] + (True,)
        b.eps = self.eps
        return b


def _forward(model, f, s, at):
    """Equivalent buck, then what the transformer adds: vg acts through the turns ratio and,
    as it also sets the slope of the magnetizing current, on the comparator like a control
    voltage -Ri (1 - e^(-s t)) / (s Lm), t being the on-time up to the trip instant."""
    s = np.asarray(s, dtype=complex)
    if not f.ccm:
        if model is refined:
            _norefined()
        _command(f, f.ton - f.td)
        return _packets(f, s, at)
    _blank(f.D*f.Ts - f.td, max(f.tb, f.tc))
    _command(f, f.D*f.Ts - f.td + (f.tsr if f.sr else 0.0))
    Gvc, Gvg, Zo = model(f.buck(), s, at)
    Gvg = f.n*Gvg
    if f.Lm and f.side == "primary":             # -(Ri t1/Lm) (1 - e^(-s t1))/(s t1)
        t1 = f.D*f.Ts - f.td - f.tf
        Gvg = Gvg - f.Ri*t1/f.Lm*_ex(s*t1)*Gvc
    return Gvc*np.exp(s*f.tf), Gvg, Zo


def _mode_of(c, td, name):
    """Gives a solved Circuit D (duty cycle of the switch), Ds (part of the period in which the
    rectifier called name conducts) and ccm: whether some device conducts at all times."""
    k, pw = [d["name"] for d in c.net.dev].index(name), _power(c)
    c.D = (c.ttrip[0] + td)/c.Ts
    c.Ds = sum(sg["dur"] for sg in c.orbit["log"] if sg["key"][k])/c.Ts
    c.ccm = sum(sg["dur"] for sg in c.orbit["log"]
                if not any(sg["key"][j] for j in pw)) < 1e-12*c.Ts
    return c


def _flow(A, c, t):
    """A time t in one circuit: x(t) = Phi x(0) + g, and the integral of x is J x(0) + j."""
    n = A.shape[0]
    Z, I = np.zeros((n, n)), np.eye(n)
    M = expm(np.block([[A, I, Z], [Z, Z, I], [Z, Z, Z]])*t)
    return M[:n, :n], M[:n, n:2*n] @ c, M[:n, n:2*n], M[:n, 2*n:] @ c


class Switched:
    """Exact small-signal model of a Forward (Exact(f) returns one). The circuit is linear
    between switching instants, but it is a different circuit in each interval:
      commutation  both rectifiers conduct while the winding current i1 rises through the
                   leakage inductance; it ends when i1 = iL (an instant that depends on iL)
      on           until the comparator trips and the switch opens td later
      off          the freewheel rectifier conducts
    A perturbation is followed through one period: it obeys the circuit of each interval,
    and every switching instant that depends on the state moves and kicks the state by
    (velocity before - velocity after) x (shift of the instant). The response at the
    injected frequency is the average over a period of that solution times e^(-st).
    D, tc, ttrip, Vc, Ival and Ipk describe the exact operating point."""

    def __init__(self, f, comp=None, sense="load"):
        self.f, self.T, self.td, self.twin, self.given = f, f.Ts, f.td, None, (comp, sense)
        T, td, n, L, Llk = f.Ts, f.td, f.n, f.L, f.Llk
        Ap, r1, ro, Bo, Do, D1 = _network(f)
        m0 = Ap.shape[0]                         # states: iL, the filter, then i1, im, vf
        names = [k for k, on in (("i1", Llk > 0), ("im", bool(f.Lm)), ("vf", f.tf > 0)) if on]
        ix = {k: m0 + j for j, k in enumerate(names)}
        i1, im, vf = ix.get("i1"), ix.get("im"), ix.get("vf")
        m = m0 + len(names)
        pad = lambda v, k: np.concatenate([v, np.zeros(k)])
        r1, ro, Bo = pad(r1, m - m0), pad(ro, m - m0), pad(Bo, m - m0)
        base = np.zeros((m, m))
        base[1:m0, :m0] = Ap[1:]                 # the filter is the same in every circuit
        e = np.eye(m)
        self.kinds = (["comm"] if i1 is not None else []) + ["on", "off"]

        def circuit(kind):                       # dx/dt = A x + c + Bg vg + Bi io
            A, c, Bg, Bi = base.copy(), np.zeros(m), np.zeros(m), Bo.copy()
            iw = e[0] if kind == "on" else (e[i1] if kind == "comm" else 0.0*e[0])
            ip = n*iw + (e[im] if im is not None else 0.0)      # primary current
            if kind == "off":
                A[0], c[0] = (-r1 - (f.rF2 + f.RL)*e[0])/L, -f.VF2/L
            elif kind == "comm":
                A[0], c[0] = (-r1 - (f.rF2 + f.RL)*e[0] + f.rF2*e[i1])/L, -f.VF2/L
                A[i1] = (-n*f.Rpri*ip - (f.Rsec + f.rF1)*e[i1] + f.rF2*(e[0] - e[i1]))/Llk
                c[i1], Bg[i1] = (n*f.Vg - f.VF1 + f.VF2)/Llk, n/Llk
            else:
                A[0] = (-n*f.Rpri*ip - (f.Rsec + f.rF1 + f.RL)*e[0] - r1)/(L + Llk)
                c[0], Bg[0] = (n*f.Vg - f.VF1)/(L + Llk), n/(L + Llk)
                Bi[0] = Bo[0]*L/(L + Llk)
            if kind != "off" and im is not None:
                A[im], c[im], Bg[im] = -f.Rpri*ip/f.Lm, f.Vg/f.Lm, 1.0/f.Lm
            if vf is not None:
                A[vf] = (f.Ri*ip - e[vf])/f.tf
            return [A, c, Bg, Bi]

        cir = {k: circuit(k) for k in self.kinds}
        vref = f.Vo if f.Lf is None else f.Vo*f.R/(f.R + f.RLf)      # dc load voltage
        rs, Ds = ro, Do
        if comp is not None and sense == "first":
            rs, Ds, vref = r1, D1, f.Vo
        elif comp is not None and not isinstance(sense, str):        # split: vs = v1 + w
            tau, k = sense[1], (sense[2] if len(sense) > 2 else 1.0)
            for q in cir.values():               # (tau/k) dw/dt = vo/k - v1 - w
                q[0] = np.block([[q[0], np.zeros((m, 1))],
                                 [(ro/k - r1)[None, :]*k/tau, -np.ones((1, 1))*k/tau]])
                q[1], q[2] = pad(q[1], 1), pad(q[2], 1)
                q[3] = np.append(q[3], (Do/k - D1)*k/tau)
            rs, Ds, vref = np.append(r1, 1.0), D1, vref/k
            r1, ro, m = pad(r1, 1), pad(ro, 1), m + 1
        hi = np.zeros(m)                         # what the comparator sees of the current
        if vf is not None:
            hi[vf] = 1.0
        else:
            hi[0] = f.Ri*n
            if im is not None:
                hi[im] = f.Ri
        R0 = np.eye(m)                           # at the clock i1 and im start from zero
        for j in (i1, im):
            if j is not None:
                R0[j, j] = 0.0
        gc = None
        if i1 is not None:
            gc = np.zeros(m)
            gc[0], gc[i1] = 1.0, -1.0            # the commutation ends when iL - i1 = 0

        def cycle(tc, ttrip, Rz):                # one period with given switching instants
            seg = ([("comm", tc)] if gc is not None else []) + \
                  [("on", ttrip - tc), ("on", td), ("off", T - ttrip - td)]
            fl = [_flow(cir[k][0], cir[k][1], t) for k, t in seg]
            P, q = np.eye(Rz.shape[0]), np.zeros(Rz.shape[0])
            for Phi, g, J, j in fl:
                P, q = Phi @ P, Phi @ q + g
            return fl, Rz @ P, Rz @ q            # x at the next clock = P x0 + q

        def along(fl, x0):                       # states at the interval ends, integral of x
            xs, S, x = [], 0.0, x0
            for Phi, g, J, j in fl:
                S, x = S + J @ x + j, Phi @ x + g
                xs.append(x)
            return xs, S

        # steady state: the instants tc and ttrip follow from the circuit without the
        # compensator, whose integrator only demands that the mean of vs is vref
        def resid(u):
            tc, ttrip = (u[0]*T, u[1]*T) if gc is not None else (0.0, u[0]*T)
            fl, P, q = cycle(tc, ttrip, R0)
            xs, S = along(fl, np.linalg.solve(np.eye(m) - P, q))
            rv = rs @ S/T - vref
            return [gc @ xs[0], rv] if gc is not None else [rv]

        u = fsolve(resid, ([f.tc/T] if gc is not None else []) + [f.D - td/T], xtol=1e-12)
        if max(abs(np.asarray(resid(u)))) > 1e-9:
            raise ValueError("no periodic operating point found")
        tc, ttrip = (u[0]*T, u[1]*T) if gc is not None else (0.0, u[0]*T)
        toff = ttrip + td
        self.tc, self.ttrip, self.D = tc, ttrip, toff/T

        if comp is None:
            nn, self.vrow, hv, hio, Dc = m, None, np.zeros(m), 0.0, 0.0
        else:                                    # compensator states: vc = A(s)(vref - vs)
            Ac, Bc, Cc, Dc = _css(comp)
            nc = Ac.shape[0]
            nn = m + nc
            for q in cir.values():
                A = np.zeros((nn, nn))
                A[:m, :m], A[m:, :m], A[m:, m:] = q[0], -np.outer(Bc, rs), Ac
                q[0], q[1] = A, np.concatenate([q[1], Bc*vref])
                q[2], q[3] = pad(q[2], nc), np.concatenate([q[3], -Bc*Ds])
            self.vrow = np.concatenate([-Dc*rs, Cc])     # vc = vrow x + Dc (vref - Ds io)
            hv, hio = -self.vrow, Dc*Ds
            hi, r1, ro = pad(hi, nc), pad(r1, nc), pad(ro, nc)
            R0 = np.block([[R0, np.zeros((m, nc))], [np.zeros((nc, m)), np.eye(nc)]])
            if gc is not None:
                gc = pad(gc, nc)
        h = hi + hv
        I = np.eye(nn)
        fl, P, q = cycle(tc, ttrip, R0)
        x0 = lstsq(I - P, q)[0]
        jt = 1 if gc is not None else 0          # index of the interval that ends at the trip
        if comp is not None:                     # the integrator's state, the last one, is
            n0 = I[-1]                           # still free: h x(trip) + Se ttrip = Dc vref
            Pt = np.eye(nn)                      # settles it
            for Phi, g, J, j in fl[:jt + 1]:
                Pt = Phi @ Pt
            xt = along(fl, x0)[0][jt]
            x0 = x0 + n0*(Dc*vref - h @ xt - f.Se*ttrip)/(h @ Pt @ n0)
        xs, _ = along(fl, x0)
        xc, xt, xo = (xs[0] if gc is not None else x0), xs[jt], xs[jt + 1]
        vel = lambda k, x: cir[k][0] @ x + cir[k][1]
        self.Vc = hi @ xt + f.Se*ttrip           # control voltage at the trip instant
        self.Ival, self.Ipk = xc[0], xo[0]       # iL after the commutation, at turn-off
        if xc[0] <= 0.0:
            raise _Discontinuous("discontinuous conduction: the inductor current reaches "
                                 "zero")
        _blank(ttrip, max(f.tb, tc))
        if ttrip > f.Dmax*T:                     # Dmax limits the command
            raise ValueError("the comparator would have to trip at %.3f of the period, "
                             "later than the duty limit Dmax = %.3f" % (ttrip/T, f.Dmax))
        if toff > f.Dreset*T:                    # and the reset limits the conduction
            raise ValueError("the core cannot reset: the switch is on for %.3f of the "
                             "period, and the reset allows %.3f" % (toff/T, f.Dreset))
        # the trip has to be the comparator's first crossing after the blanking time (while
        # the current commutates its input is lower than after it)
        t0, (A, c) = max(f.tb, tc), cir["on"][:2]
        Phi, g = _flow(A, c, t0 - tc)[:2]
        early = _early(A, c, Phi @ xc + g, h, f.Se, -(Dc*vref if comp is not None else self.Vc),
                       t0, ttrip)[0]
        if early is not None or h @ vel("on", xt) + f.Se <= 0.0:
            raise _not_first(early, ttrip, T)
        # the kicks, and the slopes of the comparator's input before the trip
        self.Sc = I
        if gc is not None:                       # the end of the commutation moves with iL
            self.Sc = I - np.outer(vel("comm", xc) - vel("on", xc), gc)/(gc @ vel("comm", xc))
        self.boff = vel("on", xo) - vel("off", xo)
        self.Si, self.Sv = hi @ vel("on", xt) + f.Se, hv @ vel("on", xt)
        self.Stot = self.Si + self.Sv
        self.A = {k: cir[k][0] for k in self.kinds}
        self.Bg = {k: cir[k][2] for k in self.kinds}
        self.Bi = {k: cir[k][3] for k in self.kinds}
        self.I, self.R0, self.h, self.hi, self.hv, self.hio = I, R0, h, hi, hv, hio
        self.Co, self.Do, self.C1, self.D1 = ro, Do, r1, D1
        # the intervals of one period: circuit, duration, what happens at the end
        self.seq = ([("comm", tc, "comm")] if gc is not None else []) + \
                   [("on", ttrip - tc, "trip"), ("on", td, "off"), ("off", T - toff, "clock")]
        self.Phi = [x[0] for x in fl]
        self.Pd = self.Phi[jt + 1]               # from the trip to the turn-off
        self.Pf = self.R0 @ self.Phi[-1]         # from just after a turn-off to the next trip
        for (k, t, ev), Phi in list(zip(self.seq, self.Phi))[:jt + 1]:
            self.Pf = (self.Sc if ev == "comm" else I) @ Phi @ self.Pf
        # Gvc is the plant's, with the voltage loop open, whether or not a compensator
        # was given
        self._open = self if comp is None else Switched(f)

    def _resp(self, s, B, etrip, h, S):
        """Average over a period of x(t) e^(-st) for a unit input: B is its input vector in
        each circuit (or None), etrip its direct gain to the comparator's input. h and S:
        the comparator's row and slope (all of it, or the current loop's part only)."""
        I, nn = self.I, len(self.h)
        P, q = I.astype(complex), np.zeros(nn, dtype=complex)        # p(t) = P p(0) + q
        Q, w = np.zeros((nn, nn), dtype=complex), np.zeros(nn, dtype=complex)
        for (k, t, ev), Phi in zip(self.seq, self.Phi):
            if t > 0.0:
                E = np.exp(-s*t)*Phi
                G, H = _integrals(self.A[k], s, t, E, self.T)
                Q, w = Q + G @ P, w + G @ q
                P, q = E @ P, E @ q
                if B is not None:
                    w = w + H @ B[k]
                    q = q + G @ B[k]
            if ev == "comm":
                P, q = self.Sc @ P, self.Sc @ q
            elif ev == "trip":
                Pt, qt = P, q
            elif ev == "off":                    # the kick: shift of the trip instant x boff
                kap = self.boff*np.exp(-s*self.td)/S
                P, q = P - np.outer(kap, h @ Pt), q - kap*(h @ qt + etrip)
            else:
                P, q = self.R0 @ P, self.R0 @ q
        return (Q @ np.linalg.solve(I - P, q) + w)/self.T

    def _Psi(self, s):                           # state at a trip instant per second of delay
        return np.linalg.solve(np.exp(s*self.T)*self.I - self.Pf @ self.Pd,
                               self.Pf @ self.boff)

    def _out(self, at):
        return (self.C1, self.D1) if at == "first" else (self.Co, self.Do)

    def Gvc(self, s, at="load"):
        """vo/vc of the plant: the voltage loop is open here, compensator or not."""
        e = self._open
        C = e._out(at)[0]
        return _each(lambda x: C @ e._resp(x, None, -1.0, e.h, e.Stot), s)

    def Gvg(self, s, at="load"):
        C = self._out(at)[0]
        return _each(lambda x: C @ self._resp(x, self.Bg, 0.0, self.h, self.Stot), s)

    def Zo(self, s, at="load"):
        C, Dd = self._out(at)
        f = lambda x: C @ self._resp(x, self.Bi, self.hio, self.h, self.Stot) + Dd
        return _each(f, s)

    def Zin(self, s, closed=None):
        """Input impedance vg/iin: with the voltage loop closed if a compensator was given,
        unless closed=False. From the converter's netlist."""
        return self._netlist().Zin(s, closed)

    def Iin(self):
        """Mean input current."""
        return self._netlist().Iin()

    def _netlist(self):
        if self.twin is None:
            self.twin = _twin(self.f.exact, *self.given)
        return self.twin

    def Tv(self, s):
        return _each(lambda x: self.hv @ self._resp(x, None, -1.0, self.hi, self.Si), s)

    def Tm(self, s):
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")

        def f(x):
            Y = self.vrow @ self._resp(x, None, -1.0, self.h, self.Stot)
            return -Y/(1.0 + Y)
        return _each(f, s)

    def Tstar(self, s):
        def f(x):
            P = self._Psi(x)
            return (self.Sv + self.hv @ P)/(self.Si + self.hi @ P)
        return _each(f, s)

    def gain_margin(self, npts=4000):
        """Return (factor, frequency in Hz): the compensator gain can rise by this factor
        before the loop loses stability, and the oscillation starts at this frequency.
        (nan, None): the converter is unstable as it stands. (inf, None): the folded loop
        gain is never real and negative up to Fs/2."""
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")
        if not self.stable():
            return np.nan, None
        Fs = self.f.Fs
        f = np.logspace(np.log10(Fs/5000.0), np.log10(Fs/2.0), npts)[:-1]
        fun = lambda x: self.Tstar(x)[0]
        cross = _real(fun, f) + [(Fs/2.0, fun(1j*np.pi*Fs).real)]
        fz, re = min(cross, key=lambda p: p[1])
        return (-1.0/re, fz) if re < 0 else (np.inf, None)

    def multipliers(self):
        """Multipliers of the map from one turn-off to the next."""
        z = np.linalg.eigvals((self.Pd - np.outer(self.boff, self.h)/self.Stot) @ self.Pf)
        return z[np.argsort(-abs(z))]

    def stable(self, tol=1e-9):
        """True if every multiplier of the operating point lies inside the unit circle. A
        loop on its limit, within tol of it, is not stable. radius() is the largest of them."""
        return bool(self.radius() < 1.0 - tol)

    def radius(self):
        """Largest magnitude of a multiplier: below 1 the converter is stable."""
        return float(abs(self.multipliers()).max())

    def Se_min(self):
        """Smallest external ramp slope that avoids period doubling."""
        return (-(self.h @ self._Psi(1j*np.pi/self.T)) - (self.Stot - self.f.Se)).real



# ---------------------------------------------------------------- circuits from a netlist
# Converters whose rectifiers and transistors decide for themselves when they conduct: the
# active-clamp forward converter of Chapter 19, the push-pull and the full bridge of Chapter
# 20. Net turns a netlist into the linear circuit of every set of conducting devices. Circuit
# follows the converter exactly from event to event (matrix exponentials; the instants of
# the events are roots), finds the periodic operating point by Newton's method and gives the
# exact small-signal responses, as Exact and Switched do for the buck and the forward.
RMIN = 1e-6                                      # resistance of an "ideal" closed device, Ohm
_IN = {"vg": 0, "io": 1, "one": 2}               # the inputs u of every circuit: vg, io and 1


class _Rec:                                      # a record
    pass


class Net:
    """A netlist. Nodes are named by strings, "0" is ground. States: inductor currents and
    capacitor voltages. Inputs u = (vg, io, 1): a source is a weighted sum of them. Devices
    (diodes, transistors) have a state each: 0 blocks, 1 conducts like a diode (v = VF + r i),
    2 is a transistor whose gate is on (a resistance both ways). mode(key) gives the linear
    circuit dx/dt = A x + B u for the device states key. Blocking devices are open circuits,
    so a circuit may leave a current no path (an inductor in series with a blocking diode).
    Such a circuit keeps that current at zero, and a state entering it is first projected on
    what it allows (x -> P x + Pu u; flux is conserved)."""

    def __init__(self):
        self.nodes, self.el, self.st, self.dev, self.cache = {}, [], [], [], {}
        self.frozen = False                      # True once a Circuit works with it

    def _edit(self):                             # every element that is added goes through
        if self.frozen:                          # here: the circuits stored so far are void
            raise RuntimeError("this netlist is in use by a Circuit: build a new Net to "
                               "change it")
        self.cache.clear()

    def _n(self, name):
        return -1 if name == "0" else self.nodes.setdefault(name, len(self.nodes))

    @staticmethod
    def _co(co):
        v = np.zeros(3)
        for k, x in co.items():
            v[_IN[k]] = x
        return v

    def R(self, a, b, r, name=None):
        self._edit()
        self.el.append(("R", self._n(a), self._n(b), float(r), name))

    def L(self, a, b, L, name, r=0.0):          # state: current from a to b; r in series
        self._edit()
        self.st.append(name)
        self.el.append(("L", self._n(a), self._n(b), float(L), float(r), len(self.st) - 1,
                        name))

    def C(self, a, b, C, name, r=0.0):          # state: capacitor voltage, a positive; r: ESR
        self._edit()
        self.st.append(name)
        self.el.append(("C", self._n(a), self._n(b), float(C), float(r), len(self.st) - 1,
                        name))

    def V(self, a, b, name=None, **co):         # v(a) - v(b) = co . u, e.g. vg=1.0
        self._edit()
        self.el.append(("V", self._n(a), self._n(b), self._co(co), name))

    def I(self, a, b, **co):                    # current co . u from a to b in the source
        self._edit()
        self.el.append(("I", self._n(a), self._n(b), self._co(co)))

    def W(self, a, b, turns, name=None, core="core"):
        """Winding with its dot at a: v(a) - v(b) = turns x v(core). The windings of a core
        share its node, whose current is the sum of their ampere-turns: an inductance from
        that node to ground is the magnetizing inductance seen by a winding of one turn."""
        self._edit()
        self.el.append(("W", self._n(a), self._n(b), float(turns), self._n(core), name))

    def D(self, a, k, name, vf=0.0, rf=0.0):    # diode from a to k
        self._edit()
        self.dev.append(dict(name=name, kind="D", a=self._n(a), k=self._n(k), vf=float(vf),
                             r=max(rf, RMIN)))

    def Q(self, d, s, name, ron=0.0, vsd=None, rsd=0.0):
        """Transistor, drain d, source s. Gate on: ron in both directions. Gate off: it blocks
        from d to s and conducts from s to d like a diode with the drop vsd and the resistance
        rsd (vsd None: it blocks both ways)."""
        self._edit()
        self.dev.append(dict(name=name, kind="Q", a=self._n(s), k=self._n(d), vf=vsd,
                             r=max(rsd, RMIN), ron=max(ron, RMIN)))

    def mode(self, key):
        """Circuit for the device states key, by modified nodal analysis: K z = Fx x + Fu u
        for the node voltages and branch currents z, then dx/dt = G z + Gx x."""
        if key in self.cache:
            return self.cache[key]
        ne, n = len(self.nodes), len(self.st)
        br = [e for e in self.el if e[0] in "VCW"]
        drow = {}                                # a conducting device is a branch
        for j, (d, s) in enumerate(zip(self.dev, key)):
            if s:
                drow[j] = ne + len(br)
                br.append(("S", d["k"], d["a"], d["ron"], 0.0) if s == 2
                          else ("S", d["a"], d["k"], d["r"], d["vf"]))
        nz = ne + len(br)
        K, Fx, Fu = np.zeros((nz, nz)), np.zeros((nz, n)), np.zeros((nz, 3))
        G, Gx = np.zeros((n, nz)), np.zeros((n, n))
        for e in self.el:
            t, a, b = e[0], e[1], e[2]
            if t == "R":
                for p, q, sg in ((a, a, 1), (b, b, 1), (a, b, -1), (b, a, -1)):
                    if p >= 0 and q >= 0:
                        K[p, q] += sg/e[3]
            elif t == "L":
                i = e[5]
                if a >= 0:
                    Fx[a, i] -= 1.0
                    G[i, a] += 1.0/e[3]
                if b >= 0:
                    Fx[b, i] += 1.0
                    G[i, b] -= 1.0/e[3]
                Gx[i, i] -= e[4]/e[3]
            elif t == "I":
                if a >= 0:
                    Fu[a] -= e[3]
                if b >= 0:
                    Fu[b] += e[3]
        for jb, e in enumerate(br):              # branches with a current of their own
            t, a, b, row = e[0], e[1], e[2], ne + jb
            if a >= 0:
                K[a, row] += 1.0
                K[row, a] += 1.0
            if b >= 0:
                K[b, row] -= 1.0
                K[row, b] -= 1.0
            if t == "V":
                Fu[row] = e[3]
            elif t == "C":
                K[row, row] -= e[4]
                Fx[row, e[5]] = 1.0
                G[e[5], row] = 1.0/e[3]
            elif t == "S":
                K[row, row] -= e[3]
                Fu[row, 2] = e[4]
            else:                                # winding: its ampere-turns go to the core
                K[row, e[4]] -= e[3]
                K[e[4], row] -= e[3]
        # a singular K means that some current has no path: its null vectors Z are node
        # potentials that nothing ties down, and Z'(Fx x + Fu u) = 0 is the circuit's demand
        dsc = np.ones(nz)
        dg = np.diag(K)[:ne]
        dsc[:ne] = np.where(dg > 0, 1.0/np.sqrt(np.where(dg > 0, dg, 1.0)), 1.0)
        Uu, sv, Vt = np.linalg.svd(K*dsc[:, None]*dsc[None, :])
        r = int((sv > 1e-11*sv[0]).sum())
        Kp = dsc[:, None]*((Vt[:r].T/sv[:r]) @ Uu[:, :r].T)*dsc[None, :]
        Z = dsc[:, None]*Vt[r:].T
        m = _Rec()
        m.key, m.nc, m.drow = key, Z.shape[1], drow
        if m.nc:
            Cx, Cu = Z.T @ Fx, Z.T @ Fu
            if np.linalg.matrix_rank(Cx, tol=1e-9*max(1.0, abs(Cx).max())) < m.nc:
                raise ValueError("a node floats in circuit %s: no state depends on its "
                                 "potential" % (key,))
            GZ = G @ Z                           # the free potentials keep the demand met
            Mi = np.linalg.inv(Cx @ GZ)
            m.P, m.Pu = np.eye(n) - GZ @ Mi @ Cx, -GZ @ Mi @ Cu
            T1 = np.eye(nz) - Z @ Mi @ Cx @ G
            m.Zx, m.Zu = T1 @ Kp @ Fx - Z @ Mi @ Cx @ Gx, T1 @ Kp @ Fu
            m.Cx, m.Cu, m.Zimp = Cx, Cu, -Z @ Mi
        else:
            m.P, m.Pu, m.Zx, m.Zu = np.eye(n), np.zeros((n, 3)), Kp @ Fx, Kp @ Fu
            m.Cx, m.Cu, m.Zimp = np.zeros((0, n)), np.zeros((0, 3)), np.zeros((nz, 0))
        A0 = G @ m.Zx + Gx
        m.A, m.B = A0 @ m.P, G @ m.Zu + A0 @ m.Pu
        # condition of every device, g >= 0: its current if it conducts, VF - v if it blocks.
        # imp: its forward voltage in the impulse that a current without a path would cause
        nd = len(self.dev)
        m.gx, m.gu, m.imp = np.zeros((nd, n)), np.zeros((nd, 3)), np.zeros((nd, m.nc))
        m.act = np.zeros(nd, dtype=int)
        for j, (d, s) in enumerate(zip(self.dev, key)):
            if s == 1:
                m.gx[j], m.gu[j], m.act[j] = m.Zx[drow[j]], m.Zu[drow[j]], 1
            elif s == 0 and d["vf"] is not None:
                vx, vu = self._dv(m, d["a"], d["k"])
                m.gx[j], m.gu[j], m.act[j] = -vx, -vu, -1
                m.gu[j, 2] += d["vf"]
                m.imp[j] = (m.Zimp[d["a"]] if d["a"] >= 0 else 0.0) \
                    - (m.Zimp[d["k"]] if d["k"] >= 0 else 0.0)
        self.cache[key] = m
        return m

    def _dv(self, m, a, b):                      # voltage from a to b as rows on x and on u
        vx = (m.Zx[a] if a >= 0 else 0.0) - (m.Zx[b] if b >= 0 else 0.0)
        vu = (m.Zu[a] if a >= 0 else 0.0) - (m.Zu[b] if b >= 0 else 0.0)
        return vx + np.zeros(len(self.st)), vu + np.zeros(3)

    def vrow(self, key, node):
        """Voltage of a node in circuit key, as a row on x and a row on u."""
        return self._dv(self.mode(key), self._n(node), -1)

    def irow(self, key, name):
        """Current through the named element, as rows on x and on u. Resistor, source,
        capacitor, winding: from its first node to its second. Inductor: its state.
        Transistor: from drain to source. Diode: forward."""
        m, ne, n = self.mode(key), len(self.nodes), len(self.st)
        for j, d in enumerate(self.dev):
            if d["name"] == name:
                if key[j] == 0:
                    return np.zeros(n), np.zeros(3)
                sg = -1.0 if (d["kind"] == "Q" and key[j] == 1) else 1.0
                return sg*m.Zx[m.drow[j]], sg*m.Zu[m.drow[j]]
        jb = 0
        for e in self.el:
            if e[0] in "VCW":
                if e[-1] == name:
                    return m.Zx[ne + jb].copy(), m.Zu[ne + jb].copy()
                jb += 1
            elif e[0] == "R" and e[-1] == name:
                vx, vu = self._dv(m, e[1], e[2])
                return vx/e[3], vu/e[3]
            elif e[0] == "L" and e[-1] == name:
                return np.eye(n)[e[5]], np.zeros(3)
        raise KeyError(name)

    def inrow(self, key):
        """Input current in circuit key, as rows on x and on u: what the sources made of vg
        deliver, each current weighted with the source's factor of vg, so that vg times the
        input current is the power that they give."""
        m, ne, jb = self.mode(key), len(self.nodes), 0
        rx, ru = np.zeros(len(self.st)), np.zeros(3)
        for e in self.el:
            if e[0] in "VCW":
                if e[0] == "V" and e[3][0] != 0.0:
                    rx, ru = rx - e[3][0]*m.Zx[ne + jb], ru - e[3][0]*m.Zu[ne + jb]
                jb += 1
        return rx, ru


def comp_states(comp, kgain=1.0):
    """Compensator (num, den) as state equations, with a label made of its content (circuits
    are stored under it): (Ac, Bc, Cc, Dc, label)."""
    Ac, Bc, Cc, Dc = _css(comp)
    Cc, Dc = kgain*Cc, kgain*Dc
    return Ac, Bc, Cc, Dc, hash((Ac.tobytes(), Bc.tobytes(), Cc.tobytes(), Dc))


class Circuit:
    """A netlist with a gate program and a peak-current comparator: the exact model of a
    converter whose devices decide for themselves when they conduct.
      prog    for every clock period of a full cycle (one, or two for a push-pull or a bridge)
              a list of gate events (ref, offset, {transistor: 0 or 1}); ref is "clk" (offset
              from the clock) or "trip" (offset from the instant the comparator trips)
      gates0  the gates just before the first clock
      sense   [(element, weight)]: the comparator sees Ri x sum(weight x current), through an
              RC filter if tf > 0, plus the ramp Se x (time since the clock); it is blind
              until tarm + tb after the clock (tarm: when the transistor closes)
      Vref    mean value of the regulated node out; Vg: input voltage
      guess   {state: value} to start from; Vc0: a first control voltage
    solve() finds the periodic operating point, close(comp) closes the voltage loop. Then:
    Gvc(s), Gvg(s), Zo(s), Tv(s), Tm(s), Tstar(s), gain_margin(), gain_range(), multipliers(),
    Se_min() as for Exact, ring() for the frequency of the least damped deviation, and wave()
    for the waveforms. A perturbation is followed through
    one full cycle: it obeys the circuit of every interval; at an event whose instant depends
    on the state it is kicked by (velocity before - velocity after) x (shift of the instant);
    a device that takes a current's path away projects it. The response at the injected
    frequency is the average over the cycle of that solution times e^(-st)."""

    ev_cl = None
    ptol = 1e-11                                 # how well the periodic state must close
    trace = 1e-6                                 # a current without a path that is smaller than
    # this (A) is what rounding has left of a current that a device has ended

    def __init__(self, net, prog, gates0, Ts, Ri, sense, Vg, Vref, Se=0.0, tb=0.0, tf=0.0,
                 tarm=0.0, Dmax=0.99, out="out", guess=None, Vc0=1.0, nsub=6):
        prog, gates0 = _sensegate(net, prog, gates0)
        self.net, self.prog, self.gates0, self.Ts, self.Ri = net, prog, gates0, Ts, Ri
        self.sense, self.Vg, self.Vref, self.Se, self.tb = sense, Vg, Vref, Se, tb
        self.tf, self.tarm, self.Dmax, self.out, self.nsub = tf, tarm, Dmax, out, nsub
        self.Nph = len(prog)
        self.T = self.Nph*Ts                     # the full cycle
        self.u = np.array([Vg, 0.0, 1.0])
        self.names = [d["name"] for d in net.dev]
        self.np_ = len(net.st)
        self.ivf = self.np_ if tf > 0 else None
        self.m = self.np_ + (1 if tf > 0 else 0)             # circuit and sense filter
        self.ext, self.tol, self.lost = {}, 1e-10, 0
        self.guess, self.Vc0, self.orbit = guess or {}, Vc0, None
        self.valley = None                       # iL at the clock, for a second start
        self.notes = set()                       # what the last logged cycle came close to
        net.frozen = True

    # ---------------------------------------------------------- circuits with the controller
    def sys(self, key, comp=None):
        """Circuit key with the sense filter and, comp None: the integral of vo - Vref (to
        find the operating point); comp "open": nothing more; else the compensator's states.
        Returns A, B, P, Pu on that state, M (A and B in one matrix), the devices' conditions
        (g, act, imp, C), the rows of the sensed signal (sx, su), of vo (ox, ou), of vo and
        the input current together (O, Ou) and of the control voltage (vx, vu; None if the
        loop is open)."""
        ck = (key, comp if (comp is None or isinstance(comp, str)) else comp[4])
        if ck in self.ext:
            return self.ext[ck]
        pm, n0, m = self.net.mode(key), self.np_, self.m
        ox, ou = self.net.vrow(key, self.out)
        cx, cu = np.zeros(n0), np.zeros(3)
        for name, wt in self.sense:
            rx, ru = self.net.irow(key, name)
            cx, cu = cx + self.Ri*wt*rx, cu + self.Ri*wt*ru
        e = _Rec()
        e.key = key
        e.N = N = m + (1 if comp is None else (0 if isinstance(comp, str) else len(comp[1])))
        A, B, P, Pu = np.zeros((N, N)), np.zeros((N, 3)), np.eye(N), np.zeros((N, 3))
        A[:n0, :n0], B[:n0], P[:n0, :n0], Pu[:n0] = pm.A, pm.B, pm.P, pm.Pu
        pad = lambda v: np.concatenate([v, np.zeros(N - n0)])
        e.ox, e.ou = pad(ox), ou
        nx, nu = self.net.inrow(key)
        e.O, e.Ou = np.array([e.ox, pad(nx)]), np.array([ou, nu])
        if self.ivf is not None:
            A[self.ivf, :n0], A[self.ivf, self.ivf] = cx/self.tf, -1.0/self.tf
            B[self.ivf] = cu/self.tf
            e.sx, e.su = np.eye(N)[self.ivf], np.zeros(3)
        else:
            e.sx, e.su = pad(cx), cu
        ref = np.array([0.0, 0.0, self.Vref])
        e.vx = e.vu = None
        if comp is None:
            A[m, :n0], B[m] = ox, ou - ref
        elif not isinstance(comp, str):          # vc = A(s) (Vref - vo)
            Ac, Bc, Cc, Dc = comp[:4]
            A[m:, :n0], A[m:, m:], B[m:] = -np.outer(Bc, ox), Ac, np.outer(Bc, ref - ou)
            e.vx = np.concatenate([-Dc*ox, np.zeros(m - n0), Cc])
            e.vu = Dc*(ref - ou)
        e.A, e.B, e.P, e.Pu = A, B, P, Pu
        e.M = np.zeros((N + 3, N + 3))
        e.M[:N, :N], e.M[:N, N:] = A, B
        e.g = np.zeros((len(pm.act), N + 3))
        e.g[:, :n0], e.g[:, N:] = pm.gx, pm.gu
        e.act, e.imp, e.nc = pm.act, pm.imp, pm.nc
        e.C = np.zeros((pm.nc, N + 3))
        e.C[:, :n0], e.C[:, N:] = pm.Cx, pm.Cu
        e.wosc = abs(np.linalg.eigvals(A).imag).max()        # its fastest oscillation, rad/s
        self.ext[ck] = e
        return e

    # ------------------------------------------------------------ which devices conduct
    def settle(self, key, x, comp=None, hold=()):
        """Devices that must switch at this instant. One at a time, the worst first; if that
        goes round in circles, every combination is tried. Returns the device states and the
        state that the circuit allows. hold: devices that have stopped conducting at this
        very instant. Their voltage is still at the threshold, and they stay off."""
        key, nd, seen = list(key), len(key), set()
        while tuple(key) not in seen:
            seen.add(tuple(key))
            try:
                e = self.sys(tuple(key), comp)
            except ValueError:
                break
            if e.nc:
                res = e.C @ np.concatenate([x, self.u])
                if abs(res).max() > self.trace:  # a current without a path: who takes it?
                    vimp = e.imp @ res
                    cand = [j for j in range(nd) if e.act[j] == -1 and vimp[j] > 0
                            and j not in hold]
                    if cand:
                        key[max(cand, key=lambda q: vimp[q])] = 1
                        continue
                    self.lost += 1               # nobody: the current is cut off
            x = e.P @ x + e.Pu @ self.u
            g = e.g @ np.concatenate([x, self.u])
            bad = [j for j in range(nd) if e.act[j] and g[j] < -self.tol
                   and not (e.act[j] == -1 and j in hold)]
            if not bad:
                return tuple(key), x
            on = [j for j in bad if e.act[j] == -1]
            j = min(on if on else bad, key=lambda q: g[q])
            key[j] = 1 if e.act[j] == -1 else 0
        opts = [(2,) if s == 2 else ((0, 1) if d["vf"] is not None and j not in hold
                                     else (0,))
                for j, (d, s) in enumerate(zip(self.net.dev, key))]
        best = None
        for k in itertools.product(*opts):
            try:
                e = self.sys(k, comp)
            except ValueError:
                continue
            if e.nc and abs(e.C @ np.concatenate([x, self.u])).max() > self.trace:
                continue
            xp = e.P @ x + e.Pu @ self.u
            g = e.g @ np.concatenate([xp, self.u])
            w = max([-g[j] for j in range(nd) if e.act[j]
                     and not (e.act[j] == -1 and j in hold)] + [0.0])
            if best is None or w < best[0]:
                best = (w, k, xp)
        if best is None or best[0] > 1e-3:
            raise RuntimeError("the devices do not settle: %s" % (key,))
        return best[1], best[2]

    def _gate(self, key, gates, change):
        key = list(key)
        for name, v in change.items():
            j = self.names.index(name)
            gates[name] = v
            key[j] = 2 if v else (0 if key[j] == 2 else key[j])
        return tuple(key)

    def _crow(self, e, Vc):
        """Row c: the comparator's margin is c.y - Se t (t from the clock), y = (x, u); it
        trips when the margin reaches zero."""
        c = np.concatenate([-e.sx, -e.su])
        if e.vx is None:
            c[e.N + 2] += Vc
        else:
            c[:e.N] += e.vx
            c[e.N:] += e.vu
        return c

    def _root(self, e, ya, h, row, slope, off):
        """First zero of row.y(tau) - slope tau + off on [0, h], y(tau) = expm(M tau) ya."""
        f = lambda y, tau: row @ y - slope*tau + off
        lo, hi, glo = 0.0, h, f(ya, 0.0)
        if glo <= 0.0:
            return 0.0, ya
        tau = h*glo/(glo - f(expm(e.M*h) @ ya, h))
        for it in range(60):
            y = expm(e.M*tau) @ ya
            g = f(y, tau)
            lo, hi = (tau, hi) if g > 0 else (lo, tau)
            dg = row @ (e.M @ y) - slope
            new = tau - g/dg if dg != 0 else 0.5*(lo + hi)
            if not (lo < new < hi):
                new = 0.5*(lo + hi)
            done = abs(new - tau) < 1e-13*self.Ts or hi - lo < 1e-15*self.Ts
            tau = new
            if done:
                break
        return tau, expm(e.M*tau) @ ya

    def _advance(self, e, y, t0, t1, armed, Vc):
        """Circuit e from t0 to t1. Returns (t, y, what): what is None at t1, "trip", or the
        index of the device whose condition fails first."""
        if t1 - t0 <= 0:
            return t1, y, None
        # look for events at nsub instants, and at 8 or more per period of the fastest
        # oscillation of this circuit, so that no zero crossing is passed over
        want = int(np.ceil(8.0*(t1 - t0)*e.wosc/(2.0*np.pi)))
        if want > 4000:
            self.notes.add("step cap")           # fewer than 8 instants per oscillation
        nsub = max(self.nsub, min(want, 4000))
        h = (t1 - t0)/nsub
        E = expm(e.M*h)
        crow = self._crow(e, Vc) if armed else None
        idx = np.where(e.act != 0)[0]
        ya, ta = y, t0
        for i in range(nsub):
            yb, best = E @ ya, None
            for j in idx[(e.g[idx] @ yb) < -self.tol]:
                tau, yr = self._root(e, ya, h, e.g[j], 0.0, 0.0)
                if best is None or tau < best[0]:
                    best = (tau, yr, int(j))
            if armed and crow @ yb - self.Se*(ta + h) < 0:
                tau, yr = self._root(e, ya, h, crow, self.Se, -self.Se*ta)
                if best is None or tau < best[0]:
                    best = (tau, yr, "trip")
            if best is None:
                best = self._dip(e, ya, yb, h, ta, idx, crow)
            if best is not None:
                return ta + best[0], best[1], best[2]
            ya, ta = yb, ta + h
        return t1, ya, None

    def _dip(self, e, ya, yb, h, ta, idx, crow):
        """A condition that falls and rises again inside one step (its slope turns from
        negative to positive) can have crossed zero and come back unseen: look at its
        minimum. Returns (tau, y, what) of the first such crossing, or None. A minimum
        within 0.1 % of the threshold is noted as grazing."""
        da, db, best = e.M @ ya, e.M @ yb, None
        rows = [(e.g[j], 0.0, 0.0, -self.tol, int(j)) for j in idx]
        if crow is not None:
            rows.append((crow, self.Se, -self.Se*ta, 0.0, "trip"))
        for row, slope, off, floor, what in rows:
            if not (row @ da - slope < 0.0 < row @ db - slope):
                continue
            dg = lambda tau: row @ (e.M @ (expm(e.M*tau) @ ya)) - slope
            tm = brentq(dg, 0.0, h, xtol=1e-12*self.Ts)
            gm = row @ (expm(e.M*tm) @ ya) - slope*tm + off
            size = max(abs(row @ ya + off), abs(row @ yb - slope*h + off))
            if abs(gm - floor) < 1e-3*size:
                self.notes.add("grazing")
            if gm < floor:
                tau, yr = self._root(e, ya, tm, row, slope, off)
                if best is None or tau < best[0]:
                    best = (tau, yr, what)
        return best

    def run(self, x, key, gates, nper=None, comp=None, Vc=None, k0=0, log=None):
        """Follow the converter for nper clock periods from the clock of period k0. x: state
        (with the controller's part), key: device states, gates: dict. Returns x, key, gates.
        log: a list that receives the intervals (circuit, duration, event at the end)."""
        nper = self.Nph if nper is None else nper
        N, Ts = len(x), self.Ts
        gates = dict(gates)
        self.lost = 0
        if log is not None:
            self.notes = set()
        for k in range(k0, k0 + nper):
            ph = k % self.Nph
            sched = [(off, 0, None, ch) for ref, off, ch in self.prog[ph] if ref == "clk"]
            sched += [(self.tarm + self.tb, 1, None, "arm"), (self.Dmax*Ts, 2, None, "dmax")]
            sched.sort(key=lambda q: q[:2])
            t, armed, tripped, zero = 0.0, False, False, 0
            held, theld = set(), -1.0            # devices that stopped conducting at theld
            while True:
                tn = sched[0][0] if sched else Ts
                last = tn >= Ts
                if last and sched and sched[0][2] is not None:
                    raise RuntimeError("a gate event falls behind the end of its period")
                e = self.sys(key, comp)
                t1, y, what = self._advance(e, np.concatenate([x, self.u]), t, min(tn, Ts),
                                            armed and not tripped, Vc)
                x = y[:N]
                seg = dict(key=key, dur=t1 - t, ev=("none",), t=t1, xm=x.copy())
                zero = zero + 1 if t1 - t <= 0 else 0
                if zero > 200:
                    raise RuntimeError("events pile up at one instant")
                t = t1
                if what is None and last:
                    seg["ev"] = ("end",)
                    if log is not None:
                        log.append(seg)
                    break
                if what is None:                 # a scheduled event
                    off, kind, ref, ch = sched.pop(0)
                    if ch == "arm":
                        armed = True
                        if not tripped and self._crow(e, Vc) @ y - self.Se*t <= 0:
                            what = "blank"       # the comparator has waited for this instant
                        else:
                            seg["ev"] = ("arm",)
                    elif ch == "dmax":
                        what = None if tripped else "dmax"
                    else:
                        if t - theld > 1e-12*Ts:
                            held = set()
                        key, x = self.settle(self._gate(key, gates, ch), x, comp, held)
                        seg["ev"] = ("gate", ref, key, x.copy())
                if what in ("trip", "blank", "dmax"):
                    tripped = True
                    seg["ev"] = (what, ph)
                    sched += [(t + off, 3, (ph, off), ch) for ref, off, ch in self.prog[ph]
                              if ref == "trip"]
                    sched.sort(key=lambda q: q[:2])
                elif what is not None:           # a device's condition has failed
                    k2 = list(key)
                    if t - theld > 1e-12*Ts:
                        held = set()
                    if key[what] == 1:           # its current has reached zero: it stays off
                        k2[what], theld = 0, t   # for as long as the clock stands at t
                        held.add(what)
                    else:
                        k2[what] = 1
                    key, x = self.settle(tuple(k2), x, comp, held)
                    seg["ev"] = ("auto", what, key, x.copy())
                if log is not None:
                    log.append(seg)
        return x, key, gates

    # ------------------------------------------------------------ periodic operating point
    def _events(self, log, comp):
        """What the small-signal analysis needs of every interval of a logged cycle."""
        out, u = [], self.u
        for sg in log:
            e, ev = self.sys(sg["key"], comp), sg["ev"]
            N = e.N
            xm = sg["xm"][:N]
            fm = e.A @ xm + e.B @ u              # velocity before the event
            d = dict(e=e, dur=sg["dur"], kind=ev[0])
            d["Phi"] = expm(e.A*sg["dur"]) if sg["dur"] > 0 else np.eye(N)
            if ev[0] in ("gate", "auto"):
                e2, xp = self.sys(ev[2], comp), ev[3][:N]
                d["Pn"], d["Pun"], d["ref"] = e2.P, e2.Pu, ev[1]
                # the outputs may step at the event (vo: a capacitor's ESR; the input current:
                # a switch): before minus after
                d["do"] = (e.O @ xm + e.Ou @ u) - (e2.O @ xp + e2.Ou @ u)
                d["kv"] = e2.P @ fm - (e2.A @ xp + e2.B @ u)         # the kick per second
                if ev[0] == "auto":              # its instant: where the condition g gets 0
                    c = e.g[ev[1]]
                    d["cx"], d["cu"], d["gd"] = c[:N], c[N:], c[:N] @ fm
            elif ev[0] == "trip":                # comparator: hi x + hv x + Se t = const
                hi, hv = e.sx, (np.zeros(N) if e.vx is None else -e.vx)
                d.update(ph=ev[1], hi=hi, hv=hv, su=e.su, Si=hi @ fm + self.Se, Sv=hv @ fm)
                d["vu"] = np.zeros(3) if e.vx is None else e.vu
            elif ev[0] in ("blank", "dmax"):
                raise ValueError("the comparator does not decide the on-time (%s): there "
                                 "is no small-signal current loop" % ev[0])
            out.append(d)
        return out

    def _mono(self, evs, kgain=1.0, vc_col=False, dSe=0.0):
        """Map of a small deviation over one cycle (and its sensitivity to a constant control
        voltage). kgain scales the compensator, dSe is added to the ramp."""
        N = evs[0]["e"].N
        Phi, phc, dts = np.eye(N), np.zeros(N), {}
        for d in evs:
            Phi, phc, k = d["Phi"] @ Phi, d["Phi"] @ phc, d["kind"]
            if k == "trip":
                h, S = d["hi"] + kgain*d["hv"], d["Si"] + dSe + kgain*d["Sv"]
                dts[d["ph"]] = (-(h @ Phi)/S, (1.0 - h @ phc)/S if vc_col else 0.0)
            elif k in ("auto", "gate"):
                if k == "auto":
                    row, c = -(d["cx"] @ Phi)/d["gd"], -(d["cx"] @ phc)/d["gd"]
                elif d["ref"] is None:
                    row, c = np.zeros(N), 0.0
                else:
                    row, c = dts[d["ref"][0]]
                Phi = d["Pn"] @ Phi + np.outer(d["kv"], row)
                phc = d["Pn"] @ phc + d["kv"]*c
        return Phi, phc

    def solve(self, warm=6, tol=None, verbose=False):
        """Periodic operating point with the mean of vo equal to Vref: Newton's method on the
        state at the clock and on the control voltage. If that leads nowhere, a second start
        lets the control voltage change by a fifth at most from step to step, and a third one
        begins at the valley of iL besides."""
        starts = [(self.guess, None)]
        if self.orbit is None:
            starts.append((self.guess, 0.2))
            if self.valley is not None:
                starts.append((dict(self.guess, iL=self.valley), 0.2))
        first = None
        for guess, limit in starts:
            try:
                x, key, gates, Vc, log = self._newton(guess, limit, warm, tol, verbose)
                break
            except (RuntimeError, ValueError) as why:
                first = first or why
        else:
            raise first
        m, dmax = self.m, self.Dmax
        self.ttrip = [s["t"] for s in log if s["ev"][0] == "trip"]
        if max(self.ttrip) > dmax*self.Ts:       # Dmax limits the command: the comparator
            raise ValueError("the comparator would have to trip at %.3f of the period, "
                             "later than the duty limit Dmax = %.3f (the switch conducts "
                             "td longer than the command)"
                             % (max(self.ttrip)/self.Ts, dmax))
        if self.notes:
            _warn("the operating point of this circuit: " + ", ".join(sorted(self.notes))
                  + " (grazing: a condition comes within 0.1 % of its threshold, and a "
                  "small disturbance can change the sequence of events; step cap: an "
                  "oscillation is tested at fewer than 8 instants per period)")
        self.orbit = dict(x=x[:m].copy(), key=key, gates=gates, Vc=Vc, log=log)
        cut = lambda ev: ev[:3] + (ev[3][:m],) if ev[0] in ("gate", "auto") else ev
        self.ev_open = self._events([dict(s, xm=s["xm"][:m], ev=cut(s["ev"])) for s in log],
                                    "open")
        self.Vc = Vc
        return self

    def _newton(self, guess, limit, warm, tol, verbose):
        """State at the clock, devices, gates and control voltage of the periodic operating
        point, and the log of its cycle. limit: the largest step of the control voltage, as a
        part of the first one (None: no limit)."""
        m, dmax = self.m, self.Dmax
        tol = self.ptol if tol is None else tol
        if self.orbit is not None:
            x, key, gates, Vc = (self.orbit[k] for k in ("x", "key", "gates", "Vc"))
            x = np.append(x, 0.0)
        else:
            x, gates, Vc = np.zeros(m + 1), dict(self.gates0), self.Vc0
            for name, v in guess.items():
                x[self.net.st.index(name)] = v
            key = tuple(2 if (d["kind"] == "Q" and gates.get(d["name"], 0)) else 0
                        for d in self.net.dev)
            key, x = self.settle(key, x)
        self.Dmax = max(dmax, 0.98)              # the duty limit is checked on the result
        try:
            for i in range(0 if self.orbit is not None else warm):
                x[m] = 0.0
                x, key, gates = self.run(x, key, gates, Vc=Vc)
            for it in range(80):
                x[m] = 0.0
                log = []
                xT, keyT, gatesT = self.run(x, key, gates, Vc=Vc, log=log)
                res = np.append(xT[:m] - x[:m], xT[m]/self.T)
                err = abs(res/np.append(1.0 + abs(x[:m]), 1.0)).max()
                if verbose:
                    print(it, "%.3e" % err, "Vc %.6f" % Vc)
                # (after many steps: as near as the instants of the events allow)
                if err < (tol if it < 40 else max(tol, 1e-7)) and keyT == key:
                    return x, key, gates, Vc, log
                Phi, phc = self._mono(self._events(log, None), vc_col=True)
                J = np.zeros((m + 1, m + 1))
                J[:m, :m], J[:m, m] = Phi[:m, :m] - np.eye(m), phc[:m]
                J[m, :m], J[m, m] = Phi[m, :m]/self.T, phc[m]/self.T
                dx = np.linalg.solve(J, -res)
                if limit is not None and abs(dx[m]) > limit*abs(self.Vc0):
                    dx = dx*(limit*abs(self.Vc0)/abs(dx[m]))
                x[:m] += dx[:m]
                Vc += dx[m]
                try:
                    key, x = self.settle(keyT, x)
                except RuntimeError:             # a current that no diode can carry: the step
                    key, x = self.settle(keyT, xT)        # went past the boundary of
                gates = gatesT                            # discontinuous conduction
        finally:
            self.Dmax = dmax
        raise RuntimeError("no periodic operating point found: after %d steps the cycle closes "
                           "to %.1e, with the events %s" % (
                               it + 1, err, ", ".join("%s %s" % (sg["ev"][0], sg["ev"][1])
                                                      if sg["ev"][0] == "auto" else sg["ev"][0]
                                                      for sg in log)))

    def close(self, comp):
        """Close the voltage loop: vc = A(s) (Vref - vo), comp = (num, den) of A(s), with one
        integrator. The compensator's periodic state follows from the known operating point
        (an affine map with the instants held); Newton on the closed loop itself then covers
        a cycle with more than one trip, whose instants the compensator's ripple can move."""
        cs = comp_states(comp)
        if cs[3] != 0.0 and any(abs(d["do"][0]) > 1e-9*max(abs(self.Vref), 1.0)
                                for d in self.ev_open if "do" in d):
            raise ValueError("this compensator has a direct path from the output voltage to "
                             "the control voltage (numerator and denominator of the same "
                             "degree), and the output voltage of this converter steps at "
                             "the switching instants. That case is not worked out here: "
                             "give the compensator its high-frequency pole")
        self.comp, m, u, o = cs, self.m, self.u, self.orbit
        nc = len(cs[1])
        N = m + nc
        P, trip = np.eye(N + 3), None
        for sg in o["log"]:
            e = self.sys(sg["key"], cs)
            P = expm(e.M*sg["dur"]) @ P
            if sg["ev"][0] == "trip" and trip is None:
                trip = (self._crow(e, None) @ P, sg["t"])
            if sg["ev"][0] in ("gate", "auto"):
                e2 = self.sys(sg["ev"][2], cs)
                J = np.eye(N + 3)
                J[:N, :N], J[:N, N:] = e2.P, e2.Pu
                P = J @ P
        Pcc = P[m:N, m:N]                        # x(T) = P x(0): the plant's part is known
        # the integrator is the compensator's last state, and nothing but the output
        # depends on its value: the other states follow without it
        xc, n0 = np.zeros(nc), np.eye(nc)[-1]
        if nc > 1:
            xc[:-1] = lstsq((np.eye(nc) - Pcc)[:, :-1],
                            P[m:N, :m] @ o["x"] + P[m:N, N:] @ u)[0]
        row, tt = trip                           # the integrator's state: the margin is zero
        y0 = np.concatenate([o["x"], xc, u])     # at the first trip
        d0 = np.concatenate([np.zeros(m), n0, np.zeros(3)])
        xc = xc - n0*(row @ y0 - self.Se*tt)/(row @ d0)
        x, key, gates = np.concatenate([o["x"], xc]), o["key"], o["gates"]
        for it in range(40):
            log = []
            xT, keyT, gatesT = self.run(x, key, gates, comp=cs, log=log)
            if abs((xT - x)/(1.0 + abs(x))).max() < self.ptol and keyT == key:
                break
            Phi = self._mono(self._events(log, cs))[0]
            x = x + np.linalg.solve(Phi - np.eye(N), -(xT - x))
            key, gates = keyT, gatesT
        else:
            raise RuntimeError("no periodic operating point with the loop closed")
        self.xcl, self.log_cl, self.ev_cl = x, log, self._events(log, cs)
        return self

    # ------------------------------------------------------------ small-signal solution
    def _lin(self, evs, s, chan=None, vcinj=0.0, kgain=1.0, cur_only=False, shift=None):
        """Periodic solution p(t) = x~(t) e^(-st) of the perturbed converter. chan: input (0:
        vg, 1: io) of unit amplitude; vcinj: a signal added to the control voltage; shift:
        move the trip of this clock period by one second (and let no comparator react).
        Returns the average of p over the cycle, p just before every trip, and the averages
        of vo e^(-st) and of the input current times e^(-st): an output is its own function
        of the state in every interval, and where it steps at an event, a shift of the
        event's instant adds that step times the shift."""
        N = evs[0]["e"].N
        I = np.eye(N)
        P, q = I.astype(complex), np.zeros(N, dtype=complex)
        Q, w = np.zeros((N, N), dtype=complex), np.zeros(N, dtype=complex)
        Qo, wo = np.zeros((2, N), dtype=complex), np.zeros(2, dtype=complex)
        kg = 0.0 if cur_only else kgain
        dts, at = {}, {}
        for d in evs:
            e, t, k = d["e"], d["dur"], d["kind"]
            if t > 0:
                E = np.exp(-s*t)*d["Phi"]
                G, H = _integrals(e.A, s, t, E, self.T)
                Q, w = Q + G @ P, w + G @ q
                Qo, wo = Qo + e.O @ (G @ P), wo + e.O @ (G @ q)
                P, q = E @ P, E @ q
                if chan is not None:
                    wc = H @ e.B[:, chan]
                    w, wo = w + wc, wo + e.O @ wc + e.Ou[:, chan]*t
                    q = q + G @ e.B[:, chan]
            if k == "trip":
                at[d["ph"]] = (P.copy(), q.copy())
                if shift is not None:
                    dts[d["ph"]] = (np.zeros(N), 1.0 if d["ph"] == shift else 0.0)
                    continue
                h, S, direct = d["hi"] + kg*d["hv"], d["Si"] + kg*d["Sv"], -vcinj
                if chan is not None:
                    direct = direct + d["su"][chan] - kg*d["vu"][chan]
                dts[d["ph"]] = (-(h @ P)/S, -(h @ q + direct)/S)
            elif k in ("auto", "gate"):
                pu = d["Pun"][:, chan] if chan is not None else 0.0
                if k == "auto":
                    cu = d["cu"][chan] if chan is not None else 0.0
                    row, c = -(d["cx"] @ P)/d["gd"], -(d["cx"] @ q + cu)/d["gd"]
                elif d["ref"] is None:
                    row, c = np.zeros(N), 0.0
                else:                            # slaved to a trip: it moves with it
                    lag = np.exp(-s*d["ref"][1])
                    row, c = dts[d["ref"][0]][0]*lag, dts[d["ref"][0]][1]*lag
                Qo, wo = Qo + np.outer(d["do"], row), wo + d["do"]*c
                P = d["Pn"] @ P + np.outer(d["kv"], row)
                q = d["Pn"] @ q + d["kv"]*c + pu
        p0 = np.linalg.solve(I - P, q)
        return ((Q @ p0 + w)/self.T, {j: Pj @ p0 + qj for j, (Pj, qj) in at.items()},
                (Qo @ p0 + wo)/self.T)

    def _resp(self, s, closed, out=0, **kw):
        """Response of vo (out 0) or of the input current (1), at the injected frequency,
        loop open or closed."""
        evs = self.ev_cl if (closed or (closed is None and self.ev_cl is not None)) \
            else self.ev_open
        return _each(lambda x: self._lin(evs, x, **kw)[2][out], s)

    def Gvc(self, s):
        """vo/vc with the voltage loop open."""
        return self._resp(s, False, vcinj=1.0)

    def Gvg(self, s, closed=None):
        """vo/vg; once close() was called it is the closed-loop value, unless closed=False."""
        return self._resp(s, closed, chan=0)

    def Zo(self, s, closed=None):
        """vo/io, io fed into the load node; closed-loop once close() was called."""
        return self._resp(s, closed, chan=1)

    def Zin(self, s, closed=None):
        """Input impedance vg/iin; with the voltage loop closed once close() was called,
        unless closed=False. With a filter src in front it is that of both together."""
        return 1.0/self._resp(s, closed, out=1, chan=0)

    def _mean(self, row):
        """Mean of a signal over the cycle; row(e): the signal as one row on states and inputs
        in the circuit e."""
        q, x = 0.0, self.orbit["x"]
        for sg in self.orbit["log"]:
            e = self.sys(sg["key"], "open")
            N = len(e.M)
            if sg["dur"] > 0:                    # the integral of the state over the interval
                Z = np.zeros((2*N, 2*N))
                Z[:N, :N], Z[:N, N:] = e.M, np.eye(N)
                y = expm(Z*sg["dur"])[:N, N:] @ np.concatenate([x, self.u])
                q += row(e) @ y
            x = (sg["ev"][3] if sg["ev"][0] in ("gate", "auto") else sg["xm"])[:self.m]
        return q/self.T

    def Iin(self):
        """Mean input current at the operating point."""
        return self._mean(lambda e: np.concatenate([e.O[1], e.Ou[1]]))

    def input_ripple(self, npts=200):
        """Behind an input filter (src), at the operating point: the ripple of the converter's
        input voltage with the part of the ESR (V, peak to peak), the current in the filter's
        capacitor C (A, rms), and the amplitude of the current at the clock frequency that is
        left in the source (A)."""
        net = self.net
        if "vF" not in net.st:
            raise ValueError("there is no input filter: give one as src=, an InputFilter")
        C = next(el for el in net.el if el[0] == "C" and el[-1] == "vF")
        t, w = self.wave({"v": lambda k: net._dv(net.mode(k), C[1], C[2]),
                          "i": lambda k: net.irow(k, "vF"), "s": lambda k: net.irow(k, "Vg")},
                         npts)
        t, v, i, src = np.asarray(t), *(np.asarray(w[k]) for k in "vis")
        area = lambda y: np.sum(0.5*(y[1:] + y[:-1])*np.diff(t))
        return (float(np.ptp(v)), float(np.sqrt(area(i*i)/self.T)),
                float(2.0/self.T*abs(area(src*np.exp(-2j*np.pi*t/self.Ts)))))

    def mean(self, node):
        """Mean voltage of a node at the operating point, e.g. mean("out2")."""
        def row(e):
            rx, ru = self.net.vrow(e.key, node)
            return np.concatenate([rx, np.zeros(self.m - self.np_), ru])
        return self._mean(row)

    def state(self, s, name, chan=None):
        """Response of one state to the control voltage (chan None), vg (0) or io (1), loop
        open."""
        i, vc = self.net.st.index(name), (1.0 if chan is None else 0.0)
        return _each(lambda x: self._lin(self.ev_open, x, chan=chan, vcinj=vc)[0][i], s)

    def _loop(self):
        """The events of the cycle with the voltage loop closed."""
        if self.ev_cl is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")
        return self.ev_cl

    def Tv(self, s):
        """Ordinary loop gain: the compensator acting on the response of the current loop."""
        evs = self._loop()
        vx = evs[0]["e"].vx
        return _each(lambda x: -(vx @ self._lin(evs, x, vcinj=1.0, cur_only=True)[0]), s)

    def Tm(self, s):
        """Loop gain that a network analyzer reads (injection at the compensator's output)."""
        vx = self._loop()[0]["e"].vx

        def f(x):
            Y = vx @ self._lin(self.ev_cl, x, vcinj=1.0)[0]
            return -Y/(1.0 + Y)
        return _each(f, s)

    def Tstar(self, s):
        """Folded loop gain. With several trips in a cycle it is a matrix over them; returned
        is its eigenvalue for a perturbation that moves all trips alike."""
        tr = [d for d in self._loop() if d["kind"] == "trip"]
        n = len(tr)

        def f(x):
            Di, Dv = np.zeros((n, n), dtype=complex), np.zeros((n, n), dtype=complex)
            for mc, dm in enumerate(tr):
                psi = self._lin(self.ev_cl, x, shift=dm["ph"])[1]
                for j, dj in enumerate(tr):
                    Di[j, mc] = dj["hi"] @ psi[dj["ph"]] + (dj["Si"] if j == mc else 0.0)
                    Dv[j, mc] = dj["hv"] @ psi[dj["ph"]] + (dj["Sv"] if j == mc else 0.0)
            w, v = np.linalg.eig(np.linalg.solve(Di, Dv))
            return w[np.argmax(abs(v.sum(axis=0))/np.linalg.norm(v, axis=0))]
        return _each(f, s)

    def multipliers(self, kgain=1.0, closed=None):
        """Multipliers of the map over one cycle; stable if all are inside |z| = 1."""
        closed = (self.ev_cl is not None) if closed is None else closed
        z = np.linalg.eigvals(self._mono(self.ev_cl if closed else self.ev_open, kgain)[0])
        return z[np.argsort(-abs(z))]

    def gain_range(self, kmax=1e3, npts=241):
        """Factors on the compensator gain between which the loop is stable, and the frequency
        at the upper limit: (lower, upper, Hz). lower = 0: any smaller gain is stable too.
        (nan, nan, None): the converter is unstable as it stands. upper = inf: no limit was
        found for factors up to kmax. The search tests npts factors between 1 and kmax and
        between 1 and 1/kmax (kept in self.searched), so an unstable band narrower than
        the step between two of them can be missed; the operating point is that of the
        present gain, which a compensator with one integrator does not move."""
        self._loop()
        self.searched = dict(lowest=1.0/kmax, highest=kmax, factors=npts)
        rho = lambda k: abs(self.multipliers(k, closed=True)).max() - 1.0
        if rho(1.0) > -1e-9:
            return np.nan, np.nan, None
        up, fz, lo = np.inf, None, 0.0
        ks = np.logspace(0, np.log10(kmax), npts)
        for a, b in zip(ks[:-1], ks[1:]):
            if rho(b) > 0:
                up = brentq(rho, a, b, xtol=1e-12, rtol=1e-12)
                fz = self.ring(up)
                break
        for a, b in zip(1.0/ks[:-1], 1.0/ks[1:]):
            if rho(b) > 0:
                lo = brentq(rho, b, a, xtol=1e-12, rtol=1e-12)
                break
        return lo, up, fz

    def ring(self, kgain=1.0):
        """Frequency (Hz) of the least damped deviation, as the output voltage shows it. In
        a cycle of one clock period: the angle of its multiplier. In a cycle of several
        clock periods the deviation is e^(lambda t) times a function that repeats with the
        cycle, so the output voltage shows lines at the multiplier's frequency plus whole
        multiples of 1/T: the strongest of them is returned, which does not depend on the
        clock period that the cycle is counted from. Of the closed voltage loop if a
        compensator was given, else of the current loop alone."""
        evs = self.ev_cl if self.ev_cl is not None else self.ev_open
        z, V = np.linalg.eig(self._mono(evs, kgain)[0])
        i = np.argmax(abs(z))
        if self.Nph < 2:
            return abs(np.angle(z[i]))/(2*np.pi*self.T)
        lam = np.log(complex(z[i]))/self.T
        t, y = self._mode(evs, V[:, i], kgain)
        ks = np.arange(-2*self.Nph, 2*self.Nph + 1)
        ck = [abs(_trapz(y*np.exp(-(lam + 2j*np.pi*k/self.T)*t), t)) for k in ks]
        return abs(lam.imag/(2*np.pi) + ks[int(np.argmax(ck))]/self.T)

    def _mode(self, evs, v, kgain=1.0, nsub=16):
        """A deviation that starts as v at the clock, followed through one cycle as _mono
        follows it: instants, and the deviation of the output voltage at them."""
        N = evs[0]["e"].N
        Phi, dts, t, ts, ys = np.eye(N), {}, 0.0, [], []
        for d in evs:
            e, k = d["e"], d["kind"]
            if d["dur"] > 0:
                x0 = Phi @ v
                for tau in np.linspace(0.0, d["dur"], nsub + 1):
                    ts.append(t + tau)
                    ys.append(e.ox @ (expm(e.A*tau) @ x0))
                t += d["dur"]
            Phi = d["Phi"] @ Phi
            if k == "trip":
                h, S = d["hi"] + kgain*d["hv"], d["Si"] + kgain*d["Sv"]
                dts[d["ph"]] = -(h @ Phi)/S
            elif k in ("auto", "gate"):
                if k == "auto":
                    row = -(d["cx"] @ Phi)/d["gd"]
                else:
                    row = np.zeros(N) if d["ref"] is None else dts[d["ref"][0]]
                Phi = d["Pn"] @ Phi + np.outer(d["kv"], row)
        return np.array(ts), np.array(ys)

    def gain_margin(self):
        """(factor, frequency in Hz): the compensator gain can rise by this factor before the
        loop loses stability, and the frequency at which the output voltage then rings.
        (nan, None): the converter is unstable as it stands. (inf, None): no limit found
        up to a factor of 1000; gain_range(kmax) searches further."""
        return self.gain_range()[1:]

    def stable(self, tol=1e-9):
        """True if every multiplier lies inside the unit circle (of the closed voltage loop if a
        compensator was given). A loop on its limit, within tol of it, is not stable."""
        return bool(self.radius() < 1.0 - tol)

    def radius(self):
        """Largest magnitude of a multiplier: below 1 the converter is stable."""
        return float(abs(self.multipliers()).max())

    def Se_min(self):
        """Smallest external ramp slope for which no multiplier leaves the unit circle."""
        evs = self.ev_cl if self.ev_cl is not None else self.ev_open
        rho = lambda d: abs(np.linalg.eigvals(self._mono(evs, dSe=d)[0])).max() - 1.0
        step = max(abs(self.Se), 1e3)
        lo = 0.0
        while rho(lo) < 0 and lo > -1e4*step:
            lo -= step
        if rho(lo) < 0:
            return -np.inf
        hi = lo + step
        while rho(hi) > 0:
            hi += step
            if hi > lo + 1e4*step:               # no ramp up to there makes it stable
                return np.inf
        return self.Se + brentq(rho, lo, hi, xtol=1e-9*step)

    def wave(self, rows, npts=40, closed=False):
        """Waveforms over one cycle of the periodic operating point. rows: {label: a state's
        name, or a function of the device states that returns the rows (on x, on u) of a
        signal, e.g. lambda k: c.net.irow(k, "Q1")}. Returns t and {label: values}."""
        log = self.log_cl if closed else self.orbit["log"]
        cs = self.comp if closed else None
        x = self.xcl if closed else np.append(self.orbit["x"], 0.0)
        n0, t0, ts, out = self.np_, 0.0, [], {k: [] for k in rows}
        for sg in log:
            e = self.sys(sg["key"], cs)
            if sg["dur"] > 0:
                tt = np.linspace(0.0, sg["dur"], npts)
                E = expm(e.M*(tt[1] - tt[0]))
                y = np.concatenate([x, self.u])
                for tk in tt:
                    ts.append(t0 + tk)
                    for lab, r in rows.items():
                        if isinstance(r, str):
                            out[lab].append(y[self.net.st.index(r)])
                        else:
                            rx, ru = r(sg["key"])
                            out[lab].append(rx @ y[:n0] + ru @ self.u)
                    y = E @ y
                t0 += sg["dur"]
            x = sg["ev"][3].copy() if sg["ev"][0] in ("gate", "auto") else sg["xm"].copy()
        return np.array(ts), {k: np.array(v) for k, v in out.items()}


# ---------------------------------------------------------------- Chapters 19 to 21
def _rect(net, n, Llk, Rsec, VF, rF, sr, Vsd, rsd):
    """Secondary of a forward converter: winding s1-0 with n turns, leakage inductance,
    forward and freewheel rectifier to node x: diodes D1, D2, or (sr) transistors QF, QW."""
    net.W("s1", "0", n, name="Ws")
    if Llk > 0:
        net.L("s1", "a", Llk, "i1", r=Rsec)
    elif Rsec > 0:
        net.R("s1", "a", Rsec)
    a = "a" if (Llk > 0 or Rsec > 0) else "s1"
    if sr:
        net.Q("x", a, "QF", ron=rF[0], vsd=Vsd, rsd=rsd)
        net.Q("x", "0", "QW", ron=rF[1], vsd=Vsd, rsd=rsd)
    else:
        net.D(a, "x", "D1", vf=VF[0], rf=rF[0])
        net.D("0", "x", "D2", vf=VF[1], rf=rF[1])


def _source(net, src, guess, Vg, Pin, ret="0", clamp=None):
    """The input: the source vg at node "in", or an InputFilter src between the two, whose
    states are added to guess (Pin: about the power taken). ret: the input's return.
    clamp: a node that is held at twice the voltage of "in" (a winding that is clamped to
    the input rails, with the two diodes drawn as one)."""
    if src is None:
        net.V("in", ret, name="Vg", vg=1.0)
        if clamp:
            net.V(clamp, "0", name="Vcl", vg=2.0)
        return
    net.V("src", ret, name="Vg", vg=1.0)
    src._net(net, "src", "in", ret, guess, Vg, Pin/Vg)
    if clamp:                                    # an ideal transformer, 1 to 1, holds it
        net.W(clamp, "in", 1.0, core="twice")
        net.W("in", ret, 1.0, core="twice")


def _load(net, R, Vo, cpl):
    """What hangs on the node "out": the resistor R, or a load of the same power of which the
    part cpl is taken as constant power, around Vo a current 2 P/Vo less a conductance
    P/Vo^2; and the test current io."""
    if not 0.0 <= cpl <= 1.0:
        raise ValueError("cpl, the part of the load that is constant power, lies between 0 "
                         "and 1 (got %r)" % (cpl,))
    if cpl != 0.5:                               # at a half the conductances cancel
        net.R("out", "0", R/(1.0 - 2.0*cpl))
    if cpl:
        net.I("out", "0", one=2.0*cpl*Vo/R)
    net.I("0", "out", io=1.0)


def _filter(net, node, L, C, Rc, R, RL, Vo, cpl, name="iL"):
    """Output inductor from node to the load node "out", capacitor with ESR and load."""
    net.L(node, "out", L, name, r=RL)
    net.C("out", "0", C, "vC", r=Rc)
    _load(net, R, Vo, cpl)


class ActiveClamp:
    """Forward converter with an active clamp (Chapter 19) and peak current-mode control of
    the main transistor's current. n = Ns/Np; Ri: volts per ampere of primary current; Se:
    external ramp, V/s. The attributes are the operating point by hand: Von, Voff, De, tc and
    D as for a Forward; Dcl (part of the period in which the clamp conducts), Vcl, Imv and Imp
    (valley and peak of the magnetizing current), Ip (peak primary current), the slopes Sn,
    Sf, Sm and Sr (Sr: fall of the magnetizing current), mcDp (the common m_c D' of the two
    inductors), Qp, fr (clamp resonance), Kinf (share of a fast change of the commanded
    current that reaches the output inductor), Vsw (voltage of the main transistor), RLe
    (resistance in series with the output inductor, averaged over the period), Rlk (what
    the leakage inductance is to the clamp capacitor: a resistance across it), Rx, Ry and
    Kdc = (R || Rx || Ry)/(n Ri). sr=True: transistors as rectifiers (Chapter 21); rF is
    their on-resistance, VF is not used, tsr their dead time (default tdz); Vdt is then the
    mean voltage that their reverse conduction costs, rev says whether the inductor current
    is negative when the freewheel transistor turns off. side, ct: where and how the current
    is sensed (Chapter 27). With side="secondary" the comparator does not see the magnetizing
    current: Sm and Sr are zero, Kinf is one, and the law is that of the output inductor
    alone."""

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Ccl, Se=0.0, Llk=0.0, Rpri=0.0,
                 Rw=0.0, Rcl=0.0, Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0,
                 tdz=0.0, Dmax=0.75, Cd=None, Rd=0.0, Vsd=2.0, rsd=0.0, sr=False, tsr=None,
                 side="primary", ct=None):
        _one(C=C, Rc=Rc)
        _need(Vg=Vg, Vo=Vo, n=n, L=L, C=C, R=R, Fs=Fs, Ri=Ri, Lm=Lm, Ccl=Ccl)
        _nonneg(Rc=Rc, Llk=Llk, Rpri=Rpri, Rsec=Rsec, RL=RL, td=td, tb=tb, tf=tf, tdz=tdz,
                Rw=Rw, Rcl=Rcl, VF=VF, rF=rF, Vsd=Vsd, rsd=rsd, Rd=Rd)
        _given(Cd=Cd, tsr=tsr or None)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        if (Cd is None) != (Rd == 0.0):
            raise ValueError("the damping branch of the clamp needs both Cd and Rd")
        self.Vg, self.Vo, self.n, self.L, self.C, self.Rc, self.R = Vg, Vo, n, L, C, Rc, R
        self.Fs, self.Ri, self.Se, self.Ts, self.N = Fs, Ri, Se, 1.0/Fs, 1
        self.Lm, self.Ccl, self.Llk, self.Rpri, self.Rw = Lm, Ccl, Llk, Rpri, Rw
        self.Rcl, self.Rsec, self.RL, self.rF = Rcl, Rsec, RL, _pair(rF)
        _side(self, side, ct)
        prim = side == "primary"
        self.Rs = Ri*n if prim else Ri                   # volts per ampere of iL
        self.VF = (0.0, 0.0) if sr else _pair(VF)
        self.tsr = tsr = tdz if tsr is None else tsr
        if sr and tsr > tdz:
            raise ValueError("tsr must not exceed tdz: the rectifier would turn off late")
        if Rw > Rpri:
            raise ValueError("Rw is the winding's part of Rpri and cannot exceed it")
        self.td, self.tb, self.tf, self.tdz, self.Dmax = td, tb, tf, tdz, Dmax
        self.Cd, self.Rd, self.Vsd, self.rsd, self.sr = Cd, Rd, Vsd, rsd, sr
        Ts, (VF1, VF2), (rF1, rF2) = self.Ts, self.VF, self.rF
        self.Io = Io = Vo/R
        self.Ron = n*n*Rpri + Rsec + rF1                 # in the path of iL while Q1 is on
        self.Voff = Vo + VF2 + (rF2 + RL)*Io
        self.Von = (n*Vg - VF1 - (self.Ron + RL)*Io - Vo)*L/(L + Llk)
        self.De = self.Voff/(self.Von + self.Voff)
        self.dIL = self.Voff*(1.0 - self.De)*Ts/L
        D, self.Vdt, self.rev = self.De, 0.0, False
        for it in range(8):                              # the commutation needs D, and D it
            # valley of the magnetizing current: half its ripple, and the bias that returns
            # the energy which the leakage inductance sends into the clamp at every turn-off
            self.Imv = -Vg*D*Ts/(2.0*Lm) - Llk*(Io + self.dIL/2.0)**2*Fs/(2.0*Vg*D)
            Ic = Io - self.dIL/2.0 + self.Imv/n          # what the winding has to take over
            if not sr:
                self.tc = Llk*Ic/(n*Vg - VF1 + VF2)
                D = self.De + self.tc/Ts
                continue
            # transistors as rectifiers: while its gate is off the freewheel transistor
            # conducts in reverse, with the drop Vsd in place of its channel's
            Iv, Ipk = Io - self.dIL/2.0, Io + self.dIL/2.0
            vdt = lambda i: Vsd + (rsd - rF2)*i
            self.rev = Ic < 0                            # the current returns to the input
            if self.rev:                                 # as soon as that gate is off
                self.tc = 0.0
                self.Vdt = (vdt(Ipk) - n*Vsd)*tsr/Ts + Llk*Ic/Ts
            else:
                self.tc = Llk*Ic/(n*Vg + Vsd)
                self.Vdt = (vdt(Iv)*tsr + vdt(Iv/2.0)*self.tc + vdt(Ipk)*tsr)/Ts
            self.De = (self.Voff + self.Vdt)/(self.Von + self.Voff)
            self.dIL = self.Von*self.De*Ts/L
            D = self.De + (self.tc - (tsr if self.rev else 0.0))/Ts
        self.RLe = self.De*(self.Ron + RL) + (1.0 - self.De)*(rF2 + RL)  # in series with L
        # with diodes the hand values hold while the winding takes over a positive current
        self.ccm = bool(sr or Ic >= 0)
        self.D = D
        self.Dcl = 1.0 - D - tdz/Ts
        self.Vcl = (Vg - Rpri*n*Io)*D/self.Dcl
        self.Imp = self.Imv + Vg*D*Ts/Lm
        self.Ip = n*(Io + self.dIL/2.0) + self.Imp
        self.Vsw = Vg + self.Vcl
        self.Sn, self.Sf = self.Rs*self.Von/L, self.Rs*self.Voff/L
        self.Sm, self.Sr = (Ri*Vg/Lm, Ri*self.Vcl/Lm) if prim else (0.0, 0.0)
        _droop(self, self.Ip, self.Sn + self.Sm, D*Ts, (1.0 - D)*Ts)
        self.mcDp = (self.Sn + self.Sm + Se - self.Sd)/(self.Sn + self.Sf + self.Sm + self.Sr)
        _qp(self, self.mcDp, Se != 0)
        self.fr = self.Dcl/(2.0*np.pi*np.sqrt(Lm*Ccl))
        self.Kinf = self.Dcl*Lm/(self.Dcl*Lm + L/n**2) if prim else 1.0
        self.Ipk = Io + self.dIL/2.0                     # peak of the inductor current
        self.Rlk = 2.0*self.Vcl**2/(Llk*Fs*self.Ipk**2) if Llk > 0 else np.inf
        gx_, gy_ = Ts*(self.mcDp - 0.5)/L, Ts*(self.mcDp - self.Dcl/2.0)/(n*n*self.Dcl*Lm)
        gy_ = gy_ if prim else 0.0
        self.Rx = 1.0/gx_ if gx_ != 0 else np.inf        # kept as conductances: either
        self.Ry = 1.0/gy_ if gy_ != 0 else np.inf        # may be zero
        self.Kdc = 1.0/((1.0/R + gx_ + gy_)*self.Rs)

    def ramp(self, Qp=1.0):
        """External ramp slope in V/s for which the current loop has this Q_p."""
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf + self.Sm + self.Sr) \
            - self.Sn - self.Sm + self.Sd

    def pocket(self, s):
        """Model of Chapter 19: Gvc, Gvg, Zo. The sum of the reflected inductor current and
        the magnetizing current obeys the one-line law; the clamp branch (Lm in series with
        the clamp capacitor) takes its share of that sum. The leakage inductance moves charge
        into the clamp capacitor at every turn-off: the resistance Rlk across it, the current
        glk per ampere of load into it, and the bias of the magnetizing current."""
        if not self.ccm:
            raise ValueError("at this load the rectifiers do not change over as the hand "
                             "model assumes (light load with diodes): use Exact")
        _oneway(self)
        _blank(self.D*self.Ts - self.td, self.tb)
        _command(self, self.D*self.Ts - self.td + self.tdz)
        _undamped(self)
        s = np.asarray(s, dtype=complex)
        s = np.where(s == 0, 1e-9j, s)           # the clamp capacitor: dc as a limit
        n, L, T, D, De = self.n, self.L, self.Ts, self.D, self.De
        m, Dp = self.mcDp, self.Dcl
        th = (self.td + self.tf)/T
        Z = _Zload(self.R, self.C, self.Rc, s)
        A = _he(s*T) + s*T*m
        inv_Rx = (T/L)*(m - 0.5 + th)
        gx = (T/L)*(De*(m - 1.0 + De/2.0) + th)
        glk = self.Llk*self.Fs*self.Ipk/self.Vcl
        bz = glk*self.Ipk/(2.0*n*self.Vg*Dp)
        Zcl = 1.0/(s*self.Ccl + (s*self.Cd/(1.0 + s*self.Cd*self.Rd) if self.Cd else 0.0)
                   + 1.0/self.Rlk)
        beta = glk + bz*(s*L + self.RLe + Z)     # current into the clamp per ampere of iL
        Zm = s*self.Lm + D*self.Rpri + Dp*self.Rcl + Dp*Dp*Zcl       # the clamp branch
        Y = 1.0/(n*n*Dp*Zm)
        kcl = (T*Dp/self.Lm)*(m - Dp/2.0)        # weight of the clamp voltage in the law
        rho = kcl*Dp*Zcl
        vk = self.Vsd if self.sr else self.VF[1] - self.VF[0]
        kcom = 0.0 if self.rev else self.Llk/(n*self.Vg + vk)        # commutation, s/A
        eps = (self.rF[1] + self.RL + (self.Vsd*kcom/T if self.sr else 0.0))*(inv_Rx - gx) \
            + gx*(self.Ron + self.RL) + (self.Se - self.Sd)*kcom/self.Rs    # (Chapter 18)
        if self.side == "secondary":             # the comparator sees iL alone
            q = A + Z*inv_Rx + eps
            return np.exp(-s*self.td)*Z/(self.Rs*q), Z*n*gx/q, Z*(A + eps)/q
        Vb = s*L + self.RLe + Z - n*Dp*Dp*Zcl*beta                   # drives the clamp branch
        q = A + Z*inv_Rx + eps + kcl*Zcl*beta/n + Y*(A + rho)*Vb
        gg = n*gx + (T/(n*self.Lm))*(D*(m - 1.0 + D/2.0) + th) + kcl*Zcl*bz*De \
            + Y*(A + rho)*n*(De - D*Dp - n*Dp*Dp*Zcl*bz*De)          # from the input voltage
        Vz = 1.0 - n*Dp*Dp*Zcl*bz
        num = A + eps + kcl*Zcl*(beta - bz*Z)/n + Y*(A + rho)*(Vb - Z*Vz)
        den = inv_Rx + kcl*Zcl*bz/n + Y*(A + rho)*Vz
        return np.exp(-s*self.td)*Z/(self.Rs*q), Z*gg/q, Z*num/(num + Z*den)

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        net, tdz = Net(), self.tdz
        guess = {"iL": self.Io, "vC": self.Vo, "vcl": self.Vcl, "im": self.Imv}
        _source(net, src, guess, self.Vg, self.Vo*self.Io)
        net.W("in", "pw", 1.0, name="Wp")                # primary winding, its resistance
        net.R("pw", "sw", max(self.Rw, 1e-9))
        net.Q("sw", "0", "Q1", ron=self.Rpri - self.Rw, vsd=self.Vsd, rsd=self.rsd)
        net.Q("cl", "sw", "Q2", ron=max(self.Rcl, RMIN), vsd=self.Vsd, rsd=self.rsd)
        net.C("cl", "in", self.Ccl, "vcl")
        if self.Cd:
            net.C("cl", "in", self.Cd, "vcd", r=self.Rd)
        net.L("core", "0", self.Lm, "im")
        _rect(net, self.n, self.Llk, self.Rsec, self.VF, self.rF, self.sr, self.Vsd,
              self.rsd)
        _filter(net, "x", self.L, self.C, self.Rc, self.R, self.RL, self.Vo, cpl)
        td, tsr, g0 = self.td, self.tsr, {"Q1": 0, "Q2": 1}
        prog = [[("clk", 0.0, {"Q2": 0}), ("clk", tdz, {"Q1": 1}), ("trip", td, {"Q1": 0}),
                 ("trip", td + tdz, {"Q2": 1})]]         # the main transistor and the clamp
        if self.sr:
            # QW is on while Q1 is off, less the dead time tsr at either end; QF is on from
            # QW's turn-off to the trip
            g0 = dict(g0, QF=0, QW=1)
            prog[0] += [("clk", tdz - tsr, {"QW": 0, "QF": 1}), ("trip", td, {"QF": 0}),
                        ("trip", td + tsr, {"QW": 1})]
        if self.Cd:
            guess["vcd"] = self.Vcl
        sense = [("Q1", 1.0)] if self.side == "primary" else [("Ws", -1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        top = self.Ri*self.Ip if self.side == "primary" else self.Rs*self.Ipk
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vo,
                    Se=self.Se, tb=self.tb, tf=self.tf, tarm=tdz, Dmax=self.Dmax,
                    guess=guess, Vc0=top - self.Vd + self.Se*self.D*self.Ts)
        if self.sr or self.ct:       # a current that a transistor cuts off leaves a trace of
            c.ptol = 1e-8            # rounding in the state: the orbit closes less sharply
        c.valley = self.Io - self.dIL/2
        return c

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the main
        transistor, x0 the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td - self.tdz)/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp) if comp is not None else c


class PushPull:
    """Push-pull converter (Chapter 20) with peak current-mode control of the sum of the two
    transistor currents. Fs is the clock frequency: comparator and ramp restart Fs times per
    second, each transistor switches at Fs/2, and the output filter sees Fs. n = Ns/Np of one
    half of the primary and one half of the secondary; with doubler=True the secondary is one
    winding of n turns per primary turn with two inductors L (current doubler). Rpri: in
    series with a half primary while its transistor is on (Rw of it is the winding's); Llk
    and Rsec: in series with each half of the secondary (or with the one winding). dtd: the
    turn-off of QB comes this much later than that of QA; L2, RL2: the second inductor of a
    doubler, if it differs. The attributes are the operating point by hand: Von, Voff, De
    and dIL of one inductor, the commutation time tc, the duty cycle D (per clock period),
    dIm (swing of the magnetizing current), Ip (peak primary current), Vc, the slopes Sn, Sf
    and Sm, mS = (Sn + Sm + Se)/(Sn + Sf), mm = Sm/(Sn + Sf), mc = mS - mm, Qp (from mc: the
    magnetizing ramp does not damp the current loop), Rx, eps and Kdc. side, ct: where and how
    the current is sensed (Chapter 27). With side="secondary" it is the current of the output
    inductor (center tap only), which says nothing of the magnetizing current: nothing then
    centers the flux, and the exact model shows it."""
    _bridge, Lr, shifted, tdz, Cb = False, 0.0, False, 0.0, None

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Se=0.0, Llk=0.0, Rpri=0.0, Rw=0.0,
                 Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.9,
                 Vsd=2.0, rsd=0.0, doubler=False, dtd=0.0, L2=None, RL2=None, sr=False,
                 tsr=None, tsoff=None, side="primary", ct=None):
        _one(C=C, Rc=Rc)
        _need(Vg=Vg, Vo=Vo, n=n, L=L, C=C, R=R, Fs=Fs, Ri=Ri, Lm=Lm)
        _nonneg(Rc=Rc, Llk=Llk, Rpri=Rpri, Rsec=Rsec, RL=RL, td=td, tb=tb, tf=tf, Rw=Rw, VF=VF,
                rF=rF, Vsd=Vsd, rsd=rsd, Lr=self.Lr, tdz=self.tdz, RL2=RL2 or 0.0)
        _given(L2=L2, Cb=self.Cb, tsr=tsr or None)
        _finite(Se=Se, dtd=dtd, tsoff=tsoff)
        _part(Dmax=Dmax)
        self.Vg, self.Vo, self.n, self.L, self.C, self.Rc, self.R = Vg, Vo, n, L, C, Rc, R
        self.Fs, self.Ri, self.Se, self.Ts, self.Lm, self.Llk = Fs, Ri, Se, 1.0/Fs, Lm, Llk
        self.Rpri, self.Rw, self.Rsec, self.RL, self.VF, self.rF = Rpri, Rw, Rsec, RL, VF, rF
        self.td, self.tb, self.tf, self.Dmax, self.Vsd, self.rsd = td, tb, tf, Dmax, Vsd, rsd
        self.doubler, self.dtd, self.L2, self.RL2, self.sr = doubler, dtd, L2, RL2, sr
        _side(self, side, ct)
        if doubler and side != "primary":
            raise ValueError("a current doubler has two inductor currents, and the comparator "
                             "would have to see them in turn: that is not worked out here")
        self.Rs = Ri*n if side == "primary" else Ri      # volts per ampere of iL
        self.tsr = (self.tdz if self.shifted else 0.0) if tsr is None else tsr
        if sr and self.shifted and self.tsr > self.tdz:
            raise ValueError("tsr must not exceed tdz: the rectifier would turn off late")
        if tsoff is not None and not (sr and self.shifted):
            raise ValueError("tsoff is for a phase-shifted bridge with sr=True")
        if Rw > Rpri:
            raise ValueError("Rw is the winding's part of Rpri and cannot exceed it")
        # the primary's gate goes on this long after the clock
        self.ton = self.tdz if self.shifted else (self.tsr if sr else 0.0)
        # and the gate of the rectifier that has to block goes off this long after it
        self.tsoff, self.toff = tsoff, (self.ton - self.tsr if tsoff is None else tsoff)
        self._hand()

    def _hand(self):
        n, L, T, Lm, Lr, Vg, Vo = self.n, self.L, self.Ts, self.Lm, self.Lr, self.Vg, self.Vo
        Llk, Rpri, Rsec, RL = self.Llk, self.Rpri, self.Rsec, self.RL
        sr, Vsd, tsr, rF = self.sr, self.Vsd, self.tsr, self.rF
        VF = 0.0 if sr else self.VF
        self.Io = Io = Vo/self.R
        Ls = Llk + n*n*Lr                        # in series with L while it is fed
        Vp = n*Vg*Lm/(Lm + Lr)                   # Lr and Lm divide the input voltage
        self.both = True                         # both rectifiers freewheel
        # transistors as rectifiers (Chapter 21): with its gate off one conducts in reverse,
        # which puts kd (Vsd + ...) into the inductor's path; Vdt is the mean of that
        kd = 1.0 if self.doubler else 0.5
        vdt = (lambda i: kd*(Vsd + (self.rsd - rF)*kd*i)) if sr else (lambda i: 0.0)
        self.Vdt, self.rev, self.tc = 0.0, False, 0.0
        for rnd in range(6 if sr else 1):
            Vdt = self.Vdt
            if self.doubler:
                self.N, self.Lc = 2, Llk + n*n*Lr
                self.Ron = n*n*Rpri + Rsec + 2*rF + RL       # for both currents rising alike
                self.Von = (Vp - VF - rF*Io - (n*n*Rpri + Rsec + RL)*Io/2 - Vo)*L/(L + Ls)
                De = 1.0
                for it in range(12):             # the diodes' drop depends on De
                    self.Voff = Vo + VF + RL*Io/2 + rF*Io/(2.0 - De)
                    De = 2*(self.Voff + Vdt)/(self.Von + self.Voff)
                self.Roff = RL + 2*rF/(2.0 - De)
                self.dIL = self.Von*De*T/L
                Iavg, self.TL, self.Dph = Io/2, 2*T, De/2
            else:
                self.N, self.Lc = 1, Llk/2 + n*n*Lr
                self.Ron = n*n*Rpri + Rsec + rF + RL
                self.Von = (Vp - VF - self.Ron*Io - Vo)*L/(L + Ls)
                if self.shifted and not sr:      # does the shorted primary keep its current?
                    Rc, Lp = Rpri + (rF + Rsec)/(2*n*n), Lr + Llk/(2*n*n)
                    self.both = Rc*n*Io > Lp*n*(Vo + VF)/L
                if self.both:
                    self.Roff = (rF + Rsec)/2 + RL
                    self.Voff = (Vo + VF + self.Roff*Io)*L/(L + Llk/2)
                else:                            # one half and the primary carry it
                    self.Roff = rF + Rsec + n*n*Rpri + RL
                    self.Voff = (Vo + VF + self.Roff*Io)*L/(L + Ls)
                De = (self.Voff + Vdt)/(self.Von + self.Voff)
                self.dIL = (self.Voff*(1.0 - De) + Vdt)*T/L
                Iavg, self.TL, self.Dph = Io, T, De
            self.De, self.Iv, self.Ipk = De, Iavg - self.dIL/2, Iavg + self.dIL/2
            # commutation: the rectifiers change over through Lc; the core sees the share
            # phi of the input voltage meanwhile
            self.phi = (self.Lc - n*n*Lr)/self.Lc if self.Lc > 0 else 1.0
            self.kc = 2 if self.shifted else 1
            for it in range(8):
                self.dIm = (Vg - Rpri*n*Iavg)*(De*T + self.phi*self.tc)/(Lm + Lr)
                self.Imv = -self.dIm/2
                if sr:
                    self._sr_tc(Vp, vdt)
                elif not self.shifted:           # from the magnetizing current to the valley
                    self.tc = self.Lc*(self.Iv + self.Imv/n)/(n*Vg)
                else:                            # the primary current reverses
                    Ic = 2*self.Iv if not self.doubler else \
                        Io - self.dIL*(1.0 - De)/(2.0 - De)/2
                    self.tc = self.Lc*Ic/(n*Vg)
                    if self.tc/2 < self.tdz:     # it is at zero before the gate is on
                        self.tc, self.kc = self.tdz + self.tc/2, 1
        self.D = De + self.tc/T
        if self.rev and not self.shifted:        # the on-state begins tsr before the gate
            self.D -= tsr/T
        self.Ip = n*self.Ipk + self.dIm/2
        prim = self.side == "primary"
        self.Sn, self.Sf = self.Rs*self.Von/L, self.Rs*self.Voff/L
        self.Sm = self.Ri*Vg/(Lm + Lr) if prim else 0.0
        _droop(self, self.Ip, self.Sn + self.Sm, self.D*T, (1.0 - self.D)*T)
        self.mS = (self.Sn + self.Sm + self.Se - self.Sd)/(self.Sn + self.Sf)
        self.mm = self.Sm/(self.Sn + self.Sf)
        self.mc = self.mS - self.mm
        _qp(self, self.mc, self.Se != 0, "m_S - m_m")
        # with diodes the hand values hold while the rectifiers change over as assumed
        self.ccm = bool(sr or (self.Iv > 0 and self.tc >= 0))
        th = self.td/self.TL
        self.inv_Rx = (self.TL/L)*(self.mS - self.mm/2 - 0.5 + th)       # of one inductor
        self.gx = (self.TL/L)*(self.Dph*(self.mS - self.mm/2 - 1.0 + self.Dph/2) + th)
        vk = kd*Vsd if sr else 0.0               # drives the commutation along with n Vg
        kcom = (self.Se - self.Sd + self.phi*self.Sm/2)*self.kc*self.Lc/(self.Rs*(n*Vg + vk))
        Rdt = vk*self.kc*self.Lc/((n*Vg + vk)*self.TL)       # what Vdt adds per ampere
        self.eps = (self.Roff + Rdt)*(self.inv_Rx - self.gx) + self.gx*self.Ron + kcom \
            - (Rpri*De*T/(2*Lm) if prim else 0.0)
        self.gxc = kcom*self.Iv/Vg               # the commutation time falls as vg rises
        self.Rx = 1.0/(self.N*self.inv_Rx)
        self.Kdc = self.N/(self.Rs*((1.0 + self.eps)/self.R + self.N*self.inv_Rx))
        ttrip = self.D*T - self.td + (0.0 if self.shifted else self.ton)  # from the clock
        self.ttrip = ttrip                       # the comparator sees the current as it is
        self.Vc = (self.Ri*self.Ip if prim else self.Rs*self.Ipk) - self.Vd \
            - (self.Sn + self.Sm)*(self.td + self.tf) + self.Se*ttrip
        self.Vsw = Vg if self._bridge else 2*Vg  # a transistor that is off sees this
        self.Vrr = n*Vg*(1 if self.doubler else 2)           # and a rectifier that is off

    def _sr_tc(self, Vp, vdt):
        """Commutation and reverse conduction with transistors as rectifiers. The transistor
        that has to block turns off at toff = ton - tsr after the clock (or at tsoff). If its
        current is negative then (rev), the winding takes it over at once and the on-state
        begins there. Else it conducts in reverse until the commutation is over, and again
        for tsr after the turn-off (not in a phase-shifted bridge, whose shorted primary
        holds the current in the other transistor)."""
        n, T, TL, Vsd, tsr, Lc = self.n, self.Ts, self.TL, self.Vsd, self.tsr, self.Lc
        kd = 1.0 if self.doubler else 0.5
        vk, Iv, Ipk = kd*Vsd, self.Iv, self.Ipk
        if not self.shifted:
            kq = 2 if self._bridge else 1        # transistors in the primary's path
            Ic = Iv + self.Imv/n                 # what the winding still has to take over
            self.rev = Ic < 0
            if self.rev:                         # the leakage gives back what it would take
                self.tc, self.kc = 0.0, 0
                self.Vdt = (vdt(Ipk) - n*kq*Vsd)*tsr/TL + Lc*Ic/TL
            else:
                self.tc, self.kc = Lc*Ic/(Vp + vk), 1
                self.Vdt = (vdt(Iv)*tsr + vdt(Iv/2)*self.tc + vdt(Ipk)*tsr)/TL
            return
        # phase-shifted: the shorted primary keeps its current, less what resistance takes
        Lp = self.Lr + kd*self.Llk/(n*n)
        Rs = (self.Rsec + self.rF)/2 if not self.doubler else self.Rsec + 2*self.rF
        dec = np.exp(-(1.0 - self.De - self.tc/T)*T*(self.Rpri + Rs/(n*n))/Lp)
        Im = -self.Imv/n                         # magnetizing current, secondary side
        I0 = Ipk*dec - Im*(1.0 - dec)            # the winding's current at the clock
        t0, tz = self.toff, self.tdz             # the rectifier's gate goes off; QA's goes on
        # what turns the current around: Vp, n Vsd more while QA conducts in reverse (up to
        # tz), and the rectifier's own drop vk once its gate is off. In the design's timing,
        # toff = tdz - tsr, vk is counted from the clock (Eq. 21.4); a later turn-off moves
        # it by as much as it moves the gate
        tv = max(t0 - (self.ton - self.tsr), 0.0)
        ib = kd*(I0 + Iv - ((Vp + n*Vsd)*min(t0, tz) + Vp*max(t0 - tz, 0.0))/Lc)
        self.rev = ib < 0                        # the rectifier's current at t0 is negative
        if self.rev:                             # the on-state begins at t0
            self.tc, self.kc = t0, 0
            self.Vdt = -n*Vsd*max(tz - t0, 0.0)/TL + Lc*(ib/kd)/TL
            return

        def go(dI, t=0.0):                       # the instant at which the winding current
            need = Lc*dI                         # has changed by dI, counted on from t
            for end in (min(tz, tv), max(tz, tv), np.inf):
                if end > t:
                    v = (Vp + (vk if t >= tv else 0.0)) + (n*Vsd if t < tz else 0.0)
                    if need <= v*(end - t):
                        return t + need/v
                    need, t = need - v*(end - t), end

        if Iv > Im and go(I0 + Im) < tz:         # the primary current waits at zero for QA
            self.tc, self.kc = go(Iv - Im, tz), 1
        else:
            self.tc, self.kc = go(I0 + Iv), 1.0 + dec
        self.Vdt = (vdt(Iv/2)*max(self.tc - t0, 0.0) - n*Vsd*max(tz - self.tc, 0.0))/TL

    def ramp(self, Qp=1.0):
        """External ramp slope in V/s for which the current loop peaks as that of a buck
        converter with this Q_p does. The magnetizing ramp is not counted: it adds to the
        ramp in one clock period what it takes away in the next."""
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf) - self.Sn + self.Sd

    def bias(self, dtd=None):
        """Mean magnetizing current, A, that the control sets up if QB turns off dtd later
        than QA (default: the dtd of this converter)."""
        if self.side != "primary":
            raise ValueError("with the current sensed on the secondary side the control sets "
                             "no bias: nothing centers the flux")
        dtd = self.dtd if dtd is None else dtd
        return -(self.Sn + self.Sm + self.Se - self.Sd)*dtd/(2.0*self.Ri)

    def pocket(self, s):
        """Hand model of Chapter 20: Gvc, Gvg, Zo. The one-line law with the flux term:
        iL [He + s T (mS - mm/(1 + e^(sTs)))] = e^(-s td) vc/(n Ri) - vo/Rx + gx vg, He and T
        those of one inductor (T = Ts, with a doubler 2 Ts), losses as eps."""
        if not self.ccm:
            raise ValueError("at this load the rectifiers do not change over as the hand "
                             "model assumes (light load with diodes): use Exact")
        _oneway(self)
        _blank(self.ttrip - self.ton, self.tb)
        _command(self, self.ttrip)
        _undamped(self)
        if self.Cb:
            _warn("the hand model leaves out the series capacitor Cb, and with it a slow state "
                  "that peak current-mode control can make unstable (Section 20.7). Look at "
                  "multipliers() of the exact model")
        if self.side != "primary":
            _warn("the current is sensed on the secondary side: the hand model is that of the "
                  "output voltage, and nothing centers the flux of the transformer "
                  "(Chapter 27). Look at multipliers() of the exact model")
        s = np.asarray(s, dtype=complex)
        n, T, TL, N = self.n, self.Ts, self.TL, self.N
        Z = _Zload(self.R, self.C, self.Rc, s)
        A = _he(s*TL) + s*TL*(self.mS - self.mm/(1.0 + np.exp(s*T)))
        # the magnetizing current at the trip: its swing follows the whole on-time, and the
        # comparator sees it td before the end
        gg = n*self.gx + self.gxc
        if self.side == "primary":
            gg = gg - (self.De*T/(1.0 + np.exp(-s*T)) - self.td)/(n*self.Lm)
        q = A + self.eps + N*Z*self.inv_Rx
        return np.exp(-s*self.td)*N*Z/(self.Rs*q), N*Z*gg/q, Z*(A + self.eps)/q

    def _winding(self):
        """The winding's part of Rpri. The diodes of a netlist without any resistance there do
        not settle: where Rw is left out, a quarter of Rpri is taken."""
        return self.Rw if self.Rw > 0 or self.shifted else 0.25*self.Rpri

    def _primary(self, net):
        """Two halves of one turn each from the input, QA and QB from their ends to ground."""
        net.W("in", "pa", 1.0, name="WpA")
        net.W("pb", "in", 1.0, name="WpB")
        Rw = self._winding()
        for h in "ab":
            net.R("p" + h, h, max(Rw, 1e-9))
            net.Q(h, "0", "Q" + h.upper(), ron=self.Rpri - Rw, vsd=self.Vsd, rsd=self.rsd)
        td, t0 = self.td, self.ton
        prog = [[("clk", t0, {"QA": 1}), ("trip", td, {"QA": 0})],
                [("clk", t0, {"QB": 1}), ("trip", td + self.dtd, {"QB": 0})]]
        return prog, {"QA": 0, "QB": 0}, [("QA", 1.0), ("QB", 1.0)], {}

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        net, n, Llk, flt = Net(), self.n, self.Llk, {}
        _source(net, src, flt, self.Vg, self.Vo**2/self.R)
        prog, g0, sense, guess = self._primary(net)
        guess.update(flt)
        net.L("core", "0", self.Lm, "im")
        Iv, dI = self.Iv, self.dIL
        guess.update(vC=self.Vo, im=self.Imv)
        if self.doubler:                         # one winding; from each end a rectifier
            net.W("sx", "x2", n, name="Ws")      # to ground and an inductor to the output
            if Llk > 0:
                net.L("sx", "x1", Llk, "i1", r=self.Rsec)
                guess["i1"] = -(Iv + dI/(2.0 - self.De)) if self.shifted else 0.0
            else:
                net.R("sx", "x1", max(self.Rsec, 1e-9))
            for k in "12":
                if self.sr:
                    net.Q("x" + k, "0", "QS" + k, ron=self.rF, vsd=self.Vsd, rsd=self.rsd)
                else:
                    net.D("0", "x" + k, "D" + k, vf=self.VF, rf=self.rF)
            _filter(net, "x1", self.L, self.C, self.Rc, self.R, self.RL, self.Vo, cpl, "iL1")
            net.L("x2", "out", self.L if self.L2 is None else self.L2, "iL2",
                  r=self.RL if self.RL2 is None else self.RL2)
            guess.update(iL1=Iv, iL2=Iv + dI/(2.0 - self.De))
        else:                                    # two halves, center tap grounded
            net.W("sa", "0", n, name="WsA")
            net.W("0", "sb", n, name="WsB")
            for h, sg in (("A", -1.0), ("B", 1.0)):
                a, m = "s" + h.lower(), "m" + h.lower()
                if Llk > 0:              # at the clock B carries the freewheeling current, or
                    net.L(a, m, Llk, "i" + h, r=self.Rsec)           # the two share it
                    guess["i" + h] = (Iv + sg*self.Imv/n)/2 if self.both else \
                        (0.0 if h == "A" else Iv)
                else:
                    net.R(a, m, max(self.Rsec, 1e-9))
                if self.sr:
                    net.Q("x", m, "QS" + h, ron=self.rF, vsd=self.Vsd, rsd=self.rsd)
                else:
                    net.D(m, "x", "D" + h, vf=self.VF, rf=self.rF)
            _filter(net, "x", self.L, self.C, self.Rc, self.R, self.RL, self.Vo, cpl)
            guess["iL"] = Iv
        if self.sr:                              # a rectifier transistor is on except while
            # it has to block: off tsr before the primary is switched on in that clock period
            # (while QA conducts: QS1 of a doubler, QSB behind a center tap), on again tsr
            # after the turn-off
            for ph, q in enumerate(("QS1", "QS2") if self.doubler else ("QSB", "QSA")):
                td = self.td + (self.dtd if ph else 0.0)
                prog[ph] += [("clk", self.toff, {q: 0}), ("trip", td + self.tsr, {q: 1})]
                g0[q] = 1
        if self.side != "primary":
            sense = [("iL", 1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vo, Se=self.Se,
                    tb=self.tb, tf=self.tf, tarm=self.ton, Dmax=self.Dmax, guess=guess,
                    Vc0=self.Vc)
        if self._bridge:                         # the ties that hold a floating leg make the
            c.tol, c.ptol = 1e-8, 1e-9           # equations stiff: rounding is larger
        if self.sr or self.ct:
            c.ptol = max(c.ptol, 1e-8)
        return c

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle per clock period
        (clock to turn-off), x0 the states at the clock that turns QA on."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td - (0.0 if self.shifted else self.ton))/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp) if comp is not None else c


class FullBridge(PushPull):
    """Full bridge (Chapter 20): QA (high) and QB (low) form one leg, QC and QD the other, the
    primary of one turn lies between them, the current is sensed in the common return of QB
    and QD. Arguments as for PushPull, with Rpri the resistance in series with the primary
    while a diagonal is on (two transistors, winding, sense resistor), and
      Lr       inductance in series with the primary
      shifted  False: the diagonal QA, QD is on from the clock to the trip, then all four are
               off; QC, QB in the next clock period. True (phase-shifted): the leg QA, QB
               changes over at the clock, the leg QC, QD at the trip, each after the dead
               time tdz; from trip to clock the primary is shorted
      Cb       a capacitor in series with the primary. With peak current-mode control it
               makes the converter unstable: see multipliers()"""
    _bridge, _Rfloat = True, 2e4

    def __init__(self, *args, Lr=0.0, shifted=False, tdz=0.0, Cb=None, **kw):
        self.Lr, self.shifted, self.tdz, self.Cb = Lr, shifted, tdz, Cb
        super().__init__(*args, **kw)

    def _primary(self, net):
        Rw = self._winding()
        ron, kw = 0.5*(self.Rpri - Rw), dict(vsd=self.Vsd, rsd=self.rsd)
        net.Q("in", "p1", "QA", ron=ron, **kw)
        net.Q("p1", "0", "QB", ron=ron, **kw)
        net.Q("in", "p2", "QC", ron=ron, **kw)
        net.Q("p2", "0", "QD", ron=ron, **kw)
        for node in ("p1", "p2"):                # with both transistors of a leg off it would
            net.R(node, "in", self._Rfloat)      # float: weak ties hold it at Vg/2, as the
            net.R(node, "0", self._Rfloat)       # capacitances of the transistors do
        guess = {}
        if self.Lr > 0:
            net.L("p1", "pl", self.Lr, "ip", r=max(Rw, 1e-9))
            guess["ip"] = (-self.n*self.Iv + self.Imv) if self.shifted else 0.0
        else:
            net.R("p1", "pl", max(Rw, 1e-9))
        if self.Cb:
            net.C("pl", "pw", self.Cb, "vcb")
            guess["vcb"] = 0.0
        net.W("pw" if self.Cb else "pl", "p2", 1.0, name="Wp")
        td, tz, d = self.td, self.tdz, self.dtd
        if self.shifted:
            prog = [[("clk", 0.0, {"QB": 0}), ("clk", tz, {"QA": 1}), ("trip", td, {"QD": 0}),
                     ("trip", td + tz, {"QC": 1})],
                    [("clk", 0.0, {"QA": 0}), ("clk", tz, {"QB": 1}),
                     ("trip", td + d, {"QC": 0}), ("trip", td + d + tz, {"QD": 1})]]
            g0 = {"QA": 0, "QB": 1, "QC": 0, "QD": 1}
        else:
            t0 = self.ton
            prog = [[("clk", t0, {"QA": 1, "QD": 1}), ("trip", td, {"QA": 0, "QD": 0})],
                    [("clk", t0, {"QC": 1, "QB": 1}), ("trip", td + d, {"QC": 0, "QB": 0})]]
            g0 = {"QA": 0, "QB": 0, "QC": 0, "QD": 0}
        return prog, g0, [("QB", 1.0), ("QD", 1.0)], guess


def losses(c, npts=80):
    """Mean power in every transistor and diode of a solved Circuit over its cycle, in W:
    {name: (in its channel, while it conducts with its gate off or as a diode)}, and the
    power that the model takes away at once where a gate leaves an inductance without a
    path or switches it into a current: the leakage inductance at light load, a rectifier
    that is turned off late (Chapter 21). Conduction only: the model has no capacitances.
    Take c = f.exact()."""
    n0 = c.np_
    trapz = getattr(np, "trapezoid", None) or np.trapz
    energy = lambda x: sum(0.5*e[3]*x[e[5]]**2 for e in c.net.el if e[0] in "LC")
    x = np.append(c.orbit["x"], 0.0)
    out = {name: [0.0, 0.0] for name in c.names}
    cut = 0.0
    for sg in c.orbit["log"]:
        if sg["dur"] > 0:
            tt = np.linspace(0.0, sg["dur"], npts)
            E = expm(c.sys(sg["key"], None).M*(tt[1] - tt[0]))
            y, Y = np.concatenate([x, c.u]), []
            for tk in tt:
                Y.append(y.copy())
                y = E @ y
            Y = np.array(Y)
            for d, s in zip(c.net.dev, sg["key"]):
                if s:
                    rx, ru = c.net.irow(sg["key"], d["name"])
                    i = Y[:, :n0] @ rx + ru @ c.u
                    if s == 2:                           # the channel is on
                        out[d["name"]][0] += trapz(d["ron"]*i*i, tt)
                    else:                                # a diode, or a transistor in reverse
                        out[d["name"]][1] += trapz((d["vf"] + d["r"]*abs(i))*abs(i), tt)
        if sg["ev"][0] in ("gate", "auto"):              # the state may jump at such an event
            cut += energy(sg["xm"][:n0]) - energy(sg["ev"][3][:n0])
            x = sg["ev"][3].copy()
        else:
            x = sg["xm"].copy()
    return {name: (p[0]/c.T, p[1]/c.T) for name, p in out.items()}, cut/c.T


def crossover(e, fmin=10.0, npts=600, every=False):
    """Crossover frequency in Hz of the loop gain Tv of an exact model whose voltage loop is
    closed, and the phase margin there in degrees: (fx, pm). The first downward crossing
    of 0 dB below half the switching frequency counts; (nan, nan) if there is none. The
    phase is followed from fmin upward (where it is taken between -360 and 0 degrees: near
    -90 with an integrator, near -270 if the load makes the plant unstable, Chapter 25), so
    a loop whose phase has passed -180 degrees gets a negative margin. A positive margin
    does not prove stability: see gain_margin() and multipliers().
    every=True: all crossings of 0 dB up to there, as a list of (Hz, margin in degrees,
    "down" or "up")."""
    Ts = getattr(e, "Ts", None) or e.T
    f = np.logspace(np.log10(fmin), np.log10(0.499/Ts), npts)
    tv = lambda x: e.Tv(np.array([2j*np.pi*x]))[0]
    lg = lambda lf: np.log(abs(tv(np.exp(lf))))
    T = e.Tv(2j*np.pi*f)
    mag, ph = abs(T), np.degrees(np.unwrap(np.angle(T)))
    ph -= 360.0*np.ceil(ph[0]/360.0)                     # starts between -360 and 0 degrees
    out = []
    for i in np.nonzero((mag[:-1] >= 1.0) != (mag[1:] >= 1.0))[0]:
        fx = np.exp(brentq(lg, np.log(f[i]), np.log(f[i + 1]), xtol=1e-12))
        near = np.interp(np.log(fx), np.log(f[i:i + 2]), ph[i:i + 2])
        px = np.degrees(np.angle(tv(fx)))
        px += 360.0*np.round((near - px)/360.0)          # on the branch that was followed
        out.append((fx, 180.0 + px, "down" if mag[i] >= 1.0 else "up"))
    if every:
        return out
    down = [c for c in out if c[2] == "down"]
    return down[0][:2] if down else (np.nan, np.nan)


class Boost:
    """Boost converter with peak current-mode control (Chapter 22), in continuous conduction.
    The inductor lies in the input, and the output is fed only while the switch is off. Ri:
    volts per ampere of switch current. RL: resistance of the inductor, Ron: of the switch;
    VF, rF: drop and resistance of the diode. The attributes are the operating point by hand:
    D, IL (mean inductor current), dIL, Ipk, Iv, Von and Voff (inductor voltage with the
    switch on and off, drops included), Vc, the slopes Sn and Sf, mcDp = (Sn + Se)/(Sn + Sf),
    Qp, and the constants of the model: gon and Roff of the one-line law in von and voff, Re
    (resistance in the inductor's path), eps (what the resistances add to the law), Gp (the
    stage as a load on its own output), wrz (the right-half-plane zero, rad/s), Kdc; Iocrit is
    the load current below which the inductor current reaches zero, ccm says whether the
    load is above it. wp is the pole of the output capacitor with all that loads it, wz the
    zero of its resistance (rad/s), and geq the conductance with which a change of the input
    voltage acts on the output as a change of the load current would (Section 22.7)."""

    cg = 1.0                                     # voff = vo - cg vg + drops

    def __init__(self, Vg, Vo, L, C, Rc, R, Fs, Ri, Se=0.0, RL=0.0, Ron=0.0, VF=0.0, rF=0.0,
                 td=0.0, tb=0.0, tf=0.0, Dmax=0.9):
        _one(C=C, Rc=Rc)
        _need(Vg=Vg, Vo=Vo, L=L, C=C, R=R, Fs=Fs, Ri=Ri)
        _nonneg(Rc=Rc, RL=RL, Ron=Ron, VF=VF, rF=rF, td=td, tb=tb, tf=tf)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        self.Vg, self.Vo, self.L, self.C, self.Rc, self.R = Vg, Vo, L, C, Rc, R
        self.Fs, self.Ts, self.Ri, self.Se = Fs, 1.0/Fs, Ri, Se
        self.RL, self.Ron, self.VF, self.rF = RL, Ron, VF, rF
        self.td, self.tb, self.tf, self.Dmax = td, tb, tf, Dmax
        self.Io = Vo/R
        self._hand()

    def _volts(self, D):                         # inductor voltages for a duty cycle D
        IL = self.Io/(1.0 - D)
        Von = self.Vg - (self.RL + self.Ron)*IL
        Voff = self.Vo + self.Rc*D*IL + self.VF + (self.rF + self.RL)*IL - self.cg*self.Vg
        return IL, Von, Voff

    def _hand(self):
        Ts, L, Ri, Se, td = self.Ts, self.L, self.Ri, self.Se, self.td
        def bal(D):                              # volt-seconds of the inductor over a period
            IL, Von, Voff = self._volts(D)
            return D*Von - (1.0 - D)*Voff
        ds = np.linspace(1e-4, 0.995, 400)
        b = np.array([bal(d) for d in ds])
        up = np.nonzero((b[:-1] < 0) & (b[1:] >= 0))[0]
        if len(up) == 0:
            raise ValueError("no operating point: the losses are too high for this output")
        self.D = D = brentq(bal, ds[up[0]], ds[up[0] + 1], xtol=1e-14)
        self.Dp = Dp = 1.0 - D
        self.IL, self.Von, self.Voff = IL, Von, Voff = self._volts(D)
        self.Vap = Vap = Von + Voff
        self.dIL = Von*D*Ts/L
        self.Ipk, self.Iv = IL + self.dIL/2.0, IL - self.dIL/2.0
        self.ccm = self.Iv > 0
        self.Sn, self.Sf = Ri*Von/L, Ri*Voff/L
        self.Vc = Ri*self.Ipk - self.Sn*(td + self.tf) + Se*(D*Ts - td)
        self.mcDp = (self.Sn + Se)/(self.Sn + self.Sf)
        self.mc = 1.0 + Se/self.Sn
        _qp(self, self.mcDp, Se != 0)
        self.gon = (D*Ts/L)*(self.mcDp - 1.0 + D/2.0) + (td + self.tf)/L
        self.Roff = L/(Dp*Ts*(self.mcDp - Dp/2.0))
        ron, roff = self.RL + self.Ron, self.rF + self.RL + self.Rc*D
        self.Re = D*ron + Dp*roff
        self.eps = self.gon*ron + roff/self.Roff
        self.Gp = Dp*IL/Vap
        self.Do = Dp - self.Re*IL/Vap
        self.wrz = self.Do*Vap/(L*IL)
        self.ag = D + self.cg*Dp                 # what vg adds to the volt-seconds
        self.gg = self.gon + self.cg/self.Roff   # and to the law
        gl = 1.0/self.R + self.Gp + self.Do/(self.Roff*(1.0 + self.eps))
        self.Kdc = self.Do/(Ri*(1.0 + self.eps)*gl)
        self.wp = gl/self.C                      # the capacitor against load, stage and law
        self.wz = 1.0/(self.Rc*self.C) if self.Rc > 0 else np.inf
        self.geq = self.ag*IL/Vap + self.Do*self.gg/(1.0 + self.eps)
        self.Iocrit = Dp*self.dIL/2.0

    def ramp(self, Qp=1.0):
        """External ramp (V/s) for a given Qp at this operating point."""
        return (0.5 + 1.0/(np.pi*Qp))*(self.Sn + self.Sf) - self.Sn

    def pocket(self, s):
        """Hand model: the one-line law in von and voff, and the output current
        D' iL - IL d with its right-half-plane zero. Returns Gvc, Gvg, Zo."""
        if not self.ccm:
            raise ValueError("below %.2f A the inductor current reaches zero: the hand model "
                             "is for continuous conduction, use Exact" % self.Iocrit)
        _blank(self.D*self.Ts - self.td, self.tb)
        _command(self, self.D*self.Ts - self.td)
        _undamped(self)
        s = np.asarray(s, dtype=complex)
        Z = _Zload(self.R, self.C, self.Rc, s)
        q = _he(s*self.Ts) + s*self.Ts*self.mcDp + self.eps
        N = self.Do*(1.0 - s/self.wrz)            # inductor current to output current
        den = q*(1.0 + Z*self.Gp) + Z*N/self.Roff
        return (np.exp(-s*self.td)*Z*N/(self.Ri*den),
                Z*(N*self.gg + q*self.ag*self.IL/self.Vap)/den, Z*q/den)

    def _net(self, src, guess, cpl):
        net = Net()
        _source(net, src, guess, self.Vg, self.Vo*self.Io)
        net.L("in", "sw", self.L, "iL", r=self.RL)
        net.Q("sw", "0", "Q1", ron=self.Ron)
        net.D("sw", "out", "D1", vf=self.VF, rf=self.rF)
        net.C("out", "0", self.C, "vC", r=self.Rc)
        _load(net, self.R, self.Vo, cpl)
        return net

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        prog = [[("clk", 0.0, {"Q1": 1}), ("trip", self.td, {"Q1": 0})]]
        guess = {"iL": max(self.Iv, 0.0), "vC": self.Vo}
        return Circuit(self._net(src, guess, cpl), prog, {"Q1": 0}, self.Ts, self.Ri,
                       [("Q1", 1.0)], self.Vg, self.Vo, Se=self.Se, tb=self.tb, tf=self.tf,
                       Dmax=self.Dmax, guess=guess, Vc0=self.Vc)

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the switch, x0
        the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td)/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp) if comp is not None else c


class BuckBoost(Boost):
    """Inverting buck-boost converter with peak current-mode control (Chapter 23), in
    continuous conduction. Vo is the magnitude of the output voltage, which is negative
    against the input's return; IL is the sum of the input current and the load current.
    Parameters and attributes as for Boost, with Vap = Von + Voff near Vg + Vo."""

    cg = 0.0

    def _net(self, src, guess, cpl):                  # node "out" is the common rail, node "0"
        net = Net()                              # the negative output: v(out) = |vo|
        _source(net, src, guess, self.Vg, self.Vo*self.Io, ret="out")
        net.Q("in", "sw", "Q1", ron=self.Ron)
        net.L("sw", "out", self.L, "iL", r=self.RL)
        net.D("0", "sw", "D1", vf=self.VF, rf=self.rF)
        net.C("out", "0", self.C, "vC", r=self.Rc)
        _load(net, self.R, self.Vo, cpl)
        return net


class Flyback:
    """Flyback converter with peak current-mode control (Chapter 24), in continuous or in
    discontinuous conduction. n = Ns/Np. Lm, Llk: magnetizing and leakage inductance, both
    seen from the primary. Ri: volts per ampere of primary current. Rpri: resistance in
    series with the primary (switch, winding, sense resistor), Rsec: of the secondary
    winding; VF, rF: drop and resistance of the rectifier. Rcl, Ccl: resistor and capacitor
    of the clamp between the switch node and the input (needed if Llk > 0).
    The attributes are the operating point by hand. ccm says which mode it is, Iocrit is
    the load current at which the mode changes. Primary side: Ipk and Iv (peak and valley
    of the magnetizing current), D and ton (duty cycle of the switch, on-time), Vc, the
    slopes Sn and Sf of the sensed current, mc = 1 + Se/Sn, Vcl (clamp voltage above the
    input), Pcl (power in the clamp resistor), fcl (the corner below which the clamp
    voltage follows the peak current), tc and tc2 (commutation after turn-off and after
    turn-on). Seen from the secondary, as the converter of Chapter 23 with n Vg, n Ri and
    L = n^2 Lm: IL (the magnetizing current while it flows, as the secondary would carry
    it: its mean), Von, Voff, Vap, Vor = Voff/n; Ds is the part of the period in which the
    rectifier conducts. In both modes Kdc, wp, wz, Gp and geq (one volt more at the input
    acts on the output as geq amperes less load would). Continuous conduction: De (part of
    the period in which the magnetizing current rises), mcDp, Qp, gon, Roff, Re, eps, wrz,
    Do (clamp voltage held, as it is above fcl) and Do0 (at dc). Discontinuous conduction:
    kpk (output current per ampere of peak current), gpk (peak current per volt of input),
    tlag (delay of a packet at low frequency); wrz is infinite, Qp zero.
    ct: a CurrentTransformer (Chapter 27). n2: turns ratio of a second, isolated output with
    C2, Rc2 and the load R2, Rsec2, VF2, rF2 as for the first; Llk1 and Llk2 are then the
    leakage inductances of the two outputs, each seen from its own winding. Vo is the first
    output, which is regulated. The hand model takes both for one output at Vo: R and C are
    then those of that one, V2 is the second output voltage as the turns give it, and the
    exact model has the voltage that the leakage inductances leave of it."""

    def __init__(self, Vg, Vo, n, Lm, C, Rc, R, Fs, Ri, Se=0.0, Llk=0.0, Rpri=0.0, Rsec=0.0,
                 VF=0.0, rF=0.0, Rcl=None, Ccl=None, td=0.0, tb=0.0, tf=0.0, Dmax=0.9,
                 kind="clamp", ct=None, n2=None, C2=None, Rc2=0.0, R2=None, Llk1=0.0, Llk2=0.0,
                 Rsec2=0.0, VF2=0.0, rF2=0.0):
        _one(C=C, Rc=Rc)
        _need(Vg=Vg, Vo=Vo, n=n, Lm=Lm, C=C, R=R, Fs=Fs, Ri=Ri)
        _nonneg(Rc=Rc, Llk=Llk, Rpri=Rpri, Rsec=Rsec, VF=VF, rF=rF, td=td, tb=tb, tf=tf)
        _given(Rcl=Rcl, Ccl=Ccl)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        if kind not in ("clamp", "two"):
            raise ValueError('kind is "clamp" (one switch with its clamp) or "two" (two '
                             'switches), not %r' % (kind,))
        self.kind = kind
        _side(self, "primary", ct)
        self.first, self.second = (C, Rc, R), None
        if n2 is not None:
            _need(n2=n2, C2=C2, R2=R2)
            _nonneg(Rc2=Rc2, Llk1=Llk1, Llk2=Llk2, Rsec2=Rsec2, VF2=VF2, rF2=rF2)
            _one(C2=C2, Rc2=Rc2)
            k = n2/n                             # both outputs as one, at the voltage Vo
            R, C, Rc = 1.0/(1.0/R + k*k/R2), C + k*k*C2, (C*C*Rc + k**2*C2*C2*Rc2)/(C + k*k*C2)**2
            self.second = (n2, C2, Rc2, R2, Llk1, Llk2, Rsec2, VF2, rF2)
            self.V2 = k*(Vo + VF) - VF2
        elif C2 is not None or R2 is not None or Llk1 or Llk2:
            raise ValueError("a second output needs its turns ratio n2, C2 and R2")
        self.Vg, self.Vo, self.n, self.Lm, self.C, self.Rc, self.R = Vg, Vo, n, Lm, C, Rc, R
        self.Fs, self.Ts, self.Ri, self.Se, self.Llk = Fs, 1.0/Fs, Ri, Se, Llk
        self.Rpri, self.Rsec, self.VF, self.rF = Rpri, Rsec, VF, rF
        self.Rcl, self.Ccl = Rcl, Ccl
        self.td, self.tb, self.tf, self.Dmax = td, tb, tf, Dmax
        if Llk > 0 and kind == "clamp" and not (Rcl and Ccl):
            raise ValueError("with a leakage inductance the converter needs its clamp: "
                             "give Rcl and Ccl")
        self.Io, self.L = Vo/R, n*n*Lm
        self._hand()

    # ---------------------------------------------------------------- operating point
    def _clamp(self, Ipk, Vor):
        """Clamp voltage above the input and commutation time after turn-off: the resistor
        takes away the charge that the leakage inductance delivers, Vcl/Rcl = Ipk tc/(2 Ts)."""
        if self.kind == "two":                         # the diodes hold the winding at -Vg
            room = max(self.Vg - Vor, 1e-3*self.Vg)    # (Vor < Vg is tested in _hand)
            return self.Vg, self.Llk*Ipk/room
        if self.Llk <= 0:
            return np.inf, 0.0
        x = 2.0*self.Llk*Ipk*Ipk*self.Fs*self.Rcl
        Vcl = 0.5*(Vor + np.sqrt(Vor*Vor + x))
        if x < 1e-9*Vor*Vor:                           # hardly any energy in Llk:
            return Vcl, 2.0*Vor/(Ipk*self.Fs*self.Rcl) if Ipk > 0 else 0.0   # Vcl near Vor
        return Vcl, self.Llk*Ipk/(Vcl - Vor)

    def _ccm(self, Io):
        """Continuous conduction by hand for a load current Io (a dict)."""
        n, Lm, Llk, Ts, Vg = self.n, self.Lm, self.Llk, self.Ts, self.Vg
        Im, tc, tc2, Ipk, Iv = n*Io/(1.0 - self.Vo/(self.Vo + n*Vg)), 0.0, 0.0, 0.0, 0.0
        for it in range(60):
            Is = Im/n
            Vor = (self.Vo + self.VF + (self.rF + self.Rsec)*Is + self.Rc*(Is - Io))/n
            Vonp = (Vg - self.Rpri*Im)*Lm/(Lm + Llk)   # across Lm while it is charged
            De = Vor/(Vonp + Vor)
            dIm = Vor*(1.0 - De)*Ts/Lm
            Ipk, Iv = Im + dIm/2.0, Im - dIm/2.0
            Vcl, tc = self._clamp(Ipk, Vor)
            tc2 = Llk*max(Iv, 0.0)/(Vg + Vor)
            over = None
            if self.kind == "two":
                # The charge that two switches send back grows with the square of the peak
                # current: there is a largest load, at which the leakage inductance takes
                # the whole off-time to hand its current over. Beyond it this search
                # would not end.
                over = "Vor" if Vor >= Vg else "tc" if tc + tc2 >= (1.0 - De)*Ts else None
            if over:
                return dict(Im=Im, De=De, Ipk=Ipk, Iv=np.inf, Vor=Vor, Vonp=Vonp, Vcl=Vcl,
                            tc=tc, tc2=tc2, D=De + tc2/Ts, Ds=1.0 - De, over=over)
            new = (n*Io + 0.5*(Ipk*tc + Iv*tc2)/Ts)/(1.0 - De)
            if abs(new - Im) < 1e-13*abs(Im):
                break
            Im = new
        return dict(Im=Im, De=De, Ipk=Ipk, Iv=Iv, Vor=Vor, Vonp=Vonp, Vcl=Vcl, tc=tc, tc2=tc2,
                    D=De + tc2/Ts, Ds=1.0 - De, over=None)

    def _dcm(self, Io):
        """Discontinuous conduction by hand for a load current Io (a dict)."""
        n, Lm, Llk, Ts, Vg = self.n, self.Lm, self.Llk, self.Ts, self.Vg
        Lp = Lm + Llk

        def out(Ipk):
            Is = Ipk/(2.0*n)                           # mean of the secondary triangle
            Vor = (self.Vo + self.VF + (self.rF + self.Rsec)*Is + self.Rc*(Is - Io))/n
            Vcl, tc = self._clamp(Ipk, Vor)
            t2 = Lm*Ipk/Vor                            # fall of the magnetizing current
            return Ipk*(t2 - tc)/(2.0*n*Ts), Vor, Vcl, tc, t2
        lo, top = 1e-9, 1e4
        if self.kind == "two":
            # The output gets nothing once Vor has reached Vg Lm/(Lm + Llk): the packets
            # grow with the peak current up to a largest one and shrink again. The
            # operating point is on the rising side, found by a scan from below.
            v0 = (self.Vo + self.VF - self.Rc*Io)/n
            dv = (self.rF + self.Rsec + self.Rc)/(2.0*n*n)
            vmax = Vg*Lm/Lp
            if v0 >= vmax:
                self._nopass(v0)
            if dv > 0:
                top = min(top, (vmax - v0)/dv)
            xs = np.logspace(-6, 0, 241)*top
            k = next((j for j, x in enumerate(xs) if out(x)[0] > Io), None)
            if k is None:
                self._nopass(vmax)
            lo, top = (xs[k - 1] if k else 1e-9), xs[k]
        Ipk = brentq(lambda x: out(x)[0] - Io, lo, top, xtol=1e-15, rtol=1e-14)
        Iout, Vor, Vcl, tc, t2 = out(Ipk)
        Vonp = (Vg - self.Rpri*Ipk/2.0)*Lm/Lp          # across Lm while it is charged
        ton = Lm*Ipk/Vonp
        return dict(Ipk=Ipk, Iv=0.0, Vor=Vor, Vonp=Vonp, Vcl=Vcl, tc=tc, tc2=0.0, ton=ton,
                    D=ton/Ts, Ds=t2/Ts, Im=Ipk/2.0)

    def _hand(self):
        n, Lm, Ts, Ri, Se, td = self.n, self.Lm, self.Ts, self.Ri, self.Se, self.td
        Io = self.Io
        if self.kind == "two":                         # before any search: the ideal value
            v0 = (self.Vo + self.VF)/n
            if v0 >= self.Vg:
                self._nopass(v0)
        o = self._ccm(Io)
        if o["over"] == "Vor":
            self._nopass(o["Vor"])
        if o["over"]:
            raise ValueError("the hand model finds no operating point at this load: the "
                             "leakage inductance would take the whole off-time to hand its "
                             "current over to the secondary. Two switches leave it only "
                             "Vg - Vor for that; give the secondary more turns")
        self.ccm = o["Iv"] > 0
        self.Iocrit = np.nan                           # the load at which the mode changes
        Dp0 = n*self.Vg/(n*self.Vg + self.Vo)          # searched around the ideal converter's
        xs = self.Vo*Dp0**2*Ts/(2.0*self.L)*np.logspace(-2, 2, 81)
        iv = np.array([self._ccm(x)["Iv"] for x in xs])
        k = np.nonzero((iv[:-1] <= 0) & (iv[1:] > 0))[0]
        if len(k):
            self.Iocrit = brentq(lambda x: self._ccm(x)["Iv"], xs[k[0]], xs[k[0] + 1],
                                 xtol=1e-12)
        if not self.ccm:
            o = self._dcm(Io)
        for k in ("Ipk", "Iv", "Vcl", "tc", "tc2", "D", "Ds", "Vor", "Vonp"):
            setattr(self, k, o[k])
        if self.kind == "two" and self.Vor >= self.Vg:
            self._nopass(self.Vor)
        self.ton = self.D*Ts
        self.Von, self.Voff = n*o["Vonp"], n*o["Vor"]  # across Lm, seen from the secondary
        self.Vap = self.Von + self.Voff
        self.Sn, self.Sf = Ri*o["Vonp"]/Lm, Ri*o["Vor"]/Lm
        _droop(self, self.Ipk, self.Sn, self.ton, Ts - self.ton)
        self.mc = 1.0 + (Se - self.Sd)/self.Sn
        self.wz = 1.0/(self.Rc*self.C) if self.Rc > 0 else np.inf
        self.Vc = Ri*self.Ipk - self.Vd - self.Sn*(td + self.tf) + Se*(self.ton - td)
        # The clamp. Its resistor carries Icl. Per ampere of peak current and per volt of
        # Vor it keeps tc/Ts and acl from the output while its voltage is held; that
        # voltage follows slowly, and the part Hcl0/(1 + s/(2 pi fcl)) is given back.
        self.Pret = self.avg = 0.0
        if self.Llk > 0 and self.kind == "two":
            # Two switches: the clamp diodes carry Icl back into the input. The clamp
            # voltage is Vg itself: nothing follows slowly (Hcl0 = 0), and a volt more at
            # the input shortens the commutation, which is worth avg amperes at the output.
            self.Icl = self.Ipk*self.tc/(2.0*Ts)
            self.Pret, self.Pcl = self.Vcl*self.Icl, 0.0
            self.acl = self.Icl/(self.Vcl - self.Vor)
            self.Hcl0, self.fcl = 0.0, 1.0
            self.avg = self.acl/n
        elif self.Llk > 0:
            self.Icl = self.Vcl/self.Rcl
            self.Pcl = self.Vcl*self.Icl
            self.acl = self.Icl/(self.Vcl - self.Vor)
            gcl = 1.0/self.Rcl + self.acl
            self.Hcl0, self.fcl = self.acl/gcl, gcl/(2*np.pi*self.Ccl)
        else:
            self.Icl = self.Pcl = self.acl = self.Hcl0 = 0.0
            self.fcl = 1.0
        if self.ccm:
            self._small_ccm(o)
        else:
            self._small_dcm(o)
        if self.kind == "two":
            # The hand model takes Vor as constant while the leakage inductance hands its
            # current over. With little voltage left for that, the resistive drops of the
            # secondary count: beyond a tenth of the conduction time Kdc is off by 1 % and
            # more (Chapter 24).
            span = (1.0 - o["De"])*Ts if self.ccm else self.Ds*Ts
            if self.tc > 0.1*span:
                _warn("the leakage inductance takes %.0f %% of the rectifier's conduction time "
                      "to hand its current over: Vg - Vor = %.2f V is small, and the hand "
                      "model of two switches is no longer accurate there: use Exact"
                      % (100.0*self.tc/span, self.Vg - self.Vor))

    def _nopass(self, Vor):
        raise ValueError("the reflected output voltage, %.2f V, is not below the input "
                         "voltage, %.2f V: the clamp diodes of a two-switch flyback converter "
                         "would send the stored energy back to the input. Give the "
                         "secondary more turns" % (Vor, self.Vg))

    def _Hcl(self, s):
        return self.Hcl0/(1.0 + s/(2*np.pi*self.fcl))

    def _small_ccm(self, o):
        """Constants of the model of Chapter 23, seen from the secondary: L = n^2 Lm, the
        input voltage n Vg and the sense gain n Ri."""
        n, Lm, Llk, Ts, L, Se = self.n, self.Lm, self.Llk, self.Ts, self.L, self.Se
        self.De, self.Dp = De, Dp = o["De"], 1.0 - o["De"]
        self.IL = IL = o["Im"]/n
        self.kL = Lm/(Lm + Llk)                        # Lm's share of the primary voltage
        Vap = self.Vap
        self.dIL = self.Voff*Dp*Ts/L
        self.mcDp = (self.Sn + Se - self.Sd)/(self.Sn + self.Sf)
        _qp(self, self.mcDp, Se != 0)
        self.gon = (De*Ts/L)*(self.mcDp - 1.0 + De/2.0) + (self.td + self.tf)/L
        self.Roff = L/(Dp*Ts*(self.mcDp - Dp/2.0))
        ron, roff = n*n*self.Rpri*self.kL, self.rF + self.Rsec + self.Rc*De
        self.Re = De*ron + Dp*roff
        self.eps = self.gon*ron + roff/self.Roff
        # what the commutation after turn-on gives back per volt of Vg + Vor
        self.a2 = self.Iv*self.tc2/(2.0*(self.Vg + self.Vor)*n*Ts)
        # with the clamp voltage held (above fcl): Do, Gp; at dc: Do0, Gp0
        self.Do = Dp - (self.tc + self.tc2)/Ts - self.Re*IL/Vap
        self.Gp = Dp*IL/Vap + self.acl/n**2 - self.a2/n
        self.Do0 = self.Do + self.tc/Ts*self.Hcl0
        self.Gp0 = self.Gp - self.acl/n**2*self.Hcl0
        self.wrz = self.Do*Vap/(L*IL)
        gl = 1.0/self.R + self.Gp0 + self.Do0/(self.Roff*(1.0 + self.eps))
        self.Kdc = self.Do0/(n*self.Ri*(1.0 + self.eps)*gl)
        self.wp = gl/self.C
        self.geq = (n*self.kL*(De*IL/Vap + self.Do0*self.gon/(1.0 + self.eps)) + self.a2
                    + self.avg)

    def _small_dcm(self, o):
        """The converter as a source of charge packets: the peak current sets the charge,
        and the rectifier delivers it in the time Ds Ts after the switch has opened."""
        n, Lm, Llk, Ts, td, Ri = self.n, self.Lm, self.Llk, self.Ts, self.td, self.Ri
        Lp, Io, Ipk = Lm + Llk, self.Io, self.Ipk
        self.IL = Ipk/(2.0*n)
        h = 1e-6

        def iout(Ipk, Vo):                             # mean output current, clamp held
            Is = Ipk/(2.0*n)
            Vor = (Vo + self.VF + (self.rF + self.Rsec)*Is + self.Rc*(Is - Io))/n
            tc = Llk*Ipk/(self.Vcl - Vor) if Llk > 0 else 0.0
            return Ipk*(Lm*Ipk/Vor - tc)/(2.0*n*Ts)
        # output current per ampere of peak current, and the stage as a load on its output
        self.kpk = (iout(Ipk*(1 + h), self.Vo) - iout(Ipk*(1 - h), self.Vo))/(2*h*Ipk)
        self.Gp = -(iout(Ipk, self.Vo*(1 + h)) - iout(Ipk, self.Vo*(1 - h)))/(2*h*self.Vo)
        self.kpk0 = self.kpk + self.tc/(n*Ts)*self.Hcl0
        self.Gp0 = self.Gp - self.acl/n**2*self.Hcl0
        self.t1 = self.ton - td                        # the comparator trips
        self.gvc = 1.0/(Ri*self.mc)                    # peak current per volt of control
        # and per volt of input: a sense filter makes the comparator see the ramp tf late
        self.gpk = (self.t1*(1.0 - 1.0/self.mc) + td + self.tf/self.mc)/Lp
        self.rho = self.Sf/self.Sn                     # on-time over fall time
        gl = 1.0/self.R + self.Gp0
        self.Kdc = self.kpk0*self.gvc/gl
        self.wp = gl/self.C
        self.geq = self.kpk0*self.gpk + self.avg
        self.wrz, self.Qp = np.inf, 0.0
        self.tlag = td + 0.5*(self.ton + self.Ds*Ts)   # delay of the packet at low frequency

    def ramp(self, Qp=1.0):
        """External ramp (V/s) for a given Qp at this operating point, which has to be
        one of continuous conduction."""
        return (0.5 + 1.0/(np.pi*Qp))*(self.Sn + self.Sf) - self.Sn + self.Sd

    # ---------------------------------------------------------------- hand model
    def pocket(self, s):
        """Hand model of Chapter 24. Continuous conduction: the model of Chapter 23 through
        the turns ratio. Discontinuous conduction: charge packets, a first-order plant with
        the delay of a packet. Returns Gvc, Gvg, Zo."""
        _blank(self.ton - self.td, self.tb)
        _command(self, self.ton - self.td)
        s = np.asarray(s, dtype=complex)
        n, Ts = self.n, self.Ts
        Z = _Zload(self.R, self.C, self.Rc, s)
        H = self._Hcl(s)
        Gp = self.Gp - self.acl/n**2*H
        if self.ccm:
            _undamped(self)
            q = _he(s*Ts) + s*Ts*self.mcDp + self.eps
            N = self.Do + self.tc/Ts*H - s*self.L*self.IL/self.Vap
            den = q*(1.0 + Z*Gp) + Z*N/self.Roff
            kg = n*self.kL                             # volts at Lm, seen from the secondary
            return (np.exp(-s*self.td)*Z*N/(n*self.Ri*den),
                    Z*(kg*(N*self.gon + q*self.De*self.IL/self.Vap) + q*(self.a2 + self.avg))
                    /den, Z*q/den)
        kpk = self.kpk + self.tc/(n*Ts)*H
        E = _ex(s*self.Ds*Ts)                          # a packet is spread over Ds Ts
        phi = _ex(s*self.t1)                           # vg acts all through the on-time
        Lp = self.Lm + self.Llk
        gI = (self.t1*phi*(1.0 - 1.0/self.mc) + self.td + self.tf/self.mc)/Lp
        gt = self.rho*(self.t1*phi - self.tf)/(Lp*self.mc)   # what shifting the packet does
        den, dly = 1.0 + Z*Gp, np.exp(-s*self.td)
        return (dly*Z*kpk*self.gvc*((1.0 + self.rho)*E - self.rho)/den,
                (dly*Z*kpk*(gI*E + gt*(1.0 - E)) + Z*self.avg)/den, Z/den)

    # ---------------------------------------------------------------- exact model
    def _net(self, src, guess, cpl):
        net, n = Net(), self.n
        _source(net, src, guess, self.Vg, self.Vo*self.Io,
                clamp="cl" if self.kind == "two" else None)
        if self.Llk > 0:                               # leakage in series with the primary
            net.L("in", "p", self.Llk, "ilk")
        if self.kind == "two":
            # the two switches as one device and the two clamp diodes as one, which ties
            # the winding's end to 2 Vg: the winding then has -Vg across it
            net.D("sw", "cl", "Dc")
        elif self.Llk > 0:
            net.D("sw", "cl", "Dc")                    # clamp: diode, capacitor, resistor
            net.C("cl", "in", self.Ccl, "vcl")
            net.R("cl", "in", self.Rcl)
        net.W("p" if self.Llk > 0 else "in", "sw", 1.0, name="Wp")
        net.Q("sw", "0", "Q1", ron=self.Rpri)
        net.L("core", "0", self.Lm, "im")
        (C, Rc, R), two = self.first, self.second
        net.W("0", "s1", n, name="Ws")                 # dot at the return: it conducts when
        a = "s1"                                       # the switch is off
        if two is not None and two[4] > 0:
            net.L("s1", "s2", two[4], "i1", r=self.Rsec)
            a = "s2"
        elif self.Rsec > 0:
            net.R("s1", "s2", self.Rsec)
            a = "s2"
        net.D(a, "out", "D1", vf=self.VF, rf=self.rF)
        net.C("out", "0", C, "vC", r=Rc)
        _load(net, R, self.Vo, cpl)
        if two is not None:
            _second(net, *two)
            guess["v2"] = self.V2
        return net

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        prog = [[("clk", 0.0, {"Q1": 1}), ("trip", self.td, {"Q1": 0})]]
        guess = {"im": max(self.Iv, 0.0), "vC": self.Vo}
        if self.Llk > 0 and self.kind == "clamp":
            guess["vcl"] = self.Vcl
        net, sense = self._net(src, guess, cpl), [("Q1", 1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        c = Circuit(net, prog, {"Q1": 0}, self.Ts, self.Ri, sense,
                    self.Vg, self.Vo, Se=self.Se, tb=self.tb, tf=self.tf, Dmax=self.Dmax,
                    guess=guess, Vc0=self.Vc)
        c.ptol = 1e-8                # a current that a diode cuts off leaves a trace of
        return c                     # rounding in the state: the orbit closes less sharply

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the switch, Ds
        the part of the period in which the rectifier conducts, ccm whether the magnetizing
        current stays above zero, x0 the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td)/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        i1, pw = [d["name"] for d in c.net.dev].index("D1"), _power(c)
        c.Ds = sum(sg["dur"] for sg in c.orbit["log"] if sg["key"][i1])/self.Ts
        idle = sum(sg["dur"] for sg in c.orbit["log"] if not any(sg["key"][j] for j in pw))
        c.ccm = idle < 1e-12*self.Ts
        if self.second is not None:
            c.V2 = c.mean("out2")
        return c.close(comp) if comp is not None else c


# ---------------------------------------------------------------- Chapter 27: the bias supply
class Flybuck:
    """Isolated buck converter ("flybuck") with peak current-mode control (Chapter 27): a
    synchronous buck converter whose inductor carries a second winding. The output Vo on the
    primary side (C, Rc, load R) is regulated; the isolated output (C2, Rc2, load R2) is fed
    through a diode while the lower switch is on. n = Ns/Np. Lm: inductance of the primary
    winding, Llk: leakage inductance seen from the secondary, Rpri and Rsec: resistance of the
    windings, Ron and Rlo: of the upper and the lower switch, VF and rF: the diode. Ri: volts per
    ampere in the upper switch.
    The attributes are the operating point by hand. V2 and I2: voltage and current of the
    isolated output; R12: the resistance through which it hangs on the regulated one; I2pk: peak
    of the secondary current; Im, dIm, Ipk, Iv: mean, ripple, peak and valley of the
    magnetizing current; Ineg: the lowest primary current; D, toff, tc2 (time that the
    secondary current takes to go when the upper switch closes); Von, Voff, Vap, the slopes
    Sn and Sf, mcDp, Qp, Vc, Rx, Kdc, and pulse = 1 + 4 D n I2/dIm, the factor by which the
    second winding raises the loop gain at half the switching frequency. full: whether the
    diode conducts all through the off-time, as the hand model assumes."""

    def __init__(self, Vg, Vo, n, Lm, C, Rc, R, C2, Rc2, R2, Fs, Ri, Se=0.0, Llk=0.0, Rpri=0.0,
                 Rsec=0.0, Ron=0.0, Rlo=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.7):
        _one(C=C, Rc=Rc, C2=C2, Rc2=Rc2)
        _need(Vg=Vg, Vo=Vo, n=n, Lm=Lm, C=C, R=R, C2=C2, R2=R2, Fs=Fs, Ri=Ri)
        _nonneg(Rc=Rc, Rc2=Rc2, Llk=Llk, Rpri=Rpri, Rsec=Rsec, Ron=Ron, Rlo=Rlo, VF=VF, rF=rF,
                td=td, tb=tb, tf=tf)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        if Vo >= Vg:
            raise ValueError("the primary side is a buck converter: Vo has to be below Vg "
                             "(got %g V from %g V)" % (Vo, Vg))
        if n*Vo <= VF:
            raise ValueError("the secondary winding gives %g V, which the diode takes" % (n*Vo))
        self.Vg, self.Vo, self.n, self.Lm, self.C, self.Rc, self.R = Vg, Vo, n, Lm, C, Rc, R
        self.C2, self.Rc2, self.R2, self.Fs, self.Ts = C2, Rc2, R2, Fs, 1.0/Fs
        self.Ri, self.Se, self.Llk, self.Rpri, self.Rsec = Ri, Se, Llk, Rpri, Rsec
        self.Ron, self.Rlo, self.VF, self.rF = Ron, Rlo, VF, rF
        self.td, self.tb, self.tf, self.Dmax = td, tb, tf, Dmax
        self._hand()

    def _hand(self):
        Vg, Vo, n, Lm, T, Ri = self.Vg, self.Vo, self.n, self.Lm, self.Ts, self.Ri
        ru, rl = self.Ron + self.Rpri, self.Rlo + self.Rpri      # upper and lower path
        # resistance of the transfer; if there is none, so little that the leakage inductance
        # alone limits the current
        r2 = max(self.Rsec + self.rF + n*n*rl, 1e-9, 1e-5*self.Llk/T)
        tau = self.Llk/r2
        self.Io = I1 = Vo/self.R
        D, V2, G = Vo/Vg, n*Vo - self.VF, 0.0
        for it in range(500):
            toff, I2 = (1.0 - D)*T, V2/self.R2
            Im = I1 + n*I2
            Von = Vg - ru*Im - Vo
            Voff = Vo + rl*(Im - n*I2/(1.0 - D))
            if Von <= 0:
                raise ValueError("no operating point: Vg less the drops is below the output")
            Ipk = Im + 0.5*Voff*toff/Lm
            x = np.exp(-toff/tau) if tau > 0 else 0.0
            u = tau*(1.0 - x)                                    # int of e^(-t/tau)
            # i2 = (E/r2)(1 - e^(-t/tau)) - (e1/r2)(t - tau (1 - e^(-t/tau))): the winding
            # drives it with E = n Vo + n rl Ipk - VF - V2, and less as im falls
            e1 = n*rl*Voff/Lm
            i2 = lambda E: (E*(1.0 - x) - e1*(toff - u))/r2      # at the end of the off-time
            tc = lambda E: self.Llk*max(i2(E), 0.0)/(n*Von + V2 + self.VF)
            q = lambda E: (E*(toff - u) - e1*(0.5*toff**2 - tau*(toff - u)))/r2 \
                + 0.5*i2(E)*tc(E)                                # charge per period
            Emax = n*Vo + n*rl*Ipk - self.VF
            f = lambda V: q(Emax - V)/T - V/self.R2
            Vn = brentq(f, -10.0*Emax, Emax, xtol=1e-14, rtol=1e-14)
            Dn = Voff/(Von + Voff)
            step = abs(Vn - V2) + abs(Dn - D)
            V2, D = Vn, D + 0.7*(Dn - D)
            if step < 1e-13:
                break
        E = Emax - V2
        self.D, self.V2, self.I2, self.Im = D, V2, V2/self.R2, Im
        self.toff, self.tau2, self.x2, self.I2pk, self.tc2 = toff, tau, x, i2(E), tc(E)
        self.full = bool(self.I2pk > 0)
        # one volt more of the winding: how much more current reaches the isolated output
        G = ((toff - u) + (1.0 - x)*tc(E))/(r2*T)
        self.R12, self.r2 = 1.0/G, r2
        self.Von, self.Voff, self.Vap = Von, Voff, Von + Voff
        self.dIm = Voff*toff/Lm
        self.Ipk, self.Iv = Im + self.dIm/2.0, Im - self.dIm/2.0
        self.Ineg = min(self.Iv - n*max(self.I2pk, 0.0), self.Iv)
        self.Sn, self.Sf = Ri*Von/Lm, Ri*Voff/Lm
        self.mc = 1.0 + self.Se/self.Sn
        self.mcDp = (self.Sn + self.Se)/(self.Sn + self.Sf)
        _qp(self, self.mcDp, self.Se != 0)
        self.ton = D*T
        self.Vc = Ri*self.Ipk - self.Sn*(self.td + self.tf) + self.Se*(self.ton - self.td)
        th = (self.td + self.tf)/T
        self.inv_Rx = (T/Lm)*(self.mcDp - 0.5 + th)
        self.gx = (T/Lm)*(D*(self.mcDp - 1.0 + D/2.0) + th)
        self.Rx = 1.0/self.inv_Rx if self.inv_Rx != 0 else np.inf
        self.ru, self.rl = ru, rl
        self.eps = rl*(self.inv_Rx - self.gx) + self.gx*ru
        self.pulse = 1.0 + 4.0*D*n*self.I2/self.dIm
        self.Kdc = float(self._both(np.array([1e-3j]))[0][0].real)

    def ramp(self, Qp=1.0):
        """External ramp (V/s) for a given Qp: the rule of the buck converter with Lm."""
        return (0.5 + 1.0/(np.pi*Qp))*(self.Sn + self.Sf) - self.Sn

    def _both(self, s):
        """The two outputs: v1/vc, v1/vg, v1/io and v2/vc."""
        n, T, Lm, D, Vap = self.n, self.Ts, self.Lm, self.D, self.Vap
        A = _he(s*T) + s*T*self.mcDp + self.eps              # the law of im
        Z2, Y1 = _Zload(self.R2, self.C2, self.Rc2, s), 1.0/_Zload(self.R, self.C, self.Rc, s)
        # what a longer on-time takes from the secondary pulse: I2pk per second of it, spread
        # over the off-time as the leakage inductance lets it fade
        E = (1.0 - self.x2*np.exp(-s*self.toff))/((1.0 + s*self.tau2)*(1.0 - self.x2))
        Yt = 1.0/(self.R12 + Z2)
        K = n*max(self.I2pk, 0.0)*self.R12*Yt*E
        Zd = s*Lm + D*self.ru + (1.0 - D)*self.rl            # im per unit of duty cycle: Vap/Zd
        N = 1.0 - n*n*self.rl*Yt + K*Zd/Vap                  # im to the current into output 1
        lag = np.exp(-s*self.td)
        den = Y1 + n*n*Yt - K/Vap + N*self.inv_Rx/A
        v1 = lag*N/(self.Ri*A*den)
        im = (lag/self.Ri - v1*self.inv_Rx)/A
        v2 = Z2*(n*Yt*(v1 + self.rl*im) - K/n*(Zd*im + v1)/Vap)
        return v1, (N*self.gx/A - K*D/Vap)/den, 1.0/den, v2

    def _ready(self):
        _blank(self.ton - self.td, self.tb)
        _command(self, self.ton - self.td)
        _undamped(self)
        if not self.full:
            raise ValueError("at this load the diode of the isolated output stops conducting "
                             "before the off-time ends: use Exact")

    def pocket(self, s):
        """Hand model of Chapter 27 for the regulated output: Gvc, Gvg, Zo."""
        self._ready()
        return self._both(np.asarray(s, dtype=complex))[:3]

    def second(self, s):
        """Hand model of Chapter 27 for the isolated output: v2/vc."""
        self._ready()
        return self._both(np.asarray(s, dtype=complex))[3]

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        net, guess = Net(), {"im": self.Iv, "vC": self.Vo, "v2": self.V2}
        _source(net, src, guess, self.Vg, self.Vo*self.Io + self.V2*self.I2)
        net.Q("in", "sw", "Q1", ron=self.Ron)
        net.Q("sw", "0", "Q2", ron=self.Rlo)
        net.R("sw", "w", max(self.Rpri, 1e-9))
        net.W("w", "out", 1.0, name="Wp")
        net.L("core", "0", self.Lm, "im")
        net.C("out", "0", self.C, "vC", r=self.Rc)
        _load(net, self.R, self.Vo, cpl)
        _second(net, self.n, self.C2, self.Rc2, self.R2, 0.0, self.Llk, self.Rsec, self.VF,
                self.rF)
        prog = [[("clk", 0.0, {"Q2": 0, "Q1": 1}), ("trip", self.td, {"Q1": 0, "Q2": 1})]]
        c = Circuit(net, prog, {"Q1": 0, "Q2": 1}, self.Ts, self.Ri, [("Q1", 1.0)], self.Vg,
                    self.Vo, Se=self.Se, tb=self.tb, tf=self.tf, Dmax=self.Dmax, guess=guess,
                    Vc0=self.Vc)
        c.ptol = 1e-8                # see Forward.circuit
        return c

    def exact(self, comp=None, src=None, cpl=0.0):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the upper switch,
        V2 the mean voltage of the isolated output, x0 the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D, c.V2 = (c.ttrip[0] + self.td)/self.Ts, c.mean("out2")
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp) if comp is not None else c


# ---------------------------------------------------------------- Chapter 25
class InputFilter:
    """Filter between the source and the input of a converter (Chapter 25): inductor L, with
    RL for all the resistance in series with it (the source's included); capacitor C with its
    ESR Rc across the converter's input, all of its input capacitors included; and a damping
    branch across C, the capacitor Cd in series with Rd. before: another InputFilter ahead of
    this one, on the side of the source. Z0 = sqrt(L/C), f0 (Hz) its corner frequency.
    Zs(s): output impedance, as the converter sees it. H(s): voltage transfer from the source
    with nothing connected. peak(): (largest |Zs|, its frequency in Hz)."""

    def __init__(self, L, C, RL=0.0, Rc=0.0, Cd=None, Rd=0.0, before=None):
        _need(L=L, C=C)
        _nonneg(RL=RL, Rc=Rc, Rd=Rd)
        _one(L=L, C=C, RL=RL, Rc=Rc, Cd=Cd, Rd=Rd)
        if Cd is not None:
            _need(Cd=Cd, Rd=Rd)
        self.L, self.C, self.RL, self.Rc, self.Cd, self.Rd = L, C, RL, Rc, Cd, Rd
        self.before = before
        self.Z0, self.f0 = np.sqrt(L/C), 1.0/(2*np.pi*np.sqrt(L*C))

    @classmethod
    def damped(cls, L, C, Zpk, RL=0.0, Rc=0.0):
        """The filter L, C with the smallest damping capacitor that holds |Zs| to Zpk, and the
        best resistor for it (both for a filter without losses of its own)."""
        _need(Zpk=Zpk)
        z2 = Zpk*Zpk*C/L
        n = (1.0 + np.sqrt(1.0 + 4.0*z2))/z2                  # Zpk/Z0 = sqrt(2 (2 + n))/n
        Rd = np.sqrt(L/C*(2 + n)*(4 + 3*n)/(2*n*n*(4 + n)))
        return cls(L, C, RL, Rc, n*C, Rd)

    def _ladder(self, s):
        """Impedance ahead of the capacitors, admittance across the converter's input."""
        Z = self.RL + s*self.L + (self.before.Zs(s) if self.before else 0.0)
        Y = s*self.C/(1.0 + s*self.C*self.Rc)
        if self.Cd:
            Y = Y + s*self.Cd/(1.0 + s*self.Cd*self.Rd)
        return Z, Y

    def Zs(self, s):
        Z, Y = self._ladder(np.asarray(s, dtype=complex))
        return Z/(1.0 + Z*Y)

    def H(self, s):
        Z, Y = self._ladder(np.asarray(s, dtype=complex))
        return (self.before.H(s) if self.before else 1.0)/(1.0 + Z*Y)

    def peak(self):
        f0s, flt = [], self
        while flt is not None:
            f0s, flt = f0s + [flt.f0], flt.before
        zs = lambda lf: abs(self.Zs(2j*np.pi*np.exp(lf)))
        lf = np.linspace(np.log(min(f0s)/30), np.log(max(f0s)*30), 20001)
        i = min(max(int(np.argmax(zs(lf))), 1), len(lf) - 2)
        x = minimize_scalar(lambda v: -zs(v), bounds=(lf[i - 1], lf[i + 1]), method="bounded",
                            options=dict(xatol=1e-10)).x
        return float(zs(x)), float(np.exp(x))

    def _net(self, net, a, b, ret, guess, Vg, Ig, k=""):
        """Its elements between node a (source) and node b (converter), return ret."""
        if self.before:
            self.before._net(net, a, "f" + k + "0", ret, guess, Vg, Ig, k + "0")
            a = "f" + k + "0"
        net.L(a, b, self.L, "iF" + k, r=self.RL)
        net.C(b, ret, self.C, "vF" + k, r=self.Rc)
        guess.update({"iF" + k: Ig, "vF" + k: Vg})
        if self.Cd:
            net.C(b, ret, self.Cd, "vD" + k, r=self.Rd)
            guess["vD" + k] = Vg


class TL431:
    """TL431 and optocoupler between the output of the converter c and a controller on the
    primary side (Chapter 28).
    Secondary side: a divider Ru, Rl holds the output at Vo; C1, with R2 in series, from the
    cathode to the reference pin; from the cathode the LED, bridged by Rb, and RLED to the
    output voltage (feed="output") or to a quiet supply (feed= its voltage).
    Primary side: the phototransistor pulls the control pin down, against Rpu from Vdd, with C2
    at the pin. The comparator sees Vc = (pin - Voff)/kd.
      CTR, alpha   collector current per LED current at the operating point; alpha: this ratio
                   grows as the LED current to the power alpha, and the loop then sees
                   (1 + alpha) CTR
      tau0, Co     the phototransistor: time constant of its base; its collector-base
                   capacitance times its current gain
      VF, nVT      the LED: its voltage at 1 mA, and what it gains per factor e of the current
      Vref, Vkmin, Ikmin   the TL431: reference, lowest cathode voltage, least cathode current
      Vc           the control voltage, if not that of the hand model, c.Vc
    Operating point: pin, IC, IF, IK, Vk, Rl; rd = nVT/IF, the LED's small-signal resistance;
    RLmax, the largest RLED that lets the LED pull the pin all the way down to Voff.
    Small signals: vc/vo = -kp (1 + R2/Ru + wz/s)/(1 + s/wo), wz = 1/(Ru C1); with a quiet
    supply the 1 is missing. comp is this A(s) as (num, den), kmid its gain between zero and
    pole. sense: what Exact wants to hear if RLED hangs on the first capacitor of two."""

    def __init__(self, c, RLED, C1, Ru=10e3, R2=0.0, Rb=1e3, CTR=1.0, alpha=0.0, Rpu=1e3,
                 C2=0.0, Co=4.2e-9, tau0=1.6e-6, Vdd=5.0, Voff=1.4, kd=3.0, feed="output",
                 VF=1.1, nVT=45e-3, Vref=2.495, Vkmin=2.5, Ikmin=1e-3, Vc=None):
        _need(RLED=RLED, C1=C1, Ru=Ru, Rb=Rb, CTR=CTR, Rpu=Rpu, Vdd=Vdd, kd=kd, VF=VF,
              nVT=nVT, Vref=Vref, Vkmin=Vkmin)
        _nonneg(R2=R2, alpha=alpha, C2=C2, Co=Co, tau0=tau0, Voff=Voff, Ikmin=Ikmin)
        _given(Vc=Vc)
        out = isinstance(feed, str)
        if out and feed != "output":
            raise ValueError('feed is "output" or the voltage of a quiet supply (got %r)' % feed)
        Vs = c.Vo if out else feed
        _need(feed=Vs)
        if c.Vo <= Vref:
            raise ValueError("the output, %.3g V, is not above the reference, %.3g V: there is no "
                             "divider that would fit" % (c.Vo, Vref))
        for k, v in list(locals().items()):
            if k not in ("self", "c", "out", "k", "v"):
                setattr(self, k, v)
        self.c, self.Vc = c, c.Vc if Vc is None else Vc
        self.Rl = Ru*Vref/(c.Vo - Vref)
        self.pin = Voff + kd*self.Vc
        self.IC = (Vdd - self.pin)/Rpu
        if self.IC <= 0:
            raise ValueError("at Vc = %.3g V the pin has to be at %.3g V, above its supply of "
                             "%.3g V: more Vdd, less kd or a smaller Ri"
                             % (self.Vc, self.pin, Vdd))
        self.IF, self.VLED, self.Vk = self._led(self.IC, RLED)
        self.IK = self.IF + self.VLED/Rb
        self.RLmax = self._largest()
        if self.Vk < Vkmin:
            raise ValueError("the TL431 has no room: its cathode would have to go down to %.3g V "
                             "(RLED %.3g Ohm at most)" % (self.Vk, self._largest(self.IC)))
        if RLED > self.RLmax:
            _warn("with RLED = %.3g Ohm the LED cannot pull the pin down to Voff at this "
                  "transfer ratio: %.3g Ohm at most (Chapter 28)" % (RLED, self.RLmax))
        if self.IK < Ikmin:
            _warn("the TL431 gets %.2g mA and needs %.2g mA: a smaller Rb (Chapter 28)"
                  % (1e3*self.IK, 1e3*Ikmin))
        self.rd = nVT/self.IF
        self.wz, self.wo = 1.0/(Ru*C1), 1.0/max(tau0 + Rpu*(Co + C2), 1e-12)
        self.kp = self._gain(RLED)
        self.kmid = self.kp*((1.0 if out else 0.0) + R2/Ru)
        self.sense = ("split", 1.0/self.wz) if out and R2 == 0 else None
        num = [self.kmid, self.kp*self.wz] if self.kmid else [self.kp*self.wz]
        den = [tau0*Rpu*C2, tau0 + Rpu*(Co + C2), 1.0, 0.0]
        while den[0] == 0:
            den = den[1:]
        self.comp = (num, den)

    def _led(self, IC, RLED):
        """LED current, its voltage and the cathode's for the collector current IC."""
        IF = (IC/self.IC)**(1.0/(1.0 + self.alpha))*self.IC/self.CTR
        V = self.VF + self.nVT*np.log(IF/1e-3)
        return IF, V, self.Vs - V - RLED*(IF + V/self.Rb)

    def _largest(self, IC=None):
        """The largest RLED for a collector current, that at the lowest pin voltage if None."""
        IF, V, Vk = self._led((self.Vdd - self.Voff)/self.Rpu if IC is None else IC, 0.0)
        return (Vk - self.Vkmin)/(IF + V/self.Rb)

    def _gain(self, RLED):
        rd = self.nVT/self.IF
        return (1.0 + self.alpha)*self.CTR*self.Rpu/(self.kd*(RLED*(1.0 + rd/self.Rb) + rd))

    def loops(self, T, s):
        """Parts of the loop gain T(s) that has both paths in it: (fast, slow, what is read with
        the divider's feed broken, what is read with the LED's feed broken)."""
        fast = 1.0/(1.0 + self.R2/self.Ru + self.wz/s) if self.sense or self.R2 else 0.0*s
        if not isinstance(self.feed, str):
            fast = 0.0*s
        f, w = T*fast, T*(1.0 - fast)
        return f, w, w/(1.0 + f), f/(1.0 + w)

    @classmethod
    def design(cls, c, fx, wz, Ru=10e3, **kw):
        """RLED and C1 for a crossover at fx (Hz) by the hand model of c, with the zero at wz
        (rad/s; the pole of the plant) and the LED on the output. Give the largest CTR."""
        _need(fx=fx, wz=wz, Ru=Ru)
        t = cls(c, 1e-3, 1.0/(wz*Ru), Ru=Ru, **kw)
        if not isinstance(t.feed, str) or t.R2:
            raise ValueError("design is for RLED on the output and no R2")
        s = np.array([2j*np.pi*fx])
        want = t.kp/abs(pocket(c, s)[0]*A_of_s(t.comp, s))[0]          # kp for |T(fx)| = 1
        R = ((1.0 + t.alpha)*t.CTR*t.Rpu/(t.kd*want) - t.rd)/(1.0 + t.rd/t.Rb)
        if R <= 0:
            raise ValueError("no RLED is small enough: the LED's own resistance, %.3g Ohm at %.2g "
                             "mA, leaves a gain of %.3g, and this crossover needs %.3g"
                             % (t.rd, 1e3*t.IF, t._gain(0.0), want))
        return cls(c, R, 1.0/(wz*Ru), Ru=Ru, **kw)


def _show(mu, digits=4):
    """Multipliers for printing, largest first: as real numbers if all of them are real."""
    mu = np.asarray(mu, dtype=complex)
    if np.all(abs(mu.imag) < 0.5*10.0**(-digits)):
        return np.round(np.sort(mu.real)[::-1], digits)
    return np.round(mu[np.argsort(-abs(mu))], digits)


def _checks():
    """Checks of the guards and limits: [(what, passed), ...]. The first 31, and 20 more that
    come after the 66th, are cases for which an earlier version of this file returned a number
    that looked right and was not. The four after the first 31 are the guards of the flyback
    converter with two switches, the ten after them those of the input side and of a load of
    constant power (Chapter 25), the next seven those of buck and forward converters in
    discontinuous conduction (Chapter 26), and then come 14 for the current signal and the bias
    supplies of Chapter 27. The last nine belong to the TL431 and the optocoupler of
    Chapter 28."""
    out, s1, s100 = [], np.array([2j*np.pi]), np.array([200j*np.pi])
    dB = lambda x: 20*np.log10(abs(x))

    def refuses(what, fn, word):
        try:
            fn()
        except ValueError as err:
            out.append((what, word in str(err)))
        else:
            out.append((what, False))

    def near(what, a, b, tol):
        out.append((what, bool(np.all(abs(np.asarray(a) - np.asarray(b)) <= tol))))
    ex = dict(Vg=11.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=1.0, Fs=50e3, Ri=0.33, mc=1.5)
    comp = type2(wI=11941.13, wz=2857.40, wpc=125000.0)
    bo = dict(Vg=22.0, Vo=48.0, L=47e-6, C=200e-6, Rc=12e-3, R=24.0, Fs=200e3, Ri=0.15,
              Se=57e3, RL=20e-3, Ron=25e-3, VF=0.6, rF=20e-3, td=50e-9, tb=150e-9)
    fw = dict(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.1,
              Se=22e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5, rF=0.01,
              td=50e-9, tb=150e-9, Dmax=0.48)
    cfw = type2(wI=14800.0, wz=4670.0, wpc=266e3)
    ex20 = dict(Vg=22.0, Vo=5.0, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.2, Lm=250e-6,
                Rw=0.02, VF=0.5, rF=0.01, tb=150e-9, Vsd=2.0, rsd=0.02)
    ct = dict(n=0.375, L=6.8e-6, RL=5e-3, Llk=30e-9, Rsec=3e-3, Rpri=0.05, **ex20)
    dbl = dict(n=0.75, L=22e-6, RL=12e-3, Llk=120e-9, Rsec=6e-3, Rpri=0.05, doubler=True,
               Se=18e3, **ex20)
    exf = dict(Vg=22.0, Vo=12.0, n=2/3, Fs=200e3, VF=0.5, rF=0.02, Rcl=1000.0, Ccl=100e-9,
               td=50e-9, tb=150e-9, Lm=8e-6, Llk=0.16e-6, C=330e-6, Rc=6.7e-3, Ri=0.15,
               Rpri=0.05, Rsec=0.01)
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        # an unstable loop has no gain margin
        b = Buck(**dict(ex, Vo=7.0, mc=1.0))
        e = Exact(b, comp)
        out.append(("an unstable loop has no gain margin",
                    not e.stable() and bool(np.isnan(e.gain_margin()[0]))))
        pocket(b, s1)
        out.append(("a hand model without damping says so", len(told) == 1))
        PushPull(td=50e-9, Se=12e3, **ct)
        out.append(("a ramp that is too small is flagged", len(told) == 2))
    # the phase margin is followed from low frequency: this loop is unstable
    e = Exact(Boost(**bo), type2(wI=4050.0, wz=477.0, wpc=103e3))
    near("phase margin of an unstable loop is negative", crossover(e)[1], -9.70, 0.02)
    out.append(("and it has no gain margin", bool(np.isnan(e.gain_margin()[0]))))
    e = Exact(Boost(**bo), type2(wI=0.081, wz=477.0, wpc=103e3))
    out.append(("a limit beyond the search is not called infinite without saying so",
                e.gain_margin()[0] == np.inf and e.searched["highest"] == 1000.0
                and abs(e.gain_range(kmax=1e5)[1] - 41032.9) < 1.0))
    # Dmax limits the command; the switch conducts td longer
    e = Exact(Boost(**dict(bo, Dmax=0.545)))
    near("Dmax limits the trip instant", (e.ttrip[0]/e.Ts, e.D), (0.541527, 0.551527), 2e-6)
    refuses("a trip after the duty limit is refused",
            lambda: Exact(Boost(**dict(bo, Dmax=0.54))), "duty limit")
    b5 = Buck(td=1e-6, tb=9e-6, **ex)
    refuses("hand models refuse a trip inside the blanking time",
            lambda: pocket(b5, s1), "blanking")
    refuses("so does the exact model", lambda: Exact(b5), "blanking")
    # an excursion between two test points of the event search
    w = 2*np.pi/5e-6
    fake = _Rec()
    fake.M = np.array([[0.0, -w, 0.0], [w, 0.0, 0.0], [0.0, 0.0, 0.0]])
    fake.wosc, fake.act, fake.g = w, np.array([1]), np.array([[-1.0, 0.0, 0.99]])
    c = Circuit.__new__(Circuit)
    c.nsub, c.tol, c.notes, c.Se, c.Ts = 6, 1e-10, set(), 0.0, 5e-6
    t = c._advance(fake, np.array([np.cos(-np.pi/8), np.sin(-np.pi/8), 1.0]), 0.0, 4.95e-6,
                   False, None)[0]
    near("an event between two test points is found", t,
         (np.pi/8 - np.arccos(0.99))/w, 1e-13)
    refuses("a direct path in the compensator is refused where the output steps",
            lambda: Exact(Boost(**bo), ([1.7, 810.0], [1.0, 0.0])), "direct path")
    refuses("lists of capacitors and ESRs must fit",
            lambda: Buck(**dict(ex, C=[1e-4, 1e-4, 2e-4], Rc=[0.02, 0.3])), "ESR")
    refuses("phases must be a whole number", lambda: Buck(phases=2.5, **ex), "whole")
    refuses("a buck converter cannot step up", lambda: Buck(**dict(ex, Vo=12.0)), "below")
    b = Buck(**ex)
    s0 = np.array([0j])
    g = Exact(Forward(**fw))                     # its magnetizing current only integrates
    near("the models have a value at s = 0",
         (pocket(b, s0)[0][0].real, refined(b, s0)[0][0].real, g.Gvc(s0)[0].real),
         (Exact(b).Gvc(s0)[0].real, Exact(b).Gvc(s0)[0].real, g.Gvc(s1)[0].real), 1e-3)
    near("Gvc is the plant with the voltage loop closed too",
         Exact(b, comp).Gvc(s100)[0], Exact(b).Gvc(s100)[0], 1e-12)
    cp = (cfw[0], list(np.polymul(cfw[1], [1.0/(2*np.pi*20e3), 1.0])))
    e = Exact(Forward(**fw), cp)
    near("a compensator with one more pole is taken",
         (crossover(e)[1], dB(e.gain_margin()[0])), (50.02, 15.77), 0.01)
    refuses("the reset limit of a reset winding",
            lambda: Forward(Vg=20.0, Vo=8.0, n=1.0, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.8,
                            Fs=200e3, Ri=0.1, Se=22e3, Lm=250e-6, kind="reset", nr=2.0),
            "reset")
    f = Flyback(tf=100e-9, R=6.0, **exf)
    e = Exact(f)
    near("sense filter in discontinuous conduction: line gain",
         abs(pocket(f, s1)[1][0])/abs(e.Gvg(s1)[0]), 1.0, 0.01)
    near("and control voltage", f.Vc, e.Vc, 3e-3)
    near("the crossover to continuous conduction is found from any load",
         Flyback(R=600.0, **exf).Iocrit, 2.44586, 1e-4)
    r = [Exact(PushPull(td=td, dtd=dtd, **dbl), type2(wI=11.1e3, wz=4940.0, wpc=266e3)
               ).gain_margin()[1] for td, dtd in ((50e-9, 100e-9), (150e-9, -100e-9))]
    near("the ring frequency does not depend on which half-cycle comes first", r[0], r[1], 1.0)
    f21 = dict(fw, R=0.5, Se=16e3, VF=0.0, rF=4e-3, sr=True, tsr=20e-9, Vsd=2.0, rsd=0.02)
    f = Forward(**f21)
    near("no slew is left when Dmax is the duty cycle", Forward(**dict(f21, Dmax=f.D)).slew(),
         0.0, 1e-6)
    p = PushPull(td=150e-9, **dict(dbl, Vg=36.0))
    near("control voltage with a turn-off delay", p.Vc, Exact(p).Vc, 1e-3)
    a = ActiveClamp(Vg=22.0, Vo=5.0, n=0.5, L=6.8e-6, C=470e-6, Rc=8e-3, R=10.0, Fs=200e3,
                    Ri=0.14, Lm=250e-6, Ccl=100e-9, Cd=1e-6, Rd=39.0, Se=47e3, Llk=60e-9,
                    Rpri=0.05, Rw=0.02, Rcl=0.1, Rsec=3e-3, RL=5e-3, VF=0.5, rF=0.01,
                    td=50e-9, tb=150e-9, tdz=30e-9, Dmax=0.68)
    refuses("hand model at light load with diodes", lambda: pocket(a, s1), "Exact")
    g = Forward(**dict(fw, R=10.0))              # half an ampere: discontinuous conduction
    near("the forward converter has a hand model there: gain and pole",
         (abs(pocket(g, s1)[0][0])/abs(Exact(g).Gvc(s1)[0]),
          -g.wp*g.Ts/np.log(abs(Exact(g).multipliers()).max())), (1.0, 1.0), 0.01)
    net = Net()
    net.R("a", "0", 1e3)
    net.C("a", "0", 1e-6, "v")
    p1 = np.linalg.eigvals(net.mode(()).A)[0].real
    net.R("a", "0", 1e3)
    near("a changed netlist is not answered from memory",
         (p1, np.linalg.eigvals(net.mode(()).A)[0].real), (-1000.0, -2000.0), 1e-6)
    g = []
    for td in (0.0, 150e-9):
        p = PushPull(td=td, **dict(ct, Se=PushPull(td=0.0, Se=46e3, **ct).Sf/2))
        g.append((Exact(p).Gvg(s1)[0].real, pocket(p, s1)[1][0].real))
    near("push-pull: what a delay adds to the line gain", g[1][1] - g[0][1], g[1][0] - g[0][0],
         1e-4)
    # unequal phases: 5 V to 0.8 V, 40 A, four phases (the rail of Chapter 17)
    rail = dict(Vg=5.0, Vo=0.8, C=1500e-6, Rc=1e-3, R=0.02, Fs=500e3, mc=1.0, phases=4)
    e = Exact(Buck(L=[0.33e-6*x for x in (1.2, 0.8, 1.0, 1.0)],
                   Ri=[0.05*x for x in (1.0, 1.0, 1.05, 0.95)], **rail),
              type2(wI=269.7e3, wz=36.7e3, wpc=666.7e3))
    near("unequal phases: currents", e.currents()[0], (10.363, 9.533, 9.453, 10.652), 2e-3)
    near("unequal phases: gain margin", dB(e.gain_margin()[0]), 12.91, 0.01)
    # two switches in place of the clamp: the clamp voltage is the input voltage
    two = dict(Vg=22.0, Vo=12.0, Fs=200e3, C=220e-6, Rc=10e-3, Ri=0.25, Rsec=0.02, VF=0.5,
               rF=0.02, td=50e-9, tb=150e-9, kind="two")
    refuses("two switches: the reflected voltage has to stay below the input",
            lambda: Flyback(n=0.5, Lm=60e-6, Llk=0.6e-6, R=6.0, **two), "reflected")
    refuses("two switches: a load beyond the largest one is refused",
            lambda: Flyback(n=2/3, Lm=60e-6, Llk=0.6e-6, R=2.0, **two), "no operating point")
    f = Flyback(n=1.0, Lm=36e-6, Llk=0.36e-6, Rpri=0.1, Se=45e3, R=6.0, **two)
    near("two switches: the input voltage is the clamp voltage, in the line gain too",
         abs(pocket(f, s1)[1][0])/abs(Exact(f).Gvg(s1)[0]), 1.0, 0.02)
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        Flyback(n=2/3, Lm=60e-6, Llk=0.6e-6, Rpri=0.08, Se=48e3, R=6.0, **two)
    out.append(("two switches: too little voltage for the commutation is flagged",
                len(told) == 1 and "no longer accurate" in str(told[0].message)))
    # Chapter 25: the input filter and a load of constant power
    b, f = Buck(**ex), Forward(**fw)
    near("a regulated converter takes constant power", Exact(b, comp).Zin(s0)[0], -121/25.0,
         2e-3)
    near("the damping branch holds the peak that was asked for",
         InputFilter.damped(10e-6, 100e-6, 1.6).peak()[0], 1.6, 1e-6)
    flt = [InputFilter(10e-6, 100e-6, RL=r) for r in (0.0200, 0.0215)]       # limit: 20.7 mOhm
    out.append(("a filter oscillates where its peak passes Vg^2/P",
                [Exact(b, comp, src=x).stable() for x in flt] == [False, True]))
    near("a very small filter leaves the loop gain alone",
         Exact(b, comp, src=InputFilter(1e-12, 1e-9, Rc=0.2)).Tv(s100)/Exact(b, comp).Tv(s100),
         1.0, 1e-4)
    near("a winding clamped to the rails, behind a filter: the same input current",
         Exact(f, src=InputFilter(1e-9, 1e-6, RL=1e-6)).Iin(), Exact(f).Iin(), 1e-4)
    refuses("a damping capacitor needs its resistor",
            lambda: InputFilter(10e-6, 100e-6, Cd=47e-6), "Rd")
    refuses("a filter in front of interleaved phases is refused",
            lambda: Exact(Buck(phases=2, **ex), src=flt[0]), "one phase")
    refuses("and so is a feedback point other than the load",
            lambda: Exact(b, comp, "first", src=flt[0]), "load voltage")
    refuses("a share of constant power lies between 0 and 1", lambda: Exact(b, cpl=1.5), "cpl")
    near("a load of constant power: the phase margin is read on the right branch",
         crossover(Exact(b, comp, cpl=1.0)), (5207.1, 69.171), (0.1, 1e-3))
    # Chapter 26: discontinuous conduction of buck and forward converters
    dio = dict(ex, diode=True)
    r = [Buck(**dict(dio, R=5.0/i)) for i in (0.7274, 0.7271)]
    near("both modes of a buck converter meet at the critical load",
         [r[0].ccm, r[1].ccm] + [x.Vc/Exact(x).Vc for x in r], (1, 0, 1, 1), 5e-4)
    r = [Forward(**dict(fw, R=5.0/i)) for i in (1.2795, 1.2730)]
    near("the exact model finds the orbit right below the critical load",
         [Exact(x).D for x in r], [x.D for x in r], 3e-4)
    r = [Exact(Buck(**dict(dio, Vg=6.25, R=50.0, mc=None, Se=x))) for x in (0.0, 5e3)]
    out.append(("an output close to the input runs away without a ramp",
                [e.stable() for e in r] == [False, True]))
    refuses("there is no refined model in discontinuous conduction",
            lambda: refined(Buck(**dict(dio, R=25.0)), s1), "refined")
    refuses("a packet shorter than blanking and delay is refused",
            lambda: pocket(Forward(**dict(fw, Vg=36.0, R=100.0)), s1), "blanking")
    refuses("a diode with interleaved phases is refused", lambda: Buck(phases=2, **dio),
            "one phase")
    refuses("a diode and a feedback point other than the load",
            lambda: Exact(Buck(**dio), comp, "first"), "load voltage")
    # Chapter 27: a current transformer, sensing on the secondary side, the bias supplies
    ctr = lambda L, **k: CurrentTransformer(N=100, L=L, VF=0.6, **k)
    f = Forward(ct=ctr(2e-3), **fw)
    z = 1.0 - (f.Sn + f.Sf)*np.exp(-(f.ton - f.td)/f.ct.tau(f.Ri))/(f.Sn + f.Sm + f.Se - f.Sd)
    near("the droop of a current transformer is a ramp of the wrong sign",
         (f.Vc/Exact(f).Vc, z), (1.0, Exact(f).multipliers().real.min()), 1e-3)
    near("a very large one leaves the converter alone",
         Exact(Forward(ct=ctr(1e3), **fw), cfw).gain_margin()[0],
         Forward(**fw).exact(cfw).gain_margin()[0], 2e-3)
    refuses("a current transformer that cannot reset is refused",
            lambda: Forward(ct=ctr(2e-3, Vz=0.7), **fw), "cannot reset")
    refuses("and so is one on the secondary side",
            lambda: Forward(ct=ctr(2e-3), side="secondary", **fw), "secondary")
    f = Forward(ct=ctr(2e-3), **dict(fw, R=1e4, sr=True, tsr=20e-9, rF=4e-3, VF=0.0))
    refuses("a current transformer cannot pass a negative current: no hand model",
            lambda: pocket(f, s1), "negative")
    f = Forward(ct=CurrentTransformer(N=100, L=2e-3, VF=0.6, sync=True),
                **dict(fw, R=1e4, sr=True, tsr=20e-9, rF=4e-3, VF=0.0))
    e = Exact(f)
    near("a transistor in the place of its diode passes it",
         [f.Vc, abs(pocket(f, s100)[0][0]/e.Gvc(s100)[0])], [e.Vc, 1.0], 5e-3)
    f = Forward(side="secondary", **dict(fw, Ri=0.07))
    near("sensed on the secondary side: the magnetizing ramp is not there",
         (f.Sm, f.Vc, abs(pocket(f, s1)[0][0])), (0.0, Exact(f).Vc, abs(Exact(f).Gvc(s1)[0])),
         0.02)
    p = PushPull(td=50e-9, Se=46e3, side="secondary", **dict(ct, Ri=0.075))
    out.append(("and nothing centers the flux of a push-pull converter",
                not Exact(p).stable() and Exact(PushPull(td=50e-9, Se=46e3, **ct)).stable()))
    near("a push-pull converter without a word on its winding's resistance",
         [Exact(PushPull(td=50e-9, Se=46e3, **dict(ct, Rw=x))).D for x in (0.0, 0.01)],
         2*[Exact(PushPull(td=50e-9, Se=46e3, **ct)).D], 1e-3)
    hk = dict(Vg=22.0, Vo=10.0, n=1.2, Lm=150e-6, C=10e-6, Rc=5e-3, R=200.0, C2=10e-6,
              Rc2=5e-3, R2=109.0, Fs=400e3, Ri=2.0, Se=80e3, Llk=2.5e-6, Rpri=0.3, Rsec=0.4,
              Ron=0.1, Rlo=0.1, VF=0.5, rF=0.2, td=50e-9, tb=100e-9, Dmax=0.6)
    b = Flybuck(**hk)
    e, s = Exact(b), 2j*np.pi*np.array([1e3, 20e3, 130e3])
    x = Flybuck(**dict(hk, Rpri=0.0, Rsec=0.0, Ron=0.0, Rlo=0.0, rF=0.0))
    near("flybuck: the isolated output voltage and the control voltage",
         (b.V2/e.V2, b.Vc/e.Vc, x.V2/Exact(x).V2), (1.0, 1.0, 1.0), 2e-3)
    near("flybuck: the hand model up to a third of the clock frequency",
         dB(pocket(b, s)[0]/e.Gvc(s)), 0.0, 0.5)
    refuses("flybuck: the regulated output is that of a buck converter",
            lambda: Flybuck(**dict(hk, Vo=24.0)), "below Vg")
    refuses("flybuck: the hand model needs a load on the isolated output",
            lambda: pocket(Flybuck(**dict(hk, R2=1e5)), s1), "Exact")
    f = Flyback(Vg=22.0, Vo=10.0, n=0.5, Lm=57e-6, C=10e-6, Rc=5e-3, R=200.0, Fs=400e3, Ri=2.0,
                Llk=0.6e-6, Rpri=0.4, Rsec=0.2, VF=0.5, rF=0.2, Rcl=20e3, Ccl=10e-9, td=50e-9,
                tb=100e-9, Dmax=0.6, n2=0.575, C2=10e-6, Rc2=5e-3, R2=115.0, Rsec2=0.3,
                VF2=0.5, rF2=0.2, Llk1=0.1e-6, Llk2=0.14e-6)
    e = Exact(f)
    near("a flyback converter with two outputs: both as one at low frequency",
         (abs(pocket(f, s100)[0][0]/e.Gvc(s100)[0]), f.V2/e.V2), (1.0, 1.0), 0.02)
    # the trip has to be the comparator's first crossing
    near("the example trips where the duty cycle says", Exact(Buck(**ex)).trips[0], 5/11*20e-6,
         1e-15)
    fast = dict(Vg=12.0, Vo=11.4, L=37.5e-6, C=0.22e-6, Rc=20e-3, R=10.0, Fs=50e3, Ri=0.1)
    refuses("a trip instant at which the sensed signal falls is refused",
            lambda: Exact(Buck(Se=0.0, **fast)), "not rising")
    refuses("and so is one that is not the first crossing",
            lambda: Exact(Buck(Se=0.0, **dict(fast, Vo=9.0, C=0.1e-6, R=20.0))), "already")
    # the ramp, the control voltage and the duty limit
    refuses("a ramp given twice is refused", lambda: Buck(**dict(ex, Vo=6.0, Se=0.0)), "twice")
    near("the control voltage is the same with the voltage loop closed",
         Exact(Buck(**ex), comp).Vc, 2.13016484, 1e-8)
    for name, make, D in (
            ("boost", lambda D: Boost(**dict(bo, Dmax=D)), (0.541, 0.542)),
            ("forward", lambda D: Forward(**dict(fw, Dmax=D)), (0.382, 0.383)),
            ("flyback", lambda D: Flyback(R=6.0, Dmax=D, Se=48e3, **dict(
                exf, Lm=60e-6, Llk=0.6e-6, C=220e-6, Rc=10e-3, Ri=0.25, Rpri=0.08, Rsec=0.02)),
             (0.464, 0.465))):
        refuses("hand model of the %s: a command beyond Dmax is refused" % name,
                lambda: pocket(make(D[0]), s1), "duty limit")
        out.append(("and one just below it is taken: %s" % name,
                    bool(np.isfinite(pocket(make(D[1]), s1)[0][0]))))
    refuses("an inductor cannot be negative", lambda: Buck(Lf=-1e-6, Cf=1e-4, **ex), "Lf")
    refuses("nor can a magnetizing inductance", lambda: Forward(**dict(fw, Lm=-250e-6)), "Lm")
    refuses("nor a clamp capacitor", lambda: Flyback(R=6.0, **dict(exf, Ccl=-1e-7)), "Ccl")
    refuses("a second stage without its inductor is refused", lambda: Buck(Cf=1e-4, **ex), "Lf")
    refuses("a ramp has to be a number", lambda: Buck(**dict(ex, mc=np.nan)), "finite")
    b, g = Buck(**ex), Exact(Buck(**ex), comp).gain_margin()[0]
    out.append(("a loop on its limit is not stable",
                [Exact(b, ([v*g*k for v in comp[0]], comp[1])).stable() for k in (0.999, 1.0)]
                == [True, False]))
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        pocket(FullBridge(td=50e-9, Se=46e3, Cb=22e-6, **dict(ct, Rpri=0.07)), s1)
    out.append(("a series capacitor that the hand model leaves out is flagged",
                len(told) == 1 and "series capacitor" in str(told[0].message)))
    a = ActiveClamp(Vg=22.0, Vo=5.0, n=0.5, L=6.8e-6, C=470e-6, Rc=8e-3, R=5e4, Fs=200e3,
                    Ri=0.14, Lm=250e-6, Ccl=100e-9, Cd=1e-6, Rd=39.0, Se=47e3, Llk=60e-9,
                    Rpri=0.05, Rw=0.02, Rcl=0.1, Rsec=3e-3, RL=5e-3, rF=4e-3, sr=True,
                    tsr=20e-9, td=50e-9, tb=150e-9, tdz=30e-9, Dmax=0.68)
    near("active clamp with transistors as rectifiers: the current that returns", a.D,
         Exact(a).D, 3e-5)
    c = Forward(**dict(fw, R=50.0)).circuit()    # 0.1 A: every current stops in every period
    x = np.zeros(c.m + 1)
    x[c.net.st.index("i1")], x[c.net.st.index("vC")] = 2.6e-8, 5.0
    out.append(("what rounding leaves of a current is not taken for a current",
                c.settle((0, 0, 0, 0), x)[0] == (0, 0, 0, 0)))
    # Chapter 28: the TL431 and the optocoupler
    h = Forward(**fw)
    refuses("TL431: a pin that would have to be above its supply",
            lambda: TL431(h, 100.0, 22e-9, kd=6.0), "above its supply")
    refuses("TL431: no voltage left for its cathode",
            lambda: TL431(h, 900.0, 22e-9, CTR=0.5), "no room")
    refuses("TL431: an output below its reference", lambda: TL431(
        Buck(**dict(ex, Vo=2.0)), 100.0, 22e-9), "not above the reference")
    refuses("TL431: a feed that is neither the output nor a voltage",
            lambda: TL431(h, 100.0, 22e-9, feed="aux"), "quiet supply")
    refuses("TL431: a crossover that the LED's own resistance does not allow",
            lambda: TL431.design(h, 60e3, 4670.0, CTR=1.5), "no RLED is small enough")
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        TL431(h, 170.0, 22e-9, CTR=0.5)          # cannot pull the pin all the way down
        TL431(h, 100.0, 22e-9, CTR=1.5, Rb=1e4)  # starves the TL431
    out.append(("TL431: an LED resistor that is too large, and a starved TL431, are flagged",
                len(told) == 2 and "at most" in str(told[0].message)
                and "smaller Rb" in str(told[1].message)))
    t = TL431.design(h, 12e3, 4670.0, CTR=1.5)
    near("TL431: the design crosses over where it was asked to",
         crossover(Exact(h, t.comp))[0], 12e3, 60.0)
    s = 2j*np.pi*np.array([200.0, 2e3, 2e4])
    T = Exact(h, t.comp).Tv(s)
    fast, slow, div, led = t.loops(T, s)
    near("TL431: the two paths add up, and either reading closes the same loop",
         [(fast + slow)/T, (1 + fast)*(1 + div)/(1 + T), (1 + slow)*(1 + led)/(1 + T)], 1.0,
         1e-12)
    h2 = Forward(Lf=0.22e-6, RLf=1e-3, Cf=100e-6, Rcf=2e-3, **fw)
    t, G = TL431(h2, 100.0, 22e-9, CTR=1.5), Exact(h2)
    a = t.kp/(1.0 + s/t.wo)                      # LED on the first capacitor, divider on the load
    near("TL431: the LED on the first of two capacitors is split feedback",
         Exact(h2, t.comp, sense=t.sense).Tv(s)/(a*(G.Gvc(s, at="first") + G.Gvc(s)*t.wz/s)),
         1.0, 1e-6)
    return out


if __name__ == "__main__":
    # the pocketbook's example: 11 V to 5 V, 5 A, 50 kHz, ramp for Q_p = 1 (m_c = 1.5)
    ex = dict(Vg=11.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=1.0, Fs=50e3, Ri=0.33, mc=1.5)
    b = Buck(**ex)
    comp = type2(wI=11941.13, wz=2857.40, wpc=125000.0)
    dB = lambda x: 20*np.log10(abs(x))
    print("f (kHz)   |Gvc| dB: pocket  refined    exact   |Gvg| dB: pocket  refined    exact")
    for f in (0.1, 1.0, 5.0, 20.0, 24.9, 40.0, 75.3):
        s = np.array([2j*np.pi*f*1e3])
        p, r, e = pocket(b, s), refined(b, s), Exact(b)
        print("%7.1f %17.2f %8.2f %8.2f %17.2f %8.2f %8.2f" % (
            f, dB(p[0][0]), dB(r[0][0]), dB(e.Gvc(s)[0]),
            dB(p[1][0]), dB(r[1][0]), dB(e.Gvg(s)[0])))
    e = Exact(b, comp)
    gm, fgm = e.gain_margin()
    half = np.array([1j*np.pi*b.Fs])
    print("multipliers:", _show(e.multipliers()))
    print("minimum ramp %.0f V/s (m_c = %.4f)" % (e.Se_min(), 1 + e.Se_min()/b.Sn))
    print("at Fs/2: Tv %.2f dB, Tm %.2f dB, Tstar %.2f dB" % (
        dB(e.Tv(half)[0]), dB(e.Tm(half)[0]), dB(e.Tstar(half)[0])))
    print("gain margin %.2f dB at %.1f kHz" % (dB(gm), fgm/1e3))
    e = Exact(Buck(td=1e-6, **ex), comp)         # the same with 1 us of turn-off delay
    print("with td = 1 us: gain margin %.2f dB, minimum ramp %.0f V/s" % (
        dB(e.gain_margin()[0]), e.Se_min()))
    # Chapter 16: a second stage of 1 uH and 100 uF behind the 400 uF capacitor, damped by
    # 220 uF in series with 0.1 Ohm; the compensator is the one above
    b2 = Buck(Lf=1e-6, RLf=3e-3, Cf=[100e-6, 220e-6], Rcf=[5e-3, 0.1], **ex)
    s = np.array([2j*np.pi*15e3])
    print("second stage, |vo/vc| at 15 kHz: pocket %.2f, refined %.2f, exact %.2f dB" % (
        dB(pocket(b2, s)[0][0]), dB(refined(b2, s)[0][0]), dB(Exact(b2).Gvc(s)[0])))
    for name, sense in (("the load", "load"), ("the first capacitor", "first"),
                        ("both (split)", ("split", 330e-6, 1.1))):
        gm, fgm = Exact(b2, comp, sense=sense).gain_margin()
        print("feedback from %s: gain margin %.2f dB at %.1f kHz" % (name, dB(gm), fgm/1e3))
    # Chapter 17: four of these converters in parallel on one output, clocks interleaved
    b4 = Buck(phases=4, **dict(ex, C=1600e-6, Rc=5e-3, R=0.25))
    e = Exact(b4, comp)
    gm, fgm = e.gain_margin()
    print("four interleaved phases: gain margin %.2f dB at %.2f kHz, minimum ramp %.0f V/s"
          % (dB(gm), fgm/1e3, e.Se_min()))
    # the same four on the same ramp, with inductors of +20, -20, 0 and 0 % and sense gains
    # of 0, 0, +5 and -5 %
    e = Exact(Buck(phases=4, **dict(ex, C=1600e-6, Rc=5e-3, R=0.25, mc=None, Se=b4.Se,
                                    L=[37.5e-6*x for x in (1.2, 0.8, 1.0, 1.0)],
                                    Ri=[0.33*x for x in (1.0, 1.0, 1.05, 0.95)])), comp)
    print("four unequal phases: %s A, gain margin %.2f dB" % (
        " ".join("%.2f" % x for x in e.currents()[0]), dB(e.gain_margin()[0])))
    # Chapter 18: two-switch forward, 22 V to 5 V, 10 A, 200 kHz, turns ratio 0.7
    fw = Forward(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.1,
                 Se=22e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5,
                 rF=0.01, td=50e-9, tb=150e-9, Dmax=0.48)
    e = Exact(fw, type2(wI=14800.0, wz=4670.0, wpc=266e3))
    gm, fgm = e.gain_margin()
    print("forward: duty cycle %.4f (by hand %.4f), commutation %.1f ns, Qp %.2f"
          % (e.D, fw.D, 1e9*e.tc, fw.Qp))
    print("forward: gain margin %.2f dB at %.1f kHz, largest multiplier %.4f"
          % (dB(gm), fgm/1e3, abs(e.multipliers()).max()))
    # Chapter 19: the same output stage behind an active-clamp primary, turns ratio 0.5
    ac = ActiveClamp(Vg=22.0, Vo=5.0, n=0.5, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3,
                     Ri=0.14, Lm=250e-6, Ccl=100e-9, Cd=1e-6, Rd=39.0, Se=47e3, Llk=60e-9,
                     Rpri=0.05, Rw=0.02, Rcl=0.1, Rsec=3e-3, RL=5e-3, VF=0.5, rF=0.01,
                     td=50e-9, tb=150e-9, tdz=30e-9, Dmax=0.68, Vsd=2.0, rsd=0.02)
    e = Exact(ac, type2(wI=17.6e3, wz=4670.0, wpc=266e3))
    gm, fgm = e.gain_margin()
    print("active clamp: duty cycle %.4f (by hand %.4f), clamp %.1f V, Qp %.2f, fr %.1f kHz"
          % (e.D, ac.D, ac.Vcl, ac.Qp, ac.fr/1e3))
    print("active clamp: gain margin %.2f dB at %.1f kHz, largest multiplier %.4f"
          % (dB(gm), fgm/1e3, abs(e.multipliers()).max()))
    # Chapter 20: the same output behind a push-pull and behind a phase-shifted full bridge
    ex20 = dict(Vg=22.0, Vo=5.0, n=0.375, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3,
                Ri=0.2, Lm=250e-6, Se=46e3, Llk=30e-9, Rw=0.02, Rsec=3e-3, RL=5e-3, VF=0.5,
                rF=0.01, td=50e-9, tb=150e-9, Vsd=2.0, rsd=0.02)
    comp = type2(wI=16.4e3, wz=4840.0, wpc=266e3)
    for name, c in (("push-pull", PushPull(Rpri=0.05, **ex20)),
                    ("phase-shifted bridge", FullBridge(Rpri=0.07, Lr=1e-6, shifted=True,
                                                        tdz=30e-9, **ex20))):
        e = Exact(c, comp)
        gm, fgm = e.gain_margin()
        print("%s: duty cycle %.4f (by hand %.4f), gain margin %.2f dB at %.1f kHz"
              % (name, e.D, c.D, dB(gm), fgm/1e3))
    # Chapter 21: the forward converter of Chapter 18 with GaN transistors as rectifiers
    ex21 = dict(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, Fs=200e3, Ri=0.1,
                Se=16e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, rF=4e-3,
                td=50e-9, tb=150e-9, Dmax=0.48, sr=True, tsr=20e-9, Vsd=2.0, rsd=0.02)
    comp = type2(wI=14.7e3, wz=4670.0, wpc=266e3)
    for name, R in (("10 A", 0.5), ("no load", 1e6)):
        fs = Forward(R=R, **ex21)
        e = Exact(fs, comp)
        print("forward, transistors as rectifiers, %s: D %.4f (by hand %.4f), gain margin "
              "%.2f dB" % (name, e.D, fs.D, dB(e.gain_margin()[0])))
    dev, cut = losses(Forward(R=0.5, **ex21).exact())
    print("forward, transistors as rectifiers, 10 A: %.2f W in their channels, %.2f W with "
          "gates off" % (dev["QF"][0] + dev["QW"][0], dev["QF"][1] + dev["QW"][1]))
    # Chapter 22: a boost converter from 22 V to 48 V and 2 A
    bo = Boost(Vg=22.0, Vo=48.0, L=47e-6, C=200e-6, Rc=12e-3, R=24.0, Fs=200e3, Ri=0.15,
               Se=57e3, RL=20e-3, Ron=25e-3, VF=0.6, rF=20e-3, td=50e-9, tb=150e-9)
    e = Exact(bo, type2(wI=810.0, wz=477.0, wpc=103e3))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("boost: duty cycle %.4f (by hand %.4f), RHP zero %.1f kHz, Kdc %.2f (exact %.2f)"
          % (e.D, bo.D, bo.wrz/(2e3*np.pi), bo.Kdc,
             abs(Exact(bo).Gvc(np.array([0.2j*np.pi]))[0])))
    print("boost: crossover %.2f kHz, phase margin %.1f deg, gain margin %.2f dB at %.1f kHz"
          % (fx/1e3, pmar, dB(gm), f/1e3))
    # Chapter 23: an inverting buck-boost converter from 22 V to -28 V and 1.5 A
    bb = BuckBoost(Vg=22.0, Vo=28.0, L=56e-6, C=150e-6, Rc=15e-3, R=28.0/1.5, Fs=200e3,
                   Ri=0.2, Se=70e3, RL=25e-3, Ron=25e-3, VF=0.6, rF=20e-3, td=50e-9,
                   tb=150e-9)
    e = Exact(bb, type2(wI=1206.0, wz=621.0, wpc=111e3))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("buck-boost: duty cycle %.4f (by hand %.4f), RHP zero %.1f kHz, Kdc %.2f "
          "(exact %.2f)" % (e.D, bb.D, bb.wrz/(2e3*np.pi), bb.Kdc,
                            abs(Exact(bb).Gvc(np.array([0.2j*np.pi]))[0])))
    print("buck-boost: crossover %.2f kHz, phase margin %.1f deg, gain margin %.2f dB "
          "at %.1f kHz" % (fx/1e3, pmar, dB(gm), f/1e3))
    # Chapter 24: two flyback converters from 22 V to 12 V and 2 A, A for continuous and
    # B for discontinuous conduction
    exf = dict(Vg=22.0, Vo=12.0, n=2/3, R=6.0, Fs=200e3, VF=0.5, rF=0.02, Rcl=1000.0,
               Ccl=100e-9, td=50e-9, tb=150e-9)
    fa = Flyback(Lm=60e-6, Llk=0.6e-6, C=220e-6, Rc=10e-3, Ri=0.25, Se=48e3, Rpri=0.08,
                 Rsec=0.02, **exf)
    e = Exact(fa, type2(wI=2790.0, wz=1237.0, wpc=130e3))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("flyback A: duty cycle %.4f (by hand %.4f), RHP zero %.1f kHz, Kdc %.2f (exact %.2f)"
          % (e.D, fa.D, fa.wrz/(2e3*np.pi), fa.Kdc,
             abs(Exact(fa).Gvc(np.array([0.2j*np.pi]))[0])))
    print("flyback A: crossover %.2f kHz, phase margin %.1f deg, gain margin %.2f dB at "
          "%.1f kHz" % (fx/1e3, pmar, dB(gm), f/1e3))
    fb = Flyback(Lm=8e-6, Llk=0.16e-6, C=330e-6, Rc=6.7e-3, Ri=0.15, Rpri=0.05, Rsec=0.01,
                 **exf)
    e = Exact(fb, type2(wI=4380.0, wz=1000.0, wpc=452e3))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("flyback B: discontinuous up to %.2f A, D %.4f (by hand %.4f), Kdc %.2f "
          "(exact %.2f)" % (fb.Iocrit, e.D, fb.D, fb.Kdc,
                            abs(Exact(fb).Gvc(np.array([0.2j*np.pi]))[0])))
    print("flyback B: crossover %.2f kHz, phase margin %.1f deg, gain margin %.2f dB "
          "(rule: %.2f dB)" % (fx/1e3, pmar, dB(gm), dB(fb.Fs/(np.pi*fx*(1.0 + e.D)))))
    # design C: the task of design A with a switch at either end of the primary and two
    # diodes that clamp the winding to the input rails; one secondary turn per primary turn
    fc = Flyback(Vg=22.0, Vo=12.0, n=1.0, R=6.0, Fs=200e3, Lm=36e-6, Llk=0.36e-6, C=220e-6,
                 Rc=10e-3, Ri=0.25, Se=45e3, Rpri=0.10, Rsec=0.02, VF=0.5, rF=0.02, td=50e-9,
                 tb=150e-9, kind="two")
    e = Exact(fc, type2(wI=4650.0, wz=1177.0, wpc=170e3))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("flyback C, two switches: duty cycle %.4f (by hand %.4f), %.2f W sent back to the "
          "input" % (e.D, fc.D, fc.Pret))
    print("flyback C: RHP zero %.1f kHz, Kdc %.2f (exact %.2f), crossover %.2f kHz, %.1f deg, "
          "%.2f dB" % (fc.wrz/(2e3*np.pi), fc.Kdc,
                       abs(Exact(fc).Gvc(np.array([0.2j*np.pi]))[0]), fx/1e3, pmar, dB(gm)))
    # Chapter 25: the converter of the first lines behind an input filter, without and with a
    # damping branch, and with a load of constant power
    b = Buck(Vg=11.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=1.0, Fs=50e3, Ri=0.33, mc=1.5)
    comp = type2(wI=11941.13, wz=2857.40, wpc=125000.0)
    e, s = Exact(b, comp), 2j*np.pi*np.array([100.0, 5e3])
    print("input: Vg^2/P %.2f Ohm; at 100 Hz and 5 kHz %.2f and %.2f Ohm, loop open %.2f and "
          "%.2f" % ((b.Vg/e.Iin(),) + tuple(abs(e.Zin(s))) + tuple(abs(e.Zin(s, closed=False)))))
    flt = [InputFilter(10e-6, 100e-6, RL=8e-3, Rc=5e-3, **k)
           for k in ({}, dict(Cd=47e-6, Rd=0.82))]
    print("behind 10 uH and 100 uF: peak %.2f Ohm, largest multiplier %.4f; damped: %.2f Ohm, "
          "%.4f" % tuple(v for x in flt for v in (
              x.peak()[0], abs(Exact(b, comp, src=x).multipliers()[0]))))
    e = Exact(b, comp, cpl=1.0)
    (fx, pmar), (low, gm, f) = crossover(e), e.gain_range()
    print("load of constant power: crossover %.2f kHz, %.1f deg, %.2f dB; lowest gain %.3f"
          % (fx/1e3, pmar, dB(gm), low))
    # Chapter 26: the same converter with a diode at 0.2 A, and the forward converter at 1 A
    b = Buck(Vg=11.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=25.0, Fs=50e3, Ri=0.33, mc=1.5,
             diode=True)
    e, s = Exact(b, comp), np.array([0.2j*np.pi])
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    print("diode, 0.2 A (boundary %.3f A): D %.4f (by hand %.4f), Kdc %.2f (exact %.2f)"
          % (b.Iocrit, e.D, b.D, b.Kdc, abs(e.Gvc(s)[0])))
    print("diode, 0.2 A: crossover %.2f kHz, %.1f deg, %.2f dB (rule: %.2f dB)"
          % (fx/1e3, pmar, dB(gm), dB(b.Fs/(np.pi*fx*(1.0 + b.D - 2.0*b.Vo/b.Vg)))))
    fw = Forward(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, R=5.0, Fs=200e3, Ri=0.1,
                 Se=22e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5,
                 rF=0.01, td=50e-9, tb=150e-9, Dmax=0.48)
    e = Exact(fw, type2(wI=14800.0, wz=4670.0, wpc=266e3))
    print("forward, 1 A (boundary %.2f A): D %.4f (by hand %.4f), Kdc %.2f (exact %.2f)"
          % (fw.Iocrit, e.D, fw.D, fw.Kdc, abs(e.Gvc(s)[0])))
    # Chapter 27: the forward converter with its controller on the secondary side, and the
    # flybuck converter that supplies this controller
    fw = Forward(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.1,
                 Se=29e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5,
                 rF=0.01, td=100e-9, tb=150e-9, Dmax=0.48,
                 ct=CurrentTransformer(N=100, L=2e-3, VF=0.6))
    e = Exact(fw, type2(wI=14800.0, wz=4670.0, wpc=266e3))
    print("forward, current transformer: droop %.1f kV/s, ramp for Qp = 1 %.1f kV/s, gain "
          "margin %.2f dB" % (fw.Sd/1e3, fw.ramp()/1e3, dB(e.gain_margin()[0])))
    fb = Flybuck(Vg=22.0, Vo=10.0, n=1.2, Lm=150e-6, C=10e-6, Rc=5e-3, R=200.0, C2=10e-6,
                 Rc2=5e-3, R2=109.0, Fs=400e3, Ri=2.0, Se=80e3, Llk=2.5e-6, Rpri=0.3, Rsec=0.4,
                 Ron=0.1, Rlo=0.1, VF=0.5, rF=0.2, td=50e-9, tb=100e-9, Dmax=0.6)
    e = Exact(fb, type2(wI=18.3e3, wz=12.6e3, wpc=1.26e6))
    print("flybuck: isolated output %.3f V (by hand %.3f) behind %.2f Ohm, secondary peak "
          "%.3f A" % (e.V2, fb.V2, fb.R12, fb.I2pk))
    (fx, pmar), (gm, f) = crossover(e), e.gain_margin()
    kap = (np.pi**2/4)*(fb.D**2 + (1.0 - fb.D)**2)
    print("flybuck: crossover %.2f kHz, %.1f deg, %.2f dB (rule: %.2f dB; of a buck: %.2f dB)"
          % (fx/1e3, pmar, dB(gm), dB(fb.Fs/(2*fx*kap*fb.Qp*fb.pulse)),
             dB(fb.Fs/(2*fx*kap*fb.Qp))))
    # Chapter 28: the forward converter of Chapter 18 with its controller on the primary side,
    # at both ends of the spread of its optocoupler
    for CTR, R in ((0.5, 0.5), (1.5, 2.0)):
        fw = Forward(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=940e-6, Rc=4e-3, R=R, Fs=200e3, Ri=0.1,
                     Se=22e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5,
                     rF=0.01, td=50e-9, tb=150e-9, Dmax=0.48)
        t = TL431(fw, RLED=39.0, C1=47e-9, CTR=CTR)
        e = Exact(fw, t.comp)
        print("TL431 and optocoupler, ratio %.1f, %.1f A: LED %.2f mA, crossover %.2f kHz, "
              "%.1f deg, %.2f dB" % ((CTR, 5.0/R, 1e3*t.IF, crossover(e)[0]/1e3, crossover(e)[1],
                                     dB(e.gain_margin()[0]))))
    done = _checks()
    failed = [what for what, ok in done if not ok]
    print("checks of guards and limits: %d of %d passed%s" % (
        len(done) - len(failed), len(done), "".join("\n  FAILED: " + x for x in failed)))
