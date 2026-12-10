# To do after all phases (pending)

Problems found during the dual-mode work that are not yet done or settled. Archived work is in
[docs/archive/TODO-done.md](archive/TODO-done.md) (closed/fixed) and
[docs/archive/TODO-settled.md](archive/TODO-settled.md) (owner-decided, kept, or documented as no action).

Pending: 86 items (2026-12-10 split).

Each entry says what was seen, the evidence, and when. An item's number is permanent (scripts, plans and other
items cite it as "TODO n"), so items keep their numbers and are grouped by subject. A new item takes the next free
number. Implementations for the items below are in [implementation_plan.md](implementation_plan.md), Part 2.

Not on this list: the checks only the owner can do (Windows `Build.bat`, the refusal dialog in a windowed game,
the Options listing). Those are in the "Outcome" section of [the phase 1 plan](archive/superpowers/plans/2026-12-04-dual-mode-phase1-loader.md).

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
- **Not done (Combat Extended has them, the brief left them out):** a non-player autoloader starting filled on its first spawn (R-CE 3.13); the god-mode "+1" command; the extension's `allowedTurrets`/`allowedTurretTags` filter (no AMC def sets it); damage to the dropped stack when an autoloader is destroyed (done 2026-12-08, phase 5 Task 19: the stack takes CE's 0-100 Bullet hit as it falls out and may cook off or go up; `combat_scenario.mjs ammo-autoloader-drop`).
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

### 104. In the gate's shared games an error logged once can hide its repeat in a later script

- **Seen:** 2026-12-06, phase 5 Task 6 (by reading; no case failed for it): `run_phase5.sh` runs the phase 4 scripts, the turret smoke and the phase 3 cases in one game per mode, where the phase 4 gate gave each phase 4 script its own game. A message the game or a mod logs with `Log.ErrorOnce` (or `WarningOnce`) is logged once per process: if an earlier script's case triggers it, a later script's case that triggers the same error again logs nothing, and its "no new errors" check passes. The chain over which that can happen is now about three times longer (R-SPEED 2c already named the risk; TODO 92 is the case that met it inside one script).
- **Effect:** a regression that only repeats an error some earlier case of the same game already produced goes unseen in the gate; a case run alone (or in another order) would catch it.
- **Idea:** clear the game's once-only keys at the start of each case (a harness command calling `Log.ResetMessageCount` and clearing the `Log` once-keys set, or reading them before and after each case and failing on a key that was already set when the case's own code path reaches it); or have the harness count `ErrorOnce` calls that were swallowed since a cursor, so a case's no-errors check can see them.

### 142. Test tooling left from phase 5

- **Seen:** 2026-12-08, the phase 5 whole-branch review's triage of the deferred minors (Tasks 3, 6, 7, 10, 11, 18 and the gate restructure).
- **Evidence:**
  - the range cache key (`ranges_cache.mjs`) leaves out the mode's mod list and two helper files it depends on, and a range is built in the system's temporary folder and moved into the cache with a rename, which fails when the two lie on different volumes;
  - the runner's matrix (`matrix-lib.js`) runs two cases that share a name in the first one's game, silently, and no longer writes its report after each case, so an interrupted matrix run leaves no partial report;
  - the commit stamped on a recorded CE reference (`baseline/combat.ce.json`) and on the parity report is the commit the run started on, which is one behind when the run's own change is committed afterwards (no dirty flag);
  - each run of a save-and-load case (`flight-save-load`, `traverse-save-load`, `airburst-save-load`, ...) leaves its save file in the game's save folder;
  - the casing cases need the turret in the camera's view (the game throws flecks only where it would draw them); nothing in the cases says so, so a later harness change to the camera could make them fail for no fault of AMC's.
- **Idea:** one tidy-up pass over the tooling: the key's missing inputs, a copy-then-delete fallback for the rename, refuse duplicate case names, write the matrix report per case, a dirty flag on stamps, delete the save files after each case, a note (or a camera command) in the casing cases.

### 143. With CE, `flight-own-turret`'s full-size run logged Combat Extended's "hunkering without suppression" error

- **Seen:** 2026-12-08, the phase 5 fix wave's parity run (`parity_report.mjs`, CE mode, `flight-own-turret --parity`): its functional checks held but `noErrors` failed on two lines of CE's own, "CE: <pawn> is hunkering without suppression, this should never happen. Attempting to fix", naming two range colonists. The CE build is byte-identical to the gate's (`ce_payload.sha256` OK) and the gate-sized CE run of the same case passed the same day.
- **Evidence:** the message is Combat Extended's own self-repair notice from its suppression code; the case's 100 shots of the 127 mm Type C throw fragments near the range's colonists. Not investigated.
- **Idea:** if it is seen in a gate run, treat it as a CE known error (as TODO 35's), or keep the case's colonists out of the fragments' reach.

### 144. The gate's tolerance for the three known-flaky shield checks; a wrong number in a case's comment

- **Seen:** 2026-12-08, the re-review of the phase 5 fix wave and the first final gate run after it.
- **Evidence:** `run_phase5.sh` step 8 tolerates flips of `open_top front`, `rear` and `seat` (TODO 1, 2 and 4 are the checks). The fix wave capped the tolerance at one flip a run; the first full gate run after it failed on that cap alone, every other step green: `seat` passed (about 1 run in 5) and `front` failed (about 1 run in 3) in the same run, which those rates allow in about 1 run in 15. The CE build had not changed (its hash is pinned), so it was chance, and the cap was set to two the same day: the gate fails only when all three flip (about 1 run in 200). Separately, the comment above `flight-ground-cell`'s `landsNear` check in `combat_scenario.mjs` gives an aimed gunner's up/down deviation at 40 cells as about 0.15 cells; the case's own landings (within 0.4 cells) put it near 0.01. The check's 10-cell bound does not depend on it.
- **Idea:** make the three checks sound (TODO 1, 2, 4) and remove the tolerance altogether. Correct the comment when the file is next edited.

## Possible mod bugs

### 8. One hit reached the gunner from the front below the shield

- **Seen:** 2026-12-04, once in about 100 `front` runs, on b2a99ba (before any dual-mode change).
- **Evidence:** `gunnerYs: [0.985, 0.971, 1.042, 0.757]`, `belowShield: 1`, shield height 0.85 on `Turret_20mmFlak38_Base`.
- **Not investigated.** May be a real gap in the open-top shield, or a shot from an angle the test counts as "front".

### 15. `CompTurretBarrel.IsCETurret` is unused, and its namespace test can never match

- **Seen:** 2026-12-04, phase 2 Task 8 audit.
- **Evidence:** `Shared/CompTurretBarrel.cs` around line 240 tests `turret.GetType().Name` (a simple name) with `Contains(Backend.Namespace)`, which is never true; the `Contains("CE")` half makes it true for any turret class with "CE" in its name. Nothing reads the property.
- **Idea:** delete it, or make it a type test (`turret is Building_TurretGunCE`) if something needs it later.

### 19. Two copies of `AMC_Keys.xml`; the root one is never read

- **Seen:** 2026-12-04, phase 2 Task 10.
- **Evidence:** `Languages/English/Keyed/AMC_Keys.xml` and `Common/Languages/English/Keyed/AMC_Keys.xml` have the same relative path. They are identical except that only the `Common/Languages` copy has the two Standalone keys `AMC_Standalone_Magazine` and `AMC_Standalone_NoAmmo` (corrected by the whole-branch review of phase 2; this entry first said the files were identical). The game loads a language file of a given relative path once per mod, from the first load folder that has it (`Common` before the root), so keys added only to the root copy are missing in game (seen as a pseudo-translated key in the inspect string).
- **Idea:** delete the root copy.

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

### 33. Standalone: the dev "Hot reload Defs" action undoes AMC's ammo setup until a restart

- **Seen:** 2026-12-05, phase 3 Task 7 review (code reading of `Verse.PlayDataLoader.HotReloadDefs`, not run).
- **Evidence:** the debug action re-reads the XML and copies fresh values onto the existing def objects, and never calls `StaticConstructorOnStartupUtility.CallAll`, the call `Standalone/Setup/AmmoSetup.cs` hangs on (via `StandaloneBootstrap`). Afterwards AMC's ammo recipes are on no bench and its tradeability is `None` until the game restarts. Combat Extended's ammo injector has the same gap. Only a dev action reaches it; a full play data reload (language change) runs the pass again.
- **The same holds for `WarmupSetup` (2026-12-06, phase 4 final review):** since phase 4 Task 13 the same hook also runs `Standalone/Setup/WarmupSetup.cs` (each kernel turret's building warm-up set to its gun's `warmupTime`), so after "Hot reload Defs" the turrets' warm-up is the XML's again until a restart (from the code, not run).
- **Idea:** also hook the end of `HotReloadDefs`, if a player ever needs it.

### 37. Standalone: the reload job does not look at the selected ammo again when the hauler arrives

- **Seen:** 2026-12-05, phase 3 final review (code reading).
- **Evidence:** `Source/AbsolutelyMoreCannons/Standalone/Reload/JobDriver_ReloadTurret.cs` picks the ammo when the job is made and loads whatever the pawn carries (`StartReloading`, `Load`); nothing compares it with the turret's selected ammo at the turret. If the player changes the selection while the hauler walks, the old choice is loaded (the old rounds unloaded first if it is another type), and a second job then swaps it for the new selection. No round is lost (every swap drops the old rounds). Combat Extended's reload job does the same.
- **Idea:** fail the job at the turret when the carried ammo is no longer the selected ammo (`FailOn` on the work toil), if the owner wants it to differ from CE.

### 38. Standalone: the reload job clears the turret's reloading flag even when an autoloader started feeding it meanwhile

- **Seen:** 2026-12-05, phase 3 final review (code reading).
- **Evidence:** `JobDriver_ReloadTurret.cs` sets `isReloading` false in its load step (`Load`) and in its finish action, unconditionally. If an adjacent autoloader began a feeding cycle on the same turret while the colonist was working (`Building_AutoloaderCE` sets `isReloading` true when it starts a cycle), the colonist's job clears the flag under the autoloader. Harmless as far as known: the turret is then free to fire for the rest of the cycle and the autoloader's cycle still completes and clears the flag again; no round is lost. The autoloader's stocking job does check (`JobDriver_ReloadAutoLoader.cs`, it fails while the autoloader is feeding).
- **Idea:** clear the flag only when no autoloader is feeding the turret.

### 47. Standalone: the mode swap's `everSpawned` lookup misses a subclass of the kernel turret

- **Seen:** 2026-12-05, phase 4 Task 5 review (recorded in Task 6).
- **Evidence:** `Shared/CompTurretModeSwap.cs` marks the new turret as already spawned with `newTurret.GetType().GetField("everSpawned", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)`. `everSpawned` is a private field of the kernel turret (`Standalone/Things/Building_TurretGunCE.cs`), and `Type.GetField` does not return private fields of a base class, so for a turret whose class is a subclass of the kernel turret (for example the multi-verb turret) the lookup returns null, the `?.SetValue` does nothing, and the swap silently gives the free magazine again away from the home map. Latent today: all 13 turrets with an alternate def use the base class.
- **Idea:** look the field up on the kernel turret's type (`typeof(Building_TurretGunCE)` in the Standalone build, inside the existing `Backend.IsCE` branch) or walk the base types; `swap-empty-away` on a subclass turret would catch it. Not fixed now.

### 48. The high-RPM sub-tick spacing pushes extra shots along a mirrored heading, and is 0 for every AMC gun

- **Seen:** 2026-12-05, phase 4 Task 8 (muzzle origin), CE reference run of `feature_scenario.mjs --case=high-rpm-spacing`.
- **Evidence:** above 3600 RPM `Postfix_Verb_LaunchProjectileCE_TryCastShot` (`Shared/HarmonyPatches.cs`) fires the extra shots of a tick, the i-th of n with `pendingSubTickOffset = (n - 1 - i) x 60 x speed / RPM`, and `Postfix_ProjectileCE_Launch_V2` moves the projectile by that distance along `(sin r, cos r)`, r = `shotRotation`. Both Combat Extended (`BaseTrajectoryWorker.ShotRotation`: `-90 + atan2(dz, dx)`) and the kernel (`ProjectileCE.HeadingOf`) measure `shotRotation` counter-clockwise from north, where the heading is `(-sin r, cos r)`: the push is mirrored in x (backwards for a shot due east or west). Latent: only `Turret_30mmGAU8Avenger_Base` goes above 3600 RPM (3900), where a tick holds at most n = 2 shots and the extra shot (i = 1) gets `(2 - 1 - 1) x d = 0`; with CE the GAU-8's two shots of a tick leave from the same muzzle point (4 pairs per 50-round burst, gap 0.000), and the kernel now does the same (it calls the same postfix after its launch).
- **Re-measured with the kernel's own flight (2026-12-07, phase 5 Task 9 (`feat: the kernel flies its own projectiles; line of fire judged from the muzzle`)):** the kernel's shot now flies along its own heading (`ProjectileCE.headingDeg`, clockwise from north, the turret top's rotation), and `shotRotation` is that heading in Combat Extended's convention (counter-clockwise: `-headingDeg`), which the shared push still reads as `(sin r, cos r)`: so the push is mirrored across the line of flight, and the pushed shot then flies parallel to its line, off it by the mirrored part. Without CE, `high-rpm-spacing`'s forced three-shot ticks (line of fire 1.975 degrees off north): the middle shot pushed by the rule's 2.785 cells, 2.778 along the line and 0.192 across it, the other two at the muzzle (gap 0); the GAU-8's same-tick pairs at 3900 RPM still leave 0 apart. Still latent at the def's RPM; not decided here.
- **Idea:** decide what the spacing should be (the extra shots of a tick spread over the tick's flight, so i = 1 of 2 should be about half a tick ahead), use the heading the projectile flies, and change both modes together (a CE-mode change). `high-rpm-spacing` asserts today's rule (gap 0 at the def's 3900 RPM; and, with three shots forced into a tick, the middle one pushed 2.785 cells along `(sin r, cos r)`, measured with CE as 2.778 cells backwards on a westward line of fire); update it with the fix.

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

### 62. Spray discipline's ignore list and health window are not saved (both modes)

- **Seen:** 2026-12-05, phase 4 Task 11, `targeting_scenario.mjs --case=spray-save-load` in both modes, and `Shared/CompTurretSprayDiscipline.PostExposeData` (it saves the toggle, the shot count, the last target and its init flag; `ineffectiveTargets` and the window fields are not saved).
- **Effect:** after a load the turret has forgotten which targets it found ineffective and starts the window again: on a target it had already given up on it spends the window once more before ignoring it again (measured in `spray-ineffective`: 90 ticks and 46 rounds of the Vulcan).
- **Idea:** save the list (thing ids, expiry ticks, fail counts, ammo def) and the window; it is a `Shared/` change, so it changes the CE payload. When it is done, `spray-save-load`'s `ignoreListRebuilt` check (the list is empty after the load) must become "the list is as saved".

### 63. Before a shot, does CE mode's preserve-ammo prefix still run after spray discipline refused the shot? (unverified)

- **Seen:** 2026-12-05, phase 4 Task 11 review.
- **The kernel:** `Standalone/Verbs/ShotHooks.BeforeShot` is `SprayDisciplineGlue.BeforeShot(verb) && PreserveAmmoGlue.BeforeShot(verb)`: once spray discipline refuses the shot, preserve ammo's step does not run.
- **CE mode, from how Harmony works (not run):** a prefix that returns false skips the original method, but not, by itself, the prefixes after it, so CE mode's preserve-ammo prefix (`BackendCE/HarmonyPatches_PreserveAmmo.cs`, lower priority than spray's) may still run after spray's prefix refused the shot, and may then call CE's retarget and write the turret's remembered target. Either way the shot is refused and the burst ends the same way in both modes; what may differ is the turret's target afterwards.
- **Idea:** check it in CE mode (a run where spray releases on a downed pawn with a standing hostile near the line, reading the turret's target right after), and align the kernel's order if CE does run both.

### 66. How a gun that has fired shortens its aim: CE's rule and the kernel's (recorded differences) (recoil term done; save/load open)

- **Closed:** 2026-12-07 by `4d68b31` (phase 5 Task 11, `feat: inertial traverse and mid-burst tracking without CE`): difference (c), the recoil term, is modelled. The kernel's verb sums the up/down recoil (jolt and vibration, as magnitudes) the gun took since the last burst start in its burst recoil state (`ShotAccuracy.BurstRecoil.verticalSinceAim`, the state `MountedRecoil`'s offsets already go through; AMC's CE-side recoil adds the same quantity to CE's `lastRecoilDeg`), and `AimDelay.Repeated(ticks, turn, shotsTried, recoil)` takes (|turn| + |recoil|) / 45. Every burst start reads and clears it, aimed or not (`TryBeginAiming`, fix round 1 of Task 11; CE reckons at every `TryStartCastOn` of a repeating verb), and so does a reset; `combat_scenario.mjs aim-after-snapshot` (30 Snapshot bursts, then Aimed at a 1.9-degree turn) gives 46 ticks with CE and without. The sum is not saved, so the first aimed burst after a load has no recoil term. With CE it differs, by reading: CE saves `lastRecoilDeg` (`Verb_LaunchProjectileCE.ExposeData`, decompiled), so its term survives a load (AMC's CE-side per-shot recoil state is what CE mode keeps in memory only). A recorded difference of at most one burst's recoil (about 1.4 degrees on the Flak 38: 2 to 3 ticks of aim), not measured. `modes_scenario.mjs aim-after-turn` without CE: Flak 38 92 / 64 / 46 (was 92 / 61 / 46; CE 92 / 64 / 46), Msta 92 / 61 / 23 (CE the same); `first-shot-timing` equal to CE's medians on all three turrets. Unit test `aim_delay_repeated_recoil`. Differences (a), (b), (d) and (e) stay as recorded (no measured effect); the owner's earlier decision stands: an interrupted aim aims again from scratch (entry 65). Recorded in `docs/KNOWN_ISSUES.md` (O13, 2026-12-08).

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

### 75. The scattered-sparks comp pushes the random state without a `finally`

- **Seen:** 2026-12-05, phase 4 Task 7 review.
- **Evidence (code):** `Shared/CompScatteredSparks.cs` calls `Rand.PushState()` and later `Rand.PopState()` without a `try`/`finally`. Since Task 7 the patches that call it catch and log any exception (so a visual effect can never cancel an impact), which means a throw between the push and the pop now leaves the game's random-state stack one level deeper instead of propagating. Pre-existing; no throw has been seen.
- **Idea:** wrap the body in `try`/`finally` with the pop in `finally`. It changes the CE payload, so it waits for a phase that may change `Shared/`.

### 77. Without CE the fire-mode command's description promises a burst-size change that most guns do not make (TODO 64)

- **Seen:** 2026-12-05, phase 4 Task 12 review.
- **Evidence:** `AMC_Standalone_FireMode_Desc` (`Common/Languages/English/Keyed/AMC_Keys.xml`) says the mode sets how many rounds the gun fires each time it shoots (full burst, short burst, one round). On 15 of the 16 guns with a fire-mode command the barrel's "Burst: n" count replaces the burst size in every fire mode (TODO 64), so the command changes nothing the player sees in the burst there. (With CE the command and its text are CE's own; the same override applies there, TODO 64.)
- **Idea:** settle TODO 64 first (the owner's choice), then word the description to match.
- **Decided 2026-12-06 (owner):** TODO 64 stays as it is (the barrel's count decides), so the fire mode does not change the burst size on those guns. The description's promise is still wider than what most guns do; rewording it to match stays open here.

### 83. Mode swap resets the fire mode, the aim mode and the continuous-firing toggle (both modes)

- **Seen:** 2026-12-06, phase 4 final review ("declined to judge", recorded here).
- **Evidence (code, not run):** `Shared/CompTurretModeSwap.cs` carries prioritize closest (`prioritizeClosestEnabled`) and preserve ammo (`preserveAmmo`) onto the replacement turret (lines 176-177, 256-269), and nothing else of the turret's toggles: the replacement starts with its def's fire mode and aim mode and its def's continuous-firing default. This is shared code from before phase 4, so CE mode does the same.
- **Idea:** carry the three over as the two are; it changes the shared code, so the CE payload (needs the CE-invariance evidence of R-TEST section 5, or the owner's decision to change CE mode).

### 84. The FCS aim-time bonus does not shorten Aimed Shot's aiming time (both modes)

- **Seen:** 2026-12-06, phase 4 final review ("declined to judge", recorded here).
- **Evidence (code, not run):** the shared postfix `HarmonyPatches_AccuracyControl.Postfix_TurretWarmupScale` scales the turret's `burstWarmupTicksLeft` only on the tick it is newly set from 0 or less to more than 3 (the warm-up's start). With CE, Aimed Shot's extra aiming time is CE's own and comes after that warm-up; without CE the kernel's aim (`Standalone/Modes/AimDelay.cs`, Task 13) likewise runs after it. So the FCS item's `aimTimeMultiplier` shortens the warm-up only, not the aim, in either mode; the modes match (the kernel follows CE mode's existing behaviour).
- **Idea:** decide whether the FCS should shorten the aim too; doing it with CE changes the CE payload.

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

### 100. The CE turret smoke once failed `Turret_406mm2A3_indirect_Base` on a probe note that was not the fleck cap

- **Seen:** 2026-12-06, phase 5 Task 5, the "before" run of `turret_smoke.mjs` in CE mode on the unchanged scripts of `c092e69` (fresh quicktest game per turret): 55/56, `Turret_406mm2A3_indirect_Base` `fail: noProbeNotes` on its only attempt, with 1 launch, 1 impact ("ground"), no new error and `fleckCapReached: true`. So the telemetry run held at least one `note` event besides the harness's "fleck cap reached" note (entry 55), and that note's text was not in the smoke's output.
- **Not reproduced:** 5 later CE runs of the same turret (the task's dev run and its three after-runs of the smoke on the `flat` range, and the 2 attempts of the TODO 99 experiment) passed, each with the fleck cap note only.
- **Since then:** the smoke's line for a turret that fails `noProbeNotes` carries the notes' text (`probeNotes`, and the first one in `reason`), so a repeat says which probe hook wrote it.
- **Idea:** read the note (a telemetry probe hook that threw) and fix the hook in the harness, or record it as a known CE-mode note if it comes from CE's own projectile path.

### 101. A parked range colonist is undrafted by the game 10000 ticks after it was parked (cases on ranges)

- **Seen:** 2026-12-06, phase 5 Task 5 fix round 1 (review finding): the range colonists are kept out of the way by drafting them (`standalone_fire.mjs parkColonists`), and the game undrafts an idle drafted pawn by itself.
- **Evidence:** the game's `RimWorld.AutoUndrafter` (decompiled): every 100 ticks a drafted pawn whose job is the drafted wait and with no active hostile threat on its map is undrafted once 10000 ticks have passed since it was drafted or last did something; drafting an already drafted pawn does not restart the count, and the count is saved. The ranges are saved with their colonists drafted (count from the build: tick 600 or 900, loaded at 900-1200), so without a restart they undrafted 9500 ticks after a colony load (probe in the task's scratch); `parkColonists` now undrafts and drafts them again, so they stay drafted for 10000 ticks from the park (probe: drafted at +9800, undrafted by +10100).
- **Where it matters:** the phase 3 cases whose colonists work destroy every other range colonist (`dropColonists`), so they do not depend on it. The phase 4 scripts (feature, targeting, modes) and the phase 3 cases without colonists of their own keep the others parked; none of their tick budgets reaches 10000 ticks after the park (largest per-case loops 1500-6000), so nothing asserts it there. A future case on a range that runs longer than 10000 ticks after `rangeGame` must destroy the colonists it does not use, or park them again.

### 107. With CE, the 155 mm GCT once fired at about half its rate over a long run

- **Seen:** 2026-12-06, phase 5 Task 7 fix round 1, `combat_scenario.mjs ref-spread-reduction` in CE mode: the second GCT run reached 174 of 200 shots in 200040 ticks, where 200 shots normally take about 92000 ticks. Seen once before the gunner's needs were kept full (Task 7, 72 to 159 of 200 shots), and once after.
- **Not reproduced:** 10 more GCT runs (alone, after `ref-dark-rain`, and in the gate's case order) gave 200 shots in about 92000 ticks each; the gunner's food, rest, joy and mood were confirmed set.
- **Not established:** the cause. Possibly related to entry 106 (the GCT turning back and waiting before it fires) or entry 102 (a turret that stops between bursts).
- **Changed:** `fireAndCollect`'s limit is 400000 ticks (costs time only when it happens); a run that still falls short fails as a counted shortfall, and its facts hold the turret's state, the gunner's state and the last shot's tick. The entry stays open until a repeat has been read.

### 108. Without CE, a kernel shot does not notify things near its impact (`Notify_BulletImpactNearby`), and its stagger has no effecter

- **Seen:** 2026-12-07, phase 5 Task 9 (the kernel's impact built as vanilla's `Bullet.Impact`).
- **Evidence (code):** vanilla's `Bullet.NotifyImpact` passes a `BulletImpactData` whose `bullet` field is typed `RimWorld.Bullet`; the kernel's projectile is not a `Bullet`, and two readers in the decompiled game dereference it without a null check (`SmokepopBelt`, `BroadshieldPack`: `impactData.bullet.DamageDef`, `.Launcher`), so the notice cannot be sent with the kernel's projectile or with none. So a raider's smokepop belt or broadshield does not react to a kernel turret's shots landing near him (vanilla turrets' shots make it). `StaggerHandler.Notify_BulletImpact(Bullet)` has the same type; the kernel applies its rule through the public `StaggerFor` (body size against stopping power, the race's stagger ticks and speed factor), without the race's stagger effecter (a private field).
- **Idea:** decide whether the belts should react (e.g. the kernel calls the belts' own trigger, or spawns no notice at all as now); with CE they react to CE's projectiles only if CE does so.
- **Status (2026-12-08, `vanilla-wip`):** Deferred (O13) and documented in `docs/KNOWN_ISSUES.md`.

### 109. Without CE, off screen a kernel shot that hits something on the way lands on the tick the game moves it

- **Seen:** 2026-12-07, phase 5 Task 9, `combat_scenario.mjs flight-step-parity`.
- **Evidence:** the game moves a projectile every tick on screen and every 15 ticks off screen (always 15 in the harness's headless game). The kernel asks to be moved on the tick its flight ends and on the tick it reaches its intended target (`ProjectileCE.KernelUpdateRateTicks`), so those land on time; a wall, cover or pawn met on the way is found in the step that crosses it and lands on that step's tick, up to 14 ticks late. The same 50 seeded rounds over 35 sandbags, run twice: the same things hit at the same places, the rounds that ended on the ground on the same tick, and a hit on a sandbag up to 3 ticks apart between the runs (the steps are aligned to the game's tick count, not the launch). A thing that appears on the line after a shot left but before the game first moved it is met too: in `flight-wall-at-tip`'s first form, a wall put up 3 ticks after a launch (the shot then 8 cells past its cell if moved every tick) was hit by that shot without CE, and not with CE. Vanilla's own flight does the same; Combat Extended moves its projectiles every tick.
- **Idea:** if a time matters (a shield's or a later task's measurement), also ask to be moved on the tick of the next cell holding a candidate (a walk ahead once per step).

### 110. With CE, a 155 mm HE shell saved in mid-flight is destroyed on its first tick after the load

- **Seen:** 2026-12-07, phase 5 Task 9, `combat_scenario.mjs flight-save-load` in CE mode (not a case of CE mode since).
- **Evidence:** `Bullet_155mmGCT_HE` launched by `launch_projectile` (CE's own `ProjectileCE.Launch` with its trajectory worker's angle, from height 1 to a ground cell 100 cells north) and `Bullet_20x138mm_AP` at a held hostile 60 cells north, the game saved 8 ticks in: unsaved, the shell flew on and ended 19 ticks later (on the hostile, which stood on its line); loaded, the shell's first event was a `destroy` at tick 909 (one tick after the load), where it stood when saved, without an impact. The 20x138 mm round went on exactly as its unsaved twin (impact on the hostile at the same tick and place). Without CE both rounds go on exactly as their twins.
- **Not established:** why (CE's saved trajectory state for an arcing shell, or how the harness's launch set it up). Phase 4's save-load cases cover turrets, not shells in flight.
- **Status (2026-12-08, `vanilla-wip`):** O4 deferred at low priority; documented as a CE-mode known issue in `docs/KNOWN_ISSUES.md`.

### 113. Without CE, a pawn target is twice as wide for the kernel's flight as for Combat Extended's

- **Seen:** 2026-12-07, phase 5 Task 10 (reading R-CE section 2 beside `FlightRules.TargetHalfWidth`).
- **Evidence:** with CE a standing human's collision box is 0.5 cells wide (`GetCollisionBodyFactors` reads (0.5, 1) for a Drifter, measured in Task 10). The kernel's flight meets an intended pawn when its centre is within 0.5 × body size (at least 0.5) of the line: a band 1.0 wide for a human. Task 10 brought the pawn's height to CE's 1.0 (it was 1.5), which `ref-burst-pattern`'s shot 2 needs; the width was left: no accuracy case is at its edge (an aimed Flak 38's sideways error stays within 0.35 cells at 40), but a Snapshot burst or a Shooting-0 gunner hits a pawn more often without CE than with it.
- **Idea:** halve the half width (0.25 × body size, as CE's box) when a case measures hit shares of a wider sideways spread, and say which cases move.
- **Gate restructure (2026-12-07):** hit shares are parity now (`ref-burst-pattern`, `ref-guided`: `docs/parity/phase5-combat.md`); no gate case depends on the width. The idea above stays.
- **Status (2026-12-08, `vanilla-wip`):** O13 left as-is unless play shows it; documented in `docs/KNOWN_ISSUES.md`.

### 115. Without CE, a hit on an unarmoured man deals and kills less than with CE, and fragments get through power armour by half

- **Seen:** 2026-12-07, phase 5 Task 12, `combat_scenario.mjs --mode=standalone --case=ref-armour` after the kernel's penetration and damage went through the tuning constants (sharp mm x 0.05, blunt MPa x 0.01, damage x 1).
- **Evidence:** the brief's damage-armour checks `damageArmourDefeating70` (every AP round deals the marine at least 70% of its unarmoured damage) and `damageArmourStopped50` (the three fragments CE stops are deflected or halved in at least half their hits) hold; `damageArmourUnarmoured20` and ref-armour's band do not. Unarmoured mean damage per hit, CE / without CE: Fragment_Small 22.4 / 13.7, Fragment_Large 61.5 / 47.9, Airburst_Fragment_Large 119.8 / 95.8, 20x102 Vulcan AP 56.1 / 44.6, 30x165 APDS 59.9 / 43.7, 40x365 AP 57.4 / 41.0, 57 mm APDS 60.1 / 40.7, 88 mm APHE 91.2 / 40.5, 105 mm APFSDS 58.2 / 41.5 (within 20%: Airburst_Fragment and 20x139 APDS). With CE the damage dealt by one hit (the harness's `totalDamageDealt`) exceeds the hit's own damage (Fragment_Small: 12 in, 16-24 dealt in one event) and the big rounds kill 15-19 of 20 men; vanilla's injury code caps a hit at the part's health (dealt at most the amount in) and the same rounds kill 7-10 of 20. The 88 mm APHE's CE number also carries its explosive filler's blast (`Bomb`), which the kernel does not have yet (Task 13). Against marine armour vanilla's armour rule has three outcomes (deflected, halved, full) where CE's loses damage in proportion: Fragment_Large deals 19.3 (CE 6.8), Airburst_Fragment 41.4 (CE 4.3), Fragment_Small 4.2 (CE 0), Airburst_Fragment_Large 89.0 (CE 51.1: at 20.5 mm x 0.05 = 1.025 against the armour's 1.06 vanilla nearly always lets it through whole). No setting of the three constants brings both ends in (a larger damage scale raises the fragments and leaves the big rounds capped by part health).
- **Idea:** the owner decides whether these differences are acceptable for the no-CE mode (then ref-armour's band is widened or its unarmoured numbers dropped, by the owner), or the kernel gets a damage rule of its own for its rounds (proportional loss through armour, overflow to the parent part). Until then ref-armour stays pending without CE (`PENDING` in `combat_scenario.mjs`).
- **The 88 mm APHE after Task 13 (2026-12-07):** the kernel now explodes the round's filler (its `CompExplosiveCE`: Bomb 855, radius 1) after the hit, as CE does. One `ref-armour` run without CE: 88 mm APHE mean damage per hit unarmoured 97.0 (CE 91.2; before Task 13 40.5), marine 81.2 (CE 88.9), deflected 0 / 0 (CE 0 / 0): all four numbers inside ref-armour's band now. The case stays pending (the other rounds' unarmoured numbers, above).
- **What the two checks that hold do not show (Task 12 review, 2026-12-07):** they do not test Task 12's conversion. `damageArmourStopped50` passed on the payload before Task 12 too (the fragments' vanilla penetration from their damage, 0.18-0.6, is under power armour's 1.06 either way), and every round left in `damageArmourDefeating70`'s set had marine / unarmoured at 0.98 or more before Task 12: a body part's health caps what a big round deals, which hides armour losses. And since ref-armour is pending, neither runs in the Standalone gate. The armour side of the conversion is watched instead by `damage-armour-rule` (Standalone gate, area damage): from vanilla's own outcome flags on a marine pawn, Fragment_Small (0.10) is deflected or halved in at least 70% of hits (20 of 20 seen) and the 20x139 APDS (57 mm: 2.85) in none; with the conversion taken out (vanilla's 0.63 for the APDS) 8 of 20 APDS hits were deflected or halved and the case failed. `damageArmourStopped50`'s "dealt at most half the unarmoured mean" reading is now used with CE only (without CE a full hit on a small part could count).
- **Gate restructure (2026-12-07): moved to the parity report, no longer a gate matter.** `ref-armour` is no longer pending without CE: it runs in both modes (20 hits a round and pawn, as before) with its functional checks (`everyRoundDamages`, `damageArmourDefeating`: each defeating round deals the marine at least 0.55 of its unarmoured damage, `damageArmourStopped50`); its numbers against CE's, `damageArmourUnarmoured20` and the brief's `damageArmourDefeating70` (CE itself read 0.76 at 10 hits) are parity (`docs/parity/phase5-combat.md`). The owner's question above (accept the difference, or a damage rule of the kernel's own) stays open as a design question, not a failing case.
- **Status (2026-12-08, `vanilla-wip`):** O6 accepted for now (subject to playtest); documented in `docs/KNOWN_ISSUES.md`.

### 116. Without CE, AMC's bullets hit buildings four times as hard as with CE (building half closed; plant factor open)

- **Seen:** 2026-12-07, phase 5 Task 12, `combat_scenario.mjs --case=damage-buildings` (five rounds, 10 hits each on a granite wall).
- **Evidence:** wall damage per hit, CE / without CE: Fragment_Large 4.2 / 4.4, 20x102 Vulcan AP 11 / 44, 20x139 APDS 10.5 / 42, 40x365 AP 30.7 / 123, 105 mm APFSDS 45.7 / 182. Combat Extended gives vanilla's `Bullet` damage def a `buildingDamageFactor` of 0.25 (R-CE 3); without it vanilla's is 1. The `Fragment` stand-in carries CE's 0.125 (`Standalone/Defs/StandIns/Damages.xml`), so fragments agree. The tuning's `damageScale` acts on every target and cannot fix one kind; patching vanilla's `Bullet` would change every vanilla gun.
- **Idea:** the owner decides: leave it, or let the kernel's projectiles scale their damage to buildings by CE's factor for their damage def (Bullet 0.25) when the hit thing is a building. Until then damage-buildings stays pending without CE.
- **Closed 2026-12-07 by `c490869` (Task 12 concerns round, the controller's ruling: same stats in both modes):** the tuning gained `bulletBuildingDamageFactor` 0.25 (`CombatTuning`, `CombatTuningDef`, `Standalone/Defs/AMC_CombatTuning.xml`; 1 undoes it), applied by the kernel to its own projectiles' Bullet hits on buildings (`Penetration.BuildingFactor`, `ProjectileCE.DamageHitThing`); vanilla's `Bullet` def is untouched. CE changes the building factor of three vanilla damage types (`Patches/Core/DamageDefs/Damages_BuildingModifiers.xml`): Bullet 0.25, Arrow and RangedStab 0.05; AMC's rounds use only Bullet of these (31 projectile defs, plus the stand-in ammo); AMC's own Bullet-children (`Airburst_Fragment_DamageDef`, the stand-in `Fragment`) set 0.125 themselves. CE's same patch also sets Bullet's `plantDamageFactor` 0.25; not carried over (plants are not buildings; parked here if wanted). damage-buildings is in its band (Vulcan AP 11, 20x139 APDS 10.5, 40x365 AP 30.9, 105 APFSDS 45.3, Fragment_Large 4.2 per hit; CE 11, 10.5, 30.7, 45.7, 4.2) and in the Standalone gate.
- **Gate restructure (2026-12-07):** damage-buildings' numbers are deterministic (the same per hit every run, within 3 %), so they stay pass/fail in the gate (`nearCe`, band +-20 %); nothing here moves to the parity report. The note on Bullet's `plantDamageFactor` above stays as it is (O13, documented in `docs/KNOWN_ISSUES.md`, 2026-12-08).

### 118. Without CE, secondary damage does not reach an interceptor shield

- **Seen:** 2026-12-07, phase 5 Task 12 (review).
- **Evidence:** R-CE 5: with CE, interceptor shields (`CompProjectileInterceptor`) also take a round's secondary damage (`CheckIntercept`). The kernel applies secondary damage only after a hit on a thing (`ProjectileCE.ApplySecondaryDamage` from `BulletCE.Impact`); a round stopped by an interceptor carries none to it. Not built or tested.
- **Idea:** when the interceptor stops a kernel round, add the secondary entries' damage to the interceptor as CE does (its shield damage multiplier), with a case beside damage-secondary.
- **Status (2026-12-08, `vanilla-wip`):** O13 left as-is; documented in `docs/KNOWN_ISSUES.md`.

### 119. Without CE, the gun's armour-penetration multiplier does not scale a round's millimetres

- **Seen:** 2026-12-07, phase 5 Task 12 (review).
- **Evidence:** R-CE 3 step 1: with CE a hit's penetration is scaled by the gun's `RangedWeapon_ArmorPenetrationMultiplier`. The kernel's `PenetrationAmount` converts the round's own `armorPenetrationSharp` / `Blunt` (`Penetration.HitToVanilla`) and does not apply the gun's multiplier; only the vanilla fallback (`ArmorPenetration`) carries vanilla's weapon factor. AMC's turret guns were not checked for a multiplier other than 1.
- **Idea:** read the equipment's stat on launch and multiply before the conversion; check first whether any AMC gun sets it.
- **Status (2026-12-08, `vanilla-wip`):** O13 left as-is; documented in `docs/KNOWN_ISSUES.md`.

### 120. Without CE, a small shell's blast deals walls a cell or two away less than with CE (vanilla's falloff, the owner's choice)

- **Seen:** 2026-12-07, phase 5 Task 13, `combat_scenario.mjs ref-explosion` without CE (10 shells per number), once the one named cause of a size difference was closed (Combat Extended removes vanilla's Wall `damageMultipliers`, Bomb x2: the tuning's `explosionWallMultiplier`, 1).
- **Evidence:** Bomb damage per shell on a granite wall 1 / 2 / 3 / 5 cells from the burst, CE / without CE: 155 mm HE (radius 5.5, 549) 2196 / 1647 / 988 / 549 against 1878 / 1558 / 1238 / 599 (x0.85, 0.95, 1.25, 1.09: within +-30%); 76 mm HE (radius 2.5, 132) 528 / 396 / 238 / 0 against 358 / 190 / 105 / 0 (x0.68, 0.48, 0.44). The 76 mm's numbers are vanilla's falloff alone (question 6, the owner's choice: a straight line from the centre to 20% at the radius): 132 x (1 - 0.8 x d / 2.5) x 4 is 359 at 1 cell, 190 at 2, and 106 at 3 (the wall at 3 is one of the neighbouring cells both modes add, at the edge's 20%), where CE's curve keeps 100% to 1.5 cells and 50% at 2.5. The damage (132) and the building factor (Bomb x4) are the same in both modes; penetration does not act on walls. A shell of a larger radius stays close to CE's within it because a straight line over 5.5 cells and CE's curve meet near 2-5 cells.
- **The same falloff, a radius-1 blast's neighbours:** `explosion-overhead-ap` (the overhead 127 mm APHE's comp blast, Bomb 1082, radius 1, bursting in a wall of a 3x3 block): its middle wall takes 4328 a shell in both modes, its four neighbours (1 cell away, the blast's edge) 3461 a shell together without CE against 17312 with CE (x0.2: vanilla's edge is 20%, CE's curve is 100% to 1.5 cells). Not compared (a fact of the case).
- **Left:** the three 76 mm walls are pending without CE in `ref-explosion` (`FALLOFF_PENDING`: six band values, `bomb` and `all` at 1, 2 and 3 cells, left out of its band, and the three `bomb` values out of `explosionWalls30`; the reason in `facts.compare`). The owner may choose CE's curve later (the plan's question 6); then the entry and `FALLOFF_PENDING` go.
- **Gate restructure (2026-12-07): the three 76 mm numbers moved to the parity report, no longer a gate matter.** `FALLOFF_PENDING`'s numbers are parity without CE (with their reason), with each `all` number (stray fragments); the other `bomb` numbers are deterministic and stay pass/fail (`nearCe`, and `explosionWalls30` without the three). The owner's choice of falloff (question 6) is unchanged.
- **Status (2026-12-08, `vanilla-wip`):** O7 kept on vanilla falloff unless playtest feels wrong; documented in `docs/KNOWN_ISSUES.md`.

### 126. Without CE an altitude-fuse shell over a thick roof bursts and throws its fragments from under the roof

- **Seen:** 2026-12-07, phase 5 Task 15 review (by reading; no case covers it).
- **Evidence:** `ProjectileCE.LandOverhead` lets an armed altitude fuse burst (`BurstsAtDestination`, `AirburstHere`) before vanilla's roof rule, so a shell coming down on a cell under a thick roof bursts `burstAltitude` cells up and its fragments fly from there, through the roof. Whether Combat Extended stops such a shell or its fragments at the roof is not checked.
- **Idea:** a case with the indirect 76 mm airburst at the walls range's thick-roof room (as `indirect-roofs` does with the GCT) in both modes; then decide whether the roof rule comes first.
- **Status (2026-12-08, `vanilla-wip`):** O13 left as-is; documented in `docs/KNOWN_ISSUES.md`.

### 129. Without CE, the guided round differs from CE's in small ways (phase 5 Task 16)

- **Seen:** 2026-12-07, phase 5 Task 16, by reading `BackendCE/TrajectoryWorkers.cs` (`VLSTrajectoryWorker`, `TrajectoryWorkerUtility`) against the kernel's `Standalone/Things/GuidedFlight.cs`; no case shows a difference (`combat_scenario.mjs` ref-guided, guided-first-tick, guided-retarget, guided-indirect, guided-ground-cell pass in both modes).
- **Evidence:** (1) CE turns the whole velocity by at most `homingAcceleration` a tick; the flat ("2.5D") kernel turns the heading and the height error each by that limit (`Steering.Vertical`), so a round with both a sideways and a height error corrects a little faster. (2) Steering reads a walking pawn's drawn position (`Pawn.DrawPos`, the tweened one), which depends on the frame rate by a fraction of a cell at game speeds below 5x; AMC's CE side reads the same, and the kernel's arrival rule (Task 9) does too. Kept as it is, a known small dependence on drawing.
- **No longer (fix round 1, 2026-12-07):** a guided round ordered onto a ground cell now steers at the cell (`guided-ground-cell`); an overhead guided round is moved every tick from launch, so the place a lost target is searched around does not depend on the camera (`guided-overhead-retarget`).
- **Idea:** none needed unless play shows it.
- **Status (2026-12-08, `vanilla-wip`):** O13 left as-is; documented in `docs/KNOWN_ISSUES.md`.

### 133. With CE a pawn's aimed shot at a seated open-top gunner is aimed above his gun shield (a sniper at 12 cells: every time)

- **Seen:** 2026-12-08, phase 5 Task 17 fix round 2, `combat_scenario.mjs shield-pawn-fire --mode=ce`: a drafted Mercenary_Sniper (Gun_SniperRifle, magazine refilled) at 12 cells north of the Flak 38's seated gunner (inside its 100 degree arc): 30 of 30 shots struck the gunner, none was stopped by the shield (no "[AMC OpenTop] shield stop" line), none struck the turret; the same from the west. Impact heights 0.87-0.90 on a box from 0.1 to 1.1, the shield's top 0.85.
- **Evidence:** Combat Extended aims a pawn's shot at the part of the target that shows above his cover: when the highest partial cover on the target's half of the line is taller than the bottom of his box, CE raises the lower bound of its aim to that cover's top (AMC's reading of CE's behaviour, Task 17 review), so at a gunner seated behind his turret and shield it aims above the Flak 38's 0.85 shield, from any side; with a sniper's small spread at 12 cells every shot lands just above it. (Corrected 2026-12-08, phase 5 Task 20: this entry first said CE aims "at a fixed height of the target's box".) The harness-launched rounds of `ref-shield`, aimed at a height drawn in his 45-85 % band, are stopped from the front (0.267 reach him). Without CE the shield rolls the height uniformly over his box (Task 17's design: "a shot is as likely at any height of him"), so the same fire is stopped 3 times in 4: in play the gunner is far better protected from the front without CE than with it.
- **Not known:** how CE picks the aim height for this target (not investigated: CE's code is not ours to copy), whether a less accurate weapon spreads below the shield, and whether AMC meant the Flak 38's shield to be this low. (2026-12-08: the first two are answered by the corrected evidence above and the rifle measurement below; the third is the owner's.)
- **Idea:** the owner decides which is right: the shield's height on the Flak 38 (and similar) raised in the defs (both modes), or the no-CE roll aimed like CE's.
- **An ordinary rifle at a longer range (2026-12-08, phase 5 Task 20):** `shield-pawn-fire` now also fires the same seeded pawn with the vanilla assault rifle (`Gun_AssaultRifle`, taken up by the game's Equip job) from 28 cells north (inside the arc), 60 shots, parity only (`rifleNorth28.gunnerShare`, the share of the shots striking the gunner or his turret that struck him). With CE (recording run): 7 on the gunner, 14 on the turret, 39 missed both, 4 stopped by the shield: 0.333; CE again in the parity run: 8, 8, 44 missed, 2 stopped: 0.5; the gunner's hits at heights 0.86-1.05 (none below the shield's 0.85). Without CE (parity run): 6 on the gunner, 37 on the turret (19 of them shield stops), 17 elsewhere: 0.14. In the same parity run the sniper at 12 cells: with CE 60 of 60 on the gunner (heights 0.87-0.90), without CE 0.152 (18 shield stops). So against a rifle at that range CE's shield does stop a few rounds and most miss altogether; the gunner is still better protected from the front without CE, by less than against a sniper. Numbers in `docs/parity/phase5-combat.md`.
- **Owner:** question O8 of the phase 5 plan's "Outcome".
- **Status (2026-12-08, `vanilla-wip`):** O8 kept as-is for now in both modes; documented as a mode difference / known caveat in `docs/KNOWN_ISSUES.md`.

### 136. Without CE a burning ammo stack cooks off about a third as fast as with CE

- **Seen:** 2026-12-08, phase 5 Task 19 fix round 1, the parity run (`docs/parity/phase5-combat.md`, `ammo-cookoff`): 12
  stacks of 150 `Ammo_30x173mmNATO_HE` set on fire, ShotFlash flecks a stack over 1500 ticks: CE 48.25 (reference) and
  49.25 (this run), without CE 18.5. After a 90-point blast the modes are close (CE 68.67 / 65.92, without CE 86.25).
- **Evidence:** both modes queue rounds by the same rule from each damaging hit (R-CE 12), so the difference lies in the
  hits a burning item takes (how often and how hard the fire damages it). Not investigated (a statistic: parity, not a
  failure; the owner's test standard).
- **Idea:** compare the Flame hits on a burning item in both modes (`damage` events on the stack) before deciding
  whether to match them.
- **Final parity run (2026-12-08, phase 5 Task 20):** on fire CE 48.25 (reference) and 47.92 (this run), without CE 19.92; after the blast CE 68.67 / 62.33, without CE 84.17. Question O10 of the phase 5 plan's "Outcome".
- **Root cause checked (2026-12-08, `vanilla-wip`):** `CombatExtended.dll` globally patches `RimWorld.Fire.DoFireDamage` (`Harmony_Fire_DoFireDamage`) and fire growth/ticking, so CE fires deal more damage per hit to burning items than vanilla `Fire`; because `AmmoThing` queues rounds in proportion to `damage / hitPoints`, burning stacks cook off slower in Standalone mode while blast-damaged stacks match. Documented in `docs/KNOWN_ISSUES.md`.

### 138. Without CE, the kernel's flight ignores a launch's hit flags

- **Seen:** 2026-12-08, the phase 5 whole-branch review (a deferred minor of Task 9).
- **Evidence:** `ProjectileCE.LaunchKernel` takes vanilla's `ProjectileHitFlags` and passes them to vanilla's launch, but `FlightRules` judges every thing on the way whatever they say (no "intended target only", no "non-target pawns" switch). Every kernel caller passes `All` today, so nothing differs in play; another mod launching an AMC projectile with narrower flags, or the harness's `hitFlags`, gets `All`.
- **Idea:** carry the flags into the flight (`Flight`) and skip what they leave out, with a unit test per flag.

### 139. Without CE, an explosion saved in the middle of its spread loses AMC's mark: after the load a Wall takes vanilla's doubled blast

- **Seen:** 2026-12-08, the phase 5 whole-branch review (a deferred minor of Task 13).
- **Evidence:** `KernelExplosions` marks AMC's explosions in a `ConditionalWeakTable` in memory (not saved). An explosion lasts a few ticks while it spreads over its cells; one saved then and loaded is vanilla's for its remaining cells, so a Wall among them takes vanilla's Bomb × 2 instead of the tuning's `explosionWallMultiplier` (1), and a building hit by an AMC Bullet-type blast misses the 0.25 building factor.
- **Idea:** keep the mark on the explosion itself through a saved map component keyed by the explosion's id, or accept it (a save in the few ticks of a blast).

### 140. Rules and situations no case tests (phase 5)

- **Seen:** 2026-12-08, the phase 5 whole-branch review's triage of the deferred minors.
- **Evidence:** each works by reading, and none is covered by a unit test or a case:
  - a `damageScale` other than 1 (`Penetration.ScaleDamage`; the unit test covers the default only);
  - the secondary damage's chance-stop (the entries stop at the first one that fails its chance; every AMC entry has chance 1). Settled 2026-12-08 by decompiling: a pawn hit fully deflected by armour does name the pawn in its damage result, so its secondary damage follows (as with CE);
  - the FCS branch of mid-burst tracking (`CanTrackMidBurst`) for indirect fire: the indirect turrets that take an FCS fire bursts of 1;
  - a downed gunner lying on an open-top turret's seat cell, a pawn walking through that cell (the gun shield's code leaves both out), and another mod's `Bullet` subclass that acts on the hit thing before `base.Impact` (it sees the gunner, not the turret the shield sends the shot to).
- **Idea:** a unit test each for the first two; a case for the third and fourth if they ever matter in play.

### 141. `explosionRadius` in an airburst's fragment specs does nothing in either mode

- **Seen:** 2026-12-08, the phase 5 whole-branch review. Predates phase 5.
- **Evidence:** `CompProperties_AirburstFragments`' fragment entries take an `explosionRadius` (`Shared/CompAirburstFragments.cs`: "> 0 = explode on impact"), which only the fragment class `ProjectileCE_AMCFragment` reads; no AMC def uses that class, so a radius set there has no effect with CE or without it.
- **Idea:** the owner may want to know: either give the fragments that class where a radius is wanted, or remove the field from the specs that set it.

### 145. Without CE: a colonist on a cell ordered under direct fire is struck at full chance; a roof collapse sits outside the impact's safety net

- **Seen:** 2026-12-08, the re-review of the phase 5 fix wave.
- **Evidence:** (a) since the fix wave a direct shot at a ground cell meets what stands on that cell (`Standalone/Things/KernelFlightWorld.cs`, `StandingOn`): any living pawn, the player's own included. The friendly-fire factor and `preventFriendlyFire` act on pawns along the way only, so a colonist standing on the ordered cell is struck by about half the shots. This follows the rule an aimed target gets and is probably what CE does; not measured with CE. (b) In `Standalone/Things/ProjectileCE.cs` (`LandOverhead`) the thin-roof collapse of an indirect shell runs before the impact and outside the try/finally the fix wave added, so an exception there would still leave the shell landing again every tick. The collapse is the game's own code and unlikely to throw; no case.
- **Idea:** (a) the owner decides whether friendly-fire protection should also cover the pawn on the ordered cell (question O16 of the phase 5 plan's Outcome); measure CE first. (b) move the collapse inside the same try/finally.
- **Status (2026-12-08, `vanilla-wip`):** O16 kept as-is (a) and (b) deferred; documented in `docs/KNOWN_ISSUES.md`.

### 146. Without CE: a round with no launcher that hits a pawn logs "Grammar unresolvable. Root 'r_logentry'"

- **Seen:** 2026-12-08, the second final gate run of phase 5: `feature_scenario sparks` (without CE) failed `noErrors` on that line once; reproduced on purpose the same day (a live pawn put on the aimed cell: the error every time).
- **Evidence:** the case's control round is launched by the test harness with no launcher at a ground cell. Since the fix wave a direct round at a ground cell meets what stands on it, so when the last shell's target pawn was still standing there the round struck him, and the kernel wrote a battle-log entry with no initiator (`Standalone/Things/ProjectileCE.cs`, `DamageHitThing`), which the game's grammar cannot resolve. The case now removes that pawn first (its control is a ground impact). In play a round has no launcher only when its turret or gunner was destroyed while it flew and the game was saved and loaded before it landed (a reference to a destroyed thing loads as nothing); the game's own bullets write the same entry the same way. By reading; not seen in play.
- **Idea:** write no battle-log entry when the launcher is gone (one condition in `DamageHitThing`), with a case that destroys the launcher, saves, loads and lets the round hit a pawn.
- **Status (2026-12-08, `vanilla-wip`):** Deferred; documented in `docs/KNOWN_ISSUES.md`.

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
- **More (2026-12-08, the phase 5 whole-branch review):** destroying a wall with `clear_area` can leave a minified attachment in or beside the cleared rectangle; `launch_projectile` spawns its projectile before Combat Extended's reflection lookups, so a failed lookup leaves the projectile on the map; the `hitFlags` parser accepts a number when it is a defined value.
- **Idea:** one small harness tidy-up pass with a test per item.

### 103. The harness's `action_commands.mjs` test once found no cell with a clear line on its random map (CE mode)

- **Seen:** 2026-12-06, phase 5 Task 6, the first `run_phase5.sh --reuse-ce` run (step 9): `RimTestHarness/runner/tests/action_commands.mjs` passed in Standalone mode, then in CE mode threw "no cell 12 away from (130, 130) with a clear line" (its `cellInSight`, line 64, from line 188) before its checks ran. Not seen in the gate's other runs of the day (5 full or quick runs that ran it, each green) nor in phase 4's.
- **Evidence:** the test starts a fresh quicktest game (a random 250x250 map) and looks for its layout around the map's centre; a rock or wall on every candidate line is the same class of setup failure as the scenario scripts had on random maps before the prepared ranges (R-SPEED 1.6, TODO 96). The harness test has no setup-error retry, so it fails the gate.
- **Idea:** move the harness tests onto a cleared area (`clear_area` around the centre first, or a range save), or give them one printed retry on a setup error, as the scenario scripts have.
- **Changed:** 2026-12-06, phase 5 Task 6 concerns round: before its line search the test clears a 10x5 strip from 5 to 14 cells east of its 9x9 area (`clear_area`, Concrete, pawns kept), so the east line is clear on any map; `cellInSight` still checks the line it takes. 12 runs of the test alone after the change (6 per mode): all passed. The entry stays open until the failure has not been seen for a while.

### 121. The harness's telemetry loses a whole batch of events when one of them carries NaN

- **Seen:** 2026-12-07, phase 5 Task 13: `combat_scenario.mjs explosion-overhead-ap` without CE read the damage of 2 of its 3 shells (CE: 3 of 3); the wall's hit points showed all three had dealt it. The case had spawned an unlaunched kernel projectile (to reach its def and set its speed) and destroyed it while a run was open: the harness's `destroy` event for it carries NaN, `Microsoft.Data.Sqlite` refuses to bind NaN ("Cannot store 'NaN' values", `telemetry_stop`'s `error`), and `TelemetryStore.Drain` loses every row popped in that transaction, here the last shell's damage, explosion flecks included. Reproduced by hand (a run, `spawn_thing` of `Bullet_127mmMark16_indirect_APHE`, `destroy_thing`, two ticks: `error` set).
- **Changed (the case):** `withShellSpeed` stops the open run before it sets or puts back a speed; the cases read their events inside it.
- **Idea:** the harness writes NaN or infinity as NULL (or drops only the bad row), and counts such rows in `dropped_events`; the probe's destroy event for a projectile that never flew should not read its position as NaN.

## Other

### 26. `def_dump` shows no point of a `SimpleCurve`

- **Seen:** 2026-12-05, phase 3 Task 4, adding the `dumpStatReloadSpeed` parity probe.
- **Evidence:** `def_dump defName=ReloadSpeed type=StatDef` prints `postProcessCurve` as five `{"$class":"Verse.CurvePoint"}` entries in both modes: a `CurvePoint`'s coordinates are private fields. So `def_parity.mjs` checks the stand-in's skill factors and capacity weight against Combat Extended's, but not its post-process curve (copied by hand from CE's `Stats_Pawns_Combat.xml`).
- **Idea:** let `def_dump` print a `CurvePoint` as its `x`, `y` (public properties `X`, `Y`).

### 44. With Combat Extended, a manned AMC turret's target search does not use the gunner's sight while prioritize closest is on

- **Seen:** 2026-12-05, phase 4 Task 3, building the `view-transfer` scenario in CE mode.
- **Evidence:** with prioritize closest on (every turret's default), `BackendCE/HarmonyPatches_PrioritizeClosest.cs` replaces `Building_TurretGunCE.TryFindNewTarget` with the comp's own finder, and a manned `Turret_127mmSKC34_Base` whose gunner was walled in behind the turret's sight-blocking footprint acquired a hostile with `CompTurretViewTransfer`'s two switches off; with prioritize closest switched off it did not (CE's own finder asks the gunner, `TargSearcher`). So in CE mode view transfer's `TargSearcher` patch only matters when the player turns prioritize closest off. The scenario switches it off in both modes.
- **Idea:** when the kernel gets its own target choice (phase 4 Task 9), decide whether its prioritize-closest finder asks the gunner or the turret, and keep it the same as CE's; the `view-transfer` case keeps working either way since it turns prioritize closest off.

- **Task 9 (2026-12-05):** the kernel keeps CE's behaviour: while prioritize closest decides, the same comp chooses from the turret's own position (`CompTurretPrioritizeClosest.TryEvaluateSmartTarget`, the turret as searcher); with it off, the kernel's search (`Standalone/Targeting/TurretTargeting.cs`) uses vanilla's searcher, the gunner of a manned turret, through vanilla's own `TargSearcher` (so view transfer applies). Whether the comp should ask the gunner stays open, for both modes.
