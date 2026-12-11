#!/usr/bin/env node
// Firing from a magazine, checked in-game through RimTestHarness against an already running game of either mode
// (Combat Extended or AMC Standalone).
//
//   node DevTools/dualmode/standalone_fire.mjs --port=18620 --turret=Turret_20mmFlak38_Base --case=fire [--ammo=<AmmoDef>]
//
// Cases (each starts from the prepared range `flat` of the game's mode, ranges.mjs; build it first with
// `node DevTools/dualmode/ranges.mjs --mode=<ce|standalone>`, which needs no game of its mode running):
//   fire             turret for the player with power (gunner if it has CompMannable, FCS if it takes one), full
//                    magazine, a hostile pawn in front of it; up to 3000 ticks. Pass: >= 1 shot (a launch by the turret
//                    or its gunner aimed at the pawn; CE's shell fragments are not shots), >= 1 of those shots ended (an
//                    impact, or an airburst shell's burst: destroyed without an impact, with its fragments launched from
//                    that point; see BURST_CELLS), magazine dropped by launches x rounds per shot, the
//                    turret's telemetry rows carry the real magazine (not -1), every burst_complete carries the magazine
//                    left after that burst, no new error in the log, no `note` event in the telemetry run (a probe hook
//                    error; the notes' text is reported in details.notes) other than the harness's "fleck cap reached"
//                    note, which is recorded as details.fleckCapReached and fails nothing.
//   empty-then-load  same setup with an empty magazine: 600 ticks with 0 launches, 0 new errors and an inspect string
//                    that mentions ammo; then a full magazine and up to 1500 ticks: >= 1 launch. Standalone-only in the
//                    gate: Combat Extended's inspect text of an empty turret names no ammo or magazine (CE shows the
//                    magazine on its own gizmo), so `inspectMentionsAmmo` fails with CE; its other checks pass there.
//   save-load        loads the second ammo of the turret's set (or --ammo), fire, then save and load: the loaded ammo
//                    is that ammo after loading the magazine and after the load, the magazine count is what it was, and
//                    no error was logged during the save or the load. The gate runs it without CE on
//                    Turret_152mmMsta_indirect_Base, whose second ammo (Ammo_152mm2A65_AB) is an airburst shell: since
//                    phase 5 Tasks 14-15 it flies and bursts over its target without an impact, which the firing part's
//                    `impacted` takes as the shot's end (docs/TODO.md 128). With CE the gate runs it on
//                    Turret_U20mmSPzMarder_Base (second ammo APDS): until the burst was accepted CE's airburst shells
//                    failed `impacted` on the Msta; with it the case passed there with CE too (one run, TODO 128).
//   magazine-rules   (Standalone mode; --turret is not used) the magazine's rules, on the flat range (a home map): a player
//                    turret (Turret_U20mmFlak38_Base) spawns with an empty magazine, one spawned for a hostile faction
//                    spawns full; Turret_U20mmSPzMarder_Base (two ammo types) loads a stack of its loaded ammo into a
//                    partial magazine, then a stack of the other ammo, which drops the old rounds as one stack and loads
//                    the new ammo (CompAmmoUser.LoadAmmo, with a `reload` telemetry event per load); a partial magazine
//                    of 7 rounds lies as a stack of 7 of that ammo next to the turret after the turret is deconstructed;
//                    a type change on a turret walled in so that its old rounds cannot be dropped changes nothing (the
//                    magazine, its ammo and the new stack stay as they were).
//                    The loading runs on the selected turret through the kernel's dev-mode debug action (category "AMC
//                    Standalone": "Load selected ammo from nearest stack"); the deconstruction is the harness's
//                    destroy_thing with mode Deconstruct. In a Combat Extended game the case is a setup error (exit 2):
//                    it is Standalone-only.
// Prints one JSON line {case, turret, backend, pass, attempts, details}; exit 0 pass, 1 fail, 2 setup error.
// A case is retried by withRetries (below): up to 3 attempts while it is a setup error; in either mode an attempt that
// fires 0 shots, and fails no other check, gets one retry for that (setup-error retries still apply before and after
// it). An attempt that fires 0 shots records a snapshot of the turret first (details.noLaunchSnapshot; see
// noLaunchSnapshot below), printed with the case's line as noLaunchSnapshots. (turret_smoke.mjs also gives a CE-mode
// attempt whose only failure is Combat Extended's suppression error of docs/TODO.md 35 one retry.)
//
// The target: a hostile Drifter given an ordered Wait job on its cell, so it stands still and does not attack, while
// still being an active hostile pawn (auto-targetable by an unmanned turret; manned turrets also get it as a forced
// target). Its distance is 15 cells, or the turret's minimum range + 5 when that is more. On a range (fire,
// empty-then-load, save-load: setup's `range`, the default of their `range` option) the turret stands at RANGE_SPOT with
// its target straight north and the Drifter is of the range's faction (Pirate); placeOnRange checks the whole line open
// (openLine). With `range: null` the case starts on a fresh quicktest map, as before ranges: the turret stands on a cell
// it searched for with a clear straight line to the target (only the ends of it for a line past 40 cells: indirect guns
// with a large minimum range) and the Drifter is of a random hostile faction. A gunner, a colonist capable of violence
// (spawnGunner), is spawned just outside the footprint behind the turret. magazine-rules puts its turrets at WORK_SPOTS.
//
// fire() is exported for scripts that run every turret, with the retry rule:
//   import { fire, withRetries } from './standalone_fire.mjs'; await withRetries(() => fire({ port, turret }))
// placeTurret() and setup() are exported for scenario scripts (feature_scenario.mjs) that need a placed, loaded and
// manned turret with a target: setup's options `fcs: false` (no FCS item) and `holdTicks` (the target is held with the
// harness's pawn_hold instead of an ordered Wait job) are theirs; this script's own cases use neither.
// loadRange(h, name, {mode}) loads a prepared range (ranges.mjs) where freshGame starts a random quicktest map.
// rangeGame(h, mode, name) is loadRange plus the range's colonists drafted where they stand (parkColonists), and
// placeOnRange() places a turret at a fixed cell of a range with its target cell straight north of it: what setup()
// does with its option `range: {mode, name ('flat'), at, dir}` instead of freshGame and placeTurret (no search; its
// target is a hostile of the range's faction, Pirate). The scenario scripts start their cases this way.

import { pathToFileURL } from 'node:url';
import { BACKEND, CacheError, cachedManifest, copyRangeSave } from './ranges_cache.mjs';

export class SetupError extends Error {}

// The harness's note when a telemetry run reaches its fleck cap (RimTestHarness ProbeHooks, exact text).
const FLECK_CAP_NOTE = /^fleck cap reached: no more fleck events this run$/;

// No AMC def sets ammoConsumedPerShotCount (grep Common/Defs), so every AMC gun uses one round per shot in either mode.
const ROUNDS_PER_SHOT = 1;
const TARGET_KIND = 'Drifter';
const PREFERRED_DISTANCE = 15;
const LONG_LINE = 40;
// How many errors of an attempt are read with their traces.
const ERROR_TRACES = 5;

export function client(port) {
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

// Polls `status` every `intervalMs` (for up to 120 s) until the game is Playing with no long event.
export async function waitPlaying(h, { intervalMs = 500 } = {}) {
  for (let i = 0, n = Math.ceil(120000 / intervalMs); i < n; i++) {
    await sleep(intervalMs);
    try {
      const s = await h.call('status', {}, 5000);
      if (s.programState === 'Playing' && !s.anyLongEvent) return s;
    } catch { /* scene switching */ }
  }
  throw new SetupError('game did not reach Playing');
}

// What every case's game gets once its map exists: these are process statics, not saved, so a loaded save needs them too.
async function gameSettings(h) {
  await h.call('dev_mode', { on: true });
  await h.call('set_debug', { field: 'unlimitedPower', value: true });
  await h.call('set_debug', { field: 'enableStoryteller', value: false }).catch(() => {});
}

export async function freshGame(h) {
  await h.call('new_quicktest_game');
  await waitPlaying(h);
  await gameSettings(h);
  // Wildlife and raiders soak shots and pull turrets around; remove them.
  await h.call('debug_action', { path: 'Actions\\Destroy non-colonists' }).catch(() => {});
}

/**
 * Loads the prepared range `name` (flat, colony, walls; built by ranges.mjs into its cache) for the game's mode `mode`
 * (ce | standalone), as freshGame starts a quicktest map. The cache is read through ranges_cache.mjs, which imports no
 * scenario script (so a case run from feature_scenario.mjs's command line can call this). The cached save is copied
 * into the running game's `<save data>/Saves/`, loaded with load_save (the harness pauses it on arrival), then the settings freshGame sets are set.
 * A missing or stale cache is a setup error (run `node DevTools/dualmode/ranges.mjs --mode=<mode>` first: it launches a
 * game of its own, so it cannot run while this one does). Returns the range's manifest (ranges.mjs), plus
 * `load: {ms, paused, tick}`: the time from load_save until the game was playable, and the state it arrived in.
 */
export async function loadRange(h, name, { mode } = {}) {
  let manifest;
  try {
    manifest = cachedManifest(mode, name);
  } catch (e) {
    throw e instanceof CacheError ? new SetupError(`loadRange ${name}: ${e.message}`) : e;
  }
  const st = await h.call('status');
  if (st.backend !== BACKEND[mode]) throw new SetupError(`loadRange ${name}: the game runs backend ${st.backend}, not ${BACKEND[mode]} (--mode=${mode})`);
  const save = copyRangeSave(mode, name, st.saveDataFolder);
  const t0 = Date.now();
  await h.call('load_save', { name: save });
  const arrived = await waitPlaying(h, { intervalMs: 25 });
  const ms = Date.now() - t0;
  await gameSettings(h);
  return { ...manifest, load: { ms, paused: arrived.paused, tick: arrived.ticksGame } };
}

// ------------------------------------------------------------------ ranges in scenario cases

// Cells of a range by their offset from its centre (x east, z north). RANGE_SPOT is where a case's (first) turret
// stands: 30 cells west and 60 south of the centre, so a line north from it of up to 150 cells stays on the range and
// passes 29 cells west of the range's colonists (centre + (-1..1, -3)), and nothing of the walls range is near it.
export const RANGE_SPOT = { x: -30, z: -60 };
export const NORTH = { x: 0, z: 1 };
export const rangeCell = (m, o) => ({ x: m.cells.centre.x + o.x, z: m.cells.centre.z + o.z });
const onRange = (m, c, margin) => c.x >= m.origin.x + margin && c.z >= m.origin.z + margin && c.x < m.origin.x + m.size - margin && c.z < m.origin.z + m.size - margin;

// The game's auto-undraft rule (RimWorld.AutoUndrafter, read from the decompiled game): a drafted pawn that has only
// waited (no job but the drafted wait, no active hostile threat on its map) for PARK_TICKS since it was drafted or last
// did something is undrafted, checked every 100 ticks; drafting an already drafted pawn does not restart that count,
// and the count is saved with the pawn (a range's colonists are saved drafted, with their build's count).
export const PARK_TICKS = 10000;

/**
 * Drafts the range's colonists (all of them but `keep`) where they stand, so that none wanders into a case's line of
 * fire: a range colonist is idle, unarmed and hungry over a long case. Each is undrafted and drafted again, so the
 * game's auto-undraft count starts now: a parked colonist stays drafted for PARK_TICKS game ticks from here (with no
 * hostile threat; longer with one). A case that needs only its own colonists at work for longer than that removes the
 * others (dropColonists). A colonist that cannot be drafted is left as it is.
 */
export async function parkColonists(h, m, keep = []) {
  for (const id of m.colonists ?? []) {
    if (keep.includes(id)) continue;
    await h.call('draft', { pawnId: id, on: false }).catch(() => {});
    await h.call('draft', { pawnId: id, on: true }).catch(() => {});
  }
}

/**
 * Destroys every colonist of range `m` but `keep` (ids), so that only the case's colonists can work, whatever the
 * case's length: what the phase 3 cases did with a quicktest's own colonists before ranges (destroying, not drafting,
 * which the game undoes after PARK_TICKS). Throws a SetupError when one is left on the map. Returns the ids destroyed.
 */
export async function dropColonists(h, m, keep) {
  const gone = (m.colonists ?? []).filter((id) => !keep.includes(id));
  for (const id of gone) await h.call('destroy_thing', { id });
  for (const id of gone) {
    const t = await h.thing(id).catch(() => null);
    if (t && t.spawned !== false && !t.destroyed) throw new SetupError(`range colonist ${id} is still on the map after destroy_thing`);
  }
  return gone;
}

/** loadRange `name` for `mode`, then parkColonists. Returns the manifest. */
export async function rangeGame(h, mode, name = 'flat') {
  const m = await loadRange(h, name, { mode });
  await parkColonists(h, m);
  return m;
}

// The mode (ranges_cache.mjs BACKEND's key) of a game by its harness backend.
export const MODE_OF = Object.fromEntries(Object.entries(BACKEND).map(([mode, backend]) => [backend, mode]));

/** The mode of the game the harness is attached to (`status.backend`); a backend that is neither is a setup error. */
export async function gameMode(h) {
  const backend = (await h.call('status')).backend;
  if (!MODE_OF[backend]) throw new SetupError(`no prepared range for the game's backend ${backend}`);
  return MODE_OF[backend];
}

/**
 * rangeGame for the mode of the game the harness is attached to: what the scripts run against a running game (--port:
 * turret_smoke.mjs, standalone_fire.mjs, the phase 3 scenarios) use instead of freshGame. Returns the manifest.
 */
export async function attachedRange(h, name = 'flat') {
  return rangeGame(h, await gameMode(h), name);
}

/** Undrafts the range colonists `ids` (parkColonists drafted them), so they work: a case's haulers, gunner or crafter. */
export async function unpark(h, ids) {
  for (const id of ids) await h.call('draft', { pawnId: id, on: false });
}

// Where the phase 3 cases (reload, autoloader, crafting and fabricator scenarios, magazine-rules) put their buildings on
// a range, as offsets from its centre. The range colonists stand, drafted, on their manifest cells (pawns[].cell, the
// same in every build and both modes, ranges.mjs): centre + (-1..1, -3) and, on colony, (-1..1, -5). WORK_SPOTS[0] is a
// case's (first) turret, autoloader or fabricator: a footprint of up to 7x5 cells there, and the area within 4 cells
// that workSpot checks, stay 9+ cells north of them, with open ground 6 and 8 cells east for a case's stacks and a line
// north open for 90 cells. The others, for a case's second and third building, are 21+ cells from it and from each other
// (room for the 8x8 Karl Gerat; the search these spots replace kept 12).
export const WORK_SPOTS = [{ x: 4, z: 10 }, { x: 4, z: 31 }, { x: -30, z: 31 }, { x: 34, z: 31 }];

/**
 * The cell of WORK_SPOTS[i] on range `m`, after checking that every cell within `radius` of it is open (openArea): the
 * fixed counterpart of the phase 3 cases' former search for a free cell (find_cell with clearRadius 4), so a range not as built or a thing an earlier
 * step left there is a setup error naming the cell.
 */
export async function workSpot(h, m, i = 0, radius = 4) {
  const c = rangeCell(m, WORK_SPOTS[i]);
  await openArea(h, c, radius);
  return c;
}

// What makes a cell not open for a fixed layout (openLine, openArea): null when it is open, else why.
async function notOpen(h, c) {
  const ci = await h.call('cell_info', c).catch(() => null);
  const blocker = ci?.things?.find((t) => /^(Building|Mineable|Pawn)$/.test(t.cls) || /Tree|Chunk/.test(t.def || ''));
  return !ci ? 'no cell_info' : !ci.standable ? `not standable (${ci.terrain})` : ci.roofed ? 'roofed' : ci.fogged ? 'fogged' : blocker ? `${blocker.def} (${blocker.cls}) on it` : null;
}

/**
 * Throws a SetupError naming the first cell within `radius` cells of `c` (a square, `c` included) that is not open as
 * openLine judges a cell: for a building or a stack put at a fixed cell of a range. One cell_info call per cell.
 */
export async function openArea(h, c, radius = 0) {
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const p = { x: c.x + dx, z: c.z + dz };
      const why = await notOpen(h, p);
      if (why) throw new SetupError(`the area within ${radius} of (${c.x},${c.z}) is not open at (${p.x},${p.z}): ${why}`);
    }
  }
}

/**
 * Spawns `def` (the player's, power, an FCS when it takes one unless `fcs` is false) at `at` (default the range's
 * RANGE_SPOT) and puts its target cell `distance` cells away along `dir` (north by default): PREFERRED_DISTANCE, or the
 * gun's minimum range + 5 when that is more, read from the spawned turret. No line is searched; a target cell off the
 * range (within 5 cells of its edge) or a line to it that is not open (openLine) is a setup error. Returns what placeTurret returns.
 */
export async function placeOnRange(h, m, def, { fcs = true, at = null, dir = NORTH } = {}) {
  const c = at ?? rangeCell(m, RANGE_SPOT);
  const half = await halfSizeOf(h, def);
  const turret = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: 'player', power: true });
  if (fcs) await h.call('turret_fcs', { id: turret.id }).catch(() => {}); // only turrets that take an FCS
  const minRange = await minRangeOf(h, turret.id);
  minRangeByDef.set(def, minRange);
  const distance = distanceFor(minRange);
  const target = { x: c.x + dir.x * distance, z: c.z + dir.z * distance };
  if (!onRange(m, target, 5)) throw new SetupError(`${def} at (${c.x},${c.z}): its target cell ${distance} cells out (${target.x},${target.z}) is off the ${m.name} range`);
  await openLine(h, c, target, half);
  return { turret: { ...turret, x: turret.x ?? c.x, z: turret.z ?? c.z }, target, distance, dir, half };
}

export const logCursor = async (h) => (await h.call('status')).logCount;
export async function newErrors(h, since) {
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

// The cells the game's own sight check walks from the turret's centre cell `s` to the target cell `e`
// (GenSight.PointsOnLineOfSight: one cell per step of either axis, |dx| + |dz| cells, `s` included, `e` not). Prioritize
// closest's line-of-sight test (CompTurretPrioritizeClosest.CanHitTargetWithLoS) requires every one of them outside the
// footprint to be seen over, and vanilla's finder (AttackTargetFinder.CanSee) walks the same cells (GenSight.LineOfSight
// steps alike) from the centre. lineCells, one cell per step of the longer axis only, leaves out up to half of them on
// a slanted line: one rock there hid B (5, 9) from the turret in a gate run while the layout passed (docs/TODO.md 96).
export function sightCells(s, e) {
  const side = s.x !== e.x ? s.x < e.x : s.z < e.z;
  const dx = Math.abs(e.x - s.x);
  const dz = Math.abs(e.z - s.z);
  const sx = e.x > s.x ? 1 : -1;
  const sz = e.z > s.z ? 1 : -1;
  let err = dx - dz;
  let x = s.x;
  let z = s.z;
  const out = [];
  for (let n = dx + dz; n > 0; n--) {
    out.push({ x, z });
    if (err > 0 || (err === 0 && side)) { x += sx; err -= 2 * dz; } else { z += sz; err += 2 * dx; }
  }
  return out;
}

/**
 * Throws a SetupError naming the first cell that is not open between `from` (a turret's cell; its footprint, the cells
 * within `half` of it, left out) and `to` (included): every cell on the straight line (lineCells) and on the game's own
 * sight walk (sightCells) must be standable, unroofed, unfogged and hold no building, rock, tree, chunk or pawn. For the
 * fixed layouts on a range, at placement time, so a range not as built or a thing an earlier case left on it is a setup
 * error, not a case that passes because something stood in the way. One cell_info call per cell (about 0.5 ms each).
 */
export async function openLine(h, from, to, half = 0) {
  const outside = (p) => Math.max(Math.abs(p.x - from.x), Math.abs(p.z - from.z)) > half;
  const seen = new Set();
  for (const c of [...lineCells(from, to), ...sightCells(from, to), to].filter(outside)) {
    const key = `${c.x},${c.z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const why = await notOpen(h, c);
    if (why) throw new SetupError(`the line from (${from.x},${from.z}) to (${to.x},${to.z}) is not open at (${c.x},${c.z}): ${why}`);
  }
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

// Is the line from cell c in direction d clear for `distance` cells (and the target cell inside the map)? The line
// starts `skip` cells out, clear of the turret's own footprint. `strict`: true = no trees either; false = trees
// allowed; 'ends' = only the first cells out of the turret and the cells around the target are checked (used only
// for lines longer than LONG_LINE, i.e. for indirect-fire guns with a large minimum range, whose shells do not fly
// along the ground line).
export async function clearLine(h, mapSize, c, d, distance, strict, skip) {
  const target = { x: c.x + d.x * distance, z: c.z + d.z * distance };
  if (target.x < 5 || target.z < 5 || target.x > mapSize.x - 6 || target.z > mapSize.z - 6) return null;
  // Start the line clear of the turret's own footprint; end one cell past the target.
  const start = { x: c.x + d.x * skip, z: c.z + d.z * skip };
  const end = { x: target.x + d.x, z: target.z + d.z };
  if (strict === 'ends') {
    const at = (k) => ({ x: c.x + d.x * k, z: c.z + d.z * k });
    const ok = (await lineIsClear(h, at(skip - 1), at(skip + 3), false)) && (await lineIsClear(h, at(distance - 3), end, false));
    return ok ? target : null;
  }
  return (await lineIsClear(h, start, end, strict)) ? target : null;
}

// Half the turret's footprint, rounded down, from the def's `size` (AMC's turrets run from 2x2 to 12x12).
export async function halfSizeOf(h, def) {
  const d = await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 2 });
  const size = d.tree?.size;
  const m = typeof size === 'string' ? /(\d+)\s*,\s*(\d+)/.exec(size) : null;
  const x = m ? Number(m[1]) : Number(size?.x ?? 1);
  const z = m ? Number(m[2]) : Number(size?.z ?? 1);
  return Math.floor(Math.max(x, z, 1) / 2);
}

// Target distance for a gun with this minimum range.
const distanceFor = (minRange) => Math.max(PREFERRED_DISTANCE, Math.ceil(minRange + 5));

// Minimum range per turret def, learnt from the first spawn (it is read from the spawned turret's inspect text, as
// def_dump cannot show a ThingDef's verbs). Lets a later placement look for a line long enough from the start.
const minRangeByDef = new Map();

// The spawned turret's cell has no line as long as its minimum range needs: placeTurret learnt that range, so a
// placement on a fresh map can look for the right length from the start.
class NeedLongerLine extends SetupError {}

// Spawns the turret (player, power, FCS when it takes one) on a cell with a clear straight line in one of four
// directions: LONG_LINE (else PREFERRED_DISTANCE) cells, or the target distance its minimum range needs when that is
// known (minRangeByDef). The line starts outside the turret's footprint. Then reads its minimum range and looks for the
// target line from the same cell. (There is no harness command to remove a thing, so the turret is spawned once.)
// `fcs: false` leaves a turret that takes an FCS without one. Returns {turret, target cell, distance, dir, half}.
export async function placeTurret(h, def, { fcs = true } = {}) {
  const st = await h.call('status');
  const half = await halfSizeOf(h, def);
  const skip = half + 1; // first cell outside the footprint, whatever the rotation
  const clearRadius = Math.max(5, half + 1);
  const known = minRangeByDef.has(def) ? distanceFor(minRangeByDef.get(def)) : null;
  // Seeds over the map, centre first: a 5x5 grid, or a 9x9 grid when the line must be longer than LONG_LINE (a gun with
  // a minimum range near 100 cells needs a 105-cell line, which a quicktest map often has from few cells only).
  const seeds = [];
  const fractions = known && known > LONG_LINE ? [5, 4, 6, 3, 7, 2, 8, 1, 9].map((f) => f / 10) : [3, 2, 4, 1, 5].map((f) => f / 6);
  for (const fx of fractions) for (const fz of fractions) seeds.push({ x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz) });
  // Prefer a cell with a long clear line, so a gun with a large minimum range finds its line from the same cell.
  const passes = known && known > PREFERRED_DISTANCE
    ? [[Math.max(LONG_LINE, known), true], [Math.max(LONG_LINE, known), false], ...(known <= LONG_LINE ? [[known, true], [known, false]] : [[known, 'ends']])]
    : [[LONG_LINE, true], [LONG_LINE, false], [PREFERRED_DISTANCE, true], [PREFERRED_DISTANCE, false]];
  for (const [length, strict] of passes) {
    for (const seed of seeds) {
      const c = await h.call('find_cell', { x: seed.x, z: seed.z, radius: 20, clearRadius }).catch(() => null);
      if (!c) continue;
      let first = null;
      for (const d of DIRS) {
        if (await clearLine(h, st.mapSize, c, d, length, strict, skip)) { first = d; break; }
      }
      if (!first) continue;
      const turret = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: 'player', power: true });
      if (fcs) await h.call('turret_fcs', { id: turret.id }).catch(() => {}); // only turrets that take an FCS
      const minRange = await minRangeOf(h, turret.id);
      const firstTime = !minRangeByDef.has(def);
      minRangeByDef.set(def, minRange);
      const distance = distanceFor(minRange);
      for (const d of [first, ...DIRS.filter((x) => x !== first)]) {
        const target = await clearLine(h, st.mapSize, c, d, distance, strict === 'ends' ? 'ends' : false, skip);
        if (target) return { turret: { ...turret, x: turret.x ?? c.x, z: turret.z ?? c.z }, target, distance, dir: d, half };
      }
      const msg = `no clear ${distance}-cell line from ${def} at (${c.x},${c.z})`;
      throw firstTime ? new NeedLongerLine(msg) : new SetupError(msg);
    }
  }
  throw new SetupError(`no cell with a clear ${known ?? PREFERRED_DISTANCE}-cell line found for ${def}`);
}

/**
 * A colonist of `faction` at `at` who can fire a gun: colonists are generated at random, and one whose backstory or
 * traits make it incapable of violence (4 of 30 in a harness test of 2026-12-05) never fires a manned turret with Combat Extended (CE's verb
 * refuses such a shooter; docs/TODO.md 5). Re-rolls up to `tries` pawns, destroying each one that is incapable
 * (RimTestHarness reports it as the pawn block's `incapableOfViolence`). Returns the spawn_pawn result. With `seed`, try i
 * spawns the pawn of seed + i (spawn_pawn's seed: the same pawn every time in the same mod set). With `accept`, an
 * async predicate on the spawn_pawn result, a capable pawn it refuses is destroyed and re-rolled too.
 */
export async function spawnGunner(h, at, faction = 'player', tries = 12, { seed, accept } = {}) {
  for (let i = 0; i < tries; i++) {
    const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction, x: at.x, z: at.z, ...(seed === undefined ? {} : { seed: seed + i }) });
    const incapable = (await h.thing(p.id))?.pawn?.incapableOfViolence;
    if (incapable === undefined) throw new SetupError('RimTestHarness reports no pawn.incapableOfViolence: rebuild or update the harness');
    if (!incapable && (!accept || await accept(p))) return p;
    await h.call('destroy_thing', { id: p.id });
  }
  throw new SetupError(`no colonist capable of violence${accept ? ' and accepted' : ''} in ${tries} tries`);
}

// ammoIndex: load the ammo at that index of the turret's ammo set (used when `ammo` is not given). fcs: false places a
// turret that takes an FCS without one. holdTicks > 0: the target is held on its cell for that long by pawn_hold (no
// ordered Wait job). range: {mode, name ('flat'), at, dir}: the case starts from that prepared range (rangeGame) and the
// turret stands at `at` (placeOnRange's default) with its target along `dir`, instead of a fresh quicktest map and a
// searched placement; the target is then of the range's hostile faction (Pirate) rather than a random enemy faction.
export async function setup(h, def, { loadAmmo, ammo, ammoIndex, fcs = true, holdTicks = 0, range = null }) {
  let status;
  let p;
  let manifest = null;
  if (range) {
    manifest = await rangeGame(h, range.mode, range.name ?? 'flat');
    status = await h.call('status');
    p = await placeOnRange(h, manifest, def, { fcs, at: range.at ?? null, dir: range.dir ?? NORTH });
  } else {
    await freshGame(h);
    status = await h.call('status');
    try {
      p = await placeTurret(h, def, { fcs });
    } catch (e) {
      if (!(e instanceof NeedLongerLine)) throw e;
      // The minimum range is known now: place the turret again on a fresh map with a line that long.
      await freshGame(h);
      status = await h.call('status');
      p = await placeTurret(h, def, { fcs });
    }
  }
  const cursor = status.logCount;
  const tq = await h.thing(p.turret.id);
  if (!tq?.turret) throw new SetupError(`${def} did not spawn as a turret`);
  let gunner = null;
  if (tq.comps.includes('CompMannable')) {
    // The gunner starts just outside the footprint behind the turret (man_turret's default spot, 3 cells south, is
    // inside the larger turrets), with time to walk round a 12x12 gun.
    const behind = { x: p.turret.x ?? 0, z: (p.turret.z ?? 0) - p.dir.z * (p.half + 2) };
    if (p.dir.z === 0) { behind.x = (p.turret.x ?? 0) - p.dir.x * (p.half + 2); behind.z = p.turret.z ?? 0; }
    const colonist = await spawnGunner(h, behind);
    const m = await h.call('man_turret', { id: p.turret.id, pawnId: colonist.id, timeoutTicks: 1500 });
    if (!m.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(m)}`);
    gunner = m.pawnId;
  }
  let ammoDef = ammo || tq.turret.ammo?.currentAmmo;
  if (!ammo && ammoIndex !== undefined) {
    const set = tq.turret.ammo?.ammoSet;
    const all = set ? await ammoOfSet(h, set) : [];
    if (all.length <= ammoIndex) throw new SetupError(`${def}: ammo set ${set} has no ammo at index ${ammoIndex} (${all.join(', ')})`);
    ammoDef = all[ammoIndex];
  }
  if (!ammoDef) throw new SetupError(`${def} reports no current ammo (ammo block: ${JSON.stringify(tq.turret.ammo)})`);
  if (loadAmmo) await h.call('turret_ammo', { id: p.turret.id, ammoDef });
  const mag0 = (await h.thing(p.turret.id)).turret.ammo?.magCount;
  await h.call('telemetry_stop').catch(() => {}); // a previous failed run may have left one open
  await h.call('telemetry_start', { runId: `standalone_fire-${def}-${Date.now()}` });
  const pawn = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: manifest?.hostileFaction ?? 'hostile', x: p.target.x, z: p.target.z });
  if (holdTicks > 0) await h.call('pawn_hold', { id: pawn.id, ticks: holdTicks });
  else await h.call('order_job', { pawnId: pawn.id, jobDef: 'Wait', targetX: pawn.x, targetZ: pawn.z });
  if (gunner !== null) await h.call('turret_order_attack', { id: p.turret.id, targetId: pawn.id });
  return { backend: status.backend, cursor, turretId: p.turret.id, gunner, target: pawn.id, ammoDef, mag0, distance: p.distance, dir: p.dir, turretCell: { x: p.turret.x, z: p.turret.z }, range: manifest };
}

// Events of this turret's projectiles: launches by the turret or its gunner, and the impacts of those projectiles.
// A launch is a shot of the gun when its launcher is the turret or its gunner and it was aimed at the target pawn
// (the launch event's detail ends `target=<label>#<thingId>`). In CE mode an exploding shell launches its fragments
// with the same launcher, aimed at cells.
function isGunShot(s, e) {
  if (e.type !== 'launch' || !(e.other_id === s.turretId || (s.gunner !== null && e.other_id === s.gunner))) return false;
  const m = /target=[^|]*#(\d+)/.exec(e.detail || '');
  return !!m && Number(m[1]) === s.target;
}

// An airburst shell's end (docs/TODO.md 128): it bursts in the air and has no impact event. A shot of the gun burst when
// it has a destroy event and no impact event, and at least one fragment (a launch by the turret or its gunner that is not
// a shot of the gun) was launched within BURST_CELLS cells of where it was destroyed, in that tick or the BURST_TICKS
// after it. A shell destroyed without throwing fragments (a dud, a shell lost on a thick roof) or never ended is no burst.
// Measured on the 152 mm Msta's Ammo_152mm2A65_AB at 30 cells: the kernel throws all 100 of a shell's fragments from its
// burst point in the burst tick or the next; Combat Extended spreads its 100 over more ticks and cells, 10 of them in
// this window.
const BURST_CELLS = 3;
const BURST_TICKS = 1;

async function shots(h, s) {
  const byType = async (type) => (await h.call('events', { type, limit: 5000 })).events;
  const allLaunches = await byType('launch');
  const launches = allLaunches.filter((e) => isGunShot(s, e));
  const ids = new Set(launches.map((e) => e.id));
  const impacts = (await byType('impact')).filter((e) => ids.has(e.id));
  const impacted = new Set(impacts.map((e) => e.id));
  const fragments = allLaunches.filter((e) => !ids.has(e.id) && (e.other_id === s.turretId || (s.gunner !== null && e.other_id === s.gunner)));
  const bursts = (await byType('destroy'))
    .filter((d) => ids.has(d.id) && !impacted.has(d.id))
    .map((d) => ({ id: d.id, tick: d.tick, x: d.x, z: d.z, fragments: fragments.filter((f) => f.tick >= d.tick && f.tick <= d.tick + BURST_TICKS && Math.hypot(f.x - d.x, f.z - d.z) < BURST_CELLS).length }))
    .filter((b) => b.fragments >= 1);
  return { launches, impacts, bursts, otherLaunches: fragments.length };
}

async function fireOn(h, s) {
  let fired = { launches: [], impacts: [], bursts: [] };
  let timeline = null;
  let ticked = 0;
  while (ticked < 3000) {
    await h.tick(150);
    ticked += 150;
    fired = await shots(h, s);
    if (fired.launches.length >= 1 && fired.impacts.length + fired.bursts.length >= 1) {
      timeline = await h.call('turret_timeline', { id: s.turretId, limit: 5000 });
      if (timeline.timeline.some((r) => r.kind === 'burst_complete')) break;
    }
  }
  timeline = await h.call('turret_timeline', { id: s.turretId, limit: 5000 });
  const tq = await h.thing(s.turretId);
  const magNow = tq.turret.ammo?.magCount;
  const errors = await newErrors(h, s.cursor);
  // The errors with their stack traces (newErrors keeps first lines only; an exception's text carries its trace), so a
  // failure can be told apart by where it was thrown: the first one, and up to ERROR_TRACES of them for outcomeOf.
  const errorTraces = errors.length
    ? await h.call('log', { since: s.cursor, level: 'error', limit: ERROR_TRACES }).then((r) => r.entries.map((e) => String(e.text || '').slice(0, 2000))).catch(() => [])
    : [];
  const firstErrorTrace = errors.length ? (errorTraces[0] ?? null) : null;
  // A telemetry probe hook that throws records a `note` event instead of an exception in the game (harness README,
  // "Telemetry"); a note means the numbers above may be incomplete, so it fails the case. One note is information, not
  // a probe failure: the harness's "fleck cap reached" (it stops recording flecks after 5000 a run, e.g. for a nuclear
  // shell; the checks here read no fleck). It is recorded as details.fleckCapReached and does not fail the case.
  const allNotes = (await h.call('events', { type: 'note', limit: 200 })).events;
  const capNotes = allNotes.filter((e) => FLECK_CAP_NOTE.test(String(e.detail || '')));
  const notes = allNotes.filter((e) => !FLECK_CAP_NOTE.test(String(e.detail || '')));
  // Nothing launched: record what the turret looked like, before the next attempt replaces the game (docs/TODO.md 30).
  const snapshot = fired.launches.length === 0 ? await noLaunchSnapshot(h, s, ticked, timeline, errors) : undefined;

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
    // A shot ended: an impact, or an airburst shell's burst (BURST_CELLS above).
    impacted: fired.impacts.length + fired.bursts.length >= 1,
    magazineDrop: magDrop === fired.launches.length * ROUNDS_PER_SHOT,
    telemetryMag: stateRows.length >= 1 && badMagRows.length === 0,
    burstCompleteMag: bursts.length >= 1 && badBursts.length === 0,
    noErrors: errors.length === 0,
    noProbeNotes: notes.length === 0,
  };
  return {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      notes: notes.slice(0, 5).map((e) => String(e.detail || '').slice(0, 300)),
      fleckCapReached: capNotes.length > 0,
      ticked,
      ammo: s.ammoDef,
      distance: s.distance,
      gunner: s.gunner,
      mag0: s.mag0,
      magNow,
      launches: fired.launches.length,
      impacts: fired.impacts.length,
      bursts: fired.bursts.length,
      // Per burst: the tick and point of the shell's end and the fragments counted from it.
      burstSample: fired.bursts.slice(0, 6).map((b) => ({ tick: b.tick, x: +(+b.x).toFixed(1), z: +(+b.z).toFixed(1), fragments: b.fragments })),
      otherLaunches: fired.otherLaunches,
      hits: fired.impacts.slice(0, 6).map((e) => e.detail),
      // Cells flown from launch to impact, per impact.
      flown: fired.impacts.slice(0, 6).map((e) => {
        const l = fired.launches.find((x) => x.id === e.id);
        return +Math.hypot(e.x - l.x, e.z - l.z).toFixed(1);
      }),
      launchers: [...new Set(fired.launches.map((e) => e.other_id))],
      // Launches per projectile def (the def is the first field of a launch event's detail).
      launchDefs: fired.launches.reduce((m, e) => { const d = String(e.detail || '').split('|')[0]; m[d] = (m[d] || 0) + 1; return m; }, {}),
      launchSample: fired.launches.slice(0, 8).map((e) => ({ tick: e.tick, x: +(+e.x).toFixed(1), z: +(+e.z).toFixed(1), detail: e.detail })),
      stateRows: stateRows.length,
      stateMags: [...new Set(stateRows.map((r) => r.mag))].slice(0, 12),
      badMagRows: badMagRows.length,
      burstMags: burstMags.slice(0, 8),
      errors: errors.slice(0, 5),
      errorCount: errors.length,
      firstErrorTrace,
      // Every error's trace when there are at most ERROR_TRACES (outcomeOf tells CE's suppression error apart by them).
      errorTraces: errors.length <= ERROR_TRACES ? errorTraces : null,
      noLaunchSnapshot: snapshot,
    },
  };
}

// What the harness can show of a turret that launched nothing in an attempt, read at the end of the attempt: the
// turret's query_things block with inspect text (magazine count and ammo, reloading flag in the inspect text and the
// telemetry flags, power, current and forced target, gun, verb, warm-up and cooldown), its comps, the gunner (job,
// downed, drafted) and the target pawn (alive, position), the last turret telemetry rows (warm-up/cooldown/target/
// magazine/reloading transitions) and burst events, the counts of every telemetry event type, and the errors logged
// since the attempt's setup. Never throws: a part that cannot be read is recorded as {error}.
export async function noLaunchSnapshot(h, s, ticked, timeline, errors) {
  const part = async (f) => { try { return await f(); } catch (e) { return { error: String(e.message || e) }; } };
  const events = await part(async () => (await h.call('events', { limit: 5000 })).events);
  return {
    ticked,
    ticksGame: await part(async () => (await h.call('status')).ticksGame),
    turret: await part(() => h.thing(s.turretId, true)),
    gunner: s.gunner === null ? null : await part(() => h.thing(s.gunner)),
    target: await part(() => h.thing(s.target)),
    mag0: s.mag0,
    ammo: s.ammoDef,
    timelineTail: (timeline?.timeline || []).slice(-30),
    eventCounts: Array.isArray(events) ? events.reduce((m, e) => { m[e.type] = (m[e.type] || 0) + 1; return m; }, {}) : events,
    burstEvents: Array.isArray(events) ? events.filter((e) => /^burst_/.test(e.type) || e.type === 'target_change').slice(-20) : [],
    newErrors: errors.slice(0, 20),
  };
}

function result(caseName, turret, backend, r) {
  return { case: caseName, turret, backend, pass: r.pass, details: r.details };
}

// setup()'s `range` option for a case of this script, run against a running game: the prepared range `name` (ranges.mjs)
// of the game's mode, or null (a fresh quicktest map and a searched placement, the old start) when `name` is null.
const rangeOption = async (h, name) => (name ? { mode: await gameMode(h), name } : null);

/**
 * The `fire` case: the `flat` range (or a fresh quicktest game with `range: null`), setup, fire. `ammo` (optional) is
 * the ammo def to load, else the turret's current ammo. Returns {case, turret, backend, pass, details}; throws SetupError.
 */
export async function fire({ port, turret, ammo, range = 'flat' }) {
  const h = client(port);
  const s = await setup(h, turret, { loadAmmo: true, ammo, range: await rangeOption(h, range) });
  const r = await fireOn(h, s);
  await h.call('telemetry_stop').catch(() => {});
  return result('fire', turret, s.backend, r);
}

export async function emptyThenLoad({ port, turret, ammo, range = 'flat' }) {
  const h = client(port);
  const s = await setup(h, turret, { loadAmmo: false, ammo, range: await rangeOption(h, range) });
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

// The ammo defs of an ammo set, in the set's order (def_dump prints each link's ammo as "AmmoDef:<defName>").
async function ammoOfSet(h, ammoSet) {
  const d = await h.call('def_dump', { defName: ammoSet, type: 'AmmoSetDef', depth: 3 });
  return (d.tree?.ammoTypes || []).map((l) => String(l.ammo || '').replace(/^AmmoDef:/, '')).filter(Boolean);
}

export async function saveLoad({ port, turret, ammo, range = 'flat' }) {
  const h = client(port);
  // Without --ammo, the second ammo of the turret's set: a save must keep a loaded ammo that is not the set's default.
  const s = await setup(h, turret, { loadAmmo: true, ammo, ammoIndex: ammo ? undefined : 1, range: await rangeOption(h, range) });
  const loaded = (await h.thing(s.turretId)).turret.ammo?.currentAmmo;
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
  const sinceSave = await h.call('events', { since: seqSaved, type: 'launch', limit: 5000 }).catch(() => null);
  const launchesAfterLoad = sinceSave ? sinceSave.events.filter((e) => isGunShot(s, e)).length : null;
  await h.call('telemetry_stop').catch(() => {});
  // Any error logged while saving or loading fails the case. (Loading regenerates the avoid grid, which reads every
  // colonist turret's range: this is also the check that a long-range turret logs no vanilla AvoidGrid error.)
  const errorsAfterSave = await newErrors(h, cursorSaved);
  const checks = {
    ammoLoaded: !!s.ammoDef && loaded === s.ammoDef,
    fired: f.pass,
    turretLoaded: !!after,
    telemetryAcrossLoad: launchesAfterLoad !== null || ticksLoaded === ticksSaved,
    magCount: after?.magCount === before?.magCount - ROUNDS_PER_SHOT * (launchesAfterLoad ?? 0),
    currentAmmo: after?.currentAmmo === before?.currentAmmo && after?.currentAmmo === s.ammoDef,
    noErrorsOnSaveLoad: errorsAfterSave.length === 0,
  };
  return result('save-load', turret, st.backend ?? s.backend, {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      ammo: s.ammoDef,
      loaded,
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

// The magazine-rules case's turrets: a one-type set (first spawn, deconstruction) and a two-type set (type change).
const RULES_TURRET = 'Turret_U20mmFlak38_Base';
const RULES_TWO_TYPES = 'Turret_U20mmSPzMarder_Base';
const DEBUG_LOAD = 'Actions\\Load selected ammo from nearest stack';

// Item stacks of an ammo def within `radius` cells of a cell: [{id, x, z, count}].
async function stacksNear(h, ammoDef, at, radius) {
  const r = await h.call('query_things', { defName: ammoDef, limit: 200 });
  return r.things
    .filter((t) => t.spawned !== false && Math.max(Math.abs(t.x - at.x), Math.abs(t.z - at.z)) <= radius)
    .map((t) => ({ id: t.id, x: t.x, z: t.z, count: t.stackCount }));
}

// GenPlace's "near" search looks at the cells within 12.9 of the drop cell.
const DROP_SEARCH_RADIUS = 12.9;

// Spawns a player turret in the map's south-west corner, walls up every other cell within DROP_SEARCH_RADIUS of it and
// covers its own cells with full stacks (cells outside the map are no place either), so nothing can be dropped near
// it. Returns the turret plus the counts of `walls` and `items` spawned.
async function boxedTurret(h, def) {
  const d = await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 2 });
  const m = typeof d.tree?.size === 'string' ? /(\d+)\s*,\s*(\d+)/.exec(d.tree.size) : null;
  const w = m ? Number(m[1]) : Number(d.tree?.size?.x ?? 1);
  const l = m ? Number(m[2]) : Number(d.tree?.size?.z ?? 1);
  // Vanilla's footprint of a north-facing thing at a cell: from cell - (size - 1) / 2 (integer), size cells long.
  const lo = (n) => Math.floor((n - 1) / 2);
  const at = { x: lo(w) + 1, z: lo(l) + 1 };
  const inFootprint = (x, z) => x >= at.x - lo(w) && x < at.x - lo(w) + w && z >= at.z - lo(l) && z < at.z - lo(l) + l;
  const t = await h.call('spawn_thing', { defName: def, x: at.x, z: at.z, faction: 'player', power: true });
  const r = Math.ceil(DROP_SEARCH_RADIUS);
  let walls = 0;
  let items = 0;
  for (let x = Math.max(0, at.x - r); x <= at.x + r; x++) {
    for (let z = Math.max(0, at.z - r); z <= at.z + r; z++) {
      if (Math.hypot(x - at.x, z - at.z) > DROP_SEARCH_RADIUS + 0.5) continue;
      if (inFootprint(x, z)) {
        // Items may lie under a pass-through turret: a full stack of steel on each of its cells takes that room.
        const full = await h.call('spawn_thing', { defName: 'Steel', count: 75, x, z }).then(() => true).catch(() => false);
        if (full) items++;
        continue;
      }
      const ok = await h.call('spawn_thing', { defName: 'Wall', stuff: 'Steel', x, z }).then(() => true).catch(() => false);
      if (ok) walls++;
    }
  }
  return { ...t, x: t.x ?? at.x, z: t.z ?? at.z, walls, items };
}

// Selects the turret alone and runs one of the kernel's debug actions on it; returns null or the error text.
async function turretDebugAction(h, path, turret) {
  try {
    await h.call('select', { id: turret.id });
    await h.call('debug_action', { path });
    return null;
  } catch (e) {
    return String(e.message || e);
  }
}

export async function magazineRules({ port }) {
  const h = client(port);
  const backend = (await h.call('status')).backend;
  if (backend !== 'Standalone') throw new SetupError(`magazine-rules is Standalone-only (it drives the kernel's debug actions); this game's backend is ${backend}`);
  // The flat range; the three turrets at WORK_SPOTS 0-2 (each checked open), the hostile one of the range's faction.
  const m = await attachedRange(h, 'flat');
  const status = await h.call('status');
  const cursor = status.logCount;
  let used = 0;
  const spawn = async (def, faction) => {
    const c = await workSpot(h, m, used++);
    const t = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: faction === 'hostile' ? m.hostileFaction : faction, power: true });
    return { ...t, x: t.x ?? c.x, z: t.z ?? c.z };
  };
  const ammoOf = async (t) => (await h.thing(t.id))?.turret?.ammo;

  // First spawn: the player's turret on the home map is empty, a hostile one is full.
  const own = await spawn(RULES_TURRET, 'player');
  const ownAmmo = await ammoOf(own);
  const hostile = await spawn(RULES_TURRET, 'hostile');
  const hostileAmmo = await ammoOf(hostile);

  // Loading from stacks (CompAmmoUser.LoadAmmo), with telemetry for the `reload` events.
  await h.call('telemetry_stop').catch(() => {});
  const telemetry = await h.call('telemetry_start', { runId: `standalone_fire-magazine-rules-${Date.now()}` });
  const two = await spawn(RULES_TWO_TYPES, 'player');
  const twoStart = await ammoOf(two);
  const [first, second] = twoStart?.ammoSet ? await ammoOfSet(h, twoStart.ammoSet) : [];
  if (!first || !second) throw new SetupError(`${RULES_TWO_TYPES} has fewer than two ammo types`);
  await h.call('turret_ammo', { id: two.id, ammoDef: first, count: 7 });
  // Same type: a stack of 5 of the loaded ammo tops the 7 rounds up to 12 and is used up.
  const sameStack = await h.call('spawn_thing', { defName: first, x: two.x + 3, z: two.z, count: 5 });
  const sameErr = await turretDebugAction(h, DEBUG_LOAD, two);
  const afterSame = await ammoOf(two);
  const sameStackLeft = (await h.thing(sameStack.id))?.spawned === true;
  // Other type: select the second ammo; a stack of 20 of it unloads the 12 old rounds next to the turret first.
  await h.call('turret_select_ammo', { id: two.id, ammoDef: second });
  const otherStack = await h.call('spawn_thing', { defName: second, x: two.x + 3, z: two.z, count: 20 });
  const otherErr = await turretDebugAction(h, DEBUG_LOAD, two);
  const afterOther = await ammoOf(two);
  const otherStackLeft = (await h.thing(otherStack.id))?.spawned === true;
  const dropped = await stacksNear(h, first, two, 6);
  const reloads = (await h.call('events', { type: 'reload', limit: 100 })).events.filter((e) => e.id === two.id);
  const probe = (await h.call('status')).probeLog;
  await h.call('telemetry_stop').catch(() => {});

  // A type change whose old rounds cannot be dropped changes nothing: a turret in a map corner with every other cell
  // within the game's drop search radius walled up keeps its 12 old rounds and its loaded ammo, and the stack of the
  // new ammo is left as it was.
  const boxed = await boxedTurret(h, RULES_TWO_TYPES);
  await h.call('turret_ammo', { id: boxed.id, ammoDef: first, count: 12 });
  await h.call('turret_select_ammo', { id: boxed.id, ammoDef: second });
  const farStack = await h.call('spawn_thing', { defName: second, x: two.x + 3, z: two.z + 3, count: 20 });
  const boxedErr = await turretDebugAction(h, DEBUG_LOAD, boxed);
  const afterBoxed = await ammoOf(boxed);
  const farStackAfter = await h.thing(farStack.id);
  const boxedDropped = await stacksNear(h, first, boxed, 14);

  // Deconstruction drops a partial magazine as a stack next to where the turret stood.
  const loadedAmmo = ownAmmo?.currentAmmo;
  await h.call('turret_ammo', { id: own.id, count: 7 });
  const before = await stacksNear(h, loadedAmmo, own, 6);
  const deconstructErr = await h.call('destroy_thing', { id: own.id, mode: 'Deconstruct' }).then(() => null, (e) => String(e.message || e));
  const gone = !(await h.thing(own.id))?.spawned;
  const after = await stacksNear(h, loadedAmmo, own, 6);
  const newStacks = after.filter((a) => !before.some((b) => b.id === a.id));

  const errors = await newErrors(h, cursor);
  const checks = {
    playerSpawnsEmpty: ownAmmo?.magCount === 0,
    hostileSpawnsFull: hostileAmmo?.magCount > 0 && hostileAmmo?.magCount === hostileAmmo?.magSize,
    loadSameType: !sameErr && afterSame?.magCount === 12 && afterSame?.currentAmmo === first && !sameStackLeft,
    loadOtherType: !otherErr && afterOther?.magCount === Math.min(20, afterOther?.magSize ?? 0) && afterOther?.currentAmmo === second && !otherStackLeft,
    oldRoundsDropped: dropped.reduce((n, d) => n + d.count, 0) === 12,
    reloadEvents: reloads.length === 2 && reloads[0].f1 === 12 && reloads[1].f1 === afterOther?.magCount,
    deconstructed: !deconstructErr && gone,
    magazineDropped: newStacks.length === 1 && newStacks[0].count === 7,
    blockedTypeChangeKeepsAll: !boxedErr && afterBoxed?.magCount === 12 && afterBoxed?.currentAmmo === first
      && farStackAfter?.spawned === true && farStackAfter?.stackCount === 20 && boxedDropped.length === 0,
    noErrors: errors.length === 0,
  };
  return result('magazine-rules', RULES_TURRET, status.backend, {
    pass: Object.values(checks).every(Boolean),
    details: {
      checks,
      own: { id: own.id, ammo: ownAmmo },
      hostile: { id: hostile.id, ammo: hostileAmmo },
      twoTypes: { id: two.id, start: twoStart, first, second, afterSame, afterOther, dropped, sameErr, otherErr },
      reloads: reloads.map((e) => ({ tick: e.tick, f1: e.f1, detail: e.detail })),
      probeLog: probe,
      telemetryProbe: telemetry?.probe,
      deconstruct: { ammo: loadedAmmo, error: deconstructErr, gone, newStacks },
      blocked: { id: boxed.id, walls: boxed.walls, items: boxed.items, error: boxedErr, after: afterBoxed, stackAfter: farStackAfter?.stackCount, dropped: boxedDropped },
      errors: errors.slice(0, 5),
    },
  });
}

export const CASES = { fire, 'empty-then-load': emptyThenLoad, 'save-load': saveLoad, 'magazine-rules': magazineRules };

export const MAX_ATTEMPTS = 3;

// Launches the result shows: `fire` reports them in details.launches, `save-load` in details.fire.launches; a case that
// reports none (empty-then-load, magazine-rules) is not retried for it.
function launchesOf(r) {
  const d = r?.details || {};
  if (typeof d.launches === 'number') return d.launches;
  if (typeof d.fire?.launches === 'number') return d.fire.launches;
  return null;
}

// One attempt's outcome, as recorded by withRetries: `pass`, `fail: <failed checks>`, `no-launch` (a result with 0
// launches) or `setup-error: <message>`. The kind is the part before the first ':'.
// The no-launch snapshot an attempt recorded (fire, save-load), or null.
const snapshotOf = (r) => r?.details?.noLaunchSnapshot ?? r?.details?.fire?.noLaunchSnapshot ?? null;

// The checks an attempt that launched nothing fails by itself (no shot, so no impact and no burst). telemetryMag fails
// by itself too when the turret produced no telemetry row at all; it counts as another failure only when a row carried
// a wrong magazine (badMagRows > 0).
const LAUNCH_CHECKS = new Set(['launched', 'impacted', 'burstCompleteMag']);

// Failed checks of an attempt's firing part (the `fire` result, or save-load's details.fire) other than those that
// follow from launching nothing: new errors, probe notes, a magazine that dropped without launches, bad telemetry rows.
function otherFiringFailures(r) {
  const d = r?.details || {};
  const firing = d.checks && 'launched' in d.checks ? d : d.fire;
  if (!firing?.checks) return [];
  return Object.entries(firing.checks)
    .filter(([k, ok]) => !ok && !LAUNCH_CHECKS.has(k) && !(k === 'telemetryMag' && !(firing.badMagRows > 0)))
    .map(([k]) => k);
}

// Combat Extended's own error of docs/TODO.md 35: a shell's impact throws in CE's suppression code when its fragments
// have just killed the pawn it hit.
export const CE_SUPPRESSION_TRACE = /SuppressionUtility\.InterceptorZonesFor/;
export const CE_SUPPRESSION = 'ce-suppression-error';

// A CE-mode attempt whose only failed check is noErrors and whose every new error is CE's suppression error (each
// error's trace read, none beyond ERROR_TRACES).
function onlyCeSuppressionError(r) {
  const d = r?.details || {};
  if (r?.backend !== 'CE' || !d.checks) return false;
  const failed = Object.entries(d.checks).filter(([, ok]) => !ok).map(([k]) => k);
  if (failed.length !== 1 || failed[0] !== 'noErrors') return false;
  const traces = d.errorTraces;
  return Array.isArray(traces) && traces.length >= 1 && traces.length === d.errorCount && traces.every((t) => CE_SUPPRESSION_TRACE.test(t));
}

// Combat Extended's own errors a scenario case can meet in CE mode, each recorded in docs/TODO.md: the suppression error
// above (its trace; TODO 35) and "is hunkering without suppression, this should never happen" (TODO 91). An attempt
// whose only failure is noErrors and whose every new error is one of these gets one printed retry when the caller asks
// for it (withRetries' ceKnownError; the scenario scripts' runCase): outcome `ce-known-error: …`. Extend the list only
// with an error that docs/TODO.md records as Combat Extended's own.
export const CE_KNOWN_ERRORS = [
  { todo: 35, re: CE_SUPPRESSION_TRACE },
  { todo: 91, re: /is hunkering without suppression, this should never happen/ },
];
export const CE_KNOWN = 'ce-known-error';

/** The docs/TODO.md numbers of CE_KNOWN_ERRORS that `texts` (an error's text and trace each) are, or null when one is none. */
export function ceKnownErrorsIn(texts) {
  if (!texts.length) return null;
  const todos = new Set();
  for (const t of texts) {
    const k = CE_KNOWN_ERRORS.find((x) => x.re.test(t));
    if (!k) return null;
    todos.add(k.todo);
  }
  return [...todos].sort((a, b) => a - b);
}

export function outcomeOf(r) {
  if (onlyCeSuppressionError(r)) return `${CE_SUPPRESSION}: noErrors (docs/TODO.md 35)`;
  if (launchesOf(r) === 0) {
    // An attempt that launched nothing AND failed for another reason (an error logged, a probe note, rounds gone without
    // launches) is a failure, not the unexplained no-shot that earns a retry. Both modes.
    const other = otherFiringFailures(r);
    if (other.length) return `fail: ${other.join(', ')} (no launch)`;
    return 'no-launch';
  }
  if (r?.pass) return 'pass';
  const failed = Object.entries(r?.details?.checks || {}).filter(([, ok]) => !ok).map(([k]) => k);
  return `fail: ${failed.join(', ') || 'unknown'}`;
}
export const outcomeKind = (o) => String(o).split(':')[0];

/**
 * The retry rule, in one place: runs `once()` up to MAX_ATTEMPTS times
 *   - while it throws a SetupError (a quicktest map without a clear cell, a turret that could not be placed or manned,
 *     a game that did not answer), in either mode;
 *   - in either mode, a result with 0 launches and no other failed check gets ONE retry for it (one more attempt even
 *     when setup errors used up the others; setup errors after it are still retried within the attempt budget, so
 *     `no-launch, setup-error, pass` is three attempts); a second attempt with 0 launches is final. A result with 0
 *     launches that also logged an error, a probe note, lost rounds or wrote a bad telemetry row is a failure
 *     (`fail: … (no launch)`), not retried. AMC's kernel fired nothing in about 1 of 112 turret attempts in phases
 *     2-3, cause unknown (docs/TODO.md 30); CE's frequent no-shot of earlier runs was a gunner incapable of violence,
 *     gone since spawnGunner (docs/TODO.md 5). A gate that failed on a rare no-shot at random would teach nothing, so it
 *     retries once, records the snapshot and limits how many turrets may need it (run_phase5.sh);
 *   - with `ceSuppressionRetry` (turret_smoke.mjs), a CE-mode result whose only failed check is noErrors and whose
 *     every new error is Combat Extended's suppression error (CE_SUPPRESSION_TRACE; docs/TODO.md 35) gets ONE retry
 *     the same way (`ce-suppression-error: …`); a second one is final, a failure. Without the option it is a failure.
 *   - with `ceKnownError` (the scenario scripts), an async function given a failed attempt's result that returns the
 *     docs/TODO.md numbers of Combat Extended's known errors (CE_KNOWN_ERRORS) when the attempt's only failure is
 *     noErrors and every new error is one of them (else null): ONE retry the same way (`ce-known-error: …`); a second
 *     is final, a failure. It applies to a `fail` outcome, and to a `ce-suppression-error` one without
 *     ceSuppressionRetry.
 * Any other result (launches, or a case that reports none) is final, pass or fail.
 * Returns {result, attempts, outcomes, snapshots}: result is the last case result, or {setupError} when every attempt
 * was a setup error; outcomes lists every attempt's outcome (outcomeOf above), so a caller can tell a placement retry
 * from a stall; snapshots holds {attempt, snapshot} for each attempt with 0 launches (noLaunchSnapshot), retried or not.
 * Any other exception propagates.
 */
export async function withRetries(once, { maxAttempts = MAX_ATTEMPTS, ceSuppressionRetry = false, ceKnownError = null } = {}) {
  let last = null;
  const outcomes = [];
  const snapshots = [];
  let limit = maxAttempts;
  let noLaunchRetried = false;
  let suppressionRetried = false;
  let knownRetried = false;
  let attempt = 0;
  while (attempt < limit) {
    attempt++;
    try {
      last = await once();
    } catch (e) {
      if (!(e instanceof SetupError)) throw e;
      last = { setupError: String(e.message || e) };
      outcomes.push(`setup-error: ${last.setupError}`);
      continue;
    }
    let outcome = outcomeOf(last);
    const kind0 = outcomeKind(outcome);
    if (ceKnownError && (kind0 === 'fail' || (kind0 === CE_SUPPRESSION && !ceSuppressionRetry))) {
      const todos = await ceKnownError(last);
      if (todos) outcome = `${CE_KNOWN}: noErrors (docs/TODO.md ${todos.join(', ')})`;
    }
    outcomes.push(outcome);
    if (snapshotOf(last)) snapshots.push({ attempt, snapshot: snapshotOf(last) }); // every attempt that launched nothing
    if (outcomeKind(outcome) === CE_KNOWN) {
      if (knownRetried) break;
      knownRetried = true;
      limit = Math.max(limit, attempt + 1);
      continue;
    }
    if (outcomeKind(outcome) === CE_SUPPRESSION) {
      // A failure; with ceSuppressionRetry, the first one gets one more attempt (even past the attempt budget).
      if (!ceSuppressionRetry || suppressionRetried) break;
      suppressionRetried = true;
      limit = Math.max(limit, attempt + 1);
      continue;
    }
    if (outcome !== 'no-launch') return { result: last, attempts: attempt, outcomes, snapshots };
    if (noLaunchRetried) break;
    noLaunchRetried = true;
    limit = Math.max(limit, attempt + 1);
  }
  return { result: last, attempts: attempt, outcomes, snapshots };
}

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
  const { result: r, attempts, outcomes, snapshots } = await withRetries(() => run({ port, turret, ammo: args.ammo || undefined }));
  if (r.setupError) {
    let backend = null;
    try { backend = (await client(port).call('status', {}, 5000)).backend; } catch { /* no game */ }
    console.log(JSON.stringify({ case: caseName, turret, backend, pass: false, attempts, attemptOutcomes: outcomes, noLaunchSnapshots: snapshots, details: { setupError: r.setupError } }));
    process.exit(2);
  }
  console.log(JSON.stringify({ ...r, attempts, attemptOutcomes: outcomes, noLaunchSnapshots: snapshots }));
  process.exit(r.pass ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
