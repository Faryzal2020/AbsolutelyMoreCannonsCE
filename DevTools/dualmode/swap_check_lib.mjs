// Shared by the checks that temporarily change files the game loads (broken_payload_check.mjs, stale_assembly_check.mjs):
// refuse to start when a previous run left its temporary state behind, apply the change, run a matrix spec through
// RimTestHarness, and ALWAYS undo the change, also on SIGINT/SIGTERM/SIGHUP. Node built-ins only.
import { existsSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const amcRoot = resolve(here, '..', '..');
export const rthRoot = resolve(amcRoot, '..', 'RimTestHarness');
export const payloadDll = join(amcRoot, 'Payload', 'CE', 'AbsolutelyMoreCannons.dll');

export const CE_MODS = ['ludeon.rimworld', 'brrainz.harmony', 'ceteam.combatextended', 'rimtestharness.harness'];
export const AMC_CE_MODS = ['ludeon.rimworld', 'brrainz.harmony', 'ceteam.combatextended', 'faryzal2020.amcce_copy', 'rimtestharness.harness'];

/** The probes every refused-load check reads. */
export const REFUSED_PROBES = [
  { as: 'mode', cmd: 'get_static', args: { type: 'AbsolutelyMoreCannons.Loader.AmcMode', member: 'Summary' } },
  { as: 'amcDefs', cmd: 'defs', args: { type: 'ThingDef', mod: 'faryzal2020.amcce_copy', limit: 5000 } },
  { as: 'harmony', cmd: 'harmony_patches', args: { owner: 'AbsolutelyMoreCannons' } },
  { as: 'info', cmd: 'mod_info', args: { mod: 'faryzal2020.amcce' } },
];

/** Expectations shared by every refused-load check: nothing of AMC but the loader is left. */
export const REFUSED_EXPECT = {
  'amcDefs.count': 0,
  'harmony.count': 0,
  'info.mods.0.loadFolders': [],
  'info.mods.0.modClasses': ['AbsolutelyMoreCannons.Loader.AmcLoaderMod'],
  'info.mods.0.assemblies.length': 1,
};

/**
 * Runs `spec` as a matrix after `apply()`, then `undo()` on every exit path.
 * leftovers: paths that only exist while a run is in progress; any of them existing at start means an interrupted run.
 * recover: human instructions printed in that case and when undo fails.
 * onReport (optional): called with the matrix report (parsed JSON) before the temporary folder is removed.
 * Returns the exit status to use (matrix exit code, 2 = refused to start, 3 = undo failed).
 */
export async function runWithChange({ name, leftovers, recover, apply, undo, spec, onReport }) {
  const stale = leftovers.filter((p) => existsSync(p));
  if (stale.length) {
    console.error(`${name}: refusing to start: ${stale.join(', ')} exists (a previous run was interrupted).`);
    console.error(`recover with: ${recover}`);
    return 2;
  }

  let applied = false;
  let child = null;
  let undoFailed = false;
  const doUndo = () => {
    if (!applied) return;
    applied = false;
    try { undo(); console.error(`${name}: restored`); }
    catch (e) { undoFailed = true; console.error(`${name}: RESTORE FAILED: ${e.message}. Recover with: ${recover}`); }
  };
  const onSignal = () => { if (child) child.kill('SIGTERM'); doUndo(); process.exit(130); };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const sig of signals) process.on(sig, onSignal);

  let status = 1;
  let tmp = null;
  try {
    tmp = mkdtempSync(join(tmpdir(), 'amc_check_'));
    const specPath = join(tmp, 'check.matrix.json');
    writeFileSync(specPath, JSON.stringify(spec, null, 2));
    applied = true; // set first: a partly applied change is undone as well
    apply();
    // async spawn so the signal handlers run (and undo the change) while the matrix is still going
    child = spawn(process.execPath, ['runner.js', 'matrix', specPath, '--out=' + join(tmp, 'report.json')], { cwd: join(rthRoot, 'runner'), stdio: ['ignore', 'inherit', 'inherit'] });
    status = await new Promise((res) => { child.on('exit', (code) => res(code ?? 1)); child.on('error', () => res(1)); });
    child = null;
    const reportPath = join(tmp, 'report.json');
    if (onReport && existsSync(reportPath)) onReport(JSON.parse(readFileSync(reportPath, 'utf8')));
  } catch (e) {
    console.error(`${name} failed: ${e.message}`);
    status = 1;
  } finally {
    doUndo();
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    for (const sig of signals) process.off(sig, onSignal);
  }
  return undoFailed ? 3 : status;
}
