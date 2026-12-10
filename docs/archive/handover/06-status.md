# 06. Status on 2026-12-08

## Repositories

| Repository | Branch | Head | Against its remote |
|---|---|---|---|
| AMC | `vanilla-wip` | active dual-mode working branch (phases 1–5 + O1–O16 fixes + Windows `Build.bat` fix) | local commits ahead until owner asks to push |
| AMC | `testing` | reserved for the stable working build | leave untouched until merged |
| RimTestHarness | `main` | `77d1fca` | synced with `origin/main` |

- On 2026-12-08 the owner pushed `vanilla-wip` for AMC and `main` for RimTestHarness from Mac and designated `vanilla-wip` as the active development branch on Windows (`testing` is only for the stable working build). Any push waits for the owner to ask.
- The phase 5 feature branches were merged by fast-forward and deleted on 2026-12-08.
- The handover folder (`docs/archive/handover/`) was written after the merge and is committed.
- Cut future phase feature branches from `vanilla-wip` (or work on `vanilla-wip` per owner direction).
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
| 6 | Cross-map shelling | merged locally into `vanilla-wip` (`d2b16a1`) |
| 7 | Remainder & CIWS (skipping `About.xml` / Workshop text per owner) | built & `PHASE 7 GREEN` on `feature/dual-mode-phase7` |
| 8 | Other-mod compatibility testing | next |

Phase 6's full cross-platform gate (`node DevTools/dualmode/run_phase6.mjs`) printed `PHASE 6 GREEN` on `feature/dual-mode-phase6` (CE payload SHA-256 `73f0b771...` unchanged; 8/8 shelling scenarios passed in both CE and Standalone).

## What a player has today

- With CE: AMC as before, plus the four approved fixes and gated `-AmcDevBridge` (`DevAgentBridge` no longer runs unless launched with `-AmcDevBridge`; new pinned CE payload SHA-256 `324946ef...`).
- Without CE (no launch switch needed): all 56 turrets load, reload, fire, deal damage, conduct cross-map shelling, and run simplified CIWS interception (`20mmM61Vulcan`, `30mmMGAU8Avenger`) against hostile overhead shells and hostile drop pods / skyfallers with `CompVerbDisabler` toggle persistence and ground-target fallback.
- Still left for owner manual work before Workshop release: live gameplay testing & adjustments, drawing the 19 placeholder icons (`DevTools/placeholders/placeholders.txt`), and updating `About/About.xml` / Workshop description when ready for upload.

## Where the records are

| Record | Where |
|---|---|
| Design, with a dated decisions log at its end | `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md` |
| Plan and "Outcome" of each phase | `docs/archive/superpowers/plans/2026-12-04-dual-mode-phase1-loader.md` to `2026-12-08-dual-mode-phase6-cross-map-shelling.md` |
| Research per phase (CE's behaviour described without code, AMC inventories, vanilla hook points) | `docs/archive/superpowers/research/` |
| One-off comparisons with CE, phases 5 & 6 | `docs/parity/phase5-combat.md`, `docs/parity/phase6-shelling.md` |
| Known issues and mode differences | `docs/KNOWN_ISSUES.md` |
| Pending problems (86 entries) | `docs/TODO.md` |
| Completed problems (44 entries) | `docs/archive/TODO-done.md` |
| Owner-settled problems (15 entries) | `docs/archive/TODO-settled.md` |
| Placeholder textures still to draw (19) | `DevTools/placeholders/placeholders.txt` |

Phase 6's Outcome and `docs/parity/phase6-shelling.md` hold the latest live checks, known differences from CE, and visual/audio play-test checklist.

## What is not verified

- The mod has not been played by a person without CE beyond headless automated checks and what the owner tested earlier. The Phase 6 Outcome includes a visual/audio play-test checklist (world range ring, world health bars, confirmation dialogs, counter-battery/raid letters, 19 placeholder icons).
- Windows `Source/AbsolutelyMoreCannons/Build.bat` and cross-platform `DevTools/dualmode/run_phase6.mjs` are both verified passing on Windows as of 2026-12-08.
