# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC aec7315, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 250 s, CE 240 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not in these tables: the gate compares them with CE's and fails outside their band; the last section shows them, measured without CE in this run. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 37 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 37 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.2856 | 0.3348 | 1.073 | 0.0227 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1632 | 0.1718 | 1.025 | 0.0042 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6519 | 1.6797 | 0.991 | -0.0149 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1496 | 1.1665 | 1.014 | 0.0165 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.1055 | 2.0853 | 1.006 | 0.0118 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4372 | 1.4456 | 1.005 | 0.007 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6374 | 0.6492 | 1.025 | 0.016 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4111 | 0.4171 | 1.015 | 0.0063 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.524 | 1.4967 | 1.001 | 0.0019 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0292 | 1.027 | 0.999 | -0.0007 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.2076 | 1.2042 | 0.988 | -0.0145 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.8168 | 0.8252 | 1.006 | 0.005 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.1895 | 0.2013 | 1.104 | 0.0189 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0891 | 0.0897 | 0.978 | -0.002 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.422 | 0.3843 | 0.902 | -0.0418 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.217 | 0.1955 | 0.961 | -0.0079 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.086 | 0.0923 | 1.072 | 0.0062 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0318 | 0.0286 | 0.875 | -0.0041 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0587 | 0.0508 | 1.074 | 0.0035 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0199 | 0.0192 | 0.946 | -0.0011 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0209 | 0.0205 | 1.005 | 0.0001 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0078 | 0.0077 | 1.027 | 0.0002 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| aimedSkillOrderFull: every pair of R-CE 1.4's sway table in order (the gate keeps the pairs a factor of 2 apart: aimedSkillOrder) | holds | holds |
| fcsOrderFull: each better FCS item at least 25 % tighter than the one below (the gate keeps Spacer at most 0.75 of Basic: fcsOrder) | holds | holds |

Every number inside its old band.

### ref-burst-pattern

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 10 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare.shot1 | 1 | 1 | 1 | 1 | 0 | ±0.2 | yes |
| hitShare.shot2 | 0.06 | 0.03 | 0.04 | 0.667 | -0.02 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.94 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.99 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.98 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.35 | 0.32 | 0.961 | -0.013 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.1644 | 0.1727 | 0.997 | -0.0005 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1703 | 0.1662 | 0.988 | -0.002 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1703 | 0.1643 | 0.988 | -0.002 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 22 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 21 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.098 | 0.095 | 0.96 | -0.004 | none | yes |
| spread0.sd | 0.2118 | 0.2034 | 0.1997 | 0.943 | -0.0121 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.02 | 0.019 | 0.909 | -0.0019 | x0.67-x1.5 | yes |

Every number inside its old band.

## Flight (Task 9)

### flight-cover-near-muzzle

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 954646e; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| stoppedShare | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

Every number inside its old band.

### flight-own-turret

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: A FUNCTIONAL CHECK FAILED, 12 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.ownFragmentOnTurretPerShot | 0 | 0 | 0 | – | 0 | x0.5-x1.5 or ±0.05 | yes |
| flak38.ownFragmentShotShare | 0 | 0 | 0 | – | 0 | at most x1.5 or +0.05 | yes |
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.33 | 3.69 | 0.677 | -1.76 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 0.99 | 0.98 | 0.98 | -0.02 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

### flight-ground-cell

How it was measured: a manned 76 mm OTO Melara (HE) ordered onto a ground cell 40 cells north: how far beyond the cell each shell came down, along the line (landing); a manned Flak 38, its round made harmless, ordered onto a ground cell 30 cells north with a held raider standing on it: the share of its shots that struck him (onCell). Added by the fix wave (the ground-cell rule).

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-07 on e024992; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| landing.alongMean | 1.3434 | 1.3431 | -0.0576 | -0.043 | -1.401 | ±2 | yes |
| landing.alongSd | 0.0015 | 0.0012 | 0.2027 | 135.133 | 0.2012 | x0.67-x1.5 or ±0.05 | **no** |
| onCell.hitShare | 0.567 | 0.6 | 0.483 | 0.852 | -0.084 | ±0.15 | yes |

- A direct gun ordered onto a ground cell: with CE every shell comes down in the same spot, a little over a cell beyond the cell; without CE the shells land within about half a cell of it, scattered by their up and down error. Both land on the cell a player chose; before the fix wave about half the shells flew some 30 cells beyond it without CE.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 12 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 45.3879 | 37.75 | 0.864 | -5.9519 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 62.85 | 34.25 | 0.61 | -21.858 | x0.67-x1.5 or ±3 | **no** |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 51.362 | 35.45 | 0.671 | -17.3947 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 58.6 | 39.5 | 0.749 | -13.272 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 68.5407 | 40.95 | 0.626 | -24.4861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 60.777 | 43.675 | 0.729 | -16.225 | x0.67-x1.5 or ±3 | yes |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 63.5323 | 37.95 | 0.578 | -27.689 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 62.35 | 43.4 | 0.757 | -13.95 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 63.2806 | 35.5 | 0.633 | -20.5466 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 65 | 41.25 | 0.686 | -18.85 | x0.67-x1.5 or ±3 | yes |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 102.4809 | 103.25 | 1.162 | 14.3637 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 98.5 | 101.05 | 1.109 | 9.9 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 66.1609 | 41.2 | 0.696 | -17.9999 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 62.2 | 42.95 | 0.739 | -15.2 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 47.0413 | 94.55 | 1.849 | 43.428 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 124.6279 | 91.5208 | 0.764 | -28.2842 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 4.1226 | 40.7917 | 9.5 | 36.498 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.95 | 0.2 | 0.222 | -0.7 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 106.6583 | 81.6167 | 0.815 | -18.49 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.7181 | 18.3167 | 2.681 | 11.4835 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.4 | 0.4 | -0.6 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 58.6742 | 44.85 | 0.729 | -16.6667 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 6.3 | – | 6.3 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.8 | 0.8 | -0.2 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.5 | 17.4 | 0.777 | -4.992 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| damageArmourUnarmoured20: every round's mean damage to the unarmoured pawn within 20 % of CE's | holds | **does not hold** |
| damageArmourDefeating70: every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating) | holds | holds |

- Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla's three armour outcomes; docs/TODO.md 115).
- An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla's injury model caps a hit at the body part's health; docs/TODO.md 115).
- An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).

## Explosions (Task 13)

### ref-explosion

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on d50d17a; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 76mmOtomelaraC_HE.d1.all | 538.3 | 536.2 | 374.8 | 0.696 | -163.5 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 358.4 | 0.679 | -169.6 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 400.8 | 193.7 | 0.481 | -209.2 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 190.4 | 0.481 | -205.6 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 239.2 | 109.7 | 0.458 | -130 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.6 (deterministic with CE: checked in the gate) | 105.6 | 0.444 | -132 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 0.8 | 1.3 | 1.083 | 0.1 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1877.6 | 0.855 | -318.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1647.2 | 1556.8 | 0.945 | -90.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988 | 1238.4 | 1.253 | 250 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548.4 | 598.4 | 1.09 | 49.2 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 60.79 | 62.91 | 1.002 | 0.13 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 21.95 | 23.45 | 1.101 | 2.16 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 125.1 | 119.66 | 0.971 | -3.55 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 58.81 | 60.21 | 1.207 | 10.32 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0 | 0.031 | 1 | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.015 | 0.031 | 0.403 | -0.046 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.99 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.76 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.76 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 126.06 | 124.31 | 0.994 | -0.81 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 54.37 | 55.76 | 0.981 | -1.07 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.004 | 0.017 | 4.25 | 0.013 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.013 | 0.022 | 0.846 | -0.004 | ±0.15 | yes |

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
| ringHitPerShell | 5.5 | 5.4 | 7.45 | 1.355 | 1.95 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8447 | 1.8969 | 1.005 | 0.0086 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1336 | 0.1382 | 0.964 | -0.0052 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.5312 | 1.5683 | 0.994 | -0.0097 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3506 | 0.3541 | 0.963 | -0.0136 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0333 | 1.0438 | 0.967 | -0.0352 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.533 | 0.5329 | 0.959 | -0.023 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 18 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 18 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 1.002 | 0.994 | 1.012 | 0.012 | ±50% | yes |
| gct.rainOverDay | 1.01 | 0.997 | 0.998 | 0.988 | -0.012 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 1.008 | 1 | 1.018 | 0.018 | ±50% | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin25: the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin25: the rain along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |
| lightExtensionWithin25: with the light extension, the night along-track SD within 25 % of the day's (the gate keeps at most 1.5 x: lightExtensionNotWidened) | holds | holds |

Every number inside its old band.

### indirect-range-error

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-07 on 13d8fc3; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| sig33.alongSd | 16.5947 | 17.5558 | 16.841 | 1.015 | 0.2463 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.9 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### shield-pawn-fire

How it was measured: a drafted pawn's own sniper rifle (a seeded Mercenary_Sniper, ordered to attack) at the Flak 38's seated gunner from 12 cells north (north: inside the shield's arc) and 12 cells west (west: outside it; the turret's cells beside him are vanilla cover there), and the same pawn with the vanilla assault rifle from 28 cells north (rifleNorth28), as in play: the game's shot report, its cover roll, its misses. A share counts the shots that struck the gunner or his turret (a shot that struck neither is a miss and is not counted). With CE his magazine is refilled as he fires.

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-07 on afc4dcd; CE this run: functional checks pass, 5 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| north.gunnerShare | 1 | 1 | 0.224 | 0.224 | -0.776 | ±0.15 | **no** |
| rifleNorth28.gunnerShare | 0.333 | 0.25 | 0.068 | 0.204 | -0.265 | ±0.15 | **no** |
| west.gunnerShare | 1 | 1 | 0.264 | 0.264 | -0.736 | ±0.15 | **no** |

- From the front (inside the shield's arc) a sniper's aimed shot at 12 cells reaches a seated gunner only now and then without CE (the share above: the shield stops about three in four of the shots that reach his height, the rest of the turret hits are misses that strike it) and every time with CE (Combat Extended aims at the part of him that shows above his turret and shield, just above the Flak 38's shield: docs/TODO.md 133): behind his shield he is far safer without CE.
- From the side where the turret's cells lie beside him (outside the arc), without CE the turret is vanilla cover and most shots strike it; with CE every aimed shot passes over the turret and the shield to him: a flanked gunner is safer without CE from this side, and fully exposed from the other two (docs/TODO.md 132).
- An ordinary assault rifle from 28 cells in front: without CE the shield still stops most rounds that reach the gunner's height; with CE most rounds miss altogether, and of those that strike, about half reach him (aimed above the shield, but a rifle at that range spreads; a few are stopped). From the front the gunner is still safer without CE, by less than against a sniper (docs/TODO.md 133).

### ref-shield

How it was measured: rifle rounds launched by the harness at the Flak 38's seated gunner from 12 cells (front, side, rear), each aimed at a height drawn in his 45-85 % band; without CE with the hit flags of a pawn's aimed on-target shot (it meets no world thing in flight). It measures the shield's roll on a round that arrives, not a pawn's shot: the verb's cover roll and wild misses are shield-pawn-fire's.

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.217 | 0.813 | -0.05 | ±0.15 | yes |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

How it was measured: the Flak 38's own 20 mm AP round launched by the harness from 12 cells in front of the seated gunner (a kernel projectile without CE, its own flight and cover rolls).

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.2 | 1.333 | 0.05 | ±0.15 | yes |

Every number inside its old band.

## Casings (Task 18)

### ref-casings

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 6283097; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.filthPerShot | 0.05 | 0.05 | 0.117 | 2.34 | 0.067 | ±0.15 | yes |
| oto76.filthPerShot | 0.033 | 0.05 | 0.117 | 3.545 | 0.084 | ±0.15 | yes |

Every number inside its old band.

## Ammo stacks that burn (Task 19)

### ammo-detonate

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on de9d384; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| fire.explosions | 1 | 1 | 1 | 1 | 0 | x0.5-x2 or ±5 | yes |
| queued.endedWhole | 0.25 | 0.125 | 0 | 0 | -0.25 | x0.5-x2 or ±5 | yes |
| wallDamagePerBlast | 1073.6 | 1074.3 | 1094.9 | 1.02 | 21.3 | x0.5-x2 or ±5 | yes |

Every number inside its old band.

### ammo-cookoff

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on de9d384; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| blast.flashesPerStack | 68.67 | 59.5 | 77.58 | 1.13 | 8.91 | x0.5-x2 or ±3 | yes |
| fire.flashesPerStack | 48.25 | 46.83 | 18.25 | 0.378 | -30 | x0.5-x2 or ±3 | **no** |

- A burning stack of autocannon ammo pops well under half as often without CE (the flashes per stack above, over 1500 ticks = 25 seconds, 12 stacks each): it cooks off more slowly and lasts longer in a fire. Blasted stacks pop about as often in both modes; no rounds fly in either (docs/TODO.md 136).

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.31 | 0.3 | -0.1 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.408 | 0.348 | – | – | – |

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
| 155mmGCT_HE.ticks40 | 18 | 18 | 1 | 0 | ±10% | yes |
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
| 20x139mm_APDS.perHit | 10.5 | 10.4 | 0.99 | -0.1 | ±20% | yes |
| 40x365mm_AP.perHit | 30.7 | 30.8 | 1.003 | 0.1 | ±20% | yes |
| 105mmL7A3_APFSDS.perHit | 45.7 | 45.3 | 0.991 | -0.4 | ±20% | yes |
| Fragment_Large.perHit | 4.2 | 4.4 | 1.048 | 0.2 | ±20% | yes |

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
| 155mmGCT_HE.d2.bomb | 1647.2 | 1556.8 | 0.945 | -90.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.bomb | 988.4 | 1238.4 | 1.253 | 250 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.bomb | 549.2 | 598.4 | 1.09 | 49.2 | x0.67-x1.5 or ±5 | yes |

#### explosion-overhead-ap

without CE: every check passes; CE reference recorded 2026-12-07 on c3220e5.

| number | CE (reference) | without CE | ratio | difference | gate band | inside |
|---|---|---|---|---|---|---|
| midWall.all | 4533.7 | 4533.3 | 1 | -0.4 | ±30% | yes |
| midWall.bomb | 4328 | 4328 | 1 | 0 | ±30% | yes |
| midWall.bullet | 205.7 | 205.3 | 0.998 | -0.4 | ±30% | yes |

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
