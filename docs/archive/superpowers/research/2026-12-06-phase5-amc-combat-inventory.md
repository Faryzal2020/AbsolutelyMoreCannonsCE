# Phase 5 (combat model) research: what AMC's defs ask of the combat model, and what the Standalone kernel does with it today

Read-only research, 2026-12-06, AMC branch `feature/dual-mode-phase5` @ `161b4d0` (clean tree), game 1.7.5028.
`$K` = `Source/AbsolutelyMoreCannons/Standalone`, `$S` = `Source/AbsolutelyMoreCannons/Shared`,
`$B` = `Source/AbsolutelyMoreCannons/BackendCE` (all repo-relative). Vanilla code was read decompiled from
`<RimWorld>/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll` and is cited as `Type.Member`. "Read" means verified by
reading the cited code; "counted" means a number from the script described in "How the counts were made"; "inferred"
marks a conclusion drawn from reading that no run confirmed. Combat Extended (CE) is described only by what AMC's own
code does with it, or as observed by earlier AMC tests; no CE code is reproduced here.

---

## Summary

- **56 turrets, 6 kinds** (section 1.0): 12 autocannons, 2 rotary close-in guns (CIWS), 14 direct-only guns, 13
  dual-mode guns (each a direct turret and an indirect turret joined by mode swap, 26 defs), 2 indirect-only heavy guns.
  Their ammo sets name **81 projectiles** (77 AMC, 4 stand-ins); 10 more AMC projectile defs are named by no turret.
- **Every phase-5 field already parses** in the Standalone payload (the build's `check-xml-fields` and the 0-error
  Standalone load prove it). Almost none acts (section 2.1). What acts today: speed (direct shots only), damage def and
  amount, `explosionRadius` on `ProjectileCE_Explosive` (as a vanilla explosion), range and minimum range (vanilla's
  target finder), `flyOverhead` (vanilla: the shell hits nothing on the way and lands on its cell).
- **Hit or miss today** (section 2.3): no spread at all. A direct shot flies straight from the barrel tip to the target
  cell (± 0.3 cell, vanilla) and hits the target unless vanilla's free interception stops it on the way (cover, pawns,
  walls more than 5 cells from the muzzle) or the target lies down (50 % miss at 4.5 cells and beyond).
- **Penetration today** (section 2.4): `armorPenetrationSharp`/`Blunt` are ignored; vanilla derives penetration as
  1.5 % of `damageAmountBase` (e.g. 105 mm APFSDS: 2.73, i.e. 273 %; 20x139 mm APDS: 0.63). Damage is the CE number
  unscaled (37 to 858 for bullets, up to 50,000 for the nuclear shell).
- **Explosive shells** explode as vanilla explosions with radius, damage and that derived penetration; **no fragments,
  no secondary damage, no explosive comp** acts. **All 7 airburst shells do nothing** on arrival (radius 0, damage 0,
  airburst switched off by `// PHASE5`). **3 indirect armour-piercing shells do nothing** (overhead flight hits nothing,
  and a bullet with nothing hit deals no damage).
- **Indirect shells** have `speed` 0 in XML; vanilla flight then lands them on the next flight step (TODO 18); no
  charges, no circular error, no arc.
- **The top** is vanilla's: it snaps onto the target each tick it is not bursting and freezes during a burst (TODO 73).
  `NonSnapTurretExtension` is read only by prioritize closest's scoring. Firing arcs admit everything.
- **Shared code** (section 3): accuracy override, FCS sway/spread/recoil multipliers, rotation clamping and the light
  penalty all hook CE verb methods the kernel does not have (`GetSwayVec`, `GetRecoilVec`, `ShiftVecReportFor`,
  `ShiftTarget`), so they are compiled in but attach to nothing. The open-top shield registers into the kernel's
  `BlockerRegistry`, which nothing calls. Airburst, its fragments, damage radius, tracers and sparks all exist and run
  on the kernel's impact hook, but nothing feeds them a real airburst.
- **Promised to phase 5**: TODO 18, 45, 52, 66, 68, 69, 70, 73, 76, 78 explicitly; 20, 29, 43, 48, 51, 60, 71, 84, 89
  touch the same mechanics (section 4). The design asks for an angular-spread model with three conversion constants.
- **Tests** (section 5): the only CE-pinned accuracy number is `firing_accuracy.mjs` on one indirect gun (mean error
  about 0.1 cell, SD about 0.6 cell at 60 cells); the open-top scenario pins the shield's CE behaviour on the Flak 38.
  Several Standalone assertions will have to flip when phase 5 lands (the accuracy inspect line, `sparks` without CE,
  pinned Harmony counts).

---

## How the counts were made

A throwaway Python script (not committed) parsed every `*.xml` under `Common/Defs` and `Standalone/Defs` (files ending
`.bak` or `.disabled` are not loaded by the game and were not read) and every base-game `Data/*/Defs` file (only as
parents). It resolved `ParentName` the way RimWorld's `XmlInheritance` does: a child's element replaces the parent's of
the same name, recursively; a list of `<li>` is appended to the parent's list unless the child says `Inherit="False"`;
the child's `Class` attribute wins; abstract defs are dropped. 662 non-abstract defs resolved, 63 of them stand-ins
from `Standalone/Defs`.

- A **turret** is a resolved `ThingDef` with `building/turretGunDef`: 56. Its **gun** is that def. Its **projectiles**
  are those its gun's `CompProperties_AmmoUser.ammoSet` links (`<Ammo_X>Bullet_X</Ammo_X>`): 81 distinct.
- Counts say "n defs": the number of resolved defs whose resolved XML sets the field, parents included.
- In CE mode the stand-in parents (`BaseTurretGun`, `BaseBulletCE`, `BaseExplosiveBullet`, `BaseFragment`, ...) are
  CE's own defs. The stand-ins reproduce CE's values and `def_parity.mjs` compares the probed ones, so the counts hold for
  CE mode for every value AMC's own XML sets; values that come only from a CE parent are counted from the stand-in.
- `Patches/` was read by hand: `Muzzle Flash.xml` adds `MuzzleFlash.MuzzleFlashProps` extensions to gun defs (58
  operations, only with that mod), `SaveOurShip2.xml` changes `placeWorkers`. `Standalone/Patches/` changes textures,
  recipes, the fabricator's materials and trader stock. **No patch touches a phase-5 field.**

---

## 1. The XML side

### 1.0 The 56 turrets by weapon kind, and what each kind needs

| Kind | Turrets (defName without `Turret_` / `_Base`) | Verb | Range / min range | Projectiles (distinct) |
|---|---|---|---|---|
| A. Autocannons, direct only (12) | 20mmFlak38, 20mmSPzMarder, 25mmSIDAM, 30mmBMP2, 30mmFV510, 30mmKugelblitz, 37mmFlakM42, 40mmDCA40, 40mmM247, U20mmFlak38, U20mmSPzMarder, U40mmDCA40 | `Verb_ShootCE`, burst 4-15 | 50-80 / 2-5 | 15: 7 `BulletCE` (AP/APDS), 8 `ProjectileCE_Explosive` (7 HE with radius and fragments, 1 AP without radius) |
| B. Rotary CIWS (2) | 20mmM61Vulcan, 30mmGAU8Avenger (class `Building_CIWS_CE`) | `Verb_ShootCE` + `VerbCIWSProjectile` + `VerbCIWSSkyfaller` (3 verbs) | 75 / 110, min 3 | 8 `BulletCE` (AP, Sabot, HE, Incendiary; 4 with secondary damage) |
| C. Direct-only guns (14) | 100mmBS3, 100mmT54, 105mmLeo1A5, 106mmM40, 127mmSKC34, 128mmPak44, 150mmKC36, 150mmKC36T, 203mmSKC34, 57mmDeacon, 75mmPak40, 88mmFlak41, 90mmM26, U57mmDeacon | `Verb_ShootCE`, burst 1-2 | 90-250 / 2-15 | 21: 8 `BulletCE`, 12 `ProjectileCE_Explosive`, 1 airburst (203 mm) |
| D. Dual-mode guns, direct variant (13) | 100mmModel1953, 120mmTAK120, 122mmGvozdika, 127mmMark16, 127mmOtobredaC, 127mmTypeC, 150mmSIG33, 152mmMsta, 155mmGCT, 75mmLEIG18, 76mmOtomelaraC, U127mmMark16, U152mmMsta | `Verb_ShootCE`, burst 1-6 | 160-3550 / 5-10 | 17: 11 explosive, 3 airburst (Flak fuse), 3 `BulletCE`; 1 guided |
| E. Dual-mode guns, indirect variant (13) | the same 13 with `_indirect` | `Verb_ShootMortarCE` | 250-30000 / 8-25 | 17, all `flyOverhead`, all `speed` 0, all with `shellingProps`: 11 explosive, 3 airburst (altitude fuse), 3 `BulletCE`; 1 guided |
| F. Indirect-only heavy guns (2) | 406mm2A3_indirect, 600mmKarlGerat_indirect | `Verb_ShootMortarCE` | 25600 / 100; 4500 / 40 | 3 explosive (`BombSuper`; the 406 mm nuclear shell) |

(The 75mmLEIG18 direct turret's range is 3550 in its XML.) No turret is a missile launcher or VLS: the only guided
projectiles are the two `Bullet_76mmOtomelaraC_*Guided` shells (kinds D and E). Counted.

Which phase-5 mechanic each kind needs (n = turret or projectile defs of that kind that set the field; counted):

| Mechanic | A (12) | B (2) | C (14) | D (13) | E (13) | F (2) |
|---|---|---|---|---|---|---|
| Spread, sway, sights (gun stats) | 12 | 2 | 14 | 13 | 13 | 2 |
| Recoil (`recoilAmount` > 0) | 12 | 2 (+`TurretRecoilExtension`) | 13 | 13 | 8 | 2 |
| Aim modes (`CompProperties_FireModes`) | 12 | 2 | 0 | 9 | 0 | 0 |
| Accuracy override comp | 0 | 0 | 13 | 6 | 8 | 0 |
| Light penalty extension | 3 | 2 | 14 | 11 | 0 | 0 |
| Rotation clamping (`TurretClampingExtension`) | 0 | 2 | 14 | 7 | 4 | 1 |
| Night vision stat | 3 | 0 | 1 | 2 | 0 | 0 |
| FCS item (`CompProperties_TurretFCS`) | 3 | 0 | 1 | 2 | 2 | 0 |
| Traverse speed (`NonSnapTurretExtension.speed`, °/tick) | 1.5-2.2 | 2.0 | 0.25-2.0 | 0.3-0.5 | 0.3-0.5 | 0.08-0.1 |
| Mid-burst tracking | 12 | 2 | 12 | 6 | 4 | 0 |
| Firing arc comp | 0 | 0 | 1 | 0 | 0 | 0 |
| Open-top seat (`seatOffset`) | 3 | 1 | 8 | 2 | 2 | 0 |
| Projectiles with `armorPenetrationSharp` | 8 | 8 | 12 | 3 | 3 | 0 |
| Explosions (`explosionRadius` > 0) | 7 | 0 | 10 | 12 | 12 | 3 |
| Explosive comp on the projectile | 0 | 0 | 7 | 3 | 2 | 0 |
| Fragments comp | 7 | 0 | 10 | 11 | 11 | 3 |
| Secondary damage | 1 | 4 | 2 | 0 | 0 | 0 |
| Airburst | 0 | 0 | 1 | 3 | 3 | 0 |
| Guided | 0 | 0 | 0 | 1 | 1 | 0 |
| Casings (`dropsCasings`) / casing extension on gun | 15 / 12 | 8 / 2 | 12 / 10 | 4 / 1 | 4 / 1 | 0 / 0 |
| Indirect fire (mortar verb, charges, circular error, overhead) | - | - | - | - | 13 | 2 |
| Nuclear extension | 0 | 0 | 0 | 0 | 0 | 1 |

### 1.1 Accuracy

| Field / stat | Where | Defs | Values | Examples |
|---|---|---|---|---|
| `ShotSpread` | gun `statBases` | 56 | 0.005-0.25 (direct 0.01-0.25, indirect 0.005-0.02) | `Turret_76mmOtomelaraC_Weapon` 0.04; `Turret_20mmM61Vulcan_Weapon` 0.25; `Turret_120mmTAK120_indirect_Weapon` 0.005 |
| `SwayFactor` | gun `statBases` | 56 | 0.1-0.9 | Flak 38 0.9; 76 mm 0.10; 122 mm indirect 0.5 |
| `SightsEfficiency` | gun `statBases` | 56 | 1-6 | 76 mm 6; Flak 38 1; 105mmLeo1A5 6 |
| `NightVisionEfficiency_Weapon` | gun `statBases` | 6 (the unmanned `U*` guns) | 1 | `Turret_U20mmFlak38_Weapon` |
| `AimingAccuracy`, `ShootingAccuracyTurret` | turret building `statBases` | 8 (the unmanned `U*` turrets) | 0.90-1.10; 1.5-2.8 | `Turret_U20mmFlak38_Base` 0.90 / 2.2; `Turret_U152mmMsta_Base` 1.00 / 2.5 |
| `recoilAmount` | `VerbPropertiesCE` | 56 (> 0 on 50) | 0-2 | 76 mm 0.15; Flak 38 1; 406 mm 2 |
| `recoilPattern` | `VerbPropertiesCE` | 56 | `Mounted` on all | |
| `TurretRecoilExtension` (`actuatorStrength`, `turretHeadWeight`, `controlMode`, `steadyStateVibration`, `initialJoltMultiplier`, `baseSettleShots`, ...) | gun `modExtensions` | 2 | Vulcan 1.8 / 5.0; GAU-8 2.0 / 8.0, both `MachineActuated` | |
| `TurretBarrelExtension.actuatorStrength` / `turretHeadWeight` / `controlMode` (recoil and traverse inputs) | turret `modExtensions` | 16 / 24 / 16 | 1.5-3 / 1.2-8.0 / `MachineActuated` | FV510 2.5 / 2.5 |
| Aim modes: `CompProperties_FireModes` (`aiAimMode`, `noSnapshot`, `aimedBurstShotCount`, `aiUseBurstMode`, `noSingleShot`) | gun `comps` | 23 | `aiAimMode` AimedShot on all 23; `noSnapshot` false on 2 | autocannons, CIWS, 9 kind-D guns |
| `CompProperties_AccuracyOverride` (`swayReduction`, `spreadReduction`, `recoilReduction`) | turret `comps` | 27 | the three equal on each def: 0.1 (14 defs), 0.5 (9), 0.8 (4) | `Turret_100mmBS3_Base` 0.5; `Turret_152mmMsta_Base` 0.8; `Turret_127mmMark16_Base` 0.1 |
| `TurretLightPenaltyExtension` (`pitchDarkGlowThreshold`, `litPenaltyMultiplier`, `darkPenaltyMultiplier`) | gun `modExtensions` | 30 (27 set values, 3 use the defaults: 122mmGvozdika, 152mmMsta, 155mmGCT) | dark 0.25-1, lit 0-0.25 | 76 mm 0.35 / 0; 100mmBS3 1 / 0.15 |
| `TurretClampingExtension` (`maxVerticalDeviation`, `maxRotationDeviation`) | gun `modExtensions` | 28 | 2 / 2 on every one | 76 mm, Vulcan, GAU-8 |
| `ignorePartialLoSBlocker` | `VerbPropertiesCE` | 38 (true 36, false 2) | | |
| FCS items: `FCSPropertiesDefExtension` (`swayMultiplier`, `spreadMultiplier`, `recoilMultiplier`, `aimTimeMultiplier`, `cooldownMultiplier`, `trackingAbility`) | `Common/Defs/ThingDefs_Items/Items_FCS.xml` | 3 items | Basic 0.85/0.85/0.90/0.95/1.00/-; Advanced 0.50/0.50/0.60/0.75/0.90/true; Spacer 0.15/0.15/0.25/0.50/0.75/true | used by the 8 turrets with `CompProperties_TurretFCS` |

### 1.2 Armour penetration and damage

Counted over the 81 linked projectiles:

- `damageDef`: `Bomb` 44, `Bullet` 34, `BombSuper` 3. `damageAmountBase` on all 81: `BulletCE` 37-858
  (`Bullet_20x102mmVulcan_Sabot` 37, `Bullet_128mmPAK44_APHE` 858), explosive 15-50,000 (the nuclear shell), airburst 0.
- `armorPenetrationSharp` and `armorPenetrationBlunt`: on the same 34 defs, every one a `Bullet` damage projectile
  (29 `BulletCE`, 5 `ProjectileCE_Explosive`). Sharp 15-408 (`Bullet_20x102mmVulcan_HE` 15, `Bullet_105mmL7A3_APFSDS`
  408); blunt 45.584-1,043,862.5 (`Bullet_105mmL7A3_HEAT` 45.584, `Bullet_203mmSKC34_APHE` 1,043,862.5). Examples:
  `Bullet_76mmOtomelaraC_SAP` 60 / 53,818.82; `Bullet_105mmL7A3_APFSDS` 408 / 80,235.24.
- The 47 `Bomb`/`BombSuper` projectiles set no penetration (CE derives an explosion's from the def; see 3.4).
- Fragment projectiles: stand-ins `Fragment_Large` (34 damage, 4.5 / 122.5, speed 60) and `Fragment_Small` (12, 2 /
  14.4, speed 40, `shieldDamageMultiplier` 0.25); AMC's `Airburst_Fragment` (40, 10.5 / 40.5, speed 160,
  `Airburst_Fragment_DamageDef`) and `Airburst_Fragment_Large` (85, 20.5 / 80.5, `Fragment`). Values in
  `Standalone/Defs/StandIns/Fragments.xml` and `Common/Defs/Ammo/Projectiles_Fragments.xml`.
- Stand-in damage defs (`Standalone/Defs/StandIns/Damages.xml`): `Fragment` (parent `Bullet`), `Bomb_Secondary`
  (armour category Blunt, `defaultDamage` 156, `defaultArmorPenetration` 62: a CE-scale number), `Flame_Secondary`.
  In CE mode CE also makes vanilla `Bomb` Blunt; without CE `Bomb` stays Sharp (TODO 43).
- Turret side: `CompProperties_TurretAmmoCookOff` on 43 turrets compares a hit's penetration with
  `minPenForCookOff` 10-30 and `highPenForCookOff` 35-90, written in CE millimetres ($S/CompProperties_TurretAmmoCookOff.cs:87-94).
  Open-top `shieldArmor` (section 1.9) is in the same unit.

### 1.3 Explosions (projectiles and explosive comps)

- `explosionRadius` set on 63 linked projectiles, > 0 on 44 (0.5-50): 42 `ProjectileCE_Explosive` (28 direct, 14
  overhead) and the 2 `BulletCE` 76 mm SAP shells (0.5). Examples: `Bullet_76mmOtomelaraC_HE` 2.5; `Bullet_155mmGCT_indirect_HE`
  5.5; `Bullet_406mm2A3_indirect_Nuclear` 50.
- `ProjectileCE_Explosive` with radius 0 or unset: 3 (`Bullet_150mmKC36_APHE`, `Bullet_203mmSKC34_APHE`,
  `Bullet_20x138mm_AP`), all three with secondary damage.
- `explosionDamageFalloff` true on all 81 (inherited from `BaseBulletCE`); `applyDamageToExplosionCellsNeighbors` true on
  54; `explosionChanceToStartFire` 1 and `postExplosionSpawnThingDef` `Filth_Ash` on the nuclear shell only.
- `CompProperties_ExplosiveCE` on 12 projectiles, all `Bomb`, radius 1, damage 209-1287: 10 `BulletCE` APHE/SAP
  (`Bullet_100mmBS3_APHE` 956, `Bullet_128mmPAK44_APHE` 1287, `Bullet_76mmOtomelaraC_SAP` 652, ...) and 2
  `ProjectileCE_Explosive` HEAT (`Bullet_105mmL7A3_HEAT` 855, `Bullet_106mmM40_HEAT` 209; these two and the SAP have
  both a radius of their own and the comp: TODO 35's layout).
- Ammo items (64; 8 stand-ins): `detonateProjectile` on 41, `cookOffProjectile` on 23 (no item has both; the 23 are the
  small-calibre and stand-in cartridges), `cookOffSpeed` 0.2 on all (from `AmmoBase`), `cookOffFlashScale`,
  `cookOffSound`, `cookOffTailSound`. Vanilla `CompProperties_Explosive` on one item, `Ammo_406mm2A3_Nuclear`. Example:
  `Ammo_76mmOtomelaraC_HE` detonates as `Bullet_76mmOtomelaraC_HE`; `Ammo_30x173mmNATO_HE` cooks off as `Bullet_30x173mmNATO_HE`.

### 1.4 Fragments

- `CompProperties_Fragments` on 42 linked projectiles (47 AMC defs in all). `Fragment_Large` 0-40, `Fragment_Small` 1-80,
  total 2-120 per shell. `fragAngleRange`: `-90~-10` on 19, `0~10` on 12, CE's default (0.5~5 in the stand-in class,
  $K/Data/CompProperties.cs:38) on 11. Examples: `Bullet_100mmBS3_HE` 30 large + 2 small at -90~-10;
  `Bullet_76mmOtomelaraC_HE` 12 + 1 at 0~10; `Bullet_76mmOtomelaraC_Guided` 5 small.
- No `BulletCE` carries fragments. Every fragment carrier is an explosive shell with a radius.

### 1.5 Secondary damage

`secondaryDamage` on 7 linked projectiles: `Bullet_150mmKC36_APHE` (Bomb_Secondary 1574), `Bullet_203mmSKC34_APHE`
(Bomb_Secondary 2555), `Bullet_20x138mm_AP` (Flame_Secondary 26), `Bullet_20x102mmVulcan_Incendiary` (Flame_Secondary
22), `Bullet_20x102mmVulcan_HE` (Bomb_Secondary 31), and the stand-ins `Bullet_30x173mmNATO_Incendiary` (Flame_Secondary
50) and `Bullet_30x173mmNATO_HE` (Bomb_Secondary 69).

### 1.6 Airburst (and the effects carried by its fragments)

- 7 linked airburst shells (thing class `AbsolutelyMoreCannons.ProjectileCE_Airburst`, plus 1 unlinked,
  `Bullet_203mmSKC34_indirect_Airburst`), each with `CompProperties_AirburstFragments` and `AirburstExtension`, all with
  `damageAmountBase` 0 and `explosionRadius` 0:
  - Flak (proximity) fuse, direct: `Bullet_76mmOtomelaraC_Airburst` (arming 1 tick, proximity 5, 20 `Airburst_Fragment`
    + 20 `Fragment_Small`), `Bullet_122mm2A12_AB` (12, 5, 30 + 30), `Bullet_152mm2A65_AB` (12, 5, 40 + 40),
    `Bullet_203mmSKC34_Airburst` (12, 6, 40 `Airburst_Fragment_Large` + 40). These 4 also set `aimHeightOffset` 1.4.
  - Altitude fuse, indirect: `Bullet_76mmOtomelaraC_indirect_Airburst` (arming 60, burst altitude 15, 35 + 20),
    `Bullet_122mm2A12_indirect_AB` (60, 15, 45 + 30), `Bullet_152mm2A65_indirect_AB` (60, 15, 60 + 40).
  - Cone fields: `fragAngleRange` (-20~-1 direct; -25~25 or -18~18 indirect), `fragXZAngleRange` (-25~25 to -35~35),
    `useEllipticalCone` (6), `usePolarDiskSampling` (3); effects `airburstSound`, `airburstFlashEffect`,
    `airburstFlashScale`, `airburstSmokeScale`. Six fragment entries set `explosionRadius` 1 (see section 3.4 on why
    it has no effect in either mode, by reading).
- `damageRadius` (AMC's `ProjectilePropertiesCE`): 2 defs, `Airburst_Fragment` 2 and `Airburst_Fragment_Large` 4.
- `CompProperties_ProjectileTracer` on exactly those two fragments; `CompProperties_ScatteredSparks` on
  `Airburst_Fragment` only (TODO 68).

### 1.7 Guided and VLS missiles

Two projectiles, both `ProjectileCE_Explosive` with AMC's `ProjectilePropertiesCE` (the only 2 linked projectiles that
use that class; the other 2 users are the airburst fragments): `Bullet_76mmOtomelaraC_Guided` (speed 168,
`guidanceDelay` 1 s) and `Bullet_76mmOtomelaraC_indirect_Guided` (speed 0, overhead, `guidanceDelay` 4 s); both
`homingAcceleration` 0.15, `retargetRadius` 20, `guidanceOnDescending` true, `gravityFactor` 5,
`trajectoryWorker` `AbsolutelyMoreCannons.VLSTrajectoryWorker`, Bomb 100, radius 0.5, 5 small fragments.
`vlsLaunchAngle` and `guidanceDelayTicks` are set by no def. No turret is a VLS.

### 1.8 Traverse, rotation speed, fire arc

- `NonSnapTurretExtension` on all 56 turret buildings: `speed` 0.08-2.2 °/tick (Karl-Gerät 0.08, 406 mm 0.1, Marder
  2.2), `preferedAngleRange` 15-30, `angleWeightMultiplier` on 42, `minAngleWeight` 0.1.
- Inertia inputs: `TurretBarrelExtension.actuatorStrength` (16), `turretHeadWeight` (24); `TurretRecoilExtension` (2).
- `TurretTrackingExtension.enableMidBurstTracking` true on 36 turret buildings.
- `CompProperties_FireArc` on 1 turret, `Turret_100mmBS3_Base`: `spanRange` 30-180, `maxSpanDeviation` 90,
  `lineLength`. (With CE an arc acts only with CE's "arc of fire" setting on, off by default; `targeting_scenario.mjs
  fire-arc-default`, TODO 89.)
- `TurretClampingExtension` (section 1.1) limits the shot's deviation from the barrel, 2° each way; it is not a firing
  arc in AMC's code ($S/HarmonyPatches_RotationClamping.cs:65 onward).
- `MultiBarrelExtension` (`offsets`) on 1 gun, `Turret_30mmFV510_Weapon`.

### 1.9 Open-top gun shield

`CompProperties_EnclosedTurret` on 35 turret buildings. Of them, `seatOffset` (open-top seat) on 16 (14 files):
100mmBS3, 106mmM40, 127mmSKC34, 128mmPak44, 150mmKC36, 150mmSIG33 (both variants), 20mmFlak38, 20mmM61Vulcan,
37mmFlakM42, 40mmDCA40, 57mmDeacon, 75mmLEIG18 (both), 75mmPak40, 88mmFlak41. `shieldArc` > 0 on 15 (70-360; the 106 mm
recoilless has 0), `shieldHeight` 0.75-2 on 16, `shieldArmor` 0-30 on 18 (the 127mmTypeC pair sets 30 without a seat).
Examples: `Turret_20mmFlak38_Base` arc 100, height 0.85, armour 10; `Turret_88mmFlak41_Base` 110, 2, 20;
`Turret_20mmM61Vulcan_Base` 360, 1.75, 10. Other protection fields (`bulletProtection`, `explosiveProtection`, ...)
belong to the closed-turret feature (phase 4, works in both modes).

### 1.10 Casings

- `dropsCasings` true on 43 linked projectiles; `casingMoteDefname` / `casingFilthDefname`: `Fleck_BigShell` /
  `Filth_CannonAmmoCasings` (22), `Fleck_RifleAmmoCasings_HighCal` / `Filth_RifleAmmoCasings_HighCal` (21). All four
  defs exist as stand-ins (`Standalone/Defs/StandIns/Effects.xml`).
- `GunDrawExtension` on 26 guns: `CasingOffset`, `CasingAngleOffset`; the advanced set (`AdvancedCasingVariables`,
  `CasingAngleOffsetRange`, `CasingSpeedOverrideRange`, `CasingLifeTimeOverrideRange`, `CasingOffsetRandomRange`,
  `CasingRotationRandomRange`) on 2 (the 76 mm pair). Example: 76 mm, offset (0, 1.2), angle -90, speed 1.2-1.8.

### 1.11 Indirect fire

- 15 turrets with `Verb_ShootMortarCE` (kinds E and F). On all 15: `circularError` (0.5 on 3: both Msta, the GCT;
  0.6 on the 122mmGvozdika; 1 on 11), `indirectFirePenalty` (0.075 on the same 3, 0.09 on the Gvozdika, 0.125 on 11), `requireLineOfSight` false,
  `stopBurstWithoutLos` false, `forceNormalTimeSpeed` false. Minimum range 8-100 (25 on most), range 250-30,000.
- `CompProperties_Charges` on the 15 guns: 5 speeds on 10 (`50, 75, 100, 125, 150`), 4 on 4 (SIG 33 and LEIG 18
  `30, 60, 90, 120`; 406 mm `70, 90, 120, 160`; Karl-Gerät `30, 40, 50, 60`), 7 on the 76 mm (`30` to `90`).
- `TurretChargeBoostExtension` (`chargeOffset` 1) on 1 gun, `Turret_76mmOtomelaraC_indirect_Weapon` (design: "Charge
  boost (steep arcs): Off").
- Their 20 projectiles: `flyOverhead` true, `speed` 0, `gravityFactor` 5 (19) or 4 (1), `shellingProps` (`range` 6 /
  18 / 24 tiles, `tilesPerTick` 0.10 / 0.15, `damage` on 17: phase 6), `soundAmbient`, `soundHitThickRoof`.
- `isMortarAmmo` on all 56 AMC ammo items and `isMortarAmmoSet` on 45 sets (both CE fields, parsed).

### 1.12 Parsed fields with no stated phase-5 role

`suppressionFactor` 3 and `dangerFactor` 2 (58 projectiles, from `BaseExplosiveBullet`; suppression is "Off" in the
design), `screenShakeFactor` (62), `ballisticCoefficient`, `mass`, `diameter`, `tickToTruePos` (fragments),
`castShadow`, `TurretSuppressionImmunityExtension` (37), `ammoConsumedPerShotCount` (acts already).

---

## 2. The kernel today

### 2.1 Each field: who parses it, and what it does

| Field | Parsed by | Status today |
|---|---|---|
| `ShotSpread`, `SwayFactor`, `SightsEfficiency`, `NightVisionEfficiency_Weapon`, `AimingAccuracy` | StatDefs `Standalone/Defs/StandIns/Stats.xml` | Inert: no kernel or shared code reads them (grep of `Shared/` and `Standalone/`; only `$B/BallisticsTelemetryOverlay.cs`, CE build). |
| `ShootingAccuracyTurret` | vanilla stat | Inert: vanilla reads it in `Verb_LaunchProjectile`'s shot report, which the kernel's `TryCastShot` override never calls. |
| `recoilAmount`, `recoilPattern`, `ignorePartialLoSBlocker`, `circularError`, `indirectFirePenalty` | `VerbPropertiesCE` ($K/Data/VerbProperties.cs:6-18) | Inert. |
| `ammoConsumedPerShotCount` | same | Acts (`Verb_LaunchProjectileCE.AmmoPerShot`, $K/Verbs/Verb_LaunchProjectileCE.cs:72). |
| `requireLineOfSight`, `stopBurstWithoutLos`, `range`, `minRange`, `warmupTime`, burst fields | vanilla `VerbProperties` | Act through vanilla code; `stopBurstWithoutLos` also in the kernel's line check ($K/Verbs/Verb_LaunchProjectileCE.cs:249). |
| `CompProperties_FireModes` | $K/Data/CompProperties.cs:48-61, comp $K/Comps/CompFireModes.cs | Fire mode acts on burst size; aim mode acts on aiming time only ($K/Modes/AimDelay.cs, used at $K/Verbs/Verb_LaunchProjectileCE.cs:166-189). No effect on spread. |
| `CompProperties_Charges.chargeSpeeds` | $K/Data/CompProperties.cs:64-72, comp $K/Comps/CompCharges.cs (props only) | Inert ("no charge is chosen yet"). |
| `CompProperties_FireArc` | $K/Data/CompProperties.cs:90-100, comp $K/Comps/CompFireArc.cs:11-14 | Stub: `WithinFireArc` returns true. |
| `NonSnapTurretExtension` | $K/Data/DefExtensions.cs:8-15 | Read by prioritize closest's scoring only ($S/CompTurretPrioritizeClosest.cs:221-227, 416-438) and by `TurretRecoilResolver` (auto-detect of control mode, $S/TurretRecoilResolver.cs:73). No rotation speed. |
| `GunDrawExtension` (casing fields) | $K/Data/DefExtensions.cs:18-30 | Inert. |
| `MultiBarrelExtension` | $K/Data/DefExtensions.cs:33-36 | Inert (the shared barrel offset uses `TurretBarrelExtension.barrelSpacing`). |
| `ProjectilePropertiesCE.armorPenetrationSharp` / `Blunt` | $K/Data/ProjectileProperties.cs:14-15 | Inert for the kernel's own shots (penetration is vanilla's, 2.4). Read only by the shared fragment code for overrides ($S/CompAirburstFragments.cs:22-23, 72-86), which nothing reaches. |
| `secondaryDamage` | $K/Data/ProjectileProperties.cs:16, 45-49 | Inert. |
| `shellingProps` | :19, 52-58 | Inert (phase 6). |
| `gravityFactor`, `aimHeightOffset`, `castShadow`, `suppressionFactor`, `dangerFactor`, `ballisticCoefficient`, `mass`, `diameter`, `tickToTruePos`, `shieldDamageMultiplier` | :21-30, 41 | Inert. |
| `trajectoryWorker` | :33 (a `Type`), resolves to the stub `AbsolutelyMoreCannons.VLSTrajectoryWorker` ($K/Stubs/VLSTrajectoryWorker.cs) | Inert. |
| `dropsCasings`, `casingMoteDefname`, `casingFilthDefname` | :35-38 | Inert. |
| AMC's `ProjectilePropertiesCE` (`damageRadius`, `guidanceDelay`, `guidanceDelayTicks`, `guidanceOnDescending`, `retargetRadius`, `homingAcceleration`, `vlsLaunchAngle`) | $S/ProjectilePropertiesCE.cs:14-28 | `damageRadius` acts in the shared impact prefix (3.5); the guidance fields are read only by `$B/TrajectoryWorkers.cs` (CE build). |
| vanilla `speed`, `damageDef`, `damageAmountBase`, `explosionRadius`, `flyOverhead`, `soundExplode`, `explosionDamageFalloff`, `applyDamageToExplosionCellsNeighbors`, `postExplosion*`, `explosionChanceToStartFire`, `soundAmbient`, `soundImpactAnticipate`, `soundHitThickRoof`, `alwaysFreeIntercept` | vanilla `ProjectileProperties` | Act through vanilla flight and the kernel's explosion (2.2). `speed` 0 gives a one-step flight (2.6). |
| `CompProperties_Fragments` | $K/Data/CompProperties.cs:35-45, comp $K/Comps/CompFragments.cs:12-14 | Stub: `Throw` does nothing; the kernel's impact never calls it (only `ProjectileCE_Airburst`'s fallback would, $S/ProjectileCE_Airburst.cs:172-176). |
| `CompProperties_ExplosiveCE` (12 projectiles) | $K/Data/CompProperties.cs:75-87, comp $K/Comps/CompExplosiveCE.cs | Inert (props only). |
| `CompProperties_CIWSImpactHandler` (81 projectiles, via `BaseBulletCE`) | $K/Comps/CompCIWSImpactHandler.cs | Inert (phase 7). |
| `AmmoDef.detonateProjectile`, `cookOffProjectile`, `cookOffSound`, `cookOffTailSound`, `cookOffSpeed`, `cookOffFlashScale` | $K/Data/AmmoDefs.cs:15-22 | Inert (TODO 70). |
| Vanilla `CompProperties_Explosive` on `Ammo_406mm2A3_Nuclear` | vanilla | Acts as vanilla's (inferred from vanilla behaviour; not run). |
| `AirburstExtension`, `CompProperties_AirburstFragments` | $S/AirburstExtension.cs, $S/CompAirburstFragments.cs | Parsed; switched off by `// PHASE5` (3.4). |
| `TurretClampingExtension`, `TurretLightPenaltyExtension`, `CompProperties_AccuracyOverride`, `FCSPropertiesDefExtension` sway/spread/recoil, `TurretRecoilExtension`, `TurretTrackingExtension`, `TurretChargeBoostExtension` | Shared data classes | Compiled in, no effect without CE (3.1-3.3, 3.9). |
| `CompProperties_EnclosedTurret` shield fields | $S | No shield effect without CE (3.6). |
| `CompProperties_VerbDisabler`, CIWS verb props | $K/Comps/CompVerbDisabler.cs, $K/Data/VerbProperties.cs:21-36 | Inert (phase 7). |

### 2.2 A Standalone shot from trigger to impact

The kernel turret is vanilla `Building_TurretGun`, its verb vanilla `Verb_LaunchProjectile`, its projectile vanilla
`Projectile` (all read).

1. **Target.** Vanilla `Building_TurretGun.Tick` calls `TryStartShootSomething` every 15 ticks once the cooldown is over
   (TODO 74). That asks the kernel's `Building_TurretGunCE.TryFindNewTarget` ($K/Things/Building_TurretGunCE.cs:143-160):
   prioritize closest, else `TurretTargeting.Find` ($K/Targeting/TurretTargeting.cs:61-88), which calls vanilla
   `AttackTargetFinder.BestShootTargetFromCurrentPosition` with the verb's `minRange` and `EffectiveRange`, line of sight
   unless the projectile flies overhead, and `IsValid` (vanilla's turret rules plus `CompFireArc.WithinFireArc`, which
   admits everything).
2. **Warm-up and aim.** Vanilla counts `burstWarmupTicksLeft` (the building warm-up, set to the gun's `warmupTime` by
   $K/Setup/WarmupSetup.cs). At its end `Verb_LaunchProjectileCE.WarmupComplete` ($K/Verbs/Verb_LaunchProjectileCE.cs:145-158)
   adds Aimed Shot's aiming time once (`TryBeginAiming`, :166-189, `AimDelay.Ticks`/`Repeated`), then starts the burst.
   The shared FCS postfix scales the warm-up by `aimTimeMultiplier` when it starts ($S/HarmonyPatches_AccuracyControl.cs:177 onward).
3. **Each shot.** Vanilla `Verb.TryCastNextBurstShot` calls the kernel's `TryCastShot` (:230-302): feature steps
   (`ShotHooks.BeforeShot`), the target on this map, the projectile of the loaded ammo (:80-100), the line check from the
   turret's cell when `stopBurstWithoutLos` (:249; vanilla `Verb.TryFindShootLineFromTo`, which includes vanilla's
   range and minimum-range test `Verb.OutOfRange`), one magazine round (`AmmoPerShot`), launcher = gunner if manned
   (then equipment = the turret building) else the turret (equipment = the gun). Origin = `caster.DrawPos` plus the
   barrel tip from the shared `IncrementBarrelCount` postfix (:270-273). `GenSpawn.Spawn` at the turret's cell, then
   vanilla `Projectile.Launch(launcher, origin, currentTarget, currentTarget, ProjectileHitFlags.All, ...)` (:274-275).
   No spread, sway, recoil, light or clamping is applied. A tip off the map is destroyed at once (:276-282); otherwise
   the shared `Postfix_ProjectileCE_Launch_V2` is called directly (:283-288; high-RPM sub-tick push, TODO 48, 50).
4. **Launch.** Vanilla `Projectile.Launch`: `destination` = target cell centre + a random horizontal vector of up to
   0.3 cell; `ticksToImpact` = distance / (`speed` / 100), at least 1. The kernel's override
   ($K/Things/ProjectileCE.cs:126-136) records `velocity` (flat, cells/tick), `shotAngle` 0 and `shotRotation`.
5. **Flight.** Vanilla `Projectile.TickInterval` (forwarded by $K/Things/ProjectileKernelBase.cs:33-36 and
   $K/Things/ProjectileCE.cs:182-190): straight interpolation origin → destination; every tick on screen, in steps of
   15 ticks off screen and headless (`Projectile.UpdateRateTicks`). Between positions, vanilla
   `CheckForFreeInterceptBetween`: shield interceptors (`CompProjectileInterceptor`), then per cell
   `CheckForFreeIntercept`: nothing within 5 cells of the origin (`VerbUtility.InterceptChanceFactorFromDistance`: 0 up
   to 5 cells, linear to 1 at 12 cells); a full-fill thing (wall, closed door) is hit always; a pawn with chance
   0.4 × body size (× 0.1 if not standing; friendly-fire factor for non-hostiles); a thing with fill > 0.2 with fill ×
   0.15 (fill × 1 next to the destination). Leaving the map destroys the projectile.
6. **Arrival.** When `ticksToImpact` reaches 0, vanilla `ImpactSomething`: for `flyOverhead`, a thick roof destroys the
   shell (no impact), a thin roof collapses; then the target thing if `CanHit` (hit; a target pawn lying down at 4.5+
   cells from the origin is missed half the time), else a random thing in the cell by chance (pawn 0.5 × body size,
   building 1.5 × fill), else `Impact(null)`.
7. **Impact.** Vanilla `Impact(Thing, bool)` → `ProjectileKernelBase.Impact` (:39-43) → the kernel's one-argument
   `ProjectileCE.Impact` overridden by the def's class:
   - `BulletCE.Impact` ($K/Things/BulletCE.cs:8-12): `DamageHitThing` ($K/Things/ProjectileCE.cs:196-206) applies
     `DamageInfo` (:110-119: def's damage def, `DamageAmount`, `PenetrationAmount`, heading) to the thing hit; nothing if
     nothing was hit.
   - `ProjectileCE_Explosive.Impact` ($K/Things/ProjectileCE_Explosive.cs:19-31): radius > 0 → `Explode` (:34-61), a
     vanilla `GenExplosion.DoExplosion` (through $K/Util/GenExplosionCE.cs:13-45, which ignores `height`) at the
     projectile's cell with the def's radius, damage def, `DamageAmount`, `PenetrationAmount`, sounds, spawn things,
     neighbours flag, fire chance and falloff; radius 0 → `DamageHitThing`.
   - Then the base `ProjectileCE.Impact` (:172-175), where the shared Harmony prefixes run (damage radius, decals,
     sparks, shrapnel smoke, nuclear; 3.4-3.8), and vanilla's impact (clamour, landed effecter, destroy).

### 2.3 What decides hit or miss today

Only vanilla's flight rules in 2.2 steps 5-6. The aim point is the target cell's centre ± 0.3 cell, the line is
straight from the barrel tip, and there is no angular error of any kind. With `ProjectileHitFlags.All` a direct shot can
hit any pawn or object on its way (beyond 5 cells from the tip) and the intended target always when it arrives standing.
Consequences recorded elsewhere: cover within 5 cells of the tip never stops the turret's own shots (TODO 78); a wall
in the tip's cell does not either (TODO 52); with a gunner the launcher is the pawn, so a manned turret of 8x8 or more
could hit itself (phase 2 Outcome, inferred).

### 2.4 What damage and penetration reach the target today

- **Damage**: `ProjectileCE.DamageAmount` ($K/Things/ProjectileCE.cs:94-98) = vanilla
  `ProjectileProperties.GetDamageAmount(equipment)` = `damageAmountBase` × the equipment's `RangedWeapon_DamageMultiplier`
  (1 unless something sets it). CE's numbers arrive unscaled: e.g. 435 for the 76 mm SAP, 182 for the 105 mm APFSDS,
  42 for the 20x139 mm APDS.
- **Penetration**: `PenetrationAmount` = vanilla `ArmorPenetration` = `ProjectileProperties.GetArmorPenetration`: AMC's
  defs set `damageAmountBase` and not vanilla's `armorPenetrationBase` (-1), so it is `damageAmountBase` × 0.015
  (× `RangedWeapon_ArmorPenetrationMultiplier`). Worked: 105 mm APFSDS 2.73; 152 mm HE 5.79; 76 mm HE 1.98; 30x173 mm AP
  1.20; 20x139 mm APDS 0.63. Vanilla `ArmorUtility.ApplyArmor` blocks or halves only when armour rating > penetration
  (apparel ratings are at most 2.0, `ArmorUtility.MaxArmorRating`), so almost every AMC round ignores armour today.
- Shared explosion callers pass CE-scale penetration unconverted into `GenExplosionCE.DoExplosion` (cook-off
  `scaledDamage × 0.15`, $S/CompTurretAmmoCookOff.cs:190, 209-216; damage radius `GetExplosionArmorPenetration`,
  $K/Util/AmmoUtility.cs:12-15, vanilla's derived value; fragments' own explosion, $S/CompAirburstFragments.cs:108-116).

### 2.5 What each projectile class does on impact today (the 81 linked projectiles; counted)

| Group | n | Today |
|---|---|---|
| `BulletCE`, direct | 26 | Damage to the thing hit. Explosive comp (10 APHE/SAP), the SAP's radius 0.5, secondary damage (4 Vulcan/GAU-8 rounds): ignored. |
| `BulletCE`, overhead (`Bullet_120mmTAK120_indirect_APHE`, `Bullet_127mmMark16_indirect_APHE`, `Bullet_76mmOtomelaraC_indirect_SAP`) | 3 | Nothing: overhead `HitFlags` are `None` (vanilla `Projectile.HitFlags`), so `ImpactSomething` ends in `Impact(null)` and `DamageHitThing(null)` deals nothing (read; not run). |
| `ProjectileCE_Explosive`, radius > 0, direct | 28 | Vanilla explosion at the impact cell. Fragments, the HEAT shells' explosive comp: ignored. |
| `ProjectileCE_Explosive`, radius > 0, overhead | 14 | Vanilla explosion at the target cell after a one-step flight (2.6); nothing on a thick roof. |
| `ProjectileCE_Explosive`, radius 0 (`Bullet_150mmKC36_APHE`, `Bullet_203mmSKC34_APHE`, `Bullet_20x138mm_AP`) | 3 | Damage to the thing hit; secondary damage ignored. |
| `ProjectileCE_Airburst`, direct | 4 | The `PHASE5` switch skips the fuse ($S/ProjectileCE_Airburst.cs:37-41); impact as `ProjectileCE_Explosive` with radius 0 → `DamageHitThing` with 0 damage. No effect on the target (read; not run). |
| `ProjectileCE_Airburst`, overhead | 3 | Lands on the cell, hits nothing, no effect (read; not run). |

The phase 2 Outcome's sentence "an airburst shell is a plain explosive shell" in Standalone mode is therefore not quite
what the code does: with radius 0 and damage 0 it is a dud. The nuclear shell is an explosive with radius 50; its
extra effects come from the shared nuclear hook (works without CE, `feature_scenario.mjs nuclear`).

### 2.6 How indirect shells fly today

`Verb_ShootMortarCE` is an empty subclass of `Verb_ShootCE` ($K/Verbs/Verb_ShootMortarCE.cs:7-9), so an indirect shot
is the direct shot of 2.2 with an overhead projectile. With `speed` 0, `StartingTicksToImpact` divides by zero and the
integer conversion is clamped to 1, so the shell arrives on the next flight step at the target cell (± 0.3); TODO 18
measured "launch event position = target cell, impact after one flight step". It ignores walls and pawns (overhead
`HitFlags` `None`; it is not drawn with an arc, `arcHeightFactor` unset), a thick roof over the target destroys it, a
thin roof collapses. No charge is chosen, `circularError` and `indirectFirePenalty` do nothing, `minRange` acts only
through target choice and the line check (`stopBurstWithoutLos` is false on all 15 indirect verbs, so the line check
is skipped; inferred that vanilla's `OutOfRange` is then not asked at the shot). The kernel verb's `ShotSpeed` is the
projectile's speed, 0 (TODO 76).

### 2.7 How the top rotates today

The top is vanilla's `TurretTop`. `Building_TurretGun.Tick` runs `top.TurretTopTick()` only when the verb is not
bursting; `TurretTopTick` sets `CurRotation` straight to the bearing of the current target's cell (a snap), and turns
idly at 0.26°/tick without a target. During a burst the top does not move, while each shot goes to the verb's current
target (TODO 73). The kernel's `NonSnapTurretRot` is a property over `top.CurRotation` and `DeltaAngle` is the signed
turn left ($K/Things/Building_TurretGunCE.cs:64-90); nothing limits the turn rate or holds the warm-up until aligned.
Shots leave from the barrel tip computed from the top's rotation (`IncrementBarrelCount` postfix).

---

## 3. Shared code that touches these mechanics

All `Shared/` files are compiled into both payloads (`AbsolutelyMoreCannons.csproj`: `Shared/**` + `BackendCE/**` or
`Shared/**` + `Standalone/**`). `Backend.IsCE` is a compile-time constant ($S/Backend.cs). Phase 4's rule kept the CE
payload byte-identical except for owner-approved changes, pinned by `DevTools/dualmode/baseline/ce_payload.sha256`.

### 3.1 Accuracy override comp and the accuracy settings

- **What it is.** `Comp_AccuracyOverride` ($S/CompProperties_AccuracyOverride.cs:35-121) combines each per-turret
  reduction with the global slider: effective % = global + per-turret × (1 − global/100) (:43-81). Settings
  `swayReductionPercent`, `recoilReductionPercent`, `spreadReductionPercent`, `showAccuracyOverrideInspect`
  ($S/AMCSettings.cs:41-44, saved :117-120).
- **With CE.** `HarmonyPatches_AccuracyControl` (static constructor, $S/HarmonyPatches_AccuracyControl.cs:17-33) looks up
  the backend verb by name and patches `GetSwayVec` (prefix+postfix: scales the sway's change by 1 − reduction, :290-312),
  `GetRecoilVec` (same, :315-338), `ShiftVecReportFor` (postfix: scales the report's `spreadDegrees` and `swayDegrees`
  fields by reflection, :225-268). The reduction for a verb is 100 − (100 − base) × FCS multiplier (:342-438), where
  base is the comp's value or the global slider, and the FCS item's `swayMultiplier`/`recoilMultiplier`/`spreadMultiplier`
  apply. It also patches `Building_TurretGun.Tick` and the backend turret's `Tick` (FCS warm-up scaling) and the verb's
  `TryCastShot` (log only).
- **Without CE.** The kernel verb has none of `GetSwayVec`, `GetRecoilVec`, `ShiftVecReportFor`, so those three find no
  method and patch nothing; only the two `Tick` postfixes and the `TryCastShot` postfix apply (pinned
  `harmonyAccuracy.count` 3 in `DevTools/dualmode/phase4.matrix.json`, `standalone-load`). The sliders, "Show Accuracy
  Override Info" and the comp's inspect line are hidden by `Backend.IsCE` ($S/AMCSettings.cs:229-283;
  $S/CompProperties_AccuracyOverride.cs:87-90; TODO 45, owner 2026-12-06: hidden until phase 5).
- **Hook a kernel could offer.** Because the lookups are by name on the backend verb type, a kernel verb method with the
  same name and parameters would be patched automatically (and the pinned count would change). `ShiftVecReportFor` must
  return an object with `spreadDegrees`/`swayDegrees` fields for the postfix to act (read).

### 3.2 Light penalty, recoil model, rotation clamping (accuracy inputs)

- **Light penalty**: only `$B/HarmonyPatches_LightPenalty.cs:12-58` (CE build): multiplies CE's report's `lightingShift`
  by `litPenaltyMultiplier` or `darkPenaltyMultiplier` by the combat glow between turret and target
  (`pitchDarkGlowThreshold`). Without CE: not compiled; the extension class is shared and inert.
- **Mounted recoil**: `$B/HarmonyPatches_TurretRecoil.cs` (CE build): replaces CE's `GetRecoilVec` for mounted turrets
  with a single-pulse jolt and damped vibration driven by `recoilAmount`, `actuatorStrength`, control mode and head
  weight (:42-63, 136 onward), and caps CE's per-shot accuracy factor on long bursts (:247). The resolvers it uses moved
  to `$S/TurretRecoilResolver.cs` (shared, used by traverse). Without CE: not compiled.
- **Rotation clamping**: `Postfix_Verb_LaunchProjectileCE_ShiftTarget_ClampRotation` ($S/HarmonyPatches_RotationClamping.cs:65
  onward), applied by name to every `ShiftTarget` overload of the backend verb ($S/HarmonyPatches.cs:946-1018). It
  clamps the verb's `shotRotation` (and the elevation) to within `maxRotationDeviation`/`maxVerticalDeviation` of the
  barrel's rotation, keeping CE's spread on top; it reads the verb's fields `shotRotation`, `lastShotRotation`,
  `rotationDegrees` by reflection. Without CE: the kernel verb has no `ShiftTarget`, so nothing is patched (a warning
  is logged only with the startup-log setting on, :1016-1019).

### 3.3 Inertial traverse, mid-burst tracking, delayed rotation

- `$S/TurretTrackingUtility.cs` (shared) holds the inertial model: angular acceleration 0.15 °/tick² × actuatorStrength
  / headWeight, at least 0.002 (`BaseTraverseAccelPerTickSq` :25, `GetAngularAcceleration` :94-101), top speed
  `NonSnapTurretExtension.speed`, braking speed √(2·a·d) (`StepInertialTraversePreTick`, :114-227); `EnforceAuthoritativeRotationPostTick` (:229-258)
  writes the rotation back and holds the warm-up at 2 ticks until the head is within tolerance of the target;
  `CanTrackMidBurst` (:70-89) is true with `enableMidBurstTracking` or an FCS with `trackingAbility`.
- **With CE** its only callers are `$B/HarmonyPatches_TargetTracking.cs`: a prefix/postfix on CE's turret `Tick`
  (:148-180), a fix for CE's CIWS turret snapping its top (:186 onward), a postfix on CE's `LockRotationAndAngle` getter
  that unlocks aim mid-burst (:15-29) and a `ShiftTarget` prefix/postfix that refreshes the range estimate and recomputes
  pitch from the muzzle (:43-140).
- **Without CE** none of those callers exist; `TurretTrackingUtility` is compiled in but only `SyncTurretRotationFields`
  and `GetAuthoritativeBarrelRotation` are used (by mode swap's delayed rotation and rotation clamping). `CompDelayedRotation`
  ($S/CompDelayedRotation.cs; added by $S/CompTurretModeSwap.cs:323-335) works in both modes (sets the top's rotation two
  ticks after a swap; `feature_scenario.mjs swap-rotation`).

### 3.4 Airburst and its fragments

- `ProjectileCE_Airburst` ($S/ProjectileCE_Airburst.cs) subclasses the backend's `ProjectileCE_Explosive`. With CE, on
  each `Tick` once `FlightTicks` ≥ `armingTicks`: altitude fuse fires when the shell's height ≤ `burstAltitude` while
  descending (or after 20 ticks); flak fuse fires when the intended target or any hostile, standing pawn is within
  `proximityRadius` (:49-107; the pawn search is the backend's `Utilities.GenClosest.PawnsInRange`, which the kernel
  has, $K/Util/Utilities/GenClosest.cs). Detonation: sound, `Mote_BigExplode`, `CompAirburstFragments.Throw` along the
  flight vector `ExactPosition − LastPos` (:134-177). **Without CE** the `// PHASE5` switch (:33-41) skips all of it.
- `CompAirburstFragments` ($S/CompAirburstFragments.cs): builds a cone around the 3-D flight direction, spawns each
  fragment with `ThingMaker.MakeThing(projDef)` (:490-491), applies spec overrides (damage, damage def, penetration and
  explosion radius only if the fragment's class is `ProjectileCE_AMCFragment`, :560-581), launches it with the 8-argument
  `Launch` (:588-596), pre-ticks it through `Thing.Tick` (:608-611), spread over frames by a coroutine (:265). The
  kernel has that `Launch` overload ($K/Things/ProjectileCE.cs:144-160, flat, def speed, `shotAngle` kept but unused).
  **Finding (read, not run):** both fragment defs have thing class `BulletCE` (from `BaseFragment`), never
  `ProjectileCE_AMCFragment`, so the six `explosionRadius` 1 entries of section 1.6 have no effect in either mode.
- `ProjectileCE_AMCFragment` (:67-127): penetration overrides scaled by remaining speed/energy (the kernel returns 1),
  optional explosion through `GenExplosionCE`, explicit sparks call.
- Shrapnel ground smoke: Harmony prefix on `ProjectileCE.Impact` (:628-636), both modes.

### 3.5 Damage radius

`Patch_ProjectileCE_Impact_DamageRadius` ($S/HarmonyPatches_DamageRadius.cs:12-67): a prefix on the backend's
`ProjectileCE.Impact`; for a projectile with AMC's `ProjectilePropertiesCE`, radius 0 and `damageRadius` > 0, a silent
`GenExplosionCE.DoExplosion` of the projectile's damage def and amount with `GetExplosionArmorPenetration()`. Compiled
and applied in both modes (the attribute patch lands on the kernel's `ProjectileCE.Impact`). Without CE it acts only on
an airburst fragment, which nothing throws in play.

### 3.6 Open-top turret patch and its gun shield

- Registration ($S/HarmonyPatches_OpenTopTurret.cs:19-110, called from $S/HarmonyPatches.cs:69, both modes): the seated
  gunner's drawn position and facing (Pawn_DrawTracker, Pawn_RotationTracker), his vertical extent
  (`CollisionVertical.CalculateHeightRange`, which the kernel has, $K/Util/CollisionVertical.cs), explosions judged from
  the seat cell (all `DamageWorker.ExplosionDamageThing` / `ExplosionAffectCell`), and two `BlockerRegistry` callbacks
  (:107-108): `OpenTopShield.CheckCell` and `BeforeCollideWith`.
- With CE the callbacks run inside CE's projectile collision: a projectile crossing the seat turret's footprint is
  tested against the gunner's bounds along `ShotLine` (`ExactPosition`, `ShotLine`, `landed`, `Impact` of the backend
  projectile); inside `shieldArc` of the top's facing and at or below `shieldHeight` (or any height under a closed top)
  the round strikes the turret; a sharp round whose `ArmorPenetrationInt` exceeds `shieldArmor` then hits the gunner with
  penetration reduced by the armour; blunt-only rounds never pass ($S/OpenTopShield.cs:78-143,
  $S/OpenTopGeometry.cs:56-108).
- `Prefix_Pawn_PreApplyDamage` ($S/HarmonyPatches_EnclosedTurret.cs:309-343) lets bullet damage (and projectile
  explosive damage outside a blast) through unreduced when the turret has a shield, because the shield is meant to have
  resolved the hit.
- **Without CE**: the kernel's `BlockerRegistry` ($K/Util/Compatibility/BlockerRegistry.cs) stores the callbacks and has
  `CheckForCollision`/`BeforeCollideWith` to call them, but nothing in `Shared/` or `Standalone/` calls either (grep).
  So no hit is blocked and the shielded gunner takes full bullet damage (TODO 69, owner's decision D); vanilla's hit
  test also uses his logical cell (the interaction cell), not the seat (inferred, TODO 69). `OpenTopShield.IsExplosive`
  tests AMC's own `ProjectilePropertiesCE` (TODO 20).

### 3.7 Tracers and sparks on fragments

- `CompProjectileTracer` ($S/CompProjectileTracer.cs:35 onward, `PostDraw`): draws from the backend projectile's
  `velocity` (:86-117); the kernel sets `velocity` at launch. Both modes; carriers are only the two airburst fragments.
- `CompScatteredSparks` ($S/CompScatteredSparks.cs:66-118): sparks on impact, through a prefix on `ProjectileCE.Impact`
  (:123-138) and one on vanilla `Projectile.Impact` that skips backend projectiles (:141-158). Fixed in both modes in
  phase 4 (decision B). Without CE proven only on a directly launched fragment (`feature_scenario.mjs sparks`), since no
  airburst throws one (TODO 68).

### 3.8 Guided missiles

`$B/TrajectoryWorkers.cs` (CE build): `VLSTrajectoryWorker` (:18-111; optional `vlsLaunchAngle`; before guidance an
overhead shell follows CE's lerped arc, after it a ballistic move; while guidance is active it steers the velocity
towards the target by `homingAcceleration` radians/tick unless it has passed the target, and retargets within
`retargetRadius` through `TrajectoryWorkerUtility.CheckOrRetarget`, :263 onward), plus `DelayedSmartRocketTrajectoryWorker`
and `DelayedHomingTrajectoryWorker` (no AMC def names them). `$B/HarmonyPatches_ProjectileTracking.cs` is logging only.
Without CE: the stub type `AbsolutelyMoreCannons.VLSTrajectoryWorker` ($K/Stubs/VLSTrajectoryWorker.cs) only lets the XML
resolve; the guided shell flies like any other.

### 3.9 Charge boost

`$B/HarmonyPatches_ChargeBoost.cs` (CE build): a postfix on CE's `CompCharges.GetChargeBracket` that raises the chosen
charge by `chargeOffset` (:64-101). The design lists "Charge boost (steep arcs)" as Off without CE.

### 3.10 Cook-off of the turret's magazine, and ammo items

- `CompTurretAmmoCookOff` ($S/CompTurretAmmoCookOff.cs) works in both modes (`feature_scenario.mjs cook-off`): chance from
  `CompProperties_TurretAmmoCookOff.GetCookOffChance` (:162-219), which tests the blunt branch before the explosive one
  (TODO 43) and scales sharp hits by `ArmorPenetrationInt` against `minPenForCookOff`/`highPenForCookOff` in CE mm; the
  explosion goes through `GenExplosionCE` with penetration `scaledDamage × 0.15` (:190, 209-216). Without CE the
  penetration a sharp hit carries is vanilla's (2.4), so the comparison with 10-30 mm thresholds is on another scale
  (inferred; no test covers a sharp hit's cook-off chance).
- Ammo items lying on the map: with CE they detonate or cook off when burned or destroyed; the kernel parses the fields
  and does nothing (TODO 70; also the stack an autoloader drops when destroyed, TODO 29).

---

## 4. What is already promised

### 4.1 `docs/TODO.md` entries

| # | One line | What it asks of phase 5 |
|---|---|---|
| 18 | Indirect shells have speed 0; flat flight ends on the first step | "comes with charges and overhead flight: the charge speed is the flight speed" |
| 20 | `OpenTopShield.IsExplosive` tests AMC's own props class | Fix when the shield is built (a `Shared/` change) |
| 24 | Stand-in stats `Bulk`, `AimingAccuracy`, `ReloadSpeed` would show on every pawn/item | Decide visibility once `AimingAccuracy` means something |
| 29 | Autoloader gaps | Damage to the stack an autoloader drops when destroyed (cook-off, phase 5) |
| 35 | CE's suppression throws when a HEAT shell's own fragments kill its target (CE only) | Owner: do nothing; the layout (radius + explosive comp + fragments) is the one phase 5 must order |
| 43 | Bomb cook-off chance ≈ 400 × higher without CE (Bomb Sharp vs Blunt) | Decide the branch order / armour category of Bomb |
| 45 | Accuracy settings and inspect line hidden without CE | Show them again once phase 5 gives them an effect (owner, 2026-12-06) |
| 48 | High-RPM spacing pushes along a mirrored heading; 0 for every AMC gun | Decide the spacing with the kernel's heading (both modes) |
| 50 | Kernel calls `Postfix_ProjectileCE_Launch_V2` directly | Do not double or lose the push when the launch path changes |
| 51 | Barrel tip off the map (closed) | "with CE parallel to the centre's line of aim" vs kernel "tip to target": left to the kernel's own flight model (phase 5) |
| 52 | Without CE a turret may fire with a wall in its tip's cell | Owner: phase 5, "which judges the line of fire from the muzzle"; `muzzle-edge` records it |
| 56 | No CIWS ground fallback without CE | Phase 7; phase 5 should not block an "air first, else ground" choice in the kernel's target choice |
| 60 | Another faction's turret skips spray's ignore list and the fire-arc check | "matters once firing arcs act (phase 5)" |
| 66 | Repeated aim: CE adds recoil since the last aim | "model the recoil term when phase 5 gives the kernel recoil" |
| 68 | Tracers and sparks have no real carrier without CE | Owner: phase 5; "its airburst scenario should then check both comps on real fragments without CE" |
| 69 | Open-top gunner behind a shield takes full bullet damage without CE | Owner: phase 5 (decision D); open-top cases run with CE only until then |
| 70 | Ammo items never detonate or cook off without CE | Proposed for phase 5, with the kernel's explosions |
| 71 | Dead code in both modes (`CompTracerLine`, FCS operability patches, ...) | Remove when a phase may change `Shared/` |
| 73 | The head does not follow a new target during a burst | Owner: phase 5, with inertial traverse and mid-burst tracking |
| 76 | Kernel `ShotSpeed` is the projectile's, CE's the charge's | "take the charge into account when phase 5 builds charges, and correct the comment" |
| 78 | Cover within 5 cells of the tip never stops the turret's shots | Owner: phase 5 (the kernel's own flight and line of fire) |
| 84 | FCS aim-time bonus shortens warm-up, not Aimed Shot's aim (both modes) | Owner's choice; touches the aim/accuracy pipeline |
| 89 | `fire-arc-default` cannot fail | "a limited-arc case once an arc can act in either mode" |
| 1, 2, 4, 8 | Open-top scenario flakiness and one hit below the shield (CE) | Context for any shield test phase 5 adds |
| 5 | `firing_accuracy.mjs` still spawns a random gunner (CE no-shot ~15 %) | Context if the accuracy comparison is tightened |

### 4.2 The design

- **Mechanic mapping rows marked Analogue** (`docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md:291-301`):
  projectile flight "Flat 2D flight at the XML speed, hits what it crosses; indirect shells fly overhead"; accuracy
  "Same numbers feed an AMC angular-spread model" (sway, spread, sights, recoil, aim modes, FCS bonus, accuracy override,
  light penalty); armour penetration and damage "Converted by global constants"; explosions, fragments, secondary
  damage, airburst "Vanilla explosion with XML radius/damage; AMC fragment projectiles; airburst detonates over the
  target cell"; guided and VLS missiles "Kernel homing projectile"; inertial traverse and rotation arc limit "Kernel
  turret rotation speed and arc"; open-top gun shield "Block chance by front arc"; indirect-fire charges "Charge selects
  shell speed and min/max range"; casings "Fleck and filth on firing"; CIWS "Analogue, last phase". Off: suppression,
  "Shot height, barrel height, elevation clamp: Minimum range only", charge boost, artillery markers.
- **"Same" row's phase-5 notes** (:289): tracers and sparks on real airburst fragments wait for phase 5's airburst
  (TODO 68); the open-top shield waits for phase 5 (TODO 69); "settings that act only with CE are hidden without CE
  (until phase 5 gives them an effect, owner, 2026-12-06)".
- **Kernel components** (:314-351): turret "Rotation is non-snapping with a traverse speed, and honours `CompFireArc` and
  AMC's clamping extension as a horizontal arc. `GunDrawExtension` and `MultiBarrelExtension` drive the top's draw size,
  offset and barrel cycling"; verbs "apply the spread model ... The mortar verb fires overhead shells, uses
  `circularError` and charges, and is the entry point for cross-map shelling"; fire modes "Aim modes exist and scale
  warm-up and spread ... the effect of aim modes on spread is phase 5"; projectiles "Based on vanilla `Projectile` so
  vanilla shields and interceptors keep working ... Explosive, fragment and secondary-damage comps act on impact. AMC's
  airburst, damage radius, decals, tracer, sparks and nuclear hooks attach to the kernel's impact point"; **accuracy
  model** "One function turns `ShotSpread`, `SwayFactor`, `SightsEfficiency`, `AimingAccuracy`, recoil within a burst,
  aim mode, lighting, FCS multipliers and AMC's accuracy override into an angular deviation, and the shot flies along the
  deviated line. Requirements: with zero sway and recoil the cone equals `ShotSpread` in degrees; the result is
  monotonic in every input; it is unit-tested without the game (as `OpenTopGeometry.Tests` is). The exact formula is the
  builder's."
- **Cross-map arrival** (:379-384, phase 6, depends on phase 5): lands "with scatter from `circularError`, growing with
  distance relative to range"; "From there it is a normal impact, so airburst, fragments and the nuclear detonation work
  unchanged."
- **Conversion constants** (:406-419): one tuning def or settings block; sharp penetration scale 0.05 ("20 mm ≈ 100%"),
  damage scale 1.0, spread scale 1.0 (multiplier on the final angular deviation); owner tunes by playtest; "Same numbers
  will not give the same outcomes as in CE ... That is accepted." No blunt-penetration constant is listed.
- **Testing** (:436-461): unit test of the accuracy model; feature scenarios in both modes include "airburst, guided
  missile"; the CE regression of `firing_accuracy.mjs` and `open_top_scenario.mjs`.
- **Decisions log**: 2026-12-05 phase 4 D ("Open-top gunners behind a shield take full bullet damage without CE until
  phase 5 builds the shield"); phase 4 "as built": "tracers, the gun shield, the head following targets during a burst
  and CIWS are not built (phases 5 and 7)"; 2026-12-06 item 4 (accuracy settings hidden until phase 5); 2026-12-05
  phase 3 decision 5 ("ammo stacks cooking off when damaged (needs phase 5's explosions)").

### 4.3 Earlier plans' "Outcome" sections

- Phase 2 (`docs/archive/superpowers/plans/2026-12-04-dual-mode-phase2-standalone-foundation.md:439-485`): the `PHASE5:` switch
  in `ProjectileCE_Airburst.Tick`; decision 4 "Indirect-fire turrets fire flat in this phase. Overhead shells and
  charges are phase 5" (:416); the phase-5 list: accuracy and spread, penetration, fragments and secondary damage,
  airburst (incl. `CompAirburstFragments` pre-ticking through `Thing.Tick` while the kernel moves in `TickInterval`),
  indirect fire and charges (TODO 18); shared explosion callers pass CE-scale penetration unconverted; `Bomb_Secondary`'s
  62 is CE-scale; the manned-turret self-hit chance; `FlightTicks`/`LastPos` step every 15 ticks off screen and headless
  ("decide which when fuses and homing arrive"); Standalone-only art must live in `Common/`. "Required before later
  phases": stronger CE-invariance evidence before `Shared/` changes (per-target Harmony patch order; a tighter
  `firing_accuracy` comparison than `max(1.0, baseline range)`).
- Phase 3 (`...-phase3-ammo-loop.md:260, 357, 403`): ammo stacks cooking off when damaged and damage to an autoloader's
  dropped stack: phase 5.
- Phase 4 (`...-phase4-shared-features.md`, Outcome from :412): differences kept until phase 5: recoil term of the
  repeated aim (Flak 38 turned 30°: 61 ticks without CE, 64 with), firing past a wall at the tip (CE 0 shots in 9 runs,
  without CE 0-3 per run), another faction's turret skips the arc check, open-top gunners unprotected, the head not
  following during a burst; not built and owned by phase 5: tracers/sparks on real fragments, the gun shield, ammo items
  cooking off (proposed), mid-burst head following and inertial traverse, aim modes on spread, the recoil term, the
  accuracy settings; ruling 10 (wall at the tip "needs a line-of-fire model that belongs to phase 5"). Phase 1's
  Outcome defers nothing to phase 5.

---

## 5. Existing tests that touch these mechanics

| Test | What it measures | Modes | Pinned CE numbers usable as a reference |
|---|---|---|---|
| `DevTools/firing_accuracy.mjs` (via `DevTools/dualmode/run_scenarios.sh:49`, gate step 9) | `Turret_152mmMsta_indirect_Base`, manned, forced on a ground cell 60 cells east, 6000 ticks: along-track and cross-track error of each impact | CE only | Baseline (`DevTools/dualmode/baseline/scenarios.jsonl`, 3 runs): shots 321-357, impacts 318-355, meanAlong 0.07-0.12, medianAlong 0.07-0.11, sdAlong 0.57-0.71, meanCross -0.20 to 0.21 cells. Compared by `compare_scenarios.mjs:48` with tolerance max(1.0, baseline range) = 1.0 cell on the means only. Gunner is a random colonist (TODO 5). |
| `DevTools/open_top_scenario.mjs` (gate step 9: cases seat, front, rear, enclosed on `Turret_20mmFlak38_Base`; also ap, he, ownfire, despawn, reload) | Shield stops in front, hits below shield, rear hits, seat hits | CE only | Baseline: seat fail (0 of 3 gunner hits near the seat), front pass (stops 3, onTurret 4, belowShield 0, shield height 0.85), rear pass (belowHull 0), enclosed pass. Flaky: TODO 1, 2, 4. |
| `Source/OpenTopGeometry.Tests` | 24 checks of `OpenTopGeometry` (arc, height, closed top, penetration rule) | no game | The model of the arc and the penetration rule (`RemainingPenetration`, `PenetratesShield`). |
| `Source/AMC.Kernel.Tests` | 20 tests: magazine, setup rules, fire-mode rules, `aim_delay_ticks`, `aim_delay_repeated` | no game | `AimDelay` numbers (93 ticks at 30 cells, ...). No accuracy-model test yet. |
| `feature_scenario.mjs sparks` | Sparks belong to fragment impacts | both | CE: a real 76 mm indirect airburst, 35 `Airburst_Fragment` + 20 `Fragment_Small`; Standalone: one launched fragment (phase 5 should switch to the real shell, TODO 68). |
| `feature_scenario.mjs nuclear` | Nuclear event, ash within 55 cells, fire within 95, event ends within 19500 ticks | both | presence only. |
| `feature_scenario.mjs decals`, `cook-off` | Decal per HE impact (75 mm Pak 40); cook-off with forced chance | both | cook-off forces chance 1 (multiplier 1e6), so TODO 43 is not seen. |
| `feature_scenario.mjs muzzle-origin`, `high-rpm-spacing`, `muzzle-edge` | Launch origin at the barrel tip (Flak 38 3 ± 0.1; SIDAM 1.5 and half spacing); GAU-8 sub-tick push 2.785 cells (CE 2.778); four map edges; wall at the tip (record only) | both | `wallOutcomeRecordOnly`: CE fires 0 shots with the wall standing (TODO 52). |
| `feature_scenario.mjs overlay` | Asserts the "AMC Accuracy Overrides" inspect line present with CE and **absent without CE** | both | Must change when phase 5 shows it again (TODO 45). |
| `feature_scenario.mjs settings` | Writes `swayReductionPercent` 37 and reads it back | both | Persistence only. |
| `feature_scenario.mjs enclosed`, `swap-rotation` | Closed-turret protection; top rotation carried across a swap (123°) | both | |
| `modes_scenario.mjs first-shot-timing`, `burst-pacing`, `aim-after-turn`, `aim-distance` | Warm-up and aiming times | both | `baseline/modes_timing.ce.json`: first shot Flak 38 U fresh/Snapshot/Aimed 264/171/217, Marder 123/30/76, Msta 273/180/203; aim after turn Flak 38 U 92/64/46, Msta U 92/61/23; aim distance 10 cells 51, 65 cells 166. A traverse model that holds the warm-up until aligned will move these. |
| `targeting_scenario.mjs fire-arc-default` | `Turret_100mmBS3_Base` acquires a target 156° off its facing | both | Passes on any kernel today (TODO 89). |
| `standalone_fire.mjs` / `turret_smoke.mjs` | Every turret: burst, launch, impact, no error (Standalone retry rule, CE rule) | both | 56/56; `Turret_406mm2A3_indirect_Base` reaches the fleck cap (TODO 55). |
| `ce_fragment_suppression_repro.mjs` | CE's suppression error from HEAT fragments (TODO 35) | CE | about 1 in 16 trials standing, 10 of 24 downed. |
| `phase4.matrix.json` `standalone-load` | Pinned Harmony counts: `harmony` 61, `harmonyBarrel` 54, `harmonyAccuracy` 3; def counts; def-parity probes (`Fragment_Large`, `Fragment_Small`, `Bullet_30x173mmNATO_AP`, stats `ShotSpread`/`SightsEfficiency`, damage defs) | both | Any kernel method that a by-name shared patch finds (3.1, 3.2) changes these counts. |
| `ce_payload.sha256` (gate step 0) | CE payload byte-identity | CE | Any `Shared/` change for phase 5 changes it (needs the owner's approval and a bounded decompiled diff, as phase 4 did). |

No test today measures spread, penetration against armour, fragment counts, secondary damage, airburst detonation,
guided flight, traverse speed, charges or circular error in either mode.

---

## 6. Not established / questions

Not established (by reading or running here):

1. Whether the 3 overhead `BulletCE` shells (2.5) really deal no damage without CE, and what CE does with a `BulletCE`
   that flies overhead (read only; not run in either mode).
2. Whether the direct airburst shells' `DamageHitThing` with damage 0 logs anything or has any side effect (read only).
3. CE's own numbers for spread, sway, recoil, light shift, penetration against armour, fragment launch, charge
   selection, circular error and overhead flight; this inventory does not describe CE's formulas.
4. What vanilla's explosion falloff formula is (`explosionDamageFalloff` true on all 81 projectiles); not read here.
5. Whether `CompAirburstFragments`'s coroutine (spread over frames, `WaitForEndOfFrame`) behaves the same headless
   without CE once airburst is switched on (it works with CE in `sparks`).
6. Whether CE reads `MultiBarrelExtension` on `Turret_30mmFV510_Weapon` (named by the design as driving barrel cycling).
7. Why a thick roof destroys an overhead shell without impact in vanilla and whether CE does the same.

Questions for the owner or the planner:

1. **Penetration scale.** The design has one constant, sharp penetration × 0.05. What should blunt penetration
   (34 projectiles set it, 45.6 to 1,043,862.5), explosions (47 shells set none; CE derives one) and fragments get? And
   should the cook-off thresholds (`minPenForCookOff` 10-30) and `shieldArmor` (0-30), both CE mm, be compared with
   the converted or the raw number?
2. **Damage scale.** Damage arrives unscaled (37-858 per bullet; vanilla torsos have tens of hit points): keep 1.0 as
   the design says until playtest?
3. **Explosive comp + own radius.** Three shells (both HEAT, the 76 mm SAP) have both; 10 APHE bullets have only the
   comp. Which explosions does the kernel make, in what order relative to fragments (TODO 35's layout)?
4. **Airburst without height.** The kernel flies flat. Should the altitude fuse be modelled with a height (overhead
   arc) or replaced by "detonates over the target cell" as the design's mapping row says? The flak fuse needs no height.
5. **`TurretClampingExtension`.** The design calls it a "horizontal arc"; AMC's code uses it as the largest deviation
   of the shot from the barrel (2° on all 28). Which meaning should the kernel give it, and is the vertical half Off?
6. **Traverse and timing.** Holding the warm-up until the head is aligned (CE mode's behaviour through
   `TurretTrackingUtility`) will change the Standalone timing cases (`modes_scenario.mjs`, CE reference). Port the shared
   inertial model to the kernel (it is already compiled in) and accept the CE numbers as the reference?
7. **Hook shape for the shared accuracy patches.** Give the kernel verb methods with CE's names (`GetSwayVec`,
   `GetRecoilVec`, `ShiftVecReportFor`, `ShiftTarget`) so the shared patches attach unchanged (pinned counts change,
   CE payload unchanged), or call the shared decision code directly from the kernel (as phase 4 did for spray and
   preserve ammo)?
8. **Firing arc.** Only one turret has `CompFireArc`, and with CE it acts only with a CE setting that is off by
   default. Should the kernel's arc act by default, need a setting, or stay off?
9. **Charges.** CE picks a charge per range; the design says "Charge selects shell speed and min/max range". Should the
   kernel pick the lowest charge that reaches, and is `TurretChargeBoostExtension` (one gun) really Off?
10. **Casings.** 43 projectiles and 26 guns carry casing data; is a fleck and a filth per shot (design) enough, and on
    which cell (the barrel's casing offset)?
11. **Ammo items detonating** (TODO 70, 29): in phase 5 or later?
12. **Phase 6/7 readiness.** Indirect shells need a flight that can leave the map edge and arrive from it with
    `circularError` scatter (phase 6), and kernel projectiles that a CIWS verb can target (81 already carry
    `CompCIWSImpactHandler`; phase 7). Should phase 5's projectile expose height/position over time for those now?
13. **Test reference.** The only CE-pinned accuracy number is one indirect gun's impact error at 60 cells, compared on
    the means with a 1-cell tolerance. Does phase 5 need new CE references (spread at range for a direct gun, shield
    stop rate, fragment hits), recorded before any `Shared/` change?
