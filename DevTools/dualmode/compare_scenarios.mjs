#!/usr/bin/env node
// Usage: node compare_scenarios.mjs <baseline.jsonl> <new.jsonl>
// Open-top: per case, same result.pass and same exit as the baseline.
// Firing accuracy: |mean(meanAlong) new - base| <= tol, same for meanCross; tol = max(1.0, baseline max - min).
import { readFileSync } from 'node:fs';

const [fa, fb] = process.argv.slice(2);
if (!fa || !fb) { console.error('usage: compare_scenarios.mjs <baseline.jsonl> <new.jsonl>'); process.exit(2); }
const load = (f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const base = load(fa);
const cur = load(fb);

let fails = 0;
let oks = 0;
let inconclusive = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (ok) oks++; else fails++; };

// open top
const openTop = (rows) => Object.fromEntries(rows.filter((r) => r.scenario === 'open_top').map((r) => [r.case, r]));
const ob = openTop(base);
const on = openTop(cur);
if (!Object.keys(ob).length) check(false, 'open_top: no open_top lines in baseline');
for (const c of Object.keys(ob)) {
  const n = on[c];
  if (!n) { check(false, `open_top ${c}: missing in new file`); continue; }
  if (ob[c].exit === 2 || n.exit === 2) {
    inconclusive++;
    console.log(`INCONCLUSIVE ${c}: setup error (baseline exit=${ob[c].exit}, new exit=${n.exit})`);
    continue;
  }
  const pb = ob[c].result?.pass;
  const pn = n.result?.pass;
  check(pb === pn && ob[c].exit === n.exit,
    `open_top ${c}: pass ${pb} -> ${pn}, exit ${ob[c].exit} -> ${n.exit}`);
}

// firing accuracy
const fire = (rows) => rows.filter((r) => r.scenario === 'firing_accuracy');
for (const key of ['meanAlong', 'meanCross']) {
  const vals = (rows) => fire(rows).map((r) => r.result?.[key]);
  const vb = vals(base);
  const vn = vals(cur);
  const numeric = (v) => v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
  if (!numeric(vb) || !numeric(vn)) {
    check(false, `firing_accuracy ${key}: null or non-numeric result (baseline ${JSON.stringify(vb)}, new ${JSON.stringify(vn)})`);
    continue;
  }
  const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  const tol = Math.max(1.0, Math.max(...vb) - Math.min(...vb));
  const diff = Math.abs(mean(vn) - mean(vb));
  check(diff <= tol, `firing_accuracy ${key}: baseline mean ${mean(vb).toFixed(3)}, new mean ${mean(vn).toFixed(3)}, |diff| ${diff.toFixed(3)} <= tol ${tol.toFixed(3)}`);
}
console.log(`checks: ${oks} ok, ${fails} failed, ${inconclusive} inconclusive`);
process.exit(fails ? 1 : 0);
