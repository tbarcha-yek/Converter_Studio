# SIMPLIS verification • 9 V buck converter

**Run the transient file first.** The test starts near the predicted single-cycle solution, perturbs it briefly, and lets it recover at its original load. A 90 kHz alternating component that grows at 180 kHz switching is the signature of interest.

These are generic Studio reference circuits. Each schematic includes its symbols and models. The paired text netlist provides an alternative to the schematic. The predictions and model checks here have not been verified in a native SIMPLIS run or on hardware.

## 1. Look for period doubling

1. Open [Buck_9V_0p5A_778_Transient.sxsch](Generated/Buck_9V_0p5A_778_Transient.sxsch) in SIMetrix/SIMPLIS. Press **F9**. Keep the initial conditions and use transient analysis alone. The transient files omit POP and AC, use a zero-volt link in place of the AC source, and keep every component value and starting state of the matched circuit.
2. After the run, choose **Probe → Current in Device Pin** and click the **left pin of L_IL0**. Positive current flows from the switch node to the load. Probe gate **G_Q1_0**, the switch node and the voltage at **OUT** as needed. The schematic requests all output data, with no fixed transient graphs. If necessary, look under **F11** for the analysis commands.
3. Check the interval from **2.45 to 2.50 ms**. Look at nine consecutive switching periods. Measure gate on-time from the rising to the falling edge, or use the high interval of the switch node. In case 778, short and long pulses should alternate. The order may reverse if the initial state differs.
4. Repeat with [the 5 A case](Generated/Buck_9V_5A_778_Transient.sxsch). Then use [the 0.5 A ramp control](Generated/Buck_9V_0p5A_50mVus_Transient.sxsch) and [the 5 A ramp control](Generated/Buck_9V_5A_50mVus_Transient.sxsch). Both controls restore just the ramp to 50 mV/µs.

The 2.5 ms record covers 450 cycles. The load pulse starts at 30.0 µs, reaches +20 mA at 30.1 µs for light load or −20 mA for full load, holds through 31.0 µs and ends at 31.1 µs. Afterwards only the original resistor (10 Ω or 1 Ω) loads the output. The pulse is deliberately small. The ordinary design load-step setting of 2.5 A would move the converter far from this bias.

| 9 V case | Alternating multiplier | Predicted late gate on-times | Approximate duty pair |
| --- | ---: | --- | --- |
| 778, 0.5 A | −1.040984 | 2.334, 3.839 µs | 42.0%, 69.1% |
| 778, 5 A | −1.021733 | 2.526, 3.647 µs | 45.5%, 65.6% |
| 50mVus, 0.5 A | −0.861071 | Both near 3.086 µs | Both near 55.6% |
| 50mVus, 5 A | −0.844608 | Both near 3.086 µs | Both near 55.6% |

The multiplier is an analytical small-signal result about the original period. The late widths are approximate independent nonlinear predictions for the pulse experiment. Refer to the independent cycle data in the investigation package. Do not infer a small-signal growth rate from a settled two-cycle waveform.

### Measure growth early

Sample inductor current at the same point in every switching period, away from a switch edge. Use one tenth of a period after the high-side gate turns on. From cycles 12 through 60, about **67–334 µs**, compute successive differences ΔI[n] = I[n+1] − I[n]. In the two worst cases, the difference should alternate in sign and grow. A linear fit of ln|ΔI[n]| against n gives the log of the approximate absolute multiplier. Check the sign separately. Sample before the growth saturates and export unsmoothed data with enough precision.

### Optional automatic check

Export the entire 0–2.5 ms transient as two columns, time in seconds and current entering the left pin of L_IL0 in amperes. Keep the first clock edge at zero. Use full precision, decimal points, no engineering suffixes and at least 32 samples per cycle. Commas, tabs, semicolons and spaces separate fields. A two-column header is optional. Python 3.10 or newer can run the included helper with no additional modules.

```shell
python check_current.py my_current.csv
```

For milliseconds and milliamperes, append `--time-unit ms --current-unit mA`. Column headings do not change the unit settings. The script samples current at 0.1 T, fits the early alternating component and reports the median absolute change between adjacent samples in the final nine cycles. For the two case 778 tests, a separate nonlinear calculation with approximate exported component behavior gives about 0.942 A at light load and 0.702 A at full load. Controls should approach zero. The helper omits the exponential estimate when fewer than 95% of early differences alternate, the signal is extremely small, or the log fit has R² below 0.95. Rapidly settling controls often give this result. The check cannot diagnose every form of instability.

### Control cases at both loads

Each identifier below appears in both the 0p5A and 5A filenames. The other physical parameters remain at case 778.

| ID | Single change from case 778 | 0.5 A negative multiplier | 5 A negative multiplier |
| --- | --- | ---: | ---: |
| 779 | Output C from 140.8 to 290.4 µF, same ESR | −0.986596 | −0.971371 |
| 776 | ESR from 36 to 9 mΩ, same capacitance | −0.629566 | −0.631978 |
| 50mVus | Ramp from 40 to 50 mV/µs | −0.861071 | −0.844608 |
| 794 | Ramp from 40 to 60 mV/µs | −0.692845 | −0.679259 |

Case 779 can decay very slowly. Case 776 isolates ESR without changing C. Changing capacitor technology or adding parallel parts in hardware can change both.

## 2. Check the original one-cycle operating point and loop

The AC files ask for POP first. Try [the nominal-ramp reference](Generated/Buck_9V_0p5A_50mVus_AC.sxsch) before [case 778](Generated/Buck_9V_0p5A_778_AC.sxsch). Press **F9**. Inspect the POP output separately from the design load-step transient. POP may find a mathematically periodic solution even when perturbations grow. Failure to converge alone cannot show instability.

For this test MAX_PERIOD is 8.333333 µs, 1.5 times the switching period. This limits the search so a two-cycle oscillation cannot masquerade as the requested one-cycle orbit. Re-exporting in Studio may use a different POP search limit. The separate AC file retains the normal Studio 2.5 A load-step transient. Do the small-pulse stability test with the supplied Transient file.

| Original periodic solution for 778 | 0.5 A | 5 A |
| --- | ---: | ---: |
| Period | 5.55556 µs | 5.55556 µs |
| Gate on-time | 3.08642 µs | 3.08642 µs |
| PWM trip after clock | 3.06142 µs | 3.06142 µs |
| VC at trip | 0.33420 V | 1.04335 V |
| Inductor valley | −0.35830 A | 4.14175 A |
| Inductor peak | 1.35742 A | 5.85740 A |
| OUT ripple, peak to peak | 61.59 mV | 59.70 mV |
| Tm falling unity crossing | 37.480 kHz, 81.64° | 35.557 kHz, 84.25° |
| Tm rising unity crossing | 79.620 kHz, 35.96° | 81.815 kHz, 30.43° |
| Tm gain margin at −180° | −0.770 dB at 89.885 kHz | −0.418 dB at 89.932 kHz |

In the light-load case, **allow reverse current**. It uses forced synchronous operation. Zero-current detection, pulse skipping, current limiting, added dead time or actual controller dynamics change the question.

### Match the port

The AC probe measures **signed −V(VCA)/V(VC)** at command injection A with a buffered feedback tap. The critical phase is −180°. The two companion probes measure OUT/VC and −VCA/OUT. The Tᵥ design loop, raw return, sampled stability margin and Tm Bode margin have distinct definitions. The first falling crossing on its own misses the rise back above unity before 90 kHz. The signed gain margin here measures gain at the phase crossing. A cycle multiplier measures stability directly.

Open the matching .cstudio file. Choose **SIMPLIS → Compare loop** and keep the Studio buffered reference model and signed T convention. Use three numeric columns in the order frequency in Hz, gain in dB, phase in degrees. The files ending in _Prediction.csv are analytical traces, explicitly tagged by circuit revision. They are for reference only. The instrument samples must come from SIMPLIS. A sweep from 40 Hz to 90 kHz at 500 points/decade provides the starting resolution. Check that actual points bracket the critical phase near 90 kHz, and increase the local resolution if needed. Avoid estimating the margin from a single sample at exactly half the switching frequency.

The saved scope shows six analytical channels over the original period. It does not show the later nonlinear oscillation. See [Predicted_cases.csv](Generated/Predicted_cases.csv) for the one-cycle values. Empty margin fields mean no corresponding crossing in the measurement band. [Check.txt](Generated/Check.txt) lists the full set of unity crossings and structural read-back results.

## 3. Assumptions and reproduction

Case 778 in Preview 8 uses L = 7.2 µH, C = 140.8 µF, ESR = 36 mΩ, 180 kHz, 25 ns turn-off delay, 150 ns blanking, Ri = 0.15759 V/A and Se = 40 mV/µs (222.22 mV per cycle). R1 = 9957.5 Ω, R2 = 40370.85 Ω, C1 = 5.0337 nF and C2 = 93.1 pF. The 2.5 V reference and lower resistor equal to R1 preserve the generic 5 V setpoint. Case 2826 has the same electrical values because the extra resistance multiplier scales zero winding and switch loss in the analytical model. The small 10 µΩ SIMPLIS switch resistance is a numerical approximation.

Other differences include comparator hysteresis, timer thresholds, finite output resistance of logic gates and finite op-amp gain. The idealized reference circuit has no semiconductor charge, inductor saturation, controller bandwidth beyond the fitted compensator, or independently drifting lower feedback resistor. It tests the mechanism under the stated assumptions.

The generator requires Python and Playwright only for rebuilding the collection. Running SIMPLIS requires neither. In an empty scratch directory run the generator with the standalone application and original 01_Buck_200kHz.cstudio as arguments. It writes a new Generated folder. Each reopened project, reference current sensor, injection polarity, circuit value, output file pairing and trace identity was checked locally. Native solver execution remains an external check.

### SIMPLIS references

- [Periodic operating point and choice of maximum period](https://www.simplis.com/documentation/simplis/simplis_am/topics/periodic_operating_point.htm)
- [Probing current and voltage after a simulation](https://www.simplis.com/documentation/simplis/ast_02/topics/2_4_1_random_probing.htm)
- [Transient print options and PSP_NPT](https://www.simplis.com/documentation/simplis/simplis_reference/topics/controlstatements_optionstatements.htm)

