#!/usr/bin/env bash
# Usage: run_phase3.sh [outDir]
# Phase 3 gate (supersedes run_phase2.sh, which stays runnable). Steps:
#   1. build (loader, both payloads, build checks including check-textures) and a clean `git status` for Assemblies/
#      and Payload/
#   2. unit tests (loader, translator, open-top geometry, Standalone kernel: AMC.Kernel.Tests must print ALL PASS) and
#      the shared-code seam check
#   3. phase 1 load matrix, phase 3 load matrix (phase3.matrix.json: 7 cases), def parity three times (CE right order
#      against Standalone load and against Standalone reload; CE trader against Standalone trader), trader values
#      (trader_values_check.mjs)
#   4. CE regression against the recorded baseline; broken-payload and stale-assembly checks
#   5. every AMC turret fires in Standalone mode (turret_smoke.mjs; must be 56/56), and in the same game the
#      `empty-then-load` and `save-load` cases of standalone_fire.mjs pass. A turret whose attempt launches nothing
#      gets ONE retry (standalone_fire.mjs withRetries; docs/TODO.md 30): the step fails if a retry launches nothing too
#      or if more than 2 of the 56 turrets needed a retry; each retry is printed and its snapshot of the turret is kept
#      in <outDir>/no-launch/
#   6. the phase 3 scenario cases in a Standalone game: magazine rules, reloading and ammo selection, autoloaders,
#      crafting and traders, the Ammo Fabricator (every case of each script)
#   7. every AMC turret fires in CE mode (as run_phase2.sh step 6: turrets that only stalled get one second round in a
#      fresh game; any other failing turret must be listed in ce_smoke_known_failures.json; more than 15 turrets
#      needing a retry for 0 launches fails)
#   8. the same scenario cases in a CE game, only those that pass with Combat Extended (the scripts' headers say which
#      do not and why: Standalone-only cases, and the cases where CE behaves differently from the kernel)
#   9. CE scenario regression; failures of only `open_top front` / `open_top rear` are known flaky (docs/TODO.md 1, 2)
# Stops at the first failure; prints PHASE 3 GREEN only if every step passed. Every report, case result and no-launch
# snapshot is kept in outDir (default: a new folder under $TMPDIR, printed at the start and the end). Takes about half
# an hour (steps 5-8 start a fresh quicktest game per turret and per case). Leaves no RimWorld running.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AMC="$(cd "$HERE/../.." && pwd)"
RTH="$(cd "$AMC/../RimTestHarness" && pwd)"
OUT="${1:-}"
if [ -z "$OUT" ]; then OUT="$(mktemp -d "${TMPDIR:-/tmp}/amc-phase3.XXXXXX")"; fi
mkdir -p "$OUT/cases" "$OUT/no-launch"
OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d)"
PORT=18620
SAVE="$TMP/smoke_savedata"
MODS_SA="ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness"
MODS_CE="ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness"
GAME_UP=0
STARTED="$(date +%s)"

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
on_exit() { local ec=$?; quit_game; rm -rf "$TMP"; [ "$ec" = 0 ] || echo "outputs: $OUT" >&2; }
trap on_exit EXIT

step() { echo; echo "=== $* === ($(( ($(date +%s) - STARTED) / 60 )) min)"; }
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

# run_case <mode> <script> <case> [args...]: one scenario case against the running game; its JSON line is kept in
# $OUT/cases/<mode>.<script>.<case>.json and summarised; anything but exit 0 fails the gate. Snapshots of attempts that
# launched nothing (standalone_fire's noLaunchSnapshots) are written to $OUT/no-launch/<mode>.<script>.<case>.json and
# printed, retried or not.
run_case() {
  local mode="$1" script="$2" kase="$3"
  shift 3
  local file="$OUT/cases/$mode.${script%.mjs}.$kase.json"
  local ec=0 t0
  t0="$(date +%s)"
  node "$HERE/$script" --port="$PORT" --case="$kase" "$@" >"$file" || ec=$?
  node -e '
    const fs = require("fs");
    const [file, label, ec, secs, snapFile] = process.argv.slice(1);
    let r = null;
    try { r = JSON.parse(fs.readFileSync(file, "utf8").trim().split("\n").pop()); } catch { /* printed below */ }
    if (!r) { console.log(`${label}: exit ${ec}, no result line`); process.exit(0); }
    const outcomes = r.attemptOutcomes || [];
    console.log(`${label}: ${r.pass ? "pass" : "FAIL"} (exit ${ec}, backend ${r.backend}, attempts ${r.attempts ?? "?"}, ${secs}s)`);
    const snaps = r.noLaunchSnapshots || [];
    if (snaps.length) {
      fs.writeFileSync(snapFile, JSON.stringify(snaps, null, 1) + "\n");
      console.log(`  ${snaps.length} attempt(s) launched nothing: outcomes ${JSON.stringify(outcomes)}; snapshot(s): ${snapFile}`);
    }
  ' "$file" "$mode $script $kase" "$ec" "$(( $(date +%s) - t0 ))" "$OUT/no-launch/$mode.${script%.mjs}.$kase.json"
  if [ "$ec" != 0 ]; then
    cat "$file"
    fail "$mode $script --case=$kase: exit $ec"
  fi
}

echo "AMC $(git -C "$AMC" rev-parse --short HEAD) ($(git -C "$AMC" rev-parse --abbrev-ref HEAD)), RimTestHarness $(git -C "$RTH" rev-parse --short HEAD) ($(git -C "$RTH" rev-parse --abbrev-ref HEAD)); outputs: $OUT"

step "1. build"
bash "$AMC/Source/build.sh"
# Builds are reproducible: a committed DLL that differs from a fresh build of its sources is stale; a new file is uncommitted.
dirty="$(git -C "$AMC" status --porcelain -- Assemblies Payload)"
[ -z "$dirty" ] || { echo "$dirty" >&2; fail "Assemblies/ or Payload/ differ from the commit after a fresh build: commit the rebuilt DLLs"; }
echo "step 1: build OK (check-textures included), Assemblies/ and Payload/ clean"

step "2. unit tests and seam check"
(cd "$AMC/Source/AMC.Loader.Tests" && dotnet run)
(cd "$AMC/Source/AMC.Translator.Tests" && dotnet run)
(cd "$AMC/Source/OpenTopGeometry.Tests" && dotnet run)
(cd "$AMC/Source/AMC.Kernel.Tests" && dotnet run) | tee "$OUT/kernel_tests.txt"
grep -q '^ALL PASS$' "$OUT/kernel_tests.txt" || fail "AMC.Kernel.Tests did not print ALL PASS"
bash "$HERE/check_shared_seam.sh"
echo "step 2: unit tests and seam check OK"

step "3. load matrices, def parity, trader values"
wait_no_game
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase1.matrix.json" --out="$OUT/phase1.report.json")
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase3.matrix.json" --out="$OUT/phase3.report.json")
node "$HERE/def_parity.mjs" "$OUT/phase3.report.json" --ce=ce-right-order --standalone=standalone-load --ignore="$HERE/parity.ignore.json"
node "$HERE/def_parity.mjs" "$OUT/phase3.report.json" --ce=ce-right-order --standalone=standalone-reload --ignore="$HERE/parity.ignore.json"
node "$HERE/def_parity.mjs" "$OUT/phase3.report.json" --ce=ce-trader --standalone=standalone-trader --ignore="$HERE/parity.ignore.json"
node "$HERE/trader_values_check.mjs"
echo "step 3: phase 1 matrix, phase 3 matrix, def parity (load, reload, trader), trader values OK"

step "4. CE regression, broken payload, stale assembly"
(cd "$RTH/runner" && node runner.js matrix "$HERE/ce_regression.matrix.json" --out="$OUT/ce_regression.after.json")
node "$HERE/compare_reports.mjs" "$HERE/baseline/ce_regression.report.json" "$OUT/ce_regression.after.json" --case=ce-right-order --ignore=mode,info,modClass
node "$HERE/broken_payload_check.mjs"
node "$HERE/stale_assembly_check.mjs"
echo "step 4: CE regression, broken payload, stale assembly OK"

step "5. turret smoke, Standalone mode (56/56); empty magazine; save and load"
launch_game "$MODS_SA" "-AmcStandalone"
sa_ec=0
node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$OUT/smoke.standalone.jsonl" --expect=56 >"$OUT/smoke.standalone.summary" || sa_ec=$?
# The magazine cases, in the same Standalone game (each starts its own fresh quicktest map).
run_case standalone standalone_fire.mjs empty-then-load --turret=Turret_20mmFlak38_Base
run_case standalone standalone_fire.mjs save-load --turret=Turret_152mmMsta_indirect_Base
quit_game
cat "$OUT/smoke.standalone.summary"
[ "$sa_ec" = 0 ] || [ "$sa_ec" = 1 ] || fail "Standalone turret smoke could not run (exit $sa_ec)"
# The Standalone no-launch rule (docs/TODO.md 30): one retry per turret, at most 2 turrets retried per run, every retry
# printed with its snapshot kept.
node -e '
  const fs = require("fs");
  const path = require("path");
  const [jsonl, outDir] = process.argv.slice(1);
  const MAX_RETRIED = 2;
  const lines = fs.readFileSync(jsonl, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const s = lines[lines.length - 1];
  const rows = new Map(lines.filter((x) => typeof x.turret === "string").map((x) => [x.turret, x]));
  let bad = 0;
  if (!s.summary || s.backend !== "Standalone" || s.total !== 56) { console.error(`expected 56 turrets in Standalone mode, got ${s.backend} ${s.total}`); process.exit(1); }
  if (s.missing.length) { console.error(`no result for: ${s.missing.join(", ")}`); bad++; }
  const retried = s.noLaunch || [];
  console.log(`Standalone turrets retried after an attempt that launched nothing: ${retried.length} (at most ${MAX_RETRIED})`);
  for (const t of retried) {
    const row = rows.get(t) || {};
    const file = path.join(outDir, `${t}.json`);
    fs.writeFileSync(file, JSON.stringify(row.noLaunchSnapshots || [], null, 1) + "\n");
    console.log(`  RETRY ${t}: outcomes ${JSON.stringify(row.attemptOutcomes)}, ${row.pass ? "passed on the retry" : "FAILED on the retry"}; snapshot: ${file}`);
  }
  for (const f of s.failed) { console.error(`Standalone turret failed: ${f.turret}: ${f.reason}`); bad++; }
  if (retried.length > MAX_RETRIED) { console.error(`${retried.length} Standalone turrets needed a retry (more than ${MAX_RETRIED}): ${retried.join(", ")}`); bad++; }
  if (s.passed !== 56) { console.error(`Standalone smoke ${s.passed}/56`); bad++; }
  process.exit(bad ? 1 : 0);
' "$OUT/smoke.standalone.jsonl" "$OUT/no-launch" || fail "Standalone turret smoke: not 56/56, a retry that launched nothing, or more than 2 turrets retried (see above)"
echo "step 5: Standalone turret smoke 56/56; empty-then-load and save-load pass"

step "6. phase 3 scenarios, Standalone mode"
launch_game "$MODS_SA" "-AmcStandalone"
run_case standalone standalone_fire.mjs magazine-rules
for c in hauler-reloads gunner-reloads top-up forbidden-ammo interrupted-reload save-load-mid-reload two-colonists \
         gunner-save-load hostile-gunner gizmos-present switch-ammo switch-no-stock unload; do
  run_case standalone reload_scenario.mjs "$c"
done
for c in feeds colonist-fills diagonal wrong-type wrong-calibre replace-full-same-type power-loss deconstruct \
         save-load-mid-cycle gizmos; do
  run_case standalone autoloader_scenario.mjs "$c"
done
for c in bench-bill standin-bill trader; do run_case standalone crafting_scenario.mjs "$c"; done
for c in cycle recipe-list standin-cycle hauled-input; do run_case standalone fabricator_scenario.mjs "$c"; done
quit_game
echo "step 6: Standalone scenarios pass (1 magazine, 13 reload, 10 autoloader, 3 crafting, 4 fabricator)"

step "7. turret smoke, CE mode (failures must be known)"
# Two rules for CE's known no-shot stall (docs/TODO.md 5; withRetries retries "0 launches" in CE mode up to 3 attempts):
#   - second round: turrets whose only failure after 3 attempts is "0 launches" (`stalled` in the summary) get ONE more
#     round of 3 attempts in a fresh CE game (--only=<those>); passing there is printed as "stalled, passed on second
#     round"; a turret that still fires nothing fails the step.
#   - tripwire: more than 15 of the 56 turrets needing any retry for "0 launches" in the first round fails the step, so
#     a rising stall rate still turns the gate red.
launch_game "$MODS_CE"
ce_ec=0
node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$OUT/smoke.ce.jsonl" --expect=56 >"$OUT/smoke.ce.summary" || ce_ec=$?
quit_game
cat "$OUT/smoke.ce.summary"
[ "$ce_ec" = 0 ] || [ "$ce_ec" = 1 ] || fail "CE turret smoke could not run (exit $ce_ec)"
stalled="$(node -e '
  const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").pop());
  console.log(s.failed.filter((f) => f.stalled).map((f) => f.turret).join(","));
' "$OUT/smoke.ce.summary")" || fail "cannot read the CE turret smoke summary"
: >"$OUT/smoke.ce.round2.summary"
if [ -n "$stalled" ]; then
  echo "CE turret(s) stalled (0 launches in 3 attempts), second round in a fresh game: $stalled"
  launch_game "$MODS_CE"
  ce2_ec=0
  node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$OUT/smoke.ce.round2.jsonl" --expect=56 --only="$stalled" >"$OUT/smoke.ce.round2.summary" || ce2_ec=$?
  quit_game
  cat "$OUT/smoke.ce.round2.summary"
  [ "$ce2_ec" = 0 ] || [ "$ce2_ec" = 1 ] || fail "CE turret smoke second round could not run (exit $ce2_ec)"
fi
node -e '
  const fs = require("fs");
  const lastLine = (f) => { const t = fs.readFileSync(f, "utf8").trim(); return t ? JSON.parse(t.split("\n").pop()) : null; };
  const s = lastLine(process.argv[1]);
  const known = new Map(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((k) => [k.turret, k]));
  const r2 = lastLine(process.argv[3]);
  // First new error of a turret, from its last line in the smoke files (second round first).
  const rowsOf = (f) => { try { return fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((x) => typeof x.turret === "string"); } catch { return []; } };
  const rows = new Map([...rowsOf(process.argv[4]), ...rowsOf(process.argv[5])].map((x) => [x.turret, x]));
  const TODO35 = /SuppressionUtility\.InterceptorZonesFor/;
  const TRIPWIRE = 15;
  if (s.backend !== "CE" || s.total !== 56) { console.error(`expected 56 turrets in CE mode, got ${s.backend} ${s.total}`); process.exit(1); }
  if (s.missing.length) { console.error(`no result for: ${s.missing.join(", ")}`); process.exit(1); }
  let bad = 0;
  const noLaunch = s.noLaunch || [];
  console.log(`CE turrets that needed a retry for 0 launches: ${noLaunch.length} (tripwire: more than ${TRIPWIRE})`);
  if (noLaunch.length > TRIPWIRE) { console.error(`${noLaunch.length} CE turrets needed a retry for 0 launches (more than ${TRIPWIRE}): ${noLaunch.join(", ")}`); bad++; }
  const stalled = s.failed.filter((f) => f.stalled).map((f) => f.turret);
  if (stalled.length && (!r2 || r2.backend !== "CE" || r2.total !== stalled.length || r2.missing.length)) {
    console.error(`second round missing or incomplete for: ${stalled.join(", ")}`);
    process.exit(1);
  }
  const failed2 = new Map((r2 ? r2.failed : []).map((f) => [f.turret, f]));
  let stalledPassed = 0;
  const failures = [];
  for (const f of s.failed) {
    if (!f.stalled) { failures.push(f); continue; }
    const g = failed2.get(f.turret);
    if (!g) { console.log(`${f.turret}: stalled, passed on second round`); stalledPassed++; }
    else if (g.stalled) { console.error(`${f.turret}: stalled again on the second round (no shot in 6 attempts): ${g.reason}`); bad++; }
    else failures.push(g);
  }
  let unknown = 0;
  for (const f of failures) {
    const k = known.get(f.turret);
    if (k) console.log(`known CE-mode failure: ${f.turret}: ${f.reason} (known: ${k.reason})`);
    else {
      console.error(`NEW CE-mode failure: ${f.turret}: ${f.reason}`);
      const err = ((rows.get(f.turret) || {}).newErrors || [])[0];
      if (err) console.error(`  first new error: ${err}`);
      if (TODO35.test(String((rows.get(f.turret) || {}).firstErrorTrace || ""))) console.error("  this is the intermittent CE-mode error of docs/TODO.md item 35 (still a failure)");
      unknown++;
    }
  }
  console.log(`CE turret smoke: ${s.passed + stalledPassed}/${s.total} passed (${stalledPassed} on the second round), ${failures.length - unknown} known failure(s), ${unknown} new`);
  process.exit(unknown || bad ? 1 : 0);
 ' "$OUT/smoke.ce.summary" "$HERE/ce_smoke_known_failures.json" "$OUT/smoke.ce.round2.summary" "$OUT/smoke.ce.jsonl" "$OUT/smoke.ce.round2.jsonl" || fail "CE turret smoke: a new failure, a turret that stalled twice, or the stall tripwire (see above)"
echo "step 7: CE turret smoke OK"

step "8. phase 3 scenarios, CE mode (the cases that pass with Combat Extended)"
# Not run with CE, by design (each script's header): magazine-rules, gizmos-present, unload, gizmos, standin-bill and
# standin-cycle are Standalone-only; CE breaks in save-load-mid-reload (docs/TODO.md 25); CE's non-player gunner reloads
# from the player's stack (hostile-gunner); CE's autoloader overwrites another calibre's ammo selection (wrong-calibre);
# CE's inspect text of an empty turret names no ammo (empty-then-load). save-load runs on the Marder turret here: on the
# Msta of step 5 the second ammo is an airburst shell, which with CE bursts in the air and records no impact.
launch_game "$MODS_CE"
run_case ce standalone_fire.mjs save-load --turret=Turret_U20mmSPzMarder_Base
for c in hauler-reloads gunner-reloads top-up forbidden-ammo interrupted-reload two-colonists gunner-save-load \
         switch-ammo switch-no-stock; do
  run_case ce reload_scenario.mjs "$c"
done
for c in feeds colonist-fills diagonal wrong-type replace-full-same-type power-loss deconstruct save-load-mid-cycle; do
  run_case ce autoloader_scenario.mjs "$c"
done
for c in bench-bill trader; do run_case ce crafting_scenario.mjs "$c"; done
for c in cycle recipe-list hauled-input; do run_case ce fabricator_scenario.mjs "$c"; done
quit_game
echo "step 8: CE scenarios pass (1 save-load, 9 reload, 8 autoloader, 2 crafting, 3 fabricator)"

step "9. CE scenario regression"
wait_no_game
bash "$HERE/run_scenarios.sh" "$OUT/scenarios.jsonl"
cmp_ec=0
node "$HERE/compare_scenarios.mjs" "$HERE/baseline/scenarios.jsonl" "$OUT/scenarios.jsonl" >"$OUT/scenarios.compare.txt" || cmp_ec=$?
cat "$OUT/scenarios.compare.txt"
checks_line="$(grep '^checks: ' "$OUT/scenarios.compare.txt" | tail -n 1 || true)"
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
  other="$(grep '^FAIL ' "$OUT/scenarios.compare.txt" | grep -Ev "$flaky_re" || true)"
  [ -z "$other" ] || fail "scenario regression: $other"
  grep -q '^FAIL ' "$OUT/scenarios.compare.txt" || fail "compare_scenarios exit 1 without a FAIL line"
  echo "known flaky (not failing the gate): $(grep '^FAIL ' "$OUT/scenarios.compare.txt" | cut -d: -f1 | sed 's/^FAIL //' | paste -sd, -)"
fi
echo "step 9: $(grep '^checks: ' "$OUT/scenarios.compare.txt" | tail -n 1)"

echo
echo "outputs: $OUT"
echo "duration: $(( ($(date +%s) - STARTED) / 60 )) min"
echo "PHASE 3 GREEN"
