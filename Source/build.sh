#!/usr/bin/env bash
# Builds AMC.Loader, then the payload (both Release), then checks the loader stays CE-free.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SRC/.." && pwd)"

echo "Building AMC.Loader..."
dotnet build "$SRC/AMC.Loader/AMC.Loader.csproj" -c Release "$@"

echo "Building Absolutely More Cannons - CE Version..."
dotnet build "$SRC/Absolutely More Cannons - CE Version/Absolutely More Cannons - CE Version.csproj" -c Release "$@"

echo "Checking AMC.Loader.dll references..."
dotnet run --project "$SRC/Tools/AmcBuildTools" -- check-refs "$ROOT/Assemblies/AMC.Loader.dll" --forbid CombatExtended --forbid AbsolutelyMoreCannons

echo "Build successful."
