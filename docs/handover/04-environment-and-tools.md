# 04. Environment and tools (this Mac)

`<RimWorld>` is the game's install folder under Steam's `steamapps/common/`.

## Where things are

| What | Where |
|---|---|
| AMC (git) | `<RimWorld>/Mods/AbsolutelyMoreCannonsCE` |
| RimTestHarness (its own git repository) | `<RimWorld>/Mods/RimTestHarness` |
| Game assemblies | `<RimWorld>/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll` (1.7, .NET 10) |
| Workshop mods | `<RimWorld>/../../workshop/content/294100/` |
| Combat Extended | workshop item `2890901044` (packageId `CETeam.CombatExtended`) |
| Harmony | workshop item `2009463077` |
| Old non-CE AMC (take nothing from it) | workshop item `2936756351` |
| Published AMC CE for 1.5 | workshop item `2998154372` |
| Game version | `<RimWorld>/Version.txt` |

The local working copy's packageId is `Faryzal2020.AMCCE_copy` (harness id `faryzal2020.amcce_copy`).

## Build

```bash
bash Source/build.sh
```

It builds the loader and both payloads, runs the unit tests, and checks references, texture paths, Harmony patch
targets and that no Standalone type sits in a `CombatExtended` namespace. Then check the CE build:

```bash
shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256
```

The harness has its own build; see its `README.md`. Its DLL (`Assemblies/RimTestHarness.dll`) is tracked: commit it
when it changes. A changed harness DLL makes the prepared test ranges rebuild on the next run.

## Decompile

```bash
~/.dotnet/tools/ilspycmd -t <Full.Type.Name> <path to dll>
```

Use it on the game and on CE to learn behaviour. Never paste CE's code into AMC.

## Launching a game by hand

The head of `DevTools/dualmode/run_phase5.sh` has the working recipe (`launch_game`, `MODS_SA`, `MODS_CE`, `run_case`,
`quit_game`): mod orders, ports, save-data folders. Mod orders:

- Without CE: Core, Harmony, AMC, harness, plus the switch `-AmcStandalone`.
- With CE: Core, Harmony, CE, AMC, harness.

Most scenario scripts launch and quit their own game:

```bash
node DevTools/dualmode/<script>.mjs --mode=<ce|standalone> --case=<name[,name]|all> --out=<dir>
```

Exit 0 is a pass, 1 a failure, 2 a setup error. A setup error may be retried. A failure is understood, never retried
away.

## Quirks worth knowing

- The harness's `log` command only captures lines logged after its own constructor. For earlier lines read the run's
  `runner-stdout.log` or the game's `Player.log` (overwritten by each launch).
- Headless runs with CE always show about 425 `AsyncGPUReadback` errors. That is the baseline, not a failure.
- Steam can update the game mid-work when it is online. Read `Version.txt` before comparing a run with a recorded
  baseline.
- Thing ids repeat across loads of a prepared range within one game process. Never key anything by id across cases.
- The game's random state is not saved. A save-and-load test must keep randomness out of what it compares.
- Disk: harness run folders under `RimTestHarness/runner/runs` grow large (80 GB once). They are the harness's own
  outputs; ask the owner before clearing them.
- Subagents sometimes leave wait loops or `tail -f` watchers behind. Kill such shell loops; never kill a game you did
  not start.

## Other tools in the repository

- `TurretEditor/`: the owner's own tool for editing turret defs (an MCP server). It is not part of the dual-mode work.
- `DevTools/`: older single-purpose scripts (`open_top_scenario.mjs`, `firing_accuracy.mjs`) and
  `DevTools/dualmode/`, which holds everything this project added.
- `Shared/DevAgentBridge.cs`: a local control port in the running game that one test still uses. It must be gated
  before any publication (TODO 22).
