#!/usr/bin/env node
// Usage: node def_parity.mjs <report.json> --ce=<case> --standalone=<case> [--ignore=parity.ignore.json]
//
// Compares what AMC defines in CE mode with what it defines in Standalone mode, from one matrix report in which both
// cases ran the same probes under the same names:
//   - `defs` probes (results with a `defs` array): every def name AMC has in the CE case must also be in the
//     Standalone case. Extra Standalone names (stand-ins) are listed, not failed.
//   - `def_dump` probes (results with a `tree`): the dumps are flattened to leaf paths such as
//     `dumpFlakGun.tree.statBases.3.value`. A path present in the Standalone dump whose value differs from the CE dump
//     (or is missing there) fails unless an ignore entry matches it. Paths present only in the CE dump are counted and
//     printed, not failed: the kernel only carries the members AMC uses.
//   - `bench_recipes` probes (results with a `recipes` array and a `def`), for the benches AMC's ammo is made at: AMC's
//     ammo recipes are the `MakeAmmo_*` names in each case's `parRecipeDefs` probe (AMC's RecipeDefs; required). No
//     `MakeAmmo_*` name may appear twice on a bench in either case; the bench must offer the same AMC ammo recipes of the
//     CE case in both modes (with Combat Extended its injector puts them there, in Standalone mode AMC's setup pass); and
//     in the Standalone case it must offer every AMC ammo recipe of that case (the stand-in recipes included).
//   - `def_dump` probes of a TraderKindDef: instead of the leaf comparison, the StockGenerator_Tag generators for the
//     trade tags AMC's ammo carries (CE_MediumAmmo, CE_HeavyAmmo) are compared: exactly one per tag in each case, with
//     equal dumps (public fields: countRange, price, ...; thingDefCountRange is private, see trader_values_check.mjs).
//     The trader kinds' other generators differ by design (Combat Extended changes more than these two tags).
//   - `trader_stock` probes (results with `things` and `generatedStacks`): over all of them, each case's stock must hold
//     at least one AMC ammo def (an `Ammo_*` name of that case's `parThingDefs` probe; required).
// Ignore file: [{ "path": "...", "reason": "..." }]. `*` matches any run of characters (so a path may end with `*`
// to cover everything below it). An entry without a reason, or one that matches every path (only `*` and `.`), is an
// error. Entries that matched nothing are reported.
// Guards against a vacuous pass: --ce and --standalone must differ, a CE-side defs list must not be empty, and at
// least one parity probe must be compared.
// Exit 0 when parity holds, 1 when it does not, 2 on bad input.
import { readFileSync } from 'node:fs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
}));
const usage = 'usage: def_parity.mjs <report.json> --ce=<case> --standalone=<case> [--ignore=parity.ignore.json]';
if (pos.length !== 1 || typeof opt.ce !== 'string' || typeof opt.standalone !== 'string') {
  console.error(usage);
  process.exit(2);
}

if (opt.ce === opt.standalone) {
  console.error(`--ce and --standalone name the same case ('${opt.ce}'): nothing would be compared`);
  process.exit(2);
}

const report = JSON.parse(readFileSync(pos[0], 'utf8'));
const caseOf = (name) => {
  const c = (report.cases || []).find((x) => x.name === name);
  if (!c) { console.error(`case '${name}' not found in ${pos[0]}`); process.exit(2); }
  return c.probes || {};
};
const ce = caseOf(opt.ce);
const sa = caseOf(opt.standalone);

let ignores = [];
if (typeof opt.ignore === 'string') {
  ignores = JSON.parse(readFileSync(opt.ignore, 'utf8'));
  if (!Array.isArray(ignores)) { console.error('ignore file must hold an array'); process.exit(2); }
  for (const e of ignores) {
    if (!e || typeof e.path !== 'string' || typeof e.reason !== 'string' || !e.reason.trim()) {
      console.error(`ignore entry needs a path and a reason: ${JSON.stringify(e)}`);
      process.exit(2);
    }
    // A path made only of wildcards and dots would hide every difference.
    if (!/[^*.]/.test(e.path)) {
      console.error(`ignore entry matches every path: ${JSON.stringify(e.path)}`);
      process.exit(2);
    }
  }
}
const globRe = (p) => new RegExp('^' + p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
const matchers = ignores.map((e) => ({ ...e, re: globRe(e.path), hits: 0 }));
const ignoredBy = (path) => matchers.find((m) => m.re.test(path));

// Leaf paths of a JSON value. Empty arrays and objects count as leaves so their presence is compared too.
function flatten(v, prefix, out) {
  if (v !== null && typeof v === 'object') {
    const keys = Array.isArray(v) ? v.map((_, i) => String(i)) : Object.keys(v);
    if (!keys.length) { out.set(prefix, JSON.stringify(v)); return out; }
    for (const k of keys) flatten(v[k], `${prefix}.${k}`, out);
    return out;
  }
  out.set(prefix, JSON.stringify(v));
  return out;
}

let failures = 0;
const isBench = (x) => x && Array.isArray(x.recipes) && typeof x.def === 'string';
const ammoRecipes = (probes) => (isDefs(probes.parRecipeDefs) ? probes.parRecipeDefs.defs.map((d) => d.defName).filter((n) => n.startsWith('MakeAmmo_')) : null);
const twice = (names) => [...new Set(names.filter((n, i) => names.indexOf(n) !== i))].sort();
const isDefs = (x) => x && Array.isArray(x.defs);
const isStock = (x) => x && Array.isArray(x.things) && typeof x.generatedStacks === 'number';
const isTraderDump = (x) => x && x.tree && x.defType === 'TraderKindDef';
const AMMO_TAGS = ['CE_MediumAmmo', 'CE_HeavyAmmo'];
const ammoGenerators = (dump, tag) => (dump.tree.stockGenerators || [])
  .filter((g) => g && typeof g === 'object' && String(g.$class).endsWith('StockGenerator_Tag') && g.tradeTag === tag);
const isDump = (x) => x && x.tree && typeof x.tree === 'object';
// Probes are compared by name; a probe that only one case ran is a case-specific check, not a parity probe.
const oneSided = [...new Set([...Object.keys(ce), ...Object.keys(sa)])].filter((n) => !(n in ce) || !(n in sa)).sort();
if (oneSided.length) console.log(`not compared (probe ran in one case only): ${oneSided.join(', ')}`);
const names = Object.keys(ce).filter((n) => n in sa).sort();
let compared = 0;
for (const name of names) {
  const a = ce[name];
  const b = sa[name];
  if (isStock(a) || isStock(b)) continue; // checked over all stock probes below
  if (!(isDefs(a) || isDump(a) || isBench(a)) && !(isDefs(b) || isDump(b) || isBench(b)) && !(a.error || b.error)) continue; // not a parity probe
  if (a.error || b.error) {
    failures++;
    compared++;
    console.log(`FAIL ${name}: probe failed (ce: ${a.error || 'ok'}, standalone: ${b.error || 'ok'})`);
    continue;
  }
  compared++;

  if (isTraderDump(a) || isTraderDump(b)) {
    if (!isTraderDump(a) || !isTraderDump(b)) { failures++; console.log(`FAIL ${name}: not a TraderKindDef dump in both cases`); continue; }
    const problems = [];
    for (const tag of AMMO_TAGS) {
      const ga = ammoGenerators(a, tag);
      const gb = ammoGenerators(b, tag);
      if (ga.length !== 1 || gb.length !== 1) { problems.push(`${tag}: ${ga.length} generator(s) in CE mode, ${gb.length} in Standalone mode (want 1 each)`); continue; }
      const ja = JSON.stringify(ga[0]);
      const jb = JSON.stringify(gb[0]);
      if (ja !== jb) problems.push(`${tag}: CE ${ja} vs Standalone ${jb}`);
    }
    if (problems.length) {
      failures++;
      console.log(`FAIL ${name} (${b.defName}):`);
      for (const l of problems) console.log(`       ${l}`);
    } else {
      console.log(`ok   ${name} (${b.defName}): the ${AMMO_TAGS.join(' and ')} generators agree`);
    }
    continue;
  }

  if (isBench(a) || isBench(b)) {
    if (!isBench(a) || !isBench(b)) { failures++; console.log(`FAIL ${name}: not a bench_recipes result in both cases`); continue; }
    const amcCe = ammoRecipes(ce);
    const amcSa = ammoRecipes(sa);
    if (!amcCe || !amcSa || !amcCe.length) {
      failures++;
      console.log(`FAIL ${name}: both cases need a parRecipeDefs probe listing AMC's ammo recipes`);
      continue;
    }
    const ceAmmo = a.recipes.filter((n) => n.startsWith('MakeAmmo_'));
    const saAmmo = b.recipes.filter((n) => n.startsWith('MakeAmmo_'));
    const problems = [];
    for (const [mode, list] of [['CE', ceAmmo], ['Standalone', saAmmo]]) {
      const dup = twice(list);
      if (dup.length) problems.push(`${mode} mode lists ${dup.join(', ')} more than once`);
    }
    const ceSet = new Set(ceAmmo);
    const saSet = new Set(saAmmo);
    const amcOnCe = amcCe.filter((n) => ceSet.has(n)).sort();
    const amcOnSa = amcCe.filter((n) => saSet.has(n)).sort();
    const onlyCe = amcOnCe.filter((n) => !saSet.has(n));
    const onlySa = amcOnSa.filter((n) => !ceSet.has(n));
    if (onlyCe.length) problems.push(`AMC ammo recipes only in CE mode: ${onlyCe.join(', ')}`);
    if (onlySa.length) problems.push(`AMC ammo recipes only in Standalone mode: ${onlySa.join(', ')}`);
    const missingSa = amcSa.filter((n) => !saSet.has(n)).sort();
    if (missingSa.length) problems.push(`${missingSa.length} of Standalone mode's ${amcSa.length} AMC ammo recipes missing there: ${missingSa.join(', ')}`);
    if (!amcOnCe.length) problems.push('the CE-mode bench offers none of AMC\'s ammo recipes, so it proves nothing');
    if (problems.length) {
      failures++;
      console.log(`FAIL ${name} (${b.def}):`);
      for (const l of problems) console.log(`       ${l}`);
    } else {
      console.log(`ok   ${name} (${b.def}): the same ${amcOnCe.length} AMC ammo recipes in both modes; all ${amcSa.length} of Standalone mode's offered; none twice`);
    }
    continue;
  }

  if (isDefs(a) || isDefs(b)) {
    if (!isDefs(a) || !isDefs(b)) { failures++; console.log(`FAIL ${name}: not a defs list in both cases`); continue; }
    const want = new Set(a.defs.map((d) => d.defName));
    const have = new Set(b.defs.map((d) => d.defName));
    if (!want.size) {
      failures++;
      console.log(`FAIL ${name}: the CE-mode list is empty, so it proves nothing`);
      continue;
    }
    const missing = [...want].filter((n) => !have.has(n)).sort();
    const extra = [...have].filter((n) => !want.has(n)).sort();
    if (missing.length) {
      failures++;
      console.log(`FAIL ${name}: ${missing.length} of ${want.size} CE-mode defs missing in Standalone mode: ${missing.join(', ')}`);
    } else {
      console.log(`ok   ${name}: all ${want.size} CE-mode defs present (${b.defs.length} in Standalone mode)`);
    }
    if (extra.length) console.log(`     ${name}: ${extra.length} only in Standalone mode: ${extra.join(', ')}`);
    continue;
  }

  if (!isDump(a) || !isDump(b)) { failures++; console.log(`FAIL ${name}: not a def_dump in both cases`); continue; }
  const fa = flatten(a, name, new Map());
  const fb = flatten(b, name, new Map());
  const bad = [];
  const ignored = [];
  for (const [path, vb] of fb) {
    const va = fa.get(path);
    if (va === vb) continue;
    const m = ignoredBy(path);
    const line = `${path}: CE ${va === undefined ? '(absent)' : va} vs Standalone ${vb}`;
    if (m) { m.hits++; ignored.push(line); } else bad.push(line);
  }
  const ceOnly = [...fa.keys()].filter((p) => !fb.has(p));
  if (bad.length) {
    failures++;
    console.log(`FAIL ${name}: ${bad.length} difference(s) at Standalone paths`);
    for (const l of bad) console.log(`       ${l}`);
  } else {
    console.log(`ok   ${name}: ${fb.size} Standalone paths agree${ignored.length ? ` (${ignored.length} ignored)` : ''}`);
  }
  for (const l of ignored) console.log(`     ignored ${l}`);
  if (ceOnly.length) {
    console.log(`     ${name}: ${ceOnly.length} path(s) only in the CE dump (not failed):`);
    for (const p of ceOnly) console.log(`       ${p} = ${fa.get(p)}`);
  }
}

// Trader stock: each case's stock (all its trader_stock probes together) holds some AMC ammo.
const stockNames = [...new Set([...Object.keys(ce), ...Object.keys(sa)])].filter((n) => isStock(ce[n]) || isStock(sa[n])).sort();
if (stockNames.length) {
  compared++;
  const problems = [];
  for (const [mode, probes] of [['CE', ce], ['Standalone', sa]]) {
    if (!isDefs(probes.parThingDefs)) { problems.push(`${mode} mode has no parThingDefs probe to tell AMC's ammo`); continue; }
    const amc = new Set(probes.parThingDefs.defs.map((d) => d.defName).filter((n) => n.startsWith('Ammo_')));
    const stocks = stockNames.map((n) => probes[n]).filter(isStock);
    if (!stocks.length) { problems.push(`${mode} mode ran no trader_stock probe`); continue; }
    const found = [...new Set(stocks.flatMap((s) => s.things.map((t) => t.def)).filter((d) => amc.has(d)))].sort();
    if (!found.length) problems.push(`${mode} mode: no AMC ammo in ${stocks.length} stock(s)`);
    else console.log(`     ${mode} mode stock holds ${found.length} AMC ammo def(s): ${found.join(', ')}`);
  }
  if (problems.length) {
    failures++;
    console.log(`FAIL trader stock (${stockNames.join(', ')}):`);
    for (const l of problems) console.log(`       ${l}`);
  } else {
    console.log(`ok   trader stock (${stockNames.join(', ')}): AMC ammo stocked in both modes`);
  }
}

if (!compared) { console.log('no defs or def_dump probes to compare'); failures++; }
for (const m of matchers) if (!m.hits) console.log(`note: ignore entry matched nothing: ${m.path}`);
console.log(failures ? `PARITY FAIL: ${failures} probe(s)` : `PARITY OK: ${compared} probe(s)`);
process.exit(failures ? 1 : 0);
