# Coilcraft validation runs for SIMPLIS

Start with **A_Buck** to check the injection and phase convention. Then run **D_Shunt** and **E_Winding** back to back. They use the same four inductors, ramp and feedback parts. The sensing change should move the command-loop crossover from about 60 to 94 kHz, a much larger effect than changing copper resistance alone.

The numbers below are **Converter Studio predictions**. The schematics have passed Studio's wiring and value checks. These files contain no SIMPLIS measurements. Run them locally to test the predictions.

## Which model to open

- **Runs** contains 14 reference schematics. The seven AC cases use signed Tm at command injection A. Each also has a load-release transient. Open [A_Buck_AC.sxsch](Runs/A_Buck/A_Buck_AC.sxsch) first and press **F9**. Use [A_Buck.cstudio](Runs/A_Buck/A_Buck.cstudio) in the standalone app.
- **[Vendor_AC](Vendor_AC/README.md)** contains two additional AC schematics for D and E with embedded Renesas controller and driver models. Use their matching projects and divider-B CSVs. The driver uses a nominal R8 correction for STAT=0. Keep this mode fixed.
- The CSVs in this bundle are predictions or empty templates. Keep measured data separately. Verification scripts are in the full Preview 10 source kit.

## Pick a comparison

Every folder under [Runs](Runs/) contains a Studio project, an AC schematic, a load-release schematic, equivalent text netlists and comparison CSVs. The inductance and DCR columns are per fitted inductor.

| Case | Coilcraft part | µH | DCR, mΩ | Signed Tm crossover, kHz | PM, ° | Bode GM, dB |
|---|---|---:|---:|---:|---:|---:|
| [A_Buck](Runs/A_Buck/) | AE611PYA103MSZ | 10 | 13.400 | 18.758 | 78.47 | 13.75 |
| [B_Hot](Runs/B_Hot/) | AE611PYA103MSZ | 10 | 17.589 | 18.750 | 78.55 | 13.69 |
| [C_LowDCR](Runs/C_LowDCR/) | AE613PMM301MSZ | 0.30 | 0.180 | 59.808 | 63.59 | 16.23 |
| [D_Shunt](Runs/D_Shunt/) | AE541PYA301MSZ | 0.30 | 1.060 | 59.676 | 63.75 | 16.23 |
| [E_Winding](Runs/E_Winding/) | AE541PYA301MSZ | 0.30 | 1.060 | 94.441 | 44.32 | 12.89 |
| [F_SecondLC](Runs/F_SecondLC/) | AE526PGA102MSZ | 1.00 | 2.500 | 2.726 | 83.79 | unresolved |
| [G_HigherL](Runs/G_HigherL/) | AE613PMM441MSZ | 0.44 | 0.180 | 58.836 | 60.62 | 17.32 |

- **A versus B** uses the 9 V to 5 V, 5 A, 200 kHz buck. A uses typical DCR at 25 °C. B starts with maximum DCR at 25 °C and scales it to a 75 °C winding. The result is 14.75 × (1 + 0.00385 × 50) = 17.589375 mΩ. The compensation, current gain, slope, L and capacitor bank stay fixed. Duty changes from 56.30% to 56.53%. The predicted margin shift is small.
- **C, D, E and G** use a 6 V input, 0.800802 V fitted output, 60 A total and 500 kHz per phase. Each winding carries about 15 A. The parts for compensation are 2.32 kΩ, 15 nF and 2.2 nF. The added slope is 58.365 mV/µs.
- **C versus D** holds 0.30 µH and the 2 mΩ shunt constant. Each power winding sees DCR plus the shunt once. Confirm 2.18 versus 3.06 mΩ on the power path. The resistors in the current-sense copies add no further series loss.
- **D versus E** changes the sensing method. D uses a 2 mΩ shunt, 0.2 nH parasitic inductance and 100 Ω / 1 nF filter. E removes the shunt and senses the 1.06 mΩ winding with 2.8 kΩ / 100 nF filtering. The 280 µs filter time constant is close to L/DCR = 283 µs. The effective gains are 16 and 8.48 mV/A. E's lower phase margin is a useful sensitivity test.
- **C versus G** changes only L in the electrical model, from 0.30 to 0.44 µH. Both parts have the same typical DCR. Check for a reduction in phase-current ripple from about 4.78 to 3.26 A peak to peak.
- **F** uses an 11 V to 5 V, 5 A, 50 kHz buck with split feedback. The catalog part is the **second** inductor Lf. The first stage retains the generic 37.5 µH ideal inductor. Measure the final output at OUT. The signed loop has no resolved −180° crossing in the 10 Hz to 25 kHz sweep, so its Bode gain margin is left blank.

## Check the operating point and loop

1. Open the matching `.cstudio` project in Converter Studio. Select **SIMPLIS → Compare loop (Tm)**. Keep the saved buffered reference circuit, injection A at the command input, signed T, native current amplifier, discrete capacitors and 200 points per decade. The sweep ends at half the switching frequency of one phase.
2. Open the corresponding `_AC.sxsch` in SIMetrix/SIMPLIS and press **F9**. The `.net` is an alternative for **SIMPLIS → Run Netlist**. Its node names are in `.NODE_MAP`. The named Bode probes belong to the schematic. Both use the Studio switching reference. The four-phase design supplies the fitted control parameters. These cases require no Renesas model library.
3. Verify that POP converged to a single switching period and check duty, mean VC, OUT, phase-current mean and ripple over whole periods. The load is a resistor. Enter observations into **Check operating point** or fill the empty measurement cells of `_POP_Template.csv` and use **Import POP**. Leave the revision and settings rows intact. The 2% field is a screening aid. In the four-phase designs, physical phases 1, 2, 3 and 4 correspond to L_IL0, L_IL2, L_IL1 and L_IL3. Current is positive toward the output.
4. Read **Loop gain** at the source between VC and VCA. The drive is VC at the PWM command input and the return is VCA at the compensator output. Use **−V(VCA)/V(VC)**, with critical phase −180°. The power stage is OUT/VC. The compensator is −VCA/OUT except for F, where it is −VCA/FBM and the separate sense ratio is FBM/OUT. **F11** shows the ratios.
5. Save the measured loop as three ordered CSV columns, e.g. `Hz,gain_dB,phase_deg`. Use **Import trace** with **Imported phase → Signed T** and display **Signed T** to inspect absolute phase. The DC-aligned display rotates the traces for viewing. A raw return trace requires the raw sign setting. Compare Tm with Tm. The dashboard's Tv and sampled stability margin answer different questions.
6. Compare the first downward unity crossing and Bode gain margin with [Studio_predictions.csv](Runs/Studio_predictions.csv). Check the phase-crossing frequency too. For A and B this is near 99 kHz, just inside a 100 kHz sweep. If results move with frequency spacing, repeat at higher density before interpreting a small discrepancy. The `_AC_Prediction.csv` files are revision-tagged Studio curves with extra frequencies near crossings. They are useful for checking the import path. They contain no measured data.

## Check the load release

Run each `_Step.sxsch` separately with **F9**. These decks start from Studio's estimated periodic state, use a zero-volt command link and run 100 switching cycles without POP or AC. They test the closed-loop response to a load change. They do not simulate power-up.

| Cases | Start | Change in parallel load current | Edge time | Stop |
|---|---:|---:|---:|---:|
| A, B | 30 µs | −0.5 A | 500 ns | 500 µs |
| C, D, E, G | 12 µs | −6 A | 50 ns | 200 µs |
| F | 120 µs | −0.5 A | 500 ns | 2 ms |

The bias resistor stays connected. A negative current step releases load. Probe OUT and VC to ground and align the start of I_STEP with zero in the relative-time column of `_Step_Prediction.csv`. Check the six pre-step cycles first. Compare the peak OUT voltage relative to the pre-step mean, including switching ripple. For A, expect about 27.17 mV overshoot 17.78 µs after release. In the four-phase circuits the first peak occurs at the 50 ns edge. Resolve the edge in the simulator. Studio's summary checks both sides of switching and ramp events, so a peak can fall between the waveform CSV's regularly spaced samples.

## Reproduce the files

Use the source tree with the standalone HTML built, Python 3, Playwright and Chromium. From this directory run `python generate.py`. Set `BROWSER` to an existing Chromium executable if needed. To keep a separate copy, run `python generate.py ../../Source/Converter_Studio.html NewRuns`. The default output directory is `Runs`. Keep measured results elsewhere to avoid overwriting a filled template.

The generator works offline. It selects each real part in Studio, saves and reloads each project, checks its revision and six visible scope traces, and uses the app's reference exporter. For AC it disables the default load step and limits the POP search period to 1.5 switching periods. For the separate transient it changes the sources and analysis directives. It verifies matching hardware and initial conditions, reads the written drawings back, checks the netlists and probe signs, and tests the prediction CSV format. Keep SIMPLIS files in their original CRLF format.

The model uses fixed inductance and winding resistance. It does not solve self-heating, saturation, frequency-dependent core losses or vendor IC behavior. The supplied cases evaluate model agreement. They do not qualify a hardware design.

