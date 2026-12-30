# Converter Studio 1.0.0-preview.10

This standalone HTML works offline. Save a design in the prior version and use Open in this version to continue. Project format 2 and the solver identifier remain unchanged.

## Preview 10 inductor selection

The build embeds [catalog/coilcraft.json](catalog/coilcraft.json). See [the measurement notes](catalog/README.md) for sources and screening assumptions. The TypeScript in web/coils.ts validates fits and implements the temperature law. The selection dialog lives in src/51-coils.js. Numeric values in own remain authoritative. Project metadata in extra.coils ties each fitted L or Lf to a part number, DCR basis and winding temperature. A manual override detaches the corresponding identifier. WCA units carry explicit values. The parent design retains the fit.

Run `python catalog/check_catalog.py`, `python audit_coils.py` and `python audit_coil_ui.py` from this folder. The two browser checks need a built Converter_Studio.html and Python Playwright with Chromium. Set BROWSER to use an existing Chromium executable. To reproduce the new examples run `python ../Examples/Coilcraft_SIMPLIS/generate.py` followed by `python ../Examples/Coilcraft_SIMPLIS/Vendor_AC/generate.py`. These scripts write generated files. Keep measured curves in a separate folder. No native SIMPLIS runtime is involved in these checks.

## Measurement windows and endpoint analysis

- web/live.ts creates a child document during a user click. It uses direct window references, local in-memory results and the existing scope renderers. Closing the popup disposes its observers and dedicated worker request. The child does not fetch a URL or keep a copy of the project.
- web/tolerances.ts validates the profile, computes resistance limits and preserves exact additive endpoints in the solver’s paired factors. src/49-wca.js manages the editor, hold-at-nominal selection, batches and report fields. New projects use M55342E assumptions. Previous explicit component limits remain overrides.
- src/11-tasks.js evaluates bounded endpoint batches in an offline worker. src/10-design.js applies the same divider, shunt and ramp corrections for worker calculations and reopened equivalent circuits. src/07-worst.js retains the targeted search over several loop metrics.
- web/trace.ts handles tagged CSVs, resonance coverage and margin calculations. web/project.ts uses the updated physical revision for affected inline and winding designs. Load prior saved designs through Open. Check the returned project warnings.
- Test logs in validation refer to the exact standalone file identified by html.sha256. Tests run in an offline Chromium environment. None starts the native SIMPLIS application.

## Periodic probes and correlation

The scope and operating-point comparison are documented in the kit README. The probe registry in src/11-tasks.js derives additional rows from the periodic solution. src/04-buck.js supplies phase samples in time order. When an ISL73847SEH pair is selected, each controller drives two phases 180° apart. Both the scope and operating-point table use the physical numbering on the drawing. Aggregate rows and original solver arrays keep their original order. A current direction is attached to each measured branch. Converter output polarity is signed on the scope. POP uses output magnitude.

- web/wire.ts validates signal IDs, common returns and cursor edge selection. src/36-canvas.js tags wire segments. src/48-wires.js handles wire picking, keyboard navigation and device highlighting.
- web/oscillator.ts integrates nonuniform piecewise-linear samples for mean and RMS. It preserves both values at a switching edge and gives the edge itself zero time weight. src/46-oscillator.js provides AC subtraction, per-unit lanes, Solo, two cursors and CSV.
- web/correlation.ts parses a tagged operating-point template or raw samples. src/47-correlation.js compares observations against the model in the loop dialog. The references come from the same operating point and adjustment as the comparison. A saved check restores supported tolerance and reference criteria with the observations. Raw CSV data has no identity protection. No native solver runs in the browser.
- Format 2 stores channel IDs in view.channels. Absence of channels leaves the earlier project shape intact. Electrical identity excludes instrumentation state. Periodic waveforms, temporary coupling, view zoom, cursor positions and user observations are not serialized.

## Linked measurements

Overview, Feedback and Injections contain selectable A and B markers. Click a marker or press Enter or Space when focused. A source symbol in the enlarged view shows its positive and negative pins. The selected ratio is also visible in the badge under the circuit and on the SIMPLIS page. The chart control and export selector use the same routing. Settings travel in the format-2 project view. A selected physical measurement takes precedence over a conflicting legacy export setting. If the saved model cannot supply that measurement, the user must choose a supported point or model before export. No physical parameter or solver revision is changed by a probe selection.

| Circuit | A · Command | B · Feedback input |
| --- | --- | --- |
| Studio model | VC (+) and VCA (−) | FBT (+) and OUT, V1 or FBM (−) where supported |
| As built, with or without FET capacitance | Same | Same |
| Studio buffered reference | Signed −VCA/VC | Unavailable |
| Embedded Renesas AC | Internal, requires a change of model | FBT (+) and the selected tap (−) |
| Renesas startup | No AC | No AC |

The signed probe equals minus return over drive. The exported deck is checked against the requested node pair independently of the schematic generator. The reconstructed sheet must have one enabled Loop gain probe with the expected ratio, net order and sign. A check failure blocks the download. The comparison uses that same compiled circuit and the actual AC sweep. Matching the injection leaves the electrical assumptions of each circuit intact.

**Circuit equations.** For a single feedback input without droop, an unloaded scalar return is invariant to moving the test source around the same path. This approximation is used for eligible non-buck circuits. For a loaded Rh–Ch junction, k = 1 + Rh/Rin, τ = Rh Ch, and Vinj = FBT − FBM. Nodal balance gives (k + sτ) FBT = OUT + sτ V1 + (1 + sτ) Vinj. Without droop, the reduced return is Tdivider = Tm + (1 + Tm)(k − 1)/(1 + sτ). BuckExact handles the additional load-line path explicitly. The analysis neglects signal current drawn from the rails by the test network. The generic model blocks unsupported split networks, including a feedback OTA with signal feedthrough and the parallel TL431 split. With a single behavioral optocoupler path, B feeds the complete feedback model. A hardware break at only the top resistor can bypass another branch.

**Trace validation.** Three-column Studio downloads carry signed phase with port, model and design revision in the header. The importer rejects an explicit conflict, including a named instrument ratio at another tap. Plain numerical data cannot establish provenance. Use the original sheet and confirm the physical sign, bias, POP frequency and sweep before correlating. The optional V2 sensitivity estimate changes only the comparison assumptions.

## Phase references

The Circuit loop selector defaults to **DC 180°**. Pick **Return** for the physical output/input ratio R = −T or **Signed T** for the conventional loop. The preference stays local to the browser where storage is available. It does not edit the electrical design. SIMPLIS probe polarity and imported data convention are separate settings.

Let θ₀ be the low-frequency limit of the continuous signed phase. The relative display uses φ(f) = 180° + ∠T(f) − θ₀. Its critical line is −θ₀ modulo 360°. The chart estimates the limit from the exact response below the visible band. The checks use decreasing decades from one millionth to one billionth of the switching rate and look for convergence to a multiple of 90°. If the limit cannot be resolved the chart uses raw return. The leftmost frequency remains positive. Circuit and comparison overlays use a common reference for both curves. The voltage plot, control cuts and report use the voltage loop as their common reference. Individual plant, impedance, line and load responses retain their physical phase.

**Injections** on the loop plot compares the design loop, command return and supported divider paths at the same bias. Select a row for the loop path or expand the frequency comparison to read the signed and raw phases side by side. Crossover and phase margin describe the first falling crossing in the comparison band. The Bode gain margin uses the least margin among resolved phase crossings in that band. A dash means a value was unavailable. The guide stops just below half the per-phase switching frequency. A wider SIMPLIS comparison can expose further crossings. Inspect all of them, particularly if the design has a second LC stage. The dashboard retains the sampled gain margin.

**Curve CSVs** retain the signed response columns and append divider data where supported, physical return phase, display phase, mode and critical line. Each loop’s display column follows its individual Circuit view. Derived divider data stops below half the phase switching rate. The separate three-column comparison downloads always contain signed T. Studio recognizes its signed reference headers automatically. When importing a SIMPLIS trace use its actual probe sign. The plot selector rotates both traces by the same amount and leaves residuals unchanged.

## Circuit workspace

- Choose Examples and open the four-phase buck. Example 08 starts at 1 mΩ per winding with a separate 2 mΩ inline shunt per phase. Choose Baseline and Set new baseline before testing a different variable. In Auto sizing, choose Hold fitted parts. Manual inputs stay editable. Return to Auto sizing to let dependent components follow the new inputs.
- Use Ctrl+K to find a component reference, such as C2, DCR or Rs1. The numeric field is selected on desktop for these direct matches. Use Find part, Zoom to part and the phase picker for a crowded drawing. Phase components share design parameters. The application assumes matched phases.
- Select MLCC to edit ceramics or COUT for the main bank. Quantities are per parallel group. When reopening a project saved with held parts, check the per-part values. Derived equivalents are recalculated. Older held designs may have stored stale totals.
- The checks button groups findings and links them to their tools. Use Verify and Worst case to run the separate tolerance search. The checked design can fail its tolerances even with a stable nominal loop. Results are session-specific and invalidate after a physical edit.
- The SIMPLIS entry opens the export workspace directly. The comparison button uses the active source and circuit. Select the buffered reference explicitly for the isolated Tm circuit. Inspect the displayed probe and sign. The V2 toggle keeps the imported data. A new exported file and the estimate are separate operations.
- The preview release number is 1.0.0-preview.10. Project files retain format 2 and engine identifier 1.0.0-preview.3 for compatibility with the existing numerical solver.

## Electrical model

- Click L or DCR to set winding resistance at operating temperature. The buck uses one value per identical phase. Lf carries its own DCR. Set the shunt separately. Winding sensing reuses the winding resistance without another series drop. Earlier buck projects without a winding value start at zero unless they already specified winding sensing. Check older designs for the series drop of an inline shunt, which now participates in the power path.
- With the ISL73847SEH and ISL73041SEH selected, use the embedded Renesas option for supported 2, 4 and 6 phase designs. SIMPLIS schematics and netlists carry the models. In startup, the ISL74420SLH is included if selected. External synchronization for POP and AC uses ideal clocks at twice the phase frequency. Fitted EPC parameters still describe approximate switches.
- Compare Renesas loop uses divider injection. Use the V2 estimate to test sensitivity to current gain and slope ramp. The separate Tm test uses command injection. Use the appropriate Bode margin for each. The dashboard sampled gain margin tests a different stability condition.
- The models folder holds the supplied libraries as received. The builder verifies their hashes. src/models.js resolves the malformed ISL73041 R8 expression at line 131 to its nominal 0.9 Ω branch in exports only. Use STAT=0. See the review in the kit for assumptions and references.

## Try the same design three ways

1. On the Circuit screen, select the output capacitor. Increase Main bank quantity from one to two in the starter two-phase buck. The dashed baseline stays at the same input voltage and load. Choose Changes above the inspector to see the edited inputs and the new results.
2. Select Studio for a wide schematic, Quad for equal panels or Focus for a larger schematic and inspector. Drag the horizontal and vertical dividers to adjust the split. Double-click a divider to reset its size or select it with the keyboard and use the arrow keys. Home resets that divider. Layout ratios are remembered where storage is available.
3. In the lower-right pane, open the Load step selector. Try Design changes to follow the effect of an edit or Live equations to read the explanation for the selected part. Output impedance, waveforms, a control diagram and the parts list are available in the same menu.
4. Move the pointer over gain or phase to inspect both plots at one frequency. The arrow keys also move the cursor. The top strip reports the Tv voltage loop and sampled stability. Choosing Tm or Divider changes the plotted measurement and displays its separate Bode margin when available. For either linked measurement, the diagonal arrow opens the SIMPLIS comparison.
5. Expand a pane with its corner icon and press Escape to restore. F6 moves through the visible panes. The left rail opens all 14 tools. Use Show circuit on a detail page to bring back the circuit. On narrow screens the tiles stack, and the navigation moves to the bottom.

## Rebuild

Run these commands from this directory with Node.js, npm and Python 3. The package pins TypeScript 5.9.3. The compiler is needed only to change the TypeScript sources. The generated src/project.js is also included.

```sh
npm ci
npm run compile
python build.py
```

The resulting Converter_Studio.html has the same contents as the distributed preview. No other file is needed at runtime. The optional Python export requires its own dependencies and the companion model in companion/.

## Where to edit

- web/panes.ts stores the independent split ratios, sizing bounds, and pointer and keyboard handling.
- web/scope.ts defines the shared phase reference and renders the synchronized gain and phase plots. The low-frequency estimator and common crossover calculations live in src/11-tasks.js.
- src/44-injections.js contains the live measurements, signal paths and explanations. src/23-plot.js shares the voltage-loop display convention with control cuts, detailed analysis and reports.
- web/files.ts manages local recovery. Explicit project saves are the portable record. web/workbench.ts manages search, sizing, and design checks. src/workspace4.css contains preview styles.
- src/43-studio.js integrates the navigation, editor, secondary measurement pane, baseline and detailed tools. src/lab.css provides the visual theme and responsive layouts.
- src/39-workspace.js through src/42-main.js contain the existing workspace integration adjusted for the preview. src/34-report.js generates, verifies and compares the selected circuit.
- web/ports.ts resolves the measurement and checks source terminals, numeric node maps and probe readback. src/45-ports.js links the project, chart, guide and simulator. src/36-canvas.js and src/markers.css draw the test points and enlarged view. web/trace.ts checks imported trace identity.

## Verification

```sh
python -m pip install playwright numpy scipy
python -m playwright install chromium
python test_preview.py
python audit_phase.py
python audit_ports.py
python audit_wires.py
python audit_correlation.py
python audit_delivery.py
python audit_live.py
python audit_units.py
python audit_endpoints.py
python audit_endpoints.py --two-stage
python audit_workspace8.py
python audit_measurements.py
python audit_physical.py
node tests/electrical/verify_physical.js
node tests/electrical/verify_probes.js --extended
node tests/electrical/verify_scope.js
node tests/electrical/verify_injections.js
python audit_matrix.py
python audit_workflows.py
python audit_navigation.py
python audit_canvas.py
python audit_analysis.py
python audit_examples.py
python test_renesas.py
node tests/electrical/verify_native.js
node tests/renesas/verify.js
node tests/renesas/fixed.js
node tests/renesas/copper.js
python companion/pcm_models.py
```

BROWSER can point to an existing Chromium executable. The validation directory contains the results. phase.log records the offline chart checks and synthetic raw trace. injections.log compares the switched responses with reference values from before the display change. ports.log records click-through, project reopen, corrupt-pair rejection and example downloads. Run python audit_ports.py with a fresh destination directory to retain the two matched projects and exports. The browser suite covers eight built-in projects, three layout presets at ten screen sizes, all 14 tools and offline downloads. Pass a new output directory to test_renesas.py to retain example downloads.

The static electrical regression covers 34 normalized reference pairs and 272 more combinations. Of the 34, 32 retain their archived identities. Cases 25 and 26 have new references in renesas_sha256.json for the updated Renesas bias and embedding. Additional tests exercise 12 embedded pairs and 24 DCR export cases. The Python companion uses a reduced model and flags omitted elements in generated scripts. The generated CSV round trips verify the importer. Native SIMPLIS convergence, Windows rendering, correlation against measured traces and hardware performance remain unverified.

### Verify parity with Preview 6

For an optional direct comparison, run `node tests/electrical/phase_parity.js path/to/Converter_Studio_Preview_6.html` from Source with a trusted copy of the original file. The script executes the solver from both local HTML files. It checks operating point and stability quantities and compares the real and imaginary parts of all eight original responses at every grid point for all eight projects. See validation/phase_parity.log. The reference SHA-256 was 0bd4b307ad75263dc05db0ddc89858087efe666f0c81cbd1554867dbb403524c. The extra divider data is checked separately in verify_injections.js.


## Preview 9 stress and cycle checks

The fitted design, controller and operating point are sent to the worker in src/11b-stress.js. Each periodic solution contributes branch measurements. A missing or unstable solution is excluded and labeled. The derating and per-bias accounting in web/stress.ts operate on the results. The UI and CSV in src/50-stress.js use the same rows. The active design and its baseline accept validated optional extra.psa fields. They are intentionally absent from the electrical fingerprint. Example limits are user assumptions.

Run the following commands in Source after building.

- node tests/electrical/verify_stress.js
- python audit_stress.py
- python audit_endpoints.py
- python audit_delivery.py

Use BROWSER to select Chromium. The stress UI test needs the sibling Investigation and Examples folders. Setting PSA_EXAMPLES to an empty existing directory also writes the eight example sheets. For a fresh simulation package use Investigation/SIMPLIS/generate.py in a new directory. See the script header for usage. The independent and sensitivity folders provide additional reproduction instructions.
