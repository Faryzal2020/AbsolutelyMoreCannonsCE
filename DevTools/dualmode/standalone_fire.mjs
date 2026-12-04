#!/usr/bin/env node
// Firing from a magazine, checked in-game through RimTestHarness against an already running game of either mode
// (Combat Extended or AMC Standalone).
//
//   node DevTools/dualmode/standalone_fire.mjs --port=18620 --turret=Turret_20mmFlak38_Base --case=fire [--ammo=<AmmoDef>]
//
// Cases (each starts from a fresh quicktest game):
//   fire             turret for the player with power (gunner if it has CompMannable, FCS if it takes one), full
//                    magazine, a hostile pawn in front of it; up to 3000 ticks. Pass: >= 1 launch by the turret or its
//                    gunner, >= 1 impact of those projectiles, magazine dropped by launches x rounds per shot, the
//                    turret's telemetry rows carry the real magazine (not -1), every burst_complete carries the magazine
//                    left after that burst, no new error in the log.
//   empty-then-load  same setup with an empty magazine: 600 ticks with 0 launches, 0 new errors and an inspect string
//                    that mentions ammo; then a full magazine and up to 1500 ticks: >= 1 launch.
//   save-load        fire, then save and load: the turret's magazine count and current ammo are what they were.
// Prints one JSON line {case, turret, backend, pass, details}; exit 0 pass, 1 fail, 2 setup error.
//
// The target: a hostile Drifter given an ordered Wait job on its cell, so it stands still and does not attack, while
// still being an active hostile pawn (auto-targetable by an unmanned turret; manned turrets also get it as a forced
// target). Its distance is 15 cells, or the turret's minimum range + 5 when that is more.
//
// fire() is exported for scripts that run every turret: import { fire } from './standalone_fire.mjs'.

import { pathToFileURL } from 'node:url';

export class SetupError extends Error {}

// No AMC def sets ammoConsumedPerShotCount (grep Common/Defs), so every AMC gun uses one round per shot in either mode.
const ROUNDS_PER_SHOT = 1;
const TARGET_KIND = 'Drifter';
const PREFERRED_DISTANCE = 15;
const LONG_LINE = 40;

function client(port) {
  async function call(cmd, body = {}, timeoutMs = 180000) {
    let res;
    try {
      res = await fetch(`http://127.0.0.1:${port}/${cmd}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, timeout_ms: timeoutMs }),
      });
    } catch (e) {
      throw new SetupError(`${cmd}: no game on port ${port} (${e.message})`);
    }
    const json = JSON.parse(await res.text());
    if (!json.ok) throw new SetupError(`${cmd} ${JSON.stringify(body)} failed: ${json.error}`);
    return json.result;
  }
  return {
    call,
    tick: (n) => call('tick', { n }),
    thing: async (id, deep = false) => (await call('query_things', { id, deep })).things[0],
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPlaying(h) {
  for (let i = 0; i < 240; i++) {
    await sleep(500);
    try {
      const s = await h.call('status', {}, 5000);
      if (s.programState === 'Playing' && !s.anyLongEvent) return s;
    } catch { /* scene switching */ }
  }
  throw new SetupError('game did not reach Playing');
}

async function freshGame(h) {
  await h.call('new_quicktest_game');
  await waitPlaying(h);
  await h.call('dev_mode', { on: true });
  await h.call('set_debug', { field: 'unlimitedPower', value: true });
  await h.call('set_debug', { field: 'enableStoryteller', value: false }).catch(() => {});
  // Wildlife and raiders soak shots and pull turrets around; remove them.
  await h.call('debug_action', { path: 'Actions\\Destroy non-colonists' }).catch(() => {});
}

const logCursor = async (h) => (await h.call('status')).logCount;
async function newErrors(h, since) {
  const r = await h.call('log', { since, level: 'error', limit: 200 });
  return r.entries.map((e) => e.text.split('\n')[0].slice(0, 300));
}

// Cells on the straight line between two cells (both ends excluded).
function lineCells(a, b) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z));
  const out = [];
  for (let i = 1; i < n; i++) out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / n), z: Math.round(a.z + ((b.z - a.z) * i) / n) });
  return out;
}

const BLOCKING = /^(Building|Mineable)$/;
async function lineIsClear(h, from, to, strict) {
  for (const c of lineCells(from, to)) {
    const ci = await h.call('cell_info', c).catch(() => null);
    if (!ci || !ci.standable || ci.roofed || ci.fogged) return false;
    if (ci.things.some((t) => BLOCKING.test(t.cls) || (strict && /Tree/.test(t.def || '')))) return false;
  }
  return true;
}

// Minimum range from the vanilla inspect line "Minimum range: N" (0 when the gun has none).
async function minRangeOf(h, turretId) {
  const t = await h.thing(turretId, true);
  const m = /Minimum range:\s*([\d.]+)/i.exec(t.inspect || '');
  return m ? Number(m[1]) : 0;
}

const DIRS = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];

// Is the line from cell c in direction d clear for `distance` cells (and the target cell inside the map)?
async function clearLine(h, mapSize, c, d, distance, strict) {
  const target = { x: c.x + d.x * distance, z: c.z + d.z * distance };
  if (target.x < 5 || target.z < 5 || target.x > mapSize.x - 6 || target.z > mapSize.z - 6) return null;
  // Start the line clear of the turret's own footprint (up to 4x4); end one cell past the target.
  const start = { x: c.x + d.x * 2, z: c.z + d.z * 2 };
  return (await lineIsClear(h, start, { x: target.x + d.x, z: target.z + d.z }, strict)) ? target : null;
}

// Spawns the turret (player, power, FCS when it takes one) on a cell with a clear line of LONG_LINE (else
// PREFERRED_DISTANCE) cells in one of four directions, then reads its minimum range and, when that needs a longer line, looks for one from the same
// cell. (There is no harness command to remove a thing, so the turret is spawned once.) Returns
// {turret, target cell, distance, dir}.
async function placeTurret(h, def) {
  const st = await h.call('status');
  // Seeds on a 5x5 grid over the map, centre first.
  const seeds = [];
  for (const fx of [3, 2, 4, 1, 5]) for (const fz of [3, 2, 4, 1, 5]) seeds.push({ x: Math.floor((st.mapSize.x * fx) / 6), z: Math.floor((st.mapSize.z * fz) / 6) });
  // Prefer a cell with a long clear line, so a gun with a large minimum range finds its line from the same cell.
  for (const [length, strict] of [[LONG_LINE, true], [LONG_LINE, false], [PREFERRED_DISTANCE, true], [PREFERRED_DISTANCE, false]]) {
    for (const seed of seeds) {
      const c = await h.call('find_cell', { x: seed.x, z: seed.z, radius: 20, clearRadius: 5 }).catch(() => null);
      if (!c) continue;
      let first = null;
      for (const d of DIRS) {
        if (await clearLine(h, st.mapSize, c, d, length, strict)) { first = d; break; }
      }
      if (!first) continue;
      const turret = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: 'player', power: true });
      await h.call('turret_fcs', { id: turret.id }).catch(() => {}); // only turrets that take an FCS
      const distance = Math.max(PREFERRED_DISTANCE, Math.ceil((await minRangeOf(h, turret.id)) + 5));
      for (const d of [first, ...DIRS.filter((x) => x !== first)]) {
        const target = await clearLine(h, st.mapSize, c, d, distance, false);
        if (target) return { turret, target, distance, dir: d };
      }
      throw new SetupError(`no clear ${distance}-cell line from ${def} at (${c.x},${c.z})`);
    }
  }
  throw new SetupError(`no cell with a clear ${PREFERRED_DISTANCE}-cell line found for ${def}`);
}

async function setup(h, def, { loadAmmo, ammo }) {
  await freshGame(h);
  const status = await h.call('status');
  const cursor = status.logCount;
  const p = await placeTurret(h, def);
  const tq = await h.thing(p.turret.id);
  if (!tq?.turret) throw new SetupError(`${def} did not spawn as a turret`);
  let gunner = null;
  if (tq.comps.includes('CompMannable')) {
    const m = await h.call('man_turret', { id: p.turret.id });
    if (!m.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(m)}`);
    gunner = m.pawnId;
  }
  const ammoDef = ammo || tq.turret.ammo?.currentAmmo;
  if (!ammoDef) throw new SetupError(`${def} reports no current ammo (ammo block: ${JSON.stringify(tq.turret.ammo)})`);
  if (loadAmmo) await h.call('turret_ammo', { id: p.turret.id, ammoDef });
  const mag0 = (await h.thing(p.turret.id)).turret.ammo?.magCount;
  await h.call('telemetry_stop').catch(() => {}); // a previous failed run may have left one open
  await h.call('telemetry_start', { runId: `standalone_fire-${def}-${Date.now()}` });
  const pawn = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'hostile', x: p.target.x, z: p.target.z });
  await h.call('order_job', { pawnId: pawn.id, jobDef: 'Wait', targetX: pawn.x, targetZ: pawn.z });
  if (gunner !== null) await h.call('turret_order_attack', { id: p.turret.id, targetId: pawn.id });
  return { backend: status.backend, cursor, turretId: p.turret.id, gunner, target: pawn.id, ammoDef, mag0, distance: p.distance, dir: p.dir };
}

// Events of this turret's projectiles: launches by the turret or its gunner, and the impacts of those projectiles.
async function shots(h, s) {
  const ev = (await h.call('events', { limit: 5000 })).events;
  const shooters = new Set([s.turretId, s.gunner].filter((x) => x !== null));
  const launches = ev.filter((e) => e.type === 'launch' && shooters.has(e.other_id));
  const ids = new Set(launches.map((e) => e.id));
  const impacts = ev.filter((e) => e.type === 'impact' && ids.has(e.id));
  return { launches, impacts };
}

async function fireOn(h, s) {
  let fired = { launches: [], impacts: [] };
  let timeline = null;
  let ticked = 0;
  while (ticked < 3000) {
    await h.tick(150);
    ticked += 150;
    fired = await shots(h, s);
    if (fired.launches.length >= 1 && fired.impacts.length >= 1) {
      timeline = await h.call('turret_timeline', { id: s.turretId, limit: 5000 });
      if (timeline.timeline.some((r) => r.kind === 'burst_complete')) break;
    }
  }
  timeline = await h.call('turret_timeline', { id: s.turretId, limit: 5000 });
  const tq = await h.thing(s.turretId);
  const magNow = tq.turret.ammo?.magCount;
  const errors = await newErrors(h, s.cursor);

  const stateRows = timeline.timeline.filter((r) => r.kind === 'state');
  const badMagRows = stateRows.filter((r) => !(r.mag >= 0));
  const bursts = timeline.timeline.filter((r) => r.kind === 'burst_complete');
  // Magazine left after a burst = full magazine - rounds of every launch up to that tick.
  const burstMags = bursts.map((b) => ({
    tick: b.tick,
    mag: b.f2,
    expected: s.mag0 - ROUNDS_PER_SHOT * fired.launches.filter((l) => l.tick <= b.tick).length,
  }));
  const badBursts = burstMags.filter((b) => b.mag !== b.expected);
  const magDrop = s.mag0 - magNow;
  const checks = {
    launched: fired.launches.length >= 1,
    impacted: fired.impacts.length >= 1,
    magazineDrop: magDrop === fired.launches.length * ROUNDS_PER_SHOT,
    telemetryMag: stateRows.length >= 1 && badMagRows.length === 0,
    burstCompleteMag: bursts.length >= 1 && badBursts.length === 0,
    noErrors: errors.length === 0,
  };
  return {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      ticked,
      ammo: s.ammoDef,
      distance: s.distance,
      gunner: s.gunner,
      mag0: s.mag0,
      magNow,
      launches: fired.launches.length,
      impacts: fired.impacts.length,
      hits: fired.impacts.slice(0, 6).map((e) => e.detail),
      // Cells flown from launch to impact, per impact.
      flown: fired.impacts.slice(0, 6).map((e) => {
        const l = fired.launches.find((x) => x.id === e.id);
        return +Math.hypot(e.x - l.x, e.z - l.z).toFixed(1);
      }),
      launchers: [...new Set(fired.launches.map((e) => e.other_id))],
      stateRows: stateRows.length,
      stateMags: [...new Set(stateRows.map((r) => r.mag))].slice(0, 12),
      badMagRows: badMagRows.length,
      burstMags: burstMags.slice(0, 8),
      errors: errors.slice(0, 5),
    },
  };
}

function result(caseName, turret, backend, r) {
  return { case: caseName, turret, backend, pass: r.pass, details: r.details };
}

/**
 * The `fire` case: fresh game, setup, fire. `ammo` (optional) is the ammo def to load, else the turret's current ammo.
 * Returns {case, turret, backend, pass, details}; throws SetupError.
 */
export async function fire({ port, turret, ammo }) {
  const h = client(port);
  const s = await setup(h, turret, { loadAmmo: true, ammo });
  const r = await fireOn(h, s);
  await h.call('telemetry_stop').catch(() => {});
  return result('fire', turret, s.backend, r);
}

export async function emptyThenLoad({ port, turret, ammo }) {
  const h = client(port);
  const s = await setup(h, turret, { loadAmmo: false, ammo });
  await h.tick(600);
  const before = await shots(h, s);
  const errorsEmpty = await newErrors(h, s.cursor);
  const tq = await h.thing(s.turretId, true);
  const inspect = tq.inspect || '';
  const magEmpty = tq.turret.ammo?.magCount;
  await h.call('turret_ammo', { id: s.turretId, ammoDef: s.ammoDef });
  const loadedAt = (await h.call('status')).ticksGame;
  let launchesAfterLoad = 0;
  let ticked = 0;
  while (ticked < 1500 && launchesAfterLoad === 0) {
    await h.tick(150);
    ticked += 150;
    launchesAfterLoad = (await shots(h, s)).launches.filter((e) => e.tick > loadedAt).length;
  }
  const errors = await newErrors(h, s.cursor);
  await h.call('telemetry_stop').catch(() => {});
  const checks = {
    noLaunchWhenEmpty: before.launches.length === 0,
    noErrorsWhenEmpty: errorsEmpty.length === 0,
    inspectMentionsAmmo: /ammo/i.test(inspect),
    launchAfterLoad: launchesAfterLoad >= 1,
    noErrors: errors.length === 0,
  };
  return result('empty-then-load', turret, s.backend, {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      magEmpty,
      inspect: inspect.split('\n').filter((l) => /ammo|magazine/i.test(l)),
      launchesEmpty: before.launches.length,
      ticksAfterLoad: ticked,
      launchesAfterLoad,
      errors: errors.slice(0, 5),
    },
  });
}

export async function saveLoad({ port, turret, ammo }) {
  const h = client(port);
  const s = await setup(h, turret, { loadAmmo: true, ammo });
  const f = await fireOn(h, s);
  const before = (await h.thing(s.turretId)).turret.ammo;
  const ticksSaved = (await h.call('status')).ticksGame;
  const seqSaved = (await h.call('telemetry_sql', { sql: 'SELECT COALESCE(MAX(seq), 0) AS s FROM events' })).rows[0].s;
  const cursorSaved = await logCursor(h);
  const name = `standalone_fire_${Date.now()}`;
  await h.call('save_game', { name });
  await h.call('load_save', { name });
  const st = await waitPlaying(h);
  await h.call('pause').catch(() => {});
  const ticksLoaded = (await h.call('status')).ticksGame;
  const tq = await h.thing(s.turretId);
  const after = tq?.turret?.ammo;
  // A loaded game is not paused, so the turret may fire between the load and the pause. Telemetry stays open across
  // the load; launches recorded after the save account for any rounds fired then.
  const shooters = new Set([s.turretId, s.gunner].filter((x) => x !== null));
  const sinceSave = await h.call('events', { since: seqSaved, type: 'launch', limit: 5000 }).catch(() => null);
  const launchesAfterLoad = sinceSave ? sinceSave.events.filter((e) => shooters.has(e.other_id)).length : null;
  await h.call('telemetry_stop').catch(() => {});
  // Errors logged while the save loads are reported, not judged: loading a map with a colonist turret whose range is
  // beyond vanilla's radial table logs one from vanilla's AvoidGrid in Standalone mode (docs/TODO.md), unrelated to
  // the magazine.
  const errorsAfterSave = await newErrors(h, cursorSaved);
  const checks = {
    fired: f.pass,
    turretLoaded: !!after,
    telemetryAcrossLoad: launchesAfterLoad !== null || ticksLoaded === ticksSaved,
    magCount: after?.magCount === before?.magCount - ROUNDS_PER_SHOT * (launchesAfterLoad ?? 0),
    currentAmmo: after?.currentAmmo === before?.currentAmmo,
  };
  return result('save-load', turret, st.backend ?? s.backend, {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      before: { magCount: before?.magCount, currentAmmo: before?.currentAmmo },
      after: { magCount: after?.magCount, currentAmmo: after?.currentAmmo },
      ticksSaved,
      ticksLoaded,
      launchesAfterLoad,
      fire: f.details,
      errorsAfterSave: errorsAfterSave.slice(0, 5),
    },
  });
}

export const CASES = { fire, 'empty-then-load': emptyThenLoad, 'save-load': saveLoad };

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const port = Number(args.port || 18620);
  const turret = args.turret || 'Turret_20mmFlak38_Base';
  const caseName = args.case || 'fire';
  const run = CASES[caseName];
  if (!run) {
    console.log(JSON.stringify({ case: caseName, turret, backend: null, pass: false, details: { error: `unknown case; one of ${Object.keys(CASES).join(', ')}` } }));
    process.exit(2);
  }
  try {
    const r = await run({ port, turret, ammo: args.ammo || undefined });
    console.log(JSON.stringify(r));
    process.exit(r.pass ? 0 : 1);
  } catch (e) {
    let backend = null;
    try { backend = (await client(port).call('status', {}, 5000)).backend; } catch { /* no game */ }
    console.log(JSON.stringify({ case: caseName, turret, backend, pass: false, details: { setupError: String(e.message || e) } }));
    process.exit(2);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
