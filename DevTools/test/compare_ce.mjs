#!/usr/bin/env node
// How AMC without Combat Extended compares with AMC with it, and whether AMC with Combat Extended still behaves as
// recorded. This is a report, run when you want to know; it is not part of check.mjs, and a difference here is
// information, not a defect: decide per difference whether it matters to a player.
//
//   node DevTools/test/compare_ce.mjs [--only=defs,recorded,scenarios,stats] [--record] [--out=<dir>]
//
// Parts (default: defs, recorded, scenarios):
//   defs       AMC's defs, bench recipes and trader stock without Combat Extended against the same with it
//              (def_parity.mjs over a run of load.matrix.json; trader_values_check.mjs). Differences that are known and
//              accepted are listed in parity.ignore.json.
//   recorded   AMC with Combat Extended against a recorded run (ce_regression.matrix.json, baseline/ce_regression.report.json).
//              --record writes this run as the new recorded one (after an intended change), with machine paths replaced.
//   scenarios  two older Combat Extended scenarios against their recorded results (firing accuracy of an indirect gun,
//              the open-top gun shield; baseline/scenarios.jsonl). The open-top `front`, `rear` and `seat` checks depend
//              on chance (docs/TODO.md 1, 2, 4) and are marked as such when they differ.
//   stats      the combat statistics of both modes side by side at full sample sizes (parity_report.mjs; long, about an
//              hour; rewrites docs/parity/phase5-combat.md). Only when named in --only.
//
// Exit 0 when nothing differs, 1 when something does, 2 when a part could not run. Leaves no game running.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GAME_ROOT, HERE, PORT, RUNNER, isGameRunning, launchGame, listArg, parseArgs, quitGame, runNode } from './lib.mjs';
import { MODES } from './suite.mjs';

const PARTS = ['defs', 'recorded', 'scenarios', 'stats'];
const args = parseArgs();
const only = typeof args.only === 'string' ? listArg(args.only) : ['defs', 'recorded', 'scenarios'];
for (const p of only) if (!PARTS.includes(p)) { console.error(`--only takes ${PARTS.join(', ')}`); process.exit(2); }
if (isGameRunning()) { console.error('A RimWorld game is running. Quit it first (a test game: node DevTools/test/game.mjs stop).'); process.exit(2); }
const OUT = args.out ? path.resolve(String(args.out)) : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-compare-ce-'));
fs.mkdirSync(OUT, { recursive: true });
const cache = path.join(OUT, 'control-cache');
const verdicts = []; // [part, 'same' | 'differs' | 'could not run', note]
const part = (name) => console.log(`\n=== ${name} ===`);
const here = (f) => path.join(HERE, f);
const matrix = (spec, report) => runNode([RUNNER, 'matrix', here(spec), `--out=${report}`, `--control-cache=${cache}`], { cwd: path.dirname(RUNNER) });

if (only.includes('defs')) {
  part('defs: without Combat Extended against with it');
  const report = path.join(OUT, 'load.report.json');
  await matrix('load.matrix.json', report);
  if (!fs.existsSync(report)) verdicts.push(['defs', 'could not run', 'the load matrix wrote no report']);
  else {
    let differs = 0;
    for (const [ce, standalone] of [['ce-right-order', 'standalone-load'], ['ce-right-order', 'standalone-reload'], ['ce-trader', 'standalone-trader']]) {
      const r = await runNode([here('def_parity.mjs'), report, `--ce=${ce}`, `--standalone=${standalone}`, `--ignore=${here('parity.ignore.json')}`]);
      if (r.status !== 0) differs++;
    }
    if ((await runNode([here('trader_values_check.mjs')])).status !== 0) differs++;
    verdicts.push(['defs', differs ? 'differs' : 'same', differs ? `${differs} of 4 comparisons differ (see above)` : '']);
  }
}

if (only.includes('recorded')) {
  part('recorded: AMC with Combat Extended against the recorded run');
  const report = path.join(OUT, 'ce_regression.json');
  await matrix('ce_regression.matrix.json', report);
  if (!fs.existsSync(report)) verdicts.push(['recorded', 'could not run', 'the matrix wrote no report']);
  else {
    // Machine paths never go into the recorded file: both sides are compared with them replaced by placeholders.
    const home = os.homedir();
    const swaps = [[path.resolve(GAME_ROOT, '../../workshop/content/294100'), '<workshop>'], [GAME_ROOT, '<game>'], [home, '<home>']];
    const clean = (text) => swaps.reduce((t, [from, to]) => t.split(JSON.stringify(from).slice(1, -1)).join(to).split(from).join(to), text);
    fs.writeFileSync(report, clean(fs.readFileSync(report, 'utf8')));
    if (args.record) {
      fs.copyFileSync(report, here('baseline/ce_regression.report.json'));
      verdicts.push(['recorded', 'same', 'recorded this run as the new reference (baseline/ce_regression.report.json)']);
    } else {
      const r = await runNode([here('compare_reports.mjs'), here('baseline/ce_regression.report.json'), report, '--case=ce-right-order', '--ignore=mode,info,modClass']);
      verdicts.push(['recorded', r.status === 0 ? 'same' : 'differs', r.status === 0 ? '' : 'if the change is intended, record again: compare_ce.mjs --only=recorded --record']);
    }
  }
}

if (only.includes('scenarios')) {
  part('scenarios: firing accuracy and the open-top gun shield, with Combat Extended');
  const lines = path.join(OUT, 'scenarios.jsonl');
  const savedata = path.join(OUT, 'savedata-scenarios');
  const lastJson = (text) => { for (const l of text.split('\n').reverse()) { if (l.trim().startsWith('{')) { try { return JSON.parse(l); } catch { /* next */ } } } return null; };
  // Each scenario up to 3 attempts: for a setup error (exit 2), no readable result, or a firing run that never fired.
  const attempt = async (cmd, again) => {
    for (let attempts = 1; ; attempts++) {
      const r = await runNode(cmd, { capture: true });
      const result = lastJson(r.stdout);
      if (attempts >= 3 || !again(r.status, result)) return { attempts, exit: r.status, result };
    }
  };
  try {
    await launchGame({ mods: MODES.ce.mods, savedata });
    fs.writeFileSync(lines, '');
    for (const run of [1, 2, 3]) {
      const a = await attempt([here('firing_accuracy.mjs'), `--port=${PORT}`, '--turret=Turret_152mmMsta_indirect_Base', '--range=60', '--ticks=6000'], (ec, res) => ec === 2 || !res || res.shots === 0);
      fs.appendFileSync(lines, `${JSON.stringify({ scenario: 'firing_accuracy', run, attempts: a.attempts, exit: a.exit, result: a.result })}\n`);
    }
    for (const c of ['seat', 'front', 'rear', 'enclosed']) {
      const a = await attempt([here('open_top_scenario.mjs'), `--port=${PORT}`, '--turret=Turret_20mmFlak38_Base', `--case=${c}`], (ec) => ec === 2);
      fs.appendFileSync(lines, `${JSON.stringify({ scenario: 'open_top', case: c, attempts: a.attempts, exit: a.exit, result: a.result })}\n`);
    }
  } catch (e) {
    verdicts.push(['scenarios', 'could not run', e.message]);
  } finally { await quitGame(savedata); }
  if (!verdicts.some(([p]) => p === 'scenarios')) {
    const r = await runNode([here('compare_scenarios.mjs'), here('baseline/scenarios.jsonl'), lines], { capture: true, echo: true });
    const fails = r.stdout.split('\n').filter((l) => l.startsWith('FAIL '));
    const byChance = fails.filter((l) => /^FAIL open_top (front|rear|seat): /.test(l));
    if (byChance.length) console.log(`depends on chance (docs/TODO.md 1, 2, 4), expect these to flip between runs: ${byChance.map((l) => l.split(':')[0].replace('FAIL ', '')).join(', ')}`);
    verdicts.push(['scenarios', fails.length > byChance.length ? 'differs' : 'same', byChance.length ? `${byChance.length} check(s) that depend on chance flipped` : '']);
  }
}

if (only.includes('stats')) {
  part('stats: combat statistics of both modes at full sample sizes');
  const r = await runNode([here('parity_report.mjs'), `--out=${path.join(OUT, 'stats')}`]);
  verdicts.push(['stats', r.status === 0 ? 'same' : 'could not run', r.status === 0 ? 'the numbers are in docs/parity/phase5-combat.md: read them, they are not judged here' : `parity_report.mjs exit ${r.status}`]);
}

console.log(`\n${verdicts.map(([p, v, note]) => `${p.padEnd(10)} ${v}${note ? `: ${note}` : ''}`).join('\n')}\noutputs: ${OUT}`);
if (isGameRunning()) console.log('warning: a RimWorld game is still running');
process.exit(verdicts.some(([, v]) => v === 'could not run') ? 2 : verdicts.some(([, v]) => v === 'differs') ? 1 : 0);
