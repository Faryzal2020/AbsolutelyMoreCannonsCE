# Dual-mode phase 4: shared features on the kernel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Without Combat Extended, AMC's own turret features behave as they do with CE: barrel animation and muzzle origin, smoke, enclosed turrets, view transfer, the FCS requirement, prioritize closest, preserve ammo, spray discipline, cook-off, decals, nuclear effects, the status overlay, the fabricator's personality, settings, Muzzle Flash and SOS2 compatibility, fire and aim modes, and the direct/indirect mode swap. Each is proven by an automated scenario that passes in both modes.

**Architecture:** Research showed that most of these features already attach to methods the kernel has, so for them this phase is tests plus small fixes. The real build work is in the Standalone payload: the kernel turret gets its own target choice (`TryFindNewTarget`), the kernel verb gets a before-shot and an after-shot step, and prioritize closest, preserve ammo and spray discipline are wired to them by glue code under `Standalone/` that calls the decision classes already in `Shared/`. Fire and aim modes, warm-up and burst pacing are kernel-only. **The CE payload changes in exactly two places, both decided by the owner on 2026-12-05** (Task 6: the FCS range bonus, which never worked with CE, is replaced by a burst-cooldown bonus in both modes; Task 7: scattered sparks, dead in both modes, are fixed in both). Everything else leaves the CE payload byte-identical: the other edits needed in `Shared/` are written inside branches on the compile-time constant `Backend.IsCE`, which the compiler removes from the CE build.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref`, `Lib.Harmony` 3.0), RimWorld 1.7, RimTestHarness (C# mod + Node runner), bash and Node for dev scripts.

**Spec:** `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. Read "Anti-goals", "Mechanic mapping" (the rows marked "Same": fire modes, mode swap, and the long row of AMC features), "Standalone kernel components" (Turret, Verbs, Fire modes), "Testing".

**Research (read the part your task names; do not re-derive it):**
- `docs/archive/superpowers/research/2026-12-05-phase4-shared-feature-inventory.md` — **R-FEAT**: per feature, the files, how it attaches, which kernel members it uses and their state, what a test can see; every by-name lookup in `Shared/` (section A); vanilla patches that newly reach kernel turrets (B); the kernel's flow and hook points (C).
- `docs/archive/superpowers/research/2026-12-05-phase4-ce-only-gameplay-port.md` — **R-PORT**: what each `BackendCE/` file does, which shared decision methods it calls, the kernel moment that corresponds, CE's fire and aim modes as observable behaviour, and a proposed cut.
- `docs/archive/superpowers/research/2026-12-05-phase4-test-tooling.md` — **R-TEST**: harness inventory, what proves each feature headless, proposed harness additions N1–N7, existing scripts and their helpers, what a live probe saw in Standalone mode.
- Phase 3's plan, section "Outcome": `docs/archive/superpowers/plans/2026-12-04-dual-mode-phase3-ammo-loop.md` (gate, retry rules, pinned numbers, differences from CE).

**Paths:** `$RW` = the RimWorld install folder. `$AMC` = `$RW/Mods/AbsolutelyMoreCannonsCE`. `$RTH` = `$RW/Mods/RimTestHarness`. CE is the Workshop item `294100/2890901044`. Decompile with `~/.dotnet/tools/ilspycmd -t <Full.Type> <dll>`; the game assembly is `$RW/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll`.

**Branches:** AMC `feature/dual-mode-phase4` (from `testing` at `c4117db`). Harness `feature/dual-mode-shared-features` (from `main` at `8ab8d17`). Work in place; the game only loads mods from `Mods/`. Never push.

## Global Constraints

- **The CE payload changes only in Tasks 6 and 7.** `DevTools/dualmode/baseline/ce_payload.sha256` (created in Task 0 from `c4117db`'s `Payload/CE/AbsolutelyMoreCannons.dll`) holds the expected hash. After every AMC task: `bash Source/build.sh` passes, `shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256` passes ("the CE payload check" below), `git diff --quiet c4117db -- Assemblies Patches` holds, and `git diff --stat c4117db -- Common/Defs` lists nothing but `ThingDefs_Items/Items_FCS.xml` (Task 6). Only Tasks 6 and 7 may update the hash file, each with the bounded-diff evidence its steps name. In every other task: new code goes under `Source/AbsolutelyMoreCannons/Standalone/`; an edit in `Shared/` is allowed only inside an existing method, inside a branch on `Backend.IsCE` (or a `Backend.IsCE ? a : b` constant expression) that leaves the CE build's output unchanged; no new type, member or file in `Shared/`. If an edit cannot be written that way, do not make it: record it in `docs/TODO.md` as "needs the CE-invariance evidence of R-TEST section 5" and report it.
- **CE-mode behaviour changes only as the owner decided** (2026-12-05): the FCS range bonus becomes a burst-cooldown bonus (Task 6) and scattered sparks start to appear (Task 7). Nothing else a CE player can see may change.
- **CE mode is the reference.** Every feature scenario runs in CE mode first, on the tree as it is, and its CE result is what Standalone must match on the facts the case asserts. If a case fails in CE mode because CE mode does not behave as R-FEAT or R-PORT says, correct the assertion to what CE mode does and say so in the task report; never weaken a case to make Standalone pass.
- **Never impersonate CE.** No type in a `CombatExtended` namespace in Standalone mode. New defs get AMC names (`AMC_…`).
- **Never copy CE code.** R-PORT describes behaviour; write the code from it. CE's decompiled source may be read to learn a member's name, type and meaning, never pasted or paraphrased line by line. AMC's own `BackendCE/` files are AMC's code and may be read and adapted. Player-visible text is written fresh under AMC's translation keys (`AMC_Standalone_…`, in `Common/Languages/English/Keyed/AMC_Keys.xml`).
- **No CE textures.** Every graphic or icon path used in Standalone mode exists under `Common/Textures` or in the base game (`check-textures` enforces it).
- **Placeholder textures (owner's rule, all phases).** A texture that is needed but not drawn yet is a copy of `DevTools/placeholders/placeholder_x.png` saved under `Common/Textures/` at its final path and final file name; code refers to that name from the start; the path is added to `DevTools/placeholders/placeholders.txt`. Never point code at base-game icon paths as stand-ins.
- **One XML def set.** Nothing under `Common/Defs` or `Patches/` is edited, except the three FCS items in `Common/Defs/ThingDefs_Items/Items_FCS.xml` in Task 6 (the same file serves both modes). Standalone-only XML goes in `Standalone/Defs` and `Standalone/Patches`.
- **Kernel names match CE's where anything outside the kernel reads them** (R-FEAT section A lists every by-name lookup and the member kind it expects: field, property or method).
- **CE settings are taken at their defaults** (mid-burst retarget is on by default).
- **Play-data reload rule:** anything that modifies defs must run again after every play-data load (the `AmmoSetup` pass is the pattern), and must be safe to run twice.
- **Tracked DLLs, reproducible builds, pinned numbers.** A task that changes C# commits the rebuilt DLL(s). From Task 3 on `DevTools/dualmode/phase4.matrix.json` is the authoritative matrix; a task that adds defs or Harmony patches updates its pinned numbers in the same commit and says which and why.
- **Non-blocking problems** go into `docs/TODO.md` (what was seen, evidence, date) and are not fixed now.
- **Known flaky checks** (unchanged from phase 3): `open_top` cases `front`, `rear`, `seat` in the CE scenario comparison; one recorded retry for a no-launch firing attempt, at most 2 turrets per run; one recorded retry for the `SuppressionUtility.InterceptorZonesFor` error in CE mode. Test gunners come from `spawnGunner` (capable of violence).
- **Game runs:** before launching, confirm no game from this install is running; always quit it afterwards. One game at a time.
- **Commits** end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. No machine paths or personal details in committed files.

## Review Focus

Conditions the spec implies that are easy to miss; each has a test in the task named.

1. **A forced target is never changed or dropped by the new target choice.** With prioritize closest, spray discipline and preserve ammo on, a turret ordered onto a far target keeps firing at it while a nearer hostile stands in its cone. (Task 9: case `forced-target`.) *Corrected by the final review (2026-12-06):* this holds for prioritize closest and preserve ammo, and for continuous firing (spray discipline) while no other hostile stands inside its 10-degree cone. With another hostile inside that cone, continuous firing's held burst left the forced target in both modes (it alternated between them, 10 shots each), and a new force-attack order given during a held burst changed the forced target but not the burst (measured in `forced-target` runs 3 and 4, CE and Standalone alike; TODO 82). *Since the owner's decision of 2026-12-06 ("the forced target wins"; Outcome, "The owner's decisions of 2026-12-06"):* in both modes a forced target is also never changed or dropped by continuous firing: every shot of the held burst goes to it with another hostile in the cone, it is still shot at when downed, a new force-attack order ends the hold before the next shot and the turret goes to the new target, and clearing the forced target gives continuous firing its chain back (`forced-target` run 3 and steps 4 to 6).
2. **With every toggle off, target choice obeys vanilla's rules.** The kernel's own finder must not shoot what vanilla would refuse: the player's prisoners, downed pawns, a target under thick roof for an overhead gun. (Task 9: case `finder-rules`.)
3. **An aborted or redirected shot costs no round, and a held burst ends when the magazine does.** Preserve ammo's abort takes nothing from the magazine; spray discipline's trigger hold stops at an empty magazine and the turret asks for a reload. (Task 10: `abort-costs-no-round`; Task 11: `hold-until-empty`.)
4. **Save and load at any point**: fire mode, aim mode, the three toggles and spray discipline's ignore list survive; a turret saved in the middle of a held burst or an aiming delay fires again after loading and is not stuck. (Task 11: `spray-save-load`; Task 12: `modes-save-load`; Task 13: `aim-save-load`.)
5. **Nothing here reaches CE mode, another faction's turret, or a reloaded def set wrongly.** Non-player turrets show no mode commands and keep their defaults; after an in-process play-data reload the warm-up numbers are still the gun's; CE-mode and refused-load patch and def counts are unchanged. (Task 12: `non-player`; Task 13: matrix case `standalone-reload`; Task 14: matrix pins.)

---

## File structure

```
Source/AbsolutelyMoreCannons/Standalone/
  Things/Building_TurretGunCE.cs     TryFindNewTarget override, SetCurrentTarget, ResetCurrentTarget, mode gizmos
  Targeting/TurretTargeting.cs       the kernel's target finder and validator (vanilla's rules, fire arc, ignore list)
  Verbs/Verb_LaunchProjectileCE.cs   before-shot / after-shot calls, launch origin, aiming stage
  Verbs/ShotHooks.cs                 fixed order of the feature steps around a shot
  Features/FeatureGate.cs            "is this turret suppressing" and other shared gates
  Features/PrioritizeClosestGlue.cs  gate + calls into Shared/CompTurretPrioritizeClosest
  Features/PreserveAmmoGlue.cs       downed-target decision, retarget near the firing line
  Features/SprayDisciplineGlue.cs    burst-control policy for continuous firing
  Comps/CompFireModes.cs             available modes, reset rule, cycling
  Modes/FireModeRules.cs, AimDelay.cs  pure rules (no game types): available modes, aiming delay
  UI/ModeGizmos.cs                   fire-mode and aim-mode commands
  Setup/WarmupSetup.cs               building warm-up and cooldown taken from the gun, at every play-data load
Source/AMC.Kernel.Tests/             + pure tests: available modes, aiming delay by distance
DevTools/dualmode/feature_scenario.mjs   cases for features that needed no kernel work (Tasks 3-8)
DevTools/dualmode/targeting_scenario.mjs cases for Tasks 9-11
DevTools/dualmode/modes_scenario.mjs     cases for Tasks 12-13
DevTools/dualmode/phase4.matrix.json, run_phase4.sh
```

---

### Task 0: Branches and starting point

- [ ] **Step 1:** In `$AMC` on `feature/dual-mode-phase4`: the plan and the three research files are already committed (`docs: phase 4 plan and research`); confirm the tree is clean.
- [ ] **Step 2:** In `$RTH`: `git checkout -b feature/dual-mode-shared-features` from a clean `main`. In `$AMC`: write `DevTools/dualmode/baseline/ce_payload.sha256` (`shasum -a 256 Payload/CE/AbsolutelyMoreCannons.dll`, path relative to the repo root) and commit it: `test: pin the CE payload's hash for phase 4`.
- [ ] **Step 3:** `bash $AMC/DevTools/dualmode/run_phase3.sh` in the background (about 25 minutes). Expected: `PHASE 3 GREEN`. If it fails before any change for a reason other than the known flaky checks, stop and report.

---

### Task 1 (harness): reading tools

**Files:** Modify `$RTH/Source/RimTestHarness/Commands.cs`, `DefCommands.cs` (reuse its dumper), `README.md`; new `ObjectCommands.cs`; test `$RTH/runner/tests/object_commands.mjs`; rebuild and commit `Assemblies/RimTestHarness.dll`.

**Interfaces — Produces** (R-TEST section 3, N1–N4; exact shapes below are binding):
- `query_things {deep:true}`: collections in `compState` print as `{count, items:[first 32]}`, each item through the same formatter (plain objects one level, public fields); a turret also gets `gunCompState` (the comps of its gun: fire modes, ammo).
- `read_object {root, path?, depth?}`: `root` is `thing:<id>`, `comp:<id>:<CompTypeName>`, `mapComponent:<TypeName>`, or `static:<Full.TypeName>`; `path` is dotted member names of any visibility with `[i]` to index; value through the `def_dump` dumper (depth default 2, 300-item cap, cycle markers). `ok:false` naming the first segment that does not resolve.
- `set_member {root, path, value}`: same roots and path; converts bool, number, string, enum name, def name, `thing:<id>`; returns the old and new value.
- `things_near {x, z, radius, def?, category?, class?}`: from the map's thing grid, so motes, filth and projectiles are included; each row `id, def, class, category, cell` and exact position for motes.
- All existing response fields and behaviour stay as they are; every command works with either backend.

- [ ] **Step 1: Write the failing test** `tests/object_commands.mjs` (Standalone order: Core, Harmony, AMC, Harness with `-AmcStandalone`; quicktest; `playing`): spawn `Turret_U20mmFlak38_Base`, load it with `turret_ammo`;
  - `query_things {id, deep:true}`: the barrel comp's `barrelRecoilTicksRemaining` is `{count:n, items:[…numbers]}` with `count` ≥ 1; `gunCompState` has a fire-modes entry with `currentFireMode`.
  - `read_object {root:"comp:<id>:CompTurretPrioritizeClosest", path:"prioritizeClosestEnabled"}` → a bool; `{root:"thing:<id>", path:"AttackVerb.burstShotsLeft"}` → a number; a bad path → `ok:false` naming the segment.
  - `set_member` on that bool flips it; `read_object` shows the new value.
  - `read_object {root:"mapComponent:MapComponent_TurretSmokeManager"}` → an object (not an error).
  - spawn a `Filth_Ash` at a cell; `things_near {x,z,radius:1, def:"Filth_Ash"}` returns exactly that thing.
- [ ] **Step 2:** Run it. Expected: FAIL (`read_object` unknown).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rebuild; the test passes in Standalone and in CE order (Core, Harmony, CE, AMC, Harness); the harness's existing tests (`runner/tests/*.mjs`) still pass.
- [ ] **Step 5:** README rows. Commit: `feat: read_object, set_member, things_near; deep query expands collections`.

---

### Task 2 (harness): acting tools

**Files:** Modify `$RTH/Source/RimTestHarness/Commands.cs` (or a new `ActionCommands.cs`), `Telemetry/ProbeHooks.cs`, `VanillaProbe.cs`, `CeProbe.cs`, `README.md`; test `$RTH/runner/tests/action_commands.mjs`; rebuild and commit the DLL.

**Interfaces — Produces:**
- `damage_thing {id, def, amount, armorPenetration?, instigatorId?, angle?}`: `TakeDamage` with a `DamageInfo` of any `DamageDef`; returns `hpBefore`, `hpAfter`, `absorbed`, `destroyed`, and for a pawn `downed`, `dead`.
- `ignite_thing {id, size?}`: attaches or starts fire through the game's own utility; returns whether a fire exists on or under the thing afterwards.
- `pawn_hold {id, ticks}`: the pawn stays on its cell and starts no attack for that many ticks, and stays a valid hostile target (standing, not downed, still hostile and a threat). `pawn_hold {id, ticks:0}` releases it.
- `pawn_down {id}`: downs the pawn without killing it (the game's own "down" debug path); returns `downed`.
- `launch_projectile {def, x, z, tx, tz, launcherId?}`: spawns a projectile of that def at the first cell and launches it at the second, for projectile classes built on vanilla `Projectile` (every kernel projectile); `ok:false` with a clear message for a class that is not (CE's own).
- Telemetry `launch` events carry the intended target's thing id (0 when the target is a cell) in both probes, in a field the README names. A new event type `fleck` (fleck def name, position) is recorded while a run is open, in both probes, capped at 5000 per run. Existing fields unchanged.

- [ ] **Step 1: Write the failing test** `tests/action_commands.mjs` (Standalone order, quicktest): spawn a hostile pawn; `pawn_hold {ticks:2000}`; tick 600 → its cell is unchanged and `query_things` shows it not downed and hostile; `pawn_down` → `downed:true`. Spawn `Turret_U20mmFlak38_Base`; `damage_thing {def:"Bomb", amount:50}` → `hpAfter === hpBefore - (damage after the building's factors)` and `< hpBefore`; `ignite_thing` → fire present. Spawn a second held hostile 12 cells from a loaded turret, `telemetry_start`, tick until a `launch` event: its target field equals the pawn's id. `launch_projectile {def:"Bullet_20x138mm_AP", …}` at a cell 10 away → an `impact` event near that cell. Fire one burst from the turret with telemetry open → at least one `fleck` event (the game's own shot flecks).
- [ ] **Step 2:** Run it. Expected: FAIL (`pawn_hold` unknown).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rebuild; passes in Standalone and CE order; existing harness tests pass; the CE regression comparison (`ce_regression.matrix.json` against the baseline) passes.
- [ ] **Step 5:** README rows. Commit: `feat: damage, ignite, hold, down and launch commands; launch events name their target; fleck events`.

---

### Task 3 (AMC): scenarios for features on the turret that should already work

**Files:** Create `DevTools/dualmode/feature_scenario.mjs`, `DevTools/dualmode/phase4.matrix.json` (a copy of `phase3.matrix.json`; from now the authoritative matrix). Modify `DevTools/dualmode/standalone_fire.mjs` (export the turret placement: `placeTurret`, `setup`). Read R-FEAT sections 1–5 and 9, R-TEST section 2.

**Interfaces — Produces:** `feature_scenario.mjs --case=<name> --mode=<ce|standalone> [--out=<dir>]`, one fresh quicktest game per case, exit 0 on pass, one JSON line per case (`case, mode, pass, facts{…}, errors`), exports `runCase`, `CASES` (each with `modes`). Later tasks add cases to this file.

Cases (each asserts the same facts in both modes unless marked):
- `barrel`: `Turret_U20mmFlak38_Base` fires one burst at a held hostile: during the burst the barrel comp's firing counter is above 0 and some entry of `barrelRecoilTicksRemaining` is above 0; 120 ticks after `burst_complete` all are 0. `Turret_20mmM61Vulcan_Base`: `currentRPM` rises during a burst and returns to 0 after it.
- `smoke`: after a burst, `things_near` the muzzle finds at least one `Mote_AMC_MuzzleSmoke`, and the smoker comp's `currentBurstHeat` rose above its starting value.
- `enclosed`: a manned closed turret (`CompProperties_EnclosedTurret` without `seatOffset`): the gunner's draw position equals the turret's true centre; `damage_thing` on the gunner with `Bullet` 20 leaves him with less damage than the same call on an unprotected pawn of the same kind (equal to the def's reduction when it is 100%: no damage); `ignite_thing` on the gunner → no fire attached; the "Dismount Turret" command is present.
- `view-transfer`: a manned turret with `CompTurretViewTransfer` whose gunner cell is walled off from a held hostile that the turret centre can see acquires it and launches; a manned turret without the comp in the same layout does not within 600 ticks.
- `fcs-gate`: a turret with `CompTurretFCS` and no FCS item: no target and no launch in 600 ticks; after `turret_fcs` it launches.
- `cook-off`: a turret with `CompTurretAmmoCookOff`, full magazine, a held pawn adjacent; `set_member` its cook-off chance to 1 (or the comp's own trigger through `read_object`'s method call if the chance is not a settable member); bring it under the hit-point threshold with `damage_thing {def:"Bomb"}`: the magazine is 0, the adjacent pawn took damage, and the turret is destroyed when its def says so.

- [ ] **Step 1:** Write the script and cases. Run every case in CE mode on the unmodified tree; fix assertions that misdescribe CE mode (Global Constraints, "CE mode is the reference"); commit the script with the CE results in the report.
- [ ] **Step 2:** Run every case in Standalone mode. Expected by reading (R-FEAT): all pass. (The FCS range bonus, which reaches kernel verbs and never reached CE's, is removed in Task 6.)
- [ ] **Step 3:** For each Standalone failure: find the cause (R-FEAT names the hook and the kernel member), fix it under `Standalone/`, or with a `Backend.IsCE` branch in `Shared/` when the fault is in shared code.
- [ ] **Step 4:** All cases pass in both modes; the build and the CE payload check pass; turret smoke for five turrets in Standalone (`turret_smoke.mjs` with a filter) still passes.
- [ ] **Step 5:** Commit: `test: barrel, smoke, enclosed turret, view transfer, FCS and cook-off scenarios in both modes` (+ `fix:` commits for what Step 3 changed).

---

### Task 4 (AMC): scenarios for effects, the overlay, the fabricator, settings and the two compat mods

**Files:** Modify `DevTools/dualmode/feature_scenario.mjs`, `DevTools/dualmode/phase4.matrix.json`, `Shared/AMCSettings.cs` (settings window only). Read R-FEAT sections 10, 13–18, R-TEST sections 2 and 6.

Cases:
- `decals`: fire a shell whose projectile makes an impact decal (R-FEAT section 10 names the defs) at open ground: `read_object mapComponent:MapComponent_ImpactDecalManager activeDecals` grows by one per impact, at the impact cell.
- `nuclear`: detonate the 406 mm nuclear shell at a cell 60 cells from the map centre: `Filth_Ash` and `Fire` counts around the cell are above 0, the detonation manager's `activeEvents` goes from 1 to 0 within the tick budget, 0 errors. (Counts differ between modes; assert presence and completion, not equality.)
- `overlay`: for a turret with an FCS comp and no FCS item, the drawer's decision method (`ShouldShowNoFcs`) is true and becomes false after `turret_fcs`; `ShouldShowNoAmmo` is true with an empty magazine and false when loaded. Called through `read_object`'s static call.
- `fabricator-bubbles`: a powered Ammo Fabricator gets at least one entry in `MapComponent_FabricatorBubbles`'s list within its thought interval (shorten the wait with `set_member` on the comp's next-thought tick); an unpowered one gets none.
- `settings`: `set_member` on three settings (one reduction percent, one logging flag, the fabricator bubbles switch), save the settings through the mod's own write call, relaunch: the three values are as set; then restore the defaults. Uses `runWithChange` from `swap_check_lib.mjs` so the settings file is always restored.
- Matrix cases in `phase4.matrix.json`: `muzzleflash-standalone` and `muzzleflash-ce` (Muzzle Flash, Workshop `2917732219`, loaded before AMC): no new errors, AMC's two Muzzle Flash patches present, a gun def carries the Muzzle Flash props; and a quick fire of one turret with `logMuzzleFlashMod` on shows a "[SPAWNED]" line per shot. `sos2-patch-standalone`: with SOS2 (`1909914131`) and its dependency in the list, `AMCTurretBase`'s `placeWorkers` contains `SaveOurShip2.PlaceWorker_OnShipHull` and no AMC error is new (SOS2's own 1.7 errors are baseline for this case). Skip a compat case with a printed notice when the mod folder is absent.
- Settings window: in the Standalone build the options that only act with CE (R-FEAT section 16 lists them; the targeting HUD's and the ballistics overlay's checkboxes among them: the owner opted both out of the no-CE mode on 2026-12-05) are not drawn: wrap their rows in `if (Backend.IsCE)`.

- [ ] **Step 1:** Write the cases; run in CE mode on the unmodified tree; correct assertions to CE's behaviour; commit.
- [ ] **Step 2:** Run in Standalone mode; fix failures as in Task 3 Step 3.
- [ ] **Step 3:** Hide the CE-only settings rows; check by `read_object`/log that the settings window's drawing method runs without error in a headless call if one is reachable, else note it for the owner's windowed check.
- [ ] **Step 4:** All cases pass in both modes; the build and the CE payload check pass.
- [ ] **Step 5:** Commit: `test: decals, nuclear, overlay, fabricator, settings and compat cases in both modes; CE-only options hidden without CE`.

---

### Task 5 (AMC): mode swap carries everything

**Files:** Modify `Shared/CompTurretModeSwap.cs` (lookups around lines 197, 373, 485, 503 and the magazine restore around 330), `Standalone/Things/Building_TurretGunCE.cs` if the first-spawn mark must be carried; `DevTools/dualmode/feature_scenario.mjs`. Read R-FEAT section 20, `docs/TODO.md` 14 and 41.

Cases:
- `swap-carry` (both modes): a manned turret with a part-full magazine of a non-default ammo, an FCS item and a forced target is swapped: the new thing has the alternate def at the same cell; magazine count, current ammo, FCS item, forced target and gunner are carried; a `mode_swap` event exists.
- `swap-rotation` (both modes): the top's rotation 3 ticks after the swap equals the rotation before it (±1°). Standalone only: it is equal on the tick of the swap too.
- `swap-cooldown` (Standalone asserts; CE records): swap during the burst cooldown: the new turret's remaining cooldown equals the old one's (±1 tick).
- `swap-empty-away` (Standalone asserts; CE records): an empty turret on a map that is not the player's home map is swapped: the new turret's magazine is 0.

- [ ] **Step 1:** Write the cases; run in CE mode; record CE's results for the two "records" cases in the report (CE is expected to carry the cooldown and to give a free magazine: R-FEAT section 20).
- [ ] **Step 2:** Run in Standalone. Expected: `swap-cooldown` and `swap-empty-away` FAIL, `swap-rotation` fails its Standalone-only part.
- [ ] **Step 3:** Fix, each inside a `Backend.IsCE` constant so the CE build is unchanged: the rotation restore accepts the kernel's property; the cooldown lookup uses instance public and non-public flags in the Standalone build; an empty magazine is restored as empty in the Standalone build (or the new turret is marked as already spawned before it spawns).
- [ ] **Step 4:** All four pass in Standalone, the two both-mode cases pass in CE; the CE payload check passes. Close TODO 14 (Standalone part) and 41 in `docs/TODO.md` with the commit id, noting that CE mode still gives the free magazine as CE itself does.
- [ ] **Step 5:** Commit: `fix: mode swap keeps rotation, cooldown and an empty magazine without CE`.

---

### Task 6 (AMC): the FCS gives a burst-cooldown bonus in place of the range bonus (both modes)

Owner's decision, 2026-12-05: the range bonus is removed in both modes (with CE it never worked: R-FEAT section B) and replaced by a bonus that works the same way in both. Chosen replacement: a shorter pause between bursts.

**Files:** Modify `Common/Defs/ThingDefs_Items/Items_FCS.xml` (the three `rangeMultiplier` lines), `Shared/FCSPropertiesDefExtension.cs`, `Shared/HarmonyPatches_AccuracyControl.cs` (remove `Postfix_CanHitTargetFrom` and its registration around 157–168), `Shared/CompTurretFCS.cs` (the inspect line around 196), `Shared/HarmonyPatches.cs` (`Postfix_BurstComplete`), `Standalone/Things/Building_TurretGunCE.cs` (only if the cooldown must be exposed), `DevTools/dualmode/feature_scenario.mjs`, `phase4.matrix.json`, `DevTools/dualmode/baseline/ce_payload.sha256`, `baseline/ce_regression.report.json`. Create `DevTools/dualmode/ce_payload_diff.sh`.

**Interfaces — Produces:**
- `FCSPropertiesDefExtension.cooldownMultiplier` (float, default 1.0; 1.0 = normal, 0.75 = 25% shorter pause between bursts). `rangeMultiplier` no longer exists. XML: `AMC_FCS_Basic` 1.00, `AMC_FCS_Advanced` 0.90, `AMC_FCS_Spacer` 0.75 (the old +0%, +10%, +25% mirrored; the owner tunes them in XML).
- Behaviour, identical in both modes: when a turret whose FCS stats are active (the same condition the other FCS multipliers use) completes a burst, its remaining burst cooldown is multiplied by `cooldownMultiplier` (rounded, at least 1 tick). Applied in the shared `Postfix_BurstComplete`, which already lands on the backend turret's `BurstComplete` in both modes; shared code reaches the cooldown through one member name that both backends have (CE's public field; the kernel exposes the same name over vanilla's protected field, as it does for `burstWarmupTicksLeft`).
- The FCS inspect text shows "Burst cooldown: -N%" where it showed the range line.
- `ce_payload_diff.sh <oldDll> <newDll>`: decompiles both with `ilspycmd` into project folders and prints the types whose decompiled text differs; exit 0 always, the caller compares the list.

Cases (`feature_scenario.mjs`, both modes, an unmanned turret that needs an FCS, a held hostile):
- `fcs-cooldown`: median ticks from `burst_complete` to the next `burst_begin` over 5 bursts with the Spacer FCS, divided by the same with the Basic FCS, is 0.75 ± 0.08.
- `fcs-no-range`: with the Spacer FCS and a held hostile at 1.15 × the gun's range, forced as target: no `launch` in 600 ticks.
- `fcs-text`: the turret's inspect string has the cooldown line and no line containing "Range".

- [ ] **Step 1:** Write the cases; run in both modes on the unmodified tree. Expected: `fcs-cooldown` and `fcs-text` FAIL in both; `fcs-no-range` passes with CE and fails without (the bonus reaches kernel verbs).
- [ ] **Step 2:** Implement.
- [ ] **Step 3: Bounded CE diff.** `ce_payload_diff.sh` on `c4117db`'s CE DLL (`git show c4117db:Payload/CE/AbsolutelyMoreCannons.dll`) and the new one: the changed types are within `FCSPropertiesDefExtension`, `HarmonyPatches_AccuracyControl`, `CompTurretFCS`, `HarmonyPatches` (and compiler-generated types nested in them); read the diff of each and confirm it is only this change. Put the list in the commit message. Update `ce_payload.sha256`.
- [ ] **Step 4:** Re-record `baseline/ce_regression.report.json`; its diff against the old one is exactly: the AMC postfix on `Verb.CanHitTargetFrom(IntVec3, LocalTargetInfo)` gone (Harmony count 121 → 120) and the FCS items' extension fields. Update the pinned counts in `phase4.matrix.json` (CE and Standalone) with the reason.
- [ ] **Step 5:** All three cases pass in both modes; `def_parity.mjs` passes; CE turret smoke for the turrets that need an FCS, and the CE scenario comparison, pass under the known-flaky rules.
- [ ] **Step 6:** Commit: `feat: FCS shortens the pause between bursts instead of extending range (both modes)`.

---

### Task 7 (AMC): scattered sparks appear (both modes)

Owner's decision, 2026-12-05: fix them in both modes. By reading they never appear in either (R-FEAT section 12: both patches are postfixes that run after the projectile is destroyed, so the comp finds no map).

**Files:** Modify `Shared/CompScatteredSparks.cs` (the two `Impact` patches), `DevTools/dualmode/feature_scenario.mjs`, `phase4.matrix.json`, `baseline/ce_payload.sha256`, `baseline/ce_regression.report.json`.

**Interfaces — Produces:** the sparks comp's impact step runs while the projectile still has its map and position (a prefix, or a prefix that captures both for the postfix), for the backend's `ProjectileCE.Impact` and for vanilla `Projectile.Impact` alike. Nothing else about the comp changes.

Case `sparks` (both modes): the `fleck` events at an `Airburst_Fragment`'s impact include at least one of the comp's `fleckDef`, within 2 cells of the impact. In CE mode the fragment comes from a real airburst shell (`Common/Defs/Ammo/76mmOtomelaraC.xml` has shells that spawn `Airburst_Fragment`), fired by its turret at open ground. In Standalone mode, where airburst is phase 5, the fragment is launched directly with `launch_projectile {def:"Airburst_Fragment"}` at open ground 10 cells away.

- [ ] **Step 1:** Write the case; run in both modes on the unmodified tree. Expected: FAIL in both. If it passes in CE mode, sparks were alive there: report that, leave the CE patch alone and fix only what is broken.
- [ ] **Step 2:** Implement.
- [ ] **Step 3: Bounded CE diff** as in Task 6 Step 3, against Task 6's CE DLL: the changed types are within `CompScatteredSparks` and its patch classes. Update `ce_payload.sha256`. Re-record `ce_regression.report.json`: its diff is exactly the two sparks patch rows (their kind), counts unchanged unless the commit says why.
- [ ] **Step 4:** The case passes in both modes; the CE airburst turret passes its smoke; the CE scenario comparison passes under the known-flaky rules; 0 new errors in either mode.
- [ ] **Step 5:** Commit: `fix: scattered sparks appear on fragment impacts (both modes)`.

---

### Task 8 (AMC): projectiles leave from the muzzle

**Files:** Modify `Standalone/Verbs/Verb_LaunchProjectileCE.cs`; `DevTools/dualmode/feature_scenario.mjs`; `phase4.matrix.json` (pinned Harmony count). Read R-FEAT section 1 ("Smallest fix") and `Shared/HarmonyPatches.cs` 1876–1960 and 2045–2060.

**Interfaces — Produces:** kernel `Verb_LaunchProjectileCE.IncrementBarrelCount()` returning `UnityEngine.Vector2` (zero by itself), called once per shot by `TryCastShot`; its result, after the shared postfix `Postfix_Verb_LaunchProjectileCE_IncrementBarrelCount` has filled it, is added to the launch origin. The shared postfix on the 8-argument `ProjectileCE.Launch` (sub-tick spacing of extra shots above 3600 RPM) must take effect for turret shots: launch through that overload, or apply the pending offset after vanilla's `Launch`.

Cases (both modes; positions from the `launch` event or the projectile's first sample):
- `muzzle-origin`: for `Turret_U20mmFlak38_Base` and one multi-barrel turret, the launch origin differs from the turret's centre by the def's `projectileSpawnOffset` along the barrel (±0.1 cell), and on the multi-barrel turret consecutive shots alternate sides by `barrelSpacing`.
- `high-rpm-spacing`: `Turret_30mmGAU8Avenger_Base` at its highest RPM: shots that leave in the same tick have distinct origins along the line of fire.

- [ ] **Step 1:** Write the cases; run in CE mode (reference); run in Standalone: expected FAIL (origin = centre).
- [ ] **Step 2:** Implement. The shared postfix now lands on the kernel method: update the pinned Standalone Harmony count in `phase4.matrix.json` (+1) in this commit.
- [ ] **Step 3:** Both cases pass in both modes; `standalone_fire.mjs --case=fire` passes for five turrets; the CE payload check passes.
- [ ] **Step 4:** Commit: `feat: shells leave from the barrel tip without CE`.

---

### Task 9 (AMC): the kernel chooses its own target; prioritize closest

**Files:** Create `Standalone/Targeting/TurretTargeting.cs`, `Standalone/Verbs/ShotHooks.cs`, `Standalone/Features/FeatureGate.cs`, `Standalone/Features/PrioritizeClosestGlue.cs`, `DevTools/dualmode/targeting_scenario.mjs`. Modify `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Verbs/Verb_LaunchProjectileCE.cs`, `Shared/HarmonyPatches.cs` (the postfix around 524–553 only), `phase4.matrix.json`. Read R-PORT 1.1, 2.1, 2.4, 4.2 and R-FEAT sections 6, B, C.

**Interfaces — Produces** (Tasks 10–13 use these):
- `Building_TurretGunCE`: `public override LocalTargetInfo TryFindNewTarget()`; `public void SetCurrentTarget(LocalTargetInfo target)`; `public void ResetCurrentTarget()` (clears the target and the warm-up); `public bool HasForcedTarget`.
- `TurretTargeting.Find(Building_TurretGunCE turret, System.Predicate<Thing> extra = null) : LocalTargetInfo` — the game's own `AttackTargetFinder.BestShootTargetFromCurrentPosition` with the flags vanilla's turret uses and a validator written in AMC's code that applies vanilla's four rules (R-PORT 1.1 item 5), `CompFireArc.WithinFireArc`, and `extra`. `TurretTargeting.IsValid(turret, thing) : bool` is that validator.
- `Verb_LaunchProjectileCE`: `internal LocalTargetInfo ShotTarget { get; set; }` (the verb's `currentTarget`), `internal int BurstShotsLeft { get; set; }`, `internal Building_TurretGunCE Turret`.
- `ShotHooks.BeforeShot(Verb_LaunchProjectileCE verb) : bool` (false aborts the shot before any round is taken) and `ShotHooks.AfterShot(Verb_LaunchProjectileCE verb)`, called from `TryCastShot`. The order inside them is fixed in code and documented in the file: before = spray discipline, then preserve ammo; after = prioritize closest's notice, then spray discipline. In this task only the prioritize notice exists.
- `FeatureGate.Suppressing(Building_TurretGunCE) : bool` — true when the gun's aim mode is Suppress Fire; all three features step aside then.

Behaviour: `TryFindNewTarget` returns, in this order: the comp's choice when prioritize closest's gate passes (R-PORT 1.1: comp effectively active, no forced target, not bursting, not suppressing) — `CompTurretPrioritizeClosest.TryEvaluateSmartTarget` with the turret's current target as input; otherwise `TurretTargeting.Find`. The overhead-gun rule of vanilla's finder for hostile turrets (a random colonist building half the time) is kept by calling the base method for non-player turrets. In the Standalone build the two acting parts of the shared postfix `Postfix_TurretGun_TryFindNewTarget` (the spray-list filter and the CIWS ground fallback) are compiled out with `if (Backend.IsCE)`: they never ran for CE's turrets, and the kernel's finder owns both jobs (CIWS is phase 7).

Cases (`targeting_scenario.mjs`, same CLI and output shape as `feature_scenario.mjs`; hostiles are held with `pawn_hold`; the first acquired target is read from the first `target_change`/`burst_begin` before any impact):
- `closest-first` (both modes): hostile A 25 cells straight ahead of the barrel, B 10 cells away 30° off it; 10 fresh trials: the first target is B in all 10.
- `commitment` (both modes): engage A alone; after the first shot spawn B inside the focus cone, 4 cells nearer: no `launch` at B within the commitment time from the def (`commitmentTicks`), and none while a burst at A is running; with B at least `minSwitchAdvantageTiles` cheaper the turret switches between bursts after the commitment.
- `toggle-off` (both modes): with the command toggled off, 20 trials of `closest-first`'s layout: record how often A is first; pass when the Standalone count is within ±6 of the CE count and the feature is not deciding (the comp's `committedTargetThingID` stays unset).
- `forced-target` (both modes; Review Focus 1): force A; every `launch` for 600 ticks targets A. *As built and corrected by the final review (2026-12-06):* that holds with prioritize closest on and with continuous firing on while B stands outside its 10-degree cone (runs 1 and 2). Two more steps recorded what continuous firing did with a forced target, the same in both modes: with a hostile inside its cone the held burst alternated between it and the forced target, 10 shots each (run 3); a new force-attack order during that hold changed the forced target but not the burst (step 4; TODO 82). *Since the owner's decision of 2026-12-06 (the forced target wins, both modes):* run 3 asserts every shot of the held burst at A and none at the cone's other hostile; step 4 that the hold ends at the next shot and B is shot within the def's pause, warm-up and aim; step 5 that forcing A again ends the hold at B the same way and that clearing the forced target gives the chain back from the next shot; step 6 that a downed forced A is still shot at, none at another hostile in its cone; run 2 that the hold with the forced target alone in its cone is unchanged (one burst that never ends while it stands).
- `finder-rules` (Standalone; Review Focus 2): with the toggle off, a turret with only these in range never acquires: a downed hostile; a prisoner of the player; and, for an overhead gun, a hostile under thick roof.
- `gizmo-state` (both modes): the prioritize closest command exists, toggles the comp's flag, and is shown locked while spray discipline is on (on the Vulcan).

- [ ] **Step 1:** Write the script and cases; run in CE mode (reference; correct assertions to CE's behaviour); commit.
- [ ] **Step 2:** Run in Standalone: expected FAIL for `closest-first` and `commitment`.
- [ ] **Step 3:** Implement. Update the pinned Standalone Harmony count (the shared `TryFindNewTarget` postfix now also lands on the override) with the reason.
- [ ] **Step 4:** All cases pass in both modes; the full Standalone turret smoke (56 turrets) passes under the retry rule; the CE payload check passes.
- [ ] **Step 5:** Commit: `feat: kernel target choice and prioritize closest without CE`.

---

### Task 10 (AMC): preserve ammo

**Files:** Create `Standalone/Features/PreserveAmmoGlue.cs`. Modify `Standalone/Verbs/ShotHooks.cs`, `DevTools/dualmode/targeting_scenario.mjs`. Read R-PORT 1.2, `BackendCE/HarmonyPatches_PreserveAmmo.cs`.

**Interfaces — Consumes:** Task 9's `ShotHooks`, `ShotTarget`, `SetCurrentTarget`, `TurretTargeting.IsValid`, `FeatureGate.Suppressing`. **Produces:** `PreserveAmmoGlue.BeforeShot(verb) : bool`; `PreserveAmmoGlue.TryRetargetNearLine(verb, out Thing next) : bool` — a standing hostile of the downed target's faction within 3 cells of the segment from the turret to the downed target, valid by `TurretTargeting.IsValid`, with a shot line; nearest to the old target first.

Behaviour (R-PORT 1.2): before each shot, when preserve ammo is on, not suppressing, and the shot's target is a downed pawn: retarget near the line and continue the burst at the new pawn (verb target and turret target both updated), else abort the shot (no round taken; the burst ends and the cooldown starts).

Cases (a turret with preserve ammo in its def and a burst of at least 8, e.g. the Marder):
- `preserve-abort` (both modes): one held hostile; `pawn_down` it after the first `launch`: at most one more `launch` follows; the burst ends early (`burst_complete` with fewer launches than the burst size).
- `abort-costs-no-round` (both modes; Review Focus 3): in `preserve-abort`, magazine after = magazine before − launches × rounds per shot.
- `preserve-off` (both modes): with the command toggled off, the burst runs to its full count at the downed pawn.
- `preserve-retarget` (both modes): a second held hostile of the same faction 2 cells beside the firing line: after the first is downed the burst continues, and the later launches target the second pawn.
- `preserve-suppress` (Standalone): with aim mode set to Suppress Fire (harness `turret_fire_mode`), the burst runs to its full count.

- [ ] **Step 1:** Add the cases; run in CE mode (reference); run in Standalone: expected FAIL for abort and retarget.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** All cases pass in both modes; `closest-first` and `forced-target` still pass; the CE payload check passes.
- [ ] **Step 4:** Commit: `feat: preserve ammo without CE`.

---

### Task 11 (AMC): spray discipline ("Continuous Firing")

**Files:** Create `Standalone/Features/SprayDisciplineGlue.cs`. Modify `Standalone/Verbs/ShotHooks.cs`, `Standalone/Things/Building_TurretGunCE.cs` (the finder's `extra` filter), `DevTools/dualmode/targeting_scenario.mjs`. Read R-PORT 1.3 (the policy, branch by branch), `BackendCE/HarmonyPatches_SprayDiscipline.cs`, R-FEAT section 8.

**Interfaces — Consumes:** Task 9's members. **Produces:** `SprayDisciplineGlue.BeforeShot(verb) : bool`, `SprayDisciplineGlue.AfterShot(verb)`, `SprayDisciplineGlue.Ignored(turret, thing) : bool` (the comp's ignore list), passed to `TurretTargeting.Find` as `extra` so the finder returns the next best target instead of none.

Behaviour (R-PORT 1.3; the numbers come from the comp's props and extension, never literals): before a shot, a target that is dead, gone, downed, ignored or out of sight is replaced by the next cone target, or the burst ends when the cone is empty, and for the ignored case the turret is pointed at the best target outside the cone or reset. After a shot: count it, run the ineffective-target check, chain to the next cone target on the per-target quota or a kill, then hold the trigger: raise `BurstShotsLeft` back to the hold size (the value `BackendCE` uses) when it is 2 or less and the cone has targets, and set it to 0 when the cone is empty. Off while suppressing. While on, prioritize closest is off and preserve ammo's command is locked (already in the shared comps).

Cases (`Turret_20mmM61Vulcan_Base`, magazine filled to 1500 by `turret_ammo`):
- `spray-hold` (both modes): five held hostiles 30 cells away within ±4° of one bearing: one burst has more launches than the selected burst count; `BurstShotsLeft` (sampled each tick) is never 0 while a pawn in the cone stands; the cooldown starts within two shot intervals of the last pawn falling.
- `spray-chain` (both modes): the launch target changes after the per-target quota (`ShotsPerTarget`) or on a kill, never in the middle of a quota while the target stands.
- `spray-outside-cone` (both modes): a held hostile 40° off is not targeted during the hold and is engaged after the release.
- `spray-ineffective` (both modes): a target that loses no health (`set_member` its health scale high enough, or an invulnerable held pawn through the game's own debug flag) goes onto the ignore list after the window from the props, fire moves to another pawn, and `TryFindNewTarget` returns that other pawn while the first is ignored.
- `hold-until-empty` (both modes; Review Focus 3): magazine 60, no ammo on the map: the hold ends when the magazine is 0, `burst_complete` follows, and the turret is asking for a reload (`isReloading` or the reload order, as phase 3's cases read it).
- `spray-save-load` (Standalone; Review Focus 4): save during a hold with one ignored target, load: the toggle and the ignore list are as saved, and the turret fires again within 300 ticks.
- `spray-off` (both modes): toggled off, bursts have the selected burst count.

- [ ] **Step 1:** Add the cases; run in CE mode (reference); run in Standalone: expected FAIL for hold, chain and ineffective.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** All cases pass in both modes; Tasks 9 and 10's cases still pass; the Vulcan and GAU-8 pass the turret smoke; the CE payload check passes.
- [ ] **Step 4:** Commit: `feat: continuous firing (spray discipline) without CE`.

---

### Task 12 (AMC): fire modes and aim modes

**Files:** Modify `Standalone/Comps/CompFireModes.cs`, `Standalone/Things/Building_TurretGunCE.cs`; create `Standalone/UI/ModeGizmos.cs`, `Standalone/Modes/FireModeRules.cs` (pure, no game types), `DevTools/dualmode/modes_scenario.mjs`; add tests to `Source/AMC.Kernel.Tests`; six placeholder icons; `Common/Languages/English/Keyed/AMC_Keys.xml`. Read R-PORT Part 3 (3.1 behaviour, 3.2 the table of AMC's 23 guns, 3.3 the gap).

**Interfaces — Produces:**
- `FireModeRules.AvailableFireModes(int verbBurst, int aimedBurst, bool noSingleShot) : FireMode[]` and `AvailableAimModes(bool noSnapshot) : AimMode[]`, in the order Auto, Burst, Single and Aimed, Snapshot, Suppress (rules: R-PORT 3.1 "Which modes exist").
- `CompFireModes`: `AvailableFireModes`, `AvailableAimModes`, `ToggleFireMode()`, `ToggleAimMode()` (cycle to the next available), and a reset on a new comp or when a loaded mode is not available: the first available fire mode and the props' `aiAimMode`. Setting a mode the gun does not offer is refused.
- `Building_TurretGunCE.GetGizmos`: a fire-mode command when more than one fire mode is available and an aim-mode command when more than one aim mode is available, only for a player-controlled turret (the player's, or manned by a colonist). Icons: `UI/Buttons/AMC_FireMode_Auto`, `AMC_FireMode_Burst`, `AMC_FireMode_Single`, `AMC_AimMode_Aimed`, `AMC_AimMode_Snapshot`, `AMC_AimMode_Suppress` (placeholders, listed in `placeholders.txt`). Labels and descriptions under `AMC_Standalone_FireMode_*` / `AMC_Standalone_AimMode_*`.
- Not built: CE's body-part "Targeted area" command (not in the spec; recorded in the Outcome).

Unit tests (`AMC.Kernel.Tests`): `AvailableFireModes(8,2,false)` = Auto, Burst, Single; `(15,4,true)` = Auto, Burst; `(1,0,false)` = Single; `(3,1,false)` = Auto, Single; `(1,4,true)` = Auto (aimed not below the verb's burst); `AvailableAimModes(false)` = all three; `(true)` = Aimed only.

Cases (`modes_scenario.mjs`):
- `mode-commands` (both modes): for the Flak 38, the Marder, the 155 mm GCT and the 152 mm Msta, the set of fire modes the turret offers (CE: read from CE's comp; Standalone: the kernel's) is the same in both modes and equals R-PORT 3.2's table; a fire-mode command is present exactly when more than one is offered; clicking it (`gizmo_click`) moves to the next mode.
- `burst-size` (both modes): on a turret whose gun has no `selectableBurstCounts` (the "Burst: n" command of the barrel comp overrides the mode in both modes; check the def and name the turret in the case), launches per burst are the verb's count in Auto, `aimedBurstShotCount` in Burst and 1 in Single.
- `modes-save-load` (both modes; Review Focus 4): set Burst and Snapshot, save, load: both are kept.
- `non-player` (Standalone; Review Focus 5): a hostile faction's turret offers no mode commands and has the first available fire mode and `aiAimMode`.
- `unavailable-mode` (Standalone): asking for Single on the Marder is refused and the mode is unchanged.

- [ ] **Step 1:** Unit tests first (fail), then `FireModeRules` (pass).
- [ ] **Step 2:** Scenario cases; CE mode reference; Standalone: expected FAIL for `mode-commands`.
- [ ] **Step 3:** Implement the comp, the gizmos, the icons and the keys.
- [ ] **Step 4:** All cases pass in both modes; `check-textures` passes; the CE payload check passes; `preserve-suppress` (Task 10) passes with the mode set through the new command.
- [ ] **Step 5:** Commit: `feat: fire-mode and aim-mode commands without CE`.

---

### Task 13 (AMC): warm-up, aiming time and burst pacing match CE

**Files:** Create `Standalone/Setup/WarmupSetup.cs`, `Standalone/Modes/AimDelay.cs` (pure). Modify `Standalone/Verbs/Verb_LaunchProjectileCE.cs` (aiming stage), `Standalone/StandaloneBootstrap.cs` (run the setup with the ammo setup pass), `DevTools/dualmode/modes_scenario.mjs`, `DevTools/dualmode/parity.ignore.json`, `phase4.matrix.json`; tests in `AMC.Kernel.Tests`. Read R-PORT 2.1 ("Consequence today"), 3.1 (aim modes), 3.3, 4.2 item 6; R-TEST section 8 (burst pacing differs between modes on the Flak 38).

Behaviour:
- **Base warm-up:** in Standalone the turret's warm-up before a burst is the gun verb's `warmupTime`, as CE uses, not the building's `turretBurstWarmupTime` (which CE ignores and which most AMC turrets leave at vanilla's default). `WarmupSetup` sets each kernel turret def's building warm-up from its gun at every play-data load (guarded per def like `AmmoSetupRules.ForEachGuarded`, safe to run twice). If CE scales that number by further def values, the timing case below shows it and the same def values are applied.
- **Burst pacing:** find which def number gives CE's turret its time between bursts (R-TEST measured about 270 ticks with CE against about 100 in Standalone on the unmanned Flak 38) and make the kernel use the same number, in `WarmupSetup` or `BurstComplete`.
- **Aimed Shot:** when the warm-up ends in aim mode Aimed, the verb does not fire yet: it adds an aiming delay to the turret's warm-up and fires when that runs out. `AimDelay.Ticks(float distanceCells) : int` = 30 at distance 0–1, 240 at 100 and beyond, linear between. Snapshot and Suppress Fire add nothing. The delay is applied once per burst.

Unit tests: `AimDelay.Ticks(0)` = 30, `(1)` = 30, `(100)` = 240, `(250)` = 240, `(50.5)` = 135 (±1).

Cases (`modes_scenario.mjs`; both modes; a held hostile; times in ticks from `telemetry`):
- `first-shot-timing`: for the unmanned Flak 38, the Marder and the 152 mm Msta at 30 cells in Snapshot: ticks from the first `target_change` to the first `launch`; and in Aimed. Standalone's medians over 5 trials are within 20 ticks of CE's (vanilla scans for targets every 15 ticks, CE every tick), and Aimed − Snapshot is within 10 ticks of `AimDelay.Ticks(30)` in both modes.
- `burst-pacing`: same three turrets: ticks from `burst_complete` to the next `burst_begin`, median of 5: Standalone within 20 ticks of CE.
- `aim-save-load` (Standalone; Review Focus 4): save during the aiming delay, load: the turret fires within the remaining delay + 60 ticks.
- Matrix case `standalone-reload` (Review Focus 5): after the in-process reload, `def_dump` of `Turret_U20mmFlak38_Base` shows the building warm-up equal to its gun's `warmupTime`.

- [ ] **Step 1:** Unit tests (fail) and `AimDelay` (pass).
- [ ] **Step 2:** Timing cases in CE mode: record CE's medians in the report. Run in Standalone: expected FAIL.
- [ ] **Step 3:** Implement. Add the building warm-up (and cooldown, if changed) fields to `parity.ignore.json` with the reason "CE takes these from the gun; the kernel copies the gun's numbers onto the building". Update pinned numbers if a patch was added.
- [ ] **Step 4:** All cases pass; the full Standalone turret smoke and the phase 3 Standalone scenarios (reload, autoloader) pass with their existing tick budgets, or a budget is raised with the measured reason in the commit; the CE payload check passes.
- [ ] **Step 5:** Commit: `feat: warm-up, aiming time and burst pacing from the gun without CE`.

---

### Task 14 (AMC): the phase 4 gate, docs, owner's checklist

**Files:** Create `DevTools/dualmode/run_phase4.sh`. Modify `docs/TODO.md`, the spec (status line, mechanic table notes, dated decisions), this plan (add "Outcome"; it lists the two owner-approved CE-mode changes with their bounded diffs), `DevTools/placeholders/placeholders.txt` (check).

- [ ] **Step 1:** `run_phase4.sh [outDir]`: `run_phase3.sh`'s steps with `phase4.matrix.json` in place of `phase3.matrix.json`, plus: a first step that fails unless the CE payload check passes, `git diff --quiet c4117db -- Assemblies Patches` holds and `git diff --stat c4117db -- Common/Defs` lists only `Items_FCS.xml`; `feature_scenario.mjs`, `targeting_scenario.mjs` and `modes_scenario.mjs`, every case in every mode it declares; the harness tests `object_commands.mjs` and `action_commands.mjs`. A fresh output folder per run (TODO 42). Ends with `PHASE 4 GREEN` and a table of cases per mode.
- [ ] **Step 2:** Run it to green. A case that fails in about one run in several is investigated first (a wrong tick budget or a race is a defect); only a case whose pass condition is probabilistic by design may get one recorded retry, with a TODO entry.
- [ ] **Step 3:** `docs/TODO.md`: new entries for what this phase parked, at least: tracers, and sparks on real airburst fragments without CE, get their carrier in phase 5; the open-top gunner behind a shield gets no bullet protection without CE until phase 5's gun shield (R-FEAT section 3); CE-style detonation of ammo items has no owner, proposed for phase 5; dead patches `CanSetTarget`/`IsOperational` and the other dead code of R-FEAT section D;  the two copies of burst-control policy (`BackendCE/` and `Standalone/Features/`) to be unified in `Shared/` once the CE-invariance evidence of R-TEST section 5 exists; the head does not follow chained targets during a burst (phase 5, with traverse); the kernel looks for targets every 15 ticks, CE every tick.
- [ ] **Step 4:** Spec: status line; note phase 4's decisions under the dated list. This plan: an "Outcome" section in the form of phase 3's (what was built, differences from CE kept on purpose, not built and who owns it, rulings, pinned numbers, the gate, and "For the owner: what no test has seen": barrel recoil and spin motion, smoke, the hidden gunner, status icons, decals, nuclear visuals, Muzzle Flash placement, the six mode icons, the settings window).
- [ ] **Step 5:** Commit: `test: phase 4 gate; docs: phase 4 Outcome, TODO, spec`.

---

## Decisions made in this plan (the spec left them open, or the research raised them)

Owner's decisions of 2026-12-05 (given on review of this plan):

- **A.** The FCS range bonus is removed in both modes and replaced by a bonus that works the same in both. The replacement chosen here is a shorter pause between bursts (Task 6), with starting values that mirror the old ones; the owner may pick another bonus or other numbers.
- **B.** Scattered sparks are fixed in both modes (Task 7).
- **C.** The targeting HUD and CE's "Targeted area" command are not part of the no-CE mode; their settings are hidden there (Task 4).
- **D.** Open-top gunners behind a shield take full bullet damage without CE until phase 5 builds the shield; accepted.

The plan's own decisions:

1. **Apart from A and B, the CE payload does not change in this phase.** Every other needed `Shared/` edit is written so the CE build is byte-identical, and a pinned hash checks it after every task. A and B are each proven by a decompiled diff limited to the named types, the load regression and the CE scenarios. The wider CE-invariance checks phase 2 asked for (patch order in the harness, a tighter accuracy comparison: R-TEST section 5) wait for the first phase that changes shared firing behaviour (phase 5). Cost if wrong: a CE-mode change outside the named types would be caught by the hash or the diff; a behaviour change inside them, beyond A and B, only by the scenarios.
2. **The burst-control policy for preserve ammo and spray discipline is written again under `Standalone/`** rather than moved from `BackendCE/` into `Shared/`. CE mode, which players use today, keeps its exact code; the phase's scenarios then exist in both modes as the safety net for unifying the two copies later. Cost: two copies (about 350 lines) to keep in step until then.
3. **Warm-up and burst pacing use the gun's numbers, as CE does** ("same stats"). Every Standalone turret's time to first shot changes from vanilla's 0.25–0.75 s default to its def's value.
4. **Aim modes get their warm-up effect now** (Aimed Shot's aiming time); their effect on spread is phase 5.
5. **Mode swap away from the home map no longer gives a free magazine without CE.** CE mode keeps CE's behaviour.
6. **Not in this phase:** tracers (their only carriers are airburst fragments: phase 5; sparks are tested on a directly launched fragment); the open-top gun shield (D); the head following targets during a burst and inertial traverse (phase 5); CIWS (phase 7).

---

## Outcome (2026-12-05)

All tasks are done on `feature/dual-mode-phase4` (AMC, `29ba2d4..` this record) and `feature/dual-mode-shared-features` (RimTestHarness, `8ab8d17..38cd102`). Nothing is pushed.

A few words used below. **Standalone mode** is AMC running without Combat Extended (CE), started with the developer switch `-AmcStandalone`. The **kernel** is AMC's own set of classes that replaces the CE classes AMC's XML names in that mode (`Source/AbsolutelyMoreCannons/Standalone/`). **Shared code** (`Shared/`) is compiled into both payloads. The **CE payload** is the DLL loaded with CE (`Payload/CE/AbsolutelyMoreCannons.dll`). The **harness** is RimTestHarness, the test mod that lets scripts drive a running game. A **scenario** is a script that sets up a situation in a fresh game and checks what happens; a **case** is one such situation, and "both modes" means it runs and passes with CE and without it, CE's result being the reference. The **matrix** is a list of game launches with checks on what loaded (`DevTools/dualmode/phase4.matrix.json`); **pinned numbers** are counts in it that must stay exactly as written. The **gate** is the script that runs every check and prints `PHASE 4 GREEN` only when all pass.

### What was built

Without CE, AMC's own turret features now behave as they do with CE, each proven by a case that passes in both modes:

- **Test tools** (harness, Tasks 1 and 2; `c6c06a9`, `75be1b8`). Commands to read and set any member of a thing, comp, map component or static type (`read_object`, `set_member`), to list everything near a cell (motes and projectiles included), to damage, ignite, hold in place or down a pawn, and to launch any vanilla-based projectile; launch events name their target; a new `fleck` event. Later tasks added small commands where a case needed them: matrix probes that use earlier results and skip a missing mod (`a6bed36`), a target as a member value (`90787a3`), roofs and prisoner status (`0f3edda`), a downed pawn that stays down (`dbe06ea`), and a list as a member value (`77a06aa`); one fix stops a hold from an earlier game ending a pawn's job in the next (`ec16354`), and the gate's first run led to one more (`38cd102`, below).
- **Features that already worked** (Task 3, `2955520`): barrel recoil and spin, muzzle smoke, the closed (enclosed) turret's protection of its gunner, view transfer, the FCS requirement and cook-off. No code change was needed; `feature_scenario.mjs` now proves each.
- **Effects, overlay, fabricator, settings, compatibility** (Task 4, `832809a`, `f774e80`): impact decals, the nuclear shell's effects, the status overlay's "no FCS" and "no ammo" decisions, the Ammo Fabricator's speech bubbles, settings surviving a restart, and the Muzzle Flash and SOS2 compatibility patches. Settings that act only with CE are no longer drawn without CE (the three accuracy sliders, "Show Accuracy Override Info", the ballistics and targeting viewers, and three logging switches), and neither is the accuracy inspect line (TODO 45).
- **Mode swap** (Task 5, `073bdb2`, `6946bcc`): without CE the swapped turret keeps its rotation on the tick of the swap, keeps its remaining pause between bursts, and an empty turret swapped away from the home map stays empty (TODO 14 and 41 closed for Standalone mode; CE mode keeps CE's free magazine).
- **FCS: a shorter pause between bursts instead of more range** (Task 6, `e7fa385`, `a32d31a`; the owner's decision A). The range bonus is removed in both modes; the FCS item now shortens the pause between bursts: `cooldownMultiplier` Basic 1.00, Advanced 0.90, Spacer 0.75 (`Common/Defs/ThingDefs_Items/Items_FCS.xml`, starting values that mirror the old +0%, +10%, +25%). The inspect text shows "Burst cooldown: -N%". On the 127 mm Mark 16 (198 ticks between bursts) the measured pause is 178 ticks with the Advanced item and 149 with the Spacer item, the same in both modes. `ce_payload_diff.sh` lists which types of the CE payload changed.
- **Scattered sparks** (Task 7, `f79a967`, `fbd6394`; the owner's decision B). The sparks of airburst fragments never appeared in either mode (the effect ran after the projectile had left the map). They now run while it is still there, in both modes, and an error in the effect can no longer cancel the impact.
- **Shells leave from the barrel tip** (Task 8, `94a8b68`, `a446546`, `7cf1deb`, `3ce5b62`). Without CE a shot now starts at the muzzle, along the barrel and on the right barrel of a multi-barrel gun, as with CE; above 3600 RPM the shared sub-tick spacing applies to the kernel's shots. A shot whose barrel tip lies off the map is spent and removed without an impact, as with CE (TODO 51).
- **The kernel chooses its own target; prioritize closest** (Task 9, `1f5f296`, `f6b3558`, `aa7f1ac`). The kernel turret has its own target search, with vanilla's rules (no player prisoners, no downed pawns, nothing under a thick roof for an overhead gun) and the firing arc, and prioritize closest decides when its conditions hold. A forced target is never changed by it, and since the owner's decision of 2026-12-06 not by continuous firing either, in both modes (see "The owner's decisions of 2026-12-06" below; TODO 82). `targeting_scenario.mjs` holds these cases. Since the final review, each feature step the kernel runs around a shot and in its target search is guarded: an error in one is logged once and the step is skipped, so it can neither leave a turret bursting forever nor make it fire every tick (case `step-throws`).
- **Preserve ammo** (Task 10, `90680ab`, `3d7b4c2`, `ea4d093`, `98769dd`, `a6c130d`, `61152d9`, `6a9e0c6`). A burst whose target goes down moves to a standing enemy near the firing line or ends before the next round is taken; an aborted shot costs no round.
- **Continuous firing (spray discipline)** (Task 11, `2811d8f`, `b9a9ba0`). The trigger is held while the cone holds targets, moves on after each target's share of shots or a kill, ignores targets it cannot hurt, stops at an empty magazine and asks for a reload.
- **Fire-mode and aim-mode commands** (Task 12, `f134c7d`). Without CE a player's turret (or one a colonist mans) shows a fire-mode command (Auto, Burst, Single, as the gun allows) and an aim-mode command (Aimed, Snapshot, Suppress); a mode the gun does not offer is refused; the modes are saved. The offered modes equal CE's on all 23 guns with fire modes. The icons are placeholders.
- **Warm-up, aiming time and burst pacing** (Task 13, `cc3172a`, `264a703`, `47013c9`). Without CE the warm-up before a burst is the gun's own (as with CE), set on every turret at each load of the game's data; Aimed adds CE's measured aiming time (93 ticks at 30 cells, from 30 at 0 cells to 240 at 100), shortened for a gun that has fired before by how little it turns (CE's default "faster repeat shots"). Measured medians of the time to the first shot equal CE's on the Flak 38, the Marder and the Msta (for example the unmanned Flak 38: 264 ticks fresh, 171 in Snapshot, 217 aimed again); the time between bursts is within 12 ticks of CE's.
- **Tests:** `feature_scenario.mjs` (22 cases in each mode), `targeting_scenario.mjs` (22 without CE, 19 with; `step-throws` added by the final review), `modes_scenario.mjs` (12 without CE, 10 with), the kernel's console tests for the mode rules and the aiming time, `phase4.matrix.json` (10 launches), and the gate `DevTools/dualmode/run_phase4.sh`.
- **The gate** (Task 14). `run_phase4.sh` runs phase 3's steps itself, with `phase4.matrix.json`, and adds phase 4's (below). `run_phase3.sh` now only says that it is superseded by `run_phase4.sh` and exits with an error: `phase3.matrix.json` is no longer maintained (its CE pin of 121 Harmony patches went stale in Task 6), and its old body is in git history. Since the final review `run_phase2.sh` does the same, for the same reason (`phase2.matrix.json`'s Standalone pins of 60, 52 and 4 Harmony patches went stale in Tasks 6, 8 and 9); every check it made is in `run_phase4.sh`.

### The two changes to CE mode the owner approved

(A third followed on 2026-12-06, after this phase's record: a forced target wins over continuous firing. Its bounded diff and the new pinned hash are in "The owner's decisions of 2026-12-06" below; the hash named in this section and the gate's step 0 is now that one.)

Apart from these two, the CE payload is byte-identical to the one this phase started from: a pinned hash (`DevTools/dualmode/baseline/ce_payload.sha256`) was checked after every task and is checked by the gate. The decompiled difference between `c4117db`'s CE payload and today's (`ce_payload_diff.sh`) lists exactly six types, all in AMC's own namespace:

```
changed AbsolutelyMoreCannons.CompTurretFCS
changed AbsolutelyMoreCannons.FCSPropertiesDefExtension
changed AbsolutelyMoreCannons.HarmonyPatches
changed AbsolutelyMoreCannons.HarmonyPatches_AccuracyControl
changed AbsolutelyMoreCannons.Patch_ProjectileCE_Impact_ScatteredSparks
changed AbsolutelyMoreCannons.Patch_Projectile_Impact_ScatteredSparks
```

- **The FCS bonus (Task 6):** the first four types, and `Items_FCS.xml`, the only file under `Common/Defs` that changed. What a CE player notices: the FCS items no longer claim a range bonus (it never worked with CE), and an Advanced or Spacer item shortens the pause between bursts by 10% and 25% (measured 198 → 178 and 198 → 149 ticks on the 127 mm Mark 16). AMC's Harmony patches with CE: 121 → 120 (the removed range postfix); the CE load regression baseline was re-recorded with only that difference.
- **Scattered sparks (Task 7):** the last two types. What a CE player notices: sparks now fly where airburst fragments land (all 35 fragments of a 76 mm airburst shell threw them in the test), and an error in that effect can no longer cancel an impact. Each fragment impact now draws one more random number, so a CE game's random sequence after an airburst differs from before.

### Where Standalone mode differs from CE, on purpose or for now

CE mode is the reference: every case ran with CE first, and where CE did something other than what the research expected, the case was corrected to what CE does. These differences remain:

- **Preserve ammo's reach** (TODO 57; the owner kept the kernel's 3 cells on 2026-12-06). When a burst's target goes down, the kernel carries the burst over to a standing enemy within 3 cells of the firing line; CE's arithmetic gives 1 + 3/L cells between the turret and the target (1.15 cells at L = 20 cells). Measured with CE: an enemy 2 cells beside the line was never taken (5 of 5 runs), one 1 cell beside was. Both reject a pawn behind the turret; the kernel takes the one nearest the downed pawn, CE the first in its own order.
- **CE's own mid-burst retarget also runs with preserve ammo off** (TODO 58); without CE a burst moves to another target only inside preserve ammo. Untested.
- **After an interrupted aim the kernel aims again from scratch** (TODO 65; kept by the owner on 2026-12-06). With CE, a turret whose target was lost, whose fire was held or whose reload started during the aim fires its next burst after the warm-up only (172 ticks on the unmanned Flak 38); the kernel aims again (171 + 93 = 264 ticks, or 217 for a turret that has fired). A target that drops out of reach and returns more often than that is never fired at without CE. In return the kernel saves its aim, so a game loaded mid-aim fires when the remaining time runs out; CE aims a second time.
- **The recoil term of the repeated aim** (TODO 66): CE adds the recoil the gun took since its last aim to the turn; the kernel has no recoil until phase 5. Measured: Flak 38 turned 30°, 61 ticks without CE against 64 with CE.
- **Firing past a wall at the barrel tip** (TODO 52, phase 5): with a wall in the cell of the Flak 38's barrel tip, CE fired no shot in 9 runs; without CE 0 to 3 shots per run went past it. Related: cover within 5 cells of the tip does not stop the turret's own shots without CE (TODO 78; CE unverified).
- **Another faction's turret uses vanilla's search** (TODO 60): without CE it skips continuous firing's ignore list (it wastes turns, not rounds) and the firing-arc check (no effect today: no arc acts in either mode at CE's default settings).
- **The ignore list of continuous firing is not saved, in either mode** (TODO 62): after a load the turret spends the test window once more on a target it had given up on (90 ticks and 46 rounds of the Vulcan).
- **Open-top gunners behind a shield take full bullet damage without CE** until phase 5 builds the gun shield (the owner's decision D; TODO 69).
- **Target scan every 15 ticks** without CE, every tick with CE (TODO 74): a target is taken up to 14 ticks later. Hence the 20-tick tolerance of the timing cases.
- **The head does not follow a new target during a burst without CE** (TODO 73, phase 5): the shots go to the new target, the drawn barrel stays.
- **Same in both modes, for the owner (not a difference):** with continuous firing on, a forced target wins (the owner's decision of 2026-12-06, built in both modes; TODO 82): the held burst stays on it with another hostile inside its 10-degree cone, keeps firing at it when it is downed (measured with preserve ammo off; with preserve ammo on, preserve ammo's own step still redirects or refuses a shot at a downed pawn, in both modes, as it does without continuous firing), and a force-attack order given during a held burst ends the hold before the next shot so the turret goes to the new target. A forced ground cell counts as a forced target too: with a hostile inside the cone the burst is now held on the cell instead of moving to the hostile (TODO 94). One interaction is CE's own: with CE, CE's mid-burst retarget (which runs with preserve ammo off too, TODO 58) can still move one shot off a downed forced target to a pawn within about 1 + 3/L cells of the firing line, after which continuous firing releases the trigger and the turret starts again at the forced target (TODO 93). Mode swap keeps prioritize closest and preserve ammo but resets the fire mode, the aim mode and the continuous-firing toggle (TODO 83); the FCS aim-time bonus shortens the warm-up, not Aimed Shot's aiming time (TODO 84).
- **"Reset reload" on a turret whose autoloader waits without power** (TODO 40; the owner's decision of 2026-12-06): without CE the turret shows a command that abandons the waiting cycle, so it can fire what it holds and be reloaded by hand; with CE the turret waits until the power returns or the autoloader is gone. The pause itself is the same in both modes.
- **Smaller ones:** after preserve ammo is switched off both modes fire at a downed pawn again in a later burst (TODO 59); whether CE mode's preserve-ammo step still runs after continuous firing refused a shot is unverified (TODO 63); with CE, a manned turret's search ignores the gunner's sight while prioritize closest decides, and the kernel does the same (TODO 44); a Bomb hit is about 400 times more likely to cook off a magazine without CE, because CE classes Bomb damage as blunt (TODO 43); the kernel's fire-mode comp refuses a mode the gun does not offer, CE's comp takes any value and leaves the check to its callers; a shot from a barrel tip near the map's edge heads from the tip without CE, parallel to the centre's aim with CE (TODO 51); the targeting HUD, the ballistics viewer and CE's "Targeted area" command do not exist without CE (the owner's decision C).

### Not built in this phase, and who owns it

- Tracers, and sparks on real airburst fragments without CE: phase 5, with airburst (TODO 68).
- The open-top gun shield: phase 5 (TODO 69, decision D).
- Ammo items that detonate or cook off when burned or destroyed: no owner yet, proposed for phase 5 (TODO 70).
- The head following its target during a burst, and inertial traverse: phase 5 (TODO 73).
- The aim modes' effect on spread, the recoil term of the repeated aim, and the accuracy settings acting without CE: phase 5 (TODO 66, 45).
- Close-in defence (CIWS) interception and its ground-target fallback: phase 7 (TODO 56).
- One copy of the burst-control policy in shared code instead of two: the first phase that may change shared firing code with the CE-invariance evidence of R-TEST section 5 (TODO 72). The dead code of R-FEAT section D waits for the same (TODO 71).
- The targeting HUD and CE's "Targeted area" command without CE: not part of the no-CE mode (decision C).

### Decisions made during the phase ("rulings"), in order

Each says what was decided and what it costs if it was the wrong call. Every task was reviewed after it was built; a review could send it back for corrections, and several rulings decide which review findings were corrected then and which were only recorded.

1. `phase4.matrix.json` became the authoritative matrix from Task 3, and `phase3.matrix.json` is no longer maintained; `run_phase3.sh` was retired in favour of `run_phase4.sh`, which runs its steps. One gate to keep true is cheaper than two. If wrong: the phase 3 gate cannot be rerun as it was after Task 6 (its CE pin is stale).
2. The baseline run of the phase 3 gate before any change was skipped: it had passed the same day on the same starting commits, and the branches had added only documents and the hash file. If wrong: a failure that predates the phase would have been found during Task 3 instead.
3. A task may add a small, generic harness command when a case cannot be driven otherwise, with a test and a README row. If wrong: harness changes outside the two harness tasks (seven such commits were made).
4. Without CE, the three accuracy sliders, "Show Accuracy Override Info" and the accuracy inspect line are hidden, as the plan said, because they change no shot there; "Log Elevation/Rotation" stays drawn, since a run showed it acts without CE. If wrong: when a later phase gives these settings an effect without CE, the rows must be shown again (TODO 45 says so).
5. The plan's check for the FCS cooldown (the whole interval between bursts shrinking to 0.75 ± 0.08) was replaced by exact cooldown ratios at the end of each burst plus "the Spacer interval is shorter by at least 0.20 of Basic's cooldown", because the interval also holds the warm-up, which the FCS's aim-time bonus shortens too (the ratio sits near 0.70). If wrong: none for behaviour; the gate no longer pins the whole interval's ratio.
6. Two small findings of Task 6 were corrected while the CE payload could still change: the inspect line printed "--20%" for a multiplier above 1, and the diff script did not fail when a decompile failed. If wrong: a second hash update in that task.
7. The sparks step was wrapped so that an error in it can never stop a projectile's impact, because Task 7 was the last window in which the CE payload could change. If wrong: an error is logged and swallowed instead of propagated.
8. Three small Task 8 findings were corrected with its main finding: a diagonal target in `muzzle-origin`, so the case itself tests that the offset turns with the turret's top; stopping telemetry when nothing was launched; and TODO 50, naming the kernel's direct call into a shared method. If wrong: a slightly larger correction.
9. A shot whose barrel tip lies off the map was fixed at once (spent and removed, as with CE), because Task 8 had introduced the fault (errors at two map edges, a shot flying back at the other two) and it must not ship. If wrong: a round is lost at the map edge where the kernel before Task 8 would have hit.
10. A turret firing past a wall in its barrel tip's cell without CE was not fixed: it predates Task 8 and needs a line-of-fire model that belongs to phase 5 (TODO 52). The case asserts only what holds in both modes and records each mode's outcome. If wrong: until phase 5, a large turret without CE can fire past a single wall next to its barrel that would stop it with CE.
11. The `nuclear` case's two flakes (no clear site found; a bare-sand target cell that cannot burn) were fixed in the test, because they had begun to fail full runs. If wrong: none.
12. The harness's "fleck cap reached" note was made information, not a failed check, in the turret smoke: the 406 mm nuclear turret failed on it, a fault of this phase's own new telemetry, and "56 turrets pass" must be true. If wrong: none for behaviour.
13. Preserve ammo's reach without CE stays at the plan's 3 cells beside the firing line (CE passes the literal 3; its narrower band comes from its own arithmetic), but pawns behind the turret are rejected as CE does; the difference is recorded in TODO 57 and put to the owner. If wrong: without CE a burst carries over to enemies up to 3 cells beside the line, where CE reaches about 1.15, until changed (one line).
14. The wording and small check findings of Task 10 were corrected with it (TODO 58 and 59, the reach constant's comment, a check that no warm-up follows an aborted burst, thing versus faction hostility), because they complete the record the owner decides from. If wrong: none.
15. A short correction round for Task 11's test robustness: `spray-ineffective` places its second target clearly farther away, so its filter checks can fail; the cause of a downed test pawn standing up again was found and fixed in the harness (TODO 61); TODO 62 and 63 were written. One of these was a flaky gate case. If wrong: an hour; no behaviour change.
16. The kernel's aim after a turn had to match what CE does, measured, not only read, because the goal was equal timing and most AMC cannons fire one shot per burst. CE was measured on a one-shot and a three-shot gun turned 1.9°, 30° and 50.4°; the kernel already matched (Flak 38 46/61/92 against CE's 46/64/92, Msta 23/61/92 on both), so no rule changed and the review's reading was set aside. If wrong: none beyond the round.
17. (This record.) The gate refuses an output folder that is not empty and stops at once when a game of this install is already running, instead of waiting for it (TODO 42). If wrong: a caller must pass a new folder or quit the game first.
18. (This record.) The faults the gate's runs found were all in test code, and each was fixed there rather than retried away: the harness test's missing pause, the timing layout's search, and the nuclear case's fuel check (a map that cannot hold the fuel is now a setup error, as a map without a site already was). The one read-back the `fcs-no-range` case missed was not reproduced; the case now records what such a miss sees, and the check still fails on a miss. If wrong: a rare miss in `fcs-no-range` fails a future gate run, now with its evidence.

### Questions for the owner

1. **Preserve ammo's reach** (TODO 57): keep 3 cells beside the firing line without CE, or narrow it to CE's 1 + 3/L cells (one line)? *Answered 2026-12-06: keep 3 cells beside the firing line without CE.*
2. **The fire mode and the barrel's "Burst: n"** (TODO 64, 77): on 15 of the 16 guns with a fire-mode command, the barrel's count decides the burst size in every fire mode, in both modes, so the fire-mode command changes nothing a player sees on those guns. Let the fire mode win in Single (and Burst), hide the command where the barrel decides, or accept it as it is? *Answered 2026-12-06: fine as it is.*
3. **An interrupted aim** (TODO 65): keep "each burst aims once, for its own target" without CE, or carry the aim over as CE does? *Answered 2026-12-06: aim again from scratch (the kernel's behaviour stays).*
4. **Accuracy settings without CE** (TODO 45): keep them hidden until phase 5 gives them an effect, or show them earlier? *Answered 2026-12-06: keep them hidden until phase 5.*
5. **The FCS bonus values:** the Advanced and Spacer items shorten the pause between bursts by 10% and 25% (`cooldownMultiplier` 0.90 and 0.75 in `Items_FCS.xml`): starting values that mirror the old range bonus. Keep, or choose other numbers (or another bonus)? *Answered 2026-12-06: keep 10% and 25%.*
6. **Still open from phase 3:** the autoloader's power pause (TODO 40); the remedy for CE's suppression error (TODO 35: report it to the CE team, guard against it in AMC's CE mode, or change the two shells' defs); how to gate the developer bridge before any release (TODO 22). *Answered 2026-12-06: the power pause stays, and without CE the turret shows a "Reset reload" command while its autoloader waits for power (built, below); CE's suppression error: do nothing for now; the developer bridge: low priority, on the condition "if our testing process doesn't require it" (the testing uses it today, so nothing changes now; gating it before any publication is still owed).*
7. **A forced target under continuous firing** (TODO 82; measured the same in both modes, CE first): with continuous firing on and another hostile inside its 10-degree cone, the held burst alternates between that hostile and the forced target (10 shots each) instead of staying on the forced target, and a new force-attack order given during a held burst does not end it: the burst keeps walking its old cone until the cone or the magazine empties (in the test, no shot at the newly forced target in 600 ticks). Should a forced target win over continuous firing (stay on it; a new order ends the hold), or is this intended? A change touches the CE payload and the kernel alike, so it would be made for both modes at once. *Answered 2026-12-06: the forced target wins; built in both modes (below).*

### The owner's decisions of 2026-12-06

The owner answered the questions above: (1) preserve ammo's reach stays 3 cells beside the firing line without CE; (2) the fire mode against the barrel's "Burst: n" is fine as it is; (3) after an interrupted aim the kernel aims again from scratch; (4) the accuracy settings stay hidden without CE until phase 5; (5) the FCS bonus values stay 10% and 25%; (6) a forced target wins over continuous firing (built, below); (7) the three questions left from phase 3 (TODO 40, 35, 22) stay open, and the owner asked to be reminded of them. Only (6) needed code; the others are recorded in the spec's decisions log and in TODO 45, 57, 64, 65 and 77.

Later the same day the owner answered (7), the three questions left from phase 3 (question 6 above): the autoloader's power pause stays, and without CE the turret gets a "Reset reload" command (TODO 40; built, below); CE's suppression error: do nothing for now (TODO 35); the developer bridge: low priority, on the condition "if our testing process doesn't require it"; the testing does use it today (the fabricator scenario, in both modes), so nothing changes now and gating it before any publication is still owed (TODO 22). These are recorded in the spec's decisions log (7 to 9) and in TODO 22, 35 and 40.

**A "Reset reload" command frees a turret whose autoloader waits without power (no CE).** Without CE, while a kernel turret is reloading and an autoloader touching it is in a feeding cycle on it without power (`Standalone/UI/AmmoGizmos.cs`, `AutoloaderWaitingForPower`), the turret shows "Reset reload" (for the player's turret, and in dev mode for another faction's, as its other ammunition gizmos). A click abandons that cycle (`Building_AutoloaderCE.AbandonReload`): the turret stops reloading with its magazine, selected ammo and target untouched, and the autoloader keeps every round. While its power stays off that autoloader starts no cycle again (the turret's 300-tick ask and "feed turrets" refuse an unpowered autoloader, unchanged); another autoloader touching the turret that has power can feed it at once, and with power back the turret is fed as usual. It is a plain command, so with several stuck turrets selected one click should reset each of them (vanilla's grouping of commands; no test selects several). The icon is a placeholder. Measured with `autoloader_scenario.mjs reset-reload` (Standalone only): absent before the cycle and during the powered cycle, present once the power is cut; after the click the turret holds its 40 rounds and the autoloader its 200, neither changes in 450 unpowered ticks, the turret fires (40 to 39 rounds), and with power back it is fed to 160. With CE nothing changes: the turret and the autoloader are CE's own classes and the pause stays as CE has it. The CE payload is unchanged (hash `f39a46e6…4ade`).

**A forced target wins over continuous firing (both modes), the third approved change to CE mode.** The rule, written once in each copy of the policy (`Standalone/Features/SprayDisciplineGlue.cs` for the kernel, `BackendCE/HarmonyPatches_SprayDiscipline.cs` for CE mode; the forced target is vanilla's `Building_Turret.ForcedTarget`, which both turret classes inherit): while the turret has a forced target, continuous firing never moves the burst to another target and never clears or replaces the turret's target. Before a shot, the shot goes on when it is at the forced target and a shot at it is possible (not gone or dead, in the gun's sight; a downed forced target is shot at); otherwise the trigger is released (no shots left, the comp's shot count reset, the shot refused before a round is taken): when the forced target cannot be shot, and when it is not the burst's target, which is what a force-attack order given during a burst leaves behind. After a shot, a shot that was not at the forced target releases the trigger, and a shot at it skips the switch to another cone target and goes to the trigger hold, which is unchanged (with the forced target alone in its cone, one burst that never ends while it stands, as before). With no forced target nothing changed. Measured with `targeting_scenario.mjs forced-target`, the same in both modes: with another hostile inside the cone all 300 shots of 600 ticks go to the forced target (before: 150 and 150); a new order ends the hold 1 to 2 ticks later and the new target is shot 49 (Standalone) and 73 (CE) ticks after the release (before: no shot at it in 600 ticks); a downed forced target takes all 150 shots of 300 ticks, none going to another hostile in its cone (before: 0 and 46); clearing the forced target gives the chain back from the next shot. One CE-only interaction remains: CE's own mid-burst retarget (it runs with preserve ammo off too, TODO 58) can move one shot off a downed forced target to a pawn within about 1 + 3/L cells of the firing line, after which the new rule releases the trigger (TODO 93).

The CE payload's decompiled difference from the one at `a62bb25` (`ce_payload_diff.sh`) is one type:

```
changed AbsolutelyMoreCannons.Patch_Verb_LaunchProjectileCE_SprayDiscipline
```

The pinned hash (`DevTools/dualmode/baseline/ce_payload.sha256`) went from `ac73a63439470058b8756c49d087b4da7dfc71a6314b05c49800f97b0527d9c6` to `f39a46e6fba375c106a8f493f828ddc6e9cf087e0ae78a6a91f64fb18a6b4ade`. No Harmony patch was added or removed and no def changed, so no pinned number of `phase4.matrix.json` and nothing of the CE regression baseline moved.

### Deferred minor findings (from the task reviews; none blocking)

Turned into TODO entries in this record: `find_cell` on an unlucky map (79), the sparks comp's random state without a `finally` (75), the kernel's `ShotSpeed` and charges (76), another faction's turret and the fire arc (60, extended), the fire-mode description (77), cover near the barrel tip (78), and the harness's held pawn from an earlier game with several maps (80).

- **Task 1 (harness):** `read_object` with both a root and a call ignores the root silently; `things_near` accepts a negative radius; `set_member` conversions are tested for a few kinds only (bool, target, list).
- **Task 2 (harness):** no committed test of a long hold under a raid's lord (the targeting scenarios exercise it); the fleck assertion accepts any fleck; no test of the fleck cap or of a throwing setter; `damage_thing`'s `absorbed` flag can be reset by nested damage; a failed damage-worker patch is remembered as done; `ignite_thing`'s `attached` path is unverified; a failed `launch_projectile` leaves its projectile spawned.
- **Task 4:** the settings case's "owner's settings file untouched" check passes vacuously when that file is absent (and names it for macOS only); `runWithChange` is used only nominally there; two duplicate Harmony probes and about 230 lines of near-duplicate Muzzle Flash JSON in the matrix; the harness's skip-when-not-installed feature is untested, scans the Workshop twice per case and counts a skipped case as passed.
- **Task 5:** new "unreachable code" compiler warnings from the constant `Backend.IsCE` branches (Tasks 4 and 5); `flagRestored` depends on the shape of `set_member`'s reply; TODO 47 (the mode swap's lookup misses a subclass of the kernel turret).
- **Task 6:** `fcs-no-range` in CE mode does not show that a burst was attempted; the committed form of `fcs-cooldown` was not re-run on the old tree without CE; in `swap-empty-away` an error in the restore can hide the swap's own error; `ScaleBurstCooldown` is public; a multiplier within ±0.005 of 1 prints "Burst cooldown: 0%".
- **Task 7:** without CE `sparks` asserts on a single fragment impact (CE covers 35); a prefix does not by itself prove the original impact completes (no other prefix on fragments today); `ProjectileCE_AMCFragment.Impact` also calls the sparks step after its impact, dead today, and would spark twice if a projectile of that class carried the comp and kept its map; CE games draw one more random number per fragment impact.
- **Task 8:** `high-rpm-spacing` records but does not assert the direction of the sub-tick push against CE's (TODO 48); a comment's armour-penetration figure holds only on vanilla's scale; without CE an off-map shot skips the launch logger, and the launch logger runs on every kernel shot when its setting is on; TODO 49's evidence names files from a test run that will not survive.
- **Task 9:** the diagnostic postfix logs twice for another faction's kernel turret; `toggle-off`'s margin against a kernel that always took the closest is thin (the plan's ±6).
- **Task 10:** TODO 59 lists two of the three measured CE runs; no scenario fires a CIWS turret at a ground target (TODO 56 rests on reading the code); `fire-arc-default` passes on any kernel (no arc can be tested at CE's default settings); a redirect does not count range in either mode (TODO 57, item 5).
- **Task 11:** `spray-chain` has no observed failure on the old kernel (it fails by reading); `cooldownSetOnce` does not itself show the FCS bonus applied once; the kernel's "active" test also requires a spawned kernel turret; in the harness, a doc comment sits above the wrong method and `pawn_down` has no release (documented as permanent); very long header lines in `targeting_scenario.mjs`.
- **Task 12:** the fire-mode command's description (TODO 77). (Its other two findings were corrected in Task 13.)
- **Task 13:** the matrix's `standalone-reload` checks the Flak 38's warm-up against a number copied from the XML (the harness cannot show a def's verbs); `aim-interrupts`' reload step only sets the reloading flag (no real reload); the scenario's aiming-time formula repeats the C# one; TODO 66 states parts of CE's rule from reading that no measurement covers; the member names in `burst-size`'s `facts.stuck` are unverified (a wrong one reads as null).

### For the owner: what no test has seen

Headless test games draw nothing, and some things only a player at the screen can judge. In a windowed game, without CE (start RimWorld without CE and with `-AmcStandalone`) and, where marked, with CE:

- **Motion and effects:** barrel recoil and the spin of rotary guns; muzzle smoke; the gunner hidden inside a closed turret (and the open-top gunner on his seat, facing the barrel); the status icons over a turret (no FCS, no ammo); impact decals; the nuclear shell's visuals; where Muzzle Flash puts its flash now that shells leave from the barrel tip.
- **Sparks with CE:** sparks where an airburst shell's fragments land (the owner's decision B; first time they appear in a CE game).
- **The fire-mode and aim-mode commands** as drawn, and their six placeholder icons to draw (red crosses now, listed in `DevTools/placeholders/placeholders.txt`): `Common/Textures/UI/Buttons/AMC_FireMode_Auto.png`, `AMC_FireMode_Burst.png`, `AMC_FireMode_Single.png`, `AMC_AimMode_Aimed.png`, `AMC_AimMode_Snapshot.png`, `AMC_AimMode_Suppress.png` (same folder). Replace the images; no code changes. The six placeholders of phase 3 are still to draw too, and so is the "Reset reload" icon `AMC_ResetReload.png` (same folder; the owner's decision of 2026-12-06 on TODO 40): thirteen placeholders in all.
- **The settings window in both modes:** without CE the three accuracy sliders, "Show Accuracy Override Info", the ballistics and targeting viewers, "Log Turret Clamping & Elevation Deviation", "Include Fragment Projectile Tracking" and "Enable Detailed Vertical Angle Logging" are not drawn; with CE everything is as before. The window cannot be drawn headless.
- **Mode swap on a real second map:** the test makes the home map count as "not home" for the swap; no test has swapped a turret on a real second map.
- **A close-in defence (CIWS) turret firing at a ground target without CE** (TODO 56 rests on reading the code).
- **A real reload starting during an aim** (the test only sets the reloading flag).
- **The one unexplained stuck burst** (TODO 67): once, without CE, a manned 155 mm GCT's burst stopped after 2 of its 3 shots and the turret took no new target; not reproduced in 40 runs. The case now records the turret's and the gunner's state when it happens.
- **The behaviour differences above**, and whether any should follow CE instead.
- **Before release** (unchanged): TODO 22 (the developer bridge) and TODO 36 (the dev-mode debug action in the Standalone payload).

### Pinned numbers in `phase4.matrix.json`

Standalone mode: 431 ThingDefs, 47 ammo sets, 69 recipes, 59 research projects; Harmony patches owned by `AbsolutelyMoreCannons`: 61 (54 barrel animation, 3 accuracy, 2 developer bridge, 1 XML translator, 1 setup pass, which since Task 13 runs the warm-up setup after the ammo setup); the CNC machine offers 70 recipes and the machining table 102; the combat supplier trader kind has 17 stock entries; after an in-process data reload the unmanned Flak 38's building warm-up is its gun's 3 s. CE mode: 409 ThingDefs, 46 ammo sets, 61 recipes, 58 research projects, 120 Harmony patches; CNC machine 62, machining table 131; the combat supplier has CE's 23 entries; no setup pass. The CE regression baseline: 120 Harmony patches, 409 ThingDefs. 56 AMC turrets. Phase 4 moved these numbers: Standalone Harmony 60 → 59 (Task 6: the FCS range postfix removed; accuracy 4 → 3), → 60 (Task 8: the barrel-tip postfix lands on the kernel's verb; barrel 52 → 53), → 61 (Task 9: the shared target-search postfix also lands on the kernel turret's own search; barrel 53 → 54); CE Harmony 121 → 120 (Task 6). The matrix gained three cases (Task 4): Muzzle Flash in each mode and SOS2 without CE; each is skipped with a notice when the mod is not installed. To re-derive a number, run its case alone (`node runner.js matrix DevTools/dualmode/phase4.matrix.json --only=<case> --out=<report.json>` from the harness's `runner/` folder) and read the probe's value in the report.

### `run_phase4.sh`

To re-verify everything: `bash DevTools/dualmode/run_phase4.sh [outDir]`. It needs RimTestHarness next to AMC (at `38cd102` or later) and CE from the Workshop, launches the game many times, takes about 45 minutes, and keeps every report, case result and snapshot in the output folder it prints (which must be new or empty). It stops at once if a game of this install is already running. Steps: 0. the CE payload's pinned hash, `Assemblies/` and `Patches/` unchanged since `c4117db`, nothing under `Common/Defs` changed but `Items_FCS.xml`, and (since the final review) no untracked file and no git-ignored `.xml` file under `Common/Defs` or `Patches/`; 1-9. phase 3's steps (build with `check-textures`; unit tests and the shared-code check; phase 1 and phase 4 matrices, def parity three times and the trader values check; the CE regression and payload checks; all 56 turrets fire in Standalone mode, with `empty-then-load` and `save-load`; the phase 3 scenario cases in a Standalone game (33); all 56 turrets in CE mode; the 23 phase 3 cases that pass with CE; the CE scenario regression), with phase 3's retry rules unchanged (one recorded retry for a turret attempt that fires nothing, at most 2 turrets per run, and in CE mode the same for CE's suppression error, TODO 35; a flip of `open_top front`, `rear` or `seat` tolerated as known flaky, TODO 1, 2, 4); 10. every case of `feature_scenario.mjs`, `targeting_scenario.mjs` and `modes_scenario.mjs` in Standalone mode, then in CE mode (each script launches its own games; a setup error is retried inside the script, up to 3 attempts, and every case that needed more than one attempt is printed with its attempts' outcomes; when `burst-size` misses its third burst the gate prints the case's record of the turret's and gunner's state, TODO 67; since the final review, across the whole step at most 2 cases may need a retry for an attempt that launched nothing and at most 2 for CE's suppression error, a third of either kind fails the gate); 11. the harness tests `object_commands.mjs` and `action_commands.mjs`, each in both modes. It ends with a table of cases per script and mode (passed, failed, skipped, retried, the retries by kind: setup-error, no-launch, ce-suppression-error) and `PHASE 4 GREEN`. A matrix case skipped because Muzzle Flash or SOS2 is not installed does not fail the gate; it is printed and counted as skipped, not passed.

What the gate's runs found, before the green run: the harness test `object_commands.mjs` failed in CE mode on every run (it set a turret's target without pausing the game, and the inactive turret's tick cleared it), fixed in RimTestHarness `38cd102` (TODO 53); `modes_scenario.mjs aim-after-turn` ended once on three setup errors in a row (no cell with four open 30-cell lines on three maps), so its search now accepts trees between the turret and its targets and both timing placements say why they found no cell (TODO 81); `feature_scenario.mjs fcs-no-range` missed 1 of its 40 read-backs once in CE mode despite its pause (not reproduced in 11 more runs; the case now records each miss, TODO 53); and `nuclear` failed once in CE mode because only 23 of 40 wood stacks found open cells on rough rock around its target, which is now a setup error retried on a fresh map. No mod code changed.

The final gate run, on AMC `47013c9` with this record's test-script changes and RimTestHarness `38cd102` (45 minutes, exit 0). Every retry in it was a setup error (no clear cell or map edge for the layout, or the `enclosed` case's colonist gone before its fire step, TODO 46) that passed on the next attempt; no turret was retried for firing nothing or for CE's suppression error, no `open_top` check flipped, and TODO 67's stuck burst did not recur:

```
step 0: no game running; CE payload OK; Assemblies/ and Patches/ unchanged; Common/Defs: only Items_FCS.xml
step 1: build OK (check-textures included), Assemblies/ and Payload/ clean
step 2: unit tests and seam check OK
step 3: phase 1 matrix, phase 4 matrix, def parity (load, reload, trader), trader values OK
step 4: CE regression, broken payload, stale assembly OK
step 5: Standalone turret smoke 56/56; empty-then-load and save-load pass
step 6: Standalone scenarios pass (1 magazine, 13 reload, 12 autoloader, 3 crafting, 4 fabricator)
step 7: CE turret smoke OK
step 8: CE scenarios pass (1 save-load, 9 reload, 8 autoloader, 2 crafting, 3 fabricator)
step 9: checks: 6 ok, 0 failed, 0 inconclusive
step 10: phase 4 scenarios pass in both modes
step 11: harness tests pass

script                                                        mode        pass  fail  retried
phase1.matrix                                                 both        6     0     0
phase4.matrix                                                 both        10    0     0
turret_smoke                                                  standalone  56    0     0
standalone_fire                                               standalone  3     0     0
reload_scenario                                               standalone  13    0     0
autoloader_scenario                                           standalone  12    0     0
crafting_scenario                                             standalone  3     0     0
fabricator_scenario                                           standalone  4     0     0
turret_smoke                                                  ce          56    0     0
standalone_fire                                               ce          1     0     0
reload_scenario                                               ce          9     0     0
autoloader_scenario                                           ce          8     0     0
crafting_scenario                                             ce          2     0     0
fabricator_scenario                                           ce          3     0     0
ce_scenario_regression (checks; retried = known-flaky flips)  ce          6     0     0
feature_scenario                                              standalone  22    0     2
targeting_scenario                                            standalone  21    0     2
modes_scenario                                                standalone  12    0     0
feature_scenario                                              ce          22    0     1
targeting_scenario                                            ce          19    0     3
modes_scenario                                                ce          10    0     0
harness object_commands                                       both        1     0     0
harness action_commands                                       both        1     0     0

duration: 45 min
PHASE 4 GREEN
```

### Final review fix wave (2026-12-06)

The whole-branch review asked for three fixes and five small ones; all were made in one wave, CE mode as the reference where behaviour was measured:

- **I1, the kernel's feature steps are guarded** (Standalone only; the CE payload unchanged). Each step around a shot (`ShotHooks`) and in the target search is caught on its own, logged once per step for the session, and treated as not acting; a missing `TargSearcher` falls back to vanilla's rule with one error. New case `targeting_scenario.mjs step-throws`: on the unguarded build an after-shot step that threw made the Vulcan fire every tick (901 launches in 900 ticks, no `burst_complete`) and a throwing search stopped it firing at all; guarded, each burst ends with its 20 shots and each step's error is logged once.
- **I2, forced target under continuous firing:** `forced-target` gained runs 3 and 4 (above, Review Focus 1, TODO 82, question 7). Both modes behave the same; nothing in the code changed.
- **I3, `run_phase2.sh` retired** like `run_phase3.sh`; it made no check that `run_phase4.sh` lacks (its matrix's other differences are two probes later phases retired on purpose and the pins phase 4 moved). The spec's status line now names `run_phase1.sh` and `run_phase4.sh`.
- **Minor:** `swap-rotation` and `swap-empty-away` pause the fresh game first, and the latter keeps an error of its restore apart from the swap's; the gate's retry caps, skipped matrix cases, untracked-file check and duration (above); two comments corrected; TODO 33 and 42 extended; TODO 82 to 90 written from the review's deferred items.


After the wave, on `d10d8bf`:

- **The gate, run by the controller:** `run_phase4.sh` printed `PHASE 4 GREEN` in 45 minutes. Every case passed in every mode it declares (22/22, 22/19 and 12/10 cases of the three phase 4 scripts, Standalone/CE); five cases passed on a second attempt after a setup error (2 in `modes_scenario` Standalone, 2 in `feature_scenario` CE, 1 in `modes_scenario` CE); no no-launch retry, no CE-suppression retry and no known-flaky flip occurred.
- **The CE payload** still differs from `c4117db` in exactly the six permitted types (`ce_payload_diff.sh`), and its pinned hash is unchanged by the wave.
- **The re-review of the wave** found every finding addressed and one new small test hazard, recorded as TODO 92: a retried attempt of `step-throws` would fail, because the guards' once-only log keys last for the whole game process.

After the owner's decisions of 2026-12-06, on `ecf6b8e`:

- **The gate, run by the controller:** `run_phase4.sh` printed `PHASE 4 GREEN` in 44 minutes; every case passed in every mode it declares. Six cases passed on a later attempt after a setup error; one Standalone attempt of `modes_scenario burst-pacing` launched nothing and passed on its one allowed retry (TODO 95).
- **The CE payload** differs from `a62bb25`'s in one type, `Patch_Verb_LaunchProjectileCE_SprayDiscipline` (the forced-target rule), and so from `c4117db`'s in seven.
- **The review of the change** approved it; what it left is recorded as TODO 94.

After the "Reset reload" command and the owner's decisions on the phase 3 questions, on `6b0a6eb`:

- **Two gate runs failed first, each on a test of its own.** On `2a7cf31`, `targeting_scenario` `closest-first` and `toggle-off` failed together without CE: the first was proven to be a gap in the layout check (a rock on a cell that only the game's sight walk crosses) and the check was fixed in `20ee0ab`; the second is not explained (TODO 96; its trials now record both hostiles, `e3b4a06`). On `e3b4a06`, `reload_scenario save-load-mid-reload` failed without CE on a reload that ended one tick after the tick the test had read for the load; its rule now compares with the tick at the first look (`6b0a6eb`, TODO 98). No pass condition was widened and none of the three touches the mod's code.
- **The gate, run by the controller:** `run_phase4.sh` then printed `PHASE 4 GREEN` in 45 minutes; every case passed in every mode it declares, the new `reset-reload` among the 13 Standalone autoloader cases. Four cases passed on a second attempt after a setup error; one CE attempt of `modes_scenario aim-distance` launched nothing and passed on its one allowed retry; one known-flaky flip (`open_top front`) in the CE scenario regression.
- **The CE payload** is unchanged by these commits (hash `f39a46e6…4ade`): the command is in the Standalone payload only.
- **The review of the command** approved it; what it left is recorded as TODO 97.

