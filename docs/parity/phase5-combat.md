# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 5d9319c, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 189 s, CE 216 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 34 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 38 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.3154 | 0.3006 | 0.963 | -0.0115 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1704 | 0.1693 | 1.01 | 0.0017 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6869 | 1.6838 | 0.994 | -0.0108 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1579 | 1.1492 | 0.999 | -0.0008 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0738 | 2.0927 | 1.009 | 0.0192 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4389 | 1.4392 | 1 | 0.0006 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6458 | 0.6257 | 0.988 | -0.0075 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4106 | 0.4105 | 0.999 | -0.0003 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.4992 | 1.5058 | 1.007 | 0.011 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0286 | 1.0311 | 1.003 | 0.0034 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2266 | 1.2223 | 1.003 | 0.0036 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8281 | 0.8264 | 1.008 | 0.0062 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1832 | 0.1986 | 1.089 | 0.0162 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0865 | 0.0871 | 0.95 | -0.0046 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.4182 | 0.4132 | 0.97 | -0.0129 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.2058 | 0.2099 | 1.032 | 0.0065 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0865 | 0.0754 | 0.876 | -0.0107 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0332 | 0.03 | 0.917 | -0.0027 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0483 | 0.0531 | 1.123 | 0.0058 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0179 | 0.0186 | 0.916 | -0.0017 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0232 | 0.0215 | 1.054 | 0.0011 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0077 | 0.0076 | 1.013 | 0.0001 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| aimedSkillOrderFull: ref-dispersion: every pair of R-CE 1.4's sway table in order (the gate keeps the pairs a factor of 2 apart: aimedSkillOrder) | holds | holds |
| fcsOrderFull: ref-dispersion: each better FCS item at least 25 % tighter than the one below (the gate keeps Spacer at most 0.75 of Basic: fcsOrder) | holds | holds |

Every number inside its old band.

### ref-burst-pattern

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 8 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare.shot1 | 1 | 1 | 1 | 1 | 0 | ±0.2 | yes |
| hitShare.shot2 | 0.06 | 0.07 | 0.11 | 1.833 | 0.05 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.97 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.98 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.94 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.94 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.98 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.99 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.99 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.333 | 0.297 | 0.892 | -0.036 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0.011 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: ref-burst-pattern: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.1634 | 0.167 | 0.964 | -0.0062 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1644 | 0.1703 | 1.012 | 0.0021 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1623 | 0.1656 | 0.996 | -0.0007 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: ref-dark-rain: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: ref-dark-rain: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 23 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 21 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.108 | 0.103 | 1.04 | 0.004 | none | yes |
| spread0.sd | 0.2118 | 0.1833 | 0.1992 | 0.941 | -0.0126 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0198 | 0.0206 | 0.986 | -0.0003 | x0.67-x1.5 | yes |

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
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.53 | 4.12 | 0.756 | -1.33 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 0.99 | 0.99 | 0.99 | -0.01 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 12 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 14 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 42.3215 | 44.1 | 1.009 | 0.3981 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 59.45 | 46.05 | 0.821 | -10.058 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 49.5722 | 43.2 | 0.817 | -9.6447 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 52.836 | 39.15 | 0.742 | -13.622 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 65.1092 | 42.7 | 0.653 | -22.7361 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 63.277 | 39.75 | 0.664 | -20.15 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 64.9502 | 38.2 | 0.582 | -27.439 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 60.75 | 40.65 | 0.709 | -16.7 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 58.6031 | 39.3 | 0.701 | -16.7466 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 62.25 | 43.15 | 0.718 | -16.95 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 115.967 | 94.35 | 1.061 | 5.4637 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 113.35 | 99.95 | 1.097 | 8.8 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 71.4705 | 47.3 | 0.799 | -11.8999 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 58.95 | 37.55 | 0.646 | -20.6 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 50.4606 | 94.4625 | 1.848 | 43.3405 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 121.5205 | 103.875 | 0.867 | -15.93 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 4.3063 | 48.8083 | 11.367 | 44.5146 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.8 | 0.1 | 0.111 | -0.8 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 99.165 | 82.2167 | 0.821 | -17.89 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.7492 | 17.3167 | 2.534 | 10.4835 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.7 | 0.7 | -0.3 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 60.1273 | 38.5292 | 0.626 | -22.9875 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5.95 | – | 5.95 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.6 | 0.6 | -0.4 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.452 | 16.4 | 0.732 | -5.992 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: ref-armour: every round's mean damage to the unarmoured pawn within 20 % of CE's | does not hold | **does not hold** |
| damageArmourDefeating70: ref-armour: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (per hit: small fragment 6 against 0, airburst fragment 49 against 4, large fragment 17 against 7): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An unarmoured raider hit by an AP round or a large fragment takes about a quarter to a third less damage per hit without CE, and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).
- An AP round through power armour deals about a third less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 537.8 | 369.9 | 0.687 | -168.4 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | – | 358.4 | 0.679 | -169.6 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 400 | 195.5 | 0.485 | -207.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | – | 190.4 | 0.481 | -205.6 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 239.5 | 111.2 | 0.464 | -128.5 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | – | 107.2 | 0.451 | -130.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 3.3 | 2.1 | 1.75 | 0.9 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1875.2 | 0.854 | -320.8 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1647.2 | 1555.2 | 0.944 | -92 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988 | 1237.6 | 1.252 | 249.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548.4 | 598.4 | 1.09 | 49.2 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 63.76 | 57.22 | 0.911 | -5.56 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 23.13 | 22.77 | 1.07 | 1.48 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 125.1 | 125.59 | 1.019 | 2.38 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 49.89 | 69.38 | 1.391 | 19.49 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0 | 0 | 0 | -0.031 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.015 | 0.015 | 0.195 | -0.062 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.73 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.75 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.07 | 125.4 | 1.002 | 0.28 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 51.93 | 53.28 | 0.938 | -3.55 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.004 | 0.009 | 2.25 | 0.005 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.026 | 0.03 | 1.154 | 0.004 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: ref-fragments: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 5.2 | 7.3 | 1.327 | 1.8 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8741 | 1.8983 | 1.005 | 0.01 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1298 | 0.1429 | 0.997 | -0.0005 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5733 | 1.5437 | 0.978 | -0.0343 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3798 | 0.3669 | 0.998 | -0.0008 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0902 | 1.029 | 0.954 | -0.05 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5491 | 0.5428 | 0.976 | -0.0131 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: ref-indirect: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 11 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 13 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 1.016 | 1.038 | 1.057 | 0.056 | ±50% | yes |
| gct.rainOverDay | 1.01 | 1.016 | 1.021 | 1.011 | 0.011 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 1.01 | 1.028 | 1.047 | 0.046 | ±50% | yes |

Every number inside its old band.

### indirect-range-error

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on 13d8fc3; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| sig33.alongSd | 16.5947 | 17.3465 | 17.4094 | 1.049 | 0.8147 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.95 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.38 | 0.36 | -0.04 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.401 | 0.352 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one about a third of the time without CE and about two in five with CE (the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)

## Not compared yet

Pending without CE (their mechanic is not built yet): ref-shield (until Task 17), ref-casings (until Task 18).
