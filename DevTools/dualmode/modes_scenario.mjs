#!/usr/bin/env node
// Fire modes (Auto / Burst / Single) and aim modes (Aimed / Snapshot / Suppress) of AMC's guns, checked in-game through
// RimTestHarness in either mode (Combat Extended or AMC Standalone); CE mode is the reference. Same command line, retry
// rule and output as feature_scenario.mjs (whose runCli and helpers it uses):
//
//   node DevTools/dualmode/modes_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>]
//
// A turret's modes are read from its gun's fire-mode comp (CompFireModes: CE's with CE, the kernel's without): the
// current fire and aim mode and the modes it offers (AvailableFireModes, AvailableAimModes). Its fire-mode and aim-mode
// commands are found among its gizmos (`gizmos`, as the command card lists them) by their label, which names the
// current mode: with CE, CE's labels (FIRE_LABELS_CE / AIM_LABELS_CE below); without CE, AMC's keys
// AMC_Standalone_FireMode_<mode> and AMC_Standalone_AimMode_<mode> read from Common/Languages/English/Keyed/AMC_Keys.xml.
// A click is `gizmo_click` by the command's index. Every case starts from a fresh quicktest game, paused. "No new
// errors" means no error logged after the case's setup.
//
// Cases:
//   mode-commands  (both) The Flak 38 (Turret_20mmFlak38_Base), the Marder (Turret_20mmSPzMarder_Base), the 155 mm GCT
//                  (Turret_155mmGCT_Base) and the 152 mm Msta (Turret_152mmMsta_Base), the player's, one at a time: the
//                  fire modes offered equal R-PORT 3.2's table (EXPECTED below) and all three aim modes are offered; the
//                  turret starts in the first fire mode offered and in Aimed (every gun's aiAimMode); a fire-mode command
//                  is there exactly when more than one fire mode is offered, an aim-mode command always (one of each at
//                  most); each click of a command moves the mode to the next offered (wrapping round to the first) and
//                  the command's label then names the new mode. No new errors.
//   mode-table     (both) Every one of the 23 turrets whose gun has fire modes (R-PORT 3.2), the player's, one at a time:
//                  the fire modes offered equal the table, all three aim modes are offered, the starting modes are the
//                  first fire mode offered and Aimed, and a fire-mode command is there exactly when more than one fire
//                  mode is offered. The modes and commands per turret are recorded (`table`). No new errors.
//   burst-size     (both) Turret_155mmGCT_Base: its gun has no selectableBurstCounts (Howitzers/155mmGCT.xml: an
//                  empty TurretBarrel comp, so the barrel's "Burst: n" command, which overrides the fire mode in both
//                  modes, is absent). No gun that offers Burst lacks selectable burst counts (every gun with an
//                  aimedBurstShotCount above 1 has them), so Burst's size cannot be seen in game; the GCT offers Auto
//                  and Single. The GCT (FCS, full magazine) is manned by a colonist and ordered onto a held hostile 15
//                  cells away on a clear line; damage off (put back and checked in finally), so the hostile outlives
//                  every burst. Modes set through the fire-mode command. Launches per burst are the launches at the
//                  hostile by the turret or its gunner from the burst's burst_begin to its burst_complete (counted
//                  between the previous burst_complete and this one). Burst 1 in Auto, with the mode switched to Single
//                  right after its first launch: it still fires the verb's count (the switch applies to the next burst;
//                  the verb's shots left are unchanged by the click). Burst 2: 1 launch (Single). During the warm-up
//                  before burst 3 the mode is switched back to Auto: the warm-up left is unchanged by the click, and
//                  burst 3 fires the verb's count. No new errors.
//   modes-save-load (both; Review Focus 4) Turret_20mmFlak38_Base set to Burst and Snapshot through its commands;
//                  Turret_152mmMsta_Base set to Snapshot through its command and its fire-mode field written directly to
//                  AutoFire, a mode its gun does not offer (the state a turret saved by the kernel before fire-mode
//                  rules existed holds). Save, load: the Flak 38 keeps Burst and Snapshot and its commands name them;
//                  the Msta is reset to its first fire mode (Single) and its aiAimMode (Aimed). No new errors from the
//                  save to the end.
//   non-player     (both; Review Focus 5) Another faction's (hostile) Turret_U20mmFlak38_Base and
//                  Turret_U152mmMsta_Base, unmanned: no fire-mode or aim-mode command; Auto / Aimed and Single / Aimed
//                  (the first fire mode offered and aiAimMode). The player's unmanned Turret_U20mmFlak38_Base and the
//                  player's Turret_20mmFlak38_Base manned by a colonist: both commands. A hostile Turret_20mmFlak38_Base
//                  manned by a colonist counts as player-controlled: both commands. Damage off while pawns walk (put
//                  back and checked in finally). No new errors.
//   unavailable-mode (Standalone) Turret_20mmSPzMarder_Base (Auto and Burst; noSingleShot): writing SingleFire to the
//                  comp's CurrentFireMode property (set_member, as any code would) is refused and the mode stays Auto;
//                  the same after the command has moved it to Burst (stays Burst). The harness's turret_fire_mode asking
//                  for SingleFire is refused too (it checks AvailableFireModes itself; recorded). No new errors. (With CE
//                  the comp's property takes any value: CE leaves the check to its callers.)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, freshGame, newErrors, logCursor, spawnGunner, halfSizeOf, placeTurret } from './standalone_fire.mjs';
import { read, compRoot, caseResult, noLaunchResult, clearCell, spawnHeldHostile, startTelemetry, runCli, listOf } from './feature_scenario.mjs';
import { saveAndLoad } from './reload_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KEYS_FILE = path.resolve(HERE, '../../Common/Languages/English/Keyed/AMC_Keys.xml');

const FIRE_MODES = ['AutoFire', 'BurstFire', 'SingleFire'];
const AIM_MODES = ['AimedShot', 'Snapshot', 'SuppressFire'];
// Combat Extended's labels of its mode commands (its Languages/English/Keyed/Keys.xml, CE_<mode>Label).
const FIRE_LABELS_CE = { AutoFire: 'Auto', BurstFire: 'Burst', SingleFire: 'Single' };
const AIM_LABELS_CE = { AimedShot: 'Aimed shot', Snapshot: 'Snapshot', SuppressFire: 'Suppress' };

const FLAK = 'Turret_20mmFlak38_Base';
const U_FLAK = 'Turret_U20mmFlak38_Base';
const MARDER = 'Turret_20mmSPzMarder_Base';
const GCT = 'Turret_155mmGCT_Base';
const MSTA = 'Turret_152mmMsta_Base';
const U_MSTA = 'Turret_U152mmMsta_Base';
const FIRE_MODES_COMP = 'CompFireModes';

const A = 'AutoFire';
const B = 'BurstFire';
const S = 'SingleFire';
// R-PORT 3.2: the fire modes each gun offers with CE (by its turret's def), in the order Auto, Burst, Single.
export const EXPECTED = {
  Turret_20mmFlak38_Base: [A, B, S],
  Turret_20mmSPzMarder_Base: [A, B],
  Turret_25mmSIDAM_Base: [A, B],
  Turret_30mmBMP2_Base: [A, B, S],
  Turret_30mmFV510_Base: [A, B, S],
  Turret_30mmKugelblitz_Base: [A, B, S],
  Turret_37mmFlakM42_Base: [A, B, S],
  Turret_40mmDCA40_Base: [A, B, S],
  Turret_40mmM247_Base: [A, B, S],
  Turret_152mmMsta_Base: [S],
  Turret_155mmGCT_Base: [A, S],
  Turret_100mmModel1953_Base: [S],
  Turret_120mmTAK120_Base: [A, S],
  Turret_127mmMark16_Base: [S],
  Turret_127mmOtobredaC_Base: [A, S],
  Turret_76mmOtomelaraC_Base: [A, S],
  Turret_20mmM61Vulcan_Base: [A],
  Turret_30mmGAU8Avenger_Base: [A],
  Turret_U127mmMark16_Base: [S],
  Turret_U152mmMsta_Base: [S],
  Turret_U20mmFlak38_Base: [A, B, S],
  Turret_U20mmSPzMarder_Base: [A, B],
  Turret_U40mmDCA40_Base: [A, B, S],
};

const FIRST_SHOT_LIMIT = 3000;
const BURST_LIMIT = 1500;
const WARMUP_LIMIT = 1500;
const MAN_TIMEOUT = 1500;

// ------------------------------------------------------------------ helpers

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// AMC's Standalone label of each mode, read from the key file ({} for a key that is not there yet).
function standaloneLabels(prefix, modes) {
  const xml = fs.existsSync(KEYS_FILE) ? fs.readFileSync(KEYS_FILE, 'utf8') : '';
  const out = {};
  for (const m of modes) {
    const hit = new RegExp(`<${prefix}${m}>([^<]*)</${prefix}${m}>`).exec(xml);
    if (hit) out[m] = hit[1];
  }
  return out;
}

/** The label of each fire mode and aim mode on the commands of this backend: {fire: {mode: label}, aim: {mode: label}}. */
export function modeLabels(backend) {
  return backend === 'CE'
    ? { fire: FIRE_LABELS_CE, aim: AIM_LABELS_CE }
    : { fire: standaloneLabels('AMC_Standalone_FireMode_', FIRE_MODES), aim: standaloneLabels('AMC_Standalone_AimMode_', AIM_MODES) };
}

const modeOfLabel = (labels, label) => Object.keys(labels).find((m) => labels[m] === label) ?? null;

/**
 * The turret's mode commands: {fire, aim} (each {index, label, mode} or null, the first found), {fireCount, aimCount}
 * (how many gizmos carry a label of that kind), and every gizmo label (for the facts).
 */
export async function modeCommands(h, id, labels) {
  const gizmos = (await h.call('gizmos', { id })).gizmos;
  const of = (kind) => gizmos.filter((g) => modeOfLabel(labels[kind], g.label) !== null).map((g) => ({ index: g.index, label: g.label, mode: modeOfLabel(labels[kind], g.label) }));
  const fire = of('fire');
  const aim = of('aim');
  return { fire: fire[0] ?? null, aim: aim[0] ?? null, fireCount: fire.length, aimCount: aim.length, labels: gizmos.map((g) => g.label) };
}

/** The gun's modes: {fireMode, aimMode, fireModes, aimModes} (the offered lists null when the comp has none). */
export async function modeState(h, id) {
  const root = compRoot(id, FIRE_MODES_COMP);
  const value = async (p) => read(h, root, p).catch(() => null);
  const fireModes = await value('AvailableFireModes');
  const aimModes = await value('AvailableAimModes');
  return {
    fireMode: String(await value('CurrentFireMode')),
    aimMode: String(await value('CurrentAimMode')),
    fireModes: fireModes === null ? null : listOf(fireModes).map(String),
    aimModes: aimModes === null ? null : listOf(aimModes).map(String),
  };
}

/**
 * Clicks the turret's fire-mode (`kind` 'fire') or aim-mode ('aim') command until the gun is in `wanted`, at most
 * three clicks. Returns {reached, clicks, hadCommand}.
 */
export async function clickModeTo(h, id, labels, kind, wanted) {
  const key = kind === 'fire' ? 'fireMode' : 'aimMode';
  let clicks = 0;
  for (; clicks <= 3; clicks++) {
    if ((await modeState(h, id))[key] === wanted) return { reached: true, clicks, hadCommand: true };
    const cmd = (await modeCommands(h, id, labels))[kind];
    if (!cmd) return { reached: false, clicks, hadCommand: false };
    if (clicks < 3) await h.call('gizmo_click', { id, index: cmd.index });
  }
  return { reached: false, clicks, hadCommand: true };
}

async function spawnTurret(h, def, cell, faction = 'player') {
  const t = await h.call('spawn_thing', { defName: def, x: cell.x, z: cell.z, faction, power: true });
  if (!t?.id) throw new SetupError(`${def} did not spawn: ${JSON.stringify(t)}`);
  return t.id;
}

// A clear cell big enough for the largest of `defs`.
async function cellFor(h, defs, avoid = []) {
  let half = 1;
  for (const d of defs) half = Math.max(half, await halfSizeOf(h, d));
  return clearCell(h, { clearRadius: Math.max(5, half + 1), avoid, apart: 2 * half + 4 });
}

async function damageOff(h) {
  await h.call('set_debug', { field: 'enableDamage', value: false });
}
async function damageOn(h) {
  await h.call('set_debug', { field: 'enableDamage', value: true }).catch(() => {});
  const v = await h.call('get_static', { type: 'Verse.DebugSettings', member: 'enableDamage' }).catch(() => null);
  return String(v?.value) === 'True';
}

async function startCase(port) {
  const h = client(port);
  await freshGame(h);
  await h.call('pause');
  const status = await h.call('status');
  return { h, status, labels: modeLabels(status.backend), cursor: await logCursor(h) };
}

// ------------------------------------------------------------------ mode-commands, mode-table

// One turret's offered modes, starting modes and commands; with `cycle`, every click of each command.
async function inspectTurret(h, labels, def, cell, { cycle }) {
  const id = await spawnTurret(h, def, cell);
  const st = await modeState(h, id);
  const cmds = await modeCommands(h, id, labels);
  const expected = EXPECTED[def];
  const checks = {
    offersTable: same(st.fireModes, expected),
    offersAllAimModes: same(st.aimModes, AIM_MODES),
    startsFirstFireMode: st.fireModes !== null && st.fireMode === st.fireModes[0],
    startsAimed: st.aimMode === 'AimedShot',
    fireCommandIffMany: cmds.fireCount <= 1 && (cmds.fireCount === 1) === ((st.fireModes?.length ?? 0) > 1),
    oneAimCommand: cmds.aimCount === 1,
  };
  const facts = { fireModes: st.fireModes, aimModes: st.aimModes, fireMode: st.fireMode, aimMode: st.aimMode, fireCommand: cmds.fire?.label ?? null, aimCommand: cmds.aim?.label ?? null };
  if (cycle) {
    const clicked = {};
    for (const kind of ['fire', 'aim']) {
      const list = kind === 'fire' ? st.fireModes : st.aimModes;
      const key = kind === 'fire' ? 'fireMode' : 'aimMode';
      if (!cmds[kind] || !list || list.length < 2) continue;
      const seen = [];
      let ok = true;
      for (let i = 1; i <= list.length; i++) {
        const cmd = (await modeCommands(h, id, labels))[kind];
        if (!cmd) { ok = false; break; }
        await h.call('gizmo_click', { id, index: cmd.index });
        const now = (await modeState(h, id))[key];
        const after = (await modeCommands(h, id, labels))[kind];
        seen.push({ mode: now, label: after?.label ?? null });
        ok = ok && now === list[i % list.length] && after?.mode === now;
      }
      clicked[kind] = seen;
      checks[`${kind}ClicksCycle`] = ok;
    }
    facts.clicks = clicked;
  }
  await h.call('destroy_thing', { id }).catch(() => {});
  return { id, checks, facts };
}

async function inspectAll(port, name, defs, { cycle }) {
  const { h, status, labels, cursor } = await startCase(port);
  const cell = await cellFor(h, defs);
  const checks = {};
  const table = {};
  for (const def of defs) {
    const r = await inspectTurret(h, labels, def, cell, { cycle });
    for (const [k, v] of Object.entries(r.checks)) checks[`${def}.${k}`] = v;
    table[def] = r.facts;
  }
  const errors = await newErrors(h, cursor);
  checks.noErrors = errors.length === 0;
  return caseResult(name, status.backend, checks, { cell, table }, errors);
}

const modeCommandsCase = ({ port }) => inspectAll(port, 'mode-commands', [FLAK, MARDER, GCT, MSTA], { cycle: true });
const modeTable = ({ port }) => inspectAll(port, 'mode-table', Object.keys(EXPECTED), { cycle: false });

// ------------------------------------------------------------------ burst-size

// Launches at the target by the turret or its gunner (with CE a manned turret's launcher is its gunner).
const shotsAt = async (h, s) =>
  (await h.call('events', { type: 'launch', limit: 5000 })).events.filter((e) => (e.other_id === s.turretId || (s.gunner != null && e.other_id === s.gunner)) && e.target_id === s.target);
const eventsOf = async (h, type, id) => (await h.call('events', { type, id, limit: 5000 })).events;

// Ticks `step` at a time until done() or `limit` ticks; returns the ticks run.
async function tickUntil(h, limit, step, done) {
  let ticked = 0;
  while (ticked < limit) {
    await h.tick(step);
    ticked += step;
    if (await done()) break;
  }
  return ticked;
}

// The next burst_complete of the turret after `afterTick`, ticking one tick at a time (null after `limit`).
async function nextComplete(h, turretId, afterTick, limit = BURST_LIMIT) {
  let complete = null;
  await tickUntil(h, limit, 1, async () => (complete = (await eventsOf(h, 'burst_complete', turretId)).find((e) => e.tick > afterTick) ?? null) !== null);
  return complete;
}

// Launches at the target in the burst that ended with `complete`: from the turret's last burst_begin on or before the
// burst's first launch, after the previous burst_complete, up to `complete`.
async function burstLaunches(h, s, prevCompleteTick, complete) {
  const turretId = s.turretId;
  const shots = (await shotsAt(h, s)).filter((e) => e.tick > prevCompleteTick && e.tick <= complete.tick);
  const begins = (await eventsOf(h, 'burst_begin', turretId)).filter((e) => e.tick > prevCompleteTick && e.tick <= complete.tick);
  return { count: shots.length, beginTick: begins.length ? begins[0].tick : null, ticks: shots.map((e) => e.tick) };
}

async function burstSize({ port }) {
  const { h, status, labels, cursor } = await startCase(port);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await burstSizeRun(h, status, labels, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  const errors = await newErrors(h, cursor);
  return caseResult('burst-size', status.backend, { ...r.checks, damageRestored: restored, noErrors: errors.length === 0 }, r.facts, errors);
}

async function burstSizeRun(h, status, labels, cursor) {
  const p = await placeTurret(h, GCT);
  const turretId = p.turret.id;
  await h.call('pause');
  const ammo = (await h.thing(turretId))?.turret?.ammo?.currentAmmo;
  if (!ammo) throw new SetupError(`${GCT} reports no current ammo`);
  await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
  const verbBurst = Number(await read(h, `thing:${turretId}`, 'AttackVerb.verbProps.burstShotCount'));
  const barrelBurst = await read(h, compRoot(turretId, 'CompTurretBarrel'), 'GetCurrentBurstCount()').catch(() => null);
  const start = await modeState(h, turretId);
  const toAuto = await clickModeTo(h, turretId, labels, 'fire', 'AutoFire');
  // The GCT is mannable (its parent def's CompMannable): a colonist mans it from just outside its footprint, behind it.
  let gunner = null;
  if ((await h.thing(turretId)).comps.includes('CompMannable')) {
    const behind = p.dir.z === 0 ? { x: p.turret.x - p.dir.x * (p.half + 2), z: p.turret.z } : { x: p.turret.x, z: p.turret.z - p.dir.z * (p.half + 2) };
    const colonist = await spawnGunner(h, behind);
    const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: MAN_TIMEOUT });
    if (!m.manned) throw new SetupError(`man_turret did not man ${GCT}: ${JSON.stringify(m)}`);
    await h.call('pause');
    gunner = m.pawnId;
  }
  await startTelemetry(h, 'modes_scenario-burst-size');
  const pawn = await spawnHeldHostile(h, p.target);
  if (gunner !== null) await h.call('turret_order_attack', { id: turretId, targetId: pawn.id });
  const s = { backend: status.backend, cursor, turretId, gunner, target: pawn.id, ammoDef: ammo, mag0: null };
  const facts = { turret: GCT, gunner, target: p.target, distance: p.distance, verbBurst, barrelBurstOverride: barrelBurst, offered: start.fireModes, startMode: start.fireMode };

  // Burst 1: Auto; switched to Single right after its first launch.
  let first = null;
  const ticked = await tickUntil(h, FIRST_SHOT_LIMIT, 1, async () => (first = (await shotsAt(h, s))[0] ?? null) !== null);
  if (!first) {
    return { noLaunch: await noLaunchResult(h, 'burst-size', status.backend, s, ticked, facts) };
  }
  const shotsLeftBefore = Number(await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft'));
  const toSingle = await clickModeTo(h, turretId, labels, 'fire', 'SingleFire');
  const shotsLeftAfter = Number(await read(h, `thing:${turretId}`, 'AttackVerb.burstShotsLeft'));
  const c1 = await nextComplete(h, turretId, first.tick - 1);
  const b1 = c1 ? await burstLaunches(h, s, -1, c1) : null;

  // Burst 2: Single.
  const c2 = c1 ? await nextComplete(h, turretId, c1.tick, BURST_LIMIT * 2) : null;
  const b2 = c2 ? await burstLaunches(h, s, c1.tick, c2) : null;

  // Burst 3: switched back to Auto during its warm-up.
  let warm = null;
  if (c2) await tickUntil(h, WARMUP_LIMIT, 1, async () => (warm = Number(await read(h, `thing:${turretId}`, 'burstWarmupTicksLeft'))) > 0);
  const warmBefore = warm;
  const toAutoAgain = warm > 0 ? await clickModeTo(h, turretId, labels, 'fire', 'AutoFire') : null;
  const warmAfter = Number(await read(h, `thing:${turretId}`, 'burstWarmupTicksLeft'));
  const c3 = c2 && warm > 0 ? await nextComplete(h, turretId, c2.tick, BURST_LIMIT * 2) : null;
  const b3 = c3 ? await burstLaunches(h, s, c2.tick, c3) : null;
  await h.call('telemetry_stop').catch(() => {});

  const checks = {
    offersAutoAndSingle: same(start.fireModes, ['AutoFire', 'SingleFire']),
    noBarrelOverride: barrelBurst === null || Number(barrelBurst) === -1,
    setAuto: toAuto.reached,
    switchedMidBurst: toSingle.reached,
    clickKeepsShotsLeft: shotsLeftAfter === shotsLeftBefore,
    autoBurstIsVerbCount: b1?.count === verbBurst,
    singleBurstIsOne: b2?.count === 1,
    warmingUpBeforeBurst3: warmBefore > 0,
    switchedDuringWarmup: toAutoAgain?.reached === true,
    clickKeepsWarmup: warmAfter === warmBefore,
    autoAgainIsVerbCount: b3?.count === verbBurst,
  };
  return { checks, facts: { ...facts, shotsLeftBefore, shotsLeftAfter, warmBefore, warmAfter, bursts: [b1, b2, b3], completes: [c1?.tick ?? null, c2?.tick ?? null, c3?.tick ?? null], held: (await h.thing(pawn.id))?.pawn?.downed === false } };
}

// ------------------------------------------------------------------ modes-save-load

async function modesSaveLoad({ port }) {
  const { h, status, labels, cursor } = await startCase(port);
  const c1 = await cellFor(h, [FLAK]);
  const c2 = await cellFor(h, [MSTA], [c1]);
  const flak = await spawnTurret(h, FLAK, c1);
  const msta = await spawnTurret(h, MSTA, c2);
  const flakBurst = await clickModeTo(h, flak, labels, 'fire', 'BurstFire');
  const flakSnap = await clickModeTo(h, flak, labels, 'aim', 'Snapshot');
  const mstaSnap = await clickModeTo(h, msta, labels, 'aim', 'Snapshot');
  // The field behind CurrentFireMode (CE's currentFireModeInt, the kernel's currentFireMode), written past the property.
  const field = status.backend === 'CE' ? 'currentFireModeInt' : 'currentFireMode';
  await h.call('set_member', { root: compRoot(msta, FIRE_MODES_COMP), path: field, value: 'AutoFire' });
  const before = { flak: await modeState(h, flak), msta: await modeState(h, msta) };
  const saveCursor = await logCursor(h);
  const ticks = await saveAndLoad(h);
  const after = { flak: await modeState(h, flak), msta: await modeState(h, msta) };
  const flakCmds = await modeCommands(h, flak, labels);
  const errors = await newErrors(h, saveCursor);
  const setupErrors = await newErrors(h, cursor);
  const checks = {
    setBeforeSave: flakBurst.reached && flakSnap.reached && mstaSnap.reached && before.msta.fireMode === 'AutoFire',
    flakKeepsBurst: after.flak.fireMode === 'BurstFire',
    flakKeepsSnapshot: after.flak.aimMode === 'Snapshot',
    commandsNameKeptModes: flakCmds.fire?.mode === 'BurstFire' && flakCmds.aim?.mode === 'Snapshot',
    mstaResetToFirstFireMode: after.msta.fireMode === 'SingleFire',
    mstaResetToAiAimMode: after.msta.aimMode === 'AimedShot',
    noErrorsOnSaveLoad: errors.length === 0,
  };
  return caseResult('modes-save-load', status.backend, checks, { before, after, flakCommands: { fire: flakCmds.fire, aim: flakCmds.aim }, saveLoadTicks: ticks, setupErrors: setupErrors.slice(0, 5) }, errors);
}

// ------------------------------------------------------------------ non-player

async function nonPlayer({ port }) {
  const { h, status, labels, cursor } = await startCase(port);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await nonPlayerRun(h, labels);
  } finally {
    restored = await damageOn(h);
  }
  const errors = await newErrors(h, cursor);
  return caseResult('non-player', status.backend, { ...r.checks, damageRestored: restored, noErrors: errors.length === 0 }, r.facts, errors);
}

async function mannedBy(h, def, cell, faction) {
  const half = await halfSizeOf(h, def);
  const id = await spawnTurret(h, def, cell, faction);
  const colonist = await spawnGunner(h, { x: cell.x, z: cell.z - (half + 2) });
  const m = await h.call('man_turret', { id, pawnId: colonist.id, timeoutTicks: MAN_TIMEOUT });
  if (!m.manned) throw new SetupError(`man_turret did not man the ${faction} ${def}: ${JSON.stringify(m)}`);
  await h.call('pause');
  return id;
}

async function nonPlayerRun(h, labels) {
  const used = [];
  const next = async (def) => { const c = await cellFor(h, [def], used); used.push(c); return c; };
  // Manned turrets first (their gunners walk while the game ticks); the unmanned hostile ones are read without ticking.
  const playerManned = await mannedBy(h, FLAK, await next(FLAK), 'player');
  const hostileManned = await mannedBy(h, FLAK, await next(FLAK), 'hostile');
  const playerUnmanned = await spawnTurret(h, U_FLAK, await next(U_FLAK));
  const hostileFlak = await spawnTurret(h, U_FLAK, await next(U_FLAK), 'hostile');
  const hostileMsta = await spawnTurret(h, U_MSTA, await next(U_MSTA), 'hostile');
  const look = async (id) => ({ faction: await read(h, `thing:${id}`, 'Faction.Name').catch(() => null), ...(await modeState(h, id)), commands: await modeCommands(h, id, labels) });
  const t = {
    hostileFlak: await look(hostileFlak),
    hostileMsta: await look(hostileMsta),
    playerUnmanned: await look(playerUnmanned),
    playerManned: await look(playerManned),
    hostileManned: await look(hostileManned),
  };
  const none = (x) => x.commands.fireCount === 0 && x.commands.aimCount === 0;
  const both = (x) => x.commands.fireCount === 1 && x.commands.aimCount === 1;
  const checks = {
    hostileFlakNoCommands: none(t.hostileFlak),
    hostileFlakDefaults: t.hostileFlak.fireMode === 'AutoFire' && t.hostileFlak.aimMode === 'AimedShot',
    hostileMstaNoCommands: none(t.hostileMsta),
    hostileMstaDefaults: t.hostileMsta.fireMode === 'SingleFire' && t.hostileMsta.aimMode === 'AimedShot',
    playerUnmannedCommands: both(t.playerUnmanned),
    playerMannedCommands: both(t.playerManned),
    hostileMannedByColonistCommands: both(t.hostileManned),
  };
  const facts = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { faction: v.faction, fireMode: v.fireMode, aimMode: v.aimMode, fire: v.commands.fire?.label ?? null, aim: v.commands.aim?.label ?? null }]));
  return { checks, facts };
}

// ------------------------------------------------------------------ unavailable-mode

async function unavailableMode({ port }) {
  const { h, status, labels, cursor } = await startCase(port);
  const id = await spawnTurret(h, MARDER, await cellFor(h, [MARDER]));
  const root = compRoot(id, FIRE_MODES_COMP);
  const start = await modeState(h, id);
  const set1 = await h.call('set_member', { root, path: 'CurrentFireMode', value: 'SingleFire' }).catch((e) => ({ error: e.message }));
  const afterSet1 = (await modeState(h, id)).fireMode;
  const toBurst = await clickModeTo(h, id, labels, 'fire', 'BurstFire');
  const set2 = await h.call('set_member', { root, path: 'CurrentFireMode', value: 'SingleFire' }).catch((e) => ({ error: e.message }));
  const afterSet2 = (await modeState(h, id)).fireMode;
  const harness = await h.call('turret_fire_mode', { id, mode: 'SingleFire' }).then((v) => ({ accepted: v.fireMode })).catch((e) => ({ refused: String(e.message).slice(0, 200) }));
  const afterHarness = (await modeState(h, id)).fireMode;
  const errors = await newErrors(h, cursor);
  const checks = {
    singleNotOffered: same(start.fireModes, ['AutoFire', 'BurstFire']),
    refusedFromAuto: start.fireMode === 'AutoFire' && afterSet1 === 'AutoFire',
    movedToBurst: toBurst.reached,
    refusedFromBurst: afterSet2 === 'BurstFire',
    harnessRefused: !!harness.refused && afterHarness === 'BurstFire',
    noErrors: errors.length === 0,
  };
  return caseResult('unavailable-mode', status.backend, checks, { start, set1, afterSet1, set2, afterSet2, harness, afterHarness }, errors);
}

// ------------------------------------------------------------------ cases, CLI

const BOTH = ['ce', 'standalone'];
export const CASES = {
  'mode-commands': { run: modeCommandsCase, modes: BOTH },
  'mode-table': { run: modeTable, modes: BOTH },
  'burst-size': { run: burstSize, modes: BOTH },
  'modes-save-load': { run: modesSaveLoad, modes: BOTH },
  'non-player': { run: nonPlayer, modes: BOTH },
  'unavailable-mode': { run: unavailableMode, modes: ['standalone'] },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES, { tmpPrefix: 'amc-modes-' });
