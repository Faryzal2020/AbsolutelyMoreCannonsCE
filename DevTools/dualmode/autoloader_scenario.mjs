#!/usr/bin/env node
// Autoloaders feed turrets, checked in-game through RimTestHarness against an already running game of either mode
// (Combat Extended or AMC Standalone): the same cases describe CE's behaviour and the Standalone kernel's.
//
//   node DevTools/dualmode/autoloader_scenario.mjs --port=18620 --case=feeds
//
// Conventions as in reload_scenario.mjs (whose helpers this script imports): every case starts from a prepared range of
// the game's mode, `flat` (its colonists drafted), or `colony` for colonist-fills (whose hauler is the range's first;
// the other colonists are destroyed: reload_scenario.mjs colonists()); the turret (or the lone autoloader) stands at WORK_SPOTS[0], checked open, not
// searched for; buildings belong to the player and are powered (the harness forces an unconnected power user on); a
// player turret on a home map starts empty; "no errors" means no error logged after the setup. The autoloader is an
// AMC_Autoloader_Small placed so that its footprint touches the turret's (east of it; diagonally for `diagonal`).
// Its default ammo set (AmmoSet_20x138mm_Shells) is Turret_U20mmFlak38_Base's. A feeding cycle is under way while the
// autoloader's TargetTurret is set (targetTurretId; its isReloading means a colonist is stocking it, in both modes).
// `reload` events come from the backend's CompAmmoUser.LoadAmmo: the kernel's autoloader loads the turret through it,
// Combat Extended's sets the magazine directly, so the event checks apply in Standalone mode only.
//   feeds               the autoloader holds 200 rounds of the turret's selected ammo (turret_ammo), the turret is empty:
//                       within ceil(gun reloadTime * 60 / 5) + 400 ticks the turret is full, the autoloader's count fell
//                       by the magazine size, a `reload` event names the turret (Standalone), the turret was seen
//                       reloading and is not at the end, no errors.
//   colonist-fills      an empty autoloader (no turret), a stack of 200 of its selected ammo 8 cells away, a hauler: within
//                       6000 ticks the hauler was on the stocking job (def name contains "ReloadAutoLoader"), the
//                       autoloader holds its selected ammo, and its count equals the rounds taken from the stack (> 0).
//   diagonal            as feeds with the autoloader touching only a corner of the turret: the turret ends full.
//   wrong-type          Turret_U20mmSPzMarder_Base (A = HE, B = APDS, its set is one of the autoloader's) holding 40 B;
//                       the autoloader set to that set holds 200 A. Replace off: no feed in 1500 ticks (turret still 40 B,
//                       autoloader 200, no `reload` event). Replace on (autoloader_set): within 1500 ticks the turret
//                       holds A (selected and loaded), min(200, magazine size) rounds of it (its magazine holds 1250);
//                       one stack of 40 B lies within 2 cells of the turret; the autoloader gave those rounds; no errors.
//   wrong-calibre       Turret_152mmMsta_indirect_Base (its set is not one of the autoloader's) next to the autoloader
//                       holding 200 rounds of its default ammo, replace on: the autoloader never touches the turret (no
//                       cycle seen, the turret never reloading) and after 1500 ticks the turret's selectedAmmo,
//                       currentAmmo and count are unchanged, the autoloader still holds 200, no errors. (Combat Extended
//                       overwrites the turret's selected ammo here, a bug AMC does not copy: in a CE game this case
//                       records what CE does.)
//   replace-full-same-type  Turret_U20mmSPzMarder_Base with a full magazine of A and B selected; the autoloader holds
//                       200 A, replace on: within 1500 ticks the turret's selection becomes A, no cycle is seen (no
//                       targetTurretId) and the turret is never reloading; magazine and autoloader unchanged; no errors.
//   power-loss          as feeds; when the cycle is first seen the autoloader's power is cut (`power`): over 400 ticks
//                       (longer than the turret's 300-tick check) ticksToComplete does not fall and the turret stays
//                       reloading; with power back the cycle completes (turret full, not reloading), no errors.
//   deconstruct         as feeds; when the cycle is first seen the autoloader is deconstructed (destroy_thing
//                       Deconstruct): one stack of the ammo with all 200 rounds lies within 3 cells of where the
//                       autoloader stood, the turret is not reloading and empty, no errors.
//   save-load-mid-cycle as feeds; when the cycle is first seen the game is saved and loaded: the turret was still
//                       reloading when the game went on (the first telemetry sample after the save that shows the flag
//                       cleared already shows the rounds loaded: the cycle that cleared it ran on from the save), the
//                       cycle completes (turret full, not reloading), no error during the save, the load or after.
//   gizmos              (Standalone only) a player autoloader holding rounds shows the contents readout
//                       (Gizmo_MagazineStatus) and the ammo, set, empty, feed and replace commands with AMC's labels
//                       (AMC_Keys.xml); the set command's menu has one entry per usable set of the def (ammoSet plus
//                       additionalAmmoSets, each once: 13 for the Small one); the replace command toggles its label; the
//                       empty command drops every round; no errors.
//   select-set          (Standalone only) an autoloader alone holding 200 rounds of its selected ammo; its set command's
//                       menu (gizmo_click, then choose_option by the entry's index: two sets can share a label) chooses
//                       another usable set (CompAmmoListUser.TrySelectAmmoSet): every stored round lies on the map near
//                       the autoloader (none destroyed), the store is empty or holds only the new set's ammo, its set is
//                       the new one and its selected and loaded ammo are types of it; no errors.
//   empty-command       (Standalone only) an autoloader alone holding EMPTY_ROUNDS rounds: its "empty" command leaves
//                       the store empty and every round on the map near the autoloader (none destroyed), the ammo and set
//                       selection unchanged; no errors.
//   reset-reload        (Standalone only) the turret, given its FCS (turret_fcs; it fires unmanned), starts with
//                       RESET_ROUNDS rounds of its selected ammo (part full) and shows no command labelled
//                       AMC_Standalone_ResetReload, nor when the autoloader's cycle on it is first seen (powered); power
//                       is cut there: the turret is reloading and shows the command. Clicking it: the turret is not
//                       reloading, its magazine and the autoloader's count are what they were, the autoloader feeds
//                       nothing (no target turret, 0 ticks to complete), the command is gone. Over 450 more ticks
//                       without power (the autoloader's "feed turrets" pressed half way) the turret stays not reloading
//                       and the autoloader idle. Still without power, a hostile (the range's faction, Pirate) held
//                       HOSTILE_DISTANCE cells straight north, on a line openLine checks open: the turret launches at least one shot and its magazine falls
//                       (details.fire.shots, not `launches`, which withRetries would retry once at 0 as a no-launch: a
//                       turret that does not fire here fails). The hostile removed and power back, the turret is fed to
//                       full and is not reloading; no errors.
// The Standalone-only cases (and `gizmos`) drive AMC's own commands by their AMC labels; with Combat Extended the
// autoloader shows CE's commands, so in a CE game they are a setup error (exit 2) and the gate does not run them there.
// Prints one JSON line {case, turret, backend, pass, attempts, details}; exit 0 pass, 1 fail, 2 setup error. Setup
// errors are retried by standalone_fire.mjs's withRetries. Each case is exported (CASES) for a gate script.

import { pathToFileURL } from 'node:url';
import { NORTH, SetupError, attachedRange, client, newErrors, logCursor, openLine, withRetries, workSpot } from './standalone_fire.mjs';
import {
  colonists, closeMenus, defOf, keyText, near, pawnOf, reloadEvents, result, saveAndLoad,
  stackCount, stackNear, stacksOf, sum, telemetryCursor, turretOf,
} from './reload_scenario.mjs';

const AUTOLOADER = 'AMC_Autoloader_Small';
const TURRET = 'Turret_U20mmFlak38_Base';
const TWO_TYPE_TURRET = 'Turret_U20mmSPzMarder_Base';
const OTHER_CALIBRE_TURRET = 'Turret_152mmMsta_indirect_Base';
const LOADED = 200;
const WRONG_TYPE_ROUNDS = 40;
// The Small autoloader's ReloadSpeed stat: a feed takes the gun's reload time divided by it.
const FEED_SPEED = 5;

const isStockingJob = (job) => /ReloadAutoLoader/.test(job || '');

// A def's footprint size {w, l} from def_dump.
async function sizeOf(h, def) {
  const d = await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 2 });
  const m = typeof d.tree?.size === 'string' ? /(\d+)\s*,\s*(\d+)/.exec(d.tree.size) : null;
  return { w: m ? Number(m[1]) : Number(d.tree?.size?.x ?? 1), l: m ? Number(m[2]) : Number(d.tree?.size?.z ?? 1) };
}

// Vanilla's footprint of a north-facing thing at a cell: from cell - (size - 1) / 2 (integer), size cells long.
const lo = (n) => Math.floor((n - 1) / 2);
const footprint = (at, size) => {
  const minX = at.x - lo(size.w);
  const minZ = at.z - lo(size.l);
  return { minX, minZ, maxX: minX + size.w - 1, maxZ: minZ + size.l - 1 };
};

// The seconds the turret's gun takes to reload (its ammo comp's reloadTime).
async function gunReloadTime(h, turretDef) {
  const t = await h.call('def_dump', { defName: turretDef, type: 'ThingDef', depth: 2 });
  const gun = t.tree?.building?.turretGunDef;
  if (!gun) throw new SetupError(`${turretDef} has no turretGunDef`);
  const g = await h.call('def_dump', { defName: defOf(gun), type: 'ThingDef', depth: 3 });
  const comp = (g.tree?.comps ?? []).find((c) => typeof c === 'object' && 'reloadTime' in c && 'magazineSize' in c);
  if (!comp) throw new SetupError(`${defOf(gun)} has no ammo comp with a reloadTime`);
  return Number(comp.reloadTime);
}

async function loaderOf(h, id) {
  const t = await h.thing(id);
  return t ? { ...t, ammo: t.ammo ?? null, autoloader: t.autoloader ?? null } : null;
}

/**
 * The flat range of the game's mode (its colonists drafted); a player turret of `turretDef` at WORK_SPOTS[0] (checked
 * open) and a powered player autoloader touching it (east of it, or at its north-east corner when `diagonal`). Telemetry
 * on. Returns {backend, turret, loader, turretAmmo (the turret's ammo block), magSize, loaderFp, m (the manifest)}.
 */
async function world(h, { turretDef = TURRET, diagonal = false } = {}) {
  const m = await attachedRange(h, 'flat');
  const status = await h.call('status');
  const c = await workSpot(h, m);
  const t = await h.call('spawn_thing', { defName: turretDef, x: c.x, z: c.z, faction: 'player', power: true });
  const turret = { ...t, x: t.x ?? c.x, z: t.z ?? c.z };
  const tq = await turretOf(h, turret.id);
  if (!tq?.ammo) throw new SetupError(`${turretDef} did not spawn as a turret with an ammo comp`);
  const tFp = footprint(turret, await sizeOf(h, turretDef));
  const lSize = await sizeOf(h, AUTOLOADER);
  const minX = tFp.maxX + 1;
  const minZ = diagonal ? tFp.maxZ + 1 : tFp.minZ;
  const at = { x: minX + lo(lSize.w), z: minZ + lo(lSize.l) };
  const l = await h.call('spawn_thing', { defName: AUTOLOADER, x: at.x, z: at.z, faction: 'player', power: true });
  const loader = { ...l, x: l.x ?? at.x, z: l.z ?? at.z };
  const lq = await loaderOf(h, loader.id);
  if (!lq?.ammo || !lq.autoloader) throw new SetupError(`${AUTOLOADER} did not spawn as an autoloader with an ammo comp: ${JSON.stringify(lq)}`);
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `autoloader_scenario-${Date.now()}` });
  return { backend: status.backend, turret, loader, turretAmmo: tq.ammo, magSize: tq.ammo.magSize, loaderFp: footprint(loader, lSize), m };
}

// Loads the autoloader with `count` rounds of `ammoDef`.
async function stock(h, loaderId, ammoDef, count = LOADED) {
  await h.call('turret_ammo', { id: loaderId, ammoDef, count });
  const l = await loaderOf(h, loaderId);
  if (l?.ammo?.currentAmmo !== ammoDef || l.ammo.magCount !== count) throw new SetupError(`could not stock the autoloader with ${count} ${ammoDef}: ${JSON.stringify(l?.ammo)}`);
}

/**
 * Ticks in steps of `step` until `done(state)` or `limit` ticks, watching the turret and the autoloader. `onCycle(state)`
 * is called once, the first time the autoloader is seen feeding; it returns true to stop watching there. Returns
 * {ticked, turret, loader, reloadingSeen (turret), cycleSeen (autoloader), stoppedEarly}.
 */
async function watch(h, w, limit, { done = () => false, onCycle = null, step = 5 } = {}) {
  const state = { ticked: 0, turret: null, loader: null, reloadingSeen: false, cycleSeen: false, stoppedEarly: false };
  while (state.ticked < limit) {
    await h.tick(step);
    state.ticked += step;
    state.turret = await turretOf(h, w.turret.id);
    state.loader = await loaderOf(h, w.loader.id);
    if (state.turret?.isReloading) state.reloadingSeen = true;
    if (feeding(state.loader) && !state.cycleSeen) {
      state.cycleSeen = true;
      if (onCycle && (await onCycle(state))) { state.stoppedEarly = true; return state; }
    }
    if (done(state)) return state;
  }
  return state;
}

const fullOf = (t) => !!t?.ammo && t.ammo.magCount === t.ammo.magSize;
const feeding = (l) => (l?.autoloader?.targetTurretId ?? -1) !== -1;
// The event checks: `reload` events exist for the kernel's loads only.
const eventsSeen = (backend, events) => backend === 'CE' || events.length >= 1;

async function feedOnce(caseName, { port, diagonal = false }) {
  const h = client(port);
  const w = await world(h, { diagonal });
  const ammo = w.turretAmmo.selectedAmmo;
  await stock(h, w.loader.id, ammo);
  const reloadTime = await gunReloadTime(h, TURRET);
  const limit = Math.ceil((reloadTime * 60) / FEED_SPEED) + 400;
  const cursor = await logCursor(h);
  const s = await watch(h, w, limit, { done: (st) => fullOf(st.turret) && !st.turret.isReloading });
  await h.tick(5);
  const t = await turretOf(h, w.turret.id);
  const l = await loaderOf(h, w.loader.id);
  const events = await reloadEvents(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    turretFull: fullOf(t) && t.ammo.currentAmmo === ammo,
    autoloaderGaveMagazine: l?.ammo?.magCount === LOADED - w.magSize,
    reloadEvent: eventsSeen(w.backend, events),
    reloadingSeen: s.reloadingSeen,
    notReloadingAtEnd: t?.isReloading === false && !feeding(l),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result(caseName, TURRET, w.backend, checks, {
    limit, ticked: s.ticked, reloadTime, turretAmmo: t?.ammo, loaderAmmo: l?.ammo, loader: l?.autoloader, reloads: events.length,
    turretFp: footprint(w.turret, await sizeOf(h, TURRET)), loaderFp: w.loaderFp, errors: errors.slice(0, 5),
  });
}

export const feeds = (opts) => feedOnce('feeds', opts);
export const diagonal = (opts) => feedOnce('diagonal', { ...opts, diagonal: true });

export async function colonistFills({ port }) {
  const h = client(port);
  // The colony range: its first hauler stocks the autoloader (at WORK_SPOTS[0]) from a stack 8 cells east of it.
  const m = await attachedRange(h, 'colony');
  const status = await h.call('status');
  const c = await workSpot(h, m);
  const l = await h.call('spawn_thing', { defName: AUTOLOADER, x: c.x, z: c.z, faction: 'player', power: true });
  const loader = { ...l, x: l.x ?? c.x, z: l.z ?? c.z };
  const before = await loaderOf(h, loader.id);
  if (!before?.ammo) throw new SetupError(`${AUTOLOADER} has no ammo comp`);
  const ammo = before.ammo.selectedAmmo;
  const [hauler] = await colonists(h, m, 1);
  const stack = await stackNear(h, loader, ammo, 8, LOADED);
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `autoloader_scenario-${Date.now()}` });
  const cursor = await logCursor(h);
  const jobs = [];
  let ticked = 0;
  let l2 = null;
  while (ticked < 6000) {
    await h.tick(20);
    ticked += 20;
    const job = (await pawnOf(h, hauler.id))?.curJob ?? null;
    if (job && jobs[jobs.length - 1] !== job) jobs.push(job);
    l2 = await loaderOf(h, loader.id);
    if (l2?.ammo?.magCount > 0 && !isStockingJob(job)) break;
  }
  const left = await stackCount(h, stack.id);
  const taken = LOADED - left;
  const errors = await newErrors(h, cursor);
  const checks = {
    stockingJob: jobs.some(isStockingJob),
    holdsSelected: l2?.ammo?.currentAmmo === ammo,
    countRoseByCarried: taken > 0 && l2?.ammo?.magCount === taken,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('colonist-fills', AUTOLOADER, status.backend, checks, { ticked, jobs, ammo: l2?.ammo, stackLeft: left, errors: errors.slice(0, 5) });
}

// The ammo of a turret's set in set order (defNames).
async function setTypes(h, setDef) {
  const dump = await h.call('def_dump', { defName: defOf(setDef), type: 'AmmoSetDef', depth: 3 });
  return (dump.tree.ammoTypes ?? []).map((link) => defOf(link.ammo));
}

export async function wrongType({ port }) {
  const h = client(port);
  const w = await world(h, { turretDef: TWO_TYPE_TURRET });
  const set = w.turretAmmo.ammoSet;
  const [a, b] = await setTypes(h, set);
  if (!a || !b) throw new SetupError(`${set} has fewer than two types`);
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: b, count: WRONG_TYPE_ROUNDS });
  await h.call('autoloader_set', { id: w.loader.id, ammoSet: defOf(set), replace: false });
  await stock(h, w.loader.id, a);
  const cursor = await logCursor(h);
  // Replace off: nothing happens.
  await watch(h, w, 1500, { step: 50 });
  const tOff = await turretOf(h, w.turret.id);
  const lOff = await loaderOf(h, w.loader.id);
  const eventsOff = (await reloadEvents(h, w.turret.id)).length;
  // Replace on: the turret is switched to A, with as many rounds as the autoloader holds or the magazine takes.
  await h.call('autoloader_set', { id: w.loader.id, replace: true });
  const expected = Math.min(LOADED, w.magSize);
  const s = await watch(h, w, 1500, { done: (st) => st.turret?.ammo?.currentAmmo === a && st.turret.ammo.magCount === expected && !st.turret.isReloading });
  await h.tick(5);
  const t = await turretOf(h, w.turret.id);
  const l = await loaderOf(h, w.loader.id);
  const bStacks = await stacksOf(h, b);
  const errors = await newErrors(h, cursor);
  const checks = {
    replaceOffNoFeed: tOff?.ammo?.currentAmmo === b && tOff.ammo.magCount === WRONG_TYPE_ROUNDS && lOff?.ammo?.magCount === LOADED && eventsOff === 0 && !feeding(lOff),
    replaceOnSwitched: t?.ammo?.currentAmmo === a && t.ammo.selectedAmmo === a && t.ammo.magCount === expected && t.isReloading === false,
    oldRoundsDropped: bStacks.length === 1 && bStacks[0].count === WRONG_TYPE_ROUNDS && near(bStacks[0], w.turret, 2),
    autoloaderGaveRounds: l?.ammo?.magCount === LOADED - expected,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('wrong-type', TWO_TYPE_TURRET, w.backend, checks, {
    set, a, b, off: { turret: tOff?.ammo, loader: lOff?.ammo, events: eventsOff }, ticked: s.ticked, turretAmmo: t?.ammo, loaderAmmo: l?.ammo, bStacks, errors: errors.slice(0, 5),
  });
}

export async function wrongCalibre({ port }) {
  const h = client(port);
  const w = await world(h, { turretDef: OTHER_CALIBRE_TURRET });
  const lq = await loaderOf(h, w.loader.id);
  const usable = await usableSets(h);
  if (usable.includes(defOf(w.turretAmmo.ammoSet))) throw new SetupError(`${OTHER_CALIBRE_TURRET}'s set ${w.turretAmmo.ammoSet} is one of ${AUTOLOADER}'s`);
  await stock(h, w.loader.id, lq.ammo.selectedAmmo);
  await h.call('autoloader_set', { id: w.loader.id, replace: true });
  const before = (await turretOf(h, w.turret.id)).ammo;
  const cursor = await logCursor(h);
  const s = await watch(h, w, 1500, { step: 5 });
  const t = await turretOf(h, w.turret.id);
  const l = await loaderOf(h, w.loader.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    neverTouched: !s.cycleSeen && !s.reloadingSeen,
    selectedUnchanged: t?.ammo?.selectedAmmo === before.selectedAmmo,
    currentUnchanged: t?.ammo?.currentAmmo === before.currentAmmo,
    countUnchanged: t?.ammo?.magCount === before.magCount,
    autoloaderUntouched: l?.ammo?.magCount === LOADED,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('wrong-calibre', OTHER_CALIBRE_TURRET, w.backend, checks, { before, after: t?.ammo, loaderAmmo: l?.ammo, loaderSet: lq.ammo.ammoSet, errors: errors.slice(0, 5) });
}

export async function replaceFullSameType({ port }) {
  const h = client(port);
  const w = await world(h, { turretDef: TWO_TYPE_TURRET });
  const set = w.turretAmmo.ammoSet;
  const [a, b] = await setTypes(h, set);
  if (!a || !b) throw new SetupError(`${set} has fewer than two types`);
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: a, count: w.magSize });
  await h.call('turret_select_ammo', { id: w.turret.id, ammoDef: b });
  await h.call('autoloader_set', { id: w.loader.id, ammoSet: defOf(set), replace: true });
  await stock(h, w.loader.id, a);
  const before = (await turretOf(h, w.turret.id)).ammo;
  if (before.currentAmmo !== a || before.selectedAmmo !== b || before.magCount !== w.magSize) throw new SetupError(`turret not full of ${a} with ${b} selected: ${JSON.stringify(before)}`);
  const cursor = await logCursor(h);
  const s = await watch(h, w, 1500, { step: 5 });
  const t = await turretOf(h, w.turret.id);
  const l = await loaderOf(h, w.loader.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    selectionBecameA: t?.ammo?.selectedAmmo === a,
    noCycle: !s.cycleSeen,
    neverReloading: !s.reloadingSeen,
    magazineUnchanged: t?.ammo?.currentAmmo === a && t.ammo.magCount === w.magSize,
    autoloaderUnchanged: l?.ammo?.magCount === LOADED,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('replace-full-same-type', TWO_TYPE_TURRET, w.backend, checks, { a, b, before, after: t?.ammo, loaderAmmo: l?.ammo, errors: errors.slice(0, 5) });
}

export async function powerLoss({ port }) {
  const h = client(port);
  const w = await world(h);
  await stock(h, w.loader.id, w.turretAmmo.selectedAmmo);
  const cursor = await logCursor(h);
  let paused = null;
  const s = await watch(h, w, 1000, {
    step: 2,
    onCycle: async (st) => {
      await h.call('power', { id: w.loader.id, on: false });
      const at = (await loaderOf(h, w.loader.id)).autoloader.ticksToComplete;
      let minTurretReloading = true;
      for (let i = 0; i < 8; i++) {
        await h.tick(50);
        if (!(await turretOf(h, w.turret.id))?.isReloading) minTurretReloading = false;
      }
      const after = (await loaderOf(h, w.loader.id)).autoloader;
      paused = { at, after: after.ticksToComplete, stillCycling: after.targetTurretId === w.turret.id, turretReloadingThroughout: minTurretReloading, mag: (await turretOf(h, w.turret.id))?.ammo?.magCount };
      await h.call('power', { id: w.loader.id, on: true });
      return true;
    },
  });
  const s2 = s.cycleSeen ? await watch(h, w, 1000, { done: (st) => fullOf(st.turret) && !st.turret.isReloading }) : null;
  const t = await turretOf(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    cycleSeen: s.cycleSeen,
    countdownPaused: !!paused && paused.after === paused.at && paused.at > 0 && paused.stillCycling,
    turretWaited: !!paused && paused.turretReloadingThroughout && paused.mag === 0,
    completesWithPower: fullOf(t) && t.isReloading === false,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('power-loss', TURRET, w.backend, checks, { paused, ticked2: s2?.ticked ?? null, turretAmmo: t?.ammo, errors: errors.slice(0, 5) });
}

export async function deconstruct({ port }) {
  const h = client(port);
  const w = await world(h);
  const ammo = w.turretAmmo.selectedAmmo;
  await stock(h, w.loader.id, ammo);
  const cursor = await logCursor(h);
  let destroyed = null;
  const s = await watch(h, w, 1000, {
    step: 2,
    onCycle: async () => {
      destroyed = await h.call('destroy_thing', { id: w.loader.id, mode: 'Deconstruct' });
      return true;
    },
  });
  const t = await turretOf(h, w.turret.id);
  const stacks = await stacksOf(h, ammo);
  const centre = { x: Math.round((w.loaderFp.minX + w.loaderFp.maxX) / 2), z: Math.round((w.loaderFp.minZ + w.loaderFp.maxZ) / 2) };
  await h.tick(30);
  const tLater = await turretOf(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    cycleSeen: s.cycleSeen,
    oneStackOfAll: stacks.length === 1 && stacks[0].count === LOADED && near(stacks[0], centre, 3),
    turretReleased: t?.isReloading === false && tLater?.isReloading === false && t?.ammo?.magCount === 0,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('deconstruct', AUTOLOADER, w.backend, checks, { destroyed, stacks, centre, turret: { isReloading: t?.isReloading, ammo: t?.ammo }, errors: errors.slice(0, 5) });
}

export async function saveLoadMidCycle({ port }) {
  const h = client(port);
  const w = await world(h);
  await stock(h, w.loader.id, w.turretAmmo.selectedAmmo);
  const cursor = await logCursor(h);
  let saveCursor = null;
  let tcursor = null;
  let ticks = null;
  let savedTick = null;
  const s = await watch(h, w, 1000, {
    step: 2,
    onCycle: async () => {
      savedTick = (await h.call('status')).ticksGame;
      saveCursor = await logCursor(h);
      tcursor = await telemetryCursor(h);
      ticks = await saveAndLoad(h);
      return true;
    },
  });
  if (!s.cycleSeen) {
    const errors = await newErrors(h, cursor);
    return result('save-load-mid-cycle', TURRET, w.backend, { cycleSeen: false }, { ticked: s.ticked, errors: errors.slice(0, 5) });
  }
  const afterLoad = { turret: await turretOf(h, w.turret.id), loader: await loaderOf(h, w.loader.id) };
  const s2 = await watch(h, w, 1500, { done: (st) => fullOf(st.turret) && !st.turret.isReloading });
  await h.tick(5);
  const t = await turretOf(h, w.turret.id);
  const events = (await reloadEvents(h, w.turret.id)).filter((e) => e.tick >= savedTick);
  const flag = await flagClearedWithLoad(h, w.turret.id, tcursor);
  const errors = await newErrors(h, saveCursor);
  const checks = {
    loadedGame: !!afterLoad.turret && !!afterLoad.loader,
    reloadingAfterLoad: flag.kept || (afterLoad.turret?.isReloading === true && afterLoad.loader?.autoloader?.targetTurretId === w.turret.id),
    completesAfterLoad: fullOf(t) && t.isReloading === false && eventsSeen(w.backend, events),
    noErrorsOnSaveLoad: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('save-load-mid-cycle', TURRET, w.backend, checks, {
    ticks, savedTick, flag, afterLoad: { turret: afterLoad.turret?.isReloading, loader: afterLoad.loader?.autoloader }, ticked2: s2.ticked, turretAmmo: t?.ammo, errors: errors.slice(0, 5),
  });
}

/**
 * Whether the turret was still reloading when the loaded game went on: the telemetry (open across the load) samples the
 * turret on every change of its reloading flag (8) or magazine; the first sample after the save that shows the flag
 * cleared also shows more rounds than before, so the cycle that cleared it was the one under way at the save (a load
 * that dropped the flag would show it cleared on an empty magazine).
 */
async function flagClearedWithLoad(h, turretId, cursor) {
  await new Promise((r) => setTimeout(r, 500)); // the telemetry writer drains every 200 ms
  const rows = (await h.call('telemetry_sql', { sql: `SELECT tick, flags, mag FROM turret_samples WHERE id = ${turretId} AND rowid > ${cursor.sample} ORDER BY rowid` })).rows;
  const cleared = rows.find((r) => !(r.flags & 8)) ?? null;
  return { kept: !!cleared && cleared.mag > 0, clearedTick: cleared?.tick ?? null, magAtClear: cleared?.mag ?? null };
}

// The autoloader def's usable ammo sets: its ammo comp's ammoSet, then additionalAmmoSets, each once.
async function usableSets(h) {
  const d = await h.call('def_dump', { defName: AUTOLOADER, type: 'ThingDef', depth: 3 });
  const comp = (d.tree?.comps ?? []).find((c) => typeof c === 'object' && 'additionalAmmoSets' in c);
  if (!comp) throw new SetupError(`${AUTOLOADER} has no ammo list comp`);
  return [...new Set([comp.ammoSet, ...(comp.additionalAmmoSets ?? [])].filter(Boolean).map(defOf))];
}

export async function gizmos({ port }) {
  const h = client(port);
  const backend = (await h.call('status')).backend;
  if (backend === 'CE') throw new SetupError('gizmos is a Standalone-only case (CE mode shows CE\'s controls)');
  const w = await world(h);
  const ammo = (await loaderOf(h, w.loader.id)).ammo.selectedAmmo;
  await stock(h, w.loader.id, ammo);
  // The turret is filled first, so it takes none of the autoloader's rounds while the controls are looked at.
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: ammo, count: w.magSize });
  const labels = {};
  for (const k of ['AutoloaderAmmoLabel', 'AutoloaderSelectSet', 'AutoloaderUnload', 'AutoloaderFeed', 'AutoloaderReplaceOff', 'AutoloaderReplaceOn']) {
    labels[k] = await keyText(`AMC_Standalone_${k}`);
  }
  const usable = await usableSets(h);
  const cursor = await logCursor(h);
  const g = (await h.call('gizmos', { id: w.loader.id })).gizmos;
  const has = (label) => g.some((x) => x.label === label);
  const setClick = has(labels.AutoloaderSelectSet) ? await h.call('gizmo_click', { id: w.loader.id, label: labels.AutoloaderSelectSet }) : {};
  await closeMenus(h);
  const ammoClick = has(labels.AutoloaderAmmoLabel) ? await h.call('gizmo_click', { id: w.loader.id, label: labels.AutoloaderAmmoLabel }) : {};
  await closeMenus(h);
  if (has(labels.AutoloaderReplaceOff)) await h.call('gizmo_click', { id: w.loader.id, label: labels.AutoloaderReplaceOff });
  const gOn = (await h.call('gizmos', { id: w.loader.id })).gizmos;
  const lOn = await loaderOf(h, w.loader.id);
  if (has(labels.AutoloaderUnload)) await h.call('gizmo_click', { id: w.loader.id, label: labels.AutoloaderUnload });
  const lEmpty = await loaderOf(h, w.loader.id);
  const dropped = await stacksOf(h, ammo);
  const gEmpty = (await h.call('gizmos', { id: w.loader.id })).gizmos;
  const errors = await newErrors(h, cursor);
  const checks = {
    statusReadout: g.some((x) => x.type === 'Gizmo_MagazineStatus'),
    ammoCommand: has(labels.AutoloaderAmmoLabel) && (ammoClick.floatMenu?.length ?? 0) >= 1,
    selectSetCommand: has(labels.AutoloaderSelectSet),
    setMenuPerUsableSet: (setClick.floatMenu?.length ?? -1) === usable.length && usable.length === 13,
    unloadCommand: has(labels.AutoloaderUnload),
    feedCommand: has(labels.AutoloaderFeed),
    replaceToggle: has(labels.AutoloaderReplaceOff) && gOn.some((x) => x.label === labels.AutoloaderReplaceOn) && lOn?.autoloader?.shouldReplaceAmmo === true,
    unloadDropsAll: lEmpty?.ammo?.magCount === 0 && sum(dropped) === LOADED,
    emptyHidesUnloadAndFeed: !gEmpty.some((x) => x.label === labels.AutoloaderUnload || x.label === labels.AutoloaderFeed),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('gizmos', AUTOLOADER, backend, checks, {
    gizmos: g.map((x) => `${x.type}:${x.label}`), setMenu: setClick.floatMenu ?? null, usable, ammoMenu: ammoClick.floatMenu ?? null, dropped, errors: errors.slice(0, 5),
  });
}

// A powered player autoloader alone at WORK_SPOTS[0] of the flat range (checked open), holding `count` rounds of its
// selected ammo; telemetry on. Standalone only (AMC's commands). Returns {backend, loader, before (its ammo block after
// stocking), labels}.
async function loaderAlone(h, caseName, count) {
  const backend = (await h.call('status')).backend;
  if (backend === 'CE') throw new SetupError(`${caseName} is a Standalone-only case (CE mode shows CE's controls)`);
  const m = await attachedRange(h, 'flat');
  const c = await workSpot(h, m);
  const l = await h.call('spawn_thing', { defName: AUTOLOADER, x: c.x, z: c.z, faction: 'player', power: true });
  const loader = { ...l, x: l.x ?? c.x, z: l.z ?? c.z };
  const lq = await loaderOf(h, loader.id);
  if (!lq?.ammo || !lq.autoloader) throw new SetupError(`${AUTOLOADER} did not spawn as an autoloader with an ammo comp: ${JSON.stringify(lq)}`);
  await stock(h, loader.id, lq.ammo.selectedAmmo, count);
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `autoloader_scenario-${Date.now()}` });
  return { backend, loader, before: (await loaderOf(h, loader.id)).ammo };
}

// Spawned stacks of `ammoDef` within 4 cells of the autoloader, and all of them on the map.
async function droppedAround(h, loader, ammoDef) {
  const all = await stacksOf(h, ammoDef);
  return { all, near: all.filter((x) => near(x, loader, 4)) };
}

export async function selectSet({ port }) {
  const h = client(port);
  const { backend, loader, before } = await loaderAlone(h, 'select-set', LOADED);
  const usable = await usableSets(h);
  const current = defOf(before.ammoSet);
  const index = usable.findIndex((x) => x !== current);
  if (index < 0 || !usable.includes(current)) throw new SetupError(`no other usable set than ${current}: ${usable.join(', ')}`);
  const next = usable[index];
  const nextTypes = await setTypes(h, next);
  const setLabel = await keyText('AMC_Standalone_AutoloaderSelectSet');
  const nextDump = await h.call('def_dump', { defName: next, type: 'AmmoSetDef', depth: 1 });
  const entry = nextDump.tree?.label ? nextDump.tree.label[0].toUpperCase() + nextDump.tree.label.slice(1) : next;
  const cursor = await logCursor(h);
  const click = await h.call('gizmo_click', { id: loader.id, label: setLabel });
  const menu = click.floatMenu ?? null;
  const offered = menu?.length === usable.length && menu[index] === entry;
  if (offered) await h.call('choose_option', { index });
  await closeMenus(h);
  await h.tick(5);
  const after = (await loaderOf(h, loader.id))?.ammo;
  const dropped = await droppedAround(h, loader, before.currentAmmo);
  const errors = await newErrors(h, cursor);
  const checks = {
    menuOffersSet: offered,
    setChanged: defOf(after?.ammoSet) === next,
    noRoundDestroyed: sum(dropped.all) + (after?.currentAmmo === before.currentAmmo ? after.magCount : 0) === LOADED,
    droppedNear: sum(dropped.near) === LOADED,
    storeEmptyOrNewSet: after?.magCount === 0 || nextTypes.includes(defOf(after?.currentAmmo)),
    ammoOfNewSet: nextTypes.includes(defOf(after?.selectedAmmo)) && nextTypes.includes(defOf(after?.currentAmmo)),
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('select-set', AUTOLOADER, backend, checks, { from: current, to: next, entry, menu, before, after, dropped: dropped.all, errors: errors.slice(0, 5) });
}

// Rounds in the autoloader for empty-command (not a multiple of a stack limit, not a full store).
const EMPTY_ROUNDS = 137;

export async function emptyCommand({ port }) {
  const h = client(port);
  const { backend, loader, before } = await loaderAlone(h, 'empty-command', EMPTY_ROUNDS);
  const emptyLabel = await keyText('AMC_Standalone_AutoloaderUnload');
  const cursor = await logCursor(h);
  const offered = (await h.call('gizmos', { id: loader.id })).gizmos.some((x) => x.label === emptyLabel);
  if (offered) await h.call('gizmo_click', { id: loader.id, label: emptyLabel });
  await h.tick(5);
  const after = (await loaderOf(h, loader.id))?.ammo;
  const dropped = await droppedAround(h, loader, before.currentAmmo);
  const errors = await newErrors(h, cursor);
  const checks = {
    emptyOffered: offered,
    storeEmpty: after?.magCount === 0,
    noRoundDestroyed: sum(dropped.all) + (after?.magCount ?? 0) === EMPTY_ROUNDS,
    droppedNear: sum(dropped.near) === EMPTY_ROUNDS,
    selectionUnchanged: after?.ammoSet === before.ammoSet && after?.selectedAmmo === before.selectedAmmo,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('empty-command', AUTOLOADER, backend, checks, { before, after, dropped: dropped.all, errors: errors.slice(0, 5) });
}

// Rounds in the turret's magazine at the start of reset-reload: part full, so it has rounds to fire once released.
const RESET_ROUNDS = 40;
// Where the hostile of reset-reload stands: HOSTILE_DISTANCE cells straight north of the turret (15 as
// standalone_fire.mjs's target; the gun's minimum range is 2 cells, its range 70; not east, the autoloader's side).
const HOSTILE_DISTANCE = 15;

// The hostile's cell of reset-reload, on a line from the turret that openLine finds open (no tree either, as the
// search's first, strict pass required); a blocked cell is a setup error naming it.
async function hostileCell(h, turret) {
  const cell = { x: turret.x + NORTH.x * HOSTILE_DISTANCE, z: turret.z + NORTH.z * HOSTILE_DISTANCE };
  await openLine(h, turret, cell, Math.floor((await sizeOf(h, TURRET)).w / 2));
  return { ...cell, distance: HOSTILE_DISTANCE };
}

// Launch events of the turret's own shots.
async function launchesOf(h, turretId) {
  return (await h.call('events', { type: 'launch', limit: 5000 })).events.filter((e) => e.other_id === turretId);
}

export async function resetReload({ port }) {
  const h = client(port);
  const backend = (await h.call('status')).backend;
  if (backend === 'CE') throw new SetupError('reset-reload is a Standalone-only case (CE mode shows CE\'s controls)');
  const w = await world(h);
  // The hostile's line is checked first, so a range where it is not open is a setup error before anything is measured.
  const cell = await hostileCell(h, w.turret);
  // The turret takes an FCS and does not fire without one (as standalone_fire.mjs's placeTurret).
  await h.call('turret_fcs', { id: w.turret.id });
  const ammo = w.turretAmmo.selectedAmmo;
  if (!(w.magSize > RESET_ROUNDS)) throw new SetupError(`${TURRET}'s magazine (${w.magSize}) does not hold more than ${RESET_ROUNDS}`);
  await h.call('turret_ammo', { id: w.turret.id, ammoDef: ammo, count: RESET_ROUNDS });
  await stock(h, w.loader.id, ammo);
  const label = await keyText('AMC_Standalone_ResetReload');
  const feedLabel = await keyText('AMC_Standalone_AutoloaderFeed');
  const offered = async () => (await h.call('gizmos', { id: w.turret.id })).gizmos.some((x) => x.label === label);
  const cursor = await logCursor(h);
  const start = { turret: (await turretOf(h, w.turret.id))?.ammo?.magCount, feeding: feeding(await loaderOf(h, w.loader.id)) };
  const beforeCycle = await offered();
  let powered = null;
  let stuck = null;
  const s = await watch(h, w, 1000, {
    step: 2,
    onCycle: async () => {
      powered = { offered: await offered(), loader: (await loaderOf(h, w.loader.id))?.autoloader };
      await h.call('power', { id: w.loader.id, on: false });
      await h.tick(10);
      const t = await turretOf(h, w.turret.id);
      const l = await loaderOf(h, w.loader.id);
      stuck = { reloading: t?.isReloading, mag: t?.ammo?.magCount, loaderCount: l?.ammo?.magCount, loader: l?.autoloader, offered: await offered() };
      return true;
    },
  });
  if (!s.cycleSeen) {
    const errors = await newErrors(h, cursor);
    return result('reset-reload', TURRET, backend, { cycleSeen: false }, { start, ticked: s.ticked, errors: errors.slice(0, 5) });
  }
  // The click.
  const click = stuck.offered ? await h.call('gizmo_click', { id: w.turret.id, label }) : null;
  const tReset = await turretOf(h, w.turret.id);
  const lReset = await loaderOf(h, w.loader.id);
  const offeredAfter = await offered();
  // 400+ ticks without power; the autoloader's "feed turrets" pressed half way.
  let releasedThroughout = true;
  let idleThroughout = true;
  let feedClick = null;
  for (let i = 0; i < 9; i++) {
    await h.tick(50);
    if (i === 4) feedClick = await h.call('gizmo_click', { id: w.loader.id, label: feedLabel }).catch((e) => ({ error: String(e.message || e) }));
    const t = await turretOf(h, w.turret.id);
    const l = await loaderOf(h, w.loader.id);
    if (t?.isReloading !== false) releasedThroughout = false;
    if (feeding(l) || (l?.autoloader?.ticksToComplete ?? 0) !== 0) idleThroughout = false;
  }
  const tIdle = await turretOf(h, w.turret.id);
  const lIdle = await loaderOf(h, w.loader.id);
  // Still without power: a hostile in range.
  const magBeforeFire = tIdle?.ammo?.magCount;
  const launchesBefore = (await launchesOf(h, w.turret.id)).length;
  const hostile = await h.call('spawn_pawn', { kindDef: 'Drifter', faction: w.m.hostileFaction, x: cell.x, z: cell.z });
  await h.call('pawn_hold', { id: hostile.id, ticks: 3000 });
  let fired = 0;
  let reloadingWhileFiring = false;
  let fireTicked = 0;
  while (fireTicked < 3000) {
    await h.tick(50);
    fireTicked += 50;
    const t = await turretOf(h, w.turret.id);
    if (t?.isReloading) reloadingWhileFiring = true;
    fired = (await launchesOf(h, w.turret.id)).length - launchesBefore;
    if (fired >= 1 && (t?.ammo?.magCount ?? magBeforeFire) < magBeforeFire) break;
  }
  const tFired = await turretOf(h, w.turret.id);
  const lFired = await loaderOf(h, w.loader.id);
  // The hostile removed, power back: the normal rules feed the turret.
  await h.call('destroy_thing', { id: hostile.id }).catch(() => {});
  await h.call('power', { id: w.loader.id, on: true });
  const s2 = await watch(h, w, 1500, { step: 10, done: (st) => fullOf(st.turret) && !st.turret.isReloading });
  const tEnd = await turretOf(h, w.turret.id);
  const errors = await newErrors(h, cursor);
  const checks = {
    partFullAtStart: start.turret === RESET_ROUNDS && !start.feeding,
    absentBeforeCycle: beforeCycle === false,
    absentDuringPoweredCycle: !!powered && powered.offered === false && powered.loader?.targetTurretId === w.turret.id,
    stuckWithoutPower: !!stuck && stuck.reloading === true && stuck.loader?.targetTurretId === w.turret.id,
    offeredWhileStuck: !!stuck && stuck.offered === true,
    resetReleasesTurret: !!click && tReset?.isReloading === false,
    magazineUntouched: !!click && tReset?.ammo?.magCount === stuck.mag && tReset.ammo.currentAmmo === ammo && tReset.ammo.selectedAmmo === ammo,
    autoloaderKeptRounds: !!click && lReset?.ammo?.magCount === stuck.loaderCount,
    autoloaderNotFeeding: !!click && !feeding(lReset) && lReset?.autoloader?.ticksToComplete === 0,
    goneAfterReset: !!click && offeredAfter === false,
    staysReleasedWithoutPower: !!click && feedClick?.clicked === true && releasedThroughout && idleThroughout && tIdle?.ammo?.magCount === stuck.mag && lIdle?.ammo?.magCount === stuck.loaderCount,
    firesWithoutPower: !!click && fired >= 1 && (tFired?.ammo?.magCount ?? magBeforeFire) < magBeforeFire && !reloadingWhileFiring && !feeding(lFired),
    fedWithPowerBack: fullOf(tEnd) && tEnd.isReloading === false && tEnd.ammo.currentAmmo === ammo,
    noErrors: errors.length === 0,
  };
  await h.call('telemetry_stop').catch(() => {});
  return result('reset-reload', TURRET, backend, checks, {
    start, powered, stuck, click, reset: { turret: tReset?.ammo, isReloading: tReset?.isReloading, loader: lReset?.autoloader, loaderAmmo: lReset?.ammo?.magCount },
    idle: { turret: tIdle?.ammo?.magCount, isReloading: tIdle?.isReloading, loader: lIdle?.autoloader }, feedClick,
    fire: { cell, ticked: fireTicked, shots: fired, magBefore: magBeforeFire, magAfter: tFired?.ammo?.magCount, reloadingWhileFiring },
    end: { ticked: s2.ticked, turret: tEnd?.ammo, isReloading: tEnd?.isReloading }, errors: errors.slice(0, 5),
  });
}

export const CASES = {
  feeds,
  'colonist-fills': colonistFills,
  diagonal,
  'wrong-type': wrongType,
  'wrong-calibre': wrongCalibre,
  'replace-full-same-type': replaceFullSameType,
  'power-loss': powerLoss,
  deconstruct,
  'save-load-mid-cycle': saveLoadMidCycle,
  gizmos,
  'select-set': selectSet,
  'empty-command': emptyCommand,
  'reset-reload': resetReload,
};

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const port = Number(args.port || 18620);
  const caseName = args.case || 'feeds';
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
