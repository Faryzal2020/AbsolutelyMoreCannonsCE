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

**Cause (confirmed):** BMP-2 has no `CompProperties_TurretViewTransfer`, so a manned turret searches for targets from the gunner's cell (2 cells behind the turret on BMP-2, `interactionCellOffset (0,0,-2)`). Only 12 turret defs have the comp.

**Changes**

1. **[CE] `Common/Defs/ThingDefs_Buildings/TurretBuilding_Base.xml`**: add `CompProperties_TurretViewTransfer` to `AMCTurretBase` and `AMCArtilleryBase`, so all 56 turrets get it.
2. Remove the 22 per-def copies (12 files, listed in the survey) so no def has the comp twice.
3. **[CE] Performance fix in `HarmonyPatches_TurretViewTransfer.GetTurretForSightCheck`:** today, every `GenSight.LineOfSight` call in the game (pawns included) walks every artificial building on the map. With all turrets using the comp, the patch will hit far more often. Replace the walk with a per-map lookup (a `MapComponent` that maps each footprint and interaction cell to its turret, filled in `CompTurretViewTransfer.PostSpawnSetup` and cleared in `PostDeSpawn`).
4. **Still needed besides the comp** (the comp makes the turret's own footprint transparent, but two checks still ignore the enemy's lean cell):
   - **[CE] `CompTurretPrioritizeClosest.CanHitTargetWithLoS`** walks one line, from the turret's centre to the target's cell. Replace that walk with `verb.CanHitTarget(target)`, which already tries every footprint cell and the target's shootable cells. This check is on by default, so it decides most target picks.
   - **[gated] `Verb_LaunchProjectileCE.MuzzleBlocked`**: when the target's own cell is blocked from the muzzle, check its shootable cells (`ShootLeanUtility.CalcShootableCellsOf`) and aim at the first visible one.

**Tests:** a scenario case: BMP-2 manned, a raider behind a rock corner leaning out. The turret takes the raider within 300 ticks, with Prioritize Closest on and with it off.

---

## Item 4 — Fire modes: Burst fire / Full auto / Single shot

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
   - `Enums.FireMode`: add `FullAuto`. `BurstFire` stays in the enum for old saves; the reset rule turns it into Burst fire.
   - `Verb_ShootCE.ShotsPerBurstFor(FullAuto)` returns the magazine count.
   - A new `FullAutoGlue` step in `ShotHooks.BeforeShot`: ends the burst when the target is dead, downed, gone or out of sight. Spray discipline keeps priority when it is on.
   - `ShotAccuracy` / `AccuracyModel`: a spread multiplier `min(max, 1 + perShot × consecutiveShots)`, with the shot counter kept on the verb.
   - `ModeGizmos` and the keys: rename to "Burst fire" / "Full auto" / "Single shot". The Full auto icon is a placeholder copy, listed in `placeholders.txt`.
3. **CE mode Full auto:** not in this plan by default (CE's verb is CE's). See Q4.

**Tests:** unit tests for the availability table and the spread curve. Scenario cases: BMP-2 Single gives 1 launch per burst, Burst with N=2 gives 2; Full auto keeps firing until the target falls and the spread grows; Vulcan offers no Single.

---

## Item 3 — "Careful aim" warms up again and again without shooting

**Causes:** the two warm-up stages restart from zero if the target ducks at the end; `MuzzleBlocked` cancels the first shot after a full aim; heavy turrets trail moving targets past the 0.25° tolerance.

**Changes** (Standalone kernel unless marked):

1. **One warm-up stage.** Add the aim time to `burstWarmupTicksLeft` when the warm-up **starts** (detected in `Building_TurretGunCE.Tick` the way `Postfix_TurretWarmupScale` detects it). `WarmupComplete` then fires right away, with no second bar and no early `OnWarmupComplete` spin-up.
2. **Aim memory.** The verb remembers the last aimed target (thing ID, tick, aim progress). If the turret picks the same target up again within 300 ticks, it resumes with the time left (`AimDelay.Repeated` with `hasFired` treated as true) instead of starting over.
3. **No dead loop on a blocked muzzle.** Before a burst starts, check the line from the muzzle (with item 2's lean cells). If it is blocked, hold the warm-up at 1 for up to 60 ticks. After that, mark that target as ignored by this turret for 180 ticks so the search picks another one. `TurretTargeting.Find`'s validator reads that short ignore list.
4. **[CE] Moving targets in `TurretTrackingUtility`:** add the target's angular speed to the braking target speed, and widen `alignTolerance` to `max(0.25°, 2 × |ω|)`. This also fixes the same stall in CE mode.

**Tests:** scenario case: a Flak 38 on Careful aim, a target that peeks out and hides every 120 ticks. At least one launch within 600 ticks. Second case: a walking target across the BMP-2's arc gets shot.

---

## Item 1 — Standalone damage is too weak, and should grow with caliber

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

`Shared/CompTurretAmmoCookOff.cs`, both modes:

1. When the cook-off roll succeeds, **start a wick** instead of exploding:
   - `cookOffWickTicks`, a new XML `IntRange`, default 90~180 (1.5–3 s).
   - The `HissSmall` sustainer, the burning-wick overlay and `GenExplosion.NotifyNearbyPawnsOfDangerousExplosive`, as vanilla's battery and `CompExplosive` do.
   - The explosion size is captured from the magazine at the moment the wick starts.
2. **While the wick burns, the turret can't fire:** `Postfix_TurretGun_Active` returns false, and hauling/reloading stop (same check as `IsCookingOff`).
3. **Lethal hits:** the roll moves into `PostPreApplyDamage` when the hit would destroy the turret. On success the damage is clamped to leave 1 HP, so the wick can play out. If the turret is destroyed anyway during the wick (another hit), it detonates at once in `PostDestroy`.
4. The wick state is saved (`amcCookOffWickTicksLeft`), with sustainer cleanup in `PostDeSpawn`.

**Tests:** a scenario case: force a cook-off. No explosion for ≥ 90 ticks, the turret doesn't fire during that time, then the explosion, then the turret is destroyed. Save and load during the wick: it still explodes.

---

## Gate and docs

- Build both payloads; run `AMC.Kernel.Tests`; re-pin `ce_payload.sha256` with the list of CE-affecting edits.
- Update the testing doc (move items to "Implemented/Fixed by agent"), `KNOWN_ISSUES.md` and `TODO.md`. Commit on `vanilla-wip`; no push.

## Questions (defaults in bold)

1. **Item 2, CE mode:** apply the view-transfer comp to all turrets and the Prioritize Closest sight change in CE mode too? **Answer: Yes, both modes.**
2. **Item 1 numbers:** start `pawnHitDamageScale` at **1.0** and rely on the armour model, or raise it now (for example 1.25)? **Answer: Raise it to 1.25**
3. **Item 4 opt-in list:** Full auto on **the autocannons and the rotary guns listed above**? Should the 76 mm / 127 mm naval rapid-fire guns get it too? **Answer: No.**
4. **Full auto in CE mode:** **Standalone only for now** (CE still gets the Burst: N / Single fix), or build it for CE too (more work: CE's verb is patched, not ours)? **Answer: Standalone only**
5. **Full auto vs. Continuous Firing on the Vulcan / GAU-8:** Full auto holds the trigger on one target; Continuous Firing also chains targets in the cone and takes priority when it is on. **Answer: Full auto has different behavior compared to Continuous firing (check each mechanics so you know what i mean), the gatling turrets can have both but both can't be enabled at the same time.**
6. **Cook-off wick:** can it be stopped (for example by EMP, as vanilla's stun stops wicks)? **Answer: No, it always explodes.**
