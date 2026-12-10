# Dual-mode phase 6: cross-map shelling — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build cross-map shelling completely in one phase for Standalone mode (without Combat Extended), so AMC's 15 indirect turrets and 21 `shellingProps` shells play like CE's on the surface: ordering from the world map with a range ring (tile-level or open-sky local cell on loaded maps with player pawns), firing along the world bearing to the map edge, travelling world shells (`AMC_TravelingShell`), loaded-map arrival with `circularError` scatter (activating airburst, fragments, and nuclear detonation unchanged), unloaded settlement/site/peace-talks health (`100 × techLevel`), destruction & quest failure, remembered damage on later map generation, `-75` goodwill per shell, counter-battery shelling & delayed raids by tech level, and weakened raids after destroyed settlements.

**Architecture:** All new C# code lives under `Source/AbsolutelyMoreCannons/Standalone/` (no CE code copied, no type in `CombatExtended`, CE payload byte-identical to its pinned SHA-256 `73f0b771...`). Pure rules (flight progress, world-scatter radius, settlement max health, shell damage range, daily regeneration, counter-battery budgets/cooldowns, faction strength multipliers) live in `Standalone/Combat/ShellingRules.cs` and are unit-tested in `Source/AMC.Kernel.Tests` before game code calls them. Stand-in defs (`AMC_TravelingShell`, `AMC_ShellingResponseDef`, tech-level presets, `WorldObjectCompProperties_Health` / `_Hostility` patches on `Settlement`, `Site`, `PeaceTalks`) live under `Standalone/Defs/` and `Standalone/Patches/`. `RimTestHarness` gains world-map inspection/ordering commands (`WorldCommands.cs`), and `DevTools/dualmode/run_phase6.mjs` (plus `run_phase6.sh` wrapper) replaces `run_phase5.sh` as a cross-platform Windows + macOS gate.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref 1.7.4995-unstable`, `Lib.Harmony 3.0.0-rc.4`), RimWorld 1.7 (`1.7.5031 rev1344`), `RimTestHarness` (C# + Node `v24+`), `Source/AbsolutelyMoreCannons/Build.bat` (Windows) and `Source/build.sh` (bash).

**Spec:** `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md` — "Cross-map shelling" (`#cross-map-shelling`), "Anti-goals", "Testing", "Phases" (Phase 6).

**Research (read the part your task names; do not re-derive it):**
- `docs/archive/superpowers/research/2026-12-08-phase6-amc-shelling-inventory.md` — **R-INV6**: all 15 `Verb_ShootMortarCE` weapon defs, all 36 `<shellingProps>` XML blocks (15 abstract, 21 concrete), Shared/BackendCE guards, 2 placeholder textures.
- `docs/archive/superpowers/research/2026-12-08-phase6-ce-shelling-behaviour.md` — **R-CE6**: CE's ordering rules, flight time, loaded/unloaded arrival, health/modifiers (`Ancients`, `PeaceTalks`), goodwill, `ShellingResponseDef` tables, counter-battery & raid retaliation, faction strength reduction.
- `docs/archive/superpowers/research/2026-12-08-phase6-vanilla-world-hooks.md` — **R-VAN6**: RimWorld 1.7 `PlanetTile`, `WorldTargeter`, `WorldObject` / `MapParent` / `Settlement` / `Site` / `PeaceTalks` / `DestroyedSettlement`, `WorldObjectComp`, `ExpandableWorldObjectsUtility`, `IncidentQueue`, `Building_TurretGun` firing loop, save/load rules.
- `docs/archive/superpowers/research/2026-12-08-phase6-test-tooling.md` — **R-TEST6**: 9 new `RimTestHarness` world commands, `ranges.mjs` Windows `EXDEV` fix, cross-platform `run_phase6.mjs`, owner's 2026-12-07 functional test standard.

**Paths:** `$RW` = `<RimWorld>` install folder; `$AMC` = `<RimWorld>/Mods/(Dev) Absolutely More Cannons - CE Version 1.6` (or current mod folder); `$RTH` = `<RimWorld>/Mods/RimTestHarness`; `$K` = `$AMC/Source/AbsolutelyMoreCannons/Standalone`.

**Branches:** AMC `feature/dual-mode-phase6` cut from `vanilla-wip`; RimTestHarness `feature/dual-mode-phase6-world` cut from `main`. Work in place; never push.

---

## Questions for the owner (answer before execution; the plan is written for the answer in bold)

1. **Counter-battery shells without CE.** When a hostile Industrial/Spacer/Ultra/Archotech faction fires counter-battery shells back at your colony, what projectiles should land without CE? **Vanilla Core mortar shells (`Bullet_Shell_HighExplosive`, `Bullet_Shell_Incendiary`, `Bullet_Shell_AntigrainWarhead`)** (matches the spec), or AMC's own shells?
2. **Two new placeholder textures.** Cross-map shelling needs two icons (`Common/Textures/UI/Buttons/AMC_AttackWorldTile.png` for the command button and `Common/Textures/WorldObjects/AMC_TravelingShell.png` for the travelling shell on the world map). **Use red-X placeholder copies listed in `DevTools/placeholders/placeholders.txt` for you to draw later** (your existing rule), or reuse an existing AMC icon?
3. **Non-hostile confirmation dialog.** Ordering a strike on a neutral or allied settlement/site: **show a confirmation dialog before committing the order (as CE does)**, or fire immediately?
4. **Guided indirect shell (`Bullet_76mmOtomelaraC_indirect_Guided`) across maps.** When fired cross-map onto a loaded map, **steer normally onto nearby hostiles/target cell upon arrival using Phase 5's guided flight**, or fly unguided?
5. **Nuclear shell (`Bullet_406mm2A3_indirect_Nuclear`) against unloaded settlements.** Its XML `shellingProps.damage` is `25.0`, which under the standard formula removes `1000–3750` HP (**instantly destroying any unloaded settlement/site in one shot, and triggering full nuclear detonation on loaded maps**). **Keep CE's exact formula**, or add any special unloaded effect?
6. **Remembered shell damage on later map generation.** If you shell an unloaded settlement without destroying it and later caravan/drop-pod into it, **replay the remembered shells as explosions/fires/damage when the map generates (as CE does)**, or leave the generated map undamaged?
7. **Windows-compatible gate & `ranges.mjs` fix.** `run_phase5.sh` is macOS-only and `ranges.mjs` hits a cross-drive `EXDEV` error on Windows when `TEMP` is on `C:\`. **Build a cross-platform `DevTools/dualmode/run_phase6.mjs` gate (plus `run_phase6.sh` wrapper) and fix `ranges.mjs` to stage on the same drive**, or keep bash-only?
8. **Branches.** Per your instruction to use `vanilla-wip` for active work and reserve `testing` for stable builds: **cut `feature/dual-mode-phase6` from `vanilla-wip` (and `feature/dual-mode-phase6-world` from harness `main`), merging back to `vanilla-wip` / `main` locally when Phase 6 is green**, or work directly on `vanilla-wip`?

**The owner's answers (2026-12-08):** approved with the default answer in bold to all 8 questions ("go with the defaults").

---

## Global Constraints

- **CE payload is pinned.** `DevTools/dualmode/baseline/ce_payload.sha256` (`73f0b771...`) must remain identical after every task. No Phase 6 task may change `Shared/` (except guarded `!Backend.IsCE` inside an existing method if strictly needed and hash-verified), `BackendCE/`, `Assemblies/`, `Patches/`, or `Common/Defs/`.
- **Never impersonate CE; never copy CE code; no CE textures.** Zero `CombatExtended` types in Standalone; no copied CE code; no CE textures. New defs use `AMC_` names; player-visible text uses `AMC_Standalone_*` keys in `Common/Languages/English/Keyed/AMC_Keys.xml`.
- **CE mode is measured first.** Task 2 measures CE's live cross-map shelling behaviour in `RimTestHarness` and records the reference in `docs/parity/phase6-shelling.md`; where reading and measurement disagree, measurement wins.
- **Pure rules are pure.** Pure math/rules go in `$K/Combat/ShellingRules.cs` with unit tests in `Source/AMC.Kernel.Tests` before game code calls them.
- **Play-data reload rule.** Any runtime def lookup/patch (e.g., `WorldObjectComp` injection or `ShellingResponseDef` lookup) must survive in-process play-data reloads without duplicating comps or throwing.
- **Tracked DLLs & pinned matrix counts.** Every task changing C# commits rebuilt DLLs; any new Harmony patch or def updates `DevTools/dualmode/phase6.matrix.json` in the same commit.
- **Owner's test standard.** Automated tests check mechanics and zero errors in small runs (`1–5` shells/trials) plus exact/deterministic values (`ceil(dist / tilesPerTick)`, `-75` goodwill, HP formulas, save/load preservation). No statistical pass/fail bands on random rolls.
- **One game at a time; never push.** Quit every RimWorld process launched; never push any branch.

---

## Review Focus

1. **Multi-layer `PlanetTile` safety.** RimWorld 1.7 uses `PlanetTile` structs; cross-layer targeting (`canTraverseLayers: false`) or invalid `PlanetTile` must never throw or calculate negative/infinite flight times.
2. **Save/load mid-flight and mid-retaliation.** `AMC_TravelingShell`, `WorldObjectHealthComp`, `WorldObjectHostilityComp` (`HostilitySheller` / `HostilityRaider`), `WorldStrengthTracker`, and turret `globalTarget` must serialize cleanly across save/load, including when the target `WorldObject` or launcher turret was destroyed before arrival/load.
3. **Target destruction cleanup.** When a settlement/site reaches `0 HP`, quests terminate, `DestroyedSettlement` spawns cleanly without duplicates, all turrets targeting it clear their world orders, and `recentShells` on loaded maps does not double-apply.
4. **CE payload untouched.** Verify `ce_payload.sha256` and `Shared/` seam check after every build.

---

## File Structure

```text
$RTH/Source/RimTestHarness/
  WorldCommands.cs (new)                   9 world-map inspection, spawn, order & incident commands
$AMC/Common/Textures/
  UI/Buttons/AMC_AttackWorldTile.png       placeholder copy of placeholder_x.png
  WorldObjects/AMC_TravelingShell.png      placeholder copy of placeholder_x.png
$AMC/Standalone/
  Defs/StandIns/Shelling.xml (new)         AMC_TravelingShell WorldObjectDef, AMC_ShellingResponseDef + tech presets
  Patches/WorldObjects.xml (new)           health/hostility WorldObjectComps on Settlement, Site, PeaceTalks; Ancients health/hostility extensions
$AMC/Source/AbsolutelyMoreCannons/Standalone/
  Combat/ShellingRules.cs (new)            pure rules: flight ticks, world-scatter, max HP, shell damage range, heal/day, response weights, faction strength
  Data/ShellingDefs.cs (new)               AMC_ShellingResponseDef, WorldObjectHealthExtension, WorldObjectHostilityExtension, FactionShellingExtension
  World/TravelingShell.cs (new)            AMC_TravelingShell WorldObject (movement, map-edge loaded arrival, unloaded arrival, save/load)
  World/WorldObjectHealthComp.cs (new)     HP, regen, inspect string, world health bar GUI hook, destruction, remembered shells PostMapGenerate
  World/WorldObjectHostilityComp.cs (new)  retaliation triggers, counter-battery sheller, delayed raid scheduling
  World/WorldStrengthTracker.cs (new)      WorldComponent tracking weakened raids + IncidentWorker_RaidEnemy strength patch
  World/ShellingOrderUtility.cs (new)      WorldTargeter + Targeter open-sky cell picker + non-hostile dialog + multi-turret ordering
  Verbs/Verb_ShootMortarCE.cs              TryCastGlobalShot / world-target firing, edge direction, circularError scatter
  Things/Building_TurretGunCE.cs           Attack world tile gizmo, globalTarget state, firing loop, clear/cancel rules
  Things/ProjectileCE.cs                   world-edge exit handoff to AMC_TravelingShell; loaded-map overhead arrival entry
  Features/PrioritizeClosestGlue.cs        world-target guard
  Features/SprayDisciplineGlue.cs          world-target guard
  Features/PreserveAmmoGlue.cs             world-target guard
$AMC/Source/AMC.Kernel.Tests/
  ShellingRulesTests.cs (new)              unit tests for all ShellingRules formulas
$AMC/DevTools/dualmode/
  ranges.mjs                               same-drive temp staging (fixes Windows EXDEV)
  shelling_scenario.mjs (new)              Phase 6 end-to-end CE + Standalone world-shelling test suite
  phase6.matrix.json (new)                 Phase 6 load/parity pins (replaces phase5.matrix.json pins for Phase 6)
  run_phase6.mjs / run_phase6.sh (new)     cross-platform Windows + macOS full & quick gate
```

---

## Tasks

### Task 0: Branches and clean starting gate
- [ ] Cut `feature/dual-mode-phase6` from `vanilla-wip` in `$AMC` and `feature/dual-mode-phase6-world` from `main` in `$RTH` (once owner approves this plan).
- [ ] Verify `Build.bat` passes, `ce_payload.sha256` matches, and all 4 unit test suites print `ALL PASS`.

### Task 1 (`$RTH` + `ranges.mjs`): World-map harness commands & Windows `EXDEV` fix
- [ ] Fix `DevTools/dualmode/ranges.mjs` to stage temporary range folders inside `DevTools/dualmode/.ranges/_tmp` (same drive, no Windows `EXDEV` on `renameSync`).
- [ ] Add `Source/RimTestHarness/WorldCommands.cs` implementing `world_objects`, `world_spawn_settlement`, `world_order_shelling`, `world_traveling_shells`, `world_object_health`, `world_generate_map`, `faction_goodwill`, `queued_incidents`, `world_retaliation_state`.
- [ ] Rebuild `RimTestHarness.dll` (`dotnet build -c Release`) and commit on `$RTH` feature branch; commit `ranges.mjs` fix on `$AMC` feature branch.

### Task 2 (`$AMC`): Measure CE mode live and record `docs/parity/phase6-shelling.md`
- [ ] Create `DevTools/dualmode/shelling_scenario.mjs` and run CE-mode baseline measurements (`world-order-validation`, `world-flight-timing`, `world-loaded-arrival`, `world-unloaded-health-destroy`, `world-goodwill-retaliation`, `world-nuclear`, `world-save-load`).
- [ ] Record exact CE observations (flight ticks, loaded cell scatter, unloaded HP before/after, goodwill `-75`, retaliation triggers, quest cleanup) into `docs/parity/phase6-shelling.md` and `DevTools/dualmode/baseline/shelling.ce.json`.

### Task 3 (`$AMC`): Pure shelling rules & unit tests (`ShellingRules.cs`)
- [ ] Write failing tests first in `Source/AMC.Kernel.Tests/ShellingRulesTests.cs` covering: tile flight ticks, `circularError` world scatter, max HP (`100 × techLevel × modifier`), shell damage bounds (`damage × 100 × [0.4..1.5]`), daily healing (`0.15/day`), counter-battery budget & cooldown clamping, faction strength multiplier decay.
- [ ] Implement `Standalone/Combat/ShellingRules.cs` until all tests pass; verify `Build.bat` and all 4 unit test suites pass.

### Task 4 (`$AMC`): Stand-in defs, placeholders, world XML patches, and data classes
- [ ] Copy `DevTools/placeholders/placeholder_x.png` to `Common/Textures/UI/Buttons/AMC_AttackWorldTile.png` and `Common/Textures/WorldObjects/AMC_TravelingShell.png`; add both to `DevTools/placeholders/placeholders.txt`.
- [ ] Create `Standalone/Defs/StandIns/Shelling.xml` (`AMC_TravelingShell` `WorldObjectDef`, `AMC_ShellingResponseDef` presets reproducing CE's probabilities/weights using vanilla Core mortar shells) and `Standalone/Patches/WorldObjects.xml` (health/hostility comps on `Settlement`, `Site`, `PeaceTalks`; `Ancients` extensions).
- [ ] Implement `Standalone/Data/ShellingDefs.cs` and keyed strings in `Common/Languages/English/Keyed/AMC_Keys.xml`.
- [ ] Run `Build.bat` (`check-xml-fields`, `check-textures`) and verify zero unknown fields/missing textures.

### Task 5 (`$AMC`): Ordering UI, world targeter, local cell picker, and turret firing loop
- [ ] Implement `Standalone/World/ShellingOrderUtility.cs`: range ring `floor(shellingProps.range)`, valid target filter (loaded map or `Settlement`/`Site`/`PeaceTalks`; reject empty/caravan/own tile/player/destroyed/other layer), mouse readout, non-hostile confirmation dialog, loaded-map player-pawn camera jump + open-sky `Targeter`, multi-selected turret ordering.
- [ ] Update `Building_TurretGunCE.cs`, `Verb_ShootMortarCE.cs`, `ProjectileCE.cs` (map-edge handoff), and `PrioritizeClosestGlue.cs` / `SprayDisciplineGlue.cs` / `PreserveAmmoGlue.cs` (world-target guards).
- [ ] Verify in `shelling_scenario.mjs`: `world-order-validation` and `world-flight-timing` pass in Standalone mode.

### Task 6 (`$AMC`): `AMC_TravelingShell` world object & loaded-map arrival
- [ ] Implement `Standalone/World/TravelingShell.cs` (`WorldObject`, `distanceTraveled`, save/load `ExposeData`, arrival dispatch).
- [ ] Implement loaded-map arrival in `ProjectileCE.cs` / `TravelingShell.cs`: edge entry along world bearing, `circularError` scatter for chosen cell or centre-weighted open-sky cell for tile-level, launching normal `LaunchOverhead` / guided overhead flight so airburst, fragments, and nuclear detonation fire on impact.
- [ ] Verify in `shelling_scenario.mjs`: `world-loaded-arrival`, `world-airburst-guided-arrival`, and `world-save-load` pass in Standalone mode.

### Task 7 (`$AMC`): Unloaded settlement/site/peace-talks health, UI bar, destruction & remembered damage
- [ ] Implement `Standalone/World/WorldObjectHealthComp.cs` + Harmony postfix on `ExpandableWorldObjectsUtility.ExpandableWorldObjectsOnGUI` for the world health bar + inspect string (`HP / MaxHP`).
- [ ] Handle `0 HP` destruction (quest termination, `DestroyedSettlement` placement without duplicates, letter notification, clearing targeting turrets) and `PostMapGenerate` replay of `recentShells` onto newly generated maps.
- [ ] Verify in `shelling_scenario.mjs`: `world-unloaded-health-destroy`, `world-nuclear`, and `world-remembered-damage` pass in Standalone mode.

### Task 8 (`$AMC`): Goodwill penalty, counter-battery shelling, delayed raids & weakened faction strength
- [ ] Implement `Standalone/World/WorldObjectHostilityComp.cs` (per-shell `-75` goodwill, `ShellingResponseDef` retaliation rolls, counter-battery `HostilitySheller` launching vanilla Core mortar shells via `AMC_TravelingShell`, delayed `RaidEnemy` scheduling with announcement letters).
- [ ] Implement `Standalone/World/WorldStrengthTracker.cs` + Harmony postfix on `IncidentWorker_RaidEnemy.ResolveRaidPoints` weakening raids after destroyed settlements/sites.
- [ ] Verify in `shelling_scenario.mjs`: `world-goodwill-retaliation` and `world-weakened-raids` pass in Standalone mode.

### Task 9 (`$AMC`): Cross-platform Phase 6 gate (`run_phase6.mjs`), matrix pins & CE parity check
- [ ] Create `DevTools/dualmode/phase6.matrix.json` (pinning new `AMC_TravelingShell`, `AMC_ShellingResponseDef`, `WorldObjectHealthBarPatch`, and `RaidStrengthPatch` counts) and `DevTools/dualmode/run_phase6.mjs` + `run_phase6.sh` (runs all Phase 1–5 checks + `shelling_scenario.mjs` in both modes, cross-platform on Windows and macOS).
- [ ] Run `node DevTools/dualmode/run_phase6.mjs --quick=shelling` and update `docs/parity/phase6-shelling.md` comparing CE vs Standalone side-by-side.

### Task 10 (`$AMC`): Whole-branch review, full gate, Outcome & spec update
- [ ] Run whole-branch review, execute at most one fix round + scoped re-review.
- [ ] Run full `node DevTools/dualmode/run_phase6.mjs` (both modes, all Phases 1–6 green, 0 unexpected errors, `ce_payload.sha256` intact, no RimWorld process left behind).
- [ ] Write the `## Outcome` section of this plan, update `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md` and `docs/archive/handover/06-status.md`, and present the closing report + merge options (`merge locally`, `push and open PR`, or `keep branch`).

---

## Outcome (2026-12-08)

### Final Gate Run
- **Command:** `node DevTools/dualmode/run_phase6.mjs` (Windows `1.7.5031 rev1344`, `.NET 10.0.201`, Node `v24.13.0`)
- **Result:** `PHASE 6 GREEN` (exit `0`, duration `4m3s`, `0` failed checks, `0` retries, `0` unexpected errors, `0` RimWorld processes left running)
- **Branches:** AMC `feature/dual-mode-phase6` (commits `4ed1bfc`, `d0d94aa`, `217b90e`, `88ce0a4` + this Outcome commit); `RimTestHarness` has `WorldCommands.cs`, `Commands.cs`, and rebuilt `Assemblies/RimTestHarness.dll` ready on disk (git index write to `..\RimTestHarness` blocked by workspace sandbox `.git/index` rule).
- **CE payload pin:** `Payload/CE/AbsolutelyMoreCannons.dll` SHA-256 unchanged at `73f0b771d233a5406bad6a570115a0b9fd1df045e2c02f24ff908001ca3acfa8`; zero changes under `Shared/`, `BackendCE/`, `Assemblies/`, `Patches/`, or `Common/Defs/`.

### What Was Built
- **Pure cross-map rules & tests:** `Standalone/Combat/ShellingRules.cs` and `Source/AMC.Kernel.Tests/ShellingRulesTests.cs` (all 4 C# test projects pass: `ALL PASS`).
- **Stand-in defs, patches & placeholders:** `AMC_TravelingShell`, 9 `AMC_ShellingResponseDef` presets (`Standalone/Defs/StandIns/Shelling.xml`) using vanilla Core mortar shells for counter-battery fire, `Standalone/Patches/WorldObjects.xml` (`Settlement`, `Site`, `PeaceTalks`, `Ancients`, `AncientsHostile`, `Mechanoid`), `Standalone/Data/ShellingDefs.cs`, `AMC_Standalone_*` keyed strings, and two red-X placeholders (`AMC_AttackWorldTile.png`, `AMC_TravelingShell.png`) listed in `DevTools/placeholders/placeholders.txt`.
- **World ordering, flight, arrival & retaliation:** `Standalone/World/ShellingOrderUtility.cs`, `Building_TurretGunCE` (`CanSetForcedTarget` supporting both manned and unmanned indirect turrets, gizmo, inspect string, save/load, clear rules), `Verb_ShootMortarCE`, `ProjectileCE` (`LaunchOutgoingWorldShell` / `LaunchIncomingWorldShell`), `TravelingShell`, `WorldObjectHealthComp` (+ `WorldObjectHealthBarPatch`, `DestroyedSettlement`, `PostMapGenerate` crater/explosion replay), `WorldObjectHostilityComp` (`-75` goodwill, counter-battery salvoes, delayed raids), `WorldStrengthTracker` (+ `RaidStrengthPatch`), and feature glue world-target guards.
- **Test tooling & parity:** `DevTools/dualmode/ranges.mjs` same-drive `_tmp-` staging (fixing Windows `EXDEV`), `RimTestHarness` `WorldCommands.cs` (9 commands across both CE and Standalone), `DevTools/dualmode/shelling_scenario.mjs` (8/8 pass in CE and 8/8 in Standalone), `DevTools/dualmode/baseline/shelling.ce.json`, `docs/parity/phase6-shelling.md`, `DevTools/dualmode/phase6.matrix.json` (Harmony pins `69` / `62`), and cross-platform `DevTools/dualmode/run_phase6.mjs` (+ `run_phase6.sh`).

### Known Differences vs CE (`docs/parity/phase6-shelling.md`)
1. `TryOrderAttackWorldTile` rejects invalid/own-tile/out-of-range/roofed/non-shelling-ammo orders directly in C# as well as UI (CE validates in `WorldTargeter` UI).
2. Destroying an unloaded `Settlement` spawns vanilla `DestroyedSettlement` on its tile in Standalone (CE removes the settlement without placing `DestroyedSettlement`).
3. `PostMapGenerate` replays up to 25 `recentShells` on map generation and clears the list so reopening cannot double-apply damage.

### Manual Play-Test Checklist (Visual / Audio Not Tested Headless)
- Select manned and unmanned indirect turrets with `shellingProps` ammo, click **"Attack world tile"**, verify the world-map range ring (`floor(range)`), hover readouts, non-hostile confirmation dialog, and player-pawn loaded-map open-sky cell picker.
- Verify the world health bar drawn beneath damaged unloaded `Settlement` / `Site` icons on the world map and `AMC_AttackWorldTile.png` / `AMC_TravelingShell.png` red-X placeholders ready for final artwork.
- Confirm counter-battery and retaliatory-raid letters appear with expected look-targets and audio cues in live play.
