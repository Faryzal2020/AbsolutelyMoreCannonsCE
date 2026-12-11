// What check.mjs can run: the scenario scripts, their cases per mode, and the areas that group them.
//
// To add a case: write it in its scenario script. A script with a case table (`CASES`, below "table") needs nothing
// here: its cases are found by name, and a combat case's `area` field puts it in an area. A script that runs one case
// per call ("single") lists its cases here, per mode.
// To add a script: add a line to SCRIPTS and it becomes an area of its own name.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE } from './lib.mjs';

const CE = 'ludeon.rimworld,brrainz.harmony,ceteam.combatextended,faryzal2020.amcce_copy,rimtestharness.harness';
const STANDALONE = 'ludeon.rimworld,brrainz.harmony,faryzal2020.amcce_copy,rimtestharness.harness';
/** The two ways AMC runs: with Combat Extended (`ce`) and without it (`standalone`). `backend` is what the harness reports. */
export const MODES = {
  standalone: { mods: STANDALONE, backend: 'Standalone' },
  ce: { mods: CE, backend: 'CE' },
};

/** The quick turret smoke: one turret of each kind (autocannon, rotary, direct gun, dual-mode gun in both variants, heavy indirect gun). */
export const QUICK_SMOKE = [
  'Turret_20mmFlak38_Base',
  'Turret_20mmM61Vulcan_Base',
  'Turret_88mmFlak41_Base',
  'Turret_152mmMsta_Base',
  'Turret_152mmMsta_indirect_Base',
  'Turret_600mmKarlGerat_indirect_Base',
];

/** The load checks of an everyday run, per mode (cases of load.matrix.json); `--full` runs every case of the file. */
export const LOAD_CORE = { standalone: ['standalone-load', 'standalone-reload'], ce: ['ce-right-order', 'ce-wrong-order'] };

// The scripts, in the order they run in a shared game (modes first: its CE timing numbers are recorded for a game in
// which nothing ran before, docs/TODO.md 99).
//   kind "table":  the script exports CASES ({name: {modes, area?, ownGame?, freshProcess?}}) and takes
//                  --mode --case=a,b --port --out; one JSON line per case.
//   kind "single": one case per call (--port --case [--turret]); its cases are listed here per mode, a case that needs
//                  a turret as <case>@<turret>. The lists differ per mode on purpose: see each script's header.
//   ownGame:       the script launches its own game (it changes the world map or needs a game nothing else touched).
//   extra:         a launch switch its game needs (the cases then run in a game of their own with that switch).
export const SCRIPTS = {
  modes: { file: 'modes_scenario.mjs', kind: 'table' },
  targeting: { file: 'targeting_scenario.mjs', kind: 'table' },
  features: { file: 'feature_scenario.mjs', kind: 'table' },
  combat: { file: 'combat_scenario.mjs', kind: 'table', areas: true },
  ciws: { file: 'ciws_scenario.mjs', kind: 'table', ownGame: true },
  shelling: { file: 'shelling_scenario.mjs', kind: 'table', ownGame: true },
  magazine: {
    file: 'standalone_fire.mjs', kind: 'single',
    cases: {
      standalone: ['empty-then-load@Turret_20mmFlak38_Base', 'save-load@Turret_152mmMsta_indirect_Base', 'magazine-rules'],
      ce: ['save-load@Turret_U20mmSPzMarder_Base'],
    },
  },
  reload: {
    file: 'reload_scenario.mjs', kind: 'single',
    cases: {
      standalone: ['hauler-reloads', 'gunner-reloads', 'top-up', 'forbidden-ammo', 'interrupted-reload', 'save-load-mid-reload', 'two-colonists', 'gunner-save-load', 'hostile-gunner', 'gizmos-present', 'switch-ammo', 'switch-no-stock', 'unload'],
      ce: ['hauler-reloads', 'gunner-reloads', 'top-up', 'forbidden-ammo', 'interrupted-reload', 'two-colonists', 'gunner-save-load', 'switch-ammo', 'switch-no-stock'],
    },
  },
  autoloader: {
    file: 'autoloader_scenario.mjs', kind: 'single',
    cases: {
      standalone: ['feeds', 'colonist-fills', 'diagonal', 'wrong-type', 'wrong-calibre', 'replace-full-same-type', 'power-loss', 'deconstruct', 'save-load-mid-cycle', 'gizmos', 'select-set', 'empty-command', 'reset-reload'],
      ce: ['feeds', 'colonist-fills', 'diagonal', 'wrong-type', 'replace-full-same-type', 'power-loss', 'deconstruct', 'save-load-mid-cycle'],
    },
  },
  crafting: {
    file: 'crafting_scenario.mjs', kind: 'single',
    cases: { standalone: ['bench-bill', 'standin-bill', 'trader'], ce: ['bench-bill', 'trader'] },
  },
  // The fabricator cases drive AMC's developer bridge, which only starts with -AmcDevBridge.
  fabricator: {
    file: 'fabricator_scenario.mjs', kind: 'single', extra: '-AmcDevBridge',
    cases: {
      standalone: ['cycle', 'recipe-list', 'standin-cycle', 'hauled-input', 'speed-module', 'module-trade', 'reload-cycle'],
      ce: ['cycle', 'recipe-list', 'hauled-input', 'speed-module', 'module-trade', 'reload-cycle'],
    },
  },
};

/** Names that stand for several areas. */
export const GROUPS = { 'ammo-loop': ['magazine', 'reload', 'autoloader', 'crafting', 'fabricator'] };

const tables = new Map();
/** The case table of a "table" script. Importing a scenario script does not run it (it runs only as the main script). */
export async function caseTable(key) {
  if (!tables.has(key)) tables.set(key, (await import(pathToFileURL(path.join(HERE, SCRIPTS[key].file)).href)).CASES);
  return tables.get(key);
}

const bare = (c) => c.split('@')[0];

/** Every case of a script for a mode: [{name, arg, area, ownGame, freshProcess}] (`arg` is what the script is given). */
export async function casesOf(key, mode) {
  const s = SCRIPTS[key];
  if (s.kind === 'single') return (s.cases[mode] || []).map((c) => ({ name: bare(c), arg: c, area: key }));
  const t = await caseTable(key);
  return Object.entries(t)
    .filter(([, c]) => (c.modes || Object.keys(MODES)).includes(mode))
    .map(([name, c]) => ({ name, arg: name, area: s.areas ? c.area : key, ownGame: !!c.ownGame, freshProcess: !!c.freshProcess }));
}

/** Every area with its script: {area: scriptKey}. */
export async function areas() {
  const out = {};
  for (const key of Object.keys(SCRIPTS)) {
    if (!SCRIPTS[key].areas) { out[key] = key; continue; }
    for (const c of Object.values(await caseTable(key))) if (c.area) out[c.area] = key;
  }
  return out;
}

/**
 * What to run for a mode: {scriptKey: [case]} from area names (an area, a group, or `all`) and explicit cases
 * (`<script>:<case>`, a "single" case optionally with `@<turret>`). Throws for an unknown name. A case that the mode
 * does not have is left out; `known` collects every name that matched in some mode, for the caller's own check.
 */
export async function select(mode, areaNames, caseNames, known = new Set()) {
  const byArea = await areas();
  const wanted = new Set();
  for (const a of areaNames) {
    if (a === 'all') Object.keys(byArea).forEach((x) => wanted.add(x));
    else if (GROUPS[a]) GROUPS[a].forEach((x) => wanted.add(x));
    else if (byArea[a]) wanted.add(a);
    else throw new Error(`unknown area ${a}; one of: all, ${Object.keys(GROUPS).join(', ')}, ${Object.keys(byArea).join(', ')}`);
  }
  const plan = {};
  const add = (key, c) => { if (!(plan[key] ||= []).some((x) => x.name === c.name)) plan[key].push(c); };
  for (const key of Object.keys(SCRIPTS)) {
    for (const c of await casesOf(key, mode)) if (wanted.has(c.area)) add(key, c);
  }
  for (const a of wanted) known.add(a);
  for (const spec of caseNames) {
    const i = spec.indexOf(':');
    const key = i > 0 ? spec.slice(0, i) : '';
    const arg = spec.slice(i + 1);
    if (!SCRIPTS[key]) throw new Error(`--case=${spec}: write <script>:<case>; scripts: ${Object.keys(SCRIPTS).join(', ')}`);
    const all = await casesOf(key, mode);
    const hit = all.find((c) => c.name === bare(arg));
    if (SCRIPTS[key].kind === 'single') {
      // A listed case keeps its listed turret unless one is given; an unlisted case is passed through as written.
      if (hit || arg.includes('@') || !Object.values(SCRIPTS[key].cases).flat().some((c) => bare(c) === bare(arg))) {
        add(key, { name: bare(arg), arg: arg.includes('@') || !hit ? arg : hit.arg, area: key });
        known.add(spec);
      }
    } else if (hit) { add(key, hit); known.add(spec); }
    else if (!(await caseTable(key))[arg]) throw new Error(`--case=${spec}: ${SCRIPTS[key].file} has no case ${arg}`);
  }
  return plan;
}
