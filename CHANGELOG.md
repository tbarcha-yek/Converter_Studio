# Converter Studio release notes

## 0.4.3

- Split the power-stage drive and the subtractive inductor feedback into visible blocks. Use the local capacitor voltage, correct duty fraction or DCM gate for the selected circuit. Distinguish signal perturbations with hats and keep operating-point quantities separate.
- Open a resizable block inspector with internal diagrams, local equations, parameter values, model limits and simplified expressions. Added zoom, pan, fit, expansion and a separate area for damping networks.
- Added DC balances, book notation, cross-model comparison and copy-only simplifications to Equations. Enlarged the typesetting and updated text and LaTeX exports.
- Added the Chapter 25 buck input-current law and physical single-phase synchronous buck switching circuit. Analytical input impedance includes balanced CCM phases. The switching solution omits buck dead-time diode conduction and cannot measure interleaved input impedance.
- Verification passed 74/74 diagram checks and 463/463 complex sweeps. The printed comparisons retain two differences. The p. 344 forward DCM gain is 84.14694 V/V against 84.2 ± 0.05 V/V. The pp. 186–187 active-clamp analyzer crossover is 15,146.956 Hz against 15,200 ± 50 Hz. The original tolerances and supplied companion source remain unchanged.

## 0.4.2

This release carries forward the 0.4.1 fixes.

- **D09** Fixed controllers ignore the inactive sizing target. If initial gain is below unity, the loop scan extends to lower decades with an explicit search limit.
- **D10** Validate TL431 sizing using the selected zero, component values and resulting pole. Old hidden equivalent poles no longer reject otherwise valid designs.
- **D11** Use the load's incremental conductance when suggesting a zero. Identify a right-half-plane estimate and use a separate starting frequency without attempting pole cancellation.
- **D12** Preserve the fitted optocoupler network across operating-point edits. Refresh the equivalent Type II values on load and save. If a saved draft has no valid bias, retain the physical parts and omit unavailable coefficients.
- **G03** Report incompatible feedback in the editor, voltage-loop view and diagram. Users can detach a controller or undo the circuit edit.
- **G06** Show model eligibility in the topology chooser and schematic before running the detailed analysis. Structural availability does not establish convergence or stability.

## 0.4.1

This release checks the feasibility of each switching orbit before displaying event-based results. The supplied Python companion is unchanged.

- **D01** Check open and closed comparator trips against the configured limit. An incompatible orbit makes the switching verdict unavailable. In the input-filter regression the solver rejects 47% and accepts 48%.
- **D02** Save pending edits before reading a project, including when reopening the current file or an alias.
- **D03** Clear results, export actions and the pending calculation before changing modes. Keep TL431 sizing suggestions separate from a previously fitted Type II controller.
- **D04** Reject unsupported phase-shift bridge resistance combinations when the freewheeling paths are unbalanced.
- **D05** Check the isolated post-filter poles and refine gain extrema from the complex admittance. Withhold a finite peak for unstable and undamped cases.
- **D06** Add the active design target to a shared adaptive grid for plots, crossing reports and CSV exports. The high-Q post-filter regression now detects all three Tv crossings.
- **D07** Supply the operating-point comparator command for active-clamp TL431 sizing and fixed parts. The Circuit view identifies the command estimate.
- **D08** Withhold dependent source-current stresses when cancellation makes the reconstructed mean unreliable.
- **G01 and G02** Include the operating point, damping network values, design identity and controller status on the diagram and SVG. Identify the active trace, measurement convention and reference units in loop CSV files. Parameter and operating-point exports carry a power-stage scope label and design ID.
- **G04** Show a separate Boundary state and the signed dominant cycle multiplier. Boundary does not count as a stable result.
- **G05** Retry a failed phase-shift bridge orbit from the analytical initial state, check periodic closure and record numerical diagnostics. The diode current-doubler example M61 now resolves to the boundary on both tested stacks. Four synchronous bridge builds still fail to settle. These remain unverified.

## Verification

The released tests exercise Linux/Tk, including the desktop workflows. The command-line book and voltage-loop checks deliberately keep the two out-of-tolerance printed comparisons. The [README](README.md) describes the original values, tolerances and how to rerun each test. No comparison target was changed to make a failing case pass.
