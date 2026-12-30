# What to check on the bench

## Match the fitted design

| Parameter | Example 02 | Example 08 |
| --- | ---: | ---: |
| Nominal input and load | 12 V, 5 A | 6 V, 60 A |
| Fitted output set point | 4.99858 V | 0.800802 V |
| Switching rate per phase | 495.327 kHz target, free oscillator | 500 kHz from 1 MHz synchronization |
| Phase inductance | 6.8 µH | 330 nH |
| Winding DCR, each phase | 4 mΩ | 1 mΩ |
| Inline shunt, each phase | 20 mΩ, 2 nH | 2 mΩ, 200 pH |
| Sense filter time constant | 100 ns | 100 ns |
| COMP series branch | 14 kΩ, 12 nF | 2.32 kΩ, 15 nF |
| COMP shunt capacitor | 100 pF | 2.2 nF |
| Studio divider crossover | 53.179 kHz | 59.515 kHz |
| Studio divider Bode gain margin | 14.199 dB | 16.475 dB |
| Studio estimate using the V2 gain and ramp | 55.066 kHz, 12.684 dB | 61.466 kHz, 15.735 dB |

All frequency response values are analytical. Use the matching project to inspect component values and the output capacitor bank. A CSV contains a sampled curve. Read the analytical margin in Studio for the refined crossing. The dashboard estimates stability of the periodic orbit as compensator gain changes. The SIMPLIS probe reports a Bode crossing.

## Controller

The readable [ISL73847SEH](https://www.renesas.com/en/document/dst/isl73847seh-datasheet) V2 model is the controller used here. Its 24 simulation terminals follow the subcircuit header. For a controller pair the two power phases are 180° apart. Example 08 interleaves two controllers by delaying the second synchronization input 0.5 µs. Outputs 1 and 2 of U1 drive phase indices 0 and 2. Outputs 1 and 2 of U2 drive indices 1 and 3. Check the four measured switch-node rising edges over one switching period.

The EASS block uses 3.57 mS with 2.8 MΩ output resistance. PWMX uses 390 µS with 20 kΩ before loading. Compare against Rev. 2.06 pages 12–14 and sections 6.3–6.7. Both examples use a separate shunt. Their filter RC equals the shunt ESL divided by shunt resistance. The winding resistance remains in the power path. With winding sensing the corresponding match is L divided by winding DCR. Recheck the time constant at operating temperature.

The follower shares COMP, DROOP, FLT and the negative sense return. With zero droop, the leader reference drives the common reference node. The follower has a local reference bypass. With droop enabled each controller contributes a branch. The model comparison leaves this load line active. DEMO6 includes another controller implementation. Only the readable V2 internals were used for the gain and ramp estimate.

## Driver and switches

In [ISL73041SEH](https://www.renesas.com/en/document/dst/isl73041seh-datasheet) Rev. 1.04, sections 3.4, 6.8 and 6.13 cover timing and the fault connection. Each phase uses the 17-terminal simulation model. PHS is the half-bridge midpoint. BOOT returns to PHS through its capacitor. The fault bus has one 4.99 kΩ pull-up. The gate timing and bootstrap already reside inside the driver. Additional behavioral driver delay would count that timing twice.

In example 08 the 2 kΩ and 3.01 kΩ timing resistors program approximately 10 and 15.05 ns. The 31.6 kΩ and 10 kΩ divider programs 4.992 V at PVCC with a nominal 1.2 V feedback reference. Check the measured gate voltages relative to their own sources. The controller and driver feed from a stiff supply. Input wiring, supply ramp and VDD bypass dynamics are outside the example.

The supplied driver file has a malformed expression on R8. The exporter resolves only its nominal value at STAT=0 and records this change in the exported text. Keep the unmodified source library for comparison. Do not use these exports for statistical driver sweeps. The EPC fit uses a threshold switch, reverse branch and fixed capacitances. The supplied generic GaN switch and combined Driver_Fet would change the device under test.

## Clock and startup

The [ISL74420SLH](https://www.renesas.com/en/document/dst/isl74420slh-datasheet) model uses 13 simulation terminals plus strap parameters. The public pin map and parameter values were checked against the startup fixture, Tables 1, 3 and 4 and section 5 of Rev. 1.00. Internal behavior of the protected model was not inspected. The clock in example 08 uses master mode, a 12.7 kΩ tuning resistor and PRESCL 0. The nominal 48 MHz core divided by 48 gives 1 MHz at each active clock output. The output phase codes 0 and 12 are separated by 180°. Verify the measured frequency.

DEMO6 drives OUTEN from READY. The Studio design drives controller enable from READY at the divider and ties OUTEN to VCC. The startup timing can differ. The AC circuit follows the supplied four-phase manual, sections 4–6, by using ideal synchronization. A separate full-period trigger prevents using half a switching cycle for POP. The two-phase free-running example uses the internal controller trigger. In either case check the actual frequency before interpreting the high-frequency phase crossing.

## Preserve a reproducible comparison

Save the .cstudio file and actual SIMPLIS trace together. Record the solver version, any changes in F11, POP status, measured switching rate, input, average output, load, per-phase currents and COMP bias. In Compare Renesas loop, import the original trace with the matching phase convention. Then export pointwise differences with the nominal and estimated settings. Check gain and phase at the same frequencies first. An unresolved crossing at the sweep boundary should stay unreported. A change in the gain margin alone cannot identify the source of the discrepancy.
