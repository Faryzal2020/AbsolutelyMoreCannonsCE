# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 146b7e0, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 200 s, CE 219 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 39 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 37 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.2876 | 0.2957 | 0.947 | -0.0164 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1673 | 0.1695 | 1.011 | 0.0019 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6792 | 1.6737 | 0.988 | -0.0209 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1557 | 1.1628 | 1.011 | 0.0128 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0935 | 2.1178 | 1.021 | 0.0443 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.442 | 1.437 | 0.999 | -0.0016 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6338 | 0.6437 | 1.017 | 0.0105 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4107 | 0.4206 | 1.024 | 0.0098 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.5112 | 1.5246 | 1.02 | 0.0298 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0277 | 1.0334 | 1.006 | 0.0057 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2206 | 1.2174 | 0.999 | -0.0013 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8299 | 0.8265 | 1.008 | 0.0063 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1647 | 0.1748 | 0.958 | -0.0076 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0876 | 0.0888 | 0.968 | -0.0029 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.3952 | 0.4205 | 0.987 | -0.0056 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.2086 | 0.1976 | 0.971 | -0.0058 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0922 | 0.083 | 0.964 | -0.0031 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0302 | 0.0297 | 0.908 | -0.003 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0642 | 0.0545 | 1.152 | 0.0072 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0202 | 0.0201 | 0.99 | -0.0002 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0211 | 0.0198 | 0.971 | -0.0006 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0079 | 0.0075 | 1 | 0 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| aimedSkillOrderFull: every pair of R-CE 1.4's sway table in order (the gate keeps the pairs a factor of 2 apart: aimedSkillOrder) | holds | holds |
| fcsOrderFull: each better FCS item at least 25 % tighter than the one below (the gate keeps Spacer at most 0.75 of Basic: fcsOrder) | holds | holds |

Every number inside its old band.

### ref-burst-pattern

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 8 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare.shot1 | 1 | 1 | 1 | 1 | 0 | ±0.2 | yes |
| hitShare.shot2 | 0.06 | 0.06 | 0.02 | 0.333 | -0.04 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.97 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.97 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.97 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.34 | 0.327 | 0.982 | -0.006 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0.011 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 9 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.166 | 0.171 | 0.987 | -0.0022 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.171 | 0.1666 | 0.99 | -0.0016 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1724 | 0.1703 | 1.024 | 0.004 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 20 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 21 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.101 | 0.107 | 1.081 | 0.008 | none | yes |
| spread0.sd | 0.2118 | 0.2022 | 0.1866 | 0.881 | -0.0252 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0205 | 0.02 | 0.957 | -0.0009 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 12 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.4 | 3.64 | 0.668 | -1.81 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 1 | 1 | 1 | 0 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 12 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 20 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 42.5851 | 35.45 | 0.811 | -8.2519 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 56.402 | 44.65 | 0.796 | -11.458 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 47.8017 | 37.15 | 0.703 | -15.6947 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 57.586 | 40.5 | 0.767 | -12.272 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 65.587 | 39.75 | 0.607 | -25.6861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 66.75 | 39.05 | 0.652 | -20.85 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 58.504 | 43 | 0.655 | -22.639 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 66 | 38.05 | 0.663 | -19.3 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 65.7543 | 39.2 | 0.699 | -16.8466 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 61.95 | 36.3 | 0.604 | -23.8 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 107.8621 | 74.6 | 0.839 | -14.2863 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 94 | 81.25 | 0.891 | -9.9 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 62.4183 | 35.35 | 0.597 | -23.8499 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 55.4 | 47.7 | 0.82 | -10.45 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 49.0122 | 87.9021 | 1.719 | 36.7801 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 121.5483 | 99.95 | 0.834 | -19.855 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 4.0801 | 45.2833 | 10.546 | 40.9896 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.8 | 0 | 0 | -0.9 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 103.3917 | 76.3167 | 0.762 | -23.79 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.5893 | 12.4333 | 1.82 | 5.6001 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.55 | 0.55 | -0.45 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 58.15 | 48.6167 | 0.79 | -12.9 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5.25 | – | 5.25 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.65 | 0.65 | -0.35 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 20.843 | 16.65 | 0.744 | -5.742 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: every round's mean damage to the unarmoured pawn within 20 % of CE's | holds | **does not hold** |
| damageArmourDefeating70: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).
- An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).
- 105mmL7A3_APFSDS.marine.damage is outside its old band; no note yet on what a player would see.

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 536.8 | 371.2 | 0.69 | -167.1 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 360 | 0.682 | -168 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 401.8 | 193.1 | 0.479 | -209.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 188 | 0.475 | -208 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 240.3 | 110.6 | 0.461 | -129.1 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.2 (deterministic with CE: checked in the gate) | 107.2 | 0.451 | -130.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 3 | 2.3 | 1.917 | 1.1 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1878.4 | 0.855 | -317.6 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1646.8 | 1556 | 0.945 | -91.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988.4 | 1236.8 | 1.251 | 248.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548 | 600 | 1.092 | 50.8 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 61.78 | 62.6 | 0.997 | -0.18 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 21.62 | 25.4 | 1.193 | 4.11 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 125.09 | 125.13 | 1.016 | 1.92 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 60.79 | 55.46 | 1.112 | 5.57 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0 | 0.015 | 0.484 | -0.016 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0 | 0.031 | 0.403 | -0.046 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.78 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.73 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 125.12 | 124.4 | 0.994 | -0.72 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 54.85 | 52.45 | 0.923 | -4.38 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0 | 0.026 | 6.5 | 0.022 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.022 | 0.052 | 2 | 0.026 | ±0.15 | yes |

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

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 5.25 | 7 | 1.273 | 1.5 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8805 | 1.8645 | 0.987 | -0.0238 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1251 | 0.1329 | 0.927 | -0.0105 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5635 | 1.5635 | 0.991 | -0.0145 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3578 | 0.3663 | 0.996 | -0.0014 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0871 | 1.037 | 0.961 | -0.042 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5512 | 0.5433 | 0.977 | -0.0126 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 14 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 19 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 0.989 | 0.991 | 1.009 | 0.009 | ±50% | yes |
| gct.rainOverDay | 1.01 | 0.994 | 0.986 | 0.976 | -0.024 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.985 | 0.986 | 1.004 | 0.004 | ±50% | yes |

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
| sig33.alongSd | 16.5947 | 17.6428 | 16.3631 | 0.986 | -0.2316 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.93 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### ref-shield

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.033 | 0.124 | -0.234 | ±0.15 | **no** |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the front a seated gunner is reached by fewer rounds without CE than with it (the share above): vanilla's flight sends most front rounds into the turret's hull before they reach the seat, and the shield stops three in four of the rest; with CE more rounds pass over the hull to him. Behind his shield he is somewhat safer without CE.
- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

without CE: functional checks pass, 1 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.083 | 0.553 | -0.067 | ±0.15 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.49 | 0.32 | -0.08 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.401 | 0.352 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)

## Not compared yet

Pending without CE (their mechanic is not built yet): ref-casings (until Task 18).
