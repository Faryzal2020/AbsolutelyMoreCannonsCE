# Phase 5 research: making the automated tests faster and more reliable

Date: 2026-12-06. Game 1.7.5028 rev893 (no DLC installed: `Data/` holds only `Core`). AMC `feature/dual-mode-phase5` at
`161b4d0`; RimTestHarness at `38cd102`. Machine: Apple M1, 8 cores, 16 GB; Steam offline.

Scope: where the 45 minutes of `DevTools/dualmode/run_phase4.sh` go, measured; which changes would make the gate
faster and less flaky, each with how it would work here, what it needs, its expected saving and its risk; a ranked order;
what to do before phase 5's own tests are written. Paths are relative to the AMC repository, except `RimTestHarness/...`
(the harness repository, a sibling folder under `Mods/`) and `<RimWorld>/...` (the game folder).

Words used below. **SA** = Standalone mode (no Combat Extended, `-AmcStandalone`); **CE** = Combat Extended mode.
**Launch** = starting a game process with the harness runner and waiting for the main menu (matrix cases) or for a
playable quicktest map. **Fresh game** = `standalone_fire.mjs` `freshGame`: the harness's `new_quicktest_game`, waiting
for `Playing`, then `dev_mode`, two `set_debug` calls and the debug action "Destroy non-colonists"; every case does it
at least once, some several times (one per sub-run or per attempt). **Segment** = everything a script does from one
`new_quicktest_game` to the next (one fresh game and the work on it).

How it was measured. (1) The green gate run `gate-final-5` (AMC `6b0a6eb`): its log with the per-step minute clock,
the seconds the gate prints per case for steps 5-8, and the modification times of the per-case files that step 10's
scripts write (one file per case, written when the case ends). (2) The two failed runs `gate-final-3` and `gate-final-4`
and the two earlier green runs `gate-final-1` and `-2` of the same day. (3) My own runs, one game at a time unless
stated: a counting proxy between a scenario script and the harness (every call logged with its command, start time and
duration; the scripts' `--port` attach mode), and small probe scripts timing `new_quicktest_game`, `load_save`, the
debug action "Regenerate Current Map", single calls and ticks. All of them are in the session's scratch folder
(`p5/speed/`: `proxy.mjs`, `analyse.mjs`, `loadvsgen.mjs`, `regen.mjs`, `rtt.mjs`, `poll.mjs`, the call logs and the
scripts' JSON lines). The proxy adds one local hop per call; per-call numbers below come from direct calls unless said.

## Summary

- **The gate is mostly waiting for maps and game starts, not testing.** In the green run: about 50 game launches
  (17-31 s each) and about 300 fresh games (2-6 s each, median 3.0 s in both modes). My proxied Standalone runs of
  step 10's three scripts spent **66%** of their time inside fresh games (275 of 419 s); feature and targeting cases
  **72-81%**. The layout searches that worry everyone are cheap in time (8,000-16,000 `cell_info` calls per script, 3-6
  s) but they are where the flakiness comes from.
- **Flakiness costs more than slowness.** Of the five recorded final phase 4 gate runs, two failed on test artefacts
  (a rock on a sight line of a random map, TODO 96; a pause that landed one tick late, TODO 98), after 33 and 16.5
  minutes; the three green runs each needed 5-6 retries (14 of 16 were "no cell" setup errors on random maps). My own
  ~100 case runs for this note had two more false failures (`muzzle-edge` three setup errors in a row; CE's own
  "hunkering without suppression" error in `spray-outside-cone`) and 13 setup-error attempts.
- **Loading a prepared save is 2-3 times faster than generating a map** and gives the same map every time: SA load
  0.72-1.14 s (median 1.0) against generation 2.2-4.0 s (median 3.5); CE alone load 1.5-2.5 s (median 1.5) against 2.0-3.6
  s (median 3.0). A save does **not** load cleanly in the other mode: an SA quicktest save in CE logs 7 errors and 38
  warnings; a CE save in SA logs 420 errors. Each mode needs its own saves; each loads in its own mode with 0 errors.
- **`status` costs 31-32 ms per call in SA and 0.5 ms in CE**: the harness's `BackendName()` looks up
  `CombatExtended.Building_TurretGunCE` by name on every call, and a miss scans every loaded type. Step 10's SA scripts
  call `status` about 750 times (25-29 s).
- **Two games run side by side** (separate ports and save-data folders): 4 feature cases took 39.6 s (SA) + 58.4 s (CE)
  one after the other, 63.6 s both at once (-35% wall time). The second game logs one extra error (AMC's dev bridge
  cannot bind port 8765). An idle, paused headless game keeps 3-6 cores busy (about 17,000 frames per second; the
  game's `targetFrameRate` is ignored headless).
- **Ranked proposal** (section 3): (1) cache the harness backend name; (2) pause on arrival after
  `new_quicktest_game` and `load_save`; (3) prepared range saves per mode, made by a script, loaded instead of a fresh
  quicktest game, with fixed hostile faction and gunners; (4) one control launch per distinct matrix configuration and
  merged matrix cases; (5) one game per mode across gate steps; (6) a quick gate and skipping CE steps whose inputs
  are unchanged (owner's decision); (7) a server-side tick-and-sample command; (8) SA and CE in parallel. Items 1-3
  before phase 5's own tests are written; estimated saving of 1-6 together: about 15-20 minutes of a full gate when
  everything runs, about 30 minutes when the CE steps can be skipped, plus most of the false failures.

## 1. Where the time goes

### 1.1 Gate steps (green run `gate-final-5`, 45 minutes)

Step boundaries from the gate's minute clock, the matrix run folders' time stamps (`runner/runs/matrix_<UTC time>`) and
the modification times of the step outputs. Launches counted from the log's "launched supervisor" lines, plus the
scripts' own launches that the log does not print (step 10: one per script and mode; step 11: one per test and mode).

| Step | What | Minutes | Launches | Fresh games (estimate) |
|---|---|---|---|---|
| 0-2 | pins, build, unit tests, seam check | under 0.5 | 0 | 0 |
| 3 | phase 1 matrix (8 launches), phase 4 matrix (15), def parity x3, trader values | 7.4 | 23 (7 to a quicktest map) | 0 |
| 4 | CE regression matrix, broken payload x2, stale assembly | 2.6 | 8 | 0 |
| 5 | SA turret smoke 56 + 2 magazine cases | 4.8 | 1 | 58+ |
| 6 | 34 phase 3 cases, SA | 3.6 | 1 | 34+ |
| 7 | CE turret smoke 56 | 5.0 | 1 | 56+ |
| 8 | 23 phase 3 cases, CE | 2.5 | 1 | 23+ |
| 9 | CE scenario regression (open-top, accuracy) | 1.2 | 1 | not counted |
| 10 | feature, targeting, modes; SA then CE | 16.7 | 6 + 4 (settings case's matrices) | about 130 |
| 11 | harness tests `object_commands`, `action_commands`, both modes | 1.8 | 4 | not counted |
| | **total** | **45** | **about 50** | **about 300** |

Def parity (three runs of `def_parity.mjs`) and the trader check are Node reading report files: the gap between the
phase 4 matrix report (10:57:49) and step 4's first matrix folder (10:57:49) is under a second. They are repetition
without cost.

### 1.2 Per script and mode

Steps 5-8: the seconds the gate prints per case (each case is its own `node` process attached to the step's game).

| Script | Mode | Cases | Total s | Mean s | Median s | Max s |
|---|---|---|---|---|---|---|
| turret_smoke | SA | 56 | 253 | 4.5 | 4 | 17 |
| turret_smoke | CE | 56 | 264 | 4.7 | 4 | 12 |
| standalone_fire | SA | 3 | 23 | 7.7 | 8 | 10 |
| reload_scenario | SA | 13 | 87 | 6.7 | 5 | 13 |
| reload_scenario | CE | 9 | 46 | 5.1 | 5 | 8 |
| autoloader_scenario | SA | 13 | 67 | 5.2 | 5 | 9 |
| autoloader_scenario | CE | 8 | 39 | 4.9 | 5 | 8 |
| crafting_scenario | SA / CE | 3 / 2 | 13 / 13 | 4.3 / 6.5 | | |
| fabricator_scenario | SA / CE | 4 / 3 | 18 / 13 | 4.5 / 4.3 | | |

Step 10 (each script launches its own game; times from the per-case file times; "settings" is the feature script's
own-game case, two matrix launches):

| Script | Mode | Cases | Wall s (launch, cases, quit) | of which settings | s per case (cases only) |
|---|---|---|---|---|---|
| feature_scenario | SA | 22 | 254 | 62 | about 7.5 |
| targeting_scenario | SA | 22 | 132 | | about 4.8 |
| modes_scenario | SA | 12 | 126 | | about 8.2 |
| feature_scenario | CE | 22 | 232 | 64 | about 6.7 |
| targeting_scenario | CE | 19 | 117 | | about 4.7 |
| modes_scenario | CE | 10 | 139 | | about 11 |

A turret's smoke case is about 4 s, of which about 3 s is its fresh game (section 1.4). A phase 3 case is 4-13 s.

### 1.3 Launching a game

| Launch | Time to ready | Source |
|---|---|---|
| Matrix case to the main menu, either mode | 17-20 s (runner's own clock) | gate log, every matrix case |
| Matrix case to a quicktest map | 24 s | gate log, `ce-wrong-order-playable` |
| SA quicktest, alone | 22.0-23.6 s | gate log steps 5-6; my 2 launches |
| CE quicktest, alone | 20.2-28.2 s | gate log steps 7-9; my 1 launch |
| CE quicktest with an SA game running beside it | 31.2 s | my launch |
| `quit` until the process has exited | 0.9 s | my run |

Step 3 took 7.4 minutes for 23 launches with their probes: 19.3 s per launch all in. About 50 launches at 17-28 s are
roughly 15-18 minutes of the 45 (an estimate from these per-launch times; launches were not timed one by one).

### 1.4 The fresh game

`new_quicktest_game` runs `Root_Play.SetupForQuickTestPlay` each time (decompiled `Verse.Root_Play`): a new world
(`WorldGenerator.GenerateWorld(0.3f, GenText.RandomSeedString(), ...)`, a random seed), a random starting tile,
`mapSize = 250`, the Crashlanded scenario, then `InitNewGame`. The map's seed is
`Gen.HashCombineInt(world seed, tile)` (`Verse.MapGenerator.GenerateMap`), so every fresh game is a different
250x250 map, different colonists, different factions.

| Measure | SA | CE |
|---|---|---|
| Fresh game inside the scripts (proxy; from `new_quicktest_game` to the end of "Destroy non-colonists") | 2.2-6.3 s, median 3.07 (feature, 36 segments) | 1.8-6.3 s, median 3.0 (targeting 22, modes 12 segments); 2.5-6.3 s in a 4-case feature sample |
| `new_quicktest_game` until `Playing` (25 ms polling, alone) | 2.2-4.0 s, median 3.5 (n 5) | 2.0-3.6 s, median 3.0 (n 5) |
| the same with the other mode's game running | | 4.0-5.5 s, median 5.0 |
| debug action "Regenerate Current Map" (same world and tile) | | 1.9-2.1 s (n 3) |
| debug action "Run Map Generator...\Encounter" (a second 250x250 map, same world) | | 1.8 s, 0 errors |

So about two thirds of a fresh game is generating the 250x250 map and about one third the world and the rest. The CE
values cluster at 3 s and 6 s because a `status` call made during a long event only returns when the event lets the
main thread run (`poll.mjs`: polls return after about 0.47 s or up to 3.5 s); `waitPlaying`'s 500 ms sleep is not the
cause. Regenerating the same tile twice gave the same terrain, roofs and non-pawn things in 441 of 441 sampled cells;
the animals differed (58 and 63 pawns).

Gate total, from the counts in 1.1 and these medians: about 300 fresh games x about 3 s = about 15 minutes, more with
the 6 s tail and retries.

### 1.5 Inside a case: the harness calls (proxy, my runs)

Standalone, one long-lived SA game, `--case=all` of each script (the settings case is left out in attach mode):

| Script (SA) | Cases | Segments | Total s | Fresh games s (share) | Layout search calls (`cell_info`, `find_cell`) / s | Tick calls / ticks / s | `status` calls / s | All calls |
|---|---|---|---|---|---|---|---|---|
| feature_scenario | 21 | 36 | 174.4 | 140.5 (81%) | 8,228 / 3.2 | 5,414 / 30,194 / 8.9 | 209 / 8.7 | 22,929 |
| targeting_scenario | 22 | 25 | 131.3 | 94.7 (72%) | 16,314 / 5.7 | 4,639 / 12,895 / 5.7 | 167 / 6.9 | 32,595 |
| modes_scenario | 12 | 12 | 113.9 | 39.7 (35%) | 5,003 / 2.5 | 18,421 / 68,023 / 19.3 | 380 / 13.1 | 55,146 |

CE, one long-lived CE game:

| Script (CE) | Cases | Segments | Total s | Fresh games s (share) | Search calls / s | Tick calls / ticks / s | `status` calls / s | All calls |
|---|---|---|---|---|---|---|---|---|
| targeting_scenario | 19 | 22 | 120.0 | 86.6 (72%) | 12,753 / 4.6 | 4,458 / 11,037 / 9.1 | 154 / 1.2 | 28,536 |
| modes_scenario | 10 | 12 | 125.5 | 45.9 (37%) | 8,733 / 4.4 | 18,984 / 69,951 / 23.6 | 382 / 0.6 | 59,873 |
| feature_scenario (4 cases) | 4 | 10 | 58.4 | 47.8 (82%) | 1,445 / 0.6 | 2,137 / 6,827 / 2.7 | 49 / 0.9 | 6,158 |

Per call, measured directly on a fresh game (`rtt.mjs`): `cell_info` 0.50-0.58 ms; `tick n=1` 0.66-1.13 ms;
`tick n=600` 31-89 ms; `tick n=6000` 336-813 ms (about 7,000-18,000 ticks a second on a quicktest map with no
fighting); `log` 0.6 ms; `status` **31-32 ms in SA** (a fresh SA game and a long session alike) and 0.46-0.61 ms in CE.

The `status` cost, by reading: `status` returns `backend = TurretCommands.BackendName()`
(`RimTestHarness/Source/RimTestHarness/Commands.cs:379`), which calls `Reflect.T("CombatExtended.Building_TurretGunCE")`
= `AccessTools.TypeByName` on every call (`TurretCommands.cs:47-49`, `Reflect.cs:11`); without CE the lookup misses and
scans every loaded type (the comment on `BackendType`, `TurretCommands.cs:32-35`, says so; that method caches hits but
`BackendName` does not use it).

What the numbers say about each script: feature and targeting are fresh-game bound; modes is call bound (its
`aim-after-turn` case alone made 23,088 calls in 26.4 s: 7,547 single ticks with reads after each; `burst-size` 13,801
calls in 18.7 s). Layout searches are fast; they matter only through the setup errors they produce.

### 1.6 Retries and failures

| Run | Result | Retries (kind) | Lost |
|---|---|---|---|
| gate-final-1 (`d10d8bf`) | green, 45 min | 5 (5 setup-error: 4 "no clear line", 1 target on Marsh) | |
| gate-final-2 (`ecf6b8e`) | green, 44 min | 6 (5 setup-error, 1 no-launch: TODO 95) | |
| gate-final-3 (`2a7cf31`) | failed at step 10 after 33 min | 1 setup-error before the failure | `closest-first` and `toggle-off` failed together; one cause a rock on a sight line of that map (TODO 96) |
| gate-final-4 (`e3b4a06`) | failed at step 6 after 16.5 min | 0 | `save-load-mid-reload`: the pause after the load landed one tick late (TODO 98) |
| gate-final-5 (`6b0a6eb`) | green, 45 min | 5 (4 setup-error, 1 no-launch) | |

The retries themselves are cheap (in run 5: `sparks` +4 s, `muzzle-edge` +35 s, two `hold-until-empty` +5 s each,
`aim-distance` +10 s: about 1 minute). The failures are not: 49.5 minutes lost in two runs, so five runs took 183.5
minutes for three green results. My own runs for this note (104 case runs): 13 setup-error attempts ("no cell"
for a fixed layout, "no clear 81-cell line", "no open ground at the map edge"), and two false failures:
`feature_scenario muzzle-edge` (SA) ended on three setup errors (east, south, north edge each without open ground) and
`targeting_scenario spray-outside-cone` (CE) failed `noErrors` on Combat Extended's own "is hunkering without
suppression, this should never happen" (the error TODO 91 records).

### 1.7 What runs more than once

| Repeated | Times per gate | Cost each | Note |
|---|---|---|---|
| matrix control `ce` (CE + harness, main menu) | 7 (phase 1, phase 4, CE regression, broken payload x2, stale assembly, settings-ce) | about 19 s | same configuration every time; its error list is the baseline |
| matrix control `plain` | 2 | about 19 s | |
| case `ce-right-order` (CE + AMC) | 3 (phase 1, phase 4, CE regression) | about 20 s | different probes each; same mods and arguments (the CE regression one writes one file first) |
| cases `no-ce`, `no-ce-reload` (phase 1), `no-ce-no-switch` (phase 4) | 3 | about 19 s | same mods, no extra argument; `no-ce-reload` reloads play data, so it would have to run last in a merged game |
| cases `standalone-load`, `standalone-reload` (phase 4) | 2 | about 19 s | same mods and `-AmcStandalone` |
| def parity | 3 | seconds | Node only |
| a quicktest launch per scenario script and mode in step 10 | 6 (plus 4 for step 11, 1 for step 9) | 22-28 s | steps 5+6 and 7+8 already share one game each |
| a fresh 250x250 world and map per case and per attempt | about 300 | 2-6 s | section 1.4 |

## 2. Options

### a. Prepared, reusable test maps saved as save files

**How it would work here.** A generator script per mode launches a game, builds each range, and saves it with the
harness's `save_game`; the scenario helpers get a `loadRange(h, name)` that copies the save into the session's
`Saves/` folder (or the generator writes straight into a cache folder that every launch's save-data folder points to),
calls `load_save`, waits for `Playing`, and then does what `freshGame` does after the map exists (dev mode,
`unlimitedPower`, `enableStoryteller` off: these are process statics, not saved). Cases then use known coordinates.
Suggested ranges (each per mode):

| Range | Content | For |
|---|---|---|
| `range-flat` | a large cleared, unroofed, unfogged area of one terrain (no rock, chunk, plant, filth, animal), map edge open on all sides, the colonists kept or removed | smoke, feature, targeting, modes, phase 5 accuracy, penetration, explosions, fragments |
| `range-two-maps` | `range-flat` plus a second map generated in the same world | phase 6 cross-map shelling |
| `range-colony` | colonists known capable of violence, a stockpile zone, a work bench area (vanilla things only) | reload, autoloader, crafting, fabricator cases (they spawn AMC things themselves) |
| `range-walls` | fixed wall, sandbag and roof layouts at known cells | line of fire, view transfer, gun shield, indirect fire over walls |

**Facts established by experiment.**

| Question | Result |
|---|---|
| Load time against generation | SA: load 0.72-1.14 s (median 1.0, n 5) against `new_quicktest_game` 2.2-4.0 s (median 3.5). CE alone: load 1.5-2.5 s (median 1.5) against 2.0-3.6 s (median 3.0). With the other mode's game running: CE load median 2.5 s against generation 5.0 s. A CE save with two 250x250 maps: 4.0 s. |
| Errors on loading in the same mode | 0 errors, 0 warnings in both modes (5 loads each). |
| SA save loaded in a CE game | loads (backend CE, 250x250), **7 errors** per load ("Apparel_FlakPants/FlakVest/FlakJacket ... is made from stuff but has no stuff set. Setting default stuff.": Combat Extended makes that apparel stuffable) and 38 warnings ("Replaced verb CombatExtended.Verb_ShootCE/... may have been changed through a version update or a mod change"). The quicktest save holds colonists' and world pawns' gear. |
| CE save loaded in an SA game | loads, **420 errors** per load (references to CE ammo, CE research projects and CE apparel defs that do not exist, null dictionary keys) and 80 warnings. |
| What the game does headless when the mod list differs | Nothing interactive: the harness's `load_save` calls `GameDataSaveLoader.LoadGame(name)`, which queues the load directly (decompiled `Verse.GameDataSaveLoader.LoadGame`); the version and mod-mismatch dialogs come only from `CheckVersionAndLoadGame` (`PreLoadUtility.CheckVersionAndLoad`), the UI path. `ScribeMetaHeaderUtility.LoadGameDataHeader` sets `modListChanged` and logs one **warning** "Loaded file (Map) is from version ..." only when the game build differs. Missing defs and classes become errors (above). |
| Size | SA quicktest save 3.2 MB (0.77 MB gzipped); CE 15.3 MB (1.37 MB gzipped; 29,134 `<thing>` entries against 4,404 in SA); CE two-map save 32 MB. |
| What AMC puts in a save without AMC things | its map components by class name: 5 in SA (`MapComponent_TurretSmokeManager`, `_OpenTopSeats`, `_NuclearDetonationManager`, `_ImpactDecalManager`, `_FabricatorBubbles`), 7 in CE (also `_BallisticsOverlay`, `_TurretTargetingOverlay`). No AMC def is referenced when the save holds no AMC thing. |

**Saving.** Per fresh game about 2 s (SA) and 1.5-2 s (CE, more against the 6 s tail): about 300 x 1.5-2.5 s = 8-12
minutes per gate. In flakiness: the "no cell / no clear line / no open ground / target on Marsh" setup errors (14 of
the 16 retries of the three green runs, 10 in my runs, one of my false failures) disappear once each case's layout has
been checked once on the range; TODO 96's kind (a rock on a sight line of one map) cannot occur on a cleared area. A
range could also be smaller than 250x250 and load faster (not measured).

**Upkeep and risks.** A save is tied to the mode (above). It depends on the game build (a warning on load, back-
compatibility code runs; a load across a real game update was not tried), on CE's version (CE saves CE comps and
world components), on AMC's map component class names and on the harness. So the saves should be **regenerated by a
script, not committed**: keyed by the game's `Version.txt`, the CE DLL hash, the AMC payload hashes and the harness DLL
hash, generated into a git-ignored cache when the key changes (one launch per mode, about 30 s each plus a few seconds
per range). Committing them would add 4-17 MB per range raw (0.8-1.4 MB gzipped) and still go stale on updates.
Ranges must hold no AMC thing (ammo stacks, turrets) so that AMC def changes do not touch them; cases spawn those.
Cases that rely on random variety lose it (one map instead of many): the phase 4 scripts' random placement has found
real tooling bugs (TODO 96), but by chance, not by design.

**Needs.** A harness command to clear an area (destroy non-pawn things, set terrain, clear roof and fog in a rectangle;
today there are `destroy_thing` per thing and `set_roof` (`ActionCommands.cs:116`), no terrain command, and the game's
"Set terrain (rect)" is a mouse tool); a generator script per mode; `loadRange` in `standalone_fire.mjs` next to
`freshGame`; the pause-on-arrival of option g; and a per-case review of the layout constants (terrain needs: `decals`
not on Marsh, `nuclear` needs flammable ground or its wood, `muzzle-edge` needs open ground at the map edges, `nuclear`
a 108-cell line). Work: a few hours for the harness command and the generator, then each script moved over with a
run in both modes.

### b. A generated flat test map instead of a saved one

**How it would work here.** A harness command makes a new map in the running game with a test-only
`MapGeneratorDef` whose steps lay one terrain and nothing else, on a fixed tile, at a chosen size, then removes the old
map (`Game.DeinitAndRemoveMap`). The game already has the pieces: `MapGenerator.GenerateMap(size, parent, generatorDef,
...)` (decompiled `Verse.MapGenerator`), the debug actions "Run Map Generator..." (a settlement parent on a random
buildable tile and `GenerateMap`), "Generate Pocket Map..." (`PocketMapUtility.GeneratePocketMap`, 100x100) and the
hidden "Generate Map" (`GetOrGenerateMap` at 50x50) (decompiled `Verse.DebugActionsMapManagement`). Core defines only
four generators (`Base_Faction`, `Base_Player`, `Encounter`, `EscapeShip`); a flat one would be the harness's own def.
A quicktest game with a fixed seed is the other route: `SetupForQuickTestPlay` hard-codes a random seed and size 250,
so it would need the harness's own copy of it.

**Compared with (a).**

| | (a) saved range | (b) generated flat map |
|---|---|---|
| Time per case | 1.0 s (SA), 1.5 s (CE) measured | not measured; a full 250x250 Encounter map takes 1.8 s, a flat small map should take less |
| Determinism | everything: terrain, colonists, factions, world | terrain by construction; colonists, factions and the world are whatever the game holds |
| State between cases | a new `Game` per load (as today) | the `Game` (world pawns, factions, game components) carries over between cases |
| Both modes | one save per mode | one command for both |
| Upkeep | regenerate on game, CE, AMC or harness change | harness C# that tracks `MapGenerator`'s API |
| Cross-map | a two-map save (4.0 s load, CE) | a second generated map (1.8 s for a 250 Encounter map, 0 errors) |

The two combine: the generator script of (a) can build its ranges with (b)'s command (or with an area-clearing
command on a quicktest map) and save them; a case loads the save. Recommendation: (a) with an area-clearing command
first; (b) only if loads prove too slow for phase 5's statistical cases.

### c. Fewer game launches

| Change | Launches saved | Minutes | Risk |
|---|---|---|---|
| Steps 5, 6 and 10-SA in one SA game; 7, 8 and 10-CE in one CE game (the scripts' `--port` attach mode exists; the settings case keeps its own games) | 6 | about 2.5 | state that outlives a case (below) |
| Step 9 and step 11 attached to those games | up to 5 | about 2 | `run_scenarios.sh` and the harness tests launch their own today |
| Each matrix control run once per gate per configuration (the `ce` control 7 times, `plain` 2) | 7 | about 2.2 | none if the configuration (mods, arguments, files, payload) is the same |
| Matrix cases with the same configuration merged into one launch (`ce-right-order` x3; `no-ce`, `no-ce-reload`, `no-ce-no-switch`; `standalone-load`, `standalone-reload`) | 4-5 | about 1.5 | a reload case must run last; error baselines become per launch, not per case |

What leaks between cases in one game today (each case already starts a new `Game`, so map, world and game
components do not): process statics, i.e. `Log.ErrorOnce` keys (TODO 92: `step-throws` must be last or alone; CE's
"is incapable of violence" line is logged once per process, TODO 5), AMC mod settings and def fields that a case
changes (view-transfer puts its comp properties back; the settings case uses its own games), harness statics
(`pawn_hold`'s held pawns, TODO 80; an open telemetry run, which the scripts stop first), and Node-side caches inside
one script process (`minRangeByDef`). Merging steps does not add a new kind of leak; it lengthens the chain over which
an ErrorOnce key or a forgotten def change can hide an error.

### d. Running game instances in parallel

**Measured** (an SA game on port 18700 and a CE game on 18710, separate `-savedatafolder`s): both started and ran;
the CE launch took 31.2 s with the SA game idle beside it (20.2 s alone). Four feature cases (`barrel, smoke, sparks,
muzzle-edge`): SA alone 39.6 s, CE alone 58.4 s, **both at once 63.6 s and 63.4 s**, so 98 s of serial work in 63.6 s
(-35%). Fresh games slowed from about 3 s to 3-6 s (SA) and 5 s (CE generation median). One sample; the maps differ
per run.

**What stops or disturbs two games at once:**

| Item | Finding |
|---|---|
| Steam | offline mode: no problem seen. |
| AMC's dev bridge | `DevAgentBridge` binds a fixed `127.0.0.1:8765` (`Source/AbsolutelyMoreCannons/Shared/DevAgentBridge.cs:29, 187`); the second game logs one error, "[AMC DevAgentBridge] TcpListener failed on port 8765: Address already in use" (seen: 427 errors at its start against 426). Scenario cases count errors after their own setup and do not see it; a matrix case compares all its errors with its control and would. Needs a configurable or disabled bridge under the harness (it is also TODO 22, "before release"). |
| Harness port | the harness binds the `-TestPort` given, or the next free one of ten (`HarnessServer.cs:30-47`): no conflict with distinct ports. |
| Save-data folder | per instance already (`-savedatafolder`); `runner/.last-session` is one file, so commands without `--savedata` go to the last launched game. |
| Player.log | one path for every instance (`status.logPath`, the game's one log file in the user's Library folder); both write it. The harness's own log capture is in-process and unaffected; `tail-log` and any reading of Player.log are. |
| "One game at a time" guards | `run_phase4.sh` `game_running` / `wait_no_game`, the runner's `matrix` `waitForNoGame`, `feature_scenario.mjs` `launchGame`, `run_scenarios.sh` all wait for or refuse any game of this install. They would have to key on the port or the save-data folder. |
| CPU | an idle, paused headless game used 294-580% CPU (top samples); its frame counter rose about 17,000 a second; `Application.targetFrameRate` reads 60 and setting it to 30 changed nothing. Two games compete for the 8 cores even while one is idle. Whether a sleep in the harness's per-frame hook would cut this was not tried. |
| Memory | 1.4 GB resident per game; two fit in 16 GB. |

**Expected saving.** Running the SA half (steps 5, 6, 10-SA) and the CE half (7, 8, 9, 10-CE) side by side, with the
matrices split likewise: on the measured ratio, the about 35 minutes of game work would take roughly 23-25; not
measured on the whole gate. **Risk:** timing-sensitive cases (the game runs in real time between harness calls until
paused, TODO 53) see a busier machine; the late-pause flake (TODO 98) would likely get more frequent unless option g's
pause fix comes first. **Work:** medium (guards, ports, the bridge, the gate's step split).

### e. Tiered gates

**A quick gate** for the area a change touches: build, unit tests, seam check, the CE payload pin, and the scenario
scripts of that area in SA with `--case=` (attached to one game), plus `turret_smoke.mjs --only=` a handful of turrets.
From the per-case times: about 5-8 minutes. **The full gate** before a merge, as today.

**What is pure repetition, and what could be skipped when its inputs are unchanged:**

| Part | Minutes | Its inputs | Skippable when |
|---|---|---|---|
| def parity x3, trader values | seconds | the matrix reports | never worth skipping |
| phase 1 + phase 4 matrices, CE regression, broken payload, stale assembly | about 10 | `Assemblies/` (loader), both payloads, `Common/Defs`, `Patches/`, the harness DLL, CE's DLL, the game build | all of these unchanged since the last green run |
| CE steps 7, 8, 9 and the CE half of step 10 | about 17 | the CE payload (pinned by hash), `Common/Defs`, `Patches/`, the loader, the harness DLL and the CE-relevant scripts, CE's DLL, the game build | all of these unchanged since the last green CE run |

The phase 4 plan already keeps the CE payload byte-identical outside two owner-approved tasks
(`docs/archive/superpowers/plans/2026-12-05-dual-mode-phase4-shared-features.md`, line 25); if phase 5 does the same and leaves
`Common/Defs` alone, most phase 5 tasks would leave every CE input unchanged. **Risk:** an input outside the key (a
Steam update of CE or of the game while offline mode is off; the memory notes record one game update mid-work), and
fewer samples of the known-flaky CE cases, so a flake rate change goes unseen longer. A full run before the merge keeps
both in check. **Work:** small (a hash file written by a green run and a check at the start of each skippable step).
This is the owner's decision.

### f. Faster ticking and shorter cases

Ticks are cheap: a `tick` call costs 0.66-1.13 ms for one tick and about 0.06-0.14 ms per tick in a long call (6,000
ticks in 0.34-0.81 s). Fixed negative windows (600, 1,500 ticks) cost well under a second each. Larger steps would cut
little except where the scripts step one tick at a time and read state after each: `modes_scenario` made 18,000-19,000
tick calls and 19,000-20,000 `read_object` and 10,000-11,000 `events` calls per mode (about 45-50 s of its 114-126 s);
`feature_scenario` 5,414 tick calls (8.9 s). A server-side command that ticks one tick at a time, samples named members
or events after each, and stops on a condition (count, event, member value) would turn thousands of round trips into
one: an estimated 40-60 s per mode in `modes_scenario` (not measured). Larger fixed steps would change what the cases
sample (several are per-tick by design: aim timing, burst pacing). Work: medium (harness command and its test, then
the per-tick loops moved).

### g. Removing known flakiness at the source

| Source | Seen | Fix | Needs |
|---|---|---|---|
| The game runs in real time after `new_quicktest_game` and after `load_save` until something pauses it; the pause lands late | TODO 53 (`fcs-no-range` read-backs, `object_commands`), TODO 98 (one tick after a load; a gate failure), TODO 91, TODO 97's robustness note | the harness pauses in the same frame the game becomes playable (an option `pause: true` on `new_quicktest_game` and `load_save`, or always), and `freshGame` / `saveAndLoad` rely on it | small harness change and a test; changes every case's start (no real-time ticks before the first command) |
| Random maps | 14 of 16 green-run retries, TODO 96 (gate failure), TODO 81, 79, TODO 49's terrain, my `muzzle-edge` false failure | option a | |
| Random hostile faction: `faction: 'hostile'` is `FactionManager.RandomEnemyFaction` (`Commands.cs:132-135`) | TODO 95 open question (was the target's faction hostile?) | name a faction def (`FactionArg` already accepts a `FactionDef` name), fixed in a prepared save | script change |
| Random gunners and targets: `spawn_pawn` generates any pawn | TODO 5 (incapable of violence; now re-rolled), TODO 46 (an unprotected colonist killed by a Bullet 20) | prepared colonists in `range-colony`, or a `seed` argument on `spawn_pawn` (generate under `Rand.PushState(seed)`) | harness argument or prepared save |
| CE's own errors in random combat ("hunkering without suppression", the suppression error of TODO 35) | TODO 91, my `spray-outside-cone` | an allow-list of CE's known error texts with one printed retry, as `ceSuppressionRetry` does for TODO 35 | script change |
| `Log.ErrorOnce` keys outlive a retry | TODO 92 | `step-throws` in its own game | script change |
| `status` slow in SA | not a flake; 31 ms a call | cache the backend name once the payload has loaded (as `BackendType` caches) | one-line harness change |

## 3. Ranking and order

Saving per unit of work, highest first:

| Rank | Option | Saving per full gate | Flakiness | Work |
|---|---|---|---|---|
| 1 | Cache `BackendName` in the harness | about 0.5-1 min (750 SA `status` calls in step 10 alone at 31 ms) | none | minutes |
| 2 | Pause on arrival after `new_quicktest_game` and `load_save` (g) | about 0 | removes TODO 53/98's class (one of two failed final runs) | an hour or two, harness and helpers |
| 3 | Prepared range saves per mode, `loadRange`, area-clearing command, fixed hostile faction and gunners (a, g) | 8-12 min | removes map-random setup errors and sight-line surprises (most retries, one failed run, one of my false failures) | a few hours, then a pass over every script |
| 4 | Matrix: one control launch per configuration, merged same-configuration cases (c) | 3-4 min | none | small to medium (runner, matrix files) |
| 5 | One game per mode across gate steps (c) | 2.5-4.5 min | small risk of leaks | small (gate) |
| 6 | Quick gate; skip unchanged CE steps and matrices (e) | 17-27 min on qualifying runs | fewer samples of flaky CE cases | small; owner's decision |
| 7 | Tick-and-sample command (f) | about 1.5-2 min | none | medium |
| 8 | SA and CE in parallel (d) | about 10-12 min (estimated from a 4-case sample) | more timing pressure | medium; needs 2, the bridge port and the guards first |

**Before phase 5's own tests are written** (so they are born on the faster base): 1, 2 and 3, in that order, and with
them the conventions phase 5's cases should follow: start from a named range, use fixed coordinates, spawn hostiles of
a named faction, take gunners from the range's colonists, never rely on the game staying paused unless the harness
paused it. Phase 5's combat cases (accuracy, penetration, explosions, fragments, airburst) are statistical and will fire
many shots: they gain most from a fast reset to a known range and from 7. CE's reference numbers for them could be
measured once into a baseline file (as `baseline/scenarios.jsonl` is for step 9) rather than re-measured in every gate.
Phase 6's cross-map shelling needs `range-two-maps` (a second map costs 1.8 s to generate; TODO 80 must be fixed first).

**Can wait:** 4 and 5 (any time; independent of the test code), 6 (needs the owner's decision), 7 (when a phase 5 case
is call bound), 8 (last; after 1, 2 and the guard and bridge changes).

## 4. Not established

- How fast a smaller range (for example 100x100) generates or loads; all measurements are of 250x250 maps.
- Whether a save with no colonists' or world pawns' gear loads into the other mode without errors (the quicktest saves
  do not: 7 errors one way, 420 the other); whether a save loads cleanly across a real game update.
- What exactly the game logs when a saved AMC map component class no longer exists (a rename between payloads).
- Whether a sleep in the harness's per-frame hook would bring an idle game's CPU down, and whether two parallel games
  raise the flake rate; the parallel saving rests on one 4-case sample.
- The cause of the CE fresh games' 6 s tail (a long event after `Playing` is the likely reading of the polls; not
  traced).
- The saving of a tick-and-sample command (estimated from call counts, not built).
- Whether the proxy's extra hop changed the per-script totals of section 1.5 (per-call costs were measured directly;
  my unproxied comparison is the gate's own times, which are of the same order: e.g. SA targeting 4.8 s per case in the
  gate, 6.0 s per case proxied with three retries).
- The per-launch times of step 11 and step 9 (the log does not print them; 1.8 and 1.2 minutes per step in all).
