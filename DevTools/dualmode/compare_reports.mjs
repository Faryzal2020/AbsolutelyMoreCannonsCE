#!/usr/bin/env node
// Usage: node compare_reports.mjs <baseline.json> <new.json> --case=<name> [--ignore=probeA,probeB]
// Deep-compares a matrix case's probes (minus ignored names) and unexpectedErrors. Exit 0 equal, 1 different.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
}));
if (pos.length !== 2 || !opt.case || opt.case === true) {
  console.error('usage: compare_reports.mjs <baseline.json> <new.json> --case=<name> [--ignore=a,b]');
  process.exit(2);
}
const ignore = new Set(String(opt.ignore || '').split(',').filter(Boolean));
const load = (f) => {
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const c = (r.cases || []).find((x) => x.name === opt.case);
  if (!c) { console.error(`case '${opt.case}' not found in ${f}`); process.exit(2); }
  return c;
};
const a = load(pos[0]);
const b = load(pos[1]);

// First differing element, as a short human-readable string.
function firstDiff(x, y, path = '') {
  if (isDeepStrictEqual(x, y)) return null;
  if (Array.isArray(x) && Array.isArray(y)) {
    const n = Math.max(x.length, y.length);
    for (let i = 0; i < n; i++) {
      if (i >= x.length) return `${path}[${i}]: only in new: ${JSON.stringify(y[i])}`;
      if (i >= y.length) return `${path}[${i}]: only in baseline: ${JSON.stringify(x[i])}`;
      const d = firstDiff(x[i], y[i], `${path}[${i}]`);
      if (d) return d;
    }
  }
  if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (!(k in x)) return `${path}.${k}: only in new: ${JSON.stringify(y[k])}`;
      if (!(k in y)) return `${path}.${k}: only in baseline: ${JSON.stringify(x[k])}`;
      const d = firstDiff(x[k], y[k], `${path}.${k}`);
      if (d) return d;
    }
  }
  return `${path || '(root)'}: baseline ${JSON.stringify(x)} vs new ${JSON.stringify(y)}`;
}

let bad = 0;
const names = new Set([...Object.keys(a.probes || {}), ...Object.keys(b.probes || {})]);
for (const n of [...names].sort()) {
  if (ignore.has(n)) continue;
  const d = firstDiff((a.probes || {})[n], (b.probes || {})[n]);
  if (d) { bad++; console.log(`DIFF probe ${n}: ${d.length > 400 ? d.slice(0, 400) + '...' : d}`); }
}
const d = firstDiff(a.unexpectedErrors || [], b.unexpectedErrors || []);
if (d) { bad++; console.log(`DIFF unexpectedErrors: ${d.length > 400 ? d.slice(0, 400) + '...' : d}`); }
console.log(bad ? `${bad} difference(s)` : `case '${opt.case}': probes and unexpectedErrors equal`);
process.exit(bad ? 1 : 0);
