#!/usr/bin/env node
// Prepared ranges: cleared test maps, built once per mode into a git-ignored cache and loaded by every case instead of a
// random quicktest map (standalone_fire.mjs loadRange).
//
//   node DevTools/dualmode/ranges.mjs --mode=<ce|standalone> [--force] [--port=18620]
//   node DevTools/dualmode/ranges.mjs --mode=<ce|standalone> --self-test [--port=18620] [--out=<dir>]
//
// The generator launches one game of that mode, builds each range below on a 250x250 quicktest map, saves it with
// save_game and copies the save to DevTools/dualmode/.ranges/<mode>/<key>/<name>.rws, with its manifest <name>.json
// beside it, then quits. <key> is the first 16 hex digits of a SHA-256 over the contents (not the times) of the game's
// Version.txt, Combat Extended's DLL (CE mode only), Payload/<CE|Standalone>/AbsolutelyMoreCannons.dll, Assemblies/*.dll,
// the harness DLL, this file and ranges_cache.mjs (which holds the cache's code). With every range of the current key in the cache it does nothing (prints
// `ranges up to date <key>`, exit 0); --force builds them again. Older keys of the mode are removed after a build.
// A save loads cleanly only in the mode that made it (R-SPEED 2a), so each mode has its own cache; both modes build the
// same content, and no range holds an AMC thing or a thing only one mode has.
//
// The ranges (C = the map's centre cell; offsets are cells, x east, z north):
//   flat    the whole map is cleared (every roof and non-pawn thing; no terrain change), then the 200x200 area centred on
//           C is set to Concrete. No pawn but 3 player colonists ("gunners") capable of violence, made with seeds, with
//           no trait, no hediff (Sight, Manipulation, Consciousness 1), Shooting 10, 5 and 0 (set_member), at
//           C+(-1,-3), C+(0,-3), C+(1,-3). Named cell: centre (north/east/south/west below).
//   colony  flat plus 3 more seeded colonists ("haulers") capable of violence who accept Hauling (priority 1), at
//           C+(-1..1,-5); their traits and health are their seed's. No zone (no scenario
//           uses one and the harness cannot make one at fixed cells: ruling of 2026-12-06). Named cells: stacks (the
//           south-west cell of a 10x10 open area east of the centre, C+(6,-4); manifest.stacksSize = 10) and bench C+(-10,0).
//   walls   flat plus granite walls 5 long (x -2..2) at z+4, z+12 and z+30, a sandbag line 5 long at z+20, a 9x9 thin
//           rock roof (RoofRockThin) centred at C+(40,0) with nothing under it, and a 9x9 room centred at C+(-40,0): a
//           ring of granite walls under a 9x9 thick rock roof (RoofRockThick). Named cells: wallNear, wallMid, sandbags,
//           wallFar (the open cell just north of each line's middle, i.e. behind it seen from the centre).
//           manifest.structures holds every structure's cells (wallNear, wallMid, wallFar, sandbags, thinRoof,
//           thickRoofRoom); the two roofs' centres are structures.thinRoof.centre and structures.thickRoofRoom.centre (a
//           roofed cell is not an open cell, so they are not in `cells`).
// Clearing the whole map (clear_area), not only the range, leaves no roof anywhere that a destroyed support could bring
// down. The map is then ticked 300 ticks at a time; whatever a pass left in the range (rubble, chunks, a minified thing,
// a steam geyser, which clear_area cannot destroy) and every pawn but the range's colonists (wildlife walks in from the
// edges) is destroyed, until a pass leaves nothing; only then is the range saved. Plants growing back on the natural
// ground outside the range are left.
// Every range colonist is drafted the moment it is placed and stays drafted through the settle ticks and the save, so in
// every build and both modes it stands on its layout cell (manifest pawns[].cell), drafted, when a range is loaded;
// checkRange asserts the cell. A case undrafts the colonists it sets to work (standalone_fire.mjs parkColonists/unpark).
// Every range colonist has no equipment and an empty inventory, in both modes (normalise below: a seed gives the same
// pawn only in the same mod set, so without this CE and Standalone colonists differ in gear, traits and health).
//
// Manifest: {name, mode, key, mapSize, origin:{x,z} (south-west cell of the range), size (200), cells:{name:{x,z}},
// colonists:[ids] (the gunners first: Shooting 10, 5, 0), gunners:[{id, shooting}], haulers:[ids], hostileFaction
// ('Pirate', a FactionDef name for spawn_pawn), structures, stacksSize?, pawns:[{id, role ('gunner' | 'hauler'), cell:{x,z}, shooting,
// traits:[defs], equipment (def or null), inventory:[defs], capableOfViolence, capacities:{Sight, Manipulation,
// Consciousness} (gunners)}] (read from the game before the save)}. north(m, n), east(m, n), south(m, n) and west(m, n)
// give the cell n cells from the centre.
//
// --self-test: builds with --force, then in one fresh game loads each range 5 times with loadRange: 0 errors and 0
// warnings logged by each load, paused on arrival, every named cell open (feature_scenario.mjs openCell), every wall,
// sandbag and roof where the manifest says, every colonist on its manifest cell and read from the game as its record says and as
// required (all six capable of violence, no equipment, empty inventory; the gunners with no trait, Shooting 10, 5, 0 and
// the three capacities at 1). Then each range once more and 600 ticks: still clean (no thing in the range but its
// colonists, structures, motes and the colonists' own filth), structures and colonists as before, no AMC thing on the
// map (from a non-empty set of AMC defs); a spawn_pawn of faction Pirate is of FactionDef Pirate and hostile to the
// player. When the other mode's cache is current, the gunners' records (without ids) must equal its. Prints one JSON line with the median load time per range; exit 0 pass, 1 fail, 2 setup error.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SetupError, client, freshGame, waitPlaying, spawnGunner, loadRange, logCursor } from './standalone_fire.mjs';
import { launchGame, quitGame, openCell, parseArgs, listOf } from './feature_scenario.mjs';
import { RANGES, BACKEND, SAVE_PREFIX, CacheError, rangeKey, cacheState, cachedManifest, copyRangeSave } from './ranges_cache.mjs';

// The cache itself (key, folder, manifests, copying a save) is ranges_cache.mjs; re-exported here for convenience.
export { RANGES, BACKEND, rangeKey, cacheState, cachedManifest, copyRangeSave };

const DEFAULT_PORT = 18620;
export const HOSTILE_FACTION = 'Pirate';
const RANGE_SIZE = 200;
const SHOOTING = [10, 5, 0];
const GUNNER_SEEDS = [1000, 2000, 3000];
const HAULER_SEEDS = [4000, 5000, 6000];
const SEED_TRIES = 12;
const WALL_STUFF = 'BlocksGranite';
const SETTLE_TICKS = 300;
const SETTLE_PASSES = 5;
const CAPACITIES = ['Sight', 'Manipulation', 'Consciousness'];
const AMC_PACKAGE = 'Faryzal2020.AMCCE_copy'; // About.xml packageId (the harness's `defs` compares it ignoring case)

// ------------------------------------------------------------------ layout

const add = (c, dx, dz) => ({ x: c.x + dx, z: c.z + dz });
export const north = (m, n) => add(m.cells.centre, 0, n);
export const east = (m, n) => add(m.cells.centre, n, 0);
export const south = (m, n) => add(m.cells.centre, 0, -n);
export const west = (m, n) => add(m.cells.centre, -n, 0);

const rectCells = (r) => {
  const out = [];
  for (let z = r.z; z < r.z + r.h; z++) for (let x = r.x; x < r.x + r.w; x++) out.push({ x, z });
  return out;
};
const ringCells = (r) => rectCells(r).filter((c) => c.x === r.x || c.z === r.z || c.x === r.x + r.w - 1 || c.z === r.z + r.h - 1);
const square9 = (c) => ({ x: c.x - 4, z: c.z - 4, w: 9, h: 9 });
const line5 = (C, dz) => [-2, -1, 0, 1, 2].map((dx) => add(C, dx, dz));

/** The layout of the ranges on a map of `mapSize`: centre, origin, named cells per range, the walls range's structures. */
export function layout(mapSize) {
  const C = { x: Math.floor(mapSize.x / 2), z: Math.floor(mapSize.z / 2) };
  const origin = { x: C.x - RANGE_SIZE / 2, z: C.z - RANGE_SIZE / 2 };
  const thin = square9(add(C, 40, 0));
  const room = square9(add(C, -40, 0));
  const structures = {
    wallNear: { kind: 'wall', def: 'Wall', cells: line5(C, 4) },
    wallMid: { kind: 'wall', def: 'Wall', cells: line5(C, 12) },
    sandbags: { kind: 'sandbags', def: 'Sandbags', cells: line5(C, 20) },
    wallFar: { kind: 'wall', def: 'Wall', cells: line5(C, 30) },
    thinRoof: { kind: 'roof', roof: 'RoofRockThin', rect: thin, centre: add(C, 40, 0) },
    thickRoofRoom: { kind: 'room', roof: 'RoofRockThick', rect: room, centre: add(C, -40, 0), def: 'Wall', walls: ringCells(room) },
  };
  return {
    C,
    origin,
    gunnerCells: [add(C, -1, -3), add(C, 0, -3), add(C, 1, -3)],
    haulerCells: [add(C, -1, -5), add(C, 0, -5), add(C, 1, -5)],
    cells: {
      flat: { centre: C },
      colony: { centre: C, stacks: add(C, 6, -4), bench: add(C, -10, 0) },
      walls: { centre: C, wallNear: add(C, 0, 5), wallMid: add(C, 0, 13), sandbags: add(C, 0, 21), wallFar: add(C, 0, 31) },
    },
    structures,
  };
}

// ------------------------------------------------------------------ building

/**
 * Ticks the map and destroys what a tick pass left in the range (a collapse's rubble and chunks, a minified thing) and
 * every pawn on the map but the colonists of `keep.pawns` (wildlife wanders in from the edges), until a pass of
 * SETTLE_TICKS leaves nothing; returns the strays destroyed per pass. Plants growing back outside the range are left.
 */
const inRect = (t, r) => t.x >= r.x && t.x < r.x + r.w && t.z >= r.z && t.z < r.z + r.h;

async function settle(h, origin, keep) {
  const seen = [];
  const rangeRect = { x: origin.x, z: origin.z, w: RANGE_SIZE, h: RANGE_SIZE };
  for (let pass = 1; pass <= SETTLE_PASSES; pass++) {
    await h.call('tick', { n: SETTLE_TICKS });
    const kept = new Set(keep.pawns ?? []);
    const pawns = (await h.call('query_things', { class: 'Pawn', limit: 1000 })).things.filter((t) => t.spawned !== false && !kept.has(t.id));
    const s = [...await strays(h, rangeRect, keep), ...pawns.filter((p) => !inRect(p, rangeRect))];
    seen.push(s.map((t) => `${t.def}@${t.x},${t.z}`).slice(0, 20));
    if (s.length === 0) return seen;
    for (const t of s) await destroy(h, t.id);
  }
  throw new SetupError(`the map did not settle after ${SETTLE_PASSES} passes: ${JSON.stringify(seen)}`);
}

// destroy_thing, also for a thing whose def says it cannot be destroyed (a steam geyser): the def's `destroyable` is set
// to true first. Defs are not saved, and the generator's game quits once the ranges are built.
async function destroy(h, id) {
  const root = `thing:${id}`;
  const destroyable = (await h.call('read_object', { root, path: 'def.destroyable' }).catch(() => ({ value: true }))).value;
  if (destroyable === false) await h.call('set_member', { root, path: 'def.destroyable', value: true });
  await h.call('destroy_thing', { id }).catch(() => {});
}

// Every roof and non-pawn thing of the whole map (so no roof is left that a destroyed support could bring down), the
// range's cells set to Concrete, then every non-colonist pawn.
async function clearMap(h, mapSize, origin) {
  await h.call('clear_area', { x: 0, z: 0, w: mapSize.x, h: mapSize.z });
  await h.call('clear_area', { x: origin.x, z: origin.z, w: RANGE_SIZE, h: RANGE_SIZE, terrain: 'Concrete' });
  await h.call('debug_action', { path: 'Actions\\Destroy non-colonists' });
}

/**
 * Things in rectangle `r` that do not belong: anything but a mote, the colonists of `keep.pawns` (ids) and the
 * structures `keep.structureIds`. Pawns of the player's colony outside keep.pawns count too. With `keep.colonistFilth`
 * filth the colonists leave as they live (trash, vomit, blood, dirt) does not count; rubble (Filth_Rubble*: what a roof
 * collapse or a destroyed building leaves) always does.
 */
export async function strays(h, r, keep = {}) {
  const pawns = new Set(keep.pawns ?? []);
  const structures = new Set(keep.structureIds ?? []);
  const colonistFilth = (t) => keep.colonistFilth === true && /Filth/.test(t.class) && !/Rubble/.test(t.def);
  const all = (await h.call('query_things', { class: '.', limit: 200000 })).things;
  return all.filter((t) => t.spawned !== false && inRect(t, r) && !/Mote/.test(t.class) && !pawns.has(t.id) && !structures.has(t.id) && !colonistFilth(t));
}

async function shootingIndex(h, id) {
  const skills = (await h.call('read_object', { root: `thing:${id}`, path: 'skills.skills', depth: 2 })).value;
  const i = skills.findIndex((s) => /Shooting$/.test(String(s.def)));
  if (i < 0) throw new SetupError(`pawn ${id} has no Shooting skill record`);
  return i;
}

export async function shootingOf(h, id) {
  const i = await shootingIndex(h, id);
  return (await h.call('read_object', { root: `thing:${id}`, path: `skills.skills[${i}].levelInt` })).value;
}

// The range colonists are made the same in both modes: a seed gives the same pawn only in the same mod set, so CE and
// Standalone draw different traits, health and gear from one seed. Every colonist loses its equipment and inventory
// (CE's loadout ammo too); a gunner also loses every trait (the game's debug tool "Remove all traits") and every hediff
// (Pawn_HealthTracker.RemoveAllHediffs). ThingOwner.Clear removes through the owner's notifications
// (Notify_EquipmentRemoved, Notify_ItemRemoved); the things removed are held nowhere and are not saved. Apparel stays.
async function normalise(h, id, role) {
  const root = `thing:${id}`;
  await h.call('read_object', { root, path: 'equipment.equipment.Clear()' });
  await h.call('read_object', { root, path: 'inventory.innerContainer.Clear()' });
  if (role === 'gunner') {
    await h.call('debug_action', { path: 'Actions\\T: Remove all traits', pawnId: id });
    await h.call('read_object', { root, path: 'health.RemoveAllHediffs()' });
  }
}

const defName = (ref) => (ref == null ? null : String(ref).split(':').pop());
const defsAt = async (h, id, p) => listOf((await h.call('read_object', { root: `thing:${id}`, path: p, depth: 2 })).value).map((t) => defName(t.def));

// Sight, Manipulation and Consciousness as the game has them cached (null: not computed). GetLevel takes an argument,
// which read_object cannot pass, so members that compute them are read first: CanBeAwake (Consciousness), CanCrawl and
// BookUtility.CanReadEver (Manipulation; CanCrawl only for a pawn awake), PawnUtility.IsBiologicallyBlind (Sight).
async function capacitiesOf(h, id) {
  const root = `thing:${id}`;
  await h.call('read_object', { root, path: 'health.capacities.CanBeAwake' });
  await h.call('read_object', { root, path: 'health.CanCrawl' });
  await h.call('read_object', { call: 'Verse.BookUtility.CanReadEver', arg: root });
  await h.call('read_object', { call: 'RimWorld.PawnUtility.IsBiologicallyBlind', arg: root });
  const levels = listOf((await h.call('read_object', { root, path: 'health.capacities.cachedCapacityLevels', depth: 3 })).value);
  return Object.fromEntries(CAPACITIES.map((c) => {
    const e = levels.find((x) => defName(x.key) === c)?.value;
    return [c, e?.status === 'Cached' ? e.value : null];
  }));
}

/** What the manifest records of a colonist, read from the game: id, role, cell, Shooting, traits, equipment, inventory. */
export async function pawnRecord(h, id, role) {
  const equipment = await defsAt(h, id, 'equipment.AllEquipmentListForReading');
  const t = await h.thing(id);
  const rec = {
    id,
    role,
    cell: { x: t?.x ?? null, z: t?.z ?? null },
    shooting: await shootingOf(h, id),
    traits: await defsAt(h, id, 'story.traits.allTraits'),
    equipment: equipment.length === 0 ? null : equipment.length === 1 ? equipment[0] : equipment,
    inventory: await defsAt(h, id, 'inventory.innerContainer.InnerListForReading'),
    capableOfViolence: t?.pawn?.incapableOfViolence === false,
  };
  if (role === 'gunner') rec.capacities = await capacitiesOf(h, id);
  return rec;
}

// What a record must hold: every colonist capable of violence with no equipment and an empty inventory; a gunner also
// with no trait, Shooting SHOOTING[its index] and the three capacities at 1.
function recordProblems(rec, gunnerIndex) {
  const out = [];
  const who = `${rec.role} ${rec.id}`;
  if (!rec.capableOfViolence) out.push(`${who} is not capable of violence`);
  if (rec.equipment !== null) out.push(`${who} has equipment ${JSON.stringify(rec.equipment)}`);
  if (rec.inventory.length) out.push(`${who} carries ${rec.inventory.join(', ')}`);
  if (rec.role === 'gunner') {
    if (rec.traits.length) out.push(`${who} has traits ${rec.traits.join(', ')}`);
    if (rec.shooting !== SHOOTING[gunnerIndex]) out.push(`${who} has Shooting ${rec.shooting}, not ${SHOOTING[gunnerIndex]}`);
    for (const c of CAPACITIES) if (rec.capacities?.[c] == null || Math.abs(rec.capacities[c] - 1) > 1e-4) out.push(`${who} has ${c} ${rec.capacities?.[c]}, not 1`);
  }
  return out;
}

/**
 * Drafts a range colonist the moment it is placed, so it stands still on its layout cell through the settle ticks and
 * the save (a drafted pawn with no order stands where it is; the drafted state is saved, so a loaded range has its
 * colonists drafted on those cells too). A pawn that spawn_pawn put elsewhere (its cell was blocked) is a setup error.
 */
async function holdOn(h, id, cell) {
  await h.call('draft', { pawnId: id, on: true });
  const t = await h.thing(id);
  if (t?.x !== cell.x || t?.z !== cell.z) throw new SetupError(`colonist ${id} stands at (${t?.x},${t?.z}), not on its cell (${cell.x},${cell.z})`);
}

async function spawnGunners(h, cells) {
  const ids = [];
  for (let i = 0; i < cells.length; i++) {
    const p = await spawnGunner(h, cells[i], 'player', SEED_TRIES, { seed: GUNNER_SEEDS[i] });
    await holdOn(h, p.id, cells[i]);
    await normalise(h, p.id, 'gunner');
    const k = await shootingIndex(h, p.id);
    await h.call('set_member', { root: `thing:${p.id}`, path: `skills.skills[${k}].levelInt`, value: SHOOTING[i] });
    ids.push(p.id);
  }
  return ids;
}

// Haulers: capable of violence like every range colonist, and accepting Hauling (priority 1; refused when the
// backstory disables it).
async function spawnHaulers(h, cells) {
  const accept = async (p) => h.call('work_priority', { pawnId: p.id, workType: 'Hauling', priority: 1 }).then(() => true, () => false);
  const ids = [];
  for (let i = 0; i < cells.length; i++) {
    const p = await spawnGunner(h, cells[i], 'player', SEED_TRIES, { seed: HAULER_SEEDS[i], accept });
    await holdOn(h, p.id, cells[i]);
    await normalise(h, p.id, 'hauler');
    ids.push(p.id);
  }
  return ids;
}

// The manifest's records of `gunners` and `haulers`, read from the game; a record that breaks recordProblems, or a
// colonist not on its layout cell (L.gunnerCells, L.haulerCells, in order), stops the build (a setup error).
async function records(h, gunners, haulers, L) {
  const recs = [];
  for (const id of gunners) recs.push(await pawnRecord(h, id, 'gunner'));
  for (const id of haulers) recs.push(await pawnRecord(h, id, 'hauler'));
  const cells = [...L.gunnerCells.slice(0, gunners.length), ...L.haulerCells.slice(0, haulers.length)];
  const problems = recs.flatMap((r) => recordProblems(r, gunners.indexOf(r.id)));
  recs.forEach((r, i) => { if (r.cell.x !== cells[i].x || r.cell.z !== cells[i].z) problems.push(`${r.role} ${r.id} at (${r.cell.x},${r.cell.z}), not on its layout cell (${cells[i].x},${cells[i].z})`); });
  if (problems.length) throw new SetupError(`range colonists not as required: ${problems.join('; ')}`);
  return recs;
}

// Removes every pawn of the player's faction but `keep`.
async function removeOtherColonists(h, keep) {
  const ids = new Set(keep);
  const faction = (await h.thing(keep[0])).faction;
  for (const t of (await h.call('query_things', { class: 'Pawn', limit: 1000 })).things) {
    if (t.faction === faction && !ids.has(t.id) && t.spawned !== false) await h.call('destroy_thing', { id: t.id });
  }
}

async function buildStructures(h, s) {
  const ids = [];
  const spawn = async (def, c, stuff) => ids.push((await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, ...(stuff ? { stuff } : {}) })).id);
  for (const k of ['wallNear', 'wallMid', 'wallFar']) for (const c of s[k].cells) await spawn('Wall', c, WALL_STUFF);
  for (const c of s.sandbags.cells) await spawn('Sandbags', c);
  for (const c of s.thickRoofRoom.walls) await spawn('Wall', c, WALL_STUFF);
  for (const c of rectCells(s.thinRoof.rect)) await h.call('set_roof', { x: c.x, z: c.z, roof: s.thinRoof.roof });
  for (const c of rectCells(s.thickRoofRoom.rect)) await h.call('set_roof', { x: c.x, z: c.z, roof: s.thickRoofRoom.roof });
  return ids;
}

async function saveRange(h, savedata, out, manifest) {
  await h.call('save_game', { name: `${SAVE_PREFIX}${manifest.name}` });
  fs.copyFileSync(path.join(savedata, 'Saves', `${SAVE_PREFIX}${manifest.name}.rws`), path.join(out, `${manifest.name}.rws`));
  fs.writeFileSync(path.join(out, `${manifest.name}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
}

// Builds the three ranges in the game on `h` into folder `out`.
async function buildRanges(h, mode, key, savedata, out) {
  await freshGame(h);
  const mapSize = (await h.call('status')).mapSize;
  const L = layout(mapSize);
  const base = { mode, key, mapSize, origin: L.origin, size: RANGE_SIZE, hostileFaction: HOSTILE_FACTION };
  const report = {};

  await clearMap(h, mapSize, L.origin);
  report.flatClear = await settle(h, L.origin, { pawns: (await h.call('query_things', { class: 'Pawn', limit: 1000 })).things.map((t) => t.id) });
  const gunnerIds = await spawnGunners(h, L.gunnerCells);
  await removeOtherColonists(h, gunnerIds);
  report.flat = await settle(h, L.origin, { pawns: gunnerIds });
  const flatPawns = await records(h, gunnerIds, [], L);
  const gunners = flatPawns.map((r) => ({ id: r.id, shooting: r.shooting }));
  await saveRange(h, savedata, out, { name: 'flat', ...base, cells: L.cells.flat, colonists: gunnerIds, gunners, haulers: [], pawns: flatPawns, structures: {} });

  const haulers = await spawnHaulers(h, L.haulerCells);
  report.colony = await settle(h, L.origin, { pawns: [...gunnerIds, ...haulers] });
  const colonyPawns = await records(h, gunnerIds, haulers, L);
  await saveRange(h, savedata, out, { name: 'colony', ...base, cells: L.cells.colony, stacksSize: 10, colonists: [...gunnerIds, ...haulers], gunners, haulers, pawns: colonyPawns, structures: {} });

  // walls: from the flat save again, so it holds the flat range's three colonists only.
  await h.call('load_save', { name: `${SAVE_PREFIX}flat` });
  await waitPlaying(h, { intervalMs: 25 });
  const structureIds = await buildStructures(h, L.structures);
  report.walls = await settle(h, L.origin, { pawns: gunnerIds, structureIds });
  const wallsPawns = await records(h, gunnerIds, [], L);
  await saveRange(h, savedata, out, { name: 'walls', ...base, cells: L.cells.walls, colonists: gunnerIds, gunners, haulers: [], pawns: wallsPawns, structures: L.structures });
  return report;
}

/**
 * The generator: builds the ranges of `mode` into the cache unless they are there for the current key (or `force`).
 * Launches and quits its own game on `port`; no game of this install may be running. Returns {key, built, report}.
 */
export async function generate(mode, { force = false, port = DEFAULT_PORT } = {}) {
  const st = cacheState(mode);
  if (st.ready && !force) {
    console.log(`ranges up to date ${st.key}`);
    return { key: st.key, built: false };
  }
  const modeDir = path.dirname(st.dir);
  fs.mkdirSync(modeDir, { recursive: true });
  const work = fs.mkdtempSync(path.join(modeDir, '_tmp-'));
  const savedata = path.join(work, 'savedata');
  const out = path.join(work, 'out');
  fs.mkdirSync(out);
  let report;
  try {
    try {
      await launchGame(mode, savedata, port);
      const h = client(port);
      const backend = (await h.call('status')).backend;
      if (backend !== BACKEND[mode]) throw new SetupError(`the launched game runs backend ${backend}, not ${BACKEND[mode]}`);
      report = await buildRanges(h, mode, st.key, savedata, out);
    } finally {
      await quitGame(savedata);
    }
    // Into place only once all three are built, then the mode's older keys go.
    fs.rmSync(st.dir, { recursive: true, force: true });
    fs.renameSync(out, st.dir);
    for (const old of fs.readdirSync(modeDir)) if (old !== st.key && !old.startsWith('_tmp-')) fs.rmSync(path.join(modeDir, old), { recursive: true, force: true });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(`ranges built ${st.key} (${mode}): ${RANGES.join(', ')}`);
  return { key: st.key, built: true, report };
}

// ------------------------------------------------------------------ checks (the self-test's)

/** Problems with a loaded range against its manifest: named cells, structures, colonists. [] when it is as built. */
export async function checkRange(h, m) {
  const problems = [];
  for (const [n, c] of Object.entries(m.cells)) if (!(await openCell(h, c))) problems.push(`cell ${n} (${c.x},${c.z}) is not open`);
  const cell = (c) => h.call('cell_info', c);
  for (const [n, s] of Object.entries(m.structures)) {
    if (s.kind === 'wall' || s.kind === 'sandbags') {
      for (const c of s.cells) if (!(await cell(c)).things.some((t) => t.def === s.def)) problems.push(`${n}: no ${s.def} at (${c.x},${c.z})`);
    } else {
      for (const c of rectCells(s.rect)) if ((await cell(c)).roof !== s.roof) problems.push(`${n}: no ${s.roof} at (${c.x},${c.z})`);
      if (s.kind === 'room') for (const c of s.walls) if (!(await cell(c)).things.some((t) => t.def === s.def)) problems.push(`${n}: no ${s.def} at (${c.x},${c.z})`);
      const ci = await cell(s.centre);
      if (!ci.standable || ci.things.some((t) => /^(Building|Mineable)$/.test(t.cls))) problems.push(`${n}: its centre (${s.centre.x},${s.centre.z}) is not a free cell`);
    }
  }
  for (const id of m.colonists) {
    const t = await h.thing(id);
    if (!t || t.spawned === false || t.pawn?.dead || t.pawn?.downed) problems.push(`colonist ${id} is not standing on the map`);
    // Each colonist stands on its manifest cell (drafted from its spawn on, so it never walks).
    const want = m.pawns.find((p) => p.id === id)?.cell;
    if (!want || t?.x !== want.x || t?.z !== want.z) problems.push(`colonist ${id} stands at (${t?.x},${t?.z}), not on its manifest cell ${want ? `(${want.x},${want.z})` : '(none recorded)'}`);
  }
  // Every colonist read from the game: as the manifest recorded it, and as required (recordProblems).
  if (JSON.stringify(m.pawns.map((p) => p.id)) !== JSON.stringify(m.colonists)) problems.push(`manifest pawns ${m.pawns.map((p) => p.id)} are not its colonists ${m.colonists}`);
  for (const want of m.pawns) {
    const got = await pawnRecord(h, want.id, want.role).catch((e) => ({ error: String(e.message) }));
    if (got.error) { problems.push(`colonist ${want.id}: ${got.error}`); continue; }
    problems.push(...recordProblems(got, m.gunners.findIndex((g) => g.id === want.id)));
    if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`colonist ${want.id} as loaded ${JSON.stringify(got)} differs from the manifest ${JSON.stringify(want)}`);
  }
  return problems;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// AMC things on the map. The def set must not be empty, or the check would pass on nothing.
async function amcThings(h) {
  const defs = new Set((await h.call('defs', { type: 'ThingDef', mod: AMC_PACKAGE, limit: 100000 })).defs.map((d) => d.defName));
  if (defs.size === 0) throw new SetupError(`defs of mod ${AMC_PACKAGE}: none found, so AMC things cannot be looked for`);
  const all = (await h.call('query_things', { class: '.', limit: 200000 })).things;
  return { defs: defs.size, things: all.filter((t) => defs.has(t.def)).map((t) => `${t.def}#${t.id}`) };
}

// The gunners' records without their ids (which differ between games): equal across modes.
const gunnerFields = (m) => m.pawns.filter((p) => p.role === 'gunner').map(({ id, ...rest }) => rest);

async function selfTest(mode, port, out) {
  const result = { selfTest: 'ranges', mode, pass: false, failures: [], medianLoadMs: {}, loadMs: {} };
  const fail = (msg) => result.failures.push(msg);
  const gen = await generate(mode, { force: true, port });
  result.key = gen.key;
  result.settle = gen.report;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `amc-ranges-test-${mode}-`));
  const savedata = path.join(work, 'savedata');
  try {
    await launchGame(mode, savedata, port);
    const h = client(port);
    for (const name of RANGES) {
      result.loadMs[name] = [];
      for (let i = 1; i <= 5; i++) {
        const cursor = await logCursor(h);
        const m = await loadRange(h, name, { mode });
        result.loadMs[name].push(m.load.ms);
        const logged = (await h.call('log', { since: cursor, level: 'warning', limit: 50 })).entries;
        if (logged.length) fail(`${name} load ${i}: ${logged.length} errors/warnings logged: ${logged.slice(0, 3).map((e) => e.text.split('\n')[0].slice(0, 200)).join(' | ')}`);
        if (m.load.paused !== true) fail(`${name} load ${i}: not paused on arrival`);
        for (const p of await checkRange(h, m)) fail(`${name} load ${i}: ${p}`);
        const expected = name === 'colony' ? 6 : 3;
        if (m.colonists.length !== expected) fail(`${name}: ${m.colonists.length} colonists in the manifest, not ${expected}`);
      }
      result.medianLoadMs[name] = median(result.loadMs[name]);
    }
    // 600 ticks on each range: still clean and as built.
    for (const name of RANGES) {
      const m = await loadRange(h, name, { mode });
      await h.call('tick', { n: 600 });
      const structureIds = [];
      for (const s of Object.values(m.structures)) {
        for (const c of [...(s.cells ?? []), ...(s.walls ?? [])]) structureIds.push(...(await h.call('cell_info', c)).things.filter((t) => t.def === s.def).map((t) => t.id));
      }
      const r = { x: m.origin.x, z: m.origin.z, w: m.size, h: m.size };
      // Colonists' own filth (a Filth_Trash in the SA colony range once, 2026-12-06) is not a range defect; rubble is.
      const s = await strays(h, r, { pawns: m.colonists, structureIds, colonistFilth: true });
      if (s.length) fail(`${name} after 600 ticks: ${s.length} stray things in the range: ${s.slice(0, 10).map((t) => `${t.def}@${t.x},${t.z}`).join(', ')}`);
      for (const p of await checkRange(h, m)) fail(`${name} after 600 ticks: ${p}`);
      const amc = await amcThings(h);
      result.amcDefsChecked = amc.defs;
      if (amc.things.length) fail(`${name}: AMC things on the map: ${amc.things.slice(0, 5).join(', ')}`);
      if (name === 'flat') {
        const p = await h.call('spawn_pawn', { faction: HOSTILE_FACTION, x: m.cells.centre.x, z: m.cells.centre.z + 20 });
        const def = (await h.call('read_object', { root: `thing:${p.id}`, path: 'Faction.def.defName' })).value;
        const hostile = (await h.thing(p.id))?.pawn?.hostileToPlayer;
        result.pirate = { faction: p.faction, def, hostile };
        if (def !== HOSTILE_FACTION || hostile !== true) fail(`spawn_pawn faction ${HOSTILE_FACTION}: def ${def}, hostileToPlayer ${hostile}`);
      }
    }
  } finally {
    await quitGame(savedata);
    fs.rmSync(work, { recursive: true, force: true });
  }
  // The other mode's ranges, when its cache is current: the gunners must be recorded alike.
  const other = mode === 'ce' ? 'standalone' : 'ce';
  if (cacheState(other).ready) {
    result.crossMode = { other, key: cacheState(other).key, ranges: [] };
    for (const name of RANGES) {
      const a = gunnerFields(cachedManifest(mode, name));
      const b = gunnerFields(cachedManifest(other, name));
      result.crossMode.ranges.push(name);
      if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${name}: gunners differ from the ${other} range: ${JSON.stringify(a)} against ${JSON.stringify(b)}`);
    }
  } else {
    result.crossMode = { other, skipped: `no current ${other} cache (key ${cacheState(other).key})` };
  }
  result.pass = result.failures.length === 0;
  const st = cacheState(mode);
  result.manifests = Object.fromEntries(RANGES.map((n) => [n, JSON.parse(fs.readFileSync(path.join(st.dir, `${n}.json`), 'utf8'))]));
  if (out) {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, `ranges-self-test.${mode}.json`), `${JSON.stringify(result, null, 2)}\n`);
  }
  const { manifests, ...line } = result;
  console.log(JSON.stringify(line));
  return result.pass;
}

async function main() {
  const args = parseArgs();
  const mode = String(args.mode || '');
  const port = Number(args.port || DEFAULT_PORT);
  try {
    if (!BACKEND[mode]) throw new SetupError(`--mode must be one of ${Object.keys(BACKEND).join(', ')}`);
    if (args['self-test']) process.exit((await selfTest(mode, port, args.out ? path.resolve(String(args.out)) : null)) ? 0 : 1);
    await generate(mode, { force: args.force === true, port });
    process.exit(0);
  } catch (e) {
    if (!(e instanceof SetupError || e instanceof CacheError)) throw e;
    console.log(JSON.stringify({ mode, setupError: String(e.message) }));
    process.exit(2);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
