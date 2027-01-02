# VPX switching simulations

Open a sheet in SIMetrix/SIMPLIS and press F9, or use **SIMPLIS → Run Netlist** for the matching .net file. All required semiconductor model text is embedded. The [file index](SIMPLIS_index.csv) lists all 30 pairs. The first seven board-level decks are linked here.

| Board or rail | Steady state | Startup |
|---|---|---|
| 6 V bus | [6V_IBC_POP_AC.sxsch](Renesas/POP/6V_IBC_POP_AC.sxsch) | [6V_IBC_Startup.sxsch](Renesas/Startup/6V_IBC_Startup.sxsch) |
| 3.3 V | [3V3_POP_AC.sxsch](Renesas/POP/3V3_POP_AC.sxsch) | [3V3_Startup.sxsch](Renesas/Startup/3V3_Startup.sxsch) |
| 2.5 V | [2V5_POP_AC.sxsch](Renesas/POP/2V5_POP_AC.sxsch) | [2V5_Startup.sxsch](Renesas/Startup/2V5_Startup.sxsch) |
| 1.2 V | [1V2_POP_AC.sxsch](Renesas/POP/1V2_POP_AC.sxsch) | [1V2_Startup.sxsch](Renesas/Startup/1V2_Startup.sxsch) |
| 0.8 V | [0V8_POP_AC.sxsch](Renesas/POP/0V8_POP_AC.sxsch) | [0V8_Startup.sxsch](Renesas/Startup/0V8_Startup.sxsch) |
| U1, 1.8 V | [U1_1V8_TI_RevA_POP.sxsch](TI/POP/U1_1V8_TI_RevA_POP.sxsch) | [U1_1V8_TI_RevA_Startup.sxsch](TI/Startup/U1_1V8_TI_RevA_Startup.sxsch) |
| U2, 1.0 and 0.9 V | [U2_1V0_0V9_TI_RevA_POP.sxsch](TI/POP/U2_1V0_0V9_TI_RevA_POP.sxsch) | [U2_1V0_0V9_TI_RevA_Startup.sxsch](TI/Startup/U2_1V0_0V9_TI_RevA_Startup.sxsch) |

**Verification status.** Static construction and connectivity checks passed. No SIMPLIS engine ran here. Acceptance of the files by a simulator, POP convergence, acquisition, ripple, load-step recovery, phase and gain margins all require simulation. The analytical results in the rail reports come from a separate calculation. 

## Simulation scope

**The revised core step is 20 A in 400 ns, or 50 A/µs.** The two standard 0.8 V load-step decks command 60 → 40 → 60 A nominal at the 13.333 mΩ resistive bias. They start the release at 10 µs and the return at 200 µs. The average DC current rating stays at 60 A. The 0.8 V Startup sheet checks enable behavior at full load without a step. The regulator output uses 12 × 680 µF T541X687K004AH6730, with no ceramic output branch. Input and bias bypasses remain on the physical board.

- The board models and equivalent sheets combine identical capacitors into a single numerical branch per technology. The core branch is 8.16 mF, 0.4167 mΩ and 125 pH, derived from 5 mΩ and 1.5 nH per part. The drawing may expand this branch into parallel symbols. R_RSVC0 is the exporter’s damping across ESL. The shared connection to the processor is outside these sheets.
- For a 2 nH per-part sensitivity, use 166.667 pH for L_IVC0 and 104.72 mΩ for R_RSVC0 in a working copy of the core netlist. The latter preserves the numerical damping corner at 100 MHz. R_COMP, C_COMP and C_POLE are 4.42 kΩ, 10 nF and 510 pF. Nominal loop and pulse calculations in the design report use the parallel Studio model with the same components.
- The 30 pairs comprise 13 with POP, AC and transient, eight with POP and transient, and nine transient-only startup checks. All 21 POP benches have one explicit rising-edge trigger. The two control families use different trigger nets as detailed below. Startup measurements are independent of POP.

## TI boards

Use the **TI_RevA** files first. Both packages have one explicit comparator named **!D_POP**. It observes the rising SW1 edge with 3 V reference and 100 mV hysteresis. A trigger occurs near 3.05 V. In F11, the active .POP directive names the gate and 0_TO_1 transition directly. There is no need to add another POP symbol. A 1 MHz SYNC edge occurs four times per intended device cycle. Requiring one SW1 edge marks the full 4 µs frame and exposes a missing channel.

The POP benches use a fixed 6 V supply, 3.3 V enables, EN_SEQ initialized near half-supply and 2,500 prelaunch cycles to traverse soft start. MAX_PERIOD of 20 ms allows a long first wait for SW1. **Confirm an actual 4 µs period** and reject skipped cycles, doubled periods or an inactive output. After convergence, each board runs 1.7 ms of transient analysis. Inspect the first 20 µs before the pulse. V18 and V10 release at 20 µs and restore at 400 µs. V09 releases at 900 µs and restores at 1,280 µs. Monitor both rails of U2 throughout. Each pulse uses 2 µs edges.

The **Startup** sheets run transient analysis alone. The comparator is still present on TI sheets. POP would suppress the supply ramp and start from an operating point. VIN ramps over 200 µs. SYNCI starts after 1 ms. Separate 3.3 V commands drive 10 kΩ pull-downs, with 1 µs rising edges. The example schedule asserts EN18 at 100 ms, EN10 at 110 ms and EN09 at 120 ms. EN_SEQ floats at DC with 470 nF to ground. The EN_SEQ bias delay can be substantial. Use real PG and settled voltage to qualify each subsequent command. Test pulses at 130 ms for V18 and V10 and 135 ms for V09 restore 380 µs later. U1 and U2 are simulated independently.

The **PhaseTrial** files use the pre-existing local two-flip-flop decoder. Compare SW1, SW2, SW4, SW3 spacings against the 0°, 90°, 180°, 270° target. The [decoder replay](TI_decoder.csv) checks the clock subcircuits in all 12 TI board netlists. The Rev A macro clocks each channel’s toggle flip-flop from a combination of CLK_MAIN and its divide-by-two state. Assuming the oscillator is enabled, the external mux is selected and the two 20 ps paths switch simultaneously, the predicted CLK_SW1/2/3/4 rising phases are 0°, 45°, 135°, 90° at 50% duty. In this sequence, each U2 pair is separated by only 90°. The local trial uses two flip-flops with feedback and gives the target 0°, 90°, 270°, 180° in channel order. Results cover internal digital clock logic only. They exclude acquisition, comparator delays, switching behavior and interaction with channel controls. Verify all four switch nodes on a converged native run and hardware. Keep the original model as the reference and the trial as a diagnostic. The revised U1 and U2 input delays are respectively 875 ns and 375 ns at 1 MHz. Local divider states and synchronization latency prevent inferring absolute SW phases from these two values.

A second issue can prevent periodic convergence even with the comparator correctly wired. The Rev A model contains a separate oscillator X$U44 that may continue to run with SYNCI selected. Check CLK_INT, CLK_MAIN, SW1 and SYNC_DET if the periodic solver fails. The **Locked_POP** cases replace X$U44 with a 137 ns delayed SYNC buffer and high-impedance terminations. This arbitrary delay avoids exact edge coincidence. The substitution tests sensitivity to the autonomous state and cannot verify oscillator acquisition. The TI_RevA macro in the regular POP and Startup folders matches the inherited Rev A body. Treat PhaseTrial and all Locked_POP variants as local diagnostics only.

## Renesas boards

Each POP and Startup sheet embeds the supplied **ISL73847 V2** controller and **ISL73041** driver from the project's Converter Studio 13.10 file. The nominal driver uses the Studio repair for an invalid source token on R8, setting it to 0.9 Ω at STAT=0. Keep STAT=0. The controller model and the 8 V/V analytical current-sense gain can differ. Check gain, ramp and timing in the actual waveforms.

External sync is an ideal 5 V, 1 MHz input per controller, using the listed fanout delays. For 0.8 V the two sources run in parallel at 0 and 500 ns. The two outputs from each controller are 180° apart at 500 kHz, and the 500 ns inter-controller shift is 90° at that frequency. No cascaded SYNC-O delay is added. This follows Renesas Figure 48. Check order after divider restart and allow for receiver delays. CKP is a separate 500 kHz detector reference for POP. Inspect actual PWM_1 and X0 edges at 2 µs period. In the four-phase stage, controller A drives X0 and X2 and controller B drives X1 and X3. The separate 83.3 nF SS capacitors return to VFBN. Both controllers share EN, FLT and COMP. The modeled R565 link connects both references to DROOP. Verify reference current sharing, soft-start mismatch and fault behavior on hardware.

The corrected 3.3 V, 2.5 V and 1.2 V Renesas POP and Startup sheets use V_VG at 12 V for the switch input and a separate V_BIAS at 6 V for controller and driver VDD. The 6 V converter uses 12 V for both nodes. The core uses 6 V for both. Include both source currents when checking the three split-supply benches. Equivalent circuits omit real chips and their bias currents.

Each enable bench assumes its upstream supply has settled. An independent 5 V external command rises from 100 to 101 µs, with a 100 kΩ pull-down per controller. No upstream startup surge or board-level sequencing is simulated. Input impedance and input bypass interactions are outside these stiff-source decks. The two modeled FETs use nominal constant on-resistance, reverse path and lumped capacitances. The EPC7050PCSH parameters come from page 2 of the October 19, 2026 datasheet. EPC7066PCSH uses the Studio 13.10 parameter set. The model has no nonlinear gate-charge curve, layout parasitics, temperature dependence or radiation effects. Do not use its switch spikes or switching losses for component sign-off.

## Comparison procedure

1. Run Startup. Probe PG, SS, EN, output, each switching node and phase current. Check convergence of the settled waves across multiple periods. Confirm the expected load current before using the ripple measurement.
2. Run POP. Check the simulator log for explicit convergence and compare mean voltage, phase currents, period and ripple against Startup. Discard fallback transients when establishing a periodic operating point.
3. Run the **Equivalent** sheet for each of the eight individual rails to compare against the Studio switching approximation. These use balanced command spacing. They omit cross-package interactions. Both Renesas POP and all Equivalent benches have divider injection, AC and load steps. With the raw return OUT/FBT, use −V(OUT)/V(FBT) for the conventional loop gain. TI board-level sheets have POP and steps. Their equivalent sheets supply the individual AC studies.
4. The step is an independent current source superimposed on a resistive bias. The resistor current changes with instantaneous voltage. The 0.8 V pulse removes one-third of full load and restores it with 400 ns edges. Every other pulse removes half of full load and restores it with 2 µs edges. The 6 V pulse is informational. Measure maximum minus minimum, including the recovery and the return. Vary step timing relative to the switching cycle before assuming the nominal timing is limiting.

## Timing data and regeneration

Export a settled common-time CSV with time in seconds and switch-node voltages in volts. Use headers `Time,SW1,SW2,SW3,SW4` for TI, `Time,X0,X1,X2,X3` for the core or `Time,X0,X1` for a dual. Select a window with at least six full cycles and sampling substantially finer than the shortest on-time.

```bash
python3 phase_check.py ti traces.csv --start 0.0006 --stop 0.0008
python3 phase_check.py core core.csv --vin 6
python3 phase_check.py dual primary.csv --vin 12
python3 phase_check.py test
```

The reader arms below 30% and detects the first sample at or above 70% of input. It reports median frequency and relative phase, minimum and maximum period, signed and worst phase error, cycles without exactly one expected edge, and maximum sample spacing. Angle differences wrap at ±180°. Inspect ringing and missing pulses before using the numbers. Six synthetic cases exercise the timing reader.

To regenerate from the delivered project, keep the SIMPLIS directory alongside Calculations, Hardware, Clocks and Studio. Run these commands from SIMPLIS. The supplied POP schematics serve as TI source templates. Keep copies if editing them.

```bash
node build.cjs
python3 ti.py
python3 audit.py
python3 decoder_check.py
```

The adapter adjusts the local Studio writer in memory for the actual interface and component values. Its drawing reader compares the 18 Studio-generated schematics against their netlists. The TI generator extracts connectivity from rotated pins, wires and labels to produce the other 12 paired netlists. The independent static audit checks model identities, trigger references, board pin assignments, external clock timing, step sources, major component values, configuration and BOM alignment. It writes SIMPLIS_index.csv. It also checks nominal Studio design files, their fitted inputs, active step sizes, load resistors, clock division, VDD routing, compensation, shunt filters, capacitor branch counts, ESR, ESL and the absence of any ceramic branch on the core output. Run with assertions enabled. The separate decoder check writes TI_decoder.csv.

## References

- [SIMPLIS POP syntax, gate selection and periodic sources](https://www.simplis.com/documentation/simplis/simplis_reference/topics/simplis_pop_statementsrelatingtopopanalysis.htm)
- [SIMPLIS load transients after POP](https://www.simplis.com/documentation/simplis/simplis_tutorial/topics/5_2_set_up_a_load_transient_simulation.htm)
- [TI TPS7H4104-SP Rev E, external enables and EN_SEQ in §8.3.4, external clock and phase order in §§8.3.6.2–3](https://www.ti.com/lit/ds/symlink/tps7h4104-sp.pdf)
- [Renesas ISL73847SEH](https://www.renesas.com/en/document/dst/isl73847seh-datasheet) and [ISL73041SEH](https://www.renesas.com/en/document/dst/isl73041seh-datasheet)
- [EPC7050PCSH](https://epc.space/documents/datasheets/EPC7050PCSH-datasheet.pdf) and [EPC7066PCSH](https://epc.space/documents/datasheets/EPC7066PCSH-datasheet.pdf)

## Light-load and long-dwell checks

The standard 60 → 40 → 60 A reference remains in the board POP and equivalent sheets. The analytical core check also exercises an already enabled rail near zero load. This 0 → 20 → 0 A comparison uses 400 ns edges with 480.125 PWM periods between the start of each ramp. At 471 kHz this is 1,019.374 µs, or 960.25 µs at 500 kHz. The first and second starts use 0.25 and 0.75 of one interleaved interval respectively.

For a separate switching comparison, generate a diagnostic copy from the core startup netlist. Save it in a new file outside the paired deck directories.

```sh
python3 light_check.py ../core_light_2nH.net --esl 2
```

Use the SIMPLIS **Run Netlist** command. The diagnostic starts with a 1 MΩ load, asserts EN after 100 µs and applies +20 A shortly after 15 ms. It returns near zero at 16.0195 ms. Verify the converter has settled before the pulse. The bus is 6.3 V, SYNC is 942 kHz, L is 115.2 nH per phase and C is 612 µF per branch. Repeat with 1 or 1.5 nH per branch by selecting a new filename and changing `--esl`. The generator keeps the vendor models at STAT=0. It reproduces the stressed passives, clock settings and load timing. Controller gain, delay and ramp differ from the analytical corner. Verify actual PWM alignment, negative phase currents and any pulse skipping. Each generated diagnostic is a transient-only netlist separate from the 30 paired sheets. Static generation checks passed. Native waveforms remain unverified.

For the 1.0 V comparison, repeat the 3 → 1.5 → 3 A pulse with the return shifted to 480 periods after the beginning of release. At 250 kHz this is 1.92 ms. Keep the 2 µs edges, extend transient stop time, and stagger the 0.9 V pulse to avoid overlap. Where ceramics are fitted, use their effective capacitance. Keep the core polymer-only. Measure both extrema at the same observation point.
