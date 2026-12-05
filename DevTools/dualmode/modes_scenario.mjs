#!/usr/bin/env node
// Fire modes (Auto / Burst / Single) and aim modes (Aimed / Snapshot / Suppress) of AMC's guns, checked in-game through
// RimTestHarness in either mode (Combat Extended or AMC Standalone); CE mode is the reference. Same command line, retry
// rule and output as feature_scenario.mjs (whose runCli and helpers it uses):
//
//   node DevTools/dualmode/modes_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>] [--record-reference]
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
//                  burst 3 fires the verb's count. Then the unmanned Flak 38 (Turret_U20mmFlak38_Base) on its own
//                  placement: its barrel's selectable burst counts (the def's TurretBarrelExtension list) are emptied with
//                  set_member for the step and put back in finally (the restore is checked), so the barrel overrides
//                  nothing; set to Burst through its command, one burst at a held hostile fires the gun's
//                  aimedBurstShotCount (2; docs/TODO.md 64). No new errors.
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
// Warm-up, aiming time and burst pacing (times in ticks from telemetry). Each turret is the player's, with FCS when it
// takes one and a full magazine, placed with a clear line AIM_DISTANCE (30) cells long, its top turned along it, and
// manned by a colonist from behind when mannable; damage is off (put back and checked in finally); hostiles are held.
// CE mode is the reference: --record-reference with --mode=ce writes the CE run's medians of first-shot-timing,
// burst-pacing, aim-after-turn and aim-distance (when the CE run passes),
// the date and the HEAD commit to baseline/modes_timing.ce.json, and a Standalone run compares with that file.
//   first-shot-timing (both) The unmanned Flak 38, the Marder and the 152 mm Msta (Turret_U20mmFlak38_Base,
//                  Turret_20mmSPzMarder_Base, Turret_152mmMsta_Base), one after the other. A trial: a hostile at the
//                  line's end; ticks from the turret's first target_change to it to its first launch at it; then the
//                  hostile is removed and the turret left idle. `fresh`: 5 trials, each on a new turret in Aimed (its
//                  starting mode), which has never fired; then on the last of them 5 trials in Snapshot and 5 in Aimed
//                  (a turret that has fired: Combat Extended shortens the aiming of a gun that fires again in about the
//                  same direction, by half after a burst of several shots, by a quarter after one shot; Standalone/Modes/
//                  AimDelay.Repeated). Fresh Aimed minus Snapshot (medians) is within 10 of the aiming time at 30 cells
//                  (aimDelayTicks: 93) in both modes; without CE each median is within 20 of CE's (vanilla's turret looks
//                  for a target every 15 ticks, CE's every tick). The turret's numbers (gun warmupTime and
//                  defaultCooldownTime, building turretBurstWarmupTime and turretBurstCooldownTime, FCS multipliers) and
//                  the warm-up set at the target change are recorded. No new errors.
//   burst-pacing   (both) The same three turrets in their starting aim mode (Aimed), each firing at one held hostile
//                  for 5 pauses between bursts: ticks from each burst_complete to the next burst_begin (with an aimed
//                  burst that is the warm-up's end, where the aiming starts) and to the next launch; medians within 20
//                  of CE's, and the cooldown each burst_complete sets equal to CE's. No new errors.
//   aim-save-load  (Standalone; Review Focus 4) The unmanned Flak 38 in Aimed: saved 20 ticks into its aiming time,
//                  loaded: it fires at that hostile exactly the saved warm-up left (+-2 ticks) after the save, so the
//                  aim was kept (a lost aim would aim again, a lost warm-up fire at once), which is within the remaining
//                  delay + 60; the state read after the load is recorded (the loaded game runs until it is paused and
//                  may have fired by then); no errors from the save on.
//   aim-interrupts (both) Each step lets the unmanned Flak 38 start aiming at a held hostile, then: `lost` the hostile
//                  is removed: no launch within the warm-up left + 60, and a new hostile there is fired at; `hold` hold
//                  fire is clicked: no launch in that window, and once released it fires; `swap` the aim mode is clicked
//                  to Snapshot: it fires within the warm-up left + 30 (then Aimed again); `reload` the turret's
//                  isReloading flag is set (what every reload sets): no launch on a tick the flag is up, and with the
//                  flag cleared it fires. (A real reload is not started: phase 3's reload cases start one through a
//                  hauler's or gunner's own work scan, whose moment cannot be put inside a 46-93 tick aim cheaply; the
//                  kernel's 300-tick check clears a flag no reload is behind.) Then a manned Flak 38 (Turret_20mmFlak38_Base): `forced` a second hostile is
//                  ordered as its target (turret_order_attack): every launch in the next 600 ticks is at it; `leaves`
//                  its gunner is ordered away (Goto): no launch on a tick it is not manned, and manned again it fires.
//                  What each mode does beyond that (how long until the next shot, whether the next burst aims) is
//                  recorded. No new errors.
//   aim-after-turn (both) The unmanned Flak 38 (three-shot bursts: the barrel's "Burst: 3") and the unmanned 152 mm
//                  Msta (Turret_U152mmMsta_Base, one shot a burst), Aimed. A trial: a whole burst at a held hostile A
//                  straight ahead (0, 30), then one at B: 50.4 degrees off at (23, 19), 30.0 degrees off at (15, 26), or
//                  1.9 degrees off at (1, 30) (the control); the aim of B's burst is the ticks from its first burst_begin
//                  (the warm-up's end) to its first launch. 5 trials per turn and turret; without CE each median is
//                  within 20 of CE's (first-shot-timing's tolerance). The layout may be turned by quarter turns; when no
//                  cell has four tree-free lines, trees between the turret and the targets are accepted (treesAllowed).
//   aim-distance   (both) The whole aim of a new unmanned Flak 38 (never fired) at 10 and at 65 cells (its range is
//                  70), 5 trials each, measured as in aim-after-turn: the median equals aimDelayTicks (+-2) in both
//                  modes and, without CE, is within 20 of CE's.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { SetupError, client, freshGame, newErrors, logCursor, spawnGunner, halfSizeOf, placeTurret, clearLine } from './standalone_fire.mjs';
import { read, compRoot, caseResult, noLaunchResult, clearCell, spawnHeldHostile, startTelemetry, runCli, parseArgs, listOf, lineCells, openCell } from './feature_scenario.mjs';
import { saveAndLoad } from './reload_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGS = parseArgs();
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
  let flak = null;
  try {
    await damageOff(h);
    r = await burstSizeRun(h, status, labels, cursor);
    if (!r.noLaunch) flak = await flakBurstMode(h, status, labels, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  if (flak.noLaunch) return flak.noLaunch;
  const errors = await newErrors(h, cursor);
  return caseResult('burst-size', status.backend, { ...r.checks, ...flak.checks, damageRestored: restored, noErrors: errors.length === 0 }, { ...r.facts, flak38: flak.facts }, errors);
}

// Burst mode's own size, seen on the unmanned Flak 38 with its barrel's "Burst: n" counts emptied for the step (the
// barrel extension is the def's: the same numbers are put back in finally and the restore is checked). In Burst, one
// burst at a held hostile; its launches are counted as above.
async function flakBurstMode(h, status, labels, cursor) {
  const p = await placeTurret(h, U_FLAK);
  const turretId = p.turret.id;
  await h.call('pause');
  const ammo = (await h.thing(turretId))?.turret?.ammo?.currentAmmo;
  if (!ammo) throw new SetupError(`${U_FLAK} reports no current ammo`);
  await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
  const barrel = compRoot(turretId, 'CompTurretBarrel');
  const counts = 'Extension.selectableBurstCounts';
  const original = listOf(await read(h, barrel, counts));
  if (!original.length) throw new SetupError(`${U_FLAK}'s barrel has no selectable burst counts to empty`);
  const aimedBurst = Number(await read(h, compRoot(turretId, FIRE_MODES_COMP), 'Props.aimedBurstShotCount'));
  const verbBurst = Number(await read(h, `thing:${turretId}`, 'AttackVerb.verbProps.burstShotCount'));
  let out;
  let listRestored = false;
  let pawn = null;
  try {
    await h.call('set_member', { root: barrel, path: counts, value: [] });
    const override = Number(await read(h, barrel, 'GetCurrentBurstCount()'));
    const toBurst = await clickModeTo(h, turretId, labels, 'fire', 'BurstFire');
    await startTelemetry(h, 'modes_scenario-burst-size-flak38');
    pawn = await spawnHeldHostile(h, p.target);
    const s = { backend: status.backend, cursor, turretId, gunner: null, target: pawn.id, ammoDef: ammo, mag0: null };
    const facts = { turret: U_FLAK, target: p.target, distance: p.distance, selectableBurstCounts: original, aimedBurstShotCount: aimedBurst, verbBurst, barrelOverrideEmptied: override };
    let first = null;
    const ticked = await tickUntil(h, FIRST_SHOT_LIMIT, 5, async () => (first = (await shotsAt(h, s))[0] ?? null) !== null);
    if (!first) {
      out = { noLaunch: await noLaunchResult(h, 'burst-size', status.backend, s, ticked, facts) };
    } else {
      const c = await nextComplete(h, turretId, first.tick - 1);
      const b = c ? await burstLaunches(h, s, -1, c) : null;
      out = {
        checks: {
          flakEmptiedHasNoBarrelOverride: override === -1,
          flakSetBurst: toBurst.reached,
          flakBurstIsAimedBurstCount: b?.count === aimedBurst,
        },
        facts: { ...facts, burst: b, complete: c?.tick ?? null },
      };
    }
    await h.call('telemetry_stop').catch(() => {});
  } finally {
    await h.call('set_member', { root: barrel, path: counts, value: original }).catch(() => {});
    listRestored = same(listOf(await read(h, barrel, counts).catch(() => null)), original);
    for (const id of [pawn?.id, turretId]) if (id != null) await h.call('destroy_thing', { id }).catch(() => {});
  }
  if (out.noLaunch) return out;
  return { checks: { ...out.checks, flakBurstCountsRestored: listRestored }, facts: out.facts };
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
  // When burst 3 is missing: how the turret and the hostile stand, and the turret's last state changes.
  const stuck = c2 && warm > 0 && !c3 ? {
    pawn: (await h.thing(pawn.id).catch(() => null))?.pawn ?? null,
    // The vanilla turret drops its target mid-burst only when it stops being active, manned or unstunned.
    gunner: gunner === null ? null : await h.thing(gunner).catch(() => null),
    manned: await read(h, compRoot(turretId, 'CompMannable'), 'MannedNow').catch(() => null),
    active: await read(h, `thing:${turretId}`, 'Active').catch(() => null),
    stunned: await read(h, `thing:${turretId}`, 'IsStunned').catch(() => null),
    brokenDown: await read(h, compRoot(turretId, 'CompBreakdownable'), 'BrokenDown').catch(() => null),
    verbState: await read(h, `thing:${turretId}`, 'AttackVerb.state').catch(() => null),
    target: await read(h, `thing:${turretId}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null),
    warmup: await read(h, `thing:${turretId}`, 'burstWarmupTicksLeft').catch(() => null),
    cooldown: await read(h, `thing:${turretId}`, 'burstCooldownTicksLeft').catch(() => null),
    timeline: await h.call('turret_timeline', { id: turretId, limit: 40, sinceTick: c2.tick }).catch((e) => String(e.message)),
  } : null;
  // Read while the hostile still exists (it is removed below): standing, not downed.
  const held = (await h.thing(pawn.id).catch(() => null))?.pawn?.downed === false;
  await h.call('telemetry_stop').catch(() => {});
  // Out of the way of the Flak 38 step that follows (it must not shoot at this hostile).
  for (const id of [pawn.id, turretId, gunner]) if (id != null) await h.call('destroy_thing', { id }).catch(() => {});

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
  return { checks, facts: { ...facts, shotsLeftBefore, shotsLeftAfter, warmBefore, warmAfter, bursts: [b1, b2, b3], completes: [c1?.tick ?? null, c2?.tick ?? null, c3?.tick ?? null], stuck, held } };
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

// ------------------------------------------------------------------ warm-up, aiming time and burst pacing

const AIM_DISTANCE = 30;
const TIMING_TURRETS = [U_FLAK, MARDER, MSTA];
const TIMING_TRIALS = 5;
const PACING_GAPS = 5;
// Vanilla's turret looks for a target every 15 ticks, Combat Extended's every tick.
const TIMING_TOLERANCE = 20;
const AIM_TOLERANCE = 10;
const IDLE_LIMIT = 2500;
const PACING_LIMIT = 6000;
const AIM_LIMIT = 1200;
const SAVE_LOAD_MARGIN = 60;
const TIMING_REFERENCE = path.join(HERE, 'baseline', 'modes_timing.ce.json');
const DIRS = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];
// The top's heading for a target in each direction (0 = north, as the turret top's CurRotation).
const headingOf = (d) => (d.z === 1 ? 0 : d.x === 1 ? 90 : d.z === -1 ? 180 : 270);

/** Aimed Shot's aiming time at `cells` (Standalone/Modes/AimDelay.cs: 30 ticks at 0 cells, 240 at 100 and beyond, linear, truncated). */
export const aimDelayTicks = (cells) => Math.trunc(30 + 210 * Math.min(1, Math.max(0, cells / 100)));

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};
const within = (a, b, tol) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

function readTimingReference() {
  try { return JSON.parse(fs.readFileSync(TIMING_REFERENCE, 'utf8')); } catch { return null; }
}
function gitCommit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim(); } catch { return null; }
}
// Writes one case's CE medians into the reference file (the other case's part is kept).
function recordTimingReference(caseName, values) {
  const ref = readTimingReference() ?? {};
  ref[caseName] = { ...values, recorded: new Date().toISOString().slice(0, 10), recordedOnTree: gitCommit() };
  ref.note = 'recordedOnTree is the HEAD commit a part was recorded on; the scenario script may have been uncommitted then';
  ref.command = 'node DevTools/dualmode/modes_scenario.mjs --mode=ce --case=first-shot-timing,burst-pacing,aim-after-turn,aim-distance --record-reference';
  fs.writeFileSync(TIMING_REFERENCE, `${JSON.stringify(ref, null, 2)}\n`);
  return ref[caseName];
}
function ceReference(caseName) {
  const ref = readTimingReference()?.[caseName];
  if (!ref) throw new SetupError(`no CE reference for ${caseName} in ${path.relative(process.cwd(), TIMING_REFERENCE)}: record it with --mode=ce --case=${caseName} --record-reference`);
  return ref;
}

/**
 * Places `def` (the player's, powered, FCS, a full magazine of its current ammo) on a cell with a clear line `distance`
 * cells long in one of four directions (north first), its top turned to face along that line, and mans it with a
 * colonist from behind when it is mannable. Returns {turretId, gunner, target (cell), dir, cell, half}.
 */
async function placeForTiming(h, def, distance, avoid = []) {
  const st = await h.call('status');
  const tally = { seeds: 0, noSeed: 0, findCellErrors: [] };
  const half = await halfSizeOf(h, def);
  const fractions = [3, 2, 4, 1, 5].map((f) => f / 6);
  for (const strict of [true, false]) {
    for (const fx of fractions) {
      for (const fz of fractions) {
        const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 20, clearRadius: Math.max(5, half + 1) }).catch((e) => { tally.findCellErrors.push(String(e.message).slice(0, 120)); return null; });
        if (!c) { tally.noSeed++; continue; }
        if (avoid.some((a) => Math.max(Math.abs(a.x - c.x), Math.abs(a.z - c.z)) < distance + 10)) continue;
        tally.seeds++;
        for (const d of DIRS) {
          const target = await clearLine(h, st.mapSize, c, d, distance, strict, half + 1);
          if (!target) continue;
          const turretId = await spawnTurret(h, def, c);
          await h.call('turret_fcs', { id: turretId }).catch(() => {});
          const ammo = (await h.thing(turretId))?.turret?.ammo?.currentAmmo;
          if (!ammo) throw new SetupError(`${def} reports no current ammo`);
          await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
          await h.call('set_member', { root: `thing:${turretId}`, path: 'NonSnapTurretRot', value: headingOf(d) });
          await h.call('set_member', { root: `thing:${turretId}`, path: 'top.CurRotation', value: headingOf(d) });
          let gunner = null;
          if ((await h.thing(turretId)).comps.includes('CompMannable')) {
            const colonist = await spawnGunner(h, { x: c.x - d.x * (half + 2), z: c.z - d.z * (half + 2) });
            const m = await h.call('man_turret', { id: turretId, pawnId: colonist.id, timeoutTicks: MAN_TIMEOUT });
            if (!m.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(m)}`);
            gunner = m.pawnId;
          }
          await h.call('pause');
          return { def, turretId, gunner, target, dir: d, cell: c, half, ammo };
        }
      }
    }
  }
  throw new SetupError(`no cell with a clear ${distance}-cell line for ${def} (seed cells tried ${tally.seeds}, none found ${tally.noSeed}${tally.findCellErrors.length ? `, find_cell errors: ${[...new Set(tally.findCellErrors)].join(' | ')}` : ''}; map ${st.mapSize.x}x${st.mapSize.z})`);
}

// Every launch by the turret or its gunner, whatever its target.
const launchesOf = async (h, s) =>
  (await h.call('events', { type: 'launch', limit: 5000 })).events.filter((e) => e.other_id === s.turretId || (s.gunner != null && e.other_id === s.gunner));

// The warm-up the turret held at `tick` (its first telemetry sample at or after it; samples are edge-triggered, and a
// target change writes one).
async function warmupAt(h, turretId, tick) {
  const r = await h.call('telemetry_sql', { sql: `SELECT warmup FROM turret_samples WHERE id = ${turretId} AND tick >= ${tick} ORDER BY tick, rowid LIMIT 1` });
  return r.rows[0]?.warmup ?? null;
}

// Ticks until the turret has no target, is not bursting and its cooldown is over; returns the ticks run (null: still busy).
async function waitIdle(h, turretId) {
  const idle = async () => {
    const t = `thing:${turretId}`;
    const target = await read(h, t, 'CurrentTarget.IsValid').catch(() => null);
    const state = String(await read(h, t, 'AttackVerb.state').catch(() => ''));
    const cool = Number(await read(h, t, 'burstCooldownTicksLeft').catch(() => 0));
    return target === false && state !== 'Bursting' && cool <= 0;
  };
  if (await idle()) return 0;
  let ok = false;
  const ticked = await tickUntil(h, IDLE_LIMIT, 5, async () => (ok = await idle()));
  return ok ? ticked : null;
}

// The verb's aiming flag: the kernel's isAiming, Combat Extended's _isAiming (read by name; null when there is none).
async function aimingNow(h, s) {
  const field = s.backend === 'CE' ? '_isAiming' : 'isAiming';
  const v = await read(h, `thing:${s.turretId}`, `AttackVerb.${field}`).catch(() => null);
  return v === null ? null : v === true;
}

// One trial: a held hostile at the turret's target cell; ticks from the turret's target change to that hostile to its
// first launch at it. The hostile is then removed and the turret left idle.
async function firstShotTrial(h, s) {
  const pawn = await spawnHeldHostile(h, s.target);
  const t = { ...s, target: pawn.id };
  let first = null;
  const ticked = await tickUntil(h, FIRST_SHOT_LIMIT, 5, async () => (first = (await shotsAt(h, t))[0] ?? null) !== null);
  const change = (await eventsOf(h, 'target_change', s.turretId)).find((e) => e.other_id === pawn.id) ?? null;
  const warmup = change ? await warmupAt(h, s.turretId, change.tick) : null;
  await h.call('destroy_thing', { id: pawn.id }).catch(() => {});
  const idle = await waitIdle(h, s.turretId);
  return { pawn: pawn.id, change: change?.tick ?? null, launch: first?.tick ?? null, ticks: first && change ? first.tick - change.tick : null, warmupAtChange: warmup, ticked, idle };
}

// What the turret's numbers are: the gun verb's warmupTime and defaultCooldownTime, the building's turretBurstWarmupTime
// and turretBurstCooldownTime (as loaded, after any setup), the FCS's multipliers.
async function timingNumbers(h, id) {
  const t = `thing:${id}`;
  const val = async (root, p) => read(h, root, p, 2).catch(() => null);
  return {
    gunWarmupTime: await val(t, 'AttackVerb.verbProps.warmupTime'),
    gunDefaultCooldownTime: await val(t, 'AttackVerb.verbProps.defaultCooldownTime'),
    buildingWarmup: await val(t, 'def.building.turretBurstWarmupTime'),
    buildingCooldown: await val(t, 'def.building.turretBurstCooldownTime'),
    fcsAimTimeMultiplier: await val(compRoot(id, 'CompTurretFCS'), 'ActiveStats.aimTimeMultiplier'),
    fcsCooldownMultiplier: await val(compRoot(id, 'CompTurretFCS'), 'ActiveStats.cooldownMultiplier'),
  };
}

// Runs `body(h, status, labels, cursor)` in a fresh paused game with damage off (put back and checked in finally).
async function withDamageOff(port, name, body) {
  const { h, status, labels, cursor } = await startCase(port);
  let restored = null;
  let r;
  try {
    await damageOff(h);
    r = await body(h, status, labels, cursor);
  } finally {
    restored = await damageOn(h);
  }
  if (r.noLaunch) return r.noLaunch;
  const errors = await newErrors(h, cursor);
  return caseResult(name, status.backend, { ...r.checks, damageRestored: restored, noErrors: errors.length === 0 }, r.facts, errors);
}

const removeTurret = async (h, s) => {
  for (const id of [s.turretId, s.gunner]) if (id != null) await h.call('destroy_thing', { id }).catch(() => {});
};

// ------------------------------------------------------------------ first-shot-timing

async function firstShotTiming({ port }) {
  return withDamageOff(port, 'first-shot-timing', async (h, status, labels, cursor) => {
    const ref = status.backend === 'CE' ? null : ceReference('first-shot-timing');
    const checks = {};
    const facts = { distance: AIM_DISTANCE, aimDelayTicks: aimDelayTicks(AIM_DISTANCE), turrets: {} };
    const medians = {};
    const noLaunch = async (s, t, extra) => ({ noLaunch: await noLaunchResult(h, 'first-shot-timing', status.backend, { ...s, target: t.pawn }, t.ticked, extra) });
    for (const def of TIMING_TURRETS) {
      // A new turret's first aimed burst: the whole aiming time (each trial on a turret that has never fired).
      const fresh = [];
      let p = null;
      for (let i = 0; i < TIMING_TRIALS; i++) {
        if (p) await removeTurret(h, { turretId: p.turretId, gunner: p.gunner });
        p = await placeForTiming(h, def, AIM_DISTANCE);
        const s = { backend: status.backend, cursor, turretId: p.turretId, gunner: p.gunner, target: p.target };
        if ((await modeState(h, p.turretId)).aimMode !== 'AimedShot') throw new SetupError(`${def} does not start in Aimed`);
        await startTelemetry(h, `modes_scenario-first-shot-fresh-${def}-${i}`);
        await h.tick(1);
        const t = await firstShotTrial(h, s);
        fresh.push(t);
        if (t.launch === null) return noLaunch(s, t, { def, aim: 'AimedShot', fresh });
      }
      // Then the same turret, which has fired: Snapshot, and Aimed again.
      const s = { backend: status.backend, cursor, turretId: p.turretId, gunner: p.gunner, target: p.target };
      await startTelemetry(h, `modes_scenario-first-shot-${def}`);
      await h.tick(1);
      const numbers = await timingNumbers(h, p.turretId);
      const byMode = { fresh: { median: median(fresh.map((t) => t.ticks)), warmupAtChange: median(fresh.map((t) => t.warmupAtChange)), ticks: fresh.map((t) => t.ticks), idle: fresh.map((t) => t.idle) } };
      for (const aim of ['Snapshot', 'AimedShot']) {
        const set = await clickModeTo(h, p.turretId, labels, 'aim', aim);
        if (!set.reached) throw new SetupError(`${def}: could not set aim mode ${aim} (${JSON.stringify(set)})`);
        const trials = [];
        for (let i = 0; i < TIMING_TRIALS; i++) {
          const t = await firstShotTrial(h, s);
          trials.push(t);
          if (t.launch === null) return noLaunch(s, t, { def, aim, trials });
        }
        byMode[aim] = { median: median(trials.map((t) => t.ticks)), warmupAtChange: median(trials.map((t) => t.warmupAtChange)), ticks: trials.map((t) => t.ticks), idle: trials.map((t) => t.idle) };
      }
      await h.call('telemetry_stop').catch(() => {});
      await removeTurret(h, s);
      const snap = byMode.Snapshot.median;
      medians[def] = { fresh: byMode.fresh.median, Snapshot: snap, AimedShot: byMode.AimedShot.median };
      checks[`${def}.freshAimedMinusSnapshotIsAimDelay`] = within(byMode.fresh.median - snap, aimDelayTicks(AIM_DISTANCE), AIM_TOLERANCE);
      checks[`${def}.turretLeftIdle`] = Object.values(byMode).every((m) => m.idle.every((x) => x !== null));
      if (ref) {
        for (const k of ['fresh', 'Snapshot', 'AimedShot']) checks[`${def}.${k}NearCe`] = within(medians[def][k], ref.medians?.[def]?.[k], TIMING_TOLERANCE);
      }
      facts.turrets[def] = { cell: p.cell, dir: p.dir, gunner: p.gunner, numbers, byMode, freshAimedMinusSnapshot: byMode.fresh.median - snap, repeatAimedMinusSnapshot: byMode.AimedShot.median - snap };
    }
    facts.ceReference = ref?.medians ?? null;
    if (status.backend === 'CE' && ARGS['record-reference'] && Object.values(checks).every(Boolean)) {
      facts.recordedReference = recordTimingReference('first-shot-timing', { medians, trials: TIMING_TRIALS, distance: AIM_DISTANCE });
    }
    return { checks, facts };
  });
}

// ------------------------------------------------------------------ burst-pacing

async function burstPacing({ port }) {
  return withDamageOff(port, 'burst-pacing', async (h, status, labels, cursor) => {
    const ref = status.backend === 'CE' ? null : ceReference('burst-pacing');
    const checks = {};
    const facts = { distance: AIM_DISTANCE, turrets: {} };
    const medians = {};
    for (const def of TIMING_TURRETS) {
      const p = await placeForTiming(h, def, AIM_DISTANCE);
      const aim = (await modeState(h, p.turretId)).aimMode;
      await startTelemetry(h, `modes_scenario-burst-pacing-${def}`);
      await h.tick(1);
      const numbers = await timingNumbers(h, p.turretId);
      const pawn = await spawnHeldHostile(h, p.target);
      const s = { backend: status.backend, cursor, turretId: p.turretId, gunner: p.gunner, target: pawn.id };
      let completes = [];
      const ticked = await tickUntil(h, PACING_LIMIT, 10, async () => (completes = await eventsOf(h, 'burst_complete', p.turretId)).length > PACING_GAPS);
      if (!completes.length && !(await shotsAt(h, s)).length) {
        return { noLaunch: await noLaunchResult(h, 'burst-pacing', status.backend, s, ticked, { def }) };
      }
      const begins = await eventsOf(h, 'burst_begin', p.turretId);
      const shots = await shotsAt(h, s);
      const gaps = completes.slice(0, PACING_GAPS).map((c) => {
        const b = begins.find((e) => e.tick > c.tick);
        const l = shots.find((e) => e.tick > c.tick);
        return { complete: c.tick, cooldownSet: c.f1, toBegin: b ? b.tick - c.tick : null, toLaunch: l ? l.tick - c.tick : null };
      });
      await h.call('telemetry_stop').catch(() => {});
      await h.call('destroy_thing', { id: pawn.id }).catch(() => {});
      await removeTurret(h, s);
      const toBegin = median(gaps.map((g) => g.toBegin));
      const toLaunch = median(gaps.map((g) => g.toLaunch));
      medians[def] = { toBegin, toLaunch, cooldownSet: median(gaps.map((g) => g.cooldownSet)) };
      checks[`${def}.fiveGaps`] = gaps.length === PACING_GAPS && gaps.every((g) => g.toBegin !== null && g.toLaunch !== null);
      if (ref) {
        checks[`${def}.completeToBeginNearCe`] = within(toBegin, ref.medians?.[def]?.toBegin, TIMING_TOLERANCE);
        checks[`${def}.completeToLaunchNearCe`] = within(toLaunch, ref.medians?.[def]?.toLaunch, TIMING_TOLERANCE);
        checks[`${def}.sameCooldownAsCe`] = medians[def].cooldownSet === ref.medians?.[def]?.cooldownSet;
      }
      facts.turrets[def] = { aimMode: aim, numbers, medians: medians[def], gaps, ticked };
    }
    facts.ceReference = ref?.medians ?? null;
    if (status.backend === 'CE' && ARGS['record-reference'] && Object.values(checks).every(Boolean)) {
      facts.recordedReference = recordTimingReference('burst-pacing', { medians, gaps: PACING_GAPS, distance: AIM_DISTANCE });
    }
    return { checks, facts };
  });
}

// ------------------------------------------------------------------ aim-save-load

// Ticks one at a time until the turret's verb is aiming (null when it never is within `limit`); returns the tick.
async function untilAiming(h, s, limit = AIM_LIMIT) {
  let aiming = null;
  await tickUntil(h, limit, 1, async () => (aiming = await aimingNow(h, s)) === true);
  return aiming === true ? (await h.call('status')).ticksGame : null;
}

async function aimSaveLoad({ port }) {
  return withDamageOff(port, 'aim-save-load', async (h, status, labels, cursor) => {
    const p = await placeForTiming(h, U_FLAK, AIM_DISTANCE);
    await startTelemetry(h, 'modes_scenario-aim-save-load');
    await h.tick(1);
    const pawn = await spawnHeldHostile(h, p.target);
    const s = { backend: status.backend, cursor, turretId: p.turretId, gunner: null, target: pawn.id };
    const aimMode = (await modeState(h, p.turretId)).aimMode;
    const aimingAt = await untilAiming(h, s);
    // Into the middle of the delay.
    if (aimingAt !== null) await h.tick(20);
    const t = `thing:${p.turretId}`;
    const before = { aiming: await aimingNow(h, s), warmup: Number(await read(h, t, 'burstWarmupTicksLeft')), launches: (await shotsAt(h, s)).length };
    const saveCursor = await logCursor(h);
    const ticks = await saveAndLoad(h);
    const after = { aiming: await aimingNow(h, s), warmup: Number(await read(h, t, 'burstWarmupTicksLeft').catch(() => -1)), target: await read(h, t, 'CurrentTarget.Thing.thingIDNumber').catch(() => null) };
    let first = null;
    await tickUntil(h, before.warmup + SAVE_LOAD_MARGIN + 30, 1, async () => (first = (await shotsAt(h, s))[0] ?? null) !== null);
    const loadErrors = await newErrors(h, saveCursor);
    await h.call('telemetry_stop').catch(() => {});
    // A loaded game runs until saveAndLoad pauses it: the warm-up has gone on by the ticks between the save and the pause.
    const ranAfterLoad = ticks.loadedTick === null ? null : ticks.loadedTick - ticks.savedTick;
    const firedAfter = first ? first.tick - ticks.savedTick : null;
    return {
      checks: {
        aimedByDefault: aimMode === 'AimedShot',
        savedWhileAiming: aimingAt !== null && before.aiming === true && before.launches === 0 && before.warmup > 0,
        // The loaded game runs until saveAndLoad's pause takes hold (14 to 106 ticks seen), so it may already have fired
        // when it is read. The aim is shown kept by the firing time: exactly the warm-up left at the save (+-2). An aim
        // lost on load would aim again (the whole 93 ticks more); a warm-up lost would fire at once.
        aimKeptAcrossLoad: firedAfter !== null && Math.abs(firedAfter - before.warmup) <= 2 && first.target_id === pawn.id,
        firesWithinRemainingDelay: firedAfter !== null && firedAfter <= before.warmup + SAVE_LOAD_MARGIN,
        noErrorsOnSaveLoad: loadErrors.length === 0,
      },
      facts: { turret: U_FLAK, aimMode, aimingAt, before, after, saveLoadTicks: ticks, ranAfterLoad, firstLaunch: first?.tick ?? null, firedAfter, margin: SAVE_LOAD_MARGIN, loadErrors: loadErrors.slice(0, 5) },
    };
  });
}

// ------------------------------------------------------------------ aim-interrupts

const holdFireCommand = async (h, id) => (await h.call('gizmos', { id })).gizmos.find((g) => /hold fire/i.test(g.label)) ?? null;

/**
 * One interruption of the aiming delay: a held hostile at the turret's target cell, ticked until the verb aims; then
 * `act` (which returns facts and, optionally, `until`: how many ticks to watch for launches, and `release`: an action
 * that ends the interruption). Launches in the watched window are counted; after `release`, ticks until the turret
 * fires again. Returns {aimed, act, windowLaunches, refiredAfter, refireTarget, ...}.
 */
async function interrupt(h, s, act) {
  const pawn = await spawnHeldHostile(h, s.target);
  const t = { ...s, target: pawn.id };
  const aimingAt = await untilAiming(h, t);
  if (aimingAt === null) {
    await h.call('destroy_thing', { id: pawn.id }).catch(() => {});
    return { aimed: false };
  }
  const warmup = Number(await read(h, `thing:${s.turretId}`, 'burstWarmupTicksLeft'));
  const actTick = (await h.call('status')).ticksGame;
  const a = await act(h, t, pawn, warmup);
  const window = a.until ?? warmup + 60;
  const perTick = [];
  for (let i = 0; i < window; i++) {
    await h.tick(1);
    if (a.watch) perTick.push(await a.watch(h, t));
  }
  const windowLaunches = (await launchesOf(h, t)).filter((e) => e.tick > actTick);
  let releaseTick = null;
  let refire = null;
  if (a.release) {
    await a.release(h, t);
    releaseTick = (await h.call('status')).ticksGame;
    await tickUntil(h, FIRST_SHOT_LIMIT, 5, async () => (refire = (await launchesOf(h, t)).find((e) => e.tick > releaseTick) ?? null) !== null);
  }
  const aimingAfter = await aimingNow(h, t);
  for (const id of (typeof a.cleanup === 'function' ? a.cleanup() : a.cleanup) ?? []) await h.call('destroy_thing', { id }).catch(() => {});
  await h.call('destroy_thing', { id: pawn.id }).catch(() => {});
  const idle = await waitIdle(h, s.turretId);
  return {
    aimed: true, warmupWhenActed: warmup, act: a.facts, window, perTick: a.watch ? perTick : undefined,
    windowLaunches: windowLaunches.map((e) => ({ tick: e.tick - actTick, target: e.target_id })),
    refiredAfter: refire ? refire.tick - releaseTick : null, refireTarget: refire?.target_id ?? null, aimingAfter, idle,
  };
}

async function aimInterrupts({ port }) {
  return withDamageOff(port, 'aim-interrupts', async (h, status, labels, cursor) => {
    const checks = {};
    const facts = {};
    const u = await placeForTiming(h, U_FLAK, AIM_DISTANCE);
    const s = { backend: status.backend, cursor, turretId: u.turretId, gunner: null, target: u.target };
    await startTelemetry(h, 'modes_scenario-aim-interrupts');
    await h.tick(1);
    const t = `thing:${u.turretId}`;

    // The target is lost during the delay: no shot, then a new hostile there is engaged.
    let next = null;
    const lost = await interrupt(h, s, async (hh, st, pawn) => {
      await hh.call('destroy_thing', { id: pawn.id });
      return {
        facts: { destroyed: pawn.id },
        release: async (h2) => { next = (await spawnHeldHostile(h2, s.target)).id; },
        cleanup: () => (next === null ? [] : [next]),
      };
    });
    checks.lostAimed = lost.aimed;
    checks.lostNoShot = lost.aimed && lost.windowLaunches.length === 0;
    checks.lostEngagesNext = lost.refiredAfter !== null && lost.refireTarget === next;
    facts.lost = { ...lost, next };

    // Hold fire during the delay: no shot while held; released, it fires.
    const hold = await interrupt(h, s, async (hh) => {
      const cmd = await holdFireCommand(hh, u.turretId);
      if (!cmd) throw new SetupError('no hold-fire command on the turret');
      await hh.call('gizmo_click', { id: u.turretId, index: cmd.index });
      return {
        facts: { holdFire: await read(hh, t, 'holdFire').catch(() => null) },
        release: async (h2) => { const c2 = await holdFireCommand(h2, u.turretId); await h2.call('gizmo_click', { id: u.turretId, index: c2.index }); },
      };
    });
    checks.holdAimed = hold.aimed;
    checks.holdNoShot = hold.aimed && hold.windowLaunches.length === 0;
    checks.holdFiresWhenReleased = hold.refiredAfter !== null;
    facts.hold = hold;

    // The aim mode is switched to Snapshot during the delay: it fires within what was left of the delay.
    const swap = await interrupt(h, s, async (hh, st, pawn, warmup) => {
      const to = await clickModeTo(hh, u.turretId, labels, 'aim', 'Snapshot');
      return { facts: { switched: to.reached, warmupLeft: warmup }, until: warmup + 30 };
    });
    const swapFirst = swap.windowLaunches?.[0] ?? null;
    checks.swapAimed = swap.aimed;
    checks.swapFiresWithinDelay = swap.aimed && swap.act.switched && swapFirst !== null && swapFirst.tick <= swap.warmupWhenActed + 30;
    // Bursts begun by the turret in the window: the swap does not fire two bursts back to back.
    facts.swap = swap;
    facts.swapBurstBegins = (await eventsOf(h, 'burst_begin', u.turretId)).map((e) => e.tick);
    const backToAimed = await clickModeTo(h, u.turretId, labels, 'aim', 'AimedShot');
    if (!backToAimed.reached) throw new SetupError('could not set Aimed again');

    // A reload starts during the delay (the turret's isReloading flag, which every reload sets): no shot while the
    // flag is up; the flag cleared, it fires.
    const reload = await interrupt(h, s, async (hh) => {
      await hh.call('set_member', { root: t, path: 'isReloading', value: true });
      return {
        facts: {},
        watch: async (h2, st2) => ({ tick: (await h2.call('status')).ticksGame, reloading: await read(h2, t, 'isReloading').catch(() => null) }),
        release: async (h2) => { await h2.call('set_member', { root: t, path: 'isReloading', value: false }); },
      };
    });
    const reloadingTicks = new Set((reload.perTick ?? []).filter((x) => x.reloading === true).map((x) => x.tick));
    checks.reloadAimed = reload.aimed;
    checks.reloadNoShotWhileReloading = reload.aimed && (await launchesOf(h, s)).every((e) => !reloadingTicks.has(e.tick));
    checks.reloadFiresAfter = reload.refiredAfter !== null;
    facts.reload = { ...reload, perTick: undefined, reloadingTicks: reloadingTicks.size };
    await h.call('telemetry_stop').catch(() => {});
    await removeTurret(h, s);

    // A manned Flak 38: a forced target during the delay, then the gunner leaves during the delay.
    const m = await placeForTiming(h, FLAK, AIM_DISTANCE);
    const ms = { backend: status.backend, cursor, turretId: m.turretId, gunner: m.gunner, target: m.target };
    await startTelemetry(h, 'modes_scenario-aim-interrupts-manned');
    await h.tick(1);
    const st0 = await h.call('status');
    const side = m.dir.z === 0 ? { x: m.cell.x + m.dir.x * 15, z: m.cell.z + 8 } : { x: m.cell.x + 8, z: m.cell.z + m.dir.z * 15 };
    const bCell = await h.call('find_cell', { x: Math.min(st0.mapSize.x - 6, Math.max(5, side.x)), z: Math.min(st0.mapSize.z - 6, Math.max(5, side.z)), radius: 6 });
    let orderTick = null;
    const forced = await interrupt(h, ms, async (hh, st) => {
      const b = await spawnHeldHostile(hh, bCell);
      await hh.call('turret_order_attack', { id: m.turretId, targetId: b.id });
      orderTick = (await hh.call('status')).ticksGame;
      return { facts: { b: b.id, bCell, distanceB: Math.hypot(b.x - m.cell.x, b.z - m.cell.z) }, until: 600, cleanup: [b.id] };
    });
    const forcedLaunches = forced.windowLaunches ?? [];
    checks.forcedAimed = forced.aimed;
    checks.forcedFiresAtNewTarget = forced.aimed && forcedLaunches.length > 0 && forcedLaunches.every((e) => e.target === forced.act.b);
    facts.forced = { ...forced, orderTick, firstAtB: forcedLaunches[0]?.tick ?? null };
    await h.call('turret_order_attack', { id: m.turretId, clear: true }).catch(() => {});
    await waitIdle(h, m.turretId);

    const leaves = await interrupt(h, ms, async (hh) => {
      const g = await hh.thing(m.gunner);
      const away = await hh.call('find_cell', { x: g.x - m.dir.x * 8, z: g.z - m.dir.z * 8, radius: 4 });
      const job = await hh.call('order_job', { pawnId: m.gunner, jobDef: 'Goto', targetX: away.x, targetZ: away.z });
      return {
        facts: { goto: away, job },
        until: 150,
        watch: async (h2) => ({ tick: (await h2.call('status')).ticksGame, manned: await read(h2, `comp:${m.turretId}:CompMannable`, 'MannedNow').catch(() => null) }),
        release: async (h2) => {
          const r = await h2.call('man_turret', { id: m.turretId, pawnId: m.gunner, timeoutTicks: MAN_TIMEOUT });
          if (!r.manned) throw new SetupError(`gunner did not man the Flak 38 again: ${JSON.stringify(r)}`);
        },
      };
    });
    const unmannedTicks = new Set((leaves.perTick ?? []).filter((x) => x.manned === false).map((x) => x.tick));
    checks.leavesAimed = leaves.aimed;
    checks.leavesNoShotWhileUnmanned = leaves.aimed && unmannedTicks.size > 0 && (await launchesOf(h, ms)).every((e) => !unmannedTicks.has(e.tick));
    checks.leavesFiresWhenMannedAgain = leaves.refiredAfter !== null;
    facts.leaves = { ...leaves, perTick: undefined, unmannedTicks: unmannedTicks.size };
    await h.call('telemetry_stop').catch(() => {});
    await removeTurret(h, ms);
    return { checks, facts };
  });
}

// ------------------------------------------------------------------ aim-after-turn, aim-distance

// Offsets from the turret (x east, z north), before the layout is turned to fit the map: A straight ahead, B turned
// 50 degrees from A at the same distance (29.8 cells), B'' 30 degrees from A (30.0 cells), B' 1.9 degrees from A.
const TURN_A = { x: 0, z: 30 };
const TURN_B = { x: 23, z: 19 };
const TURN_MID = { x: 15, z: 26 };
const TURN_SMALL = { x: 1, z: 30 };
const TURN_TURRETS = [U_FLAK, U_MSTA];
const AIM_DISTANCES = [10, 65];
const turnedBy = (o, k) => (k === 0 ? o : turnedBy({ x: o.z, z: -o.x }, k - 1));
const angleOf = (o) => (Math.atan2(o.x, o.z) * 180) / Math.PI;

// A cell between the turret and a target taken as not blocking the shot: open ground, or open ground with a tree. In
// vanilla's rules a tree does not block line of sight; Combat Extended has its own line-of-fire check, in which a tree
// is cover, and how it treats a tree here was not checked. Only turnLayout's second pass accepts trees (when no
// tree-free layout exists); every case here measures time to the launch, with damage off, so a tree that stops a shot
// does not change the measurement, and a turret that would not fire past a tree fails its case rather than passing it.
async function passableCell(h, c) {
  const ci = await h.call('cell_info', c).catch(() => null);
  return !!ci && ci.standable && !ci.roofed && !ci.fogged && !ci.things.some((t) => /^(Building|Mineable)$/.test(t.cls));
}

// A turret cell from which every offset's cell is open ground and every cell between is too (turned 0-3 quarter
// turns). If no seed gives that, a second pass also accepts trees between the turret and the targets: four tree-free
// 30-cell lines from one cell were missing on 5 of 7 quicktest maps in two gate runs (2026-12-05).
async function turnLayout(h, def, offsets) {
  const st = await h.call('status');
  const half = await halfSizeOf(h, def);
  // A 9 x 9 grid of seeds, centre first: four open 30-cell lines are rarer than one.
  const fractions = [6, 4, 8, 2, 10, 3, 9, 5, 7].map((f) => f / 12);
  const seeds = [];
  const findCellErrors = new Set();
  for (const fx of fractions) {
    for (const fz of fractions) {
      const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * fx), z: Math.floor(st.mapSize.z * fz), radius: 20, clearRadius: Math.max(5, half + 1) }).catch((e) => { findCellErrors.add(String(e.message).slice(0, 120)); return null; });
      if (c) seeds.push(c);
    }
  }
  for (const between of [openCell, passableCell]) {
    for (const c of seeds) {
      for (let k = 0; k < 4; k++) {
        const cells = offsets.map((o) => { const t = turnedBy(o, k); return { x: c.x + t.x, z: c.z + t.z }; });
        if (cells.some((t) => t.x < 5 || t.z < 5 || t.x > st.mapSize.x - 6 || t.z > st.mapSize.z - 6)) continue;
        let ok = true;
        for (const t of cells) {
          if (!(await openCell(h, t))) { ok = false; break; }
          const line = lineCells(c, t).filter((x) => Math.max(Math.abs(x.x - c.x), Math.abs(x.z - c.z)) > half);
          for (const x of line) if (!(await between(h, x))) { ok = false; break; }
          if (!ok) break;
        }
        if (ok) return { cell: c, cells, k, treesAllowed: between === passableCell };
      }
    }
  }
  throw new SetupError(`no cell for ${def} with open lines to ${JSON.stringify(offsets)} (turned any way; ${seeds.length} of ${fractions.length ** 2} seed cells found${findCellErrors.size ? `, find_cell errors: ${[...findCellErrors].join(' | ')}` : ''}; map ${st.mapSize.x}x${st.mapSize.z})`);
}

// Fires one whole burst at a held hostile at `cell` (to its burst_complete) and removes it; returns the aim, measured
// from the burst's first burst_begin (the warm-up's end: with Aimed Shot the aiming starts there) to its first launch.
async function burstAt(h, s, cell) {
  const pawn = await spawnHeldHostile(h, cell);
  const t = { ...s, target: pawn.id };
  let first = null;
  const ticked = await tickUntil(h, FIRST_SHOT_LIMIT, 5, async () => (first = (await shotsAt(h, t))[0] ?? null) !== null);
  let complete = null;
  if (first) complete = await nextComplete(h, s.turretId, first.tick - 1);
  const begin = first ? (await eventsOf(h, 'burst_begin', s.turretId)).filter((e) => e.other_id === pawn.id)[0] ?? null : null;
  const shots = first && complete ? (await shotsAt(h, t)).filter((e) => e.tick <= complete.tick).length : 0;
  await h.call('destroy_thing', { id: pawn.id }).catch(() => {});
  const idle = await waitIdle(h, s.turretId);
  return { pawn: pawn.id, ticked, launch: first?.tick ?? null, aim: first && begin ? first.tick - begin.tick : null, shots, idle };
}

async function aimAfterTurn({ port }) {
  return withDamageOff(port, 'aim-after-turn', async (h, status, labels, cursor) => {
    const ref = status.backend === 'CE' ? null : ceReference('aim-after-turn');
    const checks = {};
    const facts = { turns: { large: angleOf(TURN_B) - angleOf(TURN_A), mid: angleOf(TURN_MID) - angleOf(TURN_A), small: angleOf(TURN_SMALL) - angleOf(TURN_A) }, turrets: {} };
    const medians = {};
    for (const def of TURN_TURRETS) {
      const lay = await turnLayout(h, def, [TURN_A, TURN_B, TURN_MID, TURN_SMALL]);
      const [aCell, bCell, midCell, smallCell] = lay.cells;
      const turretId = await spawnTurret(h, def, lay.cell);
      await h.call('turret_fcs', { id: turretId }).catch(() => {});
      const ammo = (await h.thing(turretId))?.turret?.ammo?.currentAmmo;
      if (!ammo) throw new SetupError(`${def} reports no current ammo`);
      await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
      const heading = (angleOf(turnedBy(TURN_A, lay.k)) + 360) % 360;
      await h.call('set_member', { root: `thing:${turretId}`, path: 'NonSnapTurretRot', value: heading });
      await h.call('set_member', { root: `thing:${turretId}`, path: 'top.CurRotation', value: heading });
      await h.call('pause');
      const s = { backend: status.backend, cursor, turretId, gunner: null };
      await startTelemetry(h, `modes_scenario-aim-after-turn-${def}`);
      await h.tick(1);
      if ((await modeState(h, turretId)).aimMode !== 'AimedShot') throw new SetupError(`${def} does not start in Aimed`);
      const byTurn = {};
      for (const [name, cell] of [['large', bCell], ['mid', midCell], ['small', smallCell]]) {
        const trials = [];
        for (let i = 0; i < TIMING_TRIALS; i++) {
          // A whole burst at A first, so the measured burst is the one after it, turned from A.
          const a = await burstAt(h, s, aCell);
          await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
          const b = await burstAt(h, s, cell);
          await h.call('turret_ammo', { id: turretId, ammoDef: ammo });
          trials.push({ aShots: a.shots, aAim: a.aim, aim: b.aim, shots: b.shots, idle: b.idle });
          if (a.launch === null || b.launch === null) {
            return { noLaunch: await noLaunchResult(h, 'aim-after-turn', status.backend, { ...s, target: b.pawn ?? a.pawn }, b.ticked ?? a.ticked, { def, name, trials }) };
          }
        }
        byTurn[name] = { median: median(trials.map((t) => t.aim)), trials };
      }
      await h.call('telemetry_stop').catch(() => {});
      await h.call('destroy_thing', { id: turretId }).catch(() => {});
      medians[def] = { large: byTurn.large.median, mid: byTurn.mid.median, small: byTurn.small.median };
      if (ref) {
        for (const k of ['large', 'mid', 'small']) checks[`${def}.${k}TurnNearCe`] = within(medians[def][k], ref.medians?.[def]?.[k], TIMING_TOLERANCE);
      }
      checks[`${def}.everyTrialFired`] = Object.values(byTurn).every((m) => m.trials.every((t) => Number.isFinite(t.aim)));
      facts.turrets[def] = { cell: lay.cell, turned: lay.k, treesAllowed: lay.treesAllowed, a: aCell, b: bCell, bMid: midCell, bSmall: smallCell, aimDelayTicksB: aimDelayTicks(Math.hypot(TURN_B.x, TURN_B.z)), byTurn };
    }
    facts.ceReference = ref?.medians ?? null;
    if (status.backend === 'CE' && ARGS['record-reference'] && Object.values(checks).every(Boolean)) {
      facts.recordedReference = recordTimingReference('aim-after-turn', { medians, trials: TIMING_TRIALS });
    }
    return { checks, facts };
  });
}

// The whole aiming time at other distances: a new turret each trial (it has never fired), Aimed; the aim is measured
// from its first burst_begin to its first launch.
async function aimDistance({ port }) {
  return withDamageOff(port, 'aim-distance', async (h, status, labels, cursor) => {
    const ref = status.backend === 'CE' ? null : ceReference('aim-distance');
    const checks = {};
    const facts = { turret: U_FLAK, distances: {} };
    const medians = {};
    for (const distance of AIM_DISTANCES) {
      const trials = [];
      for (let i = 0; i < TIMING_TRIALS; i++) {
        const p = await placeForTiming(h, U_FLAK, distance);
        const s = { backend: status.backend, cursor, turretId: p.turretId, gunner: null };
        await startTelemetry(h, `modes_scenario-aim-distance-${distance}-${i}`);
        await h.tick(1);
        const b = await burstAt(h, s, p.target);
        await removeTurret(h, s);
        trials.push(b.aim);
        if (b.launch === null) return { noLaunch: await noLaunchResult(h, 'aim-distance', status.backend, { ...s, target: b.pawn }, b.ticked, { distance, trials }) };
      }
      await h.call('telemetry_stop').catch(() => {});
      medians[distance] = median(trials);
      checks[`d${distance}.aimIsAimDelay`] = within(medians[distance], aimDelayTicks(distance), 2);
      if (ref) checks[`d${distance}.nearCe`] = within(medians[distance], ref.medians?.[distance], TIMING_TOLERANCE);
      facts.distances[distance] = { median: medians[distance], aimDelayTicks: aimDelayTicks(distance), trials };
    }
    facts.ceReference = ref?.medians ?? null;
    if (status.backend === 'CE' && ARGS['record-reference'] && Object.values(checks).every(Boolean)) {
      facts.recordedReference = recordTimingReference('aim-distance', { medians, trials: TIMING_TRIALS });
    }
    return { checks, facts };
  });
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
  'first-shot-timing': { run: firstShotTiming, modes: BOTH },
  'burst-pacing': { run: burstPacing, modes: BOTH },
  'aim-save-load': { run: aimSaveLoad, modes: ['standalone'] },
  'aim-interrupts': { run: aimInterrupts, modes: BOTH },
  'aim-after-turn': { run: aimAfterTurn, modes: BOTH },
  'aim-distance': { run: aimDistance, modes: BOTH },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await runCli(CASES, { tmpPrefix: 'amc-modes-', args: ARGS });
