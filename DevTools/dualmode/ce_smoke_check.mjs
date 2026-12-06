#!/usr/bin/env node
// The CE turret smoke's verdict for the gate (run_phase5.sh step 7; it was run_phase3.sh's step 7).
//
//   node DevTools/dualmode/ce_smoke_check.mjs <smoke.ce.jsonl> <ce_smoke_known_failures.json> <no-launch dir>
//
// Reads turret_smoke.mjs's output of a CE-mode run (one line per turret, then the summary line) and applies the gate's
// rules:
//   - 56 turrets in CE mode, each with a result;
//   - no-launch (docs/TODO.md 5): every turret retried after an attempt that launched nothing is printed (`RETRY`), with
//     its snapshots written to <no-launch dir>/ce.smoke.<turret>.json; more than MAX_RETRIED such turrets fail;
//   - Combat Extended's suppression error (docs/TODO.md 35): every turret retried for it is printed (`TODO 35 RETRY`);
//     more than MAX_RETRIED such turrets fail;
//   - every failing turret (a retry that failed again included) fails unless ce_smoke_known_failures.json lists it; a
//     failure whose first error is CE's suppression error is pointed at TODO 35.
// Exit 0 when the step passes, 1 when it fails.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MAX_RETRIED = 2;
const TOTAL = 56;
const TODO35 = /SuppressionUtility\.InterceptorZonesFor/;
const [jsonl, knownFile, outDir] = process.argv.slice(2);
if (!jsonl || !knownFile || !outDir) {
  console.error('usage: ce_smoke_check.mjs <smoke.ce.jsonl> <ce_smoke_known_failures.json> <no-launch dir>');
  process.exit(1);
}
const lines = readFileSync(jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const s = lines[lines.length - 1];
const rows = new Map(lines.filter((x) => typeof x.turret === 'string').map((x) => [x.turret, x]));
const known = new Map(JSON.parse(readFileSync(knownFile, 'utf8')).map((k) => [k.turret, k]));
if (!s.summary || s.backend !== 'CE' || s.total !== TOTAL) {
  console.error(`expected ${TOTAL} turrets in CE mode, got ${s.backend} ${s.total}`);
  process.exit(1);
}
let bad = 0;
if (s.missing.length) { console.error(`no result for: ${s.missing.join(', ')}`); bad++; }

const retried = s.noLaunch || [];
console.log(`CE turrets retried after an attempt that launched nothing: ${retried.length} (at most ${MAX_RETRIED})`);
mkdirSync(outDir, { recursive: true });
for (const t of retried) {
  const row = rows.get(t) || {};
  const file = path.join(outDir, `ce.smoke.${t}.json`);
  writeFileSync(file, JSON.stringify(row.noLaunchSnapshots || [], null, 1) + '\n');
  console.log(`  RETRY ${t}: outcomes ${JSON.stringify(row.attemptOutcomes)}, ${row.pass ? 'passed on the retry' : 'FAILED on the retry'}; snapshot: ${file}`);
}
if (retried.length > MAX_RETRIED) { console.error(`${retried.length} CE turrets needed a retry for an attempt that launched nothing (more than ${MAX_RETRIED}): ${retried.join(', ')}`); bad++; }

const suppression = s.ceSuppressionRetried || [];
console.log(`CE turrets retried after Combat Extended's suppression error (docs/TODO.md 35): ${suppression.length} (at most ${MAX_RETRIED})`);
for (const t of suppression) {
  const row = rows.get(t) || {};
  console.log(`  TODO 35 RETRY ${t}: outcomes ${JSON.stringify(row.attemptOutcomes)}, ${row.pass ? 'passed on the retry' : 'FAILED on the retry'}; CE's own bug, see docs/TODO.md 35`);
}
if (suppression.length > MAX_RETRIED) { console.error(`${suppression.length} CE turrets needed a retry for CE's suppression error (more than ${MAX_RETRIED}): ${suppression.join(', ')}`); bad++; }

let unknown = 0;
for (const f of s.failed) {
  const k = known.get(f.turret);
  if (k) { console.log(`known CE-mode failure: ${f.turret}: ${f.reason} (known: ${k.reason})`); continue; }
  unknown++;
  console.error(`NEW CE-mode failure: ${f.turret}: ${f.reason}`);
  const row = rows.get(f.turret) || {};
  const err = (row.newErrors || [])[0];
  if (err) console.error(`  first new error: ${err}`);
  if (TODO35.test(String(row.firstErrorTrace || ''))) console.error('  this is Combat Extended\'s suppression error of docs/TODO.md item 35 (a failure: it came again on the retry, or with another failure)');
}
console.log(`CE turret smoke: ${s.passed}/${s.total} passed, ${s.failed.length - unknown} known failure(s), ${unknown} new`);
process.exit(unknown || bad ? 1 : 0);
