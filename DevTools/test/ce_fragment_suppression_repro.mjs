#!/usr/bin/env node
// Reproduces Combat Extended's suppression error of docs/TODO.md 35, through RimTestHarness, against an already running
// CE-mode game (RimWorld + Harmony + Combat Extended + AMC + RimTestHarness; see the harness README for `runner.js launch`).
//
//   node DevTools/dualmode/ce_fragment_suppression_repro.mjs [--port=18620] [--mode=down|plain|cell] [--trials=24]
//        [--turret=Turret_106mmM40_Base] [--ammo=Ammo_106mmM40_HEAT]
//
// One fresh quicktest game: the player's manned turret (a gunner capable of violence) on a cell with a clear line, then
// per trial a hostile Drifter 15-21 cells away holding still (an ordered Wait job); with --mode=down it is downed first
// (debug action "T: Damage Until Down"), which makes a kill by the shell's first fragments far more likely; with
// --mode=cell the turret aims at the pawn's cell instead of the pawn. The magazine is refilled, the turret is ordered to
// attack, and the trial ticks until the pawn is dead or 900 ticks have passed. Per shell it records the fragments the
// shell threw inside its own impact (fragment launches and impacts logged before the shell's impact event: CE throws
// them synchronously) and whether one of them killed a pawn; per trial whether the log got the exception
// "… SuppressionUtility.InterceptorZonesFor …" (`izf`).
//
// Prints one line per trial and a final JSON line {trials, izf (trials with the error), syncKill (trials where a
// fragment thrown inside the impact killed a pawn), shells, shellsOnPawn, noShot}. Expected (2026-12-05, CE workshop
// build of that day): the error comes exactly in the trials where a synchronous fragment kills the pawn; with
// --mode=down about 10 of 24 trials (5 of 14 on the trees from before phase 3), with --mode=plain about 1 in 16.
// `--turret=Turret_105mmLeo1A5_Base --ammo=Ammo_105mmL7A3_HEAT` fires Bullet_105mmL7A3_HEAT, the only other AMC shell
// with both an explosion radius and fragments (not measured; the same is expected). Exit 0 when the trials ran (it
// measures, it does not judge); exit 2 when no CE game answers or no placement is found.

import { client, freshGame, spawnGunner } from './standalone_fire.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)=?(.*)$/);
  return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
}));
const port = Number(args.port || 18620);
const mode = String(args.mode || 'down');
const trials = Number(args.trials || 24);
const TURRET = String(args.turret || 'Turret_106mmM40_Base');
const AMMO = String(args.ammo || 'Ammo_106mmM40_HEAT');
if (!['down', 'plain', 'cell'].includes(mode)) { console.error(`--mode must be down, plain or cell, not ${mode}`); process.exit(2); }
const h = client(port);
const IZF = /SuppressionUtility\.InterceptorZonesFor/;

// A straight line of `n` cells from `from` in direction `d` (from its third cell on) with nothing in the way.
async function lineClear(from, d, n) {
  for (let i = 3; i <= n + 1; i++) {
    const ci = await h.call('cell_info', { x: from.x + d.x * i, z: from.z + d.z * i }).catch(() => null);
    if (!ci || !ci.standable || ci.roofed || ci.fogged) return false;
    if (ci.things.some((t) => /^(Building|Mineable)$/.test(t.cls) || /Tree/.test(t.def || ''))) return false;
  }
  return true;
}

async function main() {
  try {
    if ((await h.call('status', {}, 5000)).backend !== 'CE') { console.error('needs a Combat Extended game'); process.exit(2); }
  } catch (e) { console.error(`no game on port ${port}: ${e.message}`); process.exit(2); }
  await freshGame(h);
  const st = await h.call('status');
  let place = null;
  for (const f of [[0.5, 0.5], [0.33, 0.5], [0.66, 0.5], [0.5, 0.33], [0.5, 0.66], [0.33, 0.33], [0.66, 0.66]]) {
    const c = await h.call('find_cell', { x: Math.floor(st.mapSize.x * f[0]), z: Math.floor(st.mapSize.z * f[1]), radius: 20, clearRadius: 5 }).catch(() => null);
    if (!c) continue;
    for (const d of [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }]) if (await lineClear(c, d, 22)) { place = { c, d }; break; }
    if (place) break;
  }
  if (!place) { console.error('no cell with a clear 22-cell line'); process.exit(2); }
  const { c, d } = place;
  const turret = await h.call('spawn_thing', { defName: TURRET, x: c.x, z: c.z, faction: 'player', power: true });
  const gunner = await spawnGunner(h, { x: c.x - d.x * 3, z: c.z - d.z * 3 + (d.z === 0 ? 3 : 0) });
  const m = await h.call('man_turret', { id: turret.id, pawnId: gunner.id, timeoutTicks: 1500 });
  console.log(`${TURRET} #${turret.id} at (${c.x},${c.z}) facing (${d.x},${d.z}), manned ${m.manned}; mode ${mode}, ${trials} trials`);
  const spot = (t) => { const k = 15 + 2 * (t % 4); return { x: c.x + d.x * k, z: c.z + d.z * k }; };
  const results = { trials: 0, izf: 0, syncKill: 0, shells: 0, shellsOnPawn: 0, noShot: 0 };
  for (let t = 0; t < trials; t++) {
    const target = spot(t);
    await h.call('turret_ammo', { id: turret.id, ammoDef: AMMO });
    // Corpses of earlier trials near the target cell would take hits.
    const corpses = await h.call('query_things', { class: 'Corpse', limit: 50 }).catch(() => ({ things: [] }));
    for (const x of corpses.things) if (Math.abs(x.x - target.x) <= 4 && Math.abs(x.z - target.z) <= 4) await h.call('destroy_thing', { id: x.id }).catch(() => {});
    const cursor = (await h.call('status')).logCount;
    await h.call('telemetry_stop').catch(() => {});
    await h.call('telemetry_start', { runId: `ce_fragment_suppression_repro-${mode}-${Date.now()}` });
    const pawn = await h.call('spawn_pawn', { kindDef: 'Drifter', faction: 'hostile', x: target.x, z: target.z });
    await h.call('order_job', { pawnId: pawn.id, jobDef: 'Wait', targetX: pawn.x, targetZ: pawn.z });
    if (mode === 'down') await h.call('debug_action', { path: 'Actions\\T: Damage Until Down', pawnId: pawn.id });
    if (mode === 'cell') await h.call('turret_order_attack', { id: turret.id, x: pawn.x, z: pawn.z });
    else await h.call('turret_order_attack', { id: turret.id, targetId: pawn.id }).catch((e) => console.log(`  order failed: ${e.message}`));
    let dead = false;
    for (let k = 0; k < 30 && !dead; k++) {
      await h.tick(30);
      const p = await h.thing(pawn.id).catch(() => null);
      dead = !p || p.pawn?.dead;
    }
    await h.tick(60);
    const ev = (await h.call('events', { limit: 5000 })).events;
    const shells = ev.filter((e) => e.type === 'launch' && /^Bullet_/.test(e.detail || '') && (e.other_id === turret.id || e.other_id === gunner.id));
    const lines = [];
    let syncKill = false;
    for (const s of shells) {
      const imp = ev.find((e) => e.type === 'impact' && e.id === s.id);
      // Fragments the shell launched in the same tick and before its own impact event: thrown inside its impact.
      const frags = ev.filter((e) => e.type === 'launch' && e.other_id === s.id && (!imp || (e.tick === imp.tick && e.seq < imp.seq)));
      const hits = frags.map((fl) => ev.find((e) => e.type === 'impact' && e.id === fl.id && (!imp || e.seq < imp.seq))).filter(Boolean).map((e) => (e.other_id >= 0 ? e.detail : 'ground'));
      if (hits.some((x) => /dead/.test(x))) syncKill = true;
      if (imp && imp.other_id === pawn.id) results.shellsOnPawn++;
      lines.push(`${imp ? imp.detail : 'NO-IMPACT'} sync[${hits.join(',')}]`);
    }
    const errs = (await h.call('log', { since: cursor, level: 'error', limit: 50 })).entries.map((e) => String(e.text || ''));
    const izf = errs.filter((e) => IZF.test(e)).length;
    results.trials++;
    results.shells += shells.length;
    if (izf) results.izf++;
    if (syncKill) results.syncKill++;
    if (!shells.length) results.noShot++;
    console.log(`trial ${t} ${mode}: dead=${dead} shells=${shells.length} izf=${izf} otherErrors=${errs.length - izf} | ${lines.join(' ; ')}`);
    const other = errs.find((e) => !IZF.test(e));
    if (other) console.log(`  other error: ${other.split('\n')[0].slice(0, 200)}`);
  }
  await h.call('telemetry_stop').catch(() => {});
  console.log(JSON.stringify(results));
}

await main();
