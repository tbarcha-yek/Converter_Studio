# Converter Studio · Preview 10

[Standalone HTML](Converter_Studio_Preview_10.html) · [SIMPLIS cases](Coilcraft_SIMPLIS.zip) · [Run guide](Preview_10/Examples/Coilcraft_SIMPLIS/README.md) · [Full kit](Converter_Studio_Preview_10_Kit.zip) · [Source](Preview_10/Source/) · [Coilcraft data](Preview_10/Source/catalog/README.md)

Use **Download raw file** on the HTML page and open the saved file in a desktop browser. No installation or connection is required. Select **Design → Real parts → Power inductors** or choose L directly on the schematic. The selector includes AE613PMM, AE611PYA, AE541PYA and AE526PGA for the primary power inductor and optional output filter. See [Preview 10](Preview_10/README.md) for model assumptions and the complete package.

The [seven reference designs](Preview_10/Examples/Coilcraft_SIMPLIS/Runs/) provide AC and load-release comparisons. The [two additional Renesas-model AC cases](Preview_10/Examples/Coilcraft_SIMPLIS/Vendor_AC/) include separate signed divider-B predictions. Studio checked the generated files offline. SIMPLIS measurements are still required.

The following instructions cover the earlier desktop project retained on this branch.

---

# Converter Studio 0.4.3

Build a peak current-mode converter, edit its schematic and press **F5** to solve for the duty or phase shift needed at the requested output voltage. Use **Voltage loop** to design a compensator and check stability. Open **Control diagram** to inspect the selected feedback paths. The application runs locally and uses the supplied Python models from *Peak Current-Mode Control Pocketbook*. All project files, results and verification data stay on your computer.

## What's new in 0.4.3

- Select **Power stage** on the control diagram to follow the applied voltage and the signed return from the first capacitor bank. Click any block or press **Enter** to inspect its internals, equations and numerical values.
- **Equations** opens in **Book form**. Choose **Full equations**, **Compare models** or **DC equations**. Try **Ideal buck stage** to reproduce the familiar Chapter 8 form without switch and winding drops.
- **Bode plots → Zin** now works for the default synchronous buck. Select **All three models** to compare the two averaged expressions against a complementary two-switch circuit.

See the [release notes](CHANGELOG.md) for the scope and known book differences.

### Before solving

Choose **Check model support** in the topology picker or schematic before running a solve. The button changes to **Analytical only**, **Check loop**, **Check design** or **Controller conflict** when a restriction applies. Select it to inspect model and injection-point eligibility. This quick check uses the entered source voltage. F5 evaluates the actual operating point, including input-filter drop, and the event solver then checks convergence.

If you add a second LC stage to a design with a fitted TL431, choose **Detach controller** to start a direct Type II design, or undo the filter edit. Ctrl+Z also restores a detached controller.

![Model compatibility and controller actions](docs/Model_support.png)

## Start the app

**Windows** — Extract the entire ZIP or clone the repository. In the directory containing `converter_studio.py`, double-click `Start_Converter_Studio.bat`. Leave the console open. The launcher looks for Python 3.10 or newer with Tcl/Tk. If NumPy or SciPy is missing, it offers to install the dependencies in a local `.venv` folder. This installation normally needs internet access. If you decline, the schematic editor is still available.

**macOS or Linux** — Open a terminal in the directory containing `converter_studio.py`. With Python 3.10 or newer and Tkinter installed, run the following commands. On some Linux distributions the Tk package is called `python3-tk`.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python converter_studio.py
```

**Existing Python environment** — Run `python -m tkinter` to check for a working Tk window. Install the packages with `python -m pip install -r requirements.txt` and launch with `python converter_studio.py`. A JSON path can follow the script name. The analysis requires NumPy 1.24 or newer and SciPy 1.10 or newer. No PDF reader, MATLAB or external circuit simulator is needed.

## Design a voltage loop

Choose **Book checks → Loop examples → Buck · Type II at 5 kHz → Open in Studio**. The example opens on **Voltage loop** with the published controller. For a custom converter, build your schematic, press **F5** and open **Voltage loop**. A project with no controller opens with a calculated preview.

1. Select a design method, enter the parameters and press **Calculate**. Enter the compensator zero and pole in Hz and the integrator coefficient ωI in rad/s. **Circuit** shows the network and both unit conventions. An entry change clears the previous result.
2. Read the crossover, phase margin, gain margin and largest cycle multiplier. Select **Stability** to see every detected crossing, the individual multipliers, half-clock gains, gain limits and model restrictions. Choose **Tv** in the plot list to return to the loop plot.
3. Choose **Control diagram** to follow the signal paths for the calculated preview. Select **Apply to design** in **Voltage loop** when ready. The physical network and selected tap are then fixed. Save the project to keep them. **Ctrl+Z** undoes the change. Leaving analysis without applying a preview discards it.
4. Return to the schematic, change the line or load and press **F5**. A fixed network stays in place at the new operating point. With an optocoupler, its small-signal gain is recalculated from the new bias. Keep the same components when comparing corners.

![The Chapter 10 voltage loop, crossover, phase margin and component values](docs/Voltage_loop.png)

### Selecting a controller

| Method | Inputs and result |
| --- | --- |
| Automatic corners | Start near the plant pole and the ESR zero. Cap the high-frequency pole at half the comparator clock and at the RHP zero, when present. Set the gain for the requested crossover. |
| Fixed zero and pole | Enter both break frequencies and a target crossover. Studio solves for the gain. |
| Target phase margin | Enter crossover and phase margin. Studio centers the Type II lead at crossover. A lead outside the realizable 0° to 90° interval is rejected. |
| Fixed Type II | Enter ωI, the zero, pole and R1. These are the values used to regenerate the network after applying the design. |
| Component values | Enter R1 and R2 in kΩ, C1 in nF and C2 in pF. Use this mode to evaluate preferred component values. |
| Size TL431 network | For an isolated converter, specify the target, zero, CTR, Ru and Rpu. The companion sizes the output-fed LED resistor and C1 for the chosen operating point. |
| TL431 + optocoupler | Enter the physical values, including CTR as a ratio. Inspect bias and voltage headroom in **Circuit**. Change CTR and repeat at both extremes. |

For a direct Type II network, the controller is A(s) = ωI (1 + s/ωz) / [s (1 + s/ωp)]. The inverting sign is represented by the feedback summer. R1 is the input resistor at the virtual ground. The feedback network is R2 in series with C1, in parallel with C2. Equation 10.4 gives C1 + C2 = 1/(R1 ωI), C2 = (C1 + C2) ωz/ωp and R2 = 1/(ωz C1). The error amplifier is ideal. Reference bias and the lower divider resistor require separate selection.

The zero estimate uses incremental load conductance. A calculated right-half-plane pole cannot be cancelled by a stable zero. When no positive pole estimate is available Studio starts the zero at one fifth of the suggested crossover, capped at half the selected high-frequency pole, and asks for a manual check.

The starting crossover is an editable estimate. Studio begins at Fs/10 for CCM or Fs/20 for DCM, with additional ceilings of 0.075 Fs for forward and bridge stages, one quarter of a positive RHP-zero frequency and one fifth of a second LC resonance. Automatic corners use the main bank and its low-frequency equivalent ESR. The zero is capped at half the chosen pole if necessary. Networks with extra poles can need manual placement. For multiple power-stage crossings a requested unity point can differ from the first downward crossing.

The gain adjustment uses the analytical sensed plant at the target frequency. With an input filter it uses the switching plant where supported. Boost and inverting buck-boost in DCM require the switching plant. Final crossover and phase margin are measured afresh with the closed compensator. The analytical design target and switching result can differ.

### Follow the control diagram

The diagram tracks the selected design, operating mode and calculated controller. Use **Power stage**, **Current loop**, **Voltage loop** and **Feedforward** to isolate a path. Hats mark small-signal variables. Uppercase voltages, currents and duty fractions specify the operating point. Use **Expand** to open a larger canvas. Drag empty space to pan, use **Ctrl + wheel** or **+ / −** to zoom, and **Fit** or **0** to reset. The left and right arrows select blocks and **Enter** opens the selected block. **Export SVG** writes the complete diagram with its labels and settings. A dashed outer path indicates that no controller is available.

![Buck current loop, voltage return and feedforward paths](docs/Control_diagram.png)

#### Where the opposing voltage comes from

The switch drive sends a voltage to the positive side of the inductor summer. The negative side receives the bank voltage through the indicated coefficient. This return is present with the outer voltage loop open. With a post-filter it always comes from the first bank, even when the controller measures the load.

| Stage | Voltage entering the negative port in CCM | Reference |
| --- | --- | --- |
| Buck and interleaved buck | v̂₁ per inductor | Eq. 1.2 and Ch. 17 |
| Forward, active clamp, push-pull and full bridge | v̂₁ per output inductor before leakage and commutation corrections | Chs. 18–21 |
| Boost and inverting buck-boost | (1 − D) v̂ₒ during energy delivery, using positive output magnitude for the inverting stage | Eq. 22.8 and §23.2 |
| Flyback | (1 − De) v̂ₒ referred to the secondary, with L = n²Lm | §§24.2–3 |

In the first two rows v̂₁ equals v̂ₒ when there is only one bank. The current doubler uses one inductor period of two clocks. In DCM the conduction interval changes with the perturbation. The return uses a gate and a moving-edge term. No constant CCM gain is assigned to that branch.

![Boost diagram with the negative D′ return and the duty path](docs/Boost_diagram.png)

#### Inspect a block

Click **Inductor feedback** in the 22 V to 48 V boost example. At 2 A the power-stage multiplier is 0.44848. The separate orange kr coefficient acts on the comparator. The **Pocket** tab shows the equations for the stage and its equivalent current-loop port. The latter replaces the whole inner loop when solving the load network. Do not cascade it with the individual PWM and sense blocks.

![Feedback gain and internal balance for the boost example](docs/Block_inspector.png)

**Refined** replaces the two static feedforward gains where the book supplies a frequency-dependent model. **Exact** uses periodic states and event-time sensitivities. Some blocks have no independent scalar transfer in that model. The inspector identifies these cases and shows the appropriate local or circuit relations. An unavailable plant is flagged even when the equation for a passive part still exists. **Simplified** isolates a limiting case for the selected block. Use **A +** and **A −** to change equation size. Select an available timing or ideal-stage comparison to solve a temporary copy. Changes leave the project and Bode plots intact.

In CCM the signed coefficients kf and kr enter the comparator sum before Fm. The reference circuit at 11 V has Ri = 0.33 V/A, Fm = 0.6313 V⁻¹, kf = −0.06182 and kr = 0.088. These are the contributions from the slope equations. Transformer, clamp, commutation and energy-transfer dynamics remain in the power stage. **Equations** provides the full open-loop plant expressions. In DCM a fresh current pulse begins each cycle. The diagram shows the physical trip, artificial ramp and delay in place of the CCM feedforward gains.

| Design | Example SVGs exported from the app |
| --- | --- |
| Buck | [Single phase](docs/control/buck.svg) · [Four phases](docs/control/multi.svg) · [Split feedback](docs/control/post_split.svg) |
| Forward | [Two-switch](docs/control/two.svg) · [Reset winding](docs/control/reset.svg) · [Active clamp](docs/control/clamp.svg) · [Optocoupler](docs/control/opto_a_22_15_10.svg) |
| Push-pull and full bridge | [Push-pull](docs/control/push.svg) · [Current doubler](docs/control/doubler.svg) · [PWM bridge](docs/control/sr_pwm.svg) · [Phase-shifted bridge](docs/control/shift.svg) |
| Boost and inverting buck-boost | [Boost](docs/control/boost.svg) · [Inverting buck-boost](docs/control/bb.svg) |
| Flyback | [Design A in CCM](docs/control/fly_a.svg) · [Design B in DCM](docs/control/fly_b.svg) · [Two-switch](docs/control/fly_c.svg) |

With an output post-filter, choose **Load**, **First bank** or **Split** feedback. The split signal is (vo + sτ v1)/(k + sτ). A finite passive network has Rh = R1(k − 1) and Ch = τ/Rh. The limiting case k = 1 provides only a mathematical response. The reported load disturbance stays at the actual load under all three choices. In the Chapter 16 example these taps give 7.25, 11.45 and 11.60 dB of gain margin, respectively.

### Read stability and measurement results

- **Tv** compares the ordinary return ratio from the event solution with the analytical loop. **Tm** shows the analyzer reading alongside Tv and the folded response T★. The diamond markers and phase margins refer to the first named trace. The **Tm** view uses Tm for the top-line crossover and phase margin. The other views use Tv, or the explicitly labeled analytical fallback.
- The sweep begins with 600 logarithmic samples ending at 0.499 Fs. It adds the active sizing target and adaptively refines sharp gain and phase changes. The plot, crossings and CSV share the same samples. Fixed networks start at the lower of 10 Hz and Fs/1000. Sizing can reduce this to one hundredth of the target. When a response starts at or below unity, the scan steps downward to bracket the crossing or reach the lower limit of 0.001 rad/s. Studio refines bracketed unity crossings and follows the unwrapped phase. The first downward crossing sets the summary. **Stability** shows the direction of every resolved crossing. Very narrow peaks and behavior below the first sample may be missed.
- The stability verdict uses all closed-loop multipliers over the full switching cycle. The companion considers the orbit stable when the largest magnitude is below 1 − 10⁻⁹. **Boundary** marks a largest multiplier magnitude within 10⁻⁹ of one. The Stability view lists the signed dominant mode. An event trip at or beyond the configured limit invalidates the switching result. The displayed gain margin is the increase in compensator gain at fixed corners allowed by the folded gain or the multiplier search. A circuit search can also return a lower gain limit. The finite search can miss narrow bands. An unresolved boundary appears as a dash.
- The analytical reserve at a negative-real-axis crossing through Fs/2 is reported separately. With the 2 mΩ buck and a 25 kHz compensator pole, the analytical gain margin is 12.51 dB and the switching model gives 14.67 dB. For a multiphase circuit, a single folded trace cannot describe all trip modes. The verdict still uses every mode.
- **Unverified** means the selected configuration has no matching switching model or the orbit calculation failed. Examples include certain lossy multiphase circuits, a parallel resistor across the post-filter inductor, or incompatible source, bank and feedback combinations. The analytical curve can still be useful. See **Stability** for the specific reason. No gain margin or stable verdict is inferred from phase margin alone.
- **A**, **Zo**, **Gvg** and **Zin** show the compensator, closed-loop output impedance, closed-loop line response and closed-loop input impedance where available. An unstable operating point has no stable steady-state sinusoidal response. Treat its curves as linearized diagnostics. **CSV** exports the design ID, controller state, network, results, crossings, notes and active response samples with channel-specific units. Parameter and nominal tables cover the power stage. Use the same design ID to pair them with an applied controller. **SVG** exports the displayed Bode plot.

### Active-clamp damping

The diagram includes active damping values, timing, controller status, operating point and a design ID. The exported SVG carries these details. The active-clamp TL431 calculation uses the same command estimate as the operating-point view.

![Active-clamp diagram showing damping](docs/Clamp_diagram.png)

### Isolated feedback

The Chapter 28 implementation uses the output-fed LED with no series R2 or external C2. It uses the companion defaults for the remaining parts, including Vdd = 5 V, Voff = 1.4 V, kd = 3, Rb = 1 kΩ, τ0 = 1.6 µs and Co = 4.2 nF. The physical network drives an equivalent Type II response with ωI = kp ωz. This option is available on isolated designs with one output bank. Automatic sizing assumes a resistive load and one output branch without an input filter. Other optocoupler circuits, including quiet LED supplies, are outside this release.

![TL431 feedback components and optocoupler bias](docs/Optocoupler.png)

The [isolated diagram](docs/Opto_diagram.png) separates the LED feed and the divider path. Select **LED and divider paths** to compare their contributions to Tv. **Feedback injection points** shows what is read when the other path remains closed. In §28.14, at 300 Hz the whole loop is about 31 dB while a break in the divider measures only about 0.8 dB.

## Voltage-loop verification

Choose **Book checks → Loop examples** or open **Loop examples** from **Voltage loop**. Select **Check selected** or **Run all**, then **Review 1 flag** for the exception. **Export CSV** includes completed cases across all filters. Reference settings are kept separately from editable copies. The [release results](docs/Converter_Studio_v0.4.3_Loop_Verification.csv) identify each input, page, measured quantity, printed value, calculation, difference and tolerance.

| Converter family | Worked cases | Checks passed |
| --- | ---: | ---: |
| Buck | 21 | 98 / 98 |
| Forward | 30 | 127 / 128 |
| Push-pull | 7 | 27 / 27 |
| Full bridge | 5 | 17 / 17 |
| Boost | 3 | 12 / 12 |
| Inverting buck-boost | 3 | 10 / 10 |
| Flyback | 8 | 33 / 33 |
| **Total** | **77** | **324 / 325** |

Numeric checks use half a unit at the last printed digit. Stability flags must match exactly. The reference circuits retain the book’s controller settings. For the four low-ESR designs in §10.8, the specified 5 kHz target and four pole choices determine the controller gains. Their reported margins are independent test values.

The nominal Chapter 10 buck has a 4.989 kHz Tv crossover, 78.39° of phase margin, 12.19 dB of gain margin and a largest multiplier magnitude of 0.94452. With the compensating ramp removed the phase margin rises to 87.63°, but a multiplier reaches −1.13166. The app marks the converter unstable.

**One comparison falls outside tolerance.** The 36 V, 10 A active-clamp forward example on pp. 186–187 prints a 15.2 kHz analyzer crossover. Tm crosses at 15,146.956 Hz, 3.044 Hz below the lower bound of 15,150 Hz. The ordinary Tv crosses at 15,170.938 Hz. The comparison retains the analyzer convention of Chapters 18–21 and keeps this result flagged. These checks compare software results with the book. Hardware performance requires separate measurement.

![The active-clamp analyzer comparison](docs/Loop_checks.png)

## First open-loop Bode plot

1. Choose **Open example** and press **F5**. This loads the ideal 11 V to 5 V, 5 A buck from §11.3. The default **Build design** workflow may include device losses.
2. Open **Bode plots**. Select **Gvg · Line to output** and **All three models**. Enter **20 kHz** in the probe and press Enter. The line gain at 20 kHz illustrates why the choice of feedforward model matters.
3. Select **Equations**. Select **Compare models** to see how the feedforward terms change between **Pocket** and **Refined**. The panel on the right gives the parameters of your design in SI units. **Copy text** copies the formulas, definitions and values. **Save LaTeX** exports a standalone typeset source document.
4. Under **Book checks**, select **Buck · 11 V to 5 V, 5 A**. Find §13.4, p. 86. The comparison evaluates the precise frequencies in the table. The live cursor interpolates between samples, so its final digit can differ.

| Buck line gain at 20 kHz | Book, dB | Studio, dB |
| --- | ---: | ---: |
| Analytical | −69.37 | −69.3741 |
| Refined | −55.60 | −55.6003 |
| Exact | −55.56 | −55.5624 |

![Magnitude and phase of the buck input-to-output response at 20 kHz](docs/Bode_plot.png)

**Sweep** changes the frequency range and point count. Click to pin a cursor, press the arrow keys to step through calculated points, use the wheel to zoom and select **Fit** to reset. **CSV** exports all sweep points with the complex response, magnitude in linear units and dB, and unwrapped phase in degrees. **SVG** exports the visible plot and legend. Press **Esc** to leave a focused probe, then **Esc** to return to the schematic. The chosen response, model and custom sweep are retained during edits to the same design.

## Transfer functions

The **Bode plots** and **Equations** views describe the power stage with the peak current loop closed and the voltage loop open. The symbol s represents j2πf. Gains use 20 log₁₀ of the magnitude relative to 1 V/V or 1 Ω. The inverting stage follows the book’s positive output-magnitude convention. For a physical negative-rail transfer, account for the sign of the monitored voltage.

| Response | Meaning | Applicability |
| --- | --- | --- |
| Gvc | Output voltage per volt of comparator command | All seven families |
| Gvg | Output voltage per volt of line perturbation, also called audio susceptibility | All seven families |
| Zo | Voltage per ampere injected **into** the load node | All seven families |
| Zin | Source voltage per ampere drawn from the source | CCM buck analytical and refined, plus exact where source current is available |
| Ti | Current-loop return ratio at the duty injection point | Eq. 8.1, ideal one-phase CCM buck without turn-off delay or a second output stage |
| Hs, Zs | Unloaded input-filter voltage transfer and source impedance | Designs with an input filter |

For a second output LC stage, choose **Load** or **First bank** for the voltage measurement. The current injection for Zo stays at the load. This measurement selector is independent of the voltage-loop feedback network.

### Inspect a synchronous buck

For an ordinary buck, **Book form** shows the commanded current, output impedance Z, sampled response Fh, current-source resistance Rx and line term gx from Chapters 7–8. The pole and zero approximation is labeled separately. **Full equations** follows the expressions used to compute the plot. **Compare models** puts the headline equations together and retains the definitions for each model.

![Buck in the book's notation](docs/Transfer_function.png)

Choose **DC equations** for the steady-state balances, slopes, timing and solved values. Changing the comparison re-solves the temporary operating point. **No dead time** removes switch and rectifier dead times where modeled. **No delays** removes turn-off and sense-filter delay. **Zero timing** combines these while retaining blanking. **Ideal buck stage** additionally removes switch drops and inductor DCR while retaining the selected ramp, external networks and capacitor ESR. These choices depend on the design. A synchronous buck already assumes complementary switching, so removing dead time alone has no numerical effect there.

![DC operating point and equations](docs/DC_equations.png)

### Plot buck input impedance

The default synchronous buck now uses a Q1/Q2 circuit for the switching response, including on-resistance, winding DCR and the modeled sense pole. Open **Bode plots → Zin** for the voltage-loop-open result. Under **Voltage loop**, select **Zin** for the closed response. Positive current enters the source port. A negative incremental input resistance appears near ±180° phase.

![Input impedance of the default synchronous buck](docs/Input_impedance.png)

The Chapter 25 expression averages the input current pulses. It sums the currents in balanced CCM phases. With an input filter, Zin is referred to the upstream bus, including series impedance and the shunt network. The open-loop analytical and refined responses differ in their feedforward terms. Closed-loop analytical Zin uses the selected feedback tap. For exact closed-loop Zin the switching netlist must support load sensing. The interleaved event model has no source-current output. DCM input impedance requires a supported switching solution.

### Choosing a model

- **Analytical** evaluates a symbolic expression built from the book's operating point. It retains the exponential delay, sampling gain and topology-specific terms. The exact same expression graph generates the definitions in **Equations**. The app expresses the converter as a controlled current source feeding the actual capacitor and load admittances. This form also supports parallel ESR branches, a shunt across the filter inductor, a second LC stage and local incremental conductance for constant-current and constant-power loads. ESL is excluded. When present, the input filter sets the DC bus voltage. The stage voltage transfers omit filter dynamics. The analytical buck Zin calculation reconnects the input filter at the source port.
- **Refined** replaces the constant feedforward coefficients with frequency-dependent functions for CCM buck and conventional forward stages. The solution retains turn-off delay and the primary magnetizing term where applicable.
- **Exact** calls the supplied switching model for the selected circuit and injected frequency. It includes the input filter when supported. Its **Equations** view shows the periodic matrix relation. Switching times and state transitions are evaluated at each frequency. For the closed-loop version, choose **Voltage loop**.
- Buck, conventional forward and flyback use the book’s packet models in discontinuous conduction. For boost and inverting buck-boost in DCM the companion supplies only an event solution. The app offers Exact for those points. A configuration without a matching event model shows only the applicable methods or an explanation.
- The default sweep ends at 0.499 times the comparator clock. Higher frequencies are available. Above half the clock frequency the plot follows the injected frequency only. It does not display all switching sidebands. When the sweep spans ordinary clock harmonics the grid adds nearby samples and avoids evaluating sampling singularities directly. The displayed notch depth depends on sample spacing. A zero response has undefined phase.

## Operating-point and open-loop regression checks

Choose **Book checks** to run the comparison again. Filter by topology and **Frequency response**. **Open Bode plot** opens the selected published design. **Review 1 difference** jumps to the row outside tolerance. Exports include every completed case, even when a filter is selected.

| Family | Conditions with frequency targets | Frequency checks passed |
| --- | ---: | ---: |
| Buck | 7 | 96 / 96 |
| Forward | 10 | 45 / 46 |
| Push-pull | 6 | 42 / 42 |
| Full bridge | 7 | 14 / 14 |
| Boost | 2 | 28 / 28 |
| Inverting buck-boost | 2 | 20 / 20 |
| Flyback | 4 | 39 / 39 |
| **Total** | **38** | **284 / 285** |

The [worked-example CSV](docs/Converter_Studio_v0.4.3_Verification.csv) separates **175 of 176** printed frequency checks and **109 of 109** values read from plotted curves. It also retains **308 of 308** baseline checks of operating points, network and plant quantities, and waveforms. The combined run covers 54 operating conditions and passes 592 of 593 comparisons. Certain DC gains and corner frequencies occur in both sets. Each row identifies the reference and method.

**One printed difference remains.** For the two-switch forward converter at 36 V and 0.1 A, §26.8 on p. 344 prints an exact DC gain of 84.2 V/V. Both the app and a direct call to the supplied companion give 84.146941 V/V. That is 0.053059 V/V below the printed value, exceeding the ±0.05 V/V rounding tolerance by 0.003059 V/V. The hand-model estimate of 84.182591 V/V rounds to 84.2. The comparison retains the original tolerance and the separate model results.

![The two-switch forward comparison and the highlighted gain difference](docs/Book_checks.png)

For printed values the tolerance is half the last displayed digit. Defined ratios use numerical precision and mode flags must match exactly. The graph estimates use the supplied PDF’s vector paths, logarithmic frequency interpolation and labeled axes. Each has an explicit readout tolerance, generally 0.25 dB or 1°. The impedance graphs have their own tolerances in ohms. Phase comparisons allow equivalent angles separated by full turns. Frequency checks use the exact requested point, including the companion’s near-DC convention for the event solver.

The [block verification CSV](docs/Block_Verification.csv) records **74 of 74 diagram checks** across the same 54 published conditions. The test checks the signed voltage return from the conducting intervals. At 72 analytical points it reconstructs Gvc, Gvg and Zo from the displayed port and network definitions at 61 frequencies per model and compares them with the supplied companion. The two event-only DCM boost and inverting cases check the three gate states and idle fraction. This is a consistency test separate from the printed comparisons.

The [complex sweep CSV](docs/Converter_Studio_v0.4.3_Sweeps.csv) is a separate software consistency test. **463 of 463 curves passed** across 58,338 complex samples. Each curve uses DC, 121 logarithmic points through 0.499 Fs and four points above half the clock rate. The test compares complex responses, including the factored analytical expression on the screen, with direct companion calls or independently evaluated formulas from Chapters 8 and 25. The threshold is 10⁻¹¹ plus 10⁻⁸ times the reference magnitude. The exact adapter uses the same solver as its reference. This verifies the implementation and does not establish accuracy against hardware.

## Reproduce a worked example

1. Choose **Open example** on the start screen, then press **F5** or click **Analyze**. At 11 V in and 5 V, 5 A out, the ideal buck in §11.3 gives 45.4545% duty, 1.45455 A peak-to-peak inductor ripple and a 2.13 V comparator command. The nominal output ripple is 28.591 mV peak to peak.
2. Pick **Book checks**. Select **Buck · Four phases, 0.8 V at 40 A** and choose **Open editable copy**. Press **F5** and select **Waveforms**. At 16% duty the ripple in each phase is 4.073 A peak to peak. With 90° interleaving, the summed current has only 1.745 A peak-to-peak ripple. The output ripple is 1.662 mV peak to peak.
3. Press **Esc** to return to the schematic. Change the switching frequency under **PWM**, recalculate, and compare ripple and peak current. Use **Save as** for a separate project. Edits never change the reference cases.

![Four interleaved phases and the total output current](docs/Waveforms.png)

## Reading a solution

| View | What to look for |
| --- | --- |
| Operating point | Conduction mode, duty, current extrema, comparator timing, ramp, filter and topology-specific quantities. A caution opens the model notes. |
| Component stresses | Absolute peak, RMS and signed mean current, with nominal blocking voltage where available. A dash denotes an unavailable or inapplicable quantity. |
| Waveforms | Pick up to four channels over one, two or four clocks. Click to lock the cursor, use the arrow keys to step, scroll to zoom and choose **Fit** to reset. Try **Sense + ramp** and **Command Vc** for comparator timing. |
| Exact check | Compare selected values with the book’s switching model for the edited design. The app explains when the event model cannot represent a configuration. |
| Model notes | See the applicable chapter, assumptions, model restrictions and operating-point warnings. |

**Export results** writes the operating point, stresses and notes to CSV. Visit **Exact check** before exporting to include its comparison. **Export all CSV** on the waveform view saves all channels for the source record. Repeated timestamps represent the two sides of a switching edge.

## Try the editor

1. Choose **Direct energy transfer → Buck → Single phase → Diode → Build design**. This creates a design with editable device drops. For the ideal reference circuit use **Open example**.
2. Select **Vg** and enter **12** in volts. Press Enter. Select **D1**, choose **MOSFET**, edit its on-resistance in mΩ, and select **Apply changes**. The rectifier is now labeled **SR1**.
3. Select **C1**. Add a parallel capacitor and choose **Ceramic**. Set the per-part capacitance, ESR, ESL and quantity. Each branch can use a different technology. Hover over any **+** to see what it inserts.
4. Choose **Add network → Second LC stage**. The original bank remains upstream of Lf. Add a resistor across Lf and an RC branch across the load bank. Set the feedback tap under **PWM**. Click an optional component to find its removal command.
5. Choose **Save as** for an editable JSON project. **Export** creates an SVG drawing without editing handles, or a CSV parameter table. In the CSV, the Active column distinguishes parameters in use from values retained for alternative device or load choices.
6. Try **Examples → Push-pull / Center tap, Fig. 20.1**. Select T1 to edit the active turns ratio, magnetizing inductance, leakage and winding resistance. Use **Topology** to try a current doubler, then **Undo** to restore the center tap.

![Four-phase buck editor](docs/Converter_Studio.png)

## Available power stages

| Family | Power stage | Variants and options |
| --- | --- | --- |
| Direct | Buck | Single phase or 2–12 interleaved phases, individual switches, rectifiers and inductors |
| Direct | Forward | Two-switch, reset winding, active clamp with optional series RC damping across the clamp capacitor |
| Direct | Push-pull | Center-tapped secondary or current doubler |
| Direct | Full bridge | Hard-switched PWM or phase-shifted, either secondary, optional primary series inductor and DC blocking capacitor |
| Indirect | Boost | Step-up power stage |
| Indirect | Inverting buck-boost | Enter a positive output magnitude. The schematic displays negative output voltage. |
| Indirect | Flyback | Single switch with RCD clamp or two switches with reset diodes |

All families support input LC filtering and input RC damping, diode or synchronous rectifiers, output capacitor banks and series RC damping. Direct-transfer designs also offer the second output LC stage, a parallel damping resistor and a separate load-side bank. Each output bank supports up to 12 branches.

## Editing and navigation

- Select a component symbol or its label. The **Properties** list also reaches parts that are hard to select at low zoom. Related elements can share an inspector, for example a capacitor and its ESR or a pair of reset diodes.
- Use the displayed units and plain numbers such as `0.33` or `3.3e-1`. Press Enter or **Apply changes** to commit. Selecting another part or saving applies valid pending edits. **Revert** or Escape in a numeric field discards pending changes.
- For repeated parts, **Apply edits to all** copies changed fields to the group. To copy every stored setting from the selected part, check the box and explicitly press **Apply changes** with no pending edits.
- **Topology** lets you change an existing build. A change within the same converter retains compatible settings. Recheck the turns ratio and inductors after changing a secondary. Changing to a different converter uses its starting values. Use **Cancel** before updating or **Undo** afterwards.
- Wheel over the canvas to zoom at the pointer. Drag to pan. **Fit** or Ctrl+0 restores the full drawing. Use the wheel over a long form to scroll its controls.
- Ctrl+N starts a design. Ctrl+O opens a project. Ctrl+S saves. Ctrl+Shift+S saves a copy. Ctrl+Z and Ctrl+Y undo and redo changes. F1 opens help.

## Model boundaries

- The operating point assumes a regulated load voltage, fixed frequency and trailing-edge peak current control. Voltage-mode designs can be edited. Solving requires peak current mode. An accepted operating point does not establish closed-loop stability.
- The book’s analytical equations supply the nominal solution. For boost and inverting buck-boost below the CCM range, the switching model supplies the DCM operating point. At light load, diode-operated clamp or bridge configurations that lose their assumed handover are flagged. The solver also checks timing, reset and symmetry requirements.
- Interleaved phases must match. The two polarities of a push-pull or bridge stage must be balanced. For these stages the clock is the alternating pulse rate, and each primary switch runs at half that frequency. Turns ratios refer to the active winding sections. For inverting buck-boost enter the positive output magnitude.
- A buck with conduction drops uses the Chapter 18 unity-ratio equivalent. Buck synchronous conduction assumes complementary gates. The synchronous rectifier on indirect stages uses its channel resistance and stops at zero current. Isolated direct stages use the supported synchronous timing model.
- The load target is downstream of any second LC stage. The first bank includes its DC drop. Constant-current and constant-power loads use their effective resistance at the target and incremental conductance for ripple. The input-filter drop is iterated using average current. Near cancellation of forward and reverse currents can make that average unreliable. The app flags this condition.
- Nominal waveforms use piecewise-linear ramps and ideal edges over two clocks. Ripple uses the first 4,095 harmonics of this record through the passive networks, with ESR steps retained. Ripple does not feed back into switch timing. ESL, ringing, overshoot, switching losses, gate-drive losses and core losses are outside these estimates. Review **Model notes** for individual component assumptions.
- **Exact check** uses a periodic switching solution with the voltage loop open. The available outputs depend on the model. For circuit solutions the app estimates extrema and RMS from 256 samples per interval, including both sides of switching events. “Exact” names the book’s model and does not imply hardware accuracy.
- The analytical models assume that the converter operates in the mode predicted at the selected load. At a mode boundary the small-signal response may be sensitive to the perturbation amplitude.

## Projects, source and tests

Converter Studio reads projects from v0.1 through v0.3 and upgrades them in memory without applying a controller. The default sense-filter time constant is zero. Where applicable, reverse conduction starts with 2 V and 20 mΩ. Saving writes the v0.4 project format with the applied controller. Choose **Save as** to keep your original file. Optocoupler parts remain authoritative. The saved equivalent gain follows the new bias. A draft without a valid bias omits the derived coefficients and requires 0.4.2 or later to reopen. The 14 projects under **Examples** retain the editor defaults from v0.1. These can include losses absent from a worked example. Choose **Book checks** for the published inputs.

The app imports `pcm_models.py`, a byte-for-byte copy of the supplied `pcm_models_.py`. The references use printed page numbers in `Peak Current-Mode Control Pocketbook (13).pdf`. The PDF is unnecessary at runtime.

| Input | SHA-256 |
| --- | --- |
| Python companion | `f44d6ab7b01bb743c2239b8bfaf30585a7a733e3d31a9a8df46d2f44ddf6d45d` |
| Pocketbook PDF | `6270e50076d73587c8953a40971fd99d7018ea1e2566953820e2d6161c6584b6` |

Run the checks from the extracted application folder with the Python environment used for the app.

```sh
python verify_loops.py loop_verification.csv
python verify_book.py verification.csv
python verify_sweeps.py sweeps.csv
python verify_blocks.py blocks.csv
python -m unittest discover -v
```

The first four commands work without a display. They exit with status 1 if a comparison fails. The voltage-loop comparison returns 1 because it retains the p. 186 difference. The earlier plant comparison returns 1 for the p. 344 difference. The sweep and diagram comparisons return 0. The unit tests separately check that the known differences remain visible and no new mismatches appear.

For an optional independent reading of the PDF curves, install PyMuPDF and run `python docs/read_book_graphs.py "path to the supplied PDF"`. This helper checks the PDF identity because it relies on the order of the vector objects in this edition. The app itself needs only NumPy, SciPy and Tkinter.

The release was tested on Linux with Tk. GUI tests need a desktop session. One menu check is specific to X11. The Windows launcher was not run on Windows.
