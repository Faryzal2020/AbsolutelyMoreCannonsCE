# Absolutely More Cannons 2
Mod for RimWorld 1.7 (compatible with 1.6), requires Combat Extended.

Adds various types of high caliber turrets (mostly manned) intended to be used with other mods that adds armored targets and enemies.
Adds various new caliber and ammo types for CE.

## Highlights:
### Custom Effects
AMC turrets now features recoiling barrel effect when firing, shockwave smokes for large caliber turrets, and muzzle flashes for all turrets.
### Indirect Firing mode
Howitzers and some Naval Guns now capable of firing over obstacles like mortars, without rebuilding the entire turret, you can switch between direct and indirect mode via gizmo button like raising its barrel.
### Nuclear Artillery
2A3 Kondensator capable of firing a 1.5 kiloton nuclear artillery shell to other colony within range. Can be fired at your own map at your own risk.
### Automated Ammo Fabricator
Automated Machine powered with ancient AI, forced to serve your needs of mass producing all CE ammunitions. Can be upgraded, obtain modules from various sources to make it better at some things while worse at others, and has internal storage for crafting materials.
 

## Building
Requires the .NET SDK. From the mod root, build the loader and then the two payloads:

```
dotnet build "Source/AMC.Loader/AMC.Loader.csproj" -c Release
dotnet build "Source/AbsolutelyMoreCannons/AbsolutelyMoreCannons.csproj" -c Release -p:Backend=CE
dotnet build "Source/AbsolutelyMoreCannons/AbsolutelyMoreCannons.csproj" -c Release -p:Backend=Standalone
```

The payload project builds one of two backends. `Backend=CE` (the default) compiles `Source/AbsolutelyMoreCannons/Shared/` and `BackendCE/` against Combat Extended into `Payload/CE/`; `Backend=Standalone` compiles `Shared/` and `Standalone/` (AMC's own "kernel" classes that stand in for the Combat Extended ones AMC uses) without Combat Extended into `Payload/Standalone/`. Only `Shared/Backend.cs` may differ between the two builds by `#if`.

`Source/build.sh` (macOS/Linux) and `Source/AbsolutelyMoreCannons/Build.bat` (Windows) build all three and then run the build checks of `Source/Tools/AmcBuildTools`:

- `check-refs`: the loader has no reference to Combat Extended, the payload or Harmony; the Standalone payload has none to Combat Extended or Unity's `UnityEngine.CoreModule`.
- `check-xml-fields`: every Combat Extended or AMC class that AMC's XML (`Common/Defs` and `Standalone/Defs`) names, and every field the XML sets on one, exists in the Standalone payload (Combat Extended class names translated to the kernel's, as Standalone mode reads them).
- `check-types`: every type of the Standalone payload loads, and none is in a `CombatExtended` namespace.
- `check-patches`: every Harmony attribute patch of the Standalone payload finds its target method.

If RimWorld or Combat Extended are not in their default locations, pass `-p:RimWorldPath=<path>` and/or `-p:CombatExtendedDll=<path to CombatExtended.dll>` to the build commands (the scripts forward extra arguments on macOS/Linux). The built DLLs are committed, and builds are reproducible: a rebuild must leave `git status` clean.

Tests (run each with `dotnet run` from its folder): `Source/AMC.Loader.Tests` (the loader's mode decision), `Source/AMC.Translator.Tests` (the Standalone XML translator), `Source/OpenTopGeometry.Tests` (open-top shield geometry). The in-game checks use [RimTestHarness](../RimTestHarness) next to this mod; `DevTools/dualmode/run_phase1.sh` and `DevTools/dualmode/run_phase2.sh` run every check of a phase and print `PHASE 1 GREEN` / `PHASE 2 GREEN`. `run_phase2.sh` builds, runs the tests above, the load matrices, the CE regression against its recorded baseline, compares Standalone stand-in defs with Combat Extended's own (`DevTools/dualmode/def_parity.mjs`), fires every AMC turret in both modes (`DevTools/dualmode/turret_smoke.mjs`), checks an empty magazine and a save and load in Standalone mode (`DevTools/dualmode/standalone_fire.mjs`) and runs the CE scenario regression; it takes about half an hour and launches the game many times.

## Load modes
`Assemblies/AMC.Loader.dll` is what the game loads; it then loads the real mod assembly from `Payload/CE/` or `Payload/Standalone/`. If Combat Extended loads before AMC, AMC runs in CE mode, as it always has. If Combat Extended loads after AMC, the mod refuses to load and shows a message explaining why. It also refuses if an old `Assemblies/AbsolutelyMoreCannons.dll` from a previous version is still there, and names the file to delete. When the mod refuses to load, the game still reads its textures and sounds (the game scans them before any mod code runs); no defs, patches or code of AMC are loaded.

Without Combat Extended the mod refuses too ("this build requires Combat Extended"), unless the game is started with the developer switch `-AmcStandalone`. With the switch, AMC runs in Standalone mode: it loads `Payload/Standalone/` and the `Standalone/` folder (stand-in defs for the Combat Extended ammunition and parents AMC uses, and Standalone-only patches), and translates the Combat Extended class names in its own XML to its kernel classes as the game reads them. Standalone mode is a development state, not a playable one yet:

- Every def loads with no errors, and every AMC turret fires: one projectile per shot, straight at the target, from a magazine (tested for all 56 turrets). An empty magazine stops a turret from firing, and its inspect text says so: the check is the same kernel code for every turret, and it was tested on three turrets (the 20mm Flak 38, its unmanned version and the 152mm Msta howitzer).
- Magazines are filled only with developer tools (RimTestHarness's `turret_ammo`); colonists do not reload yet.
- Not there yet, to come in later phases: reloading and ammo switching, crafting and trading of ammo, accuracy and spread, penetration, explosions' fragments and secondary damage, airburst fuses, indirect fire (indirect turrets fire flat, and their shells land at once), cross-map shelling, CIWS, and the AMC features that ride on Combat Extended's turret and verb code (target tracking, prioritize closest, spray discipline, preserve ammo, recoil, light penalty).

`About.xml` still lists Combat Extended as a dependency; it changes when Standalone mode is finished.

**Wiki Page**
https://faryzal2020.github.io/AbsolutelyMoreCannonsCE/
