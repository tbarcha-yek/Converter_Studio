# Why buck 01 alternates at 9 V

The independent switching model reproduces every flagged Preview 8 endpoint. At the worst endpoint the ordinary one-clock solution has a **negative multiplier below −1**. A small timing error changes sign each clock and grows. It settles to alternating short and long pulses, with a 90 kHz component on a 180 kHz clock. This is a physical mechanism in the specified generic circuit. The analysis cannot establish what an actual controller or board does.

![Independent nonlinear switching prediction](duty_cycles.png)

## What to look for

Use the **5 A transient first** for a test that keeps the inductor current positive. Then try the 0.5 A transient using forced synchronous rectification. Its predicted one-clock valley is −0.358 A. A part which suppresses reverse current changes the light-load circuit. Measure the time from the clock edge to the high-side turn-off over several consecutive cycles near 2.5 ms.

| 9 V case, mask 778 | 0.5 A | 5 A |
|---|---:|---:|
| Load resistance | 10 Ω | 1 Ω |
| Nominal design, largest absolute multiplier | 0.97294 | 0.97387 |
| Corner, unstable multiplier | −1.040984 | −1.021733 |
| Corner, negative multiplier with COMP held fixed | −0.54013 | −0.54016 |
| Early transient growth per cycle | 4.10% | 2.17% |
| Predicted short / long on-time near 2.5 ms | 2.334 / 3.839 µs | 2.526 / 3.647 µs |
| Final duty pair near 2.5 ms | 42.02% / 69.10% | 45.47% / 65.64% |
| Multiplier radius of the two-clock orbit | 0.94794 | 0.95077 |

The short pulse can come first or second. Check adjacent widths and growth, regardless of the phase of the oscillation. A solver can locate an unstable periodic solution, so finding the operating point by itself cannot verify stability.

The prediction starts from the single-period solution. An additional 20 mA current sink at 0.5 A or a 20 mA reduction at 5 A ramps over 30.0–30.1 µs, holds to 31.0 µs, then returns to zero by 31.1 µs. The controller remains clear of blanking and the duty clamp. At both loads the same perturbation decays when just one of these changes is made at the corner.

- Mask 779 raises the output capacitor from 140.8 to 290.4 µF.
- Mask 776 lowers output ESR from 36 to 9 mΩ.
- Mask 794 raises the ramp from 40 to 60 mV/µs.
- The ramp50 case restores just the nominal 50 mV/µs slope.

## Why the usual current-loop test misses it

For a repeating long-short variation, switch edges move by alternating increments of opposite sign. The error amplifier responds to the resulting output ripple. Its command is sampled at the moving comparator crossing and feeds back into the pulse widths. At mask 778 the required external ramp includes a substantial voltage-loop contribution.

| Model point | Current term | COMP term | Critical ramp | Actual ramp |
|---|---:|---:|---:|---:|
| 9 V, 0.5 A nominal | 7.35 | 10.19 | 17.54 | 50 |
| 9 V, 0.5 A 778 | 10.27 | 31.94 | **42.21** | 40 |
| 9 V, 5 A 778 | 10.28 | 30.90 | **41.18** | 40 |
| 14 V, 0.5 A same parts | −44.98 | 52.34 | 7.36 | 40 |

All slopes above are in mV/µs. These are sensitivities to alternating edge displacements, including the state carried in from preceding cycles. The instantaneous slope of COMP during one pulse is a different quantity. The signed current term falls at higher input voltage because the inductor current rises faster. At 9 V a fixed COMP command would be stable. The moving COMP signal pushes the required slope beyond 40 mV/µs. The delay has little effect here. Moving the delay from zero to 100 ns shifts the light-load multiplier from −1.04104 to −1.04083.

## Which changes help?

The six simultaneous conditions in all failed rows are 140.8 µF, 36 mΩ, 7.2 µH, 40 mV/µs, 180 kHz and 93.1 pF at C2, all at 9 V. They are necessary on this endpoint grid. Other component settings determine which of these cases fail. An endpoint count is neither a yield estimate nor a search of every interior value.

At 9 V and 0.5 A, restoring only the 220 µF nominal capacitance leaves the negative mode at −1.00151. The local boundary is 225.33 µF **effective**, with everything else fixed at 778. At 5 A the analogous boundary is 177.18 µF. The small-signal gain and phase margins can have different sensitivities from the negative sampled multiplier.

Each row below starts from the original nominal design and changes one assumption, then recomputes all 8,192 distinct endpoints. Component changes retain their previous relative spreads except for the explicit ESR range. No compensation retuning is applied.

| Single change | Unstable | Minimum excess ramp over the alternating-mode boundary |
|---|---:|---:|
| Original | 56 | −2.206 mV/µs |
| 330 µF nominal, same ESR range | 10 | −0.331 mV/µs |
| 55 mV/µs nominal ramp, ±20% | 0 | +1.794 mV/µs |
| 120 pF nominal C2 | 0 | +1.950 mV/µs |
| 12 µH nominal L | 0 | +4.749 mV/µs |
| 9–18 mΩ ESR over all conditions | 0 | +10.533 mV/µs |

These are screening experiments. An ESR bound requires real component data over temperature, frequency and bias. Changing capacitance by adding parts also changes ESR and ESL. A positive ramp reserve addresses the period-doubling mechanism only. Check crossover, margins, current limits, load transients and component stresses before choosing a design.

## How representative is the generic circuit?

The main calculation assumes a 5 V reference at the output, a 2.5 V op-amp reference with equal divider arms, ideal high-gain voltage feedback, a buffered divider, zero winding DCR, ideal bidirectional switches and resistor loads. Including an estimated 10 µΩ switch resistance, op-amp gain of 10⁸, a 1 µV comparator offset and an extra 69.4 ps of timer delay changes the worst light-load multiplier to −1.040982. The variant is an independent approximation. It omits leakage, input loading, logic delays beyond the specified offsets, and native simulator behavior.

The result can change with the controller. As an illustration, a separate model of the same op-amp circuit uses a single-pole open-loop transfer with DC gain 100,000 and pole frequency equal to the unity-gain parameter divided by 100,000.

| Assumed unity-gain parameter | Negative mode at 0.5 A | Negative mode at 5 A |
|---|---:|---:|
| 1 MHz | −0.9025 | −0.8891 |
| 10 MHz | −1.0267 | −1.0080 |

These hypothetical amplifiers demonstrate sensitivity to the controller model. No vendor-specific values or measured data enter this calculation. Lowering bandwidth may introduce other problems. Recheck the actual part including its feedback and sense bandwidth, delays, operating mode, saturation limits, effective capacitance and parasitics.

## Calculation and checks

The Python circuit is independent of the Studio solver. It propagates a four-state vector of inductor current, ideal capacitor voltage and two compensator capacitor voltages. The latter two are shifted by the 2.5 V reference. For the ideal circuit, writing the shifted states as y1 and y2 makes y2 the command voltage.

- Output voltage is (vC + ESR × iL) / (1 + ESR / Rload).
- L × diL/dt equals switch-node voltage minus output voltage.
- C × dvC/dt equals iL − Vout / Rload.
- C1 × dy1/dt equals (y2 − y1) / R2.
- C2 × dy2/dt equals (5 − Vout) / R1 − (y2 − y1) / R2.

At each clock, turn the high side on. After 150 ns blanking, solve for Ri × iL + Se × t = y2. Keep the high side on for the propagation delay after that crossing, then switch to the low side until the next clock. The pulse test inserts a piecewise-linear current term in both capacitor current and output voltage. Matrix exponentials propagate the states between events.

For local stability, first solve periodicity and the comparator constraint, then compute the derivative of this one-cycle map two ways. One uses a central difference of fully re-solved events. The other differentiates the trip constraint and propagates the turn-off displacement through the remaining interval. The program bounds the pre-trip slope over 16 subintervals and checks that the periodic crossing is the first eligible one. For the alternating boundary, solve the forced relation δx(next) = −δx(now) for unit alternating timing shifts. The required slope is the command change minus the sensed-current voltage change at the shifted trip, per second of shift.

The two derivatives agree to 6.53 × 10⁻⁹ or better in spectral radius across the full grid. Every flag matches the Preview 8 list. Maximum absolute radius disagreement for flagged rows is below 10⁻¹². The nonlinear pulse test estimates growth by fitting log absolute differences of adjacent duty cycles over differences 12 through 59. It also solves the two-cycle orbit and checks its local stability by finite differences.

## Reproduce

Use Python 3 with NumPy and SciPy, plus Matplotlib for the graph. Run from this directory. Single-threaded BLAS is faster for these small matrices.

```sh
export OPENBLAS_NUM_THREADS=1
python sweep.py
python alternatives.py
python pulse.py
python bandwidth.py
python plot.py
```

- **preview8_flags.csv** contains the original Studio flags for comparison. The circuit solver runs without using this file. The comparison script requires it to verify the rows.
- **coverage.csv** gives the physical counts, residuals and cross-checks. Every Preview 8 row has a partner with bit 11 toggled. That bit scales zero series resistance in example 01, so the 16,384 rows reduce to 8,192 physical cases. The 112 flags reduce to 32 at 0.5 A and 24 at 5 A.
- **flagged_cases.csv** lists both original mask numbers, eigenvalues and radii. Bits 0–10 select high values of C, Rc, L, Ri, Se, Fs, td, R1, R2, C1 and C2 respectively. An unset bit selects the low value.
- **interventions.csv** includes nominal, held and one-variable perturbations. **boundaries.csv** contains local −1 crossings in SI units. **alternatives.csv** gives full-grid one-change results.
- **cycles.csv** records each clock for both the ideal and approximate variant cases. **two_period.csv** tests the resulting two-cycle orbit. **bandwidth.csv** contains the separate one-pole illustration.

Where the matching SIMPLIS folder is included, run `python check_decks.py` to compare the four initial states and the disturbance against all ten transient netlists. You can also pass the directory containing those netlists. The largest absolute initial-state discrepancy was below 5 × 10⁻¹⁰ in SI units.

All waveform and stability results here are model predictions. Native SIMPLIS and bench verification remain open.
