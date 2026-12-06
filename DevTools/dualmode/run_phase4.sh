#!/usr/bin/env bash
# Usage: run_phase4.sh [outDir]
# Phase 4 gate (supersedes run_phase3.sh, which now only says so: phase3.matrix.json is no longer maintained, its CE
# pin went stale in phase 4 Task 6). It holds phase 3's steps itself, with phase4.matrix.json, and adds phase 4's.
# Steps:
#   0. no game of this install is running (fails at once if one is); the CE payload is the pinned one
#      (baseline/ce_payload.sha256); Assemblies/ and Patches/ equal c4117db's (the commit phase 4 started from); under
#      Common/Defs only ThingDefs_Items/Items_FCS.xml differs from c4117db (phase 4 Task 6, the owner's decision); no
#      untracked file under Common/Defs or Patches/ and no git-ignored .xml file there (the game would load either;
#      `git diff` does not see them)
#   1. build (loader, both payloads, build checks including check-textures) and a clean `git status` for Assemblies/
#      and Payload/
#   2. unit tests (loader, translator, open-top geometry, Standalone kernel: AMC.Kernel.Tests must print ALL PASS) and
#      the shared-code seam check
#   3. phase 1 load matrix, phase 4 load matrix (phase4.matrix.json: 10 cases), def parity three times (CE right order
#      against Standalone load and against Standalone reload; CE trader against Standalone trader), trader values. A
#      matrix case skipped because an optional mod is not installed (skipUnlessInstalled: Muzzle Flash, SOS2) does not
#      fail the step; it is printed and counted as skipped in the table, not as passed
#   4. CE regression against the recorded baseline; broken-payload and stale-assembly checks
#   5. every AMC turret fires in Standalone mode (turret_smoke.mjs; must be 56/56), and in the same game the
#      `empty-then-load` and `save-load` cases of standalone_fire.mjs pass. A turret whose attempt launches nothing
#      gets ONE retry (docs/TODO.md 30): the step fails if a retry launches nothing too or if more than 2 of the 56
#      turrets needed a retry; each retry is printed and its snapshot kept in <outDir>/no-launch/
#   6. the phase 3 scenario cases in a Standalone game (every case of each script)
#   7. every AMC turret fires in CE mode (56/56 apart from ce_smoke_known_failures.json, empty today; checked by
#      ce_smoke_check.mjs): step 5's no-launch rule, and one printed retry for an attempt whose only failure is Combat
#      Extended's suppression error (docs/TODO.md 35), at most 2 such turrets per run
#   8. the phase 3 scenario cases that pass with Combat Extended, in a CE game
#   9. CE scenario regression; failures of only `open_top front` / `rear` / `seat` are known flaky (docs/TODO.md 1, 2,
#      4: printed as tolerated, the gate goes on); any other failed check fails
#  10. phase 4's scenario scripts, every case each declares for the mode, in Standalone mode and then in CE mode:
#      feature_scenario.mjs, targeting_scenario.mjs, modes_scenario.mjs. Each script launches and quits its own games
#      and applies its own retry rule (standalone_fire.mjs withRetries: a setup error is retried, up to 3 attempts;
#      an attempt that launched nothing gets one more; muzzle-origin one more for CE's suppression error in CE mode).
#      Every case that needed more than one attempt is printed with its attempt outcomes. A case that fails, or ends
#      on a setup error, fails the step (after the script has run all its cases). Across the whole step (all six
#      script runs) at most 2 cases may need a retry for an attempt that launched nothing, and at most 2 one for CE's
#      suppression error (the plan's "at most 2 per run"); a third of either kind fails the step
#  11. the harness tests object_commands.mjs and action_commands.mjs (each runs both modes)
# Stops at the first failed step; prints a table of cases per script and mode (pass / fail / skipped / retried, with
# each retry's kind: setup-error, no-launch or ce-suppression-error) at the end, and PHASE 4 GREEN only if every step
# passed. Every report, case result and snapshot is kept in outDir, which must be new or empty (default: a new folder
# under $TMPDIR; printed at the start and the end). Takes about 45 minutes (the green run of 2026-12-05; steps 5-10
# start a fresh quicktest game per turret and per case). Leaves no RimWorld running.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AMC="$(cd "$HERE/../.." && pwd)"
RTH="$(cd "$AMC/../RimTestHarness" && pwd)"
BASE_COMMIT=c4117db
OUT="${1:-}"
if [ -z "$OUT" ]; then OUT="$(mktemp -d "${TMPDIR:-/tmp}/amc-phase4.XXXXXX")"; fi
# A fresh output folder per run (docs/TODO.md 42): files of an earlier run could be read as this run's.
if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "FAIL: output folder $OUT is not empty: give a new or empty folder" >&2
  exit 1
fi
mkdir -p "$OUT/cases" "$OUT/no-launch" "$OUT/scenarios"
OUT="$(cd "$OUT" && pwd)"
TABLE="$OUT/table.tsv"
: >"$TABLE"
STEP10_RETRIES="$OUT/step10.retries.tsv"
: >"$STEP10_RETRIES"
TMP="$(mktemp -d)"
PORT=18620
SAVE="$TMP/smoke_savedata"
MODS_SA="ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness"
MODS_CE="ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness"
GAME_UP=0
STARTED="$(date +%s)"

# The game process only: its command line starts with the game's executable (anchored), so a shell or script whose
# command line merely mentions that path (a waiting wrapper, this script's caller) is not taken for a running game.
GAME_EXE="$(cd "$AMC/../.." && pwd)/RimWorld.app/Contents/MacOS/RimWorld"
GAME_RE="^$(printf '%s' "$GAME_EXE" | sed 's/[][\.*^$+?(){}|]/\\&/g')( |\$)"
game_running() { pgrep -f "$GAME_RE" >/dev/null; }

# Fails at once when a game of this install is running before the gate has started one.
if game_running; then
  echo "FAIL: a RimWorld game of this install is already running; quit it and run the gate again (one game at a time)" >&2
  exit 1
fi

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

# table_row <script> <mode> <pass> <fail> <skipped> <retried>; <retried> is a count, optionally followed by the kinds
# of the retries, e.g. "2 (setup-error 1, no-launch 1)".
table_row() { printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$@" >>"$TABLE"; }
print_table() {
  [ -s "$TABLE" ] || return 0
  echo
  echo "cases per script and mode (skipped: not run, an optional mod not installed; retried: passed or failed after more"
  echo "than one attempt, by the kind of each attempt that was retried)"
  { printf 'script\tmode\tpass\tfail\tskipped\tretried\n'; cat "$TABLE"; } | column -t -s "$(printf '\t')"
}
on_exit() {
  local ec=$?
  quit_game
  rm -rf "$TMP"
  if [ "$ec" != 0 ]; then print_table; echo "outputs: $OUT" >&2; fi
}
trap on_exit EXIT

step() { echo; echo "=== $* === ($(( ($(date +%s) - STARTED) / 60 )) min)"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

# Between steps only this script's own games run; one still there two minutes after its quit is a fault.
wait_no_game() {
  for _ in $(seq 24); do game_running || return 0; sleep 5; done
  fail "a RimWorld game of this install is still running (not quit by this gate, or started by someone else)"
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
# $OUT/cases/<mode>.<script>.<case>.json and summarised (and counted in $OUT/cases.<mode>.<script>.tsv for the table);
# anything but exit 0 fails the gate. Snapshots of attempts that launched nothing are written to
# $OUT/no-launch/<mode>.<script>.<case>.json and printed, retried or not.
run_case() {
  local mode="$1" script="$2" kase="$3"
  shift 3
  local file="$OUT/cases/$mode.${script%.mjs}.$kase.json"
  local ec=0 t0
  t0="$(date +%s)"
  node "$HERE/$script" --port="$PORT" --case="$kase" "$@" >"$file" || ec=$?
  node -e '
    const fs = require("fs");
    const [file, label, ec, secs, snapFile, tally] = process.argv.slice(1);
    let r = null;
    try { r = JSON.parse(fs.readFileSync(file, "utf8").trim().split("\n").pop()); } catch { /* printed below */ }
    if (!r) { console.log(`${label}: exit ${ec}, no result line`); fs.appendFileSync(tally, "0\t0\t\n"); process.exit(0); }
    const outcomes = r.attemptOutcomes || [];
    const attempts = r.attempts ?? 1;
    console.log(`${label}: ${r.pass ? "pass" : "FAIL"} (exit ${ec}, backend ${r.backend}, attempts ${r.attempts ?? "?"}, ${secs}s)`);
    if (attempts > 1) console.log(`  RETRIED ${label}: attempts ${attempts}, outcomes ${JSON.stringify(outcomes)}`);
    // The kind of each attempt that was retried (every outcome but the last): setup-error, no-launch, ...
    const kinds = outcomes.slice(0, -1).map((o) => String(o).split(":")[0]);
    fs.appendFileSync(tally, `${r.pass && ec === "0" ? 1 : 0}\t${attempts > 1 ? 1 : 0}\t${kinds.join(",")}\n`);
    const snaps = r.noLaunchSnapshots || [];
    if (snaps.length) {
      fs.writeFileSync(snapFile, JSON.stringify(snaps, null, 1) + "\n");
      console.log(`  ${snaps.length} attempt(s) launched nothing: outcomes ${JSON.stringify(outcomes)}; snapshot(s): ${snapFile}`);
    }
  ' "$file" "$mode $script $kase" "$ec" "$(( $(date +%s) - t0 ))" "$OUT/no-launch/$mode.${script%.mjs}.$kase.json" \
    "$OUT/cases.$mode.${script%.mjs}.tsv"
  if [ "$ec" != 0 ]; then
    cat "$file"
    tally_cases "$mode" "$script"
    fail "$mode $script --case=$kase: exit $ec"
  fi
}

# retried_cell <tally.tsv>: the table's retried cell from run_case's tally (column 2: retried or not; column 3: the
# retried attempts' kinds, comma-separated): "N" or "N (kind n, ...)", N the cases retried, each kind counted once per
# case.
retried_cell() {
  node -e '
    const rows = require("fs").readFileSync(process.argv[1], "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
    const n = {};
    for (const r of rows) for (const k of new Set((r[2] || "").split(",").filter(Boolean))) n[k] = (n[k] ?? 0) + 1;
    const retried = rows.filter((r) => r[1] === "1").length;
    const parts = Object.entries(n).map(([k, v]) => `${k} ${v}`);
    console.log(parts.length ? `${retried} (${parts.join(", ")})` : `${retried}`);
  ' "$1"
}

# tally_cases <mode> <script>: adds run_case's counts for that script and mode to the table (once).
tally_cases() {
  local f="$OUT/cases.$1.${2%.mjs}.tsv"
  [ -f "$f" ] || return 0
  table_row "${2%.mjs}" "$1" "$(awk -F'\t' '$1==1' "$f" | wc -l | tr -d ' ')" "$(awk -F'\t' '$1==0' "$f" | wc -l | tr -d ' ')" 0 \
    "$(retried_cell "$f")"
  rm -f "$f"
}

# smoke_row <mode> <smoke.jsonl>: the turret smoke's counts for the table.
smoke_row() {
  node -e '
    const fs = require("fs");
    const [mode, jsonl] = process.argv.slice(1);
    const lines = fs.readFileSync(jsonl, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const rows = lines.filter((x) => typeof x.turret === "string");
    const pass = rows.filter((x) => x.pass).length;
    // Turrets retried, and per kind the turrets with a retried attempt of that kind (setup-error, no-launch, ...).
    const retried = rows.filter((x) => (x.attempts ?? 1) > 1).length;
    const n = {};
    for (const x of rows) for (const k of new Set((x.attemptOutcomes || []).slice(0, -1).map((o) => String(o).split(":")[0]))) n[k] = (n[k] ?? 0) + 1;
    const parts = Object.entries(n).map(([k, v]) => `${k} ${v}`);
    console.log(["turret_smoke", mode, pass, rows.length - pass, 0, parts.length ? `${retried} (${parts.join(", ")})` : `${retried}`].join("\t"));
  ' "$1" "$2" >>"$TABLE"
}

# matrix_row <name> <report.json>: a load matrix's cases for the table (a matrix case has no retries). A case the
# harness skipped (skipUnlessInstalled: an optional mod is not installed; reported with pass true and `skipped`) is
# printed and counted as skipped, not as passed; it does not fail the gate.
matrix_row() {
  node -e '
    const fs = require("fs");
    const [name, file] = process.argv.slice(1);
    const r = JSON.parse(fs.readFileSync(file, "utf8"));
    const skipped = r.cases.filter((c) => c.skipped);
    for (const c of skipped) console.error(`${name}: ${c.name}: SKIPPED (${c.skipped})`);
    const pass = r.cases.filter((c) => c.pass && !c.skipped).length;
    console.log([name, "both", pass, r.cases.length - pass - skipped.length, skipped.length, 0].join("\t"));
  ' "$1" "$2" >>"$TABLE"
}

# run_script <mode> <script>: every case the script declares for the mode (--case=all), the script launching and
# quitting its own games; its JSON lines go to $OUT/scenarios/<script>.<mode>.jsonl and its per-case files to
# $OUT/scenarios/<script>/. Prints each case and each retried case; fails after the script if any case did not pass or
# the number of cases is not the number the script declares for the mode. Each retried attempt's kind is appended to
# $STEP10_RETRIES (one line per case and kind) for step 10's per-run caps (check_step10_retries).
run_script() {
  local mode="$1" script="$2" name="${2%.mjs}"
  local lines="$OUT/scenarios/$name.$mode.jsonl" ec=0 t0
  t0="$(date +%s)"
  wait_no_game
  node "$HERE/$script" --mode="$mode" --case=all --out="$OUT/scenarios/$name" >"$lines" || ec=$?
  local verdict=0
  node --input-type=module -e '
    import fs from "node:fs";
    import { pathToFileURL } from "node:url";
    // The script path is not the first argument: the scenario scripts run their command line when argv[1] is them.
    const [mode, scriptPath, linesFile, ec, secs, table, snapDir, name, retriesFile] = process.argv.slice(1);
    const { CASES } = await import(pathToFileURL(scriptPath).href);
    const declared = Object.keys(CASES).filter((n) => CASES[n].modes.includes(mode));
    const rows = fs.readFileSync(linesFile, "utf8").split("\n").filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l));
    let bad = 0, pass = 0, failed = 0, retried = 0;
    const kinds = {};
    const seen = new Set();
    for (const r of rows) {
      const label = `${mode} ${name} ${r.case}`;
      seen.add(r.case);
      const attempts = r.attempts ?? 1;
      if (r.pass) pass++; else { failed++; bad++; }
      if (attempts > 1) retried++;
      // The kind of each attempt that was retried (every outcome but the last), counted once per case and kind.
      for (const k of new Set((r.attemptOutcomes || []).slice(0, -1).map((o) => String(o).split(":")[0]))) {
        kinds[k] = (kinds[k] ?? 0) + 1;
        fs.appendFileSync(retriesFile, [mode, name, r.case, k].join("\t") + "\n");
      }
      console.log(`${label}: ${r.pass ? "pass" : "FAIL"}${r.setupError ? ` (setup error: ${r.setupError})` : ""} (attempts ${r.attempts ?? "?"})`);
      if (attempts > 1) console.log(`  RETRIED ${label}: attempts ${attempts}, outcomes ${JSON.stringify(r.attemptOutcomes || [])}`);
      if (!r.pass && r.checks) console.log(`  failed checks: ${JSON.stringify(Object.fromEntries(Object.entries(r.checks).filter(([, v]) => v !== true)))}`);
      if (!r.pass && r.errors?.length) console.log(`  errors: ${JSON.stringify(r.errors).slice(0, 2000)}`);
      if (r.facts?.stuck) console.log(`  facts.stuck (docs/TODO.md 67): ${JSON.stringify(r.facts.stuck).slice(0, 4000)}`);
      if ((r.noLaunchSnapshots || []).length) {
        const f = `${snapDir}/${mode}.${name}.${r.case}.json`;
        fs.writeFileSync(f, JSON.stringify(r.noLaunchSnapshots, null, 1) + "\n");
        console.log(`  ${r.noLaunchSnapshots.length} attempt(s) launched nothing; snapshot(s): ${f}`);
      }
    }
    const missing = declared.filter((n) => !seen.has(n));
    if (missing.length) { console.log(`missing results for: ${missing.join(", ")}`); failed += missing.length; bad++; }
    const parts = Object.entries(kinds).map(([k, v]) => `${k} ${v}`);
    fs.appendFileSync(table, [name, mode, pass, failed, 0, parts.length ? `${retried} (${parts.join(", ")})` : `${retried}`].join("\t") + "\n");
    console.log(`${name} ${mode}: ${pass}/${declared.length} passed, ${retried} retried (exit ${ec}, ${Math.round(secs / 60)} min)`);
    process.exit(bad || ec !== "0" ? 1 : 0);
  ' "$mode" "$HERE/$script" "$lines" "$ec" "$(( $(date +%s) - t0 ))" "$TABLE" "$OUT/no-launch" "$name" "$STEP10_RETRIES" || verdict=$?
  [ "$verdict" = 0 ] || fail "$mode $script: a case failed or is missing (see above; outputs in $OUT/scenarios/$name)"
  check_step10_retries
}

# check_step10_retries: step 10's per-run caps (the plan's known-flaky rule): across every script run of the step so far
# at most 2 cases retried after an attempt that launched nothing, and at most 2 after Combat Extended's suppression
# error (docs/TODO.md 35); a third of either kind fails the gate. Setup-error retries are not capped (each is printed).
check_step10_retries() {
  node -e '
    const fs = require("fs");
    const MAX = 2;
    const rows = fs.existsSync(process.argv[1]) ? fs.readFileSync(process.argv[1], "utf8").split("\n").filter(Boolean).map((l) => l.split("\t")) : [];
    let bad = 0;
    for (const kind of ["no-launch", "ce-suppression-error"]) {
      const hit = rows.filter((r) => r[3] === kind);
      if (hit.length > MAX) {
        console.error(`step 10: ${hit.length} cases needed a retry for ${kind} (at most ${MAX} per run): ${hit.map((r) => `${r[0]} ${r[1]} ${r[2]}`).join("; ")}`);
        bad++;
      }
    }
    process.exit(bad ? 1 : 0);
  ' "$STEP10_RETRIES" || fail "step 10: more than 2 cases retried for one cause (see above)"
}

echo "AMC $(git -C "$AMC" rev-parse --short HEAD) ($(git -C "$AMC" rev-parse --abbrev-ref HEAD)), RimTestHarness $(git -C "$RTH" rev-parse --short HEAD) ($(git -C "$RTH" rev-parse --abbrev-ref HEAD)); outputs: $OUT"

step "0. CE payload pinned; Assemblies/, Patches/ and Common/Defs as phase 4 allows"
(cd "$AMC" && shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256) \
  || fail "the CE payload differs from the pinned hash (DevTools/dualmode/baseline/ce_payload.sha256)"
git -C "$AMC" diff --quiet "$BASE_COMMIT" -- Assemblies Patches \
  || fail "Assemblies/ or Patches/ differ from $BASE_COMMIT: $(git -C "$AMC" diff --stat "$BASE_COMMIT" -- Assemblies Patches | tail -n 1)"
defs_changed="$(git -C "$AMC" diff --name-only "$BASE_COMMIT" -- Common/Defs)"
[ "$defs_changed" = "Common/Defs/ThingDefs_Items/Items_FCS.xml" ] \
  || fail "under Common/Defs only ThingDefs_Items/Items_FCS.xml may differ from $BASE_COMMIT; differing: ${defs_changed:-nothing}"
# `git diff` against a commit does not see an untracked file, which the game would load all the same; nor a git-ignored
# .xml file (the ignored *.xml.bak files there are not loaded).
untracked="$(git -C "$AMC" status --porcelain --untracked-files=all -- Common/Defs Patches)"
[ -z "$untracked" ] || fail "untracked or uncommitted files under Common/Defs or Patches/: $(echo "$untracked" | paste -sd, -)"
ignored_xml="$(git -C "$AMC" ls-files --others --ignored --exclude-standard -- Common/Defs Patches | grep -i '\.xml$' || true)"
[ -z "$ignored_xml" ] || fail "git-ignored .xml files under Common/Defs or Patches/ (the game loads them): $(echo "$ignored_xml" | paste -sd, -)"
echo "step 0: no game running; CE payload OK; Assemblies/ and Patches/ unchanged; Common/Defs: only Items_FCS.xml; no untracked file under Common/Defs or Patches/"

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
matrix_row phase1.matrix "$OUT/phase1.report.json"
(cd "$RTH/runner" && node runner.js matrix "$HERE/phase4.matrix.json" --out="$OUT/phase4.report.json")
matrix_row phase4.matrix "$OUT/phase4.report.json"
node "$HERE/def_parity.mjs" "$OUT/phase4.report.json" --ce=ce-right-order --standalone=standalone-load --ignore="$HERE/parity.ignore.json"
node "$HERE/def_parity.mjs" "$OUT/phase4.report.json" --ce=ce-right-order --standalone=standalone-reload --ignore="$HERE/parity.ignore.json"
node "$HERE/def_parity.mjs" "$OUT/phase4.report.json" --ce=ce-trader --standalone=standalone-trader --ignore="$HERE/parity.ignore.json"
node "$HERE/trader_values_check.mjs"
echo "step 3: phase 1 matrix, phase 4 matrix, def parity (load, reload, trader), trader values OK"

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
# (standalone_fire.mjs's two cases here are counted with step 6's magazine-rules: one table row.)
cat "$OUT/smoke.standalone.summary"
[ "$sa_ec" = 0 ] || [ "$sa_ec" = 1 ] || fail "Standalone turret smoke could not run (exit $sa_ec)"
smoke_row standalone "$OUT/smoke.standalone.jsonl"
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
    const file = path.join(outDir, `standalone.smoke.${t}.json`);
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
         save-load-mid-cycle gizmos select-set empty-command reset-reload; do
  run_case standalone autoloader_scenario.mjs "$c"
done
for c in bench-bill standin-bill trader; do run_case standalone crafting_scenario.mjs "$c"; done
for c in cycle recipe-list standin-cycle hauled-input; do run_case standalone fabricator_scenario.mjs "$c"; done
quit_game
for s in standalone_fire.mjs reload_scenario.mjs autoloader_scenario.mjs crafting_scenario.mjs fabricator_scenario.mjs; do
  tally_cases standalone "$s"
done
echo "step 6: Standalone scenarios pass (1 magazine, 13 reload, 13 autoloader, 3 crafting, 4 fabricator)"

step "7. turret smoke, CE mode (failures must be known)"
# The retry rules (standalone_fire.mjs withRetries, through turret_smoke.mjs), each limited per run: no-launch
# (docs/TODO.md 5), as in Standalone mode; CE's suppression error (docs/TODO.md 35, a Combat Extended bug): an attempt
# whose only failure is a new error whose trace names SuppressionUtility.InterceptorZonesFor gets ONE printed retry; a
# retry that fails too fails the step, and so do more than 2 turrets needing such a retry. Any other failing turret must
# be listed in ce_smoke_known_failures.json (empty today).
launch_game "$MODS_CE"
ce_ec=0
node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$OUT/smoke.ce.jsonl" --expect=56 >"$OUT/smoke.ce.summary" || ce_ec=$?
quit_game
cat "$OUT/smoke.ce.summary"
[ "$ce_ec" = 0 ] || [ "$ce_ec" = 1 ] || fail "CE turret smoke could not run (exit $ce_ec)"
smoke_row ce "$OUT/smoke.ce.jsonl"
node "$HERE/ce_smoke_check.mjs" "$OUT/smoke.ce.jsonl" "$HERE/ce_smoke_known_failures.json" "$OUT/no-launch" \
  || fail "CE turret smoke: a new failure, a retry that failed, or more than 2 turrets retried for one cause (see above)"
echo "step 7: CE turret smoke OK"

step "8. phase 3 scenarios, CE mode (the cases that pass with Combat Extended)"
# Not run with CE, by design (each script's header): magazine-rules, gizmos-present, unload, gizmos, select-set,
# empty-command, reset-reload, standin-bill and standin-cycle are Standalone-only (AMC's own commands or stand-ins);
# CE breaks in save-load-mid-reload (docs/TODO.md 25); CE's non-player gunner reloads from the player's stack
# (hostile-gunner); CE's autoloader overwrites another calibre's ammo selection (wrong-calibre); CE's inspect text of
# an empty turret names no ammo (empty-then-load). save-load runs on the Marder turret here: on the Msta of step 5 the second ammo is an
# airburst shell, which with CE bursts in the air and records no impact.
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
for s in standalone_fire.mjs reload_scenario.mjs autoloader_scenario.mjs crafting_scenario.mjs fabricator_scenario.mjs; do
  tally_cases ce "$s"
done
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
n_failed="$(echo "$checks_line" | sed -nE 's/.* ([0-9]+) failed.*/\1/p')"
n_inc="$(echo "$checks_line" | sed -nE 's/.* ([0-9]+) inconclusive.*/\1/p')"
[ -n "$n_ok" ] && [ -n "$n_inc" ] || fail "cannot read the checks line: $checks_line"
[ "$n_ok" -ge 1 ] || fail "scenario regression: no check passed ($checks_line)"
[ "$n_inc" -le 1 ] || fail "scenario regression: $n_inc inconclusive checks ($checks_line)"
tolerated=""
n_tol=0
if [ "$cmp_ec" != 0 ]; then
  [ "$cmp_ec" = 1 ] || fail "compare_scenarios exit $cmp_ec"
  # Known flaky checks: open_top front and rear (docs/TODO.md 1 and 2) and open_top seat (docs/TODO.md 4: a
  # probabilistic case whose baseline is a failure, which passes now and then) failing with a result that differs from
  # the baseline ("pass ... -> ..., exit ... -> ..."). Any other failed check fails the gate, including a missing case.
  flaky_re='^FAIL open_top (front|rear|seat): pass (true|false) -> (true|false), exit [0-9]+ -> [0-9]+$'
  other="$(grep '^FAIL ' "$OUT/scenarios.compare.txt" | grep -Ev "$flaky_re" || true)"
  [ -z "$other" ] || fail "scenario regression: $other"
  grep -q '^FAIL ' "$OUT/scenarios.compare.txt" || fail "compare_scenarios exit 1 without a FAIL line"
  tolerated="$(grep '^FAIL ' "$OUT/scenarios.compare.txt" | cut -d: -f1 | sed 's/^FAIL //' | paste -sd, -)"
  n_tol="$(grep -c '^FAIL ' "$OUT/scenarios.compare.txt" || true)"
  echo "known flaky (not failing the gate; docs/TODO.md 1, 2, 4): $tolerated"
fi
# Table row: checks, not cases; a tolerated flip of a known-flaky check is counted under "retried" (it is neither a
# pass nor a gate failure; the scenario runner itself retries setup errors, up to 3 attempts).
table_row "ce_scenario_regression (checks; retried = known-flaky flips)" ce "$n_ok" "$(( ${n_failed:-0} - n_tol ))" 0 "$n_tol"
echo "step 9: $checks_line"

step "10. phase 4 scenarios: feature, targeting, modes; Standalone mode, then CE mode"
# Each script runs every case it declares for the mode and launches its own games (none may be running). The known
# intermittent conditions are handled inside the scripts (a setup error is retried; docs/TODO.md 46, the `enclosed`
# setup flake, is one); every retry is printed above. docs/TODO.md 67: when modes_scenario.mjs burst-size misses its
# third burst, the case's facts.stuck is printed: it is the investigation's evidence, the case still fails.
for mode in standalone ce; do
  for s in feature_scenario.mjs targeting_scenario.mjs modes_scenario.mjs; do
    run_script "$mode" "$s"
  done
done
echo "step 10: phase 4 scenarios pass in both modes"

step "11. harness tests: object_commands, action_commands (both modes each)"
for t in object_commands action_commands; do
  wait_no_game
  t_ec=0
  (cd "$RTH/runner" && node "tests/$t.mjs") >"$OUT/harness.$t.txt" 2>&1 || t_ec=$?
  tail -n 5 "$OUT/harness.$t.txt"
  if [ "$t_ec" = 0 ]; then table_row "harness $t" both 1 0 0 0; else table_row "harness $t" both 0 1 0 0; fi
  [ "$t_ec" = 0 ] || fail "harness test $t.mjs: exit $t_ec (output: $OUT/harness.$t.txt)"
done
echo "step 11: harness tests pass"

print_table
echo
echo "outputs: $OUT"
echo "duration: $(( ($(date +%s) - STARTED) / 60 )) min"
echo "PHASE 4 GREEN"
