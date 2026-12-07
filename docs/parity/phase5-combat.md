# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC a9ac670, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 201 s, CE 233 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 39 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 40 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.2988 | 0.2984 | 0.956 | -0.0137 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1685 | 0.1712 | 1.021 | 0.0036 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6715 | 1.6831 | 0.993 | -0.0115 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1598 | 1.1511 | 1.001 | 0.0011 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0901 | 2.0934 | 1.01 | 0.0199 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4419 | 1.4397 | 1.001 | 0.0011 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6564 | 0.6346 | 1.002 | 0.0014 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4139 | 0.4156 | 1.012 | 0.0048 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.5251 | 1.5005 | 1.004 | 0.0057 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.029 | 1.028 | 1 | 0.0003 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2293 | 1.2225 | 1.003 | 0.0038 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8249 | 0.8247 | 1.005 | 0.0045 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1731 | 0.1852 | 1.015 | 0.0028 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0937 | 0.0856 | 0.933 | -0.0061 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.3997 | 0.4058 | 0.952 | -0.0203 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.1841 | 0.2084 | 1.025 | 0.005 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0912 | 0.0884 | 1.027 | 0.0023 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0309 | 0.0329 | 1.006 | 0.0002 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0518 | 0.0581 | 1.228 | 0.0108 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0207 | 0.0179 | 0.882 | -0.0024 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0247 | 0.0227 | 1.113 | 0.0023 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0071 | 0.0079 | 1.053 | 0.0004 | x0.67-x1.5 | yes |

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
| hitShare.shot2 | 0.06 | 0.04 | 0.08 | 1.333 | 0.02 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.98 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.96 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.98 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.95 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.343 | 0.307 | 0.922 | -0.026 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0.022 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 8 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.165 | 0.1681 | 0.971 | -0.0051 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1696 | 0.1677 | 0.997 | -0.0005 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1681 | 0.1754 | 1.055 | 0.0091 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 21 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 22 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.109 | 0.101 | 1.02 | 0.002 | none | yes |
| spread0.sd | 0.2118 | 0.1882 | 0.2008 | 0.948 | -0.011 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0206 | 0.0203 | 0.971 | -0.0006 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 1 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 8 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 13 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.5 | 3.55 | 0.651 | -1.9 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 1 | 0.99 | 0.99 | -0.01 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 14 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 43.543 | 42.5 | 0.972 | -1.2019 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 52.552 | 40.8 | 0.727 | -15.308 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 54.111 | 38.4 | 0.727 | -14.4447 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 53.594 | 37 | 0.701 | -15.772 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 63.9243 | 35.85 | 0.548 | -29.5861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 54.377 | 39.05 | 0.652 | -20.85 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 68.4686 | 40.85 | 0.622 | -24.789 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 58.55 | 44.15 | 0.77 | -13.2 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 61.1561 | 33.7 | 0.601 | -22.3466 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 63.7 | 43.3 | 0.72 | -16.8 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 80.3236 | 111.05 | 1.249 | 22.1637 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 112.8 | 84.2 | 0.924 | -6.95 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 62.6085 | 34.65 | 0.585 | -24.5499 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 56.5 | 40.1 | 0.69 | -18.05 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 51.6649 | 93.3417 | 1.826 | 42.2197 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 132.4616 | 98.5667 | 0.823 | -21.2383 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 4.0718 | 45.5333 | 10.605 | 41.2396 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.8 | 0.05 | 0.056 | -0.85 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 101.7267 | 81.15 | 0.811 | -18.9567 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.7181 | 16.9917 | 2.487 | 10.1585 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.5 | 0.5 | -0.5 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 62.925 | 46.8417 | 0.761 | -14.675 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 4.8 | – | 4.8 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.7 | 0.7 | -0.3 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.192 | 16.95 | 0.757 | -5.442 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: every round's mean damage to the unarmoured pawn within 20 % of CE's | does not hold | **does not hold** |
| damageArmourDefeating70: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).
- An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).
- 105mmL7A3_APFSDS.marine.damage is outside its old band; no note yet on what a player would see.

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 544.1 | 371.3 | 0.69 | -167 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 359.2 | 0.68 | -168.8 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 399.6 | 194.9 | 0.484 | -208 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 189.6 | 0.479 | -206.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 241 | 108.3 | 0.452 | -131.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.2 (deterministic with CE: checked in the gate) | 105.6 | 0.444 | -132 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 1.2 | 0.8 | 0.667 | -0.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1875.2 | 0.854 | -320.8 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1647.6 | 1556.8 | 0.945 | -90.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988.4 | 1239.2 | 1.254 | 250.8 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548 | 597.6 | 1.088 | 48.4 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 60.8 | 62.91 | 1.002 | 0.13 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 25.12 | 20.12 | 0.945 | -1.17 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 126.06 | 125.1 | 1.015 | 1.89 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 68.7 | 53.91 | 1.081 | 4.02 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0 | 0.015 | 0.484 | -0.016 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.015 | 0.062 | 0.805 | -0.015 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.81 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.99 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.78 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.06 | 125.37 | 1.002 | 0.25 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 62.28 | 54.08 | 0.952 | -2.75 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.004 | 0.026 | 6.5 | 0.022 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.017 | 0.048 | 1.846 | 0.022 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 5.1 | 7.1 | 1.291 | 1.6 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8778 | 1.8303 | 0.969 | -0.058 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1265 | 0.1351 | 0.942 | -0.0083 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5813 | 1.5747 | 0.998 | -0.0033 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3643 | 0.3602 | 0.98 | -0.0075 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0826 | 1.0418 | 0.966 | -0.0372 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5453 | 0.5395 | 0.97 | -0.0164 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 11 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 17 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 1 | 0.975 | 0.993 | -0.007 | ±50% | yes |
| gct.rainOverDay | 1.01 | 1.032 | 0.962 | 0.952 | -0.048 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.987 | 0.984 | 1.002 | 0.002 | ±50% | yes |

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
| sig33.alongSd | 16.5947 | 15.0925 | 18.3133 | 1.104 | 1.7186 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.92 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### ref-shield

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.183 | 0.685 | -0.084 | ±0.15 | yes |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

without CE: functional checks pass, 1 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.233 | 1.553 | 0.083 | ±0.15 | yes |

Every number inside its old band.

## Casings (Task 18)

### ref-casings

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-07 on 6283097; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.filthPerShot | 0.05 | 0.083 | 0.05 | 1 | 0 | ±0.15 | yes |
| oto76.filthPerShot | 0.033 | 0.017 | 0.067 | 2.03 | 0.034 | ±0.15 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.41 | 0.31 | -0.09 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.411 | 0.347 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)
