# Handover: AMC dual-mode work (written 2026-12-08)

> **Archived 2026-12-10.** This handover is historical. It was written while phases 6 and 7 were still to do; both
> were completed afterwards. Current work starts at [docs/TODO.md](../../TODO.md) and
> [docs/implementation_plan.md](../../implementation_plan.md). The phase records are in this archive.

For an AI agent that will orchestrate the rest of this project. It was written by the agent that ran phases 1 to 5.
Everything here was true on 2026-12-08; check the repository before relying on a number.

"Absolutely More Cannons" (AMC) is a RimWorld 1.7 mod of 56 turrets. It was written for Combat Extended (CE). The
project makes one package that runs with CE and without it. Phases 1 to 5 of 7 are built and merged locally. Phases 6
(cross-map shelling) and 7 (remainder and release) are to do.

## Read in this order

| File | What it gives you |
|---|---|
| [01-goal-and-owner-decisions.md](01-goal-and-owner-decisions.md) | What the owner wants, and every decision they have made |
| [02-working-rules.md](02-working-rules.md) | The rules the owner set for how you work (commits, privacy, tests, placeholders) |
| [03-architecture.md](03-architecture.md) | How the package is built: loader, two payloads, the kernel, the invariants |
| [04-environment-and-tools.md](04-environment-and-tools.md) | Where things are on this machine, how to build and launch a game |
| [05-testing-and-gates.md](05-testing-and-gates.md) | The gates, the scenario scripts, the known flaky checks |
| [06-status.md](06-status.md) | What each phase built, the state of both repositories, where the records are |
| [07-remaining-work.md](07-remaining-work.md) | Phase 6, phase 7, and the list for after all phases |
| [08-open-questions.md](08-open-questions.md) | Questions waiting for the owner's answer |
| [09-process.md](09-process.md) | How a phase was run (research, plan, subagent per task, reviews, gates) |
| [10-lessons.md](10-lessons.md) | Mistakes already made, so you do not repeat them |

## The three documents that outrank this folder

1. The design: `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. It is the binding authority.
2. The plan of each phase, in `docs/archive/superpowers/plans/`. Each ends with an "Outcome" section: what was built, the
   differences from CE, the decisions made on the owner's behalf, what no test has seen.
3. `docs/TODO.md`: the pending problems. Completed entries are in `docs/archive/TODO-done.md`; owner-settled
   entries are in `docs/archive/TODO-settled.md`. Item numbers 1 to 146 remain permanent in all three.

If this folder and one of those disagree, they are right and this folder is stale.

## Your first hour

1. Read files 01 and 02 in full. They are short and they bind you.
2. Run `git status` and `git log --oneline -5` in both repositories and compare with [06-status.md](06-status.md).
3. Run `bash Source/build.sh` and `shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256`. Both must pass.
4. Do not start phase 6 until the owner asks for it. When they do: research, then a plan, then the owner reviews the
   plan, then execution ([09-process.md](09-process.md)).
