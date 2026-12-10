#!/usr/bin/env bash
# Usage: run_phase5.sh [outDir] [--quick=<area>[,<area>...]] [--reuse-ce]
#
# Phase 5 gate (supersedes run_phase4.sh, which now only says so). What a failure means (the owner's direction,
# 2026-12-07): an error, or a mechanic that does not work as described. A statistic of a random sample is never
# pass/fail here: every scenario case runs at its gate size (about 10-30 shots, shells or trials) and checks function,
# edge cases and deterministic numbers (tick counts, exact counts, def values, CE's deterministic references); how near
# a random statistic comes to CE's is the parity report (DevTools/dualmode/parity_report.mjs, run by hand after a
# mechanic is built; docs/parity/phase5-combat.md), not a step of this gate. Full mode (no option) runs every check run_phase4.sh
# ran, with fewer game launches: one Standalone game serves the turret smoke, the phase 3 scenarios and the phase 4
# (and phase 5) scenario scripts, one CE game the same for CE; the cases that cannot share a game keep their own (the
# `settings` case of feature_scenario.mjs, `step-throws` of targeting_scenario.mjs, the load matrices, the CE scenario
# regression and the harness tests); the matrices launch each control configuration once (one control cache for the
# phase 1 and phase 5 matrices, the CE regression and the broken-payload and stale-assembly checks), and the matrix
# cases that start the same game share one launch (sameGameAs in the matrix files).
#
# Steps (full mode):
#   0. no game of this install is running (fails at once if one is); the CE payload is the pinned one
#      (baseline/ce_payload.sha256); Assemblies/ and Patches/ equal c4117db's; under Common/Defs only
#      ThingDefs_Items/Items_FCS.xml and Ammo/{20x138mm,150mmKC36,203mmSKC34}.xml (phase 5 Task 13, question 3) differ
#      from c4117db; no untracked file under Common/Defs or Patches/ and no git-ignored .xml file there; every case of
#      combat_scenario.mjs is in QUICK_AREAS once, under its own area
#   1. build (loader, both payloads, build checks including check-textures) and a clean `git status` for Assemblies/ and
#      Payload/
#   2. unit tests (loader, translator, open-top geometry, Standalone kernel: AMC.Kernel.Tests must print ALL PASS) and
#      the shared-code seam check
#   3. the prepared ranges of both modes (ranges.mjs: builds a mode's cache when it is not current, else "ranges up to
#      date"); every scenario case loads them
#   4. phase 1 load matrix, phase 5 load matrix (phase5.matrix.json), def parity three times (CE right order against
#      Standalone load and against Standalone reload; CE trader against Standalone trader), trader values. A matrix case
#      skipped because an optional mod is not installed (skipUnlessInstalled) does not fail the step; it is printed and
#      counted as skipped
#   5. CE regression against the recorded baseline; broken-payload and stale-assembly checks
#   6. ONE Standalone game, in this order: the phase 4 (and phase 5) scenario scripts, every case each declares for
#      Standalone mode except the ones that need a game of their own (modes_scenario.mjs, targeting_scenario.mjs,
#      feature_scenario.mjs; through --port); every AMC turret fires (turret_smoke.mjs, 56/56; a turret whose attempt
#      launches nothing gets ONE retry, docs/TODO.md 30: the step fails if a retry launches nothing too or if more than 2
#      turrets needed one); standalone_fire.mjs empty-then-load and save-load; every phase 3 case (standalone_fire
#      magazine-rules, reload, autoloader, crafting, fabricator). Then, each in games of its own: feature_scenario
#      settings, targeting_scenario step-throws
#   7. ONE CE game, the same order: the phase 4 (and 5) scripts' CE cases but settings; the CE turret smoke (56/56 apart
#      from ce_smoke_known_failures.json; step 6's no-launch rule, and one printed retry for an attempt whose only failure
#      is Combat Extended's suppression error, docs/TODO.md 35, at most 2 such turrets); the phase 3 cases that pass with
#      Combat Extended. Then feature_scenario settings in games of its own
#   8. CE scenario regression (run_scenarios.sh, a game of its own); failures of only `open_top front` / `rear` / `seat`
#      are known flaky (docs/TODO.md 1, 2, 4: printed as tolerated); any other failed check fails
#   9. the harness tests object_commands.mjs and action_commands.mjs (each launches both modes itself)
# Retries: each scenario script applies its own rule (standalone_fire.mjs withRetries; a setup error is retried up to 3
# attempts; an attempt that launched nothing gets one more; muzzle-origin one more for CE's suppression error in CE
# mode; a CE-mode attempt whose only failures are no-errors checks and whose every error is one of Combat Extended's
# known errors, docs/TODO.md 35 and 91, one more: `ce-known-error`). Every case that needed more than one attempt is
# printed with its attempt outcomes. A case that fails or ends on a setup error fails the gate. A functional failure is
# never retried away: only the kinds above (setup error, no launch, CE's known errors) get another attempt. Per run: across the
# phase 4 and 5 scripts' cases of both modes at most 2 cases may need a no-launch retry and at most 2 a
# ce-suppression-error one; across every scenario case of the run at most 2 a ce-known-error one; a third of a kind
# fails the gate (the turret smokes keep their own limits, above).
# Order: the phase 4 scripts first in each shared game (modes_scenario.mjs first of all), so that a script whose CE
# numbers are pinned (baseline/modes_timing.ce.json, targeting's toggle-off reference) meets a game in the state it met
# when it had its own: with CE a turret's traverse state is kept per thing id across range loads (docs/TODO.md 99).
#
# --quick=<area>[,<area>...]: steps 0, 1 and 2 (the CE payload pin included), the Standalone ranges, then ONE Standalone
#   game: the turret smoke on QUICK_SMOKE_TURRETS (one turret of each kind) and the Standalone cases of the named areas
#   (QUICK_AREAS below; cases that need a game of their own get it after the shared game). Prints
#   `PHASE 5 QUICK GREEN (<areas>)`, never `PHASE 5 GREEN`. Every area has cases (an area without any would run the
#   common part and say so).
# --reuse-ce: skips the CE-mode steps (the CE ranges, step 7, step 8) when the CE key below equals the one the last full
#   green run wrote, and also the matrices (steps 4 and 5) when the matrices key does; prints which steps it skipped and
#   `PHASE 5 GREEN (CE steps reused from <key>)`. Without a matching key it runs everything and says why. The run
#   before a merge is made without it. The keys (reuse_keys.mjs, which lists what it hashes and how; written to
#   DevTools/dualmode/.ranges/last_green_ce.key by a full run that printed PHASE 5 GREEN and ran every step):
#     ce        every file the CE steps' games load or their scripts read: the game (Version.txt, Data/Core, its
#               assemblies), Harmony, Combat Extended, AMC (About, Assemblies, Common, Languages, Patches,
#               LoadFolders.xml, Payload/CE), RimTestHarness (About, Assemblies, Native, runner), the scripts under
#               DevTools/
#     matrices  the ce key's files, AMC's Payload/Standalone and Standalone/ (loaded without CE) and the phase 5
#               matrix's optional mods (Muzzle Flash, Vehicle Framework, Save Our Ship 2)
#
# Prints a table of cases per script and mode (pass / fail / skipped / retried, with each retry's kind; a case passes when
# its functional checks hold, parity numbers never count) and the minutes
# of each step at the end. Every report, case result and snapshot is kept in outDir, which must be new or empty
# (default: a new folder under $TMPDIR; printed at the start and the end). Leaves no RimWorld running, also when a step
# fails.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AMC="$(cd "$HERE/../.." && pwd)"
RTH="$(cd "$AMC/../RimTestHarness" && pwd)"
RW="$(cd "$AMC/../.." && pwd)"
BASE_COMMIT=c4117db

# ------------------------------------------------------------------ what the quick mode runs
# The quick turret smoke: one turret of each kind of docs/archive/superpowers/research/2026-12-06-phase5-amc-combat-inventory.md
# section 1.0.
QUICK_SMOKE_TURRETS="\
Turret_20mmFlak38_Base,\
Turret_20mmM61Vulcan_Base,\
Turret_88mmFlak41_Base,\
Turret_152mmMsta_Base,\
Turret_152mmMsta_indirect_Base,\
Turret_600mmKarlGerat_indirect_Base"
# (in that order: A. autocannon, direct only; B. rotary CIWS; C. direct-only gun; D. dual-mode gun, direct variant;
# E. dual-mode gun, indirect variant; F. indirect-only heavy gun)

# The quick areas: one line per area and script, "<area> <script> <cases>", <cases> comma-separated (a phase 3 script's
# case may carry its turret as <case>@<turret>); `full` = the script's Standalone cases of the full gate (PHASE3_CASES
# for a phase 3 script; every case a phase 4 script declares for Standalone mode). Several lines of one area and script
# add up, so adding a case is one line ("flight combat_scenario.mjs flight-over"). An area may have no line yet.
# The phase 5 areas hold the cases of DevTools/dualmode/combat_scenario.mjs (a script with feature_scenario.mjs's command
# line, runCli), added by phase 5 Tasks 7-19: every case is in exactly one area, its own (step 0 checks it), so a quick
# run of all the phase 5 areas runs every case the full gate runs without CE.
QUICK_AREA_NAMES="flight accuracy traverse damage explosions fragments indirect guided shield casings ammo phase3 phase4"
QUICK_AREAS="
phase3      standalone_fire.mjs        full
phase3      reload_scenario.mjs        full
phase3      autoloader_scenario.mjs    full
phase3      crafting_scenario.mjs      full
phase3      fabricator_scenario.mjs    full
phase4      modes_scenario.mjs         full
phase4      targeting_scenario.mjs     full
phase4      feature_scenario.mjs       full
flight      combat_scenario.mjs        ref-speed,flight-speed,flight-wall-at-tip,flight-cover-near-muzzle,flight-over,flight-short
flight      combat_scenario.mjs        flight-target-gone,flight-map-edge,flight-own-turret,flight-save-load,flight-step-parity
flight      combat_scenario.mjs        flight-impact-throws,flight-step-releases,flight-ground-cell
accuracy    combat_scenario.mjs        ref-dispersion,ref-burst-pattern,ref-dark-rain,ref-spread-reduction
traverse    combat_scenario.mjs        ref-traverse,traverse-mid-burst,traverse-save-load,traverse-stale-state,aim-after-snapshot
damage      combat_scenario.mjs        ref-armour,damage-secondary,damage-cookoff-scale,damage-armour-rule,damage-buildings
explosions  combat_scenario.mjs        ref-explosion,ref-no-damage-rounds,explosion-in-wall,explosion-comp-order,explosion-overhead-ap,explosion-nuclear-shake
explosions  combat_scenario.mjs        explosion-not-ours,explosion-bullet-blast,explosion-killed-corpse
fragments   combat_scenario.mjs        ref-fragments,ref-airburst,fragments-hurt,fragments-wall,fragments-performance
fragments   combat_scenario.mjs        fragments-kill-target,airburst-altitude,airburst-save-load
fragments   combat_scenario.mjs        fragments-battle-log,airburst-launcher-gone
indirect    combat_scenario.mjs        ref-indirect,indirect-night,indirect-over-walls,indirect-roofs,indirect-min-range
indirect    combat_scenario.mjs        indirect-save-load,indirect-all-fifteen,indirect-range-estimate,indirect-range-error
indirect    combat_scenario.mjs        indirect-reach-follows-ammo
guided      combat_scenario.mjs        ref-guided,guided-first-tick,guided-retarget,guided-indirect,guided-save-load
guided      combat_scenario.mjs        guided-ground-cell,guided-overhead-retarget
shield      combat_scenario.mjs        ref-shield,shield-penetration,shield-kernel-projectile,shield-other-pawn-untouched,shield-pawn-fire
casings     combat_scenario.mjs        ref-casings,casings-flecks,casings-filth,casings-none
ammo        combat_scenario.mjs        ammo-detonate,ammo-cookoff,ammo-autoloader-drop,ammo-safe,ammo-save-load
"

# ------------------------------------------------------------------ what the full mode runs
# The phase 3 cases, per mode: "<mode> <script> <cases>" (<case>@<turret> passes --turret). Not run with CE, by design
# (each script's header): magazine-rules, gizmos-present, unload, gizmos, select-set, empty-command, reset-reload,
# standin-bill and standin-cycle are Standalone-only (AMC's own commands or stand-ins); CE breaks in
# save-load-mid-reload (docs/TODO.md 25); CE's non-player gunner reloads from the player's stack (hostile-gunner); CE's
# autoloader overwrites another calibre's ammo selection (wrong-calibre); CE's inspect text of an empty turret names no
# ammo (empty-then-load). save-load runs on the Marder turret with CE and on the Msta without: the Msta's second ammo is
# an airburst shell, which bursts in the air with no impact in both modes; the case takes that burst as the shot's end
# (standalone_fire.mjs BURST_CELLS, docs/TODO.md 128).
PHASE3_CASES="
standalone standalone_fire.mjs     empty-then-load@Turret_20mmFlak38_Base,save-load@Turret_152mmMsta_indirect_Base,magazine-rules
standalone reload_scenario.mjs     hauler-reloads,gunner-reloads,top-up,forbidden-ammo,interrupted-reload,save-load-mid-reload,two-colonists,gunner-save-load,hostile-gunner,gizmos-present,switch-ammo,switch-no-stock,unload
standalone autoloader_scenario.mjs feeds,colonist-fills,diagonal,wrong-type,wrong-calibre,replace-full-same-type,power-loss,deconstruct,save-load-mid-cycle,gizmos,select-set,empty-command,reset-reload
standalone crafting_scenario.mjs   bench-bill,standin-bill,trader
standalone fabricator_scenario.mjs cycle,recipe-list,standin-cycle,hauled-input
ce         standalone_fire.mjs     save-load@Turret_U20mmSPzMarder_Base
ce         reload_scenario.mjs     hauler-reloads,gunner-reloads,top-up,forbidden-ammo,interrupted-reload,two-colonists,gunner-save-load,switch-ammo,switch-no-stock
ce         autoloader_scenario.mjs feeds,colonist-fills,diagonal,wrong-type,replace-full-same-type,power-loss,deconstruct,save-load-mid-cycle
ce         crafting_scenario.mjs   bench-bill,trader
ce         fabricator_scenario.mjs cycle,recipe-list,hauled-input
"
PHASE3_SCRIPTS="standalone_fire.mjs reload_scenario.mjs autoloader_scenario.mjs crafting_scenario.mjs fabricator_scenario.mjs"
# The phase 4 and 5 scenario scripts (feature_scenario.mjs's command line), in the order they run in a shared game:
# modes_scenario.mjs first (see the order note at the top). combat_scenario.mjs (phase 5): its cases run at gate size in
# both modes; their functional checks pass or fail, their deterministic numbers are compared with baseline/combat.ce.json
# (a gate never records), their parity numbers are not compared (facts.parity says "small sample"); its Standalone cases
# are those it declares for Standalone (a case whose mechanic is not built yet without CE would carry pendingUntil and
# not be declared there; since phase 5 Task 19 none does). A script's row in the table
# counts its cases' functional results only.
SCENARIO_SCRIPTS="modes_scenario.mjs targeting_scenario.mjs feature_scenario.mjs combat_scenario.mjs"

# ------------------------------------------------------------------ arguments
OUT=""
QUICK=""
REUSE_CE=0
for a in "$@"; do
  case "$a" in
    --quick=*) QUICK="${a#--quick=}" ;;
    --reuse-ce) REUSE_CE=1 ;;
    -*) echo "usage: run_phase5.sh [outDir] [--quick=<area>[,<area>...]] [--reuse-ce]; unknown option $a (a failure is an error or a mechanic not working; the comparison with CE is parity_report.mjs, not this gate)" >&2; exit 2 ;;
    *) [ -z "$OUT" ] || { echo "usage: run_phase5.sh [outDir] [--quick=...] [--reuse-ce]: one output folder" >&2; exit 2; }; OUT="$a" ;;
  esac
done
if [ -n "$QUICK" ]; then
  [ "$REUSE_CE" = 0 ] || { echo "--quick runs no CE step; --reuse-ce does not go with it" >&2; exit 2; }
  QUICK="$(echo "$QUICK" | tr ',' ' ')"
  for area in $QUICK; do
    case " $QUICK_AREA_NAMES " in *" $area "*) ;; *) echo "unknown area $area; one of: $QUICK_AREA_NAMES" >&2; exit 2 ;; esac
  done
fi
if [ -z "$OUT" ]; then OUT="$(mktemp -d "${TMPDIR:-/tmp}/amc-phase5.XXXXXX")"; fi
# A fresh output folder per run (docs/TODO.md 42): files of an earlier run could be read as this run's.
if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "FAIL: output folder $OUT is not empty: give a new or empty folder" >&2
  exit 1
fi
mkdir -p "$OUT/cases" "$OUT/no-launch" "$OUT/scenarios"
OUT="$(cd "$OUT" && pwd)"
TABLE="$OUT/table.tsv"
: >"$TABLE"
# Retried attempts' kinds, one line per case and kind: "<mode>\t<script>\t<case>\t<kind>\t<p3|p4>" (p4: the phase 4
# and 5 scripts, whose no-launch and ce-suppression-error retries are capped per run as run_phase4.sh step 10 did).
RETRIES="$OUT/retries.tsv"
: >"$RETRIES"
STEPS="$OUT/steps.tsv"
: >"$STEPS"
TMP="$(mktemp -d)"
PORT=18620
SAVE="$TMP/game_savedata"
MODS_SA="ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness"
MODS_CE="ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness"
KEY_FILE="$HERE/.ranges/last_green_ce.key"
GAME_UP=0
STARTED="$(date +%s)"
STEP_NAME=""
STEP_T0=0
SKIPPED_STEPS=""

# The game process only: its command line starts with the game's executable (anchored), so a shell or script whose
# command line merely mentions that path (a waiting wrapper, this script's caller) is not taken for a running game.
GAME_EXE="$RW/RimWorld.app/Contents/MacOS/RimWorld"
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
# step_end: records the minutes of the step that ran last.
step_end() {
  if [ -n "$STEP_NAME" ]; then
    printf '%s\t%s\n' "$STEP_NAME" "$(( $(date +%s) - STEP_T0 ))" >>"$STEPS"
    STEP_NAME=""
  fi
}
print_steps() {
  [ -s "$STEPS" ] || return 0
  echo
  echo "minutes per step"
  awk -F'\t' '{ printf "  %5.1f  %s\n", $2 / 60, $1 }' "$STEPS"
  [ -z "$SKIPPED_STEPS" ] || printf '  skipped (--reuse-ce): %s\n' "${SKIPPED_STEPS#; }"
}
on_exit() {
  local ec=$?
  quit_game
  step_end
  rm -rf "$TMP"
  if [ "$ec" != 0 ]; then print_table; print_steps; echo "outputs: $OUT" >&2; fi
}
trap on_exit EXIT

step() { step_end; STEP_NAME="$*"; STEP_T0="$(date +%s)"; echo; echo "=== $* === ($(( (STEP_T0 - STARTED) / 60 )) min)"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
skip_step() { SKIPPED_STEPS="$SKIPPED_STEPS; $*"; echo; echo "=== $* === skipped (--reuse-ce: its inputs equal the last full green run's)"; }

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

# check_retries: the per-run caps (the plan's known-flaky rule). Over the phase 4 and 5 scripts' cases (p4 rows) at most
# 2 cases retried after an attempt that launched nothing and at most 2 after Combat Extended's suppression error
# (docs/TODO.md 35), as run_phase4.sh step 10 counted them; over every scenario case of the run at most 2 retried for
# one of CE's known errors (ce-known-error: docs/TODO.md 35, 91). A third of a kind fails the gate. Setup-error retries
# are not capped (each is printed).
check_retries() {
  node -e '
    const fs = require("fs");
    const MAX = 2;
    const rows = fs.readFileSync(process.argv[1], "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
    let bad = 0;
    const caps = [["no-launch", (r) => r[4] === "p4"], ["ce-suppression-error", (r) => r[4] === "p4"], ["ce-known-error", () => true]];
    for (const [kind, inScope] of caps) {
      const hit = rows.filter((r) => r[3] === kind && inScope(r));
      if (hit.length > MAX) {
        console.error(`${hit.length} cases needed a retry for ${kind} (at most ${MAX} per run): ${hit.map((r) => `${r[0]} ${r[1]} ${r[2]}`).join("; ")}`);
        bad++;
      }
    }
    process.exit(bad ? 1 : 0);
  ' "$RETRIES" || fail "more than 2 cases retried for one cause in this run (see above)"
}

# run_case <mode> <script> <case>[@<turret>]: one phase 3 case against the running game; its JSON line is kept in
# $OUT/cases/<mode>.<script>.<case>.json and summarised (and counted in $OUT/cases.<mode>.<script>.tsv for the table);
# anything but exit 0 fails the gate. Snapshots of attempts that launched nothing are written to
# $OUT/no-launch/<mode>.<script>.<case>.json and printed, retried or not.
run_case() {
  local mode="$1" script="$2" kase="${3%@*}" turret=""
  [ "$kase" = "$3" ] || turret="${3#*@}"
  local file="$OUT/cases/$mode.${script%.mjs}.$kase.json"
  local ec=0 t0
  t0="$(date +%s)"
  if [ -n "$turret" ]; then
    node "$HERE/$script" --port="$PORT" --case="$kase" --turret="$turret" >"$file" || ec=$?
  else
    node "$HERE/$script" --port="$PORT" --case="$kase" >"$file" || ec=$?
  fi
  node -e '
    const fs = require("fs");
    const [file, label, ec, secs, snapFile, tally, retries, mode, name, kase] = process.argv.slice(1);
    let r = null;
    try { r = JSON.parse(fs.readFileSync(file, "utf8").trim().split("\n").pop()); } catch { /* printed below */ }
    if (!r) { console.log(`${label}: exit ${ec}, no result line`); fs.appendFileSync(tally, "0\t0\t\n"); process.exit(0); }
    const outcomes = r.attemptOutcomes || [];
    const attempts = r.attempts ?? 1;
    console.log(`${label}: ${r.pass ? "pass" : "FAIL"} (exit ${ec}, backend ${r.backend}, attempts ${r.attempts ?? "?"}, ${secs}s)`);
    if (attempts > 1) console.log(`  RETRIED ${label}: attempts ${attempts}, outcomes ${JSON.stringify(outcomes)}`);
    // The kind of each attempt that was retried (every outcome but the last): setup-error, no-launch, ...
    const kinds = outcomes.slice(0, -1).map((o) => String(o).split(":")[0]);
    for (const k of new Set(kinds)) fs.appendFileSync(retries, [mode, name, kase, k, "p3"].join("\t") + "\n");
    fs.appendFileSync(tally, `${r.pass && ec === "0" ? 1 : 0}\t${attempts > 1 ? 1 : 0}\t${kinds.join(",")}\n`);
    const snaps = r.noLaunchSnapshots || [];
    if (snaps.length) {
      fs.writeFileSync(snapFile, JSON.stringify(snaps, null, 1) + "\n");
      console.log(`  ${snaps.length} attempt(s) launched nothing: outcomes ${JSON.stringify(outcomes)}; snapshot(s): ${snapFile}`);
    }
  ' "$file" "$mode $script $kase" "$ec" "$(( $(date +%s) - t0 ))" "$OUT/no-launch/$mode.${script%.mjs}.$kase.json" \
    "$OUT/cases.$mode.${script%.mjs}.tsv" "$RETRIES" "$mode" "${script%.mjs}" "$kase"
  if [ "$ec" != 0 ]; then
    cat "$file"
    tally_cases "$mode" "$script"
    fail "$mode $script --case=$kase: exit $ec"
  fi
  check_retries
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

# phase3_cases <mode> <script>: that script's phase 3 cases for the mode (PHASE3_CASES), comma-separated.
phase3_cases() { echo "$PHASE3_CASES" | awk -v m="$1" -v s="$2" '$1==m && $2==s { print $3 }'; }

# run_phase3 <mode> [<script> <cases>]...: the phase 3 cases against the running game, one node process per case.
run_phase3() {
  local mode="$1"
  shift
  while [ $# -ge 2 ]; do
    local s="$1" list="$2"
    shift 2
    for c in $(echo "$list" | tr ',' ' '); do run_case "$mode" "$s" "$c"; done
  done
}

# smoke <mode> <out.jsonl> [--only=...]: the turret smoke against the running game, then its verdict. Standalone: the
# no-launch rule (docs/TODO.md 30): one retry per turret, at most 2 turrets retried per run, every retry printed with
# its snapshot kept, every selected turret passing. CE: ce_smoke_check.mjs (56 turrets; 56/56 apart from
# ce_smoke_known_failures.json, at most 2 retries of each kind).
smoke() {
  local mode="$1" jsonl="$2" only="${3:-}" ec=0
  local summary="${jsonl%.jsonl}.summary"
  if [ -n "$only" ]; then
    node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$jsonl" --expect=56 "$only" >"$summary" || ec=$?
  else
    node "$HERE/turret_smoke.mjs" --port="$PORT" --out="$jsonl" --expect=56 >"$summary" || ec=$?
  fi
  cat "$summary"
  [ "$ec" = 0 ] || [ "$ec" = 1 ] || fail "$mode turret smoke could not run (exit $ec)"
  smoke_row "$mode" "$jsonl"
  if [ "$mode" = ce ]; then
    node "$HERE/ce_smoke_check.mjs" "$jsonl" "$HERE/ce_smoke_known_failures.json" "$OUT/no-launch" \
      || fail "CE turret smoke: a new failure, a retry that failed, or more than 2 turrets retried for one cause (see above)"
    return 0
  fi
  local want=56
  [ -z "$only" ] || want="$(echo "${only#--only=}" | tr ',' '\n' | grep -c .)"
  node -e '
    const fs = require("fs");
    const path = require("path");
    const [jsonl, outDir, wantS] = process.argv.slice(1);
    const want = Number(wantS);
    const MAX_RETRIED = 2;
    const lines = fs.readFileSync(jsonl, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const s = lines[lines.length - 1];
    const rows = new Map(lines.filter((x) => typeof x.turret === "string").map((x) => [x.turret, x]));
    let bad = 0;
    if (!s.summary || s.backend !== "Standalone" || s.total !== want) { console.error(`expected ${want} turrets in Standalone mode, got ${s.backend} ${s.total}`); process.exit(1); }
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
    if (s.passed !== want) { console.error(`Standalone smoke ${s.passed}/${want}`); bad++; }
    process.exit(bad ? 1 : 0);
  ' "$jsonl" "$OUT/no-launch" "$want" || fail "Standalone turret smoke: not $want/$want, a retry that launched nothing, or more than 2 turrets retried (see above)"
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

# split_cases <mode> <script> <cases|all>: three lines for a phase 4 or 5 script (feature_scenario.mjs's command line):
# of the cases asked for (`all`: every case the script declares for the mode), those that run in a shared game, those
# that need a fresh game process (freshProcess), those that launch games of their own (ownGame); comma-separated, a line
# may be empty. A case unknown to the script or not declared for the mode is an error.
split_cases() {
  node --input-type=module -e '
    import { pathToFileURL } from "node:url";
    // The script path is not the first argument: the scenario scripts run their command line when argv[1] is them.
    const [mode, scriptPath, want] = process.argv.slice(1);
    const { CASES } = await import(pathToFileURL(scriptPath).href);
    const names = want === "all" ? Object.keys(CASES).filter((n) => CASES[n].modes.includes(mode)) : want.split(",").filter(Boolean);
    const bad = names.filter((n) => !CASES[n] || !CASES[n].modes.includes(mode));
    if (bad.length) { console.error(`not a ${mode} case of ${scriptPath}: ${bad.join(", ")}`); process.exit(1); }
    console.log(names.filter((n) => !CASES[n].ownGame && !CASES[n].freshProcess).join(","));
    console.log(names.filter((n) => !CASES[n].ownGame && CASES[n].freshProcess).join(","));
    console.log(names.filter((n) => CASES[n].ownGame).join(","));
  ' "$1" "$HERE/$2" "$3"
}

# run_script <mode> <script> <cases> <attach|own> <part>: a phase 4 or 5 script's cases (comma-separated, non-empty)
# through its command line, attached to the running game (--port) or launching its own games; its JSON lines go to
# $OUT/scenarios/<script>.<mode>.<part>.jsonl and are added to $OUT/scenarios/<script>.<mode>.jsonl, its per-case files
# to $OUT/scenarios/<script>/. Prints each case and each retried case; fails after the script if a case asked for did
# not pass or has no result. Each retried attempt's kind goes to $RETRIES for the per-run caps (check_retries).
run_script() {
  local mode="$1" script="$2" cases="$3" how="$4" part="$5" name="${2%.mjs}"
  local lines="$OUT/scenarios/$name.$mode.$part.jsonl" ec=0 t0
  t0="$(date +%s)"
  if [ "$how" = attach ]; then
    node "$HERE/$script" --mode="$mode" --case="$cases" --port="$PORT" --out="$OUT/scenarios/$name" >"$lines" || ec=$?
  else
    wait_no_game
    node "$HERE/$script" --mode="$mode" --case="$cases" --out="$OUT/scenarios/$name" >"$lines" || ec=$?
  fi
  cat "$lines" >>"$OUT/scenarios/$name.$mode.jsonl"
  local verdict=0
  node -e '
    const fs = require("fs");
    const [mode, linesFile, ec, secs, snapDir, name, retriesFile, cases, how] = process.argv.slice(1);
    const rows = fs.readFileSync(linesFile, "utf8").split("\n").filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l));
    let bad = 0;
    const seen = new Set();
    for (const r of rows) {
      const label = `${mode} ${name} ${r.case}`;
      seen.add(r.case);
      const attempts = r.attempts ?? 1;
      if (!r.pass) bad++;
      // The kind of each attempt that was retried (every outcome but the last), counted once per case and kind.
      for (const k of new Set((r.attemptOutcomes || []).slice(0, -1).map((o) => String(o).split(":")[0])))
        fs.appendFileSync(retriesFile, [mode, name, r.case, k, "p4"].join("\t") + "\n");
      console.log(`${label}: ${r.pass ? "pass" : "FAIL"}${r.setupError ? ` (setup error: ${r.setupError})` : ""} (attempts ${r.attempts ?? "?"})`);
      if (attempts > 1) console.log(`  RETRIED ${label}: attempts ${attempts}, outcomes ${JSON.stringify(r.attemptOutcomes || [])}`);
      if (!r.pass && r.checks) console.log(`  failed checks: ${JSON.stringify(Object.fromEntries(Object.entries(r.checks).filter(([, v]) => v !== true)))}`);
      if (!r.pass && r.errors?.length) console.log(`  errors: ${JSON.stringify(r.errors).slice(0, 2000)}`);
      if (r.facts?.stuck) console.log(`  facts.stuck (docs/TODO.md 67): ${JSON.stringify(r.facts.stuck).slice(0, 4000)}`);
      for (const [t, f] of Object.entries(r.facts?.turrets || {})) if (f?.stall) console.log(`  facts.turrets.${t}.stall (docs/TODO.md 102): ${JSON.stringify(f.stall).slice(0, 4000)}`);
      if ((r.noLaunchSnapshots || []).length) {
        const f = `${snapDir}/${mode}.${name}.${r.case}.json`;
        fs.writeFileSync(f, JSON.stringify(r.noLaunchSnapshots, null, 1) + "\n");
        console.log(`  ${r.noLaunchSnapshots.length} attempt(s) launched nothing; snapshot(s): ${f}`);
      }
    }
    const missing = cases.split(",").filter((n) => !seen.has(n));
    if (missing.length) { console.log(`missing results for: ${missing.join(", ")}`); bad++; }
    console.log(`${name} ${mode} (${how === "attach" ? "shared game" : "own games"}): ${rows.filter((r) => r.pass).length}/${cases.split(",").length} passed (exit ${ec}, ${secs}s)`);
    process.exit(bad || ec !== "0" ? 1 : 0);
  ' "$mode" "$lines" "$ec" "$(( $(date +%s) - t0 ))" "$OUT/no-launch" "$name" "$RETRIES" "$cases" "$how" || verdict=$?
  [ "$verdict" = 0 ] || fail "$mode $script: a case failed or is missing (see above; outputs in $OUT/scenarios/$name)"
  check_retries
}

# script_row <mode> <script> <cases>: the table row of a phase 4 or 5 script for the mode, from every part's lines;
# fails when a case asked for (<cases>, or `all`: every case the script declares for the mode) has no passing result.
script_row() {
  local mode="$1" script="$2" want="$3" name="${2%.mjs}"
  node --input-type=module -e '
    import fs from "node:fs";
    import { pathToFileURL } from "node:url";
    const [mode, scriptPath, linesFile, want, table, name] = process.argv.slice(1);
    const { CASES } = await import(pathToFileURL(scriptPath).href);
    const declared = want === "all" ? Object.keys(CASES).filter((n) => CASES[n].modes.includes(mode)) : want.split(",").filter(Boolean);
    const rows = fs.existsSync(linesFile) ? fs.readFileSync(linesFile, "utf8").split("\n").filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l)) : [];
    const byCase = new Map(rows.map((r) => [r.case, r]));
    let pass = 0, failed = 0, retried = 0;
    const kinds = {};
    for (const r of byCase.values()) {
      if (r.pass) pass++; else failed++;
      if ((r.attempts ?? 1) > 1) retried++;
      for (const k of new Set((r.attemptOutcomes || []).slice(0, -1).map((o) => String(o).split(":")[0]))) kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const missing = declared.filter((n) => !byCase.has(n));
    if (missing.length) { console.error(`${name} ${mode}: missing results for: ${missing.join(", ")}`); failed += missing.length; }
    const parts = Object.entries(kinds).map(([k, v]) => `${k} ${v}`);
    fs.appendFileSync(table, [name, mode, pass, failed, 0, parts.length ? `${retried} (${parts.join(", ")})` : `${retried}`].join("\t") + "\n");
    process.exit(failed ? 1 : 0);
  ' "$mode" "$HERE/$script" "$OUT/scenarios/$name.$mode.jsonl" "$want" "$TABLE" "$name" || fail "$mode $script: not every case passed"
}

# scenario_parts <mode> <script> <cases|all>: sets SHARED, FRESH and OWN (split_cases) for the script and mode.
scenario_parts() {
  local parts
  parts="$(split_cases "$1" "$2" "$3")" || fail "$2: bad case list $3"
  SHARED="$(echo "$parts" | sed -n 1p)"
  FRESH="$(echo "$parts" | sed -n 2p)"
  OWN="$(echo "$parts" | sed -n 3p)"
}

# mode_game <mode> <smoke-only> <script cases>... : steps 6 and 7 (and the quick mode's game). One game of the mode
# serves, in this order, the phase 4 and 5 scripts' shared cases (<script cases> pairs whose script is one of
# SCENARIO_SCRIPTS, combat_scenario.mjs included), the turret smoke (every turret, or --only=<smoke-only>), then the phase 3
# cases (the other pairs); after it has quit, the cases that need a fresh game process, then those that launch games of
# their own, each through the script's command line without --port. The table gets one row per script and mode.
mode_game() {
  local mode="$1" only="$2"
  shift 2
  local -a scen=() p3=()
  while [ $# -ge 2 ]; do
    case " $PHASE3_SCRIPTS " in *" $1 "*) p3+=("$1" "$2") ;; *) scen+=("$1" "$2") ;; esac
    shift 2
  done
  if [ "$mode" = standalone ]; then launch_game "$MODS_SA" "-AmcStandalone"; else launch_game "$MODS_CE"; fi
  local i
  for ((i = 0; i < ${#scen[@]}; i += 2)); do
    scenario_parts "$mode" "${scen[i]}" "${scen[i+1]}"
    [ -z "$SHARED" ] || run_script "$mode" "${scen[i]}" "$SHARED" attach shared
  done
  if [ "$only" = all ]; then smoke "$mode" "$OUT/smoke.$mode.jsonl"; else smoke "$mode" "$OUT/smoke.$mode.jsonl" "--only=$only"; fi
  [ ${#p3[@]} = 0 ] || run_phase3 "$mode" "${p3[@]}"
  quit_game
  for ((i = 0; i < ${#scen[@]}; i += 2)); do
    scenario_parts "$mode" "${scen[i]}" "${scen[i+1]}"
    [ -z "$FRESH" ] || run_script "$mode" "${scen[i]}" "$FRESH" own fresh
    [ -z "$OWN" ] || run_script "$mode" "${scen[i]}" "$OWN" own own
  done
  for ((i = 0; i < ${#scen[@]}; i += 2)); do script_row "$mode" "${scen[i]}" "${scen[i+1]}"; done
  for ((i = 0; i < ${#p3[@]}; i += 2)); do tally_cases "$mode" "${p3[i]}"; done
}

# full_pairs <mode>: the <script cases> pairs of the full gate for the mode: every phase 4 and 5 script with `all`,
# then the phase 3 cases.
full_pairs() {
  local s
  for s in $SCENARIO_SCRIPTS; do printf '%s all ' "$s"; done
  for s in $PHASE3_SCRIPTS; do
    local l
    l="$(phase3_cases "$1" "$s")"
    [ -z "$l" ] || printf '%s %s ' "$s" "$l"
  done
}

# quick_pairs <areas>: the <script cases> pairs of the named areas (QUICK_AREAS; `full` resolved), one pair per script,
# the scripts in the full gate's order, lines of one script added up.
quick_pairs() {
  local s all lines l
  for s in $SCENARIO_SCRIPTS $PHASE3_SCRIPTS; do
    all=""
    lines="$(echo "$QUICK_AREAS" | awk -v areas=" $* " -v s="$s" 'index(areas, " " $1 " ") && $2 == s { print $3 }')"
    for l in $lines; do
      if [ "$l" = full ]; then
        case " $PHASE3_SCRIPTS " in *" $s "*) l="$(phase3_cases standalone "$s")" ;; *) l=all ;; esac
      fi
      if [ "$l" = all ] || [ "$all" = all ]; then all=all; else all="${all:+$all,}$l"; fi
    done
    [ -z "$all" ] || printf '%s %s ' "$s" "$all"
  done
}

# ce_keys: two lines, "ce <key>" and "matrices <key>": reuse_keys.mjs over every file the skippable steps load or read.
ce_keys() { node "$HERE/reuse_keys.mjs"; }

MODE_LABEL="full"
[ -z "$QUICK" ] || MODE_LABEL="quick ($QUICK)"
[ "$REUSE_CE" = 0 ] || MODE_LABEL="full, --reuse-ce"
echo "AMC $(git -C "$AMC" rev-parse --short HEAD) ($(git -C "$AMC" rev-parse --abbrev-ref HEAD)), RimTestHarness $(git -C "$RTH" rev-parse --short HEAD) ($(git -C "$RTH" rev-parse --abbrev-ref HEAD)); $MODE_LABEL; outputs: $OUT"

step "0. CE payload pinned; Assemblies/, Patches/ and Common/Defs as phase 4 allows"
(cd "$AMC" && shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256) \
  || fail "the CE payload differs from the pinned hash (DevTools/dualmode/baseline/ce_payload.sha256)"
git -C "$AMC" diff --quiet "$BASE_COMMIT" -- Assemblies Patches \
  || fail "Assemblies/ or Patches/ differ from $BASE_COMMIT: $(git -C "$AMC" diff --stat "$BASE_COMMIT" -- Assemblies Patches | tail -n 1)"
# Items_FCS.xml (phase 4) and the three rounds' files (phase 5 Task 13, question 3: Bullet_20x138mm_AP,
# Bullet_150mmKC36_APHE and Bullet_203mmSKC34_APHE made BulletCE, so that they deal damage with CE too).
DEFS_ALLOWED="Common/Defs/Ammo/150mmKC36.xml Common/Defs/Ammo/203mmSKC34.xml Common/Defs/Ammo/20x138mm.xml Common/Defs/ThingDefs_Items/Items_FCS.xml"
defs_changed="$(git -C "$AMC" diff --name-only "$BASE_COMMIT" -- Common/Defs)"
[ "$(echo $defs_changed)" = "$DEFS_ALLOWED" ] \
  || fail "under Common/Defs only $DEFS_ALLOWED may differ from $BASE_COMMIT; differing: ${defs_changed:-nothing}"
# `git diff` against a commit does not see an untracked file, which the game would load all the same; nor a git-ignored
# .xml file (the ignored *.xml.bak files there are not loaded).
untracked="$(git -C "$AMC" status --porcelain --untracked-files=all -- Common/Defs Patches)"
[ -z "$untracked" ] || fail "untracked or uncommitted files under Common/Defs or Patches/: $(echo "$untracked" | paste -sd, -)"
ignored_xml="$(git -C "$AMC" ls-files --others --ignored --exclude-standard -- Common/Defs Patches | grep -i '\.xml$' || true)"
[ -z "$ignored_xml" ] || fail "git-ignored .xml files under Common/Defs or Patches/ (the game loads them): $(echo "$ignored_xml" | paste -sd, -)"
# Every case of combat_scenario.mjs belongs to exactly one quick area, its own (the case's `area`), so no case is run by
# the full gate only; a quick line names no case the script does not have (phase 5 Task 20).
node --input-type=module -e '
  import { pathToFileURL } from "node:url";
  // The script path is not the first argument (the scenario scripts run their command line when argv[1] is them).
  const [block, scriptPath] = process.argv.slice(1);
  const { CASES } = await import(pathToFileURL(scriptPath).href);
  const listed = {};
  for (const l of block.split("\n")) { const p = l.trim().split(/\s+/); if (p[1] === "combat_scenario.mjs") for (const c of p[2].split(",")) (listed[c] ??= []).push(p[0]); }
  const bad = [];
  for (const [n, c] of Object.entries(CASES)) if (!listed[n] || listed[n].length !== 1 || listed[n][0] !== c.area) bad.push(`${n} (area ${c.area}; quick lines: ${listed[n]?.join(" ") || "none"})`);
  for (const n of Object.keys(listed)) if (!CASES[n]) bad.push(`${n} (in QUICK_AREAS, not a case of the script)`);
  if (bad.length) { console.error(`combat_scenario.mjs cases and QUICK_AREAS disagree: ${bad.join("; ")}`); process.exit(1); }
  console.log(`combat_scenario.mjs: all ${Object.keys(CASES).length} cases in their quick areas`);
' "$QUICK_AREAS" "$HERE/combat_scenario.mjs" || fail "every case of combat_scenario.mjs must be in QUICK_AREAS once, under its own area"
echo "step 0: no game running; CE payload OK; Assemblies/ and Patches/ unchanged; Common/Defs: only Items_FCS.xml and the three rounds' files; no untracked file under Common/Defs or Patches/; quick areas cover every combat case"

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

# The keys of this run's inputs (after the build, which leaves Assemblies/ and Payload/ as committed).
KEYS="$(ce_keys)"
CE_KEY="$(echo "$KEYS" | awk '$1=="ce" { print $2 }')"
MATRICES_KEY="$(echo "$KEYS" | awk '$1=="matrices" { print $2 }')"
echo "$KEYS" >"$OUT/keys.txt"
SKIP_CE=0
SKIP_MATRICES=0
if [ "$REUSE_CE" = 1 ]; then
  if [ ! -f "$KEY_FILE" ]; then
    echo "--reuse-ce: no key of a full green run ($KEY_FILE is missing): running every step"
  else
    last_ce="$(awk '$1=="ce" { print $2 }' "$KEY_FILE")"
    last_matrices="$(awk '$1=="matrices" { print $2 }' "$KEY_FILE")"
    if [ "$last_ce" = "$CE_KEY" ]; then
      SKIP_CE=1
      echo "--reuse-ce: CE key $CE_KEY equals the last full green run's ($(grep '^run ' "$KEY_FILE" | cut -d' ' -f2-)): the CE steps are skipped"
    else
      echo "--reuse-ce: CE key $CE_KEY differs from the last full green run's ${last_ce:-(none)}: the CE steps run"
    fi
    if [ "$last_matrices" = "$MATRICES_KEY" ]; then
      SKIP_MATRICES=1
      echo "--reuse-ce: matrices key $MATRICES_KEY equals the last full green run's: the matrices are skipped"
    else
      echo "--reuse-ce: matrices key $MATRICES_KEY differs from the last full green run's ${last_matrices:-(none)} (the Standalone payload or Standalone/ changed, or a CE input): the matrices run"
    fi
  fi
fi

if [ -n "$QUICK" ]; then
  step "3. ranges, Standalone mode"
  wait_no_game
  node "$HERE/ranges.mjs" --mode=standalone
  # shellcheck disable=SC2046
  PAIRS="$(quick_pairs $QUICK)"
  for area in $QUICK; do
    # shellcheck disable=SC2086
    [ -n "$(quick_pairs $area)" ] || echo "area $area has no cases: the common part and the quick smoke only"
  done
  step "4. one Standalone game: the quick turret smoke (one turret of each kind) and the cases of: $QUICK"
  # shellcheck disable=SC2086
  mode_game standalone "$QUICK_SMOKE_TURRETS" $PAIRS
  step_end
  print_table
  print_steps
  echo
  echo "outputs: $OUT"
  echo "duration: $(( ($(date +%s) - STARTED) / 60 )) min"
  echo "PHASE 5 QUICK GREEN ($(echo "$QUICK" | tr ' ' ','))"
  exit 0
fi

step "3. ranges, both modes"
wait_no_game
node "$HERE/ranges.mjs" --mode=standalone
if [ "$SKIP_CE" = 1 ]; then echo "CE ranges: skipped (--reuse-ce)"; SKIPPED_STEPS="$SKIPPED_STEPS; 3. CE ranges"; else
  wait_no_game
  node "$HERE/ranges.mjs" --mode=ce
fi
echo "step 3: ranges up to date"

# One control cache for every matrix of this run (each control configuration launched once): the phase 1 and phase 5
# matrices and the CE regression by option, the broken-payload and stale-assembly checks (which run the runner
# themselves) through the runner's environment variable.
CONTROL_CACHE="$OUT/control-cache"
if [ "$SKIP_MATRICES" = 1 ]; then
  skip_step "4. load matrices, def parity, trader values"
  skip_step "5. CE regression, broken payload, stale assembly"
else
  step "4. load matrices, def parity, trader values"
  wait_no_game
  (cd "$RTH/runner" && node runner.js matrix "$HERE/phase1.matrix.json" --out="$OUT/phase1.report.json" --control-cache="$CONTROL_CACHE")
  matrix_row phase1.matrix "$OUT/phase1.report.json"
  (cd "$RTH/runner" && node runner.js matrix "$HERE/phase5.matrix.json" --out="$OUT/phase5.report.json" --control-cache="$CONTROL_CACHE")
  matrix_row phase5.matrix "$OUT/phase5.report.json"
  node "$HERE/def_parity.mjs" "$OUT/phase5.report.json" --ce=ce-right-order --standalone=standalone-load --ignore="$HERE/parity.ignore.json"
  node "$HERE/def_parity.mjs" "$OUT/phase5.report.json" --ce=ce-right-order --standalone=standalone-reload --ignore="$HERE/parity.ignore.json"
  node "$HERE/def_parity.mjs" "$OUT/phase5.report.json" --ce=ce-trader --standalone=standalone-trader --ignore="$HERE/parity.ignore.json"
  node "$HERE/trader_values_check.mjs"
  echo "step 4: phase 1 matrix, phase 5 matrix, def parity (load, reload, trader), trader values OK"

  step "5. CE regression, broken payload, stale assembly"
  (cd "$RTH/runner" && node runner.js matrix "$HERE/ce_regression.matrix.json" --out="$OUT/ce_regression.after.json" --control-cache="$CONTROL_CACHE")
  node "$HERE/compare_reports.mjs" "$HERE/baseline/ce_regression.report.json" "$OUT/ce_regression.after.json" --case=ce-right-order --ignore=mode,info,modClass
  RIMTEST_CONTROL_CACHE="$CONTROL_CACHE" node "$HERE/broken_payload_check.mjs"
  RIMTEST_CONTROL_CACHE="$CONTROL_CACHE" node "$HERE/stale_assembly_check.mjs"
  echo "step 5: CE regression, broken payload, stale assembly OK"
fi

step "6. one Standalone game: phase 4 scripts, turret smoke (56/56), phase 3 scenarios; then settings, step-throws"
# shellcheck disable=SC2046
mode_game standalone all $(full_pairs standalone)
echo "step 6: Standalone mode passes"

if [ "$SKIP_CE" = 1 ]; then
  skip_step "7. one CE game: phase 4 scripts, turret smoke, phase 3 scenarios; then settings"
  skip_step "8. CE scenario regression"
else
  step "7. one CE game: phase 4 scripts, turret smoke (failures must be known), phase 3 scenarios; then settings"
  # shellcheck disable=SC2046
  mode_game ce all $(full_pairs ce)
  echo "step 7: CE mode passes"

  step "8. CE scenario regression"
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
  n_tol=0
  if [ "$cmp_ec" != 0 ]; then
    [ "$cmp_ec" = 1 ] || fail "compare_scenarios exit $cmp_ec"
    # Known flaky checks: open_top front and rear (docs/TODO.md 1 and 2) and open_top seat (docs/TODO.md 4: a
    # probabilistic case whose baseline is a failure, which passes now and then) failing with a result that differs from
    # the baseline ("pass ... -> ..., exit ... -> ..."). Any other failed check fails the gate, including a missing case,
    # and so do all three known-flaky checks flipping in one run. Two at once are still chance (front fails about 1 run
    # in 3 and seat passes about 1 in 5, each on its own: about 1 run in 15 has both, and the first full run after a cap
    # of one was tried had exactly that); all three at once are about 1 run in 200 and say the gun shield changed.
    flaky_re='^FAIL open_top (front|rear|seat): pass (true|false) -> (true|false), exit [0-9]+ -> [0-9]+$'
    other="$(grep '^FAIL ' "$OUT/scenarios.compare.txt" | grep -Ev "$flaky_re" || true)"
    [ -z "$other" ] || fail "scenario regression: $other"
    grep -q '^FAIL ' "$OUT/scenarios.compare.txt" || fail "compare_scenarios exit 1 without a FAIL line"
    tolerated="$(grep '^FAIL ' "$OUT/scenarios.compare.txt" | cut -d: -f1 | sed 's/^FAIL //' | paste -sd, -)"
    n_tol="$(grep -c '^FAIL ' "$OUT/scenarios.compare.txt" || true)"
    [ "$n_tol" -le 2 ] || fail "scenario regression: $n_tol known-flaky checks flipped in one run ($tolerated); at most two are tolerated"
    echo "known flaky (not failing the gate; docs/TODO.md 1, 2, 4): $tolerated"
  fi
  # Table row: checks, not cases; a tolerated flip of a known-flaky check is counted under "retried" (it is neither a
  # pass nor a gate failure; the scenario runner itself retries setup errors, up to 3 attempts).
  table_row "ce_scenario_regression (checks; retried = known-flaky flips)" ce "$n_ok" "$(( ${n_failed:-0} - n_tol ))" 0 "$n_tol"
  echo "step 8: $checks_line"
fi

step "9. harness tests: object_commands, action_commands (both modes each)"
for t in object_commands action_commands; do
  wait_no_game
  t_ec=0
  (cd "$RTH/runner" && node "tests/$t.mjs") >"$OUT/harness.$t.txt" 2>&1 || t_ec=$?
  tail -n 5 "$OUT/harness.$t.txt"
  if [ "$t_ec" = 0 ]; then table_row "harness $t" both 1 0 0 0; else table_row "harness $t" both 0 1 0 0; fi
  [ "$t_ec" = 0 ] || fail "harness test $t.mjs: exit $t_ec (output: $OUT/harness.$t.txt)"
done
echo "step 9: harness tests pass"
step_end

print_table
print_steps
echo
echo "outputs: $OUT"
echo "duration: $(( ($(date +%s) - STARTED) / 60 )) min"
if [ "$SKIP_CE" = 1 ] || [ "$SKIP_MATRICES" = 1 ]; then
  echo "skipped steps (--reuse-ce): ${SKIPPED_STEPS#; }"
  echo "PHASE 5 GREEN (CE steps reused from $(awk '$1=="ce" { print $2 }' "$KEY_FILE"))"
else
  # Every step ran: this run's keys become the ones --reuse-ce compares with, unless an input changed during the run.
  if [ "$(ce_keys)" = "$KEYS" ]; then
    mkdir -p "$(dirname "$KEY_FILE")"
    { echo "$KEYS"; echo "run $(date -u +%Y-%m-%dT%H:%M:%SZ) AMC $(git -C "$AMC" rev-parse --short HEAD) RimTestHarness $(git -C "$RTH" rev-parse --short HEAD) $OUT"; } >"$KEY_FILE"
    echo "keys written to $KEY_FILE: ce $CE_KEY, matrices $MATRICES_KEY"
  else
    echo "an input of the keys changed during the run: $KEY_FILE not written"
  fi
  echo "PHASE 5 GREEN"
fi
