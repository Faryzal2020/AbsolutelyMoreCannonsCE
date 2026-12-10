# Phase 3 research: how Combat Extended's turret ammo loop behaves

The behaviour is described in my own words. Names (types, members, defs, keys, constants) are quoted because AMC has to match them. No method bodies are reproduced.

Sources read: CE 2890901044 `CombatExtended.dll`, decompiled with ilspycmd: CompAmmoUser, CompVariableAmmoUser, CompAmmoListUser, CompProperties_AmmoUser/AmmoListUser, Building_TurretGunCE, Building_AutoloaderCE, ModExtension_AutoLoaderGraphics, AutoLoaderTracker, TurretTracker, Compatibility.TurretRegistry, JobGiverUtils_Reload, JobDriver_ReloadTurret, JobDriver_ReloadAutoLoader, WorkGiver_ReloadTurret, WorkGiver_ReloadAutoLoader, JobGiver_DefenderReloadTurret, JobGiver_ManTurretsNearSelfCE, Command_Reload, GizmoAmmoStatus, AmmoDef, AmmoSetDef, AmmoCategoryDef, AmmoLink, AmmoThing, AmmoInjector, AmmoGeneralizer, AmmoUtility, Settings, Controller, several HarmonyCE patches. Also CE `Defs/` (JobDefs, WorkGivers, Ammo/AmmoBases, AmmoInjectorOptions, Stats, Tutor), `Patches/Core` (ThinkTree, Duty and TraderKind patches) and the English Keyed files, plus vanilla `WorkGiver_Scanner`. On the AMC side: `$AMC/Common/Defs` and `$AMC/Standalone`, with Shared and Standalone C# grepped.

Tags used below: **[code]** means read directly in the decompiled code or XML. **[inferred]** means reasoned from code paths I did not trace end to end, or from vanilla behaviour I did not decompile here.

---

## 1. Turret magazine and reload

### Behaviour

1. **The magazine lives on the gun.** A `Building_TurretGunCE` creates its gun Thing (`turretGunDef`) in PostMake. The gun's `CompAmmoUser` holds the magazine: `CurMagCount`, `CurrentAmmo` (what is loaded) and `SelectedAmmo` (what the player wants). The gun is deep-saved inside the turret, so the magazine survives save/load and minifying. The comp's `turret` field points back at the turret. [code]
2. **Starting contents.** When a component initialises, `CurrentAmmo` becomes the first entry of the ammo set and `SelectedAmmo` is set equal to it. A turret the player builds on the home map starts **empty**. On its first spawn, a turret that is not the player's, or any turret on a map that is not a player home, gets a **free full magazine** of its current ammo (`ResetAmmoCount`). An `everSpawned` flag stops this from happening a second time. [code]
3. **Firing.** Each shot reduces `CurMagCount`. A turret with an ammo comp will not start shooting while `isReloading` is true. An **unmanned** turret will not shoot at all once `CurMagCount <= 0`. When a burst finishes with an empty magazine, the turret calls `TryForceReload`. When the shooting verb empties the magazine it shows a floating "out of ammo!" text (`CE_OutOfAmmo`) if `throwMote` is set and the magazine holds more than one round. That call comes from CE's verb, which I did not decompile. [code, except the verb call site: inferred]
4. **What triggers a reload.**
   - **Turret tick.** Every 300 ticks (3600 if `isSlow`) while not reloading:
     - If the turret is manned at that moment, it runs `TryOrderReload` (not forced).
     - Otherwise it tries an adjacent autoloader (`TryReloadViaAutoLoader`). [code]
   - **Out of ammo when trying to shoot.** The turret clears its target and calls `TryOrderReload`. [code]
   - **Burst ends with an empty magazine.** `TryForceReload`, a forced order. [code]
   - **Player.** On a manned turret that is currently manned, the Reload gizmo's left click forces a reload (section 2). [code]
   - **Colonist work.** `WorkGiver_ReloadTurret` makes any colonist doing Hauling work reload any turret whose magazine is **not full**. "Not full" includes "selected ammo differs from loaded ammo". This is the main path for unmanned turrets, and it also tops up partially empty magazines. [code]
5. **`TryOrderReload` rules** (manning-pawn path), in order:
   - Stop if there is no ammo comp, or if the magazine is full with the selected type.
   - Try an adjacent autoloader first.
   - Stop unless the turret has a mannable comp and is manned right now.
   - If not forced: stop while `CurMagCount > TryReloadOn` (the slider threshold, default 0) or while fewer than **5 s** (`SecondsAfterFightToOpportunisticReload` × 60) have passed since the last burst.
   - Otherwise the manning pawn, if `CanReload` allows it, starts a `ReloadTurret` job with "resume the current job afterwards" set. The pawn goes back to manning after the reload. [code]

   Consequence: a manned turret that switches ammo while it still has rounds keeps firing the old type until it is empty, unless the player clicks Reload or a hauler arrives first. [code]
6. **Who can reload (`JobGiverUtils_Reload.CanReload`).** All of these must hold: [code]
   - the turret is not already reloading (`CE_TurretAlreadyReloading`);
   - the turret is not burning, unless this is an emergency (`CE_TurretIsBurning`);
   - the magazine is not full (`CE_TurretFull`);
   - the turret is not forbidden to the pawn and the pawn can reserve it;
   - the turret is the pawn's faction or an ally (`CE_TurretNonAllied`);
   - the pawn has Manipulation;
   - if the pawn is not the manning pawn, it can reserve and reach the turret;
   - a usable ammo stack exists (`CE_NoAmmoAvailable`).
7. **Finding ammo (`FindBestAmmo`).** [code]
   - It looks for the nearest reachable stack of the **selected** ammo def only. There is no fallback to other types for the player.
   - The stack must not be forbidden, burning or cooking off, must be reservable, and must have a path cost ≤ **300000**.
   - Search radius is **9999** (the whole map) for player pawns and **40** for others.
   - Only non-player turrets with an empty magazine fall back to any ammo in the ammo sets that use the selected ammo.
   - Ammo carried in pawn inventory is a CE-only system (`CompInventory`), not used for turrets except the one-at-a-time loop.
8. **The job (`ReloadTurret`, `JobDriver_ReloadTurret`).** [code]
   - Reservations: the turret (1 pawn), and the ammo stack for `job.count` items. Count = min(stack size, `MissingToFullMagazine`). Missing is MagSize − CurMagCount when the selected type is already loaded, and the whole MagSize when switching types. Several pawns can split one stack.
   - The pawn walks to the ammo (touch) and picks up the count.
   - It then walks onto the turret's **InteractionCell**, path end "on cell". AMC unmanned turrets have no interaction cell, so that cell is the turret's own position. AMC turrets are `PassThroughOnly`, so the pawn stands on the turret.
   - It waits for `ceil(SecondsToTicks(ReloadTime) / pawn ReloadSpeed)` ticks, with a progress bar drawn on the turret.
   - It then loads: the carried stack is consumed into the magazine and the gun def's `soundInteract` plays.
9. **Durations.**
   - `ReloadTime` = `CompProperties_AmmoUser.reloadTime` (seconds, default 1) × `reloadTimeMultiplier` on the selected ammo's projectile (default 1). The minimum is 0.01 s.
   - Pawn `ReloadSpeed` comes from Shooting skill: 0.75 at level 0, 1.0 at level 6, 1.1 at level 10, 1.5 at level 20. It is weighted by Manipulation, then passed through a post curve (0→0.25 … 0.5→0.5, then linear).
   - Example: AMC `reloadTime` 35 with a Shooting-10 pawn ≈ 31.8 s. [code/XML]
10. **While reloading.**
    - `isReloading` is true only during the wait toil. The turret's inspect string shows the line `CE_TurretReloading` and the turret cannot fire.
    - At the start of the wait a floating text appears (`CE_ReloadingTurretMote`) when the mote setting is on.
    - A finish action always clears `isReloading`, whether the job ends normally or is interrupted. [code]
11. **Switching type.** At the start of the wait, if the carried ammo differs from `CurrentAmmo`, the magazine is unloaded (`TryUnload`). The old rounds become an item stack dropped at the turret's position (placement "near"); it is forbidden only when the turret is not the player's. `CurMagCount` becomes 0, then the new stack is loaded and `CurrentAmmo` becomes the carried def. [code]
12. **How loading counts rounds.** Rounds per item is `AmmoDef.ammoCount`, default 1, and AMC never changes it.
    - If the stack is larger than the room left, the magazine is set full and the needed amount is subtracted from the stack.
    - Otherwise the whole stack is added to what is already in the magazine and the stack is destroyed.
    - With `reloadOneAtATime` set, a single round is added per wait, and the job loops while the pawn still carries the same def. AMC never sets it. [code]
13. **Interruptions.** The job ends as incompletable if any of these happen: [code]
    - the pawn is downed, dead, in a mental state, burning, or loses Manipulation;
    - the turret is destroyed or forbidden (player pawns);
    - the ammo is destroyed, forbidden or starts cooking off before pickup;
    - `MissingToFullMagazine` becomes 0.

    The turret keeps its magazine as it was. If the type-switch unload had already happened, the turret is left empty and the old rounds lie on the floor. [code] What happens to a carried stack when the job breaks follows vanilla rules (the pawn drops it, or a corpse keeps it). [inferred]
14. **Power, manning, forbidden, hold fire.**
    - An unpowered turret (not `Active`) can still be reloaded by haulers.
    - A forbidden turret is refused by every colonist, including its own gunner, and by autoloaders.
    - Hold fire only stops shooting; tick-driven reloads continue.
    - While the gunner is away fetching ammo, the turret is not manned and does not fire. [code]
15. **No ammo comp, or `ammoSet` null.**
    - No `CompAmmoUser`: the turret fires without limit and has no reload logic or ammo gizmos.
    - `ammoSet` null with `magazineSize` > 0: the comp still counts a magazine, but "reloading" is a timed job that brings no item and simply refills it (`MakeReloadJobNoAmmo`).
    - `magazineSize` 0 and no set: fires freely.
    - The CE setting "enable ammo system" off works like a null set for every set not flagged `isMortarAmmoSet`. 45 of AMC's 46 sets are flagged; `AmmoSet_20x102mmVulcan` is not. [code]
16. **Non-player turrets and NPC pawns.**
    - Non-player turrets start full (item 2).
    - NPCs with the `Defend` duty run `JobGiver_DefenderReloadTurret`. It picks the nearest turret within 100 cells that is at or below **50 %** (`AmmoReloadThreshold` 0.5) or loaded with the wrong type, and ignores the burning check ("emergency").
    - Siege and defend duties use `JobGiver_ManTurretsNearSelfCE` / `NearPointCE`. They only man a turret when matching ammo lies within 40 cells of it, and they renew the job every 2000 ticks.
    - Non-player pawns forbid the ammo stack they are hauling. [code]
17. **Deconstruct, minify, destroy.**
    - Deconstruct (`DestroyMode.Deconstruct`) unloads the magazine as an item stack at the turret.
    - Minifying keeps the rounds inside, and reinstalling keeps them (`everSpawned` is already set, so no free refill). [inferred: vanilla minify despawns with Vanish]
    - Destruction loses the rounds; AMC's own `CompTurretAmmoCookOff` handles the explosion.
    - Smelting a gun with a loaded magazine also returns its rounds (Harmony `Harmony_Thing_SmeltProducts`). [code]

### Names and numbers

| Name | Kind | Meaning / default |
|---|---|---|
| `CompProperties_AmmoUser` | comp props | `magazineSize` 0, `reloadTime` 1 (s), `reloadOneAtATime` false, `throwMote` true, `ammoSet` null, `AmmoGenPerMagOverride` 0, `loadedAmmoBulkFactor` 0 |
| `CompAmmoUser` | comp | `CurMagCount` (saved as `count`), `CurrentAmmo` (`currentAmmo`), `SelectedAmmo` (`selectedAmmo`), `TryReloadOn` (`tryReloadOn`), `MagSize`, `UseAmmo`, `HasMagazine`, `EmptyMagazine`, `FullMagazine`, `MissingToFullMagazine`, `ReloadTime`, `TryUnload`, `LoadAmmo`, `ResetAmmoCount`, `turret` |
| `Building_TurretGunCE` | thing | `isReloading`, `ticksUntilAutoReload`, `everSpawned`, `holdFire` (all saved); `TryOrderReload(forced)`, `TryForceReload`, `TryReloadViaAutoLoader`, `CompAmmo`, `MannableComp`, `Active` |
| `TurretRegistry` extension methods | static | `GetAmmo`, `GetReloading`, `SetReloading`, `GetMannable`, `GetReloadable`, `ShouldReload(threshold 0.5)` |
| ammo-check interval | const | 300 ticks (3600 when `isSlow`) |
| reload-after-fight delay | setting | `SecondsAfterFightToOpportunisticReload` 5 s |
| ammo search | const | path cost ≤ 300000; radius 9999 (player) / 40 (others) |
| defender reload | const | threshold 0.5, turret search radius 100 |
| `ReloadSpeed` | StatDef (pawn) | base 1; Shooting skill 0.75–1.5; Manipulation weight 1; min 0.001 |
| `MagazineCapacity` | StatDef | how CE reads `MagSize` (`StatWorker_Magazine`); AMC can read the props directly |
| `ReloadTurret` | JobDef | driver `JobDriver_ReloadTurret`; report string placeholders `TurretType` (`CE_MannedTurret`/`CE_AutoTurret`), `TargetA`, `TargetB` (`CE_ReloadingGenericAmmo` when ammo-less) |
| `ReloadTurrets` | WorkGiverDef | `WorkGiver_ReloadTurret`, workType Hauling, priorityInType 105, needs Manipulation, `nonColonistsCanDo` true |
| `TurretTracker` | MapComponent | set of turrets the work giver scans |
| keys | Keyed | `CE_TurretReloading`, `CE_ReloadingTurretMote`, `CE_OutOfAmmo`, `CE_TurretAlreadyReloading`, `CE_TurretIsBurning`, `CE_TurretFull`, `CE_TurretNonAllied`, `CE_NoAmmoAvailable`, `CE_MannedTurret`, `CE_AutoTurret`, `CE_ReloadingGenericAmmo` |

Note: `WorkGiver_ReloadTurret.GetPriority` returns 9 for an empty magazine, 5 for unmanned turrets and 1 for inactive ones. Vanilla `WorkGiver_Scanner.Prioritized` defaults to false and CE does not override it, so these numbers have **no effect**: colonists simply take the closest turret. [code]

### What AMC's XML sets

- **Turret guns.** Every turret gun has `CombatExtended.CompProperties_AmmoUser` with `magazineSize` and `reloadTime`.
  - Counts across guns: `reloadTime` 1 (46), 5 (16), 0.5 (12), 2 (5), 35 (4), 40 (3), 60 (2), and others.
  - `magazineSize` ranges from 1 (23 guns) up to 1500.
  - `ammoSet` is always set; the most-used sets are `AmmoSet_152mm2A65_*` and `AmmoSet_127mmMark16_*`.
  - **No** gun uses `reloadOneAtATime`, `throwMote`, `AmmoGenPerMagOverride`, `loadedAmmoBulkFactor` or `reloadTimeMultiplier`.
- **Turret buildings.**
  - `AMCTurretBase` uses `CombatExtended.Building_TurretGunCE` and `PassThroughOnly`.
  - Manned bases (`AMCTurretMannedBase`, `AMCArtilleryBase`) have `CompProperties_Mannable` (manWorkType Violent) and interaction cell offset (0,0,-1).
  - Unmanned bases (`AMCTurretAutoBase`) have `CompProperties_Flickable`, `Breakdownable`, `Stunnable`, power, a `MinifiedThing` minifiedDef and **no interaction cell**.
- **Sounds.** Gun defs set `soundInteract` (e.g. `AMC_Small_Interact`), which plays when a pawn's reload completes.

---

## 2. Ammo selection UI on a turret

### Behaviour

1. **When gizmos appear.** Ammo gizmos are shown when the turret is the player's and has a mannable comp or uses ammo. Non-player turrets show them only in dev mode, with the status title prefixed "DEV: ". [code]
2. **Status gizmo (`GizmoAmmoStatus`, a vanilla `Gizmo_Slider`, width 120).** [code]
   - Title: the `AmmoCategoryDef` label of the **loaded** ammo (e.g. "high explosive"), or the gun label if nothing is loaded.
   - Bar: `CurMagCount / MagSize`, as text "N / M". Tooltip: `CE_ReloadAmmoTooltip`.
   - The draggable target marker sets `TryReloadOn` = floor(fraction × MagSize). It can be dragged only when "opportunistic reload" is active: the setting is not Off, MagSize > 1, the gun lacks weapon tag `OpportunisticReloadDisabled`, and the turret is mannable or has an adjacent autoloader. Its tooltip is `CE_TryReloadAmmoTooltip`.
   - With several things selected, the header shows each turret's short label.
3. **Reload command (`Command_Reload`).**
   - Label `CE_ReloadLabel` (empty if there is no magazine), description `CE_ReloadDesc`.
   - Icon: the **selected** ammo's item icon, or `UI/Buttons/Reload` if nothing is loaded.
   - Tutor tag: `CE_ReloadManned` (mannable turret) or `CE_ReloadAuto` (other turret). Drawing the gizmo gives a learn opportunity through `ConceptDef.Named`, and clicking it counts as demonstrated knowledge. [code]
4. **Clicking, with default settings** (`RightClickAmmoSelect` on, `AutoReloadOnChangeAmmo` on). [code]
   - Mannable turret, manned right now: left click is a forced reload (`TryForceReload`, the gunner goes); right click opens the ammo menu.
   - Mannable turret not manned, or unmanned turret: left click opens the ammo menu (unmanned turrets have no action at all).
5. **Ammo menu.** [code]
   - There is one entry per **`AmmoCategoryDef`** in the ammo set, labelled with the category's LabelCap, not the item label.
   - It lists **every type in the set regardless of availability**: a turret has no inventory, so nothing is filtered.
   - With several turrets selected, the gizmos merge. Entries are prefixed "(loaded/total)" counts per category and apply to all of them.
   - If the set somehow yields no entries, a disabled `CE_OutOfAmmo` entry appears.
   - Extra entries appear only when the turret is manned right now: `CE_UnloadLabel`, if it holds rounds (unloads them to the floor at once and sets the count to 0), and `CE_ReloadLabel`.
6. **What switching does.** Picking a category only sets `SelectedAmmo`; nothing reloads immediately on a turret. ("Auto reload on change" applies only to non-mannable owners and adds the command's action, which is null for turrets.) The new type is loaded on the next reload event from section 1.4, and the old rounds are unloaded at that moment. A hauler will see the turret as "not full" and come to swap it, even mid-fight. [code]
7. **Inspect text.** The turret's inspect string has no ammo-count line; the gizmo carries it. It adds `CE_TurretReloading` while reloading, plus vanilla lines ("GunInstalled", minimum range, roofed or "CanFireIn"). The gun's Mass gains the loaded rounds' mass (`StatPart_LoadedAmmo`). [code]
8. **Dev gizmos** (god mode): "DEV: Set ammo to 0" and "DEV: Set ammo to max". [code]
9. **Enemy and non-player ammo.** Covered in 1.2 and 1.16: a free full magazine on first spawn, and reloading by `Defend`-duty pawns from map stock. A Harmony prefix on vanilla `TurretGunUtility.TryFindRandomShellDef` makes siege shell selection read the turret gun's ammo set (`spawnAsSiegeAmmo`, weighted by `generateAllowChance`, filtered by EMP, tox gas, antigrain and tech level). [code] It applies only to turrets vanilla thinks "need shells" (`CompChangeableProjectile`), so not to AMC turrets. [inferred]

### Names

`GizmoAmmoStatus`; `Command_Reload` (members `compAmmo`, `action`, `others`, `RightClickFloatMenuOptions`); settings `RightClickAmmoSelect` (true), `AutoReloadOnChangeAmmo` (true), `OpportunisticReloadMode` (`Any`), `ShowCaliberOnGuns` (true; appends " (caliber)" to gun labels and recipe labels); concepts `CE_ReloadManned`, `CE_ReloadAuto`; keys `CE_ReloadLabel`, `CE_ReloadDesc`, `CE_UnloadLabel`, `CE_OutOfAmmo`, `CE_ReloadAmmoTooltip`, `CE_TryReloadAmmoTooltip`; texture `UI/Buttons/Reload`.

### What AMC's XML sets

- Ammo sets list 1–4 types each, with categories from CE (`ArmorPiercing`, `Sabot`, `ExplosiveAP`, `IncendiaryAP`, `GrenadeHE`, `GrenadeHETF`, `GrenadeIncendiary`, `RocketHEAT`, `Antigrain`) plus AMC's own `AMC_Guided`.
- Because the menu is per category, **two types in one set with the same category would collide**. Worth a config check in AMC.

---

## 3. Autoloaders

### Behaviour

1. **Association rule.** There is **plain 8-way adjacency, with no facing or rotation**. [code]
   - From the turret's side: every 300 ticks, if the turret is not manned now and not currently aiming at a target, it scans Things adjacent to its footprint, diagonals included. The first `Building_AutoloaderCE` that accepts the job does the reload. The out-of-ammo path does the same.
   - From the loader's side: things adjacent to the loader (`TurretsToReload`). The loader's own active scan and its "Reload turrets" button only consider `Building_TurretGunCE`.
   - CE also has a facility-link path (`CompAffectedByFacilities`) that AMC does not use.
2. **Acceptance test (`StartReload`).** All must hold: [code]
   - the turret is spawned and not forbidden to the loader's faction;
   - the turret is not already reloading;
   - the loader is idle, not empty, and `ShouldBeOn` (powered, manned if it has a mannable comp, awake, initiated);
   - if the extension lists `allowedTurretTags`, the turret's `building.buildingTags` contains one of them;
   - the turret's selected ammo equals the loader's loaded ammo. If it does not and "replace" is on, the turret's selection is **overwritten** with the loader's ammo;
   - the turret is not full, unless replacement applies;
   - the turret's loaded ammo equals the loader's, unless replacement applies. Replacement applies only when replace is on, the turret's ammo set is the **same AmmoSetDef** as the loader's selected set, and the loaded types differ.

   Without replace, an autoloader never changes a turret's ammo type. A turret switched by the player, even an empty one whose `CurrentAmmo` still names the old type, is skipped by the loader and waits for a colonist. [code]

   Two quirks, both [code]:
   - `allowedTurrets` (defNames) is only used to decide whether a filter exists and is never compared to the turret. A list with defNames but no tags would reject every turret.
   - With replace on, a turret whose set does not contain the loader's ammo still has its selection overwritten before the check fails. This is a CE bug; AMC should not copy it.
3. **The reload cycle.**
   - When accepted, the loader remembers `TargetTurret` and sets the turret's `isReloading`. The turret cannot fire and shows "Reloading".
   - `ticksToComplete` = ceil(SecondsToTicks(**turret's** `ReloadTime`) / **loader's** `ReloadSpeed` stat).
   - Each tick while powered and on: it counts down, keeps a sustainer playing (extension `reloadingSustainer`, falling back to `CE_AutoLoaderAmbient`), and draws a fillable bar above the loader. The bar is 1 × 0.14, yellow (0.9, 0.85, 0.2, 0.65) on grey (0.3, 0.3, 0.3, 0.65), margin 0.12.
   - At zero it plays `reloadCompleteSound`, falling back to the turret gun's `soundInteract`.
   - It then finalises: if the turret holds a different type, the turret's rounds are unloaded to the floor and both selected and loaded are set to the loader's type. min(loader count, turret missing) rounds move across (one round per cycle with `reloadOneAtATime`, restarting automatically). The turret's reloading flag clears.
   - Finally the loader immediately looks for another adjacent turret that is empty, or at or below `TryReloadOn` and not targeting (`TryActiveReload`). [code]
4. **No gunner needed.** Manning is not required, and in fact the turret-side check runs only when the turret is not manned now. A manned turret's own `TryOrderReload` also tries the loader first. **Turret power is not checked**: an unpowered or flicked-off turret is still fed. [code]
5. **Topping up.** The turret-side check does not compare against `TryReloadOn`, only "not full". An idle unmanned turret next to a loaded autoloader is topped up every 5 s whenever it is not aiming at something. [code]
6. **Power loss mid-cycle.** The countdown just pauses, because the tick body is skipped while unpowered. `TargetTurret` stays set and the turret **stays in "reloading" and cannot fire** until power returns. If the turret despawns, becomes forbidden, or the loader empties, the next powered tick clears the target and the turret's flag. [code]
7. **The autoloader's own magazine.**
   - A `CompAmmoListUser` (`CompAmmoListUser` → `CompVariableAmmoUser` → `CompAmmoUser`) on the building. `MagSize` is `magazineSize` in rounds.
   - It holds **one ammo type at a time**. `CurAmmoSet` is the player-chosen `SelectedAmmoSet`.
   - The selectable sets are `ammoSet` plus `additionalAmmoSets`. Sets whose first ammo is `menuHidden` are dropped, duplicates are merged, and any set some other set points at via `similarTo` is replaced by those sets (the generic-ammo setting changes this). [code]
8. **Filling the autoloader.** [code]
   - Done by `WorkGiver_ReloadAutoLoader` (def `ReloadAutoLoader`, Hauling, priorityInType 106; its GetPriority is also ignored).
   - Skipped while the loader is busy: being filled or feeding a turret (`CE_AutoLoaderBusy`).
   - `CanReload` mirrors the turret version but has no Manipulation check and no manning check.
   - Ammo search: selected type only, same rules as 1.7. Count = min(stack, missing rounds).
   - Job `ReloadAutoLoader`: walk to the ammo, carry it, walk to touch the loader. A different type already inside is first **dropped on the floor** (`DropAmmo`). The pawn then waits ceil(SecondsToTicks(**loader's** `reloadTime`) / **pawn** `ReloadSpeed`) with a progress bar and loads.
   - One trip carries at most one stack (stackLimit), so large loaders take many trips. [inferred]
9. **Gizmos (player only, or dev mode).** [code]
   - `GizmoAmmoStatus` for the loader. Its slider marker is not draggable: the loader has no turret or wielder.
   - `Command_Reload` with no action. It always opens the ammo-category menu for the selected set (sets `SelectedAmmo` = what colonists will bring). Tutor tag `CE_AutoLoader`.
   - "Select ammoset" (`CE_SelectAmmoSet` / `CE_SelectAmmoSetDesc`, icon `UI/Buttons/Reload`). It opens a menu of set labels, each with the first ammo's icon and a hover tooltip listing that set's ammo labels. Choosing a different set **drops the current contents** and picks the same category in the new set, or else the first type.
   - When not empty: "Unload contents" (`CE_AutoLoader_DropAmmo`, icon `UI/Buttons/CE_AutoLoader_Drop`), and "Reload turrets" (`CE_AutoLoader_ForceReload`, icon `UI/Buttons/CE_AutoLoader_Reload`). The latter tries each adjacent `Building_TurretGunCE`. On failure it shows a reject message, `CE_AutoLoader_Unmanned` / `CE_AutoLoader_Unpowered` / `CE_AutoLoader_NoTurretToReload`.
   - Always: a replace toggle, with label, description and icon by state (`CE_AutoLoader_ToggleReplaceOn/Off`, `…DescOn/Off`, `UI/Buttons/CE_AutoLoader_ReplaceOn/Off`).
   - In god mode: set to 0, set to max, +1.
10. **Inspect text.** `CE_AutoLoader_ManningRequired` (if it needs manning and is unmanned), `CE_AutoLoader_ReloadTime` (seconds left, while feeding), and always `CE_AutoLoader_ShouldReplace` (True/False). [code]
11. **Graphics (`ModExtension_AutoLoaderGraphics`).** [code]
    - `fullGraphic` is drawn when contents > 75 % of MagSize, `emptyGraphic` when empty, `halfFullGraphic` otherwise. Any missing one falls back to the def's `graphicData`.
    - Graphics are cached after load and refreshed by `Notify_ColorChanged`.
    - The def must use `tickerType` Normal and `drawerType` MapMeshAndRealTime; CE logs an error otherwise.
    - Other extension fields: `reloadingSustainer`, `reloadCompleteSound`, `allowedTurrets`, `allowedTurretTags`.
12. **Destroyed, deconstructed or minified.** On despawn (any mode except WillReplace), the contents drop as one stack at the loader, forbidden if non-player. If the loader was **destroyed** (KillFinalize), that stack immediately takes 0–100 Bullet damage, which can start a cook-off. The turret's reloading flag is cleared. [code]
13. **Non-player autoloaders** start filled on first spawn: a random weighted `ammoSpawnOptions` entry fills `percentRange` of the magazine, or else it is full. [code]

### Names

`Building_AutoloaderCE` (fields `CompAmmoUser`, `shouldReplaceAmmo`, `ticksToComplete`, `ticksToCompleteInitial`, `isReloading`, `TargetTurret` (saved as `Turret`), `hasSpawnedBefore`; methods `StartReload`, `ReloadFinalize`, `TryActiveReload`, `TurretsToReload`, `DropAmmo`, `ShouldBeOn`, `CanReplaceAmmo`); `AutoLoaderTracker` (MapComponent); `CompProperties_AmmoListUser` (`additionalAmmoSets`, `ammoSpawnOptions` of `AmmoSpawnOption{ammoDef, weight, percentRange}`); `CompVariableAmmoUser.SelectedAmmoSet` (saved); thresholds 0.75 for the full graphic; JobDef `ReloadAutoLoader`; WorkGiverDef `ReloadAutoLoader`; concept `CE_AutoLoader`; sound `CE_AutoLoaderAmbient`; keys as listed above plus `CE_AutoLoaderBusy`.

### What AMC's XML sets (`Common/Defs/ThingDefs_Buildings/Autoloader.xml`)

| def | size | `magazineSize` | `reloadTime` (filling) | `ReloadSpeed` (feeding divisor) | power | sets |
|---|---|---|---|---|---|---|
| `AMC_Autoloader_Small` | 2×2 | 6000 | 9.2 | 5 | 300 | `AmmoSet_20x138mm_Shells` + 12 (20–75 mm, including CE's `AmmoSet_30x173mmNATO`) |
| `AMC_Autoloader_Medium` | 3×2 | 800 | 9.8 | 5 | 600 | `AmmoSet_88mmFLAK41_Shells` + 12 (76–128 mm) |
| `AMC_Autoloader_Large` | 4×3 | 300 | 9.8 | 2.5 | 1000 | `AmmoSet_150mmKC36_Shells` + 6 (150–600 mm) |

- All three: `Building_AutoloaderCE`, tickerType Normal, drawerType MapMeshAndRealTime, `PassThroughOnly`, `CompPowerTrader`, no mannable comp, no `ammoSpawnOptions`, no `allowedTurrets`/`allowedTurretTags` (so any adjacent turret is accepted), no minifiedDef.
- The extension uses the **same texture for full, half and empty**. `reloadingSustainer` is `AMC_AutoloaderS_loading` / `AMC_AutoloaderM_loading` (the Large reuses M). `reloadCompleteSound` is `AMC_Turret_Small_Reload` / `AMC_Turret_Medium_Reload`.
- Feeding-time example: a 35 s naval gun fed by the Medium loader takes 7 s, by the Large 14 s.

---

## 4. Ammo items

### Behaviour

1. **Thing and stacking.** Ammo is `AmmoThing` (ThingWithComps) with `AmmoDef`. Stacking is vanilla, by `stackLimit`; CE's `AmmoBase` sets 5000. It is forbiddable, always haulable, has hit points (100), Flammability 1, DeteriorationRate 2 and Beauty −5. [code/XML]
2. **Inspect string.** When the ammo system is active it shows `CE_UsedBy`: the first using weapon plus "(+N)". [code]
3. **Info card.** At injection time the description gets the ammo category's label and description appended, then "`CE_UsedBy`:", with hyperlinks to every weapon whose ammo set contains it (both ways). The `AmmoCaliber` stat (`StatWorker_AmmoCaliber`) lists each set with its users and the projectile readout. An AmmoSetDef info card lists each ammo with its projectile readout. [code]
4. **Cook-off and detonation.** These need `cookOffProjectile` or `detonateProjectile`. [code]
   - Non-lethal external damage to a spawned stack queues rounds to cook off. The number is about stackLimit × (damage / HP), times a random factor (1–2 for `smallVolume`, 0–1 otherwise).
   - Each tick, with chance queued/stackLimit, one round goes off and the stack shrinks by 1; the last round destroys the stack.
   - "Going off" with a `cookOffProjectile`:
     - With the CE setting **`RealisticCookOff` on (the default), no projectile is spawned**.
     - With it off, the projectile flies in a random direction at `projectile.speed × cookOffSpeed`.
     - In both cases a `ShotFlash` fleck scaled by `cookOffFlashScale` appears (if > 0.01) and `cookOffSound` plus camera `cookOffTailSound` play.
   - "Going off" without a `cookOffProjectile`: it tries to detonate. With chance about 0.75 (the formula squares an integer HP ratio, so in practice 0.75 unless at full HP), an explosion happens through the ammo's `CompExplosiveCE` or `CompFragments` and/or `detonateProjectile`'s explosion properties.
   - The explosion is scaled by stack size^(1/3) when the whole stack goes at once (lethal damage).
   - `AmmoDef.ResolveReferences` copies `CompFragments` / `CompExplosive` / `CompExplosiveCE` from `detonateProjectile` onto the ammo def.
   - Lethal damage detonates the whole stack unless the ammo's `CompExplosive` explodes on kill.
   - Reload jobs refuse stacks that are cooking off.
5. **`menuHidden` / `destroyOnDrop`.** CE's `AmmoBase` XML sets both **true**. The injector sets both to "not enabled" (i.e. clears them) for every ammo that is used by a registered weapon and carries the tag `CE_AmmoInjector`. Ammo no weapon uses stays hidden and destroy-on-drop. When the ammo system is off, `AmmoThing` items tagged `CE_AmmoInjector` **destroy themselves** on tick, unless `isMortarAmmo`. AMC's Standalone `AmmoBase` stand-in leaves both at the game defaults (false). [code]
6. **Tradeability.** XML default `None`; the injector raises it from tags (section 5). [code]
7. **Categories.** `ThingCategoryDef` `Ammo` ("ammunition", parent `Weapons`, `resourceReadoutRoot` true) with CE subcategories. `AmmoCategoryDef` (`label`, `labelShort`, `description`, `advanced`) appears in three places: as the title of the turret status gizmo, as the entries of the ammo menu, and in the ammo's description. Under generic ammo, `labelShort` is used in projectile labels. [code]
8. **Generic ammo** (`GenericAmmo`, default **off**). On startup, every AmmoSetDef with `similarTo` has its ammo items swapped for the `similarTo` set's items of the same category. Its own ammo becomes menuHidden and its recipes are removed. Labels are renamed (`CE_GenericBullet`, `GenericLabelExtension`), and scenario starting things and reloadable apparel are remapped. [code]

### Names

`AmmoDef` fields: `ammoClass`, `ammoCount` 1, `defaultAmmoCount` 1, `cookOffSpeed` 1, `cookOffFlashScale` 1, `cookOffProjectile`, `cookOffSound`, `cookOffTailSound`, `detonateProjectile`, `isMortarAmmo`, `spawnAsSiegeAmmo` true, `menuHidden`, `partialUnloadAmmoDef`, `worldTilesPerTick` 0.2, `ammoTags`; computed `Users`, `AmmoSetDefs`.

`AmmoSetDef`: `ammoTypes` (`AmmoLink` written as `<AmmoDefName>ProjectileDefName</AmmoDefName>`), `isMortarAmmoSet`, `similarTo`, `ammoConsumedPerShot` 1.

`AmmoBase` XML: `cookOffSpeed` 0.2, `cookOffFlashScale` 10, `cookOffSound` `Shot_AssaultRifle`, `cookOffTailSound` `GunTail_Medium`.

Settings: `RealisticCookOff` true, `GenericAmmo` false, `EnableAmmoSystem` true. Stat `AmmoCaliber`. Key `CE_UsedBy`.

### What AMC's XML sets

- **56 non-abstract AmmoDefs.** 30 ammo bases have parent `MediumAmmoBase`; 1 (`Ammo406mm2A3Base`) has `HeavyAmmoBase`.
- **Stack limits:** 25 for most large shells (26 bases), and 150 / 200 / 500 / 750 / 1000 for small calibres.
- **Cook-off fields:** `cookOffFlashScale` 25 and `cookOffSound` `MortarBomb_Explode` on 31 bases. `cookOffProjectile` is set on 15 ammos (the small and medium calibres), `detonateProjectile` on 42 (shells).
- **Mortar flags:** `isMortarAmmo` is true on 33 ammos and false on 17. `isMortarAmmoSet` is true on 45 of 46 sets.
- **Categories:** every ammo is in its own per-calibre `ThingCategoryDef`, under `AMCShells`, under `Ammo`.
- **Generic ammo:** seven sets carry `similarTo` pointing at CE sets (`AmmoSet_20x102mmNATO`, `AmmoSet_20x138mmB`, `AmmoSet_20x139mm`, `AmmoSet_25x137mmNATO`, `AmmoSet_30x165mm`, `AmmoSet_30x170mm`, `AmmoSet_40x365mmBofors`). This only matters for CE's generic setting.
- **`AmmoSet_20x102mmVulcan`** uses CE's own `Ammo_20x102mmNATO_*` items. Stand-ins exist for these, but there are no stand-in recipes for them.

---

## 5. The "ammo injector"

### Behaviour (`AmmoInjector.Inject`, queued at startup after `AmmoGeneralizer.GeneralizeAmmo`; re-run when the ammo-system setting is toggled)

1. **Which weapons count.** Every ThingDef that is a weapon and either has `generateAllowChance` > 0, can be sold by traders, has weapon tag `TurretGun`, or has `CompUniqueWeapon`. All AMC turret guns inherit `TurretGun` from `BaseTurretGun` / `BaseWeaponTurret`, so they count. [code]
2. **Which ammo is processed.** The union of every `ammoTypes` entry in those weapons' `CompProperties_AmmoUser.ammoSet` (and underbarrel sets), plus compatibility extras. **Ammo no weapon uses is skipped entirely.** [code]
3. **Per ammo, after appending description parts.** "enabled" = ammo system on, or `isMortarAmmo`. [code]
   - **`CE_AmmoInjector`** tag: `menuHidden` and `destroyOnDrop` are set to "not enabled". This tag is also what `AmmoThing` uses to decide whether to self-destroy when ammo is off.
   - Defs that are themselves weapons stop here.
   - **`CE_AutoEnableTrade`** tag (the first one that starts with it):
     - Exactly that tag sets tradeability to **`All`** when enabled, `None` when not.
     - `CE_AutoEnableTrade_<Level>` sets it to that `Tradeability` value.
     - A malformed suffix logs an error.
   - **Crafting:** applies when there is any tag starting with `CE_AutoEnableCrafting`, or any tag that is a key in an `AmmoInjectorOptions.benchesByTag`. Then:
     - The recipe is looked up by the **naming rule `"Make" + ammo defName`**. If it is missing, CE logs "found no recipe named Make…" and skips the ammo.
     - `CE_AutoEnableCrafting` alone adds the recipe to `AmmoBench`.
     - `CE_AutoEnableCrafting_<benchDefName>` adds it to that ThingDef (an error if the bench is missing).
     - A tag that is a `benchesByTag` key adds it to every bench in that list (modded benches; e.g. `CE_AutoEnableCrafting_TableMachining` also gets `VFE_TableMachiningLarge` and `VGE_CompactMachiningTable` when those mods are loaded).
     - "Adding" means appending the bench to the recipe's `recipeUsers`, without duplicates, and clearing the bench's recipe cache. Disabling removes the bench and deletes now-invalid bills on existing benches.
4. **Recipe labels.** It also relabels **gun** recipes `Make<gunDefName>` with " (caliber)" when `ShowCaliberOnGuns` is on. [code]
5. **Thing categories.** The injector does **not** change them. [code]
6. **Traders.** The injector does not touch traders; trader stock comes from **XML patches** with vanilla `StockGenerator_Tag` on the ammo's tradeTags (`Patches/Core/TraderKindDefs/TraderKinds.xml`). A stock generator only stocks defs a trader can sell, which is why tradeability `All` is needed. [code for the XML; the vanilla filter is inferred]

   | TraderKindDef(s) | `CE_Ammo` count / defs | `CE_MediumAmmo` | `CE_HeavyAmmo` |
   |---|---|---|---|
   | `Base_Outlander_Standard` | 500–2000 / 5–9 | 30–120 / 5–8 | 10–50 / 4–6 |
   | `Caravan_Outlander_BulkGoods`, `_PirateMerchant`, `_Exotic` | 200–400 / 2–4 | 20–40 / 2–6 | 5–10 / 2–4 |
   | `Caravan_Outlander_CombatSupplier` (price Cheap) | 400–1000 / 3–8 | 30–60 / 3–6 | 10–15 / 4–6 |
   | `Orbital_BulkGoods`, `_PirateMerchant`, `_Exotic` | 400–1000 / 2–4 | 60–120 / 4–7 | 15–50 / 2–4 |
   | `Orbital_CombatSupplier` (price Cheap) | 1000–3000 / 6–12 | 175–500 / 5–10 | 100–250 / 4–8 |

   Neolithic traders use `CE_PreIndustrialAmmo`. CE also removes vanilla `MortarShell` tag generators. (Separately, a global CE transpiler changes a 0.5 constant in `TradeUtility.GetPricePlayerBuy` to 0.01. It is not ammo-specific; leave it out.)
7. **Settings that change this.** `EnableAmmoSystem` (default on) and `GenericAmmo` (default off; runs before the injector and empties `recipeUsers` of generalised ammo). `ShowCaliberOnGuns` changes only labels. [code]

### Worked examples (CE default settings, no extra mods)

The final tradeTags of an AMC ammo are the parent's plus its own, because AMC's base `<tradeTags>` has no `Inherit="False"`: `CE_AmmoInjector`, `CE_MediumAmmo` (or `CE_HeavyAmmo`), `CE_AutoEnableTrade`, `CE_AutoEnableCrafting_CNCmachine`, `CE_AutoEnableCrafting_TableMachining`, plus `CE_AutoEnableCrafting_ArtilleryMachining` only if mod `AMandRP10.ND` is loaded (MayRequire).

| Ammo | Recipe | Benches that get it | Hidden / destroy on drop | Tradeability | Stocked by |
|---|---|---|---|---|---|
| `Ammo_20x138mm_AP` | `MakeAmmo_20x138mm_AP` (100 rounds) | `CNCmachine` (AMC), `TableMachining` (vanilla) | cleared | `All` | the four `CE_MediumAmmo` rows above |
| `Ammo_152mm2A65_HE` | `MakeAmmo_152mm2A65_HE` (1 shell) | `CNCmachine`, `TableMachining` | cleared | `All` | `CE_MediumAmmo` traders |
| `Ammo_406mm2A3_Nuclear` | `MakeAmmo_406mm2A3_Nuclear` (1) | `CNCmachine`, `TableMachining` | cleared | `All` | `CE_HeavyAmmo` traders: e.g. an orbital combat supplier could list 100–250 at market value 5788.56 each (inferred: vanilla `StockGenerator_Tag` count is not price-capped) |

- I checked all 56 AMC ammos: each has a `MakeAmmo_*` recipe named exactly `Make<ammoDefName>`, and the recipe's product is that ammo.
- `CE_ArtilleryMachining` benches: the tag is only present when its mod is loaded.
- AMC's own `AMC_AmmoFabricator` does not use the injector: `CompAmmoCapacitor.AllAmmoRecipes` lists every RecipeDef whose first product is an AmmoDef.
- The Vulcan's ammo (CE `Ammo_20x102mmNATO_*`) carries `CE_AutoEnableCrafting` (meaning `AmmoBench`) and `CE_AutoEnableTrade`. In Standalone there is no `AmmoBench` and no stand-in recipe, so a faithful injector would log "no recipe named Make…" for those four.

---

## 6. Recipes

### What CE's parents provide (`Defs/Ammo/AmmoBases.xml`; AMC's Standalone stand-ins carry the same values)

- **`AmmoRecipeBase`:**
  - work: `workSpeedStat` GeneralLaborSpeed, `workAmount` 10000 (overridden by AMC), `workSkill` Crafting, `workSkillLearnFactor` 0.5;
  - effects: `effectWorking` Cook, `soundWorking` Recipe_Machining;
  - other: `allowMixingIngredients` true, `targetCountAdjustment` 20, empty `recipeUsers` (the injector needs it non-null), `conceptLearned` `CE_AmmoCrafting`, `unfinishedThingDef` `UnfinishedAmmo`.
- **`AdvancedAmmoRecipeBase`:** adds `researchPrerequisite` `CE_AdvancedAmmo` and `skillRequirements` Crafting 6.
- **Work type.** Recipes carry no work type themselves. It comes from the bench's DoBill work giver: AMC's `DoBillsCNCMachine` is Smithing, priorityInType 75; vanilla `TableMachining` is Smithing. CE's `DoBillsAmmoBench` (Smithing 60, `AmmoBench`) is not needed for AMC ammo.

### How AMC's 56 recipes use them

- **Parents and overrides.** All 56 use `AdvancedAmmoRecipeBase`. None sets its own `recipeUsers`, research, skill or unfinished thing, so benches come **only** from the injector.
- **Products per bill.**

  | Products per bill | Recipes |
  |---|---|
  | 100 | 5 |
  | 50 | 8 |
  | 25 | 2 |
  | 10 | 19 |
  | 5 | 10 |
  | 1 | 12 |

- **Ingredients.** Steel always; FSX in 46 recipes; ComponentIndustrial in many; Plasteel for APDS types. `Ammo_406mm2A3_Nuclear` also needs a vanilla `Shell_AntigrainWarhead`.
- **Work amounts.** From 9360 (57 mm AP ×10) to 145200 (600 mm HE ×1).
- **Examples:**

  | Recipe | Ingredients | workAmount |
  |---|---|---|
  | `MakeAmmo_20x138mm_AP` | Steel 84, FSX 6 → 100 | 14800 |
  | `MakeAmmo_152mm2A65_HE` | Steel 88, ComponentIndustrial 1, FSX 13 → 1 | 14600 |
  | `MakeAmmo_406mm2A3_Nuclear` | Steel 440, ComponentIndustrial 5, FSX 20, Shell_AntigrainWarhead 1 → 1 | 144600 |

- **Standalone.** `Standalone/Patches/Chemfuel.xml` already turns every FSX ingredient and filter entry in those 46 recipes into Chemfuel with unchanged counts. None of AMC's recipes uses Prometheum; only the fabricator's material list did, and the patch removes it.

---

## 7. Defs CE supplies that this loop needs

The "AMC names it" column comes from grepping `$AMC/Common/Defs` and `Source/AbsolutelyMoreCannons/Shared`.

| Def type | defName | Purpose | Named by AMC Common XML / Shared C#? | Standalone stand-in exists? | Recommendation |
|---|---|---|---|---|---|
| JobDef | `ReloadTurret` | pawn reloads a turret | no / no | no | own name allowed (e.g. `AMC_ReloadTurret`) |
| JobDef | `ReloadAutoLoader` | pawn fills an autoloader | no / no | no | own name allowed |
| JobDef | `ReloadWeapon`, `GiveAmmo`, `EquipFromInventory` | handheld / inventory | no | no | not needed |
| WorkGiverDef | `ReloadTurrets` | Hauling, priorityInType 105, Manipulation, nonColonistsCanDo | no | no | own name allowed; keep Hauling 105 for parity |
| WorkGiverDef | `ReloadAutoLoader` | Hauling, priorityInType 106 | no | no | own name allowed |
| WorkGiverDef | `DoBillsAmmoBench` | Smithing at `AmmoBench` | no | no | not needed |
| ThinkTree / Duty patch | `JobGiver_DefenderReloadTurret` prepended to DutyDef `Defend`; `JobGiver_ManTurretsNearSelf/NearPoint` classes swapped for CE versions in DutyDefs | NPC reloading and siege manning | no | no | optional (only matters for NPC-owned AMC turrets) |
| ThinkTree patch | `JobGiver_CheckReload` in `MainColonistBehaviorCore` / drafted trees | handheld guns only (no turret code) | no | no | not needed. **The player's gunner gets no think-tree node: the turret tick orders the reload.** |
| StatDef | `ReloadSpeed` | pawn reload speed; also autoloader `statBases` | **yes** (Autoloader.xml statBases) | yes (no skill or Manipulation factors, unlike CE's) | must keep the name; consider adding the Shooting curve, Manipulation weight and post curve for parity |
| StatDef | `MagazineCapacity`, `ReloadTime` | CE reads magazine size and reload time through stats | no | no | not needed (read props directly) |
| StatDef | `AmmoCaliber` | info-card caliber line | no | no | optional |
| ConceptDef | `CE_AmmoCrafting` | recipe `conceptLearned` | via recipe parent stand-in | yes | keep |
| ConceptDef | `CE_MortarDirectFire` | `spawnedConceptLearnOpportunity` | **yes** (69 refs) | yes | keep |
| ConceptDef | `CE_ReloadManned`, `CE_ReloadAuto`, `CE_AutoLoader` | gizmo tutor tags, looked up with `ConceptDef.Named` | no | no | only if AMC copies the tutor hook; otherwise skip |
| ConceptDef | `CE_Reload`, `CE_ReloadNoMag`, `CE_AmmoSettings` | handheld / settings | no | no | not needed |
| SoundDef | `CE_AutoLoaderAmbient` | fallback autoloader sustainer | no (AMC sets its own sustainers) | no | not needed |
| ThingDef | `UnfinishedAmmo` | recipe unfinished thing | via stand-in recipe parent | yes | keep |
| ThingDef | `AmmoBench` | `CE_AutoEnableCrafting` target | no | no | not needed (only affects the Vulcan stand-in ammo) |
| ResearchProjectDef | `CE_AdvancedAmmo` | advanced recipe prerequisite | via stand-in recipe parent | yes | keep |
| ThingCategoryDef | `Ammo` | parent of `AMCShells` | **yes** | yes | keep |
| AmmoCategoryDef | `ArmorPiercing`, `Sabot`, `ExplosiveAP`, `IncendiaryAP`, `GrenadeHE`, `GrenadeHETF`, `GrenadeIncendiary`, `RocketHEAT`, `Antigrain` | ammo `ammoClass` | **yes** | yes | keep |
| AmmoInjectorOptions | `ammoInjectorOptions` | modded bench mapping | no | no | optional |
| TraderKind patches | tags `CE_Ammo` / `CE_MediumAmmo` / `CE_HeavyAmmo` | trader stock | tags **yes** (inherited) | no | AMC must add its own StockGenerator_Tag patches for Standalone |
| KeyBindingDef | none found in CE Defs for this loop | | | | none |
| Translation keys | all `CE_*` keys listed in sections 1–4 | UI text | **no** Keyed entries in AMC, and no `Translate("CE_…")` in Shared or Standalone C# | | AMC writes its own keys and text |

**What AMC Shared C# uses from the ammo comp:** `CompAmmoUser` with `UseAmmo`, `MagSize`, `CurMagCount` (read and written: cook-off sets it to 0), `CurrentAmmo` and `SelectedAmmo` (TurretModeSwap). It also uses `JobDefOf.ManTurret` (vanilla). The Standalone comp must keep these member names.

---

## 8. Edge cases a tester should try (CE's behaviour)

1. **Gunner dies or is downed mid-reload.** The job ends and the turret's "reloading" flag clears. The magazine is unchanged, unless a type switch had already unloaded it; in that case it is empty and the old rounds are on the floor. The carried stack drops with the pawn. [code; drop is inferred]
2. **The only ammo stack is forbidden.** No one reloads; the job fail reason is "no viable ammo". Unforbidding it brings a hauler. [code]
3. **Ammo type switched while a reload job is under way.** The job continues with the stack it carries. If that type differs from what is loaded, the turret unloads and loads it; the turret still counts as "not full" (selected ≠ loaded), so another job follows and swaps again. [inferred from code]
4. **Switching ammo on a manned turret mid-fight.** The gunner keeps firing the old type until empty, or until Reload is clicked. Idle haulers may come and swap it earlier. [code]
5. **Switching ammo on an empty unmanned turret next to a loaded autoloader** (replace off). The autoloader refuses, because the turret's `CurrentAmmo` still names the old type. A colonist must reload it. [code]
6. **Autoloader replace on, next to a turret of a different calibre.** The turret's selected ammo is overwritten with an ammo it cannot use, and haulers then look for that ammo. This is a CE bug worth not copying. [code]
7. **Autoloader loses power mid-cycle.** The countdown freezes and the turret stays "Reloading" and cannot fire until power returns. [code]
8. **Turret switched off or unpowered, autoloader powered.** The autoloader still feeds it. [code]
9. **Turret minified with rounds and reinstalled.** The rounds are kept, with no free refill. **Deconstructed:** the rounds drop as items. **Destroyed:** the rounds are lost, and AMC's cook-off comp handles the explosion. [code; minify inferred]
10. **Autoloader destroyed while full.** One stack drops and immediately takes 0–100 damage. It may cook off: shells with `detonateProjectile` explode, small calibres just flash. **Autoloader deconstructed:** an undamaged stack drops. [code]
11. **Save and load mid-reload.**
    - Turret: `isReloading`, `ticksUntilAutoReload`, `count`, `currentAmmo`, `selectedAmmo` and `tryReloadOn` are saved.
    - Autoloader: `ticksToComplete`, `TargetTurret` and `shouldReplaceAmmo` are saved, so the cycle resumes.
    - The pawn's job resumes; its toils are rebuilt and the finish action is re-attached. [code; the job-resume detail is inferred]
12. **Two colonists try to reload the same turret.** The turret reservation (one pawn) blocks the second. They can share one big ammo stack (partial reservations). [code]
13. **Turret forbidden.** No colonist reloads it, not even its own gunner, and autoloaders skip it. [code]
14. **Turret on fire.** Colonists refuse ("turret is on fire"); NPC defenders do not. [code]
15. **Ammo stack cooking off near a turret.** Reload jobs ignore that stack and abort if it starts cooking off before pickup. [code]
16. **Unmanned turret with a partial magazine, colonists idle.** A hauler tops it up. Next to a loaded autoloader it is topped up every ~5 s while not aiming. [code]
17. **Player builds a turret on a temporary (non-home) map.** It gets a free full magazine on first spawn. [code]
18. **Enemy or ally turret.** It starts full; the player sees no ammo gizmos (unless in dev mode). Allied colonists may reload allied turrets. [code]
19. **Mannable turret with an adjacent autoloader.** While the turret is manned, the tick path uses the gunner, but `TryOrderReload` tries the autoloader first, so the autoloader wins when it can. [code]
20. **Selecting a different ammo set on a half-full autoloader.** The contents drop on the floor at once. [code]

---

## Leave out: CE-only systems AMC will not have

- Pawn inventory, bulk and weight, loadouts (`CompInventory`, `TakeInventory`, `TryPickupAmmo`, `MagsLeft`, `JobGiver_CheckReload`, `JobGiver_UpdateLoadout`).
- Crouch jobs (`JobDefExtensionCE.isCrouchJob`) and suppression.
- Multiplayer sync attributes.
- `IJobDriver_Tactical`.
- `CompApparelReloadable` partial unloads and `partialUnloadAmmoDef`; AMC uses neither.
- Underbarrel weapons.
- `CompAffectedByFacilities` autoloader links; AMC autoloaders have no `CompFacility`.
- The generic-ammo generalizer (it needs CE's sets).
- Modded-bench injector options (optional).
- Starting-pawn ammo, `ThingSetMaker_*EnabledAmmo` and the global trade-price transpiler.
- `MagazineCapacity` / `ReloadTime` stat plumbing.
