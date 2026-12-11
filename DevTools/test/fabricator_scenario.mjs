#!/usr/bin/env node
// AMC's Ammo Fabricator (AMC_AmmoFabricator, its CompAmmoCapacitor) crafts ammo from its capacitor, checked in-game
// against an already running game of either mode (Combat Extended or AMC Standalone) through RimTestHarness (port 18620)
// and AMC's own dev bridge (Shared/DevAgentBridge.cs, http://127.0.0.1:8765, started by every AMC payload).
//
//   node DevTools/test/fabricator_scenario.mjs --port=18620 --case=cycle
//
// Conventions as in reload_scenario.mjs (whose helpers this script imports): every case starts from a prepared range of
// the game's mode (ranges.mjs): `colony` for hauled-input (its hauler is the range's first; the other colonists are
// destroyed), `flat` for the others (its colonists drafted); the fabricator stands at WORK_SPOTS[0] (checked open, not
// searched for), belongs to the player and is powered (harness spawn_thing with power); "no errors" means no error
// logged after the setup. The bridge sees the loaded range's things as it saw a quicktest game's (the cases' flow is
// unchanged). Recipes, ingredients, batch sizes and work amounts are read from the fabricator's own
// recipe list (bridge /capacitor/recipes), so the same case runs in CE mode, where the fuel ingredient is FSX, and in
// Standalone mode, where it is Chemfuel. A bridge answer with ok:false, or a recipe the list lacks, is a failed check.
//   cycle          the fabricator, powered, holding the recipe's ingredients of MakeAmmo_20x138mm_AP plus a margin
//                  (bridge /capacitor/deposit), no Ammo_20x138mm_AP on the map; a one-shot ticket for 1 batch: within
//                  the recipe's work / 4 (workSpeedFactor) + 1000 ticks one stack of the batch count (100) of the ammo
//                  lies on the map and the ticket is gone; every ingredient's stored count fell by exactly its recipe
//                  count (rebate chance 0 at upgrade level 0, checked), no other material changed; the recipe has one
//                  fuel ingredient, Chemfuel in Standalone and FSX with CE; no errors.
//   recipe-list    the fabricator's recipe list holds every MakeAmmo_* RecipeDef AMC's package defines in this game:
//                  64 in Standalone (AMC's 56 and the 8 stand-in recipes), 56 with CE (whose own recipes make the list
//                  longer).
//   standin-cycle  (Standalone only) cycle for MakeAmmo_20x102mmNATO_AP (a stand-in recipe, 200 cartridges, Steel only:
//                  no fuel ingredient is required, and none may be FSX).
//   hauled-input   the fabricator with a Steel target of 75 and nothing stored, every other Steel item removed from the
//                  map, one stack of 75 Steel 6 cells east and 4 south of its cell and one colonist with Hauling
//                  priority 1 (the other colonists destroyed):
//                  within 6000 ticks the colonist was on AMC_Job_HaulToAmmoCapacitor, the capacitor holds 75 Steel, the
//                  stack is gone and no Steel was lost or created; no errors.
//   speed-module   the Processing Speed Mod (AMC_Module_ProcessingSpeed) crafts every caliber faster and lowers the
//                  storage. For a recipe inside the modules' default caliber range (MakeAmmo_20x138mm_AP) and one
//                  outside it (MakeAmmo_150mmKC36_HE): a one-shot ticket is worked for two equal spans of ticks, the
//                  first with no module, the second with the module installed (bridge /capacitor/module, direct): the
//                  second span adds more work than the first. Then, with the Steel target set to the whole storage:
//                  installing the module makes the maximum storage smaller and the targets fit it; ejecting it gives
//                  the first maximum back; no errors. The work of each span and the storage numbers are in the details.
//   module-trade   the fabricator's modules (CompAmmoCapacitor.AllModuleDefs) come from traders only: none of AMC's
//                  RecipeDefs has a module among its products (the same reading finds MakeAmmo_20x138mm_AP's product, so
//                  the products are readable); trader_stock of Orbital_Exotic over seeds 1-20 holds at least one module
//                  in total; every module has a tradeability that lets a trader sell it and the trader kind will trade
//                  it; no stock leaked; no errors. How many traders held which module, and the market values, are in
//                  the details.
// Prints one JSON line {case, turret, backend, pass, attempts, details} (turret: the fabricator def); exit 0 pass,
// 1 fail, 2 setup error. Setup errors are retried by standalone_fire.mjs's withRetries. Each case is exported (CASES)
// for a gate script.

import { pathToFileURL } from 'node:url';
import { SetupError, attachedRange, client, newErrors, logCursor, openArea, withRetries, workSpot } from './standalone_fire.mjs';
import { colonists, pawnOf, result, stacksOf, sum } from './reload_scenario.mjs';

const FABRICATOR = 'AMC_AmmoFabricator';
const AMC_PACKAGE = 'faryzal2020.amcce_copy';
const BRIDGE = 'http://127.0.0.1:8765';
// CompProperties_AmmoCapacitor.workSpeedFactor of AMC_AmmoFabricator: work per tick at upgrade level 0, no module.
const WORK_PER_TICK = 4;
const CYCLE_SLACK_TICKS = 1000;
const TICK_STEP = 250;
const DEPOSIT_MARGIN = 50;
const FUEL = { Standalone: 'Chemfuel', CE: 'FSX' };
const FUELS = new Set(Object.values(FUEL));
// MakeAmmo_* recipes AMC's package defines, per backend (Standalone adds the 8 stand-in recipes).
const EXPECTED_AMC_RECIPES = { Standalone: 64, CE: 56 };
const HAUL_TARGET = 75;
const HAUL_TICKS = 6000;
const HAUL_STEP = 100;
const HAUL_JOB = 'AMC_Job_HaulToAmmoCapacitor';
const SPEED_MODULE = 'AMC_Module_ProcessingSpeed';
// A recipe inside the modules' default caliber range (20 to 130 mm) and one outside it.
const MODULE_RECIPES = ['MakeAmmo_20x138mm_AP', 'MakeAmmo_150mmKC36_HE'];
const MODULE_WARMUP_TICKS = 10;
const MODULE_SPAN_TICKS = 60;
// A base-game trader kind whose stock takes the modules' trade tag (ExoticMisc), and the seeds its stock is made with.
const MODULE_TRADER = 'Orbital_Exotic';
const MODULE_TRADER_SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const TRADER_SELLS = new Set(['All', 'Sellable']);
// A recipe and its product, to show that the reading of products finds one.
const PRODUCT_PROBE = { recipe: 'MakeAmmo_20x138mm_AP', product: 'Ammo_20x138mm_AP' };

// One bridge request: the parsed answer ({ok, ...}). An unreachable bridge is a setup error.
async function bridge(path, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  let res;
  try {
    res = await fetch(`${BRIDGE}${path}${qs ? `?${qs}` : ''}`, { signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw new SetupError(`AMC dev bridge ${path}: not reachable (${e.message})`);
  }
  return JSON.parse(await res.text());
}

// The fabricator's state (bridge /capacitor) with materials as {def: stored}.
async function capacitor(id) {
  const c = await bridge('/capacitor', { id });
  if (!c.ok) throw new SetupError(`/capacitor: ${c.error}`);
  return { ...c, stored: Object.fromEntries(c.materials.map((m) => [m.def, m.stored])) };
}

// The fabricator's entry for `recipe` ({recipe, ammoDef, batchCount, workAmount, ingredients: [{def, count}]}) or null.
async function fabricatorRecipe(recipe) {
  const r = await bridge('/capacitor/recipes', { search: recipe, limit: 500 });
  return r.ok ? (r.recipes.find((x) => x.recipe === recipe) ?? null) : null;
}

// The range `range` of the game's mode with a powered player fabricator at WORK_SPOTS[0] (checked open). Returns
// {backend, fab, at, m (the manifest)}.
async function world(h, range = 'flat') {
  const m = await attachedRange(h, range);
  const backend = (await h.call('status')).backend;
  const at = await workSpot(h, m);
  const fab = await h.call('spawn_thing', { defName: FABRICATOR, x: at.x, z: at.z, faction: 'player', power: true });
  // The bridge names things by Thing.ThingID (def name and number), the harness by the number.
  const thingId = `${FABRICATOR}${fab.id}`;
  const c = await capacitor(thingId).catch(() => null);
  if (!c || c.id !== thingId) throw new SetupError(`the bridge does not see fabricator ${thingId}`);
  return { backend, fab: { ...fab, thingId }, at, m };
}

// `needsFuel`: the recipe must have a fuel ingredient (MakeAmmo_20x138mm_AP has; the stand-in AP recipe, like CE's, has
// none). Either way no ingredient may be the other mode's fuel.
async function craftCycle(port, caseName, recipeName, needsFuel) {
  const h = client(port);
  const { backend, fab } = await world(h);
  const recipe = await fabricatorRecipe(recipeName);
  if (!recipe) {
    const checks = { inRecipeList: false, made: false, materialsUsed: false, noErrors: true };
    return result(caseName, FABRICATOR, backend, checks, { recipe: recipeName });
  }
  const productBefore = await stacksOf(h, recipe.ammoDef);
  for (const ing of recipe.ingredients) {
    const d = await bridge('/capacitor/deposit', { id: fab.thingId, def: ing.def, count: ing.count + DEPOSIT_MARGIN });
    if (!d.ok || d.deposited !== ing.count + DEPOSIT_MARGIN) throw new SetupError(`deposit of ${ing.def}: ${JSON.stringify(d)}`);
  }
  const before = await capacitor(fab.thingId);
  const cursor = await logCursor(h);
  const ticket = await bridge('/capacitor/ticket', { id: fab.thingId, recipe: recipeName, continuous: false, count: 1 });
  const budget = Math.ceil(recipe.workAmount / WORK_PER_TICK) + CYCLE_SLACK_TICKS;
  let ticked = 0;
  let after = before;
  let made = [];
  let sawWork = false;
  while (ticket.ok && ticked < budget) {
    await h.tick(TICK_STEP);
    ticked += TICK_STEP;
    after = await capacitor(fab.thingId);
    if (after.tickets.some((t) => t.recipe === recipeName && t.workProgress > 0)) sawWork = true;
    made = await stacksOf(h, recipe.ammoDef);
    if (made.length && !after.tickets.length) break;
  }
  const errors = await newErrors(h, cursor);
  const used = Object.fromEntries(Object.keys(before.stored).map((d) => [d, before.stored[d] - after.stored[d]]));
  const expectedUse = Object.fromEntries(recipe.ingredients.map((i) => [i.def, i.count]));
  const fuel = recipe.ingredients.map((i) => i.def).filter((d) => FUELS.has(d));
  const checks = {
    inRecipeList: true,
    powered: before.isPoweredAndActive,
    noRebate: before.rebateChance === 0,
    noProductBefore: productBefore.length === 0,
    ticketAdded: ticket.ok === true,
    worked: sawWork,
    made: made.length === 1 && made[0].count === recipe.batchCount,
    ticketDone: after.tickets.length === 0,
    materialsUsed: Object.keys(used).every((d) => used[d] === (expectedUse[d] ?? 0)),
    fuelOfMode: fuel.every((f) => f === FUEL[backend]) && (!needsFuel || fuel.length === 1),
    noErrors: errors.length === 0,
  };
  return result(caseName, FABRICATOR, backend, checks, {
    recipe: recipeName, ammoDef: recipe.ammoDef, batchCount: recipe.batchCount, workAmount: recipe.workAmount,
    ingredients: recipe.ingredients, storedBefore: before.stored, storedAfter: after.stored, used, made, ticked, budget,
    ticket: ticket.ok ? undefined : ticket, errors: errors.slice(0, 5),
  });
}

export const cycle = ({ port }) => craftCycle(port, 'cycle', 'MakeAmmo_20x138mm_AP', true);

export async function standinCycle({ port }) {
  const backend = (await client(port).call('status')).backend;
  if (backend === 'CE') throw new SetupError('standin-cycle is a Standalone-only case (with CE the recipe is CE\'s own)');
  return craftCycle(port, 'standin-cycle', 'MakeAmmo_20x102mmNATO_AP', false);
}

export async function recipeList({ port }) {
  const h = client(port);
  const { backend } = await world(h);
  const cursor = await logCursor(h);
  const amc = (await h.call('defs', { type: 'RecipeDef', mod: AMC_PACKAGE, limit: 5000 })).defs
    .map((d) => d.defName).filter((n) => n.startsWith('MakeAmmo_'));
  const listed = await bridge('/capacitor/recipes', { limit: 500 });
  const names = new Set(listed.ok ? listed.recipes.map((r) => r.recipe) : []);
  // A list longer than one answer (CE's) is completed recipe by recipe.
  if (listed.ok && listed.totalMatching > listed.returned) {
    for (const n of amc) if (!names.has(n) && (await fabricatorRecipe(n))) names.add(n);
  }
  const missing = amc.filter((n) => !names.has(n));
  const errors = await newErrors(h, cursor);
  const checks = {
    listAnswered: listed.ok === true,
    amcRecipeCount: amc.length === EXPECTED_AMC_RECIPES[backend],
    allListed: amc.length > 0 && missing.length === 0,
    noErrors: errors.length === 0,
  };
  return result('recipe-list', FABRICATOR, backend, checks, {
    amcRecipes: amc.length, expected: EXPECTED_AMC_RECIPES[backend], fabricatorRecipes: listed.totalMatching,
    missing, errors: errors.slice(0, 5),
  });
}

export async function hauledInput({ port }) {
  const h = client(port);
  const { backend, fab, at, m } = await world(h, 'colony');
  for (const s of await stacksOf(h, 'Steel')) await h.call('destroy_thing', { id: s.id });
  const target = await bridge('/capacitor/target', { id: fab.thingId, def: 'Steel', target: HAUL_TARGET });
  if (!target.ok) throw new SetupError(`/capacitor/target: ${target.error}`);
  const [hauler] = await colonists(h, m, 1);
  // The Steel stack 6 cells east and 4 south of the fabricator's cell, checked open.
  const c = { x: at.x + 6, z: at.z - 4 };
  await openArea(h, c);
  const stack = await h.call('spawn_thing', { defName: 'Steel', x: c.x, z: c.z, count: HAUL_TARGET });
  if (stack.stackCount !== HAUL_TARGET) throw new SetupError(`Steel spawned as ${stack.stackCount}`);
  const before = await capacitor(fab.thingId);
  const steelBefore = sum(await stacksOf(h, 'Steel'));
  const cursor = await logCursor(h);
  const jobs = new Set();
  let ticked = 0;
  let after = before;
  while (ticked < HAUL_TICKS) {
    await h.tick(HAUL_STEP);
    ticked += HAUL_STEP;
    const job = (await pawnOf(h, hauler.id))?.curJob ?? null;
    if (job) jobs.add(job);
    after = await capacitor(fab.thingId);
    if (after.stored.Steel >= HAUL_TARGET) break;
  }
  const steelLeft = await stacksOf(h, 'Steel');
  const errors = await newErrors(h, cursor);
  const checks = {
    emptyBefore: before.stored.Steel === 0 && steelBefore === HAUL_TARGET,
    hauledByAmcJob: [...jobs].some((j) => j.includes(HAUL_JOB)),
    stored: after.stored.Steel === HAUL_TARGET,
    stackTaken: !steelLeft.some((s) => s.id === stack.id),
    conserved: after.stored.Steel + sum(steelLeft) === HAUL_TARGET,
    noErrors: errors.length === 0,
  };
  return result('hauled-input', FABRICATOR, backend, checks, {
    hauler: hauler.id, jobs: [...jobs], ticked, storedBefore: before.stored.Steel, storedAfter: after.stored.Steel,
    steelLeft, errors: errors.slice(0, 5),
  });
}

export async function reloadCycle({ port }) {
  const h = client(port);
  await world(h);
  // Warm both CompAmmoCapacitor static caches (AllAmmoRecipes & AllModuleDefs) before play-data reload.
  await bridge('/capacitor/recipes', { limit: 50 });
  await h.call('get_static', { type: 'AbsolutelyMoreCannons.CompAmmoCapacitor', member: 'AllModuleDefs' });

  await h.call('main_menu');
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try {
      const s = await h.call('status', {}, 5000);
      if (s.programState === 'Entry' && !s.anyLongEvent && s.playDataLoaded) break;
    } catch { /* scene switching */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  await h.call('reload_playdata', { timeout_s: 300 }, 330000);

  const cycleRes = await craftCycle(port, 'reload-cycle', 'MakeAmmo_20x138mm_AP', true);
  const listedRes = await recipeList({ port });
  const mergedChecks = {
    ...cycleRes.details.checks,
    reloadAmcRecipeCount: listedRes.details.checks.amcRecipeCount,
    reloadAllListed: listedRes.details.checks.allListed,
    reloadListNoErrors: listedRes.details.checks.noErrors,
  };
  return result('reload-cycle', FABRICATOR, cycleRes.backend, mergedChecks, {
    ...cycleRes.details,
    reloadRecipeList: listedRes.details,
  });
}

// One bridge /capacitor/module request; a refusal is a setup error.
async function moduleRequest(fab, params) {
  const r = await bridge('/capacitor/module', { id: fab.thingId, ...params });
  if (!r.ok) throw new SetupError(`/capacitor/module ${JSON.stringify(params)}: ${r.error}`);
  return r;
}

// The work a one-shot ticket of `recipeName` gains in two equal spans of ticks, the first with no module and the
// second with `moduleDef` installed; the ticket is then worked to its end and the module ejected.
async function workWithAndWithout(h, fab, recipeName, moduleDef) {
  const recipe = await fabricatorRecipe(recipeName);
  if (!recipe) return { recipe: recipeName, inRecipeList: false };
  for (const ing of recipe.ingredients) {
    const d = await bridge('/capacitor/deposit', { id: fab.thingId, def: ing.def, count: ing.count + DEPOSIT_MARGIN });
    if (!d.ok || d.deposited !== ing.count + DEPOSIT_MARGIN) throw new SetupError(`deposit of ${ing.def}: ${JSON.stringify(d)}`);
  }
  const ticket = await bridge('/capacitor/ticket', { id: fab.thingId, recipe: recipeName, continuous: false, count: 1 });
  if (!ticket.ok) throw new SetupError(`/capacitor/ticket ${recipeName}: ${JSON.stringify(ticket)}`);
  const progress = async () => (await capacitor(fab.thingId)).tickets.find((t) => t.recipe === recipeName)?.workProgress ?? null;
  // The spans start once the ticket is being worked, and both end well before the batch does.
  await h.tick(MODULE_WARMUP_TICKS);
  const p0 = await progress();
  if (!(p0 > 0)) throw new SetupError(`${recipeName}: no work after ${MODULE_WARMUP_TICKS} ticks (${p0})`);
  const span = Math.min(MODULE_SPAN_TICKS, Math.floor((recipe.workAmount - p0) / (WORK_PER_TICK * 6)));
  if (span < 5) throw new SetupError(`${recipeName}: work amount ${recipe.workAmount} is too small to measure`);
  await h.tick(span);
  const p1 = await progress();
  await moduleRequest(fab, { def: moduleDef, direct: true });
  const installed = (await capacitor(fab.thingId)).installedModule;
  await h.tick(span);
  const p2 = await progress();
  await moduleRequest(fab, { eject: true });
  for (let t = 0; t < Math.ceil(recipe.workAmount / WORK_PER_TICK) + CYCLE_SLACK_TICKS; t += TICK_STEP) {
    if (!(await capacitor(fab.thingId)).tickets.length) break;
    await h.tick(TICK_STEP);
  }
  return {
    recipe: recipeName, inRecipeList: true, span, installed, measured: p1 !== null && p2 !== null,
    workWithout: p1 - p0, workWith: p2 - p1, ticketDone: (await capacitor(fab.thingId)).tickets.length === 0,
  };
}

export async function speedModule({ port }) {
  const h = client(port);
  const { backend, fab } = await world(h);
  const cursor = await logCursor(h);
  const spans = [];
  for (const recipeName of MODULE_RECIPES) spans.push(await workWithAndWithout(h, fab, recipeName, SPEED_MODULE));

  // Storage: the Steel target takes all the room that is left, then the module is installed and ejected.
  const base = await capacitor(fab.thingId);
  const target = await bridge('/capacitor/target', { id: fab.thingId, def: 'Steel', target: base.maxTotalStorage });
  if (!target.ok) throw new SetupError(`/capacitor/target: ${target.error}`);
  const full = await capacitor(fab.thingId);
  await moduleRequest(fab, { def: SPEED_MODULE, direct: true });
  const withModule = await capacitor(fab.thingId);
  await moduleRequest(fab, { eject: true });
  const ejected = await capacitor(fab.thingId);
  const errors = await newErrors(h, cursor);
  const checks = {
    inRecipeList: spans.every((s) => s.inRecipeList),
    installedForSpan: spans.every((s) => s.installed === SPEED_MODULE),
    measured: spans.every((s) => s.measured && s.workWithout > 0),
    fasterEveryCaliber: spans.every((s) => s.workWith > s.workWithout),
    ticketsDone: spans.every((s) => s.ticketDone),
    noModuleBefore: base.installedModule === '',
    targetsFilledStorage: full.totalAllocatedStorage === base.maxTotalStorage,
    installed: withModule.installedModule === SPEED_MODULE,
    storageSmaller: withModule.maxTotalStorage < base.maxTotalStorage,
    targetsFit: withModule.totalAllocatedStorage <= withModule.maxTotalStorage,
    storageBackAfterEject: ejected.installedModule === '' && ejected.maxTotalStorage === base.maxTotalStorage,
    noErrors: errors.length === 0,
  };
  return result('speed-module', FABRICATOR, backend, checks, {
    module: SPEED_MODULE, spans,
    storage: {
      max: base.maxTotalStorage, maxWithModule: withModule.maxTotalStorage, maxAfterEject: ejected.maxTotalStorage,
      allocated: full.totalAllocatedStorage, allocatedWithModule: withModule.totalAllocatedStorage,
    },
    errors: errors.slice(0, 5),
  });
}

export async function moduleTrade({ port }) {
  const h = client(port);
  await attachedRange(h, 'flat');
  const backend = (await h.call('status')).backend;
  const cursor = await logCursor(h);
  const listed = await h.call('read_object', { root: 'static:AbsolutelyMoreCannons.CompAmmoCapacitor', path: 'AllModuleDefs', depth: 1 });
  const modules = (Array.isArray(listed.value) ? listed.value : [])
    .map((v) => (typeof v === 'string' ? v.replace(/^ThingDef:/, '') : v?.defName)).filter(Boolean); // a def reads as "ThingDef:<defName>"
  if (!modules.length) throw new SetupError(`no module defs read: ${JSON.stringify(listed).slice(0, 300)}`);

  // Products of AMC's recipes, as text (a product's def reads as "<DefClass>:<defName>"): a module's def name in one
  // means a recipe makes it.
  const names = (text, defName) => text.includes(`:${defName}"`);
  const recipes = (await h.call('defs', { type: 'RecipeDef', mod: AMC_PACKAGE, limit: 5000 })).defs.map((d) => d.defName);
  const products = {};
  for (const r of recipes) {
    products[r] = JSON.stringify((await h.call('def_dump', { defName: r, type: 'RecipeDef', depth: 3 })).tree.products ?? null);
  }
  const makers = recipes.filter((r) => modules.some((m) => names(products[r], m)));

  const stockedBy = Object.fromEntries(modules.map((m) => [m, 0])); // module -> traders (seeds) that held it
  let leaked = 0;
  for (const seed of MODULE_TRADER_SEEDS) {
    const s = await h.call('trader_stock', { traderKind: MODULE_TRADER, seed });
    leaked += s.leaked;
    for (const t of s.things) if (t.def in stockedBy) stockedBy[t.def] += 1;
  }
  const tradeability = {};
  const willTrade = {};
  const marketValue = {};
  for (const [i, m] of modules.entries()) {
    tradeability[m] = (await h.call('def_dump', { defName: m, type: 'ThingDef', depth: 1 })).tree.tradeability;
    marketValue[m] = (await h.call('read_object', { root: 'static:AbsolutelyMoreCannons.CompAmmoCapacitor', path: `AllModuleDefs[${i}].BaseMarketValue` })).value;
    willTrade[m] = (await h.call('trader_will_trade', { traderKind: MODULE_TRADER, defName: m })).willTrade;
  }
  const errors = await newErrors(h, cursor);
  const checks = {
    productsReadable: names(products[PRODUCT_PROBE.recipe] ?? '', PRODUCT_PROBE.product),
    noRecipeMakesAModule: makers.length === 0,
    traderStocksAModule: Object.values(stockedBy).some((n) => n > 0),
    sellable: modules.every((m) => TRADER_SELLS.has(tradeability[m])),
    willTrade: modules.every((m) => willTrade[m] === true),
    noLeak: leaked === 0,
    noErrors: errors.length === 0,
  };
  return result('module-trade', MODULE_TRADER, backend, checks, {
    modules, amcRecipes: recipes.length, makers, seeds: MODULE_TRADER_SEEDS.length, stockedBy, tradeability, willTrade,
    marketValue, leaked, errors: errors.slice(0, 5),
  });
}

export const CASES = {
  cycle,
  'recipe-list': recipeList,
  'standin-cycle': standinCycle,
  'hauled-input': hauledInput,
  'speed-module': speedModule,
  'module-trade': moduleTrade,
  'reload-cycle': reloadCycle,
};

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const port = Number(args.port || 18620);
  const caseName = args.case || 'cycle';
  const run = CASES[caseName];
  if (!run) {
    console.log(JSON.stringify({ case: caseName, backend: null, pass: false, details: { error: `unknown case; one of ${Object.keys(CASES).join(', ')}` } }));
    process.exit(2);
  }
  const { result: r, attempts, outcomes } = await withRetries(() => run({ port }));
  if (r.setupError) {
    let backend = null;
    try { backend = (await client(port).call('status', {}, 5000)).backend; } catch { /* no game */ }
    console.log(JSON.stringify({ case: caseName, backend, pass: false, attempts, attemptOutcomes: outcomes, details: { setupError: r.setupError } }));
    process.exit(2);
  }
  console.log(JSON.stringify({ ...r, attempts, attemptOutcomes: outcomes }));
  process.exit(r.pass ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
