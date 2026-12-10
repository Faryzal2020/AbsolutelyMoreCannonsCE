# Phase 5 research: how combat plays with Combat Extended for AMC's turrets

This document describes what Combat Extended (CE) does, with AMC's own patches on top, for the mechanics AMC's turrets
use. It is written for the planner of AMC's no-CE "analogue": fresh code on vanilla classes, fed the same XML numbers,
that should feel alike. It gives inputs, outputs, order of steps and the size of each effect. CE's behaviour is told in
my own words; names (types, members, fields, defs, settings) are quoted because AMC's XML and shared code use them. No CE
method body is reproduced.

**Sources read.** CE 2890901044 `CombatExtended.dll` (1.7), decompiled whole with ilspycmd into a private scratch folder:
`ShiftVecReport`, `Verb_LaunchProjectileCE`, `Verb_ShootCE`, `Verb_ShootMortarCE`, `CompCharges`, `CompFireModes`,
`Building_TurretGunCE`, `NonSnapTurretExtension`, `CompFireArc`, `ProjectileCE`, `BulletCE`, `ProjectileCE_Explosive`,
`ProjectilePropertiesCE`, `BaseTrajectoryWorker`, `LerpedTrajectoryWorker`, `BallisticsTrajectoryWorker`,
`CollisionVertical`, `CE_Utility`, `LightingTracker`, `ArmorUtilityCE`, `SecondaryDamage`, `ExplosionCE`,
`GenExplosionCE`, `AmmoUtility`, `CompFragments`, `CompExplosiveCE`, `AmmoThing`, `AmmoDef`, `Settings`, HarmonyCE
patches `Harmony_DamageWorker_AddInjury_ApplyDamageToPart`, `Harmony_ExplosionCE_GetDamageAmountAt` /
`GetArmorPenetrationAt`, `Harmony_DamageWorker_Apply`. CE `Defs/` (Stats, Ammo bases, fragments, damage defs, body shapes,
the explosion falloff curve) and `Patches/Core` (stats, damage defs, apparel, mechanoids). Vanilla 1.7.5028
`Assembly-CSharp.dll`: `Verse.Projectile`, `Verse.ProjectileProperties`, `Verse.Explosion`, `Verse.ArmorUtility`,
`Verse.VerbUtility`, and `<RimWorld>/Data/Core/Defs` (weathers, damage defs, armour). AMC: `Common/Defs` (all turret,
gun and ammo defs, scripted tallies below), `Source/AbsolutelyMoreCannons/Shared`, `BackendCE` and `Standalone`.

**Tags.** **[code]** read directly in decompiled CE, vanilla or AMC source, or in XML. **[calc]** computed by me from
those rules with a small script (no game run). **[inferred]** reasoned from code paths not traced end to end.
**[measured]** taken from a recorded run. Nothing in this document was run in the game for this research.

**Units used below.** One cell is CE's unit of width; heights are in CE height units where 1.0 = one human's height
(CE shows 1.0 as 1.75 m). Time: 60 ticks per second. CE projectile `speed` is **cells per second** (it divides by 60 to
get cells per tick: `BaseTrajectoryWorker.GetInitialVelocity`); vanilla's is **cells per 100 ticks**
(`ProjectileProperties.SpeedTilesPerTick` = speed / 100) [code]. Angles are degrees unless said.

---

## 0. Findings the planner needs before anything else

These change what "feel like CE" means for AMC's turrets. Each is detailed in its section.

1. **With AMC, a turret's shot heading is the barrel's heading, not the aim point's direction.**
   `BackendCE/HarmonyPatches_TargetTracking.cs:233-245` replaces the result of CE's `ShotRotation` with the barrel's
   physical angle for every turret with `NonSnapTurretExtension` (all 56 AMC turrets have one). The barrel turns toward
   the target's centre (`Building_TurretGunCE.DeltaAngle`). So the random "circular" aim shift (darkness, weather,
   smoke, artillery circular error, indirect-fire penalty) and the moving-target lead change the horizontal direction
   of an AMC turret's shot not at all; only their effect on the computed distance and elevation remains. What is left
   horizontally is sway, AMC's recoil, the clamp and spread. [code; effect inferred, not measured. A recorded CE run
   of the Msta indirect at 60 cells had a mean cross-track error of −0.083 and 0.020 cells (phase 2 plan, line 464),
   which fits but does not prove it, since the expected cross error at 60 cells is small either way.]
2. **AMC replaces CE's recoil for every turret.** `BackendCE/HarmonyPatches_TurretRecoil.cs` skips CE's
   `GetRecoilVec` for any verb whose caster is a turret and applies a "mounted" model: no recoil on the first shot, a
   single damped jolt over the next few shots, then small centred vibration (section 1.6). [code]
3. **AMC's spread reduction (settings slider, `CompProperties_AccuracyOverride.spreadReduction`, the FCS
   `spreadMultiplier`) only changes the hit-chance tooltip, not the shot.** It is a postfix on the one-argument
   `ShiftVecReportFor(LocalTargetInfo)` (`Shared/HarmonyPatches_AccuracyControl.cs:105`), but a shot is built from the
   two-argument overload (`Verb_LaunchProjectileCE.TryCastShot`), and the mortar verb's one-argument override does not
   call the patched base. The only caller left is CE's tooltip. Sway and recoil reductions do act on shots (they patch
   `GetSwayVec` and `GetRecoilVec`). [code; call graph read, not measured]
4. **Three AMC rounds do no damage with CE.** `Bullet_20x138mm_AP` (the Flak 38's only round),
   `Bullet_150mmKC36_APHE` and `Bullet_203mmSKC34_APHE` use `CombatExtended.ProjectileCE_Explosive` with
   `explosionRadius` 0 and no `CompProperties_ExplosiveCE`. CE's explosive projectile applies no hit damage (only
   `BulletCE` does), and with radius 0 and no comp it makes no explosion, so neither the hit nor its
   `secondaryDamage` is applied. The kernel's `ProjectileCE_Explosive` instead "damages what it hits, as a bullet does"
   with radius 0 (`Standalone/Things/ProjectileCE_Explosive.cs`, header). [code; not run in game]
5. **The same XML speed flies at different speeds.** A 165-speed shell travels 2.75 cells per tick in CE and 1.65 in
   vanilla. Today's kernel flight uses vanilla's unit (`Standalone/Things/ProjectileCE.cs:131`). [code]
6. **Aimed Shot removes sway entirely for a decent gunner.** CE multiplies sway by max(0, 1 − AimingAccuracy) /
   max(1, SightsEfficiency) when aiming; a colonist's AimingAccuracy reaches 1.0 at Shooting 8, so from there an aimed
   turret has no sway at all. [code + calc]
7. **CE's explosion falloff is by absolute distance in cells, not by fraction of the radius**: 100% out to 1.5
   cells, 50% at 2.5, 25% at 5, 10% at 8, 5% at 12 and beyond. A 16-cell Karl-Gerät blast does 5% at its edge;
   vanilla's falloff is a straight line to 20% at the edge. [code]
8. **Fragments of nearly half of AMC's shells point downward** (`fragAngleRange` −90~−10 on 21 of 47): from a
   ground burst they land in the burst cell, so their effect is on whatever stands in it. [code + calc]
9. **AMC's direct-fire guided round ignores its guidance delay.** The VLS worker steers from the first tick for
   rounds that do not fly overhead (section 7). [code]
10. **A proximity ("Flak") airburst shell that never meets a hostile is a dud**: on impact it neither explodes nor
    throws fragments (damage 0, radius 0, no CE fragment comp). [code]

---

## Reference numbers

The worked examples use two AMC guns and one variant.

| | Flak 38 (`Turret_20mmFlak38_Base`, manned) | 155 mm GCT direct (`Turret_155mmGCT_Base`, manned) | 155 mm GCT indirect (`…_indirect_Base`) |
|---|---|---|---|
| Size, power | 3×3, none | 5×5, 500 W | 5×5, 500 W |
| `SightsEfficiency` / `ShotSpread` / `SwayFactor` | 1 / 0.04 / 0.9 | 5 / 0.25 / 0.18 | 2 / 0.02 / 0.1 |
| `recoilAmount`, `recoilPattern` | 1, Mounted | 0.25, Mounted | 0.5, Mounted |
| Verb | `Verb_ShootCE`, warm-up 0.5 s, range 2–50, burst 8 (barrel's "Burst: n" overrides, TODO 64), 24 ticks apart | `Verb_ShootCE`, warm-up 2 s, range 7–250, burst 3, 300 ticks apart | `Verb_ShootMortarCE`, warm-up 0.5 s, range 25–23500, burst 3, 300 ticks apart, `circularError` 0.5, `indirectFirePenalty` 0.075 |
| Fire modes | `CompProperties_FireModes`, `aiAimMode` AimedShot, `aimedBurstShotCount` 2 | AimedShot | none (no aim modes) |
| Traverse | `NonSnapTurretExtension.speed` 2 °/tick; AMC head: auto (actuator 1.4375, weight 3) | 0.4 °/tick; actuator 2, weight 5 | 0.4 °/tick; auto (actuator 1.6875, weight 10) |
| `barrelHeight` | 1.1 | 2.1 | 2.1 |
| Clamp (`TurretClampingExtension`) | none | none | 2° / 2° |
| Round | `Bullet_20x138mm_AP`: 165 speed, Bullet 43, 36 mm / 972 MPa, Flame_Secondary 26 (but see finding 4) | `Bullet_155mmGCT_HE`: 137 speed, Bomb 549, radius 5.5, fragments 40 Large + 7 Small at −90~−10 | `Bullet_155mmGCT_indirect_HE`: speed 0 (charges 50/75/100/125/150), `gravityFactor` 5, same blast and fragments |
| Open-top shield | seat (0.7,0,−0.9), arc 100°, height 0.85, 10 mm | none (enclosed, `bulletProtection` 1.0) | none |

Gunner stats (CE's stat defs, not measured in game): `ShootingAccuracyPawn` ("weapon handling") = 1 + 0.2 × Shooting,
then a curve (2→2, 3→2.5, 4→2.75, 5→2.875, 13→4.5), so 1.0 at skill 0, 2.0 at 5, 2.5 at 10, 2.875 at 20
(`Patches/Core/Stats/Stats.xml` ~284-320). `AimingAccuracy` = 1.0 × (0.2 + 0.1 × Shooting), so 0.2 at skill 0, 0.7 at 5,
1.0 at 8, 1.2 at 10 (`Defs/Stats/Stats_Pawns_Combat.xml:7-32`); the verb caps it at 1.5 and handling at 4.5. Both get
offsets from Manipulation, Consciousness and Sight that a healthy pawn does not feel. AMC's unmanned turrets set the
building's own stats, e.g. `Turret_U20mmFlak38_Base` `ShootingAccuracyTurret` 2.2, `AimingAccuracy` 0.9 [code].

---

## 1. Accuracy of a direct shot from a turret

### What the player sees

A turret's burst lands in a small cloud around the target. Bursts from a snapshot stray noticeably; an aimed shot
from a trained gunner is tight on the first round and opens slightly over the next few rounds as the mount jolts, then
settles. Distance and darkness barely move AMC turrets' shots sideways (finding 1). Bigger guns with good sights
are steadier. The hit-chance tooltip shows CE's estimate including errors the shot no longer has.

### Inputs

| Input | Where | Read by |
|---|---|---|
| `SwayFactor`, `ShotSpread`, `SightsEfficiency` | gun def `statBases` (quality, attachments and health scale them; turret guns have no quality) | sway amplitude, spread cone, accuracy factor |
| `recoilAmount` (× gun `CE_RangedWeapon_RecoilMultiplier`, × projectile `recoilMultiplier`, + `recoilOffset`) | verb, projectile | recoil |
| `warmupTime` | verb | warm-up |
| `range` (× `RangedWeapon_RangeMultiplier`, projectile `effectiveRangeMultiplier`) | verb | range-estimation error |
| `spreadMult` (default 1) | projectile | spread |
| `aimHeightOffset` | projectile | aim height (76 mm airburst sets 1.4) |
| Shooter's `ShootingAccuracyPawn` or `ShootingAccuracyTurret`, `AimingAccuracy`, `NightVisionEfficiency` | gunner pawn of a manned turret, else the turret building | sway, recoil (CE's own model only), accuracy factor, darkness |
| Aim mode (`CompFireModes`: AimedShot, Snapshot, SuppressFire) | gun comp | sway, aim time |
| Light at target and shooter, weather, gas/smoke along the line, roofs | map | visibility error |
| Target's movement | target pawn | lead |
| AMC: `TurretTrackingExtension`, `TurretClampingExtension`, `TurretLightPenaltyExtension`, `CompProperties_AccuracyOverride`, FCS item multipliers, mod settings sliders, `TurretRecoilExtension` / barrel `controlMode`, `actuatorStrength`, `turretHeadWeight` | turret / gun defs | sections 1.6–1.9 |

"Shooter" for a turret is its manning pawn if it has one, else the turret building (`Verb_LaunchProjectileCE.Shooter`,
`CE_Utility.TryGetTurretOperator`) [code].

### Order of steps for one shot (CE with AMC)

1. **Warm-up.** The turret counts down `warmupTime` (an FCS item's `aimTimeMultiplier` scales it at its start,
   `Shared/HarmonyPatches_AccuracyControl.cs` `Postfix_TurretWarmupScale`). The count holds while the barrel is not yet
   on the target (section 8). With **AimedShot**, when the count ends CE adds an aiming time of
   lerp(30, 240, distance / 100) ticks, clamped at 240 (`Verb_ShootCE.WarmupComplete`) [code]. Flak 38 at 40 cells:
   114 ticks; 155 mm at 100 cells or more: 240 ticks [calc].
2. **Report.** Built once per shot from the two-argument `ShiftVecReportFor` (target and the cell actually aimed at):
   aiming accuracy, sights, shot distance, effective range, lighting shift (× AMC's light-penalty multiplier),
   weather shift (only if shooter or target cell is unroofed), shot speed, sway amplitude, spread, the highest cover
   and the smoke density along the first half of the line, roofed or not [code].
3. **Range estimate.** On the first shot of a burst the verb draws an estimated distance, uniform in
   distance ± `distShift`; later shots of the burst keep it. AMC redraws it every shot for turrets that track
   mid-burst (`TurretTrackingExtension.enableMidBurstTracking` in 32 turret files, or an FCS with `trackingAbility`)
   [code].
4. **Aim point.** Start at the target's true centre (or the cell centre). Add a random vector whose length is uniform
   between 0 and (visibility shift + circular miss radius + indirect-fire shift) and whose direction is uniform (so
   points cluster toward the centre). Then put the point at the estimated distance along the new direction. Then add
   the lead vector for a moving pawn (not for instant projectiles) [code].
5. **Sway** and **recoil** are added to the heading (degrees) and elevation (radians) (1.4, 1.6).
6. **Aim height** (section 2) is picked.
7. **Elevation** = the ballistic angle that reaches the aim height at the aim point from the muzzle height (flat,
   low solution for direct fire); AMC recomputes it from the barrel tip, not the turret centre
   (`HarmonyPatches_TargetTracking.cs` ShiftTarget postfix). **Heading**: CE would use the direction to the aim point;
   AMC returns the barrel's angle (finding 1). In a burst, CE keeps the first shot's heading and elevation for the
   rest of the burst ("lock"), adding only per-shot sway, recoil and spread; AMC unlocks this for tracking turrets
   [code].
8. **AMC clamp** (`TurretClampingExtension` on 28 gun defs, all ±2°): the heading's deviation from the barrel facing (aim + sway +
   recoil) and the elevation's deviation from the ballistic angle are clamped to ±`maxRotationDeviation` and
   ±`maxVerticalDeviation` (`Shared/HarmonyPatches_RotationClamping.cs:145, 192`) [code]. With finding 1 the heading's
   deviation is just sway + recoil, which rarely reaches 2° on AMC guns [calc].
9. **Spread**: a random point uniform in a disc of radius `ShotSpread × spreadMult` degrees; its x is added to the
   heading in degrees and its y to the elevation in degrees [code].
10. Launch from the barrel tip (AMC's `projectileSpawnOffset`) at `barrelHeight` with the shot speed. A multi-barrel
    gun shifts each shot's origin by `MultiBarrelExtension` [code].

### 1.1 Spread

Rule: uniform random point in a disc of radius r = `ShotSpread` × `spreadMult` degrees, split into horizontal and
vertical. Lateral miss at distance d ≈ d × tan(r). Turret-specific: none. [code]

AMC values are tiny: Flak 38 0.04° → at most 0.035 cells lateral at 50 cells; 155 mm direct 0.25° → 0.44 cells at 100
cells; indirect guns 0.005–0.02° [calc]. Spread is also used, unchanged, for the tree-collision factor (section 2).

### 1.2 Sights and range estimation

- **Accuracy factor** = (1.5 − AimingAccuracy) / SightsEfficiency [code]. Flak 38 with a Shooting-10 gunner: 0.3;
  155 mm direct: 0.06; unmanned U-Flak 38: 0.6 [calc].
- **Range error** `distShift` = d × (d / max(effective range, 20)) × min(0.5 × accuracy factor, 0.8): the estimated
  distance is uniform in d ± distShift [code]. Flak 38, skill 10, 40 cells: ±4.8 cells; skill 0: ±20.8 cells
  [calc]. For flat direct fire this barely matters: the shell flies along nearly the same line and only its height at
  the target changes. Flak 38 (muzzle 1.1, aim 0.65) at 40 cells: aiming at 35.2 instead of 40 puts the shell at
  height 0.59 instead of 0.65 as it passes the target; even skill 0's worst case (19.2) puts it at 0.16, still on a
  standing pawn [calc]. It matters a lot for indirect fire (section 11).
- Sights also divide the visibility error and the aimed-shot sway (below).

### 1.3 Visibility: light, weather, smoke

- **Lighting shift** = (1 − glow) × (1 − shooter's `NightVisionEfficiency`), never below 0 (`CE_Utility.GetLightingShift`)
  [code]. The glow used is the target's "combat glow" (a 3×3 weighted average, capped at 0.5 at night); if the
  shooter's own cell is brighter than 0.5, the higher of that and half the shooter's glow (`LightingTracker.CombatGlowAtFor`).
  Recent muzzle flashes brighten cells [code].
- AMC's `TurretLightPenaltyExtension` (on 30 defs; 155 mm direct uses the defaults) multiplies the lighting shift by
  `litPenaltyMultiplier` (default 0) when that glow is at least `pitchDarkGlowThreshold` (default 0.15) and by
  `darkPenaltyMultiplier` (default 1) below it (`BackendCE/HarmonyPatches_LightPenalty.cs:55`) [code].
- **Weather shift** = 1 − the weather's `accuracyMultiplier` (vanilla: rain, storms and snow 0.8 → 0.2; fog and foggy
  rain 0.5 → 0.5), only if the shooter or the target cell is unroofed [code].
- **Smoke**: +0.7 per cell with gas along the first half of the line (cells next to the shooter skipped) [code].
- **Environment shift** = (7 × lighting + 1.5 × weather) × L(d) + smoke, where L is CE's range curve: 0.05 at ≤5 cells,
  0.15 at 10, 0.475 at 22, 1.0 at 35, 1.2 at 60, 2.0 at ≥90 [code].
- **Visibility shift** (cells) = environment × (d / 50 / max(sights, 0.02)) × (2 − AimingAccuracy) [code].

Sizes [calc], Flak 38, Shooting-10 gunner, 40 cells: clear day 0; rain 0.20; fog 0.50; pitch dark 4.66 cells. 155 mm
direct, 100 cells, pitch dark (glow < 0.15) 4.48 cells; in any light ≥ 0.15, 0 (AMC multiplier 0). These enter the
random aim-point vector and, by finding 1, change an AMC turret's heading by nothing.

### 1.4 Sway

- **Amplitude** (degrees) = max(0, (4.5 − handling) × `SwayFactor`), handling capped at 4.5 (`SwayAmplitude`).
  - AimedShot (and not suppressed, not moving): × max(0, 1 − AimingAccuracy) / max(1, SightsEfficiency).
  - Suppressed gunner: × 1.5 (the design turns suppression off without CE).
  - Snapshot / SuppressFire, or a gun with no fire-mode comp: unchanged [code].
- **Shape**: not random. Heading += A × sin(0.022 × t); elevation += 0.25 × A × sin(0.0165 × t) (in degrees), where
  t = absolute game tick + the shooter's thing ID (`GetSwayVec`). So it is a slow wander: the horizontal part repeats
  every 286 ticks (4.8 s), the vertical every 381 ticks (6.3 s), at a quarter of the amplitude [code + calc].
- AMC's sway reduction scales the sway added to the shot by (1 − R/100) with
  R = 100 − (100 − base) × FCS `swayMultiplier`, where base = the turret's `swayReduction` override combined with the
  settings slider as slider + override × (1 − slider/100), or the slider alone without an override
  (`Shared/HarmonyPatches_AccuracyControl.cs:296, 342-372`; `Shared/CompProperties_AccuracyOverride.cs`). It applies
  to every turret [code].

Sizes [calc]:

| Case | Amplitude | Lateral at range |
|---|---|---|
| Flak 38, Shooting 10, Snapshot | 1.8° (vertical 0.45°) | ±1.26 cells at 40 |
| Flak 38, Shooting 10, AimedShot | 0 | 0 |
| Flak 38, Shooting 0, Snapshot / AimedShot | 3.15° / 2.52° | ±2.2 / ±1.76 cells at 40 |
| U-Flak 38 (unmanned, 2.2 / 0.9), AimedShot | 0.21° | ±0.14 cells at 40 |
| 155 mm direct, Shooting 10, Snapshot / AimedShot | 0.36° / 0 | ±0.63 cells at 100 / 0 |
| 88 mm Flak 41 (0.18 sway, 4 sights, override 50%), Shooting 10, Snapshot | 0.36° × 0.5 = 0.18° | ±0.33 cells at 105 |

### 1.5 Moving-target lead

If the target pawn is walking (and not stunned), CE predicts where it will be after the flight time d / speed, refined
twice, and adds that displacement to the aim point plus a random error uniform in ±`leadShift` along the pawn's path.
`leadShift` = lead distance × min(0.25 × accuracy factor, 2.5) + small darkness and smoke terms. A pawn's speed is its
`MoveSpeed` adjusted for path cost and urgency (`CE_Utility.GetMoveSpeed`) [code]. Flak 38 at 40 cells on a walking
colonist (about 4.6 cells/s): lead 1.12 cells, error ±0.08 cells [calc]. By finding 1, AMC turrets aim the heading at
the target's current centre, so this lead is lost horizontally [code; inferred effect].

### 1.6 Recoil through a burst

CE's own rule (pawns, and any turret without AMC): no recoil on the first shot; from shot n ≥ 1 the kick grows as
(5 − handling)^(min(n,10)/6.25), times a random sideways part in ±recoil/2 and an upward-biased vertical part in
[−recoil/3, +recoil] (`GetRecoilVec`) [code]. **AMC replaces this for every turret** (`BackendCE/HarmonyPatches_TurretRecoil.cs:147-220`):

- First shot of a burst: no recoil.
- **Control mode**: `MachineActuated` (explicit, or auto when the turret has an FCS comp, a power comp or a
  `NonSnapTurretExtension`, i.e. every AMC turret) ignores the gunner; `DirectMechanical` multiplies by
  1 + ((4.5 − handling)/4) × `directControlMaxSkillPenalty` (0.75) [code].
- `actuatorStrength` (explicit, else 1.25 machine / 0.85 manual × 1.35 for ≥16-cell footprints or × 1.15 for 9-cell)
  (`Shared/TurretRecoilResolver.cs:106`) [code].
- **Jolt** over `settleShots` = max(2, round(6 / actuator)) shots: a single pulse that goes up to +1, dips to −0.35,
  rebounds +0.10 and settles; amplitude = recoil × `initialJoltMultiplier` (1) / √actuator, vertical only.
- **Steady vibration**: amplitude recoil × 0.25 / actuator (× 1.35 → 1 during the jolt), uniform in ± that
  horizontally and ± half of it vertically, smoothed 60% toward the previous shot's offset (reset after 120 ticks).
- Turrets also cap the projectile's `AccuracyFactor` (tree collisions) at 3.5.
- AMC's recoil reduction (override, slider, FCS `recoilMultiplier`, same combination as sway) scales the result.

Sizes [calc]: Flak 38 (recoil 1, actuator 1.4375, 4 settle shots): shot 1 0; shot 2 +0.83° up; shot 3 −0.23°;
shot 4 +0.03°; then ±0.17° sideways and ±0.09° vertical. At 40 cells +0.83° lifts the shell 0.58 cells, from height
~0.65 to ~1.2, over a standing human (CE height 1.0) [calc]. 155 mm direct (recoil 0.25, actuator 2, 3 settle
shots): shot 2 +0.18°, shot 3 −0.05°, vibration ±0.03°.

### 1.7 Aim modes

| Mode | Aim time | Sway | Other |
|---|---|---|---|
| AimedShot (default for 23 guns with fire modes; `aiAimMode`) | + lerp(30, 240, d/100) ticks once per burst | × max(0, 1 − AimingAccuracy) / max(1, sights) | — |
| Snapshot | none | full | — |
| SuppressFire | none | full | aims over cover (target band doubled above cover); repeat-shot warm-up shortened to 10% |
| No fire-mode comp (33 guns) | none | full | — |

[code: `Verb_ShootCE.ShouldAim`, `SwayAmplitude`, `WarmupComplete`, `RecalculateWarmupTicks`,
`Verb_LaunchProjectileCE.GetTargetHeight`]. Phase 4 built the aim time without CE; the sway effect is phase 5.

### 1.8 Turret versus pawn

- Shooter = gunner or turret (above); unmanned turrets read `ShootingAccuracyTurret` (vanilla default 0.96) and the
  building's `AimingAccuracy` (stat default 1.0).
- The aimed-shot time is added to the turret's warm-up counter (a pawn gets a new stance).
- No bipod, no movement penalty, no stance; suppression of a gunner exists in CE but AMC makes 37 turrets immune and
  the design turns it off without CE.
- AMC-only: barrel-heading anchor, mounted recoil, clamp, inertial traverse, barrel-tip launch at `barrelHeight`.
- The verb tracks how much the gun turned between bursts (`lastRecoilDeg` and heading change) to shorten the next
  warm-up ("faster repeat shots", CE setting on by default); phase 4 recorded the kernel's equivalent (TODO 66).

### 1.9 AMC's accuracy settings and multipliers: what they scale

| Setting | Scales | Reaches the shot? |
|---|---|---|
| Sway slider / `swayReduction` / FCS `swayMultiplier` | sway added in `GetSwayVec` | yes |
| Recoil slider / `recoilReduction` / FCS `recoilMultiplier` | recoil added in `GetRecoilVec` (AMC's model) | yes |
| Spread slider / `spreadReduction` / FCS `spreadMultiplier` | `spreadDegrees` and `swayDegrees` in the one-argument report | **tooltip only** (finding 3) |
| FCS `aimTimeMultiplier` | warm-up at its start (not the aimed-shot time, TODO 84) | yes |
| FCS `trackingAbility` | mid-burst tracking (re-aim and re-estimate every shot) | yes |
| FCS `cooldownMultiplier` | pause between bursts (phase 4) | yes |

FCS items: Basic 0.85 / 0.90 / 0.85 / 0.95; Advanced 0.50 / 0.60 / 0.50 / 0.75, tracking; Spacer 0.15 / 0.25 / 0.15 / 0.50,
tracking (sway / recoil / spread / aim time; `Common/Defs/ThingDefs_Items/Items_FCS.xml`) [code]. The FCS item goes in
the 7 unmanned turrets with `CompProperties_TurretFCS`.

### Worked examples (day, clear, standing human target)

**Flak 38, Shooting-10 gunner, AimedShot, 40 cells, burst of 8 at 24 ticks.** Warm-up 30 ticks, then 114 aiming
ticks. Shot 1: sway 0, recoil 0, spread ≤0.03 cells, heading = barrel on the target's centre, elevation for aim height
0.65 at a distance drawn in 35.2–44.8 → passes the target at height 0.59–0.70: hits. Shot 2: +0.83° jolt → about 1.2
high at the target: over a standing human (it flies on until it reaches the ground about 85 cells out [calc]).
Shot 3: −0.23° → about 0.49. Shots 4–8: within ±0.12 cells sideways and ±0.06 vertical [calc]. Snapshot instead: no
aiming time, plus a sway of up to ±1.26 cells sideways and ±0.31 cells vertical, slowly wandering.

**155 mm GCT direct, Shooting-10 gunner, AimedShot, 100 cells.** Warm-up 2 s plus 240 aiming ticks. Sway 0; recoil
shot 2 +0.18° (0.31 cells high at 100); spread up to 0.44 cells; range error ±1.2 cells (negligible for direct fire).
A miss is decided by the 5.5-cell blast, not by the shot.

### What the analogue needs from this

Requirements of the design ("with zero sway and recoil the cone equals ShotSpread in degrees; monotonic") fit. To
feel like CE + AMC: deterministic slow sway with AimedShot zeroing it for good gunners; AMC's mounted recoil (first
shot clean, one jolt, small vibration); spread as a disc; barrel-anchored heading. Visibility, lead and circular
error are almost invisible for AMC turrets in CE mode today; reproducing them would make the analogue less like CE.

---

## 2. Flight and hitting

### What the player sees

Direct-fire shells fly almost flat and very fast (165-speed: a quarter of a second to 40 cells) and carry on past a
missed target until they reach the ground or hit something. Low walls and sandbags stop shots aimed at pawns crouched
behind them, but not shots that pass above them. Trees sometimes catch a shot. Friends stand in danger only if they
are in the line beyond the first fifth of the distance.

### Inputs and rules

- **Trajectory.** AMC projectiles without a `trajectoryWorker` use CE's default "lerped" flight: horizontal position
  moves linearly from origin to a destination; height follows h(t) = shot height + v sin(angle) t − ½ g t², with
  g = 9.8 × `gravityFactor` / 5 cells/s² (1.96 for gravity factor 1). The destination is where that arc meets the
  ground, so the flight time is the time to fall to height 0 (`LerpedTrajectoryWorker`, `BaseTrajectoryWorker`) [code].
  Lerped flight never loses speed, damage or penetration; only `BallisticsTrajectoryWorker` projectiles (AMC's guided
  round) slow down by drag and lose damage with the square of the speed lost and sharp penetration with the speed lost
  (`ProjectileCE.RemainingKineticEnergyPct` / `RemainingSpeedPct`) [code].
- **Each tick** the projectile moves; if it does not fly overhead it tests every cell crossed this tick, nearest first
  (`CheckForCollisionBetween`, `CheckCellForCollision`) [code]:
  1. Interceptor shields (`CompProjectileInterceptor`) first, for every projectile (ground projectiles need
     `interceptGroundProjectiles`, overhead ones `interceptAirProjectiles`; non-hostile launchers pass unless the
     shield intercepts non-hostile fire).
  2. A cell is skipped if its highest cover is lower than the projectile's height on both ends of the step, unless a
     walking pawn is mid-step next to it.
  3. Candidates: things in the cell that are pawns or have fillage, plus pawns in a 7×3 (or 3×7) window around it.
  4. A candidate is skipped if it is the launcher or the pawn on the launcher's cell, or if it is closer to the origin
     than `minCollisionDistance` and is not the intended target. `minCollisionDistance` = min(1.5, 0.75 × d) for
     targets within 7.5 cells, else 0.2 × d (`GetMinCollisionDistance`) [code]. So nothing in the first 20% of a
     long shot (8 cells of a 40-cell shot) is hit except the target.
  5. A hit needs the step's segment to cross the candidate's 3D box. Boxes: a pawn is 0.5 cells wide (humanlike,
     CE's `BoundsInjector.ForPawn`) and as tall as its body (human 1.0), standing on any cover in its cell; lying or
     downed pawns are wider and much lower; buildings fill their footprint up to `fillPercent` (walls and other
     full-fillage things 2.0) (`CollisionVertical`, `CE_Utility.GetBoundsFor`) [code].
  6. Plants: a box hit counts only with chance `fillPercent` × (distance from origin / 40) × the projectile's
     `AccuracyFactor` (accuracy factor × sway amplitude × 0.75 × (shot number + 1), capped at 3.5 for AMC turrets) [code].
     With aimed sway 0 that is 0: aimed turret shots pass through trees [calc].
  7. Above height 2, roofed cells are solid between height 2 and the roof's thickness (thin 0.1, thick and natural
     more) (`TryCollideWithRoof`) [code].
  8. If nothing in the crossed cells was hit, the intended target pawn alone is tested again by its drawn position.
- **End of flight** (lerped time up, or height ≤ 0): if the landing cell holds cover or a pawn taller than the
  projectile, those are tested; otherwise the projectile hits the ground there (`ImpactSomething`) [code].
- **Aim height** for a pawn target: the band from 45% to 85% of its height by default (centre 0.65 for a standing
  human); player turrets can be told to aim at head (85–100%) or legs (0–45%); with "automatic" targeting or a
  non-player shooter and a humanlike target, CE picks the band whose armour the round can beat. If the target is
  behind cover, the band is raised above the cover; with SuppressFire or `ignorePartialLoSBlocker` (set on AMC guns)
  a fully covered target is aimed at up to twice the cover height. `aimHeightOffset` is added; capped at 2 when
  roofed (`GetTargetHeight`) [code].
- **What is hit and where.** A pawn hit gets a body region from the hit height (below 45%: bottom, below 85%: middle,
  else top) (`CollisionVertical.GetCollisionBodyHeight`) [code].

### Turret-specific

Muzzle height = AMC `barrelHeight` (Flak 38 1.1, 155 mm 2.1), not the building's 0.7 fill; line-of-sight tests cap it
just under 2 so walls still block (`Shared/HarmonyPatches.cs` ~1774-1840) [code]. Shots leave from the barrel tip.
A turret firing with a muzzle above 2 can hit roofs it passes under [inferred].

### Worked examples [calc]

- Flak 38, 40 cells, muzzle 1.1, aim 0.65: elevation −0.56°, 14.5 ticks to the target (24 in vanilla's unit), reaches
  the ground about 85 cells out. A sandbag line (vanilla fill 0.55; CE does not patch it) 4 cells in front of the
  target is passed at height ~0.70:
  not hit. A colonist standing in the line at 20 cells is struck (the shell is at ~0.9, inside his 0–1 box); one at 6
  cells is not (inside the 8-cell exclusion).
- 155 mm direct, 100 cells, muzzle 2.1: elevation −0.53°, 44 ticks to the target, ground at ~130 cells.

### What a flat 2D flight must imitate, and what it can drop

Keep: speed in CE's unit (cells/second); shots that go on past a miss; cover and pawns along the line, judged by
whether the shot passes above them (a height profile that falls linearly from muzzle height to aim height); the
"first 20% of the distance is safe" rule instead of vanilla's 5-to-12-cell ramp; walls stop everything; no
faction-based friendly-fire reduction. Can drop: the 3D box geometry (an equivalent is "hit if the shot's height at
that cell is below the thing's height"), drag, gravity on direct fire (under 0.06 cells at 40 cells), roofs for flat
fire, the tree formula (it is 0 for aimed AMC fire).

---

## 3. Armour penetration and damage

### What the player sees

A round either goes through armour (losing damage in proportion to the armour it spent), or is stopped and
turns into a blunt blow. Big AP rounds go through anything a person can wear. Fragments bounce off good armour.
Buildings ignore penetration and only feel damage.

### Inputs

Projectile `damageDef`, `damageAmountBase`, `armorPenetrationSharp` (mm RHA, used when the damage def's armour
category is Sharp), `armorPenetrationBlunt` (MPa, used for Blunt; CE re-categorises vanilla `Bomb` as Blunt);
`secondaryDamage`; target's apparel `ArmorRating_Sharp` / `ArmorRating_Blunt` (CE's units: mm and MPa), natural armour
on parts in the `CoveredByNaturalArmor` group, and CE's body-part density (`BodyPartSharpArmor` = 20 × 0.011 = 0.22 mm
for flesh, 4 mm for mechanoids; `BodyPartBluntArmor` 0.72 MPa / 2 MPa, × health scale) [code].

### Steps for a pawn (CE)

1. The hit's penetration P and damage D come from the projectile (P scaled by the gun's
   `RangedWeapon_ArmorPenetrationMultiplier`; ballistic rounds also by speed or energy left) [code].
2. For each worn apparel layer covering the part, outermost first (`ArmorUtilityCE.GetAfterArmorDamage`), with
   armour A [code]:
   - **Sharp, P ≥ A**: D becomes D × (P − A) / P; P becomes P − A.
   - **Sharp, P < A**: deflected. The hit becomes a blunt one: blunt penetration = the projectile's
     `armorPenetrationBlunt` × (sharp penetration left / original); blunt damage = ∛(blunt pen × 10000) / 10, × (this
     hit's damage / the def's base damage). It is tested against the same layer again, now as blunt.
   - **Blunt**: D × (P − A) / P if P > A, else 0 (stopped).
   - The armour piece itself takes damage (soft armour at least 20% of D; hard armour about half of the absorbed
     part, none if a blunt round has less than half the armour's rating).
3. Then the body: natural armour on covered parts as above, and after each layer P is reduced by the part density.
4. **Partial penetration**: if a sharp round lost damage on the way but got through, the pawn also takes a separate
   blunt hit on the outer part, sized as in deflection from the fraction of penetration lost [code].
5. Damage then goes through vanilla's injury code (body part, bleeding, destruction).
6. **Secondary damage**: after each body-part application, each `secondaryDamage` entry (until one fails its `chance`)
   is applied as its own hit: explosive defs get penetration 0.8 × amount, sharp ones the primary hit's penetration,
   others 0 (`SecondaryDamage.GetDinfo`, `Harmony_DamageWorker_AddInjury_ApplyDamageToPart`). On non-pawns it is
   applied once by `BulletCE.Impact` [code].

### Buildings

No armour step: a building takes D × the damage def's `buildingDamageFactor` × `buildingDamageFactorImpassable`
(walls) or `…Passable`, × the building's own `damageMultipliers` [code for the factors CE reads in
`Harmony_DamageWorker_Apply`; vanilla's application inferred]. Relevant factors: CE sets `Bullet` 0.25 and its
`Fragment` 0.125; vanilla `Bomb` ×4 on impassable, ×2 on passable buildings; AMC turrets add Bullet 0.5, Bomb 0.7,
Fragment 0.2, Flame 1 (`TurretBuilding_Base.xml`) [code]. A 42-damage APDS hit: 10.5 on a wall, 5.25 on an AMC turret.

### Which projectile class deals hit damage

| Class (AMC count) | Hit damage | Explosion |
|---|---|---|
| `BulletCE` (29) | yes, then secondary damage | `CompExplosiveCE` if present (APHE, SAP) |
| `ProjectileCE_Explosive` (50) | **none** | own `explosionRadius` > 0 and/or `CompExplosiveCE` |
| `ProjectileCE_Airburst` (8) | none | none (fragments only, section 6) |

So HE shells hurt only through their blast and fragments; a 155 mm HE hitting a pawn moves its burst point to the pawn
(`ProjectileCE_Explosive.Impact`) [code]. Finding 4 lists the three with neither.

### Representative AMC rounds against representative targets [calc, from the rules above]

Targets: an unarmoured human torso; a torso in power armour (CE: 20 mm / 45 MPa, `ApparelArmorPowerBase`, the same
numbers as CE's centipede natural armour). Last column: the vanilla armour penetration if the design's constant
(sharp mm × 0.05) is used.

| Round | Damage, sharp pen, blunt pen | Unarmoured | Power armour (20 mm / 45 MPa) | Vanilla AP at ×0.05 |
|---|---|---|---|---|
| `Fragment_Small` | 12, 2 mm, 14.4 MPa | 12 | deflected → 5.2 blunt at 14 MPa → **0** | 0.10 |
| `Fragment_Large` | 34, 4.5, 122.5 | 34 | deflected → **6.8** blunt | 0.23 |
| `Airburst_Fragment` (AMC) | 40, 10.5, 40.5 | 40 | deflected → **0** | 0.53 |
| `Airburst_Fragment_Large` | 85, 20.5, 80.5 | 85 | 2.1 sharp + 3.8 blunt | 1.03 |
| 20×102 Vulcan AP | 44, 30, 1029 | 44 | 14.7 sharp (33%) + 15.0 blunt | 1.50 |
| 20×139 APDS (Marder) | 42, 57, 1307 | 42 | 27.3 (65%) + 8.5 blunt | 2.85 |
| 30×165 APDS (BMP-2) | 69, 82, 3813 | 69 | 52.2 (76%) + 10.6 | 4.10 |
| 40×365 AP | 123, 94, 10185 | 123 | 96.8 (79%) + 15.1 | 4.70 |
| 57 mm APDS | 157, 177, 21101 | 157 | 139.3 (89%) + 11.7 | 8.85 |
| 88 mm APHE (hit part) | 570, 230, 101600 | 570 | 520 (91%) + 18.7, then an 855 blast | 11.50 |
| 105 mm APFSDS | 182, 408, 80235 | 182 | 173 (95%) + 9.6 | 20.40 |

Blasts (Bomb, blunt; section 4): 155 mm HE at its centre 549 damage at 220 MPa → 436 through power armour; at 5 cells
137 at 55 MPa → 25; 20×139 HE (16 at 6.4 MPa) → 0 through power armour, 16 unarmoured.

AMC's gun shields compare only sharp penetration with their plate (section 9): a 10 mm plate stops fragments,
airburst fragments and the Vulcan's 30 mm only if below 10 (no: 30 > 10 passes with 20 left); a 20 mm plate stops
fragments and `Airburst_Fragment_Large` (20.5, barely through).

**How this sits on vanilla's scale.** Vanilla armour: effective = max(armour − AP, 0); a roll below half of it
deflects, below it halves the damage (sharp turns blunt), else full (`Verse.ArmorUtility.ApplyArmor`) [code]. Vanilla
power armour is 1.06 sharp / 0.45 blunt. With ×0.05 every AMC AP round from 21 mm up (≥1.06) ignores all vanilla armour
entirely, and fragments (0.10–0.23) are stopped by power armour 42–48% of the time and halved another 42–48%, never
reduced proportionally. CE's behaviour is continuous (damage × fraction of penetration left) where vanilla's is three
outcomes. Blunt MPa has no constant in the design (open question).

### What the analogue must decide

A sharp constant alone leaves blasts and deflections unscaled; CE's proportional loss and the "deflected into a
blunt blow" rule are what make fragments harmless to armour and big rounds lethal to everything.

---

## 4. Explosions

### What the player sees

HE shells burst where they land or where they hit a pawn, wall or turret. Damage is full within 1.5 cells and falls
quickly; walls shield what is behind them. Several shells landing together can merge into one bigger blast.

### Two sources [code]

- **The projectile's own radius** (`explosionRadius` > 0 on the projectile def): an explosion with the projectile's
  damage def and damage (`DamageAmount`; for lerped projectiles the full `damageAmountBase`), penetration
  0.4 × `damageAmountBase` (CE's `GetExplosionArmorPenetration`), the projectile's falloff flag (on for everything
  deriving from CE's `BaseBulletCE`), `applyDamageToExplosionCellsNeighbors`, fire chance, spawns. Fragments are thrown
  by the projectile's `CompFragments` only when it has no `CompExplosiveCE`.
- **`CompProperties_ExplosiveCE`** (12 AMC rounds: APHE, SAP, HEAT): a second, separate explosion with the comp's
  `damageAmountBase`, `explosiveDamageType`, `explosiveRadius` (default 1.9), penetration 0.4 × the comp's damage; it
  throws the parent's fragments. A round with both (76 mm SAP: radius 0.5 and a radius-1 comp) explodes twice.
- Order on impact (`ProjectileCE.Impact`): `BulletCE` hit damage first (if a bullet), then fragments (no comp), then
  the radius explosion, then the comp explosion; suppression and danger notices around; the projectile is destroyed.

### Damage at a cell [code]

- Cells hit: every cell within the radius in line of sight of the centre (walls and full cover block), plus, with
  `applyDamageToExplosionCellsNeighbors`, the buildings bordering those cells. If the burst is on a wall, the
  shooter's side counts (cells must see one of the two neighbours facing the incoming direction). A burst at height
  ≥ 2 (air) instead hits unroofed cells, or cells in sight if its own cell is unroofed (`ExplosionCE.ExplosionCellsToHit`).
- Damage = round(damage × F(distance)), at least 1; penetration = max(0.3 × damage, given penetration) × F(distance)
  (CE settings `ExplosionFalloffFactor` and `ExplosionPenMultiplier`, both 1 by default, scale the distance and both
  values). F is CE's default curve: 1.0 to 1.5 cells, 0.5 at 2.5, 0.25 at 5, 0.10 at 8, 0.05 at 12+ (linear between)
  (`Defs/GameSetupSteps/ExplosiveCurveSetup.xml`); a projectile may set `explosionFalloffCurve` (AMC sets none).
- Each thing is damaged once per explosion; pawns through the armour steps of section 3 (Bomb is blunt; no cover
  reduction beyond line of sight); buildings through section 3's building factors (Bomb ×4 walls, ×2 passable, AMC
  turret 0.7).
- **Merging** (CE setting on by default): an explosion within 3 cells and 3 ticks of another of the same damage def,
  falloff, height side, spawns, weapon and projectile merges with it: damage is summed, penetrations summed (each at
  least 0.3 × its damage), radius the larger (`ExplosionCE.MergeWith`). A 6-shell salvo landing together hits as one
  much bigger blast.

### Examples [calc]

| Round | Radius | Centre (≤1.5) | 2.5 cells | 4 | 5 | Edge |
|---|---|---|---|---|---|---|
| 155 mm HE, 549 Bomb | 5.5 | 549 / 220 MPa | 274 / 110 | 192 / 77 | 137 / 55 | 124 / 49 |
| 76 mm HE, 132 | 2.5 | 132 / 53 | 66 / 26 (edge) | | | |
| 600 mm Karl-Gerät, 3870 BombSuper | 16 | 3870 / 1548 | 1935 | 1354 | 968 | 194 / 77 |
| vanilla falloff, 155 mm | 5.5 | 429 at 1.5 | 349 | 230 | 150 | 110 |

On a wall the 155 mm centre is 2196 (×4); on an AMC turret 768 (×2 × 0.7).

### AMC on top [code]

- **Damage radius** (`AbsolutelyMoreCannons.ProjectilePropertiesCE.damageRadius`, on the two airburst fragment defs):
  when the projectile's `explosionRadius` ≤ 0, every impact of that projectile (ground or thing, after the hit damage)
  makes a silent, invisible explosion of that radius with the projectile's damage def and damage and penetration
  0.4 × base damage, falloff on (`Shared/HarmonyPatches_DamageRadius.cs:21`). `Airburst_Fragment`: radius 2, 40
  damage; `Airburst_Fragment_Large`: radius 4, 85.
- **Nuclear** (`NuclearDetonationExtension`, one shell): on impact, after CE's own BombSuper blast (radius 50, 50000),
  starts AMC's four-zone timeline (`Shared/HarmonyPatches_NuclearDetonation.cs`); phase 4 made it work on the kernel's
  impact.
- Ground decals (craters, soot) and impact effects are visual (phase 4).

### What the analogue must keep

CE's absolute-distance falloff for damage and penetration (vanilla's linear-to-20% gives the 155 mm 1.6× more damage
at 4 cells and the Karl-Gerät 4× more at its edge), line-of-sight blocking (vanilla has it), merging of simultaneous
bursts (or accept the difference), and "HE shells do no hit damage".

---

## 5. Fragments and secondary damage

### What the player sees

A shell burst throws a spray of small projectiles. On AMC's guns two patterns exist: most "flat" sprays race low
across the ground for tens of cells; "downward" sprays only hit what is in the burst cell.

### Rules [code]

- **Count and kind**: `CompProperties_Fragments.fragments` (def and count; scaled by a factor of 1 for shells). AMC
  uses CE's `Fragment_Large` (34 damage, 4.5 mm, 122.5 MPa, speed 60, gravity factor 5) and `Fragment_Small` (12, 2 mm,
  14.4 MPa, speed 40, gravity factor 5); both `alwaysFreeIntercept` and lerped (no loss with distance). Counts:
  1+1 on 20–30 mm HE, 2+1 on 37–40 mm, 7–21 Large on 75–106 mm, 27–40 Large plus 1–7 Small on 100–203 mm, 40+80 on the
  nuclear shell, 10–14 + 80 on the Karl-Gerät.
- **Directions**: azimuth uniform over 360° (`fragXZAngleRange` default 0~360, offset by the shell's heading).
  Elevation: drawn so that its sine is uniform between the sines of `fragAngleRange` min and max (default 0.5~5°); if
  the range is the default and the shell bursts above height 0.1, the minimum becomes −30° × burst height.
- **Origin**: the burst point at its height (at least 0.001); speed = def speed × `fragSpeedFactor` (1); launched by the
  shell's shooter, can hit the shooter (`canTargetSelf`), no minimum collision distance. Spawned in groups of a tenth
  of the count per rendered frame.
- Fragments then fly and collide like any projectile (section 2), with full hit damage on what they hit (they are
  `BulletCE`), Fragment damage def (`buildingDamageFactor` 0.125; AMC turrets × 0.2).

AMC's angle ranges (script tally of the 47 fragment comps): −90~−10 on 21 (75 mm leIG and Pak 40, 88, 90, 100 BS-3,
105 and 106 HEAT, 122, 128, 150 sIG, 152, 155, 600 mm), 0~10 on 15 (76 HE and guided, 100 M1953, 120, 127 SKC/34 and
Type C, 127 Mark 16 indirect, 150 KC/36, 203 mm), default (0.5~5°) on 11 (20–40 mm HE, 127 Mark 16 direct, 76 mm
indirect HE and guided, nuclear).

### How far they matter [calc]

Range on flat ground = v² / g × sin(2θ) with g = 9.8 cells/s² (gravity factor 5):

| Kind | Default 0.5~5° | 0~10° | −90~−10° from the ground | −90~−10° from height 1 (burst on a pawn) |
|---|---|---|---|---|
| Large (60) | 6–64 cells | 0–126 | ~0 (burst cell) | 0–5.7 cells |
| Small (40) | 3–28 | 0–56 | ~0 | 0–5.7 |

A downward fragment from a ground burst ends its flight at once in the burst cell; anything standing in that cell
whose box contains its start is hit (`ImpactSomething`): a pawn struck directly by a 155 mm HE can take the 549 blast
plus up to 47 fragment hits [inferred from the collision rules; not counted in game]. Flat sprays endanger anyone in
the open for tens of cells (each fragment hits the first box it crosses).

### Secondary damage [code]

`secondaryDamage` entries (def, amount, `chance` 1 by default) are applied after a `BulletCE` hit as described in
section 3, step 6: once per body part hit on pawns, once on other things; not when a CE shield apparel absorbed the
hit. AMC uses `Flame_Secondary` 22 (Vulcan incendiary), 26 (20×138 AP, never applied, finding 4), `Bomb_Secondary` 31
(Vulcan HE), 1574 (150 mm KC36 APHE) and 2555 (203 mm SKC34 APHE; both never applied, finding 4). `Bomb_Secondary` is a
blunt, explosive def that cannot fragment parts and does not harm deeper layers; as an explosive it penetrates
0.8 × amount (25 MPa for the Vulcan HE's 31). Interceptor shields also take secondary damage (`CheckIntercept`).

### What the analogue must keep

Fragment counts and kinds, flat versus downward behaviour (flat: real projectiles low over the ground; downward:
damage to the burst cell), full damage at any distance, friendly fragments.

---

## 6. Airburst (AMC's own, on CE)

8 shells use `AbsolutelyMoreCannons.ProjectileCE_Airburst` with `CompProperties_AirburstFragments` and
`AirburstExtension` (`Shared/ProjectileCE_Airburst.cs`, `Shared/CompAirburstFragments.cs`) [code].

### When it triggers

Each tick before CE's own movement, once the shell has flown `armingTicks`:

- **Altitude** (the 4 indirect airburst shells: `armingTicks` 60, `burstAltitude` 15): bursts when its height is at or
  below 15 and it is descending (in practice: after 20 flight ticks, because a lerped shell keeps its launch velocity
  in its `velocity` field) (`ProjectileCE_Airburst.cs:58`).
- **Flak / proximity** (the 4 direct ones: arming 1 or 12 ticks, `proximityRadius` 5 or 6): bursts when the intended
  target (alive, not downed, hostile) is within the radius horizontally, or any non-downed hostile pawn is within it
  (`:67`). Height is not checked. The 76 mm direct also aims 1.4 above the target (`aimHeightOffset`).
- If the fuse never triggers, the shell impacts normally and does nothing (finding 10).

### What it launches

On burst: sound, flash, smoke cone (direct) or ring (indirect) at the shell's drawn position; then fragments from the
shell's exact 3D position, in a cone around its actual flight direction (last tick's displacement):

| Shell | Fragments | Pitch / yaw around the flight line |
|---|---|---|
| 76 mm direct | 20 `Airburst_Fragment` + 20 `Fragment_Small` | −20~−1 / ±25, elliptical, polar sampling |
| 122 mm, 152 mm direct | 30 / 40 Airburst + 30 / 40 Small | −20~−1 / ±30, elliptical, polar |
| 203 mm direct | 40 `Airburst_Fragment_Large` + 40 Small | −20~−1 / ±35, rectangular |
| 76 / 122 / 152 / 203 mm indirect | 35 / 45 / 60 / 70 Airburst(-Large) + 20 / 30 / 40 / 30 Small | −25~25 (76: −18~18) / ±35 (76: ±18) |

Each fragment: `minCollisionDistance` 0.5, speed = its def's (Airburst 160, Small 40) unless the spec sets one,
launched at the burst height. The spec fields `explosionRadius`, `damageAmountBase` and penetration overrides act only
when the fragment's class is `ProjectileCE_AMCFragment`, which no def uses, so the 76/122/152 mm specs' `explosionRadius`
1 is inert (`CompAirburstFragments.cs:571`); the fragments' AMC `damageRadius` (2 or 4) applies instead on every
fragment impact [code].

### Sizes [calc, geometry only]

Direct 76 mm bursting 5 cells short of a pawn at height ~1.4: fragments pitched 1–20° below the line reach the ground
4–80 cells ahead, so the cone of ±25° covers the target zone and well beyond; each `Airburst_Fragment` that lands also
deals its radius-2 blast (40 at ≤1.5 cells, 20 at 2.5). Indirect bursting at height 15 while falling at ~70°: the cone
(±25° pitch) meets the ground from about 1 cell behind to about 15 cells beyond the point below the burst, which itself
is ~5 cells short of the aim point, and about ±10 cells to the sides.

Without CE the burst is switched off (`Backend.IsCE` check at `ProjectileCE_Airburst.cs:37`) and the shell lands as a
plain explosive (TODO 68).

---

## 7. Guided and VLS missiles

One gun: the OTO Melara 76/62C's `Bullet_76mmOtomelaraC_Guided` (direct) and `…_indirect_Guided`, both
`ProjectileCE_Explosive` with AMC's `ProjectilePropertiesCE` and `trajectoryWorker`
`AbsolutelyMoreCannons.VLSTrajectoryWorker` (`BackendCE/TrajectoryWorkers.cs`); `homingAcceleration` 0.15,
`retargetRadius` 20, `guidanceOnDescending` true, `guidanceDelay` 1 s (direct) / 4 s (indirect), gravity factor 5, Bomb
100, radius 0.5 with neighbours, 5 small fragments. No AMC def sets `vlsLaunchAngle`, `speedGain` or `fuelTicks`, and
the other two worker classes (`DelayedSmartRocketTrajectoryWorker`, `DelayedHomingTrajectoryWorker`) are named by no
def [code].

### Behaviour [code]

- **Launch**: the gun's normal shot (direct: flat solution at 168; indirect: mortar verb, charges 30–90, high arc;
  the gun's `TurretChargeBoostExtension` raises the charge by one).
- **Flight**: the worker derives from CE's ballistic worker, so the shell is simulated tick by tick with drag
  (negligible with the default diameter and mass) and gravity per *height* (9.8 × 5 / 1.75 = 28 height units/s²).
  Indirect: while guidance is off and the shell flies overhead it follows the lerped arc exactly
  (`TrajectoryWorkers.cs:37`); guidance turns on once `guidanceDelay` has passed **and** the shell is descending; from
  then it moves ballistically and steers.
- **Steering**: each tick the velocity is rotated toward the target's drawn position at the verb's aim height by at
  most `homingAcceleration` radians (0.15 rad = 8.6° per tick), keeping speed; no steering once the target is behind
  it. At 2.8 cells/tick the turning radius is about 19 cells.
- **Direct round**: it does not fly overhead, so it is ballistic and steering **from its first tick**; the delay and
  the descending condition do nothing (finding 9).
- **Retarget**: if the target is destroyed, dead or downed, it looks within 20 cells of the old target for the
  nearest hostile non-downed pawn, turret, or faction-owned building and switches to it; if none, it stops steering
  and falls.
- **Hit and miss**: the indirect round keeps CE's overhead rules (no mid-flight collision, lands when its height
  reaches 0, then the landing cell's pawn or cover); the direct one collides along its path like any shell. A
  steered-out round that loses its target falls ballistically and bursts where it lands.
- "Top attack" in practice: the indirect round comes down almost vertically on the target's cell.

### Examples [calc]

Direct guided at a walking raider 60 cells away: steers onto him from the first tick; a 1-cell aim error is corrected
within a few ticks; damage 100 Bomb at ≤1.5 cells (40 MPa) plus 5 small fragments. Indirect guided at 100 cells
(charge 40 → +1 = 50): flies the high arc for ~10 s, guidance on after 4 s once it starts falling, then lands on the
target even if it walked several cells; if the target died, on the nearest hostile within 20 cells.

---

## 8. Turret traverse

### CE [code]

`NonSnapTurretExtension.speed` is degrees per tick (2 → 120°/s; 0.4 → 24°/s). Every tick the turret is active and
manned, the top turns toward the current target's centre by the smaller of speed and the remaining angle. The warm-up
counter is held at its last tick while more than `speed` degrees remain, so the burst starts only once the barrel is
on target. During a burst the shot direction (in CE without AMC) is the direction to the aim point, so a lagging top
does not deflect shots. `preferedAngleRange`, `angleWeightMultiplier`, `minAngleWeight` bias target choice toward
small turns (`NonSnapTurretExtension.TweakWeight`, used by `NonSnapAttackTargetFinder`).

### AMC on top [code]

- **Inertial traverse** (`Shared/TurretTrackingUtility.cs`): angular acceleration a = 0.15 × actuatorStrength /
  turretHeadWeight °/tick² (minimum 0.002); the head accelerates toward `speed` and brakes so that it stops on target
  (desired speed = min(speed, √(2 a × remaining))); without a target it coasts to a stop. It does not turn during a
  burst unless the turret tracks mid-burst (`:142`). Warm-up is held while the remaining angle exceeds
  min(speed, max(0.25°, 3a)) (`:252-255`).
- Head weight default by footprint: 1.5 (2×2), 3 (3×3), 6 (4×4), 10 (5×5 and more); actuator as in 1.6.
- The shot heading is the barrel heading (finding 1); the muzzle flash, smoke and shot all use it.
- **Clamp** (`TurretClampingExtension`): limits a shot's deviation from the barrel, section 1 step 8; it is not a
  firing arc.
- **Fire arc** (`CompProperties_FireArc`, on the 100 mm BS-3 only: span 30–180°, at most 90° from the building's
  facing): acts only when CE's "arc of fire" setting is on, which is off by default; then a target outside the arc is
  dropped (`Building_TurretGunCE.Tick`, `CompFireArc.WithinFireArc`).

### Examples [calc]

Flak 38 (a = 0.072 °/tick², top speed 2): reaches top speed in 28 ticks after 28°; a 90° turn takes about 73 ticks
(1.2 s) against CE's linear 45 ticks; a 10° correction about 24 ticks. 155 mm GCT (a = 0.06, speed 0.4): top speed in
7 ticks, a 90° turn about 232 ticks (3.9 s) against 225; 180° about 7.6 s.

---

## 9. Open-top gun shield

### What exists [code]

16 turret defs give their gunner a seat (`seatOffset`) and 15 a shield (`shieldArc` > 0; the 106 mm M40 has a seat
without one): Flak 38 (100°, 0.85, 10 mm), Flak M42 (120°, 1.45, 10), DCA 40 (360°, 0.95, 10), Deacon (360°, 1.2, 12),
M61 Vulcan (360°, 1.75, 10), BS-3 (110°, 1.5, 20), Pak 40 and Pak 44 (100°, 1.1, 20), Flak 41 (110°, 2, 20), leIG 18 and
its indirect form (70°, 0.75, 8), sIG 33 and its indirect form (70°, 0.95, 15), SKC/34 127 mm (140°, 1.5, 20), KC/36 150
mm (100°, 1.5, 30). Design: `docs/archive/superpowers/specs/2026-11-27-open-top-turret-seat-shield-design.md`.

### What a gunner gets with CE, by direction of the shot

The gunner is drawn, aimed at and hit at the seat (rotating with the top); his box runs from `barrelHeight` − his
height up to `barrelHeight` (Flak 38: 0.1–1.1, against a 0.85 shield top). Projectiles crossing the turret's footprint
test him (`OpenTopShield.CheckCell`), but if the turret's own box (fill 0.7) is hit nearer along the shot, the round
hits the turret (`TryHullFirst`) (`Shared/OpenTopShield.cs:42, 58`).

| Shot | Result |
|---|---|
| From inside the arc (angle between the reversed shot and the barrel ≤ arc/2), hitting the gunner's box at or below the shield height | Intercepted: the round impacts the **turret** at that point (turret takes CE damage; HE bursts there). Non-explosive round with sharp penetration above the plate: the gunner also takes the same hit with penetration reduced by the plate, on the body band of the hit height. Otherwise sparks and smoke, no harm (`:84-140`). |
| Inside the arc, above the shield height | Hits the gunner normally (his own armour applies). |
| Outside the arc (sides, rear) | Hits the gunner normally. |
| Low enough to meet the hull first | Hits the turret. |
| Plunging shell | Overhead shells do not collide in flight; they burst on landing and the blast reaches him if the **seat** cell is in it. |
| Explosion near the turret | Judged from the seat cell; the blast damage is reduced by `explosiveProtection` (Flak 38: 0.3). |
| Fragments | Real projectiles: handled like bullets above (the shield, then his armour), no flat reduction. |

With a shield, bullet-type damage on the gunner gets no flat `bulletProtection`, and explosive-type damage gets
`explosiveProtection` only inside a blast (`Shared/HarmonyPatches_EnclosedTurret.cs:319`). A closed-top turret with
a seat (`hidePawnGraphics` true) is covered in its arc at any height. (How suppression of a shielded gunner works now
was not re-checked for this document.) TODO 8 records one
front hit below the shield in about 100 runs (not investigated).

### Examples [calc]

Flak 38 gunner shot from the front by a rifle (CE ~6–7 mm, per the def's comment): sparks, no damage; the Vulcan's
30 mm AP from the front: intercepted, turret hit, gunner hit with 20 mm left (a Shooting-10 human without armour takes
the full 44). From behind: full hit. 155 mm HE landing 2 cells from the Flak 38's seat: 274 blast × 0.7 = 192 on the
gunner.

### For the analogue

The design's "block chance by front arc" can reproduce the table's outcome as: if the shot comes from inside the arc
and would hit the gunner (the share of his box below the shield height, about 75% on the Flak 38), it hits the turret;
a round whose sharp mm exceed the plate also hurts the gunner with the rest. Without CE the shield is off today
(TODO 69).

---

## 10. Casings

Per shot, if the verb's `ejectsCasings` (default true; AMC never sets it) and the gun's `GunDrawExtension` does not set
`DropCasingWhenReload`, and the projectile's `dropsCasings` is true (17 AMC projectiles; 31 false) [code]:

- A casing fleck (`casingMoteDefname`: AMC `Fleck_BigShell` on 36 defs, `Fleck_RifleAmmoCasings_HighCal` on 7) at the
  turret's drawn position, offset by `GunDrawExtension.CasingOffset` rotated with the aim angle, thrown sideways
  (aim angle + 90° + `CasingAngleOffset` ± 20°) at 1.5–2 × `recoilAmount` cells/s, for 1–1.5 / speed seconds, scale
  0.3–0.5, spinning ±150 / recoil °/s. Needs CE's "show casings" setting (on by default) and an unsaturated mote count.
- A casing filth (`casingFilthDefname`) on the turret's cell with 10% chance, if walkable, with CE's "casing filth"
  setting (on by default).

Examples: the Flak 38's shell sets `dropsCasings` true with `Fleck_RifleAmmoCasings_HighCal`: one fleck per shot at
(0, −0.5) from the turret, 1.5–2 cells/s; a filth about every tenth shot. The 155 mm's shells set it false: nothing.

---

## 11. Indirect fire on the same map

### What the player sees

The indirect variant of a gun (AMC's mode swap, `CompProperties_TurretModeSwap` on 26 defs) fires shells in a high arc
that take 6–12 s to land, over walls and hills, at targets it need not see, but not from under a roof and not closer
than its minimum range. With CE + AMC the shells land in a short line along the line of fire rather than in a
circle (finding 1).

### Inputs

Mortar verb `Verb_ShootMortarCE`: `minRange`, `range`, `circularError`, `indirectFirePenalty`, `requireLineOfSight`
false, `stopBurstWithoutLos` false; gun `CompProperties_Charges.chargeSpeeds`; projectile `flyOverhead` true, `speed` 0,
`gravityFactor` 5 (18 of 19 indirect projectiles set it; one sets 4), `soundHitThickRoof`; the shooter's stats as in
section 1; AMC's swap defs (`AMCArtilleryBase`: placeworker "not under roof", mannable, power).

### Steps [code]

1. **Charge**: the smallest charge whose range at 45° (from the muzzle height, g = 9.8 × gravity factor / 5) covers
   the target distance; the shot speed is that charge (`CompCharges.GetChargeBracket`). Range of a charge at 45° is
   about v² / g. The 155 mm's charge 50 reaches 257 cells, so on any normal map it always uses charge 50; the sIG 33
   (30/60/90/120) switches from 30 to 60 at 93 cells. A charge changes **only** the speed and therefore the arc and the
   flight time; damage is the shell's.
2. **Report**: as in section 1, plus a circular miss radius = `circularError` × k, with r = distance / (range of the
   chosen charge, or verb range without charges) and k = 1 − r up to r = 0.5, then 0.5 + (r − 0.5)/2 (so 1 at the
   gun, 0.5 at half range, 0.75 at full range). If the target is more than 75 cells away or the gun has no line of
   sight to it: an indirect shift = `indirectFirePenalty` × distance, and the weather and light shifts become 0.
   An artillery marker on the target replaces the shooter's aiming accuracy, sights, weather and light (marker
   requirement is off in the design) (`Verb_ShootMortarCE.ShiftVecReportFor`, `GetMissRadiusForDist`).
3. **Aim and arc**: as in section 1 steps 3–9, with the high solution: elevation from
   tan θ = (v² + √(v⁴ − g(gR² + 2Δh v²))) / (gR). The shell's landing distance comes from that angle; sway and recoil
   in elevation move the landing point along the line by dR/dθ = 2v² cos 2θ / g per radian.
4. **Flight**: lerped high arc, drawn displaced upward on screen (0.84 × height); no collision on the way except
   interceptor shields that intercept air projectiles (CE's CIWS is off by default and is phase 7). An approach sound
   plays 60 ticks before landing.
5. **Landing** (`ImpactSomething`): on a thick roof the shell is destroyed with its sound and **does not explode**;
   on a thin roof the roof collapses in that cell (unless a full-fillage building stands there) and the shell goes
   on; then the landing cell's pawn or cover taller than the shell is hit, else the ground; then the explosion and
   fragments of sections 4–5.
6. **Friendly fire**: none prevented: blasts and fragments hurt everyone in reach.
7. The turret does not start shooting overhead shells while its own cell is roofed (`TryStartShootSomething`).

### AMC's indirect variants [code]

15 mortar-verb guns (script tally): min range 25 on most (leIG 18: 8; sIG 33: 20; Karl-Gerät: 40; 2A3: 100), verb range
250–30000 (huge values are cross-map), `circularError` 0.5–1, `indirectFirePenalty` 0.075–0.125, warm-up 0.5 s (2A3: 10 s,
U-Msta 3.05 s), bursts 1–6, no fire modes, `TurretClampingExtension` 2°/2° on most. The ShotSpread is 0.005–0.02 and
SwayFactor 0.1–0.9. The verb range enters the range-estimation error: guns with a cross-map range have almost none,
guns with 250 or 300 a lot (below).

### Examples [calc]

**155 mm GCT indirect, Shooting-10 gunner, target 150 cells away, out of sight.** Charge 50; elevation 72°; flight
9.75 s (585 ticks); apex height 118. Circular radius 0.27 + indirect shift 11.25 cells (discarded sideways by finding
1; in CE without AMC it would scatter shells up to ~11 cells to the sides). Range error ±0.07 cells (verb range 23500).
Sway 0.2° sideways → ±0.52 cells; vertical sway 0.05° × 7.2 cells/° → ±0.36 cells in range. AMC recoil (0.5, actuator
1.69): shot 2 jolt +0.38° up → about 2.8 cells short; shot 3 ~0.8 cells long. Result: three shells in a line 3–4 cells
long on the target.

| 155 mm, charge 50 | 30 cells | 60 | 100 | 150 | 200 | 250 |
|---|---|---|---|---|---|---|
| Elevation | 86.6° | 83.2° | 78.5° | 72.1° | 64.4° | 51.6° |
| Flight time | 10.2 s | 10.2 s | 10.0 s | 9.8 s | 9.3 s | 8.1 s |
| Cells per degree of elevation | 8.8 | 8.7 | 8.2 | 7.2 | 5.6 | 2.0 |

**150 mm sIG 33 indirect, Shooting-10 gunner, 150 cells.** Charge 60; elevation 78°; 12 s flight. Verb range 250, so
range error ±13.5 cells, uniform, drawn once per burst; sway 1.8° (no aim modes) → ±4.7 cells sideways, ±0.45° vertical
→ ±5.3 cells in range. Shells land anywhere in a strip about 27 cells long and 9 wide.

### What the analogue needs

Charge choice and the flight times (6–12 s), minimum range, no firing from under a roof, thick-roof duds and thin-roof
collapse, landing-only collision, blast and fragments on landing. Miss pattern: along the line of fire (range error from
`distShift` and elevation errors), almost none sideways. The issue that speed 0 ends kernel flight at once (TODO 18)
goes away once the charge is the speed (TODO 76).

---

## 12. Ammunition items burning (TODO 70)

CE's `AmmoThing` (the class of every AMC ammo def, via CE's `AmmoBase`: 100 hit points, flammability 1) [code]:

- **Damaged but not destroyed** by external violence (fire, bullets, blasts) when the def has a `cookOffProjectile`
  or `detonateProjectile`: the stack queues rounds to cook off: + round(stackLimit × damage / current HP × r), r
  uniform 0–1 (1–2 for `smallVolume` ammo; AMC's are not small).
- **Each tick** while rounds are queued, with chance (queued / stackLimit), one round goes: with a `cookOffProjectile`
  (15 AMC defs) a flash (`cookOffFlashScale`, AMC 25) and the `cookOffSound`, and a real projectile in a random upward
  direction only if CE's "realistic cook-off" setting is **off** (it is on by default, so normally no projectile);
  else, with a `detonateProjectile` (41 AMC defs), a detonation (below) of one round. The stack loses one item; the
  last one destroys it.
- **Destroyed** by the damage: a detonation of the whole stack.
- **Detonation**: with chance clamp(0.75 − (HP ÷ MaxHP)²) — the division is integer, so 0.75 whenever the stack is
  below full health and 0 at full health [code; looks unintended] — an explosion of the `detonateProjectile`'s radius,
  damage def, damage and 0.4 × damage penetration, scaled by (stack count)^(1/3) (clamped 0.1–10) in radius, damage
  and penetration; plus the projectile's fragments (CE copies `CompFragments` / explosive comps from the detonate
  projectile to the ammo def) at scale 1. No projectile flies.
- Haulers never take a stack that is burning or cooking off.

### Examples [calc]

A stack of 25 × 155 mm HE (`Ammo_155mmGCT_HE`, detonate `Bullet_155mmGCT_HE`) destroyed by fire: 75% chance of one blast
of radius 5.5 × 2.92 = 16.1, damage 1603, 641 MPa, plus 47 fragments. Hit by a 40-damage blast at full health: 25 × 40/100
× r → 0–10 rounds queued; each then has a 10–40% chance per tick to go, and each goes as a 75%-likely full single-shell
blast (549, radius 5.5). A stack of 1000 × 20×138 (cook-off projectile) hit by fire: flashes and bangs, no damage
(realistic cook-off on).

AMC's turret magazine cook-off (`CompTurretAmmoCookOff`) is separate and works in both modes (phase 4).

---

## 13. Summary: what an analogue must keep, and what it can drop

| Mechanic | Keep to feel like CE (+ AMC) | Can drop |
|---|---|---|
| Accuracy | Deterministic slow sway (A = (4.5 − handling) × SwayFactor; 286/381-tick periods; vertical ¼); AimedShot multiplies by max(0, 1 − aim) / max(1, sights) and adds lerp(30,240,d/100) ticks; AMC mounted recoil (clean first shot, one jolt, small vibration); spread disc in degrees; heading on the barrel; sway and recoil reductions and FCS multipliers; clamp | Visibility, lead and circular shifts (no effect on AMC turret headings today); the tree formula; CE's own recoil model; spread reduction (tooltip only) — unless the owner wants them to act |
| Flight | CE speed unit (cells/s); flies past a miss to the ground; height profile vs cover/pawn height; first 20% of distance safe; no faction-based friendly-fire reduction; interceptor shields | 3D boxes, drag, gravity on direct fire, roofs for flat fire, 7×3 candidate window |
| Penetration | Proportional loss D × (P − A)/P; deflection into a small blunt blow; fragments harmless against heavy armour; buildings ignore penetration; Bullet 0.25 / Fragment 0.125 / Bomb ×4 walls building factors; AMC turret multipliers; HE shells deal no hit damage | Armour damage details, partial-penetration blunt extra hit, body-part density |
| Explosions | Absolute falloff curve (1.5/2.5/5/8/12 cells: 1/0.5/0.25/0.1/0.05) for damage and penetration; penetration 0.4 × damage (0.3 floor); line-of-sight cells; second explosion from `CompExplosiveCE`; AMC damage radius | Merging (or keep it for salvos), airburst-height cell rule, falloff/pen settings |
| Fragments | Counts and kinds; flat sprays as real projectiles; downward sprays hit the burst cell; full damage at range; hit anyone | Per-frame spawning, shadows |
| Secondary damage | Applied after a bullet hit, per part on pawns, explosive 0.8 × amount penetration | Shield-apparel interplay |
| Airburst | Altitude (≤15 while descending, after arming) and proximity (hostile within radius) fuses; cone around the flight line; airburst fragments' radius blasts; dud when no trigger | Smoke and flash details |
| Guided | Homing turn rate per tick, retarget within radius, indirect: lerped arc until delay and descent, then steering; direct: steering from the start | Drag, draw rotation |
| Traverse | Max turn speed; inertia (a = 0.15 × actuator / weight); warm-up held until aligned; no turning in a burst unless tracking | CE's linear step (AMC overrides it) |
| Gun shield | Arc and height test against the gunner's box (head at barrelHeight); turret takes the hit; plate vs sharp mm; blast from the seat cell with explosiveProtection | CE's exact 3D ray test, sparks |
| Casings | One fleck per shot when `dropsCasings`; filth 10% | Offsets, spin, settings |
| Indirect | Charges (smallest covering; speed only); minimum range; no fire from under a roof; landing-only collision; thick roof dud, thin roof collapse; range-line miss pattern; flight times 6–12 s | Artillery markers, circular/indirect lateral shift (no effect today), cross-map parts (phase 6) |
| Ammo burning | Queue from damage; per-tick cook-off; 75% detonation chance, (stack)^(1/3) scale; fragments | Flash/sound details; the realistic-off projectile path |

---

## Not established

- Every behaviour above is from reading code; none was run in the game for this research. In particular finding 1
  (lateral shifts discarded), finding 3 (spread reduction tooltip-only), finding 4 (no damage from three rounds) and
  finding 10 (airburst dud) should be confirmed with the harness before the planner relies on them.
- The stat values of real colonists (`ShootingAccuracyPawn` and `AimingAccuracy` with capacities, traits and implants)
  were computed from the stat defs, not read in game. Whether vanilla's `StatWorker_ShootingAccuracy` still shapes
  `ShootingAccuracyPawn` under CE (CE's removal patch targets `ThingDef`, not `StatDef`) was not checked.
- `NightVisionEfficiency` of an AMC turret building (unmanned turrets set `NightVisionEfficiency_Weapon` on the gun):
  whether it reaches the building's stat was not traced.
- How CE's `GetDeflectDamageInfo` treats an explosion's damage (its `Weapon` is the gun, not a projectile) for a Sharp
  explosion such as the airburst fragments' radius blast: not traced.
- Vanilla's exact application order of `damageMultipliers` and `buildingDamageFactor*` on buildings: inferred.
- The share of a fragment spray that actually reaches pawns (frame-spread spawning, collision windows): not counted.
- The airburst cone footprints in section 6 are geometry from the angle ranges, not measured.
- CE's merging of AMC salvos (which pairs merge in practice): not observed.
- Whether a CE turret with a muzzle above height 2 under or near roofs hits them in practice: not observed.
- Vanilla `friendlyFireChanceFactor` and the kernel's present collision rules were not studied for this document.

## Open questions for the owner and the planner

1. Should the analogue copy CE + AMC as it is (headings on the barrel, so no visibility, lead or circular scatter), or
   should those errors act without CE? Should the CE mode itself be changed?
2. Spread reduction and the FCS `spreadMultiplier` do nothing to shots with CE: fix in CE mode (CE payload change) and
   build them without CE, or keep them tooltip-only in both?
3. The three AP rounds that do no damage with CE (finding 4): fix the defs (class `BulletCE` or a radius), or keep the
   kernel's different behaviour?
4. Speed unit: should the kernel fly at CE's cells/second (×100/60 of vanilla's unit)?
5. A conversion for blunt MPa (blasts, deflections) to vanilla's 0–200%, next to the sharp constant 0.05; and whether
   the analogue keeps CE's proportional penetration instead of vanilla's three-outcome roll.
6. The airburst dud on a proximity miss (finding 10) and the guided direct round ignoring its delay (finding 9):
   intended?
7. Ammo detonation chance 0.75 below full health (integer division): copy it as CE has it?
8. Explosion merging: reproduce for salvos, or accept separate blasts?
