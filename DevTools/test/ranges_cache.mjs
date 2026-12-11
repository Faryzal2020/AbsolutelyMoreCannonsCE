// The cache of prepared ranges (ranges.mjs builds it; standalone_fire.mjs loadRange reads it): its key, where it lies,
// whether it is complete, a range's manifest, and copying a range's save into a game's save folder.
//
// Kept apart from ranges.mjs, and importing neither standalone_fire.mjs nor feature_scenario.mjs, so that loadRange can
// import it statically: ranges.mjs imports both of those files, and both end in a top-level await when they are the
// entry module, so an import of ranges.mjs from inside one of their cases would wait for itself (Node exits with 13).
//
// The key of a mode is the first 16 hex digits of a SHA-256 over the contents (not the times) of the game's
// Version.txt, Combat Extended's DLL (CE mode only), Payload/<CE|Standalone>/AbsolutelyMoreCannons.dll,
// Assemblies/*.dll, the harness DLL, ranges.mjs and this file. The cache: DevTools/test/.ranges/<mode>/<key>/,
// holding <range>.rws and <range>.json per range.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AMC = path.resolve(HERE, '../..');
const RW = path.resolve(AMC, '../..');
const HARNESS_DLL = path.resolve(AMC, '../RimTestHarness/Assemblies/RimTestHarness.dll');
const CE_DLL = path.resolve(RW, '../../workshop/content/294100/2890901044/Assemblies/CombatExtended.dll');
export const CACHE = path.join(HERE, '.ranges');
export const SAVE_PREFIX = 'amc_range_';

export const RANGES = ['flat', 'colony', 'walls'];
// The harness's `status.backend` of each mode (feature_scenario.mjs MODES).
export const BACKEND = { ce: 'CE', standalone: 'Standalone' };
const PAYLOAD = { ce: 'CE', standalone: 'Standalone' };

/** A missing or stale cache, an unknown mode or range: the callers turn it into their setup error. */
export class CacheError extends Error {}

function keyFiles(mode) {
  // The game keeps Version.txt beside the executable's folder or, on macOS since 1.7.5036, inside RimWorld.app.
  const version = [path.join(RW, 'Version.txt'), path.join(RW, 'RimWorld.app', 'Version.txt')].find((f) => fs.existsSync(f)) ?? path.join(RW, 'Version.txt');
  const files = [version];
  if (mode === 'ce') files.push(CE_DLL);
  files.push(path.join(AMC, 'Payload', PAYLOAD[mode], 'AbsolutelyMoreCannons.dll'));
  const asm = path.join(AMC, 'Assemblies');
  for (const f of fs.readdirSync(asm).filter((f) => f.endsWith('.dll')).sort()) files.push(path.join(asm, f));
  files.push(HARNESS_DLL, path.join(HERE, 'ranges.mjs'), fileURLToPath(import.meta.url));
  return files;
}

/** The cache key of `mode`: SHA-256 over the key files' names (relative) and contents, first 16 hex digits. */
export function rangeKey(mode) {
  if (!PAYLOAD[mode]) throw new CacheError(`unknown mode ${mode}; one of ${Object.keys(PAYLOAD).join(', ')}`);
  const hash = createHash('sha256');
  for (const f of keyFiles(mode)) {
    if (!fs.existsSync(f)) throw new CacheError(`range key: ${f} is missing`);
    hash.update(path.relative(RW, f)).update('\0').update(fs.readFileSync(f)).update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

/** {key, dir, ready, missing}: whether every range of the current key is in the cache. */
export function cacheState(mode) {
  const key = rangeKey(mode);
  const dir = path.join(CACHE, mode, key);
  const missing = RANGES.flatMap((n) => [`${n}.rws`, `${n}.json`]).filter((f) => !fs.existsSync(path.join(dir, f)));
  return { key, dir, ready: missing.length === 0, missing };
}

/** The manifest of range `name` in the current cache of `mode`; a missing or stale cache is a CacheError. */
export function cachedManifest(mode, name) {
  if (!RANGES.includes(name)) throw new CacheError(`unknown range ${name}; one of ${RANGES.join(', ')}`);
  const st = cacheState(mode);
  if (!st.ready) throw new CacheError(`no ${mode} ranges for key ${st.key} (missing ${st.missing.join(', ')}): run node DevTools/test/ranges.mjs --mode=${mode} first (it launches its own game)`);
  return JSON.parse(fs.readFileSync(path.join(st.dir, `${name}.json`), 'utf8'));
}

/** Copies range `name`'s cached save into `<saveDataFolder>/Saves/`; returns the save's name for load_save. */
export function copyRangeSave(mode, name, saveDataFolder) {
  const saves = path.join(saveDataFolder, 'Saves');
  fs.mkdirSync(saves, { recursive: true });
  fs.copyFileSync(path.join(cacheState(mode).dir, `${name}.rws`), path.join(saves, `${SAVE_PREFIX}${name}.rws`));
  return `${SAVE_PREFIX}${name}`;
}
