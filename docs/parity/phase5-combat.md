# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 965a147, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 202 s, CE 223 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 37 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 38 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.2908 | 0.2906 | 0.931 | -0.0215 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1664 | 0.1622 | 0.968 | -0.0054 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6712 | 1.663 | 0.981 | -0.0316 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1547 | 1.1469 | 0.997 | -0.0031 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0689 | 2.0911 | 1.008 | 0.0176 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4374 | 1.4362 | 0.998 | -0.0024 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6377 | 0.6638 | 1.048 | 0.0306 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4126 | 0.4102 | 0.999 | -0.0006 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.5225 | 1.511 | 1.011 | 0.0162 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0298 | 1.0266 | 0.999 | -0.0011 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2112 | 1.2047 | 0.989 | -0.014 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8246 | 0.8196 | 0.999 | -0.0006 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1977 | 0.1766 | 0.968 | -0.0058 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0877 | 0.0905 | 0.987 | -0.0012 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.4128 | 0.4343 | 1.019 | 0.0082 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.1979 | 0.2064 | 1.015 | 0.003 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.0887 | 0.0928 | 1.078 | 0.0067 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0327 | 0.0321 | 0.982 | -0.0006 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0594 | 0.056 | 1.184 | 0.0087 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0202 | 0.0195 | 0.961 | -0.0008 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0224 | 0.0212 | 1.039 | 0.0008 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0076 | 0.0076 | 1.013 | 0.0001 | x0.67-x1.5 | yes |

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
| hitShare.shot2 | 0.06 | 0.06 | 0.08 | 1.333 | 0.02 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.98 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.98 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.96 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.96 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.97 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.99 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.97 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.327 | 0.307 | 0.922 | -0.026 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0.011 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 11 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.166 | 0.17 | 0.982 | -0.0032 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1697 | 0.1664 | 0.989 | -0.0018 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1694 | 0.1647 | 0.99 | -0.0016 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 21 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 21 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.098 | 0.106 | 1.071 | 0.007 | none | yes |
| spread0.sd | 0.2118 | 0.2034 | 0.1974 | 0.932 | -0.0144 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0199 | 0.0209 | 1 | 0 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 12 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 12 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.36 | 3.72 | 0.683 | -1.73 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 0.99 | 0.99 | 0.99 | -0.01 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 14 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 16 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 42.2793 | 38 | 0.87 | -5.7019 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 58.104 | 47.05 | 0.839 | -9.058 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 49.9282 | 37.9 | 0.717 | -14.9447 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 56.35 | 36.1 | 0.684 | -16.672 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 65.9725 | 42.75 | 0.653 | -22.6861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 63.177 | 41.4 | 0.691 | -18.5 | x0.67-x1.5 or ±3 | yes |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 68.3689 | 36.25 | 0.552 | -29.389 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 65.75 | 36.95 | 0.644 | -20.4 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 58.0621 | 44.15 | 0.788 | -11.8966 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 59.65 | 38.5 | 0.641 | -21.6 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 100.2076 | 94.7 | 1.065 | 5.8137 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 108.2 | 88.2 | 0.968 | -2.95 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 66.6494 | 33.1 | 0.559 | -26.0999 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 61.5 | 38.8 | 0.667 | -19.35 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 51.018 | 95.7146 | 1.872 | 44.5926 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 123.5942 | 100.6458 | 0.84 | -19.1592 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 4.5232 | 50.0833 | 11.664 | 45.7896 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.85 | 0.2 | 0.222 | -0.7 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 105.675 | 79.85 | 0.798 | -20.2567 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.8201 | 17.4917 | 2.56 | 10.6585 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.5 | 0.5 | -0.5 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 64.7333 | 48.7917 | 0.793 | -12.725 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5 | – | 5 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| Fragment_Small.unarmoured.damage | 22.392 | 20.937 | 15.7 | 0.701 | -6.692 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: every round's mean damage to the unarmoured pawn within 20 % of CE's | holds | **does not hold** |
| damageArmourDefeating70: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).
- An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).
- 105mmL7A3_APFSDS.marine.damage is outside its old band; no note yet on what a player would see.

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 536.3 | 373.8 | 0.694 | -164.5 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 359.2 | 0.68 | -168.8 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 399.1 | 196.5 | 0.488 | -206.4 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 190.4 | 0.481 | -205.6 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 239.8 | 106.5 | 0.444 | -133.2 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.6 (deterministic with CE: checked in the gate) | 104 | 0.438 | -133.6 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 3.7 | 1.3 | 1.083 | 0.1 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1876.8 | 0.855 | -319.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1648 | 1557.6 | 0.946 | -89.6 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988.4 | 1238.4 | 1.253 | 250 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548.8 | 596.8 | 1.087 | 47.6 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 9 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 59.8 | 63.5 | 1.011 | 0.72 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 20.99 | 23.4 | 1.099 | 2.11 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0.02 | – | 0.02 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 125.11 | 123.74 | 1.004 | 0.53 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 67.71 | 53.21 | 1.067 | 3.32 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0.015 | 0 | 0 | -0.031 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.046 | 0 | 0 | -0.077 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.99 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.85 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.73 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.06 | 124.21 | 0.993 | -0.91 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 53.86 | 55.67 | 0.98 | -1.16 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.013 | 0.022 | 5.5 | 0.018 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.022 | 0.035 | 1.346 | 0.009 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 5.05 | 6.8 | 1.236 | 1.3 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.87 | 1.8686 | 0.99 | -0.0197 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1324 | 0.13 | 0.907 | -0.0134 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5778 | 1.5593 | 0.988 | -0.0187 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3707 | 0.3619 | 0.984 | -0.0058 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0633 | 1.0238 | 0.949 | -0.0552 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5614 | 0.5591 | 1.006 | 0.0032 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 12 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 16 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 0.994 | 0.986 | 1.004 | 0.004 | ±50% | yes |
| gct.rainOverDay | 1.01 | 1.009 | 0.999 | 0.989 | -0.011 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.972 | 1.007 | 1.025 | 0.025 | ±50% | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin25: the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin25: the rain along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |
| lightExtensionWithin25: with the light extension, the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: lightExtensionNotWidened) | holds | holds |

Every number inside its old band.

### indirect-range-error

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 13d8fc3; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| sig33.alongSd | 16.5947 | 16.7821 | 17.0143 | 1.025 | 0.4196 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.96 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### ref-shield

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.233 | 0.873 | -0.034 | ±0.15 | yes |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.283 | 1.887 | 0.133 | ±0.15 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.43 | 0.28 | -0.12 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.398 | 0.325 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)

## Not compared yet

Pending without CE (their mechanic is not built yet): ref-casings (until Task 18).
