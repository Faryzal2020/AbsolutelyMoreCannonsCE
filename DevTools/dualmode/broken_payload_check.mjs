#!/usr/bin/env node
// Usage: node broken_payload_check.mjs
// Temporarily replaces Payload/CE/AbsolutelyMoreCannons.dll with 64 zero bytes, runs a single-case matrix expecting
// the loader to refuse with PayloadLoadFailed, then ALWAYS restores the real DLL. Exits with the matrix's exit code.
import { existsSync, renameSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const amc = resolve(here, '..', '..');
const rth = resolve(amc, '..', 'RimTestHarness');
const dll = join(amc, 'Payload', 'CE', 'AbsolutelyMoreCannons.dll');
const bak = dll + '.bak';

if (existsSync(bak)) {
  console.error(`refusing to start: ${bak} already exists (a previous run was interrupted).`);
  console.error(`recover with: mv -f "${bak}" "${dll}"   (or: git -C "${amc}" checkout -- Payload && rm "${bak}")`);
  process.exit(2);
}
if (!existsSync(dll)) { console.error(`payload not found: ${dll}`); process.exit(2); }

let swapped = false;
let child = null;
function restore() {
  if (!swapped) return;
  swapped = false;
  try { rmSync(dll, { force: true }); renameSync(bak, dll); console.error('restored ' + dll); }
  catch (e) { console.error(`RESTORE FAILED: ${e.message}. Recover with: mv -f "${bak}" "${dll}"`); process.exitCode = 3; }
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => { if (child) child.kill('SIGTERM'); restore(); process.exit(130); });
}

const spec = {
  controls: { ce: { mods: ['ludeon.rimworld', 'brrainz.harmony', 'ceteam.combatextended', 'rimtestharness.harness'] } },
  cases: [{
    name: 'broken-payload',
    mods: ['ludeon.rimworld', 'brrainz.harmony', 'ceteam.combatextended', 'faryzal2020.amcce_copy', 'rimtestharness.harness'],
    baseline: 'ce',
    probes: [
      { as: 'mode', cmd: 'get_static', args: { type: 'AbsolutelyMoreCannons.Loader.AmcMode', member: 'Summary' } },
      { as: 'amcDefs', cmd: 'defs', args: { type: 'ThingDef', mod: 'faryzal2020.amcce_copy', limit: 5000 } },
      { as: 'harmony', cmd: 'harmony_patches', args: { owner: 'AbsolutelyMoreCannons' } },
    ],
    expect: {
      unexpectedErrors: 0,
      errorsMatching: [{ pattern: '^\\[AMC\\] Absolutely More Cannons was not loaded: payload failed to load: ', count: 1 }],
      probes: { 'mode.value': 'Refused:PayloadLoadFailed', 'amcDefs.count': 0, 'harmony.count': 0 },
    },
  }],
};

let status = 1;
let tmp = null;
try {
  tmp = mkdtempSync(join(tmpdir(), 'amc_broken_'));
  const specPath = join(tmp, 'broken_payload.matrix.json');
  writeFileSync(specPath, JSON.stringify(spec, null, 2));
  renameSync(dll, bak);
  swapped = true;
  writeFileSync(dll, Buffer.alloc(64, 0));
  // async spawn so SIGTERM/SIGINT handlers run (and restore the DLL) while the matrix is still going
  child = spawn('node', ['runner.js', 'matrix', specPath, '--out=' + join(tmp, 'report.json')], { cwd: join(rth, 'runner'), stdio: ['ignore', 'inherit', 'inherit'] });
  status = await new Promise((res) => { child.on('exit', (code) => res(code ?? 1)); child.on('error', () => res(1)); });
} catch (e) {
  console.error('broken_payload_check failed: ' + e.message);
  status = 1;
} finally {
  restore();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}
process.exit(process.exitCode || status);
