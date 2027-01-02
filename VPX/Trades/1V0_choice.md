# U2 channels 1 and 4, 1.0 V at 3 A

Use **two T541X477K006AH6730** parts at C224 and C225. C226 and C227 remain 10 µF ceramic bypasses. Keep the two AE465PGA332MSH inductors, the 806 kΩ per-channel slope resistors and the 91 nF series capacitor. Change R224 to 4.02 kΩ and C222 to 270 pF. The 1.5 A load release and return still use 2 µs edges.

| Quantity | Rev 19 | Rev 20 |
|---|---:|---:|
| Polymer bank | 1 × 1,000 µF | 2 × 470 µF |
| Nominal bulk / −10% bulk | 1,000 / 900 µF | 940 / 846 µF |
| Bank ESR using the 100 kHz maximum per part | 6 mΩ | 2.5 mΩ |
| 10 µF ceramic positions | 3 | 2 |
| Output bank planning area | 121.38 mm² | 162.12 mm² |
| Independent hot-channel ripple | 14.32 mVpp | 6.99 mVpp |
| Worst sampled step, limit 60 mVpp | 53.75 mVpp | 55.19 mVpp |
| Minimum sampled phase margin | 73.34° | 52.42° |
| Smallest finite gain margin | 18.98 dB | 15.83 dB |
| Nominal polymer ripple-loss estimate | 2.44 mW | 1.02 mW |

The pair trades 40.74 mm² of component-envelope allowance for lower bank impedance. Reassigning one of the three ceramic locations to the second polymer keeps the component count unchanged. The two polymer parts are in parallel and share a short return. The footprint still needs to be drawn for the larger C225. Distribute the two ceramics close to the load and verify the output impedance at the actual pins. A single open part leaves only 470 µF nominal, so no single-fault capability is assumed.

The first comparison retained 3.57 kΩ / 91 nF / 330 pF and gave 54.18° minimum phase margin for two 470 µF capacitors. The 330 µF pair fell below 45° in 10 of 256 cases, with 40.16° minimum. See [the initial 470 µF study](1V0_initial_pair_loop.csv) and [the initial 330 µF study](1V0_2x330_loop.csv).

A longer test changed the compensation choice. With the initial network, restoring the load after 480 switching periods instead of 67 raised the worst sampled excursion from 48.60 to 60.002 mVpp. Treat this as zero usable headroom. The selected network reduces the 480-cycle result to 55.19 mVpp. The Rev 19 step in the table used shorter dwell, so use [the initial pair](1V0_initial_pair_settled.csv) and [final pair](../Audit/6_settled.csv) for equivalent long tests. The peak case uses 6.3 V, 235.5 kHz, 0.64 × L, 0.90 × polymer C and 9 µF effective per ceramic with a hot switch-resistance allowance.

The revised Studio study covers 256 dedicated loops and 101 pulses. Its maximum ripple is 6.72 mVpp. The independent hot-channel calculation includes mismatch and gives 6.99 mVpp. The largest pole magnitude is 0.98966. The finite gain margins exclude 102 of 357 points without a detected phase crossing. The revised 1.0 V rail meets the sampled screens. U2 thermal and 0.9 V current-sharing issues remain open.

**Why 470 µF each?** The T541X337K010AH6730 alternative has the same X case and 5 mΩ rating. With final compensation, [12 of its 256 cases](1V0_2x330_final.csv) fall below 45° phase margin. The minimum is 37.96° at 5.7 V, 1.5 A, 235.5 kHz, 1.20 × L, 0.90 × C, half maximum ESR and controller corner 1. The 470 µF part also serves 1.2 and 1.8 V.

Regenerate these comparisons from Calculations.

```sh
node study.cjs 6 loops '{"RS":3570,"CP":3.30e-10}' > ../Trades/1V0_initial_pair_loop.csv
node study.cjs 6 loops '{"RS":3570,"CP":3.30e-10,"Cone":0.00033}' > ../Trades/1V0_2x330_loop.csv
node study.cjs 6 loops '{"Cone":0.00033}' > ../Trades/1V0_2x330_final.csv
python3 settle.py
```

[KEMET T2077, table 1, pages 11–12](https://content.kemet.com/datasheets/KEM_T2077_T540-541.pdf) gives the ordering and ESR options for both values. K specifies ±10%. The A reliability field carries no graded reliability level. H identifies the solder finish and 67 specifies ten cold and hot surge cycles. Confirm the exact part code, lot screening, voltage derating applicability and availability before procurement. The polymer loss proxy assumes equal current split and no cancellation credit. The estimated saving of 1.42 mW is small relative to U2's switching and conduction losses.
