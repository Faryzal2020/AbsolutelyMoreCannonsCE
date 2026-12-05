#!/usr/bin/env bash
# Superseded by run_phase4.sh (phase 4, 2026-12-05). phase3.matrix.json is no longer maintained: its CE pin of 121
# Harmony patches went stale when phase 4 Task 6 removed the FCS range postfix (120 since), so this gate would fail by
# design. run_phase4.sh runs every step this gate ran, with phase4.matrix.json, plus phase 4's. The old body of this
# script is in git history (for example `git show c4117db:DevTools/dualmode/run_phase3.sh`).
echo "run_phase3.sh is superseded by run_phase4.sh (phase3.matrix.json is no longer maintained); run:" >&2
echo "  bash DevTools/dualmode/run_phase4.sh [outDir]" >&2
exit 2
