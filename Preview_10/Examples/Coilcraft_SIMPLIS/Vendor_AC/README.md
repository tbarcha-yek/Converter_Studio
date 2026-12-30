# D and E with the embedded Renesas models

Open the **_Renesas.cstudio** project and matching **_Renesas.sxsch** from this folder. Both retain the fitted parts and operating point of the corresponding [D and E projects](../Runs/). The CSVs contain Studio's nominal analytical predictions at divider B. SIMPLIS measurements still require a local run.

| Case | Per-phase current sensing | Studio crossover | PM | Bode GM |
|---|---|---:|---:|---:|
| [D_Shunt](D_Shunt_Renesas.sxsch) | 2 mΩ and 0.2 nH in series with the winding, 100 Ω / 1 nF filter | 59.676 kHz | 63.75° | 16.233 dB |
| [E_Winding](E_Winding_Renesas.sxsch) | Winding voltage, 2.8 kΩ / 100 nF filter, no added shunt | 94.441 kHz | 44.32° | 12.885 dB |

Each case uses four AE541PYA301MSZ inductors at 300 nH and 1.06 mΩ each, 6 V in, 0.800802 V nominal out, 60 A total and 500 kHz per phase. The divider and compensation components are identical. D includes the shunt in the power path. E senses the same winding DCR used for conduction loss.

## Make the comparison

1. In Studio, use **SIMPLIS → Compare Renesas loop**. Keep **B · Divider**, **Signed T** and the nominal prediction. Leave the V2 ramp and current-gain estimate off to reproduce the CSV.
2. In SIMetrix/SIMPLIS, open the schematic and press **F9**. The matching `.net` is an alternative. Confirm POP at the 2 µs per-phase period. Check OUT, COMP, duty, FLT and the four average phase currents before interpreting AC. The phase 1 to 4 current readers are V_S_IL0, V_S_IL2, V_S_IL1 and V_S_IL3 in that order.
3. Measure **Loop gain = −V(OUT)/V(FBT)** with V_INJ positive at FBT, the top of the feedback divider, and negative at OUT. The compensator and stage probes show −COMP/FBT and OUT/COMP. F11 lists the ratios. The sweep is 100 Hz to 250 kHz at 200 points per decade.
4. Export loop frequency, dB and degrees to a three-column file such as `Hz,gain_dB,phase_deg`. Use **Import trace** and select **Signed T** for the included probe. Check the Bode gain margin at the −180° crossing. If it moves with sweep spacing near 250 kHz, increase the density. Both files retain the app's standard transient after AC, a 20 A release at 10 µs and return at 200 µs. The separate `_Step` tests in the parent set use different excitation.

**Why B?** The Renesas model connects the error amplifier and modulator internally. The buffered reference in the parent set instead drives the PWM command at A and measures −VCA/VC. For these single-feedback, zero-droop analytical cases the signed A and B predictions agree to displayed precision. The embedded divider measurement can differ because of actual input loading, current gain, internal ramp, timing and switching losses. Use the signed B CSV for the matching project. Its filename and header identify the Studio prediction, circuit and revision.

**Model limits.** Two ISL73847 V2 controllers and four ISL73041 drivers are embedded. AC uses ideal 1 MHz synchronization and Studio's EPC7066PCSH switch and capacitance model. The supplied driver has a malformed R8 expression. The exporter fixes R8 to its nominal STAT=0 value of 0.9 Ω. Use only nominal mode. The optional V2 estimate changes two analytical parameters for diagnosis. It leaves the exported circuit unchanged.

To regenerate after the parent cases, run `python generate.py` in this directory with Playwright and Chromium. The optional positional arguments are the standalone HTML, the parent Runs directory and the output directory. The script reloads both projects, checks model blocks, pin wiring, filter values, DCR, probes and signed divider CSV import. Preserve the exported file line endings.
