#!/usr/bin/env node
// AMC's own turret features, checked in-game through RimTestHarness in either mode (Combat Extended or AMC Standalone):
// every case asserts the same facts in both modes (CE mode is the reference; where a number differs between the modes,
// a case asserts the property, not the number).
//
//   node DevTools/test/feature_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>]
//
// Without --port the script launches a headless game of that mode (RimTestHarness's runner, quicktest, on port 18620,
// save data under --out or a temporary folder), runs the cases and quits the game; it waits while another game of this
// install is running. With --port it drives the game already running there (its backend must match --mode). Every case
// starts from the prepared `flat` range of its mode (standalone_fire.mjs rangeGame: ranges.mjs's cleared 200x200 of
// Concrete, loaded paused, dev mode, unlimited power, no storyteller, the range's colonists drafted where they stand;
// build the ranges first with `node DevTools/test/ranges.mjs --mode=<mode>`), and puts its things at fixed cells
// of it: a turret at RANGE_SPOT (30 west, 60 south of the range's centre) with its target straight north, a second
// thing at the other SPOTS below. Exceptions, each said in its case: swap-rotation stays on a fresh quicktest game
// (docs/TODO.md 99), muzzle-edge's map-edge runs clear a patch of their range's map edge for themselves, and settings
// launches games of its own. Hostile targets are Drifters
// of the Pirate faction held on their cells by the harness's pawn_hold (no ranged attack, no walking off); gunners are
// colonists spawned by spawnGunner. "No new errors" means no error logged after the case's setup.
//
// Cases:
//   barrel         Turret_U20mmFlak38_Base (unmanned, FCS loaded) fires one burst at a held hostile 15 cells away:
//                  sampled every tick from the burst's start to its burst_complete, CompTurretBarrel's firing counter
//                  (firingTicksRemaining) was above 0 and some entry of barrelRecoilTicksRemaining was above 0; the
//                  target is then removed and 120 ticks later the firing counter and every recoil entry are 0.
//                  Turret_20mmM61Vulcan_Base (manned, a rotary gun) fires one burst the same way: currentRPM, read once
//                  before the burst, rose above that value during the burst and is 0 again within 900 ticks of
//                  burst_complete. No new errors.
//   smoke          Turret_U20mmFlak38_Base fires one burst (as barrel): things_near the muzzle (3 cells from the turret's
//                  centre towards the target, the def's muzzleOffset; radius 8, the puffs drift) finds at least one
//                  Mote_AMC_MuzzleSmoke during the burst or the 30 ticks after it, and CompTurretSmoker's
//                  currentBurstHeat rose above its value before the burst. No new errors.
//   smoke-limit    Each turret's limit of smoke packages (the smoke of one shot), one every
//                  SmokePackageThrottle.IntervalTicks ticks for its muzzle smoke and the same for its shockwave smoke.
//                  Turret_20mmM61Vulcan_Base (a rotary gun, both kinds of smoke) fires one burst, ticked one tick at a
//                  time: CompTurretSmoker counted its shots and let through exactly the muzzle packages and the
//                  shockwave packages the rule gives for the ticks the shots came on (fewer than the shots when they
//                  come faster than the interval), never more than the shots. Turret_U20mmFlak38_Base (muzzle smoke
//                  only) fires one burst: its muzzle packages are the rule's too (every shot, when its shots are an
//                  interval or more apart) and it spawns no shockwave package. Whether a gun is held back is a fact
//                  (its rhythm is tuning). No new errors.
//   enclosed       Turret_30mmBMP2_Base, a closed enclosed turret (CompEnclosedTurret without seatOffset), manned by a
//                  colonist: the gunner's draw position is the turret's true centre; damage_thing Bullet 20 (armour
//                  penetration 2: no apparel deflects it) on the gunner deals him less damage (totalDamageDealt) than the same
//                  call deals a colonist standing outside, who is the same seeded colonist every run (with the def's
//                  bulletProtection 1: nothing, the damage absorbed); ignite_thing on the gunner leaves him not burning
//                  (the colonist outside does catch fire: the control); the turret shows "Dismount Turret"; the gunner still
//                  mans it. No new errors.
//   view-transfer  Turret_127mmSKC34_Base (CompTurretViewTransfer; its 3x3 footprint blocks sight, fillPercent 2),
//                  twice, each on a newly loaded flat range and the same layout (its walls are the case's own, spawned
//                  around the gunner; the walls range's lines do not stand where it needs them): the turret faces north, its gunner stands on his
//                  interaction cell just south of the footprint, walled in on his other six sides, a held hostile 15
//                  cells north of the turret's centre: in sight of the centre (through the turret's own footprint), not
//                  of the gunner. The turret's prioritize-closest is switched off in both runs (with it on, Combat
//                  Extended's turret picks targets through AMC's own finder, which does not ask the gunner). With the
//                  comp working the turret acquires the hostile and launches at it within 1500 ticks; with the comp's
//                  two switches (transferViewOrigin, ignoreSelfOcclusion: the def's comp properties, put back afterwards)
//                  off, no target and no launch in 600 ticks. (No turret without the comp has a footprint that blocks
//                  sight; on a see-through turret the gunner sees what the centre sees, so a walled-in gunner cannot be
//                  told apart from the centre there.) The gunner stays on his cell. No new errors.
//   fcs-gate       Turret_U20mmFlak38_Base (CompTurretFCS) with a full magazine and no FCS item, a held hostile in
//                  range: no target and no launch in 600 ticks; after turret_fcs it launches at the hostile within 1500
//                  ticks. No new errors.
//   fcs-cooldown   Turret_U127mmMark16_Base (unmanned, needs an FCS; one shot per burst, a 198-tick cooldown), a held
//                  hostile 15 cells away (replaced at its cell whenever a shell kills or downs it). With AMC_FCS_Basic,
//                  then AMC_FCS_Spacer, then AMC_FCS_Advanced installed (turret_fcs replace), 5 intervals each from a
//                  burst_complete of the turret to its next burst_begin (event ticks), and burstCooldownTicksLeft read
//                  straight after each burst_complete. The median cooldown read with Spacer over Basic's is 0.75 +-
//                  0.02, Advanced's 0.90 +- 0.02 (rounding only); the median interval with Spacer is shorter than with
//                  Basic by at least 0.20 x Basic's median cooldown read. The interval ratio is recorded, not asserted:
//                  the interval also holds the warm-up, which the FCS's aim-time bonus shortens too (0.95 Basic, 0.50
//                  Spacer), and without CE a random warm-up and up to 14 ticks of target scan, so its ratio sits near
//                  0.70 and scatters, and it would not isolate the cooldown bonus. No new errors.
//   fcs-no-range   Turret_U20mmFlak38_Base with AMC_FCS_Spacer (whose range bonus was 1.25), ammo, on a clear line;
//                  a held hostile at 1.15 x the gun's range is forced as the turret's current target (an unmanned
//                  turret cannot hold a forced target: every 15 ticks, the game paused, currentTargetInt is set to it and the warm-up to
//                  1 tick, so the next tick begins a burst at it) for 600 ticks: no burst at it begins (no
//                  burst_complete) and nothing is launched at it. Control: a held hostile at 0.9 x range on the same
//                  line is fired at within 1500 ticks. No new errors.
//   fcs-text       Turret_U127mmMark16_Base with AMC_FCS_Spacer: its inspect string shows the FCS block with the line
//                  "Burst cooldown: -25%" and no line containing "Range". With the Spacer def's cooldownMultiplier set
//                  to 1.2 (set_member through the comp's ActiveStats) the line is "Burst cooldown: +20%"; at 1.0 there
//                  is no cooldown line; the value is put back afterwards and checked. No new errors.
//   cook-off       Turret_U20mmFlak38_Base (CompTurretAmmoCookOff), full magazine, no FCS (it does not fire), a held
//                  colonist next to it. The cook-off chance is made certain: the def's comp properties get
//                  cookOffChanceMultiplier 1e6 (the chance of any damage kind is clamped to 1), put back afterwards through a second, empty
//                  turret of the same def far away (the first may be gone by then). damage_thing Bomb 10 leaves the
//                  turret above its hitPointsPercentThreshold: nothing happens (magazine full, the colonist unhurt);
//                  a second Bomb hit takes it to just under the threshold (never a lethal hit): the comp starts its
//                  90-180-tick burning wick (no explosion in the first 60 ticks, no round left in the magazine), then the
//                  explosion: the colonist is hurt (or killed) and the turret is destroyed exactly when the def's
//                  destroyTurretOnCookOff says so. The same again with destroyTurretOnCookOff set to false: the turret
//                  stays standing, its magazine is 0 and the comp's cookedOff flag is true. A third run saves 1-2 seconds
//                  into the wick and loads: the wick survives the load and the turret still explodes. No new errors.
//   decals         Turret_75mmPak40_Base (manned) shells the ground cell 15 cells north of it on the range's Concrete
//                  (checked not water or marsh, where the decal patch makes none) with Ammo_75mmPAK40_HE, whose shell carries
//                  ImpactGroundDecalExtension; its one-round magazine is refilled after each impact. For each of 3
//                  shell impacts MapComponent_ImpactDecalManager's activeDecals grew by exactly one and its newest
//                  entry lies in the impact's cell. No new errors.
//   nuclear        Turret_406mm2A3_indirect_Base (manned) fires Ammo_406mm2A3_Nuclear at the cell 60 cells east of the
//                  range's centre, from 108 cells west of it (beyond the minimum range of 100), both on the range's
//                  Concrete. Before the shot a wooden floor is laid 30 cells around the target (the thermal flash
//                  lights only cells that can burn, a few hundred picked at random, and Concrete cannot: TODO 49);
//                  it is cleared again once the fires are counted.
//                  MapComponent_NuclearDetonationManager holds no event before the order and 1 active event once the
//                  shell has landed; within its first 600 ticks Filth_Ash is seen within 55 cells of the cell, Fire
//                  within 95 (the thermal radius) and Fire on the wooden floor (the largest counts over samples
//                  10 ticks apart; the counts differ between the modes, so only their presence is asserted); the event
//                  list is empty again within 19500 ticks (the def's fallout lasts 120 + 18000). No new errors.
//   overlay        Turret_U20mmFlak38_Base, powered, empty magazine, no FCS item: TurretStatusOverlayDrawer's private
//                  ShouldShowNoFcs and ShouldShowNoAmmo (called through read_object) are true; after turret_fcs
//                  ShouldShowNoFcs is false; with a full magazine ShouldShowNoAmmo is false. Turret_U57mmDeacon_Base
//                  (per-turret accuracy overrides), with "Show Accuracy Override Info" on (the default): its inspect
//                  text holds the "AMC Accuracy Overrides" line in both modes (without CE the overrides act through the
//                  kernel's accuracy model since phase 5 Task 10; docs/TODO.md 45). No new errors.
//   fabricator-bubbles
//                  AMC_AmmoFabricator, powered: 310 ticks after it spawns (its first-tick "power restored" bubble and
//                  the 300-tick cooldown after it are over) its thought timer (CompFabricatorThoughts.nextThoughtTicks)
//                  is set to 5; 60 ticks later MapComponent_FabricatorBubbles holds a bubble anchored to it created
//                  after the cut. The same for one spawned without power (unlimited power off while it spawns, so it
//                  never sees a power change): no bubble, and its timer fired (it re-armed above 5). No new errors.
//   settings       (launches its own games; never through --port) game A, in its own savedata folder: the mod's
//                  settings file is written through ModSettings.Write(), then swayReductionPercent 37,
//                  recoilReductionPercent 41, spreadReductionPercent 23, showAccuracyOverrideInspect false (the
//                  accuracy rows, shown in both modes since phase 5 Task 10), the field of logTurretBarrel true and
//                  enableFabricatorBubbles false are set and written again; the file is the
//                  one Config/Mod_*_TurretBarrelAnimationMod.xml inside that folder and holds the six values. A
//                  relaunch (a one-case matrix through swap_check_lib.mjs's runWithChange, whose savedata holds the
//                  file game A wrote; no error beyond its control's, the same mods launched without the file) reads the
//                  six values as set, puts the defaults back and writes them; the undo
//                  puts game A's file back to its defaults. The settings file of a game run without a savedata
//                  folder (the owner's) has the same hash before and after. No new errors in game A.
//   swap-carry     Mode swap (turret_mode_swap: AMC's TrySwapMode). Turret_127mmMark16_Base, manned, a held hostile
//                  as its forced target, 17 rounds of Ammo_127mmMark16_APHE (not the default ammo); its unmanned twin
//                  Turret_U127mmMark16_Base with an FCS item and 23 rounds of the same (no mode-swap turret is both
//                  manned and takes an FCS item). Both are swapped: the replacement is the comp's alternateDef at the
//                  same cell and the old one is destroyed; on the tick of the swap the magazine count, the current
//                  ammo, the forced target (manned) and the same FCS item (unmanned) are on the replacements (both
//                  magazines checked part-full before the swap: above 0, below the magazine size); within
//                  600 ticks the gunner mans the new turret (ManTurret on it); a mode_swap event names each
//                  replacement. No new errors.
//   swap-rotation  Turret_U127mmMark16_Base, powered, idle, the game paused from the start (so the top cannot turn
//                  between setting and reading it); its top set to 123 degrees (NonSnapTurretRot and the top's
//                  CurRotation): 3 ticks after the swap the replacement's NonSnapTurretRot is within 1 degree of it.
//                  Without CE also on the tick of the swap (with CE recorded). No new errors. On a fresh quicktest game,
//                  not a range: every load of a range gives its new things the same thing ids, and with CE AMC's
//                  traverse state per thing id (Shared/TurretTrackingUtility traverseStates, a static never cleared)
//                  outlives the game, so a turret of an earlier case with the same id (cook-off's, for one) set this
//                  turret's rotation back to that state's within 3 ticks (equalAfter3Ticks false, CE, 2026-12-06;
//                  docs/TODO.md 99). A fresh game's thing ids differ from case to case.
//   swap-cooldown  Turret_U127mmMark16_Base fires one burst at a held hostile (as barrel); the hostile is removed and
//                  10 ticks later, in the burst cooldown, the turret is swapped: without CE the replacement's
//                  burstCooldownTicksLeft is the old one's (within 1 tick); with CE recorded. No new errors.
//   swap-empty-away
//                  Turret_U127mmMark16_Base with an empty magazine is swapped while its map is not the player's home
//                  (Map.IsPlayerHome, the test both turrets use for the free first magazine, is made false through
//                  the map parent's def flag canBePlayerHome for the swap only, reached through Find.CurrentMap, not
//                  through either turret; the game is paused from the start, so no tick passes while the map is not
//                  home; put back and checked; an error while putting it back is recorded as restoreError and fails
//                  homeRestored, without hiding an error of the swap itself):
//                  without CE the replacement's magazine is 0; with CE recorded (CE gives a free magazine). No new
//                  errors.
//   sparks         CompScatteredSparks (only on Airburst_Fragment; its fleckDef, Fleck_SparkThrownFast, and chance are
//                  read from the loaded def). In both modes (phase 5 Task 14): Turret_76mmOtomelaraC_Base, manned, one
//                  round of Ammo_76mmOtomelaraC_Airburst (its shell, Bullet_76mmOtomelaraC_Airburst, bursts by its
//                  proximity fuse near a hostile and throws 20 Airburst_Fragment and 20 Fragment_Small), ordered onto a
//                  held hostile Drifter (a fresh one each shot) on the open ground cell at the end of its clear line (not
//                  water or marsh). Each run has its own telemetry; a fleck event of the fleckDef belongs to a
//                  fragment's impact event when it is on the same tick within 2 cells of it. Control first, the same
//                  shot with the loaded def's chance set to 0 (set_member; put back to the def's value and checked):
//                  the fragments impact and no fleck of the fleckDef is created at all. Then the shot as the def is:
//                  the fragments impact and at least one fleck of the fleckDef belongs to an impact. Without CE also
//                  Airburst_Fragment_Large (the same impact effects, no sparks comp) at the same ground: no fleck of
//                  the fleckDef. The fleck cap (5000 a run) is never reached. No new errors. Last, the sparks step is
//                  made to throw: every Airburst_Fragment of one more shot (with CE: of the burst, each as soon as its
//                  launch is seen; without CE: the one launched) gets its comp instance's props set to null; each still
//                  impacts and is gone afterwards, and the only error logged in that run is the comp's own "[AMC] Error
//                  throwing scattered sparks on impact", at most once (Log.ErrorOnce).
//   muzzle-origin  Each shot's launch origin (the launch event's position: the origin handed to the projectile's
//                  launch, in both modes) against the turret's centre (DrawPos), split along and across the line from
//                  the centre to the shot's intended target cell. Turret_U20mmFlak38_Base (unmanned;
//                  projectileSpawnOffset 3, one barrel) fires at a held hostile, replaced at its cell when it dies
//                  (once no shot is in flight), 2 shots: 3 +- 0.1 along, 0 +- 0.1 across. The two manned guns are
//                  ordered onto the hostile's ground cell instead (the hostile removed; preserve ammo and spray
//                  discipline off meanwhile, put back and checked): Turret_25mmSIDAM_Base (projectileSpawnOffset 1.5,
//                  barrelAmount 2, barrelSpacing 1.35, sequentialFiring; all read from the loaded def), 4 shots: 1.5
//                  +- 0.1 along, half the spacing +- 0.1 to the side, the side alternating shot by shot (steps of the
//                  spacing). The same gun again, ordered onto the ground cell on a diagonal (45 degrees: 10 cells east
//                  and 10 north of the turret's cell): the same along and aside numbers against the diagonal line, so the offset turns with the
//                  turret top, not with the building's rotation (always a cardinal). Control: Turret_106mmM40_Base,
//                  whose def has no CompTurretBarrel (the shared offset
//                  postfix needs it), 2 shots: at the centre (+- 0.1). No new errors. With CE, an attempt whose only
//                  errors are Combat Extended's suppression error (docs/TODO.md 35; a 20 mm shell that kills the held
//                  hostile) gets one recorded retry (standalone_fire.mjs withRetries, ceSuppressionRetry).
//   high-rpm-spacing
//                  Turret_30mmGAU8Avenger_Base at its highest RPM (3900: the shared TryCastShot postfix fires a second
//                  shot in some ticks) and burst size 50, ordered onto the ground cell of a removed hostile, preserve
//                  ammo and spray discipline off for the burst (put back and checked): same-tick pairs occur, never
//                  more than 2 shots a tick, every shot leaves from the barrel tip (5.5 +- 0.1 along, 0 +- 0.1
//                  across), the two shots of a tick leave speed/120 apart (the shared rule's i x speedPerTick / n
//                  for the extra shot i = 1 of n = 2), each is its own projectile, ends after its launch tick and not
//                  on the other shot. Then, still at 3900 RPM, three
//                  shots are forced into single ticks (CompTurretBarrel.shotAccumulator set to 1.95 before each tick,
//                  as above 7200 RPM): in 3 such ticks, read where each projectile stands right after the tick (no
//                  flight step yet), the second shot is pushed by speedPerTick / 3 and the third by 2 x speedPerTick / 3
//                  along (-sin r, cos r), r its shotRotation, within 0.1 cell (with CE: 0.001),
//                  the first stays at the muzzle (0 +- 0.1), never more than 3 a tick, each ends after its tick.
//   muzzle-edge    (a) At each of the four map edges, each on a newly loaded flat range: the range itself is the middle
//                  200x200 of its 250x250 map, so the case changes the range for itself: clear_area lays Concrete on a
//                  13 x 7 patch at the middle of that map edge (no roof, thing or fog left on it; R-SPEED 2a thought a
//                  range has no usable edge, but its map's edges are real map edges). Turret_30mmGAU8Avenger_Base,
//                  manned, its centre 5 cells from the edge on that open ground, ordered onto the ground cell 4 cells towards the edge (under
//                  its 5.5 offset: the barrel tip is half a cell off the map; a minimum range longer than 3 is shortened to 3 for the run and put back), preserve ammo
//                  and spray discipline off meanwhile (put back and checked), for one whole burst, then the order
//                  cleared and 60 ticks. The burst fires its full count (CompTurretBarrel's burst size). Every shot is spent and removed as with CE (CE destroys it on its first tick): its
//                  first end event is a destroy within 2 ticks of its launch, it never impacts and is gone; no impact
//                  of anything within 3 cells of the target cell; the magazine dropped by one per launch; no new
//                  error. (b) Turret_U20mmFlak38_Base with a granite wall spawned in the cell its barrel tip occupies
//                  when aimed at a held hostile 15 cells away: before the turret looks for a target, and (another
//                  load of the range) right after the burst's first shot. Both on the flat range with the case's own
//                  wall, not on the walls range: the wall must stand in exactly the tip cell, and the second run puts
//                  it up during the burst. Asserted: no new error; every shot fired with the wall
//                  standing ends; and no shot is fired while the wall stands, in both modes (with CE none fires;
//                  without CE the kernel judges the line of fire from the barrel tip since phase 5 Task 9: docs/TODO.md
//                  52). Facts (wallOutcome): shots fired with the wall standing, what they hit, the wall's hit points
//                  (in the mid-burst run a shot already in flight when the wall goes up may still hit it).
//
// Prints one JSON line per case: {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes,
// noLaunchSnapshots}; with --out also writes it to <out>/<mode>.<case>.json. Exit 0 when every case passed, 1 when one
// failed, 2 on a setup error (no game, a case unknown or not for this mode, no placement found after the retries).
// Retries are standalone_fire.mjs's withRetries: a setup error is retried (3 attempts); a case whose firing part
// launched nothing reports only that (checks {launched:false}, launches 0, a snapshot of the turret) and gets ONE more
// attempt for it, as in the phase 3 gate. A case with ceSuppressionRetry (muzzle-origin) also gets one retry for a CE-mode
// attempt whose only failure is Combat Extended's suppression error (docs/TODO.md 35), as turret_smoke.mjs does. Every
// case (this script's and those of the scripts that use runCase: targeting_scenario.mjs, modes_scenario.mjs) gets one
// retry for a CE-mode attempt whose only failed checks are no-errors checks and whose every error logged since the
// attempt began is one of Combat Extended's own known errors (standalone_fire.mjs CE_KNOWN_ERRORS: docs/TODO.md 35 and
// 91); it is printed on stderr as `RETRIED <case> <mode>: ce-known-error …` and recorded in attemptOutcomes as
// `ce-known-error: …`, the kind a gate counts per run as it counts no-launch and ce-suppression-error retries.
// A case with `freshProcess` (targeting_scenario.mjs step-throws) runs after every other case, and in a game process in
// which no kernel step error has been logged yet: when one has (an earlier attempt), runCase relaunches the game first
// (without --port; with --port that is a setup error).
//
// Exports runCase(name, {port, mode, workDir}) and CASES ({run, modes, ownGame, ceSuppressionRetry}) for a gate script; later tasks add
// cases here. Also exports its helpers, runCli(cases) (this command line over another case table) and parseArgs, which
// targeting_scenario.mjs uses. Without --port the cases that share a game run first in one game, then the ownGame cases (settings),
// each launching its own games once the shared game has quit. With --port, `all` leaves the ownGame cases out (with a
// notice on stderr), and an ownGame case named explicitly is a setup error.

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { SetupError, client, freshGame, newErrors, logCursor, spawnGunner, setup, noLaunchSnapshot, withRetries, rangeGame, placeOnRange, rangeCell, RANGE_SPOT, ceKnownErrorsIn, CE_KNOWN, outcomeKind, openLine, waitPlaying } from './standalone_fire.mjs';
import { runWithChange } from './swap_check_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUNNER = path.resolve(HERE, '../../../RimTestHarness/runner/runner.js');
const GAME_EXE = path.resolve(HERE, '../../../../RimWorld.app/Contents/MacOS/RimWorld');
const DEFAULT_PORT = 18620;

export const MODES = {
  ce: { backend: 'CE', mods: 'ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness', extra: '' },
  standalone: { backend: 'Standalone', mods: 'ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness', extra: '' },
};

const UNMANNED_FLAK = 'Turret_U20mmFlak38_Base';
const VULCAN = 'Turret_20mmM61Vulcan_Base';
const ENCLOSED = 'Turret_30mmBMP2_Base';
const VIEW_TRANSFER = 'Turret_127mmSKC34_Base';
const SMOKE_MOTE = 'Mote_AMC_MuzzleSmoke';
export const TARGET_KIND = 'Drifter';
// Long enough for every case; a hold ends by itself when the pawn is downed, killed or despawned.
export const HOLD_TICKS = 6000;
// The hostile faction of every target (a FactionDef name for spawn_pawn; the ranges' manifest says the same).
export const HOSTILE = 'Pirate';
// Where a case's things stand on a range, as offsets from its centre: SPOTS[0] is standalone_fire.mjs's RANGE_SPOT
// (setup's turret), the others are at least 40 cells from it and from each other, clear of the range's colonists
// (centre + (-1..1, -3)) and of the walls range's structures; a line 30 cells north of each stays on the range.
export const SPOTS = [RANGE_SPOT, { x: 30, z: -60 }, { x: -70, z: -60 }, { x: 70, z: -60 }, { x: -30, z: 40 }, { x: 30, z: 40 }];
export const spot = (m, i = 0) => rangeCell(m, SPOTS[i]);

// ------------------------------------------------------------------ small helpers

export const read = async (h, root, p, depth = 1) => (await h.call('read_object', { root, path: p, depth })).value;
export const compRoot = (id, type) => `comp:${id}:${type}`;
// A collection read through read_object or query_things deep: a plain array, or {count, items}.
export const listOf = (v) => (Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : []);
const maxOf = (xs) => xs.reduce((m, x) => Math.max(m, Number(x) || 0), 0);
export const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

export function caseResult(name, backend, checks, facts, errors, extra = {}) {
  return { case: name, backend, pass: Object.values(checks).every(Boolean), details: { checks, facts, errors: errors.slice(0, 5), ...extra } };
}

// The result of an attempt whose firing part launched nothing: only that, so withRetries gives it its one retry
// (outcomeOf: 0 launches and no other failed check). The snapshot shows the turret as it stood.
export async function noLaunchResult(h, name, backend, s, ticked, facts) {
  const timeline = await h.call('turret_timeline', { id: s.turretId, limit: 200 }).catch(() => null);
  const errors = await newErrors(h, s.cursor);
  const snapshot = await noLaunchSnapshot(h, s, ticked, timeline, errors);
  await h.call('telemetry_stop').catch(() => {});
  return { case: name, backend, pass: false, details: { checks: { launched: false }, launches: 0, facts, errors: errors.slice(0, 5), noLaunchSnapshot: snapshot } };
}

// Launches aimed at the target pawn by the turret or its gunner (target_id is the pawn's id).
async function gunLaunches(h, s) {
  const ev = (await h.call('events', { type: 'launch', limit: 5000 })).events;
  return ev.filter((e) => (e.other_id === s.turretId || (s.gunner != null && e.other_id === s.gunner)) && e.target_id === s.target);
}
export const turretEvents = async (h, type, id) => (await h.call('events', { type, id, limit: 500 })).events;

// A clear cell (clearRadius around it) anywhere on a quicktest map, near the centre first; at least `apart` cells from
// every cell in `avoid`. The search radius is wide: a quicktest map may have no clear area within 20 cells of a seed.
// For the cases that stay on a fresh quicktest game (swap-rotation).
export async function clearCell(h, { clearRadius = 4, avoid = [], apart = 12 } = {}) {
  const st = await h.call('status');
  for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3]]) {
    const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 50, clearRadius }).catch(() => null);
    if (c && avoid.every((a) => Math.max(Math.abs(a.x - c.x), Math.abs(a.z - c.z)) >= apart)) return c;
  }
  throw new SetupError(`no clear cell (clear radius ${clearRadius})`);
}

// Cells on the straight line between two cells, both ends excluded.
export function lineCells(a, b) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z));
  const out = [];
  for (let i = 1; i < n; i++) out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / n), z: Math.round(a.z + ((b.z - a.z) * i) / n) });
  return out;
}

// A cell nothing stands on that sight passes over: standable, not roofed or fogged, no building, rock or tree.
export async function openCell(h, c) {
  const ci = await h.call('cell_info', c).catch(() => null);
  return !!ci && ci.standable && !ci.roofed && !ci.fogged && !ci.things.some((t) => /^(Building|Mineable)$/.test(t.cls) || /Tree/.test(t.def || ''));
}

export async function spawnHeldHostile(h, at, faction = HOSTILE) {
  const pawn = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction, x: at.x, z: at.z });
  const held = await h.call('pawn_hold', { id: pawn.id, ticks: HOLD_TICKS });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${pawn.id}: ${JSON.stringify(held)}`);
  return pawn;
}

export async function startTelemetry(h, name) {
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `feature_scenario-${name}-${Date.now()}` });
}

// ------------------------------------------------------------------ one burst, sampled

const BURST_LIMIT = 1500;

/**
 * Ticks a set-up turret (standalone_fire setup) until its first burst_complete: 5 ticks a step until the burst begins
 * (a burst_begin event of the turret, or a launch at the target), then one tick a step, calling `sample(tick)` after
 * every step from then on (the tick it began on included). Returns {began, completeTick, ticked, launches}.
 */
async function oneBurst(h, s, sample) {
  let ticked = 0;
  let began = false;
  let completeTick = null;
  while (ticked < BURST_LIMIT) {
    const step = began ? 1 : 5;
    await h.tick(step);
    ticked += step;
    if (!began) began = (await turretEvents(h, 'burst_begin', s.turretId)).length > 0 || (await gunLaunches(h, s)).length > 0;
    if (!began) continue;
    await sample(ticked);
    const done = await turretEvents(h, 'burst_complete', s.turretId);
    if (done.length) { completeTick = done[0].tick; break; }
  }
  return { began, completeTick, ticked, launches: (await gunLaunches(h, s)).length };
}

// The target is removed after the burst so that the turret has nothing left to shoot at.
async function removeTarget(h, s) {
  const t = await h.thing(s.target).catch(() => null);
  if (t && t.spawned !== false) await h.call('destroy_thing', { id: s.target }).catch(() => {});
}

// ------------------------------------------------------------------ barrel

async function barrelFlak(h, mode) {
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const root = compRoot(s.turretId, 'CompTurretBarrel');
  const samples = [];
  const b = await oneBurst(h, s, async (tick) => {
    samples.push({ tick, firing: await read(h, root, 'firingTicksRemaining'), recoil: listOf(await read(h, root, 'barrelRecoilTicksRemaining')) });
  });
  if (b.launches === 0) return { s, noLaunch: b };
  await removeTarget(h, s);
  await h.tick(120);
  const after = { firing: await read(h, root, 'firingTicksRemaining'), recoil: listOf(await read(h, root, 'barrelRecoilTicksRemaining')) };
  return {
    s,
    facts: {
      turret: UNMANNED_FLAK,
      launches: b.launches,
      burstCompleteTick: b.completeTick,
      samples: samples.length,
      firingMax: maxOf(samples.map((x) => x.firing)),
      recoilMax: maxOf(samples.flatMap((x) => x.recoil)),
      recoilEntries: samples[0]?.recoil.length ?? 0,
      firingSeries: samples.slice(0, 40).map((x) => x.firing),
      recoilSeries: samples.slice(0, 40).map((x) => x.recoil.join('/')),
      after120: after,
    },
  };
}

async function barrelVulcan(h, mode) {
  const s = await setup(h, VULCAN, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const root = compRoot(s.turretId, 'CompTurretBarrel');
  const rpm0 = await read(h, root, 'currentRPM');
  const rpm = [];
  const b = await oneBurst(h, s, async () => { rpm.push(await read(h, root, 'currentRPM')); });
  if (b.launches === 0) return { s, noLaunch: b };
  await removeTarget(h, s);
  let rpmAfter = null;
  let ticksToZero = null;
  for (let t = 0; t <= 900; t += 15) {
    if (t > 0) await h.tick(15);
    rpmAfter = await read(h, root, 'currentRPM');
    if (rpmAfter === 0) { ticksToZero = t; break; }
  }
  return {
    s,
    facts: {
      turret: VULCAN,
      launches: b.launches,
      burstCompleteTick: b.completeTick,
      samples: rpm.length,
      rpmBefore: rpm0,
      rpmMax: maxOf(rpm),
      rpmSeries: rpm.filter((_, i) => i % 5 === 0).slice(0, 40).map((x) => Math.round(x)),
      rpmAfter,
      ticksToZeroAfterBurst: ticksToZero,
    },
  };
}

async function barrel({ port, mode }) {
  const h = client(port);
  const flak = await barrelFlak(h, mode);
  if (flak.noLaunch) return noLaunchResult(h, 'barrel', (await h.call('status')).backend, flak.s, flak.noLaunch.ticked, { turret: UNMANNED_FLAK });
  const flakErrors = await newErrors(h, flak.s.cursor);
  const vulcan = await barrelVulcan(h, mode);
  if (vulcan.noLaunch) return noLaunchResult(h, 'barrel', (await h.call('status')).backend, vulcan.s, vulcan.noLaunch.ticked, { turret: VULCAN, flak: flak.facts });
  const vulcanErrors = await newErrors(h, vulcan.s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const f = flak.facts;
  const v = vulcan.facts;
  const checks = {
    flakBurstCompleted: f.burstCompleteTick !== null,
    flakFiringDuringBurst: f.firingMax > 0,
    flakRecoilDuringBurst: f.recoilMax > 0,
    flakFiringZeroAfter120: f.after120.firing === 0,
    flakRecoilZeroAfter120: f.after120.recoil.length > 0 && f.after120.recoil.every((x) => x === 0),
    vulcanBurstCompleted: v.burstCompleteTick !== null,
    vulcanRpmRose: v.rpmMax > v.rpmBefore,
    vulcanRpmBackToZero: v.ticksToZeroAfterBurst !== null,
    noErrors: flakErrors.length === 0 && vulcanErrors.length === 0,
  };
  return caseResult('barrel', flak.s.backend, checks, { flak: f, vulcan: v }, [...flakErrors, ...vulcanErrors], { launches: f.launches + v.launches });
}

// ------------------------------------------------------------------ smoke

// The def's muzzleOffset is (0, 0, 3): 3 cells from the centre along the barrel.
const MUZZLE_OFFSET = 3;
const MOTE_RADIUS = 8;

async function smoke({ port, mode }) {
  const h = client(port);
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const root = compRoot(s.turretId, 'CompTurretSmoker');
  const heat0 = await read(h, root, 'currentBurstHeat');
  const tq = await h.thing(s.turretId, true);
  const target = await h.thing(s.target);
  const c = tq.trueCenter;
  const len = Math.hypot(target.x + 0.5 - c.x, target.z + 0.5 - c.z) || 1;
  const muzzle = { x: c.x + ((target.x + 0.5 - c.x) * MUZZLE_OFFSET) / len, z: c.z + ((target.z + 0.5 - c.z) * MUZZLE_OFFSET) / len };
  const muzzleCell = { x: Math.floor(muzzle.x), z: Math.floor(muzzle.z) };
  let heatMax = heat0;
  const motes = new Map();
  const look = async () => {
    heatMax = Math.max(heatMax, await read(h, root, 'currentBurstHeat'));
    const r = await h.call('things_near', { x: muzzleCell.x, z: muzzleCell.z, radius: MOTE_RADIUS, def: SMOKE_MOTE });
    for (const t of r.things) if (!motes.has(t.id)) motes.set(t.id, { id: t.id, cell: t.cell, exactPosition: t.exactPosition });
  };
  const b = await oneBurst(h, s, look);
  if (b.launches === 0) return noLaunchResult(h, 'smoke', s.backend, s, b.ticked, { turret: UNMANNED_FLAK, heat0 });
  await removeTarget(h, s);
  for (let i = 0; i < 30; i += 2) { await h.tick(2); await look(); }
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const found = [...motes.values()];
  const checks = {
    burstCompleted: b.completeTick !== null,
    muzzleSmokeMote: found.length >= 1,
    heatRose: heatMax > heat0,
    noErrors: errors.length === 0,
  };
  return caseResult('smoke', s.backend, checks, {
    turret: UNMANNED_FLAK, launches: b.launches, heat0, heatMax, muzzle, motes: found.length,
    moteSample: found.slice(0, 5).map((m) => ({ ...m, fromMuzzle: m.exactPosition ? +Math.hypot(m.exactPosition.x - muzzle.x, m.exactPosition.z - muzzle.z).toFixed(2) : null })),
  }, errors, { launches: b.launches });
}

// ------------------------------------------------------------------ smoke-limit

// The packages the rule lets through for shots counted on these ticks (SmokePackageThrottle.TryTake, one kind).
function packagesByTheRule(shotTicks, interval) {
  let due = null;
  let packages = 0;
  for (const { tick, shots } of shotTicks) {
    for (let i = 0; i < shots; i++) {
      if (due !== null && tick < due) continue;
      due = (due === null ? tick : Math.max(due, tick - (interval - 1))) + interval;
      packages++;
    }
  }
  return packages;
}

// One burst of `def`, ticked one tick at a time from the start with the smoker's shot counter read after every tick:
// the ticks on which shots were counted, and the shots and packages of the burst.
async function smokeLimitRun(h, mode, def) {
  const s = await setup(h, def, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const root = compRoot(s.turretId, 'CompTurretSmoker');
  const counters = async () => ({
    shots: Number(await read(h, root, 'shotsSeen')),
    muzzle: Number(await read(h, root, 'muzzlePackages')),
    shockwave: Number(await read(h, root, 'shockwavePackages')),
  });
  const on = async (field) => String(await read(h, root, `props.${field}`)).toLowerCase() === 'true';
  const props = { muzzle: await on('muzzleEnabled'), shockwave: await on('shockwaveEnabled') };
  const c0 = await counters();
  const shotTicks = [];
  let last = c0.shots;
  let ticked = 0;
  let complete = false;
  while (ticked < BURST_LIMIT && !complete) {
    await h.tick(1);
    ticked++;
    const now = Number(await read(h, root, 'shotsSeen'));
    if (now > last) shotTicks.push({ tick: ticked, shots: now - last });
    last = now;
    if (shotTicks.length) complete = (await turretEvents(h, 'burst_complete', s.turretId)).length > 0;
  }
  const c1 = await counters();
  await removeTarget(h, s);
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const gaps = shotTicks.slice(1).map((x, i) => x.tick - shotTicks[i].tick);
  return {
    s, errors, props, ticked, complete, shotTicks,
    shots: c1.shots - c0.shots, muzzle: c1.muzzle - c0.muzzle, shockwave: c1.shockwave - c0.shockwave,
    minGap: gaps.length ? Math.min(...gaps) : null,
    mostShotsInATick: shotTicks.length ? Math.max(...shotTicks.map((x) => x.shots)) : 0,
  };
}

async function smokeLimit({ port, mode }) {
  const h = client(port);
  const interval = Number((await h.call('get_static', { type: 'AbsolutelyMoreCannons.SmokePackageThrottle', member: 'IntervalTicks' })).value);
  const v = await smokeLimitRun(h, mode, VULCAN);
  if (v.shots === 0) return noLaunchResult(h, 'smoke-limit', v.s.backend, v.s, v.ticked, { turret: VULCAN });
  const f = await smokeLimitRun(h, mode, UNMANNED_FLAK);
  if (f.shots === 0) return noLaunchResult(h, 'smoke-limit', f.s.backend, f.s, f.ticked, { turret: UNMANNED_FLAK });
  const errors = [...v.errors, ...f.errors];
  const rule = (r) => packagesByTheRule(r.shotTicks, interval);
  const checks = {
    intervalKnown: Number.isFinite(interval) && interval > 0,
    vulcanBurstCompleted: v.complete,
    vulcanHasBothKinds: v.props.muzzle && v.props.shockwave,
    vulcanMuzzleSmoke: v.muzzle > 0,
    vulcanShockwaveSmoke: v.shockwave > 0,
    // The packages let through are the rule's for the ticks the shots came on: fewer than the shots for a gun that
    // fires faster than the interval, one for every shot otherwise (which of the two a gun is, is its tuning: a fact).
    vulcanMuzzleAsTheRule: v.muzzle === rule(v),
    vulcanShockwaveAsTheRule: v.shockwave === rule(v),
    vulcanNeverMoreThanShots: v.muzzle <= v.shots && v.shockwave <= v.shots,
    flakBurstCompleted: f.complete,
    flakMuzzleSmoke: f.muzzle > 0,
    flakMuzzleAsTheRule: f.muzzle === rule(f),
    flakNoShockwaveSmoke: f.props.shockwave || f.shockwave === 0,
    noErrors: errors.length === 0,
  };
  const facts = (r, turret) => ({ turret, shots: r.shots, muzzlePackages: r.muzzle, shockwavePackages: r.shockwave, packagesByTheRule: rule(r), heldBack: rule(r) < r.shots, minTicksBetweenShots: r.minGap, mostShotsInATick: r.mostShotsInATick, smokeKinds: r.props, shotTicks: r.shotTicks.slice(0, 40) });
  return caseResult('smoke-limit', v.s.backend, checks, { intervalTicks: interval, vulcan: facts(v, VULCAN), flak38: facts(f, UNMANNED_FLAK) }, errors, { launches: v.shots + f.shots });
}

// ------------------------------------------------------------------ enclosed

const BULLET = 20;
// Armour penetration of both hits: above any apparel's armour, so no hit is deflected.
const BULLET_PENETRATION = 2;
// The colonist outside: spawn_pawn's seed, so the same colonist (body, health conditions, apparel) stands there every run.
// 4605 has no health condition and wears no armour in either mode (Standalone: a shirt and pants; CE: the same and a
// backpack). The seed does not fix where the hit lands: damage_thing picks the body part with the game's running random
// state, so a nose or a heart can still be hit (docs/TODO.md 46).
const OUTSIDE_SEED = 4605;

async function enclosed({ port, mode }) {
  const h = client(port);
  const range = await rangeGame(h, mode);
  const status = await h.call('status');
  const c = spot(range);
  const turret = await h.call('spawn_thing', { defName: ENCLOSED, x: c.x, z: c.z, faction: 'player', power: true });
  const gunner = await spawnGunner(h, { x: c.x, z: c.z - 4 });
  const m = await h.call('man_turret', { id: turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${ENCLOSED}: ${JSON.stringify(m)}`);
  const outside = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: c.x + 5, z: c.z, seed: OUTSIDE_SEED });
  await h.call('pawn_hold', { id: outside.id, ticks: HOLD_TICKS });
  const cursor = await logCursor(h);
  const root = compRoot(turret.id, 'CompEnclosedTurret');
  const props = {
    hasSeat: await read(h, root, 'props.HasSeat'),
    bulletProtection: await read(h, root, 'props.bulletProtection'),
    flameProtection: await read(h, root, 'props.flameProtection'),
    centerPawnPosition: await read(h, root, 'props.centerPawnPosition'),
  };
  const tq = await h.thing(turret.id, true);
  const gq = await h.thing(gunner.id, true);
  // Both hits pierce any armour (armorPenetration BULLET_PENETRATION): a random colonist's apparel deflected a plain
  // Bullet 20 in 5 of 30 colonists (Task 8 fix round 1), which left the outside colonist unhurt.
  const dGunner = await h.call('damage_thing', { id: gunner.id, def: 'Bullet', amount: BULLET, armorPenetration: BULLET_PENETRATION });
  // The colonist outside is set on fire before his hit, not after: the hit kills him now and then (a heart or head hit,
  // about 1 in 20; where it lands is not the seed's), and a dead pawn is no longer spawned for ignite_thing (TODO 46).
  const fireOutside = await h.call('ignite_thing', { id: outside.id });
  const dOutside = await h.call('damage_thing', { id: outside.id, def: 'Bullet', amount: BULLET, armorPenetration: BULLET_PENETRATION });
  const fireGunner = await h.call('ignite_thing', { id: gunner.id });
  await h.tick(1);
  const gAfter = await h.thing(gunner.id);
  const gizmos = (await h.call('gizmos', { id: turret.id })).gizmos.map((g) => g.label);
  const errors = await newErrors(h, cursor);
  const loss = (d) => (d.healthBefore ?? 0) - (d.healthAfter ?? 0);
  // "Hurt" is the damage the game's damage worker dealt (totalDamageDealt), not the summary health reading: that reading
  // leaves out some injuries. A Bullet 20 that destroys the nose (10 hit points) deals 10 and adds a missing-part hediff
  // whose SummaryHealthPercentImpact is 0 (a part with no tags and no child parts that does not bleed counts nothing), so
  // the reading stays 1: 5 of 160 Standalone hits in a probe (2026-12-06), and the gate's failure that day. Both health
  // readings stay in the facts.
  const dealt = (d) => d.totalDamageDealt ?? 0;
  const checks = {
    closedTurret: props.hasSeat === false,
    drawPosAtTrueCentre: !!gq.drawPos && !!tq.trueCenter && near(gq.drawPos.x, tq.trueCenter.x) && near(gq.drawPos.z, tq.trueCenter.z),
    outsideHurt: dealt(dOutside) > 0 && dOutside.deflected !== true,
    gunnerHurtLess: dealt(dGunner) < dealt(dOutside),
    // The def's reduction: with bulletProtection 1 the bullet does nothing.
    fullProtectionAbsorbs: props.bulletProtection < 1 || (loss(dGunner) === 0 && dGunner.absorbed === true),
    // ignite_thing's `how` names the path it took (TryAttachFire for a pawn), not whether a fire took.
    gunnerNoFire: fireGunner.burning === false,
    outsideCatchesFire: fireOutside.burning === true,
    dismountCommand: gizmos.includes('Dismount Turret'),
    stillManning: gAfter?.pawn?.curJob === 'ManTurret',
    noErrors: errors.length === 0,
  };
  return caseResult('enclosed', status.backend, checks, {
    turret: ENCLOSED, props, gunnerDrawPos: gq.drawPos, turretTrueCenter: tq.trueCenter,
    damageGunner: { absorbed: dGunner.absorbed, healthBefore: dGunner.healthBefore, healthAfter: dGunner.healthAfter, totalDamageDealt: dGunner.totalDamageDealt },
    damageOutside: { seed: OUTSIDE_SEED, absorbed: dOutside.absorbed, deflected: dOutside.deflected, downed: dOutside.downed, dead: dOutside.dead, healthBefore: dOutside.healthBefore, healthAfter: dOutside.healthAfter, totalDamageDealt: dOutside.totalDamageDealt },
    igniteGunner: fireGunner, igniteOutside: fireOutside, gunnerJob: gAfter?.pawn?.curJob, gizmos,
  }, errors);
}

// ------------------------------------------------------------------ view transfer

// Turret_127mmSKC34_Base: a 3x3 turret whose footprint blocks sight (fillPercent 2), with CompTurretViewTransfer. The
// layout, relative to its cell C (rotation north, footprint C±1): the gunner's interaction cell G = C + (1, -2), just
// south of the footprint; walls on G's six other neighbours outside the footprint; the hostile 15 cells north of C.
// From G nothing north can be seen (the footprint is in the way, and the walls leave no cell to lean out from); from C
// the line runs north through the footprint, which the comp's ignoreSelfOcclusion lets the turret see through.
const GUNNER_OFFSET = { x: 1, z: -2 };
const HOSTILE_OFFSET = { x: 0, z: 15 };
const WALL_OFFSETS = [{ x: 2, z: -1 }, { x: 2, z: -2 }, { x: 2, z: -3 }, { x: 1, z: -3 }, { x: 0, z: -3 }, { x: 0, z: -2 }];
const VIEW_SWITCHES = ['transferViewOrigin', 'ignoreSelfOcclusion'];
const add = (a, b) => ({ x: a.x + b.x, z: a.z + b.z });

// On the flat range: C is the case's spot, the line north to the hostile checked open (openLine; the 3x3 footprint left
// out); the walls are the case's own, spawned around the gunner: the walls range's lines do not stand where the layout
// needs them.
async function viewLayout(h, m) {
  const c = spot(m);
  await openLine(h, c, add(c, HOSTILE_OFFSET), 1);
  return { c, hostile: add(c, HOSTILE_OFFSET), gunnerCell: add(c, GUNNER_OFFSET), walls: WALL_OFFSETS.map((o) => add(c, o)) };
}

/**
 * One run: fresh game, VIEW_TRANSFER in the layout, its prioritize-closest switched off (with it on, Combat
 * Extended's turret chooses its target through AMC's own finder, which never asks the gunner what he sees), then
 * `ticks` of watching, stopping at the first launch when `stopAtLaunch`. `viewOff`: the comp's two switches are turned
 * off for the run (they are the def's comp properties, so they are put back before returning).
 */
async function viewRun(h, mode, ticks, { stopAtLaunch, viewOff }) {
  const range = await rangeGame(h, mode);
  const status = await h.call('status');
  const L = await viewLayout(h, range);
  const turret = await h.call('spawn_thing', { defName: VIEW_TRANSFER, x: L.c.x, z: L.c.z, faction: 'player', power: true, rot: 'north' });
  const gunner = await spawnGunner(h, { x: L.c.x - 3, z: L.c.z - 4 });
  const m = await h.call('man_turret', { id: turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${VIEW_TRANSFER}: ${JSON.stringify(m)}`);
  const g0 = await h.thing(gunner.id);
  if (g0.x !== L.gunnerCell.x || g0.z !== L.gunnerCell.z) throw new SetupError(`${VIEW_TRANSFER}: gunner mans from (${g0.x},${g0.z}), not the expected (${L.gunnerCell.x},${L.gunnerCell.z})`);
  for (const w of L.walls) {
    await h.call('spawn_thing', { defName: 'Wall', stuff: 'Steel', x: w.x, z: w.z }).catch((e) => { throw new SetupError(`wall at (${w.x},${w.z}): ${e.message}`); });
  }
  await h.call('turret_ammo', { id: turret.id });
  const viewRoot = compRoot(turret.id, 'CompTurretViewTransfer');
  await h.call('set_member', { root: compRoot(turret.id, 'CompTurretPrioritizeClosest'), path: 'prioritizeClosestEnabled', value: false });
  const switches = {};
  for (const k of VIEW_SWITCHES) switches[k] = await read(h, viewRoot, `props.${k}`);
  await startTelemetry(h, `view-transfer-${viewOff ? 'off' : 'on'}`);
  const cursor = await logCursor(h);
  const s = { turretId: turret.id, gunner: gunner.id, target: null, cursor, mag0: null, ammoDef: null };
  let ticked = 0;
  let targetSeenTick = null;
  let launches = [];
  let restored = null;
  try {
    if (viewOff) for (const k of VIEW_SWITCHES) await h.call('set_member', { root: viewRoot, path: `props.${k}`, value: false });
    s.target = (await spawnHeldHostile(h, L.hostile)).id;
    while (ticked < ticks) {
      await h.tick(15);
      ticked += 15;
      const t = (await h.thing(turret.id))?.turret;
      if (targetSeenTick === null && t?.currentTarget?.id === s.target) targetSeenTick = ticked;
      launches = await gunLaunches(h, s);
      if (stopAtLaunch && launches.length) break;
    }
  } finally {
    if (viewOff) {
      for (const k of VIEW_SWITCHES) await h.call('set_member', { root: viewRoot, path: `props.${k}`, value: switches[k] });
      restored = {};
      for (const k of VIEW_SWITCHES) restored[k] = await read(h, viewRoot, `props.${k}`);
    }
  }
  const g1 = await h.thing(gunner.id);
  const errors = await newErrors(h, cursor);
  return {
    s, backend: status.backend, ticked, errors,
    facts: {
      def: VIEW_TRANSFER, viewOff: !!viewOff, switches, restored, turretCell: { x: L.c.x, z: L.c.z }, gunnerCell: L.gunnerCell,
      hostileCell: L.hostile, ticked, targetSeenTick, launches: launches.length, firstLaunchTick: launches[0]?.tick ?? null,
      gunnerStayed: g1?.x === L.gunnerCell.x && g1?.z === L.gunnerCell.z, gunnerJob: g1?.pawn?.curJob,
    },
  };
}

async function viewTransfer({ port, mode }) {
  const h = client(port);
  const on = await viewRun(h, mode, 1500, { stopAtLaunch: true, viewOff: false });
  await h.call('telemetry_stop').catch(() => {});
  if (on.facts.launches === 0) return noLaunchResult(h, 'view-transfer', on.backend, on.s, on.ticked, { withViewTransfer: on.facts });
  const off = await viewRun(h, mode, 600, { stopAtLaunch: false, viewOff: true });
  await h.call('telemetry_stop').catch(() => {});
  const a = on.facts;
  const b = off.facts;
  const checks = {
    switchesOnByDef: VIEW_SWITCHES.every((k) => a.switches[k] === true),
    withViewTransferAcquires: a.targetSeenTick !== null,
    withViewTransferLaunches: a.launches >= 1,
    withViewTransferGunnerStayed: a.gunnerStayed,
    withoutNoTarget: b.targetSeenTick === null,
    withoutNoLaunch: b.launches === 0,
    withoutGunnerStayed: b.gunnerStayed,
    switchesRestored: VIEW_SWITCHES.every((k) => b.restored?.[k] === b.switches[k]),
    noErrors: on.errors.length === 0 && off.errors.length === 0,
  };
  return caseResult('view-transfer', on.backend, checks, { withViewTransfer: a, withoutViewTransfer: b }, [...on.errors, ...off.errors], { launches: a.launches });
}

// ------------------------------------------------------------------ FCS requirement

async function fcsGate({ port, mode }) {
  const h = client(port);
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, fcs: false, holdTicks: HOLD_TICKS, range: { mode } });
  const fcsRoot = compRoot(s.turretId, 'CompTurretFCS');
  const hasFcsBefore = await read(h, fcsRoot, 'HasFCS');
  let targetSeen = false;
  let ticked = 0;
  while (ticked < 600) {
    await h.tick(15);
    ticked += 15;
    if ((await h.thing(s.turretId))?.turret?.currentTarget) targetSeen = true;
  }
  const launchesWithout = (await gunLaunches(h, s)).length;
  const inspect = ((await h.thing(s.turretId, true)).inspect || '').split('\n').filter((l) => /FCS|Fire Control/i.test(l));
  await h.call('turret_fcs', { id: s.turretId });
  const hasFcsAfter = await read(h, fcsRoot, 'HasFCS');
  const loadedAt = (await h.call('status')).ticksGame;
  let after = [];
  let ticksAfter = 0;
  while (ticksAfter < 1500 && after.length === 0) {
    await h.tick(15);
    ticksAfter += 15;
    after = (await gunLaunches(h, s)).filter((e) => e.tick >= loadedAt);
  }
  const facts = { turret: UNMANNED_FLAK, hasFcsBefore, hasFcsAfter, targetSeenWithout: targetSeen, launchesWithout, inspectWithout: inspect, ticksToLaunchAfterFcs: after.length ? after[0].tick - loadedAt : null };
  if (launchesWithout === 0 && after.length === 0 && !targetSeen) return noLaunchResult(h, 'fcs-gate', s.backend, s, ticked + ticksAfter, facts);
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    noFcsAtStart: hasFcsBefore === false,
    noTargetWithoutFcs: !targetSeen,
    noLaunchWithoutFcs: launchesWithout === 0,
    fcsLoaded: hasFcsAfter === true,
    launchesWithFcs: after.length >= 1,
    noErrors: errors.length === 0,
  };
  return caseResult('fcs-gate', s.backend, checks, facts, errors, { launches: launchesWithout + after.length });
}

// ------------------------------------------------------------------ FCS bonuses: burst cooldown, no range bonus

const FCS_BASIC = 'AMC_FCS_Basic';
const FCS_ADVANCED = 'AMC_FCS_Advanced';
const FCS_SPACER = 'AMC_FCS_Spacer';
// One shot per burst and a 3.3 s (198-tick) cooldown: the pause between bursts is long against the parts of it the
// FCS does not touch (vanilla's 15-tick target scan without CE, any warm-up).
const COOLDOWN_TURRET = 'Turret_U127mmMark16_Base';
const COOLDOWN_INTERVALS = 5;
const COOLDOWN_LIMIT = 6000;
// Checked every few ticks between bursts: a target the last shell killed or downed is replaced long before the
// cooldown ends.
const TARGET_CHECK_EVERY = 3;
const median = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null;
};

// Replaces the held hostile when it is dead, downed or gone (the 127 mm shell kills a Drifter): fires near its cell
// are put out first (a pawn spawned into one burns), then a new one is spawned and held at the cell, or next to it
// when that fails.
const COOLDOWN_AMMO = 'Ammo_127mmMark16_APHE'; // a 1-cell blast: fewer fires than the HE shell's 3.5
async function keepTarget(h, s, cell) {
  const t = await h.thing(s.target).catch(() => null);
  if (t && t.spawned !== false && !t.pawn?.dead && !t.pawn?.downed) return false;
  if (t && t.spawned !== false) await h.call('destroy_thing', { id: s.target }).catch(() => {});
  for (const f of (await h.call('things_near', { x: cell.x, z: cell.z, radius: 4, def: 'Fire' })).things) await h.call('destroy_thing', { id: f.id }).catch(() => {});
  let last = null;
  for (const at of [cell, { x: cell.x + 1, z: cell.z }, { x: cell.x - 1, z: cell.z }, { x: cell.x, z: cell.z + 1 }, { x: cell.x, z: cell.z - 1 }]) {
    try {
      s.target = (await spawnHeldHostile(h, at)).id;
      return true;
    } catch (e) { last = e; }
  }
  throw new SetupError(`no replacement target could be held near (${cell.x},${cell.z}): ${last?.message ?? last}`);
}

/**
 * With `fcsDef` installed (replacing the one before), ticks one tick a step until COOLDOWN_INTERVALS intervals from a
 * burst_complete of the turret to its next burst_begin have been seen (event ticks), reading burstCooldownTicksLeft
 * straight after each burst_complete (after the tick it happened in). Returns {fcs, intervals, cooldowns, ticked,
 * targetsReplaced}.
 */
async function cooldownRun(h, s, fcsDef, cell) {
  const root = `thing:${s.turretId}`;
  const installed = await h.call('turret_fcs', { id: s.turretId, defName: fcsDef, replace: true });
  if (installed.fcs !== fcsDef) throw new SetupError(`turret_fcs did not install ${fcsDef}: ${JSON.stringify(installed)}`);
  let lastSeq = Math.max(0, ...(await h.call('events', { id: s.turretId, limit: 5000 })).events.map((e) => e.seq));
  // A one-shot burst begins and completes on one tick, and its burst_begin is logged after its burst_complete (the
  // burst completes inside BeginBurst). So the next burst after a burst_complete on tick t is the first burst_begin on a
  // tick after t.
  const begins = [];
  const cooldowns = [];
  const intervalsNow = () => cooldowns.map((c) => begins.find((b) => b > c.tick)).map((b, i) => (b === undefined ? null : b - cooldowns[i].tick)).filter((x) => x !== null);
  let ticked = 0;
  let targetsReplaced = 0;
  while (intervalsNow().length < COOLDOWN_INTERVALS && ticked < COOLDOWN_LIMIT) {
    await h.tick(1);
    ticked += 1;
    const ev = (await h.call('events', { since: lastSeq, id: s.turretId, limit: 500 })).events.sort((x, y) => x.seq - y.seq);
    for (const e of ev) {
      lastSeq = Math.max(lastSeq, e.seq);
      if (e.type === 'burst_begin') begins.push(e.tick);
      else if (e.type === 'burst_complete') cooldowns.push({ tick: e.tick, cooldown: await read(h, root, 'burstCooldownTicksLeft') });
    }
    if (ticked % TARGET_CHECK_EVERY === 0 && (await keepTarget(h, s, cell))) targetsReplaced += 1;
  }
  const intervals = intervalsNow().slice(0, COOLDOWN_INTERVALS);
  return { fcs: fcsDef, intervals, cooldowns: cooldowns.slice(0, COOLDOWN_INTERVALS), ticked, targetsReplaced };
}

async function fcsCooldown({ port, mode }) {
  const h = client(port);
  const s = await setup(h, COOLDOWN_TURRET, { loadAmmo: true, ammo: COOLDOWN_AMMO, fcs: false, holdTicks: HOLD_TICKS, range: { mode } });
  const t0 = await h.thing(s.target);
  const cell = { x: t0.x, z: t0.z };
  const defCooldown = (await h.call('def_dump', { defName: COOLDOWN_TURRET, type: 'ThingDef', depth: 2 })).tree?.building?.turretBurstCooldownTime ?? null;
  const runs = {};
  for (const fcs of [FCS_BASIC, FCS_SPACER, FCS_ADVANCED]) runs[fcs] = await cooldownRun(h, s, fcs, cell);
  const launches = (await h.call('events', { type: 'launch', limit: 5000 })).events.filter((e) => e.other_id === s.turretId).length;
  const facts = { turret: COOLDOWN_TURRET, defCooldownSeconds: defCooldown, runs };
  if (launches === 0) return noLaunchResult(h, 'fcs-cooldown', s.backend, s, Object.values(runs).reduce((n, r) => n + r.ticked, 0), facts);
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const interval = (fcs) => median(runs[fcs].intervals);
  const cooldown = (fcs) => median(runs[fcs].cooldowns.map((c) => c.cooldown));
  const intervalRatio = interval(FCS_SPACER) / interval(FCS_BASIC);
  facts.medianInterval = { basic: interval(FCS_BASIC), spacer: interval(FCS_SPACER), advanced: interval(FCS_ADVANCED) };
  facts.medianCooldownAtComplete = { basic: cooldown(FCS_BASIC), spacer: cooldown(FCS_SPACER), advanced: cooldown(FCS_ADVANCED) };
  facts.intervalRatioSpacerToBasic = intervalRatio;
  facts.intervalShortening = { basicMinusSpacer: interval(FCS_BASIC) - interval(FCS_SPACER), threshold: 0.2 * cooldown(FCS_BASIC) };
  facts.cooldownRatio = { spacer: cooldown(FCS_SPACER) / cooldown(FCS_BASIC), advanced: cooldown(FCS_ADVANCED) / cooldown(FCS_BASIC) };
  const checks = {
    intervalsMeasured: Object.values(runs).every((r) => r.intervals.length === COOLDOWN_INTERVALS),
    // Interval ratio recorded only (see the header): the warm-up in it is shortened by the aim-time bonus too.
    intervalShorterSpacer: interval(FCS_BASIC) - interval(FCS_SPACER) >= 0.2 * cooldown(FCS_BASIC),
    // The cooldown the turret set at burst completion, against the Basic FCS's (1.00): only rounding apart.
    cooldownRatioSpacer: Math.abs(facts.cooldownRatio.spacer - 0.75) <= 0.02,
    cooldownRatioAdvanced: Math.abs(facts.cooldownRatio.advanced - 0.9) <= 0.02,
    noErrors: errors.length === 0,
  };
  return caseResult('fcs-cooldown', s.backend, checks, facts, errors, { launches });
}

// The FCS gives no range bonus: the Spacer FCS (whose range bonus was 1.25) and a held hostile at 1.15 x the gun's
// range. An unmanned turret cannot hold a forced target (CanSetForcedTarget needs a CompMannable in either backend;
// OrderAttack also refuses a target beyond range), so the hostile is forced as the turret's current target directly:
// every 15 ticks its currentTargetInt is set to the hostile and its warm-up to 1 tick, so the next tick begins a burst
// at it (BeginBurst -> the verb's TryStartCastOn, which asks CanHitTarget).
const NO_RANGE_TURRET = UNMANNED_FLAK;
const NO_RANGE_FACTOR = 1.15;
const NO_RANGE_TICKS = 600;
const NO_RANGE_FORCE_EVERY = 15;
// The control: a held hostile within range on the same line (the turret, its FCS, ammo and line are fine).
const NO_RANGE_CONTROL_FACTOR = 0.9;
const NO_RANGE_CONTROL_LIMIT = 1500;
const NORTH = { x: 0, z: 1 };

async function fcsNoRange({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const cursor = status.logCount;
  // The gun's range, from a turret spawned once and removed (no def command shows a gun's verbs).
  const probeCell = spot(rng, 1);
  const probe = await h.call('spawn_thing', { defName: NO_RANGE_TURRET, x: probeCell.x, z: probeCell.z, faction: 'player', power: true });
  const range = Number(await read(h, `thing:${probe.id}`, 'AttackVerb.verbProps.range'));
  await h.call('destroy_thing', { id: probe.id });
  if (!(range > 0)) throw new SetupError(`${NO_RANGE_TURRET}: no range read (${range})`);
  const distance = Math.round(range * NO_RANGE_FACTOR);
  // The spot, its line north on the clear range (the range's 200 cells hold it: 60 south of the centre, up to 99 north).
  const c = spot(rng);
  const d = NORTH;
  if (c.z + distance > rng.origin.z + rng.size - 5) throw new SetupError(`fcs-no-range: a ${distance}-cell line north of (${c.x},${c.z}) leaves the range`);
  // The whole line, the control's cell on it included, is open (openLine; the 3x3 footprint left out).
  await openLine(h, c, { x: c.x + d.x * distance, z: c.z + d.z * distance }, 1);
  const turret = await h.call('spawn_thing', { defName: NO_RANGE_TURRET, x: c.x, z: c.z, faction: 'player', power: true });
  await h.call('turret_ammo', { id: turret.id });
  const installed = await h.call('turret_fcs', { id: turret.id, defName: FCS_SPACER });
  if (installed.fcs !== FCS_SPACER) throw new SetupError(`turret_fcs did not install ${FCS_SPACER}: ${JSON.stringify(installed)}`);
  await startTelemetry(h, 'fcs-no-range');
  const far = await spawnHeldHostile(h, { x: c.x + d.x * distance, z: c.z + d.z * distance });
  const root = `thing:${turret.id}`;
  const launchesBy = async (since, targetId) => (await h.call('events', { type: 'launch', limit: 5000 })).events
    .filter((e) => e.other_id === turret.id && e.tick >= since && (targetId === undefined || e.target_id === targetId));
  const start = (await h.call('status')).ticksGame;
  const completesBefore = (await turretEvents(h, 'burst_complete', turret.id)).length;
  let forced = 0;
  let forcedReadBack = 0;
  const missedReadBacks = [];
  let ticked = 0;
  while (ticked < NO_RANGE_TICKS) {
    // The game runs in real time between harness calls while it is not paused (a fresh game is not; something can
    // unpause it later): the turret's own tick then drops the out-of-range target between the set and the read
    // (Task 8 fix round 1: 1 of 40 reads in each of 3 CE runs). Paused, nothing ticks but h.tick.
    await h.call('pause');
    const before = await h.call('status');
    await h.call('set_member', { root, path: 'currentTargetInt', value: `thing:${far.id}` });
    await h.call('set_member', { root, path: 'burstWarmupTicksLeft', value: 1 });
    forced += 1;
    let readErr = null;
    const got = await read(h, root, 'CurrentTarget.Thing.thingIDNumber').catch((e) => { readErr = String(e.message).slice(0, 200); return null; });
    if (got === far.id) forcedReadBack += 1;
    else {
      // What a read-back that missed saw (docs/TODO.md 53): the value, the read's error, and whether the game ticked
      // or was unpaused between the pause and the read.
      const after = await h.call('status');
      missedReadBacks.push({ i: forced, got, readErr, ticksBefore: before.ticksGame, ticksAfter: after.ticksGame, pausedBefore: before.paused, pausedAfter: after.paused });
    }
    await h.tick(NO_RANGE_FORCE_EVERY);
    ticked += NO_RANGE_FORCE_EVERY;
  }
  const farLaunches = (await launchesBy(start)).length;
  // A burst at the hostile that began (the verb accepted the target: CanHitTarget) completes even when no shot left
  // the barrel, so burst_complete counts the bursts the turret began at it.
  const farBursts = (await turretEvents(h, 'burst_complete', turret.id)).length - completesBefore;
  const farAlive = (await h.thing(far.id).catch(() => null))?.pawn?.dead === false;
  // Control: the same turret fires at a held hostile within range.
  const controlDistance = Math.round(range * NO_RANGE_CONTROL_FACTOR);
  const near0 = (await h.call('status')).ticksGame;
  const nearPawn = await spawnHeldHostile(h, { x: c.x + d.x * controlDistance, z: c.z + d.z * controlDistance });
  let controlLaunches = [];
  let controlTicks = 0;
  while (controlTicks < NO_RANGE_CONTROL_LIMIT && controlLaunches.length === 0) {
    await h.tick(15);
    controlTicks += 15;
    controlLaunches = await launchesBy(near0, nearPawn.id);
  }
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const facts = { turret: NO_RANGE_TURRET, fcs: FCS_SPACER, range, distance, ratio: distance / range, forced, forcedReadBack, missedReadBacks, farBursts, farLaunches, farAlive, controlDistance, controlTicksToLaunch: controlLaunches.length ? controlLaunches[0].tick - near0 : null };
  const checks = {
    forcedEachTime: forcedReadBack === forced,
    noBurstBeyondRange: farBursts === 0,
    noLaunchBeyondRange: farLaunches === 0,
    controlLaunches: controlLaunches.length >= 1,
    noErrors: errors.length === 0,
  };
  return caseResult('fcs-no-range', status.backend, checks, facts, errors, { launches: farLaunches + controlLaunches.length });
}

// The FCS lines of the turret's inspect string with the Spacer FCS: the burst-cooldown line, no line with "Range".
// Then the loaded def's extension (shared by every Spacer FCS, through ActiveStats) is set to 1.2 (the line is signed:
// "+20%") and to 1.0 (no cooldown line), and put back to its value in a finally, the restore checked.
const FCS_TEXT_LINE = 'Burst cooldown: -25%';
const FCS_TEXT_LONGER = { value: 1.2, line: 'Burst cooldown: +20%' };

async function fcsText({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const cursor = status.logCount;
  const c = spot(rng);
  const turret = await h.call('spawn_thing', { defName: COOLDOWN_TURRET, x: c.x, z: c.z, faction: 'player', power: true });
  const installed = await h.call('turret_fcs', { id: turret.id, defName: FCS_SPACER });
  if (installed.fcs !== FCS_SPACER) throw new SetupError(`turret_fcs did not install ${FCS_SPACER}: ${JSON.stringify(installed)}`);
  const inspectLines = async () => ((await h.thing(turret.id, true)).inspect || '').split('\n').map((l) => l.trim());
  const lines = await inspectLines();
  const statsRoot = compRoot(turret.id, 'CompTurretFCS');
  const mPath = 'ActiveStats.cooldownMultiplier';
  const before = await read(h, statsRoot, mPath);
  let longer;
  let neutral;
  let restored;
  try {
    await h.call('set_member', { root: statsRoot, path: mPath, value: FCS_TEXT_LONGER.value });
    longer = await inspectLines();
    await h.call('set_member', { root: statsRoot, path: mPath, value: 1 });
    neutral = await inspectLines();
  } finally {
    restored = (await h.call('set_member', { root: statsRoot, path: mPath, value: before })).new === before
      && (await read(h, statsRoot, mPath)) === before;
  }
  const errors = await newErrors(h, cursor);
  const checks = {
    fcsShown: lines.some((l) => l.startsWith('FCS Loaded')),
    cooldownLine: lines.includes(FCS_TEXT_LINE),
    noRangeLine: !lines.some((l) => l.includes('Range')),
    longerLineSigned: longer.includes(FCS_TEXT_LONGER.line),
    noLineAtOne: neutral.some((l) => l.startsWith('FCS Loaded')) && !neutral.some((l) => l.startsWith('Burst cooldown')),
    multiplierRestored: restored,
    noErrors: errors.length === 0,
  };
  const fcsLines = (ls) => ls.filter((l) => /FCS|cooldown/i.test(l));
  return caseResult('fcs-text', status.backend, checks, { turret: COOLDOWN_TURRET, fcs: FCS_SPACER, multiplierBefore: before, inspect: lines, at1_2: fcsLines(longer), at1_0: fcsLines(neutral) }, errors);
}

// ------------------------------------------------------------------ cook-off

// Large enough for every damage branch of CompProperties_TurretAmmoCookOff.GetCookOffChance to clamp to 1: Combat
// Extended's Bomb damage is of the Blunt armour category, so with CE a Bomb hit takes the blunt branch (base chance
// 0.0001), the kernel's vanilla Bomb the explosive branch (0.04).
const CHANCE_MULTIPLIER = 1e6;
const FIRST_HIT = 10;

/**
 * One cook-off run in a fresh game (see the case's header). `keepTurret`: the def's comp property
 * destroyTurretOnCookOff is set to false for the run (put back with the chance multiplier), so the turret stays standing
 * and its emptied magazine and the comp's cookedOff flag can be read in either mode.
 */
async function cookOffRun(h, mode, { keepTurret, saveLoad = false }) {
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const c = spot(rng);
  const turret = await h.call('spawn_thing', { defName: UNMANNED_FLAK, x: c.x, z: c.z, faction: 'player', power: true });
  // Holds the def's comp properties for putting them back: the first turret may be gone after the cook-off.
  const far = spot(rng, 1);
  const handle = await h.call('spawn_thing', { defName: UNMANNED_FLAK, x: far.x, z: far.z, faction: 'player', power: true });
  await h.call('turret_ammo', { id: turret.id });
  await h.call('turret_ammo', { id: handle.id, count: 0 });
  const ammo0 = (await h.thing(turret.id)).turret.ammo;
  // Next to the 3x3 footprint, on its east side.
  const colonist = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: c.x + 2, z: c.z });
  await h.call('pawn_hold', { id: colonist.id, ticks: HOLD_TICKS });
  const health0 = (await h.thing(colonist.id)).pawn.health;
  const cursor = await logCursor(h);
  const root = compRoot(turret.id, 'CompTurretAmmoCookOff');
  const handleRoot = compRoot(handle.id, 'CompTurretAmmoCookOff');
  const props = {
    hitPointsPercentThreshold: await read(h, root, 'props.hitPointsPercentThreshold'),
    destroyTurretOnCookOff: await read(h, root, 'props.destroyTurretOnCookOff'),
    cookOffChanceMultiplier: await read(h, root, 'props.cookOffChanceMultiplier'),
    maxExplosiveRadius: await read(h, root, 'props.maxExplosiveRadius'),
    minMagazineSize: await read(h, root, 'props.minMagazineSize'),
  };
  const maxHp = await read(h, `thing:${turret.id}`, 'MaxHitPoints');
  const bombArmorCategory = (await h.call('def_dump', { defName: 'Bomb', type: 'DamageDef' })).tree?.armorCategory ?? null;
  let first;
  let afterFirst;
  let second;
  let wick0 = null;
  let early = null;
  let load = null;
  let destroyAtStart = null;
  let restoredBeforeLoad = false;
  const restored = {};
  try {
    await h.call('set_member', { root, path: 'props.cookOffChanceMultiplier', value: CHANCE_MULTIPLIER });
    if (keepTurret) await h.call('set_member', { root, path: 'props.destroyTurretOnCookOff', value: false });
    destroyAtStart = await read(h, root, 'props.destroyTurretOnCookOff');
    // Above the threshold: nothing happens.
    first = await h.call('damage_thing', { id: turret.id, def: 'Bomb', amount: FIRST_HIT });
    await h.tick(30);
    afterFirst = {
      cookedOff: await read(h, root, 'cookedOff'),
      magCount: (await h.thing(turret.id)).turret.ammo.magCount,
      colonistHealth: (await h.thing(colonist.id))?.pawn?.health ?? null,
    };
    // Just under the threshold, far from lethal: the Bomb factor on this turret is what the first hit took per point.
    const perPoint = (first.hpBefore - first.hpAfter) / FIRST_HIT;
    if (!(perPoint > 0)) throw new SetupError(`Bomb ${FIRST_HIT} took no hit points from ${UNMANNED_FLAK}: ${JSON.stringify(first)}`);
    const goal = Math.floor(props.hitPointsPercentThreshold * maxHp) - 5;
    const amount = Math.ceil((first.hpAfter - goal) / perPoint);
    second = await h.call('damage_thing', { id: turret.id, def: 'Bomb', amount });
    wick0 = {
      left: await read(h, root, 'wickTicksLeft').catch(() => 0),
      cookedOff: await read(h, root, 'cookedOff').catch(() => false),
    };
    if (saveLoad)
    {
      // The def's properties are shared and a loaded game reads them again: put them back before saving, then let the
      // saved wick finish (the def says destroy a cooking-off turret, which this run wants).
      restored.cookOffChanceMultiplier = (await h.call('set_member', { root: handleRoot, path: 'props.cookOffChanceMultiplier', value: props.cookOffChanceMultiplier })).new;
      restoredBeforeLoad = true;
      const name = `amc_cookoff_wick_${Date.now()}`;
      await h.call('save_game', { name });
      await h.call('load_save', { name });
      await waitPlaying(h);
      await h.call('pause').catch(() => {});
      const loadedThing = await h.thing(turret.id).catch(() => null);
      const standingNow = !!loadedThing && loadedThing.spawned !== false && !loadedThing.destroyed;
      load = {
        wickLeft: standingNow ? await read(h, root, 'wickTicksLeft').catch(() => 0) : null,
        standing: standingNow,
      };
    }
  } finally {
    if (!restoredBeforeLoad)
    {
      restored.cookOffChanceMultiplier = (await h.call('set_member', { root: handleRoot, path: 'props.cookOffChanceMultiplier', value: props.cookOffChanceMultiplier })).new;
      if (keepTurret) restored.destroyTurretOnCookOff = (await h.call('set_member', { root: handleRoot, path: 'props.destroyTurretOnCookOff', value: props.destroyTurretOnCookOff })).new;
    }
  }
  // The wick must not explode for its first 90 ticks; then it explodes and destroys the turret as the def says.
  await h.tick(60);
  const earlyThing = await h.thing(turret.id).catch(() => null);
  early = {
    standing: !!earlyThing && earlyThing.spawned !== false && !earlyThing.destroyed,
    wickLeft: await read(h, root, 'wickTicksLeft').catch(() => 0),
    colonistHealth: (await h.thing(colonist.id))?.pawn?.health ?? null,
  };
  await h.tick(200);
  const tAfter = await h.thing(turret.id);
  const standing = !!tAfter && tAfter.spawned !== false && !tAfter.destroyed;
  const cookedOffAfter = standing ? await read(h, root, 'cookedOff') : null;
  const magAfter = standing ? tAfter.turret?.ammo?.magCount : null;
  const cAfter = await h.thing(colonist.id);
  const corpses = (await h.call('things_near', { x: c.x + 2, z: c.z, radius: 8, class: 'Corpse' })).things;
  const rounds = (await h.call('things_near', { x: c.x, z: c.z, radius: 6, def: ammo0.currentAmmo })).things;
  const roundCount = await Promise.all(rounds.map(async (r) => (await h.thing(r.id))?.stackCount ?? 0)).then((xs) => xs.reduce((a, b) => a + b, 0));
  const errors = await newErrors(h, cursor);
  const colonistHurt = cAfter ? (cAfter.pawn?.dead || cAfter.pawn?.health < afterFirst.colonistHealth) : corpses.length > 0;
  return {
    backend: status.backend, errors, props, maxHp, ammo0, health0, first, afterFirst, second, wick0, early, load, saveLoad, destroyAtStart, restored,
    after: { standing, cookedOff: cookedOffAfter, magCount: magAfter, roundsNearby: roundCount, colonistHurt: !!colonistHurt, colonist: cAfter ? { health: cAfter.pawn?.health, dead: cAfter.pawn?.dead, downed: cAfter.pawn?.downed } : { gone: true, corpsesNearby: corpses.length } },
    bombArmorCategory,
  };
}

const runFacts = (r) => ({
  firstHit: { amount: FIRST_HIT, hpBefore: r.first.hpBefore, hpAfter: r.first.hpAfter, destroyed: r.first.destroyed }, afterFirst: r.afterFirst,
  secondHit: { amount: r.second.amount, hpBefore: r.second.hpBefore, hpAfter: r.second.hpAfter, destroyed: r.second.destroyed, absorbed: r.second.absorbed },
  wick: { left: r.wick0?.left ?? null, cookedOff: r.wick0?.cookedOff ?? null, destroyAtStart: r.destroyAtStart, after60Ticks: r.early, afterLoad: r.load },
  afterCookOff: { ...r.after, healthAtStart: r.health0 }, restored: r.restored,
});

async function cookOff({ port, mode }) {
  const h = client(port);
  const a = await cookOffRun(h, mode, { keepTurret: false });
  const k = await cookOffRun(h, mode, { keepTurret: true });
  const s = await cookOffRun(h, mode, { keepTurret: false, saveLoad: true });
  const p = a.props;
  // Checks every run makes: the setup, the hit under the threshold cooking the magazine off, the colonist hurt.
  const runChecks = (r) => ({
    fullMagazineAtStart: r.ammo0.magCount > 0 && r.ammo0.magCount === r.ammo0.magSize,
    firstHitAboveThreshold: r.first.hpAfter / r.maxHp > p.hitPointsPercentThreshold,
    nothingAboveThreshold: r.afterFirst.cookedOff === false && r.afterFirst.magCount === r.ammo0.magCount && r.afterFirst.colonistHealth === r.health0,
    secondHitUnderThreshold: r.second.hpAfter / r.maxHp <= p.hitPointsPercentThreshold,
    secondHitNotLethal: r.second.hpAfter > 0,
    wickStarted: r.wick0?.left >= 90 && r.wick0?.cookedOff === true,
    noExplosionBeforeWick: r.saveLoad
      ? (r.load?.standing === false || r.load?.wickLeft > 0)
      : (r.early?.standing === true && r.early?.colonistHealth === r.afterFirst.colonistHealth),
    colonistHurt: r.after.colonistHurt,
    chanceRestored: r.restored.cookOffChanceMultiplier === p.cookOffChanceMultiplier,
    noErrors: r.errors.length === 0,
  });
  const checks = {
    ...runChecks(a),
    // No round of the magazine left: in the turret if it still stands, as a stack nearby if it does not.
    magazineEmptied: a.after.standing ? a.after.magCount === 0 && a.after.cookedOff === true : a.after.roundsNearby === 0,
    destroyedAsDefSays: a.after.standing === !p.destroyTurretOnCookOff,
    ...Object.fromEntries(Object.entries(runChecks(k)).map(([key, v]) => [`kept_${key}`, v])),
    kept_turretStanding: k.after.standing === true,
    kept_magazineZero: k.after.magCount === 0,
    kept_cookedOffFlag: k.after.cookedOff === true,
    kept_destroyRestored: k.restored.destroyTurretOnCookOff === p.destroyTurretOnCookOff,
    load_wickSurvives: (s.load?.standing === false || (s.load?.standing === true && s.load?.wickLeft > 0)) && s.after.standing === false,
    load_explodesAfterLoad: s.after.standing === false,
    load_noErrors: s.errors.length === 0,
  };
  return caseResult('cook-off', a.backend, checks, {
    turret: UNMANNED_FLAK, props: p, maxHp: a.maxHp, bombArmorCategory: a.bombArmorCategory,
    magazine: { magCount: a.ammo0.magCount, magSize: a.ammo0.magSize, ammo: a.ammo0.currentAmmo },
    ...runFacts(a),
    keptTurret: runFacts(k),
    loadedWick: runFacts(s),
  }, [...a.errors, ...k.errors, ...s.errors]);
}

// ------------------------------------------------------------------ shared by decals and nuclear

// The launch event's detail starts with the projectile's def name.
const launchDef = (e) => String(e.detail || '').split('|')[0];

/**
 * A manned turret of `def` loaded with `ammoDef`, placed on range `m` by standalone_fire.mjs's placeOnRange (at the
 * spot, its target cell straight north of it); the gunner, a colonist capable of violence, stands behind it. Returns
 * {turretId, gunner, cell, target}.
 */
async function mannedTurret(h, rng, def, ammoDef) {
  const p = await placeOnRange(h, rng, def, { fcs: true });
  const t = p.turret;
  const behind = p.dir.z === 0 ? { x: t.x - p.dir.x * (p.half + 2), z: t.z } : { x: t.x, z: t.z - p.dir.z * (p.half + 2) };
  const gunner = await spawnGunner(h, behind);
  const man = await h.call('man_turret', { id: t.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!man.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(man)}`);
  await h.call('turret_ammo', { id: t.id, ammoDef });
  return { turretId: t.id, gunner: gunner.id, cell: { x: t.x, z: t.z }, target: p.target };
}

// Launches of `projectileDef` by the turret or its gunner, and their impacts.
async function shellEvents(h, s, projectileDef) {
  const ev = (await h.call('events', { limit: 5000 })).events;
  const launches = ev.filter((e) => e.type === 'launch' && (e.other_id === s.turretId || e.other_id === s.gunner) && launchDef(e) === projectileDef);
  const ids = new Set(launches.map((e) => e.id));
  return { launches, impacts: ev.filter((e) => e.type === 'impact' && ids.has(e.id)) };
}

// ------------------------------------------------------------------ decals

// Turret_75mmPak40_Base, manned, one shot per burst; its HE shell carries ImpactGroundDecalExtension (soot, no crater).
const DECAL_TURRET = 'Turret_75mmPak40_Base';
const DECAL_AMMO = 'Ammo_75mmPAK40_HE';
const DECAL_SHELL = 'Bullet_75mmPAK40_HE';
const DECAL_IMPACTS = 3;
const DECAL_LIMIT = 3000;

const decalList = async (h) => listOf(await read(h, 'mapComponent:MapComponent_ImpactDecalManager', 'activeDecals', 3));
const cellOf = (v) => (v && typeof v === 'object' ? { x: Math.floor(Number(v.x)), z: Math.floor(Number(v.z)) } : null);

async function decals({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const s = await mannedTurret(h, rng, DECAL_TURRET, DECAL_AMMO);
  const ground = await h.call('cell_info', s.target);
  // The decal patch leaves water and splash terrain (marsh) bare by design: the impact must be on solid ground.
  const terrain = (await h.call('def_dump', { defName: ground.terrain, type: 'TerrainDef', depth: 1 })).tree ?? {};
  if (terrain.takeSplashes || (terrain.tags ?? []).includes('Water')) throw new SetupError(`decals: target cell (${s.target.x},${s.target.z}) is on ${ground.terrain}, where no decal is made`);
  await startTelemetry(h, 'decals');
  const cursor = await logCursor(h);
  const decals0 = (await decalList(h)).length;
  // The gunner shells the open ground cell at the end of the clear line.
  await h.call('turret_order_attack', { id: s.turretId, x: s.target.x, z: s.target.z });
  // After every new impact: the decal list's length and its newest entry.
  const steps = [];
  let seen = 0;
  let ticked = 0;
  let ev = { launches: [], impacts: [] };
  while (ticked < DECAL_LIMIT && seen < DECAL_IMPACTS) {
    await h.tick(5);
    ticked += 5;
    ev = await shellEvents(h, s, DECAL_SHELL);
    if (ev.impacts.length === seen) continue;
    const list = await decalList(h);
    for (const imp of ev.impacts.slice(seen)) steps.push({ tick: imp.tick, impactCell: { x: Math.floor(imp.x), z: Math.floor(imp.z) }, decals: list.length, newest: list.length ? cellOf(list[list.length - 1].position) : null });
    seen = ev.impacts.length;
    // The gun holds one round: a full magazine again for the next shot (no ammo lies on the map to reload from).
    await h.call('turret_ammo', { id: s.turretId, ammoDef: DECAL_AMMO });
  }
  const facts = { turret: DECAL_TURRET, ammo: DECAL_AMMO, shell: DECAL_SHELL, targetCell: s.target, terrain: ground.terrain, decals0, launches: ev.launches.length, impacts: ev.impacts.length, ticked, steps };
  if (ev.launches.length === 0) return noLaunchResult(h, 'decals', status.backend, { ...s, target: null, cursor }, ticked, facts);
  const decalsEnd = (await decalList(h)).length;
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    allImpacts: ev.impacts.length === DECAL_IMPACTS,
    // One decal per impact, each step one more than the one before it.
    onePerImpact: steps.every((x, i) => x.decals === decals0 + i + 1) && decalsEnd === decals0 + ev.impacts.length,
    atImpactCell: steps.length > 0 && steps.every((x) => x.newest && x.newest.x === x.impactCell.x && x.newest.z === x.impactCell.z),
    noErrors: errors.length === 0,
  };
  return caseResult('decals', status.backend, checks, { ...facts, decalsEnd }, errors, { launches: ev.launches.length });
}

// ------------------------------------------------------------------ nuclear

// Turret_406mm2A3_indirect_Base (12x12, manned, minimum range 100) fires its nuclear shell at a cell 60 cells east of
// the map's centre from about 108 cells west of that cell, or north or south of there (never within the minimum range).
const NUKE_TURRET = 'Turret_406mm2A3_indirect_Base';
const NUKE_AMMO = 'Ammo_406mm2A3_Nuclear';
const NUKE_SHELL = 'Bullet_406mm2A3_indirect_Nuclear';
const NUKE_OFFSET = 60;
const NUKE_DISTANCE = 108;
const NUKE_LAUNCH_LIMIT = 3000;
// The event ends after its fallout: zone4StartDelayTicks + zone4DurationTicks (the def's 120 + 18000), plus margin.
const NUKE_EVENT_LIMIT = 19500;
// Ash is counted within things_near's largest radius; fires within the def's thermal radius (zone3ThermalRadius 95),
// from the map's list of fires: they start in the thermal pulse and burn out within a few dozen ticks where little is
// flammable (sand, rock), so they are sampled every NUKE_SAMPLE ticks for NUKE_EFFECT_TICKS ticks.
const NUKE_RADIUS = 55;
const NUKE_FIRE_RADIUS = 95;
const NUKE_SAMPLE = 10;
const NUKE_EFFECT_TICKS = 600;
const nukeEvents = async (h) => listOf(await read(h, 'mapComponent:MapComponent_NuclearDetonationManager', 'activeEvents', 1)).length;
const countNear = async (h, at, def) => (await h.call('things_near', { x: at.x, z: at.z, radius: NUKE_RADIUS, def })).things.length;
const firesNear = async (h, at) => (await h.call('query_things', { defName: 'Fire', limit: 5000 })).things.filter((f) => Math.hypot(f.x - at.x, f.z - at.z) <= NUKE_FIRE_RADIUS).length;

// The thermal flash starts fires only in cells that can burn (FireUtility.TryStartFireIn: the cell's terrain
// flammability or a flammable non-pawn thing), and since 2026-12-09 it tries a few hundred cells picked at random over
// its whole radius, not every cell. The range's Concrete cannot burn (TODO 49), so the case lays a wooden floor
// NUKE_FLOOR_HALF cells around the target first: dozens of the picked cells fall on it, and the chance that none
// catches is negligible. The floor is cleared again once the fires have been counted, so they do not burn through
// the 18000 ticks the event then runs.
const NUKE_FLOOR = 'WoodPlankFloor';
const NUKE_FLOOR_HALF = 30;
const firesListNear = async (h, at) => (await h.call('query_things', { defName: 'Fire', limit: 5000 })).things.filter((f) => Math.hypot(f.x - at.x, f.z - at.z) <= NUKE_FIRE_RADIUS);
const nukeFloor = (target) => ({ x: target.x - NUKE_FLOOR_HALF, z: target.z - NUKE_FLOOR_HALF, w: 2 * NUKE_FLOOR_HALF + 1, h: 2 * NUKE_FLOOR_HALF + 1 });

async function nuclear({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  // On the flat range: the target NUKE_OFFSET cells east of its centre, the gun NUKE_DISTANCE cells west of the target
  // (beyond the minimum range), both on the clear Concrete; the wood laid around the target is what burns.
  const centre = rng.cells.centre;
  const target = rangeCell(rng, { x: NUKE_OFFSET, z: 0 });
  const site = rangeCell(rng, { x: NUKE_OFFSET - NUKE_DISTANCE, z: 0 });
  const turret = await h.call('spawn_thing', { defName: NUKE_TURRET, x: site.x, z: site.z, faction: 'player', power: true });
  const gunner = await spawnGunner(h, { x: site.x - 8, z: site.z });
  const m = await h.call('man_turret', { id: turret.id, pawnId: gunner.id, timeoutTicks: 2000 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${NUKE_TURRET}: ${JSON.stringify(m)}`);
  await h.call('turret_ammo', { id: turret.id, ammoDef: NUKE_AMMO });
  const floor = nukeFloor(target);
  await h.call('clear_area', { ...floor, terrain: NUKE_FLOOR });
  const floorLaid = (await h.call('cell_info', { x: target.x + 10, z: target.z })).terrain === NUKE_FLOOR;
  if (!floorLaid) throw new SetupError(`nuclear: no ${NUKE_FLOOR} around (${target.x},${target.z}) after clear_area`);
  const onFloor = (f) => f.x >= floor.x && f.x < floor.x + floor.w && f.z >= floor.z && f.z < floor.z + floor.h;
  await startTelemetry(h, 'nuclear');
  const cursor = await logCursor(h);
  const s = { turretId: turret.id, gunner: gunner.id, target: null, cursor };
  const before = { events: await nukeEvents(h), ash: await countNear(h, target, 'Filth_Ash'), fire: await firesNear(h, target) };
  await h.call('turret_order_attack', { id: turret.id, x: target.x, z: target.z });
  let ticked = 0;
  let ev = { launches: [], impacts: [] };
  let eventsAtStart = 0;
  while (ticked < NUKE_LAUNCH_LIMIT) {
    await h.tick(15);
    ticked += 15;
    eventsAtStart = await nukeEvents(h);
    if (eventsAtStart > 0) break;
  }
  ev = await shellEvents(h, s, NUKE_SHELL);
  const facts = { turret: NUKE_TURRET, ammo: NUKE_AMMO, mapCentre: centre, target, turretCell: site, distance: +Math.hypot(target.x - site.x, target.z - site.z).toFixed(1), before, ticksToEvent: eventsAtStart > 0 ? ticked : null, eventsAtStart, launches: ev.launches.length, impacts: ev.impacts.length };
  if (ev.launches.length === 0) return noLaunchResult(h, 'nuclear', status.backend, s, ticked, facts);
  // The blast's first effects (ash, fires) land while its waves spread; then the event runs to its end.
  const effects = [];
  for (let t = NUKE_SAMPLE; t <= NUKE_EFFECT_TICKS; t += NUKE_SAMPLE) {
    await h.tick(NUKE_SAMPLE);
    const fires = await firesListNear(h, target);
    effects.push({ t, ash: await countNear(h, target, 'Filth_Ash'), fire: fires.length, fireOnFuel: fires.filter(onFloor).length });
  }
  const peak = { ash: maxOf(effects.map((e) => e.ash)), fire: maxOf(effects.map((e) => e.fire)), fireOnFuel: maxOf(effects.map((e) => e.fireOnFuel)) };
  // The fires are counted: the floor (and what burns on it) goes, so the wait for the event's end is not a map on fire.
  await h.call('clear_area', { ...floor, terrain: 'Concrete' }).catch(() => {});
  let eventTicks = NUKE_EFFECT_TICKS;
  let eventsLeft = await nukeEvents(h);
  const t0 = Date.now();
  while (eventsLeft > 0 && eventTicks < NUKE_EVENT_LIMIT) {
    await h.tick(500);
    eventTicks += 500;
    eventsLeft = await nukeEvents(h);
  }
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const impact = ev.impacts[0] ? { x: Math.floor(ev.impacts[0].x), z: Math.floor(ev.impacts[0].z) } : null;
  const checks = {
    noEventBefore: before.events === 0,
    eventStarted: eventsAtStart === 1,
    ashNearTarget: peak.ash > 0,
    fuelPlaced: floorLaid,
    fireNearTarget: peak.fire > 0,
    // The thermal flash lights what can burn in its radius: some of the wooden floor around the target burns.
    fireOnFuel: peak.fireOnFuel > 0,
    eventCompleted: eventsLeft === 0,
    noErrors: errors.length === 0,
  };
  return caseResult('nuclear', status.backend, checks, { ...facts, fuel: { terrain: NUKE_FLOOR, ...floor }, impact, peak, effects: effects.filter((_, i) => i % 6 === 0), ticksToEventEnd: eventsLeft === 0 ? eventTicks : null, eventsLeft, eventWallSeconds: Math.round((Date.now() - t0) / 1000) }, errors, { launches: ev.launches.length });
}

// ------------------------------------------------------------------ overlay

const OVERLAY = 'AbsolutelyMoreCannons.TurretStatusOverlayDrawer';
// A turret with per-turret accuracy overrides (CompProperties_AccuracyOverride, 0.5 each): its inspect text carries
// the overrides' line while "Show Accuracy Override Info" is on, in both modes (phase 5 Task 10: they act without CE too).
const ACCURACY_TURRET = 'Turret_U57mmDeacon_Base';
const ACCURACY_LINE = 'AMC Accuracy Overrides';
const overlayCall = async (h, method, id) => (await h.call('read_object', { call: `${OVERLAY}.${method}`, arg: `thing:${id}` })).value;

async function overlay({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const c = spot(rng);
  const cursor = await logCursor(h);
  const turret = await h.call('spawn_thing', { defName: UNMANNED_FLAK, x: c.x, z: c.z, faction: 'player', power: true });
  const fcsRoot = compRoot(turret.id, 'CompTurretFCS');
  await h.call('turret_ammo', { id: turret.id, count: 0 });
  const empty = { hasFcs: await read(h, fcsRoot, 'HasFCS'), magCount: (await h.thing(turret.id)).turret.ammo.magCount, noFcs: await overlayCall(h, 'ShouldShowNoFcs', turret.id), noAmmo: await overlayCall(h, 'ShouldShowNoAmmo', turret.id) };
  await h.call('turret_fcs', { id: turret.id });
  const withFcs = { hasFcs: await read(h, fcsRoot, 'HasFCS'), noFcs: await overlayCall(h, 'ShouldShowNoFcs', turret.id) };
  await h.call('turret_ammo', { id: turret.id });
  const loaded = { magCount: (await h.thing(turret.id)).turret.ammo.magCount, noAmmo: await overlayCall(h, 'ShouldShowNoAmmo', turret.id) };
  const ac = spot(rng, 1);
  const accTurret = await h.call('spawn_thing', { defName: ACCURACY_TURRET, x: ac.x, z: ac.z, faction: 'player', power: true });
  const inspectOn = await read(h, 'static:AbsolutelyMoreCannons.TurretBarrelAnimationMod', 'settings.showAccuracyOverrideInspect');
  const inspect = (await h.thing(accTurret.id, true)).inspect || '';
  const accuracy = { turret: ACCURACY_TURRET, inspectOn, lineShown: inspect.includes(ACCURACY_LINE), lines: inspect.split('\n').filter((l) => /Accuracy|reduction/i.test(l)) };
  const errors = await newErrors(h, cursor);
  const checks = {
    noFcsWithoutFcs: empty.hasFcs === false && empty.noFcs === true,
    noFcsGoneWithFcs: withFcs.hasFcs === true && withFcs.noFcs === false,
    noAmmoWhenEmpty: empty.magCount === 0 && empty.noAmmo === true,
    noAmmoGoneWhenLoaded: loaded.magCount > 0 && loaded.noAmmo === false,
    accuracyInspectOn: accuracy.inspectOn === true,
    // The overrides act in both modes (without CE through the kernel's accuracy model): the line is shown in both.
    accuracyLineShown: accuracy.lineShown === true,
    noErrors: errors.length === 0,
  };
  return caseResult('overlay', status.backend, checks, { turret: UNMANNED_FLAK, empty, withFcs, loaded, accuracy }, errors);
}

// ------------------------------------------------------------------ fabricator bubbles

const FABRICATOR = 'AMC_AmmoFabricator';
// The wait after the thought timer is cut to a few ticks: the comp thinks when it reaches 0.
const THOUGHT_SOON = 5;
const BUBBLE_WAIT = 60;
// A powered fabricator spawned by the harness sees its power come on in its first tick and says so (an event bubble,
// "PowerRestored"); every bubble then holds the next one back for the def's eventCooldownTicks (300). The run waits
// that out before cutting the timer, so the bubble it looks for is the timed thought's.
const SETTLE_TICKS = 310;
const bubbles = async (h) => listOf(await read(h, 'mapComponent:MapComponent_FabricatorBubbles', 'activeBubbles', 3));
// A bubble's anchorThing prints as the building's public fields, thingIDNumber among them.
const bubblesOf = (list, id) => list.filter((b) => b?.anchorThing?.thingIDNumber === id);

/** Spawns a fabricator, cuts its thought timer and waits; returns the bubbles the list then holds for it. */
async function fabricatorRun(h, at, powered) {
  const fab = await h.call('spawn_thing', { defName: FABRICATOR, x: at.x, z: at.z, faction: 'player', power: powered });
  const root = compRoot(fab.id, 'CompFabricatorThoughts');
  await h.tick(SETTLE_TICKS);
  const powerOn = await read(h, compRoot(fab.id, 'CompPowerTrader'), 'PowerOn');
  const nextBefore = await read(h, root, 'nextThoughtTicks');
  const cutTick = (await h.call('status')).ticksGame;
  await h.call('set_member', { root, path: 'nextThoughtTicks', value: THOUGHT_SOON });
  await h.tick(BUBBLE_WAIT);
  const mine = bubblesOf(await bubbles(h), fab.id);
  const timed = mine.filter((b) => b.createdTick > cutTick);
  return {
    id: fab.id, powered, powerOn, cutTick, nextThoughtTicksBefore: nextBefore, nextThoughtTicksAfter: await read(h, root, 'nextThoughtTicks'),
    bubbles: mine.length, timedBubbles: timed.length, sample: mine.slice(0, 2).map((b) => ({ text: b.text, createdTick: b.createdTick, durationTicks: b.durationTicks })),
  };
}

async function fabricatorBubbles({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const c = spot(rng);
  const cursor = await logCursor(h);
  const enabled = await read(h, `static:${SETTINGS_TYPE}`, 'settings.enableFabricatorBubbles');
  const on = await fabricatorRun(h, c, true);
  await h.call('destroy_thing', { id: on.id });
  // Unpowered from the start (unlimited power off while it spawns), so it never sees a power transition either.
  let off;
  let unlimitedRestored;
  try {
    await h.call('set_debug', { field: 'unlimitedPower', value: false });
    off = await fabricatorRun(h, c, false);
  } finally {
    await h.call('set_debug', { field: 'unlimitedPower', value: true });
    unlimitedRestored = (await read(h, 'static:Verse.DebugSettings', 'unlimitedPower')) === true;
  }
  const errors = await newErrors(h, cursor);
  const checks = {
    bubblesEnabled: enabled === true,
    poweredIsOn: on.powerOn === true,
    poweredBubble: on.timedBubbles >= 1,
    unpoweredIsOff: off.powerOn === false,
    unpoweredNoBubble: off.bubbles === 0,
    // The timer fired (and re-armed past the cut value), so "no bubble" is the comp's own decision.
    unpoweredTimerFired: off.nextThoughtTicksAfter > THOUGHT_SOON,
    unlimitedPowerRestored: unlimitedRestored,
    noErrors: errors.length === 0,
  };
  return caseResult('fabricator-bubbles', status.backend, checks, { fabricator: FABRICATOR, enabled, powered: on, unpowered: off }, errors);
}

// ------------------------------------------------------------------ settings

const SETTINGS_TYPE = 'AbsolutelyMoreCannons.TurretBarrelAnimationMod';
const SETTINGS_ROOT = `static:${SETTINGS_TYPE}`;
// The game writes Config/Mod_<mod folder name>_<Mod class name>.xml; found by its ending, so the folder name is not assumed.
const SETTINGS_FILE = /^Mod_.+_TurretBarrelAnimationMod\.xml$/;
// The three accuracy reduction percents and the accuracy inspect switch (the settings rows shown in both modes since
// phase 5 Task 10), one logging flag (the field behind logTurretBarrel; the property reads false while the master
// logging switch is off) and the fabricator bubbles switch. `tag`: the element ExposeData writes it as.
const SETTINGS_CHANGES = [
  { member: 'swayReductionPercent', value: 37, tag: 'swayReductionPercent', xml: '37' },
  { member: 'recoilReductionPercent', value: 41, tag: 'recoilReductionPercent', xml: '41' },
  { member: 'spreadReductionPercent', value: 23, tag: 'spreadReductionPercent', xml: '23' },
  { member: 'showAccuracyOverrideInspect', value: false, tag: 'showAccuracyOverrideInspect', xml: 'False' },
  { member: '_logTurretBarrel', value: true, tag: 'logTurretBarrel', xml: 'True' },
  { member: 'enableFabricatorBubbles', value: false, tag: 'enableFabricatorBubbles', xml: 'False' },
];
const settingsPath = (m) => `settings.${m}`;
// The settings folder of a game run without -savedatafolder on this platform (macOS), to show the run left it alone.
const OWNER_CONFIG = process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'RimWorld', 'Config') : null;
const sha256 = (file) => (fs.existsSync(file) ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null);

/**
 * Runs in games of its own (never through --port): game A, in a fresh savedata folder, reads the settings it changes
 * (SETTINGS_CHANGES), writes them through the mod's own ModSettings.Write(), sets them, writes again and quits; then
 * runWithChange
 * (swap_check_lib.mjs) runs a one-case matrix: a new game whose savedata holds the file game A wrote, which reads the
 * values, puts the defaults back and writes them. runWithChange's undo puts game A's settings file back to the
 * defaults it wrote first, also when the run is interrupted. The owner's own settings file (OWNER_CONFIG) must have
 * the same hash before and after.
 */
async function settings({ port, mode, workDir }) {
  const savedata = path.join(workDir, `settings-${mode}`);
  const ownerFile = OWNER_CONFIG ? path.join(OWNER_CONFIG, 'Mod_AbsolutelyMoreCannonsCE_TurretBarrelAnimationMod.xml') : null;
  const ownerBefore = ownerFile ? sha256(ownerFile) : null;
  await launchGame(mode, savedata, port);
  const h = client(port);
  let a;
  try {
    const status = await h.call('status');
    const cursor = await logCursor(h);
    const config = path.join(status.saveDataFolder, 'Config');
    const defaults = {};
    for (const c of SETTINGS_CHANGES) defaults[c.member] = await read(h, SETTINGS_ROOT, settingsPath(c.member));
    await read(h, SETTINGS_ROOT, 'settings.Write()');
    const files = fs.existsSync(config) ? fs.readdirSync(config).filter((f) => SETTINGS_FILE.test(f)) : [];
    if (files.length !== 1) throw new SetupError(`settings: expected one settings file in ${config}, found ${JSON.stringify(files)}`);
    const file = path.join(config, files[0]);
    const defaultsXml = fs.readFileSync(file, 'utf8');
    for (const c of SETTINGS_CHANGES) await h.call('set_member', { root: SETTINGS_ROOT, path: settingsPath(c.member), value: c.value });
    await read(h, SETTINGS_ROOT, 'settings.Write()');
    const changedXml = fs.readFileSync(file, 'utf8');
    a = { backend: status.backend, saveDataFolder: status.saveDataFolder, file, fileName: files[0], defaults, defaultsXml, changedXml, errors: await newErrors(h, cursor) };
  } finally {
    await quitGame(savedata);
  }
  const probes = [
    ...SETTINGS_CHANGES.map((c) => ({ as: `set_${c.member}`, cmd: 'read_object', args: { root: SETTINGS_ROOT, path: settingsPath(c.member) } })),
    ...SETTINGS_CHANGES.map((c) => ({ as: `restore_${c.member}`, cmd: 'set_member', args: { root: SETTINGS_ROOT, path: settingsPath(c.member), value: a.defaults[c.member] } })),
    { as: 'write', cmd: 'read_object', args: { root: SETTINGS_ROOT, path: 'settings.Write()' } },
    ...SETTINGS_CHANGES.map((c) => ({ as: `default_${c.member}`, cmd: 'read_object', args: { root: SETTINGS_ROOT, path: settingsPath(c.member) } })),
  ];
  const expect = { unexpectedErrors: 0, probes: {} };
  for (const c of SETTINGS_CHANGES) {
    expect.probes[`set_${c.member}.value`] = c.value;
    expect.probes[`default_${c.member}.value`] = a.defaults[c.member];
  }
  const m = MODES[mode];
  // The control is the same mod list launched without the settings file: its errors (with CE, the headless texture
  // errors every launch logs) are the baseline, so any other error in the relaunch is unexpected.
  const spec = {
    controls: { [mode]: { mods: m.mods.split(','), extra: m.extra, wait: 'menu' } },
    cases: [{ name: `settings-${mode}`, mods: m.mods.split(','), extra: m.extra, wait: 'menu', baseline: mode, files: [{ path: `Config/${a.fileName}`, content: a.changedXml }], probes, expect }],
  };
  let report = null;
  const status = await runWithChange({
    name: 'feature_scenario settings',
    leftovers: [],
    recover: `nothing to recover outside ${savedata} (a test folder)`,
    // The change is the settings file game A wrote; the relaunch reads it from the matrix case's own savedata.
    apply: () => {},
    undo: () => fs.writeFileSync(a.file, a.defaultsXml),
    spec,
    onReport: (r) => { report = r; },
  });
  const r = report?.cases?.[0] ?? null;
  const pr = r?.probes ?? {};
  const ownerAfter = ownerFile ? sha256(ownerFile) : null;
  const checks = {
    fileInTestSavedata: a.file.startsWith(path.resolve(savedata) + path.sep),
    writtenAsSet: SETTINGS_CHANGES.every((c) => a.changedXml.includes(`<${c.tag}>${c.xml}</${c.tag}>`)),
    relaunchReadsThem: SETTINGS_CHANGES.every((c) => pr[`set_${c.member}`]?.value === c.value),
    defaultsRestored: SETTINGS_CHANGES.every((c) => pr[`default_${c.member}`]?.value === a.defaults[c.member]),
    relaunchMatrixPassed: status === 0 && r?.pass === true,
    testFileRestored: fs.readFileSync(a.file, 'utf8') === a.defaultsXml,
    ownerFileUntouched: ownerAfter === ownerBefore,
    noErrors: a.errors.length === 0,
  };
  return caseResult('settings', a.backend, checks, {
    fileName: a.fileName, inTestSavedata: checks.fileInTestSavedata, changes: SETTINGS_CHANGES.map(({ member, value }) => ({ member, value })), defaults: a.defaults,
    changedElements: SETTINGS_CHANGES.map((c) => (a.changedXml.match(new RegExp(`<${c.tag}>[^<]*</${c.tag}>`)) || [null])[0]),
    relaunch: SETTINGS_CHANGES.map((c) => ({ member: c.member, read: pr[`set_${c.member}`]?.value, afterRestore: pr[`default_${c.member}`]?.value })),
    matrixStatus: status, matrixFailures: r?.failures ?? null, ownerFile: ownerFile ? { existed: ownerBefore !== null, unchanged: ownerAfter === ownerBefore } : null,
  }, a.errors);
}

// ------------------------------------------------------------------ mode swap

// No mode-swap turret both is manned and takes an FCS item (every manned one lacks CompTurretFCS; the unmanned ones
// cannot hold a forced target), so swap-carry swaps one of each: the manned 127mm Mark 16 carries the magazine, the
// ammo, the forced target and the gunner; its unmanned twin the magazine, the ammo and the FCS item. Both give their
// top a traverse speed (NonSnapTurretExtension), so Combat Extended keeps their rotation in NonSnapTurretRot.
const SWAP_MANNED = 'Turret_127mmMark16_Base';
const SWAP_UNMANNED = 'Turret_U127mmMark16_Base';
// The second ammo of both sets (direct and indirect); the default is the HE shell.
const SWAP_AMMO = 'Ammo_127mmMark16_APHE';
const SWAP_MAG = 17;
const SWAP_MAG_UNMANNED = 23;
// The gunner walks to the new turret's interaction cell.
const SWAP_GUNNER_LIMIT = 600;
const SWAP_ROTATION = 123;
const SWAP_ROTATION_TICKS = 3;
const SWAP_COOLDOWN_SETTLE = 10;

const turretOf = async (h, id) => (await h.thing(id))?.turret ?? null;
const fcsItemId = async (h, id) => {
  const r = await h.call('read_object', { root: compRoot(id, 'CompTurretFCS'), path: 'LoadedFCSItem.thingIDNumber' }).catch(() => null);
  return r ? r.value : null;
};
const angleGap = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/**
 * Swaps a turret through turret_mode_swap (AMC's own TrySwapMode); no tick passes. Returns the comp's alternate def,
 * the replacement's id, def and cell, and whether the old one is destroyed. A swap without a replacement is a setup error.
 */
async function swapTurret(h, id) {
  const alternate = await read(h, compRoot(id, 'CompTurretModeSwap'), 'props.alternateDef');
  const r = await h.call('turret_mode_swap', { id });
  if (!r.replacement) throw new SetupError(`turret_mode_swap of ${id} left no turret at its cell: ${JSON.stringify(r)}`);
  return { alternate, oldDestroyed: r.oldDestroyed, newId: r.replacement.id, newDef: r.replacement.def, newCell: { x: r.replacement.x, z: r.replacement.z } };
}

// The mode_swap telemetry event of the old turret, naming the new one.
async function swapEvent(h, oldId, newId) {
  const ev = await turretEvents(h, 'mode_swap', oldId);
  return ev.some((e) => e.other_id === newId);
}

async function swapCarry({ port, mode }) {
  const h = client(port);
  // The manned turret: a gunner and a held hostile as its forced target (standalone_fire.mjs setup, telemetry open).
  const s = await setup(h, SWAP_MANNED, { loadAmmo: false, holdTicks: HOLD_TICKS, range: { mode } });
  const defaultAmmo = (await turretOf(h, s.turretId))?.ammo?.currentAmmo ?? null;
  if (defaultAmmo === SWAP_AMMO) throw new SetupError(`${SWAP_MANNED} starts with ${SWAP_AMMO}; the case needs a non-default ammo`);
  await h.call('turret_ammo', { id: s.turretId, ammoDef: SWAP_AMMO, count: SWAP_MAG });
  const cell = (await h.thing(s.turretId));
  // The unmanned twin with an FCS item.
  const u0 = spot(s.range, 1);
  const twin = await h.call('spawn_thing', { defName: SWAP_UNMANNED, x: u0.x, z: u0.z, faction: 'player', power: true });
  await h.call('turret_fcs', { id: twin.id });
  await h.call('turret_ammo', { id: twin.id, ammoDef: SWAP_AMMO, count: SWAP_MAG_UNMANNED });
  // Player choices a swap must carry (the plan's TODO 83): Burst/Single, Aimed/Snapshot, Continuous Firing and
  // Prioritize Closest.
  await h.call('turret_fire_mode', { id: s.turretId, mode: 'SingleFire', aimMode: 'Snapshot' });
  await h.call('set_member', { root: compRoot(s.turretId, 'CompTurretSprayDiscipline'), path: 'sprayDisciplineEnabled', value: false }).catch(() => null);
  await h.call('set_member', { root: compRoot(s.turretId, 'CompTurretPrioritizeClosest'), path: 'prioritizeClosestEnabled', value: false });
  const cursor = await logCursor(h);
  const tb = await turretOf(h, s.turretId);
  const ub = await turretOf(h, twin.id);
  const modeOf = async (id) => ({
    fire: await read(h, compRoot(id, 'CompFireModes'), 'CurrentFireMode').catch(() => null),
    aim: await read(h, compRoot(id, 'CompFireModes'), 'CurrentAimMode').catch(() => null),
    spray: await read(h, compRoot(id, 'CompTurretSprayDiscipline'), 'sprayDisciplineEnabled').catch(() => null),
    prioritize: await read(h, compRoot(id, 'CompTurretPrioritizeClosest'), 'prioritizeClosestEnabled').catch(() => null),
  });
  const before = {
    manned: { id: s.turretId, def: SWAP_MANNED, cell: { x: cell.x, z: cell.z }, magCount: tb.ammo?.magCount, magSize: tb.ammo?.magSize, currentAmmo: tb.ammo?.currentAmmo, forcedTarget: tb.forcedTarget?.id ?? null, gunner: s.gunner, defaultAmmo, ...(await modeOf(s.turretId)) },
    unmanned: { id: twin.id, def: SWAP_UNMANNED, cell: { x: u0.x, z: u0.z }, magCount: ub.ammo?.magCount, magSize: ub.ammo?.magSize, currentAmmo: ub.ammo?.currentAmmo, fcsItem: await fcsItemId(h, twin.id) },
  };
  const m = await swapTurret(h, s.turretId);
  const u = await swapTurret(h, twin.id);
  // Read on the tick of the swap, before the new turret can fire.
  const tn = await turretOf(h, m.newId);
  const un = await turretOf(h, u.newId);
  const after = {
    manned: { ...m, magCount: tn?.ammo?.magCount, currentAmmo: tn?.ammo?.currentAmmo, forcedTarget: tn?.forcedTarget?.id ?? null, ...(await modeOf(m.newId)) },
    unmanned: { ...u, magCount: un?.ammo?.magCount, currentAmmo: un?.ammo?.currentAmmo, fcsItem: await fcsItemId(h, u.newId) },
  };
  // The gunner is sent to man the new turret; he mans it once he stands on its interaction cell.
  let ticked = 0;
  let manned = false;
  while (ticked < SWAP_GUNNER_LIMIT && !manned) {
    await h.tick(10);
    ticked += 10;
    manned = (await read(h, compRoot(m.newId, 'CompMannable'), 'MannedNow')) === true;
  }
  const gunnerAfter = (await h.thing(s.gunner))?.pawn ?? null;
  after.manned.gunner = { mannedNow: manned, ticks: ticked, curJob: gunnerAfter?.curJob ?? null, curJobTarget: gunnerAfter?.curJobTarget?.id ?? null };
  after.manned.forcedTargetLater = (await turretOf(h, m.newId))?.forcedTarget?.id ?? null;
  after.manned.late = await modeOf(m.newId);
  const events = { manned: await swapEvent(h, s.turretId, m.newId), unmanned: await swapEvent(h, twin.id, u.newId) };
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const swapped = (b, a) => a.oldDestroyed === true && a.newDef === a.alternate && a.newCell.x === b.cell.x && a.newCell.z === b.cell.z;
  const checks = {
    setupMagazine: before.manned.magCount === SWAP_MAG && before.manned.currentAmmo === SWAP_AMMO && before.unmanned.magCount === SWAP_MAG_UNMANNED && before.unmanned.currentAmmo === SWAP_AMMO,
    // Part-full: a carried count cannot be a fresh turret's empty or full magazine.
    setupPartFull: [before.manned, before.unmanned].every((t) => t.magCount > 0 && t.magCount < t.magSize),
    setupForcedTarget: before.manned.forcedTarget === s.target,
    setupFcs: Number.isInteger(before.unmanned.fcsItem),
    mannedSwapped: swapped(before.manned, after.manned),
    unmannedSwapped: swapped(before.unmanned, after.unmanned),
    magazineCarried: after.manned.magCount === SWAP_MAG && after.unmanned.magCount === SWAP_MAG_UNMANNED,
    ammoCarried: after.manned.currentAmmo === SWAP_AMMO && after.unmanned.currentAmmo === SWAP_AMMO,
    forcedTargetCarried: after.manned.forcedTarget === s.target,
    fcsItemCarried: after.unmanned.fcsItem === before.unmanned.fcsItem,
    prioritizeCarried: after.manned.late.prioritize === before.manned.prioritize,
    fireAimCarriedWhenOffered: ['fire', 'aim'].every((k) => after.manned.late[k] === null || after.manned.late[k] === before.manned[k]),
    gunnerCarried: manned && after.manned.gunner.curJob === 'ManTurret' && after.manned.gunner.curJobTarget === m.newId,
    modeSwapEvents: events.manned && events.unmanned,
    noErrors: errors.length === 0,
  };
  return caseResult('swap-carry', s.backend, checks, { before, after, events }, errors);
}

// A fresh quicktest game, not a range (see the case's header: docs/TODO.md 99).
async function swapRotation({ port }) {
  const h = client(port);
  await freshGame(h);
  // The game arrives paused (and stays so: an idle top could turn between the set and the read, docs/TODO.md 53).
  await h.call('pause');
  const status = await h.call('status');
  const c = await clearCell(h, { clearRadius: 5 });
  const turret = await h.call('spawn_thing', { defName: SWAP_UNMANNED, x: c.x, z: c.z, faction: 'player', power: true });
  await startTelemetry(h, 'swap-rotation');
  const cursor = await logCursor(h);
  // The top's rotation: NonSnapTurretRot (Combat Extended's field for a top with a traverse speed; the kernel's
  // property over the top's CurRotation). Both are set, so the top shows it in either mode.
  const root = `thing:${turret.id}`;
  // The replies are kept: once (CE, 2026-12-06) the read-back right after them was 0 (docs/TODO.md 91).
  const setRot = await h.call('set_member', { root, path: 'NonSnapTurretRot', value: SWAP_ROTATION });
  const setTop = await h.call('set_member', { root, path: 'top.CurRotation', value: SWAP_ROTATION });
  const rotBefore = await read(h, root, 'NonSnapTurretRot');
  const setAt = { ticksGame: (await h.call('status')).ticksGame, nonSnap: { old: setRot?.old, new: setRot?.new }, top: { old: setTop?.old, new: setTop?.new } };
  const sw = await swapTurret(h, turret.id);
  const newRoot = `thing:${sw.newId}`;
  const atSwap = await read(h, newRoot, 'NonSnapTurretRot');
  await h.tick(SWAP_ROTATION_TICKS);
  const later = await read(h, newRoot, 'NonSnapTurretRot');
  const topLater = await read(h, newRoot, 'top.CurRotation');
  const event = await swapEvent(h, turret.id, sw.newId);
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    rotationSet: near(rotBefore, SWAP_ROTATION),
    swapped: sw.oldDestroyed === true && sw.newDef === sw.alternate && event,
    [`equalAfter${SWAP_ROTATION_TICKS}Ticks`]: angleGap(later, rotBefore) <= 1,
    noErrors: errors.length === 0,
  };
  // Without CE the restore must hold on the tick of the swap too (with CE it does; recorded).
  if (status.backend !== 'CE') checks.equalOnSwapTick = angleGap(atSwap, rotBefore) <= 1;
  return caseResult('swap-rotation', status.backend, checks, { turret: SWAP_UNMANNED, swap: sw, setAt, rotBefore, atSwap, [`after${SWAP_ROTATION_TICKS}Ticks`]: later, topAfter: topLater, equalOnSwapTick: angleGap(atSwap, rotBefore) <= 1 }, errors);
}

async function swapCooldown({ port, mode }) {
  const h = client(port);
  // The unmanned twin (FCS loaded, full magazine) fires one burst at a held hostile; the swap comes during the cooldown.
  const s = await setup(h, SWAP_UNMANNED, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const b = await oneBurst(h, s, async () => {});
  const facts = { turret: SWAP_UNMANNED, burst: b };
  if (b.launches === 0) return noLaunchResult(h, 'swap-cooldown', s.backend, s, b.ticked, facts);
  // The hostile is removed so that nothing starts a new warm-up; the cooldown runs on regardless.
  await removeTarget(h, s);
  await h.tick(SWAP_COOLDOWN_SETTLE);
  const root = `thing:${s.turretId}`;
  const cooldownBefore = await read(h, root, 'burstCooldownTicksLeft');
  const sw = await swapTurret(h, s.turretId);
  const cooldownAfter = await read(h, `thing:${sw.newId}`, 'burstCooldownTicksLeft');
  const initialCooldown = (await h.call('def_dump', { defName: sw.newDef, type: 'ThingDef', depth: 2 })).tree?.building?.turretInitialCooldownTime ?? null;
  const event = await swapEvent(h, s.turretId, sw.newId);
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    burstCompleted: b.completeTick !== null,
    inCooldown: cooldownBefore > 0,
    swapped: sw.oldDestroyed === true && sw.newDef === sw.alternate && event,
    noErrors: errors.length === 0,
  };
  // Asserted without CE; with CE recorded (CE carries it: its field is public).
  const carried = Math.abs(cooldownAfter - cooldownBefore) <= 1;
  if (s.backend !== 'CE') checks.cooldownCarried = carried;
  return caseResult('swap-cooldown', s.backend, checks, { ...facts, swap: sw, cooldownBefore, cooldownAfter, cooldownCarried: carried, newDefInitialCooldownSeconds: initialCooldown }, errors, { launches: b.launches });
}

async function swapEmptyAway({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  // The range arrives paused (and stays so: no tick passes while the map is not home, docs/TODO.md 53).
  await h.call('pause');
  const status = await h.call('status');
  const c = spot(rng);
  const turret = await h.call('spawn_thing', { defName: SWAP_UNMANNED, x: c.x, z: c.z, faction: 'player', power: true });
  await h.call('turret_ammo', { id: turret.id, count: 0 });
  await startTelemetry(h, 'swap-empty-away');
  const cursor = await logCursor(h);
  const root = `thing:${turret.id}`;
  // "Home" is Map.IsPlayerHome (both turrets give the free magazine when it is false on a first spawn): true while the
  // map's parent is the player's and its def canBePlayerHome. The quicktest map is the only map; for the swap it is
  // made not a home by that def flag, put back right after it (the game is paused: no tick passes in between).
  // The flag is reached through the current map (Find.CurrentMap), not through either turret: the old one is gone
  // after the swap, and a failed swap may leave no new one.
  const mapRoot = 'static:Verse.Find';
  const flag = 'CurrentMap.info.parent.def.canBePlayerHome';
  const sameMap = (await read(h, root, 'Map.uniqueID')) === (await read(h, mapRoot, 'CurrentMap.uniqueID'));
  if (!sameMap) throw new SetupError('the turret is not on the current map');
  const flagBefore = await read(h, mapRoot, flag);
  const homeBefore = await read(h, root, 'Map.IsPlayerHome');
  const magBefore = (await turretOf(h, turret.id))?.ammo?.magCount;
  let sw;
  let homeDuring;
  let magAfter;
  let flagRestored = false;
  let homeRestored = false;
  let restoreError = null;
  try {
    await h.call('set_member', { root: mapRoot, path: flag, value: false });
    homeDuring = await read(h, root, 'Map.IsPlayerHome');
    sw = await swapTurret(h, turret.id);
    magAfter = (await turretOf(h, sw.newId))?.ammo?.magCount;
  } finally {
    // An error while putting the flag back is recorded (and fails homeRestored); it must not replace an error the
    // swap itself threw, which this finally lets through.
    try {
      flagRestored = (await h.call('set_member', { root: mapRoot, path: flag, value: flagBefore })).new === flagBefore;
      homeRestored = (await read(h, mapRoot, 'CurrentMap.IsPlayerHome')) === homeBefore;
    } catch (e) {
      restoreError = String(e?.message ?? e);
    }
  }
  const magSize = (await turretOf(h, sw.newId))?.ammo?.magSize;
  const event = await swapEvent(h, turret.id, sw.newId);
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    emptyAtStart: magBefore === 0,
    homeAtStart: homeBefore === true,
    notHomeDuringSwap: homeDuring === false,
    swapped: sw.oldDestroyed === true && sw.newDef === sw.alternate && event,
    homeRestored: flagRestored && homeRestored,
    noErrors: errors.length === 0,
  };
  // Asserted without CE; with CE recorded (CE gives the free magazine, as its own turret does).
  if (status.backend !== 'CE') checks.stillEmpty = magAfter === 0;
  return caseResult('swap-empty-away', status.backend, checks, { turret: SWAP_UNMANNED, swap: sw, magBefore, magAfter, magSize, homeBefore, homeDuring, flagBefore, restoreError }, errors);
}

// ------------------------------------------------------------------ sparks

// CompScatteredSparks is on the fragments an airburst shell throws (found by sparksFragment). In both modes the fragments come from the real 76 mm airburst
// shell, Bullet_76mmOtomelaraC_Airburst (proximity fuse), fired by its manned turret with one round in the magazine at a
// held hostile (a proximity fuse does not burst over empty ground; the indirect gun's altitude-fused shell does not fly
// without CE until indirect fire is built, phase 5 Task 15). Without CE the control also launches one
// Airburst_Fragment_Large at the ground 10 cells short of the target cell: the same impact effects
// (EffectProjectileExtension, whose second entry names Fleck_SparkThrownFast too), no sparks comp.
// The fragment of the shell that carries the comp: found from the loaded defs at the start of the case (sparksFragment),
// so that renaming a fragment or giving the shell another needs no edit here.
let SPARKS_FRAGMENT = 'Airburst_Fragment';
const SPARKS_PLAIN_FRAGMENT = 'Airburst_Fragment_Large';
const SPARKS_TURRET = 'Turret_76mmOtomelaraC_Base';
const SPARKS_AMMO = 'Ammo_76mmOtomelaraC_Airburst';
const SPARKS_SHELL = 'Bullet_76mmOtomelaraC_Airburst';
const SPARKS_COMP = 'CompProperties_ScatteredSparks';
const SPARKS_DISTANCE = 10;
const SPARKS_RADIUS = 2;
const SPARKS_SHELL_LIMIT = 1500;
const SPARKS_FRAGMENT_LIMIT = 300;
const SPARKS_ERROR = /^\[AMC\] Error throwing scattered sparks on impact/;
const defName = (v) => String(v ?? '').split(':').pop();
const classIs = (x, name) => String(x?.$class ?? '').split('.').pop() === name;

// The first fragment def the airburst shell throws that has the sparks comp.
async function sparksFragment(h) {
  const comps = (await h.call('def_dump', { defName: SPARKS_SHELL, type: 'ThingDef', depth: 5 })).tree?.comps ?? [];
  const names = comps.filter((c) => classIs(c, 'CompProperties_AirburstFragments')).flatMap((c) => listOf(c.fragments).map((f) => defName(f.thingDef)));
  for (const n of names) {
    const own = (await h.call('def_dump', { defName: n, type: 'ThingDef', depth: 3 })).tree?.comps ?? [];
    if (own.some((c) => classIs(c, SPARKS_COMP))) return n;
  }
  throw new SetupError(`sparks: ${SPARKS_SHELL} throws no fragment with ${SPARKS_COMP} (it throws: ${names.join(', ') || 'none'})`);
}

// The comp's properties as loaded (def_dump of the fragment def).
async function sparksProps(h) {
  const comps = (await h.call('def_dump', { defName: SPARKS_FRAGMENT, type: 'ThingDef', depth: 3 })).tree?.comps ?? [];
  const p = comps.find((c) => classIs(c, SPARKS_COMP));
  if (!p) throw new SetupError(`${SPARKS_FRAGMENT} has no ${SPARKS_COMP}`);
  return { fleckDef: defName(p.fleckDef), chance: p.chance, count: p.count, scale: p.scale };
}

// The cell's terrain, and whether it is the open ground an impact needs: not water or marsh (splash terrain).
async function groundAt(h, c) {
  const ground = await h.call('cell_info', c);
  const terrain = (await h.call('def_dump', { defName: ground.terrain, type: 'TerrainDef', depth: 1 })).tree ?? {};
  return { terrain: ground.terrain, solid: !terrain.takeSplashes && !(terrain.tags ?? []).includes('Water') };
}

// Index of the first item of a list read through read_object that `pred` accepts.
async function indexIn(h, root, p, pred, what) {
  const i = listOf(await read(h, root, p, 2)).findIndex(pred);
  if (i < 0) throw new SetupError(`sparks: no ${what} at ${p}`);
  return i;
}

/**
 * The fragment def's sparks properties as a set_member target. With CE: from the turret's ammo comp, through the
 * airburst ammo's shell to its fragment list (the turret stands for the whole case). Without CE: through a fragment
 * launched for that alone and removed again before any tick (the def's properties are one object for every fragment).
 * Returns set(value) -> the value read back.
 */
async function sparksChanceSetter(h, { turretId, from, to }) {
  if (turretId != null) {
    const root = compRoot(turretId, 'CompAmmoUser');
    const links = 'Props.ammoSet.ammoTypes';
    const k = await indexIn(h, root, links, (l) => defName(l.ammo) === SPARKS_AMMO, SPARKS_AMMO);
    const shellComps = `${links}[${k}].projectile.comps`;
    const m = await indexIn(h, root, shellComps, (c) => classIs(c, 'CompProperties_AirburstFragments'), 'airburst fragments comp');
    const frags = `${shellComps}[${m}].fragments`;
    const f = await indexIn(h, root, frags, (x) => defName(x.thingDef) === SPARKS_FRAGMENT, SPARKS_FRAGMENT);
    const fragComps = `${frags}[${f}].thingDef.comps`;
    const n = await indexIn(h, root, fragComps, (c) => classIs(c, SPARKS_COMP), SPARKS_COMP);
    return async (value) => (await h.call('set_member', { root, path: `${fragComps}[${n}].chance`, value })).new;
  }
  return async (value) => {
    const p = await h.call('launch_projectile', { def: SPARKS_FRAGMENT, x: from.x, z: from.z, tx: to.x, tz: to.z });
    try {
      return (await h.call('set_member', { root: compRoot(p.id, 'CompScatteredSparks'), path: 'props.chance', value })).new;
    } finally {
      await h.call('destroy_thing', { id: p.id, mode: 'Vanish' });
    }
  };
}

/**
 * The phase's fragment impacts and the comp's flecks at them: a fleck of `fleckDef` belongs to an impact when it was
 * created on the impact's tick within SPARKS_RADIUS cells of the impact's position (the fragment's own position).
 */
function sparksAtImpacts(ev, fragmentDef, fleckDef) {
  const ids = new Set(ev.filter((e) => e.type === 'launch' && launchDef(e) === fragmentDef).map((e) => e.id));
  const impacts = ev.filter((e) => e.type === 'impact' && ids.has(e.id));
  const flecks = ev.filter((e) => e.type === 'fleck' && e.detail === fleckDef);
  const dist = (f, i) => Math.hypot(f.x - i.x, f.z - i.z);
  const per = impacts.map((i) => flecks.filter((f) => f.tick === i.tick && dist(f, i) <= SPARKS_RADIUS));
  const paired = new Set(per.flat());
  // For each impact with sparks, the distance to its nearest one (fragments of one shell land on the same tick, a few
  // cells apart, so a fleck may lie within the radius of more than one impact; it is counted once).
  const nearest = per.map((x, k) => (x.length ? Math.min(...x.map((f) => dist(f, impacts[k]))) : null)).filter((d) => d !== null);
  return {
    fragments: ids.size,
    impacts: impacts.length,
    flecksOfDef: flecks.length,
    pairedFlecks: paired.size,
    impactsWithSparks: per.filter((x) => x.length > 0).length,
    nearestMax: nearest.length ? +Math.max(...nearest).toFixed(3) : null,
    pairedScales: [...new Set([...paired].map((f) => +Number(f.f1).toFixed(2)))].slice(0, 8),
    capReached: ev.some((e) => e.type === 'note' && /fleck cap/i.test(String(e.detail))),
    sample: impacts.slice(0, 3).map((i) => ({ tick: i.tick, x: +i.x.toFixed(2), z: +i.z.toFixed(2) })),
  };
}

// With CE: one airburst round, fired at the ground cell; ticks until the shell has burst and every fragment it threw
// has impacted (or is gone), 30 ticks after the first fragment at least. Returns the run's events and the shell launches.
// A held hostile on the target cell, the turret ordered onto it (a fresh one each shot: the last may be dead).
async function sparksHostile(h, s) {
  if (s.hostile) await h.call('destroy_thing', { id: s.hostile }).catch(() => {});
  s.hostile = (await spawnHeldHostile(h, s.target)).id;
  await h.call('turret_order_attack', { id: s.turretId, targetId: s.hostile });
}
async function sparksShell(h, s, name) {
  await startTelemetry(h, name);
  await h.call('turret_ammo', { id: s.turretId, ammoDef: SPARKS_AMMO, count: 1 });
  await sparksHostile(h, s);
  let ticked = 0;
  let firstFragment = null;
  let ev = [];
  while (ticked < SPARKS_SHELL_LIMIT) {
    await h.tick(5);
    ticked += 5;
    ev = (await h.call('events', { limit: 5000 })).events;
    const frags = ev.filter((e) => e.type === 'launch' && launchDef(e) === SPARKS_FRAGMENT);
    if (!frags.length) continue;
    firstFragment ??= ticked;
    const ended = new Set(ev.filter((e) => e.type === 'impact' || e.type === 'destroy').map((e) => e.id));
    if (ticked - firstFragment >= 30 && frags.every((e) => ended.has(e.id))) break;
  }
  const shells = ev.filter((e) => e.type === 'launch' && launchDef(e) === SPARKS_SHELL);
  return { ev, shells: shells.length, ticked };
}

// Without CE: one projectile of `def` launched from `from` at the ground cell `to`; ticks until it has impacted.
async function sparksLaunch(h, def, from, to, name) {
  await startTelemetry(h, name);
  const p = await h.call('launch_projectile', { def, x: from.x, z: from.z, tx: to.x, tz: to.z });
  let ticked = 0;
  let ev = [];
  while (ticked < SPARKS_FRAGMENT_LIMIT) {
    await h.tick(15);
    ticked += 15;
    ev = (await h.call('events', { limit: 5000 })).events;
    if (ev.some((e) => e.type === 'impact' && e.id === p.id)) break;
  }
  return { ev, ticked };
}

// The sparks step must never stop an impact: an error in it is caught and logged once (Log.ErrorOnce), and the
// projectile's impact still runs. Each Airburst_Fragment of this run gets its sparks comp's properties set to null
// (that instance only: the comp's own field, not the def), so the comp's step throws. With CE the turret fires one more
// round and every fragment of its burst is broken this way as soon as its launch event is seen (ticking one tick at a
// time; a fragment flies about 6 ticks); without CE one fragment is launched and broken before any tick. Returns the
// broken fragments, how many of them impacted, how many are still spawned, and the run's new log errors.
async function sparksThrowRun(h, { s, from, to }) {
  await startTelemetry(h, 'sparks-throw');
  const cursor = await logCursor(h);
  const broken = [];
  const missed = [];
  const seen = new Set();
  const breakOne = async (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    const r = await h.call('set_member', { root: compRoot(id, 'CompScatteredSparks'), path: 'props', value: null }).catch(() => null);
    if (r && r.new === null) broken.push(id);
    else missed.push(id);
  };
  let ticked = 0;
  let ended = new Set();
  if (s) {
    await h.call('turret_ammo', { id: s.turretId, ammoDef: SPARKS_AMMO, count: 1 });
    await sparksHostile(h, s);
    let since = 0;
    let shell = false;
    let firstFragment = null;
    while (ticked < SPARKS_SHELL_LIMIT) {
      const step = shell && (firstFragment === null || ticked - firstFragment < 10) ? 1 : 5;
      await h.tick(step);
      ticked += step;
      const launches = (await h.call('events', { type: 'launch', since, limit: 5000 })).events;
      for (const e of launches) {
        since = Math.max(since, e.seq);
        if (launchDef(e) === SPARKS_SHELL) shell = true;
        if (launchDef(e) !== SPARKS_FRAGMENT) continue;
        firstFragment ??= ticked;
        await breakOne(e.id);
      }
      if (firstFragment === null || ticked - firstFragment < 30) continue;
      ended = new Set((await h.call('events', { limit: 5000 })).events.filter((e) => e.type === 'impact').map((e) => e.id));
      if (broken.every((id) => ended.has(id))) break;
    }
  } else {
    const p = await h.call('launch_projectile', { def: SPARKS_FRAGMENT, x: from.x, z: from.z, tx: to.x, tz: to.z });
    await breakOne(p.id);
    while (ticked < SPARKS_FRAGMENT_LIMIT) {
      await h.tick(15);
      ticked += 15;
      ended = new Set((await h.call('events', { type: 'impact', limit: 5000 })).events.map((e) => e.id));
      if (broken.every((id) => ended.has(id))) break;
    }
  }
  const ev = (await h.call('events', { limit: 5000 })).events;
  ended = new Set(ev.filter((e) => e.type === 'impact').map((e) => e.id));
  const spawned = [];
  for (const id of broken) {
    const t = await h.thing(id).catch(() => null);
    if (t && t.spawned !== false && t.destroyed !== true) spawned.push(id);
  }
  // A fragment the impact never ended (the failure this guards against) would keep throwing every tick: removed here.
  for (const id of spawned) await h.call('destroy_thing', { id, mode: 'Vanish' }).catch(() => {});
  const errors = await newErrors(h, cursor);
  return { broken: broken.length, missed: missed.length, impacted: broken.filter((id) => ended.has(id)).length, stillSpawned: spawned.length, ticked, errors };
}

async function sparks({ port, mode }) {
  const h = client(port);
  const rng = await rangeGame(h, mode);
  const status = await h.call('status');
  const ce = status.backend === 'CE';
  SPARKS_FRAGMENT = await sparksFragment(h);
  const props = await sparksProps(h);
  let s = null;
  let from = null;
  let to = null;
  s = await mannedTurret(h, rng, SPARKS_TURRET, SPARKS_AMMO);
  to = s.target;
  if (!ce) {
    // The plain fragment's control: launched at the target cell from SPARKS_DISTANCE cells short of it, on the turret's line.
    from = { x: to.x - Math.sign(to.x - s.cell.x) * SPARKS_DISTANCE, z: to.z - Math.sign(to.z - s.cell.z) * SPARKS_DISTANCE };
  }
  const { terrain, solid } = await groundAt(h, to);
  if (!solid) throw new SetupError(`sparks: target cell (${to.x},${to.z}) is on ${terrain}`);
  const setChance = await sparksChanceSetter(h, { turretId: s?.turretId, from, to });
  const cursor = await logCursor(h);
  // Control first: the comp switched off (chance 0 on the loaded def), the same projectile at the same ground; then,
  // the def's chance put back, the real run. Without CE also a fragment that has no sparks comp at all.
  const runs = {};
  const phase = async (key) => {
    const r = await sparksShell(h, s, `sparks-${key}`);
    runs[key] = { ...sparksAtImpacts(r.ev, SPARKS_FRAGMENT, props.fleckDef), ticked: r.ticked, shells: r.shells };
    return r;
  };
  let offSet;
  let restored;
  try {
    offSet = await setChance(0);
    const off = await phase('control');
    if (off.shells === 0) {
      return noLaunchResult(h, 'sparks', status.backend, { ...s, target: null, cursor }, off.ticked, { turret: SPARKS_TURRET, targetCell: to, terrain, props, runs });
    }
  } finally {
    restored = (await setChance(props.chance)) === props.chance;
  }
  const on = await phase('sparks');
  if (on.shells === 0) {
    return noLaunchResult(h, 'sparks', status.backend, { ...s, target: null, cursor }, on.ticked, { turret: SPARKS_TURRET, targetCell: to, terrain, props, runs });
  }
  if (!ce) {
    // The plain fragment is the harness's own round, with no launcher, and its control is a ground impact: the last
    // shell's hostile, if it still stands on the target cell, is removed first. (A direct round at a ground cell meets
    // what stands on it, and a hit on a pawn by a round with no launcher writes a battle-log entry the game's grammar
    // cannot resolve: docs/TODO.md 146.)
    if (s.hostile) await h.call('destroy_thing', { id: s.hostile }).catch(() => {});
    s.hostile = null;
    const r = await sparksLaunch(h, SPARKS_PLAIN_FRAGMENT, from, to, 'sparks-plain');
    runs.plain = { ...sparksAtImpacts(r.ev, SPARKS_PLAIN_FRAGMENT, props.fleckDef), ticked: r.ticked };
  }
  const errors = await newErrors(h, cursor);
  // Last: the sparks step made to throw (its log error expected, and checked apart from the case's other errors).
  const thrown = await sparksThrowRun(h, { s, from, to });
  if (thrown.broken === 0 && thrown.missed === 0) {
    return noLaunchResult(h, 'sparks', status.backend, { ...s, target: null, cursor }, thrown.ticked, { turret: SPARKS_TURRET, targetCell: to, terrain, props, runs, thrown });
  }
  await h.call('telemetry_stop').catch(() => {});
  if (s.hostile) await h.call('destroy_thing', { id: s.hostile }).catch(() => {});
  const facts = { fragment: SPARKS_FRAGMENT, props, terrain, turret: SPARKS_TURRET, ammo: SPARKS_AMMO, shell: SPARKS_SHELL, turretCell: s.cell, targetCell: to, ...(ce ? {} : { plainFrom: from }), runs, thrown: { ...thrown, errors: thrown.errors.slice(0, 3) } };
  const checks = {
    controlSwitchedOff: offSet === 0,
    chanceRestored: restored,
    fleckCapNotReached: Object.values(runs).every((r) => !r.capReached),
    controlImpacted: runs.control.impacts > 0,
    controlNoSparks: runs.control.flecksOfDef === 0,
    impacted: runs.sparks.impacts > 0,
    sparksAtImpact: runs.sparks.pairedFlecks > 0,
    noErrors: errors.length === 0,
    // The comp's step threw on every broken fragment, and each still impacted and is gone; the only error logged is
    // the comp's own, at most once a session (Log.ErrorOnce).
    throwBrokeFragments: thrown.broken > 0,
    throwStillImpacts: thrown.impacted === thrown.broken && thrown.stillSpawned === 0,
    throwLoggedOnce: thrown.errors.length <= 1 && thrown.errors.every((e) => SPARKS_ERROR.test(e)),
  };
  if (!ce) {
    checks.plainImpacted = runs.plain.impacts > 0;
    checks.plainNoSparks = runs.plain.flecksOfDef === 0;
  }
  return caseResult('sparks', status.backend, checks, facts, errors, { launches: runs.control.shells + runs.sparks.shells });
}

// ------------------------------------------------------------------ muzzle origin, high-RPM spacing

const MUZZLE_MULTI = 'Turret_25mmSIDAM_Base';
const MUZZLE_CONTROL = 'Turret_106mmM40_Base';
const HIGH_RPM = 'Turret_30mmGAU8Avenger_Base';
const MUZZLE_TOLERANCE = 0.1;
// Shots read per turret: 2 of the single-barrel flak (without CE two 20 mm shells may kill the held hostile, which ends
// the turret's firing), 4 of the twin-barrel gun (two of each barrel, in one burst of 10).
const MUZZLE_SINGLE_SHOTS = 2;
const MUZZLE_MULTI_SHOTS = 4;
const MUZZLE_LIMIT = 1500;
// Errors of a muzzle-origin run read with their traces (enough for withRetries' suppression-error rule).
const MUZZLE_TRACES = 5;

// A Vector3 read through read_object: an {x, y, z} object or the string "(x, y, z)".
function vec(v) {
  if (v && typeof v === 'object' && 'x' in v) return { x: Number(v.x), y: Number(v.y), z: Number(v.z) };
  const m = /\(\s*([-\d.eE]+)\s*,\s*([-\d.eE]+)\s*,\s*([-\d.eE]+)\s*\)/.exec(String(v));
  if (!m) throw new SetupError(`not a vector: ${JSON.stringify(v)}`);
  return { x: Number(m[1]), y: Number(m[2]), z: Number(m[3]) };
}
const round3 = (x) => Math.round(x * 1000) / 1000;

// The muzzle numbers of a turret def's TurretBarrelExtension, as loaded (def_dump), and whether the def carries
// CompTurretBarrel (the shared offset postfix needs the comp).
async function muzzleDefOf(h, def) {
  const d = (await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 4 })).tree;
  const ext = listOf(d?.modExtensions).find((e) => /TurretBarrelExtension$/.test(String(e?.$class ?? '')));
  const comp = listOf(d?.comps).some((c) => /CompProperties_TurretBarrel$/.test(String(c?.$class ?? '')));
  if (!ext) throw new SetupError(`${def}: no TurretBarrelExtension in def_dump`);
  return {
    offset: Number(ext.firingAnimation?.projectileSpawnOffset ?? 0),
    barrelAmount: Number(ext.barrelAmount ?? 1),
    barrelSpacing: Number(ext.barrelSpacing ?? 0),
    sequentialFiring: ext.sequentialFiring === true || ext.sequentialFiring === 'True',
    barrelComp: comp,
  };
}

/**
 * Switches a turret's preserve ammo and spray discipline off (those of the two comps it has), plus any `extra` member
 * settings ({root, path, value}),
 * removes the held hostile (if any) and orders the (manned) turret onto the hostile's ground cell, or onto `at` when
 * given; runs `fn(cell)`; then puts
 * every setting back and reads it again. With CE, preserve ammo ends a burst at a bare cell after one shot; a shell
 * fired at a pawn may kill it and throw Combat Extended's suppression error (docs/TODO.md 35). Returns
 * {result, cell, restored}.
 */
async function atGroundCell(h, s, extra, fn, at = null) {
  const comps = (await h.thing(s.turretId)).comps;
  const settings = [
    ...[['CompTurretPreserveAmmo', 'preserveAmmo'], ['CompTurretSprayDiscipline', 'sprayDisciplineEnabled']]
      .filter(([type]) => comps.includes(type))
      .map(([type, path]) => ({ root: compRoot(s.turretId, type), path, value: false })),
    ...extra,
  ];
  for (const t of settings) t.before = await read(h, t.root, t.path);
  const t = s.target != null ? await h.thing(s.target) : null;
  const cell = at ?? { x: t.x, z: t.z };
  let result;
  try {
    for (const x of settings) await h.call('set_member', { root: x.root, path: x.path, value: x.value });
    if (t) await h.call('destroy_thing', { id: s.target });
    await h.call('turret_order_attack', { id: s.turretId, x: cell.x, z: cell.z });
    result = await fn(cell);
  } finally {
    for (const x of settings) await h.call('set_member', { root: x.root, path: x.path, value: x.before }).catch(() => {});
  }
  let restored = true;
  for (const x of settings) restored = restored && (await read(h, x.root, x.path).catch(() => null)) === x.before;
  return { result, cell, restored };
}

// A launch event's origin against the turret's centre, split along the line from the centre to the centre of the
// shot's intended target cell (tx, tz) and to the right of it.
function muzzleSplit(e, centre) {
  const aim = { x: e.tx + 0.5 - centre.x, z: e.tz + 0.5 - centre.z };
  const len = Math.hypot(aim.x, aim.z);
  const u = { x: aim.x / len, z: aim.z / len };
  const dx = e.x - centre.x;
  const dz = e.z - centre.z;
  return { along: round3(dx * u.x + dz * u.z), lateral: round3(dx * u.z - dz * u.x) };
}

// The diagonal ground cell of muzzle-origin's third run: 10 cells east and 10 north of the turret's cell (45 degrees
// off every cardinal direction, so an offset turned with the building's rotation, always a cardinal, would not lie along
// the line of fire), on the clear range.
const DIAGONAL_OFFSET = { x: 10, z: 10 };

/**
 * Sets up `def` (standalone_fire setup on the flat range: loaded, a held hostile 15 cells north) and ticks 5 at a time
 * until it has launched `want` shots. Each shot's launch origin (the `launch` event's position: the origin handed to the
 * projectile's launch, before any flight step, in both modes) is split into its part along the line from the turret's
 * centre (DrawPos) to the centre of the shot's intended target cell ("along") and its part to the right of that line
 * ("lateral"). A manned turret is ordered onto the hostile's ground cell (atGroundCell). An unmanned one (it cannot
 * take a forced target) fires at the hostile, which is replaced at (or next to) its cell when it is killed or downed
 * (keepTarget), once every shot so far has ended.
 */
async function muzzleShots(h, mode, def, want, { diagonal = false } = {}) {
  const s = await setup(h, def, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const at = diagonal ? add(s.turretCell, DIAGONAL_OFFSET) : null;
  // Cells within 2 steps are the footprint of the 3x3 gun the diagonal is used for, or next to it.
  if (at) await openLine(h, s.turretCell, at, 2);
  const centre = vec(await read(h, `thing:${s.turretId}`, 'DrawPos'));
  // A shot is the turret's own round: the fragments its shells throw are launched by the same shooter and, without CE
  // since phase 5 Task 14, can be aimed at the very ground cell the turret was ordered onto (a fragment ends where its
  // arc comes down: seen in the quick gate, a 106 mm HEAT fragment counted as the control's second shot).
  const ours = (e) => (e.other_id === s.turretId || (s.gunner != null && e.other_id === s.gunner)) && !/Fragment/.test(launchDef(e));
  const fire = async (pick, between) => {
    let ticked = 0;
    let launches = [];
    while (ticked < MUZZLE_LIMIT && launches.length < want) {
      await h.tick(5);
      ticked += 5;
      launches = (await h.call('events', { type: 'launch', limit: 5000 })).events.filter((e) => ours(e) && pick(e));
      if (launches.length < want) await between(launches);
    }
    return { ticked, launches };
  };
  let run;
  let restored = null;
  let cell;
  let targets = 1;
  if (s.gunner != null) {
    const g = await atGroundCell(h, s, [], (c) => fire((e) => e.target_id === 0 && e.tx === c.x && e.tz === c.z, async () => {}), at);
    ({ result: run, cell, restored } = g);
  } else {
    const t = await h.thing(s.target);
    cell = { x: t.x, z: t.z };
    const ids = new Set([s.target]);
    run = await fire((e) => ids.has(e.target_id), async (launches) => {
      const ended = new Set();
      for (const type of ['impact', 'destroy']) for (const e of (await h.call('events', { type, limit: 5000 })).events) ended.add(e.id);
      if (launches.every((e) => ended.has(e.id)) && (await keepTarget(h, s, cell))) ids.add(s.target);
    });
    targets = ids.size;
  }
  const shots = run.launches.sort((x, y) => x.seq - y.seq).slice(0, want).map((e) => ({
    tick: e.tick, id: e.id, x: round3(e.x), z: round3(e.z), targetCell: { x: e.tx, z: e.tz }, ...muzzleSplit(e, centre), shotRotation: round3(e.f2),
  }));
  return { s, ticked: run.ticked, centre: { x: round3(centre.x), z: round3(centre.z) }, targetCell: cell, targets, groundFire: s.gunner != null, restored, shots };
}

async function muzzleOrigin({ port, mode }) {
  const h = client(port);
  const runs = {};
  const errors = [];
  const traces = [];
  for (const [key, def, want, diagonal] of [['single', UNMANNED_FLAK, MUZZLE_SINGLE_SHOTS], ['multi', MUZZLE_MULTI, MUZZLE_MULTI_SHOTS], ['diagonal', MUZZLE_MULTI, MUZZLE_MULTI_SHOTS, true], ['control', MUZZLE_CONTROL, 2]]) {
    const props = await muzzleDefOf(h, def);
    const r = await muzzleShots(h, mode, def, want, { diagonal });
    if (r.shots.length === 0) {
      return noLaunchResult(h, 'muzzle-origin', r.s.backend, r.s, r.ticked, { turret: def, ...Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, v.facts])) });
    }
    const errs = await newErrors(h, r.s.cursor);
    if (errs.length) traces.push(...(await h.call('log', { since: r.s.cursor, level: 'error', limit: MUZZLE_TRACES })).entries.map((e) => String(e.text || '').slice(0, 2000)));
    await h.call('telemetry_stop').catch(() => {});
    errors.push(...errs);
    runs[key] = { s: r.s, facts: { turret: def, def: props, centre: r.centre, targetCell: r.targetCell, groundFire: r.groundFire, settingsRestored: r.restored, targets: r.targets, ticked: r.ticked, shots: r.shots, errors: errs.length } };
  }
  const single = runs.single.facts;
  const multi = runs.multi.facts;
  const diagonal = runs.diagonal.facts;
  const control = runs.control.facts;
  // The twin gun's checks, for a line of fire `name`: tip along the line, half the spacing aside, alternating sides.
  const twin = (name, f) => {
    const half = f.def.barrelSpacing / 2;
    const signs = f.shots.map((x) => Math.sign(x.lateral));
    return {
      [`${name}Shots`]: f.shots.length >= MUZZLE_MULTI_SHOTS,
      [`${name}AlongBarrel`]: f.shots.every((x) => Math.abs(x.along - f.def.offset) <= MUZZLE_TOLERANCE),
      [`${name}HalfSpacingAside`]: f.shots.every((x) => Math.abs(Math.abs(x.lateral) - half) <= MUZZLE_TOLERANCE),
      [`${name}Alternates`]: signs.every((g, i) => i === 0 || g === -signs[i - 1]),
      [`${name}StepIsSpacing`]: f.shots.every((x, i) => i === 0 || Math.abs(Math.abs(x.lateral - f.shots[i - 1].lateral) - f.def.barrelSpacing) <= MUZZLE_TOLERANCE),
    };
  };
  // The diagonal line really is diagonal: the target cell is as many cells off in x as in z (45 degrees).
  const dx = diagonal.targetCell.x - diagonal.centre.x;
  const dz = diagonal.targetCell.z - diagonal.centre.z;
  const checks = {
    singleShots: single.shots.length >= MUZZLE_SINGLE_SHOTS,
    singleAlongBarrel: single.shots.every((x) => Math.abs(x.along - single.def.offset) <= MUZZLE_TOLERANCE),
    singleOnAxis: single.shots.every((x) => Math.abs(x.lateral) <= MUZZLE_TOLERANCE),
    multiDefAlternates: multi.def.barrelComp && multi.def.barrelAmount === 2 && multi.def.barrelSpacing > 0 && multi.def.sequentialFiring,
    ...twin('multi', multi),
    diagonalLine: Math.abs(Math.abs(dx) - Math.abs(dz)) <= 1 && Math.abs(dx) >= 5,
    ...twin('diagonal', diagonal),
    controlHasNoBarrelComp: !control.def.barrelComp,
    controlShots: control.shots.length >= 1,
    controlAtCentre: control.shots.every((x) => Math.hypot(x.along, x.lateral) <= MUZZLE_TOLERANCE),
    settingsRestored: [single, multi, diagonal, control].every((x) => x.settingsRestored !== false),
    noErrors: errors.length === 0,
  };
  // errorTraces and errorCount let withRetries tell Combat Extended's suppression error apart (ceSuppressionRetry).
  return caseResult('muzzle-origin', runs.single.s.backend, checks, { single, multi, diagonal, control }, errors, {
    launches: single.shots.length + multi.shots.length + diagonal.shots.length + control.shots.length,
    errorCount: errors.length,
    errorTraces: errors.length <= MUZZLE_TRACES ? traces : null,
  });
}

/**
 * GAU-8 at its highest RPM (CompTurretBarrel.selectedRPMIndex set to the last maxRPMs entry, 3900) and its middle burst
 * size (50), ordered onto the ground cell where a held hostile stood (the hostile is removed: 30 mm shells kill it within
 * a few shots and end the burst). Preserve ammo and spray discipline are switched off on the turret for the burst
 * (with CE, preserve ammo ends a burst at a bare cell after one shot); both are put back and checked. The launches of
 * its first burst are grouped by tick. Above 3600 RPM the shared TryCastShot postfix fires the extra shots of a tick by
 * calling TryCastShot again, the i-th of n with a pending forward distance (n - 1 - i) x (60 x speed / RPM) that the
 * shared postfix of the 8-argument ProjectileCE.Launch adds along the shot's heading. At 3900 RPM a tick holds at most
 * n = 2 shots, so the extra shot's distance is 0: with CE both shots of a tick leave from the same muzzle point (the
 * reference run of Task 8; the brief's "distinct origins" does not hold with CE). Asserted: same-tick pairs occur, no
 * tick holds more than 2, every shot leaves from the barrel tip (projectileSpawnOffset along the line to the cell,
 * +-0.1), the two shots of a tick are 0 +- 0.1 apart (the rule's distance), each is its own projectile that flies on
 * (its impact or destroy comes after its launch tick) and none ends on another shot of its tick.
 */
async function highRpmSpacing({ port, mode }) {
  const h = client(port);
  const s = await setup(h, HIGH_RPM, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const props = await muzzleDefOf(h, HIGH_RPM);
  const centre = vec(await read(h, `thing:${s.turretId}`, 'DrawPos'));
  const root = compRoot(s.turretId, 'CompTurretBarrel');
  const rpms = listOf(await read(h, root, 'Extension.maxRPMs')).map(Number);
  const bursts = listOf(await read(h, root, 'Extension.selectableBurstCounts')).map(Number);
  const burstIndex = Math.floor(bursts.length / 2);
  let rpm;
  let launches = [];
  let forced = null;
  const ends = [];
  const positions = new Map();
  const g = await atGroundCell(h, s, [{ root, path: 'selectedRPMIndex', value: rpms.length - 1 }, { root, path: 'selectedBurstCountIndex', value: burstIndex }], async (c) => {
    rpm = await read(h, root, 'GetMaxRPM()');
    const burst = await oneBurst(h, s, async () => {
      // The launch event records the muzzle before the shared sub-tick push; read the projectile's own ExactPosition
      // after the launch tick, the same way forcedTriples does (TODO 48).
      for (const e of await gunShotsAt(h, s, c)) {
        if (positions.has(e.id)) continue;
        try {
          const p = vec(await read(h, `thing:${e.id}`, 'ExactPosition'));
          positions.set(e.id, { x: p.x, z: p.z });
        } catch {
          // The shot already ended; the forced-triple measurement still covers the rule.
        }
      }
    });
    burst.launches = (await gunShotsAt(h, s, c)).length;
    if (burst.launches > 0) {
      await h.tick(120);
      launches = (await gunShotsAt(h, s, c)).filter((e) => e.tick <= burst.completeTick);
      const ids = new Set(launches.map((e) => e.id));
      for (const type of ['impact', 'destroy']) ends.push(...(await h.call('events', { type, limit: 5000 })).events.filter((e) => ids.has(e.id)));
      forced = await forcedTriples(h, s, root, c);
    }
    return burst;
  });
  const { result: b, cell, restored } = g;
  const facts = { turret: HIGH_RPM, def: props, rpm, rpms, burstSize: bursts[burstIndex], burst: b };
  if (b.launches === 0) return noLaunchResult(h, 'high-rpm-spacing', s.backend, s, b.ticked, facts);
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const shot = (e) => {
    const end = ends.filter((x) => x.id === e.id).sort((x, y) => x.tick - y.tick)[0] ?? null;
    const p = positions.get(e.id);
    return { id: e.id, x: round3(p?.x ?? e.x), z: round3(p?.z ?? e.z), speed: Number(/speed=([\d.]+)/.exec(e.detail || '')?.[1]), ...muzzleSplit(e, centre), endTick: end?.tick ?? null, endType: end?.type ?? null, hit: end?.other_id ?? null };
  };
  const byTick = new Map();
  for (const e of launches.sort((x, y) => x.seq - y.seq)) byTick.set(e.tick, [...(byTick.get(e.tick) ?? []), e]);
  const groups = [...byTick.entries()].filter(([, es]) => es.length > 1).map(([tick, es]) => ({ tick, shots: es.map(shot) }));
  const all = launches.map(shot);
  const grouped = new Set(groups.flatMap((g) => g.shots.map((x) => x.id)));
  const gap = (g) => round3(Math.hypot(g.shots[1].x - g.shots[0].x, g.shots[1].z - g.shots[0].z));
  Object.assign(facts, { centre: { x: round3(centre.x), z: round3(centre.z) }, targetCell: { x: cell.x, z: cell.z }, burstLaunches: launches.length, groupCount: groups.length, groups: groups.slice(0, 8), originGaps: groups.map(gap), alongRange: [Math.min(...all.map((x) => x.along)), Math.max(...all.map((x) => x.along))] });
  const pairShots = groups.flatMap((g) => g.shots.map((x) => ({ ...x, launchTick: g.tick })));
  const checks = {
    highestRpm: rpm === Math.max(...rpms) && rpm > 3600,
    burstCompleted: b.completeTick !== null,
    sameTickShots: groups.length >= 1,
    atMostTwoPerTick: groups.every((g) => g.shots.length === 2),
    fromBarrelTip: all.every((x) => Math.abs(x.along - props.offset) <= MUZZLE_TOLERANCE && Math.abs(x.lateral) <= MUZZLE_TOLERANCE),
    sameTickGapIsRule: groups.every((g) => {
      const speed = g.shots[0].speed;
      return Number.isFinite(speed) && Math.abs(gap(g) - speed / 120) <= MUZZLE_TOLERANCE;
    }),
    distinctProjectiles: groups.every((g) => new Set(g.shots.map((x) => x.id)).size === g.shots.length),
    eachFlies: pairShots.every((x) => x.endTick !== null && x.endTick > x.launchTick),
    notOnEachOther: pairShots.every((x) => !grouped.has(x.hit)),
    restored,
    noErrors: errors.length === 0,
  };
  // The forced n = 3 step: shot 2 is pushed by speedPerTick / 3 and shot 3 by 2 x speedPerTick / 3 along
  // (-sin r, cos r), r its shotRotation (the shared rule as Combat Extended runs it); the first stays at the muzzle.
  const triples = (forced?.groups ?? []).filter((x) => x.shots.length === 3).map((x) => forcedTriple(x, centre, cell, rpm));
  Object.assign(facts, { forcedTickSizes: forced?.sizes ?? null, forcedTriples: triples.slice(0, 6) });
  checks.forcedThreeShotTicks = triples.length >= FORCED_TRIPLES;
  checks.forcedNeverMoreThanThree = (forced?.groups ?? []).every((x) => x.shots.length <= 3);
  checks.forcedMiddlePushedByRule = triples.length > 0 && triples.every((x) => x.middleError <= MUZZLE_TOLERANCE && x.middleGap > MUZZLE_TOLERANCE);
  checks.forcedLastPushedByRule = triples.length > 0 && triples.every((x) => Math.abs(x.lastGap - x.lastRuleDistance) <= MUZZLE_TOLERANCE);
  checks.forcedEachFlies = (forced?.groups ?? []).every((x) => x.shots.every((y) => y.endTick !== null && y.endTick > x.tick));
  return caseResult('high-rpm-spacing', s.backend, checks, facts, errors, { launches: b.launches });
}

const FORCED_TRIPLES = 3;
const FORCED_LIMIT = 600;
// The comp's shot accumulator before a tick: with 3900 RPM's 1.083 shots a tick added, the tick fires 3 shots.
const FORCED_ACCUMULATOR = 1.95;

/**
 * Forces three shots into single ticks at the def's RPM: before every tick, CompTurretBarrel.shotAccumulator (the
 * fraction of a shot carried between ticks, private; ConsumeShotsForCurrentTick adds RPM / 3600 and fires its whole
 * part) is set to FORCED_ACCUMULATOR, as if the gun ran above 7200 RPM. The turret keeps firing at the cell. After each
 * tick, every projectile launched in it is read where it stands (ExactPosition: no flight step has run yet in either
 * mode, a projectile spawned in a tick is ticked from the next one), with its shotRotation field and its launch event's
 * speed.
 * Stops after FORCED_TRIPLES ticks of 3 shots; then 120 ticks for the impacts. The accumulator is a running fraction
 * the comp rewrites every shot (and resets at each warm-up), so nothing is put back.
 */
async function forcedTriples(h, s, root, cell) {
  const groups = [];
  const sizes = {};
  for (let t = 0; t < FORCED_LIMIT && groups.filter((g) => g.shots.length >= 3).length < FORCED_TRIPLES; t++) {
    await h.call('set_member', { root, path: 'shotAccumulator', value: FORCED_ACCUMULATOR });
    const before = (await gunShotsAt(h, s, cell)).length;
    await h.tick(1);
    const all = await gunShotsAt(h, s, cell);
    const fresh = all.slice(before).sort((x, y) => x.seq - y.seq);
    if (fresh.length === 0) continue;
    sizes[fresh.length] = (sizes[fresh.length] ?? 0) + 1;
    if (fresh.length < 2) continue;
    const shots = [];
    for (const e of fresh) {
      const p = vec(await read(h, `thing:${e.id}`, 'ExactPosition'));
      const speed = Number(/speed=([\d.]+)/.exec(e.detail || '')?.[1]);
      // The projectile's own shotRotation field (both backends: degrees counter-clockwise from north); the launch
      // event's f2 is the probe's own heading, clockwise in the vanilla probe.
      const rot = Number(await read(h, `thing:${e.id}`, 'shotRotation'));
      shots.push({ id: e.id, tick: e.tick, x: round3(p.x), z: round3(p.z), originX: round3(e.x), originZ: round3(e.z), shotRotation: round3(rot), speed });
    }
    groups.push({ tick: fresh[0].tick, shots });
  }
  await h.tick(120);
  const ids = new Set(groups.flatMap((g) => g.shots.map((x) => x.id)));
  const ends = [];
  for (const type of ['impact', 'destroy']) ends.push(...(await h.call('events', { type, limit: 5000 })).events.filter((e) => ids.has(e.id)));
  for (const g of groups) for (const x of g.shots) x.endTick = ends.filter((e) => e.id === x.id).map((e) => e.tick).sort((a, b) => a - b)[0] ?? null;
  return { groups, sizes };
}

// One forced tick of three shots (launch order a, b, c): b's displacement from a, against the rule's push, and split
// along/across the line of fire (centre to the cell's centre); c's distance from a.
function forcedTriple(g, centre, cell, rpm) {
  const [a, b, c] = g.shots;
  const d = (b.speed / 60) / 3;
  const r = (b.shotRotation * Math.PI) / 180;
  const rule = { x: -d * Math.sin(r), z: d * Math.cos(r) };
  const disp = { x: b.x - a.x, z: b.z - a.z };
  const aim = { x: cell.x + 0.5 - centre.x, z: cell.z + 0.5 - centre.z };
  const len = Math.hypot(aim.x, aim.z);
  const u = { x: aim.x / len, z: aim.z / len };
  return {
    tick: g.tick,
    ruleDistance: round3(d),
    lastRuleDistance: round3(2 * d),
    middleGap: round3(Math.hypot(disp.x, disp.z)),
    middleAlong: round3(disp.x * u.x + disp.z * u.z),
    middleAcross: round3(disp.x * u.z - disp.z * u.x),
    middleError: round3(Math.hypot(disp.x - rule.x, disp.z - rule.z)),
    lastGap: round3(Math.hypot(c.x - a.x, c.z - a.z)),
    shots: g.shots,
  };
}

// ------------------------------------------------------------------ muzzle at the map edge, wall in the tip cell

// The GAU-8 is 4x4: its centre lies on a cell corner, so a whole number of cells from an edge. At 5 the target cell 4
// cells out lies 1 cell inside the map and the barrel tip (5.5) half a cell beyond the edge.
const EDGE_CENTRE_DISTANCE = 5;
const EDGE_TARGET_DISTANCE = 4;
const EDGE_SETTLE = 60;
// With CE an off-map shot is destroyed on its first tick (the launch tick + 1).
const EDGE_DESTROY_TICKS = 2;
// Impacts this close to the edge step's target cell would be a shot that came back to it.
const EDGE_NEAR = 3;
const WALL_LIMIT = 900;
// The edge patch cleared on a range: 12 cells in from the edge (the turret's 8 and its gunner's cell behind it), Concrete
// as the range's own ground.
const EDGE_CLEAR_DEPTH = 12;
const EDGE_TERRAIN = 'Concrete';
const WALL_DEF = 'Wall';
const WALL_STUFF = 'BlocksGranite';

// The four map edges: the direction towards the edge and the distance of a point from it.
const EDGES = [
  { name: 'west', d: { x: -1, z: 0 }, dist: (p) => p.x },
  { name: 'east', d: { x: 1, z: 0 }, dist: (p, m) => m.x - p.x },
  { name: 'south', d: { x: 0, z: -1 }, dist: (p) => p.z },
  { name: 'north', d: { x: 0, z: 1 }, dist: (p, m) => m.z - p.z },
];

// Whether a thing launched earlier is gone: no longer found, destroyed or not spawned.
async function goneThing(h, id) {
  const t = await h.thing(id).catch(() => null);
  return !t || t.destroyed === true || t.spawned === false;
}

/**
 * The GAU-8 (manned, 4x4) with its centre EDGE_CENTRE_DISTANCE cells from a map edge, on open ground (every cell from
 * the edge to 8 cells in, 3 cells either side of its centre line, passes openCell), its gunner behind it. Returns
 * {turret, gunner, centre, edge, cell}, cell = the ground cell EDGE_TARGET_DISTANCE cells from the centre towards the
 * edge (over the gun's minimum range of 3, under its projectileSpawnOffset of 5.5: the barrel tip lies beyond the edge).
 * With `clearPatch` (a range's map, whose edges are natural ground) the patch in the middle of the edge, and 4 more cells
 * in for the gunner (i = 0 .. 12), is made open ground first: clear_area with terrain Concrete (no roof, no thing, no fog;
 * pawns kept). Then that patch is the one used, as the checks below find it open.
 */
async function edgeTurret(h, edge, { clearPatch = false } = {}) {
  const st = await h.call('status');
  const m = st.mapSize;
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.25, 0.75, 0.15, 0.85]) {
    const along = edge.d.x === 0 ? Math.floor(m.x * f) : Math.floor(m.z * f);
    // Cells i = 0 .. 8 in from the edge, j = -3 .. 3 across.
    const cellAt = (i, j) => (edge.d.x === -1 ? { x: i, z: along + j } : edge.d.x === 1 ? { x: m.x - 1 - i, z: along + j }
      : edge.d.z === -1 ? { x: along + j, z: i } : { x: along + j, z: m.z - 1 - i });
    if (clearPatch && f === 0.5) {
      const [a, b] = [cellAt(0, -3), cellAt(EDGE_CLEAR_DEPTH, 3)];
      const x = Math.min(a.x, b.x);
      const z = Math.min(a.z, b.z);
      await h.call('clear_area', { x, z, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.z - b.z) + 1, terrain: EDGE_TERRAIN });
    }
    // The patch must be unroofed and seen; rock, trees and buildings on it are removed (Vanish); a cell that is not
    // standable without them (water, marsh) rules the patch out.
    const clear = [];
    let usable = true;
    for (let i = 0; i <= 8 && usable; i++) {
      for (let j = -3; j <= 3 && usable; j++) {
        const ci = await h.call('cell_info', cellAt(i, j)).catch(() => null);
        const blockers = (ci?.things ?? []).filter((t) => /^(Building|Mineable)$/.test(t.cls) || /Tree/.test(t.def || ''));
        usable = !!ci && !ci.roofed && !ci.fogged && (ci.standable || blockers.length > 0) && !/Water|Marsh|Mud/.test(ci.terrain || '');
        clear.push(...blockers.map((t) => t.id));
      }
    }
    if (!usable) continue;
    for (const id of clear) await h.call('destroy_thing', { id, mode: 'Vanish' }).catch(() => {});
    let open = true;
    for (let i = 0; i <= 8 && open; i++) for (let j = -3; j <= 3 && open; j++) open = await openCell(h, cellAt(i, j));
    if (!open) continue;
    // Spawn at the cell 4 in from the edge, then shift until the centre is EDGE_CENTRE_DISTANCE from it.
    let at = cellAt(4, 0);
    for (let tries = 0; tries < 3; tries++) {
      const turret = await h.call('spawn_thing', { defName: HIGH_RPM, x: at.x, z: at.z, faction: 'player', power: true });
      const centre = vec(await read(h, `thing:${turret.id}`, 'DrawPos'));
      const e = edge.dist(centre, m);
      if (Math.abs(e - EDGE_CENTRE_DISTANCE) < 0.01) {
        const cell = { x: Math.floor(centre.x + edge.d.x * EDGE_TARGET_DISTANCE), z: Math.floor(centre.z + edge.d.z * EDGE_TARGET_DISTANCE) };
        const behind = { x: Math.floor(centre.x - edge.d.x * 4), z: Math.floor(centre.z - edge.d.z * 4) };
        const colonist = await spawnGunner(h, behind);
        const man = await h.call('man_turret', { id: turret.id, pawnId: colonist.id, timeoutTicks: 1500 });
        if (!man.manned) throw new SetupError(`man_turret did not man ${HIGH_RPM}: ${JSON.stringify(man)}`);
        const tq = await h.thing(turret.id);
        await h.call('turret_ammo', { id: turret.id, ammoDef: tq.turret.ammo.currentAmmo });
        return { turret, gunner: man.pawnId, centre, edge: { name: edge.name, d: edge.d, distance: e }, cell };
      }
      await h.call('destroy_thing', { id: turret.id, mode: 'Vanish' });
      const shift = e - EDGE_CENTRE_DISTANCE; // > 0: too far in, move towards the edge
      at = { x: at.x + Math.round(edge.d.x * shift), z: at.z + Math.round(edge.d.z * shift) };
    }
  }
  throw new SetupError(`no open ground at the ${edge.name} map edge for ${HIGH_RPM}`);
}

const magOf = async (h, id) => (await h.thing(id)).turret?.ammo?.magCount ?? null;

/**
 * One edge, on a newly loaded range whose map edge is cleared for it (edgeTurret clearPatch): the GAU-8 (edgeTurret)
 * ordered onto the cell between its centre and the edge until it has fired one whole burst (oneBurst); then the order is cleared and EDGE_SETTLE ticks pass. Every launch of the turret or its
 * gunner at the cell over the whole run is read: where it left, how it ended (its first impact or destroy event) and
 * whether it is gone; the magazine before the order and after the settle; impacts of any projectile within
 * EDGE_NEAR cells of the cell; the turret's burst events.
 */
async function muzzleEdgeRun(h, mode, edge) {
  await rangeGame(h, mode);
  const p = await edgeTurret(h, edge, { clearPatch: true });
  const cursor = await logCursor(h);
  await startTelemetry(h, `muzzle-edge-${edge.name}`);
  const s = { turretId: p.turret.id, gunner: p.gunner, target: null };
  const props = await muzzleDefOf(h, HIGH_RPM);
  const m = (await h.call('status')).mapSize;
  const tip = { x: p.centre.x + p.edge.d.x * props.offset, z: p.centre.z + p.edge.d.z * props.offset };
  const mag0 = await magOf(h, s.turretId);
  const burstSize = await read(h, compRoot(s.turretId, 'CompTurretBarrel'), 'GetCurrentBurstCount()');
  // The order is EDGE_TARGET_DISTANCE cells from the centre, nearer than the barrel tip. A def whose minimum range does
  // not allow that has it shortened for this run and put back (the case is about a muzzle off the map, whatever the
  // def's minimum range is tuned to); facts.minRange says so.
  const MIN_RANGE = 'AttackVerb.verbProps.minRange';
  const minRange = Number(await read(h, `thing:${s.turretId}`, MIN_RANGE));
  const shorten = Number.isFinite(minRange) && minRange > EDGE_TARGET_DISTANCE - 1;
  if (shorten) await h.call('set_member', { root: `thing:${s.turretId}`, path: MIN_RANGE, value: EDGE_TARGET_DISTANCE - 1 });
  let g;
  try {
    // One whole burst (to its burst_complete), then the order is cleared.
    g = await atGroundCell(h, s, [], async () => oneBurst(h, s, async () => {}), p.cell);
  } finally {
    if (shorten) {
      await h.call('set_member', { root: `thing:${s.turretId}`, path: MIN_RANGE, value: minRange });
      const back = Number(await read(h, `thing:${s.turretId}`, MIN_RANGE));
      if (back !== minRange) throw new Error(`muzzle-edge: the minimum range reads ${back} after the restore, not ${minRange}; it stays changed in this game`);
    }
  }
  await h.call('turret_order_attack', { id: s.turretId, clear: true }).catch(() => {});
  await h.tick(EDGE_SETTLE);
  const mag1 = await magOf(h, s.turretId);
  const launches = await gunShotsAt(h, s, p.cell);
  const inBurst = g.result.completeTick === null ? null : launches.filter((e) => e.tick <= g.result.completeTick).length;
  const shots = [];
  for (const e of launches) {
    const ends = [];
    for (const type of ['impact', 'destroy']) ends.push(...(await h.call('events', { type, id: e.id, limit: 10 })).events);
    ends.sort((a, b) => a.tick - b.tick);
    shots.push({ id: e.id, tick: e.tick, x: round3(e.x), z: round3(e.z), inBounds: e.x >= 0 && e.z >= 0 && e.x < m.x && e.z < m.z, ...muzzleSplit(e, p.centre), endType: ends[0]?.type ?? null, endTick: ends[0]?.tick ?? null, impacts: ends.filter((x) => x.type === 'impact').length, gone: await goneThing(h, e.id) });
  }
  const near = (await h.call('events', { type: 'impact', limit: 5000 })).events.filter((e) => Math.hypot(e.x - (p.cell.x + 0.5), e.z - (p.cell.z + 0.5)) <= EDGE_NEAR);
  const bursts = { begin: (await turretEvents(h, 'burst_begin', s.turretId)).length, complete: (await turretEvents(h, 'burst_complete', s.turretId)).length };
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  return {
    s, cursor, errors, ticked: g.result.ticked,
    facts: { minRange: { def: minRange, forRun: shorten ? EDGE_TARGET_DISTANCE - 1 : minRange }, edge: p.edge, centre: { x: round3(p.centre.x), z: round3(p.centre.z) }, cell: p.cell, tip: { x: round3(tip.x), z: round3(tip.z) }, tipOffMap: !(tip.x >= 0 && tip.z >= 0 && tip.x < m.x && tip.z < m.z), settingsRestored: g.restored, mag0, mag1, magDrop: mag0 - mag1, burstSize, burstComplete: g.result.completeTick !== null, launchesInBurst: inBurst, launches: shots.length, impactsNearCell: near.length, bursts, shots: shots.slice(0, 6), errors: errors.slice(0, 3) },
  };
}

/**
 * Turret_U20mmFlak38_Base (setup: FCS, ammo, a held hostile on a clear line) with a granite wall spawned in the cell
 * its barrel tip occupies when aimed at the hostile (centre + projectileSpawnOffset along the line). Ticks until a
 * shot has ended or WALL_LIMIT ticks; records what each shot hit, the wall's hit points and the hostile's state.
 */
async function muzzleWallRun(h, mode, { midBurst }) {
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, holdTicks: HOLD_TICKS, range: { mode } });
  const props = await muzzleDefOf(h, UNMANNED_FLAK);
  const centre = vec(await read(h, `thing:${s.turretId}`, 'DrawPos'));
  const tipCell = { x: Math.floor(centre.x + s.dir.x * props.offset), z: Math.floor(centre.z + s.dir.z * props.offset) };
  const spawnWall = () => h.call('spawn_thing', { defName: WALL_DEF, stuff: WALL_STUFF, x: tipCell.x, z: tipCell.z, faction: 'player' });
  let wall = midBurst ? null : await spawnWall();
  let wallTick = null;
  let hp0 = wall ? (await h.thing(wall.id)).hp : null;
  let ticked = 0;
  let launches = [];
  let before = 0;
  while (ticked < WALL_LIMIT) {
    await h.tick(midBurst && !wall ? 1 : 5);
    ticked += midBurst && !wall ? 1 : 5;
    launches = await gunLaunches(h, s);
    if (midBurst && !wall && launches.length) {
      // The burst's first shot is out: the wall goes up in the tip cell before the next one.
      wall = await spawnWall();
      wallTick = (await h.call('status')).ticksGame;
      hp0 = (await h.thing(wall.id)).hp;
      before = launches.length;
      continue;
    }
    if (wall && launches.length > before && (await goneThing(h, launches[launches.length - 1].id))) break;
  }
  await h.tick(EDGE_SETTLE);
  // The shots fired with the wall standing: all of them, or those after the wall went up mid-burst.
  launches = (await gunLaunches(h, s)).filter((e) => !midBurst || (wallTick !== null && e.tick > wallTick));
  const ids = new Set(launches.map((e) => e.id));
  const impacts = (await h.call('events', { type: 'impact', limit: 5000 })).events.filter((e) => ids.has(e.id));
  const hitOf = (e) => (wall && e.other_id === wall.id ? 'wall' : e.other_id === s.target ? 'target' : e.other_id === -1 ? 'ground' : `other:${e.detail}`);
  const wallNow = wall ? await h.thing(wall.id).catch(() => null) : null;
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const shots = [];
  for (const e of launches) shots.push({ id: e.id, tick: e.tick, x: round3(e.x), z: round3(e.z), hit: impacts.filter((i) => i.id === e.id).map(hitOf)[0] ?? null, gone: await goneThing(h, e.id) });
  return { s, errors, ticked, facts: { turret: UNMANNED_FLAK, midBurst, centre: { x: round3(centre.x), z: round3(centre.z) }, dir: s.dir, tipCell, wallTick, wall: wall ? { id: wall.id, hpBefore: hp0, hpAfter: wallNow?.hp ?? null, standing: !!wallNow && wallNow.spawned !== false } : null, launchesWithWall: shots.length, shots: shots.slice(0, 8), hits: shots.reduce((acc, x) => { acc[x.hit ?? 'none'] = (acc[x.hit ?? 'none'] ?? 0) + 1; return acc; }, {}) } };
}

async function muzzleEdge({ port, mode }) {
  const h = client(port);
  const edges = [];
  const errors = [];
  for (const edge of EDGES) {
    const r = await muzzleEdgeRun(h, mode, edge);
    if (r.facts.launches === 0) return noLaunchResult(h, 'muzzle-edge', (await h.call('status')).backend, { ...r.s, cursor: r.cursor }, r.ticked, { edges: [...edges, r.facts] });
    edges.push(r.facts);
    errors.push(...r.errors);
  }
  const wall = await muzzleWallRun(h, mode, { midBurst: false });
  const mid = await muzzleWallRun(h, mode, { midBurst: true });
  errors.push(...wall.errors, ...mid.errors);
  const backend = wall.s.backend;
  const w = wall.facts;
  const wm = mid.facts;
  const checks = { edgesCovered: edges.length === EDGES.length };
  for (const e of edges) {
    const n = e.edge.name;
    Object.assign(checks, {
      [`${n}TipOffMap`]: e.tipOffMap,
      [`${n}Shots`]: e.launches >= 1,
      [`${n}NoErrors`]: e.errors.length === 0,
      // The shot is spent and removed at once, as with CE (destroyed on its first tick, no impact): gone within
      // EDGE_DESTROY_TICKS of its launch, never impacting, nothing landing near the cell.
      [`${n}ShotsRemoved`]: e.shots.every((x) => x.endType === 'destroy' && x.endTick - x.tick <= EDGE_DESTROY_TICKS && x.impacts === 0 && x.gone),
      [`${n}NothingHitNearCell`]: e.impactsNearCell === 0,
      // One round per shot, as with CE (the magazine drops by the launches).
      [`${n}MagazinePerShot`]: e.magDrop === e.launches,
      // The burst runs its full count, as with CE: a lost shot still counts as a shot of the burst.
      [`${n}WholeBurst`]: e.burstComplete && e.launchesInBurst === e.burstSize,
      [`${n}SettingsRestored`]: e.settingsRestored,
    });
  }
  Object.assign(checks, {
    wallNoErrors: wall.errors.length === 0,
    wallEveryShotEnded: w.shots.every((x) => x.gone),
    midNoErrors: mid.errors.length === 0,
    midEveryShotEnded: wm.shots.every((x) => x.gone),
    // No shot leaves while a wall stands in the barrel tip's cell, in both modes (docs/TODO.md 52).
    wallNoShot: w.launchesWithWall === 0,
    midNoShotWithWall: wm.launchesWithWall === 0,
  });
  const wallOutcome = {
    wallFirst: { shots: w.launchesWithWall, hits: w.hits, wallHp: [w.wall?.hpBefore ?? null, w.wall?.hpAfter ?? null] },
    wallMidBurst: { shots: wm.launchesWithWall, hits: wm.hits, wallHp: [wm.wall?.hpBefore ?? null, wm.wall?.hpAfter ?? null] },
  };
  return caseResult('muzzle-edge', backend, checks, { edges, wall: w, wallMidBurst: wm, wallOutcome }, errors, { launches: edges.reduce((a, e) => a + e.launches, 0) + w.launchesWithWall + wm.launchesWithWall });
}

// Launches by the turret or its gunner at a cell (the launch event's intended target cell; target_id 0).
async function gunShotsAt(h, s, cell) {
  const ev = (await h.call('events', { type: 'launch', limit: 5000 })).events;
  return ev.filter((e) => (e.other_id === s.turretId || (s.gunner != null && e.other_id === s.gunner)) && e.target_id === 0 && e.tx === cell.x && e.tz === cell.z);
}

// ------------------------------------------------------------------ cases, retries, CLI

const BOTH = ['ce', 'standalone'];
export const CASES = {
  barrel: { run: barrel, modes: BOTH },
  smoke: { run: smoke, modes: BOTH },
  'smoke-limit': { run: smokeLimit, modes: BOTH },
  enclosed: { run: enclosed, modes: BOTH },
  'view-transfer': { run: viewTransfer, modes: BOTH },
  'fcs-gate': { run: fcsGate, modes: BOTH },
  'fcs-cooldown': { run: fcsCooldown, modes: BOTH },
  'fcs-no-range': { run: fcsNoRange, modes: BOTH },
  'fcs-text': { run: fcsText, modes: BOTH },
  'cook-off': { run: cookOff, modes: BOTH },
  decals: { run: decals, modes: BOTH },
  nuclear: { run: nuclear, modes: BOTH },
  overlay: { run: overlay, modes: BOTH },
  'fabricator-bubbles': { run: fabricatorBubbles, modes: BOTH },
  // Launches and quits games of its own: run while no game of this install is running (never through --port).
  settings: { run: settings, modes: BOTH, ownGame: true },
  'swap-carry': { run: swapCarry, modes: BOTH },
  'swap-rotation': { run: swapRotation, modes: BOTH },
  'swap-cooldown': { run: swapCooldown, modes: BOTH },
  'swap-empty-away': { run: swapEmptyAway, modes: BOTH },
  sparks: { run: sparks, modes: BOTH },
  // A shell that kills its held hostile may throw Combat Extended's suppression error (docs/TODO.md 35): one retry.
  'muzzle-origin': { run: muzzleOrigin, modes: BOTH, ceSuppressionRetry: true },
  'high-rpm-spacing': { run: highRpmSpacing, modes: BOTH },
  'muzzle-edge': { run: muzzleEdge, modes: BOTH },
};

/**
 * Runs one case against the game on `port` with standalone_fire.mjs's retry rule. Returns the printed line:
 * {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes, noLaunchSnapshots, setupError?}.
 * A case with `ownGame` (settings) launches its own games on `port`, with save data under `workDir`; no game of this
 * install may be running then. `cases` is the case table (this script's CASES by default; another scenario script
 * passes its own, with the same fields).
 */
export async function runCase(name, { port, mode, workDir, relaunch = null }, cases = CASES) {
  const c = cases[name];
  if (!c) throw new SetupError(`unknown case ${name}; one of ${Object.keys(cases).join(', ')}`);
  if (c.ownGame && !workDir) throw new SetupError(`case ${name} launches its own games and needs a work folder`);
  const h = client(port);
  // Where the game's log stood when the attempt began (ceKnownError reads every error logged since).
  let cursor = null;
  const once = async () => {
    cursor = c.ownGame ? null : await logCursor(h).catch(() => null);
    return c.run({ port, mode, workDir, relaunch });
  };
  const ceKnownError = mode === 'ce' && !c.ownGame ? (r) => ceKnownErrorOf(h, r, cursor) : null;
  const { result: r, attempts, outcomes, snapshots } = await withRetries(once, { ceSuppressionRetry: c.ceSuppressionRetry === true, ceKnownError });
  outcomes.forEach((o, i) => {
    if (outcomeKind(o) === CE_KNOWN && i < outcomes.length - 1) console.error(`RETRIED ${name} ${mode}: ${o} (attempt ${i + 1} of ${attempts})`);
  });
  const line = { case: name, mode, backend: r.backend ?? null, pass: !r.setupError && r.pass === true };
  if (r.setupError) return { ...line, setupError: r.setupError, attempts, attemptOutcomes: outcomes };
  const d = r.details || {};
  return { ...line, checks: d.checks, facts: d.facts, errors: d.errors ?? [], attempts, attemptOutcomes: outcomes, noLaunchSnapshots: snapshots };
}

// The docs/TODO.md numbers of Combat Extended's known errors (standalone_fire.mjs CE_KNOWN_ERRORS) when a CE-mode
// attempt failed only no-errors checks (a check named noErrors, or one whose name holds it: wallNoErrors,
// kept_noErrors, noErrorsOnSaveLoad, ...) and every error the game logged since the attempt began, read with its
// trace, is one of them; else null. More than KNOWN_ERRORS_READ such errors is never a known-error attempt.
const KNOWN_ERRORS_READ = 50;
async function ceKnownErrorOf(h, r, cursor) {
  if (r?.backend !== 'CE' || cursor === null) return null;
  const failed = Object.entries(r?.details?.checks || {}).filter(([, ok]) => !ok).map(([k]) => k);
  if (!failed.length || !failed.every((k) => /noErrors/i.test(k))) return null;
  const log = await h.call('log', { since: cursor, level: 'error', limit: KNOWN_ERRORS_READ + 1, stack: true }).catch(() => null);
  if (!log || log.entries.length > KNOWN_ERRORS_READ) return null;
  return ceKnownErrorsIn(log.entries.map((e) => `${e.text ?? ''}\n${e.stack ?? ''}`));
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
// The game process of this install only (its command line starts with the game's executable).
function gameRunning() {
  try {
    execFileSync('pgrep', ['-f', `^${GAME_EXE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`], { stdio: 'ignore' });
    return true;
  } catch { return false; }
}

// Launches a game of `mode` (MODES) on `port` with a fresh save-data folder `savedata`, once no game of this install runs;
// returns when its quicktest map is playable. quitGame quits it. Both exported for ranges.mjs.
export async function launchGame(mode, savedata, port) {
  for (let waited = 0; gameRunning(); waited += 5) {
    if (waited === 0) console.error('a RimWorld instance of this install is running; waiting for it to exit');
    if (waited > 15 * 60) throw new SetupError('another RimWorld instance kept running for 15 minutes');
    await sleep(5000);
  }
  fs.rmSync(savedata, { recursive: true, force: true });
  fs.mkdirSync(savedata, { recursive: true });
  const args = [RUNNER, 'launch', `--mods=${MODES[mode].mods}`, `--port=${port}`, `--savedata=${savedata}`];
  if (MODES[mode].extra) args.push(`--extra=${MODES[mode].extra}`);
  try {
    await promisify(execFile)(process.execPath, args, { cwd: path.dirname(RUNNER), maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    throw new SetupError(`launch failed: ${String(e.stderr || e.message).slice(0, 500)}`);
  }
}

export async function quitGame(savedata) {
  const run = (cmd) => promisify(execFile)(process.execPath, [RUNNER, cmd, `--savedata=${savedata}`], { cwd: path.dirname(RUNNER) }).catch(() => {});
  await run('quit');
  for (let i = 0; i < 30 && gameRunning(); i++) await sleep(2000);
  if (gameRunning()) await run('stop');
  for (let i = 0; i < 30 && gameRunning(); i++) await sleep(2000);
}

/** `--name=value` arguments as {name: value} (`--name` alone is true). */
export function parseArgs(argv = process.argv.slice(2)) {
  return Object.fromEntries(argv.map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
}

/**
 * The command line of a scenario script (this one's, and targeting_scenario.mjs's with its own case table):
 * --mode, --case, --out, --port as described at the top; one JSON line per case; exit 0, 1 or 2. `tmpPrefix` names the
 * temporary folder used without --out; `args` are the parsed arguments (a script with options of its own parses them
 * first).
 */
export async function runCli(CASES, { tmpPrefix = 'amc-feature-', args = parseArgs() } = {}) {
  const mode = String(args.mode || '');
  const fail = (msg) => { console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: msg })); process.exit(2); };
  if (!MODES[mode]) fail(`--mode must be one of ${Object.keys(MODES).join(', ')}`);
  const attach = args.port !== undefined;
  const all = !args.case || args.case === 'all';
  let names = all ? Object.keys(CASES).filter((n) => CASES[n].modes.includes(mode)) : String(args.case).split(',');
  // With --port, `all` means every case that runs in the attached game; a case that launches its own games is left
  // out with a notice (named explicitly, it is a setup error below).
  if (all && attach) {
    const left = names.filter((n) => CASES[n].ownGame);
    if (left.length) console.error(`--port: leaving out ${left.join(', ')} (launches its own games; run it without --port)`);
    names = names.filter((n) => !CASES[n].ownGame);
  }
  for (const n of names) {
    if (!CASES[n]) fail(`unknown case ${n}; one of ${Object.keys(CASES).join(', ')}`);
    if (!CASES[n].modes.includes(mode)) fail(`case ${n} is not run in ${mode} mode (modes: ${CASES[n].modes.join(', ')})`);
  }
  const out = args.out ? path.resolve(String(args.out)) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const port = attach ? Number(args.port) : DEFAULT_PORT;
  const tmp = out ? null : fs.mkdtempSync(path.join(os.tmpdir(), tmpPrefix));
  const workDir = out ?? tmp;
  const savedata = path.join(workDir, `savedata-${mode}`);
  // Cases that share one game first (a freshProcess case after the others), then the cases that launch their own (after
  // the shared game has quit).
  const shared = [...names.filter((n) => !CASES[n].ownGame && !CASES[n].freshProcess), ...names.filter((n) => !CASES[n].ownGame && CASES[n].freshProcess)];
  // A freshProcess case whose game has already logged what it asserts on (an earlier attempt) asks for a new game.
  const relaunch = attach ? null : async () => { await quitGame(savedata); await launchGame(mode, savedata, port); };
  const own = names.filter((n) => CASES[n].ownGame);
  let exitCode = 0;
  const report = (n, line) => {
    console.log(JSON.stringify(line));
    if (out) fs.writeFileSync(path.join(out, `${mode}.${n}.json`), `${JSON.stringify(line)}\n`);
    if (line.setupError) exitCode = Math.max(exitCode, 2);
    else if (!line.pass) exitCode = Math.max(exitCode, 1);
  };
  const setupFailed = (cases, e) => {
    if (!(e instanceof SetupError)) throw e;
    console.log(JSON.stringify({ case: cases.join(','), mode, pass: false, setupError: String(e.message) }));
    exitCode = 2;
  };
  try {
    if (own.length && attach) throw new SetupError(`case ${own.join(',')} launches its own games: run it without --port`);
    if (shared.length) {
      try {
        if (!attach) await launchGame(mode, savedata, port);
        const backend = (await client(port).call('status', {}, 10000)).backend;
        if (backend !== MODES[mode].backend) throw new SetupError(`the game on port ${port} runs backend ${backend}, not ${MODES[mode].backend}`);
        for (const n of shared) report(n, await runCase(n, { port, mode, relaunch }, CASES));
      } catch (e) {
        setupFailed(shared, e);
      } finally {
        if (!attach) await quitGame(savedata);
      }
    }
    for (const n of own) report(n, await runCase(n, { port, mode, workDir }, CASES));
  } catch (e) {
    setupFailed(own.length ? own : names, e);
  } finally {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(exitCode);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES);
