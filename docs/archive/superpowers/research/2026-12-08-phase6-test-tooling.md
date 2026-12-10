# Phase 6 Research: Test Tooling & Cross-Platform Gate Requirements (R-TEST6)

Date: 2026-12-08  
Branch: `vanilla-wip`

---

## 1. Current State of `RimTestHarness`

`RimTestHarness` (`main` at `77d1fca`) currently provides map-level commands (`spawn_thing`, `spawn_pawn`, `turret_order_attack`, `turret_ammo`, `launch_projectile`, `tick_sample`, `query_things`, `read_object`, `set_member`, `def_dump`, `fault_inject`, etc.). It has **no world-map shelling commands** yet:
- Cannot list/filter world objects or pick an off-map `Settlement` / `Site` within range.
- Cannot invoke CE's `TryOrderAttackWorldTile` or Standalone's world-shelling order directly.
- Cannot inspect `TravelingShell` / `AMC_TravelingShell` world objects, settlement health (`HealthComp` / `WorldObjectHealthComp`), faction goodwill, `Storyteller.incidentQueue`, or `WorldStrengthTracker`.
- Cannot generate a map for an unloaded `Settlement` / `Site` (`GetOrGenerateMapUtility.GetOrGenerateMap`) to verify remembered shell damage or loaded-map arrival.

---

## 2. Harness Commands Needed for Phase 6 (`WorldCommands.cs`)

Register in `RimTestHarness` (`Source/RimTestHarness/WorldCommands.cs`):
1. `world_objects` — list world objects (`defName`, `id`, `tileId`, `layerId`, `faction`, `hasMap`, `mapId`, `distanceFromMap` relative to a source map, `health`, `maxHealth`).
2. `world_spawn_settlement` — spawn or locate an NPC `Settlement` (by faction defName and tile distance range `minTiles..maxTiles` from player home tile) so tests are deterministic and never depend on random world generation placing a target inside range.
3. `world_order_shelling` — order a turret (`id`) to shell a world target (`worldObjectId` or `tileId`, optional local `x`/`z` cell on loaded map) via CE's `Building_TurretGunCE.TryOrderAttackWorldTile` or Standalone's equivalent; also supports `clear: true`.
4. `world_traveling_shells` — list active `TravelingShell` / `AMC_TravelingShell` world objects (`id`, `startingTile`, `destinationTile`, `distanceInTiles`, `distanceTraveled`, `tilesPerTick`, `shellDef`, `targetId`).
5. `world_object_health` — read or set health/remembered shells on a world object (`health`, `maxHealth`, `destroyed`, `recentShellsCount`, `inspectString`).
6. `world_generate_map` — trigger map generation for an unloaded `MapParent` (`GetOrGenerateMapUtility.GetOrGenerateMap`) and return `mapId` and initial damage/fires/craters.
7. `faction_goodwill` — read or set a faction's goodwill with `Faction.OfPlayer` (`goodwill`, `relationKind`).
8. `queued_incidents` — list `Find.Storyteller.incidentQueue` entries (`defName`, `fireTick`, `faction`, `points`) so delayed raids can be verified without waiting multiple in-game days.
9. `world_retaliation_state` — read a world object's hostility/retaliation state (sheller active/cooldown/shots, raider scheduled) and `FactionStrengthTracker` multiplier.

---

## 3. Windows + Cross-Platform Fixes Discovered on 2026-12-08

1. **`DevTools/dualmode/ranges.mjs` cross-drive `EXDEV`:** On Windows when `os.tmpdir()` is on `C:\` and the RimWorld install is on `E:\`, `fs.renameSync(out, st.dir)` throws `EXDEV`. Fix by creating temp work dirs inside `DevTools/dualmode/.ranges/_tmp` (same drive) or copying & removing on `EXDEV`.
2. **Cross-platform gate (`run_phase6.mjs`):** `run_phase5.sh` hardcodes `GAME_EXE="$RW/RimWorld.app/Contents/MacOS/RimWorld"` and `pgrep`, which fails on Windows. Phase 6 needs a Node gate `DevTools/dualmode/run_phase6.mjs` (plus a thin `run_phase6.sh` wrapper) that works on both Windows (`RimWorldWin64.exe` / `tasklist` or `runner.js`) and macOS, keeping every check from `run_phase5.sh` plus the Phase 6 shelling scenarios.

---

## 4. Test Design Standard (2026-12-07 Owner Direction)

- Automated cases test **function and zero errors** in small, fast runs (e.g., 1–5 shells or trials), plus exact/deterministic checks (def values, flight ticks = `ceil(dist / tilesPerTick)`, goodwill `-75`, settlement HP math, save/load preservation).
- Never add statistical pass/fail bands on random damage rolls (`0.4..1.5`) or random retaliation probabilities — measure CE once in `docs/parity/phase6-shelling.md` and keep gate checks functional (`damage > 0`, destruction at `0 HP`, letter received, raid queued when forced/triggered).
