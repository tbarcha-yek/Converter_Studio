# Four-phase probe lab

Open **08_Probe_DCR.cstudio** from Converter Studio. The project uses the embedded Renesas AC model at divider injection B. Use **Circuit → Power stage** to choose a specific phase.

- The six selected traces are SW1, I(L1), the voltage drop across DCR1, the drop across Rs1, load current and VOUT. The order is recorded in **08_Studio_Scope.csv**. Voltage polarity follows the power flow. Currents are in A and voltages in V.
- Select the DCR1 difference in the scope toolbar and click **Solo** to see the smaller waveform. At 6 V in, the 0.8 V setpoint and 60 A load, its average should be 15 mV, with about 4.40 mV peak to peak. Rs1 has twice the resistance. The graph uses Studio's calculated phase current and constant resistance, excluding the sense filter from the winding drop.
- This calculation covers one 2 µs switching period. Repeated time stamps preserve the values on both sides of an edge. Integrate with the actual time steps when checking the average. An arithmetic average of the sample rows can be biased.

## Check the matching simulation

1. Choose **SIMPLIS**, verify the embedded controller and B divider location, and save the comparison schematic. Use the periodic AC setup. The separate startup schematic has no AC injection.
2. Run SIMPLIS and confirm that periodic operating point analysis converges. Inspect settled periods before the first load step. Measure phase currents by physical branch order, using current toward the output as positive. Measure COMP, the actual phase switching frequency, duty and the load.
3. Open **Compare → Check operating point**. Enter observed values, or import a copy of **08_Blank_POP.csv** with observations in column three. Leave the identifier rows as supplied. Leave unknown values blank. Generate a new template if the revision, measurement tap or circuit options change.
4. Alternatively, paste the simulator samples into a CSV with headers `time_s,vin_V,vout_V,iout_A,il1_A,il2_A,il3_A,il4_A,comp_V`. Use a subset if necessary. Trim to complete cycles with corresponding endpoints. Enter the period count and import the time samples. This replaces the observed values, so add the remaining measurements afterward.
5. Save the POP check, return to the comparison, and import a loop sweep from that same run in Hz, dB and degrees. Confirm the signed or raw convention. The Studio scope CSV and the blank check template contain no measured data.



## Physical channel order

For this project, measurements il1_A through il4_A correspond to V_S_IL0, V_S_IL2, V_S_IL1 and V_S_IL3, respectively. The source suffix follows the time slot and the channel number follows the driver. Use the mapping shown in Check operating point. Open **Project → Open live plots** and choose **Both** to follow all six probes with the Bode graph on another display.
