#!/usr/bin/env bash
# Superseded by run_phase4.sh (phase 4 final review, 2026-12-06). phase2.matrix.json is no longer maintained: its
# Standalone pins of 60 Harmony patches (52 barrel animation, 4 accuracy) went stale in phase 4 (61, 54 and 3 since
# Tasks 6, 8 and 9), so this gate would fail by design. run_phase4.sh runs every check this gate made, with
# phase4.matrix.json: the same five load cases with the same probes and pins (only the pins phase 4 moved differ),
# except two probes later phases retired on purpose (dumpBullet's old def, replaced in phase 3 Task 9 by a real BulletCE
# projectile; ammoCategoryWarnings, a warning the code no longer has), and stricter turret-smoke retry rules. The old
# body of this script is in git history (for example `git show c4117db:DevTools/dualmode/run_phase2.sh`).
# Since phase 5 Task 6 run_phase4.sh is superseded in turn, by run_phase5.sh.
echo "run_phase2.sh is superseded by run_phase5.sh (phase2.matrix.json is no longer maintained); run:" >&2
echo "  bash DevTools/dualmode/run_phase5.sh <new empty outDir>" >&2
exit 2
