#!/usr/bin/env node
// Colonists craft AMC ammo at a bench and traders stock it, checked in-game through RimTestHarness against an already
// running game of either mode (Combat Extended or AMC Standalone): the same cases describe CE's behaviour and the
// Standalone setup pass's (Standalone/Setup/AmmoSetup.cs).
//
//   node DevTools/dualmode/crafting_scenario.mjs --port=18620 --case=bench-bill
//
// Conventions as in reload_scenario.mjs (whose helpers this script imports): a crafting case starts from the prepared
// range `colony` of the game's mode, trader from `flat` (ranges.mjs); buildings belong to the player and are powered;
// "no errors" means no error logged after the setup.
// A crafting case finishes all research (debug action "Actions\Finish All Research", which covers the recipes'
// CE_AdvancedAmmo), turns on the game's own fast-crafting debug setting (DebugSettings.fastCrafting: work goes 30 times
// faster), spawns the bench at the range's `bench` cell (its area checked open), sets the first range colonist that
// accepts Smithing priority 1 (haulers first, then gunners) to work with Crafting skill 10 (debug action
// "Actions\Set Skill...\Crafting\10"; the other colonists are destroyed, so it is the only one that can work, as the spawned
// crafter that replaced the quicktest's colonists was), and puts 300 of each ingredient on the cells of the range's
// `stacks` area, row by row from its south-west cell (each checked open): the ingredient defs are read from
// the recipe with def_dump (the first allowed def of each ingredient filter), so the same case runs in CE mode, where the
// fuel ingredient is FSX, and in Standalone mode, where it is Chemfuel. Recipe ingredient counts are private fields
// def_dump cannot read; 300 covers every recipe these cases use (at most 168 of one def).
//   bench-bill    TableMachining offers MakeAmmo_20x138mm_AP (bench_recipes); a bill for it (add_bill) is worked on (bills:
//                 working) and within 30000 ticks a stack of Ammo_20x138mm_AP holding the recipe's product count (100)
//                 lies on the map; no errors.
//   standin-bill  the same for MakeAmmo_20x102mmNATO_AP (one of the eight stand-in recipes, 200 cartridges) on CNCmachine.
//                 Standalone only: with Combat Extended this recipe is made at CE's own ammo bench.
//   trader        trader_stock of Orbital_CombatSupplier over seeds 1-5 holds at least one AMC ammo def in total (an
//                 Ammo_* ThingDef AMC defines in this game, its stand-ins included); every AMC ammo def stocked has a
//                 tradeability that lets a trader sell it (All or Sellable) and the trader kind will trade it
//                 (trader_will_trade); no stock leaked; no errors.
// Prints one JSON line {case, turret, backend, pass, attempts, details} (turret: the bench or trader kind); exit 0
// pass, 1 fail, 2 setup error. Setup errors are retried by standalone_fire.mjs's withRetries. Each case is exported
// (CASES) for a gate script.

import { pathToFileURL } from 'node:url';
import { SetupError, attachedRange, client, dropColonists, newErrors, logCursor, openArea, unpark, withRetries } from './standalone_fire.mjs';
import { defOf, result, stacksOf } from './reload_scenario.mjs';

const AMC_PACKAGE = 'faryzal2020.amcce_copy';
const INGREDIENT_STOCK = 300;
const CRAFT_TICKS = 30000;
const TICK_STEP = 500;
const TRADER = 'Orbital_CombatSupplier';
const SEEDS = [1, 2, 3, 4, 5];

// The recipe's ingredients (first allowed def of each filter) and its product: {ingredients: [defName], product, count}.
async function recipeOf(h, recipe) {
  const tree = (await h.call('def_dump', { defName: recipe, type: 'RecipeDef', depth: 4 })).tree;
  const ingredients = (tree.ingredients ?? []).map((i) => i.filter?.allowed?.[0]).filter(Boolean);
  const p = tree.products?.[0];
  if (!ingredients.length || !p) throw new SetupError(`${recipe}: no ingredients or product in its dump`);
  return { ingredients, product: defOf(p.thingDef), count: p.count };
}

// The crafter: the first colony range colonist (haulers, then gunners) that accepts Smithing priority 1, undrafted, with
// Crafting 10; the others are destroyed (dropColonists), so it is the only colonist that can work. None accepting is a
// setup error.
async function crafter(h, m) {
  for (const id of [...(m.haulers ?? []), ...(m.gunners ?? []).map((g) => g.id)]) {
    try {
      await h.call('work_priority', { pawnId: id, workType: 'Smithing', priority: 1 });
    } catch {
      continue; // Smithing disabled by the backstory: the next colonist.
    }
    await dropColonists(h, m, [id]);
    await unpark(h, [id]);
    await h.call('debug_action', { path: 'Actions\\Set Skill...\\Crafting\\10', pawnId: id });
    return { id };
  }
  throw new SetupError(`no colonist of the ${m.name} range accepts Smithing`);
}

// The cells of the colony range's `stacks` area, row by row from its south-west cell.
const stackCells = (m) => Array.from({ length: (m.stacksSize ?? 0) ** 2 }, (_, i) => ({ x: m.cells.stacks.x + (i % m.stacksSize), z: m.cells.stacks.z + Math.floor(i / m.stacksSize) }));

// `total` of `def` in stacks on the cells of `cells` from index `from` on (each checked open); returns the next index.
async function stock(h, def, total, cells, from) {
  let left = total;
  let i = from;
  while (left > 0) {
    const c = cells[i++];
    if (!c) throw new SetupError(`the stacks area is full before ${def} is stocked`);
    await openArea(h, c);
    const s = await h.call('spawn_thing', { defName: def, x: c.x, z: c.z, count: left });
    if (!s.stackCount) throw new SetupError(`${def} did not spawn: ${JSON.stringify(s)}`);
    left -= s.stackCount;
  }
  return i;
}

async function craft(port, caseName, bench, recipe) {
  const h = client(port);
  const m = await attachedRange(h, 'colony');
  const status = await h.call('status');
  await h.call('debug_action', { path: 'Actions\\Finish All Research' });
  await h.call('set_debug', { field: 'fastCrafting', value: true });
  try {
    const c = m.cells.bench;
    await openArea(h, c, 4);
    const b = await h.call('spawn_thing', { defName: bench, x: c.x, z: c.z, faction: 'player', power: true });
    const offered = (await h.call('bench_recipes', { id: b.id })).recipes;
    if (!offered.includes(recipe)) {
      // Nothing to craft: the bench does not offer the recipe (it may not even exist in this mode).
      const checks = { offered: false, working: false, made: false, noErrors: true };
      return result(caseName, bench, status.backend, checks, { recipe, offered });
    }
    const r = await recipeOf(h, recipe);
    const cells = stackCells(m);
    let next = 0;
    for (const def of r.ingredients) next = await stock(h, def, INGREDIENT_STOCK, cells, next);
    const pawn = await crafter(h, m);
    const before = (await stacksOf(h, r.product)).length;
    const cursor = await logCursor(h);
    await h.call('add_bill', { id: b.id, recipe, count: 1 });
    let working = false;
    let made = null;
    let ticked = 0;
    while (ticked < CRAFT_TICKS && !made) {
      await h.tick(TICK_STEP);
      ticked += TICK_STEP;
      const bills = (await h.call('bills', { id: b.id })).bills;
      if (bills.some((x) => x.recipe === recipe && x.working)) working = true;
      made = (await stacksOf(h, r.product)).find((s) => s.count === r.count) ?? null;
    }
    const errors = await newErrors(h, cursor);
    const checks = { offered: true, working, made: !!made && before === 0, noErrors: errors.length === 0 };
    return result(caseName, bench, status.backend, checks, {
      recipe, ingredients: r.ingredients, product: r.product, productCount: r.count, pawn: pawn.id, ticked, made,
      productStacksBefore: before, errors: errors.slice(0, 5),
    });
  } finally {
    await h.call('set_debug', { field: 'fastCrafting', value: false }).catch(() => {});
  }
}

export const benchBill = ({ port }) => craft(port, 'bench-bill', 'TableMachining', 'MakeAmmo_20x138mm_AP');
export const standinBill = ({ port }) => craft(port, 'standin-bill', 'CNCmachine', 'MakeAmmo_20x102mmNATO_AP');

const TRADER_SELLS = new Set(['All', 'Sellable']);

export async function trader({ port }) {
  const h = client(port);
  await attachedRange(h, 'flat');
  const status = await h.call('status');
  const amcThingDefs = (await h.call('defs', { type: 'ThingDef', mod: AMC_PACKAGE, limit: 5000 })).defs.map((d) => d.defName);
  const amcAmmo = new Set(amcThingDefs.filter((n) => n.startsWith('Ammo_')));
  if (!amcAmmo.size) throw new SetupError('no AMC ammo defs listed');
  const cursor = await logCursor(h);
  const stocked = new Map(); // def -> total count over the seeds
  let leaked = 0;
  for (const seed of SEEDS) {
    const s = await h.call('trader_stock', { traderKind: TRADER, seed });
    leaked += s.leaked;
    for (const t of s.things) if (amcAmmo.has(t.def)) stocked.set(t.def, (stocked.get(t.def) ?? 0) + t.count);
  }
  const tradeability = {};
  const willTrade = {};
  for (const def of stocked.keys()) {
    tradeability[def] = (await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 1 })).tree.tradeability;
    willTrade[def] = (await h.call('trader_will_trade', { traderKind: TRADER, defName: def })).willTrade;
  }
  const errors = await newErrors(h, cursor);
  const checks = {
    stocksAmcAmmo: stocked.size > 0,
    sellable: Object.values(tradeability).every((t) => TRADER_SELLS.has(t)),
    willTrade: Object.values(willTrade).every(Boolean),
    noLeak: leaked === 0,
    noErrors: errors.length === 0,
  };
  return result('trader', TRADER, status.backend, checks, {
    seeds: SEEDS, stocked: Object.fromEntries(stocked), tradeability, willTrade, leaked, errors: errors.slice(0, 5),
  });
}

export const CASES = { 'bench-bill': benchBill, 'standin-bill': standinBill, trader };

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }));
  const port = Number(args.port || 18620);
  const caseName = args.case || 'bench-bill';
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
