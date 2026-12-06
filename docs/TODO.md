# To do after all phases

Problems found during the dual-mode work that do not block it. They are parked here and will be investigated once all phases are done. Add new ones as they turn up; each entry says what was seen, the evidence, and when. An item's number is permanent (scripts, plans and other items cite it as "TODO n"), so items are grouped by subject, ascending within each group, and a new item takes the next free number.

Not on this list: the checks only the owner can do (Windows `Build.bat`, the refusal dialog in a windowed game, the Options listing). Those are in the "Outcome" section of [the phase 1 plan](superpowers/plans/2026-12-04-dual-mode-phase1-loader.md).

## Before release

Items that must be settled before a public release, whatever else is parked. "Before release" means before any publication of the mod, interim builds included (a CE-only build put out before the dual-mode work is finished counts: its CE payload carries the same code).

### 13. `TurretEditor/mcp-config-sample.json` holds an absolute path with an account name

- Pre-existing. Replace with a placeholder before the release.

### 22. `DevAgentBridge` lets any local program control the running game

- **Seen:** 2026-12-04, phase 2 research (section 7.3); restated 2026-12-05 by the phase 3 Task 8 review, which found the scope below.
- **Evidence:** `Shared/DevAgentBridge.cs` starts a `TcpListener` on 127.0.0.1:8765 from a static constructor on every game start, for every player, in both payloads: no Dev Mode check, no setting, no build flag and no token. Its endpoints change the running game: `/spawn`, `/load`, `/godmode`, `/tick`, `/screenshot`, `/reflect` (reads and writes members by name), among others. Any program on the same computer can call them, and so can a web page the player has open, through a browser request to localhost. It also patches `Root.Update`/`Root.OnGUI` (its two Harmony patches are in the pinned counts of `DevTools/dualmode/phase3.matrix.json`). Pre-existing; phase 3 did not change it.
- **Why it is still on:** the test tooling depends on it being reachable in a headless game: `DevTools/dualmode/fabricator_scenario.mjs` drives the Ammo Fabricator through it, in both modes, in `run_phase3.sh`.
- **Decision for the owner:** how to gate it so that players never get it and the tests still do (a build flag that leaves it out of release builds, a launch argument such as the `-AmcStandalone` switch, Dev Mode, a mod setting, or a token), and whether to change the fabricator scenario accordingly.
- **Scope (2026-12-05, phase 3 final review):** "before release" here means before any publication, interim CE-only builds included: the bridge is in shared code, so the CE payload has it as well.
- **Decided 2026-12-06 (owner):** low priority, on the condition "if our testing process doesn't require it". The testing does use the bridge today (the fabricator scenario, in both modes), so nothing changes now; gating it before any publication is still owed.

### 36. Standalone: a dev-mode debug action ships in the Standalone payload

- **Seen:** 2026-12-05, phase 3 final review.
- **Evidence:** `Source/AbsolutelyMoreCannons/Standalone/Util/AmmoDebugActions.cs` adds "Load selected ammo from nearest stack" (debug actions menu, category "AMC Standalone", Dev Mode only) to every Standalone build. It loads the selected turrets from the nearest stack without a pawn. `standalone_fire.mjs` `magazine-rules` needs it to load a walled-in turret no colonist can reach (phase 3 ruling 7). Not in the CE payload.
- **Decision for the owner:** keep it (Dev Mode only, harmless), or leave it out of release builds (a build flag), and if so give the test another way to load that turret (a harness command).

## Tests and the phase 1 gate

### 1. Open-top `front` case fails about a third of runs

- **Seen:** 2026-12-04, game 1.7.5028, `DevTools/open_top_scenario.mjs --turret=Turret_20mmFlak38_Base --case=front`.
- **Evidence:** real failures per valid run: 11/28 on merged `testing` (570b588), 9/27 on ec48da5 (old layout, no loader), 4/17 on b2a99ba (old layout, no loader). Same rate with and without the loader.
- **What happens:** the shooter's first shots hit the gunner's head above the shield, the gunner goes down, shooting ends, and no round ever reaches the shield. The test needs at least one shield or hull hit, so it reports `pass:false` with `stops: 0, onTurret: 0, belowShield: 0`.
- **Effect:** `DevTools/dualmode/run_phase1.sh` fails at the scenario step roughly this often. It does not retry this case.
- **Not known:** whether the game update from 1.7.5026 raised the rate, or earlier green runs were luck.
- **Ideas:** retry or class as inconclusive when no round reached the shield; or make the gunner unkillable for the test; or aim at the shield height.

### 2. Open-top `rear` (and `front`) exit as a failure when the turret is near the map edge

- **Seen:** 2026-12-04, same script.
- **Evidence:** `turret_order_attack {"x":44,"z":260} failed: cell (44, 0, 260) is out of bounds for map 0 (250x250)`, 9 times in 116 runs.
- **What happens:** `faceTurret` orders an attack on a cell 20 away without checking the map bounds. The error is not a `SetupError`, so the script exits 1 (real failure) instead of 2 (setup error), and the gate does not retry it.
- **Ideas:** clamp the cell to the map, or pick the spawn cell further from the edge, or raise a `SetupError`.

### 3. Open-top setup error "no clear cell found"

- **Seen:** throughout phase 1; 8 times in 116 runs on 2026-12-04.
- **What happens:** map-random; the script exits 2 and the gate retries up to 3 times, then reports the case inconclusive.
- **Ideas:** a fixed map seed, or clearing an area instead of searching for one.

### 4. Open-top `seat` case usually fails, and sometimes passes

- **Seen:** phase 1, on the build from before any dual-mode change; still `pass:false` on 2026-12-04; the recorded baseline (`DevTools/dualmode/baseline/scenarios.jsonl`) has it as a failure.
- **Pass condition** (`DevTools/open_top_scenario.mjs`, case `seat`): at least one hit on the gunner lands on the seat, i.e. within 0.5 cells of the seat point and nearer to it than to the turret's centre.
- **2026-12-05, five recorded full gate runs of phase 3:** in four the case failed with 0 of 3, 5, 2 and 2 gunner hits near the seat; in one (a controller's run on `e7e2b13`) it passed with 1 of 3. So it is a probabilistic test whose baseline is "fail": 1 pass in 5 runs. `open_top_scenario.mjs` and the CE payload did not change in phase 3.
- **Gate:** since 2026-12-05 `run_phase3.sh` step 9 tolerates a flip of this case (printed as known flaky with a pointer here), like `front` and `rear` (items 1, 2). `run_phase2.sh` did not (both gates are retired since phase 4; `run_phase4.sh` keeps the tolerance).
- **Not known:** whether the seat mechanic or the test's threshold (0.5 cells) is wrong.

### 5. CE-mode turrets that fire no shot: explained, a gunner incapable of violence (test artefact)

- **Seen:** phase 1 (game 1.7.5026): `DevTools/firing_accuracy.mjs` recorded zero shots in 7 of 40 runs on the old layout and 5 of 35 on the new one (the turret manned, loaded and given a forced target, then staying in warm-up). Phase 2 (2026-12-04, `DevTools/dualmode/turret_smoke.mjs`, CE mode, all 56 turrets): 5, 8 and 7 turrets per run needed more than one attempt, and once `Turret_37mmFlakM42_Base` fired nothing in 3 attempts in a row. Phase 3 (2026-12-05, `run_phase3.sh` step 7): 6 to 8 turrets per run; the no-launch snapshots showed the turret beginning a burst again and again (32 `burst_begin` events and no shot in 3000 ticks on `Turret_75mmPak40_Base`).
- **Explained** (2026-12-05, phase 3 final review and fix wave): every stalled attempt (45 in five recorded CE runs) was on a manned turret, and the gunner was a random colonist (`spawn_pawn` generates a pawn with no constraint). Combat Extended's verb refuses to fire for a shooter who is incapable of violence (the log showed "… is incapable of violence" on the first stall of a game), and a fair share of generated colonists are (4 of 30 in the two runs of the harness test of 2026-12-05; earlier reviews estimated about 1 in 5). Phase 1's 15% fits the same cause. Not something players meet: AMC's manned turrets declare `manWorkType` Violent (`Common/Defs/ThingDefs_Buildings/TurretBuilding_Base.xml`), so the game's own menu does not let such a pawn man them; the harness gives the job directly.
- **Caveat on the evidence:** in the older recorded snapshots the "incapable of violence" log line appeared in only 3 of about 31 no-launch attempts, because the game logs that line once per process. The evidence for the explanation is the measurement after the fix (0 of 112 attempts without a shot), not the log line.
- **The fix (scripts only):** the gunner of every manned turret is now a colonist capable of violence (`standalone_fire.mjs` `spawnGunner`, which re-rolls until RimTestHarness reports `pawn.incapableOfViolence` false; also used for the gunners of `reload_scenario.mjs` and of `ce_fragment_suppression_repro.mjs`). Measured after the fix: two full CE-mode turret smokes, 56 of 56 turrets on the first attempt in both, **0 attempts without a shot in 112** (before: 6 to 8 turrets per run).
- **How the gate handles it now:** CE mode has the Standalone rule (item 30): an attempt that launches nothing and fails no other check records a snapshot and gets ONE retry; `run_phase3.sh` step 7 (`ce_smoke_check.mjs`) fails if the retry launches nothing too or if more than 2 of the 56 turrets needed a retry, and prints every retry with its snapshot (`no-launch/ce.smoke.<turret>.json`). The earlier CE rule (up to 3 attempts, a second round in a fresh game, a tripwire at 15 retried turrets) is gone from `run_phase3.sh`. `run_phase2.sh` (superseded, left as it was) still has the second round and the tripwire in its own step 6; its comments still say 3 attempts per round, which is now 2 for a turret that fires nothing.
- **Not changed:** `DevTools/firing_accuracy.mjs` (the phase 1 accuracy check) still spawns its gunner as a random colonist, so it still records zero shots about this often; it is left as it is because its recorded baseline would shift. `DevTools/open_top_scenario.mjs` spawns a gunner too, but as the shield's target, not to fire; left as it is.

### 6. No committed test for the CE-mode reload path

- **Why:** Combat Extended logs `… already has short hash.` errors on an in-process reload (45 alone, 101 with AMC, identical on the old layout), which would fail a matrix case. Checked by hand instead: 409 defs and 121 patches before and after.
- **Ideas:** let a matrix case name expected error patterns from another mod.

### 7. Small gaps in the gate

- `phase1.matrix.json` uses a forward-slash path in one `contains` check, which fails on Windows.
- Its `wins contains Dialog_MessageBox` check would also pass for another mod's dialog.
- No in-game case for Combat Extended under a `_steam` id (unit-tested only).
- The recorded baselines were taken on game 1.7.5026; the game is now 1.7.5028.

### 42. `run_phase3.sh`: two limits of the gate's own tooling (parked)

- **Seen:** 2026-12-05, review of the phase 3 final fix wave.
- **A reused output folder:** step 7 reads `smoke.ce.jsonl`, to which `turret_smoke.mjs` appends. If the gate is run again into the same output folder and the CE smoke crashes before writing its first row, `ce_smoke_check.mjs` reads the previous run's summary as the last line and may judge that one. The gate's default is a fresh folder (`mktemp`), so only a caller who passes an existing `outDir` is exposed. Idea: delete `smoke.*.jsonl` at the start of the step, or check that the summary's turret count matches rows written in this run.
- **The game check matches only this install's game:** `game_running` (since 2026-12-05) matches the game executable next to this `Mods/` folder at the start of a command line. A game started from another copy of RimWorld is not seen; the gate's launch would then fail loudly on the port (the runner launches only this install's game). Idea: also look at the port, if it ever matters.
- **Phase 4 (2026-12-05):** `run_phase3.sh` is superseded by `run_phase4.sh` and now only says so (its old body is in git history). `run_phase4.sh` keeps phase 3's step numbers 1-9 (so this file's references to `run_phase3.sh` steps 5, 7 and 9 apply to it), refuses an output folder that is not empty (the first limit above no longer arises), and fails at once, without waiting, when a game of this install is running when it starts. The second limit stands.
- **The harness the gate runs against is not checked (2026-12-06, phase 4 final review):** the gate prints RimTestHarness's commit but, unlike AMC's payloads (step 1 rebuilds them and refuses a difference from the commit), does not check that the harness tree is clean or that its DLL (`Assemblies/RimTestHarness.dll`) is not older than its sources. A gate run against uncommitted or unbuilt harness changes would print GREEN for a harness no commit holds. Idea: print the harness's commit with its status in the header, and refuse a dirty harness tree or a harness DLL older than any file under its `Source/`.

### 27. Reload behaviour with no automated test (Standalone)

- **Seen:** 2026-12-05, phase 3 Task 4 (implemented, no case in `reload_scenario.mjs`).
- **Evidence:**
  - The reasons a colonist refuses a reload, shown on right-click (`AMC_Standalone_TurretAlreadyReloading`, `_TurretBurning`, `_TurretForbidden`, `_TurretReserved`, `_NoManipulation`, `_NoAmmoAvailable`): the harness cannot open a pawn's float menu on a thing.
  - A manned turret orders its gunner to reload at once when a burst empties the magazine (`Building_TurretGunCE.BurstComplete`).
  - The 5-second wait after the last shot before an unforced reload (`TryOrderReload`).
- **Idea:** a harness command listing a pawn's float-menu options on a thing; a case that fires a manned turret dry at a target and times the gunner's reload.

### 29. Autoloader behaviour with no automated test (Standalone)

- **Seen:** 2026-12-05, phase 3 Task 6 (implemented, no case in `autoloader_scenario.mjs`).
- **Evidence:**
  - The fill bar, the loading sound and the full/part/empty graphics: headless runs draw and play nothing (AMC's three autoloaders use one texture for all levels anyway).
  - Choosing another ammo set through the menu drops the contents and picks the same category in the new set (`CompAmmoListUser.TrySelectAmmoSet`); the `gizmos` case only counts the menu's entries.
  - The "feed turrets" button's reject messages, the inspect lines, the stocking job's fail reasons (`AMC_Standalone_AutoloaderBusyReason`, `_AutoloaderForbidden`, `_AutoloaderReserved`), and the repair of a stocking flag no colonist is behind.
  - A manned turret asking its autoloader before its gunner (`TryOrderReload`), and the autoloader moving on to the next empty turret after a feed.
- **Not done (Combat Extended has them, the brief left them out):** a non-player autoloader starting filled on its first spawn (R-CE 3.13); the god-mode "+1" command; the extension's `allowedTurrets`/`allowedTurretTags` filter (no AMC def sets it); damage to the dropped stack when an autoloader is destroyed (ammo cook-off, phase 5).
  - The god-mode empty and fill commands of the autoloader.
- **Known gaps (Task 6 review, 2026-12-05):**
  - A turret whose old rounds cannot all be dropped at a type swap (no room around it) gets feeding cycles that load nothing: every 300 ticks while idle it is flagged as reloading for one cycle, then released with its magazine as it was.
  - An autoloader that leaves the map holding more rounds than fit around it loses the remainder (`TryUnload` leaves them in the store, which goes with the building), as a deconstructed turret does.
- **Idea:** a case per item where the harness can see it (ammo-set change, a manned turret next to an autoloader, two turrets next to one autoloader).

### 30. A Standalone turret fired no shot once in the turret smoke

- **Seen:** 2026-12-05, phase 3 Task 6, `turret_smoke.mjs` in a Standalone game: `Turret_100mmT54_Base` fired nothing in its one attempt (`no-launch`, magazine 34 of 34 before and after, no errors), so the run was 55/56.
- **Evidence:** the same turret then passed 5 of 5 single runs (`--only=Turret_100mmT54_Base`) in the same game, and a second full run on the same build was 56/56 (and so was a third, on the final build). The turret is not next to an autoloader, and the task's turret change only runs when the magazine needs rounds or an autoloader is adjacent. Phase 2 had seen one Standalone turret need a retry (item 5 above).
- **How the gate handles it** (phase 3 Task 9, 2026-12-05): in Standalone mode an attempt that launches nothing first records a snapshot of the turret (`standalone_fire.mjs` `noLaunchSnapshot`: its `query_things` block with inspect text, comps' state, magazine and ammo, reloading flag, power, current and forced target, verb, warm-up and cooldown; the gunner and the target pawn; the last turret telemetry rows and burst/target events; the errors logged since the attempt began) and then gets ONE retry. `run_phase3.sh` step 5 fails if a retry also launches nothing or if more than 2 of the 56 turrets needed a retry in one run, prints every retry and keeps its snapshot in the run's output folder (`no-launch/standalone.smoke.<turret>.json`). Since the final fix wave of phase 3 CE mode has the same rule (item 5). In the phase 3 gate runs of 2026-12-05 no Standalone turret needed the retry (56 of 56 on the first attempt), so no Standalone snapshot exists yet.
- **Not known:** the cause. (CE mode's frequent no-shot turned out to be a gunner incapable of violence, item 5; see below why that does not explain this one.)
- **Not explained by the gunner fix of item 5** (2026-12-05, phase 3 final fix wave): `Turret_100mmT54_Base` is a manned turret, so its gunner was a random colonist then, but nothing in Standalone mode refuses a shot for a gunner incapable of violence: AMC's kernel has no such check (no `WorkTags.Violent` test anywhere in `Source/AbsolutelyMoreCannons/Shared` or `Standalone`), and the game's turret code checks it only in the right-click option to man a turret (`CompMannable`), not when the turret fires; the harness gives the job directly. The smoke's gunners are now always capable of violence in both modes, so a future Standalone no-shot cannot come from that either. The rule above stays as it is.

### 46. `feature_scenario.mjs` `enclosed` sometimes loses a colonist before its `ignite_thing` (CE mode)

- **Seen:** 2026-12-05, phase 4 Task 5, once in a `--case=all` run in CE mode: the first attempt ended as a setup error, `ignite_thing {"id":39817} failed: no spawned thing with id 39817`; the retry passed.
- **Evidence:** the case calls `damage_thing` Bullet 20 on the gunner and on a colonist standing outside, then `ignite_thing` on each. The id is one of the two colonists; the likeliest reading (not confirmed: the attempt keeps no snapshot) is that CE's Bullet 20 killed the unprotected colonist outside (a head or heart hit), so he was a corpse and no longer spawned. Not seen in Standalone mode.
- **Seen again:** 2026-12-05, phase 4 Task 12, one `--case=all` run in each mode: the same setup error once in CE mode and once in Standalone mode (so not CE-only); each retry passed.
- **Also seen (fixed):** 2026-12-05, phase 4 Task 8 fix round 1, Standalone `--case=all`: `enclosed` failed `outsideHurt` and `gunnerHurtLess` because the outside colonist took no damage; `damage_thing` reports such hits as `deflected`, and a probe found a plain Bullet 20 deflected by a random colonist's apparel in 5 of 30 colonists. Both hits now carry armour penetration 2 (no deflection); 3 runs in each mode passed afterwards.
- **Idea:** record which pawn was gone and its state, and if it is the outside colonist, aim the hit at a limb or use a smaller amount that still shows the difference.
- **Seen again:** 2026-12-06, phase 5 Task 7, a full `run_phase5.sh` run, step 6 (the shared Standalone game), first attempt: `enclosed` failed `outsideHurt` and `gunnerHurtLess` with `damageOutside {deflected: false, healthBefore: 1, healthAfter: 1, totalDamageDealt: 10}`. Cause, reproduced: the Bullet 20 destroyed the outside colonist's nose (10 hit points), and the game's summary health reading (`SummaryHealthHandler`) does not count a missing nose: its `Hediff_MissingPart` has `SummaryHealthPercentImpact` 0 (a part with no tags and no child parts that does not bleed). A probe in a Standalone game (the case's hit on a fresh colonist each time) got exactly that in 5 of 160 hits (3 of 60 random colonists, 2 of 100 hits on 10 seeded ones) and a dead colonist in 9 of 160; with CE, 5 dead and no unchanged reading in 90 hits on 6 seeded colonists. Every hit dealt damage (`totalDamageDealt` above 0, none deflected). The same seeded colonist was hit on his nose in one call and killed in another: the body part is drawn from the game's running random state at the `damage_thing` call, not from the pawn.
- **Changed:** 2026-12-06, phase 5 (between Tasks 7 and 8): the colonist outside is the seeded colonist 4605 (`spawn_pawn` seed: no health condition, no armour, in either mode), and `outsideHurt` / `gunnerHurtLess` compare the damage dealt (`totalDamageDealt`, the outside hit also not deflected) instead of the health reading, which stays in the facts with the seed, `downed` and `dead`. The seed alone does not cover the other reading (the hit still kills the colonist outside now and then, about 1 in 20 in the probes, because where the hit lands is not the pawn's): it happened in the 5th of 5 Standalone runs after the seed change (`ignite_thing {"id":21168} failed: no spawned thing`, retry passed). So the colonist outside is now set on fire right before his hit instead of after the gunner's checks; `outsideCatchesFire` still reads `ignite_thing`'s `burning` and keeps its meaning. Afterwards: 5 runs of `--case=enclosed` in each mode, all passed on the first attempt (health reading after the hit 0.54-0.89, damage dealt 8-40, never dead); `--case=all` once per mode, 22 of 22 each, every case on its first attempt; `run_phase5.sh --quick=phase4` green. The entry stays open until neither reading has been seen for a while.

### 49. `feature_scenario.mjs` `nuclear` failed on bare ground and on maps without a site for the gun (closed)

- **Closed:** 2026-12-05 by `7cf1deb` (phase 4 Task 8 fix round 1). Seen: one Standalone run failed only `fireNearTarget` (fire 0 in every sample from 10 to 550 ticks) with the target cell (185,125) on Sand, while runs on Soil (fire 110) and Sandstone_Rough (fire 74) passed; another run found no clear spot for the 406 mm gun (setup error three times). Cause of the first, confirmed by reading: the thermal flash (`MapComponent_NuclearDetonationManager`, zone 3) calls `FireUtility.TryStartFireIn` on cells by chance, and that starts a fire only where the cell's terrain flammability or a flammable non-pawn thing is above 0, so a sand area without plants cannot burn in either mode. With CE, wood laid on the target area burned (11 of 48 stacks at 10 ticks, 316 fires in all). Fix (test only): the case lays 48 stacks of wood on open cells 8-14 cells from the target before the shot (chance of none catching below 1e-4) and also asserts fire on them; the gun's site search now tries 39 seeds (0-16 cells further west, up to 90 cells north or south) within 25 cells each. Three Standalone runs afterwards: all passed (fire on wood 8, 7, 9).

### 53. A fresh harness game runs in real time between harness calls until something pauses it

- **Seen:** 2026-12-05, phase 4 Task 8 fix round 1: `fcs-no-range` failed `forcedEachTime` once in a CE `--case=all` run (36 of 40 read-backs). A probe in CE (3 fresh games, the case's loop) found 1 bad read-back in each, always with `status.paused` false: right after `freshGame` (`new_quicktest_game` leaves the game at Normal speed) the game ticks on its own between harness calls, and the turret's tick dropped the out-of-range target between the `set_member` and the read. Once in a run the game was unpaused again after `tick` calls (which pause first); what unpaused it was not established.
- **Fixed for that case:** `fcs-no-range` calls `pause` before each set and read (3 runs in each mode afterwards: 40 of 40). Other cases that set state and read it back without a `tick` in between could race the same way; none was seen failing for it.
- **Seen again:** 2026-12-05, phase 4 Task 14, the gate's step 11: the harness test `runner/tests/object_commands.mjs` failed in CE mode in 4 of 4 runs (once in the gate, 3 times alone; Standalone passed). It sets an unmanned `Turret_U20mmFlak38_Base`'s target with `set_member` and reads it back without pausing; the turret has no FCS item, so it is inactive, and an inactive turret's tick clears its target (probe: paused, the target reads back; after one `tick` it is invalid and `Active` is false). Fixed in RimTestHarness `38cd102` (the test pauses before its first `set_member`; 3 of 3 with CE and 1 without afterwards). Not established: why the same test passed with CE in phase 4 Tasks 6 and 13 (no CE, CE-payload or harness DLL change since; presumably frame timing between the two calls).
- **And `fcs-no-range` once more, despite its pause:** 2026-12-05, phase 4 Task 14, the gate's third run, CE mode: `forcedEachTime` false, 39 of 40 read-backs, although the case pauses before each set and read since Task 8. Not reproduced afterwards: 8 runs of the case alone and 3 `--case=all` runs in CE mode, 40 of 40 each. Not established: whether the game ticked between the pause and the read, or the read itself failed. The case now records each missed read-back (`facts.missedReadBacks`: the value read, the read's error, the game tick and the paused flag before the set and after the read), so the next miss says which.
- **Idea:** make `standalone_fire.mjs` `freshGame` pause the game, and find what unpauses it later. Not done now: it changes every case's timing.

### 54. The harness's `action_commands.mjs` test can lose its turret to a cook-off (Standalone mode)

- **Seen:** 2026-12-05, phase 4 Task 9, once (the first of two runs of `RimTestHarness/runner/tests/action_commands.mjs`): in Standalone mode its `damage_thing` Bomb 50 on a loaded `Turret_U20mmFlak38_Base` returned `destroyed: true` with `hpBefore` 340 and `hpAfter` 270, so the test's `destroyed === false` assertion failed before the tests after it ran. The second run passed in both modes.
- **Evidence:** the turret is not near its hit points' end after the hit; a magazine that cooks off destroys it (`CompTurretAmmoCookOff`, which `feature_scenario.mjs` `cook-off` covers). The test spawns the turret with a full magazine (it fired a burst before), so a random cook-off can take it.
- **Idea:** in that harness test, empty the turret's magazine (`turret_ammo count 0`) before the Bomb hit, or hit another building; it tests `damage_thing`, not AMC's cook-off.
- **Seen again:** 2026-12-06, phase 5 Task 6, step 9 of a full `run_phase5.sh --reuse-ce` run (on `1259f0a`, every other step green): the same result (`hpBefore` 340, `hpAfter` 270, `destroyed: true`, Standalone mode). It fails the gate when it comes; 1 of the 4 gate runs of the day that reached step 9 (another of the 4 failed there on TODO 103).
- **Changed:** 2026-12-06, phase 5 Task 6 concerns round: the test empties the turret's magazine (`turret_ammo count 0`, asserted) right before the Bomb hit, so AMC's cook-off cannot roll (it needs rounds loaded); its damage assertions are unchanged. 12 runs of the test alone after the change (6 per mode): all passed, each Bomb 50 -> 70. The entry stays open until the failure has not been seen for a while.

### 55. The Standalone turret smoke fails `Turret_406mm2A3_indirect_Base` on the harness's fleck cap (closed)

- **Closed:** 2026-12-05 by `ea4d093` (phase 4 Task 10): `standalone_fire.mjs` treats the harness's exact "fleck cap reached" note as information (`details.fleckCapReached`, copied to the smoke's line), not a failed probe; every other note still fails `noProbeNotes`. Rerun: `turret_smoke.mjs --only=Turret_406mm2A3_indirect_Base,Turret_U20mmFlak38_Base,Turret_20mmSPzMarder_Base` in Standalone mode, 3 of 3 pass, the 406 mm with `fleckCapReached: true`.

- **Seen:** 2026-12-05, phase 4 Task 9, the full Standalone `turret_smoke.mjs` (55/56): `Turret_406mm2A3_indirect_Base` launched 1, impacted 1, no error, failed only `noProbeNotes`. `standalone_fire.mjs --case=fire` on it shows the note: `fleck cap reached: no more fleck events this run`, in 2 of 2 runs with Task 9's payload and in 1 of 1 with the payload of `3ce5b62` (before Task 9): not caused by Task 9.
- **Evidence:** the smoke loads the gun's current ammo, `Ammo_406mm2A3_Nuclear`; its detonation throws more than the 5000 flecks a telemetry run records (RimTestHarness `fleck` events, added in this phase), and the cap writes a `note`, which `standalone_fire.mjs` counts as a probe failure. The phase 3 smoke (56/56) ran before fleck events existed.
- **Idea:** treat the fleck-cap note as information, not a probe error, in `standalone_fire.mjs` (it is the harness saying it stopped recording flecks, not that a hook failed), or give the smoke a non-nuclear ammo for this gun. Phase 4's gate (Task 14) must decide before it runs the smoke.

### 81. Scenario placements on quicktest maps: a case can end on three setup errors in a row

- **Seen:** 2026-12-05, phase 4 Task 14, the gate's second run: `modes_scenario.mjs aim-after-turn` (Standalone) ended as a setup error after its three attempts, each "no cell for Turret_U20mmFlak38_Base with open lines to" its four targets 30 cells out; and in one of three later `--case=all` runs `aim-distance` did the same ("no cell with a clear 65-cell line"). Across the gate's runs and the reruns, every other placement failure was cured by the retry (each attempt is a fresh quicktest map); the same case run alone placed its turret on the first map in 10 of 10 runs.
- **What changed:** `aim-after-turn`'s search now accepts trees between the turret and its targets when no cell has four tree-free lines (a tree does not block line of sight, and the case measures the time to the launch, with damage off; the fact `treesAllowed` says when it was needed), and both searches' setup errors now say how many seed cells were found and whether `find_cell` failed, so the next such failure shows whether the map or the harness call was the cause.
- **Not established:** why three fresh maps in a row had no such cell while 10 maps in a row alone all did (a probe over 10 fresh maps found a cell on every one).
- **Idea:** if it recurs, read the new setup-error text; if the maps really lack the room, clear the line (remove trees and rock chunks) instead of searching for it.

### 87. Small test-shape gaps in phase 4 Task 4's cases and matrix

- **Seen:** 2026-12-05, phase 4 Task 4 review; listed again by the phase 4 final review (2026-12-06).
- **Evidence:** `feature_scenario.mjs settings`: the check that the owner's own settings file is untouched (`ownerFileUntouched`) passes vacuously when that file is absent, and names its path for macOS only; `runWithChange` is used only nominally there. `phase4.matrix.json` repeats two Harmony probes (`harmony` and `harmonySpawn` read the same count) and holds about 230 lines of near-duplicate Muzzle Flash JSON (one block per mode).
- **Idea:** make the settings check say "absent" instead of passing; build the two Muzzle Flash cases from one shared probe list when the matrix format allows it.

### 88. Two small gaps in phase 4 Task 9's checks

- **Seen:** 2026-12-05, phase 4 Task 9 review; listed again by the phase 4 final review (2026-12-06).
- **Evidence:** the shared diagnostic postfix on `TryFindNewTarget` logs twice for another faction's kernel turret (it lands on the override and on vanilla's method, and the override calls the base method for a non-player turret; only with the target logging setting on). `targeting_scenario.mjs toggle-off` passes when the Standalone count of "A first" is within 6 of CE's in 20 trials (the plan's tolerance): a kernel that always took the closest target would sit close to that edge, so the case discriminates weakly.
- **Idea:** log once per search in the postfix; more trials (or a tighter rule from the measured spread) for `toggle-off`.

### 89. Two things phase 4 Task 10's cases cannot show

- **Seen:** 2026-12-05, phase 4 Task 10 review; listed again by the phase 4 final review (2026-12-06).
- **Evidence:** no scenario fires a close-in defence (CIWS) turret at a ground hostile, so TODO 56 rests on reading the code; `targeting_scenario.mjs fire-arc-default` passes on any kernel, because no firing arc acts in either mode at CE's default settings (the kernel's `CompFireArc` admits every target), so it cannot fail.
- **Idea:** a CIWS-at-ground case when phase 7 builds the fallback; a limited-arc case once an arc can act in either mode.

### 90. Three shortcuts in phase 4 Task 13's checks

- **Seen:** 2026-12-05, phase 4 Task 13 review; listed again by the phase 4 final review (2026-12-06).
- **Evidence:** the matrix case `standalone-reload` checks the unmanned Flak 38's building warm-up against 3 s copied from the gun's XML (the harness cannot show a def's verbs); `modes_scenario.mjs aim-interrupts` only sets the turret's reloading flag (no real reload starts during the aim); the scenario computes the expected aiming time with its own JavaScript copy of the C# formula (`Standalone/Modes/AimDelay.cs`), so a mistake made in both would pass.
- **Idea:** let `def_dump` show a def's verbs and read the gun's `warmupTime`; start a real reload in `aim-interrupts`; check the aiming time against CE's measured numbers rather than the formula.

### 91. `swap-rotation` (CE mode) once read its turret's rotation back as 0 right after setting it to 123

- **Seen:** 2026-12-06, phase 4 final fix wave, the first CE run of `feature_scenario.mjs --case=swap-rotation,swap-empty-away` after the case began pausing its fresh game (final review M1): `rotationSet` false, with `rotBefore`, `atSwap` and the value 3 ticks later all 0 (the turret's spawn rotation). The two `set_member` calls had not failed (the client throws on a failed call). Not reproduced: the same two cases passed in 2 more CE runs (`rotBefore` 123), a probe on an attached CE game set and read the field 3 times, paused and not, with 123 every time, and Standalone passed.
- **Not established:** why. With CE `NonSnapTurretRot` is a plain field of CE's turret, written by its tick and its `SpawnSetup`; no tick ran between the set and the read in the paused case.
- **What changed:** the case now records both `set_member` replies (old and new value) and the tick as `facts.setAt`, so a repeat shows whether the set landed.
- **Also seen in the same wave (CE mode, `targeting_scenario.mjs --case=all`, cases this wave did not change):** `spray-outside-cone` failed once on CE's own error "is hunkering without suppression, this should never happen" (the error TODO 61 met), and `hold-until-empty` ended on three setup errors in a row (no cell for its 30-cell five-pawn layout; TODO 81's kind). Both passed on a rerun.
- **Changed (2026-12-06, phase 5 Task 4):** the phase 4 scenario scripts (feature, targeting, modes) give a CE-mode attempt whose only failures are no-errors checks, and whose every error since the attempt began is the "hunkering without suppression" error or TODO 35's suppression error (`standalone_fire.mjs CE_KNOWN_ERRORS`), one retry, printed on stderr as `RETRIED … ce-known-error` and recorded in `attemptOutcomes` with that kind. Their layouts no longer search a quicktest map (prepared ranges), so the setup errors of TODO 81's kind cannot occur there.
- **Rate in `targeting_scenario spray-hold` (CE), 2026-12-06, phase 5 Task 4:** the error came in 5 of 16 attempts on the `flat` range (twice in a row once: the case failed after its retry), 3 of 13 with the targets of random enemy factions instead of Pirates (so not the faction), and 1 of about 11 attempts with the old fresh-game code. How it arises, by reading CE's `CompSuppressable` (decompiled; nothing copied): `AddSuppression` on a pawn that cannot react (downed) zeroes `currentSuppression` and `isSuppressed` but leaves `ticksHunkered`; the next read of `IsHunkering` with `ticksHunkered` between 1 and 239 logs this error. spray-hold downs its five held, suppressed pawns 4 ticks apart while the burst goes on beside them, so a pawn downed less than 240 ticks into its hunkering and then suppressed again logs it. Not established: why the range raises the rate (fixed pawn and thing ids, the same tick at every start, flat Concrete with no cover). Read at the downings (the case records it now, `falls[].suppression`): the pawns' hunker counter stood at 180-225 after the 240-tick hold, inside that window.
- **Changed (2026-12-06, phase 5 Task 4 fix round 1):** the hold before the downings is 360 ticks (`SD_HOLD_TICKS`, both modes; spray-hold, spray-chain and spray-outside-cone; every assertion unchanged). The counter then stood at 300-360 at every downing, and the error came in 0 of 32 spray-hold attempts (CE, flat range, one game); spray-chain, spray-outside-cone, spray-off and hold-until-empty 0 of 15 each.

### 92. A retried attempt of `step-throws` fails every time

- **Seen:** 2026-12-06, re-review of the phase 4 final fix wave; from reading the code, not from a run.
- **Evidence:** the kernel's guards log each failing feature step with `Log.ErrorOnce` (keys 6620401 to 6620406), and the game keeps those keys for the whole process. `targeting_scenario.mjs step-throws` asserts one logged error per step kind, and a retry of a case runs in the same game process as its first attempt. So if an attempt ends on a setup error or a no-launch after a step has already logged, the retry sees no new error and its `…WasLoggedOnce` checks fail. The gate then fails although nothing is wrong; it cannot pass wrongly. For the same reason a case placed after `step-throws` in the same game would log nothing for a real step fault (today `step-throws` is the last case).
- **Not seen in:** the fix wave's 3 runs or the gate run on `d10d8bf` (no retry of the case occurred).
- **Idea:** give `step-throws` its own game, or count step errors per attempt only for keys not yet used.
- **Changed (2026-12-06, phase 5 Task 4):** `step-throws` is a `freshProcess` case: `runCli` runs it after every other case, and the case first asks the game's log whether a kernel step error was logged in this process; if one was (an earlier attempt), it has `runCli` quit and relaunch the game before it starts (with `--port` that is a setup error). `--case=step-throws,step-throws` (Standalone): both passed, the second in a relaunched game.

### 96. `targeting_scenario` `closest-first` and `toggle-off` failed together in one Standalone gate run

- **Seen:** 2026-12-06, the gate run on `2a7cf31`, step 10 (Standalone `targeting_scenario.mjs`): `closest-first` took A first in all 10 trials (B 0 of 10; turret on Soil, 15.6 cells from its seed) and `toggle-off`, on another fresh map of the same game, took A first in 0 of 20 trials (CE reference 8, tolerance 6; turret on Slate_Rough at its seed). The other 20 cases passed, no error was logged. The maps were not saved; the telemetry only shows the first target of each trial (A at (0, 25) in every `closest-first` trial, B at (5, 9) in every `toggle-off` trial).
- **`closest-first`, proven (test tooling):** the layout check walked the line to a target with `lineCells` (one cell per step of the longer axis: 8 cells for B at (5, 9)), but prioritize closest's sight test (`CompTurretPrioritizeClosest.CanHitTargetWithLoS`) walks `GenSight.PointsOnLineOfSight` from the turret's centre (one cell per step of either axis: 14 cells, 4 of them, (1, 3), (3, 4), (4, 6), (5, 8), outside the footprint and not in `lineCells`), and drops a target if any of them cannot be seen over. One rock on such a cell hides B from prioritize closest while the layout passes, and A is then first every time. Shown three ways: a wall at (3, 4) or (5, 8) on open ground, layout still accepted, gave A first 10 of 10 (control wall at (-3, 4): B first 10 of 10; the same walls left vanilla's pick with prioritize closest off unchanged, A 6 and 6 of 20, so it is prioritize closest's own centre-only walk); and a survey of 38 fresh maps with the old check found one map (rock, Limestone, on (5, 8)) where the layout passed and B was first 0 of 10, the gate's exact failure.
- **What changed:** `layoutFits` in `targeting_scenario.mjs` also requires every cell of the game's own walk from the turret's centre (outside the footprint) to be open (`sightCells`, the decompiled walk; compared with it for every offset up to (12, 30): no difference). The E1 layout with the wall at (3, 4) is now rejected and a clear layout is still found; 15 fresh maps with the new check gave B first 10 of 10 every time. The pass conditions are unchanged. Every `targeting_scenario` case that uses `findLayout` with lines gets the stricter check.
- **Same exposure, not changed:** `modes_scenario.mjs` (its layout finder) and `feature_scenario.mjs` (`diagonalCell`, a 45-degree line) check slanted lines with the shared `lineCells` as well; whether a hidden cell there can change their outcome was not tested.
- **`toggle-off`, not established:** the controller's guess was cover beside A lowering its weight in vanilla's weighted pick. Disproven as the cause: vanilla's score (`AttackTargetFinder.GetShootingTargetScore`) takes off at most 10 for cover, so A (35 before cover) always stays within 30 of B (49.7), the cut-off below which a target gets no weight; measured with prioritize closest off (60 trials each): no cover A 21, a granite chunk south of A 16, sandbags south of A 21, sandbags S, SW, SE 13, sandbags on all 8 cells around A 17, and every one of those layouts is rejected by the layout check anyway (the cell south of A is on the line and not standable). Rock walls in a corridor along A's line or in a pocket around A did not take A out either (A 16 and 10 of 40). Over 53 fresh maps the A count ranged 2 to 12 of 20 (mean 6.9, close to a binomial spread), so 0 of 20 has a chance of about 2 in 10,000 at that rate. Something took A out of vanilla's choice in that game (out of sight, out of range, not a threat, not hostile, or a score change not found here), and what cannot be told from the evidence. Note the harness's `spawn_pawn faction=hostile` picks a random enemy faction for each pawn, so A and B may belong to different factions (TODO 95's lost target was also of a faction whose hostility was not recorded). Not changed.
- **Idea:** have `acquisitionTrial` record, per trial, A's and B's faction and hostility and whether the game sees each from the turret, so a repeat says which.
- **Runs after the change (2026-12-06):** Standalone `--case=closest-first,toggle-off` three times: all pass on attempt 1 (B first 10 of 10 each time; A first 10, 10, 8 of 20); CE, the same two cases once: pass (B 10 of 10, A 7 of 20); Standalone `--case=all` once: 22 of 22 pass on attempt 1 (B 10 of 10, A 5 of 20).

### 104. In the gate's shared games an error logged once can hide its repeat in a later script

- **Seen:** 2026-12-06, phase 5 Task 6 (by reading; no case failed for it): `run_phase5.sh` runs the phase 4 scripts, the turret smoke and the phase 3 cases in one game per mode, where the phase 4 gate gave each phase 4 script its own game. A message the game or a mod logs with `Log.ErrorOnce` (or `WarningOnce`) is logged once per process: if an earlier script's case triggers it, a later script's case that triggers the same error again logs nothing, and its "no new errors" check passes. The chain over which that can happen is now about three times longer (R-SPEED 2c already named the risk; TODO 92 is the case that met it inside one script).
- **Effect:** a regression that only repeats an error some earlier case of the same game already produced goes unseen in the gate; a case run alone (or in another order) would catch it.
- **Idea:** clear the game's once-only keys at the start of each case (a harness command calling `Log.ResetMessageCount` and clearing the `Log` once-keys set, or reading them before and after each case and failing on a key that was already set when the case's own code path reaches it); or have the harness count `ErrorOnce` calls that were swallowed since a cursor, so a case's no-errors check can see them.

## Possible mod bugs

### 8. One hit reached the gunner from the front below the shield

- **Seen:** 2026-12-04, once in about 100 `front` runs, on b2a99ba (before any dual-mode change).
- **Evidence:** `gunnerYs: [0.985, 0.971, 1.042, 0.757]`, `belowShield: 1`, shield height 0.85 on `Turret_20mmFlak38_Base`.
- **Not investigated.** May be a real gap in the open-top shield, or a shot from an angle the test counts as "front".

### 14. Mode swap cannot carry the burst cooldown over on turrets built on vanilla's `Building_TurretGun` (closed)

- **Closed:** 2026-12-05 by `073bdb2` (phase 4 Task 5): without CE, `Shared/CompTurretModeSwap.cs` looks the field up with instance public and non-public flags, so the kernel turret's (vanilla's protected) cooldown is carried; `feature_scenario.mjs` `swap-cooldown` asserts it (184 ticks before and after). CE mode was never affected (CE's field is public; the case records 188 and 188) and its lookup is unchanged. No AMC def uses vanilla's turret class directly.

### 15. `CompTurretBarrel.IsCETurret` is unused, and its namespace test can never match

- **Seen:** 2026-12-04, phase 2 Task 8 audit.
- **Evidence:** `Shared/CompTurretBarrel.cs` around line 240 tests `turret.GetType().Name` (a simple name) with `Contains(Backend.Namespace)`, which is never true; the `Contains("CE")` half makes it true for any turret class with "CE" in its name. Nothing reads the property.
- **Idea:** delete it, or make it a type test (`turret is Building_TurretGunCE`) if something needs it later.

### 18. Standalone: indirect shells have speed 0, so their flat flight ends on the first flight step

- **Seen:** 2026-12-04, phase 2 Task 10, firing `Turret_152mmMsta_indirect_Base` in Standalone mode.
- **Evidence:** `Bullet_152mm2A65_indirect_HE`/`_AB` inherit `<speed>0</speed>` (`Common/Defs/Ammo/152mm2A65.xml`, `Base152mm2A65IndirectBullet`); under CE the speed comes from the gun's `CompProperties_Charges.chargeSpeeds`. Vanilla flight with speed 0 puts the shell on its destination at once (telemetry: launch event position = target cell, impact after one flight step). The shell still lands on the aimed cell and explodes.
- **Idea:** comes with charges and overhead flight (later phase): the charge speed is the flight speed.

### 19. Two copies of `AMC_Keys.xml`; the root one is never read

- **Seen:** 2026-12-04, phase 2 Task 10.
- **Evidence:** `Languages/English/Keyed/AMC_Keys.xml` and `Common/Languages/English/Keyed/AMC_Keys.xml` have the same relative path. They are identical except that only the `Common/Languages` copy has the two Standalone keys `AMC_Standalone_Magazine` and `AMC_Standalone_NoAmmo` (corrected by the whole-branch review of phase 2; this entry first said the files were identical). The game loads a language file of a given relative path once per mod, from the first load folder that has it (`Common` before the root), so keys added only to the root copy are missing in game (seen as a pseudo-translated key in the inspect string).
- **Idea:** delete the root copy.

### 20. `OpenTopShield.IsExplosive` tests AMC's own `ProjectilePropertiesCE`, probably not the class meant

- **Seen:** 2026-12-04, phase 2 research (`docs/superpowers/research/2026-12-04-phase2-csharp-ce-surface.md`, section 7.3). Code reading, not a run.
- **Evidence:** `Shared/OpenTopShield.cs` line 151, `p?.def?.projectile is ProjectilePropertiesCE props && props.explosionRadius > 0f`. Inside namespace `AbsolutelyMoreCannons` the simple name binds to `AbsolutelyMoreCannons.ProjectilePropertiesCE` (AMC's subclass, used by 4 `<projectile>` elements of AMC's XML), not to Combat Extended's class (128 in AMC's XML, plus every CE projectile). The helper then falls back to `TryGetComp<CompExplosiveCE>()`, so most explosive shells are still found that way.
- **Not known:** whether CE's class was meant (it looks so from the surrounding helper).
- **Idea:** test the backend's class by its qualified name (`CEBackend.ProjectilePropertiesCE`), or the explosion radius on whatever projectile properties the def has.

### 21. Two files apply the same suppression patches

- **Seen:** 2026-12-04, phase 2 research (section 7.3). Code reading.
- **Evidence:** `BackendCE/HarmonyPatches_SuppressionImmunity.cs` patches `CompSuppressable.CanReactToSuppression` (getter, postfix) and `CompSuppressable.AddSuppression` by attribute; `Shared/HarmonyPatches_EnclosedTurret.cs` (around lines 206-215) patches the same two members again by string. Both run in CE mode.
- **Idea:** keep one of them (the attribute one lives in `BackendCE/`, where a CE-only patch belongs).

### 23. Six by-name reflection lookups find nothing in the current Combat Extended

- **Seen:** 2026-12-04, phase 2 research (section 7.3). Code reading against the CE build in use.
- **Evidence:** these already resolve to null and their code paths are dead: the type `CombatExtended.TurretTop` (so `TryPatchCETurretTop` and `Postfix_TurretTopDraw` never apply), `Building_TurretGunCE.resetTargetTicks`, `CompAmmoUser.IsReloading`, `ProjectileCE.exactRotation`, a `shotHeight` field on the verb, and `IsOperational`/`CanSetTarget` on the CE turret classes. Leftovers from older CE versions, it seems.
- **Idea:** delete them, or point them at the members today's CE has.

### 24. Standalone: three stand-in stats would show on every item and pawn

- **Seen:** 2026-12-04, whole-branch review of phase 2. Inferred from the def fields, not seen in a windowed game.
- **Evidence:** the stand-in StatDefs `Bulk`, `AimingAccuracy` and `ReloadSpeed` (`Standalone/Defs/StandIns/Stats.xml`) have no hide flag (`showIfUndefined`, `alwaysHide`, `hideAtValue`), so in a Standalone game they would appear on every item and pawn of every mod. The design's mapping table says Bulk is "not shown".
- **Idea:** hide them (for example `alwaysHide` on `Bulk`, `showIfUndefined false` where that fits), once the owner has looked at the info card in a windowed Standalone game.
- **Update 2026-12-07 (phase 5 Task 10):** `AimingAccuracy` now has a meaning without CE on unmanned turrets: the kernel's accuracy model reads an unmanned turret's own value (Aimed Shot leaves max(0, 1 − aiming) / sights of the sway), and the stand-in now carries Combat Extended's post-process curve, so the value reads as with CE (the U-Flak 38's 0.90 shows 70 %). Where it shows: the info card of the six unmanned turrets that set it (`Unmanned/U20mmFlak38.xml`, `U20mmSPzMarder.xml`, `U40mmDCA40.xml`, `U57mmDeacon.xml`, `U127mmMark16.xml`, `U152mmMsta.xml`, 0.90-1.10 before the curve), and, since the stand-in still has no hide flag, every pawn's (as the curve's value at 1.0: 75 %), where nothing reads it (a gunner's aiming comes from his Shooting level). Hiding it on pawns, or on everything, is the owner's decision; nothing was changed for it.

### 28. Two Karl-Gerät HE types share one ammo category (note, nothing to fix)

- **Seen:** 2026-12-05, phase 3 Task 5 (ammo menu).
- **Note:** both 600 mm Karl-Gerät sets (`AmmoSet_600mmKarlGerat_Shells`, `AmmoSet_600mmKarlGerat_indirect_Shells`) hold `Ammo_600mmKarlGerat_HE` and `Ammo_600mmKarlGeratLeichte_HE`, both of category `GrenadeHE`. With Combat Extended the one menu entry for that category switches between them; in Standalone the menu lists the two types as separate entries. No def change is needed.

### 33. Standalone: the dev "Hot reload Defs" action undoes AMC's ammo setup until a restart

- **Seen:** 2026-12-05, phase 3 Task 7 review (code reading of `Verse.PlayDataLoader.HotReloadDefs`, not run).
- **Evidence:** the debug action re-reads the XML and copies fresh values onto the existing def objects, and never calls `StaticConstructorOnStartupUtility.CallAll`, the call `Standalone/Setup/AmmoSetup.cs` hangs on (via `StandaloneBootstrap`). Afterwards AMC's ammo recipes are on no bench and its tradeability is `None` until the game restarts. Combat Extended's ammo injector has the same gap. Only a dev action reaches it; a full play data reload (language change) runs the pass again.
- **The same holds for `WarmupSetup` (2026-12-06, phase 4 final review):** since phase 4 Task 13 the same hook also runs `Standalone/Setup/WarmupSetup.cs` (each kernel turret's building warm-up set to its gun's `warmupTime`), so after "Hot reload Defs" the turrets' warm-up is the XML's again until a restart (from the code, not run).
- **Idea:** also hook the end of `HotReloadDefs`, if a player ever needs it.

### 34. The Ammo Fabricator's recipe and module lists go stale after a play data reload

- **Seen:** 2026-12-05, phase 3 Task 8 (code reading of `Shared/CompAmmoCapacitor.cs`, not run); confirmed by the Task 8 review.
- **Evidence:** `Shared/CompAmmoCapacitor.cs` keeps two static lists, `cachedAmmoRecipes` and `cachedModuleDefs` (behind `AllAmmoRecipes` and `AllModuleDefs`), filled on first use and never cleared. A play data reload in the same process (changing the language does one) builds new def objects, so afterwards the fabricator's tabs and the tickets made from them use the old `RecipeDef` objects, whose products are old `ThingDef`s no longer in the game's database.
- **Severity:** a real defect, in both modes (shared code), pre-existing and not changed by phase 3. A player who changes the language and then plays without restarting gets a fabricator that lists and crafts dead defs until the next restart. `fabricator_scenario.mjs` passes in both modes on a fresh start; no case covers a reload.
- **Placement:** parked here, among possible mod bugs, not under "Before release" (phase 3 ruling 16); the owner was told of it in phase 3's closing message.
- **Fix (small):** clear both lists whenever play data loads (for example from the same hook that runs after every load), and add a `reload` case to `fabricator_scenario.mjs` that reloads play data before using the fabricator. Parked by the owner's standing rule (non-blocking problems wait until all phases are done); the fix edits `Shared/`, so the CE payload changes with it.

### 37. Standalone: the reload job does not look at the selected ammo again when the hauler arrives

- **Seen:** 2026-12-05, phase 3 final review (code reading).
- **Evidence:** `Source/AbsolutelyMoreCannons/Standalone/Reload/JobDriver_ReloadTurret.cs` picks the ammo when the job is made and loads whatever the pawn carries (`StartReloading`, `Load`); nothing compares it with the turret's selected ammo at the turret. If the player changes the selection while the hauler walks, the old choice is loaded (the old rounds unloaded first if it is another type), and a second job then swaps it for the new selection. No round is lost (every swap drops the old rounds). Combat Extended's reload job does the same.
- **Idea:** fail the job at the turret when the carried ammo is no longer the selected ammo (`FailOn` on the work toil), if the owner wants it to differ from CE.

### 38. Standalone: the reload job clears the turret's reloading flag even when an autoloader started feeding it meanwhile

- **Seen:** 2026-12-05, phase 3 final review (code reading).
- **Evidence:** `JobDriver_ReloadTurret.cs` sets `isReloading` false in its load step (`Load`) and in its finish action, unconditionally. If an adjacent autoloader began a feeding cycle on the same turret while the colonist was working (`Building_AutoloaderCE` sets `isReloading` true when it starts a cycle), the colonist's job clears the flag under the autoloader. Harmless as far as known: the turret is then free to fire for the rest of the cycle and the autoloader's cycle still completes and clears the flag again; no round is lost. The autoloader's stocking job does check (`JobDriver_ReloadAutoLoader.cs`, it fails while the autoloader is feeding).
- **Idea:** clear the flag only when no autoloader is feeding the turret.

### 39. Standalone: both reload work givers enumerate every colonist building of their class on every scan

- **Seen:** 2026-12-05, phase 3 final review (code reading).
- **Evidence:** `Standalone/Reload/WorkGiver_ReloadTurrets.cs` and `WorkGiver_ReloadAutoLoader.cs` return `listerBuildings.AllBuildingsColonistOfClass<…>()` from `PotentialWorkThingsGlobal` and have no `ShouldSkip`, so each Hauling scan of each colonist walks every player turret (or autoloader) even when none needs rounds. Cheap on today's colonies; a cost on a base with many turrets.
- **Idea:** a `ShouldSkip` that returns true when no turret (autoloader) of the map needs rounds, which makes an idle scan free.

### 40. Standalone: a turret cannot fire or be hand-loaded while its autoloader waits mid-cycle without power

- **Seen:** 2026-12-05, phase 3 final review; the behaviour is plan decision 6 (CE's, reproduced on purpose).
- **Evidence:** `Standalone/Things/Building_AutoloaderCE.cs`: a feeding cycle sets the turret's `isReloading`; when the autoloader loses power mid-cycle its countdown stops (`if (!Powered) … return`) and the turret stays "reloading", so it does not fire (even with rounds in its magazine) and colonists do not reload it (`ReloadUtility.CanReload` refuses a turret that is reloading), until the power comes back or the autoloader is gone. `autoloader_scenario.mjs` `power-loss` asserts this pause.
- **Decision for the owner:** keep CE's behaviour, or abandon the cycle after a while without power (the turret is released and can fire what it holds).
- **Decided 2026-12-06 (owner):** the pause stays (CE's behaviour). Without CE, while an autoloader's feeding cycle waits for power, the turret it feeds shows a "Reset reload" command (`AMC_Standalone_ResetReload`, `Standalone/UI/AmmoGizmos.cs`): a click abandons the cycle, so the turret stops reloading, keeps its magazine, can fire what it holds and can be reloaded by hand; the autoloader keeps its rounds and feeds the turret again once it has power (`bce6cee`; `autoloader_scenario.mjs` `reset-reload`). With CE nothing changes.

### 41. Swapping the mode of an empty turret away from the home map gives a free magazine (closed without CE)

- **Closed:** 2026-12-05 by `073bdb2` (phase 4 Task 5): without CE the swap marks the new turret as already spawned (`everSpawned`) before it spawns, so it keeps the old magazine, an empty one included; `feature_scenario.mjs` `swap-empty-away` asserts 0 rounds after the swap on a map that is not the player's home. CE mode still gives the free magazine, as Combat Extended's own turret does (the case records 100 of 100); plan decision 5 keeps it so.

### 47. Standalone: the mode swap's `everSpawned` lookup misses a subclass of the kernel turret

- **Seen:** 2026-12-05, phase 4 Task 5 review (recorded in Task 6).
- **Evidence:** `Shared/CompTurretModeSwap.cs` marks the new turret as already spawned with `newTurret.GetType().GetField("everSpawned", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)`. `everSpawned` is a private field of the kernel turret (`Standalone/Things/Building_TurretGunCE.cs`), and `Type.GetField` does not return private fields of a base class, so for a turret whose class is a subclass of the kernel turret (for example the multi-verb turret) the lookup returns null, the `?.SetValue` does nothing, and the swap silently gives the free magazine again away from the home map. Latent today: all 13 turrets with an alternate def use the base class.
- **Idea:** look the field up on the kernel turret's type (`typeof(Building_TurretGunCE)` in the Standalone build, inside the existing `Backend.IsCE` branch) or walk the base types; `swap-empty-away` on a subclass turret would catch it. Not fixed now.

### 48. The high-RPM sub-tick spacing pushes extra shots along a mirrored heading, and is 0 for every AMC gun

- **Seen:** 2026-12-05, phase 4 Task 8 (muzzle origin), CE reference run of `feature_scenario.mjs --case=high-rpm-spacing`.
- **Evidence:** above 3600 RPM `Postfix_Verb_LaunchProjectileCE_TryCastShot` (`Shared/HarmonyPatches.cs`) fires the extra shots of a tick, the i-th of n with `pendingSubTickOffset = (n - 1 - i) x 60 x speed / RPM`, and `Postfix_ProjectileCE_Launch_V2` moves the projectile by that distance along `(sin r, cos r)`, r = `shotRotation`. Both Combat Extended (`BaseTrajectoryWorker.ShotRotation`: `-90 + atan2(dz, dx)`) and the kernel (`ProjectileCE.HeadingOf`) measure `shotRotation` counter-clockwise from north, where the heading is `(-sin r, cos r)`: the push is mirrored in x (backwards for a shot due east or west). Latent: only `Turret_30mmGAU8Avenger_Base` goes above 3600 RPM (3900), where a tick holds at most n = 2 shots and the extra shot (i = 1) gets `(2 - 1 - 1) x d = 0`; with CE the GAU-8's two shots of a tick leave from the same muzzle point (4 pairs per 50-round burst, gap 0.000), and the kernel now does the same (it calls the same postfix after its launch).
- **Re-measured with the kernel's own flight (2026-12-07, phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`)):** the kernel's shot now flies along its own heading (`ProjectileCE.headingDeg`, clockwise from north, the turret top's rotation), and `shotRotation` is that heading in Combat Extended's convention (counter-clockwise: `-headingDeg`), which the shared push still reads as `(sin r, cos r)`: so the push is mirrored across the line of flight, and the pushed shot then flies parallel to its line, off it by the mirrored part. Without CE, `high-rpm-spacing`'s forced three-shot ticks (line of fire 1.975 degrees off north): the middle shot pushed by the rule's 2.785 cells, 2.778 along the line and 0.192 across it, the other two at the muzzle (gap 0); the GAU-8's same-tick pairs at 3900 RPM still leave 0 apart. Still latent at the def's RPM; not decided here.
- **Idea:** decide what the spacing should be (the extra shots of a tick spread over the tick's flight, so i = 1 of 2 should be about half a tick ahead), use the heading the projectile flies, and change both modes together (a CE-mode change). `high-rpm-spacing` asserts today's rule (gap 0 at the def's 3900 RPM; and, with three shots forced into a tick, the middle one pushed 2.785 cells along `(sin r, cos r)`, measured with CE as 2.778 cells backwards on a westward line of fire); update it with the fix.

### 50. The kernel calls the shared `Postfix_ProjectileCE_Launch_V2` directly, not through Harmony (closed)

- **Closed:** 2026-12-07 by phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`). The kernel's turret shot is launched through `ProjectileCE.LaunchKernel` (never through the 8-argument `Launch` by heading, which keeps the Harmony postfix for fragments), and `Verb_LaunchProjectileCE.TryCastShot` calls the shared postfix once after it, for the sub-tick push. `feature_scenario.mjs high-rpm-spacing` passes without CE (forced three-shot ticks: the middle shot pushed exactly the rule's 2.785 cells, the others 0; the same-tick pairs 0 apart), so the push is applied once. The warning below still holds for anyone changing the postfix.

- **Seen:** 2026-12-05, phase 4 Task 8 review.
- **Evidence:** `Standalone/Verbs/Verb_LaunchProjectileCE.TryCastShot` launches through vanilla's `Launch` (to keep a thing target) and then calls `HarmonyPatches.Postfix_ProjectileCE_Launch_V2(projectile, launcher, origin, shotAngle, shotRotation, 0, speed, equipment, distance)` itself, so the high-RPM sub-tick push (`pendingSubTickOffset`) reaches turret shots without CE. The same method is also a Harmony postfix on the kernel's 8-argument `ProjectileCE.Launch` (used for fragments). Changing it as if it were "only a Harmony postfix" breaks or doubles the kernel's spacing: adding `__state`, `__result` or other injected parameters (the direct call does not supply them), or applying it to the kernel's 8-argument `Launch` and routing turret shots through that overload (the push would run twice). `high-rpm-spacing` (forced three-shot ticks) fails if the push is lost or doubled. A comment at the method in `Shared/` would say this where it matters, but it needs proof that the CE payload stays byte-identical (comments do not change IL, but the hash check is the rule).
- **Idea:** when `Shared/` may change again, add that comment (or move the push into a plain shared helper both the postfix and the kernel call); until then this item is the warning.

### 51. A shot whose barrel tip lies off the map (closed)

- **Closed (the rest):** 2026-12-07 by phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`): without CE a shot now leaves the barrel tip along the turret top's rotation (the kernel's `Verb_LaunchProjectileCE.ShotHeading`), parallel to the centre's line of aim as with CE, not from the tip to the target. `feature_scenario.mjs muzzle-edge` (the four edges) and `muzzle-origin` pass without CE.

- **Closed:** 2026-12-05 by `7cf1deb` (phase 4 Task 8 fix round 1). Seen with Task 8's barrel-tip origin: without CE such a shot flew from the tip back to its target and landed there (west, south edge: the tip at -0.445 still truncates to cell 0) or logged "tried to de-register out of bounds", "Tried to get valid region out of bounds" and a NullReferenceException (east, north edge). With CE it is launched (a `launch` event, one round) and destroyed on its first tick without an impact: CE heads it along the aim from the centre, and from a tip already off the map that leaves the map at once. Now the kernel launches it (the round is taken, the launch is counted, the burst runs its full count) and removes it at once on the turret's cell. `feature_scenario.mjs` `muzzle-edge` checks all four edges in both modes (20 shots a burst each, destroyed within 2 ticks without impact, nothing landing near the target cell, the magazine down by one per launch, no error). Still different and left to the kernel's own flight model (phase 5): without CE a shot heads from the barrel tip to the target, with CE parallel to the centre's line of aim; it shows only on targets within a few cells of the tip.

### 52. Without CE a turret may fire with a wall standing in its barrel tip's cell; with CE it does not (closed)

- **Closed:** 2026-12-07 by phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`): before it takes a round, the kernel's `TryCastShot` judges the line of fire from the barrel tip (`Verb_LaunchProjectileCE.MuzzleBlocked`: the sight line from the tip's cell to the target's, the tip's cell included, over the cells up to 5 from the tip; the turret's own and the target's cells left out); a wall there refuses the shot, ends the burst and costs no round. In flight, a wall stops a shot from the first cell beyond the turret's footprint. `feature_scenario.mjs muzzle-edge` now asserts no shot with the wall in the tip's cell, placed first and mid-burst, in both modes (without CE: 0 and 0); `combat_scenario.mjs flight-wall-at-tip` (a wall put up 4 cells beyond the tip's cell during a burst): the burst's next shot is refused and the burst ends, then no shot in 600 ticks and the wall undamaged, in both modes.

- **Seen:** 2026-12-05, phase 4 Task 8 fix round 1, `feature_scenario.mjs --case=muzzle-edge` (b): `Turret_U20mmFlak38_Base` (3x3) with a granite wall (510 HP) spawned in the cell 3 cells out along its line to a held hostile 15 cells away, either before the turret looks for a target or right after the first shot of a burst.
- **Measured** (each run a fresh quicktest map, so the line's direction and the ground differ): with CE no shot was fired while the wall stood, in 900 ticks, in every run (5 runs with the wall placed first, 4 with it placed mid-burst). Without CE, wall placed first: 0, 3, 2, 2, 1, 2 shots in six runs, and 3 on the build before Task 8; wall placed mid-burst: 1 or 2 shots in each of six runs, and 2 on the build before Task 8. Every shot fired without CE hit the hostile or the ground, the wall was never damaged, and no error was logged in either mode.
- **What is known of the cause:** the kernel verb's `stopBurstWithoutLos` is true (read in game), so the kernel's `TryCastShot` line check (`TryFindShootLineFromTo` from the turret's position) found a line in those runs; why vanilla's check passes beside the wall while CE's does not was not confirmed. A shot that leaves starts, since Task 8, inside the wall's cell and is not stopped by it (vanilla's flight never intercepts within 5 cells of its origin), as it was not stopped from the centre before Task 8. So the difference is older than the barrel-tip origin.
- **Owner:** phase 5, which judges the line of fire from the muzzle. `muzzle-edge` asserts only what holds in both modes (no error; every shot fired ends) and records each mode's outcome in `wallOutcomeRecordOnly` (not a pass/fail).

### 56. Without CE, close-in defence (CIWS) turrets have no ground-target fallback (phase 7)

- **Seen:** 2026-12-05, phase 4 Task 9 review (recorded in Task 10).
- **Evidence:** the shared postfix `HarmonyPatches.Postfix_TurretGun_TryFindNewTarget` (`Shared/HarmonyPatches.cs`) has a CIWS part (`TryCIWSGroundTargetFallback`: a turret whose type name contains "CIWS" and that found no target gets a ground target). Since Task 9 that part sits in a `Backend.IsCE` branch, so it is compiled out of the Standalone build, and without CE the kernel turret's own `TryFindNewTarget` (`Standalone/Things/Building_TurretGunCE.cs`, `TurretTargeting.Find`) owns target choice; it has no CIWS fallback. (With CE the postfix's body never reached CE's turrets either, which are not `Building_TurretGun`s; CE's own multi-verb turret looks for a projectile with its CIWS verbs first and falls back to its ground search, decompiled `Building_Turret_MultiVerbs.TryFindNewTarget`.)
- **Today (from the code, not run):** nothing is lost yet. The kernel's `Building_CIWS_CE` (`Standalone/Things/Building_CIWS_CE.cs`) is an empty subclass of `Building_Turret_MultiVerbs`, whose `AttackVerb` (`Standalone/Things/Building_Turret_MultiVerbs.cs`) returns the gun's primary verb, or its first verb that is not a `VerbCIWS` when the primary is one; the turret's `TryFindNewTarget` (`Standalone/Things/Building_TurretGunCE.cs`) for a player turret is `TurretTargeting.Find`, which searches with `turret.AttackVerb` and the game's finder (`Standalone/Targeting/TurretTargeting.cs`), i.e. for ground targets. So without CE a CIWS turret intercepts nothing and takes ground targets with its ordinary verb. No scenario runs a CIWS turret against a ground hostile. The gap opens when interception is built: the "air first, else ground" choice must then be part of the kernel's own target choice; the shared postfix will not supply it.
- **Owner:** phase 7 (CIWS without CE).

### 57. Preserve ammo's redirect: the kernel's rule differs from CE's (known difference, owner's decision)

- **Seen:** 2026-12-05, phase 4 Task 10, `targeting_scenario.mjs` `preserve-retarget` in CE mode; rule read from decompiled CE (for its meaning) and settled in the Task 10 review.
- **Who decides, with CE:** AMC's CE-mode patch applies no geometry of its own: when the shot's target is a downed pawn it calls CE's own mid-burst retarget and accepts the result if it is a standing pawn, else aborts the shot.
- **CE's rule.** Let o be the turret's cell, D the target's cell when the retarget first saw that target in this burst, and L the distance from o to D. A candidate behind the turret (its projection on the line from o towards D is negative) is rejected. One whose projection lies past D is accepted when it is within 3 cells of D. One between the turret and the target is accepted when its distance from the line is at most 1 + 3/L cells (1.15 cells at L = 20). Filters: the current target's faction, that faction hostile to the turret's faction, not downed, hittable from the turret's cell with range not counted. Choice: the first match in the order of CE's pawn tracker, not the nearest; depending on that order its scan can also miss a pawn (an order effect, not a rule).
- **Measured (CE mode):** `Turret_U20mmSPzMarder_Base`, target A 20 cells ahead downed right after the first shot of a 15-shot burst, a standing hostile B of A's faction 15 cells out: B 2 cells beside the line was never taken (5 of 5 runs: the burst ended after its first shot; read in game, the verb's last target was A with its "shooting at downed" state set; B was shot in the next burst); B 1 cell beside was taken (14 shots at B). B behind the turret at (1, -2) was not taken (`preserve-behind`).
- **The kernel's rule** (`PreserveAmmoGlue.TryRetargetNearLine`, after Task 10's fix round): the segment from the turret's cell to the downed pawn's current cell; nothing behind the turret (negative projection rejected, as with CE); within 3 cells of the segment, which past the target means within 3 cells of it; a spawned, standing pawn of the downed pawn's faction that is hostile to the turret (thing-level `HostileTo`); valid by `TurretTargeting.IsValid`; a shot line from the turret's cell with range not counted; the one nearest the downed pawn first.
- **Remaining differences:**
  1. Band between the turret and the target: 3 cells without CE, 1 + 3/L cells with CE.
  2. Choice: nearest the downed pawn without CE, first found in CE's tracker order with CE.
  3. Reference cell: the downed pawn's current cell without CE, its cell when first seen in the burst with CE (the same for a pawn that has not moved).
  4. Hostility: the candidate itself hostile to the turret without CE (a prisoner or guest of that faction is left out), the candidate's faction hostile to the turret's faction with CE.
  5. Neither counts range when choosing: a candidate inside the gun's minimum range can be chosen; the kernel's next line check then ends the burst without a shot (seen in `preserve-behind`'s RED run).
- **To resolve (owner):** keep 3 cells (the plan's text, CE's evident intent), or narrow the kernel's band between the turret and the target to CE's 1 + 3/L, a one-line change in `TryRetargetNearLine`. `preserve-retarget` places B 1 cell beside the line, where both rules agree.
- **Decided 2026-12-06 (owner):** keep 3 cells beside the firing line without CE. The kernel's rule stays as it is; the differences listed above remain, on purpose.

### 58. With CE a burst is redirected even with preserve ammo off; without CE it is not (untested)

- **Seen:** 2026-12-05, phase 4 Task 10 review.
- **Evidence (code):** CE's mid-burst retarget is CE's own feature: it runs before every shot whenever CE's setting for it is on (its default), whatever AMC's preserve-ammo toggle says, so with CE a burst whose target goes down or becomes unhittable moves to a neighbour near the line (rule in TODO 57) with preserve ammo off too. Without CE the kernel redirects only inside preserve ammo (`PreserveAmmoGlue.BeforeShot`).
- **Untested:** `preserve-off` has no neighbour near the line; it shows only that the burst runs on at the downed pawn in both modes.

### 59. With preserve ammo off, both modes fire at the downed pawn again in a later burst

- **Seen:** 2026-12-05, phase 4 Task 10, `targeting_scenario.mjs` `preserve-off` (Marder, damage off, A downed after the first shot, 300 ticks watched after the burst).
- **Measured:** CE mode: after the full burst at the downed A, the turret shot A again in a later burst: first shot 296 ticks after the burst's end in two runs (burst end 387 → 683; 416 → 712; the window ended a few ticks later, so only that shot is in the record). Standalone: a full second burst of 15 shots at A, starting 129 ticks after the first burst's end (169 → 298-368). (Task 10's first report said the kernel does not re-engage; that was wrong.)
- **Not explained:** the kernel's search runs the game's finder with its threat flags, which leaves out a downed pawn (`Pawn.ThreatDisabled`) unless it can attack while crawling; `finder-rules` saw a downed pawn never acquired by a fresh flak turret. Why the Marder takes the downed A again (it was its current target; crawling) was not investigated. With preserve ammo on, such a burst is aborted at its first shot in both modes, so no round is lost.

### 60. Without CE another faction's turret does not leave spray discipline's ignored targets out of its search

- **Seen:** 2026-12-05, phase 4 Task 11 (code, not run).
- **Evidence:** with CE, AMC's postfix on CE's turret validator (`BackendCE/HarmonyPatches_SprayDiscipline.cs`, `Building_TurretGunCE.IsValidTarget`) drops a target on the comp's ignore list for every turret, whatever its faction. Without CE, `Standalone/Things/Building_TurretGunCE.TryFindNewTarget` passes the filter (`SprayDisciplineGlue.Ignored`) to the kernel's search, which serves only the player's turrets; another faction's turret uses vanilla's search (Task 9's choice, which keeps vanilla's rule that a hostile overhead gun shells a random colonist building), without the filter. A hostile Vulcan or GAU-8 with continuous firing on (the def's default) can then pick an ignored target again after each burst; the before-shot step releases the trigger at once, before any round is taken, so it wastes turns, not ammunition.
- **Also skipped for another faction's turret (Task 9 review):** the fire-arc check. The kernel's search (`TurretTargeting.Find`, with `TurretTargeting.IsValid`) applies `CompFireArc.WithinFireArc`; vanilla's search, used when prioritize closest does not decide for a non-player turret, does not. No difference today: the kernel's `CompFireArc` admits every target and CE applies an arc only with its "arc of fire" setting on (off by default; `targeting_scenario.mjs fire-arc-default`); it matters once firing arcs act (phase 5).
- **Idea:** filter vanilla's result for non-player turrets too (for example take the kernel's search when vanilla's answer is ignored), apply the fire arc there too, and add a non-player case to `spray-ineffective`.

### 61. A pawn downed by the harness's `pawn_down` could stand up again a few hundred ticks later (closed)

- **Closed:** 2026-12-05 by RimTestHarness `dbe06ea` (`pawn_down` keeps its pawn down) and, in AMC, phase 4 Task 11 fix round 1 (the preserve-ammo cases check that A is still down and count a risen A as a setup error, which the retry rule then retries).
- **Seen:** 2026-12-05, phase 4 Task 11, once in 7 Standalone runs of `targeting_scenario.mjs --case=preserve-abort`: the turret fired full 15-shot bursts with preserve ammo on at A, which it had downed and aborted on 300 ticks before (telemetry), so F was never shot.
- **Cause (established):** `pawn_down` called `HealthUtility.DamageUntilDowned`, which damages the pawn until the first downing and then clears `forceDowned`; nothing kept it down after that. A pawn downed by pain shock gets up through `Pawn_HealthTracker.CheckForStateChange` → `MakeUndowned` as soon as `ShouldBeDowned()` is false again (out of pain shock, able to move). Reproduced with a probe (20 held Drifters downed by `pawn_down` with damage off, as in the case, sampled every 10 ticks for 2000 ticks): 19 stayed down; 1, downed at pain 0.80 (exactly the pain-shock threshold), stood up about 250 ticks later at pain 0.7985 (natural healing) and walked off on a Goto job. `pawn_hold` had already been released by `pawn_down`; no mental state was involved.
- **Fix:** `pawn_down` leaves the pawn as the downing left it (awake, in pain shock) and keeps it down with a prefix on the game's private `Pawn_HealthTracker.MakeUndowned`, patched on first use, for the pawns it downed (`keptDown` in its result). Probe on the fixed harness: 0 of 40 stood up in 2000 ticks; `action_commands.mjs` holds twelve downed pawns for 2000 ticks in both modes.
- **Tried first and replaced (`9cddaff`):** keeping the pawn down with the game's Anesthetic hediff (sedated, unconscious). With Combat Extended this changed what a downed target is: CE's `spray-hold` then logged CE's own error "is hunkering without suppression" (`CompSuppressable.IsHunkering`) in 2 of 5 runs, against 0 of 8 before it and 0 of 6 with the old harness DLL put back, and 0 of 6 with the final fix. Why sedation matters to CE was not traced; the error itself is CE's check for a pawn whose hunker counter is still running after its suppression was zeroed (suppression on a pawn that cannot react, which a downed pawn cannot, zeroes it).

### 62. Spray discipline's ignore list and health window are not saved (both modes)

- **Seen:** 2026-12-05, phase 4 Task 11, `targeting_scenario.mjs --case=spray-save-load` in both modes, and `Shared/CompTurretSprayDiscipline.PostExposeData` (it saves the toggle, the shot count, the last target and its init flag; `ineffectiveTargets` and the window fields are not saved).
- **Effect:** after a load the turret has forgotten which targets it found ineffective and starts the window again: on a target it had already given up on it spends the window once more before ignoring it again (measured in `spray-ineffective`: 90 ticks and 46 rounds of the Vulcan).
- **Idea:** save the list (thing ids, expiry ticks, fail counts, ammo def) and the window; it is a `Shared/` change, so it changes the CE payload. When it is done, `spray-save-load`'s `ignoreListRebuilt` check (the list is empty after the load) must become "the list is as saved".

### 63. Before a shot, does CE mode's preserve-ammo prefix still run after spray discipline refused the shot? (unverified)

- **Seen:** 2026-12-05, phase 4 Task 11 review.
- **The kernel:** `Standalone/Verbs/ShotHooks.BeforeShot` is `SprayDisciplineGlue.BeforeShot(verb) && PreserveAmmoGlue.BeforeShot(verb)`: once spray discipline refuses the shot, preserve ammo's step does not run.
- **CE mode, from how Harmony works (not run):** a prefix that returns false skips the original method, but not, by itself, the prefixes after it, so CE mode's preserve-ammo prefix (`BackendCE/HarmonyPatches_PreserveAmmo.cs`, lower priority than spray's) may still run after spray's prefix refused the shot, and may then call CE's retarget and write the turret's remembered target. Either way the shot is refused and the burst ends the same way in both modes; what may differ is the turret's target afterwards.
- **Idea:** check it in CE mode (a run where spray releases on a downed pawn with a standing hostile near the line, reading the turret's target right after), and align the kernel's order if CE does run both.

### 64. On 15 of the 16 guns with a fire-mode command, the fire mode does not change the burst size (both modes)

- **Seen:** 2026-12-05, phase 4 Task 12, from the defs and `Shared/HarmonyPatches.Postfix_Verb_ShotsPerBurstFor`: whenever the turret's `CompTurretBarrel` has `selectableBurstCounts`, the postfix replaces the burst size by the selected count (the barrel's "Burst: n" command) in every fire mode, Single included, in both modes. Every gun that offers more than one fire mode has selectable burst counts except the 155 mm GCT (`Turret_155mmGCT_Base`, whose barrel comp is empty): the 12 autocannons (Flak 38, Marder, SIDAM, BMP-2, FV510, Kugelblitz, Flak M42, DCA 40, M247 and the three unmanned ones) and the 120 mm TAK, 127 mm Otobreda and 76 mm Otomelara. On those the fire-mode command changes the mode the comp reports and nothing a player can see in the burst; Burst mode's `aimedBurstShotCount` is reached by no gun in game (`modes_scenario.mjs burst-size` can only measure Auto and Single, on the GCT).
- **Idea:** owner's choice: let the fire mode win over the barrel's count in Single (and Burst) mode, or hide the fire-mode command where the barrel's count decides. Either is a `Shared/` change (CE payload). The command's description without CE then needs rewording (TODO 77).
- **Decided 2026-12-06 (owner):** fine as it is: the barrel's count keeps deciding the burst size in every fire mode on those 15 guns, in both modes; no change to the shared code.
- **Verified (2026-12-05, phase 4 Task 13):** with the barrel's counts emptied for the step (`set_member` of the def's `TurretBarrelExtension.selectableBurstCounts` to `[]`, put back and checked), Burst mode on the unmanned Flak 38 fires the gun's `aimedBurstShotCount` (2 of the verb's 8) in both modes (`modes_scenario.mjs burst-size`, steps `flak*`): the fire mode's own burst size is right in the kernel; only the barrel's override hides it.

### 65. Aimed Shot when its aiming time is interrupted: the kernel aims afresh where Combat Extended does not (recorded difference)

- **Seen:** 2026-12-05, phase 4 Task 13, `modes_scenario.mjs --case=aim-interrupts` in both modes (facts per step in the case's output), and CE's `Verb_ShootCE.WarmupComplete` / `VerbTickCE` (decompiled, read only): CE keeps its "aiming" flag until a burst is fired, whatever ended the warm-up in between.
- **CE:** after the target is lost, fire is held, or a reload starts during the aiming time, the next burst fires when the gun's warm-up ends, without aiming (next shot 172 ticks after the new hostile / the release on the unmanned Flak 38: the warm-up of 171 only); a forced target ordered during the aiming time is fired at after the gun's warm-up only (36 ticks); a gunner who walks away makes it fire at once (the gunner is moving, so it stops aiming) and it fires right after being manned again (24 ticks). While CE's turret reloads with its warm-up running it does not tick at all (the warm-up waits).
- **Kernel (Standalone):** a warm-up that is ended (target lost, hold fire, turret off or unmanned) drops the aim, and a warm-up that ends on another target aims at that one: so the next burst always aims (the forced target 17 cells off: 95 ticks = 30 warm-up + 65 aiming); a turret whose gunner walks away fires nothing until manned again (then 94 ticks: warm-up and aim). A stale `isReloading` flag nothing is behind is cleared by the turret's periodic check (within 300 ticks; seen after 38), then the turret fires. No step leaves a turret stuck or firing at a lost target in either mode.
- **Consequence, lost and re-acquired targets:** a target that drops out of reach and comes back more often than every warm-up plus aiming time (on the Flak 38 at 30 cells: 171 + 93 = 264 ticks for a turret that has not fired, 171 + 46 = 217 after it has) is never fired at by the kernel, which starts its aim again each time, while with CE the turret needs only the warm-up (171) once it has started aiming.
- **Consequence, save and load during the aim:** CE saves neither its aiming flag nor its stored share of the aiming time (`repeating` is saved), so a game loaded in the middle of an aim makes CE aim a second time when the warm-up ends; the kernel saves its aim and fires when the remaining time runs out (`aim-save-load`, Review Focus 4 of the plan, which asks for this).
- **Also not modelled without CE:** CE's aiming flag reads the gunner's suppression and movement (a suppressed or moving gunner snapshots); the kernel has no suppression.
- **Idea:** owner's choice whether to keep the kernel's rule (each burst aims once, for its own target) or copy CE's carry-over.
- **Decided 2026-12-06 (owner):** aim again from scratch: the kernel's rule (each burst aims once, for its own target) stays; the difference from CE is kept on purpose.

### 66. How a gun that has fired shortens its aim: CE's rule and the kernel's (recorded differences)

- **Seen:** 2026-12-05, phase 4 Task 13 (and its review), CE's `Verb_ShootCE.RecalculateWarmupTicks` and `Verb_LaunchProjectileCE.TryCastShot` / `TryStartCastOn` (decompiled, read only), and `modes_scenario.mjs --case=aim-after-turn` / `first-shot-timing` in both modes.
- **CE's rule (with its default "faster repeat shots" setting):** a verb that has started a shot attempt since it was last reset keeps a stored share of the aiming time. Every burst start (an aimed burst has two: when aiming starts and when it fires) works it out again: the stored share if there is one, else 0.5 while aiming (0.25 when not aiming, 0.1 in Suppress Fire), then the larger of that and (the turn from its last shot's rotation to the target + the recoil the gun took since the last such reckoning) / 45 degrees; the result is stored, and when below 1 the warm-up left is multiplied by it (rounded down). The start of every shot attempt clears the stored share. So when an aimed burst starts aiming: after a burst that tried two or more shots the share is max(0.5, turn/45); after a one-shot burst it is max(s1, turn/45), where s1 was stored when that burst fired (its shot attempt cleared the share, then the not-aiming 0.25, or more if that shot's recoil exceeded 11.25 degrees). Measured at 30 cells: Flak 38 (three shots) 46 / 64 / 92 ticks at turns of 1.9 / 30 / 50.4 degrees; Msta (one shot) 23 / 61 / 92. A one-shot gun is not frozen at a quarter: the turn still counts.
- **Kernel:** `AimDelay.Repeated`: max(0.5, or 0.25 after a burst that tried one shot or none, |turn| / 45), turn = smallest angle from the bearing of the last fired shot to the new target. Same numbers on the Msta; on the Flak 38 61 instead of 64 at 30 degrees (CE adds the recoil of shots 2 and 3, about 1.4 degrees; within the case's tolerance of 20).
- **Smaller differences:** (a) the kernel marks "has fired" when a shot is fired, CE when a shot attempt starts (a burst whose first attempt fails counts as fired with CE only); (b) the kernel's last-shot bearing is the plain bearing from the turret's centre to the target, CE's is the aimed shot rotation (with sway and spread), and CE takes the plain difference of its two angles where the kernel takes the smallest turn (they differ only across the 0/360 line); (c) no recoil term without CE (phase 5); (d) when a burst's fire step tries no shot (target lost at that moment), CE keeps the share stored at its aim start for the next aim, the kernel uses the quarter; (e) a shot that AMC's spray discipline or preserve ammo refuses: the kernel counts it as tried, while in CE mode AMC's prefixes skip CE's shot method before it clears the stored share, so whether such a refusal counts with CE is unknown.
- **Idea:** model the recoil term when phase 5 gives the kernel recoil; otherwise none needed.

### 67. `modes_scenario.mjs burst-size` failed once in Standalone: the GCT's third burst stopped after two of its three shots

- **Seen:** 2026-12-05, phase 4 Task 13 fix round 1, one `modes_scenario.mjs --mode=standalone --case=all` run: `autoAgainIsVerbCount` false, no `burst_complete` for burst 3. Its telemetry (kept from that run) shows burst 3 going normally until it stopped: warm-up 120 set at tick 2173, aiming from 2293 (`burst_begin`), launches at 2308 and 2608 (mag 38 -> 36); at 2633, before the third shot (due 2908), the turret's target became none (`target_change` -1), and from then to the end (5173) it wrote no other sample: no new target, no warm-up, never reloading (flag 8 never set). In vanilla's turret tick a target is dropped while bursting only when the turret stops being active, manned or unstunned (or, through the forced-target reset, when it is no longer manned by a colonist); a turret whose gunner stays and whose target stands would have re-acquired the held hostile. (The `held: false` the case reported then is no evidence: it was read after the hostile had been destroyed; fixed in Task 13 fix round 2.)
- **Ruled out:** the tick budget (burst 3 started at the normal time and was still 2540 ticks short of the case's limit); the mode click or the aiming stage (the aim ran its 15 ticks and two shots were fired after it); a lost and re-acquired target (no re-acquisition at all); a reload (no reload flag, rounds left). Not reproduced in 15 runs of the GCT part sampled every tick (gunner on ManTurret throughout, hostile standing, third burst 1275 ticks after the second every time), in 5 runs of `mode-commands,mode-table,burst-size` in that order, or in the runs of fix round 2 (see the Task 13 report). Two guesses tested and not confirmed: the gunner's schedule turned to Sleep mid-burst (he stayed), a fire spawned 4 cells from him (he stayed). New colonists start with food 0.8 and rest 0.93-0.99.
- **Unknown:** why the turret stopped (gunner gone, breakdown, stun, the hostile). The case now records, when burst 3 is missing, the hostile's pawn block (read before it is removed), the gunner's thing block, MannedNow, Active, IsStunned, the breakdown comp's BrokenDown, the verb's state, the target, warm-up, cooldown and the timeline from burst 2 on (`facts.stuck`).
- **Idea:** read `facts.stuck` the next time it fails and fix the cause there.

### 68. Without CE, tracers and scattered sparks have no real carrier until airburst works (phase 5)

- **Seen:** 2026-12-05, phase 4 (R-FEAT sections 11 and 12; Task 7).
- **Evidence:** `CompProperties_ProjectileTracer` is on exactly two defs, `Airburst_Fragment` and `Airburst_Fragment_Large`, and the scattered-sparks comp on `Airburst_Fragment` only (`Common/Defs/Ammo/Projectiles_Fragments.xml`). Those fragments are thrown only by an airburst shell (`Shared/ProjectileCE_Airburst.cs`), whose airburst is switched off in the Standalone build until phase 5 (its `PHASE5` switch). So without CE no tracer is ever drawn and no spark thrown in play. The sparks fix (Task 7) is proven without CE on a fragment launched directly (`feature_scenario.mjs sparks`, harness `launch_projectile`); with CE on the fragments of a real 76 mm airburst shell. By reading, the tracer comp would work on a kernel fragment (it draws in `PostDraw` from the projectile's `velocity`, which the kernel sets); nothing has run it. `CompTracerLine` (a turret comp) is referenced by no live def (only `Common/Defs/ThingDefs_Buildings/Naval Guns/100mmModel1953.xml.bak`), so it is dead in both modes (TODO 71).
- **Owner:** phase 5 (fragments and airburst). Its airburst scenario should then check both comps on real fragments without CE.

### 69. Without CE an open-top gunner behind a gun shield takes full bullet damage (owner's decision D; phase 5)

- **Seen:** 2026-12-05, phase 4 research (R-FEAT section 3); accepted by the owner (decision D of the phase 4 plan).
- **Evidence (code, not run):** `Shared/HarmonyPatches_EnclosedTurret.cs` `Prefix_Pawn_PreApplyDamage` lets bullet damage (and projectile-explosive damage outside a blast) through unreduced when the turret has a shield (`HasShield`, `shieldArc > 0`), because the shield is meant to have resolved the hit already. The shield (`Shared/OpenTopShield.cs`) is reached only through `BlockerRegistry`, whose kernel stand-in stores the callbacks and calls none of them (`Standalone/Util/Compatibility/BlockerRegistry.cs`), so without CE no hit is blocked and the gunner takes the full damage. 14 turret files set an open-top `seatOffset`, nearly all with `shieldArc > 0`. Vanilla's hit test also uses the gunner's logical cell (the interaction cell), not the drawn seat, so where he is hit differs from CE as well (inferred).
- **Owner:** phase 5 ("Open-top gun shield: block chance by front arc" in the spec's mechanic table). Until then the open-top cases of the CE scenario regression run with CE only.

### 70. Without CE, ammo items never detonate or cook off when burned or destroyed (no owner yet; proposed for phase 5)

- **Seen:** 2026-12-05, phase 4 research (R-FEAT section 9, "Adjacent, not this comp").
- **Evidence:** with CE, ammo items explode or cook off when burned or destroyed (`AmmoDef.detonateProjectile`, `cookOffProjectile`; AMC's defs set them, for example `Common/Defs/Ammo/406mm2A3.xml`). The kernel parses those fields but nothing acts on them (`Standalone/Things/AmmoThing.cs`, `Standalone/Comps/CompExplosiveCE.cs`). AMC's own turret cook-off (`CompTurretAmmoCookOff`, on the turret's magazine) works in both modes (`feature_scenario.mjs cook-off`); this item is about ammo lying on the map, in stockpiles and in autoloaders. No phase of the spec lists it; phase 3's Outcome named it among the things for phase 5 (explosions), with the stack an autoloader drops when destroyed.
- **Proposal:** phase 5, with the kernel's explosions.

### 71. Dead code in both modes (R-FEAT section D)

- **Seen:** 2026-12-05, phase 4 research (R-FEAT sections 5, 11 and D).
- **Evidence (code):**
  - The FCS operability postfixes on `CanSetTarget` and `IsOperational` (`Shared/HarmonyPatches.cs`: the early lookup of `Building_TurretGun.CanSetTarget`, and `PatchTurretFCSOperability`'s `GetImplementedPropertyGetter(t, "IsOperational")` / `"CanSetTarget"`): in RimWorld 1.7 `Building_TurretGun` has neither member (only `protected virtual CanSetForcedTarget`), so they patch nothing on vanilla or kernel turrets; the CE side is TODO 23. The FCS requirement works through the `Active` postfix alone.
  - `CompTracerLine` (`Shared/CompTestLine.cs`, called from the `TryCastShot` postfix): no live def uses it (TODO 68).
  - `CompTurretBarrel.GetWarmupTimeFromVerb`: a kind mismatch makes it return its 0.5 s default always.
  - `CompTurretBarrel.IsCETurret` (TODO 15).
  - (The scattered-sparks postfixes were dead too; fixed in phase 4 Task 7.)
- **Why not now:** removing or retargeting any of these changes the CE payload; phase 4 allowed CE-payload changes only for the owner's decisions A and B.
- **Idea:** remove them, or point them at the members that exist, in the first phase that may change `Shared/` with the CE-invariance evidence of R-TEST section 5 (TODO 72).

### 72. Two copies of the burst-control policy (preserve ammo, continuous firing), one per backend

- **Seen:** 2026-12-05, phase 4 plan decision 2 (Tasks 10 and 11).
- **Evidence:** with CE the policy is AMC's Harmony patches on CE's verb and turret (`BackendCE/HarmonyPatches_PreserveAmmo.cs`, `BackendCE/HarmonyPatches_SprayDiscipline.cs`); without CE it was written again for the kernel (`Standalone/Features/PreserveAmmoGlue.cs`, `Standalone/Features/SprayDisciplineGlue.cs`, called in a fixed order from `Standalone/Verbs/ShotHooks.cs`), about 350 lines, so CE mode, which players use today, kept its exact code. Both call the same decision classes in `Shared/`. The task review compared the two branch by branch and found the same effect in every branch; the known differences are TODO 57, 58, 60 and 63, and the hold size (10) and release threshold (2), literals in the CE-mode code and named constants in the kernel.
- **Idea:** move the policy into `Shared/` once the CE-invariance evidence of R-TEST section 5 exists (Harmony patch order on a target, a tighter CE accuracy comparison), with `targeting_scenario.mjs` (both modes) as the safety net. Until then a change to one copy must be made in the other too.

### 73. The turret's head does not follow a new target during a burst (phase 5, with traverse)

- **Seen:** 2026-12-05, phase 4 research (R-PORT 1.3 and 2.4).
- **Evidence (code):** vanilla's `Building_TurretGun.Tick` returns before `top.TurretTopTick()` while a burst runs, so the drawn barrel stays on the burst's first target; each shot still goes to the verb's current target, so a burst that moves to another pawn (continuous firing's chaining, preserve ammo's redirect) fires sideways out of a barrel that points elsewhere. With CE, turrets with `TurretTrackingExtension.enableMidBurstTracking` (32 AMC files) or an FCS with `trackingAbility` turn their head during the burst (`BackendCE/HarmonyPatches_TargetTracking.cs`). Visual today without CE (the kernel has no traverse; shots leave from the barrel tip computed from the top's rotation, Task 8). Not tested in either mode.
- **Owner:** phase 5 (inertial traverse and mid-burst tracking).

### 74. Without CE a turret looks for a target every 15 ticks; CE's every tick

- **Seen:** 2026-12-05, phase 4 (R-PORT 1.1 and 4.2; Task 13's timing cases).
- **Evidence:** the kernel turret is vanilla's `Building_TurretGun`, whose tick calls `TryStartShootSomething` every 15 ticks once its cooldown is over (a hash interval); CE's turret calls it every tick. So without CE a turret acquires a target up to 14 ticks later, after its cooldown and when a hostile comes into view. Measured in `modes_scenario.mjs`: first-shot medians equal to CE's on the Flak 38, Marder and Msta, burst pacing within 12 ticks; those cases allow 20 ticks for this reason.
- **Idea:** none needed for play (a quarter of a second at most). If it ever matters, the kernel could call the search on every idle tick (a cost per turret per tick).

### 75. The scattered-sparks comp pushes the random state without a `finally`

- **Seen:** 2026-12-05, phase 4 Task 7 review.
- **Evidence (code):** `Shared/CompScatteredSparks.cs` calls `Rand.PushState()` and later `Rand.PopState()` without a `try`/`finally`. Since Task 7 the patches that call it catch and log any exception (so a visual effect can never cancel an impact), which means a throw between the push and the pop now leaves the game's random-state stack one level deeper instead of propagating. Pre-existing; no throw has been seen.
- **Idea:** wrap the body in `try`/`finally` with the pop in `finally`. It changes the CE payload, so it waits for a phase that may change `Shared/`.

### 76. The kernel verb's `ShotSpeed` is the projectile's speed; CE's is the charge's speed for guns with charges

- **Seen:** 2026-12-05, phase 4 Task 8 review.
- **Evidence (code):** `Standalone/Verbs/Verb_LaunchProjectileCE.ShotSpeed` returns the projectile def's `speed`; CE's returns the selected charge's speed for a gun with `CompCharges` (indirect guns). The only reader is the high-RPM sub-tick push in the shared `TryCastShot` postfix (`Shared/HarmonyPatches.cs`, by name), which runs only above 3600 RPM, which only `Turret_30mmGAU8Avenger_Base` reaches, and that gun has no charges. Latent. The member's doc comment says it equals CE's, which is true only for guns without charges.
- **Idea:** take the charge into account when phase 5 builds charges, and correct the comment.

### 77. Without CE the fire-mode command's description promises a burst-size change that most guns do not make (TODO 64)

- **Seen:** 2026-12-05, phase 4 Task 12 review.
- **Evidence:** `AMC_Standalone_FireMode_Desc` (`Common/Languages/English/Keyed/AMC_Keys.xml`) says the mode sets how many rounds the gun fires each time it shoots (full burst, short burst, one round). On 15 of the 16 guns with a fire-mode command the barrel's "Burst: n" count replaces the burst size in every fire mode (TODO 64), so the command changes nothing the player sees in the burst there. (With CE the command and its text are CE's own; the same override applies there, TODO 64.)
- **Idea:** settle TODO 64 first (the owner's choice), then word the description to match.
- **Decided 2026-12-06 (owner):** TODO 64 stays as it is (the barrel's count decides), so the fire mode does not change the burst size on those guns. The description's promise is still wider than what most guns do; rewording it to match stays open here.

### 78. With the shot leaving from the barrel tip, cover near the tip does not stop the turret's own shots (closed)

- **Closed:** 2026-12-07 by phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`). The kernel's own flight stops a shot at a wall from the first cell beyond the turret's footprint (no free zone; and the muzzle check refuses a shot with a wall within 5 cells of the tip: entry 52); cover and pawns on the way keep vanilla's chances with vanilla's distance ramp measured from the muzzle (none within 5 cells, full from 12). Measured with `combat_scenario.mjs flight-cover-near-muzzle` (the walls range's sandbag line 3 cells beyond the tip of `Turret_U20mmFlak38_Base`, a held hostile 7 cells beyond it, 60 shots): with CE 0 of 60 stopped by the sandbags (60 on the hostile), without CE 0 of 60 (60 on the hostile); band +-0.15. So CE's flight does not stop these shots near the muzzle either.

- **Seen:** 2026-12-05, phase 4 Task 8 review.
- **Evidence (code; not run):** vanilla's projectile flight does not intercept anything within 5 cells of where the projectile started. Since Task 8 a kernel turret's shot starts at its barrel tip (`projectileSpawnOffset` along the barrel, up to 5.5 cells on `Turret_30mmGAU8Avenger_Base`), so cover and walls within 5 cells of the tip, about 10 cells from the turret's centre on the longest barrels, are not intercept candidates for its own shots (before Task 8, within 5 cells of the centre). Related: TODO 52 (a wall in the tip's cell). Whether CE's flight behaves alike near its origin is unverified.
- **Owner:** phase 5 (the kernel's own flight and line of fire). A scenario with a wall 6-9 cells in front of a long-barrel turret, in both modes, would show it.

### 82. With continuous firing on, a held burst leaves the forced target and ignores a new force-attack order (both modes)

- **Seen:** 2026-12-06, phase 4 final review (I2), measured with `targeting_scenario.mjs forced-target` runs 3 and 4, CE first.
- **Evidence:** the manned Vulcan with continuous firing (spray discipline) on, A (0, 25) forced and a held hostile C at (1, 20), inside the 10-degree cone: in 600 ticks the held burst alternated between A and C, 10 shots each (`ShotsPerTarget`), 150 shots at each, never ending while both stood; the forced target stayed A. Then, during that hold, B (5, 9) was forced: the forced target became B at once, but in the next 600 ticks the hold kept walking A and C (150 shots each), with no shot at B and no `burst_complete`. CE and Standalone gave the same numbers. The cause, by reading: continuous firing's after-shot step (`BackendCE/HarmonyPatches_SprayDiscipline.cs` with CE, `Standalone/Features/SprayDisciplineGlue.cs` without) moves the burst to the next cone target after the quota whatever the forced target is (`CompTurretSprayDiscipline.TryGetNextConeTarget` has no forced-target test; only the ineffective-target rule exempts a forced target), and a force-attack order does not end a burst under way (vanilla's `OrderAttack`), which the hold keeps topping up while the cone holds a standing hostile (it ends when the cone empties or the magazine does). Without continuous firing a forced target is kept (runs 1 and 2).
- **Question for the owner** (phase 4 Outcome): should a forced target win over continuous firing (stay on it; end the hold on a new order), or is the walk across the cone intended? Changing it changes the CE payload (shared comp and CE-mode patch) and, to keep the modes equal, the kernel too; the phase 4 final review recommends settling it for both modes at once.
- **Resolved 2026-12-06:** the owner decided that the forced target wins, and it was built in both modes (`Standalone/Features/SprayDisciplineGlue.cs`, `BackendCE/HarmonyPatches_SprayDiscipline.cs`; the shared comp is unchanged; the forced target read is vanilla's `Building_Turret.ForcedTarget`, which both turret classes inherit). While the turret has a forced target, continuous firing never moves the burst and never clears or replaces the turret's target: it fires at the forced target while a shot at it is possible (standing or downed, in sight), else it releases the trigger; a shot whose target is not the forced target (a force-attack order given during the burst) is refused before any round is taken and ends the burst, so the turret goes to the new target under its ordinary rules; the trigger hold is unchanged. Evidence, `targeting_scenario.mjs forced-target`, CE and Standalone alike: run 3 300 shots at A, 0 at C (before: 150 and 150); step 4 the hold ended 1-2 ticks after the order (bound: the verb's ticks to its next shot + 2), no shot at A or C after it, the first shot at B 73 (CE) and 49 (Standalone) ticks after the release (bound: pause + warm-up + aim + 35, 155 and 128 ticks); step 5 clearing the forced target put C's first shot at the second shot after the clear; step 6 the downed forced A took all 150 shots of 300 ticks, 0 at D (before: 0 and 46); run 2 (A alone in the cone) one burst that never ends, 300 shots, before and after. The CE payload's decompiled diff from `a62bb25` is the one type `Patch_Verb_LaunchProjectileCE_SprayDiscipline`; the pinned hash was updated. Left over: TODO 93.

### 83. Mode swap resets the fire mode, the aim mode and the continuous-firing toggle (both modes)

- **Seen:** 2026-12-06, phase 4 final review ("declined to judge", recorded here).
- **Evidence (code, not run):** `Shared/CompTurretModeSwap.cs` carries prioritize closest (`prioritizeClosestEnabled`) and preserve ammo (`preserveAmmo`) onto the replacement turret (lines 176-177, 256-269), and nothing else of the turret's toggles: the replacement starts with its def's fire mode and aim mode and its def's continuous-firing default. This is shared code from before phase 4, so CE mode does the same.
- **Idea:** carry the three over as the two are; it changes the shared code, so the CE payload (needs the CE-invariance evidence of R-TEST section 5, or the owner's decision to change CE mode).

### 84. The FCS aim-time bonus does not shorten Aimed Shot's aiming time (both modes)

- **Seen:** 2026-12-06, phase 4 final review ("declined to judge", recorded here).
- **Evidence (code, not run):** the shared postfix `HarmonyPatches_AccuracyControl.Postfix_TurretWarmupScale` scales the turret's `burstWarmupTicksLeft` only on the tick it is newly set from 0 or less to more than 3 (the warm-up's start). With CE, Aimed Shot's extra aiming time is CE's own and comes after that warm-up; without CE the kernel's aim (`Standalone/Modes/AimDelay.cs`, Task 13) likewise runs after it. So the FCS item's `aimTimeMultiplier` shortens the warm-up only, not the aim, in either mode; the modes match (the kernel follows CE mode's existing behaviour).
- **Idea:** decide whether the FCS should shorten the aim too; doing it with CE changes the CE payload.

### 93. With CE, CE's own mid-burst retarget can still move one shot off a downed forced target (CE mode only)

- **Seen:** 2026-12-06, building TODO 82's rule ("a forced target wins over continuous firing"); read in CE's `Verb_LaunchProjectileCE.Retarget` / `TryCastShot` (decompiled, for its meaning) and AMC's CE-mode spray-discipline patch.
- **Evidence:** CE's mid-burst retarget runs inside `TryCastShot`, after AMC's spray-discipline prefix has let the shot go on, and it runs with preserve ammo off as well (TODO 58). When the burst's target, here the forced target, has gone down since the retarget first saw it, CE moves that shot to a standing pawn of the same faction within about 1 + 3/L cells of the firing line (TODO 57). AMC's after-shot step then sees a shot that was not at the forced target and releases the trigger; the turret's next burst starts at the forced target again, and CE's retarget, seeing a new target that is already down, keeps it. So with CE one shot can go to such a pawn, followed by a pause and warm-up; without CE (preserve ammo off) the kernel keeps firing at the downed forced target with no break. With preserve ammo on, both modes redirect one shot the same way (preserve ammo's own step) and then release. `forced-target` step 6 puts its cone pawn 3 cells beside the line, outside CE's band, so it tests continuous firing alone; the in-band case is not asserted.
- **Measured (2026-12-06, a scratch copy of `forced-target` with step 6's cone pawn D at (1, 20), inside CE's band; not committed):** with CE the first shot after A was downed went to D, the burst ended on it (`burst_complete` 1 tick after the downing) and a new burst at the downed A followed: 109 shots at A and 1 at D in the 300 ticks (150 at A in the committed layout), the forced target staying A. Without CE: 150 at A, 0 at D, no `burst_complete`.
- **Idea:** owner's choice: accept it (it is CE's retarget, which acts on every CE turret, not continuous firing), or keep CE's retarget off a forced target, which needs AMC to set CE's private retarget state or patch another CE method (not done: the brief for this change allowed neither without a report first).

### 94. "A forced target wins over continuous firing": what the review left (both modes)

- **Seen:** 2026-12-06, review of the change that resolved TODO 82; from reading the code, not from a run.
- **A forced ground cell:** a force-attack order on a cell is a forced target too. With continuous firing on and a hostile inside the cone, the burst used to move to the hostile after the 10-shot quota; it is now held on the cell while a hostile stands in the cone, until the order is cleared or the magazine is empty. No case fires at a forced cell.
- **Branches no step drives on their own:** the release when the forced target is gone, dead or out of sight (it shares its code path with the release steps 4 and 5 exercise); a save and load in the middle of a held burst at a forced target (the rule adds no state of its own; it reads vanilla's saved forced target).
- **The clear step** (`forced-target` step 5) does not check that a hold was running when the order was cleared, and its chain assertion also passes on the build before the change: it guards against a regression, it is not evidence of the change.
- **With CE (see TODO 93):** when CE's own retarget moves a shot off a downed forced target, AMC's CE-mode postfix copies the verb's new target onto the turret's current target before the forced release; the forced target itself is untouched and is taken again at the next burst.
- **Idea:** a `spray-save-load`-style step with a forced target, a forced-cell step, and a step that walks the forced pawn out of sight; decide whether a forced cell should hold a burst at all.

### 95. `modes_scenario burst-pacing` (Standalone): one attempt in which the unmanned Flak 38 never took its target

- **Seen:** 2026-12-06, the gate run on `ecf6b8e`: attempt 1 launched nothing in 6000 ticks and the case passed on its one allowed no-launch retry.
- **Evidence (the gate's no-launch snapshot):** the turret (the kernel's, spawned, the player's, magazine 160) had no target and never warmed up; the held hostile stood 30 cells due north, spawned, a pawn of another faction (the snapshot does not record whether that faction was hostile to the player in that game); no burst event and no new error. The turret's top stood at 151 degrees, away from the target.
- **Not established:** why the target search found nothing (sight line, fog, the pawn's faction not hostile to the player in that game, or the search itself). Not seen in the two earlier gate runs of the same day or in the task's own runs.
- **Idea:** have the no-launch snapshot record the hostility of the target's faction and the result of a sight-line check from the turret, so a repeat says which.

### 102. `modes_scenario burst-pacing` (CE): the 152 mm Msta once fired no fifth burst

- **Seen:** 2026-12-06, phase 5 Task 6, the first full `run_phase5.sh` run (step 7, the shared CE game, where `modes_scenario.mjs` runs first, so nothing had run in that game process before it): `Turret_152mmMsta_Base.fiveGaps` false. Its first four bursts completed on ticks 4067, 4810, 5553 and 6296, the same ticks as in every earlier CE run of the case on the `flat` range, and the fifth burst never began within the case's 6000-tick budget (gap 4: `toBegin` and `toLaunch` null). No new error; the other two turrets of the case gave their five gaps.
- **Not reproduced:** right after, 4 of 4 runs of the whole script in CE mode passed with the same ticks and the fifth burst on 7039: twice in its own process (`--case=all`, no `--port`), twice attached to a game launched the gate's way (runner launch, quicktest, then `--port`). So neither a shared game nor the case order explains it; earlier own-process runs on ranges (phase 5 Tasks 4 and 5) passed every time too.
- **Not established:** why the turret stopped: the gunner leaving it, the magazine, or the held hostile. The case records no snapshot when some bursts came.
- **Idea:** when fiveGaps fails, record the turret's ammo, its gunner's job and position and the held hostile's state, as the no-launch snapshot does.
- **Changed:** 2026-12-06, phase 5 Task 6 concerns round: when a turret's five gaps are not all there, `burst-pacing` records `facts.turrets.<def>.stall` (standalone_fire.mjs noLaunchSnapshot, read before anything is removed: the turret with its magazine, ammo, reloading, current and forced target, warm-up and cooldown; the gunner's job, position and draft; the held hostile; the turret's telemetry tail and burst events; new errors), and run_phase5.sh prints it. No check, budget or tolerance changed. The entry stays open until a repeat has been read.

### 98. `reload_scenario save-load-mid-reload` failed once on a reload that ended one tick after the load (test timing)

- **Seen:** 2026-12-06, the gate run on `e3b4a06` (Standalone, step 6): `jobResumed` false, every other check true.
- **Evidence (the case's own details):** saved at tick 589 with an empty magazine; `saveAndLoad` read tick 619 once the game was paused after the load; the reload's load event and the first sample with the reloading flag cleared are both at tick 620 (flag kept across the load); at the first look the turret already held 75 rounds and the hauler was on `Wait_MaintainPosture`. So the resumed job's wait ended one tick after the tick `saveAndLoad` reported: the game ran one more tick after that reading (the pause lands late; compare the entry on the game found unpaused after `tick` calls). The check's rule compared the load's tick with that reading (620 <= 619 is false), although the turret "had already been loaded by then", which is what its comment asks for. No job other than the resumed one can end in a load one tick after a load of the game: a new reload job first walks to the ammo and back.
- **Changed:** `resumed` now compares with the game tick read right after the first look (`ticks.lookTick`, the game paused), in `save-load-mid-reload` and `gunner-save-load`. Nothing else in the rule changed: a reload job at the first look, or a load by the first look with the flag kept.
- **Not established:** why the pause lands a tick late; whether other cases that read `loadedTick` (`modes_scenario`, `targeting_scenario spray-save-load`) can be off by that tick in a way that matters.

### 97. The "Reset reload" command: what the review left (Standalone)

- **Seen:** 2026-12-06, review of `bce6cee` (approved; nothing Critical or Important).
- **A comment says too much:** `Standalone/Things/Building_AutoloaderCE.cs` (class summary) says that after the reset "no cycle starts again" before the power is back. That holds for the unpowered autoloader only: a turret that touches a second autoloader with power is fed by that one at its next ask. The plan's Outcome says it correctly. Not changed now (a source change, for the next build).
- **Not tested:** several stuck turrets selected and one click (it rests on vanilla's grouping of `Command_Action`s: the harness selects one thing at a time); another faction's turret in dev mode; a colonist's own reload not showing the command (the code requires an autoloader in a cycle on the turret).
- **Test robustness:** `autoloader_scenario.mjs reset-reload` samples "absent during a powered cycle" in a 6-tick cycle caught at first sight, which relies on the game staying paused between harness calls; and a rare kernel no-shot (entry 30) would fail its firing check, with no retry. Either would be a false failure, never a false pass.

### 99. With CE, a turret's traverse state outlives its game: a later turret with the same thing id inherits it

- **Seen:** 2026-12-06, phase 5 Task 4 (the phase 4 scenarios moved onto prepared ranges), CE mode: `feature_scenario.mjs swap-rotation` failed `equalAfter3Ticks` (rotation set to 123, read 123 on the swap tick, 0 three ticks later) whenever `cook-off` ran before it in the same game process (`--case=cook-off,swap-rotation`: fail; `swap-rotation` alone 3 of 3 pass; after `overlay`, `fcs-text`, `swap-carry` or `fabricator-bubbles`: pass).
- **Evidence:** `Shared/TurretTrackingUtility.cs` keeps a `static Dictionary<int, TurretTraverseState> traverseStates` keyed by `thingIDNumber`, filled by `StepInertialTraversePreTick` and never cleared (no `Remove` or `Clear` anywhere). Loading a save restores the save's id counter, so every load of a range gives its first new thing the same id. A probe (CE, two loads of the `flat` range in one process): game 1 spawns `Turret_U20mmFlak38_Base` with id 24249 and ticks it (state `AuthoritativeRot 0, Initialized true, LastTickUpdated 929`); game 2 spawns `Turret_U127mmMark16_Base`, which gets id 24249 too, and the dictionary already holds game 1's state for it. `GetAuthoritativeBarrelRotation` and the pre-tick step then use that state instead of the new turret's rotation.
- **Players:** loading a save (or starting a new game) in the same session reuses thing ids, so a NonSnap turret can start from the barrel angle and speed of another session's turret that had its id; the dictionary also grows for the whole session. A small visual and aim-timing effect, CE mode (the shared code runs there).
- **Test side (done):** `swap-rotation` stays on a fresh quicktest game, whose thing ids differ from case to case; its header says why. Other cases on ranges can meet the same stale state in a given case order; none failed for it in the task's runs.
- **Idea:** drop a turret's entry on despawn, or keep the state on the turret (a comp or a `ConditionalWeakTable`), or clear the dictionary on game load. Changes the CE payload (Shared code).
- **Changed:** 2026-12-06, phase 5 Task 5: `turret_smoke.mjs` now loads the `flat` range once per turret, so in CE mode every turret of a run gets the same thing id and meets the previous turret's state (the dictionary held 1 entry before each of the 56 attempts). Measured in one CE game, each turret fired twice in the smoke's order: once as the smoke does, once after `traverseStates.Clear()` (harness `read_object` call on `static:AbsolutelyMoreCannons.TurretTrackingUtility`): all 56 passed both times with the same attempts; the first launch came on the same tick for 30 turrets and 1 to 13 ticks apart for 26 (most 1-2; 88 mm Flak 41 11, 406 mm 2A3 13), against the case's 3000-tick budget, partly noise (the gunner is a random colonist). The smoke checks no time, so its results do not move; it stays on one range load per turret. A case that checks timing on a NonSnap turret in CE mode should still clear or avoid the stale entry.
- **Changed:** 2026-12-06, phase 5 Task 7: seen again in `combat_scenario.mjs ref-shield` (CE): its Flak 38, spawned facing north with no target, turned to 270 by itself when the case ran after `ref-traverse` (whose Flak 38 had the same thing id and ended facing west), and the front share moved from 0.27 to 0.87. Every `combat_scenario.mjs` case that measures a time or an angle now establishes the turret's state itself (fires at a first cell and settles; the firing cases' barrels must reach their target before the first shot anyway); `ref-traverse` gives the same ticks first in a fresh process and after ten other cases (one tick apart once, Karl-Gerät 180 degrees).

### 100. The CE turret smoke once failed `Turret_406mm2A3_indirect_Base` on a probe note that was not the fleck cap

- **Seen:** 2026-12-06, phase 5 Task 5, the "before" run of `turret_smoke.mjs` in CE mode on the unchanged scripts of `c092e69` (fresh quicktest game per turret): 55/56, `Turret_406mm2A3_indirect_Base` `fail: noProbeNotes` on its only attempt, with 1 launch, 1 impact ("ground"), no new error and `fleckCapReached: true`. So the telemetry run held at least one `note` event besides the harness's "fleck cap reached" note (entry 55), and that note's text was not in the smoke's output.
- **Not reproduced:** 5 later CE runs of the same turret (the task's dev run and its three after-runs of the smoke on the `flat` range, and the 2 attempts of the TODO 99 experiment) passed, each with the fleck cap note only.
- **Since then:** the smoke's line for a turret that fails `noProbeNotes` carries the notes' text (`probeNotes`, and the first one in `reason`), so a repeat says which probe hook wrote it.
- **Idea:** read the note (a telemetry probe hook that threw) and fix the hook in the harness, or record it as a known CE-mode note if it comes from CE's own projectile path.

### 101. A parked range colonist is undrafted by the game 10000 ticks after it was parked (cases on ranges)

- **Seen:** 2026-12-06, phase 5 Task 5 fix round 1 (review finding): the range colonists are kept out of the way by drafting them (`standalone_fire.mjs parkColonists`), and the game undrafts an idle drafted pawn by itself.
- **Evidence:** the game's `RimWorld.AutoUndrafter` (decompiled): every 100 ticks a drafted pawn whose job is the drafted wait and with no active hostile threat on its map is undrafted once 10000 ticks have passed since it was drafted or last did something; drafting an already drafted pawn does not restart the count, and the count is saved. The ranges are saved with their colonists drafted (count from the build: tick 600 or 900, loaded at 900-1200), so without a restart they undrafted 9500 ticks after a colony load (probe in the task's scratch); `parkColonists` now undrafts and drafts them again, so they stay drafted for 10000 ticks from the park (probe: drafted at +9800, undrafted by +10100).
- **Where it matters:** the phase 3 cases whose colonists work destroy every other range colonist (`dropColonists`), so they do not depend on it. The phase 4 scripts (feature, targeting, modes) and the phase 3 cases without colonists of their own keep the others parked; none of their tick budgets reaches 10000 ticks after the park (largest per-case loops 1500-6000), so nothing asserts it there. A future case on a range that runs longer than 10000 ticks after `rangeGame` must destroy the colonists it does not use, or park them again.

### 105. With CE, `Bullet_20x138mm_AP`, `Bullet_150mmKC36_APHE` and `Bullet_203mmSKC34_APHE` deal no damage (measured; the owner decides on their defs)

- **Seen:** 2026-12-06, phase 5 Task 7, `combat_scenario.mjs ref-no-damage-rounds` in CE mode (R-CE finding 4, phase 5 plan question 3).
- **Measured (CE, recorded in `DevTools/dualmode/baseline/combat.ce.json`):** each round launched 20 times from 8 cells (the harness's `launch_projectile`, Combat Extended's own `ProjectileCE.Launch` with the round's flat solution) at a granite wall (its hit points raised) and at a held Drifter: `Bullet_20x138mm_AP` 20 hits on the wall and 20 on the pawn, 0 damage events on either; `Bullet_150mmKC36_APHE` the same, 0 and 0; `Bullet_203mmSKC34_APHE` the same, 0 and 0. Neither the hit nor the `secondaryDamage` (Flame_Secondary 26, Bomb_Secondary 1574 / 2555) is applied. Control in the same set-up: `Bullet_20x139mm_APDS` (a `BulletCE`) damaged the wall on all 20 hits (209 in all) and the pawn on all 20 (38 damage events). So the Flak 38's only round, and the AP rounds of the 150 mm KC/36 and the 203 mm SKC/34, harm nothing with CE; without CE the kernel's projectile deals the hit (Standalone numbers in the task report).
- **Why (R-CE section 3, finding 4):** the three defs use `CombatExtended.ProjectileCE_Explosive` with `explosionRadius` 0 and no `CompProperties_ExplosiveCE`; CE's explosive projectile applies no hit damage and, with radius 0 and no comp, makes no explosion.
- **Decision pending (owner):** the plan's question 3 was answered "fix the three defs if Task 7 confirms it" (Task 13); Task 7 confirms it. Until then `ref-no-damage-rounds` holds the CE reference "no damage" and stays pending without CE.

### 106. With CE, a 155 mm GCT ordered onto a new ground cell turns to it, turns back to its last heading, waits about 1400 ticks, then turns again and fires

- **Seen:** 2026-12-06, phase 5 Task 7, `combat_scenario.mjs ref-traverse` in CE mode (recorded in `baseline/combat.ce.json`; the same numbers in every run, so deterministic).
- **Evidence:** `Turret_155mmGCT_Base`, manned, idle (its last burst complete, cooldown over) facing north, ordered (`turret_order_attack` x/z) onto a ground cell 30 cells east: the top turns 0 -> 89 degrees in 225 ticks (the inertial traverse R-CE section 8 predicts: about 232), then turns back to 0 over the next 240 ticks, stands for about 1370 ticks, turns to 90 again and fires 2151 ticks after the order. Ordered next onto a cell west (from 90), the same: back to 90 first, then about 1400 ticks, then 270, fire at 2376. The Flak 38 (65 / 110 ticks to turn 90 / 180 degrees, fire 95 ticks later: its aiming time) and the Karl-Gerät (indirect) do not do this. The case's facts (`headingPath`) hold the top's heading every 60 ticks.
- **Not investigated:** why (a target check that fails once the barrel is on the cell, the turret's idle return, its long cooldown or the verb's minimum range against the 7-cell barrel tip are guesses). The reference keeps CE's numbers as they are; a kernel that turns once and fires will be outside `ticksToFire`'s band for the GCT, and Task 11 should look at this first.

### 107. With CE, the 155 mm GCT once fired at about half its rate over a long run

- **Seen:** 2026-12-06, phase 5 Task 7 fix round 1, `combat_scenario.mjs ref-spread-reduction` in CE mode: the second GCT run reached 174 of 200 shots in 200040 ticks, where 200 shots normally take about 92000 ticks. Seen once before the gunner's needs were kept full (Task 7, 72 to 159 of 200 shots), and once after.
- **Not reproduced:** 10 more GCT runs (alone, after `ref-dark-rain`, and in the gate's case order) gave 200 shots in about 92000 ticks each; the gunner's food, rest, joy and mood were confirmed set.
- **Not established:** the cause. Possibly related to entry 106 (the GCT turning back and waiting before it fires) or entry 102 (a turret that stops between bursts).
- **Changed:** `fireAndCollect`'s limit is 400000 ticks (costs time only when it happens); a run that still falls short fails as a counted shortfall, and its facts hold the turret's state, the gunner's state and the last shot's tick. The entry stays open until a repeat has been read.

### 108. Without CE, a kernel shot does not notify things near its impact (`Notify_BulletImpactNearby`), and its stagger has no effecter

- **Seen:** 2026-12-07, phase 5 Task 9 (the kernel's impact built as vanilla's `Bullet.Impact`).
- **Evidence (code):** vanilla's `Bullet.NotifyImpact` passes a `BulletImpactData` whose `bullet` field is typed `RimWorld.Bullet`; the kernel's projectile is not a `Bullet`, and two readers in the decompiled game dereference it without a null check (`SmokepopBelt`, `BroadshieldPack`: `impactData.bullet.DamageDef`, `.Launcher`), so the notice cannot be sent with the kernel's projectile or with none. So a raider's smokepop belt or broadshield does not react to a kernel turret's shots landing near him (vanilla turrets' shots make it). `StaggerHandler.Notify_BulletImpact(Bullet)` has the same type; the kernel applies its rule through the public `StaggerFor` (body size against stopping power, the race's stagger ticks and speed factor), without the race's stagger effecter (a private field).
- **Idea:** decide whether the belts should react (e.g. the kernel calls the belts' own trigger, or spawns no notice at all as now); with CE they react to CE's projectiles only if CE does so.

### 109. Without CE, off screen a kernel shot that hits something on the way lands on the tick the game moves it

- **Seen:** 2026-12-07, phase 5 Task 9, `combat_scenario.mjs flight-step-parity`.
- **Evidence:** the game moves a projectile every tick on screen and every 15 ticks off screen (always 15 in the harness's headless game). The kernel asks to be moved on the tick its flight ends and on the tick it reaches its intended target (`ProjectileCE.KernelUpdateRateTicks`), so those land on time; a wall, cover or pawn met on the way is found in the step that crosses it and lands on that step's tick, up to 14 ticks late. The same 50 seeded rounds over 35 sandbags, run twice: the same things hit at the same places, the rounds that ended on the ground on the same tick, and a hit on a sandbag up to 3 ticks apart between the runs (the steps are aligned to the game's tick count, not the launch). A thing that appears on the line after a shot left but before the game first moved it is met too: in `flight-wall-at-tip`'s first form, a wall put up 3 ticks after a launch (the shot then 8 cells past its cell if moved every tick) was hit by that shot without CE, and not with CE. Vanilla's own flight does the same; Combat Extended moves its projectiles every tick.
- **Idea:** if a time matters (a shield's or a later task's measurement), also ask to be moved on the tick of the next cell holding a candidate (a walk ahead once per step).

### 110. With CE, a 155 mm HE shell saved in mid-flight is destroyed on its first tick after the load

- **Seen:** 2026-12-07, phase 5 Task 9, `combat_scenario.mjs flight-save-load` in CE mode (not a case of CE mode since).
- **Evidence:** `Bullet_155mmGCT_HE` launched by `launch_projectile` (CE's own `ProjectileCE.Launch` with its trajectory worker's angle, from height 1 to a ground cell 100 cells north) and `Bullet_20x138mm_AP` at a held hostile 60 cells north, the game saved 8 ticks in: unsaved, the shell flew on and ended 19 ticks later (on the hostile, which stood on its line); loaded, the shell's first event was a `destroy` at tick 909 (one tick after the load), where it stood when saved, without an impact. The 20x138 mm round went on exactly as its unsaved twin (impact on the hostile at the same tick and place). Without CE both rounds go on exactly as their twins.
- **Not established:** why (CE's saved trajectory state for an arcing shell, or how the harness's launch set it up). Phase 4's save-load cases cover turrets, not shells in flight.

### 111. With CE, `ref-explosion`'s 76 mm far-wall number was fragment damage left to chance (closed)

- **Seen:** 2026-12-07, phase 5 Task 9, two CE compare runs of `combat_scenario.mjs --case=all` on the same build: `76mmOtomelaraC_HE.d5.all` (all damage per shell on the wall at (3 east, 4 north), 4.7 cells from the burst) 4.3, then 5.7, against the reference 0 and the band "x0.67-x1.5 or within 5".
- **Measured** (ref-explosion 10 times in one CE game): at 3 shells per number `d5.bomb` was 0 in every run (the wall is beyond the 76 mm's blast) and `d5.all` (Fragment damage only) was 0, 4, 2.7, 1.3, 0.7, 1.3, 2.7, 4, 3, 4.3: a stray-fragment number, mean about 2.4, against a reference of 0 recorded from a run in which no fragment hit that wall. Every other number moved by under 2 (Bomb damage within 0.2%). At 10 shells, 10 more runs: `d5.all` 1.8 +- 0.61 (0.8-2.6); the other `.all` numbers of the 76 mm 538.5 +- 1.6, 399.6 +- 1.5, 241.7 +- 1.2; the 155 mm's all within 1.
- **Closed:** 2026-12-07 by the Task 9 concerns round (`test: combat scenario concerns round: ...`): `EXPLOSION_SHELLS_PER_NUMBER` = 10 in both modes, the CE reference recorded again at 10 (`d5.all` 1.2, `d5.bomb` 0). The band is unchanged; a chance failure of `d5.all` needs a difference of 5 against a standard deviation of the difference of about 0.9, so it is negligible. The far wall's `all` still measures stray fragments, not the explosion (its `bomb` is the explosion's: 0); the case's meaning is kept, as more shells were enough.

### 112. Without CE, a shell's `aimHeightOffset` is not added to the aim's height

- **Seen:** 2026-12-07, phase 5 Task 10 (code reading while building the up/down half of the accuracy model).
- **Evidence:** R-CE section 2: with CE a projectile's `aimHeightOffset` is added to the height it is aimed at (capped at 2 under a roof). Four AMC shells set it, all airburst rounds at 1.4 (`Common/Defs/Ammo/76mmOtomelaraC.xml`, `203mmSKC34.xml`, `122mm2A12.xml`, `152mm2A65.xml`). The kernel's shot (`Verb_LaunchProjectileCE.TryCastShot`) aims a pawn target at a height in its body's 45-85 % band and adds nothing for the shell, so without CE those rounds are aimed 1.4 cells lower than with CE.
- **Idea:** add the offset to the aim's offset (`ShotAccuracy.AimOffset`) when the airburst model is built (phase 5 Task 14), and measure the airburst cases with it; left out now because it would make the airburst rounds pass over pawns before their proximity fuse exists without CE.

### 113. Without CE, a pawn target is twice as wide for the kernel's flight as for Combat Extended's

- **Seen:** 2026-12-07, phase 5 Task 10 (reading R-CE section 2 beside `FlightRules.TargetHalfWidth`).
- **Evidence:** with CE a standing human's collision box is 0.5 cells wide (`GetCollisionBodyFactors` reads (0.5, 1) for a Drifter, measured in Task 10). The kernel's flight meets an intended pawn when its centre is within 0.5 × body size (at least 0.5) of the line: a band 1.0 wide for a human. Task 10 brought the pawn's height to CE's 1.0 (it was 1.5), which `ref-burst-pattern`'s shot 2 needs; the width was left: no accuracy case is at its edge (an aimed Flak 38's sideways error stays within 0.35 cells at 40), but a Snapshot burst or a Shooting-0 gunner hits a pawn more often without CE than with it.
- **Idea:** halve the half width (0.25 × body size, as CE's box) when a case measures hit shares of a wider sideways spread, and say which cases move.

### 114. With CE, `flight-own-turret`'s 127 mm Type C once stopped after 39 of 100 shots: a wild bison mauled its gunner (closed)

- **Closed:** 2026-12-07 by phase 5 Task 10's concerns round (`test: flight-own-turret keeps its gunner at the turret`). `fireAndCollect` (`combat_scenario.mjs`, every case that fires a turret, both modes) now destroys every spawned pawn of no faction every 600 ticks (`removeWildlife`; the result lists them as `wildlifeRemoved`), and replaces a held target that has left its cell as it replaces a downed one (`offCell`). Shown: the case 5 times in one CE game after all other CE cases (100 of 100 shots each), twice without CE.
- **Seen:** 2026-12-07, phase 5 Task 10, `combat_scenario.mjs --mode=ce --case=all` (all CE cases in one game; the case ran after the accuracy cases).
- **Evidence:** `typeC127: 39 of 100 shots in 400020 ticks; last shot at tick 23595`; the gunner undrafted with job `FleeAndCower`, then downed. The run's telemetry (`damage` events) gives the cause: thing 38214, a wild **Bison** that had walked onto the map (the ranges are built without wildlife, which keeps arriving from the edges), was hit by one of the turret's stray fragments 70 cells away at tick 20578 and turned on the shooter: from tick 22345 it hit the gunner six times (Blunt, Poke) until he fled and went down at 24010, and went on to maul the replacement hostiles. Earlier in the same run (tick 2030-3730) a replacement hostile, nicked on its cell by the blast of a shell, left its cell and crept 15 cells to the turret's south-east corner; the turret fired at it point-blank and the shell hit the turret's own footprint (the one shot `onOwn`, a 306 Bomb on the turret: `typeC127NoShotOnItself` false). Neither is what the case tests, and neither comes from Task 10's CE change (it makes the turret's per-turret `spreadReduction` 0.1 act on its shots: spread × 0.9, which moves no shot onto the turret or its gunner). The same case alone passed twice before the fix.

## Loader and build

### 9. A refused mod still reads its textures and sounds

- Documented, not fixed. Costs start-up time in a state the player is told to fix.

### 10. The mode log line carries no build stamp

- The commit hash was dropped from the DLL version to make builds reproducible, so a log no longer says which build produced it.

## Harness (RimTestHarness)

### 11. Minor items

- The harness DLL does not rebuild byte-identically.
- The matrix's single-instance guard is skipped on Windows.
- `matrix` accepts `wait: "none"`, which makes a case pass without waiting for the game.

### 16. `def_dump` cannot show which things a `ThingFilter` allows

- **Seen:** 2026-12-04, Task 9 (phase 2), checking that `Standalone/Patches/Chemfuel.xml` turned the FSX ingredients of AMC's ammo recipes into Chemfuel.
- **Evidence:** `def_dump defName=MakeAmmo_155mmGCT_HE type=RecipeDef depth=6` prints each `ingredients[i].filter` as `{"$class":"Verse.ThingFilter","allowedHitPointsConfigurable":true,"allowedQualitiesConfigurable":true}`: the allowed defs live in private fields, and the dump lists public fields only. So `def_parity.mjs` cannot compare recipe ingredients between modes. The swap is proven only indirectly (a patch operation that matches nothing logs "Patch operation ... failed", and the Standalone load has 0 errors).
- **Idea:** let `def_dump` print a `ThingFilter` as its `AllowedThingDefs` (sorted defNames).

### 31. Parity cannot compare recipe ingredient counts

- **Seen:** 2026-12-05, phase 3 Task 7 (stand-in ammo recipes) and its review.
- **Evidence:** `IngredientCount.count` is a private field, so `def_dump` prints each ingredient's filter but not its count; `def_parity.mjs` compares which defs a recipe takes (FSX/Prometheum versus Chemfuel is ignored by entry) but not how many. The counts of AMC's 46 FSX-to-Chemfuel recipes and of the eight stand-in recipes (`Standalone/Defs/StandIns/Recipes_StandInAmmo.xml`, copied by hand from CE's `20x102mmNATO.xml` and `30x173mmNATO.xml`) are checked by nothing automated. `crafting_scenario.mjs` spawns 300 of each ingredient because it cannot read them either.
- **Idea:** let `def_dump` print an `IngredientCount` with its count (public `GetBaseCount()`), then the existing recipe dump probes compare them.

### 32. The stand-in ammo's market value differs between modes and nothing compares it

- **Seen:** 2026-12-05, phase 3 Task 7.
- **Evidence:** the eight stand-in cartridges (`Ammo_20x102mmNATO_*`, `Ammo_30x173mmNATO_*`) set no `MarketValue`, in either mode; the game computes it from the recipe (`StatWorker_MarketValue.CalculatedBaseMarketValue`: ingredient values plus work). With Combat Extended the recipe takes FSX or Prometheum, in Standalone mode Chemfuel at the same count, so the computed values differ (trade prices of those cartridges included). The harness has no command that reads a computed stat, and `def_dump` skips cached fields, so the difference is neither measured nor checked.
- **Idea:** a harness command for `GetStatValueAbstract`, then a parity probe; or give the stand-ins CE-mode's computed value in `statBases` once it can be read.

### 79. `find_cell` with a large clear radius can find nothing on an unlucky quicktest map

- **Seen:** 2026-12-05, phase 4 Task 1 review.
- **Evidence:** `find_cell {clearRadius: 4}` searches within its default radius (20 cells) of the first colonist for a 9x9 clear area; on some generated quicktest maps there is none, and the test fails on setup. `runner/tests/object_commands.mjs` widened its search (`radius: 50`); `runner/tests/ammo_commands.mjs` and `runner/tests/standalone_reload_events.mjs` still make the narrow call. The AMC scenario scripts retry such a setup error (up to 3 attempts); the harness tests do not.
- **Idea:** widen the radius in those two tests, or let `find_cell` widen its own search when it finds nothing.

### 80. The harness's `pawn_hold` may throw on a held pawn left over from an earlier game when there are several maps

- **Seen:** 2026-12-05, phase 4 Task 4 review (reading, not run).
- **Evidence:** `InCurrentGame` (`Source/RimTestHarness/ActionCommands.cs`) reads `p.Map` of a pawn held in an earlier game of the same process; a stale pawn's map index can be at or beyond the new game's map count, and the getter could then throw. With one map per game (every test today) it does not arise.
- **Idea:** compare the pawn's map with the current game's maps without going through its `Map` getter, before multi-map tests (phase 6, cross-map shelling).

### 86. Harness polish left from phase 4 Tasks 1, 2 and 11

- **Seen:** 2026-12-05, the reviews of phase 4 Tasks 1, 2 and 11; listed again by the phase 4 final review (2026-12-06).
- **Evidence:** `read_object` given both a root and a call ignores the root without saying so; `things_near` accepts a negative radius; `set_member`'s conversions are tested for a few kinds only (bool, target, list), and nothing tests the fleck cap or a setter that throws; `damage_thing`'s `absorbed` flag can be reset by nested damage; a damage-worker patch that failed is remembered as done (not retried); `ignite_thing`'s `attached` path is unverified; a `launch_projectile` that fails leaves its projectile spawned; in `ActionCommands.cs` the doc comment of `PawnHold` sits above `PawnKeptDown`.
- **Idea:** one small harness tidy-up pass with a test per item.

### 103. The harness's `action_commands.mjs` test once found no cell with a clear line on its random map (CE mode)

- **Seen:** 2026-12-06, phase 5 Task 6, the first `run_phase5.sh --reuse-ce` run (step 9): `RimTestHarness/runner/tests/action_commands.mjs` passed in Standalone mode, then in CE mode threw "no cell 12 away from (130, 130) with a clear line" (its `cellInSight`, line 64, from line 188) before its checks ran. Not seen in the gate's other runs of the day (5 full or quick runs that ran it, each green) nor in phase 4's.
- **Evidence:** the test starts a fresh quicktest game (a random 250x250 map) and looks for its layout around the map's centre; a rock or wall on every candidate line is the same class of setup failure as the scenario scripts had on random maps before the prepared ranges (R-SPEED 1.6, TODO 96). The harness test has no setup-error retry, so it fails the gate.
- **Idea:** move the harness tests onto a cleared area (`clear_area` around the centre first, or a range save), or give them one printed retry on a setup error, as the scenario scripts have.
- **Changed:** 2026-12-06, phase 5 Task 6 concerns round: before its line search the test clears a 10x5 strip from 5 to 14 cells east of its 9x9 area (`clear_area`, Concrete, pawns kept), so the east line is clear on any map; `cellInSight` still checks the line it takes. 12 runs of the test alone after the change (6 per mode): all passed. The entry stays open until the failure has not been seen for a while.

## Other

### 12. Combat Extended's "already has short hash" errors on reload

- Theirs, not ours: happens with Combat Extended alone. Worth reporting to the CE team.

### 25. Combat Extended's turret reload breaks when a game is saved and loaded mid-reload

- **Seen:** 2026-12-05, phase 3 Task 4, `reload_scenario.mjs --case=save-load-mid-reload` in a CE-mode game (failed in all 4 runs).
- **Evidence:** after the load, `Exception in SetupToils for pawn … driver=JobDriver_ReloadTurret (toilIndex=3)`: a `NullReferenceException` in `GenGrid.Standable` from `ThingUtility.InteractionCellWhenAt`, called by `CombatExtended.JobDriver_ReloadTurret.MakeNewToils` while the map is not set yet (only for a turret without an interaction cell, where the game searches the map for a cell next to it: the same case on the manned `Turret_20mmFlak38_Base`, `gunner-save-load`, passes in CE); then `Dropped Ammo_… in a null map.` and "the pawn is now jobless". Right after the load the turret reports `isReloading` true; 3000 ticks later its magazine is still empty. Theirs, not ours: AMC's Standalone reload job passes the same case.
- **Idea:** report it to the CE team.

### 26. `def_dump` shows no point of a `SimpleCurve`

- **Seen:** 2026-12-05, phase 3 Task 4, adding the `dumpStatReloadSpeed` parity probe.
- **Evidence:** `def_dump defName=ReloadSpeed type=StatDef` prints `postProcessCurve` as five `{"$class":"Verse.CurvePoint"}` entries in both modes: a `CurvePoint`'s coordinates are private fields. So `def_parity.mjs` checks the stand-in's skill factors and capacity weight against Combat Extended's, but not its post-process curve (copied by hand from CE's `Stats_Pawns_Combat.xml`).
- **Idea:** let `def_dump` print a `CurvePoint` as its `x`, `y` (public properties `X`, `Y`).

### 35. Combat Extended: a shell whose fragments kill the pawn it hit throws in CE's suppression code (CE mode)

- **Seen:** 2026-12-05, phase 3 Task 9: a full `run_phase3.sh` run failed step 7 on `Turret_106mmM40_Base` ("NEW CE-mode failure: failed checks: noErrors"); in all, 2 of 5 full CE gate runs and 1 of 8 single runs. Root-caused on 2026-12-05 by a debugging investigation (CE's code read to learn the order of its steps; nothing of it copied).
- **The error:** `Exception ticking Bullet_106mmM40_HEAT… : System.NullReferenceException` at `CombatExtended.SuppressionUtility.InterceptorZonesFor(Pawn)` <- `CompSuppressable.IgnoreSuppresion(IntVec3)` <- `ProjectileCE.ApplySuppression(Pawn, Single)` <- `ProjectileCE.Impact(Thing)` <- `ProjectileCE_Explosive.Impact` <- `ProjectileCE.TryCollideWith` <- `ProjectileCE.Tick`. Every frame is Combat Extended's.
- **Mechanism (a Combat Extended bug):** when a shell that has both an explosion radius of its own (`projectile.explosionRadius`) and an explosive comp (`CompProperties_ExplosiveCE`) with fragments (`CompProperties_Fragments`) hits, CE first explodes it and builds the list of pawns near it to suppress, then lets the explosive comp explode, which throws the shell's fragments at once, inside the same call. If one of those fragments kills the pawn the shell hit, that pawn is no longer on a map, but it is still on the list; CE then applies suppression to it, and `SuppressionUtility.InterceptorZonesFor` reads the dead pawn's map, which is null, and throws. The rest of the impact is skipped: no other pawn on the list is suppressed, no danger notice is given for the blast area, and the shell is probably not destroyed (the destroy call comes after). The explosion and the fragments themselves have already happened, so the damage is dealt.
- **Which AMC shells:** the shells that have both an explosion radius and an explosive comp are `Bullet_106mmM40_HEAT` (`Common/Defs/Ammo/106mmM40.xml`: radius 1.5, explosive comp, fragments 7 large + 1 small), `Bullet_105mmL7A3_HEAT` (`Common/Defs/Ammo/105mmL7A3.xml`: radius 1.5, explosive comp, fragments 10 large + 1 small) and `Bullet_76mmOtomelaraC_SAP` (`Common/Defs/Ammo/76mmOtomelaraC.xml`: radius 0.5, explosive comp, no fragments comp). Only the two HEAT shells can trigger it: the SAP shell's explosive comp throws no fragments, so nothing kills a listed pawn inside the impact (found by a scan of every non-abstract ThingDef in `Common/Defs` with its parents resolved; `Patches/` adds none of these comps). Combat Extended's own shells and rockets with the same layout would do the same; not tested.
- **Rates measured** (2026-12-05, with the script now committed as `DevTools/dualmode/ce_fragment_suppression_repro.mjs`, on `Turret_106mmM40_Base`): against a standing target about 1 trial in 16; against a target downed first (easier to kill with the first fragments) 10 of 24 trials on the phase 3 trees and 5 of 14 on the trees from before phase 3 (AMC `testing` at 56275a4, RimTestHarness `main` at 8060e22). The error came exactly in the trials where a fragment thrown inside the impact killed the pawn. So it predates phase 3; the earlier 0 of 24 runs on the old trees (Task 9's experiment, one shell per run at a standing target) is consistent with a 1-in-16 rate (about a 21% chance of seeing none). Whether a retry plays a part was ruled out (one recorded failure was on a turret's first attempt), and so were the harness's hooks (none is in the throwing frames, and the old trees, without the CE hooks this phase added to the harness, show it too).
- **Players:** yes, in normal play with Combat Extended, whenever one of the two HEAT shells kills the pawn it hits with its own fragments: an error in the log, and the impact's suppression and danger notice are lost for that shot.
- **Options for the owner** (each changes CE-mode behaviour or involves a third party, so none is taken here): (1) report it to the CE team with the reproduction below; the fix on their side is to skip pawns that are no longer spawned before applying suppression; (2) an AMC guard in CE mode (a patch that drops despawned pawns before CE applies suppression), which changes the CE payload; (3) changing the two shells' defs (for example no explosion radius of their own, or fragments only from one comp), which changes how they play with CE.
- **How to reproduce:** in a CE-mode game (`runner.js launch --mods=ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness` from the harness's `runner/` folder), run `node DevTools/dualmode/ce_fragment_suppression_repro.mjs --mode=down --trials=24`: it prints a line per trial (`izf=1` when the error was logged, `sync[...]` the fragments thrown inside the impact and what they hit) and a summary `{trials, izf, syncKill, ...}`; expect `izf` close to `syncKill`, around 10 of 24.
- **Effect on the gate:** `run_phase3.sh` step 7 (CE turret smoke) gives an attempt whose only failure is this error (`noErrors` the only failed check, and every new error's trace naming `SuppressionUtility.InterceptorZonesFor`) ONE recorded retry, printed with a pointer to this item; the step fails if the retry fails too, or if more than 2 turrets needed such a retry in one run. Any other error is still an immediate failure. It is not in `ce_smoke_known_failures.json`, which is reserved for failures shown on the commit before phase 2.
- **Decided 2026-12-06 (owner):** do nothing for now.

### 43. A Bomb hit's cook-off chance differs between the modes

- **Seen:** 2026-12-05, phase 4 Task 3, `feature_scenario.mjs --case=cook-off` in CE mode: with the def's `cookOffChanceMultiplier` at 1000, a `damage_thing` Bomb hit that took `Turret_U20mmFlak38_Base` under its hit-point threshold never cooked it off (three hits in a row), while a Flame hit did at once.
- **Evidence:** `def_dump Bomb` gives `armorCategory` `Blunt` in CE mode (Combat Extended's change) and `Sharp` in Standalone mode (vanilla). `CompProperties_TurretAmmoCookOff.GetCookOffChance` tests the blunt branch before the explosive one, so with CE a Bomb hit takes the blunt base chance (`bluntCookOffChance` 0.0001), without CE the explosive one (`explosiveCookOffChance` 0.04 scaled by damage): about 400 times more likely without CE. Blast damage from shells and explosions (other damage defs) was not checked.
- **Idea:** decide which is intended (explosions cooking off magazines is the comment's intent for the explosive branch) and order the branches so that explosive damage is classed as explosive whatever its armour category. Changes CE-mode behaviour, so not in phase 4. The scenario forces the chance to 1 for every branch (multiplier 1e6), so it passes in both modes either way.

### 44. With Combat Extended, a manned AMC turret's target search does not use the gunner's sight while prioritize closest is on

- **Seen:** 2026-12-05, phase 4 Task 3, building the `view-transfer` scenario in CE mode.
- **Evidence:** with prioritize closest on (every turret's default), `BackendCE/HarmonyPatches_PrioritizeClosest.cs` replaces `Building_TurretGunCE.TryFindNewTarget` with the comp's own finder, and a manned `Turret_127mmSKC34_Base` whose gunner was walled in behind the turret's sight-blocking footprint acquired a hostile with `CompTurretViewTransfer`'s two switches off; with prioritize closest switched off it did not (CE's own finder asks the gunner, `TargSearcher`). So in CE mode view transfer's `TargSearcher` patch only matters when the player turns prioritize closest off. The scenario switches it off in both modes.
- **Idea:** when the kernel gets its own target choice (phase 4 Task 9), decide whether its prioritize-closest finder asks the gunner or the turret, and keep it the same as CE's; the `view-transfer` case keeps working either way since it turns prioritize closest off.

- **Task 9 (2026-12-05):** the kernel keeps CE's behaviour: while prioritize closest decides, the same comp chooses from the turret's own position (`CompTurretPrioritizeClosest.TryEvaluateSmartTarget`, the turret as searcher); with it off, the kernel's search (`Standalone/Targeting/TurretTargeting.cs`) uses vanilla's searcher, the gunner of a manned turret, through vanilla's own `TargSearcher` (so view transfer applies). Whether the comp should ask the gunner stays open, for both modes.

### 45. Without CE the accuracy settings and the accuracy inspect line are hidden; show them again once they act (closed)

- **Closed:** 2026-12-07 by phase 5 Task 10 (`feat: sway, mounted recoil, spread and aim modes act without CE`): without CE the kernel's accuracy model (`Standalone/Verbs/ShotAccuracy.cs`) reads the sway, recoil and spread sliders, the per-turret overrides and the FCS item's multipliers by the arithmetic of `HarmonyPatches_AccuracyControl`, so the three sliders and "Show Accuracy Override Info" are drawn in both modes (`Shared/AMCSettings.cs`) and `Comp_AccuracyOverride` shows its inspect line in both (`feature_scenario.mjs overlay`: `accuracyLineShown`, both modes; `settings` round-trips the four values in both). The spread slider is among them because the owner answered the plan's question 2 with "make it act in both modes": with CE it now scales the shot's spread too (`Postfix_ShiftVecReportFor_Spread`, the one approved change to the CE build in that task).

- **Seen:** 2026-12-05, phase 4 Task 4 (fix round 1), hiding the settings window's CE-only rows (`Shared/AMCSettings.cs`).
- **Evidence:** the sway, recoil and spread reduction sliders and per-turret overrides act only through `HarmonyPatches_AccuracyControl`'s patches on Combat Extended's `GetSwayVec`, `GetRecoilVec` and `ShiftVecReportFor`, which the kernel verb does not have (the Standalone payload's `harmony_patches` lists none of them; the CE payload's does). Without CE they change no shot, so the three sliders, "Show Accuracy Override Info" and `Comp_AccuracyOverride`'s inspect line ("AMC Accuracy Overrides") are hidden there behind `Backend.IsCE` (the `overlay` scenario checks the inspect line: shown with CE, absent without).
- **Idea:** when a later phase (phase 5: sway, recoil, spread on the kernel) gives these settings an effect without CE, show the rows and the inspect line again in the no-CE mode.
- **Decided 2026-12-06 (owner):** keep them hidden without CE until phase 5 gives them an effect.

### 85. With CE, a third-party XML patch that still sets the FCS's `rangeMultiplier` now logs a load error

- **Seen:** 2026-12-06, phase 4 final review ("declined to judge", recorded here).
- **Evidence (code, not run):** phase 4 Task 6 (the owner's decision A) removed the FCS range bonus, and with it the field `rangeMultiplier` of `FCSPropertiesDefExtension`, in both payloads. AMC's own `Items_FCS.xml` no longer sets it; another mod's patch that still does makes the game log an XML error for an unknown field at load (with CE as without). It follows from the owner's decision; no such mod is known.
- **Idea:** if one turns up, keep a dead `rangeMultiplier` field that is read by nothing (changes the CE payload), or tell its author.
