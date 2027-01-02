# Power devices and current sensing

This engineering review covers the five ISL73847SEH converters. TI's TPS7H4104-SP channels have internal switching and current sensing, so those three outputs require no external GaN pair or inductor shunt. See the TI power tables for their channel and package allocations. The component and fault screens here are separate from the requirements and stability WCA.

**The selected parts are candidates for evaluation.** Release requires resolution of GaN gate derating, radiation and production data, repetitive shunt stress, short-circuit energy, gate drive and installed thermal margins. None of the catalog entries establishes flight acceptance or stock for a particular order.

## Selected switch pairs

| Converter | HS and LS in every phase | FETs | Current shunt per phase | Shunts |
|---|---|---:|---|---:|
| 6 V intermediate bus | EPC7066PCSH | 4 | VMP-R005-0.5-PMT | 2 |
| 3.3 V | EPC7066PCSH | 4 | SMT-R004-1.0-PW | 2 |
| 2.5 V | EPC7066PCSH | 4 | 303415-0R006-DBW | 2 |
| 1.2 V | EPC7066PCSH | 4 | SMT-R004-1.0-PW | 2 |
| 0.8 V | EPC7050PCSH | 8 | 303416-0R002-DBW | 4 |

[EPC Space's device list](https://epc.space/products/rad-hard-gan-hemts/) is transcribed into [EPC_screen.csv](EPC_screen.csv). It covers all 23 active or preferred Space entries and 18 JANSH entries from the separate QPL table. The TXV variant is included to distinguish its grade. Developmental suffixes are excluded. JANSH and EPC Space part numbers can refer to the same base design under different procurement controls. Verify current qualification status, screening flow, radiation reports and lot traceability with EPC and the project parts board.

The first pass compares package body area and conservatively screens current against the phase peak at 75% of listed continuous current. The 3.2 × 2.7 mm LCC has only a 1 A rating. Larger families offer less favorable conduction resistance. The compact [EPC7065PCSH](https://epc.space/documents/datasheets/EPC7065PCSH-datasheet.pdf) remains labeled preliminary on its October 2026 sheet. The [EPC7002ASH](https://epc.space/documents/datasheets/EPC7002ASH-datasheet.pdf) offers low charge but no body area saving, 28 mΩ maximum and 11.25 A after the current screen. This leaves insufficient upper trip headroom, including in high-side service.

[EPC_comparison.csv](EPC_comparison.csv) compares each selected pair against same-size alternatives, including mixed pairs. Both PQFN-C candidates use 21.78 mm² of nominal package body per phase. Board estimates use the larger BOM placement envelopes. The production data control resistance and charge calculations.

| Source, production revision | VDS used for design | RDS(on) typical / maximum at 5 V, 25 °C | Typical Qg high / synchronous | Typical Qoss |
|---|---:|---:|---:|---:|
| [EPC7066PCSH](https://epc.space/documents/datasheets/EPC7066PCSH-datasheet.pdf), 1.0, 18 Aug 2026 | 25 V | 0.41 / 0.50 mΩ | 34 / 32 nC | 26 nC at 12 V |
| [EPC7050PCSH](https://epc.space/documents/datasheets/EPC7050PCSH-datasheet.pdf), 1.2, 19 Oct 2026 | 15 V pending reconciliation | 0.32 / 0.35 mΩ | 26 / 24 nC | 19 nC at 9 V |

The EPC7050PCSH production sheet gives 18 V with an unresolved breakdown test current on page 2. The catalog gives 15 V and different resistance and charge. The lower voltage fixes the project limit at 11.25 V after derating. This excludes the part on either side of the 12 V bridges. On the 6 V-fed core, the 7050 reduces conduction and gate energy together by about 0.24 W across four phases versus the 7066 at nominal current and 25 °C. That comparison omits overlap, Qoss and the driver regulator. The 7066 catalog also disagrees with its production sheet. Its page 3 radiation table includes 40 V and 80 V entries above the device rating. Obtain corrected evidence before allocating radiation margin. The selected PCSH parts carry EPC Space designations. No JANSH approval is assumed for either part.

## Derating and gate drive

[NASA EEE-INST-002 with Addendum 1](https://nepp.nasa.gov/docuploads/FFB52B88-36AE-4378-A05B2C084B5EE2CC/EEE-INST-002_add1.pdf) gives the applicable generic factors. [GaN_drive.csv](GaN_drive.csv) lists the numerical screens, including the two possible voltage interpretations.

- S1 Table 4, PDF page 271, gives general transistor factors of 0.60 power, 0.75 current and voltage, and 0.80 junction temperature. The temperature note further caps the 150 °C devices at 110 °C. Both carry a nominal 101 A rating. The 75.75 A screen still requires pulse, package and thermal validation. No standalone guaranteed dissipation rating was inferred from package thermal resistance. Apply the power factor to the demonstrated installed capability.
- With a 2.5 V negative switch-node excursion, the high-side drain limits leave 4.25 V on the 12 V bridges and 2.45 V on the core before ringing. Include bus tolerance, startup and all transients within the limit. The driver can set a tighter constraint. At the 86 MeV·cm²/mg test conditions its positive PHS and BOOT limits leave just 1.50 and 1.39 V on a nominal 12 V bridge before ringing. These are radiation test boundaries. The recommended positive operating PHS maximum is 13.2 V. Confirm both positive and negative excursions at the pins.
- S1 has no explicit GaN gate row. Applying the MOSFET factor of 0.60 to +6/−4 V yields +3.6/−2.4 V. The general 0.75 voltage factor gives +4.5/−3 V. The 4.992 V drive exceeds both positive screens. [EPC's GaN derating guidance](https://epc.space/documents/downloads/Derating.pdf) calls for above 4.2 V on the conducting gate. Obtain a documented project disposition and verify dynamic VGS at both devices. Reducing drive to 3.6 V would invalidate the selected on-resistance data.
- M3 Table 4, page 201, gives the linear IC screen of 0.80 for supply, output current and clock, 0.75 for power and operating junction temperature, plus the smaller of 110 °C and the manufacturer's maximum less 40 °C. Observe recommended ranges, the 0.90 regulator differential rule and the low-voltage note where applicable. For the Renesas devices, 12 V and 6.3 V are within 0.8 × 20 V absolute VDD and the specified operating ranges. The highest PWM rate of 537 kHz is below 0.8 × 1.5 MHz. Derating a specific hybrid instead requires the M2 case limit on page 184, min(0.75 × maximum rated case temperature, 80 °C), and application review.
- The [ISL73041SEH](https://www.renesas.com/en/document/dst/isl73041seh-datasheet) sections 3 and 6 give driver test points and bootstrap guidance. The 31.6 kΩ / 10 kΩ divider with 0.1% resistors and reference limits gives 4.935–5.050 V. The wider 4.88–5.11 V study span is an assumption using nearby regulator endpoints. Verify dropout and regulation at 5.7 V bias. Compare estimated PVCC load with 80% of the 150 mA test load only as a design screen.
- [Gate_resistors.csv](Gate_resistors.csv) retains UGH, UGL, LGH and LGL at 1.8, 0.68, 0.75 and 0.33 Ω. Effective driver resistances extrapolated from small-current data and 0.1 Ω internal gate resistance predict peaks above 80% of the corresponding typical 2/4/4/8 A values. These are estimates, with no guaranteed peak limit inferred. The bench option of 3.3, 1.8, 1.8 and 0.82 Ω requires fresh deadtime, Miller turn-on, slew, switching loss and fault checks. For the 0.25 W pulse resistors, the 0.10 W mean screen assumes 70/170 °C rating/zero-power temperatures. Check repetitive pulse energy on the final part.
- The nominal 330 nF bootstrap must support the 39 nC gate allowance, 650 µA boot load, 800 Ω bleed and 4 mA leakage assumption. The 39 nC allowance is a proxy for the 7050. The periodic discharge estimate includes incomplete recharge through 1.45 Ω, with 100 ns removed from the available off interval. At 220 nF effective, the 6 V converter exceeds the 5% planning target of 244 mV. The BOM applies at least 250 nF effective across all five designs. Verify PVCC capacitance at least ten times the actual bootstrap capacitance. Check the 32 refresh pulses, UVLO, PHS charge window and leakage during startup and recovery. The idealized 100 ns per pulse calculation assumes every pulse charges the capacitor.

## Shunts, temperature and current protection

[Shunts.csv](Shunts.csv) lists ratings, ordering controls, mounting envelopes, RMS heating and peak voltage separately. Order screened parts with supporting records.

| Component source | Ordering control | Rating | Derated power at 80 °C |
|---|---|---:|---:|
| [VMP 2010](https://www.isabellenhuette.com/hubfs/Files/Data-sheets/25005-VMP.pdf), 5 mΩ, 0.5% | DLA 25005-0R005DT, space level T | 1.5 W | 0.60 W |
| [SMT-PW](https://www.isabellenhuette.com/hubfs/Files/Data-sheets/SMT-PW.pdf), 4 mΩ, 1% | ESCC 400102706R004F | 3 W | 1.50 W |
| [VPG 303415](https://vpgfoilresistors.com/products/current-sense-resistors/303415/datasheet), 6 mΩ, 0.5% | VPG 16466-EN, Level 1 test flow | 1 W | 0.40 W |
| [VPG 303416](https://vpgfoilresistors.com/products/current-sense-resistors/303416/datasheet), 2 mΩ, 0.5% | VPG 16466-EN, Level 1 test flow | 3 W | 1.20 W |

The VPG numbers are constructed from Figure 3 with D tolerance, B tin-lead finish and W packing. Confirm exact ordering strings and destructive lot tests before purchase. Exclude U prototypes. The earlier 303144 and 303145 series are covered by [VPG's discontinuation notice](https://vpgfoilresistors.com/attachment/get/8820/669378c97ef11353714027-VPG-FR-PCN-006_2022.pdf).

R2 Table 4, PDF page 256, uses the “Others” factor 0.50. Hold half nameplate through the manufacturer's rated-power temperature T1. Reduce linearly to zero at T2 = T1 + 0.5(T3 − T1). For VPG use 70 °C ambient and 170 °C zero. For VMP use 70 °C and provisionally take the upper operating temperature of 170 °C as T3 pending confirmation. For SMT use 130 °C terminal and 170 °C zero. Verify actual terminal, local ambient and board temperatures separately. A baseplate at 80 °C does not establish these conditions.

Each RMS power is below its provisional allowance. The maximum regular applied voltage is the lower of 80% of an applicable voltage rating and √(Pder × R). The 6 V, 2.5 V and 0.8 V peak values exceed the latter ceiling. Do not release them on RMS heating alone. Obtain a repetitive-waveform disposition and verify overload and fault energy for all five rails. Confirm the manufacturer's voltage and temperature basis even for the two rails inside the calculated ceiling.

[Current_limits.csv](Current_limits.csv) uses the [ISL73847SEH](https://www.renesas.com/en/document/dst/isl73847seh-datasheet) sharing and protection limits. For each heavy phase add 4 mV/R to the mean plus opposite resistance drifts. A further 10% pair imbalance is assumed on the core. Resistance envelopes of ±1.5%, ±2.5% and ±2% for VMP, SMT and VPG are engineering allowances including initial variation. Validate drift, radiation and thermoelectric errors for the purchased lots. The hot calculation uses minimum L and clock, maximum line, winding resistance, two deadtime intervals and a 2.5 V reverse drop. It takes the larger of the triangle estimate and the integrated piecewise waveform for peak and RMS. The operating peak includes a full-load capacitor charging case and the available simulated peaks plus sharing offset. External enables are staggered across converters.

The selected 10 Ω filters nominally match Lsh/R assuming 0.30 nH. The script solves the periodic filter error for 0.21–0.39 nH, ±1% resistor and ±5% capacitor limits. Extract actual ESL, solder and sense traces before relying on the margin to 67.5 mV. Peak limiting at 67.5–82.5 mV is distinct from the separate 90–110 mV overcurrent and −84 to −60 mV reverse thresholds. The 2 mΩ core has a static upper limiting threshold of 42.09 A against a 38 A shunt rating. The other rails require attention where upper thresholds exceed an inductor knee. Check delay, saturation, energy and repetitive hiccup. These thresholds alone cannot ensure survival.

## Area options kept out of the fitted BOM

[Shunt_alternates.csv](Shunt_alternates.csv) compares exact nominal equivalents made from [DLA 25004 VMK space level T](https://www.isabellenhuette.com/hubfs/Files/Data-sheets/25004-VMK.pdf) parts. The table distinguishes body dimensions, land envelopes and estimated placement envelopes with 1 mm added to both axes. The single-shunt design preserves straightforward sensing. Evaluate parallel arrays on a routed coupon before taking area credit.

- Keep the 6 V single VMP for area. If repetitive peak qualification fails, [VMS-R005-0.5-PMT](https://www.isabellenhuette.com/hubfs/Files/Data-sheets/25006-VMS.pdf), 25006-0R005DT, offers a 2 W nameplate and provisional 0.80 W allowance.
- On 2.5 V, two VMK-R012-0.5-PMT parts per phase save about 24 mm² across the converter. On each 4 mΩ rail, three per phase save about 12 mm².
- On 0.8 V, five VMK-R010-0.5-PMT parts per phase save about 226 mm² but leave essentially no instantaneous branch margin at 0.30 W. Six VMK-R012-0.5-PMT per phase would save about 171 mm² and reduce the calculated peak branch power by one sixth. A lower-count option is two SMT-R004-1.0-PW per phase, saving 122 mm² and adding four components. Each branch would reach about 21.15 A at 82.5 mV with −2.5% resistance, versus its 27 A rating. The higher OCP threshold still needs a fault review.
- Parallel alternatives change ESL, branch balance, TCR, failure response, heat density and Kelvin routing. The single 2.5 mΩ VPG 303416 concept is a special quotation for fault comparison only. Its nominal-value static limit range including ±2% drift would be 26.47–33.67 A. Repeat the nuisance-trip and stability checks and retune the filter if changing resistance.

## Wiring and power verification

[Connection_audit.csv](Connection_audit.csv) checks logical XML net assignments and BOM values. [Kelvin_routing.csv](Kelvin_routing.csv) maps every shunt to its power and sense pads. The schematic currently represents each resistor with two logical nets. For VPG parts split out E1 and E2 as separate sense paths using Figure 2 of 16466-EN. For two-terminal parts take each sense trace at the corresponding metallization. Keep sense returns out of load copper. This check does not cover actual footprints, copper geometry or coupling.

For the core, use two external 1 MHz SYNC-I clocks 180° apart. That is 500 ns and one quarter of the 500 kHz phase period. The intended switching sequence is 1, 3, 2, 4 at 0°, 90°, 180°, 270°, subject to divide-by-two startup state. Confirm the actual waveforms over resets and resynchronization. Renesas section 5.2.3 and Figures 45–49 distinguish this from a direct leader SYNC-O delay at 1 MHz switching. The leader and follower share COMP, VFB−, DROOP and linked FLT. The follower VFB+ is tied to DROOP. The [EV3Z manual, section on droop](https://www.renesas.com/en/document/mat/isl73847sehev3z-evaluation-board-manual) uses JP10 and JP11 to short both droop resistors in zero-droop operation. Keep R565 fitted and check sharing and circulation during startup.

[Power.csv](Power.csv) is the rail budget. [Power_breakdown.csv](Power_breakdown.csv) contains all cases. Total dissipation includes bias once. Bias comes from 12 V for the intermediate converter and the 6 V bus for the four others. The hot budget picks the highest total balanced-load case with its coincident bias. The all-heavy sum applies the highest phase current everywhere at once for device sensitivity. It exceeds the specified total load and must stay out of the system budget.

The path includes copper and shunt I²R, switch conduction, third-quadrant current, overlap, one V × Qoss × f commutation per phase, capacitor ESR and the feedback divider. Nominal copper uses 80 °C, hot copper uses maximum DCR at 25 °C scaled by 1.393. Nominal FET resistance uses typical values scaled by 1.25 on the core and 1.32 elsewhere. Hot resistance uses twice the 25 °C maximum. Overlap is assumed at 6/12 ns and reverse conduction at 1.7–1.8/2.5 V nominal/hot. The 7050 Qoss assumption is 15 nC near 6 V with 19 nC at 9 V as a hot proxy. Measure commutation on the installed hardware.

Driver supply current begins with unloaded 21/32 mA at 500 kHz and includes charge, divider, leakage and a duty correction. Controllers use 12/16 mA, with upward clock scaling. Gate resistor and LDO heat are already inside this supply estimate. Junction projections use 37 and 23 °C/W test-board values for driver and controller with 80 °C surroundings. FET projections assume an 80 °C local board and 1.6 °C/W to that board. The 12 V-biased driver approaches 110 °C. This leaves inadequate margin for relying on a generic board thermal estimate. Replace with a coupled board and baseplate analysis. AC winding and core losses, connector and plane resistance, external clock and sequencing circuits require separate allowances.

The capacitor calculation uses 120 harmonics and linearized RLC branches. Each input phase has three 10 µF ceramics, 100 nF bypass and a 1/N admittance share of the common 100 µF bulk. The core uses T541X107K025AH6720 at 35 mΩ with 1.5/2 nH assumed. The other inputs assume 20 mΩ and 5 nH aluminum polymer pending selection. Input columns ending in `one_common_A` credit ideal interleaving. Those ending in `one_rms_A` retain all phase harmonics for the isolated input estimate used in the power tables. Output columns use interleaved ripple. Check distribution, phase error, source impedance, resonances, actual ripple ratings and thermal rise after placement.

The single core input bulk relies on four-phase cancellation. The hot balanced common-node estimate stays below 0.17 A per part. The isolated calculation exceeds the provisional 1.94 A allowance in [Reference_derating.csv](Reference_derating.csv) for C517. Measure RMS current and temperature on the populated board over phase, line and load. Reserve the option to increase input capacitance or revise placement if the common-node assumption fails. Confirm ripple capability for the four aluminum-polymer selections separately.

To reproduce from the package root after regenerating the converter runs and KiCad XML, run Python 3.9 or newer.

```sh
python3 Parts/renesas_power.py
python3 Parts/audit_devices.py
python3 Parts/check_connections.py
```
