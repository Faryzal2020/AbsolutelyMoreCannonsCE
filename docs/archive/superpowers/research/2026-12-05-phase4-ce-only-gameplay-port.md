# Phase 4 research: the CE-only gameplay files and where they go on the kernel

What the 14 files in `BackendCE/` do, which of them phase 4 ports, where the kernel would call the shared decision classes, how Combat Extended's fire modes behave for a turret, and a proposed cut of the work.

Paths below are relative to `Source/AbsolutelyMoreCannons/` unless they start with `Common/`, `docs/` or `DevTools/`. Line numbers are those of commit `c4117db`.

Combat Extended's behaviour is described in my own words. Names (types, members, settings) are quoted because AMC has to match them. No CE method bodies are reproduced. Vanilla game code is cited by type and method name: the decompiler's line numbers are not stable.

Sources read: all 14 files of `BackendCE/`; `Shared/CompTurretPrioritizeClosest.cs`, `CompTurretPreserveAmmo.cs`, `CompTurretSprayDiscipline.cs` (signatures and the parts named below), `TurretTrackingUtility.cs`, `TurretRecoilResolver.cs` (signatures), `HarmonyPatches.cs` (lines 38-80, 254-620, 1529-1722), `AMCSettings.cs` (overlay settings), the small extension classes; every file in `Standalone/Things`, `Standalone/Verbs`, `Standalone/Comps`, `Standalone/Data/{VerbProperties,Enums,CompProperties,DefExtensions}.cs`; the design `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`; the phase 2 plan's Outcome; `docs/TODO.md`. Decompiled with ilspycmd: vanilla `RimWorld.Building_TurretGun`, `RimWorld.TurretTop`, `RimWorld.BuildingProperties` (defaults), `Verse.Verb`, `Verse.Verb_LaunchProjectile`, `Verse.Verb_Shoot`; Combat Extended (workshop 2890901044) `Building_TurretGunCE`, `CompFireModes`, `CompProperties_FireModes`, `Verb_ShootCE`, `Verb_LaunchProjectileCE`, plus a full-assembly decompile searched for fire-mode users. AMC turret XML under `Common/Defs` was parsed with a script for `CompProperties_FireModes`.

Tags: **[code]** read directly in code, decompiled code or XML. **[inferred]** reasoned from code paths not traced end to end, or not run. Nothing here was run in the game.

---

## Summary

| BackendCE file | What it does for the player | Phase | Kernel call site | Size |
|---|---|---|---|---|
| `HarmonyPatches_PrioritizeClosest.cs` | Unforced turrets engage the nearest worthwhile target inside a vision cone, stay on a target for a commitment window, switch only between bursts | 4 | new override `Building_TurretGunCE.TryFindNewTarget` (`Standalone/Things/Building_TurretGunCE.cs`); shot notice in `Verb_LaunchProjectileCE.TryCastShot` | S (after the targeting hook, M) |
| `HarmonyPatches_PreserveAmmo.cs` | Stops a burst when its target goes down, unless a standing enemy is close to the line of fire | 4 | top of `Verb_LaunchProjectileCE.TryCastShot` (`Standalone/Verbs/Verb_LaunchProjectileCE.cs:97`), before the rounds are taken | S, plus S for a retarget helper |
| `HarmonyPatches_SprayDiscipline.cs` | Rotary guns ("Continuous Firing"): hold the trigger while enemies stay in a narrow cone, walk fire across them a few shots each, drop targets that take no damage | 4 | `TryCastShot` before and after the launch; the target filter in the new `TryFindNewTarget` | M |
| `HarmonyPatches_TargetTracking.cs` | Mid-burst aim tracking; inertial (accelerating, braking) traverse; warm-up held until the head is aligned; shots leave along the barrel | 5 (one small visual piece could be 4) | `Building_TurretGunCE.Tick` (`:161`) after `base.Tick()`; verb's shot direction | phase 5: M-L; visual piece S |
| `HarmonyPatches_TurretRecoil.cs` | Replaces CE's per-shot recoil drift for turrets with AMC's mounted-recoil model; caps a CE projectile's obstacle factor on long bursts | 5 (recoil as an accuracy term); the cap is Off | the phase 5 accuracy function | phase 5 |
| `HarmonyPatches_LightPenalty.cs` | Scales CE's darkness aiming penalty for turrets | 5 | the phase 5 accuracy function | phase 5 |
| `HarmonyPatches_ChargeBoost.cs` | Artillery picks one charge higher than CE would (steeper arcs) | Off | none | - |
| `HarmonyPatches_SuppressionImmunity.cs` | Gunners of some turrets are not suppressed | Off | none | - |
| `HarmonyPatches_CETacticalManagerFix.cs` | Guards against CE errors on dead pawns | Off | none | - |
| `HarmonyPatches_BurstTelemetry.cs` | Log lines for burst start, each shot, burst end | dev tooling | kernel `BeginBurst`/`BurstComplete`/`TryCastShot` (all exist) | S, optional |
| `HarmonyPatches_ProjectileTracking.cs` | Per-tick projectile log; sets the draw rotation of guided projectiles at launch | dev tooling; the rotation is 5 (missiles) | kernel projectile launch (phase 5) | phase 5 |
| `TrajectoryWorkers.cs` | VLS and homing missile flight (delayed guidance, retarget) | 5 | kernel homing projectile | phase 5 |
| `BallisticsTelemetryOverlay.cs` | On-screen ballistics HUD (CE aim layers) | Off (design table) | none | - |
| `TurretTargetingOverlay.cs` | On-screen targeting HUD for the selected turret; also the sink for preserve-ammo and spray-discipline notices | dev tooling (not in the design table) | kernel `WarmupComplete`/`TryCastShot`/`BurstComplete` if ported | L, owner's call |

Fire modes (auto/burst/single gizmo, aim modes on warm-up) are not in `BackendCE/` but are a phase 4 "Same" item; see Part 3. Kernel work: M for the gizmo, M for aim-mode warm-up.

### Ordering constraints (details in Part 4)

1. **A kernel targeting hook first** (override of `TryFindNewTarget` with the kernel's own target validator, a target setter and a reset): prioritize closest needs it; spray discipline's "ignore this armoured target" filter needs it; it also fixes a Standalone-only difference that exists today (spray discipline's filter currently empties the result instead of moving to the next target, Part 2.4).
2. **Shot hooks in the kernel verb** (pre-shot and post-shot call sites inside `TryCastShot`, in CE's order: spray discipline, then preserve ammo, then take rounds and launch, then the post-shot notices).
3. Then prioritize closest, preserve ammo and spray discipline are independent of each other except for the shared order inside `TryCastShot` and the mutual locks the shared comps already enforce.
4. Fire-mode gizmo and aim-mode warm-up are independent of 1-3.
5. Inertial traverse (phase 5) changes what "aligned" means for prioritize closest; nothing in phase 4 waits for it.

---

## Part 1: the 14 files

Each section: (1) gameplay; (2) hook and CE moment; (3) shared classes; (4) phase; (5) kernel moment and what vanilla does there; (6) a headless test.

### 1.1 `BackendCE/HarmonyPatches_PrioritizeClosest.cs` (164 lines)

1. **Gameplay.** An unforced turret picks the target with the lowest "cost" = distance in cells + a weight × the estimated time to turn the head to it, among enemies inside a vision cone around the barrel. While it is engaged, the cone is the focus cone (45° half-angle by default) and a candidate must also be nearer than the current target; when idle, the cone widens by 10°/s up to all round. Once the head is on a target it stays for a commitment window (4 s by default) and then switches only if the new target is at least 3 cells cheaper. Never switches during a burst. A player toggle gizmo (on by default). Off when spray discipline is on, when the turret has a forced target, and in Suppress Fire aim mode. [code: `Shared/CompTurretPrioritizeClosest.cs:25-31`, `:471-630`; BackendCE `:54-87`]
2. **Hooks.** [code]
   - Prefix on CE `Building_TurretGunCE.TryStartShootSomething` (`:97-121`). CE calls it every tick while the turret is active, not bursting, not warming up and its cooldown is over, i.e. when idle and on the tick after a burst's cooldown ends; also when a forced target is set or cleared. The prefix clears a current target that is dead, downed (with preserve ammo on), out of range/arc or out of sight, or swaps in a cheaper one once the commitment has run out.
   - Prefix on CE `Building_TurretGunCE.TryFindNewTarget` (`:127-147`) replaces CE's target search (CE's is a score-weighted pick from the vanilla target finder, or CE's own arc-aware finder for turrets with a traverse speed) with the comp's choice.
   - Postfix on CE `Verb_LaunchProjectileCE.TryCastShot` (`:149-162`): after each shot that was fired, marks the target as aligned/committed.
   - Note: the comment at `:21-24` says CE re-runs the target search only when the current target is invalid. In the CE build decompiled for this research, `TryStartShootSomething` assigns the result of `TryFindNewTarget` every time it runs (unless forced). So the `TryFindNewTarget` prefix alone already decides between bursts; the `TryStartShootSomething` prefix mainly prepares `currentTargetInt`, which the second prefix reads. [code, decompile]
3. **Shared classes.** `Shared/CompTurretPrioritizeClosest.cs`: `IsEffectivelyActive` (`:44`), `CompTick` (`:90`, cone widening and alignment state; it already runs on kernel turrets, a turret comp ticks with the turret), `IsTargetValidAndAlive` (`:275`), `TryEvaluateSmartTarget` (`:471`), `Notify_ShotFiredAt` (`:172`), `EstimateTraverseTimeSeconds` (`:411`, which uses `Shared/TurretTrackingUtility.cs:94` `GetAngularAcceleration` and `Shared/TurretRecoilResolver.cs`), the gizmo (`:673`). `Shared/CompProperties_TurretPrioritizeClosest.cs`, `Shared/TurretPrioritizeClosestExtension.cs`. The real logic is in Shared; the BackendCE file is ~60 lines of gating and wiring. All its signatures take `Building_Turret`, `Verb`, `LocalTargetInfo` and already compile against the kernel (they are in the Standalone payload today). [code]
4. **Phase 4** ("prioritize closest" is in the design's "Same" row). [code: design table]
5. **Kernel moment.** Vanilla `Building_TurretGun.Tick`, while active, manned (if mannable), not stunned and not bursting: counts warm-up down and calls `BeginBurst` at zero; otherwise counts the cooldown down and, once it is over, calls `TryStartShootSomething(true)` **every 15 ticks** (hash interval), not every tick as CE does. `TryStartShootSomething` (public, **not virtual**) gives up and clears the target when hold-fire is on, an overhead gun is roofed, or `AttackVerb.Available()` is false (the kernel's magazine/reload gate, `Standalone/Verbs/Verb_LaunchProjectileCE.cs:70-73`); otherwise sets `currentTargetInt` to the forced target or to `TryFindNewTarget()` (public **virtual**), plays the acquire sound, and starts the warm-up from `def.building.turretBurstWarmupTime`. Vanilla `TryFindNewTarget`: for a hostile overhead gun, half the time a random colonist building in range; otherwise `AttackTargetFinder.BestShootTargetFromCurrentPosition` with threat/auto-targetable/line-of-sight flags and a private validator (`IsValidTarget`: no prisoners of the player, no thick-roofed targets for overhead guns, unmanned turrets do not shoot what "machines like", manned turrets skip the player's animals). The vanilla finder picks among valid targets by a weighted random score, so it does not always take the nearest. [code, decompile; the weighted pick inferred from memory of `AttackTargetFinder`, not decompiled here]
   - **Call site:** override `TryFindNewTarget()` in `Standalone/Things/Building_TurretGunCE.cs` (the class has none today; vanilla's is inherited). When the gate of BackendCE `:54-87` passes (no forced target, comp effectively active, not bursting, aim mode not Suppress Fire), return the comp's `TryEvaluateSmartTarget(this, AttackVerb, currentTargetInt, ...)` choice (or Invalid); otherwise fall back to the kernel's own finder (see Part 4 step K1). At this moment `currentTargetInt` still holds the previous burst's target, so the comp's "current target" input is right without a `TryStartShootSomething` hook, and the comp's validity check replaces that prefix's clearing. The kernel has no world targeting yet (CE's `targetingWorldMap`/`globalTargetInfo` checks have no counterpart until phase 6).
   - **Shot notice:** in `Verb_LaunchProjectileCE.TryCastShot` after a projectile was launched (`:131-134`): `caster.TryGetComp<CompTurretPrioritizeClosest>()?.Notify_ShotFiredAt(turret, currentTarget)` when effectively active.
   - Difference that stays until phase 5: the kernel's top snaps to its target every non-bursting tick (vanilla `TurretTop.TurretTopTick`), so `IsTurretAlignedWithTarget` (`Shared/CompTurretPrioritizeClosest.cs:217`) is true at once and the commitment window starts at acquisition, not after a slew. The traverse-time term of the cost is still computed from the defs' numbers. [code; consequence inferred]
6. **Test.** Two hostile pawns held in place (see Part 4, test needs), A at 25 cells straight ahead of the barrel and B at 10 cells 30° off it, both visible; unforced turret, magazine loaded. Over N fresh trials: with prioritize on, the first `burst_begin` target is B every time; with the gizmo toggled off, vanilla's weighted pick sometimes takes A. Commitment: engage A alone, then spawn B inside the focus cone 4 cells nearer; the turret keeps A for at least the commitment window (4 s = 240 ticks after the first shot) and switches only between bursts (no `launch` at B while a burst at A is running). With B outside the focus cone it never switches while A is valid.

### 1.2 `BackendCE/HarmonyPatches_PreserveAmmo.cs` (96 lines)

1. **Gameplay.** With "Preserve Ammo" on (gizmo, default from XML; on 10 AMC turret files), when the target of the current burst is a downed pawn, the turret first tries CE's mid-burst retarget (a standing enemy of the same faction near the line to the target); if that finds one, the burst continues at it, otherwise the shot is not fired and the burst ends. Ignored in Suppress Fire. [code: `:20-93`]
2. **Hook.** Prefix on CE `Verb_LaunchProjectileCE.TryCastShot`: before every shot of a burst, the first included. It calls CE's private `Retarget()` by reflection (`:16-17`, `:55`). CE's retarget runs only with CE's "mid-burst retarget" setting on, looks for a standing hostile of the target's faction within about 3 cells of the segment from the shooter to the last target position, and needs a shot line to it. On success the hook writes the new target into the turret's target field (`:61-67`) and tells the targeting HUD. On abort it returns false, which in the shared `Verb` burst loop ends the burst and calls the turret's `BurstComplete` (cooldown). [code; CE's retarget from decompile, described]
3. **Shared classes.** `Shared/CompTurretPreserveAmmo.cs` (the flag `preserveAmmo`, default from `TurretPreserveAmmoExtension` or the comp's props, the toggle gizmo, locked while spray discipline is on) and `Shared/TurretPreserveAmmoExtension.cs`. The decision itself (downed check, retarget, abort) lives in the BackendCE file, not in Shared. Also read by `CompTurretPrioritizeClosest.ShouldIgnoreDownedPawns` (`:359`). Notices go to `MapComponent_TurretTargetingOverlay`, which is CE-only. [code]
4. **Phase 4.**
5. **Kernel moment.** Vanilla `Verb.TryCastNextBurstShot` (every shot, the first one directly from `WarmupComplete`, the rest from `VerbTick` when `ticksToNextBurstShot` reaches 0) calls `Available()` then `TryCastShot()`; false ends the burst (`burstShotsLeft = 0`, state Idle, `castCompleteCallback` = the turret's `BurstComplete`, which starts the cooldown and, on the kernel, orders a reload if empty, `Building_TurretGunCE.cs:232-239`). The turret's `currentTargetInt` keeps the downed pawn until the next `TryStartShootSomething`, whose vanilla finder skips non-threats (a downed pawn is not one). [code, decompile]
   - **Call site:** first thing in `Standalone/Verbs/Verb_LaunchProjectileCE.cs` `TryCastShot` (`:97`), after the spray-discipline pre-shot step and **before** `TryReduceAmmoCount` (`:116`), so an aborted shot costs no round. Return false to abort.
   - **Gap:** the kernel has no counterpart of CE's mid-burst retarget. Options: abort only (simplest; a little less fire than CE when a group is bunched), or a small kernel helper that looks for a standing hostile of the same faction within ~3 cells of the firing line and has a shot line (AMC's own code, S). The turret's target must then be updated too: vanilla `currentTargetInt` is protected, so the kernel turret needs a setter (Part 4 K1); the verb's `currentTarget` is protected in `Verb` and writable from the kernel verb.
6. **Test.** Manned or unmanned turret with preserve ammo on, one hostile pawn, burst size ≥ 4 (e.g. `Turret_20mmSPzMarder_Base`, 15 shots). Down the pawn after the first shot (a dev "down" action on the pawn, if the harness can reach one; otherwise a scripted damage call). Expect: the magazine stops decreasing within one shot interval, the burst ends with fewer launches than planned, the turret enters cooldown, no `launch` event targets the downed pawn after the down tick. With the gizmo off: the burst runs to its planned count. With a second standing pawn 2 cells beside the line: the burst continues at that pawn (only if the retarget helper is built).

### 1.3 `BackendCE/HarmonyPatches_SprayDiscipline.cs` (365 lines)

1. **Gameplay.** For turrets with `CompProperties_TurretSprayDiscipline` (the two rotary guns, `20mmM61Vulcan.xml` and `30mmMGAU8Avenger.xml`), "Continuous Firing": while enemies stand in a narrow cone (10° by default) around the current aim, the burst is kept alive indefinitely; after `ShotsPerTarget` (4) shots on one target, or when it falls, fire chains to the next target in the cone; a target that took less than 2% health over at least 15 shots in 1.5 s is put on a timed ignore list (15 s) and fire moves on (inside the cone, else release the trigger and slew to the best target outside it, else cease fire). The trigger is released as soon as the cone is empty. Ignored in Suppress Fire. While on, it disables prioritize closest and locks preserve ammo. [code: `:57-151`, `:153-343`; `Shared/CompTurretSprayDiscipline.cs:68-74`]
2. **Hooks.** [code]
   - Prefix on CE `Verb_LaunchProjectileCE.TryCastShot` with high priority (`:57-151`): before each shot, if the target is dead, gone, downed, ignored as armoured or out of sight, switch to the next cone target (write the verb's target and the turret's target field) or, if none, end the burst (`burstShotsLeft = 0`, return false), and for the armoured case point the turret at a target outside the cone or reset its target (CE `ResetCurrentTarget`).
   - Postfix on the same method (`:153-343`): after a fired shot, sync the turret's target with the verb's (for CE's own retarget), count the shot, run the ineffective-target check, chain on quota or down/death, then the trigger hold: top `burstShotsLeft` back up to 10 whenever it is 2 or less and the cone has targets; set it to 0 when the cone is empty.
   - Postfix on CE `Building_TurretGunCE.IsValidTarget` (private, by name; `:350-364`): the target search never returns a target on the ignore list, so the finder takes the next best one.
3. **Shared classes.** `Shared/CompTurretSprayDiscipline.cs`: `Notify_ShotFired` (`:107`), `ResetShotCount` (`:129`), `CheckAndMarkCurrentTargetIneffective` (`:242`), `IsTargetIgnoredAsIneffective` (`:333`), `CanHitTargetWithLoS` (`:428`), `TryGetNextConeTarget` (`:479`), `TryFindBestTargetOutsideCone` (`:569`), `EvaluateCone` (`:643`), gizmo (`:769`); `Shared/TurretSprayDisciplineExtension.cs`, `Shared/CompProperties_TurretSprayDiscipline.cs`. The cone math and ignore list are in Shared; the BackendCE file holds the burst-control policy (which branch, when to top up, when to release), ~250 lines that would be re-written against the kernel. Notices go to the CE-only targeting HUD. [code]
4. **Phase 4.**
5. **Kernel moment.**
   - Pre-shot and post-shot: inside `Verb_LaunchProjectileCE.TryCastShot` (`Standalone/Verbs/Verb_LaunchProjectileCE.cs:97-135`), first (before preserve ammo, mirroring the high priority in CE) and after the launch (`:131-134`). Vanilla's burst loop decrements `burstShotsLeft` **after** `TryCastShot` returns true, then continues while it is above 0; so a post-shot "top up to 10" leaves 9, and "set to 0" ends the burst on that shot (−1 is not above 0). That matches CE's verb, which uses the same base loop. `burstShotsLeft` and `currentTarget` are protected members of `Verb`, writable from the kernel verb directly (no reflection). Ticks between shots stay as now (`verbProps.ticksBetweenBurstShots`, overridden for rotary guns by the shared RPM postfix on `Verb.TryCastNextBurstShot`, `Shared/HarmonyPatches.cs:1665`). Each shot still passes `Available()`, so the hold ends when the magazine runs dry. [code]
   - "Reset the turret's target": vanilla `ResetCurrentTarget` is private; the kernel needs its own (clear `currentTargetInt`, zero `burstWarmupTicksLeft`; both protected, reachable from the kernel turret). [code]
   - Target filter: there is no vanilla counterpart of patching a private validator. Today, in Standalone mode, the shared postfix `Postfix_TurretGun_TryFindNewTarget` (`Shared/HarmonyPatches.cs:524-553`) runs on vanilla `Building_TurretGun.TryFindNewTarget` (so on every kernel turret) and **replaces an ignored result with Invalid** instead of taking the next target: the turret stays idle while the ignored pawn is the finder's best (next scan 15 ticks later; the weighted pick may differ). In CE that postfix's body never ran (CE turrets are not `Building_TurretGun`). The fix is the kernel's own validator in the new `TryFindNewTarget` (Part 4 K1). [code; idle consequence inferred]
   - Vanilla during a burst: `Building_TurretGun.Tick` returns before `top.TurretTopTick()` while bursting, so the drawn barrel does not follow chained targets; shots still go to each new target because the kernel launches at `currentTarget` per shot (`:132`). CE behaves the same for turrets without mid-burst tracking. [code]
6. **Test.** `Turret_20mmM61Vulcan_Base` with spray on, magazine 1500, five hostile pawns held 30 cells away within ±4° of one bearing. Expect: one burst with launches well past the selected burst count; the launch target id changes every 4 launches (or on a kill); `burstShotsLeft` never reaches 0 while any pawn in the cone stands; cooldown starts within one shot interval of the last pawn falling. Variant: a pawn outside the cone (40° off) is not shot during the hold and is engaged after the release. Ineffective-target branch: a target that takes no damage (an indestructible or very heavily armoured dummy, if the harness can make one) is ignored after ≥15 shots, and the new `TryFindNewTarget` then returns another pawn instead of Invalid.

### 1.4 `BackendCE/HarmonyPatches_TargetTracking.cs` (250 lines)

1. **Gameplay.** Turrets with `TurretTrackingExtension.enableMidBurstTracking` (32 AMC files) or an FCS with `trackingAbility` keep following a moving or new target during a burst. Turrets with a traverse speed (`NonSnapTurretExtension`, 43 files) turn with acceleration and braking set by actuator strength and head weight, hold the end of their warm-up until the head is on target, and fire along the physical barrel, so rounds never leave sideways while the head slews. [code]
2. **Hooks**, line by line, with classification:
   | Lines | Hook (CE) | Moment | Effect | Phase |
   |---|---|---|---|---|
   | 15-29 | `Verb_LaunchProjectileCE.LockRotationAndAngle` getter, postfix | each shot after the first, when CE decides whether to reuse the first shot's aim | lets CE re-aim each shot for tracking turrets | 5 (CE aiming model). On the kernel there is nothing to unlock: every shot is launched at the current target (`Verb_LaunchProjectileCE.cs:132`) [code] |
   | 43-139 | `Verb_LaunchProjectileCE.ShiftTarget`, prefix and postfix | per shot, while CE computes range estimate, lead and ballistic pitch | refreshes the range estimate mid-burst; recomputes pitch from the real muzzle position | prefix: 5 (range-estimate error is an accuracy term); postfix: Off (shot/barrel height) |
   | 148-180 | `Building_TurretGunCE.Tick`, prefix and postfix, first priority | every turret tick, before the verb ticks and after CE's own rotation step | NonSnap turrets: steps the inertial traverse before the verb fires and enforces it after, holding warm-up at 1 until aligned. Snap turrets with tracking: calls `top.TurretTopTick()` while bursting so the head follows | NonSnap part: 5 (inertial traverse, Analogue). Snap part: visual, could be 4 (see 5 below) |
   | 186-198 | `Building_CIWS_CE.Tick`, postfix | after CE's CIWS tick snaps the head | keeps the inertial angle | 5/7 (traverse; CIWS is phase 7) |
   | 204-220 | `Verb_LaunchProjectileCE.Retarget`, postfix | after CE's mid-burst retarget snaps the head | keeps the inertial angle | 5 |
   | 228-249 | `Verb_LaunchProjectileCE.ShotRotation`, postfix | per shot, CE's horizontal launch heading | anchors the heading to the barrel angle | 5 (traverse and accuracy) |
3. **Shared classes.** `Shared/TurretTrackingUtility.cs`: `CanTrackMidBurst` (`:70`), `GetAuthoritativeBarrelRotation` (`:50`), `GetAngularAcceleration` (`:94`), `StepInertialTraversePreTick` (`:114`), `EnforceAuthoritativeRotationPostTick` (`:229`), `SyncTurretRotationFields` (`:260`); `Shared/TurretRecoilResolver.cs`; `Shared/TurretTrackingExtension.cs`; `Shared/CompTurretFCS.cs` (`trackingAbility`). The traverse model is entirely in Shared and already compiles against the kernel (it reads `NonSnap`, `NonSnapExtension`, `NonSnapTurretRot`, `top`, `burstWarmupTicksLeft`, `DeltaAngle`, all provided by `Standalone/Things/Building_TurretGunCE.cs:56-102`). [code]
4. **Phase 5** except the snap-turret mid-burst head follow (visual).
5. **Kernel moment.**
   - Traverse (phase 5): `Building_TurretGunCE.Tick` (`:161`). Vanilla's tick ends with `top.TurretTopTick()`, which snaps `CurRotation` to the target every non-bursting tick; the kernel's `NonSnapTurretRot` is a proxy for that same value (`:62-72`), and `DeltaAngle` is computed from it (`:75-88`). So a kernel traverse must step the shared model after `base.Tick()` and overwrite the snapped rotation, and must run its "pre-tick" step before vanilla's `VerbsTick` fires a shot: there is no kernel code before `base.Tick()` today, so the kernel would call `StepInertialTraversePreTick` before `base.Tick()` and `EnforceAuthoritativeRotationPostTick` after it. The warm-up hold works on vanilla's flow (vanilla decrements `burstWarmupTicksLeft` and begins the burst at 0; the shared code bumps it from 1 to 2). The shot heading: the kernel launches from `caster.DrawPos` straight at the target; anchoring to the barrel belongs to the phase 5 spread model. [code; the ordering need inferred from the shared comments at `TurretTrackingUtility.cs:106-113`]
   - Risk to note for phase 5: the phase 2 Outcome ("Required before later phases") recorded the hypothesis that this traverse hold could be behind CE's no-shot stalls; TODO 5 later explained those stalls by gunners incapable of violence. The hold can still delay or prevent a burst if a target moves faster than the head can follow; a Standalone smoke run after the port will show it. [inferred]
   - Snap-turret head follow (phase 4 candidate): after `base.Tick()` in the kernel, if the verb is bursting and `TurretTrackingUtility.CanTrackMidBurst(this)`, call `top.TurretTopTick()` (or override the verb's vanilla `AimAngleOverride`, which `TurretTop.DrawTurret` already honours, to draw the head at the target without touching its rotation). Visual only on the kernel. Until phase 5 every kernel turret snaps, so this applies to all 32 tracking turrets. [code for the vanilla hooks; effect inferred]
6. **Test.** Head follow: a pawn walking across the line of fire during a long burst; sample `top.CurRotation` (telemetry `TopRot`) each tick of the burst: with tracking it changes during the burst; without, it is constant until the burst ends. Traverse (phase 5): a NonSnap turret given a target 180° behind: the first `launch` happens no earlier than the slew time computed from `NonSnapExtension.speed` and the acceleration model, and `TopRot` changes by at most `speed` per tick.

### 1.5 `BackendCE/HarmonyPatches_TurretRecoil.cs` (263 lines)

1. **Gameplay.** For mounted guns, replaces CE's handheld recoil drift (which climbs upward over a burst) with AMC's model: no recoil on the first shot, a single damped jolt over the first shots, then a symmetric, smoothed vibration; size from `recoilAmount`, actuator strength, control mode (machine-actuated: gunner skill has no effect; direct mechanical: low skill makes it worse). Also caps CE's projectile `AccuracyFactor` at 3.5 for turret shots, so very long bursts do not make cover interception almost certain. [code: `:136-241`, `:247-261`]
2. **Hooks.** Prefix on CE `Verb_LaunchProjectileCE.GetRecoilVec` (per shot, when CE adds recoil to the aim, after sway); prefix on CE `ProjectileCE.Launch` (8-argument overload). [code]
3. **Shared classes.** `Shared/TurretRecoilResolver.cs` (`GetRecoilExtension` `:18`, `ResolveControlMode` `:52`, `ResolveActuatorStrength` `:87`, `ResolveTurretHeadWeight` `:124`), `Shared/TurretRecoilExtension.cs` (2 AMC files). The waveform (`EvaluateSinglePulseJolt`) and the per-burst smoothing state are in this BackendCE file, not in Shared. [code]
4. **Phase 5** (recoil as an accuracy term). The `AccuracyFactor` cap has no kernel meaning (CE's obstacle-interception factor): **Off**, unless phase 5 introduces partial-cover interception. **Not the barrel recoil animation:** that lives in `Shared/CompTurretBarrel.cs` and is driven by shared patches that already land on kernel types (`Shared/HarmonyPatches.cs:254-317`: the verb's `TryCastShot` postfix for barrel kick and muzzle effects, `BurstComplete` postfix `:1529` for spin-down, `DrawAt` postfix, `ShotsPerBurstFor` postfix `:1703`, and the vanilla `Verb.TryCastNextBurstShot` RPM postfix `:1665`). [code]
5. **Kernel moment (phase 5).** Inside the accuracy function the design specifies; the shot index within a burst is the kernel verb's `numShotsFired` (`Verb_LaunchProjectileCE.cs:19`, reset in `WarmupComplete` `:86-90`). If phase 5 wants the same waveform, duplicating it into `Standalone/` keeps the CE payload unchanged; moving it into `Shared/` changes the CE payload (Part 4).
6. **Test (phase 5).** Unit test without the game, as the design asks for the accuracy model: deviation for shot 0 is 0; the jolt peaks in the first shots; the steady state is centred (mean vertical offset over many shots ≈ 0).

### 1.6 `BackendCE/HarmonyPatches_LightPenalty.cs` (60 lines)

1. **Gameplay.** Turrets with `TurretLightPenaltyExtension` (30 files) take none of CE's darkness aiming penalty when the line is lit, and the full penalty (×`darkPenaltyMultiplier`) when it is pitch dark (glow below `pitchDarkGlowThreshold`). [code]
2. **Hook.** Postfix on CE `Verb_LaunchProjectileCE.ShiftVecReportFor(LocalTargetInfo, IntVec3)`: when CE builds the per-shot aim report, it multiplies the report's `lightingShift`. [code]
3. **Shared classes.** `Shared/TurretLightPenaltyExtension.cs` (data only). The decision is three lines in the hook. [code]
4. **Phase 5** (design: "light penalty" is an input of the accuracy model).
5. **Kernel moment.** The phase 5 accuracy function's lighting input; the kernel has no aim report today. Vanilla has no darkness term for turret shots that the kernel inherits [inferred].
6. **Test (phase 5).** Unit test: with the extension, the lighting term is 0 above the threshold and scaled below it; headless: same turret, same target, lit and unlit cells, the mean miss distance is larger in the dark only.

### 1.7 `BackendCE/HarmonyPatches_ChargeBoost.cs` (135 lines)

1. **Gameplay.** For indirect-fire guns with `TurretChargeBoostExtension` (1 file) or a barrel comp `chargeBoostOffset`, CE's charge choice is moved up by an offset (1 by default), giving faster shells and steeper arcs. [code]
2. **Hook.** Postfix on CE `CompCharges.GetChargeBracket` (by name), the moment CE picks the propellant charge for a target distance. [code]
3. **Shared classes.** `Shared/TurretChargeBoostExtension.cs`; `CompTurretBarrel` props. Uses CE's range formula. [code]
4. **Off** (design table: "Charge boost (steep arcs)"). Phase 5 builds charges; the boost stays off.
5. -
6. -

### 1.8 `BackendCE/HarmonyPatches_SuppressionImmunity.cs` (68 lines)

1. **Gameplay.** A pawn manning a turret with `TurretSuppressionImmunityExtension` (31 files) neither gains suppression nor reacts to it. [code]
2. **Hooks.** CE `CompSuppressable.CanReactToSuppression` getter (postfix) and `AddSuppression` (prefix). Duplicated by string in `Shared/HarmonyPatches_EnclosedTurret.cs` (TODO 21). [code]
3. `Shared/TurretSuppressionImmunityExtension.cs`.
4. **Off** (design table). The kernel has no suppression.

### 1.9 `BackendCE/HarmonyPatches_CETacticalManagerFix.cs` (52 lines)

1. Guards CE's `CompTacticalManager.CompTickRare` and `CompSuppressable.IsHunkering` against dead pawns and corpses (a CE bug fix). 2. Prefixes on those. 3. None. 4. **Off** (design: "tactical-manager fix").

### 1.10 `BackendCE/HarmonyPatches_BurstTelemetry.cs` (135 lines)

1. **Tooling.** Log lines (`AMCLogger.LogTurretTarget`) at burst start, each fired shot (n of total), burst end (completed or aborted), only with the logging settings on. [code]
2. **Hooks.** Postfix CE `Building_TurretGunCE.BeginBurst`, postfix CE `Verb_LaunchProjectileCE.TryCastShot`, prefix CE `Building_TurretGunCE.BurstComplete`. [code]
3. None (settings and logger only).
4. **Dev tooling.**
5. The kernel already declares `BeginBurst` (`Building_TurretGunCE.cs:227`), `BurstComplete` (`:232`) and `TryCastShot` (`Verb_LaunchProjectileCE.cs:97`), so a Standalone copy is a few lines. The harness's vanilla probe already records burst and launch events in Standalone mode, so it is optional.
6. Log lines appear with `logTurretTarget` on.

### 1.11 `BackendCE/HarmonyPatches_ProjectileTracking.cs` (583 lines)

1. **Tooling** (a per-tick projectile log with `logTemporaryDebug`), plus one visual line: on every CE projectile launch, `TrajectoryWorkerUtility.InitializeLaunchRotation` sets the draw rotation of guided projectiles (`:178-181`). [code]
2. **Hooks.** Postfix CE `ProjectileCE.Launch`; postfix CE `ProjectileCE.Tick`; prefix on vanilla `ThingWithComps.Destroy` (every thing in the game, filtered to CE projectiles by a type lookup on each call). [code]
3. None besides the settings; the rotation helper is in `BackendCE/TrajectoryWorkers.cs`.
4. **Dev tooling**; the launch rotation goes with guided missiles in **phase 5**.

### 1.12 `BackendCE/TrajectoryWorkers.cs` (446 lines)

1. **Gameplay.** Missile flight: `VLSTrajectoryWorker` (steep launch angle, guidance that starts after a delay or at the apex, retarget within a radius when the target dies), `DelayedSmartRocketTrajectoryWorker`, `DelayedHomingTrajectoryWorker`. Only `VLSTrajectoryWorker` is named by AMC's XML (2 `<trajectoryWorker>` elements in `Common/Defs`). [code]
2. Not hooks: subclasses of CE's `BallisticsTrajectoryWorker` that CE calls each flight tick. [code]
3. `Shared/ProjectilePropertiesCE.cs` (AMC's subclass with `vlsLaunchAngle`, guidance delay, retarget radius). Standalone has a placeholder `Standalone/Stubs/VLSTrajectoryWorker.cs`. [code]
4. **Phase 5** (design: "Guided and VLS missiles: kernel homing projectile").

### 1.13 `BackendCE/BallisticsTelemetryOverlay.cs` (529 lines)

1. **Tooling.** On-screen HUD of each turret shot's geometry and CE's deviation layers (sway, recoil, spread). Setting `showBallisticsOverlay`, **default on** (`Shared/AMCSettings.cs:45`). [code]
2. **Hooks.** CE `ShiftTarget` (pre/post), `GetSwayVec` (pre/post), `GetRecoilVec` (pre/post), `ProjectileCE.Launch` (post). Uses the recoil resolvers. [code]
4. **Off** (design table: "Ballistics telemetry overlay | CE-only dev tool"). In Standalone mode its settings checkbox (`Shared/AMCSettings.cs:278-282`) is shown and does nothing. [code]

### 1.14 `BackendCE/TurretTargetingOverlay.cs` (1399 lines)

1. **Tooling, player-visible.** A live HUD for the selected turret: firing stage, warm-up/cooldown timers, targets, burst counts, ammo, spray-discipline cone state, a summary of the last burst. Setting `showTargetingOverlay`, **default on** (`Shared/AMCSettings.cs:46`, UI `:286-290`), so in CE mode every player sees it by default when the setting has never been changed [inferred from the default]. [code]
2. **Hooks.** Prefix CE `Verb_LaunchProjectileCE.WarmupComplete` (burst really starts, after CE's aiming stage), prefix+postfix `TryCastShot`, prefix CE `Building_TurretGunCE.BurstComplete`, postfix vanilla `Pawn.Kill`. It reads CE verb internals by name (`numShotsFired`, `shotRotation`, `didRetarget`) and is the receiver of the `Notify…` calls in the preserve-ammo and spray-discipline files. [code]
3. Reads `CompTurretSprayDiscipline`'s cone report (`SprayConeDiagReport`, Shared).
4. **Dev tooling**, not in the design table. The owner decides whether Standalone gets it. A kernel port is large (it is written against CE types and fields; most of it would be copied with kernel types). It would help phase 4 debugging of spray discipline.

---

## Part 2: the kernel as built

### 2.1 Turret tick, targeting and burst (`Standalone/Things/Building_TurretGunCE.cs`)

- The class is a vanilla `Building_TurretGun` (`:26`). It overrides `Tick` (`:161-186`): **all firing logic is vanilla's** (`base.Tick()` at `:163`); afterwards, every 300 ticks, it clears a stale `isReloading`, orders the gunner to reload, or asks an adjacent autoloader. [code]
- `BeginBurst` (`:227-230`) and `DrawAt` (`:291-294`) only call vanilla; they exist so shared patches on "the backend turret's" methods land on kernel turrets only (comment `:156-159`). `BurstComplete` (`:232-239`) calls vanilla (sets the cooldown) and orders a reload when empty. [code]
- **No targeting override:** `TryFindNewTarget` and `TryStartShootSomething` are vanilla's. `CompFireArc.WithinFireArc` always returns true (`Standalone/Comps/CompFireArc.cs:11-14`). [code]
- Members shared code reads: `Gun` (`:41`), `CompAmmo` (`:44`), `CompFireModes` (`:47`, the gun's comp), `CompFireArc` (`:50`), `MannableComp` (`:53`), `NonSnapExtension`/`NonSnap` (`:56-59`), `NonSnapTurretRot` (`:62-72`, a **property** proxy of `top.CurRotation`), `DeltaAngle` (`:75-88`), `IsMortarOrProjectileFliesOverhead` (`:91-92`), `top` (`:95`), `burstWarmupTicksLeft` (`:98-102`, readable and writable). Not exposed: `currentTargetInt` (protected in vanilla, no setter), a target reset (vanilla's `ResetCurrentTarget` is private), `burstCooldownTicksLeft` (protected; TODO 14). [code]
- `GetGizmos` (`:278-289`): vanilla's (force target, stop, hold fire, comps' gizmos, so the prioritize-closest, preserve-ammo and spray-discipline toggles **already show in Standalone mode and change nothing**), then the ammo gizmos. No fire-mode or aim-mode gizmo. [code; that the toggles show is inferred from vanilla `ThingWithComps.GetGizmos` including comp gizmos]

Vanilla flow the kernel inherits, per tick (`Building_TurretGun.Tick`, decompiled) [code]:
1. Clears an invalid forced target; drops hold-fire when it cannot be toggled.
2. If active (power, not dormant, etc.), manned when mannable, not stunned, spawned: tick the gun's verbs (fires due burst shots). If the verb is bursting, **return** (no warm-up, no cooldown, no top rotation this tick).
3. If warming up: decrement; at 0 `BeginBurst` (`AttackVerb.TryStartCastOn(CurrentTarget)`; a turret is not a pawn, so the verb's `WarmupComplete` runs at once and fires shot 1).
4. Else: decrement the cooldown; when it is over, every 15 ticks `TryStartShootSomething(true)` (see 1.1.5): re-picks the target **every time** (forced target or `TryFindNewTarget`), then starts warm-up from `def.building.turretBurstWarmupTime` (a random value in a range), or begins the burst at once if that is 0.
5. `top.TurretTopTick()`: snaps the head to the current target; idle turrets swing slowly.
6. Not active: clear the target.

Differences from CE's turret that matter for phase 4 [code, decompile]: CE scans every tick, vanilla every 15 ticks; CE's warm-up is the **gun verb's** `WarmupTime` (with CE's weapon and ammo multipliers), vanilla's is the **building's** `turretBurstWarmupTime`; CE's `BeginBurst` sets an auto-reload delay and handles world targets; CE holds the last warm-up tick for NonSnap turrets until roughly aligned; CE's target validator also applies the fire arc.

Consequence today [code]: AMC sets `turretBurstWarmupTime` only on `AMCArtilleryBase` (`Common/Defs/ThingDefs_Buildings/TurretBuilding_Base.xml:189`, 4.0 s) and on `U152mmMsta.xml:266` and `U127mmMark16.xml:275` (4 s). Every other AMC turret gets vanilla's default 0.25-0.75 s (`BuildingProperties.turretBurstWarmupTime`) in Standalone mode, while CE uses the gun's `warmupTime` (set in 43 files; e.g. Flak 38 0.5 s at `Common/Defs/ThingDefs_Buildings/Autocannons/20mmFlak38.xml:186`). Not a phase 4 feature by name, but aim modes "scale warm-up", so the base must be decided first (Part 3.3).

### 2.2 How the verb fires a burst (`Standalone/Verbs/`)

- `Verb_ShootCE.ShotsPerBurst` (`Verb_ShootCE.cs:9`) = `ShotsPerBurstFor(CompFireModes?.CurrentFireMode ?? AutoFire)`; `ShotsPerBurstFor` (`:18-30`): Single 1; Burst `aimedBurstShotCount` if > 0 else the verb's `BurstShotCount`; Auto the verb's `BurstShotCount`. Same rule as CE's. The shared postfix on `ShotsPerBurstFor` (`Shared/HarmonyPatches.cs:1703-1720`) then replaces the result in **every** mode with the barrel comp's selected burst count when the gun has `selectableBurstCounts` (both modes alike). **This is the only place a fire mode is read in Standalone.** [code]
- Vanilla `Verb.WarmupComplete` sets `burstShotsLeft = ShotsPerBurst`, state Bursting, and fires shot 1; the kernel's override (`Verb_LaunchProjectileCE.cs:86-90`) first zeroes `numShotsFired`. [code]
- Ticks between shots: vanilla `TicksBetweenBurstShots` (from `verbProps.ticksBetweenBurstShots`, cached), replaced per shot for rotary guns by the shared RPM postfix on `Verb.TryCastNextBurstShot` (`Shared/HarmonyPatches.cs:1665-1688`). [code]
- Each shot: `Available()` (`:70-73`: vanilla's checks, rounds for one shot, turret not reloading) then `TryCastShot` (`:97-135`): target on another map → false; no projectile for the loaded ammo → false; `stopBurstWithoutLos` and no line → false; take `AmmoPerShot` rounds (`:116`); launch one vanilla projectile from `caster.DrawPos` at `currentTarget` with the gunner (if any) as launcher (`:121-132`); `numShotsFired++`. Any false ends the burst and calls `BurstComplete`. [code]
- Shared postfixes already on the kernel verb's `TryCastShot`, `IncrementBarrelCount` (absent on the kernel, so skipped) and `CanHitTarget`, applied by type name through `Backend.Type` (`Shared/HarmonyPatches.cs:899-940`, `:441-453`). [code]

### 2.3 `CompFireModes` today versus the design

`Standalone/Comps/CompFireModes.cs:6-31` [code]: two fields (`currentFireMode` default `AutoFire`, `currentAimMode` default `AimedShot`), public get/set, saved under `currentFireMode` and `currentAimMode`. Nothing else: no list of available modes, no reset from the props (`aiAimMode`, first available mode), no gizmos, no validation (the harness `turret_fire_mode` can set a mode the gun does not offer). `CurrentAimMode` is read by nothing in `Shared/` or `Standalone/` (grep). `CompProperties_FireModes` (`Standalone/Data/CompProperties.cs:48-61`) parses `aimedBurstShotCount`, `aiUseBurstMode`, `noSingleShot`, `noSnapshot`, `aiAimMode`.

Design (`docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md:333-334`): "Auto/burst/single gizmo. Aim modes exist and scale warm-up and spread." Phase 4: the gizmo(s) and the warm-up scaling. Phase 5: the spread scaling.

### 2.4 Clean call sites for the shared decision classes

| Need | Kernel place | Status |
|---|---|---|
| Choose a target between bursts (prioritize closest; spray's ignore list as a filter) | new `public override LocalTargetInfo TryFindNewTarget()` in `Building_TurretGunCE` | to add. Vanilla calls it from `TryStartShootSomething` every time it runs, with `currentTargetInt` still holding the old target. The shared postfix `Postfix_TurretGun_TryFindNewTarget` would then also land on the override (`Shared/HarmonyPatches.cs:422-428` patches the most-derived implementation of each listed type, and the kernel type is listed), which adds one Standalone Harmony patch (pinned counts in `DevTools/dualmode/phase3.matrix.json` change) and runs that postfix twice if the override calls vanilla's. |
| Set or reset the turret's target from the verb (spray, preserve ammo) | new kernel members: a `CurrentTargetInt` setter (or `SetCurrentTarget`) and `ResetCurrentTarget()` | to add; replaces the reflection on `currentTargetInt` the BackendCE files use (`HarmonyPatches.GetCurrentTargetField`). |
| Pre-shot decisions (spray, then preserve ammo) | start of `Verb_LaunchProjectileCE.TryCastShot`, before the round is taken (`:116`) | to add. |
| Post-shot notices (prioritize closest, spray discipline) | end of `TryCastShot` after the launch (`:131-134`) | to add. Inside the method, not as Harmony patches, so the order is fixed by code. |
| Burst start/end (telemetry, HUD) | `BeginBurst` `:227`, `BurstComplete` `:232`, `WarmupComplete` `:86` | exist. |
| Per-tick turret behaviour (head follow; phase 5 traverse) | `Tick` `:161`, before and after `base.Tick()` | exists; nothing before `base.Tick()` yet. |
| Aim-mode warm-up | the verb's `WarmupComplete` (`:86`): an "aiming" stage that adds ticks to the turret's `burstWarmupTicksLeft` and returns without firing, as CE does | to add (Part 3.3). |

---

## Part 3: fire modes

### 3.1 How Combat Extended's fire modes behave on a turret (player's view) [code, decompile, described]

- **Which modes exist** is decided once per gun when the comp starts, from the gun's primary verb and the props: Auto if the verb's `burstShotCount` is above 1 or `noSingleShot` is set; Burst if `aimedBurstShotCount` is above 1 and below the verb's burst count (if it is not below, CE logs a warning and leaves Burst out); Single unless `noSingleShot`. Aim modes: Aimed always; Snapshot and Suppress Fire unless `noSnapshot`. The list order is Auto, Burst, Single and Aimed, Snapshot, Suppress.
- **Gizmos.** The turret (not the comp) adds them, only while the turret is player-controlled (player's, or manned by a colonist and not by a non-colonist): a fire-mode button when more than one fire mode exists, an aim-mode button when more than one aim mode exists; each click cycles to the next mode. A third button, "Targeted area" (torso / head / legs / automatic body-part aim), appears for mannable turrets while the aim mode is not Suppress Fire. Non-player turrets show none.
- **Burst size.** Single: 1 shot. Burst: `aimedBurstShotCount` (if set, else the verb's count). Auto: the verb's burst count (or CE's burst-count stat for guns that use equipment stats). AMC's barrel comp overrides all three when the gun has selectable burst counts (shared postfix, both modes).
- **Aim modes on a turret.** Aimed Shot: when the warm-up ends, the verb does not fire yet; it adds an aiming delay to the turret's warm-up, growing with distance from 30 ticks (adjacent) to 240 ticks (100 cells and beyond, linear), and fires when that runs out; while aiming, sway is reduced by the shooter's aiming accuracy and the sights (accuracy: phase 5). Snapshot: no aiming delay, full sway. Suppress Fire: no aiming delay; partial cover handled differently; AMC's own prioritize closest, preserve ammo and spray discipline step aside.
- **What is saved.** Current fire mode, current aim mode, the body-part targeting mode, and a "new comp" flag; on a new comp, or when a loaded mode is not available, the comp resets: the first available fire mode and the props' `aiAimMode`.
- **AI and unmanned turrets.** Nothing switches a turret's modes at run time: CE's AI fire-selection logic is a pawn comp acting on the pawn's own weapon, and `aiUseBurstMode` is parsed but read by nothing in this CE build (a full-assembly search finds only its declaration). A turret keeps its reset defaults (first available fire mode, `aiAimMode`) unless the player changes them; non-player turrets cannot be changed. [code for the search; "nothing else switches turret modes" inferred from the search for `TrySetFireMode`/`TrySetAimMode`, whose only caller is the pawn comp]

### 3.2 AMC guns with `CompProperties_FireModes` (`Common/Defs/ThingDefs_Buildings`, loaded `.xml` only; `.bak` files ignored) [code; the "CE offers" column applies the rules of 3.1, inferred]

Every gun sets `aiAimMode` AimedShot and none sets `noSnapshot` true, so every one offers all three aim modes.

| Gun def (file) | verb burst | aimed | other | CE offers |
|---|---|---|---|---|
| `Turret_20mmFlak38_Weapon` (Autocannons/20mmFlak38.xml) | 8 | 2 | | Auto, Burst, Single |
| `Turret_20mmSPzMarder_Weapon` (20mmSPzMarder.xml) | 15 | 4 | noSingleShot | Auto, Burst |
| `Turret_25mmSIDAM_Weapon` (25mmSIDAM.xml) | 10 | 4 | noSingleShot | Auto, Burst |
| `Turret_30mmBMP2_Weapon` | 8 | 4 | | Auto, Burst, Single |
| `Turret_30mmFV510_Weapon` | 6 | 3 | | Auto, Burst, Single |
| `Turret_30mmKugelblitz_Weapon` | 10 | 4 | | Auto, Burst, Single |
| `Turret_37mmFlakM42_Weapon` | 5 | 2 | | Auto, Burst, Single |
| `Turret_40mmDCA40_Weapon` | 4 | 2 | | Auto, Burst, Single |
| `Turret_40mmM247_Weapon` | 8 | 2 | | Auto, Burst, Single |
| `Turret_152mmMsta_Weapon` (Howitzers) | 1 | - | | Single |
| `Turret_155mmGCT_Weapon` (Howitzers) | 3 | - | | Auto, Single |
| `Turret_100mmModel1953_Weapon` (Naval Guns) | 1 | 1 | | Single |
| `Turret_120mmTAK120_Weapon` | 6 | 1 | | Auto, Single |
| `Turret_127mmMark16_Weapon` | 1 | 1 | | Single |
| `Turret_127mmOtobredaC_Weapon` | 3 | 1 | | Auto, Single |
| `Turret_76mmOtomelaraC_Weapon` | 3 | 1 | | Auto, Single |
| `Turret_20mmM61Vulcan_Weapon` (RotaryCannons) | not set (1) | 4 | noSingleShot | Auto only; CE warns at load (aimed ≥ verb burst); burst size from the barrel comp |
| `Turret_30mmGAU8Avenger_Weapon` (RotaryCannons) | not set (1) | 4 | noSingleShot | as Vulcan |
| `Turret_U127mmMark16_Weapon` (Unmanned) | 1 | 1 | | Single |
| `Turret_U152mmMsta_Weapon` | 1 | - | aiUseBurstMode false | Single |
| `Turret_U20mmFlak38_Weapon` | 8 | 2 | | Auto, Burst, Single |
| `Turret_U20mmSPzMarder_Weapon` | 15 | 4 | noSingleShot | Auto, Burst |
| `Turret_U40mmDCA40_Weapon` | 4 | 2 | | Auto, Burst, Single |

So 13 of 23 guns show a fire-mode button in CE (more than one fire mode); all 23 show the aim-mode button. The rotary-gun warning is inferred from CE's rule and the verbs' missing `burstShotCount` (`20mmM61Vulcan.xml:233-234`, `30mmMGAU8Avenger.xml:220-221` have it commented out); not checked in a log.

### 3.3 Gap between CE and the kernel's `CompFireModes`

| Aspect | CE | Kernel today | Phase 4 work |
|---|---|---|---|
| Available modes | computed from verb + props | none | compute as in 3.1 (AMC's own code) |
| Reset/defaults | first available fire mode, `aiAimMode` | Auto, Aimed regardless | reset on new comp and on an unavailable loaded mode. Burst size is already the same for every AMC gun with the kernel's fixed default (Auto = verb burst; for single-mode guns that is 1) [inferred from the table] |
| Gizmos | fire mode, aim mode, body-part target (mannable) | none | add the two mode buttons to `Building_TurretGunCE.GetGizmos` when player-controlled (needs AMC icons: CE's `UI/Buttons/<mode>` textures are CE's; per the project's placeholder rule, copy the red X to AMC file names until art exists). Body-part targeting: owner's question |
| Burst size | as 3.1 | same rule (`Verb_ShootCE.cs:18-30`) | none |
| Aim mode → warm-up | Aimed adds 30-240 ticks by distance | none | kernel `WarmupComplete` aiming stage writing the turret's `burstWarmupTicksLeft` (exposed, `Building_TurretGunCE.cs:98-102`). Vanilla's turret flow allows it: after `BeginBurst`, if the verb did not start bursting, the turret is warming up again and calls `BeginBurst` when that ends [inferred from the decompiled `Tick`] |
| Base warm-up | gun verb `warmupTime` | building `turretBurstWarmupTime` (vanilla default 0.25-0.75 s for most AMC turrets) | decide (question 4). A Standalone-only option that touches no shared code: set the building value from the gun's verb `warmupTime` when defs load (the Standalone bootstrap), or start the kernel's warm-up from the verb in the new code |
| Aim mode → spread | sway scaled | no spread model | phase 5 |
| Suppress Fire → AMC features step aside | yes (BackendCE gates) | n/a | carry the gate into each kernel port |
| Save keys | `currentFireMode`, `currentAimMode`, `currentTargettingMode`, `newComp` | first two | add the reset flag if the reset rule needs it |

---

## Part 4: proposed cut

### 4.1 Work items

| # | Item | Depends on | Size | Shared/ edit? |
|---|---|---|---|---|
| K1 | Kernel targeting hook: override `TryFindNewTarget` with the kernel's own finder (vanilla's flags and validator rewritten in AMC's code, plus the fire arc and spray's ignore list as validator terms), a target setter, `ResetCurrentTarget`. With no AMC comp active it must pick as vanilla does today | - | M | no |
| K2 | Kernel shot hooks: pre-shot and post-shot steps inside `Verb_LaunchProjectileCE.TryCastShot`, fixed order: spray pre-shot, preserve ammo, take rounds, launch, prioritize notice, spray post-shot | - | S | no |
| F1 | Prioritize closest on K1/K2 (gate as BackendCE `:54-87`) | K1, K2 | S | no |
| F2 | Preserve ammo on K2 (abort before the round is taken); optional retarget-near-line helper in `Standalone/` | K2 (K1 setter if retarget) | S (+S) | no |
| F3 | Spray discipline on K1 (filter, reset) and K2 (pre/post, trigger hold via `burstShotsLeft`) | K1, K2 | M | no |
| F4 | Fire-mode and aim-mode gizmos, available modes, reset rule, icons | - | M | no |
| F5 | Aim-mode warm-up (aiming stage) and the base warm-up decision | F4 (modes must be settable by the player; the harness can set them already) | M | no |
| F6 | Mid-burst head follow for snap turrets (`CanTrackMidBurst`) | - | S | no |
| T1 | Burst telemetry log lines on the kernel | - | S, optional | no |
| T2 | Targeting HUD on the kernel | K1, K2, F3 | L, owner's call | no if copied into `Standalone/`; yes if moved to `Shared/` |
| T3 | Hide the CE-only overlay checkboxes in the Standalone settings | - | S | yes (`Shared/AMCSettings.cs`) |

Order: K1 and K2 first (independent of each other); F1, F2, F3 after them, independent of each other except for the order inside `TryCastShot` that K2 fixes; F4 then F5; F6, T1 any time; T2 last if wanted.

### 4.2 Things that look larger or riskier than "call the shared class"

1. **The policy is in `BackendCE/`, not in `Shared/`.** For preserve ammo and spray discipline the shared comps hold state, cone math and the ignore list, but the burst-control decisions (which branch, when to abort, when to top up or release) are written inside the CE hooks (`HarmonyPatches_PreserveAmmo.cs:20-93`, `HarmonyPatches_SprayDiscipline.cs:57-343`). Porting means writing that policy again for the kernel. Copying it into `Standalone/` keeps the CE payload unchanged; moving it into `Shared/` to serve both backends changes the CE payload (new code, and the CE hooks would have to call it). The same holds for the recoil waveform in phase 5.
2. **No CE "retarget" on the kernel** (preserve ammo leans on it; spray discipline syncs with it). Decide: abort-only or a kernel helper.
3. **Vanilla re-picks the target every scan and scans every 15 ticks; CE every tick.** With prioritize closest on, this is fine (commitment lives in the comp). With it off (player toggle), Standalone turrets switch targets between bursts by vanilla's weighted pick, which is not CE's pick either (CE's own finder for NonSnap turrets weighs the turn angle). Not a phase 4 feature, but players comparing modes will see it. [inferred]
4. **A shared postfix already acts on kernel turrets differently from CE** (`Postfix_TurretGun_TryFindNewTarget`, `Shared/HarmonyPatches.cs:524-553`: spray filter empties the result; the CIWS ground fallback writes `currentTargetInt` by reflection on any turret whose type name contains "CIWS"). K1 should make the filter unnecessary there; changing the postfix itself is a `Shared/` edit (CE payload changes, although its body never runs for CE turrets).
5. **Standalone Harmony counts are pinned** (`DevTools/dualmode/phase3.matrix.json`). K1's override adds at least one patch (the shared `TryFindNewTarget` postfix lands on it). Update the pin in the same commit with the reason.
6. **Warm-up base** (Part 2.1, 3.3): matching CE's numbers changes every Standalone turret's time to first shot (0.25-0.75 s today versus the gun's `warmupTime`, and up to 4 s more with Aimed Shot at long range). The Standalone smoke and scenario scripts have tick budgets that may need checking.
7. **Items handed to phase 4 that need `Shared/` edits** (from the phase 2 Outcome and TODO; not in `BackendCE/`): by-name lookups that expect `NonSnapTurretRot` as a field (`Shared/CompTurretModeSwap.cs` ~197 and ~373, `Shared/CompTurretSmoker.cs` ~602; the restore after a mode swap silently does nothing on the kernel); `burstCooldownTicksLeft` lookup with public-only flags (TODO 14); the free magazine after a mode swap away from home (TODO 41). Each changes the CE payload's compiled output. The phase 2 Outcome requires stronger CE-invariance evidence (per-target patch order in the `harmony_patches` probe; a tighter `firing_accuracy` bound) before such edits.
8. **`if (Backend.IsCE)` branches in `Shared/`** (e.g. for T3): the phase 2 `PHASE5` switch in `Shared/ProjectileCE_Airburst.cs` shows the pattern; whether the C# compiler leaves the CE DLL byte-identical for a constant-true branch should be checked by comparing the built DLLs, not assumed. [inferred]
9. **FCS requirement** (a "Same" item not in `BackendCE/`): the shared FCS postfixes on `Active`/`IsOperational`/`CanSetTarget` are applied to the most-derived implementation on vanilla `Building_TurretGun` and the kernel types (`Shared/HarmonyPatches.cs:385-438`); vanilla has `Active` (non-virtual, so the kernel inherits the patched getter) but no `CanSetTarget` (vanilla has `CanSetForcedTarget`), so the force-target gizmo is not gated by FCS on the kernel. Likely already working for "will not fire without FCS"; worth one test (turret with `CompTurretFCS` and no FCS item never launches; after `turret_fcs` it does). [code for the lookups; behaviour inferred]

### 4.3 Test needs for phase 4

- Hostile pawns that stand still at chosen cells (spawned hostiles move and fight). A harness command or job to hold a pawn in place, or a non-moving target thing that counts as a threat.
- A way to down a pawn on demand (preserve ammo, spray chaining).
- Reading the turret's current target and `burstShotsLeft` per tick: `turret_timeline` and the telemetry events give targets and bursts; `burstShotsLeft` may need `get_static`-style instance access or a probe column.
- `gizmos` / `gizmo_click` (exist) for the fire-mode and toggle gizmos.
- CE-mode reruns of each new scenario as the reference (same scenario, both modes), as earlier phases did.

---

## Questions not settled here

1. Preserve ammo in Standalone: abort only, or a kernel "retarget near the line" like CE's (which also depends on CE's mid-burst-retarget setting)?
2. The targeting HUD (on by default in CE mode): port to Standalone (large) or keep CE-only; and should the two CE-only overlay checkboxes be hidden in Standalone mode (a `Shared/` edit)?
3. CE's body-part "Targeted area" gizmo on manned turrets: not in the design table. Off in Standalone?
4. Base warm-up in Standalone: the gun's verb `warmupTime` (CE's numbers, the design's "same numbers") or the building's `turretBurstWarmupTime` (vanilla's, today)?
5. Mid-burst head follow for snap turrets: phase 4 (small, visual) or together with inertial traverse in phase 5?
6. Duplicate the BackendCE policy code into `Standalone/` (CE payload untouched, two copies) or move it into `Shared/` (one copy, CE payload changes and needs the stronger invariance evidence first)?
