"""
pcm_models.py

Small-signal models of converters with peak current-mode control: the buck converter,
with one or several phases and with or without a second filter stage, and the forward
converter with a reset winding, with two switches or with an active clamp, the push-pull
and full-bridge converters, with diodes or with transistors as rectifiers, the boost, the
inverting buck-boost and the flyback converter; of each of them behind an input filter or
with a load of constant power; with everything that stands between the current and the
comparator, a shunt with its inductance, filter and amplifier or a current transformer; of
the flybuck or flyback converter that supplies a controller on the secondary side; and of
the TL431 and the optocoupler that lead the error signal to a controller on
the primary side. For any of them, the worst case over the spread of its parts. Companion to
the pocketbook "Peak Current-Mode Control".

Scope: constant switching frequency, trailing-edge modulation (the clock turns the
switch on, the comparator turns it off), LC filter with capacitor ESR, resistive load.
The hand models are for continuous conduction, and those of the buck, the forward and the
flyback converter for discontinuous conduction as well; an exact model from a netlist
follows the converter into either. Symbols follow the pocketbook.

Buck(...) has ideal switches. Its options:
  RL         winding resistance per phase in ohms. Defaults to zero.
  Rsense     additional series resistance of a separate inline shunt per phase.
             Set this to zero for winding sensing. The shunt argument describes
             the sensing transfer function independently of the power path.
  td, tb     turn-off delay (comparator trips, the switch opens td later) and
             leading-edge blanking time, in seconds
  Lf, Cf     a second filter stage between the first capacitor and the load, with
             RLf the resistance of Lf and Rcf the ESR of Cf (Chapter 16). All converters
             below take one, except the Flybuck and a Flyback with two outputs
  C and Cf may each be a list of capacitors in parallel, Rc and Rcf then being the
  list of their ESRs. A damping branch is one more capacitor with a large ESR.
  (C is a list for Buck and Forward only; the other converters take one first capacitor.)
  phases     N phases with uncoupled inductors on one output capacitor, their clocks
             1/N of a period apart, all comparators on one control voltage (Chapter 17).
             L, Ri and the ramp are those of one phase, R is the load. L and Ri may each
             be a list with one value per phase. The hand models are for equal phases;
             for unequal ones with zero series resistance Exact gives currents(),
             multipliers(), stable() and gain_margin().
  Dmax       the controller's duty limit: the comparator has to trip before Dmax Ts after
             the clock. 1, the default, stands for a controller without one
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
             class that takes Dmax. The transformer's own limit, f.Dreset, is tested on
             the conduction: 0.5 with two switches, 1/(1 + nr) with a reset winding (kind
             and nr, below)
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
Both work for a Buck with one phase, a load of constant power for one with several phases as
well. To an input filter, which is slow against the clock, N equal phases look like one phase
with L/N and Ri/N.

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

Sensing the current (Chapter 27). Without more, the comparator gets Ri times the current. Every
converter above, and the Flybuck below, takes
  shunt      Shunt(Rs, Ls, RC, fa, place, ke): a resistor Rs with its own inductance Ls, a
             filter with the time constant RC, an amplifier with the bandwidth fa (a list for
             several poles; its gain follows from Ri/Rs). place says where: "switch" in the lead
             of the switch, "inductor" in line with the inductor, "low" under the lower switch
             of a Buck, whose valley current is held at the clock and continued with a ramp made
             from the voltages, ke times as steep as the true one
             Shunt.winding(L, Rw, RC, fa) is the resistance Rw of the inductor's own winding,
             behind a resistor and a capacitor across it
Vc, mcDp and Qp are then what is left of them behind the shunt, c.seen the part that the
comparator is shown of an error of the current, c.tbmin the blanking time that the spike of Ls
asks for, by hand, c.hand the converter without a shunt that the hand model works with. Rs itself
is not in the power stage: add it to Rpri, RL or Ron. For several phases place is "inductor".
In discontinuous conduction the hand model wants a signal that has settled at the next clock.
Forward, ActiveClamp, PushPull, FullBridge and Flyback take
  ct         a CurrentTransformer(N, L, VF, rF, Vz, sync, Rr, Vr, Cw): the current reaches the
             comparator through N turns of the inductance L, a diode with the drop VF (and rF)
             and the burden resistor N Ri; the clamp Vz resets the core while the switch is off.
             Its own magnetizing current makes the signal droop. Sd is the slope of the droop at
             the trip instant (V/s): the hand model takes it off the ramp, and ramp() adds it.
             tct is the time in which the core is empty, tback the time until it is at rest,
             which has to fit into the off-time. The diode blocks a negative
             current, as synchronous rectifiers make it at light load: then tneg is the time
             for which the sensed current is negative after the turn-on, and Vzmax the largest
             clamp voltage from which the core still comes back. With sync=True a transistor
             takes the diode's place, and the current passes both ways. In place of the clamp
             (Vz=None), or beside it, a resistor Rr across the winding, a supply Vr behind Rr or
             the capacitance Cw of the winding resets the core. Ict0 and Ict are its magnetizing
             current at the turn-on and at the turn-off, Vct the largest voltage in between

The controller on the secondary side (Chapter 28). Forward, ActiveClamp, PushPull and FullBridge
take
  side       "primary" (the default) or "secondary": the comparator sees the current of the
             output inductor, Ri is then volts per ampere of that current, and the magnetizing
             current is not in the signal. A push-pull or a bridge has nothing then that centers
             its flux: look at multipliers()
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
primary side: a TL431 at the output and an optocoupler across the barrier (Chapter 29).
t.comp goes into Exact(c, t.comp); t.kp, t.wz and t.wo are its gain, its zero and the pole of
the optocoupler; t.IF, t.IK and t.Vk say whether LED and TL431 have the current and the
voltage that they need, and t.RLmax is the largest LED resistor. TL431.design(c, fx, wz, ...)
finds RLED and C1 for a crossover. t.loops(T, s) splits a loop gain into its fast and slow
part and gives what an analyzer reads if only one of the two is broken. The transfer ratio
CTR is the one at the operating point: use the smallest and the largest.

Worst(build, nominal, limits, at) finds the worst case of a design over the spread of its
parts, over temperature and age, and over line and load (Chapter 30). build is your function
that makes converter and compensator from the values, nominal has the values, limits their
spreads, as factors, and at the operating points. w.report() prints for the margins, the
crossover and the output impedance the nominal value, the estimate by root-sum-square, the
worst corner and the parts that matter there; w.corner("gm") has the record of one corner,
w.back("gm") what a better part would bring, w.count() how many of all corners were computed.
SPREADS has the spreads that the chapter assumes, parts2(R2, C1, C2, R1=...) makes the Type II
compensator from its parts, which is what spreads; with gm=... it is the transconductance
amplifier of a real controller, and kd=... the divider between its output and the comparator
(Chapter 31).

Voltage loop closed: e = Exact(b, comp), comp = (numerator, denominator) of A(s).
The compensator acts on the load voltage. With a second stage, sense="first" lets it
act on the first capacitor's voltage. sense=("split", tau, k) is the network of
Chapter 16: a resistor R_h from the load and a capacitor C_h from the first capacitor,
joined in front of the compensator's input resistor R_1. The compensator then acts on
vs = (vo + s tau v1)/(k (1 + s tau/k)), with tau = R_h C_h and k = 1 + R_h/R_1 (k = 1
if left out): the load voltage at low frequency, the first capacitor's voltage above.
All three are there for every converter that takes a second stage.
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
frequencies between 10 Hz and 0.499 Fs (fmin and npts change that) and where the converter
rings by itself. margins(e) returns what a designer reads off: crossover frequency, phase
margin and gain margin in dB. If the loop gain crosses 0 dB several times, its phase margin is
the smallest of all of them. With a filter in front the loop gain looks healthy also when the
converter oscillates: look at e.stable().

With a second stage Vo is the dc voltage of the first capacitor (D Vg in a buck
converter); that of the load, Vload, is lower by RLf times the load current. c.Znet(s)
gives the impedances Z11, Z21 and Z22 of what the power stage feeds, and
e.output_ripple() the ripple of the first capacitor's voltage and of the load voltage.

What the script checks. It raises a ValueError that says why, and returns no number,
  - if an argument cannot be right: a value that has to be positive is not, or is no
    number, Vo is not below Vg in a buck converter, the lists of capacitors and of their
    ESRs differ in length, one half of a pair is missing, the ramp is given twice;
  - if the operating point does not exist as described: the comparator would trip
    inside the blanking time (the on-time is then pinned and there is no current loop),
    or later than the duty limit (the hand models test this as the exact ones do), or it
    would have tripped earlier in the period already, on the spike of a shunt for example,
    or the core of a forward converter or of a current transformer cannot reset;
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
Its last line counts the cases of _checks(): inputs that have to be refused or flagged,
and results that have to agree with a second way of getting them.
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
        if isinstance(v, _Net):                  # made by _behind
            continue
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


def _stages(c, Lf, RLf, Cf, Rcf):
    """What the power stage feeds: its output capacitor and the load, or a second filter stage
    between the two (Chapters 16 and 24). Vo is the dc voltage of the first capacitor, Vload
    that of the load, Io the current that the stage delivers; Rdc loads it at dc, and Cdc is
    all the capacitance behind it."""
    _stage2(Lf, RLf, Cf, Rcf)
    c.Lf, c.RLf, c.Cf, c.Rcf = Lf, RLf, Cf, Rcf
    c.bank1, c.bank2 = _bank(c.C, c.Rc), None if Lf is None else _bank(Cf, Rcf)
    c.Rdc = c.R + (RLf if Lf is not None else 0.0)
    c.Cdc = float(sum(x for x, _ in c.bank1 + (c.bank2 or [])))
    c.Vload = c.Vo if Lf is None else c.Vo*c.R/c.Rdc
    c.Io = c.Vo/c.Rdc


def _beyond(Z, at, Gvc, Gvg, Zo):
    """The responses of a power stage that feeds the impedance Z11, carried on to the load. A
    second stage changes nothing else (Chapter 16): the stage sees the voltage of the first
    capacitor, and the load gets the part Z21/Z11 of it. Z: (Z11, Z21, Z22) of Znet."""
    Z11, Z21, Z22 = Z
    if Z21 is Z11:                               # one stage: one node
        return Gvc, Gvg, Zo
    h = Z21/Z11
    if at == "first":
        return Gvc, Gvg, h*Zo
    return h*Gvc, h*Gvg, Z22 - h*h*(Z11 - Zo)


def _feedback(sense):
    """The point at which the compensator is connected: "load", "first", or ("split", tau, k)."""
    if isinstance(sense, str) and sense in ("load", "first"):
        return sense
    if not isinstance(sense, str) and len(sense) in (2, 3) and sense[0] == "split":
        tau, k = float(sense[1]), float(sense[2]) if len(sense) > 2 else 1.0
        if tau > 0.0 and k >= 1.0 and np.isfinite(tau*k):
            return ("split", tau, k)
        raise ValueError("split feedback needs tau = Rh Ch above zero and k = 1 + Rh/R1, 1 or "
                         "more (got %r)" % (sense,))
    raise ValueError('sense is "load", "first" (the first output capacitor) or ("split", tau, k) '
                     '(got %r)' % (sense,))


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
    so when it is used, and one with a shunt when the shunt has been reckoned in."""
    c.Qp = 1.0/(np.pi*(m - 0.5)) if m != 0.5 else np.inf
    c._damp = (name, m, False)
    if given and getattr(c, "shunt", None) is None:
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
    RL and Rsense are per-phase winding and independent inline shunt resistances
    in ohms. Nonzero series resistance requires equal phases in Exact.
    Lf, RLf, Cf, Rcf: second filter stage (inductor, its resistance, capacitor, its ESR).
    phases: number of interleaved phases; L, Ri and the ramp belong to one phase. L and Ri
    may each be a list with one value per phase: Exact then follows the unequal phases
    (currents(), multipliers(), stable(), gain_margin()), and the hand values are those of
    the equal phase that gives the same sums, N/sum(1/L) and N/sum(1/Ri). The ramp is one
    slope for all phases: with unequal phases give it as Se (mc would refer to that equal
    phase).
    Dmax: the controller's duty limit; the comparator has to trip before Dmax Ts.
    shunt: a Shunt, what stands between the current and the comparator (Chapter 27).
    ramp(Qp): the ramp Se for a wanted Q_p, with what the shunt adds to it or takes away.
    diode: the lower switch conducts one way only, a diode or a transistor that is turned off
    when its current reaches zero (one phase; Chapter 26). Below the load current Iocrit the
    inductor current then stops in every period: ccm is False, D and ton (duty cycle of the
    switch, on-time), Ds (part of the period in which the current falls), Ipk and Vc are the
    operating point, and kpk, Gp, geq, Kdc, wp and tlag the constants of the hand model."""

    def __init__(self, Vg, Vo, L, C, Rc, R, Fs, Ri, Se=None, mc=None, td=0.0, tb=0.0,
                 Lf=None, RLf=0.0, Cf=None, Rcf=0.0, phases=1, diode=False, Dmax=1.0,
                 shunt=None, RL=0.0, Rsense=0.0):
        kw, self.tf, self.shunt = _args(locals()), 0.0, shunt
        if phases != int(phases) or phases < 1:
            raise ValueError("phases must be a whole number, 1 or more (got %r)" % (phases,))
        self.N = N = int(phases)                 # L, Ri and the ramp are those of one phase
        Ls, Ris = (np.atleast_1d(np.asarray(v, dtype=float)) for v in (L, Ri))
        for name, v in (("L", Ls), ("Ri", Ris)):
            if v.size not in (1, N):
                raise ValueError("%s: one value for all phases or one for each of the %d"
                                 % (name, N))
        _need(Vg=Vg, Vo=Vo, L=Ls, R=R, Fs=Fs, Ri=Ris, Dmax=Dmax)
        _one(RL=RL, Rsense=Rsense)
        _nonneg(td=td, tb=tb, RL=RL, Rsense=Rsense)
        if Dmax > 1.0:
            raise ValueError("Dmax is a part of the period, 1 or less (got %g)" % Dmax)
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
        self.td, self.tb, self.Dmax = td, tb, Dmax
        _stages(self, Lf, RLf, Cf, Rcf)
        self.RL, self.Rsense = RL, Rsense
        self.Rseries = r = RL + Rsense
        vL = Vo + r*self.Io/N
        if vL >= Vg:
            raise ValueError("The input voltage cannot support the requested load and the "
                             "series drop across the buck inductor and sense resistor")
        self.D = vL/Vg
        self.Dp = 1.0 - self.D
        self.Sn = Ri*(Vg - vL)/L                 # on-time slope at the mean phase current
        self.Sf = Ri*vL/L                        # off-time slope (magnitude), V/s
        self.Se = (mc - 1.0)*self.Sn if mc is not None else (Se or 0.0)
        self.mc = 1.0 + self.Se/self.Sn
        self.mcDp = self.mc*self.Dp              # m_c D' = (Sn + Se)/(Sn + Sf)
        self.eps = r*(self.mcDp - 0.5 + td/self.Ts)*self.Ts/L
        self.dIL = vL*self.Dp*self.Ts/L          # ripple of iL while it never stops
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
            _triangle(self, Vg - Vo, r, Vo, r, L)
            _packet(self)
        _behind(self, shunt, kw)

    def ramp(self, Qp=1.0):
        """External ramp slope in V/s for which the current loop has this Q_p."""
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf) - self.Sn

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

    def netlist(self, comp=None, src=None, cpl=0.0, sense="load"):
        """The converter as a solved Circuit, for Chapter 25 (its input impedance, a filter src
        in front of it, a load of constant power) and with a diode as its lower switch. For
        one phase."""
        if self.N > 1:
            raise ValueError("this is worked out for one phase: for N equal phases take the "
                             "equivalent one, a Buck with L/N, Ri/N, RL/N and Rsense/N")
        vref = self.Vload
        Io = vref/self.R
        net, guess = Net(), {"iL": Io - self.dIL/2.0 if self.ccm else 0.0}
        _source(net, src, guess, self.Vg, self.Vo*Io)
        net.Q("in", "x", "Q1")
        if self.diode:
            net.D("0", "x", "D2")
        else:
            net.Q("x", "0", "Q2")
        a = _feeds(self)
        net.L("x", a, self.L, "iL", r=self.Rseries)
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
        c = Circuit(net, prog, g0, self.Ts, self.Ri, _where(self, "Q1", "iL"), self.Vg, vref,
                    Se=self.Se, tb=self.tb, **_net_of(self), Dmax=min(self.Dmax, 0.99),
                    guess=guess, Vc0=self.Vc, first=_first(self))
        if self.diode:
            c.ptol = 1e-8                        # see Forward.circuit
        c = _mode_of(c.solve(), self.td, "D2") if self.diode else c.solve()
        return c.close(comp, sense) if comp is not None else c


def type2(wI, wz, wpc):
    """Type II compensator A(s) = wI (1 + s/wz) / (s (1 + s/wpc)), as (num, den)."""
    return [wI/wz, wI], [1.0/wpc, 1.0, 0.0]


def A_of_s(comp, s):
    return np.polyval(comp[0], s)/np.polyval(comp[1], s)


# ---------------------------------------------------------------- closed-form models
def _settling(c, s):
    """What a network behind a current that never stops (place "inductor") shows of a change of
    that current at the frequency s, against what it shows of the ripple (c.seen). The part of
    the current that the comparator sets moves in steps, one at every trip, and the network has
    the period in between to follow it: Hd. The part that the voltages set moves all the time: H.
    Returns Hd/seen, and what the difference of the two adds to m_c D' in 1/Rx."""
    if getattr(c, "follow", None) is None:
        return 1.0, 0.0
    seen, T, lead, lags, late = c.follow
    s = np.asarray(s, dtype=complex)
    s = np.where(s == 0, 1e-3j, s)
    F, G, H, J = _chain(lead, lags)
    Phi, I = expm(F*T), np.eye(len(lags))
    Gam, x = np.linalg.solve(F, (Phi - I) @ G), np.exp(-s*T)
    if len(lags) == 1:
        Hd = J + H[0]*Gam[0]/(1.0 - Phi[0, 0]*x)
    else:
        Hd = np.reshape([J + H @ np.linalg.solve(I - Phi*v, Gam) for v in np.ravel(x)], np.shape(x))
    Hs, He = 1.0 + s*lead, _he(s*T)
    for tau in lags:
        Hs = Hs/(1.0 + s*tau)
    return Hd/seen, ((He*Hd - Hs)/seen - He + 1.0)/(s*T) - late/T


def _one_line(b, s, beta_r, beta_f, theta, at):
    """iL (He + s Ts mcD') = e^(-s td) vc/Ri + gx vg - v1/Rx,  with the filter as a two-port.
    theta Ts/L is what the turn-off delay adds to gx and to 1/Rx."""
    s = np.asarray(s, dtype=complex)
    Z11, Z21, Z22 = b.Znet(s)
    shown, more = _settling(b, s)
    den = b.He(s)*shown + s*b.Ts*b.mcDp
    L, Ri = b.L/b.N, b.Ri/b.N                    # N phases: the sum of their currents
    inv_Rx = (b.Ts/L)*(b.mcDp - beta_r + theta + more)
    gx = (b.Ts/L)*(b.D*b.mcDp - beta_f + theta)
    if getattr(b, "ramped", None) is not None:   # place "low": a ramp made from the voltages
        gx, inv_Rx = gx - b.ramped[0], inv_Rx - b.ramped[0] + b.ramped[1]
    q = den + Z11*inv_Rx + b.eps                 # eps: what losses add (Chapter 18)
    lag = np.exp(-s*b.td)                        # (tf, a lag of the signal, does not delay vc)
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
    more = lambda i: 0.5*i*(up(i) + down(i))/Ts - c.Io
    top, most = 1.02*c.dIL, 2.0*V1/r1 if r1 > 0 else np.inf     # r1 leaves no more than that
    while top < most and more(top) < 0.0:
        top *= 2.0
    c.Ipk = i = brentq(more, 0.0, min(top, (1.0 - 1e-9)*most), xtol=1e-15, rtol=1e-14)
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
    gl = 1.0/c.Rdc + c.Gp
    c.Kdc, c.wp = c.kpk*c.gvc/gl*c.R/c.Rdc, gl/c.Cdc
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


# ---------------------------------------------------------------- Chapter 27: sensing the current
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
              the drop with which it conducts while its gate is off
    Other ways to reset the core, alone (Vz=None) or together with the clamp:
      Rr      a resistor across the winding
      Vr, Rr  a supply Vr behind the resistor Rr, which drives the core below zero (the diode
              then sits in the ground lead of the winding)
      Cw      the capacitance of the winding and of what is connected to it: the core swings
              back by itself, in half a period of the resonance with L (Rr is then what damps
              the resonance)"""

    def __init__(self, N, L, VF=0.5, rF=0.0, Vz=10.0, sync=False, Rr=None, Vr=0.0, Cw=0.0):
        _need(N=N, L=L)
        _nonneg(VF=VF, rF=rF, Vr=Vr, Cw=Cw)
        if Vz is not None:
            _need(Vz=Vz)
        if Rr is not None:
            _need(Rr=Rr)
        if Vz is None and Rr is None and Cw == 0:
            raise ValueError("nothing resets the core: give a clamp Vz, a resistor Rr or the "
                             "capacitance Cw of the winding")
        if Vr and (Rr is None or sync):
            raise ValueError("a supply Vr resets the core through a resistor Rr, with a diode "
                             "in the ground lead (sync=False)")
        if Vr and Vz is not None and Vr >= Vz:
            raise ValueError("the reset supply Vr = %g V would stand at the clamp Vz = %g V all "
                             "the time: Vz=None, or a higher clamp" % (Vr, Vz))
        self.N, self.L, self.VF, self.rF, self.Vz, self.sync = N, L, VF, rF, Vz, bool(sync)
        self.Rr, self.Vr, self.Cw = Rr, Vr, Cw
        self.Von = 0.0 if sync else VF           # what is lost on the way to the burden

    def _load(self, Ri):
        """Conductance that the winding sees during the pulse, and the burden's part of it."""
        g = 1.0/(self.N*Ri + self.rF)
        return g + (1.0/self.Rr if self.Rr and not self.Vr else 0.0), g

    def tau(self, Ri):
        return self.L*self._load(Ri)[0]

    def signal(self, Ri, i0, m, t, im0=0.0):
        """Voltage of the burden resistor at the time t after a transistor has closed on the
        primary current i0, which then rises with m amperes per second. im0: magnetizing
        current of the core at the turn-on, in the winding of N turns."""
        (G, g), Rb, tau = self._load(Ri), self.N*Ri, self.tau(Ri)
        E = np.exp(-t/tau)
        v = ((i0/self.N + self.Von*g - im0)*E + m*tau/self.N*(1.0 - E))/G
        return Rb*g*(v - self.Von)

    def slope(self, Ri, m, vb):
        """Slope of that voltage when it is vb."""
        (G, g), Rb = self._load(Ri), self.N*Ri
        return Rb*g/G*(m/self.N - (vb/(Rb*g) + self.Von)/self.L)

    def reset(self, Ri, im, Toff):
        """The off-time: magnetizing current at its end if it begins with im, the time in which
        the core is empty for the first time, and the largest voltage across the winding."""
        L, lim = self.L, np.inf if self.Vz is None else self.Vz
        if self._decays():
            R = self.Rr + (self.N*Ri if self.Vr else 0.0)     # towards -Vr/R, time constant L/R
            top, t, i = self.Vr + R*im, 0.0, im
            if top > lim:                        # first the clamp
                i = max((lim - self.Vr)/R, 0.0)
                t = L*(im - i)/lim
            if t >= Toff:
                return im - lim*Toff/L, L*im/lim, lim
            tz = t + L/R*np.log1p(R*i/self.Vr) if self.Vr and i > 0 else (np.inf if i > 0 else 0.0)
            return (i + self.Vr/R)*np.exp(-(Toff - t)*R/L) - self.Vr/R, tz, min(abs(top), lim)
        if self.Cw > 0:                          # it swings back
            t, i, top = self._swing(im)
            if t >= Toff:
                return i, t, top
            G, g = self._load(Ri)                # then through the diode back towards zero
            i = min(self.VF*g - (self.VF*g - i)*np.exp(-(Toff - t)/(G*L)), 0.0)
            return i, t, top
        return max(im - lim*Toff/L, 0.0), L*im/lim, lim

    def _decays(self):
        """Does the resistor empty the core, or does the winding swing with its capacitance?"""
        return self.Rr is not None and bool(
            self.Vr or self.Cw == 0 or self.Rr < 0.7*np.sqrt(self.L/self.Cw))

    def _swing(self, im):
        """The winding and its capacitance, left alone with the current im: the time until the
        voltage is back at zero, the current of the core then, which has changed its sign, and
        the largest voltage. A resistor takes a part away, and a clamp cuts the swing."""
        L, z, lim = self.L, np.sqrt(self.L/self.Cw), np.inf if self.Vz is None else self.Vz
        d = 0.5*z/self.Rr if self.Rr else 0.0
        q = np.sqrt(1.0 - d*d)
        w, keep = q/np.sqrt(L*self.Cw), lambda angle: np.exp(-angle*d/q)
        top = im*z*keep(np.arccos(d))
        if top <= lim:                           # half a period
            return np.pi/w, -im*keep(np.pi), top
        return 0.5*np.pi/w + L*im/lim, -lim/z*keep(0.5*np.pi), lim   # to the clamp, and back

    def back(self, Ri, im):
        """The time after the turn-off in which the core comes to rest if it was at im: through
        the clamp; or by its own swing, and then back from the other side with nothing but the
        diode's drop; or, with a resistor or a supply, in five time constants. If the off-time
        is shorter, the core remembers the last pulse."""
        if self._decays():
            return 5.0*self.L/(self.Rr + (self.N*Ri if self.Vr else 0.0))
        if self.Cw > 0:
            t, i, _ = self._swing(im)
            return t + self.L*abs(i)/self.VF if self.VF > 0 else np.inf
        return self.L*im/self.Vz

    def steady(self, Ri, i0, m, ton, Toff):
        """Magnetizing current at the turn-on and at the turn-off of every period."""
        a = 0.0
        for _ in range(200):
            b = (i0 + m*ton)/self.N - self._drawn(Ri, i0, m, ton, a)
            a, last = self.reset(Ri, b, Toff)[0], a
            if abs(a - last) <= 1e-12*(abs(b) + 1e-12):
                break
        return a, b

    def _drawn(self, Ri, i0, m, t, im0):
        """Current that leaves the winding: to the burden and into a resistor across it."""
        (G, g), vb = self._load(Ri), self.signal(Ri, i0, m, t, im0)
        v = vb/(self.N*Ri*g) + self.Von
        return v*G - self.Von*g

    def _net(self, net, sense, Ri, guess):
        """Puts itself between the sources of the sensed transistors and the return, and gives
        what the comparator then sees: the current of the burden resistor times N."""
        names, p = [name for name, _ in sense], net._n("ct_p")
        for d in net.dev:
            if d["name"] in names:               # (0.1 mOhm: a reverse current through two
                d["a"], d["r"] = p, max(d["r"], 1e-4)        # ideal devices has no answer)
        net.W("ct_p", "0", 1.0, name="Wct", core="ct_c")
        net.L("ct_c", "0", self.L/self.N**2, "ict")
        a, b = ("ct_b", "ct_2") if self.Vr else ("ct_1", "0")        # the ends of the winding
        net.W(a, b, self.N, name="Wcs", core="ct_c")
        if self.sync:                            # Circuit makes its gate signal
            net.Q("ct_b", "ct_1", "Dct", ron=max(self.rF, 1e-3), vsd=self.VF)
        elif self.Vr:
            net.D("0", "ct_2", "Dct", vf=self.VF, rf=self.rF)
            net.V("ct_v", "0", one=self.Vr)
        else:
            net.D("ct_1", "ct_b", "Dct", vf=self.VF, rf=self.rF)
        net.R("ct_b", "0", self.N*Ri, "Rb")
        if self.Vz is not None:
            net.D(b, a, "Dz", vf=self.Vz, rf=10.0 if self.Cw > 0 else 0.0)   # (across Cw)
        if self.Rr is not None:
            net.R("ct_v" if self.Vr else a, b, self.Rr, "Rr")
        if self.Cw > 0:
            net.C(a, b, self.Cw, "vct")
            guess["vct"] = 0.0
        guess["ict"] = 0.0
        return [("Rb", float(self.N))]


class Shunt:
    """What stands between the current and the comparator (Chapter 27): a resistor Rs with its own
    inductance Ls, an RC filter with the time constant RC, and an amplifier. It is given to a
    converter as shunt=...; Ri stays the volts per ampere at the comparator, and the gain of the
    amplifier follows from it: gain(Ri) = Ri/Rs.
      place  "switch": in the lead of the switch. The signal starts from zero in every period.
             "inductor": in line with the inductor. The signal never stops.
             "low": under the lower switch of a synchronous buck converter. What is there at the
             clock is held, and a ramp made from the voltages takes the place of the on-slope.
      fa     bandwidth of the amplifier in Hz (-3 dB), or a list with one entry for every pole
      ke     place "low": slope of the ramp against the true on-slope (1 is right)
    lead = Ls/Rs is the time by which the inductance puts the signal ahead of the current, lags
    are the time constants that hold it back, and late = sum(lags) - lead is what is left: the
    comparator reads the current as it was late seconds ago."""

    def __init__(self, Rs, Ls=0.0, RC=0.0, fa=None, place="switch", ke=1.0):
        _need(Rs=Rs, ke=ke)
        _nonneg(Ls=Ls, RC=RC)
        poles = [] if fa is None else [float(x) for x in np.atleast_1d(fa)]
        if poles:
            _need(fa=np.array(poles))
        if place not in ("switch", "inductor", "low"):
            raise ValueError('place is "switch", "inductor" or "low": the lead of the switch, in '
                             "line with the inductor, or under the lower switch (got %r)"
                             % (place,))
        self.Rs, self.Ls, self.RC, self.fa, self.place, self.ke = Rs, Ls, RC, fa, place, ke
        self.lead = Ls/Rs
        self.lags = sorted(([RC] if RC > 0 else []) + [1.0/(2.0*np.pi*x) for x in poles],
                           reverse=True)
        self.late = sum(self.lags) - self.lead

    @classmethod
    def winding(cls, L, Rw, RC, fa=None):
        """The winding resistance Rw of the inductor L in the place of a shunt, with a resistor
        and a capacitor across the inductor (time constant RC). For the comparator it is a shunt
        in line whose inductance is the inductor itself."""
        return cls(Rw, Ls=L, RC=RC, fa=fa, place="inductor")

    def gain(self, Ri):
        return Ri/self.Rs


def _chain(lead, lags):
    """(1 + s lead)/((1 + s lag1)(1 + s lag2)...) as z' = F z + G w, v = H z + J w. Without a lag
    it has no such form, and v = w + lead dw/dt."""
    n = len(lags)
    F, G, H, J = np.zeros((n, n)), np.zeros(n), np.zeros(n), 1.0
    for j, tau in enumerate(lags):               # the input of a stage: H z + J w so far
        F[j] = H/tau
        F[j, j] -= 1.0/tau
        G[j] = J/tau
        k = lead/tau if j == 0 else 0.0          # the first stage takes the lead with it
        H, J = k*H, k*J
        H[j] += 1.0 - k
    return F, G, H, J


def _chainrun(F, G, z, a, b, t):
    """The states of a chain after the time t with the input a + b t, from z on; exact."""
    n = len(z)
    M = np.zeros((n + 2, n + 2))
    M[:n, :n], M[:n, n], M[n, n + 1] = F, G, 1.0
    return (expm(M*t) @ np.concatenate([z, [a, b]]))[:n]


def _seen(lead, lags, w0, up, t1, ton=None, T=None, down=None):
    """What a comparator behind such a chain gets of a signal w that rises by up volts per
    second from w0. Returns, at the trip t1 after the turn-on: the signal, its slope, and the
    part of an error of the current that it shows. T None: w starts from nothing at every
    turn-on. Else w falls with down after ton, never stops, and the error is one that changes its
    sign in every period (the pattern of a current loop on its limit). Last, the states of the
    chain at the turn-on."""
    if not lags:
        return w0 + up*(t1 + lead), up, 1.0, np.zeros(0)
    F, G, H, J = _chain(lead, lags)
    n, go = len(lags), lambda *a: _chainrun(F, G, *a)
    O, I = np.zeros(n), np.eye(n)
    if T is None:
        z0, x0 = O, O                            # nothing is left of the period before
        x1 = go(O, 1.0, 0.0, t1)
    else:
        Phi = expm(F*T)
        zT = go(go(O, w0, up, ton), w0 + up*ton, -down, T - ton)
        z0 = np.linalg.solve(I - Phi, zT)
        x0 = -np.linalg.solve(I + Phi, go(O, 1.0, 0.0, T))
        x1 = go(x0, 1.0, 0.0, T)
    z = go(z0, w0, up, t1)
    w = w0 + up*t1
    return H @ z + J*w, H @ (F @ z + G*w) + J*up, H @ x1 + J, z0


def _spike(chain, w0, up, t1, Se, Vc):
    """The inductance of a shunt in the lead of the switch turns the edge of the current into a
    spike. The blanking time that the comparator needs because of it: up to the last instant
    before t1 at which signal and ramp together are at the control voltage Vc."""
    lead, lags = chain
    if not lags or lead <= lags[0]:
        return 0.0                               # no spike, or one without a width
    over = lambda t: _seen(lead, lags, w0, up, t)[0] + Se*t - Vc
    ts = np.linspace(0.0, 0.98*t1, 200)
    hit = [k for k, t in enumerate(ts) if over(t) >= 0.0]
    if not hit:
        return 0.0
    k = hit[-1]
    return float(ts[-1] if k == len(ts) - 1 else brentq(over, ts[k], ts[k + 1], xtol=1e-13))


class _Net(float):
    """A lag that may be negative: the signal is ahead of the current."""


def _where(c, switch, inductor):
    """What the comparator of c is connected to, for a Circuit: [(element, weight)]."""
    place = "switch" if c.shunt is None else c.shunt.place
    if place == "low":
        return [("Q2", -1.0)]
    return [(inductor if place == "inductor" else switch, 1.0)]


def _net_of(c):
    """What lies between the current and the comparator of c, for a Circuit."""
    if c.shunt is None:
        return dict(tf=c.tf)
    return dict(tf=c.shunt, z0=getattr(c, "z0", None), tspike=getattr(c, "tbmin", 0.0))


def _args(d):
    """The arguments of a constructor, from its locals()."""
    return {k: v for k, v in d.items() if k not in ("self", "__class__", "args", "kw", "shunt")}


def _behind(c, shunt, kw):
    """Puts the shunt into the converter c, whose hand values have been worked out without it.
    The attributes then are what the comparator gets: Vc, mcDp, Qp and what follows from them.
    c.seen is the part of an error of the current that it is shown, and c.hand the converter
    without a shunt that the hand models take in the place of c: with the gain Ri seen, with a
    ramp that makes up for what the filter has not settled, and with the lag late."""
    c.shunt, c.hand = shunt, None
    if shunt is None:
        return
    buck, prim = isinstance(c, Buck), getattr(c, "side", "primary") == "primary"
    if not isinstance(shunt, Shunt):
        raise ValueError("shunt is a Shunt(...) (got %r)" % (shunt,))
    if getattr(c, "ct", None) is not None or kw.get("tf"):
        raise ValueError("give the filter with the shunt, Shunt(..., RC=...), and not a tf or a "
                         "current transformer beside it")
    if shunt.place == "low" and not (buck and not c.diode and c.N == 1):
        raise ValueError('place="low" is for one phase of a synchronous buck converter')
    if shunt.place == "inductor" and not (buck or isinstance(c, Boost) or not prim):
        raise ValueError('place="inductor" is for an inductor on the side where the current is '
                         'sensed: give side="secondary" with it' if hasattr(c, "side") and not
                         isinstance(c, Flyback) else 'this converter has no inductor whose current '
                         'could be sensed all the time: place="switch"')
    if shunt.place == "switch" and not prim:
        raise ValueError('on the secondary side the shunt is in line with the inductor: '
                         'place="inductor"')
    if shunt.place == "inductor" and buck and c.N > 1 and not shunt.lags:
        raise ValueError("several phases: give the shunt its filter or its amplifier (RC or fa)")
    if shunt.place == "switch" and buck and c.N > 1:
        raise ValueError("several phases with their shunts in the leads of the switches: take the "
                         "equivalent phase, a Buck with L/N and Ri/N")
    Ri, Se, T, td = c.Ri, c.Se, getattr(c, "TL", c.Ts), c.td
    Rs = Ri if prim or buck else c.Rs            # volts per ampere of the current that is sensed
    ton = c.ton if hasattr(c, "ton") and not isinstance(c, PushPull) else c.D*c.Ts
    top = c.Ip if prim and hasattr(c, "Ip") else c.Ipk
    up, t1 = c.Sn + getattr(c, "Sm", 0.0), max(ton - td, 0.0)
    w0, off, ccm = Rs*top - up*ton, T - ton, getattr(c, "ccm", True)
    chain, late, slow = (shunt.lead, shunt.lags), shunt.late, False
    if shunt.place == "low":                     # the valley, late by the lags; then the ramp
        v, _, seen, _ = _seen(*chain, Rs*top, -c.Sf, off)
        F, G, H, _ = _chain(*chain)
        z0 = np.append(_chainrun(F, G, np.zeros(len(G)), Rs*top, -c.Sf, off), v)
        v, S, late = v + shunt.ke*c.Sn*t1, shunt.ke*c.Sn, 0.0
        if Rs*top*(H @ expm(F*off) @ G) > 0.03*(S + Se):
            _warn("the amplifier is too slow for a sample of the valley: the off-time is only "
                  "%.1f of its time constants. Its output then depends on the instant at which "
                  "the off-time has begun, which the hand model leaves out: use Exact"
                  % (off/sum(shunt.lags)))
    elif shunt.place == "inductor" and ccm:
        v, S, seen, z0 = _seen(*chain, w0, up, t1, ton, T, c.Sf)
        # the network follows a slow change of the current in full, the ripple only as seen; one
        # that is slow against the period (the winding resistance behind its RC) is not late
        slow = bool(shunt.lags)
        if slow and shunt.lags[0] > 3.0*T:
            late = sum(shunt.lags[1:])
    else:                                        # from nothing at every turn-on
        v, S, seen, z0 = _seen(*chain, w0, up, t1)
        if shunt.lags:                           # t1 - late is how far a ramp has come
            late = t1 - _seen(*chain, 0.0, 1.0, t1)[0]/seen
        if shunt.place == "inductor" and shunt.lags and shunt.lags[0] > 0.2*T:
            return                               # it has not settled before the next clock
    c.Vc, c.seen, c.z0 = c.Vc + v - (Rs*top - up*td), seen, z0
    c.tbmin = _spike(chain, w0, up, t1, Se, c.Vc) if shunt.place == "switch" else 0.0
    if c.tbmin > 0:                              # and as long as the current needs to come up
        c.tbmin += max(getattr(c, "tc2", getattr(c, "tc", 0.0)), 0.0)
    c.extra = extra = S - seen*up                # what the network adds to the ramp
    new = dict(kw, Ri=Ri*seen, Se=Se + extra)
    new.update(dict(mc=None) if buck else dict(tf=_Net(late)))
    if isinstance(c, FullBridge):
        new.update(Lr=c.Lr, shifted=c.shifted, tdz=c.tdz, Cb=c.Cb)
    with warnings.catch_warnings():              # (c itself has said what there is to say)
        warnings.simplefilter("ignore")
        c.hand = type(c)(**new)
    if buck:
        c.hand.tf = late
        c.hand.eps += c.hand.Rseries*late/c.hand.L
        if not ccm:
            _packet(c.hand, 1.0, late)
    if shunt.place == "low":                     # the ramp follows vg - vo with ke, not with 1
        c.hand.ramped = ((shunt.ke - 1.0)*t1/c.L, shunt.late/c.L)
    if slow:
        c.hand.follow = (seen, T) + chain + (late,)
        if hasattr(c.hand, "Kdc"):
            c.hand.Kdc = float(pocket(c.hand, np.array([1e-3j]))[0][0].real)
    for k in ("mcDp", "Qp", "mc", "Kdc", "eps", "gx", "Rx", "Ry", "inv_Rx", "gon", "Roff", "wp",
              "gvc", "gpk", "geq", "t1", "tlag"):
        if hasattr(c.hand, k):
            setattr(c, k, getattr(c.hand, k))
    if hasattr(c.hand, "_damp"):
        c.hand._damp = c._damp = c.hand._damp[:2] + (False,)
        if Se:
            _undamped(c.hand)


# ------------------------------------------------------------ the current signal over the barrier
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


def _droop(c, Ipk, slope, ton, Toff, Qr=0.0):
    """What a current transformer takes off the sensed signal: Sd, the slope of the droop at
    the instant at which the comparator trips (V/s), and Vd, what is missing by then (V). Ipk:
    peak of the primary current, slope: its rise in V/s as the comparator sees it, ton: on-time,
    Toff: the time left for the reset of its core. A current that is negative at the turn-on:
    the clamp drives the core the wrong way for tneg, and the diode's drop has the rest of the
    period to bring it back, which it can if Vz is below Vzmax. Qr: the charge (A s) that comes
    back through the one turn at every turn-off, in a push-pull converter or a bridge."""
    c.tneg, c.Vzmax = 0.0, np.inf
    if c.ct is None:
        return
    ct, Ri, t = c.ct, c.Ri, max(ton - c.td, 0.0)
    m = slope/Ri
    i0 = Ipk - m*ton
    if i0 < -1e-3*Ipk and not ct.sync:
        c.tneg = -i0/m
        c.Vzmax = ct.VF*(ton + Toff - c.tneg)/c.tneg
    # what one pulse puts into an empty core has to be out of it again before the next one
    full = Ipk/ct.N - ct._drawn(Ri, i0, m, ton, 0.0)
    _, need, top = ct.reset(Ri, full, Toff)
    if Toff < need < np.inf:
        raise ValueError("the core of the current transformer cannot reset: it needs %.2f us "
                         "at %g V, and the transistors are off for %.2f us" % (
                             1e6*need, top, 1e6*Toff))
    # the magnetizing current of the core at the turn-on and at the turn-off, the time it takes
    # to go, and the voltage across the winding while it goes
    c.Ict0, c.Ict = ct.steady(Ri, i0, m, ton, Toff)
    _, c.tct, c.Vct = ct.reset(Ri, c.Ict, Toff)
    c.tback = ct.back(Ri, full)
    if c.tback > Toff and c.Ict0 < 0 and not ct.Vr:
        z = np.sqrt(ct.L/ct.Cw)
        _warn("the core of the current transformer is not back in time: it swings past zero, and "
              "needs %.2f us where the transistors are off for %.2f us. It remembers the last "
              "pulse, which costs gain margin; the hand model does not know that, Exact does "
              "(Section 27.10). A clamp of about %.2g V or a resistor of about %.2g kOhm across "
              "the winding cures it" % (1e6*c.tback, 1e6*Toff, np.sqrt(ct.VF*full*z), 0.5e-3*z))
    # the diode blocks what comes back, and without a clamp it goes through Rr or into Cw: more
    # volt-seconds the wrong way than the pulse has put into the core, and the core walks away
    Rz = min(np.inf if x is None else x for x in (ct.Rr, np.sqrt(ct.L/ct.Cw) if ct.Cw else None))
    if ct.Vz is None and Rz*Qr/ct.N > ct.L*full:
        _warn("the core of the current transformer needs a clamp: at every turn-off the leakage "
              "inductance returns its current through the other transistors, %.2g nC backwards "
              "through the current transformer. That is %.2g uVs at %.2g kOhm, more than the "
              "%.2g uVs of a pulse. The core comes to rest far on the other side, and the signal "
              "gets an offset that the hand model does not know; Exact does (Section 27.10). "
              "Without a clamp the winding may see %.2g kOhm at most" % (
                  1e9*Qr, 1e6*Rz*Qr/ct.N, 1e-3*Rz, 1e6*ct.L*full, 1e-3*ct.L*full*ct.N/Qr))
    vb = ct.signal(Ri, i0, m, t, c.Ict0)
    c.Vd = Ri*(i0 + m*t) - vb
    c.Sd = slope - ct.slope(Ri, m, vb)


def _oneway(c):
    """The hand models want a sensed current that a current transformer can pass."""
    if c.tneg > 0:
        raise ValueError("the sensed current is negative for %.2f us after the turn-on, and the "
                         "diode of the current transformer blocks it: the clamp drives the core "
                         "the other way, and the signal is not that of the hand model "
                         "(Section 27.9). Use Exact, with a clamp voltage Vz below %.1f V, or "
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
    """The isolated output of a bias supply (Chapter 28): a winding of n2 turns per primary turn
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
    _command(b, b.D*b.Ts - b.td)
    _undamped(b)


def pocket(b, s, at="load"):
    """The pocketbook's complete model (Ridley's), with the exact sampling gain."""
    if getattr(b, "hand", None) is not None:     # a shunt with all that it brings along
        return pocket(b.hand, s, at)
    if getattr(b, "shunt", None) is not None:
        raise ValueError("in discontinuous conduction the hand model wants a signal that has "
                         "settled before the next clock: use Exact")
    if isinstance(b, Forward):
        return _forward(pocket, b, s, at)
    if hasattr(b, "pocket"):                     # from Chapter 19 on: their own
        return b.pocket(s, at)
    if not b.ccm:
        _command(b, b.ton - b.td)
        return _packets(b, s, at)
    _hand_ok(b)
    return _one_line(b, s, 0.5, b.D*(1.0 - b.D/2.0), (b.td + b.tf)/b.Ts, at)


def refined(b, s, at="load"):
    """Feedforward gains as functions of frequency:
    k_r(s) = (Ri/sL)(1 - He),  k_f(s) = (Ri/sL)(D He - W),  W = (1 - e^-sDTs)/(1 - e^-sTs).
    A turn-off delay takes (Ri/sL)(1 - e^-s td) from k_r and adds it to k_f."""
    if getattr(b, "hand", None) is not None:
        return refined(b.hand, s, at)
    if isinstance(b, Forward):
        return _forward(refined, b, s, at)
    if hasattr(b, "pocket"):
        raise ValueError("there is no refined model for this converter: use pocket or Exact")
    _hand_ok(b)
    s = np.asarray(s, dtype=complex)
    x, D, a = s*b.Ts, b.D, (b.td + b.tf)/b.Ts
    small = abs(x) < 1e-5                        # the limits at low frequency: k_r and k_f
    xs = np.where(small, 1.0, x)                 # of the pocket model, and the delay
    He = b.He(s)
    W = np.expm1(-xs*D)/np.expm1(-xs)
    beta_r = np.where(small, 0.5 - x/12.0, (1.0 - He)/xs)
    beta_f = np.where(small, D*(1.0 - D/2.0) - D*D*(3.0 - 2.0*D)*x/12.0, (W - D*He)/xs)
    theta = np.where(small, a*(1.0 - a*x/2.0), -np.expm1(-xs*a)/xs)
    return _one_line(b, s, beta_r, beta_f, theta, at)


# ---------------------------------------------------------------- exact model
def _each(fun, s, T):
    """fun at every s of an array. Zero is taken as 0.001 rad/s: a state that only integrates
    (a magnetizing current, a compensator) would make the exact models divide by zero. At a
    multiple of 1/T, T being the length of the cycle, such a state is found from 0/0: there a
    frequency is taken that is larger by a part in a billion."""
    def aside(x):
        k = x*T/(2j*np.pi)
        if x == 0.0:
            return 1e-3j
        return x*(1.0 + 1e-9) if abs(k) > 0.5 and abs(k - np.round(k.real)) < 1e-9*abs(k) else x
    return np.array([fun(aside(x)) for x in np.atleast_1d(np.asarray(s, dtype=complex))])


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


def _network(b, G=None):
    """State-space form of the filter. States: iL, the voltages of the first capacitors and,
    with a second stage, iLf and the voltages of the second capacitors. Returns A, the rows
    that give v1 and vo, the input vector of io, and the direct gains of io to vo and v1.
    G: conductance of the load, 1/R if left out."""
    G = 1.0/b.R if G is None else G
    a1, w1, e1, F1 = _node(b.bank1, G if b.Lf is None else 0.0)
    j = 1 + len(w1)                              # index of iLf
    if b.Lf is None:
        A = np.zeros((j, j))
        A[0, 0], A[0, 1:], A[1:, 0], A[1:, 1:] = -a1/b.L, -w1/b.L, e1, F1
        row = np.concatenate([[a1], w1])
        return A, row, row, np.concatenate([[-a1/b.L], e1]), a1, a1
    a2, w2, e2, F2 = _node(b.bank2, G)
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
    common signal moves all of them alike and the comparator of one phase tells it all.
    cpl: the part of the load that takes constant power, around Vo a constant current
    2 cpl Vo/R less a conductance."""

    def __new__(cls, b, comp=None, sense="load", D=None, src=None, cpl=0.0):
        sense = _feedback(sense)
        if not isinstance(b, Buck) and D is not None:
            raise ValueError("a duty cycle can be given for a buck converter only")
        if not 0.0 <= cpl <= 1.0:
            raise ValueError("cpl, the part of the load that is constant power, lies between 0 "
                             "and 1 (got %r)" % (cpl,))
        many = isinstance(b, Buck) and b.N > 1   # several phases: in closed form
        sh = getattr(b, "shunt", None)
        if src is not None or (cpl and not many) or getattr(b, "diode", False) or (
                isinstance(b, Buck) and sh is not None and not many
                and (sh.place != "inductor" or not sh.lags)):
            # input filter, load of constant power, a rectifier that conducts one way only, a shunt
            # whose signal stops: from the netlist
            return (b.netlist if isinstance(b, Buck) else b.exact)(comp, src, cpl, sense)
        if isinstance(b, Forward):                   # for a Forward: a circuit of its own in
            if b.sr or not b.ccm or b.ct or b.shunt or b.side != "primary":  # every interval;
                return b.exact(comp, sense=sense)    # transistors as rectifiers, discontinuous
            # conduction, a current transformer or a shunt, the secondary side: netlist
            try:
                return Switched(b, comp, sense)
            except _Discontinuous:
                return b.exact(comp, sense=sense)
        if hasattr(b, "exact"):                      # from Chapter 19 on: from a netlist
            return b.exact(comp, sense=sense)
        return super().__new__(cls)

    def __init__(self, b, comp=None, sense="load", D=None, src=None, cpl=0.0):
        self.b, self.T, self.td, self.twin, self.cpl = b, b.Ts, b.td, None, cpl
        N, T, td = b.N, b.Ts, b.td
        Ap, r1, ro, Bo, Do, D1 = _network(b, (1.0 - 2.0*cpl)/b.R)
        io = -2.0*cpl*b.Vload/b.R                # the constant current that goes with it
        if N > 1:                                # one inductor current for every phase
            idx = np.r_[np.zeros(N, dtype=int), 1:Ap.shape[0]]
            Ap, r1, ro, Bo = Ap[np.ix_(idx, idx)], r1[idx], ro[idx], Bo[idx]
        if b.Rseries and not b.equal:
            raise ValueError("A buck with series resistance needs equal phases in the "
                             "common-duty exact model")
        for k in range(N):                       # every phase has its own inductor
            Ap[k], Bo[k] = Ap[k]*b.L/b.Ls[k], Bo[k]*b.L/b.Ls[k]
            Ap[k, k] -= b.Rseries/b.Ls[k]
        self.D = D = b.D if D is None else D
        self.comp, self.sense = comp, sense
        sh, sees = b.shunt, [b.Ris[k]*np.eye(Ap.shape[0])[k] for k in range(N)]
        if sh is not None:                       # shunts in line: every phase has its network
            m0, ns = Ap.shape[0], len(sh.lags)
            F, G, H, J = _chain(sh.lead, sh.lags)
            pad = lambda v: np.concatenate([v, np.zeros(N*ns)])
            Ap = np.block([[Ap, np.zeros((m0, N*ns))], [np.zeros((N*ns, m0 + N*ns))]])
            for k in range(N):
                j = slice(m0 + k*ns, m0 + (k + 1)*ns)
                Ap[j, :m0], Ap[j, j] = np.outer(G, sees[k]), F
                sees[k] = pad(J*sees[k])
                sees[k][j] = H
            r1, ro, Bo = pad(r1), pad(ro), pad(Bo)
        _blank(D*T - td, b.tb)
        _command(b, D*T - td)
        vref = b.Vo if b.Lf is None else b.Vo*b.R/(b.R + b.RLf)     # dc load voltage
        if comp is None:                         # voltage loop open: vc is a constant
            n = Ap.shape[0]
            A, c, hv = Ap, Bo*io, np.zeros(n)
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
            vref = vref - Ds*io                  # what io brings to vs goes with the reference
            c = np.concatenate([Bo*io, Bc*vref])
            self.vrow = np.concatenate([-Dc*rs, Cc])       # vc = vrow x + Dc (vref - Ds io)
            hv = -self.vrow
            hio = Dc*Ds
            Bo = np.concatenate([Bo, -Bc*Ds])
            r1, ro = np.concatenate([r1, np.zeros(nc)]), np.concatenate([ro, np.zeros(nc)])
        I = np.eye(n)
        bVs = [b.Vg/b.Ls[k]*I[k] for k in range(N)]                 # kick of each phase
        sees = [np.concatenate([v, np.zeros(n - len(v))]) for v in sees]
        hk = [hv + sees[k] for k in range(N)]                       # its comparator row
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
        # Only ideal inductors leave N - 1 current differences free. With series
        # resistance the periodic solve fixes each phase current.
        rest = [np.array(v) for v in I[:N]]      # with a network behind it, that has settled
        if sh is not None:
            for k in range(N):
                j = slice(m0 + k*ns, m0 + (k + 1)*ns)
                rest[k][j] = -np.linalg.solve(F, G)*b.Ris[k]
        n0 = np.array([rest[k] - rest[0] for k in range(1, N) if not b.Rseries]
                      + ([I[-1]] if comp is not None else [])).reshape(-1, n).T
        ramp = b.Se*(D*T - td)
        H0 = np.array([hk[k] @ n0 for k in range(N)]).reshape(N, -1)
        res = np.array([hk[k] @ xt[k] + ramp for k in range(N)])
        if b.Rseries:
            # Equal phases have the same comparator crossing. At most the integrator is free.
            y = np.empty(0) if comp is None else np.array([(Dc*vref - res[0])/H0[0, 0]])
        elif comp is None:                       # h_k x(trip_k) + ramp = Vc, the same for all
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
        self.hi = sees[0]                        # current-loop part of the comparator row
        self.hv = h - self.hi                    # voltage-loop part
        self.Si = self.hi @ f_on + b.Se          # comparator slope from current and ramp
        self.Sv = self.hv @ f_on                 # slope added by the compensator's ripple
        self.Stot = self.Si + self.Sv
        self.Vc = self.hi @ xt[0] + ramp         # control voltage at the trip of phase 0
        self._first(Dc*vref if comp is not None else self.Vc)
        # Gvc is the plant's, with the voltage loop open, whether or not a compensator
        # was given
        self._open = self if comp is None else Exact(b, None, "load", D, cpl=cpl)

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
        return _each(lambda x: C @ e._kick(x)/e._den(x), s, self.T)

    def Zo(self, s, at="load"):
        self._eq()
        C, Dd = self._out(at)

        def f(x):
            trip = (self.h @ self._R(x, self.Bo) + self.hio)/self._den(x)
            return C @ self._R(x, self.Bo) + Dd - (C @ self._kick(x))*trip
        return _each(f, s, self.T)

    def Gvg(self, s, at="load"):
        self._eq()
        C = self._out(at)[0]

        def f(x):
            trip = self.b.Vg*np.exp(-x*self.td)*(self.h @ self._Lam(x))/self._den(x)
            return (C @ self._R(x, self.bsum/self.b.Vg))*(self.D - trip)
        return _each(f, s, self.T)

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

    def output_ripple(self, npts=400):
        """Ripple at the operating point, V peak to peak: of the voltage of the first output
        capacitor and of the load voltage (one and the same without a second filter stage)."""
        T, N, D = self.T, self.N, self.D
        on = [(k/N + d) % 1.0 for k in range(N) for d in (0.0, D)]       # the corners as well
        xs = [E @ self.x0 + x for E, x in map(self._forced, T*np.unique(np.append(
            np.linspace(0.0, 1.0, npts + 1), on)))]
        return tuple(float(np.ptp([row @ x for x in xs])) for row in (self.C1, self.Co))

    # loop gains (need a compensator)
    def Tv(self, s):
        self._eq()

        def f(x):
            return (self.hv @ self._kick(x))/(self.T*(self.Si + self.hi @ self._Psi(x)))
        return _each(f, s, self.T)

    def Tm(self, s):
        self._eq()
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")

        def f(x):
            Y = (self.vrow @ self._kick(x))/self._den(x)
            return -Y/(1.0 + Y)
        return _each(f, s, self.T)

    def Tstar(self, s):
        self._eq()

        def f(x):
            P = self._Psi(x)
            return (self.Sv + self.hv @ P)/(self.Si + self.hi @ P)
        return _each(f, s, self.T)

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
        (inf, None): the folded loop gain is never real and between -1 and 0 up to N Fs/2.
        Where it is real and below -1, a loop that is stable needs its gain: that is a limit
        for less gain, not for more.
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
        fz, re = min([p for p in cross if p[1] > -1.0], key=lambda p: p[1], default=(None, 0.0))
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
        mk = lambda k: Exact(self.b, ([x*k for x in num], den), self.sense, self.D, cpl=self.cpl)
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
    return make(comp, sense=sense)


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
    side, ct: where and how the current is sensed (Chapters 27 and 28); Rs is the sense gain per
    ampere of iL, Sd the droop of a current transformer."""

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Se=0.0, Lm=None, Llk=0.0, Rpri=0.0,
                 Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.5,
                 Lf=None, RLf=0.0, Cf=None, Rcf=0.0, sr=False, tsr=0.0, Vsd=2.0, rsd=0.0,
                 kind="two", nr=1.0, side="primary", ct=None, shunt=None):
        kw, self.shunt = _args(locals()), shunt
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
        _stages(self, Lf, RLf, Cf, Rcf)
        Ts, Io = self.Ts, self.Io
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
            _behind(self, shunt, kw)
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
        _behind(self, shunt, kw)

    Znet = Buck.Znet

    def _crit(self):
        """The load current at which the inductor current just reaches zero."""
        n, L, Lt = self.n, self.L, self.L + self.Llk

        def valley(i):
            up = (n*self.Vg - self.VF1 - (self.Ron + self.RL)*i - self.Vo)/Lt
            down = (self.Vo + self.VF2 + (self.rF2 + self.RL)*i)/L
            return i - 0.5*self.Ts*up*down/(up + down) if up > 0 else i
        top = self.Vo*self.Ts/L + 1.0
        while valley(top) <= 0.0:                # a low output voltage: the drop counts for more
            top *= 2.0
        return brentq(valley, 0.0, top, xtol=1e-14)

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
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf) - self.Sn - self.Sm + self.Sd

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved), for
        transistors as rectifiers: their reverse conduction is not among the three circuits
        of Switched; for a filter src at the input; and for a current that is sensed on the
        secondary side or by a current transformer. kind "two": the two switches as one
        device and the two clamp diodes as one, which ties the winding's end to 2 Vg; "reset":
        a reset winding of nr turns per primary turn. A quarter of Rpri is taken as the
        winding's."""
        net, two, Rw, tsr, td = Net(), self.kind == "two", 0.25*self.Rpri, self.tsr, self.td
        kq = 2 if two else 1
        guess = {"iL": self.Io - self.dIL/2.0 if self.ccm else 0.0}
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
        _filter(net, "x", self, guess, cpl)
        if self.sr:
            # QW is on while Q1 is off, less the dead time tsr at either end; QF is on from
            # QW's turn-off to the trip
            g0 = {"Q1": 0, "QF": 0, "QW": 1}
            prog = [[("clk", 0.0, {"QW": 0, "QF": 1}), ("clk", tsr, {"Q1": 1}),
                     ("trip", td, {"Q1": 0, "QF": 0}), ("trip", td + tsr, {"QW": 1})]]
        else:
            g0, tsr = {"Q1": 0}, 0.0
            prog = [[("clk", 0.0, {"Q1": 1}), ("trip", td, {"Q1": 0})]]
        sense = [("Q1", 1.0)] if self.side == "primary" else [("iL", 1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vload,
                    Se=self.Se, tb=self.tb, **_net_of(self), tarm=tsr, Dmax=self.Dmax, guess=guess,
                    Vc0=self.Rs*self.Ipk + (self.Ri*self.Im if self.side == "primary" else 0.0)
                    - self.Vd + self.Se*self.D*self.Ts, first=_first(self))
        c.ptol = 1e-8                # a current that a transistor cuts off leaves a trace of
        return c                     # rounding in the state: the orbit closes less sharply

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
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
        return c.close(comp, sense) if comp is not None else c

    def slew(self):
        """Fastest rise of the average inductor current in A/s: the duty cycle of the switch
        at Dmax, or at the reset limit if that is lower, with the drops and the commutation
        of the operating point. (The switch conducts td longer than the command that Dmax
        limits; that is left as a reserve.)"""
        D = self.D if self.ccm else self.Voff/(self.Von + self.Voff)
        return (min(self.Dmax, self.Dreset) - D)*(self.Von + self.Voff)/self.L

    def buck(self):
        """The buck converter that the output inductor sees: for pocket() and refined()."""
        if self.hand is not None:
            return self.hand.buck()
        if not self.ccm:
            raise ValueError("the equivalent buck converter is one of continuous conduction: "
                             "at this load the inductor current stops in every period")
        _oneway(self)
        _undamped(self)                          # the forward converter speaks for it
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            b = Buck(self.Von + self.Voff, self.Voff + self.Vdt, self.L, self.C, self.Rc,
                     self.R, self.Fs, self.Rs, Se=self.Se + self.Sm - self.Sd,
                     td=self.td, tb=self.tb, Lf=self.Lf, RLf=self.RLf, Cf=self.Cf, Rcf=self.Rcf)
        b._damp = b._damp[:2] + (True,)
        b.eps, b.tf, b.follow = self.eps, self.tf, getattr(self, "follow", None)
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
        Gvg = Gvg - f.Ri*t1/f.Lm*_ex(s*t1)*Gvc*np.exp(-s*f.tf)
    return Gvc, Gvg, Zo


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

        with warnings.catch_warnings():          # (what the search says of itself; the
            warnings.simplefilter("ignore")      # result is tested in the next line)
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
        return _each(lambda x: C @ e._resp(x, None, -1.0, e.h, e.Stot), s, self.T)

    def Gvg(self, s, at="load"):
        C = self._out(at)[0]
        return _each(lambda x: C @ self._resp(x, self.Bg, 0.0, self.h, self.Stot), s, self.T)

    def Zo(self, s, at="load"):
        C, Dd = self._out(at)
        f = lambda x: C @ self._resp(x, self.Bi, self.hio, self.h, self.Stot) + Dd
        return _each(f, s, self.T)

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

    def output_ripple(self, npts=200):
        """Ripple of the first output capacitor's voltage and of the load voltage, V peak to
        peak. From the converter's netlist."""
        return self._netlist().output_ripple(npts)

    def Tv(self, s):
        return _each(lambda x: self.hv @ self._resp(x, None, -1.0, self.hi, self.Si), s,
                     self.T)

    def Tm(self, s):
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")

        def f(x):
            Y = self.vrow @ self._resp(x, None, -1.0, self.h, self.Stot)
            return -Y/(1.0 + Y)
        return _each(f, s, self.T)

    def Tstar(self, s):
        def f(x):
            P = self._Psi(x)
            return (self.Sv + self.hv @ P)/(self.Si + self.hi @ P)
        return _each(f, s, self.T)

    def gain_margin(self, npts=4000):
        """Return (factor, frequency in Hz): the compensator gain can rise by this factor
        before the loop loses stability, and the oscillation starts at this frequency.
        (nan, None): the converter is unstable as it stands. (inf, None): the folded loop
        gain is never real and between -1 and 0 up to Fs/2 (below -1 it is a limit for less
        gain, not for more)."""
        if self.vrow is None:
            raise ValueError("the voltage loop is open: this needs a compensator, as in "
                             "Exact(converter, comp)")
        if not self.stable():
            return np.nan, None
        Fs = self.f.Fs
        f = np.logspace(np.log10(Fs/5000.0), np.log10(Fs/2.0), npts)[:-1]
        fun = lambda x: self.Tstar(x)[0]
        cross = _real(fun, f) + [(Fs/2.0, fun(1j*np.pi*Fs).real)]
        fz, re = min([p for p in cross if p[1] > -1.0], key=lambda p: p[1], default=(None, 0.0))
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
        # (P once more in front: a current without a path stays at rest, where rounding would
        # let it drift as soon as an inductance is very small)
        A0 = G @ m.Zx + Gx
        m.A, m.B = m.P @ A0 @ m.P, m.P @ (G @ m.Zu + A0 @ m.Pu)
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
      Vref    mean value of the node out, the load; Vg: input voltage
      first   behind a second filter stage: (node, mean voltage) of the first output capacitor
      guess   {state: value} to start from; Vc0: a first control voltage
    solve() finds the periodic operating point, close(comp, sense) closes the voltage loop,
    with sense as for Exact. Then:
    Gvc(s), Gvg(s), Zo(s), Tv(s), Tm(s), Tstar(s), gain_margin(), gain_range(), multipliers(),
    Se_min() as for Exact, ring() for the frequency of the least damped deviation, wave()
    for the waveforms and output_ripple(). A perturbation is followed through
    one full cycle: it obeys the circuit of every interval; at an event whose instant depends
    on the state it is kicked by (velocity before - velocity after) x (shift of the instant);
    a device that takes a current's path away projects it. The response at the injected
    frequency is the average over the cycle of that solution times e^(-st)."""

    ev_cl = None
    ptol = 1e-11                                 # how well the periodic state must close
    trace = 1e-6                                 # a current without a path that is smaller than
    # this (A) is what rounding has left of a current that a device has ended

    def __init__(self, net, prog, gates0, Ts, Ri, sense, Vg, Vref, Se=0.0, tb=0.0, tf=0.0,
                 tarm=0.0, Dmax=0.99, out="out", guess=None, Vc0=1.0, nsub=6, first=None,
                 z0=None, tspike=0.0):
        prog, gates0 = _sensegate(net, prog, gates0)
        self.net, self.prog, self.gates0, self.Ts, self.Ri = net, prog, gates0, Ts, Ri
        self.sense, self.Vg, self.Vref, self.Se, self.tb = sense, Vg, Vref, Se, tb
        self.tf, self.tarm, self.Dmax, self.out, self.nsub = tf, tarm, Dmax, out, nsub
        self.first, self.fb = first, "load"      # where the compensator is connected
        self.Nph = len(prog)
        self.T = self.Nph*Ts                     # the full cycle
        self.u = np.array([Vg, 0.0, 1.0])
        self.names = [d["name"] for d in net.dev]
        self.np_ = len(net.st)
        # between the current and the comparator: a shunt with all that it brings along, or tf
        sh = tf if isinstance(tf, Shunt) else None
        self.lead, self.lags = (sh.lead, sh.lags) if sh else (0.0, [tf] if tf > 0 else [])
        self.held = sh.ke if sh and sh.place == "low" else None          # what is held, and ramp
        self.ns = len(self.lags) + (0 if self.held is None else 1)
        self.m = self.np_ + self.ns              # circuit and sense network, and its states to
        self.z0 = np.zeros(self.ns) if z0 is None or len(z0) != self.ns else z0       # start from
        self.ext, self.tol, self.lost = {}, 1e-10, 0
        self.guess, self.Vc0, self.orbit = guess or {}, Vc0, None
        self.valley = None                       # iL at the clock, for a second start
        self.tspike = tspike                     # so long a spike of the signal would trip it
        self.notes = set()                       # what the last logged cycle came close to
        net.frozen = True

    # ---------------------------------------------------------- circuits with the controller
    def sys(self, key, comp=None):
        """Circuit key with the sense filter and, comp None: the integral of vo - Vref (to
        find the operating point); comp "open": nothing more; else the compensator's states.
        Returns A, B, P, Pu on that state, M (A and B in one matrix), the devices' conditions
        (g, act, imp, C), the rows of the sensed signal (sx, su), of vo (ox, ou), of vo, the
        input current and, behind a second stage, the voltage of the first capacitor together
        (O, Ou) and of the control voltage (vx, vu; None if the loop is open)."""
        ck = (key, comp if (comp is None or isinstance(comp, str)) else (comp[4], self.fb))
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
        e.N = N = m + (1 if comp is None else (0 if isinstance(comp, str) else self._nc(comp)))
        A, B, P, Pu = np.zeros((N, N)), np.zeros((N, 3)), np.eye(N), np.zeros((N, 3))
        A[:n0, :n0], B[:n0], P[:n0, :n0], Pu[:n0] = pm.A, pm.B, pm.P, pm.Pu
        pad = lambda v: np.concatenate([v, np.zeros(N - n0)])
        e.ox, e.ou = pad(ox), ou
        nx, nu = self.net.inrow(key)
        e.O, e.Ou = np.array([e.ox, pad(nx)]), np.array([ou, nu])
        fx, fu = ox, ou                          # the voltage of the first capacitor
        if self.first is not None:
            fx, fu = self.net.vrow(key, self.first[0])
            e.O, e.Ou = np.vstack([e.O, pad(fx)]), np.vstack([e.Ou, fu])
        e.sx, e.su = pad(cx), cu
        if self.lead and not self.lags:          # Rs i + Ls di/dt as it is
            e.sx, e.su = e.sx + self.lead*pad(cx @ pm.A), cu + self.lead*(cx @ pm.B)
        for j, tau in enumerate(self.lags):      # one stage of the network after the other
            k = self.lead/tau if j == 0 else 0.0
            A[n0 + j], B[n0 + j] = e.sx/tau, e.su/tau
            A[n0 + j, n0 + j] -= 1.0/tau
            e.sx, e.su = k*e.sx, k*e.su
            e.sx[n0 + j] += 1.0 - k
        if self.held is not None:                # the value at the clock, and a ramp that is
            iy, il = m - 1, self.net.st.index("iL")          # made from the voltages
            e.take, e.takeu = e.sx, e.su         # (what the clock takes over)
            A[iy, :n0], B[iy] = self.held*self.Ri*pm.A[il], self.held*self.Ri*pm.B[il]
            e.sx, e.su = np.eye(N)[iy], np.zeros(3)
        ref = np.array([0.0, 0.0, self.Vref])
        e.vx = e.vu = None
        if comp is None:
            A[m, :n0], B[m] = ox, ou - ref
        elif not isinstance(comp, str):          # vc = A(s) (Vref - vo)
            Ac, Bc, Cc, Dc = comp[:4]
            j, w = m, np.zeros(0)
            if self.fb != "load":                # vs = v1, or split: vs = v1 + w, where
                if self.fb != "first":           # (tau/k) dw/dt = vo/k - v1 - w
                    tau, k = self.fb[1:]
                    A[m, :n0], A[m, m], B[m] = (ox/k - fx)*k/tau, -k/tau, (ou/k - fu)*k/tau
                    ref, j, w = ref/k, m + 1, np.array([-Dc])
                    A[j:, m] = -Bc
                elif self.first is not None:
                    ref = np.array([0.0, 0.0, self.first[1]])
                ox, ou = fx, fu
            A[j:, :n0], A[j:, j:], B[j:] = -np.outer(Bc, ox), Ac, np.outer(Bc, ref - ou)
            e.vx = np.concatenate([-Dc*ox, np.zeros(m - n0), w, Cc])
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

    def _nc(self, comp):
        """Number of the controller's states: the compensator's, and that of a split network."""
        return len(comp[1]) + (0 if isinstance(self.fb, str) else 1)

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
        ghi = f(expm(e.M*h) @ ya, h)
        if glo <= 0.0:
            up = row @ (e.M @ ya) - slope
            if up <= 0.0 or -glo > max(self.tol, 1e-9*self.Ts*up):
                return 0.0, ya
            # it starts at zero, but for rounding, and rises: a device that has just begun to
            # conduct and stops within this step. Go back from h to an instant at which it does
            while glo <= 0.0:
                lo = 0.5*hi
                if lo < 1e-15*self.Ts:
                    return 0.0, ya
                glo = f(expm(e.M*lo) @ ya, lo)
                if glo <= 0.0:
                    hi, ghi = lo, glo
        tau = lo + (hi - lo)*glo/(glo - ghi)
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

    def _take(self, e, x):
        """Sample and hold (place "low"): the last state of the network at the clock."""
        x = x.copy()
        x[self.m - 1] = e.take @ x + e.takeu @ self.u
        return x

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
            # (a condition may have failed before that and recovered within this step)
            best = self._dip(e, ya, yb, h, ta, idx, crow, best) or best
            if best is not None:
                return ta + best[0], best[1], best[2]
            ya, ta = yb, ta + h
        return t1, ya, None

    def _dip(self, e, ya, yb, h, ta, idx, crow, first=None):
        """A condition that falls and rises again inside one step (its slope turns from
        negative to positive) can have crossed zero and come back unseen: look at its
        minimum. Returns (tau, y, what) of the first such crossing, or None. first: an event
        that is known already in this step; only what comes before it counts. A minimum
        within 0.1 % of the threshold is noted as grazing."""
        da, db, best = e.M @ ya, e.M @ yb, None
        end = h if first is None else first[0]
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
            if abs(gm - floor) < 1e-3*size and 1e-6*h < tm < end:       # (a device that has
                self.notes.add("grazing")                               # just turned on is not)
            if gm < floor:
                tau, yr = self._root(e, ya, tm, row, slope, off)
                if tau < end:
                    end, best = tau, (tau, yr, what)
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
            if self.held is not None:            # the clock takes over what the network shows
                x = self._take(self.sys(key, comp), x)
                if log is not None:
                    log.append(dict(key=key, dur=0.0, ev=("take",), t=0.0, xm=x.copy()))
            held, theld = set(), -1.0            # devices that stopped conducting at theld
            while True:
                tn = sched[0][0] if sched else Ts
                last = tn >= Ts
                if last and sched and sched[0][2] is not None:
                    raise RuntimeError("a gate event falls behind the end of its period: the "
                                       "on-time and its delays do not fit into it. Either the "
                                       "converter cannot reach Vo at this input voltage and "
                                       "load (look at D), or its delays are too long for this "
                                       "clock")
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
            elif ev[0] == "take":                # state after = Pn state before + Pun u
                d["Pn"], d["Pun"] = np.eye(N), np.zeros((N, 3))
                d["Pn"][self.m - 1], d["Pun"][self.m - 1] = e.take, e.takeu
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
            elif k == "take":
                Phi, phc = d["Pn"] @ Phi, d["Pn"] @ phc
        return Phi, phc

    def solve(self, warm=6, tol=None, verbose=False):
        """Periodic operating point with the mean of vo equal to Vref: Newton's method on the
        state at the clock and on the control voltage. If that leads nowhere, a second start
        lets the control voltage change by a fifth at most from step to step, a third one
        begins at the valley of iL besides, and the last one takes no step that makes the
        cycle close worse."""
        if self.tspike > 0 and self.orbit is None:
            # the search passes the spike at the turn-on with a longer blanking time, and what it
            # finds is then followed once with the true one
            tb, self.tb = self.tb, max(self.tb, 2.0*self.tspike)
            try:
                self.tspike = 0.0
                self.solve(warm, tol, verbose)
            finally:
                self.tb = tb
            need = self._spike_ends() - self.tarm
            if need > tb:
                raise ValueError("the inductance of the shunt turns the edge of the current into "
                                 "a spike that trips the comparator at once: a blanking time tb "
                                 "of at least %.0f ns, or a filter nearer to RC = Ls/Rs = %.0f ns"
                                 % (np.ceil(1e9*need), 1e9*self.lead))
        starts = [(self.guess, None)]
        if self.orbit is None:
            starts.append((self.guess, 0.2))
            if self.valley is not None:
                starts.append((dict(self.guess, iL=self.valley), 0.2))
            starts.append((self.guess, "short"))
        first = None
        for guess, limit in starts:
            try:
                if limit == "short":
                    x, key, gates, Vc, log = self._short_steps(guess, tol)
                else:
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

    def _spike_ends(self):
        """The last instant after a clock, and before the trip, at which signal and ramp together
        come down through the control voltage at the operating point; 0 if they do not."""
        x, Vc, last, t0, trip = np.append(self.orbit["x"], 0.0), self.orbit["Vc"], 0.0, 0.0, False
        for sg in self.orbit["log"]:
            dur = sg["dur"]
            if dur > 0 and not trip:
                e, y = self.sys(sg["key"], None), np.concatenate([x, self.u])
                row, h = self._crow(e, Vc), dur/1000
                E, m0 = expm(e.M*h), 0.0
                for k in range(1001):
                    m = row @ y - self.Se*(t0 + k*h)
                    if k and m0 < 0.0 <= m:
                        last = max(last, t0 + (k - m/(m - m0))*h)
                    y, m0 = E @ y, m
            t0 += dur
            trip = trip or sg["ev"][0] == "trip"
            if sg["ev"][0] == "end":
                t0, trip = 0.0, False
            x = sg["ev"][3].copy() if sg["ev"][0] in ("gate", "auto") else sg["xm"].copy()
        return last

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
            x[self.np_:m] = self.z0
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

    def _short_steps(self, guess, tol):
        """The same search without a run-up and with steps that are halved until the cycle
        closes better than before: for a very large ripple, and for a current loop that is
        unstable, so that a run-up leads away from the operating point."""
        m, dmax = self.m, self.Dmax
        tol = self.ptol if tol is None else tol

        def look(x, key, gates, Vc):
            x, log = x.copy(), []
            x[m] = 0.0
            xT, keyT, gatesT = self.run(x, key, gates, Vc=Vc, log=log)
            res = np.append(xT[:m] - x[:m], xT[m]/self.T)
            rel = res/np.append(1.0 + abs(x[:m]), 1.0)
            return dict(x=x, key=key, gates=gates, Vc=Vc, log=log, keyT=keyT, gatesT=gatesT,
                        res=res, err=abs(rel).max(), far=np.sqrt(rel @ rel),
                        ev=self._events(log, None))
        x, gates = np.zeros(m + 1), dict(self.gates0)
        for name, v in guess.items():
            x[self.net.st.index(name)] = v
        x[self.np_:m] = self.z0
        key = tuple(2 if (d["kind"] == "Q" and gates.get(d["name"], 0)) else 0
                    for d in self.net.dev)
        self.Dmax = max(dmax, 0.98)              # the duty limit is checked on the result
        try:
            key, x = self.settle(key, x)
            s = look(x, key, gates, self.Vc0)
            for it in range(80):
                if s["err"] < (tol if it < 40 else max(tol, 1e-7)) and s["keyT"] == s["key"]:
                    return s["x"], s["key"], s["gates"], s["Vc"], s["log"]
                Phi, phc = self._mono(s["ev"], vc_col=True)
                J = np.zeros((m + 1, m + 1))
                J[:m, :m], J[:m, m] = Phi[:m, :m] - np.eye(m), phc[:m]
                J[m, :m], J[m, m] = Phi[m, :m]/self.T, phc[m]/self.T
                try:
                    dx = np.linalg.solve(J, -s["res"])
                except np.linalg.LinAlgError:
                    break
                best, part = None, 1.0
                while part > 1e-3 and (best is None or best["far"] > 0.95*s["far"]):
                    try:
                        x = s["x"].copy()
                        x[:m] += part*dx[:m]
                        key, x = self.settle(s["keyT"], x)
                        q = look(x, key, s["gatesT"], s["Vc"] + part*dx[m])
                        if best is None or q["far"] < best["far"]:
                            best = q
                    except (RuntimeError, ValueError):       # a cycle without a trip: this
                        pass                                 # step is too long
                    part *= 0.5
                if best is None:
                    break
                s = best
        finally:
            self.Dmax = dmax
        raise RuntimeError("no periodic operating point found")

    def close(self, comp, sense="load"):
        """Close the voltage loop: vc = A(s) (Vref - vo), comp = (num, den) of A(s), with one
        integrator. sense: "load"; "first", the compensator acts on the voltage of the first
        output capacitor; ("split", tau, k), on both (as for Exact). The compensator's
        periodic state follows from the known operating point
        (an affine map with the instants held); Newton on the closed loop itself then covers
        a cycle with more than one trip, whose instants the compensator's ripple can move."""
        cs, self.fb = comp_states(comp), _feedback(sense)
        at = 0 if self.fb == "load" or self.first is None else 2
        if cs[3] != 0.0 and any(abs(d["do"][at]) > 1e-9*max(abs(self.Vref), 1.0)
                                for d in self.ev_open if "do" in d):
            raise ValueError("this compensator has a direct path from the output voltage to "
                             "the control voltage (numerator and denominator of the same "
                             "degree), and the output voltage of this converter steps at "
                             "the switching instants. That case is not worked out here: "
                             "give the compensator its high-frequency pole")
        self.comp, m, u, o = cs, self.m, self.u, self.orbit
        nc = self._nc(cs)
        N = m + nc
        P, trip = np.eye(N + 3), None
        for sg in o["log"]:
            e = self.sys(sg["key"], cs)
            P = expm(e.M*sg["dur"]) @ P
            if sg["ev"][0] == "trip" and trip is None:
                trip = (self._crow(e, None) @ P, sg["t"])
            if sg["ev"][0] in ("gate", "auto", "take"):
                J = np.eye(N + 3)
                if sg["ev"][0] == "take":        # what the clock takes over (place "low")
                    J[m - 1, :N], J[m - 1, N:] = e.take, e.takeu
                else:
                    e2 = self.sys(sg["ev"][2], cs)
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
            near = self.ptol if it < 20 else max(self.ptol, 1e-7)       # (as in _newton)
            if abs((xT - x)/(1.0 + abs(x))).max() < near and keyT == key:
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
        of vo e^(-st), of the input current times e^(-st) and, behind a second stage, of the
        first capacitor's voltage times e^(-st): an output is its own function
        of the state in every interval, and where it steps at an event, a shift of the
        event's instant adds that step times the shift."""
        N, no = evs[0]["e"].N, len(evs[0]["e"].O)
        I = np.eye(N)
        P, q = I.astype(complex), np.zeros(N, dtype=complex)
        Q, w = np.zeros((N, N), dtype=complex), np.zeros(N, dtype=complex)
        Qo, wo = np.zeros((no, N), dtype=complex), np.zeros(no, dtype=complex)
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
            elif k == "take":
                P, q = d["Pn"] @ P, d["Pn"] @ q + (d["Pun"][:, chan] if chan is not None else 0.0)
        p0 = np.linalg.solve(I - P, q)
        return ((Q @ p0 + w)/self.T, {j: Pj @ p0 + qj for j, (Pj, qj) in at.items()},
                (Qo @ p0 + wo)/self.T)

    def _resp(self, s, closed, out=0, **kw):
        """Response of vo (out 0), of the input current (1) or of the first capacitor's voltage
        (2), at the injected frequency, loop open or closed."""
        evs = self.ev_cl if (closed or (closed is None and self.ev_cl is not None)) \
            else self.ev_open
        return _each(lambda x: self._lin(evs, x, **kw)[2][out], s, self.T)

    def _at(self, at):
        """The output that at="load" or at="first" (the first output capacitor) means."""
        if at not in ("load", "first"):
            raise ValueError('at is "load" or "first" (got %r)' % (at,))
        return 2 if at == "first" and self.first is not None else 0

    def Gvc(self, s, at="load"):
        """vo/vc with the voltage loop open; at="first": v1/vc, v1 the voltage of the first of
        two filter stages (so too for Gvg and Zo)."""
        return self._resp(s, False, self._at(at), vcinj=1.0)

    def Gvg(self, s, closed=None, at="load"):
        """vo/vg; once close() was called it is the closed-loop value, unless closed=False."""
        return self._resp(s, closed, self._at(at), chan=0)

    def Zo(self, s, closed=None, at="load"):
        """vo/io, io fed into the load node; closed-loop once close() was called."""
        return self._resp(s, closed, self._at(at), chan=1)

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

    def output_ripple(self, npts=200):
        """Ripple at the operating point, V peak to peak: of the voltage of the first output
        capacitor and of the load voltage (one and the same without a second filter stage)."""
        nodes = (self.first[0] if self.first else self.out, self.out)
        w = self.wave({j: lambda k, a=a: self.net.vrow(k, a) for j, a in enumerate(nodes)},
                      npts)[1]
        return float(np.ptp(w[0])), float(np.ptp(w[1]))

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
        return _each(lambda x: self._lin(self.ev_open, x, chan=chan, vcinj=vc)[0][i], s,
                     self.T)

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
        return _each(lambda x: -(vx @ self._lin(evs, x, vcinj=1.0, cur_only=True)[0]), s,
                     self.T)

    def Tm(self, s):
        """Loop gain that a network analyzer reads (injection at the compensator's output)."""
        vx = self._loop()[0]["e"].vx

        def f(x):
            Y = vx @ self._lin(self.ev_cl, x, vcinj=1.0)[0]
            return -Y/(1.0 + Y)
        return _each(f, s, self.T)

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
        return _each(f, s, self.T)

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


def _feeds(c):
    """The node that the power stage of the converter c feeds: that of the load, or that of the
    first capacitor if a second filter stage lies between the two."""
    return "out" if c.Lf is None else "v1"


def _first(c):
    """That node and its mean voltage, for a Circuit; None without a second stage."""
    return None if c.Lf is None else ("v1", c.Vo)


def _outlet(net, c, guess, cpl):
    """What the power stage feeds: its output capacitor (or several), a second filter stage if
    there is one, and the load. guess gets a first value for every state."""
    a, one = _feeds(c), np.ndim(c.C) == 0
    for k, (C, r) in enumerate(c.bank1):
        name = "vC" if one else "vC%d" % k
        net.C(a, "0", C, name, r=r)
        guess.setdefault(name, c.Vo)
    if c.Lf is not None:
        net.L(a, "out", c.Lf, "iLf", r=c.RLf)
        guess["iLf"] = c.Io
        for k, (C, r) in enumerate(c.bank2):
            net.C("out", "0", C, "vCf%d" % k, r=r)
            guess["vCf%d" % k] = c.Vload
    _load(net, c.R, c.Vload, cpl)


def _filter(net, node, c, guess, cpl, name="iL"):
    """Output inductor from node to the output capacitor, and what follows it."""
    net.L(node, _feeds(c), c.L, name, r=c.RL)
    _outlet(net, c, guess, cpl)


class ActiveClamp:
    """Forward converter with an active clamp (Chapter 19) and peak current-mode control of
    the main transistor's current. n = Ns/Np; Ri: volts per ampere of primary current; Se:
    external ramp, V/s. The attributes are the operating point by hand: Von, Voff, De, tc and
    D as for a Forward; Dcl (part of the period in which the clamp conducts), Vcl, Imv and Imp
    (valley and peak of the magnetizing current), Ip (peak primary current), Vc, the slopes Sn,
    Sf, Sm and Sr (Sr: fall of the magnetizing current), mcDp (the common m_c D' of the two
    inductors), Qp, fr (clamp resonance), Kinf (share of a fast change of the commanded
    current that reaches the output inductor), Vsw (voltage of the main transistor), RLe
    (resistance in series with the output inductor, averaged over the period), Rlk (what
    the leakage inductance is to the clamp capacitor: a resistance across it), Rx, Ry and
    Kdc = (R || Rx || Ry)/(n Ri). sr=True: transistors as rectifiers (Chapter 21); rF is
    their on-resistance, VF is not used, tsr their dead time (default tdz); Vdt is then the
    mean voltage that their reverse conduction costs, rev says whether the inductor current
    is negative when the freewheel transistor turns off. side, ct: where and how the current
    is sensed (Chapter 28). With side="secondary" the comparator does not see the magnetizing
    current: Sm and Sr are zero, Kinf is one, and the law is that of the output inductor
    alone."""

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Ccl, Se=0.0, Llk=0.0, Rpri=0.0,
                 Rw=0.0, Rcl=0.0, Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0,
                 tdz=0.0, Dmax=0.75, Cd=None, Rd=0.0, Vsd=2.0, rsd=0.0, sr=False, tsr=None,
                 side="primary", ct=None, Lf=None, RLf=0.0, Cf=None, Rcf=0.0, shunt=None):
        kw, self.shunt = _args(locals()), shunt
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
        _stages(self, Lf, RLf, Cf, Rcf)
        Ts, (VF1, VF2), (rF1, rF2), Io = self.Ts, self.VF, self.rF, self.Io
        self.Ron = n*n*Rpri + Rsec + rF1                 # in the path of iL while Q1 is on
        self.Voff = Vo + VF2 + (rF2 + RL)*Io
        self.Von = (n*Vg - VF1 - (self.Ron + RL)*Io - Vo)*L/(L + Llk)
        if self.Von <= 0:
            raise ValueError("no operating point: n Vg less the drops is below the output "
                             "voltage")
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
        if self.Dcl <= 0:
            raise ValueError("no time is left for the clamp: the duty cycle would be %.3f" % D)
        self.Vcl = (Vg - Rpri*n*Io)*D/self.Dcl
        self.Imp = self.Imv + Vg*D*Ts/Lm
        self.Ip = n*(Io + self.dIL/2.0) + self.Imp
        self.Vsw = Vg + self.Vcl
        self.Sn, self.Sf = self.Rs*self.Von/L, self.Rs*self.Voff/L
        self.Sm, self.Sr = (Ri*Vg/Lm, Ri*self.Vcl/Lm) if prim else (0.0, 0.0)
        _droop(self, self.Ip, self.Sn + self.Sm, D*Ts, (1.0 - D)*Ts)
        self.Vc = (Ri*self.Ip if prim else self.Rs*(Io + self.dIL/2.0)) - self.Vd \
            - (self.Sn + self.Sm)*(td + tf) + Se*(D*Ts - td + tdz)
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
        self.Kdc = R/self.Rdc/((1.0/self.Rdc + gx_ + gy_)*self.Rs)
        _behind(self, shunt, kw)

    Znet = Buck.Znet

    def ramp(self, Qp=1.0):
        """External ramp slope in V/s for which the current loop has this Q_p."""
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf + self.Sm + self.Sr) \
            - self.Sn - self.Sm + self.Sd

    def pocket(self, s, at="load"):
        """Model of Chapter 19: Gvc, Gvg, Zo. The sum of the reflected inductor current and
        the magnetizing current obeys the one-line law; the clamp branch (Lm in series with
        the clamp capacitor) takes its share of that sum. The leakage inductance moves charge
        into the clamp capacitor at every turn-off: the resistance Rlk across it, the current
        glk per ampere of load into it, and the bias of the magnetizing current."""
        if self.hand is not None:                # a shunt with all that it brings along
            return self.hand.pocket(s, at)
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
        Zs = self.Znet(s)                        # what the stage feeds, and what follows it
        Z = Zs[0]
        shown, more = _settling(self, s)
        A = _he(s*T)*shown + s*T*m
        inv_Rx = (T/L)*(m - 0.5 + th + more)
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
            return _beyond(Zs, at, np.exp(-s*self.td)*Z/(self.Rs*q), Z*n*gx/q, Z*(A + eps)/q)
        Vb = s*L + self.RLe + Z - n*Dp*Dp*Zcl*beta                   # drives the clamp branch
        q = A + Z*inv_Rx + eps + kcl*Zcl*beta/n + Y*(A + rho)*Vb
        gg = n*gx + (T/(n*self.Lm))*(D*(m - 1.0 + D/2.0) + th) + kcl*Zcl*bz*De \
            + Y*(A + rho)*n*(De - D*Dp - n*Dp*Dp*Zcl*bz*De)          # from the input voltage
        Vz = 1.0 - n*Dp*Dp*Zcl*bz
        num = A + eps + kcl*Zcl*(beta - bz*Z)/n + Y*(A + rho)*(Vb - Z*Vz)
        den = inv_Rx + kcl*Zcl*bz/n + Y*(A + rho)*Vz
        return _beyond(Zs, at, np.exp(-s*self.td)*Z/(self.Rs*q), Z*gg/q, Z*num/(num + Z*den))

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        net, tdz = Net(), self.tdz
        guess = {"iL": self.Io, "vcl": self.Vcl, "im": self.Imv}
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
        _filter(net, "x", self, guess, cpl)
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
        sense = [("Q1", 1.0)] if self.side == "primary" else [("iL", 1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        top = self.Ri*self.Ip if self.side == "primary" else self.Rs*self.Ipk
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vload,
                    Se=self.Se, tb=self.tb, **_net_of(self), tarm=tdz, Dmax=self.Dmax,
                    guess=guess, Vc0=top - self.Vd + self.Se*self.D*self.Ts,
                    first=_first(self))
        if self.sr or self.ct:       # a current that a transistor cuts off leaves a trace of
            c.ptol = 1e-8            # rounding in the state: the orbit closes less sharply
        c.valley = self.Io - self.dIL/2
        return c

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the main
        transistor, x0 the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td - self.tdz)/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp, sense) if comp is not None else c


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
    the current is sensed (Chapter 28). With side="secondary" it is the current of the output
    inductor (center tap only), which says nothing of the magnetizing current: nothing then
    centers the flux, and the exact model shows it."""
    _bridge, Lr, shifted, tdz, Cb = False, 0.0, False, 0.0, None

    def __init__(self, Vg, Vo, n, L, C, Rc, R, Fs, Ri, Lm, Se=0.0, Llk=0.0, Rpri=0.0, Rw=0.0,
                 Rsec=0.0, RL=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.9,
                 Vsd=2.0, rsd=0.0, doubler=False, dtd=0.0, L2=None, RL2=None, sr=False,
                 tsr=None, tsoff=None, side="primary", ct=None, Lf=None, RLf=0.0, Cf=None,
                 Rcf=0.0, shunt=None):
        kw, self.shunt = _args(locals()), shunt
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
        _stages(self, Lf, RLf, Cf, Rcf)
        self._hand()
        _behind(self, shunt, kw)

    def _hand(self):
        n, L, T, Lm, Lr, Vg, Vo = self.n, self.L, self.Ts, self.Lm, self.Lr, self.Vg, self.Vo
        Llk, Rpri, Rsec, RL = self.Llk, self.Rpri, self.Rsec, self.RL
        sr, Vsd, tsr, rF = self.sr, self.Vsd, self.tsr, self.rF
        VF, Io = 0.0 if sr else self.VF, self.Io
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
                    if self.Von <= 0 or De >= 2:
                        raise ValueError("no operating point: n Vg less the drops is below "
                                         "twice the output voltage")
                self.Roff = RL + 2*rF/(2.0 - De)
                self.dIL = self.Von*De*T/L
                Iavg, self.TL, self.Dph = Io/2, 2*T, De/2
            else:
                self.N, self.Lc = 1, Llk/2 + n*n*Lr
                self.Ron = n*n*Rpri + Rsec + rF + RL
                self.Von = (Vp - VF - self.Ron*Io - Vo)*L/(L + Ls)
                if self.Von <= 0:
                    raise ValueError("no operating point: n Vg less the drops is below the "
                                     "output voltage")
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
        # the energy of the leakage inductance goes back to the input through the transistors that
        # are off; in a phase-shifted bridge Lr does the same at the start of every half-cycle
        Qr = 0.5*self.Lc*(self.Iv if self.shifted else self.Ipk)**2/Vg
        _droop(self, self.Ip, self.Sn + self.Sm, self.D*T, (1.0 - self.D)*T, Qr)
        self.mS = (self.Sn + self.Sm + self.Se - self.Sd)/(self.Sn + self.Sf)
        self.mm = self.Sm/(self.Sn + self.Sf)
        self.mc = self.mS - self.mm
        _qp(self, self.mc, self.Se != 0, "m_S - m_m")
        # with diodes the hand values hold while the rectifiers change over as assumed
        self.ccm = bool(sr or (self.Iv > 0 and self.tc >= 0))
        th = (self.td + self.tf)/self.TL
        self.inv_Rx = (self.TL/L)*(self.mS - self.mm/2 - 0.5 + th)       # of one inductor
        self.gx = (self.TL/L)*(self.Dph*(self.mS - self.mm/2 - 1.0 + self.Dph/2) + th)
        vk = kd*Vsd if sr else 0.0               # drives the commutation along with n Vg
        kcom = (self.Se - self.Sd + self.phi*self.Sm/2)*self.kc*self.Lc/(self.Rs*(n*Vg + vk))
        Rdt = vk*self.kc*self.Lc/((n*Vg + vk)*self.TL)       # what Vdt adds per ampere
        self.eps = (self.Roff + Rdt)*(self.inv_Rx - self.gx) + self.gx*self.Ron + kcom \
            - (Rpri*De*T/(2*Lm) if prim else 0.0)
        self.gxc = kcom*self.Iv/Vg               # the commutation time falls as vg rises
        self.Rx = 1.0/(self.N*self.inv_Rx)
        self.Kdc = self.N/(self.Rs*((1.0 + self.eps)/self.Rdc + self.N*self.inv_Rx))
        self.Kdc *= self.R/self.Rdc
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
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (1.0/(np.pi*Qp) + 0.5)*(self.Sn + self.Sf) - self.Sn + self.Sd

    def bias(self, dtd=None):
        """Mean magnetizing current, A, that the control sets up if QB turns off dtd later
        than QA (default: the dtd of this converter)."""
        if self.side != "primary":
            raise ValueError("with the current sensed on the secondary side the control sets "
                             "no bias: nothing centers the flux")
        dtd = self.dtd if dtd is None else dtd
        return -(self.Sn + self.Sm + self.Se - self.Sd)*dtd/(2.0*self.Ri)

    Znet = Buck.Znet

    def pocket(self, s, at="load"):
        """Hand model of Chapter 20: Gvc, Gvg, Zo. The one-line law with the flux term:
        iL [He + s T (mS - mm/(1 + e^(sTs)))] = e^(-s td) vc/(n Ri) - vo/Rx + gx vg, He and T
        those of one inductor (T = Ts, with a doubler 2 Ts), losses as eps."""
        if self.hand is not None:                # a shunt with all that it brings along
            return self.hand.pocket(s, at)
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
                  "(Chapter 28). Look at multipliers() of the exact model")
        s = np.asarray(s, dtype=complex)
        n, T, TL, N = self.n, self.Ts, self.TL, self.N
        Zs = self.Znet(s)
        Z = Zs[0]
        A = _he(s*TL)*_settling(self, s)[0] + s*TL*(self.mS - self.mm/(1.0 + np.exp(s*T)))
        # the magnetizing current at the trip: its swing follows the whole on-time, and the
        # comparator sees it td before the end
        gg = n*self.gx + self.gxc
        if self.side == "primary":
            gg = gg - (self.De*T/(1.0 + np.exp(-s*T)) - self.td)/(n*self.Lm)
        q = A + self.eps + N*Z*self.inv_Rx
        return _beyond(Zs, at, np.exp(-s*self.td)*N*Z/(self.Rs*q), N*Z*gg/q,
                       Z*(A + self.eps)/q)

    def _winding(self):
        """The winding's part of Rpri. The diodes of a netlist without any resistance there do
        not settle: where Rw is left out, a quarter of Rpri is taken. Less than 0.1 mOhm is
        taken as 0.1 mOhm, or rounding would hide it (the sum stays Rpri)."""
        if self.Rw > 0:
            return max(self.Rw, 1e-4)
        return 0.0 if self.shifted else 0.25*self.Rpri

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

    def _start(self):
        """Valley current and magnetizing current from which the search for the cycle starts.
        Diodes at light load: the hand model's valley is negative there, so take currents
        that they can carry."""
        if self.sr:
            return self.Iv, self.Imv
        Iv = max(self.Iv, 0.0)
        return Iv, min(max(self.Imv, -self.n*Iv), self.n*Iv)

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        net, n, Llk, flt = Net(), self.n, self.Llk, {}
        _source(net, src, flt, self.Vg, self.Vo**2/self.Rdc)
        prog, g0, sense, guess = self._primary(net)
        guess.update(flt)
        net.L("core", "0", self.Lm, "im")
        (Iv, Im), dI = self._start(), self.dIL
        guess["im"] = Im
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
            _filter(net, "x1", self, guess, cpl, "iL1")
            net.L("x2", _feeds(self), self.L if self.L2 is None else self.L2, "iL2",
                  r=self.RL if self.RL2 is None else self.RL2)
            guess.update(iL1=Iv, iL2=Iv + dI/(2.0 - self.De))
        else:                                    # two halves, center tap grounded
            net.W("sa", "0", n, name="WsA")
            net.W("0", "sb", n, name="WsB")
            for h, sg in (("A", -1.0), ("B", 1.0)):
                a, m = "s" + h.lower(), "m" + h.lower()
                if Llk > 0:              # at the clock B carries the freewheeling current, or
                    net.L(a, m, Llk, "i" + h, r=self.Rsec)           # the two share it
                    guess["i" + h] = (Iv + sg*Im/n)/2 if self.both else \
                        (0.0 if h == "A" else Iv)
                else:
                    net.R(a, m, max(self.Rsec, 1e-9))
                if self.sr:
                    net.Q("x", m, "QS" + h, ron=self.rF, vsd=self.Vsd, rsd=self.rsd)
                else:
                    net.D(m, "x", "D" + h, vf=self.VF, rf=self.rF)
            _filter(net, "x", self, guess, cpl)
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
        c = Circuit(net, prog, g0, self.Ts, self.Ri, sense, self.Vg, self.Vload, Se=self.Se,
                    tb=self.tb, **_net_of(self), tarm=self.ton, Dmax=self.Dmax, guess=guess,
                    Vc0=self.Vc, first=_first(self))
        if self._bridge:                         # the ties that hold a floating leg make the
            c.tol, c.ptol = 1e-8, 1e-9           # equations stiff: rounding is larger
        if self.sr or self.ct:
            c.ptol = max(c.ptol, 1e-8)
        return c

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle per clock period
        (clock to turn-off), x0 the states at the clock that turns QA on."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td - (0.0 if self.shifted else self.ton))/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp, sense) if comp is not None else c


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
            Iv, Im = self._start()
            guess["ip"] = Im - self.n*Iv if self.shifted else 0.0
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


def _merge(f):
    """The frequencies f in rising order, each of them once."""
    f = np.sort(f)
    return f[np.append(True, np.diff(f) > 1e-7*f[1:])]


def _rings(mu, T, a, b):
    """The frequencies in Hz between a and b at which a converter rings: they belong to the
    multipliers mu of its map over the cycle T. Each comes with two neighbors at half its
    width. A narrow peak of a response stands at one of them, where a plain grid may step
    over it."""
    r, g = abs(mu), abs(np.angle(mu))/(2*np.pi)
    keep = (r > 0.2) & (g > 1e-6)
    g, w = g[keep], abs(np.log(r[keep]))/(2*np.pi)
    k = np.arange(np.floor(b*T) + 1.0)[:, None]
    x = np.concatenate([k + g, k + 1.0 - g])
    y = np.concatenate([x - w, x, x + w]).ravel()/T
    y = y[(y > a) & (y < b)]
    return _merge(y) if y.size else y


def _with_rings(e, f, opened=False):
    """The grid f with the frequencies at which the exact model e rings, its voltage loop as
    it is or opened."""
    if not opened:
        mu = e.multipliers()
    else:
        mu = e._open.multipliers() if hasattr(e, "_open") else e.multipliers(closed=False)
    return _merge(np.append(f, _rings(mu, e.T, f[0], f[-1])))


def _away(m):
    """Distance in degrees of a phase margin m from the nearest odd multiple of 180 degrees."""
    return abs(m - 360.0*np.round(m/360.0))


def crossover(e, fmin=10.0, npts=600, every=False):
    """Crossover frequency in Hz of the loop gain Tv of an exact model whose voltage loop is
    closed, and the phase margin there in degrees: (fx, pm). The first downward crossing
    of 0 dB below half the switching frequency counts; (nan, nan) if there is none. The
    phase is followed from fmin upward (where it is taken between -360 and 0 degrees: near
    -90 with an integrator, near -270 if the load makes the plant unstable, Chapter 25), so
    a loop whose phase has passed -180 degrees gets a negative margin. A positive margin
    does not prove stability: see gain_margin() and multipliers(). If the loop gain of a stable
    loop crosses 0 dB again and comes closer to -180 degrees there, a warning says so:
    margins() returns the smallest margin.
    every=True: all crossings of 0 dB up to there, as a list of (Hz, margin in degrees,
    "down" or "up")."""
    Ts = getattr(e, "Ts", None) or e.T
    f = _with_rings(e, np.logspace(np.log10(fmin), np.log10(0.499/Ts), npts), opened=True)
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
    if not down:
        return np.nan, np.nan
    near = min(out, key=lambda c: _away(c[1]))
    if _away(near[1]) < _away(down[0][1]) - 1e-6 and e.stable():
        _warn("the loop gain crosses 0 dB %d times, and at %.4g Hz its phase is only %.1f "
              "degrees away from -180: that margin counts, see margins()"
              % (len(out), near[0], _away(near[1])))
    return down[0][:2]


def margins(e):
    """What a designer reads off a closed voltage loop: (crossover frequency in Hz, phase margin
    in degrees, gain margin in dB). The crossover is the first downward crossing of 0 dB, as in
    crossover(). The phase margin is the smallest of all crossings, whether the gain falls or
    rises there: at that one the loop comes closest to an oscillation. An unstable loop has
    no margins: they are nan."""
    cross = crossover(e, every=True)
    fx = next((c[0] for c in cross if c[2] == "down"), np.nan)
    if not e.stable():
        return fx, np.nan, np.nan
    return fx, min((_away(c[1]) for c in cross), default=np.nan), 20*np.log10(e.gain_margin()[0])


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
                 td=0.0, tb=0.0, tf=0.0, Dmax=0.9, Lf=None, RLf=0.0, Cf=None, Rcf=0.0,
                 shunt=None):
        kw, self.shunt = _args(locals()), shunt
        _one(C=C, Rc=Rc)
        _need(Vg=Vg, Vo=Vo, L=L, C=C, R=R, Fs=Fs, Ri=Ri)
        _nonneg(Rc=Rc, RL=RL, Ron=Ron, VF=VF, rF=rF, td=td, tb=tb, tf=tf)
        _finite(Se=Se)
        _part(Dmax=Dmax)
        self.Vg, self.Vo, self.L, self.C, self.Rc, self.R = Vg, Vo, L, C, Rc, R
        self.Fs, self.Ts, self.Ri, self.Se = Fs, 1.0/Fs, Ri, Se
        self.RL, self.Ron, self.VF, self.rF = RL, Ron, VF, rF
        self.td, self.tb, self.tf, self.Dmax = td, tb, tf, Dmax
        _stages(self, Lf, RLf, Cf, Rcf)
        self._hand()
        _behind(self, shunt, kw)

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
        if len(up) == 0 and self.cg and self.Vo <= self.Vg:
            raise ValueError("a boost converter needs Vo above Vg (got %g V from %g V)"
                             % (self.Vo, self.Vg))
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
        gl = 1.0/self.Rdc + self.Gp + self.Do/(self.Roff*(1.0 + self.eps))
        self.Kdc = self.Do/(Ri*(1.0 + self.eps)*gl)*(self.R/self.Rdc)
        self.wp = gl/self.Cdc                    # the capacitor against load, stage and law
        self.wz = 1.0/(self.Rc*self.C) if self.Rc > 0 else np.inf
        self.geq = self.ag*IL/Vap + self.Do*self.gg/(1.0 + self.eps)
        self.Iocrit = Dp*self.dIL/2.0

    Znet = Buck.Znet

    def ramp(self, Qp=1.0):
        """External ramp (V/s) for a given Qp at this operating point."""
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (0.5 + 1.0/(np.pi*Qp))*(self.Sn + self.Sf) - self.Sn

    def pocket(self, s, at="load"):
        """Hand model: the one-line law in von and voff, and the output current
        D' iL - IL d with its right-half-plane zero. Returns Gvc, Gvg, Zo."""
        if self.hand is not None:                # a shunt with all that it brings along
            return self.hand.pocket(s, at)
        if not self.ccm:
            raise ValueError("below %.2f A the inductor current reaches zero: the hand model "
                             "is for continuous conduction, use Exact" % self.Iocrit)
        _blank(self.D*self.Ts - self.td, self.tb)
        _command(self, self.D*self.Ts - self.td)
        _undamped(self)
        s = np.asarray(s, dtype=complex)
        Zs = self.Znet(s)
        Z = Zs[0]
        q = _he(s*self.Ts)*_settling(self, s)[0] + s*self.Ts*self.mcDp + self.eps
        N = self.Do*(1.0 - s/self.wrz)            # inductor current to output current
        den = q*(1.0 + Z*self.Gp) + Z*N/self.Roff
        return _beyond(Zs, at, np.exp(-s*self.td)*Z*N/(self.Ri*den),
                       Z*(N*self.gg + q*self.ag*self.IL/self.Vap)/den, Z*q/den)

    def _net(self, src, guess, cpl):
        net = Net()
        _source(net, src, guess, self.Vg, self.Vo*self.Io)
        net.L("in", "sw", self.L, "iL", r=self.RL)
        net.Q("sw", "0", "Q1", ron=self.Ron)
        net.D("sw", _feeds(self), "D1", vf=self.VF, rf=self.rF)
        _outlet(net, self, guess, cpl)
        return net

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        prog = [[("clk", 0.0, {"Q1": 1}), ("trip", self.td, {"Q1": 0})]]
        guess = {"iL": max(self.Iv, 0.0)}
        return Circuit(self._net(src, guess, cpl), prog, {"Q1": 0}, self.Ts, self.Ri,
                       _where(self, "Q1", "iL"), self.Vg, self.Vload, Se=self.Se, tb=self.tb,
                       **_net_of(self), Dmax=self.Dmax, guess=guess, Vc0=self.Vc,
                       first=_first(self))

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the switch, x0
        the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D = (c.ttrip[0] + self.td)/self.Ts
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp, sense) if comp is not None else c


class BuckBoost(Boost):
    """Inverting buck-boost converter with peak current-mode control (Chapter 23), in
    continuous conduction. Vo is the magnitude of the output voltage, which is negative
    against the input's return; IL is the sum of the input current and the load current.
    Parameters and attributes as for Boost, with Vap = Von + Voff near Vg + Vo."""

    cg = 0.0

    def _net(self, src, guess, cpl):                  # node a is the common rail, node "0"
        net, a = Net(), _feeds(self)             # the negative output: v(a) = |vo|. A second
        # stage has its inductor in the common rail here; it belongs into the other one, and
        # for the load, which has no other connection, that is the same circuit
        _source(net, src, guess, self.Vg, self.Vo*self.Io, ret=a)
        net.Q("in", "sw", "Q1", ron=self.Ron)
        net.L("sw", a, self.L, "iL", r=self.RL)
        net.D("0", "sw", "D1", vf=self.VF, rf=self.rF)
        _outlet(net, self, guess, cpl)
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
    then those of that one, and V2 is the second output voltage as the turns give it. That
    is right at low frequency. Higher up the leakage inductances part the two capacitors, and
    only Exact follows them; it also has the V2 that the leakage inductances leave."""

    def __init__(self, Vg, Vo, n, Lm, C, Rc, R, Fs, Ri, Se=0.0, Llk=0.0, Rpri=0.0, Rsec=0.0,
                 VF=0.0, rF=0.0, Rcl=None, Ccl=None, td=0.0, tb=0.0, tf=0.0, Dmax=0.9,
                 kind="clamp", ct=None, n2=None, C2=None, Rc2=0.0, R2=None, Llk1=0.0, Llk2=0.0,
                 Rsec2=0.0, VF2=0.0, rF2=0.0, Lf=None, RLf=0.0, Cf=None, Rcf=0.0, shunt=None):
        kw, self.shunt = _args(locals()), shunt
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
        self.first, self.second, self._told = (C, Rc, R), None, False
        if n2 is not None:
            if Lf is not None:
                raise ValueError("a second filter stage is worked out for a flyback converter "
                                 "with one output")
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
        self.L = n*n*Lm
        _stages(self, Lf, RLf, Cf, Rcf)
        self._hand()
        _behind(self, shunt, kw)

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
        over = None
        for it in range(400):
            Is = Im/n
            Vor = (self.Vo + self.VF + (self.rF + self.Rsec)*Is + self.Rc*(Is - Io))/n
            Vonp = (Vg - self.Rpri*Im)*Lm/(Lm + Llk)   # across Lm while it is charged
            De = Vor/(Vonp + Vor)
            dIm = Vor*(1.0 - De)*Ts/Lm
            Ipk, Iv = Im + dIm/2.0, Im - dIm/2.0
            Vcl, tc = self._clamp(Ipk, Vor)
            tc2 = Llk*max(Iv, 0.0)/(Vg + Vor)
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
            Im = new if it < 60 else Im + 0.3*(new - Im)
        else:
            # What the resistances and the leakage inductance take grows with the current:
            # there is a largest load, and beyond it no current feeds the output.
            if not (abs(new - Im) < 1e-6*abs(Im) and 0.0 < De < 1.0):
                Iv, over = np.inf, "drops"
        return dict(Im=Im, De=De, Ipk=Ipk, Iv=Iv, Vor=Vor, Vonp=Vonp, Vcl=Vcl, tc=tc, tc2=tc2,
                    D=De + tc2/Ts, Ds=1.0 - De, over=over)

    def _dcm(self, Io):
        """Discontinuous conduction by hand for a load current Io (a dict)."""
        n, Lm, Llk, Ts, Vg = self.n, self.Lm, self.Llk, self.Ts, self.Vg
        Lp = Lm + Llk
        if self.Vo + self.VF <= self.Rc*Io:
            raise ValueError("no operating point: the load current takes %.3g V in the "
                             "resistance of the output capacitor, more than the output "
                             "voltage" % (self.Rc*Io))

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
        elif out(top)[0] <= Io:
            clamp = "the clamp resistor, Rcl = %.4g ohm, or " % self.Rcl if self.Rcl else ""
            raise ValueError("no operating point at this load: %sthe resistances of the secondary "
                             "side take the energy meant for the output" % clamp)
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
        if o["over"] == "tc":
            raise ValueError("the hand model finds no operating point at this load: the "
                             "leakage inductance would take the whole off-time to hand its "
                             "current over to the secondary. Two switches leave it only "
                             "Vg - Vor for that; give the secondary more turns")
        self.ccm = o["Iv"] > 0 and not o["over"]
        if o["over"]:                                  # discontinuous, or not at all
            d = self._dcm(Io)
            if not (d["Vonp"] > 0 and d["D"] + d["Ds"] <= 1.0):
                raise ValueError("no operating point at this load: with more current the "
                                 "resistances, the leakage inductance and its clamp take more "
                                 "than the output gains. Lower them or the load, or raise the "
                                 "input voltage")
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

    def _parted(self):
        """Warn, once, that two outputs are not one above a few kilohertz. Each capacitor then
        has only its own share of the current, and the regulated one's share of the current may
        be larger or smaller than its share of the capacitance."""
        if self.second is None or self._told:
            return
        self._told = True
        off = 20*np.log10(self.R*self.C/(self.first[2]*self.first[0]))
        way = "" if abs(off) < 1.0 else ", and vo/vc is %s than this model says, by something " \
            "like %.0f dB" % ("higher" if off > 0 else "lower", abs(off))
        _warn("the hand model takes the two outputs for one. Above a few kilohertz, at light "
              "load far below that, their capacitors part%s: use Exact there" % way)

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
        gl = 1.0/self.Rdc + self.Gp0 + self.Do0/(self.Roff*(1.0 + self.eps))
        self.Kdc = self.Do0/(n*self.Ri*(1.0 + self.eps)*gl)*(self.R/self.Rdc)
        self.wp = gl/self.Cdc
        self.geq = (n*self.kL*(De*IL/Vap + self.Do0*self.gon/(1.0 + self.eps)) + self.a2
                    + self.avg)

    def _small_dcm(self, o):
        """The converter as a source of charge packets: the peak current sets the charge,
        and the rectifier delivers it in the time Ds Ts after the switch has opened."""
        n, Lm, Ts, td, Ri = self.n, self.Lm, self.Ts, self.td, self.Ri
        Lp, Ipk = Lm + self.Llk, self.Ipk
        self.IL = Ipk/(2.0*n)
        # The mean output current is Ipk (Lm Ipk/Vor - tc)/(2 n Ts). An ampere more of peak
        # current raises Vor by rv ohm (the drops of the secondary), a volt more at the output
        # by 1/n. With the clamp voltage held, a volt more of Vor costs aor + acl/n amperes at
        # the output. kpk: output current per ampere of peak current; Gp: the stage as a load
        # on its output. Where the clamp voltage follows, it gives back kcl and acl/n^2.
        rv = (self.rF + self.Rsec + self.Rc)/(2.0*n*n)
        aor = Lm*(Ipk/self.Vor)**2/(2.0*n*Ts)
        self.kcl = self.tc/(n*Ts) + self.acl/n*rv
        self.kpk = Lm*Ipk/(self.Vor*n*Ts) - aor*rv - self.kcl
        self.Gp = (aor + self.acl/n)/n
        self.kpk0 = self.kpk + self.kcl*self.Hcl0
        self.Gp0 = self.Gp - self.acl/n**2*self.Hcl0
        self.t1 = self.ton - td                        # the comparator trips
        self.gvc = 1.0/(Ri*self.mc)                    # peak current per volt of control
        # and per volt of input: a sense filter makes the comparator see the ramp tf late
        self.gpk = (self.t1*(1.0 - 1.0/self.mc) + td + self.tf/self.mc)/Lp
        self.rho = self.Sf/self.Sn                     # on-time over fall time
        gl = 1.0/self.Rdc + self.Gp0
        self.Kdc = self.kpk0*self.gvc/gl*(self.R/self.Rdc)
        self.wp = gl/self.Cdc
        self.geq = self.kpk0*self.gpk + self.avg
        self.wrz, self.Qp = np.inf, 0.0
        self.tlag = td + 0.5*(self.ton + self.Ds*Ts)   # delay of the packet at low frequency

    def ramp(self, Qp=1.0):
        """External ramp (V/s) for a given Qp at this operating point, which has to be
        one of continuous conduction."""
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
        return (0.5 + 1.0/(np.pi*Qp))*(self.Sn + self.Sf) - self.Sn + self.Sd

    # ---------------------------------------------------------------- hand model
    Znet = Buck.Znet

    def pocket(self, s, at="load"):
        """Hand model of Chapter 24. Continuous conduction: the model of Chapter 23 through
        the turns ratio. Discontinuous conduction: charge packets, a first-order plant with
        the delay of a packet. Returns Gvc, Gvg, Zo."""
        if self.hand is not None:                # a shunt with all that it brings along
            return self.hand.pocket(s, at)
        _blank(self.ton - self.td, self.tb)
        _command(self, self.ton - self.td)
        self._parted()
        s = np.asarray(s, dtype=complex)
        n, Ts = self.n, self.Ts
        Zs = self.Znet(s)
        Z = Zs[0]
        H = self._Hcl(s)
        Gp = self.Gp - self.acl/n**2*H
        if self.ccm:
            _undamped(self)
            q = _he(s*Ts) + s*Ts*self.mcDp + self.eps
            N = self.Do + self.tc/Ts*H - s*self.L*self.IL/self.Vap
            den = q*(1.0 + Z*Gp) + Z*N/self.Roff
            kg = n*self.kL                             # volts at Lm, seen from the secondary
            return _beyond(Zs, at, np.exp(-s*self.td)*Z*N/(n*self.Ri*den),
                           Z*(kg*(N*self.gon + q*self.De*self.IL/self.Vap)
                              + q*(self.a2 + self.avg))/den, Z*q/den)
        kpk = self.kpk + self.kcl*H
        E = _ex(s*self.Ds*Ts)                          # a packet is spread over Ds Ts
        phi = _ex(s*self.t1)                           # vg acts all through the on-time
        Lp = self.Lm + self.Llk
        gI = (self.t1*phi*(1.0 - 1.0/self.mc) + self.td + self.tf/self.mc)/Lp
        gt = self.rho*(self.t1*phi - self.tf)/(Lp*self.mc)   # what shifting the packet does
        den, dly = 1.0 + Z*Gp, np.exp(-s*self.td)
        return _beyond(Zs, at, dly*Z*kpk*self.gvc*((1.0 + self.rho)*E - self.rho)/den,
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
        two = self.second
        net.W("0", "s1", n, name="Ws")                 # dot at the return: it conducts when
        a = "s1"                                       # the switch is off
        if two is not None and two[4] > 0:
            net.L("s1", "s2", two[4], "i1", r=self.Rsec)
            a = "s2"
        elif self.Rsec > 0:
            net.R("s1", "s2", self.Rsec)
            a = "s2"
        net.D(a, _feeds(self), "D1", vf=self.VF, rf=self.rF)
        if two is None:
            _outlet(net, self, guess, cpl)
            return net
        C, Rc, R = self.first                          # of the first output alone
        net.C("out", "0", C, "vC", r=Rc)
        _load(net, R, self.Vo, cpl)
        _second(net, *two)
        guess.update(vC=self.Vo, v2=self.V2)
        return net

    def circuit(self, src=None, cpl=0.0):
        """The converter as a netlist with its gate program (a Circuit, not yet solved)."""
        prog = [[("clk", 0.0, {"Q1": 1}), ("trip", self.td, {"Q1": 0})]]
        guess = {"im": max(self.Iv, 0.0)}
        if self.Llk > 0 and self.kind == "clamp":
            guess["vcl"] = self.Vcl
        net, sense = self._net(src, guess, cpl), [("Q1", 1.0)]
        if self.ct is not None:
            sense = self.ct._net(net, sense, self.Ri, guess)
        c = Circuit(net, prog, {"Q1": 0}, self.Ts, self.Ri, sense,
                    self.Vg, self.Vload, Se=self.Se, tb=self.tb, **_net_of(self),
                    Dmax=self.Dmax, guess=guess, Vc0=self.Vc, first=_first(self))
        c.ptol = 1e-8                # a current that a diode cuts off leaves a trace of
        return c                     # rounding in the state: the orbit closes less sharply

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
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
        return c.close(comp, sense) if comp is not None else c


# ---------------------------------------------------------------- Chapter 28: the bias supply
class Flybuck:
    """Isolated buck converter ("flybuck") with peak current-mode control (Chapter 28): a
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
                 Rsec=0.0, Ron=0.0, Rlo=0.0, VF=0.0, rF=0.0, td=0.0, tb=0.0, tf=0.0, Dmax=0.7,
                 shunt=None):
        kw, self.shunt = _args(locals()), shunt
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
        _behind(self, shunt, kw)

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
            if not f(-10.0*Emax) > 0.0 > f(Emax):
                raise ValueError("no operating point: the resistance of the lower switch and "
                                 "of the windings takes more than the outputs leave. Lower it "
                                 "or the loads")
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
        if self.hand is not None:                # a shunt adds to the ramp or takes from it
            return self.hand.ramp(Qp) - self.extra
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

    def pocket(self, s, at="load"):
        """Hand model of Chapter 28 for the regulated output: Gvc, Gvg, Zo."""
        if self.hand is not None:                # a shunt with all that it brings along
            return self.hand.pocket(s, at)
        self._ready()
        return self._both(np.asarray(s, dtype=complex))[:3]

    def second(self, s):
        """Hand model of Chapter 28 for the isolated output: v2/vc."""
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
                    self.Vo, Se=self.Se, tb=self.tb, **_net_of(self), Dmax=self.Dmax, guess=guess,
                    Vc0=self.Vc)
        c.ptol = 1e-8                # see Forward.circuit
        return c

    def exact(self, comp=None, src=None, cpl=0.0, sense="load"):
        """Exact model: the solved Circuit, with the voltage loop closed if a compensator is
        given, behind the filter src if one is given. D is the duty cycle of the upper switch,
        V2 the mean voltage of the isolated output, x0 the states at the clock."""
        c = self.circuit(src, cpl).solve()
        c.D, c.V2 = (c.ttrip[0] + self.td)/self.Ts, c.mean("out2")
        c.x0 = dict(zip(c.net.st, c.orbit["x"]))
        return c.close(comp, sense) if comp is not None else c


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
    primary side (Chapter 29).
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
        Vs, Vl = c.Vo if out else feed, getattr(c, "Vload", c.Vo)      # (the divider: the load)
        _need(feed=Vs)
        if Vl <= Vref:
            raise ValueError("the output, %.3g V, is not above the reference, %.3g V: there is no "
                             "divider that would fit" % (Vl, Vref))
        for k, v in list(locals().items()):
            if k not in ("self", "c", "out", "k", "v", "Vl"):
                setattr(self, k, v)
        self.c, self.Vc = c, c.Vc if Vc is None else Vc
        self.Rl = Ru*Vref/(Vl - Vref)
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
                  "transfer ratio: %.3g Ohm at most (Chapter 29)" % (RLED, self.RLmax))
        if self.IK < Ikmin:
            _warn("the TL431 gets %.2g mA and needs %.2g mA: a smaller Rb (Chapter 29)"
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
        (rad/s; the pole of the plant) and the LED on the output, or on the first capacitor
        if there are two filter stages. Give the largest CTR."""
        _need(fx=fx, wz=wz, Ru=Ru)
        t = cls(c, 1e-3, 1.0/(wz*Ru), Ru=Ru, **kw)
        if not isinstance(t.feed, str) or t.R2:
            raise ValueError("design is for RLED on the output and no R2")
        s = np.array([2j*np.pi*fx])
        G = pocket(c, s)[0]*A_of_s(t.comp, s)
        if getattr(c, "Lf", None) is not None:                         # split feedback
            G = (pocket(c, s, "first")[0] + pocket(c, s)[0]*t.wz/s)*t.kp/(1.0 + s/t.wo)
        want = t.kp/abs(G)[0]                                          # kp for |T(fx)| = 1
        R = ((1.0 + t.alpha)*t.CTR*t.Rpu/(t.kd*want) - t.rd)/(1.0 + t.rd/t.Rb)
        if R <= 0:
            raise ValueError("no RLED is small enough: the LED's own resistance, %.3g Ohm at %.2g "
                             "mA, leaves a gain of %.3g, and this crossover needs %.3g"
                             % (t.rd, 1e3*t.IF, t._gain(0.0), want))
        return cls(c, R, 1.0/(wz*Ru), Ru=Ru, **kw)


SPREADS = dict(                             # the assumptions of Table 29.1; use those of your parts
    # name: ((tolerance), (drift: temperature, bias, age)), each a pair of factors
    C=((0.80, 1.20), (0.80, 1.10)),         # output capacitor, polymer tantalum
    Rc=((0.50, 1.00), (1.00, 2.00)),        # its ESR, the limit of the data sheet as nominal value
    L=((0.80, 1.20), (0.90, 1.00)),         # inductor with a powder core at its current
    Lg=((0.90, 1.10), (0.95, 1.00)),        # inductance of a gapped core (flyback transformer)
    Lm=((0.75, 1.25), (1.00, 1.00)),        # magnetizing inductance without a gap
    Llk=((0.70, 1.30), (1.00, 1.00)),       # leakage inductance
    Ri=((0.97, 1.03), (0.98, 1.02)),        # current sense
    Se=((0.80, 1.20), (1.00, 1.00)),        # ramp generator
    Fs=((0.90, 1.10), (1.00, 1.00)),        # clock
    td=((0.50, 2.00), (1.00, 1.00)),        # delay from the comparator to the switch
    R1=((0.999, 1.001), (0.99575/0.999, 1.00425/1.001)),  # absolute total ±0.425% per resistor
    R2=((0.999, 1.001), (0.99575/0.999, 1.00425/1.001)),
    C1=((0.95, 1.05), (0.98, 1.02)),
    C2=((0.95, 1.05), (0.98, 1.02)),
    kr=((0.80, 1.20), (0.80, 1.40)),        # all resistances of windings and switches together
    VF=((0.90, 1.10), (0.75, 1.15)))        # drop of the rectifiers


def parts2(R2, C1, C2=0.0, R1=None, gm=None, beta=1.0, kd=1.0):
    """The Type II compensator from its parts: R2 in series with C1, C2 across the two
    (Chapters 10, 30 and 31). With R1, the input resistor, it is built around an operational
    amplifier; with gm around a transconductance amplifier, behind a divider of the ratio
    beta = Vref/Vo, and the parts go from its output to ground. With both, the parts of a
    transconductance amplifier go from its output to its inverting input, and R1 is the upper
    resistor of the divider. Between zero and pole the gain is R2/R1, or beta gm R2, or
    R2/(R1 + 1/(beta gm)), times C1/(C1 + C2). kd: the controller divides the amplifier's
    output by kd before it compares."""
    if R1 is None and gm is None:
        raise ValueError("give R1 (operational amplifier), gm (transconductance amplifier), or "
                         "both")
    _need(R2=R2, C1=C1, beta=beta, kd=kd)
    if beta > 1.0:
        raise ValueError("beta = Vref/Vo is the ratio of a divider, 1 or less (got %g)" % beta)
    _given(R1=R1, gm=gm)
    _nonneg(C2=C2)
    k = 1.0/(kd*((R1 or 0.0) + (1.0/(beta*gm) if gm else 0.0)))
    num, den = [k*R2*C1, k], [R2*C1*C2, C1 + C2, 0.0]
    return num, den if C2 else den[1:]


def _peak(e, fx, npts=48):
    """The largest |Zo| of an exact model between fx/50 and half the switching frequency. It is
    looked for on a grid and where the closed loop rings; every value that is higher than its
    neighbors is followed to its top, unless it lies far below the highest one."""
    Ts = getattr(e, "Ts", 0) or e.T
    fx = fx if np.isfinite(fx) else 0.02/Ts
    z = lambda x: -abs(e.Zo(np.array([2j*np.pi*np.exp(x)]))[0])
    x = np.log(_with_rings(e, np.geomspace(fx/50.0, 0.49/Ts, npts)))
    y = abs(e.Zo(2j*np.pi*np.exp(x)))
    best, far = y.max(), 0.6*y.max()
    for i in range(1, len(x) - 1):
        if y[i] >= far and y[i] >= y[i - 1] and y[i] > y[i + 1]:
            tol = 1e-3*min(1.0, 20.0*(x[i + 1] - x[i - 1]))
            best = max(best, -minimize_scalar(z, bounds=(x[i - 1], x[i + 1]), method="bounded",
                                              options=dict(xatol=tol)).fun)
    return best


class Worst:
    """The worst case of a voltage loop over the spread of its parts (Chapter 30).
      build      a function that makes the design from its values, build(**values), and returns
                 (converter, comp), or (converter, comp, {further arguments of Exact})
      nominal    {name: value}, the values as designed
      limits     {name: spread}, for the values that move. A spread is a pair of factors on the
                 nominal value, (0.8, 1.2), for a tolerance: it differs from part to part and
                 is as likely up as down. Or two pairs, ((0.8, 1.2), (0.8, 1.1)): the second
                 is a drift, by temperature, bias or age, that all units share. SPREADS has
                 the assumptions of the chapter
      at         the operating points, [{name: value}, ...]: input voltage, load, ...
      more       further quantities, {name: (function(converter, e), "low" or "high")}, with
                 the direction that is the bad one; e is the exact model, loop closed
    Quantities: "fx", the crossover frequency (Hz) where high is bad, and "slow", the same
    frequency where low is bad; "pm" (degrees, at the crossover), "gm" (dB), "zo" (the peak of
    the closed loop's |Zo|, in Ohm) and those of more. An unstable loop has a negative gm, the
    change in gain that would make it stable, and an infinite zo; its pm means nothing. A corner
    at which the converter has no operating point has margins of -inf.
      w.nominal(q)     the least good value of the quantity q over the operating points, all
                       parts at their nominal values, and the number of that point
      w.each(q)        one part at a time: {name: (value at its lower end, at its upper end)}
      w.corner(q)      all parts at once at their worst ends
      w.back(q)        the same with one part at a time back at its nominal value: {name:
                       value}, which shows what a better part would bring
      w.rss(q)         drifts at their worst ends, tolerances added as root of the sum of squares
      w.sample(q, n)   drifts at their worst ends, tolerances at random, n times
      w.inside(q)      parts whose worst value lies inside their range, not at its ends: {name:
                       (position from -1 to 1, value)}; empty in the ordinary case
      w.count()        (how many corners there are, over all operating points; how many of them
                       have been computed; how many of these have no operating point)
      w.later()        where the gain comes back above 0 dB behind the crossover: (the smallest
                       phase margin of these later crossings, at how many of the corners that
                       have been computed there are any, the number of the operating point,
                       ends); (inf, 0, None, None) if there are none. Unstable corners are left
                       out. With several crossings the smallest margin counts, see margins()
      w.report()       all of it as a table, printed
    corner returns a record: value, at (the number of the operating point), ends ({name: -1 or
    1}), values (those of build), others (the other quantities there, and "ccm", the mode of
    conduction, if the converter can have both), all (True if every corner was computed). Up to
    FEW corners it computes them all. With more it climbs, at every
    operating point, from the signs of each(): it turns one part after the other around in the
    company of the others, until none of them wants to be turned. From one start such a climb
    can end at a corner that only looks like the worst. So it climbs again from the two worst of
    all corners that it has seen, from whatever operating point they are, and of a set of corners
    that looks at all parts evenly, the rows of a two-level orthogonal array. At last it turns
    the parts of the worst corner around two at a time. The result is an estimate then, not a
    proof: count() says how much of the whole was looked at.
    Many small processes at once run faster with OPENBLAS_NUM_THREADS=1 in the environment."""

    bad = dict(fx="high", slow="low", pm="low", gm="low", zo="high")
    FEW = 512                                    # up to so many corners all are computed

    def __init__(self, build, nominal, limits, at=({},), more=None):
        self.build, self.values, self.at = build, dict(nominal), [dict(a) for a in at]
        self.tol, self.drift = {}, {}
        for name, v in limits.items():
            if name not in self.values:
                raise ValueError("limits has %r, which is not among the nominal values" % name)
            v = v if np.ndim(v[0]) else (v, (1.0, 1.0))
            for lo, hi in v:
                if not 0 < lo <= 1 <= hi < np.inf:
                    raise ValueError("the spread of %s is a pair of factors around 1, such as "
                                     "(0.8, 1.2); got (%g, %g)" % (name, lo, hi))
            self.tol[name], self.drift[name] = [tuple(map(float, x)) for x in v]
        self.names, self.more = list(limits), dict(more or {})
        self.bad = dict(self.bad, **{q: d for q, (_, d) in self.more.items()})
        self.seen, self.why, self._found, self._start = {}, {}, {}, {}

    def _factor(self, name, t, d):
        """Factor on the nominal value: tolerance at t, drift at d, both from -1 to 1."""
        f = 1.0
        for x, (lo, hi) in ((t, self.tol[name]), (d, self.drift[name])):
            f *= 1.0 + x*(hi - 1.0) if x >= 0 else 1.0 - x*(lo - 1.0)
        return f

    def set(self, k, t=(), d=None):
        """The values at operating point k with tolerances t and drifts d (as t if left out),
        {name: -1 ... 1}."""
        t = dict(t)
        d = t if d is None else dict(d)
        p = dict(self.values, **self.at[k])
        for name in self.names:
            p[name] = p[name]*self._factor(name, t.get(name, 0.0), d.get(name, 0.0))
        return p

    def look(self, k, t=(), d=None):
        """All quantities at one set of values, {name: value}."""
        t = dict(t)
        d = t if d is None else dict(d)
        key = (k, tuple((t.get(n, 0.0), d.get(n, 0.0)) for n in self.names))
        if key in self.seen:
            return self.seen[key]
        lost = {q: -np.inf if b == "low" else np.inf for q, b in self.bad.items()}
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            try:
                made = self.build(**self.set(k, t, d))
                c, e = made[0], Exact(made[0], made[1], **(made[2] if len(made) > 2 else {}))
            except (ValueError, RuntimeError) as err:
                self.why[key], out = str(err), lost
            else:
                out = dict(lost)
                cross = crossover(e, npts=120, every=True)
                fx, pm = next((c[:2] for c in cross if c[2] == "down"), (np.nan, np.nan))
                if np.isfinite(fx):
                    out.update(fx=fx, slow=fx, pm=pm)
                if e.stable():
                    npts = (800,) if isinstance(e, (Exact, Switched)) else ()
                    out.update(gm=20*np.log10(e.gain_margin(*npts)[0]), zo=_peak(e, fx))
                    if len(cross) > 1:           # the gain comes back above 0 dB
                        out["later"] = min(_away(c[1]) for c in cross[1:])
                else:
                    self.why[key] = "the loop is unstable"
                    out.update(gm=self._short(*made))
                out.update({q: float(fun(c, e)) for q, (fun, _) in self.more.items()})
                ccm = True if isinstance(e, Switched) else getattr(e, "ccm", None)
                if ccm is not None:
                    out["ccm"] = bool(ccm)
        self.seen[key] = out
        return out

    @staticmethod
    def _short(c, comp, kw=None):
        """The gain margin in dB of a loop that is unstable: how far, as a negative number, the
        gain has to come down before it is stable; -inf if 40 dB do not help."""
        def ok(x):
            return Exact(c, (10**(x/20.0)*np.atleast_1d(comp[0]), comp[1]), **(kw or {})).stable()
        lo, hi = -40.0, 0.0
        if not ok(lo):
            return -np.inf
        while hi - lo > 0.005:
            x = 0.5*(lo + hi) if lo > -40.0 or hi < -3.0 else max(hi - 1.0, lo)
            lo, hi = (x, hi) if ok(x) else (lo, x)
        return 0.5*(lo + hi)

    def _worse(self, q, a, b):
        """Is a worse than b?"""
        return a < b if self.bad[q] == "low" else a > b

    def _worst(self, q, rows):
        """The worst of [(value, ...), ...]."""
        return (min if self.bad[q] == "low" else max)(rows, key=lambda r: r[0])

    def nominal(self, q):
        return self._worst(q, [(self.look(k)[q], k) for k in range(len(self.at))])

    def each(self, q, k=None):
        """One part at a time, at operating point k (the nominal worst one if left out)."""
        k = self.nominal(q)[1] if k is None else k
        return {n: (self.look(k, {n: -1})[q], self.look(k, {n: 1})[q]) for n in self.names}

    def _climb(self, q, k, ends=None):
        """The worst corner at operating point k: (value, ends), from the signs of each() or from
        given ends."""
        one = self.each(q, k)
        ends = ends or {n: -1 if self._worse(q, a, b) else 1 for n, (a, b) in one.items()}
        order = sorted(self.names, key=lambda n: -abs(np.nan_to_num(one[n][1] - one[n][0])))
        now, turned = self.look(k, ends)[q], True
        while turned and np.isfinite(now):
            turned = False
            for n in order:
                other = dict(ends, **{n: -ends[n]})
                v = self.look(k, other)[q]
                if self._worse(q, v, now):
                    now, ends, turned = v, other, True
        return now, ends

    def _evenly(self):
        """Corners that look at all parts evenly, the rows of a two-level orthogonal array: every
        part stands at each of its ends equally often, and every pair of parts in each
        combination of its ends."""
        m = 1
        while m <= len(self.names):
            m *= 2
        odd = lambda x: bin(x).count("1") % 2
        return [{n: -1 if odd(i & (j + 1)) else 1 for j, n in enumerate(self.names)}
                for i in range(m)]

    def _signs(self, q, k):
        """The climb at operating point k from the signs of each()."""
        if (q, k) not in self._start:
            self._start[q, k] = self._climb(q, k) + (k,)
        return self._start[q, k]

    def corner(self, q, k=None):
        """The worst corner, over all operating points or at point k: see the text of the class.
        |Zo| can have two peaks, at the crossover and at half the switching frequency, so for
        "zo" the search starts from the corners of the gain margin as well."""
        if (q, k) not in self._found:
            r, names = _Rec(), self.names
            points = range(len(self.at)) if k is None else (k,)
            r.all = 2**len(names)*len(points) <= self.FEW
            if r.all:
                corners = [dict(zip(names, e)) for e in itertools.product((-1, 1),
                                                                          repeat=len(names))]
                best = self._worst(q, [(self.look(i, e)[q], e, i) for i in points
                                       for e in corners])
            else:
                rows = [self._signs(q, i) for i in points]
                pool = [r[1] for r in rows] + self._evenly()
                if q == "zo":
                    pool += [self._signs("gm", i)[1] for i in points]
                pool = {tuple(e[n] for n in names): e for e in pool}.values()
                sign = 1.0 if self.bad[q] == "low" else -1.0
                for i in points:
                    two = sorted(pool, key=lambda e: sign*self.look(i, e)[q])[:2]
                    rows += [self._climb(q, i, e) + (i,) for e in two]
                best, turned = self._worst(q, rows), True
                while turned and np.isfinite(best[0]):       # two parts at a time
                    turned = False
                    for a, b in itertools.combinations(names, 2):
                        e = dict(best[1], **{a: -best[1][a], b: -best[1][b]})
                        if self._worse(q, self.look(best[2], e)[q], best[0]):
                            best, turned = self._climb(q, best[2], e) + (best[2],), True
                            break
            r.value, r.ends, r.at = best
            r.values, r.others = self.set(r.at, r.ends), self.look(r.at, r.ends)
            self._found[q, k] = r
        return self._found[q, k]

    def count(self):
        """How many corners there are, over all operating points, how many of them have been
        computed, and how many of these have no operating point."""
        full = [key for key in self.seen if all(abs(t) == 1 and t == d for t, d in key[1])]
        lost = [key for key in full if self.why.get(key, "the loop is unstable")
                != "the loop is unstable"]
        return 2**len(self.names)*len(self.at), len(full), len(lost)

    def later(self):
        """The smallest phase margin of later crossings among the corners that have been computed:
        see the text of the class."""
        rows = [(x["later"], key[0], {n: int(t) for n, (t, _) in zip(self.names, key[1])})
                for key, x in self.seen.items()
                if "later" in x and all(abs(t) == 1 and t == d for t, d in key[1])]
        if not rows:
            return np.inf, 0, None, None
        least = min(rows, key=lambda r: r[0])
        return least[0], len(rows), least[1], least[2]

    def back(self, q):
        """The worst corner with one part at a time back at its nominal value."""
        r = self.corner(q)
        return {n: self.look(r.at, dict(r.ends, **{n: 0}))[q] for n in self.names}

    def inside(self, q, at=(-0.5, 0.0, 0.5)):
        """The parts that are worse inside their range than at its end, at the worst corner."""
        r, out = self.corner(q), {}
        for n in self.names:
            v, x = self._worst(q, [(self.look(r.at, dict(r.ends, **{n: x}))[q], x) for x in at])
            if self._worse(q, v, r.value) and abs(v - r.value) > 1e-6*abs(r.value):
                out[n] = (x, v)
        return out

    def rss(self, q):
        """The root-sum-square estimate, at the operating point of the worst corner: the drifts
        stand at their ends of that corner, and the changes by each tolerance alone from there
        are added as the root of the sum of their squares. Returns the value and the changes."""
        r = self.corner(q)
        base = self.look(r.at, {}, r.ends)[q]
        d = {n: self.look(r.at, {n: r.ends[n]}, r.ends)[q] - base for n in self.names
             if self.tol[n] != (1.0, 1.0)}
        s = np.sqrt(sum(x**2 for x in d.values()))
        return base + (-s if self.bad[q] == "low" else s), d

    def sample(self, q, n, law="uniform", seed=1):
        """n random units at the operating point of the worst corner, their drifts at the ends of
        that corner. law: "uniform" between the limits, or "normal" with the limits at three
        standard deviations, cut off there. Returns the n values."""
        if law not in ("uniform", "normal"):
            raise ValueError('law is "uniform" or "normal" (got %r)' % (law,))
        r, rng = self.corner(q), np.random.default_rng(seed)
        out = []
        for _ in range(n):
            t = rng.uniform(-1, 1, len(self.names))
            if law == "normal":
                t = rng.normal(0, 1/3, len(self.names))
                while np.any(abs(t) > 1):
                    t = np.where(abs(t) > 1, rng.normal(0, 1/3, len(t)), t)
            out.append(self.look(r.at, dict(zip(self.names, t)), r.ends)[q])
        return np.array(out)

    def report(self, quantities=("pm", "gm", "zo", "slow", "fx")):
        """Print one line for each quantity: nominal value, root-sum-square estimate, worst
        corner with its operating point, and the parts that matter there, the one with the
        largest effect first, each with the end at which it stands. Left out: parts that bring
        less than a fiftieth of the way back when they return to their nominal value. A line
        more says so if the converter is in another mode of conduction there, or if the gain
        comes back above 0 dB behind the crossover at some of the corners."""
        unit = dict(pm=("phase margin (deg)", 1, "%.1f"), gm=("gain margin (dB)", 1, "%.1f"),
                    zo=("peak of |Zo| (mOhm)", 1e3, "%.1f"), slow=("least crossover (kHz)", 1e-3,
                    "%.2f"), fx=("greatest crossover (kHz)", 1e-3, "%.2f"))
        print("%-25s %8s %8s %8s  %s" % ("", "nominal", "RSS", "worst", "at"))
        for q in quantities:
            name, k, fmt = unit.get(q, (q, 1, "%.3g"))
            r, (v, _) = self.corner(q), self.nominal(q)
            s = self.rss(q)[0] if np.isfinite(r.value) else np.nan
            print("%-25s %8s %8s %8s  %s" % ((name,) + tuple(fmt % (k*x) for x in (v, s, r.value))
                  + (", ".join("%s %.4g" % x for x in self.at[r.at].items()),)))
            if np.isfinite(r.value):
                gain = {n: abs(x - r.value) for n, x in self.back(q).items()}
                keep = [n for n in self.names if not gain[n] < 0.02*abs(v - r.value)]
                keep.sort(key=lambda n: -gain[n])
                print("%-25s %s" % ("", " ".join(n + "-+"[r.ends[n] > 0] for n in keep)))
            modes = [x.get("ccm") for x in (self.look(r.at), r.others)]
            if None not in modes and modes[0] != modes[1]:
                print("%-25s in %s conduction there" % ("", "continuous" if modes[1]
                                                        else "discontinuous"))
        of, seen, lost = self.count()
        print("%s of the %d corners computed%s" % ("all" if seen == of else seen, of,
              ", %d of them without an operating point" % lost if lost else ""))
        pm, n, k, ends = self.later()
        if n:
            print("at %d of them the gain comes back above 0 dB: %.1f deg there at the least, %s"
                  % (n, pm, ", ".join("%s %.4g" % x for x in self.at[k].items())))


def _show(mu, digits=4):
    """Multipliers for printing, largest first: as real numbers if all of them are real."""
    mu = np.asarray(mu, dtype=complex)
    if np.all(abs(mu.imag) < 0.5*10.0**(-digits)):
        return np.round(np.sort(mu.real)[::-1], digits)
    return np.round(mu[np.argsort(-abs(mu))], digits)


def _checks():
    """Checks of the guards and limits: [(what, passed), ...]. The first 32, and 20 more that
    come after the 67th, are inputs that look harmless and have no answer, or one that is easily
    got wrong. The four after the first 32 are the guards of the flyback
    converter with two switches, the ten after them those of the input side and of a load of
    constant power (Chapter 25), the next seven those of buck and forward converters in
    discontinuous conduction (Chapter 26), and then come 14 for the current transformer of
    Chapter 27 and the bias supplies of Chapter 28. Nine belong to the TL431 and the optocoupler
    of Chapter 29, twelve to the search for the worst case of Chapter 30, and fourteen to values
    at the edge:
    parasitics that are nearly nothing, resistances that take all the voltage, very light loads
    and very low outputs, and two outputs that are taken for one. Fourteen are for a second
    filter stage behind the converters of Chapters 18 to 24, two for the amplifier of the real
    controller of Chapter 31, and fifteen for loops that cross 0 dB several times, the
    duty limit of a buck converter, constant power behind several phases and a worst corner that
    one climb does not find. The last twenty-two are for the shunts, amplifiers and current
    transformers of Chapter 27."""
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
    # a current that starts at zero, but for rounding, and is back at zero within one step
    a = np.pi/18
    fake.g = np.array([[1.0, 0.0, -np.cos(a) - 2e-10]])
    t = c._advance(fake, np.array([np.cos(a), -np.sin(a), 1.0]), 0.0, 4.95e-6, False, None)[0]
    near("a device that conducts for less than one step of that search is followed to its end",
         t, 2*a/w, 1e-14)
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
    copper = Buck(L=0.33e-6, Ri=0.05, RL=2e-3, Rsense=1e-3, **rail)
    near("buck series drop uses the current in each phase", copper.D, (0.8 + 0.003*10)/5, 1e-12)
    near("buck winding resistance is local to each phase", Exact(copper).currents(500)[0],
         [10.0]*4, 1e-5)
    lossy = Buck(RL=40e-3, **ex)
    near("buck closed form against explicit circuit with copper loss",
         Exact(lossy, comp).Tm(s100)/lossy.netlist(comp).Tm(s100), 1.0, 1e-4)
    refuses("negative winding resistance", lambda: Buck(RL=-1, **ex), "negative")
    refuses("insufficient headroom at the requested load", lambda: Buck(RL=2, **ex), "drop")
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
    b2, tiny = Buck(Lf=1e-6, RLf=3e-3, Cf=[100e-6, 220e-6], Rcf=[5e-3, 0.1], **ex), \
        InputFilter(1e-12, 1e-9, Rc=0.2)
    near("and so does one ahead of two filter stages with the feedback from the first",
         Exact(b2, comp, "first", src=tiny).Tv(s100)/Exact(b2, comp, "first").Tv(s100), 1.0,
         1e-4)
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
    x = dict(dio, Lf=1e-6, RLf=3e-3, Cf=[100e-6, 220e-6], Rcf=[5e-3, 0.1])
    near("a diode that never stops conducting changes none of the three feedback points",
         [Exact(Buck(**x), comp, y).gain_margin()[0] for y in ("load", "first", ("split", 33e-5))],
         [Exact(b2, comp, y).gain_margin()[0] for y in ("load", "first", ("split", 33e-5))], 1e-3)
    # Chapters 27 and 28: a current transformer, sensing on the secondary side, the bias supplies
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
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")          # (what happens above comes last of all)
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
    # Chapter 29: the TL431 and the optocoupler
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
    # Chapter 30: parts of the compensator, and the worst case of the first converter
    R1, R2, C1, C2 = 10e3, 42.8e3, 8.18e-9, 191e-12
    s = 2j*np.pi*np.array([50.0, 3e3, 4e4])
    val = lambda c: np.polyval(c[0], s)/np.polyval(c[1], s)
    near("parts2 with R1: the integrator, zero and pole of Chapter 10",
         val(parts2(R2, C1, C2, R1=R1)),
         val(type2(1/(R1*(C1 + C2)), 1/(R2*C1), (C1 + C2)/(R2*C1*C2))), 1e-9)
    near("parts2 with gm: R1 = 1/(beta gm)", val(parts2(R2, C1, C2, gm=1e-3, beta=0.1)),
         val(parts2(R2, C1, C2, R1=1e4)), 1e-9)
    refuses("parts2 with neither R1 nor gm", lambda: parts2(R2, C1, C2), "give R1")
    five = {n: SPREADS[n] for n in ("C", "Rc", "L", "Ri", "Se")}
    val0 = dict(Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, Fs=50e3, Ri=0.33, Se=26.4e3)
    bk = lambda **v: (Buck(**v), comp)
    refuses("spread of a part that has no nominal value",
            lambda: Worst(bk, val0, dict(five, Lm=(0.8, 1.2))), "nominal")
    refuses("spread in percent in place of factors", lambda: Worst(bk, val0, dict(C=(-20, 20))),
            "factors")
    w = Worst(bk, val0, five, [dict(Vg=9.0, R=10.0), dict(Vg=14.0, R=1.0)],
              more=dict(Qp=(lambda c, e: c.Qp, "high"),
                        hill=(lambda c, e: -(c.L/37.5e-6 - 0.9)**2, "high")))
    r, q = w.corner("gm"), w.corner("Qp")
    every = [w.look(k, dict(zip(w.names, x))) for k in range(2)
             for x in itertools.product((-1, 1), repeat=5)]
    near("worst corner: gain margin and phase margin, against all 64 corners",
         (r.value, w.corner("pm").value), (min(x["gm"] for x in every),
                                           min(x["pm"] for x in every)), 1e-12)
    out.append(("an unstable corner: negative gain margin, no limit for Zo",
                -3 < r.value < 0 and w.corner("zo").value == np.inf and r.ends["L"] == -1))
    rho = [Exact(Buck(**r.values), (10**((r.value + x)/20)*np.array(comp[0]), comp[1])).radius()
           for x in (-0.1, 0.1)]
    out.append(("that margin is the change in gain that makes it stable", rho[0] < 1 < rho[1]))
    Q0, x = Buck(**dict(val0, Vg=9.0, R=10.0)).Qp, 0.8*0.8*0.9/(1.03*1.02)
    near("Qp at the corner: Qp/[1 - (1 - r)(1 + pi Qp (D - 1/2))]", q.value,
         Q0/(1 - (1 - x)*(1 + np.pi*Q0*(5/9 - 0.5))), 1e-9)
    (v, d), base = w.rss("pm"), w.look(w.corner("pm").at, {}, w.corner("pm").ends)["pm"]
    out.append(("root-sum-square: between the corner and the nominal value",
                w.corner("pm").value < v < w.nominal("pm")[0]
                and abs(base - v - np.sqrt(sum(y*y for y in d.values()))) < 1e-9))
    u = w.sample("pm", 20, "normal", seed=3)
    out.append(("random units: repeatable, none beyond the corner",
                np.array_equal(u, w.sample("pm", 20, "normal", seed=3))
                and u.min() >= w.corner("pm").value))
    out.append(("a part that is worst inside its range", list(w.inside("hill")) == ["L"]
                and w.inside("gm") == {} and w.back("Qp")["C"] == q.value))
    # parasitics that are nearly nothing, resistances that take all the voltage, very light
    # loads and very low outputs, and two outputs that are taken for one
    s = 2j*np.pi*np.array([60.0, 2e3, 2e4])
    gfw = [Exact(Forward(sr=True, tsr=20e-9, **dict(fw, Llk=x))).Gvc(s) for x in (1e-9, 0.0)]
    near("transistors as rectifiers: 1 nH of leakage inductance is next to none",
         gfw[0]/gfw[1], 1.0, 2e-3)
    br = dict(ct, Rpri=0.08, Se=46e3, td=50e-9)
    near("bridge: a winding of 10 uOhm is next to one of 0.1 mOhm",
         Exact(FullBridge(**dict(br, Rw=1e-5))).D, Exact(FullBridge(**dict(br, Rw=1e-4))).D, 1e-6)
    light = Flyback(R=28.0, Se=50e3, **dict(exf, Llk=0.1e-9))
    near("flyback, discontinuous, 0.1 nH of leakage inductance: hand model and exact one",
         pocket(light, s)[0]/Exact(light).Gvc(s), 1.0, 0.02)
    refuses("flyback: a clamp resistor that takes all the energy",
            lambda: Flyback(R=28.0, **dict(exf, Rcl=1e-4)), "clamp resistor")
    refuses("flyback: resistances that use up the input voltage",
            lambda: Flyback(R=7.0, **dict(exf, Rpri=5.0)), "no operating point")
    light = Flyback(R=700.0, Se=0.2e6, **exf)
    near("flyback at a hundredth of its load, where the clamp conducts before the rectifier",
         pocket(light, s[:2])[0]/Exact(light).Gvc(s[:2]), 1.0, 0.03)
    e = Exact(PushPull(Se=5e6, td=50e-9, **dict(ct, L=68e-9)))
    x, m = np.append(e.orbit["x"], 0.0), e.m
    for k in range(50):
        x[m] = 0.0
        x, key, gates = e.run(x, e.orbit["key"], e.orbit["gates"], Vc=e.Vc)
    near("push-pull with a hundredth of its inductance: the exact model finds its operating point",
         x[m]/e.T, 0.0, 1e-6)
    up = dict(Vg=20.0, Vo=12.0, n=2.0, L=26e-6, C=20e-6, Rc=30e-3, R=20.0, Fs=200e3, Ri=0.04,
              Se=20e3, Lm=22e-6, Llk=80e-9, Rpri=13e-3, Rw=4e-3, Rsec=3e-3, RL=8e-3, VF=0.5,
              rF=8e-3, td=50e-9, tb=100e-9)      # the duty cycles are those of the simulation
    near("push-pull and current doubler with diodes, a tenth of their load: the exact model "
         "finds its operating point",
         [Exact(PushPull(**x)).D for x in (up, dict(up, n=4.0, L=52e-6, doubler=True))],
         (0.2235208, 0.1628342), 1e-6)
    low = dict(fw, Vo=0.1, n=0.1, L=0.1e-6, Llk=1e-9, Se=0.0)
    i = Forward(**low).Iocrit
    near("forward converter: the load at which the current just stops, for an output far below "
         "the drop of its diodes", Forward(**dict(low, R=0.1/i)).dIL/(2*i), 1.0, 1e-9)
    c = Forward(**dict(fw, L=50e-9, Llk=0.0, Se=0.0, td=0.0, tb=0.0))
    near("forward converter with a hundredth of its inductance: hand model and exact one",
         c.D, Exact(c).D, 1e-3)
    refuses("current doubler: resistances that use up the input voltage",
            lambda: PushPull(td=50e-9, **dict(dbl, Rsec=2.14)), "no operating point")
    refuses("flyback: an output capacitor with more resistance than the load",
            lambda: Flyback(R=6.0, **dict(exf, Rc=15.0)), "output capacitor")
    refuses("flybuck: a lower switch with more resistance than the outputs allow",
            lambda: Flybuck(**dict(hk, Rlo=271.0)), "no operating point")
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        for C2, R2 in ((330e-6, 6.0), (330e-6, 60.0), (33e-6, 6.0)):
            pocket(Flyback(R=6.0, n2=2/3, C2=C2, R2=R2, **exf), s)
    out.append(("two outputs taken for one are flagged, with the direction in which that is wrong",
                [x in str(w.message) for x, w in zip(("part: use", "higher than", "lower than"),
                                                     told)] == [True]*3))
    # Chapters 16 and 24: a second filter stage behind the other converters
    st = dict(Lf=0.3e-6, RLf=2e-3, Cf=[50e-6, 100e-6], Rcf=[3e-3, 0.1])
    fa = dict(exf, R=6.0, Lm=60e-6, Llk=0.6e-6, C=220e-6, Rc=10e-3, Ri=0.25, Se=48e3, Rpri=0.08,
              Rsec=0.02)
    bb = dict(bo, Vo=28.0, R=18.7, C=150e-6, Rc=15e-3, L=56e-6, Ri=0.2, Se=70e3)
    acl = dict(Vg=22.0, Vo=5.0, n=0.5, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.14,
               Lm=250e-6, Ccl=100e-9, Cd=1e-6, Rd=39.0, Se=47e3, Llk=60e-9, Rpri=0.05, Rw=0.02,
               Rcl=0.1, Rsec=3e-3, RL=5e-3, VF=0.5, rF=0.01, td=50e-9, tb=150e-9, tdz=30e-9)
    s = 2j*np.pi*np.array([300.0, 5e3, 40e3])
    for name, c in (("active clamp", ActiveClamp(**acl, **st)),
                    ("push-pull", PushPull(td=50e-9, Se=46e3, **ct, **st)),
                    ("boost", Boost(**bo, **st)), ("buck-boost", BuckBoost(**bb, **st)),
                    ("flyback, continuous", Flyback(**fa, **st)),
                    ("flyback, discontinuous", Flyback(R=6.0, **exf, **st))):
        e = Exact(c)
        near("second stage, %s: hand model and exact one at both capacitors" % name,
             [r for at in ("first", "load") for r in (pocket(c, s, at)[0]/e.Gvc(s, at),
                                                      pocket(c, s, at)[2]/e.Zo(s, at=at))], 1.0,
             0.04)
    f, cfl, tau, k = Flyback(**fa, **st), type2(2790.0, 1237.0, 130e3), 60e-6, 1.1
    e, G = Exact(f, cfl, ("split", tau, k)), Exact(f)
    near("split feedback of a flyback converter: the two paths added up", e.Tv(s),
         A_of_s(cfl, s)*(G.Gvc(s) + s*tau*G.Gvc(s, "first"))/(k*(1.0 + s*tau/k)), 1e-7)
    near("the load gets less than the first capacitor by the drop of the second inductor",
         (e.mean("v1"), e.mean("out")), (12.0, 12.0/(1.0 + 2e-3/6.0)), 1e-6)
    h2 = Forward(**fw, **st)
    near("forward converter: both of its exact models, split feedback",
         h2.exact(cfw, sense=("split", tau, k)).gain_margin()[0],
         Exact(h2, cfw, ("split", tau, k)).gain_margin()[0], 0.02)
    near("ripple from the state equations and from the netlist", Exact(b2).output_ripple(),
         b2.netlist().output_ripple(), 1e-6)
    c, w = Boost(**bo, **st), 2j*np.pi*200e3     # twice the fundamental of the chopped current
    near("ripple at the load of a boost converter by hand",
         4.0/np.pi*c.IL*np.sin(np.pi*c.D)*abs(c.Znet(w)[1])/Exact(c).output_ripple()[1], 1.0, 0.05)
    t = TL431.design(h2, 9e3, 4670.0, CTR=1.5)
    near("TL431: designed for the LED on the first of two capacitors",
         crossover(Exact(h2, t.comp, t.sense))[0], 9e3, 50.0)
    refuses("a second stage behind one of two outputs is refused", lambda: Flyback(
        n2=2/3, C2=1e-4, R2=6.0, **fa, **st), "one output")
    refuses("a feedback point has to be one of the three", lambda: Exact(f, cfl, "out"), "split")
    # the amplifier of the real controller of Chapter 31
    near("parts2 with R1 and gm: R1 + 1/(beta gm) in the place of R1",
         val(parts2(R2, C1, C2, R1=2e4, gm=1e-3, beta=0.1)), val(parts2(R2, C1, C2, R1=3e4)), 1e-9)
    near("parts2 with kd: the gain divided",
         2.06*val(parts2(R2, C1, C2, gm=1e-3, beta=0.1, kd=2.06)),
         val(parts2(R2, C1, C2, gm=1e-3, beta=0.1)), 1e-9)
    # a second stage inside the loop: the gain comes back above 0 dB at its resonance
    ex2 = dict(Vg=11.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=1.0, Fs=50e3, Ri=0.33, Se=26.4e3)
    amp = dict(R2=42.77e3, C1=8.183e-9, C2=191.4e-12)
    e = Exact(Buck(Lf=8e-6, RLf=5e-4, Cf=[100e-6, 220e-6], Rcf=[5e-4, 0.1], **ex2),
              parts2(R1=20e3, **amp))
    c, m = crossover(e, every=True), margins(e)
    out.append(("three crossings are found, and the last one counts", [x[2] for x in c]
                == ["down", "up", "down"] and m[0] == c[0][0] and m[1] == c[2][1] < 16 < c[0][1]))
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        crossover(e)
        out.append(("crossover says that another crossing is closer", len(told) == 1
                    and "margins()" in str(told[0].message)))
    near("the peak of Zo between two points of the grid", _peak(e, m[0]),
         abs(e.Zo(2j*np.pi*np.geomspace(4e3, 4.8e3, 4000))).max(), 2e-3*_peak(e, m[0]))
    e = Exact(Buck(**ex2), parts2(R1=2.2e3, **amp))
    out.append(("an unstable loop has no margins", np.isfinite(margins(e)[0])
                and bool(np.all(np.isnan(margins(e)[1:])))))
    # the duty limit of a buck converter
    c0 = parts2(R1=1e4, **amp)
    for what, fn in (("Exact", lambda b: Exact(b, c0)), ("pocket", lambda b: pocket(b, s1)),
                     ("netlist", lambda b: b.netlist(c0))):
        refuses("%s: a buck converter beyond its duty limit" % what,
                lambda: fn(Buck(Dmax=0.45, **ex2)), "duty limit")
    near("Dmax limits the command, the switch conducts td longer",
         Exact(Buck(Dmax=0.44, td=0.5e-6, **ex2), c0).D, 5/11, 1e-12)
    # a load of constant power in closed form: one phase against its netlist, then three phases
    b = Buck(Lf=1e-6, RLf=3e-3, Cf=[100e-6, 220e-6], Rcf=[5e-3, 0.1], **ex2)
    mine = [object.__new__(Exact) for _ in range(2)]
    mine[0].__init__(b, c0, "first", cpl=0.8)
    mine[1].__init__(b, None, cpl=0.8)
    mine[0]._open, e = mine[1], Exact(b, c0, "first", cpl=0.8)
    s3 = 2j*np.pi*np.array([50.0, 3e3, 2e4, 6e4])
    four = ("Gvc", "Gvg", "Zo", "Tv")
    near("constant power: closed form and netlist",
         [getattr(mine[0], q)(s3)/getattr(e, q)(s3) for q in four], 1.0, 2e-5)
    b3 = Buck(phases=3, **dict(ex2, L=3*37.5e-6, Ri=3*0.33, Se=26.4e3))
    near("three phases and constant power: at low frequency like one phase with L/3 and Ri/3",
         Exact(b3, c0, cpl=1.0).Zo(s100)/Exact(Buck(**ex2), c0, cpl=1.0).Zo(s100), 1.0, 0.03)
    # a loop that needs its gain: the margin is the limit upward
    e = Exact(b3, c0, cpl=1.0)
    k = e.gain_margin()[0]
    rho = [Exact(b3, (x*k*np.array(c0[0]), c0[1]), cpl=1.0).radius() for x in (0.99, 1.01, 1e-3)]
    out.append(("constant power: too much gain is a limit, and too little", rho[0] < 1 < rho[1]
                and rho[2] > 1 and k > 1))
    refuses("a divider with a gain above one", lambda: parts2(R2, C1, C2, gm=1e-3, beta=2.0),
            "divider")
    # the audit's case for the search: one climb ends at a corner that only looks like the worst
    def bk2(R1, Cfa, Cd, **v):
        return (Buck(Lf=v.pop("L2"), RLf=3e-3, Cf=[Cfa, Cd], Rcf=[5e-3, 0.1], **v),
                parts2(R1=R1, **amp), dict(sense=("split", 330e-6, 1.0 + 1e3/R1)))
    six = {n: SPREADS[k] for n, k in dict(C="C", Rc="Rc", L="L", L2="L", Cfa="C", Cd="C").items()}
    w = [Worst(bk2, dict(ex2, R1=18e3, L2=1e-6, Cfa=100e-6, Cd=220e-6), six) for _ in range(2)]
    w[1].FEW = 0                                 # let it search, although it could count
    r = [x.corner("gm") for x in w]
    out.append(("few parts: every corner is computed", r[0].all and w[0].count() == (64, 64, 0)))
    out.append(("one climb is not enough here", w[1]._signs("gm", 0)[0] > r[0].value + 0.2))
    near("but the search finds the worst of all 64 corners", r[1].value, r[0].value, 1e-9)
    # Chapter 27: a shunt and what it brings along
    pol = dict(Vo=3.3, L=1.2e-6, C=400e-6, Rc=1e-3, R=0.22, Fs=500e3, Ri=0.05, td=40e-9)
    cp, s3 = type2(3.92e5, 6.28e4, 1.571e6), 2j*np.pi*np.array([500.0, 5e3, 5e4, 2e5])
    mine = lambda V, Ls=0.0, RC=0.0, fa=None, Rs=1e-3, place="inductor", ke=1.0, **k: Buck(
        Vg=V, shunt=Shunt(Rs, Ls, RC, fa, place, ke), **dict(pol, **k))
    b0, m0 = Buck(Vg=36.0, **pol), margins(Exact(Buck(Vg=36.0, **pol), cp))
    near("a shunt whose filter matches it changes nothing",
         margins(Exact(mine(36.0, Ls=0.5e-9, RC=5e-7), cp)), m0, 1e-6*np.array([m0[0], 1, 1]))
    c = mine(36.0, Ls=0.5e-9)
    near("an inductance without a filter is an offset", (Exact(c).Vc - b0.Vc, c.Qp - b0.Qp),
         (0.5e-6*b0.Sn, 0.0), 1e-4)
    c = mine(36.0, Ls=0.35e-9, RC=5e-7, fa=8e6)
    near("closed form and netlist with a network behind the current",
         [getattr(Exact(c), q)(s3)/getattr(c.netlist(), q)(s3) for q in ("Gvc", "Gvg", "Zo")], 1.0,
         1e-5)
    hand = []
    for k, tau in ((0.7, 5e-7), (1.3, 1e-6), (0.7, 3e-6), (0.0, 1.0/(2e6*np.pi*2.0)), (0.7, 8e-4)):
        c = mine(22.0, Ls=k*tau*1e-3, RC=tau, Se=0.25e6)
        hand += list(pocket(c, s3)[0]/Exact(c).Gvc(s3)) + [c.Vc/Exact(c).Vc]
        hand.append(mine(22.0, Ls=k*tau*1e-3, RC=tau, Se=c.ramp()).Qp)
    near("the hand model follows a network of any speed", hand, 1.0, 0.02)
    lam = Exact(mine(36.0, RC=1.0/(2e6*np.pi))).multipliers()
    out.append(("an amplifier of twice the clock frequency brings this loop to its limit",
                -1.02 < min(lam.real) < -0.97))
    c = mine(22.0, place="low", ke=0.7)
    near("a held valley and a ramp: the multiplier by hand", min(Exact(c).multipliers().real),
         1.0 - 1.0/c.mcDp, 0.01)
    near("and with the true slope it is the inductor's current",
         margins(Exact(mine(36.0, place="low"), cp)), m0, 1e-4*np.array([m0[0], 1, 1]))
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        mine(22.0, place="low", fa=0.3e6)
        out.append(("an amplifier that is too slow for the valley says so", len(told) == 1
                    and "off-time" in str(told[0].message)))
    fs = lambda **k: Forward(**dict(fw, tb=0.0, **k))
    c = fs(shunt=Shunt(0.01, Ls=2e-9, RC=1e-7))
    refuses("a spike that trips the comparator asks for blanking", lambda: Exact(c),
            "at least 129 ns")
    near("with as much of it the loop is as before", margins(Exact(Forward(**dict(
        fw, tb=1.3e-7, shunt=c.shunt)), cfw))[1:], margins(Exact(Forward(**fw), cfw))[1:], 0.15)
    c = fs(shunt=Shunt(0.01, fa=0.4e6))
    near("a slow amplifier in the lead of a switch, by hand",
         pocket(c, s3[:3])[0]/Exact(c).Gvc(s3[:3]), 1.0, 0.02)
    r4 = dict(Vg=5.0, Vo=0.8, L=0.33e-6, C=1500e-6, Rc=1e-3, R=0.02, Fs=500e3, Ri=0.05, Se=0.15e6,
              td=30e-9)
    c = Buck(phases=4, shunt=Shunt(1e-3, Ls=0.5e-9, RC=4e-7, fa=4e6, place="inductor"), **r4)
    near("four phases, each with its shunt", pocket(c, s3)[0]/Exact(c).Gvc(s3), 1.0, 0.01)
    for what, fn, word in (
            ("a current transformer and a shunt", lambda: fs(
                shunt=Shunt(0.01), ct=CurrentTransformer(N=100, L=2e-3)), "beside it"),
            ("the lower switch of several phases", lambda: Buck(phases=2, shunt=Shunt(
                1e-3, place="low"), **r4), "one phase"),
            ("a flyback converter has no such inductor", lambda: Flyback(R=6.0, shunt=Shunt(
                0.01, place="inductor"), **exf), 'place="switch"'),
            ("nothing resets the core", lambda: CurrentTransformer(N=100, L=2e-3, Vz=None),
             "nothing resets")):
        refuses(what, fn, word)
    for what, k in (("a resistor", dict(Rr=1e3)), ("a supply", dict(Rr=1e4, Vr=12.0)),
                    ("its own capacitance", dict(Cw=30e-12, Rr=47e3))):
        with warnings.catch_warnings(record=True) as told:
            warnings.simplefilter("always")
            c = Forward(**dict(fw, Se=29e3, ct=CurrentTransformer(N=100, L=2e-3, VF=0.6, Vz=None,
                                                                  **k)))
        e = Exact(c)
        near("a core that %s resets: where it is at the clock" % what, 1e3*c.Ict0,
             10.0*e.orbit["x"][e.net.st.index("ict")], 0.01)
    late = len(told) == 1 and c.tback > c.Ts - c.ton and "not back in time" in str(told[0].message)
    pp = dict(Vg=22.0, Vo=5.0, n=0.375, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.2,
              Lm=250e-6, Llk=30e-9, Rpri=0.05, RL=5e-3, VF=0.5, rF=0.01, td=50e-9, Se=46e3)
    with warnings.catch_warnings(record=True) as told:
        warnings.simplefilter("always")
        c = [PushPull(ct=CurrentTransformer(N=100, L=2e-3, VF=0.6, Vz=None, Rr=x, Vr=y), **pp)
             for x, y in ((1e4, 0.0), (2e4, 12.0))]
    e = [Exact(x) for x in c]
    out.append(("a core that is not back in time, or driven the wrong way, says so", late and
                len(told) == 1 and "needs a clamp" in str(told[0].message) and
                abs(e[0].Vc/c[0].Vc - 1.0) < 2e-3 < 0.02 < e[1].Vc/c[1].Vc - 1.0))
    c = [Forward(**dict(fw, Se=29e3, ct=CurrentTransformer(N=100, L=2e-3, VF=0.6, **k))) for k in (
        dict(Vz=5.0), dict(Vz=5.0, Cw=30e-12, Rr=47e3), dict(Vz=None, Cw=5e-12, Rr=1e4))]
    gm = [20*np.log10(Exact(x, cfw).gain_margin()[0]) for x in c]
    near("a clamp low enough to stop the swing of the winding", gm[1], gm[0], 0.25)
    near("a resistor that just damps the swing", gm[2], gm[0], 0.02)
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
    # Chapter 27: a point-of-load converter with a shunt in line and three states of its parts,
    # and a current transformer
    pol = dict(Vg=36.0, Vo=3.3, L=1.2e-6, C=400e-6, Rc=1e-3, R=0.22, Fs=500e3, Ri=0.05, td=40e-9)
    for name, k in (("0.5 nH without a filter", dict(Ls=0.5e-9)),
                    ("the same behind 500 ns", dict(Ls=0.5e-9, RC=5e-7)),
                    ("0.35 nH behind 500 ns", dict(Ls=0.35e-9, RC=5e-7))):
        b = Buck(shunt=Shunt(1e-3, place="inductor", **k), **pol)
        print("shunt in line, %s: Qp %.2f, gain margin %.2f dB, reads %+.2f A" % (
            name, b.Qp, margins(Exact(b, type2(3.92e5, 6.28e4, 1.571e6)))[2],
            (b.Vc - Buck(**pol).Vc)/b.Ri))
    fw = Forward(Vg=22.0, Vo=5.0, n=0.7, L=6.8e-6, C=470e-6, Rc=8e-3, R=0.5, Fs=200e3, Ri=0.1,
                 Se=29e3, Lm=250e-6, Llk=100e-9, Rpri=0.08, Rsec=5e-3, RL=5e-3, VF=0.5,
                 rF=0.01, td=100e-9, tb=150e-9, Dmax=0.48,
                 ct=CurrentTransformer(N=100, L=2e-3, VF=0.6))
    e = Exact(fw, type2(wI=14800.0, wz=4670.0, wpc=266e3))
    print("forward, current transformer: droop %.1f kV/s, ramp for Qp = 1 %.1f kV/s, gain "
          "margin %.2f dB" % (fw.Sd/1e3, fw.ramp()/1e3, dB(e.gain_margin()[0])))
    # Chapter 28: the flybuck converter that supplies a controller on the secondary side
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
    # Chapter 29: the forward converter of Chapter 18 with its controller on the primary side,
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
    # Chapter 30: the converter of the first lines over the spread of its parts, 9 V, 0.5 A
    p = dict(zip(("R1", "R2", "C1", "C2"), (10e3, 42.8e3, 8.18e-9, 191e-12)))
    w = Worst(lambda R1, R2, C1, C2, **v: (Buck(**v), parts2(R2, C1, C2, R1=R1)),
              dict(p, Vg=9.0, Vo=5.0, L=37.5e-6, C=400e-6, Rc=20e-3, R=10.0, Fs=50e3, Ri=0.33,
                   Se=26.4e3), {n: SPREADS[n] for n in ("C", "Rc", "L", "Ri", "Se") + tuple(p)})
    for q, what, unit, n in (("gm", "gain", "dB", 1), ("pm", "phase", "deg", 0)):
        print("worst case at 9 V: %s margin %.*f %s nominal, %.*f by root-sum-square, %.*f at the "
              "corner" % (what, n, w.nominal(q)[0], unit, n, w.rss(q)[0], n, w.corner(q).value))
    # Chapter 31: the forward converter with real parts, at typical values of their data sheets
    fw = Forward(Vg=22.0, Vo=4.992, n=5/7, L=6.8e-6, C=990e-6, Rc=5e-3/3, R=0.5, Fs=200e3, Ri=0.1,
                 Se=34e3, Lm=390e-6, Llk=30e-9, Rpri=0.052, Rsec=0.011, RL=5.5e-3, rF=5.6e-3,
                 td=96e-9, tb=102e-9, Dmax=0.48, sr=True, tsr=60e-9, Vsd=2.1, rsd=0.013,
                 ct=CurrentTransformer(N=100, L=2e-3, VF=0.8, rF=6.2, sync=True))
    e = Exact(fw, parts2(40.2e3, 10e-9, 38e-12, gm=1.8e-3, beta=1.4/11.4, kd=2.06))
    print("forward with real parts: D %.4f, crossover %.2f kHz, %.1f deg, %.2f dB" % (
        e.D, crossover(e)[0]/1e3, crossover(e)[1], dB(e.gain_margin()[0])))
    done = _checks()
    failed = [what for what, ok in done if not ok]
    print("checks of guards and limits: %d of %d passed%s" % (
        len(done) - len(failed), len(done), "".join("\n  FAILED: " + x for x in failed)))
