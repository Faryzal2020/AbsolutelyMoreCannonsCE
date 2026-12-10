# 10. Lessons from phases 1 to 5

Each cost time once. They are grouped by where they bite.

## About the owner's wishes

- **Do not chase statistics.** Phase 5 began with pass or fail bands against CE's numbers at 100 to 300 shots. Chance
  failures each cost about an hour of fix rounds, until the owner said: a failure is an error or a mechanic that does
  not work. Write small functional checks and one comparison report ([02-working-rules.md](02-working-rules.md)).
- **Say plainly when a default answer reaches further than it looks.** The owner approved "the spread reduction acts
  in both modes"; the result changed the behaviour of every turret with an FCS item or a spread reduction of its own with CE at
  default settings. It was within the
  answer, and it was still reported as its own question (O14).
- **The owner does not want CE's oddities reproduced, only its stats.** Where CE's behaviour looked like a defect,
  the kernel did the sensible thing and the difference was reported.

## About CE and the two modes

- **Measure CE before building.** Two of phase 5's briefs contradicted what CE does (a visibility term on indirect
  fire; cook-off rounds that fly). Both were caught by measuring CE first.
- **A defect found in CE mode is usually AMC's own CE-side code, not CE.** Find out which before you report it. One
  early claim of this kind had to be corrected.
- **A change in `Shared/` can change the CE build even when its CE branch is untouched.** Check the hash after every
  build.
- **CE aims above cover.** A pawn's aimed shot reaches an open-top gunner far more often with CE than a vanilla shot
  does. Compare like with like: real pawn fire in both modes.

## About tests

- **A test launch is not a pawn's shot.** A harness-launched round with every hit flag set behaves differently from
  a shot a pawn fires. Use real fire where the case is about being shot at.
- **A fix can break an old test's assumptions.** After phase 5's fix round made a shot at a ground cell hit what
  stands there, an old case's control round began to hit a leftover target, one run in a few. When you change a
  rule, look for cases that relied on the old one.
- **A cap on flaky checks is itself a check.** A cap of one tolerated flip failed a sound build on its first run.
  Work out the chance before adding a rule like that.
- **Run the older areas too.** Two phase 5 tasks ran without a closing gate and broke a phase 3 case. A subagent's
  quick gate includes `phase3` and `phase4` besides its own area.
- **A failure is understood, never retried away.** A setup error may be retried; a failed check needs its cause.
- **Wildlife and wandering colonists ruin fixed layouts.** The shared firing loop sweeps wildlife and replaces a
  target that strayed or went down. Range colonists are saved standing on their listed cells.
- **Vanilla re-targets on its own schedule** (a hash-interval tick), so a "ticks until it fires" number can vary by
  a tick or two for no fault of the mod.
- **Recorded references are kept as measured.** Never edit one by hand.

## About orchestration

- **Keep the ledger current.** Context was lost and rebuilt several times in phase 5. The ledger and `git log` were
  what made resuming possible.
- **One writer at a time** to the working tree, the DLLs and the game.
- **A reviewer's premise can be wrong.** One Important finding rested on a misreading; the re-reviewer confirmed it.
  Check a finding against the code before spending a fix round on it.
- **Do not let a subagent launder a refusal.** One was denied permission to re-record a CE reference and asked the
  orchestrator to do it. The right move was to tell the owner, who then said yes.
- **Do not claim a cause you have not shown.** A gate failure was called "not chance" and turned out to be pure
  chance (it fails about 1 run in 270).
- **Subagents leave watchers behind.** After each hand-back, look for wait loops and `tail -f` processes, and for a
  game still running.
- **One fix round at the end.** A second round after the whole-branch review costs more than it finds. Decide the
  leftovers, write them down, and report them.
- **Disk fills up.** Harness run folders reached 80 GB. Ask before clearing them.
