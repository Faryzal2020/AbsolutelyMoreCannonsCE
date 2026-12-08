#!/usr/bin/env bash
# Superseded by run_phase5.sh (phase 5 Task 6, 2026-12-06), which runs every check this gate ran, with fewer game
# launches (one game per mode for the smoke and the scenario scripts, one launch per matrix control configuration),
# phase4.matrix.json renamed to phase5.matrix.json. The old body of this script is in git history (for example
# `git show 7b0e6d2:DevTools/dualmode/run_phase4.sh`).
echo "run_phase4.sh is superseded by run_phase5.sh (phase4.matrix.json is now phase5.matrix.json); run:" >&2
echo "  bash DevTools/dualmode/run_phase5.sh <new empty outDir> [--quick=<area>[,<area>...]] [--reuse-ce]" >&2
exit 2
