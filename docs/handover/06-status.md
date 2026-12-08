# 06. Status on 2026-12-08

## Repositories

| Repository | Branch | Head | Against its remote |
|---|---|---|---|
| AMC | `vanilla-wip` | this folder's commits, on top of `0e0dae7` (phase 5's last commit) | pushed: equal to `origin/vanilla-wip` |
| AMC | `testing` | `1dde9c4` (phase 5 plus this folder's first commit) | not pushed: 222 commits ahead of `origin/testing` |
| RimTestHarness | `main` | `77d1fca` | not pushed: 37 commits ahead of `origin/main` |

- On 2026-12-08 the owner had AMC pushed to a new remote branch, `vanilla-wip`, and made a local branch of that name.
  `origin/testing` was left as it was. The harness has not been pushed, and the AMC test scripts need the harness's
  unpushed commits. Run `git branch -vv` in both repositories to see where each branch stands now. Any further push
  waits for the owner to ask.
- The phase 5 feature branches were merged by fast-forward and deleted on 2026-12-08.
- The handover folder (`docs/handover/`) was written after the merge and is committed.
- Ask the owner which AMC branch the next phase's feature branch is cut from: `vanilla-wip` or `testing`. Earlier
  phases used `testing`.
- The harness has a branch `fix/headless-autosave-stall` that is not part of this work. Leave it alone.
- The owner also commits to AMC themself (def and texture work). Expect commits you did not make.

## Phases

| Phase | What it built | State |
|---|---|---|
| 1 | Cross-platform build, the loader, the payload folder, a clean refusal for a wrong load order | merged 2026-12-04 |
| 2 | Source split, kernel skeleton, XML translation, stand-in defs; every def loads with 0 errors and every turret fires without CE | merged 2026-12-04 |
| 3 | The ammo loop without CE: reloading by colonists, ammo switching, autoloaders, recipes, the fabricator | merged 2026-12-05 |
| 4 | AMC's shared features on the kernel (fire modes, FCS, spray discipline, preserve ammo, cook-off, effects, settings) | merged 2026-12-06 |
| 5 | A faster test base, then the combat model without CE: flight, accuracy, traverse, damage, explosions, fragments, airburst, indirect fire, guided rounds, gun shield, casings, ammo that burns | merged 2026-12-08 |
| 6 | Cross-map shelling | not planned yet |
| 7 | Remainder and release | not planned yet |

Phase 5's last full gate run was green on tree `73f379e`; the commit after it changed documents only.

## What a player has today

- With CE: AMC as before, plus the four approved changes ([01-goal-and-owner-decisions.md](01-goal-and-owner-decisions.md)).
- Without CE, with the developer switch: all 56 turrets load, reload, fire and deal damage with AMC's own combat
  model. Not there yet: cross-map shelling (phase 6) and close-in interception (the two CIWS guns act as ordinary
  guns; phase 7, TODO 56).
- Without CE and without the switch: the mod refuses to load. That is on purpose until phase 7.

## Where the records are

| Record | Where |
|---|---|
| Design, with a dated decisions log at its end | `docs/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md` |
| Plan and "Outcome" of each phase | `docs/superpowers/plans/2026-12-04-dual-mode-phase1-loader.md` to `2026-12-06-dual-mode-phase5-combat-model.md` |
| Research per phase (CE's behaviour described without code, AMC inventories, vanilla hook points) | `docs/superpowers/research/` |
| One-off comparison with CE, phase 5 | `docs/parity/phase5-combat.md` |
| Parked problems, 145 entries numbered up to 146 | `docs/TODO.md` |
| Placeholder textures still to draw (17) | `DevTools/placeholders/placeholders.txt` |

Phase 5's Outcome is the one to read before phase 6. Its sections: final gate runs; what was built; the owner's
eleven questions and what they changed; what the plan got wrong; differences from CE that remain; open questions
O1 to O16; not built; decisions made on the owner's behalf; pinned numbers; the test base; a play checklist of what
no test has seen.

## What is not verified

- The mod has not been played by a person without CE beyond what the owner did on their own. The tests run headless:
  nothing is drawn and no sound is heard. Phase 5's Outcome ends with a play checklist for the owner.
- Phase 5's final tree has one fully green gate run, not the two that were planned.
- The phase 1 gate's last run failed at its last step on the known flaky checks
  ([05-testing-and-gates.md](05-testing-and-gates.md)).
- Two small edits to test files were made after phase 5's last review and no reviewer saw them (commits `1d5344a`
  and `73f379e`).
- Windows: `Source/AbsolutelyMoreCannons/Build.bat` has not been run by this work.
