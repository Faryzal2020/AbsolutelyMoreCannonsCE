#!/usr/bin/env bash
# Usage: run_scenarios.sh <out.jsonl>
# Launches Core, Harmony, CE, AMC, Harness to `playing` on port 18620, runs the AMC scenario scripts, appends
# one JSON line per run to <out.jsonl>, then quits the game. A scenario's non-zero exit does not abort.
set -u
OUT="${1:?usage: run_scenarios.sh <out.jsonl>}"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 1
AMC="$(cd "$HERE/../.." && pwd)" || exit 1
# Used in rm -rf below: stop here if the harness is not next to this mod.
RTH="$(cd "$AMC/../RimTestHarness" && pwd)" || { echo "RimTestHarness not found next to $AMC" >&2; exit 1; }
PORT=18620
SAVE="$RTH/runner/runs/amc_scenarios"
MODS="ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness"

if pgrep -f "RimWorld.app/Contents/MacOS/RimWorld" >/dev/null; then
  echo "a RimWorld instance is already running; waiting for it to exit" >&2
  while pgrep -f "RimWorld.app/Contents/MacOS/RimWorld" >/dev/null; do sleep 5; done
fi

cleanup() { (cd "$RTH/runner" && node runner.js quit --savedata="$SAVE" >/dev/null 2>&1 || node runner.js stop --savedata="$SAVE" >/dev/null 2>&1); }
trap cleanup EXIT

: > "$OUT"
rm -rf "$SAVE"
(cd "$RTH/runner" && node runner.js launch --mods="$MODS" --port="$PORT" --savedata="$SAVE") || { echo "launch failed" >&2; exit 1; }

# wrap <scenario-json-prefix> <exit> <stdout-file>: print one wrapped JSON line
wrap() {
  node -e '
    const fs = require("fs");
    const [prefix, exit, file] = process.argv.slice(1);
    let result = null;
    for (const l of fs.readFileSync(file, "utf8").split("\n").reverse()) {
      const t = l.trim();
      if (!t.startsWith("{")) continue;
      try { result = JSON.parse(t); break; } catch {}
    }
    console.log(JSON.stringify({ ...JSON.parse(prefix), exit: Number(exit), result }));
  ' "$1" "$2" "$3"
}

TMP="$(mktemp)"
for run in 1 2 3; do
  attempts=0
  while :; do
    attempts=$((attempts + 1))
    : > "$TMP"
    node "$AMC/DevTools/firing_accuracy.mjs" --port=$PORT --turret=Turret_152mmMsta_indirect_Base --range=60 --ticks=6000 >"$TMP" 2>>"$TMP.err"
    ec=$?
    # retry (up to 3 attempts) on exit 2, no parseable JSON, or an intermittent run in which the turret never fired
    bad=$(node -e '
      const fs = require("fs");
      for (const l of fs.readFileSync(process.argv[1], "utf8").split("\n").reverse()) {
        const t = l.trim();
        if (!t.startsWith("{")) continue;
        try { const r = JSON.parse(t); console.log(r.shots === 0 ? 1 : 0); process.exit(0); } catch {}
      }
      console.log(1);
    ' "$TMP")
    if { [ "$ec" -ne 2 ] && [ "$bad" = 0 ]; } || [ "$attempts" -ge 3 ]; then break; fi
  done
  wrap "{\"scenario\":\"firing_accuracy\",\"run\":$run,\"attempts\":$attempts}" "$ec" "$TMP" >> "$OUT"
done
for c in seat front rear enclosed; do
  attempts=0
  while :; do
    attempts=$((attempts + 1))
    node "$AMC/DevTools/open_top_scenario.mjs" --port=$PORT --turret=Turret_20mmFlak38_Base --case=$c >"$TMP" 2>>"$TMP.err"
    ec=$?
    # exit 2 = setup error (map-random): retry, up to 3 attempts; exit 0/1 are real results
    if [ "$ec" -ne 2 ] || [ "$attempts" -ge 3 ]; then break; fi
  done
  wrap "{\"scenario\":\"open_top\",\"case\":\"$c\",\"attempts\":$attempts}" "$ec" "$TMP" >> "$OUT"
done
[ -s "$TMP.err" ] && { echo "--- scenario stderr ---" >&2; cat "$TMP.err" >&2; }
rm -f "$TMP" "$TMP.err"
exit 0
