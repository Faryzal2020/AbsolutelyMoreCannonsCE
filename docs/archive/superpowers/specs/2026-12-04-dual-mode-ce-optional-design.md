# AMC dual-mode (Combat Extended optional) — design

Date: 2026-12-04
Status: in progress. Phase 1 (restructure, loader), phase 2 (Standalone foundation), phase 3 (ammo loop), phase 4
(shared features on the kernel) and phase 5 (the combat model without CE, on a faster test base) are built; their
gates (`DevTools/dualmode/run_phase1.sh` and `run_phase5.sh`; `run_phase5.sh` superseded `run_phase4.sh`, which had
superseded `run_phase2.sh` and `run_phase3.sh`; each now only says so, and the newest runs their checks) stood as
follows on 2026-12-08: `run_phase5.sh` passed in full on AMC `73f379e`, after phase 5's fix wave; `run_phase1.sh`
passed every step but its last, which failed on the known-flaky `open_top` checks it has no tolerance for
(`docs/TODO.md` 1 and 2; the phase 5 plan's "Outcome", section "Final gate runs", has every run); phases 6
(cross-map shelling) and 7 (remainder and release) are to do. Phase 5's differences from CE and its questions for the
owner are in its plan's "Outcome" (`docs/archive/superpowers/plans/2026-12-06-dual-mode-phase5-combat-model.md`).

## Intent

Absolutely More Cannons (AMC) today hard-depends on Combat Extended (CE). The goal is one
package that runs both with CE and without it, so it can replace the original non-CE AMC on
its Steam item. The CE version is the single source of truth: the same XML, the same
numbers, the same features. Without CE, AMC supplies its own implementation of the
mechanics it needs ("Standalone mode").

The owner's framing: this is the CE version made compatible with vanilla, not a vanilla mod
with a CE patch. Nothing is taken from the old non-CE AMC.

## Goals

1. **Auto-detect.** The mod works out by itself whether CE is active. No user setting.
2. **Wrong order never half-loads.** CE active but loaded after AMC → AMC loads nothing
   and reports one clear error. It never falls back to Standalone mode when CE is present.
3. **Harmony is the only declared dependency.**
4. **One XML def set.** No per-mode copies of turret, gun, ammo, projectile or recipe defs.
   Stats are identical in both modes.
5. **CE mode is unchanged.** Same classes, same behaviour as today's build.
6. **Standalone mode keeps the mechanics** listed under "Mechanic mapping", including the
   current ammo system and cross-map shelling.
7. **Automated tests through RimTestHarness** cover both modes and the load-order cases.

## Non-goals

- Old saves (RimWorld 1.5/1.6, the old AMC, the published AMCCE 1.5). New 1.7 saves only.
- Switching a save between CE mode and Standalone mode. Never supported.
- Separate vanilla balancing. Standalone mode uses the CE numbers through a few global
  conversion constants (see "Conversion constants").
- RimWorld 1.6. The target is 1.7; 1.6 is checked after release.
- Renaming the package. `packageId` stays `Faryzal2020.AMCCE_copy` during development and
  changes to `Faryzal2020.AMC` only at release.

## Anti-goals

- **Never impersonate CE.** In Standalone mode no type in the `CombatExtended` namespace may
  exist, so other mods that detect CE by type name are not fooled.
- **Never copy CE code.** CE is under a Creative Commons 4.0 licence. Standalone C#
  implementations are written fresh from observed behaviour and AMC's own XML fields.
  Stand-in **defs** do reproduce CE's current values (owner's decision, 2026-12-04; the
  owner will notify the CE developers and credit CE on the Workshop page).
- **A half-built Standalone mode never reaches players** (see "Interim behaviour").
- **Never change CE-mode behaviour as a side effect** of making Standalone mode work.

## Constraints found during research

- The game loads each mod's `Assemblies/*.dll` in load order and rejects a DLL whose
  `GetTypes()` fails. Six AMC classes inherit CE types, so today's DLL cannot load without
  CE or before CE.
- Mod classes are constructed after **all** assemblies are loaded and **before** any XML is
  read (`LoadedModManager.LoadAllActiveMods`). A mod constructor can therefore load further
  assemblies and change its own `foldersToLoadDescendingOrder`.
- XML parent lookup (`ParentName`) only sees mods loaded earlier. Wrong order today gives
  897 errors and a half-loaded mod.
- `LoadFolders.xml` supports `IfModActive`, `IfModActiveAll`, `IfModNotActive`. They test
  whether a mod is active, not where it sits in the order.
- CE compares exact types in several places (`thingClass == typeof(ProjectileCE_Explosive)`
  in `DefUtility`, `verbClass == typeof(Verb_ShootCE)` in the turret-radius patch,
  `type == typeof(BulletCE)` in `ProjectileCE`). Pointing XML at AMC subclasses of CE
  classes would change CE-mode behaviour.
- A mod class inside a late-loaded assembly is not constructed by the game and is not
  listed in Options unless it is added to `LoadedModManager.runningModClasses`.
- The project does not build on macOS as checked in: the csproj only probes Windows/Linux
  game paths, and it needs a local, untracked `lib/UnityEngine.CoreModule.dll` type
  forwarder.
- The modular release split is scrapped (owner's decision, 2026-12-04). AMC ships as a
  single mod and `DevTools/deploy_modules.py` is deleted. A core-only split may come after
  this project and is out of scope here.

## Evidence

Two throwaway mods were run headless on game 1.7.5026 through RimTestHarness, then deleted.

| Case | Result |
|---|---|
| Loader picks a payload DLL in its constructor, no CE | Payload class based on vanilla `Bullet`; 0 errors |
| Same, CE before the mod | Same class name based on `CombatExtended.BulletCE`; only the 425 baseline headless CE errors |
| CE after the mod | Exactly 1 error from the loader, no defs loaded |
| Shared XML in today's CE vocabulary, CE active | Turret is `CombatExtended.Building_TurretGunCE`, magazine 30/30, 9 launches, 8 impacts in 900 ticks |
| Same XML, no CE, translated on load | Turret is the stand-in class, fired from a 30-round magazine using the ammo-set link, target destroyed, 0 errors, no `CombatExtended.*` type visible |

## Approaches

**A. Translate on load (chosen).** XML stays exactly as written today, in CE vocabulary.
Without CE, AMC rewrites `CombatExtended.X` to its own `X` in AMC's XML before the game
parses it. CE mode is byte-for-byte unchanged. TurretEditor, the MCP server and the wiki
scripts need no changes.

**B. Rename XML to AMC classes.** XML points at AMC classes that subclass CE's when CE is
installed. Explicit, but CE's exact-type checks make it a standing CE-mode regression risk,
and it needs a mass rename of 106 def files and every tool that reads them.

**C. Two def sets.** A CE folder and a vanilla folder. Ruled out by goal 4.

**D. Shim types in the `CombatExtended` namespace.** Zero translation, but it impersonates
CE to every other mod. Ruled out by the first anti-goal.

The owner picked A on 2026-12-04.

## Architecture

### Package layout

```
About/About.xml                 Harmony is the only modDependency; CE in forceLoadAfter
LoadFolders.xml                 v1.7: "/", "Common", and "Standalone" IfModNotActive CE
Assemblies/AMC.Loader.dll       tiny, references neither CE nor the payload
Payload/CE/AbsolutelyMoreCannons.dll          built against CombatExtended.dll
Payload/Standalone/AbsolutelyMoreCannons.dll  no CE reference
Common/Defs, Textures, Sounds, Languages      unchanged, shared by both modes
Patches/                        unchanged, shared; must not contain CE class names
Standalone/Defs                 stand-in defs, loaded only without CE
Standalone/Patches              small adaptations of shared defs, loaded only without CE
```

`Payload/` is deliberately not an `Assemblies/` folder, so the game never loads those DLLs
by itself. Both payloads keep the assembly name `AbsolutelyMoreCannons` and the namespace
`AbsolutelyMoreCannons`; only one is ever loaded in a session. `.gitignore` gets an
exception for `Payload/**/*.dll`, matching today's committed `Assemblies/*.dll`.

### Loader

`AMC.Loader.dll` contains one `Verse.Mod` subclass. In its constructor it:

1. Decides whether CE is present: any running mod whose packageId, lower-cased and with a
   trailing `_steam` or `_copy` removed, equals `ceteam.combatextended`, **or** any loaded
   mod assembly named `CombatExtended`.
2. Picks a mode:

   | Situation | Mode |
   |---|---|
   | CE not present | Standalone |
   | CE present and earlier in the load order than AMC | CE |
   | CE present and later than AMC | Refused |

3. **Refused:** clears `content.foldersToLoadDescendingOrder`, logs one error naming the
   fix ("move Absolutely More Cannons below Combat Extended"), queues a message box for the
   main menu, loads no payload and applies no Harmony patches. The game has already read the
   mod's textures and sounds by then (it scans them before any mod code runs); no defs,
   patches or code are loaded. An old `Assemblies/AbsolutelyMoreCannons.dll` left from the
   previous layout is also a refusal: the loader unregisters it before its code can run.
4. **CE or Standalone:** makes the load folders agree with the mode (removes `Standalone`
   if CE was detected only by assembly, i.e. a CE build with a different packageId),
   `Assembly.LoadFrom`s the payload, calls `GetTypes()`, adds it to
   `content.assemblies.loadedAssemblies`, calls `GenTypes.ClearCache()`.
5. Constructs the payload's mod class (`TurretBarrelAnimationMod`, name kept so existing
   settings files still match) and registers it in `LoadedModManager.runningModClasses` so
   it appears in Options and `GetMod<T>()` works. The loader's own mod class has no
   settings category.
6. Exposes the decision as a static (`AmcMode.Current`, set before the payload's mod class is
   constructed) and logs one line stating the mode.
7. Subscribes once to `UnityStubs.ModLoadingHooks.AfterAssembliesLoaded`. When the game
   reloads play data in-process (e.g. a language change), it builds new mod content packs but
   does not construct the loader again; the handler re-applies the decision to the new pack
   (payload assembly back in, or load folders cleared again), with no second error or dialog.

`About.xml` at release: `modDependencies` lists only `brrainz.harmony`; CE moves to
`loadAfter` and `forceLoadAfter`; the description says CE is optional. The runtime check in
the loader is still required, because mod managers and hand-edited configs bypass the UI.

### Interim behaviour (author's call)

Standalone mode is not playable until phase 6 is done. Until the release phase:

- `About.xml` keeps CE as a hard dependency, exactly as today. It flips to Harmony-only in
  phase 7 together with the packageId rename.
- Without CE the loader refuses, like the wrong-order case, with the message "this build
  requires Combat Extended". Standalone mode is reachable only with a developer switch
  (the `-AmcStandalone` command-line argument), which RimTestHarness passes for Standalone
  runs. Phase 7 removes the switch and makes Standalone the normal no-CE result.
- Nothing is published to the original AMC Steam item before phase 7. CE-only interim
  builds may go out on the existing CE item as usual; for CE users they behave as today.

So "shippable alone" for phase 1 means: safe for CE users, with a clean refusal in place of
897 errors for a wrong load order.

Since phase 2 the switch reaches a loadable Standalone mode: every def loads with 0 errors and
every AMC turret fires from a magazine (one flat, straight shot per round; magazines are filled
only by developer tools, since reloading by colonists is phase 3). Everything else listed for
phases 3 to 7 is not there yet. It is still a developer-only state.

### Payload builds

One C# project, built twice with a `Backend` property (`CE` or `Standalone`).

```
Source/AMC.Loader/               loader project
Source/AbsolutelyMoreCannons/
  Shared/                        compiled into both payloads
  BackendCE/                     CE build only: code that only has meaning with CE
  Standalone/                    Standalone build only: AMC's own combat kernel
```

- The **Standalone kernel** lives in namespace `AbsolutelyMoreCannons.Standalone`. It
  defines types with the same simple names as the CE types AMC uses
  (`Building_TurretGunCE`, `Verb_ShootCE`, `ProjectileCE`, `CompAmmoUser`, `AmmoDef`,
  `AmmoSetDef`, …) and the subset of members AMC's shared code touches.
- Shared code reaches the backend through one namespace switch (a global using/alias set
  by the build: `CombatExtended` for the CE build, `AbsolutelyMoreCannons.Standalone` for
  the Standalone build). The aim is that most of the 39 CE-touching files compile against
  either backend with no per-line `#if`.
- Reflection-by-name strings (`"CombatExtended.Building_TurretGunCE"`) go through one
  helper that returns the right full name for the active backend.
- A file moves to `BackendCE/` when its mechanic is switched off in Standalone mode (see
  the mapping table). The kernel does not grow inert members just to keep such a file
  compiling.
- The csproj detects the game and Workshop folders on Windows, Linux and macOS (as
  RimTestHarness's csproj does), with property overrides. The `UnityEngine.CoreModule`
  type-forwarder shim becomes a small tracked project so a clean checkout builds.
- A static check fails the build if `AMC.Loader.dll` or the Standalone payload references
  the `CombatExtended` assembly.

### XML translation (Standalone mode only)

The Standalone payload installs a Harmony prefix on
`LoadedModManager.CombineIntoUnifiedXML`. For every XML asset that belongs to an AMC
content pack it rewrites these prefixes in def-type element names, `Class` attributes and
text nodes that start with the prefix:

| From | To |
|---|---|
| `CombatExtended.` | `AbsolutelyMoreCannons.Standalone.` |
| `ProjectileImpactFX.` (a namespace inside CombatExtended.dll) | `AbsolutelyMoreCannons.Standalone.ImpactFX.` |

Only the loader's own content pack is translated. Other mods' XML is never touched. Translation runs before XML patches, so third-party patches see the
translated names in Standalone mode.

`Patches/` files are loaded by a different path and are not translated. Rule: AMC's shared
patch files contain no CE class names; a test enforces it.

Every field the XML sets on a translated class must exist on the stand-in class, otherwise
the game logs an unknown-field error. The Standalone load test (0 errors) is the gate; a
fast static pre-check may be added by the builder.

### Stand-in defs (`Standalone/Defs`)

Loaded only without CE. They carry the same names the shared XML already refers to, and
reproduce CE's current values for every field that has a Standalone meaning, so stats AMC
inherits from CE are identical in both modes. A dev script extracts those values from the
installed CE and diffs them against `Standalone/Defs`, so drift after a CE update is
visible. The def-parity test covers inherited stats. (Built in phase 2 as the stand-in probes
of `DevTools/dualmode/phase2.matrix.json`, compared by `def_parity.mjs`.)

- **StatDefs:** `Bulk`, `SightsEfficiency`, `ShotSpread`, `SwayFactor`, `AimingAccuracy`,
  `NightVisionEfficiency_Weapon`, `ReloadSpeed`.
- **Abstract parents:** `BaseTurretGun`, `MediumAmmoBase`, `HeavyAmmoBase`, `BaseBulletCE`,
  `BaseExplosiveBullet`, `BaseFragment`, `AdvancedAmmoRecipeBase`,
  `Base20x102mmNATOBullet`.
- **Ammo categories:** `GrenadeHE`, `ExplosiveAP`, `GrenadeIncendiary`, `Sabot`,
  `ArmorPiercing`, `GrenadeHETF`, `RocketHEAT`, `Antigrain`, `IncendiaryAP`.
- **Projectiles and effects:** `Fragment_Small`, `Fragment_Large`, the casing filth and
  flecks, `Fleck_SparkThrownFast`.
- **Damage defs:** `Bomb_Secondary`, `Flame_Secondary`, `Fragment`.
- **Other:** ThingCategoryDef `Ammo`, ConceptDef `CE_MortarDirectFire`.
- **Shelling:** the travelling-shell world object, shelling-response defs per tech level
  and world-object health modifiers, with CE's values. The world-map shell icon is an AMC
  texture (CE's art is not reused).
- **Stock CE ammo AMC uses directly** (M61 Vulcan, GAU-8): AMC-authored stand-ins for
  `AmmoSet_30x173mmNATO`, `Bullet_30x173mmNATO_AP`, `Bullet_20x102mmNATO_AP` and the four
  `Ammo_20x102mmNATO_*` items.

`Standalone/Patches` swaps the CE-only recipe ingredients `FSX` and `Prometheum` for
Chemfuel in AMC recipes and the fabricator's material list.

Known risk: another non-CE mod could define a def with one of these names. Accepted for
now; the load tests will show it if it happens with a tested mod.

## Mechanic mapping in Standalone mode

"Same" = AMC's own implementation of the same mechanic, driven by the same XML numbers.

| Mechanic | Standalone behaviour | Status |
|---|---|---|
| Ammo items, ammo sets, magazines, reload hauling, ammo-type switching | Kernel implementation | Same |
| Autoloaders | Kernel implementation. One difference from CE: while an autoloader's feeding cycle waits for power, the turret it feeds shows a "Reset reload" command that abandons the cycle (the pause itself stays as CE has it; owner, 2026-12-06; TODO 40) | Same |
| Ammo recipes, ammo fabricator | Unchanged; FSX/Prometheum → Chemfuel | Same |
| Fire modes (auto/burst/single) | Kernel implementation (phase 4). The barrel's "Burst: n" count overrides the fire mode's burst size in both modes on 15 of the 16 guns with a fire-mode command (TODO 64; kept as it is, owner, 2026-12-06) | Same |
| Direct/indirect mode swap | Unchanged | Same |
| Cross-map shelling, incl. nuclear shell, settlement damage and retaliation | Kernel implementation that plays like CE's (below) | Same |
| Barrel recoil/spin, muzzle smoke, enclosed turret, view transfer, FCS requirement, prioritize closest, preserve ammo, spray discipline, cook-off, impact decals, tracers, scattered sparks, nuclear effects, status overlay, fabricator personality, settings, Muzzle Flash and SOS2 compat | Shared code on the kernel's hook points (phase 4). Built with these changes: the FCS's range bonus is gone in both modes and replaced by a shorter pause between bursts (owner, 2026-12-05; its 10% and 25% kept, owner, 2026-12-06); scattered sparks, dead in both modes, now appear (owner, 2026-12-05); a forced target wins over spray discipline in both modes (owner, 2026-12-06); prioritize closest, preserve ammo and spray discipline needed the kernel's own target choice and before/after-shot steps; preserve ammo's reach without CE stays 3 cells beside the firing line (owner, 2026-12-06; CE's own arithmetic gives about 1 + 3/L, TODO 57); tracers and sparks on real airburst fragments without CE wait for phase 5's airburst (TODO 68); the open-top gunner's shield protection without CE came with phase 5's gun shield (TODO 69, Task 17); settings that act only with CE are hidden without CE (until phase 5 gives them an effect, owner, 2026-12-06) | Same |
| Targeting HUD, CE's "Targeted area" (body-part) command | Not part of the no-CE mode (owner, 2026-12-05); the HUD's settings are hidden there | Off |
| Projectile flight | Built (phase 5 Task 9): the kernel flies its own projectiles, flat, at the XML speed in CE's unit (cells per second), judging the line of fire from the muzzle and hitting what it crosses by vanilla's chances, with a height test at the intended target only; a shot at a ground cell comes down where its line meets the ground and meets what stands on the cell (the fix wave); indirect shells fly overhead (Task 15) | Analogue |
| Accuracy: sway, spread, sights, recoil, aim modes, FCS bonus, accuracy override, light penalty | Built (phase 5 Task 10): the same numbers feed AMC's model of sway, mounted recoil and spread; the shot leaves along the barrel, so light, weather and lead move no shot sideways, as with CE (question 1); the spread reduction acts in both modes (question 2, a change to the CE build) | Analogue |
| Armour penetration, damage | Built (phase 5 Task 12): converted by the global constants (below), with secondary damage after each hit and CE's building factor for AMC's bullets; vanilla's injury rules remain (a hit cannot deal more than the body part's health: TODO 115) | Analogue |
| Explosions, fragments, secondary damage, airburst | Built (phase 5 Tasks 12-14): vanilla's explosion with every XML parameter and vanilla's falloff (question 6), the explosive filler after the hit, a shell that strikes a wall bursts in its cell; fragments are kernel projectiles thrown in one tick; airburst by proximity fuse (direct) or altitude fuse (indirect), a proximity shell that meets no hostile is a dud as with CE (question 8) | Analogue |
| Guided and VLS missiles | Built (phase 5 Task 16): the kernel's guided round steers from its first tick as with CE (question 8), retargets around where a lost target last stood, steers at a ground cell | Analogue |
| Inertial traverse, rotation arc limit | Built (phase 5 Task 11): the shared inertial traverse on the kernel turret, mid-burst tracking, the heading saved; the firing arc acts as it does with CE at CE's default settings (not at all: question 7) | Analogue |
| Open-top gun shield | Block chance by front arc (phase 5 Task 17): a shot at a seated gunner from inside the shield's arc is stopped with the share of his box at or below the shield (a shot is as likely at any height of him) and strikes the turret instead; a Sharp round whose mm exceed the plate's goes through with the rest, a Blunt-only or explosive one never does; explosions are judged from the seat cell with `explosiveProtection` as with CE. Vanilla bullets and the kernel's projectiles alike | Analogue |
| Indirect-fire charges | Built (phase 5 Task 15): the smallest charge that reaches sets the shell's speed and flight time; CE's range error moves the landing point; same map only (cross-map: phase 6) | Analogue |
| Trader stock and bench enabling (`CE_AutoEnable*` tags) | Small AMC injector reading the same tags | Analogue |
| Casings | Built (phase 5 Task 18): one fleck per shot from the gun's casing offset, a heap of casings beside the turret one shot in ten; placeholder textures (question 10) | Analogue |
| Ammo stacks that cook off or detonate | Built (phase 5 Task 19): CE's default rule, a hit queues rounds that go off one at a time as flashes (no round flies) or small blasts, a damaged stack that is destroyed goes up whole (one at full health destroyed by a single hit does not: CE's rule, copied) | Same |
| CIWS interception (two rotary cannons) | Simplified: targets incoming shells and drop pods. Until built, they act as ordinary guns | Analogue, last phase |
| Suppression immunity, tactical-manager fix | — | Off |
| Shot height, barrel height, elevation clamp | Minimum range only | Off |
| Charge boost (steep arcs) | — | Off |
| Bulk, CE loadouts | Stat exists so XML parses; not shown | Off |
| Ballistics telemetry overlay | CE-only dev tool | Off |
| Artillery markers (spotting bonus, marker requirement) | Depends on CE's binoculars; any open-sky cell can be targeted | Off |

## Standalone kernel components

Each is specified by behaviour; class shapes are left to the builder, except that names
match the CE names the XML and shared code use.

**Turret (`Building_TurretGunCE`, based on vanilla `Building_TurretGun`).** Reads its
magazine from the gun's `CompAmmoUser`; will not fire when empty; shows ammo status;
supports manned and unmanned operation as vanilla does. Rotation is non-snapping with a
traverse speed, and honours `CompFireArc` and AMC's clamping extension as a horizontal arc.
`GunDrawExtension` and `MultiBarrelExtension` drive the top's draw size, offset and barrel
cycling.

**Verbs (`Verb_ShootCE`, `Verb_ShootMortarCE`).** Consume one round per shot; take the
projectile from the current ammo's link in the ammo set; apply the spread model; honour
fire mode burst sizes. The mortar verb fires overhead shells, uses `circularError` and
charges, and is the entry point for cross-map shelling.

**Ammo (`AmmoDef`, `AmmoSetDef`, `AmmoCategoryDef`, `CompAmmoUser`).** Parses the existing
XML including the `<Ammo_X>Bullet_X</Ammo_X>` link form. Colonists haul the selected ammo
to a turret and reload it over `reloadTime`; switching ammo type unloads the current
rounds; empty turrets request a reload automatically. AMC's cook-off comp and fabricator
work against this comp unchanged.

**Autoloader (`Building_AutoloaderCE`, `CompProperties_AmmoListUser`).** Holds ammo of the
listed sets and reloads the turret it serves without a colonist, with the same player
controls AMC's three autoloaders offer today.

**Fire modes (`CompFireModes`).** Auto/burst/single gizmo. Aim modes exist and scale
warm-up and spread. (Phase 4 built the commands and the aiming time of Aimed Shot; the
effect of aim modes on spread is phase 5.)

**Projectiles (`ProjectileCE`, `BulletCE`, `ProjectileCE_Explosive`, properties and
comps).** Based on vanilla `Projectile` so vanilla shields and interceptors keep working.
Parse every CE field AMC's XML sets; fields with no Standalone meaning are inert.
Explosive, fragment and secondary-damage comps act on impact. AMC's airburst, damage
radius, decals, tracer, sparks and nuclear hooks attach to the kernel's impact point.

**Accuracy model.** One function turns `ShotSpread`, `SwayFactor`, `SightsEfficiency`,
`AimingAccuracy`, recoil within a burst, aim mode, lighting, FCS multipliers and AMC's
accuracy override into an angular deviation, and the shot flies along the deviated line.
Requirements: with zero sway and recoil the cone equals `ShotSpread` in degrees; the
result is monotonic in every input; it is unit-tested without the game (as
`OpenTopGeometry.Tests` is). The exact formula is the builder's.

**Cross-map shelling.** Owner's requirement: it plays like CE's on the surface and ships
complete in one phase. The behaviour below was taken from observing CE; the code is AMC's
own. Numbers come from the shared XML (`shellingProps`) and from stand-in defs that
reproduce CE's values.

*Ordering a strike*
- An indirect-fire turret shows an "Attack world tile" command while it is active and its
  loaded shell has `shellingProps`.
- The command opens the world map with a range ring of `floor(shellingProps.range)` tiles.
  Mouse text shows distance over maximum, "beyond maximum range", or "invalid target".
- A valid target is a world object that either has a loaded map or is a settlement, site
  or peace-talks object. Empty tiles, caravans and the turret's own tile are not valid.
- Target has a loaded map with player pawns on it: the camera jumps there and the player
  picks a cell that is open to the sky. (CE's marker requirement is off, see the table.)
- Otherwise the order is tile-level. A destroyed target or a player-owned one is refused;
  a non-hostile faction asks for confirmation.
- All selected turrets that are active and in range take the order. It shows as a forced
  target, repeats until cancelled or the target is destroyed, and is cancelled like any
  forced target.

*Firing and flight*
- The turret uses its normal warm-up, burst, ammo, reload and manning rules and will not
  fire from under a roof. It aims at the map edge in the direction of the target tile.
- The shell leaves the map and becomes a travelling world object with a shell icon,
  heading toward the target. Flight time is tile distance / `tilesPerTick`.

*Arrival on a loaded map*
- The shell comes in from the map edge along the firing line and lands on the chosen cell
  with scatter from `circularError`, growing with distance relative to range. With no
  chosen cell it lands on a random open-sky cell weighted toward the map centre.
- From there it is a normal impact, so airburst, fragments and the nuclear detonation work
  unchanged.

*Arrival with no loaded map*
- Settlements, sites and peace talks have health: 100 × tech level, with the same
  modifiers CE uses. Each shell removes `shellingProps.damage` × 100 × a random factor of
  0.4 to 1.5. Health regenerates slowly. A health bar and an inspect line show it.
- At zero the object is destroyed, its quests end, and the player gets the same kind of
  letter or message CE gives. There is no loot.
- If a map is later generated for a damaged object, the remembered shells are applied to
  it as craters, fires and damage.

*Consequences*
- Each shell that lands costs goodwill with the target's faction (CE: −75).
- A shelled object with no loaded map may retaliate, by tech level, using stand-in
  response defs with CE's chances: counter-battery fire onto the player's map (vanilla
  mortar shells stand in for CE's 81mm and 105mm) and delayed raids. Letters announce both.
- Destroying a settlement or site weakens that faction's raids for a while, as in CE.
- Factions never shell first; retaliation is the only enemy use, as in CE.

**CIWS.** Final phase; simplified interception of hostile overhead shells and incoming drop
pods using the existing XML verb properties.

## Conversion constants

One tuning def (or settings block) holds the global constants. Defaults are the builder's
starting point; the owner tunes them by playtest. They are global on purpose, so turret
stats never fork between modes.

| Constant | Meaning | Starting value |
|---|---|---|
| Sharp penetration scale | vanilla armour penetration = CE sharp mm × scale | 0.05 (20 mm ≈ 100%) |
| Damage scale | multiplier on projectile and explosion damage | 1.0 |
| Spread scale | multiplier on the final angular deviation | 1.0 |

Same numbers will not give the same outcomes as in CE: vanilla armour and health are on a
different scale. That is accepted.

As built (phase 5): the def is `AMC_CombatTuning` (`Standalone/Defs/AMC_CombatTuning.xml`, without CE only), with the
three constants above and four more: blunt penetration scale 0.01 per MPa (vanilla power armour's blunt 0.45 is CE's
45 MPa), the speed unit (cells per second, CE's), AMC bullets on buildings × 0.25 (CE's factor for the Bullet damage
type) and AMC explosions on walls × 1 (CE removes vanilla's Bomb × 2 on walls).

## RimTestHarness upgrades

1. **Early log capture.** Backfill lines logged before the harness's own constructor, so
   the loader's messages are visible to `log`.
2. **Backend-neutral telemetry.** Hook vanilla `Projectile` and `Building_TurretGun`
   (and so the kernel) into the same events/samples tables the CE probe fills.
3. **`mod_info`.** Per running mod: loaded assemblies and paths, load folders, AMC's
   reported mode, Harmony patch owners.
4. **`def_dump`.** A def's class, base chain and selected fields, for cross-mode diffs.
5. **Ammo commands for the kernel.** `turret_ammo` works against the kernel's
   `CompAmmoUser` as it does against CE's.
6. **`matrix` runner.** Launches a list of mod orders, filters the 425 baseline headless
   CE errors against a CE-only control run, and exits non-zero on any unexpected error.
7. **Man-a-turret helper** for manned turrets.

## Testing

- **Static, no game:** loader and Standalone payload have no `CombatExtended` reference;
  shared `Patches/` contain no CE class names.
- **Unit, no game:** accuracy model; XML translator on sample documents.
- **Load matrix (headless, to main menu):**

  | Mod order | Expect |
  |---|---|
  | Core, Harmony, AMC | Standalone mode, 0 errors, all 56 turret defs present on kernel classes |
  | Core, Harmony, CE, AMC | CE mode, no errors beyond the CE-only control run, defs on CE classes |
  | Core, Harmony, AMC, CE | Refused: exactly 1 AMC error, 0 AMC defs, 0 AMC Harmony patches |
  | CE as `_steam` id | Same as CE mode |

- **CE regression:** record `DevTools/firing_accuracy.mjs` and
  `DevTools/open_top_scenario.mjs` on the current commit before any restructuring; rerun
  after phase 1 and compare within statistical tolerance.
- **Per-turret smoke, both modes:** for every turret def: spawn, man if needed, load ammo,
  give it a hostile target, assert burst, launch and impact events and no errors.
- **Feature scenarios, both modes:** reload by hauling, ammo-type switch, autoloader, mode
  swap, FCS gate, cook-off, airburst, guided missile, fabricator cycle, cross-map shell to
  a second map, nuclear shell, save/load round trip.
- **Def parity:** the same def names exist in both modes with the same size, cost,
  research and AMC comps.
- **Windowed spot checks** for things headless cannot show (barrel animation, enclosed
  pawn drawing).
- **Combat scenarios and the parity report (phase 5):** `DevTools/dualmode/combat_scenario.mjs` runs each combat
  mechanic in both modes at a small size in the gate and fails only for an error or a mechanic that does not work as
  described; numbers that do not depend on chance are compared with CE's recorded reference; the statistics are compared
  with CE's at full size by `DevTools/dualmode/parity_report.mjs` into `docs/parity/phase5-combat.md`, a report for the
  owner, not a pass or fail.

## Phases

Each phase ends with its tests green; CE mode must pass its regression at every phase.

1. **Restructure, CE behaviour unchanged.** Cross-platform build; loader; payload folder;
   `LoadFolders.xml`; `About.xml`; refused-order behaviour; harness upgrades 1, 3, 6.
   Shippable alone.
2. **Standalone foundation.** Source split; kernel skeleton; translator; stand-in defs;
   every def loads with 0 errors; turrets fire flat shots from a magazine. Harness
   upgrades 2, 4, 5, 7.
3. **Ammo loop.** Reload jobs, ammo switching, autoloaders, recipes, bench/trader
   injector, fabricator.
4. **Shared features on the kernel.** The "Same" row of AMC features.
5. **Combat model.** Accuracy, penetration, explosions, fragments, secondary damage,
   airburst, missiles, traverse and arc, gun shield, casings, and same-map indirect fire
   (charges, overhead shells).
6. **Cross-map shelling.** The whole feature in one phase: ordering, flight, arrival on
   loaded maps, settlement health and destruction, goodwill, retaliation, nuclear shell.
7. **Remainder and release.** CIWS, 1.6 check, packageId rename, `About.xml` flip,
   removal of the `-AmcStandalone` switch, README/About/wiki text.

## Left to the builder

- Class and file breakdown inside the kernel, and which shared files need small seams
  versus a move to `BackendCE/`.
- Whether shared features keep Harmony patches on kernel methods or call the kernel
  directly.
- The accuracy formula, within the stated requirements.
- Exact log/dialog wording; names of helper types.
- Whether a static XML-versus-kernel field pre-check is worth adding on top of the load
  test.

## Decisions log

- 2026-12-04: translate-on-load chosen over renaming XML to AMC classes.
- 2026-12-04: modular release split scrapped; single mod; `deploy_modules.py` deleted.
- 2026-12-04: stand-in defs reproduce CE's current values; owner notifies CE developers
  and credits CE.
- 2026-12-04: cross-map shelling ships complete in one phase and plays like CE's.
- 2026-12-04 (phase 2, builder's deviations the owner is told about):
  - In Standalone mode the ammo fabricator's FSX and Prometheum material entries are removed
    rather than renamed to Chemfuel: the fabricator already has a Chemfuel entry, and it reads
    the first entry for a def, so renamed copies would list Chemfuel three times and FSX's
    value would win. (AMC's recipes do take Chemfuel in place of FSX, `Standalone/Patches/Chemfuel.xml`.)
  - 31 AMC projectiles that use Combat Extended's art are pointed at AMC's own sprites in
    Standalone mode (`Standalone/Patches/ProjectileTextures.xml`), as no CE texture may be used.
  - The kernel turret's "do not fire with an empty magazine" gate is the verb's `Available()`:
    vanilla's turret asks it before taking a target and before every shot of a burst, so an
    empty turret starts no burst and a burst that empties the magazine stops.
  - Long-range kernel turrets are vanilla `Building_TurretGun`s, so vanilla's avoid grid reads
    their range; for a range beyond vanilla's radial table (about 80 cells) a Standalone-only
    transpiler makes the turret mark the whole table instead of logging an error on every
    regeneration.
- 2026-12-05 (phase 3, the ammo loop; decisions of its plan, as built):
  1. Ammo's "hidden" and "destroy on drop" flags stay at the game's defaults (`Standalone/Defs/StandIns/AmmoBases.xml`),
     and the setup pass clears them again for every ammo a gun uses, as CE's code does; the effective state equals CE's.
  2. The eight stand-in cartridges (M61 Vulcan and GAU-8 ammo) are made at the CNC machine and the machining table
     (`Standalone/Defs/StandIns/Recipes_StandInAmmo.xml`, CE's values, Chemfuel for FSX and Prometheum). With CE they
     are made at CE's own ammo bench.
  3. Traders: the nine base-game trader kinds CE gives ammo stock get the same two stock entries for AMC's ammo tags
     (`CE_MediumAmmo`, `CE_HeavyAmmo`) with CE's quantities (`Standalone/Patches/TraderStock.xml`, compared with CE's
     file by `DevTools/dualmode/trader_values_check.mjs`). Without CE only AMC's ammo carries those tags, so a combat
     supplier can list many heavy shells, the nuclear shell included; the stand-in cartridges carry `CE_MediumAmmo`
     and are stocked too. The numbers are in that one file for the owner to tune.
  4. Turrets of other factions get one full magazine the first time they spawn, as with CE. Built with one
     difference: the "first spawn" mark is set on any first spawn, so a player turret first built at home and later
     installed on another map gets no free magazine there (CE sets the mark only when it hands out the magazine).
  5. Not built in phase 3: the draggable "reload when below" marker on the magazine readout (the gunner reloads when
     empty, haulers top up, as CE's default); pawns of other factions reloading turrets (reloading is the player's
     only: with CE a non-player gunner reloads from the player's ammo); ammo stacks cooking off when damaged (needs
     phase 5's explosions); CE's calibre line on the info card. Also left out of the autoloader: a non-player
     autoloader starting filled, the god-mode "+1" command, the extension's turret filter (no AMC def sets it).
  6. Autoloaders reproduce CE's behaviour, the pause when power is lost mid-cycle included (the turret waits), but not
     CE's quirk of overwriting the ammo selection of an adjacent turret of another calibre.
  7. Gizmo icons are placeholders (copies of the base game's red X) under their final AMC file names, listed in
     `DevTools/placeholders/placeholders.txt`; no CE icon is used. Shared code that fell back to CE's
     `UI/Buttons/Reload` icon falls back to `UI/Buttons/AMC_Reload` in Standalone mode (`Backend.IsCE`; the CE payload
     is unchanged), and the build's `check-textures` keeps CE-only texture paths out.
  8. The reload job and work givers use AMC def names (`AMC_ReloadTurret`, `AMC_ReloadTurrets`,
     `AMC_ReloadAutoLoader`); nothing in AMC's XML or shared code names CE's.
- 2026-12-05 (phase 3, behaviour differences from CE kept on purpose; the owner is told): a save and load in the middle
  of a reload resumes the reload (CE's job breaks there for a turret without an interaction cell); the ammo menu lists
  each type separately where one category holds several types of the set (CE's single entry switches between them);
  a click on the reload command of a manned turret with nothing to reload opens the ammo menu (CE's click does
  nothing). The phase 3 plan's "Outcome" lists every difference.
- 2026-12-05 (phase 4, shared features on the kernel; the owner's decisions on review of its plan):
  A. The FCS's range bonus is removed in both modes (with CE it never worked) and replaced by a bonus that works the
     same in both: a shorter pause between bursts (`cooldownMultiplier` in `Common/Defs/ThingDefs_Items/Items_FCS.xml`:
     Basic 1.00, Advanced 0.90, Spacer 0.75, starting values the owner may tune). This changes CE mode.
  B. Scattered sparks, dead in both modes, are fixed in both. This changes CE mode.
  C. The targeting HUD and CE's "Targeted area" command are not part of the no-CE mode; their settings are hidden there.
  D. Open-top gunners behind a shield take full bullet damage without CE until phase 5 builds the shield.
- 2026-12-05 (phase 4, decisions of its plan, as built): apart from A and B the CE payload is byte-identical to the one
  phase 4 started from (a pinned hash, checked after every task and by the gate; A and B each proven by a decompiled diff
  limited to the named types); the burst-control policy of preserve ammo and continuous firing is written a second time
  for the kernel rather than moved into shared code (TODO 72); warm-up and the pause between bursts come from the gun's
  numbers as with CE, and Aimed Shot adds CE's measured aiming time; mode swap away from the home map no longer gives a
  free magazine without CE (CE mode keeps CE's behaviour); tracers, the gun shield, the head following targets during a
  burst and CIWS are not built (phases 5 and 7). The phase 4 plan's "Outcome" lists the differences from CE that
  remain, the decisions made during the phase, and the questions put to the owner.
- 2026-12-06 (phase 4, the owner's answers to the questions of its plan's "Outcome"):
  1. Preserve ammo's reach: without CE a burst whose target went down still carries over to a standing enemy within 3
     cells of the firing line (CE's own arithmetic gives about 1 + 3/L cells between the turret and the target; TODO 57).
  2. The fire mode and the barrel's "Burst: n": fine as it is (the barrel's count decides the burst size on 15 of the 16
     guns with a fire-mode command, in both modes; TODO 64, 77).
  3. An interrupted aim: the kernel aims again from scratch (it does not carry the aim over as CE does; TODO 65).
  4. Accuracy settings without CE: hidden until phase 5 gives them an effect (TODO 45).
  5. The FCS bonus values: the Advanced and Spacer items keep shortening the pause between bursts by 10% and 25%
     (`cooldownMultiplier` 0.90 and 0.75).
  6. A forced target under continuous firing (spray discipline): the forced target wins, in both modes. While a turret
     has a forced target, continuous firing never moves the burst to another target and never clears or replaces the
     turret's target: it fires at the forced target while a shot at it is possible (standing or downed), else releases
     the trigger; a force-attack order given during a held burst ends that hold before the next shot, so the turret goes
     to the new target under its ordinary rules; clearing the forced target gives continuous firing back its usual
     behaviour. This is the third approved change to CE mode (the CE-mode spray-discipline patch only; TODO 82).
  7. The autoloader's power pause (TODO 40): the pause stays. Without CE, while an autoloader's feeding cycle waits for
     power, the turret it feeds shows a "Reset reload" command: a click abandons the cycle, so the turret stops
     reloading, keeps its rounds, can fire them and can be reloaded by hand; the autoloader keeps its rounds and feeds
     the turret again once it has power. With CE nothing changes.
  8. CE's suppression error (TODO 35): do nothing for now.
  9. The developer bridge (TODO 22): low priority, on the condition "if our testing process doesn't require it". The
     testing does use it today (the fabricator scenario, in both modes), so nothing changes now; gating it before any
     publication is still owed.

Questions open for the owner: none. The three left from phase 3 (TODO 40, 35, 22) were answered on 2026-12-06 (7 to 9
above).

- 2026-12-07 (phase 5 Task 10, accuracy on the shot; decisions as built):
  1. Without CE a kernel turret's shot leaves along the barrel turned by its own deviation (sway, AMC's mounted recoil,
     the clamp, spread, the aim mode), from the same XML numbers, gunner's Shooting level or unmanned turret's stats,
     settings sliders, per-turret overrides and FCS items as with CE (`Standalone/Verbs/ShotAccuracy.cs`). Darkness,
     weather, smoke and lead do not move it sideways (plan question 1, answered: as with CE).
  2. The spread reduction (slider, override, FCS `spreadMultiplier`) acts on the shot in both modes (plan question 2,
     answered: make it act). With CE this is the fourth approved change to the CE build: AMC's accuracy patches also
     postfix Combat Extended's two-argument `ShiftVecReportFor`, the report a shot is built from; the payload diff names
     only `HarmonyPatches_AccuracyControl`. The accuracy settings rows and the override's inspect line are shown in both
     modes (TODO 45 closed).
  3. A gunner's aiming accuracy follows Combat Extended's stat curve (measured: a Shooting-10 colonist reads 0.8, not
     the 1.2 of the research), so Aimed Shot leaves a fifth of his sway; the Standalone stand-in `AimingAccuracy` stat
     carries the same curve, so an unmanned turret's own value reads as with CE (the U-Flak 38's 0.9 reads 0.7).
  4. The up/down part: a pawn target is aimed at a height in its body's 45-85 % band, and a standing human is 1.0 cell
     tall without CE as with CE (it was 1.5), so the Flak 38's second-shot jolt lifts the round over a standing hostile
     as with CE. A building target is met unless the shot passes over its top; a low shot cannot pass under it.

- 2026-12-07 (phase 5 Task 15, indirect fire on one map; decisions as built):
  1. Without CE an indirect shell leaves at its gun's charge (the smallest whose 45-degree range reaches; the verb's
     `ShotSpeed`, TODO 76), flies its high arc's time from the muzzle to its landing point, meets nothing on the way but
     vanilla's interceptors of air projectiles, is drawn on vanilla's arc, and comes down by vanilla's roof rule (thick:
     destroyed, no explosion; thin: collapses, then the impact) and then the impact order of Task 13. Its XML speed 0 is
     never flown (TODO 18). The verb's reach (`EffectiveRange`) is the largest charge's, capped by its `range`; the
     minimum range stays its `minRange`.
  2. The landing point: the target moved along the line of fire by Combat Extended's range error (`distShift`, with the
     verb's `range` as CE's report uses it, not the charge-capped reach; drawn once per burst, as CE does) and by the
     shot's up/down deviation on the high arc; sideways by Task 10's deviation. **Light, weather, `circularError` and
     `indirectFirePenalty` move nothing** (the controller's ruling on the plan's Task 15 brief, which asked for a
     visibility shift along the line and for a night spread 1.5 x the day's): with CE, `ShiftTarget` adds the circular
     vector (visibility, circular error, indirect penalty) to the aim point and then resets its distance to the range
     estimate, so that vector only turns the aim, and AMC replaces the aim's direction with the barrel's. Measured with CE
     first (combat_scenario.mjs `indirect-night`, the 155 mm GCT at 60 cells, 60 shells a condition): night/day 0.98-1.01,
     rain/day 1.00-1.01, and with a `TurretLightPenaltyExtension` (dark multiplier 1) given to the gun, night/day
     0.98-1.00, in three runs. (CE's own report zeroes light and weather beyond 75 cells or without line of sight; with
     nothing to switch off, the kernel has no such rule.)
  3. A turret under a roof does not fire overhead shells and its inspect line says so (vanilla's rule, kept). The range
     rings are vanilla's (drawn below 90 cells, from `EffectiveRange` and `minRange`).

- 2026-12-07 (phase 5 Task 17, the open-top gun shield; decisions as built):
  1. Without CE the shield acts where a shot strikes a gunner seated in an open-top AMC turret with a shield: a vanilla
     bullet in a prefix on vanilla's `Bullet.Impact` (before the hit is reported, logged or dealt, so a stopped bullet is
     in every way a hit on the turret), a kernel projectile (flat shot or fragment) where its flight ends on a thing. The
     prefix on the pawn's damage (`Prefix_Pawn_PreApplyDamage`) is unchanged: with a shield it lets bullet damage through
     unreduced in both modes, because the shield has already decided.
  2. The chance a shot from inside the arc is stopped is the share of the gunner's box at or below the shield's height
     (Flak 38: (0.85 - 0.1) / 1.0 = 0.75; a closed top: all of it), not the shield's height over his height (0.85):
     his box starts at `barrelHeight` - his height, and with CE a shot is stopped where it meets him below the shield.
  3. The round's penetration is read in mm through the tuning (`Penetration.VanillaToSharpMm`) and set against the
     plate's `shieldArmor` (CE mm); what goes through is the same hit with the plate's mm taken off
     (`Penetration.SharpToVanilla`), on the body band of the height the roll picked.
  4. `OpenTopShield.IsExplosive` without CE counts an explosion radius on any projectile properties (TODO 20); the CE
     build is unchanged (pinned), so with CE it still tests AMC's own subclass and falls back to the explosive comp.
  5. (Fix round 1, the controller's ruling.) Inside the shield's arc only the shield decides a shot whose intended
     target is the seated gunner: his own turret takes no part in the cover roll on the way (the kernel's flight world
     skips it; for vanilla bullets a postfix on `Projectile.CanHit` answers false for it), so from the front the
     shield's roll on arrival is the one decision. Outside the arc nothing changes (TODO 132). A pierced vanilla
     bullet's hit on the gunner gets its own battle log entry, the bullet's stagger and its extra damages (each less the
     plate's mm); the body band of a pierced hit is taken on the seated box the height was rolled on.
  6. (Fix round 2.) A pawn's vanilla shot meets the turret as cover in the verb's shot report, not in flight (an aimed
     on-target shot never meets world things on the way, and the gunner's cell is a corner of the turret's own
     footprint): the `Projectile.CanHit` postfix of fix round 1 is gone (it acted only on the harness's All-flags launch
     and made rounds the verb sends at the turret as cover, and wild misses, pass through it); instead a postfix on
     vanilla's `CoverUtility.TryFindAdjustedCoverInCell` drops the seated gunner's own turret from the shot report's
     cover inside the shield's arc (the same condition as the kernel's flight, `GunShieldGlue.OwnTurretToSkip`). The
     hover tooltip shows the same. Outside the arc vanilla's cover applies as for anyone.
- 2026-12-07 (phase 5, the owner's direction on testing): "'Fail' is an error or non functioning function." An
  automated test fails only for an error or a mechanic that does not work as described; tests are small and quick
  (about 10 to 30 shots, shells or trials); a statistic of a random sample is not pass or fail but a parity number,
  compared with CE's once per mechanic at full size in `docs/parity/phase5-combat.md`; differences are reported in plain
  words and not tuned toward CE's number. Numbers that do not depend on chance stay compared with CE's in the gate. The
  phase 5 plan's decision 6 ("bands, not equality, against CE") is superseded by it.
- 2026-12-08 (phase 5 Task 19, ammo stacks that burn; a correction of the plan, the controller's ruling):
  1. The plan's Task 19 asked that without CE a stack with a `cookOffProjectile` fire its rounds off at a rate of
     `cookOffSpeed`, each as a kernel shot in a random heading with a short travel. That is not what a CE player sees:
     with CE's default settings ("realistic cook-off" on) a cook-off round is a flash (`cookOffFlashScale`) and the
     `cookOffSound`, and no projectile is launched; `cookOffSpeed` is only the speed CE gives such a projectile when that
     setting is off, and then the autocannon rounds come down hundreds of cells away (the 30x173 mm at 245 x 0.2 up to
     about 1200 cells by the kernel's ballistic rule), which nobody asked for without CE. So the kernel follows CE's
     default: a hit of external violence (fire, a blast, a bullet) that leaves the stack standing queues stackLimit x
     damage / hit points x r rounds (r 0-1, 1-2 for small-volume ammo); each tick one queued round goes off with chance
     queued / stack limit, as a flash and the sound (cook-off ammo) or a one-round detonation (detonate ammo), and costs
     the stack one item; a stack need not cook off whole. `cookOffSpeed` is not read. If the owner later wants rounds to
     fly, it becomes a switch then.
  2. As the plan says: a hit that destroys the stack detonates all of it (its `detonateProjectile`'s explosion and
     explosive filler scaled by count^(1/3), clamped 0.1-10, in radius, damage and penetration; its fragments unscaled),
     each detonation with CE's chance (0.75 below full health, 0 at full health); the ammo with a vanilla `CompExplosive`
     (the 406 mm nuclear item) keeps it. A destroyed autoloader's dropped stack takes 0-100 Bullet damage as it falls
     out, as with CE (phase 3 research). The queue is saved.
- 2026-12-08 (phase 5 fix wave, after the whole-branch review; the controller's rulings):
  1. A direct shot at a ground cell comes down where its line from the muzzle meets the ground (distance × muzzle height
     ÷ (muzzle height − its height at the cell)) whenever that line falls, at most at the fly-on distance (1.5 × the
     distance + 10 cells); what stands on the cell (a pawn, else cover) is met by the arrival rule an aimed thing gets,
     where the line passes through it from the ground to its top. Task 9's rule (at or below the ground comes down,
     every other shot flies on) met Task 10's up/down deviation and sent about half of a direct gun's shots at a cell
     40 cells away some 30 cells beyond it (seen in a game: 9 of 20 OTO 76 mm shells, 27.5 cells beyond).
  2. Every kernel impact ends its projectile even when something in the impact throws; a round of a burning stack is
     spent before it goes off. A fragment that strikes no pawn or turret writes nothing to the battle log (as with CE).
     Hostility for an airburst's fuse and the guided round's retarget is judged against the launcher's faction at launch.
  3. A stack at full health destroyed by one hit does not go up (CE's rule, 0.75 − (hit points ÷ maximum)² in whole
     numbers, kept so the modes agree): the owner's question O15 in the phase 5 plan's "Outcome".
- 2026-12-08 (on `vanilla-wip`; owner's branch policy & answers to phase 5 open questions O1–O16):
  1. **Branch policy:** active dual-mode work continues on `vanilla-wip`; `testing` is reserved for the stable working build.
  2. **Approved CE-mode fixes (new pinned hash `73f0b771...`):**
     - **O1 (TODO 99):** `Shared/TurretTrackingUtility.cs` tracks `Current.Game` and `WeakReference<Building_TurretGunCE>` identity so stale traverse state is never inherited across game loads or reused thing IDs in either mode.
     - **O2a (TODO 106):** `BackendCE/HarmonyPatches_SprayDiscipline.cs` runs `SyncTurretTargetWithVerb` only when Continuous Firing is active and no forced target is held.
     - **O2b (TODO 122):** `Shared/CompTurretPrioritizeClosest.cs` drops unforced ground-cell targets (`!target.HasThing && turret.ForcedTarget != target`) in both modes so clearing an order stops shelling.
     - **O3 (TODO 43):** `Shared/CompProperties_TurretAmmoCookOff.cs` tests `Bomb` / explosive damage before `Blunt`, fixing CE mode's 400× lower Bomb cook-off chance.
  3. **Standalone-only fixes:** **O9 (TODO 132)** symmetric open-top hull cover from outside-arc directions (`GunShield.HullHeight`, skipping asymmetric corner-cell cover); **O12 (TODO 124)** indirect turrets refuse forced orders under thick roofs (`AMC_Standalone_CannotTargetThickRoof`); **O13 (TODO 134)** colonists cannot haul or reload ammo stacks while `IsCookingOff` (`AmmoCookingHaulPatch`, `ReloadUtility.FindAmmo`; Standalone Harmony pins `67` / `60`).
  4. **Kept/deferred & documented in `docs/KNOWN_ISSUES.md`:** O4–O8, O10 (measured cause: CE globally patches `Fire.DoFireDamage` and fire growth), O11, remaining O13 items, O14, O15, O16.
- 2026-12-08 (phase 6, cross-map shelling on `feature/dual-mode-phase6`; owner approved all 8 plan defaults):
  1. Counter-battery retaliation without CE uses vanilla Core mortar shells (`Bullet_Shell_HighExplosive`, `Bullet_Shell_Incendiary`, `Bullet_Shell_AntigrainWarhead`) via stand-in `AMC_ShellingResponseDef` presets.
  2. Two new placeholder icons (`AMC_AttackWorldTile.png`, `AMC_TravelingShell.png`) added as red-X copies in `DevTools/placeholders/placeholders.txt`.
  3. Non-hostile confirmation dialog, loaded-map guided steering, exact nuclear unloaded HP formula (`damage = 25.0`), and `PostMapGenerate` remembered-damage replay implemented.
  4. Cross-platform `DevTools/dualmode/run_phase6.mjs` gate + same-drive `ranges.mjs` staging verified green (`PHASE 6 GREEN`: 8/8 shelling cases in both CE and Standalone, Standalone matrix `69` / `62` Harmony pins, Phase 4/5 regressions green, `ce_payload.sha256` `73f0b771...` untouched). Parity recorded in `docs/parity/phase6-shelling.md` and plan `Outcome`.
- 2026-12-08 (phase 7, CIWS & pre-test/release readiness on `feature/dual-mode-phase7`, skipping `About/About.xml` and Workshop text per owner):
  1. Implemented simplified Standalone CIWS interception (`CIWSRules.cs`, `Building_CIWS_CE.cs`, `CompVerbDisabler.cs`, `CompCIWSImpactHandler.cs`, `VerbCIWS.cs`) for hostile overhead projectiles and incoming hostile drop pods/skyfallers with persisted toggle gizmos and automatic ground-target fallback (closing TODO 56).
  2. Removed `-AmcStandalone` from `AMC.Loader` so missing CE loads Standalone mode automatically (preserving `CeLoadedAfter` refusal), resolved TODO 13 (`TurretEditor/mcp-config-sample.json`), kept TODO 36 (`AmmoDebugActions.cs`, Dev Mode only), and gated `Shared/DevAgentBridge.cs` behind `-AmcDevBridge` (TODO 22; new pinned CE payload SHA-256 `324946ef...`).
  3. Cross-platform `DevTools/dualmode/run_phase7.mjs` verified **`PHASE 7 GREEN`** across RW 1.7 + CE and RW 1.7 Vanilla (Standalone).
