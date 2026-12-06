#!/usr/bin/env node
// Every AMC turret fires, checked in-game through RimTestHarness against an already running game of either mode
// (Combat Extended or AMC Standalone).
//
//   node DevTools/dualmode/turret_smoke.mjs --port=18620 --out=<file.jsonl> [--only=<def>] [--from=<i> --count=<n>]
//        [--resume] [--expect=56]
//
// Lists AMC's turret building defs from the game (`defs` of AMC's pack, then `def_dump` -> the ThingDefs with
// `building.turretGunDef`), sorted by name, and runs the `fire` case of standalone_fire.mjs for each on the prepared
// range `flat` of the game's mode, loaded again for each turret and each attempt (ranges.mjs builds the ranges; build
// them first, with no game of that mode running): the turret at RANGE_SPOT, its target straight north (a manned
// turret's gunner is a colonist capable of violence), with standalone_fire's retry rule
// (withRetries), the same in both modes: up to 3 attempts while a setup error; an attempt with 0 launches and no other
// failed check gets ONE retry (one with 0 launches that also logged an error, a probe note, lost rounds or wrote a bad
// telemetry row fails at once); and, in CE mode, an attempt whose only failure is Combat Extended's suppression error
// (docs/TODO.md 35: noErrors the only failed check, every new error's trace naming SuppressionUtility.
// InterceptorZonesFor) gets ONE retry. A second such attempt is final. Any other result is final.
// Appends one JSON line per turret to --out: {turret, backend, pass, attempts, attemptOutcomes, stalled, launches,
// impacts, newErrors, firstErrorTrace (the first new error with its stack), reason (with the first probe note's text when
// noProbeNotes failed), probeNotes (only then: the notes' text, docs/TODO.md 100), fleckCapReached (the harness's fleck
// cap note was written: information, not a failure), noLaunchSnapshots}; attemptOutcomes is every attempt's outcome (`pass`, `fail: <checks>`,
// `no-launch`, `ce-suppression-error: …`, `setup-error: <message>`); stalled is true when the turret failed because its last attempt fired nothing;
// noLaunchSnapshots is [{attempt, snapshot}] for every attempt that fired nothing (standalone_fire's noLaunchSnapshot).
// Then a final summary line {summary: true, backend, total, passed, failed: [{turret, reason, stalled}], missing,
// attempts: {n: count}, outcomes: {kind: count over every attempt}, noLaunch: [turrets that fired nothing in some
// attempt], ceSuppressionRetried: [turrets with an attempt of outcome `ce-suppression-error`]}. run_phase3.sh limits
// how many turrets may need each kind of retry.
//   --only=<def>         just that turret (comma-separated list allowed)
//   --from=<i> --count=<n>  a slice of the sorted list (0-based)
//   --resume             skip turrets that already have a line in --out (the summary covers every selected turret
//                        with a line in the file)
//   --expect=<n>         fail (exit 2) unless the game lists exactly n turrets (default 56; 0 disables)
// Progress goes to stderr. Exit 0 when every selected turret passed, 1 when any failed, 2 on bad input or no game.

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { CE_SUPPRESSION, fire, outcomeKind, withRetries } from './standalone_fire.mjs';

const PACKAGE_ID = 'faryzal2020.amcce_copy';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)=?(.*)$/);
  return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
}));
const port = Number(args.port || 18620);
const out = typeof args.out === 'string' ? args.out : null;
const expect = args.expect === undefined ? 56 : Number(args.expect);
if (!out) {
  console.error('usage: turret_smoke.mjs --port=<n> --out=<file.jsonl> [--only=<def>] [--from=<i> --count=<n>] [--resume] [--expect=56]');
  process.exit(2);
}

async function call(cmd, body = {}, timeoutMs = 120000) {
  const res = await fetch(`http://127.0.0.1:${port}/${cmd}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, timeout_ms: timeoutMs }),
  });
  const json = JSON.parse(await res.text());
  if (!json.ok) throw new Error(`${cmd} ${JSON.stringify(body)} failed: ${json.error}`);
  return json.result;
}

async function listTurrets() {
  const r = await call('defs', { type: 'ThingDef', mod: PACKAGE_ID, limit: 5000 });
  const names = r.defs.map((d) => (typeof d === 'string' ? d : d.defName)).filter(Boolean);
  const turrets = [];
  for (const name of names) {
    const d = await call('def_dump', { defName: name, type: 'ThingDef', depth: 2 });
    if (d.tree?.building?.turretGunDef) turrets.push(name);
  }
  return turrets.sort();
}

const log = (m) => console.error(`[turret_smoke] ${m}`);

let status;
try {
  status = await call('status', {}, 5000);
} catch (e) {
  console.error(`no game on port ${port}: ${e.message}`);
  process.exit(2);
}
const backend = status.backend;

let all;
try {
  all = await listTurrets();
} catch (e) {
  console.error(`could not list turrets: ${e.message}`);
  process.exit(2);
}
log(`${backend}: ${all.length} AMC turret defs`);
if (expect && all.length !== expect) {
  console.error(`expected ${expect} AMC turret defs, the game lists ${all.length}`);
  process.exit(2);
}

let selected = all;
if (typeof args.only === 'string') {
  const want = args.only.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = want.filter((w) => !all.includes(w));
  if (unknown.length) { console.error(`not an AMC turret: ${unknown.join(', ')}`); process.exit(2); }
  selected = want;
}
if (args.from !== undefined || args.count !== undefined) {
  const from = Number(args.from || 0);
  const count = args.count === undefined ? selected.length : Number(args.count);
  selected = selected.slice(from, from + count);
}

const readLines = () => (existsSync(out) ? readFileSync(out, 'utf8').split('\n') : [])
  .map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((x) => x && typeof x.turret === 'string');
const done = new Set(args.resume ? readLines().map((x) => x.turret) : []);

let i = 0;
for (const turret of selected) {
  i++;
  if (done.has(turret)) { log(`${i}/${selected.length} ${turret}: already in ${out}, skipped`); continue; }
  const t0 = Date.now();
  const { result: r, attempts, outcomes, snapshots } = await withRetries(() => fire({ port, turret }), { ceSuppressionRetry: true });
  const stalled = outcomeKind(outcomes[outcomes.length - 1]) === 'no-launch';
  let line;
  if (r.setupError) {
    line = { turret, backend, pass: false, attempts, attemptOutcomes: outcomes, stalled, launches: 0, impacts: 0, newErrors: [], reason: `setup error: ${r.setupError}`, noLaunchSnapshots: snapshots };
  } else {
    const d = r.details;
    const failed = Object.entries(d.checks).filter(([, ok]) => !ok).map(([k]) => k);
    // A failed noProbeNotes says which notes (docs/TODO.md 100): standalone_fire keeps up to 5 notes' text, the harness's
    // fleck cap note left out.
    const notes = failed.includes('noProbeNotes') ? (d.notes ?? []) : null;
    line = {
      turret,
      backend: r.backend ?? backend,
      pass: r.pass,
      attempts,
      attemptOutcomes: outcomes,
      stalled: !r.pass && stalled,
      launches: d.launches,
      impacts: d.impacts,
      newErrors: d.errors,
      firstErrorTrace: d.firstErrorTrace ?? null,
      reason: r.pass ? null : `${stalled ? 'no launch: ' : ''}failed checks: ${failed.join(', ')}${notes?.length ? ` (probe note: ${notes[0]})` : ''}`,
      ...(notes ? { probeNotes: notes } : {}),
      ammo: d.ammo,
      mag: [d.mag0, d.magNow],
      hits: d.hits,
      // The harness stopped recording flecks in this run (its "fleck cap reached" note): a fact, not a failure.
      fleckCapReached: d.fleckCapReached === true,
      noLaunchSnapshots: snapshots,
    };
  }
  appendFileSync(out, JSON.stringify(line) + '\n');
  log(`${i}/${selected.length} ${turret}: ${line.pass ? 'PASS' : 'FAIL'} (attempts ${attempts}, launches ${line.launches}, ${((Date.now() - t0) / 1000).toFixed(0)}s)${line.reason ? ' ' + line.reason : ''}`);
}

// Summary over every selected turret that has a line in the file (the last line per turret counts).
const last = new Map();
for (const x of readLines()) last.set(x.turret, x);
const rows = selected.map((t) => last.get(t)).filter(Boolean);
const missing = selected.filter((t) => !last.has(t));
const failed = rows.filter((x) => !x.pass).map((x) => ({ turret: x.turret, reason: x.reason, stalled: !!x.stalled }));
const attemptsDist = {};
for (const x of rows) attemptsDist[x.attempts] = (attemptsDist[x.attempts] || 0) + 1;
const outcomeCounts = {};
for (const x of rows) for (const o of x.attemptOutcomes || []) outcomeCounts[outcomeKind(o)] = (outcomeCounts[outcomeKind(o)] || 0) + 1;
const noLaunch = rows.filter((x) => (x.attemptOutcomes || []).some((o) => outcomeKind(o) === 'no-launch')).map((x) => x.turret);
const ceSuppressionRetried = rows.filter((x) => (x.attemptOutcomes || []).some((o) => outcomeKind(o) === CE_SUPPRESSION)).map((x) => x.turret);
const summary = { summary: true, backend, total: selected.length, passed: rows.filter((x) => x.pass).length, failed, missing, attempts: attemptsDist, outcomes: outcomeCounts, noLaunch, ceSuppressionRetried };
appendFileSync(out, JSON.stringify(summary) + '\n');
console.log(JSON.stringify(summary));
process.exit(failed.length || missing.length ? 1 : 0);
