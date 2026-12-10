# 09. How a phase was run

This is what worked for phases 1 to 5. The owner chose it: a plan they review, then one subagent per task.

## 1. Research

Before a plan, write research documents into `docs/archive/superpowers/research/` (one per subject, dated):

- What CE does, described in words from reading and decompiling. No CE code in the document.
- What AMC has: an inventory of the defs, classes and XML fields the phase touches.
- Where vanilla can be hooked.
- What the tests will need.

Research can be wrong. Phase 5 found several wrong values; the rule became "CE mode is the reference": measure CE in
a game first, and when the research and the measurement disagree, the measurement wins.

## 2. The plan

One file in `docs/archive/superpowers/plans/`, named by date and phase. It holds:

- Goal, architecture, the spec it implements.
- **Questions for the owner** at the top, each with a default answer in bold.
- **Global constraints**: the invariants every task must keep ([03-architecture.md](03-architecture.md)).
- **Review focus**: the few failure modes most likely to bite a player that no task's test covers.
- Tasks. Each names its files, the interfaces it consumes and produces, a failing test first, then the code, then a
  commit. A task is the smallest unit worth its own review.

Give the plan to the owner and wait for their yes. So far: "Yes, execute it", sometimes with changes.

## 3. Execution, one task at a time

- Cut a feature branch in each repository the phase touches.
- Keep a ledger outside git (a git-ignored working folder): each task's result, commit range, every decision you
  made, every question for the owner. It is what survives a loss of context. Trust it and `git log` over memory.
- For each task: write a brief (the task's text plus what it cannot know), dispatch one implementer, then dispatch a
  reviewer with the brief, the implementer's report and the diff as files. Never two implementers at once: they share
  one working tree, one set of DLLs and one game.
- A subagent knows only what you hand it. Give it a common briefing (where things are, how to build and run, the
  rules, the report format) and its task brief. Do not paste the session's history.
- Review findings rated Critical or Important go back to the same implementer. After each fix, a scoped re-review.
- Match the model to the role: a cheaper model for mechanical tasks, a mid model as the floor for reviewers, the most
  capable one for the whole-branch review.
- Check a report's claims yourself where it is cheap: the hash check, `git status`, whether a game is still running.

## 4. Decisions on the owner's behalf

A running plan does not wait on the owner for every ambiguity. Decide, and write down what you decided, why, and
what it costs if you are wrong. Stop and ask only for: something hard to undo, a change to the CE build, anything
that leaves this machine (a push, a publication), or a plan so broken that every path is a guess.

Every such decision reaches the owner at the end of the phase, in order, with its cost. Phase 5 had 68.

## 5. Closing a phase

1. The last task writes the "Outcome" section of the plan and makes the spec's status true.
2. One review of the whole branch, on the most capable model.
3. **One** fix round for its findings, then **one** scoped re-review. What remains is decided by you and reported,
   not fixed in a second round.
4. The full gate on the final tree, run by you.
5. The closing report to the owner: where it stands, what is not verified, the open questions, every decision made
   on their behalf.
6. Offer the three choices: merge locally, push and open a pull request, keep the branch. Wait for the answer.

## Time, for planning

Phase 5 had 20 tasks and took about two days of wall time. A full gate is 27 minutes; a quick gate about 7. The gate
is the scarce resource: one game at a time means reviews can overlap with building, but two game runs cannot.
