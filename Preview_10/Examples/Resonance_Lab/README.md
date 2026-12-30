# Narrow resonance · modified example 06

Open **06_Ringing.cstudio** to inspect the 50-points/decade coverage warning. For a denser comparison open **06_Ringing_500.cstudio**. Its .net and .sxsch select 500 points/decade and the command A injection. Both calculation CSVs are signed Studio predictions. Never count either as an independent simulation result.

The second stage uses 0.82 µH with 0.5 mΩ DCR and 82 µF with 0.4 mΩ ESR. A 1 pF damping capacitor approximates an open branch. The first bank has 0.25 mΩ ESR. Feedback is taken at the first stage and the bias is 11 V / 0.5 A. This deliberate stress case differs from the original two-stage project.

| Frequency | Direction | Signed phase margin |
| ---: | --- | ---: |
| 4.11716 kHz | Falling | 63.85° |
| 21.09135 kHz | Rising | 110.68° |
| 21.62292 kHz | Falling | 3.98° |

Click the third crossing to inspect the narrow peak. Confirm the operating point with the dedicated tool before importing actual data. Check that the sign is −VCA/VC and that there are enough samples on both sides of the peak. Increase the local resolution again to test convergence if needed. A predicted peak does not establish what the native solver will measure.
