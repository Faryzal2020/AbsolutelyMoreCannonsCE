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
- `check-textures`: every texture or icon path in AMC's XML (`Common/Defs`, `Standalone/Defs`, the values of `Standalone/Patches`) and every constant texture path the Standalone payload's code loads is an AMC texture under `Common/Textures` or a base-game texture, with exact letter case (a Combat Extended projectile texture is accepted only in a def where `Standalone/Patches/ProjectileTextures.xml` replaces it); it reads the base game's `Data/Core/Defs` from the RimWorld folder the mod sits in (or from the `AMC_CORE_DEFS` environment variable).

If RimWorld or Combat Extended are not in their default locations, pass `-p:RimWorldPath=<path>` and/or `-p:CombatExtendedDll=<path to CombatExtended.dll>` to the build commands (the scripts forward extra arguments on macOS/Linux). The built DLLs are committed, and builds are reproducible: a rebuild must leave `git status` clean.

Tests: `node DevTools/test/check.mjs` is the one command that checks a change. It builds, runs the unit tests (`Source/AMC.Loader.Tests`, `AMC.Translator.Tests`, `OpenTopGeometry.Tests`, `AMC.Kernel.Tests`; each also runs alone with `dotnet run` from its folder), loads the mod with and without Combat Extended, fires a few turrets, and runs the in-game cases of the areas you name (`--area=<area>`; `--list` shows them; `--full` runs everything). The in-game checks use [RimTestHarness](../RimTestHarness) next to this mod. `node DevTools/test/game.mjs start --mode=standalone|ce` opens a test game that stays up, for looking at a bug or running one case many times. `node DevTools/test/compare_ce.mjs` reports how the mod without Combat Extended compares with the mod with it; a difference there is information, not a failed check. Each script's header says the rest; the working rules for anyone (or any AI agent) changing the mod are in [AGENTS.md](AGENTS.md).

## Load modes
`Assemblies/AMC.Loader.dll` is what the game loads; it then loads the real mod assembly from `Payload/CE/` or `Payload/Standalone/`. If Combat Extended loads before AMC, AMC runs in CE mode, as it always has. If Combat Extended loads after AMC, the mod refuses to load and shows a message explaining why. It also refuses if an old `Assemblies/AbsolutelyMoreCannons.dll` from a previous version is still there, and names the file to delete. When the mod refuses to load, the game still reads its textures and sounds (the game scans them before any mod code runs); no defs, patches or code of AMC are loaded.

Without Combat Extended active, AMC automatically runs in Standalone mode (no developer launch switch required): it loads `Payload/Standalone/` and the `Standalone/` folder (stand-in defs for the Combat Extended ammunition and parents AMC uses, and Standalone-only patches), and translates Combat Extended class names in its own XML to AMC kernel classes as the game reads them. Automated test tooling that uses `DevAgentBridge` (`127.0.0.1:8765`, e.g. `fabricator_scenario.mjs`, which `check.mjs` runs in a game of its own) passes `-AmcDevBridge` on launch; normal players do not start the bridge server.

Standalone mode includes:
- Full loading of all defs and 56 turrets firing from magazines (manned/unmanned/autoloader reloading, ammo selection, crafting, and trading).
- Mounted accuracy, penetration, fragment explosions, ammo cook-off detonation, airburst fuses, indirect/overhead fire, guided shells, open-top gun shields, target tracking, continuous firing, preserve ammo, and cross-map shelling.
- Simplified CIWS interception (`20mmM61Vulcan` and `30mmMGAU8Avenger`) against incoming hostile overhead shells and hostile drop pods / skyfallers, with `CompVerbDisabler` toggles and ground-target fallback.
- Placeholder textures (red crosses) listed in `DevTools/placeholders/placeholders.txt` remain until final art is drawn.

`About/About.xml` is left unchanged for manual live gameplay verification and release prep.

**Wiki Page**
https://faryzal2020.github.io/AbsolutelyMoreCannonsCE/
