#!/usr/bin/env node
// Phase 7 CIWS interception & ground-fallback scenarios, measured in-game through RimTestHarness.
//
//   node DevTools/dualmode/ciws_scenario.mjs --mode=standalone --case=all [--out=<dir>] [--port=<port>]

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  SetupError,
  client,
  newErrors,
  logCursor,
  spawnGunner,
  rangeGame,
  withRetries,
  halfSizeOf,
  waitPlaying,
} from './standalone_fire.mjs';
import { MODES, parseArgs, caseResult, spot } from './feature_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUNNER = path.resolve(HERE, '../../../RimTestHarness/runner/runner.js');
const DEFAULT_PORT = 18620;

const VULCAN = 'Turret_20mmM61Vulcan_Base';
const AVENGER = 'Turret_30mmGAU8Avenger_Base';
const AMMO_20_AP = 'Ammo_20x102mmNATO_AP';
const AMMO_30_AP = 'Ammo_30x173mmNATO_AP';
const OVERHEAD_SHELL = 'Bullet_Shell_HighExplosive';

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const IS_WIN = process.platform === 'win32';

function gameRunning() {
  if (IS_WIN) {
    try {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq RimWorld.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      if (/RimWorld\.exe/i.test(out)) return true;
      const out64 = execFileSync('tasklist', ['/FI', 'IMAGENAME eq RimWorldWin64.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      return /RimWorldWin64\.exe/i.test(out64);
    } catch {
      return false;
    }
  }
  try {
    execFileSync('pgrep', ['-f', 'RimWorld( |$)'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function launchGame(mode, savedata, port) {
  for (let waited = 0; gameRunning(); waited += 5) {
    if (waited === 0) console.error('a RimWorld instance is running; waiting for it to exit');
    if (waited > 15 * 60) throw new SetupError('another RimWorld instance kept running for 15 minutes');
    await sleep(5000);
  }
  fs.rmSync(savedata, { recursive: true, force: true });
  fs.mkdirSync(savedata, { recursive: true });
  const args = [RUNNER, 'launch', `--mods=${MODES[mode].mods}`, `--port=${port}`, `--savedata=${savedata}`];
  if (MODES[mode].extra) args.push(`--extra=${MODES[mode].extra}`);
  try {
    await promisify(execFile)(process.execPath, args, { cwd: path.dirname(RUNNER), maxBuffer: 64 * 64 * 1024 });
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

async function spawnCiwsTurret(h, defName, ammoDef, cell) {
  const turret = await h.call('spawn_thing', { defName, x: cell.x, z: cell.z, faction: 'player', power: true });
  await h.call('turret_ammo', { id: turret.id, ammoDef });
  const half = await halfSizeOf(h, defName).catch(() => 2);
  const colonist = await spawnGunner(h, { x: cell.x, z: cell.z }, 'player', half);
  const m = await h.call('man_turret', { id: turret.id, pawnId: colonist.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${defName}: ${JSON.stringify(m)}`);
  const info = await h.thing(turret.id);
  const magStart = info?.turret?.ammo?.magCount ?? null;
  if (magStart == null || magStart <= 0) throw new SetupError(`turret ${defName} has empty magazine after load`);
  return { turretId: turret.id, gunnerId: colonist.id, magStart, cell };
}

async function readIntMember(h, idOrRoot, pathName, rawRoot = false) {
  const root = rawRoot ? String(idOrRoot) : `thing:${idOrRoot}`;
  const res = await h.call('read_object', { root, path: pathName });
  return Number(res.value ?? 0);
}

async function magCountOf(h, id) {
  const info = await h.thing(id);
  return info?.turret?.ammo?.magCount ?? 0;
}

async function isThingAlive(h, id) {
  try {
    const t = await h.thing(id);
    return Boolean(t && t.spawned && !t.destroyed);
  } catch {
    return false;
  }
}

async function countDefNear(h, defName, cell, maxDist = 5) {
  const res = await h.call('query_things', { defName, limit: 200 });
  return (res.things ?? []).filter((t) => t.spawned && Math.hypot(t.x - cell.x, t.z - cell.z) <= maxDist).length;
}

async function countCorpsesNear(h, cell, maxDist = 6) {
  const res = await h.call('query_things', { class: 'Corpse', limit: 100 });
  return (res.things ?? []).filter((t) => t.spawned && Math.hypot(t.x - cell.x, t.z - cell.z) <= maxDist).length;
}

// ------------------------------------------------------------------ Cases

async function caseProjectileIntercept({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, VULCAN, AMMO_20_AP, at);
  // Pre-orient north (+Z, rotation 0) where the mortar shell flies over, and keep launcher beyond gun range (>75) or held safely.
  const shooterCell = { x: at.x, z: at.z + 80 };
  const targetCell = { x: at.x, z: at.z + 10 };
  const enemy = await h.call('spawn_pawn', { x: shooterCell.x, z: shooterCell.z, faction: 'Pirate', kind: 'Drifter' });
  await h.call('pawn_hold', { id: enemy.id, ticks: 2000 });

  const proj = await h.call('launch_projectile', {
    def: OVERHEAD_SHELL,
    x: shooterCell.x,
    z: shooterCell.z,
    launcherId: enemy.id,
    tx: targetCell.x,
    tz: targetCell.z,
  });

  let ticked = 0;
  let intercepted = 0;
  let alive = true;
  while (ticked < 400) {
    await h.tick(10);
    ticked += 10;
    intercepted = await readIntMember(h, ciws.turretId, 'InterceptedProjectilesCount');
    alive = await isThingAlive(h, proj.id);
    if (intercepted >= 1 && !alive) break;
  }

  const magAfter = await magCountOf(h, ciws.turretId);
  const errs = await newErrors(h, cursor);
  const checks = {
    interceptedAtLeastOne: intercepted >= 1,
    projectileDestroyed: alive === false,
    ammoConsumed: magAfter < ciws.magStart,
    noErrors: errs.length === 0,
  };
  return caseResult('projectile-intercept', (await h.call('status')).backend, checks, {
    intercepted,
    projectileAlive: alive,
    magStart: ciws.magStart,
    magAfter,
    ticked,
  }, errs);
}

async function caseFriendlyProjectileIgnored({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, VULCAN, AMMO_20_AP, at);
  // Use one of the range's drafted player colonists as the friendly launcher.
  const shooterId = m.colonists[0];
  const shooter = await h.thing(shooterId);
  const proj = await h.call('launch_projectile', {
    def: OVERHEAD_SHELL,
    x: shooter.x,
    z: shooter.z,
    launcherId: shooterId,
    tx: at.x,
    tz: at.z + 25,
  });

  await h.tick(180);
  const intercepted = await readIntMember(h, ciws.turretId, 'InterceptedProjectilesCount');
  const magAfter = await magCountOf(h, ciws.turretId);
  const errs = await newErrors(h, cursor);

  const checks = {
    notIntercepted: intercepted === 0,
    ammoUnchanged: magAfter === ciws.magStart,
    noErrors: errs.length === 0,
  };
  return caseResult('friendly-projectile-ignored', (await h.call('status')).backend, checks, {
    projectileId: proj.id,
    intercepted,
    magStart: ciws.magStart,
    magAfter,
  }, errs);
}

async function caseSkyfallerIntercept({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, AVENGER, AMMO_30_AP, at);
  const dropCell = { x: at.x, z: at.z + 25 };
  await h.call('clear_area', { x: dropCell.x - 5, z: dropCell.z - 5, w: 11, h: 11 });
  const pod = await h.call('spawn_drop_pod', {
    x: dropCell.x,
    z: dropCell.z,
    faction: 'hostile',
    ticksToImpact: 240,
  });

  let ticked = 0;
  let intercepted = 0;
  let podAlive = true;
  while (ticked < 260) {
    await h.tick(10);
    ticked += 10;
    intercepted = await readIntMember(h, ciws.turretId, 'InterceptedSkyfallersCount');
    podAlive = await isThingAlive(h, pod.id);
    if (intercepted >= 1 && !podAlive) break;
  }

  // Wait past the original impact window + 45-tick raid-wave quiet window so MapComponent_CIWSRaidTracker emits its summary alert.
  await h.tick(65);
  const raiderSpawned = await isThingAlive(h, pod.pawnId);
  const corpsesNear = await countCorpsesNear(h, dropCell, 6);
  const steelNear = await countDefNear(h, 'Steel', dropCell, 5);
  const slagNear = await countDefNear(h, 'ChunkSlagSteel', dropCell, 5);
  const smokerHeat = Number((await h.call('read_object', { root: `comp:${ciws.turretId}:CompTurretSmoker`, path: 'currentBurstHeat' }).catch(() => ({ value: 0 }))).value ?? 0);
  const magAfter = await magCountOf(h, ciws.turretId);
  const reportsSent = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'TotalRaidReportsSent', true);
  const reportedDetected = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'LastReportedDetectedCount', true);
  const reportedShotDown = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'LastReportedShotDownCount', true);
  const errs = await newErrors(h, cursor);

  const checks = {
    interceptedPod: intercepted >= 1,
    podDestroyed: podAlive === false,
    cargoDestroyed: raiderSpawned === false && corpsesNear === 0,
    crashDebrisDropped: steelNear >= 1 && slagNear >= 1,
    firingEffectsTriggered: smokerHeat > 0,
    ammoConsumed: magAfter < ciws.magStart,
    raidAlertSentOnce: reportsSent === 1 && reportedDetected === 1 && reportedShotDown === 1,
    noErrors: errs.length === 0,
  };
  return caseResult('skyfaller-intercept', (await h.call('status')).backend, checks, {
    intercepted,
    podAlive,
    raiderSpawned,
    corpsesNear,
    steelNear,
    slagNear,
    smokerHeat,
    magStart: ciws.magStart,
    magAfter,
    reportsSent,
    reportedDetected,
    reportedShotDown,
    ticked,
  }, errs);
}

async function caseMultiPodBurstCycle({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, AVENGER, AMMO_30_AP, at);
  const drop1 = { x: at.x - 16, z: at.z + 30 };
  const drop2 = { x: at.x + 16, z: at.z + 30 };
  await h.call('clear_area', { x: drop1.x - 5, z: drop1.z - 5, w: 11, h: 11 });
  await h.call('clear_area', { x: drop2.x - 5, z: drop2.z - 5, w: 11, h: 11 });

  const pod1 = await h.call('spawn_drop_pod', { x: drop1.x, z: drop1.z, faction: 'hostile', ticksToImpact: 260 });
  const pod2 = await h.call('spawn_drop_pod', { x: drop2.x, z: drop2.z, faction: 'hostile', ticksToImpact: 260 });

  let ticked = 0;
  let intercepted = 0;
  let pod1Alive = true;
  let pod2Alive = true;
  while (ticked < 320) {
    await h.tick(10);
    ticked += 10;
    intercepted = await readIntMember(h, ciws.turretId, 'InterceptedSkyfallersCount');
    pod1Alive = await isThingAlive(h, pod1.id);
    pod2Alive = await isThingAlive(h, pod2.id);
    if (intercepted >= 2 && !pod1Alive && !pod2Alive) break;
  }

  await h.tick(65);
  const raider1Alive = await isThingAlive(h, pod1.pawnId);
  const raider2Alive = await isThingAlive(h, pod2.pawnId);
  const corpses1 = await countCorpsesNear(h, drop1, 6);
  const corpses2 = await countCorpsesNear(h, drop2, 6);
  const steel1 = await countDefNear(h, 'Steel', drop1, 5);
  const slag1 = await countDefNear(h, 'ChunkSlagSteel', drop1, 5);
  const steel2 = await countDefNear(h, 'Steel', drop2, 5);
  const slag2 = await countDefNear(h, 'ChunkSlagSteel', drop2, 5);
  const smokerHeat = Number((await h.call('read_object', { root: `comp:${ciws.turretId}:CompTurretSmoker`, path: 'currentBurstHeat' }).catch(() => ({ value: 0 }))).value ?? 0);
  const magAfter = await magCountOf(h, ciws.turretId);
  const reportsSent = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'TotalRaidReportsSent', true);
  const reportedDetected = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'LastReportedDetectedCount', true);
  const reportedShotDown = await readIntMember(h, 'mapComponent:MapComponent_CIWSRaidTracker', 'LastReportedShotDownCount', true);
  const errs = await newErrors(h, cursor);

  const checks = {
    bothPodsIntercepted: intercepted >= 2 && !pod1Alive && !pod2Alive,
    allRaidersVaporized: !raider1Alive && !raider2Alive && corpses1 === 0 && corpses2 === 0,
    debrisAtBothSites: steel1 >= 1 && slag1 >= 1 && steel2 >= 1 && slag2 >= 1,
    firingEffectsTriggered: smokerHeat > 0 && magAfter < ciws.magStart,
    singleRaidSummaryAlert: reportsSent === 1 && reportedDetected === 2 && reportedShotDown === 2,
    noErrors: errs.length === 0,
  };
  return caseResult('multi-pod-burst-cycle', (await h.call('status')).backend, checks, {
    intercepted,
    pod1Alive,
    pod2Alive,
    raider1Alive,
    raider2Alive,
    corpses1,
    corpses2,
    steel1,
    slag1,
    steel2,
    slag2,
    smokerHeat,
    magStart: ciws.magStart,
    magAfter,
    reportsSent,
    reportedDetected,
    reportedShotDown,
    ticked,
  }, errs);
}

async function caseFriendlySkyfallerIgnored({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, AVENGER, AMMO_30_AP, at);
  const dropCell = { x: at.x, z: at.z + 25 };
  const pod = await h.call('spawn_drop_pod', {
    x: dropCell.x,
    z: dropCell.z,
    faction: 'player',
    ticksToImpact: 120,
  });

  // Give plenty of ticks for the drop pod to touch down and open normally.
  await h.tick(260);
  const intercepted = await readIntMember(h, ciws.turretId, 'InterceptedSkyfallersCount');
  const magAfter = await magCountOf(h, ciws.turretId);
  const pawnAlive = await isThingAlive(h, pod.pawnId);
  const errs = await newErrors(h, cursor);

  const checks = {
    notIntercepted: intercepted === 0,
    ammoUnchanged: magAfter === ciws.magStart,
    friendlyPawnLandedSafely: pawnAlive === true,
    noErrors: errs.length === 0,
  };
  return caseResult('friendly-skyfaller-ignored', (await h.call('status')).backend, checks, {
    intercepted,
    magStart: ciws.magStart,
    magAfter,
    pawnAlive,
  }, errs);
}

async function caseToggleDisableAndSave({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, VULCAN, AMMO_20_AP, at);
  const gizmoRes = await h.call('gizmos', { id: ciws.turretId });
  const labels = (gizmoRes.gizmos ?? []).map((g) => g.label);
  const hasProjToggle = labels.includes('Intercept Projectiles');
  const hasSkyToggle = labels.includes('Intercept Drop Pods');

  // Toggle projectile interception OFF.
  if (hasProjToggle) {
    await h.call('gizmo_click', { id: ciws.turretId, label: 'Intercept Projectiles' });
  }

  const saveName = `amc_phase7_ciws_save_${mode}`;
  await h.call('save_game', { name: saveName });
  await h.call('load_save', { name: saveName });
  await waitPlaying(h, { intervalMs: 25 });

  // While disabled across save/load, overhead hostile shell should NOT be intercepted.
  const shooterCell = { x: at.x, z: at.z + 80 };
  const targetCell = { x: at.x, z: at.z + 10 };
  const enemy = await h.call('spawn_pawn', { x: shooterCell.x, z: shooterCell.z, faction: 'Pirate', kind: 'Drifter' });
  await h.call('pawn_hold', { id: enemy.id, ticks: 2000 });

  await h.call('launch_projectile', {
    def: OVERHEAD_SHELL,
    x: shooterCell.x,
    z: shooterCell.z,
    launcherId: enemy.id,
    tx: targetCell.x,
    tz: targetCell.z,
  });
  await h.tick(180);
  const interceptedWhileDisabled = await readIntMember(h, ciws.turretId, 'InterceptedProjectilesCount');
  const magWhileDisabled = await magCountOf(h, ciws.turretId);

  // Re-enable projectile interception and confirm next shell IS intercepted.
  if (hasProjToggle) {
    await h.call('gizmo_click', { id: ciws.turretId, label: 'Intercept Projectiles' });
  }
  const proj2 = await h.call('launch_projectile', {
    def: OVERHEAD_SHELL,
    x: shooterCell.x,
    z: shooterCell.z,
    launcherId: enemy.id,
    tx: targetCell.x,
    tz: targetCell.z,
  });
  let ticked = 0;
  let interceptedAfterEnable = 0;
  while (ticked < 400) {
    await h.tick(10);
    ticked += 10;
    interceptedAfterEnable = await readIntMember(h, ciws.turretId, 'InterceptedProjectilesCount');
    if (interceptedAfterEnable >= 1 && !(await isThingAlive(h, proj2.id))) break;
  }

  const magAfterEnable = await magCountOf(h, ciws.turretId);
  const errs = await newErrors(h, cursor);

  const checks = {
    togglesPresent: hasProjToggle && hasSkyToggle,
    disabledPersistedAcrossLoad: interceptedWhileDisabled === 0 && magWhileDisabled === ciws.magStart,
    reEnabledIntercepts: interceptedAfterEnable >= 1 && magAfterEnable < magWhileDisabled,
    noErrors: errs.length === 0,
  };
  return caseResult('toggle-disable-and-save', (await h.call('status')).backend, checks, {
    labels,
    interceptedWhileDisabled,
    magWhileDisabled,
    interceptedAfterEnable,
    magAfterEnable,
  }, errs);
}

async function caseGroundFallback({ port, mode }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const at = spot(m, 0);
  const ciws = await spawnCiwsTurret(h, VULCAN, AMMO_20_AP, at);
  const targetCell = { x: at.x, z: at.z + 25 };
  const hostile = await h.call('spawn_pawn', { x: targetCell.x, z: targetCell.z, faction: 'Pirate', kind: 'Drifter' });
  await h.call('pawn_hold', { id: hostile.id, ticks: 1000 });

  let ticked = 0;
  let magAfter = ciws.magStart;
  while (ticked < 360) {
    await h.tick(15);
    ticked += 15;
    magAfter = await magCountOf(h, ciws.turretId);
    if (magAfter < ciws.magStart) break;
  }

  // Regression check for [Error_1]: Architect-style blueprint placement of direct-fire autocannons/cannons must not throw NullReferenceException.
  const bpSpot = { x: at.x + 12, z: at.z };
  await h.call('clear_area', { x: bpSpot.x - 4, z: bpSpot.z - 4, w: 9, h: 9 });
  const blueprintDefs = ['Turret_20mmFlak38_Base', VULCAN, 'Turret_155mmGCT_Base'];
  const blueprintsPlaced = [];
  for (const defName of blueprintDefs) {
    const bp = await h.call('place_blueprint', { defName, x: bpSpot.x, z: bpSpot.z });
    blueprintsPlaced.push({ defName, id: bp.id });
    await h.call('destroy_thing', { id: bp.id });
  }

  const errs = await newErrors(h, cursor);
  const checks = {
    engagedGroundTarget: magAfter < ciws.magStart,
    blueprintsPlacedCleanly: blueprintsPlaced.length === blueprintDefs.length && blueprintsPlaced.every((b) => b.id > 0),
    noErrors: errs.length === 0,
  };
  return caseResult('ground-fallback', (await h.call('status')).backend, checks, {
    magStart: ciws.magStart,
    magAfter,
    ticked,
    blueprintsPlaced,
  }, errs);
}

export const CASES = {
  'projectile-intercept': { modes: ['standalone'], run: caseProjectileIntercept },
  'friendly-projectile-ignored': { modes: ['standalone'], run: caseFriendlyProjectileIgnored },
  'skyfaller-intercept': { modes: ['standalone'], run: caseSkyfallerIntercept },
  'multi-pod-burst-cycle': { modes: ['standalone'], run: caseMultiPodBurstCycle },
  'friendly-skyfaller-ignored': { modes: ['standalone'], run: caseFriendlySkyfallerIgnored },
  'toggle-disable-and-save': { modes: ['standalone'], run: caseToggleDisableAndSave },
  'ground-fallback': { modes: ['standalone'], run: caseGroundFallback },
};

async function runCliLocal() {
  const args = parseArgs();
  const mode = String(args.mode || 'standalone');
  const fail = (msg) => { console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: msg })); process.exit(2); };
  if (!MODES[mode]) fail(`--mode must be one of ${Object.keys(MODES).join(', ')}`);
  const attach = args.port !== undefined;
  const names = (!args.case || args.case === 'all') ? Object.keys(CASES) : String(args.case).split(',');
  for (const n of names) if (!CASES[n]) fail(`unknown case ${n}`);

  const out = args.out ? path.resolve(String(args.out)) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const port = attach ? Number(args.port) : DEFAULT_PORT;
  const tmp = out ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-ciws-'));
  const savedata = path.join(out ?? tmp, `savedata-${mode}`);
  let exitCode = 0;

  try {
    if (!attach) await launchGame(mode, savedata, port);
    const backend = (await client(port).call('status', {}, 10000)).backend;
    if (backend !== MODES[mode].backend) throw new SetupError(`backend on port ${port} is ${backend}, expected ${MODES[mode].backend}`);

    for (const n of names) {
      const once = () => CASES[n].run({ port, mode });
      const { result: r, attempts, outcomes } = await withRetries(once, {});
      const line = { case: n, mode, backend: r.backend ?? backend, pass: !r.setupError && r.pass === true, ...r.details, attempts, attemptOutcomes: outcomes };
      if (r.setupError) {
        line.setupError = r.setupError;
        exitCode = Math.max(exitCode, 2);
      } else if (!line.pass) {
        exitCode = Math.max(exitCode, 1);
      }
      console.log(JSON.stringify(line));
      if (out) fs.writeFileSync(path.join(out, `${mode}.${n}.json`), `${JSON.stringify(line)}\n`);
    }
  } catch (e) {
    console.log(JSON.stringify({ case: names.join(','), mode, pass: false, setupError: String(e.message || e) }));
    exitCode = 2;
  } finally {
    if (!attach) await quitGame(savedata);
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(exitCode);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCliLocal();
