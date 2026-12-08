# Phase 6 Research: RimWorld 1.7 Vanilla World-Map Hooks & Traps (R-VAN6)

Date: 2026-12-08  
Branch: `vanilla-wip`  
Verified against: RimWorld `1.7.5031 rev1344` (`Assembly-CSharp.dll`, `net10.0`).

---

## 1. `PlanetTile` Is a Struct (Not `int`)

In RimWorld 1.7, world tiles are represented by the `RimWorld.Planet.PlanetTile` value type:
- Fields: `int tileId`, `PlanetTile Invalid`.
- Properties: `Tile`, `PlanetLayer Layer`, `PlanetLayerDef LayerDef`, `bool Valid`.
- `WorldGrid` methods take `PlanetTile`:
  - `int TraversalDistanceBetween(PlanetTile start, PlanetTile end, bool passImpassable = true, int maxDist = int.MaxValue, bool canTraverseLayers = false)`
  - `Vector3 GetTileCenter(PlanetTile tile)`
  - `float ApproxDistanceInTiles(PlanetTile tileA, PlanetTile tileB)`
- `GenDraw.DrawWorldRadiusRing(PlanetTile center, int radius, Material overrideMat = null)`
- `GlobalTargetInfo`: holds `Thing`, `IntVec3 Cell`, `Map`, `WorldObject`, and `PlanetTile Tile`. `Scribe_TargetInfo.Look(ref globalTarget, ...)` serializes `GlobalTargetInfo` cleanly.
- **Trap:** Always compare `PlanetTile` via `.Equals` / `==` and check `tile.Valid` and `start.Layer == end.Layer` (or `TraversalDistanceBetween` with `canTraverseLayers: false`) so multi-layer/Odyssey tiles never cause cross-layer distance errors.

---

## 2. World Targeting & Local Cell Picking

- **`RimWorld.WorldTargeter`** (`Find.WorldTargeter`):
  ```csharp
  void BeginTargeting(
      Func<GlobalTargetInfo, bool> action,
      bool canTargetTiles,
      Texture2D mouseAttachment = null,
      bool closeWorldTabWhenFinished = false,
      Action onUpdate = null,
      Func<GlobalTargetInfo, TaggedString> extraLabelGetter = null,
      Func<GlobalTargetInfo, bool> canSelectTarget = null,
      PlanetTile? originForClosest = null,
      bool showCancelButton = true)
  ```
- **`RimWorld.Targeter`** (`Find.Targeter`):
  Used when jumping into a loaded map (via `CameraJumper.TryJumpAndSelect` / `Current.Game.CurrentMap = targetMap` and `CameraJumper.TryHideWorld()`) to let the player pick an open-sky `IntVec3` on that map.
- **`GenDraw.DrawWorldRadiusRing`:** Draws the range ring in `onUpdate` while `WorldTargeter` is active.

---

## 3. World Objects, Comps, and WorldComponents

- **Targetable base classes (`RimWorld.Planet`):**
  - `WorldObject` (virtual `Tick()`, `TickInterval(int delta)`, `ExposeData()`, `GetInspectString()`, `Draw()`, `Destroy()`)
  - `MapParent : WorldObject` (`HasMap`, `Map`, virtual `PostMapGenerate()`, `ShouldRemoveMapNow(out bool alsoRemoveWorldObject)`)
  - `Settlement : MapParent`
  - `Site : MapParent`
  - `PeaceTalks : WorldObject`
  - `DestroyedSettlement : MapParent`
- **`WorldObjectComp` lifecycle:**
  - `CompTick()`, `CompTickInterval(int delta)`, `CompInspectStringExtra()`, `PostMapGenerate()`, `PostDestroy()`, `PostExposeData()`.
  - Attaching `WorldObjectCompProperties` via `Standalone/Patches/WorldObjects.xml` to `Settlement`, `Site`, and `PeaceTalks` injects Standalone comps cleanly without touching `Common/Defs` or `Patches/`.
  - **Note on `Site` / `Settlement` destruction:** When destroying a `Settlement` via shelling, spawn `WorldObjectDefOf.DestroyedSettlement` at the same `PlanetTile` with the same faction/name if appropriate (avoiding duplicate destroyed settlements if one already exists), and notify active quests / clear targeting turrets.
- **`WorldComponent`:**
  - `ExposeData()`, `WorldComponentTick()`, `FinalizeInit(bool fromLoad)`.
  - Ideal for `AMC_WorldStrengthTracker` (tracking faction raid strength modifiers across saves) and any global retaliation state.
- **Health Bar Rendering:**
  - `RimWorld.Planet.ExpandableWorldObjectsUtility.ExpandableWorldObjectsOnGUI()` is the vanilla GUI hook where world-map expandable icons and overlays are drawn. A Standalone Harmony postfix on `ExpandableWorldObjectsOnGUI` can draw health bars for damaged `Settlement`/`Site` objects without touching `Common/`.

---

## 4. `Building_TurretGun` Firing Loop Trap

Vanilla's `RimWorld.Building_TurretGun`:
- `TryStartShootSomething` and `Tick()` only initiate `TryActivateBurst` when `CurrentTarget.IsValid` (a local `LocalTargetInfo`).
- For cross-map shelling, `Building_TurretGunCE` has a `GlobalTargetInfo globalTarget` and a local edge aim cell (`LocalTargetInfo`) computed along the world bearing.
- `Building_TurretGunCE` must:
  1. Clear `globalTarget` if `OrderAttack` receives a local target, `ResetForcedTarget` is called, the turret is roofed, the selected/loaded ammo lacks `shellingProps`, the target is destroyed/gone, or the target tile is beyond `floor(shellingProps.range)`.
  2. When idle and `globalTarget.IsValid`, skip local `TryFindNewTarget()` and drive warm-up -> burst at the computed local edge cell, launching `AMC_TravelingShell` instead of a local projectile when `globalTarget.IsValid` in `Verb_ShootMortarCE.TryCastShot()`.
  3. Respect normal manning, power, `holdFire`, reload (`isReloading`), cooldown, and `NonSnap` traverse toward the edge cell's bearing!

---

## 5. Goodwill, Counter-Battery & Raids

- **Goodwill:** `faction.TryAffectGoodwillWith(Faction.OfPlayer, -75, canSendMessage: true, canSendHostilityLetter: true, reason: HistoryEventDefOf.AttackedBuilding /* or Shelling */, lookTarget: globalTarget)`. Check `faction != null && !faction.IsPlayer && faction.HasGoodwill` (note: Mechanoids/Insects have no goodwill).
- **Delayed Raid:**
  - `IncidentParms parms = StorytellerUtility.DefaultParmsNow(IncidentCategoryDefOf.ThreatBig, targetMap);`
  - Adjust `parms.faction = retaliatingFaction;` and scale `parms.points` by `WorldStrengthTracker` multiplier.
  - Queue via `Find.Storyteller.incidentQueue.Add(IncidentDefOf.RaidEnemy, fireTick, parms)`.
- **Faction strength scaling:** Harmony postfix on `IncidentWorker_RaidEnemy.ResolveRaidPoints(IncidentParms parms)` (or `StorytellerUtility.DefaultThreatPointsNow` / `ResolveRaidPoints` in Standalone) scales `parms.points` by the attacking faction's strength multiplier from `WorldStrengthTracker`.

---

## 6. Save/Load Rules

- `Current.Game` does not save `UnityEngine.Random` / `Verse.Rand` state. Any deterministic tests must avoid relying on unseeded `Rand` across save/load.
- `GlobalTargetInfo`, `PlanetTile`, `Faction` references (`Scribe_References`), `ThingDef` (`Scribe_Defs`), and nested `IExposable` records (`recentShells`, `HostilitySheller`, `HostilityRaider`, `FactionStrengthRecord`) must all implement `ExposeData` safely (null-safe on `PostLoadInit` if a referenced `WorldObject` or `Map` was destroyed).
