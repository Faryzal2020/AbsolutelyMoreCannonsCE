#!/usr/bin/env bash
# Usage: run_phase1.sh
# Phase 1 gate: build, loader unit tests, load matrix, CE regression, broken payload, stale assembly, scenario regression.
# Stops at the first failure; prints PHASE 1 GREEN only if everything passed.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AMC="$(cd "$HERE/../.." && pwd)"
RTH="$(cd "$AMC/../RimTestHarness" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

step() { echo; echo "=== $* ==="; }

step "build"
bash "$AMC/Source/build.sh"
# Builds are reproducible: a committed DLL that differs from a fresh build of its sources is stale.
git -C "$AMC" diff --exit-code --stat -- Assemblies Payload || { echo "the committed DLLs differ from a fresh build: commit the rebuilt DLLs" >&2; exit 1; }

step "loader unit tests"
(cd "$AMC/Source/AMC.Loader.Tests" && dotnet run)

step "phase 1 load matrix"
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase1.matrix.json" --out="$TMP/phase1.report.json")

step "CE regression"
(cd "$RTH/runner" && node runner.js matrix "$HERE/ce_regression.matrix.json" --out="$TMP/ce_regression.after.json")
node "$HERE/compare_reports.mjs" "$HERE/baseline/ce_regression.report.json" "$TMP/ce_regression.after.json" --case=ce-right-order --ignore=mode,info,modClass

step "broken payload (corrupt file, type load failure)"
node "$HERE/broken_payload_check.mjs"

step "stale assembly in Assemblies/"
node "$HERE/stale_assembly_check.mjs"

step "scenario regression"
bash "$HERE/run_scenarios.sh" "$TMP/scenarios.jsonl"
node "$HERE/compare_scenarios.mjs" "$HERE/baseline/scenarios.jsonl" "$TMP/scenarios.jsonl" | tee "$TMP/scenarios.compare.txt"

echo
grep '^checks: ' "$TMP/scenarios.compare.txt" | tail -n 1
echo "PHASE 1 GREEN"
