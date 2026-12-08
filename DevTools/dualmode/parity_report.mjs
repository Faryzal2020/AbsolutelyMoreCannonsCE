#!/usr/bin/env node
// The parity run: how near the combat model without CE comes to Combat Extended's numbers, mechanic by mechanic, written
// as a report for the owner (docs/parity/phase5-combat.md). It is not part of the gate (run_phase5.sh): a gate case fails
// only for an error or a mechanic that does not work; this compares the statistics (spreads, hit shares, mean damage,
// fragment reach) at their full sample sizes, once per mechanic, after it is built.
//
//   node DevTools/dualmode/parity_report.mjs [--case=<name>[,<name>...]] [--ce=run|reference] [--out=<dir>]
//        [--report=<file>] [--from=<dir>] [--list]
//
// It runs combat_scenario.mjs --parity (full size) on every case that carries parity numbers (a par() band on a number of
// its CE reference, or a PARITY_CHECKS entry naming it; the cases pending without CE are left out; a case declared for
// one mode runs in that mode only) and targeting_scenario.mjs toggle-off --parity, in
// Standalone mode and, with --ce=run (the default), in CE mode too, each script launching and quitting its own game
// (one game at a time). Every number is set against CE's recorded reference (baseline/combat.ce.json,
// baseline/targeting_toggle_off.ce.json), with the date and AMC commit it was recorded on; with --ce=run a column shows
// CE measured again in this run, so CE's own run-to-run spread can be seen next to the difference. --ce=reference skips
// the CE game. --list prints the parity-carrying cases and runs nothing. --from=<dir> writes the report from an earlier run's outputs (its <dir>/<mode>/ files) without running.
// Outputs: <out>/<mode>/<mode>.<case>.json (default <out>: a new folder under $TMPDIR, printed), the report at --report
// (default docs/parity/phase5-combat.md). Exit 0 when every script ran (whatever the numbers), 2 when one ended on a setup
// error (the report is still written from what ran).
//
// Each table: per number, CE's reference, CE in this run, without CE, the ratio and the difference, the old band (the
// pass band the number had before the gate restructure of 2026-12-07) and whether the number is inside it. Under a table
// whose number is outside its old band, one plain line says what a player would see (PLAYER_NOTES below: written by
// hand when a mechanic's parity is reviewed; a number outside with no note says so).
// The last section (Task 20) shows the numbers the gate compares exactly with CE's reference (det() bands: tick counts,
// a blast at a fixed distance, damage per hit on a wall, ...), measured without CE in the same run, so that every
// mechanic has a table: the Standalone run also takes every case with such a number (EXACT_CASES order) that carries no
// parity number.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './feature_scenario.mjs';
import { CASES, REFERENCE_FILE, PARITY_CHECKS } from './combat_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AMC = path.resolve(HERE, '../..');
const TOGGLE_REFERENCE = path.join(HERE, 'baseline', 'targeting_toggle_off.ce.json');

// What a player would see where a number is outside its old band: by case, then by a key pattern (first match).
// Written from the parity run's own numbers when the mechanic's parity was reviewed (gate restructure, 2026-12-07).
const PLAYER_NOTES = {
  'flight-ground-cell': [
    [/alongSd$/, 'A direct gun ordered onto a ground cell: with CE every shell comes down in the same spot, a little over a cell beyond the cell; without CE the shells land within about half a cell of it, scattered by their up and down error. Both land on the cell a player chose; before the fix wave about half the shells flew some 30 cells beyond it without CE.'],
  ],
  'ref-armour': [
    [/unarmoured\.damage$|Unarmoured20/, 'An unarmoured raider hit by an AP round or a large fragment takes less damage per hit without CE (the ratios above), and fewer die from one hit: a fight against unarmoured men lasts a shot or two longer (vanilla\'s injury model caps a hit at the body part\'s health; docs/TODO.md 115).'],
    [/(APDS|APFSDS|_AP)\.marine\.damage$/, 'An AP round through power armour deals less without CE (the same cap as on an unarmoured man; the armour itself does not stop these rounds in either mode).'],
    [/Fragment.*marine\.(damage|deflected)$/, 'Against power armour, shell fragments that CE stops or nearly stops wound without CE (the marine rows above): armoured raiders under shellfire take noticeably more splinter wounds without CE (vanilla\'s three armour outcomes; docs/TODO.md 115).'],
  ],
  'ref-explosion': [
    [/76mmOtomelaraC_HE\.d[123]\./, 'A small shell\'s blast hurts walls one to three cells from its burst less without CE (vanilla\'s straight-line falloff, the owner\'s choice: docs/TODO.md 120): a 76 mm HE needs a few more hits to bring down a wall it lands next to.'],
    [/\.all$/, 'Stray fragment damage on walls beyond the blast differs by a few points per shell: not visible in play.'],
  ],
  'ref-shield': [
    [/^front\./, 'From the front, without CE the shield alone decides a round aimed at a seated gunner (it stops the share of his height below its top); with CE a low round may meet the turret\'s hull first. A player sees about the same protection behind the shield.'],
    [/^(side|rear)\./, 'From the side and the rear every round aimed at a seated gunner reaches him without CE; with CE about a third strike the turret\'s hull first (CE\'s boxes: his lower body is behind the hull from any side). A flanked gunner is hit noticeably more often without CE (docs/TODO.md 132).'],
  ],
  'shield-pawn-fire': [
    [/^north\./, 'From the front (inside the shield\'s arc) a sniper\'s aimed shot at 12 cells reaches a seated gunner only now and then without CE (the share above: the shield stops about three in four of the shots that reach his height, the rest of the turret hits are misses that strike it) and every time with CE (Combat Extended aims at the part of him that shows above his turret and shield, just above the Flak 38\'s shield: docs/TODO.md 133): behind his shield he is far safer without CE.'],
    [/^rifleNorth28\./, 'An ordinary assault rifle from 28 cells in front: without CE the shield still stops most rounds that reach the gunner\'s height; with CE most rounds miss altogether, and of those that strike, about half reach him (aimed above the shield, but a rifle at that range spreads; a few are stopped). From the front the gunner is still safer without CE, by less than against a sniper (docs/TODO.md 133).'],
    [/^west\./, 'From the side where the turret\'s cells lie beside him (outside the arc), without CE the turret is vanilla cover and most shots strike it; with CE every aimed shot passes over the turret and the shield to him: a flanked gunner is safer without CE from this side, and fully exposed from the other two (docs/TODO.md 132).'],
  ],
  'shield-kernel-projectile': [
    [/./, 'An AMC round fired at a seated gunner from the front: without CE only the shield decides, with CE the hull may take a low round first; the plate is pierced by this round in both modes, so a stopped round still wounds him.'],
  ],
  'ref-casings': [
    [/filth/, 'Casing filth: about one shot in ten leaves a heap in both modes (CE on the turret\'s own cell, without CE on a cell beside it): a player sees the same litter around a busy gun.'],
  ],
  'ammo-detonate': [
    [/^queued\./, 'A stack hit hard by a blast but left standing lets off single shells; with CE it often ends by going up whole after a few of them (their fragments hit it), without CE it keeps letting off single shells: the stack still goes, more slowly and with smaller blasts.'],
    [/./, 'A fire under a stack of shells sets off a single shell now and then; a stack already damaged and then destroyed goes up whole, with a blast several cells wide that wrecks walls nearby. Next to other stacks this can spread through a packed stockpile. The same in both modes.'],
  ],
  'ammo-cookoff': [
    [/^fire\./, 'A burning stack of autocannon ammo pops well under half as often without CE (the flashes per stack above, over 1500 ticks = 25 seconds, 12 stacks each): it cooks off more slowly and lasts longer in a fire. Blasted stacks pop about as often in both modes; no rounds fly in either (docs/TODO.md 136).'],
    [/./, 'Burning or blasted autocannon ammo pops: flashes and bangs, a round at a time, and the stack shrinks; no rounds fly in either mode.'],
  ],
  'toggle-off': [
    [/./, 'With prioritize closest off, a turret facing two raiders picks the farther, better-scored one somewhat less often without CE than with it (the shares above; the game\'s own target finder against CE\'s; docs/TODO.md 96): a player sees no difference in a fight.'],
  ],
};

// How a case's numbers were measured, where the case's name does not say it (printed under its heading).
const MEASURED = {
  'flight-ground-cell': 'a manned 76 mm OTO Melara (HE) ordered onto a ground cell 40 cells north: how far beyond the cell each shell came down, along the line (landing); a manned Flak 38, its round made harmless, ordered onto a ground cell 30 cells north with a held raider standing on it: the share of its shots that struck him (onCell). Added by the fix wave (the ground-cell rule).',
  'ref-shield': 'rifle rounds launched by the harness at the Flak 38\'s seated gunner from 12 cells (front, side, rear), each aimed at a height drawn in his 45-85 % band; without CE with the hit flags of a pawn\'s aimed on-target shot (it meets no world thing in flight). It measures the shield\'s roll on a round that arrives, not a pawn\'s shot: the verb\'s cover roll and wild misses are shield-pawn-fire\'s.',
  'shield-kernel-projectile': 'the Flak 38\'s own 20 mm AP round launched by the harness from 12 cells in front of the seated gunner (a kernel projectile without CE, its own flight and cover rolls).',
  'shield-pawn-fire': 'a drafted pawn\'s own sniper rifle (a seeded Mercenary_Sniper, ordered to attack) at the Flak 38\'s seated gunner from 12 cells north (north: inside the shield\'s arc) and 12 cells west (west: outside it; the turret\'s cells beside him are vanilla cover there), and the same pawn with the vanilla assault rifle from 28 cells north (rifleNorth28), as in play: the game\'s shot report, its cover roll, its misses. A share counts the shots that struck the gunner or his turret (a shot that struck neither is a miss and is not counted). With CE his magazine is refilled as he fires.',
};

// The cases whose numbers the gate compares exactly with CE's reference, in the order of the last section, with the
// mechanic each belongs to (Task 20). A case listed here and also carrying parity numbers is run once.
const EXACT_CASES = [
  ['Flight (Task 9)', ['ref-speed', 'flight-speed']],
  ['Traverse (Task 11)', ['ref-traverse', 'aim-after-snapshot']],
  ['Penetration and damage (Task 12)', ['damage-secondary', 'damage-buildings']],
  ['Explosions (Task 13)', ['ref-no-damage-rounds', 'ref-explosion', 'explosion-overhead-ap', 'explosion-bullet-blast']],
  ['Fragments and airburst (Task 14)', ['ref-fragments', 'ref-airburst']],
  ['Indirect fire (Task 15)', ['ref-indirect']],
  ['Casings (Task 18)', ['ref-casings']],
  ['Ammo stacks that burn (Task 19)', ['ammo-detonate']],
];

// The mechanic each case measures, in the report's order.
const MECHANICS = [
  ['Accuracy (Task 10)', ['ref-dispersion', 'ref-burst-pattern', 'ref-dark-rain', 'ref-spread-reduction']],
  ['Flight (Task 9)', ['flight-cover-near-muzzle', 'flight-own-turret', 'flight-ground-cell']],
  ['Penetration and damage (Task 12)', ['ref-armour']],
  ['Explosions (Task 13)', ['ref-explosion']],
  ['Fragments and airburst (Task 14)', ['ref-fragments', 'ref-airburst', 'fragments-hurt']],
  ['Indirect fire (Task 15)', ['ref-indirect', 'indirect-night', 'indirect-range-error']],
  ['The guided round (Task 16)', ['ref-guided']],
  ['The open-top gun shield (Task 17)', ['shield-pawn-fire', 'ref-shield', 'shield-kernel-projectile']],
  ['Casings (Task 18)', ['ref-casings']],
  ['Ammo stacks that burn (Task 19)', ['ammo-detonate', 'ammo-cookoff']],
  ['Target choice (phase 4 Task 9)', ['toggle-off']],
];

function bandText(b) {
  if (!b) return '';
  if (b.none) return 'none';
  if (b.equal) return 'equal';
  if (b.atMost) return `at most x${b.atMost.ratio} or +${b.atMost.abs}`;
  const parts = [];
  if (b.ratio) parts.push(`x${b.ratio[0]}-x${b.ratio[1]}`);
  if (b.rel !== undefined) parts.push(`±${Math.round(b.rel * 100)}%`);
  if (b.abs !== undefined) parts.push(`±${b.abs}`);
  return parts.join(' or ');
}
const fmt = (v) => (v === null || v === undefined ? '–' : typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v));
const gitCommit = () => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim(); } catch { return null; } };

// The cases that carry parity numbers in Standalone mode (declared for it, so not pending): a number of its CE reference
// whose band is par(), or a PARITY_CHECKS entry naming the case (a plainCase with only a parity check counts).
function parityCases(reference) {
  const byCheck = new Set(Object.values(PARITY_CHECKS).map(([c]) => c));
  const out = [];
  for (const [n, c] of Object.entries(CASES)) {
    if (!c.modes.includes('standalone')) continue;
    const keys = Object.keys(flatten(reference.cases?.[c.refFrom ?? n]?.values ?? {}));
    if ((c.bandOf && keys.some((k) => c.bandOf(k, 'standalone').kind === 'parity')) || byCheck.has(n)) out.push(n);
  }
  return out;
}
function flatten(o, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

function run(script, mode, cases, outDir, extra = []) {
  const t0 = Date.now();
  const args = [path.join(HERE, script), `--mode=${mode}`, `--case=${cases}`, `--out=${outDir}`, '--parity', ...extra];
  console.error(`parity: node ${path.basename(script)} --mode=${mode} --case=${cases} --parity`);
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  const seconds = Math.round((Date.now() - t0) / 1000);
  const rows = String(r.stdout ?? '').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  if (r.status === 2) console.error(`parity: ${script} ${mode}: setup error: ${rows.find((x) => x.setupError)?.setupError ?? r.stderr}`);
  return { seconds, status: r.status, rows };
}

function readCase(dir, mode, name) {
  const f = path.join(dir, mode, `${mode}.${name}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

function noteFor(name, key) {
  for (const [re, text] of PLAYER_NOTES[name] ?? []) if (re.test(key)) return text;
  return null;
}

function caseTable(name, reference, dir, ceRun) {
  const sa = readCase(dir, 'standalone', name);
  const ce = ceRun ? readCase(dir, 'ce', name) : null;
  const ref = reference.cases?.[CASES[name]?.refFrom ?? name] ?? null;
  const lines = [];
  lines.push(`### ${name}`);
  lines.push('');
  if (MEASURED[name]) lines.push(`How it was measured: ${MEASURED[name]}`, '');
  if (!sa) { lines.push('Not run (no Standalone output).'); lines.push(''); return lines; }
  const rows = sa.facts?.parity?.rows ?? [];
  // CE's own number for each row: its parity row, or (a number deterministic with CE, parity without it: ref-explosion's
  // three 76 mm Bomb numbers) its gate comparison row (facts.compare).
  const ceRows = new Map([...(ce?.facts?.compare ?? []), ...(ce?.facts?.parity?.rows ?? [])].map((r) => [r.key, r]));
  const meta = [`without CE: ${sa.pass ? 'functional checks pass' : 'A FUNCTIONAL CHECK FAILED'}, ${sa.facts?.seconds ?? '?'} s`];
  if (ref) meta.push(`CE reference recorded ${ref.recorded} on ${ref.amcCommit}`);
  if (ce) meta.push(`CE this run: ${ce.pass ? 'functional checks pass' : 'A FUNCTIONAL CHECK FAILED'}, ${ce.facts?.seconds ?? '?'} s`);
  lines.push(meta.join('; ') + '.');
  lines.push('');
  if (rows.length) {
    lines.push('| number | CE (reference) | CE (this run) | without CE | ratio | difference | old band | inside |');
    lines.push('|---|---|---|---|---|---|---|---|');
    for (const r of [...rows].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))) {
      const c = ceRows.get(r.key);
      lines.push(`| ${r.key} | ${fmt(r.reference)} | ${fmt(c?.measured)}${c?.kind === 'deterministic' ? ' (deterministic with CE: checked in the gate)' : ''} | ${fmt(r.measured)} | ${fmt(r.ratio)} | ${fmt(r.diff)} | ${bandText(r.band)} | ${r.inside ? 'yes' : '**no**'} |`);
    }
    lines.push('');
  }
  const checks = sa.facts?.parity?.checks ?? {};
  const ceChecks = ce?.facts?.parity?.checks ?? {};
  if (Object.keys(checks).length) {
    lines.push('| statement (parity check) | CE (this run) | without CE |');
    lines.push('|---|---|---|');
    for (const [k, v] of Object.entries(checks)) lines.push(`| ${k}: ${PARITY_CHECKS[k]?.[1] ?? ''} | ${k in ceChecks ? (ceChecks[k] ? 'holds' : 'does not hold') : '–'} | ${v ? 'holds' : '**does not hold**'} |`);
    lines.push('');
  }
  const outside = rows.filter((r) => !r.inside);
  const failedChecks = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  const notes = new Set();
  for (const r of outside) notes.add(noteFor(name, r.key) ?? `${r.key} is outside its old band; no note yet on what a player would see.`);
  for (const k of failedChecks) notes.add(noteFor(name, k) ?? `${k} does not hold without CE; no note yet on what a player would see.`);
  if (notes.size) { for (const n of notes) lines.push(`- ${n}`); lines.push(''); }
  else if (rows.length || Object.keys(checks).length) { lines.push('Every number inside its old band.'); lines.push(''); }
  return lines;
}

// The gate's exact comparison of one case without CE: its deterministic rows (facts.compare of the Standalone run).
function exactTable(name, reference, dir) {
  const sa = readCase(dir, 'standalone', name);
  const ref = reference.cases?.[CASES[name]?.refFrom ?? name] ?? null;
  const lines = [`### ${name}`, ''];
  if (!sa) { lines.push('Not run (no Standalone output).', ''); return lines; }
  const rows = sa.facts?.compare ?? [];
  lines.push(`without CE: ${sa.pass ? 'every check passes' : 'A CHECK FAILED'}${ref ? `; CE reference recorded ${ref.recorded} on ${ref.amcCommit}` : ''}.`, '');
  if (!rows.length) { lines.push('No exact number in this run.', ''); return lines; }
  lines.push('| number | CE (reference) | without CE | ratio | difference | gate band | inside |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const r of [...rows].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))) {
    lines.push(`| ${r.key} | ${fmt(r.reference)} | ${fmt(r.measured)} | ${fmt(r.ratio)} | ${fmt(r.diff)} | ${bandText(r.band)} | ${r.ok ? 'yes' : '**no**'} |`);
  }
  lines.push('');
  return lines;
}

function toggleTable(dir, ceRun) {
  const name = 'toggle-off';
  const sa = readCase(dir, 'standalone', name);
  const ce = ceRun ? readCase(dir, 'ce', name) : null;
  const ref = fs.existsSync(TOGGLE_REFERENCE) ? JSON.parse(fs.readFileSync(TOGGLE_REFERENCE, 'utf8')) : null;
  const lines = [`### ${name} (targeting_scenario.mjs)`, ''];
  if (!sa) { lines.push('Not run (no Standalone output).', ''); return lines; }
  const f = (r) => r?.facts ?? r?.details?.facts ?? {};
  const p = f(sa).parity ?? {};
  lines.push(`without CE: ${sa.pass ? 'functional checks pass' : 'A FUNCTIONAL CHECK FAILED'}, ${f(sa).trials} trials${ref ? `; CE reference ${ref.aFirst} of ${ref.trials}, recorded ${ref.recorded} on ${ref.recordedOnTree}` : ''}.`, '');
  lines.push('| number | CE (reference) | CE (this run) | without CE | difference | old band | inside |');
  lines.push('|---|---|---|---|---|---|---|');
  lines.push(`| share of trials with A (the far target) first | ${fmt(p.ceAFirstShare)} | ${fmt(ce ? f(ce).parity?.aFirstShare : null)} | ${fmt(p.aFirstShare)} | ${fmt(p.diff)} | ${p.band ?? ''} | ${p.inside ? 'yes' : '**no**'} |`);
  lines.push(`| share of A in the turret's own search (finderAShare) | – | ${fmt(ce ? f(ce).finderAShare : null)} | ${fmt(f(sa).finderAShare)} | – | – | – |`);
  lines.push('');
  lines.push(`- ${PLAYER_NOTES[name][0][1]}${p.inside ? ' (inside the old band in this run.)' : ''}`, '');
  return lines;
}

function writeReport(file, { reference, dir, ceRun, seconds, cases, exactNames }) {
  const ceVersion = (() => { try { return /<modVersion>([^<]+)</.exec(fs.readFileSync(path.resolve(HERE, '../../../../../../workshop/content/294100/2890901044/About/About.xml'), 'utf8'))?.[1] ?? null; } catch { return null; } })();
  const lines = [];
  lines.push('# Phase 5 combat model: parity with Combat Extended');
  lines.push('');
  lines.push(`Written by \`node DevTools/dualmode/parity_report.mjs\` on ${new Date().toISOString().slice(0, 10)}, AMC ${gitCommit()}, Combat Extended ${ceVersion ?? '?'}. ` +
    `CE side: ${ceRun ? 'the recorded reference, and CE measured again in this run' : 'the recorded reference only'}. ` +
    `Run time: ${Object.entries(seconds).map(([k, v]) => `${k} ${v} s`).join(', ')}.`);
  lines.push('');
  lines.push('What this is: the gate (`run_phase5.sh`) fails only for an error or a mechanic that does not work as described. ' +
    'This report sets the statistics of each mechanic without CE beside CE\'s, at full sample sizes. A difference is not a failure: ' +
    'the owner judges it. "Old band" is the pass band the number had before 2026-12-07; where a number is outside it, a line under the ' +
    'table says what a player would see. Deterministic numbers (tick counts, exact counts, a blast at a fixed distance: e.g. ref-speed, ' +
    'ref-traverse, damage-buildings, the Bomb numbers of ref-explosion) are not in these tables: the gate compares them with CE\'s and fails outside ' +
    'their band; the last section shows them, measured without CE in this run. "CE (this run)" shows CE measured again beside its recorded reference, so CE\'s own run-to-run spread can be seen.');
  lines.push('');
  const done = new Set();
  for (const [title, names] of MECHANICS) {
    const mine = names.filter((n) => n === 'toggle-off' || cases.includes(n));
    if (!mine.length) continue;
    lines.push(`## ${title}`);
    lines.push('');
    for (const n of mine) { done.add(n); lines.push(...(n === 'toggle-off' ? toggleTable(dir, ceRun) : caseTable(n, reference, dir, ceRun))); }
  }
  const rest = cases.filter((n) => !done.has(n));
  if (rest.length) { lines.push('## Other cases', ''); for (const n of rest) lines.push(...caseTable(n, reference, dir, ceRun)); }
  const exact = EXACT_CASES.map(([title, names]) => [title, names.filter((n) => exactNames.includes(n))]).filter(([, names]) => names.length);
  if (exact.length) {
    lines.push('## Numbers compared exactly in the gate', '');
    lines.push('These numbers do not depend on chance (tick counts, a blast at a fixed distance, damage per hit, exact counts): the gate (`run_phase5.sh`) ' +
      'compares each with CE\'s recorded reference in every run and fails outside the band shown. Here they are measured without CE in the same run as the tables above.', '');
    for (const [title, names] of exact) {
      lines.push(`### ${title}`, '');
      for (const n of names) lines.push(...exactTable(n, reference, dir).map((l) => (l.startsWith('### ') ? `#${l}` : l)));
    }
  }
  const pending = Object.entries(CASES).filter(([, c]) => c.pendingUntil).map(([n, c]) => `${n} (until ${c.pendingUntil})`);
  if (pending.length) { lines.push('## Not compared yet', '', `Pending without CE (their mechanic is not built yet): ${pending.join(', ')}.`, ''); }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${lines.join('\n').replace(/\n+$/, '')}\n`);
}

const args = parseArgs();
const reference = JSON.parse(fs.readFileSync(REFERENCE_FILE, 'utf8'));
const ceMode = String(args.ce ?? 'run');
if (!['run', 'reference'].includes(ceMode)) { console.error('--ce must be run or reference'); process.exit(2); }
const ceRun = ceMode === 'run';
const all = parityCases(reference);
if (args.list) { console.log(all.join('\n')); process.exit(0); }
const cases = args.case ? String(args.case).split(',').filter((n) => n !== 'toggle-off') : all;
// The exact-comparison cases (EXACT_CASES) of this run: all of them, or those named with --case.
const exactNames = EXACT_CASES.flatMap(([, names]) => names).filter((n) => CASES[n]?.modes.includes('standalone') && (!args.case || cases.includes(n)));
const withToggle = !args.case || String(args.case).split(',').includes('toggle-off');
const bad = [...cases, ...EXACT_CASES.flatMap(([, names]) => names)].filter((n) => !CASES[n] || !CASES[n].modes.includes('standalone'));
if (bad.length) { console.error(`not a Standalone case of combat_scenario.mjs: ${bad.join(', ')}`); process.exit(2); }
const report = path.resolve(args.report ? String(args.report) : path.join(AMC, 'docs', 'parity', 'phase5-combat.md'));
const seconds = {};
let dir;
if (args.from) {
  dir = path.resolve(String(args.from));
} else {
  dir = args.out ? path.resolve(String(args.out)) : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-parity-'));
  console.error(`parity: outputs in ${dir}`);
  let setup = false;
  for (const mode of ceRun ? ['standalone', 'ce'] : ['standalone']) {
    let s = 0;
    // Without CE the exact-comparison cases run too (their CE side is the reference itself).
    const mine = [...new Set([...cases, ...(mode === 'standalone' ? exactNames : [])])].filter((n) => CASES[n].modes.includes(mode));
    if (mine.length) { const r = run('combat_scenario.mjs', mode, mine.join(','), path.join(dir, mode)); s += r.seconds; setup ||= r.status === 2; }
    if (withToggle) { const r = run('targeting_scenario.mjs', mode, 'toggle-off', path.join(dir, mode)); s += r.seconds; setup ||= r.status === 2; }
    seconds[mode === 'ce' ? 'CE' : 'without CE'] = s;
  }
  fs.writeFileSync(path.join(dir, 'seconds.json'), `${JSON.stringify(seconds)}\n`);
  if (setup) { console.error('parity: a script ended on a setup error; the report is written from what ran'); process.exitCode = 2; }
}
if (args.from && fs.existsSync(path.join(dir, 'seconds.json'))) Object.assign(seconds, JSON.parse(fs.readFileSync(path.join(dir, 'seconds.json'), 'utf8')));
writeReport(report, { reference, dir, ceRun: ceRun && fs.existsSync(path.join(dir, 'ce')), seconds, cases: cases.filter((n) => all.includes(n)), exactNames });
console.error(`parity: report written to ${path.relative(process.cwd(), report)}`);
