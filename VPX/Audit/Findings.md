# VPX engineering findings • Revision 22

## Disposition

Retain the 60 A core design with the 20 A maximum change, 400 ns edges and twelve T541s for layout evaluation. All seven final rails meet the sampled capacitor-bank ripple and step limits. The 6 V step is waived. Hardware release remains on hold. The requirements and stability analysis is in [Rail_summary.csv](../Rail_summary.csv). The part and thermal findings below are separate from that analysis.

## Requirements and stability

| Scope | Finding | Evidence still needed |
|---|---|---|
| Processor voltage | The maximum of 423 core pulses is 45.70 mVpp at the bank. Its source is [light.csv](../Transient/Results/light.csv), row 217 counting the header. With a signed inductive overlay the estimate reaches 47.70 mVpp at 20 pH and 49.70 mVpp at 40 pH. | Extract the differential path including returns, package and local bypass. Verify ≤48 mVpp at the processor with representative 50 A/µs ramps, and ≤16 mVpp steady ripple. A 23 pH estimate would spend the entire residual on inductance. |
| Light-load behavior | The largest span occurs for an already enabled 0 → 20 → 0 A command at 6.3 V and 471 kHz per phase. The model allows bidirectional current. The most negative phase current over the extended set is −7.12 A. | Check reverse-current operation, mode changes, input energy absorption, minimum pulses and protection. Repeat with the actual processor current characteristic. The step is an added current on a bias resistance. |
| 1.2 V | No phase crossing appeared in 209 cases. Eighteen pulses showed skipping. The largest sampled pole magnitude was 0.97005 at 2× gain. Doubling the gain is supporting evidence only. | Verify return ratio and gain margin across the operating range using loop injection. Inspect pulse skipping and nonlinear recovery. See [gain sweep](1V2_gain.csv). |
| Four other rails | No crossing in 92 cases on 2.5 V, 252 on 1.8 V, 102 on 1.0 V and 309 on 0.9 V. Minimum tabulated gain margins use only detected crossings. | Investigate the no-crossing cases, including phase behavior beyond the available return-ratio bandwidth. Check higher crossings and sampled poles. |
| Source and sequence | All outputs total 167.3 W excluding the intermediate bus. At 5.7 V, 16.5 A allows 94.05 W. The upper loss estimate uses 90.12 W leaving 3.93 W before unmodeled losses. | Confirm line range, source impedance and cascade stability with actual input filters. Check one external enable at a time with the bus first, including brownout and load already present on other rails. |

## Hardware, screening and model checks

The [power ledger](../Parts/Reference_derating.csv) uses EEE-INST-002 screens and records 38 over-limit comparisons. The [clock ledger](../Clocks/Clock_stress.csv) adds six holds. Counts describe metrics, including conservative proxies. Verify part class, screening, qualification, mission radiation, temperature limits and the applicable derating interpretation before procurement.

| Subject | Finding and next verification |
|---|---|
| TI U1 and U2 | The 80 °C ambient screen reaches 121.4 and 113.7 °C junction temperature. Both exceed 110 °C and the conservative 85 °C screen. Establish a thermal path and validate junction temperatures. Both switch-current comparisons and the U2 low-side comparison also exceed their screens under the assumed imbalance. Check sharing and current ratings. |
| GaN switches | All 24 gate-drive estimates exceed the generic MOS gate proxy. Obtain the applicable GaN basis, verify vendor conditions and measure positive and negative gate excursions and drain overshoot at the device pins. |
| Shunts and input bulk | Eight shunts exceed the peak-voltage proxy. Validate repetitive and fault pulse energy against vendor data. C517 input current without phase-cancellation credit is 2.205 A RMS against 1.944 A. Resolve with extracted local current sharing and temperature measurements. |
| Clocks | Six translators at the 5.3 V LDO upper test point exceed the 5.25 V VCCB screen. A 5.5 V sensitivity remains for resistor edge currents. Check actual LDO limits, isolation, radiation and the permitted derating basis. The core uses 1 MHz SYNC at 0° and 180°, targeting four phases at 500 kHz separated by 90°. Measure lock, divider state and skew after every enable and relock. |
| Switching models | Corrected the 3.3, 2.5 and 1.2 V Renesas board benches to use 6 V bias while retaining the 12 V power stage. The [TI decoder replay](../SIMPLIS/TI_decoder.csv) predicts 0°/45°/135°/90° at 50% duty in channel order in the stock Rev A logic. The target is 0°/90°/270°/180°. Keep PhaseTrial diagnostic. Check actual switch edges, duty sensitivity, startup and POP in native SIMPLIS and on hardware. |
| Scope of checks | The 30 [SIMPLIS pairs](../SIMPLIS/SIMPLIS_index.csv) passed static checks only. The two U2 rails share a switching bench. KiCad ERC covers nine schematics. Check PCB footprints, Kelvin geometry, phase placement, thermal spreading, clearances, switch loops, EMI and manufacturability on a routed layout. |

See the [full audit](../VPX_Converter_Audit_v22.pdf), the [parts review](../Parts/Device_review.md) and the [test instructions](../SIMPLIS/README.md) for assumptions, sources and reproduction.
