#!/usr/bin/env node
// AMC's Ammo Fabricator (AMC_AmmoFabricator, its CompAmmoCapacitor) crafts ammo from its capacitor, checked in-game
// against an already running game of either mode (Combat Extended or AMC Standalone) through RimTestHarness (port 18620)
// and AMC's own dev bridge (Shared/DevAgentBridge.cs, http://127.0.0.1:8765, started by every AMC payload).
//
//   node DevTools/dualmode/fabricator_scenario.mjs --port=18620 --case=cycle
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

export const CASES = {
  cycle,
  'recipe-list': recipeList,
  'standin-cycle': standinCycle,
  'hauled-input': hauledInput,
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
