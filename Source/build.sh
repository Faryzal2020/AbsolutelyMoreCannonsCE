#!/usr/bin/env bash
# Builds AMC.Loader, then the CE payload and the Standalone payload (all Release), then checks that the loader references
# neither CE, the payload nor Harmony, that the Standalone payload references neither CE nor Unity's CoreModule, that every
# class and field AMC's XML names (Common/Defs and Standalone/Defs) exists in the Standalone payload, that every type of the Standalone payload resolves and
# none is in a CombatExtended namespace, that every Harmony attribute patch in it finds its target method, and that every
# texture path AMC uses in Standalone mode is an AMC texture or a base-game one (check-textures; the base game's Core
# Defs are read from the RimWorld folder AMC sits in, Mods/<this mod>/../../Data/Core/Defs (or RimWorld.app/Data/Core/Defs there), or from $AMC_CORE_DEFS).
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SRC/.." && pwd)"
PAYLOAD_PROJ="$SRC/AbsolutelyMoreCannons/AbsolutelyMoreCannons.csproj"

echo "Building AMC.Loader..."
dotnet build "$SRC/AMC.Loader/AMC.Loader.csproj" -c Release "$@"

echo "Building AbsolutelyMoreCannons (CE payload)..."
dotnet build "$PAYLOAD_PROJ" -c Release -p:Backend=CE "$@"

echo "Building AbsolutelyMoreCannons (Standalone payload)..."
dotnet build "$PAYLOAD_PROJ" -c Release -p:Backend=Standalone "$@"

echo "Checking AMC.Loader.dll references..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-refs "$ROOT/Assemblies/AMC.Loader.dll" --forbid CombatExtended --forbid AbsolutelyMoreCannons --forbid 0Harmony

echo "Checking the Standalone payload references..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-refs "$ROOT/Payload/Standalone/AbsolutelyMoreCannons.dll" --forbid CombatExtended --forbid UnityEngine.CoreModule

# The game's reference assemblies and Harmony come from the packages the payload build just restored.
prop() { # <name>: a property of the Standalone payload project; fails when empty
  local value
  value="$(dotnet msbuild "$PAYLOAD_PROJ" -p:Backend=Standalone -getProperty:"$1")"
  if [ -z "$value" ]; then echo "Could not read MSBuild property $1 from $PAYLOAD_PROJ" >&2; exit 1; fi
  printf '%s' "$value"
}
NUGET_ROOT="$(prop NuGetPackageRoot)"
KRAFS_VERSION="$(prop KrafsRefVersion)"
HARMONY_VERSION="$(prop HarmonyRefVersion)"
GAME_REF_DIR="${NUGET_ROOT%/}/krafs.rimworld.ref/$KRAFS_VERSION/ref/net10.0"
HARMONY_REF="${NUGET_ROOT%/}/lib.harmony/$HARMONY_VERSION/lib/net10.0/0Harmony.dll"
STANDALONE_DLL="$ROOT/Payload/Standalone/AbsolutelyMoreCannons.dll"

echo "Checking the Standalone payload against AMC's XML..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-xml-fields "$ROOT/Common/Defs" "$STANDALONE_DLL" "$GAME_REF_DIR/Assembly-CSharp.dll"

echo "Checking the Standalone payload against AMC's Standalone stand-in XML..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-xml-fields "$ROOT/Standalone/Defs" "$STANDALONE_DLL" "$GAME_REF_DIR/Assembly-CSharp.dll"

echo "Checking the Standalone payload's types..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-types "$STANDALONE_DLL" "$GAME_REF_DIR" "$HARMONY_REF"

echo "Checking the Standalone payload's Harmony attribute patches..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-patches "$STANDALONE_DLL" "$GAME_REF_DIR" "$HARMONY_REF"

echo "Checking texture paths (no texture only Combat Extended provides)..."
CORE_DEFS="${AMC_CORE_DEFS:-$ROOT/../../Data/Core/Defs}"
# On macOS the game keeps Data inside RimWorld.app since 1.7.5036.
if [ ! -d "$CORE_DEFS" ] && [ -d "$ROOT/../../RimWorld.app/Data/Core/Defs" ]; then CORE_DEFS="$ROOT/../../RimWorld.app/Data/Core/Defs"; fi
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-textures "$ROOT" "$CORE_DEFS"

echo "Build successful."
