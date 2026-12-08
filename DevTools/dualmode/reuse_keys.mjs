#!/usr/bin/env node
// The keys run_phase5.sh --reuse-ce compares: every file that a step it may skip loads or reads.
//
//   node DevTools/dualmode/reuse_keys.mjs [--mod=<packageId>=<dir>]... [--list]
//
// Prints two lines, "ce <key>" and "matrices <key>" (each the first 16 hex digits of a SHA-256 over the inputs' paths
// and contents, or listings, in a fixed order). --mod replaces the folders found for that packageId (to show that a
// change in another mod's files changes the key, on a copy, without touching the installed mod; also
// rimtestharness.harness for the harness folder and ludeon.rimworld for Data/Core); --list prints every
// input with how it is hashed instead of the keys.
//
// The ce key covers the CE-mode steps (the CE ranges, steps 7 and 8): their games load the game (Core), Harmony, Combat
// Extended, AMC and RimTestHarness, and their scripts read files under DevTools/. The matrices key covers steps 4 and
// 5: the ce key's inputs, plus AMC's Standalone payload and Standalone/ folder (loaded without CE) and the optional
// mods of the phase 5 matrix (Muzzle Flash, Vehicle Framework, Save Our Ship 2).
//
// What is hashed, and how:
//   - AMC: About/, Assemblies/, Common/ (all of it: Defs, Languages, Textures, Sounds), Languages/, Patches/,
//     LoadFolders.xml, Payload/CE (ce) and Payload/Standalone and Standalone/ (matrices); by content. The scripts the
//     steps run: every file under DevTools/dualmode/ but the ranges cache (.ranges/), DevTools/firing_accuracy.mjs and
//     DevTools/open_top_scenario.mjs; by content.
//   - RimTestHarness: About/, Assemblies/ (all of its DLLs), Native/ (the SQLite libraries it loads), and the runner
//     (runner/runner.js, runner/matrix-lib.js, runner/package.json); by content.
//   - Other mods (Harmony, Combat Extended, and for the matrices the optional mods), every folder in Mods/ or the
//     Workshop folder whose About.xml declares that packageId as its own (several Harmony copies are installed; all
//     of them are hashed, whichever the game picks): their .xml, .dll, .txt and .json files by content, every other
//     file (textures, sounds, previews) by its path, size and modification time.
//   - The game: Version.txt by content; Data/Core's .xml files by content and its other files by listing; the
//     executable's folder (RimWorld.app/Contents/MacOS: the game's assemblies) by listing.
// Not covered: the .NET SDK that broken_payload_check.mjs builds its fixture with, Node itself, and the machine.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AMC = path.resolve(HERE, '../..');
const RW = path.resolve(AMC, '../..');
const RTH = path.resolve(AMC, '../RimTestHarness');
const WORKSHOP = path.resolve(RW, '../../workshop/content/294100');

export const CE_MODS = ['brrainz.harmony', 'ceteam.combatextended'];
export const MATRIX_ONLY_MODS = ['issaczhuang.muzzleflash', 'smashphil.vehicleframework', 'kentington.saveourship2'];
const CONTENT_EXT = new Set(['.xml', '.dll', '.txt', '.json']);

/** A mod's own packageId from its About.xml text: the first <packageId> outside the dependency lists (<li> items). */
export function ownPackageId(aboutXml) {
  let t = String(aboutXml ?? '').replace(/<!--[\s\S]*?-->/g, '');
  let prev;
  do { prev = t; t = t.replace(/<li>(?:(?!<li>)[\s\S])*?<\/li>/g, ''); } while (t !== prev);
  const m = /<packageId>\s*([^<\s]+)\s*<\/packageId>/i.exec(t);
  return m ? m[1].toLowerCase() : null;
}

/** Every installed folder (Mods/ and the Workshop folder) whose own packageId is `id`, sorted. */
function modFolders(id, overrides) {
  if (overrides.has(id)) return [overrides.get(id)];
  const out = [];
  for (const root of [path.join(RW, 'Mods'), WORKSHOP]) {
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root).sort()) {
      const about = path.join(root, name, 'About', 'About.xml');
      if (fs.existsSync(about) && ownPackageId(fs.readFileSync(about, 'utf8')) === id) out.push(path.join(root, name));
    }
  }
  return out;
}

// Every file under p (sorted; .ranges and .DS_Store left out), or p itself; a missing input is one entry.
function walk(p) {
  if (!fs.existsSync(p)) return [{ file: p, missing: true }];
  const st = fs.statSync(p);
  if (st.isFile()) return [{ file: p }];
  return fs.readdirSync(p).sort().filter((n) => n !== '.ranges' && n !== '.DS_Store').flatMap((n) => walk(path.join(p, n)));
}

// Inputs: [{label, paths, how}] with how 'content' (every file by content), 'mixed' (CONTENT_EXT by content, the rest
// by listing) or 'listing' (path, size, modification time).
function inputs(kind, overrides) {
  const a = (p) => path.join(AMC, p);
  const list = [
    { label: 'AMC', how: 'content', paths: ['About', 'Assemblies', 'Common', 'Languages', 'Patches', 'LoadFolders.xml', 'Payload/CE'].map(a) },
    { label: 'AMC scripts', how: 'content', paths: [a('DevTools/dualmode'), a('DevTools/firing_accuracy.mjs'), a('DevTools/open_top_scenario.mjs')] },
    { label: 'RimTestHarness', how: 'content', paths: ['About', 'Assemblies', 'Native', 'runner/runner.js', 'runner/matrix-lib.js', 'runner/package.json'].map((p) => path.join(overrides.get('rimtestharness.harness') ?? RTH, p)), rel: overrides.get('rimtestharness.harness') ?? RTH },
    { label: 'game Version.txt', how: 'content', paths: [path.join(RW, 'Version.txt')] },
    { label: 'game Data/Core', how: 'mixed', paths: [overrides.get('ludeon.rimworld') ?? path.join(RW, 'Data', 'Core')], rel: overrides.get('ludeon.rimworld') ?? path.join(RW, 'Data', 'Core') },
    { label: 'game executable folder', how: 'listing', paths: [path.join(RW, 'RimWorld.app', 'Contents', 'MacOS')] },
  ];
  for (const id of CE_MODS) list.push({ label: id, how: 'mixed', paths: modFolders(id, overrides), id });
  if (kind === 'matrices') {
    list.push({ label: 'AMC Standalone', how: 'content', paths: [a('Payload/Standalone'), a('Standalone')] });
    for (const id of MATRIX_ONLY_MODS) list.push({ label: id, how: 'mixed', paths: modFolders(id, overrides), id });
  }
  return list;
}

function key(kind, overrides) {
  const h = createHash('sha256');
  for (const inp of inputs(kind, overrides)) {
    h.update(`[${inp.label}]\0`);
    if (inp.id && !inp.paths.length) h.update('(not installed)\0');
    for (const root of inp.paths) {
      // Another mod's files relative to its folder (not the folder's name), so a copy of it elsewhere hashes alike.
      const base = inp.id ? root : (inp.rel ?? RW);
      for (const f of inp.paths.length ? walk(root) : []) {
        h.update(path.relative(base, f.file)).update('\0');
        if (f.missing) { h.update('(missing)\0'); continue; }
        const byContent = inp.how === 'content' || (inp.how === 'mixed' && CONTENT_EXT.has(path.extname(f.file).toLowerCase()));
        if (byContent) h.update(fs.readFileSync(f.file));
        else { const st = fs.statSync(f.file); h.update(`${st.size} ${Math.floor(st.mtimeMs)}`); }
        h.update('\0');
      }
    }
  }
  return h.digest('hex').slice(0, 16);
}

function main() {
  const overrides = new Map();
  for (const a of process.argv.slice(2)) {
    const m = /^--mod=([^=]+)=(.+)$/.exec(a);
    if (m) overrides.set(m[1].toLowerCase(), path.resolve(m[2]));
    else if (a !== '--list') { console.error(`usage: reuse_keys.mjs [--mod=<packageId>=<dir>]... [--list]; unknown ${a}`); process.exit(2); }
  }
  if (process.argv.includes('--list')) {
    for (const inp of inputs('matrices', overrides)) console.log(`${inp.label} (${inp.how}): ${inp.paths.length ? inp.paths.map((p) => path.relative(RW, p)).join(', ') : '(not installed)'}`);
    return;
  }
  console.log(`ce ${key('ce', overrides)}`);
  console.log(`matrices ${key('matrices', overrides)}`);
}

if (import.meta.url === `file://${process.argv[1]}` || fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) main();
