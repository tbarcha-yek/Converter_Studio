# Tolerance exercise · 200 kHz buck

Open built-in 01 and select Verify → Worst case. Leave the M55342E defaults in place and use Check all endpoints. At each of the four input and load combinations there are 4,096 two-level part combinations. Expect 48 unstable cases at 9 V and 5 A, 64 at 9 V and 0.5 A, and none at 14 V. The CSV records all 112 flagged cases using actual parameter multipliers. Its mask is zero based, with the first factor in the least significant bit. The full-load project is the first flagged combination in traversal order. It illustrates loss of sampled stability.

The original nominal 01 is a teaching design. These endpoints use its line and load limits, the other specified tolerances and the selected analytical model. They do not predict hardware failure rates. The fast search also finds a negative sampled gain margin. Bode and sampled gain margins measure different properties. A switch period can alternate even when the first phase-margin reading looks favorable.

This run checks the cycle multipliers. For additional loop metrics select Stability + loop metrics. Reducing the number of checked variables holds the remaining values nominal. The CSV for such a run only describes those selected variables.
