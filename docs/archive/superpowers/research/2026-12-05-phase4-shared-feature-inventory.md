# Phase 4 research: the "Same" row of shared features on the Standalone kernel

Date: 2026-12-05. Read-only research for phase 4 of the dual-mode project
(`docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`, "Mechanic mapping in Standalone mode").
Nothing was built or run. Every statement is from reading AMC's source and defs, the game's
`Assembly-CSharp.dll` (1.7, decompiled), the Muzzle Flash 1.7 assembly, and Combat Extended's assembly (decompiled
for behaviour only; no CE code is quoted here).

Markers: **[read]** = verified by reading the code named; **[inferred]** = a conclusion drawn from reading that a run
has not confirmed.

All paths are relative to the repository root. `Shared/`, `BackendCE/` and `Standalone/` mean
`Source/AbsolutelyMoreCannons/Shared/` and so on. "Kernel" means the Standalone classes in `Standalone/`.

## Summary

| Feature | Main files | Status today in Standalone | Work | Headless test |
|---|---|---|---|---|
| Barrel recoil / spin | `Shared/CompTurretBarrel.cs`, `Shared/HarmonyPatches.cs` | Works as with CE (by reading), except projectile spawn offsets and high-RPM sub-tick spacing, which are not applied | S | partly |
| Muzzle smoke | `Shared/CompTurretSmoker.cs`, `Shared/MapComponent_TurretSmokeManager.cs` | Works as with CE (by reading) | S | partly |
| Enclosed turret | `Shared/CompEnclosedTurret.cs`, `Shared/HarmonyPatches_EnclosedTurret.cs`, `Shared/HarmonyPatches_OpenTopTurret.cs` | Closed turrets: work. Open-top turrets with a shield: the gunner gets **no** bullet protection (shield is phase 5, and the flat reduction is skipped for them) | S (+ phase 5 shield) | yes |
| View transfer | `Shared/HarmonyPatches_TurretViewTransfer.cs` | Works as with CE (by reading); one misleading startup warning | S | yes |
| FCS requirement | `Shared/CompTurretFCS.cs`, `Shared/HarmonyPatches.cs` (`Active` postfix) | Works (by reading). Two of its three patch targets do not exist in 1.7 (dead code). FCS range bonus becomes live for kernel turrets although CE turrets never had it | S | yes |
| Prioritize closest | `Shared/CompTurretPrioritizeClosest.cs` (+ glue in `BackendCE/`) | Runs but does nothing (gizmo toggles a flag, decisions never consulted) | M | yes |
| Preserve ammo | `Shared/CompTurretPreserveAmmo.cs` (+ glue in `BackendCE/`) | Runs but does nothing | S-M | yes |
| Spray discipline | `Shared/CompTurretSprayDiscipline.cs` (+ glue in `BackendCE/`) | Runs but does nothing | L | yes |
| Cook-off | `Shared/CompTurretAmmoCookOff.cs` | Works (by reading); chance from bullets and blast penetration use CE-scale numbers (phase 5) | S | yes |
| Impact decals | `Shared/HarmonyPatches_ImpactGroundDecals.cs`, `Shared/MapComponent_ImpactDecalManager.cs` | Works as with CE (by reading) | S | partly |
| Tracers | `Shared/CompProjectileTracer.cs` | Runs but nothing to show: only the airburst fragments carry it, and fragments are phase 5 | S (test only) | partly |
| Scattered sparks | `Shared/CompScatteredSparks.cs` | Dead in **both** modes by reading (postfix runs after the projectile is destroyed); also only on airburst fragments | S + owner decision | partly |
| Nuclear effects | `Shared/HarmonyPatches_NuclearDetonation.cs`, `Shared/MapComponent_NuclearDetonationManager.cs` | Works on the same map (by reading); damage penetration numbers are CE-scale (phase 5) | S | yes |
| Status overlay | `Shared/TurretStatusOverlayDrawer.cs` | Works as with CE (by reading) | S | partly |
| Fabricator personality | `Shared/CompFabricatorEye.cs`, `Shared/CompFabricatorThoughts.cs`, `Shared/MapComponent_FabricatorBubbles.cs` | Works as with CE (no backend dependency) | S | partly |
| Settings | `Shared/AMCSettings.cs`, `Shared/Main.cs` | Works; CE-only options are shown and do nothing | S | partly |
| Muzzle Flash compat | `Shared/HarmonyPatches.cs` 2091-2294, `Patches/Muzzle Flash.xml` | Works as with CE (by reading) | S | partly |
| SOS2 compat | `Patches/SaveOurShip2.xml` | Works (XML only, mode-independent) | S | partly |
| Fire modes | `Standalone/Comps/CompFireModes.cs`, `Standalone/Verbs/Verb_ShootCE.cs` | Runs but does nothing: no gizmo, always automatic fire | M | yes |
| Direct/indirect mode swap | `Shared/CompTurretModeSwap.cs`, `Shared/CompDelayedRotation.cs` | Works, with known faults: burst cooldown lost (TODO 14), free magazine away from home (TODO 41) | S | yes |

Size: S = under a day, M = one to three days, L = more (rough, for task cutting only).

### What changes how phase 4 should be cut

1. **Most of the row already works by reading.** Barrel, smoke, enclosed (closed), view transfer, FCS requirement,
   cook-off, decals, nuclear, overlay, fabricator, settings, Muzzle Flash, SOS2 and mode swap attach to kernel
   methods that exist and run. For these, phase 4 is mostly tests plus a short windowed owner checklist.
2. **The real build work is one seam: the kernel's shot pipeline.** Prioritize closest, preserve ammo and spray
   discipline all get their gameplay from `BackendCE/` patches on CE's `TryStartShootSomething`, `TryFindNewTarget`,
   `IsValidTarget` and `TryCastShot` (prefix and postfix), plus CE's `Retarget`. The shared comps' decision methods
   take a vanilla `Verb` and `Building_Turret`, so they are backend-neutral. One task ("before-shot / after-shot /
   target-choice hooks for the kernel") serves all three. Doing it without editing `Shared/` (a Standalone-only glue
   file) keeps the CE payload byte-identical; moving the glue into `Shared/` needs the stronger CE-invariance evidence
   the phase 2 Outcome asks for first.
3. **Fire modes is kernel-only work** (gizmo, available modes, AI defaults) and touches no shared file.
4. **Tracers and scattered sparks have no live carrier until phase 5** (only `Airburst_Fragment` and
   `Airburst_Fragment_Large` carry them, and only airburst shells spawn those). Either move them to phase 5 or test
   them by spawning a fragment directly. Scattered sparks are also broken in CE mode by reading; fixing that changes
   CE behaviour and needs the owner's decision.
5. **Correction to the phase 2 Outcome:** `Building_TurretGun.CanSetTarget` and `IsOperational` do not exist in
   RimWorld 1.7 (decompiled `Building_TurretGun` has `Active`, a protected virtual `CanSetForcedTarget`, and no
   `IsOperational`). The `CanSetTarget` postfix (`Shared/HarmonyPatches.cs:53-60`, `:420-421`) is never applied in
   either mode. The FCS requirement reaches kernel turrets through the `Active` postfix instead, which is what the
   vanilla turret tick reads.
6. **One CE-unseen behaviour goes live:** the FCS range bonus patch on vanilla `Verb.CanHitTargetFrom(IntVec3,
   LocalTargetInfo)` never ran for CE turrets (CE's verb overrides that method without calling the vanilla one) but
   does run for kernel verbs. FCS items with `rangeMultiplier` 1.10 and 1.25 exist
   (`Common/Defs/ThingDefs_Items/Items_FCS.xml:124`, `:217`). The owner should decide whether that is wanted.
7. **The open-top shield gap is a phase 4/5 boundary problem.** For open-top turrets with `shieldArc > 0`, the
   enclosed-turret damage prefix deliberately skips the flat bullet reduction because the shield is supposed to have
   handled the hit (`Shared/HarmonyPatches_EnclosedTurret.cs:316-321`); the kernel never calls the shield, so those
   gunners take full bullet damage today. Either the shield moves earlier or the prefix needs a Standalone fallback
   until phase 5.

---

## 1. Barrel recoil and spin

**Files [read].** `Shared/CompTurretBarrel.cs` (the comp: recoil, RPM spin, cycling, firing flash, burst audio, RPM and
burst-count gizmos at 177-230), `Shared/CompProperties_TurretBarrel.cs`, `Shared/TurretBarrelExtension.cs`, the
Harmony patches in `Shared/HarmonyPatches.cs`. Defs: `CompProperties_TurretBarrel` on 55 of the 56 turret defs and
`TurretBarrelExtension` on all 56 (resolved through `ParentName` inheritance by a script over `Common/Defs` and
`Standalone/Defs`).

**How it attaches [read].** All patches are applied in `TryPatchCETurrets` (`Shared/HarmonyPatches.cs:254-326`) and
`TryPatchCEVerbFiring` (`:899-1015`) against types found with `Backend.Type(...)`, which in Standalone resolves to the
kernel.

| Patch | Target | Exists in kernel? | Exercised in Standalone? |
|---|---|---|---|
| `Postfix_Verb_LaunchProjectileCE_TryCastShot` (`:1078`) → `TriggerFiring`, smoke, tracer line, high-RPM extra shots | `Verb_LaunchProjectileCE.TryCastShot` | Declared, real (`Standalone/Verbs/Verb_LaunchProjectileCE.cs:97-135`) | Yes: vanilla `Verb.TryCastNextBurstShot` calls it for every shot |
| `Postfix_Verb_WarmupComplete` (`:1369`) | `Verb_LaunchProjectileCE.WarmupComplete` | Declared (`:86-90`) | Yes, at burst start |
| `Postfix_Verb_Reset` (`:1406`) → `OnWarmupInterrupted` | `Verb_LaunchProjectileCE.Reset` | Declared (`:137-141`) | Only when vanilla resets the verb; a turret that loses its target only zeroes its own warm-up (vanilla `ResetCurrentTarget`), as CE's does |
| `Postfix_Verb_TryStartCastOn` (`:1443`) → `OnWarmupStarted` | `Verb_LaunchProjectileCE.TryStartCastOn` | Declared (`:75-79`) | Yes, but at burst start, not warm-up start (see section C); same in CE |
| `Postfix_BurstComplete` (`:1529`) → `OnBurstComplete` | `Building_TurretGunCE.BurstComplete` | Declared (`Standalone/Things/Building_TurretGunCE.cs:232-239`) | Yes: vanilla sets `verb.castCompleteCallback = BurstComplete` in `UpdateGunVerbs` |
| `Postfix_TurretDrawAt` (`:1547`) → `DrawBarrelNow` when `drawOnTop`, and the status overlay | `Building_TurretGunCE.DrawAt` | Declared (`:291-294`) | Yes |
| `Postfix_Verb_ShotsPerBurstFor` (`:1704`) → burst-count gizmo override | `Verb_ShootCE.ShotsPerBurstFor` | Declared, real (`Standalone/Verbs/Verb_ShootCE.cs:18-30`) and called by the kernel's `ShotsPerBurst` (`:9`) | Yes |
| `Postfix_Verb_TryCastNextBurstShot` (`:1665`) → RPM-based ticks between shots | vanilla `Verb.TryCastNextBurstShot` | Vanilla, non-virtual | Yes (all verbs, as in CE mode) |
| `Postfix_Verb_LaunchProjectileCE_IncrementBarrelCount` (`:1876`) → forward and lateral muzzle offset of the projectile | `Verb_LaunchProjectileCE.IncrementBarrelCount` | **Missing** | Not applied |
| `Postfix_ProjectileCE_Launch_V2` (`:2045`) → sub-tick spacing of extra high-RPM shots | `ProjectileCE.Launch(Thing, Vector2, float, float, float, float, Thing, float)` | Exists (`Standalone/Things/ProjectileCE.cs:144-160`) | **Never called for turret shots**: the kernel verb launches through vanilla's `Launch(Thing, Vector3, ...)` (`Verb_LaunchProjectileCE.cs:132`) |
| `Postfix_Verb_ShotHeight`, `Prefix/Finalizer_Verb_CanHitCellFromCellIgnoringRange` (`:1735-1787`) | `ShotHeight` getters, `CanHitCellFromCellIgnoringRange` | Missing | Not applied (barrel height is "Off"/phase 5) |
| `Postfix_TurretTopDraw` (`:843-893`) | `Backend.Type("TurretTop")` | No such type in either backend (TODO 23) | Dead in both modes |

**Kernel members read [read].** `CETurretTop` (`Shared/CompTurretBarrel.cs:247-325`) looks up a field `top` with
public and non-public flags; the kernel declares `top` as a `new` property (`Building_TurretGunCE.cs:95`), but
reflection's `GetField` with `NonPublic` also returns protected fields of base classes, so it finds vanilla's protected
`Building_TurretGun.top` field: **real**. `GetCurrentBarrelRotation` (`:1223`) first asks
`TurretTrackingUtility.GetAuthoritativeBarrelRotation` (`Shared/TurretTrackingUtility.cs:50-68`), which for a kernel
turret with `NonSnap` (all 56 have `NonSnapTurretExtension`) returns the kernel's `NonSnapTurretRot` property =
`top.CurRotation`: **real**. The static fields at `:1912-1919` use `AccessTools.Field` on the kernel type for
`burstWarmupTicksLeft` and `holdFire`; `AccessTools.Field` walks base types, so both resolve to vanilla's fields:
**real**. `DeltaAngle`, `NonSnap`, `NonSnapExtension`, `CurrentTarget`, `Active`, `AttackVerb.state`: **real**.
`GetWarmupTimeFromVerb` (`:1823-1875`) looks up `CurrentEffectiveVerb`/`CurrentVerb` on the turret and then
`verbProps` as a **property** (it is a field on `Verb`), so it always returns its 0.5 s fallback: **dead in both
modes** (only matters for spin-up when `spinupTime` is not set).

**Conclusion.** Works as with CE by reading, for recoil, RPM spin and cycling, flash, burst audio, the RPM and
burst-count gizmos and their effect on fire rate and burst size. Differences: (a) projectiles leave from the turret's
`DrawPos` (`Verb_LaunchProjectileCE.cs:131-132`) instead of the barrel tip and the fired barrel's lateral position;
`projectileSpawnOffset`/`barrelSpacing` appear in 44 turret files, so this is visible on most guns (the flash and smoke
are at the barrel tip, the shell starts at the centre); (b) the extra shots fired in one tick above 3600 RPM (only
`30mmMGAU8Avenger`, max 3900) all start at the same point; (c) the kernel top snaps to its target, so the pre-spin
check `CanStartWarmupPreSpin` (`:898-923`) sees a near-zero `DeltaAngle` and spins up as soon as warm-up is under the
threshold, where CE holds warm-up at 1 tick while the head slews [inferred]; that is phase 5 (traverse).
Confidence: high for (a)-(b), medium for the overall visual equivalence.

**Smallest fix.** A launch-origin seam: the kernel's `TryCastShot` launches from "turret position + muzzle offset",
where the offset comes from a backend-neutral function holding the body of
`Postfix_Verb_LaunchProjectileCE_IncrementBarrelCount` (it needs only the barrel comp, its extension and a barrel
index). Apply `pendingSubTickOffset` in the same place. Either add that function to `Shared/` (CE payload changes:
the CE postfix would call it) or copy the arithmetic into the kernel.

**Tests.** Headless: after a forced burst read the comp's private state by reflection (`recoilTicksRemaining`,
`barrelFiringTicksRemaining`, `currentRPM`, `spinningState`), count projectiles per burst with the burst-count index
set, and compare the verb's `ticksToNextBurstShot` against the RPM rule. With the offset fix: the projectile's launch
`origin` against the expected tip. Windowed only: the barrel graphic's recoil and spin, flash placement, audio.

## 2. Muzzle smoke

**Files [read].** `Shared/CompTurretSmoker.cs`, `Shared/CompProperties_TurretSmoker.cs`,
`Shared/MapComponent_TurretSmokeManager.cs`, `Shared/MoteSmokeMuzzle.cs`, `Shared/MuzzleSmokeParticle.cs`.
`CompProperties_TurretSmoker` is on all 56 turrets.

**Attachment [read].** No patch of its own. The TryCastShot postfix above calls `smokeComp.OnFired(rotation)`
(`Shared/HarmonyPatches.cs:1342-1346`); the comp registers with the map component in `PostSpawnSetup` (`:48-63`) and
works its queue in `CompTick` (`:110-124`).

**Kernel members [read].** Rotation comes from the barrel comp first (`GetTurretRotation`, `:590-631`). The fallback
asks `GetField("NonSnapTurretRot")` (`:602`): the kernel member is a **property**, so the lookup returns null, and the
next fallback (field `top`, then `CurRotation`) succeeds. Only a turret without a barrel comp reaches this; one turret
has none. Result: real either way.

**Conclusion.** Works as with CE by reading. Confidence high.

**Fix.** None needed. Optional: change the `NonSnapTurretRot` lookup to a property lookup (CE has a field, so a lookup
that accepts both kinds keeps CE unchanged).

**Tests.** Headless: `CurrentBurstHeat` rises after shots and decays; the smoke manager's particle list (by
reflection) grows after a shot with `muzzleEnabled`. Windowed: the look of the smoke.

## 3. Enclosed turret (and open-top seats)

**Files [read].** `Shared/CompEnclosedTurret.cs`, `Shared/CompProperties_EnclosedTurret.cs`,
`Shared/HarmonyPatches_EnclosedTurret.cs`, `Shared/HarmonyPatches_OpenTopTurret.cs`, `Shared/OpenTopShield.cs`,
`Shared/OpenTopSeatUtility.cs`, `Shared/OpenTopGeometry.cs`, `Shared/OpenTopContext.cs`. `CompProperties_EnclosedTurret`
is on 35 turret defs; `seatOffset` (open top) is set in 14 turret files, and almost all of them also set
`shieldArc > 0` (by `grep`; one entry is 0).

**Attachment [read].** All patch targets are vanilla, so they reach kernel and CE turrets alike:
`Pawn.DrawAt`, `Pawn.DynamicDrawPhaseAt`, `PawnRenderer.RenderPawnAt/DynamicDrawPhaseAt`, `PawnRenderTree.Draw`,
`Pawn.DrawPos`, `Pawn.PreApplyDamage`, `FireUtility.TryAttachFire`, `AmbientTemperature`,
`HediffGiver_Hypothermia/Heatstroke.OnIntervalPassed` (`HarmonyPatches_EnclosedTurret.cs:17-196`);
`Pawn_DrawTracker.DrawPos`, `Pawn_RotationTracker` methods, every `DamageWorker.ExplosionDamageThing/ExplosionAffectCell`
(`HarmonyPatches_OpenTopTurret.cs:19-100`). The "is manning an enclosed turret" test is vanilla-only
(`CompEnclosedTurret.cs:131-149`: `JobDefOf.ManTurret`, `CompMannable.ManningPawn`).

Backend-specific parts: `Backend.Type("CompSuppressable")` (`HarmonyPatches_EnclosedTurret.cs:201-220`) is null in the
kernel, so suppression immunity is not patched (the design lists suppression as "Off"). `CollisionVertical.
CalculateHeightRange` (`HarmonyPatches_OpenTopTurret.cs:65`) resolves to the kernel's private static method
(`Standalone/Util/CollisionVertical.cs:59`) and is patched, but the kernel's flight never builds a `CollisionVertical`
(only shared code does), so it has no effect on hits. The shield registers with
`CEBackend.Compatibility.BlockerRegistry` (`HarmonyPatches_OpenTopTurret.cs:107-108`); the kernel registry stores the
callbacks and nothing calls them (`Standalone/Util/Compatibility/BlockerRegistry.cs:7-11`: "calls them once its own
collision model exists").

**Conclusion.**
- Closed turrets (hide gunner, damage reduction by category, fire, temperature): works as with CE by reading.
- Open-top seat drawing, gunner facing, blasts judged at the seat cell: works by reading.
- Open-top gun shield: does nothing (phase 5, "gun shield").
- **Open-top with `shieldArc > 0`: runs and does the wrong thing.** `Prefix_Pawn_PreApplyDamage` returns early for
  bullet-category damage (and for projectile-explosive damage outside a blast) when `HasShield`, because the shield is
  meant to have resolved the hit (`HarmonyPatches_EnclosedTurret.cs:309-321`). With no shield call, those gunners take
  full bullet damage. Vanilla hit tests also use the gunner's logical cell (the interaction cell), not the drawn seat
  [inferred from vanilla `Projectile` hit logic], so where he is hit differs from CE.

**Fix.** Phase 4 can either give the prefix a fallback ("shield did not run for this projectile" → apply the flat
`bulletProtection`), or the kernel flight calls `BlockerRegistry.BeforeCollideWith`/`CheckForCollision` once its
collision model exists (phase 5). The first is a `Shared/` edit; a backend-neutral flag such as "shield active in this
backend" keeps CE unchanged.

**Tests.** Headless: man an enclosed turret, apply `Bullet`, `Bomb` and `Flame` damage to the gunner and read the
damage taken and `absorbed`; `TryAttachFire` on him returns no fire; `AmbientTemperature` is clamped. Windowed: gunner
hidden, label centred, open-top gunner sits on the seat and faces the barrel.

## 4. View transfer

**Files [read].** `Shared/CompProperties_TurretViewTransfer.cs` (holds `CompTurretViewTransfer` too),
`Shared/HarmonyPatches_TurretViewTransfer.cs`. On 20 turret defs.

**Attachment [read].**
1. Vanilla `Building_TurretGun.TargSearcher`: `AccessTools.PropertyGetter` misses, `AccessTools.Method` finds the
   private method (`:29-30`). In 1.7 it returns the manning pawn when manned, else the turret. Reaches kernel turrets.
2. `Backend.Type("Building_TurretGunCE")` then `TargSearcher` (`:55-79`): in Standalone this resolves to vanilla's
   method (the kernel does not declare one), the guard at `:62` skips it, and the `else` branch logs
   "WARNING: Building_TurretGunCE.TargSearcher not found" (`:72`, only with startup logging). Misleading, harmless.
3. `GenSight.LineOfSight` overloads with `skipFirstCell` (`:87-92`): all callers.
4. Vanilla `Verb.CanHitTargetFrom` overloads with a `root` parameter (`:111-116`): the kernel verb inherits them.
5. The backend verb's own overloads, skipping those declared on `Verb` (`:135-145`): none in the kernel.

**Kernel members.** None beyond inherited vanilla ones. **Conclusion:** works as with CE by reading. Confidence high.

**Fix.** Reword or silence the step 2 message when the method is vanilla's.

**Tests.** Headless: call the turret's `TargSearcher` by reflection on a manned turret with `transferViewOrigin` and
expect the turret; `GenSight.LineOfSight` from a footprint cell to an outside cell returns true when only the turret's
own footprint is in the way; `verb.CanHitTargetFrom(interactionCell, target)` behaves as from the turret's position.

## 5. FCS requirement

**Files [read].** `Shared/CompTurretFCS.cs`, `Shared/CompProperties_TurretFCS.cs`, `Shared/FCSPropertiesDefExtension.cs`,
`Shared/JobDriver_LoadTurretFCS.cs`, `Shared/WorkGiver_LoadTurretFCS.cs`, `Shared/HarmonyPatches.cs` (operability
patches), `Shared/HarmonyPatches_AccuracyControl.cs` (bonuses), `Shared/TurretStatusOverlayDrawer.cs` (NO_FCS icon).
`CompProperties_TurretFCS` on 8 turret defs; FCS items in `Common/Defs/ThingDefs_Items/Items_FCS.xml`.

**Attachment [read].** `PatchTurretFCSOperability` (`Shared/HarmonyPatches.cs:385-458`) walks `Building_TurretGun` and
the backend's `Building_TurretGunCE`, `Building_Turret_MultiVerbs`, `Building_CIWS_CE`, and for each looks up the
implemented `Active`, `IsOperational`, `CanSetTarget` getters and `TryFindNewTarget`, `Tick` methods, patching each
`MethodBase` once (`SafePatchPostfix`, `:360-375`). In 1.7:

| Member | On vanilla `Building_TurretGun` | Kernel turret resolves to | Effect |
|---|---|---|---|
| `Active` getter | exists, non-virtual | vanilla's (patched once) | `Postfix_TurretGun_Active` (`:787-808`) makes it false without an FCS item. Vanilla's `Tick` only runs the verb, warm-up and target search when `Active` |
| `IsOperational` | **does not exist** | nothing | not patched |
| `CanSetTarget` | **does not exist** (only `protected virtual CanSetForcedTarget`) | nothing | not patched; the separate attempt at `:53-60` also finds nothing |
| `TryFindNewTarget` | public virtual | vanilla's | see section B |
| `Tick` | protected override | vanilla's and the kernel's own | logging only |

`HasFCS` is real (`CompTurretFCS.cs:21`). The bonuses: aim-time scale works on the kernel through the `Tick` postfix
on the kernel's own `Tick` (`HarmonyPatches_AccuracyControl.cs:121-149`, `:206-239`; `AccessTools.Field(kernelType,
"burstWarmupTicksLeft")` finds vanilla's protected field). Range bonus: see summary point 6. Sway, recoil and spread
multipliers patch `GetSwayVec`, `GetRecoilVec`, `ShiftVecReportFor`, which the kernel lacks: phase 5.
`trackingAbility` is read only by `TurretTrackingUtility.CanTrackMidBurst`, called only from `BackendCE/`: phase 5.

**Conclusion.** The requirement works as with CE by reading: no FCS item → `Active` false → the turret neither
targets nor fires; NO_FCS overlay; loading job; mode swap carries the item. Confidence high.

**Fix.** None for the requirement. Housekeeping: delete or retarget the dead `CanSetTarget`/`IsOperational` lookups
(TODO 23 lists the CE side; the vanilla side is new here). Owner decision on the range bonus.

**Tests.** Headless: spawn an FCS turret with ammo and a hostile in range: `Active` false and no projectile; insert an
FCS item into the comp's container: `Active` true and it fires; warm-up ticks after acquisition equal base ×
`aimTimeMultiplier`. Windowed: the NO_FCS icon, the load gizmo.

## 6. Prioritize closest

**Files [read].** `Shared/CompTurretPrioritizeClosest.cs`, `Shared/CompProperties_TurretPrioritizeClosest.cs`,
`Shared/TurretPrioritizeClosestExtension.cs`; glue only in `BackendCE/HarmonyPatches_PrioritizeClosest.cs`. The comp is
on all 56 turrets.

**Attachment [read].** `BackendCE` patches CE's `TryStartShootSomething` (prefix: keep or switch the committed target
between bursts), CE's `TryFindNewTarget` (prefix that replaces the search with the comp's cone-and-cost choice) and CE's
`TryCastShot` (postfix: `Notify_ShotFiredAt`) (`BackendCE/HarmonyPatches_PrioritizeClosest.cs:25-50, 97-163`). None of
these exist in the Standalone payload. In Standalone only the comp's own `CompTick` (cone widening and alignment
tracking, `:90-138`) and gizmo (`:673`) run.

**Kernel members the glue needs [read].** `currentTargetInt` (vanilla protected field: reachable from the kernel, by
reflection from elsewhere), `ForcedTarget` (vanilla public), `AttackVerb`, `AttackVerb.state`, `CompFireModes.
CurrentAimMode` (kernel: real, always `AimedShot`), `CompFireArc.WithinFireArc` (kernel: **neutral**, always true,
`Standalone/Comps/CompFireArc.cs:11-14`), `IsMortarOrProjectileFliesOverhead` (real), `NonSnapExtension` (real data;
the kernel does not traverse), and CE's `targetingWorldMap` / `globalTargetInfo` (**missing** in the kernel; phase 6).
Vanilla `TryStartShootSomething` is **public non-virtual**, so the kernel cannot override it; `TryFindNewTarget` is
public virtual.

**Conclusion.** Runs but does nothing: the toggle flips a flag that nothing reads. Confidence high.

**Smallest fix.** The kernel overrides `TryFindNewTarget` (vanilla calls it from `TryStartShootSomething` on every
search, unlike CE which keeps a valid target) and there runs, for a comp that is effectively active and not in
`SuppressFire`: "if the current target is still valid and committed, keep it; else the comp's `TryEvaluateSmartTarget`";
the kernel's `TryCastShot` calls `Notify_ShotFiredAt` after a successful shot. The world-map checks become optional.

**Tests.** Headless: two hostiles, one nearer but behind the barrel's heading; with the toggle on the chosen target
follows the comp's cost (distance + traverse weight × time), with it off vanilla's choice. Commitment: a third, closer
hostile appearing during the commitment window does not cause a switch. Windowed: nothing extra.

## 7. Preserve ammo

**Files [read].** `Shared/CompTurretPreserveAmmo.cs`, `Shared/CompProperties_TurretPreserveAmmo.cs`,
`Shared/TurretPreserveAmmoExtension.cs`; glue only in `BackendCE/HarmonyPatches_PreserveAmmo.cs` (a `TryCastShot`
prefix). Comp on 13 turret defs.

**Attachment [read].** The CE prefix: when enabled and not in `SuppressFire`, and the target is a downed pawn, it calls
CE's verb `Retarget()` by reflection (`:16-17`, `:52-56`); if that found a standing pawn, it syncs the turret's target;
else it returns false so no shot is fired and the burst ends (vanilla sets `burstShotsLeft = 0` when `TryCastShot`
fails). Nothing equivalent runs in Standalone; the comp's gizmo (`CompTurretPreserveAmmo.cs:40`) toggles a flag.

**Kernel members.** `Retarget` is **missing** in the kernel verb. Everything else is vanilla (`CurrentTarget`, pawn
`Downed`) or real (`CompFireModes`).

**Conclusion.** Runs but does nothing. Confidence high.

**Smallest fix.** In the kernel's `TryCastShot`, before taking rounds: the same decision (downed target → try a
retarget → else return false without consuming ammo). The retarget can be "nearest standing hostile within a few cells
of the old target and in line of sight" or can be skipped at first (abort only). The decision is backend-neutral and
could live in a shared static that the CE prefix also calls.

**Tests.** Headless: target a downed hostile with the toggle on: no projectile, `CurMagCount` unchanged, burst ends;
toggle off: shots fired. With a standing hostile next to it: the burst continues at that one.

## 8. Spray discipline

**Files [read].** `Shared/CompTurretSprayDiscipline.cs`, `Shared/CompProperties_TurretSprayDiscipline.cs`,
`Shared/TurretSprayDisciplineExtension.cs`; glue in `BackendCE/HarmonyPatches_SprayDiscipline.cs` (`TryCastShot`
prefix at high priority and postfix; CE `IsValidTarget` postfix at `:350-364`) and the shared vanilla
`TryFindNewTarget` postfix (`Shared/HarmonyPatches.cs:524-553`). On 2 turret defs; it disables prioritize closest on
them (`CompTurretPrioritizeClosest.cs:35-44`).

**What the glue does [read, described].** Before each shot: if the target is dead, downed, on the ineffective list,
or out of line of sight, switch to the next target in the cycle cone or release the trigger (set the verb's
`burstShotsLeft` to 0, reset the turret target). After each successful shot: count it, mark a target "ineffective" when
enough shots in a time window took too little health, cycle to the next cone target after `ShotsPerTarget`, and keep
the trigger held by topping `burstShotsLeft` up to 10 while hostiles remain in the cone, or end the burst when none
remain. It also notifies `MapComponent_TurretTargetingOverlay`, which is `BackendCE`-only.

**Kernel members.** The comp's decision API takes a vanilla `Verb` (`CanHitTargetWithLoS`, `TryGetNextConeTarget`,
`TryFindBestTargetOutsideCone`, `EvaluateCone`, `Notify_ShotFired`, `CheckAndMarkCurrentTargetIneffective`;
`CompTurretSprayDiscipline.cs:107-721`). It reads `CompFireArc` (neutral, always true) and the kernel's `CompAmmo`
(real). The glue needs: verb `burstShotsLeft` and `currentTarget` (vanilla protected fields; the kernel can set them
directly), turret `currentTargetInt` (vanilla protected), a "reset current target" (vanilla's `ResetCurrentTarget` is
**private**; CE's is public virtual), `CompFireModes.CurrentAimMode` (real, always `AimedShot`).

**Conclusion.** Runs but does nothing. The shared `TryFindNewTarget` postfix runs for the two kernel turrets but the
ineffective list stays empty (only the `BackendCE` postfix fills it), so it changes nothing. Confidence high.

**Smallest fix.** The same kernel `TryCastShot` before/after hooks as preserve ammo, calling a shared version of the two
`BackendCE` bodies with the overlay notifications made optional; a kernel `ResetCurrentTarget`. Target filtering already
happens through the vanilla `TryFindNewTarget` postfix. Order matters: CE runs spray before preserve ammo (spray's
prefix has `Priority.High`); the kernel hook should keep that order.

**Tests.** Headless: a line of hostiles inside 10°: one burst hits several distinct pawns, burst length exceeds the
verb's burst while hostiles remain, and ends when none remain; a target that takes no damage (an indestructible dummy
or a heavily armoured pawn) lands on the ineffective list after the window and is skipped. Windowed: nothing extra.

## 9. Cook-off

**Files [read].** `Shared/CompTurretAmmoCookOff.cs`, `Shared/CompProperties_TurretAmmoCookOff.cs`. On 43 turret defs.

**Attachment [read].** No patch: `PostPreApplyDamage`, `PostPostApplyDamage` and `CompTick` (`:33-145`), all called by
vanilla on the turret. The gun is found as `(parent as Building_TurretGunCE)?.Gun ?? (parent as Building_TurretGun)?.gun`
(`:156`).

**Kernel members [read].** `CompAmmoUser.MagSize`, `CurMagCount` (get and set), `CurrentAmmo`: all **real**
(`Standalone/Comps/CompAmmoUser.cs:39-77`). `GenExplosionCE.DoExplosion`: **real** vanilla explosion, `height` ignored
(`Standalone/Util/GenExplosionCE.cs:13-45`).

**Conclusion.** Works by reading: damage at low health or fire can set off the magazine, scaled by the load, empty it
and destroy the turret. Parts that wait for phase 5: the bullet branch of the chance scales by
`dinfo.ArmorPenetrationInt` against CE-scale thresholds (`CompProperties_TurretAmmoCookOff.cs:202-227`), and vanilla
penetration values are on a 0-1 scale, so bullets almost always count as "low penetration" [inferred]; the explosion
passes CE-scale `armorPenetration` into the vanilla explosion (`CompTurretAmmoCookOff.cs:190`, `:209-232`; already in the
phase 2 Outcome). The kernel loses the magazine when a turret is destroyed (`Building_TurretGunCE.cs:16-18`), so
`RemoveSpilledAmmoAround` finds nothing; harmless.

Adjacent, not this comp: CE's own ammo items explode or cook off when burned or destroyed (`AmmoDef.detonateProjectile`
and `cookOffProjectile`, which AMC's defs set, e.g. `Common/Defs/Ammo/406mm2A3.xml:56`). The kernel parses those fields
but nothing acts on them (`Standalone/Things/AmmoThing.cs`, `Standalone/Comps/CompExplosiveCE.cs:5-9`). No phase lists
this.

**Fix.** None for phase 4.

**Tests.** Headless: full magazine, set HP below `hitPointsPercentThreshold`, apply `Bomb` damage repeatedly (or set the
turret burning and advance 250-tick intervals) until it cooks off: `CurMagCount` 0, a pawn beside it is damaged, the
turret is destroyed if `destroyTurretOnCookOff`. To avoid the random chance, call the private `TriggerCookOff` by
reflection. Windowed: the text mote and message.

## 10. Impact decals

**Files [read].** `Shared/HarmonyPatches_ImpactGroundDecals.cs`, `Shared/ImpactGroundDecalExtension.cs`,
`Shared/MapComponent_ImpactDecalManager.cs`. `ImpactGroundDecalExtension` on 46 projectile defs.

**Attachment [read].** `[HarmonyPatch(typeof(ProjectileCE), nameof(ProjectileCE.Impact))]` prefix (`:13-119`). In
Standalone, `ProjectileCE` is the kernel class whose only declared `Impact` is the public `Impact(Thing)`
(`Standalone/Things/ProjectileCE.cs:172-175`; the vanilla two-argument override lives in `ProjectileKernelBase`), so the
attribute is unambiguous. The kernel calls it once per impact: vanilla `Impact(Thing, bool)` → `KernelImpact` →
`Impact(Thing)` (`ProjectileKernelBase.cs:39-43`).

**Kernel members [read].** `Map`, `def`, `DamageAmount` (real), `ExactPosition` (real; y is always 0, so
`IsGroundImpact` is always true for the kernel), `landed` (real), `ProjectileCE_Explosive.ticksToDetonation`
(**neutral**, always 0; only matters when `explosionDelay > 0`, which no AMC def sets), `CompProperties_ExplosiveCE`
(real data).

**Conclusion.** Works as with CE by reading: a crater on soil/sand and soot on any solid ground, none on water or
"Space". The prefix runs after the subclass's damage or explosion in the kernel (subclasses call `base.Impact` last,
`BulletCE.cs:8-12`, `ProjectileCE_Explosive.cs:19-31`); that does not change the decal. Indirect shells land at once on
the aimed cell (TODO 18), so they still decal there. Straddle: decals from airburst detonations wait for airburst
(phase 5; the shared code excludes those by altitude, which the flat kernel cannot express).

**Tests.** Headless: fire an HE shell at a soil cell and a water cell; the manager's `activeDecals` count (reflection)
rises once for soil, not for water. Windowed: the look of crater and soot and their fade.

## 11. Tracers

**Files [read].** `Shared/CompProjectileTracer.cs`, `Shared/CompProperties_ProjectileTracer.cs`. Also
`Shared/CompTestLine.cs` (`CompTracerLine`) and `Shared/CompProperties_TestLine.cs`.

**Attachment [read].** No patch. `CompProjectileTracer` is a projectile comp drawn in `PostDraw`; vanilla
`Projectile.DrawAt` ends with `Comps_PostDraw()` and vanilla `Projectile.Tick` calls `ThingWithComps.Tick` (comps
tick), and the kernel's sealed overrides call those (`ProjectileKernelBase.cs:27-30`, `ProjectileCE.cs:166-169`). Its
direction comes from `ProjectileCE.velocity` (`:88-101`), which the kernel sets on launch (`ProjectileCE.cs:130-131`).

**Defs [read].** `CompProperties_ProjectileTracer` is on exactly two defs, `Airburst_Fragment` and
`Airburst_Fragment_Large` (`Common/Defs/Ammo/Projectiles_Fragments.xml`), which are referenced only from
`CompProperties_AirburstFragments` lists, which only `ProjectileCE_Airburst` throws, and that shell does not airburst in
Standalone (`Shared/ProjectileCE_Airburst.cs:31-41`, the `PHASE5` switch).

`CompTracerLine` (turret comp, called from the TryCastShot postfix at `Shared/HarmonyPatches.cs:1349-1353`) is used by
no live def: its only reference is `Common/Defs/ThingDefs_Buildings/Naval Guns/100mmModel1953.xml.bak`. Dead code in
both modes.

**Conclusion.** Runs but has nothing to show: no projectile with a tracer is ever spawned in Standalone today. By
reading, the comp would work on a kernel fragment. Waits for phase 5 (fragments, airburst).

**Fix.** None in phase 4, unless the owner wants tracers on ordinary shells (a def change).

**Tests.** Headless: spawn an `Airburst_Fragment` and launch it with the kernel's 8-argument `Launch` at a far cell;
the comp exists and its `ticksAlive` advances. Windowed: the line.

## 12. Scattered sparks

**Files [read].** `Shared/CompScatteredSparks.cs` (comp, props and two patches). On one def, `Airburst_Fragment`.

**Attachment [read].** A **postfix** on `ProjectileCE.Impact` (`:121-130`) and a postfix on vanilla `Projectile.Impact`
that skips `ProjectileCE` (`:132-144`). `OnImpact` returns at once when `parent.Map == null` (`:72`).

In the kernel, `ProjectileCE.Impact(Thing)` ends with `VanillaImpact` → vanilla `Projectile.Impact`, which destroys the
projectile; `Thing.Map` is null once `mapIndexOrState` is negative (decompiled `Verse.Thing`), so the postfix always
sees no map. CE's `ProjectileCE.Impact` also destroys the projectile as its last statement (decompiled), so the same
holds in CE mode [inferred; not observed in a run].

**Conclusion.** Does nothing in Standalone, and by reading does nothing in CE mode either. Also no carrier until
fragments exist (phase 5).

**Fix.** Make it a prefix (or read the map and position before the original runs). That changes CE-mode behaviour (the
sparks would start to appear), so it needs the owner's decision under the anti-goal "never change CE-mode behaviour".

**Tests.** Headless: count flecks created (`map.flecks`, or a Harmony probe on `FlecksCreate`) when a spawned
`Airburst_Fragment` impacts. Settles the CE question too if run once in CE mode. Windowed: the look.

## 13. Nuclear effects

**Files [read].** `Shared/HarmonyPatches_NuclearDetonation.cs`, `Shared/NuclearDetonationExtension.cs`,
`Shared/MapComponent_NuclearDetonationManager.cs`. Extension on one projectile, `Bullet_406mm2A3_indirect_Nuclear`,
fired by the 406mm 2A3 as an ammo of its set (`Common/Defs/Ammo/406mm2A3.xml:17`,
`Common/Defs/ThingDefs_Buildings/Howitzers/406mm2A3.xml:172`).

**Attachment [read].** Prefix on the kernel's `ProjectileCE.Impact(Thing)` (`:15-73`), which starts the manager's
four-zone timeline; zone 1 is the shell's own explosion (vanilla, radius 50, `BombSuper`).

**Kernel members [read].** `Map`, `ExactPosition`, `Position`, `launcher`, `equipmentDef`, `def`, `landed`: real;
`ticksToDetonation`: neutral (irrelevant, no delay).

**Conclusion.** Works on the same map by reading: the indirect shell lands on the aimed cell at once (TODO 18) and
the timeline starts. Waits for phase 5: the manager's damage uses fixed armour penetration values written for CE's
scale (2, 5, 50 and 20 at `MapComponent_NuclearDetonationManager.cs:335-341`, `:663-700`), which on vanilla's scale
mean full penetration [inferred], so the blast is harsher than in CE. Waits for phase 6: the cross-map nuclear shell.

**Tests.** Headless: launch the nuclear shell at a far cell (or fire the 2A3 at a cell); the manager's event list gains
an entry, pawns in zone 2 take damage within the wave time, buildings in the roof-collapse radius lose roofs, fallout
hediffs appear after `zone4StartDelayTicks`. Windowed: flash, wave, glow.

## 14. Status overlay

**Files [read].** `Shared/TurretStatusOverlayDrawer.cs`. Drawn from `Postfix_TurretDrawAt` (`Shared/HarmonyPatches.cs:1561`)
on the kernel's `DrawAt`. NO_FCS when the FCS comp is empty and power is on (`:52-60`); NO_AMMO for any AMC turret
whose gun's `CompAmmoUser` uses ammo, has a magazine and is empty (`:62-73`). Textures `Things/Icons/NO_FCS` and
`NO_AMMO` exist in `Common/Textures`.

**Kernel members.** `Gun`, `CompAmmoUser.UseAmmo/MagSize/CurMagCount`: real. `TurretBarrelAnimationMod.ModContent`:
set by the payload's `Mod` constructor, which the loader runs in both modes (`Source/AMC.Loader/LoaderMod.cs:159-172`).

**Conclusion.** Works as with CE by reading. **Tests.** Headless can only evaluate the two private predicates by
reflection (`ShouldShowNoFcs`, `ShouldShowNoAmmo`); the drawing needs a windowed game.

## 15. Fabricator personality

**Files [read].** `Shared/CompFabricatorEye.cs`, `Shared/CompFabricatorThoughts.cs`, `Shared/CompProperties_FabricatorEye.cs`,
`Shared/CompProperties_FabricatorThoughts.cs`, `Shared/MapComponent_FabricatorBubbles.cs`, `Shared/FabricatorTopicDef.cs`,
`Common/Defs/FabricatorTopics/`; GUI hook on vanilla `MapInterface.MapInterfaceOnGUI_BeforeMainTabs`
(`Shared/HarmonyPatches.cs:2296-2320`). On the Ammo Fabricator (`Common/Defs/ThingDefs_Buildings/AmmoFabricator.xml:67`,
`:122`).

**Backend dependency [read].** None: no `CEBackend`, `Backend.` or CE type in these files; the only reflection is the
optional Interaction Bubbles mod (`MapComponent_FabricatorBubbles.cs:186-191`). **Conclusion:** works as with CE by
reading. **Tests.** Headless: after a crafting cycle or a colonist approaching, the bubble map component holds an entry
and the thoughts comp's timers advance. Windowed: the eye and bubbles.

## 16. Settings

**Files [read].** `Shared/AMCSettings.cs`, `Shared/Main.cs`. The loader constructs the payload's `Mod` subclass and
registers it in `runningModClasses` in both modes (`Source/AMC.Loader/LoaderMod.cs:159-172`, `:257-273`), so the
settings load and the Options entry exists.

**Conclusion.** Works. Options with no effect in Standalone: sway, recoil and spread reduction and "show accuracy
override" (consumers: `Shared/HarmonyPatches_AccuracyControl.cs`, `Shared/CompProperties_AccuracyOverride.cs`, whose CE
targets the kernel lacks; phase 5), "ballistics overlay" and "targeting overlay" (consumers only in `BackendCE/`;
"Off" in the design), and logging channels for CE-only paths (elevation, clamping, vertical angle). **Fix:** hide those
rows when `!Backend.IsCE` (a `Shared/` edit; the CE payload's UI stays as it is because the branch is a constant).
**Tests.** Headless: `TurretBarrelAnimationMod.settings` is non-null and the type is in `runningModClasses`. Windowed:
the Options page.

## 17. Muzzle Flash compatibility

**Files [read].** `Shared/HarmonyPatches.cs:2091-2294`, `Shared/AMCSettings.cs:92-93`, `Patches/Muzzle Flash.xml`
(58 `MuzzleFlashProps` additions on AMC gun defs; the root `Patches/` folder loads in both modes).

**How Muzzle Flash works [read, decompiled 1.7 assembly, described].** It postfixes vanilla `Verb.TryCastNextBurstShot`
and spawns its flash when the verb is the primary verb of a `CompEquippable` and the gun def has its props. The kernel
verb satisfies both.

**AMC's patches.** Prefix and postfix on vanilla `Verb.TryCastNextBurstShot` (all verbs), postfix on
`CEBackend.Verb_LaunchProjectileCE.TryCastShot` (kernel: declared), prefix on `MuzzleFlashUtility.SpawnMuzzleFlash`.
The gate reads `TurretTrackingUtility.GetAuthoritativeBarrelRotation` (real for the kernel).

**Conclusion.** Works as with CE by reading. **Tests.** Headless with Muzzle Flash loaded: count `SpawnMuzzleFlash` calls
per burst against shots fired, including a burst cut short by an empty magazine (no extra flash). Windowed: placement.

## 18. SOS2 compatibility

**Files [read].** `Patches/SaveOurShip2.xml` only: adds `SaveOurShip2.PlaceWorker_OnShipHull` to the `placeWorkers` of
`AMCTurretBase` and `AMCArtilleryBase` (`Common/Defs/ThingDefs_Buildings/TurretBuilding_Base.xml:20`, `:134`; both
have a `placeWorkers` list at `:90` and `:196`). No C#. Decal code skips "Space" terrain
(`HarmonyPatches_ImpactGroundDecals.cs:147-160`).

**Conclusion.** Works, mode-independent. **Tests.** Headless with SOS2 loaded: the resolved turret defs list the place
worker. Windowed: building on a hull, firing in space.

## 19. Fire modes (auto, burst, single)

**Files [read].** `Standalone/Comps/CompFireModes.cs`, `Standalone/Data/CompProperties.cs:47-61`,
`Standalone/Verbs/Verb_ShootCE.cs`. `CompProperties_FireModes` on the guns of 23 turrets.

**State [read].** The kernel comp stores `CurrentFireMode` (default `AutoFire`) and `CurrentAimMode` (default
`AimedShot`) and saves them; `Verb_ShootCE.ShotsPerBurst` honours the mode (`:9`, `:18-30`). There is no gizmo (the
comp's own summary says so, `:5`), the kernel turret's `GetGizmos` yields only vanilla's and the ammo gizmos
(`Building_TurretGunCE.cs:278-289`), and vanilla never shows a turret gun's comp gizmos.

**What CE does [read, described].** CE's turret yields the gun's fire-mode and aim-mode toggles. The available fire
modes are: automatic when the verb's burst is above one shot or single shot is forbidden; burst when
`aimedBurstShotCount` is above one and below the verb's burst; single unless forbidden. Aim modes: aimed always,
snapshot and suppressive fire unless `noSnapshot`. On a new comp, or when the current mode is unavailable, the fire mode
becomes the first available one and the aim mode becomes `aiAimMode`.

**Conclusion.** Runs but does nothing: always automatic fire, aimed shot. A gun whose verb fires single shots behaves
the same as CE's default (CE's first mode would be single, the kernel's automatic burst equals one shot). Barrel
burst-count overrides apply on top in both modes.

**Smallest fix (kernel only).** Kernel `CompFireModes` builds the available lists from the props and the verb as above;
the kernel turret's `GetGizmos` yields a fire-mode toggle and, where available, an aim-mode toggle for the player's
turrets. Aim mode has no combat effect until phase 5, but `SuppressFire` already switches off preserve ammo, spray
discipline and prioritize closest once those hooks exist.

**Tests.** Headless: enumerate the turret's gizmos; set the mode through the harness setter; projectiles per burst
follow the mode; the mode survives save and load. Windowed: the gizmo icons.

## 20. Direct/indirect mode swap

**Files [read].** `Shared/CompTurretModeSwap.cs`, `Shared/CompProperties_TurretModeSwap.cs`, `Shared/CompDelayedRotation.cs`.
On 26 turret defs.

**Flow [read].** The gizmo action destroys the turret (`:181`), spawns the alternate def (`:189`), and restores FCS,
toggles, power, cooldown, heat, forced target, rotation, gunner and magazine. By-name lookups and their kernel result:

| Line | Lookup | Kernel has | Result |
|---|---|---|---|
| `:73` | field `burstWarmupTicksLeft`, public+non-public | property (kernel) over vanilla's protected field | field found (base protected fields are returned): real |
| `:197` | field `NonSnapTurretRot`, public+non-public | **property** | null: the restore is silently skipped |
| `:352` | property `Gun` | property | real |
| `:373` | field `NonSnapTurretRot` (read) | property | null; falls back to field `top` → `CurRotation`: real |
| `:386` | fields `top`, ... | vanilla protected field | real |
| `:412`, `:430` | field `forcedTarget`, non-public | vanilla `Building_Turret` protected field | real |
| `:449` | property `ManningPawn` | vanilla | real |
| `:485`, `:503` | field `burstCooldownTicksLeft`, **default flags** (public only) | vanilla protected field | null: cooldown not saved or restored (TODO 14) |
| `:521-534` | `Backend.Type("CompAmmoUser")`, property `CurMagCount`, field `currentAmmoInt` (non-public) | property; private field declared on the kernel class | real |
| `:561-570` | properties `CurrentAmmo`, `SelectedAmmo`, `CurMagCount` (set), `MagSize` (get) | all properties with the needed accessors | real |
| `:264` | `CompPower.SetUpPowerVars` | vanilla | real |
| `CompDelayedRotation.cs:84`, `:107` | field `top`, property `CurRotation` (set) | vanilla | real |

The missing restore at `:197` is made good 2 ticks later: the swap adds a `CompDelayedRotation` (`:308-320`) which, for a
kernel turret with `NonSnap`, calls `TurretTrackingUtility.SyncTurretRotationFields` and sets `top.CurRotation`
(`CompDelayedRotation.cs:94-117`). So the barrel shows a default angle for 2 ticks and then the saved one [inferred]; in
CE the field restore makes it immediate.

**Conclusion.** Works by reading, with three faults: (1) burst cooldown not carried (TODO 14, now also for kernel
turrets); (2) a swap of an empty turret away from the home map or for another faction gives a full magazine (TODO 41:
the new turret has no `everSpawned` mark, `Building_TurretGunCE.cs:113-121`, and the restore runs only when the old
count was above 0, `:330-334`); (3) the 2-tick rotation glitch above (cosmetic). Swapping to the indirect variant gives
a mortar verb whose flight is phase 5 (TODO 18).

**Smallest fix.** `:485`/`:503`: add `BindingFlags.Instance | Public | NonPublic` (CE's field is public, so CE is
unchanged); `:197`: accept a property as well as a field; TODO 41: restore the magazine count even when it is 0 (CE has
the same free-magazine behaviour, so this changes CE mode; owner's call) or carry the first-spawn mark.

**Tests.** Headless: swap a turret with a known magazine, forced target, gunner, FCS item and cooldown; the new
turret's `CurMagCount`, `CurrentAmmo`, `ForcedTarget`, FCS item, gunner's job and cooldown match; an empty turret
swapped on a non-home map stays empty (after the fix); `top.CurRotation` equals the saved angle after 3 ticks.

---

## A. Every by-name or reflection lookup in `Shared/`

Method: `grep` for `AccessTools.*`, `Traverse`, `GetField(s)`, `GetProperty`, `GetMethod(s)`, `TypeByName`,
`GetTypeInAnyAssembly`, `Backend.Type`, `Backend.FullName`, `"Combat` in `Shared/*.cs` (254 hits including false
positives such as "TraverseTime"). `nameof(...)` with a compile-time type cannot miss and is not listed. Lookups whose
target is a vanilla or third-party type behave the same in both modes; they are grouped at the end. Verdicts: **ok** =
found with the right kind; **miss (same in CE)** = finds nothing in either backend; **miss (Standalone)** = finds
nothing only in the kernel; **kind mismatch** = a member of that name exists with another kind.

### A.1 Lookups whose answer depends on the backend

| file:line | Looked up | Expected kind | Kernel has | Verdict |
|---|---|---|---|---|
| `HarmonyPatches.cs:257`, `:1122`, `:1515`; `HarmonyPatches_AccuracyControl.cs:134`; `HarmonyPatches_TurretViewTransfer.cs:55` | type `Building_TurretGunCE` | type | type | ok |
| `HarmonyPatches.cs:272`, `:444`, `:1758` | type `Verb_ShootCE` | type | type | ok |
| `HarmonyPatches.cs:275` | `ShotsPerBurstFor` | method | public virtual method | ok |
| `HarmonyPatches.cs:293` | `BurstComplete` | method | protected override | ok |
| `HarmonyPatches.cs:303` | `DrawAt` | method | protected override | ok |
| `HarmonyPatches.cs:400`, `:406` | types `Building_Turret_MultiVerbs`, `Building_CIWS_CE` | type | types | ok |
| `HarmonyPatches.cs:414-438` | getters `Active`, `IsOperational`, `CanSetTarget`; methods `TryFindNewTarget`, `Tick` (walking base types) | property, method | `Active`: vanilla's; `IsOperational`, `CanSetTarget`: none anywhere in 1.7; `TryFindNewTarget`: vanilla's; `Tick`: kernel's | `Active`, `TryFindNewTarget`, `Tick` ok; `IsOperational`, `CanSetTarget` **miss (same in CE)** |
| `HarmonyPatches.cs:445` | `CanHitTarget` on `Verb_ShootCE` (walking base types) | method | declared on kernel `Verb_LaunchProjectileCE` | ok |
| `HarmonyPatches.cs:504` | full name `Backend.FullName("CompAmmoUser")` compared to comp types | type name | kernel `CompAmmoUser` | ok (logging) |
| `HarmonyPatches.cs:507`, `:509` | `CurMagCount`, `HasAmmo` | property | properties | ok (logging) |
| `HarmonyPatches.cs:508` | `IsReloading` on the ammo comp | property | none (the kernel flag is `Building_TurretGunCE.isReloading`) | miss (same in CE, TODO 23), logging |
| `HarmonyPatches.cs:654-772` | `HasAmmo`, `CurMagCount`, `UseAmmo` (type name compared by simple name "CompAmmoUser") | property | properties | ok (diagnostics) |
| `HarmonyPatches.cs:846` | type `TurretTop` | type | none | miss (same in CE, TODO 23) |
| `HarmonyPatches.cs:901`, `:1739`, `:1979`; `HarmonyPatches_AccuracyControl.cs:49`, `:76`, `:99`, `:176`; `HarmonyPatches_TurretViewTransfer.cs:135` | type `Verb_LaunchProjectileCE` | type | type | ok |
| `HarmonyPatches.cs:909`; `HarmonyPatches_AccuracyControl.cs:179`; `:2140` (typed) | `TryCastShot` | method | protected override | ok |
| `HarmonyPatches.cs:924` | `IncrementBarrelCount` | method | none | **miss (Standalone)**: muzzle offset lost (section 1) |
| `HarmonyPatches.cs:949` | all `ShiftTarget` methods | method | none | miss (Standalone): clamping, phase 5 |
| `HarmonyPatches.cs:1023`, `:1034`, `:1047` | `WarmupComplete`, `Reset`, declared `TryStartCastOn` returning bool | method | declared overrides | ok |
| `HarmonyPatches.cs:1096`, `:1488` | `Caster` | property | vanilla `Verb.Caster` | ok |
| `HarmonyPatches.cs:1105`, `:1495`; `:1881` (on `BaseType`) | `caster` | field | vanilla `Verb.caster` | ok (`:1881` only runs if `IncrementBarrelCount` were patched) |
| `HarmonyPatches.cs:1149` | `top` (public+non-public) | field | vanilla protected field | ok |
| `HarmonyPatches.cs:1156` | `CurRotation` on the top | property | vanilla | ok |
| `HarmonyPatches.cs:1177` | `EquipmentSource` | **field** | vanilla property | kind mismatch (same in CE); logging gets null equipment |
| `HarmonyPatches.cs:1181`, `:1182` | `CurrentTarget` property, then `currentTarget` field | property / field | vanilla both | ok |
| `HarmonyPatches.cs:1199`, `:1200` | `ShotHeight` property, `shotHeight` field | property / field | neither | miss (Standalone); falls back to `GetCustomBarrelHeight`, logging |
| `HarmonyPatches.cs:1220`, `:1228`, `:1236`, `:1251`, `:1257`, `:1263` | `shotSpeed`, `shotAngle`, `shotRotation`, `rotationDegrees`, `lastShotRotation`, `newTargetLoc` on the verb | field | none | miss (Standalone); logging defaults |
| `HarmonyPatches.cs:1312` | `ShotSpeed` | property | none | miss (Standalone): high-RPM spacing uses 100 |
| `HarmonyPatches.cs:1322` | `TryCastShot` on the instance type | method | kernel override | ok (extra high-RPM shots) |
| `HarmonyPatches.cs:1591`, `:1609` | fields/properties `parentTurret`, `turret`, `parent`, ... on a CE `TurretTop` | field, property | unreachable (type missing) | dead |
| `HarmonyPatches.cs:1742`, `:1761` | declared getter `ShotHeight` | property | none | miss (Standalone), phase 5/Off |
| `HarmonyPatches.cs:1748` | declared `CanHitCellFromCellIgnoringRange` | method | none | miss (Standalone) |
| `HarmonyPatches.cs:1768`, `:1771` | type `CollisionVertical`, declared `CalculateHeightRange` | type, method | type, private static method | ok (no effect on kernel flight) |
| `HarmonyPatches.cs:1918` | `multiBarrelIndex` | field | none | unreachable in Standalone |
| `HarmonyPatches.cs:2001`, `:2005` | type `ProjectileCE`; `Launch(Thing, Vector2, float×4, Thing, float)` | type, method | both exist | ok, but never called for turret shots (section 1) |
| `HarmonyPatches.cs:2053` | `ExactPosition` | property | kernel `new virtual` property | ok (never reached) |
| `HarmonyPatches_AccuracyControl.cs:56`, `:79`, `:106` | `GetSwayVec`, `GetRecoilVec`, `ShiftVecReportFor(LocalTargetInfo)` | method | none | miss (Standalone), phase 5 |
| `HarmonyPatches_AccuracyControl.cs:137` | `Tick` on the backend turret | method | kernel override | ok |
| `HarmonyPatches_AccuracyControl.cs:213` | `burstWarmupTicksLeft` via `AccessTools.Field` | field | vanilla protected field (walks base types) | ok |
| `HarmonyPatches_AccuracyControl.cs:299`, `:300` | `spreadDegrees`, `swayDegrees` on `ShiftVecReport` | field | unreachable | dead in Standalone |
| `HarmonyPatches_AccuracyControl.cs:527`, `:533` | `caster` field, `CasterPawn` property | field, property | vanilla | ok |
| `HarmonyPatches_EnclosedTurret.cs:203`, `:206`, `:212` | type `CompSuppressable`; `CanReactToSuppression`, `AddSuppression` | type, property, method | none | miss (Standalone); design "Off" |
| `HarmonyPatches_RotationClamping.cs:19-20` | `FieldRefAccess<Verb_LaunchProjectileCE,int>("numShotsFired")` (static initializer; would throw if missing) | field | protected field (`Verb_LaunchProjectileCE.cs:19`) | ok |
| `HarmonyPatches_RotationClamping.cs:116-158`, `:218`, `:260-273` | `shotRotation`, `lastShotRotation`, `rotationDegrees`, `shotAngle`, `lastShotAngle`, `angleRadians`, `CurrentTarget` | field, property | not reached (`ShiftTarget` not patched) | dead in Standalone |
| `HarmonyPatches_TurretViewTransfer.cs:58-59` | `TargSearcher` method, then getter, on the backend turret | method | vanilla's private method (inherited) | found; skipped by the guard; misleading log |
| `HarmonyPatches_TurretViewTransfer.cs:139` | `CanHitTargetFrom` with `root` not declared on `Verb` | method | none | none to patch (vanilla ones patched in step 4): ok |
| `CompTurretBarrel.cs:260`, `:293`, `:319` | `top`, `Top`, `turretTop`, ... (fields then properties) | field | vanilla protected field `top` found first | ok |
| `CompTurretBarrel.cs:1261`, `:1280`, `:1300`, `:1335`, `:1354`, `:1374`, `:1394`, `:1424` | on the top: `curRotationInt` field, `curRotation` field, `CurRotation` property, ... `GetRotation` method | various | vanilla `TurretTop.curRotationInt` private field found first | ok (only when the authoritative read is NaN) |
| `CompTurretBarrel.cs:1438` | `CurRotation` on the turret | property | none | unreachable fallback |
| `CompTurretBarrel.cs:1832-1856` | turret `CurrentEffectiveVerb`/`CurrentVerb`, then `verbProps` / `VerbProps` as **property**, then `warmupTime` as **property** | property | `verbProps` and `warmupTime` are fields | kind mismatch (same in CE): always the 0.5 s fallback |
| `CompTurretBarrel.cs:1913`, `:1917` | `AccessTools.Field(Building_TurretGunCE, "burstWarmupTicksLeft" / "holdFire")` | field | vanilla protected / private fields (AccessTools walks base types) | ok |
| `CompTurretBarrel.cs:1966-1967` | `CurrentTarget` / `currentTarget` property | property | unreachable (the `Building_Turret` branch returns first) | n/a |
| `CompTurretModeSwap.cs` | see the table in section 20 | | | two misses: `NonSnapTurretRot` (kind) and `burstCooldownTicksLeft` (flags) |
| `CompTurretSmoker.cs:602` | `NonSnapTurretRot` | field | **property** | kind mismatch (Standalone); falls back to `top` (`:610`, `:617`): ok |
| `CompDelayedRotation.cs:84`, `:107` | `top` field; `CurRotation` property | field, property | vanilla | ok |
| `CompTestLine.cs:89`, `:96` | `top`, `CurRotation` | field, property | vanilla | ok (dead comp) |
| `CompProjectileTracer.cs:117`, `:134-135`, `:149` | `velocity` field; `DrawRotation`/`ExactRotation` property; `exactRotation` field | field, property | kernel `velocity` public field; vanilla `ExactRotation` property | ok (fallbacks; kernel takes the `ProjectileCE` branch at `:88` first) |
| `CompAirburstFragments.cs:153` | `Thing.Tick` (instance, non-public) | method | vanilla protected virtual | ok (phase 5 path) |

### A.2 Lookups on vanilla or third-party types (same in both modes)

| file:line | Looked up | Verdict |
|---|---|---|
| `HarmonyPatches.cs:45`, `:2128` | `Verb.TryCastNextBurstShot` | ok |
| `HarmonyPatches.cs:53` | getter `Building_TurretGun.CanSetTarget` | **miss in 1.7** (no such property) |
| `HarmonyPatches.cs:91` | `GenDraw.DrawRadiusRing(IntVec3, float)` | ok [not re-checked against 1.7 overloads] |
| `HarmonyPatches.cs:208` | `PlaceWorker_ShowTurretRadius.AllowsPlacing` | ok |
| `HarmonyPatches.cs:380-382` | `currentTargetInt` / `currentTarget` / `targetInt` on `Building_TurretGun` | ok (`currentTargetInt`, protected) |
| `HarmonyPatches.cs:490-493` | `burstWarmupTicksLeft`, `burstCooldownTicksLeft`, `resetTargetTicks`, `holdFire` on `Building_TurretGun` | ok except `resetTargetTicks` (miss in 1.7; logging shows 0) |
| `HarmonyPatches.cs:747` | `CompStunnable.Stunned` | not checked; diagnostics only |
| `HarmonyPatches.cs:1686` | `Verb.ticksToNextBurstShot` | ok |
| `HarmonyPatches.cs:2095-2096`, `:2125`; `AMCSettings.cs:92-93` | `MuzzleFlash.MuzzleFlashUtility`, `SpawnMuzzleFlash`, `MuzzleFlash.Patch.HarmonyPatch_Verb` | ok (names match the Muzzle Flash 1.7 assembly) |
| `HarmonyPatches.cs:2300` | `MapInterface.MapInterfaceOnGUI_BeforeMainTabs` | ok |
| `HarmonyPatches_AccuracyControl.cs:125`, `:157` | `Building_TurretGun.Tick`; `Verb.CanHitTargetFrom(IntVec3, LocalTargetInfo)` | ok |
| `HarmonyPatches_EnclosedTurret.cs:22-185`, `:232` | Pawn and renderer draw methods, `PreApplyDamage`, `TryAttachFire`, `AmbientTemperature`, hediff givers, `PawnRenderer.pawn` | ok [inferred from patch counts pinned in `phase2.matrix.json`; not re-checked one by one] |
| `HarmonyPatches_OpenTopTurret.cs:16-17`, `:25`, `:40`, `:49`, `:82`, `:90`, `:125-126`, `:163` | `Pawn_DrawTracker.pawn`/`DrawPos`, `Pawn_RotationTracker` methods and `pawn`, `DamageWorker.ExplosionDamageThing`/`ExplosionAffectCell` | ok [same caveat] |
| `HarmonyPatches_TurretViewTransfer.cs:29-30`, `:87`, `:111` | `Building_TurretGun.TargSearcher` (method), `GenSight.LineOfSight`, `Verb.CanHitTargetFrom` | ok |
| `CompTurretBarrel.cs:1502`, `:2383` | `Graphic_Collection.subGraphics` | ok |
| `CompTurretModeSwap.cs:264`, `:598`; `CompAmmoCapacitor.cs:604` | `CompPower.SetUpPowerVars`; `GenPlace` methods | ok |
| `MapComponent_FabricatorBubbles.cs:186-191` | `Bubbles.Settings.Activated` (optional mod) | ok when present |
| `DevAgentBridge.cs:83-89`, `:496-510`, `:657`, `:1045` | `Root.Update/OnGUI`, arbitrary types by name (dev tool), `PawnGenerator`, `ITab_AmmoCapacitor.SelectExistingTicket` | dev tool; not a feature |
| `Backend.cs:54` | `AccessTools.TypeByName(Namespace + "." + name)` | the mechanism behind every `Backend.Type` row above |

## B. Shared patches on vanilla types that now reach kernel turrets but never reached CE turrets

CE's `Building_TurretGunCE` derives from `Building_Turret`, not `Building_TurretGun`, and CE's
`Verb_LaunchProjectileCE` overrides several vanilla `Verb` virtuals without calling them. The kernel builds on
`Building_TurretGun` and vanilla `Verb_LaunchProjectile`, so these vanilla patches newly reach AMC turrets:

| Patch | Target | Effect on a kernel turret | Wanted? |
|---|---|---|---|
| `Postfix_TurretGun_Active` (`HarmonyPatches.cs:787`) | `Building_TurretGun.Active` | FCS requirement (section 5). CE turrets got the same from the patch on CE's own `Active` | Yes; equivalent |
| `Postfix_TurretGun_CanSetTarget` (`:53-60`, `:420-421`) | `Building_TurretGun.CanSetTarget` | none: the property does not exist in 1.7 | Dead code; delete or retarget (the phase 2 Outcome said it applies; it does not) |
| `Postfix_TurretGun_IsOperational` (`:417-418`) | `IsOperational` | none: does not exist | Dead code |
| `Postfix_TurretGun_TryFindNewTarget` (`:524-553`) | `Building_TurretGun.TryFindNewTarget` | (1) drops a found target that is on the spray-discipline ineffective list: no effect today, the list stays empty without the `BackendCE` glue; (2) for a class whose name contains "CIWS" (`Building_CIWS_CE`, 2 defs) with no target found: searches all hostile pawns again with verb 0, ignoring vanilla's rules (prisoners, `MachinesLike`, thick roof for overhead fire, threat flags), checks line of sight with `CompTurretPrioritizeClosest.CanHitTargetWithLoS`, and writes `currentTargetInt` by reflection (`:604-608`); (3) logging | (1) yes, once spray glue exists. (2) redundant: the kernel's multi-verb turret already searches with its ordinary verb (`Building_Turret_MultiVerbs.cs:13-37`), and the fallback can pick targets vanilla rejects. Suggest guarding it to CE turrets until phase 7 [owner decision] |
| `Postfix_TurretGun_Tick` (`:462-522`) | `Building_TurretGun.Tick` | logging only; skipped for the kernel's base call (`:466`) | Harmless |
| `Postfix_TurretWarmupScale` (`HarmonyPatches_AccuracyControl.cs:206`) | `Building_TurretGun.Tick` | skipped for the kernel's base call; the kernel's own `Tick` patch does the scaling | Yes; equivalent |
| `Postfix_CanHitTargetFrom` (FCS range, `HarmonyPatches_AccuracyControl.cs:245`) | `Verb.CanHitTargetFrom(IntVec3, LocalTargetInfo)` | an FCS with `rangeMultiplier > 1` (1.10, 1.25) lets the verb accept targets up to that range; automatic target search still uses the verb's base range [inferred], so in practice forced targets beyond base range | **New behaviour CE turrets never had** (CE overrides the method). Owner decision |
| `Postfix_TargSearcher` (`HarmonyPatches_TurretViewTransfer.cs:166`) | `Building_TurretGun.TargSearcher` | view transfer | Yes; CE turrets got it from the patch on CE's own method |
| `Prefix_CanHitTargetFrom` (view transfer, step 4) | `Verb.CanHitTargetFrom` overloads with `root` | view transfer | Yes; CE got it on CE's own overloads (step 5) |
| `Postfix_Verb_ShootCE_CanHitTarget` (`:618`) | the kernel's declared `CanHitTarget` | logging | Harmless |
| `Patch_Projectile_Impact_ScatteredSparks` (`CompScatteredSparks.cs:132`) | `Projectile.Impact` | skipped for kernel projectiles (`:140`) | Yes |

Patches on vanilla members that already reached CE turrets (no change): `Verb.TryCastNextBurstShot` (RPM, Muzzle Flash
gate), `GenSight.LineOfSight`, `GenDraw.DrawRadiusRing`, `PlaceWorker_ShowTurretRadius.AllowsPlacing`, all pawn and
damage-worker patches, `MapInterface`.

## C. Kernel hook points

### C.1 The turret, verb and projectile flow as built [read]

1. **Turret tick.** Kernel `Building_TurretGunCE.Tick` (`Standalone/Things/Building_TurretGunCE.cs:161-186`) calls
   vanilla `Building_TurretGun.Tick`, then every 300 ticks its reload checks. Vanilla's tick: if `Active`, manned (or
   unmanned) and not stunned, ticks the verbs, then either counts down warm-up, or counts down cooldown and every 15
   ticks calls `TryStartShootSomething`; it also ticks the top (which **snaps** to the target).
2. **A shot is decided.** Vanilla `TryStartShootSomething` (public, **non-virtual**): bails if hold-fire, roofed
   overhead verb, or `!AttackVerb.Available()` (kernel: magazine and reload state, `Verb_LaunchProjectileCE.cs:70-73`);
   target = forced target or `TryFindNewTarget()` (public **virtual**; uses the private `TargSearcher` and private
   `IsValidTarget`). Needed by: prioritize closest (choice), spray discipline (filter), view transfer, FCS (`Active`).
3. **Warm-up starts.** Same method sets the turret's `burstWarmupTicksLeft` from `def.building.turretBurstWarmupTime`
   (or begins the burst at once). There is no method call at this moment; shared code polls the field (barrel pre-spin,
   FCS aim scaling in the `Tick` postfix).
4. **Burst starts.** Warm-up reaches 0 → `BeginBurst` (kernel override) → `AttackVerb.TryStartCastOn` (kernel
   override) → vanilla calls `WarmupComplete` at once for a non-pawn caster → kernel `WarmupComplete` resets
   `numShotsFired`, vanilla sets `burstShotsLeft = ShotsPerBurst` (→ `ShotsPerBurstFor`, barrel burst override) and
   fires the first shot. So "TryStartCastOn" and "WarmupComplete" both mark the burst start, not the warm-up start.
5. **A burst shot leaves.** Vanilla `Verb.TryCastNextBurstShot` (protected, non-virtual; AMC's RPM postfix and Muzzle
   Flash's patches) → `Available()` → kernel `TryCastShot` (`:97-135`): same-map check, projectile from the loaded ammo,
   line-of-sight stop, takes rounds, spawns the projectile at the turret cell and launches it from `caster.DrawPos`
   with vanilla's `Launch`. AMC's postfixes: barrel, smoke, tracer line, Muzzle Flash gate, FCS log. Needed and
   **absent**: a "before shot" point where a shot may be redirected or refused (preserve ammo, spray discipline), an
   "after shot" point that may change `burstShotsLeft` or the target (spray, prioritize notify), and a launch-origin
   point (muzzle offset). The kernel owns `TryCastShot`, so it can call these directly.
6. **Projectile created.** Kernel `ProjectileCE.Launch` (vanilla signature, `ProjectileCE.cs:126-136`) records
   velocity, heading, `FlightTicks`, `LastPos`. The 8-argument `Launch` (`:144-160`) is only for shared code
   (fragments).
7. **Flight.** Vanilla `Projectile.Tick` (sounds, comps tick) and `TickInterval` (movement; every tick on screen,
   in steps off screen) via the kernel's sealed overrides (`ProjectileKernelBase.cs:27-36`, `ProjectileCE.cs:177-190`).
8. **Impact.** Vanilla `Impact(Thing, bool)` → kernel `ProjectileCE.Impact(Thing)` (virtual). Subclasses apply damage
   (`BulletCE`) or explode (`ProjectileCE_Explosive`) **before** calling the base, the base then ends through vanilla's
   impact (destroy). Harmony prefixes on `ProjectileCE.Impact` (decals, nuclear, damage radius, airburst shrapnel smoke)
   run after the subclass's effect; the one postfix (sparks) runs after the destroy.
9. **Burst ends.** `castCompleteCallback` → kernel `BurstComplete` (AMC spin postfix; kernel reload order).
10. **Draw.** Kernel `DrawAt` → vanilla (top, then `Comps_PostDraw` for the barrel's own `PostDraw`) → AMC postfix
    (barrel on top, status overlay).

### C.2 `Standalone/Stubs` and neutral members that shared code calls [read]

`Standalone/Stubs/` holds one class, `VLSTrajectoryWorker` (empty; named by XML `trajectoryWorker`; no shared caller).

Neutral or missing kernel members reached by shared code:

| Member | Kernel behaviour | Shared callers |
|---|---|---|
| `CompFireArc.WithinFireArc` | always true (`Standalone/Comps/CompFireArc.cs:11-14`) | `CompTurretPrioritizeClosest.cs:312`, `:557`; `CompTurretSprayDiscipline.cs:613` |
| `CompFragments.Throw` | does nothing (`Standalone/Comps/CompFragments.cs:12-14`) | `ProjectileCE_Airburst.cs:175` |
| `ProjectileCE_Explosive.ticksToDetonation` | always 0 | `HarmonyPatches_ImpactGroundDecals.cs:30`, `HarmonyPatches_NuclearDetonation.cs:32` |
| `ProjectileCE.RemainingSpeedPct`, `RemainingKineticEnergyPct` | constant 1 | `CompAirburstFragments.cs:81`, `:85` (fragment penetration; phase 5) |
| `ProjectileCE.canTargetSelf`, `castShadow`, `logMisses`, `minCollisionDistance` | stored, unused | `CompAirburstFragments.cs:493-495` and nearby |
| `ProjectileCE.ExactPosition` | y always 0 (flat) | decals (`IsGroundImpact` always true), airburst, open-top shield |
| `Compatibility.BlockerRegistry` | stores callbacks, never calls them | `HarmonyPatches_OpenTopTurret.cs:107-108` |
| `Compatibility.Multiplayer.InMultiplayer` | always false | `CompAirburstFragments.cs:263` (phase 5 path) |
| `AmmoUtility.GetExplosionArmorPenetration` | vanilla penetration, unconverted | `HarmonyPatches_DamageRadius.cs:39` |
| `GenExplosionCE.DoExplosion(height:)` | height ignored | cook-off, damage radius, airburst |
| `CompFireModes.CurrentAimMode` | always `AimedShot` (no gizmo) | `BackendCE/` only today |
| `Building_TurretGunCE.NonSnap` | true for all 56 (they all carry `NonSnapTurretExtension`) but the top snaps | `TurretTrackingUtility.cs:52-61`, `CompTurretBarrel.cs:916`, `CompTurretPrioritizeClosest.cs:221`, `:416`, `CompDelayedRotation.cs:99` |
| `Verb_ShootMortarCE` | identical to `Verb_ShootCE` | mode swap to indirect variants |
| `CompCharges`, `CompVerbDisabler`, `CompCIWSImpactHandler`, `CompExplosiveCE` | empty comps | no shared caller of members; `CompProperties_ExplosiveCE` data read by decals |
| Missing: `Verb_LaunchProjectileCE.IncrementBarrelCount`, `ShiftTarget`, `ShotHeight`, `ShotSpeed`, `Retarget`, `GetSwayVec`, `GetRecoilVec`, `ShiftVecReportFor`, `CanHitCellFromCellIgnoringRange`; `Building_TurretGunCE.targetingWorldMap`, `globalTargetInfo`, `ResetCurrentTarget` (public), `TryStartShootSomething` (virtual), `IsValidTarget` | absent | patches simply not applied; `BackendCE/` glue would need them |

## D. Other findings

- **Dead in both modes:** the `CanSetTarget` and `IsOperational` postfixes (section 5); the CE `TurretTop` draw patch
  (TODO 23); `CompTracerLine` (no live def); `CompTurretBarrel.GetWarmupTimeFromVerb` (kind mismatch, always 0.5 s);
  `CompTurretBarrel.IsCETurret` (TODO 15); scattered sparks (postfix after destroy, section 12).
- **Shared files that are effectively CE-only today:** `HarmonyPatches_RotationClamping.cs` (no `ShiftTarget` in the
  kernel), most of `HarmonyPatches_AccuracyControl.cs` (sway, recoil, spread), `ProjectileCE_Airburst.cs` and
  `CompAirburstFragments.cs` (switched off by `PHASE5`), `OpenTopShield.cs` (never called), the `ShotHeight` and
  `IncrementBarrelCount` parts of `HarmonyPatches.cs`, `TurretTrackingUtility`'s traverse stepping (called only from
  `BackendCE/`). Mod extensions with no Standalone reader: `TurretTrackingExtension` (36 turrets),
  `TurretSuppressionImmunityExtension` (37), `TurretLightPenaltyExtension` (30 guns), `TurretClampingExtension` (28
  guns), `TurretChargeBoostExtension` (1 gun), `CompProperties_AccuracyOverride` (27 turrets). All are phase 5 or "Off".
- **Performance note, both modes:** `Postfix_TurretGun_Active` builds `GetTurretInactiveReason` (reflection) on every
  call that returns false, before the logger checks its setting (`HarmonyPatches.cs:796-802`). `Active` is read every
  tick by every inactive vanilla or kernel turret.
- **Order of `ProjectileCE.Impact` patches:** five attribute patches share one target (decals, nuclear, damage radius,
  airburst smoke prefixes; sparks postfix) with no explicit priority; their relative order is Harmony's default.
  Unchanged by phase 4, but the harness's planned per-target order probe should cover this target.

## E. Not settled by reading

1. Whether scattered sparks ever appear in CE mode (reading says no). One CE-mode run that impacts an
   `Airburst_Fragment` and counts flecks settles it.
2. Whether `GenDraw.DrawRadiusRing(IntVec3, float)` and the pawn-render patch targets all resolve in 1.7: the pinned
   Harmony patch counts in `phase2.matrix.json` imply most do; a per-target list from the harness `harmony_patches`
   probe would settle each.
3. Whether automatic target search ever picks a target beyond base range with an FCS range bonus on a kernel turret
   (reading of vanilla `AttackTargetFinder` says no): a headless run with a 1.25 FCS and a hostile at 1.2 × range.
4. The exact visual effect of the 2-tick rotation gap after a mode swap (windowed check).
