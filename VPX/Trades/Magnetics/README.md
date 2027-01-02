# Four-phase 0.8 V inductor decision

Keep **AE541PYA161MSH** on the area-first design. **AE613PMM171MSH** is the nearest higher-inductance alternative with substantially lower DCR. It would save about 0.676 W at 60 A while adding 7.56 cm² to the estimated core block with the same output bank. These are calculated screening results. The assembled board, AC winding and magnetic core losses remain unmeasured.

| Quantity | AE541PYA161MSH | AE613PMM171MSH |
|---|---:|---:|
| Nominal L per phase | 160 nH | 170 nH |
| Typical / maximum DCR at 25 °C | 0.750 / 0.830 mΩ | 0.180 / 0.211 mΩ |
| Max body x × y × z, mm | 7.7 × 8 × 7 | 12.95 × 13.46 × 8 |
| Land pattern span, mm | 8.66 | 14.73 |
| Four component envelopes, mm² | 345.6 | 879.2 |
| Core block after repacking, mm | 67 × 84 | 76 × 84 |
| Core block area, cm² | 56.28 | 63.84 |
| Per-phase ripple at 60 A, A peak-to-peak | 9.58 | 8.93 |
| Winding I²R, all four at 60 A, W | 0.849 | 0.203 |
| Total rail loss at 30 A, W | 4.159 | 3.957 |
| Estimated efficiency at 30 A | 85.23% | 85.85% |
| Total rail loss at 60 A, W | 8.114 | 7.438 |
| Estimated efficiency at 60 A | 85.54% | 86.58% |
| Saturation reference at 25 °C | 78 A at 30% L drop | 87 A at 20% L drop |

The comparison holds the converter, EPC7050PCSH pair per phase, 2 mΩ sense elements, 12 × T541X687K004AH6730 polymer only, 6 V supply and 500 kHz per-phase clock fixed. Only the fitted design has a full control and pulse study. Replacing the magnetics would require validating compensation, minimum L, transient response, faults and temperature again. The H suffix identifies Coilcraft Group A screening. Both data sheets require manufacturer approval for high-risk applications. Confirm order codes, availability and mission qualification before procurement.

## Why the lower DCR does not settle the choice

- The four PMM envelopes cost 533.6 mm² extra. Each envelope reserves 15.7 × 14.0 mm, compared with the existing 9.6 × 9.0 mm. The same placement search rotates parts and tests core block heights from 68 through 96 mm. The two coordinate files record the best packing in each case. Trace routing, connector clearance and thermal copper may enlarge both.
- The modeled nominal efficiency gain is 1.04 percentage points at full load. The larger part loses its full-load advantage if its omitted losses exceed those of the fitted set by 169 mW per phase, or only 50 mW per phase at half load. Verify at application bias, frequency, ripple and board temperature. Coilcraft's tabulated DCR does not capture the AC and magnetic losses.
- A larger L slows current decay on a 60 → 40 A release. If all four phases turn off immediately, each sees approximately −0.8 V and the aggregate reset time is L·20/(4·0.8). For a 400 ns edge the excess charge is approximately 20·(treset − 400 ns)/2. At nominal L this is 6.0 µC for 160 nH, 6.63 µC for 170 nH and 14.75 µC for 300 nH. Release_charge.csv uses a provisional 24 mV one-sided budget to illustrate the trend. This ignores delays, interleaving, resistive drops and capacitor parasitics. The actual acceptance test uses the complete 48 mVpp waveform.
- Among PMM values, the 150 nH option releases faster at 86.50% full-load efficiency and 10.12 A ripple. At 230 nH the estimate is 86.73%, only 0.15 point above 170 nH, with 10.38 µC of surplus charge and about 6 A of saturation margin in the illustrative fault calculation. At 110 nH the hot charging screen already exceeds the minimum current limit. The 170 nH part balances ripple, charge and headroom if the larger footprint is accepted.

## Thermal and protection review

The [NASA EEE-INST-002 Addendum 1](https://nepp.nasa.gov/docuploads/FFB52B88-36AE-4378-A05B2C084B5EE2CC/EEE-INST-002_add1.pdf) M1 Table 4 projection uses 0.75 × 155 °C = 116.25 °C subject to verified insulation class. Ambient is 80 °C with 10 °C additional hot-spot allowance. The reference estimate adds 20 K × 1.393 × (Irms / I20)². At 19.31 A rms in the heaviest 160 nH phase, this gives 109.8 °C. The same thermal model leaves around 140 mW per part for additional equivalent heating. This assumes equal thermal resistance for all heat sources.

An independent extrapolation from 40 K at 27.1 A gives 118.3 °C. The two methods disagree near the screen. The 20 K datum is closer to the expected rise. Coilcraft used a 1.52 mm board with 4 oz copper for the PYA rise test. Verify temperature on the actual copper stack under load. The PMM sheet gives 56 A with no stated rise in kelvins. The 40 K assumption in its CSV rows is purely a sensitivity. The PMM data sheet also expressly excludes DWV and IR test specifications. At 6.3 V input, a conservative M1 50% DWV peak-voltage screen requires at least 11 V in regulation and 12.6 V during start or short circuit, before ringing. Obtain parts-engineering disposition for each family.

At 6.3 V and 471 kHz the modeled most heavily loaded phase carries 18.83 A mean. At 0.72 × nominal L and with full-load charging included, the two peak estimates are 26.82 and 26.27 A. The 0.72 factor combines −20% initial tolerance and a 10% bias allowance. The file also checks 0.64 for a 20% bias allowance. Confirm incremental L at temperature.

- The [ISL73847SEH data sheet](https://www.renesas.com/en/document/dst/isl73847seh-datasheet), electrical characteristics and §5.15, lists cycle limiting at 67.5–82.5 mV and a separate overcurrent threshold at 90–110 mV. Applying the 10 Ω / 15 nF filter, shunt tolerance and 0.21–0.39 nH ESL endpoints gives 8.14 mV operating margin for the 160 nH charging screen and 9.54 mV for 170 nH. For the fitted design, see Parts/Current_limits.csv for the additional transient peak check.
- With −2% shunt tolerance the gross 110 mV threshold corresponds to 56.12 A. An illustrative 50 ns extra delay at 6.3 V into a short can add 2.73 A at 115.2 nH. Confirm the actual response time. The 300 nH PYA's 55.6 A reference and 260 nH PMM's 57 A reference both fall below their corresponding gross-overcurrent-plus-delay estimates. Hot saturation and changing incremental L can make the current rise faster. Shunt and switch pulse-energy limits require verification even for the 160 and 170 nH choices.
- On both principal candidates, the upper cycle-limit estimate exceeds the shunt's 38 A DC rating and the predicted peak sense voltage exceeds the R2 steady-voltage proxy. Four cycle-limit events in eight clocks trigger hiccup. Gross overcurrent also trips hiccup and tristates PWM. Measure the repetitive waveform, switch stress, cutoff timing and retry energy before release.

## Efficiency work with no extra placement area

The 160 nH model attributes 2.803 W to deadtime and 1.861 W to shunt loss at 60 A. Removing 10 ns of reverse conduction after high-side turn-off would ideally reduce that term by 4 × 1.7 V × 19.79 A × 500 kHz × 10 ns = 0.673 W. The estimate isolates one loss term. Measure both gate voltages and the switch node across corners before altering timing. Commutation, overlap and propagation mismatch can consume the entire benefit. The [ISL73041SEH](https://www.renesas.com/en/document/dst/isl73041seh-datasheet) timing resistors remain unchanged.

A hypothetical 400 kHz per phase reduces the modeled loss by 0.693 W, but increases ripple to 11.85 A per phase and reduces the nominal-design peak-limit headroom to 4.32 mV in the hot charging screen. It needs an 800 kHz SYNC signal. The [ISL74420SLH](https://www.renesas.com/en/document/dst/isl74420slh-datasheet) Table 1 does not offer 800 kHz at the present 48 MHz input. The 137 kΩ fallback oscillator also needs reconsideration against the required 15% separation. Retain 500 kHz.

## Calculation files and data

Run `python3 compare.py` with NumPy. The script reads the project's BOM and configuration, calls the same power and packing functions, and writes only within this directory. Loss.csv contains nominal and high-loss estimates in watts for all phases together. The high-loss row uses the highest combined loss across 5.7 and 6.3 V with 471 and 537 kHz, maximum DCR × 1.393 and 0.72 × L. Nominal copper uses 80 °C. The ripple estimate sums four triangular currents into the output network up through harmonic 2044. This calculation isolates magnetic choices and omits phase skew, control response and load path parasitics. The per-rail WCA takes precedence. Frequency.csv and Frequency_stress.csv are exploratory sensitivity studies.

The two sources for part data are [Coilcraft AE541PYA, AE856 pp. 1–3](https://cps.coilcraft.com/getmedia/32cf8496-31fe-4cb8-bb57-4e4c7a33ee98/ae541pya.pdf) and [Coilcraft AE613PMM, AE482 pp. 1–2](https://cps.coilcraft.com/getmedia/7aed22f6-602b-4692-a37f-79c039e5cdd5/ae613pmm.pdf). The comparison includes all ten PMM values and the three lowest PYA values. Values above 550 nH in the PYA family increase DCR and reduce thermal and fault-current margins further.
