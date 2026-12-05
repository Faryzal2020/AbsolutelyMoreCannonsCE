#!/usr/bin/env node
// AMC's own turret features, checked in-game through RimTestHarness in either mode (Combat Extended or AMC Standalone):
// every case asserts the same facts in both modes (CE mode is the reference; where a number differs between the modes,
// a case asserts the property, not the number).
//
//   node DevTools/dualmode/feature_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>]
//
// Without --port the script launches a headless game of that mode (RimTestHarness's runner, quicktest, on port 18620,
// save data under --out or a temporary folder), runs the cases and quits the game; it waits while another game of this
// install is running. With --port it drives the game already running there (its backend must match --mode). Every case
// starts from a fresh quicktest game (standalone_fire.mjs freshGame: dev mode, unlimited power, no storyteller, no
// non-colonists). Hostile targets are Drifters held on their cells by the harness's pawn_hold (no ranged attack, no
// walking off). "No new errors" means no error logged after the case's setup.
//
// Cases:
//   barrel         Turret_U20mmFlak38_Base (unmanned, FCS loaded) fires one burst at a held hostile 15 cells away:
//                  sampled every tick from the burst's start to its burst_complete, CompTurretBarrel's firing counter
//                  (firingTicksRemaining) was above 0 and some entry of barrelRecoilTicksRemaining was above 0; the
//                  target is then removed and 120 ticks later the firing counter and every recoil entry are 0.
//                  Turret_20mmM61Vulcan_Base (manned, a rotary gun) fires one burst the same way: currentRPM was above 0
//                  during the burst and is 0 again within 900 ticks of burst_complete. No new errors.
//   smoke          Turret_U20mmFlak38_Base fires one burst (as barrel): things_near the muzzle (3 cells from the turret's
//                  centre towards the target, the def's muzzleOffset; radius 8, the puffs drift) finds at least one
//                  Mote_AMC_MuzzleSmoke during the burst or the 30 ticks after it, and CompTurretSmoker's
//                  currentBurstHeat rose above its value before the burst. No new errors.
//   enclosed       Turret_30mmBMP2_Base, a closed enclosed turret (CompEnclosedTurret without seatOffset), manned by a
//                  colonist: the gunner's draw position is the turret's true centre; damage_thing Bullet 20 on the gunner
//                  costs him less health than the same call on a colonist standing outside (with the def's
//                  bulletProtection 1: nothing, the damage absorbed); ignite_thing on the gunner leaves him not burning
//                  (the colonist outside does catch fire: the control); the turret shows "Dismount Turret"; the gunner still
//                  mans it. No new errors.
//   view-transfer  Turret_127mmSKC34_Base (CompTurretViewTransfer; its 3x3 footprint blocks sight, fillPercent 2),
//                  twice, each in its own game and the same layout: the turret faces north, its gunner stands on his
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
//   cook-off       Turret_U20mmFlak38_Base (CompTurretAmmoCookOff), full magazine, no FCS (it does not fire), a held
//                  colonist next to it. The cook-off chance is made certain: the def's comp properties get
//                  cookOffChanceMultiplier 1e6 (the chance of any damage kind is clamped to 1), put back afterwards through a second, empty
//                  turret of the same def far away (the first may be gone by then). damage_thing Bomb 10 leaves the
//                  turret above its hitPointsPercentThreshold: nothing happens (magazine full, the colonist unhurt);
//                  a second Bomb hit takes it to just under the threshold (never a lethal hit): the comp's own
//                  PostPostApplyDamage cooks off: the colonist is hurt (or killed), no round of the magazine is left
//                  (in the turret if it still stands, as a stack nearby if it does not) and the turret is destroyed
//                  exactly when the def's destroyTurretOnCookOff says so. No new errors.
//
// Prints one JSON line per case: {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes,
// noLaunchSnapshots}; with --out also writes it to <out>/<mode>.<case>.json. Exit 0 when every case passed, 1 when one
// failed, 2 on a setup error (no game, a case unknown or not for this mode, no placement found after the retries).
// Retries are standalone_fire.mjs's withRetries: a setup error is retried (3 attempts); a case whose firing part
// launched nothing reports only that (checks {launched:false}, launches 0, a snapshot of the turret) and gets ONE more
// attempt for it, as in the phase 3 gate.
//
// Exports runCase(name, {port}) and CASES ({run, modes}) for a gate script; later tasks add cases here.

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, freshGame, newErrors, logCursor, spawnGunner, setup, noLaunchSnapshot, withRetries } from './standalone_fire.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUNNER = path.resolve(HERE, '../../../RimTestHarness/runner/runner.js');
const GAME_EXE = path.resolve(HERE, '../../../../RimWorld.app/Contents/MacOS/RimWorld');
const DEFAULT_PORT = 18620;

export const MODES = {
  ce: { backend: 'CE', mods: 'ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness', extra: '' },
  standalone: { backend: 'Standalone', mods: 'ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness', extra: '-AmcStandalone' },
};

const UNMANNED_FLAK = 'Turret_U20mmFlak38_Base';
const VULCAN = 'Turret_20mmM61Vulcan_Base';
const ENCLOSED = 'Turret_30mmBMP2_Base';
const VIEW_TRANSFER = 'Turret_127mmSKC34_Base';
const SMOKE_MOTE = 'Mote_AMC_MuzzleSmoke';
const TARGET_KIND = 'Drifter';
// Long enough for every case; a hold ends by itself when the pawn is downed, killed or despawned.
const HOLD_TICKS = 6000;

// ------------------------------------------------------------------ small helpers

const read = async (h, root, p, depth = 1) => (await h.call('read_object', { root, path: p, depth })).value;
const compRoot = (id, type) => `comp:${id}:${type}`;
// A collection read through read_object or query_things deep: a plain array, or {count, items}.
const listOf = (v) => (Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : []);
const maxOf = (xs) => xs.reduce((m, x) => Math.max(m, Number(x) || 0), 0);
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

function caseResult(name, backend, checks, facts, errors, extra = {}) {
  return { case: name, backend, pass: Object.values(checks).every(Boolean), details: { checks, facts, errors: errors.slice(0, 5), ...extra } };
}

// The result of an attempt whose firing part launched nothing: only that, so withRetries gives it its one retry
// (outcomeOf: 0 launches and no other failed check). The snapshot shows the turret as it stood.
async function noLaunchResult(h, name, backend, s, ticked, facts) {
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
const turretEvents = async (h, type, id) => (await h.call('events', { type, id, limit: 500 })).events;

// A clear cell (clearRadius around it) anywhere on the map, near the centre first; at least `apart` cells from every
// cell in `avoid`. The search radius is wide: a quicktest map may have no clear area within 20 cells of a seed.
async function clearCell(h, { clearRadius = 4, avoid = [], apart = 12 } = {}) {
  const st = await h.call('status');
  for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3]]) {
    const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 50, clearRadius }).catch(() => null);
    if (c && avoid.every((a) => Math.max(Math.abs(a.x - c.x), Math.abs(a.z - c.z)) >= apart)) return c;
  }
  throw new SetupError(`no clear cell (clear radius ${clearRadius})`);
}

// Cells on the straight line between two cells, both ends excluded.
function lineCells(a, b) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z));
  const out = [];
  for (let i = 1; i < n; i++) out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / n), z: Math.round(a.z + ((b.z - a.z) * i) / n) });
  return out;
}

// A cell nothing stands on that sight passes over: standable, not roofed or fogged, no building, rock or tree.
async function openCell(h, c) {
  const ci = await h.call('cell_info', c).catch(() => null);
  return !!ci && ci.standable && !ci.roofed && !ci.fogged && !ci.things.some((t) => /^(Building|Mineable)$/.test(t.cls) || /Tree/.test(t.def || ''));
}

async function spawnHeldHostile(h, at) {
  const pawn = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', x: at.x, z: at.z });
  const held = await h.call('pawn_hold', { id: pawn.id, ticks: HOLD_TICKS });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${pawn.id}: ${JSON.stringify(held)}`);
  return pawn;
}

async function startTelemetry(h, name) {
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

async function barrelFlak(h) {
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, holdTicks: HOLD_TICKS });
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

async function barrelVulcan(h) {
  const s = await setup(h, VULCAN, { loadAmmo: true, holdTicks: HOLD_TICKS });
  const root = compRoot(s.turretId, 'CompTurretBarrel');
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
      rpmMax: maxOf(rpm),
      rpmSeries: rpm.filter((_, i) => i % 5 === 0).slice(0, 40).map((x) => Math.round(x)),
      rpmAfter,
      ticksToZeroAfterBurst: ticksToZero,
    },
  };
}

async function barrel({ port }) {
  const h = client(port);
  const flak = await barrelFlak(h);
  if (flak.noLaunch) return noLaunchResult(h, 'barrel', (await h.call('status')).backend, flak.s, flak.noLaunch.ticked, { turret: UNMANNED_FLAK });
  const flakErrors = await newErrors(h, flak.s.cursor);
  const vulcan = await barrelVulcan(h);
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
    vulcanRpmDuringBurst: v.rpmMax > 0,
    vulcanRpmBackToZero: v.ticksToZeroAfterBurst !== null,
    noErrors: flakErrors.length === 0 && vulcanErrors.length === 0,
  };
  return caseResult('barrel', flak.s.backend, checks, { flak: f, vulcan: v }, [...flakErrors, ...vulcanErrors], { launches: f.launches + v.launches });
}

// ------------------------------------------------------------------ smoke

// The def's muzzleOffset is (0, 0, 3): 3 cells from the centre along the barrel.
const MUZZLE_OFFSET = 3;
const MOTE_RADIUS = 8;

async function smoke({ port }) {
  const h = client(port);
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, holdTicks: HOLD_TICKS });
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

// ------------------------------------------------------------------ enclosed

const BULLET = 20;

async function enclosed({ port }) {
  const h = client(port);
  await freshGame(h);
  const status = await h.call('status');
  const c = await clearCell(h, { clearRadius: 5 });
  const turret = await h.call('spawn_thing', { defName: ENCLOSED, x: c.x, z: c.z, faction: 'player', power: true });
  const gunner = await spawnGunner(h, { x: c.x, z: c.z - 4 });
  const m = await h.call('man_turret', { id: turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${ENCLOSED}: ${JSON.stringify(m)}`);
  const outside = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: c.x + 5, z: c.z });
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
  const dGunner = await h.call('damage_thing', { id: gunner.id, def: 'Bullet', amount: BULLET });
  const dOutside = await h.call('damage_thing', { id: outside.id, def: 'Bullet', amount: BULLET });
  const fireGunner = await h.call('ignite_thing', { id: gunner.id });
  await h.tick(1);
  const gAfter = await h.thing(gunner.id);
  const gizmos = (await h.call('gizmos', { id: turret.id })).gizmos.map((g) => g.label);
  const fireOutside = await h.call('ignite_thing', { id: outside.id });
  const errors = await newErrors(h, cursor);
  const loss = (d) => (d.healthBefore ?? 0) - (d.healthAfter ?? 0);
  const checks = {
    closedTurret: props.hasSeat === false,
    drawPosAtTrueCentre: !!gq.drawPos && !!tq.trueCenter && near(gq.drawPos.x, tq.trueCenter.x) && near(gq.drawPos.z, tq.trueCenter.z),
    outsideHurt: loss(dOutside) > 0,
    gunnerHurtLess: loss(dGunner) < loss(dOutside),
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
    damageOutside: { absorbed: dOutside.absorbed, healthBefore: dOutside.healthBefore, healthAfter: dOutside.healthAfter, totalDamageDealt: dOutside.totalDamageDealt },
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

async function viewLayout(h) {
  const st = await h.call('status');
  for (const [fx, fz] of [[0.5, 0.5], [0.5, 0.35], [0.35, 0.5], [0.65, 0.5], [0.35, 0.35], [0.65, 0.35], [0.5, 0.2], [0.35, 0.2], [0.65, 0.2]]) {
    const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 50, clearRadius: 4 }).catch(() => null);
    if (!c) continue;
    const hostile = add(c, HOSTILE_OFFSET);
    if (hostile.z > st.mapSize.z - 6) continue;
    let ok = await openCell(h, hostile);
    for (const cell of lineCells(add(c, { x: 0, z: 1 }), hostile)) if (ok) ok = await openCell(h, cell);
    if (ok) return { c, hostile, gunnerCell: add(c, GUNNER_OFFSET), walls: WALL_OFFSETS.map((o) => add(c, o)) };
  }
  throw new SetupError('no cell with a clear line 15 cells north');
}

/**
 * One run: fresh game, VIEW_TRANSFER in the layout, its prioritize-closest switched off (with it on, Combat
 * Extended's turret chooses its target through AMC's own finder, which never asks the gunner what he sees), then
 * `ticks` of watching, stopping at the first launch when `stopAtLaunch`. `viewOff`: the comp's two switches are turned
 * off for the run (they are the def's comp properties, so they are put back before returning).
 */
async function viewRun(h, ticks, { stopAtLaunch, viewOff }) {
  await freshGame(h);
  const status = await h.call('status');
  const L = await viewLayout(h);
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

async function viewTransfer({ port }) {
  const h = client(port);
  const on = await viewRun(h, 1500, { stopAtLaunch: true, viewOff: false });
  await h.call('telemetry_stop').catch(() => {});
  if (on.facts.launches === 0) return noLaunchResult(h, 'view-transfer', on.backend, on.s, on.ticked, { withViewTransfer: on.facts });
  const off = await viewRun(h, 600, { stopAtLaunch: false, viewOff: true });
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

async function fcsGate({ port }) {
  const h = client(port);
  const s = await setup(h, UNMANNED_FLAK, { loadAmmo: true, fcs: false, holdTicks: HOLD_TICKS });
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

// ------------------------------------------------------------------ cook-off

// Large enough for every damage branch of CompProperties_TurretAmmoCookOff.GetCookOffChance to clamp to 1: Combat
// Extended's Bomb damage is of the Blunt armour category, so with CE a Bomb hit takes the blunt branch (base chance
// 0.0001), the kernel's vanilla Bomb the explosive branch (0.04).
const CHANCE_MULTIPLIER = 1e6;
const FIRST_HIT = 10;

async function cookOff({ port }) {
  const h = client(port);
  await freshGame(h);
  const status = await h.call('status');
  const c = await clearCell(h, { clearRadius: 5 });
  const turret = await h.call('spawn_thing', { defName: UNMANNED_FLAK, x: c.x, z: c.z, faction: 'player', power: true });
  // Holds the def's comp properties for putting them back: the first turret may be gone after the cook-off.
  const far = await clearCell(h, { clearRadius: 3, avoid: [c], apart: 25 });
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
  let restored;
  await h.call('set_member', { root, path: 'props.cookOffChanceMultiplier', value: CHANCE_MULTIPLIER });
  try {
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
  } finally {
    restored = await h.call('set_member', { root: compRoot(handle.id, 'CompTurretAmmoCookOff'), path: 'props.cookOffChanceMultiplier', value: props.cookOffChanceMultiplier });
  }
  // The explosion spreads over a few ticks.
  await h.tick(60);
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
  const checks = {
    fullMagazineAtStart: ammo0.magCount > 0 && ammo0.magCount === ammo0.magSize,
    firstHitAboveThreshold: first.hpAfter / maxHp > props.hitPointsPercentThreshold,
    nothingAboveThreshold: afterFirst.cookedOff === false && afterFirst.magCount === ammo0.magCount && afterFirst.colonistHealth === health0,
    secondHitUnderThreshold: second.hpAfter / maxHp <= props.hitPointsPercentThreshold && second.hpAfter > 0,
    secondHitNotLethal: second.hpAfter > 0,
    colonistHurt: !!colonistHurt,
    magazineEmptied: standing ? magAfter === 0 && cookedOffAfter === true : roundCount === 0,
    destroyedAsDefSays: standing === !props.destroyTurretOnCookOff,
    chanceRestored: restored?.new === props.cookOffChanceMultiplier,
    noErrors: errors.length === 0,
  };
  return caseResult('cook-off', status.backend, checks, {
    turret: UNMANNED_FLAK, props, maxHp, bombArmorCategory, magazine: { magCount: ammo0.magCount, magSize: ammo0.magSize, ammo: ammo0.currentAmmo },
    firstHit: { amount: FIRST_HIT, hpBefore: first.hpBefore, hpAfter: first.hpAfter, destroyed: first.destroyed }, afterFirst,
    secondHit: { amount: second.amount, hpBefore: second.hpBefore, hpAfter: second.hpAfter, destroyed: second.destroyed, absorbed: second.absorbed },
    afterCookOff: { standing, cookedOff: cookedOffAfter, magCount: magAfter, roundsNearby: roundCount, colonist: cAfter ? { health: cAfter.pawn?.health, dead: cAfter.pawn?.dead, downed: cAfter.pawn?.downed } : { gone: true, corpsesNearby: corpses.length }, healthAtStart: health0 },
  }, errors);
}

// ------------------------------------------------------------------ cases, retries, CLI

const BOTH = ['ce', 'standalone'];
export const CASES = {
  barrel: { run: barrel, modes: BOTH },
  smoke: { run: smoke, modes: BOTH },
  enclosed: { run: enclosed, modes: BOTH },
  'view-transfer': { run: viewTransfer, modes: BOTH },
  'fcs-gate': { run: fcsGate, modes: BOTH },
  'cook-off': { run: cookOff, modes: BOTH },
};

/**
 * Runs one case against the game on `port` with standalone_fire.mjs's retry rule. Returns the printed line:
 * {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes, noLaunchSnapshots, setupError?}.
 */
export async function runCase(name, { port, mode }) {
  const c = CASES[name];
  if (!c) throw new SetupError(`unknown case ${name}; one of ${Object.keys(CASES).join(', ')}`);
  const { result: r, attempts, outcomes, snapshots } = await withRetries(() => c.run({ port }));
  const line = { case: name, mode, backend: r.backend ?? null, pass: !r.setupError && r.pass === true };
  if (r.setupError) return { ...line, setupError: r.setupError, attempts, attemptOutcomes: outcomes };
  const d = r.details || {};
  return { ...line, checks: d.checks, facts: d.facts, errors: d.errors ?? [], attempts, attemptOutcomes: outcomes, noLaunchSnapshots: snapshots };
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
// The game process of this install only (its command line starts with the game's executable).
function gameRunning() {
  try {
    execFileSync('pgrep', ['-f', `^${GAME_EXE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`], { stdio: 'ignore' });
    return true;
  } catch { return false; }
}

async function launchGame(mode, savedata, port) {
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

async function quitGame(savedata) {
  const run = (cmd) => promisify(execFile)(process.execPath, [RUNNER, cmd, `--savedata=${savedata}`], { cwd: path.dirname(RUNNER) }).catch(() => {});
  await run('quit');
  for (let i = 0; i < 30 && gameRunning(); i++) await sleep(2000);
  if (gameRunning()) await run('stop');
  for (let i = 0; i < 30 && gameRunning(); i++) await sleep(2000);
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const mode = String(args.mode || '');
  const fail = (msg) => { console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: msg })); process.exit(2); };
  if (!MODES[mode]) fail(`--mode must be one of ${Object.keys(MODES).join(', ')}`);
  const names = !args.case || args.case === 'all' ? Object.keys(CASES).filter((n) => CASES[n].modes.includes(mode)) : String(args.case).split(',');
  for (const n of names) {
    if (!CASES[n]) fail(`unknown case ${n}; one of ${Object.keys(CASES).join(', ')}`);
    if (!CASES[n].modes.includes(mode)) fail(`case ${n} is not run in ${mode} mode (modes: ${CASES[n].modes.join(', ')})`);
  }
  const out = args.out ? path.resolve(String(args.out)) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const attach = args.port !== undefined;
  const port = attach ? Number(args.port) : DEFAULT_PORT;
  const tmp = out ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-feature-'));
  const savedata = path.join(out ?? tmp, `savedata-${mode}`);
  let exitCode = 0;
  try {
    if (!attach) await launchGame(mode, savedata, port);
    const backend = (await client(port).call('status', {}, 10000)).backend;
    if (backend !== MODES[mode].backend) throw new SetupError(`the game on port ${port} runs backend ${backend}, not ${MODES[mode].backend}`);
    for (const n of names) {
      const line = await runCase(n, { port, mode });
      console.log(JSON.stringify(line));
      if (out) fs.writeFileSync(path.join(out, `${mode}.${n}.json`), `${JSON.stringify(line)}\n`);
      if (line.setupError) exitCode = Math.max(exitCode, 2);
      else if (!line.pass) exitCode = Math.max(exitCode, 1);
    }
  } catch (e) {
    if (!(e instanceof SetupError)) throw e;
    console.log(JSON.stringify({ case: names.join(','), mode, pass: false, setupError: String(e.message) }));
    exitCode = 2;
  } finally {
    if (!attach) await quitGame(savedata);
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(exitCode);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
