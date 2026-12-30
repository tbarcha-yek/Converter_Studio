# Converter Studio · Preview 10

**Open Converter_Studio_Preview_10.html in a desktop browser.** The single HTML file runs offline without an installer or this kit. The kit includes source, example projects, SIMPLIS files and test results. Use Open to bring in a saved project. Save the current design before moving to a different copy of Studio.

## Fit a Coilcraft inductor

Select **Design → Real parts → Power inductors** or click L on the circuit and choose **Choose Coilcraft part**. The selector lists 56 power inductors from AE613PMM, AE611PYA, AE541PYA and AE526PGA. It sorts by proximity to the existing inductance. Filter by family, part number or µH. Set typical or maximum DCR and the winding temperature. Applying the part updates one winding in each phase. A second-stage Lf has its own selection. Entering L or DCR manually detaches the identity. Undo restores the previous fit.

- The electrical model uses the nominal inductance and a linear series resistance per winding. Studio adds the separate shunt once for inline sensing. Winding sensing uses that same copper for sensing and loss. Check the sense RC when changing L or DCR.
- The selector references the Z unscreened order codes. Saturation entries describe specific inductance drops. The stress worksheet uses the first listed drop and the 20 °C rise current where available. AE613PMM uses a published RMS reference with no stated rise. These are screening values at 25 °C. Confirm the order code and ratings for your design.
- Temperature is a winding input, independent of the WCA ambient settings. WCA scales the fitted point again if the resistance spread is enabled. Avoid duplicating a hot correction. The catalog does not supply a nonlinear bias model, core-loss model or thermal solution. See [catalog data and sources](Source/catalog/README.md).

## Validate in SIMPLIS

Open the [run guide](Examples/Coilcraft_SIMPLIS/README.md). Start with A, the 9 V buck, and compare D and E on the 60 A design. The seven reference cases have an AC and a load-release schematic each, with signed command-loop predictions, POP templates and time-domain predictions. Two additional [Renesas AC cases](Examples/Coilcraft_SIMPLIS/Vendor_AC/README.md) use divider B with their own prediction files. Studio generated and re-read the files. The measurements must come from a native SIMPLIS run.

## Investigate the 9 V buck

Start with **Buck_9V_Investigation.pdf**. Run **Investigation/SIMPLIS/Generated/Buck_9V_5A_778_Transient.sxsch**, then **Buck_9V_0p5A_778_Transient.sxsch**. The first run keeps the current positive. The second allows negative current. Open the adjacent 50mVus transient control to restore just the ramp. See Investigation/SIMPLIS/README.md for exact probe and CSV instructions. Native SIMPLIS execution is still required. All simulator outcomes in the report are predictions.

- **Investigation/Independent** contains a switching model independent of the Studio engine. It propagates each state interval, solves for the first comparator crossing, tests stability with a separate finite difference, and applies the short disturbance used in the schematic.
- **Investigation/Sensitivity** contains analytical sweeps of the original 16,384 endpoint masks plus 8,192 distinct electrical cases each for a ramp change and a parallel bank. The cycle-multiplier sign and frequency now accompany newly flagged Studio endpoints. The original flag file in Examples/Tolerance_Lab is retained to reproduce Preview 8.
- **Examples/Tolerance_Lab/01_Parallel.cstudio** and **01_Ramp.cstudio** open the proposed experiments with the original compensator held. The two 220 µF parts share the same fractional variation. Check ESR, ESL, controller response and load steps before using either change. The first example on the Studio home screen remains unchanged.

## Screen parts and heat

Choose **Verify → Parts stress**. Use the current bias for the loss subtotal. Choose another input voltage or load from the top strip to see it change. Click a part to inspect each maximum and the bias at which it occurred. Enter ratings, allowed percentages and maximum applied temperature. Use the optional power knee for linear derating. Press Apply limits. Export stress CSV always includes the full sheet, including filtered rows. Save the project to keep overrides. The Report page includes the summary. Example sheets from the eight supplied projects are in Examples/Parts_stress.

- The real-parts list follows the fitted bill of materials. Repeated references are distinguished by location. High and low switches are separated. Generic designs list modeled branches and components, with separate winding rows. Schematic-only test fixtures, external clock sources, an optional upstream filter and unsized accessories are outside that list.
- Max applied is the largest magnitude over the available steady switching cycles. It includes five input voltages by three load currents, the selected point and a design ripple point if distinct. Unstable or unresolved rows are flagged and excluded. The scan uses the nominal fitted parts. Opening an individual WCA case substitutes its fitted values. The original vendor circuit and its ratings may no longer apply to an equivalent corner. Check each rating before reuse.
- Current limits distinguish peak from RMS. Power is per-component average dissipation over one cycle. The active-bias subtotal multiplies per-part losses by quantity at the same point, then adds across rows. Independent maxima cannot be summed as if coincident. Source power to the controller and clock uses the typical proxies below. A held logic pin is a conservative bound, excluded from nominal heat.
- 100% of rating is the initial allowed fraction. The worksheet does not impose a particular derating standard. An optional knee makes the power limit equal to rated power times allowed fraction times clamp[(Tmax − Tapplied)/(Tmax − Tknee), 0, 1]. Temperature defaults to the worst-case profile maximum. Self-heating, junction rise and hot resistance are not inferred. Enter values appropriate to the rated surface and include temperature rise yourself. Catalog temperature factors are applied to capacitor voltage and ripple ratings before any additional percentage. The existing Real parts checks have their own temperature setting.
- The loss column excludes unmodeled effects. Blank values need data. Override missing stress only with reviewed estimates. Supplementary resistance adds I_rms² × R at each point. A constant supplementary heat entry is added per part, including when the default model supplies no power value. These fields do not change loop dynamics. Generic ideal switches have no assigned loss until you enter one. Check core loss, AC copper, commutation, PCB wiring, junction temperature, pulse SOA, startup, current limit and surge separately.
- Manual settings are keyed to part role. Review them after changing part values or selections. Catalog entries use the local Studio data as starting points. A partial or unrated row cannot establish compliance. The stress assumptions live in the project file. They do not change the electrical revision used to compare loop curves.

### First-pass supply power

The [ISL73847SEH electrical table](https://www.renesas.com/en/document/dst/isl73847seh-datasheet) gives 12 mA typical IDDO at 500 kHz and 100 pF. At this frequency the worksheet approximates supply power using the operating VIN and subtracts SLOPE and IMON resistor heat allocated separately. IMON uses the two-phase sense sum with 0.39 µA/mV. The [ISL74420SLH electrical table](https://www.renesas.com/en/document/dst/isl74420slh-datasheet) gives 22 mA typical for IPVIN_OPER4 at 12 V with four 1 MHz outputs. The 1 MHz leader estimate uses that typical current at the actual VIN. Both are supply proxies. Frequency tolerance for using these estimates is 1%. The actual loads, line and phase settings can differ. Verify supply current or enter a reviewed estimate for unmodeled modes.

The driver model apportions gate charge to the driver package, internal FET resistances and external gate resistors. Heat at the timing resistors is separated from the driver. The real-parts model includes conduction, reverse dead-time, edges and output charge. Generic switched topologies use device conduction estimates where available. Verify the mapping where an equivalent resistance combines winding and switch losses. See each row for its basis.


## Open a live second window

Select **Project → Open live plots**, or the pop-out arrow beside the Loop response controls. Move the window to your other display. It runs from the parent file. No server, helper application or second HTML is needed. If the browser blocks the window, allow pop-ups for the local file under your organization’s browser policy.

- Use **Loop**, **Scope**, **Both** or **Impedance**. The design stays in Studio. On a second display, the popup uses the same solved data and updates after edits, undo, project changes and navigation to other pages.
- Choose **Pin reference** while viewing a loop. Change a component, then compare the dashed original curve and its original operating point with the live result. A reference from a different topology, model or port is hidden. The status strip and margins describe the live design.
- Use **Input V**, **Load A** and **Apply** to change the main operating point from the second display within its configured range. Injection and phase selections follow the main design. A disabled port requires a compatible model selection in Studio. Changing the trace list on either scope also changes the other. Time cursors and zoom remain local to each display.
- Keep Studio open. Its window owns all project data. The child window has no separate project file or independent recovery state.

## Set a worst-case budget

Open **Verify → Worst case**. The M55342E starting profile is a user-specified design assumption. Check it against the actual procurement specification, bonding process and component limits. Shunt power, pulse and Kelvin requirements still apply.

| Parameter | Starting value |
| --- | ---: |
| Initial resistance tolerance | ±0.1% |
| Bonding tolerance | ±0.2% |
| Absolute TCR bound | 25 ppm/°C |
| Minimum, ambient, maximum | −25, 25, 75 °C |
| EOL, every field | 0% |

The largest excursion from ambient is 50 °C. The resistance contribution is 50 × 25 / 10,000 = 0.125%. Adding the three worst-case terms gives ±0.425%. A 10 kΩ resistor can span 9,957.5 Ω through 10,042.5 Ω. Select **Cold limit** or **Hot limit** to use that distance from ambient instead. This treats the sign of TCR as unknown for each part. Temperature settings set the resistor budget and select catalog limits where available. They do not model self-heating.

**Edit** detaches one resistor from the profile, initially preserving its exact net limits. The drift column then shows the normalized factor that the legacy multiplicative solver uses. **Reset** relinks it. Linked resistors include compensation, feedback, sense filters, CT burden, inline shunt, damping, timing and other fitted resistors where present. The current-sense block’s V/A gain, ESR, winding resistance and semiconductor resistance retain independent limits. Check **Other fitted resistors** for parts outside the loop model. Custom spreads are retained until reset. Dedicated semiconductor and capacitor data are used where available. Generic capacitor drift still represents temperature and bias. The additional EOL field starts at zero, including on catalog parts. Per-project settings and held rows persist in the saved design.

### Choose a calculation

- **Fast search** estimates the worst loop and selected transient quantities. Use this first for high-dimensional designs. The 200 random units vary initial tolerance with the drift held at the selected worst corner.
- **All endpoints → Sampled stability** checks every high/low combination of the selected variables at the selected line and load endpoints. A box left unchecked holds that variable nominal in both searches. **Stability + loop metrics** evaluates the design cut Tᵥ, crossover, phase margin, sampled gain margin and peak impedance at the endpoints. It takes longer. Load-step simulations remain part of the fast search.
- Select a maximum |μ| or a flagged case to inspect the circuit. A real-parts corner opens as a generic electrical equivalent. Use **Back to the design** before exporting the original vendor implementation. Save the flagged rows as CSV, which includes the tested counts, factors and completion status.
- Each extra independent variable doubles enumeration time. Example 08 has over 33 million endpoint cases at its defaults. Use **Stop check** or hold variables nominal when appropriate. The run stops with partial status at 250,000 stored flagged rows. Revisit the original project to restart. A stopped result cannot establish coverage.
- The stability test requires a periodic solution with maximum absolute cycle multiplier below 1 − 10⁻⁹. A pole check and a Bode phase margin address different questions. The minimum test current is floored at 1% of rated load. Both branches of the tolerance and drift for a variable use the same end. Counts describe combinations and do not predict yield or prove an interior optimum.

## Open older designs

Always retain an original copy. In winding-sense mode, the Rwi field now sets the winding DCR. If a file contained different values of Rwi and RL, check that the sensed value is the physical copper resistance. With an inline shunt, enter copper alone in RL. Studio adds Rsh in the series path. Switch and low-side shunts marked as signal copies still exclude their insertion loss. Existing custom spreads keep their stored values. Use **Restore all defaults** to replace them with the starting profile.

## Check a difficult measurement

Open **Examples/Resonance_Lab/06_Ringing_500.cstudio** in this kit. This modified circuit intentionally has a lightly damped second stage. Choose **SIMPLIS → Compare loop**. Select a crossing to zoom. At a standard 50 points/decade the planned simulator sweep can miss the narrow positive peak, even though the refined Studio CSV resolves it. Select **AC points per decade** and choose 500 for this example, then regenerate the schematic. Check convergence and repeat at higher density as needed. The example is a prediction awaiting native simulation.

Use **Pin Studio trace** in Compare to preserve a named prediction and overlay an imported trace. Enter the correct frequency, gain and phase units and keep gain and phase tags together. The raw sign setting is independent of a tagged Studio prediction. A saved periodic operating point check now reopens with its supported criterion and adjustment. Verify the source circuit and time interval separately.


## Inspect one switching period

1. Choose **Examples → 08**, then **Power stage**. On a compact screen, use the schematic drop-down. You can display a single phase or the whole bank.
2. Select **Probe** below the circuit. Click a wire for node voltage. Shift-click for branch current, or choose **I** before tapping. Hover for direction. The **+ Trace** menu includes solved signals that are outside the current schematic view.
3. Drag from the left terminal of the DCR resistor to its right terminal. Alternatively, choose **ΔV** and tap the terminals in that order. Repeat across Rs1. Expect 15 mV and 30 mV mean drops at the nominal 60 A shared load. Unrelated returns and internal comparator signals cannot be subtracted.
4. Click a trace label to measure it. Choose **Solo** to fit small signals to the full plot. Use **AC** to subtract each trace’s full-period mean. **View** toggles statistics between the visible window and the A–B interval. The readout Δ is B minus A.
5. Click or drag on the plot to inspect the circuit at the active cursor. Shift-click on the plot for B. The slider below the schematic moves A. The arrows step through switching intervals. Amber marks devices in the modeled on state. Current can be negative or zero in a commanded on interval.
6. Save the project to keep up to six channel selections. The scope CSV preserves raw DC values over the whole period, including both sides of switching edges. Time is in seconds. A new solve regenerates the waveforms.

The two **time cursors** and the two **AC injection points** have independent functions. Moving either cursor cannot change the exported injection. The scope uses a steady periodic model. Open **Load step** for a large-signal transient. Idealized nodes omit any unmodeled device ringing and delays.

## Compare against SIMPLIS

Open **SIMPLIS → Compare → Check operating point**. Use the comparison tied to the selected circuit. Run POP, then check bias, phase currents and ripple, duty, frequency, load and control settings before comparing the loop. Use the template, enter observations directly or import settled time data. Keep observations by downloading **Save POP check**. The project stores the design separately.

Use **Isolate V2 current gain and ramp effects** with supported embedded Renesas models to test each assumption separately at fixed components and injection. These are analytical predictions. The test does not adjust fitted values or change the source circuit. See **Examples/Probe_Lab** for a saved six-channel example, analytical data, and a blank matching template. Raw sample files cannot establish which circuit produced them.

## Try it on a buck with two LC stages

1. Choose **Examples → 06**. Open **Injections** in the toolbar immediately above the circuit. On a narrow screen use the schematic view selector. The smaller A and B markers are also active on Overview and Feedback.
2. Select **A · Command**. The test source appears in series between the amplifier output and the PWM input. The loop graph switches to the command measurement Tₘ. Select **Signed T** if you want the physical signed phase on the graph.
3. Select **B · Divider**. The AC source moves to the junction of Rh and Ch before the feedback input. The graph now shows the divider return. The badge underneath the schematic names the selected ratio. The inactive point is a wire.
4. Open **SIMPLIS**. Inspect the circuit type, source terminals and sign. **Show on schematic** takes you back to those same terminals. Changing **Injection point** on the export page also changes the graph and the schematic.
5. Choose the active **Compare** button. **Save comparison .sxsch** and the main **Save .sxsch** use the same circuit. Simulate that sheet, verify POP and export one loop trace in Hz, dB and degrees. Set Imported phase to the convention on the exported probe.

The two projects under **Examples/Matched_Ports** are ready to open. They have the same components, 11 V input, 5 A load and electrical revision. The selected injection differs.

| Measurement | Source + | Source − | Signed loop ratio | Calculated crossover | Calculated phase margin |
| --- | --- | --- | --- | ---: | ---: |
| A · Command | VC | VCA | −VCA/VC | 2.7272 kHz | 83.87° |
| B · Divider | FBT | FBM | −FBM/FBT | 2.7791 kHz | 83.20° |

Both retain the same **11.5687 dB sampled gain margin**. Neither measurement has a resolved Bode phase crossover in this sweep. The sampled margin and Bode gain margin answer different questions.

## Which comparison is valid?

- The green **Linked** badge means that Studio and the selected export use the same injection location. The Bode gain margin on the loop graph belongs to that point. The top design strip retains Tᵥ and sampled stability.
- **Tᵥ · Design only** is the mathematical voltage-loop cut. It has no standalone AC source. With this view selected the badge shows which physical port the export uses. Click its marker or use **Link plot** to compare directly.
- **A** measures the fundamental return to the PWM command. The buffered Studio reference is dedicated to A and uses the signed probe. The generic model allows command injection without requiring that buffered reference.
- **B** measures the return to the feedback input. The return net follows the actual sense wiring. OUT is the load, V1 is the first-stage node, and FBM blends the two. A separate droop path remains closed around B. With a single unloaded sense path and no droop the two measurements can coincide.
- The **embedded Renesas AC** model exposes B. The shared COMP output does not let you break the internal error-amplifier-to-PWM connection. Choosing A offers a change to the buffered reference. Accepting it replaces the simulated controller model. Startup has no AC test. The combined behavioral optocoupler input and split-feedback restrictions are detailed in Source/README.md.
- **Return** shows the raw signal ratio. **Signed T** negates that ratio. **DC 180°** rotates the graph and critical line together. The curves and the operating point keep their original numerical values. Check the physical probe sign when importing a trace.

## Evidence and limits

Studio checks the numeric AC source connections, the reconstructed schematic, the Bode probe terminals and phase inversion. An identifiable conflicting trace header is rejected. A file containing only numbers cannot prove its origin. Check the circuit, sensing tap, line and load, timing and sweep. The comparison uses the exported AC sweep within the applicable analysis range. The dashboard and guide use the base band up to half the switching frequency.

The included results are analytical predictions and offline file checks. They do not establish native SIMPLIS convergence, measured agreement, or hardware performance. Device dynamics, idealizations, split-node loading and reset implementations can still affect correlation.

## Kit contents

- **Source/validation** holds the audit logs and the released HTML checksum.
- **Examples/Matched_Ports** contains the command and divider projects with paired .sxsch, .net and analytical CSV files. **Examples/Injection_Lab** adds a four-phase droop exercise. The other two example folders contain Renesas AC and startup exports.
- **Source** contains the TypeScript, JavaScript, model libraries, eight built-in projects and verification scripts. From Source run `python build.py` to reproduce the standalone HTML using the included compiled JavaScript. See Source/README.md for full build and test instructions.
- **Renesas_Model_Review.pdf** is the earlier device review. Its model assumptions, nominal-only setting and driver R8 correction still apply. Follow your Renesas license terms for the supplied libraries and derived files.
