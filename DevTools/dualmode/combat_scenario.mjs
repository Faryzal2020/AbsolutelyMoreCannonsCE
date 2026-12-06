#!/usr/bin/env node
// The phase 5 combat model, measured in-game through RimTestHarness in either mode. CE mode is the reference: its
// numbers are recorded into baseline/combat.ce.json, and every case without CE (and with CE, again) compares its own
// numbers with them in the band the case names.
//
//   node DevTools/dualmode/combat_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>] [--record-reference]
//
// Command line, retries and output are feature_scenario.mjs's (runCli, runCase): one JSON line per case
// {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes}, --out writes <out>/<mode>.<case>.json,
// exit 0 pass, 1 fail, 2 setup error; without --port the script launches and quits its own game.
// --record-reference (CE mode only): each case measures and writes its numbers into baseline/combat.ce.json under its
// name, with the date, the AMC commit and Combat Extended's version; it passes when the measurement is complete (every
// number measured, no new error). Without it a case first reads its reference (none: it fails at once, "no CE
// reference, record it first"), measures, and passes when every number is inside the case's band around the reference
// (facts.compare lists each number: measured, reference, band, ok) and no new error was logged. In CE mode this is the
// check that the reference can be reproduced; a gate never records.
// Pending cases: a case that is outside its band without CE today carries `pendingUntil` (the plan task that makes it
// pass) in CASES. It is not among the cases the script declares for Standalone mode (`modes` lists only ce), so the
// gate does not run it there; `--case=all` without CE names it on stderr as pending; named explicitly it runs (and fails
// while it is pending). Each later task removes the flag for its cases.
//
// Every shot, hit, shell or launch a case asks for must be measured (combatCase's `need`; fireAndCollect's counts):
// checks.allCounted is false, facts.shortfall names each count that fell short, and the case neither passes nor records.
// A shortfall (a turret that stops firing, a round that never hits) is a failure, not a setup error to retry.
//
// Every case starts from the prepared `flat` range of its mode (standalone_fire.mjs loadRange; build it first with
// `node DevTools/dualmode/ranges.mjs --mode=<mode>`), drafts the range's colonists where they stand, and destroys every
// range colonist it does not use (dropColonists), so a case may run longer than the game's 10000-tick auto-undraft. A
// case that measures several set-ups loads the range again for each. Turrets are the player's, powered, with an FCS
// when they take one, a full magazine refilled while they fire, preserve ammo and spray discipline off; a manned turret
// is manned by the range's Shooting-10 gunner (no trait, no hediff). Every line of fire is checked open (openLine) at
// placement, a setup error naming the cell if not. Hostiles are Drifters of the range's faction (Pirate) held on their
// cell (pawn_hold); a held target that is killed or downed is replaced on its cell.
// A shot is a launch by the turret or its gunner aimed at the case's target (the pawn, or the ordered ground cell);
// Combat Extended's fragments, launched by the same shooter at other cells, are not shots. Its errors (fireAndCollect):
// along = how far beyond the target (negative: short) the shot ended, along the line from its muzzle (the launch
// position) to the target's centre; cross = its sideways distance from that line where it passes the target (its end
// point's distance from the line, scaled by target distance / distance of the end point along the line, so a shot that
// missed and flew on is judged where it passed the target); crossRaw = the end point's own distance from the line.
// launch_projectile (the harness's; with CE through ProjectileCE.Launch with the projectile's own flat solution, from a
// height to a height) fires single rounds where a case measures a round rather than a gun. Their launcher is a held
// Pirate standing in the range's south-east corner (range().pirate): with CE a round suppresses pawns of another faction
// than its launcher's, and CE's cover search for a suppressed held pawn throws (SuppressionUtility.GetCoverPositionFrom,
// a NullReferenceException on every tick of the round, which stops it; seen 2026-12-06 with a launcher of the player's
// faction and with none), so a launcher of the target's faction keeps suppression out of the measurement.
//
// Cases (CE numbers in baseline/combat.ce.json; the brief's set-up in Task 7 of the phase 5 plan):
//   ref-dispersion       Turret_20mmFlak38_Base, manned, Snapshot and Aimed Shot (the barrel's default burst of 3), at
//                        the ground cell 40 cells north;
//                        Turret_155mmGCT_Base (its default, Aimed Shot) at the ground cell 100 north;
//                        Turret_U20mmFlak38_Base (unmanned, FCS) at a held hostile 40 north: DISPERSION_SHOTS shots
//                        each, SD and largest |cross| (and the mean). Band: x0.67-x1.5, or within 0.05 cells.
//   ref-burst-pattern    Turret_20mmFlak38_Base, manned, Aimed Shot, at a held hostile 40 cells north, BURSTS (100; the
//                        brief's 30 gave shares that moved by up to 0.17 between two CE runs) bursts of
//                        10 (the barrel's "Burst: n" count 10: the barrel's count decides the burst size in every fire
//                        mode, docs/TODO.md 64, and its default 3 would leave shots 4-8 out): per shot index 1-10 the
//                        share of shots that hit the hostile (impact on it). Band +-0.15.
//   ref-dark-rain        ref-dispersion's Flak 38, Aimed Shot, from 10:00 clear, from 22:00 (the date shifted through
//                        TickManager.gameStartAbsTick) and from 10:00 in rain (weather and previous weather set to Rain
//                        again every chunk of ticks):
//                        SD of cross for each, and the night/clear and rain/clear ratios; the sky glow is recorded.
//                        Band on the SDs as ref-dispersion.
//   ref-spread-reduction Turret_155mmGCT_Base at the ground cell 100 north, the sway and recoil reduction sliders at 100,
//                        the spread slider at 0 and then at 90: SD of cross each, and their ratio (1 when the slider
//                        changes no shot). Band: SDs as ref-dispersion, the ratio +-0.25.
//   ref-no-damage-rounds Bullet_20x138mm_AP, Bullet_150mmKC36_APHE and Bullet_203mmSKC34_APHE launched 8 cells at a
//                        granite wall (its hit points raised so that nothing is capped) and at a held Drifter,
//                        NO_DAMAGE_HITS hits each: damage events on the target per round. Band: whether any damage was
//                        dealt must equal the reference.
//   ref-speed            Bullet_20x138mm_AP, Bullet_155mmGCT_HE and Bullet_105mmL7A3_APFSDS launched from height 1.1 at
//                        a ground cell 40 and 100 cells away (3 each): median ticks from launch to impact, and the
//                        speed in cells per tick that gives. Band +-10%.
//   ref-armour           11 rounds of R-CE section 3's table launched 6 cells at a held Drifter's centre (0.65 high),
//                        stripped, and one stripped and dressed in marine (power) armour and helmet, ARMOUR_HITS hits
//                        each, a fresh pawn for every hit: share deflected (a hit that neither killed the pawn nor added
//                        an injury or missing part other than a blunt one: Bruise, Crack, Crush), mean damage dealt to
//                        the pawn per hit (damage events on it). Band: share +-0.15; damage x0.67-x1.5 or within 3.
//   ref-explosion        Bullet_155mmGCT_HE and Bullet_76mmOtomelaraC_HE launched at a ground cell 20 cells away; a first
//                        shell finds the burst point; walls (hit points raised) then stand 1 cell east, 2 west, 3 north
//                        and (3 east, 4 north) of the burst point's cell, 3 shells each:
//                        mean damage per shell on each wall, Bomb only and all damage. Band x0.67-x1.5, or within 5.
//   ref-fragments        five shells (155 mm GCT HE, 203 mm SKC/34 HE, 88 mm Flak 41 HE, 76 mm HE, 20x139 HE) launched
//                        at a ground cell, 5 each: fragments launched per shell by def, and how far from the burst they
//                        end (median, largest, share within 1.5 cells). Band: counts within 10%, distances
//                        x0.5-x2 or within 2 (a flat spray's ends are random and few for the small shells), shares
//                        +-0.15.
//   ref-airburst         Turret_76mmOtomelaraC_Base, manned, Ammo_76mmOtomelaraC_Airburst: AIRBURST_SHOTS shots at a
//                        held hostile 40 cells north (median distance from the hostile where the shells ended, fragments
//                        launched near those points per shell, counted in total); then 3 Bullet_76mmOtomelaraC_Airburst
//                        launched at an open ground cell 25 cells away, no hostile near, walls a cell east and west of
//                        it: fragments per shell, and dud (no fragment, no damage to either wall). Band: fragments
//                        within 10%, distance x0.67-x1.5 or within 1, dud equal.
//   ref-guided           Turret_76mmOtomelaraC_Base, manned, Ammo_76mmOtomelaraC_Guided, at a hostile walking to and
//                        fro across the line 60 cells north (ordered between cells 5 east and 5 west), GUIDED_SHOTS
//                        (100) shots: share that hit it (impact on it, or damage to it within a tick of the shell's
//                        end). Band +-0.15. A floor and regression check only: at 60 cells the round flies ~21 ticks and
//                        the walker moves less than a cell, so a round that does not steer hits about as often (the
//                        kernel's, which does not steer today: 0.95 of 20); it cannot tell steering from none (R-CE
//                        finding 9). Task 16 adds the case that can.
//   ref-traverse         Turret_20mmFlak38_Base, Turret_155mmGCT_Base, Turret_600mmKarlGerat_indirect_Base, manned: the
//                        turret is first ordered onto a ground cell north and left to fire there and settle (so its
//                        state is the case's own, whatever an earlier turret of the same thing id left: docs/TODO.md
//                        99); then onto a cell east (90 degrees) and, settled again, onto a cell west (180): ticks from
//                        the order until the top is within 1 degree of the new heading (ticksToHeading), from its first
//                        movement until then (ticksTurning), and from the order until the first launch (ticksToFire).
//                        Band +-10%.
//   ref-shield           Turret_20mmFlak38_Base, its gunner seated, the top facing north after one burst at a cell 30
//                        north (its own traverse state: docs/TODO.md 99), then no target; a rifle round
//                        (CE: Bullet_556x45mmNATO_FMJ, Combat Extended's round of the vanilla assault rifle; without CE
//                        Bullet_AssaultRifle) launched at the gunner from 12 cells north (front), east (side) and south
//                        (rear) (launch_projectile, the range's Pirate launcher), from height 1.0 at a height drawn in his box's 45-85% band (seeded),
//                        until SHIELD_HITS rounds have hit him or the turret: share that hit the gunner. His wounds are
//                        cleared after each hit, he wears marine armour (rounds do not kill him), and he and any
//                        replacement for a dead one are the same seeded colonist (one body in the seat). Band +-0.15.
//   ref-indirect         Turret_155mmGCT_indirect_Base, manned, at ground cells 60, 150 and 220 cells away along the
//                        range's diagonal (north-east; a 220-cell line does not fit straight north), INDIRECT_SHOTS
//                        shells each: the launch speed (ShotSpeed), ticks of flight, along and cross SD. Band: speed
//                        and ticks +-10%, SDs x0.67-x1.5 or within 0.5.
//   ref-casings          Turret_20mmFlak38_Base and Turret_76mmOtomelaraC_Base, 60 shots each, manned, at a ground
//                        cell 30 north: casing flecks (the projectile's casingMoteDefname) per shot, and casing filth
//                        (casingFilthDefname) within 4 cells of the turret per shot. Band: flecks within 10%, filth +-0.15.
//
// Exports fireAndCollect, damageLog and the case table (CASES) for later tasks; runCli runs it.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, loadRange, parkColonists, dropColonists, unpark, rangeCell, openLine, openArea, halfSizeOf, newErrors, logCursor } from './standalone_fire.mjs';
import { runCli, parseArgs, read, compRoot, listOf } from './feature_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REFERENCE_FILE = path.join(HERE, 'baseline', 'combat.ce.json');
const CE_ABOUT = path.resolve(HERE, '../../../../../../workshop/content/294100/2890901044/About/About.xml');

let RECORD = false;

// ------------------------------------------------------------------ constants

const FLAK = 'Turret_20mmFlak38_Base';
const UFLAK = 'Turret_U20mmFlak38_Base';
const GCT = 'Turret_155mmGCT_Base';
const GCT_INDIRECT = 'Turret_155mmGCT_indirect_Base';
const KARL = 'Turret_600mmKarlGerat_indirect_Base';
const OTO = 'Turret_76mmOtomelaraC_Base';
const TARGET_KIND = 'Drifter';
const HOLD = 1000000;
// Where a case's turret stands (offset from the range's centre, x east, z north) and its target direction.
const SPOT = { x: -30, z: -60 };
// AMC_COMBAT_SHOT_SCALE (environment; development only): scales the shot and burst counts below, for trying a case out
// quickly; --record-reference refuses any scale but 1, and at another scale a case compares nothing (it prints its
// numbers and fails: checks.fullScale false).
const SCALE = Number(process.env.AMC_COMBAT_SHOT_SCALE ?? 1) || 1;
const scaled = (n) => Math.max(1, Math.round(n * SCALE));
const DISPERSION_SHOTS = scaled(200);
const BURSTS = scaled(100);
const NO_DAMAGE_HITS = scaled(20);
const ARMOUR_HITS = scaled(20);
const AIRBURST_SHOTS = scaled(10);
const GUIDED_SHOTS = scaled(100);
const SHIELD_HITS = scaled(60);
const INDIRECT_SHOTS = scaled(60);
const CHUNK = 60;
// Combat Extended throws a shell's fragments over several rendered frames, whatever the ticks: FRAMES harness calls
// (each is answered in a frame of its own, on the main thread) let every fragment of a burst out.
const FRAMES = 30;
async function frames(h, n = FRAMES) { for (let i = 0; i < n; i++) await h.call('status', {}, 10000); }

// Bands: how a number measured is compared with its reference.
const SPREAD = { ratio: [0.67, 1.5], abs: 0.05 };
const SHARE = { abs: 0.15 };
const TIME = { rel: 0.1 };
const EQUAL = { equal: true };
const COUNT = { rel: 0.1, abs: 0.5 };

// ------------------------------------------------------------------ the reference file

function gitCommit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim(); } catch { return null; }
}
function ceVersion() {
  try { return /<modVersion>([^<]+)</.exec(fs.readFileSync(CE_ABOUT, 'utf8'))?.[1] ?? null; } catch { return null; }
}
function readReference() {
  try { return JSON.parse(fs.readFileSync(REFERENCE_FILE, 'utf8')); } catch { return { cases: {} }; }
}
function recordReference(name, values) {
  const ref = readReference();
  ref.note = 'CE-mode reference numbers of DevTools/dualmode/combat_scenario.mjs (phase 5); recorded with --mode=ce --record-reference. amcCommit is the HEAD commit a case was recorded on (the script may have been uncommitted then).';
  ref.cases = ref.cases ?? {};
  ref.cases[name] = { recorded: new Date().toISOString().slice(0, 10), amcCommit: gitCommit(), ceVersion: ceVersion(), values };
  const sorted = Object.fromEntries(Object.keys(ref.cases).sort().map((k) => [k, ref.cases[k]]));
  fs.writeFileSync(REFERENCE_FILE, `${JSON.stringify({ note: ref.note, cases: sorted }, null, 2)}\n`);
}

const round = (x, n = 4) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : x);
function flatten(o, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
function inBand(v, r, b) {
  if (b.none) return true;
  if (b.equal) return JSON.stringify(v) === JSON.stringify(r);
  if (!Number.isFinite(v) || !Number.isFinite(r)) return v === r;
  if (b.abs !== undefined && Math.abs(v - r) <= b.abs + 1e-9) return true;
  if (b.ratio) return r !== 0 && v / r >= b.ratio[0] && v / r <= b.ratio[1];
  if (b.rel !== undefined) return Math.abs(v - r) <= Math.abs(r) * b.rel + 1e-9;
  return false;
}
// Compares every number of the reference with the one measured; `bandOf(key)` gives its band.
function compare(values, ref, bandOf) {
  const m = flatten(values);
  const rows = [];
  for (const [k, r] of Object.entries(flatten(ref))) {
    const b = bandOf(k);
    rows.push({ key: k, measured: m[k] ?? null, reference: r, band: b, ok: inBand(m[k], r, b) });
  }
  return rows;
}

// ------------------------------------------------------------------ small helpers

const add = (c, dx, dz) => ({ x: c.x + dx, z: c.z + dz });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function stats(xs) {
  const v = xs.filter(Number.isFinite);
  if (!v.length) return { n: 0, mean: null, sd: null, max: null };
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length);
  return { n: v.length, mean: round(mean), sd: round(sd), max: round(Math.max(...v.map(Math.abs))) };
}
const median = (xs) => {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};
const mean = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const defOf = (e) => String(e.detail ?? '').split('|')[0];
const speedOf = (e) => Number(/speed=([-\d.]+)/.exec(e.detail ?? '')?.[1]);

/** Every telemetry event of `type` in the open run (paged). */
async function allEvents(h, type, since = 0) {
  const out = [];
  for (;;) {
    const r = await h.call('events', { type, since, limit: 5000 });
    out.push(...r.events);
    if (r.events.length < 5000) return out;
    since = r.events[r.events.length - 1].seq;
  }
}

/** The damage events of the open telemetry run: {tick, victim (id), instigator, amount (dealt), before, ap, def, victimDef, killed, downed}. */
export async function damageLog(h) {
  return (await allEvents(h, 'damage')).map((e) => {
    const [def, ...kv] = String(e.detail ?? '').split('|');
    const f = Object.fromEntries(kv.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
    return { tick: e.tick, victim: e.id, instigator: e.other_id, amount: e.f1, ap: e.f2, def, victimDef: f.victim, before: Number(f.before), outcome: f.outcome, downed: f.downed === 'True' || f.downed === 'true', killed: f.killed === 'True' || f.killed === 'true' };
  });
}

async function startTelemetry(h, name) {
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `combat_scenario-${name}-${Date.now()}` });
}

// ------------------------------------------------------------------ the range and its things

/** Loads the flat range, drafts its colonists, and returns {m, gunner (the Shooting-10 colonist's id)}. */
async function range(h, mode) {
  const m = await loadRange(h, 'flat', { mode });
  await parkColonists(h, m);
  const g = (m.gunners ?? []).find((x) => x.shooting === 10);
  if (!g) throw new SetupError('the range has no Shooting-10 gunner');
  const pirate = await spawnHeld(h, rangeCell(m, { x: 95, z: -95 }));
  return { m, gunner: g.id, pirate, others: (m.colonists ?? []).filter((id) => id !== g.id) };
}

async function spawnHeld(h, at, faction = 'Pirate') {
  const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction, x: at.x, z: at.z, nearest: false });
  const held = await h.call('pawn_hold', { id: p.id, ticks: HOLD });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${p.id}`);
  return p.id;
}

async function pawnState(h, id) {
  const t = await h.thing(id).catch(() => null);
  if (!t || t.destroyed || t.spawned === false) return 'gone';
  if (t.pawn?.dead) return 'dead';
  if (t.pawn?.downed) return 'downed';
  return 'up';
}

/**
 * Spawns `def` (player, powered, FCS when it takes one) at `at` with a full magazine of `ammo` (or its current ammo),
 * preserve ammo and spray discipline off, the top set to `heading`; manned by `gunner` when it is mannable. The cells of
 * every line in `lines` (target cells) are checked open first. Returns {id, def, gunner, cell, half, ammo}.
 */
async function placeTurret(h, s, def, { at, ammo = null, heading = 0, lines = [], aim = null, fireMode = null, burstIndex = null } = {}) {
  const half = await halfSizeOf(h, def);
  await openArea(h, at, half);
  for (const t of lines) await openLine(h, at, t, half);
  const t = await h.call('spawn_thing', { defName: def, x: at.x, z: at.z, faction: 'player', power: true });
  await h.call('turret_fcs', { id: t.id }).catch(() => {});
  const tq = await h.thing(t.id);
  if (!tq?.turret) throw new SetupError(`${def} did not spawn as a turret`);
  const ammoDef = ammo ?? tq.turret.ammo?.currentAmmo;
  if (!ammoDef) throw new SetupError(`${def} reports no current ammo`);
  await h.call('turret_ammo', { id: t.id, ammoDef });
  for (const [type, p] of [['CompTurretPreserveAmmo', 'preserveAmmo'], ['CompTurretSprayDiscipline', 'sprayDisciplineEnabled']]) {
    if (tq.comps.includes(type)) await h.call('set_member', { root: compRoot(t.id, type), path: p, value: false });
  }
  await h.call('set_member', { root: `thing:${t.id}`, path: 'NonSnapTurretRot', value: heading }).catch(() => {});
  await h.call('set_member', { root: `thing:${t.id}`, path: 'top.CurRotation', value: heading }).catch(() => {});
  let gunner = null;
  if (tq.comps.includes('CompMannable')) {
    await unpark(h, [s.gunner]);
    const r = await h.call('man_turret', { id: t.id, pawnId: s.gunner, timeoutTicks: 4000 });
    if (!r.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(r)}`);
    gunner = s.gunner;
  }
  // The barrel's "Burst: n" command decides the burst size in every fire mode where it exists (docs/TODO.md 64).
  if (burstIndex !== null) await h.call('set_member', { root: compRoot(t.id, 'CompTurretBarrel'), path: 'selectedBurstCountIndex', value: burstIndex });
  if (aim || fireMode) await h.call('turret_fire_mode', { id: t.id, ...(fireMode ? { mode: fireMode } : {}), ...(aim ? { aimMode: aim } : {}) });
  return { id: t.id, def, gunner, cell: at, half, ammo: ammoDef };
}

// A range colonist has no food, no bed and no recreation: over a long case (the 155 mm GCT's 200 shots take about
// 92000 ticks) a gunner who gets hungry, tired or breaks leaves his turret and it stops firing (seen 2026-12-06: the
// GCT short of its shots after 200000 ticks in 1 of 4 runs). His food, rest, recreation and mood are kept full.
async function keepGunner(h, id) {
  if (id === null || id === undefined) return;
  for (const need of ['food', 'rest', 'joy', 'mood']) await h.call('set_member', { root: `thing:${id}`, path: `needs.${need}.CurLevel`, value: 1 }).catch(() => {});
}

async function refill(h, turret, low = 10) {
  await keepGunner(h, turret.gunner);
  const mag = (await h.thing(turret.id))?.turret?.ammo?.magCount;
  if (mag !== undefined && mag !== null && mag < low) await h.call('turret_ammo', { id: turret.id, ammoDef: turret.ammo });
}

// A shot's errors against the line from its muzzle `o` to the target's centre `t`, ended at `p`.
function errors(o, t, p) {
  const D = dist(o, t);
  const u = { x: (t.x - o.x) / D, z: (t.z - o.z) / D };
  const a = (p.x - o.x) * u.x + (p.z - o.z) * u.z;
  const crossRaw = (p.x - o.x) * u.z - (p.z - o.z) * u.x;
  const cross = a > 1 ? crossRaw * (D / a) : crossRaw;
  return { along: round(a - D), cross: round(cross), crossRaw: round(crossRaw), distance: round(D) };
}

/**
 * Fires a placed turret (placeTurret) at `target` until `shots` shots have been launched and have ended, and returns
 * per shot {id, tick, burst, index (1-based within its burst), origin {x,z,y}, speed, impact {x,z} or null (ended
 * without an impact: the destroy position, impact null), end {x,z}, hit (thing id or null), hitTarget, cross, crossRaw,
 * along, flightTicks}. `target`: {cell} (a manned turret ordered onto the ground cell) or {cell, pawn: true} (a held
 * hostile on the cell, replaced when it is downed, dead or gone; a manned turret is ordered onto it). `shotGap`: the
 * ticks between shots of a burst (a longer gap starts a new burst). `limit` ticks at most (400000: the 155 mm GCT's 200
 * shots take ~92000 ticks, but twice a CE run's GCT fired at about half that rate; beyond it the turret is stopped and the
 * shortfall counted, with the turret's and gunner's state in `stall`).
 * `onChunk(h, ticked)` runs after every CHUNK ticks. Returns {shots, ticked, targets (pawn ids), launches}.
 */
export async function fireAndCollect(h, { turret, target, shots, mode = null, shotGap = 30, limit = 400000, onChunk = null, flightLimit = 1200, name = 'fire' }) {
  void mode;
  await startTelemetry(h, name);
  const shooters = new Set([turret.id, turret.gunner].filter((x) => x !== null));
  const pawns = [];
  let pawn = null;
  const engage = async () => {
    if (target.pawn) {
      pawn = await spawnHeld(h, target.cell);
      pawns.push(pawn);
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, targetId: pawn });
    } else {
      await h.call('turret_order_attack', { id: turret.id, x: target.cell.x, z: target.cell.z });
    }
  };
  await engage();
  const isShot = (e) => shooters.has(e.other_id) && (target.pawn ? pawns.includes(e.target_id) : (e.target_id === 0 && e.tx === target.cell.x && e.tz === target.cell.z));
  let ticked = 0;
  let launches = [];
  let since = 0;
  let stopTick = null;
  let stall = null;
  for (;;) {
    await h.tick(CHUNK);
    ticked += CHUNK;
    const fresh = await allEvents(h, 'launch', since);
    if (fresh.length) since = fresh[fresh.length - 1].seq;
    launches.push(...fresh.filter(isShot));
    if (onChunk) await onChunk(h, ticked);
    if (launches.length >= shots && stopTick === null) {
      stopTick = ticked;
      // Stop the turret: the order cleared, the target removed.
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
      if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
      pawn = null;
    }
    if (stopTick !== null) {
      const ends = new Set([...(await allEvents(h, 'impact')), ...(await allEvents(h, 'destroy'))].map((e) => e.id));
      if (launches.slice(0, shots).every((l) => ends.has(l.id)) || ticked - stopTick > flightLimit) break;
      continue;
    }
    if (ticked > limit) {
      // Short of shots: a failure of the case (counted by needShots), not a setup error to retry away.
      const g = turret.gunner !== null ? await h.thing(turret.gunner).catch(() => null) : null;
      const t = (await h.thing(turret.id).catch(() => null))?.turret ?? null;
      const lastShot = launches.length ? launches[launches.length - 1].tick : null;
      stall = `${turret.def}: ${launches.length} of ${shots} shots in ${ticked} ticks; last shot at tick ${lastShot}; turret ${JSON.stringify(t)}; gunner ${JSON.stringify(g ? { spawned: g.spawned, pos: [g.x, g.z], pawn: g.pawn } : null)}`;
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
      if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
      pawn = null;
      stopTick = ticked;
      continue;
    }
    await refill(h, turret);
    if (target.pawn && pawn !== null && (await pawnState(h, pawn)) !== 'up') {
      await h.call('destroy_thing', { id: pawn }).catch(() => {});
      await engage();
    }
  }
  launches = launches.slice(0, shots);
  const impacts = new Map((await allEvents(h, 'impact')).map((e) => [e.id, e]));
  const destroys = new Map((await allEvents(h, 'destroy')).map((e) => [e.id, e]));
  let burst = 0;
  let index = 0;
  let prev = null;
  const out = launches.map((l) => {
    if (prev === null || l.tick - prev > shotGap + 10) { burst++; index = 0; }
    index++;
    prev = l.tick;
    const imp = impacts.get(l.id) ?? null;
    const end = imp ?? destroys.get(l.id) ?? null;
    const o = { x: l.x, z: l.z };
    const t = { x: l.tx + 0.5, z: l.tz + 0.5 };
    const e = end ? errors(o, t, { x: end.x, z: end.z }) : { along: null, cross: null, crossRaw: null, distance: round(dist(o, t)) };
    const hit = imp && imp.other_id >= 0 ? imp.other_id : null;
    return { id: l.id, def: defOf(l), tick: l.tick, burst, index, origin: { x: round(l.x), z: round(l.z), y: round(l.y) }, speed: speedOf(l), impact: imp ? { x: round(imp.x), z: round(imp.z) } : null, end: end ? { x: round(end.x), z: round(end.z) } : null, hit, hitTarget: hit !== null && pawns.includes(hit), ...e, flightTicks: end ? end.tick - l.tick : null };
  });
  return { shots: out, ticked, targets: pawns, launches: launches.length, wanted: shots, ended: out.filter((x) => x.end).length, stall };
}

/** The counts a fireAndCollect result must reach: every shot asked for launched and ended. */
function needShots(need, label, r) {
  need(`${label}: shots launched`, r.wanted, r.launches, r.stall);
  need(`${label}: shots ended`, r.wanted, r.ended);
}

// ------------------------------------------------------------------ case frame

/**
 * One case: reads the reference (unless recording), runs `measure(h, ctx)` which returns {values, facts}, then records
 * or compares. A case result as feature_scenario.mjs's caseResult: {case, backend, pass, details: {checks, facts, errors}}.
 */
function combatCase(name, measure, bandOf) {
  return async ({ port, mode }) => {
    const h = client(port);
    const backend = (await h.call('status')).backend;
    const ref = readReference().cases?.[name] ?? null;
    if (!RECORD && !ref && SCALE === 1) {
      return { case: name, backend, pass: false, details: { checks: { ceReference: false }, facts: { error: `no CE reference, record it first (--mode=ce --case=${name} --record-reference)` }, errors: [] } };
    }
    const cursor = await logCursor(h);
    const t0 = Date.now();
    // Every shot, hit or shell a case asks for must be measured (need): a case short of one fails, and is not recorded,
    // whatever its numbers (a round that never hit would otherwise read as "no damage").
    const counts = [];
    const need = (what, wanted, got, note = null) => counts.push({ what, wanted, got, ok: got >= wanted, ...(note ? { note } : {}) });
    const { values, facts = {} } = await measure(h, { mode, name, need });
    const errs = await newErrors(h, cursor);
    const seconds = Math.round((Date.now() - t0) / 1000);
    await h.call('telemetry_stop').catch(() => {});
    const complete = Object.values(flatten(values)).every((v) => v !== null && v !== undefined && !(typeof v === 'number' && !Number.isFinite(v)));
    const shortfall = counts.filter((c) => !c.ok);
    const checks = { measured: complete, allCounted: counts.length > 0 && !shortfall.length, noErrors: errs.length === 0 };
    let rows = null;
    if (RECORD) {
      if (mode !== 'ce') throw new SetupError('--record-reference records CE mode only');
    if (SCALE !== 1) throw new SetupError(`--record-reference with AMC_COMBAT_SHOT_SCALE ${SCALE}: references are recorded at scale 1`);
      const ok = complete && checks.allCounted && !errs.length;
      if (ok) recordReference(name, values);
      checks.recorded = ok;
    } else if (SCALE !== 1) {
      checks.fullScale = false;
    } else {
      rows = compare(values, ref.values, bandOf);
      checks.inBand = rows.every((r) => r.ok);
    }
    return {
      case: name, backend, pass: Object.values(checks).every(Boolean),
      details: { checks, facts: { ...(shortfall.length ? { shortfall: shortfall.map((c) => `${c.what}: ${c.got} of ${c.wanted}${c.note ? ` (${c.note})` : ''}`) } : {}), counts, seconds, ...(SCALE !== 1 ? { shotScale: SCALE } : {}), values, compare: rows ? rows.filter((r) => !r.ok).concat(rows.filter((r) => r.ok)) : null, reference: ref ? { recorded: ref.recorded, amcCommit: ref.amcCommit, ceVersion: ref.ceVersion } : null, ...facts }, errors: errs.slice(0, 5) },
    };
  };
}

// ------------------------------------------------------------------ cases

// ref-dispersion
async function dispersionRun(h, mode, def, { aim = null, fireMode = null, distance, pawn = false, shots = DISPERSION_SHOTS, gap, setup = null, onChunk = null, name }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  if (setup) await setup(h, s);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, distance);
  const turret = await placeTurret(h, s, def, { at, lines: [cell], aim, fireMode });
  const r = await fireAndCollect(h, { turret, target: { cell, pawn }, shots, shotGap: gap, name, onChunk });
  const st = stats(r.shots.map((x) => x.cross));
  return { st, r, turret, s };
}
async function refDispersion(h, { mode, name, need }) {
  const runs = {
    flak38Snapshot: [FLAK, { aim: 'Snapshot', fireMode: 'AutoFire', distance: 40, gap: 24 }],
    flak38Aimed: [FLAK, { aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24 }],
    gct155Aimed: [GCT, { distance: 100, gap: 300 }],
    uflak38: [UFLAK, { distance: 40, pawn: true, gap: 24 }],
  };
  const values = {};
  const facts = {};
  for (const [k, [def, o]] of Object.entries(runs)) {
    const t0 = Date.now();
    const { st, r } = await dispersionRun(h, mode, def, { ...o, name: `${name}-${k}` });
    needShots(need, k, r);
    values[k] = { sd: st.sd, max: st.max };
    facts[k] = { mean: st.mean, n: st.n, ticks: r.ticked, seconds: Math.round((Date.now() - t0) / 1000), alongSd: stats(r.shots.map((x) => x.along)).sd };
  }
  return { values, facts };
}

// ref-burst-pattern
async function refBurstPattern(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 40);
  // The barrel's third count (10): the burst covers shot indices 1-10 (default 3).
  const turret = await placeTurret(h, s, FLAK, { at, lines: [cell], aim: 'AimedShot', fireMode: 'AutoFire', burstIndex: 2 });
  const burstSize = 10;
  const r = await fireAndCollect(h, { turret, target: { cell, pawn: true }, shots: BURSTS * burstSize, shotGap: 24, name });
  needShots(need, 'Flak 38', r);
  for (let i = 1; i <= burstSize; i++) need(`shots at index ${i}`, BURSTS, r.shots.filter((x) => x.index === i && x.end).length);
  const byIndex = {};
  for (let i = 1; i <= burstSize; i++) {
    const xs = r.shots.filter((x) => x.index === i);
    byIndex[`shot${i}`] = xs.length ? round(xs.filter((x) => x.hitTarget).length / xs.length, 3) : null;
  }
  const sizes = {};
  for (const x of r.shots) sizes[x.burst] = Math.max(sizes[x.burst] ?? 0, x.index);
  return { values: { hitShare: byIndex }, facts: { bursts: Object.keys(sizes).length, burstSizes: [...new Set(Object.values(sizes))], ticks: r.ticked, targets: r.targets.length, alongByIndex: Object.fromEntries([1, 2, 3, 4].map((i) => [`shot${i}`, stats(r.shots.filter((x) => x.index === i).map((x) => x.along)).mean])) } };
}

// ref-dark-rain: the hour through TickManager.gameStartAbsTick (TicksAbs = ticksGame + gameStartAbsTick; the local
// hour is read through GenLocalDate.HourFloat(thing), so the shift needs no longitude of its own).
async function hourFloat(h, thingId) {
  return Number((await h.call('read_object', { call: 'RimWorld.GenLocalDate.HourFloat', arg: `thing:${thingId}` })).value);
}
async function setHour(h, thingId, hour) {
  const now = await hourFloat(h, thingId);
  if (!Number.isFinite(now)) throw new SetupError('the hour of day could not be read');
  const start = Number(await read(h, 'static:Verse.Find', 'TickManager.gameStartAbsTick'));
  const shift = Math.round(((hour - now + 24) % 24) * 2500);
  await h.call('set_member', { root: 'static:Verse.Find', path: 'TickManager.gameStartAbsTick', value: start + shift });
  return round(await hourFloat(h, thingId), 2);
}
async function glow(h, cell) {
  const sky = Number(await read(h, 'static:Verse.Find', 'CurrentMap.skyManager.CurSkyGlow').catch(() => NaN));
  return round(sky, 3);
}
async function refDarkRain(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const conditions = {
    clear: async (hh, g) => setHour(hh, g, 10),
    night: async (hh, g) => setHour(hh, g, 22),
    rain: async (hh, g) => {
      const hr = await setHour(hh, g, 10);
      for (const p of ['curWeather', 'lastWeather']) await hh.call('set_member', { root: 'static:Verse.Find', path: `CurrentMap.weatherManager.${p}`, value: 'Rain' });
      return hr;
    },
  };
  // Rain is set again after every chunk of ticks (the game's weather decider ends it otherwise); each condition's
  // 200 shots take about 10700 ticks (4.3 hours), so 10:00 stays day and 22:00 stays night throughout.
  const keepRain = async (hh) => { for (const p of ['curWeather', 'lastWeather']) await hh.call('set_member', { root: 'static:Verse.Find', path: `CurrentMap.weatherManager.${p}`, value: 'Rain' }); };
  for (const [k, prep] of Object.entries(conditions)) {
    let sky = null;
    let weather = null;
    let hour = null;
    const { st, r } = await dispersionRun(h, mode, FLAK, {
      aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24, name: `${name}-${k}`, onChunk: k === 'rain' ? keepRain : null,
      setup: async (hh, rs) => { hour = await prep(hh, rs.gunner); await hh.tick(60); sky = await glow(hh); weather = await read(hh, 'static:Verse.Find', 'CurrentMap.weatherManager.curWeather').catch(() => null); },
    });
    needShots(need, k, r);
    values[k] = { sd: st.sd };
    facts[k] = { hour, sky, skyAfter: await glow(h), weather, weatherAfter: await read(h, 'static:Verse.Find', 'CurrentMap.weatherManager.curWeather').catch(() => null), mean: st.mean, max: st.max, n: st.n, ticks: r.ticked };
  }
  facts.nightOverClear = values.clear.sd ? round(values.night.sd / values.clear.sd, 3) : null;
  facts.rainOverClear = values.clear.sd ? round(values.rain.sd / values.clear.sd, 3) : null;
  return { values, facts };
}

// ref-spread-reduction
const SETTINGS = 'static:AbsolutelyMoreCannons.TurretBarrelAnimationMod';
async function withSettings(h, changes, fn) {
  const before = {};
  for (const k of Object.keys(changes)) before[k] = await read(h, SETTINGS, `settings.${k}`);
  try {
    for (const [k, v] of Object.entries(changes)) await h.call('set_member', { root: SETTINGS, path: `settings.${k}`, value: v });
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(before)) await h.call('set_member', { root: SETTINGS, path: `settings.${k}`, value: v }).catch(() => {});
  }
}
async function refSpreadReduction(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const spread of [0, 90]) {
    const { st, r } = await withSettings(h, { swayReductionPercent: 100, recoilReductionPercent: 100, spreadReductionPercent: spread }, () => dispersionRun(h, mode, GCT, { distance: 100, gap: 300, name: `${name}-${spread}` }));
    needShots(need, `spread ${spread}`, r);
    values[`spread${spread}`] = { sd: st.sd };
    facts[`spread${spread}`] = { mean: st.mean, max: st.max, n: st.n, ticks: r.ticked };
  }
  values.ratio90over0 = values.spread0.sd ? round(values.spread90.sd / values.spread0.sd, 3) : null;
  return { values, facts };
}

// Single rounds: launch_projectile from `from` at a thing or a cell, ticked until it ends. Returns the launch result
// and the shot's end events {impact, destroy, ticks}.
async function launchOne(h, args, limit = 600) {
  const l = await h.call('launch_projectile', args);
  let ticked = 0;
  let end = null;
  while (ticked < limit && !end) {
    const r = await h.call('tick_sample', { maxTicks: Math.min(60, limit - ticked), until: { event: 'impact' } });
    ticked += r.ticked;
    const imp = (await h.call('events', { type: 'impact', id: l.id })).events[0];
    const des = (await h.call('events', { type: 'destroy', id: l.id })).events[0];
    end = imp ?? des ?? null;
    if (end) return { l, impact: imp ?? null, destroy: des ?? null, end };
  }
  return { l, impact: null, destroy: null, end: null };
}
async function settle(h, ticks = 30) { await h.tick(ticks); }

// ref-no-damage-rounds
// The three rounds of R-CE finding 4, and a control: a bullet round (BulletCE with CE) that must deal damage in this
// same set-up, so that "no damage" cannot come from the set-up.
const NO_DAMAGE_ROUNDS = ['Bullet_20x138mm_AP', 'Bullet_150mmKC36_APHE', 'Bullet_203mmSKC34_APHE', 'Bullet_20x139mm_APDS'];
async function refNoDamageRounds(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const round_ of NO_DAMAGE_ROUNDS) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const wallCell = add(c, 0, 8);
    await openLine(h, c, wallCell, 0);
    await startTelemetry(h, `${name}-${round_}`);
    const res = {};
    for (const kind of ['wall', 'pawn']) {
      let target = null;
      const make = async () => {
        if (kind === 'wall') {
          const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: wallCell.x, z: wallCell.z, faction: 'player' });
          await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
          return w.id;
        }
        return spawnHeld(h, wallCell);
      };
      target = await make();
      const ids = [target];
      let hits = 0;
      let tries = 0;
      while (hits < NO_DAMAGE_HITS && tries < NO_DAMAGE_HITS * 3) {
        tries++;
        const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: target, height: kind === 'wall' ? 1.0 : 0.65, targetHeight: kind === 'wall' ? 1.0 : 0.65 });
        if (r.impact?.other_id === target) hits++;
        await settle(h, 10);
        if ((await pawnState(h, target)) !== 'up') { await h.call('destroy_thing', { id: target }).catch(() => {}); target = await make(); ids.push(target); }
      }
      const dmg = (await damageLog(h)).filter((d) => ids.includes(d.victim));
      for (const id of ids) await h.call('destroy_thing', { id }).catch(() => {});
      need(`${round_} hits on the ${kind}`, NO_DAMAGE_HITS, hits);
      res[kind] = { hits, tries, damageEvents: dmg.length, damageDealt: round(dmg.reduce((t, d) => t + d.amount, 0), 1), byDef: Object.fromEntries([...new Set(dmg.map((d) => d.def))].map((d) => [d, dmg.filter((x) => x.def === d).length])) };
    }
    const key = round_.replace(/^Bullet_/, '');
    values[key] = { wallDamaged: res.wall.damageDealt > 0, pawnDamaged: res.pawn.damageDealt > 0 };
    facts[key] = res;
  }
  return { values, facts };
}

// ref-speed
const SPEED_ROUNDS = ['Bullet_20x138mm_AP', 'Bullet_155mmGCT_HE', 'Bullet_105mmL7A3_APFSDS'];
async function refSpeed(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, SPOT);
  for (const d of [40, 100]) await openLine(h, c, add(c, 0, d), 0);
  await startTelemetry(h, name);
  for (const r_ of SPEED_ROUNDS) {
    const key = r_.replace(/^Bullet_/, '');
    values[key] = {};
    facts[key] = {};
    for (const d of [40, 100]) {
      const ticks = [];
      const speeds = [];
      for (let i = 0; i < 3; i++) {
        const r = await launchOne(h, { def: r_, x: c.x, z: c.z, launcherId: s.pirate, tx: c.x, tz: c.z + d, height: 1.1, targetHeight: 0 });
        if (r.end) { ticks.push(r.end.tick - (await h.call('events', { type: 'launch', id: r.l.id })).events[0].tick); speeds.push(dist({ x: c.x + 0.5, z: c.z + 0.5 }, r.end) / Math.max(1, ticks[ticks.length - 1])); }
        await settle(h, 20);
      }
      need(`${r_} at ${d} cells: rounds that ended`, 3, ticks.length);
      values[key][`ticks${d}`] = median(ticks);
      facts[key][`d${d}`] = { ticks, cellsPerTick: speeds.map((x) => round(x, 3)) };
    }
  }
  return { values, facts };
}

// ref-armour: R-CE section 3's 11 rounds.
const ARMOUR_ROUNDS = ['Fragment_Small', 'Fragment_Large', 'Airburst_Fragment', 'Airburst_Fragment_Large', 'Bullet_20x102mmVulcan_AP', 'Bullet_20x139mm_APDS', 'Bullet_30x165mm_APDS', 'Bullet_40x365mm_AP', 'Bullet_57mmOQF_APDS', 'Bullet_88mmFLAK41_APHE', 'Bullet_105mmL7A3_APFSDS'];
const MARINE = ['Apparel_PowerArmor', 'Apparel_PowerArmorHelmet'];
const BLUNT_INJURIES = /^(Bruise|Crack|Crush)$/;
// The pawn's injuries (Hediff_Injury, Hediff_MissingPart) by hediff def, or null when they cannot be read (a pawn
// killed by the hit is no longer a spawned thing).
async function injuries(h, id) {
  let v;
  try { v = await read(h, `thing:${id}`, 'health.hediffSet.hediffs', 2); } catch { return null; }
  const counts = {};
  for (const x of listOf(v)) {
    if (!/Hediff_(Injury|MissingPart)$/.test(String(x?.$class ?? ''))) continue;
    const d = String(x?.def ?? '').replace(/^HediffDef:/, '');
    if (d) counts[d] = (counts[d] ?? 0) + 1;
  }
  return counts;
}
async function refArmour(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const available = new Set((await h.call('defs', { type: 'ThingDef', contains: '', limit: 100000 }).catch(() => ({ defs: [] }))).defs?.map((d) => d.defName ?? d) ?? []);
  for (const r_ of ARMOUR_ROUNDS) {
    const key = r_.replace(/^Bullet_/, '');
    values[key] = {};
    facts[key] = {};
    if (available.size && !available.has(r_)) { need(`${r_}: a ThingDef in this mode`, 1, 0); values[key] = { unarmoured: { deflected: null, damage: null }, marine: { deflected: null, damage: null } }; facts[key] = { missing: `no ThingDef ${r_} in this mode` }; continue; }
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const cell = add(c, 0, 6);
    await openLine(h, c, cell, 0);
    await startTelemetry(h, `${name}-${key}`);
    for (const target of ['unarmoured', 'marine']) {
      const make = async () => {
        const id = await spawnHeld(h, cell);
        await h.call('pawn_apparel', { id, strip: true, wear: target === 'marine' ? MARINE : [] });
        return id;
      };
      // A fresh pawn for every hit: no wound of an earlier hit, no part an earlier hit took off.
      const per = [];
      let tries = 0;
      while (per.length < ARMOUR_HITS && tries < ARMOUR_HITS * 3) {
        tries++;
        const pawn = await make();
        const before = (await injuries(h, pawn)) ?? {};
        const dmg0 = (await damageLog(h)).length;
        const r = await launchOne(h, { def: r_, x: c.x, z: c.z, launcherId: s.pirate, targetId: pawn, height: 0.65, targetHeight: 0.65 });
        await settle(h, 5);
        const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === pawn);
        if (r.impact?.other_id === pawn || dmg.length) {
          const after = await injuries(h, pawn);
          const killed = after === null || dmg.some((d) => d.killed);
          const added = after ? Object.entries(after).filter(([d, n]) => n > (before[d] ?? 0)).map(([d]) => d) : [];
          per.push({ dealt: dmg.reduce((t, d) => t + d.amount, 0), added, killed, deflected: !killed && added.every((d) => BLUNT_INJURIES.test(d)), outcomes: dmg.map((d) => d.outcome) });
        }
        await h.call('destroy_thing', { id: pawn }).catch(() => {});
      }
      need(`${r_} hits on the ${target} pawn`, ARMOUR_HITS, per.length);
      values[key][target] = { deflected: per.length ? round(per.filter((x) => x.deflected).length / per.length, 3) : null, damage: mean(per.map((x) => x.dealt)) };
      facts[key][target] = { hits: per.length, tries, killed: per.filter((x) => x.killed).length, injuries: [...new Set(per.flatMap((x) => x.added))], outcomes: [...new Set(per.flatMap((x) => x.outcomes))] };
    }
  }
  return { values, facts };
}

// ref-explosion. A first shell, without walls, finds where the shells burst (a shell launched at a ground cell ends a
// little beyond or short of its centre, the same point every time: CE 155 mm 0.5 cells beyond, 76 mm 2.4); the walls
// then stand at their offsets from that point's cell, so their distances from the burst are the same in both modes.
const EXPLOSION_SHELLS = ['Bullet_155mmGCT_HE', 'Bullet_76mmOtomelaraC_HE'];
const WALL_OFFSETS = { d1: { x: 1, z: 0 }, d2: { x: -2, z: 0 }, d3: { x: 0, z: 3 }, d5: { x: 3, z: 4 } };
async function refExplosion(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const shell of EXPLOSION_SHELLS) {
    const key = shell.replace(/^Bullet_/, '');
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const aim = rangeCell(s.m, { x: -30, z: -40 });
    const from = add(aim, 0, -20);
    await openLine(h, from, add(aim, 0, 8), 0);
    await startTelemetry(h, `${name}-${key}-sighting`);
    const sight = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.0, targetHeight: 0 });
    need(`${shell}: the sighting shell ended`, 1, sight.end ? 1 : 0);
    if (!sight.end) { values[key] = null; continue; }
    await settle(h, 60);
    const burst = { x: Math.floor(sight.end.x), z: Math.floor(sight.end.z) };
    const walls = {};
    for (const [k, o] of Object.entries(WALL_OFFSETS)) {
      const c = { x: burst.x + o.x, z: burst.z + o.z };
      await openArea(h, c, 0);
      const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: c.x, z: c.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
      walls[k] = w.id;
    }
    await startTelemetry(h, `${name}-${key}`);
    const shells = 3;
    const ends = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.0, targetHeight: 0 });
      if (r.end) ends.push({ x: round(r.end.x, 2), z: round(r.end.z, 2), hit: r.impact?.other_id ?? null });
      await settle(h, 30);
    }
    need(`${shell}: shells that ended`, shells, ends.length);
    const dmg = await damageLog(h);
    values[key] = {};
    // Each wall's distance from each shell's burst point (its end), centre to centre.
    const wallDist = Object.fromEntries(Object.entries(WALL_OFFSETS).map(([k, o]) => [k, ends.map((e) => round(dist(e, { x: burst.x + o.x + 0.5, z: burst.z + o.z + 0.5 }), 2))]));
    facts[key] = { sighting: { x: round(sight.end.x, 2), z: round(sight.end.z, 2) }, aimCell: aim, ends, wallDist, defs: [...new Set(dmg.map((d) => d.def))] };
    for (const [k, id] of Object.entries(walls)) {
      const on = dmg.filter((d) => d.victim === id);
      values[key][k] = { bomb: round(on.filter((d) => /^Bomb/.test(d.def)).reduce((t, d) => t + d.amount, 0) / shells, 1), all: round(on.reduce((t, d) => t + d.amount, 0) / shells, 1) };
    }
  }
  return { values, facts };
}

// ref-fragments
const FRAGMENT_SHELLS = ['Bullet_155mmGCT_HE', 'Bullet_203mmSKC34_HE', 'Bullet_88mmFLAK41_HE', 'Bullet_76mmOtomelaraC_HE', 'Bullet_20x139mm_HE'];
async function refFragments(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const shell of FRAGMENT_SHELLS) {
    const key = shell.replace(/^Bullet_/, '');
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const burst = rangeCell(s.m, { x: 0, z: 30 });
    const from = add(burst, 0, -20);
    await openLine(h, from, burst, 0);
    await startTelemetry(h, `${name}-${key}`);
    const shells = 5;
    const per = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: burst.x, tz: burst.z, height: 1.0, targetHeight: 0 });
      // Frames first (CE throws fragments over frames), so every fragment of this shell is out, then ticks for them to
      // land, then frames and ticks again.
      await frames(h);
      await settle(h, 300);
      await frames(h);
      await settle(h, 60);
      const at = r.end ? { x: r.end.x, z: r.end.z } : null;
      const launches = (await allEvents(h, 'launch')).filter((e) => e.id !== r.l.id && at && e.tick >= r.end.tick && dist(e, at) < 3 && !per.some((p) => p.ids.has(e.id)));
      const ids = new Set(launches.map((e) => e.id));
      const endsById = new Map([...(await allEvents(h, 'destroy')), ...(await allEvents(h, 'impact'))].map((e) => [e.id, e]));
      const d = launches.map((e) => (endsById.has(e.id) && at ? dist(endsById.get(e.id), at) : null));
      const counts = {};
      for (const e of launches) counts[defOf(e)] = (counts[defOf(e)] ?? 0) + 1;
      need(`${shell} ${i + 1}: the shell ended`, 1, r.end ? 1 : 0);
      need(`${shell} ${i + 1}: fragments that ended`, d.length, d.filter((x) => x !== null).length);
      per.push({ ids, counts, d });
    }
    const defs = [...new Set(per.flatMap((p) => Object.keys(p.counts)))];
    const ds = per.flatMap((p) => p.d).filter(Number.isFinite);
    values[key] = { perShell: Object.fromEntries((defs.length ? defs : ['none']).map((d) => [d, round(per.reduce((t, p) => t + (p.counts[d] ?? 0), 0) / shells, 2)])), total: round(per.reduce((t, p) => t + p.d.length, 0) / shells, 2), endMedian: ds.length ? round(median(ds), 2) : 0, endMax: ds.length ? round(Math.max(...ds), 2) : 0, within1_5: ds.length ? round(ds.filter((x) => x <= 1.5).length / ds.length, 3) : 0 };
    facts[key] = { shells, unended: per.flatMap((p) => p.d).filter((x) => x === null).length };
  }
  return { values, facts };
}

// ref-airburst. Fragments are counted in total, not per shell: with CE the shared spray throws them over several frames
// after the burst, while the next shells are already flying.
async function refAirburst(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 40);
    const turret = await placeTurret(h, s, OTO, { at, lines: [cell], ammo: 'Ammo_76mmOtomelaraC_Airburst' });
    const r = await fireAndCollect(h, { turret, target: { cell, pawn: true }, shots: AIRBURST_SHOTS, shotGap: 60, name: `${name}-hostile`, flightLimit: 600 });
    needShots(need, 'at a hostile', r);
    await frames(h);
    await h.tick(600);
    await frames(h);
    const shotIds = new Set(r.shots.map((x) => x.id));
    const ends = r.shots.map((x) => x.end).filter(Boolean);
    const frags = (await allEvents(h, 'launch')).filter((e) => !shotIds.has(e.id) && ends.some((p) => dist(e, p) < 6));
    const target = { x: cell.x + 0.5, z: cell.z + 0.5 };
    const byDef = {};
    for (const f of frags) byDef[defOf(f)] = (byDef[defOf(f)] ?? 0) + 1;
    values.hostile = { fragmentsPerShell: round(frags.length / Math.max(1, r.shots.length), 2), burstDistance: round(median(r.shots.map((x) => (x.end ? dist(x.end, target) : null))), 3) };
    facts.hostile = { shots: r.shots.length, impacts: r.shots.filter((x) => x.impact).length, burstAhead: mean(r.shots.map((x) => (x.end ? -x.along : null))), fragmentsByDef: Object.fromEntries(Object.entries(byDef).map(([k, v]) => [k, round(v / Math.max(1, r.shots.length), 2)])) };
  }
  {
    // Open ground, no hostile pawn anywhere near: launched at a ground cell (the flat solution to the ground), walls
    // (hit points raised) a cell east and west of it. A dud throws no fragment and damages neither wall.
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const cell = rangeCell(s.m, { x: -30, z: 0 });
    const from = add(cell, 0, -25);
    await openLine(h, from, cell, 0);
    const walls = [];
    for (const dx of [1, -1]) {
      const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: cell.x + dx, z: cell.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
      walls.push(w.id);
    }
    await startTelemetry(h, `${name}-ground`);
    const shells = 3;
    const ends = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: 'Bullet_76mmOtomelaraC_Airburst', x: from.x, z: from.z, launcherId: s.pirate, tx: cell.x, tz: cell.z, height: 1.0, targetHeight: 0 });
      if (r.end) ends.push({ x: round(r.end.x, 2), z: round(r.end.z, 2), impact: !!r.impact });
      await frames(h);
      await settle(h, 300);
    }
    const frags = (await allEvents(h, 'launch')).filter((e) => /Fragment/.test(defOf(e)));
    const dmg = (await damageLog(h)).filter((d) => walls.includes(d.victim));
    // A dud is a shell that ended and did nothing: every shell must have ended for "nothing" to mean anything.
    need('on open ground: shells that ended', shells, ends.length);
    need('on open ground: shells that impacted', shells, ends.filter((e) => e.impact).length);
    values.ground = { fragmentsPerShell: round(frags.length / shells, 2), dud: frags.length === 0 && dmg.length === 0 };
    facts.ground = { ends, wallDamageEvents: dmg.length };
  }
  return { values, facts };
}

// ref-guided
async function refGuided(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 60);
  const ends = [add(cell, 5, 0), add(cell, -5, 0)];
  for (const e of ends) await openLine(h, at, e, 2);
  const turret = await placeTurret(h, s, OTO, { at, lines: [cell], ammo: 'Ammo_76mmOtomelaraC_Guided' });
  await startTelemetry(h, name);
  const pawns = [];
  let pawn = null;
  let leg = 0;
  const walk = async () => {
    leg = 1 - leg;
    await h.call('order_job', { pawnId: pawn, jobDef: 'Goto', targetX: ends[leg].x, targetZ: ends[leg].z }).catch(() => {});
  };
  const engage = async () => {
    const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'Pirate', x: ends[0].x, z: ends[0].z, nearest: false });
    pawn = p.id;
    pawns.push(pawn);
    await walk();
    await h.call('turret_order_attack', { id: turret.id, targetId: pawn });
  };
  await engage();
  let ticked = 0;
  let moving = 0;
  let samples = 0;
  for (;;) {
    await h.tick(CHUNK);
    ticked += CHUNK;
    const shots = (await allEvents(h, 'launch')).filter((e) => (e.other_id === turret.id || e.other_id === turret.gunner) && pawns.includes(e.target_id));
    if (shots.length >= GUIDED_SHOTS) break;
    if (ticked > 200000) break; // short of shots: counted below (a failure, not a setup error)
    await refill(h, turret, 3);
    const st = await pawnState(h, pawn);
    if (st !== 'up') { await h.call('destroy_thing', { id: pawn }).catch(() => {}); await engage(); continue; }
    const t = await h.thing(pawn);
    samples++;
    if (t?.pawn?.curJob && /Goto/.test(String(t.pawn.curJob))) moving++;
    if (t && dist(t, ends[leg]) < 1.5) await walk();
    else if (!/Goto/.test(String(t?.pawn?.curJob ?? ''))) await walk();
  }
  await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
  if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
  await h.tick(300);
  const launches = (await allEvents(h, 'launch')).filter((e) => (e.other_id === turret.id || e.other_id === turret.gunner) && pawns.includes(e.target_id)).slice(0, GUIDED_SHOTS);
  const impacts = new Map([...(await allEvents(h, 'destroy')), ...(await allEvents(h, 'impact'))].map((e) => [e.id, e]));
  const dmg = await damageLog(h);
  need('guided shots launched', GUIDED_SHOTS, launches.length);
  need('guided shots ended', GUIDED_SHOTS, launches.filter((l) => impacts.has(l.id)).length);
  const hits = launches.map((l) => {
    const end = impacts.get(l.id);
    if (!end) return false;
    if (end.type === 'impact' && pawns.includes(end.other_id)) return true;
    return dmg.some((d) => pawns.includes(d.victim) && Math.abs(d.tick - end.tick) <= 1);
  });
  return { values: { hitShare: round(hits.filter(Boolean).length / Math.max(1, launches.length), 3) }, facts: { shots: launches.length, direct: launches.filter((l) => impacts.get(l.id)?.type === 'impact' && pawns.includes(impacts.get(l.id)?.other_id)).length, targets: pawns.length, movingShare: round(moving / Math.max(1, samples), 2), ticks: ticked } };
}

// ref-traverse: the top's heading (degrees, 0 north, clockwise).
const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
async function traverseOne(h, mode, def, distance) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cells = { north: add(at, 0, distance), east: add(at, distance, 0), west: add(at, -distance, 0) };
  const indirect = /indirect/.test(def);
  const turret = await placeTurret(h, s, def, { at, heading: 0, lines: indirect ? [] : Object.values(cells) });
  if (indirect) for (const c of Object.values(cells)) await openArea(h, c, 1);
  await startTelemetry(h, `traverse-${def}`);
  const shooters = [turret.id, turret.gunner];
  const firstLaunchAt = async (cell, limit) => {
    let ticked = 0;
    while (ticked < limit) {
      await keepGunner(h, turret.gunner);
      const r = await h.call('tick_sample', { maxTicks: Math.min(300, limit - ticked), until: { event: 'launch' }, read: [{ as: 'rot', root: `thing:${turret.id}`, path: 'top.CurRotation' }] });
      ticked += r.ticked;
      const l = (await allEvents(h, 'launch')).find((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tx === cell.x && e.tz === cell.z);
      if (l) return { launch: l, rows: r.rows };
    }
    return null;
  };
  const order = async (cell) => {
    await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z });
  };
  const LIMIT = 6000;
  // Settle on north: fire there, then the order cleared, and 120 ticks.
  await refill(h, turret, 100);
  await order(cells.north);
  // A turret that never fires at a cell is a failure of the case (counted: launches), not a setup error.
  const out = { launches: {} };
  out.launches.north = (await firstLaunchAt(cells.north, LIMIT)) ? 1 : 0;
  if (!out.launches.north) return out;
  for (const [label, key, heading] of [['turn90', 'east', 90], ['turn180', 'west', 270]]) {
    // The burst at the last cell finished, the order cleared, the cooldown over, then 60 ticks: the turret idle.
    await h.call('tick_sample', { maxTicks: 3000, until: { event: 'burst_complete' } });
    await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
    await keepGunner(h, turret.gunner);
    for (let i = 0; i < 100; i++) {
      const tb = (await h.thing(turret.id))?.turret ?? {};
      const busy = [tb.cooldownTicksLeft, tb.warmupTicksLeft].some((v) => Number(v) > 0);
      if (!busy) break;
      await h.tick(30);
    }
    await h.tick(60);
    await refill(h, turret, 100);
    const t0 = (await h.call('status')).ticksGame;
    const rot0 = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
    await order(cells[key]);
    const rows = [];
    let r = null;
    let ticked = 0;
    while (ticked < LIMIT) {
      await keepGunner(h, turret.gunner);
      const x = await h.call('tick_sample', { maxTicks: Math.min(300, LIMIT - ticked), until: { event: 'launch' }, read: [{ as: 'rot', root: `thing:${turret.id}`, path: 'top.CurRotation' }] });
      ticked += x.ticked;
      rows.push(...x.rows);
      const l = (await allEvents(h, 'launch')).find((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tx === cells[key].x && e.tz === cells[key].z && e.tick > t0);
      if (l) { r = l; break; }
    }
    out.launches[key] = r ? 1 : 0;
    if (!r) { out[label] = null; break; }
    const onTarget = rows.find((row) => Number.isFinite(Number(row.rot)) && angleDiff(Number(row.rot), heading) <= 1);
    const moved = rows.find((row) => Number.isFinite(Number(row.rot)) && angleDiff(Number(row.rot), rot0) > 0.05);
    out[label] = { ticksToHeading: onTarget ? onTarget.tick - t0 : null, ticksToFire: r.tick - t0, ticksTurning: onTarget && moved ? onTarget.tick - moved.tick : null };
    out[`${label}Start`] = round(rot0, 2);
    // The top's heading every 60 ticks from the order (facts only).
    out[`${label}Path`] = rows.filter((x, i) => i === 0 || Math.floor((x.tick - t0) / 60) !== Math.floor((rows[i - 1].tick - t0) / 60)).map((x) => [x.tick - t0, round(Number(x.rot), 1)]);
  }
  return out;
}
async function refTraverse(h, { mode, need }) {
  const values = {};
  const facts = {};
  for (const [k, def, d] of [['flak38', FLAK, 30], ['gct155', GCT, 30], ['karl600', KARL, 60]]) {
    const o = await traverseOne(h, mode, def, d);
    for (const cell of ['north', 'east', 'west']) need(`${def}: a launch at the ${cell} cell`, 1, o.launches[cell] ?? 0);
    values[k] = { turn90: o.turn90 ?? null, turn180: o.turn180 ?? null };
    facts[k] = { startHeadings: { turn90: o.turn90Start, turn180: o.turn180Start }, headingPath: { turn90: o.turn90Path, turn180: o.turn180Path } };
  }
  return { values, facts };
}

// ref-shield
const SHIELD_SEED = 7000;
async function seededGunner(h, at) {
  for (let i = 0; i < 12; i++) {
    const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: at.x, z: at.z, seed: SHIELD_SEED + i });
    if (!(await h.thing(p.id))?.pawn?.incapableOfViolence) {
      // Marine armour and helmet, so that a rifle round does not kill him (a replacement mans the turret anew); which
      // body or turret a round meets does not depend on what he wears.
      await h.call('pawn_apparel', { id: p.id, strip: true, wear: MARINE });
      return { id: p.id, seed: SHIELD_SEED + i };
    }
    await h.call('destroy_thing', { id: p.id });
  }
  throw new SetupError('ref-shield: no seeded colonist capable of violence');
}
async function refShield(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const round_ = mode === 'ce' ? 'Bullet_556x45mmNATO_FMJ' : 'Bullet_AssaultRifle';
  const rand = seeded(7);
  for (const [dir, o] of Object.entries({ front: { x: 0, z: 12 }, side: { x: 12, z: 0 }, rear: { x: 0, z: -12 } })) {
    const s = await range(h, mode);
    // The gunner is a seeded colonist (the first of seeds SHIELD_SEED.. capable of violence, which the burst north needs),
    // and every replacement is the same seed's pawn: one body in the seat for the whole case. With the range's gunner
    // and replacements of other seeds the side and rear shares moved from 0.65 to 0.83 between CE runs.
    await dropColonists(h, s.m, []);
    const at = rangeCell(s.m, SPOT);
    const seat = await seededGunner(h, add(at, -4, -3)); // off every line of the case
    s.gunner = seat.id;
    const from = add(at, o.x, o.z);
    await openLine(h, at, from, 1);
    const north = add(at, 0, 30);
    const turret = await placeTurret(h, s, FLAK, { at, heading: 0, lines: [north] });
    // The top's state is the case's own (docs/TODO.md 99: with CE a turret of an earlier case with the same thing id
    // left its traverse state, and a top set to 0 turned to 270 by itself; seen 2026-12-06): one burst at a ground cell
    // north, the order cleared, the turret idle, the top then checked to face north.
    await startTelemetry(h, `${name}-${dir}-settle`);
    await h.call('turret_order_attack', { id: turret.id, x: north.x, z: north.z });
    await h.call('tick_sample', { maxTicks: 3000, until: { event: 'burst_complete' } });
    await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
    await h.tick(300);
    const rot = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
    need(`${dir}: the top faces north after its burst north (it faced ${round(rot, 1)})`, 1, angleDiff(rot, 0) <= 1 ? 1 : 0);
    if (angleDiff(rot, 0) > 1) { values[dir] = { gunnerShare: null }; continue; }
    await startTelemetry(h, `${name}-${dir}`);
    let gunner = turret.gunner;
    const gunners = [gunner];
    let toGunner = 0;
    let toTurret = 0;
    let other = 0;
    let tries = 0;
    while (toGunner + toTurret < SHIELD_HITS && tries < SHIELD_HITS * 4) {
      tries++;
      // The gunner's box runs from barrelHeight - 1 to barrelHeight (Flak 38: 0.1-1.1); aim in its 45-85% band.
      const th = 0.1 + 0.45 + 0.4 * rand();
      const r = await launchOne(h, { def: round_, x: from.x, z: from.z, launcherId: s.pirate, targetId: gunner, height: 1.0, targetHeight: th }, 120);
      const hit = r.impact?.other_id;
      if (gunners.includes(hit)) toGunner++;
      else if (hit === turret.id) toTurret++;
      else other++;
      await settle(h, 3);
      // One gunner for the whole series where he survives: his wounds are cleared after every hit (HediffSet.Clear),
      // so the same body sits in the seat (the first CE runs, which replaced him with other colonists whenever he went
      // down, 15-19 times per direction, gave front shares of 0.65 and 0.27).
      if (gunners.includes(hit)) await read(h, `thing:${gunner}`, 'health.hediffSet.Clear()').catch(() => {});
      if ((await pawnState(h, gunner)) !== 'up') {
        await h.call('destroy_thing', { id: gunner }).catch(() => {});
        const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: at.x - 4, z: at.z - 3, seed: seat.seed });
        await h.call('pawn_apparel', { id: p.id, strip: true, wear: MARINE });
        const m = await h.call('man_turret', { id: turret.id, pawnId: p.id, timeoutTicks: 1500 });
        if (!m.manned) throw new SetupError('ref-shield: the replacement gunner did not man the turret');
        gunner = p.id;
        gunners.push(gunner);
        await h.call('set_member', { root: `thing:${turret.id}`, path: 'NonSnapTurretRot', value: 0 }).catch(() => {});
        await h.call('set_member', { root: `thing:${turret.id}`, path: 'top.CurRotation', value: 0 }).catch(() => {});
      }
    }
    need(`${dir}: rounds that hit the gunner or the turret`, SHIELD_HITS, toGunner + toTurret);
    values[dir] = { gunnerShare: round(toGunner / Math.max(1, toGunner + toTurret), 3) };
    facts[dir] = { toGunner, toTurret, other, tries, gunners: gunners.length, round: round_, topRotationAfter: round(Number(await read(h, `thing:${turret.id}`, 'top.CurRotation').catch(() => NaN)), 2) };
  }
  return { values, facts };
}

// ref-indirect: along the range's diagonal, from its south-west part.
async function refIndirect(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const d of [60, 150, 220]) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, { x: -88, z: -88 });
    const k = Math.round(d / Math.SQRT2);
    const cell = add(at, k, k);
    if (cell.x >= s.m.origin.x + s.m.size - 3 || cell.z >= s.m.origin.z + s.m.size - 3) throw new SetupError(`ref-indirect: the ${d}-cell target (${cell.x},${cell.z}) is off the range`);
    await openArea(h, cell, 1);
    const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 45, lines: [cell] });
    const r = await fireAndCollect(h, { turret, target: { cell }, shots: INDIRECT_SHOTS, shotGap: 300, name: `${name}-${d}`, flightLimit: 1500, limit: 120000 });
    needShots(need, `${d} cells`, r);
    values[`d${d}`] = { speed: median(r.shots.map((x) => x.speed)), flightTicks: median(r.shots.map((x) => x.flightTicks)), alongSd: stats(r.shots.map((x) => x.along)).sd, crossSd: stats(r.shots.map((x) => x.crossRaw)).sd };
    facts[`d${d}`] = { distance: round(dist(at, cell), 1), n: r.shots.length, ended: r.shots.filter((x) => x.end).length, alongMean: stats(r.shots.map((x) => x.along)).mean, crossMean: stats(r.shots.map((x) => x.crossRaw)).mean, speeds: [...new Set(r.shots.map((x) => x.speed))], ticks: r.ticked };
  }
  return { values, facts };
}

// ref-casings
async function casingDefs(h, projectile) {
  const d = await h.call('def_dump', { defName: projectile, type: 'ThingDef', depth: 3 });
  const p = d.tree?.projectile ?? {};
  return { mote: p.casingMoteDefname ?? null, filth: p.casingFilthDefname ?? null, drops: p.dropsCasings ?? null };
}
async function refCasings(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const [k, def, shots, gap] of [['flak38', FLAK, scaled(60), 24], ['oto76', OTO, scaled(60), 60]]) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 30);
    const turret = await placeTurret(h, s, def, { at, lines: [cell] });
    const r = await fireAndCollect(h, { turret, target: { cell }, shots, shotGap: gap, name: `${name}-${k}` });
    needShots(need, k, r);
    const projectile = r.shots[0]?.def;
    const cd = projectile ? await casingDefs(h, projectile) : {};
    const flecks = (await allEvents(h, 'fleck')).filter((e) => cd.mote && defOf(e) === cd.mote);
    const filth = cd.filth ? (await h.call('things_near', { x: at.x, z: at.z, radius: 4 + turret.half, def: cd.filth })).things ?? [] : [];
    values[k] = { flecksPerShot: round(flecks.length / Math.max(1, r.shots.length), 3), filthPerShot: round(filth.length / Math.max(1, r.shots.length), 3) };
    facts[k] = { projectile, casing: cd, shots: r.shots.length, flecks: flecks.length, filthThings: filth.length };
  }
  return { values, facts };
}

// ------------------------------------------------------------------ the case table

const bands = (fn) => fn;
const spreadOr = (k, other) => (/(^|\.)(sd|max|alongSd|crossSd)$/.test(k) ? SPREAD : other);
const C = (name, area, measure, bandOf, extra = {}) => ({ run: combatCase(name, measure, bandOf), modes: ['ce', 'standalone'], area, ...extra });

const TABLE = {
  'ref-dispersion': C('ref-dispersion', 'accuracy', refDispersion, bands(() => SPREAD)),
  'ref-burst-pattern': C('ref-burst-pattern', 'accuracy', refBurstPattern, bands(() => SHARE)),
  'ref-dark-rain': C('ref-dark-rain', 'accuracy', refDarkRain, bands(() => SPREAD)),
  'ref-spread-reduction': C('ref-spread-reduction', 'accuracy', refSpreadReduction, bands((k) => (k === 'ratio90over0' ? { abs: 0.25 } : SPREAD))),
  'ref-no-damage-rounds': C('ref-no-damage-rounds', 'damage', refNoDamageRounds, bands(() => EQUAL)),
  'ref-speed': C('ref-speed', 'flight', refSpeed, bands(() => TIME)),
  'ref-armour': C('ref-armour', 'damage', refArmour, bands((k) => (/deflected$/.test(k) ? SHARE : { ratio: [0.67, 1.5], abs: 3 }))),
  'ref-explosion': C('ref-explosion', 'explosions', refExplosion, bands(() => ({ ratio: [0.67, 1.5], abs: 5 }))),
  'ref-fragments': C('ref-fragments', 'fragments', refFragments, bands((k) => (/within1_5$/.test(k) ? SHARE : /end(Median|Max)$/.test(k) ? { ratio: [0.5, 2], abs: 2 } : COUNT))),
  'ref-airburst': C('ref-airburst', 'fragments', refAirburst, bands((k) => (/dud$/.test(k) ? EQUAL : /burstDistance$/.test(k) ? { ratio: [0.67, 1.5], abs: 1 } : COUNT))),
  'ref-guided': C('ref-guided', 'guided', refGuided, bands(() => SHARE)),
  'ref-traverse': C('ref-traverse', 'traverse', refTraverse, bands(() => ({ rel: 0.1, abs: 2 }))),
  'ref-shield': C('ref-shield', 'shield', refShield, bands(() => SHARE)),
  'ref-indirect': C('ref-indirect', 'indirect', refIndirect, bands((k) => spreadOr(k, TIME))),
  'ref-casings': C('ref-casings', 'casings', refCasings, bands((k) => (/filth/.test(k) ? SHARE : COUNT))),
};

// Cases outside their band without CE today (Task 7's Standalone run, 2026-12-06), and the task of the phase 5 plan
// that makes each pass (by the plan's task list: flight 9, accuracy 10, traverse 11, penetration and damage 12,
// explosions and the three rounds' defs 13, fragments and airburst 14, indirect 15, shield 17, casings 18). Each task
// removes the flag of its cases. ref-dark-rain, ref-spread-reduction and ref-guided are inside their bands today.
const PENDING = {
  'ref-dispersion': 'Task 10',
  'ref-burst-pattern': 'Task 10',
  'ref-no-damage-rounds': 'Task 13',
  'ref-speed': 'Task 9',
  'ref-armour': 'Task 12',
  'ref-explosion': 'Task 13',
  'ref-fragments': 'Task 14',
  'ref-airburst': 'Task 14',
  'ref-traverse': 'Task 11',
  'ref-shield': 'Task 17',
  'ref-indirect': 'Task 15',
  'ref-casings': 'Task 18',
};

export const CASES = Object.fromEntries(Object.entries(TABLE).map(([n, c]) => [n, PENDING[n] ? { ...c, modes: ['ce'], pendingUntil: PENDING[n] } : c]));

async function main() {
  const args = parseArgs();
  RECORD = args['record-reference'] === true;
  const mode = String(args.mode || '');
  if (RECORD && mode !== 'ce') {
    console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: '--record-reference records CE mode only' }));
    process.exit(2);
  }
  let table = CASES;
  const all = !args.case || args.case === 'all';
  const pending = Object.keys(CASES).filter((n) => CASES[n].pendingUntil && !CASES[n].modes.includes(mode));
  if (all && pending.length) for (const n of pending) console.error(`pending: ${n} (${mode}; until ${CASES[n].pendingUntil}; name it to run it)`);
  if (!all) {
    const named = String(args.case).split(',');
    table = Object.fromEntries(Object.entries(CASES).map(([n, c]) => [n, named.includes(n) && c.pendingUntil ? { ...c, modes: [...new Set([...c.modes, mode])] } : c]));
  }
  await runCli(table, { tmpPrefix: 'amc-combat-', args });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
