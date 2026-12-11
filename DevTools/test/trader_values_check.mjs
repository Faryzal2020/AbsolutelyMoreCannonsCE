#!/usr/bin/env node
// Usage: node trader_values_check.mjs [--ce=<CE's Patches/Core/TraderKindDefs/TraderKinds.xml>]
//
// AMC's Standalone trader stock (Standalone/Patches/TraderStock.xml) reproduces Combat Extended's stock generators for
// the trade tags AMC's ammo carries. This reads both patch files and checks, for CE_MediumAmmo and CE_HeavyAmmo, that
// the two files give the same trader kinds the same StockGenerator_Tag values: countRange, thingDefCountRange and price
// (absent = the game's default). thingDefCountRange is a private field of StockGenerator_Tag, so a def_dump of the
// loaded trader kinds cannot show it; def_parity.mjs compares the loaded generators' public values, this the files.
// Exit 0 when they agree, 1 when they do not, 2 on bad input.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TAGS = ['CE_MediumAmmo', 'CE_HeavyAmmo'];
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
}));
const here = fileURLToPath(new URL('.', import.meta.url));
const amcFile = `${here}../../Standalone/Patches/TraderStock.xml`;
const ceFile = typeof opt.ce === 'string' ? opt.ce
  : `${here}../../../../../../workshop/content/294100/2890901044/Patches/Core/TraderKindDefs/TraderKinds.xml`;
for (const f of [amcFile, ceFile]) if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(2); }

const num = (block, name, field) => {
  const m = new RegExp(`<${name}>[\\s\\S]*?<${field}>\\s*(-?\\d+)\\s*</${field}>[\\s\\S]*?</${name}>`).exec(block);
  return m ? Number(m[1]) : null;
};
const range = (block, name) => {
  const min = num(block, name, 'min');
  const max = num(block, name, 'max');
  return min === null && max === null ? null : `${min}-${max}`;
};

// {"<traderKind>|<tag>": "countRange ... thingDefCountRange ... price ..."}; a pair listed twice is an error.
function generators(file) {
  const xml = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const out = new Map();
  const dup = [];
  for (const op of xml.matchAll(/<Operation\b[^>]*>([\s\S]*?)<\/Operation>/g)) {
    const xpath = /<xpath>([\s\S]*?)<\/xpath>/.exec(op[1])?.[1] ?? '';
    if (!/TraderKindDef/.test(xpath)) continue;
    const kinds = [...xpath.matchAll(/defName="([^"]+)"/g)].map((m) => m[1]);
    for (const li of op[1].matchAll(/<li Class="StockGenerator_Tag">([\s\S]*?)<\/li>\s*(?=<li|<\/value>)/g)) {
      const tag = /<tradeTag>\s*([^<\s]+)\s*<\/tradeTag>/.exec(li[1])?.[1];
      if (!TAGS.includes(tag)) continue;
      const price = /<price>\s*([^<\s]+)\s*<\/price>/.exec(li[1])?.[1] ?? '(default)';
      const v = `countRange ${range(li[1], 'countRange')}, thingDefCountRange ${range(li[1], 'thingDefCountRange')}, price ${price}`;
      for (const k of kinds) {
        const key = `${k}|${tag}`;
        if (out.has(key)) dup.push(key);
        out.set(key, v);
      }
    }
  }
  return { out, dup };
}

const ce = generators(ceFile);
const amc = generators(amcFile);
let bad = 0;
for (const [name, g] of [['CE', ce], ['AMC', amc]]) {
  if (g.dup.length) { bad++; console.log(`FAIL ${name} lists ${g.dup.join(', ')} more than once`); }
}
if (!ce.out.size) { console.log('FAIL no CE_MediumAmmo/CE_HeavyAmmo generator found in the CE file'); process.exit(2); }
for (const key of [...new Set([...ce.out.keys(), ...amc.out.keys()])].sort()) {
  const a = ce.out.get(key);
  const b = amc.out.get(key);
  if (a === b) { console.log(`ok   ${key}: ${a}`); continue; }
  bad++;
  console.log(`FAIL ${key}: CE ${a ?? '(none)'} vs AMC ${b ?? '(none)'}`);
}
console.log(bad ? `TRADER VALUES FAIL: ${bad}` : `TRADER VALUES OK: ${ce.out.size} trader kind/tag pairs`);
process.exit(bad ? 1 : 0);
