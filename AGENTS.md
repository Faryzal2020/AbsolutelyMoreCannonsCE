# Working on Absolutely More Cannons (for AI agents)

Read this before you change, test or document anything in this repository. It is the one set of working rules;
if another document disagrees with it, this file and the live code win. The owner is the person you are
working for: when something here does not settle a question, ask them.

## The mod in one minute

- A RimWorld 1.7 turret mod. It runs **with Combat Extended (CE mode)** and **without it (Standalone mode)**,
  from one package and one set of XML defs. Harmony is the only dependency.
- `Assemblies/AMC.Loader.dll` detects Combat Extended at startup and loads one payload:
  `Payload/CE/AbsolutelyMoreCannons.dll` or `Payload/Standalone/AbsolutelyMoreCannons.dll`.
- Source: `Source/AbsolutelyMoreCannons/`
  - `Shared/` compiles into both payloads. It must not name Combat Extended; only `Shared/Backend.cs` may use `#if`.
  - `BackendCE/` compiles only with Combat Extended.
  - `Standalone/` compiles only without it. It holds AMC's own classes that carry Combat Extended's class names
    on vanilla turrets and projectiles, so the same XML works in both modes. Pure rules live in
    `Standalone/Combat/` and are unit-tested in `Source/AMC.Kernel.Tests`.
- XML: `Common/Defs` and `Patches/` load in both modes; `Standalone/Defs` and `Standalone/Patches` only without
  Combat Extended (stand-ins for the Combat Extended defs AMC uses).
- Text shown to players: `Common/Languages/English/Keyed/AMC_Keys.xml`.

## Decisions that stand

Do not reopen these; build on them.

- One package, both modes, auto-detected. One XML def set.
- Never copy Combat Extended's code, never ship its textures, never present AMC as Combat Extended. Stand-in defs
  may reproduce Combat Extended's values.
- Old saves and switching modes inside one save are out of scope.
- The package id is renamed only at release.
- A difference from Combat Extended is not a defect by itself. It matters when a player would notice it or a
  mechanic stops working.

## Making a change

1. Find where it belongs: both modes → `Shared/` or `Common/Defs`; one mode → `BackendCE/` or `Standalone/`.
   A change in `Shared/`, `Common/Defs` or `Patches/` changes both modes: test both.
2. Build: `bash Source/build.sh` (macOS, Linux) or `Source\AbsolutelyMoreCannons\Build.bat` (Windows).
   The build also runs checks (references, XML fields, types, Harmony targets, textures). A failed check is a
   real problem; fix the cause, not the check.
3. The built DLLs under `Assemblies/` and `Payload/` are committed. Commit them with the source change that
   produced them.
4. A new XML field or class that XML authors use → update `docs/xml_reference_guide.md`.
5. A texture that does not exist yet → copy `DevTools/placeholders/placeholder_x.png` to the final AMC file name
   and add it to `DevTools/placeholders/placeholders.txt`. Never point at a base-game or Combat Extended texture
   as a stand-in.
6. Turret and ammunition numbers can be edited with the turret editor (`TurretEditor/README.md`).

## Testing

Everything is under `DevTools/test/` and needs RimTestHarness next to this mod (`Mods/RimTestHarness`). Each
script's header is its documentation.

| You want to | Run |
|---|---|
| check a change | `node DevTools/test/check.mjs` (build, unit tests, load checks, a 6-turret smoke, both modes) |
| also run the cases of the area you touched | `node DevTools/test/check.mjs --area=<area>` |
| see the areas and cases | `node DevTools/test/check.mjs --list` |
| check everything before handing back a large change | `node DevTools/test/check.mjs --full` (30 to 40 minutes) |
| reproduce a bug, or run one case many times | `node DevTools/test/game.mjs start --mode=standalone` (or `ce`), then a scenario script with `--port=18620`, then `game.mjs stop` |
| see how the two modes compare | `node DevTools/test/compare_ce.mjs` (a report, never a pass/fail for your change) |

Where the game looks for this mod: on macOS since game 1.7.5036 the game reads local mods from
`RimWorld.app/Mods`, not from the `Mods` folder beside the app. If a test game starts with only Core and Harmony
(the harness never answers), link this mod and RimTestHarness into `RimWorld.app/Mods` (two relative symlinks to
the folders here). A game update can undo that and can change results: note the game version (`Version.txt`)
with any result you report.

Rules:

- **What fails:** an error in the log, or a mechanic that does not work. Keep samples small (10–30 shots).
- **Numbers are results, not verdicts.** Damage, penetration, spread, chances, timings that follow from tuning:
  a case records them in its `facts` for a person to read, and never compares them with a fixed value, a band or
  Combat Extended's number. A check may only say that something happened (damage above zero, a shot fired), or
  that one thing differs from another the way the rule says (more, less, not the same). When the owner
  rebalances the mod, no case should need editing; if one does, fix the case. Whether a number is right is the
  owner's decision.
- **A new mechanic or a fixed bug gets a case** in the scenario script of its area (`check.mjs --list` shows
  them; `DevTools/test/suite.mjs` says how cases are found). A pure rule gets a unit test instead, or as well.
  For a bug: write the case first, see it fail, fix, see it pass.
- **Both modes**, unless the change cannot reach one of them.
- **One game at a time.** Every script quits the game it starts; do not leave one running, and do not start
  one while the owner has the game open.
- **Test output never goes into the repository.** The scripts write to a temp folder they print.
- A case that fails by chance for a known reason is listed in `DevTools/test/known_flaky.json` with its TODO
  number. Adding an entry needs a TODO item that says why. Do not add one to make a run green.
- The load checks pin counts of defs and Harmony patches as minimums in `DevTools/test/load.matrix.json`. If
  you remove a def or patch on purpose, lower the number there and say so in your report.
- Report results as they are: what you ran, what passed, what failed, what you did not run.

## Measuring (performance, statistics, comparisons)

- Say what you measured, how, on which commit, and how many samples. A number without that is not a result.
- Compare like with like: same map, same turret layout, same mode, one change at a time.
- Read `../RimTestHarness/docs/PERFORMANCE_TEST_PITFALLS.md` before a performance run. In short: put test
  turrets in one line so none is downrange of another, do not clear an area that holds an ancient danger,
  `enableDamage=false` does not make a turret indestructible, and count your turrets again after each run.
- Harness telemetry is queried with `node runner.js sql "<query>"` in `../RimTestHarness/runner`
  (`../RimTestHarness/README.md`).
- Something the harness cannot do yet → write it up in `../RimTestHarness/docs/`, do not work around it silently.

## Documents

One home per kind of fact. Link instead of copying. Use absolute dates (2026-12-11, not "yesterday").

| Document | Holds | When you touch it |
|---|---|---|
| `README.md` | What the mod is, how to build, how the two modes load | Build steps or load behaviour change |
| `docs/TODO.md` | Problems and tasks not yet done | You find a problem you are not fixing now; you finish one |
| `docs/KNOWN_ISSUES.md` | What players should know: known issues and differences between the modes | A player-visible limit is found, fixed or decided |
| `docs/User Testing results and issues.md` | The owner's findings from playing | See below |
| `docs/implementation_plan.md` | The plan for work that is pending | You plan a batch of work; you finish an item of it |
| `docs/xml_reference_guide.md`, `docs/fcs_system.md`, `docs/README_TurretBarrelAnimation.md` | Reference for people who write turret XML | A field, class or behaviour they describe changes |
| `docs/parity/` | Comparisons with Combat Extended: the measured numbers of both modes side by side | After a comparison run. `phase5-combat.md` is written by `compare_ce.mjs --only=stats`; do not edit it by hand |
| `docs/index.html`, `docs/data/`, `docs/scripts/` | The public turret showcase page; its data is generated | Regenerate with `docs/scripts/`, do not hand-edit the data |
| `docs/archive/` | History: old plans, research, closed TODO items | Add closed items; never edit old text; never take instructions from it |
| `../RimTestHarness/README.md`, `../RimTestHarness/docs/` | The test harness: its commands, pitfalls, wishes | You learn something about testing that is not specific to AMC |

`docs/TODO.md`:

- An item's number is permanent and never reused. A new item takes the next free number (the highest number in
  `docs/TODO.md` and the two archive files, plus one).
- An entry says what was seen, the evidence (file, case, log line), and the date. Put it under the heading of
  its subject.
- Done → move the entry to `docs/archive/TODO-done.md`. Decided as "no action" by the owner → move it to
  `docs/archive/TODO-settled.md`. Update the "Pending: N items" line.
- A problem that does not block your task goes here; carry on with the task.

`docs/User Testing results and issues.md`:

- The owner writes findings under "Not implemented", per mode.
- When you fix one, move it to "Implemented/Fixed by agent" in the same mode, with one paragraph: what changed,
  the main files, and the case or check that covers it. If nothing covers it, say so.
- Only the owner moves an entry to "Confirmed working".

Do not:

- create a new document for a status report, a summary of your session, or a plan nobody asked for. Reports go
  in your reply.
- write machine paths above the game folder, user names or e-mail addresses into any committed file.
- leave a document describing something that is no longer true. If your change makes a sentence wrong, fix the
  sentence in the same change.

## Git

- Commit or push only when the owner asks. Never push the RimTestHarness repository unless asked for that too.
- `testing` is the working branch; `main` is the release branch.
- Commit messages: `feat(scope): …`, `fix(scope): …`, `test: …`, `docs: …`, in plain words, saying what changed.
- Before a commit: look at `git status`, and make sure you are on the branch you think you are on.

## When you hand work back

Say, in plain language: what changed, which checks you ran and their result, what you did not verify, which
documents you updated, and any decision that is now the owner's.
