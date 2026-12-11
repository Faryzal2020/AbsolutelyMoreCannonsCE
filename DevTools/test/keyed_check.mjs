#!/usr/bin/env node
// Usage: node DevTools/test/keyed_check.mjs
// Checks the keyed texts (the texts the C# code shows to players) against the code. No game, no build, no harness.
//
// It reads Common/Languages/English/Keyed/AMC_Keys.xml and every .cs file under Source/AbsolutelyMoreCannons (not obj/
// or bin/; comments are skipped), and fails when:
//   - the code translates a key that is not in the file:  "AMC_Key".Translate(...), "AMC_Key".TranslateExact(...),
//     or a key picked inside brackets:  (on ? "AMC_A" : "AMC_B").Translate()
//   - a key built at run time has no key to land on:  ("AMC_Prefix_" + mode).Translate()  with no AMC_Prefix_* in the file
//   - the file has the same key twice, or something that is not a <Key>text</Key> line or a comment
//   - a key of the file is used nowhere: no string in the code is that key, and no "AMC_Prefix_" + ... starts it
//
// Only keys that start with AMC_ are checked; the base game's own keys are not ours to check. A key the code stores
// and translates later (a tab's labelKey, a method that returns a key) counts as used because the key is a string in
// the code; nothing checks that such a stored key exists, so translate with the key written at the call where you can.
// It does not check that a text has as many {0} placeholders as the code gives arguments, or any other language.
//
// Exit code: 0 all good, 1 a check failed (the list is printed), 2 a file or folder is missing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KEYS_FILE = path.join(ROOT, 'Common', 'Languages', 'English', 'Keyed', 'AMC_Keys.xml');
const SRC = path.join(ROOT, 'Source', 'AbsolutelyMoreCannons');
const TRANSLATE = new Set(['Translate', 'TranslateExact']);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

for (const p of [KEYS_FILE, SRC]) if (!fs.existsSync(p)) { console.error(`not found: ${p}`); process.exit(2); }

/** The keys of the keyed file in order, with the problems of the file itself. */
function readKeys(file) {
  const problems = [];
  const lineOf = (text, i) => text.slice(0, i).split('\n').length;
  let xml = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  // Blank out the declaration and the comments (same length, so line numbers stay right).
  xml = xml.replace(/<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const open = xml.match(/<LanguageData>/);
  const close = xml.lastIndexOf('</LanguageData>');
  if (!open || close < 0) return { keys: new Map(), problems: [`${rel(file)}: no <LanguageData> ... </LanguageData>`] };
  const start = open.index + open[0].length;
  const body = xml.slice(start, close);
  const keys = new Map();
  let rest = body;
  for (const m of body.matchAll(/<([A-Za-z_][\w.]*)>([\s\S]*?)<\/\1>/g)) {
    const line = lineOf(xml, start + m.index);
    if (keys.has(m[1])) problems.push(`${rel(file)}:${line}: duplicate key ${m[1]} (first on line ${keys.get(m[1]).line})`);
    else keys.set(m[1], { line, text: m[2] });
    rest = rest.replace(m[0], m[0].replace(/[^\n]/g, ' '));
  }
  const stray = rest.match(/\S[^\n]*/);
  if (stray) problems.push(`${rel(file)}:${lineOf(xml, start + rest.indexOf(stray[0]))}: not a <Key>text</Key> line: ${stray[0].trim().slice(0, 80)}`);
  return { keys, problems };
}

/**
 * The code of a C# file as tokens: plain string literals ({ str }), names ({ id }) and single symbols ({ sym }), each
 * with its position in the file ({ pos }).
 * Comments, character literals and interpolated strings are dropped (an interpolated string is never a key; the plain
 * strings inside its holes are kept).
 */
function tokens(code) {
  const out = [];
  const n = code.length;
  let i = 0;
  // Reads a string starting at its opening quote. A plain one becomes a token; an interpolated one only gives the
  // plain strings inside its holes.
  const readString = (interpolated, verbatim) => {
    const at = i;
    let text = '';
    i++;
    while (i < n) {
      const c = code[i];
      if (verbatim && c === '"' && code[i + 1] === '"') { text += '"'; i += 2; continue; }
      if (!verbatim && c === '\\') { text += code.slice(i, i + 2); i += 2; continue; }
      if (c === '"') { i++; break; }
      if (interpolated && c === '{') {
        if (code[i + 1] === '{') { i += 2; continue; }
        let depth = 1;
        i++;
        while (i < n && depth > 0) {
          if (!skipNonCode()) {
            if (code[i] === '{') depth++;
            else if (code[i] === '}') depth--;
            i++;
          }
        }
        continue;
      }
      text += c;
      i++;
    }
    if (!interpolated) out.push({ str: text, pos: at });
  };
  // At a string, comment or character literal: consumes it and returns true.
  function skipNonCode() {
    const c = code[i];
    const two = code.slice(i, i + 2);
    if (two === '//') { while (i < n && code[i] !== '\n') i++; return true; }
    if (two === '/*') { const e = code.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; return true; }
    if (c === '"') { readString(false, false); return true; }
    const prefix = code.slice(i, i + 3).match(/^(\$@|@\$|\$|@)(?=")/);
    if (prefix) { i += prefix[1].length; readString(prefix[1].includes('$'), prefix[1].includes('@')); return true; }
    if (c === "'") {
      const m = code.slice(i, i + 8).match(/^'(\\.[^']*|[^'\\])'/);
      if (m) { i += m[0].length; return true; }
    }
    return false;
  }
  while (i < n) {
    if (skipNonCode()) continue;
    const c = code[i];
    if (/\s/.test(c)) { i++; continue; }
    const id = /[A-Za-z_]/.test(c) ? code.slice(i, i + 200).match(/^[A-Za-z_]\w*/) : null;
    if (id) { out.push({ id: id[0], pos: i }); i += id[0].length; continue; }
    out.push({ sym: c, pos: i });
    i++;
  }
  return out;
}

function csFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'obj' && e.name !== 'bin') csFiles(p, out); } else if (e.name.endsWith('.cs')) out.push(p);
  }
  return out;
}

const { keys, problems } = readKeys(KEYS_FILE);
const isKeyName = (s) => /^AMC_\w+$/.test(s);
const literals = new Set(); // every plain string of the code
const prefixes = new Set(); // "AMC_Something_" + ...
const missing = [];
let uses = 0;

for (const file of csFiles(SRC).sort()) {
  const code = fs.readFileSync(file, 'utf8');
  const t = tokens(code);
  const where = (tok) => `${rel(file)}:${code.slice(0, tok.pos).split('\n').length}`;
  const isTranslateAt = (k) => t[k]?.sym === '.' && TRANSLATE.has(t[k + 1]?.id) && t[k + 2]?.sym === '(';
  const isPrefix = (k) => t[k].str.endsWith('_') && t[k + 1]?.sym === '+';
  const needKey = (tok) => {
    uses++;
    if (!keys.has(tok.str)) missing.push(`${where(tok)}: ${tok.str} is translated but is not in ${rel(KEYS_FILE)}`);
  };
  const needPrefix = (tok) => {
    uses++;
    if (![...keys.keys()].some((k) => k.startsWith(tok.str))) missing.push(`${where(tok)}: "${tok.str}" + ... is translated but no key of ${rel(KEYS_FILE)} starts with it`);
  };
  for (let k = 0; k < t.length; k++) {
    const tok = t[k];
    if (tok.str !== undefined) {
      literals.add(tok.str);
      if (isKeyName(tok.str) && isPrefix(k)) prefixes.add(tok.str);
      if (isKeyName(tok.str) && isTranslateAt(k + 1)) needKey(tok);
    } else if (tok.sym === ')' && isTranslateAt(k + 1)) {
      // ( ... ).Translate(: every AMC_ string inside the brackets is a key, or a prefix when "+" follows it.
      let depth = 0;
      let j = k;
      for (; j >= 0; j--) {
        if (t[j].sym === ')') depth++;
        else if (t[j].sym === '(' && --depth === 0) break;
      }
      for (let m = Math.max(j, 0) + 1; m < k; m++) {
        if (t[m].str === undefined || !isKeyName(t[m].str)) continue;
        if (isPrefix(m)) needPrefix(t[m]);
        else if (!isTranslateAt(m + 1)) needKey(t[m]);
      }
    }
  }
}

const unused = [...keys.entries()]
  .filter(([k]) => !literals.has(k) && ![...prefixes].some((p) => k.startsWith(p)))
  .map(([k, v]) => `${rel(KEYS_FILE)}:${v.line}: ${k} is used nowhere in the code`);

const failures = [...problems, ...missing, ...unused];
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length) {
  console.log(`keyed check: ${failures.length} problem(s) (${problems.length} in the file, ${missing.length} missing key(s), ${unused.length} unused key(s))`);
  process.exit(1);
}
console.log(`keyed check: ok (${keys.size} keys, ${uses} translated in the code)`);
