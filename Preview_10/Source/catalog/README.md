# Coilcraft CPS power inductors

The 30 December 2026 catalog covers all 56 electrical rows from the four series. Each part number is the MSZ variant displayed by Coilcraft. The Z screening code is **unscreened**. Confirm the required order code, qualification, application suitability and procurement limits with Coilcraft. No alternate screening option or commercial equivalent is inferred.

| Series table | Datasheet and revision | Parts | L in µH | Test frequency | L drop at Isat | Rise at Irms |
|---|---|---:|---:|---|---|---|
| [AE613PMM](https://cps.coilcraft.com/en-us/products/power/shielded-inductors/high-current-flat-wire/pmm/ae613pmm/) | [AE482-1, 11 Aug 2023](https://cps.coilcraft.com/getmedia/7aed22f6-602b-4692-a37f-79c039e5cdd5/ae613pmm.pdf#page=1) | 10 | 0.11–0.44 | 100 kHz | 20% | Unspecified |
| [AE611PYA](https://cps.coilcraft.com/en-us/products/power/shielded-inductors/molded-inductors/pya/ae611pya/) | [AE804-1, 10 Aug 2026](https://cps.coilcraft.com/getmedia/f29afac6-fc2a-4d4b-9227-4e9d6d4eca60/ae611pya.pdf#page=1) | 13 | 0.22–15 | 100 kHz | 30% | 20°C and 40°C |
| [AE541PYA](https://cps.coilcraft.com/en-us/products/power/shielded-inductors/molded-inductors/pya/ae541pya/) | [AE856-1, 11 Aug 2026](https://cps.coilcraft.com/getmedia/32cf8496-31fe-4cb8-bb57-4e4c7a33ee98/ae541pya.pdf#page=1) | 13 | 0.16–6.8 | 100 kHz | 30% | 20°C and 40°C |
| [AE526PGA](https://cps.coilcraft.com/en-us/products/power/shielded-inductors/molded-inductors/pga/ae526pga/) | [AE1621-2, 12 Aug 2026](https://cps.coilcraft.com/getmedia/767c0767-e86d-4329-94f9-671689e86911/ae526pga.pdf#page=2) | 20 | 0.22–47 | 1 MHz | 10%, 20%, 30% | 20°C and 40°C |

## Measurement conditions

- The series tables give nominal L with ±20% tolerance and a 0.1 V RMS test signal. The AE613PMM HTML listing explicitly provides the tolerance missing from its PDF table heading. DCR is in milliohms for one winding at 25°C. Typical values are design points. Maximum DCR is a separate catalog figure. No minimum DCR is specified.
- Saturation current is the DC bias associated with a specified reduction in nominal inductance at 25°C. RMS current is a thermal reference at 25°C ambient. Neither quantity is an absolute current limit. Board copper, layout, airflow, AC losses and temperature affect the result. The listed L, DCR and current landmarks alone do not model core loss or produce a continuous bias curve.
- The 56 A AE613PMM RMS reference has no numeric rise in the table. It occupies irmsRef_A. Its SRF is a reference, distinct from minimum and typical SRF on the other three series. A missing field is null in JSON and empty in CSV. In particular a missing Isat10_A must never be filled with Isat30_A.
- The documented ambient range at the listed RMS current begins at −55°C. The upper bound is 125°C for AE613PMM and 105°C for the three molded series. In all four series, part temperature including self-heating must remain at or below 155°C. Check both constraints. The only explicit operating-voltage ceiling in these four series tables is 80 V for AE526PGA. Blank voltage fields indicate unknowns.
- Studio applies [Coilcraft Doc 361, equation 4](https://www.coilcraft.com/en-us/resources/application-notes/current-and-temperature-ratings/) to estimate winding DCR. It uses R(T) = R25 × [1 + 0.00385 × (T − 25)], where T is the winding temperature in °C. Check the populated board for actual temperature and resistance.

## Reproducing the catalog check

The JSON contains the per-series references and application metadata plus the numeric part fields. The CSV provides a separate, flat numeric reference for the part rows. The extraction from the series tables and the re-read of each linked PDF agreed on all 468 part-specific quantities, in addition to the shared ±20% tolerance. AE526PGA was also checked against the individual part listings, including the nH-to-µH conversion below 1 µH. For that series the PDF uses a screening-code placeholder. The catalog keeps the Z suffix shown on the series page.

Run `python catalog/check_catalog.py` from Source. The check compares all fields, verifies number codes, units, missing-field semantics and monotonic current thresholds, and checks the series metadata. No network access or extra packages are needed.

