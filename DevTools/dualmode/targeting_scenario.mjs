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
//                  focus cone 4 cells nearer, (2, 21) (21.1 cells, 5.4 degrees off A). No launch at B within the
//                  comp's commitment time (CommitmentTicks, read from the turret's comp) after the first shot at A; no
//                  launch at B while a burst at A is running (each launch at B belongs to a burst whose burst_begin
//                  names B); the turret does switch to B (a launch at B within 2400 ticks of the first shot). The
//                  comp's MinSwitchAdvantageTiles is recorded. Damage off. No new errors.
//   toggle-off     closest-first's layout with the prioritize closest command clicked off (gizmo_click) on each new
//                  turret before it ticks, 20 trials: how often A is first is recorded; every trial acquires A or B,
//                  the comp's flag reads false after the click and its committedTargetThingID stays -1 (the feature is
//                  not deciding). Without CE also: the count of A is within 6 of CE's count, the reference recorded in
//                  baseline/targeting_toggle_off.ce.json (re-record it with --mode=ce --case=toggle-off
//                  --record-reference, which writes the CE run's count, the date and the commit there). No new errors.
//   forced-target  Turret_20mmM61Vulcan_Base (manned by a colonist), A (0, 25) forced as its target with
//                  turret_order_attack, B nearer in its cone at (5, 9). Two runs of 600 ticks: (1) prioritize closest
//                  and preserve ammo on, spray discipline (continuous firing) off; (2) spray discipline and preserve
//                  ammo on (spray discipline locks prioritize closest off). In each run the turret launches, every
//                  launch by the turret or its gunner targets A, and the forced target is still A at the end. Damage
//                  off. No new errors.
//   finder-rules   (Standalone only) Prioritize closest clicked off. Turret_U20mmFlak38_Base with only a downed hostile
//                  (pawn_down) at (0, 15) and a hostile made the player's prisoner (set_guest_status) at (10, 11) in
//                  range: no target and no launch in 600 ticks; then a held hostile at (-10, 11) is acquired within 600
//                  ticks (the control). Turret_U127mmMark16_indirect_Base (unmanned, FCS, its shells fly overhead)
//                  with only a held hostile at (0, 35) whose cell has a thick roof (set_roof RoofRockThick): no target
//                  and no launch in 600 ticks; with the roof taken off (set_roof none) it is acquired within 600 ticks
//                  (the control). Either layout may be turned by a multiple of 90 degrees to fit the map. No new errors.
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
import { read, compRoot, caseResult, noLaunchResult, lineCells, openCell, spawnHeldHostile, startTelemetry, runCli, parseArgs } from './feature_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGS = parseArgs();

const FLAK = 'Turret_U20mmFlak38_Base';
const VULCAN = 'Turret_20mmM61Vulcan_Base';
const OVERHEAD = 'Turret_U127mmMark16_indirect_Base';
const PC = 'CompTurretPrioritizeClosest';
const PC_LABEL = 'Prioritize Closest';
const SPRAY = 'CompTurretSprayDiscipline';
const PRESERVE = 'CompTurretPreserveAmmo';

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
    recorded = { aFirst, trials: TOGGLE_TRIALS, recorded: new Date().toISOString().slice(0, 10), commit: gitCommit(), command: 'node DevTools/dualmode/targeting_scenario.mjs --mode=ce --case=toggle-off --record-reference' };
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
const CONTROL_AT = { x: -10, z: 11 };
const ROOFED_AT = { x: 0, z: 35 };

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
    prisonerIsPrisoner: flak.prisoner.isPrisoner === true,
    neverAcquiresDownedOrPrisoner: flak.targets.length === 0 && flak.launches === 0,
    controlAcquired: flak.control === flak.controlId,
    overheadFliesOverhead: overhead.fliesOverhead === true,
    overheadToggledOff: overhead.flag === false,
    roofIsThick: overhead.roof.cells?.[0]?.thick === true,
    neverAcquiresUnderThickRoof: overhead.targets.length === 0 && overhead.launches === 0,
    roofControlAcquired: overhead.control === overhead.targetId,
    noErrors: errors.length === 0,
  };
  return caseResult('finder-rules', status.backend, checks, { flak, overhead }, errors);
}

async function finderFlak(h) {
  const c = await findLayout(h, FLAK, [DOWNED_AT, PRISONER_AT, CONTROL_AT], { rotate: true });
  const [downedAt, prisonerAt, controlAt] = c.offsets;
  await h.call('pause');
  const d = await h.call('spawn_pawn', { kindDef: 'Drifter', faction: 'hostile', ...at(c, downedAt) });
  const downed = await h.call('pawn_down', { id: d.id });
  const p = await h.call('spawn_pawn', { kindDef: 'Drifter', faction: 'hostile', ...at(c, prisonerAt) });
  const prisoner = await h.call('set_guest_status', { id: p.id, status: 'Prisoner', faction: 'player' });
  await h.call('pawn_hold', { id: p.id, ticks: 6000 });
  const turretId = await spawnTurret(h, FLAK, c);
  const flag = await clickPrioritizeOff(h, turretId);
  await startTelemetry(h, 'targeting_scenario-finder-flak');
  await h.tick(ACQUIRE_LIMIT);
  const targets = await targetsSeen(h, turretId);
  const launches = (await launchesBy(h, turretId)).length;
  const ctl = await spawnHeldHostile(h, at(c, controlAt));
  let control = null;
  await tickUntil(h, ACQUIRE_LIMIT, 5, async () => (control = (await firstTarget(h, turretId))?.id ?? null) !== null);
  const prisonerAfter = await h.thing(p.id).catch(() => null);
  await h.call('telemetry_stop').catch(() => {});
  await destroyAll(h, [turretId, d.id, p.id, ctl.id]);
  return {
    turret: FLAK, cell: c, flag, downed, prisoner, prisonerHostileAfter: prisonerAfter?.pawn?.hostileToPlayer ?? null,
    targets, launches, controlId: ctl.id, control,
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
  return { turret: OVERHEAD, cell: c, fliesOverhead, flag, roof, unroofed: unroof.cells?.[0]?.roof ?? null, targetId: pawn.id, targets, launches, control };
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

// ------------------------------------------------------------------ cases, CLI

const BOTH = ['ce', 'standalone'];
export const CASES = {
  'closest-first': { run: closestFirst, modes: BOTH },
  commitment: { run: commitment, modes: BOTH },
  'toggle-off': { run: toggleOff, modes: BOTH },
  'forced-target': { run: forcedTarget, modes: BOTH },
  'finder-rules': { run: finderRules, modes: ['standalone'] },
  'gizmo-state': { run: gizmoState, modes: BOTH },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES, { tmpPrefix: 'amc-targeting-', args: ARGS });
