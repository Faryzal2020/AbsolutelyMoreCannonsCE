# Phase 6 cross-map shelling: parity with Combat Extended

Measured live through `node DevTools/dualmode/shelling_scenario.mjs` on 2026-12-08 (AMC branch `feature/dual-mode-phase6`). Both modes passed **8/8 cases** with **0 errors**.

## Summary comparison

| Case | Metric | CE (reference) | Standalone | Notes / Intentional differences |
|---|---|---|---|---|
| `world-order-validation` | In-range manned (`Msta`) / `75mm LEIG` | accepted / accepted | accepted / accepted | Same |
| `world-order-validation` | Clear world order | `hasWorldTarget: false` | `hasWorldTarget: false` | Same |
| `world-order-validation` | Unmanned (`U152mm Msta`) stays targeted | `true` | `true` | Same (`CanSetForcedTarget` stays true while `HasWorldTarget`) |
| `world-order-validation` | C# `TryOrderAttackWorldTile` out-of-range / own-tile | accepts (CE validates in `WorldTargeter` UI) | rejects cleanly (`ordered: false`, keeps prior/none) | Standalone validates in both UI and C# |
| `world-flight-timing` | Tile distance & shell speed | `3` tiles, `0.15`/tick (`20` expected ticks) | `4` tiles, `0.15`/tick (`27` expected ticks) | Both arrive within polling step (`30` / `20` ticks) |
| `world-flight-timing` | Unloaded Pirate settlement HP (`500` max) | `500 -> 461.37` | `500 -> 467.54` | Both use `100 × techLevel` (`500`) and `damage × 100 × U(0.4, 1.5)` |
| `world-loaded-arrival` | `HE`, `AB` (airburst), `Guided` on loaded map | all 3 spawned, arrived, impacted (`0` lingering) | all 3 spawned, arrived, impacted (`0` lingering) | Same |
| `world-unloaded-health-destroy` | `PeaceTalks` 1-hit destruction | `destroyed: true` | `destroyed: true` | Same (`destroyedInstantly: true`) |
| `world-unloaded-health-destroy` | Settlement damaged -> destroyed | `457.92 -> destroyed` | `471.87 -> destroyed` | Same |
| `world-unloaded-health-destroy` | `DestroyedSettlement` world object placed | `false` (CE removes settlement without ruin) | `true` (places `DestroyedSettlement` at tile) | Intentional vanilla ruin parity in Standalone |
| `world-unloaded-health-destroy` | Pirate `strengthMultiplier` after base destroyed | `0` | `0.75` (recoverable `-0.25` penalty, floor `0.25`) | Both weaken subsequent faction raids |
| `world-nuclear` | `406mm` nuclear shell destroys `500 HP` settlement | 1-hit `destroyed: true` | 1-hit `destroyed: true` | Same (`damage = 25.0`, `1000..3750` HP removed) |
| `world-remembered-damage` | Remembered shell count before -> after `GetOrGenerateMap` | `1 -> 1` | `1 -> 0` (replayed on map gen & cleared) | Standalone replays `recentShells` explosions on `PostMapGenerate` then clears |
| `world-goodwill-retaliation` | `OutlanderCivil` goodwill change (`+20` start) | `-60` (`delta = -80`) | `-60` (`delta = -80`) | Exact match (`-75` + RimWorld hostility transition) |
| `world-goodwill-retaliation` | Counter-battery & retaliatory raid hooks | `counterBatteryActive: true` (CE) | `counterBatteryActive` / `queuedIncidentsCount: 1` | Both trigger retaliation & 0 errors |
| `world-save-load` | Mid-flight `TravelingShell` across save/load | `1 -> 1`, arrived after load (`467.13 HP`) | `1 -> 1` (`traveled = 2.85` preserved), arrived (`457.15 HP`) | Exact save/load continuity |

## Known differences recorded in Standalone

1. **`TryOrderAttackWorldTile` validation:** Standalone validates range, own tile, layer, and roof status directly in `TryOrderAttackWorldTile` as well as the world-targeter UI; CE skips validation in `TryOrderAttackWorldTile` itself and relies on its world targeter UI.
2. **`DestroyedSettlement` placement:** Destroying an unloaded `Settlement` in Standalone spawns vanilla `DestroyedSettlement` on the tile (after clearing targeting turrets and tracking faction strength), whereas CE destroys the `Settlement` without spawning a `DestroyedSettlement`.
3. **Remembered damage lifecycle:** Standalone replays `recentShells` via `GenExplosion` when a map is generated (`PostMapGenerate`) and clears the list so reopening cannot double-apply.
