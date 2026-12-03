#!/usr/bin/env node
// Usage: node broken_payload_check.mjs [--variant=corrupt|typeload]   (default: both, one after the other)
// Temporarily replaces Payload/CE/AbsolutelyMoreCannons.dll, runs a single-case matrix expecting the loader to refuse
// with PayloadLoadFailed, then ALWAYS restores the real DLL (also on SIGINT/SIGTERM/SIGHUP). Variants:
//   corrupt   64 zero bytes (Assembly.LoadFrom fails)
//   typeload  fixtures/TypeLoadFailPayload: a valid assembly named AbsolutelyMoreCannons whose only class derives from a
//             class in MissingDep.dll, which is not deployed (GetTypes() throws ReflectionTypeLoadException, as for a
//             payload built against a different Combat Extended). Built with dotnet into a temp folder, never the repo.
// Refuses to start if Payload/CE/AbsolutelyMoreCannons.dll.bak exists. Exits non-zero if any variant failed.
import { existsSync, renameSync, writeFileSync, copyFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { payloadDll, CE_MODS, AMC_CE_MODS, REFUSED_PROBES, REFUSED_EXPECT, runWithChange } from './swap_check_lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const bak = payloadDll + '.bak';
const VARIANTS = ['corrupt', 'typeload'];

const arg = process.argv.slice(2).find((a) => a.startsWith('--variant='));
const variants = arg ? [arg.slice('--variant='.length)] : VARIANTS;
if (variants.some((v) => !VARIANTS.includes(v))) { console.error(`usage: broken_payload_check.mjs [--variant=${VARIANTS.join('|')}]`); process.exit(2); }
if (!existsSync(payloadDll) && !existsSync(bak)) { console.error(`payload not found: ${payloadDll}`); process.exit(2); }

function specFor(variant) {
  return {
    controls: { ce: { mods: CE_MODS } },
    cases: [{
      name: `broken-payload-${variant}`,
      mods: AMC_CE_MODS,
      baseline: 'ce',
      probes: REFUSED_PROBES,
      expect: {
        unexpectedErrors: 0,
        errorsMatching: [{ pattern: '^\\[AMC\\] Absolutely More Cannons was not loaded: payload failed to load: ', count: 1 }],
        probes: { 'mode.value': 'Refused:PayloadLoadFailed', ...REFUSED_EXPECT },
      },
    }],
  };
}

/** Builds the typeload fixture into a fresh temp folder; returns the payload DLL path and the folder to delete. */
function buildTypeLoadFixture() {
  const out = mkdtempSync(join(tmpdir(), 'amc_typeload_'));
  const proj = join(here, 'fixtures', 'TypeLoadFailPayload', 'Payload', 'Payload.csproj');
  const r = spawnSync('dotnet', ['build', proj, '-c', 'Release', '--artifacts-path', out, '-nologo', '-v', 'q'], { stdio: ['ignore', 'inherit', 'inherit'] });
  const dll = join(out, 'bin', 'Payload', 'release', 'AbsolutelyMoreCannons.dll');
  if (r.status !== 0 || !existsSync(dll)) { rmSync(out, { recursive: true, force: true }); throw new Error('building the typeload fixture failed'); }
  return { dll, out };
}

let worst = 0;
for (const variant of variants) {
  console.error(`broken_payload_check: variant ${variant}`);
  let fixture = null;
  try {
    if (variant === 'typeload') fixture = buildTypeLoadFixture();
  } catch (e) {
    console.error('broken_payload_check: ' + e.message);
    worst = Math.max(worst, 1);
    continue;
  }
  const status = await runWithChange({
    name: `broken_payload_check (${variant})`,
    leftovers: [bak],
    recover: `mv -f "${bak}" "${payloadDll}"   (or: git checkout -- Payload && rm "${bak}")`,
    apply: () => {
      renameSync(payloadDll, bak);
      if (variant === 'corrupt') writeFileSync(payloadDll, Buffer.alloc(64, 0));
      else copyFileSync(fixture.dll, payloadDll);
    },
    undo: () => {
      if (!existsSync(bak)) return; // the rename never happened: the real DLL is untouched
      rmSync(payloadDll, { force: true });
      renameSync(bak, payloadDll);
    },
    spec: specFor(variant),
  });
  if (fixture) rmSync(fixture.out, { recursive: true, force: true });
  worst = Math.max(worst, status);
  if (status === 2 || status === 3) break; // refused to start or could not restore: stop here
}
process.exit(worst);
