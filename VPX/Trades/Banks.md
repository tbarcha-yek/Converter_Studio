# Output banks · Rev 22

## 0.8 V core

Fit twelve **T541X687K004AH6730** at C518–C529. These are 4 V, 680 µF ±10% X-case candidates, totaling 8.16 mF nominal and 7.344 mF at initial tolerance minimum. The current BOM includes no ceramic output branch. Input, bias, gate-driver and COMP capacitors stay in place. No credit was taken for any required processor or package capacitors.

Use the two ISL73847SEH controllers, four 160 nH AE541PYA161MSH coils, EPC7050PCSH pairs and the 2 mΩ shunts. Only the leader needs the 4.42 kΩ / 10 nF / 510 pF network. The full-load rating is 60 A. The separate maximum load change is 20 A in 400 ns in either direction.

| Quantity | Rev 20 | Rev 22 |
|---|---:|---:|
| Output positions | 30 | 12 |
| Nameplate capacitance | 9.36 mF | 8.16 mF |
| Model capacitance at nominal inputs | 7.68 mF | 8.16 mF |
| Bank envelope | 702.36 mm² | 730.80 mm² |
| Estimated converter rectangle | 67 × 84 mm | 67 × 84 mm |
| Nominal crossover | 44.94 kHz | 59.96 kHz |
| Maximum test step | 30 A | 20 A |

The area estimate accounts for local placement allowances. The change removes 18 parts, increases capacitor envelope area by 28.44 mm² and leaves the estimated converter footprint unchanged. Winding selection remains area first and efficiency second. See the [magnetics comparison](Magnetics/README.md).

The [old 30 A sweep](History/Rev21/alternatives.csv) showed that crossover alone could not recover the edge margin. The current [20 A sweep](../Transient/Results/limits.csv) recomputes the response, including near-zero initial load. The principal uncertainty is the mounted bank and path impedance. Use a representative load fixture, an extracted layout, remote differential sense at the processor and an independently phased release and return. Verify negative phase current and the processor-side requirements under the actual load law and bandwidth.

The [T541 product table](https://content.kemet.com/datasheets/KEM_T2077_T540-541.pdf) gives the ESR at 100 kHz and 25 °C. The assumed 1–2 nH is a sensitivity range. Confirm effective impedance over the application frequency and temperature ranges. A 5 mΩ limit at the data-sheet operating point does not bound high-frequency or cold impedance. Resolve required screening, lot approval, inrush, surge and the polymer interpretation of NASA EEE-INST-002 C1 note 4 before procurement.

## 1.0 V

Keep [two 470 µF parts](1V0_choice.md), C224 and C225. Both two-channel supplies share the U2 assembly. Check cross-regulation and combined package heating.
