# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 3afd9e5, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 256 s, CE 235 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not in these tables: the gate compares them with CE's and fails outside their band; the last section shows them, measured without CE in this run. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 37 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 42 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.3 | 0.3099 | 0.993 | -0.0022 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1693 | 0.1685 | 1.005 | 0.0009 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6858 | 1.6618 | 0.981 | -0.0328 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1464 | 1.1579 | 1.007 | 0.0079 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0918 | 2.0748 | 1.001 | 0.0013 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4387 | 1.4446 | 1.004 | 0.006 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6451 | 0.648 | 1.023 | 0.0148 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4086 | 0.4132 | 1.006 | 0.0024 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.4979 | 1.4933 | 0.999 | -0.0015 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0193 | 1.0284 | 1.001 | 0.0007 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2266 | 1.2314 | 1.01 | 0.0127 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8201 | 0.8258 | 1.007 | 0.0056 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1708 | 0.1838 | 1.008 | 0.0014 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0843 | 0.0853 | 0.93 | -0.0064 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.4022 | 0.4252 | 0.998 | -0.0009 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.1905 | 0.2073 | 1.019 | 0.0039 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0871 | 0.0768 | 0.892 | -0.0093 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0302 | 0.0281 | 0.859 | -0.0046 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0598 | 0.0562 | 1.188 | 0.0089 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0191 | 0.0197 | 0.97 | -0.0006 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0235 | 0.0229 | 1.123 | 0.0025 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0079 | 0.0081 | 1.08 | 0.0006 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| aimedSkillOrderFull: every pair of R-CE 1.4's sway table in order (the gate keeps the pairs a factor of 2 apart: aimedSkillOrder) | holds | holds |
| fcsOrderFull: each better FCS item at least 25 % tighter than the one below (the gate keeps Spacer at most 0.75 of Basic: fcsOrder) | holds | holds |

Every number inside its old band.

### ref-burst-pattern

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 11 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare.shot1 | 1 | 1 | 1 | 1 | 0 | ±0.2 | yes |
| hitShare.shot2 | 0.06 | 0.04 | 0.1 | 1.667 | 0.04 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.92 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.95 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.95 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.98 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.99 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.97 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.357 | 0.3 | 0.901 | -0.033 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.1721 | 0.1723 | 0.995 | -0.0009 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.161 | 0.1617 | 0.961 | -0.0065 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1687 | 0.1664 | 1.001 | 0.0001 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 22 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 22 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.1 | 0.106 | 1.071 | 0.007 | none | yes |
| spread0.sd | 0.2118 | 0.2048 | 0.1936 | 0.914 | -0.0182 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0205 | 0.0206 | 0.986 | -0.0003 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 13 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.32 | 3.75 | 0.688 | -1.7 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 1 | 1 | 1 | 0 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 15 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 43.5546 | 33.85 | 0.775 | -9.8519 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 58.002 | 37.7 | 0.672 | -18.408 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 46.5085 | 41.3 | 0.782 | -11.5447 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 56.736 | 44.35 | 0.84 | -8.422 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 59.1143 | 40.45 | 0.618 | -24.9861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 59.627 | 42.475 | 0.709 | -17.425 | x0.67-x1.5 or ±3 | yes |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 67.5936 | 41.95 | 0.639 | -23.689 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 56.5 | 45.4 | 0.792 | -11.95 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 59.5586 | 33.25 | 0.593 | -22.7966 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 67.25 | 42.1 | 0.7 | -18 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 136.2735 | 79.75 | 0.897 | -9.1363 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 106.4 | 90.3 | 0.991 | -0.85 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 64.2135 | 34.05 | 0.575 | -25.1499 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 61.6 | 35.75 | 0.615 | -22.4 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 51.8606 | 93.0563 | 1.82 | 41.9343 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 122.7096 | 96.4333 | 0.805 | -23.3717 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 3.6451 | 48.775 | 11.36 | 44.4813 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.95 | 0.05 | 0.056 | -0.85 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 101.1167 | 85.1833 | 0.851 | -14.9234 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.7284 | 16.2167 | 2.373 | 9.3835 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.45 | 0.45 | -0.55 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 59.4803 | 48.5167 | 0.789 | -13 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5.225 | – | 5.225 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.8 | 0.8 | -0.2 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.342 | 16.425 | 0.734 | -5.967 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: every round's mean damage to the unarmoured pawn within 20 % of CE's | holds | **does not hold** |
| damageArmourDefeating70: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).
- An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 535.2 | 373.3 | 0.693 | -165 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 360 | 0.682 | -168 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 403 | 198.6 | 0.493 | -204.3 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 191.2 | 0.483 | -204.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 239.4 | 107.8 | 0.45 | -131.9 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.6 (deterministic with CE: checked in the gate) | 105.6 | 0.444 | -132 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 1.4 | 1.8 | 1.5 | 0.6 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1877.6 | 0.855 | -318.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1646.8 | 1557.6 | 0.946 | -89.6 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988.4 | 1238.4 | 1.253 | 250 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 549.2 | 597.6 | 1.088 | 48.4 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 62.77 | 63.57 | 1.013 | 0.79 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 21.99 | 24.96 | 1.172 | 3.67 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 122.25 | 124.36 | 1.009 | 1.15 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 61.78 | 54.46 | 1.092 | 4.57 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0 | 0 | 0 | -0.031 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.031 | 0.046 | 0.597 | -0.031 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.8 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.75 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.07 | 125.59 | 1.004 | 0.47 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 56.01 | 52.89 | 0.931 | -3.94 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.004 | 0.03 | 7.5 | 0.026 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.013 | 0.043 | 1.654 | 0.017 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 6.25 | 7.1 | 1.291 | 1.6 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.9242 | 1.9067 | 1.01 | 0.0184 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1347 | 0.1369 | 0.955 | -0.0065 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5218 | 1.6161 | 1.024 | 0.0381 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3615 | 0.3489 | 0.949 | -0.0188 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.1048 | 1.054 | 0.977 | -0.025 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5489 | 0.5431 | 0.977 | -0.0128 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 18 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 13 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 0.982 | 1.033 | 1.052 | 0.051 | ±50% | yes |
| gct.rainOverDay | 1.01 | 1.006 | 1.025 | 1.015 | 0.015 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.987 | 1.014 | 1.033 | 0.032 | ±50% | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin25: the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin25: the rain along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |
| lightExtensionWithin25: with the light extension, the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: lightExtensionNotWidened) | holds | holds |

Every number inside its old band.

### indirect-range-error

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 13d8fc3; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| sig33.alongSd | 16.5947 | 18.4313 | 18.0647 | 1.089 | 1.47 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.94 | 0.99 | 1.076 | 0.07 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### shield-pawn-fire

How it was measured: a drafted pawn's own sniper rifle (a seeded Mercenary_Sniper, ordered to attack) at the Flak 38's seated gunner from 12 cells north (north: inside the shield's arc) and 12 cells west (west: outside it; the turret's cells beside him are vanilla cover there), and the same pawn with the vanilla assault rifle from 28 cells north (rifleNorth28), as in play: the game's shot report, its cover roll, its misses. A share counts the shots that struck the gunner or his turret (a shot that struck neither is a miss and is not counted). With CE his magazine is refilled as he fires.

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-07 on afc4dcd; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| north.gunnerShare | 1 | 1 | 0.152 | 0.152 | -0.848 | ±0.15 | **no** |
| rifleNorth28.gunnerShare | 0.333 | 0.5 | 0.14 | 0.42 | -0.193 | ±0.15 | **no** |
| west.gunnerShare | 1 | 1 | 0.216 | 0.216 | -0.784 | ±0.15 | **no** |

- From the front (inside the shield's arc) a sniper's aimed shot at 12 cells reaches a seated gunner only now and then without CE (the share above: the shield stops about three in four of the shots that reach his height, the rest of the turret hits are misses that strike it) and every time with CE (Combat Extended aims at the part of him that shows above his turret and shield, just above the Flak 38's shield: docs/TODO.md 133): behind his shield he is far safer without CE.
- From the side where the turret's cells lie beside him (outside the arc), without CE the turret is vanilla cover and most shots strike it; with CE every aimed shot passes over the turret and the shield to him: a flanked gunner is safer without CE from this side, and fully exposed from the other two (docs/TODO.md 132).
- An ordinary assault rifle from 28 cells in front: without CE the shield still stops most rounds that reach the gunner's height; with CE most rounds miss altogether, and of those that strike, about half reach him (aimed above the shield, but a rifle at that range spreads; a few are stopped). From the front the gunner is still safer without CE, by less than against a sniper (docs/TODO.md 133).

### ref-shield

How it was measured: rifle rounds launched by the harness at the Flak 38's seated gunner from 12 cells (front, side, rear), each aimed at a height drawn in his 45-85 % band; without CE with the hit flags of a pawn's aimed on-target shot (it meets no world thing in flight). It measures the shield's roll on a round that arrives, not a pawn's shot: the verb's cover roll and wild misses are shield-pawn-fire's.

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.283 | 1.06 | 0.016 | ±0.15 | yes |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

How it was measured: the Flak 38's own 20 mm AP round launched by the harness from 12 cells in front of the seated gunner (a kernel projectile without CE, its own flight and cover rolls).

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.25 | 1.667 | 0.1 | ±0.15 | yes |

Every number inside its old band.

## Casings (Task 18)

### ref-casings

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-07 on 6283097; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.filthPerShot | 0.05 | 0.05 | 0.1 | 2 | 0.05 | ±0.15 | yes |
| oto76.filthPerShot | 0.033 | 0.017 | 0.067 | 2.03 | 0.034 | ±0.15 | yes |

Every number inside its old band.

## Ammo stacks that burn (Task 19)

### ammo-detonate

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-07 on de9d384; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| fire.explosions | 1 | 1 | 1 | 1 | 0 | x0.5-x2 or ±5 | yes |
| queued.endedWhole | 0.25 | 0.375 | 0 | 0 | -0.25 | x0.5-x2 or ±5 | yes |
| wallDamagePerBlast | 1073.6 | 1072.8 | 1096 | 1.021 | 22.4 | x0.5-x2 or ±5 | yes |

Every number inside its old band.

### ammo-cookoff

without CE: functional checks pass, 1 s; CE reference recorded 2026-12-07 on de9d384; CE this run: functional checks pass, 1 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| blast.flashesPerStack | 68.67 | 62.33 | 84.17 | 1.226 | 15.5 | x0.5-x2 or ±3 | yes |
| fire.flashesPerStack | 48.25 | 47.92 | 19.92 | 0.413 | -28.33 | x0.5-x2 or ±3 | **no** |

- A burning stack of autocannon ammo pops well under half as often without CE (the flashes per stack above, over 1500 ticks = 25 seconds, 12 stacks each): it cooks off more slowly and lasts longer in a fire. Blasted stacks pop about as often in both modes; no rounds fly in either (docs/TODO.md 136).

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.39 | 0.36 | -0.04 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.431 | 0.296 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)

## Numbers compared exactly in the gate

These numbers do not depend on chance (tick counts, a blast at a fixed distance, damage per hit, exact counts): the gate (`run_phase5.sh`) compares each with CE's recorded reference in every run and fails outside the band shown. Here they are measured without CE in the same run as the tables above.

### Flight (Task 9)

#### ref-speed

without CE: every check passes; CE reference recorded 2026-12-06 on 5a574b2.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x138mm_AP.ticks40 | 15 | 15 | 1 | 0 | ±10% | yes |
| 20x138mm_AP.ticks100 | 37 | 37 | 1 | 0 | ±10% | yes |
| 105mmL7A3_APFSDS.ticks40 | 11 | 11 | 1 | 0 | ±10% | yes |
| 105mmL7A3_APFSDS.ticks100 | 26 | 26 | 1 | 0 | ±10% | yes |
| 155mmGCT_HE.ticks40 | 18 | 18 | 1 | 0 | ±10% | yes |
| 155mmGCT_HE.ticks100 | 44 | 44 | 1 | 0 | ±10% | yes |

#### flight-speed

without CE: every check passes; CE reference recorded 2026-12-06 on 5a574b2.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x138mm_AP.ticks40 | 15 | 15 | 1 | 0 | ±10% | yes |
| 105mmL7A3_APFSDS.ticks40 | 11 | 11 | 1 | 0 | ±10% | yes |
| 105mmL7A3_APFSDS.ticks100 | 26 | 26 | 1 | 0 | ±10% | yes |
| 155mmGCT_HE.ticks40 | 18 | 19 | 1.056 | 1 | ±10% | yes |
| 155mmGCT_HE.ticks100 | 44 | 45 | 1.023 | 1 | ±10% | yes |

### Traverse (Task 11)

#### ref-traverse

without CE: every check passes; CE reference recorded 2026-12-07 on 7da1888.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| flak38.turn90.ticksToFire | 161 | 161 | 1 | 0 | ±10% or ±2 | yes |
| flak38.turn90.ticksToHeading | 66 | 66 | 1 | 0 | ±10% or ±2 | yes |
| flak38.turn90.ticksTurning | 65 | 65 | 1 | 0 | ±10% or ±2 | yes |
| flak38.turn180.ticksToFire | 206 | 206 | 1 | 0 | ±10% or ±2 | yes |
| flak38.turn180.ticksToHeading | 111 | 111 | 1 | 0 | ±10% or ±2 | yes |
| flak38.turn180.ticksTurning | 110 | 110 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn90.ticksToFire | 322 | 322 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn90.ticksToHeading | 226 | 226 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn90.ticksTurning | 225 | 225 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn180.ticksToFire | 547 | 547 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn180.ticksToHeading | 451 | 451 | 1 | 0 | ±10% or ±2 | yes |
| gct155.turn180.ticksTurning | 450 | 450 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn90.ticksToFire | 1139 | 1139 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn90.ticksToHeading | 1120 | 1120 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn90.ticksTurning | 1118 | 1118 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn180.ticksToFire | 2240 | 2240 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn180.ticksToHeading | 2233 | 2233 | 1 | 0 | ±10% or ±2 | yes |
| karl600.turn180.ticksTurning | 2231 | 2231 | 1 | 0 | ±10% or ±2 | yes |

#### aim-after-snapshot

without CE: every check passes; CE reference recorded 2026-12-06 on b87874c.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| aimAfterSnapshotBursts | 46 | 46 | 1 | 0 | ±3 | yes |

### Penetration and damage (Task 12)

#### damage-secondary

without CE: every check passes; CE reference recorded 2026-12-06 on d3f2a09.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x102mmVulcan_HE.pawn.perLivingHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 20x102mmVulcan_HE.wall.perHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 20x102mmVulcan_HE.wall.share | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 20x102mmVulcan_Incendiary.pawn.perLivingHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 20x102mmVulcan_Incendiary.wall.perHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 20x102mmVulcan_Incendiary.wall.share | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_HE.pawn.perLivingHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_HE.wall.perHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_HE.wall.share | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_Incendiary.pawn.perLivingHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_Incendiary.wall.perHit | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 30x173mmNATO_Incendiary.wall.share | 1 | 1 | 1 | 0 | ±0.15 | yes |

#### damage-buildings

without CE: every check passes; CE reference recorded 2026-12-06 on d3f2a09.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.perHit | 11 | 11 | 1 | 0 | ±20% | yes |
| 20x139mm_APDS.perHit | 10.5 | 10.7 | 1.019 | 0.2 | ±20% | yes |
| 40x365mm_AP.perHit | 30.7 | 30.8 | 1.003 | 0.1 | ±20% | yes |
| 105mmL7A3_APFSDS.perHit | 45.7 | 45.6 | 0.998 | -0.1 | ±20% | yes |
| Fragment_Large.perHit | 4.2 | 4.1 | 0.976 | -0.1 | ±20% | yes |

### Explosions (Task 13)

#### ref-no-damage-rounds

without CE: every check passes; CE reference recorded 2026-12-07 on c3220e5.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x138mm_AP.pawnDamaged | true | true | – | – | equal | yes |
| 20x138mm_AP.wallDamaged | true | true | – | – | equal | yes |
| 20x139mm_APDS.pawnDamaged | true | true | – | – | equal | yes |
| 20x139mm_APDS.wallDamaged | true | true | – | – | equal | yes |
| 150mmKC36_APHE.pawnDamaged | true | true | – | – | equal | yes |
| 150mmKC36_APHE.wallDamaged | true | true | – | – | equal | yes |
| 203mmSKC34_APHE.pawnDamaged | true | true | – | – | equal | yes |
| 203mmSKC34_APHE.wallDamaged | true | true | – | – | equal | yes |

#### ref-explosion

without CE: every check passes; CE reference recorded 2026-12-06 on d50d17a.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d5.bomb | 0 | 0 | – | 0 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.bomb | 2196 | 1877.6 | 0.855 | -318.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.bomb | 1647.2 | 1557.6 | 0.946 | -89.6 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.bomb | 988.4 | 1238.4 | 1.253 | 250 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.bomb | 549.2 | 597.6 | 1.088 | 48.4 | x0.67-x1.5 or ±5 | yes |

#### explosion-overhead-ap

without CE: every check passes; CE reference recorded 2026-12-07 on c3220e5.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| midWall.all | 4533.7 | 4533.7 | 1 | 0 | ±30% | yes |
| midWall.bomb | 4328 | 4328 | 1 | 0 | ±30% | yes |
| midWall.bullet | 205.7 | 205.7 | 1 | 0 | ±30% | yes |

#### explosion-bullet-blast

without CE: every check passes; CE reference recorded 2026-12-07 on 543bd89.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| wall.bullet | 62 | 62 | 1 | 0 | ±30% | yes |

### Fragments and airburst (Task 14)

#### ref-fragments

without CE: every check passes; CE reference recorded 2026-12-07 on 39d4e1e.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| 20x139mm_HE.perShell.Fragment_Large | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |
| 20x139mm_HE.perShell.Fragment_Small | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |
| 20x139mm_HE.total | 2 | 2 | 1 | 0 | ±10% or ±0.5 | yes |
| 76mmOtomelaraC_HE.perShell.Fragment_Large | 12 | 12 | 1 | 0 | ±10% or ±0.5 | yes |
| 76mmOtomelaraC_HE.perShell.Fragment_Small | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |
| 76mmOtomelaraC_HE.total | 13 | 13 | 1 | 0 | ±10% or ±0.5 | yes |
| 88mmFLAK41_HE.perShell.Fragment_Large | 19 | 19 | 1 | 0 | ±10% or ±0.5 | yes |
| 88mmFLAK41_HE.perShell.Fragment_Small | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |
| 88mmFLAK41_HE.total | 20 | 20 | 1 | 0 | ±10% or ±0.5 | yes |
| 155mmGCT_HE.perShell.Fragment_Large | 40 | 40 | 1 | 0 | ±10% or ±0.5 | yes |
| 155mmGCT_HE.perShell.Fragment_Small | 7 | 7 | 1 | 0 | ±10% or ±0.5 | yes |
| 155mmGCT_HE.total | 47 | 47 | 1 | 0 | ±10% or ±0.5 | yes |
| 203mmSKC34_HE.perShell.Fragment_Large | 40 | 40 | 1 | 0 | ±10% or ±0.5 | yes |
| 203mmSKC34_HE.perShell.Fragment_Small | 6 | 6 | 1 | 0 | ±10% or ±0.5 | yes |
| 203mmSKC34_HE.total | 46 | 46 | 1 | 0 | ±10% or ±0.5 | yes |

#### ref-airburst

without CE: every check passes; CE reference recorded 2026-12-06 on 5a574b2.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| ground.dud | true | true | – | – | equal | yes |
| ground.fragmentsPerShell | 0 | 0 | – | 0 | ±10% or ±0.5 | yes |
| hostile.fragmentsPerShell | 40 | 40 | 1 | 0 | ±10% or ±0.5 | yes |

### Indirect fire (Task 15)

#### ref-indirect

without CE: every check passes; CE reference recorded 2026-12-06 on 5a574b2.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| d60.flightTicks | 612 | 609 | 0.995 | -3 | ±10% | yes |
| d60.speed | 50 | 50 | 1 | 0 | ±10% | yes |
| d150.flightTicks | 588 | 584 | 0.993 | -4 | ±10% | yes |
| d150.speed | 50 | 50 | 1 | 0 | ±10% | yes |
| d220.flightTicks | 540 | 535 | 0.991 | -5 | ±10% | yes |
| d220.speed | 50 | 50 | 1 | 0 | ±10% | yes |

### Casings (Task 18)

#### ref-casings

without CE: every check passes; CE reference recorded 2026-12-07 on 6283097.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| flak38.flecksPerShot | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |
| oto76.flecksPerShot | 1 | 1 | 1 | 0 | ±10% or ±0.5 | yes |

### Ammo stacks that burn (Task 19)

#### ammo-detonate

without CE: every check passes; CE reference recorded 2026-12-07 on de9d384.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| wholeStack.radius | 6.779 | 6.786 | 1.001 | 0.007 | ±2% | yes |
