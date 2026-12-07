# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 1509c08, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 201 s, CE 207 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 42 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 40 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.3121 | 0.3048 | 0.977 | -0.0073 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1703 | 0.1691 | 1.009 | 0.0015 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6672 | 1.6967 | 1.001 | 0.0021 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1558 | 1.1557 | 1.005 | 0.0057 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0937 | 2.1033 | 1.014 | 0.0298 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4407 | 1.4376 | 0.999 | -0.001 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6296 | 0.643 | 1.015 | 0.0098 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4156 | 0.4138 | 1.007 | 0.003 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.5018 | 1.4942 | 1 | -0.0006 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0281 | 1.0288 | 1.001 | 0.0011 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2279 | 1.2253 | 1.005 | 0.0066 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8247 | 0.8221 | 1.002 | 0.0019 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1852 | 0.176 | 0.965 | -0.0064 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0856 | 0.0873 | 0.952 | -0.0044 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.3912 | 0.4188 | 0.983 | -0.0073 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.2055 | 0.1932 | 0.95 | -0.0102 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0818 | 0.0782 | 0.908 | -0.0079 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0309 | 0.0315 | 0.963 | -0.0012 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0602 | 0.0545 | 1.152 | 0.0072 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0208 | 0.0203 | 1 | 0 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0207 | 0.0209 | 1.025 | 0.0005 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0082 | 0.0075 | 1 | 0 | x0.67-x1.5 | yes |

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
| hitShare.shot2 | 0.06 | 0.01 | 0.05 | 0.833 | -0.01 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.94 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.95 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.99 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 1 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.98 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.98 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.98 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.97 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.367 | 0.317 | 0.952 | -0.016 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 8 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.1686 | 0.1658 | 0.957 | -0.0074 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1691 | 0.172 | 1.023 | 0.0038 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1611 | 0.172 | 1.034 | 0.0057 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 22 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 22 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.093 | 0.106 | 1.071 | 0.007 | none | yes |
| spread0.sd | 0.2118 | 0.2148 | 0.2051 | 0.968 | -0.0067 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.02 | 0.0217 | 1.038 | 0.0008 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 12 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.3 | 3.68 | 0.675 | -1.77 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 1 | 1 | 1 | 0 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 13 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 16 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 41.7444 | 40.8 | 0.934 | -2.9019 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 58.75 | 40.1 | 0.715 | -16.008 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 54.832 | 41.15 | 0.779 | -11.6947 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 61.2 | 36.65 | 0.694 | -16.122 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 62.4402 | 35.9 | 0.549 | -29.5361 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 61.8 | 47.05 | 0.785 | -12.85 | x0.67-x1.5 or ±3 | yes |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 63.399 | 42.8 | 0.652 | -22.839 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 62.4 | 42.35 | 0.738 | -15 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 62.9027 | 38.35 | 0.684 | -17.6966 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 67.1 | 44.3 | 0.737 | -15.8 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 100.2501 | 87.1 | 0.98 | -1.7863 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 92.15 | 102.5 | 1.125 | 11.35 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 62.9619 | 47.5 | 0.802 | -11.6999 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 60.3 | 35.45 | 0.61 | -22.7 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 50.016 | 95.5542 | 1.869 | 44.4322 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 119.1902 | 106.0854 | 0.885 | -13.7196 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 3.9769 | 50.15 | 11.68 | 45.8563 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.85 | 0 | 0 | -0.9 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 101.5333 | 77.2333 | 0.772 | -22.8734 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.7361 | 15.7833 | 2.31 | 8.9501 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.55 | 0.55 | -0.45 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 62.119 | 41.7958 | 0.679 | -19.7209 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5.95 | – | 5.95 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.7 | 0.7 | -0.3 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.734 | 17.1 | 0.764 | -5.292 | x0.67-x1.5 or ±3 | yes |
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

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 537.7 | 375.1 | 0.697 | -163.2 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 359.2 | 0.68 | -168.8 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 401.4 | 196.1 | 0.487 | -206.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 189.6 | 0.479 | -206.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 240.7 | 107.9 | 0.45 | -131.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 236.8 (deterministic with CE: checked in the gate) | 104 | 0.438 | -133.6 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 1.6 | 0 | 0 | -1.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1876 | 0.854 | -320 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1646.8 | 1556.8 | 0.945 | -90.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988 | 1237.6 | 1.252 | 249.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 549.6 | 597.6 | 1.088 | 48.4 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 57.83 | 60.34 | 0.961 | -2.44 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 23.96 | 22.4 | 1.052 | 1.11 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 122.24 | 124.27 | 1.009 | 1.06 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 54.85 | 48.56 | 0.973 | -1.33 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0.015 | 0 | 0 | -0.031 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.046 | 0.031 | 0.403 | -0.046 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.99 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.81 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.99 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.74 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.07 | 125.05 | 0.999 | -0.07 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 49.01 | 55.35 | 0.974 | -1.48 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.013 | 0.026 | 6.5 | 0.022 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.035 | 0.039 | 1.5 | 0.013 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 4.95 | 7 | 1.273 | 1.5 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8497 | 1.9136 | 1.013 | 0.0253 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1292 | 0.1413 | 0.985 | -0.0021 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5976 | 1.5566 | 0.986 | -0.0214 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3668 | 0.363 | 0.987 | -0.0047 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0753 | 1.0297 | 0.954 | -0.0493 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5532 | 0.5275 | 0.949 | -0.0284 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 13 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 0.986 | 0.995 | 1.013 | 0.013 | ±50% | yes |
| gct.rainOverDay | 1.01 | 0.985 | 1.002 | 0.992 | -0.008 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.974 | 0.987 | 1.005 | 0.005 | ±50% | yes |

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
| sig33.alongSd | 16.5947 | 18.0635 | 19.3558 | 1.166 | 2.7611 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.91 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.43 | 0.29 | -0.11 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.413 | 0.353 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)

## Not compared yet

Pending without CE (their mechanic is not built yet): ref-shield (until Task 17), ref-casings (until Task 18).
