#!/usr/bin/env node
// How an AMC turret chooses its target, checked in-game through RimTestHarness in either mode (Combat Extended or AMC
// Standalone); CE mode is the reference. Same command line, retry rule and output as feature_scenario.mjs (whose
// runCli and helpers it uses):
//
//   node DevTools/dualmode/targeting_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>] [--parity | --record-reference]
//
// A case fails only for an error or a behaviour that does not work as described; the one comparison of a random sample
// with CE (toggle-off's share of A first) is parity: written to facts.parity, never pass/fail, compared at full size with
// --parity (parity_report.mjs runs it).
//
// Hostiles are Drifters held on their cells by the harness's pawn_hold. A turret's first target is the first target
// its telemetry records (turret_timeline: the first state row with a thing target; its first sample is a row too, so a
// target taken on the turret's very first tick is seen), read before anything it launched has landed. Positions below
// are cells from the turret's centre, x east and z north; a turret's top is turned to face north (0 degrees:
// NonSnapTurretRot and the top's CurRotation) before it ticks, so "straight ahead of the barrel" is north. Cases that
// shoot for a while switch all damage off (DebugSettings.enableDamage false, put back and checked in finally), so a
// held hostile is never killed and a turret never drops its target because it died. "No new errors" means no error
// logged after the case's setup.
//
// Cases:
//   closest-first  Turret_U20mmFlak38_Base (unmanned, FCS, full magazine), prioritize closest on (its default): A 25
//                  cells straight ahead (0, 25), B 10 cells away 29 degrees off the barrel (5, 9). 10 trials (a new
//                  turret and new hostiles each time, same cells, one game): the first target is B in all 10. No new
//                  errors.
//   commitment     The same turret engages A (0, 25) alone; right after its first shot at A, B is spawned inside the
//                  focus cone 4 cells nearer, straight ahead of the barrel at (0, 21) (with CE a B at (2, 21), 5.4
//                  degrees off A, was never switched to in 2400 ticks: the cost of turning 5.4 degrees ate the one cell
//                  of advantage over MinSwitchAdvantageTiles 3, so B must stand on A's line). No launch at B within the
//                  comp's commitment time (CommitmentTicks, read from the turret's comp) after the first shot at A; no
//                  launch at B while a burst at A is running (each launch at B belongs to a burst whose burst_begin
//                  names B); the turret does switch to B (a launch at B within 2400 ticks of the first shot). The
//                  comp's MinSwitchAdvantageTiles is recorded. Damage off. No new errors.
//   toggle-off     closest-first's layout with the prioritize closest command clicked off (gizmo_click) on each new
//                  turret before it ticks, 20 trials (100 with --parity or --record-reference): how often A is first is
//                  recorded; every trial acquires A or B, the comp's flag reads false after the click and its
//                  committedTargetThingID stays -1 (the feature is not deciding). Per trial, right after its first
//                  target, the turret's own search (TryFindNewTarget) is asked 10 times, paused (`finder`: how often it
//                  returns A, B or neither), and over the case the share of A in those picks (`finderAShare`): check
//                  searchTakesBoth (both A and B are picked at least once over the case's picks: both are open to the
//                  search) and aFirstAtLeastOnce (A is some trial's first target). No new errors. Parity, not pass/fail (facts.parity; docs/TODO.md 96): the share of trials
//                  with A first against CE's reference share (baseline/targeting_toggle_off.ce.json, re-recorded with
//                  --mode=ce --case=toggle-off --record-reference, which writes the CE run's count, its trials, the
//                  date and the HEAD commit it was recorded on, recordedOnTree), the old band 6 of 20; compared in a
//                  --parity run. The first target is one random pick of that search. Measured 2026-12-07 (300 runs
//                  each way of 20 trials): A is first in 0.33 of trials without CE (the game's finder: a target's
//                  weight is how far its score is above the best score less 30) and 0.42 with CE (CE's own finder for
//                  a turret with a traverse speed: the score itself, divided by an angle factor that is the same for A
//                  and B here): a difference of design, which made the old pass/fail comparison fail about 1 run in
//                  270 (docs/TODO.md 96).
//   forced-target  Turret_20mmM61Vulcan_Base (manned by a colonist), A (0, 25) forced as its target with
//                  turret_order_attack, B nearer at (5, 9), 29 degrees off A's line: inside prioritize closest's
//                  45-degree focus cone, outside continuous firing's 10-degree cone. Two runs of 600 ticks: (1)
//                  prioritize closest and preserve ammo on, spray discipline (continuous firing) off; (2) spray
//                  discipline and preserve ammo on (spray discipline locks prioritize closest off). In each run the
//                  turret launches, every launch by the turret or its gunner targets A, and the forced target is still
//                  A at the end. Run 2 also records what the trigger hold does with the forced A alone in its cone and
//                  asserts it: one burst that never ends while A stands (no burst_begin, no burst_complete, the verb
//                  Bursting at the end; 300 shots in 600 ticks, CE and Standalone alike, before and after the rule
//                  below). The rest checks the owner's decision of 2026-12-06, "a forced target wins over continuous
//                  firing", the same in both modes:
//                  (3) as (2), a full magazine, with a held hostile C at (1, 20), inside continuous firing's cone (2.9
//                  degrees off A's line), 600 ticks: every shot of the held burst is at the forced A, none at C, the
//                  hold never ends while both stand, and the forced target stays A. (4) Right after (3), during its
//                  hold, B is forced: the forced target is B at once and at the end; the hold ends at the next shot (a
//                  burst_complete within the verb's ticksToNextBurstShot when ordered + 2 ticks); no shot at A or C
//                  from the release on; and the first shot at B comes within the def's pause after a burst
//                  (turretBurstCooldownTime), its warm-up (the larger of the gun's and the building's) and the aiming
//                  time at B's distance (modes_scenario.mjs aimDelayTicks) + 35 ticks of the release. (5) During the
//                  hold at B, A is forced again: that hold ends and A is shot within the pause, the warm-up, the
//                  aiming time at A's distance and the top's measured turn from B's bearing onto A's + 35 ticks of the
//                  release (docs/TODO.md 117: the inertial traverse's turn and A's longer aim), and after A's
//                  first shot every shot is at A (20 shots awaited); then the forced target is cleared
//                  (turret_order_attack clear), C standing in A's cone: continuous firing chains again from the next
//                  shot (the shot after the next one is at C, A's quota being long reached) and C is shot at in the
//                  300 ticks after. (6) C is removed and a held hostile D put at (3, 20), inside A's cone (8.5 degrees)
//                  but 3 cells beside A's line, outside Combat Extended's own mid-burst retarget band (about 1 + 3/L
//                  cells; docs/TODO.md 57 and 93), and preserve ammo is switched off (its redirect of a burst whose
//                  target went down is its own business: preserve-forced-down); A is forced, 20 shots go to A, none to
//                  D, then A is downed (pawn_down): in the 300 ticks after, the burst keeps firing at the downed A (at
//                  least twice ShotsPerTarget shots), none at D, and the forced target stays A. The held hostiles' cells
//                  and hostility are checked before step 6. Before the rule (RED, 2026-12-06, CE and Standalone alike):
//                  (3) 150 shots at A and 150 at C, alternating 10 and 10; (4) the hold kept walking A and C (150 and
//                  150 more), no burst_complete and no shot at B in 600 ticks; (5) with no hold at B to end, A was
//                  forced while the hold still walked A and C, which went on (C shot 4 ticks after); (6) 20 of the 40 settling shots at D, then no shot at the downed A
//                  and 46 at D. After (GREEN): (3) 300 at A, 0 at C; (4) released 1-2 ticks after the order, first shot
//                  at B 49 (Standalone) and 73 (CE) ticks after the release, none at A or C; (5) A shot 105 and 118
//                  ticks after the release of the hold at B, C shot 4 and 3 ticks after the clear (the second shot);
//                  (6) 150 shots at the downed A, 0 at D. Damage off. No new errors.
//   finder-rules   (Standalone only) Prioritize closest clicked off. Turret_U20mmFlak38_Base with only a downed hostile
//                  (pawn_down) at (0, 15), a hostile made the player's prisoner (set_guest_status) at (10, 11) and a
//                  hostile made the prisoner of another faction hostile to the player at (-10, 11) in range: no target
//                  and no launch in 600 ticks; then the other faction's prisoner is freed (set_guest_status none) and
//                  is acquired within 600 ticks (the control: only its guest status changed).
//                  Turret_U127mmMark16_indirect_Base (unmanned, FCS, its shells fly overhead) with only a held hostile
//                  at (0, 35) whose cell has a thick roof (set_roof RoofRockThick): no target and no launch in 600
//                  ticks; with the roof taken off (set_roof none) it is acquired within 600 ticks (the control). The
//                  roof is the case's own on the flat range (the walls range's thick-roofed room is walled in, so its
//                  control could not see the pawn either). No new errors. Which mechanism
//                  keeps each target out is recorded as a fact (`excludedBy`), read from the code and the def: the
//                  game's finder (AttackTargetFinder) asks HostileTo before it calls the kernel's validator
//                  (TurretTargeting.IsValid), and its NeedThreat flag (Pawn.ThreatDisabled) and NeedNotUnderThickRoof
//                  flag after it. So the downed pawn is kept out by the finder's flag (the validator has no downed
//                  rule), the player's prisoner by the finder's hostility test (a prisoner of the player is not
//                  hostile to the player; check named ...NotReachingValidator), the other faction's prisoner (hostile,
//                  not threat-disabled) by the validator's prisoner rule, and the roofed pawn by the validator's roof
//                  rule (it runs before the flag, which the kernel sets only for building.IsMortar, read and recorded).
//                  The firing arc is not here: see fire-arc-default.
//   fire-arc-default  Turret_100mmBS3_Base (manned; CompFireArc in its def, spanRange 30-180, maxSpanDeviation 90),
//                  facing north, a held hostile behind it at (8, -18) (156 degrees off its facing, outside any arc the
//                  def allows): it is acquired within 600 ticks in both modes. Combat Extended applies a firing arc
//                  only with its "arc of fire" setting on, which is off by default (CE settings are taken at their
//                  defaults; the setting is read and recorded in CE mode), and the kernel's CompFireArc admits every
//                  target, so a limited arc cannot be tested in either mode as things stand. No new errors.
//   preserve-*     Turret_U20mmSPzMarder_Base (unmanned, FCS, preserve ammo on by its def), its barrel set to its
//                  longest selectable burst (15 shots, 5 ticks apart), a held hostile A at (0, 20). Damage is off while
//                  it shoots; pawn_down turns it on for its own call only. After the first launch at A, A is downed
//                  (pawn_down), then the game is ticked one tick at a time to the burst's burst_complete and 300 ticks
//                  further. Shots are launches by the turret aimed at a thing (Combat Extended also launches its shell
//                  fragments from the turret, at cells; they are not shots). A burst's shots are those from its first
//                  shot to its burst_complete (by tick). A must stay down: it is checked right after the burst, at the
//                  end and (preserve-abort) after the follow-up burst; if it stood up again the attempt is a setup error
//                  (retried), not a result (docs/TODO.md 61; since RimTestHarness dbe06ea pawn_down keeps its pawn down).
//   preserve-abort (both) AMC_FCS_Spacer installed: at most one launch after the downing; the burst ends early (fewer
//                  launches than the burst size); exactly one burst_complete for it; right after it the verb is idle
//                  with 0 shots left; no launch at A afterwards, and 300 ticks later the turret is not warming up. Then a held hostile F of A's faction at (-8, 20): the
//                  turret fires a full burst at it, and the pause set after the aborted burst equals the pause after
//                  F's full burst and is 0.75 +- 0.02 of the def's turretBurstCooldownTime (the FCS bonus applied once).
//   abort-costs-no-round (both; Review Focus 3) the same run: the burst ended early, and the magazine afterwards is
//                  the magazine before minus launches x rounds per shot (the verb's ammoConsumedPerShotCount); the
//                  aborted burst's burst_complete carries the magazine minus its own launches x rounds per shot.
//   preserve-off   (both) the preserve ammo command clicked off (gizmo_click) first: the burst runs to its full count
//                  at the downed A, every launch of it at A.
//   preserve-retarget (both) right after the downing, a held hostile B of A's faction is spawned at (1, 15), 1 cell
//                  beside the line to A and nearer: the burst continues to its full count, every later shot of it
//                  targets B, and the turret's current target is B right after the first shot at B. (With CE a B 2
//                  cells beside, at (2, 15), was never taken, in 5 of 5 runs: the burst ended and B was shot in the next
//                  burst. Between the turret and its target CE takes a pawn only within about 1 + 3/L cells of the
//                  line, L the distance to the target as first seen (1.15 cells at 20); past the target, within 3
//                  cells of it; never behind the turret. The kernel takes one within 3 cells of the segment from the
//                  turret to the downed pawn, never behind the turret: docs/TODO.md 57.)
//   preserve-behind (both) as preserve-retarget, but B is spawned behind the turret at (1, -2), within 3 cells of the
//                  turret's cell, and is the only candidate: the burst is aborted (ends early), no shot of it at B, and
//                  right after it neither the verb's nor the turret's target is B (B is inside the gun's 3-cell minimum
//                  range, so a redirect to it would end the burst without a shot too).
//   preserve-suppress (Standalone) the gun's aim mode set to SuppressFire (its aim-mode command): the burst runs to its
//                  full count at the downed A.
//   preserve-forced-down (both) Turret_20mmM61Vulcan_Base manned, preserve ammo on, prioritize closest and spray
//                  discipline off, A (0, 25) forced (turret_order_attack). After the first shot at A, A is downed and
//                  a held hostile B of A's faction spawned at (1, 20), 1 cell beside the line; 900 ticks. The facts
//                  asserted are those CE showed (reference in the task 10 report): the burst under way continues at B,
//                  the forced target stays A, and the later bursts at the downed forced A shoot nothing (preserve ammo
//                  aborts their first shot, and a burst that begins at a downed pawn is not redirected), so the
//                  magazine stops falling.
//   gizmo-state    Turret_20mmM61Vulcan_Base (spray discipline on by default): the "Prioritize Closest" command is
//                  there and disabled while continuous firing is on, with the comp's flag false; continuous firing
//                  clicked off: the command is enabled and each click flips the flag (on, off, on); continuous firing
//                  clicked on again: the command is disabled and the flag false. No new errors.
//   spray-*        (spray discipline, shown as "Continuous Firing") Turret_20mmM61Vulcan_Base manned by a colonist, spray
//                  discipline on (its def's default), its top turned to face the cone's bearing, a full magazine (1500).
//                  Damage is off (pawn_down turns it on for its own call only), so a held hostile falls only when the
//                  case downs it and loses no health from the gun. The cone: five held hostiles 30 cells ahead at
//                  (0, 30), (-1, 30), (1, 30), (-2, 30), (2, 30) (within 4 degrees of the bearing; P0..P4 in that order).
//                  The layout faces north (the cell's `offsets` and `heading` are recorded). The numbers are read from the comp (ShotsPerTarget, CycleConeDegrees,
//                  IneffectiveTimeTicks, IneffectiveMinShots, ...) and the barrel (GetCurrentBurstCount(): the selected
//                  burst count, 20). Shots are launches by the turret or its gunner at a thing. The game is ticked one
//                  tick at a time from the first shot, reading the verb's burstShotsLeft and state, the barrel's
//                  currentRPM and the turret's burstCooldownTicksLeft after every tick.
//   spray-hold     (both) preserve ammo also set on. 360 ticks of hold (SD_HOLD_TICKS: past CE's 240-tick hunker
//                  window, docs/TODO.md 91; spray-chain and spray-outside-cone hold as long), then P0..P4 are downed 4 ticks apart: the burst
//                  holding the first shot has more shots than the selected burst count; burstShotsLeft is above 0 on
//                  every tick up to the last downing; that burst ends after the last downing (one burst through all of
//                  them) and its burst_complete comes within two shot intervals (mean of its last 10) of it; no shot at a
//                  pawn after it was downed (spray discipline's step runs before preserve ammo's, so a downed target in
//                  the cone is switched away from, not aborted on); one burst_complete; the cooldown it sets is above 0
//                  and at most the def's turretBurstCooldownTime (the Vulcan takes no FCS: the FCS bonus is the one
//                  applied by that single burst_complete); the barrel's RPM rose; the held hostiles were on their cells
//                  and hostile before the downings. CE: 129 shots in the burst, burst_complete 2 ticks after the last
//                  downing, burstShotsLeft never below 2.
//   spray-chain    (both) the same run: consecutive shots at one target form runs; every run that ends before the burst
//                  does has exactly ShotsPerTarget (10) shots, or its target was downed before the next shot; at least
//                  three switches, one on the quota and one on a downing. (CE alternates between the two nearest
//                  pawns, 10 shots each: the next cone target is the one nearest the turret, the current one left out.)
//   spray-outside-cone (both) P0..P2 only; right after the first shot a held hostile C is spawned at (19, 23), about 40
//                  degrees off: no shot at C until the held burst's burst_complete (360 ticks of hold, then P0..P2
//                  downed), and C is shot at within 900 ticks after it.
//   spray-ineffective (both) A alone at (0, 30); right after the first shot at A a held hostile B at (23, 28), outside the
//                  cone and clearly farther than A (36.2 cells against 30: unfiltered, the finder mostly takes A). A (no damage) is put on the comp's ignore list (ineffectiveTargets) no sooner than
//                  IneffectiveTimeTicks after the first shot and after at least IneffectiveMinShots shots at it; the
//                  burst ends within two shot intervals of that; B is the next target shot at, A is not shot at again
//                  in the run; the turret's TryFindNewTarget(), asked 10 times right after the mark and 10 times at the
//                  first shot at B (its pick is random), returns B every time, with A still on the list. CE: marked 90 ticks after the first shot, after 46 shots, the burst ended
//                  on the same tick.
//   hold-until-empty (both; Review Focus 3) P0..P4, magazine 60, no stack of the ammo on the map: the burst runs past the
//                  selected burst count to 60 shots, burst_complete comes with the magazine at 0 (its event's magazine
//                  0) while the cone still stands, the verb is idle with 0 shots left, no shot in the 300 ticks after;
//                  then a stack of 200 of the ammo is put down next to the gunner and within 3000 ticks the turret is
//                  reloaded or reloading (its reloading flag, the gunner on a reload job, a `reload` event or rounds in
//                  the magazine).
//   spray-save-load (both; Review Focus 4) as spray-ineffective with B1 (19, 23) and B2 (20, 22) beside it, so the burst
//                  at them is held; 10 ticks after the first shot at a B the game is saved (A on the ignore list, the
//                  verb bursting) and loaded: the toggle is as saved; the ignore list is empty after the load (the comp
//                  saves its toggle and shot count, not its ignore list, in either mode; CE shows the same); the turret
//                  fires again (its magazine falls) within 300 ticks of the load; no error during the save, the load or
//                  after. (The brief ran this case without CE only; it runs in both, CE as the reference.)
//   spray-off      (both) the continuous firing command clicked off (gizmo_click): the first burst has exactly the
//                  selected burst count (20) of shots. CE: 20.
//   step-throws    (Standalone; final review I1) a kernel feature step that throws is logged once and skipped, and
//                  cannot jam the turret. The manned Vulcan, continuous firing on, damage off; the comp's ignore list
//                  (ineffectiveTargets) is set to null on that instance only (set_member), so every step that reads it
//                  throws, as `sparks` (feature_scenario.mjs) makes its comp throw. Run 1: A (0, 25) forced
//                  (turret_order_attack), B held at (5, 9): only continuous firing's after-shot step throws (a forced
//                  target is never looked up in the list, and no search runs while a target is forced). Run 2, a new
//                  turret, A alone and not forced: the search's ignore filter and the before-shot step throw too. In
//                  each run the first burst at A has exactly the selected burst count (20) and a burst_complete follows;
//                  the forced target is still A; each step's error ("[AMC] Kernel turret step failed (<step>)") is
//                  logged exactly once in the case (Log.ErrorOnce: run 2 does not log run 1's again); no other error.
//                  Without the guards (RED, 2026-12-06): run 1 launched 901 times in 900 ticks, one shot every tick,
//                  with no burst_complete, the verb still Bursting and an error every tick; run 2 never fired (the
//                  search threw every 15 ticks). The case runs after every other case, in a game process that has
//                  logged no kernel step error yet; a retry after an attempt that logged one gets a newly launched game
//                  (docs/TODO.md 92).
//
// Every case starts from the prepared `flat` range of its mode (standalone_fire.mjs rangeGame; build the ranges first
// with `node DevTools/dualmode/ranges.mjs --mode=<mode>`): the turret stands at feature_scenario.mjs's spot (30 west and
// 60 south of the range's centre; finder-rules' overhead turret at the next spot), the positions above are fixed
// offsets from it, never turned or searched for (rangeLayout only checks that they are open), and every held hostile is
// of the Pirate faction (finder-rules' other faction excepted). No case needs a fresh quicktest game.
//
// Held hostiles: the commitment and forced-target cases also check that every held hostile is still on its spawn cell
// and still hostile to the player at the end (pawn_hold's first long use with several pawns).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, newErrors, logCursor, spawnGunner, halfSizeOf, rangeGame, sightCells } from './standalone_fire.mjs';
import { read, compRoot, caseResult, noLaunchResult, lineCells, openCell, spawnHeldHostile, startTelemetry, runCli, parseArgs, listOf, spot, TARGET_KIND, HOLD_TICKS, HOSTILE } from './feature_scenario.mjs';
import { saveAndLoad } from './reload_scenario.mjs';
import { clickModeTo, modeLabels, aimDelayTicks } from './modes_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGS = parseArgs();

const FLAK = 'Turret_U20mmFlak38_Base';
const VULCAN = 'Turret_20mmM61Vulcan_Base';
const OVERHEAD = 'Turret_U127mmMark16_indirect_Base';
const PC = 'CompTurretPrioritizeClosest';
const PC_LABEL = 'Prioritize Closest';
const SPRAY = 'CompTurretSprayDiscipline';
const PRESERVE = 'CompTurretPreserveAmmo';
const PRESERVE_LABEL = 'Preserve Ammo';
const MARDER = 'Turret_U20mmSPzMarder_Base';
const BS3 = 'Turret_100mmBS3_Base';
const BARREL = 'CompTurretBarrel';

const A_AT = { x: 0, z: 25 };
const B_AT = { x: 5, z: 9 };
const B_COMMIT_AT = { x: 0, z: 21 };
const ACQUIRE_LIMIT = 600;
const FIRST_SHOT_LIMIT = 1500;
const SWITCH_LIMIT = 2400;
const FORCED_TICKS = 600;
// forced-target's third run: a held hostile inside the 10-degree cone of the forced A (2.9 degrees off its line).
const FORCED_CONE_AT = { x: 1, z: 20 };
// forced-target's downed step: a held hostile inside the cone of A (8.5 degrees off its line) but 3 cells beside the
// line, outside Combat Extended's own mid-burst retarget band (about 1 + 3/L cells between the turret and the target,
// docs/TODO.md 57), so with CE only continuous firing could move the burst to it.
const FORCED_DOWN_CONE_AT = { x: 3, z: 20 };
// The steps after run 3: ticks each runs for, the shots at A the re-force and downed steps wait for before acting, and
// the slack on top of a pause computed from the def (the kernel scans for a target every 15 ticks, docs/TODO.md 74, plus
// the 20-tick tolerance of the timing cases).
const FORCED_STEP_TICKS = 300;
const FORCED_WAIT_LIMIT = 600;
const FORCED_SETTLE_SHOTS = 20;
const FORCED_SLACK_TICKS = 35;
const CLOSEST_TRIALS = 10;
// toggle-off's trials: 20 in a gate run; 100 with --parity (the comparison of the share of A with CE's, not part of the
// gate) and with --record-reference. The comparison is of shares (aFirst / trials), so a reference of any size serves;
// its tolerance is the old pass band's, 6 of 20 (0.3).
const TOGGLE_FULL = ARGS.parity === true || ARGS['record-reference'] === true;
const TOGGLE_TRIALS = TOGGLE_FULL ? 100 : 20;
const TOGGLE_TOLERANCE = 6;
const TOGGLE_SHARE_TOLERANCE = TOGGLE_TOLERANCE / 20;
const REFERENCE = path.join(HERE, 'baseline', 'targeting_toggle_off.ce.json');

// ------------------------------------------------------------------ helpers

const at = (c, o) => ({ x: c.x + o.x, z: c.z + o.z });

// The range the running case loaded (startRange); every layout of the case is on it.
let range = null;

/** Loads the flat range of `mode` (standalone_fire.mjs rangeGame) for the case; returns its manifest. */
async function startRange(h, mode) {
  range = await rangeGame(h, mode);
  return range;
}

// The turret cell of a layout on the case's range: the spot SPOTS[`spot`] (feature_scenario.mjs; RANGE_SPOT by default),
// with the target cells at `offsets` from it, as given (on the clear range a layout is never turned and no cell is
// searched for). Checked, not searched: every target cell lies on the range and is open, and, with `lines`, so is every
// cell between the turret's footprint and the target, on the straight line and on the game's own sight walk
// (sightCells); a cell that is not is a setup error (a range that is not as ranges.mjs builds it). The offsets are
// returned as the cell's `offsets`.
async function rangeLayout(h, def, offsets, { lines = true, spot: i = 0 } = {}) {
  if (!range) throw new SetupError('rangeLayout: no range loaded for this case (startRange)');
  const half = await halfSizeOf(h, def);
  const c = spot(range, i);
  if (!(await layoutFits(h, range, c, half, offsets, lines))) throw new SetupError(`the ${range.name} range is not open at ${JSON.stringify(offsets)} from (${c.x},${c.z}) for ${def}`);
  return { ...c, offsets };
}

async function layoutFits(h, m, c, half, offsets, lines) {
  const outside = (p) => Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) > half;
  for (const o of offsets) {
    const t = at(c, o);
    if (t.x < m.origin.x || t.z < m.origin.z || t.x >= m.origin.x + m.size || t.z >= m.origin.z + m.size) return false;
    const cells = lines ? [...lineCells(c, t), ...sightCells(c, t)].filter(outside) : [];
    const seen = new Set();
    for (const p of [...cells, t]) {
      const key = `${p.x},${p.z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!(await openCell(h, p))) return false;
    }
  }
  return true;
}

// Spawns a player turret with power, an FCS item (when it takes one) and a full magazine of its current ammo, its top
// turned north. Returns its id.
async function spawnTurret(h, def, c) {
  const t = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: 'player', power: true });
  await h.call('turret_fcs', { id: t.id }).catch(() => {}); // only turrets that take an FCS
  const ammo = (await h.thing(t.id))?.turret?.ammo?.currentAmmo;
  if (!ammo) throw new SetupError(`${def} reports no current ammo`);
  await h.call('turret_ammo', { id: t.id, ammoDef: ammo });
  await h.call('set_member', { root: `thing:${t.id}`, path: 'NonSnapTurretRot', value: 0 });
  await h.call('set_member', { root: `thing:${t.id}`, path: 'top.CurRotation', value: 0 });
  return t.id;
}

const pcFlag = (h, id) => read(h, compRoot(id, PC), 'prioritizeClosestEnabled');

// Clicks the prioritize closest command off; returns the comp's flag afterwards.
async function clickPrioritizeOff(h, id) {
  if ((await pcFlag(h, id)) === true) await h.call('gizmo_click', { id, label: PC_LABEL });
  return pcFlag(h, id);
}

// The first thing the turret targeted since telemetry started: {id, tick} or null.
async function firstTarget(h, turretId) {
  const tl = (await h.call('turret_timeline', { id: turretId, limit: 5000 })).timeline;
  const row = tl.find((r) => r.kind === 'state' && r.targetId > 0);
  return row ? { id: row.targetId, tick: row.tick } : null;
}

// Things the turret targeted since telemetry started (thing ids, in order of first appearance).
async function targetsSeen(h, turretId) {
  const tl = (await h.call('turret_timeline', { id: turretId, limit: 5000 })).timeline;
  const ids = [];
  for (const r of tl) {
    const id = r.kind === 'state' ? r.targetId : (r.kind === 'target_change' || r.kind === 'burst_begin') ? r.otherId : -1;
    if (id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

// Launches by the turret or its gunner.
async function launchesBy(h, turretId, gunner = null) {
  const ev = (await h.call('events', { type: 'launch', limit: 5000 })).events;
  return ev.filter((e) => e.other_id === turretId || (gunner != null && e.other_id === gunner));
}

const firstImpactTick = async (h) => {
  const ev = (await h.call('events', { type: 'impact', limit: 1 })).events;
  return ev.length ? ev[0].tick : null;
};

async function tickUntil(h, limit, step, done) {
  let ticked = 0;
  while (ticked < limit) {
    await h.tick(step);
    ticked += step;
    if (await done()) break;
  }
  return ticked;
}

async function destroyAll(h, ids) {
  for (const id of ids) if (id != null) await h.call('destroy_thing', { id }).catch(() => {});
}

// All damage off for a case that shoots for a while; damageOn puts it back and returns whether it reads true again.
async function damageOff(h) {
  await h.call('set_debug', { field: 'enableDamage', value: false });
}
async function damageOn(h) {
  await h.call('set_debug', { field: 'enableDamage', value: true }).catch(() => {});
  const v = await h.call('get_static', { type: 'Verse.DebugSettings', member: 'enableDamage' }).catch(() => null);
  return String(v?.value) === 'True';
}

// Where a held pawn is now and whether it is still hostile to the player, against the cell it was spawned on.
async function heldState(h, pawn) {
  const q = await h.thing(pawn.id).catch(() => null);
  const cell = q ? { x: q.x ?? q.pos?.x, z: q.z ?? q.pos?.z } : null;
  return { id: pawn.id, spawnedAt: { x: pawn.x, z: pawn.z }, now: cell, onCell: !!cell && cell.x === pawn.x && cell.z === pawn.z, hostile: q?.pawn?.hostileToPlayer === true, dead: q?.pawn?.dead ?? null, downed: q?.pawn?.downed ?? null, job: q?.pawn?.curJob ?? null };
}

// ------------------------------------------------------------------ first target (closest-first, toggle-off)

async function acquisitionTrial(h, name, c, { toggleOff }) {
  await h.call('pause');
  const a = await spawnHeldHostile(h, at(c, A_AT));
  const b = await spawnHeldHostile(h, at(c, B_AT));
  const turretId = await spawnTurret(h, FLAK, c);
  const flag = toggleOff ? await clickPrioritizeOff(h, turretId) : await pcFlag(h, turretId);
  await startTelemetry(h, `targeting_scenario-${name}`);
  let first = null;
  const ticked = await tickUntil(h, ACQUIRE_LIMIT, 5, async () => (first = await firstTarget(h, turretId)) !== null);
  const committed = await read(h, compRoot(turretId, PC), 'committedTargetThingID');
  const impactTick = await firstImpactTick(h);
  // The turret's own search asked again right after its first target (toggle-off only: with prioritize closest on the
  // search would be the comp's, which may commit): how often it takes A, B or neither now (docs/TODO.md 96).
  const finder = toggleOff ? await finderPicks(h, turretId, { x: a.x, z: a.z }, { x: b.x, z: b.z }) : null;
  await h.call('telemetry_stop').catch(() => {});
  // Evidence for a trial that goes an unexpected way (docs/TODO.md 96): each hostile as the turret left it.
  const brief = (s) => ({ onCell: s.onCell, hostile: s.hostile, dead: s.dead, downed: s.downed, job: s.job });
  const held = { a: brief(await heldState(h, a)), b: brief(await heldState(h, b)) };
  await destroyAll(h, [turretId, a.id, b.id]);
  const label = !first ? 'none' : first.id === a.id ? 'A' : first.id === b.id ? 'B' : `other:${first.id}`;
  return { first: label, tick: first?.tick ?? null, ticked, beforeImpact: !first || impactTick === null || first.tick <= impactTick, flag, committed, held, ...(finder ? { finder } : {}) };
}

// The turret's TryFindNewTarget() asked FINDER_PICKS times, the game paused (read_object; a pick changes nothing on the
// turret or its comps while prioritize closest is off, in either mode): {A, B, none, other}, by the cell of the thing it
// returns. A trial's first target is one such pick taken on a tick; these show whether, at that moment, the search
// could take A at all and at what rate, so an extreme count can be told apart from chance (docs/TODO.md 96).
const FINDER_PICKS = 10;
async function finderPicks(h, turretId, aCell, bCell) {
  const n = { A: 0, B: 0, none: 0, other: 0 };
  for (let i = 0; i < FINDER_PICKS; i++) {
    const v = (await h.call('read_object', { root: `thing:${turretId}`, path: 'TryFindNewTarget().Cell', depth: 1 })).value;
    if (v?.x === aCell.x && v?.z === aCell.z) n.A++;
    else if (v?.x === bCell.x && v?.z === bCell.z) n.B++;
    else if (!v || v.x < 0) n.none++;
    else n.other++;
  }
  return n;
}

async function trials(h, mode, name, n, opts) {
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const c = await rangeLayout(h, FLAK, [A_AT, B_AT]);
  const cursor = await logCursor(h);
  const out = [];
  for (let i = 0; i < n; i++) out.push(await acquisitionTrial(h, name, c, opts));
  return { status, c, cursor, out };
}

async function closestFirst({ port, mode }) {
  const h = client(port);
  const { status, c, cursor, out } = await trials(h, mode, 'closest-first', CLOSEST_TRIALS, { toggleOff: false });
  const errors = await newErrors(h, cursor);
  const checks = {
    prioritizeOn: out.every((t) => t.flag === true),
    firstIsBInAll: out.every((t) => t.first === 'B'),
    readBeforeImpact: out.every((t) => t.beforeImpact),
    noErrors: errors.length === 0,
  };
  return caseResult('closest-first', status.backend, checks, {
    turret: FLAK, cell: c, a: A_AT, b: B_AT, trials: out.length, firstB: out.filter((t) => t.first === 'B').length, perTrial: out,
  }, errors);
}

function readReference() {
  try { return JSON.parse(fs.readFileSync(REFERENCE, 'utf8')); } catch { return null; }
}

function gitCommit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim(); } catch { return null; }
}

async function toggleOff({ port, mode }) {
  const h = client(port);
  const ref = readReference();
  const { status, c, cursor, out } = await trials(h, mode, 'toggle-off', TOGGLE_TRIALS, { toggleOff: true });
  const errors = await newErrors(h, cursor);
  const aFirst = out.filter((t) => t.first === 'A').length;
  const picks = out.reduce((s, t) => ({ A: s.A + (t.finder?.A ?? 0), B: s.B + (t.finder?.B ?? 0), all: s.all + FINDER_PICKS }), { A: 0, B: 0, all: 0 });
  // searchTakesBoth (functional): both targets are open to the turret's own search and each is picked sometimes, over the
  // trials' FINDER_PICKS asks each (200 in a gate run; A's share is 0.33 without CE, 0.41 with: neither count is near 0
  // by chance). It fails when the far target is out of the search (out of range, out of sight, excluded).
  const checks = {
    clickedOff: out.every((t) => t.flag === false),
    everyTrialAcquired: out.every((t) => t.first === 'A' || t.first === 'B'),
    readBeforeImpact: out.every((t) => t.beforeImpact),
    notDeciding: out.every((t) => t.committed === -1),
    searchTakesBoth: picks.A > 0 && picks.B > 0,
    // aFirstAtLeastOnce (functional): the trials' own first targets include A at least once, so a defect in the first
    // acquisition alone (not in the search asked directly) fails too. A working build fails it by chance with 0 of 20:
    // 0.67^20, about 3e-4 without CE; 0.58^20, about 2e-5 with CE.
    aFirstAtLeastOnce: aFirst >= 1,
    noErrors: errors.length === 0,
  };
  // Parity (never pass/fail since the gate restructure, docs/TODO.md 96): the share of trials with A first against CE's
  // reference share, within the old band's 6 of 20. The kernel uses the game's finder (A about 0.34), CE its own (0.42):
  // a difference of design. Compared in a --parity run (100 trials); a gate run records it as a small sample.
  const aShare = out.length ? Number((aFirst / out.length).toFixed(3)) : null;
  const ceShare = ref?.aFirst !== undefined && ref?.trials ? Number((ref.aFirst / ref.trials).toFixed(3)) : null;
  const parity = {
    sample: TOGGLE_FULL ? 'full' : 'gate',
    aFirstShare: aShare, ceAFirstShare: ceShare, diff: aShare !== null && ceShare !== null ? Number((aShare - ceShare).toFixed(3)) : null,
    band: `+-${TOGGLE_SHARE_TOLERANCE} (the old pass band: ${TOGGLE_TOLERANCE} of 20)`,
    inside: aShare !== null && ceShare !== null ? Math.abs(aShare - ceShare) <= TOGGLE_SHARE_TOLERANCE + 1e-9 : null,
    ...(TOGGLE_FULL ? {} : { note: 'gate-sized run: small sample, not compared (run --parity for the comparison with CE)' }),
  };
  let recorded = null;
  if (status.backend === 'CE' && ARGS['record-reference'] && Object.values(checks).every(Boolean)) {
    // recordedOnTree is the commit checked out (HEAD) when the reference was recorded, not the commit of this script:
    // the script being recorded with may not be committed yet.
    recorded = {
      aFirst, trials: TOGGLE_TRIALS, recorded: new Date().toISOString().slice(0, 10), recordedOnTree: gitCommit(),
      note: 'recordedOnTree is the HEAD commit the reference was recorded on; the scenario script may have been uncommitted then',
      command: 'node DevTools/dualmode/targeting_scenario.mjs --mode=ce --case=toggle-off --record-reference',
    };
    fs.writeFileSync(REFERENCE, `${JSON.stringify(recorded, null, 2)}\n`);
  }
  return caseResult('toggle-off', status.backend, checks, {
    turret: FLAK, cell: c, trials: out.length, aFirst, bFirst: out.filter((t) => t.first === 'B').length,
    finderAShare: picks.all ? Number((picks.A / picks.all).toFixed(3)) : null, finderPicks: picks.all, finderA: picks.A, finderB: picks.B,
    parity, ceReference: ref, recordedReference: recorded, perTrial: out,
  }, errors);
}

// ------------------------------------------------------------------ commitment

async function commitment({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const c = await rangeLayout(h, FLAK, [A_AT, B_COMMIT_AT]);
  const cursor = await logCursor(h);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await commitmentRun(h, c, status, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  r.checks.damageRestored = restored;
  const errors = await newErrors(h, cursor);
  r.checks.noErrors = errors.length === 0;
  return caseResult('commitment', status.backend, r.checks, r.facts, errors, { launches: r.launches });
}

async function commitmentRun(h, c, status, cursor) {
  const a = await spawnHeldHostile(h, at(c, A_AT));
  const turretId = await spawnTurret(h, FLAK, c);
  await startTelemetry(h, 'targeting_scenario-commitment');
  let firstA = null;
  const ticked = await tickUntil(h, FIRST_SHOT_LIMIT, 5, async () => {
    firstA = (await launchesBy(h, turretId)).find((e) => e.target_id === a.id) ?? null;
    return firstA !== null;
  });
  if (!firstA) {
    const s = { backend: status.backend, cursor, turretId, gunner: null, target: a.id, ammoDef: null, mag0: null };
    return { noLaunch: await noLaunchResult(h, 'commitment', status.backend, s, ticked, { turret: FLAK }) };
  }
  const t0 = firstA.tick;
  const b = await spawnHeldHostile(h, at(c, B_COMMIT_AT));
  const spawnedBAt = (await h.call('status')).ticksGame;
  const root = compRoot(turretId, PC);
  const commitTicks = await read(h, root, 'CommitmentTicks');
  const minSwitch = await read(h, root, 'MinSwitchAdvantageTiles');
  const flag = await pcFlag(h, turretId);
  await tickUntil(h, SWITCH_LIMIT, 5, async () => (await launchesBy(h, turretId)).some((e) => e.target_id === b.id));
  const launches = await launchesBy(h, turretId);
  const begins = (await h.call('events', { type: 'burst_begin', id: turretId, limit: 5000 })).events;
  const completes = (await h.call('events', { type: 'burst_complete', id: turretId, limit: 5000 })).events;
  const atB = launches.filter((e) => e.target_id === b.id);
  const atA = launches.filter((e) => e.target_id === a.id);
  // The burst a launch belongs to: the last burst_begin of the turret on its tick or before. By tick, not by event order:
  // the burst_begin event is written after BeginBurst returns, and without CE the burst's first shot is fired inside
  // BeginBurst, so that shot's launch event comes first.
  const burstOf = (e) => [...begins].reverse().find((x) => x.tick <= e.tick) ?? null;
  const bInABurst = atB.filter((e) => burstOf(e)?.other_id !== b.id);
  const heldA = await heldState(h, a);
  const heldB = await heldState(h, b);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    prioritizeOn: flag === true,
    switchedToB: atB.length > 0,
    noBInCommitment: atB.every((e) => e.tick >= t0 + commitTicks),
    noBDuringABurst: bInABurst.length === 0,
    heldInPlace: heldA.onCell && heldB.onCell,
    heldHostile: heldA.hostile && heldB.hostile,
  };
  return {
    checks,
    launches: launches.length,
    facts: {
      turret: FLAK, cell: c, a: A_AT, b: B_COMMIT_AT, firstShotAtA: t0, bSpawnedAt: spawnedBAt, commitmentTicks: commitTicks,
      minSwitchAdvantageTiles: minSwitch, firstLaunchAtB: atB[0]?.tick ?? null, ticksFromFirstShotToB: atB.length ? atB[0].tick - t0 : null,
      launchesAtA: atA.length, launchesAtAAfterBSpawned: atA.filter((e) => e.tick >= spawnedBAt).length, launchesAtB: atB.length,
      bursts: begins.map((e) => ({ tick: e.tick, target: e.other_id === a.id ? 'A' : e.other_id === b.id ? 'B' : e.other_id })),
      burstCompletes: completes.map((e) => e.tick), bLaunchesOutsideABurst: bInABurst.map((e) => e.tick), heldA, heldB,
    },
  };
}

// ------------------------------------------------------------------ forced target

async function forcedTarget({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await rangeLayout(h, VULCAN, [A_AT, B_AT, { x: 0, z: -(half + 2) }, FORCED_CONE_AT, FORCED_DOWN_CONE_AT]);
  const cursor = await logCursor(h);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await forcedRuns(h, c, half, status, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  r.checks.damageRestored = restored;
  const errors = await newErrors(h, cursor);
  r.checks.noErrors = errors.length === 0;
  return caseResult('forced-target', status.backend, r.checks, r.facts, errors, { launches: r.launches });
}

async function forcedRuns(h, c, half, status, cursor) {
  const a = await spawnHeldHostile(h, at(c, A_AT));
  const b = await spawnHeldHostile(h, at(c, B_AT));
  const turretId = await spawnTurret(h, VULCAN, c);
  const colonist = await spawnGunner(h, { x: c.x, z: c.z - (half + 2) });
  const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${VULCAN}: ${JSON.stringify(m)}`);
  await h.call('pause');
  const gunner = m.pawnId;
  await h.call('turret_order_attack', { id: turretId, targetId: a.id });
  const runs = [];
  for (const [label, settings] of [['prioritize+preserve', { pc: true, preserve: true, spray: false }], ['spray+preserve', { pc: true, preserve: true, spray: true }]]) {
    await h.call('set_member', { root: compRoot(turretId, SPRAY), path: 'sprayDisciplineEnabled', value: settings.spray });
    await h.call('set_member', { root: compRoot(turretId, PRESERVE), path: 'preserveAmmo', value: settings.preserve });
    await h.call('set_member', { root: compRoot(turretId, PC), path: 'prioritizeClosestEnabled', value: settings.pc });
    await h.call('turret_ammo', { id: turretId, ammoDef: (await h.thing(turretId)).turret.ammo.currentAmmo });
    await startTelemetry(h, `targeting_scenario-forced-${label}`);
    await h.tick(FORCED_TICKS);
    const launches = await launchesBy(h, turretId, gunner);
    const forced = await read(h, `thing:${turretId}`, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
    runs.push({
      label,
      settings,
      flags: {
        pc: await pcFlag(h, turretId),
        pcActive: await read(h, compRoot(turretId, PC), 'IsEffectivelyActive'),
        spray: await read(h, compRoot(turretId, SPRAY), 'sprayDisciplineEnabled'),
        preserve: await read(h, compRoot(turretId, PRESERVE), 'preserveAmmo'),
      },
      launches: launches.length,
      atA: launches.filter((e) => e.target_id === a.id).length,
      other: launches.filter((e) => e.target_id !== a.id).map((e) => ({ tick: e.tick, target: e.target_id })).slice(0, 10),
      forcedStillA: forced === a.id,
      // What the trigger hold does with the forced A alone in its cone (recorded before and after the forced-target
      // rule; run 2 asserts it): the bursts begun and ended in the run and the verb's state at its end.
      burstBegins: (await eventsOf(h, 'burst_begin', turretId)).length,
      burstCompletes: (await eventsOf(h, 'burst_complete', turretId)).length,
      verbState: String(await read(h, `thing:${turretId}`, 'AttackVerb.state')),
    });
    await h.call('telemetry_stop').catch(() => {});
  }
  // Run 3: continuous firing with a second held hostile C inside the cone of the forced A (final review I2).
  const cone = await forcedConeRun(h, c, turretId, gunner, a, b);
  // Step 4: during that run's held burst, the player forces B (outside the cone).
  const pace = await forcedPace(h, turretId, cone.shots, at(c, B_AT), c);
  const reorder = await forcedReorderStep(h, turretId, gunner, a, b, cone.c, pace);
  const names = { [a.id]: 'A', [b.id]: 'B', [cone.c.id]: 'C' };
  // Step 5: A forced again during the hold at B, then the forced target cleared while C stands in A's cone.
  const clear = await forcedClearStep(h, turretId, gunner, a, cone.c, names, pace, at(c, A_AT));
  // Every held hostile still in place before the downed step, which removes C and downs A.
  const heldA = await heldState(h, a);
  const heldB = await heldState(h, b);
  const heldC = await heldState(h, cone.c);
  // Step 6: A forced, a hostile D inside its cone, A downed during the hold.
  const down = await forcedDownStep(h, c, turretId, gunner, a, cone.c, names);
  const total = runs.reduce((n, x) => n + x.launches, 0);
  if (total === 0) {
    await startTelemetry(h, 'targeting_scenario-forced-snapshot');
    const s = { backend: status.backend, cursor, turretId, gunner, target: a.id, ammoDef: null, mag0: null };
    return { noLaunch: await noLaunchResult(h, 'forced-target', status.backend, s, FORCED_TICKS * runs.length, { turret: VULCAN, runs }) };
  }
  const checks = {
    heldInPlace: heldA.onCell && heldB.onCell && heldC.onCell,
    heldHostile: heldA.hostile && heldB.hostile && heldC.hostile,
  };
  for (const x of runs) {
    checks[`${x.label}: launched`] = x.launches > 0;
    checks[`${x.label}: everyLaunchAtA`] = x.launches > 0 && x.atA === x.launches;
    checks[`${x.label}: forcedStillA`] = x.forcedStillA;
  }
  // The trigger hold with the forced A alone in its cone, as before the forced-target rule (both modes): one burst
  // that never ends while A stands.
  const lone = runs.find((x) => x.label === 'spray+preserve');
  checks['spray+preserve: loneForcedHoldNeverEnds'] = lone.burstCompletes === 0 && lone.verbState === 'Bursting';
  Object.assign(checks, forcedConeChecks(cone, reorder, clear, down));
  const launches = total + cone.launches + reorder.launches + clear.launches + down.launches;
  return { checks, launches, facts: { turret: VULCAN, cell: c, a: A_AT, b: B_AT, cone: FORCED_CONE_AT, downCone: FORCED_DOWN_CONE_AT, gunner, runs, coneRun: cone.facts, pace, reorder: reorder.facts, clear: clear.facts, down: down.facts, heldA, heldB, heldC } };
}

// Run 3 of forced-target: continuous firing and preserve ammo on (prioritize closest locked off), a full magazine, and
// a held hostile C at FORCED_CONE_AT, inside the cone of the forced A; FORCED_TICKS ticks. Records the shots per target,
// the runs of consecutive shots at one target, the bursts and the forced target at the end.
async function forcedConeRun(h, c, turretId, gunner, a, b) {
  await h.call('set_member', { root: compRoot(turretId, SPRAY), path: 'sprayDisciplineEnabled', value: true });
  await h.call('set_member', { root: compRoot(turretId, PRESERVE), path: 'preserveAmmo', value: true });
  await h.call('turret_ammo', { id: turretId, ammoDef: (await h.thing(turretId)).turret.ammo.currentAmmo });
  const cPawn = await heldPawn(h, at(c, FORCED_CONE_AT));
  await startTelemetry(h, 'targeting_scenario-forced-spray+cone');
  const t0 = (await h.call('status')).ticksGame;
  await h.tick(FORCED_TICKS);
  const shots = await shotsBy(h, turretId, gunner);
  const names = { [a.id]: 'A', [b.id]: 'B', [cPawn.id]: 'C' };
  const forced = await read(h, `thing:${turretId}`, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
  const current = await read(h, `thing:${turretId}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null);
  const begins = await eventsOf(h, 'burst_begin', turretId);
  const completes = await eventsOf(h, 'burst_complete', turretId);
  const state = String(await read(h, `thing:${turretId}`, 'AttackVerb.state'));
  const runs = runsOf(shots).map((x) => ({ ...x, target: names[x.target] ?? x.target }));
  return {
    c: cPawn,
    launches: shots.length,
    shots,
    names,
    facts: {
      startTick: t0, ticks: FORCED_TICKS, launches: shots.length,
      atA: shots.filter((e) => e.target_id === a.id).length,
      atC: shots.filter((e) => e.target_id === cPawn.id).length,
      atB: shots.filter((e) => e.target_id === b.id).length,
      shotsPerTarget: Number(await read(h, compRoot(turretId, SPRAY), 'ShotsPerTarget')),
      runs: runs.slice(0, 30), runCount: runs.length,
      forcedStillA: forced === a.id, forcedTarget: names[forced] ?? forced, currentTarget: names[current] ?? current,
      bursts: begins.map((e) => ({ tick: e.tick, target: names[e.other_id] ?? e.other_id })),
      burstCompletes: completes.map((e) => e.tick), verbState: state,
    },
  };
}

// The turret's pace, for the bounds of steps 4 and 5: the longest gap between two shots of run 3's hold, the pause after
// a burst (the def's turretBurstCooldownTime; the Vulcan takes no FCS), the warm-up (the larger of the gun's warmupTime
// and the building's turretBurstWarmupTime) and the aiming time at B's distance (aimDelayTicks, the kernel's formula,
// which CE's measured times match: modes_scenario.mjs). `afterRelease` bounds the first shot at a newly forced target
// after the hold on the old one ended: pause + warm-up + aim + FORCED_SLACK_TICKS.
async function forcedPace(h, turretId, shots, bCell, c) {
  const thing = `thing:${turretId}`;
  const num = async (p) => Number(await read(h, thing, p).catch(() => 0)) || 0;
  let maxGap = 0;
  for (let i = 1; i < shots.length; i++) maxGap = Math.max(maxGap, shots[i].tick - shots[i - 1].tick);
  const cooldownTicks = Math.round((await num('def.building.turretBurstCooldownTime')) * 60);
  const warmupTicks = Math.round(Math.max(await num('AttackVerb.verbProps.warmupTime'), await num('def.building.turretBurstWarmupTime.max')) * 60);
  const bCells = Math.hypot(bCell.x - c.x, bCell.z - c.z);
  const aimTicks = aimDelayTicks(bCells);
  return { maxGap, cooldownTicks, warmupTicks, bCells: Number(bCells.toFixed(2)), aimTicks, afterRelease: cooldownTicks + warmupTicks + aimTicks + FORCED_SLACK_TICKS };
}

// Step 4 of forced-target: right after run 3 (its held burst at A under way, C in A's cone), the player forces B (5, 9),
// outside the cone; FORCED_TICKS more ticks. Records the verb's state and its ticks to the next shot when ordered, the
// shots at A and C after the order, when the held burst ended (the release), when the first shot at B came and the
// forced target after. The release must come at the next shot (the verb's ticksToNextBurstShot when ordered, or the
// longest gap of the hold if that cannot be read, + 2 ticks).
async function forcedReorderStep(h, turretId, gunner, a, b, cPawn, pace) {
  const names = { [a.id]: 'A', [b.id]: 'B', [cPawn.id]: 'C' };
  const thing = `thing:${turretId}`;
  const before = {
    state: String(await read(h, thing, 'AttackVerb.state')),
    shotsLeft: Number(await read(h, thing, 'AttackVerb.burstShotsLeft')),
    ticksToNextShot: await read(h, thing, 'AttackVerb.ticksToNextBurstShot').then(Number).catch(() => null),
    mag: await magOf(h, turretId),
  };
  const releaseBound = (Number.isFinite(before.ticksToNextShot) && before.ticksToNextShot > 0 ? before.ticksToNextShot : pace.maxGap) + 2;
  await startTelemetry(h, 'targeting_scenario-forced-reorder');
  const orderTick = (await h.call('status')).ticksGame;
  const order = await h.call('turret_order_attack', { id: turretId, targetId: b.id });
  const forcedRightAfter = await read(h, thing, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
  await h.tick(FORCED_TICKS);
  const shots = await shotsBy(h, turretId, gunner);
  const completes = await eventsOf(h, 'burst_complete', turretId);
  const begins = await eventsOf(h, 'burst_begin', turretId);
  const firstB = shots.find((e) => e.target_id === b.id) ?? null;
  const firstComplete = completes.find((e) => e.tick >= orderTick) ?? null;
  const forced = await read(h, thing, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
  const oldCone = shots.filter((e) => e.target_id === a.id || e.target_id === cPawn.id);
  const releaseTick = firstComplete ? firstComplete.tick : null;
  await h.call('telemetry_stop').catch(() => {});
  return {
    launches: shots.length,
    facts: {
      orderTick, order, before, releaseBound, afterReleaseBound: pace.afterRelease,
      forcedRightAfter: names[forcedRightAfter] ?? forcedRightAfter,
      shotsAfterOrder: shots.length, atA: shots.filter((e) => e.target_id === a.id).length, atC: shots.filter((e) => e.target_id === cPawn.id).length,
      atB: shots.filter((e) => e.target_id === b.id).length,
      lastOldConeShotAfterOrder: oldCone.length ? oldCone[oldCone.length - 1].tick - orderTick : null,
      oldConeShotsAfterRelease: releaseTick === null ? null : oldCone.filter((e) => e.tick >= releaseTick).length,
      firstBurstCompleteAfterOrder: firstComplete ? firstComplete.tick - orderTick : null,
      firstShotAtBAfterOrder: firstB ? firstB.tick - orderTick : null,
      firstShotAtBAfterRelease: firstB && releaseTick !== null ? firstB.tick - releaseTick : null,
      bursts: begins.map((e) => ({ tick: e.tick - orderTick, target: names[e.other_id] ?? e.other_id })),
      burstCompletes: completes.map((e) => e.tick - orderTick).slice(0, 10),
      forcedAtEnd: names[forced] ?? forced,
      magAtEnd: await magOf(h, turretId),
    },
  };
}

// Step 5 of forced-target: during the hold at B (step 4), A is forced again (a second force-attack order during a hold:
// that hold ends and A is shot at), and once FORCED_SETTLE_SHOTS shots have gone to A, with C standing in A's cone, the
// forced target is cleared (turret_order_attack clear): continuous firing chains again from the next shot (the quota at
// A is long reached, so the shot after the next one goes to C), and C is shot at in the FORCED_STEP_TICKS after.
// Its bound (docs/TODO.md 117): A is shot within the pause, the warm-up, the aiming time at A's distance (aimDelayTicks
// at A, the most a repeated aim takes: the share kept never exceeds the whole time) and the top's turn from B's bearing
// onto A's, measured this run (from its first movement after the order to within 1 degree of the bearing from the
// turret's draw position to A's cell, read every tick), + 35 ticks of the release. Step 4's bound counts none of these for A:
// B is the target there and the top was already near its bearing.
async function forcedClearStep(h, turretId, gunner, a, cPawn, names, pace, aCell) {
  const thing = `thing:${turretId}`;
  await startTelemetry(h, 'targeting_scenario-forced-reforce');
  const reforceTick = (await h.call('status')).ticksGame;
  // The top turns about the turret's draw position (combat_scenario.mjs drawPosOf, ref-traverse's centre).
  const centre = await read(h, thing, 'DrawPos');
  if (!centre || !Number.isFinite(Number(centre.x)) || !Number.isFinite(Number(centre.z))) throw new SetupError(`no DrawPos for turret ${turretId}: ${JSON.stringify(centre)}`);
  const rot0 = Number(await read(h, thing, 'top.CurRotation').catch(() => NaN));
  await h.call('turret_order_attack', { id: turretId, targetId: a.id });
  const atAOnly = async () => (await shotsBy(h, turretId, gunner)).filter((e) => e.target_id === a.id).length >= FORCED_SETTLE_SHOTS;
  const rows = [];
  let waited = 0;
  while (waited < FORCED_WAIT_LIMIT) {
    const x = await h.call('tick_sample', { maxTicks: 5, read: [{ as: 'rot', root: thing, path: 'top.CurRotation' }] });
    waited += x.ticked;
    rows.push(...x.rows);
    if (await atAOnly()) break;
  }
  const diff = (p, q) => Math.abs(((p - q + 540) % 360) - 180);
  const cx = Number(centre.x);
  const cz = Number(centre.z);
  const bearingA = ((Math.atan2(aCell.x + 0.5 - cx, aCell.z + 0.5 - cz) * 180) / Math.PI + 360) % 360;
  const rotRows = rows.filter((r) => Number.isFinite(Number(r.rot)));
  const moved = Number.isFinite(rot0) ? rotRows.find((r) => diff(Number(r.rot), rot0) > 0.05) ?? null : null;
  const onA = rotRows.find((r) => diff(Number(r.rot), bearingA) <= 1) ?? null;
  const turnTicks = moved && onA ? Math.max(0, onA.tick - moved.tick) : 0;
  const aDist = Math.hypot(aCell.x + 0.5 - cx, aCell.z + 0.5 - cz);
  const aimAtA = aimDelayTicks(aDist);
  const reforceBound = pace.cooldownTicks + pace.warmupTicks + aimAtA + turnTicks + FORCED_SLACK_TICKS;
  const reforceShots = await shotsBy(h, turretId, gunner);
  const reforceCompletes = await eventsOf(h, 'burst_complete', turretId);
  const firstA = reforceShots.find((e) => e.target_id === a.id) ?? null;
  const releaseB = reforceCompletes.find((e) => e.tick >= reforceTick) ?? null;
  const settled = (await atAOnly());
  await startTelemetry(h, 'targeting_scenario-forced-clear');
  const clearTick = (await h.call('status')).ticksGame;
  await h.call('turret_order_attack', { id: turretId, clear: true });
  const forcedAfterClear = await read(h, thing, 'ForcedTarget.IsValid').catch(() => null);
  await h.tick(FORCED_STEP_TICKS);
  const shots = await shotsBy(h, turretId, gunner);
  const firstCIndex = shots.findIndex((e) => e.target_id === cPawn.id);
  await h.call('telemetry_stop').catch(() => {});
  return {
    launches: reforceShots.length + shots.length,
    facts: {
      reforce: {
        waited, settled, shots: reforceShots.length,
        atA: reforceShots.filter((e) => e.target_id === a.id).length,
        atOthers: reforceShots.filter((e) => e.target_id !== a.id).map((e) => ({ tick: e.tick - reforceTick, target: names[e.target_id] ?? e.target_id })).slice(0, 10),
        releaseOfOldHold: releaseB ? releaseB.tick - reforceTick : null,
        firstShotAtA: firstA ? firstA.tick - reforceTick : null,
        firstShotAtAAfterRelease: firstA && releaseB ? firstA.tick - releaseB.tick : null,
        afterReleaseBound: reforceBound,
        bound: { cooldownTicks: pace.cooldownTicks, warmupTicks: pace.warmupTicks, aDistance: Number(aDist.toFixed(2)), aimAtA, turnTicks, slack: FORCED_SLACK_TICKS, rot0: Number.isFinite(rot0) ? Number(rot0.toFixed(2)) : null, bearingA: Number(bearingA.toFixed(2)), topOnAAt: onA ? onA.tick - reforceTick : null, topMovedAt: moved ? moved.tick - reforceTick : null },
        atAAfterFirstA: firstA ? reforceShots.filter((e) => e.tick >= firstA.tick && e.target_id !== a.id).length : null,
      },
      clearTick, forcedValidAfterClear: forcedAfterClear,
      shotsAfterClear: shots.length,
      atA: shots.filter((e) => e.target_id === a.id).length,
      atC: shots.filter((e) => e.target_id === cPawn.id).length,
      firstCIndex, firstShotAtC: firstCIndex >= 0 ? shots[firstCIndex].tick - clearTick : null,
      runs: runsOf(shots).map((x) => ({ ...x, target: names[x.target] ?? x.target, first: x.first - clearTick, last: x.last - clearTick })).slice(0, 12),
    },
  };
}

// Step 6 of forced-target: C (inside Combat Extended's own retarget band) is removed and a held hostile D is put at
// FORCED_DOWN_CONE_AT, inside A's cone but outside that band; preserve ammo is switched off (its own redirect of a burst
// whose target went down is preserve ammo's business, not continuous firing's: preserve-forced-down). A is forced again,
// and once FORCED_SETTLE_SHOTS shots have gone to A it is downed (pawn_down); FORCED_STEP_TICKS more ticks: the burst
// keeps firing at the downed A (as vanilla keeps shooting a forced downed pawn), none at D, and the forced target stays A.
async function forcedDownStep(h, c, turretId, gunner, a, cPawn, names) {
  const thing = `thing:${turretId}`;
  await destroyAll(h, [cPawn.id]);
  const d = await heldPawn(h, at(c, FORCED_DOWN_CONE_AT));
  const all = { ...names, [d.id]: 'D' };
  await h.call('set_member', { root: compRoot(turretId, PRESERVE), path: 'preserveAmmo', value: false });
  await h.call('turret_ammo', { id: turretId, ammoDef: (await h.thing(turretId)).turret.ammo.currentAmmo });
  await startTelemetry(h, 'targeting_scenario-forced-down-settle');
  await h.call('turret_order_attack', { id: turretId, targetId: a.id });
  const atAEnough = async () => (await shotsBy(h, turretId, gunner)).filter((e) => e.target_id === a.id).length >= FORCED_SETTLE_SHOTS;
  const waited = await tickUntil(h, FORCED_WAIT_LIMIT, 5, atAEnough);
  const settleShots = await shotsBy(h, turretId, gunner);
  if (!(await atAEnough())) {
    return { launches: settleShots.length, facts: { settled: false, waited, settleShots: settleShots.length, settleTargets: [...new Set(settleShots.map((e) => all[e.target_id] ?? e.target_id))] } };
  }
  await startTelemetry(h, 'targeting_scenario-forced-down');
  const downTick = (await h.call('status')).ticksGame;
  const downed = await downPawn(h, a.id);
  const seen = await stillDown(h, a.id, 'right after pawn_down');
  await h.tick(FORCED_STEP_TICKS);
  await stillDown(h, a.id, 'at the end of the downed step', seen);
  const shots = await shotsBy(h, turretId, gunner);
  const completes = await eventsOf(h, 'burst_complete', turretId);
  const forced = await read(h, thing, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
  const state = String(await read(h, thing, 'AttackVerb.state'));
  const heldD = await heldState(h, d);
  await h.call('telemetry_stop').catch(() => {});
  return {
    launches: settleShots.length + shots.length,
    facts: {
      settled: true, waited, settleShots: settleShots.length,
      settleAtD: settleShots.filter((e) => e.target_id === d.id).length,
      downTick, downed: downed?.downed ?? downed, downSeen: seen,
      shotsAfterDown: shots.length,
      atA: shots.filter((e) => e.target_id === a.id).length,
      atD: shots.filter((e) => e.target_id === d.id).length,
      others: shots.filter((e) => e.target_id !== a.id).map((e) => ({ tick: e.tick - downTick, target: all[e.target_id] ?? e.target_id })).slice(0, 10),
      burstCompletes: completes.map((e) => e.tick - downTick).slice(0, 10),
      verbState: state,
      forcedStillA: forced === a.id, forcedTarget: all[forced] ?? forced,
      heldD,
    },
  };
}

// The checks of forced-target's run 3 and steps 4 to 6: the forced target wins over continuous firing (the owner's
// decision of 2026-12-06, the same in both modes). Before that rule CE and Standalone alike walked the cone: run 3
// alternated between A and C, 10 shots each (150 and 150 in 600 ticks), and after the order of step 4 the hold kept
// walking A and C (150 and 150 more) with no burst_complete and no shot at B.
function forcedConeChecks(cone, reorder, clear, down) {
  const f = cone.facts;
  const r = reorder.facts;
  const k = clear.facts;
  const d = down.facts;
  const rf = k.reforce;
  return {
    // Run 3: every shot of the held burst at the forced A, none at C; the hold goes on (A and C stand in the cone).
    'spray+cone: launched': f.launches > 0,
    'spray+cone: forcedStillA': f.forcedStillA,
    'spray+cone: everyShotAtForcedA': f.launches > 0 && f.atA === f.launches,
    'spray+cone: noShotAtConePawnC': f.atC === 0,
    'spray+cone: holdNeverEnds': f.burstCompletes.length === 0 && f.verbState === 'Bursting',
    // Step 4: a new order ends the hold at the next shot, nothing more goes to the old cone, and B is shot at within the
    // pause, warm-up and aim the def gives.
    'reorder: holdingWhenOrdered': r.before.state === 'Bursting',
    'reorder: forcedIsBRightAfter': r.forcedRightAfter === 'B',
    'reorder: forcedIsBAtEnd': r.forcedAtEnd === 'B',
    'reorder: holdEndsAtTheNextShot': r.firstBurstCompleteAfterOrder !== null && r.firstBurstCompleteAfterOrder <= r.releaseBound,
    'reorder: noOldConeShotAfterRelease': r.oldConeShotsAfterRelease === 0,
    'reorder: shotAtBWithinPauseWarmupAndAim': r.firstShotAtBAfterRelease !== null && r.firstShotAtBAfterRelease <= r.afterReleaseBound,
    // Step 5: forcing A during the hold at B ends that hold the same way and A is shot at; clearing the forced target
    // then gives continuous firing back its chain from the next shot.
    'reforce: holdAtBEndsAndAIsShot': rf.releaseOfOldHold !== null && rf.firstShotAtAAfterRelease !== null && rf.firstShotAtAAfterRelease <= rf.afterReleaseBound,
    'reforce: onlyAAfterItsFirstShot': rf.settled && rf.atAAfterFirstA === 0,
    'clear: forcedTargetCleared': k.forcedValidAfterClear === false,
    'clear: chainResumesAtC': k.atC > 0 && k.firstCIndex >= 0 && k.firstCIndex <= 1,
    // Step 6: the forced A downed during the hold: the burst keeps firing at it, none at D, the forced target stays A.
    'down: settledOnA': d.settled === true && d.settleAtD === 0,
    'down: firingContinuesAtDownedA': d.settled === true && d.atA >= 2 * f.shotsPerTarget,
    'down: noShotAtConePawnD': d.settled === true && d.atD === 0,
    'down: forcedStillA': d.forcedStillA === true,
  };
}

// ------------------------------------------------------------------ finder rules (Standalone)

const DOWNED_AT = { x: 0, z: 15 };
const PRISONER_AT = { x: 10, z: 11 };
const OTHER_PRISONER_AT = { x: -10, z: 11 };
const ROOFED_AT = { x: 0, z: 35 };

// Which mechanism keeps each finder-rules target out, read from the code (AttackTargetFinder.BestAttackTarget's
// validator, decompiled: HostileTo, then the caller's validator, then NeedNotUnderThickRoof, line of sight, then the
// NeedThreat/NeedAutoTargetable test Pawn.ThreatDisabled; GenHostility.HostileTo; TurretTargeting.Find and IsValid).
const EXCLUDED_BY = {
  downed: { by: 'finder flag', how: 'NeedThreat/NeedAutoTargetable: Pawn.ThreatDisabled is true for a downed pawn; TurretTargeting.IsValid has no downed rule' },
  playerPrisoner: { by: 'finder hostility test', how: "GenHostility.HostileTo is false for a pawn whose host faction is the turret's (the player's), and the finder asks it before calling the validator; IsValid's prisoner rule is not reached" },
  otherFactionPrisoner: { by: 'validator rule', how: "hostile to the player (its host faction is hostile too), not threat-disabled; TurretTargeting.IsValid refuses any prisoner for a player turret" },
  thickRoof: { by: 'validator rule', how: "TurretTargeting.IsValid refuses a pawn under a thick roof when the gun's shells fly overhead; the finder calls the validator before its NeedNotUnderThickRoof test, which Find sets only when building.IsMortar (recorded as isMortar)" },
};

async function finderRules({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const cursor = await logCursor(h);
  const flak = await finderFlak(h);
  const overhead = await finderOverhead(h);
  const errors = await newErrors(h, cursor);
  const checks = {
    flakToggledOff: flak.flag === false,
    downedIsDowned: flak.downed.downed === true,
    playerPrisonerIsPrisoner: flak.prisoner.isPrisoner === true,
    // Kept out by the finder's hostility test, before the validator: this check does not reach IsValid's prisoner rule.
    playerPrisonerNotHostileNotReachingValidator: flak.prisoner.hostileToPlayer === false,
    otherPrisonerIsHostilePrisoner: flak.otherPrisoner.isPrisoner === true && flak.otherPrisoner.hostileToPlayer === true && flak.otherHost !== flak.otherOwnFaction,
    neverAcquiresDownedOrPrisoners: flak.targets.length === 0 && flak.launches === 0,
    freedPrisonerIsFree: flak.freed.isPrisoner === false && flak.freed.hostileToPlayer === true,
    freedPrisonerAcquired: flak.control === flak.otherId,
    overheadFliesOverhead: overhead.fliesOverhead === true,
    overheadToggledOff: overhead.flag === false,
    roofIsThick: overhead.roof.cells?.[0]?.thick === true,
    neverAcquiresUnderThickRoof: overhead.targets.length === 0 && overhead.launches === 0,
    roofControlAcquired: overhead.control === overhead.targetId,
    noErrors: errors.length === 0,
  };
  return caseResult('finder-rules', status.backend, checks, { flak, overhead, excludedBy: EXCLUDED_BY }, errors);
}

// The name of a hostile faction other than the pawn's own: hostile pawns are spawned (spawn_pawn hostile picks a random
// enemy faction) until one belongs to another faction, then removed.
async function otherHostileFaction(h, pawnId, cell) {
  const own = await read(h, `thing:${pawnId}`, 'Faction.Name');
  for (let i = 0; i < 20; i++) {
    const t = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', x: cell.x, z: cell.z });
    const name = await read(h, `thing:${t.id}`, 'Faction.Name');
    const relation = await read(h, `thing:${t.id}`, 'Faction.PlayerRelationKind');
    await h.call('destroy_thing', { id: t.id }).catch(() => {});
    if (name !== own && String(relation) === 'Hostile') return { own, other: name };
  }
  throw new SetupError(`no hostile faction other than ${own} found`);
}

async function finderFlak(h) {
  const c = await rangeLayout(h, FLAK, [DOWNED_AT, PRISONER_AT, OTHER_PRISONER_AT]);
  const [downedAt, prisonerAt, otherAt] = c.offsets;
  await h.call('pause');
  const d = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: HOSTILE, ...at(c, downedAt) });
  const downed = await h.call('pawn_down', { id: d.id });
  const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: HOSTILE, ...at(c, prisonerAt) });
  const prisoner = await h.call('set_guest_status', { id: p.id, status: 'Prisoner', faction: 'player' });
  await h.call('pawn_hold', { id: p.id, ticks: HOLD_TICKS });
  // A prisoner of another faction that is hostile to the player: hostile to the player itself, so the finder passes it
  // to the validator, whose prisoner rule must keep it out.
  const o = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: HOSTILE, ...at(c, otherAt) });
  const factions = await otherHostileFaction(h, o.id, at(c, otherAt));
  const otherPrisoner = await h.call('set_guest_status', { id: o.id, status: 'Prisoner', faction: factions.other });
  await h.call('pawn_hold', { id: o.id, ticks: HOLD_TICKS });
  const turretId = await spawnTurret(h, FLAK, c);
  const flag = await clickPrioritizeOff(h, turretId);
  await startTelemetry(h, 'targeting_scenario-finder-flak');
  await h.tick(ACQUIRE_LIMIT);
  const targets = await targetsSeen(h, turretId);
  const launches = (await launchesBy(h, turretId)).length;
  // The control: the same pawn, freed, on the same cell.
  const freed = await h.call('set_guest_status', { id: o.id, status: 'none' });
  let control = null;
  await tickUntil(h, ACQUIRE_LIMIT, 5, async () => (control = (await firstTarget(h, turretId))?.id ?? null) !== null);
  const prisonerAfter = await h.thing(p.id).catch(() => null);
  const otherHeld = await heldState(h, o);
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, d.id, p.id, o.id]);
  return {
    turret: FLAK, cell: c, flag, downed, prisoner, prisonerHostileAfter: prisonerAfter?.pawn?.hostileToPlayer ?? null,
    otherOwnFaction: factions.own, otherHost: factions.other, otherPrisoner, freed, otherId: o.id, otherHeld,
    targets, launches, control,
  };
}

async function finderOverhead(h) {
  const c = await rangeLayout(h, OVERHEAD, [ROOFED_AT], { lines: false, spot: 1 });
  await h.call('pause');
  const t = at(c, c.offsets[0]);
  const roof = await h.call('set_roof', { x: t.x, z: t.z, roof: 'RoofRockThick' });
  const pawn = await spawnHeldHostile(h, t);
  const turretId = await spawnTurret(h, OVERHEAD, c);
  // Verb.ProjectileFliesOverhead() is an extension method; it reads this flag of the verb's projectile.
  const fliesOverhead = await read(h, `thing:${turretId}`, 'AttackVerb.Projectile.projectile.flyOverhead');
  // Whether the kernel's search also sets the finder's NeedNotUnderThickRoof flag (TurretTargeting.Find).
  const isMortar = await read(h, `thing:${turretId}`, 'def.building.IsMortar');
  const flag = await clickPrioritizeOff(h, turretId);
  await startTelemetry(h, 'targeting_scenario-finder-overhead');
  await h.tick(ACQUIRE_LIMIT);
  const targets = await targetsSeen(h, turretId);
  const launches = (await launchesBy(h, turretId)).length;
  const unroof = await h.call('set_roof', { x: t.x, z: t.z, roof: 'none' });
  let control = null;
  await tickUntil(h, ACQUIRE_LIMIT, 5, async () => (control = (await firstTarget(h, turretId))?.id ?? null) !== null);
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, pawn.id]);
  return { turret: OVERHEAD, cell: c, fliesOverhead, isMortar, flag, roof, unroofed: unroof.cells?.[0]?.roof ?? null, targetId: pawn.id, targets, launches, control };
}

// ------------------------------------------------------------------ gizmo state

async function gizmoState({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await rangeLayout(h, VULCAN, [{ x: 0, z: half + 2 }], { lines: false });
  const cursor = await logCursor(h);
  const id = (await h.call('spawn_thing', { defName: VULCAN, x: c.x, z: c.z, faction: 'player', power: true })).id;
  const look = async () => {
    const gs = (await h.call('gizmos', { id })).gizmos;
    const pc = gs.find((g) => g.label === PC_LABEL) ?? null;
    const spray = gs.find((g) => /^Continuous Firing/.test(g.label)) ?? null;
    return {
      pcCommand: pc ? { disabled: pc.disabled, disabledReason: pc.disabledReason || null } : null,
      sprayLabel: spray?.label ?? null,
      flag: await pcFlag(h, id),
      spray: await read(h, compRoot(id, SPRAY), 'sprayDisciplineEnabled'),
    };
  };
  const steps = [];
  const step = async (label, click) => {
    if (click) await h.call('gizmo_click', { id, label: click });
    await h.tick(1);
    steps.push({ label, ...(await look()) });
    return steps[steps.length - 1];
  };
  const s0 = await step('start');
  const s1 = await step('continuous firing off', s0.sprayLabel);
  const s2 = await step('prioritize clicked (1)', PC_LABEL);
  const s3 = await step('prioritize clicked (2)', PC_LABEL);
  const s4 = await step('prioritize clicked (3)', PC_LABEL);
  const s5 = await step('continuous firing on', s4.sprayLabel);
  const errors = await newErrors(h, cursor);
  await destroyAll(h, [id]);
  const checks = {
    commandExists: s0.pcCommand !== null,
    lockedWhileSprayOn: s0.spray === true && s0.pcCommand?.disabled === true && s0.flag === false,
    enabledWithSprayOff: s1.spray === false && s1.pcCommand?.disabled === false,
    clickTurnsOn: s2.flag === true,
    clickTurnsOff: s3.flag === false,
    clickTurnsOnAgain: s4.flag === true,
    lockedAgainWithSprayOn: s5.spray === true && s5.pcCommand?.disabled === true && s5.flag === false,
    noErrors: errors.length === 0,
  };
  return caseResult('gizmo-state', status.backend, checks, { turret: VULCAN, steps }, errors);
}

// ------------------------------------------------------------------ fire arc at the default settings

const BEHIND_AT = { x: 8, z: -18 };

async function fireArcDefault({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, BS3);
  const gunnerAt = { x: 0, z: -(half + 2) };
  const c = await rangeLayout(h, BS3, [BEHIND_AT, gunnerAt]);
  const cursor = await logCursor(h);
  const pawn = await spawnHeldHostile(h, at(c, BEHIND_AT));
  const turretId = await spawnTurret(h, BS3, c);
  const colonist = await spawnGunner(h, at(c, gunnerAt));
  const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${BS3}: ${JSON.stringify(m)}`);
  await h.call('pause');
  const rotation = await read(h, `thing:${turretId}`, 'Rotation.AsInt');
  const arcRoot = compRoot(turretId, 'CompFireArc');
  const arc = { spanRange: await read(h, arcRoot, 'Props.spanRange'), maxSpanDeviation: await read(h, arcRoot, 'Props.maxSpanDeviation') };
  const ceArcOfFire = status.backend === 'CE' ? await read(h, 'static:CombatExtended.Controller', 'settings.EnableArcOfFire') : null;
  await startTelemetry(h, 'targeting_scenario-fire-arc');
  let first = null;
  await tickUntil(h, ACQUIRE_LIMIT, 5, async () => (first = await firstTarget(h, turretId)) !== null);
  const held = await heldState(h, pawn);
  await h.call('telemetry_stop').catch(() => {});
  const errors = await newErrors(h, cursor);
  await destroyAll(h, [turretId, pawn.id, colonist.id]);
  const checks = {
    facingNorth: Number(rotation) === 0,
    arcLimitedByDef: Number(arc.maxSpanDeviation) < 180,
    acquiredBehind: first?.id === pawn.id,
    heldInPlace: held.onCell && held.hostile,
    noErrors: errors.length === 0,
  };
  if (status.backend === 'CE') checks.ceArcOfFireOffByDefault = String(ceArcOfFire) === 'false' || ceArcOfFire === false;
  const degreesOff = Math.round((Math.atan2(BEHIND_AT.x, BEHIND_AT.z) * 180) / Math.PI);
  return caseResult('fire-arc-default', status.backend, checks, {
    turret: BS3, cell: c, target: BEHIND_AT, degreesOffFacing: degreesOff, rotation, arc, ceArcOfFire, firstTarget: first, held,
  }, errors);
}

// ------------------------------------------------------------------ preserve ammo

const PA_A_AT = { x: 0, z: 20 };
const PA_B_AT = { x: 1, z: 15 };
const PA_BEHIND_AT = { x: 1, z: -2 };
const PA_F_AT = { x: -8, z: 20 };
const PA_FIRST_LIMIT = 1500;
const PA_BURST_LIMIT = 600;
const PA_AFTER_TICKS = 300;
const PA_FOLLOW_LIMIT = 1500;
const FD_B_AT = { x: 1, z: 20 };
const FD_TICKS = 900;
const SPACER = 'AMC_FCS_Spacer';
// AMC_FCS_Spacer shortens the pause after a burst to 0.75 of the def's (fcs-cooldown); applied twice it would be 0.56.
const SPACER_COOLDOWN_RANGE = [0.70, 0.80];

// A held pawn of `faction` (a faction's name or def name; `hostile` for a random enemy faction), Pirate by default.
async function heldPawn(h, cell, faction = HOSTILE) {
  const pawn = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction, x: cell.x, z: cell.z });
  const held = await h.call('pawn_hold', { id: pawn.id, ticks: HOLD_TICKS });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${pawn.id}: ${JSON.stringify(held)}`);
  return pawn;
}
const factionName = (h, id) => read(h, `thing:${id}`, 'Faction.Name');

// pawn_down with damage on for that call only (with damage off DamageUntilDowned does no damage); damage is off after.
async function downPawn(h, id) {
  await h.call('set_debug', { field: 'enableDamage', value: true });
  try {
    return await h.call('pawn_down', { id });
  } finally {
    await h.call('set_debug', { field: 'enableDamage', value: false });
  }
}

// A case that relies on a downed pawn staying down checks it: a pawn that stood up again makes the attempt a setup error
// (retried by the usual rule), not a failure or a pass (docs/TODO.md 61). Returns the downed checks made, for the facts.
async function stillDown(h, id, when, seen = []) {
  const q = await h.thing(id).catch(() => null);
  const downed = q?.pawn?.downed === true;
  seen.push({ when, tick: (await h.call('status')).ticksGame, downed });
  if (!downed) throw new SetupError(`pawn ${id} is no longer downed ${when} (docs/TODO.md 61): ${JSON.stringify(q?.pawn ?? null)}`);
  return seen;
}

// Sets the turret's barrel to its longest selectable burst; returns the burst size the barrel now gives.
async function longestBurst(h, id) {
  const counts = await read(h, compRoot(id, BARREL), 'Extension.selectableBurstCounts');
  const list = (Array.isArray(counts) ? counts : counts?.items ?? []).map(Number);
  if (!list.length) return null;
  await h.call('set_member', { root: compRoot(id, BARREL), path: 'selectedBurstCountIndex', value: list.indexOf(Math.max(...list)) });
  return Number(await read(h, compRoot(id, BARREL), 'GetCurrentBurstCount()'));
}

// Shots by the turret or its gunner: launches aimed at a thing. Combat Extended's shell fragments are launched from
// the turret too, at cells (target_id 0); they are not shots and take no round.
const shotsBy = async (h, turretId, gunner = null) => (await launchesBy(h, turretId, gunner)).filter((e) => e.target_id > 0);
const magOf = async (h, id) => (await h.thing(id)).turret.ammo.magCount;
const eventsOf = async (h, type, id) => (await h.call('events', { type, id, limit: 5000 })).events;
const preserveFlag = (h, id) => read(h, compRoot(id, PRESERVE), 'preserveAmmo');

async function clickPreserveOff(h, id) {
  if ((await preserveFlag(h, id)) === true) await h.call('gizmo_click', { id, label: PRESERVE_LABEL });
  return preserveFlag(h, id);
}

// One preserve-ammo run on the Marder (see the header). Returns {noLaunch} or {status, cursor, facts, ...} for the
// case's checks. Damage is off throughout (put back by the caller's finally).
async function preserveRun(h, name, { off = false, aimMode = null, beside = null, follow = false, fcs = null }) {
  const status = await h.call('status');
  const c = await rangeLayout(h, MARDER, [PA_A_AT, ...(beside ? [beside] : []), ...(follow ? [PA_F_AT] : [])]);
  const cursor = await logCursor(h);
  const a = await heldPawn(h, at(c, PA_A_AT));
  const turretId = await spawnTurret(h, MARDER, c);
  if (fcs) {
    const installed = await h.call('turret_fcs', { id: turretId, defName: fcs, replace: true });
    if (installed.fcs !== fcs) throw new SetupError(`turret_fcs did not install ${fcs}: ${JSON.stringify(installed)}`);
  }
  const burstSize = await longestBurst(h, turretId);
  if (!(burstSize >= 8)) throw new SetupError(`${MARDER}: longest selectable burst ${burstSize}, at least 8 needed`);
  // Through the gun's aim-mode command, as a player sets it (modes_scenario.mjs).
  if (aimMode) await clickModeTo(h, turretId, modeLabels(status.backend), 'aim', aimMode);
  const aim = await read(h, compRoot(turretId, 'CompFireModes'), 'CurrentAimMode');
  const preserve = off ? await clickPreserveOff(h, turretId) : await preserveFlag(h, turretId);
  const roundsPerShot = Number(await read(h, `thing:${turretId}`, 'AttackVerb.verbProps.ammoConsumedPerShotCount'));
  const cooldownDefTicks = Math.round(Number(await read(h, `thing:${turretId}`, 'def.building.turretBurstCooldownTime')) * 60);
  const mag0 = await magOf(h, turretId);
  await startTelemetry(h, `targeting_scenario-${name}`);
  let first = null;
  const ticked = await tickUntil(h, PA_FIRST_LIMIT, 1, async () => (first = (await shotsBy(h, turretId)).find((e) => e.target_id === a.id) ?? null) !== null);
  if (!first) {
    const s = { backend: status.backend, cursor, turretId, gunner: null, target: a.id, ammoDef: null, mag0 };
    return { noLaunch: await noLaunchResult(h, name, status.backend, s, ticked, { turret: MARDER }) };
  }
  // The game is paused between harness calls: the downing comes after the tick of the first launch, before the next.
  const down = await downPawn(h, a.id);
  if (down.downed !== true) throw new SetupError(`pawn_down did not down ${a.id}: ${JSON.stringify(down)}`);
  const b = beside ? await heldPawn(h, at(c, beside), await factionName(h, a.id)) : null;
  let complete = null;
  let targetAtFirstB = null;
  await tickUntil(h, PA_BURST_LIMIT, 1, async () => {
    if (b && targetAtFirstB === null && (await shotsBy(h, turretId)).some((e) => e.target_id === b.id)) {
      targetAtFirstB = await read(h, `thing:${turretId}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null);
    }
    complete = (await eventsOf(h, 'burst_complete', turretId)).find((e) => e.tick >= first.tick) ?? null;
    return complete !== null;
  });
  // Straight after the tick the burst completed on.
  const verbAfter = {
    state: await read(h, `thing:${turretId}`, 'AttackVerb.state'),
    shotsLeft: await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft'),
    cooldownTicksLeft: await read(h, `thing:${turretId}`, 'burstCooldownTicksLeft'),
    turretTarget: await read(h, `thing:${turretId}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null),
    verbTarget: await read(h, `thing:${turretId}`, 'AttackVerb.currentTarget.Thing.thingIDNumber').catch(() => null),
  };
  const magAtComplete = await magOf(h, turretId);
  const downChecks = await stillDown(h, a.id, 'right after the burst');
  await h.tick(PA_AFTER_TICKS);
  await stillDown(h, a.id, `${PA_AFTER_TICKS} ticks after the burst`, downChecks);
  const endTick = (await h.call('status')).ticksGame;
  const launches = await shotsBy(h, turretId);
  const completes = (await eventsOf(h, 'burst_complete', turretId)).filter((e) => e.tick >= first.tick);
  const magAfter = await magOf(h, turretId);
  const warmupAfter = await read(h, `thing:${turretId}`, 'burstWarmupTicksLeft');
  const inBurst = complete ? launches.filter((e) => e.tick >= first.tick && e.tick <= complete.tick) : [];
  const run = {
    status, cursor, turretId, a, b, burstSize, aim, preserve, roundsPerShot, cooldownDefTicks, mag0, first, down,
    complete, verbAfter, magAtComplete, magAfter, warmupAfter, launches, completes, inBurst, targetAtFirstB, endTick,
    facts: {
      turret: MARDER, cell: c, a: PA_A_AT, b: beside, burstSize, aim, preserve, roundsPerShot, mag0,
      firstLaunchTick: first.tick, downed: down.downed, burstCompleteTick: complete?.tick ?? null,
      burstCompleteMag: complete?.f2 ?? null, magAtComplete, magAfter, verbAfter, warmupAfter, cooldownDefTicks,
      launches: launches.length, launchesInBurst: inBurst.length,
      afterDown: launches.filter((e) => e.tick > first.tick).map((e) => ({ tick: e.tick, target: e.target_id === a.id ? 'A' : b && e.target_id === b.id ? 'B' : e.target_id })),
      burstCompletes: completes.map((e) => ({ tick: e.tick, cooldown: e.f1, mag: e.f2 })), targetAtFirstB,
      heldB: b ? await heldState(h, b) : null,
      ids: { a: a.id, b: b?.id ?? null },
      factions: { a: await factionName(h, a.id), b: b ? await factionName(h, b.id) : null },
      downChecks,
    },
  };
  if (follow) {
    const f = await heldPawn(h, at(c, PA_F_AT), await factionName(h, a.id));
    let fComplete = null;
    let fCooldown = null;
    await tickUntil(h, PA_FOLLOW_LIMIT, 1, async () => {
      const atF = (await shotsBy(h, turretId)).filter((e) => e.target_id === f.id);
      fComplete = atF.length ? (await eventsOf(h, 'burst_complete', turretId)).find((e) => e.tick >= atF[0].tick) ?? null : null;
      if (fComplete) fCooldown = await read(h, `thing:${turretId}`, 'burstCooldownTicksLeft');
      return fComplete !== null;
    });
    await stillDown(h, a.id, 'at the end of the follow-up', downChecks);
    const atF = (await shotsBy(h, turretId)).filter((e) => e.target_id === f.id && (!fComplete || e.tick <= fComplete.tick));
    run.follow = { f, complete: fComplete, cooldownTicksLeft: fCooldown, launches: atF.length, held: await heldState(h, f) };
    run.facts.follow = { at: PA_F_AT, launches: atF.length, completeTick: fComplete?.tick ?? null, cooldownTicksLeft: fCooldown, held: run.follow.held };
  }
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, a.id, b?.id, run.follow?.f.id]);
  return run;
}

// Runs a preserve-ammo case with damage off (restored and checked in finally); `judge(run)` gives its checks.
function preserveCase(name, opts, judge) {
  return async ({ port, mode }) => {
    const h = client(port);
    await startRange(h, mode);
    await h.call('pause');
    let restored = null;
    let r;
    try {
      await damageOff(h);
      r = await preserveRun(h, name, opts);
    } finally {
      restored = await damageOn(h);
    }
    if (r.noLaunch) return r.noLaunch;
    const errors = await newErrors(h, r.cursor);
    const checks = { ...judge(r), damageRestored: restored, noErrors: errors.length === 0 };
    return caseResult(name, r.status.backend, checks, r.facts, errors, { launches: r.launches.length });
  };
}

const endedEarly = (r) => !!r.complete && r.inBurst.length < r.burstSize;
const fullAt = (r, id) => !!r.complete && r.inBurst.length === r.burstSize && r.inBurst.every((e) => e.target_id === id);

const preserveAbort = preserveCase('preserve-abort', { fcs: SPACER, follow: true }, (r) => {
  const ratio = r.verbAfter.cooldownTicksLeft / r.cooldownDefTicks;
  return {
    preserveOn: r.preserve === true,
    atMostOneLaunchAfterDown: r.launches.filter((e) => e.tick > r.first.tick).length <= 1,
    burstEndedEarly: endedEarly(r),
    oneBurstComplete: r.completes.filter((e) => e.tick <= r.endTick).length === 1,
    notWarmingAfter: Number(r.warmupAfter) === 0,
    verbIdleNoShotsLeft: String(r.verbAfter.state) === 'Idle' && Number(r.verbAfter.shotsLeft) === 0,
    noLaunchAtAAfter: !!r.complete && r.launches.filter((e) => e.target_id === r.a.id && e.tick > r.complete.tick).length === 0,
    followFullBurst: !!r.follow?.complete && r.follow.launches === r.burstSize,
    cooldownSameAsFullBurst: r.follow?.cooldownTicksLeft === r.verbAfter.cooldownTicksLeft,
    fcsBonusOnce: ratio >= SPACER_COOLDOWN_RANGE[0] && ratio <= SPACER_COOLDOWN_RANGE[1],
    heldFollowTarget: !!r.follow?.held.onCell && !!r.follow?.held.hostile,
  };
});

const abortCostsNoRound = preserveCase('abort-costs-no-round', {}, (r) => ({
  preserveOn: r.preserve === true,
  burstEndedEarly: endedEarly(r),
  magazineAfter: r.magAfter === r.mag0 - r.launches.length * r.roundsPerShot,
  magazineAtBurstComplete: r.magAtComplete === r.mag0 - r.inBurst.length * r.roundsPerShot,
  burstCompleteEventMag: !!r.complete && r.complete.f2 === r.mag0 - r.inBurst.length * r.roundsPerShot,
}));

const preserveOff = preserveCase('preserve-off', { off: true }, (r) => ({
  preserveClickedOff: r.preserve === false,
  fullBurstAtDownedA: fullAt(r, r.a.id),
}));

const preserveRetarget = preserveCase('preserve-retarget', { beside: PA_B_AT }, (r) => {
  const later = r.inBurst.filter((e) => e.tick > r.first.tick);
  return {
    preserveOn: r.preserve === true,
    fullBurst: !!r.complete && r.inBurst.length === r.burstSize,
    laterLaunchesAtB: later.length > 0 && later.every((e) => e.target_id === r.b.id),
    turretTargetIsB: r.targetAtFirstB === r.b.id,
    heldB: r.facts.heldB.onCell && r.facts.heldB.hostile,
  };
});

const preserveBehind = preserveCase('preserve-behind', { beside: PA_BEHIND_AT }, (r) => ({
  preserveOn: r.preserve === true,
  burstEndedEarly: endedEarly(r),
  noShotAtBInBurst: !!r.complete && r.inBurst.every((e) => e.target_id !== r.b.id),
  // B stands inside the gun's minimum range, so a redirect to it would also end the burst without a shot: the verb's
  // and the turret's targets right after the burst tell whether it was redirected.
  notRedirectedToB: r.verbAfter.verbTarget !== r.b.id && r.verbAfter.turretTarget !== r.b.id,
  heldB: r.facts.heldB.onCell && r.facts.heldB.hostile,
}));

const preserveSuppress = preserveCase('preserve-suppress', { aimMode: 'SuppressFire' }, (r) => ({
  preserveOn: r.preserve === true,
  aimSuppress: String(r.aim) === 'SuppressFire',
  fullBurstAtDownedA: fullAt(r, r.a.id),
}));

async function preserveForcedDown({ port, mode }) {
  const h = client(port);
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await rangeLayout(h, VULCAN, [A_AT, FD_B_AT, { x: 0, z: -(half + 2) }]);
  const cursor = await logCursor(h);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await forcedDownRun(h, c, half, status, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  r.checks.damageRestored = restored;
  const errors = await newErrors(h, cursor);
  r.checks.noErrors = errors.length === 0;
  return caseResult('preserve-forced-down', status.backend, r.checks, r.facts, errors, { launches: r.launches });
}

async function forcedDownRun(h, c, half, status, cursor) {
  const a = await heldPawn(h, at(c, A_AT));
  const turretId = await spawnTurret(h, VULCAN, c);
  const colonist = await spawnGunner(h, { x: c.x, z: c.z - (half + 2) });
  const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${VULCAN}: ${JSON.stringify(m)}`);
  await h.call('pause');
  const gunner = m.pawnId;
  await h.call('set_member', { root: compRoot(turretId, SPRAY), path: 'sprayDisciplineEnabled', value: false });
  await h.call('set_member', { root: compRoot(turretId, PC), path: 'prioritizeClosestEnabled', value: false });
  await h.call('set_member', { root: compRoot(turretId, PRESERVE), path: 'preserveAmmo', value: true });
  await h.call('turret_ammo', { id: turretId, ammoDef: (await h.thing(turretId)).turret.ammo.currentAmmo });
  await h.call('turret_order_attack', { id: turretId, targetId: a.id });
  const burstSize = Number(await read(h, compRoot(turretId, BARREL), 'GetCurrentBurstCount()'));
  const roundsPerShot = Number(await read(h, `thing:${turretId}`, 'AttackVerb.verbProps.ammoConsumedPerShotCount'));
  const mag0 = await magOf(h, turretId);
  await startTelemetry(h, 'targeting_scenario-preserve-forced-down');
  let first = null;
  const ticked = await tickUntil(h, PA_FIRST_LIMIT, 1, async () => (first = (await shotsBy(h, turretId, gunner)).find((e) => e.target_id === a.id) ?? null) !== null);
  if (!first) {
    const s = { backend: status.backend, cursor, turretId, gunner, target: a.id, ammoDef: null, mag0 };
    return { noLaunch: await noLaunchResult(h, 'preserve-forced-down', status.backend, s, ticked, { turret: VULCAN }) };
  }
  const down = await downPawn(h, a.id);
  if (down.downed !== true) throw new SetupError(`pawn_down did not down ${a.id}: ${JSON.stringify(down)}`);
  const b = await heldPawn(h, at(c, FD_B_AT), await factionName(h, a.id));
  await h.tick(FD_TICKS);
  const downChecks = await stillDown(h, a.id, `${FD_TICKS} ticks after the downing`);
  const launches = await shotsBy(h, turretId, gunner);
  const begins = (await eventsOf(h, 'burst_begin', turretId)).filter((e) => e.tick > first.tick);
  const completes = (await eventsOf(h, 'burst_complete', turretId)).filter((e) => e.tick >= first.tick);
  const forced = await read(h, `thing:${turretId}`, 'ForcedTarget.Thing.thingIDNumber').catch(() => null);
  const magAfter = await magOf(h, turretId);
  const downingEnd = completes[0]?.tick ?? null;
  const afterDown = launches.filter((e) => e.tick > first.tick);
  const inDowningBurst = downingEnd === null ? [] : afterDown.filter((e) => e.tick <= downingEnd);
  const afterDowningBurst = downingEnd === null ? afterDown : afterDown.filter((e) => e.tick > downingEnd);
  const heldB = await heldState(h, b);
  const factions = { a: await factionName(h, a.id), b: await factionName(h, b.id) };
  await h.call('telemetry_stop').catch(() => {});
  const tag = (e) => (e.target_id === a.id ? 'A' : e.target_id === b.id ? 'B' : e.target_id);
  const checks = {
    downingBurstContinuesAtB: inDowningBurst.length > 0 && inDowningBurst.every((e) => e.target_id === b.id),
    noLaunchAfterDowningBurst: downingEnd !== null && afterDowningBurst.length === 0,
    forcedStillA: forced === a.id,
    magazineAccounts: magAfter === mag0 - launches.length * roundsPerShot,
    heldB: heldB.onCell && heldB.hostile,
  };
  return {
    checks,
    launches: launches.length,
    facts: {
      turret: VULCAN, cell: c, a: A_AT, b: FD_B_AT, gunner, burstSize, roundsPerShot, mag0, magAfter, firstLaunchTick: first.tick,
      downingBurstEnd: downingEnd, inDowningBurst: inDowningBurst.map((e) => ({ tick: e.tick, target: tag(e) })),
      afterDowningBurst: afterDowningBurst.slice(0, 20).map((e) => ({ tick: e.tick, target: tag(e) })), afterDowningBurstCount: afterDowningBurst.length,
      burstBeginsAfterDown: begins.length, burstCompletesAfterDown: completes.length, forced, heldB, factions, downChecks,
    },
  };
}

// ------------------------------------------------------------------ spray discipline (continuous firing)

// Five hostiles 30 cells north of the turret, within 4 degrees of its barrel; C (and C2) about 40 degrees off.
const SD_CONE_AT = [{ x: 0, z: 30 }, { x: -1, z: 30 }, { x: 1, z: 30 }, { x: -2, z: 30 }, { x: 2, z: 30 }];
const SD_SMALL_CONE_AT = SD_CONE_AT.slice(0, 3);
const SD_A_AT = SD_CONE_AT[0];
const SD_C_AT = { x: 19, z: 23 };
const SD_C2_AT = { x: 20, z: 22 };
// spray-ineffective's B: about 40 degrees off (outside the cone) and clearly farther than A (36.2 cells against 30), so a
// finder without the ignore filter would mostly take A (the game's finder picks by a weighted random score that
// favours the nearer target).
const SD_FAR_B_AT = { x: 23, z: 28 };
// How many times spray-ineffective asks the turret's finder at each check while A is ignored; every answer must be B.
// The finder's pick is random: one call that returns B proves little; ten independent calls all returning B with the
// filter gone would take a per-call chance of B near 1.
const SD_FIND_CALLS = 10;
const SD_FIRST_LIMIT = 1500;
// The hold before the cone pawns are downed. 360, not the 240 it was: with CE the pawns hunker about 20-60 ticks into
// the burst, and a pawn downed with CE's hunker counter (ticksHunkered) still under 240 and then suppressed again by a
// shot beside it makes CE log "is hunkering without suppression" (docs/TODO.md 91; 5 of 16 attempts on the flat range
// with 240, the counter at 180-225 when the pawns were downed). After 360 the counter is past 240 for every pawn that
// hunkered; the case's assertions do not depend on the hold's length (at least 240 of it).
const SD_HOLD_TICKS = 360;
const SD_FALL_GAP = 4;
const SD_END_LIMIT = 120;
const SD_BURST_LIMIT = 900;
const SD_ENGAGE_LIMIT = 900;
const SD_MARK_LIMIT = 600;
const SD_AFTER_EMPTY = 300;
const SD_RELOAD_LIMIT = 3000;
const SD_EMPTY_MAG = 60;
const SD_STACK = 200;
const SD_SAVE_AFTER = 10;
const SD_REFIRE_LIMIT = 300;
const SPRAY_LABEL = /^Continuous Firing/;

const sprayFlag = (h, id) => read(h, compRoot(id, SPRAY), 'sprayDisciplineEnabled');
const ignoredIds = async (h, id) => listOf(await read(h, compRoot(id, SPRAY), 'ineffectiveTargets.Keys', 2)).map(Number);
const findNow = (h, id) => read(h, `thing:${id}`, 'TryFindNewTarget().Thing.thingIDNumber').catch(() => null);
async function findMany(h, id, n = SD_FIND_CALLS) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await findNow(h, id));
  return out;
}
const tagOf = (names) => (e) => names[e.target_id] ?? e.target_id;

// One tick, then the turret's verb and barrel as they stand: {tick, shotsLeft, state, rpm, cooldown}.
async function sprayStep(h, id) {
  const t = await h.tick(1);
  const thing = `thing:${id}`;
  return {
    tick: t.ticksGame,
    shotsLeft: Number(await read(h, thing, 'AttackVerb.burstShotsLeft')),
    state: String(await read(h, thing, 'AttackVerb.state')),
    rpm: Number(await read(h, compRoot(id, BARREL), 'currentRPM')),
    cooldown: Number(await read(h, thing, 'burstCooldownTicksLeft')),
  };
}

// Steps one tick at a time (sampled into `samples`) until `done(sample)` or `limit` ticks.
async function sprayTicks(h, id, samples, limit, done = async () => false) {
  for (let i = 0; i < limit; i++) {
    const s = await sprayStep(h, id);
    samples.push(s);
    if (await done(s)) return true;
  }
  return false;
}

// The manned Vulcan (spray discipline on by its def), its top facing the layout's heading, a full magazine (or `mag` rounds). With `off` the
// continuous firing command is clicked off; with `preserve` preserve ammo is set on (its command is locked while
// continuous firing is on). Returns the turret, its gunner and the numbers the comp and the barrel read from the def.
async function sprayTurret(h, c, half, { off = false, mag = null, preserve = false } = {}) {
  const turretId = await spawnTurret(h, VULCAN, c);
  const colonist = await spawnGunner(h, at(c, c.offsets[c.offsets.length - 1]));
  const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${VULCAN}: ${JSON.stringify(m)}`);
  await h.call('pause');
  await h.call('set_member', { root: `thing:${turretId}`, path: 'NonSnapTurretRot', value: c.heading });
  await h.call('set_member', { root: `thing:${turretId}`, path: 'top.CurRotation', value: c.heading });
  if (off && (await sprayFlag(h, turretId)) === true) {
    const g = (await h.call('gizmos', { id: turretId })).gizmos.find((x) => SPRAY_LABEL.test(x.label));
    if (!g) throw new SetupError(`${VULCAN} shows no continuous firing command`);
    await h.call('gizmo_click', { id: turretId, label: g.label });
  }
  if (preserve) await h.call('set_member', { root: compRoot(turretId, PRESERVE), path: 'preserveAmmo', value: true });
  const ammoDef = (await h.thing(turretId)).turret.ammo.currentAmmo;
  await h.call('turret_ammo', { id: turretId, ammoDef, ...(mag != null ? { count: mag } : {}) });
  const root = compRoot(turretId, SPRAY);
  const numbers = {
    shotsPerTarget: Number(await read(h, root, 'ShotsPerTarget')),
    coneDegrees: Number(await read(h, root, 'CycleConeDegrees')),
    ineffectiveTicks: Number(await read(h, root, 'IneffectiveTimeTicks')),
    ineffectiveMinShots: Number(await read(h, root, 'IneffectiveMinShots')),
    minHealthDrop: Number(await read(h, root, 'MinEffectiveHealthDrop')),
    ignoreSeconds: Number(await read(h, root, 'IneffectiveCooldownSeconds')),
    selectedBurst: Number(await read(h, compRoot(turretId, BARREL), 'GetCurrentBurstCount()')),
    cooldownDefTicks: Math.round(Number(await read(h, `thing:${turretId}`, 'def.building.turretBurstCooldownTime')) * 60),
    roundsPerShot: Number(await read(h, `thing:${turretId}`, 'AttackVerb.verbProps.ammoConsumedPerShotCount')),
  };
  return {
    turretId, gunner: m.pawnId, ammoDef, numbers,
    spray: await sprayFlag(h, turretId),
    preserve: await read(h, compRoot(turretId, PRESERVE), 'preserveAmmo'),
    pcActive: await read(h, compRoot(turretId, PC), 'IsEffectivelyActive'),
    mag0: await magOf(h, turretId),
    rpm0: Number(await read(h, compRoot(turretId, BARREL), 'currentRPM')),
  };
}

// The turret's mean ticks between shots over its last `n` shots of `shots` (by tick).
function shotInterval(shots, n = 10) {
  if (shots.length < 2) return null;
  const k = Math.min(n, shots.length - 1);
  return (shots[shots.length - 1].tick - shots[shots.length - 1 - k].tick) / k;
}

// Consecutive shots at one target, in order: [{target, n, first, last}].
function runsOf(shots) {
  const runs = [];
  for (const e of shots) {
    const r = runs[runs.length - 1];
    if (r && r.target === e.target_id) { r.n++; r.last = e.tick; } else runs.push({ target: e.target_id, n: 1, first: e.tick, last: e.tick });
  }
  return runs;
}

// Runs a spray case with damage off (restored and checked in finally) on a newly loaded range. `body(h, status)` returns
// {noLaunch} or {checks, facts, cursor, launches}.
function sprayCase(name, body) {
  return async ({ port, mode }) => {
    const h = client(port);
    await startRange(h, mode);
    await h.call('pause');
    const status = await h.call('status');
    let restored = null;
    let r;
    try {
      await damageOff(h);
      r = await body(h, status);
    } finally {
      restored = await damageOn(h);
    }
    if (r.noLaunch) return r.noLaunch;
    const errors = await newErrors(h, r.cursor);
    const checks = { ...r.checks, damageRestored: restored, noErrors: errors.length === 0 };
    return caseResult(name, status.backend, checks, r.facts, errors, { launches: r.launches });
  };
}

/**
 * The hold run (spray-hold, spray-chain, spray-outside-cone, spray-off, hold-until-empty): the cone hostiles are spawned
 * held, the game is ticked one tick at a time to the first shot at one of them, then sampled every tick. Without
 * `untilComplete`: SD_HOLD_TICKS of hold, then the cone hostiles are downed one after the other SD_FALL_GAP ticks apart
 * (pawn_down; damage on for that call only), and the run goes on to the burst's burst_complete. With `untilComplete`:
 * straight on to the first burst_complete. With `outside`, C is spawned held right after the first shot, and after the
 * release the run goes on until a shot at C. Returns the facts the cases judge.
 */
// With CE: a pawn's suppression state (Combat Extended's CompSuppressable, read by name): its hunker counter, whether
// it is suppressed and how much (docs/TODO.md 91: a downed pawn suppressed again while its counter is between 1 and 239
// makes CE log "is hunkering without suppression").
async function suppressionOf(h, id) {
  const root = compRoot(id, 'CompSuppressable');
  const v = async (p) => read(h, root, p).catch(() => null);
  return { ticksHunkered: await v('ticksHunkered'), isSuppressed: await v('isSuppressed'), suppression: await v('currentSuppression') };
}

async function holdRun(h, status, name, { cone = SD_CONE_AT, outside = false, untilComplete = false, off = false, mag = null, preserve = false } = {}) {
  const c = await sprayLayout(h, [...cone, ...(outside ? [SD_C_AT] : [])]);
  const half = c.half;
  const cursor = await logCursor(h);
  const t = await sprayTurret(h, c, half, { off, mag, preserve });
  const { turretId, gunner } = t;
  const ammoOnMap = mag != null ? ((await h.call('query_things', { defName: t.ammoDef, limit: 50 })).things ?? []).length : null;
  if (ammoOnMap) throw new SetupError(`${ammoOnMap} stack(s) of ${t.ammoDef} on the map before hold-until-empty`);
  const pawns = [];
  for (let i = 0; i < cone.length; i++) pawns.push(await heldPawn(h, at(c, c.offsets[i])));
  const names = Object.fromEntries(pawns.map((p, i) => [p.id, `P${i}`]));
  await startTelemetry(h, `targeting_scenario-${name}`);
  let first = null;
  const ids = new Set(pawns.map((p) => p.id));
  const ticked = await tickUntil(h, SD_FIRST_LIMIT, 1, async () => (first = (await shotsBy(h, turretId, gunner)).find((e) => ids.has(e.target_id)) ?? null) !== null);
  if (!first) {
    const s = { backend: status.backend, cursor, turretId, gunner, target: pawns[0].id, ammoDef: t.ammoDef, mag0: t.mag0 };
    return { noLaunch: await noLaunchResult(h, name, status.backend, s, ticked, { turret: VULCAN }) };
  }
  const cPawn = outside ? await heldPawn(h, at(c, c.offsets[cone.length])) : null;
  if (cPawn) names[cPawn.id] = 'C';
  const samples = [];
  const completeAfter = async (tick) => (await eventsOf(h, 'burst_complete', turretId)).find((e) => e.tick >= tick) ?? null;
  const falls = [];
  let heldBeforeFall = null;
  if (untilComplete) {
    await sprayTicks(h, turretId, samples, SD_BURST_LIMIT, async () => (await completeAfter(first.tick)) !== null);
  } else {
    await sprayTicks(h, turretId, samples, SD_HOLD_TICKS);
    heldBeforeFall = [];
    for (const p of [...pawns, ...(cPawn ? [cPawn] : [])]) heldBeforeFall.push(await heldState(h, p));
    for (let i = 0; i < pawns.length; i++) {
      const tick = (await h.call('status')).ticksGame;
      const supp = status.backend === 'CE' ? await suppressionOf(h, pawns[i].id) : null;
      const down = await downPawn(h, pawns[i].id);
      if (down.downed !== true) throw new SetupError(`pawn_down did not down ${pawns[i].id}: ${JSON.stringify(down)}`);
      falls.push({ id: pawns[i].id, tick, supp });
      if (i < pawns.length - 1) await sprayTicks(h, turretId, samples, SD_FALL_GAP);
    }
    await sprayTicks(h, turretId, samples, SD_END_LIMIT, async () => (await completeAfter(first.tick)) !== null);
  }
  const complete = await completeAfter(first.tick);
  const atComplete = complete ? samples.find((s) => s.tick === complete.tick) ?? null : null;
  const magAtComplete = await magOf(h, turretId);
  let engaged = null;
  if (cPawn && complete) {
    await tickUntil(h, SD_ENGAGE_LIMIT, 5, async () => (engaged = (await shotsBy(h, turretId, gunner)).find((e) => e.target_id === cPawn.id && e.tick > complete.tick) ?? null) !== null);
  }
  const shots = await shotsBy(h, turretId, gunner);
  const begins = (await eventsOf(h, 'burst_begin', turretId)).filter((e) => e.tick <= first.tick);
  const completes = await eventsOf(h, 'burst_complete', turretId);
  const inBurst = shots.filter((e) => e.tick >= first.tick && (!complete || e.tick <= complete.tick));
  const lastFall = falls.length ? falls[falls.length - 1].tick : null;
  const tag = tagOf(names);
  const r = {
    cursor, c, t, turretId, gunner, pawns, cPawn, first, complete, atComplete, samples, falls, lastFall, heldBeforeFall,
    shots, inBurst, completes, magAtComplete, engaged, interval: shotInterval(inBurst), names,
    runs: runsOf(inBurst).map((x) => ({ ...x, target: names[x.target] ?? x.target })),
  };
  r.facts = {
    turret: VULCAN, cell: c, cone, outside: outside ? SD_C_AT : null, spray: t.spray, preserve: t.preserve, pcActive: t.pcActive,
    numbers: t.numbers, mag0: t.mag0, firstShotTick: first.tick, burstBeginTick: begins.length ? begins[begins.length - 1].tick : null,
    burstCompleteTick: complete?.tick ?? null, burstCompleteMag: complete?.f2 ?? null, cooldownAtComplete: atComplete?.cooldown ?? null,
    magAtComplete, launchesInBurst: inBurst.length, shotInterval: r.interval, falls: falls.map((f) => ({ pawn: names[f.id], tick: f.tick, ...(f.supp ? { suppression: f.supp } : {}) })),
    ticksFromLastFallToComplete: complete && lastFall != null ? complete.tick - lastFall : null,
    minShotsLeftWhileStanding: Math.min(...samples.filter((s) => lastFall == null || s.tick <= lastFall).map((s) => s.shotsLeft)),
    rpmBefore: t.rpm0, rpmMax: Math.max(...samples.map((s) => s.rpm)),
    runs: r.runs.slice(0, 40), burstCompletes: completes.map((e) => ({ tick: e.tick, cooldown: e.f1, mag: e.f2 })),
    engagedC: engaged?.tick ?? null, shotsAtC: cPawn ? shots.filter((e) => e.target_id === cPawn.id).map((e) => e.tick).slice(0, 10) : null,
    heldBeforeFall,
    shotsAfterFall: falls.flatMap((f) => shots.filter((e) => e.target_id === f.id && e.tick > f.tick).map((e) => ({ pawn: tag(e), tick: e.tick }))),
  };
  return r;
}

// A layout for the Vulcan with `offsets` (the cone's first cell first) and its gunner's cell behind it (last), turned
// by a multiple of 90 degrees to fit the map; `heading` is the bearing of the first cell (0 north, 90 east), which the
// turret's top is turned to. Each offset's cell is c + c.offsets[i].
async function sprayLayout(h, offsets) {
  const half = await halfSizeOf(h, VULCAN);
  const c = await rangeLayout(h, VULCAN, [...offsets, { x: 0, z: -(half + 2) }]);
  const o = c.offsets[0];
  return { ...c, half, heading: ((Math.round((Math.atan2(o.x, o.z) * 180) / Math.PI) % 360) + 360) % 360 };
}

const heldAll = (r) => !!r.heldBeforeFall && r.heldBeforeFall.every((x) => x.onCell && x.hostile);

const sprayHold = sprayCase('spray-hold', async (h, status) => {
  const r = await holdRun(h, status, 'spray-hold', { preserve: true });
  if (r.noLaunch) return r;
  const standing = r.samples.filter((s) => s.tick <= r.lastFall);
  const checks = {
    sprayOn: r.t.spray === true,
    preserveOn: r.t.preserve === true,
    moreThanSelectedBurst: r.inBurst.length > r.t.numbers.selectedBurst,
    shotsLeftNeverZeroWhileStanding: standing.length > 0 && standing.every((s) => s.shotsLeft > 0),
    oneBurstThroughTheFalls: !!r.complete && r.complete.tick > r.lastFall,
    cooldownWithinTwoShots: !!r.complete && r.interval != null && r.complete.tick - r.lastFall <= 2 * r.interval,
    noShotAtAFallenPawn: r.facts.shotsAfterFall.length === 0,
    oneBurstComplete: r.completes.filter((e) => e.tick >= r.first.tick).length === 1,
    cooldownSetOnce: r.atComplete != null && r.atComplete.cooldown > 0 && r.atComplete.cooldown <= r.t.numbers.cooldownDefTicks,
    rpmRose: r.facts.rpmMax > r.t.rpm0,
    heldInPlace: heldAll(r),
  };
  return { checks, facts: r.facts, cursor: r.cursor, launches: r.shots.length };
});

const sprayChain = sprayCase('spray-chain', async (h, status) => {
  const r = await holdRun(h, status, 'spray-chain', {});
  if (r.noLaunch) return r;
  const quota = r.t.numbers.shotsPerTarget;
  const fellAt = Object.fromEntries(r.falls.map((f) => [r.names[f.id], f.tick]));
  // A run that ends before the burst does: its target fell before the next shot, or it had the quota.
  const ended = r.runs.slice(0, -1).map((x, i) => {
    const next = r.runs[i + 1];
    const fell = fellAt[x.target] != null && fellAt[x.target] < next.first;
    return { ...x, fell, ok: x.n === quota || fell };
  });
  const checks = {
    sprayOn: r.t.spray === true,
    chained: ended.length >= 3,
    switchedOnQuota: ended.some((x) => !x.fell && x.n === quota),
    switchedOnFall: ended.some((x) => x.fell),
    neverMidQuotaWhileStanding: ended.every((x) => x.ok),
    heldInPlace: heldAll(r),
  };
  return { checks, facts: { ...r.facts, endedRuns: ended.slice(0, 40) }, cursor: r.cursor, launches: r.shots.length };
});

const sprayOutsideCone = sprayCase('spray-outside-cone', async (h, status) => {
  const r = await holdRun(h, status, 'spray-outside-cone', { cone: SD_SMALL_CONE_AT, outside: true });
  if (r.noLaunch) return r;
  const checks = {
    sprayOn: r.t.spray === true,
    heldBurst: r.inBurst.length > r.t.numbers.selectedBurst && !!r.complete && r.complete.tick > r.lastFall,
    noShotAtCDuringHold: !!r.complete && r.shots.every((e) => e.target_id !== r.cPawn.id || e.tick > r.complete.tick),
    engagedCAfterRelease: r.engaged !== null,
    heldInPlace: heldAll(r),
  };
  return { checks, facts: r.facts, cursor: r.cursor, launches: r.shots.length };
});

const sprayOff = sprayCase('spray-off', async (h, status) => {
  const r = await holdRun(h, status, 'spray-off', { off: true, untilComplete: true });
  if (r.noLaunch) return r;
  const checks = {
    sprayClickedOff: r.t.spray === false,
    burstCompleted: !!r.complete,
    selectedBurstCount: r.inBurst.length === r.t.numbers.selectedBurst,
  };
  return { checks, facts: r.facts, cursor: r.cursor, launches: r.shots.length };
});

const holdUntilEmpty = sprayCase('hold-until-empty', async (h, status) => {
  const r = await holdRun(h, status, 'hold-until-empty', { mag: SD_EMPTY_MAG, untilComplete: true });
  if (r.noLaunch) return r;
  const { turretId, gunner } = r;
  const rps = r.t.numbers.roundsPerShot;
  const verbAfter = { state: String(await read(h, `thing:${turretId}`, 'AttackVerb.state')), shotsLeft: Number(await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft')) };
  const standingAtEnd = [];
  for (const p of r.pawns) standingAtEnd.push(await heldState(h, p));
  await h.tick(SD_AFTER_EMPTY);
  const shotsAfter = (await shotsBy(h, turretId, gunner)).filter((e) => r.complete && e.tick > r.complete.tick).length;
  // The turret asks for a reload: a stack of its ammo is put down next to the gunner; the gunner (or an autoloader)
  // starts a reload of it (the turret's reloading flag, a reload job, a `reload` event or rounds in the magazine).
  const g = r.c.offsets[r.c.offsets.length - 1];
  const stackAt = at(r.c, { x: g.x + (g.x === 0 ? 3 : 0), z: g.z + (g.z === 0 ? 3 : 0) });
  await h.call('spawn_thing', { defName: r.t.ammoDef, x: stackAt.x, z: stackAt.z, count: SD_STACK });
  const asked = { seen: null, tick: null };
  await tickUntil(h, SD_RELOAD_LIMIT, 5, async () => {
    const q = await h.thing(turretId);
    const job = (await h.thing(gunner))?.pawn?.curJob ?? '';
    const reloads = (await eventsOf(h, 'reload', turretId)).length;
    const seen = q?.turret?.isReloading === true ? 'isReloading' : /Reload/.test(job) ? `job ${job}` : reloads > 0 ? 'reload event' : (q?.turret?.ammo?.magCount ?? 0) > 0 ? 'magazine' : null;
    if (seen) { asked.seen = seen; asked.tick = (await h.call('status')).ticksGame; }
    return seen !== null;
  });
  const checks = {
    sprayOn: r.t.spray === true,
    heldPastSelectedBurst: r.inBurst.length > r.t.numbers.selectedBurst,
    endedWhenEmpty: !!r.complete && r.magAtComplete === 0 && r.complete.f2 === 0,
    everyRoundFiredInTheBurst: r.inBurst.length * rps === SD_EMPTY_MAG,
    coneStillStanding: standingAtEnd.every((x) => x.onCell && x.hostile && !x.downed),
    verbIdleAfter: verbAfter.state === 'Idle' && verbAfter.shotsLeft === 0,
    noShotAfterEmpty: shotsAfter === 0,
    asksForReload: asked.seen !== null,
  };
  return { checks, facts: { ...r.facts, verbAfter, shotsAfterEmpty: shotsAfter, reloadAsked: asked, standingAtEnd }, cursor: r.cursor, launches: r.shots.length };
});

/**
 * The ignore run (spray-ineffective, spray-save-load): A alone in the cone (damage off, so it loses no health); right
 * after the first shot at A, the hostiles `others` (about 40 degrees off, outside the cone) are spawned held. Ticked one
 * tick at a time until A is on the comp's ignore list, then until the first shot at one of the others.
 */
async function ignoreRun(h, status, name, others) {
  const c = await sprayLayout(h, [SD_A_AT, ...others]);
  const half = c.half;
  const cursor = await logCursor(h);
  const t = await sprayTurret(h, c, half);
  const { turretId, gunner } = t;
  const a = await heldPawn(h, at(c, c.offsets[0]));
  await startTelemetry(h, `targeting_scenario-${name}`);
  let first = null;
  const ticked = await tickUntil(h, SD_FIRST_LIMIT, 1, async () => (first = (await shotsBy(h, turretId, gunner)).find((e) => e.target_id === a.id) ?? null) !== null);
  if (!first) {
    const s = { backend: status.backend, cursor, turretId, gunner, target: a.id, ammoDef: t.ammoDef, mag0: t.mag0 };
    return { noLaunch: await noLaunchResult(h, name, status.backend, s, ticked, { turret: VULCAN }) };
  }
  const bs = [];
  for (let i = 0; i < others.length; i++) bs.push(await heldPawn(h, at(c, c.offsets[1 + i])));
  const names = { [a.id]: 'A', ...Object.fromEntries(bs.map((b, i) => [b.id, `B${i + 1}`])) };
  const samples = [];
  let mark = null;
  await sprayTicks(h, turretId, samples, SD_MARK_LIMIT, async (s) => {
    const ids = await ignoredIds(h, turretId);
    if (ids.length) mark = { tick: s.tick, ids };
    return ids.length > 0;
  });
  const atMark = mark ? {
    find: await findMany(h, turretId),
    turretTarget: await read(h, `thing:${turretId}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null),
    shotsLeft: samples[samples.length - 1].shotsLeft,
  } : null;
  const bIds = new Set(bs.map((b) => b.id));
  let firstB = null;
  if (mark) await sprayTicks(h, turretId, samples, SD_ENGAGE_LIMIT, async () => (firstB = (await shotsBy(h, turretId, gunner)).find((e) => bIds.has(e.target_id)) ?? null) !== null);
  const atFirstB = firstB ? { find: await findMany(h, turretId), ignored: await ignoredIds(h, turretId), tick: firstB.tick } : null;
  const shots = await shotsBy(h, turretId, gunner);
  const atA = shots.filter((e) => e.target_id === a.id);
  const completes = await eventsOf(h, 'burst_complete', turretId);
  const release = mark ? completes.find((e) => e.tick >= mark.tick) ?? null : null;
  const firstBurst = shots.filter((e) => e.tick >= first.tick && (!mark || e.tick <= mark.tick));
  return {
    cursor, c, t, turretId, gunner, a, bs, names, first, mark, atMark, firstB, atFirstB, shots, atA, release, samples,
    interval: shotInterval(firstBurst),
    facts: {
      turret: VULCAN, cell: c, a: SD_A_AT, others, spray: t.spray, numbers: t.numbers, firstShotAtA: first.tick, mark,
      ticksFromFirstShotToMark: mark ? mark.tick - first.tick : null, shotsAtABeforeMark: mark ? atA.filter((e) => e.tick <= mark.tick).length : null,
      shotsAtAAfterMark: mark ? atA.filter((e) => e.tick > mark.tick).map((e) => e.tick).slice(0, 10) : null,
      releaseTick: release?.tick ?? null, shotInterval: shotInterval(firstBurst), atMark, atFirstB,
      ids: names, held: await Promise.all([a, ...bs].map((p) => heldState(h, p))),
    },
  };
}

const sprayIneffective = sprayCase('spray-ineffective', async (h, status) => {
  const r = await ignoreRun(h, status, 'spray-ineffective', [SD_FAR_B_AT]);
  if (r.noLaunch) return r;
  const b = r.bs[0];
  const n = r.t.numbers;
  const checks = {
    sprayOn: r.t.spray === true,
    aIgnored: !!r.mark && r.mark.ids.includes(r.a.id),
    afterTheWindow: !!r.mark && r.mark.tick - r.first.tick >= n.ineffectiveTicks,
    afterTheMinimumShots: !!r.mark && r.facts.shotsAtABeforeMark >= n.ineffectiveMinShots,
    triggerReleased: !!r.release && r.interval != null && r.release.tick - r.mark.tick <= 2 * r.interval,
    fireMovedToB: r.firstB !== null && r.firstB.target_id === b.id,
    noShotAtAWhileIgnored: !!r.mark && r.facts.shotsAtAAfterMark.length === 0,
    finderReturnsBAtTheMark: !!r.atMark && r.atMark.find.length === SD_FIND_CALLS && r.atMark.find.every((x) => x === b.id),
    finderReturnsBAtFirstShot: !!r.atFirstB && r.atFirstB.find.every((x) => x === b.id) && r.atFirstB.ignored.includes(r.a.id),
    heldInPlace: r.facts.held.every((x) => x.onCell && x.hostile),
  };
  return { checks, facts: r.facts, cursor: r.cursor, launches: r.shots.length };
});

const spraySaveLoad = sprayCase('spray-save-load', async (h, status) => {
  const r = await ignoreRun(h, status, 'spray-save-load', [SD_C_AT, SD_C2_AT]);
  if (r.noLaunch) return r;
  if (!r.firstB) return { checks: { aIgnored: !!r.mark, holdAtBs: false }, facts: r.facts, cursor: r.cursor, launches: r.shots.length };
  const { turretId } = r;
  const samples = [];
  await sprayTicks(h, turretId, samples, SD_SAVE_AFTER);
  const look = async () => ({
    spray: await sprayFlag(h, turretId),
    ignored: await ignoredIds(h, turretId),
    state: String(await read(h, `thing:${turretId}`, 'AttackVerb.state')),
    shotsLeft: Number(await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft')),
    mag: await magOf(h, turretId),
  });
  const before = await look();
  const saveCursor = await logCursor(h);
  const ticks = await saveAndLoad(h);
  const after = await look();
  let refire = null;
  for (let i = 0; i < SD_REFIRE_LIMIT && refire === null; i++) {
    const s = await h.tick(1);
    if ((await magOf(h, turretId)) < after.mag) refire = s.ticksGame - ticks.loadedTick;
  }
  const errors = await newErrors(h, saveCursor);
  const checks = {
    sprayOn: r.t.spray === true,
    aIgnoredBeforeSave: before.ignored.includes(r.a.id),
    holdingWhenSaved: before.state === 'Bursting' && before.shotsLeft > 0,
    toggleKept: after.spray === before.spray,
    // The comp saves its toggle and shot count, not its ignore list (Shared/CompTurretSprayDiscipline.PostExposeData),
    // in either mode: after a load the list starts empty and is built again by firing.
    ignoreListRebuilt: after.ignored.length === 0,
    firesAgainWithin300: refire !== null,
    noErrorsOnSaveLoad: errors.length === 0,
  };
  return { checks, facts: { ...r.facts, before, after, saveLoadTicks: ticks, refireTicksAfterLoad: refire, saveLoadErrors: errors.slice(0, 5) }, cursor: r.cursor, launches: r.shots.length };
});

// ------------------------------------------------------------------ a feature step that throws (Standalone)

const ST_A_AT = { x: 0, z: 25 };
const ST_B_AT = { x: 5, z: 9 };
const ST_BURST_LIMIT = 900;
// The kernel's message for a failed feature step: Log.ErrorOnce, one key per step (Standalone/Verbs/ShotHooks.cs,
// Standalone/Things/Building_TurretGunCE.cs).
const STEP_ERROR = /^\[AMC\] Kernel turret step failed \(([^)]+)\)/;
const STEP_ERROR_TEXT = '[AMC] Kernel turret step failed';
const STEP_AFTER = 'continuous firing, after the shot';
const STEP_BEFORE = 'continuous firing, before the shot';
const STEP_SEARCH = 'continuous firing, target search';

// Step kinds of the step errors in `errors`, counted: {kind: n}; other errors under `other`.
function stepErrorKinds(errors) {
  const kinds = {};
  const other = [];
  for (const e of errors) {
    const m = STEP_ERROR.exec(e);
    if (m) kinds[m[1]] = (kinds[m[1]] ?? 0) + 1;
    else other.push(e);
  }
  return { kinds, other };
}

// One run of step-throws on the manned Vulcan (continuous firing on, a full magazine). The hostiles are spawned held
// after the gunner has manned it (so no burst is under way); with `forced` A is ordered as the target; then the comp's
// ignore list (ineffectiveTargets, that instance only) is set to null, so every step that reads it throws. The game is
// ticked one tick at a time to the first shot at A, then to the burst_complete that follows. The turret, its gunner
// and the hostiles are removed afterwards.
async function stepThrowRun(h, c, status, { forced }) {
  const t = await sprayTurret(h, c, c.half);
  const { turretId, gunner } = t;
  const a = await heldPawn(h, at(c, c.offsets[0]));
  const b = forced ? await heldPawn(h, at(c, c.offsets[1])) : null;
  if (forced) await h.call('turret_order_attack', { id: turretId, targetId: a.id });
  const cursor = await logCursor(h);
  const nulled = await h.call('set_member', { root: compRoot(turretId, SPRAY), path: 'ineffectiveTargets', value: null });
  await startTelemetry(h, `targeting_scenario-step-throws-${forced ? 'forced' : 'free'}`);
  let first = null;
  const ticked = await tickUntil(h, SD_FIRST_LIMIT, 1, async () => (first = (await shotsBy(h, turretId, gunner)).find((e) => e.target_id === a.id) ?? null) !== null);
  if (!first) {
    const s = { backend: status.backend, cursor, turretId, gunner, target: a.id, ammoDef: t.ammoDef, mag0: t.mag0 };
    return { noLaunch: await noLaunchResult(h, 'step-throws', status.backend, s, ticked, { turret: VULCAN, forced }) };
  }
  let complete = null;
  await tickUntil(h, ST_BURST_LIMIT, 1, async () => (complete = (await eventsOf(h, 'burst_complete', turretId)).find((e) => e.tick >= first.tick) ?? null) !== null);
  const shots = await shotsBy(h, turretId, gunner);
  const inBurst = shots.filter((e) => e.tick >= first.tick && (!complete || e.tick <= complete.tick));
  const verb = {
    state: String(await read(h, `thing:${turretId}`, 'AttackVerb.state')),
    shotsLeft: Number(await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft')),
  };
  const forcedNow = forced ? await read(h, `thing:${turretId}`, 'ForcedTarget.Thing.thingIDNumber').catch(() => null) : null;
  const errors = await newErrors(h, cursor);
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, gunner, a.id, b?.id]);
  return {
    forced,
    listNulled: nulled?.new === null || nulled?.new === undefined,
    firstShotTick: first.tick,
    burstCompleteTick: complete?.tick ?? null,
    selectedBurst: t.numbers.selectedBurst,
    launchesInBurst: inBurst.length,
    allAtA: inBurst.every((e) => e.target_id === a.id),
    shotsAtB: b ? shots.filter((e) => e.target_id === b.id).length : null,
    verbAfter: verb,
    forcedStillA: forced ? forcedNow === a.id : null,
    ...stepErrorKinds(errors),
    errorCount: errors.length,
    errors: errors.slice(0, 5),
  };
}

// I1 of the phase 4 final review: an exception in one of the kernel's feature steps is logged once per step and the
// step is skipped for that shot (or that search); the burst still ends with its normal count and a burst_complete.
// Run 1 (forced A, B held outside the cone): only continuous firing's after-shot step reads the nulled list (its
// before-shot step and the ignore filter leave a forced target alone, and no search runs while a target is forced).
// Run 2 (A alone, nothing forced, a new turret): the target search's ignore filter and the before-shot step throw too.
// The kernel logs each step's error with Log.ErrorOnce, whose keys last as long as the game process (docs/TODO.md 92):
// the case runs last (CASES: freshProcess) and only in a process that has not logged a step error yet; if this one has
// (an earlier attempt of the case), it asks runCli for a new game first (`relaunch`; with --port there is none: a setup
// error).
async function stepThrows({ port, mode, relaunch }) {
  let h = client(port);
  const logged = await h.call('log', { level: 'error', contains: STEP_ERROR_TEXT, limit: 1 });
  if (logged.entries.length) {
    if (!relaunch) throw new SetupError('step-throws: this game process has logged a kernel step error already (Log.ErrorOnce keys last for the process, docs/TODO.md 92); run the case without --port, which launches a new game for it');
    await relaunch();
    h = client(port);
  }
  await startRange(h, mode);
  await h.call('pause');
  const status = await h.call('status');
  const c = await sprayLayout(h, [ST_A_AT, ST_B_AT]);
  const cursor = await logCursor(h);
  let restored = null;
  const runs = [];
  let noLaunch = null;
  try {
    await damageOff(h);
    for (const forced of [true, false]) {
      const r = await stepThrowRun(h, c, status, { forced });
      if (r.noLaunch) { noLaunch = r.noLaunch; break; }
      runs.push(r);
    }
  } finally {
    restored = await damageOn(h);
  }
  if (noLaunch) {
    noLaunch.details.facts.earlierRuns = runs;
    return noLaunch;
  }
  const [forcedRun, freeRun] = runs;
  const errors = await newErrors(h, cursor);
  const all = stepErrorKinds(errors);
  const normalBurst = (r) => r.burstCompleteTick !== null && r.launchesInBurst === r.selectedBurst && r.allAtA;
  const checks = {
    listNulled: runs.every((r) => r.listNulled),
    'forced: burstEndsWithItsCount': normalBurst(forcedRun),
    'forced: afterShotStepThrewAndWasLoggedOnce': forcedRun.kinds[STEP_AFTER] === 1 && Object.keys(forcedRun.kinds).length === 1,
    'forced: forcedStillA': forcedRun.forcedStillA === true,
    'free: burstEndsWithItsCount': normalBurst(freeRun),
    'free: searchAndBeforeShotStepsThrewAndWereLoggedOnce': freeRun.kinds[STEP_SEARCH] === 1 && freeRun.kinds[STEP_BEFORE] === 1,
    // Log.ErrorOnce: the after-shot step's error of run 1 is not logged again.
    'free: afterShotNotLoggedAgain': !freeRun.kinds[STEP_AFTER],
    atMostOneErrorPerStep: Object.values(all.kinds).every((n) => n === 1),
    damageRestored: restored,
    noOtherErrors: all.other.length === 0,
  };
  return caseResult('step-throws', status.backend, checks, { turret: VULCAN, cell: c, a: ST_A_AT, b: ST_B_AT, stepErrors: all.kinds, runs }, all.other, { launches: runs.reduce((n, r) => n + r.launchesInBurst, 0) });
}

// ------------------------------------------------------------------ cases, CLI

const BOTH = ['ce', 'standalone'];
export const CASES = {
  'closest-first': { run: closestFirst, modes: BOTH },
  commitment: { run: commitment, modes: BOTH },
  'toggle-off': { run: toggleOff, modes: BOTH },
  'forced-target': { run: forcedTarget, modes: BOTH },
  'finder-rules': { run: finderRules, modes: ['standalone'] },
  'gizmo-state': { run: gizmoState, modes: BOTH },
  'fire-arc-default': { run: fireArcDefault, modes: BOTH },
  'preserve-abort': { run: preserveAbort, modes: BOTH },
  'abort-costs-no-round': { run: abortCostsNoRound, modes: BOTH },
  'preserve-off': { run: preserveOff, modes: BOTH },
  'preserve-retarget': { run: preserveRetarget, modes: BOTH },
  'preserve-behind': { run: preserveBehind, modes: BOTH },
  'preserve-suppress': { run: preserveSuppress, modes: ['standalone'] },
  'preserve-forced-down': { run: preserveForcedDown, modes: BOTH },
  'spray-hold': { run: sprayHold, modes: BOTH },
  'spray-chain': { run: sprayChain, modes: BOTH },
  'spray-outside-cone': { run: sprayOutsideCone, modes: BOTH },
  'spray-ineffective': { run: sprayIneffective, modes: BOTH },
  'hold-until-empty': { run: holdUntilEmpty, modes: BOTH },
  'spray-save-load': { run: spraySaveLoad, modes: BOTH },
  'spray-off': { run: sprayOff, modes: BOTH },
  // Last, in a game process that has logged no kernel step error yet (docs/TODO.md 92): runCli relaunches for a retry.
  'step-throws': { run: stepThrows, modes: ['standalone'], freshProcess: true },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES, { tmpPrefix: 'amc-targeting-', args: ARGS });
