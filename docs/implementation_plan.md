# Plan: Standalone user-testing fixes (items 1–5)

Source: [User Testing results and issues.md](file:///e:/SteamLibrary/steamapps/common/RimWorld/Mods/(Dev)%20Absolutely%20More%20Cannons%20-%20CE%20Version%201.6/docs/User%20Testing%20results%20and%20issues.md#L7-L12)

> [!IMPORTANT]
> Items 2, 3, 4 and 5 touch `Shared/` or `Common/Defs`, so **the CE payload will change** (`ce_payload.sha256` must be re-pinned). Every Shared edit below is marked **[CE]** (changes both modes) or **[gated]** (behind `!Backend.IsCE`, CE build byte-identical). Please confirm the CE changes in the questions at the end.

## Order of work

```mermaid
flowchart LR
  T2["2. View transfer + LoS"] --> T3["3. Careful aim loop"]
  T4["4. Fire modes + full auto"] --> T3
  T1["1. Armor and damage model"]
  T5["5. Cook-off wick"]
```

2 first (smallest, and part of 3's cause), then 4 (changes the burst flow that 3 relies on), then 3. Items 1 and 5 are independent.

---

## Item 2 — Turrets can't see enemies behind cover (BMP-2)

**Implemented (2026-12-10, `feature/todo-implementation`):** the view-transfer comp is on `AMCTurretBase` and `AMCArtilleryBase` and the 20 per-def copies are gone; a per-map `MapComponent_TurretViewTransfer` replaces the building walk; `CompTurretPrioritizeClosest.CanHitTargetWithLoS` asks the verb; the kernel's muzzle check tries the target's shootable cells. `view-transfer` passes in both modes.

**Cause (confirmed):** BMP-2 has no `CompProperties_TurretViewTransfer`, so a manned turret searches for targets from the gunner's cell (2 cells behind the turret on BMP-2, `interactionCellOffset (0,0,-2)`). Only 20 per-def copies across 13 turret XML files have it (checked 2026-12-10).

**Changes**

1. **[CE] `Common/Defs/ThingDefs_Buildings/TurretBuilding_Base.xml`**: add `CompProperties_TurretViewTransfer` to
   `AMCTurretBase` and `AMCArtilleryBase`, so all 56 turrets get it. (Checked 2026-12-10: neither abstract base has
   it; 20 per-def copies remain across 13 turret XML files.)
2. Remove those 20 per-def copies so no def has the comp twice.
3. **[CE] Performance fix in `HarmonyPatches_TurretViewTransfer.GetTurretForSightCheck`:** today, every `GenSight.LineOfSight` call in the game (pawns included) walks every artificial building on the map. With all turrets using the comp, the patch will hit far more often. Replace the walk with a per-map lookup (a `MapComponent` that maps each footprint and interaction cell to its turret, filled in `CompTurretViewTransfer.PostSpawnSetup` and cleared in `PostDeSpawn`).
4. **Still needed besides the comp** (the comp makes the turret's own footprint transparent, but two checks still ignore the enemy's lean cell):
   - **[CE] `CompTurretPrioritizeClosest.CanHitTargetWithLoS`** walks one line, from the turret's centre to the target's cell. Replace that walk with `verb.CanHitTarget(target)`, which already tries every footprint cell and the target's shootable cells. This check is on by default, so it decides most target picks.
   - **[gated] `Verb_LaunchProjectileCE.MuzzleBlocked`**: when the target's own cell is blocked from the muzzle, check its shootable cells (`ShootLeanUtility.CalcShootableCellsOf`) and aim at the first visible one.

**Tests:** a scenario case: BMP-2 manned, a raider behind a rock corner leaning out. The turret takes the raider within 300 ticks, with Prioritize Closest on and with it off.

---

## Item 4 — Fire modes: Burst fire / Full auto / Single shot

**Implemented (2026-12-10, `feature/todo-implementation`):** `TurretFireModesExtension` on the 14 opt-in autocannon/rotary guns; `FullAuto` added to the kernel with a magazine-sized burst, a 400-tick full-auto case, spread growth and settle; `AutoFire` is now Burst fire and the old short burst is retired; the shared Burst: N postfix applies only in a burst mode (kernel Burst fire; CE Auto or Burst), never Single or Full auto. CE keeps its own mode set and gets the Burst: N / Single fix.

### New mode set

| Mode | Behaviour | Replaces |
|---|---|---|
| **Burst fire** | Vanilla/CE burst. Length is the verb's `burstShotCount`, or the "Burst: N" gizmo's value when the gun has `selectableBurstCounts` | "Full burst" (`AutoFire`) |
| **Full auto** *(new, opt-in per turret)* | No burst limit. Keeps firing while the target is valid, the line of fire is clear and the magazine has rounds. Each consecutive shot widens the spread, up to a cap. Stops when the target dies, goes down or is lost, then cooldown | — |
| **Single shot** | 1 round per burst | "One round" |

"Short burst" (`aimedBurstShotCount`) is removed; the Burst: N gizmo covers burst length.

### Which turrets show what

New AMC extension on the **gun** def (it works in both modes; CE's `CompProperties_FireModes` can't get new fields):

```xml
<li Class="AbsolutelyMoreCannons.TurretFireModesExtension">
  <allowFullAuto>true</allowFullAuto>       <!-- default false -->
  <allowSingleShot>true</allowSingleShot>   <!-- default: true unless noSingleShot -->
  <fullAutoSpreadPerShot>0.15</fullAutoSpreadPerShot>   <!-- +15% spread per shot -->
  <fullAutoMaxSpreadMultiplier>3</fullAutoMaxSpreadMultiplier>
  <fullAutoSettleTicks>30</fullAutoSettleTicks>  <!-- trigger off this long: spread resets -->
</li>
```

Availability rules (`FireModeRules.AvailableFireModes`, pure, unit tested):
- **Burst fire:** verb burst > 1 or `selectableBurstCounts` present.
- **Single shot:** `allowSingleShot` (false for rotary guns and `noSingleShot` guns).
- **Full auto:** `allowFullAuto`.
- **Gizmo shown only when at least 2 modes are available.** One-round breech guns (the tank guns, howitzers, Pak, Msta) show nothing.
- The **Burst: N gizmo** shows only in Burst fire.

Proposed opt-in for Full auto: the autocannons (Flak 38 manned/unmanned, Marder ×2, SIDAM, BMP-2, FV510, Kugelblitz, Flak M42, DCA40 ×2, M247) and the rotary guns (Vulcan, GAU-8: Full auto + Burst, no Single). The naval guns keep Burst/Single.

### Code

1. **[CE] `HarmonyPatches.Postfix_Verb_ShotsPerBurstFor`**: apply the Burst: N value only when the mode is Burst fire. *(This is the actual bug the user hit; it fixes CE mode too.)*
2. **[gated] Standalone:**
   - `Enums.FireMode`: current values are `AutoFire`, `BurstFire`, `SingleFire` (checked 2026-12-10). Add `FullAuto`;
     migrate an old `BurstFire` save to `AutoFire`/Burst fire, and present `AutoFire` as "Burst fire" and
     `SingleFire` as "Single shot".
   - `Verb_ShootCE.ShotsPerBurstFor(FullAuto)` returns the magazine count.
   - A new `FullAutoGlue` step in `ShotHooks.BeforeShot`: ends the burst when the target is dead, downed, gone or out of sight. Spray discipline keeps priority when it is on.
   - `ShotAccuracy` / `AccuracyModel`: a spread multiplier `min(max, 1 + perShot × consecutiveShots)`, with the shot counter kept on the verb.
   - `ModeGizmos` and the keys: rename to "Burst fire" / "Full auto" / "Single shot". The Full auto icon is a placeholder copy, listed in `placeholders.txt`.
3. **CE mode Full auto:** not in this plan by default (CE's verb is CE's). See Q4.

**Tests:** unit tests for the availability table and the spread curve. Scenario cases: BMP-2 Single gives 1 launch per burst, Burst with N=2 gives 2; Full auto keeps firing until the target falls and the spread grows; Vulcan offers no Single.

---

## Item 3 — "Careful aim" warms up again and again without shooting

**Implemented (2026-12-10, `feature/todo-implementation`):** one warm-up stage (already in the verb) plus aim memory for a target lost and reacquired within 300 ticks, a 180-tick short ignore list for a muzzle line blocked for 60 ticks, and in `TurretTrackingUtility` the target's angular speed feeds the traverse and widens `alignTolerance`. `aim-interrupts`, `first-shot-timing` and `ref-traverse` pass in both modes.

**Causes:** the two warm-up stages restart from zero if the target ducks at the end; `MuzzleBlocked` cancels the first shot after a full aim; heavy turrets trail moving targets past the 0.25° tolerance.

**Changes** (Standalone kernel unless marked):

1. **One warm-up stage.** Add the aim time to `burstWarmupTicksLeft` when the warm-up **starts** (detected in `Building_TurretGunCE.Tick` the way `Postfix_TurretWarmupScale` detects it). `WarmupComplete` then fires right away, with no second bar and no early `OnWarmupComplete` spin-up.
2. **Aim memory.** The verb remembers the last aimed target (thing ID, tick, aim progress). If the turret picks the same target up again within 300 ticks, it resumes with the time left (`AimDelay.Repeated` with `hasFired` treated as true) instead of starting over.
3. **No dead loop on a blocked muzzle.** Before a burst starts, check the line from the muzzle (with item 2's lean cells). If it is blocked, hold the warm-up at 1 for up to 60 ticks. After that, mark that target as ignored by this turret for 180 ticks so the search picks another one. `TurretTargeting.Find`'s validator reads that short ignore list.
4. **[CE] Moving targets in `TurretTrackingUtility`:** add the target's angular speed to the braking target speed, and widen `alignTolerance` to `max(0.25°, 2 × |ω|)`. This also fixes the same stall in CE mode.

**Tests:** scenario case: a Flak 38 on Careful aim, a target that peeks out and hides every 120 ticks. At least one launch within 600 ticks. Second case: a walking target across the BMP-2's arc gets shot.

---

## Item 1 — Standalone damage is too weak, and should grow with caliber

**Implemented (2026-12-10, `feature/todo-implementation`):** `ArmorRules`, `ArmorResolver`, the marker in `ProjectileCE` and `KernelExplosions`, overkill, the direct-HE `Bomb_Secondary` spread, tuning and tests; `run_phase6.mjs` green. The detail below is the design as built.

**Goal:** a CE-like armour model for AMC's own hits only, so damage grows with penetration and damage (20 mm is the floor, bigger guns do more), without changing vanilla's defs or other mods' weapons.

### 1a. AMC armour resolver [gated]

A Harmony prefix on `ArmorUtility.GetPostArmorDamage`. It acts only while an AMC hit is being applied, which is marked with a `[ThreadStatic]` flag set in `ProjectileCE.DamageHitThing`, `ApplySecondaryDamage` and `KernelExplosions.DamageThingPatch`. Per layer, with armour converted back to CE units (`VanillaToSharpMm`, and a blunt counterpart):

- **Sharp, P ≥ A:** `D × (P − A) / P`, then P = P − A (proportional, like CE; no halving or deflect roll).
- **Sharp, P < A (deflected):** becomes a **blunt hit behind the armour**: blunt damage = `∛(bluntPen × 10000) / 10 × (D / baseD)` (CE's rule), tested against the blunt armour of the same layer.
- **Blunt and explosive:** `D × (P − A) / P`. If stopped, behind-armour trauma = `D × traumaFactor × min(1, P / A)` as Blunt on the flesh (tuning, default 0.25), so armour no longer zeroes a blast.
- **Partial penetration:** add CE's extra blunt hit on the outer part, sized by the share of penetration spent.

It also fixes the explosion mismatch: vanilla `Bomb` is armoured as **Sharp**, but its penetration is converted with the blunt scale. The resolver judges AMC explosions against blunt armour in MPa, as CE does.

### 1b. Overkill carries inward [gated]

For AMC Sharp hits, damage beyond the struck part's health moves to its parent part (fingers → hand → arm → torso), at a tuning share (default 0.75). The follow-up hit is flagged so it can't loop. This is why big rounds will destroy limbs instead of wasting damage on a finger.

### 1c. HE spreads to nearby body parts [gated]

- A `ProjectileCE_Explosive` that **hits a pawn directly** applies its blast damage to the struck part, then to adjacent parts (parent, children, siblings) at 50% / 25% falloff, before the normal area explosion (which then skips that pawn).
- `Bomb_Secondary` (AP-HE such as 20×102 HE and 30×173 HE, plus 150/203 mm APHE) gets the same spread instead of hitting only `LastHitPart`.

### 1d. Tuning (`AMC_CombatTuning.xml`)

New fields: `pawnHitDamageScale` (default 1.0), `behindArmorTraumaFactor` (0.25), `overkillCarryShare` (0.75), `heNeighbourFalloff` (0.5). All the formulas go in a pure `ArmorRules` class with unit tests.

**Expected outcome against power armour (20 mm / 45 MPa equivalent), for checking only:**

| Round | Now (vanilla roll) | After |
|---|---|---|
| 20×102 AP (44 dmg, 30 mm) | full, halved+blunt, or deflected | ~15 sharp + ~15 blunt every hit |
| 30×165 APDS (69, 82 mm) | full | ~52 sharp + ~10 blunt |
| 57 mm APDS (157, 177 mm) | full | ~139 + overkill carried inward |
| 20×139 HE (16 Bomb) | usually 0 | small blunt bruise behind the armour |
| 155 mm HE (549) | vanilla falloff | penetrates; nearby parts hit |

**Tests:** unit tests for every `ArmorRules` branch. One scenario run of 20 shots each (20 mm AP, 30 mm APDS, 57 mm) at an unarmoured and a power-armoured target, damage reported as a table, not gated (owner's test rule).

---

## Item 5 — Cook-off wick ("sssss") before the explosion [CE]

**Implemented (2026-12-10, `feature/todo-implementation`):** `cookOffWickTicks` (90-180) with the captured size, `HissSmall` sustainer, burning-wick overlay and danger notice; the turret cannot fire or reload while the wick burns; the lethal roll moved into `PostPreApplyDamage` with the damage clamped to 1 HP, `PostDestroy` detonates at once, and the state is saved. `cook-off` passes in both modes, including a save/load during the wick.

`Shared/CompTurretAmmoCookOff.cs`, both modes:

1. When the cook-off roll succeeds, **start a wick** instead of exploding:
   - `cookOffWickTicks`, a new XML `IntRange`, default 90~180 (1.5–3 s).
   - The `HissSmall` sustainer, the burning-wick overlay and `GenExplosion.NotifyNearbyPawnsOfDangerousExplosive`, as vanilla's battery and `CompExplosive` do.
   - The explosion size is captured from the magazine at the moment the wick starts.
2. **While the wick burns, the turret can't fire:** `Postfix_TurretGun_Active` returns false, and hauling/reloading stop (same check as `IsCookingOff`).
3. **Lethal hits:** the roll currently sits in `PostPostApplyDamage` (the comp's `PostPreApplyDamage` only takes the
   snapshot). Move the lethal branch into `PostPreApplyDamage` before `TakeDamage`, while non-lethal rolls stay in
   `PostPostApplyDamage`. On success the damage is clamped to leave 1 HP, so the wick can play out. If the turret is
   destroyed anyway during the wick (another hit), it detonates at once in a new `PostDestroy` override (the comp has
   none today).
4. The wick state is saved (`amcCookOffWickTicksLeft`), with sustainer cleanup in `PostDeSpawn`.

**Tests:** a scenario case: force a cook-off. No explosion for ≥ 90 ticks, the turret doesn't fire during that time, then the explosion, then the turret is destroyed. Save and load during the wick: it still explodes.

---

## Gate and docs

- Build both payloads; run `AMC.Kernel.Tests`; re-pin `ce_payload.sha256` with the list of CE-affecting edits.
- Update the testing doc (move items to "Implemented/Fixed by agent"), `KNOWN_ISSUES.md`, `TODO.md` (pending
  items) and `docs/archive/` (completed/settled items). Commit on `vanilla-wip`; no push.

## Questions (defaults in bold)

1. **Item 2, CE mode:** apply the view-transfer comp to all turrets and the Prioritize Closest sight change in CE mode too? **Answer: Yes, both modes.**
2. **Item 1 numbers:** start `pawnHitDamageScale` at **1.0** and rely on the armour model, or raise it now (for example 1.25)? **Answer: Raise it to 1.25**
3. **Item 4 opt-in list:** Full auto on **the autocannons and the rotary guns listed above**? Should the 76 mm / 127 mm naval rapid-fire guns get it too? **Answer: No.**
4. **Full auto in CE mode:** **Standalone only for now** (CE still gets the Burst: N / Single fix), or build it for CE too (more work: CE's verb is patched, not ours)? **Answer: Standalone only**
5. **Full auto vs. Continuous Firing on the Vulcan / GAU-8:** Full auto holds the trigger on one target; Continuous Firing also chains targets in the cone and takes priority when it is on. **Answer: Full auto has different behavior compared to Continuous firing (check each mechanics so you know what i mean), the gatling turrets can have both but both can't be enabled at the same time.**
6. **Cook-off wick:** can it be stopped (for example by EMP, as vanilla's stun stops wicks)? **Answer: No, it always explodes.**

---

# Part 2 — Pending TODO implementation

Source: [TODO.md](TODO.md), pending items only after the 2026-12-10 split. Completed items are in
[docs/archive/TODO-done.md](archive/TODO-done.md); owner-settled items are in
[docs/archive/TODO-settled.md](archive/TODO-settled.md). Item numbers are permanent and are not reused. Part 2 does
not repeat the evidence in TODO.md; it says how each pending item is implemented, tested, and whether it changes
the CE payload.

Legend used below:

- **[code]** shipped code changes.
- **[test]** scenario, harness, matrix or test-only change.
- **[defs]** XML/defs/language change.
- **[docs]** documentation or release note only.
- **[CE]** changes `Shared/` or `BackendCE/`: the CE payload changes and `ce_payload.sha256` must be re-pinned.
- **[gated]** Standalone-only code, or a Standalone-only branch inside `Shared/` behind `!Backend.IsCE`; the CE
  payload stays byte-identical (verify with the payload hash and `check_shared_seam.sh`).
- **[owner]** needs an owner decision before coding.

Code paths below are relative to `Source/AbsolutelyMoreCannons/` unless they name a def (`Common/...`), a test
script (`DevTools/dualmode/...`), a harness file, or a repository-root file. Defs such as `AMC_CombatTuning.xml` are
under `Standalone/Defs/`; test scripts such as `combat_scenario.mjs` are under `DevTools/dualmode/`.

**Code re-validation (2026-12-10).** Part 2 was checked against the current tree. The anchors that exist today are
`KernelExplosions.Postfix` (and its `Prepare`) on `Explosion.GetDamageAmountAt`, `AmmoThing.PreApplyDamage`,
`KernelFlightWorld.Intercepted`, `ProjectileCE.LandOverhead`/`FlatStep`/`OverheadTickInterval`,
`FlightRules.TargetHalfWidth`, `ProjectileCE.PenetrationAmount`/`DamageHitThing`, `Building_TurretGunCE.ExposeData`,
`CompTurretSprayDiscipline.PostExposeData` (not `ExposeData`), and
`CompTurretAmmoCookOff.PostPostApplyDamage`/`TriggerCookOff`. The items below name those anchors; where the first
draft used a different member or a single call site, it is corrected here. The building-damage half of TODO 116 is
already in `Penetration.BuildingFactor`; the plant half is not. `ProjectileCE_AMCFragment` exists but no def uses it
(TODO 141). `RangedWeapon_ArmorPenetrationMultiplier` exists in the vanilla assembly but no AMC gun sets it (TODO 119).

**Corrections applied from the re-validation:**

- TODO 118 now names both interception branches (`FlatStep` and `OverheadTickInterval`), not one.
- TODO 62 now uses `CompTurretSprayDiscipline.PostExposeData` and includes the window fields, not only the ignore list.
- TODO 66 now restores `BurstRecoil` in `PostLoadInit` after `LinkGun()`, through
  `AttackVerb as Verb_LaunchProjectileCE`.
- TODO 145b now says the existing guard is `ProjectileKernelBase.Impact`'s `try/finally`; `LandOverhead` needs its
  own guard around the roof collapse.
- TODO 119 now resolves the stat by `StatDef.Named(...)` with a `StatDefOf` fallback; AMC source does not reference
  a `StatDefOf` member for it.
- TODO 136 now names `DamageDefOf.Flame` (the def vanilla's `Fire.DoFireDamage` applies).
- TODO 146 now notes the `AssociateWithLog(null)` check.
- TODO 126's current order (`BurstsAtDestination` before the roof check) is confirmed.
- TODO 83 now names the kernel and CE comps separately; they are different types.
- Item 2's copy count is 20 copies across 13 XML files (checked), not 12 files/22 copies.
- Item 4's enum is `AutoFire`/`BurstFire`/`SingleFire`; the plan now states the migration.
- Item 5's current roll is in `PostPostApplyDamage`, and `PostDestroy` must be added; the comp has neither today.

## Order of work

1. **P0 — player-facing correctness:** TODO 115, 120, 136, 118, 126, 113, 116, 119, 146, 145b, 8, 141. These are
   the issues a player notices, and most are Standalone-only. TODO 115 is already planned in Item 1 above.
2. **P1 — test reliability:** TODO 1, 2, 3, 4, 6, 7, 42, 144. A sound gate is needed before larger changes.
3. **P2 — cleanup and harness:** TODO 15, 19, 21, 23, 24, 33, 37, 38, 47, 48, 58–63, 66, 67, 71–77, 83–84, 95–104,
   107–110, 129, 133, 138–140, 142–143, 9–11, 16, 26, 31, 32, 44, 79–86, 103, 121.
4. **P3 — observation only:** items whose action is "record the next occurrence and read it"; no code until a
   repeat or an owner decision.

Work packages:

| Package | Items |
|---|---|
| A. Standalone combat and projectile behaviour | 8, 48, 66, 108, 109, 113, 115, 116, 118, 119, 120, 126, 129, 133, 136, 138, 139, 140, 141, 145, 146 |
| B. Turret, reload, ammo and policy | 15, 19, 21, 23, 24, 33, 37, 38, 47, 58, 59, 60, 62, 63, 67, 71, 72, 75, 77, 83, 84 |
| C. Tests, gates and flaky checks | 1, 2, 3, 4, 6, 7, 42, 27, 29, 30, 46, 53, 54, 81, 87, 88, 89, 90, 91, 95, 97, 98, 100, 101, 102, 104, 107, 142, 143, 144 |
| D. Harness tooling | 11, 16, 26, 31, 32, 79, 80, 86, 103, 121 |
| E. Loader and build | 9, 10 |
| F. CE-mode and upstream | 44, 110 |

## A. Standalone combat and projectile behaviour

### TODO 120 — CE explosion falloff [code]

Goal: AMC explosions use Combat Extended's absolute-distance curve instead of vanilla's linear-to-20-percent curve.

1. Add a pure `ExplosionFalloff` class in `Standalone/Combat`: 1.0 at ≤1.5 cells, 0.5 at 2.5, 0.25 at 5, 0.10 at 8,
   0.05 from 12 cells, linear between; a second helper returns vanilla's `1 - 0.8 × distance / radius` factor.
2. Extend the existing `KernelExplosions.Postfix` on `Explosion.GetDamageAmountAt` so it also takes the cell; scale
   the result by `CE / vanilla` only when the explosion is marked as AMC's and a thing is being damaged. Leave
   terrain/fire-chance calls and other mods' explosions untouched.
3. Unit tests at 0, 1.5, 2.5, 3, 5, 8, 12 and radius cells; assert the 76 mm values (528 / 396 / 238) and the
   radius-1 neighbour factor (5×).
4. Scenario: `combat_scenario.mjs ref-explosion` and `explosion-overhead-ap`; remove the three 76 mm entries from
   `FALLOFF_PENDING` once they are in the CE band. CE impact: none ([gated] Standalone file).

### TODO 136 — burning ammo cook-off rate and whole-stack blasts [code]

Goal: a burning stack flashes and destroys itself at CE's rate and produces the same whole-stack-blast behaviour.

1. **Measure first.** Add a harness measurement that sets 12 stacks of `Ammo_30x173mmNATO_HE` on fire and records
   each `damage` event (damage def, amount, source) and flash count for 25 s, in both modes. Expected baseline: CE
   about 48 flashes, Standalone about 19.
2. Add a tuning field `ammoFireDamageMultiplier` to `AMC_CombatTuning.xml` and `CombatTuningDef`. Apply it in
   `AmmoThing.PreApplyDamage` to fire damage only (`dinfo.Def == DamageDefOf.Flame`, which vanilla's
   `Fire.DoFireDamage` uses): scale the effective damage used for the queue and, if the measurement shows the stack
   survives much longer, patch only AMC ammo's fire damage so the stack burns down at CE's rate. Keep non-fire hits
   unchanged.
3. Unit tests for the queue arithmetic; scenario `combat_scenario.mjs ammo-cookoff` and `ammo-detonate`; re-run
   `parity_report.mjs` for the flashes-per-stack numbers.
4. Check the second half explicitly: a detonating stack's fragments must be able to damage and then destroy a
   neighbouring full-health stack so that the neighbour's own whole-stack detonation can roll. If fragments cannot
   do it, adjust the fragment damage or the destruction path, not the full-health detonation formula (O15 is
   intentional). CE impact: none ([gated] Standalone).

### TODO 118 — secondary damage against interceptor shields [code]

1. Change `KernelFlightWorld.Intercepted` to return the `CompProjectileInterceptor` that stopped the round (or
   `null`), instead of only a bool. Both call sites need the change: `ProjectileCE.FlatStep` and
   `ProjectileCE.OverheadTickInterval`.
2. In each intercepted branch of `ProjectileCE`, after `CheckIntercept` has applied the primary damage, apply each
   `secondaryDamage` entry to the shield with the shield multiplier CE uses. Reuse the `ApplySecondaryDamage` rules
   where they fit; confirm whether `CheckIntercept` has already destroyed the projectile before the secondary hit.
3. Scenario: a shield bubble intercepts a round with secondary damage; assert the shield's hit points fall by the
   primary plus each secondary entry. CE impact: none ([gated] Standalone).

### TODO 126 — altitude-fuse shell over a thick roof [code, needs CE measurement]

1. Measure CE first: the indirect 76 mm airburst at the walls range's thick-roof room, as `indirect-roofs` does
   with the GCT. Record whether CE bursts, destroys the shell, or does something else.
2. The current order is confirmed: `LandOverhead` calls `BurstsAtDestination` before its roof check. If CE stops the
   shell at the roof, move the thick-roof check before `BurstsAtDestination`; if CE bursts through it, keep the
   current order and document the parity.
3. Add the case to `combat_scenario.mjs` in both modes. CE impact: none if the code path is Standalone-only.

### TODO 113 — pawn target width [code]

Change `FlightRules.TargetHalfWidth` from `0.5 × bodySize` to `0.25 × bodySize` (CE's collision box), update
`FlightRulesTests`, and rerun `ref-burst-pattern` and `ref-guided` parity. No gate check depends on the width today;
the parity report will move. CE impact: none.

### TODO 119 — gun armour-penetration multiplier [code]

Read the gun's `RangedWeapon_ArmorPenetrationMultiplier` in `ProjectileCE.PenetrationAmount` and multiply the
projectile's mm before conversion. The stat exists in the vanilla assembly; resolve it with
`StatDef.Named("RangedWeapon_ArmorPenetrationMultiplier")` and cache it, or use a `StatDefOf` member if this
RimWorld version has one. Add a unit test using a temporary def that sets the stat. No AMC gun sets it today, so
this is future-proofing; do it with TODO 118/120 rather than alone. CE impact: none.

### TODO 116 — Bullet's plant damage factor [code]

The building half is closed; the plant half is still open. Add a `bulletPlantDamageFactor` tuning field (0.25,
matching CE) and apply it in `ProjectileCE.DamageHitThing` when the hit is a `Bullet` against a `Plant`. Keep
vanilla's `Bullet` def untouched (its `DamageDef.plantDamageFactor` exists but is global to every gun). Add a unit
test and a small scenario that fires a 20 mm AP round at a tree and a bush in both modes; the Standalone damage
should drop to CE's quarter. CE impact: none ([gated] Standalone).

### TODO 66 — saved burst recoil [code]

The recoil term itself is implemented; only the save/load part remains. Persist the verb's `BurstRecoil`
(`lastShotIndex`, `lastShotTick`, `prevLateral`, `prevVertical`, `verticalSinceAim`) on the kernel turret's
`ExposeData` and restore it after load, in `PostLoadInit` after `LinkGun()`, through
`AttackVerb as Verb_LaunchProjectileCE` and its internal `BurstRecoilState`. Add a save/load case that fires a
burst, saves mid-aim, loads and checks the first aimed burst's timing against an unsaved twin. CE impact: none
([gated] Standalone).

### TODO 115 — kernel damage model (Item 1) [code, already planned]

Covered by **Item 1** above (sections 1a–1d). Do not duplicate the design. The only Part 2 additions are:

- Keep the `ArmorUtility.GetPostArmorDamage` prefix gated to AMC hits with a `[ThreadStatic]` marker.
- Add a unit test per `ArmorRules` branch and the 20-shot scenario table from Item 1.
- Do not change vanilla defs or other mods' weapons.
- Treat the owner's "raise `pawnHitDamageScale` to 1.25" answer as a starting value, then measure.

CE impact: none ([gated] Standalone).

### TODO 8 — one hit reached the gunner from the front below the shield [test, maybe code]

Reproduce with deterministic harness rounds at heights 0.80–0.90 from the front, recording `gunnerYs` and the
shield's hit cell. If the shot is inside the arc and below the shield, fix `OpenTopGeometry.IsShieldCovered` or the
shield height; if it came from an angle the test counted as front, fix the test's classification. Add the case to
`open_top_scenario.mjs` or `combat_scenario.mjs shield-pawn-fire`. CE impact: none if Standalone geometry.

### TODO 129 — guided-round edge differences [docs]

No code unless play shows a difference. Keep the two recorded differences: the flat kernel turns heading and height
error separately, and steering reads a walking pawn's drawn position. The guided scenarios already cover the
functional cases; add a case only if a player reports a miss that the current cases cannot reproduce.

### TODO 133 — CE aims above the open-top shield [owner, measurement]

Decide between: (a) accept CE's aim rule (current; realistic but weakens the shield), (b) raise the shield height
in the defs for both modes, or (c) patch CE's aim lower bound for AMC open-top targets. Measure (b) first with a
seeded sniper at 12 cells and the assault rifle at 28; do not change the defs until the owner chooses. CE impact:
(c) is [CE]; (a) is documents only; (b) is [defs].
**Owner Decision:** (a) accept CE aim rule.

### TODO 108 — smokepop belts and broadshields [owner, code]

Decide whether AMC rounds should trigger these. If yes, keep the adapter in `Standalone/Util` and call the belt's
own trigger with a synthetic impact only for kernel hits; do not spawn a fake `RimWorld.Bullet`. If no, document
the difference and leave the code alone. CE impact: none.
**Owner Decision:** yes.

**Implementation note (2026-12-10, narrowed):** Standalone kernel rounds only; the owner says this is not important
enough to risk a fragile CE-side change. Attempt the clean vanilla-trigger adapter; if the typed `BulletImpactData`
cannot be supplied safely without spawning a fake `RimWorld.Bullet`, stop and report instead of shipping a hack.

### TODO 109 — off-screen landing tick [code]

Add a walk-ahead in `KernelUpdateRateTicks`/`FlightRules` for the next cell holding a candidate, so a shot that
meets a wall or pawn on the way lands on the tick the game would move it. Test with `combat_scenario.mjs
flight-step-parity` and `flight-wall-at-tip`. CE impact: none.

### TODO 138 — launch hit flags [code]

Carry vanilla's `ProjectileHitFlags` into the kernel's `Flight` and skip things the flags exclude (intended target
only, non-target pawns, non-target world). Add a unit test per flag and a harness launch with each flag. CE impact:
none.

### TODO 139 — explosion mark lost on save/load [code]

**Implemented (2026-12-10):** `MapComponent_AMCExplosions` saves the live explosion ids; `KernelExplosions.IsKernel` reads it after a load. No dedicated save-in-blast case yet; the ids are pruned to live explosions on save.

Keep AMC's explosion mark on a saved map component keyed by the explosion's `thingIDNumber`, or accept the
mid-blast save case. If implemented, test save/load in the few ticks of a blast and assert a vanilla Wall still
takes the tuning's multiplier after the load. CE impact: none.

### TODO 140 — rules with no case [test]

Add unit tests for the first two: `damageScale` other than 1, and the secondary-damage chance stop. Add scenario
cases for the FCS mid-burst branch and the open-top edge cases only if they become relevant in play. CE impact:
none.

### TODO 141 — unused airburst fragment explosion radius [owner, defs]

Decide: remove the field from the specs that set it, or give those fragments `ProjectileCE_AMCFragment` so the
radius acts. If the field stays unused, a def with a radius is misleading. CE impact: [defs].
**Owner Decision:** Originally this was meant to give explosive payload to 'fragments' so that it is possible to create munition-dispenser kind of projectiles. So yes it is required to make the fragments optionally have explosive power.

**Implementation note (2026-12-10, confirmed):** both CE and Standalone. Add explosive fragment `ThingDef`s whose
`thingClass` is `ProjectileCE_AMCFragment`; use them in the existing 76 mm OtomelaraC and 152 mm 2A65 airburst specs
where `explosionRadius > 0`. Keep the radius optional per fragment spec; a spec with a zero radius keeps the ordinary
fragment def.

### TODO 145 — forced ground cell and roof-collapse guard [owner, code]

(a) The colonist on the ordered cell is expected; no code unless the owner wants friendly-fire protection on the
target cell. (b) The current destroy guard is `ProjectileKernelBase.Impact`'s `try/finally`; `LandOverhead`'s
thin-roof collapse runs before `ImpactThroughVanilla`, so it is outside that guard. Wrap the roof-collapse and the
impact in a local `try/finally` that destroys the shell if the collapse or impact throws. Add a fault-injection test
if the harness can make `RoofCollapserImmediate.DropRoofInCells` throw. CE impact: none.
**Owner Decision:** (a) The colonist on the ordered cell is expected.

### TODO 146 — orphaned-round grammar error [code]

In `ProjectileCE.DamageHitThing`, write no battle-log entry when `launcher` is null; verify that
`result.AssociateWithLog(null)` accepts a missing entry or guard that call too. Test by destroying the turret,
saving, loading and letting the round hit a pawn. CE impact: none.

### TODO 48 — high-RPM sub-tick spacing [owner, CE]

Decide the intended spacing before changing it: the extra shots of a tick should be spread over the tick's flight
and use the projectile's actual heading. The change is in `Shared/HarmonyPatches.cs`, so it is [CE] and needs the
owner's approval; update `feature_scenario.mjs high-rpm-spacing` with the fix. Latent today: the GAU-8's two-shot
ticks have zero offset.
**Owner Decision:** spacing offset = how much distance passed between each projectile shot in two ticks then divided by two.

**Implementation note (2026-12-10, confirmed):** for `n` shots in one tick and speed `S` cells/tick, the extra shot
`i` (i = 1 … n − 1) is placed `i × S / n` ahead of the muzzle: at the current top rate (3900 RPM, 2 shots in a tick)
the second shot is `S / 2` ahead; 3-shot ticks put the second at `S / 3` and the third at `2S / 3`. Three-shot ticks
only arise with a double gatling barrel. Use the projectile's actual heading as the plan already says.

## B. Turret, reload, ammo and policy

### TODO 15 — unused `CompTurretBarrel.IsCETurret` [code, CE]

Delete it, or make it a real type test if a later feature needs it. It is in `Shared/`, so do it in the first
approved Shared change and re-pin the CE payload. No test.

### TODO 19 — duplicate `AMC_Keys.xml` [defs]

Delete the root `Languages/English/Keyed/AMC_Keys.xml`; the `Common/Languages` copy is the one the game loads. Verify
with a load and a key lookup for `AMC_Standalone_Magazine` / `_NoAmmo`. No CE payload change.

### TODO 21 — duplicate suppression patches [code, CE]

Keep the attribute-based patches in `BackendCE/HarmonyPatches_SuppressionImmunity.cs`; remove the string-based
copies in `Shared/HarmonyPatches_EnclosedTurret.cs`. Re-run the suppression scenarios in both modes. This changes
the CE payload.

### TODO 23 — six reflection lookups that find nothing [code, CE]

Delete the dead lookups or retarget them at today's CE members: `TurretTop`, `resetTargetTicks`,
`CompAmmoUser.IsReloading`, `ProjectileCE.exactRotation`, the verb `shotHeight`, and `IsOperational`/`CanSetTarget`.
Do it with TODO 21/15 in one Shared change; re-pin the CE payload; run the CE smoke.

### TODO 24 — stand-in stats show on every item and pawn [defs, owner]

Hide `Bulk` (`alwaysHide`), and decide whether `AimingAccuracy` and `ReloadSpeed` should show on pawns or only on
AMC turrets. The owner should look at an info card in a windowed Standalone game first. [defs], no CE DLL change.
**Owner Decision:** Yes make it show on pawns for now.

**Implementation note (2026-12-10):** keep `Bulk` hidden (`alwaysHide`); leave `AimingAccuracy` and `ReloadSpeed`
visible on pawns. No CE DLL change.

### TODO 33 — Hot reload Defs undoes AMC setup [code]

Hook the end of `PlayDataLoader.HotReloadDefs` and rerun `StandaloneBootstrap.RunSetup` (ammo recipes, tradeability,
warm-up). Test by changing language or using the dev action, then checking a recipe is still on a bench and a
kernel turret keeps its warm-up. CE impact: none if the hook is Standalone-only.

### TODO 37 — reload job ignores a changed selection [code]

At the turret, fail the reload job when the carried ammo is no longer the selected ammo (a `FailOn` toil) instead
of loading the old choice. Add a case to `reload_scenario.mjs`. CE impact: none.

### TODO 38 — reload job clears an autoloader's flag [code]

Clear `isReloading` only when no adjacent autoloader is feeding the turret. Add a case with a colonist and an
autoloader on the same turret. CE impact: none.

### TODO 47 — mode swap misses subclass `everSpawned` [code]

Look the field up on the kernel turret's type or walk the base types; add a swap test using a subclass turret.
Latent today; no CE payload change if Standalone-only.

### TODO 58 — CE redirects a burst with preserve ammo off [test]

Add a case with a neighbour near the line and preserve ammo off, record the CE and Standalone outcomes, and decide
whether the difference is acceptable. No code until measured.

### TODO 59 — downed pawn re-engaged in a later burst [test, investigate]

Add a case that watches the next burst after a downed target and records the turret's current target and the
pawn's state. Use `finder-rules` to see why the Marder re-acquires A. Fix only if the kernel's threat filter is
wrong.

### TODO 60 — another faction's turret ignores spray filters [code]

When vanilla's finder returns an ignored target for a non-player turret, take the kernel's search result instead,
and apply `CompFireArc` there too. Add a non-player case to `spray-ineffective`. CE impact: none.

### TODO 62 — spray ignore list and window not saved [code, CE]

**Implemented (2026-12-10):** `PostExposeData` saves the ignore entries and the health window; `spray-save-load` checks the list survives, in both modes.

Save each `IneffectiveTargetEntry` (`ThingID`, `TargetLabel`, `MarkedTick`, `ExpiryTick`, `ConsecutiveFailCount`,
`HealthAtMark`, `AmmoDefAtMark`) plus the health window (`windowTargetThingID`, `windowStartTick`,
`windowLastShotTick`, `windowShotsFired`, `windowStartHealth`) in `CompTurretSprayDiscipline.PostExposeData`. Update
`spray-save-load` from "list empty after load" to "list as saved". This changes `Shared/`; re-pin the CE payload.

### TODO 63 — CE preserve-ammo prefix after spray refusal [test]

Run the CE case with a downed forced/neighbour target and read the turret's target right after the refused shot.
If CE runs both prefixes, align the kernel's order. No code until measured.

### TODO 67 — GCT third burst stopped after two shots [observation]

Read `facts.stuck` the next time it fails and fix the recorded cause. No code now.

### TODO 71 — dead code in both modes [code, CE]

Remove or retarget the FCS `CanSetTarget`/`IsOperational` patches, `CompTracerLine`, the kind-mismatched
`GetWarmupTimeFromVerb`, and `IsCETurret`. Do it in the same Shared change as TODO 15/21/23. Re-pin the CE payload.

### TODO 72 — two copies of the burst-control policy [code, CE, big]

Move the preserve-ammo and spray-discipline policy into `Shared/` only after the CE-invariance evidence exists
(Harmony order on a target plus a tighter CE accuracy comparison). `targeting_scenario.mjs` in both modes is the
safety net. Until then, every change must be made in both copies. This is a larger refactor, not a quick cleanup.

### TODO 75 — scattered sparks push without `finally` [code, CE]

Wrap the `Rand.PushState`/`PopState` body in `try/finally`. Shared change; re-pin the CE payload; no throw has been
seen, so no test beyond the existing spark case.

### TODO 77 — fire-mode description promises too much [docs, defs]

After TODO 64's owner decision (barrel count wins), reword `AMC_Standalone_FireMode_Desc` to say the mode changes
how the burst ends, not its size, on guns with a "Burst: N" gizmo. [defs].

### TODO 83 — mode swap resets toggles [code, CE]

**Implemented (2026-12-10):** `CompTurretModeSwap` carries fire mode, aim mode, spray discipline and prioritize closest; `swap-carry` checks what the replacement offers, in both modes.

Carry `CompFireModes.CurrentFireMode`, `CompFireModes.CurrentAimMode` and
`CompTurretSprayDiscipline.sprayDisciplineEnabled` onto the replacement turret as prioritize closest and preserve ammo
already are. The comps differ between the kernel (`Standalone/Comps/CompFireModes.cs`) and CE (`CombatExtended`'s
own type), so read/write them through the existing by-name/reflection helpers or a source-side abstraction. Shared
change; re-pin the CE payload; add a swap case.

### TODO 84 - FCS aim-time bonus does not shorten Aimed Shot [docs]

The FCS bonus is **warm-up only**. `FCSPropertiesDefExtension.aimTimeMultiplier` scales the turret's `warmupTime`
through `Postfix_TurretWarmupScale`; it is not related to the kernel's `AimDelay` or to CE's separate Aimed Shot aim
time. Do not change either. This is a naming/description issue: make the field comment, the inspect line and
`docs/fcs_system.md` say "warm-up" rather than implying the whole aim. No AimDelay or CE aim-time code change.

**Owner Decision (2026-12-10, final):** warm-up only. No code change for `AimDelay`; treat TODO 84 as naming/doc
only.

## C. Tests, gates and flaky checks

### TODO 1, TODO 2, TODO 3, TODO 4 — the three open-top checks [test]

- **TODO 1 (`front`):** make the gunner unkillable for the test, or aim the harness rounds at the shield height,
  and treat "no round reached the shield" as inconclusive. Then remove the gate tolerance.
- **TODO 2 (`rear`/`front`):** clamp `faceTurret`'s target cell to the map and raise a `SetupError` when the spawn
  is too close to an edge.
- **TODO 3 (no clear cell):** use a fixed map seed or clear a known area instead of searching.
- **TODO 4 (`seat`):** decide whether the 0.5-cell threshold or the seat mechanic is wrong; make the gunner
  unkillable and record the seat distance. Only then can TODO 144 remove the tolerance.

### TODO 6 — no committed CE reload test [test]

Let a matrix case declare expected error patterns from another mod, so CE's "already has short hash" lines can be
whitelisted. Then add the CE-mode reload case.

### TODO 7 — small gate gaps [test]

Fix the forward-slash path in `phase1.matrix.json`; tighten `wins contains Dialog_MessageBox` to AMC's own dialog;
add the CE `_steam` case; re-record baselines on the current game version.

### TODO 42 — gate tooling limits [test]

Delete `smoke.*.jsonl` at the start of the CE smoke step (or verify the summary's row count); print the harness's
commit and dirty status and refuse a harness DLL older than its sources. The second limit (game detection) stays
documented unless it matters.

### TODO 27 — reload behaviour without a test [test]

Add a harness command listing a pawn's float-menu options on a thing, then a case that fires a manned turret dry
and times the gunner's reload; cover the refusal reasons and the 5-second unforced-reload wait.

### TODO 29 — autoloader behaviour without a test [test]

Add cases for the ammo-set change, a manned turret next to an autoloader, two turrets next to one autoloader, a
non-player autoloader starting filled, and the god-mode empty/fill commands. Leave the graphical fill bar out.

### TODO 30 — one Standalone no-shot [observation]

Keep the no-launch snapshot and the one retry; read the next snapshot. No code until the cause is known.

### TODO 46 — `enclosed` loses a colonist [test]

Record the missing pawn's id and state, and aim the outside hit at a limb or use a smaller amount that still shows
the difference. The case already seeds the pawn and ignites him first; keep the entry open until neither reading
appears for a while.

### TODO 53 — fresh harness game runs in real time [test]

Make `standalone_fire.mjs` `freshGame` pause the game, and find what unpauses it after `tick` calls. This changes
every case's timing, so run the full gate after it.

### TODO 54 — harness `action_commands` cook-off [test]

The test already empties the turret's magazine before the Bomb hit; keep the entry open until the failure has not
been seen for a while.

### TODO 81 — three setup errors in a row [test]

Use the new setup-error text; if maps really lack room, clear the line (trees and rock chunks) instead of searching
for it. No code until a repeat.

### TODO 87, TODO 88, TODO 89, TODO 90 — test-shape gaps [test]

- **TODO 87:** make the settings check say "absent" instead of passing vacuously; build the two Muzzle Flash matrix
  cases from one shared probe list where the matrix format allows.
- **TODO 88:** log once per search in the targeting postfix; use more trials or a tighter rule for `toggle-off`.
- **TODO 89:** add a CIWS-at-ground case (with phase 7's fallback) and a limited-arc case once an arc can act.
- **TODO 90:** let `def_dump` show a def's verbs and read the gun's `warmupTime`; start a real reload in
  `aim-interrupts`; check aiming time against CE's measured numbers, not the case's JS copy of the formula.

### TODO 91 — `swap-rotation` read back 0 once [observation]

The case already records both `set_member` replies and the tick. Keep it; read the next failure. No code.

### TODO 95, TODO 97, TODO 98, TODO 100, TODO 101, TODO 102, TODO 107 — observation and small test fixes [test]

- **TODO 95:** record the target faction's hostility and a sight-line result in the no-launch snapshot.
- **TODO 97:** fix the autoloader comment about a second autoloader; test multi-select and another faction's
  turret; make the reset-reload sampling less timing-sensitive.
- **TODO 98:** keep `ticks.lookTick`; find why the pause lands a tick late before changing other cases.
- **TODO 100:** read `probeNotes` on the next failure; fix the hook or record it as a known CE note.
- **TODO 101:** any future range case longer than 10000 ticks after the park must destroy or re-park the colonists.
- **TODO 102:** record the turret's ammo, gunner job and held hostile when `fiveGaps` fails.
- **TODO 107:** read the recorded state on a repeat; no code until then.

### TODO 104 — once-only errors hide repeats [test]

Give each case a fresh game, or clear the game's once-only keys at case start (a harness command for
`Log.ResetMessageCount` and the once-key set), or count swallowed `ErrorOnce` calls per case. Add the harness support
in package D.

### TODO 142 — phase 5 test tooling [test]

Fix the range-cache key (mod list and helper files), add a copy-then-delete fallback for the cross-volume rename,
refuse duplicate case names, write the matrix report after each case, add a dirty flag to stamps, delete save files
after save-and-load cases, and note the camera requirement in the casing cases.

### TODO 143 — CE "hunkering without suppression" [test]

If it appears in a gate run, add it to `CE_KNOWN_ERRORS` like TODO 35, or keep the case's colonists out of the
fragments' reach. Measure first; no code.

### TODO 144 — gate tolerance and a wrong comment [test]

Make TODO 1/2/4 sound, then remove the tolerance; correct `flight-ground-cell`'s deviation comment when the file is
next edited.

## D. Harness tooling

- **TODO 11:** make the harness DLL rebuild byte-identically; make the single-instance guard work on Windows;
  reject `wait: "none"` in `matrix`.
- **TODO 16:** let `def_dump` print a `ThingFilter` as its sorted `AllowedThingDefs`.
- **TODO 26:** let `def_dump` print a `SimpleCurve` point as its public `X`, `Y`.
- **TODO 31:** let `def_dump` print an `IngredientCount` with its `GetBaseCount()`; compare AMC's 46 recipes and
  the eight stand-ins.
- **TODO 32:** add a harness `GetStatValueAbstract` command, then a parity probe for the stand-in ammo's market
  value; or set their `statBases` to CE's computed value once it can be read.
- **TODO 79:** widen `find_cell`'s search in `ammo_commands.mjs` and `standalone_reload_events.mjs`, or let
  `find_cell` widen its own search when it finds nothing.
- **TODO 80:** check a held pawn's map without the `Map` getter, before multi-map tests.
- **TODO 86:** one tidy-up pass: `read_object` root+call, negative `things_near` radius, `set_member` conversion
  cases, fleck-cap test, throwing setter, nested `damage_thing` absorbed flag, failed patch retry, `ignite_thing`
  attached path, failed `launch_projectile` cleanup, `PawnHold` comment, `clear_area` minified attachment,
  `hitFlags` numeric parsing.
- **TODO 103:** the test already clears a 10×5 strip; keep it and read the next failure. No code unless it repeats.
- **TODO 121:** write NaN/infinity as NULL (or drop only the bad row), count them in `dropped_events`, and stop
  the probe's destroy event from reading a never-flown projectile's position as NaN.

## E. Loader and build

- **TODO 9:** stop reading a refused mod's textures and sounds: return early in the loader before the content
  load. Test with a deliberately refused load order and measure start-up time. No CE payload change.
- **TODO 10:** put the build stamp back in the mode log line without breaking reproducible builds: a separate
  informational line with the commit from the build, or a launch argument. Test both payloads.

## F. CE-mode and upstream

- **TODO 44:** decide whether prioritize closest's finder should ask the gunner or the turret in CE mode. Measure
  CE's own finder with a walled-in gunner, then align the kernel. CE impact: [CE] if shared code changes.
- **TODO 110:** reproduce the mid-flight 155 mm save/load loss, then read CE's `ProjectileCE_Explosive` save/load
  and trajectory state. Only add a CE-side patch if it is narrow and safe; otherwise document it and report it to
  the CE team. Low priority.

## Testing and hand-off rules

- Every [code] item gets a unit test where the rule is pure, and a scenario case where the game is involved.
- [gated] and [CE] items state which payload changes; a [CE] item updates `ce_payload.sha256` and the pinned
  patch counts in the relevant matrix.
- Run `AMC.Kernel.Tests`, the quick gate for the area, and the full `run_phase5.sh` before handing back.
- CE comparisons are measured once after a mechanic is built and reported in `docs/parity/`; a difference is not
  a failure unless the mechanic is broken.
- Keep one game running at a time; quit every game the tests start.
- Commit on `vanilla-wip`; do not push.
