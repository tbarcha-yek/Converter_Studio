# 0.8 V processor supply • 20 A step audit

This directory evaluates the chosen 12 × 680 µF T541 bank without output ceramics, using 4.42 kΩ, 10 nF and 510 pF at COMP. The rail is still rated for 60 A. A 20 A change in 400 ns gives a 50 A/µs commanded slew in either direction. The 48 mV peak-to-peak requirement includes switching ripple and both edges of one pulse. The separate steady-state ripple limit is 16 mV peak to peak. The screening criteria also include 45° phase margin, 6 dB gain margin and closed-loop pole magnitude below one.

## Reproduction

Run from this folder with Python 3 and Node.js. The calculation uses the neighboring Studio/Converter_Studio_13_10.html from the VPX package. No third-party Python modules or Node packages are needed. To limit CPU use, set WORKERS between 1 and 8. The default is 8. The first command regenerates the result files.

```sh
python3 Calculations/batch.py
python3 Calculations/check.py
```

Supply one or more group names to batch.py to repeat a subset. For example, `python3 Calculations/batch.py key` recalculates the nominal release, representative adverse events and the long hold. The Node adapter retains periodic waveforms, increases peak refinement, keeps detailed samples out to 640 cycles and skips two unused postprocessing curves. It checks the Studio design round trip and uses the same nonlinear time integration as the packaged Studio app. The results are model outputs. Run the separate SIMPLIS benches and verify the assembled hardware before relying on absolute margins.

## Scope and timing

The input is a stiff 6 V nominal source. The four phases are equally spaced at a nominal 500 kHz per phase. The controller is represented by the Studio synchronous peak-current terminal model. Hardware synchronization, start-up, nonideal gate drive, part-to-part phase mismatch and interaction with the upstream converter need separate checks.

The initial DC load is a resistor of 0.8 V divided by load_A. For zero-load operation, Studio uses 1 MΩ. A current source ramps by the signed 20 A increment and later returns to zero. target_A is the nominal current immediately after the commanded change. The resistive portion varies with voltage, so the actual loading differs from an ideal constant-current load. The zero-load case starts from a settled, enabled converter with forced synchronous switching. It permits negative phase current. Validate current reversal, mode behavior and protection at low load. The current estimates appear separately in phase_current.csv.

In the source tables, release and restore specify the first and second edge offsets as fractions of one interleaved interval. The first edge can be a load increase or decrease. Multiply hold_clocks by 1000/F_kHz to obtain the start of the second edge in microseconds after the first. Both ramps last 0.4 µs. The nominal run starts on a clock edge and returns after 100 per-phase cycles. Offset cases vary both edge positions. The run also includes long holds around 480 cycles and a finer timing sweep around the largest excursions. Cases are deterministic, with intentional repeats between groups.

Output capacitor ESR and ESL are per part. The 1, 1.5 and 2 nH values model individual capacitor branches, including local mounting. The base model assumes a single output node, no separate common path impedance, no processor bypass credit and no distributed plane or package effects. Each additional 10 pH common path can add 0.5 mV per edge when it carries the entire commanded slope. The ind10, ind20 and ind40 columns estimate the resulting pulse spans in mVpp by superimposing the signed path voltage on sampled edge intervals and finding the extrema again. The overlay omits feedback interaction, mutual inductance, resistance, resonances and actual package current distribution. It is a sensitivity calculation. Verify at the processor pads as well as at the converter bank.

## Inputs and results

The nominal SI values are in Calculations/core.json. Calculations/screen.cjs defines the exact corner pairings and pulse schedule. Non-nominal runs use winding DCR of 0.83 mΩ × 1.393. The loop grid covers 5.7/6.3 V, 471/537 kHz, 0.72/1.20 times phase L, 0.9/1.1 times capacitance and 2.5/5 mΩ per capacitor. Four paired controller cases combine the following parameters.

| Index | Effective gm, mS | Sense gain, V/V | Ramp parameter | Delay, ns |
|---|---:|---:|---:|---:|
| −1 nominal | 3.57 | 8 | 0.098 | 45 |
| 0 | 2.5 | 8.5 | 0.150 | 65 |
| 1 | 4.5 | 7.5 | 0.065 | 65 |
| 2 | 2.5 | 7.5 | 0.065 | 35 |
| 3 | 4.5 | 8.5 | 0.150 | 35 |

The controller values are grouped engineering samples. R, Cs_nF and Cp_pF are nameplate values. Indices 0 and 2 apply −1% compensation resistance. Indices 1 and 3 apply +1%. The CS_factor and CP_factor columns apply to the two compensation capacitors. Rsh_mohm and Lsh_nH describe the Kelvin shunt. The transient analyses use the initial operating point for the loop and ripple fields. Separate operating points test both DC levels.

| Source CSV | Loop-only rows | Pulses | Scope |
|---|---:|---:|---|
| key.csv | 0 | 8 | Nominal, adverse and long-dwell reference pulses |
| corners.csv | 576 | 0 | 20, 40 and 60 A grids plus shunt and compensation interactions at 20 A |
| passive0.csv | 192 | 0 | Shunt and compensation sensitivity at zero load |
| light.csv | 128 | 88 | Zero-load grid, rising tests, partial-load releases and timing sensitivity |
| phase.csv | 0 | 60 | Matched PWM offsets and long dwell |
| lines.csv | 0 | 128 | Line, clock, L, controller, ESR and ESL stress |
| timing.csv | 0 | 66 | Independent PWM offsets and intermediate ESR values |

Run check.py to regenerate limits.csv, phase_current.csv and extremes.csv. Limits are evaluated at the bank. Maxima by starting load or branch ESL reflect different sample sets. The separate_extrema_mVpp field combines positive and negative extrema from possibly different pulses. It is reported separately from the single-pulse maximum. The extremes.csv source_row values count the header as row 1. A complete transient flag means no implemented limit, trip or incomplete calculation was detected. The summary flags missing gain-margin crossings, instability, pulse skipping and incomplete pulses.

The raw traces nominal.csv, edge_*.csv, up_*.csv, low_*.csv and settled.csv use microseconds relative to the first edge and absolute output millivolts. They retain detailed edge samples and a subset of other samples. The check script compares each saved span with the full-resolution calculation. The file loop_C.csv and 0V8.cstudio describe the nominal design. None of these sample sets guarantees the continuous worst case or qualification.

## Interpreting the route budget

A conservative peak-to-peak allowance for the pure shared inductance overlay is twice the magnitude of one edge contribution, or 0.10 mV/pH. The largest sampled bank span is about 45.70 mVpp, leaving 2.30 mVpp for all additional effects. Assigning that entire residual to shared inductance would consume the margin at roughly 23 pH. This sensitivity bound applies to the prescribed ramp. Extract the board interconnect and processor bypass paths to determine the actual inductance and current division. Any remaining resistance, changes in ESR, bandwidth limits or phase mismatch can further affect the pad voltage.
