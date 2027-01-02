# VPX clocks and enable interfaces

Read `Clock_notes.pdf` for the phase derivation, timing screen, area assumptions and source links. `Clock_S1.pdf` and `Clock_S2.pdf` are the KiCad schematic exports. Each project is separate. Only the named external clock, bias, supervisory, ground and supply connections cross a project boundary. In particular, keep the two TRIM nets, like-numbered internal links and the two TI EN_SEQ capacitors local to their own circuits.

## Reproduction

Run from this folder with Python 3.10 or later. The hardware check uses KiCad CLI 10 and XML exports in the adjacent Hardware directory. Without `--hardware` it tests the two clock sheets only. Use `--refresh` to intentionally replace the two schematic PDFs, ERC logs and exported connection tables after edits.

```sh
python -B verify_clocks.py --hardware
python -B phase_search.py > phase_run.txt
python -B clock_parts.py
python -B clock_report.py
```

The report renderer uses ReportLab and Inter. Set INTER_DIR to a directory containing Inter_400Regular.ttf and Inter_700Bold.ttf. The PDF includes explanatory text specific to the selected angles. Recheck that text if component choices, timing or loading change.

`architecture.py` is an optional vector revision utility for the system diagram. The default input is Architecture_source_v18.pdf, a historical vector template. The revised diagram is in the parent folder. It uses PyMuPDF 1.26.6, `Clock_sync.csv`, and the adjacent `System_power.csv` and `Rail_summary.csv` to regenerate `VPX_Power_Architecture_v22.pdf`. It expects the original PDF dimensions, embedded fonts, text block order and 1 MHz topology.

## Review scope

- `Clock_sync.csv` contains angles at the source pins. Divide the reference angle by the controller division ratio for the corresponding PWM time offset, then account for divider state, path delay and switching dynamics. Each clock leader has its own time origin.
- `Phase_search.csv` ranks candidate straps by the largest sampled AC RMS current and then nominal AC RMS, largest minimum gap and ascending angle tuple. First_max_index0 counts cases from zero. S1 uses the three bus voltages in increasing order. S2 varies bus voltage, U2 delay, U1 delay and frequency in the nested order shown in `phase_search.py` with frequency changing fastest. `Phase_sensitivity.csv` adds independent ±25 ns shifts on S1 or extra ±14 ns core-pair skew on S2. These ideal pulse calculations guide strap selection only.
- `Clock_BOM.csv`, `Clock_area.csv` and `Clock_zones.csv` describe 58 reserved footprints and eight independent placement rectangles. Probe pads count as footprints. Netlist checks include the 0.8 V reference, droop, compensation, fault coupling and separate soft-start wiring.
- `Clock_stress.csv` records component assumptions. MODEL marks calculated comparisons. OPEN requires additional evidence. HOLD flags the six EP receiver supplies for derating review. Confirm mission approval, radiation suitability, component styles, thermal limits, pin overshoot and off-state isolation. The configuration needs startup, loss-of-sync, recovery and phase measurements on hardware.
