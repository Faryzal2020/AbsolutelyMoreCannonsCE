# 05. Testing and the gates

Read the test standard in [02-working-rules.md](02-working-rules.md) first. It decides what may fail a test.

## The gates

| Script | State | Notes |
|---|---|---|
| `DevTools/dualmode/run_phase5.sh` | live, the main gate | Runs every check of phases 2 to 5 |
| `DevTools/dualmode/run_phase1.sh` | live | Loader, load order, CE regression; see "Known flaky checks" |
| `run_phase2.sh`, `run_phase3.sh`, `run_phase4.sh` | retired stubs | Each only says which gate replaced it |

```bash
bash DevTools/dualmode/run_phase5.sh <fresh empty out dir> [--quick=<area>[,<area>]] [--reuse-ce]
```

- **Full run:** 26 to 28 minutes on a quiet machine. Prints `PHASE 5 GREEN`. It ends with a table of cases per script
  and mode and the minutes per step.
- **Quick run** (`--quick=`): without CE only, a few minutes. Areas: `flight accuracy traverse damage explosions
  fragments indirect guided shield casings ammo phase3 phase4`. A subagent runs the quick gate for its own area plus
  `phase3` and `phase4` before it hands back. Only the orchestrator runs the full gate.
- Last full green run: 2026-12-08, tree `73f379e`, 27 minutes. Without CE / with CE: all 56 turrets fire / 56; modes
  12 / 10; targeting 22 / 19; features 22 / 22; combat 78 / 57; fire 3 / 1; reload 13 / 9; autoloader 13 / 8;
  crafting 3 / 2; fabricator 4 / 3.

A phase 6 gate will be needed. The pattern so far: each phase's gate replaced the previous one and kept its checks.

## The scenario scripts (`DevTools/dualmode/`)

| Script | Covers |
|---|---|
| `turret_smoke.mjs` | Every turret fires at least one shot |
| `standalone_fire.mjs`, `reload_scenario.mjs`, `autoloader_scenario.mjs`, `crafting_scenario.mjs`, `fabricator_scenario.mjs` | The ammo loop (phase 3) |
| `modes_scenario.mjs`, `targeting_scenario.mjs`, `feature_scenario.mjs` | Shared features (phase 4) |
| `combat_scenario.mjs` | The combat model (phase 5); its header has a "How to add a case" note |
| `parity_report.mjs` | The one-off CE comparison; writes `docs/parity/phase5-combat.md`; not part of the gate |
| `def_parity.mjs`, `trader_values_check.mjs`, the `*.matrix.json` files | Loading, def counts, pinned numbers |

Cases start from two prepared ranges, `flat` and `colony` (`ranges.mjs`, cached). A case uses fixed coordinates on a
range, spawns hostiles of a named faction, and takes gunners from the range's colonists. The ranges rebuild by
themselves when a file they depend on changes.

In `combat_scenario.mjs`: `det()` marks a number compared exactly, `par()` a statistic that is only recorded for the
parity report, and `sized(full, gate)` gives a case its small gate size and its large parity size.

## Known flaky checks

All three are old CE-mode gun-shield checks from before this project (`DevTools/open_top_scenario.mjs`):

- `open_top front` fails about 1 run in 3 (TODO 1): the gunner dies before any round reaches the shield.
- `open_top rear` sometimes fails near the map edge (TODO 2).
- `open_top seat` has a failing baseline and passes about 1 run in 5 (TODO 4).

`run_phase5.sh` tolerates up to two of them flipping in one run and fails on all three (TODO 144).
**`run_phase1.sh` has no tolerance**: it fails on them in about 4 runs of 10, and it deletes its outputs. If it
fails only at its scenario step on these checks, that is the known flake. Making the three checks sound is the real
cure and is parked.

One more: with CE, a large run of `flight-own-turret` once logged CE's own "hunkering without suppression" error
(TODO 143). CE's own suppression error on a fragment kill is TODO 35; the gate retries it up to twice.

## Test means

- The harness can make a method throw for its next n calls (`fault_inject`, `fault_status`). Shipped code must never
  gain a test hook; put test means in the harness.
- A harness round launched with no launcher that hits a pawn logs a grammar error (TODO 146). Give such a round a
  launcher, or keep pawns off its target cell.
- A harness launch with every hit flag set does not behave like a pawn's shot. A case about being shot at needs real
  pawn fire.
- Fleck-event recording caps at 5000 events a run.
- The casing cases need the turret in the camera's view.
