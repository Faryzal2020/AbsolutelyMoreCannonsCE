# 07. Remaining work

Do not start any of this until the owner asks. Each phase gets its own research, plan and owner review first
([09-process.md](09-process.md)).

## Phase 6: cross-map shelling

The owner's requirement: it ships complete in one phase and plays like CE's on the surface, with AMC's own code. The
design spells out the behaviour under "Cross-map shelling" in
`docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. In short:

- **Ordering.** An indirect turret whose loaded shell has `shellingProps` shows an "Attack world tile" command. It
  opens the world map with a range ring. Valid targets: a world object with a loaded map, or a settlement, site or
  peace-talks object. On a loaded map with player pawns the player picks a cell open to the sky.
- **Firing and flight.** Normal warm-up, burst, ammo and manning rules. The shell leaves the map and becomes a
  travelling world object. Flight time is tile distance divided by `tilesPerTick`.
- **Arrival on a loaded map.** The shell comes in from the map edge and lands with scatter from `circularError`.
  From there it is a normal impact, so airburst, fragments and the nuclear shell work unchanged.
- **Arrival with no loaded map.** Settlements and sites have health (100 × tech level). Each shell removes
  `shellingProps.damage` × 100 × a random factor. At zero the object is destroyed. Damage is remembered and applied
  if a map is generated later.
- **Consequences.** Goodwill loss per shell, retaliation by tech level (counter-battery fire and delayed raids),
  weaker raids after a destroyed settlement. Factions never shell first.

What phase 5 left ready is listed at the end of [03-architecture.md](03-architecture.md).

Things to settle in phase 6's research, from what earlier phases learned:

- Measure CE first, in CE mode, and write the numbers down before building. Research documents describe CE's
  behaviour in words; they never quote its code.
- Stand-in defs for CE's response and retaliation defs reproduce CE's current values (the owner's decision).
- World objects, travelling shells and settlement health must save and load. The game's random state is not saved.
- The test base has no world-map tooling yet. Expect harness work: commands to order a strike, to read a travelling
  shell, to read a settlement's health. Tests stay small and functional
  ([02-working-rules.md](02-working-rules.md)).
- A phase 6 gate that keeps every check of `run_phase5.sh`.

## Phase 7: remainder and release

From the design's phase list:

- CIWS: simplified interception of hostile overhead shells and incoming drop pods for the two rotary close-in guns
  (TODO 56).
- A check on RimWorld 1.6 (low priority; the owner said after release).
- Rename `packageId` to `Faryzal2020.AMC`.
- Flip `About.xml`: Harmony becomes the only dependency.
- Remove the `-AmcStandalone` switch, so that no CE means Standalone mode.
- README, About and wiki text. The owner credits CE on the Workshop page.

Release blockers and their archived outcomes (see `docs/archive/TODO-done.md` and `docs/archive/TODO-settled.md`):

- TODO 22: the developer bridge (`Shared/DevAgentBridge.cs`) opened a local control port for every player. Closed:
  it now starts only with `-AmcDevBridge`.
- TODO 36: a Dev Mode debug action ships in the Standalone build. Settled: kept (Dev Mode only).
- TODO 13: a sample configuration file of the turret editor held a machine path with an account name. Closed: the
  path is now a placeholder.
- 17 placeholder textures are still red X's for the owner to draw (`DevTools/placeholders/placeholders.txt`).

Also for release, from earlier outcomes: three checks only the owner can do (the Windows build script, the refusal
dialog in a windowed game, AMC listed under the game's mod settings). They are in phase 1's Outcome.

## After all phases: the parked list

The owner said parked problems are investigated after all phases. `docs/TODO.md` lists the pending ones; completed
entries are in `docs/archive/TODO-done.md` and owner-settled entries are in `docs/archive/TODO-settled.md`. The
pending list is grouped by tests and the phase 1 gate; possible mod bugs; loader and build; harness; other.
Suggested order when that time comes (a suggestion, not the owner's):

1. Anything a player would meet: the "Possible mod bugs" group.
2. The flaky gun-shield checks (TODO 1, 2, 4), so that both gates lose their tolerance.
3. Test tooling (TODO 142) and harness polish (TODO 86).

## Answers that may add work

The open questions in [08-open-questions.md](08-open-questions.md) can each turn into a small task. Several change
the CE build and so need a new pinned hash and the owner's yes.
