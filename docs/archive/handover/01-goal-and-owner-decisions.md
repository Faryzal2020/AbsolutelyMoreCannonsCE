# 01. The goal and the owner's decisions

The owner is the mod's author. They are not a programmer of this code base's C#; they read plans and outcomes, test
in the game themself, and decide. Write to them in plain words.

## The goal

One AMC package that works with Combat Extended and without it, so that it can replace the old non-CE AMC on its
Steam item. The CE version is the single source of truth: the same XML, the same numbers, the same features. Without
CE, AMC supplies its own implementation ("Standalone mode"). The owner's framing: this is the CE version made
compatible with vanilla, not a vanilla mod with a CE patch.

## Hard requirements

- AMC detects CE by itself. No user setting.
- CE active but loaded after AMC: AMC loads nothing and reports one clear error.
- Harmony is the only declared dependency.
- One XML def set. No per-mode copies of turret, ammo or projectile defs. Stats are identical in both modes.
- CE mode is unchanged, except for the changes the owner approved (listed below).
- Cross-map shelling must exist without CE, complete in one phase, and play like CE's on the surface.
- Automated tests run through RimTestHarness. You may fix and extend the harness.

## Out of scope

- Old saves (RimWorld 1.5 and 1.6, the old AMC, the published CE version for 1.5). New 1.7 saves only.
- Switching one save between CE mode and Standalone mode.
- Separate vanilla balancing. Standalone uses CE's numbers through a few global constants.
- RimWorld 1.6: low priority, checked after release.
- Anything from the old non-CE AMC. Its folder will be overwritten wholesale.

## Never

- Never copy CE's code. CE is under a Creative Commons 4.0 licence. Write Standalone code fresh from observed
  behaviour. Stand-in **defs** do reproduce CE's values; the owner will notify the CE developers and credit CE.
- Never impersonate CE. Without CE no type may exist in a `CombatExtended` namespace.
- No CE textures.
- A half-built Standalone mode never reaches players.

## Decisions the owner has made (by date)

- **2026-12-04.** XML strategy: translate on load (XML stays in CE's vocabulary and is rewritten to AMC's own classes
  only without CE). Single mod; the modular release split was scrapped. `packageId` stays
  `Faryzal2020.AMCCE_copy` during development and becomes `Faryzal2020.AMC` only at release, because changing it
  earlier breaks the owner's load orders.
- **2026-12-04.** Problems that do not block the phase in hand go into `docs/TODO.md` and are looked at after all
  phases. Placeholder textures are copies of the game's red X at their final file name
  ([02-working-rules.md](02-working-rules.md)).
- **2026-12-05.** The FCS's range bonus is removed in both modes and replaced by a shorter pause between bursts.
  Scattered sparks were fixed in both modes. The targeting HUD and CE's "Targeted area" command are not part of the
  no-CE mode.
- **2026-12-06.** Preserve ammo keeps 3 cells without CE (TODO 57). The barrel's "Burst: n" overriding the fire mode is
  fine (TODO 64). An interrupted aim starts again from scratch (TODO 65). FCS bonus stays 10% and 25%. A forced
  target wins over continuous firing in both modes (TODO 82). Autoloader power pause: without CE a "Reset reload"
  command (TODO 40). CE's suppression error: do nothing for now (TODO 35). The developer bridge: low priority while
  the tests need it (TODO 22; still owed before any publication).
- **2026-12-06.** Phase 5's eleven plan questions were approved with their default answers. The ones that matter
  later: light, weather and lead move no shot (as CE); the spread reduction acts with CE too (a change to the CE
  build); three rounds that dealt no damage with CE had their defs fixed; vanilla's blast falloff is kept; a
  proximity shell that meets no hostile is a dud, as with CE.
- **2026-12-07.** The test standard ([02-working-rules.md](02-working-rules.md), "Tests"). This overrides any
  statistical pass or fail rule in older plans.
- **2026-12-08.** Work continues on `vanilla-wip`; `testing` is reserved for the stable working build.
- **2026-12-08.** Phase 5 open questions O1–O16 resolved by applying all recommendations: O1 (stale traverse state across loads/sessions), O2a (CE spray discipline target write-back), O2b (cleared ground-cell order with Prioritize Closest in both modes), O3 (Bomb cook-off chance before Blunt in both modes), O9 (symmetric gun-shield hull cover without CE), O12 (refuse forced thick-roof orders without CE), and O13/TODO 134 (no hauling/reloading cooking-off ammo without CE). Kept caveats and CE-mode issues are recorded in [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md).

## Changes to CE mode the owner approved

Seven so far: the FCS range bonus replaced (phase 4), scattered sparks fixed (phase 4), a forced target wins over
continuous firing (phase 4), the spread reduction acting on shots (phase 5), traverse state cleared per game & verified by turret identity (O1), CE spray-discipline write-back gated to continuous firing with no forced target & cleared ground orders dropped (O2), and Bomb cook-off chance checked before Blunt (O3). Any other change to the CE build needs
the owner's yes first, and a new pinned hash ([03-architecture.md](03-architecture.md)).
