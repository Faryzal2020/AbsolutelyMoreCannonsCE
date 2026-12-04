#!/usr/bin/env node
// Usage: node stale_assembly_check.mjs
// Simulates a zip of the new layout extracted over the old one: copies Payload/CE/AbsolutelyMoreCannons.dll to
// Assemblies/AbsolutelyMoreCannons.dll, runs a single-case matrix with CE in the right order expecting the loader to
// refuse with StaleAssemblyInAssembliesFolder (and the old copy's code, defs and Harmony patches to be gone), then
// ALWAYS removes the copy. Refuses to start if the copy already exists. Exits with the matrix's exit code.
import { existsSync, copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { amcRoot, payloadDll, CE_MODS, AMC_CE_MODS, REFUSED_PROBES, REFUSED_EXPECT, runWithChange } from './swap_check_lib.mjs';

const staleDll = join(amcRoot, 'Assemblies', 'AbsolutelyMoreCannons.dll');
if (!existsSync(payloadDll)) { console.error(`payload not found: ${payloadDll}`); process.exit(2); }

const spec = {
  controls: { ce: { mods: CE_MODS } },
  cases: [{
    name: 'stale-assembly',
    mods: AMC_CE_MODS,
    baseline: 'ce',
    probes: REFUSED_PROBES,
    expect: {
      unexpectedErrors: 0,
      errorsMatching: [{
        pattern: "^\\[AMC\\] Absolutely More Cannons was not loaded: an old copy of AbsolutelyMoreCannons\\.dll is in the mod's Assemblies folder\\. Delete .*[/\\\\]Assemblies[/\\\\]AbsolutelyMoreCannons\\.dll and restart the game\\.$",
        count: 1,
      }],
      probes: { 'mode.value': 'Refused:StaleAssemblyInAssembliesFolder', ...REFUSED_EXPECT },
    },
  }],
};

const status = await runWithChange({
  name: 'stale_assembly_check',
  leftovers: [staleDll],
  recover: `rm "${staleDll}"`,
  apply: () => copyFileSync(payloadDll, staleDll),
  undo: () => rmSync(staleDll, { force: true }),
  spec,
});
process.exit(status);
