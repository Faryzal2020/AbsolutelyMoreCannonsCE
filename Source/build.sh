#!/usr/bin/env bash
# Builds AMC.Loader, then the CE payload and the Standalone payload (all Release), then checks that the loader references
# neither CE, the payload nor Harmony, and that the Standalone payload references neither CE nor Unity's CoreModule.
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

echo "Build successful."
