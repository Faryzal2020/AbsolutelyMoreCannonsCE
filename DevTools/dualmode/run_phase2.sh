#!/usr/bin/env bash
# Usage: run_phase2.sh
# Phase 2 gate. Steps:
#   1. build (loader, both payloads, build checks) and a clean `git status` for Assemblies/ and Payload/
#   2. unit tests (loader, translator, open-top geometry) and the shared-code seam check
#   3. phase 1 load matrix, phase 2 load matrix, CE/Standalone def parity
#   4. CE regression against the recorded baseline; broken-payload and stale-assembly checks
#   5. every AMC turret fires in Standalone mode (turret_smoke.mjs; must be 56/56)
#   6. every AMC turret fires in CE mode (reported; a failing turret must be listed in ce_smoke_known_failures.json,
#      i.e. shown to fail the same way on the commit before phase 2)
#   7. CE scenario regression; failures of only `open_top front` / `open_top rear` are known flaky (docs/TODO.md 1, 2)
# Stops at the first failure; prints PHASE 2 GREEN only if every step passed. Takes about half an hour (steps 5-6 run a
# fresh quicktest game per turret). Leaves no RimWorld running.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AMC="$(cd "$HERE/../.." && pwd)"
RTH="$(cd "$AMC/../RimTestHarness" && pwd)"
TMP="$(mktemp -d)"
PORT=18620
SAVE="$TMP/smoke_savedata"
MODS_SA="ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness"
MODS_CE="ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness"
GAME_UP=0

game_running() { pgrep -f "RimWorld.app/Contents/MacOS/RimWorld" >/dev/null; }

# Quits the game this script launched (asks it to quit, then kills it if it is still there after a minute).
quit_game() {
  if [ "$GAME_UP" = 1 ]; then
    (cd "$RTH/runner" && node runner.js quit --savedata="$SAVE" >/dev/null 2>&1) || true
    for _ in $(seq 30); do game_running || break; sleep 2; done
    if game_running; then (cd "$RTH/runner" && node runner.js stop --savedata="$SAVE" >/dev/null 2>&1) || true; fi
    for _ in $(seq 30); do game_running || break; sleep 2; done
    GAME_UP=0
  fi
}
on_exit() { quit_game; rm -rf "$TMP"; }
trap on_exit EXIT

step() { echo; echo "=== $* ==="; }
fail() { echo "FAIL: $*" >&2; exit 1; }

wait_no_game() {
  if game_running; then
    echo "a RimWorld instance is already running; waiting for it to exit" >&2
    while game_running; do sleep 5; done
  fi
}

# launch_game <mods> [extra]: a headless game on $PORT at Playing; quit by quit_game (or the EXIT trap).
launch_game() {
  wait_no_game
  rm -rf "$SAVE"
  GAME_UP=1
  if [ -n "${2:-}" ]; then
    (cd "$RTH/runner" && node runner.js launch --mods="$1" --port="$PORT" --savedata="$SAVE" --extra="$2" >/dev/null)
  else
    (cd "$RTH/runner" && node runner.js launch --mods="$1" --port="$PORT" --savedata="$SAVE" >/dev/null)
  fi
}

step "1. build"
bash "$AMC/Source/build.sh"
# Builds are reproducible: a committed DLL that differs from a fresh build of its sources is stale; a new file is uncommitted.
dirty="$(git -C "$AMC" status --porcelain -- Assemblies Payload)"
[ -z "$dirty" ] || { echo "$dirty" >&2; fail "Assemblies/ or Payload/ differ from the commit after a fresh build: commit the rebuilt DLLs"; }
echo "step 1: build OK, Assemblies/ and Payload/ clean"

step "2. unit tests and seam check"
(cd "$AMC/Source/AMC.Loader.Tests" && dotnet run)
(cd "$AMC/Source/AMC.Translator.Tests" && dotnet run)
(cd "$AMC/Source/OpenTopGeometry.Tests" && dotnet run)
bash "$HERE/check_shared_seam.sh"
echo "step 2: unit tests and seam check OK"

step "3. load matrices and def parity"
wait_no_game
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase1.matrix.json" --out="$TMP/phase1.report.json")
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase2.matrix.json" --out="$TMP/phase2.report.json")
node "$HERE/def_parity.mjs" "$TMP/phase2.report.json" --ce=ce-right-order --standalone=standalone-load --ignore="$HERE/parity.ignore.json"
echo "step 3: phase 1 matrix, phase 2 matrix, def parity OK"

step "4. CE regression, broken payload, stale assembly"
(cd "$RTH/runner" && node runner.js matrix "$HERE/ce_regression.matrix.json" --out="$TMP/ce_regression.after.json")
node "$HERE/compare_reports.mjs" "$HERE/baseline/ce_regression.report.json" "$TMP/ce_regression.after.json" --case=ce-right-order --ignore=mode,info,modClass
node "$HERE/broken_payload_check.mjs"
node "$HERE/stale_assembly_check.mjs"
echo "step 4: CE regression, broken payload, stale assembly OK"

step "5. turret smoke, Standalone mode (56/56)"
launch_game "$MODS_SA" "-AmcStandalone"
sa_ec=0
node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$TMP/smoke.standalone.jsonl" --expect=56 >"$TMP/smoke.standalone.summary" || sa_ec=$?
quit_game
cat "$TMP/smoke.standalone.summary"
[ "$sa_ec" = 0 ] || fail "Standalone turret smoke: exit $sa_ec (see the summary above)"
node -e '
  const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").pop());
  if (s.backend !== "Standalone" || s.total !== 56 || s.passed !== 56) { console.error("expected Standalone 56/56"); process.exit(1); }
' "$TMP/smoke.standalone.summary" || fail "Standalone turret smoke is not 56/56"
echo "step 5: Standalone turret smoke 56/56"

step "6. turret smoke, CE mode (failures must be known)"
launch_game "$MODS_CE"
ce_ec=0
node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$TMP/smoke.ce.jsonl" --expect=56 >"$TMP/smoke.ce.summary" || ce_ec=$?
quit_game
cat "$TMP/smoke.ce.summary"
[ "$ce_ec" = 0 ] || [ "$ce_ec" = 1 ] || fail "CE turret smoke could not run (exit $ce_ec)"
node -e '
  const fs = require("fs");
  const s = JSON.parse(fs.readFileSync(process.argv[1], "utf8").trim().split("\n").pop());
  const known = new Map(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((k) => [k.turret, k]));
  if (s.backend !== "CE" || s.total !== 56) { console.error(`expected 56 turrets in CE mode, got ${s.backend} ${s.total}`); process.exit(1); }
  if (s.missing.length) { console.error(`no result for: ${s.missing.join(", ")}`); process.exit(1); }
  let unknown = 0;
  for (const f of s.failed) {
    const k = known.get(f.turret);
    if (k) console.log(`known CE-mode failure: ${f.turret}: ${f.reason} (known: ${k.reason})`);
    else { console.error(`NEW CE-mode failure: ${f.turret}: ${f.reason}`); unknown++; }
  }
  console.log(`CE turret smoke: ${s.passed}/${s.total} passed, ${s.failed.length - unknown} known failure(s), ${unknown} new`);
  process.exit(unknown ? 1 : 0);
' "$TMP/smoke.ce.summary" "$HERE/ce_smoke_known_failures.json" || fail "CE turret smoke has failures not in ce_smoke_known_failures.json"
echo "step 6: CE turret smoke OK"

step "7. CE scenario regression"
wait_no_game
bash "$HERE/run_scenarios.sh" "$TMP/scenarios.jsonl"
cmp_ec=0
node "$HERE/compare_scenarios.mjs" "$HERE/baseline/scenarios.jsonl" "$TMP/scenarios.jsonl" >"$TMP/scenarios.compare.txt" || cmp_ec=$?
cat "$TMP/scenarios.compare.txt"
checks_line="$(grep '^checks: ' "$TMP/scenarios.compare.txt" | tail -n 1 || true)"
[ -n "$checks_line" ] || fail "compare_scenarios printed no checks line (exit $cmp_ec)"
# Enough real checks: at least one check passed, and at most one is inconclusive (a setup error after 3 attempts or a
# single valid firing run); more inconclusive results mean the comparison did not really run.
n_ok="$(echo "$checks_line" | sed -nE 's/^checks: ([0-9]+) ok.*/\1/p')"
n_inc="$(echo "$checks_line" | sed -nE 's/.* ([0-9]+) inconclusive.*/\1/p')"
[ -n "$n_ok" ] && [ -n "$n_inc" ] || fail "cannot read the checks line: $checks_line"
[ "$n_ok" -ge 1 ] || fail "scenario regression: no check passed ($checks_line)"
[ "$n_inc" -le 1 ] || fail "scenario regression: $n_inc inconclusive checks ($checks_line)"
if [ "$cmp_ec" != 0 ]; then
  [ "$cmp_ec" = 1 ] || fail "compare_scenarios exit $cmp_ec"
  # Known flaky checks (docs/TODO.md 1 and 2): open_top front and rear failing with a result that differs from the
  # baseline ("pass ... -> ..., exit ... -> ..."). Any other failed check fails the gate, including a missing case.
  flaky_re='^FAIL open_top (front|rear): pass (true|false) -> (true|false), exit [0-9]+ -> [0-9]+$'
  other="$(grep '^FAIL ' "$TMP/scenarios.compare.txt" | grep -Ev "$flaky_re" || true)"
  [ -z "$other" ] || fail "scenario regression: $other"
  grep -q '^FAIL ' "$TMP/scenarios.compare.txt" || fail "compare_scenarios exit 1 without a FAIL line"
  echo "known flaky (not failing the gate): $(grep '^FAIL ' "$TMP/scenarios.compare.txt" | cut -d: -f1 | sed 's/^FAIL //' | paste -sd, -)"
fi
echo "step 7: $(grep '^checks: ' "$TMP/scenarios.compare.txt" | tail -n 1)"

echo
echo "PHASE 2 GREEN"
