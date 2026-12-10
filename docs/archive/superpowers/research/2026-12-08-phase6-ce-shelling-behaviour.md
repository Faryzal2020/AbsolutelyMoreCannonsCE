# Phase 6 Research: Combat Extended Cross-Map Shelling Behaviour (R-CE6)

Date: 2026-12-08  
Branch: `vanilla-wip`  
Authority note: Behavioural description from CE's defs, public member layout, and observed behaviour (no CE C# code copied or quoted). Live CE measurements in Task 2 override any reading discrepancy.

---

## 1. Ordering a Strike

- **Command ("Attack world tile"):** Shown on an active indirect turret (`Verb_ShootMortarCE`) whose currently loaded/selected projectile has `shellingProps` (range > 0).
- **World targeter:** Opens the world map and draws a world radius ring of `floor(shellingProps.range)` tiles centered on the turret map's tile.
- **Mouse text:** Shows `<distance> / <maxRange>`, `"beyond maximum range"` when `distance > floor(range)`, or `"invalid target"` when not a valid target.
- **Valid targets:**
  - Any `WorldObject` that currently has a generated/loaded `Map` (`MapParent` with `HasMap`), OR
  - A `Settlement`, `Site`, or `PeaceTalks` world object.
  - **Refused targets:** Empty tiles, caravans, the turret's own tile, destroyed objects, player-owned objects, or tiles on an unreachable/other planet layer (when `TraversalDistanceBetween` fails or exceeds range).
- **Target with a loaded map:**
  - If the target map currently has player pawns on it (a colonist/ally presence), the camera jumps to that map so the player picks a local cell open to the sky (not roofed). *(Note: CE's binocular/artillery marker requirement is off in Standalone mode per the design spec.)*
  - Otherwise (loaded map with no player pawns, or unloaded world object), the order is tile-level.
- **Non-hostile confirmation:** Targeting a world object belonging to a non-hostile faction prompts a confirmation dialog before committing the strike.
- **Multi-turret selection:** All currently selected player indirect turrets that are active, have a shell with `shellingProps` loaded, and are in range of the chosen tile take the `GlobalTargetInfo` order.
- **Forced-target lifecycle:** The world order behaves as a forced target — it repeats burst after burst until cancelled (local attack order, stop/clear forced target button, ammo exhausted without reload, or world target destroyed/gone).

---

## 2. Firing & World Flight

- **Local firing rules:** Turrets respect normal warm-up, burst shot count, magazine consumption, reload, manning, power, and unroofed checks (cannot fire from under any roof).
- **Local barrel aim & map edge:** The turret rotates toward the world direction from its home tile to the target tile (`worldGrid.GetTileCenter(dest) - worldGrid.GetTileCenter(src)` projected into local 2D direction, or matching compass bearing) and fires its shell toward the map edge in that direction.
- **World object spawn:** When the shell reaches the map edge (or leaves the firing verb for global flight), it is removed from the local map without local impact and spawns an `AMC_TravelingShell` world object on the world map at `startingTile` heading toward `destinationTile`.
- **Flight time:** `distanceInTiles = worldGrid.TraversalDistanceBetween(startingTile, destinationTile)`. Each tick (or tick interval `delta`), `distanceTraveled += tilesPerTick * delta`; arrival occurs when `distanceTraveled >= distanceInTiles`.
- **Save/load:** `TravelingShell` exposes `startingTile`, `destinationTile`, `distanceInTiles`, `tilesPerTick`, `distanceTraveled`, `globalTarget`, `globalSource`, `shellDef`, `equipmentDef`, `launcher`, `launchFaction`, and `targetCell`.

---

## 3. Arrival on a Loaded Map

- When `AMC_TravelingShell` reaches a `WorldObject` whose `Map` is loaded:
  - **Destination cell:**
    - If a specific local cell was ordered, that cell is targeted with lateral scatter derived from the weapon's `circularError`, scaling with `(tileDistance / shellingProps.range)`.
    - If tile-level (no chosen cell), a random unroofed/open-sky cell on the map is chosen, weighted toward the map centre (excluding thick-roofed/edge cells).
  - **Map-edge entry:** The shell spawns inside the target map near the entry edge along the world-to-world firing direction and flies overhead to the scattered landing cell (using Phase 5's `LaunchOverhead` / guided overhead flight).
  - **Impact:** From landing, normal Phase 5 impact runs: high-explosive blasts, `CompFragments`, altitude-fuse airburst (`CompAirburstFragments`), and nuclear detonation (`MapComponent_NuclearDetonationManager`) work unchanged.

---

## 4. Arrival with No Loaded Map (Unloaded Settlement / Site / PeaceTalks)

CE attaches `WorldObjectCompProperties_Health` and `WorldObjectCompProperties_Hostility` to `Settlement`, `Site`, and `PeaceTalks` (with `PeaceTalks` setting `destoyedInstantly = true`).

- **Starting health:** `100 × max(1, factionTechLevelInt) × healthModifier`, where `healthModifier` defaults to `1.0`.
  - `Ancients` and `AncientsHostile` factions carry `WorldObjectHealthExtension` with `techLevelNoImpact = true` and `healthModifier = 0.5` (effective max health = `50`).
  - `PeaceTalks` has `destroyedInstantly = true` (destroyed on the first shell).
- **Shell damage:** Each arriving shell removes:
  $$\text{damage} = \text{shellingProps.damage} \times 100 \times U(0.4, 1.5)$$
  *(For `Bullet_406mm2A3_indirect_Nuclear`, `damage = 25.0`, removing `1000..3750` HP — destroying any settlement in one hit.)*
- **Regeneration:** Unloaded damaged world objects regenerate health at CE's `HEALTH_HEALRATE_DAY = 0.15` (15% of max health per day, i.e. 60,000 ticks) when not destroyed.
- **UI:** Damaged unloaded objects show a health bar on the world map and an inspect string showing remaining health (`HP / MaxHP`).
- **Destruction (`health <= 0`):**
  - The world object is destroyed; for `Settlement`, a `DestroyedSettlement` is placed on the tile (matching vanilla settlement destruction).
  - Any active quests tied to that world object end/fail appropriately.
  - A letter/message notifies the player, and any turrets targeting that object clear their world order.
  - No loot is generated on unloaded destruction.
- **Remembered damage on later map generation:** Each hitting shell is recorded in `recentShells` on the health comp. If a map is later generated for that `WorldObject` (`PostMapGenerate`), remembered shells are applied to the generated map (craters/explosions/fires/pawn attrition) before clearing the list.

---

## 5. Goodwill & Retaliation Consequences

- **Goodwill penalty:** Each shell that lands on a faction's map or world object applies `-75` goodwill with that faction (`TryAffectGoodwillWith(faction, -75, ...)`).
- **Retaliation config (`ShellingResponseDef`):** CE assigns a preset per tech level (`Defs/Misc/ShellingResponseDefs/Advanced.xml` and `Primitive.xml`):

| Tech Level / Faction | Shelling Prob (Settlement / Site / Default) | Raid Prob (Settlement / Site / Default) | Raid MTB Days (Settlement / Site / Default) | Counter-Battery Shells (Points / Weight) |
|---|---|---|---|---|
| Undefined / Animal | 0 / 0 / 0 | 0 / 0 / 0 | — | — |
| Neolithic | 0 / 0 / 0 | 0.25 / 0.25 / 0.25 | 8 / 8 / 8 | — |
| Medieval | 0 / 0 / 0 | 0.25 / 0.25 / 0.25 | 4 / 4 / 4 | — |
| Industrial | 0.5 / 0.0 / 0.0 | 0.1 / 0.3 / 0.1 | 3 / 7 / 3 | 81mm HE (250 / 0.75), 81mm Incendiary (300 / 0.40) |
| Spacer | 0.5 / 0.05 / 0.0 | 0.4 / 0.75 / 0.1 | 2.5 / 5 / 3 | Same as Industrial |
| Ultra | 0.5 / 0.05 / 0.05 | 0.75 / 1.0 / 0.66 | 2 / 3 / 2 | + 105mm HE (1000 / 0.30), 105mm Inc (1200 / 0.20), Antigrain (7000 / 0.001) |
| Archotech | 0.5 / 0.05 / 0.05 | 0.75 / 1.0 / 0.66 | 2 / 3 / 2 | Same as Ultra, Antigrain weight 0.01 |
| Mechanoid | 0.5 / 0.05 / 0.05 | 0.75 / 1.0 / 0.66 | 2 / 3 / 2 | Incendiary/Thermal bolts (250 / 0.75, 750 / 0.40) |
| Ancients / AncientsHostile | `AbleToShellingResponse = false` | `AbleToRaidResponse = false` | — | None |

In Standalone mode (without CE), stand-in `AMC_ShellingResponseDef` defs reproduce CE's exact probabilities, point budgets, and weights, mapping counter-battery projectiles to vanilla Core mortar shells (`Bullet_Shell_HighExplosive`, `Bullet_Shell_Incendiary`, and `Bullet_Shell_AntigrainWarhead`).

- **Counter-battery shelling (`HostilitySheller` constants observed):**
  - `SHELLING_FACTOR = 3.5f`, `SHELLER_MIN_PROJECTILEPOINTS = 100`.
  - Cooldown between salvos: `300..1200` ticks (scaled by tech level, max multiplier 3); ticks between shots in a salvo: `30..240`; message cooldown: `5000` ticks; sheller expiry: `15000` ticks.
  - Only fires as retaliation after being shelled; factions never initiate cross-map shelling unprovoked.
  - Sends an announcement letter when counter-battery fire begins and launches `AMC_TravelingShell` objects back at the player's firing map tile.
- **Delayed raids (`HostilityRaider`):**
  - Schedules a retaliatory `IncidentDefOf.RaidEnemy` via `Find.Storyteller.incidentQueue` when a settlement/site retaliates, announced by a letter.
- **Weakened raids (`WorldStrengthTracker` / `FactionStrengthTracker`):**
  - Destroying a faction's settlement or site registers a temporary strength multiplier reduction on that faction so subsequent raids from that faction arrive weaker for a period.
