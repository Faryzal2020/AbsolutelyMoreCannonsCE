# Dual-mode phase 2: Standalone foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A second payload, built without Combat Extended, that loads every AMC def with 0 errors when CE is absent and lets every turret fire flat shots from a magazine, while CE mode stays exactly as it is.

**Architecture:** The payload source is split into `Shared/` (compiled into both payloads), `BackendCE/` (CE only) and `Standalone/` (AMC's own kernel, namespace `AbsolutelyMoreCannons.Standalone`, same simple class names as CE). Without CE, the Standalone payload rewrites `CombatExtended.` to `AbsolutelyMoreCannons.Standalone.` in AMC's own XML before the game parses it, and a `Standalone/` load folder supplies stand-in defs. RimTestHarness learns to observe vanilla-based turrets and projectiles so the same scripts test both modes.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref`, `Lib.Harmony` 3.0), RimWorld 1.7, RimTestHarness (C# mod + Node runner), bash and Node (no npm packages) for dev scripts.

**Spec:** `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. Read "Anti-goals", "Payload builds", "XML translation", "Stand-in defs", "Mechanic mapping" and "Standalone kernel components".

**Research (read the part your task names; do not re-derive it):**
- `docs/archive/superpowers/research/2026-12-04-phase2-csharp-ce-surface.md` — every CE type and member the C# uses, per file; file groups; Harmony targets. Called **R-CS** below.
- `docs/archive/superpowers/research/2026-12-04-phase2-xml-ce-vocabulary.md` — every CE class, field, parent and def the XML uses, with CE's XML for each parent. Called **R-XML**.
- `docs/archive/superpowers/research/2026-12-04-phase2-harness.md` — harness command server, telemetry, turret commands. Called **R-H**.

**Paths:** `$RW` = the RimWorld install folder. `$AMC` = `$RW/Mods/AbsolutelyMoreCannonsCE`. `$RTH` = `$RW/Mods/RimTestHarness`. CE is the Workshop item `294100/2890901044`. Decompile with `~/.dotnet/tools/ilspycmd -t <Full.Type> <dll>`; the game assembly is `$RW/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll`.

**Branches:** AMC `feature/dual-mode-phase2` (from `testing`). Harness `feature/dual-mode-standalone` (from `main`). Work in place; the game only loads mods from `Mods/`. Never push.

## Global Constraints

- **CE mode must not change.** After every AMC task: `Payload/CE` builds, `DevTools/dualmode/ce_regression.matrix.json` passes against the recorded baseline (121 Harmony patches, 409 ThingDefs, same patch owner/target list), and the build leaves the tree clean.
- **Never impersonate CE.** In Standalone mode no type whose namespace is `CombatExtended` or starts with `CombatExtended.` may exist. Kernel types live in `AbsolutelyMoreCannons.Standalone` (sub-namespaces `.Compatibility`, `.Utilities`, `.ImpactFX`).
- **Never copy CE code.** Kernel C# is written fresh from the behaviour in the spec and the member names in R-CS. Decompiled CE source may be read to learn a member's name, type and meaning, never pasted or paraphrased line by line. Stand-in **defs** do reproduce CE's values (owner's decision); text shown to players (labels, descriptions, help text) is written fresh.
- **No CE textures.** A stand-in def's graphic path must exist in AMC or the base game.
- **One XML def set.** Nothing under `Common/Defs` or `Patches/` is edited for Standalone mode. Standalone-only XML goes in `Standalone/Defs` and `Standalone/Patches`.
- **Only AMC's XML is translated.** The translator touches XML assets of AMC's own content pack and nothing else.
- **References:** `AMC.Loader.dll` references none of `CombatExtended`, `AbsolutelyMoreCannons`, `0Harmony`. `Payload/Standalone/AbsolutelyMoreCannons.dll` does not reference `CombatExtended` or `UnityEngine.CoreModule`. The build fails otherwise.
- **Interim behaviour:** `About.xml` keeps CE as a hard dependency. Without CE and without the `-AmcStandalone` command-line switch the loader still refuses with "this build requires Combat Extended.". Standalone mode is reachable only with the switch.
- **No `#if` per line in `Shared/`.** The only conditional compilation in `Shared/` is inside `Shared/Backend.cs`. Backend differences are expressed by which folder a file is in.
- **Off-thread and reload rules from phase 1:** mod constructors run off the main thread; the game can reload play data in-process without re-running mod constructors; nothing may depend on the order of `[StaticConstructorOnStartup]` classes.
- **Builds are reproducible and DLLs are tracked.** A task that changes C# commits the rebuilt DLL(s); `git status` is clean after a rebuild.
- **Non-blocking problems** found along the way go into `docs/TODO.md` (what was seen, evidence, date) and are not fixed now.
- **Known flaky checks:** `open_top` cases `front` and `rear` fail intermittently on every tree (`docs/TODO.md` items 1 and 2). A failure of only those two cases in a CE scenario comparison is reported and does not fail a task. Any other CE regression failure does.
- **Commits** end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

Conditions the spec implies that are easy to miss; each has a test in the task named.

1. **Another mod's XML that names a CE class, or an asset with no parsed document**, must not be rewritten and must not make AMC's translator throw; AMC's own assets are still translated. (Task 6, tests `foreign_owner_untouched` and `broken_asset_skipped`.)
2. **In-process reload in Standalone mode** (language change) must translate again and end with the same defs and 0 new errors, with no second copy of the Harmony prefix. (Task 9, matrix case `standalone-reload`; Task 6, `idempotent`.)
3. **A turret with an empty magazine** must not fire, must not throw each tick, and must fire after the magazine is filled. (Task 10, scenario `empty-then-load`.)
4. **The stand-in turret is both a `Building_TurretGunCE` (kernel) and a vanilla `Building_TurretGun`.** Shared code has separate CE and vanilla branches and separate patches for each; both may now apply to one turret. (Task 8: audit table in the report; Task 11: per-turret smoke with 0 errors.)
5. **A CE build detected only by assembly name (packageId differs)** must not load `Standalone/Defs`; and Standalone mode must load them even if `LoadFolders.xml` conditions and the loader disagree. (Task 9, loader unit tests for `ReconcileFolders`.)

---

## File structure

```
Source/
  AbsolutelyMoreCannons/                   renamed from "Absolutely More Cannons - CE Version"
    AbsolutelyMoreCannons.csproj           one project, property Backend = CE | Standalone
    Build.bat
    Shared/                                82 files today's code + Backend.cs, TurretTrackingUtility.cs
    BackendCE/                             GlobalUsings.cs + 13 CE-only files + HarmonyPatches_LightPenalty.cs
    Standalone/
      GlobalUsings.cs
      StandaloneBootstrap.cs               Mod subclass: installs the translator
      XmlTranslator.cs                     pure, no game types
      Data/                                defs, properties, extensions, enums the XML parses into
      Things/ Verbs/ Comps/ Util/          runtime kernel
      Stubs/                               AMC-namespace classes that exist only so XML resolves
  AMC.Translator.Tests/                    console tests, links Standalone/XmlTranslator.cs
  AMC.Loader/  AMC.Loader.Tests/  OpenTopGeometry.Tests/  UnityCoreModuleShim/  Tools/AmcBuildTools/
Payload/CE/AbsolutelyMoreCannons.dll
Payload/Standalone/AbsolutelyMoreCannons.dll
Standalone/Defs/  Standalone/Patches/      loaded only without CE
DevTools/dualmode/                         phase2.matrix.json, def_parity.mjs, turret_smoke.mjs, standalone_fire.mjs, run_phase2.sh
```

The CE-only code (R-CS 7.1 "Group C", 14 files today): `HarmonyPatches_TargetTracking`, `_PrioritizeClosest`, `_SprayDiscipline`, `_PreserveAmmo`, `_TurretRecoil`, `_ChargeBoost`, `_SuppressionImmunity`, `_BurstTelemetry`, `_ProjectileTracking`, `_CETacticalManagerFix`, `TrajectoryWorkers`, `BallisticsTelemetryOverlay`, `TurretTargetingOverlay` (13 whole files), and the patch class inside `TurretLightPenaltyExtension.cs`, which Task 5 splits out.

---

### Task 0: Branches and reference docs

**Files:**
- Commit (AMC): `docs/archive/superpowers/research/2026-12-04-phase2-*.md`, this plan.
- Create (harness): branch `feature/dual-mode-standalone` from `main`.

- [ ] **Step 1:** In `$AMC`, confirm the branch is `feature/dual-mode-phase2` and the only untracked files are the three research files and this plan. Commit them: `docs: phase 2 plan and research inventories`.
- [ ] **Step 2:** In `$RTH`: `git checkout -b feature/dual-mode-standalone` from a clean `main`.
- [ ] **Step 3:** Record the starting point: run `bash $AMC/Source/build.sh` and `git -C $AMC status --short` (expect empty), then `cd $RTH/runner && node runner.js matrix $AMC/DevTools/dualmode/ce_regression.matrix.json --out=<scratch>/ce0.json && node $AMC/DevTools/dualmode/compare_reports.mjs $AMC/DevTools/dualmode/baseline/ce_regression.report.json <scratch>/ce0.json --case=ce-right-order --ignore=mode,info,modClass`. Expected: PASS. If it fails before any change, stop and report.

---

### Task 1 (harness): `def_dump` and `find_types`

**Files:**
- Create: `$RTH/Source/RimTestHarness/DefCommands.cs`
- Modify: `$RTH/Source/RimTestHarness/Commands.cs` (register; make `FormatReflectVal` internal), `$RTH/README.md` (Commands table)
- Test: `$RTH/runner/tests/def_commands.mjs`
- Rebuild and commit: `$RTH/Assemblies/RimTestHarness.dll`

**Interfaces:**
- Produces: command `def_dump {defName, type?, depth?}` → `{defName, defType, defClass, bases:[...], mod, tree}`.
  - `type`: a def type name; default `ThingDef`. A simple name that is not a vanilla type is tried as `CombatExtended.<name>` then `AbsolutelyMoreCannons.Standalone.<name>`.
  - `tree`: the def's public instance fields, recursively to `depth` (default 4): numbers, bools, strings and enums as values; a `Def` reference as `"<DefTypeSimpleName>:<defName>"`; a `System.Type` as its neutral name; lists as arrays (first 300 items); other objects as `{ "$class": <neutral name>, ...fields }`. Null and default-empty lists are omitted. Fields named `modContentPack`, `fileName`, `shortHash`, `index`, `debugRandomId`, `generated`, `modExtensions`' internals excepted, and any field starting with `cached` are skipped. Per-field exceptions become `"<error: message>"`.
  - **Neutral name:** a full type name with the prefix `CombatExtended.` or `AbsolutelyMoreCannons.Standalone.` replaced by `CE~.`, and `ProjectileImpactFX.` or `AbsolutelyMoreCannons.Standalone.ImpactFX.` replaced by `CE~.ImpactFX.`. `defClass` and `bases` use neutral names too, so a CE-mode dump and a Standalone dump of the same def compare equal where the two backends agree.
- Produces: command `find_types {prefix, limit?}` → `{count, types:[full names]}`: every loaded type whose namespace equals `prefix` or starts with `prefix + "."`, over all loaded assemblies.

- [ ] **Step 1: Write the failing test** `tests/def_commands.mjs` (pattern of `tests/mod_commands.mjs`; Core + Harmony + Harness, wait `menu`):
  - `def_dump {defName:"Turret_MiniTurret"}`: `defClass === "Verse.ThingDef"`, `tree.building.turretGunDef === "ThingDef:Gun_MiniTurret"`, `tree.statBases` contains an entry for `MaxHitPoints`, `tree.size` present, `mod === "ludeon.rimworld"`.
  - `def_dump {defName:"Bullet", type:"DamageDef"}`: `defType === "DamageDef"`.
  - `def_dump {defName:"NoSuchDef"}`: `ok:false`.
  - `find_types {prefix:"CombatExtended"}`: `count === 0`. `find_types {prefix:"RimTestHarness"}`: `count > 0`.
- [ ] **Step 2:** Run `cd $RTH/runner && node tests/def_commands.mjs`. Expected: FAIL (unknown command).
- [ ] **Step 3:** Implement both commands in `DefCommands.cs` with a `RegisterAll()` called from `Commands.RegisterAll()`. Cycle guard: a visited set of reference-type objects per call.
- [ ] **Step 4:** Rebuild the harness DLL; run the test. Expected: `PASS def_commands`. Run `node tests/mod_commands.mjs` too (still PASS).
- [ ] **Step 5:** Add README rows for both commands. Commit: `feat: def_dump and find_types commands`.

---

### Task 2 (harness): backend-neutral turret commands and `man_turret`

**Files:**
- Modify: `$RTH/Source/RimTestHarness/TurretCommands.cs`, `$RTH/README.md`
- Test: `$RTH/runner/tests/turret_commands.mjs`
- Rebuild and commit the DLL.

**Interfaces:**
- Consumes (the kernel contract; Task 8 implements it, CE already has it): turret property `CompAmmo`; on that comp `CurMagCount`, `MagSize`, `HasMagazine`, `UseAmmo`, `CurrentAmmo`, `SelectedAmmo`, `CurAmmoSet` (a def with list `ammoTypes`, each item having `ammo`), method `ResetAmmoCount(AmmoDef newAmmo = null)` which selects `newAmmo` (or keeps the current one) and fills the magazine; optional turret members `CompFireModes`, `isReloading`, `Active`.
- Produces: `TurretCommands.BackendType(string simpleName)` → `Reflect.T("CombatExtended."+n) ?? Reflect.T("AbsolutelyMoreCannons.Standalone."+n)`; used for `Building_TurretGunCE`, `AmmoDef`, `FireMode`, `AimMode`.
- Produces: `turret_ammo` and the `turret.ammo{magCount,magSize,hasMagazine,currentAmmo,selectedAmmo,useAmmo,ammoSet}` block of `query_things` work for either backend. Members a backend lacks are omitted, never thrown (`Reflect.GetterOrNull` / member-exists checks; `gun` falls back to the vanilla field). Error text names no backend: `"<def> has no ammo comp (not a CE or AMC Standalone turret)"`.
- Produces: `status.backend` = `"CE"`, `"Standalone"` or `"none"` (which of the two turret types resolves).
- Produces: command `man_turret {id, pawnId?, timeoutTicks?=600}` → `{turretId, pawnId, manned, curJob, canSetForcedTarget, ticksWaited}`. Spawns a `Colonist` of the turret's faction 3 cells south when `pawnId` is absent, gives the `ManTurret` job, and steps the game (the `Stepped` pattern of `tick`) until the turret's `CompMannable.MannedNow` is true or the timeout passes. `ok:false` with the reason when the turret has no `CompMannable`, the job is not accepted, or the timeout passes.

- [ ] **Step 1: Write the failing test** `tests/turret_commands.mjs`:
  - Case A (Core, Harmony, Harness; quicktest; wait `playing`): `status.backend === "none"`; spawn `Turret_Mortar` for the player on a clear cell (`find_cell`), `man_turret {id}` → `manned === true`, `canSetForcedTarget === true`; `query_things {id}` has no `turret.ammo` and no `ceError`; `turret_ammo {id}` → `ok:false` with the neutral message.
  - Case B (Core, Harmony, CE, AMC, Harness): `status.backend === "CE"`; spawn `Turret_20mmFlak38_Base`; `turret_ammo {id}` → `ammo.magCount === ammo.magSize > 0`; `man_turret {id}` → `manned === true`.
- [ ] **Step 2:** Run it. Expected: FAIL (`man_turret` unknown, `status.backend` missing).
- [ ] **Step 3:** Implement. Keep every existing response field name.
- [ ] **Step 4:** Rebuild; run the test (PASS both cases). Then prove CE mode is unchanged: run the CE regression comparison from Task 0 Step 3 (PASS) and `bash $AMC/DevTools/dualmode/run_scenarios.sh <scratch>/s.jsonl && node $AMC/DevTools/dualmode/compare_scenarios.mjs $AMC/DevTools/dualmode/baseline/scenarios.jsonl <scratch>/s.jsonl` (apply the "Known flaky checks" rule).
- [ ] **Step 5:** README rows. Commit: `feat: turret commands work for either backend; man_turret`.

---

### Task 3 (harness): telemetry for vanilla-based turrets and projectiles

**Files:**
- Create: `$RTH/Source/RimTestHarness/Telemetry/VanillaProbe.cs`
- Modify: `Telemetry/CeProbe.cs` (share event construction; `TryInstallAmcHook` no longer requires the CE probe), `HarnessMod.cs`, `Telemetry/TelemetryCommands.cs`, `Commands.cs` (status), `README.md`
- Test: `$RTH/runner/tests/vanilla_probe.mjs`
- Rebuild and commit the DLL.

**Interfaces:**
- Consumes (kernel contract, Task 8): kernel turrets derive from `RimWorld.Building_TurretGun` and call `base.Tick()`, `base.BeginBurst()`, `base.BurstComplete()` exactly when those things happen; kernel projectiles derive from `Verse.Projectile`, are launched through `Projectile.Launch(Thing, Vector3, LocalTargetInfo, LocalTargetInfo, ProjectileHitFlags, bool, Thing, ThingDef)` and end through `Projectile.Impact(Thing, bool)`.
- Produces: the same `events`, `proj_samples` and `turret_samples` rows the CE probe writes (R-H section 3 has the field-by-field meaning), from Harmony patches on those vanilla methods plus `Projectile` movement (verify by decompiling whether per-tick movement is in `Tick` or `TickInterval`, and patch the one that runs every tick) and projectile destruction.
  - `launch.detail` keeps the format `defName|speed=<F2>|launcher=<def or null>|target=<def#id or cell or none>`; `speed` is the def's projectile speed; `f1`,`f2` (angle, rotation) are 0 and the flat heading in degrees.
  - `impact.y` is the projectile's draw altitude; `impact.detail` as the CE probe writes it.
  - Turret `mag` comes from `TurretCommands`' backend resolver, `-1` when the turret has no ammo comp.
- Produces: the vanilla probe is installed only when the CE probe is not `Available`. `status.probe` = `"ce"`, `"vanilla"` or `"none"`; `status.ceProbe` keeps its meaning. `runs.meta` gains `|probe=<value>`.
- Produces: `mode_swap` events work with either probe.

- [ ] **Step 1: Write the failing test** `tests/vanilla_probe.mjs` (Core, Harmony, Harness; quicktest; `playing`): `status.probe === "vanilla"`; `telemetry_start`; spawn a player `Turret_MiniTurret` with `power:true` and a hostile pawn 10 cells away; `tick 600`; `events {type:"launch"}` has ≥ 1 row whose `detail` starts with `Bullet_MiniTurret|`; `events {type:"impact"}` ≥ 1; `events {type:"burst_begin"}` ≥ 1 with `id` = the turret; `turret_timeline {id}` has state rows; `samples` for one projectile id has ≥ 2 rows with changing `x` or `z`; `telemetry_stop`.
- [ ] **Step 2:** Run it. Expected: FAIL (`status.probe` undefined, no events).
- [ ] **Step 3:** Implement. Patch methods take `object __instance` or the vanilla type; no reference to AMC or CE types.
- [ ] **Step 4:** Rebuild; run the test (PASS). Then the CE no-regression pair from Task 2 Step 4 (in a CE run `status.probe === "ce"` and results are unchanged).
- [ ] **Step 5:** README: telemetry paragraph and `status` fields. Commit: `feat: telemetry probe for vanilla-based turrets and projectiles`.

---

### Task 4 (AMC): source layout and a two-backend build, no code change

**Files:**
- Move (git mv): `Source/Absolutely More Cannons - CE Version/` → `Source/AbsolutelyMoreCannons/`; its 96 `.cs` files into `Shared/` (82) and `BackendCE/` (the 14 listed under "File structure"; `TurretLightPenaltyExtension.cs` goes to `BackendCE/` whole in this task).
- Rename: the csproj to `AbsolutelyMoreCannons.csproj`; delete the stale `.sln` and `UpgradeLog.htm` if nothing references them.
- Create: `Source/AbsolutelyMoreCannons/Standalone/Placeholder.cs` (one internal empty static class in `AbsolutelyMoreCannons.Standalone`, so the Standalone build has an input).
- Modify: `Source/build.sh`, `Build.bat`, `Source/OpenTopGeometry.Tests/*.csproj` (link path), `README.md` (paths), `.gitignore` if needed, any other file that names the old folder (`grep -rn "CE Version" --include='*' . | grep -v '^./.git/'`).

**Interfaces:**
- Produces: `dotnet build AbsolutelyMoreCannons.csproj -c Release -p:Backend=CE` → `Payload/CE/AbsolutelyMoreCannons.dll`, compiling `Shared/**` + `BackendCE/**`, define `AMC_BACKEND_CE`, references as today.
- Produces: `-p:Backend=Standalone` → `Payload/Standalone/AbsolutelyMoreCannons.dll`, compiling `Standalone/**` only in this task (Task 8 adds `Shared/**`), define `AMC_BACKEND_STANDALONE`, no CE reference, no shim reference. `Backend` defaults to `CE`; any other value is a build error. Intermediate output is per backend (`obj/<Backend>/`), so the two builds never share `obj`.
- Produces: `build.sh` / `Build.bat` build loader, CE payload, Standalone payload, then run `check-refs` on the loader (as today) and on the Standalone payload (`--forbid CombatExtended --forbid UnityEngine.CoreModule`).

- [ ] **Step 1: Write the failing check.** Add to `build.sh` (and `Build.bat`) the Standalone build and its `check-refs` line. Run `bash Source/build.sh`. Expected: FAIL (no such project path / no Standalone output).
- [ ] **Step 2:** Do the moves with `git mv` and the csproj changes. No `.cs` file content changes in this task.
- [ ] **Step 3:** `bash Source/build.sh`. Expected: success, both payload DLLs exist.
- [ ] **Step 4: Prove the CE payload did not change.** `git status --short Payload/CE` — expected: unmodified (byte-identical). If it differs, decompile the committed and the new DLL whole (`ilspycmd <dll> -o <dir>`) and diff; the diff must be empty apart from attributes that record the build, otherwise find the cause before going on.
- [ ] **Step 5:** `dotnet run --project Source/OpenTopGeometry.Tests` and `Source/AMC.Loader.Tests` (both pass). Run the CE regression comparison (Task 0 Step 3). Update `DevTools/dualmode/phase1.matrix.json` case `no-ce-standalone-switch`: the Standalone payload now exists, so the loader no longer refuses. Expect `AmcMode.Summary` = `Standalone` and no "payload not found" error; drop the case's error-count expectations (the shared XML cannot load cleanly without the kernel until Task 9, which replaces this case). Run `node runner.js matrix … phase1.matrix.json`: all seven cases PASS.
- [ ] **Step 6:** Commit both payload DLLs and the moves: `build: split payload source into Shared and BackendCE; add the Standalone build`.

---

### Task 5 (AMC): the backend seam in shared code

**Files:**
- Create: `Shared/Backend.cs`, `Shared/TurretTrackingUtility.cs`, `BackendCE/GlobalUsings.cs`, `BackendCE/HarmonyPatches_LightPenalty.cs`
- Modify: the 34 files that bind CE symbols (R-CS part 1 and its appendix list every `using` and every qualified use); `Shared/DevAgentBridge.cs` (drop the unused `using`)
- Move: `TurretLightPenaltyExtension.cs` back to `Shared/` holding only the `DefModExtension`; its patch class goes to the new `BackendCE` file.

**Interfaces:**
- Produces (`Shared/Backend.cs`, namespace `AbsolutelyMoreCannons`):
  ```csharp
  public static class Backend
  {
      public const bool IsCE;                 // true in the CE build
      public const string Namespace;          // "CombatExtended" | "AbsolutelyMoreCannons.Standalone"
      public static string FullName(string simpleName);   // Namespace + "." + simpleName
      public static Type Type(string simpleName);         // cached AccessTools.TypeByName(FullName(...)); null when absent
  }
  ```
- Produces: `BackendCE/GlobalUsings.cs` = `global using CombatExtended;` and `global using CEBackend = CombatExtended;`. No file in `Shared/` has a `using CombatExtended…;` line; a use of a CE sub-namespace is written `CEBackend.Compatibility.X` / `CEBackend.Utilities.X`; a qualified use of the root namespace is written `CEBackend.X`. If the global import makes a simple name ambiguous in some file, qualify it at the use site.
- Produces: no string literal in `Shared/` contains `CombatExtended` except in `Backend.cs`. Every `"CombatExtended.X"` becomes `Backend.Type("X")` or `Backend.FullName("X")`; `Type.GetType("CombatExtended.CompAmmoUser, CombatExtended")` becomes `Backend.Type("CompAmmoUser")`. The six lookups that already find nothing in this CE build (R-CS 7.3) keep finding nothing.
- Produces: `TurretTrackingUtility` in its own shared file, unchanged.
- Produces: the `PatchAll` call in `HarmonyPatches` logs with `Log.Error` when it throws (today it logs only with a debug setting on).

- [ ] **Step 1: Write the failing check** `DevTools/dualmode/check_shared_seam.sh`: fails if `grep -rn "CombatExtended" Source/AbsolutelyMoreCannons/Shared --include=*.cs` prints anything outside `Backend.cs`, if any `#if` appears in `Shared/` outside `Backend.cs`, or if any `*.xml` under `$AMC/Patches` contains `CombatExtended.` or `ProjectileImpactFX.` (shared patch files are not translated, so they must not name CE classes). Run it. Expected: FAIL with the current `Shared/` hits listed.
- [ ] **Step 2:** Make the edits. Behaviour in the CE build must be the same: this task changes how names are written, not what they resolve to.
- [ ] **Step 3:** `bash DevTools/dualmode/check_shared_seam.sh` (PASS) and `bash Source/build.sh` (success).
- [ ] **Step 4: Prove CE mode did not change.** Run the CE regression comparison. Then compare the full Harmony patch list, not only its count: the `harmony_patches` probe of the new report against the baseline report must list the same (owner, target type, target method, patch kind) rows. `compare_reports.mjs` already compares that probe; if it only compares counts, extend it to compare the rows and say so in the report.
- [ ] **Step 5:** `bash DevTools/dualmode/run_scenarios.sh` + `compare_scenarios.mjs` against the baseline ("Known flaky checks" rule applies).
- [ ] **Step 6:** Commit with the rebuilt CE DLL: `refactor: shared code reaches Combat Extended through one seam`.

---

### Task 6 (AMC): the XML translator

**Files:**
- Create: `Standalone/XmlTranslator.cs` (no `Verse`/`RimWorld`/Harmony types; only `System.Xml`), `Source/AMC.Translator.Tests/AMC.Translator.Tests.csproj` + `Program.cs` (console runner in the style of `AMC.Loader.Tests`, linking `XmlTranslator.cs`)
- Modify: `Source/build.sh`, `Build.bat` (nothing to build; tests are run by the gate), README "Building" if it lists test projects.

**Interfaces:**
- Produces:
  ```csharp
  namespace AbsolutelyMoreCannons.Standalone
  {
      public static class XmlTranslator
      {
          public const string CeFrom = "CombatExtended.";       public const string CeTo = "AbsolutelyMoreCannons.Standalone.";
          public const string FxFrom = "ProjectileImpactFX.";   public const string FxTo = "AbsolutelyMoreCannons.Standalone.ImpactFX.";
          public static string TranslateName(string s);          // rewrites a leading CeFrom/FxFrom, else returns s unchanged (same reference)
          public static int Translate(XmlDocument doc);          // returns the number of rewrites; idempotent
          // Translates the documents whose owner is `own` (reference equality); skips null documents and other owners;
          // never throws: a failing document is reported through onError and skipped. Returns (files changed, names rewritten).
          public static (int files, int names) TranslateOwned<TOwner>(IEnumerable<(TOwner owner, XmlDocument doc, string name)> assets,
              TOwner own, Action<string, Exception> onError) where TOwner : class;
      }
  }
  ```
  `Translate` rewrites, anywhere in the document: element names that start with a prefix (the element is replaced by a renamed copy keeping attributes, children and position); `Class` attribute values that start with a prefix; text nodes whose trimmed value starts with a prefix and contains no whitespace. It does not touch comments, other attributes, or text where the prefix is not at the start.

- [ ] **Step 1: Write the failing tests** (each prints its name; the runner prints `ALL PASS` or exits 1):
  - `def_element`: `<Defs><CombatExtended.AmmoSetDef><defName>A</defName></CombatExtended.AmmoSetDef></Defs>` → root child is named `AbsolutelyMoreCannons.Standalone.AmmoSetDef`, `defName` kept; returns 1.
  - `class_attr`: `<ThingDef Class="CombatExtended.AmmoDef" ParentName="P">` → `Class="AbsolutelyMoreCannons.Standalone.AmmoDef"`, `ParentName` untouched.
  - `text_nodes`: `<thingClass>CombatExtended.ProjectileCE_Explosive</thingClass>`, `<verbClass> CombatExtended.Verb_ShootCE </verbClass>` (padded) and `<compClass>CombatExtended.CompVerbDisabler</compClass>` are rewritten.
  - `impact_fx`: `<li Class="ProjectileImpactFX.EffectProjectileExtension">` → `AbsolutelyMoreCannons.Standalone.ImpactFX.EffectProjectileExtension`.
  - `amc_classes_untouched`: `Class="AbsolutelyMoreCannons.ProjectilePropertiesCE"` and `<thingClass>AbsolutelyMoreCannons.ProjectileCE_Airburst</thingClass>` unchanged; returns 0.
  - `not_a_prefix`: text `Uses CombatExtended.AmmoDef internally`, an attribute `Name="CombatExtended.X"`, a comment containing `CombatExtended.AmmoDef`, and a defName `CombatExtendedThing` are unchanged.
  - `ammo_link_form`: `<ammoTypes><Ammo_X>Bullet_X</Ammo_X></ammoTypes>` unchanged.
  - `idempotent`: translating twice gives the same `OuterXml` and the second call returns 0.
  - `nested_and_order`: a renamed element keeps its place among siblings and its nested `li Class="CombatExtended…"` children are rewritten too.
  - `foreign_owner_untouched`: `TranslateOwned` with two assets holding the same CE-vocabulary document, owners `a` and `b`, `own = a`: only `a`'s document changes; result `(1, n)` with `n > 0`.
  - `broken_asset_skipped`: assets `[(a, null, "x"), (a, validDoc, "y")]`: no exception, `validDoc` translated; and when `Translate` is made to fail for one document (pass a document whose root was removed), `onError` is called once with that asset's name and the others are still translated.
  - `real_file`: load `Common/Defs/…/` one real ammo file and one real turret-gun file (pick paths that exist; resolve from the repo root), translate, and assert the serialised result contains neither `CombatExtended.` nor `ProjectileImpactFX.` outside comments.
- [ ] **Step 2:** `dotnet run --project Source/AMC.Translator.Tests`. Expected: FAIL to compile (`XmlTranslator` missing).
- [ ] **Step 3:** Implement `XmlTranslator`.
- [ ] **Step 4:** Run the tests. Expected: `ALL PASS`. `bash Source/build.sh` still succeeds (the Standalone payload now contains `XmlTranslator`).
- [ ] **Step 5:** Commit with the rebuilt Standalone DLL: `feat: translate Combat Extended class names in AMC's XML for Standalone mode`.

---

### Task 7 (AMC): kernel data model — what the XML parses into

**Files:**
- Create: `Standalone/Data/*.cs` (one file per group: ammo defs, projectile properties, verb properties, comp properties, def extensions, enums)
- Create: `Source/Tools/AmcBuildTools` command `check-xml-fields`
- Delete: `Standalone/Placeholder.cs`

**Interfaces:**
- Produces, in `AbsolutelyMoreCannons.Standalone` unless noted, each with **every field AMC's XML sets on it** (R-XML section 2 lists them per class with CE's declared type; section 3 for verbs) under the same name, with a type the game's XML loader fills from the same XML:
  - Defs: `AmmoDef : ThingDef`; `AmmoSetDef : Def` with `List<AmmoLink> ammoTypes` and `string similarTo` (a string on purpose: it must not cross-reference CE ammo sets, R-XML finding 2); `AmmoCategoryDef : Def`.
  - `AmmoLink` with `AmmoDef ammo`, `ThingDef projectile` and a `LoadDataFromXmlCustom(XmlNode)` that reads the form `<Ammo_X>Bullet_X</Ammo_X>` (element name = ammo defName, text = projectile defName; exactly one child; an error is logged for any other shape).
  - `ProjectilePropertiesCE : ProjectileProperties`, with nested-type fields `List<SecondaryDamage> secondaryDamage` and `TravelingShellProperties shellingProps`; `SecondaryDamage`; `TravelingShellProperties`.
  - `VerbPropertiesCE : VerbProperties`; `VerbProperties_CIWS : VerbPropertiesCE` (abstract); `VerbProperties_CIWSProjectile`, `VerbProperties_CIWSSkyfaller`.
  - Comp properties: `CompProperties_AmmoUser`, `CompProperties_AmmoListUser : CompProperties_AmmoUser`, `CompProperties_Fragments`, `CompProperties_FireModes`, `CompProperties_Charges`, `CompProperties_ExplosiveCE`, `CompProperties_FireArc`, `CompProperties_CIWSImpactHandler`. Each constructor sets `compClass` to the kernel comp of the matching name (Task 8 creates them; in this task declare the comp classes as empty `ThingComp` subclasses in `Standalone/Comps/` so this task compiles).
  - Extensions: `NonSnapTurretExtension`, `GunDrawExtension`, `MultiBarrelExtension`, `ModExtension_AutoLoaderGraphics`, `ThingDefExtensionCE`, and `ImpactFX.EffectProjectileExtension` in the sub-namespace.
  - Enums with at least CE's member names AMC's XML or shared code uses: `AimMode`, `FireMode`, `RecoilPattern` (R-XML 2b, R-CS 2.1).
- Produces: `AmcBuildTools check-xml-fields <defsDir> <payload.dll> <Assembly-CSharp ref dll>`: parses every `*.xml` under `<defsDir>`; for each element whose name or `Class` attribute starts with `CombatExtended.` or `ProjectileImpactFX.` it finds the translated type in `<payload.dll>` (read with `System.Reflection.MetadataLoadContext`, resolving bases in the reference DLL) and checks that every direct child element name is a field of that type or a base (exact, then case-insensitive, then a `LoadAlias` attribute), skipping `li` children and types that declare `LoadDataFromXmlCustom`. It also checks the two implied types (`secondaryDamage/li` → `SecondaryDamage`, `shellingProps` → `TravelingShellProperties`). Prints each missing type and each missing `Type.field` with one example file, and exits 1 if there are any. It covers CE-prefixed classes only; AMC's own classes are checked by the game load in Task 9.

- [ ] **Step 1: Write the failing check.** Implement `check-xml-fields` first; run `dotnet run --project Source/Tools/AmcBuildTools -- check-xml-fields Common/Defs Payload/Standalone/AbsolutelyMoreCannons.dll <Krafs Assembly-CSharp.dll>`. Expected: FAIL listing 28 missing types.
- [ ] **Step 2:** Write the data classes until the check prints nothing and exits 0. Field types follow R-XML's "declared C# type in CE" column, with kernel types substituted for CE types and `string` for def references the spec says must not resolve (`similarTo`, `casingMoteDefname`, `casingFilthDefname` are already strings in CE).
- [ ] **Step 3:** Add `check-xml-fields` to `build.sh`/`Build.bat` after the Standalone build. `bash Source/build.sh` succeeds; `check-refs` on the Standalone payload passes.
- [ ] **Step 4:** Commit with the Standalone DLL: `feat: kernel data model for AMC's XML`.

---

### Task 8 (AMC): kernel runtime surface — the Standalone payload compiles the shared code

**Files:**
- Create: `Standalone/GlobalUsings.cs`, `Standalone/Things/*.cs`, `Standalone/Verbs/*.cs`, `Standalone/Comps/*.cs`, `Standalone/Util/*.cs`, `Standalone/Stubs/VLSTrajectoryWorker.cs`
- Modify: `AbsolutelyMoreCannons.csproj` (Standalone compiles `Shared/**` + `Standalone/**`)
- Create: `AmcBuildTools` command `check-types`

**Interfaces:**
- Consumes: Task 5's seam, Task 7's data classes.
- Produces: `Standalone/GlobalUsings.cs` = `global using AbsolutelyMoreCannons.Standalone;` and `global using CEBackend = AbsolutelyMoreCannons.Standalone;`.
- Produces: kernel types with these bases, offering the members the **shared** files use (R-CS 2.1 gives each CE type's members with their types and which file uses them; 2.2 the members reached by string; 2.3 the parameter names Harmony binds). Take a member's name, type and meaning from R-CS; write the body yourself.
  - `Building_TurretGunCE : RimWorld.Building_TurretGun`; `Building_Turret_MultiVerbs : Building_TurretGunCE`; `Building_CIWS_CE : Building_Turret_MultiVerbs`; `Building_AutoloaderCE : Building`; `AmmoThing : ThingWithComps`.
  - `ProjectileCE : Verse.Projectile` (abstract) with `public virtual void Impact(Thing hitThing)` (the method AMC's five impact patches target; parameter name `hitThing`); `BulletCE : ProjectileCE`; `ProjectileCE_Explosive : ProjectileCE`.
  - `Verb_LaunchProjectileCE : Verse.Verb` or a vanilla launch verb (your choice); `Verb_ShootCE : Verb_LaunchProjectileCE`; `Verb_ShootMortarCE : Verb_ShootCE`; `VerbCIWS`, `VerbCIWSProjectile`, `VerbCIWSSkyfaller` deriving from `Verb_ShootCE`.
  - Comps: `CompAmmoUser`, `CompAmmoListUser`, `CompFireModes`, `CompCharges`, `CompExplosiveCE`, `CompFragments`, `CompFireArc`, `CompVerbDisabler`, `CompCIWSImpactHandler`, `CompCIWSImpactHandler_Projectile`.
  - Statics and helpers the shared files call: `CE_Utility`, `CollisionVertical`, `GenExplosionCE`, `AmmoUtility`, `CE_ThingDefOf` (only the fields shared code reads), `Compatibility.BlockerRegistry`, `Compatibility.Multiplayer` (`InMultiplayer` is always false), `Utilities.GenClosest` if a shared file uses it.
  - `AbsolutelyMoreCannons.VLSTrajectoryWorker` (namespace `AbsolutelyMoreCannons`, in `Standalone/Stubs/`): exists so the XML value resolves; guided flight is phase 5.
  - Harness contract (Tasks 2 and 3): `Building_TurretGunCE.CompAmmo`; `CompAmmoUser` members `CurMagCount`, `MagSize`, `HasMagazine`, `UseAmmo`, `CurrentAmmo`, `SelectedAmmo`, `CurAmmoSet`, `ResetAmmoCount(AmmoDef newAmmo = null)`, and magazine state saved in `PostExposeData`; overrides of `Tick`, `BeginBurst`, `BurstComplete`, `Launch`, `Impact` call the vanilla base.
- Behaviour in this task: members may return neutral values (no arc limit, no fragments, no charges). Task 10 gives the firing path its behaviour; later phases the rest. A member is **not** added just to keep a file compiling if the file's mechanic is "Off" in the spec's mapping table or needs CE's internal control flow: that file belongs in `BackendCE/`. If a shared file turns out to need that, stop and report it instead of growing the kernel.
- Produces: `AmcBuildTools check-types <dll> <ref dlls…>`: loads every type of the DLL with `MetadataLoadContext` and fails if a base type, field type or method signature type cannot be resolved, or if any type's namespace is `CombatExtended` or starts with `CombatExtended.`.

- [ ] **Step 1: Write the failing check.** Switch the Standalone compile set to `Shared/**` + `Standalone/**`; add `check-types` to the build scripts for the Standalone payload. `bash Source/build.sh`. Expected: FAIL with compile errors naming the missing kernel types and members.
- [ ] **Step 2:** Add kernel types and members until the Standalone build has 0 errors. Keep a table in your report: kernel member → shared file(s) that need it.
- [ ] **Step 3: Audit double application (Review Focus 4).** For each of the vanilla-target Harmony patches in R-CS part 3 and each `is Building_TurretGun` branch in `Shared/`, decide what happens for a kernel turret, which is both types. Where the CE branch and the vanilla branch would both act, make the kernel path take the CE branch only, at the call site, using a type test (not `#if`). Put the table (site, before, decision) in the report. CE-build behaviour must not change: in the CE build no object is both types.
- [ ] **Step 4:** `bash Source/build.sh` succeeds: both payloads, `check-refs`, `check-xml-fields`, `check-types`, `check_shared_seam.sh`.
- [ ] **Step 5:** CE regression comparison (PASS; the CE payload must be byte-identical to Task 5's unless Step 3 edited shared code, in which case the Harmony row comparison and the scenario comparison must pass).
- [ ] **Step 6:** Commit with both DLLs: `feat: Standalone kernel surface; the shared code compiles against either backend`.

---

### Task 9 (AMC): stand-in defs, load folders, and the first clean Standalone load

**Files:**
- Create: `Standalone/Defs/*.xml`, `Standalone/Patches/Chemfuel.xml`, `Standalone/StandaloneBootstrap.cs`
- Modify: `LoadFolders.xml`, `Source/AMC.Loader/ModeDecision.cs`, `LoaderMod.cs`, `Source/AMC.Loader.Tests/Program.cs`
- Create: `DevTools/dualmode/phase2.matrix.json`, `DevTools/dualmode/def_parity.mjs`, `DevTools/dualmode/parity.ignore.json`
- Modify: `DevTools/dualmode/phase1.matrix.json` (move `no-ce-standalone-switch` to the phase 2 matrix)

**Interfaces:**
- Consumes: `XmlTranslator.Translate`, the kernel, harness `def_dump`, `find_types`, `reload_playdata`.
- Produces: `StandaloneBootstrap : Verse.Mod` (Standalone payload only, no settings category). Its constructor applies one Harmony prefix (id `AbsolutelyMoreCannons.Standalone.XmlTranslator`) to `LoadedModManager.CombineIntoUnifiedXML`; the prefix passes the `LoadableXmlAsset`s (`mod`, `xmlDoc`, `name`) to `XmlTranslator.TranslateOwned` with the content pack the bootstrap was constructed with as `own`, logs one line `[AMC] Standalone: translated <n> names in <m> files`, and never throws (an exception is logged once as an error naming the file). It is applied once per process.
- Produces: `LoadFolders.xml` v1.7: `/`, `Common`, and `Standalone` with `IfModNotActive="CETeam.CombatExtended"`.
- Produces (loader, pure, unit-tested): `ModeDecision.ReconcileFolders(AmcModeKind mode, IReadOnlyList<string> folders, string standaloneFolder)` → the folder list to use: in CE mode the Standalone folder is removed if present; in Standalone mode it is present exactly once, before the folders that were there; order of the others is kept. `LoaderMod` applies it to `foldersToLoadDescendingOrder` when it applies a CE or Standalone decision, including on in-process reload.
- Produces: `Standalone/Defs` — stand-ins carrying the same `defName`/`Name` the shared XML refers to (R-XML 4c has CE's XML for each parent; 5a/5c the defs and their CE files; 5d what each needs):
  - StatDefs `Bulk`, `SightsEfficiency`, `ShotSpread`, `SwayFactor`, `AimingAccuracy`, `NightVisionEfficiency_Weapon`, `ReloadSpeed`: CE's label-independent values (default, min, max, category, format); no CE stat parts or workers.
  - Abstract parents `AmmoBase`, `MediumAmmoBase`, `HeavyAmmoBase`, `BaseBulletCE`, `BaseFragment`, `BaseExplosiveBullet`, `AmmoRecipeBase`, `AdvancedAmmoRecipeBase`, `Base20x102mmNATOBullet`, `BaseTurretGun`, with CE's values, class names written in CE vocabulary (they are translated like the rest; put them where the translator sees them, i.e. in this mod's pack). `AmmoBase` leaves `menuHidden` and `destroyOnDrop` at the game's defaults (CE sets them and clears them again in code; phase 3 decides).
  - Ammo categories: `GrenadeHE`, `ExplosiveAP`, `GrenadeIncendiary`, `Sabot`, `ArmorPiercing`, `GrenadeHETF`, `RocketHEAT`, `Antigrain`, `IncendiaryAP`.
  - Damage defs `Bomb_Secondary`, `Flame_Secondary`, `Fragment`; fleck `Fleck_SparkThrownFast`; casing flecks `Fleck_BigShell`, `Fleck_RifleAmmoCasings_HighCal` and filth `Filth_CannonAmmoCasings`, `Filth_RifleAmmoCasings_HighCal`; projectiles `Fragment_Small`, `Fragment_Large`; ThingCategoryDef `Ammo` and the categories the two ammo families below sit in; ConceptDef `CE_MortarDirectFire`; ResearchProjectDef `CE_AdvancedAmmo`; ThingDef `UnfinishedAmmo`.
  - The two CE ammo families AMC uses directly: `AmmoSet_30x173mmNATO` with its ammo and bullet defs and their parents, and the four `Ammo_20x102mmNATO_*` items with `Bullet_20x102mmNATO_AP` and their parents. Their recipes are phase 3.
- Produces: `Standalone/Patches/Chemfuel.xml`: replaces `FSX` and `Prometheum` with `Chemfuel` wherever AMC's defs reference them (R-XML 5a: 93 + 1 references), keeping counts. The xpaths select by AMC def (`defName` or `@Name`), not globally, so no other mod's XML is changed.
- Produces: `def_parity.mjs <report.json> --ce=<case name> --standalone=<case name> [--ignore=parity.ignore.json]`: reads two cases of one matrix report whose probes hold `defs` lists per def type and `def_dump` trees under the same probe names; fails if a def name present for AMC in CE mode is missing in Standalone mode, or if a `def_dump` tree differs at a path that exists in the Standalone tree and is not matched by an ignore entry (`{path, reason}`; a path may end with `*`). Paths that exist only in the CE tree are counted and printed, not failed.

- [ ] **Step 1: Write the failing loader tests** in `AMC.Loader.Tests`: `ReconcileFolders` for CE mode with and without the Standalone folder in the list; Standalone mode with it missing, present once, present twice; order kept; empty list. Run: FAIL to compile.
- [ ] **Step 2:** Implement `ReconcileFolders` and its use in `LoaderMod`. Tests: `ALL PASS`.
- [ ] **Step 3: Write the failing matrix** `phase2.matrix.json` (controls `plain` = Core, Harmony, Harness and `ce` = Core, Harmony, CE, Harness; `find_types` etc. as probes):
  - `standalone-load`: Core, Harmony, AMC, Harness; `extra: "-AmcStandalone"`; baseline `plain`; expect `unexpectedErrors: 0`; `AmcMode.Summary` is `Standalone`; `find_types {prefix:"CombatExtended"}` count 0; `mod_info` shows the payload path ends with `Payload/Standalone/AbsolutelyMoreCannons.dll` (use `contains` with a path fragment free of separators) and load folders include `Standalone`; `defs {mod:<amc>, type:"ThingDef"}` count ≥ 409; `defs` with `type:"AbsolutelyMoreCannons.Standalone.AmmoSetDef"` count ≥ 47 (46 AMC sets + the 30x173 stand-in); `def_dump` of `Turret_20mmFlak38_Base` has `tree.thingClass === "CE~.Building_TurretGunCE"`; the log contains the `[AMC] Standalone: translated` line once.
  - `standalone-reload`: same, then probe `reload_playdata`, then the same def-count probes; expect equal counts, 0 unexpected errors, and `harmony_patches` shows exactly one prefix on `CombineIntoUnifiedXML` owned by the translator id.
  - `standalone-switch-with-ce`: Core, Harmony, CE, AMC, Harness with `-AmcStandalone`: mode `CE`, load folders do not include `Standalone`, baseline `ce`, 0 unexpected errors.
  - `no-ce-no-switch`: Core, Harmony, AMC, Harness: still refused with exactly one error "this build requires Combat Extended.", 0 AMC defs.
  - `ce-right-order` (copied from phase 1) with added probes for parity: `defs` lists for ThingDef, RecipeDef, ResearchProjectDef and `def_dump` for 6 defs: `Turret_20mmFlak38_Base`, its gun def, one howitzer base and gun, one ammo def, one ammo set.
  Run `node runner.js matrix … phase2.matrix.json`. Expected: FAIL (`standalone-load` has errors or is refused).
- [ ] **Step 4:** Add `StandaloneBootstrap`, `LoadFolders.xml`, the stand-in defs and the Chemfuel patch. Iterate on `--only=standalone-load` until it reports 0 unexpected errors. Each error names what is missing; fix it in `Standalone/Defs`, `Standalone/Patches` or the kernel data classes, never in `Common/Defs`. Write fresh label and help text for player-visible stand-ins.
- [ ] **Step 5:** Run the whole phase 2 matrix (all cases PASS) and the phase 1 matrix (the remaining six cases PASS).
- [ ] **Step 6: Parity.** Give `standalone-load` the same `defs` and `def_dump` probes as `ce-right-order` (def types by simple name where the type is a kernel one), then `node DevTools/dualmode/def_parity.mjs <report> --ce=ce-right-order --standalone=standalone-load --ignore=DevTools/dualmode/parity.ignore.json`. Add ignore entries only for differences that the spec makes intentional (FSX/Prometheum → Chemfuel, `similarTo`, values CE changes in code after loading such as tradeability and `menuHidden`), each with its reason. Expected: PASS.
- [ ] **Step 7:** CE regression comparison (PASS). Commit: `feat: Standalone mode loads every def with no errors`.

---

### Task 10 (AMC): turrets fire flat shots from a magazine

**Files:**
- Modify: `Standalone/Things/Building_TurretGunCE.cs`, `Standalone/Things/ProjectileCE*.cs`, `Standalone/Verbs/*.cs`, `Standalone/Comps/CompAmmoUser.cs`
- Create: `DevTools/dualmode/standalone_fire.mjs`

**Interfaces:**
- Consumes: harness `man_turret`, `turret_ammo`, `turret_order_attack`, telemetry `events`; `status.backend`.
- Produces (behaviour, Standalone payload):
  - **Magazine.** `CompAmmoUser` holds `CurMagCount` (0 on spawn), `MagSize` from its props, `CurrentAmmo` (defaults to the first ammo of `CurAmmoSet`), and `CurAmmoProjectile` = the projectile linked to `CurrentAmmo` in `CurAmmoSet`. `ResetAmmoCount` fills the magazine. `TryReduceAmmoCount(int n)` returns false and changes nothing when fewer than `n` rounds remain. State survives save and load.
  - **Turret.** Vanilla targeting, warm-up, burst, cooldown, manning and power are kept. With an empty magazine the turret does not start a burst and its inspect string has a line saying it has no ammo. A burst that empties the magazine stops.
  - **Verb.** `Verb_ShootCE` fires one projectile per shot: the def is `CurAmmoProjectile`, or `verbProps.defaultProjectile` when the gun has no ammo comp; it consumes `ammoConsumedPerShotCount` rounds (at least 1) per shot; it launches from the turret's draw position straight at the target with hit flags that let it hit the intended target and anything in the way; no spread yet (phase 5). `Verb_ShootMortarCE` fires the same way for now. On a CIWS turret the ordinary shoot verb is the one used; CIWS verbs are never selected.
  - **Projectile.** Flat flight at the XML speed (vanilla `Projectile` movement). On impact the vanilla override calls `Impact(Thing hitThing)` once, then the vanilla base. `BulletCE.Impact` applies the def's damage def and amount to the thing hit. `ProjectileCE_Explosive.Impact` makes a vanilla explosion at the impact cell with the XML `explosionRadius`, damage def and amount; when the radius is 0 it behaves as a bullet. Fragments, secondary damage, penetration scaling and airburst are phase 5: their comps do nothing here.
- Produces: `standalone_fire.mjs --port=<n> --turret=<def> --case=<name>` against an already running game of either mode (exit 0 pass, 1 fail, 2 setup error; one JSON line `{case, turret, backend, pass, details}`, `backend` from `status.backend`), cases:
  - `fire`: fresh quicktest game; spawn the turret for the player with power; `man_turret` if it has `CompMannable`; `turret_ammo`; spawn a hostile pawn in front of the turret at a distance inside the verb's range and beyond its minimum range (15 cells when that fits); `turret_order_attack`; tick up to 3000; pass when `launch` ≥ 1 with the turret or its gunner as launcher, `impact` ≥ 1, `turret.ammo.magCount` dropped by the number of launches × rounds per shot, and no new error in `log`.
  - `empty-then-load`: same setup without `turret_ammo`; tick 600: 0 launches, 0 new errors, inspect string mentions ammo; then `turret_ammo`, tick 1500: ≥ 1 launch.
  - `save-load`: after `fire`, `save_game`, `load_save`, and the turret's `magCount` and `currentAmmo` are what they were.

- [ ] **Step 1: Write the failing scenario** `standalone_fire.mjs` and run it against a Standalone game for `Turret_20mmFlak38_Base` (manned autocannon), one unmanned turret def (pick one whose base has no `CompMannable`; if every AMC turret is manned, say so in the report and use a second manned one) and `Turret_152mmMsta_indirect_Base` (howitzer): launch the game with `node $RTH/runner/runner.js launch --mods=ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness --extra="-AmcStandalone" --port=18620 --savedata=<dir>`. Expected: FAIL (no launches).
- [ ] **Step 2:** Implement the behaviour above.
- [ ] **Step 3:** All three cases pass for the three turrets in Standalone mode. Run the `fire` case for `Turret_20mmFlak38_Base` against a CE-mode game as well (CE mod list, no switch): it must pass too, which shows the script measures the same thing in both modes (retry up to 3 times for the known zero-shot runs, `docs/TODO.md` item 5).
- [ ] **Step 4:** Phase 2 matrix (PASS), CE regression comparison (PASS).
- [ ] **Step 5:** Commit with the Standalone DLL: `feat: Standalone turrets fire from a magazine`.

---

### Task 11 (AMC): every turret, both modes; the phase 2 gate; docs

**Files:**
- Create: `DevTools/dualmode/turret_smoke.mjs`, `DevTools/dualmode/run_phase2.sh`
- Modify: `README.md` ("Load modes", "Building"), the design doc (status line; "Interim behaviour" note that the switch now reaches a loadable Standalone mode), `docs/TODO.md`, this plan ("Outcome" section)

**Interfaces:**
- Produces: `turret_smoke.mjs --port=<n> [--only=<def>] --out=<file.jsonl>` against an already running game of either mode: lists turret building defs from the game (`defs` filtered to AMC, then `def_dump` → those whose `tree.building.turretGunDef` exists; expect 56), and for each runs the `fire` case of Task 10 in a fresh quicktest game, up to 3 attempts when the result is a setup error or 0 launches. Writes one line per turret `{turret, pass, attempts, launches, impacts, newErrors, reason}` and a summary line; exit 1 if any turret failed.
- Produces: `run_phase2.sh` — stops at the first failure, prints `PHASE 2 GREEN` at the end:
  1. `Source/build.sh` and a clean `git status` for `Assemblies` and `Payload`.
  2. `AMC.Loader.Tests`, `AMC.Translator.Tests`, `OpenTopGeometry.Tests`, `check_shared_seam.sh`.
  3. Phase 1 matrix, phase 2 matrix, `def_parity.mjs`.
  4. CE regression comparison; broken-payload and stale-assembly checks from phase 1.
  5. `turret_smoke.mjs` against a Standalone game it launches (must be 56/56).
  6. `turret_smoke.mjs` against a CE-mode game it launches (reported; a turret that fails here is compared with the same run on the commit before phase 2 — if it fails there too it goes to `docs/TODO.md` and does not fail the gate).
  7. CE scenario regression with the "Known flaky checks" rule.

- [ ] **Step 1:** Write `turret_smoke.mjs`; run it in Standalone mode. Expected at first: some turrets fail. Fix kernel defects it finds. A shared feature that throws in Standalone mode and cannot be fixed by a kernel member behaving sensibly is switched off for Standalone at its entry point with `if (!Backend.IsCE) return;` and a comment `// PHASE4: <feature>`, and listed in the Outcome section; it is not ported in this phase.
- [ ] **Step 2:** Standalone: 56/56. CE mode: run and classify failures as the gate describes.
- [ ] **Step 3:** Write `run_phase2.sh`; run it. Expected: `PHASE 2 GREEN`.
- [ ] **Step 4:** Docs. README "Load modes": what Standalone mode is today (developer switch only; loads all defs; turrets fire from a magazine filled by dev tools; reloading by colonists, accuracy, explosions' fragments and the rest come in later phases). Add to `docs/TODO.md` the non-blocking findings of the research: `DevAgentBridge` opens a TCP listener on every start (R-CS 7.3); `OpenTopShield.cs` tests AMC's own `ProjectilePropertiesCE` where CE's was probably meant; six reflection lookups that find nothing in this CE build; duplicate suppression patches in two files; plus anything parked during this phase.
- [ ] **Step 5:** Append "Outcome" to this plan: what was built, the `PHASE4:` switches, CE-mode smoke failures, open items. Commit: `test: phase 2 gate; docs`.

---

## Decisions made in this plan (the spec left them to the builder)

1. **The 14 CE-only files stay CE-only in this phase.** They patch CE's internal turret and verb control flow. Their gameplay (target tracking, prioritize closest, spray discipline, preserve ammo, recoil, light penalty) comes to Standalone mode in phases 4 and 5 as kernel calls into the shared decision classes, which already live in `Shared/`.
2. **Shared feature code is compiled and active in Standalone mode from this phase**, against a kernel whose members are real but mostly neutral. Phase 4 makes each feature correct and tests it; this phase only requires that nothing throws.
3. **The kernel turret is a vanilla `Building_TurretGun`** (spec), so shared code that treats CE and vanilla turrets differently is audited once (Task 8 Step 3).
4. **Indirect-fire turrets fire flat in this phase.** Overhead shells and charges are phase 5.
5. **`similarTo` is a string in the kernel**, so seven references to CE ammo sets need no stand-ins (R-XML finding 2).
6. **Ammo hidden/destroy-on-drop flags** of CE's `AmmoBase` are not copied; phase 3 (bench and trader injector) decides.
7. **The CE scenario comparison tolerates the two known flaky cases** recorded in `docs/TODO.md`; nothing else.

---

## Outcome (2026-12-04)

All tasks done on `feature/dual-mode-phase2` (AMC, `a98e55f..` this commit) and `feature/dual-mode-standalone` (RimTestHarness, `a5e9b8f..8060e22`). Not pushed.

### What was built

- **Two payloads from one project.** `Source/AbsolutelyMoreCannons/` holds `Shared/` (both payloads), `BackendCE/` (CE only: the 14 files that patch CE's turret, verb and projectile internals, plus `GlobalUsings.cs`) and `Standalone/` (the kernel). `-p:Backend=CE` builds `Payload/CE/` (behaves as before phase 2: the CE regression equals the recorded baseline, 121 Harmony patches, 409 ThingDefs; this task's changes leave the CE DLL byte-identical); `-p:Backend=Standalone` builds `Payload/Standalone/` with no reference to Combat Extended. Shared code reaches the backend through `Shared/Backend.cs` (the only `#if` in `Shared/`) and the `CEBackend` alias.
- **Build checks** (`Source/Tools/AmcBuildTools`, run by `Source/build.sh` and `Build.bat`): `check-refs`, `check-xml-fields` (every CE/AMC class AMC's XML names and every field set on it exists in the Standalone payload, with the game's case rules), `check-types` (every type loads, none in a `CombatExtended` namespace), `check-patches` (every attribute patch finds its target).
- **XML translator** (`Standalone/XmlTranslator.cs`, `StandaloneBootstrap`): a prefix on `LoadedModManager.CombineIntoUnifiedXML` rewrites `CombatExtended.` / `ProjectileImpactFX.` class names in AMC's own XML documents only; runs again on an in-process reload; 13 unit tests (`Source/AMC.Translator.Tests`).
- **Kernel** (`AbsolutelyMoreCannons.Standalone`, same simple names as CE's): data classes for everything AMC's XML fills; turret `Building_TurretGunCE : Building_TurretGun`; `CompAmmoUser` magazine (empty when built, filled by `ResetAmmoCount`, saved); `Verb_LaunchProjectileCE` (one straight projectile of the loaded ammo per shot, `Available()` false while the magazine cannot fill a shot); `ProjectileCE`/`BulletCE`/`ProjectileCE_Explosive` on vanilla flight (damage on hit; vanilla explosion with the XML radius); the rest neutral.
- **Stand-in defs** (`Standalone/Defs`) for the CE defs AMC's XML uses (ammo parents, 20x102mm and 30x173mm ammo with their projectiles, stats, by-name lookups such as `Mote_BigExplode`, `Fragment_Large`), CE's values, AMC's text and textures; `Standalone/Patches` (`Chemfuel.xml`: recipes take Chemfuel for FSX, fabricator FSX/Prometheum entries removed; `ProjectileTextures.xml`: 31 projectiles that used CE art use AMC sprites). The loader keeps the `Standalone/` load folder in step with the mode (`ReconcileFolders`).
- **Standalone-only fixes from the all-turret run:** `Standalone/Util/AvoidGridLongRange.cs`, a transpiler on vanilla `AvoidGrid.PrintAvoidGridAroundTurret` (applied by the shared `PatchAll`, so the pinned Standalone Harmony counts are now 52 `TurretBarrelAnimation` and 59 in all): a turret whose range or minimum range is past vanilla's radial table (about 80 cells) marks the whole table instead of logging "Not enough squares to get to radius" whenever the avoid grid is regenerated. Turrets whose range fits are unchanged; the patch covers every colonist turret in a Standalone game, AMC's or not. Its `Prepare()` skips it with one warning if a game update removes either vanilla method, so a removed method does not abort the shared `PatchAll`; an overload added to `AvoidGrid.PrintAvoidGridAroundTurret` would make the by-name lookup (`Prepare()` and the patch attribute) throw instead, which would abort it. The verb no longer falls back to the default projectile for a gun that takes ammo but whose ammo set has no projectile for the loaded ammo: it is meant to refuse to fire and log the def once. That path was checked by reading only (no AMC def has such a gap, and the harness refuses ammo outside the set); it becomes a real test in phase 3, when out-of-set ammo can be loaded.
- **Harness** (RimTestHarness): `def_dump`, `find_types`, backend-neutral `turret_ammo`/`turret_fire_mode`/`man_turret`, telemetry for vanilla-based turrets and projectiles (the "vanilla probe"), `status.backend`.
- **Tests and gate:** `DevTools/dualmode/phase2.matrix.json` (5 cases: Standalone load, Standalone reload, switch with CE, no CE no switch, CE right order), `def_parity.mjs` (+ `parity.ignore.json`), `standalone_fire.mjs` (`fire`, `empty-then-load`, `save-load`; `withRetries`, the one retry rule), `turret_smoke.mjs` (every AMC turret), `ce_smoke_known_failures.json`, `run_phase2.sh` (prints `PHASE 2 GREEN`).
- **Stand-in drift check** (whole-branch review fix): the parity probes of `standalone-load` and `ce-right-order` also dump one AMC shell on a stand-in parent (`Bullet_155mmGCT_HE`), one more AMC projectile on the stand-in `BaseBulletCE` parent (`Bullet_20x138mm_AP`; it is an explosive projectile, not a `BulletCE` one: swapping this probe for a real `BulletCE` def such as `Bullet_20x139mm_APDS` is left for phase 3's gate work) and defs that are CE's own in CE mode and stand-ins in Standalone mode (`Bullet_30x173mmNATO_AP`, `Ammo_20x102mmNATO_AP`, `Fragment_Large`, `Fragment_Small`, StatDefs `ShotSpread` and `SightsEfficiency`, DamageDefs `Bomb_Secondary` and `Fragment`, ammo category `GrenadeHE`), so `def_parity.mjs` shows a stand-in value that drifts from the installed CE. `parity.ignore.json` lists, with a reason each, only the intended differences (owning mod, AMC's own text, AMC textures, values CE sets in code after loading, the Blast hediff, the left-out attachment stat part). The first comparison found four stand-ins that did not match CE's effective values (CE patches some values into vanilla parents, and two stats lost vanilla stat parts); they were corrected in `Standalone/Defs/StandIns/Damages.xml` and `Stats.xml`. The dump shows public fields only: private values (stat part factors, `ThingFilter`s) are still compared by reading.

### `PHASE4:` / `PHASE5:` switches

One, found by `grep -rn "PHASE[0-9]:" Source`:

- `Shared/ProjectileCE_Airburst.cs`, `Tick()`: `// PHASE5: airburst.` `if (!Backend.IsCE) { base.Tick(); return; }`. The kernel flies flat, so the altitude fuse would fire right after arming; in Standalone mode an airburst shell is a plain explosive shell. The CE payload compiles the branch away.

No shared feature had to be switched off for phase 4: the all-turret run (fire case) logged 0 errors with every shared patch active.

### Turret smoke (every AMC turret, `fire` case, fresh quicktest game each)

- **Standalone mode: 56/56.** Last full run before the gate: all 56 on the first attempt; in the gate run 55 on the first and 1 on the second. The first run found no kernel defect on the firing path; its 6 failures were all placement errors of the script (footprints up to 12x12 and a 105-cell minimum-range line), fixed in `standalone_fire.mjs`. Also passing in Standalone mode: `save-load` on `Turret_152mmMsta_indirect_Base`, `Turret_406mm2A3_indirect_Base`, `Turret_U20mmFlak38_Base`, `Turret_20mmFlak38_Base` (no error during save or load since the avoid-grid fix; before it, the Msta logged `Not enough squares to get to radius 24704. Max is 79.81228`), `empty-then-load` on `Turret_20mmFlak38_Base`.
- **CE mode: 55/56, then 56/56 in the gate run, after the script fixes; no failure is known.** The first CE run failed 42 turrets on `magazineDrop`: the script counted CE's shell fragments (launched with the gunner as launcher) as shots; a shot is now a launch aimed at the target pawn. The one later failure, `Turret_37mmFlakM42_Base` firing no shot in 3 attempts, did not reproduce: 4 of 4 runs passed on this build and 3 of 3 on `3730f1e` (the commit before phase 2). It is the known CE no-shot stall (`docs/TODO.md` 5), so `ce_smoke_known_failures.json` is empty. With 3 attempts per turret, step 6 of the gate failed on that stall alone in 1 of 3 full CE runs; by arithmetic, with 10-15% of CE attempts firing no shot (5-8 of 56 turrets needed a retry per run), about 5-17% of gate runs.
- **The retry rule as it now is** (whole-branch review fix): `withRetries` retries setup errors in both modes and "0 launches" in CE mode only; in Standalone mode a turret that fires nothing fails at once. Each attempt's outcome is recorded (`attemptOutcomes` in the turret's line; outcome counts and the `noLaunch` list in the summary). Gate step 6 gives CE turrets whose only failure after 3 attempts is "0 launches" one more round of 3 attempts in a fresh CE game (`stalled, passed on second round`); a turret that fires nothing again fails the step. Step 6 also fails when more than 15 of the 56 turrets needed a retry for "0 launches" (a tripwire for a rising stall rate). Gate step 5 also runs `empty-then-load` on `Turret_20mmFlak38_Base` and `save-load` on `Turret_152mmMsta_indirect_Base` in the Standalone game, and the `fire` case fails on any telemetry `note` event (a probe hook error).

### `run_phase2.sh`

Run 2026-12-04 18:16-18:38 (22 minutes), `bash DevTools/dualmode/run_phase2.sh`, exit 0:

```
step 1: build OK, Assemblies/ and Payload/ clean
step 2: unit tests and seam check OK            (loader ALL PASS; translator 13 tests ALL PASS; open-top geometry ALL PASS; check_shared_seam: PASS)
step 3: phase 1 matrix, phase 2 matrix, def parity OK   (phase 1 matrix 6/6; phase 2 matrix 5/5; PARITY OK: 10 probe(s))
step 4: CE regression, broken payload, stale assembly OK   (case 'ce-right-order': probes and unexpectedErrors equal; broken-payload-corrupt, broken-payload-typeload, stale-assembly PASS)
step 5: Standalone turret smoke 56/56           (attempts {1:55, 2:1})
step 6: CE turret smoke OK                      (CE turret smoke: 56/56 passed, 0 known failure(s), 0 new; attempts {1:49, 2:6, 3:1})
step 7: checks: 6 ok, 0 failed, 0 inconclusive  (open_top seat/front/rear/enclosed as baseline; firing_accuracy meanAlong 0.120 vs 0.103, meanCross -0.083 vs 0.020, within tol 1.0)
PHASE 2 GREEN
```

Run again 2026-12-04 after the whole-branch review fixes (same commit as the review-fix commits), exit 0:

```
step 1: build OK, Assemblies/ and Payload/ clean
step 2: unit tests and seam check OK
step 3: phase 1 matrix, phase 2 matrix, def parity OK   (phase 1 matrix 6/6; phase 2 matrix 5/5; PARITY OK: 21 probe(s))
step 4: CE regression, broken payload, stale assembly OK
step 5: Standalone turret smoke 56/56; empty-then-load and save-load pass   (attempts {1:56}, outcomes {pass:56}, noLaunch [])
step 6: CE turret smoke OK   (56/56, 0 on the second round; attempts {1:52, 2:3, 3:1}, outcomes {pass:56, no-launch:5}; 4 turrets needed a retry for 0 launches, tripwire more than 15)
step 7: checks: 6 ok, 0 failed, 0 inconclusive
PHASE 2 GREEN
```

### Not working yet in Standalone mode (and the phase that owns it)

- **Phase 3 (ammo loop):** reloading by colonists, ammo switching, autoloaders (`Building_AutoloaderCE` is a shell), ammo recipes (the 20x102mm and 30x173mm stand-in cartridges have none), the bench/trader injector, the fabricator; ammo "hidden"/"destroy on drop" flags (plan decision 6). Magazines are filled only by `turret_ammo`.
- **Phase 4 (shared features on the kernel):** the gameplay of the 14 CE-only files (target tracking, prioritize closest, spray discipline, preserve ammo, recoil, light penalty) through kernel calls into the shared decision classes; check `Shared/HarmonyPatches.cs` `CanSetTarget` postfix (FCS operability) which now also applies to kernel turrets (CE turrets never got it); likewise `Postfix_TurretGun_TryFindNewTarget` (`Shared/HarmonyPatches.cs` around lines 524-553) starts with `if (__instance is Building_TurretGun ...)`, so its body (spray-discipline target rejection, and the CIWS ground-target fallback that writes `currentTargetInt`) never ran for CE turrets and now runs for every kernel turret; a mode swap loses the barrel rotation in Standalone mode: the kernel makes `NonSnapTurretRot` a property (`Standalone/Things/Building_TurretGunCE.cs:40`) while shared code looks it up as a field by name (`Shared/CompTurretModeSwap.cs` around 197 and 373, `Shared/CompTurretSmoker.cs` around 602); the reads fall back to `top.CurRotation`, the restore after a swap (around 197) has no fallback and silently does nothing. General rule for phase 4: check every by-name lookup in `Shared/` against the kernel by member kind (field, property, method), not just by name; mode swap does not carry the burst cooldown over on `Building_TurretGun`s (`docs/TODO.md` 14); `TargSearcher not found` log line in Standalone mode is misleading.
- **Phase 5 (combat model):** accuracy and spread (shots fly straight at the target; `AimingAccuracy`/`ReloadSpeed` stand-ins carry base values only); penetration; fragments and secondary damage (comps inert); airburst (the `PHASE5` switch above; `CompAirburstFragments` pre-ticks fragments through `Thing.Tick` while kernel projectiles move only in `TickInterval`; `FlightTicks` advances in steps off screen); indirect fire, charges and overhead flight (indirect shells have XML speed 0 and land at once, `docs/TODO.md` 18). Also for phase 5: shared explosion callers pass CE-scale armour penetration through `GenExplosionCE.DoExplosion` unconverted (`Shared/CompTurretAmmoCookOff.cs` around 209, `Shared/HarmonyPatches_DamageRadius.cs` 39-41, `Shared/CompAirburstFragments.cs` around 108); stand-in XML values such as `Bomb_Secondary`'s `defaultArmorPenetration` 62 are CE's numbers on CE's scale too. With a gunner the launcher is the pawn, so vanilla's hit test no longer excludes the turret itself, and with `ProjectileHitFlags.All` a manned turret with a footprint of 8x8 or more has a small chance to hit itself. Kernel flight, `FlightTicks` and `LastPos` advance once per tick on screen and in steps of 15 ticks off screen and headless, so what a player watches and what headless tests measure differ; decide which when fuses and homing arrive. Keep Standalone-only art (the phase 6 shell icon) in `Common/`: the game computes texture and audio paths before mod constructors run, so it would read anything under `Standalone/` other than Defs and Patches before the loader reconciles the load folders.
- **Phase 6:** cross-map shelling.
- **Phase 7:** CIWS (CIWS verbs are never selected), the `About.xml` flip, the packageId rename, removal of `-AmcStandalone`.
- Also open: two copies of `AMC_Keys.xml` (`docs/TODO.md` 19); the stand-in stats `Bulk`, `AimingAccuracy`, `ReloadSpeed` have no hide flag and would show on every item and pawn (`docs/TODO.md` 24).

### Required before later phases

- **Before phase 4 edits `Shared/` for real:** the CE-invariance evidence must get stronger, because byte-identity and decompile diffs will no longer carry the proof. Add per-target patch order (priority, index) to the harness `harmony_patches` probe and compare it; tighten the `firing_accuracy` comparison (its tolerance is `max(1.0, baseline range)` in `DevTools/dualmode/compare_scenarios.mjs:48`, against means near 0.02 to 0.1): more runs and a bound derived from the baseline's spread. A time-boxed look at CE's no-shot stall belongs here too: Standalone runs needed 0-1 retries where CE needed 5-8, and the CE-only traverse patch holds warm-up until the turret head aligns; phase 4 ports that code to the kernel (a hypothesis, not verified).
- **During phases 3-4:** "no CE textures" has no automated guard, and headless loads cannot see textures. Add a static check (texture and icon path elements in `Common/Defs` and `Standalone/Defs` against `Common/Textures`, a base-game allow-list, and the replacements in `Standalone/Patches/ProjectileTextures.xml`) to the gate or to `AmcBuildTools`. Today's state was verified by hand in the whole-branch review: every path is an AMC texture, a base-game path, or one of the eight CE paths the patch replaces.
- **At the start of phase 3:** the weak `save-load` current-ammo check (it only bites with a non-default ammo) becomes real as soon as a second ammo of a set can be loaded.

### Pinned numbers in `phase2.matrix.json`

The Harmony patch counts per owner (`harmony` 59, `harmonyBarrel` 52, `harmonyAccuracy` 4, `harmonyBridge` 2, `translatorPatch` 1), the def counts (431 ThingDefs, 47 ammo sets, 61 recipes, 59 research projects in Standalone mode; 409, 46, 61, 58 in CE mode) and the 56 turrets (`turret_smoke.mjs --expect=56`) are a deliberate tripwire: a patch or def that appears or disappears unannounced fails the gate. A later phase that adds patches or defs updates them in the same commit and says why in the case's comment. To re-derive them, run the case alone (`node runner.js matrix DevTools/dualmode/phase2.matrix.json --only=<case> --out=<report.json>` from the harness's `runner/` folder) and read the probe values (`count`, `defs.length`) from the report; the turret count is the first line `turret_smoke.mjs` prints (`<backend>: N AMC turret defs`).

### Deferred minor findings (from the task reviews; none blocking)

- **Harness:** `def_dump` emits a nested empty list inside a list as null; `NeutralName` of an array of a generic type can leak the backend namespace; collections are materialised before the 300-item cap and items with identical JSON have unspecified order; the def_commands test does not assert `CE~` names, cycle/depth/error markers or the `find_types` prefix boundary; `turret_ammo` `ResetAmmoCount` and the fire-mode setters are unguarded on a backend that lacks them; the wall test case hits "not a Building_Turret" rather than the no-`CompMannable` branch; `man_turret` timeout and explicit `pawnId` paths are untested; `man_turret` leaves the game paused and the README does not say so; duplicated `canForce` reflection; an unreachable gun fallback for vanilla turrets; CE probe tick hooks swallow exceptions after noting the first (a probe failure no longer shows in error counts); a partial CE probe install would also install the vanilla probe; vanilla impact detail records pawn state before damage for vanilla `Bullet`; `ProbeHooks.TopRot` reads `Reader` without a null check; a backend-type lookup miss is remembered for the whole telemetry run; `harmony_patches` cannot show per-target patch order.
- **Build and tools:** the csproj comment claims the SDK glob gave file-name order; `check-xml-fields` compares `LoadAlias` exactly and over private base fields (the game: case-insensitive, declared-accessible fields) and detects custom loaders only as public instance methods; the reference path `ref/net10.0` is hard-coded in the build scripts; `check-patches` skips types that fail to load (safe only because `check-types` runs first); the forwarders left in `BackendCE/HarmonyPatches_TurretRecoil.cs` could be removed.
- **Translator:** a padded text node loses its padding (the test hides it with `Trim()`); CDATA text is not translated and untested; a `Class` attribute with surrounding whitespace is not matched; a document whose translation throws midway is left half-translated, then skipped (the test only throws before any change); no tests for `Class` on a renamed element, a renamed root, a renamed element with text children.
- **Fixed during the phase (no entry needed):** `ProjectileKernelBase.DamageAmount` drew a random number on every read (Task 8 review); since Task 10 reading it is side-effect free.
- **From the whole-branch review:** `__originalMethod` is resolved on every CE turret tick (result unchanged; M1); a sort key uses the file name only (M2); the verb looks the projectile up on every `Available()` call (M3); gate hygiene: the process match is macOS-only and the gate does not print the harness HEAD (M7); the seam check is bash-only (M8).
- **Shared code:** `HarmonyPatches.cs` (around line 500) uses `Backend.FullName(...)` in a predicate where the constant `Backend.Namespace + ".CompAmmoUser"` would do; `CompTurretBarrel.IsCETurret` (`docs/TODO.md` 15); the `GlobalUsings.cs` comment and unused usings in `Shared/TurretLightPenaltyExtension.cs`.
- **Tests and matrices:** the `firing_accuracy` comparison tolerance (1.0) is too wide to catch a cross-error change of the size seen once (0.020 -> 0.053, judged noise); the payload-path expectation in `phase2.matrix.json` (`contains "Standalone"`) is looser than "ends with `Payload/Standalone/AbsolutelyMoreCannons.dll`"; the bootstrap could identify its pack by its own assembly instead of the packageId; `standalone_fire.mjs`: the `save-load` current-ammo check is weak with the default ammo, the `/ammo/i` inspect check is loose, scenarios leave debug flags and save files behind, the main-module check fails silently through a symlinked path, `ROUNDS_PER_SHOT` is the constant 1 (no AMC def sets `ammoConsumedPerShotCount`); a null damage def on a kernel projectile is passed on silently; the Task 10 report wrongly said `Verb.TryStartCastOn` checks `Available()` (behaviour still safe).

### For the owner

- Run `Source\AbsolutelyMoreCannons\Build.bat` on Windows (never run; written on macOS). It also runs the new build checks.
- The deviations recorded in the design's decisions log: fabricator FSX/Prometheum entries removed in Standalone mode; 31 projectiles repointed to AMC sprites; the empty-magazine gate is the verb's `Available()`; long-range turrets in the avoid grid.
- The phase 1 owner checks (refusal dialog in a windowed game, Options listing) are unchanged.
- In a windowed Standalone game, look at an item's and a colonist's info card: the stand-in stats `Bulk`, `AimingAccuracy` and `ReloadSpeed` are expected to show on everything (inferred from their defs, `docs/TODO.md` 24); decide whether to hide them.
