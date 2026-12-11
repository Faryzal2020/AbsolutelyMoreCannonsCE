Notes:
- Issues written in this document may or may not be caused by recent implementation.
- Entries inputted in this document are not always issues or bugs, can be an improvement, changes, or a new feature.

Mode:
# NON-CE / Standalone
## Not implemented
- When using airburst shells (tested using 76mm) on indirect mode, at the point where the shell explodes it spawns a black square that fades out like a smoke. i don't know whether if this is a fault in the shader or code or a missing texture.
- When changing firemode from burst fire to single or full auto, currently it hides the 'burst selection' gizmo, i want it to not hide it but just disable it, just like how continuous firing mode would disable the burst selection gizmo.

## Implemented/Fixed by agent
- **Damage and armour model (`TODO 115`, Item 1):** `ArmorRules` and an AMC-only `ArmorUtility.GetPostArmorDamage` resolver now give proportional sharp loss through each armour layer, CE's partial-penetration blunt hit, behind-armour trauma for stopped hits, overkill carried to the parent part, and a direct-HE blast spread over the struck part's parent and neighbours. `Bomb_Secondary` spreads the same way. Verified by `ref-armour`, `damage-secondary`, `damage-armour-rule` and `he-direct-spread`; full Phase 6 gate green.
- **Turrets behind cover (`TODO`, Item 2):** `CompProperties_TurretViewTransfer` is now on `AMCTurretBase` and `AMCArtilleryBase` (20 per-def copies removed); a per-map `MapComponent_TurretViewTransfer` replaces the building walk, `CompTurretPrioritizeClosest` asks the verb for line-of-sight, and the kernel's muzzle check tries the target's shootable/lean cells. `view-transfer` and `muzzle-edge` pass in both modes.
- **Careful aim stopping and restarting (`TODO`, Item 3):** aim memory resumes an interrupted aim on the same target within 300 ticks, a muzzle line blocked for 60 ticks puts the target on a 180-tick short ignore list, and CE turret tracking now feeds the target's angular speed into traverse and widens its alignment tolerance. `aim-interrupts`, `first-shot-timing` and `ref-traverse` pass.
- **Fire-mode selection (`TODO`, Item 4):** the opt-in autocannons and rotary guns now offer Burst fire / Full auto / Single shot without CE. Burst fire is the old full burst, Full auto fires until the target is lost and grows its spread, and Single shot fires one round. The old short-burst mode is retired and the barrel's Burst: N applies only in a burst mode. `full-auto`, `mode-table`, `mode-commands`, `burst-size` and `modes-save-load` pass.
- **Cook-off wick (`TODO`, Item 5):** a successful cook-off now starts a 90–180-tick burning wick (`sssss` sound, burning-wick overlay, danger notice) instead of exploding at once. The turret cannot fire or reload during it, lethal hits are clamped to leave 1 HP so the wick can play out, another hit destroys and detonates it at once, and the wick survives save/load. `cook-off` passes in both modes.
- **Spray discipline save/load (`TODO 62`):** the ignore list (target ids, mark/expiry ticks, fail counts, health, ammo, label) and the health window now survive a load. `spray-save-load` checks the list is kept in both modes.
- **Mode swap carries player choices (`TODO 83`):** fire mode, aim mode, Continuous Firing and Prioritize Closest are carried onto the replacement turret; `swap-carry` passes in both modes (the modes are checked wherever the replacement's gun offers them).
- **Explosion mark across save/load (`TODO 139`):** the live AMC explosion ids are saved by `MapComponent_AMCExplosions`, so a blast saved mid-spread keeps AMC's Wall/building factors after the load. Code-level fix; no dedicated mid-blast save case yet.

- **World-tile shelling firing effects (`2A3 Kondensator` & indirect turrets):** Routed cross-map world shots (`HasWorldTarget`) through `Verb_LaunchProjectileCE.TryCastShot` (`Standalone/Verbs/Verb_LaunchProjectileCE.cs` & `Verb_ShootMortarCE.cs`) so `CompTurretSmoker` muzzle/heat/shockwave smoke and `CompTurretBarrel` recoil/flash/audio trigger identically to map shots.
- **Nuclear explosion (`406mm W23`) `120%` grass clear & tree-to-stump conversion (`MapComponent_NuclearDetonationManager.cs`, Shared):** Sweeps `120%` of `explosionRadius` (`60` tiles for W23) ignoring wall LOS shadows (only thick mountain roofs shield), vaporizes all grass/non-tree plants within `60` tiles (including behind 1/2/3-layer steel wall pillars), and converts trees within `60` tiles into `BurnedTree` stumps protected from native blast & Zone 2 overpressure destruction.
- **"Set Forced Target" circular explosion outline & minimum-range circle (`Verb_LaunchProjectileCE.DrawHighlight`):** Draws a pure O(1) geometric circle (`GenDraw.DrawCircleOutline`) for the projectile explosion radius (eliminating vanilla's per-frame tile-edge & LOS scan lag) and draws the weapon's `<minRange>` circle (supports large radii such as `406mm2A3`'s `minRange = 100`).
- **Large-radius explosion performance (`MapComponent_NuclearDetonationManager.cs`, `Common/Defs/Ammo/406mm2A3.xml`, `Standalone/Util/GenExplosionCE.cs`):** Pre-buckets concentric ring cells once per detonation (removing ~1.5M redundant grid checks per detonation), subsamples Zone 3 T+1 thermal ignitions, pre-vanishes non-tree plants ahead of native `BombSuper`, and caps per-cell ash/fleck floods on large (`>= 15` / `>= 22`) explosions without altering damage or custom `AMC_NukeEffect` visuals.
- **Standalone CIWS Overhaul (`Building_CIWS_CE.cs`, `ProjectileCE.cs`, `CompTurretBarrel.cs`, `CIWSRules.cs`, `TurretCIWSExtension.cs`):**
  - Full turret firing visuals and sound suite during air defense (`CompTurretBarrel` rotary spin/flash & burst sustainers `AMC_Vulcan_BurstLoop` / `AMC_Avenger_StartBurst`+`BurstLoop`+`EndBurst`, `CompTurretSmoker`, and `Casings.Throw`).
  - Early high-altitude target acquisition (`min(landingDist, drawDist) <= range`) firing real travelling `ProjectileCE` air-intercept tracers that track airborne pods/projectiles without colliding with ground cover.
  - Round-robin shoot-and-scoot burst cycling (`10` rounds at Pod 1 -> slew to Pod 2 while Burst 1 bullets are in flight -> per-arriving-bullet hit sparks & destroy roll -> repeat cycle until all targets are destroyed).
  - Drop-pod crash debris & raider vaporization: vaporizes all pawns (no corpses/survivors) and scatters `Steel`, `ChunkSlagSteel`, and a low chance of carried raider/cargo items around the landing site.
  - Configurable per-turret XML tuning parameters via `<li Class="AbsolutelyMoreCannons.TurretCIWSExtension">` on `Turret_20mmM61Vulcan_Base` (`20mmM61Vulcan.xml`) and `Turret_30mmGAU8Avenger_Base` (`30mmMGAU8Avenger.xml`).
- **World-map `AMC_TravelingShell` nose rotation (`Standalone/World/TravelingShell.cs`, `ShellingRules.cs`):** Overrode `ExpandingIconRotation` (`GenWorldUI.WorldToUIPosition` screen tangent + `90°` for vertically-UP sprites) and updated `Draw()`'s tangential planet-surface rotation (`SurfaceTangentialRotationDegrees`, skipping the 3D quad when `TransitionPct >= 1f`) so flying shells point toward the target settlement/tile on the world map.
- **CIWS `NonSnapTurretExtension` rotational rate & inertia (`Shared/TurretTrackingUtility.cs`, `TurretCIWSExtension.cs`, `Standalone/Things/Building_CIWS_CE.cs`, `20mmM61Vulcan.xml`, `30mmMGAU8Avenger.xml`):** Added `TurretTrackingUtility.StepInertialTraverseToAngle` using the same actuator/head-weight kinematic braking curve (`NonSnapExtension.speed`), removed `ForgetTraverseState` snap overrides, and lowered `maxEngageAngleDelta` to `3°` (`ciwsSlewSpeedMultiplier = 1.0`, `minCiwsSlewDegPerTick = 0`) so CIWS turrets slew smoothly at their true rotational rate before firing.
- **CIWS drop-pod raid summary alert (`Standalone/Things/MapComponent_CIWSRaidTracker.cs`, `Common/Languages/English/Keyed/AMC_Keys.xml`, `Building_CIWS_CE.cs`):** Consolidated per-wave drop-pod detections and CIWS interceptions across the map and emits a single summary `Messages.Message` (`AMC_Standalone_CIWSRaidReport`: detected count & shot-down count with `LookTargets`) once the wave finishes (`45` ticks after the last hostile skyfaller lands or is destroyed).
- **Architect menu turret placement `[Error_1]` (`Shared/HarmonyPatches.cs`):** Updated `Prefix_PlaceWorker_ShowTurretRadius_AllowsPlacing` so CE-derived turret verbs (`Verb_ShootCE`, etc.) that vanilla `PlaceWorker_ShowTurretRadius.AllowsPlacing` fails to match never dereference a null `VerbProperties` when placing blueprints, safely drawing `<range>` and `<minRange>` highlights directly in the prefix.
- **`TODO 137` — Cached reflection delegates & `CombatTuningDef` lookup (`Shared/CompAirburstFragments.cs`, `Shared/CompTurretAmmoCookOff.cs`, `Shared/CompProperties_TurretAmmoCookOff.cs`, `Standalone/Data/CombatTuningDef.cs`, `StandaloneBootstrap.cs`):** Cached all `Combat.Penetration` delegates in static fields (`!Backend.IsCE`) and cached `CombatTuningDef.Lookup()` with automatic reset across XML translation / play-data reloads.
- **`TODO 39` — Per-map `ReloadablesRegistry` & fast `ShouldSkip` (`Standalone/Reload/ReloadablesRegistry.cs`, `WorkGiver_ReloadTurrets.cs`, `WorkGiver_ReloadAutoLoader.cs`, `Building_TurretGunCE.cs`, `Building_AutoloaderCE.cs`):** Maintained per-map lists of spawned Standalone turrets and autoloaders via `SpawnSetup`/`DeSpawn` and implemented fast `ShouldSkip` (while keeping right-click `forced` `JobFailReason` messages intact).
- **`TODO 34` — `CompAmmoCapacitor` play-data reload cache reset (`Shared/CompAmmoCapacitor.cs`, `StandaloneBootstrap.cs`, `DevTools/test/fabricator_scenario.mjs`):** Added `ThingDefOf.Steel` reference-sentinel invalidation (`EnsureCachesCurrent()` / `ClearStaticCaches()`) so `AllAmmoRecipes` and `AllModuleDefs` refresh automatically on in-process play-data reloads in both modes (`reload-cycle` verified).
- **Turrets could not fire at walls (found by the tests, 2026-12-11; `TODO 147`):** since the view-transfer comp went onto every turret (2026-12-10), a turret ordered onto a wall, or any other thing that fills its cell, warmed up again and again and never fired. `Shared/HarmonyPatches_TurretViewTransfer.cs` `CustomLineOfSight` judged the target's own cell as a blocker; it now leaves the end cell out, as vanilla's line of sight does. Covered by `combat:traverse-mid-burst` (passes without CE).

## Confirmed working without issues
- Enabling CE below AMC in the mod list shows the clean refusal Dialog_MessageBox on startup.
- AMC appears cleanly under Options -> Mod Settings in both RW 1.7 + CE and RW 1.7 Vanilla, and sliders work.
- Selecting an indirect artillery piece loaded with shelling ammo -> clicking Attack world tile draws the world range ring, shows the non-hostile faction confirmation prompt, displays world-object health bars, opens the local open-sky cell picker when player pawns are on the target map, and delivers counter-battery/retaliation letters cleanly.
- Reset Reload works when autoloader loses power mid-reloading
- Ammo fabricator UI tabs working
- custom minRange ring rendering works fine

# CE
## Not implemented
## Implemented/Fixed by agent
- **Shared plan Items 2–5 (CE mode):** all turrets now carry the view-transfer comp with the per-map lookup and lean-cell target checks; CE tracking feeds the target's angular speed into its traverse; a successful cook-off uses the same burning wick; and the barrel's Burst: N applies in CE Auto/Burst but not Single. Full auto itself stays Standalone-only.
- **Spray discipline save/load (`TODO 62`, CE too):** the ignore list and health window are saved in the shared comp; `spray-save-load` passes in CE mode.
- **Mode swap carries player choices (`TODO 83`, CE too):** fire mode, aim mode, Continuous Firing and Prioritize Closest are carried by `CompTurretModeSwap`; `swap-carry` passes in CE mode.
- **World-tile shelling firing effects (`HarmonyPatches.cs`):** Patched `CombatExtended.Verb_ShootMortarCE.TryCastGlobalShot` so `CompTurretSmoker` and `CompTurretBarrel` recoil/flash/audio also trigger when firing artillery at world targets in CE mode.
- **Nuclear explosion (`406mm W23`) `120%` grass clear, `BurnedTree` stumps & explosion performance (`MapComponent_NuclearDetonationManager.cs`, `Common/Defs/Ammo/406mm2A3.xml`):** Shared ring-bucketed `120%` (`60`-tile) non-tree plant clear (ignoring wall LOS shadows behind multi-layer walls), `BurnedTree` stump conversion, Zone 3 thermal ignition subsampling, and capped per-cell ash/fleck spawning (`doExplosionVFX = false`, `postExplosionSpawnChance = 0.05` while preserving `AMC_NukeEffect`) active in both CE and Standalone.
- **Shared XML extension schema (`TurretCIWSExtension.cs`, `20mmM61Vulcan.xml`, `30mmMGAU8Avenger.xml`):** Defined `TurretCIWSExtension` in `Shared/` with `ciwsSlewSpeedMultiplier = 1.0`, `minCiwsSlewDegPerTick = 0`, and `maxEngageAngleDelta = 3` so rotary cannon XML tuning loads cleanly in both modes.
- **Architect menu turret placement `[Error_1]` (`Shared/HarmonyPatches.cs`):** Updated `Prefix_PlaceWorker_ShowTurretRadius_AllowsPlacing` to handle non-vanilla turret verb classes cleanly without `NullReferenceException` when placing turrets.
- **Shared inertial traverse helper & reflection caching (`Shared/TurretTrackingUtility.cs`, `CompAirburstFragments.cs`, `CompTurretAmmoCookOff.cs`, `CompProperties_TurretAmmoCookOff.cs`):** Added `StepInertialTraverseToAngle` and cached Standalone penetration delegates cleanly behind `!Backend.IsCE` with zero `#if` directives in `Shared/`.
- **`TODO 34` — `CompAmmoCapacitor` play-data reload cache reset (`Shared/CompAmmoCapacitor.cs`):** Automatically invalidates `AllAmmoRecipes` and `AllModuleDefs` when `ThingDefOf.Steel` changes across in-process play-data reloads (verified by `fabricator_scenario.mjs --case=reload-cycle` in CE mode).
## Confirmed working without issues





# Error messages
- [Error_1] **Fixed** by the `Prefix_PlaceWorker_ShowTurretRadius_AllowsPlacing` change above; the stack below is the original report.
- [Error_1] Exception in UIRootUpdate: System.NullReferenceException: Object reference not set to an instance of an object.
[Ref 6E0CD285]
   at RimWorld.PlaceWorker_ShowTurretRadius.AllowsPlacing(BuildableDef checkingDef, IntVec3 loc, Rot4 rot, Map map, Thing thingToIgnore, Thing thing) in Assembly-CSharp.dll:token 0x600d0dc+0x74
   at RimWorld.GenConstruct.CanPlaceBlueprintAt_NewTemp(BuildableDef entDef, IntVec3 center, Rot4 rot, Map map, Boolean godMode, Thing thingToIgnore, Thing thing, ThingDef stuffDef, Boolean ignoreEdgeArea, Boolean ignoreInteractionSpots, Boolean ignoreClearableFreeBuildings, Predicate`1 skipBlockingThing) in Assembly-CSharp.dll:token 0x600cb21+0x0
   at RimWorld.Designator_Place.SelectedUpdate() in Assembly-CSharp.dll:token 0x600b9d9+0x5f
   at RimWorld.Designator_Build.SelectedUpdate() in Assembly-CSharp.dll:token 0x600b9b3+0x0
   at RimWorld.MapInterface.MapInterfaceUpdate() in Assembly-CSharp.dll:token 0x600c55e+0x25
   at RimWorld.UIRoot_Play.UIRootUpdate() in Assembly-CSharp.dll:token 0x600c881+0x15
    - PREFIX AbsolutelyMoreCannons.TurretBarrelAnimation: RimWorld.PlaceWorker_ShowTurretRadius.AllowsPlacing <- Boolean AbsolutelyMoreCannons.HarmonyPatches:Prefix_PlaceWorker_ShowTurretRadius_AllowsPlacing(BuildableDef checkingDef, Map map, AcceptanceReport& __result)
    at Verse.Log.Error(String text) [0x41]
    at RimWorld.UIRoot_Play.UIRootUpdate() [0x15]
    at Verse.Root.Update() [0x7A]
    at Verse.Root_Play.Update() [0x0]
    at .InvokeMessageMethod_Verse.Root_Play.Update(Closure , Object ) [0xFFFFFFFF]
    at Waylith.UnityCompat.UnityWorld.InvokeMessage(UnityComponentState component, UnityMessageType messageType) [0x2A]
    at RimWorldWaylith.Bootstrap+<>c__DisplayClass21_0.<Initialize>b__4() [0x0]
    at Waylith.EngineApplication.RunFrame() [0x5DC]
    at RimWorldWaylith.Program.Main(String[] args) [0x216]