# Paired split-sense example

The 06A and 06B projects use the same 11 V to 5 V, 5 A buck with a second output LC, 50 kHz switching and split sensing. The physical design revision is 5E8599E7. Open either .cstudio file in Preview 8, then choose **Injections** above the schematic.

| Project | Source | Loop probe | Analytical crossover | Signed PM |
| --- | --- | --- | ---: | ---: |
| 06A_Command | VC (+) to VCA (−) | −VCA/VC | 2.7272 kHz | 83.87° |
| 06B_Divider | FBT (+) to FBM (−) | −FBM/FBT | 2.7791 kHz | 83.20° |

The 1 kΩ resistor Rh comes from OUT. The 330 nF capacitor Ch comes from the first LC node V1. Together they feed FBM. Under A, R1 connects to FBM. Under B, the source sits between FBM and R1, with FBT feeding R1. Its current can change the voltage at FBM. This is why moving the injection can change the measured gain and phase even when all fitted components stay fixed.

## Check the pair

1. Open the .sxsch with the same filename stem in SIMPLIS. The matching .net is an alternative for Run Netlist. The schematic contains the Bode probes.
2. Verify that POP converges and the periodic bias matches the project. Read the signed Loop gain trace. The sweep is 10 Hz to 25 kHz.
3. In Studio choose **SIMPLIS** and the comparison for this point. Import the trace as frequency, gain in dB and phase in degrees. Choose **Signed T** for the supplied sheets.
4. Use **Save differences** to inspect any residual mismatch. Repeat with the other point. To compare A and B numerically, keep the same phase convention, frequency and bias.

Each _Analytical.csv is a Studio prediction. Reimporting it tests the comparison software only. Exchanging the A and B prediction files intentionally triggers the wrong-point warning. The design strip continues to show Tᵥ and sampled gain margin. Read the physical comparison metrics in the selected plot or dialog.
