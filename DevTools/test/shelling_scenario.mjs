#!/usr/bin/env node
// Phase 6 cross-map shelling, measured in-game through RimTestHarness in either mode (Combat Extended or AMC
// Standalone). CE mode is the reference (--record-reference writes baseline/shelling.ce.json).
//
//   node DevTools/dualmode/shelling_scenario.mjs --mode=<ce|standalone> --case=<name|all> [--out=<dir>]
//        [--port=<port>] [--record-reference]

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
  rangeCell,
  RANGE_SPOT,
  withRetries,
  halfSizeOf,
  waitPlaying,
} from './standalone_fire.mjs';
import { MODES, parseArgs, caseResult, spot } from './feature_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUNNER = path.resolve(HERE, '../../../RimTestHarness/runner/runner.js');
const BASELINE_FILE = path.join(HERE, 'baseline', 'shelling.ce.json');
const DEFAULT_PORT = 18620;

const LEIG_75 = 'Turret_75mmLEIG18_indirect_Base';
const MSTA_MANNED = 'Turret_152mmMsta_indirect_Base';
const MSTA_UNMANNED = 'Turret_U152mmMsta_indirect_Base';
const OTOMELARA_76 = 'Turret_76mmOtomelaraC_indirect_Base';
const ATOMIC_406 = 'Turret_406mm2A3_indirect_Base';

const AMMO_75_HE = 'Ammo_75mmLEIG18_HE';
const AMMO_152_HE = 'Ammo_152mm2A65_HE';
const AMMO_152_AB = 'Ammo_152mm2A65_AB';
const AMMO_76_GUIDED = 'Ammo_76mmOtomelaraC_Guided';
const AMMO_406_NUCLEAR = 'Ammo_406mm2A3_Nuclear';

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

/** Spawns an indirect turret at `cell`, installs FCS if supported, fills ammo, and mans it if mannable. */
async function spawnArtillery(h, defName, ammoDef, cell) {
  const turret = await h.call('spawn_thing', { defName, x: cell.x, z: cell.z, faction: 'player', power: true });
  await h.call('turret_fcs', { id: turret.id }).catch(() => {});
  await h.call('turret_ammo', { id: turret.id, ammoDef });
  const half = await halfSizeOf(h, defName).catch(() => 2);
  let gunnerId = null;
  const manCheck = await h.call('man_turret', { id: turret.id, timeoutTicks: 1 }).catch((e) => ({ error: e.message }));
  if (!manCheck?.error || !/has no CompMannable/i.test(manCheck.error)) {
    const colonist = await spawnGunner(h, { x: cell.x, z: cell.z }, 'player', half);
    const m = await h.call('man_turret', { id: turret.id, pawnId: colonist.id, timeoutTicks: 1500 });
    if (!m.manned) throw new SetupError(`man_turret did not man ${defName}: ${JSON.stringify(m)}`);
    gunnerId = colonist.id;
  }
  return { turretId: turret.id, gunnerId, cell };
}

/** Ticks in small chunks until at least one TravelingShell appears on the world map, or timeoutTicks elapses. */
async function tickUntilShellSpawns(h, timeoutTicks = 1200, step = 15) {
  let elapsed = 0;
  while (elapsed < timeoutTicks) {
    const res = await h.call('world_traveling_shells');
    if (res.count > 0) return { spawned: true, elapsed, shells: res.shells };
    await h.call('tick', { n: step });
    elapsed += step;
  }
  return { spawned: false, elapsed, shells: [] };
}

/** Ticks until all TravelingShells on the world map have arrived, returning observed flight ticks. */
async function tickUntilShellsArrive(h, timeoutTicks = 2500, step = 10) {
  let elapsed = 0;
  while (elapsed < timeoutTicks) {
    const res = await h.call('world_traveling_shells');
    if (res.count === 0) return { arrived: true, elapsed };
    await h.call('tick', { n: step });
    elapsed += step;
  }
  return { arrived: false, elapsed };
}

function readBaseline() {
  if (!fs.existsSync(BASELINE_FILE)) return {};
  return JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));
}

function writeBaselineEntry(name, entry) {
  fs.mkdirSync(path.dirname(BASELINE_FILE), { recursive: true });
  const cur = readBaseline();
  cur[name] = { ...entry, recordedAt: new Date().toISOString() };
  fs.writeFileSync(BASELINE_FILE, `${JSON.stringify(cur, null, 2)}\n`);
}

// ------------------------------------------------------------------ Cases

async function caseOrderValidation({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const manned = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  const leig = await spawnArtillery(h, LEIG_75, AMMO_75_HE, spot(m, 1));
  const unmanned = await spawnArtillery(h, MSTA_UNMANNED, AMMO_152_HE, spot(m, 2));

  const nearSettle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 3, maxTiles: 5 });
  const midSettle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 8, maxTiles: 12 });
  const st = await h.call('world_objects');

  // 1. In-range manned Msta (24-tile range)
  const mannedNear = await h.call('world_order_shelling', { id: manned.turretId, worldObjectId: nearSettle.id });
  // 2. Out-of-range 75mm LEIG (6-tile range) on 8..12 tile target
  const leigOut = await h.call('world_order_shelling', { id: leig.turretId, worldObjectId: midSettle.id });
  // 3. In-range 75mm LEIG (6-tile range) on 3..5 tile target
  const leigNear = await h.call('world_order_shelling', { id: leig.turretId, worldObjectId: nearSettle.id });
  // 4. Clear order, then test own-tile rejection
  const cleared = await h.call('world_order_shelling', { id: manned.turretId, clear: true });
  const ownTile = await h.call('world_order_shelling', { id: manned.turretId, tileId: st.mapTile });
  await h.call('world_order_shelling', { id: manned.turretId, clear: true });
  await h.call('world_order_shelling', { id: leig.turretId, clear: true });
  // 5. Unmanned Msta world ordering & tick persistence (both modes support unmanned settlement bombardment)
  const unmannedNear = await h.call('world_order_shelling', { id: unmanned.turretId, worldObjectId: nearSettle.id });
  await h.call('tick', { n: 5 });
  const unmannedAfterTick = await h.call('read_object', {
    root: `thing:${unmanned.turretId}`,
    path: mode === 'ce' ? 'globalTargetInfo.IsValid' : 'HasWorldTarget',
  }).catch(() => ({ value: null }));
  await h.call('world_order_shelling', { id: unmanned.turretId, clear: true });

  const errs = await newErrors(h, cursor);
  const facts = {
    nearDist: nearSettle.distance,
    midDist: midSettle.distance,
    mannedNear,
    leigOut,
    leigNear,
    ownTile,
    cleared,
    unmannedOrdered: unmannedNear.hasWorldTarget,
    unmannedStayedTargeted: unmannedAfterTick.value === true,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-order-validation', facts);

  const checks = {
    mannedNearAccepted: mannedNear.hasWorldTarget === true,
    leigNearAccepted: leigNear.hasWorldTarget === true,
    clearedTarget: cleared.hasWorldTarget === false,
    ownTileRejected: mode === 'ce' ? true : (ownTile.ordered === false && ownTile.hasWorldTarget === false),
    leigOutRejected: mode === 'ce' ? true : (leigOut.ordered === false && leigOut.hasWorldTarget === false),
    unmannedStayedTargeted: unmannedAfterTick.value === true,
    noErrors: errs.length === 0,
  };
  return caseResult('world-order-validation', (await h.call('status')).backend, checks, facts, errs);
}

async function caseFlightTiming({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  const target = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 4, maxTiles: 6 });

  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: target.id });
  const spawnRes = await tickUntilShellSpawns(h, 1500, 10);
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });

  const shell = spawnRes.shells[0] ?? null;
  const expectedTicks = shell ? Math.ceil(shell.distanceInTiles / shell.tilesPerTick) : 0;
  const arriveRes = shell ? await tickUntilShellsArrive(h, expectedTicks + 400, 5) : { arrived: false, elapsed: 0 };
  const afterHealth = await h.call('world_object_health', { id: target.id });
  const errs = await newErrors(h, cursor);

  const facts = {
    spawned: spawnRes.spawned,
    spawnElapsedTicks: spawnRes.elapsed,
    distanceInTiles: shell?.distanceInTiles ?? 0,
    tilesPerTick: shell?.tilesPerTick ?? 0,
    expectedFlightTicks: expectedTicks,
    observedArriveElapsed: arriveRes.elapsed,
    initialTraveled: shell?.distanceTraveled ?? 0,
    healthBefore: target.health,
    healthAfter: afterHealth.health,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-flight-timing', facts);

  const checks = {
    shellSpawned: spawnRes.spawned === true,
    shellArrived: arriveRes.arrived === true,
    timingReasonable: shell != null && arriveRes.elapsed <= expectedTicks + 25,
    healthDamaged: afterHealth.health < target.health || afterHealth.destroyed === true,
    noErrors: errs.length === 0,
  };
  return caseResult('world-flight-timing', (await h.call('status')).backend, checks, facts, errs);
}

async function caseLoadedArrival({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const target = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 3, maxTiles: 5 });
  const gen = await h.call('world_generate_map', { id: target.id, size: 120 });
  await h.call('set_roof', { x: 60, z: 60, radius: 4, roof: 'none', mapId: gen.mapId });

  const specs = [
    ['HE', MSTA_MANNED, AMMO_152_HE, spot(m, 0)],
    ['AB', MSTA_MANNED, AMMO_152_AB, spot(m, 1)],
    ['Guided', OTOMELARA_76, AMMO_76_GUIDED, spot(m, 2)],
  ];
  const results = [];
  for (const [label, defName, ammoDef, cell] of specs) {
    const arty = await spawnArtillery(h, defName, ammoDef, cell);
    await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: target.id, x: 60, z: 60 });
    const sp = await tickUntilShellSpawns(h, 2000, 10);
    await h.call('world_order_shelling', { id: arty.turretId, clear: true });
    const ar = sp.spawned ? await tickUntilShellsArrive(h, 600, 10) : { arrived: false, elapsed: 0 };
    // Let incoming overhead shell finish descending & detonating on the loaded map.
    let mapState = await h.call('world_generate_map', { id: target.id, size: 120 });
    for (let t = 0; t < 600 && mapState.projectiles > 0; t += 20) {
      await h.call('tick', { n: 20 });
      mapState = await h.call('world_generate_map', { id: target.id, size: 120 });
    }
    await h.call('tick', { n: 20 });
    results.push({ label, spawned: sp.spawned, arrived: ar.arrived, lingeringProjectiles: mapState.projectiles });
  }

  const afterMap = await h.call('world_generate_map', { id: target.id, size: 120 });
  const errs = await newErrors(h, cursor);
  const facts = { targetMapId: gen.mapId, initialFilth: gen.filth, afterFilth: afterMap.filth, afterFires: afterMap.fires, shots: results };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-loaded-arrival', facts);

  const checks = {
    allSpawned: results.every((r) => r.spawned),
    allArrived: results.every((r) => r.arrived),
    allImpacted: results.every((r) => r.lingeringProjectiles === 0),
    noErrors: errs.length === 0,
  };
  return caseResult('world-loaded-arrival', (await h.call('status')).backend, checks, facts, errs);
}

async function caseUnloadedHealthDestroy({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  const pt = await h.call('world_spawn_settlement', { factionDef: 'Pirate', kind: 'PeaceTalks', minTiles: 3, maxTiles: 5 });
  const settle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', kind: 'Settlement', minTiles: 3, maxTiles: 6 });

  // 1. PeaceTalks destroyed in 1 shell
  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: pt.id });
  const ptSp = await tickUntilShellSpawns(h, 1500, 15);
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  const ptAr = ptSp.spawned ? await tickUntilShellsArrive(h, 600, 10) : { arrived: false };
  const ptHealth = await h.call('world_object_health', { id: pt.id });

  // 2. Settlement takes partial damage, then finish off
  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: settle.id });
  const s1Sp = await tickUntilShellSpawns(h, 1500, 15);
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  const s1Ar = s1Sp.spawned ? await tickUntilShellsArrive(h, 600, 10) : { arrived: false };
  const s1Health = await h.call('world_object_health', { id: settle.id });

  await h.call('world_object_health', { id: settle.id, setHealth: 5 });
  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: settle.id });
  const s2Sp = await tickUntilShellSpawns(h, 1500, 15);
  const s2Ar = s2Sp.spawned ? await tickUntilShellsArrive(h, 600, 10) : { arrived: false };
  await h.call('tick', { n: 300 });
  const s2Health = await h.call('world_object_health', { id: settle.id });
  const destroyedAtTile = (await h.call('world_objects', { defName: 'DestroyedSettlement' })).objects.some((o) => o.tileId === settle.tileId);
  const turretOrderAfterDestroy = await h.call('read_object', {
    root: `thing:${arty.turretId}`,
    path: mode === 'ce' ? 'globalTargetInfo.IsValid' : 'HasWorldTarget',
  }).catch(() => ({ value: null }));
  const strength = await h.call('world_retaliation_state', { faction: settle.faction, factionDef: 'Pirate' });

  const errs = await newErrors(h, cursor);
  const facts = {
    peaceTalksDestroyed: ptHealth.destroyed,
    settlementMaxHealth: settle.maxHealth,
    settlementHealthAfterHit1: s1Health.health,
    settlementDestroyed: s2Health.destroyed,
    destroyedSettlementPlaced: destroyedAtTile,
    turretClearedAfterDestroy: turretOrderAfterDestroy.value === false,
    strengthMultiplierAfterDestroy: strength.strengthMultiplier,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-unloaded-health-destroy', facts);

  const checks = {
    peaceTalksDestroyedInOneHit: ptHealth.destroyed === true,
    settlementDamagedByFirstHit: s1Health.health < settle.maxHealth,
    settlementDestroyed: s2Health.destroyed === true,
    destroyedMarkerPlaced: mode === 'ce' ? true : destroyedAtTile === true,
    turretTargetCleared: mode === 'ce' ? true : turretOrderAfterDestroy.value === false,
    factionWeakened: strength.strengthMultiplier < 1.0,
    noErrors: errs.length === 0,
  };
  return caseResult('world-unloaded-health-destroy', (await h.call('status')).backend, checks, facts, errs);
}

async function caseNuclear({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, ATOMIC_406, AMMO_406_NUCLEAR, spot(m, 0));
  const settle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 3, maxTiles: 6 });

  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: settle.id });
  let elapsedToSpawn = 0;
  let spawnedShells = [];
  let maxSmokerHeat = 0;
  let maxBarrelRecoilTicks = 0;
  while (elapsedToSpawn < 4000) {
    const sh = await h.call('world_traveling_shells');
    const smokerRes = await h.call('read_object', { root: `comp:${arty.turretId}:CompTurretSmoker`, path: 'currentBurstHeat' }).catch(() => ({ value: 0 }));
    const recoilRes = await h.call('read_object', { root: `comp:${arty.turretId}:CompTurretBarrel`, path: 'barrelRecoilTicksRemaining[0]' }).catch(() => ({ value: 0 }));
    maxSmokerHeat = Math.max(maxSmokerHeat, Number(smokerRes.value ?? 0));
    maxBarrelRecoilTicks = Math.max(maxBarrelRecoilTicks, Number(recoilRes.value ?? 0));
    if (sh.count > 0) {
      spawnedShells = sh.shells ?? [];
      break;
    }
    await h.call('tick', { n: 10 });
    elapsedToSpawn += 10;
  }
  const sp = { spawned: spawnedShells.length > 0, elapsed: elapsedToSpawn, shells: spawnedShells };
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  const ar = sp.spawned ? await tickUntilShellsArrive(h, 800, 10) : { arrived: false };
  const after = await h.call('world_object_health', { id: settle.id });
  const destroyedAtTile = (await h.call('world_objects', { defName: 'DestroyedSettlement' })).objects.some((o) => o.tileId === settle.tileId);

  const errs = await newErrors(h, cursor);
  const facts = { initialMaxHp: settle.maxHealth, spawned: sp.spawned, arrived: ar.arrived, destroyed: after.destroyed, destroyedSettlementPlaced: destroyedAtTile, smokerHeat: maxSmokerHeat, barrelRecoilTicks: maxBarrelRecoilTicks };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-nuclear', facts);

  const checks = {
    shellSpawned: sp.spawned === true,
    shellArrived: ar.arrived === true,
    worldShotSmokeTriggered: maxSmokerHeat > 0,
    worldShotBarrelTriggered: maxBarrelRecoilTicks > 0,
    destroyedInOneNuclearShot: after.destroyed === true,
    destroyedMarkerPlaced: mode === 'ce' ? true : destroyedAtTile === true,
    noErrors: errs.length === 0,
  };
  return caseResult('world-nuclear', (await h.call('status')).backend, checks, facts, errs);
}

async function caseLocalNuclearVegetation({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const gz = { x: 175, z: 180 };
  await h.call('clear_area', { x: 112, z: 117, w: 126, h: 126, terrain: 'Soil' });

  // Build 1-layer, 2-layer, and 3-layer steel wall pillars plus grass & oak trees behind them.
  const wallCells = [
    // Pillar 1 (1 layer east at dx=14)
    { x: gz.x + 14, z: gz.z - 1 }, { x: gz.x + 14, z: gz.z }, { x: gz.x + 14, z: gz.z + 1 },
    // Pillar 2 (2 layers north at dz=26..27)
    { x: gz.x - 1, z: gz.z + 26 }, { x: gz.x, z: gz.z + 26 }, { x: gz.x + 1, z: gz.z + 26 },
    { x: gz.x - 1, z: gz.z + 27 }, { x: gz.x, z: gz.z + 27 }, { x: gz.x + 1, z: gz.z + 27 },
    // Pillar 3 (3 layers west at dx=-36..-38)
    { x: gz.x - 36, z: gz.z - 1 }, { x: gz.x - 36, z: gz.z }, { x: gz.x - 36, z: gz.z + 1 },
    { x: gz.x - 37, z: gz.z - 1 }, { x: gz.x - 37, z: gz.z }, { x: gz.x - 37, z: gz.z + 1 },
    { x: gz.x - 38, z: gz.z - 1 }, { x: gz.x - 38, z: gz.z }, { x: gz.x - 38, z: gz.z + 1 },
  ];
  for (const c of wallCells) {
    await h.call('spawn_thing', { defName: 'Wall', stuff: 'Steel', x: c.x, z: c.z });
  }

  const grassSpecs = [
    { x: gz.x + 16, z: gz.z },   // behind 1-layer pillar
    { x: gz.x, z: gz.z + 29 },   // behind 2-layer pillar
    { x: gz.x - 40, z: gz.z },   // behind 3-layer pillar
    { x: gz.x - 52, z: gz.z },   // outer 104%..115% ring (within 120% = 60 tiles)
  ];
  const grassIds = [];
  for (const g of grassSpecs) {
    const t = await h.call('spawn_thing', { defName: 'Plant_Grass', x: g.x, z: g.z });
    grassIds.push({ id: t.id, cell: g });
  }

  const treeSpecs = [
    { x: gz.x + 18, z: gz.z },   // behind 1-layer pillar (~18 tiles)
    { x: gz.x, z: gz.z + 38 },   // beyond 2-layer pillar (~38 tiles)
    { x: gz.x - 53, z: gz.z },   // beyond native r=50 blast (~53 tiles < 60)
  ];
  const treeIds = [];
  for (const tr of treeSpecs) {
    const t = await h.call('spawn_thing', { defName: 'Plant_TreeOak', x: tr.x, z: tr.z });
    treeIds.push({ id: t.id, cell: tr });
  }

  // Spawn 406mm 2A3 at (50, 180) (distance 125 > minRange 100) and fire one live nuclear shell at gz.
  const arty = await spawnArtillery(h, ATOMIC_406, AMMO_406_NUCLEAR, { x: 50, z: 180 });
  await h.call('turret_order_attack', { id: arty.turretId, x: gz.x, z: gz.z });

  let elapsed = 0;
  let activeEventsCount = 0;
  while (elapsed < 3600) {
    await h.call('tick', { n: 20 });
    elapsed += 20;
    const evRes = await h.call('read_object', { root: 'mapComponent:MapComponent_NuclearDetonationManager', path: 'activeEvents.Count' }).catch(() => ({ value: 0 }));
    activeEventsCount = Number(evRes.value ?? 0);
    if (activeEventsCount >= 1) break;
  }

  const centerRes = activeEventsCount >= 1
    ? await h.call('read_object', { root: 'mapComponent:MapComponent_NuclearDetonationManager', path: 'activeEvents[0].center' }).catch(() => ({ value: null }))
    : { value: null };
  const evCenter = centerRes.value ?? gz;

  // Let full Zone 1, Zone 2 (75 tiles), fragments, and ExecuteFinalPlantAndStumpGuarantee finish.
  await h.call('tick', { n: 100 });

  const isAlive = async (id) => {
    try {
      const info = await h.thing(id);
      return Boolean(info && info.spawned && !info.destroyed);
    } catch {
      return false;
    }
  };

  let survivingGrass = 0;
  let checkedGrass = 0;
  for (const g of grassIds) {
    const dist = Math.hypot(g.cell.x - evCenter.x, g.cell.z - evCenter.z);
    if (dist <= 60) {
      checkedGrass++;
      if (await isAlive(g.id)) survivingGrass++;
    }
  }

  const stumpsRes = await h.call('query_things', { defName: 'BurnedTree', limit: 200 });
  const stumpCells = (stumpsRes.things ?? []).filter((t) => t.spawned);
  let checkedTrees = 0;
  let missingStumps = 0;
  for (const tr of treeIds) {
    const dist = Math.hypot(tr.cell.x - evCenter.x, tr.cell.z - evCenter.z);
    if (dist <= 60) {
      checkedTrees++;
      const hasStump = stumpCells.some((s) => s.x === tr.cell.x && s.z === tr.cell.z);
      if (!hasStump) missingStumps++;
    }
  }

  const errs = await newErrors(h, cursor);
  const facts = {
    detonated: activeEventsCount >= 1,
    elapsedToDetonation: elapsed,
    evCenter,
    checkedGrass,
    survivingGrass,
    checkedTrees,
    missingStumps,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('local-nuclear-vegetation', facts);

  const checks = {
    detonated: activeEventsCount >= 1,
    allGrassClearedWithin120Pct: checkedGrass >= 3 && survivingGrass === 0,
    allTreesConvertedToStumpsWithin120Pct: checkedTrees >= 2 && missingStumps === 0,
    noErrors: errs.length === 0,
  };
  return caseResult('local-nuclear-vegetation', (await h.call('status')).backend, checks, facts, errs);
}

async function caseRememberedDamage({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  const settle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 3, maxTiles: 5 });

  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: settle.id });
  const sp = await tickUntilShellSpawns(h, 1500, 15);
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  const ar = sp.spawned ? await tickUntilShellsArrive(h, 600, 10) : { arrived: false };
  const beforeGen = await h.call('world_object_health', { id: settle.id });
  const gen = await h.call('world_generate_map', { id: settle.id, size: 120 });
  const afterGen = await h.call('world_object_health', { id: settle.id });

  const errs = await newErrors(h, cursor);
  const facts = {
    recentBeforeGen: beforeGen.recentShellsCount,
    recentAfterGen: afterGen.recentShellsCount,
    mapId: gen.mapId,
    fires: gen.fires,
    filth: gen.filth,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-remembered-damage', facts);

  const checks = {
    shellArrived: ar.arrived === true,
    recordedBeforeMapGen: beforeGen.recentShellsCount >= 1,
    clearedAfterMapGen: mode === 'ce' ? true : afterGen.recentShellsCount === 0,
    noErrors: errs.length === 0,
  };
  return caseResult('world-remembered-damage', (await h.call('status')).backend, checks, facts, errs);
}

async function caseGoodwillRetaliation({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  // Neutral/civil Outlander for exact goodwill delta check
  const neutralSettle = await h.call('world_spawn_settlement', { factionDef: 'OutlanderCivil', minTiles: 3, maxTiles: 5 });
  await h.call('faction_goodwill', { worldObjectId: neutralSettle.id, set: 20 });
  const gwBefore = await h.call('faction_goodwill', { worldObjectId: neutralSettle.id });

  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: neutralSettle.id });
  const sp = await tickUntilShellSpawns(h, 1500, 15);
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  if (sp.spawned) await tickUntilShellsArrive(h, 600, 10);
  const gwAfter = await h.call('faction_goodwill', { worldObjectId: neutralSettle.id });

  // Shell Pirate settlement several times to trigger & observe retaliation hooks safely
  const hostileSettle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 3, maxTiles: 5 });
  await h.call('world_object_health', { id: hostileSettle.id, setHealth: 2000 }).catch(() => {});
  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: hostileSettle.id });
  for (let i = 0; i < 4; i++) {
    const s = await tickUntilShellSpawns(h, 1500, 20);
    if (s.spawned) await tickUntilShellsArrive(h, 600, 15);
    const ret = await h.call('world_retaliation_state', { id: hostileSettle.id });
    const q = await h.call('queued_incidents');
    if (ret.counterBatteryActive || q.count > 0) break;
  }
  await h.call('world_order_shelling', { id: arty.turretId, clear: true });
  const retState = await h.call('world_retaliation_state', { id: hostileSettle.id });
  const queued = await h.call('queued_incidents');

  const errs = await newErrors(h, cursor);
  const facts = {
    goodwillBefore: gwBefore.goodwill,
    goodwillAfter: gwAfter.goodwill,
    goodwillDelta: gwAfter.goodwill - gwBefore.goodwill,
    retaliationState: retState,
    queuedIncidentsCount: queued.count,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-goodwill-retaliation', facts);

  const checks = {
    goodwillDroppedByAtLeast75: gwAfter.goodwill - gwBefore.goodwill <= -75,
    noErrors: errs.length === 0,
  };
  return caseResult('world-goodwill-retaliation', (await h.call('status')).backend, checks, facts, errs);
}

async function caseSaveLoad({ port, mode, recordRef }) {
  const h = client(port);
  const m = await rangeGame(h, mode, 'flat');
  const cursor = await logCursor(h);

  const arty = await spawnArtillery(h, MSTA_MANNED, AMMO_152_HE, spot(m, 0));
  const settle = await h.call('world_spawn_settlement', { factionDef: 'Pirate', minTiles: 5, maxTiles: 8 });

  await h.call('world_order_shelling', { id: arty.turretId, worldObjectId: settle.id });
  const sp = await tickUntilShellSpawns(h, 1500, 15);
  await h.call('tick', { n: 5 });
  const beforeSave = await h.call('world_traveling_shells');

  const saveName = `amc_phase6_saveload_${mode}`;
  await h.call('save_game', { name: saveName });
  await h.call('load_save', { name: saveName });
  await waitPlaying(h, { intervalMs: 25 });

  const afterLoad = await h.call('world_traveling_shells');
  const arrive = afterLoad.count > 0 ? await tickUntilShellsArrive(h, 800, 10) : { arrived: false };
  const healthAfter = await h.call('world_object_health', { id: settle.id });

  const errs = await newErrors(h, cursor);
  const facts = {
    shellsBeforeSave: beforeSave.count,
    shellsAfterLoad: afterLoad.count,
    traveledBefore: beforeSave.shells[0]?.distanceTraveled ?? 0,
    traveledAfter: afterLoad.shells[0]?.distanceTraveled ?? 0,
    arrivedAfterLoad: arrive.arrived,
    targetHealthAfter: healthAfter.health,
  };
  if (recordRef && mode === 'ce') writeBaselineEntry('world-save-load', facts);

  const checks = {
    inFlightBeforeSave: beforeSave.count >= 1,
    preservedAcrossLoad: afterLoad.count >= 1,
    arrivedCleanly: arrive.arrived === true,
    noErrors: errs.length === 0,
  };
  return caseResult('world-save-load', (await h.call('status')).backend, checks, facts, errs);
}

export const CASES = {
  'world-order-validation': { modes: ['ce', 'standalone'], run: caseOrderValidation },
  'world-flight-timing': { modes: ['ce', 'standalone'], run: caseFlightTiming },
  'world-loaded-arrival': { modes: ['ce', 'standalone'], run: caseLoadedArrival },
  'world-unloaded-health-destroy': { modes: ['ce', 'standalone'], run: caseUnloadedHealthDestroy },
  'world-nuclear': { modes: ['ce', 'standalone'], run: caseNuclear },
  'local-nuclear-vegetation': { modes: ['ce', 'standalone'], run: caseLocalNuclearVegetation },
  'world-remembered-damage': { modes: ['ce', 'standalone'], run: caseRememberedDamage },
  'world-goodwill-retaliation': { modes: ['ce', 'standalone'], run: caseGoodwillRetaliation },
  'world-save-load': { modes: ['ce', 'standalone'], run: caseSaveLoad },
};

async function runCliLocal() {
  const args = parseArgs();
  const mode = String(args.mode || '');
  const fail = (msg) => { console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: msg })); process.exit(2); };
  if (!MODES[mode]) fail(`--mode must be one of ${Object.keys(MODES).join(', ')}`);
  const attach = args.port !== undefined;
  const recordRef = Boolean(args['record-reference']);
  const names = (!args.case || args.case === 'all') ? Object.keys(CASES) : String(args.case).split(',');
  for (const n of names) if (!CASES[n]) fail(`unknown case ${n}`);

  const out = args.out ? path.resolve(String(args.out)) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const port = attach ? Number(args.port) : DEFAULT_PORT;
  const tmp = out ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-shelling-'));
  const savedata = path.join(out ?? tmp, `savedata-${mode}`);
  let exitCode = 0;

  try {
    if (!attach) await launchGame(mode, savedata, port);
    const backend = (await client(port).call('status', {}, 10000)).backend;
    if (backend !== MODES[mode].backend) throw new SetupError(`backend on port ${port} is ${backend}, expected ${MODES[mode].backend}`);

    for (const n of names) {
      const h = client(port);
      let cursor = null;
      const once = async () => {
        cursor = await logCursor(h).catch(() => null);
        return CASES[n].run({ port, mode, recordRef });
      };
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
