#!/usr/bin/env node
// Cross-platform Phase 7 gate (Windows, macOS, Linux).
//
// Usage:
//   node DevTools/dualmode/run_phase7.mjs [--quick=ciws[,matrix,shelling,fabricator,combat,targeting]] [--out=<dir>]
//
// Full mode (no --quick):
//   0. Verify no RimWorld process is running, CE payload SHA-256 matches baseline/ce_payload.sha256,
//      and Standalone C# contains no CombatExtended declarations.
//   1. Build both payloads & run static checks (Build.bat on Windows, Source/build.sh on POSIX).
//   2. Run all 4 C# unit test suites (AMC.Kernel.Tests, AMC.Loader.Tests, AMC.Translator.Tests, OpenTopGeometry.Tests).
//   3. Ensure prepared ranges are up-to-date for Standalone (NO -AmcStandalone switch) and CE modes (ranges.mjs).
//   4. Run RimTestHarness live load & reload matrix checks against phase7.matrix.json
//      (standalone-load, standalone-reload, ce-right-order, ce-wrong-order).
//   5. Run ciws_scenario.mjs (--case=all) in Standalone mode (RW 1.7 Vanilla).
//   6. Run shelling_scenario.mjs (--case=all) in Standalone mode and CE mode.
//   7. Run fabricator_scenario.mjs in Standalone mode and CE mode with -AmcDevBridge enabled (verifying TODO 22 gating).
//   8. Run Standalone combat & targeting regressions (indirect, guided, airburst, gun-shield, ammo-burn, targeting).
//   Prints `PHASE 7 GREEN` and exits 0 only if every step passes with 0 RimWorld processes left running.

import { createHash } from 'node:crypto';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const AMC = path.resolve(HERE, '../..');
const RTH = path.resolve(AMC, '../RimTestHarness');
const RUNNER = path.join(RTH, 'runner', 'runner.js');
const IS_WIN = process.platform === 'win32';
const DEFAULT_PORT = 18620;

const MODS_STANDALONE = 'ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness';
const MODS_CE = 'ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness';

const REGRESSION_COMBAT_CASES = [
  'ref-indirect',
  'indirect-roofs',
  'indirect-min-range',
  'indirect-save-load',
  'guided-indirect',
  'guided-overhead-retarget',
  'guided-save-load',
  'ref-airburst',
  'airburst-altitude',
  'airburst-save-load',
  'ref-shield',
  'shield-pawn-fire',
  'ammo-detonate',
  'ammo-autoloader-drop',
  'ammo-save-load',
].join(',');

function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    if (m) out[m[1]] = m[2] === '' ? true : m[2];
  }
  return out;
}

function isGameRunning() {
  if (IS_WIN) {
    try {
      const o1 = execFileSync('tasklist', ['/FI', 'IMAGENAME eq RimWorld.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      if (/RimWorld\.exe/i.test(o1)) return true;
      const o2 = execFileSync('tasklist', ['/FI', 'IMAGENAME eq RimWorldWin64.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      return /RimWorldWin64\.exe/i.test(o2);
    } catch {
      return false;
    }
  }
  try {
    execFileSync('pgrep', ['-f', 'RimWorld( |$)'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function expectedCeHash() {
  const txt = fs.readFileSync(path.join(HERE, 'baseline', 'ce_payload.sha256'), 'utf8').trim();
  return txt.split(/\s+/)[0].toLowerCase();
}

function sha256File(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toLowerCase();
}

function verifyCeHash() {
  const ceDll = path.join(AMC, 'Payload', 'CE', 'AbsolutelyMoreCannons.dll');
  const expected = expectedCeHash();
  const actual = sha256File(ceDll);
  if (expected !== actual) {
    throw new Error(`CE payload SHA-256 mismatch: expected ${expected}, got ${actual}`);
  }
  return actual;
}

function checkStandaloneClean() {
  const root = path.join(AMC, 'Source', 'AbsolutelyMoreCannons', 'Standalone');
  const bad = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name.endsWith('.cs')) {
        const text = fs.readFileSync(p, 'utf8');
        if (/^\s*(namespace|using)\s+CombatExtended\b/m.test(text)) bad.push(path.relative(AMC, p));
      }
    }
  }
  walk(root);
  if (bad.length) throw new Error(`Standalone C# references CombatExtended namespace: ${bad.join(', ')}`);
}

function runSyncChecked(cmd, args, { cwd = AMC, input = undefined, label = cmd } = {}) {
  console.log(`\n=== ${label} ===`);
  const r = spawnSync(cmd, args, {
    cwd,
    input,
    stdio: input !== undefined ? ['pipe', 'inherit', 'inherit'] : 'inherit',
    windowsHide: true,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${label} exited with code ${r.status}`);
}

async function runNodeStream(scriptArgs, { cwd = AMC, label = 'node' } = {}) {
  console.log(`\n=== ${label} ===`);
  const r = spawnSync(process.execPath, scriptArgs, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${label} exited with code ${r.status}`);
  return r.stdout || '';
}

async function launchGame(mods, savedata, port, extra = '') {
  fs.rmSync(savedata, { recursive: true, force: true });
  fs.mkdirSync(savedata, { recursive: true });
  const args = [RUNNER, 'launch', `--mods=${mods}`, `--port=${port}`, `--savedata=${savedata}`];
  if (extra) args.push(`--extra=${extra}`);
  await execFileAsync(process.execPath, args, { cwd: path.dirname(RUNNER), maxBuffer: 64 * 1024 * 1024 });
}

async function quitGame(savedata) {
  await execFileAsync(process.execPath, [RUNNER, 'quit', `--savedata=${savedata}`], { cwd: path.dirname(RUNNER) }).catch(() => {});
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && isGameRunning()) await new Promise((r) => setTimeout(r, 1000));
  if (isGameRunning()) {
    await execFileAsync(process.execPath, [RUNNER, 'stop', `--savedata=${savedata}`], { cwd: path.dirname(RUNNER) }).catch(() => {});
    const d2 = Date.now() + 20000;
    while (Date.now() < d2 && isGameRunning()) await new Promise((r) => setTimeout(r, 1000));
  }
}

async function runFabricatorMode(mode, mods, cases, outDir) {
  const fabSave = path.join(outDir, `savedata-fab-${mode}`);
  try {
    console.log(`\n=== Launching ${mode} game with -AmcDevBridge for fabricator scenarios ===`);
    await launchGame(mods, fabSave, DEFAULT_PORT, '-AmcDevBridge');
    for (const c of cases) {
      const stdout = await runNodeStream(
        ['DevTools/dualmode/fabricator_scenario.mjs', `--port=${DEFAULT_PORT}`, `--case=${c}`],
        { label: `Fabricator (${mode}): ${c}` },
      );
      fs.appendFileSync(path.join(outDir, `fabricator.${mode}.jsonl`), stdout);
    }
  } finally {
    await quitGame(fabSave);
  }
}

async function main() {
  const args = parseArgs();
  const quickList = typeof args.quick === 'string'
    ? args.quick.split(',').map((s) => s.trim()).filter(Boolean)
    : args.quick === true ? ['ciws'] : null;
  const isQuick = quickList !== null;
  const want = (area) => !isQuick || quickList.includes(area);

  const outDir = args.out ? path.resolve(String(args.out)) : fs.mkdtempSync(path.join(os.tmpdir(), 'amc-phase7-gate-'));
  fs.mkdirSync(outDir, { recursive: true });
  console.log(`Phase 7 gate output folder: ${outDir}`);

  // Step 0
  if (isGameRunning()) throw new Error('A RimWorld process is already running; quit it before running the gate.');
  const ceSha = verifyCeHash();
  console.log(`Step 0 OK: CE SHA-256 verified (${ceSha.slice(0, 12)}...), no RimWorld running.`);
  checkStandaloneClean();
  console.log('Step 0 OK: Standalone seam clean (zero CombatExtended namespace/using).');

  // Step 1: Build
  if (IS_WIN) {
    runSyncChecked('cmd.exe', ['/c', 'Source\\AbsolutelyMoreCannons\\Build.bat'], { input: '\r\n', label: 'Step 1: Build.bat' });
  } else {
    runSyncChecked('bash', ['Source/build.sh'], { label: 'Step 1: Source/build.sh' });
  }
  verifyCeHash();

  // Step 2: Unit tests
  const testProjects = [
    'Source/AMC.Kernel.Tests',
    'Source/AMC.Loader.Tests',
    'Source/AMC.Translator.Tests',
    'Source/OpenTopGeometry.Tests',
  ];
  for (const proj of testProjects) {
    const r = spawnSync('dotnet', ['run', '--project', proj], { cwd: AMC, encoding: 'utf8', windowsHide: true });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stderr.write(r.stderr);
    if (r.status !== 0 || !/\bALL PASS\b/.test(r.stdout || '')) {
      throw new Error(`Unit tests failed in ${proj}`);
    }
  }

  // Step 3: Prepared ranges
  await runNodeStream(['DevTools/dualmode/ranges.mjs', '--mode=standalone'], { label: 'Step 3a: Standalone ranges' });
  if (!isQuick || want('ce')) {
    await runNodeStream(['DevTools/dualmode/ranges.mjs', '--mode=ce'], { label: 'Step 3b: CE ranges' });
  }

  // Step 4: Load / Reload matrix (no -AmcStandalone, includes ce-right-order & ce-wrong-order)
  if (want('matrix')) {
    const cacheDir = path.join(outDir, 'control-cache');
    for (const matrixCase of ['standalone-load', 'standalone-reload', 'ce-right-order', 'ce-wrong-order']) {
      await runNodeStream(
        [RUNNER, 'matrix', path.join(HERE, 'phase7.matrix.json'), `--only=${matrixCase}`, `--out=${path.join(outDir, `matrix.${matrixCase}.json`)}`, `--control-cache=${cacheDir}`],
        { label: `Step 4: Matrix ${matrixCase}` },
      );
    }
  }

  // Step 5: Phase 7 CIWS scenarios (Standalone)
  if (want('ciws')) {
    await runNodeStream(
      ['DevTools/dualmode/ciws_scenario.mjs', '--mode=standalone', '--case=all', `--out=${path.join(outDir, 'ciws')}`],
      { label: 'Step 5: Phase 7 CIWS (Standalone)' },
    );
  }

  // Step 6: Phase 6 cross-map shelling (Standalone + CE)
  if (want('shelling')) {
    await runNodeStream(
      ['DevTools/dualmode/shelling_scenario.mjs', '--mode=standalone', '--case=all', `--out=${path.join(outDir, 'shelling')}`],
      { label: 'Step 6a: Phase 6 shelling (Standalone)' },
    );
    if (!isQuick || want('ce')) {
      await runNodeStream(
        ['DevTools/dualmode/shelling_scenario.mjs', '--mode=ce', '--case=all', `--out=${path.join(outDir, 'shelling')}`],
        { label: 'Step 6b: Phase 6 shelling (CE)' },
      );
    }
  }

  // Step 7: Fabricator scenarios with -AmcDevBridge (verifies TODO 22 opt-in bridge works cleanly)
  if (want('fabricator')) {
    await runFabricatorMode('standalone', MODS_STANDALONE, ['cycle', 'recipe-list', 'standin-cycle', 'hauled-input', 'reload-cycle'], outDir);
    if (!isQuick || want('ce')) {
      await runFabricatorMode('ce', MODS_CE, ['cycle', 'recipe-list', 'hauled-input', 'reload-cycle'], outDir);
    }
  }

  // Step 8: Phase 4 & 5 Standalone regression (shared Standalone game, no extra switches)
  if (want('combat') || want('targeting')) {
    const regSave = path.join(outDir, 'savedata-regression');
    try {
      console.log('\n=== Step 8: Launching Standalone game for combat/targeting regression ===');
      await launchGame(MODS_STANDALONE, regSave, DEFAULT_PORT);
      if (want('combat')) {
        await runNodeStream(
          ['DevTools/dualmode/combat_scenario.mjs', '--mode=standalone', `--case=${REGRESSION_COMBAT_CASES}`, `--port=${DEFAULT_PORT}`, `--out=${path.join(outDir, 'regression')}`],
          { label: 'Step 8a: Phase 5 combat regression (Standalone)' },
        );
      }
      if (want('targeting')) {
        await runNodeStream(
          ['DevTools/dualmode/targeting_scenario.mjs', '--mode=standalone', '--case=all', `--port=${DEFAULT_PORT}`, `--out=${path.join(outDir, 'regression')}`],
          { label: 'Step 8b: Phase 4 targeting regression (Standalone)' },
        );
      }
    } finally {
      await quitGame(regSave);
    }
  }

  if (isGameRunning()) throw new Error('RimWorld process left running after gate!');
  verifyCeHash();

  if (isQuick) console.log(`\nPHASE 7 QUICK GREEN (${quickList.join(',')})`);
  else console.log('\nPHASE 7 GREEN');
}

main().catch((err) => {
  console.error(`\nPHASE 7 GATE FAILED: ${err?.message || err}`);
  process.exit(1);
});
