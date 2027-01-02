# VPX power design and audit • Revision 22

Open **[Start_here.html](Start_here.html)** locally with all folders together. It links the eight output reports, two clock designs, editable models and searchable parts list. The 0.6 V DDR termination interface remains deferred. The two U2 rails share a package and schematic.

**Hardware release is on hold.** The package contains logical schematics, placement estimates, model results and verification benches. PCB routing, assembly drawings, simulator convergence and hardware correlation remain open. Read the [release findings](Audit/Findings.md) before layout or part release.

## Design decision

The 0.8 V, four-phase output still supplies 60 A. The maximum change is **20 A in 400 ns** in either direction. At 50 A/µs, the modeled worst pulse reaches **45.70 mVpp at the capacitor bank** against a 48 mVpp limit, including ripple. The nominal 60 → 40 → 60 A pulse is 30.64 mVpp with restoration after 95 cycles. The separate 100-cycle run reaches 30.65 mVpp. The largest event occurs with the rail already enabled at zero load. A 40 pH shared path estimate raises the span to 49.70 mVpp. The processor pad requirement remains open.

Fit twelve T541X687K004AH6730 capacitors in parallel, totaling 8.16 mF nominal. There are no ceramic capacitors on the converter output. Input and bias bypass components remain in place. The single active compensation network uses 4.42 kΩ, 10 nF and 510 pF. Crossover is 59.96 kHz at 500 kHz per phase. Keep the 1.0 V output at [two 470 µF T541s](Trades/1V0_choice.md).

Area takes priority, followed by efficiency. The selected four AE541PYA161MSH inductors and eight EPC7050PCSH switches fit the estimated 67 × 84 mm core block. The [inductor comparison](Trades/Magnetics/README.md) includes the AE613PMM alternative. The [bank comparison](Trades/Banks.md) shows why removing 18 positions saves no block area under the current packing assumptions. Total placement allowance is 208.25 cm². The external sequencer starts the 6 V bus first, then enables one rail at a time.

## Reading order

1. **VPX_Converter_Audit_v22.pdf** contains the system review, eight converter chapters, a DDR interface note, schematic drawings, clock review and architecture. Each output has a standalone PDF in **Reports**.
2. **VPX_Power_Architecture_v22.pdf** shows supply, telemetry, enable and synchronization interfaces. Keep internal nets local to each design. Only the named interfaces cross projects. **Clocks** includes the angle search and the clock generator projects.
3. **Hardware** contains editable KiCad sheets, libraries, netlist XML, PDF exports, ERC logs, BOM, all pin assignments and placement data. A zero quantity reserves an unpopulated position. Power shunt symbols are logical. Use **Parts/Kelvin_routing.csv** for split sense connections.
4. **Parts** contains the EPC Space and JANSH screen, shunt ordering and stress decisions, Kelvin connections, reference-level derating and bus loss details. Read **Device_review.md** alongside the audit. Check clock parts separately in **Clocks/Clock_stress.csv**. Procurement codes are engineering choices subject to screening, documentation, lot and availability confirmation.
5. **Studio** contains Converter Studio 13.10, nominal .cstudio designs, and the time and loop data for each plot. Open the HTML application locally, then load a .cstudio file. The nominal designs are analytical equivalents. The numeric 6 V transient field is retained for the application schema. No 6 V load-step limit is enforced in this review.
6. **SIMPLIS** contains all 30 .sxsch and .net pairs. Read its README and SIMPLIS_index.csv. Start with **Renesas/POP** and the **TI/POP** files ending in **TI_RevA_POP.sxsch**. Startup tests intentionally use transient analysis. No SIMPLIS run was performed. PhaseTrial and Locked_POP cases are diagnostic.
7. **Rail_summary.csv** and **Audit** contain only electrical requirement and stability metrics plus internal variables needed for traceability. **System_power.csv** excludes the intermediate output from final power. **Trades** keeps earlier trials separate from the selected assembly.

## Interpreting the calculations

The [rail summary](Rail_summary.csv) contains 2,752 dedicated loop cases and 914 pulses. IDs 0 through 7 correspond to 6V_IBC, 3V3, 2V5, 1V2, 0V8, 1V8, 1V0 and 0V9. The prefix in Audit identifies each rail.

- Files ending in loops, joined and expanded_loops cover dedicated stability cases. The remaining numbered files contain load pulses with loop metrics at their bias points. The standard pulse starts at full load and returns after a release of 50% of rated current, except for the 20 A core change. The bus pulse is diagnostic. The core has a 400 ns edge and every other rail uses 2 µs. Each limit applies to one waveform. Separate positive and negative extrema can come from different runs.
- For the core, [the extended analysis](Transient/README.md) includes both directions, light load, independent edge offsets, holds up to 480.125 switching cycles and assumed 1–2 nH branch ESL. Each normalized record in 4_extended and 4_expanded_loops identifies its source CSV and row. These 350 additional pulses and 896 dedicated loop cases are included in the totals. The 1.0 V rail also has a long hold in 6_settled.
- The three TPS7H4104-SP designs use their fitted divider setpoints of 1.80587, 1.00333 and 0.90301 V for the Studio plant. Ripple and pulse limits use the nominal rail voltage.
- Nominal cases use corner −1. The four discrete-controller endpoints use sense gains 8.5, 7.5, 7.5 and 8.5, ramp coefficients 0.15, 0.065, 0.065 and 0.15, and delays of 65, 65, 35 and 35 ns. The total amplifier transconductance alternates between 2.5 and 4.5 mS. TI cases alternate between 1.029 and 2.63 mS per channel with power-stage gains 5.78, 10.46, 10.46 and 5.78 A/V. The 12 V source is fixed. The intermediate input range is 5.7–6.3 V.
- Study files phase, sense, esr and channel examine timing, shunt inductance, polymer ESR and hot switch resistance. TI ripple takes the larger of the Studio and independent Fourier estimates. The sensitivity grid samples combinations of assumptions. It does not bound all component variation, radiation or temperature effects.
- NC means the return ratio has no detected −180° crossing in the search band. A finite gain margin is reported only at measured crossings in the model. [The 1.2 V gain sweep](Audit/1V2_gain.csv) tracks pole magnitude up to twice the initial loop gain.
- The calculation adapter runs the packaged Studio engine in memory, retains detailed sampling to 640 cycles, raises the refinement allowance and skips unused plotting operations. The calculated peak search and the data points in saved waveforms are checked separately. See Audit/Delivery_checks.csv. Project-specific switching decks use another adapter. A standard application export will omit bench edits.
- Comparisons in Trades/History are superseded. In particular, the Rev 21 screening uses the former 30 A step. The current pass criteria and traces are in Audit, Studio and Transient.

## Reproduction

Use a working copy. These commands replace generated files. The verified environment used Python 3.11 or later with NumPy, SciPy, PyMuPDF, ReportLab and DejaVu Sans plus Inter fonts, Node.js and KiCad CLI 10. Run with assertions enabled from the VPX folder. The main solve uses eight workers and accepts optional rail IDs. Recompute the supplemental cases before rebuilding the summaries.

```bash
cd Calculations
python3 -B design.py
python3 -B solve.py
python3 -B settle.py
node gain.cjs
cd ..
python3 -B Transient/Calculations/batch.py
python3 -B Transient/Calculations/check.py
python3 -B Calculations/merge_core.py
python3 -B Trades/TI_hot_ripple.py
python3 -B Parts/renesas_power.py
python3 -B Parts/audit_devices.py
python3 -B Parts/check_connections.py
python3 -B Parts/check_ti.py
python3 -B Calculations/ti_loss.py
python3 -B Calculations/placement.py
python3 -B Trades/Magnetics/compare.py
python3 -B Clocks/verify_clocks.py --hardware
python3 -B Clocks/clock_parts.py
python3 -B Clocks/clock_report.py
cd SIMPLIS
node build.cjs
python3 -B ti.py
python3 -B audit.py
python3 -B decoder_check.py
python3 -B phase_check.py test
cd ..
python3 -B Calculations/ledger.py
python3 -B Clocks/architecture.py
python3 -B Calculations/reports.py
python3 -B Calculations/index.py
python3 -B Calculations/verify.py
```

Regenerate the KiCad ERC, PDF and XML exports if the schematics change. See [clock instructions](Clocks/README.md) for detailed clock regeneration and [switching benches](SIMPLIS/README.md) for the light-load netlist generator. Review the design-specific report text after any change in assumptions. Verify the original distribution from the unmodified VPX folder with `sha256sum -c SHA256.txt`.
