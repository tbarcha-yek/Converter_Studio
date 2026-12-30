# Renesas loop and startup examples

For the new Coilcraft cases, see [the seven design comparisons and two vendor checks](Coilcraft_SIMPLIS/README.md).

For two paired exports of the same design, open the **Matched_Ports** folder. A and B share the same physical design and differ in the AC injection and probe connections.

For the droop experiment, open **Injection_Lab/08B_Buck_Droop.cstudio** and follow its README. Use **Circuit → Injections** to read command and divider gains at one frequency.

For the two nominal SIMPLIS circuits, open each .cstudio project in Converter Studio. Example 02 uses two free-running phases at about 495 kHz. Example 08 uses four synchronized phases at 500 kHz per phase. DCR and shunt resistance are illustrative. Enter the resistance of one winding at operating temperature.

1. Open Loop_AC.sxsch in SIMPLIS. The matching .net is an alternative for Run Netlist. The models are embedded. Check the nominal driver change described in the review. Use STAT=0 only.
2. After POP converges, verify frequency, duty, phase current sharing, load, output voltage and COMP bias. The ideal clock sources in the synchronized AC test replace the clock generator. Check the phase crossing near half the phase switching frequency with a fine sweep.
3. Save the divider response as three numeric columns in Hz, dB and degrees. For both examples Studio uses −OUT/FBT. Import this file in SIMPLIS → Compare Renesas loop. Match Imported phase to the saved signal. Select Signed T for the provided reference CSVs. Plot phase changes only the display. Toggle the V2 estimate in the dialog to keep the trace and compare both analytical assumptions. Select Save differences for point-by-point comparison. An incorrect probe cannot be fixed with a phase shift.
4. Studio_divider.csv and Estimate_V2.csv are analytical predictions. The second substitutes the estimated V2 current amplifier gain and slope ramp. Neither file is measured data.
5. Run Startup.sxsch separately for a transient with a fixed DC supply and a resistive load. Example 08 uses the supplied clock model in this test. Neither startup case sweeps AC.

The optional Companion.py uses the adjacent pcm_models.py with NumPy and SciPy. It checks four line and load corners under the reduced assumptions recorded in each script. Its sampled margin is distinct from the divider Bode margin.

The files were generated and inspected offline. No native SIMPLIS run was available.
