# Dual-mode phase 7: remainder and release — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish all remaining dual-mode work and release blockers so AMC loads seamlessly in Standalone mode whenever Combat Extended is absent (no `-AmcStandalone` switch, Harmony-only `About.xml` keeping `Faryzal2020.AMCCE_copy`), delivers simplified CIWS interception for the Vulcan and Avenger rotary cannons (with ground-target fallback, closing TODO 56), resolves pre-release blockers (TODO 13, TODO 22, TODO 36), updates docs (`README.md`, `About.xml`, `KNOWN_ISSUES.md`, `06-status.md`, `TODO.md`), and passes a full cross-platform `PHASE 7 GREEN` verification gate across both Standalone and CE modes.

**Architecture:**
- CIWS pure interception scoring, hit probability, and pod damage rules live in `Standalone/Combat/CIWSRules.cs` and are unit-tested in `Source/AMC.Kernel.Tests/CIWSRulesTests.cs`. Runtime CIWS interception lives in `Standalone/Things/Building_CIWS_CE.cs`, `Standalone/Verbs/VerbCIWS.cs`, `Standalone/Comps/CompVerbDisabler.cs`, and `Standalone/Comps/CompCIWSImpactHandler.cs` — using no Combat Extended code or types.
- `Source/AMC.Loader/` removes `-AmcStandalone` and `RefusalReason.CeRequiredInThisBuild` so missing CE selects `AmcModeKind.Standalone` automatically while preserving `RefusalReason.CeLoadedAfter` and stale-DLL detection; `Source/AMC.Loader.Tests` updates accordingly.
- `About/About.xml` removes `CETeam.CombatExtended` from `<modDependencies>` while preserving `<packageId>Faryzal2020.AMCCE_copy</packageId>` (skipped rename per owner) and `<loadAfter>`/`<forceLoadAfter>`.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref 1.7.x`, `Lib.Harmony 3.0.0-rc.4`), RimWorld 1.7, `RimTestHarness` + Node, `Source/AbsolutelyMoreCannons/Build.bat` (Windows) and `Source/build.sh` (POSIX).

**Research:** `docs/archive/superpowers/research/2026-12-08-phase7-ciws-and-release.md`

---

## Open Questions for Owner Approval (answer before execution; plan is written for the answers in bold)

1. **TODO 22 (`Shared/DevAgentBridge.cs` opening `127.0.0.1:8765` unconditionally):**
   Gate `DevAgentBridge` initialization behind **`-AmcDevBridge`** (so players never start the local server or apply its 2 Harmony hooks, while `run_phase7.mjs` passes `-AmcDevBridge` when running `fabricator_scenario.mjs` — note this edits `Shared/DevAgentBridge.cs` and requires your explicit OK to update `DevTools/dualmode/baseline/ce_payload.sha256`), OR **migrate `fabricator_scenario.mjs` off `DevAgentBridge` and remove `DevAgentBridge` completely** (also edits `Shared/`), OR leave `DevAgentBridge` untouched until a separate pre-publish pass?
   *(Recommended default: **Gate behind `-AmcDevBridge` and update the pinned CE payload hash**.)*

2. **TODO 36 (`Standalone/Util/AmmoDebugActions.cs` Dev Mode debug action):**
   **Keep `"Load selected ammo from nearest stack"` (Dev Mode only, harmless to normal players and needed by `standalone_fire.mjs` `magazine-rules`)**, OR gate it behind `#if DEBUG` / a harness command?

3. **CIWS Standalone scope (`20mmM61Vulcan` and `30mmMGAU8Avenger`, TODO 56):**
   Implement **simplified air interception** of hostile overhead shells (`flyOverhead` / `ProjectileCE.overhead`) and hostile incoming drop pods/skyfallers within 75 cells (shooting down incoming rounds with intercept sparks, damaging/destroying hostile drop pods before landing, consuming magazine ammo, persisting per-verb `CompVerbDisabler` toggle gizmos, and falling back to ground `Verb_ShootCE` targets when no air threat is in range), OR intercept shells only?

4. **`About/About.xml` flip & `-AmcStandalone` removal (keeping `packageId` = `Faryzal2020.AMCCE_copy`):**
   **Remove `CETeam.CombatExtended` from `<modDependencies>` (making Harmony the sole dependency while keeping CE in `<loadAfter>`/`<forceLoadAfter>`) and remove `-AmcStandalone` so absent CE loads Standalone automatically**, leaving `CeLoadedAfter` refusal intact if CE loads below AMC?

5. **Documentation, CE Workshop attribution note & `README.md`:**
   Update **`README.md`, `About/About.xml` `<description>`, `docs/KNOWN_ISSUES.md`, `docs/archive/handover/06-status.md`, and `docs/TODO.md`** to describe dual-mode behavior, note CE optionality + CE credit/attribution note for Workshop, and mark resolved TODOs?

6. **Post-release items confirmation:**
   Confirm **RimWorld 1.6 testing** remains post-release (per `07-remaining-work.md`), and the **19 red-X placeholder textures** in `DevTools/placeholders/placeholders.txt` remain for you to draw before Workshop upload (Phase 7 adds 0 new placeholders)?

**The owner's answers (2026-12-08):**
- Skip `About/About.xml` changes and skip all Workshop text (owner will handle Workshop text/upload manually after live gameplay testing).
- Focus on making the implementations correct and verified for **RW 1.7 + CE** and **RW 1.7 vanilla (Standalone)**: CIWS interception + ground fallback (TODO 56), `-AmcStandalone` removal in `AMC.Loader`, TODO 13 (`TurretEditor/mcp-config-sample.json`), TODO 22 (`DevAgentBridge` gated behind `-AmcDevBridge` + re-pin `ce_payload.sha256`), and keeping TODO 36 (`AmmoDebugActions.cs` Dev Mode only).
- Phase 8 will plan compatibility testing with other mods.

---

## Global Constraints

- **CE payload pin:** Do NOT modify `Shared/` or `BackendCE/` unless Question 1 approves gating/removing `Shared/DevAgentBridge.cs`; if approved, immediately re-compute and update `DevTools/dualmode/baseline/ce_payload.sha256` after verifying the CE build.
- **No CE code or textures in Standalone:** Zero `CombatExtended` types in Standalone; use `UI/Commands/HoldFire` (vanilla) for `CompVerbDisabler` gizmos and AMC's own `CIWSRules`.
- **Keep `packageId` unchanged:** `<packageId>Faryzal2020.AMCCE_copy</packageId>` must remain untouched per owner instruction.
- **Branch discipline:** Only after owner approves this plan, cut `feature/dual-mode-phase7` locally from `vanilla-wip`. Never push; never touch `testing` or `main`.
- **One game at a time:** Ensure zero `RimWorld*` processes exist before and after every test run.

---

## File Structure (Planned)

```text
About/About.xml                                            Remove CE <modDependencies>; keep packageId; update <description>
README.md                                                  Dual-mode user & developer docs; CE attribution note
TurretEditor/mcp-config-sample.json                        Replace personal machine path with placeholder (TODO 13)
Source/AMC.Loader/
  ModeDecision.cs                                          Remove StandaloneSwitch & CeRequiredInThisBuild; missing CE -> Standalone
  LoaderMod.cs                                             Remove StandaloneSwitch lookup
  RefusalMessages.cs                                       Remove CeRequiredInThisBuild message
Source/AMC.Loader.Tests/
  Program.cs                                               Assert Decide(2, -1) => "Standalone"
Source/AbsolutelyMoreCannons/Shared/
  DevAgentBridge.cs                                        (If Q1 approved) Gate initialization behind -AmcDevBridge
Source/AbsolutelyMoreCannons/Standalone/
  Combat/CIWSRules.cs (new)                                Pure rules: threat scoring, intercept hit chance, pod damage & HP
  Things/Building_CIWS_CE.cs                               Air scan, turret aiming, burst fire, interception, ground fallback
  Verbs/VerbCIWS.cs                                        CIWS verb helpers & hold-fire / range queries
  Comps/CompVerbDisabler.cs                                Per-verb enabled flags, gizmos, PostExposeData save/load
  Comps/CompCIWSImpactHandler.cs                           Pod HP tracking / interception state
Source/AMC.Kernel.Tests/
  AMC.Kernel.Tests.csproj                                  Compile CIWSRules.cs
  Program.cs                                               Run CIWSRulesTests
  CIWSRulesTests.cs (new)                                  Unit tests for CIWSRules
Common/Languages/English/Keyed/AMC_Keys.xml                AMC_Standalone_CIWS_* keys (fallback labels for Vulcan toggles, tooltips)
DevTools/dualmode/
  baseline/ce_payload.sha256                               (If Q1 approved) Updated CE payload hash
  ciws_scenario.mjs (new)                                  In-game CIWS tests: projectile intercept, skyfaller intercept, toggles, ground fallback, save/load
  phase7.matrix.json (new)                                 Pin no-CE automatic Standalone load, Harmony counts, ciws counts
  run_phase7.mjs (new)                                     Cross-platform Phase 7 gate (extends run_phase6 logic + CIWS + no -AmcStandalone + -AmcDevBridge for fabricator)
  run_phase7.sh (new)                                      POSIX wrapper calling node DevTools/dualmode/run_phase7.mjs
  feature_scenario.mjs                                     Drop stale -AmcStandalone extra arg
  run_phase5.sh / run_phase6.mjs                           Mark superseded or remove -AmcStandalone where appropriate
docs/
  KNOWN_ISSUES.md                                          Document Standalone CIWS simplification / Phase 7 status
  TODO.md                                                  Close TODO 13, 22 (if approved), 36 (per decision), 56
  handover/06-status.md                                    Record Phase 7 completion
```

---

## Wave Breakdown

### Wave A — CIWS Pure Rules & Standalone Implementation (TODO 56)
1. **Task 1 (Pure rules + unit tests):** Create `Standalone/Combat/CIWSRules.cs` and `Source/AMC.Kernel.Tests/CIWSRulesTests.cs`; wire into `AMC.Kernel.Tests.csproj` and `Program.cs`. Run `dotnet run --project Source\AMC.Kernel.Tests`.
2. **Task 2 (`CompVerbDisabler` & `CompCIWSImpactHandler`):** Implement persisted toggle state, `Command_Toggle` gizmos (handling both `"HoldProjectilesFire"`/`"HoldSkyfallersFire"` and `"Intercept Projectiles"`/`"Intercept Drop Pods"` labels), save/load via `PostExposeData`, and interceptable pod health tracking.
3. **Task 3 (`VerbCIWS` & `Building_CIWS_CE`):** Implement overhead projectile and incoming hostile skyfaller scanning within 75 cells (excluding friendly shells/pods and respecting roof/power/manning/ammo/toggle/hold-fire/forced-target), ammo consumption & turret tracking rotation, projectile shoot-down & skyfaller destruction, and automatic ground-target fallback via `base.TryFindNewTarget()` (closing TODO 56).
4. **Build check:** Run `cmd /c "echo. | Source\AbsolutelyMoreCannons\Build.bat"` -> 0 errors, all 5 static build checks pass; verify `ce_payload.sha256` still matches before Wave B.

### Wave B — Switch Removal, `About.xml` Flip, Release Blockers & Docs
5. **Task 4 (Loader switch removal + `AMC.Loader.Tests`):** Update `ModeDecision.cs`, `LoaderMod.cs`, `RefusalMessages.cs`, and `Source/AMC.Loader.Tests/Program.cs`; rebuild `Assemblies/AMC.Loader.dll`; run `dotnet run --project Source\AMC.Loader.Tests`.
6. **Task 5 (`About.xml` flip, skipping `packageId` rename):** Update `About/About.xml` (`<modDependencies>` Harmony-only, `<description>` updated, `<packageId>Faryzal2020.AMCCE_copy</packageId>` preserved).
7. **Task 6 (Before-release blockers):**
   - Resolve TODO 13 in `TurretEditor/mcp-config-sample.json`.
   - Resolve TODO 22 in `Shared/DevAgentBridge.cs` per Question 1 (if approved, rebuild both payloads and update `DevTools/dualmode/baseline/ce_payload.sha256`).
   - Apply Question 2 decision on TODO 36 (`AmmoDebugActions.cs`).
8. **Task 7 (Keyed strings & documentation):** Add clean UI strings to `Common/Languages/English/Keyed/AMC_Keys.xml`; update `README.md`, `docs/KNOWN_ISSUES.md`, and `docs/TODO.md`.

### Wave C — In-Game CIWS Scenario, Matrix & Full `PHASE 7 GREEN` Gate
9. **Task 8 (`ciws_scenario.mjs`):** Create `DevTools/dualmode/ciws_scenario.mjs` verifying in Standalone (and CE baseline where harness supports):
   - Projectile interception (`Bullet_Shell_HighExplosive` / overhead mortar shell destroyed mid-air by manned active Vulcan/Avenger, ammo consumed, 0 errors).
   - Drop pod / skyfaller interception (hostile drop pod destroyed/damaged in flight, friendly transport pod ignored).
   - `CompVerbDisabler` toggle persistence across save/load + disabled verb skips air target.
   - Ground-target fallback (when no air threat is active, CIWS turret acquires and fires at a hostile pawn on the ground, closing TODO 56).
10. **Task 9 (`phase7.matrix.json` & `run_phase7.mjs`):**
    - Create `DevTools/dualmode/phase7.matrix.json`: remove `-AmcStandalone` from all Standalone cases, verify no-CE default loads `Standalone` without refusal, update `harmonyBridge.count` if Q1 applied, pin all counts cleanly.
    - Remove `-AmcStandalone` from `feature_scenario.mjs`.
    - Create `DevTools/dualmode/run_phase7.mjs` and `run_phase7.sh` extending `run_phase6.mjs` (runs `phase7.matrix.json`, `ciws_scenario.mjs`, `shelling_scenario.mjs`, `fabricator_scenario.mjs` with `-AmcDevBridge`, all Phase 4/5 combat/targeting/reload/autoloader/crafting regressions, and turret smoke).
11. **Task 10 (Final Gate & Outcome):**
    - Run full `node DevTools\dualmode\run_phase7.mjs` -> **`PHASE 7 GREEN`** with 0 errors and 0 lingering RimWorld processes.
    - Update `## Outcome` in this plan, `docs/archive/handover/06-status.md`, and `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`.
    - Verify `git status` shows only clean intended changes and present local merge into `vanilla-wip` (plus remaining owner manual checks: windowed refusal dialog, Options mod settings view, 19 textures before Steam upload).

---

## Outcome (2026-12-08)

Verified on Windows 10 (RimWorld 1.7, `feature/dual-mode-phase7`):

- **Gate result:** `node DevTools\dualmode\run_phase7.mjs` printed **`PHASE 7 GREEN`** (exit 0, 5m28s, 0 failures, 0 unexpected errors, 0 RimWorld processes left running).
- **Build & static checks (`Build.bat`):** 0 errors across `AMC.Loader`, `Payload/CE`, and `Payload/Standalone`; `check-refs` OK, `check-xml-fields` 0 issues (106 Common + 14 Standalone/Defs), `check-types` 400 types / 0 problems, `check-patches` 14/14 OK, `check-textures` OK.
- **CE payload SHA-256 (`DevTools/dualmode/baseline/ce_payload.sha256`):** re-pinned to `324946efcbfa19168e34fa91e165d4cefb2b515534c86b8766b48d9f8b83bce4` after gating `Shared/DevAgentBridge.cs` behind `-AmcDevBridge` (TODO 22).
- **C# unit tests:** `AMC.Kernel.Tests` (including new `CIWSRulesTests`), `AMC.Loader.Tests` (asserting `Decide(2, -1)` => `"Standalone"` without `-AmcStandalone`), `AMC.Translator.Tests`, and `OpenTopGeometry.Tests` all printed `ALL PASS`.
- **Matrix checks (`DevTools/dualmode/phase7.matrix.json`, launched with no `-AmcStandalone` switch):** `standalone-load` PASS (`harmony.count: 69`, `harmonyBarrel.count: 64`, `harmonyBridge.count: 0`, `mode.value: "Standalone"`), `standalone-reload` PASS, `ce-right-order` PASS (`harmony.count: 119`), `ce-wrong-order` PASS (`Refused:CeLoadedAfter`).
- **Live gameplay scenarios:**
  - `ciws_scenario.mjs`: 6/6 PASS (`projectile-intercept`, `friendly-projectile-ignored`, `skyfaller-intercept`, `friendly-skyfaller-ignored`, `toggle-disable-and-save`, `ground-fallback`).
  - `shelling_scenario.mjs`: 8/8 PASS in Standalone and 8/8 PASS in CE (including map-edge `< minRange` cross-map fix in `Building_TurretGunCE.TryOrderAttackWorldTile` & `Verb_ShootMortarCE.CanHitTarget`).
  - `fabricator_scenario.mjs`: PASS in both Standalone (4/4) and CE (3/3) when launched with `-AmcDevBridge`.
  - Phase 4 & 5 regressions: all 15 combat cases (`indirect`, `guided`, `airburst`, `shield`, `ammo`) + all 21 Phase 4 `targeting_scenario.mjs` cases PASS.
- **Owner overrides respected:** `About/About.xml` was left untouched by Phase 7 commits and no Workshop text was written.
- **Harness addition (`..\RimTestHarness`):** Added `spawn_drop_pod` in `Source/RimTestHarness/ActionCommands.cs` and rebuilt `Assemblies/RimTestHarness.dll` (`0 Warning(s), 0 Error(s)`).
