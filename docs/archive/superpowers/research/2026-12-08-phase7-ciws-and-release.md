# Phase 7 Research: CIWS Interception & Release Preparation

Date: 2026-12-08 (`vanilla-wip`, post-Phase 6 merge `d2b16a1`)

## 1. Phase 7 Scope & Owner Constraints

From [07-remaining-work.md](../../handover/07-remaining-work.md), [2026-12-04-dual-mode-ce-optional-design.md](../specs/2026-12-04-dual-mode-ce-optional-design.md), and [TODO.md](../../../TODO.md) ("Before release"):

1. **CIWS interception in Standalone mode (TODO 56):** simplified interception of hostile overhead projectiles and incoming drop pods / skyfallers for the two rotary close-in guns, with ground-target fallback when no air threat is in range.
2. **Remove `-AmcStandalone` switch:** when Combat Extended is absent (`ceIndex < 0`), `AMC.Loader` selects `Standalone` automatically instead of refusing with `CeRequiredInThisBuild`.
3. **Flip `About/About.xml`:** remove `CETeam.CombatExtended` from `<modDependencies>` so `brrainz.harmony` is the only declared dependency, while keeping `CETeam.CombatExtended` in `<loadAfter>` and `<forceLoadAfter>`.
4. **Skip `packageId` rename (owner override, 2026-12-08):** keep `<packageId>Faryzal2020.AMCCE_copy</packageId>` and `<incompatibleWith><li>Faryzal2020.AMC</li></incompatibleWith>` unchanged in [About.xml](../../../../About/About.xml).
5. **Before-release blockers (`docs/TODO.md`):**
   - **TODO 13:** Replace the hardcoded `/Users/visiadidayateknologi/...` machine path in [TurretEditor/mcp-config-sample.json](../../../../TurretEditor/mcp-config-sample.json).
   - **TODO 22:** Gate [DevAgentBridge.cs](../../../../Source/AbsolutelyMoreCannons/Shared/DevAgentBridge.cs) (which currently opens `127.0.0.1:8765` and applies 2 Harmony patches on `Root.Update`/`Root.OnGUI` unconditionally in both payloads) so players never run an unrequested local control server while tests (`fabricator_scenario.mjs`) still function.
   - **TODO 36:** Decide whether [AmmoDebugActions.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Util/AmmoDebugActions.cs) (Dev Mode debug action `"Load selected ammo from nearest stack"`) stays as-is or is gated.
   - **19 Placeholder textures:** Listed in [placeholders.txt](../../../../DevTools/placeholders/placeholders.txt) (17 from Phases 2–5 + 2 added in Phase 6). Phase 7 introduces **0** new placeholders; all 19 remain for the owner to draw before Workshop publish.
6. **Documentation & Workshop text:** update [README.md](../../../../README.md), [About.xml](../../../../About/About.xml) `<description>`, [KNOWN_ISSUES.md](../../../KNOWN_ISSUES.md), and [06-status.md](../../handover/06-status.md), and note CE Workshop attribution.
7. **Post-release items:** RimWorld 1.6 check (`LoadFolders.xml` currently only declares `<v1.7>`, parked as low priority per owner) and parked TODOs in [TODO.md](../../../TODO.md).

---

## 2. CIWS Inventory & Standalone Architecture

### 2.1 The Two CIWS Turrets in AMC XML

Verified directly from [20mmM61Vulcan.xml](../../../../Common/Defs/ThingDefs_Buildings/RotaryCannons/20mmM61Vulcan.xml) and [30mmMGAU8Avenger.xml](../../../../Common/Defs/ThingDefs_Buildings/RotaryCannons/30mmMGAU8Avenger.xml):

| Property | `Turret_20mmM61Vulcan_Base` | `Turret_30mmGAU8Avenger_Base` |
| --- | --- | --- |
| `<thingClass>` | `CombatExtended.Building_CIWS_CE` | `CombatExtended.Building_CIWS_CE` |
| Manned (`ParentName`) | `AMCTurretMannedBase` (yes) | `AMCTurretMannedBase` (yes) |
| Gun def | `Turret_20mmM61Vulcan_Weapon` | `Turret_30mmGAU8Avenger_Weapon` |
| Ammo set / Mag size | `AmmoSet_20x102mmVulcan` / `1500` | `AmmoSet_30x173mmNATO` / `1500` |
| Verb 0 (Ground) | `Verb_ShootCE`, `range=75`, `minRange=3` | `Verb_ShootCE`, `range=110`, `minRange=3` |
| Verb 1 (Projectiles) | `VerbCIWSProjectile`, `range=75`, `warmupTime=0.3`, `ticksBetweenBurstShots=24`, `burstShotCount=16`, `holdFireLabel="HoldProjectilesFire"`, `holdFireIcon="UI/Commands/HoldFire"` | `VerbCIWSProjectile`, `range=75`, `warmupTime=0.3`, `ticksBetweenBurstShots=24`, `burstShotCount=16`, `holdFireLabel="Intercept Projectiles"`, `holdFireIcon="UI/Commands/HoldFire"` |
| Verb 2 (Skyfallers) | `VerbCIWSSkyfaller`, `range=75`, `warmupTime=0.3`, `ticksBetweenBurstShots=24`, `burstShotCount=16`, `holdFireLabel="HoldSkyfallersFire"` | `VerbCIWSSkyfaller`, `range=75`, `warmupTime=0.3`, `ticksBetweenBurstShots=24`, `burstShotCount=16`, `holdFireLabel="Intercept Drop Pods"` |
| Gun comps | `CompVerbDisabler`, `CompProperties_AmmoUser`, `CompProperties_FireModes` | `CompVerbDisabler`, `CompProperties_AmmoUser`, `CompProperties_FireModes` |

Both weapon defs also attach `NonSnapTurretExtension` (`speed=2`), `TurretTrackingExtension`, `TurretSprayDisciplineExtension`, `TurretBarrelExtension`, `CompProperties_TurretPreserveAmmo`, `CompProperties_TurretSprayDiscipline`, and `CompProperties_TurretAmmoCookOff`.

### 2.2 Existing Standalone Stubs & XML Translator Support

- [Building_Turret_MultiVerbs.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Things/Building_Turret_MultiVerbs.cs): overrides `AttackVerb` to return the first non-`VerbCIWS` verb (`Verb_ShootCE`, index 0) when the primary verb is a `VerbCIWS`.
- [Building_CIWS_CE.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Things/Building_CIWS_CE.cs): currently an empty subclass of `Building_Turret_MultiVerbs`.
- [VerbCIWS.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Verbs/VerbCIWS.cs): `VerbCIWS : Verb_ShootCE`, `VerbCIWSProjectile : VerbCIWS`, `VerbCIWSSkyfaller : VerbCIWS`.
- [VerbProperties.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Data/VerbProperties.cs): `VerbProperties_CIWS : VerbPropertiesCE` (`holdFireIcon` defaulting to `"UI/Commands/HoldFire"`, `holdFireLabel`, `holdFireDesc`), `VerbProperties_CIWSProjectile`, `VerbProperties_CIWSSkyfaller`.
- [CompVerbDisabler.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Comps/CompVerbDisabler.cs): empty `ThingComp`.
- [CompCIWSImpactHandler.cs](../../../../Source/AbsolutelyMoreCannons/Standalone/Comps/CompCIWSImpactHandler.cs): empty `ThingComp` and `CompCIWSImpactHandler_Projectile`.

Because `XmlTranslator` already translates `CombatExtended.Building_CIWS_CE`, `CombatExtended.VerbCIWS*`, `CombatExtended.VerbProperties_CIWS*`, and `CombatExtended.CompVerbDisabler` to `AbsolutelyMoreCannons.Standalone.*`, zero XML edits are needed on either turret def for Standalone CIWS!

### 2.3 Why TODO 56 Exists & Ground-Target Fallback

In [HarmonyPatches.cs](../../../../Source/AbsolutelyMoreCannons/Shared/HarmonyPatches.cs#L542-L625), `Postfix_TurretGun_TryFindNewTarget` calls `TryCIWSGroundTargetFallback` only inside `if (Backend.IsCE)`. In Standalone mode, `Building_TurretGunCE.TryFindNewTarget()` calls `PrioritizeClosestGlue.TryChoose(...)` and then `TurretTargeting.Find(this, ...)` (using `AttackVerb`, which on `Building_Turret_MultiVerbs` already resolves to Verb 0 `Verb_ShootCE`).

When Phase 7 adds air interception to `Building_CIWS_CE`:
- `Building_CIWS_CE` must scan for active air threats first (overhead projectiles via `VerbCIWSProjectile` and hostile incoming skyfallers/drop pods via `VerbCIWSSkyfaller`, respecting `CompVerbDisabler`, roof checks, power/manning, hold-fire, and ammo).
- While engaging an air threat, `Building_CIWS_CE` must keep `CurrentTarget` valid (or clear it when the air threat leaves/lands/explodes) and fall back cleanly to `base.TryFindNewTarget()` (ground `Verb_ShootCE`) as soon as no enabled air threat is in range — directly closing TODO 56.
- Conversely, if the turret is currently locked on a manual `ForcedTarget` (ground target or enemy pawn ordered by the player), air-defense scanning must either yield to `ForcedTarget` or only intercept automatically when no player `ForcedTarget` is held (matches vanilla/CE forced-target priority).

### 2.4 Standalone Interception Mechanics (Clean-Room Design, No CE Code Copied)

Pure helper rules go in `Standalone/Combat/CIWSRules.cs` and are unit-tested in `Source/AMC.Kernel.Tests/CIWSRulesTests.cs`:

1. **Overhead Projectile Detection (`VerbCIWSProjectile`):**
   - Candidates: spawned `Projectile` things on `turret.Map` within `verbProps.range` (75 cells) of `turret.Position`:
     - Either `ProjectileCE` with `overhead == true` (`FlightTicks < overheadTicks`), or vanilla `Verse.Projectile` whose `def.projectile.flyOverhead == true` (covers enemy mortars, vanilla Core shells, and Standalone counter-battery shells).
     - Exclude friendly projectiles (`launcher.Faction` or `LaunchFaction` same as or non-hostile to `turret.Faction`; note hostile check via `HostileTo`).
     - Exclude projectiles that are already destroyed/impacted or outside `turret.CompFireArc`.
   - Prioritization: nearest-to-impact or closest distance within range (`CIWSRules.ScoreProjectileThreat`).
2. **Incoming Skyfaller / Drop Pod Detection (`VerbCIWSSkyfaller`):**
   - Candidates: spawned `Skyfaller` things on `turret.Map` (`ticksToImpact > 0`) within `verbProps.range` (75 cells) that contain hostile threats:
     - Check `skyfaller.innerContainer` (`ActiveTransporterInfo` / `IThingHolder` / contained `Thing`s) for any `Pawn` or `Thing` hostile to `turret.Faction`, OR `skyfaller.Faction != null && skyfaller.Faction.HostileTo(turret.Faction)`.
     - Must not target friendly trade pods, allied transport pods, or player shuttles!
3. **Turret Eligibility & Firing:**
   - Turret must be `Spawned`, `Active` (powered & not broken down), not `Position.Roofed(Map)` (cannot shoot upward into sky from under a roof), not holding fire, not `isReloading`, manned if `MannableComp != null`, and `CompAmmo.HasAmmo` (or ammo sufficient for burst/shot).
   - `Building_CIWS_CE.Tick()` runs an air-defense cycle:
     - Tracks current air target (`LocalTargetInfo` / `Thing` ref); validates it is still spawned/alive/in range.
     - Periodically scans (or scans immediately when idle/post-ground-check) for highest-priority enabled air target: projectiles first, then skyfallers (matching verb order in XML).
     - Rotates turret top smoothly (via `TurretTrackingUtility` or `top.CurRotation`) toward the air target's current `DrawPos` / `Position`.
     - Consumes ammo per burst/shot on a cadence derived from the weapon/barrel RPM or verb `ticksBetweenBurstShots`, spawns tracer/muzzle flecks (`AMC_MuzzleFlashLight` / barrel animation trigger if applicable) and sound, and evaluates simplified intercept probability/damage per `CIWSRules`:
       - **Projectiles:** each intercept shot consumes 1 round; hit chance uses distance + round burst/rate (`CIWSRules.ProjectileInterceptChance`), destroying the hostile projectile mid-air with an intercept fleck burst (`FleckMaker.ThrowMicroSparks` / small smoke puff) and removing it cleanly before impact.
       - **Skyfallers / Drop Pods:** each intercept shot consumes 1 round and applies damage (`CIWSRules.SkyfallerInterceptDamage`) against a deterministic/scaled pod hit-point pool tracked on `CompCIWSImpactHandler` (injected or lazily attached to intercepted skyfallers / or tracked by `Building_CIWS_CE` per-map tracker so vanilla skyfallers without the comp also take damage cleanly). When pod HP reaches `<= 0`, the skyfaller is destroyed mid-air cleanly with explosion/spark flecks (`Destroy(DestroyMode.KillFinalize)` or `Vanish` after spilling/killing cargo safely per vanilla `ThingContainer` cleanup rules, verifying zero raid/lord `NullReferenceException`s).
4. **`CompVerbDisabler` Gizmos & Persistence:**
   - Exposes `Command_Toggle` gizmos on the turret (`GetGizmos` forwards from `gun`'s `CompVerbDisabler`) for each `VerbCIWS` verb on `GunCompEq.AllVerbs`.
   - Uses `verbProps.holdFireLabel` (mapping `"HoldProjectilesFire"` -> `"Intercept Projectiles"`, `"HoldSkyfallersFire"` -> `"Intercept Drop Pods"` via key lookup or fallback so Vulcan reads cleanly in English just like Avenger!), `holdFireDesc`, and `ContentFinder<Texture2D>.Get(verbProps.holdFireIcon ?? "UI/Commands/HoldFire")` (uses vanilla Core UI icon — **0 new textures**).
   - Saves/loads disabled state cleanly in `PostExposeData()` (`Scribe_Collections` or flags keyed by verb class/index).

---

## 3. Loader Switch Removal (`-AmcStandalone`) & `About.xml` Flip

Verified in [ModeDecision.cs](../../../../Source/AMC.Loader/ModeDecision.cs), [LoaderMod.cs](../../../../Source/AMC.Loader/LoaderMod.cs), [RefusalMessages.cs](../../../../Source/AMC.Loader/RefusalMessages.cs), and [Program.cs](../../../../Source/AMC.Loader.Tests/Program.cs):

- **Current logic (`ModeDecision.Decide`):**
  - `ceIndex >= 0 && ceIndex < selfIndex` -> `AmcModeKind.CE`
  - `ceIndex >= 0 && ceIndex >= selfIndex` -> `Refused:CeLoadedAfter` (unchanged: CE loaded after AMC MUST still refuse cleanly!)
  - `ceIndex < 0 && !standaloneSwitch` -> `Refused:CeRequiredInThisBuild`
  - `ceIndex < 0 && standaloneSwitch` -> `AmcModeKind.Standalone`
- **Phase 7 change:**
  - When `ceIndex < 0`, `ModeDecision.Decide(selfIndex, ceIndex)` always returns `new ModeResult(AmcModeKind.Standalone, RefusalReason.None)`.
  - Remove `StandaloneSwitch` check from `LoaderMod.cs` and remove `CeRequiredInThisBuild` from `ModeDecision.cs` and `RefusalMessages.cs` (or keep overloaded signature removed cleanly once all callers and `AMC.Loader.Tests` are updated).
  - Update [Program.cs](../../../../Source/AMC.Loader.Tests/Program.cs) so `Decide(2, -1)` asserts `"Standalone"`.
- **[About.xml](../../../../About/About.xml):**
  - Remove the `<li ...><packageId>CETeam.CombatExtended</packageId>...</li>` entry from `<modDependencies>`, leaving only `brrainz.harmony`.
  - Keep `<li ...>CETeam.CombatExtended</li>` in `<loadAfter>` and `<forceLoadAfter>`.
  - **Keep `<packageId>Faryzal2020.AMCCE_copy</packageId>`** and `<incompatibleWith><li>Faryzal2020.AMC</li></incompatibleWith>` unchanged per owner instruction ("skip the renaming packageId").
  - Update `<description>` to reflect optional CE / dual-mode support.
- **Matrix & Test Tooling Impact:**
  - Every `DevTools/dualmode/*.mjs` script that currently passes `-AmcStandalone` (`feature_scenario.mjs`, `run_phase6.mjs`, etc.) should stop passing `-AmcStandalone` (and `run_phase7.mjs` replaces `run_phase6.mjs` / becomes the active gate without `-AmcStandalone`).
  - In `phase7.matrix.json`, the former `no-ce-no-switch` refusal case transforms: **loading `[ludeon.rimworld, brrainz.harmony, faryzal2020.amcce_copy, rimtestharness.harness]` with zero extra switches now loads Standalone cleanly** (`mode.value == "Standalone"`), while `ce-wrong-order` still checks `Refused:CeLoadedAfter`.

---

## 4. Before-Release Blockers Audit (`docs/TODO.md`)

1. **TODO 13 (`TurretEditor/mcp-config-sample.json`):**
   - Line 16 currently contains: `"/Users/visiadidayateknologi/Library/Application Support/Steam/steamapps/common/RimWorld/Mods/AbsolutelyMoreCannonsCE/TurretEditor/mcp-server.js"`.
   - Fix: replace with a neutral placeholder such as `"<path-to-RimWorld>/Mods/AbsolutelyMoreCannons/TurretEditor/mcp-server.js"`.
2. **TODO 22 (`Shared/DevAgentBridge.cs`):**
   - Currently `[StaticConstructorOnStartup]` unconditionally patches `Root.Update` / `Root.OnGUI` (2 Harmony patches) and starts a `TcpListener` on `127.0.0.1:8765` for every player in both CE and Standalone payloads.
   - Searched entire codebase: the **only** caller of `127.0.0.1:8765` is [fabricator_scenario.mjs](../../../../DevTools/dualmode/fabricator_scenario.mjs).
   - **Important CE payload implication:** Because `DevAgentBridge.cs` sits under `Source/AbsolutelyMoreCannons/Shared/`, any change to it changes `Payload/CE/AbsolutelyMoreCannons.dll` (pinned at `73f0b771...`).
   - **Recommended fix (pending owner approval):**
     - Gate `DevAgentBridge`'s static constructor behind `GenCommandLine.CommandLineArgPassed("AmcDevBridge")`: when not passed, do **not** create `AMC_DevAgentBridgeRunner`, do **not** patch `Root.Update`/`Root.OnGUI`, and do **not** bind port `8765`.
     - Launch with `-AmcDevBridge` only in the `fabricator_scenario.mjs` step of `run_phase7.mjs` (or convert `fabricator_scenario.mjs` to RimTestHarness commands if preferred, though keeping `DevAgentBridge` gated behind `-AmcDevBridge` requires minimal diff and preserves `fabricator_scenario.mjs` unchanged).
     - Re-pin `DevTools/dualmode/baseline/ce_payload.sha256` after owner explicitly approves the `Shared/` change, and update `harmonyBridge.count` in `phase7.matrix.json` from `2` to `0` under normal startup (plus add/verify a check or note).
3. **TODO 36 (`Source/AbsolutelyMoreCannons/Standalone/Util/AmmoDebugActions.cs`):**
   - Adds `[DebugAction("AMC Standalone", "Load selected ammo from nearest stack", ...)]` which appears **only when RimWorld Dev Mode is enabled** (`Prefs.DevMode`).
   - Used by `DevTools/dualmode/standalone_fire.mjs` (`magazine-rules`).
   - Recommendation: keep in place (Dev Mode only, zero impact on normal gameplay, clean utility for mod debugging) — owner to confirm.
4. **19 Placeholder Textures (`DevTools/placeholders/placeholders.txt`):**
   - Confirmed 19 red-X PNGs remain in `Common/Textures/`. Agent never draws final art; documented cleanly in release checklist / `README.md` / `KNOWN_ISSUES.md` for the owner before Steam publish.
