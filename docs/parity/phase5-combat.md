# Phase 5 combat model: parity with Combat Extended

Written by `node DevTools/dualmode/parity_report.mjs` on 2026-12-07, AMC 38d6036, Combat Extended 16.7.4.0. CE side: the recorded reference, and CE measured again in this run. Run time: without CE 218 s, CE 249 s.

What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. This report sets the statistics of each mechanic without CE beside CE's, at full sample sizes. A difference is not a failure: the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not here: the gate compares them with CE's and fails outside their band. "CE (this run)" shows CE measured again beside its recorded reference, so CE's own run-to-run spread can be seen.

## Accuracy (Task 10)

### ref-dispersion

without CE: functional checks pass, 37 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 41 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38Aimed.max | 0.3121 | 0.2892 | 0.3304 | 1.059 | 0.0183 | x0.5-x2 | yes |
| flak38Aimed.sd | 0.1676 | 0.1707 | 0.1696 | 1.012 | 0.002 | x0.67-x1.5 | yes |
| flak38S0Aimed.max | 1.6946 | 1.6679 | 1.6851 | 0.994 | -0.0095 | x0.5-x2 | yes |
| flak38S0Aimed.sd | 1.15 | 1.1432 | 1.1627 | 1.011 | 0.0127 | x0.67-x1.5 | yes |
| flak38S0Snapshot.max | 2.0735 | 2.0853 | 2.1089 | 1.017 | 0.0354 | x0.5-x2 | yes |
| flak38S0Snapshot.sd | 1.4386 | 1.4335 | 1.4467 | 1.006 | 0.0081 | x0.67-x1.5 | yes |
| flak38S5Aimed.max | 0.6332 | 0.6228 | 0.6565 | 1.037 | 0.0233 | x0.5-x2 | yes |
| flak38S5Aimed.sd | 0.4108 | 0.4097 | 0.4144 | 1.009 | 0.0036 | x0.67-x1.5 | yes |
| flak38S5Snapshot.max | 1.4948 | 1.5034 | 1.5142 | 1.013 | 0.0194 | x0.5-x2 | yes |
| flak38S5Snapshot.sd | 1.0277 | 1.0262 | 1.0323 | 1.004 | 0.0046 | x0.67-x1.5 | yes |
| flak38Snapshot.max | 1.2187 | 1.227 | 1.1994 | 0.984 | -0.0193 | x0.5-x2 | yes |
| flak38Snapshot.sd | 0.8202 | 0.819 | 0.825 | 1.006 | 0.0048 | x0.67-x1.5 | yes |
| flak38SnapshotSway90.max | 0.1824 | 0.2064 | 0.1852 | 1.015 | 0.0028 | x0.5-x2 | yes |
| flak38SnapshotSway90.sd | 0.0917 | 0.0901 | 0.0887 | 0.967 | -0.003 | x0.67-x1.5 | yes |
| gct155Aimed.max | 0.4261 | 0.3995 | 0.4308 | 1.011 | 0.0047 | x0.5-x2 | yes |
| gct155Aimed.sd | 0.2034 | 0.1933 | 0.2066 | 1.016 | 0.0032 | x0.67-x1.5 | yes |
| uflak38.max | 0.0861 | 0.089 | 0.081 | 0.941 | -0.0051 | x0.5-x2 | yes |
| uflak38.sd | 0.0327 | 0.0284 | 0.0301 | 0.92 | -0.0026 | x0.67-x1.5 | yes |
| uflak38Advanced.max | 0.0473 | 0.0612 | 0.0583 | 1.233 | 0.011 | x0.5-x2 | yes |
| uflak38Advanced.sd | 0.0203 | 0.0191 | 0.0216 | 1.064 | 0.0013 | x0.67-x1.5 | yes |
| uflak38Spacer.max | 0.0204 | 0.0257 | 0.02 | 0.98 | -0.0004 | x0.5-x2 | yes |
| uflak38Spacer.sd | 0.0075 | 0.0077 | 0.0075 | 1 | 0 | x0.67-x1.5 | yes |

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
| hitShare.shot2 | 0.06 | 0.03 | 0.09 | 1.5 | 0.03 | ±0.2 | yes |
| hitShare.shot3 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot4 | 0.97 | 0.96 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot5 | 0.99 | 0.98 | 1 | 1.01 | 0.01 | ±0.15 | yes |
| hitShare.shot6 | 0.96 | 0.98 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot7 | 0.97 | 0.95 | 1 | 1.031 | 0.03 | ±0.15 | yes |
| hitShare.shot8 | 0.95 | 0.97 | 1 | 1.053 | 0.05 | ±0.15 | yes |
| hitShare.shot9 | 0.96 | 0.97 | 1 | 1.042 | 0.04 | ±0.15 | yes |
| hitShare.shot10 | 0.98 | 0.99 | 1 | 1.02 | 0.02 | ±0.15 | yes |
| missShare2to4 | 0.333 | 0.35 | 0.303 | 0.91 | -0.03 | ±0.15 | yes |
| recoil90.missShare2to4 | 0 | 0.011 | 0 | – | 0 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| recoilOverrideShare: miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride) | holds | holds |

Every number inside its old band.

### ref-dark-rain

without CE: functional checks pass, 9 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 11 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| clear.sd | 0.1732 | 0.1639 | 0.1737 | 1.003 | 0.0005 | x0.67-x1.5 | yes |
| night.sd | 0.1682 | 0.1657 | 0.1642 | 0.976 | -0.004 | x0.67-x1.5 | yes |
| rain.sd | 0.1663 | 0.1684 | 0.1692 | 1.017 | 0.0029 | x0.67-x1.5 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| nightWithin20: the night SD within 20 % of the clear day's (the gate keeps at most 1.5 x: nightNotWidened) | holds | holds |
| rainWithin20: the rain SD within 20 % of the clear day's (the gate keeps at most 1.5 x: rainNotWidened) | holds | holds |

Every number inside its old band.

### ref-spread-reduction

without CE: functional checks pass, 21 s; CE reference recorded 2026-12-06 on 2e437e0; CE this run: functional checks pass, 25 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ratio90over0 | 0.099 | 0.109 | 0.095 | 0.96 | -0.004 | none | yes |
| spread0.sd | 0.2118 | 0.1979 | 0.2013 | 0.95 | -0.0105 | x0.67-x1.5 | yes |
| spread90.sd | 0.0209 | 0.0216 | 0.0192 | 0.919 | -0.0017 | x0.67-x1.5 | yes |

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
| typeC127.ownFragmentOnTurretPerShot | 5.45 | 5.46 | 3.35 | 0.615 | -2.1 | x0.5-x1.5 or ±0.05 | yes |
| typeC127.ownFragmentShotShare | 1 | 1 | 1 | 1 | 0 | at most x1.5 or +0.05 | yes |

Every number inside its old band.

## Penetration and damage (Task 12)

### ref-armour

without CE: functional checks pass, 16 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x102mmVulcan_AP.marine.damage | 43.7019 | 41.9452 | 40.1 | 0.918 | -3.6019 | x0.67-x1.5 or ±3 | yes |
| 20x102mmVulcan_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x102mmVulcan_AP.unarmoured.damage | 56.108 | 57.15 | 35.8 | 0.638 | -20.308 | x0.67-x1.5 or ±3 | **no** |
| 20x102mmVulcan_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.marine.damage | 52.8447 | 51.8102 | 39.35 | 0.745 | -13.4947 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_APDS.unarmoured.damage | 52.772 | 55.95 | 40.45 | 0.767 | -12.322 | x0.67-x1.5 or ±3 | yes |
| 20x139mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.marine.damage | 65.4361 | 64.2366 | 41.75 | 0.638 | -23.6861 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 30x165mm_APDS.unarmoured.damage | 59.9 | 59.5 | 37.225 | 0.621 | -22.675 | x0.67-x1.5 or ±3 | **no** |
| 30x165mm_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.marine.damage | 65.639 | 64.6108 | 38.2 | 0.582 | -27.439 | x0.67-x1.5 or ±3 | **no** |
| 40x365mm_AP.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 40x365mm_AP.unarmoured.damage | 57.35 | 63.9 | 44.2 | 0.771 | -13.15 | x0.67-x1.5 or ±3 | yes |
| 40x365mm_AP.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.marine.damage | 56.0466 | 66.6076 | 34.3 | 0.612 | -21.7466 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 57mmOQF_APDS.unarmoured.damage | 60.1 | 64.75 | 35.95 | 0.598 | -24.15 | x0.67-x1.5 or ±3 | **no** |
| 57mmOQF_APDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.marine.damage | 88.8863 | 104.9451 | 108.15 | 1.217 | 19.2637 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 88mmFLAK41_APHE.unarmoured.damage | 91.15 | 75.4 | 99 | 1.086 | 7.85 | x0.67-x1.5 or ±3 | yes |
| 88mmFLAK41_APHE.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.marine.damage | 59.1999 | 62.3054 | 42.7 | 0.721 | -16.4999 | x0.67-x1.5 or ±3 | yes |
| 105mmL7A3_APFSDS.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 105mmL7A3_APFSDS.unarmoured.damage | 58.15 | 63.8 | 38.8 | 0.667 | -19.35 | x0.67-x1.5 or ±3 | **no** |
| 105mmL7A3_APFSDS.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.marine.damage | 51.122 | 48.7372 | 89.2208 | 1.745 | 38.0988 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment_Large.marine.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment_Large.unarmoured.damage | 119.805 | 121.6417 | 98.4292 | 0.822 | -21.3758 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Airburst_Fragment.marine.damage | 4.2937 | 3.7373 | 44.2417 | 10.304 | 39.948 | x0.67-x1.5 or ±3 | **no** |
| Airburst_Fragment.marine.deflected | 0.9 | 0.95 | 0.1 | 0.111 | -0.8 | ±0.15 | **no** |
| Airburst_Fragment.unarmoured.damage | 100.1067 | 104.85 | 81.5 | 0.814 | -18.6067 | x0.67-x1.5 or ±3 | yes |
| Airburst_Fragment.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Large.marine.damage | 6.8332 | 6.6641 | 19.75 | 2.89 | 12.9168 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Large.marine.deflected | 1 | 1 | 0.45 | 0.45 | -0.55 | ±0.15 | **no** |
| Fragment_Large.unarmoured.damage | 61.5167 | 58.7773 | 48.0917 | 0.782 | -13.425 | x0.67-x1.5 or ±3 | yes |
| Fragment_Large.unarmoured.deflected | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| Fragment_Small.marine.damage | 0 | 0 | 5.65 | – | 5.65 | x0.67-x1.5 or ±3 | **no** |
| Fragment_Small.marine.deflected | 1 | 1 | 0.75 | 0.75 | -0.25 | ±0.15 | **no** |
| Fragment_Small.unarmoured.damage | 22.392 | 21.55 | 16.2 | 0.723 | -6.192 | x0.67-x1.5 or ±3 | yes |
| Fragment_Small.unarmoured.deflected | 0 | 0 | 0.05 | – | 0.05 | ±0.15 | yes |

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
| 76mmOtomelaraC_HE.d1.all | 538.3 | 538.3 | 372.7 | 0.692 | -165.6 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d1.bomb | 528 | 528 (deterministic with CE: checked in the gate) | 359.2 | 0.68 | -168.8 | x0.67-x1.5 or ±5 | yes |
| 76mmOtomelaraC_HE.d2.all | 402.9 | 400.7 | 197.2 | 0.489 | -205.7 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d2.bomb | 396 | 396 (deterministic with CE: checked in the gate) | 191.2 | 0.483 | -204.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.all | 239.7 | 240.8 | 108.7 | 0.453 | -131 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d3.bomb | 237.6 | 237.2 (deterministic with CE: checked in the gate) | 104.8 | 0.441 | -132.8 | x0.67-x1.5 or ±5 | **no** |
| 76mmOtomelaraC_HE.d5.all | 1.2 | 2.2 | 1.2 | 1 | 0 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d1.all | 2196 | 2196 | 1877.6 | 0.855 | -318.4 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d2.all | 1647.2 | 1647.2 | 1556 | 0.945 | -91.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d3.all | 988.4 | 988 | 1237.6 | 1.252 | 249.2 | x0.67-x1.5 or ±5 | yes |
| 155mmGCT_HE.d5.all | 549.2 | 548.8 | 599.2 | 1.091 | 50 | x0.67-x1.5 or ±5 | yes |

- A small shell's blast hurts walls one to three cells from its burst less without CE (vanilla's straight-line falloff, the owner's choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.

## Fragments and airburst (Task 14)

### ref-fragments

without CE: functional checks pass, 5 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| 20x139mm_HE.endMax | 62.78 | 62.77 | 59.38 | 0.946 | -3.4 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.endMedian | 21.29 | 20.96 | 21.29 | 1 | 0 | x0.5-x2 or ±2 | yes |
| 20x139mm_HE.within1_5 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 20x139mm_HE.within3 | 0 | 0 | 0 | – | 0 | ±0.15 | yes |
| 76mmOtomelaraC_HE.endMax | 123.21 | 124.16 | 122.8 | 0.997 | -0.41 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.endMedian | 49.89 | 55.84 | 67.21 | 1.347 | 17.32 | x0.5-x2 or ±2 | yes |
| 76mmOtomelaraC_HE.within1_5 | 0.031 | 0.046 | 0 | 0 | -0.031 | ±0.15 | yes |
| 76mmOtomelaraC_HE.within3 | 0.077 | 0.077 | 0.015 | 0.195 | -0.062 | ±0.15 | yes |
| 88mmFLAK41_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.endMedian | 0.74 | 0.78 | 0 | 0 | -0.74 | x0.5-x2 or ±2 | yes |
| 88mmFLAK41_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 88mmFLAK41_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.endMax | 0.98 | 0.98 | 0 | 0 | -0.98 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.endMedian | 0.73 | 0.77 | 0 | 0 | -0.73 | x0.5-x2 or ±2 | yes |
| 155mmGCT_HE.within1_5 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 155mmGCT_HE.within3 | 1 | 1 | 1 | 1 | 0 | ±0.15 | yes |
| 203mmSKC34_HE.endMax | 125.12 | 125.12 | 125.62 | 1.004 | 0.5 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.endMedian | 56.83 | 55.35 | 53.92 | 0.949 | -2.91 | x0.5-x2 or ±2 | yes |
| 203mmSKC34_HE.within1_5 | 0.004 | 0.004 | 0 | 0 | -0.004 | ±0.15 | yes |
| 203mmSKC34_HE.within3 | 0.026 | 0.03 | 0.022 | 0.846 | -0.004 | ±0.15 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| fragmentsReach: share within 3 cells +-0.15 of CE's, farthest x0.5-x1.5 of CE's (the gate keeps fragmentsFlyOut) | holds | holds |

Every number inside its old band.

### ref-airburst

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hostile.burstDistance | 4.202 | 4.2 | 5 | 1.19 | 0.798 | x0.67-x1.5 or ±1 | yes |

Every number inside its old band.

### fragments-hurt

without CE: functional checks pass, 3 s; CE reference recorded 2026-12-07 on 39d4e1e; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| ringHitPerShell | 5.5 | 6 | 6.75 | 1.227 | 1.25 | ±3 | yes |

Every number inside its old band.

## Indirect fire (Task 15)

### ref-indirect

without CE: functional checks pass, 7 s; CE reference recorded 2026-12-06 on 5a574b2; CE this run: functional checks pass, 7 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| d60.alongSd | 1.8883 | 1.8822 | 1.8427 | 0.976 | -0.0456 | x0.67-x1.5 or ±0.05 | yes |
| d60.crossSd | 0.1434 | 0.1323 | 0.1402 | 0.978 | -0.0032 | x0.67-x1.5 or ±0.05 | yes |
| d150.alongSd | 1.578 | 1.4962 | 1.5869 | 1.006 | 0.0089 | x0.67-x1.5 or ±0.05 | yes |
| d150.crossSd | 0.3677 | 0.3697 | 0.3537 | 0.962 | -0.014 | x0.67-x1.5 or ±0.05 | yes |
| d220.alongSd | 1.079 | 1.0271 | 1.0495 | 0.973 | -0.0295 | x0.67-x1.5 or ±0.05 | yes |
| d220.crossSd | 0.5559 | 0.5318 | 0.5379 | 0.968 | -0.018 | x0.67-x1.5 or ±0.05 | yes |

| statement (parity check) | CE (this run) | without CE |
|---|---|---|
| indirectPattern: along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane) | holds | holds |

Every number inside its old band.

### indirect-night

without CE: functional checks pass, 17 s; CE reference recorded 2026-12-07 on 695bca7; CE this run: functional checks pass, 15 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| gct.nightOverDay | 0.982 | 1.002 | 0.975 | 0.993 | -0.007 | ±50% | yes |
| gct.rainOverDay | 1.01 | 1.01 | 0.966 | 0.956 | -0.044 | ±50% | yes |
| gctLightExtension.nightOverDay | 0.982 | 0.992 | 0.975 | 0.993 | -0.007 | ±50% | yes |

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
| sig33.alongSd | 16.5947 | 16.1969 | 19.4902 | 1.174 | 2.8955 | x0.67-x1.5 or ±0.05 | yes |

Every number inside its old band.

## The guided round (Task 16)

### ref-guided

without CE: functional checks pass, 10 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 6 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| hitShare | 0.92 | 0.91 | 1 | 1.087 | 0.08 | ±0.15 | yes |

Every number inside its old band.

## The open-top gun shield (Task 17)

### shield-pawn-fire

How it was measured: a drafted pawn's own sniper rifle (a seeded Mercenary_Sniper, ordered to attack) at the Flak 38's seated gunner from 12 cells north (inside the shield's arc) and 12 cells west (outside it; the turret's cells beside him are vanilla cover there), as in play: the game's shot report, its cover roll, its misses. With CE his magazine is refilled as he fires.

without CE: functional checks pass, 6 s; CE reference recorded 2026-12-07 on bf6cf7a; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| north.gunnerShare | 1 | 1 | 0.227 | 0.227 | -0.773 | ±0.15 | **no** |
| west.gunnerShare | 1 | 1 | 0.255 | 0.255 | -0.745 | ±0.15 | **no** |

- From the front (inside the shield's arc) a pawn's aimed shot reaches a seated gunner about 1 time in 4 without CE (the shield stops three in four over his height) and every time with CE (Combat Extended aims just above the Flak 38's shield: docs/TODO.md 133): behind his shield he is far safer without CE.
- From the side where the turret's cells lie beside him (outside the arc), without CE the turret is vanilla cover and most shots strike it; with CE every aimed shot passes over the turret and the shield to him: a flanked gunner is safer without CE from this side, and fully exposed from the other two (docs/TODO.md 132).

### ref-shield

How it was measured: rifle rounds launched by the harness at the Flak 38's seated gunner from 12 cells (front, side, rear), each aimed at a height drawn in his 45-85 % band; without CE with the hit flags of a pawn's aimed on-target shot (it meets no world thing in flight). It measures the shield's roll on a round that arrives, not a pawn's shot: the verb's cover roll and wild misses are shield-pawn-fire's.

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-06 on f478c5a; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.267 | 0.267 | 0.333 | 1.247 | 0.066 | ±0.15 | yes |
| rear.gunnerShare | 0.633 | 0.633 | 1 | 1.58 | 0.367 | ±0.15 | **no** |
| side.gunnerShare | 0.683 | 0.683 | 1 | 1.464 | 0.317 | ±0.15 | **no** |

- From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret's hull first (CE's boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).

### shield-kernel-projectile

How it was measured: the Flak 38's own 20 mm AP round launched by the harness from 12 cells in front of the seated gunner (a kernel projectile without CE, its own flight and cover rolls).

without CE: functional checks pass, 2 s; CE reference recorded 2026-12-07 on f940484; CE this run: functional checks pass, 3 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| front.gunnerShare | 0.15 | 0.15 | 0.283 | 1.887 | 0.133 | ±0.15 | yes |

Every number inside its old band.

## Casings (Task 18)

### ref-casings

without CE: functional checks pass, 4 s; CE reference recorded 2026-12-07 on 6283097; CE this run: functional checks pass, 4 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| flak38.filthPerShot | 0.05 | 0.017 | 0.1 | 2 | 0.05 | ±0.15 | yes |
| oto76.filthPerShot | 0.033 | 0.017 | 0.1 | 3.03 | 0.067 | ±0.15 | yes |

Every number inside its old band.

## Ammo stacks that burn (Task 19)

### ammo-detonate

without CE: functional checks pass, 1 s; CE reference recorded 2026-12-07 on db96565; CE this run: functional checks pass, 2 s.

| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |
|---|---|---|---|---|---|---|---|
| fire.explosions | 1 | 1 | 1 | 1 | 0 | x0.5-x2 or ±5 | yes |
| wallDamagePerBlast | 1073.6 | 1074.7 | 1094.7 | 1.02 | 21.1 | x0.5-x2 or ±5 | yes |

Every number inside its old band.

## Target choice (phase 4 Task 9)

### toggle-off (targeting_scenario.mjs)

without CE: functional checks pass, 100 trials; CE reference 8 of 20, recorded 2026-12-05 on 3ce5b62.

| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |
|---|---|---|---|---|---|---|
| share of trials with A (the far target) first | 0.4 | 0.32 | 0.37 | -0.03 | +-0.3 (the old pass band: 6 of 20) | yes |
| share of A in the turret's own search (finderAShare) | – | 0.407 | 0.366 | – | – | – |

- With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game's own target finder against CE's; docs/TODO.md 96): a player sees no difference in a fight. (inside the old band in this run.)
