#!/usr/bin/env node
// How an AMC turret chooses its target, checked in-game through RimTestHarness in either mode (Combat Extended or AMC
// Standalone); CE mode is the reference. Same command line, retry rule and output as feature_scenario.mjs (whose
// runCli and helpers it uses):
//
//   node DevTools/dualmode/targeting_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>] [--record-reference]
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
//                  turret before it ticks, 20 trials: how often A is first is recorded; every trial acquires A or B,
//                  the comp's flag reads false after the click and its committedTargetThingID stays -1 (the feature is
//                  not deciding). Without CE also: the count of A is within 6 of CE's count, the reference recorded in
//                  baseline/targeting_toggle_off.ce.json (re-record it with --mode=ce --case=toggle-off
//                  --record-reference, which writes the CE run's count, the date and the HEAD commit it was recorded on,
//                  recordedOnTree, there). No new errors.
//   forced-target  Turret_20mmM61Vulcan_Base (manned by a colonist), A (0, 25) forced as its target with
//                  turret_order_attack, B nearer in its cone at (5, 9). Two runs of 600 ticks: (1) prioritize closest
//                  and preserve ammo on, spray discipline (continuous firing) off; (2) spray discipline and preserve
//                  ammo on (spray discipline locks prioritize closest off). In each run the turret launches, every
//                  launch by the turret or its gunner targets A, and the forced target is still A at the end. Damage
//                  off. No new errors.
//   finder-rules   (Standalone only) Prioritize closest clicked off. Turret_U20mmFlak38_Base with only a downed hostile
//                  (pawn_down) at (0, 15), a hostile made the player's prisoner (set_guest_status) at (10, 11) and a
//                  hostile made the prisoner of another faction hostile to the player at (-10, 11) in range: no target
//                  and no launch in 600 ticks; then the other faction's prisoner is freed (set_guest_status none) and
//                  is acquired within 600 ticks (the control: only its guest status changed).
//                  Turret_U127mmMark16_indirect_Base (unmanned, FCS, its shells fly overhead) with only a held hostile
//                  at (0, 35) whose cell has a thick roof (set_roof RoofRockThick): no target and no launch in 600
//                  ticks; with the roof taken off (set_roof none) it is acquired within 600 ticks (the control). Either
//                  layout may be turned by a multiple of 90 degrees to fit the map. No new errors. Which mechanism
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
//                  shot to its burst_complete (by tick).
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
//   preserve-suppress (Standalone) the gun's aim mode set to SuppressFire (turret_fire_mode): the burst runs to its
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
//
// Held hostiles: the commitment and forced-target cases also check that every held hostile is still on its spawn cell
// and still hostile to the player at the end (pawn_hold's first long use with several pawns).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, freshGame, newErrors, logCursor, spawnGunner, halfSizeOf } from './standalone_fire.mjs';
import { read, compRoot, caseResult, noLaunchResult, lineCells, openCell, spawnHeldHostile, startTelemetry, runCli, parseArgs, TARGET_KIND, HOLD_TICKS } from './feature_scenario.mjs';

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
const CLOSEST_TRIALS = 10;
const TOGGLE_TRIALS = 20;
const TOGGLE_TOLERANCE = 6;
const REFERENCE = path.join(HERE, 'baseline', 'targeting_toggle_off.ce.json');

// ------------------------------------------------------------------ helpers

const at = (c, o) => ({ x: c.x + o.x, z: c.z + o.z });

// A turret cell from which every target cell (offsets from it) lies on the map and is open, and, with `lines`, so is
// every cell between the turret's footprint and the target. Seeds over the map, centre first. With `rotate` the layout
// may also be turned by 90, 180 or 270 degrees (for a case where the barrel's heading does not matter); the offsets
// used are returned as the cell's `offsets`.
async function findLayout(h, def, offsets, { lines = true, rotate = false } = {}) {
  const st = await h.call('status');
  const half = await halfSizeOf(h, def);
  const fractions = [3, 2, 4, 1, 5].map((f) => f / 6);
  const turns = rotate ? [0, 1, 2, 3] : [0];
  const turned = (o, k) => (k === 0 ? o : turned({ x: o.z, z: -o.x }, k - 1));
  for (const fx of fractions) {
    for (const fz of fractions) {
      const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 20, clearRadius: Math.max(5, half + 1) }).catch(() => null);
      if (!c) continue;
      for (const k of turns) {
        const used = offsets.map((o) => turned(o, k));
        if (await layoutFits(h, st.mapSize, c, half, used, lines)) return { ...c, offsets: used };
      }
    }
  }
  throw new SetupError(`no cell for ${def} with open cells at ${JSON.stringify(offsets)}${rotate ? ' (turned any way)' : ''}`);
}

async function layoutFits(h, mapSize, c, half, offsets, lines) {
  for (const o of offsets) {
    const t = at(c, o);
    if (t.x < 5 || t.z < 5 || t.x > mapSize.x - 6 || t.z > mapSize.z - 6) return false;
    const cells = lines ? [...lineCells(c, t).filter((p) => Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) > half), t] : [t];
    for (const p of cells) if (!(await openCell(h, p))) return false;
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
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, a.id, b.id]);
  const label = !first ? 'none' : first.id === a.id ? 'A' : first.id === b.id ? 'B' : `other:${first.id}`;
  return { first: label, tick: first?.tick ?? null, ticked, beforeImpact: !first || impactTick === null || first.tick <= impactTick, flag, committed };
}

async function trials(h, name, n, opts) {
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const c = await findLayout(h, FLAK, [A_AT, B_AT]);
  const cursor = await logCursor(h);
  const out = [];
  for (let i = 0; i < n; i++) out.push(await acquisitionTrial(h, name, c, opts));
  return { status, c, cursor, out };
}

async function closestFirst({ port }) {
  const h = client(port);
  const { status, c, cursor, out } = await trials(h, 'closest-first', CLOSEST_TRIALS, { toggleOff: false });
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

async function toggleOff({ port }) {
  const h = client(port);
  const ref = readReference();
  const { status, c, cursor, out } = await trials(h, 'toggle-off', TOGGLE_TRIALS, { toggleOff: true });
  const errors = await newErrors(h, cursor);
  const aFirst = out.filter((t) => t.first === 'A').length;
  const checks = {
    clickedOff: out.every((t) => t.flag === false),
    everyTrialAcquired: out.every((t) => t.first === 'A' || t.first === 'B'),
    readBeforeImpact: out.every((t) => t.beforeImpact),
    notDeciding: out.every((t) => t.committed === -1),
    noErrors: errors.length === 0,
  };
  if (status.backend !== 'CE') {
    if (!ref) throw new SetupError(`no CE reference at ${path.relative(process.cwd(), REFERENCE)}: record it with --mode=ce --case=toggle-off --record-reference`);
    checks.withinCeReference = Math.abs(aFirst - ref.aFirst) <= TOGGLE_TOLERANCE;
  }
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
    ceReference: ref, tolerance: TOGGLE_TOLERANCE, recordedReference: recorded, perTrial: out,
  }, errors);
}

// ------------------------------------------------------------------ commitment

async function commitment({ port }) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const c = await findLayout(h, FLAK, [A_AT, B_COMMIT_AT]);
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

async function forcedTarget({ port }) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await findLayout(h, VULCAN, [A_AT, B_AT, { x: 0, z: -(half + 2) }]);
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
    });
    await h.call('telemetry_stop').catch(() => {});
  }
  const total = runs.reduce((n, x) => n + x.launches, 0);
  if (total === 0) {
    await startTelemetry(h, 'targeting_scenario-forced-snapshot');
    const s = { backend: status.backend, cursor, turretId, gunner, target: a.id, ammoDef: null, mag0: null };
    return { noLaunch: await noLaunchResult(h, 'forced-target', status.backend, s, FORCED_TICKS * runs.length, { turret: VULCAN, runs }) };
  }
  const heldA = await heldState(h, a);
  const heldB = await heldState(h, b);
  const checks = {
    heldInPlace: heldA.onCell && heldB.onCell,
    heldHostile: heldA.hostile && heldB.hostile,
  };
  for (const x of runs) {
    checks[`${x.label}: launched`] = x.launches > 0;
    checks[`${x.label}: everyLaunchAtA`] = x.launches > 0 && x.atA === x.launches;
    checks[`${x.label}: forcedStillA`] = x.forcedStillA;
  }
  return { checks, launches: total, facts: { turret: VULCAN, cell: c, a: A_AT, b: B_AT, gunner, runs, heldA, heldB } };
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

async function finderRules({ port }) {
  const h = client(port);
  await freshGame(h);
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
  const c = await findLayout(h, FLAK, [DOWNED_AT, PRISONER_AT, OTHER_PRISONER_AT], { rotate: true });
  const [downedAt, prisonerAt, otherAt] = c.offsets;
  await h.call('pause');
  const d = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', ...at(c, downedAt) });
  const downed = await h.call('pawn_down', { id: d.id });
  const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', ...at(c, prisonerAt) });
  const prisoner = await h.call('set_guest_status', { id: p.id, status: 'Prisoner', faction: 'player' });
  await h.call('pawn_hold', { id: p.id, ticks: HOLD_TICKS });
  // A prisoner of another faction that is hostile to the player: hostile to the player itself, so the finder passes it
  // to the validator, whose prisoner rule must keep it out.
  const o = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', ...at(c, otherAt) });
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
  const c = await findLayout(h, OVERHEAD, [ROOFED_AT], { lines: false, rotate: true });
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

async function gizmoState({ port }) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await findLayout(h, VULCAN, [{ x: 0, z: half + 2 }], { lines: false });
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

async function fireArcDefault({ port }) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, BS3);
  const gunnerAt = { x: 0, z: -(half + 2) };
  const c = await findLayout(h, BS3, [BEHIND_AT, gunnerAt]);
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

// A held pawn of `faction` (a faction's name, or `hostile` for a random enemy faction).
async function heldPawn(h, cell, faction = 'hostile') {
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
  const c = await findLayout(h, MARDER, [PA_A_AT, ...(beside ? [beside] : []), ...(follow ? [PA_F_AT] : [])]);
  const cursor = await logCursor(h);
  const a = await heldPawn(h, at(c, PA_A_AT));
  const turretId = await spawnTurret(h, MARDER, c);
  if (fcs) {
    const installed = await h.call('turret_fcs', { id: turretId, defName: fcs, replace: true });
    if (installed.fcs !== fcs) throw new SetupError(`turret_fcs did not install ${fcs}: ${JSON.stringify(installed)}`);
  }
  const burstSize = await longestBurst(h, turretId);
  if (!(burstSize >= 8)) throw new SetupError(`${MARDER}: longest selectable burst ${burstSize}, at least 8 needed`);
  if (aimMode) await h.call('turret_fire_mode', { id: turretId, aimMode });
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
  await h.tick(PA_AFTER_TICKS);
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
  return async ({ port }) => {
    const h = client(port);
    await freshGame(h);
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

async function preserveForcedDown({ port }) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  const half = await halfSizeOf(h, VULCAN);
  const c = await findLayout(h, VULCAN, [A_AT, FD_B_AT, { x: 0, z: -(half + 2) }]);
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
      burstBeginsAfterDown: begins.length, burstCompletesAfterDown: completes.length, forced, heldB, factions,
    },
  };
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
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES, { tmpPrefix: 'amc-targeting-', args: ARGS });
