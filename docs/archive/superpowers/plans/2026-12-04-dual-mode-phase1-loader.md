# AMC Dual-Mode Phase 1 (Loader, Payload Split, Refusal) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a CE-free loader in front of AMC's DLL so a wrong load order (or a missing CE) produces one clean refusal, with CE-mode behaviour provably unchanged and the build working from a clean checkout on macOS, Windows and Linux.

**Architecture:** `Assemblies/AMC.Loader.dll` (no CE reference) decides the mode in its `Mod` constructor and loads `Payload/CE/AbsolutelyMoreCannons.dll` by hand; on refusal it empties the mod's load folders. Payload sources are not edited in this phase, only where the DLL is written. RimTestHarness gains early-log capture, introspection commands and a matrix runner, which the phase's tests use.

**Tech Stack:** C# / net10.0, RimWorld 1.7 (`Krafs.Rimworld.Ref 1.7.4995-unstable`), Harmony (payload only), Combat Extended workshop build 2890901044, Node ≥ 22.5 (`node:test`, `fetch`), RimTestHarness.

**Spec:** `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md` (this plan implements its phase 1 and the "Interim behaviour" section). Later phases get their own plans once this one lands.

## Global Constraints

- Two repositories, both edited **in place** (the game only loads mods from `<RimWorld>/Mods`, so no separate worktree):
  - AMC: `<RimWorld>/Mods/AbsolutelyMoreCannonsCE`, branch `feature/dual-mode-phase1` cut from `testing`.
  - Harness: `<RimWorld>/Mods/RimTestHarness`, branch `feature/dual-mode-support` cut from `main`.
- Target RimWorld 1.7, `net10.0`. No DLL hot reload: rebuild, then relaunch the game.
- `packageId` stays `Faryzal2020.AMCCE_copy`. `About.xml` keeps Combat Extended in `modDependencies` in this phase.
- `AMC.Loader.dll` references neither `CombatExtended` nor `AbsolutelyMoreCannons`.
- Payload keeps assembly name `AbsolutelyMoreCannons`, namespace `AbsolutelyMoreCannons`, mod class name `TurretBarrelAnimationMod`.
- No payload `.cs` file under `Source/Absolutely More Cannons - CE Version/` is modified in this phase.
- No type in the `CombatExtended` namespace is ever defined by AMC. No CE code is copied.
- Reconciling the `Standalone/` load folder with the detected mode belongs to phase 2; there is no such folder yet.
- Standalone mode is reachable only with the `-AmcStandalone` command-line argument. In this phase there is no Standalone payload, so that path also refuses.
- Mod ids used in commands: `ludeon.rimworld`, `brrainz.harmony`, `ceteam.combatextended`, `faryzal2020.amcce_copy`, `rimtestharness.harness`. Test port: `18620`.
- Headless runs with CE always log about 425 `AsyncGPUReadback` errors; tests compare against a control run and never against zero.
- `$RW` below means the RimWorld install root; `$AMC` = `$RW/Mods/AbsolutelyMoreCannonsCE`; `$RTH` = `$RW/Mods/RimTestHarness`.

## Review Focus

1. **CE installed under another id** (`_steam` or `_copy` suffix, or a fork with a different packageId): still detected as CE, by id or by an assembly named `CombatExtended`. Pinned in Task 6 (`FindCeIndex` unit tests).
2. **Payload present but unloadable** (corrupt file, or built against a different CE): one clean refusal, no defs, no partial load. Pinned in Task 9 (`broken_payload_check.mjs`).
3. **Existing user settings**: a settings file written by today's build must still be read after the restructure. Pinned in Tasks 4 and 9 (seeded settings file probe).
4. **A refused AMC must not hurt the rest of the game**: with the wrong order the player can still start a colony, and AMC leaves no Harmony patches behind. Pinned in Task 9 (`ce-wrong-order-playable`).
5. **`-AmcStandalone` passed while CE is active**: CE mode wins and the switch is ignored. Pinned in Task 6 (unit) and Task 9 (`ce-with-standalone-switch`).

---

## File Structure

**Harness (`$RTH`)**

| File | Responsibility |
|---|---|
| `Source/RimTestHarness/LogCapture.cs` (modify) | Backfill log lines that predate the harness |
| `Source/RimTestHarness/ModCommands.cs` (create) | `mod_info`, `harmony_patches`, `get_static` |
| `Source/RimTestHarness/Commands.cs` (modify) | Register `ModCommands`; `defs` gains `mod` filter |
| `runner/matrix-lib.js` (create) | Pure helpers: error normalising/diffing, expectation checks |
| `runner/runner.js` (modify) | `matrix` subcommand |
| `runner/tests/lib.mjs` (create) | Launch/call/quit helpers for game-driven tests |
| `runner/tests/*.mjs`, `runner/tests/*.json` (create) | Tests for the above |

**AMC (`$AMC`)**

| File | Responsibility |
|---|---|
| `Source/Directory.Build.props` (create) | Game, Workshop and CE path detection for all projects |
| `Source/Tools/AmcBuildTools/` (create) | `gen-forwards` and `check-refs` console tool |
| `Source/UnityCoreModuleShim/` (create) | Tracked `UnityEngine.CoreModule` type-forwarder assembly |
| `Source/AMC.Loader/` (create) | Loader: `ModeDecision.cs` (pure), `RefusalMessages.cs` (pure), `AmcMode.cs`, `LoaderMod.cs` |
| `Source/AMC.Loader.Tests/` (create) | Console unit tests for the pure loader logic |
| `Source/Absolutely More Cannons - CE Version/*.csproj` (modify) | Use shared props and shim; output to `Payload/CE/` |
| `LoadFolders.xml` (create), `About/About.xml`, `.gitignore`, `README.md`, `Source/…/Build.bat` (modify), `Source/build.sh` (create) | Packaging |
| `DevTools/dualmode/` (create) | Matrix specs, baselines, comparison scripts |

---

### Task 0: Branches and housekeeping

**Files:** none created.

- [ ] **Step 1: Create the branches**

```bash
cd "$AMC" && git switch -c feature/dual-mode-phase1
cd "$RTH" && git switch -c feature/dual-mode-support
```

- [ ] **Step 2: Commit the design, this plan and the removal of the modular deploy script (AMC)**

```bash
cd "$AMC" && git add docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md docs/archive/superpowers/plans/2026-12-04-dual-mode-phase1-loader.md && git commit -m "docs: dual-mode design and phase 1 plan; drop modular deploy script"
```

The deletion of `DevTools/deploy_modules.py` is already staged and goes into this commit.

Expected: one commit; `git status --short` prints nothing.

---

### Task 1: Harness — capture log lines from before the harness loads

**Files:**
- Modify: `$RTH/Source/RimTestHarness/LogCapture.cs`
- Create: `$RTH/runner/tests/lib.mjs`, `$RTH/runner/tests/early_log.mjs`
- Modify: `$RTH/README.md` (`log` row: mention `early`)

**Interfaces:**
- Produces (C#): `LogCapture.Entry.early` (`bool`); every object returned by the `log` command gains `early: bool`. Backfilled errors and warnings count in `status.errors` / `status.warnings`.
- Produces (JS, `runner/tests/lib.mjs`):
  - `export async function launch({ mods: string[], savedata: string, port?: number = 18620, wait?: 'menu'|'playing' = 'menu', quicktest?: boolean = false, extra?: string = '', timeout?: number = 400 }): Promise<{ port: number, savedata: string }>` — runs `node runner.js launch …` and throws on non-zero exit.
  - `export async function call(port: number, cmd: string, args?: object): Promise<any>` — POSTs to the harness, returns `result`, throws on `ok:false`.
  - `export async function quit(savedata: string): Promise<void>` — `node runner.js quit 0 --savedata=…`, then waits until `exit.json` exists (max 20 s).
  - `export const MODS = { CORE: 'ludeon.rimworld', HARMONY: 'brrainz.harmony', CE: 'ceteam.combatextended', AMC: 'faryzal2020.amcce_copy', HARNESS: 'rimtestharness.harness' }`
  - `export function runDir(name: string): string` — `runner/runs/test_<name>`, emptied before use.

- [ ] **Step 1: Write `runner/tests/lib.mjs`** with the exports above.

- [ ] **Step 2: Write the failing test `runner/tests/early_log.mjs`**

```js
import assert from 'node:assert/strict';
import { launch, call, quit, MODS, runDir } from './lib.mjs';
const savedata = runDir('early_log');
const { port } = await launch({ mods: [MODS.CORE, MODS.HARMONY, MODS.HARNESS], savedata });
try {
  const r = await call(port, 'log', { contains: 'Harmony Mod v', limit: 5 });
  assert.ok(r.entries.length >= 1, 'the Harmony mod banner is logged before the harness loads');
  assert.equal(r.entries[0].early, true);
  const own = await call(port, 'log', { contains: '[RimTestHarness] listening', limit: 1 });
  assert.equal(own.entries[0].early, false);
  console.log('PASS early_log');
} finally { await quit(savedata); }
```

- [ ] **Step 3: Run it and see it fail**

Run: `cd "$RTH/runner" && node tests/early_log.mjs`
Expected: FAIL at the first assertion (0 entries).

- [ ] **Step 4: Implement the backfill in `LogCapture.Install()`**

Before subscribing to `Application.logMessageReceivedThreaded`, copy `Verse.Log.Messages` into the ring in order: one entry per message per `repeats`, `early = true`, `text`/`stack` from `LogMessage.text` / `LogMessage.StackTrace`, type mapped from `LogMessageType` (Message→0, Warning→1, Error→2), counters updated. Entries captured by the hook have `early = false`. `Query` emits `early`.

- [ ] **Step 5: Build and rerun**

Run: `cd "$RTH/Source/RimTestHarness" && dotnet build -c Release && cd ../../runner && node tests/early_log.mjs`
Expected: `0 Error(s)`, then `PASS early_log`.

If the first assertion still fails, the Harmony banner is not going through `Verse.Log`: run `node runner.js log limit=5 --savedata=runs/test_early_log` on a live session, take the text of any entry with `early: true`, and use that text in the test instead.

- [ ] **Step 6: Commit**

```bash
cd "$RTH" && git add Source/RimTestHarness/LogCapture.cs Assemblies/RimTestHarness.dll runner/tests/lib.mjs runner/tests/early_log.mjs README.md && git commit -m "feat: backfill log lines that predate the harness"
```

---

### Task 2: Harness — `mod_info`, `harmony_patches`, `get_static`, `defs mod=`

**Files:**
- Create: `$RTH/Source/RimTestHarness/ModCommands.cs`
- Modify: `$RTH/Source/RimTestHarness/Commands.cs` (call `ModCommands.Register()` from `RegisterAll()`; `defs` filter)
- Create: `$RTH/runner/tests/mod_commands.mjs`
- Modify: `$RTH/README.md` (command table rows)

**Interfaces (command contracts later tasks rely on):**
- `mod_info` args `{ mod?: string }` (case-insensitive substring of packageId). Result `{ mods: [{ packageId, name, rootDir, loadOrder: int, loadFolders: string[], assemblies: [{ name, location }], modClasses: string[] }] }`. `modClasses` = full type names of `LoadedModManager.ModHandles` whose `Content` is that pack.
- `harmony_patches` args `{ owner?: string }` (case-insensitive substring of the Harmony owner id). Result `{ count: int, patches: string[] }`, each string `"<owner>|<prefix|postfix|transpiler|finalizer>|<TargetDeclaringType.FullName>::<TargetName>(<comma-separated parameter type Names>)|<PatchDeclaringType.FullName>::<PatchMethodName>"`, sorted ordinally.
- `get_static` args `{ type: string, member: string }`. `type` is a full type name looked up in every loaded assembly. `member` is a dotted path: the first segment is a static field or property (public or not), later segments are instance fields or properties (public or not). Result `{ found: bool, value: string|null }` where `value` is `ToString()` of the final value, `null` if it is null. An unknown type or member gives `found:false` with no error.
- `defs` gains arg `mod` (case-insensitive exact packageId); only defs whose `modContentPack.PackageId` matches are listed and counted.

- [ ] **Step 1: Write the failing test `runner/tests/mod_commands.mjs`**

```js
import assert from 'node:assert/strict';
import { launch, call, quit, MODS, runDir } from './lib.mjs';
const savedata = runDir('mod_commands');
const { port } = await launch({ mods: [MODS.CORE, MODS.HARMONY, MODS.HARNESS], savedata });
try {
  const mi = await call(port, 'mod_info', { mod: 'rimtestharness' });
  assert.equal(mi.mods.length, 1);
  assert.ok(mi.mods[0].assemblies.some(a => a.name === 'RimTestHarness' && a.location.endsWith('RimTestHarness.dll')));
  assert.ok(mi.mods[0].modClasses.includes('RimTestHarness.HarnessMod'));
  assert.equal(mi.mods[0].loadOrder, 2);
  const hp = await call(port, 'harmony_patches', { owner: 'rimtestharness.harness' });
  assert.ok(hp.count >= 1);
  assert.ok(hp.patches.some(p => p.includes('|postfix|Verse.Root::Update()|')));
  assert.deepEqual(hp.patches, [...hp.patches].sort());
  assert.equal((await call(port, 'harmony_patches', { owner: 'no.such.owner' })).count, 0);
  assert.deepEqual(await call(port, 'get_static', { type: 'RimTestHarness.HarnessMod', member: 'Port' }), { found: true, value: String(port) });
  assert.equal((await call(port, 'get_static', { type: 'RimTestHarness.HarnessMod', member: 'Instance.Content.PackageId' })).value, 'rimtestharness.harness');
  assert.deepEqual(await call(port, 'get_static', { type: 'No.Such', member: 'X' }), { found: false, value: null });
  const d = await call(port, 'defs', { type: 'ThingDef', mod: 'Ludeon.RimWorld', limit: 3 });
  assert.equal(d.count, 3);
  assert.ok(d.defs.every(x => x.mod === 'ludeon.rimworld'));
  assert.equal((await call(port, 'defs', { type: 'ThingDef', mod: 'no.such.mod' })).count, 0);
  console.log('PASS mod_commands');
} finally { await quit(savedata); }
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd "$RTH/runner" && node tests/mod_commands.mjs`
Expected: FAIL with `mod_info: unknown command` (or equivalent harness error).

- [ ] **Step 3: Implement** `ModCommands.Register()` with the three commands, and the `mod` filter in `defs`. Use `Harmony.GetAllPatchedMethods()` and `Harmony.GetPatchInfo(method)`.

- [ ] **Step 4: Build and rerun**

Run: `cd "$RTH/Source/RimTestHarness" && dotnet build -c Release && cd ../../runner && node tests/mod_commands.mjs`
Expected: `PASS mod_commands`.

- [ ] **Step 5: Commit**

```bash
cd "$RTH" && git add Source/RimTestHarness/ModCommands.cs Source/RimTestHarness/Commands.cs Assemblies/RimTestHarness.dll runner/tests/mod_commands.mjs README.md && git commit -m "feat: mod_info, harmony_patches, get_static commands; defs mod filter"
```

---

### Task 3: Harness — `matrix` runner

**Files:**
- Create: `$RTH/runner/matrix-lib.js`, `$RTH/runner/tests/matrix_lib.test.mjs`, `$RTH/runner/tests/matrix_smoke.json`
- Modify: `$RTH/runner/runner.js`, `$RTH/README.md` (new "Matrix runs" section with the spec format below)

**Interfaces:**
- CLI: `node runner.js matrix <spec.json> [--out=report.json] [--port=N] [--only=caseName]`. Exit 0 when every case passes, 1 otherwise. Runs are sequential; each run is quit before the next starts. Savedata: `runner/runs/matrix_<stamp>/<control-or-case-name>`.
- Spec format:

```json
{
  "defaults": { "wait": "menu", "quicktest": false, "timeout": 400, "extra": "" },
  "controls": { "ce": { "mods": ["ludeon.rimworld", "..."], "extra": "" } },
  "cases": [{
    "name": "example",
    "mods": ["..."],
    "extra": "-Flag",
    "wait": "playing", "quicktest": true,
    "baseline": "ce",
    "files": [{ "path": "Config/Some.xml", "content": "<xml/>" }],
    "probes": [{ "as": "mode", "cmd": "get_static", "args": { "type": "T", "member": "M" } }],
    "expect": {
      "unexpectedErrors": 0,
      "errorsMatching": [{ "pattern": "^regex", "count": 1 }],
      "probes": { "mode.value": "CE", "defs.count": { "min": 1 }, "wins": { "contains": "Dialog_MessageBox" } }
    }
  }]
}
```

  `extra`, `wait`, `quicktest`, `baseline`, `files`, `probes`, `expect` are optional per case. `files` are written under the case's savedata before launch. A control named in `baseline` is run once and reused.
- Report format: `{ startedAt, controls: { <name>: { errors: string[] } }, cases: [{ name, pass: bool, failures: string[], errorsTotal: int, unexpectedErrors: string[], probes: { <as>: <command result> } }] }`. Errors are collected with `log level=error limit=20000` after the wait target is reached (and after probes).
- `matrix-lib.js` exports:
  - `normalizeError(text: string): string` — first line, trimmed, each run of digits replaced by `#`.
  - `diffErrors(caseErrors: string[], baselineErrors: string[], errorsMatching?: {pattern: string, count: number}[]): { unexpected: string[], matchFailures: string[] }` — inputs are raw texts. An error whose first line matches a pattern is counted for that pattern and never reported as unexpected. Of the rest, an error is unexpected when its normalised form is absent from the normalised baseline set. `unexpected` holds normalised texts. `matchFailures` holds `"/<pattern>/ expected <count>, got <n>"`.
  - `getPath(obj: any, path: string): any` — dotted path, numeric segments index arrays, `undefined` when missing.
  - `checkExpect(probes: object, expectProbes: object): string[]` — for each key (a path into `probes`): literal → deep equality; `{min?, max?}` → numeric range; `{contains}` → `JSON.stringify(value)` includes the string. Returns one message per failed key.

- [ ] **Step 1: Write the failing unit tests `runner/tests/matrix_lib.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeError, diffErrors, getPath, checkExpect } from '../matrix-lib.js';

test('normalizeError keeps the first line and masks digits', () => {
  assert.equal(normalizeError('  AsyncGPUReadback failed for tex 1234\n  at X'), 'AsyncGPUReadback failed for tex #');
});
test('diffErrors subtracts the baseline as a set', () => {
  const r = diffErrors(['GPU fail 12', 'GPU fail 99', 'new problem'], ['GPU fail 7']);
  assert.deepEqual(r, { unexpected: ['new problem'], matchFailures: [] });
});
test('diffErrors counts expected errors and reports a wrong count', () => {
  const ok = diffErrors(['[AMC] not loaded: order', 'GPU 1'], ['GPU 2'], [{ pattern: '^\\[AMC\\] not loaded', count: 1 }]);
  assert.deepEqual(ok, { unexpected: [], matchFailures: [] });
  const bad = diffErrors(['GPU 1'], ['GPU 2'], [{ pattern: '^\\[AMC\\]', count: 1 }]);
  assert.deepEqual(bad.matchFailures, ['/^\\[AMC\\]/ expected 1, got 0']);
});
test('getPath walks objects and arrays', () => {
  assert.equal(getPath({ a: { b: [{ c: 5 }] } }, 'a.b.0.c'), 5);
  assert.equal(getPath({ a: 1 }, 'a.x.y'), undefined);
});
test('checkExpect supports literal, range and contains', () => {
  const probes = { mode: { found: true, value: 'CE' }, defs: { count: 3 }, wins: { windows: [{ type: 'Dialog_MessageBox' }] } };
  assert.deepEqual(checkExpect(probes, { 'mode.value': 'CE', 'defs.count': { min: 1, max: 3 }, wins: { contains: 'Dialog_MessageBox' } }), []);
  assert.equal(checkExpect(probes, { 'mode.value': 'Standalone', 'defs.count': { min: 4 } }).length, 2);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `cd "$RTH/runner" && node --test tests/matrix_lib.test.mjs`
Expected: FAIL, cannot find `../matrix-lib.js`.

- [ ] **Step 3: Implement `matrix-lib.js`**, then rerun.

Run: `cd "$RTH/runner" && node --test tests/matrix_lib.test.mjs`
Expected: `pass 5`, `fail 0`.

- [ ] **Step 4: Write `runner/tests/matrix_smoke.json`**

```json
{
  "controls": { "plain": { "mods": ["ludeon.rimworld", "brrainz.harmony", "rimtestharness.harness"] } },
  "cases": [{
    "name": "same-as-control",
    "mods": ["ludeon.rimworld", "brrainz.harmony", "rimtestharness.harness"],
    "baseline": "plain",
    "files": [{ "path": "Config/RthSeed.txt", "content": "seed" }],
    "probes": [{ "as": "h", "cmd": "mod_info", "args": { "mod": "rimtestharness" } }],
    "expect": { "unexpectedErrors": 0, "probes": { "h.mods.0.packageId": "rimtestharness.harness" } }
  }, {
    "name": "must-fail",
    "mods": ["ludeon.rimworld", "brrainz.harmony", "rimtestharness.harness"],
    "baseline": "plain",
    "expect": { "errorsMatching": [{ "pattern": "^this error never happens", "count": 1 }] }
  }]
}
```

- [ ] **Step 5: Implement the `matrix` subcommand in `runner.js`** on top of `cmdLaunch`'s logic (reuse it; do not duplicate the launch code) and `matrix-lib.js`.

- [ ] **Step 6: Verify the smoke spec**

Run: `cd "$RTH/runner" && node runner.js matrix tests/matrix_smoke.json --out=runs/matrix_smoke.report.json; echo "exit=$?"`
Expected: `exit=1`; in the report, case `same-as-control` has `pass: true` and its savedata contains `Config/RthSeed.txt`; case `must-fail` has `pass: false` with failure `/^this error never happens/ expected 1, got 0`.

Run: `node runner.js matrix tests/matrix_smoke.json --only=same-as-control; echo "exit=$?"`
Expected: `exit=0`.

- [ ] **Step 7: Commit**

```bash
cd "$RTH" && git add runner/matrix-lib.js runner/runner.js runner/tests/matrix_lib.test.mjs runner/tests/matrix_smoke.json README.md && git commit -m "feat: matrix runner with control-run error baselines"
```

---

### Task 4: AMC — record the CE-mode baseline on today's build

Runs against the unmodified mod layout. Nothing under `Source/`, `Assemblies/` or `Common/` changes in this task.

**Files:**
- Create: `$AMC/DevTools/dualmode/ce_regression.matrix.json`, `$AMC/DevTools/dualmode/compare_reports.mjs`, `$AMC/DevTools/dualmode/compare_scenarios.mjs`, `$AMC/DevTools/dualmode/run_scenarios.sh`
- Create (generated, committed): `$AMC/DevTools/dualmode/baseline/ce_regression.report.json`, `$AMC/DevTools/dualmode/baseline/scenarios.jsonl`

**Interfaces:**
- `ce_regression.matrix.json`: control `ce` = Core, Harmony, CE, Harness. One case `ce-right-order` = Core, Harmony, CE, AMC, Harness; `baseline: "ce"`; `expect.unexpectedErrors: 0`; `files` seeds `Config/Mod_AbsolutelyMoreCannonsCE_TurretBarrelAnimationMod.xml` with

  ```xml
  <?xml version="1.0" encoding="utf-8"?><SettingsBlock><ModSettings Class="AbsolutelyMoreCannons.AMCSettings"><logTurretClamping>True</logTurretClamping></ModSettings></SettingsBlock>
  ```

  Probes (name → command):
  - `harmony` → `harmony_patches {owner: "AbsolutelyMoreCannons"}`
  - `thingDefs`, `recipeDefs`, `researchDefs`, `soundDefs`, `jobDefs`, `workGiverDefs`, `ammoSets`, `ammoCategories`, `topics` → `defs {type, mod: "faryzal2020.amcce_copy", limit: 5000}` with types `ThingDef`, `RecipeDef`, `ResearchProjectDef`, `SoundDef`, `JobDef`, `WorkGiverDef`, `CombatExtended.AmmoSetDef`, `CombatExtended.AmmoCategoryDef`, `AbsolutelyMoreCannons.FabricatorTopicDef`
  - `settingsSeed` → `get_static {type: "AbsolutelyMoreCannons.TurretBarrelAnimationMod", member: "settings._logTurretClamping"}`; `expect.probes: { "settingsSeed.value": "True" }`
  - `modClass` → `mod_info {mod: "faryzal2020.amcce"}`; `expect.probes: { "modClass.mods.0.modClasses": { "contains": "AbsolutelyMoreCannons.TurretBarrelAnimationMod" } }`
- `compare_reports.mjs <baseline.json> <new.json> --case=<name> [--ignore=probeA,probeB]`: deep-compares that case's `probes` (minus ignored names) and `unexpectedErrors`; prints each differing probe name with the first differing element; exit 0 when equal, 1 otherwise.
- `run_scenarios.sh <out.jsonl>`: launches Core, Harmony, CE, AMC, Harness to `playing` on port 18620 with savedata `$RTH/runner/runs/amc_scenarios`, then appends one JSON line per run to `<out.jsonl>` from: `firing_accuracy.mjs --port=18620 --turret=Turret_152mmMsta_indirect_Base --range=60 --ticks=6000` three times, and `open_top_scenario.mjs --port=18620 --turret=Turret_20mmFlak38_Base --case=<c>` for `c` in `seat front rear enclosed`; then quits the game. A scenario's non-zero exit does not abort the script.
- `compare_scenarios.mjs <baseline.jsonl> <new.jsonl>`: every open-top case must have the same `pass` value as in the baseline. For firing accuracy, with `m` = mean over the three runs of `meanAlong` (and separately `meanCross`) and `tol = max(1.0, baseline max − baseline min)`: `|m_new − m_base| ≤ tol`. Exit 0/1, prints each check.

- [ ] **Step 1: Write the spec and the three scripts.** `mod` in `modClass` is a substring, so it matches `faryzal2020.amcce_copy`.

- [ ] **Step 2: Record the matrix baseline**

Run: `mkdir -p "$AMC/DevTools/dualmode/baseline" && cd "$RTH/runner" && node runner.js matrix "$AMC/DevTools/dualmode/ce_regression.matrix.json" --out="$AMC/DevTools/dualmode/baseline/ce_regression.report.json"; echo "exit=$?"`
Expected: `exit=0`. In the report: `harmony.count` > 0, `thingDefs.count` > 0, `ammoSets.count` = 46, `topics.count` = 35, `settingsSeed.value` = `"True"`.

If `unexpectedErrors` is not empty on today's build, stop and report them to the owner; do not adjust the spec to hide them.

- [ ] **Step 3: Check the comparison script against itself**

Run: `node "$AMC/DevTools/dualmode/compare_reports.mjs" "$AMC/DevTools/dualmode/baseline/ce_regression.report.json" "$AMC/DevTools/dualmode/baseline/ce_regression.report.json" --case=ce-right-order; echo "exit=$?"`
Expected: `exit=0`.

- [ ] **Step 4: Record the scenario baseline**

Run: `bash "$AMC/DevTools/dualmode/run_scenarios.sh" "$AMC/DevTools/dualmode/baseline/scenarios.jsonl" && node "$AMC/DevTools/dualmode/compare_scenarios.mjs" "$AMC/DevTools/dualmode/baseline/scenarios.jsonl" "$AMC/DevTools/dualmode/baseline/scenarios.jsonl"; echo "exit=$?"`
Expected: 7 lines in the file; `exit=0`.

- [ ] **Step 5: Commit**

```bash
cd "$AMC" && git add DevTools/dualmode && git commit -m "test: record CE-mode baseline before the loader restructure"
```

---

### Task 5: AMC — build from a clean checkout on every platform

**Files:**
- Create: `$AMC/Source/Directory.Build.props`
- Create: `$AMC/Source/Tools/AmcBuildTools/AmcBuildTools.csproj`, `Program.cs`
- Create: `$AMC/Source/UnityCoreModuleShim/UnityCoreModuleShim.csproj`, `Forwards.cs` (generated, committed)
- Modify: `$AMC/Source/Absolutely More Cannons - CE Version/Absolutely More Cannons - CE Version.csproj`

**Interfaces:**
- `Directory.Build.props` defines, each overridable with `-p:`:
  - `KrafsRefVersion` = `1.7.4995-unstable`
  - `RimWorldPath`: first existing of the four Windows paths already in the csproj; `$(HOME)/Library/Application Support/Steam/steamapps/common/RimWorld`; `$(HOME)/.steam/steam/steamapps/common/RimWorld`; else `$(MSBuildThisFileDirectory)../../..` when that folder contains `Mods`.
  - `WorkshopRoot` = `$(RimWorldPath)/../../workshop/content/294100`
  - `CombatExtendedDll`: `$(WorkshopRoot)/2890901044/Assemblies/CombatExtended.dll` if it exists, else `$(RimWorldPath)/Mods/CombatExtended/Assemblies/CombatExtended.dll`
  - `AmcModRoot` = `$(MSBuildThisFileDirectory)..`
- `AmcBuildTools` (console, `net10.0`, `System.Reflection.Metadata` only):
  - `gen-forwards <UnityStubs.dll> <out.cs>`: writes `using System.Runtime.CompilerServices;` then one `[assembly: TypeForwardedTo(typeof(<Full.Name>))]` per **public, non-nested** type whose namespace is `UnityEngine`, starts with `UnityEngine.`, or starts with `Unity.`; generic types as `Name<,>` by arity; sorted ordinally. Prints the count.
  - `check-refs <assembly.dll> --forbid <AssemblyName> [--forbid …]`: prints the assembly's references; exit 1 and a line `FORBIDDEN: <name>` for each forbidden reference present, else exit 0.
- `UnityCoreModuleShim.csproj`: `AssemblyName` `UnityEngine.CoreModule`, `AssemblyVersion` `0.0.0.0`, `GenerateAssemblyInfo` false, `PackageReference` `Krafs.Rimworld.Ref` `$(KrafsRefVersion)` with `ExcludeAssets="runtime"`; output stays under its own `bin/`.
- Payload csproj: remove its own `RimWorldPath` group, the three conditional `CombatExtended` references and the `lib\UnityEngine.CoreModule.dll` reference. Add one `CombatExtended` reference with `HintPath` `$(CombatExtendedDll)` and `Private` false; a `ProjectReference` to the shim with `Private` false; and an `<Error>` before build when `$(CombatExtendedDll)` does not exist, text: `CombatExtended.dll not found. Pass -p:CombatExtendedDll=<path> or -p:RimWorldPath=<RimWorld folder>.` Use `$(KrafsRefVersion)` for the Krafs package. `OutputPath` is unchanged in this task.

- [ ] **Step 1: See the current failure**

Run: `cd "$AMC/Source/Absolutely More Cannons - CE Version" && dotnet build -c Release -o /tmp/amc_task5_probe 2>&1 | tail -3`
Expected on macOS: `error CS0246 … 'CombatExtended' could not be found`, build FAILED. (`-o` keeps the committed DLL untouched.)

- [ ] **Step 2: Write `AmcBuildTools`** and check `check-refs` on a known assembly

Run: `cd "$AMC/Source/Tools/AmcBuildTools" && dotnet run -- check-refs "$AMC/Assemblies/AbsolutelyMoreCannons.dll" --forbid CombatExtended; echo "exit=$?"`
Expected: output contains `FORBIDDEN: CombatExtended`; `exit=1`.

Run: `dotnet run -- check-refs "$AMC/Assemblies/AbsolutelyMoreCannons.dll" --forbid NoSuchAssembly; echo "exit=$?"`
Expected: `exit=0`.

- [ ] **Step 3: Generate `Forwards.cs` and build the shim**

Run: `dotnet run -- gen-forwards "$HOME/.nuget/packages/krafs.rimworld.ref/1.7.4995-unstable/ref/net10.0/UnityStubs.dll" "$AMC/Source/UnityCoreModuleShim/Forwards.cs" && cd ../../UnityCoreModuleShim && dotnet build -c Release 2>&1 | tail -3`
Expected: a count above 500 (run `dotnet restore` on the payload project first if the package folder is missing); `0 Error(s)`.

- [ ] **Step 4: Write `Directory.Build.props` and update the payload csproj.**

- [ ] **Step 5: Build the payload to a scratch folder**

Run: `cd "$AMC/Source/Absolutely More Cannons - CE Version" && dotnet build -c Release -o /tmp/amc_task5_probe 2>&1 | tail -3 && ls /tmp/amc_task5_probe`
Expected: `0 Error(s)`; the folder contains `AbsolutelyMoreCannons.dll` and no `UnityEngine.CoreModule.dll` or `CombatExtended.dll`.

- [ ] **Step 6: Check the missing-CE message**

Run: `dotnet build -c Release -o /tmp/amc_task5_probe -p:CombatExtendedDll=/nonexistent/CombatExtended.dll 2>&1 | grep -c "CombatExtended.dll not found. Pass -p:CombatExtendedDll="`
Expected: `1` or more.

- [ ] **Step 7: Commit**

```bash
cd "$AMC" && git add Source/Directory.Build.props Source/Tools Source/UnityCoreModuleShim "Source/Absolutely More Cannons - CE Version/Absolutely More Cannons - CE Version.csproj" && git commit -m "build: cross-platform paths and tracked UnityEngine.CoreModule shim"
```

---

### Task 6: AMC — loader decision logic (pure, unit-tested)

**Files:**
- Create: `$AMC/Source/AMC.Loader/ModeDecision.cs`, `$AMC/Source/AMC.Loader/RefusalMessages.cs`
- Create: `$AMC/Source/AMC.Loader.Tests/AMC.Loader.Tests.csproj`, `Program.cs` (console runner in the style of `Source/OpenTopGeometry.Tests`: links the two files above, prints `ALL PASS`, exit 0; on failure prints each failed check and exits 1)

**Interfaces** (namespace `AbsolutelyMoreCannons.Loader`; these two files use only `System`):

```csharp
public enum AmcModeKind { CE, Standalone, Refused }
public enum RefusalReason { None, CeLoadedAfter, CeRequiredInThisBuild, PayloadMissing, PayloadLoadFailed }
public readonly struct ModeResult { public readonly AmcModeKind Mode; public readonly RefusalReason Reason; public ModeResult(AmcModeKind mode, RefusalReason reason); }

public static class ModeDecision
{
    public const string CePackageId = "ceteam.combatextended";
    public const string CeAssemblyName = "CombatExtended";
    public const string StandaloneSwitch = "AmcStandalone";
    public static string NormalizePackageId(string id);   // lower-case; strip ONE trailing "_steam" or "_copy"; null -> ""
    public static int FindCeIndex(IReadOnlyList<string> packageIds, IReadOnlyList<IReadOnlyList<string>> assemblyNamesPerMod);  // first index matching by id or by assembly name; -1 if none
    public static ModeResult Decide(int selfIndex, int ceIndex, bool standaloneSwitch);
    public static string Summary(ModeResult r);            // "CE", "Standalone", "Refused:<Reason>"
}

public static class RefusalMessages
{
    public static string For(RefusalReason reason, string detail);   // detail: payload path or exception text; ignored for the first two
}
```

Exact message texts (the loader logs them with the prefix `[AMC] `):

| Reason | Text |
|---|---|
| `CeLoadedAfter` | `Absolutely More Cannons was not loaded: Combat Extended is active but loads after it. Move Absolutely More Cannons below Combat Extended in the mod list and restart.` |
| `CeRequiredInThisBuild` | `Absolutely More Cannons was not loaded: this build requires Combat Extended.` |
| `PayloadMissing` | `Absolutely More Cannons was not loaded: payload not found at <detail>.` |
| `PayloadLoadFailed` | `Absolutely More Cannons was not loaded: payload failed to load: <detail>` |

- [ ] **Step 1: Write the failing tests in `Program.cs`**

`Decide(selfIndex, ceIndex, standaloneSwitch)` → expected `Summary`:

| self | ce | switch | Summary |
|---|---|---|---|
| 3 | 2 | false | `CE` |
| 3 | 2 | true | `CE` |
| 2 | 3 | false | `Refused:CeLoadedAfter` |
| 2 | 3 | true | `Refused:CeLoadedAfter` |
| 2 | -1 | false | `Refused:CeRequiredInThisBuild` |
| 2 | -1 | true | `Standalone` |

`NormalizePackageId`: `"Faryzal2020.AMCCE_copy"` → `"faryzal2020.amcce"`; `"CETeam.CombatExtended_steam"` → `"ceteam.combatextended"`; `"a_copy_steam"` → `"a_copy"`; `null` → `""`.

`FindCeIndex` (assemblies empty unless stated):
- ids `[ludeon.rimworld, brrainz.harmony, CETeam.CombatExtended, x.y]` → 2
- ids `[ludeon.rimworld, ceteam.combatextended_steam]` → 1
- ids `[ludeon.rimworld, CETeam.CombatExtended_copy]` → 1
- ids `[ludeon.rimworld, someone.cefork, x.y]`, mod 1 assemblies `[CombatExtended, 0MultiplayerAPI]` → 1
- ids `[ludeon.rimworld, ceteam.combatextended.armory]` → -1
- ids `[ludeon.rimworld, x.y]` → -1

`RefusalMessages.For`: each of the four texts above, with `detail` = `/m/Payload/CE/AbsolutelyMoreCannons.dll` for `PayloadMissing` and `boom` for `PayloadLoadFailed`.

- [ ] **Step 2: Run and see it fail**

Run: `cd "$AMC/Source/AMC.Loader.Tests" && dotnet run`
Expected: compile error, `ModeDecision` not found.

- [ ] **Step 3: Implement `ModeDecision.cs` and `RefusalMessages.cs`.**

- [ ] **Step 4: Run the tests**

Run: `cd "$AMC/Source/AMC.Loader.Tests" && dotnet run`
Expected: `ALL PASS`, exit 0.

- [ ] **Step 5: Commit**

```bash
cd "$AMC" && git add Source/AMC.Loader/ModeDecision.cs Source/AMC.Loader/RefusalMessages.cs Source/AMC.Loader.Tests && git commit -m "feat: loader mode decision and refusal messages"
```

---

### Task 7: AMC — loader mod class

**Files:**
- Create: `$AMC/Source/AMC.Loader/AMC.Loader.csproj`, `AmcMode.cs`, `LoaderMod.cs`

**Interfaces:**
- Consumes: Task 6 types.
- `AMC.Loader.csproj`: `net10.0`, `AssemblyName` `AMC.Loader`, `RootNamespace` `AbsolutelyMoreCannons.Loader`; only package `Krafs.Rimworld.Ref` `$(KrafsRefVersion)` (`ExcludeAssets="runtime"`); no Harmony, no CE, no payload reference; `OutputPath` `$(AmcModRoot)/Assemblies/`; no pdb, deps file or reference assembly in Release.
- Produces:

```csharp
public static class AmcMode
{
    public static AmcModeKind Current { get; }      // set once by the loader
    public static RefusalReason Reason { get; }
    public static string Summary { get; }            // ModeDecision.Summary(...)
    public static string PayloadPath { get; }        // null when no payload was loaded
}
public class AmcLoaderMod : Verse.Mod { public AmcLoaderMod(ModContentPack content); }   // SettingsCategory() stays empty
```

- Constructor behaviour, in order:
  1. Build the inputs from `LoadedModManager.RunningModsListForReading`: packageIds, each pack's `assemblies.loadedAssemblies` names, own index. `standaloneSwitch` = `GenCommandLine.CommandLineArgPassed(ModeDecision.StandaloneSwitch)`.
  2. `Decide`. If the mode is `CE` or `Standalone`, the payload path is `<content.RootDir>/Payload/<CE|Standalone>/AbsolutelyMoreCannons.dll`. Missing file → `Refused:PayloadMissing` (detail = the path).
  3. Load: `Assembly.LoadFrom`, `GetTypes()`, add to `content.assemblies.loadedAssemblies`, `GenTypes.ClearCache()`. Any exception → `Refused:PayloadLoadFailed` (detail = exception message, plus loader-exception messages for `ReflectionTypeLoadException`); the assembly is not added.
  4. For each non-abstract `Mod` subclass in the payload: `Activator.CreateInstance(type, content)` and store it in `LoadedModManager`'s private static `runningModClasses` dictionary under its type (plain reflection; if the field is missing, `Log.Warning` once and continue).
  5. Set `AmcMode`, then `Log.Message("[AMC] mode=" + Summary)`.
  6. On any refusal: `content.foldersToLoadDescendingOrder.Clear()`; exactly one `Log.Error("[AMC] " + RefusalMessages.For(...))`; `LongEventHandler.ExecuteWhenFinished` adds a `Dialog_MessageBox` with the same text without the prefix.

- [ ] **Step 1: Write the csproj and the two files.**

- [ ] **Step 2: Build and check references**

Run: `cd "$AMC/Source/AMC.Loader" && dotnet build -c Release 2>&1 | tail -3 && cd ../Tools/AmcBuildTools && dotnet run -- check-refs "$AMC/Assemblies/AMC.Loader.dll" --forbid CombatExtended --forbid AbsolutelyMoreCannons --forbid 0Harmony; echo "exit=$?"`
Expected: `0 Error(s)`; `exit=0`.

- [ ] **Step 3: Commit (source only; the DLL is committed in Task 8 with the layout change)**

```bash
cd "$AMC" && git add Source/AMC.Loader/AMC.Loader.csproj Source/AMC.Loader/AmcMode.cs Source/AMC.Loader/LoaderMod.cs && git commit -m "feat: AMC loader mod class"
```

The in-game behaviour of this class is tested in Task 9, once the layout it depends on exists.

---

### Task 8: AMC — switch the package layout to loader + payload

**Files:**
- Modify: payload csproj (`OutputPath` → `$(AmcModRoot)/Payload/CE/` for Debug and Release)
- Delete: `$AMC/Assemblies/AbsolutelyMoreCannons.dll`
- Create (built, committed): `$AMC/Assemblies/AMC.Loader.dll`, `$AMC/Payload/CE/AbsolutelyMoreCannons.dll`
- Create: `$AMC/LoadFolders.xml`, `$AMC/Source/build.sh`
- Modify: `$AMC/.gitignore`, `$AMC/About/About.xml`, `$AMC/README.md`, `$AMC/Source/Absolutely More Cannons - CE Version/Build.bat`

**Interfaces:**
- `LoadFolders.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<loadFolders>
  <v1.7>
    <li>/</li>
    <li>Common</li>
  </v1.7>
</loadFolders>
```

- `.gitignore`: after `!Assemblies/*.dll` add `!Payload/CE/*.dll` and `!Payload/Standalone/*.dll`.
- `About.xml`: add `brrainz.harmony` to `modDependencies` (displayName `Harmony`, `steamWorkshopUrl` `steam://url/CommunityFilePage/2009463077`, `downloadUrl` `https://github.com/pardeike/HarmonyRimWorld/releases/latest`) and to `loadAfter`; add `<forceLoadAfter><li>CETeam.CombatExtended</li></forceLoadAfter>`. Everything else, including the CE dependency and `packageId`, is unchanged.
- `Source/build.sh` and `Build.bat`: build `AMC.Loader`, then the payload, both `-c Release`, then run `check-refs` on `Assemblies/AMC.Loader.dll` forbidding `CombatExtended` and `AbsolutelyMoreCannons`; non-zero exit on any failure.
- `README.md`: a short "Building" section (the two commands, the `-p:RimWorldPath` / `-p:CombatExtendedDll` overrides) and a "Load modes" paragraph (CE before AMC → CE mode; CE after AMC or no CE → the mod refuses to load with a message).

- [ ] **Step 1: Make the changes above, delete the old DLL, and build**

Run: `cd "$AMC" && git rm -q Assemblies/AbsolutelyMoreCannons.dll && bash Source/build.sh; echo "exit=$?"; ls Assemblies Payload/CE`
Expected: `exit=0`; `Assemblies` holds only `AMC.Loader.dll`; `Payload/CE` holds only `AbsolutelyMoreCannons.dll`.

- [ ] **Step 2: Confirm nothing else referred to the old path**

Run: `cd "$AMC" && grep -rn "Assemblies/AbsolutelyMoreCannons\|Assemblies\\\\AbsolutelyMoreCannons" --include="*.cs" --include="*.js" --include="*.mjs" --include="*.json" --include="*.bat" --include="*.sh" --include="*.csproj" . | grep -v node_modules | grep -v "^./docs/"`
Expected: no output. (History notes under `docs/` are left as written.)

- [ ] **Step 3: Confirm no payload source file changed since the baseline**

Run: `cd "$AMC" && git diff --stat testing -- "Source/Absolutely More Cannons - CE Version/*.cs" | tail -1`
Expected: no output.

- [ ] **Step 4: Commit**

```bash
cd "$AMC" && git add -A Assemblies Payload LoadFolders.xml .gitignore About/About.xml README.md Source/build.sh "Source/Absolutely More Cannons - CE Version/Build.bat" "Source/Absolutely More Cannons - CE Version/Absolutely More Cannons - CE Version.csproj" && git commit -m "feat: load AMC through AMC.Loader with the payload under Payload/CE"
```

---

### Task 9: AMC — load matrix, refusal behaviour and CE regression

**Files:**
- Create: `$AMC/DevTools/dualmode/phase1.matrix.json`, `$AMC/DevTools/dualmode/broken_payload_check.mjs`, `$AMC/DevTools/dualmode/run_phase1.sh`
- Modify: `$AMC/DevTools/dualmode/ce_regression.matrix.json` (add the loader probes listed below to its case)

**Interfaces:**
- `phase1.matrix.json`: controls `ce` = Core, Harmony, CE, Harness and `plain` = Core, Harmony, Harness. Shared probes for every case:
  - `mode` → `get_static {type: "AbsolutelyMoreCannons.Loader.AmcMode", member: "Summary"}`
  - `amcDefs` → `defs {type: "ThingDef", mod: "faryzal2020.amcce_copy", limit: 5000}`
  - `harmony` → `harmony_patches {owner: "AbsolutelyMoreCannons"}`
  - `info` → `mod_info {mod: "faryzal2020.amcce"}`
  - `wins` → `windows {}`

  Cases (`R` = the regex-escaped refusal text from Task 6 with `^\[AMC\] ` in front):

  | name | mods in order | extra | baseline | expect |
  |---|---|---|---|---|
  | `ce-right-order` | Core, Harmony, CE, AMC, Harness | | `ce` | `unexpectedErrors: 0`; `mode.value: "CE"`; `amcDefs.count: {min: 1}`; `harmony.count: {min: 1}`; `info.mods.0.assemblies` contains `Payload/CE/AbsolutelyMoreCannons.dll` (use `Payload` + `CE` separately if the path separator differs) and contains `AMC.Loader`; `info.mods.0.modClasses` contains `AbsolutelyMoreCannons.TurretBarrelAnimationMod` |
  | `ce-with-standalone-switch` | same | `-AmcStandalone` | `ce` | `unexpectedErrors: 0`; `mode.value: "CE"`; `amcDefs.count: {min: 1}` |
  | `ce-wrong-order` | Core, Harmony, AMC, CE, Harness | | `ce` | `unexpectedErrors: 0`; `errorsMatching: [{R(CeLoadedAfter), 1}]`; `mode.value: "Refused:CeLoadedAfter"`; `amcDefs.count: 0`; `harmony.count: 0`; `wins` contains `Dialog_MessageBox` |
  | `ce-wrong-order-playable` | same as `ce-wrong-order` | | `ce` | `wait: "playing"`, `quicktest: true`; `unexpectedErrors: 0`; `errorsMatching: [{R(CeLoadedAfter), 1}]`; `amcDefs.count: 0`; `harmony.count: 0` |
  | `no-ce` | Core, Harmony, AMC, Harness | | `plain` | `unexpectedErrors: 0`; `errorsMatching: [{R(CeRequiredInThisBuild), 1}]`; `mode.value: "Refused:CeRequiredInThisBuild"`; `amcDefs.count: 0`; `harmony.count: 0` |
  | `no-ce-standalone-switch` | same as `no-ce` | `-AmcStandalone` | `plain` | `unexpectedErrors: 0`; `errorsMatching: [{"^\\[AMC\\] Absolutely More Cannons was not loaded: payload not found at ", 1}]`; `mode.value: "Refused:PayloadMissing"`; `amcDefs.count: 0` |

  If the control `ce` run and a wrong-order run differ only in CE's own error counts, that is fine: the baseline is a set.
- `ce_regression.matrix.json`: its case gains probes `mode` and `info` exactly as above, with `expect.probes` `mode.value: "CE"`.
- `broken_payload_check.mjs`: renames `Payload/CE/AbsolutelyMoreCannons.dll` to `.dll.bak`, writes a 64-byte file of `0x00` in its place, runs a single-case matrix (Core, Harmony, CE, AMC, Harness; baseline control `ce`) expecting `mode.value: "Refused:PayloadLoadFailed"`, exactly one error matching `^\[AMC\] Absolutely More Cannons was not loaded: payload failed to load: `, `unexpectedErrors: 0`, `amcDefs.count: 0`, `harmony.count: 0`; **always** restores the real DLL in a `finally`; exits with the matrix's exit code.
- `run_phase1.sh`: runs, in order, stopping at the first failure: `Source/build.sh`; `dotnet run` in `Source/AMC.Loader.Tests`; the phase 1 matrix; the CE regression matrix to a temp report followed by `compare_reports.mjs baseline new --case=ce-right-order --ignore=mode,info`; `broken_payload_check.mjs`; `run_scenarios.sh` to a temp file followed by `compare_scenarios.mjs`. Prints `PHASE 1 GREEN` at the end.

- [ ] **Step 1: Write `phase1.matrix.json`** and run the right-order case alone

Run: `cd "$RTH/runner" && node runner.js matrix "$AMC/DevTools/dualmode/phase1.matrix.json" --only=ce-right-order; echo "exit=$?"`
Expected: `exit=0`.

- [ ] **Step 2: Run the whole matrix**

Run: `node runner.js matrix "$AMC/DevTools/dualmode/phase1.matrix.json" --out=runs/phase1.report.json; echo "exit=$?"`
Expected: `exit=0`, six cases with `pass: true`.

If `ce-wrong-order` fails only on `wins` (no dialog), replace `LongEventHandler.ExecuteWhenFinished` in `LoaderMod` with `LongEventHandler.QueueLongEvent(() => Find.WindowStack.Add(dialog), null, false, null)`, rebuild, rerun.

- [ ] **Step 3: CE regression against the Task 4 baseline**

Run: `node runner.js matrix "$AMC/DevTools/dualmode/ce_regression.matrix.json" --out=runs/ce_regression.after.json && node "$AMC/DevTools/dualmode/compare_reports.mjs" "$AMC/DevTools/dualmode/baseline/ce_regression.report.json" runs/ce_regression.after.json --case=ce-right-order --ignore=mode,info; echo "exit=$?"`
Expected: `exit=0`: identical Harmony patch list, identical def lists for all nine def types, settings seed still `True`, no unexpected errors.

- [ ] **Step 4: Broken payload**

Run: `node "$AMC/DevTools/dualmode/broken_payload_check.mjs"; echo "exit=$?"; cd "$AMC" && git status --short Payload`
Expected: `exit=0`; `git status` prints nothing (the real DLL is back).

- [ ] **Step 5: Scenario regression**

Run: `bash "$AMC/DevTools/dualmode/run_scenarios.sh" /tmp/amc_scenarios_after.jsonl && node "$AMC/DevTools/dualmode/compare_scenarios.mjs" "$AMC/DevTools/dualmode/baseline/scenarios.jsonl" /tmp/amc_scenarios_after.jsonl; echo "exit=$?"`
Expected: `exit=0`.

- [ ] **Step 6: Write `run_phase1.sh` and run it end to end**

Run: `bash "$AMC/DevTools/dualmode/run_phase1.sh"; echo "exit=$?"`
Expected: last line `PHASE 1 GREEN`, `exit=0`.

- [ ] **Step 7: Windowed spot check (owner or agent with a display)**

Run: `cd "$RTH/runner" && node runner.js launch --windowed=1280x720 --mods=ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,ceteam.combatextended,rimtestharness.harness --no-quicktest --wait=menu --port=18620 && node runner.js screenshot path=/tmp/amc_refusal.png && node runner.js quit 0`
Expected: the screenshot shows the main menu with one message box carrying the `CeLoadedAfter` text. Also open Options → Mod settings in a right-order windowed run and confirm "Absolutely More Cannons 2" is listed.

- [ ] **Step 8: Commit**

```bash
cd "$AMC" && git add DevTools/dualmode && git commit -m "test: phase 1 load matrix, refusal and CE regression checks"
```

---

## Done when

- `bash DevTools/dualmode/run_phase1.sh` prints `PHASE 1 GREEN` on this machine.
- `node --test tests/matrix_lib.test.mjs`, `node tests/early_log.mjs` and `node tests/mod_commands.mjs` pass in `$RTH/runner`.
- A clean checkout builds with `bash Source/build.sh` (or `Build.bat`) with no local, untracked files.
- The Windows build is confirmed by the owner (the plan's commands were only run on macOS).

---

## Outcome (2026-12-05)

All tasks done on `feature/dual-mode-phase1` (AMC) and `feature/dual-mode-support` (RimTestHarness). A whole-branch review found two defects the task reviews could not see; both were fixed and re-reviewed:

- The loader now re-applies its decision when the game reloads play data in-process (language change at the main menu), through `UnityStubs.ModLoadingHooks.AfterAssembliesLoaded`.
- A leftover `Assemblies/AbsolutelyMoreCannons.dll` from the old layout gives its own refusal (`StaleAssemblyInAssembliesFolder`) that names the file to delete.

Final state: 7/7 load-matrix cases pass; corrupt, type-load-failure and stale-DLL checks pass; CE mode equals the recorded baseline (121 Harmony patches, 409 ThingDefs); a rebuild leaves the tree clean.

### Still open

For the owner:
- Run `Source\Absolutely More Cannons - CE Version\Build.bat` on Windows (never run; written on macOS).
- Look at the refusal message box in a windowed game (the agent's screenshot was covered by the debug log window).
- Confirm "Absolutely More Cannons 2" is listed under Options → Mod settings.

Found, not caused by this work:
- `DevTools/firing_accuracy.mjs` records zero shots in about 15% of runs on the pre-restructure build too (turret manned, loaded, forced target, stuck in warm-up).
- `DevTools/open_top_scenario.mjs --case=seat` is `pass:false` on the pre-restructure build.
- Combat Extended logs `… already has short hash.` errors on an in-process reload (45 alone, 101 with AMC, identical on the old layout). That is why the two CE reload cases are not in the committed matrix; they were checked by hand (409 defs, 121 patches before and after, same as the old layout).

Deferred, none blocking:
- No committed regression test for the CE-mode reload path (see above).
- `phase1.matrix.json` uses a forward-slash path in one `contains` check (fails on Windows); the `wins contains Dialog_MessageBox` check would also pass for another mod's dialog.
- No in-game case for CE under a `_steam` id (unit-tested only).
- The mode log line carries no build stamp since the informational version lost its commit hash.
- The harness DLL does not rebuild byte-identically; the matrix's single-instance guard is skipped on Windows; `matrix` accepts `wait: "none"`.
- `TurretEditor/mcp-config-sample.json` contains an absolute path with an account name (pre-existing).
- Phase 2 must read `AmcMode` only as set by the loader before the payload's mod constructor (now true) and add the `Standalone/` folder reconciliation next to the reload re-application.
