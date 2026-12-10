# Phase 3 (ammo loop) research: AMC inventory for Standalone mode

Read-only research, 2026-12-04, AMC branch `testing` @ 56275a4, RimTestHarness `main` @ 8060e22.
`$AMC` = `.../RimWorld/Mods/AbsolutelyMoreCannonsCE`, `$K` = `$AMC/Source/AbsolutelyMoreCannons/Standalone`,
`$S` = `$AMC/Source/AbsolutelyMoreCannons/Shared`, `$RTH` = `.../RimWorld/Mods/RimTestHarness`, CE = workshop 2890901044.
Counts come from scripts that parse every XML file under `Common/Defs` and `Standalone/Defs` (comments and
`.bak`/`.disabled` files excluded) and from greps over `Shared/`. "Inferred" marks anything not verified by reading the
exact code/def.

---

## 1. The kernel today, for ammo

### `Comps/CompAmmoUser.cs` — `public class CompAmmoUser : ThingComp`
Holds the magazine of a gun. Empty when made; only `ResetAmmoCount` fills it (only the harness calls it); the verb
drains it. No gizmos, no reload, no unload, no `turret` back-reference, no ticking.

Private state (saved in `PostExposeData` under keys `curMagCount`, `currentAmmo`, `selectedAmmo`; CE saves `count`,
`currentAmmo`, `selectedAmmo`, `tryReloadOn`):
- `private int curMagCount` (CE: `private int curMagCountInt`)
- `private AmmoDef currentAmmoInt` — commented: shared `CompTurretModeSwap` reads it by name. **Must keep this exact name,
  instance, non-public, declared on `CompAmmoUser` itself.** (CE: `protected`.)
- `private AmmoDef selectedAmmo` (CE: `protected`)

Public members:
- `CompProperties_AmmoUser Props { get; }`
- `virtual AmmoSetDef CurAmmoSet { get; }` = `Props.ammoSet`
- `bool UseAmmo { get; }` = `CurAmmoSet != null` (CE also checks the ammo-system setting)
- `bool HasMagazine { get; }` = `Props.magazineSize > 0` (CE: `MagSize > 0`, MagSize from stat `MagazineCapacity`)
- `int MagSize { get; }` = `Props.magazineSize`
- `int CurMagCount { get; set; }` — setter clamps negative to 0 (CE ignores a negative value and updates inventory)
- `bool HasAmmo { get; }` = `!UseAmmo || curMagCount > 0` — **different meaning from CE** (CE: the holder's inventory has
  ammo of the set; always false on a turret gun)
- `AmmoDef CurrentAmmo { get; set; }` — get falls back to the set's first ammo (CE returns null when `!UseAmmo`)
- `virtual AmmoDef SelectedAmmo { get; set; }` — get falls back to `CurrentAmmo` (CE: plain field; setter also sets current
  ammo when the gun has no magazine)
- `ThingDef CurAmmoProjectile { get; }` — projectile of the loaded ammo's link; null if none (CE falls back to the verb's
  default projectile)
- `override void Initialize(CompProperties props)` — sets `currentAmmoInt` to the set's first ammo
- `void ResetAmmoCount(AmmoDef newAmmo = null)` — optional ammo switch (current + selected), then full magazine
- `bool TryReduceAmmoCount(int ammoCount = 1)`
- `override void PostExposeData()`

Placeholder / absent vs CE (CE members that phase 3 needs or that tools look for): `turret` field, `LoadAmmo(Thing, bool)`,
`TryUnload(...)`, `TryStartReload()`, `TryMakeReloadJob()`, `EmptyMagazine`, `FullMagazine`, `MissingToFullMagazine`,
`ReloadTime`, `SelectedAmmoProjectile`, `CanBeFiredNow`, `Notify_ShotFired`, `CompGetGizmosExtra` (ammo selection /
reload gizmo `Command_Reload`), `IsReloading` (absent in CE too).

### `Comps/CompAmmoListUser.cs` — `public class CompAmmoListUser : CompAmmoUser { }`
Empty ("Behaviour: phase 3"). CE's is `CompAmmoListUser : CompVariableAmmoUser : CompAmmoUser` with
`UsableAmmoSets` (ammo set + `additionalAmmoSets`, honouring `similarTo` and skipping sets whose first ammo is
`menuHidden`), `public AmmoSetDef SelectedAmmoSet` (saved), `CurAmmoSet => SelectedAmmoSet`, `RegenSelectedAmmo()`,
a "select ammo set" gizmo (float menu), and unloading the magazine to the ground when the set changes.

### Fire-modes comp: `Comps/CompFireModes.cs` — `public class CompFireModes : ThingComp`
- `CompProperties_FireModes Props { get; }`, `FireMode CurrentFireMode { get; set; }`, `AimMode CurrentAimMode { get; set; }`,
  `PostExposeData()` (keys `currentFireMode`, `currentAimMode`). No gizmo (later phase), no effect on bursts yet.
  Not an ammo concern; listed because the task asked.

### `Things/Building_TurretGunCE.cs` — `public class Building_TurretGunCE : Building_TurretGun`
Vanilla turret plus accessors for shared code. Ammo-related: `Thing Gun { get; }`, `CompAmmoUser CompAmmo { get; }`
(`gun?.TryGetComp<CompAmmoUser>()`), `CompFireModes CompFireModes { get; }`, `override string GetInspectString()` (adds
`AMC_Standalone_Magazine` "Magazine: cur / size (ammo)" and `AMC_Standalone_NoAmmo` when the verb cannot fire a shot).
Others: `CompFireArc`, `MannableComp`, `NonSnapTurretExtension NonSnapExtension`, `bool NonSnap`,
`float NonSnapTurretRot { get; set; }` (property — known kind mismatch with shared field lookups, phase 4),
`float DeltaAngle`, `bool IsMortarOrProjectileFliesOverhead`, `new TurretTop top { get; }`,
`new int burstWarmupTicksLeft { get; set; }`, pass-through overrides `Tick`, `BeginBurst`, `BurstComplete`, `DrawAt`.
Absent vs CE: `isReloading` (CE: `public bool` field, saved), `TryOrderReload(bool)`, `TryReloadViaAutoLoader()`,
`EmptyMagazine`, `FullMagazine`, `Reloadable`, `AutoReloadableMagazine`, ammo gizmos (CE yields the gun comp's
gizmos when player-controlled or DevMode), unload on `DeSpawn` (CE: `if (mode == (DestroyMode)4) compAmmo?.TryUnload()`;
4 is `Deconstruct` in the 1.7 enum order, so CE drops the magazine on deconstruction only — inferred from the enum order), first-spawn free magazine for non-player / non-home-map turrets (CE `SpawnSetup`:
`if (!everSpawned && (!Map.IsPlayerHome || Faction != OfPlayer)) compAmmo?.ResetAmmoCount()`).

### `Things/Building_AutoloaderCE.cs` — `public class Building_AutoloaderCE : Building { }`
Empty shell ("behaviour comes in phase 3"). AMC's three autoloader defs spawn as plain buildings with a
`CompAmmoListUser` that does nothing. CE's version (for reference of what "same player controls" means): public fields
`CompAmmoUser CompAmmoUser`, `bool shouldReplaceAmmo`, `int ticksToCompleteInitial`, `int ticksToComplete`,
`bool isReloading`, `Building_Turret TargetTurret`, `ModExtension_AutoLoaderGraphics graphicsExt`, power/dormant/
initiatable/mannable comps; `isActive`, `TargetAmmoUser`, `ShouldBeOn()`, `CanReplaceAmmo(CompAmmoUser)`,
`SpawnSetup` (registers in a map component `AutoLoaderTracker`), `DeSpawn`, `DropAmmo(bool)`, `GetGizmos()`
(reload/select-ammo `Command_Reload`, "drop ammo", "force reload", "replace ammo on/off" toggle, 3 DEV gizmos), `Tick()`,
`DrawAt` (fill bar), `GetInspectString`, `TurretsToReload()` (8-way adjacent things), `TryActiveReload()`,
`StartReload(CompAmmoUser, bool continued)` (time = turret `ReloadTime` seconds / autoloader stat `ReloadSpeed`),
`ReloadFinalize()` (swap ammo by unloading the turret if types differ; whole-magazine or one-at-a-time transfer).
Colonists fill it through CE's `WorkGiver_ReloadAutoLoader` / `JobDriver_ReloadAutoLoader` (job def `ReloadAutoLoader`,
work type Hauling, priority 106). CE gizmo icons `UI/Buttons/CE_AutoLoader_*` are CE textures.

### `Things/AmmoThing.cs` — `public class AmmoThing : ThingWithComps { }`
Empty. (CE's `AmmoThing` handles cook-off when burning/destroyed, `detonateProjectile`, inspect/description.) The 64
ammo defs all use it.

### `Data/AmmoDefs.cs`
- `AmmoDef : ThingDef` — `AmmoCategoryDef ammoClass; bool isMortarAmmo; bool menuHidden; ThingDef detonateProjectile;
  ThingDef cookOffProjectile; SoundDef cookOffSound; SoundDef cookOffTailSound; float cookOffSpeed = 1f;
  float cookOffFlashScale = 1f;` (data only)
- `AmmoSetDef : Def` — `List<AmmoLink> ammoTypes; bool isMortarAmmoSet; string similarTo;` (`similarTo` deliberately a
  string, never resolved)
- `AmmoCategoryDef : Def` — `string labelShort; bool advanced;`
- `AmmoLink` — `AmmoDef ammo; ThingDef projectile; void LoadDataFromXmlCustom(XmlNode)` (`<Ammo_X>Bullet_X</Ammo_X>`)

### `Data/CompProperties.cs` (ammo-related classes, every field)
- `CompProperties_AmmoUser : CompProperties` — `AmmoSetDef ammoSet; int magazineSize; float reloadTime = 1f;`
  compClass `CompAmmoUser`. **Missing vs CE:** `bool reloadOneAtATime` (no AMC def sets it: 0 uses), `int
  AmmoGenPerMagOverride`, `bool throwMote`, `float loadedAmmoBulkFactor` (none set by AMC).
- `CompProperties_AmmoListUser : CompProperties_AmmoUser` — `List<AmmoSetDef> additionalAmmoSets = new()`; compClass
  `CompAmmoListUser`. Missing vs CE: `List<AmmoSpawnOption> ammoSpawnOptions` (not set by AMC).
- `CompProperties_FireModes` — `int aimedBurstShotCount = -1; bool aiUseBurstMode; bool noSingleShot; bool noSnapshot;
  AimMode aiAimMode`.
- `CompProperties_ExplosiveCE` (ammo explosion when destroyed; AMC XML sets it on no ammo — see section 4),
  `CompProperties_Fragments`, `CompProperties_Charges`, `CompProperties_FireArc`, `CompProperties_CIWSImpactHandler`
  (not ammo-loop).

### `Data/DefExtensions.cs` — `ModExtension_AutoLoaderGraphics : DefModExtension`
`GraphicData fullGraphic; GraphicData halfFullGraphic; GraphicData emptyGraphic; SoundDef reloadingSustainer;
SoundDef reloadCompleteSound;` — data only, nothing reads it. CE's also has `List<string> allowedTurrets`,
`List<string> allowedTurretTags` (AMC XML sets neither). Also here: `ThingDefExtensionCE { bool MenuHidden; }` (turret
guns, data only).

### `Util/AmmoUtility.cs` — `public static class AmmoUtility`
Only `static float GetExplosionArmorPenetration(this ProjectileProperties props)`. CE's `AmmoUtility` has much more
(not used by shared code).

### `Util/CE_ThingDefOf.cs` — `public static class CE_ThingDefOf`
`static ThingDef Fragment_Large { get; }`, `static ThingDef Mote_BigExplode { get; }` (looked up by name each time). No
`AmmoBench` (CE's injector uses `CE_ThingDefOf.AmmoBench` for the plain `CE_AutoEnableCrafting` tag).

### `Verbs/Verb_LaunchProjectileCE.cs` — how it uses the comp
`CompAmmoUser CompAmmo { get; }` (= `EquipmentSource?.TryGetComp<CompAmmoUser>()`); `int AmmoPerShot { get; }`
(`VerbPropertiesCE.ammoConsumedPerShotCount`, min 1); `override ThingDef Projectile { get; }` (default projectile when
`!UseAmmo`, else `CurAmmoProjectile`, null + one `Log.ErrorOnce` when the set has no link for the loaded ammo);
`bool HasAmmoForShot { get; }` (`CurMagCount >= AmmoPerShot`); `override bool Available()` (= base && HasAmmoForShot:
the empty-magazine gate); `TryCastShot()` calls `TryReduceAmmoCount(AmmoPerShot)` before launching. Nothing asks for a
reload when the magazine empties (CE: `TryOrderReload` from the turret tick and after a burst).

---

## 2. Shared code that touches ammo, magazines, reloading, autoloaders or recipes

`grep` of `Shared/*.cs` for `CompAmmo|AmmoDef|AmmoSet|CurMagCount|MagSize|LoadAmmo|Reload|isReloading|Autoloader|
AmmoListUser|RecipeDef|tradeTags` (case-sensitive) hits **20 files**; a case-insensitive `ammo|reload|recipe` adds 7
more that only carry the word (preserve-ammo, settings, logger). Nothing in `Shared/` (or `BackendCE/`, or shared
`Patches/`) mentions autoloaders, `tradeTags`, `tradeability` or stock generators. No `Backend.Type(...)` lookup names an
ammo type except `Backend.Type("CompAmmoUser")` (2 sites, CompTurretModeSwap).

### 2a. Files that use backend ammo members (5)

| File | Gameplay |
|---|---|
| `CompTurretModeSwap.cs` | Direct/indirect swap replaces the turret; reads the old gun's magazine count and loaded ammo and writes them into the new gun's comp (no items spawned). |
| `CompTurretAmmoCookOff.cs` | Damage/fire can cook off the loaded magazine: explosion scaled by `CurMagCount/MagSize`; empties the magazine; removes a magazine stack spilled around a destroyed turret (`RemoveSpilledAmmoAround`; the CE source of the spill was not traced). |
| `TurretStatusOverlayDrawer.cs` | Blinking NO_AMMO icon (AMC texture `Things/Icons/NO_AMMO`) when `UseAmmo && MagSize > 0 && CurMagCount <= 0`, AMC turrets only. |
| `CompTurretSprayDiscipline.cs` | Remembers the loaded ammo when it marks a target ineffective; re-tries when the ammo changes (so ammo switching feeds this feature). |
| `HarmonyPatches.cs` | Diagnostics/log lines only (around 504-510, 652-661, 760-774): prints magazine, "reloading", HasAmmo. |

### 2b. Every member used, compile-time vs by-name, against the kernel today

Compile-time uses (the Standalone build compiles, so every one exists; listed for meaning differences):

| Site | Member used | Kind | Kernel today |
|---|---|---|---|
| CookOff 157, Overlay 68, Spray 152 | `CompAmmoUser` type via `TryGetComp<CompAmmoUser>()` on the gun | type | present; subclass `CompAmmoListUser` also matches `TryGetComp` |
| CookOff 48/173, Spray 148/152 | `CurrentAmmo` get | property | present; returns first ammo of the set when none set (CE: null when `!UseAmmo`) |
| CookOff 161, Overlay 72 | `MagSize` get | property | present (Props, not a stat) |
| CookOff 162, Overlay 72 | `CurMagCount` get | property | present |
| CookOff 178 | `CurMagCount = 0` set | property | present (clamps <0) |
| Overlay 72 | `UseAmmo` get | property | present (no ammo-system setting) |
| Spray 146-148, Overlay 67, CookOff 156 | `Building_TurretGunCE.CompAmmo`, `.Gun` | property | present |
| `CompAmmoCapacitor.cs` 453 | `thingDef is AmmoDef` | type test | present (kernel `AmmoDef`; no shared class shadows the name — checked) |

By-name (reflection/string) uses — the table that matters:

| # | Site | Lookup (exact call) | Expects | Kernel today | CE today |
|---|---|---|---|---|---|
| 1 | ModeSwap 521, 561 | `Backend.Type("CompAmmoUser")`, then comp found by `GetType()==t \|\| t.IsAssignableFrom` | type | present and equal | present |
| 2 | ModeSwap 527 | `GetProperty("CurMagCount")` (public instance), `GetValue` | property get | present and equal | present |
| 3 | ModeSwap 534 | `GetField("currentAmmoInt", Instance\|NonPublic)` on `CompAmmoUser` | non-public instance **field** declared on `CompAmmoUser` | present and equal (private) | present (protected) |
| 4 | ModeSwap 567/572 | `GetProperty("CurrentAmmo").SetValue` | property with setter | present and equal | present |
| 5 | ModeSwap 568/573 | `GetProperty("SelectedAmmo").SetValue` | property with setter | present and equal | present |
| 6 | ModeSwap 569/576 | `GetProperty("CurMagCount").SetValue` | property with setter | present and equal | present |
| 7 | ModeSwap 570/575 | `GetProperty("MagSize").GetValue` | property get | present and equal | present |
| 8 | ModeSwap 352 | turret `GetProperty("Gun")` | property | present and equal | present |
| 9 | HarmonyPatches 504 | comp with `GetType().FullName == Backend.FullName("CompAmmoUser")` | exact type | present; **an autoloader's `CompAmmoListUser` never matches** (same in CE) | same |
| 10 | HarmonyPatches 507 | `AccessTools.PropertyGetter(t, "CurMagCount")` | property | present and equal | present |
| 11 | HarmonyPatches 508 | `AccessTools.PropertyGetter(t, "IsReloading")` | property | **absent** (falls back to `false`) | absent too (`docs/TODO.md` 23) |
| 12 | HarmonyPatches 509 | `AccessTools.PropertyGetter(t, "HasAmmo")` | property | present, **different meaning** (magazine > 0) | inventory-based, false on turrets |
| 13 | HarmonyPatches 654/659 (`DiagnoseTargetingFailure`, gun comps, `GetType().Name == "CompAmmoUser"`) | `GetProperty("HasAmmo"/"CurMagCount", Public\|Instance)` | property | present (HasAmmo meaning differs) | present |
| 14 | HarmonyPatches 760-774 (same diagnostics) | `HasAmmo`, `UseAmmo`, `CurMagCount` on comps of the **turret** (not the gun) | property | present, but the comp lives on the gun, so the loop never finds it — dead in both backends | dead |

Result: 0 ammo members of the wrong kind; 1 absent (`IsReloading`, diagnostic, absent in CE too); 1 present with a
different meaning (`HasAmmo`, diagnostic only); 1 lookup that can never match (#14). The ammo carry-over of a mode swap
(#1-#8) works against the kernel today. Constraints this puts on phase 3: keep `currentAmmoInt` as a non-public instance
field declared on `CompAmmoUser` (not moved into a base class: `GetField` with `NonPublic` does not see a base class's
private field); keep `CurrentAmmo`, `SelectedAmmo`, `CurMagCount` as properties with setters; a swap that restores
`CurMagCount` directly bypasses any reload state the kernel adds (e.g. an `isReloading` flag on the old turret is lost,
inferred harmless since the turret is replaced).

Same files, non-ammo by-name lookups the Outcome already assigns to phase 4 (for completeness): `NonSnapTurretRot`
looked up as a field (ModeSwap 197, 373; `CompTurretSmoker` ~602) where the kernel has a property; `burstCooldownTicksLeft`
with public-only flags (ModeSwap 485, 503; `docs/TODO.md` 14); `forcedTarget` (Instance|NonPublic, ModeSwap 412/430) is
vanilla's protected field: present.

Test tooling by-name (RimTestHarness, not shared code):

| Harness site | Lookup | Expects | Kernel today |
|---|---|---|---|
| `TurretCommands.CompAmmo` / `MagCount` / `AddCeInfo` | turret `CompAmmo`; comp `CurMagCount`, `MagSize`, `HasMagazine`, `CurrentAmmo`, `SelectedAmmo`, `UseAmmo`, `CurAmmoSet`; set `ammoTypes`, link `ammo` | field or property (`Reflect.Member`) | all present |
| `turret_ammo` | `ResetAmmoCount(AmmoDef)` | method | present |
| `AddCeInfo` 96 and `VanillaProbe.InfoFor` 70 | turret `isReloading` | field or property (`Reflect.GetterOrNull`) | **absent** (query shows nothing; telemetry flag 8 never set) |
| `CeProbe` 93 (CE only) | turret `isReloading` via `FieldRefAccess` | **field** | n/a in Standalone |
| `CeProbe` 112 (CE only) | `CompAmmoUser.LoadAmmo(Thing, bool)` → `reload` event | method, exact params | **absent**; the vanilla probe hooks nothing for reload ("No `reload` events") |

### 2c. Files that touch recipes / ammo defs without backend ammo members (fabricator family, 14)
`CompAmmoCapacitor.cs` (+`AmmoCraftTicket`), `CompProperties_AmmoCapacitor.cs`, `ITab_AmmoCapacitor.cs`,
`ITab_AmmoCapacitorUpgrades.cs`, `JobDriver_HaulToAmmoCapacitor.cs`, `WorkGiver_HaulToAmmoCapacitor.cs`,
`JobDriver_UpgradeAmmoCapacitor.cs`, `WorkGiver_UpgradeAmmoCapacitor.cs`, `CompFabricatorEye.cs`,
`CompFabricatorThoughts.cs`, `FabricatorModuleExtension.cs`, `FabricatorTopicDef.cs`, `MapComponent_FabricatorBubbles.cs`,
`DevAgentBridge.cs` (HTTP `/capacitor/*` endpoints). Only backend-touching line: `r.products[0].thingDef is AmmoDef`
(CompAmmoCapacitor 453). Everything else is vanilla (`RecipeDef`, `IngredientCount`, `ResourceCounter`, `ThingOwner`,
`GenPlace`, `JobDef` by name `AMC_Job_HaulToAmmoCapacitor` / `AMC_Job_UpgradeAmmoCapacitor` via `GetNamedSilentFail`).

### 2d. Ammo-named but no ammo member (8)
`CompTurretPreserveAmmo.cs`, `CompProperties_TurretPreserveAmmo.cs`, `TurretPreserveAmmoExtension.cs`,
`CompTurretPrioritizeClosest.cs` (read the preserve-ammo toggle; the behaviour lives in CE-only
`BackendCE/HarmonyPatches_PreserveAmmo.cs`, phase 4), `CompProperties_TurretAmmoCookOff.cs` (numbers only),
`CompTurretBarrel.cs` (lines 189, 212) and `CompTurretFCS.cs` (line 94): fallback icon
`ContentFinder<Texture2D>.Get("UI/Buttons/Reload", true)` — **a CE texture** (`CE/Textures/UI/Buttons/Reload.png`), reached
only if an AMC icon is missing, but with `reportFailure: true` it would log in Standalone. Relevant to the "no CE textures"
check (it is C#, not XML). `AMCSettings.cs`, `AMCLogger.cs`: text only.

---

## 3. The Ammo Fabricator

**What it is.** `AMC_AmmoFabricator` (`Common/Defs/ThingDefs_Buildings/AmmoFabricator.xml`): 7x4 `Building`
(thingClass vanilla `Building`, ticker Normal), cost 500 Steel, 100 Plasteel, 12 ComponentIndustrial, 4 ComponentSpacer,
1 AIPersonaCore; 1200 W power, flickable, breakdownable, glower; research `AMC_AmmoFabricator`
(`Common/Defs/ResearchProjectDef/RP_AMC.xml`, 2500, prerequisite `Fabrication`, bench `MultiAnalyzer`); placeWorker
`PlaceWorker_PreventInteractionSpotOverlap`; heat 0.3/tick while working.
- **Inputs:** an internal "capacitor" store per material (dictionary, not items): colonists haul raw materials into it
  (WorkGiver `AMC_WorkGiver_HaulToAmmoCapacitor`, Hauling, priority 78 → job `AMC_Job_HaulToAmmoCapacitor`) up to
  per-material targets the player sets with +/- steps (default 75), capped by `baseMaxStorage` 3000 × upgrade × module
  multipliers. Material list (`CompProperties_AmmoCapacitor.materials`): Steel 1.0, Plasteel 4.0, Uranium 3.0,
  ComponentIndustrial 15 (no substitution), ComponentSpacer 75 (no substitution), Shell_AntigrainWarhead 0, FSX 1.0
  (fuel), Chemfuel 0.25 (fuel), Prometheum 1.0 (fuel). Optional substitution within a category by equivalence value.
- **Tickets:** `AmmoCraftTicket` = a `RecipeDef` + count (one-shot) or continuous with min/max thresholds against the map's
  stored count (`map.resourceCounter.GetCount(ammo)`). One ticket crafts at a time; ingredients are consumed from the
  capacitor at batch start; work = `recipe.WorkAmountTotal(null)`, progress per tick = `workSpeedFactor` 4 × upgrade
  speed × module multiplier for that ammo's caliber.
- **Outputs:** `recipe.products` spawned as item stacks at the output cell (`outputCellOffset` (-2,0,-2), fallbacks);
  rebate roll refunds part of the ingredients into the capacitor.
- **Upgrades:** 4 levels in XML (speed 1.25-2.75, storage 1.2-2.0, rebate chance/percent), each needs hauled materials
  then crafting work by a colonist (WorkGiver `AMC_WorkGiver_UpgradeAmmoCapacitor`, Crafting, priority 95, min skill
  6-12 → job `AMC_Job_UpgradeAmmoCapacitor`).
- **Modules:** items `AMC_Module_CannonFocus`, `AMC_Module_SpaceOptimizer`
  (`Common/Defs/ThingDefs_Items/Items_FabricatorModules.xml`, `FabricatorModuleExtension`: caliber tier by mm parsed from
  the ammo defName/label/category label, or `matchedCategories`), hauled in by the same haul job; crafted by recipes
  `AMC_Make_Module_*` at FabricationBench/TableMachining/CNCmachine (+ArtilleryMachining if that mod is active).
- **UI:** inspector tabs `ITab_AmmoCapacitor` (recipe list, tickets, capacitor rows) and `ITab_AmmoCapacitorUpgrades`.
- **Personality:** `CompFabricatorEye` (eye that tracks pawns), `CompFabricatorThoughts` + `MapComponent_FabricatorBubbles`
  + 35 `AbsolutelyMoreCannons.FabricatorTopicDef` (`Common/Defs/FabricatorTopics/FabricatorTopics_Ammo.xml`).
- Defs: `AMC_AmmoFabricator`; JobDefs and WorkGiverDefs in `Common/Defs/JobDefs/Jobs_AmmoCapacitor.xml`; research in
  `RP_AMC.xml`; modules and their recipes in `Items_FabricatorModules.xml`; topics in `FabricatorTopics_Ammo.xml`.

**How it decides which ammo it can make.** `CompAmmoCapacitor.AllAmmoRecipes` (static, cached on first use): every
`RecipeDef` in the database whose `products[0].thingDef is AmmoDef` and that has ingredients, sorted by product label.
It does **not** read `recipeUsers`, `tradeTags`, ammo sets, research (`researchPrerequisite` is ignored, so
`CE_AdvancedAmmo` does not gate it), or skill requirements. Ingredient lookup: `IsFixedIngredient ? FixedIngredient :
filter.AllowedThingDefs.FirstOrDefault()`; count `GetBaseCount()`. In CE mode the list is every CE + AMC ammo recipe;
in Standalone mode it is AMC's 56 ammo recipes (plus any recipes phase 3 adds for the 8 stand-in cartridges, which will
appear automatically).

**CE-specific dependencies.**
- Type: `AmmoDef` (backend; kernel has it).
- Defs: `FSX`, `Prometheum` in the material list (CE items) — removed in Standalone by `Standalone/Patches/Chemfuel.xml`;
  AMC recipes' FSX ingredients are replaced by Chemfuel at the same count (so in Standalone a recipe needs N Chemfuel
  where CE needs N FSX; in CE, Chemfuel substitutes FSX at 0.25 — a 4x fuel-value difference between modes, already
  decided in phase 2).
- Everything else is vanilla: power/flick/breakdown/glower comps, ResourceCounter (ammo is counted: stand-in `AmmoBase`
  sets `resourceReadoutPriority` Middle, and `Ammo` category is a resource-readout root), `Shell_AntigrainWarhead`,
  research prerequisites, textures (AMC `Things/Building/AUTOFABRICATOR*`), jobs and work givers.

**Expected to work in Standalone mode today (by reading; never run).** Nothing found that would stop it: the recipe list
filter matches the kernel `AmmoDef`; the patched recipes have only fixed ingredients present in the material list; output
is plain `AmmoThing` stacks. Caveats: (1) not covered by any test in phase 2; (2) the 8 stand-in cartridges (20x102mm,
30x173mm: M61 Vulcan, GAU-8, small autoloader) have no recipe, so the fabricator cannot make them; (3) its output is
only useful once colonists can reload turrets (phase 3). `DevAgentBridge` (`/capacitor`, `/capacitor/target`,
`/capacitor/deposit`, `/capacitor/ticket`, `/tick`, `/pawns/forcehaul`, `/spawn`) can already drive a fabricator cycle in
either mode over 127.0.0.1:8765.

---

## 4. AMC's XML for this phase

### Turret gun ammo-user comps
56 `CombatExtended.CompProperties_AmmoUser` entries, one per turret gun ThingDef, in 43 files; 0 on abstract defs. Fields
used: only `magazineSize` (56; 1-1500; most common 1 ×12, 100 ×7, 50 ×5), `reloadTime` (56; 0.5-60 s; 1 ×33, 5 ×10,
0.5 ×6), `ammoSet` (56; 43 distinct sets). `reloadOneAtATime`: 0 uses (appears only in
`Turret_XML_Documentation.md`). No `AmmoGenPerMagOverride`, `throwMote`, `loadedAmmoBulkFactor`.
Other gun/turret comps present: `AbsolutelyMoreCannons.CompProperties_TurretAmmoCookOff` 43, `CombatExtended.
CompProperties_FireModes` 23, `AbsolutelyMoreCannons.CompProperties_TurretPreserveAmmo` 13.
Example `Common/Defs/ThingDefs_Buildings/Autocannons/30mmFV510.xml`, `Turret_30mmFV510_Weapon`:
```xml
<li Class="CombatExtended.CompProperties_AmmoUser">
  <magazineSize>100</magazineSize>
  <reloadTime>5</reloadTime>
  <ammoSet>AmmoSet_30x170mm_Shells</ammoSet>
</li>
```

### The three autoloaders (`Common/Defs/ThingDefs_Buildings/Autoloader.xml`)
Abstract parent `AMC_AutoloaderBase` (ParentName `BuildingBase`): thingClass `CombatExtended.Building_AutoloaderCE`,
ticker Normal, drawer MapMeshAndRealTime, PassThroughOnly, fillPercent 0.5, pathCost 42, `canOverlapZones` false,
statBases MaxHitPoints 300, WorkToBuild 1800, Mass 20, Flammability 0.5, **`ReloadSpeed` 5** (stand-in stat), designation
category Security, `thingCategories Inherit="false"`. No `placeWorkers`, no `inspectorTabs`, no interaction cell, not
rotatable-specific (Graphic_Multi).

| defName | size | cost | research | magazineSize | reloadTime | ReloadSpeed | power W | ammoSet + additionalAmmoSets |
|---|---|---|---|---|---|---|---|---|
| `AMC_Autoloader_Small` | 2x2 | Steel 200, ComponentIndustrial 5 | HeavyCannons, Fabrication | 6000 | 9.2 | 5 | 300 | `AmmoSet_20x138mm_Shells` + 12: 20x102mmVulcan, 20x139mm, 25x137mm, 30x165mm, 30x170mm, **30x173mmNATO (stand-in)**, 30x184mm, 37x249mm, 40x365mm, 57mmOQF, 75mmLEIG18, 75mmPAK40 |
| `AMC_Autoloader_Medium` | 3x2 | Steel 300, ComponentIndustrial 6 | HeavyCannons, Fabrication | 800 | 9.8 | 5 | 600 | `AmmoSet_88mmFLAK41_Shells` + 12: 76mmOtomelaraC, 90mmM26, 100mmBS3, 100mmModel1953, 105mmL7A3, 106mmM40, 120mmTAK120, 122mm2A12, 127mmMark16, 127mmSKC34, 127mmTypeC, 128mmPAK44 |
| `AMC_Autoloader_Large` | 4x3 | Steel 400, ComponentIndustrial 10 | Howitzers | 300 | 9.8 | 2.5 | 1000 | `AmmoSet_150mmKC36_Shells` + 6: 150mmSIG33, 152mm2A65, 155mmGCT, 203mmSKC34, 406mm2A3_indirect, 600mmKarlGerat_indirect (233mm commented out) |

Each has `CombatExtended.ModExtension_AutoLoaderGraphics` with `fullGraphic` = `halfFullGraphic` = `emptyGraphic` = its own
texture (`Things/Building/Autoloader/AutoloaderS|M|L`, Graphic_Multi, 6x6), `reloadingSustainer`
(`AMC_AutoloaderS_loading` / `AMC_AutoloaderM_loading` ×2) and `reloadCompleteSound` (`AMC_Turret_Small_Reload` /
`AMC_Turret_Medium_Reload` ×2) — all AMC SoundDefs (`Common/Defs/SoundDefs/Others.xml`), and a `CompPowerTrader`.
Coverage: every turret gun ammo set is in some autoloader list except the 10 `*_indirect_Shells` sets of 75mmLEIG18,
76mmOtomelaraC, 100mmModel1953, 120mmTAK120, 122mm2A12, 127mmMark16, 127mmTypeC, 150mmSIG33, 152mm2A65, 155mmGCT (their
ammo items are the same as the direct sets', and CE's autoloader matches the turret by ammo item, not by set — inferred
to still work for those turrets). `Autoloader stats notes.txt` beside it is a design note, not a def.

### Ammo item defs
**64** concrete `CombatExtended.AmmoDef` ThingDefs: 56 AMC (`Common/Defs/Ammo/*.xml`, 33 caliber files) + 8 stand-ins
(`Standalone/Defs/StandIns/Ammo_20x102mm.xml`, `Ammo_30x173mm.xml`). Chains: 63 → `MediumAmmoBase` → `AmmoBase`;
1 (`Ammo_406mm2A3_Nuclear`, via `Ammo406mm2A3Base`) → `HeavyAmmoBase` → `AmmoBase`. thingClass `CombatExtended.AmmoThing`
for all 64. Comps: `CompProperties_Forbiddable` 64 (from AmmoBase), vanilla `CompProperties_Explosive` 1; no
`CompProperties_ExplosiveCE` on ammo.
- `tradeTags` (resolved through inheritance; `MediumAmmoBase`/`HeavyAmmoBase` reset with `Inherit="False"`):
  `CE_AmmoInjector` 64, `CE_AutoEnableTrade` 64, `CE_MediumAmmo` 63, `CE_HeavyAmmo` 1, `CE_40K_HeavyAmmo` 4 (stand-in
  20x102mm), `CE_AutoEnableCrafting_CNCmachine` 56, `CE_AutoEnableCrafting_TableMachining` 56,
  `CE_AutoEnableCrafting_ArtilleryMachining` 56 (`MayRequire="AMandRP10.ND"` on the `<li>`, on 32 caliber base defs),
  plain `CE_AutoEnableCrafting` 8 (stand-ins). `CE_Ammo` (in AmmoBase) is reset away: 0 defs.
- `thingCategories`: 33 per-caliber categories (32 AMC `Ammo<caliber>Shells` under `AMCShells` → stand-in `Ammo`;
  stand-ins `Ammo20x102mmNATO`, `Ammo30x173mmNATO` under `AmmoHighCaliber` → `Ammo`; `Ammo` → vanilla `Weapons`).
- `ammoClass`: GrenadeHE 20, ExplosiveAP 12, Sabot 8, GrenadeIncendiary 7, ArmorPiercing 6, GrenadeHETF 4,
  IncendiaryAP 3, RocketHEAT 2, Antigrain 1, `AMC_Guided` 1 (AMC's own; the other 9 are stand-ins).
- `cookOffProjectile` set on 23; `detonateProjectile` on 41; `isMortarAmmo` true 39, false 17, unset 8.
- `stackLimit`: 25 ×45, 150 ×8, 1000 ×5, 750 ×2, 500 ×2, 200 ×2.
- `MarketValue` in statBases: 56 (all AMC), 3.09 to 5788.56; **missing on the 8 stand-ins** (CE leaves it to the recipe;
  without a recipe, inferred to fall to the stat default / 0 in Standalone).
- `menuHidden`, `destroyOnDrop`: set by no def (stand-in AmmoBase leaves the game defaults: `menuHidden` false,
  `destroyOnDrop` false). `tradeability` None on all 64 (from AmmoBase; CE's injector raises it to All in code).
- No `MayRequire` on any ammo def itself.
Example `Common/Defs/Ammo/155mmGCT.xml`:
```xml
<ThingDef Class="CombatExtended.AmmoDef" Name="Ammo155mmGCTBase" ParentName="MediumAmmoBase" Abstract="True">
  <tradeTags>
    <li>CE_AutoEnableTrade</li>
    <li>CE_AutoEnableCrafting_CNCmachine</li>
    <li>CE_AutoEnableCrafting_TableMachining</li>
    <li MayRequire="AMandRP10.ND">CE_AutoEnableCrafting_ArtilleryMachining</li>
  </tradeTags>
  <thingCategories><li>Ammo155mmGCTShells</li></thingCategories>
  <stackLimit>25</stackLimit> ...
</ThingDef>
<ThingDef Class="CombatExtended.AmmoDef" ParentName="Ammo155mmGCTBase">
  <defName>Ammo_155mmGCT_HE</defName>
  <statBases><MarketValue>443.28</MarketValue><Mass>46.7</Mass><Bulk>47.73</Bulk></statBases>
  <ammoClass>GrenadeHE</ammoClass>
  <isMortarAmmo>true</isMortarAmmo>
  <detonateProjectile>Bullet_155mmGCT_HE</detonateProjectile>
</ThingDef>
```

### Ammo set defs
**47** `CombatExtended.AmmoSetDef` (46 AMC + `AmmoSet_30x173mmNATO` stand-in); sizes: 1 ammo ×15, 2 ×26, 3 ×2, 4 ×4;
`isMortarAmmoSet` true on 45; `similarTo` (string) on 8. 64 distinct ammo items across sets; 25 items belong to more
than one set (direct + indirect pairs share items). Example (`155mmGCT.xml`):
```xml
<CombatExtended.AmmoSetDef>
  <defName>AmmoSet_155mmGCT_Shells</defName>
  <ammoTypes><Ammo_155mmGCT_HE>Bullet_155mmGCT_HE</Ammo_155mmGCT_HE></ammoTypes>
  <isMortarAmmoSet>true</isMortarAmmoSet>
</CombatExtended.AmmoSetDef>
```

### Ammo recipe defs
**56** concrete, all `ParentName="AdvancedAmmoRecipeBase"`, all in `Common/Defs/Ammo/*.xml`. defName is always
`Make` + ammo defName (**0 exceptions**; that is the name CE's injector requires). Every AMC ammo has exactly one; the 8
stand-ins have none. 1 product each (counts: 1 ×12, 5 ×10, 10 ×19, 25 ×2, 50 ×8, 100 ×5). `recipeUsers`: none set
(inherits the base's empty `<recipeUsers />`: no bench offers them unless an injector adds them). `researchPrerequisite`:
none set on the recipes; all inherit `CE_AdvancedAmmo` and `skillRequirements Crafting 6` from the base. workAmount set on
every recipe (9360-145200). No `MayRequire`. Ingredient shapes (all fixed single-def filters, `fixedIngredientFilter`
matches): Steel+ComponentIndustrial+FSX 34; Steel+FSX 11; Steel 5; Steel+Plasteel 5; Steel+ComponentIndustrial+FSX+
Shell_AntigrainWarhead 1. FSX appears in 46 recipes → Chemfuel in Standalone (`Chemfuel.xml` lists the 46 by defName).
Example (`155mmGCT.xml`):
```xml
<RecipeDef ParentName="AdvancedAmmoRecipeBase">
  <defName>MakeAmmo_155mmGCT_HE</defName>
  <label>make 155mm M795 (HE) ammo x1</label>
  <ingredients> Steel 94, ComponentIndustrial 1, FSX 22 </ingredients>
  <fixedIngredientFilter> Steel, ComponentIndustrial, FSX </fixedIngredientFilter>
  <products><Ammo_155mmGCT_HE>1</Ammo_155mmGCT_HE></products>
  <workAmount>18800</workAmount>
</RecipeDef>
```
(ingredients abbreviated; each is `<li><filter><thingDefs><li>X</li></thingDefs></filter><count>N</count></li>`.)

### The 5 non-ammo recipes (work in Standalone today: they list `recipeUsers` themselves)
| defName | file | product | recipeUsers | research |
|---|---|---|---|---|
| `AMC_Make_FCS_Basic` | `ThingDefs_Items/Items_FCS.xml` | AMC_FCS_Basic | FabricationBench, TableMachining, CNCmachine, ArtilleryMachining (MayRequire AMandRP10.ND) | Automated_FCS |
| `AMC_Make_FCS_Advanced` | same | AMC_FCS_Advanced | FabricationBench, CNCmachine, ArtilleryMachining (MayRequire) | Automated_FCS_2 |
| `AMC_Make_FCS_Spacer` | same | AMC_FCS_Spacer | FabricationBench | Automated_FCS_2 |
| `AMC_Make_Module_CannonFocus` | `ThingDefs_Items/Items_FabricatorModules.xml` | AMC_Module_CannonFocus | FabricationBench, TableMachining, CNCmachine, ArtilleryMachining (MayRequire) | Machining |
| `AMC_Make_Module_SpaceOptimizer` | same | AMC_Module_SpaceOptimizer | same as above | Machining |
`CNCmachine` also lists `AMC_Make_FCS_Basic`/`_Advanced` in its own `<recipes>`.

### WorkGiverDefs / JobDefs AMC defines
JobDefs: `AMC_Job_HaulToAmmoCapacitor`, `AMC_Job_UpgradeAmmoCapacitor` (`Jobs_AmmoCapacitor.xml`), `AMC_Job_LoadTurretFCS`
(`Jobs_TurretFCS.xml`). WorkGiverDefs: `AMC_WorkGiver_HaulToAmmoCapacitor` (Hauling 78), `AMC_WorkGiver_UpgradeAmmoCapacitor`
(Crafting 95), `AMC_WorkGiver_LoadTurretFCS` (Hauling 80), and `DoBillsCNCMachine` (`ThingDefs_Buildings/CNCmachine.xml`,
vanilla `WorkGiver_DoBill`, **Smithing** 75, fixedBillGiverDefs CNCmachine — so ammo bills at the CNC machine, once
injected, are done by Smithing pawns; at TableMachining by vanilla's Smithing giver). None for turret reload or autoloader filling (CE
supplies `ReloadTurrets` WorkGiver (Hauling 105, `nonColonistsCanDo`), `ReloadAutoLoader` (Hauling 106), JobDefs
`ReloadTurret`, `ReloadAutoLoader`, and think-tree patches `Humanlike.xml`/`AllDrafted.xml` for
`JobGiver_DefenderReloadTurret`/`JobGiver_CheckReload`).

### Traders, stock generators, thing set makers, scenario parts
AMC defines **none** (no `TraderKindDef`, `StockGenerator`, `ThingSetMakerDef`, `ScenPart`, in `Common/Defs`,
`Standalone/Defs`, `Patches`, `Standalone/Patches`). In CE mode ammo reaches traders through CE's own patch
`CE/Patches/Core/TraderKindDefs/TraderKinds.xml` (`StockGenerator_Tag` for `CE_Ammo`, `CE_MediumAmmo`, `CE_HeavyAmmo` on
`Base_Outlander_Standard`, `Caravan_Outlander_BulkGoods|PirateMerchant|Exotic|CombatSupplier`,
`Orbital_BulkGoods|PirateMerchant|Exotic|CombatSupplier`; e.g. CombatSupplier caravan: MediumAmmo 30-60 count, 3-6 defs,
Cheap; HeavyAmmo 10-15, 4-6 defs) plus the injector setting `tradeability` All. Neither exists in Standalone, so today
no trader stocks or buys AMC ammo (tradeability None also blocks selling to traders).

### Research gating ammo
Only `CE_AdvancedAmmo` (all 56 recipes, via the base; stand-in in `Standalone/Defs/StandIns/Misc.xml`: 1200, Industrial,
HiTechResearchBench, prerequisite PrecisionRifling, CE's tree position X 13 / Y 5.30). Fabricator: `AMC_AmmoFabricator`.
Autoloaders: HeavyCannons + Fabrication (S, M), Howitzers (L). Turrets: their own AMC projects.

### Stand-in defs relevant to ammo (`Standalone/Defs/StandIns/`, Standalone only)
- `AmmoBases.xml`: `AmmoBase` (AmmoDef, AmmoThing, Item, resourceReadout Middle, MaxHitPoints 100, Beauty -5,
  Flammability 1, DeteriorationRate 2, stackLimit 5000, Forbiddable comp, `alwaysHaulable`, tradeTags
  `CE_AmmoInjector`+`CE_Ammo`, **tradeability None**, ticker Normal, cookOff defaults, techLevel Industrial; no
  `menuHidden`/`destroyOnDrop`), `MediumAmmoBase` (tags `CE_AmmoInjector`, `CE_MediumAmmo`, Inherit=False),
  `HeavyAmmoBase` (`CE_AmmoInjector`, `CE_HeavyAmmo`), `BaseBulletCE`, `BaseFragment`, `BaseExplosiveBullet`,
  `AmmoRecipeBase` (GeneralLaborSpeed, Cook effect, Recipe_Machining, allowMixingIngredients, workAmount 10000, Crafting,
  learn 0.5, targetCountAdjustment 20, **empty `recipeUsers`**, conceptLearned `CE_AmmoCrafting`, unfinishedThingDef
  `UnfinishedAmmo`), `AdvancedAmmoRecipeBase` (+ `CE_AdvancedAmmo`, Crafting 6).
- `Misc.xml`: ThingCategoryDefs `Ammo` (parent Weapons, resourceReadoutRoot), `AmmoHighCaliber`, `Ammo20x102mmNATO`,
  `Ammo30x173mmNATO`; ConceptDefs `CE_MortarDirectFire`, `CE_AmmoCrafting`; ResearchProjectDef `CE_AdvancedAmmo`; ThingDef
  `UnfinishedAmmo` (UnfinishedBase, vanilla UnfinishedComponent texture).
- `Ammo_20x102mm.xml`: 4 cartridges `Ammo_20x102mmNATO_AP|Incendiary|HE|Sabot` (Mass 0.254, Bulk 0.34, stack 1000, tags
  `CE_AutoEnableTrade`, `CE_AutoEnableCrafting`, `CE_40K_HeavyAmmo`), `Base20x102mmNATOBullet` + 4 projectiles. Comment:
  "The cartridges' recipes come with the crafting work of a later phase." No ammo set (AMC's own
  `AmmoSet_20x102mmVulcan` in `Common/Defs/Ammo/20x102mmVulcan.xml` uses these items).
- `Ammo_30x173mm.xml`: `AmmoSet_30x173mmNATO` (4 links, similarTo AmmoSet_Autocannon), 4 cartridges (Mass 0.837,
  Bulk 1.22, stack 150, tags `CE_AutoEnableTrade`, `CE_AutoEnableCrafting`), 4 projectiles. Same "recipes later" comment.
- `AmmoCategories.xml`: the 9 CE ammo categories. `Stats.xml`: `ReloadSpeed` (PawnCombat, default 1, no hide flag —
  `docs/TODO.md` 24) among others.
- `Standalone/Patches/Chemfuel.xml`: 46 recipes FSX→Chemfuel; fabricator FSX/Prometheum entries removed.
  `ProjectileTextures.xml`: projectile art only.
- Absent: any stand-in RecipeDef for the 8 cartridges; `AmmoBench`; trader stock; reload/autoloader WorkGiverDefs/JobDefs.

CE's own recipes for the two stand-in families (for the decision in section 7): `MakeAmmo_20x102mmNATO_AP`
(AmmoRecipeBase, Steel 104 → 200, work 12480), `_Incendiary` (Advanced, Steel 104 + Prometheum 10 → 200, 14400), `_HE`
(Advanced, Steel 104 + FSX 19 → 200, 18000), `_Sabot` (Advanced, Steel 64 + Uranium 12 + Chemfuel 12 → 200, 13600);
`MakeAmmo_30x173mmNATO_AP` (Steel 168 → 100, 20160), `_Incendiary` (Steel 168 + Prometheum 19, 24400), `_HE` (Steel 168 +
FSX 35, 30800), `_Sabot` (Steel 94 + Uranium 22 + Chemfuel 22, 22600); none set `recipeUsers` (CE's injector puts them on
`AmmoBench` through the plain `CE_AutoEnableCrafting` tag).

---

## 5. Workbenches named by AMC ammo `tradeTags`

How CE reads them (decompiled `CombatExtended.AmmoInjector.InjectAmmos`): only ammo used by some weapon's ammo set
(`IsWeapon` and tradeable / generateAllowChance > 0 / `TurretGun` weapon tag / unique) is processed; `CE_AmmoInjector` →
`menuHidden = destroyOnDrop = !(ammo system on || isMortarAmmo)`; `CE_AutoEnableTrade` → `tradeability = All`
(`CE_AutoEnableTrade_<Tradeability>` also accepted); for any crafting tag it looks up `RecipeDef "Make"+defName`
(error if missing); `CE_AutoEnableCrafting` → `CE_ThingDefOf.AmmoBench`; `CE_AutoEnableCrafting_<bench>` →
`DefDatabase<ThingDef>.GetNamed(bench)` (error if missing); also `AmmoInjectorOptions.benchesByTag` defs. All AMC turret
guns carry the `TurretGun` weapon tag (33 override `weaponTags` with TurretGun + Artillery_BaseDestroyer, rest inherit
from `BaseTurretGun`), so all 64 ammo defs are processed in CE mode.

| Tag / bench | AMC ammo defs | Where the bench def is |
|---|---|---|
| `CE_AutoEnableCrafting_CNCmachine` | 56 | **AMC** (`Common/Defs/ThingDefs_Buildings/CNCmachine.xml`, Building_WorkTable_HeatPush, research Machining) |
| `CE_AutoEnableCrafting_TableMachining` | 56 | **base game** (`Data/Core/Defs/ThingDefs_Buildings/Buildings_Production.xml`) |
| `CE_AutoEnableCrafting_ArtilleryMachining` | 56 (tag only when mod `AMandRP10.ND` is active) | **only another mod** ("Artillery Machine", packageId `AMandRP10.ND`; not installed here — only Fortifications/Highfleet patches mention it) |
| `CE_AutoEnableCrafting` (plain → `AmmoBench`) | 8 (the stand-in 20x102mm/30x173mm cartridges) | **only CE** (`CE/Defs/ThingDefs_Buildings/Buildings_Production.xml`) |

All 56 AMC ammo defs carry CNCmachine + TableMachining + (ArtilleryMachining), so none depends only on a CE bench.
**8 ammo defs depend only on a CE bench** (AmmoBench): `Ammo_20x102mmNATO_AP|Incendiary|HE|Sabot`,
`Ammo_30x173mmNATO_AP|Incendiary|HE|Sabot` — and they have no recipe in Standalone at all yet. Today in Standalone mode
**no bench offers any ammo recipe** (empty `recipeUsers`, no injector), so the fabricator is the only producer.

---

## 6. Test tooling for this phase

Harness commands (`$RTH/README.md` plus `Commands.cs`; `select` and `camera` are registered but not in the README):
`spawn_thing` (ammo stacks next to a turret, `count` clamped to stackLimit), `spawn_pawn`, `draft`, `order_job`
(any JobDef by name, targetId or cell, `count`; reports `reachable`), `tick n`, `query_things` (pawn `curJob`; turret
block: `ammo.{magCount, magSize, hasMagazine, currentAmmo, selectedAmmo, useAmmo, ammoSet}`, `isReloading` when the
type has it, warmup/cooldown; `deep` adds the inspect string), `turret_ammo` (fills via `ResetAmmoCount`: a bypass, not a
reload), `man_turret`, `turret_order_attack`, `turret_mode_swap`, `turret_fire_mode`, `defs`, `def_dump`
(ThingFilters print empty, `docs/TODO.md` 16), `get_static` (static then instance fields/properties along a dotted path;
no method calls), `debug_action`/`list_debug_actions`/`choose_option`/`windows` (debug menus and FloatMenus only),
`select`, `save_game`/`load_save`, `power`, `set_debug` (godMode etc.), telemetry (`events` type `reload`,
`turret_timeline`, `telemetry_sql`). AMC's own `DevAgentBridge` (127.0.0.1:8765, both payloads): `/capacitor`,
`/capacitor/recipes|target|deposit|ticket|substitute|stepsize|upgrade|module`, `/spawn`, `/tick`, `/pawns`,
`/pawns/forcehaul`, `/map/things`.

Missing, per scenario:
- (a) colonist reloads an empty turret on their own: spawn turret + ammo stack + colonist, tick, read `ammo.magCount` and
  pawn `curJob` — possible today. Missing: setting work priorities / enabling the Hauling work type for the reload
  WorkGiver (no `work_priority` command; quicktest colonists' defaults unknown — inferred they usually have Hauling);
  a way to assert the job def by name works via `query_things`. Kernel must expose `isReloading` for the timeline flag.
- (b) player switches ammo and old rounds are unloaded: needs a command to set `SelectedAmmo` (or click the ammo gizmo):
  **no gizmo-click command exists**; `turret_ammo` sets current+selected and refills, which skips the unload. Needs e.g.
  `turret_select_ammo` (by name, `SelectedAmmo` setter + the kernel's "order reload") or a generic `gizmo` command;
  then `query_things` near the turret to find the dropped stack.
- (c) autoloader reloads a turret: spawn autoloader adjacent to turret; needs a way to fill the autoloader (a
  `turret_ammo`-like command on the autoloader's comp — `turret_ammo` refuses non-turrets: "not a CE or AMC Standalone
  turret" — or a colonist haul job), and to set its selected ammo / "replace" toggle without gizmos. Missing.
- (d) bench offers and completes an ammo bill: **no bill command** (add bill to `BillStack`, read bills, read a bench's
  `AllRecipes`); `get_static` cannot call `AllRecipes`. `def_dump` of the bench ThingDef shows `recipes` only if a field
  (`AllRecipes` is a cached property, inferred not dumped). Needs `bench_recipes`/`add_bill` commands.
- (e) trader stocks ammo: no trader command; `debug_action` may spawn a trade caravan / orbital trader through incident
  menus (inferred), but there is no way to read its stock. Needs a `trader_stock` command (generate stock for a
  `TraderKindDef` with `StockGenerator`s, list defs/counts) — a pure def-level check could also run
  `TraderKindDef.WillTrade` / `StockGenerator.HandlesThingDef` per ammo def.
- (f) fabricator completes a cycle: possible through DevAgentBridge `/capacitor/*` + `/tick` (spawn fabricator with power,
  deposit materials, add ticket, tick, find output stacks), or through harness `spawn_thing` + colonists hauling; the
  harness has no capacitor command of its own.

Telemetry `reload`: CE probe hooks `CompAmmoUser.LoadAmmo(Thing ammo, bool emptyMag)` (postfix `Post_LoadAmmo`, event
`reload`, id = turret holding the gun, f1 = magazine after, detail = ammo|gun). The vanilla probe (the one installed in
Standalone mode) has **no reload hook** ("No `reload` events") and reads the reloading flag from an `isReloading`
field-or-property on the turret type. For a kernel reload to show up, the kernel should provide
`AbsolutelyMoreCannons.Standalone.CompAmmoUser.LoadAmmo(Thing, bool)` (same name and parameter list as CE, so the CE hook
body can be reused) and `Building_TurretGunCE.isReloading` (field to match CE; the vanilla probe accepts either), and the
harness vanilla probe needs a new postfix on the kernel `LoadAmmo`, resolved by name like the turret type.

Gate leftovers that belong to phase 3 (from the phase 2 Outcome and `docs/TODO.md`):
1. `save-load` current-ammo check is weak (passes with the default ammo): load a non-default ammo first ("at the start of
   phase 3").
2. Swap the stand-in drift probe `Bullet_20x138mm_AP` (explosive) for a real `BulletCE` def, e.g.
   `Bullet_20x139mm_APDS` (exists, inherits `BulletCE` from `BaseBulletCE`) — "phase 3's gate work".
3. "No CE textures" static check (texture/icon paths in `Common/Defs` and `Standalone/Defs` vs `Common/Textures`,
   base-game allow-list, `ProjectileTextures.xml` replacements) — "during phases 3-4". Note the C# fallback
   `UI/Buttons/Reload` (CE texture) in `CompTurretBarrel` 189/212 and `CompTurretFCS` 94, and that a kernel autoloader
   must not reuse CE's `UI/Buttons/CE_AutoLoader_*` icons.
4. The verb's "ammo set has no projectile for the loaded ammo" path becomes a real test once out-of-set ammo can be
   loaded.
5. Pinned numbers in `phase2.matrix.json` (431 ThingDefs, 47 ammo sets, 61 recipes, 59 research, Harmony counts 59/52)
   must be updated in the same commit as new defs/patches (e.g. 8 recipes → 69; new JobDefs/WorkGiverDefs; injector
   or reload patches).
6. Plan decision 6: ammo `menuHidden`/`destroyOnDrop` flags.
7. Recipe ingredient parity cannot be compared by `def_dump` (ThingFilter private fields, `docs/TODO.md` 16).
8. Harness deferred findings that bite here: `turret_ammo` `ResetAmmoCount` unguarded on a backend lacking it;
   `man_turret` leaves the game paused; `standalone_fire.mjs` `/ammo/i` inspect check is loose; `ROUNDS_PER_SHOT` is 1.
9. `docs/TODO.md` 24: stand-in `ReloadSpeed` (and Bulk, AimingAccuracy) shows on every item/pawn; phase 3 makes
   `ReloadSpeed` meaningful (autoloader statBases 5 / 2.5, pawn reload time in CE).
10. `docs/TODO.md` 23: `IsReloading` lookups that find nothing (shared diagnostics, `BackendCE/TurretTargetingOverlay.cs`
    209).

---

## 7. Open decisions for the plan

1. **Ammo `menuHidden` / `destroyOnDrop`.** Phase 2 left them at game defaults (false) in the stand-in `AmmoBase`
   (CE: true in XML, cleared in code by the injector for every used ammo when the ammo system is on). Options: (a) keep
   defaults: equals CE's effective state for all 64 AMC ammo (all are in turret sets with `TurretGun` guns); vanilla
   never reads `AmmoDef.menuHidden`, only a kernel port of `CompAmmoListUser.IsUsableAmmoSet` would; (b) copy CE's XML
   and clear in the injector: mirrors CE, more code, no visible gain. Parity: `parity.ignore.json` already lists
   tradeability/menuHidden as values CE changes in code. Design/Outcome: "phase 3 decides".
2. **Ammo only CE benches can make (8 stand-in cartridges, plain `CE_AutoEnableCrafting` → `AmmoBench`).** Options:
   (a) map the plain tag to an AMC/vanilla bench in Standalone (e.g. CNCmachine or TableMachining) — simplest; (b) add a
   stand-in `AmmoBench` def (a CE building: would need AMC art/text, and the "known risk" of name clashes); (c) override
   the stand-ins' tags in `Standalone/Defs` to `CE_AutoEnableCrafting_CNCmachine` + `_TableMachining` like AMC's own
   ammo; (d) fabricator only. Design says the injector "reads the same tags" (Analogue) and stand-ins carry "CE's values".
3. **Recipes for the two stand-in families.** Needed by 2 and by the fabricator (and to give them a market value).
   Options: copy CE's 8 recipes (names `MakeAmmo_20x102mmNATO_*`, `MakeAmmo_30x173mmNATO_*`, values above) with
   Prometheum/FSX → Chemfuel as `Chemfuel.xml` does; AP uses `AmmoRecipeBase` (no research) in CE. The stand-in files
   already say "recipes come with the crafting work of a later phase". Pinned recipe count changes 61 → 69.
4. **Free ammo for non-player turrets.** CE gives a full magazine once, on first spawn, to turrets not owned by the
   player or not on a player home map, and never refills unmanned ones; the kernel gives none (an enemy or quest AMC
   turret is harmless in Standalone today). Options: copy CE's first-spawn rule (inferred: the "Same" intent of the
   design); or infinite ammo for non-player. Design and Outcome say nothing explicit.
5. **Fabricator Standalone-specific work.** By reading, none beyond phase 2's patch; open: whether to accept the 4x
   fuel-value gap (Chemfuel replaces FSX 1:1 in recipes while CE substitutes Chemfuel at 0.25), and to add a test.
   Design: "Unchanged; FSX/Prometheum → Chemfuel | Same".
6. **Trader stock injection.** CE's stock lives in CE's patch on vanilla `TraderKindDef`s (tags `CE_MediumAmmo`,
   `CE_HeavyAmmo`, `CE_Ammo` with counts above). Options: a `Standalone/Patches` file adding the same
   `StockGenerator_Tag` entries (but `Patches/` are not translated and must not name CE classes — `StockGenerator_Tag`
   is vanilla, so fine) plus the injector setting `tradeability`; or code that adds stock generators at load. Decide
   which traders and counts (CE's numbers were tuned for all CE ammo, not just AMC's 64).
7. **Injector mechanics.** Where it runs (after defs load, e.g. `StaticConstructorOnStartup` or a
   `DefsLoaded`-time hook), and that it must add recipes to benches' `AllRecipes` cache (CE's `ToggleRecipeOnBench`), honour
   the `MayRequire` tag on ArtilleryMachining (the tag is absent unless the mod is active, so the bench always exists when
   the tag does), and log like CE when a `Make<ammo>` recipe or bench is missing.
8. **Unload on deconstruct.** CE's turret `DeSpawn` drops the magazine on deconstruction (mode 4, inferred `Deconstruct`);
   the kernel loses it. `CompTurretAmmoCookOff.RemoveSpilledAmmoAround` removes a magazine stack "spilled" by a lethal hit
   (what spills it in CE was not traced). Decide whether the kernel unloads, and when.
9. **Reload trigger model.** CE: turret tick asks for reload every `TicksBetweenAmmoChecks` and after bursts
   (`TryOrderReload`: autoloader first, then the manning pawn); unmanned turrets are reloaded by the `ReloadTurrets`
   WorkGiver (Hauling 105); "opportunistic reload" settings. Decide which of these the kernel copies (design: "empty turrets
   request a reload automatically"), and whether the kernel needs its own WorkGiverDef/JobDef (new defs in
   `Standalone/Defs`, under AMC names) and think-tree patches for manned/drafted reload.
10. **`isReloading` and `LoadAmmo(Thing, bool)` names.** Choose CE's names and kinds (field `isReloading` on the turret,
    method `LoadAmmo(Thing, bool)`) so the harness and future shared code work unchanged in both modes.
11. **Autoloader scope.** CE's autoloader includes `AutoLoaderTracker` (map component), `similarTo` / generic-ammo set
    expansion (kernel keeps `similarTo` a string: decide to ignore it), fill-level graphics (AMC's three graphics are
    identical, so only the fill bar matters), "replace ammo" toggle, drop ammo, force reload, DEV gizmos,
    `reloadOneAtATime` transfer (no AMC def uses it), `allowedTurrets`/`allowedTurretTags` (unused by AMC). AMC icons
    are needed for every gizmo.
12. **`HasAmmo` meaning.** Kernel `HasAmmo` (magazine > 0) differs from CE's (inventory). Only diagnostics read it today;
    decide before shared code starts relying on it.
13. **`ReloadSpeed` stat visibility** (`docs/TODO.md` 24) once it starts to matter.
