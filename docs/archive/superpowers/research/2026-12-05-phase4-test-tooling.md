# Phase 4 research: how to test the shared features headless, in both modes

Date: 2026-12-05. Game 1.7.5028 rev893. AMC `testing` at `c4117db`, RimTestHarness `main` at `8ab8d17`.

Scope: the test side of phase 4 ("shared features on the kernel"): what the harness can observe today, what each
feature needs, which existing scripts to build on, the duties phase 2 left for this phase, the two compat mods, and a
time-boxed live probe of what the features do today. A separate research note covers the feature code itself. Paths
are relative to the AMC repository, except `RimTestHarness/...` (the harness repository, a sibling folder under
`Mods/`).

Words used below. **SA** = Standalone mode (no Combat Extended, dev switch `-AmcStandalone`); **CE** = Combat Extended
mode. **compState** = the `compState` block that `query_things deep=true` returns: every field and property of each
non-`Verse`/`RimWorld` comp on the thing. "Headless" = `-Headless`: nothing is drawn, so only state can be checked.

## Summary

"Observable headless": **yes** = a state or event proves the feature works; **partly** = some of it is provable, the
rest needs a designed scenario, a new command, or a person at a windowed game; **no** = only a windowed game shows it.
"New" refers to the proposals N1-N7 in section 3.

| Feature | Observable headless | Existing command | New command needed | Live probe, today |
|---|---|---|---|---|
| Barrel recoil / spin animation | partly (state only; the motion needs a windowed game) | `query_things deep` (compState: scalar fields only) | N1 (arrays in compState) | Both modes: `CompTurretBarrel.firingTicksRemaining` counts 8 down to 1 on every burst, so the comp sees every shot. The recoil itself lives in per-barrel arrays that compState prints as `System.Int32[]`; the single-barrel fields (`recoilTicksRemaining`, `currentRecoilDistance`) stay 0 in both modes. Spin not exercised. |
| Muzzle smoke | yes (comp state, smoke motes) | compState of `CompTurretSmoker`; `cell_info` per cell | N4 (things near a cell), N6 (effect events), N2 (smoke manager) | Both modes: a `Mote_AMC_MuzzleSmoke` (`MoteSmokeMuzzle`) lies next to the turret after its first shot; `currentBurstHeat` rises 0 to 2 (SA) / 3 (CE) and decays. |
| Enclosed turret | partly (protection, draw position; hiding the pawn needs a windowed game) | `man_turret`, `query_things deep` (`drawPos`), `gizmos`, `debug_action 'Actions\T: Damage Until Down' pawnId=` | N5 (damage a thing with a chosen damage), N2 (ambient temperature) | SA, BMP-2: the gunner stays spawned on its cell 2 south of the turret, but its `drawPos` equals the turret's `trueCenter`; "Dismount Turret" command present; "Damage Until Down" left the gunner at health 1.0, not downed; the turret fired 4 shots. |
| View transfer | yes (behaviour: the turret acquires a target its gunner's cell cannot see) | `query_things` (`currentTarget`), telemetry `target_change`/`burst_begin`, `spawn_thing` (walls) | none (a scenario) | Not probed. |
| FCS requirement | yes | `turret_fcs`, `query_things` (inspect, currentTarget), telemetry, `gizmos` | none | Both modes: without an FCS no target and 0 launches in 600 ticks, inspect says "INOPERABLE: Missing Fire Control System (FCS)", command "Load FCS"; after `turret_fcs` the command reads "FCS: Basic Fire Control System" and the turret fires. |
| Prioritize closest | partly (toggle yes; the target choice needs a designed scenario) | `gizmos`, `gizmo_click`, compState, `currentTarget`, `target_change` | none required | Both modes: the "Prioritize Closest" toggle flips `prioritizeClosestEnabled` true to false. SA: the comp ticks (`currentConeHalfDegrees` 64.7 when on, 180 when off) but `committedTargetThingID` stayed -1, and the target order (far, then near) was the same on and off; inconclusive, the targets died. |
| Preserve ammo | partly (toggle yes; its effect needs a scenario) | `gizmos`, `gizmo_click`, compState | none | SA, M61 Vulcan: "Preserve Ammo: ON" is disabled while spray discipline is on ("Disabled while Continuous Firing is active."); after turning that off, a click sets `preserveAmmo` false. |
| Spray discipline | partly (toggle and locks yes; its effect needs a scenario) | same | N1 (its `ineffectiveTargets` dictionary) | SA, Vulcan: shown as "Continuous Firing: ON" by default; it disables Prioritize Closest, Burst and Preserve Ammo; a click turns it OFF and enables them. |
| Ammo cook-off | yes, once a building can be damaged | `turret_ammo`; `destroy_thing` does not trigger it; the map-tool damage actions are refused headless | N5 (damage, ignite), N6 (explosion and message events) | SA, loaded SPz Marder destroyed with `KillFinalize`: no explosion, message or log line. Expected: the comp acts on damage, not on destruction. Untested today. |
| Impact decals | partly (the decal list; drawing needs a windowed game) | none | N2 (read `MapComponent_ImpactDecalManager.activeDecals`) | Not probed. |
| Tracers | state only (the comp only draws) | `query_things deep` on a live projectile (impractical) | N6 if tracer projectiles should be counted; otherwise a windowed check | Not probed; tracers are on fragment projectiles, which are inert in SA until phase 5. |
| Scattered sparks | yes (flecks) | none (flecks are not things) | N6 | Not probed; same fragment projectiles (phase 5 in SA). |
| Nuclear effects | yes | `standalone_fire.mjs` `fire()`, `query_things defName=Filth_Ash` / `Fire` | N2 (the detonation's zone progress), N6 | SA: one 406 mm nuclear shell, 1 launch, 1 impact (flew 0 cells: TODO 18); `Filth_Ash` 3093 at once, 7510 after 600 ticks, 7630 after 2400; 88 `Fire` things; 0 errors. |
| Status overlay | partly (the decision; the icons need a windowed game) | `query_things` (FCS loaded, magazine) | optional N2 call of the decision methods | Not probed (headless never calls the draw code). |
| Fabricator personality | partly | `fabricator_scenario.mjs`, AMC's dev bridge, compState of `CompFabricatorThoughts` | N2 (`MapComponent_FabricatorBubbles.activeBubbles`) | Not probed. |
| Mod settings | yes (values) | `get_static`; matrix `files` can pre-write the settings file | N3 (write a value in a running game) | Both readable: `TurretBarrelAnimationMod.settings.swayReductionPercent` = 0, `enableFabricatorBubbles` = True. |
| Muzzle Flash compat | partly (patches, defs, gate logs; the flash drawing needs a windowed game) | `harmony_patches`, `def_dump`, `log`, telemetry | N3 (turn on AMC's Muzzle Flash log flag) | SA with Muzzle Flash: loads headless with no new error, AMC logs "Patched MuzzleFlashUtility.SpawnMuzzleFlash...", AMC's gate postfix sits on the kernel's `Verb_LaunchProjectileCE.TryCastShot`, `MuzzleFlashProps` is on `Turret_20mmFlak38_Weapon`; an auto Flak 38 fired 7 rounds with 0 errors. |
| SOS2 compat | load only (SOS2 has no 1.7 build) | `def_dump` (`placeWorkers`) | none | SOS2 (1.6 build) loads its 1.6 folder on 1.7, and its static constructor throws (a Harmony patching error on `WeatherDecider.StartNextWeather`). AMC's patch still applies: `SaveOurShip2.PlaceWorker_OnShipHull` is in the turrets' `placeWorkers`. |
| Fire modes (auto/burst/single) | yes | `turret_fire_mode`, telemetry `burst_begin`/`launch`, `gizmos` | none | SA has no fire-mode command (CE shows "Auto" and "Aimed shot"). With `SingleFire` set, the auto Flak 38 still fired 3 shots per burst in both modes (AMC's "Burst: 3" command decides); `burst_begin` reports 8 in both. |
| Direct/indirect mode swap | yes | `turret_mode_swap`, `gizmo_click`, telemetry `mode_swap`, `query_things` | none | SA, 127 mm Mark 16: "Switch to Indirect Fire" swaps to `Turret_U127mmMark16_indirect_Base`, the 5 loaded rounds carry over, one `mode_swap` event, 0 errors. Top rotation after the swap 359.74 (the rotation before it was not recorded). |

The smallest useful set of harness work (section 3): **N1** expand collections in compState, **N2** a generic object
reader (`read_object`, with map components), **N3** a generic writer (`set_member`), **N4** `things_near`, **N5**
`damage_thing` and `ignite_thing`, **N6** effect events in telemetry (flecks, motes, filth, effecters, explosions,
messages), **N7** patch order in `harmony_patches`. Everything else reuses commands that exist.

## 1. Harness inventory (RimTestHarness at `8ab8d17`)

Source: `RimTestHarness/Source/RimTestHarness/*.cs` (every `Register(...)` call) and `RimTestHarness/README.md`.
Protocol: `POST http://127.0.0.1:<port>/<command>` with a JSON body; `{ok, result}` or `{ok:false, error}`. Commands
run on the game's main thread unless marked off-thread. "Both" = works in CE and SA mode; the turret commands resolve
the backend by type name (`CombatExtended.` first, then `AbsolutelyMoreCannons.Standalone.`).

### Lifecycle and engine

| Command | Returns | Modes |
|---|---|---|
| `status` | programState, ticks, paused, windows, map size, error/warning counts, headless, version, savedata, log path, `backend` (CE/Standalone/none), `probe` (ce/vanilla/none) and its install log, CE bounds shim, headless long events, telemetry, active mods | both |
| `log` | log entries since a cursor (level, contains, stack), off-thread; lines from before the harness loaded are backfilled (`early: true`) | both |
| `save_game`, `load_save` | write / load `<savedata>/Saves/<name>.rws` | both |
| `new_quicktest_game`, `main_menu`, `reload_playdata` | fresh quicktest map; back to menu; in-process play data reload (menu only) | both |
| `quit` | exits with a code | both |
| `pause`, `set_speed`, `tick` | `tick n` steps exactly n ticks paused | both |
| `dev_mode`, `set_debug` | `Prefs.DevMode`; any `DebugSettings` static bool | both |

### Debug actions and UI

| Command | Returns | Modes |
|---|---|---|
| `list_debug_actions`, `debug_action` | walk / invoke `Dialog_Debug` nodes; `ToolMapForPawns` nodes take `pawnId`; `ToolMap`/`ToolWorld` nodes (mouse cell) are refused | both |
| `windows`, `choose_option` | open windows; pick a float-menu / debug-list option | both |
| `gizmos` | the thing's commands as the command card lists them: `{index, type, label, desc, disabled, disabledReason}` (selects the thing first) | both |
| `gizmo_click` | presses a command by index or label; returns any float menu it opened | both |
| `select`, `camera`, `screenshot` | select a thing; move the camera; PNG of the window (windowed only). `select` and `camera` are registered but missing from the README table | both |

### Spawning, pawns, world

| Command | Returns | Modes |
|---|---|---|
| `spawn_thing` | spawns a thing (stuff, count, rot, faction, `power` forces `CompPowerTrader.PowerOn`) | both |
| `destroy_thing` | `Thing.Destroy(mode)` with any `DestroyMode` | both |
| `spawn_pawn`, `draft`, `order_job`, `work_priority` | pawn generation; draft; ordered job (reachability); work priorities | both |
| `place_blueprint`, `power` | blueprint; force a power trader on/off | both |
| `bench_recipes`, `add_bill`, `bills` | bench recipes and bills | both |
| `trader_stock`, `trader_will_trade` | stock a trader kind would generate (seedable); `WillTrade` | both |

### Queries, defs, mods, reflection

| Command | Returns | Modes |
|---|---|---|
| `query_things` | by id / defName / class (only things in `listerThings`: **not motes**, not flecks). Summary (pos, hp, faction, comps), pawn block (job, health, downed, `incapableOfViolence`), turret block (current/forced target, top rotation, gun, verb, warm-up, cooldown, ammo block, fire/aim mode, reloading, power); `deep` adds draw position, true centre, graphic offsets, `compInspect` and **compState** (all fields and properties of non-`Verse`/`RimWorld` comps; numbers, bools, strings, vectors, things, defs as values, **everything else, arrays and lists included, as `ToString()`**) and the inspect string. Only the thing's own comps: a turret's gun comps are not in it | both |
| `cell_info`, `find_cell` | terrain, roof, fog and things at one cell (from the thing grid, **motes included**); nearest standable cell with a clear radius | both |
| `defs` | def names of a type, filter by mod | both |
| `def_dump` | reflective dump of a def's public fields, namespace-neutral (`CE~.`), for cross-mode diffs | both |
| `find_types` | loaded types under a namespace | both |
| `mod_info` | mods in load order with load folders, assemblies, mod classes | both |
| `harmony_patches` | every patch as `owner\|kind\|Target::Method(params)\|Patch::Method`, sorted, filtered by owner substring; **no priority or order** | both |
| `get_static` | a static member, then instance members by dotted path; returns `ToString()` | both |

### Turrets and ammo

| Command | Returns | Modes |
|---|---|---|
| `turret_ammo`, `turret_select_ammo`, `autoloader_set` | fill / set the magazine, select ammo, drive an autoloader | both |
| `man_turret` | a pawn mans the turret; steps until manned | both |
| `turret_fire_mode` | sets fire mode / aim mode on the gun's `CompFireModes` | both (SA has the comp but no command for players yet) |
| `turret_order_attack` | forced target (errors when the turret cannot hold one) | both |
| `turret_fcs` | puts an FCS item into `CompTurretFCS` | both |
| `turret_mode_swap` | `CompTurretModeSwap.TrySwapMode()`; returns the new turret | both |

### Telemetry

Commands: `telemetry_start` (opens `<savedata>/telemetry/<runId>.db`), `telemetry_stop`, `telemetry_status`,
`track_summary` (one projectile: launch/impact cells, height, flight ticks, speed, miss distance), `turret_timeline`
(edge-triggered turret rows merged with its events), `samples` (decimated projectile samples), `events` (paged by
sequence, type, id), `telemetry_sql` (read-only SQL). The runner's `sql` reads the file directly.

Events: `launch`, `impact` (hit thing or ground; pawn state), `destroy`, `burst_begin` (f1 = burst shot count, f2 =
top rotation, target cell), `burst_complete` (f1 = cooldown, f2 = magazine), `target_change`, `reload` (SA: only a
`LoadAmmo` that loaded rounds; CE: every `LoadAmmo`), `mode_swap` (old id, new id, def names), `note` (a probe hook
error). Samples: one projectile sample per projectile per tick (position, height, speed, angles, flight ticks); turret
samples only on change (rotation, target, warm-up/cooldown crossings, magazine, reloading flag).

Modes: the **CE probe** patches CE's projectile and turret methods; the **vanilla probe** patches vanilla `Projectile`
and `Building_TurretGun`, so it sees the kernel. Both fill the same tables through the same hook bodies. The
`mode_swap` hook is installed with either probe. Known difference: SA projectiles move in 15-tick steps headless.

### Runner

`RimTestHarness/runner/runner.js`: `launch` (mods in the given order, `--extra=-AmcStandalone`, `--wait=menu|playing`,
`--savedata=` any folder, `--port=`), `stop`, `wait`, `quit`, `tail-log`, `sql`, the generic `<command> key=value`, and
`matrix <spec.json>` (one launch per case, errors filtered against a control run, probes with expectations, `files`
written into the case's savedata before launch, e.g. a `Config/` settings file).

## 2. Per feature: what proves it headless, what exists, what is missing

What the code keeps (from `Source/AbsolutelyMoreCannons/Shared/`), what a test can read, and the gap.

**Barrel recoil / spin (`CompTurretBarrel`, `TurretBarrelExtension`; 42 turret files).** State: `firingTicksRemaining`,
`isFiringBurst`, `currentSpinFrame`, `currentRPM`, `spinningState`, `hasFiredThisSpinCycle`, `currentSequentialBarrel`,
and the per-barrel arrays `barrelRecoilTicksRemaining`, `barrelRecoilDistance`, `barrelFiringTicksRemaining`,
`barrelFiringRotation` (where multi-barrel recoil lives); single-barrel `recoilTicksRemaining` /
`currentRecoilDistance` are the legacy path. It also adds the "RPM: n" and "Burst: n" commands. Proof headless: after a
shot the barrel's recoil counter is above 0 and decays; a rotary gun's RPM rises during the burst and spins down after;
the barrel index cycles across shots. Gap: compState prints the arrays as `System.Int32[]` (N1). The motion itself
(offset along the barrel, the curve shape) needs a person at a windowed game.

**Muzzle smoke (`CompTurretSmoker`, `MapComponent_TurretSmokeManager`, `MoteSmokeMuzzle`; 43 files).** State:
`currentBurstHeat`, `ticksSinceLastShot`, `lastMuzzleSmokeSpawn`, a queue of pending puffs; the manager keeps a list of
active particles and spawns `MoteSmokeMuzzle` motes and static flecks. Proof: motes of `Mote_AMC_MuzzleSmoke` appear
near the muzzle within a few ticks of a shot, and heat rises with each shot. Gap: motes are not in `listerThings`
(`ListerThings.EverListable` skips motes), so `query_things` never finds them; today a test calls `cell_info` per cell
(N4). Flecks are not things at all (N6). The manager's particle list needs N2. Drift and density: windowed.

**Enclosed turret (`CompEnclosedTurret`, `HarmonyPatches_EnclosedTurret`; 29 files).** The gunner stays a spawned pawn;
patches hide its drawing, move its `DrawPos` to the turret centre, absorb damage to it (`Pawn.PreApplyDamage`), stop
fire attaching, give it a fixed ambient temperature, skip temperature hediffs and (CE) suppression. The comp adds
"Dismount Turret". Proof: `drawPos` = turret `trueCenter` (deep query), health unchanged after damage, no `Fire` attached
after ignition, "Dismount Turret" present. Exists: `man_turret`, deep `query_things`, `debug_action` with `pawnId` for
the pawn damage tools ("T: Damage Until Down", "T: Damage To Death"). Gap: a chosen damage (a bullet of a given
penetration, a flame) needs N5; `AmbientTemperature` needs N2; hiding the pawn: windowed.

**View transfer (`CompTurretViewTransfer`, `HarmonyPatches_TurretViewTransfer`; 13 files).** Patches the target
searcher (the turret, not the gunner, searches), `Verb.CanHitTargetFrom` (root moved to the turret centre) and
`GenSight.LineOfSight` (the turret does not block itself). Proof is behavioural: build a manned turret whose gunner
cell is walled off from a hostile that the turret centre can see; with the feature the turret acquires and fires, a
turret def without the comp does not. Exists: `spawn_thing` (walls), `man_turret`, `query_things` `currentTarget`,
telemetry. No new command.

**FCS requirement (`CompTurretFCS`, `HarmonyPatches.cs` `CanSetTarget`/`Active` patches; 6 files).** State:
`HasFCS`, the held item. Proof: no FCS, no target and no launch; FCS loaded, fires. Fully covered by `turret_fcs`,
`query_things` and telemetry (live probe: works in both modes today).

**Prioritize closest (`CompTurretPrioritizeClosest`; on the base turret def, so on every turret).** State:
`prioritizeClosestEnabled`, `committedTargetThingID`, `alignmentCompletedTick`, `isWaitingForAlignment`,
`currentConeHalfDegrees`, `IsLockedBySprayDiscipline`. Proof: with two hostiles where vanilla's choice and "closest
within the focus cone" differ, the first acquired target (sampled every tick, before any shot lands) and
`committedTargetThingID` match the closer one, and a later closer target is taken only past `minSwitchAdvantageTiles`
and after `commitmentTicks`. The scenario must sample before the first impact, or use targets that survive (several
hostiles at equal distance, or a high-health kind). No new command; `target_change` events already carry the order.

**Preserve ammo (`CompTurretPreserveAmmo`; 10 files) and spray discipline (`CompTurretSprayDiscipline`; Vulcan,
GAU-8).** State: `preserveAmmo`; `sprayDisciplineEnabled`, `shotsFiredAtCurrentTarget`, a window of shots and health
per target, an `ineffectiveTargets` dictionary. The live probe confirmed the commands and the locks; the effect
(spray discipline moving to the next target after `ShotsPerTarget`, giving up on a target that does not lose health,
preserve ammo holding fire) needs scenarios with telemetry (`target_change` after N launches). Gap: the dictionary
needs N1.

**Ammo cook-off (`CompTurretAmmoCookOff`; 32 files).** The comp snapshots the magazine before damage and, after a hit
that leaves the turret below a hit-point threshold (or kills it), rolls a chance and explodes; a burning turret rolls
every 250 ticks. It sends a negative-event message and calls the explosion utility. Proof: after damage, an
explosion near the turret (or its effects: damage to a pawn next to it), the message, and `cookedOff` true. Gap: no
command applies damage to a building (`T: 10/300/5000 damage` are map tools, refused headless; `destroy_thing` skips
damage): N5. The roll is random: run several trials or make the chance 1 through settings/defs; N6 records the
explosion and the message.

**Impact decals (`HarmonyPatches_ImpactGroundDecals`, `MapComponent_ImpactDecalManager`; 28 files).** A postfix on
the projectile's `Impact` (the kernel's `ProjectileCE.Impact` in SA: it appears in the SA patch list) adds an
`ImpactGroundDecal` (crater/soot, scale, age) to the manager's `activeDecals`. Proof: the list grows by one per
qualifying impact, at the impact cell. Gap: N2. Drawing: windowed.

**Tracers (`CompProjectileTracer`) and scattered sparks (`CompScatteredSparks`) (fragment projectiles).** The tracer
comp only counts `ticksAlive` and draws a line; sparks throw flecks on impact (patched on both `ProjectileCE.Impact` and
vanilla `Projectile.Impact`). In SA fragments are inert until phase 5, so in phase 4 these can be checked in CE mode
only, or by firing a fragment projectile directly. Proof for sparks: N6 fleck events of the configured `fleckDef` at
the impact. Tracers: windowed.

**Nuclear effects (`HarmonyPatches_NuclearDetonation`, `MapComponent_NuclearDetonationManager`; the 406 mm nuclear
shell).** A prefix on `Impact` starts a detonation event (zones that expand over ticks: roofs stripped, damage, ash,
fires, dust). Proof: `Filth_Ash` and `Fire` counts, damage and roof changes around the impact (live probe: works in SA
today). N2 would show the zone progress (`activeEvents`, processed radii).

**Status overlay (`TurretStatusOverlayDrawer`).** Draws NO_FCS / NO_AMMO icons from the turret's draw call. Headless the
draw call never runs. The decision (`ShouldShowNoFcs`: has an FCS comp, none loaded, powered; `ShouldShowNoAmmo`) is
state a test can recompute from `query_things`; the icons: windowed (or `screenshot` in a windowed harness run).

**Fabricator personality (`CompFabricatorThoughts`, `CompFabricatorEye`, `MapComponent_FabricatorBubbles`).** State:
next thought tick, last bubble tick, cached conditions; the eye's tracked pawn; the bubbles list. Proof: a bubble is
added within the thought interval when powered, none when unpowered; the eye tracks a pawn. Exists:
`fabricator_scenario.mjs` and AMC's dev bridge for the fabricator. Gap: the bubble list (N2). Drawing: windowed.

**Mod settings (`AMCSettings` on `TurretBarrelAnimationMod.settings`).** Reduction percents, overlays, fabricator
bubbles, and about 30 logging flags. `get_static` reads any of them today. To change one: a matrix case can write
`Config/Mod_<packageId>_TurretBarrelAnimationMod.xml` before launch (exact file name to be confirmed on first use);
in a running game N3. The logging flags are themselves a test tool: `logTurretSmoke`, `logTurretBarrel`,
`logMuzzleFlashMod` and others turn features' decisions into log lines that `log contains=` can count.

**Muzzle Flash compat.** `Patches/Muzzle Flash.xml` (found by the mod's name "Muzzle Flash") adds `MuzzleFlashProps` to
AMC's weapon defs; `HarmonyPatches.TryPatchMuzzleFlashMod` gates `MuzzleFlashUtility.SpawnMuzzleFlash` so it fires only
after a successful shot and anchors it to the barrel. Proof headless: the props on the defs (`def_dump`), the two AMC
patches (`harmony_patches`), and with `logMuzzleFlashMod` on, "[GATE OPEN]" / "[SPAWNED]" / "[PREVENTED]" lines per shot.
Where the flash appears: windowed.

**SOS2 compat.** `Patches/SaveOurShip2.xml` (found by the name "Save Our Ship 2" or `kentington.saveourship2`) adds
`SaveOurShip2.PlaceWorker_OnShipHull` to `AMCTurretBase` and `AMCArtilleryBase`. Proof: the place worker in a turret's
`placeWorkers` (`def_dump`). Placing on a hull needs SOS2 working (section 6).

**Fire modes (`CompFireModes`).** CE: CE's comp with its "Auto"/"Aimed shot" commands. SA: the kernel's comp has the
state and `ShotsPerBurstFor` honours it, but no command yet. Proof: shots per burst (launch events between
`burst_begin` and `burst_complete`) per mode, and the command's presence and label. AMC's own "Burst: n" command
(`CompTurretBarrel`) overrides the burst size on turrets that have it (seen in both modes), so a fire-mode test needs a
turret without that override or must set both.

**Direct/indirect mode swap (`CompTurretModeSwap`; 13 files).** Destroys the turret and spawns `alternateDef`,
carrying magazine, ammo, FCS and rotation. Proof: new def at the cell, magazine and FCS carried, `mode_swap` event,
rotation kept (TODO 14 for the cooldown; the SA rotation restore by field name is a known phase 4 item). Covered by
existing commands; record `topRotation` before and after.

### Headless versus windowed, plainly

Provable only by state, never seen headless: barrel recoil offset and spin frames (counters and arrays), smoke drift
and density (mote counts and positions), decal size and fade (list entries), tracer lines, the status icons, the
fabricator's speech bubbles and eye, the hidden enclosed gunner, where the Muzzle Flash flash is drawn. A person at a
windowed game must look at: recoil and spin motion; smoke rising from the muzzle and following the barrel; the
enclosed gunner invisible and its label placement; NO_FCS / NO_AMMO icons; tracer lines; decals on the ground; the
nuclear visuals; Muzzle Flash flashes anchored on the barrel. A windowed harness run (`launch --windowed=WxH`) plus
`camera` and `screenshot` can capture stills for that review.

## 3. Proposed harness additions (smallest generic set)

Phase 3 already added `gizmos`, `gizmo_click`, `def_dump`, `find_types`, `destroy_thing`; none of the below
duplicates them.

**N1. `query_things deep`: expand collections in compState.** Today anything that is not a number, string, bool,
vector, thing, def or material prints as its type name. Change: arrays, lists, queues, sets and dictionaries print as
`{count, items:[first 32]}` with each item through the same formatter (structs/plain objects as their public fields,
one level). Also add `gunCompState` for a turret's gun (`CompFireModes`, the ammo comp). Reuse `def_dump`'s dumper
(`DefCommands.cs`), which already handles collections, depth and cycles. Covers recoil arrays, spray discipline's
dictionary, smoke queue.

**N2. `read_object root path depth`.** Roots: `thing:<id>`, `comp:<id>:<CompType>`, `mapComponent:<TypeName>`
(current map), `static:<FullTypeName>`. `path` is dotted field/property names (any visibility, as `get_static` does
today), with `[i]` to index a list. Returns the value through `def_dump`'s dumper (depth, 300-item cap, cycle
markers). Optional: a final segment `Method()` calls a zero-argument instance method, and `call=Type.Method` with
`arg=thing:<id>` calls a static decision method such as the overlay's `ShouldShowNoFcs`. Covers the smoke manager's
particles, decals, nuclear events, fabricator bubbles, a pawn's `AmbientTemperature`, anything else future phases
need. This generalises `get_static` (which stays for compatibility).

**N3. `set_member root path value`.** Same roots and path as N2; sets a field or property with conversion for bool,
number, string, enum, def name and thing id. Covers settings in a running game (logging flags, reduction percents,
fabricator bubbles), forcing a comp's state for a test (e.g. a cook-off chance through its props). Dev-only, like the
rest of the harness.

**N4. `things_near x z radius [def] [category] [class]`.** Scans the thing grid (`map.thingGrid`), so motes, filth and
projectiles are included; returns id, def, class, category, cell, exact position for motes. One call instead of
`(2r+1)^2` `cell_info` calls; generic for smoke, debris, filth, explosions.

**N5. `damage_thing id def amount armorPenetration instigatorId angle` and `ignite_thing id size`.** `TakeDamage` with
a `DamageInfo` of any `DamageDef` (vanilla `Bullet`, `Bomb`, `Flame`, AMC's or CE's), returns hit points before and
after, absorbed, destroyed. `ignite_thing` calls the game's fire attach / start-fire utility. Covers cook-off (hit and
fire paths), enclosed protection with a chosen damage, open-top shield cases, and any later damage test. Optional:
`rand_seed seed` (push a fixed random state) to make chance-based features repeatable.

**N6. Effect events in telemetry (probe addition, both probes).** While a run is open, record `fleck` (def, position,
scale; postfix on the map's fleck manager `CreateFleck`), `mote` (def, position; spawn of a thing whose def category
is mote), `filth` (def, cell; the filth maker), `effecter` (def, position; `EffecterDef.Spawn`), `explosion` (centre,
radius, damage def, instigator; the explosion entry point; in CE mode CE's explosion call too), and `message` (text,
type; `Messages.Message` and new letters). Same ring buffer and allocation rules as today's events; a per-run cap per
type (e.g. 5000) so a nuclear detonation cannot flood the ring. Covers smoke flecks, sparks, muzzle flash effecters,
casings (phase 5), cook-off explosions and messages, nuclear dust and ash.

**N7. `harmony_patches order=true` (and `targetsOf=<owner>`).** See section 5a.

Not proposed: feature-specific commands (a "recoil" or "smoke" command); a fire-mode command for SA (that is AMC's
feature work, testable with `gizmos`); new pawn damage commands (the pawn debug tools with `pawnId` already work).

## 4. Existing scenario scripts

Runtimes are from the phase 3 gate log (fresh quicktest game per case, about 4-9 s per case; a launch is 22-28 s).

| Script | Covers | Modes | Runtime | Reuse for phase 4 |
|---|---|---|---|---|
| `DevTools/firing_accuracy.mjs` | manned Msta at a ground cell 60 cells away, 6000 ticks; along/cross error of impacts | CE (works in SA too) | 4-5 s per run headless CE (measured today) | Pattern for any statistic. Spawns a random colonist as gunner, so about 1 in 7 runs fire nothing (TODO 5); 3 of 7 runs today. Switch to `spawnGunner`. |
| `DevTools/open_top_scenario.mjs` | open-top seats and shields: `seat front rear ap he ownfire despawn reload enclosed` (BMP-2 gunner health, no OpenTop lines) | CE | seconds per case | `enclosed` case is a start for the enclosed-turret feature; random gunner here too; seat/front/rear flaky (TODO 1, 2, 4). |
| `dualmode/standalone_fire.mjs` | `fire`, `empty-then-load`, `save-load`, `magazine-rules` | both (`magazine-rules` SA) | 4-9 s per case | **The base for phase 4 scenarios.** Exports `client`, `waitPlaying`, `freshGame`, `logCursor`, `newErrors`, `spawnGunner`, `noLaunchSnapshot`, `fire`, `emptyThenLoad`, `saveLoad`, `freeCell`, `magazineRules`, `CASES`, `withRetries`, `outcomeOf`, `outcomeKind`, `MAX_ATTEMPTS`, `SetupError`, `CE_SUPPRESSION*`. The turret placement (`placeTurret`, `setup`) is not exported; phase 4 should export it so feature scenarios get a placed, loaded, manned turret with a target in one call. |
| `dualmode/turret_smoke.mjs` | every AMC turret fires (56) with the retry rule | both | about 4 min per mode | Extend into a per-turret feature census (gizmo labels and compState after one burst), compared before/after phase 4 in CE mode. |
| `dualmode/reload_scenario.mjs` | 13 reload cases | both (some SA only) | 4-9 s each | Helpers exported: `pawnOf`, `turretOf`, `colonists`, `stackNear`, `stackCount`, `reloadEvents`, `result`, `saveAndLoad`, `telemetryCursor`, `keyText`, `defOf`, `stacksOf`, `near`, `sum`, `closeMenus`. `gizmos-present` is the pattern for command checks. |
| `dualmode/autoloader_scenario.mjs` | 12 autoloader cases | both (some SA only) | 4-9 s each | Pattern for a building plus commands. |
| `dualmode/crafting_scenario.mjs`, `fabricator_scenario.mjs` | bench bills, trader stock; fabricator cycle via AMC's bridge | both | 4-5 s each | `fabricator_scenario.mjs` is the start for fabricator personality (needs the bubbles via N2 or the bridge). |
| `dualmode/def_parity.mjs` | def names and dumps CE vs SA from a matrix report | both | seconds | Reuse for new comp/props defs; also as a CE before/after def check. |
| `dualmode/compare_reports.mjs`, `ce_regression.matrix.json`, `baseline/ce_regression.report.json` | CE load regression (121 patches, 409 ThingDefs) | CE | about 1 min | CE-invariance evidence (section 5c). |
| `dualmode/compare_scenarios.mjs`, `run_scenarios.sh`, `baseline/scenarios.jsonl` | open_top cases and 3 firing_accuracy runs against the baseline | CE | about 1-2 min | Tighten (section 5b). |
| `dualmode/phase1/2/3.matrix.json` | load matrices with pinned counts | both | about 5 min for phase 1 + 3 | Phase 4 adds its patches to the pinned counts. |
| `dualmode/broken_payload_check.mjs`, `stale_assembly_check.mjs`, `swap_check_lib.mjs` | loader refusals; `swap_check_lib.mjs` exports paths, mod lists (`CE_MODS`, `AMC_CE_MODS`), refused-load probes and `runWithChange` (apply a temporary file change, run a matrix, always undo) | CE | about 1-2 min | `runWithChange` is the pattern for a test that needs a temporary settings or def file. |
| `dualmode/ce_smoke_check.mjs`, `ce_smoke_known_failures.json`, `trader_values_check.mjs`, `ce_fragment_suppression_repro.mjs`, `check_shared_seam.sh` | gate verdicts; trader file check; TODO 35 repro; no CE names in shared code | - | seconds | `check_shared_seam.sh` stays relevant: phase 4 edits `Shared/`. |
| `dualmode/run_phase3.sh` | the gate (9 steps) | both | about 25 min | Phase 4 gate = this plus a feature-scenario step per mode and the stronger CE checks. |
| `DevTools/AgentBridge.md` | AMC's own HTTP bridge (port 8765: status, logs, spawn, capacitor, tick, screenshot) | both payloads | - | Only the fabricator needs it; prefer harness commands (TODO 22: the bridge is to be gated before release). |

## 5. Carried-over duties (phase 2 Outcome, "Before phase 4 edits `Shared/` for real")

### 5a. Patch order in `harmony_patches`

Today (`RimTestHarness/Source/RimTestHarness/ModCommands.cs`): for every method from `Harmony.GetAllPatchedMethods()`
it reads `Harmony.GetPatchInfo(target)` and prints one line per prefix/postfix/transpiler/finalizer whose owner
contains the filter, then sorts the lines ordinally. Each `HarmonyLib.Patch` carries `owner`, `priority`, `index`,
`before`, `after`; none is printed, and the ordinal sort hides the order in which Harmony runs them. Two consequences:
a change of priority or of patch order between AMC and CE (or among AMC's own patches) is invisible, and with the owner
filter the CE patches on the same targets are not listed at all.

Change (Harmony 3.0.0-rc.3, the 1.7 workshop build, checked by decompiling it):
- Add `order=true`: group by target and kind; within a group list patches in the order Harmony applies them, from the
  internal `HarmonyLib.PatchFunctions.GetSortedPatchMethods(MethodBase, Patch[], bool)` (reachable through
  `AccessTools`; it uses the `PatchSorter` that honours priority, `before`/`after` and registration index). Fall back to
  sorting by priority descending, then index ascending, if the method is not found, and say so in the result.
- Line format: `owner|kind|Target::Method(params)|Patch::Method|prio=<n>|idx=<n>|pos=<k>/<count>|before=<..>|after=<..>`.
- Add `targetsOf=<owner>`: list every patch, of every owner, on each method that `<owner>` patches, so AMC's position
  relative to CE's patches on shared targets is compared too.
- Keep the old output as the default so the pinned counts in the matrices do not change.
Evidence use: record `harmony_patches targetsOf=AbsolutelyMoreCannons order=true` in CE mode on `testing` before
phase 4, store it under `DevTools/dualmode/baseline/`, and compare in the gate; a difference must be listed as
intended in the plan. `index` changes when patch registration order changes (a new patch added earlier), so compare
`pos` and the neighbours, and report `idx` for information only.

### 5b. A meaningful `firing_accuracy` comparison

Today `compare_scenarios.mjs` passes when the mean of 3 new runs is within `max(1.0, baseline max - min)` of the
mean of 3 baseline runs. The values are about 0.1 (along) and 0.0 (cross), so a shift ten times larger than any seen
still passes.

Data: every recorded CE run of this check on byte-identical CE payloads: the 3 baseline runs, 20 valid runs from seven
earlier gate and task runs of 2026-12-04/05, and 4 valid runs from today's probe (27 valid runs; one older run and
three of today's fired nothing). Per run (about 340 impacts each):

| Statistic per run | Mean of runs | SD between runs | Range |
|---|---|---|---|
| `meanAlong` | 0.090 | 0.037 | 0.04 to 0.17 |
| `meanCross` | 0.007 | 0.147 | -0.22 to 0.25 |
| `sdAlong` (spread) | 0.631 | 0.083 | 0.50 to 0.80 |

For `meanAlong` the run-to-run SD (0.037) matches independent impacts (per-impact SD about 0.6 over about 340 impacts
gives 0.033). For `meanCross` it is about five times larger: each run has its own sideways offset (cause not
investigated; a per-game random state or the turret's cell are candidates), so the run, not the impact, is the unit,
and pooling impacts across runs would understate the noise.

Proposed rule: a fixed baseline of m = 24 runs recorded in CE mode on `testing` before phase 4 (on the current game
build; about 2 minutes), and n new runs per gate; fail when `|mean(new) - mean(base)| > 3 * s * sqrt(1/n + 1/m)`, with
s the baseline's SD between runs, applied to `meanAlong`, `meanCross` and `sdAlong`. Three checks at 3 SD give about a
1% chance of a false failure per gate run. Bounds and cost (s from the table, m = 24):

| n new runs | bound along | bound cross | bound spread | shift found 80% of the time (along / cross / spread) | gate time (4-5 s per run) |
|---|---|---|---|---|---|
| 3 (today's count) | 0.069 | 0.27 | 0.15 | 0.088 / 0.35 / 0.20 | about 15 s |
| 6 | 0.051 | 0.20 | 0.11 | 0.066 / 0.26 / 0.15 | about 30 s |
| 10 | 0.042 | 0.17 | 0.094 | 0.054 / 0.21 / 0.12 | about 50 s |
| 20 | 0.034 | 0.13 | 0.075 | 0.044 / 0.17 / 0.10 | about 100 s |

Recommendation: n = 10 (about 35 s more than today) with the 24-run baseline: an along bias of 0.05 cells, a sideways
bias of 0.2 cells or a 20% change in spread is caught, against a tolerance of 1.0 today. Prerequisites: the script's
gunner must be capable of violence (use `spawnGunner`; today 3 of 7 runs fired nothing, consistent with TODO 5) and
the script should also print `sdCross`. The game build is part of the baseline (record `Version.txt` with it). This
check covers one indirect gun at one range; it is evidence for the accuracy path, not for barrel or targeting code.

### 5c. Evidence that replaces byte-identity for "CE mode behaves exactly as before"

Once phase 4 edits `Shared/`, the CE payload changes, so the claim must rest on behaviour and on a bounded code diff.
Using what exists, plus N1 and N7:

1. **Bounded code diff (static, no game).** Decompile the CE payload of `testing` (before) and of the branch (after)
   with `ilspycmd` per type; list the types and methods whose decompiled text differs; the gate fails if a changed
   member is not in the phase 4 plan's list of intended CE-side changes. This replaces "byte-identical" with "only the
   listed members changed".
2. **Patch list and order** (N7) in CE mode, compared with the recorded baseline.
3. **Load regression** (exists): `ce_regression.matrix.json` + `compare_reports.mjs` (121 patches, 409 ThingDefs,
   no new errors), with the count updated only if the plan says so.
4. **Def dumps** (exists): `def_dump` of every AMC ThingDef (turrets, guns, projectiles, ammo) in CE mode recorded
   before phase 4 and compared after (phase 4 should not change XML; any difference must be intended).
5. **Per-turret smoke in CE mode** (exists, gate step 7) plus a **feature census**: for each of the 56 turrets in a CE
   game, the command list (`gizmos`: type, label, disabled) at spawn and the compState scalars (N1 for the arrays) after
   one burst, recorded before phase 4 and compared after. About 3-4 minutes, cheaper without firing.
6. **Scenario comparisons**: the tightened firing accuracy (5b), open-top cases (as today, flaky cases tolerated), the
   phase 3 CE scenario cases (gate step 8).
7. **The phase 4 feature scenarios themselves in CE mode**, run once on `testing` before the edits to record each
   case's CE outcome; afterwards the CE outcome must be the same.

## 6. Compat mods

| Mod | Installed | packageId | 1.7 build | AMC looks for it by | Probe today |
|---|---|---|---|---|---|
| Muzzle Flash | yes, Workshop 2917732219 | `IssacZhuang.MuzzleFlash` | yes (`1.7/Assemblies`, net10.0, Harmony 2.3.3 bundled) | XML: mod name "Muzzle Flash" (`Patches/Muzzle Flash.xml`, `PatchOperationFindMod`); code: type `MuzzleFlash.Patch.HarmonyPatch_Verb` / `MuzzleFlash.MuzzleFlashUtility` (`Shared/AMCSettings.cs`, `Shared/HarmonyPatches.cs`) | Loads headless with AMC in SA; no new error; AMC's gate patches apply; firing works |
| Save Our Ship 2 | yes, Workshop 1909914131 | `kentington.saveourship2` | **no** (supports up to 1.6; no `v1.7` in its `LoadFolders.xml`); needs Vehicle Framework (installed, 1.7) | XML only: mod name "Save Our Ship 2" or packageId (`Patches/SaveOurShip2.xml`); no code in `Shared/` mentions SOS2 | On 1.7 the game loads its 1.6 folder; `SaveOurShip2.Setup`'s static constructor throws a Harmony patching error; AMC's place worker is added |

`grep` of `Shared/` for `ModsConfig`, `IsActive`, `PackageId`, `MuzzleFlash`, `SOS2`, `SaveOurShip` finds only the
Muzzle Flash type checks above (and an unrelated `ModsConfig.BiotechActive` in the nuclear manager); the compat is
otherwise in the two root `Patches/` files, which load in both modes.

What can be tested: Muzzle Flash fully at the state level (props on defs, AMC's two patches, the gate's log lines with
`logMuzzleFlashMod`, no errors while firing in both modes; it should join the load matrix as a case per mode). SOS2:
only that AMC's patch applies and adds the place worker, and that AMC loads without new AMC errors next to it; placing
a turret on a ship hull cannot be tested until SOS2 ships a 1.7 build. Without either mod installed, the load matrices
already prove the patches are inert.

## 7. Live probe record

Time used: about 30 minutes of game time over five launches, all headless, savedata in a scratch folder (never in
either repository), each game quit and confirmed gone. Helpers came from `DevTools/dualmode/standalone_fire.mjs`
(`client`, `freshGame`, `spawnGunner`, `logCursor`, `newErrors`, `fire`, `withRetries`). Every case started from a fresh
quicktest game (`freshGame`: dev mode, unlimited power, storyteller off, non-colonists destroyed). Placement: a clear
cell near the map centre (`find_cell clearRadius 8..4`), the turret spawned for the player with power, hostile
Drifters 15-24 cells east holding still (`order_job Wait`).

Launches (from `RimTestHarness/runner`):

```
node runner.js launch --mods=ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness --port=18640 --savedata=<scratch>/sa --extra=-AmcStandalone
node runner.js launch --mods=ludeon.rimworld,brrainz.harmony,issaczhuang.muzzleflash,faryzal2020.amcce_copy,rimtestharness.harness --port=18641 --savedata=<scratch>/mf --extra=-AmcStandalone
node runner.js launch --mods=ludeon.rimworld,brrainz.harmony,smashphil.vehicleframework,kentington.saveourship2,faryzal2020.amcce_copy,rimtestharness.harness --port=18642 --savedata=<scratch>/sos --extra=-AmcStandalone --no-quicktest --wait=menu
node runner.js launch --mods=ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness --port=18643 --savedata=<scratch>/ce
node runner.js launch --mods=ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness --port=18644 --savedata=<scratch>/sa2 --extra=-AmcStandalone
```

Each reached its target in 21-24 s. Baseline errors: 1 in SA (a duplicate packageId among installed Workshop mods,
unrelated), 2 with SOS2, 426 in CE (the known texture-readback errors). AMC Harmony patches: 60 in SA (the pinned
number), 121 in CE.

Facts, with the commands that produced them:

1. **FCS gate** (`Turret_U20mmFlak38_Base`, `turret_ammo` full, no `turret_fcs`, telemetry, `tick 600`): no events at
   all, `currentTarget` null, inspect "INOPERABLE: Missing Fire Control System (FCS)". `gizmos`: "Load FCS". After
   `turret_fcs`: "FCS: Basic Fire Control System", bursts and launches follow. Same in CE.
2. **Barrel** (same turret, compState read every tick for 900 ticks while firing at four Drifters):
   `firingTicksRemaining` 8, 7, ... 1 from the first tick of each burst, `isFiringBurst` true; `recoilTicksRemaining`,
   `currentRecoilDistance`, `currentRecoilAngle`, `currentRPM`, `currentSpinFrame` 0 throughout; the per-barrel arrays
   unreadable (`System.Int32[]`). Same in CE. So the firing hook reaches the comp in SA; whether the barrel recoils
   cannot be read today.
3. **Smoke**: `cell_info` over the 9x9 cells around the turret after the first shot found one `Mote_AMC_MuzzleSmoke`
   (`MoteSmokeMuzzle`) in both modes; `CompTurretSmoker.currentBurstHeat` max 2 (SA) / 3 (CE), back to 0 within about
   300 ticks; `ticksSinceLastShot` resets on each burst.
4. **Bursts and fire modes**: SA bursts of 3 shots 24 ticks apart, about 100 ticks between bursts; CE bursts of 3, 24
   ticks apart, about 270 ticks between bursts (different warm-up/cooldown pacing; noted, not investigated).
   `burst_begin` f1 = 8 in both. `turret_fire_mode mode=SingleFire` accepted in both; bursts stayed at 3 shots in both
   (the "Burst: 3" command of `CompTurretBarrel`). Commands: SA has none for fire mode; CE lists "Auto" and "Aimed shot".
   SA magazine readout and reload commands are the kernel's (`Gizmo_MagazineStatus`, "Load rounds"); CE's are
   `GizmoAmmoStatus` and "Reload".
5. **Prioritize closest**: `gizmo_click label="Prioritize Closest"` flips `prioritizeClosestEnabled` true to false in
   both modes. SA, two runs (on / off): far target (26 cells) first, then a near one (9 cells, opposite side) spawned
   after acquisition: target sequence far, near, none in both runs; `committedTargetThingID` -1 in both;
   `currentConeHalfDegrees` 64.7 (on) vs 180 (off). Inconclusive: each target died before a switch could be judged.
6. **Vulcan** (`Turret_20mmM61Vulcan_Base`, not fired): commands "Prioritize Closest" (disabled), "RPM: 1500", "Burst:
   20" (disabled), "Preserve Ammo: ON" (disabled), "Continuous Firing: ON", all disabled ones with "Disabled while
   Continuous Firing is active."; `IsLockedBySprayDiscipline` true. Clicking "Continuous Firing" sets
   `sprayDisciplineEnabled` false, the label to OFF and enables the others; then "Preserve Ammo" sets `preserveAmmo` false.
7. **Enclosed** (`Turret_30mmBMP2_Base`, `spawnGunner` 4 cells south, `man_turret`): manned; gunner spawned at its
   cell 2 south of the turret's position, `drawPos` (66, 5.49, 112) = turret `trueCenter`; turret commands include
   "Dismount Turret" and "Set forced target"; 4 shots at a Drifter; `debug_action 'Actions\T: Damage Until Down'
   pawnId=<gunner>`: health 1.0, not downed. 0 errors.
8. **Mode swap** (`Turret_U127mmMark16_Base`, FCS, magazine 5): `gizmo_click label=Switch` ("Switch to Indirect
   Fire"): a `Turret_U127mmMark16_indirect_Base` at the cell with 5 rounds of `Ammo_127mmMark16_HE`, the old id gone,
   one `mode_swap` event, 0 errors.
9. **Cook-off** (`Turret_20mmSPzMarder_Base`, full magazine): `debug_action 'Actions\T: 5000 damage'` refused (map
   tool); `destroy_thing mode=KillFinalize`: no `Explosion` thing, no message, no log line, slag and rubble only.
10. **Nuclear** (`fire()` of `standalone_fire.mjs` with `turret=Turret_406mm2A3_indirect_Base`,
    `ammo=Ammo_406mm2A3_Nuclear`, through `withRetries`): pass on the first attempt, 1 launch, 1 ground impact at 0
    cells flown (TODO 18), then `Filth_Ash` 3093, 7510 after 600 ticks, 7630 after 2400; 88 `Fire`; no error.
11. **Settings**: `get_static type=AbsolutelyMoreCannons.TurretBarrelAnimationMod member=settings.swayReductionPercent`
    "0"; `settings.enableFabricatorBubbles` "True"; `AbsolutelyMoreCannons.AMCSettings.IsMuzzleFlashModActive` "False"
    in a game without Muzzle Flash.
12. **Muzzle Flash** (SA): `harmony_patches` shows AMC's postfix `Postfix_TryCastShot_MuzzleFlashGate` on
    `AbsolutelyMoreCannons.Standalone.Verb_LaunchProjectileCE::TryCastShot()` and prefix on
    `MuzzleFlash.MuzzleFlashUtility::SpawnMuzzleFlash(...)`; Muzzle Flash's own postfixes on `Verb.TryCastNextBurstShot`
    and `PawnRenderUtility.DrawEquipmentAiming`; log "[AMC] Patched MuzzleFlashUtility.SpawnMuzzleFlash to prevent
    ghost flashes on aborted turret bursts."; `def_dump Turret_20mmFlak38_Weapon` has `MuzzleFlash.MuzzleFlashProps`
    (`MF_StandardMuzzleFalsh`, size 1.5). Auto Flak 38: 7 launches, 7 impacts, 0 errors.
13. **SOS2** (to menu): error "Error in static constructor of SaveOurShip2.Setup ... Patching exception in method
    System.Void RimWorld.WeatherDecider::StartNextWeather()"; `mod_info` shows it loaded from its `1.6` folder;
    `def_dump Turret_20mmFlak38_Base` `placeWorkers` contains `SaveOurShip2.PlaceWorker_OnShipHull` (the list also shows
    `PlaceWorker_TurretTop` and `PlaceWorker_ShowTurretRadius` twice; not investigated).
14. **CE firing accuracy timing**: 7 runs of `DevTools/firing_accuracy.mjs --turret=Turret_152mmMsta_indirect_Base
    --range=60 --ticks=6000` took 4-5 s each; 4 fired (333-360 shots), 3 fired nothing (gunner on `ManTurret`, warm-up
    stuck at 2 ticks).

Not probed (time box): view transfer, impact decals, tracers and sparks, status overlay, fabricator personality,
cook-off through damage, spray discipline's and preserve ammo's effect on firing.

## 8. Questions not settled here

- The exact settings file name for a matrix `files` entry (`Config/Mod_<packageId>_TurretBarrelAnimationMod.xml` is the
  game's usual pattern; not confirmed on this install).
- Why `meanCross` varies five times more between runs than its impacts suggest (5b); it does not block the rule, but
  a cause would allow a tighter check.
- Whether the burst pacing difference between the modes (about 100 vs 270 ticks between bursts on the auto Flak 38)
  is phase 4's (barrel/burst code) or phase 5's (aim and warm-up model); the feature researcher's note may answer it.
- Whether AMC's "Burst: n" command is meant to override the fire mode (it does in both modes today).
