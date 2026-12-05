# Dual-mode phase 4: shared features on the kernel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Without Combat Extended, AMC's own turret features behave as they do with CE: barrel animation and muzzle origin, smoke, enclosed turrets, view transfer, the FCS requirement, prioritize closest, preserve ammo, spray discipline, cook-off, decals, nuclear effects, the status overlay, the fabricator's personality, settings, Muzzle Flash and SOS2 compatibility, fire and aim modes, and the direct/indirect mode swap. Each is proven by an automated scenario that passes in both modes.

**Architecture:** Research showed that most of these features already attach to methods the kernel has, so for them this phase is tests plus small fixes. The real build work is in the Standalone payload: the kernel turret gets its own target choice (`TryFindNewTarget`), the kernel verb gets a before-shot and an after-shot step, and prioritize closest, preserve ammo and spray discipline are wired to them by glue code under `Standalone/` that calls the decision classes already in `Shared/`. Fire and aim modes, warm-up and burst pacing are kernel-only. **The CE payload changes in exactly two places, both decided by the owner on 2026-12-05** (Task 6: the FCS range bonus, which never worked with CE, is replaced by a burst-cooldown bonus in both modes; Task 7: scattered sparks, dead in both modes, are fixed in both). Everything else leaves the CE payload byte-identical: the other edits needed in `Shared/` are written inside branches on the compile-time constant `Backend.IsCE`, which the compiler removes from the CE build.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref`, `Lib.Harmony` 3.0), RimWorld 1.7, RimTestHarness (C# mod + Node runner), bash and Node for dev scripts.

**Spec:** `docs/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. Read "Anti-goals", "Mechanic mapping" (the rows marked "Same": fire modes, mode swap, and the long row of AMC features), "Standalone kernel components" (Turret, Verbs, Fire modes), "Testing".

**Research (read the part your task names; do not re-derive it):**
- `docs/superpowers/research/2026-12-05-phase4-shared-feature-inventory.md` — **R-FEAT**: per feature, the files, how it attaches, which kernel members it uses and their state, what a test can see; every by-name lookup in `Shared/` (section A); vanilla patches that newly reach kernel turrets (B); the kernel's flow and hook points (C).
- `docs/superpowers/research/2026-12-05-phase4-ce-only-gameplay-port.md` — **R-PORT**: what each `BackendCE/` file does, which shared decision methods it calls, the kernel moment that corresponds, CE's fire and aim modes as observable behaviour, and a proposed cut.
- `docs/superpowers/research/2026-12-05-phase4-test-tooling.md` — **R-TEST**: harness inventory, what proves each feature headless, proposed harness additions N1–N7, existing scripts and their helpers, what a live probe saw in Standalone mode.
- Phase 3's plan, section "Outcome": `docs/superpowers/plans/2026-12-04-dual-mode-phase3-ammo-loop.md` (gate, retry rules, pinned numbers, differences from CE).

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

1. **A forced target is never changed or dropped by the new target choice.** With prioritize closest, spray discipline and preserve ammo on, a turret ordered onto a far target keeps firing at it while a nearer hostile stands in its cone. (Task 9: case `forced-target`.)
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
- `forced-target` (both modes; Review Focus 1): force A; every `launch` for 600 ticks targets A.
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
