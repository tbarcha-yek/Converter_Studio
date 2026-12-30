# Evidence for Preview 10

html.sha256 identifies the standalone app. Numbers in the SIMPLIS examples are predictions. No diagnostic or test here invokes a native SIMPLIS solver.

- catalog.log checks 56 rows and 468 electrical entries against the flat table. coils.log covers the 224 L and Lf fits at both DCR bases plus temperature scaling, imports, recovery, undo, overrides, held values and multiphase behavior.
- coil_ui.log covers the selector at four viewport widths, ratings and quantities, the parts-stress CSV, report and schematic. coil_runs.log records the seven saved projects and 14 schematic/netlist pairs. coil_vendor.log covers the two optional Renesas AC pairs and their signed divider traces. Regeneration uses the compiled offline app.
- endpoints.log covers all 16,384 endpoints of the first buck and selected endpoints of the other examples. The original 112 unstable endpoints are reproduced. stress.log covers all eight projects. stress_physics.log checks the topology-specific stress calculations.
- diagnostics.log covers regeneration of the earlier 20 diagnostic schematics. Their circuit files match Preview 9 byte for byte. Check.txt records the new version and standalone checksum.
- Other logs cover navigation, scope and measurement ports, waveform and model inputs, the reference power stages, corners, controller integration and regression examples. phase_parity.log uses the archived Preview 6 standalone file as a comparison input.
