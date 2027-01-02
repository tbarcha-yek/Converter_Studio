> Historical Rev 20 evaluation. Superseded by the 20 A case in Rev 22. Do not use these component counts for assembly.

# Output capacitor selections

## 0.8 V processor core

At 500 kHz per phase, retain four AE541PYA161MSH inductors and the EPC7050PCSH half bridges. Use 6 × T541X687K004AH6730 at C518–C523 and 24 × GRM31CC80E227ME11K at C530–C553. Connect the ceramics at the load. Set R522 to 3.32 kΩ, C515 to 27 nF and C516 to 620 pF. The series zero is 1.776 kHz, and the high-frequency pole is approximately 79.1 kHz using the parallel combination of both capacitors. Reassess loop gain with the as-built load connection.

| Output array | Rev 19 | Rev 20 |
|---|---:|---:|
| Polymer count and rating | 12 × 680 µF | 6 × 680 µF |
| Ceramic count and rating | 32 × 10 µF | 24 × 220 µF |
| Total nameplate | 8,480 µF | 9,360 µF |
| Nominal model | 8,448 µF | 7,680 µF |
| Low-capacitance model | 7,564.8 µF | 6,072 µF |
| Placement allowance | 972.72 mm² | 702.36 mm² |
| Repacked core | 59.64 cm² | 56.28 cm² |

This trades higher nameplate capacitance for fewer parts and a smaller mounting area. The 27.8% reduction uses 10.5 × 5.8 mm per X case, 3.6 × 2.1 mm per 0805 and 5.4 × 2.6 mm per 1206. The 24 ceramics consume 336.96 mm² of the processor-side allocation. The 1.0 V change adds 40.74 mm² to its capacitor allowance. Both arrays together save 229.62 mm² of component envelopes. After packing both changes into rectangular blocks and adding the clocks and TI lane, the net reduction is 2.76 cm².

### Load edge and dwell

The 60 A → 30 A → 60 A load uses a 400 ns linear ramp per edge. The slope magnitude is 75 A/µs. At 40 pH shared inductance the edge voltage is 3 mV, down from 12 mV for 100 ns. This first-order estimate does not include resonance. The slower edge by itself has little effect on the later droop or crest. For instance, at 160 nH and four phases, even immediate low-side conduction would shed 30 A in about 1.5 µs. With a 400 ns load ramp the ideal excess charge is ½ × 30 A × (1.5 − 0.4) µs = 16.5 µC. The actual controller and distribution network determine the voltage.

[Core_bank.csv](Core_bank.csv) compares the same high-line case at 6.3 V, 471 kHz, 120% L, 90% polymer capacitance, half specified polymer ESR, 0.39 nH sense inductance, +2% shunt, −1% compensation resistor, +5% pole capacitor and −5% series capacitor. The release offset is 0.175 of a phase period. The old and new ceramics are evaluated at 6.9 and 100 µF, respectively. Both use 3 mΩ. The dwell is 210 cycles, approximately 446 µs, followed by 90 cycles for recovery. The reference bank reaches 48.54 mVpp, a newly found miss. Removing six polymers alone reaches 62.50 mVpp. The fitted bank reaches 46.15 mVpp in that comparison. See [the 32 extended pulses](../Audit/4_dwell.csv) for the complete dwell subset. Its largest excursion is 46.38 mVpp. A second set of [480-cycle half-load dwells](../Audit/4_settled.csv) reaches 46.49 mVpp, which governs the summary. The maximum includes ripple.

A rejected 6 + 20 trial at 2.80 kΩ, 33 nF and 620 pF gave 45.93 mVpp after 67 cycles with the same +2% shunt. The longer dwell raises this to 50.57 mVpp. A return step before full recovery can conceal the negative excursion. [Core_20_trials.csv](Core_20_trials.csv) is an earlier short-dwell comparison with −2% shunt. It also records the 48.35 mVpp miss at the first 2.61 kΩ setting. Historical trades are excluded from the final WCA.

### Stability and effective capacitance

[Core_cap_stability.csv](Core_cap_stability.csv) compares the candidates with the final compensator. The critical comparison uses 5.7 V, half load, 471 kHz, 72% L, 110% polymer C, full polymer ESR, +1% compensation resistor, −5% pole capacitor, +5% series capacitor, −2% shunt and 0.21 nH shunt ESL. At 100 µF effective ceramic capacitance with 0.7 mΩ and 0.5 nH, 5 + 24 gives 5.66 dB, 6 + 20 gives 5.72 dB and 6 + 24 gives 6.42 dB. The 6 + 24 choice is the smallest tested bank in this set to clear 6 dB at that setting. Different compensation or placement may change the ranking.

The Murata 1206 is a commercial evaluation candidate, 2.5 V X6S ±20%. The [Murata characteristic sheet](https://www.farnell.com/datasheets/2867876.pdf) provides separate typical DC-bias and AC-amplitude curves. They do not establish a simultaneous lower bound at low excitation, 0.8 V bias, aging and 80 °C. The application model assumes 150 µF per part, 3 mΩ and 0.7 nH. For the adverse envelope require at least 100 µF per part in circuit. At 80 µF a stability probe falls to 5.39 dB. The 264 µF point explores nameplate plus tolerance. The 0.7–3 mΩ and 0.5–1 nH ranges are sensitivity assumptions. Characterize the actual mounted bank and reject it or retune if outside the modeled envelope. Verify cracking risk, screening, environmental qualification, source impedance and fault energy with parts engineering. The 60% ceramic voltage screen gives 1.50 V. It does not confer flight approval.

The Studio model places the two arrays at one electrical node. The via columns add signed L·di/dt during each ramp and recompute the extrema. They neglect resonance, path resistance, current sharing and package impedance. Extract the regulator, board, local decoupling and package together. The independent SIMPLIS benches use nominal-equivalent capacitors and different pulse timing. Repeat the long dwell in SIMPLIS and on the bench after checking convergence.

## 1.0 V on U2

Fit two T541X477K006AH6730 ±10% polymers and two 10 µF ceramics. Set the 1.0 V network to 4.02 kΩ, 91 nF and 270 pF. [The U2 trade](../../1V0_choice.md) compares the original single part and the 330 µF alternative. See the [KEMET data sheet](https://content.kemet.com/datasheets/KEM_T2077_T540-541.pdf) for ordering codes. Verify the exact K codes, screening and lot availability before release.
