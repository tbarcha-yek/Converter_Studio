# Converter Studio projects

Open the standalone HTML file in a browser. Choose **Examples** or use **Open** to select a project from this folder. Each design opens in Circuit with a selected component. Studio recalculates its current operating point. Check the revision, input voltage and load before comparing runs.

| Project | Revision | Input | Load | Frequency | Inspect |
| --- | --- | ---: | ---: | ---: | --- |
| [01_Buck_200kHz.cstudio](01_Buck_200kHz.cstudio) | `6F3127C5` | 9 V | 5 A | 200 kHz | Buck converter |
| [02_Buck_TwoPhase.cstudio](02_Buck_TwoPhase.cstudio) | `B85C6A8F` | 12 V | 5 A | 495.327 kHz | ISL73847SEH with 4 mΩ DCR and a 20 mΩ shunt per phase |
| [03_Forward_Direct.cstudio](03_Forward_Direct.cstudio) | `BFE69292` | 22 V | 10 A | 200 kHz | Two-switch forward converter |
| [04_Forward_CT_SR.cstudio](04_Forward_CT_SR.cstudio) | `A83278FE` | 22 V | 10 A | 200 kHz | Two-switch forward with 1:100 CT and synchronous rectification |
| [05_PushPull_CenterTap.cstudio](05_PushPull_CenterTap.cstudio) | `C0B803AC` | 22 V | 10 A | 200 kHz | Push-pull with center-tapped secondary |
| [06_Buck_SecondLC.cstudio](06_Buck_SecondLC.cstudio) | `5E8599E7` | 11 V | 5 A | 50 kHz | The same with a second filter stage |
| [07_ActiveClamp_SecondLC.cstudio](07_ActiveClamp_SecondLC.cstudio) | `DFB502EC` | 22 V | 10 A | 200 kHz | Active-clamp forward with second LC stage |
| [08_Buck_FourPhase_DCR.cstudio](08_Buck_FourPhase_DCR.cstudio) | `CB91F58A` | 6 V | 60 A | 500 kHz | Four phases with 1 mΩ DCR and a 2 mΩ shunt per phase |

Frequency is the fitted switching clock. Project 05 alternates QA and QB, so each primary switch repeats every two clock cycles. Project 02 targets 5 V and 500 kHz. The fitted divider and oscillator give 4.9986 V and 495.327 kHz. With equal sharing, 2.5 A gives 10 mV of winding drop plus 50 mV across each shunt.

## Start with the Renesas examples

For projects 02 and 08 use **SIMPLIS** and **Compare Renesas loop**. The signed ratio is −OUT/FBT. In project 08, use the Changes pane to compare the 1 mΩ DCR design to its zero-DCR baseline. The example DCR and shunt values illustrate the effect on regulation and losses. Enter actual hot winding resistance for a hardware design. See the kit for startup and loop examples.

## Start with the single-phase buck

Open project 01, select **A** on the circuit and choose **SIMPLIS → Compare loop (Tm)**. The 9 V, 5 A design uses 0.15 V/A sensing and a 250 mV ramp. Select the buffered Studio reference for a signed, isolated command comparison. The saved sweep extends from 40 Hz to 180 kHz.

| Analytical quantity | Expected reading for project 01 |
| --- | --- |
| Injected loop Tm, falling crossover and phase margin | 18.784 kHz and 78.19° |
| Voltage loop Tv, falling crossover and phase margin | 18.839 kHz and 78.90° |
| Bode gain margin of Tm | 13.9395 dB at 99.1518 kHz |
| Sampled gain margin | 12.5700 dB at 100 kHz |

For a SIMPLIS Bode plot, compare the **Tm Bode gain margin** at the phase crossing. The dashboard sampled margin answers a different question. It estimates how far the compensator gain can rise before the periodic orbit loses stability. The two readings can differ even with the same components and operating point.

The archived example is useful for nominal correlation. The default tolerance search found a negative sampled gain margin at a tested corner. It is not a qualified hardware reference.

## Verify the generic Tm comparison in SIMPLIS on Windows

1. For the physical layout, choose **Studio model** under **SIMPLIS**. Inspect projects 03 and 04 with **Two switches and reset diodes**. Check the current amplifier input in the primary branch of 03. In 04, follow the 1:100 current transformer through its burden and reset network. Q1 and Q2 share their primary command. In project 04, QF turns on 20 ns before the primary pair and QW turns on 20 ns after primary turn-off.
2. Choose **Studio · buffered reference · A only** and **Compare loop (Tm)** for the command measurement with signed ratio −VCA/VC. This is now the main export selection. The comparison uses discrete capacitor branches and the equivalent reset model where applicable.
3. Choose **Save comparison .sxsch** and open the downloaded schematic in your licensed SIMPLIS installation.
4. Check that the periodic operating point (POP) converges. Inspect the output voltage, current waveforms and gate timing. Check the AC sweep for warnings and confirm the frequency range covers the crossing of interest. The push-pull comparison uses frequencies below half the switching clock.
5. Export a single loop trace with three numeric columns in this order — Hz, gain in dB and phase in degrees. Use unique positive frequencies. In **Compare loop (Tm)** choose the trace and select **Signed T · −VCA/VC** for the comparison sheet. **Raw return · 0° critical** applies to an unshifted return measured at the same injection point. Changing the phase convention cannot correct a different injection point. Use **Save differences** to review deviations at the imported frequencies.

