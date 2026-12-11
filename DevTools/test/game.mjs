#!/usr/bin/env node
// A test game that stays open: to look at a bug by hand, to try harness commands, or to run one case many times
// without waiting for a launch each time. Runs on macOS, Windows and Linux.
//
//   node DevTools/test/game.mjs start --mode=standalone|ce [--window[=1600x900]] [--range=flat|colony|walls]
//                                     [--extra=-AmcDevBridge] [--port=18620]
//   node DevTools/test/game.mjs status
//   node DevTools/test/game.mjs stop
//
// start   launches RimWorld with AMC and RimTestHarness (and Combat Extended for --mode=ce) on a quicktest map and
//         waits until it is playable. Headless unless --window is given. --range loads one of the prepared test maps
//         (built first if needed); --extra passes a launch switch (-AmcDevBridge starts AMC's developer bridge, which
//         the fabricator cases need).
// status  says whether the game is up and in which mode.
// stop    quits it.
//
// While it runs:
//   one case:          node DevTools/test/combat_scenario.mjs --mode=<mode> --case=<case> --port=18620
//                      node DevTools/test/reload_scenario.mjs --port=18620 --case=<case>
//   a harness command: cd ../RimTestHarness/runner && node runner.js <command> key=value ...   (README there)
// The game does not pick up a rebuilt DLL: stop it, build, start again. check.mjs refuses to run while it is open.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, PORT, call, isGameRunning, launchGame, parseArgs, quitGame, runNode } from './lib.mjs';
import { MODES } from './suite.mjs';

const SAVEDATA = path.join(HERE, '.game', 'savedata');
const STATE = path.join(HERE, '.game', 'state.json');
const args = parseArgs();
const cmd = args._[0];
const usage = (msg) => { console.error(`${msg}\nusage: game.mjs start --mode=standalone|ce [--window[=WxH]] [--range=<name>] [--extra=<switch>] [--port=N] | status | stop`); process.exit(2); };
const state = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return null; } };

if (cmd === 'start') {
  const mode = String(args.mode || '');
  if (!MODES[mode]) usage('--mode must be standalone or ce');
  if (isGameRunning()) usage('a RimWorld game is already running: stop it first (game.mjs stop)');
  const port = Number(args.port || PORT);
  if (typeof args.range === 'string') {
    const r = await runNode([path.join(HERE, 'ranges.mjs'), `--mode=${mode}`]);
    if (r.status !== 0) usage('the prepared test maps could not be built');
  }
  const windowed = args.window === true ? '1600x900' : typeof args.window === 'string' ? args.window : '';
  await launchGame({ mods: MODES[mode].mods, savedata: SAVEDATA, port, extra: typeof args.extra === 'string' ? args.extra : '', windowed });
  fs.writeFileSync(STATE, `${JSON.stringify({ mode, port, started: new Date().toISOString() })}\n`);
  const status = await call(port, 'status', {}, 10000);
  if (typeof args.range === 'string') {
    const { client, rangeGame } = await import('./standalone_fire.mjs');
    await rangeGame(client(port), mode, args.range);
    console.log(`loaded the prepared map "${args.range}" (paused, colonists parked)`);
  }
  console.log(`game up: mode ${mode} (backend ${status.backend}), port ${port}${windowed ? `, window ${windowed}` : ', headless'}`);
  console.log(`run a case:   node DevTools/test/combat_scenario.mjs --mode=${mode} --case=<case> --port=${port}`);
  console.log('stop it:      node DevTools/test/game.mjs stop');
} else if (cmd === 'status') {
  const s = state();
  if (!isGameRunning() || !s) { console.log('no test game is running'); process.exit(1); }
  const status = await call(s.port, 'status', {}, 10000).catch((e) => ({ error: e.message }));
  console.log(JSON.stringify({ ...s, ...status }, null, 1));
} else if (cmd === 'stop') {
  if (!fs.existsSync(path.join(SAVEDATA))) { console.log('no test game was started from here'); process.exit(isGameRunning() ? 1 : 0); }
  await quitGame(SAVEDATA);
  fs.rmSync(STATE, { force: true });
  console.log(isGameRunning() ? 'a RimWorld game is still running (not the one started here?)' : 'stopped');
  process.exit(isGameRunning() ? 1 : 0);
} else usage(cmd ? `unknown command ${cmd}` : 'no command');
