#!/usr/bin/env node
// The one command that checks a change to AMC: it builds, runs the unit tests, loads the mod with and without Combat
// Extended, fires a few turrets, and runs the in-game cases you name. Runs on macOS, Windows and Linux.
//
//   node DevTools/test/check.mjs                      build, unit tests, load checks, 6-turret smoke; both modes
//   node DevTools/test/check.mjs --area=reload,flight  ... plus every case of those areas
//   node DevTools/test/check.mjs --case=combat:flight-over,reload:top-up   ... plus those cases
//   node DevTools/test/check.mjs --full               everything: every area, every turret, every load case
//   node DevTools/test/check.mjs --list               the areas and their cases, then exit
//
// Options:
//   --mode=standalone|ce|both   which game to test: without Combat Extended, with it, or both (default both)
//   --area=<a>[,<a>...]         areas to run (see --list); `all` is every area, `ammo-loop` the five ammunition areas
//   --case=<script>:<case>[,..] single cases (see --list); for a "single" script a turret may follow: magazine:fire@Turret_X
//   --smoke=quick|all|none|<TurretDef>[,..]   which turrets fire once (default quick: one of each kind; --full: all)
//   --skip=build,unit,load,smoke   leave steps out (to repeat a case quickly once the DLLs are built)
//   --full                      every area, every turret, every load case, the broken-install checks and two harness tests
//   --out=<dir>                 where reports go (a new or empty folder; default: a new folder in the temp directory)
//
// What fails a run: an error, or a mechanic that does not work. A number that depends on chance is never pass or fail
// here, and neither is a difference from Combat Extended: for that, run compare_ce.mjs. A case listed in
// known_flaky.json is reported when it fails but does not fail the run. Each scenario script retries an attempt only
// for a setup problem, a turret that fired nothing, or one of Combat Extended's own known errors; every retry is shown
// in the table, and more than MAX_RETRIED cases needing the same kind of retry fails the run.
//
// Needs RimTestHarness next to this mod (Mods/RimTestHarness) and no RimWorld running. Leaves no game running.
// To look at a bug by hand, or to run one case many times against one game, use game.mjs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AMC, HERE, PORT, RTH, RUNNER, UNIT_TESTS, build, call, changedDlls, isGameRunning, killChildren, launchGame, listArg,
  parseArgs, quitGame, runNode, sourceRuleBreaks, table, unitTest, waitNoGame,
} from './lib.mjs';
import { GROUPS, LOAD_CORE, MODES, QUICK_SMOKE, SCRIPTS, areas, casesOf, select } from './suite.mjs';

const MAX_RETRIED = 2;
const CAPPED_RETRIES = ['no-launch', 'ce-suppression-error', 'ce-known-error'];
const SKIPPABLE = ['build', 'unit', 'load', 'smoke'];

const args = parseArgs();
const usage = (msg) => { console.error(`${msg}\nSee the top of DevTools/test/check.mjs, or run it with --list.`); process.exit(2); };
if (args.help) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 30).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }
for (const k of Object.keys(args)) if (!['_', 'mode', 'area', 'case', 'smoke', 'skip', 'full', 'out', 'list', 'help'].includes(k)) usage(`unknown option --${k}`);
if (args._.length) usage(`unexpected argument ${args._[0]}`);

if (args.list) {
  for (const [area, key] of Object.entries(await areas())) {
    const s = SCRIPTS[key];
    console.log(`\n${area}  (${s.file}; --case=${key}:<case>${s.kind === 'single' ? '[@<TurretDef>]' : ''})`);
    const per = {};
    for (const mode of Object.keys(MODES)) for (const c of await casesOf(key, mode)) if (c.area === area) (per[c.name] ||= []).push(mode);
    for (const [name, modes] of Object.entries(per)) console.log(`  ${name}${modes.length === 2 ? '' : `   (${modes[0]} only)`}`);
  }
  console.log(`\ngroups: all; ${Object.entries(GROUPS).map(([g, a]) => `${g} = ${a.join(', ')}`).join('; ')}`);
  process.exit(0);
}

const full = args.full === true;
const modeArg = typeof args.mode === 'string' ? args.mode : 'both';
if (modeArg !== 'both' && !MODES[modeArg]) usage(`--mode must be standalone, ce or both`);
const modes = modeArg === 'both' ? Object.keys(MODES) : [modeArg];
const skip = new Set(listArg(args.skip));
for (const s of skip) if (!SKIPPABLE.includes(s)) usage(`--skip takes ${SKIPPABLE.join(', ')}`);
const areaNames = full ? ['all'] : listArg(args.area);
const caseNames = listArg(args.case);
const smokeArg = typeof args.smoke === 'string' ? args.smoke : (full ? 'all' : 'quick');
const smokeOnly = skip.has('smoke') || smokeArg === 'none' ? null : smokeArg === 'all' ? [] : smokeArg === 'quick' ? QUICK_SMOKE : listArg(smokeArg);

// What runs in each mode; a name that matches in no chosen mode is a mistake.
const plans = {};
const known = new Set();
try {
  for (const mode of modes) plans[mode] = await select(mode, areaNames, caseNames, known);
} catch (e) { usage(e.message); }
for (const c of caseNames) if (!known.has(c)) usage(`--case=${c} is not run in ${modes.join(' or ')} mode`);

if (!fs.existsSync(RUNNER)) usage(`RimTestHarness is not next to this mod: ${RUNNER} is missing`);
if (isGameRunning()) { console.error('A RimWorld game is running. Quit it first (a test game: node DevTools/test/game.mjs stop).'); process.exit(2); }

const OUT = args.out ? path.resolve(String(args.out)) : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-check-'));
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length) usage(`--out=${OUT} is not empty: give a new or empty folder`);
for (const d of ['cases', 'scenarios', 'no-launch']) fs.mkdirSync(path.join(OUT, d), { recursive: true });

const flaky = new Map(JSON.parse(fs.readFileSync(path.join(HERE, 'known_flaky.json'), 'utf8')).map((k) => [k.id, k]));
const flakyFor = (mode, what, name) => flaky.get(`${mode}:${what}:${name}`) || flaky.get(`*:${what}:${name}`);

// ------------------------------------------------------------------ results
const results = []; // {what, mode, name, status: pass|fail|flaky|skipped, retried: [kind], why}
const problems = []; // failures that belong to no single case
const steps = [];
let stepName = null;
let stepStart = 0;
const started = Date.now();
function step(name) {
  if (stepName) steps.push([stepName, Date.now() - stepStart]);
  stepName = name;
  stepStart = Date.now();
  if (name) console.log(`\n=== ${name} === (${Math.round((stepStart - started) / 60000)} min)`);
}
function record(what, mode, name, pass, { retried = [], why = '', skipped = false } = {}) {
  const known = !pass && !skipped ? flakyFor(mode, what, name) : null;
  const status = skipped ? 'skipped' : pass ? 'pass' : known ? 'flaky' : 'fail';
  results.push({ what, mode, name, status, retried, why });
  const label = { pass: 'pass', fail: 'FAIL', flaky: `known flaky (docs/TODO.md ${known?.todo ?? '?'})`, skipped: 'skipped' }[status];
  console.log(`${mode} ${what} ${name}: ${label}${retried.length ? ` (retried: ${retried.join(', ')})` : ''}${why && status !== 'pass' ? `\n    ${why}` : ''}`);
}
const retriedKinds = (r) => [...new Set((r.attemptOutcomes || []).slice(0, -1).map((o) => String(o).split(':')[0]))];
const short = (v, n = 1500) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > n ? `${s.slice(0, n)}…` : s; };
function whyFailed(r) {
  if (r.setupError || r.details?.setupError) return `setup error: ${r.setupError || r.details.setupError}`;
  const checks = r.checks || r.details?.checks;
  const parts = [];
  if (checks) parts.push(`failed checks: ${short(Object.fromEntries(Object.entries(checks).filter(([, v]) => v !== true)))}`);
  const errors = r.errors || r.details?.errors;
  if (errors?.length) parts.push(`errors: ${short(errors)}`);
  if (r.details?.error) parts.push(short(r.details.error));
  return parts.join('; ') || 'no reason given: read the case file in the output folder';
}
function keepSnapshots(mode, key, name, r) {
  if (!(r.noLaunchSnapshots || []).length) return;
  const f = path.join(OUT, 'no-launch', `${mode}.${key}.${name}.json`);
  fs.writeFileSync(f, `${JSON.stringify(r.noLaunchSnapshots, null, 1)}\n`);
  console.log(`    ${r.noLaunchSnapshots.length} attempt(s) fired nothing; the turret's state then: ${f}`);
}

// ------------------------------------------------------------------ running cases
let gameUp = null; // save-data folder of the game this script started
async function startGame(mode, extra = '') {
  const savedata = path.join(OUT, `savedata-${mode}`);
  gameUp = savedata;
  await launchGame({ mods: MODES[mode].mods, savedata, extra });
  const backend = (await call(PORT, 'status', {}, 10000)).backend;
  if (backend !== MODES[mode].backend) throw new Error(`the game runs backend ${backend}, not ${MODES[mode].backend}`);
}
async function stopGame() {
  if (!gameUp) return;
  const s = gameUp;
  gameUp = null;
  await quitGame(s);
}

/** Cases of a script with a case table, in the running game (attach) or in games the script starts itself. */
async function runTable(mode, key, cases, attach) {
  if (!cases.length) return;
  const s = SCRIPTS[key];
  const names = cases.map((c) => c.name);
  if (!attach && !(await waitNoGame())) { for (const n of names) record(key, mode, n, false, { why: 'a game was still running' }); return; }
  const seen = new Set();
  const lines = [];
  const cmd = [path.join(HERE, s.file), `--mode=${mode}`, `--case=${names.join(',')}`, `--out=${path.join(OUT, 'scenarios', key)}`];
  if (attach) cmd.push(`--port=${PORT}`);
  let scriptError = '';
  const r = await runNode(cmd, {
    onLine: (line) => {
      if (!line.trim().startsWith('{')) return;
      let x;
      try { x = JSON.parse(line); } catch { return; }
      lines.push(line);
      if (!names.includes(x.case)) { scriptError = x.setupError || short(x, 300); return; }
      seen.add(x.case);
      record(key, mode, x.case, x.pass === true, { retried: retriedKinds(x), why: whyFailed(x) });
      keepSnapshots(mode, key, x.case, x);
    },
  });
  fs.appendFileSync(path.join(OUT, 'scenarios', `${key}.${mode}.jsonl`), lines.map((l) => `${l}\n`).join(''));
  for (const n of names) if (!seen.has(n)) record(key, mode, n, false, { why: scriptError ? `setup error: ${scriptError}` : `no result (script exit ${r.status})` });
}

/** One case of a one-case-per-call script against the running game. */
async function runSingle(mode, key, c) {
  const s = SCRIPTS[key];
  const [name, turret] = c.arg.split('@');
  const cmd = [path.join(HERE, s.file), `--port=${PORT}`, `--case=${name}`];
  if (turret) cmd.push(`--turret=${turret}`);
  const r = await runNode(cmd, { capture: true });
  fs.writeFileSync(path.join(OUT, 'cases', `${mode}.${key}.${name}.json`), r.stdout);
  let x = null;
  for (const l of r.stdout.split('\n').reverse()) { if (l.trim().startsWith('{')) { try { x = JSON.parse(l); break; } catch { /* next line */ } } }
  if (!x) { record(key, mode, name, false, { why: `no result (script exit ${r.status})` }); return; }
  record(key, mode, name, x.pass === true && r.status === 0, { retried: retriedKinds(x), why: whyFailed(x) });
  keepSnapshots(mode, key, name, x);
}

/** Fires each chosen turret once in the running game (`only` empty: every AMC turret). */
async function smoke(mode, only) {
  const jsonl = path.join(OUT, `smoke.${mode}.jsonl`);
  const cmd = [path.join(HERE, 'turret_smoke.mjs'), `--port=${PORT}`, `--out=${jsonl}`, '--expect=0'];
  if (only.length) cmd.push(`--only=${only.join(',')}`);
  const r = await runNode(cmd, { capture: true });
  const rows = fs.existsSync(jsonl) ? fs.readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const sum = rows.find((x) => x.summary);
  if (!sum) { problems.push(`${mode} turret smoke could not run (exit ${r.status})`); console.log(`${mode} turret smoke: could not run (exit ${r.status})`); return; }
  const last = new Map(rows.filter((x) => typeof x.turret === 'string').map((x) => [x.turret, x]));
  for (const x of last.values()) {
    record('smoke', mode, x.turret, x.pass === true, { retried: retriedKinds(x), why: `${x.reason || ''}${x.newErrors?.length ? `; first error: ${short(x.newErrors[0], 400)}` : ''}` });
    keepSnapshots(mode, 'smoke', x.turret, x);
  }
  for (const t of sum.missing || []) record('smoke', mode, t, false, { why: 'no result' });
  for (const [kind, list] of [['fired nothing at first', sum.noLaunch || []], ["Combat Extended's suppression error", sum.ceSuppressionRetried || []]]) {
    if (list.length > MAX_RETRIED) problems.push(`${mode} turret smoke: ${list.length} turrets needed a retry (${kind}; at most ${MAX_RETRIED}): ${list.join(', ')}`);
  }
}

/** Everything one mode runs in games: the shared game first, then the cases that need a game of their own. */
async function runMode(mode) {
  const plan = plans[mode];
  const shared = []; // [key, cases] in the shared game
  const own = []; // [key, cases] in games the script starts
  const singles = [];
  const withSwitch = new Map(); // launch switch -> [[key, cases]]
  for (const [key, cases] of Object.entries(plan)) {
    const s = SCRIPTS[key];
    if (s.kind === 'single') {
      if (s.extra) withSwitch.set(s.extra, [...(withSwitch.get(s.extra) || []), [key, cases]]);
      else singles.push([key, cases]);
    } else if (s.ownGame) own.push([key, cases]);
    else {
      shared.push([key, cases.filter((c) => !c.ownGame && !c.freshProcess)]);
      // A case that needs a fresh game process, then the cases that start games themselves: one call each.
      own.push([key, cases.filter((c) => !c.ownGame && c.freshProcess)], [key, cases.filter((c) => c.ownGame)]);
    }
  }
  const inShared = shared.some(([, c]) => c.length) || singles.length || smokeOnly;
  if (!inShared && !withSwitch.size && !own.some(([, c]) => c.length)) return;

  step(`ranges, ${mode}`);
  const ranges = await runNode([path.join(HERE, 'ranges.mjs'), `--mode=${mode}`]);
  if (ranges.status !== 0) { problems.push(`${mode}: the prepared test maps could not be built (ranges.mjs exit ${ranges.status}); no ${mode} case ran`); return; }

  if (inShared) {
    step(`${mode} game: ${[...shared.filter(([, c]) => c.length).map(([k]) => k), smokeOnly ? 'turret smoke' : '', ...singles.map(([k]) => k)].filter(Boolean).join(', ')}`);
    try {
      await startGame(mode);
      for (const [key, cases] of shared) await runTable(mode, key, cases, true);
      if (smokeOnly) await smoke(mode, smokeOnly);
      for (const [key, cases] of singles) for (const c of cases) await runSingle(mode, key, c);
    } catch (e) {
      problems.push(`${mode} game: ${e.message}`);
      console.log(`${mode} game: ${e.message}`);
    } finally { await stopGame(); }
  }
  for (const [extra, list] of withSwitch) {
    step(`${mode} game with ${extra}: ${list.map(([k]) => k).join(', ')}`);
    try {
      await startGame(mode, extra);
      for (const [key, cases] of list) for (const c of cases) await runSingle(mode, key, c);
    } catch (e) {
      problems.push(`${mode} game with ${extra}: ${e.message}`);
      console.log(`${mode} game with ${extra}: ${e.message}`);
    } finally { await stopGame(); }
  }
  for (const [key, cases] of own) {
    if (!cases.length) continue;
    step(`${mode} ${key}, in its own game: ${cases.map((c) => c.name).join(', ')}`);
    await runTable(mode, key, cases, false);
  }
}

/** The load checks: the mod loads (or refuses to, when it must) with the expected defs, patches and no error. */
async function loadChecks() {
  const file = path.join(HERE, 'load.matrix.json');
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const modeOf = (c) => (c.mods.includes('ceteam.combatextended') ? 'ce' : 'standalone');
  const wanted = spec.cases.filter((c) => modes.includes(modeOf(c)) && (full || LOAD_CORE[modeOf(c)].includes(c.name)));
  const cache = path.join(OUT, 'control-cache');
  const runMatrix = async (only, report) => {
    const cmd = [RUNNER, 'matrix', file, `--out=${report}`, `--control-cache=${cache}`];
    if (only) cmd.push(`--only=${only}`);
    const r = await runNode(cmd, { cwd: path.dirname(RUNNER) });
    if (!fs.existsSync(report)) { for (const c of wanted.filter((w) => !only || w.name === only)) record('load', modeOf(c), c.name, false, { why: `no report (runner exit ${r.status})` }); return; }
    for (const c of JSON.parse(fs.readFileSync(report, 'utf8')).cases) {
      const w = wanted.find((x) => x.name === c.name);
      if (!w) continue;
      record('load', modeOf(w), c.name, c.pass === true, {
        skipped: !!c.skipped,
        why: c.skipped ? '' : `${short(c.failures ?? c.failed ?? c.problems ?? 'see the report', 1200)} (report: ${report}; a number that changed on purpose is pinned in DevTools/test/load.matrix.json)`,
      });
    }
  };
  // The whole file in one call shares games between cases; a part of it runs case by case.
  if (wanted.length === spec.cases.length) await runMatrix(null, path.join(OUT, 'load.report.json'));
  else for (const c of wanted) await runMatrix(c.name, path.join(OUT, `load.${c.name}.json`));

  if (full && modes.includes('ce')) {
    for (const [name, script] of [['broken-payload', 'broken_payload_check.mjs'], ['stale-assembly', 'stale_assembly_check.mjs']]) {
      const r = await runNode([path.join(HERE, script)], { env: { RIMTEST_CONTROL_CACHE: cache } });
      record('load', 'ce', name, r.status === 0, { why: `${script} exit ${r.status}: see its output above` });
    }
  }
}

async function harnessTests() {
  for (const t of ['object_commands', 'action_commands']) {
    if (!(await waitNoGame())) { record('harness', 'both', t, false, { why: 'a game was still running' }); continue; }
    const r = await runNode([path.join('tests', `${t}.mjs`)], { cwd: path.dirname(RUNNER), capture: true });
    fs.writeFileSync(path.join(OUT, `harness.${t}.txt`), r.stdout);
    record('harness', 'both', t, r.status === 0, { why: `exit ${r.status}; output: ${path.join(OUT, `harness.${t}.txt`)}\n    ${r.stdout.trim().split('\n').slice(-3).join('\n    ')}` });
  }
}

// ------------------------------------------------------------------ the run
const git = (dir) => {
  const g = (...a) => (spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).stdout || '').trim();
  return `${g('rev-parse', '--short', 'HEAD') || '?'} (${g('rev-parse', '--abbrev-ref', 'HEAD') || '?'})`;
};
const selection = [
  `modes: ${modes.join(', ')}`,
  full ? 'full' : `areas: ${areaNames.join(', ') || 'none'}${caseNames.length ? `; cases: ${caseNames.join(', ')}` : ''}`,
  `smoke: ${smokeOnly === null ? 'none' : smokeOnly.length ? `${smokeOnly.length} turrets` : 'every turret'}`,
  skip.size ? `skipped: ${[...skip].join(', ')}` : '',
].filter(Boolean).join('; ');
console.log(`AMC ${git(AMC)}, RimTestHarness ${git(RTH)}; ${selection}\noutputs: ${OUT}`);

let stopped = '';
const bail = async (signal) => {
  console.error(`\n${signal}: stopping`);
  killChildren();
  await stopGame();
  if (isGameRunning()) console.error('a RimWorld game is still running: a case had started its own; it quits within a minute, or end it by hand');
  process.exit(130);
};
process.on('SIGINT', () => bail('SIGINT'));
process.on('SIGTERM', () => bail('SIGTERM'));

try {
  if (!skip.has('build')) {
    step('build');
    if (!(await build())) stopped = 'the build failed';
    else {
      const dlls = changedDlls();
      if (dlls.length) console.log(`note: the built DLLs differ from the last commit; commit them with your change:\n  ${dlls.join('\n  ')}`);
    }
  }
  if (!stopped && !skip.has('unit')) {
    step('unit tests and source rules');
    for (const p of UNIT_TESTS) if (!(await unitTest(p))) stopped = `unit tests failed: ${p}`;
    const breaks = sourceRuleBreaks();
    for (const b of breaks) console.log(`FAIL ${b}`);
    if (breaks.length) stopped ||= `${breaks.length} source rule(s) broken (see above)`;
    else console.log('source rules: ok (no Combat Extended name where both modes share code)');
    // Every keyed text the code names is in AMC_Keys.xml, and none in the file is unused (keyed_check.mjs prints the rest).
    const keyed = await runNode([path.join(HERE, 'keyed_check.mjs')]);
    if (keyed.status !== 0) stopped ||= 'keyed texts check failed (see above)';
  }
  if (!stopped) {
    if (!skip.has('load')) { step('load checks'); await loadChecks(); }
    for (const mode of modes) await runMode(mode);
    if (full && modes.length === 2) { step('harness tests'); await harnessTests(); }
  }
} catch (e) {
  stopped = `check.mjs itself failed: ${e.stack || e.message}`;
} finally {
  await stopGame();
  step(null);
}

// ------------------------------------------------------------------ the report
for (const kind of CAPPED_RETRIES) {
  const hit = results.filter((r) => r.what !== 'smoke' && r.retried.includes(kind));
  if (hit.length > MAX_RETRIED) problems.push(`${hit.length} cases needed a retry for ${kind} (at most ${MAX_RETRIED} per run): ${hit.map((r) => `${r.mode} ${r.what} ${r.name}`).join('; ')}`);
}
if (isGameRunning()) problems.push('a RimWorld game is still running after the run');

const groups = new Map();
for (const r of results) {
  const k = `${r.what}\t${r.mode}`;
  const g = groups.get(k) || { pass: 0, fail: 0, flaky: 0, skipped: 0, retried: {} };
  g[r.status]++;
  for (const kind of r.retried) g.retried[kind] = (g.retried[kind] || 0) + 1;
  groups.set(k, g);
}
if (groups.size) {
  console.log('\n' + table([
    ['what', 'mode', 'pass', 'fail', 'known flaky', 'skipped', 'retried'],
    ...[...groups].map(([k, g]) => [...k.split('\t'), g.pass, g.fail, g.flaky, g.skipped, Object.entries(g.retried).map(([n, c]) => `${n} ${c}`).join(', ') || '0']),
  ]));
}
if (steps.length) console.log(`\nminutes per step\n${steps.map(([n, ms]) => `  ${(ms / 60000).toFixed(1).padStart(5)}  ${n}`).join('\n')}`);
const failed = results.filter((r) => r.status === 'fail');
const flakyHit = results.filter((r) => r.status === 'flaky');
if (flakyHit.length) console.log(`\nknown flaky, not failing the run:\n${flakyHit.map((r) => `  ${r.mode} ${r.what} ${r.name}`).join('\n')}`);
if (failed.length) console.log(`\nfailed:\n${failed.map((r) => `  ${r.mode} ${r.what} ${r.name}: ${r.why.split('\n')[0]}`).join('\n')}`);
if (problems.length) console.log(`\nproblems:\n${problems.map((p) => `  ${p}`).join('\n')}`);
fs.writeFileSync(path.join(OUT, 'results.json'), `${JSON.stringify({ selection, stopped, results, problems }, null, 1)}\n`);
console.log(`\noutputs: ${OUT}\nduration: ${Math.round((Date.now() - started) / 60000)} min`);

if (stopped) { console.log(`CHECK STOPPED: ${stopped}`); process.exit(1); }
if (failed.length || problems.length) { console.log(`CHECK FAILED: ${failed.length} case(s), ${problems.length} other problem(s) (${selection})`); process.exit(1); }
console.log(`CHECK GREEN${full && modes.length === 2 && !skip.size ? ' (full)' : ''}: ${selection}`);
