# What AMC's XML asks of Combat Extended

Generated 2026-12-04 from the working tree at branch `testing` (game 1.7.5028 rev893, CE modVersion 16.7.4.0). Nothing in the repository was modified. Everything below is produced by scripts in `<scratch, not kept>/xmltools/` unless a line says "inferred" or "read from decompiled source".

Paths: `$AMC` = `<RimWorld>/Mods/AbsolutelyMoreCannonsCE`, `$CE` = `<workshop>/294100/2890901044`, `$CORE` = `<RimWorld>/Data/Core`.

## Headline numbers

| | |
|---|---|
| Distinct CE classes named in AMC XML | **28** (27 in namespace `CombatExtended`, 1 in `ProjectileImpactFX`); no other namespace of CombatExtended.dll is named |
| CE classes used without being named (type implied by the containing field) | 3: `AmmoLink`, `SecondaryDamage`, `TravelingShellProperties` |
| More CE classes reached only through CE-defined parents | 5: `AmmoThing`, `BulletCE`, `CompProperties_CIWSImpactHandler`, `CompCIWSImpactHandler_Projectile`, `ThingDefExtensionCE` |
| CE enums used | 2: `AimMode` (AimedShot), `RecoilPattern` (Mounted) |
| Textual occurrences of the two prefixes in loaded `.xml` | 744 = 686 parsed nodes + 47 closing tags of def-type elements + 11 inside comments; all are type names, none in `Patches/` |
| ParentName values not defined in AMC | 16: **8 CE-defined** (10 CE nodes counting chain links), 8 Core-defined |
| CE-only defs referenced | **44 from AMC-written XML** (40 through typed def fields, 4 through string fields) **+ 3 more through CE parents = 47**; their transitive closure inside CE is 140 defs, or 59 if `similarTo` links are not followed |
| References that resolve nowhere | 2, both gated by MayRequire/MayRequireAnyOf (`ArtilleryMachining`, `FT_transformer`) |
| Typed walk of all 600 concrete AMC defs with CE present | 0 unknown fields, 0 unresolved classes, 0 missing parents |

## Findings most likely to shape the plan

1. **AMC leans on CE-defined ammo content, not only CE classes.** `AmmoSet_20x102mmVulcan` links CE's four `Ammo_20x102mmNATO_*` items to AMC projectiles; its four projectiles inherit CE's `Base20x102mmNATOBullet`; `Turret_30mmGAU8Avenger_Weapon` uses CE's whole `AmmoSet_30x173mmNATO` as its `ammoSet` and `AMC_Autoloader_Small` lists it in `additionalAmmoSets`; all three verbs of `Turret_20mmM61Vulcan_Weapon` and of the GAU-8 gun name CE's `Bullet_20x102mmNATO_AP` / `Bullet_30x173mmNATO_AP` as `defaultProjectile`. Stand-ins therefore need two complete CE ammo families (8 ammo defs, 8 projectiles, 2 thing categories, their parents), not just base classes. See 5a and 5d.
2. **Seven `similarTo` references point at CE ammo sets** (`AmmoSet_20x102mmNATO`, `_20x138mmB`, `_20x139mm`, `_25x137mmNATO`, `_30x165mm`, `_30x170mm`, `_40x365mmBofors`). As a Def-typed field each one is a hard cross-reference; following them (and CE's own `similarTo` to `AmmoSet_Autocannon` etc.) is what grows the needed CE def set from 59 to 140. A stand-in `AmmoSetDef` that does not cross-reference `similarTo`, or seven empty stub sets, avoids that.
3. **Three XML shapes need more than a same-named class:** (a) `ammoTypes` entries use `CombatExtended.AmmoLink`'s custom loader (element name = AmmoDef defName, text = projectile ThingDef defName); (b) `casingMoteDefname` / `casingFilthDefname` are plain strings that CE resolves with `DefDatabase.GetNamed` at fire time, so the loader never checks them; (c) CE's `AmmoInjector` finds each ammo's recipe by the name `"Make" + ammoDef.defName` and reads the `CE_AutoEnableCrafting_<benchDefName>` / `CE_AutoEnableTrade` trade tags to wire recipes to benches and set tradeability. Nothing in XML puts AMC's 56 ammo recipes on a bench: `recipeUsers` is non-empty only on the 5 non-ammo recipes (`AMC_Make_FCS_*`, `AMC_Make_Module_*`), and the only `<recipes>` list is 2 entries on `CNCmachine`.
4. **CE-defined parents carry behaviour-relevant content** that a stand-in parent has to reproduce: `AmmoBase` (thingClass `AmmoThing`, `menuHidden`/`destroyOnDrop` True "toggled by AmmoInjector", cook-off defaults, `CE_AmmoInjector` tag), `BaseBulletCE` (thingClass `BulletCE`, CIWS impact-handler comp), `AmmoRecipeBase`/`AdvancedAmmoRecipeBase` (research `CE_AdvancedAmmo`, concept `CE_AmmoCrafting`, `UnfinishedAmmo`), `BaseTurretGun` (`ThingDefExtensionCE` MenuHidden, weaponTags `Gun`/`TurretGun`). Full XML in 4c.
5. Smaller points: AMC redefines 9 defNames that CE also defines (three `*_HE` ammo/bullet/recipe triples; in CE mode AMC's copies replace CE's); three AMC classes named in XML derive from CE classes (`ProjectilePropertiesCE`, `ProjectileCE_Airburst`, `VLSTrajectoryWorker`), and `AbsolutelyMoreCannons.ProjectilePropertiesCE` has the same simple name as the CE class it extends; CE's XML patches touch no AMC def and only two Core ancestors.

## Method and limits (applies to all sections)

- **Inputs.** AMC: the 106 `*.xml` under `$AMC/Common/Defs` (688 top-level nodes) and the 2 under `$AMC/Patches`. `$AMC/LoadFolders.xml` loads `/` and `Common` for v1.7; neither has other `Defs`. The 23 non-`.xml` files under `Common/Defs` (18 `.bak`, 3 `.disabled`, 1 `.md`, 1 `.txt`) also contain CE names but the game only reads `*.xml` (`DirectXmlLoader.XmlAssetsInModFolder`, decompiled), so they are excluded; a plain `grep -r` over the folder counts them and gives larger numbers.
- **CE folders that apply to game 1.7.** `$CE/LoadFolders.xml` declares only `<v1.6>`; `ModContentPack.InitLoadFolders` (decompiled) falls back to the highest declared version not above the running one, so the 1.6 list applies: `/` always, DLC folders only with the DLC active, `ModPatches/*` only with the named mod active. CE has no `1.7/` folder. This report uses `$CE/Defs` (4359 top-level nodes) and `$CE/Patches`; CE's DLC folders were only consulted to explain unresolved names (none were needed).
- **Base game.** `<RimWorld>/Data` contains only `Core` on this machine (no DLC folders installed), so "base game" here means Core (6669 top-level nodes, 5690 defNames). A def that exists only in a DLC would show up as "nowhere"; none did apart from the two MayRequire-gated names.
- **Types.** A small .NET tool (`metadump/`) dumps every type of `Assembly-CSharp.dll`, `CombatExtended.dll` and `$AMC/Payload/CE/AbsolutelyMoreCannons.dll` (base type, abstract flag, fields with declared types and `LoadAlias`, enum members, method names) with System.Reflection.Metadata. Base types and abstract flags below come from that dump; spot checks and all behaviour notes were read from `ilspycmd` output.
- **Inheritance.** `amclib.py` re-implements `Verse.XmlInheritance` from the decompiled 1.7 source (parent choice by load order Core < CE < AMC; child attributes replace the parent's; `li` children append; `Inherit="False"`), then resolves every concrete AMC def through AMC, CE and Core parents.
- **Typed walk.** `amclib.Walker` re-implements `DirectXmlToObject.ObjectFromXml` from the decompiled source: `Class` attribute, field lookup through the type hierarchy (exact, then case-insensitive, then `LoadAlias`), lists, dictionaries, `LoadDataFromXmlCustom`, `System.Type` and enum leaves, Def-typed fields as cross-references. It is the source for sections 2, 3, 5a and 9. Each element keeps the mod and file of the node that wrote it, so counts are of distinct source elements, not of resolved copies, unless stated.
- **Not covered.** What CE does to AMC defs in C# after loading (AmmoInjector, Harmony patches, DefOf lookups) is outside "what the XML asks" and is only mentioned where the XML depends on it by string. CE's conditional patch operations (`PatchOperationConditional`, `CombatExtended.PatchOperationSettingsConditional`) were not executed; their xpaths were evaluated statically (see 4e).

Scripts: `amclib.py` (model), `analyze.py` (sections 1-9), `analyze2.py` (5d), `metadump/` and `xpatheval/` (.NET), `build_report.py`. Decompiled sources for reading: `ce_src/`, `amc_src/`, `dec/`. Re-run with `python3 analyze.py && python3 analyze2.py && python3 build_report.py`.

---

## 1. CE class names used in AMC XML

Method: every parsed node (comments excluded) of AMC's def files and patch files: element names containing a dot, every `Class` attribute, and every leaf text are resolved with the game's `GenTypes.GetTypeInAnyAssembly` rule against the three metadata dumps; a hit whose assembly is CombatExtended is recorded with its position. The "raw text" column is a regex count over file text and so includes closing tags and comments. Simple (unqualified) names cannot resolve to CE types because CE's namespaces are not in `GenTypes.IgnoredNamespaceNames`, so only fully qualified names matter.


### 1a. CE classes named in AMC XML (comments excluded; counted on parsed nodes)

| # | Class | Count (nodes) | Raw text count incl. comments (of which in comments) | Positions | Base type (CE dll metadata) | Abstract |
|---|---|---|---|---|---|---|
| 1 | `CombatExtended.ProjectilePropertiesCE` | 128 | 128 (0) | Defs: Class attr on <projectile> x128 | `Verse.ProjectileProperties` | no |
| 2 | `CombatExtended.AmmoDef` | 87 | 87 (0) | Defs: Class attr on def element <ThingDef> x87 | `Verse.ThingDef` | no |
| 3 | `CombatExtended.CompProperties_AmmoUser` | 56 | 56 (0) | Defs: Class attr on <li> in <comps> x56 | `Verse.CompProperties` | no |
| 4 | `CombatExtended.NonSnapTurretExtension` | 56 | 56 (0) | Defs: Class attr on <li> in <modExtensions> x56 | `Verse.DefModExtension` | no |
| 5 | `CombatExtended.VerbPropertiesCE` | 56 | 56 (0) | Defs: Class attr on <li> in <verbs> x56 | `Verse.VerbProperties` | no |
| 6 | `CombatExtended.ProjectileCE_Explosive` | 50 | 50 (0) | Defs: text of <thingClass> x50 | `CombatExtended.ProjectileCE` | no |
| 7 | `CombatExtended.CompProperties_Fragments` | 47 | 47 (0) | Defs: Class attr on <li> in <comps> x47 | `Verse.CompProperties` | no |
| 8 | `CombatExtended.AmmoSetDef` | 46 | 92 (0) | Defs: def-type element <CombatExtended.AmmoSetDef> x46 | `Verse.Def` | no |
| 9 | `CombatExtended.Verb_ShootCE` | 41 | 41 (0) | Defs: text of <verbClass> x41 | `CombatExtended.Verb_LaunchProjectileCE` | no |
| 10 | `CombatExtended.GunDrawExtension` | 26 | 26 (0) | Defs: Class attr on <li> in <modExtensions> x26 | `Verse.DefModExtension` | no |
| 11 | `CombatExtended.CompProperties_FireModes` | 23 | 23 (0) | Defs: Class attr on <li> in <comps> x23 | `Verse.CompProperties` | no |
| 12 | `CombatExtended.CompProperties_Charges` | 15 | 26 (11) | Defs: Class attr on <li> in <comps> x15 | `Verse.CompProperties` | no |
| 13 | `CombatExtended.Verb_ShootMortarCE` | 15 | 15 (0) | Defs: text of <verbClass> x15 | `CombatExtended.Verb_ShootCE` | no |
| 14 | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 12 (0) | Defs: Class attr on <li> in <comps> x12 | `Verse.CompProperties` | no |
| 15 | `ProjectileImpactFX.EffectProjectileExtension` | 4 | 4 (0) | Defs: Class attr on <li> in <modExtensions> x4 | `Verse.DefModExtension` | no |
| 16 | `CombatExtended.CompProperties_AmmoListUser` | 3 | 3 (0) | Defs: Class attr on <li> in <comps> x3 | `CombatExtended.CompProperties_AmmoUser` | no |
| 17 | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 3 (0) | Defs: Class attr on <li> in <modExtensions> x3 | `Verse.DefModExtension` | no |
| 18 | `CombatExtended.Building_CIWS_CE` | 2 | 2 (0) | Defs: text of <thingClass> x2 | `CombatExtended.Building_Turret_MultiVerbs` | no |
| 19 | `CombatExtended.Building_TurretGunCE` | 2 | 2 (0) | Defs: text of <thingClass> x2 | `RimWorld.Building_Turret` | no |
| 20 | `CombatExtended.CompVerbDisabler` | 2 | 2 (0) | Defs: text of <compClass> x2 | `Verse.ThingComp` | no |
| 21 | `CombatExtended.VerbCIWSProjectile` | 2 | 2 (0) | Defs: text of <verbClass> x2 | `CombatExtended.VerbCIWS`1<CombatExtended.ProjectileCE>` | no |
| 22 | `CombatExtended.VerbCIWSSkyfaller` | 2 | 2 (0) | Defs: text of <verbClass> x2 | `CombatExtended.VerbCIWS`1<RimWorld.Skyfaller>` | no |
| 23 | `CombatExtended.VerbProperties_CIWSProjectile` | 2 | 2 (0) | Defs: Class attr on <li> in <verbs> x2 | `CombatExtended.VerbProperties_CIWS` | no |
| 24 | `CombatExtended.VerbProperties_CIWSSkyfaller` | 2 | 2 (0) | Defs: Class attr on <li> in <verbs> x2 | `CombatExtended.VerbProperties_CIWS` | no |
| 25 | `CombatExtended.AmmoCategoryDef` | 1 | 2 (0) | Defs: def-type element <CombatExtended.AmmoCategoryDef> x1 | `Verse.Def` | no |
| 26 | `CombatExtended.Building_AutoloaderCE` | 1 | 1 (0) | Defs: text of <thingClass> x1 | `Verse.Building` | no |
| 27 | `CombatExtended.CompProperties_FireArc` | 1 | 1 (0) | Defs: Class attr on <li> in <comps> x1 | `Verse.CompProperties` | no |
| 28 | `CombatExtended.MultiBarrelExtension` | 1 | 1 (0) | Defs: Class attr on <li> in <modExtensions> x1 | `Verse.DefModExtension` | no |

Raw-text matches of the two prefixes that are not a known type name: none

Other places the prefixes appear (attributes other than Class, text not equal to a type name): none

Namespaces of CombatExtended.dll touched by name: {'CombatExtended': 27, 'ProjectileImpactFX': 1}

### 1b. Full base chains of the named CE classes

- `CombatExtended.ProjectilePropertiesCE` -> `Verse.ProjectileProperties` [vanilla]
- `CombatExtended.AmmoDef` -> `Verse.ThingDef` [vanilla] -> `Verse.BuildableDef` (abstract) [vanilla] -> `Verse.Def` [vanilla] -> `Verse.Editable` [vanilla]
- `CombatExtended.CompProperties_AmmoUser` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.NonSnapTurretExtension` -> `Verse.DefModExtension` (abstract) [vanilla]
- `CombatExtended.VerbPropertiesCE` -> `Verse.VerbProperties` [vanilla]
- `CombatExtended.ProjectileCE_Explosive` -> `CombatExtended.ProjectileCE` (abstract) -> `Verse.ThingWithComps` [vanilla] -> `Verse.Thing` [vanilla] -> `Verse.Entity` (abstract) [vanilla]
- `CombatExtended.CompProperties_Fragments` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.AmmoSetDef` -> `Verse.Def` [vanilla] -> `Verse.Editable` [vanilla]
- `CombatExtended.Verb_ShootCE` -> `CombatExtended.Verb_LaunchProjectileCE` -> `Verse.Verb` (abstract) [vanilla]
- `CombatExtended.GunDrawExtension` -> `Verse.DefModExtension` (abstract) [vanilla]
- `CombatExtended.CompProperties_FireModes` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.CompProperties_Charges` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.Verb_ShootMortarCE` -> `CombatExtended.Verb_ShootCE` -> `CombatExtended.Verb_LaunchProjectileCE` -> `Verse.Verb` (abstract) [vanilla]
- `CombatExtended.CompProperties_ExplosiveCE` -> `Verse.CompProperties` [vanilla]
- `ProjectileImpactFX.EffectProjectileExtension` -> `Verse.DefModExtension` (abstract) [vanilla]
- `CombatExtended.CompProperties_AmmoListUser` -> `CombatExtended.CompProperties_AmmoUser` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.ModExtension_AutoLoaderGraphics` -> `Verse.DefModExtension` (abstract) [vanilla]
- `CombatExtended.Building_CIWS_CE` -> `CombatExtended.Building_Turret_MultiVerbs` -> `CombatExtended.Building_TurretGunCE` -> `RimWorld.Building_Turret` (abstract) [vanilla] -> `Verse.Building` [vanilla] -> `Verse.ThingWithComps` [vanilla] -> `Verse.Thing` [vanilla] -> `Verse.Entity` (abstract) [vanilla]
- `CombatExtended.Building_TurretGunCE` -> `RimWorld.Building_Turret` (abstract) [vanilla] -> `Verse.Building` [vanilla] -> `Verse.ThingWithComps` [vanilla] -> `Verse.Thing` [vanilla] -> `Verse.Entity` (abstract) [vanilla]
- `CombatExtended.CompVerbDisabler` -> `Verse.ThingComp` (abstract) [vanilla]
- `CombatExtended.VerbCIWSProjectile` -> `CombatExtended.VerbCIWS`1` (abstract) -> `CombatExtended.VerbCIWS` (abstract) -> `CombatExtended.Verb_ShootCE` -> `CombatExtended.Verb_LaunchProjectileCE` -> `Verse.Verb` (abstract) [vanilla]
- `CombatExtended.VerbCIWSSkyfaller` -> `CombatExtended.VerbCIWS`1` (abstract) -> `CombatExtended.VerbCIWS` (abstract) -> `CombatExtended.Verb_ShootCE` -> `CombatExtended.Verb_LaunchProjectileCE` -> `Verse.Verb` (abstract) [vanilla]
- `CombatExtended.VerbProperties_CIWSProjectile` -> `CombatExtended.VerbProperties_CIWS` (abstract) -> `CombatExtended.VerbPropertiesCE` -> `Verse.VerbProperties` [vanilla]
- `CombatExtended.VerbProperties_CIWSSkyfaller` -> `CombatExtended.VerbProperties_CIWS` (abstract) -> `CombatExtended.VerbPropertiesCE` -> `Verse.VerbProperties` [vanilla]
- `CombatExtended.AmmoCategoryDef` -> `Verse.Def` [vanilla] -> `Verse.Editable` [vanilla]
- `CombatExtended.Building_AutoloaderCE` -> `Verse.Building` [vanilla] -> `Verse.ThingWithComps` [vanilla] -> `Verse.Thing` [vanilla] -> `Verse.Entity` (abstract) [vanilla]
- `CombatExtended.CompProperties_FireArc` -> `Verse.CompProperties` [vanilla]
- `CombatExtended.MultiBarrelExtension` -> `Verse.DefModExtension` (abstract) [vanilla]

### 1c. CE classes instantiated implicitly (never named in XML; type comes from the containing field)

| CE type | element | inside element | distinct AMC/CE source nodes |
|---|---|---|---|
| `CombatExtended.AmmoLink [custom XML loader]` | `<<defName-as-tag>>` | `<ammoTypes>` | 85 |
| `CombatExtended.SecondaryDamage` | `<li>` | `<secondaryDamage>` | 5 |
| `CombatExtended.TravelingShellProperties` | `<shellingProps>` | `<projectile>` | 26 |

### 1d. AMC-assembly classes named in AMC XML, with first CE base (if any)

These are compiled against CE in `Payload/CE/AbsolutelyMoreCannons.dll`; a standalone payload must rebase them.

| AMC class | count | base | first CE ancestor |
|---|---|---|---|
| `AbsolutelyMoreCannons.ProjectileCE_Airburst` | 8 | `CombatExtended.ProjectileCE_Explosive` | `CombatExtended.ProjectileCE_Explosive` |
| `AbsolutelyMoreCannons.ProjectilePropertiesCE` | 4 | `CombatExtended.ProjectilePropertiesCE` | `CombatExtended.ProjectilePropertiesCE` |
| `AbsolutelyMoreCannons.VLSTrajectoryWorker` | 2 | `CombatExtended.BallisticsTrajectoryWorker` | `CombatExtended.BallisticsTrajectoryWorker` |
| `AbsolutelyMoreCannons.AirburstExtension` | 8 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.CompProperties_AccuracyOverride` | 27 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_AirburstFragments` | 8 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_AmmoCapacitor` | 1 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_EnclosedTurret` | 35 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_FabricatorEye` | 1 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_FabricatorThoughts` | 1 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_ProjectileTracer` | 2 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_ScatteredSparks` | 1 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretAmmoCookOff` | 43 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretBarrel` | 55 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretFCS` | 8 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretModeSwap` | 26 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretPreserveAmmo` | 13 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretPrioritizeClosest` | 2 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretSmoker` | 56 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretSprayDiscipline` | 2 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.CompProperties_TurretViewTransfer` | 20 | `Verse.CompProperties` | - |
| `AbsolutelyMoreCannons.FCSPropertiesDefExtension` | 3 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.FabricatorModuleExtension` | 2 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.FabricatorTopicDef` | 35 | `Verse.Def` | - |
| `AbsolutelyMoreCannons.ITab_AmmoCapacitor` | 1 | `RimWorld.ITab` | - |
| `AbsolutelyMoreCannons.ITab_AmmoCapacitorUpgrades` | 1 | `RimWorld.ITab` | - |
| `AbsolutelyMoreCannons.ImpactGroundDecalExtension` | 46 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.JobDriver_HaulToAmmoCapacitor` | 1 | `Verse.AI.JobDriver` | - |
| `AbsolutelyMoreCannons.JobDriver_LoadTurretFCS` | 1 | `Verse.AI.JobDriver` | - |
| `AbsolutelyMoreCannons.JobDriver_UpgradeAmmoCapacitor` | 1 | `Verse.AI.JobDriver` | - |
| `AbsolutelyMoreCannons.MoteSmokeMuzzle` | 2 | `Verse.MoteThrown` | - |
| `AbsolutelyMoreCannons.NuclearDetonationExtension` | 1 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretBarrelExtension` | 56 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretChargeBoostExtension` | 1 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretClampingExtension` | 28 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretLightPenaltyExtension` | 30 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretRecoilExtension` | 2 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretSprayDisciplineExtension` | 2 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretSuppressionImmunityExtension` | 37 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.TurretTrackingExtension` | 36 | `Verse.DefModExtension` | - |
| `AbsolutelyMoreCannons.WorkGiver_HaulToAmmoCapacitor` | 1 | `RimWorld.WorkGiver_Scanner` | - |
| `AbsolutelyMoreCannons.WorkGiver_LoadTurretFCS` | 1 | `RimWorld.WorkGiver_Scanner` | - |
| `AbsolutelyMoreCannons.WorkGiver_UpgradeAmmoCapacitor` | 1 | `RimWorld.WorkGiver_Scanner` | - |


Notes for section 1:
- No AMC XML-set field declared by an AMC class has a CE type (checked over the AMC assembly dump); CE types appear in the AMC assembly only as base classes of the three classes above plus `DelayedHomingTrajectoryWorker`, `DelayedSmartRocketTrajectoryWorker`, `ProjectileCE_AMCFragment` (not named in XML) and in Harmony patch plumbing.
- `CombatExtended.CompProperties_Charges` is the only class that also occurs inside XML comments (11 times, commented-out blocks).
- Comp classes are implied by the CompProperties constructors (read from decompiled source): `CompProperties_AmmoUser` -> `CompAmmoUser`, `_AmmoListUser` -> `CompAmmoListUser`, `_Fragments` -> `CompFragments`, `_FireModes` -> `CompFireModes`, `_Charges` -> `CompCharges`, `_ExplosiveCE` -> `CompExplosiveCE`, `_FireArc` -> `CompFireArc`, `_CIWSImpactHandler` -> `CompCIWSImpactHandler` (overridden to `CompCIWSImpactHandler_Projectile` by `compClass` in CE's `BaseBulletCE`). AMC XML itself sets `compClass` to a CE class only twice (`CombatExtended.CompVerbDisabler`).

## 2. Fields set on CE classes

Method: typed walk of the 600 resolved concrete AMC defs. An element counts as CE-typed when its actual C# type (after the `Class` attribute) is in CombatExtended.dll, or is an AMC class with a CE ancestor. "values used" counts are over resolved defs (an abstract parent's value is counted once per concrete descendant); the `n(...)` columns count distinct source elements.

**Custom XML loading: the ammo-set link form.** `AmmoSetDef.ammoTypes` is `List<CombatExtended.AmmoLink>`. `AmmoLink` declares `LoadDataFromXmlCustom(XmlNode)`, so (decompiled `DirectXmlToObject`): `ListFromXml` accepts children that are not `<li>` (`ValidateListNode` allows any name when the item type has a custom loader), honours `MayRequire`/`MayRequireAnyOf` on the entry, and `ObjectFromXml` creates the item with `Activator.CreateInstance` and calls the loader instead of mapping children to fields. CE's loader (decompiled `CombatExtended.AmmoLink`):

```csharp
public AmmoDef ammo;
public ThingDef projectile;
public void LoadDataFromXmlCustom(XmlNode xmlRoot)
{
    if (xmlRoot.ChildNodes.Count != 1) { Log.Error("Misconfigured AmmoLink: " + xmlRoot.OuterXml); return; }
    DirectXmlCrossRefLoader.RegisterObjectWantsCrossRef(this, "ammo", xmlRoot.Name);
    DirectXmlCrossRefLoader.RegisterObjectWantsCrossRef(this, "projectile", (string)ParseHelper.FromString(xmlRoot.FirstChild.Value, typeof(string)));
}
```

So `<Ammo_X>Bullet_X</Ammo_X>` means: element name = defName resolved as the type of field `ammo` (`AmmoDef`, through `DefDatabase<AmmoDef>`), text = defName resolved as `ThingDef`. Exactly one child node (the text) is required. AMC has 85 such entries in 46 ammo sets; 4 of them name CE-defined ammo (`Ammo_20x102mmNATO_*`). The other custom-loader types in AMC defs are vanilla (`StatModifier`, `ThingDefCountClass`, `SkillRequirement`), all written in defName-as-element-name form.

**List-of-struct / nested types.** No CE struct is set from AMC XML. Nested CE classes: `secondaryDamage` (`List<SecondaryDamage>`, a class with `def`, `amount`; unset: `chance`, `shieldDamageMultiplier`) and `shellingProps` (`TravelingShellProperties`: `damage`, `range`, `tilesPerTick`; unset: `iconPath`, `arrivedAtSameProps`, `workerClass`). Lists of vanilla structs: `MultiBarrelExtension.offsets` (`List<Vector2>`), `CompProperties_Charges.chargeSpeeds` (`List<int>`).

**Vanilla classes with CE-only fields.** None. With CE loaded, no element of any resolved AMC def names a field that its C# type lacks (0 unknown fields). CE-only fields are reached only by switching the element's class with `Class=`: `<ThingDef Class="CombatExtended.AmmoDef">` (87 raw nodes), `<projectile Class="CombatExtended.ProjectilePropertiesCE">` (all 128 CE-class projectile elements; the other 4 use `AbsolutelyMoreCannons.ProjectilePropertiesCE`; no `<projectile>` lacks a Class), and `<verbs><li Class="CombatExtended.VerbPropertiesCE | VerbProperties_CIWSProjectile | VerbProperties_CIWSSkyfaller">`. Because inheritance drops parent attributes, every child that overrides such an element restates the `Class`, which is why the counts are high.


### 2a. Fields set per CE-typed element

Columns: `n(AMC)` = number of distinct AMC source elements setting the field; `n(CE parent)` = distinct source elements in CE-defined parents that AMC defs inherit (a stand-in parent must set these too); values are listed for enums and short value sets.

#### `AbsolutelyMoreCannons.ProjectilePropertiesCE` (AMC class; first CE base `CombatExtended.ProjectilePropertiesCE`)

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `armorPenetrationBlunt` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `armorPenetrationSharp` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `ballisticCoefficient` | `Verse.FloatRange` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `casingFilthDefname` | `System.String` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  | Filth_CannonAmmoCasings x2 |
| `casingMoteDefname` | `System.String` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  | Fleck_BigShell x2 |
| `dangerFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 0 | 1 |  |  |
| `diameter` | `Verse.FloatRange` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `dropsCasings` | `System.Boolean` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  | true x2 |
| `gravityFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 4 | 0 |  |  |
| `mass` | `Verse.FloatRange` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `shellingProps` | `CombatExtended.TravelingShellProperties` | `CombatExtended.ProjectilePropertiesCE` | 1 | 0 | CE CLASS (nested object) |  |
| `suppressionFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 0 | 1 |  |  |
| `tickToTruePos` | `System.Nullable`1<System.Int32>` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 |  |  |
| `trajectoryWorker` | `System.Type` | `CombatExtended.ProjectilePropertiesCE` | 2 | 0 | TYPE field | AbsolutelyMoreCannons.VLSTrajectoryWorker x2 |

Vanilla-declared fields also set on this element: `alwaysFreeIntercept (ProjectileProperties, from CE parent only)`, `applyDamageToExplosionCellsNeighbors (ProjectileProperties)`, `damageAmountBase (ProjectileProperties)`, `damageDef (ProjectileProperties)`, `explosionDamageFalloff (ProjectileProperties, from CE parent only)`, `explosionRadius (ProjectileProperties)`, `flyOverhead (ProjectileProperties)`, `screenShakeFactor (ProjectileProperties)`, `soundAmbient (ProjectileProperties)`, `soundExplode (ProjectileProperties)`, `soundHitThickRoof (ProjectileProperties)`, `soundImpactAnticipate (ProjectileProperties)`, `speed (ProjectileProperties)`

AMC-declared fields: `damageRadius`, `guidanceDelay`, `guidanceOnDescending`, `homingAcceleration`, `retargetRadius`

#### `CombatExtended.AmmoCategoryDef`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `labelShort` | `System.String` | `CombatExtended.AmmoCategoryDef` | 1 | 0 |  | guided x1 |

Vanilla-declared fields also set on this element: `defName (Def)`, `description (Def)`, `label (Def)`

#### `CombatExtended.AmmoDef`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `ammoClass` | `CombatExtended.AmmoCategoryDef` | `CombatExtended.AmmoDef` | 56 | 0 | DEF REF (CombatExtended.AmmoCategoryDef) | GrenadeHE x20, ExplosiveAP x10, GrenadeIncendiary x7, Sabot x6, GrenadeHETF x4, ArmorPiercing x4, RocketHEAT x2, IncendiaryAP x1, Antigrain x1, AMC_Guided x1 |
| `cookOffFlashScale` | `System.Single` | `CombatExtended.AmmoDef` | 30 | 1 |  |  |
| `cookOffProjectile` | `Verse.ThingDef` | `CombatExtended.AmmoDef` | 15 | 0 | DEF REF (Verse.ThingDef) | 15 distinct values |
| `cookOffSound` | `Verse.SoundDef` | `CombatExtended.AmmoDef` | 30 | 1 | DEF REF (Verse.SoundDef) | MortarBomb_Explode x54, Shot_AssaultRifle x2 |
| `cookOffSpeed` | `System.Single` | `CombatExtended.AmmoDef` | 0 | 1 |  |  |
| `cookOffTailSound` | `Verse.SoundDef` | `CombatExtended.AmmoDef` | 0 | 1 | DEF REF (Verse.SoundDef) | GunTail_Medium x56 |
| `detonateProjectile` | `Verse.ThingDef` | `CombatExtended.AmmoDef` | 41 | 0 | DEF REF (Verse.ThingDef) | 41 distinct values |
| `isMortarAmmo` | `System.Boolean` | `CombatExtended.AmmoDef` | 50 | 0 |  | true x39, false x17 |
| `menuHidden` | `System.Boolean` | `CombatExtended.AmmoDef` | 0 | 1 |  | True x56 |

Vanilla-declared fields also set on this element: `altitudeLayer (BuildableDef, from CE parent only)`, `alwaysHaulable (ThingDef, from CE parent only)`, `category (ThingDef, from CE parent only)`, `comps (ThingDef)`, `defName (Def)`, `description (Def)`, `destroyOnDrop (ThingDef, from CE parent only)`, `drawGUIOverlay (ThingDef, from CE parent only)`, `graphicData (ThingDef)`, `label (Def)`, `pathCost (BuildableDef, from CE parent only)`, `resourceReadoutPriority (ThingDef, from CE parent only)`, `rotatable (ThingDef, from CE parent only)`, `selectable (ThingDef, from CE parent only)`, `soundDrop (ThingDef, from CE parent only)`, `soundInteract (ThingDef, from CE parent only)`, `stackLimit (ThingDef)`, `statBases (BuildableDef)`, `techLevel (ThingDef, from CE parent only)`, `thingCategories (ThingDef)`, `thingClass (ThingDef, from CE parent only)`, `tickerType (ThingDef, from CE parent only)`, `tradeTags (ThingDef)`, `tradeability (ThingDef, from CE parent only)`, `useHitPoints (ThingDef, from CE parent only)`

#### `CombatExtended.AmmoSetDef`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `ammoTypes` | `System.Collections.Generic.List`1<CombatExtended.AmmoLink>` | `CombatExtended.AmmoSetDef` | 46 | 0 | LIST of CUSTOM-LOADER items (CombatExtended.AmmoLink) |  |
| `isMortarAmmoSet` | `System.Boolean` | `CombatExtended.AmmoSetDef` | 45 | 0 |  | true x45 |
| `similarTo` | `CombatExtended.AmmoSetDef` | `CombatExtended.AmmoSetDef` | 7 | 0 | DEF REF (CombatExtended.AmmoSetDef) | AmmoSet_20x102mmNATO x1, AmmoSet_20x138mmB x1, AmmoSet_20x139mm x1, AmmoSet_25x137mmNATO x1, AmmoSet_30x165mm x1, AmmoSet_30x170mm x1, AmmoSet_40x365mmBofors x1 |

Vanilla-declared fields also set on this element: `defName (Def)`, `label (Def)`

#### `CombatExtended.CompProperties_AmmoListUser`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `additionalAmmoSets` | `System.Collections.Generic.List`1<CombatExtended.AmmoSetDef>` | `CombatExtended.CompProperties_AmmoListUser` | 3 | 0 | LIST OF DEF REFS (CombatExtended.AmmoSetDef) |  |
| `ammoSet` | `CombatExtended.AmmoSetDef` | `CombatExtended.CompProperties_AmmoUser` | 3 | 0 | DEF REF (CombatExtended.AmmoSetDef) | AmmoSet_20x138mm_Shells x1, AmmoSet_88mmFLAK41_Shells x1, AmmoSet_150mmKC36_Shells x1 |
| `magazineSize` | `System.Int32` | `CombatExtended.CompProperties_AmmoUser` | 3 | 0 |  |  |
| `reloadTime` | `System.Single` | `CombatExtended.CompProperties_AmmoUser` | 3 | 0 |  |  |

#### `CombatExtended.CompProperties_AmmoUser`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `ammoSet` | `CombatExtended.AmmoSetDef` | `CombatExtended.CompProperties_AmmoUser` | 56 | 0 | DEF REF (CombatExtended.AmmoSetDef) | 43 distinct values |
| `magazineSize` | `System.Int32` | `CombatExtended.CompProperties_AmmoUser` | 56 | 0 |  |  |
| `reloadTime` | `System.Single` | `CombatExtended.CompProperties_AmmoUser` | 56 | 0 |  |  |

#### `CombatExtended.CompProperties_CIWSImpactHandler`

(no CE-declared fields set)

Vanilla-declared fields also set on this element: `compClass (CompProperties, from CE parent only)`

#### `CombatExtended.CompProperties_Charges`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `chargeSpeeds` | `System.Collections.Generic.List`1<System.Int32>` | `CombatExtended.CompProperties_Charges` | 15 | 0 |  |  |

#### `CombatExtended.CompProperties_ExplosiveCE`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `applyDamageToExplosionCellsNeighbors` | `System.Boolean` | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 0 |  | true x12 |
| `damageAmountBase` | `System.Single` | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 0 |  |  |
| `explosiveDamageType` | `Verse.DamageDef` | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 0 | DEF REF (Verse.DamageDef) | Bomb x12 |
| `explosiveRadius` | `System.Single` | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 0 |  |  |
| `screenShakeFactor` | `System.Single` | `CombatExtended.CompProperties_ExplosiveCE` | 12 | 0 |  |  |

#### `CombatExtended.CompProperties_FireArc`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `lineLength` | `System.Single` | `CombatExtended.CompProperties_FireArc` | 1 | 0 |  |  |
| `maxSpanDeviation` | `System.Single` | `CombatExtended.CompProperties_FireArc` | 1 | 0 |  |  |
| `spanRange` | `Verse.FloatRange` | `CombatExtended.CompProperties_FireArc` | 1 | 0 |  |  |

#### `CombatExtended.CompProperties_FireModes`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `aiAimMode` | `CombatExtended.AimMode` | `CombatExtended.CompProperties_FireModes` | 23 | 0 | ENUM | AimedShot x23 |
| `aiUseBurstMode` | `System.Boolean` | `CombatExtended.CompProperties_FireModes` | 23 | 0 |  | TRUE x18, true x4, FALSE x1 |
| `aimedBurstShotCount` | `System.Int32` | `CombatExtended.CompProperties_FireModes` | 20 | 0 |  |  |
| `noSingleShot` | `System.Boolean` | `CombatExtended.CompProperties_FireModes` | 5 | 0 |  | true x5 |
| `noSnapshot` | `System.Boolean` | `CombatExtended.CompProperties_FireModes` | 2 | 0 |  | false x2 |

#### `CombatExtended.CompProperties_Fragments`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `fragAngleRange` | `Verse.FloatRange` | `CombatExtended.CompProperties_Fragments` | 36 | 0 |  |  |
| `fragments` | `System.Collections.Generic.List`1<Verse.ThingDefCountClass>` | `CombatExtended.CompProperties_Fragments` | 47 | 0 | LIST of CUSTOM-LOADER items (Verse.ThingDefCountClass) |  |

#### `CombatExtended.GunDrawExtension`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `AdvancedCasingVariables` | `System.Boolean` | `CombatExtended.GunDrawExtension` | 2 | 0 |  | true x2 |
| `CasingAngleOffset` | `System.Single` | `CombatExtended.GunDrawExtension` | 26 | 0 |  |  |
| `CasingAngleOffsetRange` | `Verse.FloatRange` | `CombatExtended.GunDrawExtension` | 2 | 0 |  |  |
| `CasingLifeTimeOverrideRange` | `Verse.FloatRange` | `CombatExtended.GunDrawExtension` | 2 | 0 |  |  |
| `CasingOffset` | `UnityEngine.Vector2` | `CombatExtended.GunDrawExtension` | 26 | 0 |  |  |
| `CasingOffsetRandomRange` | `UnityEngine.Vector2` | `CombatExtended.GunDrawExtension` | 2 | 0 |  |  |
| `CasingRotationRandomRange` | `System.Single` | `CombatExtended.GunDrawExtension` | 2 | 0 |  |  |
| `CasingSpeedOverrideRange` | `Verse.FloatRange` | `CombatExtended.GunDrawExtension` | 2 | 0 |  |  |

#### `CombatExtended.ModExtension_AutoLoaderGraphics`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `emptyGraphic` | `Verse.GraphicData` | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 0 |  |  |
| `fullGraphic` | `Verse.GraphicData` | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 0 |  |  |
| `halfFullGraphic` | `Verse.GraphicData` | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 0 |  |  |
| `reloadCompleteSound` | `Verse.SoundDef` | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 0 | DEF REF (Verse.SoundDef) | AMC_Turret_Medium_Reload x2, AMC_Turret_Small_Reload x1 |
| `reloadingSustainer` | `Verse.SoundDef` | `CombatExtended.ModExtension_AutoLoaderGraphics` | 3 | 0 | DEF REF (Verse.SoundDef) | AMC_AutoloaderM_loading x2, AMC_AutoloaderS_loading x1 |

#### `CombatExtended.MultiBarrelExtension`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `offsets` | `System.Collections.Generic.List`1<UnityEngine.Vector2>` | `CombatExtended.MultiBarrelExtension` | 1 | 0 |  |  |

#### `CombatExtended.NonSnapTurretExtension`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `angleWeightMultiplier` | `System.Single` | `CombatExtended.NonSnapTurretExtension` | 42 | 0 |  |  |
| `minAngleWeight` | `System.Single` | `CombatExtended.NonSnapTurretExtension` | 56 | 0 |  |  |
| `preferedAngleRange` | `System.Single` | `CombatExtended.NonSnapTurretExtension` | 56 | 0 |  |  |
| `speed` | `System.Single` | `CombatExtended.NonSnapTurretExtension` | 56 | 0 |  |  |

#### `CombatExtended.ProjectilePropertiesCE`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `aimHeightOffset` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 4 | 0 |  |  |
| `armorPenetrationBlunt` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 30 | 0 |  |  |
| `armorPenetrationSharp` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 30 | 0 |  |  |
| `casingFilthDefname` | `System.String` | `CombatExtended.ProjectilePropertiesCE` | 40 | 1 |  | Filth_CannonAmmoCasings x58, Filth_RifleAmmoCasings_HighCal x17 |
| `casingMoteDefname` | `System.String` | `CombatExtended.ProjectilePropertiesCE` | 40 | 1 |  | Fleck_BigShell x58, Fleck_RifleAmmoCasings_HighCal x17 |
| `castShadow` | `System.Boolean` | `CombatExtended.ProjectilePropertiesCE` | 4 | 0 |  | false x4 |
| `dangerFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 0 | 1 |  |  |
| `dropsCasings` | `System.Boolean` | `CombatExtended.ProjectilePropertiesCE` | 45 | 1 |  | false x46, true x37 |
| `gravityFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 15 | 0 |  |  |
| `secondaryDamage` | `System.Collections.Generic.List`1<CombatExtended.SecondaryDamage>` | `CombatExtended.ProjectilePropertiesCE` | 5 | 0 | LIST OF CLASS (CombatExtended.SecondaryDamage, asm CombatExtended) |  |
| `shellingProps` | `CombatExtended.TravelingShellProperties` | `CombatExtended.ProjectilePropertiesCE` | 25 | 0 | CE CLASS (nested object) |  |
| `suppressionFactor` | `System.Single` | `CombatExtended.ProjectilePropertiesCE` | 0 | 1 |  |  |

Vanilla-declared fields also set on this element: `applyDamageToExplosionCellsNeighbors (ProjectileProperties)`, `damageAmountBase (ProjectileProperties)`, `damageDef (ProjectileProperties)`, `explosionChanceToStartFire (ProjectileProperties)`, `explosionDamageFalloff (ProjectileProperties)`, `explosionEffect (ProjectileProperties)`, `explosionRadius (ProjectileProperties)`, `flyOverhead (ProjectileProperties)`, `postExplosionSpawnChance (ProjectileProperties)`, `postExplosionSpawnThingCount (ProjectileProperties)`, `postExplosionSpawnThingDef (ProjectileProperties)`, `screenShakeFactor (ProjectileProperties)`, `soundAmbient (ProjectileProperties)`, `soundExplode (ProjectileProperties)`, `soundHitThickRoof (ProjectileProperties)`, `soundImpactAnticipate (ProjectileProperties)`, `speed (ProjectileProperties)`

#### `CombatExtended.SecondaryDamage`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `amount` | `System.Int32` | `CombatExtended.SecondaryDamage` | 5 | 0 |  |  |
| `def` | `Verse.DamageDef` | `CombatExtended.SecondaryDamage` | 5 | 0 | DEF REF (Verse.DamageDef) | Bomb_Secondary x3, Flame_Secondary x2 |

#### `CombatExtended.ThingDefExtensionCE`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `MenuHidden` | `System.Boolean` | `CombatExtended.ThingDefExtensionCE` | 0 | 1 |  | True x35 |

#### `CombatExtended.TravelingShellProperties`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `damage` | `System.Single` | `CombatExtended.TravelingShellProperties` | 21 | 0 |  |  |
| `range` | `System.Single` | `CombatExtended.TravelingShellProperties` | 16 | 0 |  |  |
| `tilesPerTick` | `System.Single` | `CombatExtended.TravelingShellProperties` | 16 | 0 |  |  |

#### `CombatExtended.VerbPropertiesCE`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `circularError` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 15 | 0 |  |  |
| `ignorePartialLoSBlocker` | `System.Boolean` | `CombatExtended.VerbPropertiesCE` | 38 | 0 |  | true x36, false x2 |
| `indirectFirePenalty` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 15 | 0 |  |  |
| `recoilAmount` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 56 | 0 |  |  |
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 56 | 0 | ENUM | Mounted x56 |

Vanilla-declared fields also set on this element: `burstShotCount (VerbProperties)`, `defaultProjectile (VerbProperties)`, `forceNormalTimeSpeed (VerbProperties)`, `hasStandardCommand (VerbProperties)`, `minRange (VerbProperties)`, `muzzleFlashScale (VerbProperties)`, `range (VerbProperties)`, `requireLineOfSight (VerbProperties)`, `soundCast (VerbProperties)`, `soundCastTail (VerbProperties)`, `stopBurstWithoutLos (VerbProperties)`, `targetParams (VerbProperties)`, `ticksBetweenBurstShots (VerbProperties)`, `verbClass (VerbProperties)`, `warmupTime (VerbProperties)`

#### `CombatExtended.VerbProperties_CIWSProjectile`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 2 | 0 | ENUM | Mounted x2 |
| `holdFireDesc` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | 0 |  | Toggle automatic interception of incoming projectiles x2 |
| `holdFireIcon` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | 0 |  | UI/Commands/HoldFire x2 |
| `holdFireLabel` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | 0 |  | HoldProjectilesFire x1, Intercept Projectiles x1 |

Vanilla-declared fields also set on this element: `burstShotCount (VerbProperties)`, `defaultProjectile (VerbProperties)`, `hasStandardCommand (VerbProperties)`, `range (VerbProperties)`, `ticksBetweenBurstShots (VerbProperties)`, `verbClass (VerbProperties)`, `warmupTime (VerbProperties)`

#### `CombatExtended.VerbProperties_CIWSSkyfaller`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 2 | 0 | ENUM | Mounted x2 |
| `holdFireDesc` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | 0 |  | Toggle automatic interception of drop pods and shuttles x2 |
| `holdFireLabel` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | 0 |  | HoldSkyfallersFire x1, Intercept Drop Pods x1 |

Vanilla-declared fields also set on this element: `burstShotCount (VerbProperties)`, `defaultProjectile (VerbProperties)`, `hasStandardCommand (VerbProperties)`, `range (VerbProperties)`, `ticksBetweenBurstShots (VerbProperties)`, `verbClass (VerbProperties)`, `warmupTime (VerbProperties)`

#### `ProjectileImpactFX.EffectProjectileExtension`

| field | C# type | declared by | n(AMC) | n(CE parent) | flags | values used |
|---|---|---|---|---|---|---|
| `CreateTerrainEffects` | `System.Boolean` | `ProjectileImpactFX.EffectProjectileExtension` | 2 | 0 |  | true x2 |
| `ImpactFleckDef` | `Verse.FleckDef` | `ProjectileImpactFX.EffectProjectileExtension` | 2 | 0 | DEF REF (Verse.FleckDef) | DustPuffThick x2 |
| `ImpactFleckSize` | `System.Single` | `ProjectileImpactFX.EffectProjectileExtension` | 2 | 0 |  |  |
| `ImpactGlowFleckDef` | `Verse.FleckDef` | `ProjectileImpactFX.EffectProjectileExtension` | 2 | 0 | DEF REF (Verse.FleckDef) | ExplosionFlash x2 |
| `ImpactGlowFleckSize` | `System.Single` | `ProjectileImpactFX.EffectProjectileExtension` | 2 | 0 |  |  |
| `explosionFleckDef` | `Verse.FleckDef` | `ProjectileImpactFX.EffectProjectileExtension` | 4 | 0 | DEF REF (Verse.FleckDef) | BlastFlame x2, Fleck_SparkThrownFast x2 |
| `explosionFleckSize` | `System.Single` | `ProjectileImpactFX.EffectProjectileExtension` | 4 | 0 |  |  |

### 2b. Enum values used in AMC XML for CE-declared enum types

| enum type | all members (CE) | field | source | values used (count over resolved defs) |
|---|---|---|---|---|
| `CombatExtended.AimMode` | AimedShot, SuppressFire, Snapshot | `aiAimMode` | AMC | AimedShot x23 |
| `CombatExtended.RecoilPattern` | None, Regular, Mounted | `recoilPattern` | AMC | Mounted x60 |

### 2c. Elements loaded by a custom XML loader (`LoadDataFromXmlCustom`) in resolved AMC defs

| loader type | inside element | source mod of element | count (resolved defs, not distinct) |
|---|---|---|---|
| `CombatExtended.AmmoLink` | `<ammoTypes>` | AMC | 85 |
| `RimWorld.StatModifier` | `<statBases>` | AMC | 948 |
| `RimWorld.StatModifier` | `<statBases>` | CE | 224 |
| `RimWorld.StatModifier` | `<statBases>` | Core | 306 |
| `RimWorld.StatModifier` | `<statOffsets>` | AMC | 1 |
| `Verse.SkillRequirement` | `<skillRequirements>` | AMC | 5 |
| `Verse.SkillRequirement` | `<skillRequirements>` | CE | 56 |
| `Verse.ThingDefCountClass` | `<costList>` | AMC | 220 |
| `Verse.ThingDefCountClass` | `<fragments>` | AMC | 92 |
| `Verse.ThingDefCountClass` | `<products>` | AMC | 61 |

### 2d. `System.Type`-valued text nodes in resolved AMC defs that resolve to a CE or AMC type

| element | text | resolves to | asm | source | distinct source nodes |
|---|---|---|---|---|---|
| `<compClass>` | `CombatExtended.CompCIWSImpactHandler_Projectile` | `CombatExtended.CompCIWSImpactHandler_Projectile` | CombatExtended | CE | 1 |
| `<compClass>` | `CombatExtended.CompVerbDisabler` | `CombatExtended.CompVerbDisabler` | CombatExtended | AMC | 2 |
| `<driverClass>` | `AbsolutelyMoreCannons.JobDriver_HaulToAmmoCapacitor` | `AbsolutelyMoreCannons.JobDriver_HaulToAmmoCapacitor` | AbsolutelyMoreCannons | AMC | 1 |
| `<driverClass>` | `AbsolutelyMoreCannons.JobDriver_LoadTurretFCS` | `AbsolutelyMoreCannons.JobDriver_LoadTurretFCS` | AbsolutelyMoreCannons | AMC | 1 |
| `<driverClass>` | `AbsolutelyMoreCannons.JobDriver_UpgradeAmmoCapacitor` | `AbsolutelyMoreCannons.JobDriver_UpgradeAmmoCapacitor` | AbsolutelyMoreCannons | AMC | 1 |
| `<giverClass>` | `AbsolutelyMoreCannons.WorkGiver_HaulToAmmoCapacitor` | `AbsolutelyMoreCannons.WorkGiver_HaulToAmmoCapacitor` | AbsolutelyMoreCannons | AMC | 1 |
| `<giverClass>` | `AbsolutelyMoreCannons.WorkGiver_LoadTurretFCS` | `AbsolutelyMoreCannons.WorkGiver_LoadTurretFCS` | AbsolutelyMoreCannons | AMC | 1 |
| `<giverClass>` | `AbsolutelyMoreCannons.WorkGiver_UpgradeAmmoCapacitor` | `AbsolutelyMoreCannons.WorkGiver_UpgradeAmmoCapacitor` | AbsolutelyMoreCannons | AMC | 1 |
| `<inspectorTabs/li>` | `AbsolutelyMoreCannons.ITab_AmmoCapacitor` | `AbsolutelyMoreCannons.ITab_AmmoCapacitor` | AbsolutelyMoreCannons | AMC | 1 |
| `<inspectorTabs/li>` | `AbsolutelyMoreCannons.ITab_AmmoCapacitorUpgrades` | `AbsolutelyMoreCannons.ITab_AmmoCapacitorUpgrades` | AbsolutelyMoreCannons | AMC | 1 |
| `<thingClass>` | `AbsolutelyMoreCannons.MoteSmokeMuzzle` | `AbsolutelyMoreCannons.MoteSmokeMuzzle` | AbsolutelyMoreCannons | AMC | 2 |
| `<thingClass>` | `AbsolutelyMoreCannons.ProjectileCE_Airburst` | `AbsolutelyMoreCannons.ProjectileCE_Airburst` | AbsolutelyMoreCannons | AMC | 8 |
| `<thingClass>` | `CombatExtended.AmmoThing` | `CombatExtended.AmmoThing` | CombatExtended | CE | 1 |
| `<thingClass>` | `CombatExtended.Building_AutoloaderCE` | `CombatExtended.Building_AutoloaderCE` | CombatExtended | AMC | 1 |
| `<thingClass>` | `CombatExtended.Building_CIWS_CE` | `CombatExtended.Building_CIWS_CE` | CombatExtended | AMC | 2 |
| `<thingClass>` | `CombatExtended.Building_TurretGunCE` | `CombatExtended.Building_TurretGunCE` | CombatExtended | AMC | 2 |
| `<thingClass>` | `CombatExtended.BulletCE` | `CombatExtended.BulletCE` | CombatExtended | CE | 1 |
| `<thingClass>` | `CombatExtended.ProjectileCE_Explosive` | `CombatExtended.ProjectileCE_Explosive` | CombatExtended | AMC | 50 |
| `<trajectoryWorker>` | `AbsolutelyMoreCannons.VLSTrajectoryWorker` | `AbsolutelyMoreCannons.VLSTrajectoryWorker` | AbsolutelyMoreCannons | AMC | 2 |
| `<verbClass>` | `CombatExtended.VerbCIWSProjectile` | `CombatExtended.VerbCIWSProjectile` | CombatExtended | AMC | 2 |
| `<verbClass>` | `CombatExtended.VerbCIWSSkyfaller` | `CombatExtended.VerbCIWSSkyfaller` | CombatExtended | AMC | 2 |
| `<verbClass>` | `CombatExtended.Verb_ShootCE` | `CombatExtended.Verb_ShootCE` | CombatExtended | AMC | 41 |
| `<verbClass>` | `CombatExtended.Verb_ShootMortarCE` | `CombatExtended.Verb_ShootMortarCE` | CombatExtended | AMC | 15 |

Vanilla Type-valued texts (for completeness): `<compClass>` CompEquippable, `<compClass>` CompPowerTrader, `<fleckSystemClass>` FleckSystemThrown, `<giverClass>` WorkGiver_DoBill, `<graphicClass>` Graphic_Fleck, `<graphicClass>` Graphic_Mote, `<graphicClass>` Graphic_Multi, `<graphicClass>` Graphic_Random, `<graphicClass>` Graphic_Single, `<graphicClass>` Graphic_StackCount, `<inspectorTabs/li>` ITab_Art, `<inspectorTabs/li>` ITab_Bills, `<placeWorkers/li>` PlaceWorker_NotUnderRoof, `<placeWorkers/li>` PlaceWorker_PreventInteractionSpotOverlap, `<placeWorkers/li>` PlaceWorker_ReportWorkSpeedPenalties, `<placeWorkers/li>` PlaceWorker_ShowFacilitiesConnections, `<placeWorkers/li>` PlaceWorker_ShowTurretRadius, `<placeWorkers/li>` PlaceWorker_TurretTop, `<specialDesignatorClasses/li>` Designator_Cancel, `<specialDesignatorClasses/li>` Designator_Deconstruct, `<subEffecterClass>` SubEffecter_SprayerTriggered, `<thingClass>` Building, `<thingClass>` Building_WorkTable_HeatPush, `<thingClass>` MoteThrown, `<thingClass>` MoteThrownAttached, `<thingClass>` ThingWithComps, `<workerClass>` DamageWorker_AddInjury

### 2e. Field-name matches that were not exact (case-insensitive or LoadAlias)

- `Verse.Sound.AudioGrain_Folder.clipFolderPath` on `Verse.Sound.AudioGrain_Folder`: matched by {'alias'} (AMC nodes 8)

### 2f. Unknown fields / unresolved classes in the CE-mode typed walk

unknown fields: 0, unresolved Class attributes or types: 0, inheritance errors: 0 (all AMC concrete defs, parents resolved through CE and Core).


## 3. Verbs


Method: every `<verbs>/<li>` of every resolved (post-inheritance) concrete AMC def. All of them sit in ThingDefs.

### 3a. Verb entries by (verbClass, Class of li, ParentName of the def, mod that wrote the li)

| verbClass | li Class | def ParentName | li written in | entries |
|---|---|---|---|---|
| `CombatExtended.Verb_ShootCE` | `CombatExtended.VerbPropertiesCE` | `BaseTurretGun` | AMC | 35 |
| `CombatExtended.Verb_ShootMortarCE` | `CombatExtended.VerbPropertiesCE` | `BaseArtilleryWeapon` | AMC | 15 |
| `CombatExtended.Verb_ShootCE` | `CombatExtended.VerbPropertiesCE` | `BaseWeaponTurret` | AMC | 6 |
| `CombatExtended.VerbCIWSProjectile` | `CombatExtended.VerbProperties_CIWSProjectile` | `BaseTurretGun` | AMC | 2 |
| `CombatExtended.VerbCIWSSkyfaller` | `CombatExtended.VerbProperties_CIWSSkyfaller` | `BaseTurretGun` | AMC | 2 |

### 3b. Union of fields per (verbClass, Class)

#### verbClass `CombatExtended.VerbCIWSProjectile`, properties Class `CombatExtended.VerbProperties_CIWSProjectile` (2 entries)

| field | C# type | declared by | used in n entries | values (if few) |
|---|---|---|---|---|
| `holdFireDesc` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | Toggle automatic interception of incoming projectiles x2 |
| `holdFireIcon` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | UI/Commands/HoldFire x2 |
| `holdFireLabel` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | HoldProjectilesFire x1, Intercept Projectiles x1 |
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 2 | Mounted x2 |
| `burstShotCount` | `System.Int32` | `Verse.VerbProperties` | 2 | 16 x2 |
| `defaultProjectile` | `Verse.ThingDef` | `Verse.VerbProperties` | 2 | Bullet_20x102mmNATO_AP x1, Bullet_30x173mmNATO_AP x1 |
| `hasStandardCommand` | `System.Boolean` | `Verse.VerbProperties` | 2 | true x2 |
| `range` | `System.Single` | `Verse.VerbProperties` | 2 | 75 x2 |
| `ticksBetweenBurstShots` | `System.Int32` | `Verse.VerbProperties` | 2 | 24 x2 |
| `verbClass` | `System.Type` | `Verse.VerbProperties` | 2 | CombatExtended.VerbCIWSProjectile x2 |
| `warmupTime` | `System.Single` | `Verse.VerbProperties` | 2 | 0.3 x2 |

#### verbClass `CombatExtended.VerbCIWSSkyfaller`, properties Class `CombatExtended.VerbProperties_CIWSSkyfaller` (2 entries)

| field | C# type | declared by | used in n entries | values (if few) |
|---|---|---|---|---|
| `holdFireDesc` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | Toggle automatic interception of drop pods and shuttles x2 |
| `holdFireLabel` | `System.String` | `CombatExtended.VerbProperties_CIWS` | 2 | HoldSkyfallersFire x1, Intercept Drop Pods x1 |
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 2 | Mounted x2 |
| `burstShotCount` | `System.Int32` | `Verse.VerbProperties` | 2 | 16 x2 |
| `defaultProjectile` | `Verse.ThingDef` | `Verse.VerbProperties` | 2 | Bullet_20x102mmNATO_AP x1, Bullet_30x173mmNATO_AP x1 |
| `hasStandardCommand` | `System.Boolean` | `Verse.VerbProperties` | 2 | true x2 |
| `range` | `System.Single` | `Verse.VerbProperties` | 2 | 75 x2 |
| `ticksBetweenBurstShots` | `System.Int32` | `Verse.VerbProperties` | 2 | 24 x2 |
| `verbClass` | `System.Type` | `Verse.VerbProperties` | 2 | CombatExtended.VerbCIWSSkyfaller x2 |
| `warmupTime` | `System.Single` | `Verse.VerbProperties` | 2 | 0.3 x2 |

#### verbClass `CombatExtended.Verb_ShootCE`, properties Class `CombatExtended.VerbPropertiesCE` (41 entries)

| field | C# type | declared by | used in n entries | values (if few) |
|---|---|---|---|---|
| `ignorePartialLoSBlocker` | `System.Boolean` | `CombatExtended.VerbPropertiesCE` | 38 | true x36, false x2 |
| `recoilAmount` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 41 | 14 distinct |
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 41 | Mounted x41 |
| `burstShotCount` | `System.Int32` | `Verse.VerbProperties` | 39 | 9 distinct |
| `defaultProjectile` | `Verse.ThingDef` | `Verse.VerbProperties` | 41 | 32 distinct |
| `hasStandardCommand` | `System.Boolean` | `Verse.VerbProperties` | 41 | true x41 |
| `minRange` | `System.Single` | `Verse.VerbProperties` | 41 | 9 distinct |
| `muzzleFlashScale` | `System.Single` | `Verse.VerbProperties` | 41 | 12 distinct |
| `range` | `System.Single` | `Verse.VerbProperties` | 41 | 17 distinct |
| `soundCast` | `Verse.SoundDef` | `Verse.VerbProperties` | 39 | 28 distinct |
| `soundCastTail` | `Verse.SoundDef` | `Verse.VerbProperties` | 41 | GunTail_Heavy x41 |
| `targetParams` | `RimWorld.TargetingParameters` | `Verse.VerbProperties` | 41 | (nested) |
| `ticksBetweenBurstShots` | `System.Int32` | `Verse.VerbProperties` | 39 | 16 distinct |
| `verbClass` | `System.Type` | `Verse.VerbProperties` | 41 | CombatExtended.Verb_ShootCE x41 |
| `warmupTime` | `System.Single` | `Verse.VerbProperties` | 41 | 9 distinct |

#### verbClass `CombatExtended.Verb_ShootMortarCE`, properties Class `CombatExtended.VerbPropertiesCE` (15 entries)

| field | C# type | declared by | used in n entries | values (if few) |
|---|---|---|---|---|
| `circularError` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 15 | 1 x11, 0.5 x3, 0.6 x1 |
| `indirectFirePenalty` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 15 | 0.125 x11, 0.075 x3, 0.09 x1 |
| `recoilAmount` | `System.Single` | `CombatExtended.VerbPropertiesCE` | 15 | 1.5 x5, 0 x5, 0.5 x3, 2 x1, 0.1 x1 |
| `recoilPattern` | `CombatExtended.RecoilPattern` | `CombatExtended.VerbPropertiesCE` | 15 | Mounted x15 |
| `burstShotCount` | `System.Int32` | `Verse.VerbProperties` | 15 | 1 x10, 3 x3, 6 x1, 2 x1 |
| `defaultProjectile` | `Verse.ThingDef` | `Verse.VerbProperties` | 15 | 12 distinct |
| `forceNormalTimeSpeed` | `System.Boolean` | `Verse.VerbProperties` | 15 | false x15 |
| `hasStandardCommand` | `System.Boolean` | `Verse.VerbProperties` | 15 | true x15 |
| `minRange` | `System.Single` | `Verse.VerbProperties` | 15 | 25 x11, 20 x1, 100 x1, 40 x1, 8 x1 |
| `muzzleFlashScale` | `System.Single` | `Verse.VerbProperties` | 15 | 100 x7, 22 x3, 50 x2, 200 x1, 150 x1, 70 x1 |
| `range` | `System.Single` | `Verse.VerbProperties` | 15 | 12 distinct |
| `requireLineOfSight` | `System.Boolean` | `Verse.VerbProperties` | 15 | false x15 |
| `soundCast` | `Verse.SoundDef` | `Verse.VerbProperties` | 15 | 12 distinct |
| `soundCastTail` | `Verse.SoundDef` | `Verse.VerbProperties` | 15 | GunTail_Heavy x15 |
| `stopBurstWithoutLos` | `System.Boolean` | `Verse.VerbProperties` | 15 | false x15 |
| `targetParams` | `RimWorld.TargetingParameters` | `Verse.VerbProperties` | 15 | (nested) |
| `ticksBetweenBurstShots` | `System.Int32` | `Verse.VerbProperties` | 15 | 0 x10, 300 x1, 45 x1, 40 x1, 20 x1, 42 x1 |
| `verbClass` | `System.Type` | `Verse.VerbProperties` | 15 | CombatExtended.Verb_ShootMortarCE x15 |
| `warmupTime` | `System.Single` | `Verse.VerbProperties` | 15 | 0.5 x11, 1 x2, 10 x1, 3.0500000000000003 x1 |

### 3c. Distinct exact shapes (verbClass, Class, exact field-name set)

6 distinct shapes.

1. `CombatExtended.Verb_ShootCE` / `CombatExtended.VerbPropertiesCE` x36: burstShotCount, defaultProjectile, hasStandardCommand, ignorePartialLoSBlocker, minRange, muzzleFlashScale, range, recoilAmount, recoilPattern, soundCast, soundCastTail, targetParams, ticksBetweenBurstShots, verbClass, warmupTime  
   e.g. Turret_20mmFlak38_Weapon, Turret_20mmSPzMarder_Weapon, Turret_25mmSIDAM_Weapon
2. `CombatExtended.Verb_ShootMortarCE` / `CombatExtended.VerbPropertiesCE` x15: burstShotCount, circularError, defaultProjectile, forceNormalTimeSpeed, hasStandardCommand, indirectFirePenalty, minRange, muzzleFlashScale, range, recoilAmount, recoilPattern, requireLineOfSight, soundCast, soundCastTail, stopBurstWithoutLos, targetParams, ticksBetweenBurstShots, verbClass, warmupTime  
   e.g. Turret_122mmGvozdika_indirect_Weapon, Turret_150mmSIG33_indirect_Weapon, Turret_152mmMsta_indirect_Weapon
3. `CombatExtended.Verb_ShootCE` / `CombatExtended.VerbPropertiesCE` x3: burstShotCount, defaultProjectile, hasStandardCommand, minRange, muzzleFlashScale, range, recoilAmount, recoilPattern, soundCast, soundCastTail, targetParams, ticksBetweenBurstShots, verbClass, warmupTime  
   e.g. Turret_122mmGvozdika_Weapon, Turret_150mmSIG33_Weapon, Turret_75mmLEIG18_Weapon
4. `CombatExtended.Verb_ShootCE` / `CombatExtended.VerbPropertiesCE` x2: defaultProjectile, hasStandardCommand, ignorePartialLoSBlocker, minRange, muzzleFlashScale, range, recoilAmount, recoilPattern, soundCastTail, targetParams, verbClass, warmupTime  
   e.g. Turret_20mmM61Vulcan_Weapon, Turret_30mmGAU8Avenger_Weapon
5. `CombatExtended.VerbCIWSProjectile` / `CombatExtended.VerbProperties_CIWSProjectile` x2: burstShotCount, defaultProjectile, hasStandardCommand, holdFireDesc, holdFireIcon, holdFireLabel, range, recoilPattern, ticksBetweenBurstShots, verbClass, warmupTime  
   e.g. Turret_20mmM61Vulcan_Weapon, Turret_30mmGAU8Avenger_Weapon
6. `CombatExtended.VerbCIWSSkyfaller` / `CombatExtended.VerbProperties_CIWSSkyfaller` x2: burstShotCount, defaultProjectile, hasStandardCommand, holdFireDesc, holdFireLabel, range, recoilPattern, ticksBetweenBurstShots, verbClass, warmupTime  
   e.g. Turret_20mmM61Vulcan_Weapon, Turret_30mmGAU8Avenger_Weapon


Notes: all 60 verb entries are written by AMC (none inherited from a CE or Core parent); they sit in the 56 turret gun ThingDefs (the two rotary guns have three entries each: one `Verb_ShootCE` plus the two CIWS verbs). `targetParams` (`RimWorld.TargetingParameters`, vanilla) only ever sets `canTargetLocations`. `holdFireLabel`/`holdFireDesc` are strings; CE's defaults for them are translation keys (`HoldCloseInProjectilesFire` etc., read from decompiled constructors).

## 4. Parents from outside AMC


Method: every top-level AMC node with `ParentName`; parent chosen with the game rule (`XmlInheritance.GetBestParentFor`: highest load order not above the child; order Core < CE < AMC). A parent is external when the chosen node is not in AMC. Nested (non-top-level) ParentName attributes in AMC: 0.

| ParentName | AMC users | def element types of users (Class attr) | chosen parent defined in | also defined in |
|---|---|---|---|---|
| `AdvancedAmmoRecipeBase` | 56 (0 abstract) | RecipeDef x56 | CE $CE/Defs/Ammo/AmmoBases.xml:131 | - |
| `BaseExplosiveBullet` | 37 (37 abstract) | ThingDef x37 | CE $CE/Defs/Ammo/AmmoBases.xml:106 | - |
| `BaseTurretGun` | 35 (0 abstract) | ThingDef x35 | CE $CE/Defs/ThingDefs_Misc/Weapons_Turrets.xml:4 | - |
| `MediumAmmoBase` | 30 (30 abstract) | ThingDef[Class=CombatExtended.AmmoDef] x30 | CE $CE/Defs/Ammo/AmmoBases.xml:72 | - |
| `BaseArtilleryWeapon` | 15 (0 abstract) | ThingDef x15 | Core $CORE/Defs/ThingDefs_Buildings/Buildings_Security_Turrets.xml:24 | - |
| `BaseBulletCE` | 8 (8 abstract) | ThingDef x8 | CE $CE/Defs/Ammo/AmmoBases.xml:88 | - |
| `MoteBase` | 6 (0 abstract) | ThingDef x6 | Core $CORE/Defs/Effects/Mote_Visual.xml:6 | - |
| `BaseWeaponTurret` | 6 (0 abstract) | ThingDef x6 | Core $CORE/Defs/ThingDefs_Buildings/Buildings_Security_Turrets.xml:6 | - |
| `Base20x102mmNATOBullet` | 4 (0 abstract) | ThingDef x4 | CE $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:96 | - |
| `BuildingBase` | 4 (2 abstract) | ThingDef x4 | Core $CORE/Defs/ThingDefs_Buildings/Buildings_Base.xml:4 | - |
| `ResourceBase` | 3 (3 abstract) | ThingDef x3 | Core $CORE/Defs/ThingDefs_Items/Items_Resource_Base.xml:4 | - |
| `BaseFragment` | 2 (0 abstract) | ThingDef x2 | CE $CE/Defs/Ammo/AmmoBases.xml:100 | - |
| `FleckBase_Thrown` | 2 (1 abstract) | FleckDef x2 | Core $CORE/Defs/Effects/Fleck_Visual.xml:29 | - |
| `HeavyAmmoBase` | 1 (1 abstract) | ThingDef[Class=CombatExtended.AmmoDef] x1 | CE $CE/Defs/Ammo/AmmoBases.xml:79 | - |
| `Bullet` | 1 (0 abstract) | DamageDef x1 | Core $CORE/Defs/DamageDefs/Damages_RangedWeapon.xml:21 | - |
| `BenchBase` | 1 (0 abstract) | ThingDef x1 | Core $CORE/Defs/ThingDefs_Buildings/Buildings_Production.xml:125 | - |

### 4b. Chains

**`AdvancedAmmoRecipeBase`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 131-136: `<RecipeDef Name="AdvancedAmmoRecipeBase" ParentName="AmmoRecipeBase" Abstract="true">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 115-129: `<RecipeDef Name="AmmoRecipeBase" Abstract="true">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`BaseExplosiveBullet`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 106-111: `<ThingDef Name="BaseExplosiveBullet" ParentName="BaseBulletCE" Abstract="True">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 88-98: `<ThingDef Name="BaseBulletCE" ParentName="BaseBullet" Class="CombatExtended.AmmoDef" Abstract="True">`
  3. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 98-109: `<ThingDef Name="BaseBullet" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`BaseTurretGun`** (CE):
  1. `CE` $CE/Defs/ThingDefs_Misc/Weapons_Turrets.xml lines 4-23: `<ThingDef Name="BaseTurretGun" ParentName="BaseGun" Abstract="True">`
  2. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 39-62: `<ThingDef Name="BaseGun" ParentName="BaseWeapon" Abstract="True">`
  3. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 4-35: `<ThingDef Name="BaseWeapon" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`MediumAmmoBase`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 72-77: `<ThingDef Name="MediumAmmoBase" ParentName="AmmoBase" Class="CombatExtended.AmmoDef" Abstract="True">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 6-43: `<ThingDef Name="AmmoBase" Class="CombatExtended.AmmoDef" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`BaseArtilleryWeapon`** (Core):
  1. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Security_Turrets.xml lines 24-28: `<ThingDef Name="BaseArtilleryWeapon" ParentName="BaseWeaponTurret" Abstract="True">`
  2. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Security_Turrets.xml lines 6-22: `<ThingDef Name="BaseWeaponTurret" ParentName="BaseWeapon" Abstract="True">`
  3. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 4-35: `<ThingDef Name="BaseWeapon" Abstract="True">`

**`BaseBulletCE`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 88-98: `<ThingDef Name="BaseBulletCE" ParentName="BaseBullet" Class="CombatExtended.AmmoDef" Abstract="True">`
  2. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 98-109: `<ThingDef Name="BaseBullet" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`MoteBase`** (Core):
  1. `Core` $CORE/Defs/Effects/Mote_Visual.xml lines 6-19: `<ThingDef Name="MoteBase" Abstract="True">`

**`BaseWeaponTurret`** (Core):
  1. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Security_Turrets.xml lines 6-22: `<ThingDef Name="BaseWeaponTurret" ParentName="BaseWeapon" Abstract="True">`
  2. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 4-35: `<ThingDef Name="BaseWeapon" Abstract="True">`

**`Base20x102mmNATOBullet`** (CE):
  1. `CE` $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml lines 96-108: `<ThingDef Name="Base20x102mmNATOBullet" ParentName="BaseBulletCE" Abstract="true">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 88-98: `<ThingDef Name="BaseBulletCE" ParentName="BaseBullet" Class="CombatExtended.AmmoDef" Abstract="True">`
  3. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 98-109: `<ThingDef Name="BaseBullet" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`BuildingBase`** (Core):
  1. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Base.xml lines 4-18: `<ThingDef Name="BuildingBase" Abstract="True">`

**`ResourceBase`** (Core):
  1. `Core` $CORE/Defs/ThingDefs_Items/Items_Resource_Base.xml lines 4-24: `<ThingDef Name="ResourceBase" Abstract="True">`

**`BaseFragment`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 100-104: `<ThingDef Name="BaseFragment" ParentName="BaseBulletCE" Class="CombatExtended.AmmoDef" Abstract="True">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 88-98: `<ThingDef Name="BaseBulletCE" ParentName="BaseBullet" Class="CombatExtended.AmmoDef" Abstract="True">`
  3. `Core` $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml lines 98-109: `<ThingDef Name="BaseBullet" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`FleckBase_Thrown`** (Core):
  1. `Core` $CORE/Defs/Effects/Fleck_Visual.xml lines 29-31: `<FleckDef Name="FleckBase_Thrown" ParentName="FleckBase" Abstract="True">`
  2. `Core` $CORE/Defs/Effects/Fleck_Visual.xml lines 4-11: `<FleckDef Name="FleckBase" Abstract="True">`

**`HeavyAmmoBase`** (CE):
  1. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 79-84: `<ThingDef Name="HeavyAmmoBase" ParentName="AmmoBase" Class="CombatExtended.AmmoDef" Abstract="True">`
  2. `CE` $CE/Defs/Ammo/AmmoBases.xml lines 6-43: `<ThingDef Name="AmmoBase" Class="CombatExtended.AmmoDef" Abstract="True">`
  Without CE: no node with this Name -> "Could not find parent node" error unless a stand-in is supplied

**`Bullet`** (Core):
  1. `Core` $CORE/Defs/DamageDefs/Damages_RangedWeapon.xml lines 21-34: `<DamageDef Name="Bullet">`

**`BenchBase`** (Core):
  1. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Production.xml lines 125-151: `<ThingDef Name="BenchBase" ParentName="BuildingBase" Abstract="True">`
  2. `Core` $CORE/Defs/ThingDefs_Buildings/Buildings_Base.xml lines 4-18: `<ThingDef Name="BuildingBase" Abstract="True">`

### 4c. XML of each CE-defined link (verbatim from the CE files)

#### `AmmoBase` — $CE/Defs/Ammo/AmmoBases.xml lines 6-43 (38 lines)

```xml
	<ThingDef Class="CombatExtended.AmmoDef" Name="AmmoBase" Abstract="True">
		<thingClass>CombatExtended.AmmoThing</thingClass>
		<label>unspecified ammunition</label>
		<category>Item</category>
		<resourceReadoutPriority>Middle</resourceReadoutPriority>
		<useHitPoints>true</useHitPoints>
		<statBases>
			<MaxHitPoints>100</MaxHitPoints>
			<Beauty>-5</Beauty>
			<Flammability>1</Flammability>
			<DeteriorationRate>2</DeteriorationRate>
		</statBases>
		<selectable>true</selectable>
		<altitudeLayer>Item</altitudeLayer>
		<stackLimit>5000</stackLimit>
		<soundInteract>Metal_Drop</soundInteract>
		<soundDrop>Metal_Drop</soundDrop>
		<menuHidden>True</menuHidden><!-- Toggled by AmmoInjector.cs -->
		<destroyOnDrop>True</destroyOnDrop><!-- Toggled by AmmoInjector.cs -->
		<comps>
			<li Class="CompProperties_Forbiddable" />
		</comps>
		<alwaysHaulable>true</alwaysHaulable>
		<drawGUIOverlay>true</drawGUIOverlay>
		<rotatable>false</rotatable>
		<pathCost>15</pathCost>
		<tradeTags>
			<li>CE_AmmoInjector</li>
			<li>CE_Ammo</li>
		</tradeTags>
		<tradeability>None</tradeability>
		<tickerType>Normal</tickerType>
		<cookOffSpeed>0.2</cookOffSpeed>
		<cookOffFlashScale>10</cookOffFlashScale>
		<cookOffSound>Shot_AssaultRifle</cookOffSound>
		<cookOffTailSound>GunTail_Medium</cookOffTailSound>
		<techLevel>Industrial</techLevel>
	</ThingDef>
```

#### `MediumAmmoBase` — $CE/Defs/Ammo/AmmoBases.xml lines 72-77 (6 lines)

```xml
	<ThingDef Class="CombatExtended.AmmoDef" Name="MediumAmmoBase" ParentName="AmmoBase" Abstract="True">
		<tradeTags Inherit="False">
			<li>CE_AmmoInjector</li>
			<li>CE_MediumAmmo</li>
		</tradeTags>
	</ThingDef>
```

#### `HeavyAmmoBase` — $CE/Defs/Ammo/AmmoBases.xml lines 79-84 (6 lines)

```xml
	<ThingDef Class="CombatExtended.AmmoDef" Name="HeavyAmmoBase" ParentName="AmmoBase" Abstract="True">
		<tradeTags Inherit="False">
			<li>CE_AmmoInjector</li>
			<li>CE_HeavyAmmo</li>
		</tradeTags>
	</ThingDef>
```

#### `BaseBulletCE` — $CE/Defs/Ammo/AmmoBases.xml lines 88-98 (11 lines)

```xml
	<ThingDef Class="CombatExtended.AmmoDef" Name="BaseBulletCE" ParentName="BaseBullet" Abstract="True">
		<thingClass>CombatExtended.BulletCE</thingClass>
		<projectile Class="CombatExtended.ProjectilePropertiesCE">
			<explosionDamageFalloff>true</explosionDamageFalloff>
		</projectile>
		<comps>
		<li Class="CombatExtended.CompProperties_CIWSImpactHandler">
			<compClass>CombatExtended.CompCIWSImpactHandler_Projectile</compClass>
		</li>
		</comps>
	</ThingDef>
```

#### `BaseFragment` — $CE/Defs/Ammo/AmmoBases.xml lines 100-104 (5 lines)

```xml
	<ThingDef Class="CombatExtended.AmmoDef" Name="BaseFragment" ParentName="BaseBulletCE" Abstract="True">
		<projectile Class="CombatExtended.ProjectilePropertiesCE">
			<alwaysFreeIntercept>true</alwaysFreeIntercept>
		</projectile>
	</ThingDef>
```

#### `BaseExplosiveBullet` — $CE/Defs/Ammo/AmmoBases.xml lines 106-111 (6 lines)

```xml
	<ThingDef Name="BaseExplosiveBullet" ParentName="BaseBulletCE" Abstract="True">
		<projectile Class="CombatExtended.ProjectilePropertiesCE">
			<suppressionFactor>3.0</suppressionFactor>
			<dangerFactor>2.0</dangerFactor>
		</projectile>
	</ThingDef>
```

#### `AmmoRecipeBase` — $CE/Defs/Ammo/AmmoBases.xml lines 115-129 (15 lines)

```xml
	<RecipeDef Name="AmmoRecipeBase" Abstract="true">
		<workSpeedStat>GeneralLaborSpeed</workSpeedStat>
		<effectWorking>Cook</effectWorking>
		<soundWorking>Recipe_Machining</soundWorking>
		<allowMixingIngredients>true</allowMixingIngredients>
		<workAmount>10000</workAmount>
		<workSkill>Crafting</workSkill>
		<workSkillLearnFactor>0.5</workSkillLearnFactor>
		<targetCountAdjustment>20</targetCountAdjustment>
		<recipeUsers>
			<!-- Need an empty list here or the ammo injector will throw a null ref exception -->
		</recipeUsers>
		<conceptLearned>CE_AmmoCrafting</conceptLearned>
		<unfinishedThingDef>UnfinishedAmmo</unfinishedThingDef>
	</RecipeDef>
```

#### `AdvancedAmmoRecipeBase` — $CE/Defs/Ammo/AmmoBases.xml lines 131-136 (6 lines)

```xml
	<RecipeDef Name="AdvancedAmmoRecipeBase" ParentName="AmmoRecipeBase" Abstract="true">
		<researchPrerequisite>CE_AdvancedAmmo</researchPrerequisite>
		<skillRequirements>
			<Crafting>6</Crafting>
		</skillRequirements>
	</RecipeDef>
```

#### `Base20x102mmNATOBullet` — $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml lines 96-108 (13 lines)

```xml
	<ThingDef Name="Base20x102mmNATOBullet" ParentName="BaseBulletCE" Abstract="true">
		<graphicData>
			<texPath>Things/Projectile/Bullet_Big</texPath>
			<graphicClass>Graphic_Single</graphicClass>
		</graphicData>
		<projectile Class="CombatExtended.ProjectilePropertiesCE">
			<damageDef>Bullet</damageDef>
			<speed>182</speed>
			<dropsCasings>true</dropsCasings>
			<casingMoteDefname>Fleck_RifleAmmoCasings_HighCal</casingMoteDefname>
			<casingFilthDefname>Filth_RifleAmmoCasings_HighCal</casingFilthDefname>
		</projectile>
	</ThingDef>
```

#### `BaseTurretGun` — $CE/Defs/ThingDefs_Misc/Weapons_Turrets.xml lines 4-23 (20 lines)

```xml
	<ThingDef Name="BaseTurretGun" ParentName="BaseGun" Abstract="True">
		<statBases>
			<Mass>1</Mass>
		</statBases>
		<relicChance>0</relicChance>
		<soundInteract>Interact_Rifle</soundInteract>
		<weaponTags>
			<li>Gun</li>
			<li>TurretGun</li>
		</weaponTags>
		<tradeability>None</tradeability>
		<destroyOnDrop>True</destroyOnDrop>
		<generateAllowChance>0</generateAllowChance>
		<smeltable>false</smeltable>
		<modExtensions>
			<li Class="CombatExtended.ThingDefExtensionCE">
				<MenuHidden>True</MenuHidden>
			</li>
		</modExtensions>
	</ThingDef>
```


### 4d. What the CE-defined parents contribute to resolved AMC defs (needed in any stand-in parent)

Def references written by CE parents (all inherited by AMC defs):

| wanted def type | defName | resolves in | element | defined in |
|---|---|---|---|---|
| `ConceptDef` | `CE_AmmoCrafting` | CE | conceptLearned | $CE/Defs/Tutor/Concepts_NotedSelfshow.xml:27 |
| `ResearchProjectDef` | `CE_AdvancedAmmo` | CE | researchPrerequisite | $CE/Defs/ResearchProjectDefs/ResearchProjects.xml:86 |
| `ThingDef` | `UnfinishedAmmo` | CE | unfinishedThingDef | $CE/Defs/ThingDefs_Items/Items_Unfinished.xml:4 |
| `SkillDef` | `Crafting` | Core | workSkill; <skillRequirements>/<defName-as-element-name> | $CORE/Defs/SkillDefs/Skills.xml:193 |
| `StatDef` | `Beauty` | Core | <statBases>/<defName-as-element-name> | $CORE/Defs/Stats/Stats_Basics_General.xml:210 |
| `StatDef` | `DeteriorationRate` | Core | <statBases>/<defName-as-element-name> | $CORE/Defs/Stats/Stats_Basics_General.xml:165 |
| `StatDef` | `Flammability` | Core | <statBases>/<defName-as-element-name> | $CORE/Defs/Stats/Stats_Basics_General.xml:136 |
| `StatDef` | `GeneralLaborSpeed` | Core | workSpeedStat | $CORE/Defs/Stats/Stats_Pawns_WorkRecipes.xml:33 |
| `StatDef` | `MaxHitPoints` | Core | <statBases>/<defName-as-element-name> | $CORE/Defs/Stats/Stats_Basics_General.xml:4 |
| `DamageDef` | `Bullet` | Core | damageDef | $CORE/Defs/DamageDefs/Damages_RangedWeapon.xml:21 |
| `EffecterDef` | `Cook` | Core | effectWorking | $CORE/Defs/Effects/Effecter_Recipes.xml:161 |
| `SoundDef` | `GunTail_Medium` | Core | cookOffTailSound | $CORE/Defs/SoundDefs/World_Oneshots_Tails.xml:22 |
| `SoundDef` | `Metal_Drop` | Core | soundInteract; soundDrop | $CORE/Defs/SoundDefs/Interact_Oneshots_PickupDrop.xml:53 |
| `SoundDef` | `Recipe_Machining` | Core | soundWorking | $CORE/Defs/SoundDefs/Interact_Sustainers_Work.xml:901 |
| `SoundDef` | `Shot_AssaultRifle` | Core | cookOffSound | $CORE/Defs/SoundDefs/World_Oneshots_Weapons.xml:507 |

CE types named by CE parents (not by AMC XML): `CombatExtended.AmmoThing` (text of <thingClass>); `CombatExtended.BulletCE` (text of <thingClass>); `CombatExtended.CompCIWSImpactHandler_Projectile` (text of <compClass>); `CombatExtended.CompProperties_CIWSImpactHandler` (element <li> in <comps>); `CombatExtended.ThingDefExtensionCE` (element <li> in <modExtensions>)

Note: `Class="CombatExtended.AmmoDef"` on `BaseBulletCE`/`BaseFragment` does not reach AMC children: XmlInheritance replaces the parent's attributes with the child's, and AMC projectile defs do not restate it. Resolved AMC projectile defs are plain `Verse.ThingDef`.

### 4e. CE XML patches (`$CE/Patches`, 100 files, 1674 xpaths) that select an AMC def or any external ancestor of an AMC def

Method: every `<xpath>` in `$CE/Patches/**/*.xml` evaluated with .NET `XmlDocument.SelectNodes` (the engine the game uses) against one document holding all Core + CE + AMC def nodes, unpatched. Static evaluation: effects of earlier patches on later xpaths, `PatchOperationConditional` gating and CE's C# patch operations without xpath are not modelled.

Hits on AMC-defined nodes: **0**. Hits on ancestors: 4.

- `/Patches/Core/DamageDefs/Damages_BuildingModifiers.xml` PatchOperationAdd `Defs/DamageDef[defName="Bullet"]` -> Core|DamageDef|Bullet; value: `<buildingDamageFactor>0.25</buildingDamageFactor><plantDamageFactor>0.25</plantDamageFactor>`
- `/Patches/Core/DamageDefs/Damages_LocalInjury.xml` PatchOperationAttributeSet `Defs/DamageDef[defName="Bullet"]` -> Core|DamageDef|Bullet; value: `Bullet` attribute: Name
- `/Patches/Core/DamageDefs/Damages_LocalInjury.xml` PatchOperationAdd `Defs/DamageDef[defName="Bullet"]` -> Core|DamageDef|Bullet; value: `<soundExplosion>Explosion_Bomb</soundExplosion>`
- `/Patches/Core/ThingDefs_Misc/Weapons_Guns.xml` PatchOperationAdd `Defs/ThingDef[@Name="BaseWeaponTurret"]` -> Core|ThingDef|Name=BaseWeaponTurret; value: `<relicChance>0</relicChance>`


## 5. Def references to defs AMC does not define


### 5a. Typed def references (verified with the field type from assembly metadata)

Method: the typed walk of every resolved concrete AMC def records each reference made through a Def-typed field, a list/dictionary of Defs, or a custom-loader element (StatModifier, ThingDefCountClass, SkillRequirement, CE AmmoLink), with the wanted Def type. Each is looked up by defName and type compatibility in AMC, then Core, then CE root `Defs/`. "Source" is the mod whose XML wrote the referencing element (AMC, or a CE/Core parent that the AMC def inherits from).

| resolved in | written in | distinct (type,defName) | distinct source nodes |
|---|---|---|---|
| AMC | AMC | 466 | 1123 |
| CE | AMC | 40 | 608 |
| CE | CE | 3 | 3 |
| Core | AMC | 84 | 1394 |
| Core | CE | 12 | 14 |
| Core | Core | 23 | 27 |
| NOWHERE | AMC | 2 | 5 |

#### CE-only defs referenced from AMC-written XML (40)

| wanted def type | defName | refs (distinct AMC/CE source nodes) | where (element: count) | defined as / in | MayRequire |
|---|---|---|---|---|---|
| `AmmoCategoryDef` | `Antigrain` | 1 | ammoClass: 1 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Advanced.xml:74 |  |
| `AmmoCategoryDef` | `ArmorPiercing` | 4 | ammoClass: 4 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:11 |  |
| `AmmoCategoryDef` | `ExplosiveAP` | 10 | ammoClass: 10 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:41 |  |
| `AmmoCategoryDef` | `GrenadeHE` | 20 | ammoClass: 20 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:4 |  |
| `AmmoCategoryDef` | `GrenadeHETF` | 4 | ammoClass: 4 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:18 |  |
| `AmmoCategoryDef` | `GrenadeIncendiary` | 7 | ammoClass: 7 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:32 |  |
| `AmmoCategoryDef` | `IncendiaryAP` | 1 | ammoClass: 1 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:33 |  |
| `AmmoCategoryDef` | `RocketHEAT` | 2 | ammoClass: 2 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Rockets.xml:4 |  |
| `AmmoCategoryDef` | `Sabot` | 6 | ammoClass: 6 | CombatExtended.AmmoCategoryDef $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:25 |  |
| `AmmoDef` | `Ammo_20x102mmNATO_AP` | 1 | <ammoTypes>/<defName-as-element-name>: 1 | ThingDef[Class=CombatExtended.AmmoDef] $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:44 |  |
| `AmmoDef` | `Ammo_20x102mmNATO_HE` | 1 | <ammoTypes>/<defName-as-element-name>: 1 | ThingDef[Class=CombatExtended.AmmoDef] $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:67 |  |
| `AmmoDef` | `Ammo_20x102mmNATO_Incendiary` | 1 | <ammoTypes>/<defName-as-element-name>: 1 | ThingDef[Class=CombatExtended.AmmoDef] $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:55 |  |
| `AmmoDef` | `Ammo_20x102mmNATO_Sabot` | 1 | <ammoTypes>/<defName-as-element-name>: 1 | ThingDef[Class=CombatExtended.AmmoDef] $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:79 |  |
| `AmmoSetDef` | `AmmoSet_20x102mmNATO` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_20x138mmB` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/20x138mmB.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_20x139mm` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/20x139mm.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_25x137mmNATO` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/25x137mmNATO.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_30x165mm` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/30x165mm.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_30x170mm` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/30x170mm.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_30x173mmNATO` | 2 | additionalAmmoSets/li: 1; ammoSet: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:13 |  |
| `AmmoSetDef` | `AmmoSet_40x365mmBofors` | 1 | similarTo: 1 | CombatExtended.AmmoSetDef $CE/Defs/Ammo/Shell/40x365mmBofors.xml:13 |  |
| `ConceptDef` | `CE_MortarDirectFire` | 32 | spawnedConceptLearnOpportunity: 32 | ConceptDef $CE/Defs/Tutor/Concepts_NotedOpportunistic.xml:89 |  |
| `StatDef` | `AimingAccuracy` | 8 | <statBases>/<defName-as-element-name>: 8 | StatDef $CE/Defs/Stats/Stats_Pawns_Combat.xml:6 |  |
| `StatDef` | `Bulk` | 112 | <statBases>/<defName-as-element-name>: 112 | StatDef $CE/Defs/Stats/Stats_Basics_Inventory.xml:4 |  |
| `StatDef` | `NightVisionEfficiency_Weapon` | 6 | <statBases>/<defName-as-element-name>: 6 | StatDef $CE/Defs/Stats/Stats_NightVision.xml:67 |  |
| `StatDef` | `ReloadSpeed` | 3 | <statBases>/<defName-as-element-name>: 3 | StatDef $CE/Defs/Stats/Stats_Pawns_Combat.xml:46 |  |
| `StatDef` | `ShotSpread` | 56 | <statBases>/<defName-as-element-name>: 56 | StatDef $CE/Defs/Stats/Stats_Weapons_Ranged.xml:58 |  |
| `StatDef` | `SightsEfficiency` | 56 | <statBases>/<defName-as-element-name>: 56 | StatDef $CE/Defs/Stats/Stats_Weapons_Ranged.xml:4 |  |
| `StatDef` | `SwayFactor` | 56 | <statBases>/<defName-as-element-name>: 56 | StatDef $CE/Defs/Stats/Stats_Weapons_Ranged.xml:91 |  |
| `DamageDef` | `Bomb_Secondary` | 3 | def: 3 | DamageDef $CE/Defs/DamageDefs/Damages_LocalInjury.xml:52 |  |
| `DamageDef` | `Flame_Secondary` | 2 | def: 2 | DamageDef $CE/Defs/DamageDefs/Damages_LocalInjury.xml:71 |  |
| `DamageDef` | `Fragment` | 2 | damageDef: 2 | DamageDef $CE/Defs/DamageDefs/Damages_LocalInjury.xml:30 |  |
| `FleckDef` | `Fleck_SparkThrownFast` | 3 | explosionFleckDef: 2; fleckDef: 1 | FleckDef $CE/Defs/Effects/ProjectileFX_Flecks.xml:28 |  |
| `ThingCategoryDef` | `Ammo` | 1 | parent: 1 | ThingCategoryDef $CE/Defs/Ammo/ThingCategories.xml:4 |  |
| `ThingDef` | `Bullet_20x102mmNATO_AP` | 3 | defaultProjectile: 3 | ThingDef $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:110 |  |
| `ThingDef` | `Bullet_30x173mmNATO_AP` | 3 | defaultProjectile: 3 | ThingDef $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:109 |  |
| `ThingDef` | `FSX` | 93 | thingDefs/li: 92; thingDef: 1 | ThingDef $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:48 |  |
| `ThingDef` | `Fragment_Large` | 45 | <fragments>/<defName-as-element-name>: 45 | ThingDef $CE/Defs/Ammo/Projectiles_Fragments.xml:3 |  |
| `ThingDef` | `Fragment_Small` | 55 | <fragments>/<defName-as-element-name>: 47; thingDef: 8 | ThingDef $CE/Defs/Ammo/Projectiles_Fragments.xml:45 |  |
| `ThingDef` | `Prometheum` | 1 | thingDef: 1 | ThingDef $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:6 |  |

#### CE-only defs referenced only through CE-defined parents that AMC defs inherit (a stand-in parent that copies CE needs them) (3)

| wanted def type | defName | refs (distinct AMC/CE source nodes) | where (element: count) | defined as / in | MayRequire |
|---|---|---|---|---|---|
| `ConceptDef` | `CE_AmmoCrafting` | 1 | conceptLearned: 1 | ConceptDef $CE/Defs/Tutor/Concepts_NotedSelfshow.xml:27 |  |
| `ResearchProjectDef` | `CE_AdvancedAmmo` | 1 | researchPrerequisite: 1 | ResearchProjectDef $CE/Defs/ResearchProjectDefs/ResearchProjects.xml:86 |  |
| `ThingDef` | `UnfinishedAmmo` | 1 | unfinishedThingDef: 1 | ThingDef $CE/Defs/ThingDefs_Items/Items_Unfinished.xml:4 |  |

#### Typed references from AMC-written XML that resolve nowhere (AMC, Core, CE root Defs) (2)

| wanted def type | defName | refs (distinct AMC/CE source nodes) | where (element: count) | defined as / in | MayRequire |
|---|---|---|---|---|---|
| `ThingDef` | `ArtilleryMachining` | 4 | recipeUsers/li: 4 | NOWHERE | MayRequire=AMandRP10.ND |
| `ThingDef` | `FT_transformer` | 1 | linkableFacilities/li: 1 | NOWHERE | MayRequireAnyOf=Aoba.Fortress.Industrial.Citadel,Aoba.Fortress.Industrial.Citadel_steam |

#### Typed references from CE parents that resolve nowhere (0)

none

#### Typed references from Core parents that resolve nowhere (DLC or generated defs; not an AMC concern) (0)

none

#### Typed references from AMC XML where the name exists only with another def type (0)

none

#### Typed references from AMC XML that resolve only in a CE DLC folder (0)

none

### 5b. Untyped scan (as requested): AMC raw text nodes / element names equal to a CE-only defName

Method: defName sets: AMC 599 names, Core 5690, CE root Defs 3845; CE-only = CE minus AMC minus Core = 3816 names. Every leaf text node of AMC raw XML (all 688 top-level nodes incl. abstract, comments excluded) whose trimmed text equals a CE-only defName, grouped by element (for `li`, the list element name); likewise every element NAME equal to a CE-only defName. This is name-only: no type check.

| CE-only defName | CE def type(s) | CE file | as text in (element: count) | as element name in |
|---|---|---|---|---|
| `120mm` | SoundDef | $CE/Defs/SoundDefs/Shot_Weapons.xml:79 | clipPath: 1 | - |
| `AimingAccuracy` | StatDef | $CE/Defs/Stats/Stats_Pawns_Combat.xml:6 | - | inside <statBases>: 8 |
| `Ammo` | ThingCategoryDef | $CE/Defs/Ammo/ThingCategories.xml:4 | parent: 1 | - |
| `AmmoSet_20x102mmNATO` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:13 | similarTo: 1 | - |
| `AmmoSet_20x138mmB` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/20x138mmB.xml:13 | similarTo: 1 | - |
| `AmmoSet_20x139mm` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/20x139mm.xml:13 | similarTo: 1 | - |
| `AmmoSet_25x137mmNATO` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/25x137mmNATO.xml:13 | similarTo: 1 | - |
| `AmmoSet_30x165mm` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/30x165mm.xml:13 | similarTo: 1 | - |
| `AmmoSet_30x170mm` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/30x170mm.xml:13 | similarTo: 1 | - |
| `AmmoSet_30x173mmNATO` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:13 | additionalAmmoSets/li: 1; ammoSet: 1 | - |
| `AmmoSet_40x365mmBofors` | CombatExtended.AmmoSetDef | $CE/Defs/Ammo/Shell/40x365mmBofors.xml:13 | similarTo: 1 | - |
| `Ammo_20x102mmNATO_AP` | ThingDef[Class=CombatExtended.AmmoDef] | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:44 | - | inside <ammoTypes>: 1 |
| `Ammo_20x102mmNATO_HE` | ThingDef[Class=CombatExtended.AmmoDef] | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:67 | - | inside <ammoTypes>: 1 |
| `Ammo_20x102mmNATO_Incendiary` | ThingDef[Class=CombatExtended.AmmoDef] | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:55 | - | inside <ammoTypes>: 1 |
| `Ammo_20x102mmNATO_Sabot` | ThingDef[Class=CombatExtended.AmmoDef] | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:79 | - | inside <ammoTypes>: 1 |
| `Antigrain` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Advanced.xml:74 | ammoClass: 1 | - |
| `ArmorPiercing` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:11 | ammoClass: 4 | - |
| `Bomb_Secondary` | DamageDef | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:52 | def: 3 | - |
| `Bulk` | StatDef | $CE/Defs/Stats/Stats_Basics_Inventory.xml:4 | - | inside <statBases>: 113 |
| `Bullet_20x102mmNATO_AP` | ThingDef | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:110 | defaultProjectile: 3 | - |
| `Bullet_30x173mmNATO_AP` | ThingDef | $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:109 | defaultProjectile: 3 | - |
| `CE_MortarDirectFire` | ConceptDef | $CE/Defs/Tutor/Concepts_NotedOpportunistic.xml:89 | spawnedConceptLearnOpportunity: 33 | - |
| `ExplosiveAP` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:41 | ammoClass: 10 | - |
| `FSX` | ThingDef | $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:48 | thingDefs/li: 92; thingDef: 1 | - |
| `Filth_CannonAmmoCasings` | ThingDef | $CE/Defs/ThingDefs_Misc/Filth_Casings.xml:89 | casingFilthDefname: 34 | - |
| `Filth_RifleAmmoCasings_HighCal` | ThingDef | $CE/Defs/ThingDefs_Misc/Filth_Casings.xml:41 | casingFilthDefname: 7 | - |
| `Flame_Secondary` | DamageDef | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:71 | def: 2 | - |
| `Fleck_BigShell` | FleckDef | $CE/Defs/Effects/Flecks.xml:128 | casingMoteDefname: 34 | - |
| `Fleck_RifleAmmoCasings_HighCal` | FleckDef | $CE/Defs/Effects/Flecks.xml:50 | casingMoteDefname: 7 | - |
| `Fleck_SparkThrownFast` | FleckDef | $CE/Defs/Effects/ProjectileFX_Flecks.xml:28 | explosionFleckDef: 2; fleckDef: 1 | - |
| `Fragment` | DamageDef | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:30 | damageDef: 2 | - |
| `Fragment_Large` | ThingDef | $CE/Defs/Ammo/Projectiles_Fragments.xml:3 | - | inside <fragments>: 45 |
| `Fragment_Small` | ThingDef | $CE/Defs/Ammo/Projectiles_Fragments.xml:45 | thingDef: 8 | inside <fragments>: 47 |
| `GrenadeHE` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:4 | ammoClass: 20 | - |
| `GrenadeHETF` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:18 | ammoClass: 4 | - |
| `GrenadeIncendiary` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:32 | ammoClass: 7 | - |
| `IncendiaryAP` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:33 | ammoClass: 1 | - |
| `NightVisionEfficiency_Weapon` | StatDef | $CE/Defs/Stats/Stats_NightVision.xml:67 | - | inside <statBases>: 6 |
| `Prometheum` | ThingDef | $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:6 | thingDef: 1 | - |
| `ReloadSpeed` | StatDef | $CE/Defs/Stats/Stats_Pawns_Combat.xml:46 | - | inside <statBases>: 4 |
| `RocketHEAT` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Rockets.xml:4 | ammoClass: 2 | - |
| `Sabot` | CombatExtended.AmmoCategoryDef | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:25 | ammoClass: 6 | - |
| `ShotSpread` | StatDef | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:58 | - | inside <statBases>: 56 |
| `SightsEfficiency` | StatDef | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:4 | - | inside <statBases>: 56 |
| `SwayFactor` | StatDef | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:91 | - | inside <statBases>: 56 |

Names found by the untyped scan but not by the typed walk (string-typed fields, abstract-only nodes, or coincidental matches): `120mm`, `Filth_CannonAmmoCasings`, `Filth_RifleAmmoCasings_HighCal`, `Fleck_BigShell`, `Fleck_RifleAmmoCasings_HighCal`

Names found by the typed walk but not by the untyped scan: none

### 5c. String-typed fields whose value names a def (not cross-referenced by the loader; resolved in C# at runtime)

| field | value | value is a defName in | written in | distinct source nodes |
|---|---|---|---|---|
| `casingFilthDefname` | `Filth_CannonAmmoCasings` | CE-only | AMC | 34 |
| `casingFilthDefname` | `Filth_RifleAmmoCasings_HighCal` | CE-only | AMC | 7 |
| `casingFilthDefname` | `Filth_RifleAmmoCasings_HighCal` | CE-only | CE | 1 |
| `casingMoteDefname` | `Fleck_BigShell` | CE-only | AMC | 34 |
| `casingMoteDefname` | `Fleck_RifleAmmoCasings_HighCal` | CE-only | AMC | 7 |
| `casingMoteDefname` | `Fleck_RifleAmmoCasings_HighCal` | CE-only | CE | 1 |

String fields whose value is an AMC or Core defName (AMC-internal, listed only as counts of distinct values): {'muzzleFlashEffect': 1, 'alternateDef': 26, 'spinUpSound': 1, 'spinDownSound': 1, 'drySpinLoopSound': 1, 'drySpinDownSound': 1, 'burstSound': 2, 'startBurstSound': 1, 'endBurstSound': 1, 'tradeTags/li': 1}

Custom-loader elements written in `<li>` form rather than defName-as-element form: none



Notes for 5a-5c:
- `casingMoteDefname` / `casingFilthDefname` (`string` on `ProjectilePropertiesCE`; CE defaults `Fleck_EmptyCasing` / `Filth_RifleAmmoCasings`) are resolved in `CE_Utility` with `DefDatabase<FleckDef>.GetNamed` / `DefDatabase<ThingDef>.GetNamed` when a casing is thrown (decompiled). All 39 resolved AMC projectiles with `dropsCasings` true set both names, so CE's defaults are never relied on.
- `clipPath` `120mm` matched the CE SoundDef name `120mm` by coincidence; it is a sound file path, not a def reference.
- `spawnedConceptLearnOpportunity` `CE_MortarDirectFire` is a typed `ConceptDef` reference inside `<building>` of turret buildings (32 distinct source nodes; 33 raw nodes: two sit in abstract bases in `TurretBuilding_Base.xml` and the difference of one is presumably a base node restated by every concrete descendant; inferred, not traced).
- AMC and CE both define 9 defNames (see section 9); those are not "CE-only" and do not appear above.


### 5d. What each referenced CE-only def itself needs (one typed walk per CE def, CE inheritance resolved), and the transitive closure

Method: seed = the CE-only defs of 5a (AMC-written and CE-parent-written) plus the 4 casing defs named by string; each is resolved through CE/Core inheritance and typed-walked exactly like AMC defs; every def reference that again resolves only in CE is followed (breadth-first). Depth 0 = referenced directly by AMC XML or by a CE parent of an AMC def.

Closure size: **140 CE defs** (by depth: {0: 47, 1: 60, 2: 27, 3: 6}). By def class: {'CombatExtended.AmmoDef': 42, 'Verse.ThingDef': 42, 'Verse.ThingCategoryDef': 13, 'CombatExtended.AmmoCategoryDef': 12, 'CombatExtended.AmmoSetDef': 10, 'RimWorld.StatDef': 7, 'Verse.DamageDef': 4, 'Verse.FleckDef': 3, 'RimWorld.ConceptDef': 2, 'Verse.HediffDef': 2, 'Verse.SoundDef': 2, 'Verse.ResearchProjectDef': 1}

CE types needed by the whole closure (count of closure defs using each): `CombatExtended.AmmoThing` x42, `CombatExtended.AmmoDef` x42, `CombatExtended.ProjectilePropertiesCE` x36, `CombatExtended.CompProperties_CIWSImpactHandler` x36, `CombatExtended.CompCIWSImpactHandler_Projectile` x36, `CombatExtended.BulletCE` x34, `CombatExtended.AmmoCategoryDef` x12, `CombatExtended.SecondaryDamage` x11, `CombatExtended.AmmoSetDef` x10, `CombatExtended.AmmoLink` x10, `CombatExtended.CompProperties_Fragments` x5, `CombatExtended.StatPart_Attachments` x4, `CombatExtended.ProjectileCE_Bursting` x2, `CombatExtended.StatPart_LoadedAmmo` x1, `CombatExtended.Bipod_Sway_StatPart` x1, `CombatExtended.IncendiaryFuel` x1, `CombatExtended.CompProperties_ExplosiveCE` x1, `CombatExtended.HediffCompProperties_Prometheum` x1

Abstract parents used by the closure: `AmmoBase` (CE $CE/Defs/Ammo/AmmoBases.xml:6) x42, `BaseBulletCE` (CE $CE/Defs/Ammo/AmmoBases.xml:88) x36, `BaseBullet` (Core $CORE/Defs/ThingDefs_Misc/Weapons/BaseWeapons.xml:98) x36, `MediumAmmoBase` (CE $CE/Defs/Ammo/AmmoBases.xml:72) x34, `AmmoAutocannonShellBase` (CE $CE/Defs/Ammo/Generic/Autocannon.xml:33) x9, `HeavyAmmoBase` (CE $CE/Defs/Ammo/AmmoBases.xml:79) x8, `Base30x113mmBBullet` (CE $CE/Defs/Ammo/HighCaliber/30x113mmB.xml:184) x5, `Ammo20x102mmNATOBase` (CE $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:27) x4, `Base20x102mmNATOBullet` (CE $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:96) x4, `Base30x173mmNATOBullet` (CE $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:95) x4, `Ammo20x138mmBBase` (CE $CE/Defs/Ammo/HighCaliber/20x138mmB.xml:27) x4, `Base20x138mmBBullet` (CE $CE/Defs/Ammo/HighCaliber/20x138mmB.xml:95) x4, `Ammo25x137mmNATOBase` (CE $CE/Defs/Ammo/HighCaliber/25x137mmNATO.xml:27) x4, `Base25x137mmNATOBullet` (CE $CE/Defs/Ammo/HighCaliber/25x137mmNATO.xml:95) x4, `Ammo30x173mmNATOBase` (CE $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:27) x4, `Ammo40x365mmBoforsBase` (CE $CE/Defs/Ammo/Shell/40x365mmBofors.xml:27) x4, `Base40x365mmBoforsBullet` (CE $CE/Defs/Ammo/Shell/40x365mmBofors.xml:92) x4, `BaseExplosiveBullet` (CE $CE/Defs/Ammo/AmmoBases.xml:106) x4, `AmmoLightCannonShellBase` (CE $CE/Defs/Ammo/Generic/Shell_Cannon.xml:54) x4, `FleckBase` (Core $CORE/Defs/Effects/Fleck_Visual.xml:4) x3, `BaseFilth` (Core $CORE/Defs/ThingDefs_Misc/Filth_Various.xml:4) x3, `Ammo20x139mmBase` (CE $CE/Defs/Ammo/HighCaliber/20x139mm.xml:27) x3, `Base20x139mmBullet` (CE $CE/Defs/Ammo/HighCaliber/20x139mm.xml:95) x3, `Ammo30x165mmBase` (CE $CE/Defs/Ammo/HighCaliber/30x165mm.xml:27) x3, `Base30x165mmBullet` (CE $CE/Defs/Ammo/HighCaliber/30x165mm.xml:95) x3, `Ammo30x170mmBase` (CE $CE/Defs/Ammo/HighCaliber/30x170mm.xml:27) x3, `Base30x170mmBullet` (CE $CE/Defs/Ammo/HighCaliber/30x170mm.xml:95) x3, `Flame` (Core $CORE/Defs/DamageDefs/Damages_Environmental.xml:4) x2, `ResourceBase` (Core $CORE/Defs/ThingDefs_Items/Items_Resource_Base.xml:4) x2, `BaseFragment` (CE $CE/Defs/Ammo/AmmoBases.xml:100) x2, `BaseFilth_CE` (CE $CE/Defs/ThingDefs_Misc/Filth_Casings.xml:4) x2, `CE_CasingFleckBase` (CE $CE/Defs/Effects/Flecks.xml:4) x2, `EquipmentNightVisionBase` (CE $CE/Defs/Stats/Stats_NightVision.xml:51) x1, `BaseNightVisionPart` (CE $CE/Defs/Stats/Stats_NightVision.xml:31) x1, `Bomb` (Core $CORE/Defs/DamageDefs/Damages_Misc.xml:41) x1, `Bullet` (Core $CORE/Defs/DamageDefs/Damages_RangedWeapon.xml:21) x1, `FleckBase_Thrown` (Core $CORE/Defs/Effects/Fleck_Visual.xml:29) x1, `UnfinishedBase` (Core $CORE/Defs/ThingDefs_Items/Items_Unfinished.xml:5) x1

#### Depth-0 defs in detail

| def | class | file | parents | CE types used | CE-only defs it references | unresolved / problems |
|---|---|---|---|---|---|---|
| `Antigrain` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Advanced.xml:74 | - | CE.AmmoCategoryDef | - | - |
| `ArmorPiercing` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:11 | - | CE.AmmoCategoryDef | - | - |
| `ExplosiveAP` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:41 | - | CE.AmmoCategoryDef | - | - |
| `GrenadeHE` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:4 | - | CE.AmmoCategoryDef | - | - |
| `GrenadeHETF` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:18 | - | CE.AmmoCategoryDef | - | - |
| `GrenadeIncendiary` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Grenades.xml:32 | - | CE.AmmoCategoryDef | - | - |
| `IncendiaryAP` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:33 | - | CE.AmmoCategoryDef | - | - |
| `RocketHEAT` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_Rockets.xml:4 | - | CE.AmmoCategoryDef | - | - |
| `Sabot` | `CE.AmmoCategoryDef` | $CE/Defs/Ammo/AmmoCategoryDefs/AmmoCategories_General.xml:25 | - | CE.AmmoCategoryDef | - | - |
| `Ammo_20x102mmNATO_AP` | `CE.AmmoDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:44 | Ammo20x102mmNATOBase > MediumAmmoBase > AmmoBase | CE.AmmoDef, CE.AmmoThing | Ammo20x102mmNATO, ArmorPiercing, Bulk, Bullet_20x102mmNATO_AP | - |
| `Ammo_20x102mmNATO_HE` | `CE.AmmoDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:67 | Ammo20x102mmNATOBase > MediumAmmoBase > AmmoBase | CE.AmmoDef, CE.AmmoThing | Ammo20x102mmNATO, Bulk, Bullet_20x102mmNATO_HE, ExplosiveAP | - |
| `Ammo_20x102mmNATO_Incendiary` | `CE.AmmoDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:55 | Ammo20x102mmNATOBase > MediumAmmoBase > AmmoBase | CE.AmmoDef, CE.AmmoThing | Ammo20x102mmNATO, Bulk, Bullet_20x102mmNATO_Incendiary, IncendiaryAP | - |
| `Ammo_20x102mmNATO_Sabot` | `CE.AmmoDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:79 | Ammo20x102mmNATOBase > MediumAmmoBase > AmmoBase | CE.AmmoDef, CE.AmmoThing | Ammo20x102mmNATO, Bulk, Bullet_20x102mmNATO_Sabot, Sabot | - |
| `AmmoSet_20x102mmNATO` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_20x102mmNATO_AP, Ammo_20x102mmNATO_HE, Ammo_20x102mmNATO_Incendiary, Ammo_20x102mmNATO_Sabot, Bullet_20x102mmNATO_AP, Bullet_20x102mmNATO_HE, Bullet_20x102mmNATO_Incendiary, Bullet_20x102mmNATO_Sabot | - |
| `AmmoSet_20x138mmB` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/20x138mmB.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_20x138mmB_AP, Ammo_20x138mmB_HE, Ammo_20x138mmB_Incendiary, Ammo_20x138mmB_Sabot, Bullet_20x138mmB_AP, Bullet_20x138mmB_HE, Bullet_20x138mmB_Incendiary, Bullet_20x138mmB_Sabot | - |
| `AmmoSet_20x139mm` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/20x139mm.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_20x139mm_AP, Ammo_20x139mm_Incendiary, Ammo_20x139mm_Sabot, Bullet_20x139mm_AP, Bullet_20x139mm_Incendiary, Bullet_20x139mm_Sabot | - |
| `AmmoSet_25x137mmNATO` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/25x137mmNATO.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_25x137mmNATO_AP, Ammo_25x137mmNATO_HE, Ammo_25x137mmNATO_Incendiary, Ammo_25x137mmNATO_Sabot, Bullet_25x137mmNATO_AP, Bullet_25x137mmNATO_HE, Bullet_25x137mmNATO_Incendiary, Bullet_25x137mmNATO_Sabot | - |
| `AmmoSet_30x165mm` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/30x165mm.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_30x165mm_AP, Ammo_30x165mm_Incendiary, Ammo_30x165mm_Sabot, Bullet_30x165mm_AP, Bullet_30x165mm_Incendiary, Bullet_30x165mm_Sabot | - |
| `AmmoSet_30x170mm` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/30x170mm.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_30x170mm_AP, Ammo_30x170mm_Incendiary, Ammo_30x170mm_Sabot, Bullet_30x170mm_AP, Bullet_30x170mm_Incendiary, Bullet_30x170mm_Sabot | - |
| `AmmoSet_30x173mmNATO` | `CE.AmmoSetDef` | $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_Autocannon, Ammo_30x173mmNATO_AP, Ammo_30x173mmNATO_HE, Ammo_30x173mmNATO_Incendiary, Ammo_30x173mmNATO_Sabot, Bullet_30x173mmNATO_AP, Bullet_30x173mmNATO_HE, Bullet_30x173mmNATO_Incendiary, Bullet_30x173mmNATO_Sabot | - |
| `AmmoSet_40x365mmBofors` | `CE.AmmoSetDef` | $CE/Defs/Ammo/Shell/40x365mmBofors.xml:13 | - | CE.AmmoLink, CE.AmmoSetDef | AmmoSet_LightCannon, Ammo_40x365mmBofors_AP, Ammo_40x365mmBofors_HE, Ammo_40x365mmBofors_HE_TFuzed, Ammo_40x365mmBofors_Sabot, Bullet_40x365mmBofors_AP, Bullet_40x365mmBofors_HE, Bullet_40x365mmBofors_HE_TFuzed, Bullet_40x365mmBofors_Sabot | - |
| `CE_AmmoCrafting` | `RimWorld.ConceptDef` | $CE/Defs/Tutor/Concepts_NotedSelfshow.xml:27 | - | - | - | - |
| `CE_MortarDirectFire` | `RimWorld.ConceptDef` | $CE/Defs/Tutor/Concepts_NotedOpportunistic.xml:89 | - | - | - | - |
| `AimingAccuracy` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Pawns_Combat.xml:6 | - | - | - | - |
| `Bulk` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Basics_Inventory.xml:4 | - | CE.StatPart_LoadedAmmo | - | - |
| `NightVisionEfficiency_Weapon` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_NightVision.xml:67 | EquipmentNightVisionBase > BaseNightVisionPart | CE.StatPart_Attachments | - | - |
| `ReloadSpeed` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Pawns_Combat.xml:46 | - | - | - | - |
| `ShotSpread` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:58 | - | CE.StatPart_Attachments | - | - |
| `SightsEfficiency` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:4 | - | CE.StatPart_Attachments | - | - |
| `SwayFactor` | `RimWorld.StatDef` | $CE/Defs/Stats/Stats_Weapons_Ranged.xml:91 | - | CE.Bipod_Sway_StatPart, CE.StatPart_Attachments | - | - |
| `Bomb_Secondary` | `Verse.DamageDef` | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:52 | Bomb | - | - | - |
| `Flame_Secondary` | `Verse.DamageDef` | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:71 | Flame | - | BurnSecondary | - |
| `Fragment` | `Verse.DamageDef` | $CE/Defs/DamageDefs/Damages_LocalInjury.xml:30 | Bullet | - | - | - |
| `Fleck_BigShell` | `Verse.FleckDef` | $CE/Defs/Effects/Flecks.xml:128 | CE_CasingFleckBase > FleckBase | - | C_Impact_CannonShellCasing | - |
| `Fleck_RifleAmmoCasings_HighCal` | `Verse.FleckDef` | $CE/Defs/Effects/Flecks.xml:50 | CE_CasingFleckBase > FleckBase | - | C_Impact_BulletCasing | - |
| `Fleck_SparkThrownFast` | `Verse.FleckDef` | $CE/Defs/Effects/ProjectileFX_Flecks.xml:28 | FleckBase_Thrown > FleckBase | - | - | - |
| `CE_AdvancedAmmo` | `Verse.ResearchProjectDef` | $CE/Defs/ResearchProjectDefs/ResearchProjects.xml:86 | - | - | - | - |
| `Ammo` | `Verse.ThingCategoryDef` | $CE/Defs/Ammo/ThingCategories.xml:4 | - | - | - | - |
| `Bullet_20x102mmNATO_AP` | `Verse.ThingDef` | $CE/Defs/Ammo/HighCaliber/20x102mmNATO.xml:110 | Base20x102mmNATOBullet > BaseBulletCE > BaseBullet | CE.BulletCE, CE.CompCIWSImpactHandler_Projectile, CE.CompProperties_CIWSImpactHandler, CE.ProjectilePropertiesCE | Filth_RifleAmmoCasings_HighCal, Fleck_RifleAmmoCasings_HighCal | - |
| `Bullet_30x173mmNATO_AP` | `Verse.ThingDef` | $CE/Defs/Ammo/HighCaliber/30x173mmNATO.xml:109 | Base30x173mmNATOBullet > BaseBulletCE > BaseBullet | CE.BulletCE, CE.CompCIWSImpactHandler_Projectile, CE.CompProperties_CIWSImpactHandler, CE.ProjectilePropertiesCE | Filth_RifleAmmoCasings_HighCal, Fleck_RifleAmmoCasings_HighCal | - |
| `FSX` | `Verse.ThingDef` | $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:48 | ResourceBase | - | Bulk | - |
| `Filth_CannonAmmoCasings` | `Verse.ThingDef` | $CE/Defs/ThingDefs_Misc/Filth_Casings.xml:89 | BaseFilth_CE > BaseFilth | - | - | - |
| `Filth_RifleAmmoCasings_HighCal` | `Verse.ThingDef` | $CE/Defs/ThingDefs_Misc/Filth_Casings.xml:41 | BaseFilth_CE > BaseFilth | - | - | - |
| `Fragment_Large` | `Verse.ThingDef` | $CE/Defs/Ammo/Projectiles_Fragments.xml:3 | BaseFragment > BaseBulletCE > BaseBullet | CE.BulletCE, CE.CompCIWSImpactHandler_Projectile, CE.CompProperties_CIWSImpactHandler, CE.ProjectilePropertiesCE | Fragment | - |
| `Fragment_Small` | `Verse.ThingDef` | $CE/Defs/Ammo/Projectiles_Fragments.xml:45 | BaseFragment > BaseBulletCE > BaseBullet | CE.BulletCE, CE.CompCIWSImpactHandler_Projectile, CE.CompProperties_CIWSImpactHandler, CE.ProjectilePropertiesCE | Fragment | - |
| `Prometheum` | `Verse.ThingDef` | $CE/Defs/ThingDefs_Items/Items_Resource_Ammo.xml:6 | ResourceBase | - | Bulk, FilthPrometheum, PrometheumFlame | - |
| `UnfinishedAmmo` | `Verse.ThingDef` | $CE/Defs/ThingDefs_Items/Items_Unfinished.xml:4 | UnfinishedBase | - | - | - |

#### Deeper closure members (depth >= 1), by depth

- depth 1: `Ammo20x102mmNATO`(ThingCategoryDef), `AmmoSet_Autocannon`(AmmoSetDef), `AmmoSet_LightCannon`(AmmoSetDef), `Ammo_20x138mmB_AP`(AmmoDef), `Ammo_20x138mmB_HE`(AmmoDef), `Ammo_20x138mmB_Incendiary`(AmmoDef), `Ammo_20x138mmB_Sabot`(AmmoDef), `Ammo_20x139mm_AP`(AmmoDef), `Ammo_20x139mm_Incendiary`(AmmoDef), `Ammo_20x139mm_Sabot`(AmmoDef), `Ammo_25x137mmNATO_AP`(AmmoDef), `Ammo_25x137mmNATO_HE`(AmmoDef), `Ammo_25x137mmNATO_Incendiary`(AmmoDef), `Ammo_25x137mmNATO_Sabot`(AmmoDef), `Ammo_30x165mm_AP`(AmmoDef), `Ammo_30x165mm_Incendiary`(AmmoDef), `Ammo_30x165mm_Sabot`(AmmoDef), `Ammo_30x170mm_AP`(AmmoDef), `Ammo_30x170mm_Incendiary`(AmmoDef), `Ammo_30x170mm_Sabot`(AmmoDef), `Ammo_30x173mmNATO_AP`(AmmoDef), `Ammo_30x173mmNATO_HE`(AmmoDef), `Ammo_30x173mmNATO_Incendiary`(AmmoDef), `Ammo_30x173mmNATO_Sabot`(AmmoDef), `Ammo_40x365mmBofors_AP`(AmmoDef), `Ammo_40x365mmBofors_HE`(AmmoDef), `Ammo_40x365mmBofors_HE_TFuzed`(AmmoDef), `Ammo_40x365mmBofors_Sabot`(AmmoDef), `Bullet_20x102mmNATO_HE`(ThingDef), `Bullet_20x102mmNATO_Incendiary`(ThingDef), `Bullet_20x102mmNATO_Sabot`(ThingDef), `Bullet_20x138mmB_AP`(ThingDef), `Bullet_20x138mmB_HE`(ThingDef), `Bullet_20x138mmB_Incendiary`(ThingDef), `Bullet_20x138mmB_Sabot`(ThingDef), `Bullet_20x139mm_AP`(ThingDef), `Bullet_20x139mm_Incendiary`(ThingDef), `Bullet_20x139mm_Sabot`(ThingDef), `Bullet_25x137mmNATO_AP`(ThingDef), `Bullet_25x137mmNATO_HE`(ThingDef), `Bullet_25x137mmNATO_Incendiary`(ThingDef), `Bullet_25x137mmNATO_Sabot`(ThingDef), `Bullet_30x165mm_AP`(ThingDef), `Bullet_30x165mm_Incendiary`(ThingDef), `Bullet_30x165mm_Sabot`(ThingDef), `Bullet_30x170mm_AP`(ThingDef), `Bullet_30x170mm_Incendiary`(ThingDef), `Bullet_30x170mm_Sabot`(ThingDef), `Bullet_30x173mmNATO_HE`(ThingDef), `Bullet_30x173mmNATO_Incendiary`(ThingDef), `Bullet_30x173mmNATO_Sabot`(ThingDef), `Bullet_40x365mmBofors_AP`(ThingDef), `Bullet_40x365mmBofors_HE`(ThingDef), `Bullet_40x365mmBofors_HE_TFuzed`(ThingDef), `Bullet_40x365mmBofors_Sabot`(ThingDef), `BurnSecondary`(HediffDef), `C_Impact_BulletCasing`(SoundDef), `C_Impact_CannonShellCasing`(SoundDef), `FilthPrometheum`(ThingDef), `PrometheumFlame`(DamageDef)
- depth 2: `Ammo20x138mmB`(ThingCategoryDef), `Ammo20x139mm`(ThingCategoryDef), `Ammo25x137mmNATO`(ThingCategoryDef), `Ammo30x165mm`(ThingCategoryDef), `Ammo30x170mm`(ThingCategoryDef), `Ammo30x173mmNATO`(ThingCategoryDef), `Ammo40x365mmBofors`(ThingCategoryDef), `AmmoHighCaliber`(ThingCategoryDef), `Ammo_AutocannonGrenade_EMP`(AmmoDef), `Ammo_AutocannonGrenade_HE`(AmmoDef), `Ammo_AutocannonGrenade_HEDP`(AmmoDef), `Ammo_AutocannonGrenade_HE_TFuzed`(AmmoDef), `Ammo_AutocannonGrenade_Smoke`(AmmoDef), `Ammo_Autocannon_AP`(AmmoDef), `Ammo_Autocannon_HE`(AmmoDef), `Ammo_Autocannon_Incendiary`(AmmoDef), `Ammo_Autocannon_Sabot`(AmmoDef), `Ammo_LightCannonShell_AP`(AmmoDef), `Ammo_LightCannonShell_HE`(AmmoDef), `Ammo_LightCannonShell_HE_TFuzed`(AmmoDef), `Ammo_LightCannonShell_Sabot`(AmmoDef), `Bullet_30x113mmBGrenade_EMP`(ThingDef), `Bullet_30x113mmBGrenade_HE`(ThingDef), `Bullet_30x113mmBGrenade_HEDP`(ThingDef), `Bullet_30x113mmBGrenade_HE_TFuzed`(ThingDef), `Bullet_30x113mmBGrenade_Smoke`(ThingDef), `PrometheumSoaked`(HediffDef)
- depth 3: `AmmoAutocannon`(ThingCategoryDef), `AmmoLightCannonShell`(ThingCategoryDef), `AmmoShells`(ThingCategoryDef), `GrenadeEMP`(AmmoCategoryDef), `GrenadeHEDP`(AmmoCategoryDef), `Smoke`(AmmoCategoryDef)

References inside the closure that resolve nowhere (AMC/Core/CE root Defs; likely DLC or MayRequire-gated): none

Closure when `similarTo` links are not followed (neither AMC's 7 nor CE's own): **59 CE defs**; by class: {'Verse.ThingDef': 16, 'CombatExtended.AmmoCategoryDef': 9, 'CombatExtended.AmmoDef': 8, 'RimWorld.StatDef': 7, 'Verse.DamageDef': 4, 'Verse.ThingCategoryDef': 4, 'Verse.FleckDef': 3, 'RimWorld.ConceptDef': 2, 'Verse.HediffDef': 2, 'Verse.SoundDef': 2, 'CombatExtended.AmmoSetDef': 1, 'Verse.ResearchProjectDef': 1}

Members: `Antigrain`, `ArmorPiercing`, `ExplosiveAP`, `GrenadeHE`, `GrenadeHETF`, `GrenadeIncendiary`, `IncendiaryAP`, `RocketHEAT`, `Sabot`, `Ammo_20x102mmNATO_AP`, `Ammo_20x102mmNATO_HE`, `Ammo_20x102mmNATO_Incendiary`, `Ammo_20x102mmNATO_Sabot`, `Ammo_30x173mmNATO_AP`, `Ammo_30x173mmNATO_HE`, `Ammo_30x173mmNATO_Incendiary`, `Ammo_30x173mmNATO_Sabot`, `AmmoSet_30x173mmNATO`, `CE_AmmoCrafting`, `CE_MortarDirectFire`, `AimingAccuracy`, `Bulk`, `NightVisionEfficiency_Weapon`, `ReloadSpeed`, `ShotSpread`, `SightsEfficiency`, `SwayFactor`, `Bomb_Secondary`, `Flame_Secondary`, `Fragment`, `PrometheumFlame`, `Fleck_BigShell`, `Fleck_RifleAmmoCasings_HighCal`, `Fleck_SparkThrownFast`, `BurnSecondary`, `PrometheumSoaked`, `CE_AdvancedAmmo`, `C_Impact_BulletCasing`, `C_Impact_CannonShellCasing`, `Ammo`, `Ammo20x102mmNATO`, `Ammo30x173mmNATO`, `AmmoHighCaliber`, `Bullet_20x102mmNATO_AP`, `Bullet_20x102mmNATO_HE`, `Bullet_20x102mmNATO_Incendiary`, `Bullet_20x102mmNATO_Sabot`, `Bullet_30x173mmNATO_AP`, `Bullet_30x173mmNATO_HE`, `Bullet_30x173mmNATO_Incendiary`, `Bullet_30x173mmNATO_Sabot`, `FSX`, `FilthPrometheum`, `Filth_CannonAmmoCasings`, `Filth_RifleAmmoCasings_HighCal`, `Fragment_Large`, `Fragment_Small`, `Prometheum`, `UnfinishedAmmo`

CE types needed by that reduced closure: `CombatExtended.ProjectilePropertiesCE` x10, `CombatExtended.CompProperties_CIWSImpactHandler` x10, `CombatExtended.BulletCE` x10, `CombatExtended.CompCIWSImpactHandler_Projectile` x10, `CombatExtended.AmmoCategoryDef` x9, `CombatExtended.AmmoThing` x8, `CombatExtended.AmmoDef` x8, `CombatExtended.StatPart_Attachments` x4, `CombatExtended.SecondaryDamage` x4, `CombatExtended.AmmoSetDef` x1, `CombatExtended.AmmoLink` x1, `CombatExtended.StatPart_LoadedAmmo` x1, `CombatExtended.Bipod_Sway_StatPart` x1, `CombatExtended.IncendiaryFuel` x1, `CombatExtended.HediffCompProperties_Prometheum` x1

CE abstract parents needed by that reduced closure: `BaseBulletCE` x10, `MediumAmmoBase` x8, `AmmoBase` x8, `Ammo20x102mmNATOBase` x4, `Base20x102mmNATOBullet` x4, `Base30x173mmNATOBullet` x4, `Ammo30x173mmNATOBase` x4, `CE_CasingFleckBase` x2, `BaseFilth_CE` x2, `BaseFragment` x2, `EquipmentNightVisionBase` x1, `BaseNightVisionPart` x1



## 6. Tags and strings with CE meaning


### 6a. All `*Tags` list values in AMC raw XML

| list | value | MayRequire | count |
|---|---|---|---|
| `boostedTags` | `Idle` |  | 3 |
| `boostedTags` | `TrackingPawn` |  | 1 |
| `boostedTags` | `Crafting` |  | 1 |
| `buildingTags` | `Artillery` |  | 3 |
| `forbiddenTags` | `TrackedPawnIsPrisoner` |  | 1 |
| `forbiddenTags` | `TurretFiringNearby` |  | 1 |
| `requiredTags` | `TrackingPawn` |  | 7 |
| `requiredTags` | `Crafting` |  | 1 |
| `requiredTags` | `TrackedPawnMissingArm` |  | 1 |
| `requiredTags` | `TrackedPawnIsPrisoner` |  | 1 |
| `requiredTags` | `MultipleFabricators` |  | 1 |
| `requiredTags` | `LowMaterials` |  | 1 |
| `requiredTags` | `FullStorage` |  | 1 |
| `requiredTags` | `Upgrading` |  | 1 |
| `requiredTags` | `HostilesPresent` |  | 1 |
| `requiredTags` | `CorpseNearby` |  | 1 |
| `requiredTags` | `ColonistCorpseNearby` |  | 1 |
| `requiredTags` | `HighWealth` |  | 1 |
| `requiredTags` | `LowWealth` |  | 1 |
| `requiredTags` | `TrackedPawnArmed` |  | 1 |
| `requiredTags` | `TrackedPawnInjured` |  | 1 |
| `requiredTags` | `TrackedPawnMentalBreak` |  | 1 |
| `requiredTags` | `TrackedPawnDrafted` |  | 1 |
| `requiredTags` | `BadWeather` |  | 1 |
| `requiredTags` | `ExtremeCold` |  | 1 |
| `requiredTags` | `ExtremeHeat` |  | 1 |
| `requiredTags` | `ToxicFallout` |  | 1 |
| `requiredTags` | `NightTime` |  | 1 |
| `requiredTags` | `HighProduction` |  | 1 |
| `requiredTags` | `IdleTooLong` |  | 1 |
| `requiredTags` | `NearTurret` |  | 1 |
| `requiredTags` | `TurretFiringNearby` |  | 1 |
| `tradeTags` | `CE_AutoEnableTrade` |  | 31 |
| `tradeTags` | `CE_AutoEnableCrafting_CNCmachine` |  | 31 |
| `tradeTags` | `CE_AutoEnableCrafting_TableMachining` |  | 31 |
| `tradeTags` | `CE_AutoEnableCrafting_ArtilleryMachining` | AMandRP10.ND | 31 |
| `tradeTags` | `CE_Turret` |  | 3 |
| `tradeTags` | `ExoticMisc` |  | 2 |
| `tradeTags` | `ComponentIndustrial` |  | 2 |
| `tradeTags` | `Exotic` |  | 1 |
| `weaponTags` | `TurretGun` |  | 15 |
| `weaponTags` | `Artillery_BaseDestroyer` |  | 15 |

### 6b. Every text value or element name starting with `CE_`

| where | value | count |
|---|---|---|
| `spawnedConceptLearnOpportunity` | `CE_MortarDirectFire` | 33 |
| `tradeTags/li` | `CE_AutoEnableCrafting_ArtilleryMachining` | 31 |
| `tradeTags/li` | `CE_AutoEnableCrafting_CNCmachine` | 31 |
| `tradeTags/li` | `CE_AutoEnableCrafting_TableMachining` | 31 |
| `tradeTags/li` | `CE_AutoEnableTrade` | 31 |
| `tradeTags/li` | `CE_Turret` | 3 |

### 6c. String-typed fields declared by CE classes that AMC sets (CE reads these as strings)

| container | field | values (count) |
|---|---|---|
| `AbsolutelyMoreCannons.ProjectilePropertiesCE` | `casingFilthDefname` (System.String) | `Filth_CannonAmmoCasings` x2 |
| `AbsolutelyMoreCannons.ProjectilePropertiesCE` | `casingMoteDefname` (System.String) | `Fleck_BigShell` x2 |
| `CombatExtended.AmmoCategoryDef` | `labelShort` (System.String) | `guided` x1 |
| `CombatExtended.ProjectilePropertiesCE` | `casingFilthDefname` (System.String) | `Filth_CannonAmmoCasings` x58, `Filth_RifleAmmoCasings_HighCal` x17 |
| `CombatExtended.ProjectilePropertiesCE` | `casingMoteDefname` (System.String) | `Fleck_BigShell` x58, `Fleck_RifleAmmoCasings_HighCal` x17 |
| `CombatExtended.VerbProperties_CIWSProjectile` | `holdFireDesc` (System.String) | `Toggle automatic interception of incoming projectiles` x2 |
| `CombatExtended.VerbProperties_CIWSProjectile` | `holdFireIcon` (System.String) | `UI/Commands/HoldFire` x2 |
| `CombatExtended.VerbProperties_CIWSProjectile` | `holdFireLabel` (System.String) | `HoldProjectilesFire` x1, `Intercept Projectiles` x1 |
| `CombatExtended.VerbProperties_CIWSSkyfaller` | `holdFireDesc` (System.String) | `Toggle automatic interception of drop pods and shuttles` x2 |
| `CombatExtended.VerbProperties_CIWSSkyfaller` | `holdFireLabel` (System.String) | `HoldSkyfallersFire` x1, `Intercept Drop Pods` x1 |



How CE reads them (decompiled `CombatExtended.AmmoInjector`, `SiegeUtility`, `Building_AutoloaderCE`, `AmmoThing`, and CE XML):
- `CE_AmmoInjector` (comes from CE's `AmmoBase`/`MediumAmmoBase`/`HeavyAmmoBase`, not written by AMC): for every ammo used by some weapon's ammo set, AmmoInjector sets `menuHidden` and `destroyOnDrop` to "ammo system off and not mortar ammo"; `AmmoThing` and `CE_ThingSetMakerUtility` also test the tag. The parents ship `menuHidden`/`destroyOnDrop` as True and rely on this code to turn them off.
- `CE_AutoEnableTrade` (31 AMC ammo bases): sets `tradeability` to All (or None when the ammo system is off). Form `CE_AutoEnableTrade_<Tradeability>` also exists; AMC does not use it.
- `CE_AutoEnableCrafting_<benchDefName>`: AmmoInjector looks up `RecipeDef` named `"Make" + ammo.defName` and adds it to the bench whose defName follows the prefix (`DefDatabase<ThingDef>.GetNamed(..., errorOnFail: false)`; logs an error if the bench is missing, which is why AMC gates the `ArtilleryMachining` tag with `MayRequire="AMandRP10.ND"`). Tags that are keys of a `CombatExtended.AmmoInjectorOptions` def's `benchesByTag` add further benches: for `CE_AutoEnableCrafting_TableMachining` CE lists `VFE_TableMachiningLarge` and `VGE_CompactMachiningTable` (both MayRequire-gated). AMC benches named: `CNCmachine` (AMC), `TableMachining` (Core), `ArtilleryMachining` (other mod). All 56 AMC ammo defs have a matching `Make<defName>` recipe (checked).
- `CE_MediumAmmo` / `CE_HeavyAmmo` / `CE_Ammo` (from the CE parents) and `CE_Turret` (written by AMC on the abstract `AMCTurretAutoBase` and on two unmanned indirect turrets; present on 8 resolved turret buildings): plain trade tags consumed by `StockGenerator_Tag` entries that `$CE/Patches/Core/TraderKindDefs/TraderKinds.xml` adds to vanilla traders. Without CE no trader stocks them.
- `weaponTags` `TurretGun`: AmmoInjector treats any weapon carrying it as an ammo user even though turret guns are not tradeable. Resolved sources: the 35 guns under CE's `BaseTurretGun` get `Gun`,`TurretGun` from CE; the 6 under Core's `BaseWeaponTurret` get `TurretGun` from Core; the 15 under Core's `BaseArtilleryWeapon` get `Artillery` from Core and write `TurretGun` and `Artillery_BaseDestroyer` themselves. CE's `SiegeUtility` looks for `Artillery_BaseDestroyer` in `building.buildingTags`, where AMC does not put it (CE side read from decompiled source; who else reads the weapon tag was not checked).
- `buildingTags` `Artillery` (3 raw nodes on abstract bases; resolved on the 15 indirect-fire turret buildings): `Building_AutoloaderCE` matches autoloaders to turrets through `ModExtension_AutoLoaderGraphics.allowedTurretTags` against `building.buildingTags`, but AMC's three autoloaders set neither `allowedTurrets` nor `allowedTurretTags` (not among the fields in 2a), so CE does not use the tag that way for AMC (inferred from the decompiled check at `Building_AutoloaderCE` line 425-430).
- The `requiredTags`/`boostedTags`/`forbiddenTags` values belong to AMC's own `FabricatorTopicDef`.

## 7. `$AMC/Patches`


#### $AMC/Patches/Muzzle Flash.xml (797 lines)

- operations: {'PatchOperationFindMod': 1, 'PatchOperationSequence': 1, 'PatchOperationAddModExtension': 56}
- PatchOperationFindMod mod names / MayRequire: [['Muzzle Flash']]
- non-operation `Class` attributes in values: {'MuzzleFlash.MuzzleFlashProps': 56}
- xpath shapes: {'Defs/ThingDef[defName="..."]': 56}
- 56 xpaths, 56 distinct target defNames; targets not defined in AMC: none
- `<def>` values (defs referenced in patch values): {'MF_StandardMuzzleFalsh': 40, 'MF_StandardMuzzleFalshTwo': 8, 'MF_StandardMuzzleFalshThree': 8}
- nodes naming a CombatExtended./ProjectileImpactFX. type: 0
- text nodes equal to a CE-only defName: none
- child element names used in values: {'li': 56, 'def': 56, 'drawSize': 56, 'offsets': 56, 'isAlternately': 8}

#### $AMC/Patches/SaveOurShip2.xml (20 lines)

- operations: {'PatchOperationFindMod': 1, 'PatchOperationSequence': 1, 'PatchOperationAdd': 1}
- PatchOperationFindMod mod names / MayRequire: [['Save Our Ship 2', 'kentington.saveourship2']]
- non-operation `Class` attributes in values: {}
- xpath shapes: {'Defs/ThingDef[@Name="..." or @Name="..."]/placeWorkers': 1}
- 1 xpaths, 0 distinct target defNames; targets not defined in AMC: none
- `<def>` values (defs referenced in patch values): {}
- nodes naming a CombatExtended./ProjectileImpactFX. type: 0
- text nodes equal to a CE-only defName: none
- child element names used in values: {'li': 1}



- `Muzzle Flash.xml`: one `PatchOperationFindMod` (mod name `Muzzle Flash`) wrapping 56 `PatchOperationAddModExtension` on `Defs/ThingDef[defName="Turret_*_Weapon"]` (all 56 turret guns), each adding `<li Class="MuzzleFlash.MuzzleFlashProps">` with `def` (`MF_StandardMuzzleFalsh`, `...Two`, `...Three`, defs of that mod), `drawSize`, `offsets`, sometimes `isAlternately`. No CE class, CE def or CE-only field.
- `SaveOurShip2.xml`: `PatchOperationFindMod` (`Save Our Ship 2` or `kentington.saveourship2`) adding `<li>SaveOurShip2.PlaceWorker_OnShipHull</li>` to `placeWorkers` of `ThingDef[@Name="AMCTurretBase" or @Name="AMCArtilleryBase"]`. No CE reference.
- `PatchOperationFindMod` compares its strings with `ModLister.HasActiveModWithName` (decompiled), i.e. mod display names. Neither file uses `MayRequire`.
- Consequence for the rewrite: the two prefixes do not occur in `Patches/`; the 744 occurrences are all under `Common/Defs`.

## 8. `MayRequire` / `MayRequireAnyOf`


| attribute | mod id(s) | file | element | count |
|---|---|---|---|---|
| MayRequire | `AMandRP10.ND` | 33 files | `<li>CE_AutoEnableCrafting_ArtilleryMachining</li> in <tradeTags>` | 31 |
| MayRequire | `AMandRP10.ND` | 33 files | `<li>ArtilleryMachining</li> in <recipeUsers>` | 4 |
| MayRequireAnyOf | `Aoba.Fortress.Industrial.Citadel,Aoba.Fortress.Industrial.Citadel_steam` | 1 files | `<li>FT_transformer</li> in <linkableFacilities>` | 1 |

All attribute names used anywhere in AMC XML (Defs + Patches): {'Class': 1315, 'Name': 88, 'ParentName': 426, 'Abstract': 88, 'MayRequire': 35, 'Inherit': 2, 'MayRequireAnyOf': 1}



All 36 are on `<li>` entries; no def node carries MayRequire. Mod ids: `AMandRP10.ND` (35 uses: the `CE_AutoEnableCrafting_ArtilleryMachining` trade tag on 31 ammo bases, and `ArtilleryMachining` in `recipeUsers` of 4 recipes) and `Aoba.Fortress.Industrial.Citadel` / `Aoba.Fortress.Industrial.Citadel_steam` (1 use: `FT_transformer` in `linkableFacilities`). Mods named elsewhere: `Muzzle Flash`, `Save Our Ship 2`/`kentington.saveourship2` (patches, by name); `About.xml` lists `CETeam.CombatExtended` and `brrainz.harmony` as dependencies and `PrivateGER.Nukes.Shells(_copy)`, `IssacZhuang.MuzzleFlash(_copy)` in `loadAfter`.

## 9. Counts for a sanity gate


| def element | concrete | abstract |
|---|---|---|
| `ThingDef` | 275 | 87 |
| `RecipeDef` | 61 | 0 |
| `ResearchProjectDef` | 58 | 0 |
| `SoundDef` | 51 | 0 |
| `CombatExtended.AmmoSetDef` | 46 | 0 |
| `AbsolutelyMoreCannons.FabricatorTopicDef` | 35 | 0 |
| `ThingCategoryDef` | 34 | 0 |
| `DesignatorDropdownGroupDef` | 18 | 0 |
| `FleckDef` | 8 | 1 |
| `WorkGiverDef` | 4 | 0 |
| `EffecterDef` | 3 | 0 |
| `JobDef` | 3 | 0 |
| `CombatExtended.AmmoCategoryDef` | 1 | 0 |
| `DesignationCategoryDef` | 1 | 0 |
| `DamageDef` | 1 | 0 |
| `ResearchTabDef` | 1 | 0 |
| **total** | 600 | 88 |

Concrete defs by (element, resolved C# class):

- `ThingDef` -> `Verse.ThingDef`: 219
- `RecipeDef` -> `Verse.RecipeDef`: 61
- `ResearchProjectDef` -> `Verse.ResearchProjectDef`: 58
- `ThingDef` -> `CombatExtended.AmmoDef`: 56
- `SoundDef` -> `Verse.SoundDef`: 51
- `CombatExtended.AmmoSetDef` -> `CombatExtended.AmmoSetDef`: 46
- `AbsolutelyMoreCannons.FabricatorTopicDef` -> `AbsolutelyMoreCannons.FabricatorTopicDef`: 35
- `ThingCategoryDef` -> `Verse.ThingCategoryDef`: 34
- `DesignatorDropdownGroupDef` -> `Verse.DesignatorDropdownGroupDef`: 18
- `FleckDef` -> `Verse.FleckDef`: 8
- `WorkGiverDef` -> `RimWorld.WorkGiverDef`: 4
- `EffecterDef` -> `Verse.EffecterDef`: 3
- `JobDef` -> `Verse.JobDef`: 3
- `CombatExtended.AmmoCategoryDef` -> `CombatExtended.AmmoCategoryDef`: 1
- `DamageDef` -> `Verse.DamageDef`: 1
- `DesignationCategoryDef` -> `Verse.DesignationCategoryDef`: 1
- `ResearchTabDef` -> `RimWorld.ResearchTabDef`: 1

ThingDefs (concrete): 275; by resolved thingClass:

- `Verse.ThingWithComps`: 62
- `CombatExtended.AmmoThing`: 56
- `CombatExtended.Building_TurretGunCE`: 54
- `CombatExtended.ProjectileCE_Explosive`: 50
- `CombatExtended.BulletCE`: 29
- `AbsolutelyMoreCannons.ProjectileCE_Airburst`: 8
- `Verse.MoteThrownAttached`: 4
- `CombatExtended.Building_AutoloaderCE`: 3
- `Verse.MoteThrown`: 2
- `AbsolutelyMoreCannons.MoteSmokeMuzzle`: 2
- `Verse.Building`: 2
- `CombatExtended.Building_CIWS_CE`: 2
- `RimWorld.Building_WorkTable_HeatPush`: 1

- Turret buildings (rule: resolved `thingClass` is `RimWorld.Building_Turret` or a subclass): **56**; of these with `building/turretGunDef`: 56
- ThingDefs with a resolved `building/turretGunDef` (alternative rule): 56
- Turret gun defs (rule: distinct defNames referenced by `building/turretGunDef`): **56**; all defined in AMC: True
- ThingDefs with `<verbs>`: 56; of these not referenced as a turretGunDef: none
- Turret guns referenced but lacking verbs: none
- Ammo defs (rule: resolved def class is `CombatExtended.AmmoDef`): **56**
- Ammo-set defs (`CombatExtended.AmmoSetDef` elements): **46**
- Projectile defs (rule: resolved ThingDef has a `<projectile>` element): **87**; by (thingClass, projectile Class): {('CombatExtended.BulletCE', 'CombatExtended.ProjectilePropertiesCE'): 27, ('CombatExtended.ProjectileCE_Explosive', 'CombatExtended.ProjectilePropertiesCE'): 48, ('AbsolutelyMoreCannons.ProjectileCE_Airburst', 'CombatExtended.ProjectilePropertiesCE'): 8, ('CombatExtended.ProjectileCE_Explosive', 'AbsolutelyMoreCannons.ProjectilePropertiesCE'): 2, ('CombatExtended.BulletCE', 'AbsolutelyMoreCannons.ProjectilePropertiesCE'): 2}
- RecipeDefs: **61**; ResearchProjectDefs: **58**
- Unused abstract AMC nodes (no concrete descendant): none
- Top-level AMC nodes: 688 in 106 files; duplicate defNames inside AMC: ['AMC_AmmoFabricator']
- AMC defNames that also exist in Core or CE (overrides/collisions): [('Ammo_20x139mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('Ammo_30x165mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('Ammo_30x170mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('Bullet_20x139mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('Bullet_30x165mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('Bullet_30x170mm_HE', ['AMC:ThingDef', 'CE:ThingDef']), ('MakeAmmo_20x139mm_HE', ['AMC:RecipeDef', 'CE:RecipeDef']), ('MakeAmmo_30x165mm_HE', ['AMC:RecipeDef', 'CE:RecipeDef']), ('MakeAmmo_30x170mm_HE', ['AMC:RecipeDef', 'CE:RecipeDef'])]

Turret buildings by thingClass: {'CombatExtended.Building_TurretGunCE': 54, 'CombatExtended.Building_CIWS_CE': 2}


Notes: "AMC_AmmoFabricator" is a ThingDef and a ResearchProjectDef with the same defName (different def types, so not a clash). The 9 names shared with CE are AMC redefinitions of CE's `Ammo_/Bullet_/MakeAmmo_` `20x139mm_HE`, `30x165mm_HE`, `30x170mm_HE`.
