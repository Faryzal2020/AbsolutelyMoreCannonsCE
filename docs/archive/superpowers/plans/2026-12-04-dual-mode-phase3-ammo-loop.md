# Dual-mode phase 3: the ammo loop — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Without Combat Extended, AMC's ammo works the way it plays with CE: colonists reload turrets from ammo items, the player switches ammo types, autoloaders feed turrets, ammo recipes are on the benches, traders sell ammo, and the Ammo Fabricator runs.

**Architecture:** Everything new is in the Standalone payload (`Source/AbsolutelyMoreCannons/Standalone/`) and in `Standalone/Defs` / `Standalone/Patches`, so the CE payload does not change. The kernel's magazine comp gains real loading and unloading; a job and a work giver (own def names) reload turrets and fill autoloaders; the turret itself asks its gunner or an adjacent autoloader for a reload; a small "ammo setup" pass at every play-data load reads the same `CE_AutoEnable*` tags CE reads and puts recipes on benches and ammo on sale. RimTestHarness gets the commands needed to drive and observe all of it in either mode.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref`, `Lib.Harmony` 3.0), RimWorld 1.7, RimTestHarness (C# mod + Node runner), bash and Node for dev scripts.

**Spec:** `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. Read "Anti-goals", "Mechanic mapping" (rows: ammo items/magazines/reload hauling/ammo switching; autoloaders; recipes and fabricator; trader stock and bench enabling), "Standalone kernel components" (Ammo, Autoloader), "Stand-in defs", "Testing".

**Research (read the part your task names; do not re-derive it):**
- `docs/archive/superpowers/research/2026-12-04-phase3-ce-ammo-loop-behaviour.md` — how CE's turret reload, ammo selection, autoloaders, ammo items, injector and recipes behave, as numbered observable facts with the names and numbers involved, plus 20 edge cases. Called **R-CE** below. It is the behaviour to reproduce, written without CE's code.
- `docs/archive/superpowers/research/2026-12-04-phase3-amc-ammo-inventory.md` — the kernel as it is, every shared file that touches ammo and the exact members it needs, the fabricator, AMC's XML for ammo, benches, test tooling gaps. Called **R-AMC**.
- Phase 2's plan, section "Outcome": `docs/archive/superpowers/plans/2026-12-04-dual-mode-phase2-standalone-foundation.md` (what phase 3 inherits, pinned numbers, deferred items).

**Paths:** `$RW` = the RimWorld install folder. `$AMC` = `$RW/Mods/AbsolutelyMoreCannonsCE`. `$RTH` = `$RW/Mods/RimTestHarness`. CE is the Workshop item `294100/2890901044`. Decompile with `~/.dotnet/tools/ilspycmd -t <Full.Type> <dll>`; the game assembly is `$RW/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll`.

**Branches:** AMC `feature/dual-mode-phase3` (from `testing`). Harness `feature/dual-mode-ammo-loop` (from `main`). Work in place; the game only loads mods from `Mods/`. Never push.

## Global Constraints

- **CE mode must not change.** After every AMC task: `bash Source/build.sh` passes, `Payload/CE/AbsolutelyMoreCannons.dll` is byte-identical to the previous commit unless the task's brief says it edits `Shared/`, and the CE regression comparison passes (`ce_regression.matrix.json` against the recorded baseline: 121 Harmony patches, 409 ThingDefs, same patch rows). A task that edits `Shared/` also runs the CE scenario comparison.
- **Never impersonate CE.** No type in a `CombatExtended` namespace in Standalone mode. New defs get AMC names (`AMC_…`); CE's def names are used only where AMC's shared XML or shared C# already refers to them.
- **Never copy CE code.** R-CE describes behaviour; write the code from it. CE's decompiled source may be read to learn a member's name, type and meaning, never pasted or paraphrased line by line. Stand-in **defs** reproduce CE's values; player-visible text (labels, descriptions, gizmo text, messages) is written fresh under AMC's own translation keys (`AMC_Standalone_…`, in `Common/Languages/English/Keyed/AMC_Keys.xml`).
- **No CE textures.** Every graphic or icon path used in Standalone mode exists under `Common/Textures` or in the base game.
- **Placeholder textures (owner's rule, 2026-12-04, all phases).** A texture that is needed but not drawn yet (every new gizmo icon in this phase) is a copy of `DevTools/placeholders/placeholder_x.png` (the base game's red X) saved under `Common/Textures/` at its **final path and final file name** (`UI/Buttons/AMC_<What>.png`, following the names already in that folder). Code refers to that name from the start, so the owner later replaces the image and nothing else. Add each placeholder's path to `DevTools/placeholders/placeholders.txt`. Do not point code at base-game icon paths as stand-ins.
- **One XML def set.** Nothing under `Common/Defs` or `Patches/` is edited. Standalone-only XML goes in `Standalone/Defs` and `Standalone/Patches`.
- **Kernel names match CE's where anything outside the kernel reads them** (shared code by name, the harness, saves' field names do not matter): `Building_TurretGunCE.isReloading` (public bool field), `CompAmmoUser.LoadAmmo(Thing ammo = null, bool emptyMag = false)`, `TryUnload`, `CurMagCount`, `MagSize`, `CurrentAmmo`, `SelectedAmmo`, `CurAmmoSet`, `ResetAmmoCount`, and the non-public field `currentAmmoInt` declared on `CompAmmoUser` itself (R-AMC 2b lists every reader and the member kind it expects).
- **CE settings are taken at their defaults:** ammo system on, realistic cook-off on, generic ammo off, right-click ammo select on. No setting for them is added.
- **Reload and play-data rules from phases 1–2:** mod constructors and class constructors run once per process, but the game can reload play data in-process (language change) and builds new def objects when it does; anything that modifies defs must run again after every play-data load. Mod code can run off the main thread during loading.
- **Tracked DLLs, reproducible builds, pinned numbers.** A task that changes C# commits the rebuilt DLL(s). A task that adds defs or Harmony patches updates the pinned numbers in `DevTools/dualmode/phase2.matrix.json` in the same commit and says which and why.
- **Non-blocking problems** found along the way go into `docs/TODO.md` (what was seen, evidence, date) and are not fixed now.
- **Known flaky checks:** `open_top` cases `front` and `rear` in the CE scenario comparison (tolerated by the gate, nothing else is); CE's intermittent no-shot stall in CE-mode firing runs (retried as `run_phase2.sh` step 6 does).
- **Commits** end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

Conditions the spec implies that are easy to miss; each has a test in the task named.

1. **A reload interrupted at any point** (pawn downed, ammo forbidden or destroyed, turret destroyed, save and load in the middle) leaves no turret stuck in "reloading", no lost rounds beyond what R-CE says is lost, and no reservation left behind. (Task 4: cases `interrupted-reload`, `save-load-mid-reload`.)
2. **Switching ammo type never destroys rounds**: the old rounds come out as an item stack of the right def and count; and a turret whose selected type is not on the map keeps what it has. (Task 5: cases `switch-ammo`, `switch-no-stock`.)
3. **An autoloader never gives a turret ammo its ammo set does not contain**, with "replace" on or off, including for an adjacent turret of another calibre. (Task 6: case `wrong-calibre`.)
4. **After an in-process play-data reload** the benches still offer the ammo recipes and ammo is still tradeable: the setup pass must run again on the new def objects, exactly once per load, with no duplicate recipe entries. (Task 7: matrix case `standalone-reload`.)
5. **Nothing in this phase reaches CE mode or a refused load**: the new work givers, jobs, patches and the setup pass exist only when the Standalone payload is loaded. (Task 7: matrix cases `ce-right-order` and `no-ce-no-switch` pin their def and patch counts.)

---

## File structure

```
Source/AbsolutelyMoreCannons/Standalone/
  Ammo/Magazine.cs                 pure magazine arithmetic (no game types)
  Comps/CompAmmoUser.cs            magazine comp: load, unload, selection
  Comps/CompAmmoListUser.cs        autoloader's comp: several ammo sets
  Things/Building_TurretGunCE.cs   reload requests, isReloading, gizmos
  Things/Building_AutoloaderCE.cs  feeding cycle, gizmos, drawing
  Things/AmmoThing.cs              inspect text
  Reload/ReloadUtility.cs          who may reload what, ammo search
  Reload/JobDriver_ReloadTurret.cs, JobDriver_ReloadAutoLoader.cs
  Reload/WorkGiver_ReloadTurrets.cs, WorkGiver_ReloadAutoLoader.cs
  UI/AmmoGizmos.cs                 status readout, reload command, ammo menu
  Setup/AmmoSetup.cs               recipes onto benches, tradeability, ammo descriptions
  Setup/AmmoSetupRules.cs          pure tag rules (no game types)
Source/AMC.Kernel.Tests/           console tests linking Magazine.cs and AmmoSetupRules.cs
Standalone/Defs/StandIns/Jobs_Reload.xml         JobDefs, WorkGiverDefs (AMC names)
Standalone/Defs/StandIns/Recipes_StandInAmmo.xml recipes for the 8 stand-in cartridges
Standalone/Patches/TraderStock.xml               ammo stock on base-game traders
DevTools/dualmode/reload_scenario.mjs, autoloader_scenario.mjs, crafting_scenario.mjs, fabricator_scenario.mjs
DevTools/dualmode/phase3.matrix.json, run_phase3.sh
Source/Tools/AmcBuildTools/CheckTextures.cs
```

---

### Task 0: Branches and starting point

**Files:**
- Commit (AMC): `docs/archive/superpowers/research/2026-12-04-phase3-*.md`, this plan.
- Create (harness): branch `feature/dual-mode-ammo-loop` from `main`.

- [ ] **Step 1:** In `$AMC`, on `feature/dual-mode-phase3`, confirm the only untracked files are the two research files and this plan; commit them: `docs: phase 3 plan and research`.
- [ ] **Step 2:** In `$RTH`: `git checkout -b feature/dual-mode-ammo-loop` from a clean `main`.
- [ ] **Step 3:** `bash $AMC/DevTools/dualmode/run_phase2.sh` in the background (about 25 minutes). Expected: `PHASE 2 GREEN`. If it fails before any change for a reason other than a CE stall that also fails on rerun, stop and report.

---

### Task 1 (harness): reload, ammo and autoloader commands; `reload` events without CE

**Files:**
- Modify: `$RTH/Source/RimTestHarness/TurretCommands.cs`, `Telemetry/VanillaProbe.cs`, `Telemetry/ProbeHooks.cs`, `Commands.cs` (thing summary), `README.md`
- Test: `$RTH/runner/tests/ammo_commands.mjs`
- Rebuild and commit `$RTH/Assemblies/RimTestHarness.dll`.

**Interfaces:**
- Consumes (backend contract, CE has it, the kernel gets it in Tasks 3–6): on the ammo comp `SelectedAmmo` (settable), `CurMagCount` (settable), `LoadAmmo(Thing, bool)`; on the turret `isReloading`; on an autoloader's comp `SelectedAmmoSet` (settable); on a building of type `Building_AutoloaderCE` a member `CompAmmoUser` (CE: field) or a comp assignable to the backend's `CompAmmoUser`; optional `shouldReplaceAmmo` (bool field) on the autoloader.
- Produces:
  - `query_things` adds the `ammo{…}` block for **any thing that has an ammo comp** of the backend (turret via its gun, autoloader via its own comp), and for an autoloader `autoloader{isReloading, targetTurretId, shouldReplaceAmmo, ticksToComplete}` (each only when the member exists).
  - `turret_ammo {id[, ammoDef][, count]}` also accepts an autoloader id; `count` (optional) sets the magazine to that number of rounds instead of full (0 empties it).
  - `turret_select_ammo {id, ammoDef}`: sets `SelectedAmmo` only (no refill, no unload). Refuses an ammo that is not in the comp's current ammo set, with the set's ammo names in the error.
  - `autoloader_set {id[, replace][, ammoSet]}`: sets the replace toggle and/or the selected ammo set, when the backend has those members; `ok:false` naming the missing member otherwise.
  - Telemetry: in a no-CE game the `reload` event is recorded from a postfix on the kernel's `CompAmmoUser.LoadAmmo(Thing, bool)`, resolved by name and installed late like the mode-swap hook, with the same fields the CE probe writes (R-AMC section 6: id = turret holding the gun, or the thing holding the comp; f1 = magazine after; detail = `ammoDef|gun=gunDef`). Turret samples' flag bit 8 (reloading) is read from `isReloading` in both modes.
- All existing response fields and CE-mode behaviour stay as they are.

- [ ] **Step 1: Write the failing test** `tests/ammo_commands.mjs` (CE mode: Core, Harmony, CE, AMC, Harness; quicktest; `playing`): spawn `Turret_U20mmFlak38_Base` and `AMC_Autoloader_Small` on clear cells;
  - `turret_ammo {id:turret, count:5}` → `ammo.magCount === 5`; `turret_ammo {id:turret, count:0}` → 0.
  - `turret_select_ammo` with the second ammo of the turret's set → `ammo.selectedAmmo` is it and `ammo.currentAmmo` is unchanged; with an ammo of another set → `ok:false` listing the set.
  - `query_things {id:autoloader}` has an `ammo` block with `magSize === 6000` and an `autoloader` block; `turret_ammo {id:autoloader, count:100}` → `ammo.magCount === 100`; `autoloader_set {id, replace:true}` → `autoloader.shouldReplaceAmmo === true`.
  - `telemetry_start`; spawn a stack of the turret's selected ammo next to it and a colonist; tick until `events {type:"reload"}` has a row with `id` = the turret (up to 6000 ticks); the row's `f1` equals the turret's `ammo.magCount`.
- [ ] **Step 2:** Run it. Expected: FAIL (`count` ignored or `turret_select_ammo` unknown).
- [ ] **Step 3:** Implement. Member access stays tolerant (exists-checks, as in `TurretCommands`).
- [ ] **Step 4:** Rebuild; the test passes; `node tests/turret_commands.mjs` and `node tests/vanilla_probe.mjs` still pass; the CE regression comparison and the CE scenario comparison pass ("Known flaky checks" rule).
- [ ] **Step 5:** README rows. Commit: `feat: ammo selection, partial magazines, autoloaders and reload events for either backend`.

---

### Task 2 (harness): gizmos, work priorities, benches and traders

**Files:**
- Create: `$RTH/Source/RimTestHarness/UiCommands.cs`, `EconomyCommands.cs`
- Modify: `Commands.cs` (register), `README.md`
- Test: `$RTH/runner/tests/ui_economy_commands.mjs`
- Rebuild and commit the DLL.

**Interfaces:**
- Produces:
  - `gizmos {id}` → `{count, gizmos:[{index, type, label, desc, disabled, disabledReason}]}`: the thing's `GetGizmos()` as the player would see them (selected, player faction rules applied by the thing itself); `label`/`desc` empty for gizmos that are not `Command`s.
  - `gizmo_click {id, index | label}` → `{clicked, type, floatMenu:[option labels]}`: invokes the command (`ProcessInput` with a left-click event); if it opened a `FloatMenu`, returns its option labels. `gizmo_option {label}` chooses an option of the open float menu (reuse the existing `choose_option` code path if it already does this for float menus; then document that instead of adding a command).
  - `work_priority {pawnId, workType, priority}` → sets a colonist's priority for a `WorkTypeDef` (0 disables), enabling manual priorities if needed; returns the pawn's priorities for that type.
  - `bench_recipes {id | defName}` → `{count, recipes:[defNames, sorted]}`: the bench def's `AllRecipes`.
  - `add_bill {id, recipe[, count=1]}` → `{bills:[{recipe, repeatCount}]}`; `bills {id}` lists them with `repeatCount` and whether a pawn is working on each.
  - `trader_stock {traderKind[, seed]}` → `{count, things:[{def, count}]}`: the stock a new trader of that `TraderKindDef` would generate (use the game's own generation for a trader kind; a fixed `seed` makes it repeatable); and `trader_will_trade {traderKind, defName}` → `{willTrade}`.
  - `def_dump` prints a `ThingFilter` as `{ "$class": "Verse.ThingFilter", "allowed": [sorted defNames] }` (its allowed thing defs; today it prints no content, `docs/TODO.md` 16), so scripts can read a recipe's ingredients and compare them between modes.
- No AMC or CE type is referenced.

- [ ] **Step 1: Write the failing test** `tests/ui_economy_commands.mjs` (Core, Harmony, Harness; quicktest; `playing`):
  - `gizmos` of a colonist lists a `Command_Toggle` with a non-empty label (the draft toggle); `gizmo_click` on it makes `query_things` report `pawn.drafted === true`. `gizmos` of a spawned `HydroponicsBasin` lists a command that opens a float menu (the plant chooser); `gizmo_click` on it returns `floatMenu` with at least two option labels, and `gizmo_option` with one of them returns `ok:true`.
  - `def_dump {defName:"Make_ComponentIndustrial", type:"RecipeDef", depth:6}` shows each ingredient's filter as a sorted list of allowed def names containing `Steel` (see the next item).
  - `work_priority {pawnId, workType:"Hauling", priority:1}` returns priority 1; with 0 returns 0.
  - `bench_recipes {defName:"TableMachining"}` contains `Make_ComponentIndustrial`; spawn a `TableMachining`, `add_bill {id, recipe:"Make_ComponentIndustrial", count:2}` → `bills` lists it with `repeatCount` 2.
  - `trader_stock {traderKind:"Orbital_BulkGoods", seed:1}` returns `count > 0` and the same list on a second call with the same seed; `trader_will_trade {traderKind:"Orbital_BulkGoods", defName:"Steel"}` is true.
- [ ] **Step 2:** Run it. Expected: FAIL (unknown command `gizmos`).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rebuild; the test passes; `node tests/mod_commands.mjs` still passes.
- [ ] **Step 5:** README rows. Commit: `feat: gizmo, work priority, bench and trader commands`.

---

### Task 3 (AMC): the magazine — loading, unloading, selection, first spawn, deconstruction

**Files:**
- Create: `Standalone/Ammo/Magazine.cs`, `Source/AMC.Kernel.Tests/AMC.Kernel.Tests.csproj` + `Program.cs`
- Modify: `Standalone/Comps/CompAmmoUser.cs`, `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Data/CompProperties.cs`
- Modify: `DevTools/dualmode/standalone_fire.mjs` (the `save-load` case loads a non-default ammo)

**Interfaces:**
- Produces (pure, `AbsolutelyMoreCannons.Standalone`, no game types):
  ```csharp
  public readonly struct LoadResult { public readonly int NewCount, TakenFromStack, Unloaded; }
  public static class Magazine
  {
      // Rounds missing to a full magazine of `selectedIsLoaded ? same type : a different type`.
      public static int MissingToFull(int magSize, int curCount, bool selectedIsLoaded);
      // Loading `stackCount` rounds: when the type differs, the whole old content is unloaded first.
      // Takes min(stackCount, room). NewCount never exceeds magSize, never below 0.
      public static LoadResult Load(int magSize, int curCount, int stackCount, bool sameType);
  }
  ```
- Produces (`CompAmmoUser`): `Building_TurretGunCE turret` (set by the turret that owns the gun; null for an autoloader's own comp); `bool EmptyMagazine`, `bool FullMagazine` (full **and** loaded type is the selected type), `int MissingToFullMagazine`, `float ReloadTime` (props `reloadTime`, minimum 0.01); `SelectedAmmo` set records the choice only; `bool LoadAmmo(Thing ammo = null, bool emptyMag = false)`: consumes rounds from the stack into the magazine by `Magazine.Load` (a type change unloads first), sets `CurrentAmmo`, destroys or shrinks the stack, returns false and changes nothing when `ammo` is not an ammo of `CurAmmoSet`; with `ammo == null` and no ammo set it fills the magazine; `bool TryUnload(out Thing droppedStack, bool forbid = false)`: drops the loaded rounds as one item stack of `CurrentAmmo` near the holder's position and sets the count to 0; false when empty or the holder is not spawned; magazine state saved and loaded.
- Produces (`Building_TurretGunCE`): `public bool isReloading` (saved); the gun comp's `turret` set whenever the gun is made or loaded; **first spawn:** a turret that is not the player's, or is not on a player home map, gets one full magazine the first time it spawns (saved flag); **deconstruction** drops the magazine as an item stack; destruction and minifying keep the rules of R-CE 1.17.
- Produces (`CompProperties_AmmoUser`): `bool reloadOneAtATime` (data only; no AMC def sets it).

- [ ] **Step 1: Write the failing unit tests** in `AMC.Kernel.Tests` (prints `ALL PASS` or exits 1), for `Magazine`: `MissingToFull(10, 4, true) == 6`; `(10, 4, false) == 10`; `(10, 10, true) == 0`; `(0, 0, true) == 0`; `Load(10, 4, 3, true)` → NewCount 7, Taken 3, Unloaded 0; `Load(10, 4, 20, true)` → 10, 6, 0; `Load(10, 4, 3, false)` → 3, 3, 4; `Load(10, 4, 20, false)` → 10, 10, 4; `Load(10, 10, 5, true)` → 10, 0, 0; `Load(10, 0, 0, true)` → 0, 0, 0; negative inputs are treated as 0.
- [ ] **Step 2:** `dotnet run --project Source/AMC.Kernel.Tests`. Expected: FAIL to compile.
- [ ] **Step 3:** Implement `Magazine`; tests `ALL PASS`.
- [ ] **Step 4: Write the failing scenario checks** by extending `standalone_fire.mjs`: `save-load` first loads the **second** ammo of the set with `turret_ammo {ammoDef}` and requires `currentAmmo` to be that after loading; new case `magazine-rules` (Standalone game): a player turret on the home map spawns with `magCount 0`; a turret spawned for a hostile faction spawns full; `turret_ammo {count:7}` then deconstructing the turret (harness `debug_action` or a `destroy` command with mode deconstruct if one exists; otherwise say what you used) leaves an item stack of 7 of the loaded ammo next to where it stood. Run: FAIL.
- [ ] **Step 5:** Implement the comp and turret members. All `standalone_fire.mjs` cases pass in Standalone mode; `fire` still passes in CE mode.
- [ ] **Step 6:** `bash Source/build.sh`; CE DLL byte-identical; phase 2 matrix passes (pins unchanged). Add `AMC.Kernel.Tests` to the gate's unit-test step in `run_phase2.sh`. Commit: `feat: Standalone magazine loads and unloads rounds`.

---

### Task 4 (AMC): colonists reload turrets

**Files:**
- Create: `Standalone/Reload/ReloadUtility.cs`, `JobDriver_ReloadTurret.cs`, `WorkGiver_ReloadTurrets.cs`, `Standalone/Defs/StandIns/Jobs_Reload.xml`, `DevTools/dualmode/reload_scenario.mjs`
- Modify: `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Defs/StandIns/Stats.xml` (`ReloadSpeed`), `Common/Languages/English/Keyed/AMC_Keys.xml`, `DevTools/dualmode/phase2.matrix.json` (pins)

**Interfaces:**
- Consumes: Task 3's comp members; harness `turret_ammo {count}`, `turret_select_ammo`, `work_priority`, `query_things` (`pawn.curJob`, `turret.ammo`, `turret.isReloading`), `events {type:"reload"}`.
- Produces (defs, Standalone only): JobDef `AMC_ReloadTurret` (driver `AbsolutelyMoreCannons.Standalone.JobDriver_ReloadTurret`); WorkGiverDef `AMC_ReloadTurrets` (work type `Hauling`, `priorityInType` 105, requires Manipulation, giver `…Standalone.WorkGiver_ReloadTurrets`). `ReloadSpeed` stand-in gains CE's Shooting-skill factors, Manipulation weight and post-process curve (R-CE 1.9 gives the values; they are vanilla `StatDef` fields).
- Produces (behaviour, from R-CE section 1; item numbers in brackets):
  - **Who and when.** Any colonist doing Hauling reloads any player turret whose magazine is not full, where "not full" includes "selected type differs from loaded type" [1.4, 1.6]. A manned turret, every 300 ticks while not reloading, orders its gunner to reload when the magazine is empty and at least 5 seconds have passed since its last burst; when a burst ends with an empty magazine it orders the reload at once [1.4, 1.5]. The gunner returns to manning afterwards.
  - **Refusals** [1.6]: turret already reloading, turret burning, turret forbidden, not reservable, pawn without Manipulation, no usable ammo. Each has a fail reason shown on right-click (own keys).
  - **Ammo search** [1.7]: nearest reachable, unforbidden, unburning, reservable stack of the **selected** ammo def only, whole map.
  - **The job** [1.8, 1.10, 1.12]: reserve turret and `min(stack, MissingToFullMagazine)` rounds; carry them; stand on the turret's interaction cell (the turret's own cell when it has none); wait `ceil(ReloadTime seconds in ticks / pawn ReloadSpeed)` with a progress bar on the turret; `isReloading` is true exactly during the wait and is cleared when the job ends for any reason; then `LoadAmmo`, and the gun def's `soundInteract` plays. Unpowered turrets can be reloaded [1.14].
  - **Interruption** [1.13]: the job ends without loading; the magazine is as it was, except that a type switch that had started has already unloaded the old rounds.
- Not built (decision 5 below): the reload-threshold slider, NPC pawns reloading turrets, pawn-inventory ammo.

- [ ] **Step 1: Write the failing scenario** `reload_scenario.mjs --port=<n> --case=<name>` (one JSON line; exit 0 pass, 1 fail, 2 setup error; works against a game of either mode and reports `backend`), cases:
  - `hauler-reloads`: unmanned player turret `Turret_U20mmFlak38_Base`, empty; a stack of its selected ammo 8 cells away; one colonist with Hauling priority 1. Within 6000 ticks: a `reload` event for the turret, `magCount === min(stack, magSize)`, the stack shrank by that amount, the pawn's job went through the reload job (job def name contains `Reload`), `isReloading` was seen true and is false at the end, no new errors.
  - `gunner-reloads`: manned `Turret_20mmFlak38_Base` (`man_turret`), `turret_ammo {count:0}`, ammo stack nearby, no other colonist. Within 3000 ticks the gunner reloads it and is manning again (`CompMannable` manned).
  - `top-up`: unmanned turret with `count` = half its magazine and a stack nearby: a hauler fills it to full.
  - `forbidden-ammo`: the only stack is forbidden: no reload within 2000 ticks, no errors; unforbid it: reload happens.
  - `interrupted-reload`: start `hauler-reloads`, and when `isReloading` is first seen true, down the pawn (harness damage/down command; say which): `isReloading` becomes false within 60 ticks, the magazine count is unchanged, and a second colonist then completes the reload (no reservation left behind).
  - `save-load-mid-reload`: when `isReloading` is first seen true, `save_game` then `load_save`: the reload completes after loading, no errors logged during save or load.
  - `two-colonists`: two haulers, one turret, one stack: exactly one `reload` event per magazine fill and no errors.
  Run against a Standalone game. Expected: FAIL (`hauler-reloads`: no reload event).
- [ ] **Step 2:** Implement defs, utility, job driver, work giver, the turret's reload requests, the stat values, the keys.
- [ ] **Step 3:** All seven cases pass in Standalone mode. Run all seven in a CE-mode game: they must pass there too, which shows the scenario describes CE's behaviour. If a case fails in CE mode because R-CE described CE wrongly, correct the expectation to what CE does, change the kernel to match, and record the correction in your report.
- [ ] **Step 4:** `bash Source/build.sh` (CE DLL byte-identical); phase 2 matrix with updated pins (new JobDef and WorkGiverDef are not ThingDefs; say which pins moved, if any); `turret_smoke.mjs` in Standalone still 56/56.
- [ ] **Step 5:** Commit: `feat: colonists reload Standalone turrets`.

---

### Task 5 (AMC): ammo selection and status on the turret

**Files:**
- Create: `Standalone/UI/AmmoGizmos.cs`
- Modify: `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Comps/CompAmmoUser.cs`, `Standalone/Things/AmmoThing.cs`, `Common/Languages/English/Keyed/AMC_Keys.xml`, `DevTools/dualmode/reload_scenario.mjs`

**Interfaces:**
- Consumes: harness `gizmos`, `gizmo_click`, `gizmo_option`, `turret_select_ammo`.
- Produces (behaviour, from R-CE section 2):
  - A player turret that uses ammo shows: a **status readout** (title = the loaded ammo's category label, or the gun's label when empty; a bar and text `N / M`) [2.2, without the draggable threshold]; a **reload command** whose icon is the selected ammo's icon [2.3]. On a turret that is manned right now, clicking it orders the gunner to reload and its menu (right-click, and the only action when the turret is not manned or cannot be manned) lists one entry per ammo category of the set, every type in the set whether or not any is on the map, plus "unload" when the turret is manned and holds rounds [2.4, 2.5]. Non-player turrets show them only in dev mode. God mode adds "set ammo to 0" and "set ammo to max" [2.8].
  - **Choosing a type only records the selection** [2.6]; the swap happens on the next reload, which unloads the old rounds as a stack at the turret (Task 3's `LoadAmmo`), and haulers treat the turret as not full until then (Task 4).
  - The inspect string shows a "reloading" line while `isReloading` [2.7], keeps phase 2's magazine line, and the ammo item's inspect string names a gun that uses it [4.2].
  - A config check at startup logs one warning per ammo set in which two ammo types share a category (the menu is per category) [2, "What AMC's XML sets"].
- Icons: base-game textures only. Texts: AMC's keys.

- [ ] **Step 1: Write the failing scenario cases** in `reload_scenario.mjs`:
  - `gizmos-present` (Standalone only, asserts on AMC's own labels through their translation keys' English text read from `AMC_Keys.xml`): a player ammo turret has the status readout and the reload command; `gizmo_click` on the reload command of an unmanned turret returns a float menu with one option per ammo category of its set; a hostile turret shows neither without dev mode.
  - `switch-ammo` (both modes; uses `turret_select_ammo`, and in Standalone additionally does the same through `gizmo_click` + `gizmo_option` in a second run): unmanned turret loaded with N rounds of type A, select type B with a stack of B nearby and a hauler: afterwards `currentAmmo === B`, the magazine holds B, and an item stack of exactly N rounds of A lies within 2 cells of the turret; no rounds destroyed.
  - `switch-no-stock`: select type B with no B on the map: after 2000 ticks the turret still holds its N rounds of A, `selectedAmmo === B`, no errors.
  - `unload` (Standalone): manned turret with rounds: choosing "unload" empties it and drops the stack.
  Run in Standalone. Expected: FAIL (`gizmos-present`).
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** All cases pass in Standalone; `switch-ammo` and `switch-no-stock` pass in CE mode (same correction rule as Task 4 Step 3).
- [ ] **Step 4:** `bash Source/build.sh`; CE DLL byte-identical; phase 2 matrix passes. Commit: `feat: ammo selection and magazine status on Standalone turrets`.

---

### Task 6 (AMC): autoloaders

**Files:**
- Create: `Standalone/Reload/JobDriver_ReloadAutoLoader.cs`, `WorkGiver_ReloadAutoLoader.cs`, `DevTools/dualmode/autoloader_scenario.mjs`
- Modify: `Standalone/Things/Building_AutoloaderCE.cs`, `Standalone/Comps/CompAmmoListUser.cs`, `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Data/DefExtensions.cs`, `Standalone/Defs/StandIns/Jobs_Reload.xml`, `Common/Languages/English/Keyed/AMC_Keys.xml`

**Interfaces:**
- Consumes: Tasks 3–5; harness `turret_ammo` on an autoloader, `autoloader_set`, `query_things` (`autoloader{…}`), `power`.
- Produces (defs): JobDef `AMC_ReloadAutoLoader`; WorkGiverDef `AMC_ReloadAutoLoader` (Hauling, `priorityInType` 106).
- Produces (`CompAmmoListUser : CompAmmoUser`): `IEnumerable<AmmoSetDef> UsableAmmoSets` (the props' `ammoSet` then `additionalAmmoSets`, no duplicates; `similarTo` is ignored); `AmmoSetDef SelectedAmmoSet` (saved; default the first); `CurAmmoSet` is the selected set. Changing the set drops the current contents and selects the same category in the new set, else its first type [R-CE 3.9].
- Produces (`Building_AutoloaderCE`; members named as in the "Kernel names" constraint and Task 1's contract): `CompAmmoUser CompAmmoUser`, `bool shouldReplaceAmmo`, `bool isReloading`, `Building_Turret TargetTurret`, `int ticksToComplete`; all saved.
- Produces (behaviour, from R-CE section 3; item numbers in brackets):
  - **Association:** any turret adjacent to the autoloader's footprint, diagonals included; no facing rule [3.1].
  - **When it feeds:** the turret asks every 300 ticks while it is not manned and not aiming, and when it runs out; a manned turret's reload request tries the autoloader before its gunner [3.1, 3.4, 1.5]. Accepted when: turret spawned and not forbidden, turret not already reloading, autoloader idle, not empty and powered; the turret is not full; the autoloader's loaded type is the turret's selected and loaded type [3.2]. With **replace** on, a turret holding or selecting another type **of the same ammo set** is switched to the autoloader's type; a turret whose ammo set does not contain the autoloader's type is never touched (CE's overwrite quirk in 3.2 is not reproduced).
  - **The cycle:** `ticksToComplete = ceil(turret ReloadTime in ticks / autoloader ReloadSpeed stat)`; the turret's `isReloading` is set for the duration; while powered it counts down, plays the extension's `reloadingSustainer`, and draws a fill bar above the autoloader; at zero it plays `reloadCompleteSound`, unloads the turret first if the type changes, moves `min(autoloader count, turret missing)` rounds, clears the flag, and looks for the next adjacent turret [3.3]. Unpowered: the countdown pauses and the turret stays in "reloading" until power returns; if the turret despawns or becomes forbidden, or the autoloader empties, the cycle is abandoned and the flag cleared [3.6].
  - **Filling it:** colonists doing Hauling bring the selected type; job: carry `min(stack, missing)`, a different type already inside is dropped first, wait `ceil(autoloader reloadTime in ticks / pawn ReloadSpeed)`, load [3.8]. Not while it is feeding a turret.
  - **Player controls** [3.9]: status readout; ammo-type menu; "select ammo set" (menu of the usable sets); "unload contents" and "reload turrets" when not empty (the latter with a reject message when it cannot); the replace toggle; god-mode set-to-0 / set-to-max. Inspect lines for time left while feeding and the replace state [3.10].
  - **Removal:** on despawn the contents drop as one stack; an abandoned cycle clears the turret's flag [3.12]. (CE's extra damage to the dropped stack when destroyed belongs to ammo cook-off, phase 5.)
  - Graphics: the extension's full/half/empty graphics by fill level (above 75% full, 0 empty) [3.11].

- [ ] **Step 1: Write the failing scenario** `autoloader_scenario.mjs` (same conventions as `reload_scenario.mjs`), cases:
  - `feeds`: powered `AMC_Autoloader_Small` loaded (harness) with 200 rounds of the selected type of an adjacent empty `Turret_U20mmFlak38_Base`: within `ceil(reloadTime·60 / 5) + 400` ticks the turret is full, the autoloader's count dropped by the magazine size, a `reload` event names the turret, `turret.isReloading` was seen true and ends false.
  - `colonist-fills`: empty autoloader, a stack of its selected ammo, a hauler: the autoloader's count rises by the stack carried.
  - `diagonal`: the turret touches only a corner of the autoloader: still fed.
  - `wrong-type`: turret selects type B, autoloader holds type A of the same set, replace off: no feed in 1500 ticks; replace on: the turret ends with A and its B rounds (if any) lie on the ground.
  - `wrong-calibre`: adjacent turret of another ammo set, replace on: after 1500 ticks the turret's `selectedAmmo`, `currentAmmo` and count are unchanged and no error is logged.
  - `power-loss`: cut the autoloader's power mid-cycle (`power` command): `ticksToComplete` stops falling and the turret stays `isReloading`; restore power: the cycle completes.
  - `deconstruct`: a loaded autoloader is deconstructed: one stack with its whole count remains; an adjacent turret that was mid-cycle is no longer `isReloading`.
  - `save-load-mid-cycle`: save and load mid-cycle: it completes after loading, no errors.
  - `gizmos` (Standalone): the six controls are present with AMC's labels; "select ammo set" lists as many options as the def has usable sets (13 for the Small one).
  Run in Standalone. Expected: FAIL (`feeds`).
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** All cases pass in Standalone. Cases `feeds`, `colonist-fills`, `diagonal`, `wrong-type`, `power-loss`, `deconstruct`, `save-load-mid-cycle` also pass in CE mode (correction rule as in Task 4 Step 3). `wrong-calibre` in CE mode is expected to show CE's quirk; run it, record what CE does, and do not make the kernel copy it.
- [ ] **Step 4:** `bash Source/build.sh`; CE DLL byte-identical; phase 2 matrix (pins updated if defs were added); `turret_smoke.mjs` Standalone 56/56. Commit: `feat: Standalone autoloaders`.

---

### Task 7 (AMC): recipes on benches, ammo at traders, stand-in recipes

**Files:**
- Create: `Standalone/Setup/AmmoSetupRules.cs`, `Standalone/Setup/AmmoSetup.cs`, `Standalone/Defs/StandIns/Recipes_StandInAmmo.xml`, `Standalone/Patches/TraderStock.xml`, `DevTools/dualmode/phase3.matrix.json`, `DevTools/dualmode/crafting_scenario.mjs`
- Modify: `Source/AMC.Kernel.Tests/Program.cs`, `Standalone/StandaloneBootstrap.cs` (or wherever the pass is hooked), `DevTools/dualmode/phase2.matrix.json` (pins), `DevTools/dualmode/def_parity.mjs` / `parity.ignore.json` if the new probes need it

**Interfaces:**
- Consumes: harness `bench_recipes`, `add_bill`, `bills`, `trader_stock`, `trader_will_trade`, `def_dump` (recipe ingredients through the `ThingFilter` dump of Task 2), `reload_playdata`.
- Produces (pure, unit-tested, no game types):
  ```csharp
  public static class AmmoSetupRules
  {
      public const string InjectorTag = "CE_AmmoInjector";
      public const string TradeTag = "CE_AutoEnableTrade";              // exact tag -> "All"; "CE_AutoEnableTrade_<Level>" -> that level
      public const string CraftTag = "CE_AutoEnableCrafting";           // exact tag -> the default benches; "CE_AutoEnableCrafting_<bench>" -> that bench
      public static readonly string[] DefaultBenches = { "CNCmachine", "TableMachining" };  // stands in for CE's AmmoBench (decision 2)
      public static string RecipeNameFor(string ammoDefName);           // "Make" + ammoDefName
      public static IReadOnlyList<string> BenchesFor(IEnumerable<string> tradeTags);        // distinct, in tag order
      public static string TradeabilityFor(IEnumerable<string> tradeTags);                   // null when no trade tag; "All"; or the suffix
  }
  ```
- Produces (`AmmoSetup.Run()`, Standalone payload): for every ammo def that some weapon's ammo set contains (R-CE 5.1–5.2): set tradeability from its tags; find its recipe by name and add each bench from `BenchesFor` that exists to the recipe's `recipeUsers` (no duplicates) so the bench offers it; append the ammo category's label and description and a "used by" line with the guns that use it to the ammo's description [R-CE 4.3]. A missing recipe or bench is logged once per def as an error naming it. It runs once after **every** play-data load (hook a point the game reaches on each load, not a class constructor), never off the main thread, and is idempotent.
- Produces (`Recipes_StandInAmmo.xml`): the eight recipes `MakeAmmo_20x102mmNATO_{AP,HE,Incendiary,Sabot}` and `MakeAmmo_30x173mmNATO_*` with CE's values (R-AMC section 4 "Stand-in defs" has them), FSX and Prometheum written as Chemfuel at the same counts, own labels.
- Produces (`TraderStock.xml`): for the base-game `TraderKindDef`s CE patches (R-CE 5.6 table), one `StockGenerator_Tag` each for `CE_MediumAmmo` and `CE_HeavyAmmo` with CE's count and def-count ranges and price setting. Vanilla class names only; xpaths select those trader defs by `defName`. If the eight stand-in cartridges carry neither tag, traders do not stock them in Standalone mode: say so in the report and in the Outcome.
- Produces (`phase3.matrix.json`): the phase 2 cases plus probes: `bench_recipes` for `CNCmachine` and `TableMachining` in `standalone-load`, `standalone-reload` (after `reload_playdata`) and `ce-right-order`; `def_dump` of three ammo defs' `tradeability`; `trader_stock`/`trader_will_trade` for `Orbital_CombatSupplier`. Expectations: in Standalone both benches list all 64 `MakeAmmo_*` recipes (56 AMC + 8 stand-in) before and after the reload, with no name twice; `trader_will_trade` is true for `Ammo_152mm2A65_HE`; no setup error lines; `no-ce-no-switch` and `ce-right-order` keep their pinned def and patch counts.

- [ ] **Step 1: Write the failing unit tests** for `AmmoSetupRules`: `RecipeNameFor("Ammo_20x138mm_AP") == "MakeAmmo_20x138mm_AP"`; `BenchesFor(["CE_AmmoInjector","CE_MediumAmmo","CE_AutoEnableTrade","CE_AutoEnableCrafting_CNCmachine","CE_AutoEnableCrafting_TableMachining"])` → `["CNCmachine","TableMachining"]`; `BenchesFor(["CE_AutoEnableCrafting"])` → the default benches; with both the plain tag and a bench tag naming a default bench → no duplicate; `BenchesFor([])` and `BenchesFor(null)` → empty; `TradeabilityFor(["CE_AutoEnableTrade"]) == "All"`; `(["CE_AutoEnableTrade_Sellable"]) == "Sellable"`; `(["CE_MediumAmmo"]) == null`; a tag `CE_AutoEnableCraftingX` (no underscore) is not a crafting tag. Run: FAIL to compile.
- [ ] **Step 2:** Implement the rules; `ALL PASS`.
- [ ] **Step 3: Write the failing matrix** `phase3.matrix.json` and the scenario `crafting_scenario.mjs`, cases: `bench-bill` (spawn `TableMachining` with power, the recipe's ingredients nearby, a colonist with Crafting skill 10 and the research finished (harness research/debug command; say which); `add_bill {recipe:"MakeAmmo_20x138mm_AP"}`; the ingredients to spawn are read from the recipe with `def_dump`, so the same case works in CE mode, where the fuel ingredient is FSX; tick until an item stack of `Ammo_20x138mm_AP` with 100 rounds exists, up to 30000 ticks, or with the game's fast-crafting debug setting if `set_debug` offers it); `standin-bill` (the same for `MakeAmmo_20x102mmNATO_AP` on `CNCmachine`); `trader` (`trader_stock {traderKind:"Orbital_CombatSupplier", seed:n}` over 5 seeds contains at least one AMC ammo def in total, and every stocked ammo def has tradeability that allows selling). Run: FAIL (benches list no `MakeAmmo_*`).
- [ ] **Step 4:** Implement `AmmoSetup`, the stand-in recipes and the trader patch.
- [ ] **Step 5:** The phase 3 matrix passes (all cases, including the reload case and both no-leak cases); `crafting_scenario.mjs` passes in Standalone, and `bench-bill` and `trader` pass in CE mode. **Cross-mode check:** the set of `MakeAmmo_*` recipes that are AMC's 56 is the same on each of the two benches in CE mode and in Standalone mode (extend `def_parity.mjs` or compare the two probe lists in a small check; say which).
- [ ] **Step 6:** `bash Source/build.sh`; CE DLL byte-identical; `check-xml-fields` covers the new defs; pins updated (recipes 61 → 69; others as they changed). Commit: `feat: ammo recipes on benches and ammo at traders without Combat Extended`.

---

### Task 8 (AMC): the Ammo Fabricator without CE

**Files:**
- Create: `DevTools/dualmode/fabricator_scenario.mjs`
- Modify: only what the scenario shows to be broken (kernel first; `Shared/` only with the CE scenario comparison rerun)

**Interfaces:**
- Consumes: AMC's own dev bridge on `127.0.0.1:8765` (`/capacitor`, `/capacitor/recipes|target|deposit|ticket`, `/tick`, `/spawn`; R-AMC section 3) and the harness.
- Produces: `fabricator_scenario.mjs` (either mode), cases: `cycle` (spawn `AMC_AmmoFabricator` with power; deposit the materials of `MakeAmmo_20x138mm_AP`; add a one-shot ticket for 1 batch; tick until done: an item stack of 100 `Ammo_20x138mm_AP` is on the map, the capacitor's material counts dropped by the recipe's ingredients (in Standalone the fuel ingredient is Chemfuel), no errors); `recipe-list` (the fabricator's recipe list contains every `MakeAmmo_*` recipe the matrix expects for that mode: 64 in Standalone); `standin-cycle` (Standalone: one batch of `MakeAmmo_20x102mmNATO_AP`); `hauled-input` (a colonist hauls a stack of Steel into the capacitor through AMC's own haul job).

- [ ] **Step 1:** Write the scenario; run it in Standalone. Expected: it may already pass (R-AMC expects the fabricator to work); if a case fails, that failure is the RED for the fix.
- [ ] **Step 2:** Fix what fails. A fix in `Shared/` must leave CE behaviour unchanged.
- [ ] **Step 3:** All cases pass in Standalone; `cycle`, `recipe-list` (CE's count is larger: assert AMC's 56 are present) and `hauled-input` pass in CE mode.
- [ ] **Step 4:** Build, CE checks as the constraints require. Commit: `test: Ammo Fabricator cycle in both modes` (and a `fix:` commit before it if something was fixed).

---

### Task 9 (AMC): texture guard, phase 2 leftovers, the phase 3 gate, docs

**Files:**
- Create: `Source/Tools/AmcBuildTools/CheckTextures.cs`, `DevTools/dualmode/run_phase3.sh`
- Modify: `Source/build.sh`, `Source/AbsolutelyMoreCannons/Build.bat`, `DevTools/dualmode/phase3.matrix.json` (probe swap), `README.md`, the design document, `docs/TODO.md`, this plan ("Outcome")

**Interfaces:**
- Produces: `AmcBuildTools check-textures <modRoot> <coreDefsDir>`: every texture or icon path element (`texPath`, `uiIconPath`, `iconPath`, `fullGraphic/halfFullGraphic/emptyGraphic` paths, and paths in `Standalone/Patches` replacement values) in `Common/Defs` and `Standalone/Defs` must exist under `Common/Textures` (as a file or, for stack-count and multi graphics, a folder or `_a/_b/_c`, `_north/_east/_south` variants), or be used by a base-game def (allow-list built by scanning the same elements in `<coreDefsDir>`), or be one of the paths `Standalone/Patches/ProjectileTextures.xml` replaces. It also greps the Standalone-compiled C# (`Shared/`, `Standalone/`) for `ContentFinder<Texture2D>.Get("…")` literals and applies the same rule, listing each literal that only CE provides (R-AMC section 6 names `UI/Buttons/Reload` in two shared files) as a failure unless the call passes `false` for "report failure". Exit 1 on any failure.
- Produces: `run_phase3.sh`: `run_phase2.sh`'s steps with `phase3.matrix.json` in place of the phase 2 matrix, `AMC.Kernel.Tests` among the unit tests, `check-textures` in the build step, and after the Standalone smoke step the scenario cases of Tasks 3–8 in a Standalone game, then (in the CE-mode game) the cases marked as passing in CE mode. Stops at the first failure; prints `PHASE 3 GREEN`.
- Phase 2 leftovers: the parity probe `dumpBullet` points at a real `BulletCE` def (`Bullet_20x139mm_APDS`).

- [ ] **Step 1:** Implement `check-textures`; run it. Expected: FAIL on the CE-only C# literals (and on anything else it finds). Resolve each: a shared fallback path that only CE provides gets a base-game or AMC path in Standalone through `Backend.IsCE` at that one call site (CE build unchanged), or the call is made tolerant; list each resolution.
- [ ] **Step 2:** Wire it into both build scripts; swap the parity probe; `bash Source/build.sh` passes.
- [ ] **Step 3:** Write `run_phase3.sh`; run it in the background. Expected: `PHASE 3 GREEN`.
- [ ] **Step 4:** Docs. README "Load modes": what works without CE now. Design document: status line; decisions log entries for decisions 1–8 below as built. `docs/TODO.md`: new parked items from this phase; close items this phase resolved. Append "Outcome" to this plan: what was built; what CE behaviour was found to differ from R-CE and how the kernel follows it; what is not built (decision 5) and the phase that owns it; pinned numbers; deferred minor findings; owner checks (the list of placeholder icons to draw, from `DevTools/placeholders/placeholders.txt`; trader stock quantities; the windowed look of the new gizmos and the autoloader's fill bar).
- [ ] **Step 5:** Commit: `test: phase 3 gate; texture guard; docs`.

---

## Decisions made in this plan (the spec left them to the builder, or the research raised them)

1. **Ammo "hidden" and "destroy on drop" flags stay at the game's defaults.** CE sets them in XML and clears them in code for every ammo a weapon uses; all of AMC's ammo is used, so the effective state is the same.
2. **The eight stand-in cartridges (M61 Vulcan and GAU-8 ammo) are made at the CNC machine and the machining table.** With CE they are made at CE's own ammo bench, which does not exist without CE. Their recipes reproduce CE's values, with Chemfuel for FSX.
3. **Traders:** base-game traders that sell CE ammo get the same stock entries for AMC's two ammo tags, with CE's quantities. CE tuned those quantities for all of its ammo; without CE only AMC's shells carry the tags, so a combat supplier can list a large number of heavy shells, the nuclear shell included. The numbers are in one patch file for the owner to tune.
4. **Non-player turrets** get one full magazine the first time they spawn, as with CE.
5. **Not built in this phase:** the draggable "reload when below" marker on the status readout (the gunner reloads when empty; haulers top up, as with CE's default); NPC pawns reloading turrets; ammo stacks cooking off when damaged (it needs the explosion work of phase 5); CE's caliber stat on the info card.
6. **Autoloaders:** CE's behaviour is reproduced, including the pause when power is lost mid-cycle (the turret waits). CE's quirk of overwriting the ammo selection of an adjacent turret of another calibre is not.
7. **Gizmo icons** are placeholders under their final AMC file names (copies of the red X, owner's rule); CE's icons are not used.
8. **The reload job and work givers use AMC def names** (`AMC_ReloadTurret`, `AMC_ReloadTurrets`, `AMC_ReloadAutoLoader`): nothing in AMC's XML or shared code names CE's, so nothing needs CE's names.

---

## Outcome (2026-12-05)

All tasks are done on `feature/dual-mode-phase3` (AMC, `2c566ee..` the final fix wave's commits) and `feature/dual-mode-ammo-loop` (RimTestHarness, `8060e22..8ab8d17`). Nothing is pushed. After the ten tasks, a review of the whole branch and a debugging investigation (TODO 35) led to one final fix wave; this section was updated with it.

A few words used below. **Standalone mode** is AMC running without Combat Extended (CE), started with the developer switch `-AmcStandalone`. The **kernel** is AMC's own set of classes that replaces the CE classes AMC's XML names in that mode (`Source/AbsolutelyMoreCannons/Standalone/`). **Stand-ins** are AMC copies of the CE defs AMC's XML relies on (`Standalone/Defs`). The **harness** is RimTestHarness, the test mod that lets scripts drive a running game. A **scenario** is a script that sets up a situation in a fresh game and checks what happens; a **case** is one such situation. The **matrix** is a list of game launches with checks on what loaded (`DevTools/dualmode/phase3.matrix.json`). **Pinned numbers** are counts in the matrix (defs, patches) that must stay exactly as written, so nothing appears or disappears unannounced. The **gate** is the script that runs every check of the phase and prints `PHASE 3 GREEN` only when all pass.

### What was built

Without CE, AMC's ammo now works the way it plays with CE:

- **The magazine** (Task 3). A turret's magazine loads rounds from an ammo stack, unloads them as an item stack, and switches ammo type without destroying any round: the old rounds are dropped next to the turret first, and if they cannot be dropped the switch does not happen. A player's turret starts empty; a turret of another faction gets one full magazine the first time it spawns. A deconstructed turret drops the rounds it held. The arithmetic is in `Standalone/Ammo/Magazine.cs`, tested by the console tests in `Source/AMC.Kernel.Tests` (which print `ALL PASS`). One developer action stays in the Standalone payload, visible only in Dev Mode: "Load selected ammo from nearest stack" (category "AMC Standalone"); a test needs it to load a turret that no colonist can reach.
- **Colonists reload turrets** (Task 4). A work giver for the Hauling work type (`AMC_ReloadTurrets`) and a job (`AMC_ReloadTurret`) carry ammo from the map to the player's turrets; a manned turret's gunner reloads it when the magazine runs dry and then mans it again from the same cell. A turret that is reloading does not fire. Every way a reload can be interrupted (colonist downed, ammo forbidden or destroyed, turret destroyed, game saved and loaded) leaves no turret stuck in "reloading" (the flag also repairs itself every 300 ticks if nothing is behind it). Tested in a running game: the colonist downed (`interrupted-reload`, which also checks that no round is lost, from a partly filled magazine) and the game saved and loaded (`save-load-mid-reload`, `gunner-save-load`); forbidden ammo is tested before the job starts (`forbidden-ammo`). Verified by reading the code only: the colonist drafted in the middle of the job, the ammo forbidden or destroyed after the job has started, and the turret destroyed while the colonist waits at it. The `ReloadSpeed` stat stand-in now carries CE's skill and capacity values.
- **Ammo selection and status** (Task 5). A player turret shows a magazine readout and a reload command. The command's menu lists every ammo type of the turret's set; on a turret someone mans right now it also lists "empty the magazine" when the magazine holds rounds and "load now" when it needs rounds (`Standalone/UI/AmmoGizmos.cs`, `Command_ReloadTurret`: a left click on a manned turret that needs rounds orders the reload at once, so "load now" is reached through the right-click menu; on an unmanned turret the menu has the ammo types only). God mode adds fill and empty. With several turrets selected, the readouts show which turret each belongs to.
- **Autoloaders** (Task 6). An autoloader feeds adjacent turrets whose ammo set holds its ammo type, colonists stock it, it pauses when its power goes and resumes when it comes back, and it has commands to choose its ammo set and type, empty its store, feed now and replace other ammo in the turret.
- **Crafting and trading** (Task 7). A setup pass that runs after every load of the game's data (`Standalone/Setup/AmmoSetup.cs`) reads the same `CE_AutoEnable*` tags CE reads: it puts AMC's ammo recipes on the CNC machine and the machining table, makes the ammo tradeable, adds a "fired by" line to each ammo's description, and links guns and rounds on their info cards. The eight stand-in cartridges (M61 Vulcan and GAU-8 ammo) got recipes at those two benches. Base-game traders stock AMC's ammo with CE's quantities (`Standalone/Patches/TraderStock.xml`).
- **The Ammo Fabricator** (Task 8) works in both modes with no code change; a scenario now proves it.
- **Texture guard** (Task 9). The build runs a new check, `check-textures` (`Source/Tools/AmcBuildTools/CheckTextures.cs`, in `Source/build.sh` and `Build.bat`): every texture or icon path in AMC's XML and every constant texture path the Standalone payload's code loads must be an AMC texture or a base-game one, compared with exact letter case; a CE projectile texture is accepted only in a def where `Standalone/Patches/ProjectileTextures.xml` replaces it, and never in code. The check fails if it finds nothing to check, and the build tool returns a failure code if it crashes. Its first run found three places in shared code that fell back to CE's `UI/Buttons/Reload` icon (`Shared/CompTurretFCS.cs`, two in `Shared/CompTurretBarrel.cs`); in Standalone mode they now fall back to AMC's own `UI/Buttons/AMC_Reload` (chosen by `Backend.IsCE`, so the CE payload is byte-identical). The parity probe `dumpBullet` now dumps a real CE-class bullet (`Bullet_20x139mm_APDS`).
- **Harness** (Tasks 1 and 2): commands to select ammo, set partial magazines, drive autoloaders, list and click a thing's commands, set work priorities, read and add bench bills, generate a trader's stock and remove things; `reload` events in either mode.
- **Tests:** `reload_scenario.mjs` (13 cases), `autoloader_scenario.mjs` (12; the final fix wave added `select-set`, which changes the autoloader's ammo set through its command, and `empty-command`, both checking that no round is destroyed), `crafting_scenario.mjs` (3), `fabricator_scenario.mjs` (4), `standalone_fire.mjs` case `magazine-rules`, `phase3.matrix.json` (7 launches), `def_parity.mjs` extended to bench recipes and trader stock, `trader_values_check.mjs`, and the gate `DevTools/dualmode/run_phase3.sh`. `phase2.matrix.json` and `run_phase2.sh` stay and still run; `run_phase3.sh` supersedes them.

### Where Standalone mode differs from CE, and what the kernel does instead

The research document described CE's behaviour before the work began; running the same scenarios with CE showed where it was wrong or incomplete. Where CE's behaviour was sound the kernel follows CE; where it was a bug or helped nobody, the kernel does better and the difference is kept on purpose.

- **One trip carries only what the colonist can carry.** A colonist brings at most what they can carry per trip (a human carries 75 of the 20 mm rounds), so a big magazine takes several trips, with CE and without. A colonist reloading an unmanned turret stands on the cell next to it that the game picks for interactions, not on the turret.
- **Other factions do not reload.** With CE, a gunner of another faction (a raider manning a captured turret, an ally's turret) reloads it from the player's ammo, anywhere on the map, even forbidden ammo. In Standalone mode only the player's colonists reload, and only the player's turrets; another faction's turret fires its first free magazine and stops.
- **Save and load in the middle of a reload.** With CE this breaks for a turret without its own interaction cell (an unmanned turret): CE's reload job throws an error after the load, the colonist drops the ammo and stands idle, and the turret stays "reloading" and empty for good (TODO 25; CE's bug, to be reported to the CE team). In Standalone mode the reload resumes after the load and completes. A manned turret works in both.
- **Autoloader next to a turret of another calibre.** CE's autoloader overwrites that turret's ammo selection with its own ammo type, which the turret cannot use. The kernel leaves such a turret alone.
- **Where the free magazine goes.** A turret of another faction gets its free magazine on its first spawn, as with CE, but the kernel marks every first spawn, while CE marks it only when it hands out the magazine: a player turret built at home and later installed on another map gets no free magazine there (with CE it might).
- **Two types in one ammo category.** Both 600 mm Karl-Gerät ammo sets hold two high-explosive types (HE and "Leichte" HE) in the same category. CE's ammo menu has one entry per category, and that entry switches between the two types on each click; the kernel's menu lists each type as its own entry where a category holds more than one type of the set (TODO 28).
- **A click on the reload command of a manned turret with nothing to reload** opens the ammo menu; with CE the click does nothing. The menu is the only way to reach "empty the magazine" on such a turret.
- **Market value of the stand-in cartridges.** Neither mode sets their value; the game computes it from the recipe. Their recipes take FSX or Prometheum with CE and Chemfuel in Standalone mode, so the computed values, and so their trade prices, differ between the modes (TODO 32; nothing measures it).
- **Gun info cards link to their rounds** in Standalone mode, as CE's do (the research had only described the round-to-gun links).
- **CE's autoloader flag "reloading" means "a colonist is stocking it"**, not "it is feeding"; feeding is shown by the turret it is working on. CE's autoloader also fills the turret's magazine directly instead of through the magazine's load method, so the harness sees no `reload` event for it with CE. The kernel follows CE's meaning; the scenario's event checks run in Standalone mode only.

### Not built in this phase, and who owns it

- The draggable "reload when below" marker on the magazine readout (the gunner reloads when empty and haulers top up, as with CE's default setting). No phase owns it yet; it is a convenience.
- Pawns of other factions reloading turrets (see above). No phase owns it yet.
- Ammo stacks cooking off when damaged, and damage to the stack an autoloader drops when destroyed: phase 5 (explosions).
- CE's calibre line on the info card. No phase owns it yet.
- From the autoloader (TODO 29): a non-player autoloader starting filled, the god-mode "+1" command, and the turret filter `allowedTurrets`/`allowedTurretTags` (no AMC def sets it).
- **Handed to phase 4:** swapping the mode of an empty turret away from the home map gives the new turret a free magazine, because the new turret has no first-spawn mark (`everSpawned`); Combat Extended does the same; the code is in `Shared/` (TODO 41).

### Decisions made during the phase ("rulings"), in order

Each says what was decided and what it costs if it was the wrong call. Every task was reviewed after it was built; a review could send the task back for corrections before it was accepted, and several rulings decide which review findings were corrected then and which were only recorded.

1. Placeholder icons (copies of the red X at their final AMC names) were used for the new commands, not base-game icons, because the owner's placeholder rule overrode the plan's "base-game textures only". If wrong: only files to rename.
2. After Task 7, `phase3.matrix.json` became the authoritative matrix, while `phase2.matrix.json` was kept correct so `run_phase2.sh` still runs. If wrong: the pinned numbers were maintained twice for two tasks.
3. Task 3 (AMC) ran while Task 1 (harness) was in review, since they touch different repositories. If wrong: a harness fix would have had to wait for Task 3.
4. Test hooks belong in the harness, not in the shipped mod: the harness gained a command to remove or deconstruct a thing, and the developer action that deconstructed turrets was removed from the Standalone payload. If wrong: one harness command and a small scenario edit.
5. Two minor findings of Task 3 (emptying the magazine through a load discarded its rounds; a load of nothing still switched the type) were corrected together with the review's main finding, because they break the same rule: a load never destroys rounds, and a load of nothing changes nothing. If wrong: slightly more correction work.
6. The harness's "will this trader trade it" command got a test of its "no" answer, because the trader checks rely on it. If wrong: one extra assertion.
7. (Amends 4.) One developer action stays: "Load selected ammo from nearest stack", because the test that proves a blocked type switch keeps all rounds needs to load a walled-in turret that no colonist can reach. If wrong: a Dev-Mode-only action remains in the Standalone payload.
8. A save and load in the middle of a reload completes the reload in Standalone mode; CE's crash there was not copied, since a turret stuck in "reloading" helps no player. The two modes differ in that one situation, and the gate runs that case in Standalone mode only. If wrong: nothing for players; the modes just differ there.
9. Reloading is limited to the player's faction, because the plan left reloading by other factions out and a non-player gunner taking the player's forbidden ammo from anywhere on the map is worse than CE. If wrong: AMC turrets of other factions fire one magazine and stop.
10. Three minor findings of Task 4 (the reloading flag right after a load was not checked, the flag did not repair itself, untested behaviour was only in the report) were corrected before the task was accepted, because a reloading turret no longer fires and a stuck flag would silence it. If wrong: more correction work.
11. A click on the reload command of a manned turret with nothing to reload opens the ammo menu, because CE's dead click helps nobody and the menu must be reachable to empty the magazine. If wrong: a small difference from CE's click behaviour.
12. Every ammo type of a set must be selectable: where a category holds several types of the set, the menu lists each type separately, and the startup check that warned about such sets was removed. CE's switching entry was not copied. A correction owed to the owner: during the work the owner was told that CE's menu could never select the Leichte round either; that was wrong, CE's entry switches to it. If wrong: two extra menu entries on two turrets.
13. Two test-hygiene findings of Task 5 (god mode not restored when a case fails midway; a missing menu entry reported as a setup problem instead of a failure) were corrected before the task was accepted. If wrong: none.
14. Three findings of Task 6 (the wrong-calibre case could not fail if the set check were removed; the stocking job could start while the autoloader was feeding; gaps only in the report) were corrected before the task was accepted. If wrong: more correction work.
15. Seven findings of Task 7 were corrected before the task was accepted, all about the setup pass and its checks: one bad def no longer blanks every bench, the setup hook logs its own message, the CE launches pin "no setup patch", each mode's trader stock must hold AMC ammo, the description line must appear once after a reload, the two trader stock entries are compared value by value, and the dev "Hot reload Defs" gap went to TODO 33. If wrong: slightly more correction work.
16. The Ammo Fabricator's stale lists after a data reload stay parked (TODO 34, with its severity and the small fix), because the code is pre-existing, behaves the same with CE, the owner's rule parks non-blocking problems until all phases are done, and the fix changes the CE payload. If wrong: a player who changes the language and then plays without restarting gets a fabricator list of dead defs, in both modes, as today.
17. AMC's always-on developer bridge (a local network listener that can change the running game) went to TODO 22 as a "before release" item, because it is the owner's own tool, the tests need it in a headless game, and how to gate it is the owner's choice. If wrong: nothing changes until the release.
18. The gate's rule for a Standalone turret that fires nothing in an attempt: it records a snapshot of the turret and gets one retry; the gate fails if the retry also fires nothing or if more than 2 of the 56 turrets needed a retry. The cause is unknown and rare (about twice in phases 2 and 3), and a gate that fails at random teaches nothing. If wrong: a real intermittent fault in the kernel that hits at most 2 turrets per run passes the gate, but every retry is printed with its snapshot, never silent. (After Task 9's review, an attempt that fires nothing and also logs an error or fails another check is a failure, not a retry.)
19. Ten small findings of Task 9's review were corrected before the task was accepted: texture paths compared with exact letter case (players on case-sensitive file systems), the texture check failing when it finds nothing to check, the build tool returning a failure code when it crashes so `Build.bat` sees it, the CE turret check printing a failure's first error and pointing at TODO 35, TODO 35's wording (AMC's CE-mode code and defs did not change; the test harness did), TODO 22 keeping "behind a setting", the full list of minor findings below, plain wording in this section, and the retry rule's description. All are cheap and either test reliability or accuracy for the owner. If wrong: more correction work.
20. One bounded experiment for TODO 35: up to 24 single CE-mode firing runs of `Turret_106mmM40_Base` on the trees from before phase 3 (AMC `testing` at 56275a4, harness `main` at 8060e22), stopping at the first error, because "CE mode must not change" is this project's first rule and the harness gained CE-mode hooks in this phase, so whether the error predates the phase had to be measured, not assumed. Result: 24 of 24 runs without the error (TODO 35). If wrong: about half an hour of game time spent.
21. TODO 35 was investigated at once, in parallel with the final review, by one debugging agent with a fixed budget (find the cause, or say clearly what was ruled out; no commits), because 0 errors in 24 runs before the phase against 2 failed gate runs in 5 after it pointed at something this phase changed, and "CE mode must not change" is the first rule; the owner's rule to park problems covers problems that predate the work, not ones the work may have caused. Result: a Combat Extended bug that predates the phase (TODO 35). If wrong: about an hour of game time spent.
22. TODO 35 is parked with its root cause and a reproduction (`DevTools/dualmode/ce_fragment_suppression_repro.mjs`), and the choice of remedy is the owner's (report it to the CE team, an AMC guard in CE mode, or changing the two shells' defs), because each remedy changes CE-mode behaviour or involves a third party. The gate's CE turret check gives an attempt whose only failure is exactly this error one recorded retry, and fails if the retry fails too or if more than 2 turrets needed one, so the gate stops failing a third of its runs on a known cause. If wrong: a second, different fault with the same stack signature would be retried once and printed, never hidden.
23. The test's gunner of a manned turret is now a colonist capable of violence, and the CE no-shot rule was decided by measurement: two full CE turret checks after the change had 0 attempts without a shot (before: 6 to 8 turrets per run), so CE mode now has Standalone's rule (one recorded retry with a snapshot; the gate fails if the retry fires nothing too or if more than 2 of the 56 turrets needed a retry), and the second round and the tripwire of 15 turrets are gone. The tolerance existed only because the cause was unknown. If wrong: a rarer second cause of CE no-shots fails the gate now and then, visibly, with a snapshot.
24. Three minor findings of the final review (the reload job does not look at the selection again when the hauler arrives; the reload job clears the turret's flag while an autoloader that started meanwhile is feeding it; both work givers walk every colonist building on each scan) went to `docs/TODO.md` (items 37-39) unchanged, because each behaves as CE does, is harmless, or is a future optimisation, and kernel changes this late would get only a scoped review. The autoloader's power pause (item 40, plan decision 6) is put to the owner. If wrong: a hauler now and then carries the previously selected type, as with CE, and a second job swaps it; no round is lost.
25. The harness got one change in the final fix wave: its `reload` event for the kernel's `LoadAmmo` is recorded only when the call returned true (CE's `LoadAmmo` returns nothing and is unchanged), because several checks read "a reload event exists" as proof that rounds were loaded. The same harness rebuild added `incapableOfViolence` to the pawn block, which the gunner fix (ruling 23) needs. If wrong: a harness rebuild and a test run spent.
26. Step 7 of the gate reads the CE turret results that `turret_smoke.mjs` appends to its file, so if the gate is run again into a reused output folder and the CE smoke crashes before writing its first row, the previous run's summary could be judged instead. This is parked (TODO 42), because the gate's default is a fresh output folder. If wrong: a caller who reuses a folder could see step 7 pass on an old result after a crash.
27. The gate's "is a game running" check now matches only this install's game executable. This is parked as it is (TODO 42), because that executable is the one the runner launches; a game started from another copy of RimWorld would make the gate's own launch fail loudly on the port. If wrong: the gate waits for nothing and its launch fails with a port error instead of waiting.
28. Two documentation slips of the fix wave were corrected: TODO 30 now names the Standalone snapshot file `no-launch/standalone.smoke.<turret>.json`, and TODO 5 says that the "incapable of violence" log line appeared in only 3 of about 31 older no-launch snapshots (the game logs it once per process), so the evidence for TODO 5's explanation is the measurement after the fix (0 of 112), not the log line. If wrong: none.
29. `open_top seat` is tolerated as known flaky in step 9 of the gate, like `front` and `rear`: its pass condition (a hit on the gunner landing on the seat) is probabilistic; it failed in four of five recorded runs on 2026-12-05 and passed in one (a controller's run on `e7e2b13`, which failed step 9 only on that flip), and the recorded baseline has it as a failure. A flip of that case alone, or together with front or rear, is printed with a pointer to TODO 4 and does not fail the gate; any other failed check still does. If wrong: a real change in the seat mechanic is not caught by this gate; it never was, since the baseline records the case as failing (by the spec's phase list, phase 4 owns the shared features on the kernel and phase 5 the gun shield; the brief for this ruling said phase 6, which in the spec is cross-map shelling).

### The final review (2026-12-05)

A review of the whole branch (AMC `56275a4..f1133ee`, harness `8060e22..cc84d1e`) found nothing Critical and judged the branch ready to merge with fixes. The five failure modes the reviews watched for hold (the one deliberate exception is the autoloader's power pause, plan decision 6), and the kernel is AMC's own code, not a transliteration of CE's. Its one Important finding was that CE's frequent no-shot in the test was a gunner incapable of violence (TODO 5, ruling 23); its minor findings were corrected in the final fix wave (untrue statements, thin test spots, the harness's reload event, the gate's game check that matched any shell mentioning the game's path) or parked (TODO 36-41).

### Deferred minor findings (from the task reviews; none blocking)

- **Task 1 (harness):** `turret_ammo` narrows huge or fractional counts silently; the member lookup used by the harness's setters also accepts private setters and fields; `autoloader_set` reads an unknown "replace" value as false. Missing tests: counts out of range, setting an autoloader's ammo set, selecting ammo on an autoloader. The README could say that `turret_ammo` returns its block flat while `query_things` nests it.
- **Task 2 (harness):** the `gizmos` command clears the current selection (not documented); a dialog or targeting mode opened by `gizmo_click` is invisible (only menus are reported); clicking something that is not a command reports success; the command list is not in the on-screen order; `add_bill` accepts a count below 1; the `ThingFilter` dump has no size limit and prints empty lists; `OpenedWindows` was made internal but nothing uses it; the description of each command (`Describe`) is not guarded, so one command that throws breaks the whole list; `Commands.cs` is large; test gaps: the label path, `bills` "working", `work_priority` errors, the effect of the plant choice, and one count assertion that cannot fail. Found after its corrections: the checks that world pawns and maps are restored after generating a trader's stock cannot fail on a cleanup fault (only "nothing leaked" can); the restoring of a world pawn hides a cause nobody identified, and nothing asserts that `worldPawnsRestored` is 0; the README's `trader_stock` row wording.
- **Task 3 (magazine):** a magazine filled beyond its size through a developer setter loses the excess on the next load; the `TryUnload` comment says a failed unload changes nothing, but a partial drop places some stacks and still reports failure; the first-spawn mark difference (above); swapping the mode of an empty turret of another faction gives the new turret a free magazine (as CE does); the reload time ignores a projectile's reload-time multiplier (no AMC def sets one); the `magazine-rules` case leaves its walled-in turret, 205 walls and 9 steel stacks on its map; loading a full magazine with the same type now returns false (documented). Already resolved: the case's missing CE-mode guard (Task 4 added it).
- **Task 4 (reloading):** one assigned reload job searches the whole map for ammo three times; CE's path-cost limit on that search is not applied; two scenario helpers duplicate a colonist-spawning loop; the `interrupted-reload` case starts from an empty magazine, so its "magazine unchanged" check is weak; the CE-mode guard of `magazine-rules` retries three times before exiting.
- **Task 5 (ammo selection):** with several turrets selected, the merged command's click rule and its manned-only entries look at the first turret only; in Dev Mode, player and non-player turrets of one set merge, and a click on a manned non-player turret does nothing; nothing tests the reload command's icon source; two types of one category with identical labels would get identical menu entries (none exist); the matrix check `ammoCategoryWarnings` looks for a warning text that no longer exists in the code, so it can hardly fail.
- **Task 6 (autoloaders):** setting an autoloader's ammo set alone (only the harness does) can leave its current or selected ammo outside the set; the autoloader's work giver repeats the reload utility's sequence of checks; the `gizmos` case does not test the god-mode commands, the reject message, or what choosing another set does; the guard that switches a turret's selection does not check that the turret uses ammo and has a magazine (unreachable today); a redundant `if (count > 0)` in the feed's finish.
- **Task 7 (crafting and trading):** two places define "the users of an ammo" differently (`AmmoDef.Users` and `AmmoSetup.GunsAndAmmo`: subclasses, the autoloaders' extra sets, a count filter); the extra-set branch is dead code today; a failing gun link is logged under the ammo's name. (The out-of-order TODO entry noted then was checked in Task 9: numbers ascend within each group of `docs/TODO.md`.)
- **Task 8 (fabricator):** `standin-cycle` only proves that no FSX is used (the stand-in recipe it crafts takes no fuel); Chemfuel is proven by `cycle` alone. (Its other finding, TODO 34 stating no severity, is resolved.)
- **Task 9 (texture guard):** `check-textures`' rules for folders and variants are loose (any ancestor folder of a texture, one single-letter suffix file, or any one direction variant satisfies a path); its scan of the code misses verbatim and raw strings, names declared `static readonly`, and the folder constants passed to `GetAllInFolder` (two in `Shared/MapComponent_ImpactDecalManager.cs`). The tool's header comment lists these limits.

- **Final review:** see TODO 36 (the dev-mode debug action in the Standalone payload), 37-40 (kernel behaviour, above) and 41 (phase 4). The dead matrix probe `ammoCategoryWarnings` (Task 5's minor) was removed from `phase3.matrix.json` (its copy in the superseded `phase2.matrix.json` stays, as harmless as before). `run_phase2.sh` (superseded) still describes CE's old no-shot rule in its comments.

### For the owner: what no test has seen

Headless test games draw nothing, and some things only a player at the screen can judge. In a windowed Standalone game (start RimWorld without CE, with `-AmcStandalone`):

- **Placeholder icons to draw** (red crosses now, listed in `DevTools/placeholders/placeholders.txt`): `Common/Textures/UI/Buttons/AMC_Reload.png` (the reload command; also the fallback icon of the FCS and rate-of-fire commands in Standalone mode), `AMC_AutoLoader_SelectAmmoSet.png`, `AMC_AutoLoader_Unload.png`, `AMC_AutoLoader_ReloadTurrets.png`, `AMC_AutoLoader_ReplaceOn.png`, `AMC_AutoLoader_ReplaceOff.png` (same folder). Replace the images; no code changes.
- **The new commands as drawn:** the magazine readout (its bar, title and tooltip), the reload command and its menu, the autoloader's commands and its fill bar.
- **Interactions the harness cannot perform:** right-clicking a turret with a colonist selected (the reload option and its refusal reasons, TODO 27); several turrets selected at once (merged commands and menus); "load now".
- **Trader stock quantities:** with CE's numbers and only AMC's ammo carrying the tags, a combat supplier can offer many heavy shells, the nuclear shell included. The numbers are in `Standalone/Patches/TraderStock.xml`.
- **The behaviour differences above**, and whether any should follow CE instead.
- **Before release** (before any publication, interim CE-only builds included): TODO 22 (the developer bridge) and TODO 36 (the dev-mode debug action in the Standalone payload). TODO 34 (the fabricator after a language change) is parked among the possible mod bugs in `docs/TODO.md`, not under "Before release"; it was reported to the owner.
- **Questions for the owner:** (1) the autoloader's power pause (TODO 40): keep CE's behaviour (a turret whose autoloader lost power mid-cycle neither fires nor takes a colonist's reload until the power returns), or abandon the cycle after a while; (2) the remedy for TODO 35, Combat Extended's suppression error: report it to the CE team, guard against it in AMC's CE mode, or change the two HEAT shells' defs; (3) how to gate the developer bridge (TODO 22: build flag, launch argument, Dev Mode, setting or token), knowing that "before release" covers interim CE-only builds too.
- **Windows:** `Source\AbsolutelyMoreCannons\Build.bat` has still never been run (written on macOS); it now also runs `check-textures`, which reads `Data\Core\Defs` four folders up from it.

### Pinned numbers in `phase3.matrix.json`

Standalone mode: 431 ThingDefs, 47 ammo sets, 69 recipes, 59 research projects; Harmony patches by owner: 60 in all for `AbsolutelyMoreCannons` (52 barrel animation, 4 accuracy, 2 developer bridge, 1 XML translator, 1 ammo setup pass); the CNC machine offers 70 recipes and the machining table 102; the combat supplier trader kind has 17 stock entries (the game's 15 plus AMC's 2). CE mode: 409 ThingDefs, 46 ammo sets, 61 recipes, 58 research projects; CNC machine 62, machining table 131; the combat supplier has CE's 23 entries; no setup pass. The CE regression baseline is unchanged (121 Harmony patches, 409 ThingDefs). 56 AMC turrets (`turret_smoke.mjs --expect=56`). Phase 3 moved two numbers, both in Task 7: Standalone Harmony patches 59 to 60 (the setup pass's hook) and Standalone recipes 61 to 69 (the eight stand-in recipes). To re-derive a number, run its case alone (`node runner.js matrix DevTools/dualmode/phase3.matrix.json --only=<case> --out=<report.json>` from the harness's `runner/` folder) and read the probe's value in the report.

### `run_phase3.sh`

To re-verify everything: `bash DevTools/dualmode/run_phase3.sh [outDir]`. It needs RimTestHarness next to AMC (at `8ab8d17` or later: the scripts read the pawn block's `incapableOfViolence`) and CE from the Workshop, launches the game many times, takes about half an hour, and keeps every report, case result and snapshot in the output folder it prints. Steps: build (with `check-textures`) and clean DLLs; unit tests (`AMC.Kernel.Tests` must print `ALL PASS`) and the shared-code check; phase 1 and phase 3 matrices, def parity three times (CE against Standalone at load, after a data reload, and for trader stock) and the trader values check; the CE regression and the payload checks; all 56 turrets fire in Standalone mode, plus `empty-then-load` and `save-load`; every phase 3 scenario case in a Standalone game (33); all 56 turrets in CE mode; the 23 scenario cases that pass with CE in a CE game (`save-load` on the Marder turret and 22 others); the CE scenario regression, where a flip of `open_top front`, `rear` or `seat` is tolerated as known flaky (TODO 1, 2, 4) and any other failed check fails. A manned turret's gunner is always a colonist capable of violence. In both modes a turret attempt that fires nothing and fails no other check gets one retry, and leaves its snapshot in the output folder's `no-launch/` (smoke and single cases alike); a step fails if a retry fires nothing too or if more than 2 of the 56 turrets needed one. In CE mode an attempt whose only failure is Combat Extended's suppression error (TODO 35) also gets one printed retry, at most 2 such turrets per run. The gate waits for no other game than the game process itself (its check matches the game's executable at the start of a command line).

Not run with CE, by design: `magazine-rules`, `gizmos-present`, `unload`, `gizmos`, `select-set`, `empty-command`, `standin-bill` and `standin-cycle` (Standalone-only: AMC's own commands, the kernel's debug action, or stand-ins); `save-load-mid-reload` (CE's bug), `hostile-gunner` (CE's other-faction reloading) and `wrong-calibre` (CE's overwrite); `empty-then-load` (CE's inspect text of an empty turret names no ammo: CE shows the magazine on its own command, so the case's inspect check fails; its other checks pass); `save-load` on the Msta howitzer (its second ammo is an airburst shell, which with CE bursts in the air and records no impact; with CE the gate runs `save-load` on `Turret_U20mmSPzMarder_Base`, whose second ammo is APDS).

The final gate run of the final fix wave, on AMC `168754b` with RimTestHarness `8ab8d17` (24 minutes, exit 0; the commit after it only adds this record):

```
step 1: build OK (check-textures included), Assemblies/ and Payload/ clean
step 2: unit tests and seam check OK                (loader, translator, open-top, kernel: ALL PASS; check_shared_seam: PASS)
step 3: phase 1 matrix, phase 3 matrix, def parity (load, reload, trader), trader values OK
                                                    (phase 1 matrix 6/6; phase 3 matrix 7/7; PARITY OK: 40, 5 and 2 probes)
step 4: CE regression, broken payload, stale assembly OK
step 5: Standalone turret smoke 56/56; empty-then-load and save-load pass   (attempts {1:56}; 0 turrets retried)
step 6: Standalone scenarios pass (1 magazine, 13 reload, 12 autoloader, 3 crafting, 4 fabricator)
step 7: CE turret smoke OK   (56/56, attempts {1:56}; 0 turrets retried for no launch, 0 for CE's suppression error)
step 8: CE scenarios pass (1 save-load, 9 reload, 8 autoloader, 2 crafting, 3 fabricator)   (every case on its first attempt)
step 9: checks: 6 ok, 0 failed, 0 inconclusive
PHASE 3 GREEN
```
