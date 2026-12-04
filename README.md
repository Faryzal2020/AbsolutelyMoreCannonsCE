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

The payload project builds one of two backends. `Backend=CE` (the default) compiles `Shared/` and `BackendCE/` against Combat Extended into `Payload/CE/`; `Backend=Standalone` compiles `Standalone/` without Combat Extended into `Payload/Standalone/`.

`Source/build.sh` (macOS/Linux) and `Source/AbsolutelyMoreCannons/Build.bat` (Windows) build all three and then check that the loader has no reference to Combat Extended, the payload or Harmony, and that the Standalone payload has no reference to Combat Extended or Unity's `UnityEngine.CoreModule`. If RimWorld or Combat Extended are not in their default locations, pass `-p:RimWorldPath=<path>` and/or `-p:CombatExtendedDll=<path to CombatExtended.dll>` to the build commands (the scripts forward extra arguments on macOS/Linux).

## Load modes
`Assemblies/AMC.Loader.dll` is what the game loads; it then loads the real mod assembly from `Payload/CE/`. If Combat Extended loads before AMC, AMC runs in CE mode. If Combat Extended loads after AMC, or is not installed, the mod refuses to load and shows a message explaining why. It also refuses if an old `Assemblies/AbsolutelyMoreCannons.dll` from a previous version is still there, and names the file to delete. When the mod refuses to load, the game still reads its textures and sounds (the game scans them before any mod code runs); no defs, patches or code of AMC are loaded.

**Wiki Page**
https://faryzal2020.github.io/AbsolutelyMoreCannonsCE/
