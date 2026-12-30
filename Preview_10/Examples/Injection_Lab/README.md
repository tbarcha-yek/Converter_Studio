# Where the probe goes

## A two-minute experiment

Open **08B_Buck_Droop.cstudio** in Converter Studio. Use **Injections** in the plot toolbar to compare the readouts. The separate **Injections** tab above the schematic selects a physical source. The project starts from the four-phase 6 V to 0.8 V buck at 60 A and 500 kHz per phase. The test adds 392 Ω and 47 nF in the droop network before automatic fitting. Studio calculates a load line of about 0.208 mΩ. These values demonstrate feedback paths. The original example 08 is unchanged.

1. In **Compare gain and phase at one frequency**, enter **100**. Tₘ shows about 56.75 dB and +89.95° return phase. The divider shows 35.95 dB and +174.02°. The large separation tells you that voltage feedback and droop reach different sides of the test point.
2. Enter **10000**. Command and divider return phases are +84.26° and +94.63°. Their gains differ by 0.375 dB. These comparisons use the same physical phase convention for every row.
3. Select the Divider row and choose **Show on circuit**. Toggle **Return** and **DC 180°**. Both views coincide for this divider because the low-frequency signed response tends to a positive real value. To switch to A, accept the change to the buffered Studio reference. To stay on a common simulated controller for both measurements, choose the generic Studio model first and keep it for both A and B. Select Tₘ and repeat. Its integrator adds a quarter-cycle of lag, so DC alignment moves the trace and its critical line by +90° relative to Return.
4. Open the original **08** from Examples. It has no droop. Its command and divider responses coincide at about 59.515 kHz, 63.06° PM and 16.4753 dB Bode GM. This last step changes the design and can change the fitted parts. Compare injection points within the same design to isolate the measurement effect.

## How the paths work

At a fixed frequency, call the voltage path A and the extra droop path D. In a simple model both paths feed the same command. Inserting a voltage at the command makes the return include both contributions. Inserting it before the divider leaves droop closed inside the measurement. If the divider sees a test input x and the stage returns y, the reduced relation is y = −A x − D y. Solving for −y/x gives the divider result.

| Location | Simplified signed loop | Physical meaning |
| --- | --- | --- |
| Command | A + D | Both contributions return to the error-amplifier output |
| Divider | A / (1 + D) | Droop already counteracts the disturbance |

When A and D both grow like 1/s, the divider ratio can approach a finite value at DC. The command loop can continue integrating. This reduced example explains the trend. Studio evaluates the switched responses directly, including the divider loading term for split sensing. The divider calculation neglects current drawn from the power rails by the measurement fixture.

## Expected results for 08B

| Response | First falling crossover | Phase margin | Bode gain margin | Phase crossover |
| --- | ---: | ---: | ---: | ---: |
| Design Tᵥ | 60.0455 kHz | 61.99° | 16.4382 dB | 243.635 kHz |
| Command Tₘ | 60.0339 kHz | 61.98° | 16.4513 dB | 243.697 kHz |
| Divider | 60.4060 kHz | 62.91° | 16.5107 dB | 244.509 kHz |

The sampled gain margin of this design is 16.5260 dB. At fixed bias and component values, changing the measurement or phase view leaves it unchanged. Compare the Bode margins with a probe on the same path, using the same sign and sweep limits.

**08B_Phase_Comparison.csv** records rounded analytical readouts for all three measurements at 12 frequencies. The return column is the signed phase plus 180° modulo 360°. Use this CSV as a table. Studio’s SIMPLIS trace importer expects a single trace with three numeric columns.

For practical voltage injection, choose a low source impedance driving a much higher impedance across the frequency band. Figure 26 of TI’s [Considerations for Measuring Loop Gain in Power Supplies](https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/196/slup386.pdf#page=11) illustrates the difference between the top of the feedback divider and the error amplifier’s summing junction.
