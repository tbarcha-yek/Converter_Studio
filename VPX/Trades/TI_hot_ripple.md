# Hot-channel output ripple on the TI rails

Changing the 1.0 V output bank from a single 1,000 µF T541 plus three 10 µF ceramics to two 470 µF T541 parts plus two 10 µF ceramics lowers the largest sampled ripple from 14.32 to 6.99 mV peak-to-peak. Both comparisons use the same 3.3 µH inductors. The extra polymer branch lowers bank ESR and ESL. Each entry below reports the maximum over both load points.

| Output | Coil | Matched mVpp | Skewed mVpp | Limit mVpp |
|---|---|---:|---:|---:|
| 1.8 V | AE465PGA332MSH | 8.72 | 9.63 | 36 |
| 1.0 V Rev 19 | AE465PGA332MSH | 13.97 | 14.32 | 20 |
| 1.0 V Rev 20 | AE465PGA332MSH | 6.90 | 6.99 | 20 |
| 0.9 V | AE465PGA222MSH | 10.59 | 10.60 | 18 |

## Method and limits

For each phase the solver finds a repeating inductor current with the specified mean. It integrates each RL segment analytically, including both 50 ns dead times. The assumed hot resistances are 92 mΩ high-side, 80 mΩ low-side and 30 mΩ in series with a 0.9 V diode. Diode conduction stops at zero current. The winding uses 1.393 times its maximum room-temperature DCR. These assumptions and the high DC setpoints match `../Calculations/ti_loss.py`.

Fourier coefficients of each phase current are shifted by the intended uniform phase spacing, added and divided by the parallel output admittance. The load is resistive. Each T541 has 2 nH ESL. Each ceramic has 0.8 nH ESL and 3 mΩ ESR. The calculation holds DC voltage fixed when solving currents. It omits the effect of ripple on duty and sharing, cross-channel coupling, board routing, clock error and switch ringing. Verify ripple at the load with the actual phase order, timing and mounted capacitors.

## Coverage and reproduction

The 6,912 cases include 768 for the prior 1.0 V design. Each case uses 5.7 or 6.3 V, 235.5 or 268.5 kHz per phase, half or full load, equal sharing or ±10% sharing, 90% or 110% bulk capacitance, half or full specified ESR and 6.9, 9 or 10 µF per ceramic. Every combination of 0.64 and 1.20 times nominal inductance is included. The lower factor combines a 20% negative tolerance with a further 20% allowance for inductance loss. These are sensitivity endpoints. Both alternating and adjacent high-current phases are tested on 1.8 V.

Run `python TI_hot_ripple.py` with NumPy and SciPy. The script reads `../Calculations/configs.json` and replaces `TI_hot_ripple.csv`. Each row gives the highest sampled ripple for its design, load and matching condition. Factors follow the listed channel order. Each maximum was recomputed using 16,383 harmonics and 32,768 points per period, up from 8,191 harmonics and 16,384 points. The largest change was 0.0142 mV.
