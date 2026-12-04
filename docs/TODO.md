# To do after all phases

Problems found during the dual-mode work that do not block it. They are parked here and will be investigated once all phases are done. Add new ones as they turn up; each entry says what was seen, the evidence, and when. An item's number is permanent (scripts, plans and other items cite it as "TODO n"), so items are grouped by subject, ascending within each group, and a new item takes the next free number.

Not on this list: the checks only the owner can do (Windows `Build.bat`, the refusal dialog in a windowed game, the Options listing). Those are in the "Outcome" section of [the phase 1 plan](superpowers/plans/2026-12-04-dual-mode-phase1-loader.md).

## Before release

Items that must be settled before a public release, whatever else is parked.

### 13. `TurretEditor/mcp-config-sample.json` holds an absolute path with an account name

- Pre-existing. Replace with a placeholder before the release.

### 22. `DevAgentBridge` lets any local program control the running game

- **Seen:** 2026-12-04, phase 2 research (section 7.3); restated 2026-12-05 by the phase 3 Task 8 review, which found the scope below.
- **Evidence:** `Shared/DevAgentBridge.cs` starts a `TcpListener` on 127.0.0.1:8765 from a static constructor on every game start, for every player, in both payloads: no Dev Mode check, no setting, no build flag and no token. Its endpoints change the running game: `/spawn`, `/load`, `/godmode`, `/tick`, `/screenshot`, `/reflect` (reads and writes members by name), among others. Any program on the same computer can call them, and so can a web page the player has open, through a browser request to localhost. It also patches `Root.Update`/`Root.OnGUI` (its two Harmony patches are in the pinned counts of `DevTools/dualmode/phase3.matrix.json`). Pre-existing; phase 3 did not change it.
- **Why it is still on:** the test tooling depends on it being reachable in a headless game: `DevTools/dualmode/fabricator_scenario.mjs` drives the Ammo Fabricator through it, in both modes, in `run_phase3.sh`.
- **Decision for the owner:** how to gate it so that players never get it and the tests still do (a build flag that leaves it out of release builds, a launch argument such as the `-AmcStandalone` switch, Dev Mode, a mod setting, or a token), and whether to change the fabricator scenario accordingly.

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

### 4. Open-top `seat` case fails

- **Seen:** phase 1, on the build from before any dual-mode change; still `pass:false` on 2026-12-04.
- **Not known:** whether the test or the seat mechanic is wrong.

### 5. `firing_accuracy.mjs` records zero shots in about 15% of runs

- **Seen:** phase 1, game 1.7.5026. 7 of 40 runs on the old layout, 5 of 35 on the new one.
- **What happens:** the turret is manned, loaded and given a forced target, then stays in warm-up and never fires.
- **Effect:** the gate retries and compares only valid runs, so a change in this rate would not show.
- **Also seen in phase 2** (2026-12-04, `DevTools/dualmode/turret_smoke.mjs`, CE mode, every AMC turret): in three full runs 5, 8 and 7 of 56 turrets needed more than one attempt (a setup error or no shot; the last two Standalone runs of the same script needed 0 and 1), and once `Turret_37mmFlakM42_Base` fired none in 3 attempts in a row; it then passed 4 of 4 runs on the same build and 3 of 3 on 3730f1e (before phase 2). With 3 attempts per turret, `run_phase2.sh` step 6 failed on this stall alone in 1 of 3 full CE runs; by arithmetic, with 10-15% of attempts firing no shot, about 5-17% of gate runs (56 turrets x p^3).
- **How the gate handles it now** (whole-branch review of phase 2, 2026-12-04): `withRetries` (`DevTools/dualmode/standalone_fire.mjs`) retries "0 launches" in CE mode up to 3 attempts, and setup errors in both modes (for Standalone mode see item 30). Every attempt's outcome (`pass`, `fail: …`, `no-launch`, `setup-error: …`) is recorded in the turret's line of `turret_smoke.mjs` (`attemptOutcomes`) and counted in its summary. Step 6 gives turrets whose only failure after 3 attempts is "0 launches" one more round of 3 attempts in a fresh CE game (printed `stalled, passed on second round`); a turret that fires nothing again fails the step, so the stall alone now fails a gate run with odds of about 56 x p^6 (well under 1% for p = 0.15). A tripwire fails step 6 when more than 15 of the 56 turrets needed a retry for "0 launches" (today 5-8), so a rising stall rate still turns the gate red.
- **Seen in phase 3** (2026-12-05, `run_phase3.sh` step 7): 6 of 56 CE turrets needed a retry for "0 launches" (8 such attempts), all passed within 3 attempts. The new no-launch snapshot (item 30) of one of them, `Turret_75mmPak40_Base` (manned, gunner on its ManTurret job, magazine 1 of 1, current and forced target the hostile pawn), shows 32 `burst_begin` events and no launch in about 3000 ticks: the turret keeps starting a burst and its warm-up restarts at 90 ticks each time, so a CE burst is begun again and again without a shot. The snapshots are in the run's output folder (`smoke.ce.jsonl`, `noLaunchSnapshots`).
- **Not known:** whether this is a harness artefact or a real stall players can hit.

### 6. No committed test for the CE-mode reload path

- **Why:** Combat Extended logs `… already has short hash.` errors on an in-process reload (45 alone, 101 with AMC, identical on the old layout), which would fail a matrix case. Checked by hand instead: 409 defs and 121 patches before and after.
- **Ideas:** let a matrix case name expected error patterns from another mod.

### 7. Small gaps in the gate

- `phase1.matrix.json` uses a forward-slash path in one `contains` check, which fails on Windows.
- Its `wins contains Dialog_MessageBox` check would also pass for another mod's dialog.
- No in-game case for Combat Extended under a `_steam` id (unit-tested only).
- The recorded baselines were taken on game 1.7.5026; the game is now 1.7.5028.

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
- **How the gate handles it** (phase 3 Task 9, 2026-12-05): in Standalone mode an attempt that launches nothing first records a snapshot of the turret (`standalone_fire.mjs` `noLaunchSnapshot`: its `query_things` block with inspect text, comps' state, magazine and ammo, reloading flag, power, current and forced target, verb, warm-up and cooldown; the gunner and the target pawn; the last turret telemetry rows and burst/target events; the errors logged since the attempt began) and then gets ONE retry. `run_phase3.sh` step 5 fails if a retry also launches nothing or if more than 2 of the 56 turrets needed a retry in one run, prints every retry and keeps its snapshot in the run's output folder (`no-launch/<turret>.json`). CE mode keeps its own rule (item 5). In the phase 3 gate runs of 2026-12-05 no Standalone turret needed the retry (56 of 56 on the first attempt), so no Standalone snapshot exists yet.
- **Not known:** the cause; whether it is the stall seen in CE mode.

## Possible mod bugs

### 8. One hit reached the gunner from the front below the shield

- **Seen:** 2026-12-04, once in about 100 `front` runs, on b2a99ba (before any dual-mode change).
- **Evidence:** `gunnerYs: [0.985, 0.971, 1.042, 0.757]`, `belowShield: 1`, shield height 0.85 on `Turret_20mmFlak38_Base`.
- **Not investigated.** May be a real gap in the open-top shield, or a shot from an angle the test counts as "front".

### 14. Mode swap cannot carry the burst cooldown over on turrets built on vanilla's `Building_TurretGun`

- **Seen:** 2026-12-04, while auditing the Standalone kernel (phase 2, Task 8). Code reading, not a run.
- **Evidence:** `Shared/CompTurretModeSwap.cs` (around lines 485 and 503) asks for `GetField("burstCooldownTicksLeft")` with the default binding flags (public fields only). CE's turret declares that field public; vanilla's `Building_TurretGun` declares it protected, so the lookup returns null and the cooldown is silently not copied. This already happens for vanilla turrets with a mode swap, and will for Standalone kernel turrets.
- **Idea:** add `BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic`, as line 73 does for the warm-up field.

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

### 28. Two Karl-Gerät HE types share one ammo category (note, nothing to fix)

- **Seen:** 2026-12-05, phase 3 Task 5 (ammo menu).
- **Note:** both 600 mm Karl-Gerät sets (`AmmoSet_600mmKarlGerat_Shells`, `AmmoSet_600mmKarlGerat_indirect_Shells`) hold `Ammo_600mmKarlGerat_HE` and `Ammo_600mmKarlGeratLeichte_HE`, both of category `GrenadeHE`. With Combat Extended the one menu entry for that category switches between them; in Standalone the menu lists the two types as separate entries. No def change is needed.

### 33. Standalone: the dev "Hot reload Defs" action undoes AMC's ammo setup until a restart

- **Seen:** 2026-12-05, phase 3 Task 7 review (code reading of `Verse.PlayDataLoader.HotReloadDefs`, not run).
- **Evidence:** the debug action re-reads the XML and copies fresh values onto the existing def objects, and never calls `StaticConstructorOnStartupUtility.CallAll`, the call `Standalone/Setup/AmmoSetup.cs` hangs on (via `StandaloneBootstrap`). Afterwards AMC's ammo recipes are on no bench and its tradeability is `None` until the game restarts. Combat Extended's ammo injector has the same gap. Only a dev action reaches it; a full play data reload (language change) runs the pass again.
- **Idea:** also hook the end of `HotReloadDefs`, if a player ever needs it.

### 34. The Ammo Fabricator's recipe and module lists go stale after a play data reload

- **Seen:** 2026-12-05, phase 3 Task 8 (code reading of `Shared/CompAmmoCapacitor.cs`, not run); confirmed by the Task 8 review.
- **Evidence:** `Shared/CompAmmoCapacitor.cs` keeps two static lists, `cachedAmmoRecipes` and `cachedModuleDefs` (behind `AllAmmoRecipes` and `AllModuleDefs`), filled on first use and never cleared. A play data reload in the same process (changing the language does one) builds new def objects, so afterwards the fabricator's tabs and the tickets made from them use the old `RecipeDef` objects, whose products are old `ThingDef`s no longer in the game's database.
- **Severity:** a real defect, in both modes (shared code), pre-existing and not changed by phase 3. A player who changes the language and then plays without restarting gets a fabricator that lists and crafts dead defs until the next restart. `fabricator_scenario.mjs` passes in both modes on a fresh start; no case covers a reload.
- **Fix (small):** clear both lists whenever play data loads (for example from the same hook that runs after every load), and add a `reload` case to `fabricator_scenario.mjs` that reloads play data before using the fabricator. Parked by the owner's standing rule (non-blocking problems wait until all phases are done); the fix edits `Shared/`, so the CE payload changes with it.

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

### 35. Combat Extended: a shell's impact sometimes throws in CE's suppression code (CE mode)

- **Seen:** 2026-12-05, phase 3 Task 9: the second full `run_phase3.sh` run failed step 7 on `Turret_106mmM40_Base` ("NEW CE-mode failure: failed checks: noErrors"; it launched 2 shells, 1 impact). Reproduced in a CE game with `standalone_fire.mjs --case=fire --turret=Turret_106mmM40_Base`: 1 of 8 runs.
- **Evidence:** `Exception ticking Bullet_106mmM40_HEAT… : System.NullReferenceException` at `CombatExtended.SuppressionUtility.InterceptorZonesFor(Pawn)` <- `CompSuppressable.IgnoreSuppresion(IntVec3)` <- `ProjectileCE.ApplySuppression(Pawn, Single)` <- `ProjectileCE.Impact(Thing)` <- `ProjectileCE_Explosive.Impact` <- `ProjectileCE.TryCollideWith` <- `ProjectileCE.Tick`. Every frame is Combat Extended's; AMC's prefixes on `ProjectileCE.Impact` (airburst smoke, damage radius, ground decals, nuclear detonation) ran before it and are not in the throwing frames. AMC's CE-mode code and defs did not change in phase 3 (`Payload/CE`, `Assemblies/`, `Common/Defs`, `Patches/` are identical to the commit before phase 3; only new textures and language keys were added). RimTestHarness, which every CE gate run loads, did change in phase 3: it gained CE-mode hooks (a postfix on CE's `CompAmmoUser.LoadAmmo` for `reload` events, among others).
- **Experiment on the pre-phase-3 trees** (2026-12-05, phase 3 Task 9 fix round): AMC `testing` at 56275a4 with RimTestHarness `main` at 8060e22, one CE game, `turret_smoke.mjs --only=Turret_106mmM40_Base` 24 times: 24 of 24 passed with no new error, and the `InterceptorZonesFor` exception was not logged. On the phase 3 trees it was seen in 1 of 3 full gate runs and 1 of 8 single runs. Not reproduced in 24 runs on the old trees; whether the phase 3 changes (the harness's CE hooks included) play a part is not established.
- **Not known:** whether CE alone does it (a pawn without a map, perhaps one the same explosion just killed, looks likely) or an AMC shared patch on the impact leaves the pawn in that state; whether it reaches players (an error in the log; the shell still exploded).
- **Effect on the gate:** a full CE turret smoke fails on it in some runs (roughly 1 in 8 for this turret). It is not in `ce_smoke_known_failures.json`, which is reserved for failures shown on the commit before phase 2. `run_phase3.sh` step 7 still fails on it, and prints the turret's first new error with a pointer to this item when the stack shows `SuppressionUtility.InterceptorZonesFor`.
- **Idea:** run the same case with CE alone (a vanilla turret firing CE HEAT shells next to a pawn) to see whose bug it is; then report it to the CE team or fix AMC's patch.
