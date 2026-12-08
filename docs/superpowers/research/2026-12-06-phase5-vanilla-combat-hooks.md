# Phase 5 research: what vanilla RimWorld 1.7 gives the kernel's combat model, and where to hook in

What the game's own combat code (game 1.7.5028 rev893) does from the moment a turret's verb fires to the moment damage lands, which members a kernel class can override or call, and where the kernel stands today. Written for the phase 5 planner.

Paths are repo-relative (`Source/AbsolutelyMoreCannons/...`, `Common/...`, `Standalone/...`, `docs/...`) unless they start with `<RimWorld>`. AMC line numbers are those of commit `161b4d0`. Vanilla code is cited as `Type.Member`; the decompiler's line numbers are not stable and are not given.

Sources: `<RimWorld>/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll` (`Version.txt`: 1.7.5028 rev893), decompiled with ilspycmd: the single types `Verse.Verb`, `Verb_LaunchProjectile`, `Verb_Shoot`, `ShotReport`, `ShootLine`, `ShootTuning`, `VerbProperties`, `VerbUtility`, `Projectile`, `Projectile_Explosive`, `ProjectileProperties`, `ProjectileHitFlags`, `DamageInfo`, `DamageDef`, `DamageWorker`, `DamageWorker_AddInjury`, `ArmorUtility`, `GenExplosion`, `Explosion`, `CoverUtility`, `ShootLeanUtility`, `GenSight`, `Thing`, `ThingDef`, `RimWorld.Bullet`, `Building_Turret`, `Building_TurretGun`, `TurretTop`, `BuildingProperties`, `CompMannable`, `CompExplosive`, `CompProperties_Explosive`, `CompProjectileInterceptor`, `CompProperties_ProjectileInterceptor`, `CompShield`, `FleckMaker`, `FilthMaker`, `StatDefOf`, plus a full-assembly decompile (9,256 files) searched with grep. Core XML under `<RimWorld>/Data/Core/Defs` (this install has only Core there: no DLC data folder). AMC: every file under `Source/AbsolutelyMoreCannons/Standalone/`, the shared files named below, `Standalone/Defs/StandIns/`, `Common/Defs` (parsed with small scripts where a count is given), `docs/TODO.md`, the design and the phase 4 plan's Outcome.

Tags: **[code]** read directly. **[inferred]** reasoned from code paths, not run. Nothing here was run in the game. Combat Extended was not read for this document.

---

## Summary

| Area | What vanilla gives | Kernel today | Hook for phase 5 |
|---|---|---|---|
| Shot | `Verb_LaunchProjectile.TryCastShot`: forced-miss radius, else wild miss / cover miss / hit, decided before launch from `ShotReport` | Own `TryCastShot` (`Verbs/Verb_LaunchProjectileCE.cs:230`) launches straight at the target with `ProjectileHitFlags.All`; no `ShotReport`, no miss | Compute a deviated destination in `TryCastShot` and launch at a cell; keep `intendedTarget` = the target |
| Flight | Straight line origin to destination at `speed/100` cells per tick, parametric on `ticksToImpact`; moves in steps of up to 15 ticks off screen; free intercepts from 5 cells after the origin | Vanilla flight via `ProjectileKernelBase` (`Things/ProjectileKernelBase.cs:27-43`) | `TickInterval` (protected virtual), `ImpactSomething` (protected virtual), `ExactPosition` (public virtual, currently hidden with `new`), `MaxTickIntervalRate` (protected virtual on `Thing`) |
| Impact damage | `Bullet.Impact` builds one `DamageInfo` (amount, AP, flight angle, launcher, weapon def, intended target) | `BulletCE` → `ProjectileCE.DamageHitThing` (`Things/ProjectileCE.cs:196`), a reduced copy of `Bullet.Impact` | Same place; `DamageInfo.SetBodyRegion` for shot height |
| Armour | Pawns only (`ArmorUtility.GetPostArmorDamage`): per layer, `max(armour − AP, 0)` gives deflect chance half of that and halve chance the rest; buildings take raw damage × `buildingDamageFactor*` | AP = vanilla's, which for AMC defs is damage × 0.015 | Set AP on the `DamageInfo` from the converted CE value |
| Explosions | `GenExplosion.DoExplosion` (37 parameters), cells by line of sight from the centre, spread at 1.5 ticks per cell, falloff to 20% at the edge | `Util/GenExplosionCE.cs` passes 20 of them | Pass the missing ones (`direction`, `screenShakeFactor`, `propagationSpeed`, …) |
| Homing | None in vanilla (no class writes `Projectile.destination` after `Launch`) | Stub `Stubs/VLSTrajectoryWorker.cs` | Own flight in `TickInterval`; see section 5 for the trap with `origin` |
| Turret top | `TurretTop.TurretTopTick` snaps to the target every tick; not called during a burst; firing never waits for it | No traverse (`Things/Building_TurretGunCE.cs:25`); shared inertial stepper exists but only the CE backend calls it | Kernel `Tick` override (`Building_TurretGunCE.cs:236`) before and after `base.Tick()` |
| Indirect fire | `flyOverhead`: hit flags None, no intercept but air interceptors, thick roof eats the shell, thin roof collapses; turret under a roof cannot fire; `minRange`, `ForcedMissRadius`, gunner's `MortarMissRadiusFactor` | `Verb_ShootMortarCE` is an empty subclass; 17+ indirect defs have speed 0 and land on the first step (TODO 18) | Per-charge speed needs own flight or per-charge projectile defs (section 7) |
| Casings | No casing fleck or filth in Core; `FleckMaker` / `FleckCreationData` / `FilthMaker.TryMakeFilth` | Stand-in defs exist (`Standalone/Defs/StandIns/Effects.xml`); nothing spawns them | After the launch in `TryCastShot` |
| Ammo burning | `CompExplosive` on items (vanilla mortar shells): wick at a hit-point share, explode when killed | `CompExplosiveCE` is empty (`Comps/CompExplosiveCE.cs`) | A kernel comp on `AmmoThing` (section 10) |

Five facts the planner should know first:

1. **The kernel never misses today.** Its `TryCastShot` launches at `currentTarget` with `ProjectileHitFlags.All`; vanilla's `ImpactSomething` then hits the target thing on arrival whatever the distance (a prone pawn at 4.5+ cells: 50%). Only things met on the way can stop the shot. [code]
2. **A cell-aimed shot does not "hit" a pawn in that cell for sure.** If the kernel's spread model launches at a cell, vanilla's arrival roll gives a standing pawn in that cell `0.5 × bodySize` (clamped 0.1-2), a building `1.5 × fillPercent`. A spread model needs its own decision of "this shot meets this pawn" (launch at the thing, or override `ImpactSomething`). [code]
3. **AMC's `ShootingAccuracyTurret` values are CE-scale and break vanilla's formula.** 10 AMC files set 1.5-2.8; vanilla's shooter factor is `ShootingAccuracyTurret ^ distance`, so a value above 1 grows without bound. Vanilla's `ShotReport` cannot be reused with AMC's numbers as they are. [code; count from grep]
4. **Vanilla walls never stop a shot within 5 cells of its origin**, and a building's line of sight is found from any of its occupied cells. Together these explain TODO 52 by reading (section 9). [code; the TODO 52 runs are not re-done here]
5. **Vanilla flight speed is fixed by the def.** `Projectile.StartingTicksToImpact` (protected, not virtual) divides by `def.projectile.SpeedTilesPerTick`; interceptors read the def speed too. Per-charge speed is not a parameter anywhere. [code]

---

## 1. Vanilla's shot pipeline

### 1.1 Base classes and overrides the kernel has today [code]

| Kernel class | Base | Overrides (file:line) |
|---|---|---|
| `Verb_LaunchProjectileCE` (`Standalone/Verbs/Verb_LaunchProjectileCE.cs`) | `Verse.Verb_LaunchProjectile` | `Projectile` getter `:80`, `Available` `:124`, `TryStartCastOn` `:129` (pass-through), `CanHitTarget` `:135` (pass-through), `WarmupComplete` `:145` (aimed-shot delay), `TryCastShot` `:230`, `Reset` `:304`, `ExposeData` `:312`; own `IncrementBarrelCount` `:212` (barrel-tip postfix target) |
| `Verb_ShootCE` (`Verbs/Verb_ShootCE.cs`) | `Verb_LaunchProjectileCE` | `ShotsPerBurst` `:9` |
| `Verb_ShootMortarCE` (`Verbs/Verb_ShootMortarCE.cs`) | `Verb_ShootCE` | none |
| `VerbCIWS*` (`Verbs/VerbCIWS.cs`) | `Verb_ShootCE` | none |
| `Building_TurretGunCE` (`Things/Building_TurretGunCE.cs`) | `RimWorld.Building_TurretGun` | `TryFindNewTarget` `:143`, `PostMake` `:179`, `SpawnSetup` `:185`, `DeSpawn` `:199`, `ExposeData` `:210`, `Tick` `:236`, `BeginBurst` `:323` (pass-through), `BurstComplete` `:328`, `GetGizmos` `:377`, `DrawAt` `:395` (pass-through), `GetInspectString` `:404`; `new` accessors for `top`, `burstWarmupTicksLeft`, `burstCooldownTicksLeft` |
| `ProjectileKernelBase` (`Things/ProjectileKernelBase.cs`) | `Verse.Projectile` | sealed `DamageAmount` `:24`, sealed `Tick` `:27`, sealed `TickInterval` `:33`, sealed `Impact(Thing,bool)` `:39` |
| `ProjectileCE` (`Things/ProjectileCE.cs`) | `ProjectileKernelBase` | `Launch` (8-arg vanilla) `:126`; own 8-arg `Launch` by heading `:144`; `new` `ExactPosition` `:61` (y = 0, settable), `new` `DamageAmount` `:94` (float), `new` `Tick` `:166`, own `Impact(Thing)` `:172`, `DamageInfo` `:110`, `DamageHitThing` `:196` |
| `BulletCE` (`Things/BulletCE.cs`) | `ProjectileCE` | `Impact(Thing)` `:8` |
| `ProjectileCE_Explosive` (`Things/ProjectileCE_Explosive.cs`) | `ProjectileCE` | `Impact(Thing)` `:19`, private `Explode` `:34` |

### 1.2 `Verb_LaunchProjectile.TryCastShot` step by step [code]

Signature: `protected override bool TryCastShot()` (declared `protected abstract bool TryCastShot()` on `Verb`).

1. Target thing on another map → false. `Projectile` getter null → false.
2. `TryFindShootLineFromTo(caster.Position, currentTarget, out resultingLine)`; if `verbProps.stopBurstWithoutLos` and no line → false (ends the burst).
3. Comps on the weapon notified (`CompChangeableProjectile.Notify_ProjectileLaunched`, `CompApparelVerbOwner_Charged.UsedOnce`). `lastShotTick` set.
4. Launcher = the gunner (`CompMannable.ManningPawn`) when manned, and the equipment becomes the turret itself; else caster and its gun.
5. Projectile spawned at `resultingLine.Source` (the cell the line was found from), origin = `caster.DrawPos`. Unique-weapon traits may set `damageDefOverride` and `extraDamages`.
6. **Forced miss** when `verbProps.ForcedMissRadius > 0.5`: radius × `GetForceMissFactorFor(equipment, pawn)` (gunner's `MortarMissRadiusFactor` stat, only if the equipment's building `IsMortar`), then `VerbUtility.CalculateAdjustedForcedMiss(radius, target − caster)`: 0 under 3 cells, ×0.5 under 5, ×0.8 under 7, full beyond. If still > 0.5, `GetForcedMissTarget` picks a uniformly random cell of `GenRadial.RadialPattern` within the radius around the target cell (or, with `forcedMissEvenDispersal`, a golden-angle spread of `burstShotsLeft` cells, popped farthest first). If that cell is not the target cell, launch there with `NonTargetWorld`, 50% `All`, minus `NonTargetPawns` when `!canHitNonTargetPawnsNow`. Done. If the random cell is the target cell, it falls through to step 7.
7. `ShotReport.HitReportFor(caster, this, currentTarget)`; a cover thing is drawn weighted by block chance (`GetRandomCoverToMissInto`).
8. **Wild miss** when `verbProps.canGoWild` and `!Rand.Chance(AimOnTargetChance_IgnoringPosture)`: `ShootLine.ChangeDestToMissWild(AimOnTargetChance_StandardTarget, flyOverhead, map)` moves the destination (below); launch there with `NonTargetWorld`, 50% plus `NonTargetPawns`.
9. **Cover miss** when the target is a thing that `CanBenefitFromCover` and `!Rand.Chance(PassCoverChance)`: launch at the drawn cover thing, flags `NonTargetWorld` (+ `NonTargetPawns`).
10. **Hit**: flags `IntendedTarget` (+ `NonTargetPawns`), + `NonTargetWorld` only if the target is not a thing or is a full-fill thing. Launch at the thing (or at `resultingLine.Dest` for a cell target). Note: a "hit" shot at a pawn has no `NonTargetWorld`, so walls and cover on the way cannot stop it in flight; the cover roll in step 9 replaced that.

Forced-miss config check: `VerbProperties.ConfigErrors` reports "has incorrect forcedMiss settings" when `forcedMissRadius > 0` and the default projectile is not explosive, or the reverse.

### 1.3 `ShotReport`: every factor [code]

`public static ShotReport HitReportFor(Thing caster, Verb verb, LocalTargetInfo target)`; distance = `(target.Cell − caster.Position).LengthHorizontal` (from the caster's cell, not the muzzle).

| Factor | Rule |
|---|---|
| Shooter and distance | Only if `verbProps.canGoWild`, else 1. `HitFactorFromShooter(caster, distance)`: `f ^ distance` with `f = ShootingAccuracyPawn` for a pawn, `ShootingAccuracyTurret` for anything else (stat default 0.96, "chance to not miss per cell"). Pawns also get the `ShootingAccuracyFactor_Touch/Short/Medium/Long` stats lerped over 3/12/25/40 cells. Floor 0.0201. |
| Equipment | `verbProps.GetHitChanceFactor(equipment, distance)`: the gun's `AccuracyTouch/Short/Medium/Long` stats lerped over 3-12-25-40 cells, clamped 0.01-1. Stat default 1 (`Stats_Weapons_Ranged.xml`). |
| Weather | `weatherManager.CurWeatherAccuracyMultiplier` unless both caster and target cells are roofed. Core: Fog and FoggyRain 0.5, Rain, RainyThunderstorm, SnowHard, SnowGentle 0.8, others 1. `CurWeatherMaxRangeCap` caps `VerbProperties.AdjustedRange`; no Core weather sets it. |
| Smoke | `factorFromCoveringGas` 0.7 if any cell of the shoot line holds `GasType.BlindSmoke`. |
| Lighting | Only the Ideology darkness offsets: `ShootingAccuracyOutdoorsLitOffset` etc. on the caster, added (not multiplied) when Ideology is active (`DarknessCombatUtility`, sky-glow threshold 0.35). No glow factor on shooting accuracy in Core (`StatPart_Glow` is on `MoveSpeed`, work speed and one building stat). |
| Execution | ×7.5 for a non-standing pawn within 3.9 cells. |
| Target size | Pawn: `BodySize`; other thing: `fillPercent × size.x × size.z × 2.5`; clamped 0.5-2. Applied in `AimOnTargetChance_IgnoringPosture`. |
| Posture | ×0.5 for a non-standing pawn at ≥ 4.5 cells (`AimOnTargetChance` only, for the readout; the wild-miss roll ignores posture, the arrival roll handles it). |
| Cover | `CoverUtility.CalculateOverallBlockChance(target, caster.Position, map)`: the 8 cells around the target, each with cover (`GetCover`) not being the target, combined as `1 − Π(1 − c)`. Per cell: base block = 0.75 for full fill (open door 0), else `fillPercent`; × angle factor by the angle between "target→cover" and "target→shooter" (×1.75 for diagonal cells): <15° ×1, <27° ×0.8, <40° ×0.6, <52° ×0.4, <65° ×0.2, else none; × 1/3 if the shooter is < 1.9 cells from the cover, × 2/3 if < 2.9. |
| Unique weapon | `CompUniqueWeapon.IgnoreAccuracyMaluses` drops the smoke and weather factors. |

`AimOnTargetChance_StandardTarget = shooter × equipment × weather × gas × execution + darkness offset`, floor 0.0201. `TotalEstimatedHitChance = clamp01(AimOnTarget × PassCover)`.

Wild-miss landing (`ShootLine.ChangeDestToMissWild`): distance from `ShootTuning.MissDistanceFromAimOnChanceCurves` evaluated at (aim-on chance, `Rand.Value`): a surface whose columns go from 1-10 cells at aim chance 0.02 down to 1-1 at 1.0 (0.04: 1-8, 0.07: 1-6, 0.11: 1-4, 0.22: 1-2). Random direction, redrawn until it is not behind the shooter (dot product ≥ 0). For a non-overhead shot without cell-to-cell sight, the destination is pulled back along the line to the first filled cell more than 1.5 cells from the source.

### 1.4 How a vanilla turret differs from a pawn [code]

- `ShotReport` uses the **building's** `ShootingAccuracyTurret`, even when manned. A gunner's Shooting skill affects only a mortar's forced-miss radius (`MortarMissRadiusFactor`: base 1, skill offset 0.2 − 0.025 per level, `Stats_Pawns_Combat.xml`) and, through `Building_TurretGun.TargSearcher`, which pawn searches for targets.
- No range-band factors (those are pawn stats). No leaning: `Verb.TryFindShootLineFromTo` tries each cell of `caster.OccupiedRect()` as source; a pawn tries its cell and its lean cells.
- Warm-up: `Building_TurretGun` keeps its own `burstWarmupTicksLeft` from `def.building.turretBurstWarmupTime`; the verb's `TryStartCastOn` runs `WarmupComplete` at once for a non-pawn.
- Core values: `ShootingAccuracyTurret` 0.96 (mini, autocannon, rocket swarm), 0.98 (sniper), 1 (foam); gun accuracy e.g. autocannon 0.28/0.72/0.66/0.5, sniper 0.22/0.33/0.44/0.95. Turret shooter factor at 30 cells with 0.96: 0.96^30 ≈ 0.29.
- AMC: `ShootingAccuracyTurret` set in 10 files at 1.5, 2.2, 2.5, 2.6 or 2.8; no `Accuracy*` stat in `Common/Defs` (so equipment factor 1); `ShotSpread` (94 hits), `SwayFactor` (93), `SightsEfficiency` (93), `AimingAccuracy` (14) are CE stats with Standalone stand-ins (`Standalone/Defs/StandIns/Stats.xml`). [grep counts]

### 1.5 `Projectile.Launch` [code]

`public virtual void Launch(Thing launcher, Vector3 origin, LocalTargetInfo usedTarget, LocalTargetInfo intendedTarget, ProjectileHitFlags hitFlags, bool preventFriendlyFire = false, Thing equipment = null, ThingDef targetCoverDef = null)` (also a non-virtual 6-arg overload that uses `Position.ToVector3Shifted()` as origin).

- Stores launcher, origin, usedTarget, intendedTarget, targetCoverDef, preventFriendlyFire; `HitFlags = hitFlags`; stopping power from the def (or damage def default) plus unique-weapon traits; equipment, `equipmentDef`, quality.
- `destination = usedTarget.Cell.ToVector3Shifted() + Gen.RandomHorizontalVector(0.3f)`: the destination is always a cell centre jittered by up to 0.3, even for a thing target.
- `ticksToImpact = ceil(|origin − destination| / def.projectile.SpeedTilesPerTick)`, at least 1; `lifetime = ticksToImpact`; ambient sound sustainer started.
- `ProjectileHitFlags` (flags enum): `None 0`, `IntendedTarget 1`, `NonTargetPawns 2`, `NonTargetWorld 4`, `All -1`. The getter returns `All` for `alwaysFreeIntercept` defs, `None` for `flyOverhead` defs, else the stored flags.

### 1.6 What an angular-spread model has to replace or bypass [code + inferred]

- The kernel already bypasses steps 6-10 entirely; nothing needs to be switched off. The model's output is a destination.
- To miss "past" the target the destination must lie beyond it: vanilla flight ends at the destination and `ImpactSomething` runs there. `ProjectileCE`'s 8-arg `Launch` (`ProjectileCE.cs:144`) already launches to a distance or to the map edge.
- A shot whose geometry says "meets the target" should be launched with `usedTarget` = the target thing (vanilla then hits it on arrival, `ImpactSomething`), or the kernel overrides `ImpactSomething` (protected virtual) with its own arrival rule. Launching at the target's cell would give only `0.5 × bodySize` for a pawn (section 2.3).
- With `usedTarget` = thing and flags `All`, things on the way can still stop the shot (section 2.2). Vanilla's "hit" shot drops `NonTargetWorld` instead; the kernel must choose which.
- The muzzle origin: the kernel launches from the barrel tip (`Verb_LaunchProjectileCE.cs:270-275`), but its direction is tip→target, not along the barrel (TODO 51). A spread model has to name its reference line (tip→target, or the top's rotation).
- Inputs vanilla supplies that the model may reuse: `CurWeatherAccuracyMultiplier`, `GasType.BlindSmoke` on the line, `PsychGlow`/`glowGrid` for light, `CoverUtility` for cover, `BodySize`/`fillPercent` for size.

## 2. Flight and impact

### 2.1 Movement [code]

- `Thing.DoTick` (for `tickerType Normal`) calls `Tick()` every tick, then `TickInterval(tickDelta)` when `tickDelta ≥ clamp(UpdateRateTicks, MinTickIntervalRate, MaxTickIntervalRate)` or on an aligned tick. `Projectile.UpdateRateTicks` is 1 when spawned on the current map and in the camera's view, else 15; `Thing.MinTickIntervalRate` 1 and `MaxTickIntervalRate` 15 are protected virtual. A projectile off screen therefore moves up to 15 ticks at once.
- `Projectile.Tick` (protected override): impact-anticipation sound when `ticksToImpact == 60` at normal speed; ambient sustainer.
- `Projectile.TickInterval(int delta)` (protected override): `lifetime -= delta`; if `landed` return; `ticksToImpact -= delta`; position off the map → `Destroy()` (no impact); `CheckForFreeInterceptBetween(previous, new)`; `Position = ExactPosition.ToIntVec3()`; when `ticksToImpact ≤ 0`: `Position = DestinationCell` and `ImpactSomething()`.
- `ExactPosition` (public virtual) = `origin + (destination − origin)·fraction`, y = `def.Altitude`, with `fraction = clamp01(1 − ticksToImpact / StartingTicksToImpact)`. `ExactRotation` (public virtual) = look rotation of `destination − origin`. `DrawPos => ExactPosition`.
- Speed: `ProjectileProperties.SpeedTilesPerTick => speed / 100`. Core bullets 46-120 (0.46-1.2 cells per tick); AMC explicit speeds 56-236, 17 explicit 0 (indirect shells, TODO 18).
- Speed 0 [inferred]: `StartingTicksToImpact` divides by 0 → infinity; `CeilToInt` of it is not a usable count and `ticksToImpact` is forced to 1, so the shell impacts on its first step, matching TODO 18's telemetry.
- Arc drawing (`DrawAt`): `ArcHeightFactor × GenMath.InverseParabola(fraction)` added to z for drawing only, with `arcHeightFactor` capped at 0.2 × horizontal distance; shadow when `shadowSize > 0`; `spinRate`. AMC sets neither `arcHeightFactor` nor `shadowSize` anywhere (grep), so its overhead shells draw flat. The arc never affects collision.

### 2.2 `CheckForFreeInterceptBetween` and `CheckForFreeIntercept` (both private) [code]

Per flight step:
1. Every thing in `listerThings.ThingsInGroup(ThingRequestGroup.ProjectileInterceptor)`: `CompProjectileInterceptor.CheckIntercept(this, last, new)`; first true → `Impact(null, blockedByShield: true)`.
2. Same cell → nothing. A cardinal-adjacent step checks the new cell only. Otherwise, if the new cell is past the 5-cell zone, it walks the segment in 0.2-cell steps, each new cell once.
3. Per cell (skipped if it is the destination cell): `f = VerbUtility.InterceptChanceFactorFromDistance(origin, c)`: 0 within 5 cells of the **origin**, `InverseLerp(25, 144, d²)` up to 1 at 12 cells. If `f ≤ 0`, nothing in the cell is tested, walls included.
4. For each thing with `CanHit(thing)`: a full-fill thing that is not an open door → `Impact(thing)` at once (no roll). Pawn: `0.4 × clamp(BodySize, 0.1, 2)`, ×0.1 if not standing, non-hostile to the launcher: 0 with `preventFriendlyFire`, else × difficulty `friendlyFireChanceFactor`. Other thing with `fillPercent > 0.2`: open door 0.05, else `0.15 × fillPercent`, or `1.0 × fillPercent` when the cell is 8-way adjacent to the destination cell. Chance × `f`; a success → `Impact(thing)`.

`CanHit(Thing)` (protected, not virtual): spawned, not the launcher, flags not `None`, same map, not `CoverUtility.ThingCovered` (every occupied cell under a full-fill thing at or above its altitude); the intended target needs `IntendedTarget` (or is full fill); other pawns need `NonTargetPawns`; other things need `NonTargetWorld`.

Examples (beyond 12 cells): a standing human (1.0) 40%, a sandbag (fill 0.55) 8.25%, a tree (Core `TreeBase` fill 0.25, `Plants_Bases.xml`; a few species 0.35 or 0.4) 3.75% (25% next to the destination); plants at fill 0.20 are never tested (the rule needs > 0.2). [code, XML]

### 2.3 `ImpactSomething` (protected virtual) [code]

- `flyOverhead`: thick roof at the cell → anticipation sound `soundHitThickRoof`, `Destroy()`, **no `Impact` call** (no explosion). Thin roof → `RoofCollapserImmediate.DropRoofInCells` unless a full-fill edifice stands there; then continues.
- `usedTarget` is a thing and `CanHit` → `Impact(thing)`; a non-standing pawn shot from ≥ 4.5 cells: 50% `Impact(null)`.
- Else `VerbUtility.ThingsToHit(Position, map, CanHit)` (buildings, pawns, items, plants), shuffled, each rolled: pawn `0.5 × clamp(BodySize, 0.1, 2)` (×0.5 prone at ≥ 4.5; friendly × the distance ramp), else `1.5 × fillPercent`. No success → `Impact(null)`.
- `flyOverhead` shells have flags `None`, so `CanHit` is false for everything: they always end with `Impact(null)`. AMC has 5 overhead defs whose class is `BulletCE` (`Bullet_76mmOtomelaraC_indirect_SAP`, `Bullet_150mmKC36_indirect_APHE`, `Bullet_203mmSKC34_indirect_APHE`, `Bullet_127mmMark16_indirect_APHE`, `Bullet_120mmTAK120_indirect_APHE`): in the kernel's vanilla flight they damage nothing [script over `Common/Defs` with inheritance; inferred for the outcome].

### 2.4 `Impact` and `Bullet.Impact` [code]

`protected virtual void Impact(Thing hitThing, bool blockedByShield = false)`: `GenClamor.DoClamor(12)`, `landedEffecter` unless shield-blocked, `Destroy()`.

`Bullet.Impact`: base first, battle log entry, `NotifyImpact` (the hit thing and things in 9 radial cells get `Notify_BulletImpactNearby`), then if something was hit:
`new DamageInfo(DamageDef, DamageAmount, ArmorPenetration, ExactRotation.eulerAngles.y, launcher, null, equipmentDef, SourceCategory.ThingOrUnknown, intendedTarget.Thing, instigatorGuilty)` with `instigatorGuilty = launcher is not a drafted pawn`, `SetWeaponQuality(equipmentQuality)`, `TakeDamage`, `stances.stagger.Notify_BulletImpact`, and each `ExtraDamage` rolled by its chance. A miss (not shield-blocked) plays `BulletImpact_Ground` and a dirt or water fleck; `DamageDef.igniteCellChance` may start a fire.

`DamageInfo` ctor: `DamageInfo(DamageDef def, float amount, float armorPenetration = 0f, float angle = -1f, Thing instigator = null, BodyPartRecord hitPart = null, ThingDef weapon = null, SourceCategory category = ThingOrUnknown, Thing intendedTarget = null, bool instigatorGuilty = true, bool spawnFilth = true, QualityCategory weaponQuality = Normal, bool checkForJobOverride = true, bool preventCascade = false)`. Setters include `SetAmount`, `SetIgnoreArmor`, `SetBodyRegion(BodyPartHeight, BodyPartDepth)`, `SetHitPart`, `SetAngle(Vector3)`. The angle is read by the jitter, the pawn drawer and `CompShield`'s impact visual; the body-part choice uses `Height`/`Depth`, not the angle. [grep over the full decompile]

Kernel difference [code]: `ProjectileCE.DamageHitThing` (`ProjectileCE.cs:196`) builds the same `DamageInfo` without `instigatorGuilty` (default true) and weapon quality, and does not do `NotifyImpact`, stagger, extra damages, the miss sound and fleck, or `igniteCellChance`. For a manned turret the weapon def is the turret's def (vanilla: equipment = caster).

### 2.5 Interceptors and shield belts [code]

- `CompProjectileInterceptor.CheckIntercept(Projectile projectile, Vector3 lastExactPos, Vector3 newExactPos)` (public): early out when the new position is farther than `radius + def SpeedTilesPerTick + 0.1` from the centre; then active, `InterceptsProjectile` (ground: `!flyOverhead`, air: `flyOverhead`, both: all), hostile launcher (or `interceptNonHostileProjectiles`), outgoing shots pass unless `interceptOutgoingProjectiles`, the segment crosses the circle's outline (`GenGeo.IntersectLineCircleOutline`); EMP damage can break it; hit points drop by `projectile.DamageAmount` (the kernel's sealed override returns its rounded float damage).
- [inferred] The early-out uses one tick of def speed, while an off-screen step covers up to 15 ticks: a step that crosses the circle and ends more than `radius + speed` beyond the centre is skipped. Not run.
- Shield belt (`CompShield.PostPreApplyDamage`): absorbs damage whose def `isRanged` or `isExplosive` (not `ignoreShields`), energy −= amount × `energyLossPerDamage`. Core `Bullet` is `isRanged`, `Bomb` `isExplosive`; AMC's projectiles use `Bomb` (51 defs), `Bullet` (29), `BombSuper` (5), and stand-in `Fragment` (parent `Bullet`) [grep].

### 2.6 `Projectile_Explosive` [code]

`Impact`: explodes at once when shield-blocked or `explosionDelay == 0`, else lands and counts down in `TickInterval`. `Explode` (protected virtual): `Destroy()`, `explosionEffect` effecter, then `GenExplosion.DoExplosion` at `Position` with the def's fields, `direction = origin.AngleToFlat(destination)`, `propagationSpeed = DamageDef.expolosionPropagationSpeed`, `screenShakeFactor`, `doExplosionVFX`, the water spawn and single-thing spawns; then one filth when `explosionSpawnsSingleFilth`.

[inferred] The explosion is at `Position`, which on a free intercept is still the cell of the previous step (the intercept runs before `Position` is updated). On screen that is the cell before the wall; off screen it can be up to 15 ticks of travel back. The kernel's `Explode` uses `Position` the same way (`ProjectileCE_Explosive.cs:42`).

## 3. Armour and damage

### 3.1 Pawns: `ArmorUtility` [code]

`public static float GetPostArmorDamage(Pawn pawn, float amount, float armorPenetration, BodyPartRecord part, ref DamageDef damageDef, out bool deflectedByMetalArmor, out bool diminishedByMetalArmor)`, called by `DamageWorker_AddInjury.ApplyDamageToPart` unless `IgnoreArmor` or instant permanent injury.

- Stat by `damageDef.armorCategory.armorRatingStat` (Sharp, Blunt, Heat); no category → no armour.
- Each worn apparel covering the part, outermost first, then the body's own stat. Per layer: the apparel takes 25% of the damage; `r = max(armour − AP, 0)`; roll `u`: `u < r/2` → damage 0 (deflected, stop), `u < r` → damage halved (rounded randomly) and a Sharp def becomes `Blunt` for later layers, else unchanged. The same AP is used at every layer.
- Then `× IncomingDamageFactor` for external violence.
- `ArmorUtility.MaxArmorRating = 2` and `DeflectThresholdFactor = 0.5` are constants; the stat def has no max (armour above 1 deflects for sure only once `r ≥ 2`).

### 3.2 Buildings and other things [code]

`DamageWorker.Apply` (virtual): no armour. For a building: × `buildingDamageFactor` × (`buildingDamageFactorImpassable` if impassable, else `…Passable`); × flammability (min 0.05) if `scaleDamageToBuildingsBasedOnFlammability`; ×1.5 for a shambler instigator; melee door factor. Plants × `plantDamageFactor`, corpses × `corpseDamageFactor`. Rounded randomly, capped at hit points. `Thing.TakeDamage` first applies `def.damageMultipliers` and `PreApplyDamage` (comps may absorb).

Core damage defs: `Bullet` Sharp, all factors 1, `isRanged`. `Bomb` Sharp (AMC with CE: Blunt, TODO 43), default 50 damage, AP 0.10, passable ×2, impassable ×4, plants ×4, corpses ×0.5, `isExplosive`. `BombSuper` (parent Bomb) 550, AP 1.30. `Flame` Heat, default 10, scaled by flammability. `Blunt` ×1.5 to buildings. `Thump` passable ×7.5, impassable ×15. Stand-ins: `Fragment` (Bullet parent, `buildingDamageFactor` 0.125), `Bomb_Secondary` (Blunt), `Flame_Secondary` (`Standalone/Defs/StandIns/Damages.xml`).

### 3.3 Typical values for judging conversion constants [code, XML]

| Thing | Sharp | Blunt | Heat |
|---|---|---|---|
| Flak vest | 1.00 | 0.36 | 0.27 |
| Flak jacket / pants | 0.55 | 0.08 | 0.10 |
| Marine (power) armour base | 1.06 | 0.45 | 0.54 |
| Recon armour base | 0.92 | 0.40 | 0.46 |
| Plate armour (stuff × 0.9): steel / uranium / plasteel | 0.81 / 0.97 / 1.03 | 0.41 / 0.49 / 0.50 | 0.54 / 0.59 / 0.59 |
| Mechanoid walker base (natural) | 0.40 | 0.20 | - |
| Centipede base (natural) | 0.72 | 0.22 | - |
| Termite (natural) | 0.56 | 0.22 | - |
| Thrumbo (natural) | 0.60 | 0.40 | 0.30 |

Quality factors on apparel were not checked. Walls: base 300 HP × stuff factor: wood 195, steel 300, marble 360, slate 390, sandstone 420, limestone 465, granite 510, plasteel 840; they have no armour.

Vanilla attacks: AP defaults to damage × 0.015 when `armorPenetrationBase` is absent (`ProjectileProperties.GetArmorPenetration`), times the gun's `RangedWeapon_ArmorPenetrationMultiplier`. Mini-turret 12 dmg (AP 0.18), autocannon turret 27 (0.405), sniper turret 55 (0.825), charge rifle 16 (0.35), mortar HE 50 Bomb (0.10, radius 2.9), antigrain 550 BombSuper (1.30, radius 14.9).

AMC today [code]: AMC defs set `damageAmountBase` but not `armorPenetrationBase` (no hit in the repo), so `GetArmorPenetration` returns damage × 0.015 for every kernel projectile (`ProjectileCE.PenetrationAmount => ArmorPenetration`, `:101`). CE penetration fields: 32 explicit `armorPenetrationSharp` values, 10.5-408 mm, median 110 [script]. With the design's starting scale 0.05, the median becomes 5.5 and anything above 40 mm exceeds 2.0, which already defeats every vanilla armour with certainty. A constant near 0.05 makes AP irrelevant for most AMC rounds; whether that is intended is the owner's call.

## 4. Explosions

### 4.1 `GenExplosion.DoExplosion` [code]

```
public static void DoExplosion(IntVec3 center, Map map, float radius, DamageDef damType, Thing instigator,
  int damAmount = -1, float armorPenetration = -1f, SoundDef explosionSound = null, ThingDef weapon = null,
  ThingDef projectile = null, Thing intendedTarget = null, ThingDef postExplosionSpawnThingDef = null,
  float postExplosionSpawnChance = 0f, int postExplosionSpawnThingCount = 1, GasType? postExplosionGasType = null,
  float? postExplosionGasRadiusOverride = null, int postExplosionGasAmount = 255,
  bool applyDamageToExplosionCellsNeighbors = false, ThingDef preExplosionSpawnThingDef = null,
  float preExplosionSpawnChance = 0f, int preExplosionSpawnThingCount = 1, float chanceToStartFire = 0f,
  bool damageFalloff = false, float? direction = null, List<Thing> ignoredThings = null,
  FloatRange? affectedAngle = null, bool doVisualEffects = true, float propagationSpeed = 1f,
  float excludeRadius = 0f, bool doSoundEffects = true, ThingDef postExplosionSpawnThingDefWater = null,
  float screenShakeFactor = 1f, SimpleCurve flammabilityChanceCurve = null, List<IntVec3> overrideCells = null,
  ThingDef postExplosionSpawnSingleThingDef = null, ThingDef preExplosionSpawnSingleThingDef = null)
```

| Parameter | Effect |
|---|---|
| `damAmount` < 0 | damage def's `defaultDamage` and `defaultArmorPenetration` |
| `armorPenetration` < 0 | damage × 0.015 |
| `weapon`, `projectile`, `intendedTarget` | battle log and `DamageInfo` |
| `pre/postExplosionSpawnThingDef`, chance, count | per affected cell, before/after damage, walkable cells only; filth via `FilthMaker`; `postExplosionSpawnThingDefWater` on water cells |
| `postExplosionGasType`, radius override, amount | gas added per affected cell inside the radius |
| `applyDamageToExplosionCellsNeighbors` | adds the 8 neighbours of walkable affected cells, damage only (no spawns, no gas) |
| `chanceToStartFire` | per cell, × falloff when `damageFalloff`; `flammabilityChanceCurve` passed to `FireUtility` |
| `damageFalloff` | damage and AP lerp from full at the centre to 20% at `radius` (by `DistanceTo / radius`); damage `RoundRandom`, min 1 |
| `direction` | only when the centre cell cannot be seen over (exploding inside a wall): the cells hit must be in sight of the one or two neighbouring open cells on the side the shell came from |
| `ignoredThings` | never damaged |
| `affectedAngle` | cone: cells outside the angle (with a tolerance growing with distance) are dropped |
| `doVisualEffects` | flash, water splash, smoke puffs, centre/interior flecks and effecters, screen shake |
| `propagationSpeed` | a cell is affected at `startTick + int(distance × 1.5 / propagationSpeed)` |
| `excludeRadius` | cells closer than this are skipped |
| `doSoundEffects` | `explosionSound`, else `damType.soundExplosion` |
| `screenShakeFactor` | shake = `4 × radius × factor / camera distance`, only on the current map |
| `overrideCells` | replaces the computed cell set |
| `pre/postExplosionSpawnSingleThingDef` | one thing at the centre at start / end |

### 4.2 `Explosion` and the damage worker [code]

- `Explosion` (a `Thing`, `ThingDefOf.Explosion`): `StartExplosion(SoundDef, List<Thing>)` (public virtual) collects cells (`damType.Worker.ExplosionCellsToHit`), adds neighbours, `ExplosionStart` (heat `explosionHeatEnergyPerCell × cells`, flash, shake, centre effects), sound, sorts cells by affect tick, notifies things in up to 25 regions (`Notify_Explosion`), spawns the pre single thing. `Tick` affects due cells; when none remain, `ExplosionEnded` (protected virtual) and `Destroy`. Saved mid-explosion (`ExposeData` keeps the cell list).
- `DamageWorker.ExplosionCellsToHit` (public virtual): radial cells within `radius` with `GenSight.LineOfSight(center, cell, skipFirstCell: true)` (walls block, open doors do not), the cone and `direction` filters, then every non-standable cell with an edifice cardinally adjacent to an open cell and within the radius (so the first wall face is hit, cells behind it are not).
- `ExplosionAffectCell` (public virtual): cell fleck/mote coloured by distance; things in the cell (not motes or ethereal); when a full-fill thing is present only things at or above its altitude are damaged, and terrain only when none. `ExplosionDamageThing` (protected virtual): once per thing per explosion; `Bomb` destroys fires; `DamageInfo` angle = direction from the centre (random at the centre), AP and damage at that cell; pawns get a battle log and a 95-tick stagger when wounded. `ExplosionDamageTerrain`: `Bomb` destroys terrain or foundation above `destroyOnBombDamageThreshold`. `Bomb` and `Flame` trigger `RectTrigger`s.
- Roofs: explosions do not damage roofs. Only an overhead projectile's impact collapses a thin roof (2.3).
- Cover: no cover reduction for explosions beyond line of sight from the centre.

### 4.3 The kernel's explosion today [code]

`ProjectileCE_Explosive.Explode` (`:34`) → `GenExplosionCE.DoExplosion` (`Util/GenExplosionCE.cs:13`), which forwards 20 parameters. Not passed: `postExplosionGasRadiusOverride`, `postExplosionGasAmount`, `direction`, `ignoredThings`, `affectedAngle`, `propagationSpeed` (vanilla passes the damage def's), `excludeRadius`, `postExplosionSpawnThingDefWater`, `screenShakeFactor` (the nuclear shell sets 8.0, `Common/Defs/Ammo/406mm2A3.xml:119`), `flammabilityChanceCurve`, `overrideCells`, both single-thing spawns. Also not done: `explosionEffect` (2 AMC defs set it), the fallback to `def.projectile.filth`, `explosionDelay`. `height` is accepted and ignored. Stand-in `BaseBulletCE` sets `explosionDamageFalloff` true (`Standalone/Defs/StandIns/AmmoBases.xml:64`).

`DamageDefOf` in `RimWorld` holds `Bomb`, `BombSuper`, `Flame`, `Bullet`, `EMP`, `Smoke`, `Extinguish`, `Blunt`, etc.; `Verse.DamageDefOf` does not exist in 1.7 (decompile failed for that name).

## 5. Homing or guided flight

- Vanilla 1.7 has no homing projectile: in the full decompile, `Projectile.destination` is written only in `Projectile.Launch`; the `Projectile` subclasses (`Projectile_Explosive`, `Bullet`, `Beam`, `Projectile_HellsphereCannon`, `Projectile_DoomsdayRocket`, `Projectile_Liquid`, `Projectile_SpawnsThing`, `Projectile_SpawnsPawn(ZeroAge)`, `FlameThrower`, `FireArrow`, `Spark`, `WaterSplash`) override only `Impact`, `Explode`, `TickInterval` for fuses, or drawing. [grep]
- What a kernel homing projectile must override: `TickInterval(int delta)` (protected virtual; `ProjectileKernelBase` seals it today and forwards to `KernelTickInterval`). The protected fields `origin`, `destination`, `ticksToImpact`, `lifetime`, `landed`, `usedTarget`, `intendedTarget` are writable by a subclass. `ExactPosition` and `ExactRotation` are public virtual.
- Trap [code + inferred]: moving `origin` each step (the simple way to re-aim a parametric flight) also moves the 5-cell no-intercept zone, which is measured from `origin` (`InterceptChanceFactorFromDistance`). A projectile whose origin is always its current position never hits anything on the way, walls included. Changing only `destination` instead makes `ExactPosition` jump (it is a lerp between the two). So a homing projectile needs its own position state and its own collision walk (or a copy of the private intercept logic), not vanilla's.
- Vanilla's interceptor slack uses the def speed (section 2.5); keep the def speed equal to the flight speed, or call `CheckIntercept` with step-sized segments.
- AMC data: `Bullet_76mmOtomelaraC_Guided` has `homingAcceleration` 0.15 and `trajectoryWorker` `AbsolutelyMoreCannons.VLSTrajectoryWorker` (`Common/Defs/Ammo/76mmOtomelaraC.xml:274-276`); the Standalone class of that name is an empty stub (`Stubs/VLSTrajectoryWorker.cs`). No other `trajectoryWorker` in `Common/Defs` [grep].

## 6. Turret top rotation

- `TurretTop` [code]: `CurRotation` (wraps once into 0-360), `SetRotationFromOrientation`, `ForceFaceTarget(LocalTargetInfo)`, `TurretTopTick()`: with a valid target it sets `CurRotation` to the angle from `DrawPos` to the target cell **in one tick**; otherwise idle turns of 0.26°/tick for 140 ticks every 150-350 ticks. `DrawTurret(Vector3 drawLoc, Vector3 recoilDrawOffset, float recoilAngleOffset)` draws at `CurrentEffectiveVerb?.AimAngleOverride ?? CurRotation` (`Verb.AimAngleOverride` is public virtual, null by default).
- `Building_TurretGun.Tick` [code]: when active and manned (if mannable) and not stunned: `verbTracker.VerbsTick()`; **returns while the verb is bursting** (no `TurretTopTick` during a burst, TODO 73); else counts warm-up (→ `BeginBurst`) or cooldown, `TryStartShootSomething` every 15 ticks (hash interval) once the cooldown is over, then `top.TurretTopTick()`. Firing never waits for the top; the top only draws. The shot origin uses the top's rotation in AMC (barrel-tip postfix), so in vanilla flow the tip is where the top points (snapped before the burst, frozen during it).
- Where a traverse speed can be enforced [code]: the kernel's own `Tick` override (`Building_TurretGunCE.cs:236`), around `base.Tick()`: before it (so shots of this tick use the stepped angle) and after it (to undo `TurretTopTick`'s snap). Gating the burst on alignment: hold `burstWarmupTicksLeft` above 1 (it is decremented and `BeginBurst` called inside `base.Tick()`).
- What exists in shared code [code]: `Shared/TurretTrackingUtility.cs` has `StepInertialTraversePreTick(Building_TurretGunCE)` `:114`, `EnforceAuthoritativeRotationPostTick` `:229` (writes the stepped angle to `NonSnapTurretRot` and `top.CurRotation`, and keeps the warm-up at 2 while the remaining angle exceeds a tolerance), `SyncTurretRotationFields` `:260`, `GetAngularAcceleration` `:94`, `CanTrackMidBurst` `:70`. Only `BackendCE/HarmonyPatches_TargetTracking.cs:157,169` calls the stepper (a prefix and postfix on CE's turret `Tick`). The kernel turret exposes the members it reads (`NonSnap`, `NonSnapExtension`, `NonSnapTurretRot` = `top.CurRotation`, `DeltaAngle`, `burstWarmupTicksLeft`), so the kernel's `Tick` could call the two steps directly. `NonSnapTurretExtension` is in 49 `Common/Defs` files, `TurretTrackingExtension` in 36 [grep, files not turrets].
- Arc limit [code]: `CompFireArc.WithinFireArc` returns true (`Comps/CompFireArc.cs:11`); `TurretTargeting.IsValid` already calls it (`Targeting/TurretTargeting.cs:135`). Other places an arc must hold: `Building_TurretGun.OrderAttack(LocalTargetInfo)` (public override; the player's force-attack, called by `Targeter` after `ValidateTarget`), the verb's `CanHitTarget` (kernel override exists, `TryStartCastOn` calls it), `TryCastShot` (mid-burst retargets), and the top's stepping (do not turn outside the arc). `CompProperties_FireArc` is in 1 file.

## 7. Indirect fire in vanilla

- Mortar identity: `BuildingProperties.IsMortar` is true when the turret gun's primary verb's `defaultProjectile` flies overhead, or its `CompChangeableProjectile` accepts an overhead shell. `IsMortarOrProjectileFliesOverhead` (private on the turret) also counts `AttackVerb.ProjectileFliesOverhead()` (the loaded projectile). [code]
- Roofs: `TryStartShootSomething` resets the target when the projectile flies overhead and the turret's cell is roofed; the inspect string says "Cannot fire: Roofed"; the force-attack command is disabled. Target search adds `NeedNotUnderThickRoof` for a mortar and skips pawns under a thick roof for overhead guns (`IsValidTarget`); the kernel's search does the same (`TurretTargeting.cs:71-83,112-115`). A forced cell under a thick roof is accepted; the shell is destroyed there without exploding (2.3). [code]
- Range: `verbProps.minRange`, `EffectiveMinRange` (≥ 1.421 for non-adjacent shots by pawns), `Verb.OutOfRange` (public, not virtual) used by `TryFindShootLineFromTo`; `OrderAttack` rejects below minimum and beyond `AttackVerb.EffectiveRange` with a message; `DrawExtraSelectionOverlays` draws both rings when < 90 cells. `EffectiveRange` (public virtual) = `verbProps.AdjustedRange` × the gun's `RangedWeapon_RangeMultiplier`. `requireLineOfSight` false skips sight (mortar). Hostile mortar AI shells a random colonist building half the time (`TryFindNewTarget`). [code]
- Accuracy: `ForcedMissRadius` (with `forcedMissRadiusClassicMortars` under the classic-mortar difficulty) and the gunner's `MortarMissRadiusFactor`; `canGoWild` etc. as in 1.2. Mortar `Artillery_Mortar`: radius 9 (13 classic), `minRange` 29.9, range 500. [code, XML]
- Hold fire: a `Command_Toggle` on the private `holdFire` field, shown when the turret is player-controlled; turning it on resets the forced target. Force attack: `Command_VerbTarget` with the gun's verb, `requiresAvailableVerb` false; stop-force-attack command. Cells are targetable if the verb's `targetParams.canTargetLocations`. [code]
- Per-charge speed: blocked by `StartingTicksToImpact` (protected, non-virtual, def speed), which `ExactPosition`'s fraction and the arc both use, and by `CheckIntercept`'s def-speed slack. Options [inferred]: (a) one projectile `ThingDef` per charge generated at load (vanilla flight unchanged); (b) own flight in `TickInterval` plus an override of `ExactPosition` (which today is hidden with `new` in `ProjectileCE.cs:61`, so vanilla's flight and drawing still read the base property: the kernel would have to override it in `ProjectileKernelBase` and forward, as it does for `DamageAmount`); (c) set `ticksToImpact` after `Launch` and override `ExactPosition` to use its own start count. CE-side: TODO 76 (`ShotSpeed`), TODO 18 (speed 0 defs).
- Per-charge range: `EffectiveRange` is virtual (override on the mortar verb); minimum range is read through `verbProps.EffectiveMinRange` (non-virtual, shared by all guns of a def) inside the non-virtual `OutOfRange`. A per-charge minimum needs the kernel to check it itself in its overrides of `CanHitTargetFrom` (public virtual), `OrderAttack` and the target search, and to draw its own ring.
- AMC: `CompProperties_Charges.chargeSpeeds` (45 files; e.g. 30/40/50/60), `circularError` and `indirectFirePenalty` (45 files), `Verb_ShootMortarCE` (34 files) [grep]. `CompCharges` is empty (`Comps/CompCharges.cs`).

## 8. Casings and muzzle effects

- Muzzle effects [code]: `Verb.TryCastNextBurstShot` after a successful `TryCastShot`: `FleckMaker.Static(caster.Position, map, FleckDefOf.ShotFlash, verbProps.muzzleFlashScale)` when the scale > 0.01 (at the caster's **cell**, not the barrel tip), `verbProps.soundCast` at the caster, `soundCastTail` on camera, fuel use. Other verb fields: `warmupEffecter`, `aimingLineMote`, `aimingChargeMote`, `aimingTargetMote/Effecter`, `impactMote`, `impactFleck` (pawn aiming and beams).
- Core has no casing fleck or filth. Core flecks usable as stand-ins include `ShotFlash`, `ThrownDebris`, `DirtBits(Arching)`, `MicroSparks`, `Smoke`, `ExplosionFlash`; filth `Filth_RubbleBuilding`, `Filth_RubbleRock`, `Filth_BlastMark`. [XML]
- APIs [code]: `FleckMaker.GetDataStatic(Vector3 loc, Map map, FleckDef def, float scale = 1f)` returns a `FleckCreationData` (fields include `velocityAngle`, `velocitySpeed`, `velocity`, `rotation`, `rotationRate`, `airTimeLeft`, `solidTimeOverride`, `scale`), then `map.flecks.CreateFleck(data)` (`FleckMaker.ThrowObjectAt` is the vanilla pattern for a thrown object); `loc.ShouldSpawnMotesAt(map)` gates by current map. `FilthMaker.TryMakeFilth(IntVec3 c, Map map, ThingDef filthDef, int count = 1, FilthSourceFlags additionalFlags = None, bool shouldPropagate = true)`.
- AMC: stand-ins `Fleck_RifleAmmoCasings_HighCal`, `Fleck_BigShell` (thrown, gravity −5, collide), `Filth_RifleAmmoCasings_HighCal`, `Filth_CannonAmmoCasings` (`Standalone/Defs/StandIns/Effects.xml:7-88`) using base-game textures (`Things/Mote/ThrownDebris`, `Things/Filth/RubbleSlag`). Projectiles: `dropsCasings` true 19, false 31; casing names 36 + 9 [grep]. `GunDrawExtension` casing offsets in 28 files (`CasingOffset`, `CasingAngleOffset` 29 each, the random ranges 2 each); the kernel parses them (`Data/DefExtensions.cs:18-29`). Nothing spawns casings in the kernel.

## 9. Cover and line of fire from the muzzle (TODO 52, TODO 78)

How vanilla judges the shoot line [code]:
- `Verb.TryFindShootLineFromTo(IntVec3 root, LocalTargetInfo targ, out ShootLine resultingLine, bool ignoreRange = false)` (public, not virtual): range check; `requireLineOfSight` false → done; for a non-pawn caster, **each cell of `caster.OccupiedRect()`** is tried as source; a line exists if `GenSight.LineOfSight(source, dest, map, skipFirstCell: true)` (or `LineOfSightToEdges` for a full-fill target) reaches any of the target's shootable cells (`ShootLeanUtility.CalcShootableCellsOf`: a pawn's cell and its lean cells toward the shooter; every occupied cell of a bigger thing). A cell blocks sight when its edifice is full fill and not an open door (`CanBeSeenOverFast`).
- `Verb.CanHitTargetFrom(IntVec3 root, LocalTargetInfo targ)` (public virtual) and `CanHitTarget` (public virtual) use it; `TryStartCastOn` refuses without it. Target search (`AttackTargetFinder.CanSee`) uses the searcher's cell and its lean cells.
- In flight, nothing within 5 cells of the origin is tested, walls included (2.2).

The kernel [code]: `TryCastShot` checks `TryFindShootLineFromTo(caster.Position, …)` (`Verb_LaunchProjectileCE.cs:249`), i.e. from any occupied cell; phase 4 moved the **origin** to the barrel tip (`IncrementBarrelCount` + `Shared/HarmonyPatches.cs:1918` `Postfix_Verb_LaunchProjectileCE_IncrementBarrelCount`: `projectileSpawnOffset` along the top's rotation, plus `barrelSpacing` sideways per barrel), but the projectile still spawns at `caster.Position` and the line check is unchanged.

TODO 52 by reading [inferred]: a 3x3 turret with a wall 3 cells out on the centre line has side cells whose Bresenham lines to a target 15 cells away can pass beside the wall, so a line is found; the shot then starts at the tip (in or near the wall's cell), and the wall is inside the 5-cell zone of the origin, so it is never tested. That fits "0-3 shots, wall never damaged". Before Task 8 the zone was around the centre, which also covered the wall. The runs were not repeated for this document.

TODO 78 [code]: with the origin at the tip, the zone moves forward with it (up to 5.5 cells on the GAU-8), so cover up to about 10 cells from the centre on the longest barrels is never tested.

Hooks: a kernel line-of-fire check from the tip in `TryCastShot` (and in `CanHitTarget`, the search's validator and `OrderAttack` if the UI should agree), using `GenSight.LineOfSight(tipCell, targetCell, map, skipFirstCell: false)`; and for in-flight cover, the kernel's own intercept in `TickInterval` or a different zone rule (vanilla's is private and fixed at 5 cells).

## 10. Ammo items burning or exploding

`CompExplosive` [code]:
- `PostPreApplyDamage`: external-violence damage ≥ current hit points (and the required damage type, if any) → `Detonate` at once; or a damage def in `startWickOnDamageTaken` starts the wick. `PostPostApplyDamage`: hit points ≤ `startWickHitPointsPercent × MaxHitPoints` (default 0.2) from external violence → wick; Stun stops a wick. `PostDestroy`: `explodeOnKilled` (on kill) or `explodeOnDestroyed` → detonate. `CompTick` counts the wick down (needs `tickerType Normal`; `countdownTicks` for timed charges). `chanceNeverExplodeFromDamage` seeded per thing.
- `ExplosiveRadius()`: `explosiveRadius` (or `customExplosiveRadius`) + `sqrt((stackCount − 1) × explosiveExpandPerStackcount)` + fuel term.
- `Detonate` (protected, not virtual): kills the parent if `destroyThingOnExplosionSize ≤ radius`; `explosionEffect`; `GenExplosion.DoExplosion` with the props' damage type, amount, AP, sound, spawns, gas, fire chance, falloff, `ignoredThings`, effects, `propagationSpeed`. Instigator: the parent unless an instigator of a non-hostile kind is recorded.
- Core example: `Shell_HighExplosive` (`ThingDefs_Items/Items_Resource_Shell.xml`): radius 2.9, `Bomb`, +0.4 per stack item under the square root, wick at 70% HP for 30-60 ticks, 60 HP, flammability 1, `tickerType Normal`. Fire damages items with `Flame` (`Fire.DoFireDamage`), which lowers hit points and starts the wick.

AMC [code]: ammo defs inherit `tickerType Normal`, 100 HP, flammability 1 (`Standalone/Defs/StandIns/AmmoBases.xml:11-44`); `AmmoDef.detonateProjectile` / `cookOffProjectile` are parsed (`Data/AmmoDefs.cs:16-17`) and set by AMC's defs; `CompExplosiveCE` and `CompProperties_ExplosiveCE` (fields `explosiveDamageType`, `damageAmountBase`, `explosiveRadius`, `applyDamageToExplosionCellsNeighbors`, `screenShakeFactor`) do nothing; `CompFragments.Throw` throws nothing (TODO 70). A kernel implementation can mirror `CompExplosive`'s triggers on `AmmoThing` (or attach a vanilla `CompProperties_Explosive` at load) and detonate with the linked projectile's explosion values; vanilla offers no "fire this projectile when the item is destroyed".

## 11. Performance facts

| Hook | How often | Cost notes [code] |
|---|---|---|
| `Building_TurretGun.Tick` | every tick per turret | verbs tick; `TryStartShootSomething` (target search) every 15 ticks after cooldown (TODO 74) |
| `Verb.TryCastShot` | per shot | vanilla's `ShotReport` does a line search from up to 9 source cells (3x3), 8 cover cells, a smoke walk of the line, several stat reads |
| `Projectile.Tick` | every tick per projectile | sounds only |
| `Projectile.TickInterval` | every tick on screen, every ≤ 15 ticks off screen | per step: every interceptor on the map (`ThingsInGroup(ProjectileInterceptor)`), then per crossed cell the thing list; a long step is sampled every 0.2 cells with a `List.Contains` de-duplication |
| `Explosion.StartExplosion` | once | `GenRadial.NumCellsInRadius(r)` cells, each a `LineOfSight` walk; radius 50 (AMC's nuclear shell) ≈ 7,850 cells; the radial pattern holds 20,000 cells (`GenRadial` static constructor), and `NumCellsInRadius` logs an error beyond its last radius (about 80 cells by area; exact value not computed) |
| `Explosion.Tick` | every tick until done | cells due this tick; spread time `1.5 × radius / propagationSpeed` ticks (75 for radius 50 at speed 1) |
| `StatWorker.GetValue` | per call | cached only for immutable stats or when the caller passes `cacheStaleAfterTicks` |

Overriding `MaxTickIntervalRate => 1` on a kernel projectile would make it move every tick off screen (more accurate collisions and interceptions, cost × up to 15 per off-screen projectile). [inferred]

## 12. Not established and risks

Not established:
- Whether the 15-tick off-screen step lets fast shells skip interceptor shields in practice (2.5); not run.
- The exact `GenRadial.MaxRadialPatternRadius`.
- Apparel quality factors on armour.
- How the Ideology darkness stats are valued (no DLC data in this install).
- CE's behaviour for any item here (CE not read for this document); in particular whether CE's flight has a near-origin no-intercept zone (TODO 78).
- The TODO 52 explanation in section 9 is by reading only.

Risks for designs:
- Reusing `ShotReport` with AMC's `ShootingAccuracyTurret` (1.5-2.8) gives certain hits; those numbers would need conversion or a separate stat.
- Launching spread shots at cells silently lowers hit chance to vanilla's arrival roll (2.3); launching at things lets vanilla hit regardless of the cone.
- Keeping `ProjectileHitFlags.All` on "hit" shots lets walls and cover beyond 5 cells stop them, which vanilla's own hit shots skip; dropping `NonTargetWorld` makes walls transparent to them.
- A homing flight built on moving `origin` disables all free intercepts (5).
- `ProjectileCE.ExactPosition` is `new`, not `override`: any kernel flight change must be made where vanilla reads it (`ProjectileKernelBase`).
- The kernel's 5 overhead `BulletCE` defs deal no damage under vanilla's overhead rules (2.3).
- Explosions centred inside a wall without `direction` reach both sides of it (4.1, `direction` not passed by the kernel).
- The casing stand-ins use base-game texture paths; the owner's placeholder rule (copies of the red X under AMC's own file names) was stated for textures AMC needs but has not drawn yet; whether it covers these stand-ins is the owner's call.
- Phase 6 (cross-map) and phase 7 (CIWS) depend on choices here: an overhead flight with per-charge speed and a map-edge exit, and a projectile that a CIWS verb can target and hit (vanilla flight has no height and overhead shells have hit flags `None`, so a CIWS needs its own hit test against them).
