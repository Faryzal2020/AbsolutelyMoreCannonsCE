#!/usr/bin/env bash
# Builds AMC.Loader, then the CE payload and the Standalone payload (all Release), then checks that the loader references
# neither CE, the payload nor Harmony, that the Standalone payload references neither CE nor Unity's CoreModule, and that
# every field AMC's XML sets on a Combat Extended class has a field in the Standalone kernel.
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

echo "Checking the Standalone kernel against AMC's XML..."
# The game's reference assembly comes from the Krafs.Rimworld.Ref package the payload build just restored.
NUGET_ROOT="$(dotnet msbuild "$PAYLOAD_PROJ" -p:Backend=Standalone -getProperty:NuGetPackageRoot)"
KRAFS_VERSION="$(dotnet msbuild "$PAYLOAD_PROJ" -p:Backend=Standalone -getProperty:KrafsRefVersion)"
GAME_REF="${NUGET_ROOT%/}/krafs.rimworld.ref/$KRAFS_VERSION/ref/net10.0/Assembly-CSharp.dll"
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-xml-fields "$ROOT/Common/Defs" "$ROOT/Payload/Standalone/AbsolutelyMoreCannons.dll" "$GAME_REF"

echo "Build successful."
