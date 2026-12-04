# To do after all phases

Problems found during the dual-mode work that do not block it. They are parked here and will be investigated once all phases are done. Add new ones as they turn up; each entry says what was seen, the evidence, and when.

Not on this list: the checks only the owner can do (Windows `Build.bat`, the refusal dialog in a windowed game, the Options listing). Those are in the "Outcome" section of [the phase 1 plan](superpowers/plans/2026-12-04-dual-mode-phase1-loader.md).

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
- **Not known:** whether this is a harness artefact or a real stall players can hit.

### 6. No committed test for the CE-mode reload path

- **Why:** Combat Extended logs `… already has short hash.` errors on an in-process reload (45 alone, 101 with AMC, identical on the old layout), which would fail a matrix case. Checked by hand instead: 409 defs and 121 patches before and after.
- **Ideas:** let a matrix case name expected error patterns from another mod.

### 7. Small gaps in the gate

- `phase1.matrix.json` uses a forward-slash path in one `contains` check, which fails on Windows.
- Its `wins contains Dialog_MessageBox` check would also pass for another mod's dialog.
- No in-game case for Combat Extended under a `_steam` id (unit-tested only).
- The recorded baselines were taken on game 1.7.5026; the game is now 1.7.5028.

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

### 17. Standalone: loading a map with a long-range colonist turret logs vanilla's "Not enough squares to get to radius"

- **Seen:** 2026-12-04, phase 2 Task 10, `standalone_fire.mjs --case=save-load` on `Turret_152mmMsta_indirect_Base`.
- **Evidence:** after `load_save`, one error `Not enough squares to get to radius 24704. Max is 79.81228`, stack `GenRadial.NumCellsInRadius` ← `AvoidGrid.PrintAvoidGridAroundTurret` ← `AvoidGrid.Regenerate` ← `Map.FinalizeInit` ← `Game.LoadGame`. Vanilla's avoid grid walks every colonist `Building_TurretGun` with `building.ai_combatDangerous` and asks for the radial cells of the primary verb's `range + 4`. Kernel turrets are `Building_TurretGun`s (CE's are not), and AMC's indirect guns have ranges far past vanilla's radial table (about 80 cells). Not on the firing path; the turret works after the load.
- **Idea:** a Standalone patch or kernel behaviour that keeps long-range turrets out of the avoid grid (for example `ai_combatDangerous` false on indirect turrets in Standalone mode), when the turret work of phase 3/4 touches turret defs.

### 18. Standalone: indirect shells have speed 0, so their flat flight ends on the first flight step

- **Seen:** 2026-12-04, phase 2 Task 10, firing `Turret_152mmMsta_indirect_Base` in Standalone mode.
- **Evidence:** `Bullet_152mm2A65_indirect_HE`/`_AB` inherit `<speed>0</speed>` (`Common/Defs/Ammo/152mm2A65.xml`, `Base152mm2A65IndirectBullet`); under CE the speed comes from the gun's `CompProperties_Charges.chargeSpeeds`. Vanilla flight with speed 0 puts the shell on its destination at once (telemetry: launch event position = target cell, impact after one flight step). The shell still lands on the aimed cell and explodes.
- **Idea:** comes with charges and overhead flight (later phase): the charge speed is the flight speed.

### 19. Two copies of `AMC_Keys.xml`; the root one is never read

- **Seen:** 2026-12-04, phase 2 Task 10.
- **Evidence:** `Languages/English/Keyed/AMC_Keys.xml` and `Common/Languages/English/Keyed/AMC_Keys.xml` are identical files with the same relative path. The game loads a language file of a given relative path once per mod, from the first load folder that has it (`Common` before the root), so keys added only to the root copy are missing in game (seen as a pseudo-translated key in the inspect string).
- **Idea:** delete the root copy.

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

## Other

### 12. Combat Extended's "already has short hash" errors on reload

- Theirs, not ours: happens with Combat Extended alone. Worth reporting to the CE team.

### 13. `TurretEditor/mcp-config-sample.json` holds an absolute path with an account name

- Pre-existing. Replace with a placeholder before the release.
