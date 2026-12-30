# Buck 01 sensitivity and mechanism

This study keeps the 200 kHz example's fitted compensation and physical parameter values. The load is a resistor, the rectifier is synchronous with forced conduction, the sense gain is instantaneous, and the inductor and switch conduction resistance is zero. The results describe the model's periodic solution. Independent physical validation and comparison to SIMPLIS are separate steps.

## Why 112 cases failed

Each of four line/load points has 4,096 masks. The same 112 rows in the saved Preview 8 CSV reappeared, with exactly the same dominant cycle radius. The winding and switch resistance multiplier kr scales zero in this example. Its two states duplicate every result. This leaves 56 distinct failed operating cases across 8,192 distinct endpoint cases. Counts are deterministic, with no implied probability or production yield.

| Input | Load | Failed masks | Electrical failures | Largest critical ramp | Minimum first Tv phase margin | Minimum sampled gain margin |
| --- | --- | --- | --- | --- | --- | --- |
| 9 V | 5 A | 48 | 24 | 41.182 kV/s | 42.00° | −0.338 dB |
| 9 V | 0.5 A | 64 | 32 | 42.206 kV/s | 39.45° | −0.623 dB |
| 14 V | 5 A | 0 | 0 | 10.886 kV/s | 42.06° | +3.889 dB |
| 14 V | 0.5 A | 0 | 0 | 12.673 kV/s | 39.51° | +3.591 dB |

The 112 cases share low C, high ESR, low inductance, low ramp slope, low switching frequency and low C2. There are 64 masks with these six fixed factors. At 9 V and 0.5 A, all 64 fail. At 5 A, 48 fail. The 16 remaining masks at full load combine low current-sense gain with high R1.

At 9 V the ideal steady duty is 5/9. At 14 V it is 5/14. The low-line duty increases the tendency to alternate. With just the current loop the largest critical slope in this grid is 10.823 kV/s, well below the minimum available 40 kV/s. With the voltage loop closed, capacitor current ripple appears across the ESR and affects the comparator through the finite-bandwidth compensator. The sensed and command ripple together determine the change in trip time. Lower L increases ripple and sensitivity to switching-time error. Lower C increases capacitive ripple. Lower C2 permits more high-frequency feedback. Light resistive load provides less damping. Mask 778 at 9 V and 0.5 A needs 42.206 kV/s with the voltage loop closed and 10.265 kV/s with the voltage loop open.

All 112 failed cases have a real cycle multiplier below −1. This predicts alternating, growing deviations between successive cycles. At 180 kHz the period-doubling component is 90 kHz. A finite-amplitude outcome depends on the nonlinear controller limits. The light-load case requires reverse inductor current during part of the cycle. A diode-emulation implementation may therefore behave differently. This example omits DCR and real-device switching effects.

## Does capacitance dominate?

The answer depends on how sensitivity is defined. At 9 V and 0.5 A with other variables nominal, the local phase response is largest for output capacitance, approximately +0.298° per +1% C. ESR gives +0.205° per +1%. Local sampled gain-margin sensitivity is largest for the ramp and L, each approximately +0.102 dB per +1%.

The actual tolerance ranges are quite different. Varying each part alone from low to high at this same bias gives the following signed changes. The last two columns use the average difference between matched pairs over the full factorial grid at that bias.

| Sweep | First Tv PM change at nominal | Sampled GM change at nominal | Mean paired PM change | Mean paired GM change |
| --- | --- | --- | --- | --- |
| C, 140.8 → 290.4 µF | +22.57° | +1.12 dB | +23.21° | +1.97 dB |
| ESR, 9 → 36 mΩ | +26.14° | −9.93 dB | +25.96° | −8.98 dB |
| L, 7.2 → 12 µH | −5.89° | +5.27 dB | −6.70° | +4.62 dB |
| Ramp, 40 → 60 kV/s | −4.72° | +4.15 dB | −5.13° | +3.62 dB |
| Clock, 180 → 220 kHz | +2.29° | +1.75 dB | +3.06° | +1.88 dB |

An ESR zero can add phase at crossover while high-frequency ESR feedback reduces the sampled stability reserve. The C and ESR effects also interact. At 9 V and 0.5 A, changing C from its low to high endpoint has on average 2.65 dB less sampled GM benefit with ESR high than with ESR low. The grid treats effective C and ESR limits independently. A specific capacitor's bias, frequency, temperature and aging data are needed to establish which combinations can occur together.

### One change at a time from mask 778 at 9 V and 0.5 A

| Change | Cycle radius | Sampled GM |
| --- | --- | --- |
| Original | 1.04098 | −0.623 dB |
| Restore C from 140.8 to 220 µF | 1.00151 | −0.025 dB |
| Restore ESR from 36 to 18 mΩ | 0.97253 | +3.855 dB |
| Restore L from 7.2 to 10 µH | 0.97254 | +3.005 dB |
| Restore ramp from 40 to 50 kV/s | 0.97259 | +1.896 dB |

Holding everything else at that corner, the flip boundaries are approximately 225.33 µF, 32.87 mΩ, 7.603 µH or 42.206 kV/s. They are individual neutral-stability thresholds. Building exactly at a threshold provides no margin.

## Which margin to compare

Tv is the analytical design cut used in Worst case. All tested original endpoints had a single Tv unity crossing below the solver's 0.499 fs limit. The 112 failures still gave first Tv phase margins from 77.17° to 87.80°. The smallest phase margin, 39.45°, occurs at mask 1364 with low ESR and high L. Its sampled gain margin is +11.78 dB. The largest cycle radius occurs at a different corner.

At mask 778 and 9 V, the command and divider injection predictions agree for this circuit. At 0.5 A the falling and rising unity crossings are 37.48 and 79.62 kHz. The Bode phase crossover is at 89.885 kHz with −0.770 dB gain margin. At 5 A it is at 89.932 kHz with −0.418 dB. Use the same injection, sign and bias and resolve the narrow region near half the clock. A 1T operating point may fail to converge in an unstable circuit. Even if a solver finds that orbit, its existence alone does not establish stability. Check a small perturbation in transient.

The signed sampled GM evaluates the compensation gain change to the first loss of sampled stability or the reduction to recover it. For an unstable case Studio bisects a gain reduction with less than 0.005 dB interval width. At all 112 failing points, direct evaluation of −20 log₁₀[−Re(T★(jπfs))] agrees within 0.0025 dB. For stable cases a different mode can reach the boundary earlier. Use the full sampled GM in that case. It is distinct from the measured fundamental Bode gain margin.

## Two illustrative controls

These controls retain the original compensation. Both solve all 8,192 distinct line/load and component endpoints. Each control is a separate change from the original. The stock design remains available for reproducing the instability.

| Model | Distinct failures | Lowest first Tv PM | Lowest sampled GM | Nominal crossover at 9 V, 5 A |
| --- | --- | --- | --- | --- |
| Original | 56 | 39.45° | −0.623 dB | 18.84 kHz |
| 60 kV/s nominal ramp with ±20% spread | 0 | 36.09° | +1.448 dB | 18.66 kHz |
| Two identical 220 µF branches, original ramp | 0 | 57.44° | +5.298 dB | 9.45 kHz |

A 60 kV/s nominal ramp raises the lower limit to 48 kV/s. It clears the observed subharmonic mode but leaves limited gain reserve and reduces the lowest phase margin. The 52.758 kV/s nominal threshold obtained by dividing the maximum critical ramp by 0.8 has no design reserve. These calculations treat ramp slope as independent of clock frequency. Recheck a controller that sets ramp amplitude instead.

The parallel-bank control doubles C and halves ESR while keeping the same fractional spreads. Its two branches are identical, with coherent tolerances and zero ESL. This changes both capacitance and ESR and sacrifices roughly half the original bandwidth. The two controls illustrate tradeoffs. Neither predicts tolerance interiors, startup, load-step compliance, additional parasitics or actual hardware yield.

## Reproduce

Run these commands from this directory inside the full source kit. They require Node.js and Python 3.10 or newer. No package downloads are needed. The scripts execute the bundled Studio engine. Only use a trusted kit.

```sh
node corners.js
node ramp.js
node parallel.js
node sensitivity.js
node verify.js
python review.py
```

The first three programs take several minutes and write one file per input/load combination. The final step combines these temporary files and checks the output. To check the included tables directly, run just the final command. The check uses the Preview 8 flagged CSV in the kit's Examples/Tolerance_Lab folder. The local Studio model source is loaded from Source/src and the fitted example from Source/examples.

### Table guide

- **summary.csv** lists limiting values and masks, separated by operating point. **endpoints.csv** includes all 16,384 original masks. **alternative.csv** and **parallel.csv** give the corresponding control results, omitting the redundant kr bit. **alternative_nominals.csv** gives their nominal bias results.
- **working_points.csv** and **bode_crossings.csv** separate design and injected measurements. The latter checks the frequency range from fs/5000 to 0.499999 fs and leaves Bode GM blank when no valid phase crossing was found there. **gm_flip_dB** is the half-clock diagnostic. **fcrit_Hz** on a stable row identifies the mode limiting sampled gain. A blank fcrit on an unstable row indicates the reduction calculation.
- **nominal_to_limits.csv** sweeps one part at a time with all other parts nominal. **local_slopes.csv** gives central differences at ±0.1% scaled to one percentage point of relative part change. No value is automatically resynthesized.
- **paired_effects.csv** flips one endpoint bit at a time across 2,048 matched pairs per point. Each output difference is high minus low. **pair_interactions.csv** gives the difference of those differences with the second factor high versus low. These averages describe the specific grid and are not probability weighted.
- **restore_778.csv** reports individual changes from mask 778. Thresholds use 40 bisections between opposite endpoints where they bracket the flip. Empty thresholds mean this test found no bracket. **C_ESR_778.csv** preserves every other part at its worst-case setting.
- All unlabeled physical inputs are in SI units. C, C1 and C2 are farads. Rc, R1 and R2 are ohms. Ri is V/A, L is henries, Se is V/s, Fs is hertz, td is seconds, and kr is dimensionless. Mask bits run from least to most significant in this order — C, Rc, L, Ri, Se, Fs, td, R1, R2, C1, C2, kr. A one selects the high endpoint. Stable is 1 for a cycle radius below 1 − 10⁻⁹.
- **verify.js** checks 32 representative masks against the Studio endpoint worker and repeats them with denser crossover and sampled gain grids. These are software consistency checks. The independent event calculation is documented separately.
