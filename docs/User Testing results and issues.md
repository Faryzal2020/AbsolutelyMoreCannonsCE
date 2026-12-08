Notes:
- Issues written in this document may or may not be caused by recent implementation.
- Entries inputted in this document are not always issues or bugs, can be an improvement, changes, or a new feature.

# Still Testing (Ignore)
- TODO 137 (Standalone perf): CompAirburstFragments and cook-off comps currently build a reflection delegate on every fragment/hit (written that way earlier to keep Shared/ untouched), and CombatTuning.Current looks up AMC_CombatTuning on every read instead of caching once per load. Easy win for heavy airburst/rotary firefights.
- TODO 39 (Standalone perf on large bases): Reload WorkGivers enumerate all player turrets/autoloaders on every colonist Hauling scan without a fast ShouldSkip check.
- TODO 34 (Both modes): CompAmmoCapacitor (Ammo Fabricator) caches recipes/modules in static lists that are never cleared on an in-process play-data reload (e.g., changing game language without restarting).


Mode:
# NON-CE / Standalone
## Not implemented
- when artillery attacking other settlements, i want the shell icon (AMC_TravelingShell) on the world map to point towards the target instead of pointing up/north. i will draw the texture with the shell pointing vertically.
- when CIWS detects drop pods / projectiles, make it compatible with NonSnapTurretExtension and respect the rotational rate when firing towards the target instead of snap-rotate between each targets.
- when CIWS intercepted a drop pod raid, send an event alert message about how many drop pod was detected and how many shot down. one message for one raid event, not per turret.

## Implemented/Fixed by agent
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
- **World-tile shelling firing effects (`HarmonyPatches.cs`):** Patched `CombatExtended.Verb_ShootMortarCE.TryCastGlobalShot` so `CompTurretSmoker` and `CompTurretBarrel` recoil/flash/audio also trigger when firing artillery at world targets in CE mode.
- **Nuclear explosion (`406mm W23`) `120%` grass clear, `BurnedTree` stumps & explosion performance (`MapComponent_NuclearDetonationManager.cs`, `Common/Defs/Ammo/406mm2A3.xml`):** Shared ring-bucketed `120%` (`60`-tile) non-tree plant clear (ignoring wall LOS shadows behind multi-layer walls), `BurnedTree` stump conversion, Zone 3 thermal ignition subsampling, and capped per-cell ash/fleck spawning (`doExplosionVFX = false`, `postExplosionSpawnChance = 0.05` while preserving `AMC_NukeEffect`) active in both CE and Standalone.
- **Shared XML extension schema (`TurretCIWSExtension.cs`, `20mmM61Vulcan.xml`, `30mmMGAU8Avenger.xml`):** Defined `TurretCIWSExtension` in `Shared/` so rotary cannon XML tuning loads cleanly in both modes.
## Confirmed working without issues