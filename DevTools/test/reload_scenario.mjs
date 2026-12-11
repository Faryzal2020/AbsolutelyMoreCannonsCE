#!/usr/bin/env node
// Colonists reload turrets, checked in-game through RimTestHarness against an already running game of either mode
// (Combat Extended or AMC Standalone): the same cases describe CE's behaviour and the Standalone kernel's.
//
//   node DevTools/dualmode/reload_scenario.mjs --port=18620 --case=hauler-reloads
//
// Every case starts from a prepared range of the game's mode (ranges.mjs; standalone_fire.mjs attachedRange): `colony`
// for a case whose colonists work (hauling, loading), `flat` for the others (gizmos-present, hostile-gunner, unload).
// The case's colonists are the range's own (colonists(): its haulers, who accept Hauling priority 1, or its gunners,
// Shooting 10 first); every other range colonist is destroyed then (standalone_fire.mjs dropColonists), so the case's
// colonists are the only ones that can work, as when the case's spawned colonists replaced the quicktest's. A case
// with no colonist of its own (gizmos-present, hostile-gunner) leaves the range's colonists parked (drafted, at most
// 1500 ticks: well inside the game's 10000-tick auto-undraft, PARK_TICKS). The turret stands at WORK_SPOTS[0] and
// its ammo stacks 6 or 8 cells east of it; each cell is checked open, not searched
// for. Turrets belong to the player and start empty, as a player turret on a home map does; a hostile one belongs to
// the range's hostile faction (Pirate). "No new errors" means no error logged after the setup. The save-and-load cases
// save and load the case's own game, as before.
// One reload job brings at most what the pawn can carry (a human carries 75 of these 20 mm rounds; less when hurt), as
// in Combat Extended, so filling a 160-round magazine takes the hauler more than one trip.
//   hauler-reloads        unmanned Turret_U20mmFlak38_Base, a stack of 200 of its selected ammo 8 cells away, one
//                         hauler. Within 6000 ticks: `reload` telemetry events for the turret, magazine =
//                         min(200, magazine size), the stack shrank by that much, the hauler's job was a reload job (its
//                         def name contains "Reload"), the turret was seen reloading and is not at the end, no new errors.
//   gunner-reloads        manned Turret_20mmFlak38_Base (man_turret), empty magazine, a stack 6 cells away, no other
//                         colonist. Within 3000 ticks the gunner reloads it (a `reload` event, a full magazine) and mans
//                         it again (ManTurret job on the turret, standing on the cell it manned from before).
//   top-up                unmanned turret with half a magazine and a stack nearby: a hauler fills it (magazine full, the
//                         stack shrank by the missing rounds).
//   forbidden-ammo        the only stack is forbidden (its Forbid gizmo): no reload in 2000 ticks, no errors; allowed
//                         again, a hauler loads it within 6000 ticks.
//   interrupted-reload    as hauler-reloads, but the magazine starts partly filled (INTERRUPTED_START rounds of the
//                         selected ammo); when the turret is first seen reloading the hauler is downed (debug action
//                         "T: Damage Until Down" on the pawn): the turret stops reloading within 60 ticks, its magazine
//                         is as it was, no round was lost (magazine + every stack of the ammo on the map, the rounds the
//                         downed hauler dropped included, equals the magazine + the stack at the start), and a second
//                         hauler set to work then (the range's second, drafted until then: checked, it did no work
//                         before) loads it within 6000 ticks (nothing left reserved by the downed pawn's job).
//   save-load-mid-reload  as hauler-reloads; when the turret is first seen reloading the game is saved and loaded: the
//                         hauler is still on the reload job right after the load and the turret was still reloading
//                         when the game went on (flagKeptAcrossLoad: telemetry), the
//                         reload completes (more rounds, not
//                         reloading) and no error is logged during the save, the load or after. (Combat Extended fails
//                         this case: its reload driver throws while rebuilding its toils after the load.)
//   two-colonists         two haulers, one turret, one stack: the magazine fills; every `reload` event adds rounds
//                         (no load of nothing), never two at one tick, none more in the 600 ticks after it is full; the
//                         two haulers are never both on a reload job at once (the turret's reservation); no errors.
//   gunner-save-load      as gunner-reloads; when the turret is first seen reloading the game is saved and loaded: right
//                         after the load the gunner is on the reload job and the turret was still reloading; then the magazine
//                         fills, the gunner mans the turret again from the same cell, and no error is logged during the
//                         save, the load or after. (Combat Extended passes this case: the manned turret has an
//                         interaction cell, so its reload driver does not hit the error of save-load-mid-reload.)
//   hostile-gunner        a hostile manned Turret_20mmFlak38_Base (gunner of the turret's own faction), magazine emptied,
//                         a stack of its ammo 6 cells away: in 1500 ticks the gunner takes no reload job, the stack is
//                         untouched, the magazine stays empty, no errors. Pawns of other factions do not reload turrets
//                         in this phase. (Combat Extended fails this case: its non-player gunner reloads from the
//                         stack.)
// Ammo selection (Turret_U20mmSPzMarder_Base and its manned sibling take two types, A = HE and B = APDS; labels are
// AMC's, read from Common/Languages/English/Keyed/AMC_Keys.xml):
//   gizmos-present        (Standalone only) a player turret shows the magazine readout (gizmo type
//                         Gizmo_MagazineStatus) and the reload command (Command_ReloadTurret, AMC's label and
//                         description); a click on the command of the unmanned turret opens a menu with one entry per
//                         ammo category of its set, in set order; on Turret_600mmKarlGerat_indirect_Base, whose two HE
//                         types share a category, each type has its own entry (distinct labels) and choosing the second
//                         selects Ammo_600mmKarlGeratLeichte_HE; god mode adds the two dev commands (fill, empty) and
//                         they work; a hostile turret shows neither gizmo without dev mode and both with it; no errors.
//   switch-ammo           unmanned turret with 40 rounds of A, B selected (turret_select_ammo; in Standalone a second run
//                         selects through the command's menu), a stack of 50 B 8 cells away and a hauler: selecting
//                         changes only the selection; within 6000 ticks B is loaded, one stack of exactly 40 A lies
//                         within 2 cells of the turret, and no round was destroyed (A on the map = 40, B in the magazine
//                         + B on the map = 50); no errors.
//   switch-no-stock       as switch-ammo without any B on the map: after 2000 ticks the turret still holds its 40 A, B is
//                         selected, nothing was dropped, no reload job, no errors.
//   unload                (Standalone only) manned turret, full magazine of A: a click on the reload command (nothing to
//                         load, so it opens the menu) offers every category and "empty the magazine"; choosing it
//                         empties the magazine and drops all its rounds within 2 cells; no errors.
// Prints one JSON line {case, turret, backend, pass, attempts, details}; exit 0 pass, 1 fail, 2 setup error. Setup
// errors are retried by standalone_fire.mjs's withRetries. Each case is exported (CASES) for a gate script.

import { pathToFileURL } from 'node:url';
import { SetupError, attachedRange, client, dropColonists, newErrors, logCursor, openArea, spawnGunner, unpark, waitPlaying, withRetries, workSpot } from './standalone_fire.mjs';

const UNMANNED = 'Turret_U20mmFlak38_Base';
const MANNED = 'Turret_20mmFlak38_Base';
const STACK = 200;

const isReloadJob = (job) => /Reload/.test(job || '');

export async function pawnOf(h, id) {
  return (await h.thing(id))?.pawn ?? null;
}

export async function turretOf(h, id) {
  const t = await h.thing(id);
  return t?.turret ?? null;
}

/**
 * The case's colonists, taken from the range (manifest `m`) instead of spawned: its first `n` haulers (who accept
 * Hauling priority 1, set again here as the old spawned haulers' was), or with `gunner` its first `n` gunners (capable of
 * violence, Shooting 10 first; Hauling left as it is). They are undrafted; every other range colonist is destroyed
 * (dropColonists), so only the case's colonists can work, as when the case's spawned colonists replaced the quicktest's,
 * except the colonists of `held` (ids), which stay drafted for a later step of the case (interrupted-reload's second
 * hauler). Returns [{id}].
 */
export async function colonists(h, m, n, { gunner = false, held = [] } = {}) {
  const ids = gunner ? (m.gunners ?? []).map((g) => g.id) : (m.haulers ?? []);
  if (ids.length < n) throw new SetupError(`the ${m.name} range has ${ids.length} ${gunner ? 'gunners' : 'haulers'}, the case needs ${n}`);
  const pawns = ids.slice(0, n).map((id) => ({ id }));
  await dropColonists(h, m, [...pawns.map((p) => p.id), ...held]);
  for (const p of pawns) {
    if (!gunner) await h.call('work_priority', { pawnId: p.id, workType: 'Hauling', priority: 1 });
  }
  await unpark(h, pawns.map((p) => p.id));
  return pawns;
}

// A stack of `count` rounds of `ammoDef` on the cell `distance` cells east of the turret (open range ground east of
// WORK_SPOTS[0]); a cell that is not open is a setup error.
export async function stackNear(h, turret, ammoDef, distance, count = STACK) {
  const c = { x: turret.x + distance, z: turret.z };
  await openArea(h, c);
  const s = await h.call('spawn_thing', { defName: ammoDef, x: c.x, z: c.z, count });
  if (s.stackCount !== count) throw new SetupError(`ammo stack of ${count} spawned as ${s.stackCount}`);
  return s;
}

export async function stackCount(h, id) {
  const t = await h.thing(id);
  return t && t.spawned !== false && !t.destroyed ? t.stackCount : 0;
}

export async function reloadEvents(h, turretId) {
  return (await h.call('events', { type: 'reload', limit: 1000 })).events.filter((e) => e.id === turretId);
}

// The range `range` (colony: a case with colonists at work; flat: one without) of the game's mode, a turret of `def` for
// `faction` ('hostile': the range's hostile faction, Pirate) at WORK_SPOTS[0] (checked open), telemetry on. Returns
// {backend, turret, ammoDef, magSize, m (the range's manifest)}.
async function world(h, def, faction = 'player', range = 'colony') {
  const m = await attachedRange(h, range);
  const status = await h.call('status');
  const c = await workSpot(h, m);
  const t = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, faction: faction === 'hostile' ? m.hostileFaction : faction, power: true });
  const turret = { ...t, x: t.x ?? c.x, z: t.z ?? c.z };
  const tq = await turretOf(h, turret.id);
  if (!tq?.ammo) throw new SetupError(`${def} did not spawn as a turret with an ammo comp`);
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `reload_scenario-${Date.now()}` });
  return { backend: status.backend, turret, ammoDef: tq.ammo.selectedAmmo, magSize: tq.ammo.magSize, m };
}

/**
 * Ticks until `done(state)` or `limit` ticks, watching the turret and the pawns: in short steps while a pawn is on a
 * reload job (a reload's wait can be under 30 ticks), else in longer ones. `onReloading(state)` is called once, the
 * first time the turret is seen reloading; it returns true to stop watching there. `onStep(jobs)` gets the pawns'
 * current job def names after every step. Returns the state:
 * {ticked, jobs (job def names seen per pawn), reloadingSeen, turret (last turret block), stoppedEarly}.
 */
async function watch(h, turretId, pawnIds, limit, { done = () => false, onReloading = null, onStep = null } = {}) {
  const state = { ticked: 0, jobs: Object.fromEntries(pawnIds.map((id) => [id, []])), reloadingSeen: false, turret: null, stoppedEarly: false };
  let onReload = false;
  while (state.ticked < limit) {
    const step = onReload ? 3 : 20;
    await h.tick(step);
    state.ticked += step;
    state.turret = await turretOf(h, turretId);
    onReload = false;
    const jobsNow = [];
    for (const id of pawnIds) {
      const job = (await pawnOf(h, id))?.curJob ?? null;
      jobsNow.push(job);
      const seen = state.jobs[id];
      if (job && seen[seen.length - 1] !== job) seen.push(job);
      if (isReloadJob(job)) onReload = true;
    }
    if (onStep) onStep(jobsNow);
    if (state.turret?.isReloading && !state.reloadingSeen) {
      state.reloadingSeen = true;
      if (onReloading && (await onReloading(state))) { state.stoppedEarly = true; return state; }
    }
    if (done(state)) return state;
  }
  return state;
}

const full = (t) => !!t?.ammo && t.ammo.magCount === t.ammo.magSize;

export function result(caseName, turret, backend, checks, details) {
  return { case: caseName, turret, backend, pass: Object.values(checks).every(Boolean), details: { checks, ...details } };
}

export async function haulerReloads({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  const [hauler] = await colonists(h, w.m, 1);
  const stack = await stackNear(h, w.turret, w.ammoDef, 8);
  const cursor = await logCursor(h);
  const expected = Math.min(STACK, w.magSize);
  const s = await watch(h, w.turret.id, [hauler.id], 6000, { done: (st) => st.turret?.ammo?.magCount === expected && !st.turret.isReloading });
  await h.tick(30);
  const t = await turretOf(h, w.turret.id);
  const events = await reloadEvents(h, w.turret.id);
  const left = await stackCount(h, stack.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    reloadEvent: events.length >= 1,
    magazine: t?.ammo?.magCount === expected,
    stackShrank: left === STACK - expected,
    reloadJob: s.jobs[hauler.id].some(isReloadJob),
    reloadingSeen: s.reloadingSeen,
    notReloadingAtEnd: t?.isReloading === false,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('hauler-reloads', UNMANNED, w.backend, checks, { ticked: s.ticked, ammo: t?.ammo, stackLeft: left, jobs: s.jobs[hauler.id], reloads: events.length, errors: errors.slice(0, 5) });
}

export async function gunnerReloads({ port }) {
  const h = client(port);
  const w = await world(h, MANNED);
  // The gunner stands 3 cells south; the interaction cell of a north-facing manned AMC turret is one cell south.
  const [gunner] = await colonists(h, w.m, 1, { gunner: true });
  const m = await h.call('man_turret', { id: w.turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${MANNED}: ${JSON.stringify(m)}`);
  // Where the gunner mans the turret from (its interaction cell).
  const post = await h.thing(gunner.id);
  await h.call('turret_ammo', { id: w.turret.id, count: 0 });
  const stack = await stackNear(h, w.turret, w.ammoDef, 6);
  const cursor = await logCursor(h);
  const expected = Math.min(STACK, w.magSize);
  const s = await watch(h, w.turret.id, [gunner.id], 3000, {
    done: (st) => st.turret?.ammo?.magCount === expected && !st.turret.isReloading
      && st.jobs[gunner.id][st.jobs[gunner.id].length - 1] === 'ManTurret',
  });
  // Let the gunner walk back onto its cell.
  let p = null;
  for (let i = 0; i < 20; i++) {
    p = await h.thing(gunner.id);
    if (p?.pawn?.curJob === 'ManTurret' && p.x === post.x && p.z === post.z) break;
    await h.tick(30);
  }
  const t = await turretOf(h, w.turret.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    reloadEvent: events.length >= 1,
    loaded: t?.ammo?.magCount === expected,
    reloadJob: s.jobs[gunner.id].some(isReloadJob),
    reloadingSeen: s.reloadingSeen,
    mansAgain: p?.pawn?.curJob === 'ManTurret' && p?.pawn?.curJobTarget?.id === w.turret.id,
    onMannedCell: p?.x === post.x && p?.z === post.z,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('gunner-reloads', MANNED, w.backend, checks, {
    ticked: s.ticked, ammo: t?.ammo, stackLeft: await stackCount(h, stack.id), jobs: s.jobs[gunner.id],
    gunner: { x: p?.x, z: p?.z, job: p?.pawn?.curJob, target: p?.pawn?.curJobTarget?.id }, mannedFrom: { x: post.x, z: post.z },
    reloads: events.length, errors: errors.slice(0, 5),
  });
}

export async function topUp({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  const half = Math.floor(w.magSize / 2);
  await h.call('turret_ammo', { id: w.turret.id, count: half });
  const [hauler] = await colonists(h, w.m, 1);
  const stack = await stackNear(h, w.turret, w.ammoDef, 8);
  const cursor = await logCursor(h);
  const s = await watch(h, w.turret.id, [hauler.id], 6000, { done: (st) => full(st.turret) && !st.turret.isReloading });
  const t = await turretOf(h, w.turret.id);
  const left = await stackCount(h, stack.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    full: full(t),
    stackShrankByMissing: left === STACK - (w.magSize - half),
    reloadEvent: events.length >= 1,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('top-up', UNMANNED, w.backend, checks, { ticked: s.ticked, start: half, ammo: t?.ammo, stackLeft: left, jobs: s.jobs[hauler.id], errors: errors.slice(0, 5) });
}

// Forbids or allows a thing through its Forbid gizmo (vanilla's Command_Toggle labelled "Allow"); returns true when it
// is forbidden afterwards.
async function setForbidden(h, id, forbidden) {
  const isForbidden = async () => {
    const g = (await h.call('gizmos', { id })).gizmos.find((x) => x.label === 'Allow');
    if (!g) throw new SetupError(`thing ${id} has no Allow/Forbid gizmo`);
    return /^Forbidden/.test(g.desc);
  };
  if ((await isForbidden()) !== forbidden) await h.call('gizmo_click', { id, label: 'Allow' });
  const now = await isForbidden();
  if (now !== forbidden) throw new SetupError(`could not ${forbidden ? 'forbid' : 'allow'} thing ${id}`);
  return now;
}

export async function forbiddenAmmo({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  const [hauler] = await colonists(h, w.m, 1);
  const stack = await stackNear(h, w.turret, w.ammoDef, 8);
  await setForbidden(h, stack.id, true);
  const cursor = await logCursor(h);
  const forbiddenWatch = await watch(h, w.turret.id, [hauler.id], 2000);
  const tForbidden = await turretOf(h, w.turret.id);
  const eventsForbidden = (await reloadEvents(h, w.turret.id)).length;
  const errorsForbidden = await newErrors(h, cursor);
  await setForbidden(h, stack.id, false);
  const s = await watch(h, w.turret.id, [hauler.id], 6000, { done: (st) => st.turret?.ammo?.magCount > 0 && !st.turret.isReloading });
  const t = await turretOf(h, w.turret.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    noReloadWhileForbidden: eventsForbidden === 0 && tForbidden?.ammo?.magCount === 0 && !forbiddenWatch.jobs[hauler.id].some(isReloadJob),
    noErrorsWhileForbidden: errorsForbidden.length === 0,
    reloadAfterAllowed: events.length >= 1 && t?.ammo?.magCount > 0,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('forbidden-ammo', UNMANNED, w.backend, checks, {
    forbiddenJobs: forbiddenWatch.jobs[hauler.id], ticked: s.ticked, ammo: t?.ammo, jobs: s.jobs[hauler.id], errors: errors.slice(0, 5),
  });
}

// Rounds in the magazine at the start of interrupted-reload: a magazine lost by the interruption would show.
const INTERRUPTED_START = 30;

// Rounds of `ammoDef` in the turret's magazine plus every spawned stack of it on the map (a downed pawn drops what it
// carries, so carried rounds are on the map once the pawn is down).
async function roundsOf(h, turretId, ammoDef) {
  const t = await turretOf(h, turretId);
  const mag = t?.ammo?.currentAmmo === ammoDef ? t.ammo.magCount : 0;
  return { mag, onMap: sum(await stacksOf(h, ammoDef)) };
}

export async function interruptedReload({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: w.ammoDef, count: INTERRUPTED_START });
  // The range's second hauler is kept, drafted, for the second part; the other colonists are destroyed.
  const [first] = await colonists(h, w.m, 1, { held: w.m.haulers.slice(1, 2) });
  await stackNear(h, w.turret, w.ammoDef, 8);
  const start = await roundsOf(h, w.turret.id, w.ammoDef);
  if (start.mag !== INTERRUPTED_START || start.onMap !== STACK) throw new SetupError(`start state: ${JSON.stringify(start)}, expected ${INTERRUPTED_START} loaded and ${STACK} on the map`);
  const cursor = await logCursor(h);
  let magBefore = null;
  let downErr = null;
  const s = await watch(h, w.turret.id, [first.id], 6000, {
    onReloading: async (st) => {
      magBefore = st.turret.ammo.magCount;
      downErr = await h.call('debug_action', { path: 'Actions\\T: Damage Until Down', pawnId: first.id }).then(() => null, (e) => String(e.message || e));
      return true;
    },
  });
  if (!s.reloadingSeen) {
    const errors = await newErrors(h, cursor);
    return result('interrupted-reload', UNMANNED, w.backend, { reloadingSeen: false }, { ticked: s.ticked, jobs: s.jobs[first.id], errors: errors.slice(0, 5) });
  }
  if (downErr) throw new SetupError(`could not down the hauler: ${downErr}`);
  const downed = (await pawnOf(h, first.id))?.downed === true;
  // The flag clears within 60 ticks of the interruption.
  let clearedAfter = null;
  for (let t = 0; t <= 60; t += 5) {
    const tq = await turretOf(h, w.turret.id);
    if (tq && !tq.isReloading) { clearedAfter = t; break; }
    await h.tick(5);
  }
  const atClear = await turretOf(h, w.turret.id);
  const roundsAtClear = await roundsOf(h, w.turret.id, w.ammoDef);
  const eventsBefore = (await reloadEvents(h, w.turret.id)).length;
  // A second hauler, the range's second (drafted until now), finishes the job.
  const second = await secondHauler(h, w.m);
  const s2 = await watch(h, w.turret.id, [second.id], 6000, { done: (st) => st.turret?.ammo?.magCount > magBefore && !st.turret.isReloading });
  const t = await turretOf(h, w.turret.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    downed,
    reloadingCleared: clearedAfter !== null,
    magazineUnchanged: atClear?.ammo?.magCount === magBefore && magBefore === INTERRUPTED_START && eventsBefore === 0,
    noRoundLost: roundsAtClear.mag + roundsAtClear.onMap === start.mag + start.onMap,
    secondHeldUntilNeeded: second.wasDrafted,
    secondLoads: events.length >= 1 && t?.ammo?.magCount > magBefore && s2.jobs[second.id].some(isReloadJob),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('interrupted-reload', UNMANNED, w.backend, checks, {
    magBefore, clearedAfter, atClear: atClear?.ammo, rounds: { start, atClear: roundsAtClear }, ammo: t?.ammo, firstJobs: s.jobs[first.id], secondJobs: s2.jobs[second.id], ticked2: s2.ticked, errors: errors.slice(0, 5),
  });
}

// The colony range's second hauler (held drafted by colonists() until now), set to work (Hauling priority 1,
// undrafted). Returns {id, wasDrafted}: whether it was still drafted, i.e. did no work before this step.
async function secondHauler(h, m) {
  const id = m.haulers?.[1];
  if (id === undefined) throw new SetupError(`the ${m.name} range has no second hauler`);
  const wasDrafted = (await h.thing(id))?.pawn?.drafted === true;
  await h.call('work_priority', { pawnId: id, workType: 'Hauling', priority: 1 });
  await unpark(h, [id]);
  return { id, wasDrafted };
}

export async function saveLoadMidReload({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  const [hauler] = await colonists(h, w.m, 1);
  await stackNear(h, w.turret, w.ammoDef, 8);
  const cursor = await logCursor(h);
  let saveCursor = null;
  let saved = null;
  let ticks = null;
  let tcursor = null;
  const s = await watch(h, w.turret.id, [hauler.id], 6000, {
    onReloading: async (st) => {
      saved = { mag: st.turret.ammo.magCount, tick: (await h.call('status')).ticksGame };
      saveCursor = await logCursor(h);
      tcursor = await telemetryCursor(h);
      ticks = await saveAndLoad(h);
      return true;
    },
  });
  if (!s.reloadingSeen) {
    const errors = await newErrors(h, cursor);
    return result('save-load-mid-reload', UNMANNED, w.backend, { reloadingSeen: false }, { ticked: s.ticked, jobs: s.jobs[hauler.id], errors: errors.slice(0, 5) });
  }
  const afterLoad = await turretOf(h, w.turret.id);
  const pawnAfterLoad = await pawnOf(h, hauler.id);
  if (ticks) ticks.lookTick = (await h.call('status')).ticksGame;
  const s2 = await watch(h, w.turret.id, [hauler.id], 3000, { done: (st) => st.turret?.ammo?.magCount > saved.mag && !st.turret.isReloading });
  await h.tick(30);
  const t = await turretOf(h, w.turret.id);
  const events = (await reloadEvents(h, w.turret.id)).filter((e) => e.tick >= saved.tick);
  const flag = await flagKeptAcrossLoad(h, w.turret.id, tcursor);
  const errors = await newErrors(h, saveCursor);
  const checks = {
    loadedGame: !!afterLoad,
    jobResumed: resumed(pawnAfterLoad?.curJob, flag, ticks),
    reloadingAfterLoad: flag.kept,
    completesAfterLoad: t?.ammo?.magCount > saved.mag && t?.isReloading === false && events.length >= 1,
    noErrorsOnSaveLoad: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('save-load-mid-reload', UNMANNED, w.backend, checks, {
    saved, ticks, flag, afterLoad: { ammo: afterLoad?.ammo, isReloading: afterLoad?.isReloading, job: pawnAfterLoad?.curJob }, ammo: t?.ammo, jobsAfterLoad: s2.jobs[hauler.id], ticked2: s2.ticked, errors: errors.slice(0, 5),
  });
}

// Saves the game, loads that save and pauses it as soon as it is playing. A loaded game is not paused, and a short
// reload (the 20 mm guns' take under 2 s) could finish before a slower check looked: the status is polled every 25 ms.
// Returns {savedTick, loadedTick} (the game tick at the save and once paused after the load).
export async function saveAndLoad(h) {
  const name = `reload_scenario_${Date.now()}`;
  const savedTick = (await h.call('status')).ticksGame;
  await h.call('save_game', { name });
  await h.call('load_save', { name });
  for (let i = 0; i < 4800; i++) {
    await new Promise((r) => setTimeout(r, 25));
    try {
      const st = await h.call('status', {}, 5000);
      if (st.programState === 'Playing' && !st.anyLongEvent) {
        await h.call('pause');
        return { savedTick, loadedTick: (await h.call('status')).ticksGame };
      }
    } catch { /* scene switching */ }
  }
  await waitPlaying(h); // throws the usual setup error
  return { savedTick, loadedTick: null };
}

// Where the telemetry stands before a save: the last turret sample row and the last event.
export async function telemetryCursor(h) {
  const q = async (sql) => (await h.call('telemetry_sql', { sql })).rows[0].r;
  return { sample: await q('SELECT COALESCE(MAX(rowid), 0) AS r FROM turret_samples'), event: await q('SELECT COALESCE(MAX(seq), 0) AS r FROM events') };
}

/**
 * Whether the turret was still reloading when the loaded game went on. The game is not paused by a load, so a short
 * reload may be over before a query can look; the telemetry (open across the load) records the turret's reloading flag
 * (8) on every change and a `reload` event per load. The flag was kept when the first sample after the save that shows
 * it cleared comes with the first load after the save (same tick), not before it, as it would if the load had dropped it.
 */
async function flagKeptAcrossLoad(h, turretId, cursor) {
  await new Promise((r) => setTimeout(r, 500)); // the telemetry writer drains every 200 ms
  const rows = (await h.call('telemetry_sql', { sql: `SELECT tick, flags FROM turret_samples WHERE id = ${turretId} AND rowid > ${cursor.sample} ORDER BY rowid` })).rows;
  const cleared = rows.find((r) => !(r.flags & 8)) ?? null;
  const load = (await h.call('events', { since: cursor.event, type: 'reload', limit: 100 })).events.find((e) => e.id === turretId) ?? null;
  return { kept: !!cleared && !!load && cleared.tick === load.tick, clearedTick: cleared?.tick ?? null, loadTick: load?.tick ?? null };
}

// The pawn's reload job went on after the load: it is on a reload job at the first look, or the turret had already
// been loaded by then with the flag kept (flagKeptAcrossLoad) — only the resumed job's wait ends in a load that soon; a
// new job would first walk to the ammo and back. "By then" is the game tick read right after the first look
// (ticks.lookTick, the game paused), not saveAndLoad's loadedTick: the pause can land one tick after that reading, and
// a reload that ended on that tick (load at 620, loadedTick 619, the pawn already off the job at the look) failed the
// check in a gate run (docs/TODO.md 98).
const resumed = (jobAtFirstLook, flag, ticks) =>
  isReloadJob(jobAtFirstLook)
  || (flag.kept && ticks?.loadedTick != null && flag.loadTick !== null && flag.loadTick <= (ticks.lookTick ?? ticks.loadedTick));

// The gunner manning a turret: on the ManTurret job aimed at it and standing on `cell` (where it manned it from).
const isManning = (p, turretId, cell) => p?.pawn?.curJob === 'ManTurret' && p?.pawn?.curJobTarget?.id === turretId && p.x === cell.x && p.z === cell.z;

// A manned turret of `faction` with an empty magazine, its gunner (a colonist of that faction, given the ManTurret job
// by man_turret) and a stack of its selected ammo 6 cells away. For the player (colony range), the gunner is the range's
// first gunner and the other colonists are destroyed; a hostile turret (flat range, its colonists drafted) gets a gunner
// of its own faction from spawnGunner. Returns {w, gunner, post (the cell it mans from), stack}.
async function mannedEmpty(h, faction) {
  const w = await world(h, MANNED, faction, faction === 'player' ? 'colony' : 'flat');
  let gunnerId;
  if (faction === 'player') {
    const [g] = await colonists(h, w.m, 1, { gunner: true });
    gunnerId = g.id;
  } else {
    // The turret's own faction by name: each 'hostile' request may pick another hostile faction.
    const p = await spawnGunner(h, { x: w.turret.x, z: w.turret.z - 3 }, w.turret.faction);
    if (p.faction !== w.turret.faction) throw new SetupError(`gunner spawned for ${p.faction}, turret is ${w.turret.faction}`);
    gunnerId = p.id;
  }
  const m = await h.call('man_turret', { id: w.turret.id, pawnId: gunnerId, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${MANNED}: ${JSON.stringify(m)}`);
  const post = await h.thing(gunnerId);
  await h.call('turret_ammo', { id: w.turret.id, count: 0 });
  const stack = await stackNear(h, w.turret, w.ammoDef, 6);
  return { w, gunner: { id: gunnerId }, post: { x: post.x, z: post.z }, stack };
}

export async function gunnerSaveLoad({ port }) {
  const h = client(port);
  const { w, gunner, post } = await mannedEmpty(h, 'player');
  const cursor = await logCursor(h);
  let saveCursor = null;
  let ticks = null;
  let tcursor = null;
  const s = await watch(h, w.turret.id, [gunner.id], 3000, {
    onReloading: async () => {
      saveCursor = await logCursor(h);
      tcursor = await telemetryCursor(h);
      ticks = await saveAndLoad(h);
      return true;
    },
  });
  if (!s.reloadingSeen) {
    const errors = await newErrors(h, cursor);
    return result('gunner-save-load', MANNED, w.backend, { reloadingSeen: false }, { ticked: s.ticked, jobs: s.jobs[gunner.id], errors: errors.slice(0, 5) });
  }
  const afterLoad = await turretOf(h, w.turret.id);
  const jobAfterLoad = (await pawnOf(h, gunner.id))?.curJob ?? null;
  if (ticks) ticks.lookTick = (await h.call('status')).ticksGame;
  const expected = Math.min(STACK, w.magSize);
  const s2 = await watch(h, w.turret.id, [gunner.id], 3000, {
    done: (st) => st.turret?.ammo?.magCount === expected && !st.turret.isReloading && st.jobs[gunner.id][st.jobs[gunner.id].length - 1] === 'ManTurret',
  });
  let p = null;
  for (let i = 0; i < 20; i++) {
    p = await h.thing(gunner.id);
    if (isManning(p, w.turret.id, post)) break;
    await h.tick(30);
  }
  const t = await turretOf(h, w.turret.id);
  const flag = await flagKeptAcrossLoad(h, w.turret.id, tcursor);
  const errors = await newErrors(h, saveCursor);
  const checks = {
    jobResumed: resumed(jobAfterLoad, flag, ticks),
    reloadingAfterLoad: flag.kept,
    completesAfterLoad: t?.ammo?.magCount === expected && t?.isReloading === false,
    mansAgain: isManning(p, w.turret.id, post),
    noErrorsOnSaveLoad: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('gunner-save-load', MANNED, w.backend, checks, {
    ticks, flag, afterLoad: { ammo: afterLoad?.ammo, isReloading: afterLoad?.isReloading, job: jobAfterLoad }, ammo: t?.ammo, jobsAfterLoad: s2.jobs[gunner.id],
    gunner: { x: p?.x, z: p?.z, job: p?.pawn?.curJob, target: p?.pawn?.curJobTarget?.id }, mannedFrom: post, ticked2: s2.ticked, errors: errors.slice(0, 5),
  });
}

export async function hostileGunner({ port }) {
  const h = client(port);
  const { w, gunner, stack } = await mannedEmpty(h, 'hostile');
  const cursor = await logCursor(h);
  const s = await watch(h, w.turret.id, [gunner.id], 1500);
  const t = await turretOf(h, w.turret.id);
  const left = await stackCount(h, stack.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    mannedAtStart: s.jobs[gunner.id][0] === 'ManTurret',
    noReloadJob: !s.jobs[gunner.id].some(isReloadJob),
    stackUntouched: left === STACK,
    magazineEmpty: t?.ammo?.magCount === 0,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('hostile-gunner', MANNED, w.backend, checks, { jobs: s.jobs[gunner.id], ammo: t?.ammo, stackLeft: left, errors: errors.slice(0, 5) });
}

export async function twoColonists({ port }) {
  const h = client(port);
  const w = await world(h, UNMANNED);
  const pawns = await colonists(h, w.m, 2);
  await stackNear(h, w.turret, w.ammoDef, 8);
  const cursor = await logCursor(h);
  const ids = pawns.map((p) => p.id);
  let together = 0;
  const s = await watch(h, w.turret.id, ids, 6000, {
    done: (st) => full(st.turret) && !st.turret.isReloading,
    onStep: (jobsNow) => { if (jobsNow.filter(isReloadJob).length > 1) together++; },
  });
  const fullAt = (await h.call('status')).ticksGame;
  await h.tick(600);
  const t = await turretOf(h, w.turret.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    full: full(t),
    everyLoadAddsRounds: events.length >= 1 && events.every((e, i) => e.f1 > (i === 0 ? 0 : events[i - 1].f1)),
    neverTwoLoadsAtOnce: new Set(events.map((e) => e.tick)).size === events.length,
    noLoadAfterFull: events.every((e) => e.tick <= fullAt),
    oneReloaderAtATime: together === 0,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('two-colonists', UNMANNED, w.backend, checks, { ticked: s.ticked, together, ammo: t?.ammo, reloads: events.map((e) => ({ tick: e.tick, f1: e.f1 })), jobs: s.jobs, errors: errors.slice(0, 5) });
}

// ---- Ammo selection and magazine status (two ammo types: the 20x139mm guns take HE and APDS) ----

const SWITCH_UNMANNED = 'Turret_U20mmSPzMarder_Base';
const SWITCH_MANNED = 'Turret_20mmSPzMarder_Base';
// A set whose two HE types share one category (each is listed as its own menu entry).
const SHARED_CATEGORY_TURRET = 'Turret_600mmKarlGerat_indirect_Base';
const SHARED_CATEGORY_SECOND = 'Ammo_600mmKarlGeratLeichte_HE';
// Rounds of type A in the magazine before a switch (less than a full magazine and than one stack).
const SWITCH_ROUNDS = 40;
// Rounds of type B on the map: fewer than one colonist carries, so one trip brings them all and the count is exact.
const SWITCH_B_STACK = 50;
// Gizmo type names of the kernel's magazine readout and reload command (the harness reports gizmo types by class name).
const STATUS_GIZMO = 'Gizmo_MagazineStatus';
const RELOAD_COMMAND = 'Command_ReloadTurret';

// English text of AMC's translation keys, read from AMC_Keys.xml (labels are asserted through their keys).
let keyTexts = null;
export async function keyText(key) {
  if (!keyTexts) {
    const { readFile } = await import('node:fs/promises');
    const xml = await readFile(new URL('../../Common/Languages/English/Keyed/AMC_Keys.xml', import.meta.url), 'utf8');
    keyTexts = Object.fromEntries([...xml.matchAll(/<(AMC_[A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g)].map((m) => [m[1], m[2]]));
  }
  if (!(key in keyTexts)) throw new SetupError(`AMC_Keys.xml has no key ${key}`);
  return keyTexts[key];
}

export const defOf = (ref) => String(ref).split(':').pop();
const capFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// The ammo of a turret's set in set order, each with its category's LabelCap and its own LabelCap:
// [{ammo, ammoLabel, category, categoryLabel}].
async function ammoTypesOf(h, turretId) {
  const set = (await turretOf(h, turretId))?.ammo?.ammoSet;
  if (!set) throw new SetupError(`turret ${turretId} has no ammo set`);
  const dump = await h.call('def_dump', { defName: defOf(set), type: 'AmmoSetDef', depth: 3 });
  const out = [];
  for (const link of dump.tree.ammoTypes ?? []) {
    const ammo = defOf(link.ammo);
    const tree = (await h.call('def_dump', { defName: ammo, type: 'ThingDef', depth: 1 })).tree;
    const cls = tree.ammoClass;
    const cat = cls ? (await h.call('def_dump', { defName: defOf(cls), type: 'AmmoCategoryDef', depth: 1 })).tree : null;
    out.push({ ammo, ammoLabel: capFirst(tree.label), category: cat?.defName ?? null, categoryLabel: cat ? capFirst(cat.label) : null });
  }
  return out;
}

// The menu the reload command shows, in set order: one entry per ammo category of the set; a category holding several
// types of the set lists each type ("<category> - <ammo>", AMC_Standalone_AmmoMenuTypeEntry). Returns [{ammo, label}]
// (ammo: the type the entry selects; for a one-type category, its type).
async function menuEntries(types) {
  const format = await keyText('AMC_Standalone_AmmoMenuTypeEntry');
  const seen = new Set();
  const out = [];
  for (const t of types) {
    const shared = t.category && types.filter((o) => o.category === t.category).length > 1;
    const key = shared || !t.category ? t.ammo : t.category;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = !t.category ? t.ammoLabel : shared ? format.replace('{0}', t.categoryLabel).replace('{1}', t.ammoLabel) : t.categoryLabel;
    out.push({ ammo: t.ammo, label });
  }
  return out;
}
const categoryEntries = async (types) => (await menuEntries(types)).map((e) => e.label);

// Item stacks of `ammoDef` on the map (spawned): [{id, x, z, count}].
export async function stacksOf(h, ammoDef) {
  const r = await h.call('query_things', { defName: ammoDef, limit: 200 });
  return r.things.filter((t) => t.spawned !== false && !t.destroyed).map((t) => ({ id: t.id, x: t.x, z: t.z, count: t.stackCount }));
}
export const near = (s, at, radius) => Math.max(Math.abs(s.x - at.x), Math.abs(s.z - at.z)) <= radius;
export const sum = (stacks) => stacks.reduce((n, s) => n + s.count, 0);

export async function closeMenus(h) {
  await h.call('windows', { close: 'all' }).catch(() => {});
}

// Fresh game, a turret of `def` whose magazine holds `rounds` of its first ammo type (A); B is its second type.
async function twoTypeWorld(h, def, rounds = SWITCH_ROUNDS) {
  const w = await world(h, def);
  const types = await ammoTypesOf(h, w.turret.id);
  if (types.length < 2) throw new SetupError(`${def} has fewer than two ammo types: ${JSON.stringify(types)}`);
  const [a, b] = types;
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: a.ammo, count: rounds });
  const t = await turretOf(h, w.turret.id);
  if (t?.ammo?.currentAmmo !== a.ammo || t.ammo.magCount !== rounds) throw new SetupError(`could not load ${rounds} of ${a.ammo}: ${JSON.stringify(t?.ammo)}`);
  return { ...w, types, a, b };
}

// Selects `ammo` on the turret through its reload command: left click (the turret is not manned, so it opens the menu)
// then the menu entry that selects the ammo. Returns {menu (the option labels), entry, chosen}; a menu without the
// entry is a product failure (chosen false), not a setup error.
async function selectThroughMenu(h, turretId, ammo, types) {
  const label = await keyText('AMC_Standalone_ReloadLabel');
  const click = await h.call('gizmo_click', { id: turretId, label });
  const entry = (await menuEntries(types)).find((e) => e.ammo === ammo)?.label;
  const chosen = !!entry && click.floatMenu?.includes(entry) === true;
  if (chosen) await h.call('choose_option', { label: entry });
  await closeMenus(h);
  return { menu: click.floatMenu ?? null, entry, chosen };
}

export async function gizmosPresent({ port }) {
  const h = client(port);
  const w = await world(h, SWITCH_UNMANNED, 'player', 'flat');
  const types = await ammoTypesOf(h, w.turret.id);
  const reloadLabel = await keyText('AMC_Standalone_ReloadLabel');
  const reloadDesc = await keyText('AMC_Standalone_ReloadDesc');
  const cursor = await logCursor(h);
  const g = (await h.call('gizmos', { id: w.turret.id })).gizmos;
  const reload = g.find((x) => x.type === RELOAD_COMMAND);
  // Without the command there is nothing to click: the checks below fail instead.
  const click = reload ? await h.call('gizmo_click', { id: w.turret.id, label: reloadLabel }) : {};
  await closeMenus(h);
  const expectedMenu = await categoryEntries(types);
  // God mode adds the two dev commands; "fill" loads a full magazine of the selected ammo. God mode is a global
  // setting that outlives the game: it is switched off again whatever happens.
  const fillLabel = await keyText('AMC_Standalone_DevFillMagazine');
  const emptyLabel = await keyText('AMC_Standalone_DevEmptyMagazine');
  let gGod;
  let filled;
  let emptied;
  await h.call('set_debug', { field: 'godMode', value: true });
  try {
    gGod = (await h.call('gizmos', { id: w.turret.id })).gizmos;
    const devClick = (label) => (gGod.some((x) => x.label === label) ? h.call('gizmo_click', { id: w.turret.id, label }) : null);
    await devClick(fillLabel);
    filled = await turretOf(h, w.turret.id);
    await devClick(emptyLabel);
    emptied = await turretOf(h, w.turret.id);
  } finally {
    await h.call('set_debug', { field: 'godMode', value: false });
  }
  const gNoGod = (await h.call('gizmos', { id: w.turret.id })).gizmos;
  // A hostile turret: no ammo gizmos without dev mode, both with it.
  const c = await workSpot(h, w.m, 1);
  const hostile = await h.call('spawn_thing', { defName: SWITCH_UNMANNED, x: c.x, z: c.z, faction: w.m.hostileFaction, power: true });
  await h.call('dev_mode', { on: false });
  let gHostile;
  let gHostileDev;
  try {
    gHostile = (await h.call('gizmos', { id: hostile.id })).gizmos;
  } finally {
    await h.call('dev_mode', { on: true });
  }
  gHostileDev = (await h.call('gizmos', { id: hostile.id })).gizmos;
  // A set with two types of one category: every type has its own entry, and the second can be chosen.
  const kc = await workSpot(h, w.m, 2);
  const karl = await h.call('spawn_thing', { defName: SHARED_CATEGORY_TURRET, x: kc.x, z: kc.z, faction: 'player', power: true });
  const karlTypes = await ammoTypesOf(h, karl.id);
  const karlExpected = await menuEntries(karlTypes);
  const karlSelect = await selectThroughMenu(h, karl.id, SHARED_CATEGORY_SECOND, karlTypes);
  const karlAfter = await turretOf(h, karl.id);
  const errors = await newErrors(h, cursor);
  const has = (list, type) => list.some((x) => x.type === type);
  const checks = {
    statusReadout: has(g, STATUS_GIZMO),
    reloadCommand: reload?.label === reloadLabel && reload?.desc === reloadDesc,
    menuPerCategory: JSON.stringify(click.floatMenu ?? null) === JSON.stringify(expectedMenu) && expectedMenu.length === new Set(types.map((t) => t.category)).size,
    sharedCategoryPerType: JSON.stringify(karlSelect.menu) === JSON.stringify(karlExpected.map((e) => e.label))
      && karlExpected.length === karlTypes.length && new Set(karlExpected.map((e) => e.label)).size === karlTypes.length,
    sharedCategorySecondChosen: karlSelect.chosen && karlAfter?.ammo?.selectedAmmo === SHARED_CATEGORY_SECOND,
    godModeCommands: gGod.some((x) => x.label === fillLabel) && gGod.some((x) => x.label === emptyLabel)
      && !gNoGod.some((x) => x.label === fillLabel || x.label === emptyLabel),
    devFillEmpty: filled?.ammo?.magCount === filled?.ammo?.magSize && emptied?.ammo?.magCount === 0,
    hostileHidden: !has(gHostile, STATUS_GIZMO) && !has(gHostile, RELOAD_COMMAND),
    hostileDevMode: has(gHostileDev, STATUS_GIZMO) && has(gHostileDev, RELOAD_COMMAND),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('gizmos-present', SWITCH_UNMANNED, w.backend, checks, {
    gizmos: g.map((x) => `${x.type}:${x.label}`), menu: click.floatMenu ?? null, expectedMenu, types,
    hostileGizmos: gHostile.map((x) => x.type), karlMenu: karlSelect.menu, karlExpected, karlSelected: karlAfter?.ammo?.selectedAmmo, filled: filled?.ammo, emptied: emptied?.ammo, errors: errors.slice(0, 5),
  });
}

// One run of switch-ammo: `how` is 'command' (turret_select_ammo) or 'menu' (the reload command's menu).
async function switchAmmoOnce(h, how) {
  const w = await twoTypeWorld(h, SWITCH_UNMANNED);
  const { a, b } = w;
  const [hauler] = await colonists(h, w.m, 1);
  const stack = await stackNear(h, w.turret, b.ammo, 8, SWITCH_B_STACK);
  const cursor = await logCursor(h);
  let menu = null;
  if (how === 'menu') menu = await selectThroughMenu(h, w.turret.id, b.ammo, w.types);
  else await h.call('turret_select_ammo', { id: w.turret.id, ammoDef: b.ammo });
  const menuEntryChosen = menu === null || menu.chosen;
  const selected = await turretOf(h, w.turret.id);
  const s = await watch(h, w.turret.id, [hauler.id], 6000, {
    done: (st) => st.turret?.ammo?.currentAmmo === b.ammo && st.turret.ammo.magCount > 0 && !st.turret.isReloading,
  });
  const t = await turretOf(h, w.turret.id);
  const aStacks = await stacksOf(h, a.ammo);
  const bStacks = await stacksOf(h, b.ammo);
  const errors = await newErrors(h, cursor);
  const checks = {
    ...(menu ? { menuEntryChosen } : {}),
    selectionOnly: selected?.ammo?.selectedAmmo === b.ammo && selected.ammo.currentAmmo === a.ammo && selected.ammo.magCount === SWITCH_ROUNDS,
    loadedB: t?.ammo?.currentAmmo === b.ammo && t.ammo.magCount > 0,
    oldRoundsDropped: aStacks.length === 1 && aStacks[0].count === SWITCH_ROUNDS && near(aStacks[0], w.turret, 2),
    noRoundsDestroyed: sum(aStacks) === SWITCH_ROUNDS && t?.ammo?.magCount + sum(bStacks) === SWITCH_B_STACK,
    noErrors: errors.length === 0,
  };
  return {
    backend: w.backend, checks,
    details: { how, a: a.ammo, b: b.ammo, menu, ticked: s.ticked, ammo: t?.ammo, aStacks, bStacks, stack: stack.id, jobs: s.jobs[hauler.id], errors: errors.slice(0, 5) },
  };
}

export async function switchAmmo({ port }) {
  const h = client(port);
  const runs = [await switchAmmoOnce(h, 'command')];
  // The player's own controls exist in Standalone mode only (CE's are CE's): a second run selects through the menu.
  if (runs[0].backend !== 'CE') runs.push(await switchAmmoOnce(h, 'menu'));
  const checks = Object.fromEntries(runs.flatMap((r) => Object.entries(r.checks).map(([k, v]) => [`${r.details.how}.${k}`, v])));
  await h.call('telemetry_stop').catch(() => {});
  return result('switch-ammo', SWITCH_UNMANNED, runs[0].backend, checks, { runs: runs.map((r) => r.details) });
}

export async function switchNoStock({ port }) {
  const h = client(port);
  const w = await twoTypeWorld(h, SWITCH_UNMANNED);
  const { a, b } = w;
  const [hauler] = await colonists(h, w.m, 1);
  const cursor = await logCursor(h);
  await h.call('turret_select_ammo', { id: w.turret.id, ammoDef: b.ammo });
  const s = await watch(h, w.turret.id, [hauler.id], 2000);
  const t = await turretOf(h, w.turret.id);
  const aStacks = await stacksOf(h, a.ammo);
  const errors = await newErrors(h, cursor);
  const checks = {
    keepsOldRounds: t?.ammo?.currentAmmo === a.ammo && t.ammo.magCount === SWITCH_ROUNDS,
    selectedB: t?.ammo?.selectedAmmo === b.ammo,
    nothingDropped: aStacks.length === 0,
    noReloadJob: !s.jobs[hauler.id].some(isReloadJob),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('switch-no-stock', SWITCH_UNMANNED, w.backend, checks, { a: a.ammo, b: b.ammo, ammo: t?.ammo, aStacks, jobs: s.jobs[hauler.id], errors: errors.slice(0, 5) });
}

// A manned turret with a full magazine of A: its gunner has nothing to load, so a click on the reload command opens
// the menu, which (manned, holding rounds) offers to empty the magazine. Standalone only (AMC's controls).
export async function unload({ port }) {
  const h = client(port);
  const w = await world(h, SWITCH_MANNED, 'player', 'flat');
  const types = await ammoTypesOf(h, w.turret.id);
  const a = types[0];
  const [gunner] = await colonists(h, w.m, 1, { gunner: true });
  const m = await h.call('man_turret', { id: w.turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  if (!m.manned) throw new SetupError(`man_turret did not man ${SWITCH_MANNED}: ${JSON.stringify(m)}`);
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: a.ammo, count: w.magSize });
  const reloadLabel = await keyText('AMC_Standalone_ReloadLabel');
  const unloadLabel = await keyText('AMC_Standalone_UnloadMagazine');
  const cursor = await logCursor(h);
  const click = await h.call('gizmo_click', { id: w.turret.id, label: reloadLabel });
  const offered = click.floatMenu?.includes(unloadLabel) === true;
  if (offered) await h.call('choose_option', { label: unloadLabel });
  await closeMenus(h);
  const t = await turretOf(h, w.turret.id);
  const aStacks = await stacksOf(h, a.ammo);
  const errors = await newErrors(h, cursor);
  const checks = {
    menuOffersUnload: offered && (await categoryEntries(types)).every((e) => click.floatMenu.includes(e)),
    emptied: t?.ammo?.magCount === 0,
    stackDropped: sum(aStacks) === w.magSize && aStacks.every((s) => near(s, w.turret, 2)),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('unload', SWITCH_MANNED, w.backend, checks, { menu: click.floatMenu ?? null, ammo: t?.ammo, aStacks, magSize: w.magSize, errors: errors.slice(0, 5) });
}

export const CASES = {
  'hauler-reloads': haulerReloads,
  'gunner-reloads': gunnerReloads,
  'top-up': topUp,
  'forbidden-ammo': forbiddenAmmo,
  'interrupted-reload': interruptedReload,
  'save-load-mid-reload': saveLoadMidReload,
  'two-colonists': twoColonists,
  'gunner-save-load': gunnerSaveLoad,
  'hostile-gunner': hostileGunner,
  'gizmos-present': gizmosPresent,
  'switch-ammo': switchAmmo,
  'switch-no-stock': switchNoStock,
  unload,
};

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const port = Number(args.port || 18620);
  const caseName = args.case || 'hauler-reloads';
  const run = CASES[caseName];
  if (!run) {
    console.log(JSON.stringify({ case: caseName, backend: null, pass: false, details: { error: `unknown case; one of ${Object.keys(CASES).join(', ')}` } }));
    process.exit(2);
  }
  const { result: r, attempts, outcomes } = await withRetries(() => run({ port }));
  if (r.setupError) {
    let backend = null;
    try { backend = (await client(port).call('status', {}, 5000)).backend; } catch { /* no game */ }
    console.log(JSON.stringify({ case: caseName, backend, pass: false, attempts, attemptOutcomes: outcomes, details: { setupError: r.setupError } }));
    process.exit(2);
  }
  console.log(JSON.stringify({ ...r, attempts, attemptOutcomes: outcomes }));
  process.exit(r.pass ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
