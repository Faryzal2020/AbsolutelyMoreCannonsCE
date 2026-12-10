# AMC C# source: Combat Extended dependency inventory

Scope: the 96 `.cs` files in `Source/Absolutely More Cannons - CE Version/` (28831 lines, one namespace `AbsolutelyMoreCannons`), read against `CombatExtended.dll` from workshop item 2890901044 (CE `modVersion` 16.7.4.0) and the RimWorld 1.7 reference assemblies. Git tree `testing` @ 3730f1e, clean; nothing in the repository was modified.

## How this was produced, and what is verified

- **Compile-time CE usage is exact, not sampled.** A throwaway Roslyn tool compiled all 96 files against the same references the project uses (net10.0 ref pack, `Krafs.Rimworld.Ref` 1.7.4995-unstable, `Lib.Harmony` 3.0.0-rc.4, the `UnityEngine.CoreModule` shim, `CombatExtended.dll`). The compilation had **0 errors**, so every identifier bound. Every symbol whose containing assembly is `CombatExtended` was recorded with file and line: 743 references, 34 CE types, 147 distinct members. Parts 1 and 2 are generated from that data.
- **Reflection by string cannot be seen by the compiler**, so every `AccessTools.*`, `Type.GetType`, `GetField/GetProperty/GetMethod(s)`, `FieldRefAccess`, `TypeByName`, `GetTypeInAnyAssembly`, `DefDatabase.GetNamed*` call and every `[Harmony*]` attribute was dumped (505 attribute and call-site rows) and read by hand. Each CE member named by string was then checked against a decompile (`ilspycmd`) of the CE type; the accessibility shown for those members comes from that decompile.
- **XML counts** come from parsing the 108 live `.xml` files under `Common/Defs` (106) and `Patches` (2). The 18 `.xml.bak`, 3 `.disabled`, 1 `.md` and 1 `.txt` files in `Common/Defs` are not loaded by the game and are excluded (a plain `grep` over the folder counts them and gives higher numbers).
- **Not verified:** nothing was built or run in the game. Statements about what a patch does at run time come from reading the code and its comments. Anything marked *(inferred)* is a conclusion I drew rather than something I checked directly.
- Working data (TSV per reference, decompiled CE types, the tool) is in `<scratch, not kept>/ceinv/` (`data/uses.tsv` is the per-line list of all 743 CE references).

### Headline numbers

| | |
|---|---|
| Files with no CE use of any kind (`NONE`) | 58 |
| `SURFACE` only | 10 |
| `SURFACE` and `PATCH` | 24 |
| `PATCH` only (CE reached purely through strings, so the file compiles without CE) | 4 |
| Files that bind at least one CE symbol at compile time | 34 |
| Files that compile with no CE reference | 62 (61 untouched; `DevAgentBridge.cs` after deleting one unused `using CombatExtended;`) |
| CE types named at compile time | 34 (33 used directly + `FireMode`, only as the type of a property that gets `.ToString()`) |
| CE types reached only by string | 2 real (`Verb_ShootCE`, `Building_Turret_MultiVerbs`) + 1 that does not exist (`CombatExtended.TurretTop`) |
| Distinct CE members bound at compile time | 147 (56 fields/consts/enum members, 50 properties, 41 methods incl. 1 constructor) + 3 members that are only overridden (`MoveForward`, `ReactiveAcceleration`, `ExactPosToDrawPos`) |
| Further CE members reached only by string | 44 real ones (28 of them private or protected in CE) + 6 names that do not exist in this CE build (all in 2.2) |
| Distinct CE methods/getters that receive a Harmony patch | 41 in this CE build (every patch site is listed in 1a) |
| Harmony instances (ids) | 10 |
| `[HarmonyPatch]` attribute classes picked up by `PatchAll` | 22 (21 target CE, 1 targets vanilla `Projectile.Impact`) |

## 1. Per-file table

Category legend: `NONE` = no CE symbol and no CE type name in a string. `SURFACE` = CE types used through ordinary accessible members. `PATCH` = one or more of: **H** a Harmony patch whose target is a CE method; **I** a class that inherits a CE class and overrides its virtuals; **R** a non-public CE member, or a CE type, obtained by reflection string. `[SCOS]` = `[StaticConstructorOnStartup]`. `CE refs` = number of compile-time CE symbol references in the file (0 means the file compiles without CE).

| File | Lines | Types declared | Category | CE refs | Notes |
|---|---:|---|---|---:|---|
| `AirburstExtension.cs` | 40 | enum AirburstType; AirburstExtension : DefModExtension | NONE | 0 | DefModExtension for airburst fuze settings. No CE. |
| `AMCLogger.cs` | 220 | static AMCLogger | NONE | 0 | Logging helpers gated by settings. No CE. |
| `AMCSettings.cs` | 652 | AMCSettings : ModSettings | NONE | 0 | ModSettings (about 34 public value fields: debug-log and HUD toggles). Looks up third-party `MuzzleFlash.Patch.HarmonyPatch_Verb` by string (not CE). |
| `BallisticsTelemetryOverlay.cs` | 529 | TurretShotTelemetry; static HarmonyPatches_BallisticsTelemetry [SCOS]; struct HarmonyPatches_BallisticsTelemetry.PendingShotState; MapComponent_BallisticsOverlay : MapComponent | SURFACE+PATCH (H,R) | 71 | Debug HUD only (no gameplay): records per-shot angle/sway/recoil/spread and draws it. Own Harmony id `AbsolutelyMoreCannons.BallisticsTelemetry`. Reads 9 non-public `Verb_LaunchProjectileCE` fields by string + `ShotSpeed` getter. |
| `CompAirburstFragments.cs` | 639 | AirburstFragmentSpec; CompProperties_AirburstFragments : CompProperties; ProjectileCE_AMCFragment : ProjectileCE; CompAirburstFragments : ThingComp [SCOS]; CompAirburstFragments.MonoDummy : MonoBehaviour; struct CompAirburstFragments.ShrapnelSmokeConfig; static Patch_ProjectileCE_Impact_AirburstShrapnelSmoke [HarmonyPatch] | SURFACE+PATCH (H,I) | 36 | Gameplay: spawns the airburst fragment cone (makes CE projectiles, sets their fields, calls `Launch`). Declares `ProjectileCE_AMCFragment : ProjectileCE` (overrides `PenetrationAmount`, `ExposeData`, `Impact`); attribute patch on `ProjectileCE.Impact` adds ground smoke for shrapnel (visual). Uses `CE_ThingDefOf.Fragment_Large`, `GenExplosionCE.DoExplosion`, `Compatibility.Multiplayer.InMultiplayer`; compares defName to CE's `Fragment_Small` by string. |
| `CompAmmoCapacitor.cs` | 1075 | AmmoCraftTicket : IExposable; CompAmmoCapacitor : ThingComp, IThingHolder | SURFACE | 1 | Ammo Fabricator comp (1,075 lines). Only CE use: `r.products[0].thingDef is AmmoDef` at line 454 to pick ammo recipes. |
| `CompDelayedRotation.cs` | 159 | CompDelayedRotation : ThingComp | SURFACE | 2 | Applies a turret rotation after a delay (used by mode swap). CE: `parent is CombatExtended.Building_TurretGunCE ... .NonSnap` (FQN, line 99). By-name reflection on the turret: field `top`/`Top`/`turretTop`/..., property `CurRotation`. No CompProperties class and no XML reference; added in code by CompTurretModeSwap. |
| `CompEnclosedTurret.cs` | 152 | CompEnclosedTurret : ThingComp; static EnclosedTurretUtility | NONE | 0 | Enclosed/open-top turret comp + `EnclosedTurretUtility`. No CE symbols; calls `OpenTopSeatUtility` (SURFACE file). |
| `CompFabricatorEye.cs` | 414 | CompFabricatorEye : ThingComp | NONE | 0 | Fabricator eye animation. No CE. |
| `CompFabricatorThoughts.cs` | 804 | CompFabricatorThoughts : ThingComp; struct CompFabricatorThoughts.SituationContext | NONE | 0 | Fabricator speech bubbles. No CE. |
| `CompProjectileTracer.cs` | 164 | CompProjectileTracer : ThingComp | SURFACE | 2 | Tracer line drawn behind a projectile. CE: `parent is ProjectileCE` then public field `velocity`. Fallback for other types reads `velocity`, `DrawRotation`, `ExactRotation`, `exactRotation` by name on the runtime type. |
| `CompProperties_AccuracyOverride.cs` | 115 | CompProperties_AccuracyOverride : CompProperties; Comp_AccuracyOverride : ThingComp | NONE | 0 | CompProperties + `Comp_AccuracyOverride` (sway/recoil/spread reduction values). No CE. |
| `CompProperties_AmmoCapacitor.cs` | 100 | enum CapacitorCategory; CapacitorMaterialEntry; CapacitorUpgradeLevel; CompProperties_AmmoCapacitor : CompProperties | NONE | 0 | No CE. |
| `CompProperties_EnclosedTurret.cs` | 218 | CompProperties_EnclosedTurret : CompProperties; enum ProtectionCategory; CustomDamageProtection | NONE | 0 | No CE. |
| `CompProperties_FabricatorEye.cs` | 114 | FabricatorEyeLayerProperties; CompProperties_FabricatorEye : CompProperties | NONE | 0 | No CE. |
| `CompProperties_FabricatorThoughts.cs` | 36 | CompProperties_FabricatorThoughts : CompProperties | NONE | 0 | No CE. |
| `CompProperties_ProjectileTracer.cs` | 51 | CompProperties_ProjectileTracer : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TestLine.cs` | 23 | CompProperties_TracerLine : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretAmmoCookOff.cs` | 278 | CompProperties_TurretAmmoCookOff : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretBarrel.cs` | 162 | CompProperties_TurretBarrel : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretFCS.cs` | 12 | CompProperties_TurretFCS : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretModeSwap.cs` | 37 | CompProperties_TurretModeSwap : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretPreserveAmmo.cs` | 14 | CompProperties_TurretPreserveAmmo : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretPrioritizeClosest.cs` | 51 | CompProperties_TurretPrioritizeClosest : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretSmoker.cs` | 241 | CompProperties_TurretSmoker : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretSprayDiscipline.cs` | 21 | CompProperties_TurretSprayDiscipline : CompProperties | NONE | 0 | No CE. |
| `CompProperties_TurretViewTransfer.cs` | 36 | CompProperties_TurretViewTransfer : CompProperties; CompTurretViewTransfer : ThingComp | NONE | 0 | No CE. |
| `CompScatteredSparks.cs` | 143 | CompProperties_ScatteredSparks : CompProperties; CompScatteredSparks : ThingComp; static Patch_ProjectileCE_Impact_ScatteredSparks [HarmonyPatch]; static Patch_Projectile_Impact_ScatteredSparks [HarmonyPatch] | SURFACE+PATCH (H) | 7 | Visual: spark flecks on impact. Attribute patches: `ProjectileCE.Impact` (typeof/nameof) and vanilla `Verse.Projectile.Impact` (string). Reads `ProjectileCE.ExactPosition`, `shotRotation`. Default fleck `Fleck_SparkThrownFast` is a CE FleckDef looked up by string. |
| `CompTestLine.cs` | 127 | CompTracerLine : ThingComp | NONE | 0 | Debug tracer line comp (`CompTracerLine`). No CE symbols; by-name reflection on the turret: field `top`, property `CurRotation`. |
| `CompTurretAmmoCookOff.cs` | 269 | CompTurretAmmoCookOff : ThingComp | SURFACE | 15 | Gameplay: ammo cook-off explosion when a turret is hit/burning. CE: `(parent as Building_TurretGunCE)?.Gun`, `TryGetComp<CompAmmoUser>()`, `CurMagCount` (read+write), `MagSize`, `CurrentAmmo`, `GenExplosionCE.DoExplosion`. |
| `CompTurretBarrel.cs` | 2856 | CompTurretBarrel : ThingComp [SCOS]; enum CompTurretBarrel.SpinningState | SURFACE+PATCH (R) | 14 | Gameplay+visual core (2,856 lines): barrel recoil/spin animation, muzzle flash, burst-count selection, barrel height. CE at compile time: `CombatExtended.Building_TurretGunCE` (FQN) `NonSnap`, `CurrentTarget`, `DeltaAngle`, `NonSnapExtension.speed`, `burstWarmupTicksLeft`, `Active`. Reflection: `AccessTools.Field(typeof(Building_TurretGunCE), "holdFire")` (protected) and `"burstWarmupTicksLeft"`; by-name: `top`, `curRotationInt`, `CurRotation`, `GetRotation`, `CurrentEffectiveVerb`, `CurrentTarget`. `IsCETurret` = type name contains "CE" or "CombatExtended". |
| `CompTurretFCS.cs` | 208 | CompTurretFCS : ThingComp, IThingHolder | NONE | 0 | Fire-control-system module slot on a turret. No CE. |
| `CompTurretModeSwap.cs` | 653 | CompTurretModeSwap : ThingComp | PATCH (R) | 0 | Gameplay: swaps a turret for its alternate def (deploy mode) keeping ammo, rotation, target, cooldown. No compile-time CE symbol; `Type.GetType("CombatExtended.CompAmmoUser, CombatExtended")` then `CurMagCount`, `CurrentAmmo`, `SelectedAmmo`, `MagSize` and protected field `currentAmmoInt`; by-name on the turret: `burstWarmupTicksLeft`, `burstCooldownTicksLeft`, `NonSnapTurretRot`, `Gun`, `top`, `forcedTarget`. |
| `CompTurretPreserveAmmo.cs` | 94 | CompTurretPreserveAmmo : ThingComp | NONE | 0 | Toggle gizmo + saved flag for Preserve Ammo. No CE. |
| `CompTurretPrioritizeClosest.cs` | 740 | CompTurretPrioritizeClosest : ThingComp | SURFACE | 25 | Gameplay logic for closest-target scoring (vision cone, traverse time). CE: `Building_TurretGunCE` `NonSnap`, `NonSnapExtension.{speed, preferedAngleRange, angleWeightMultiplier}`, `CompFireArc.WithinFireArc`, `IsMortarOrProjectileFliesOverhead`. |
| `CompTurretSmoker.cs` | 673 | CompTurretSmoker : ThingComp; CompTurretSmoker.MuzzleSmokeQueuedSpawn | NONE | 0 | Muzzle smoke/heat/shockwave particles. No CE symbols; by-name reflection on the turret: field `NonSnapTurretRot` (a CE-only field name), field `top`, property `CurRotation`. |
| `CompTurretSprayDiscipline.cs` | 815 | struct SprayConeDiagReport; struct IneffectiveTargetEntry; CompTurretSprayDiscipline : ThingComp | SURFACE | 11 | Gameplay logic for spray discipline (target chaining, ineffective-target blacklist). CE: `Building_TurretGunCE.CompAmmo.CurrentAmmo`, `turretGun.gun.TryGetComp<CompAmmoUser>()?.CurrentAmmo`, `CompFireArc.WithinFireArc`, `ForcedTarget`. |
| `DevAgentBridge.cs` | 1377 | static DevAgentBridge [SCOS]; DevAgentBridge.MainThreadWorkItem; DevAgentBridgeRunner : MonoBehaviour | NONE | 0 | Dev tool: TCP/JSON bridge on 127.0.0.1:8765 started from a static constructor with no setting or DevMode gate; patches vanilla `Root.Update`/`Root.OnGUI` (id `AbsolutelyMoreCannons.DevAgentBridge`). Has `using CombatExtended;` but binds no CE symbol (unused using). |
| `FabricatorModuleExtension.cs` | 180 | enum AmmoCaliberTier; FabricatorModuleExtension : DefModExtension | NONE | 0 | No CE. |
| `FabricatorTopicDef.cs` | 81 | enum FabricatorSituationTag; FabricatorTopicLine; FabricatorTopicDef : Def | NONE | 0 | No CE. |
| `FCSPropertiesDefExtension.cs` | 41 | FCSPropertiesDefExtension : DefModExtension | NONE | 0 | No CE. |
| `HarmonyPatches.cs` | 2321 | static HarmonyPatches [SCOS] | SURFACE+PATCH (H,R) | 9 | Bootstrap: `PatchAll` + manual patching, id `AbsolutelyMoreCannons.TurretBarrelAnimation` (partial class, second part in HarmonyPatches_RotationClamping.cs). Gameplay: barrel animation triggers, burst-count override, barrel height, multi-barrel spawn offset, FCS-required operability, RPM override including several shots per tick above 3600 RPM, large range rings, MuzzleFlash-mod gating. Every CE target is resolved by string (`AccessTools.TypeByName("CombatExtended...")`); compile-time CE use is only `CombatExtended.CollisionVertical.WallCollisionHeight` (x4) and `typeof(CombatExtended.Verb_LaunchProjectileCE)` (x1). |
| `HarmonyPatches_AccuracyControl.cs` | 542 | static HarmonyPatches_AccuracyControl [SCOS] | PATCH (H,R) | 0 | Gameplay: FCS / AccuracyOverride sway, recoil and spread reduction, warmup scaling, range extension. Own id `AbsolutelyMoreCannons.AccuracyControl`. No compile-time CE symbol: all CE targets by string. |
| `HarmonyPatches_BurstTelemetry.cs` | 135 | static BurstTelemetryUtility; static Patch_Building_TurretGunCE_BeginBurst [HarmonyPatch]; static Patch_Verb_LaunchProjectileCE_ShotTelemetry [HarmonyPatch]; static Patch_Building_TurretGunCE_BurstComplete [HarmonyPatch] | SURFACE+PATCH (H,R) | 25 | Debug logging of burst start / shot / end (no gameplay). Attribute patches (typeof/nameof). Reads protected `numShotsFired` by string. |
| `HarmonyPatches_CETacticalManagerFix.cs` | 52 | static Patch_CompTacticalManager_CompTickRare [HarmonyPatch]; static Patch_CompSuppressable_IsHunkering [HarmonyPatch] | SURFACE+PATCH (H) | 8 | Workaround for CE null-reference errors on dead pawns/corpses. Attribute patches (typeof/nameof). Only meaningful with CE. |
| `HarmonyPatches_ChargeBoost.cs` | 135 | static HarmonyPatches_ChargeBoost [SCOS] | SURFACE+PATCH (H) | 8 | Gameplay: raises the CE mortar charge index for turrets with TurretChargeBoostExtension. Own id `AbsolutelyMoreCannons.ChargeBoost`; target by string. Uses `CompCharges.Props.chargeSpeeds`, `CE_Utility.MaxProjectileRange`. |
| `HarmonyPatches_DamageRadius.cs` | 70 | static Patch_ProjectileCE_Impact_DamageRadius [HarmonyPatch] | SURFACE+PATCH (H) | 13 | Gameplay: silent radial damage on impact for `damageRadius` of AMC's ProjectilePropertiesCE. Attribute patch on `ProjectileCE.Impact`; calls `GenExplosionCE.DoExplosion`, `AmmoUtility.GetExplosionArmorPenetration`. |
| `HarmonyPatches_EnclosedTurret.cs` | 421 | static HarmonyPatches_EnclosedTurret | PATCH (H) | 0 | Gameplay: enclosed-turret operator protection, hidden pawn graphics, fire/temperature immunity (all vanilla targets) + CE suppression immunity (CE target by string). Patched from HarmonyPatches' static constructor. No compile-time CE symbol. |
| `HarmonyPatches_ImpactGroundDecals.cs` | 213 | static Patch_ProjectileCE_Impact_GroundDecals [HarmonyPatch] | SURFACE+PATCH (H) | 17 | Visual: crater/soot decals on ground impact. Attribute patch on `ProjectileCE.Impact`; reads `landed`, `ExactPosition`, `DamageAmount`, `ProjectileCE_Explosive.ticksToDetonation`, `CompProperties_ExplosiveCE.{explosiveRadius, damageAmountBase}`. |
| `HarmonyPatches_NuclearDetonation.cs` | 76 | static Patch_ProjectileCE_Impact_NuclearDetonation [HarmonyPatch] | SURFACE+PATCH (H) | 10 | Gameplay: starts the 4-zone nuclear detonation on impact. Attribute patch on `ProjectileCE.Impact`; reads `landed`, `ExactPosition`, `launcher`, `equipmentDef`, `ProjectileCE_Explosive.ticksToDetonation`. |
| `HarmonyPatches_OpenTopTurret.cs` | 216 | static HarmonyPatches_OpenTopTurret | SURFACE+PATCH (H) | 7 | Gameplay: open-top turret seat (gunner position, facing, hit height, blast cell) and gun shield. Vanilla patches + `CollisionVertical.CalculateHeightRange` (private static, typeof + string) + two `BlockerRegistry` callbacks (public CE API, not a patch). Patched from HarmonyPatches' static constructor. |
| `HarmonyPatches_PreserveAmmo.cs` | 96 | static Patch_Verb_LaunchProjectileCE_PreserveAmmo [HarmonyPatch] | SURFACE+PATCH (H,R) | 9 | Gameplay: abort or retarget burst shots aimed at downed pawns. Attribute patch on `Verb_LaunchProjectileCE.TryCastShot`; invokes protected `Retarget` by reflection; writes turret target field found by name (`currentTargetInt`). |
| `HarmonyPatches_PrioritizeClosest.cs` | 164 | static HarmonyPatches_PrioritizeClosest [SCOS] | SURFACE+PATCH (H) | 24 | Gameplay: closest-target acquisition and between-burst switching. Own id `AbsolutelyMoreCannons.PrioritizeClosest`; targets by typeof/nameof. Writes `currentTargetInt`; reads `globalTargetInfo`, `targetingWorldMap`, `CompFireModes.CurrentAimMode`. |
| `HarmonyPatches_ProjectileTracking.cs` | 583 | static HarmonyPatches_ProjectileTracking [SCOS]; HarmonyPatches_ProjectileTracking.ProjectileTrackingInfo | SURFACE+PATCH (H) | 11 | Debug logging of every tracked projectile each tick (no gameplay). Own id `AbsolutelyMoreCannons.ProjectileTracking`; CE targets by string, plus vanilla `ThingWithComps.Destroy`. |
| `HarmonyPatches_RotationClamping.cs` | 310 | static HarmonyPatches [SCOS] | SURFACE+PATCH (H,R) | 3 | Gameplay: clamps shot rotation/elevation deviation to TurretClampingExtension limits. Second part of partial class `HarmonyPatches`; its postfixes are attached in HarmonyPatches.cs to every `ShiftTarget` overload. Reads/writes private `rotationDegrees`, `angleRadians` and protected `shotRotation`, `lastShotRotation`, `shotAngle`, `lastShotAngle`, `numShotsFired` by string. |
| `HarmonyPatches_SprayDiscipline.cs` | 365 | static Patch_Verb_LaunchProjectileCE_SprayDiscipline [HarmonyPatch]; static Patch_Building_TurretGunCE_IsValidTarget_SprayDiscipline [HarmonyPatch] | SURFACE+PATCH (H) | 21 | Gameplay: mid-burst target chaining across a cone; filters blacklisted targets. Attribute patches: `TryCastShot` (typeof/nameof) and private `Building_TurretGunCE.IsValidTarget` (typeof + string). |
| `HarmonyPatches_SuppressionImmunity.cs` | 68 | static TurretSuppressionImmunityUtility; static Patch_CompSuppressable_CanReactToSuppression [HarmonyPatch]; static Patch_CompSuppressable_AddSuppression [HarmonyPatch] | SURFACE+PATCH (H) | 8 | Gameplay: operators of flagged turrets cannot be suppressed (CE suppression). Attribute patches (typeof/nameof). |
| `HarmonyPatches_TargetTracking.cs` | 510 | static TurretTrackingUtility; struct TurretTrackingUtility.TurretTraverseState; static Patch_Verb_LaunchProjectileCE_LockRotationAndAngle [HarmonyPatch]; static Patch_Verb_LaunchProjectileCE_ShiftTarget_MidBurstRangeEstimate [HarmonyPatch]; static Patch_Building_TurretGunCE_Tick_TargetTracking [HarmonyPatch]; static Patch_Building_CIWS_CE_Tick_PreventNonSnapOverride [HarmonyPatch]; static Patch_Verb_LaunchProjectileCE_Retarget_PreventNonSnapOverride [HarmonyPatch]; static Patch_Verb_LaunchProjectileCE_ShotRotation_NonSnapPhysicalAnchor [HarmonyPatch] | SURFACE+PATCH (H,R) | 99 | Gameplay: mid-burst target tracking and inertial traverse for NonSnap turrets (`TurretTrackingUtility`, used by 7 other files). 6 attribute patches; 8 non-public verb fields by string; writes `NonSnapTurretRot`, `burstWarmupTicksLeft`; drives `top.CurRotation`/`TurretTopTick()`. |
| `HarmonyPatches_TurretRecoil.cs` | 388 | static HarmonyPatches_TurretRecoil [SCOS]; struct HarmonyPatches_TurretRecoil.BurstRecoilState | SURFACE+PATCH (H,R) | 23 | Gameplay: replaces CE's recoil model for mounted turrets; caps `ProjectileCE.AccuracyFactor` growth. Own id `AbsolutelyMoreCannons.TurretRecoil`. Reads protected `numShotsFired`, `lastRecoilDeg` by string. |
| `HarmonyPatches_TurretViewTransfer.cs` | 295 | static HarmonyPatches_TurretViewTransfer | PATCH (H) | 0 | Gameplay: line-of-sight origin moved to turret centre, self-occlusion ignored. Vanilla targets + CE targets by string. Patched from HarmonyPatches' static constructor. No compile-time CE symbol. |
| `ImpactGroundDecalExtension.cs` | 97 | ImpactGroundDecalExtension : DefModExtension | NONE | 0 | No CE. |
| `ITab_AmmoCapacitor.cs` | 569 | ITab_AmmoCapacitor : ITab | NONE | 0 | No CE. |
| `ITab_AmmoCapacitorUpgrades.cs` | 386 | ITab_AmmoCapacitorUpgrades : ITab | NONE | 0 | No CE. |
| `JobDriver_HaulToAmmoCapacitor.cs` | 139 | JobDriver_HaulToAmmoCapacitor : JobDriver | NONE | 0 | No CE. |
| `JobDriver_LoadTurretFCS.cs` | 75 | JobDriver_LoadTurretFCS : JobDriver | NONE | 0 | No CE. |
| `JobDriver_UpgradeAmmoCapacitor.cs` | 64 | JobDriver_UpgradeAmmoCapacitor : JobDriver | NONE | 0 | No CE. |
| `Main.cs` | 50 | TurretBarrelAnimationMod : Mod | NONE | 0 | `TurretBarrelAnimationMod : Mod` (settings holder). No CE. |
| `MapComponent_FabricatorBubbles.cs` | 221 | MapComponent_FabricatorBubbles : MapComponent; MapComponent_FabricatorBubbles.ActiveBubble | NONE | 0 | Bubble drawing; looks up third-party `Bubbles.Settings` by string (not CE). |
| `MapComponent_ImpactDecalManager.cs` | 363 | ImpactGroundDecal : IExposable; MapComponent_ImpactDecalManager : MapComponent | NONE | 0 | No CE. |
| `MapComponent_NuclearDetonationManager.cs` | 843 | NuclearDetonationEvent : IExposable; MapComponent_NuclearDetonationManager : MapComponent | NONE | 0 | No CE. |
| `MapComponent_TurretSmokeManager.cs` | 403 | MapComponent_TurretSmokeManager : MapComponent; MapComponent_TurretSmokeManager.TrackedMuzzleParticle | NONE | 0 | No CE. |
| `MoteSmokeMuzzle.cs` | 132 | MoteSmokeMuzzle : MoteThrown | NONE | 0 | No CE. |
| `MuzzleSmokeParticle.cs` | 59 | MuzzleSmokeParticle | NONE | 0 | No CE. |
| `NuclearDetonationExtension.cs` | 135 | NuclearDetonationExtension : DefModExtension | NONE | 0 | No CE. |
| `OpenTopContext.cs` | 13 | static OpenTopContext | NONE | 0 | No CE. |
| `OpenTopGeometry.cs` | 110 | static OpenTopGeometry | NONE | 0 | No CE. |
| `OpenTopSeatUtility.cs` | 128 | MapComponent_OpenTopSeats : MapComponent; static OpenTopSeatUtility | SURFACE | 2 | Seat geometry + `MapComponent_OpenTopSeats`. CE: `CE_Utility.GetCollisionBodyFactors(pawn)` (line 122). |
| `OpenTopShield.cs` | 164 | static OpenTopShield | SURFACE | 36 | Gameplay: BlockerRegistry callbacks that let projectiles reach a seated gunner and run gun-shield interception. CE: `ProjectileCE.{ShotLine, LastPos, ExactPosition (written), landed (written), Impact(), DamageInfo, launcher}`, `CE_Utility.GetBoundsFor`, `new CollisionVertical(thing).GetCollisionBodyHeight`, `TryGetComp<CompExplosiveCE>()`. Line 152 `is ProjectilePropertiesCE` binds to AMC's own subclass, not CE's. |
| `ProjectileCE_Airburst.cs` | 172 | ProjectileCE_Airburst : ProjectileCE_Explosive | SURFACE+PATCH (I) | 31 | Gameplay: shell that detonates in the air (altitude or proximity fuze). `: ProjectileCE_Explosive`, overrides `ExposeData`, `Tick`, `Impact`. Uses `CompFragments.Throw`, `GenClosest.PawnsInRange`, `CE_ThingDefOf.Mote_BigExplode`, `velocity`, `FlightTicks`, `LastPos`, `intendedTargetThing`, `landed`. `using ProjectileImpactFX;` is unused. |
| `ProjectilePropertiesCE.cs` | 31 | ProjectilePropertiesCE : ProjectilePropertiesCE | SURFACE | 1 | `ProjectilePropertiesCE : CombatExtended.ProjectilePropertiesCE` (same simple name as the CE class; adds 7 fields, no overrides). |
| `TrajectoryWorkers.cs` | 446 | VLSTrajectoryWorker : BallisticsTrajectoryWorker; DelayedSmartRocketTrajectoryWorker : BallisticsTrajectoryWorker; DelayedHomingTrajectoryWorker : BallisticsTrajectoryWorker; static TrajectoryWorkerUtility | SURFACE+PATCH (I,R) | 104 | Gameplay: guided / VLS / homing missile flight. 3 classes `: BallisticsTrajectoryWorker` overriding `MoveForward`, `ReactiveAcceleration`, `ExactPosToDrawPos`, `GuidedProjectile` (+ `ShotAngle` in VLS). Reads/writes ~20 `ProjectileCE` flight fields; private `_drawRotation` by string. |
| `TurretBarrelExtension.cs` | 528 | TurretBarrelExtension : DefModExtension; RecoilAnimation; SpinningAnimation; FiringAnimation | NONE | 0 | No CE. |
| `TurretChargeBoostExtension.cs` | 22 | TurretChargeBoostExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretClampingExtension.cs` | 69 | TurretClampingExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretLightPenaltyExtension.cs` | 82 | TurretLightPenaltyExtension : DefModExtension; static HarmonyPatches_LightPenalty [SCOS] | SURFACE+PATCH (H) | 9 | DefModExtension + `HarmonyPatches_LightPenalty` (own id `AbsolutelyMoreCannons.LightPenalty`). Gameplay: scales CE's lighting accuracy penalty per turret. |
| `TurretPreserveAmmoExtension.cs` | 21 | TurretPreserveAmmoExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretPrioritizeClosestExtension.cs` | 19 | TurretPrioritizeClosestExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretRecoilExtension.cs` | 85 | enum TurretControlMode; TurretRecoilExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretSprayDisciplineExtension.cs` | 51 | TurretSprayDisciplineExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretStatusOverlayDrawer.cs` | 82 | static TurretStatusOverlayDrawer [SCOS] | SURFACE | 7 | Draws NO_FCS / NO_AMMO icons. CE: `(turret as Building_TurretGunCE)?.Gun`, `CompAmmoUser.{UseAmmo, MagSize, CurMagCount}`. |
| `TurretSuppressionImmunityExtension.cs` | 16 | TurretSuppressionImmunityExtension : DefModExtension | NONE | 0 | No CE. |
| `TurretTargetingOverlay.cs` | 1399 | TurretTargetingRecord; static HarmonyPatches_TurretTargeting [SCOS]; MapComponent_TurretTargetingOverlay : MapComponent | SURFACE+PATCH (H,R) | 74 | Debug HUD only (no gameplay), 1,399 lines; own id `AbsolutelyMoreCannons.TurretTargeting`. Other files call `MapComponent_TurretTargetingOverlay.Notify...` (PreserveAmmo, SprayDiscipline). Looks up two members that do not exist in this CE build (`resetTargetTicks`, `CompAmmoUser.IsReloading`). |
| `TurretTrackingExtension.cs` | 16 | TurretTrackingExtension : DefModExtension | NONE | 0 | No CE. |
| `WorkGiver_HaulToAmmoCapacitor.cs` | 146 | WorkGiver_HaulToAmmoCapacitor : WorkGiver_Scanner | NONE | 0 | No CE. |
| `WorkGiver_LoadTurretFCS.cs` | 73 | WorkGiver_LoadTurretFCS : WorkGiver_Scanner | NONE | 0 | No CE. |
| `WorkGiver_UpgradeAmmoCapacitor.cs` | 48 | WorkGiver_UpgradeAmmoCapacitor : WorkGiver_Scanner | NONE | 0 | No CE. |

### 1a. Harmony patches whose target is a CE method (every target)

`ref` column: how the source names the target. `typeof/nameof` breaks the build if CE is absent and follows a rename; `string` compiles without CE and silently finds nothing if the type or member is missing. Accessibility is CE's, from the decompile.

| File | CE type | Method | ref | Patch | CE accessibility | Purpose |
|---|---|---|---|---|---|---|
| `BallisticsTelemetryOverlay.cs` | Verb_LaunchProjectileCE | ShiftTarget(ShiftVecReport, Vector3, out float, bool, bool) | typeof + nameof + explicit arg types | prefix + postfix | public virtual | debug HUD |
| `BallisticsTelemetryOverlay.cs` | Verb_LaunchProjectileCE | GetSwayVec(ref float, ref float) | typeof + nameof | prefix (Priority.First) + postfix | public | debug HUD |
| `BallisticsTelemetryOverlay.cs` | Verb_LaunchProjectileCE | GetRecoilVec(ref float, ref float) | typeof + string | prefix (Priority.First) + postfix | private | debug HUD |
| `BallisticsTelemetryOverlay.cs` | ProjectileCE | Launch(Thing, Vector2, float, float, float, float, Thing, float) | typeof + nameof + explicit arg types | postfix | public virtual | debug HUD |
| `CompAirburstFragments.cs` | ProjectileCE | Impact(Thing) | attribute, typeof + nameof | prefix | public virtual | shrapnel ground smoke (visual) |
| `CompScatteredSparks.cs` | ProjectileCE | Impact(Thing) | attribute, typeof + nameof | postfix | public virtual | spark flecks (visual) |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | TryCastShot() | string type + string member | postfix | public override | fire barrel animation / flash, shot logging; for turrets above 3600 RPM it re-invokes `TryCastShot` by reflection to fire several shots in one tick |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | TryCastShot() | typeof(CombatExtended.Verb_LaunchProjectileCE) + string member | postfix (only when the MuzzleFlash mod is loaded) | public override | gate third-party muzzle flash |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | IncrementBarrelCount() | string + string | postfix | protected | multi-barrel projectile spawn offset |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | ShiftTarget — every overload found by `GetMethods()` name match (2 in this CE build) | string type + name filter | 2 postfixes each (Priority.Last) | public / public virtual | rotation+elevation clamping; detailed logging (bodies in HarmonyPatches_RotationClamping.cs) |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | WarmupComplete() | string + string | postfix | public override | warmup-finished notification (barrel pre-spin) |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | Reset() | string + string | postfix | public override | warmup-interrupted notification |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | TryStartCastOn(LocalTargetInfo, LocalTargetInfo, bool, bool, bool, bool) (first declared overload returning bool) | string + name filter | postfix | public override | warmup-started notification |
| `HarmonyPatches.cs` | Verb_ShootCE | ShotsPerBurstFor(FireMode) | string + string | postfix | public virtual | burst-count override |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | ShotHeight getter (declared) | string + string | postfix | public virtual | per-turret barrelHeight |
| `HarmonyPatches.cs` | Verb_ShootCE | ShotHeight getter (declared override) | string + string | postfix | public override | per-turret barrelHeight |
| `HarmonyPatches.cs` | Verb_LaunchProjectileCE | CanHitCellFromCellIgnoringRange(Vector3 shotSource, IntVec3, Thing) | string + string | prefix + finalizer | protected virtual | cap line-of-sight origin below wall height |
| `HarmonyPatches.cs` | CollisionVertical | CalculateHeightRange(Thing, out FloatRange, out float) | string + string | postfix | private static | barrelHeight as shot height |
| `HarmonyPatches.cs` | Building_TurretGunCE | BurstComplete() | string + string | postfix | public | end-of-burst animation |
| `HarmonyPatches.cs` | Building_TurretGunCE | DrawAt(Vector3, bool) | string + string | postfix | public override | draw barrel over turret top |
| `HarmonyPatches.cs` | Building_TurretGunCE, Building_Turret_MultiVerbs, Building_CIWS_CE | `Active` getter, `IsOperational` getter, `CanSetTarget` getter, `TryFindNewTarget()`, `Tick()` — each resolved by walking declared members up the base chain, de-duplicated | string types + string members | postfix | see note | FCS-required operability, CIWS ground-target fallback, diagnostics. In this CE build that resolves to `Building_TurretGunCE.Active`/`.TryFindNewTarget`/`.Tick`, `Building_Turret_MultiVerbs.TryFindNewTarget`, `Building_CIWS_CE.Tick`; `IsOperational` and `CanSetTarget` are not declared on the CE turret classes |
| `HarmonyPatches.cs` | Verb_ShootCE -> resolves to Verb_LaunchProjectileCE | CanHitTarget(LocalTargetInfo, out string) | string + walk up base chain | postfix | public | targeting diagnostics |
| `HarmonyPatches.cs` | ProjectileCE | Launch(Thing, Vector2, float, float, float, float, Thing, float) | string + string + explicit arg types | postfix | public virtual | high-RPM sub-tick spawn offset (writes `ExactPosition` by reflection) + launch logging |
| `HarmonyPatches.cs` | `CombatExtended.TurretTop` | Draw / DrawAt | string + string | postfix | type does not exist in this CE build | never applied (CE uses `RimWorld.TurretTop`) |
| `HarmonyPatches_AccuracyControl.cs` | Verb_LaunchProjectileCE | GetSwayVec | string + string | prefix (Priority.High) + postfix | public | sway reduction |
| `HarmonyPatches_AccuracyControl.cs` | Verb_LaunchProjectileCE | GetRecoilVec | string + string | prefix (Priority.VeryHigh) + postfix | private | recoil reduction |
| `HarmonyPatches_AccuracyControl.cs` | Verb_LaunchProjectileCE | ShiftVecReportFor(LocalTargetInfo) | string + string + explicit arg types | postfix | public virtual | spread/sway reduction (writes `ShiftVecReport.spreadDegrees`/`swayDegrees` by string) |
| `HarmonyPatches_AccuracyControl.cs` | Verb_LaunchProjectileCE | TryCastShot() | string + string | postfix | public override | shot-fired bookkeeping |
| `HarmonyPatches_AccuracyControl.cs` | Building_TurretGunCE | Tick() | string + string | postfix | public override | warmup scaling (field `burstWarmupTicksLeft` by string) |
| `HarmonyPatches_BurstTelemetry.cs` | Building_TurretGunCE | BeginBurst() | attribute, typeof + nameof | postfix | public virtual | debug log |
| `HarmonyPatches_BurstTelemetry.cs` | Verb_LaunchProjectileCE | TryCastShot() | attribute, typeof + nameof | postfix | public override | debug log |
| `HarmonyPatches_BurstTelemetry.cs` | Building_TurretGunCE | BurstComplete() | attribute, typeof + nameof | prefix | public | debug log |
| `HarmonyPatches_CETacticalManagerFix.cs` | CompTacticalManager | CompTickRare() | attribute, typeof + nameof | prefix (can skip) | public override | CE bug guard |
| `HarmonyPatches_CETacticalManagerFix.cs` | CompSuppressable | IsHunkering getter | attribute, typeof + nameof | prefix (can skip) | public | CE bug guard |
| `HarmonyPatches_ChargeBoost.cs` | CompCharges | GetChargeBracket(float, float, float, out Vector2) | string + string + explicit arg types | postfix | public | charge boost |
| `HarmonyPatches_DamageRadius.cs` | ProjectileCE | Impact(Thing) | attribute, typeof + nameof | prefix | public virtual | silent radial damage |
| `HarmonyPatches_EnclosedTurret.cs` | CompSuppressable | CanReactToSuppression getter | string + string | postfix | public | operator suppression immunity |
| `HarmonyPatches_EnclosedTurret.cs` | CompSuppressable | AddSuppression(float, IntVec3) | string + string | prefix (can skip) | public | operator suppression immunity |
| `HarmonyPatches_ImpactGroundDecals.cs` | ProjectileCE | Impact(Thing) | attribute, typeof + nameof | prefix | public virtual | crater/soot decals |
| `HarmonyPatches_NuclearDetonation.cs` | ProjectileCE | Impact(Thing) | attribute, typeof + nameof | prefix | public virtual | nuclear detonation start |
| `HarmonyPatches_OpenTopTurret.cs` | CollisionVertical | CalculateHeightRange(Thing, out FloatRange, out float) | typeof + string | postfix | private static | seated gunner height range |
| `HarmonyPatches_PreserveAmmo.cs` | Verb_LaunchProjectileCE | TryCastShot() | attribute, typeof + nameof | prefix (can skip) | public override | preserve ammo |
| `HarmonyPatches_PrioritizeClosest.cs` | Building_TurretGunCE | TryStartShootSomething(bool) | typeof + nameof | prefix | public virtual | re-evaluate target between bursts |
| `HarmonyPatches_PrioritizeClosest.cs` | Building_TurretGunCE | TryFindNewTarget() | typeof + nameof | prefix (can skip) | public virtual | closest-target selection |
| `HarmonyPatches_PrioritizeClosest.cs` | Verb_LaunchProjectileCE | TryCastShot() | typeof + nameof | postfix | public override | mark alignment done |
| `HarmonyPatches_ProjectileTracking.cs` | ProjectileCE | Launch(Thing, Vector2, float, float, float, float, Thing, float) | string + string + explicit arg types | postfix | public virtual | debug log |
| `HarmonyPatches_ProjectileTracking.cs` | ProjectileCE | Tick() | string + string | postfix | public override | debug log |
| `HarmonyPatches_SprayDiscipline.cs` | Verb_LaunchProjectileCE | TryCastShot() | attribute, typeof + nameof | prefix (Priority.High, can skip) + postfix | public override | spray discipline |
| `HarmonyPatches_SprayDiscipline.cs` | Building_TurretGunCE | IsValidTarget(Thing t) | attribute, typeof + string | postfix | private | blacklist filter |
| `HarmonyPatches_SuppressionImmunity.cs` | CompSuppressable | CanReactToSuppression getter | attribute, typeof + nameof | postfix | public | suppression immunity |
| `HarmonyPatches_SuppressionImmunity.cs` | CompSuppressable | AddSuppression(float, IntVec3) | attribute, typeof + nameof | prefix (can skip) | public | suppression immunity |
| `HarmonyPatches_TargetTracking.cs` | Verb_LaunchProjectileCE | LockRotationAndAngle getter | attribute, typeof + string | postfix | protected virtual | unlock aim mid-burst |
| `HarmonyPatches_TargetTracking.cs` | Verb_LaunchProjectileCE | ShiftTarget(ShiftVecReport, Vector3, out float, bool, bool) | attribute, typeof + nameof + explicit arg types | prefix (Priority.First) + postfix (Priority.First+100) | public virtual | mid-burst range estimate, muzzle-based pitch |
| `HarmonyPatches_TargetTracking.cs` | Building_TurretGunCE | Tick() | attribute, typeof + nameof | prefix + postfix (Priority.First) | public override | inertial traverse |
| `HarmonyPatches_TargetTracking.cs` | Building_CIWS_CE | Tick() | attribute, typeof + nameof | postfix (Priority.First) | public override | stop CIWS snapping rotation |
| `HarmonyPatches_TargetTracking.cs` | Verb_LaunchProjectileCE | Retarget() | attribute, typeof + string | postfix (Priority.First) | protected | stop Retarget snapping rotation |
| `HarmonyPatches_TargetTracking.cs` | Verb_LaunchProjectileCE | ShotRotation(Vector3, Vector3) | attribute, typeof + string + explicit arg types | postfix (Priority.First) | protected virtual | anchor shot heading to barrel |
| `HarmonyPatches_TurretRecoil.cs` | Verb_LaunchProjectileCE | GetRecoilVec(ref float, ref float) | typeof + string | prefix (Priority.High, can skip) | private | mounted recoil model |
| `HarmonyPatches_TurretRecoil.cs` | ProjectileCE | Launch(Thing, Vector2, float, float, float, float, Thing, float) | typeof + nameof + explicit arg types | prefix | public virtual | cap AccuracyFactor |
| `HarmonyPatches_TurretViewTransfer.cs` | Building_TurretGunCE | TargSearcher() | string + string | postfix | private (method) | target search origin |
| `HarmonyPatches_TurretViewTransfer.cs` | Verb_LaunchProjectileCE | CanHitTargetFrom — every overload with a parameter named `root` (2 in this CE build) | string type + name/parameter filter | prefix | public override / public virtual | line-of-sight root |
| `TurretLightPenaltyExtension.cs` | Verb_LaunchProjectileCE | ShiftVecReportFor(LocalTargetInfo, IntVec3) | typeof + nameof + explicit arg types | postfix | public virtual | lighting penalty scale |
| `TurretTargetingOverlay.cs` | Verb_LaunchProjectileCE | WarmupComplete() | typeof + nameof | prefix | public override | debug HUD |
| `TurretTargetingOverlay.cs` | Verb_LaunchProjectileCE | TryCastShot() | typeof + nameof | prefix + postfix | public override | debug HUD |
| `TurretTargetingOverlay.cs` | Building_TurretGunCE | BurstComplete() | typeof + nameof | prefix | public | debug HUD |

Most-patched CE methods: `Verb_LaunchProjectileCE.TryCastShot` (8 patch sites in 7 files), `ProjectileCE.Impact` (5), `ProjectileCE.Launch` 8-argument overload (4), `Verb_LaunchProjectileCE.GetRecoilVec` (3), `ShiftTarget` 5-argument overload (BallisticsTelemetry, TargetTracking, plus the all-overloads patch), `Building_TurretGunCE.BurstComplete` (3), `Building_TurretGunCE.Tick` (3), `CollisionVertical.CalculateHeightRange` (2), `CompSuppressable.CanReactToSuppression`/`AddSuppression` (2 each, duplicated between SuppressionImmunity and EnclosedTurret).

Besides patches, `HarmonyPatches_OpenTopTurret.cs` registers two callbacks through CE's public API: `BlockerRegistry.RegisterCheckForCollisionCallback(Func<ProjectileCE, IntVec3, Thing, bool>)` and `BlockerRegistry.RegisterBeforeCollideWithCallback(Func<ProjectileCE, Thing, bool>)`.

### 1b. Classes that inherit a CE class

| AMC class | File | CE base | Members overridden | Named by XML? |
|---|---|---|---|---|
| `ProjectileCE_Airburst` | `ProjectileCE_Airburst.cs` | `ProjectileCE_Explosive` (-> `ProjectileCE` -> `ThingWithComps`) | `ExposeData()`, `Tick()`, `Impact(Thing)`; calls `base.ExposeData()`, `base.Tick()`, `base.Impact()` | yes, `<thingClass>` x8 |
| `ProjectileCE_AMCFragment` | `CompAirburstFragments.cs` | `ProjectileCE` (abstract) | `PenetrationAmount` getter, `ExposeData()`, `Impact(Thing)`; calls `base.ExposeData()`, `base.Impact()` | no; only tested with `is` at line 573, so it is never instantiated today *(inferred: no XML `thingClass` points at it)* |
| `VLSTrajectoryWorker` | `TrajectoryWorkers.cs` | `BallisticsTrajectoryWorker` (-> `BaseTrajectoryWorker`) | `ShotAngle(...)`, `MoveForward(ProjectileCE)` (abstract in root), `ReactiveAcceleration(ProjectileCE)` (protected virtual), `ExactPosToDrawPos(...)`, `GuidedProjectile` getter; calls `base.ShotAngle`, `BallisticMove` (protected virtual) | yes, `<trajectoryWorker>` x2 |
| `DelayedSmartRocketTrajectoryWorker` | `TrajectoryWorkers.cs` | `BallisticsTrajectoryWorker` | `MoveForward`, `ReactiveAcceleration`, `ExactPosToDrawPos`, `GuidedProjectile` | no live XML reference |
| `DelayedHomingTrajectoryWorker` | `TrajectoryWorkers.cs` | `BallisticsTrajectoryWorker` | `MoveForward`, `ReactiveAcceleration`, `ExactPosToDrawPos`, `GuidedProjectile` | no live XML reference |
| `ProjectilePropertiesCE` | `ProjectilePropertiesCE.cs` | `CombatExtended.ProjectilePropertiesCE` (-> `Verse.ProjectileProperties`) | none (adds fields only) | yes, `<projectile Class=...>` x4 |

### 1c. Cross-file coupling that limits "just leave the CE files out"

Files that bind no CE symbol but use types or members declared in a file that does (so they stop compiling if that file is excluded or split carelessly):

| File (no CE symbols) | Depends on | Members used (first 12) |
|---|---|---|
| `CompEnclosedTurret.cs` | `OpenTopSeatUtility.cs` [SURFACE] | OpenTopSeatUtility, OpenTopSeatUtility.Register, OpenTopSeatUtility.SeatedGunner, OpenTopSeatUtility.TopAngle |
| `CompFabricatorEye.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.IsCraftingNow |
| `CompFabricatorThoughts.cs` | `CompAmmoCapacitor.cs` [SURFACE] | AmmoCraftTicket.ProducedAmmoDef, CompAmmoCapacitor, CompAmmoCapacitor.ActiveTicket, CompAmmoCapacitor.CurrentUpgradeDef, CompAmmoCapacitor.HasModule, CompAmmoCapacitor.InstalledModule, CompAmmoCapacitor.IsCraftingNow, CompAmmoCapacitor.isUpgrading, CompAmmoCapacitor.MaxTotalStorage, CompAmmoCapacitor.tickets, CompAmmoCapacitor.totalAmmoCrafted, CompAmmoCapacitor.TotalStoredMaterials |
| `CompProperties_AmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor |
| `CompProperties_ProjectileTracer.cs` | `CompProjectileTracer.cs` [SURFACE] | CompProjectileTracer |
| `CompProperties_TurretAmmoCookOff.cs` | `CompTurretAmmoCookOff.cs` [SURFACE] | CompTurretAmmoCookOff |
| `CompProperties_TurretBarrel.cs` | `CompTurretBarrel.cs` [SURFACE+PATCH (R)] | CompTurretBarrel |
| `CompProperties_TurretPrioritizeClosest.cs` | `CompTurretPrioritizeClosest.cs` [SURFACE] | CompTurretPrioritizeClosest |
| `CompProperties_TurretSprayDiscipline.cs` | `CompTurretSprayDiscipline.cs` [SURFACE] | CompTurretSprayDiscipline |
| `CompTestLine.cs` | `CompTurretBarrel.cs` [SURFACE+PATCH (R)] | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation |
| `CompTurretModeSwap.cs` | `CompDelayedRotation.cs` [SURFACE] | CompDelayedRotation, CompDelayedRotation..ctor, CompDelayedRotation.ScheduleRotation, CompDelayedRotation.ScheduleRotationAngle |
| `CompTurretModeSwap.cs` | `CompTurretPrioritizeClosest.cs` [SURFACE] | CompTurretPrioritizeClosest, CompTurretPrioritizeClosest.IsLockedBySprayDiscipline, CompTurretPrioritizeClosest.prioritizeClosestEnabled |
| `CompTurretPreserveAmmo.cs` | `CompTurretSprayDiscipline.cs` [SURFACE] | CompTurretSprayDiscipline, CompTurretSprayDiscipline.sprayDisciplineEnabled |
| `CompTurretSmoker.cs` | `CompTurretBarrel.cs` [SURFACE+PATCH (R)] | CompTurretBarrel, CompTurretBarrel.Extension, CompTurretBarrel.GetBarrelPositionOffset, CompTurretBarrel.GetCurrentBarrelRotation, CompTurretBarrel.LastFiredBarrelIndex |
| `DevAgentBridge.cs` | `CompAmmoCapacitor.cs` [SURFACE] | AmmoCraftTicket, AmmoCraftTicket..ctor, AmmoCraftTicket.autoCraftingActive, AmmoCraftTicket.countToCraft, AmmoCraftTicket.isContinuous, AmmoCraftTicket.materialsLocked, AmmoCraftTicket.maxThreshold, AmmoCraftTicket.minThreshold, AmmoCraftTicket.paused, AmmoCraftTicket.ProducedAmmoDef, AmmoCraftTicket.ProducedCountPerBatch, AmmoCraftTicket.recipe |
| `HarmonyPatches_EnclosedTurret.cs` | `OpenTopSeatUtility.cs` [SURFACE] | OpenTopSeatUtility, OpenTopSeatUtility.SeatWorldPos, OpenTopSeatUtility.TopAngle |
| `ITab_AmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | AmmoCraftTicket, AmmoCraftTicket..ctor, AmmoCraftTicket.countToCraft, AmmoCraftTicket.isContinuous, AmmoCraftTicket.materialsLocked, AmmoCraftTicket.maxThreshold, AmmoCraftTicket.minThreshold, AmmoCraftTicket.paused, AmmoCraftTicket.ProducedAmmoDef, AmmoCraftTicket.recipe, AmmoCraftTicket.TotalWorkAmount, AmmoCraftTicket.workProgress |
| `ITab_AmmoCapacitorUpgrades.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.AllModuleDefs, CompAmmoCapacitor.AreUpgradeMaterialsSatisfied, CompAmmoCapacitor.CancelUpgrade, CompAmmoCapacitor.CombinedStorageMultiplier, CompAmmoCapacitor.CurrentRebateChance, CompAmmoCapacitor.CurrentRebatePercent, CompAmmoCapacitor.CurrentUpgradeDef, CompAmmoCapacitor.CurrentUpgradeSpeedMultiplier, CompAmmoCapacitor.EjectInstalledModule, CompAmmoCapacitor.GetUpgradeDelivered, CompAmmoCapacitor.HasModule |
| `JobDriver_HaulToAmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.DepositMaterial, CompAmmoCapacitor.DepositUpgradeMaterial, CompAmmoCapacitor.GetDirectlyHeldThings, CompAmmoCapacitor.GetStored, CompAmmoCapacitor.GetTarget, CompAmmoCapacitor.GetUpgradeMissing, CompAmmoCapacitor.targetModuleDef |
| `JobDriver_UpgradeAmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.AreUpgradeMaterialsSatisfied, CompAmmoCapacitor.DoUpgradeWork, CompAmmoCapacitor.isUpgrading, CompAmmoCapacitor.upgradeWorkDone, CompAmmoCapacitor.UpgradeWorkTotal |
| `WorkGiver_HaulToAmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.AreUpgradeMaterialsSatisfied, CompAmmoCapacitor.GetAllNeededHaulMaterials, CompAmmoCapacitor.GetMissingUpgradeMaterials, CompAmmoCapacitor.GetStored, CompAmmoCapacitor.GetTarget, CompAmmoCapacitor.HasModule, CompAmmoCapacitor.InstalledModule, CompAmmoCapacitor.isUpgrading, CompAmmoCapacitor.targetModuleDef |
| `WorkGiver_UpgradeAmmoCapacitor.cs` | `CompAmmoCapacitor.cs` [SURFACE] | CompAmmoCapacitor, CompAmmoCapacitor.AreUpgradeMaterialsSatisfied, CompAmmoCapacitor.isUpgrading, CompAmmoCapacitor.UpgradeMinCraftingSkill |

Who uses what each `PATCH` file declares (reverse dependencies; a file with none can be dropped from a build without touching others):

| PATCH file | Used by | Members used (first 12) |
|---|---|---|
| `BallisticsTelemetryOverlay.cs` | `TurretTargetingOverlay.cs` | MapComponent_BallisticsOverlay, MapComponent_BallisticsOverlay.CurrentHUDRect |
| `CompAirburstFragments.cs` | `ProjectileCE_Airburst.cs` | CompAirburstFragments, CompAirburstFragments.Throw |
| `CompScatteredSparks.cs` | `CompAirburstFragments.cs` | CompScatteredSparks, CompScatteredSparks.OnImpact |
| `CompTurretBarrel.cs` | `CompProperties_TurretBarrel.cs` | CompTurretBarrel |
| `CompTurretBarrel.cs` | `CompTestLine.cs` | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation |
| `CompTurretBarrel.cs` | `CompTurretPrioritizeClosest.cs` | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation |
| `CompTurretBarrel.cs` | `CompTurretSmoker.cs` | CompTurretBarrel, CompTurretBarrel.Extension, CompTurretBarrel.GetBarrelPositionOffset, CompTurretBarrel.GetCurrentBarrelRotation, CompTurretBarrel.LastFiredBarrelIndex |
| `CompTurretBarrel.cs` | `CompTurretSprayDiscipline.cs` | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation |
| `CompTurretBarrel.cs` | `HarmonyPatches.cs` | CompTurretBarrel, CompTurretBarrel.ConsumeShotsForCurrentTick, CompTurretBarrel.DrawBarrelNow, CompTurretBarrel.Extension, CompTurretBarrel.GetCurrentBarrelRotation, CompTurretBarrel.GetCurrentBurstCount, CompTurretBarrel.GetCurrentTicksBetweenBurstShots, CompTurretBarrel.GetCustomBarrelHeight, CompTurretBarrel.GetMaxRPM, CompTurretBarrel.loggedTypes, CompTurretBarrel.OnBurstComplete, CompTurretBarrel.OnWarmupComplete |
| `CompTurretBarrel.cs` | `HarmonyPatches_ChargeBoost.cs` | CompTurretBarrel, CompTurretBarrel.Props |
| `CompTurretBarrel.cs` | `HarmonyPatches_TurretRecoil.cs` | CompTurretBarrel, CompTurretBarrel.Extension |
| `CompTurretBarrel.cs` | `OpenTopSeatUtility.cs` | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation, CompTurretBarrel.GetCustomBarrelHeight |
| `CompTurretBarrel.cs` | `TurretTargetingOverlay.cs` | CompTurretBarrel, CompTurretBarrel.GetCurrentBarrelRotation |
| `CompTurretModeSwap.cs` | `CompProperties_TurretModeSwap.cs` | CompTurretModeSwap |
| `HarmonyPatches.cs` | `HarmonyPatches_PreserveAmmo.cs` | HarmonyPatches.GetCurrentTargetField |
| `HarmonyPatches.cs` | `HarmonyPatches_RotationClamping.cs` | HarmonyPatches.GetCasterFromVerb |
| `HarmonyPatches.cs` | `HarmonyPatches_SprayDiscipline.cs` | HarmonyPatches.GetCurrentTargetField |
| `HarmonyPatches.cs` | `TurretTargetingOverlay.cs` | HarmonyPatches.GetCurrentTargetField |
| `HarmonyPatches_AccuracyControl.cs` | nobody | |
| `HarmonyPatches_BurstTelemetry.cs` | nobody | |
| `HarmonyPatches_CETacticalManagerFix.cs` | nobody | |
| `HarmonyPatches_ChargeBoost.cs` | nobody | |
| `HarmonyPatches_DamageRadius.cs` | nobody | |
| `HarmonyPatches_EnclosedTurret.cs` | `HarmonyPatches.cs` | HarmonyPatches_EnclosedTurret, HarmonyPatches_EnclosedTurret.TryPatchEnclosedTurrets |
| `HarmonyPatches_ImpactGroundDecals.cs` | nobody | |
| `HarmonyPatches_NuclearDetonation.cs` | nobody | |
| `HarmonyPatches_OpenTopTurret.cs` | `HarmonyPatches.cs` | HarmonyPatches_OpenTopTurret, HarmonyPatches_OpenTopTurret.TryPatchOpenTop |
| `HarmonyPatches_PreserveAmmo.cs` | nobody | |
| `HarmonyPatches_PrioritizeClosest.cs` | nobody | |
| `HarmonyPatches_ProjectileTracking.cs` | nobody | |
| `HarmonyPatches_RotationClamping.cs` | `HarmonyPatches.cs` | HarmonyPatches.Postfix_Verb_LaunchProjectileCE_ShiftTarget_ClampRotation, HarmonyPatches.Postfix_Verb_LaunchProjectileCE_ShiftTarget_DetailedLogging |
| `HarmonyPatches_SprayDiscipline.cs` | nobody | |
| `HarmonyPatches_SuppressionImmunity.cs` | nobody | |
| `HarmonyPatches_TargetTracking.cs` | `CompDelayedRotation.cs` | TurretTrackingUtility, TurretTrackingUtility.SyncTurretRotationFields |
| `HarmonyPatches_TargetTracking.cs` | `CompTurretBarrel.cs` | TurretTrackingUtility, TurretTrackingUtility.GetAngularAcceleration, TurretTrackingUtility.GetAuthoritativeBarrelRotation |
| `HarmonyPatches_TargetTracking.cs` | `CompTurretPrioritizeClosest.cs` | TurretTrackingUtility, TurretTrackingUtility.GetAngularAcceleration, TurretTrackingUtility.GetAuthoritativeBarrelRotation |
| `HarmonyPatches_TargetTracking.cs` | `HarmonyPatches.cs` | TurretTrackingUtility, TurretTrackingUtility.GetAuthoritativeBarrelRotation |
| `HarmonyPatches_TargetTracking.cs` | `HarmonyPatches_RotationClamping.cs` | TurretTrackingUtility, TurretTrackingUtility.GetAuthoritativeBarrelRotation |
| `HarmonyPatches_TargetTracking.cs` | `OpenTopSeatUtility.cs` | TurretTrackingUtility, TurretTrackingUtility.GetAuthoritativeBarrelRotation |
| `HarmonyPatches_TargetTracking.cs` | `TurretTargetingOverlay.cs` | TurretTrackingUtility, TurretTrackingUtility.TryGetTraverseState, TurretTraverseState, TurretTraverseState.AccelPerTickSq, TurretTraverseState.ActuatorStrength, TurretTraverseState.CurrentAngularVelocity, TurretTraverseState.HeadWeight, TurretTraverseState.MaxSpeed |
| `HarmonyPatches_TurretRecoil.cs` | `BallisticsTelemetryOverlay.cs` | HarmonyPatches_TurretRecoil, HarmonyPatches_TurretRecoil.GetRecoilExtension, HarmonyPatches_TurretRecoil.IsMountedTurretVerb, HarmonyPatches_TurretRecoil.ResolveActuatorStrength, HarmonyPatches_TurretRecoil.ResolveControlMode |
| `HarmonyPatches_TurretRecoil.cs` | `HarmonyPatches_TargetTracking.cs` | HarmonyPatches_TurretRecoil, HarmonyPatches_TurretRecoil.GetRecoilExtension, HarmonyPatches_TurretRecoil.ResolveActuatorStrength, HarmonyPatches_TurretRecoil.ResolveControlMode, HarmonyPatches_TurretRecoil.ResolveTurretHeadWeight |
| `HarmonyPatches_TurretViewTransfer.cs` | `HarmonyPatches.cs` | HarmonyPatches_TurretViewTransfer, HarmonyPatches_TurretViewTransfer.TryPatchTurretViewTransfer |
| `ProjectileCE_Airburst.cs` | nobody | |
| `TrajectoryWorkers.cs` | `HarmonyPatches_ProjectileTracking.cs` | TrajectoryWorkerUtility, TrajectoryWorkerUtility.CalculateScreenAngle, TrajectoryWorkerUtility.InitializeLaunchRotation |
| `TurretLightPenaltyExtension.cs` | nobody | |
| `TurretTargetingOverlay.cs` | `HarmonyPatches_PreserveAmmo.cs` | MapComponent_TurretTargetingOverlay, MapComponent_TurretTargetingOverlay.NotifyPreserveAmmoAbort, MapComponent_TurretTargetingOverlay.NotifyPreserveAmmoRetarget |
| `TurretTargetingOverlay.cs` | `HarmonyPatches_SprayDiscipline.cs` | MapComponent_TurretTargetingOverlay, MapComponent_TurretTargetingOverlay.NotifySprayDisciplineNoNextTarget, MapComponent_TurretTargetingOverlay.NotifySprayDisciplineSwitch, MapComponent_TurretTargetingOverlay.NotifySprayDisciplineTriggerRelease |

## 2. CE member surface (what a stand-in kernel would have to offer)

### 2.1 Compile-time surface, grouped by CE type

Generated from the 743 bound references. `xN` = number of references; `read` / `WRITTEN` / `call` / `nameof()` = how the member is used (`nameof()` means it only appears as a Harmony target name). Signatures and modifiers are CE's own, as Roslyn reads them from the DLL. A member listed under "Vanilla/base members reached through..." is declared in RimWorld, not CE; it is listed because the code reaches it through a CE-typed variable, which fixes the base class the stand-in needs. In the "Type itself named" line: `plain` = receiver of a static member or enum value; `localtype` = type of a local, including `var`; `paramtype`, `fieldtype` = declared type of a parameter or field; `typearg` = generic argument (`GetComp<T>()`, `FieldRef<T, ...>`); `ispattern` / `IsExpression` / `AsExpression` / `cast` = type test or conversion; `baselist` = used as a base class; `typeof`, `nameof`, `attr:HarmonyPatch` = inside those constructs (one reference can carry several tags); `new` = constructed.


#### `CombatExtended.AimMode`

- Kind/base: enum sealed — base chain: Enum -> ValueType
- Type itself named at compile time: plain x5 — in 4 file(s): HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
- Fields / consts / enum members (1):
  - `SuppressFire = const 1` [static] — x5, read; HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public override string ToString()  (declared in Enum)` — x1, call; TurretTargetingOverlay.cs

#### `CombatExtended.AmmoDef`

- Kind/base: class  — base chain: ThingDef -> BuildableDef -> Def -> Editable
- Type itself named at compile time: IsExpression x1 — in 1 file(s): CompAmmoCapacitor.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public virtual TaggedString LabelCap { get; }  (declared in Def)` — x1, read; TurretTargetingOverlay.cs

#### `CombatExtended.AmmoUtility`

- Kind/base: class static — base chain: (none)
- Methods (1):
  - `public static float GetExplosionArmorPenetration(this ProjectileProperties props)` [static] — x1, call; HarmonyPatches_DamageRadius.cs

#### `CombatExtended.BallisticsTrajectoryWorker`

- Kind/base: class  — base chain: BaseTrajectoryWorker (CE)
- Type itself named at compile time: baselist x3 — in 1 file(s): TrajectoryWorkers.cs
- Methods (2):
  - `protected virtual Vector3 BallisticMove(ProjectileCE projectile) [virtual]` — x3, call; TrajectoryWorkers.cs
  - `public override float ShotAngle(ProjectilePropertiesCE projectilePropsCE, Vector3 source, Vector3 targetPos, float? speed = null) [override]` — x1, call; TrajectoryWorkers.cs
- Overridden by AMC subclasses (10):
  - `public override float ShotAngle(ProjectilePropertiesCE projectilePropsCE, Vector3 source, Vector3 targetPos, float? speed = null)`  (TrajectoryWorkers.cs:20; overrides public override float ShotAngle(ProjectilePropertiesCE projectilePropsCE, Vector3 source, Vector3 targetPos, float? speed = null); root BaseTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 MoveForward(ProjectileCE projectile)`  (TrajectoryWorkers.cs:29; overrides public override Vector3 MoveForward(ProjectileCE projectile); root BaseTrajectoryWorker[CombatExtended] abstract)
  - `protected override void ReactiveAcceleration(ProjectileCE projectile)`  (TrajectoryWorkers.cs:54; overrides protected virtual void ReactiveAcceleration(ProjectileCE projectile); root BallisticsTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude)`  (TrajectoryWorkers.cs:99; overrides public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude); root BaseTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 MoveForward(ProjectileCE projectile)`  (TrajectoryWorkers.cs:117; overrides public override Vector3 MoveForward(ProjectileCE projectile); root BaseTrajectoryWorker[CombatExtended] abstract)
  - `protected override void ReactiveAcceleration(ProjectileCE projectile)`  (TrajectoryWorkers.cs:142; overrides protected virtual void ReactiveAcceleration(ProjectileCE projectile); root BallisticsTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude)`  (TrajectoryWorkers.cs:165; overrides public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude); root BaseTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 MoveForward(ProjectileCE projectile)`  (TrajectoryWorkers.cs:183; overrides public override Vector3 MoveForward(ProjectileCE projectile); root BaseTrajectoryWorker[CombatExtended] abstract)
  - `protected override void ReactiveAcceleration(ProjectileCE projectile)`  (TrajectoryWorkers.cs:208; overrides protected virtual void ReactiveAcceleration(ProjectileCE projectile); root BallisticsTrajectoryWorker[CombatExtended] virtual)
  - `public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude)`  (TrajectoryWorkers.cs:247; overrides public override Vector3 ExactPosToDrawPos(Vector3 exactPosition, int FlightTicks, int ticksToTruePosition, float altitude); root BaseTrajectoryWorker[CombatExtended] virtual)

#### `CombatExtended.BaseTrajectoryWorker`

- Kind/base: class abstract — base chain: (none)
- Properties (1):
  - `public virtual bool GuidedProjectile { get; } [virtual]` — x1, read; TrajectoryWorkers.cs
- Methods (4):
  - `public virtual Vector3 GetInitialVelocity(float shotSpeed, float rotation, float angle) [virtual]` — x1, call; TrajectoryWorkers.cs
  - `public virtual float GetSpeed(Vector3 velocity) [virtual]` — x3, call; TrajectoryWorkers.cs
  - `public virtual float ShotAngle(ProjectilePropertiesCE projectilePropsCE, Vector3 source, Vector3 targetPos, float? speed = null) [virtual]` — x2, call; BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public virtual float ShotRotation(ProjectilePropertiesCE projectilePropertiesCE, Vector3 source, Vector3 targetPos) [virtual]` — x1, call; BallisticsTelemetryOverlay.cs
- Overridden by AMC subclasses (3):
  - `public override bool GuidedProjectile { get; }`  (TrajectoryWorkers.cs:109; overrides public virtual bool GuidedProjectile { get; }; root BaseTrajectoryWorker[CombatExtended] virtual)
  - `public override bool GuidedProjectile { get; }`  (TrajectoryWorkers.cs:175; overrides public virtual bool GuidedProjectile { get; }; root BaseTrajectoryWorker[CombatExtended] virtual)
  - `public override bool GuidedProjectile { get; }`  (TrajectoryWorkers.cs:257; overrides public virtual bool GuidedProjectile { get; }; root BaseTrajectoryWorker[CombatExtended] virtual)
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public Type GetType()  (declared in object)` — x1, read; BallisticsTelemetryOverlay.cs

#### `CombatExtended.Building_CIWS_CE`

- Kind/base: class  — base chain: Building_Turret_MultiVerbs (CE) -> Building_TurretGunCE (CE) -> Building_Turret -> Building -> ThingWithComps -> Thing -> Entity
- Type itself named at compile time: attr:HarmonyPatch x2, nameof x1, paramtype x1, typeof x1 — in 1 file(s): HarmonyPatches_TargetTracking.cs
- Methods (1):
  - `public override void Tick() [override]` — x1, nameof(); HarmonyPatches_TargetTracking.cs

#### `CombatExtended.Building_TurretGunCE`

- Kind/base: class  — base chain: Building_Turret -> Building -> ThingWithComps -> Thing -> Entity
- Type itself named at compile time: AsExpression x8, IsExpression x1, attr:HarmonyPatch x7, ispattern x19, nameof x6, paramtype x14, typeof x14 — in 12 file(s): CompDelayedRotation.cs, CompTurretAmmoCookOff.cs, CompTurretBarrel.cs, CompTurretPrioritizeClosest.cs, CompTurretSprayDiscipline.cs, HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, HarmonyPatches_TargetTracking.cs, TrajectoryWorkers.cs, TurretStatusOverlayDrawer.cs, TurretTargetingOverlay.cs
- Fields / consts / enum members (6):
  - `public int burstWarmupTicksLeft` — x3, read/WRITTEN; CompTurretBarrel.cs, HarmonyPatches_TargetTracking.cs
  - `public LocalTargetInfo currentTargetInt` — x4, read/WRITTEN; HarmonyPatches_PrioritizeClosest.cs
  - `public GlobalTargetInfo globalTargetInfo` — x1, read; HarmonyPatches_PrioritizeClosest.cs
  - `public float NonSnapTurretRot` — x5, read/WRITTEN; HarmonyPatches_TargetTracking.cs
  - `public bool targetingWorldMap` — x1, read; HarmonyPatches_PrioritizeClosest.cs
  - `public TurretTop top` — x5, read; HarmonyPatches_TargetTracking.cs
- Properties (12):
  - `public override LocalTargetInfo CurrentTarget { get; } [override]` — x7, read; CompTurretBarrel.cs, HarmonyPatches_TargetTracking.cs
  - `public override Verb AttackVerb { get; } [override]` — x6, read; HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs, TurretTargetingOverlay.cs
  - `public virtual bool Active { get; } [virtual]` — x5, read; CompTurretBarrel.cs, HarmonyPatches_TargetTracking.cs, TurretTargetingOverlay.cs
  - `public bool NonSnap { get; }` — x12, read; CompDelayedRotation.cs, CompTurretBarrel.cs, CompTurretPrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs
  - `public Thing Gun { get; }` — x6, read; CompTurretAmmoCookOff.cs, HarmonyPatches_TargetTracking.cs, TurretStatusOverlayDrawer.cs, TurretTargetingOverlay.cs
  - `public float DeltaAngle { get; }` — x3, read; CompTurretBarrel.cs, HarmonyPatches_TargetTracking.cs
  - `public NonSnapTurretExtension NonSnapExtension { get; }` — x8, read; CompTurretBarrel.cs, CompTurretPrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs
  - `public CompFireArc CompFireArc { get; }` — x3, read; CompTurretPrioritizeClosest.cs, CompTurretSprayDiscipline.cs
  - `public bool IsMortarOrProjectileFliesOverhead { get; }` — x2, read; CompTurretPrioritizeClosest.cs
  - `public CompAmmoUser CompAmmo { get; }` — x1, read; CompTurretSprayDiscipline.cs
  - `public CompFireModes CompFireModes { get; }` — x1, read; HarmonyPatches_PrioritizeClosest.cs
  - `public CompMannable MannableComp { get; }` — x3, read; HarmonyPatches_TargetTracking.cs, TurretTargetingOverlay.cs
- Methods (6):
  - `public virtual void BeginBurst() [virtual]` — x1, nameof(); HarmonyPatches_BurstTelemetry.cs
  - `public void BurstComplete()` — x2, nameof(); HarmonyPatches_BurstTelemetry.cs, TurretTargetingOverlay.cs
  - `public virtual void ResetCurrentTarget() [virtual]` — x2, call; HarmonyPatches_SprayDiscipline.cs
  - `public override void Tick() [override]` — x1, nameof(); HarmonyPatches_TargetTracking.cs
  - `public virtual LocalTargetInfo TryFindNewTarget() [virtual]` — x1, nameof(); HarmonyPatches_PrioritizeClosest.cs
  - `public virtual void TryStartShootSomething(bool canBeginBurstImmediately) [virtual]` — x1, nameof(); HarmonyPatches_PrioritizeClosest.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public IntVec3 Position { get; set; }  (declared in Thing)` — x1, read; HarmonyPatches_BurstTelemetry.cs
  - `public LocalTargetInfo ForcedTarget { get; }  (declared in Building_Turret)` — x5, read; CompTurretSprayDiscipline.cs, HarmonyPatches_PrioritizeClosest.cs
  - `public Map Map { get; }  (declared in Thing)` — x2, read; HarmonyPatches_PrioritizeClosest.cs, TurretTargetingOverlay.cs
  - `public bool Spawned { get; }  (declared in Thing)` — x8, read; HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs, TurretTargetingOverlay.cs
  - `public int thingIDNumber  (declared in Thing)` — x4, read; HarmonyPatches_TargetTracking.cs, TurretTargetingOverlay.cs
  - `public override string LabelCap { get; }  (declared in Thing)` — x2, read; HarmonyPatches_BurstTelemetry.cs

#### `CombatExtended.CE_ThingDefOf`

- Kind/base: class static — base chain: (none)
- Type itself named at compile time: plain x2 — in 2 file(s): CompAirburstFragments.cs, ProjectileCE_Airburst.cs
- Fields / consts / enum members (2):
  - `public static ThingDef Fragment_Large` [static] — x1, read; CompAirburstFragments.cs
  - `public static ThingDef Mote_BigExplode` [static] — x1, read; ProjectileCE_Airburst.cs

#### `CombatExtended.CE_Utility`

- Kind/base: class static — base chain: (none)
- Type itself named at compile time: plain x5 — in 4 file(s): HarmonyPatches_ChargeBoost.cs, OpenTopSeatUtility.cs, OpenTopShield.cs, TurretLightPenaltyExtension.cs
- Methods (4):
  - `public static Bounds GetBoundsFor(Thing thing)` [static] — x3, call; OpenTopShield.cs
  - `public static Vector2 GetCollisionBodyFactors(Pawn pawn)` [static] — x1, call; OpenTopSeatUtility.cs
  - `public static LightingTracker GetLightingTracker(this Map map)` [static] — x1, call; TurretLightPenaltyExtension.cs
  - `public static float MaxProjectileRange(float shotHeight, float shotSpeed, float shotAngle, float gravityPerWidth)` [static] — x1, call; HarmonyPatches_ChargeBoost.cs

#### `CombatExtended.CollisionVertical`

- Kind/base: struct sealed — base chain: ValueType
- Type itself named at compile time: new x1, plain x5, typeof x1 — in 3 file(s): HarmonyPatches.cs, HarmonyPatches_OpenTopTurret.cs, OpenTopShield.cs
- Fields / consts / enum members (2):
  - `public const float BodyRegionMiddleHeight = const 0.85` [static] — x1, read; HarmonyPatches_OpenTopTurret.cs
  - `public const float WallCollisionHeight = const 2` [static] — x4, read; HarmonyPatches.cs
- Methods (1):
  - `public BodyPartHeight GetCollisionBodyHeight(float projectileHeight)` — x1, call; OpenTopShield.cs
- Constructors (1):
  - `public CollisionVertical(Thing thing)` — x1, `new`; OpenTopShield.cs

#### `CombatExtended.CompAmmoUser`

- Kind/base: class  — base chain: CompRangedGizmoGiver (CE) -> ThingComp
- Type itself named at compile time: localtype x4, paramtype x2, plain x2, typearg x5, typeof x1 — in 4 file(s): CompTurretAmmoCookOff.cs, CompTurretSprayDiscipline.cs, TurretStatusOverlayDrawer.cs, TurretTargetingOverlay.cs
- Properties (5):
  - `public AmmoDef CurrentAmmo { get; set; }` — x5, read; CompTurretAmmoCookOff.cs, CompTurretSprayDiscipline.cs, TurretTargetingOverlay.cs
  - `public int MagSize { get; }` — x3, read; CompTurretAmmoCookOff.cs, TurretStatusOverlayDrawer.cs, TurretTargetingOverlay.cs
  - `public int CurMagCount { get; set; }` — x6, read/WRITTEN; CompTurretAmmoCookOff.cs, TurretStatusOverlayDrawer.cs, TurretTargetingOverlay.cs
  - `public bool UseAmmo { get; }` — x1, read; TurretStatusOverlayDrawer.cs
  - `public bool HasAmmo { get; }` — x1, read; TurretTargetingOverlay.cs

#### `CombatExtended.CompCharges`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: paramtype x1 — in 1 file(s): HarmonyPatches_ChargeBoost.cs
- Properties (1):
  - `public CompProperties_Charges Props { get; }` — x3, read; HarmonyPatches_ChargeBoost.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public ThingWithComps parent  (declared in ThingComp)` — x2, read; HarmonyPatches_ChargeBoost.cs

#### `CombatExtended.CompExplosiveCE`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: typearg x1 — in 1 file(s): OpenTopShield.cs

#### `CombatExtended.CompFireArc`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: localtype x3 — in 2 file(s): CompTurretPrioritizeClosest.cs, CompTurretSprayDiscipline.cs
- Methods (1):
  - `public bool WithinFireArc(LocalTargetInfo tgt)` — x3, call; CompTurretPrioritizeClosest.cs, CompTurretSprayDiscipline.cs

#### `CombatExtended.CompFireModes`

- Kind/base: class  — base chain: CompRangedGizmoGiver (CE) -> ThingComp
- Type itself named at compile time: localtype x1, typearg x1 — in 4 file(s): HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
- Properties (2):
  - `public AimMode CurrentAimMode { get; set; }` — x6, read; HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
  - `public FireMode CurrentFireMode { get; set; }` — x1, read; TurretTargetingOverlay.cs

#### `CombatExtended.CompFragments`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: localtype x1, typearg x1 — in 1 file(s): ProjectileCE_Airburst.cs
- Methods (1):
  - `public void Throw(Vector3 pos, Map map, Thing instigator, float scaleFactor = 1)` — x1, call; ProjectileCE_Airburst.cs

#### `CombatExtended.CompProperties_Charges`

- Kind/base: class  — base chain: CompProperties
- Fields / consts / enum members (1):
  - `public List<int> chargeSpeeds` — x2, read; HarmonyPatches_ChargeBoost.cs

#### `CombatExtended.CompProperties_ExplosiveCE`

- Kind/base: class  — base chain: CompProperties
- Type itself named at compile time: localtype x1, typearg x1 — in 1 file(s): HarmonyPatches_ImpactGroundDecals.cs
- Fields / consts / enum members (2):
  - `public float damageAmountBase` — x2, read; HarmonyPatches_ImpactGroundDecals.cs
  - `public float explosiveRadius` — x2, read; HarmonyPatches_ImpactGroundDecals.cs

#### `CombatExtended.CompSuppressable`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: attr:HarmonyPatch x6, nameof x3, paramtype x3, typeof x3 — in 2 file(s): HarmonyPatches_CETacticalManagerFix.cs, HarmonyPatches_SuppressionImmunity.cs
- Properties (2):
  - `public bool IsHunkering { get; }` — x1, nameof(); HarmonyPatches_CETacticalManagerFix.cs
  - `public bool CanReactToSuppression { get; }` — x1, nameof(); HarmonyPatches_SuppressionImmunity.cs
- Methods (1):
  - `public void AddSuppression(float amount, IntVec3 origin)` — x1, nameof(); HarmonyPatches_SuppressionImmunity.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public ThingWithComps parent  (declared in ThingComp)` — x5, read; HarmonyPatches_CETacticalManagerFix.cs, HarmonyPatches_SuppressionImmunity.cs

#### `CombatExtended.CompTacticalManager`

- Kind/base: class  — base chain: ThingComp
- Type itself named at compile time: attr:HarmonyPatch x2, nameof x1, paramtype x1, typeof x1 — in 1 file(s): HarmonyPatches_CETacticalManagerFix.cs
- Methods (1):
  - `public override void CompTickRare() [override]` — x1, nameof(); HarmonyPatches_CETacticalManagerFix.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public ThingWithComps parent  (declared in ThingComp)` — x3, read; HarmonyPatches_CETacticalManagerFix.cs

#### `CombatExtended.Compatibility.BlockerRegistry`

- Kind/base: class static — base chain: (none)
- Type itself named at compile time: plain x2 — in 1 file(s): HarmonyPatches_OpenTopTurret.cs
- Methods (2):
  - `public static void RegisterBeforeCollideWithCallback(Func<ProjectileCE, Thing, bool> f)` [static] — x1, call; HarmonyPatches_OpenTopTurret.cs
  - `public static void RegisterCheckForCollisionCallback(Func<ProjectileCE, IntVec3, Thing, bool> f)` [static] — x1, call; HarmonyPatches_OpenTopTurret.cs

#### `CombatExtended.Compatibility.Multiplayer`

- Kind/base: class  — base chain: (none); interfaces: IPatch
- Type itself named at compile time: plain x1 — in 1 file(s): CompAirburstFragments.cs
- Properties (1):
  - `public static bool InMultiplayer { get; }` [static] — x1, read; CompAirburstFragments.cs

#### `CombatExtended.FireMode`

- Kind/base: enum sealed — base chain: Enum -> ValueType
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public override string ToString()  (declared in Enum)` — x1, call; TurretTargetingOverlay.cs

#### `CombatExtended.GenExplosionCE`

- Kind/base: class static — base chain: (none)
- Type itself named at compile time: plain x3 — in 3 file(s): CompAirburstFragments.cs, CompTurretAmmoCookOff.cs, HarmonyPatches_DamageRadius.cs
- Methods (1):
  - `public static void DoExplosion(IntVec3 center, Map map, float radius, DamageDef damType, Thing instigator, int damAmount = -1, float armorPenetration = -1, SoundDef explosionSound = null, ThingDef weapon = null, ThingDef projectile = null, Thing intendedTarget = null, ThingDef postExplosionSpawnThingDef = null, float postExplosionSpawnChance = 0, int postExplosionSpawnThingCount = 1, GasType? postExplosionGasType = null, float? postExplosionGasRadiusOverride = null, int postExplosionGasAmount = 255, bool applyDamageToExplosionCellsNeighbors = false, ThingDef preExplosionSpawnThingDef = null, float preExplosionSpawnChance = 0, int preExplosionSpawnThingCount = 1, float chanceToStartFire = 0, bool damageFalloff = false, float? direction = null, List<Thing> ignoredThings = null, FloatRange? affectedAngle = null, bool doVisualEffects = true, float propagationSpeed = 1, float excludeRadius = 0, bool doSoundEffects = true, ThingDef postExplosionSpawnThingDefWater = null, float screenShakeFactor = 1, SimpleCurve flammabilityChanceCurve = null, List<IntVec3> overrideCells = null, ThingDef postExplosionSpawnSingleThingDef = null, ThingDef preExplosionSpawnSingleThingDef = null, float height = 0, float scaleFactor = 1, bool destroyAfterwards = false, ThingWithComps explosionParentToDestroy = null, SimpleCurve falloffCurve = null)` [static] — x3, call; CompAirburstFragments.cs, CompTurretAmmoCookOff.cs, HarmonyPatches_DamageRadius.cs

#### `CombatExtended.LightingTracker`

- Kind/base: class  — base chain: MapComponent
- Type itself named at compile time: localtype x1 — in 1 file(s): TurretLightPenaltyExtension.cs
- Methods (1):
  - `public float CombatGlowAtFor(IntVec3 source, IntVec3 target)` — x1, call; TurretLightPenaltyExtension.cs

#### `CombatExtended.NonSnapTurretExtension`

- Kind/base: class  — base chain: DefModExtension
- Type itself named at compile time: localtype x1, typearg x1 — in 4 file(s): CompTurretBarrel.cs, CompTurretPrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs, HarmonyPatches_TurretRecoil.cs
- Fields / consts / enum members (3):
  - `public float angleWeightMultiplier` — x1, read; CompTurretPrioritizeClosest.cs
  - `public float preferedAngleRange` — x2, read; CompTurretPrioritizeClosest.cs
  - `public float speed` — x4, read; CompTurretBarrel.cs, CompTurretPrioritizeClosest.cs, HarmonyPatches_TargetTracking.cs

#### `CombatExtended.ProjectileCE`

- Kind/base: class abstract — base chain: ThingWithComps -> Thing -> Entity
- Type itself named at compile time: attr:HarmonyPatch x10, baselist x1, cast x1, fieldtype x1, ispattern x5, localtype x1, nameof x7, paramtype x27, typearg x2, typeof x7 — in 12 file(s): BallisticsTelemetryOverlay.cs, CompAirburstFragments.cs, CompProjectileTracer.cs, CompScatteredSparks.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, HarmonyPatches_ProjectileTracking.cs, HarmonyPatches_TurretRecoil.cs, OpenTopShield.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
- Fields / consts / enum members (25):
  - `public float AccuracyFactor` — x3, read/WRITTEN; HarmonyPatches_TurretRecoil.cs
  - `public bool canTargetSelf` — x1, WRITTEN; CompAirburstFragments.cs
  - `public bool castShadow` — x1, WRITTEN; CompAirburstFragments.cs
  - `public DamageDef damageDefOverride` — x1, WRITTEN; CompAirburstFragments.cs
  - `public Vector2 Destination` — x1, read; TrajectoryWorkers.cs
  - `public Thing equipment` — x1, read; HarmonyPatches_TurretRecoil.cs
  - `public ThingDef equipmentDef` — x2, read; HarmonyPatches_DamageRadius.cs, HarmonyPatches_NuclearDetonation.cs
  - `public int FlightTicks` — x10, read; HarmonyPatches_ProjectileTracking.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
  - `public int fuelTicks` — x4, read/WRITTEN; TrajectoryWorkers.cs
  - `public float GravityPerWidth` — x1, read; TrajectoryWorkers.cs
  - `public float homingAcceleration` — x4, read; TrajectoryWorkers.cs
  - `public LocalTargetInfo intendedTarget` — x5, read/WRITTEN; TrajectoryWorkers.cs
  - `public float intendedTargetHeight` — x2, read; TrajectoryWorkers.cs
  - `public bool landed` — x6, read/WRITTEN; HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, OpenTopShield.cs, ProjectileCE_Airburst.cs
  - `public Vector3 LastPos` — x3, read; OpenTopShield.cs, ProjectileCE_Airburst.cs
  - `public Thing launcher` — x13, read; CompAirburstFragments.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_NuclearDetonation.cs, OpenTopShield.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
  - `public bool logMisses` — x1, WRITTEN; CompAirburstFragments.cs
  - `public float minCollisionDistance` — x1, WRITTEN; CompAirburstFragments.cs
  - `public Vector2 origin` — x1, read; TrajectoryWorkers.cs
  - `public float shotAngle` — x3, read; HarmonyPatches_ProjectileTracking.cs, TrajectoryWorkers.cs
  - `public float shotHeight` — x1, read; TrajectoryWorkers.cs
  - `public float shotRotation` — x4, read; CompScatteredSparks.cs, HarmonyPatches_ProjectileTracking.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
  - `public float shotSpeed` — x5, read/WRITTEN; TrajectoryWorkers.cs
  - `public float startingTicksToImpact` — x1, read; TrajectoryWorkers.cs
  - `public Vector3 velocity` — x24, read/WRITTEN; CompProjectileTracer.cs, HarmonyPatches_ProjectileTracking.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
- Properties (13):
  - `public override Vector3 DrawPos { get; } [override]` — x1, read; ProjectileCE_Airburst.cs
  - `public virtual float PenetrationAmount { get; } [virtual]` — x2, read; CompAirburstFragments.cs
  - `public virtual Vector3 ExactPosition { get; set; } [virtual]` — x24, read/WRITTEN; CompAirburstFragments.cs, CompScatteredSparks.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, HarmonyPatches_ProjectileTracking.cs, OpenTopShield.cs, ProjectileCE_Airburst.cs, TrajectoryWorkers.cs
  - `public virtual float DamageAmount { get; set; } [virtual]` — x5, read/WRITTEN; CompAirburstFragments.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs
  - `public virtual Quaternion DrawRotation { get; } [virtual]` — x2, read; HarmonyPatches_ProjectileTracking.cs
  - `public virtual DamageInfo DamageInfo { get; } [virtual]` — x1, read; OpenTopShield.cs
  - `public DamageDef DamageDef { get; }` — x4, read; CompAirburstFragments.cs, HarmonyPatches_DamageRadius.cs
  - `public float RemainingSpeedPct { get; }` — x1, read; CompAirburstFragments.cs
  - `public float RemainingKineticEnergyPct { get; }` — x1, read; CompAirburstFragments.cs
  - `public Ray ShotLine { get; }` — x5, read; OpenTopShield.cs
  - `public Thing intendedTargetThing { get; }` — x4, read; ProjectileCE_Airburst.cs
  - `public ProjectilePropertiesCE Props { get; }` — x8, read; TrajectoryWorkers.cs
  - `public BaseTrajectoryWorker TrajectoryWorker { get; }` — x3, read; TrajectoryWorkers.cs
- Methods (3):
  - `public override void ExposeData() [override]` — x1, call; CompAirburstFragments.cs
  - `public virtual void Impact(Thing hitThing) [virtual]` — x9, call/nameof(); CompAirburstFragments.cs, CompScatteredSparks.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, OpenTopShield.cs
  - `public virtual void Launch(Thing launcher, Vector2 origin, float shotAngle, float shotRotation, float shotHeight = 0, float shotSpeed = -1, Thing equipment = null, float distance = -1) [virtual]` — x3, call/nameof(); BallisticsTelemetryOverlay.cs, CompAirburstFragments.cs, HarmonyPatches_TurretRecoil.cs
- Overridden by AMC subclasses (3):
  - `public override float PenetrationAmount { get; }`  (CompAirburstFragments.cs:76; overrides public virtual float PenetrationAmount { get; }; root ProjectileCE[CombatExtended] virtual)
  - `public override void ExposeData()`  (CompAirburstFragments.cs:93; overrides public override void ExposeData(); root Thing[Assembly-CSharp] virtual)
  - `public override void Impact(Thing hitThing)`  (CompAirburstFragments.cs:102; overrides public virtual void Impact(Thing hitThing); root ProjectileCE[CombatExtended] virtual)
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public IntVec3 Position { get; set; }  (declared in Thing)` — x1, read; HarmonyPatches_NuclearDetonation.cs
  - `public Map Map { get; }  (declared in Thing)` — x13, read; BallisticsTelemetryOverlay.cs, CompAirburstFragments.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, OpenTopShield.cs, TrajectoryWorkers.cs
  - `public T GetComp<T>()  (declared in ThingWithComps)` — x2, call; CompAirburstFragments.cs, CompScatteredSparks.cs
  - `public ThingDef def  (declared in Thing)` — x17, read; CompAirburstFragments.cs, HarmonyPatches_DamageRadius.cs, HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, OpenTopShield.cs
  - `public int thingIDNumber  (declared in Thing)` — x3, read; CompAirburstFragments.cs
  - `public string ThingID { get; set; }  (declared in Thing)` — x1, read; CompAirburstFragments.cs

#### `CombatExtended.ProjectileCE_Explosive`

- Kind/base: class  — base chain: ProjectileCE (CE) -> ThingWithComps -> Thing -> Entity
- Type itself named at compile time: baselist x1, ispattern x2 — in 3 file(s): HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs, ProjectileCE_Airburst.cs
- Fields / consts / enum members (1):
  - `public int ticksToDetonation` — x2, read; HarmonyPatches_ImpactGroundDecals.cs, HarmonyPatches_NuclearDetonation.cs
- Methods (3):
  - `public override void ExposeData() [override]` — x1, call; ProjectileCE_Airburst.cs
  - `public override void Impact(Thing hitThing) [override]` — x1, call; ProjectileCE_Airburst.cs
  - `public override void Tick() [override]` — x1, call; ProjectileCE_Airburst.cs
- Overridden by AMC subclasses (3):
  - `public override void ExposeData()`  (ProjectileCE_Airburst.cs:29; overrides public override void ExposeData(); root Thing[Assembly-CSharp] virtual)
  - `public override void Tick()`  (ProjectileCE_Airburst.cs:35; overrides public override void Tick(); root Entity[Assembly-CSharp] virtual)
  - `public override void Impact(Thing hitThing)`  (ProjectileCE_Airburst.cs:115; overrides public override void Impact(Thing hitThing); root ProjectileCE[CombatExtended] virtual)
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public IntVec3 Position { get; set; }  (declared in Thing)` — x2, read; ProjectileCE_Airburst.cs
  - `public Map Map { get; }  (declared in Thing)` — x7, read; ProjectileCE_Airburst.cs
  - `public override void Destroy(DestroyMode mode = Vanish)  (declared in ThingWithComps)` — x2, call; ProjectileCE_Airburst.cs
  - `public override void PostMake()  (declared in ThingWithComps)` — x1, call; ProjectileCE_Airburst.cs

#### `CombatExtended.ProjectilePropertiesCE`

- Kind/base: class  — base chain: ProjectileProperties
- Type itself named at compile time: baselist x1, localtype x3, paramtype x1 — in 4 file(s): BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs, ProjectilePropertiesCE.cs, TrajectoryWorkers.cs
- Fields / consts / enum members (1):
  - `public float speedGain` — x2, read; TrajectoryWorkers.cs
- Properties (2):
  - `public BaseTrajectoryWorker TrajectoryWorker { get; }` — x5, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public float GravityPerWidth { get; }` — x1, read; BallisticsTelemetryOverlay.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public float speed  (declared in ProjectileProperties)` — x1, read; HarmonyPatches_TargetTracking.cs

#### `CombatExtended.RecoilPattern`

- Kind/base: enum sealed — base chain: Enum -> ValueType
- Type itself named at compile time: plain x1 — in 1 file(s): HarmonyPatches_TurretRecoil.cs
- Fields / consts / enum members (1):
  - `Mounted = const 2` [static] — x1, read; HarmonyPatches_TurretRecoil.cs

#### `CombatExtended.ShiftVecReport`

- Kind/base: class  — base chain: (none)
- Type itself named at compile time: attr:HarmonyPatch x1, paramtype x4, typeof x2 — in 3 file(s): BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs, TurretLightPenaltyExtension.cs
- Fields / consts / enum members (10):
  - `public float aimingAccuracy` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float circularMissRadius` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float indirectFireShift` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float lightingShift` — x2, read/WRITTEN; BallisticsTelemetryOverlay.cs, TurretLightPenaltyExtension.cs
  - `public float shotDist` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float sightsEfficiency` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float smokeDensity` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float spreadDegrees` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float swayDegrees` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float weatherShift` — x1, read; BallisticsTelemetryOverlay.cs
- Properties (3):
  - `public float distShift { get; }` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float visibilityShift { get; }` — x1, read; BallisticsTelemetryOverlay.cs
  - `public float leadShift { get; }` — x1, read; BallisticsTelemetryOverlay.cs
- Methods (1):
  - `public float GetRandDist()` — x1, call; HarmonyPatches_TargetTracking.cs

#### `CombatExtended.Utilities.GenClosest`

- Kind/base: class static — base chain: (none)
- Methods (1):
  - `public static IEnumerable<Pawn> PawnsInRange(this IntVec3 cell, Map map, float range)` [static] — x1, call; ProjectileCE_Airburst.cs

#### `CombatExtended.VerbPropertiesCE`

- Kind/base: class  — base chain: VerbProperties
- Fields / consts / enum members (1):
  - `public RecoilPattern recoilPattern` — x1, read; HarmonyPatches_TurretRecoil.cs

#### `CombatExtended.Verb_LaunchProjectileCE`

- Kind/base: class  — base chain: Verb
- Type itself named at compile time: AsExpression x4, attr:HarmonyPatch x11, cast x3, fieldtype x29, ispattern x1, localtype x4, nameof x10, paramtype x33, typearg x61, typeof x23 — in 11 file(s): BallisticsTelemetryOverlay.cs, HarmonyPatches.cs, HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_RotationClamping.cs, HarmonyPatches_SprayDiscipline.cs, HarmonyPatches_TargetTracking.cs, HarmonyPatches_TurretRecoil.cs, TurretLightPenaltyExtension.cs, TurretTargetingOverlay.cs
- Properties (8):
  - `public override int ShotsPerBurst { get; } [override]` — x8, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_BurstTelemetry.cs, TurretTargetingOverlay.cs
  - `public virtual float ShotHeight { get; } [virtual]` — x2, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public virtual ThingDef Projectile { get; } [virtual]` — x2, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public virtual CompFireModes CompFireModes { get; } [virtual]` — x4, read; HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
  - `public ProjectilePropertiesCE projectilePropsCE { get; }` — x3, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public float ShootingAccuracy { get; }` — x2, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TurretRecoil.cs
  - `public VerbPropertiesCE VerbPropsCE { get; }` — x2, read; HarmonyPatches_TurretRecoil.cs
  - `public float RecoilAmount { get; }` — x1, read; HarmonyPatches_TurretRecoil.cs
- Methods (5):
  - `public void GetSwayVec(ref float rotation, ref float angle)` — x1, nameof(); BallisticsTelemetryOverlay.cs
  - `public void ShiftTarget(ShiftVecReport report, bool calculateMechanicalOnly = false, bool isInstant = false)` — x2, nameof(); BallisticsTelemetryOverlay.cs, HarmonyPatches_TargetTracking.cs
  - `public virtual ShiftVecReport ShiftVecReportFor(LocalTargetInfo target) [virtual]` — x1, nameof(); TurretLightPenaltyExtension.cs
  - `public override bool TryCastShot() [override]` — x5, nameof(); HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
  - `public override void WarmupComplete() [override]` — x1, nameof(); TurretTargetingOverlay.cs
- Vanilla/base members reached through a receiver of this CE type (stand-in gets these for free if it keeps the same vanilla base):
  - `public LocalTargetInfo CurrentTarget { get; }  (declared in Verb)` — x40, read; HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, TurretTargetingOverlay.cs
  - `public Thing caster  (declared in Verb)` — x41, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_BurstTelemetry.cs, HarmonyPatches_PreserveAmmo.cs, HarmonyPatches_PrioritizeClosest.cs, HarmonyPatches_SprayDiscipline.cs, HarmonyPatches_TargetTracking.cs, HarmonyPatches_TurretRecoil.cs, TurretLightPenaltyExtension.cs, TurretTargetingOverlay.cs
  - `public ThingWithComps EquipmentSource { get; }  (declared in Verb)` — x4, read; BallisticsTelemetryOverlay.cs, HarmonyPatches_TurretRecoil.cs, TurretLightPenaltyExtension.cs
  - `public VerbProperties verbProps  (declared in Verb)` — x5, read; TurretTargetingOverlay.cs
  - `public virtual bool CanHitTarget(LocalTargetInfo targ)  (declared in Verb)` — x1, call; TurretTargetingOverlay.cs


Notes on 2.1:

- `CE_ThingDefOf.Fragment_Large` and `CE_ThingDefOf.Mote_BigExplode` are the only `DefOf` members used. No `CE_StatDefOf`, `CE_JobDefOf`, `CE_DamageDefOf` etc. is used anywhere, and no CE `StatDef` is read.
- CE defs named by string: `Fleck_SparkThrownFast` (FleckDef, `DefDatabase<FleckDef>.GetNamed(..., false)` in `CompScatteredSparks.cs:92`), and the defName comparison `== "Fragment_Small"` (`CompAirburstFragments.cs:440`). Every other `GetNamed`/`Named` string is an AMC def (`AMC_*`, `Mote_AMC_MuzzleSmoke`, `Airburst_Fragment*`) or vanilla (`Explosion_Bomb`).
- Extension methods (static class in brackets): `GetExplosionArmorPenetration(this ProjectileProperties)` [`AmmoUtility`], `GetLightingTracker(this Map)` [`CE_Utility`], `PawnsInRange(this IntVec3, Map, float)` [`Utilities.GenClosest`]. Plain statics: `CE_Utility.GetBoundsFor(Thing)`, `CE_Utility.GetCollisionBodyFactors(Pawn)`, `CE_Utility.MaxProjectileRange(float, float, float, float)`, `GenExplosionCE.DoExplosion(...)` (42 parameters, called with named arguments), `BlockerRegistry.Register*Callback`, `Compatibility.Multiplayer.InMultiplayer`.
- `GenExplosionCE.DoExplosion` named arguments actually passed: `center, map, radius, damType, instigator, damAmount, armorPenetration, explosionSound, weapon, projectile, intendedTarget, postExplosionSpawnThingDef, postExplosionSpawnChance, postExplosionSpawnThingCount, postExplosionGasType, applyDamageToExplosionCellsNeighbors, preExplosionSpawnThingDef, preExplosionSpawnChance, preExplosionSpawnThingCount, chanceToStartFire, damageFalloff, doVisualEffects, doSoundEffects, height` (from `HarmonyPatches_DamageRadius.cs`; the other two call sites, `CompAirburstFragments.cs` and `CompTurretAmmoCookOff.cs:210`, were not expanded here).
- No CE events, nested types, indexers or operators are used. Delegates passed to CE: `Func<ProjectileCE, IntVec3, Thing, bool>` and `Func<ProjectileCE, Thing, bool>`.
- `AbsolutelyMoreCannons.ProjectilePropertiesCE` has the same simple name as the CE class it derives from. Inside namespace `AbsolutelyMoreCannons` the bare name `ProjectilePropertiesCE` therefore always means AMC's class; the CE class is written fully qualified in 2 places and otherwise reached through `var`.

### 2.2 CE members reached only by string (not visible to the compiler)

Accessibility from the decompile of this CE build. "missing" = the name does not exist on that type in this build, so the lookup returns null today.

| CE type | Kind | Member | CE declaration | Where / how | Use |
|---|---|---|---|---|---|
| Verb_LaunchProjectileCE | field | numShotsFired | protected int | `AccessTools.FieldRefAccess` in BallisticsTelemetryOverlay, HarmonyPatches_BurstTelemetry (x2), HarmonyPatches_RotationClamping, HarmonyPatches_TargetTracking, HarmonyPatches_TurretRecoil, TurretTargetingOverlay (x2) | read |
| Verb_LaunchProjectileCE | field | shotAngle | protected float | FieldRefAccess: BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking; `GetField` by name: HarmonyPatches_RotationClamping (156, 260), HarmonyPatches.cs (1227) | read + WRITTEN |
| Verb_LaunchProjectileCE | field | shotRotation | protected float | FieldRefAccess: BallisticsTelemetryOverlay, TurretTargetingOverlay; `GetField`: HarmonyPatches_RotationClamping (116), HarmonyPatches.cs (1235) | read + WRITTEN (clamping) |
| Verb_LaunchProjectileCE | field | lastShotAngle | protected float | FieldRefAccess: BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking; `GetField`: HarmonyPatches_RotationClamping (157, 273) | read + WRITTEN |
| Verb_LaunchProjectileCE | field | lastShotRotation | protected float | FieldRefAccess: BallisticsTelemetryOverlay; `GetField`: HarmonyPatches_RotationClamping (117), HarmonyPatches.cs (1256) | read |
| Verb_LaunchProjectileCE | field | rotationDegrees | private float | FieldRefAccess: BallisticsTelemetryOverlay; `GetField`: HarmonyPatches_RotationClamping (118), HarmonyPatches.cs (1250) | read |
| Verb_LaunchProjectileCE | field | angleRadians | private float | FieldRefAccess: BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking; `GetField`: HarmonyPatches_RotationClamping (158, 265) | read + WRITTEN |
| Verb_LaunchProjectileCE | field | estimatedTargDist | private float | FieldRefAccess: BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking | read + WRITTEN |
| Verb_LaunchProjectileCE | field | sourceLoc | protected Vector2 | FieldRefAccess: BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking | read |
| Verb_LaunchProjectileCE | field | newTargetLoc | protected Vector2 | FieldRefAccess: HarmonyPatches_TargetTracking; `GetField`: HarmonyPatches.cs (1262) | read |
| Verb_LaunchProjectileCE | field | distance | protected float | FieldRefAccess: HarmonyPatches_TargetTracking | WRITTEN |
| Verb_LaunchProjectileCE | field | lastRecoilDeg | protected float | FieldRefAccess: HarmonyPatches_TurretRecoil | WRITTEN (`+=` at line 363) |
| Verb_LaunchProjectileCE | field | didRetarget | private bool | FieldRefAccess: TurretTargetingOverlay | read |
| Verb_LaunchProjectileCE | field | shotSpeed | private float | `GetField`: HarmonyPatches.cs (1219) | read (logging) |
| Verb_LaunchProjectileCE | field | multiBarrelIndex | protected int | `AccessTools.Field(instance type)`: HarmonyPatches.cs (1917) | read |
| Verb_LaunchProjectileCE | property | ShotSpeed | protected float { get; } | `AccessTools.PropertyGetter`: BallisticsTelemetryOverlay (101), HarmonyPatches_TargetTracking (337); `AccessTools.Property`: HarmonyPatches.cs (1311) | read |
| Verb_LaunchProjectileCE | property | LockRotationAndAngle | protected virtual bool { get; } | patched and read via `PropertyGetter`: HarmonyPatches_TargetTracking (275, 344) | read + patched |
| Verb_LaunchProjectileCE | method | GetRecoilVec(ref float rotation, ref float angle) | private void | patched in BallisticsTelemetryOverlay, HarmonyPatches_AccuracyControl, HarmonyPatches_TurretRecoil | patched (one prefix replaces it) |
| Verb_LaunchProjectileCE | method | Retarget() | protected bool | invoked by reflection in HarmonyPatches_PreserveAmmo (17); patched in HarmonyPatches_TargetTracking | called + patched |
| Verb_LaunchProjectileCE | method | ShotRotation(Vector3 source, Vector3 targetPos) | protected virtual float | patched in HarmonyPatches_TargetTracking | patched |
| Verb_LaunchProjectileCE | method | IncrementBarrelCount() | protected Vector2 | patched in HarmonyPatches.cs | patched |
| Verb_LaunchProjectileCE | method | CanHitCellFromCellIgnoringRange(Vector3 shotSource, IntVec3 targetLoc, Thing targetThing = null) | protected virtual bool | patched in HarmonyPatches.cs | patched |
| Verb_LaunchProjectileCE | method | CanHitTargetFrom(IntVec3 root, LocalTargetInfo targ)  and  CanHitTargetFrom(IntVec3 root, LocalTargetInfo targ, out string report) | public override / public virtual bool | patched in HarmonyPatches_TurretViewTransfer (selected by parameter name `root`) | patched |
| Verb_LaunchProjectileCE | method | CanHitTarget(LocalTargetInfo targ, out string report) | public bool | patched in HarmonyPatches.cs (found by walking up from Verb_ShootCE) | patched |
| Verb_LaunchProjectileCE | method | ShiftTarget(ShiftVecReport report, Vector3 v, out float targetHeight, bool calculateMechanicalOnly = false, bool isInstant = false) | public virtual void | patched in BallisticsTelemetryOverlay, HarmonyPatches_TargetTracking, HarmonyPatches.cs (the `nameof` in 2.1 binds to the 3-parameter overload; the 5-parameter one is the patch target) | patched |
| Verb_LaunchProjectileCE | method | ShiftVecReportFor(LocalTargetInfo target, IntVec3 targetCell) | public virtual ShiftVecReport | patched in TurretLightPenaltyExtension.cs (the `nameof` in 2.1 binds to the 1-parameter overload) | patched |
| Verb_LaunchProjectileCE | method | Reset() | public override void | patched in HarmonyPatches.cs | patched |
| Verb_LaunchProjectileCE | method | TryStartCastOn(LocalTargetInfo castTarg, LocalTargetInfo destTarg, bool, bool, bool, bool) | public override bool | patched in HarmonyPatches.cs | patched |
| Verb_ShootCE | type | `CombatExtended.Verb_ShootCE` | public class : Verb_LaunchProjectileCE | `AccessTools.TypeByName` in HarmonyPatches.cs (275, 447, 1757) |  |
| Verb_ShootCE | method | ShotsPerBurstFor(FireMode mode) | public virtual int | patched in HarmonyPatches.cs | patched |
| Verb_ShootCE | property | ShotHeight (override, declared) | public override float { get; } | patched in HarmonyPatches.cs | patched |
| Building_TurretGunCE | method | DrawAt(Vector3 drawLoc, bool flip = false) | public override void | patched in HarmonyPatches.cs | patched |
| Building_TurretGunCE | method | TargSearcher() | private IAttackTargetSearcher | patched in HarmonyPatches_TurretViewTransfer | patched |
| Building_TurretGunCE | method | IsValidTarget(Thing t) | private bool | patched in HarmonyPatches_SprayDiscipline | patched |
| Building_TurretGunCE | field | holdFire | protected bool | `AccessTools.Field`: CompTurretBarrel (1917), TurretTargetingOverlay (199) | read |
| Building_TurretGunCE | field | burstCooldownTicksLeft | public int | `AccessTools.Field`: TurretTargetingOverlay (197); `GetField` by name: CompTurretModeSwap (485, 503) | read + WRITTEN (mode swap) |
| Building_TurretGunCE | field | burstWarmupTicksLeft | public int (also bound at compile time) | by string in CompTurretBarrel (1913), TurretTargetingOverlay (196), HarmonyPatches_AccuracyControl (209), CompTurretModeSwap (73) | read + WRITTEN |
| Building_TurretGunCE | field | currentTargetInt | public LocalTargetInfo (also bound at compile time) | `HarmonyPatches.GetCurrentTargetField(type)` tries `currentTargetInt`, then `currentTarget`, then `targetInt`; used by HarmonyPatches_PreserveAmmo, HarmonyPatches_SprayDiscipline, TurretTargetingOverlay, and HarmonyPatches.cs:606 (CIWS fallback) | WRITTEN |
| Building_TurretGunCE | field | top | public RimWorld.TurretTop (also bound at compile time) | `GetField("top")` on the runtime type in CompTestLine, CompTurretSmoker, CompDelayedRotation, CompTurretBarrel, CompTurretModeSwap, HarmonyPatches.cs, HarmonyPatches_RotationClamping; then `CurRotation` / `curRotationInt` on it (vanilla `TurretTop`) | read + WRITTEN (rotation) |
| Building_TurretGunCE | field | NonSnapTurretRot | public float (also bound at compile time) | `GetField` by name in CompTurretSmoker (602), CompTurretModeSwap (197, 373) | read + WRITTEN |
| Building_TurretGunCE | property | Gun | public Thing { get; } (also bound at compile time) | `GetProperty("Gun")` in CompTurretModeSwap (352) | read |
| Building_TurretGunCE | property | CurrentTarget | public override (also bound at compile time) | `GetProperty` by name in HarmonyPatches_ProjectileTracking (244), CompTurretBarrel (1966) | read |
| Verb_LaunchProjectileCE | field | shotHeight | **missing** (CE has the property `ShotHeight` only) | `GetField` by name in HarmonyPatches.cs (1199), fallback after `GetProperty("ShotHeight")` | unused fallback |
| Building_TurretGunCE | field | resetTargetTicks | **missing** | `AccessTools.Field(typeof(Building_TurretGunCE), ...)` in TurretTargetingOverlay (198) | null today |
| Building_TurretGunCE | property | IsOperational, CanSetTarget | **missing** on the CE turret classes | looked up by walking the base chain in HarmonyPatches.cs `PatchTurretFCSOperability` | no CE patch results |
| Building_Turret_MultiVerbs | type | `CombatExtended.Building_Turret_MultiVerbs` | public class : Building_TurretGunCE | `AccessTools.TypeByName` in HarmonyPatches.cs (403) |  |
| Building_Turret_MultiVerbs | method | TryFindNewTarget() | public override LocalTargetInfo | patched in HarmonyPatches.cs | patched |
| ProjectileCE | method | Tick() | public override void | patched in HarmonyPatches_ProjectileTracking | patched |
| ProjectileCE | field | _drawRotation | private Quaternion? | `AccessTools.FieldRefAccess<ProjectileCE, Quaternion?>` in TrajectoryWorkers.cs (266) | WRITTEN (lines 291, 318) for guided projectiles |
| ProjectileCE | property | ExactRotation | public virtual Quaternion { get; } | `GetProperty` by name in CompProjectileTracer (136) | read |
| ProjectileCE | field/property | velocity, shotAngle, shotRotation, FlightTicks, ExactPosition, DrawRotation | public (all also bound at compile time) | `GetField`/`GetProperty` by name in HarmonyPatches_ProjectileTracking (362-382, 472, 484), CompProjectileTracer (118, 135), HarmonyPatches.cs (2052). `GetField("ExactPosition")` at 362 finds nothing because it is a property | read; `ExactPosition` WRITTEN by reflection at HarmonyPatches.cs:2056 |
| ProjectileCE | field | exactRotation | **missing** | `GetField` by name in CompProjectileTracer (150) | null today |
| CompAmmoUser | type | `CombatExtended.CompAmmoUser, CombatExtended` (assembly-qualified) / `FullName == "CombatExtended.CompAmmoUser"` / `GetType().Name == "CompAmmoUser"` | public class : CompRangedGizmoGiver : ThingComp | CompTurretModeSwap (521, 561); HarmonyPatches.cs (503); HarmonyPatches.cs (651, 759) |  |
| CompAmmoUser | field | currentAmmoInt | protected AmmoDef | `GetField(NonPublic)` in CompTurretModeSwap (534) | read |
| CompAmmoUser | property | SelectedAmmo | public virtual AmmoDef { get; set; } | `GetProperty` in CompTurretModeSwap (568) | WRITTEN |
| CompAmmoUser | property | CurMagCount, CurrentAmmo, MagSize, HasAmmo, UseAmmo | public (all also bound at compile time) | `GetProperty` by name in CompTurretModeSwap (527, 567-570), HarmonyPatches.cs (506-508, 653-658, 761-771) | read; `CurMagCount` and `CurrentAmmo` WRITTEN by mode swap |
| CompAmmoUser | property | IsReloading | **missing** (CE keeps `isReloading` on `Building_TurretGunCE`) | `AccessTools.PropertyGetter` in HarmonyPatches.cs (507), TurretTargetingOverlay (209) | null today |
| CompSuppressable | type | `CombatExtended.CompSuppressable` | public class : ThingComp | `TypeByName` in HarmonyPatches_EnclosedTurret (203); members `CanReactToSuppression`, `AddSuppression` are also bound at compile time elsewhere |  |
| CompCharges | method | GetChargeBracket(float range, float shotHeight, float gravityPerWidth, out Vector2 bracket) | public bool | patched in HarmonyPatches_ChargeBoost | patched |
| CollisionVertical | method | CalculateHeightRange(Thing thing, out FloatRange heightRange, out float shotHeight) | private static void | patched in HarmonyPatches.cs and HarmonyPatches_OpenTopTurret.cs | patched (both postfixes rewrite `shotHeight`) |
| ShiftVecReport | field | spreadDegrees, swayDegrees | public float (also bound at compile time) | `AccessTools.Field(__result.GetType(), ...)` in HarmonyPatches_AccuracyControl (295-296) | read + WRITTEN |
| (nonexistent) TurretTop | type | `CombatExtended.TurretTop` | **missing** | `TypeByName` in HarmonyPatches.cs (845) | dead branch |

Other by-name checks that key on a CE type's *name* rather than the type: `CompTurretBarrel.IsCETurret` (`turret.GetType().Name` contains `"CE"` or `"CombatExtended"`, line 240); `__instance.GetType().Name.Contains("CIWS")` (`HarmonyPatches.cs:536`); `verb.verbClass.Name.Contains("Mortar")` (`HarmonyPatches.cs:247`). Vanilla members read by string on verbs/turrets (not CE, listed so they are not mistaken for it): `Verb.caster`, `Caster`, `CasterPawn`, `CurrentTarget`, `currentTarget`, `burstShotsLeft`, `ticksToNextBurstShot`, `EquipmentSource` (requested with `GetField`, which cannot find a property), `Building_Turret.forcedTarget`, `Building_TurretGun.{burstWarmupTicksLeft, burstCooldownTicksLeft, resetTargetTicks, holdFire}`, `TurretTop.{curRotationInt, CurRotation}`.

### 2.3 Harmony parameter-name contract

Harmony injects original arguments into a patch by **parameter name**. If a stand-in method is to accept the existing patch methods unchanged, its parameter names must match what the patches ask for:

| CE method | Parameter names the AMC patches bind |
|---|---|
| `ProjectileCE.Impact` | `hitThing` |
| `ProjectileCE.Launch` (8 args) | `launcher`, `origin`, `shotAngle`, `shotRotation`, `shotHeight`, `shotSpeed`, `equipment`, `distance` |
| `Verb_LaunchProjectileCE.ShiftTarget` (5 args) | `report`, `v`, `targetHeight`, `calculateMechanicalOnly` |
| `Verb_LaunchProjectileCE.GetSwayVec` / `GetRecoilVec` | `rotation`, `angle` (as `ref float` in the replacing/modifying patches) |
| `Verb_LaunchProjectileCE.ShiftVecReportFor` (2 args) | `targetCell` |
| `Verb_LaunchProjectileCE.ShotRotation` (2 args) | `source`, `targetPos` |
| `Verb_LaunchProjectileCE.CanHitCellFromCellIgnoringRange` | `shotSource` (as `ref Vector3`) |
| `Verb_LaunchProjectileCE.CanHitTargetFrom` | `root` (as `ref IntVec3`; also used to pick the overloads) |
| `Verb_LaunchProjectileCE.CanHitTarget` | `targ` |
| `Building_TurretGunCE.IsValidTarget` | `t` |
| `CompSuppressable.AddSuppression` | `amount`, `origin` |
| `CompCharges.GetChargeBracket` | `range`, `shotHeight`, `gravityPerWidth`, `bracket` |
| `CollisionVertical.CalculateHeightRange` | `thing`, `heightRange`, `shotHeight` |

## 3. Harmony patches on non-CE targets (shareable as they are)

| File | Target | Patch | Purpose |
|---|---|---|---|
| `HarmonyPatches.cs` | `Verse.Verb.TryCastNextBurstShot` | postfix | RPM override: rewrites `ticksToNextBurstShot` (private field by string) |
| `HarmonyPatches.cs` | `Verse.Verb.TryCastNextBurstShot` | prefix + postfix, only when the MuzzleFlash mod is loaded | mark/clear "turret burst in progress" for the MuzzleFlash gate |
| `HarmonyPatches.cs` | `RimWorld.Building_TurretGun` `CanSetTarget` getter | postfix | FCS operability |
| `HarmonyPatches.cs` | `RimWorld.Building_TurretGun`: `Active` getter, `IsOperational` getter, `CanSetTarget` getter, `TryFindNewTarget`, `Tick` (whichever are declared, walking up the base chain) | postfix | FCS operability, CIWS fallback, diagnostics (same loop as the CE turret types) |
| `HarmonyPatches.cs` | `Verse.GenDraw.DrawRadiusRing(IntVec3, float)` | prefix (can skip) | draw range rings larger than vanilla supports |
| `HarmonyPatches.cs` | `RimWorld.PlaceWorker_ShowTurretRadius.AllowsPlacing` | prefix (can skip) | null-map guard and large radius during placement |
| `HarmonyPatches.cs` | `RimWorld.MapInterface.MapInterfaceOnGUI_BeforeMainTabs` | postfix | draw Ammo Fabricator bubbles |
| `HarmonyPatches.cs` | `MuzzleFlash.MuzzleFlashUtility.SpawnMuzzleFlash` (third-party mod, by string) | prefix (can skip) | suppress/redirect third-party muzzle flash for AMC turrets |
| `HarmonyPatches_AccuracyControl.cs` | `RimWorld.Building_TurretGun.Tick` | postfix | warmup scaling |
| `HarmonyPatches_AccuracyControl.cs` | `Verse.Verb.CanHitTargetFrom(IntVec3, LocalTargetInfo)` | postfix | range extension |
| `HarmonyPatches_EnclosedTurret.cs` | `Verse.Pawn.DrawAt`, `Verse.Pawn.DynamicDrawPhaseAt`, `Verse.PawnRenderer.RenderPawnAt`, `Verse.PawnRenderer.DynamicDrawPhaseAt`, `Verse.PawnRenderTree.Draw` | prefix (can skip) | hide the operator's graphics |
| `HarmonyPatches_EnclosedTurret.cs` | `Verse.Pawn.DrawPos` getter (declared, else `Thing.DrawPos`) | prefix | re-centre operator on the turret |
| `HarmonyPatches_EnclosedTurret.cs` | `Verse.Pawn.PreApplyDamage` | prefix | operator damage protection |
| `HarmonyPatches_EnclosedTurret.cs` | `RimWorld.FireUtility.TryAttachFire` | prefix | operator cannot be set on fire |
| `HarmonyPatches_EnclosedTurret.cs` | `Verse.Pawn.AmbientTemperature` getter (declared, else `Thing`) | prefix | temperature protection |
| `HarmonyPatches_EnclosedTurret.cs` | `HediffGiver_Hypothermia.OnIntervalPassed`, `HediffGiver_Heatstroke.OnIntervalPassed` (type tried in `RimWorld.` then `Verse.`) | prefix | temperature protection |
| `HarmonyPatches_OpenTopTurret.cs` | `Verse.Pawn_DrawTracker.DrawPos` getter | prefix | seat position |
| `HarmonyPatches_OpenTopTurret.cs` | `Verse.Pawn_RotationTracker.UpdateRotation`, `ProcessPostTickVisuals` | postfix | seated gunner faces the barrel |
| `HarmonyPatches_OpenTopTurret.cs` | `Verse.Pawn_RotationTracker.FaceTarget`, `Face`, `FaceCell` | prefix (can skip) | block the job's own facing |
| `HarmonyPatches_OpenTopTurret.cs` | `Verse.DamageWorker` and **every non-abstract subclass** that declares `ExplosionDamageThing` / `ExplosionAffectCell` | prefix + finalizer / postfix | blast judged at the seat cell. The subclass sweep also catches DamageWorkers from CE and other mods when they are loaded (no CE name is written) |
| `HarmonyPatches_ProjectileTracking.cs` | `Verse.ThingWithComps.Destroy(DestroyMode)` | prefix | stop tracking (debug log); runs for every ThingWithComps destroyed |
| `HarmonyPatches_TurretViewTransfer.cs` | `RimWorld.Building_TurretGun.TargSearcher` | postfix | target search origin |
| `HarmonyPatches_TurretViewTransfer.cs` | `Verse.GenSight.LineOfSight` overloads with a `skipFirstCell` parameter | prefix (can skip) | ignore the turret's own cells |
| `HarmonyPatches_TurretViewTransfer.cs` | `Verse.Verb.CanHitTargetFrom` overloads with a `root` parameter | prefix | line-of-sight root |
| `CompScatteredSparks.cs` | `Verse.Projectile.Impact` (attribute, string) | postfix | sparks for vanilla projectiles |
| `TurretTargetingOverlay.cs` | `Verse.Pawn.Kill` | postfix | debug HUD kill record |
| `DevAgentBridge.cs` | `Verse.Root.Update`, `Verse.Root.OnGUI` | postfix | run queued dev-bridge work on the main thread |

Caveat: several of these live in files that also contain CE patches (`HarmonyPatches.cs`, `HarmonyPatches_AccuracyControl.cs`, `HarmonyPatches_EnclosedTurret.cs`, `HarmonyPatches_OpenTopTurret.cs`, `HarmonyPatches_ProjectileTracking.cs`, `HarmonyPatches_TurretViewTransfer.cs`, `CompScatteredSparks.cs`, `TurretTargetingOverlay.cs`). The vanilla patches are shareable; the files are not cleanly separable today.

## 4. AMC types named by XML

Namespaces that exist: `AbsolutelyMoreCannons` (all 96 payload files) and `AbsolutelyMoreCannons.Loader` (the separate `AMC.Loader` project). No AMC type from the loader is named by XML.

Parsed 108 live XML files. 43 AMC types are referenced, 612 references in total. `Patches/Muzzle Flash.xml` and `Patches/SaveOurShip2.xml` reference no AMC type (they use vanilla `PatchOperation*` classes only).

"Named in" is a whole-word text search of the other 95 source files for the type name (it can include a comment mention); it shows which code consumes each XML-configured class.

| AMC type | XML refs | How | Declared in | Category of that file | Comp class it creates (file, category) | Named in (other files, category) |
|---|---:|---|---|---|---|---|
| `CompProperties_TurretSmoker` | 56 | `<li Class="...">` x56 | `CompProperties_TurretSmoker.cs` | NONE | `CompTurretSmoker` (`CompTurretSmoker.cs`, NONE) | `CompTurretSmoker.cs` [NONE] |
| `TurretBarrelExtension` | 56 | `<li Class="...">` x56 | `TurretBarrelExtension.cs` | NONE |  | `CompProperties_TurretBarrel.cs` [NONE]; `CompTurretBarrel.cs` [SURFACE+PATCH (R)]; `HarmonyPatches.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_RotationClamping.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_TurretRecoil.cs` [SURFACE+PATCH (H,R)]; `TurretRecoilExtension.cs` [NONE] |
| `CompProperties_TurretBarrel` | 55 | `<li Class="...">` x55 | `CompProperties_TurretBarrel.cs` | NONE | `CompTurretBarrel` (`CompTurretBarrel.cs`, SURFACE+PATCH (R)) | `CompTurretBarrel.cs` [SURFACE+PATCH (R)] |
| `ImpactGroundDecalExtension` | 46 | `<li Class="...">` x46 | `ImpactGroundDecalExtension.cs` | NONE |  | `HarmonyPatches_ImpactGroundDecals.cs` [SURFACE+PATCH (H)]; `MapComponent_ImpactDecalManager.cs` [NONE] |
| `CompProperties_TurretAmmoCookOff` | 43 | `<li Class="...">` x43 | `CompProperties_TurretAmmoCookOff.cs` | NONE | `CompTurretAmmoCookOff` (`CompTurretAmmoCookOff.cs`, SURFACE) | `CompTurretAmmoCookOff.cs` [SURFACE] |
| `TurretSuppressionImmunityExtension` | 37 | `<li Class="...">` x37 | `TurretSuppressionImmunityExtension.cs` | NONE |  | `HarmonyPatches_SuppressionImmunity.cs` [SURFACE+PATCH (H)] |
| `TurretTrackingExtension` | 36 | `<li Class="...">` x36 | `TurretTrackingExtension.cs` | NONE |  | `HarmonyPatches_TargetTracking.cs` [SURFACE+PATCH (H,R)] |
| `CompProperties_EnclosedTurret` | 35 | `<li Class="...">` x35 | `CompProperties_EnclosedTurret.cs` | NONE | `CompEnclosedTurret` (`CompEnclosedTurret.cs`, NONE) | `CompEnclosedTurret.cs` [NONE]; `HarmonyPatches.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_OpenTopTurret.cs` [SURFACE+PATCH (H)]; `OpenTopShield.cs` [SURFACE] |
| `FabricatorTopicDef` | 35 | def element `<AbsolutelyMoreCannons.FabricatorTopicDef>` x35 | `FabricatorTopicDef.cs` | NONE |  | `CompFabricatorThoughts.cs` [NONE] |
| `TurretLightPenaltyExtension` | 30 | `<li Class="...">` x30 | `TurretLightPenaltyExtension.cs` | SURFACE+PATCH (H) |  | none |
| `TurretClampingExtension` | 28 | `<li Class="...">` x28 | `TurretClampingExtension.cs` | NONE |  | `BallisticsTelemetryOverlay.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_RotationClamping.cs` [SURFACE+PATCH (H,R)] |
| `CompProperties_AccuracyOverride` | 27 | `<li Class="...">` x27 | `CompProperties_AccuracyOverride.cs` | NONE | `Comp_AccuracyOverride` (`CompProperties_AccuracyOverride.cs`, NONE) | none |
| `CompProperties_TurretModeSwap` | 26 | `<li Class="...">` x26 | `CompProperties_TurretModeSwap.cs` | NONE | `CompTurretModeSwap` (`CompTurretModeSwap.cs`, PATCH (R)) | `CompTurretModeSwap.cs` [PATCH (R)] |
| `CompProperties_TurretViewTransfer` | 20 | `<li Class="...">` x20 | `CompProperties_TurretViewTransfer.cs` | NONE | `CompTurretViewTransfer` (`CompProperties_TurretViewTransfer.cs`, NONE) | `HarmonyPatches_TurretViewTransfer.cs` [PATCH (H)] |
| `CompProperties_TurretPreserveAmmo` | 13 | `<li Class="...">` x13 | `CompProperties_TurretPreserveAmmo.cs` | NONE | `CompTurretPreserveAmmo` (`CompTurretPreserveAmmo.cs`, NONE) | `CompTurretPreserveAmmo.cs` [NONE] |
| `AirburstExtension` | 8 | `<li Class="...">` x8 | `AirburstExtension.cs` | NONE |  | `CompAirburstFragments.cs` [SURFACE+PATCH (H,I)]; `ProjectileCE_Airburst.cs` [SURFACE+PATCH (I)] |
| `CompProperties_AirburstFragments` | 8 | `<li Class="...">` x8 | `CompAirburstFragments.cs` | SURFACE+PATCH (H,I) | `CompAirburstFragments` (`CompAirburstFragments.cs`, SURFACE+PATCH (H,I)) | none |
| `CompProperties_TurretFCS` | 8 | `<li Class="...">` x8 | `CompProperties_TurretFCS.cs` | NONE | `CompTurretFCS` (`CompTurretFCS.cs`, NONE) | `CompTurretFCS.cs` [NONE] |
| `ProjectileCE_Airburst` | 8 | `<thingClass>` text x8 | `ProjectileCE_Airburst.cs` | SURFACE+PATCH (I) |  | none |
| `ProjectilePropertiesCE` | 4 | `<projectile Class="...">` x4 | `ProjectilePropertiesCE.cs` | SURFACE |  | `HarmonyPatches_DamageRadius.cs` [SURFACE+PATCH (H)]; `NuclearDetonationExtension.cs` [NONE]; `OpenTopShield.cs` [SURFACE]; `TrajectoryWorkers.cs` [SURFACE+PATCH (I,R)] |
| `FCSPropertiesDefExtension` | 3 | `<li Class="...">` x3 | `FCSPropertiesDefExtension.cs` | NONE |  | `CompTurretFCS.cs` [NONE] |
| `CompProperties_ProjectileTracer` | 2 | `<li Class="...">` x2 | `CompProperties_ProjectileTracer.cs` | NONE | `CompProjectileTracer` (`CompProjectileTracer.cs`, SURFACE) | `CompProjectileTracer.cs` [SURFACE] |
| `CompProperties_TurretPrioritizeClosest` | 2 | `<li Class="...">` x2 | `CompProperties_TurretPrioritizeClosest.cs` | NONE | `CompTurretPrioritizeClosest` (`CompTurretPrioritizeClosest.cs`, SURFACE) | `CompTurretPrioritizeClosest.cs` [SURFACE]; `TurretPrioritizeClosestExtension.cs` [NONE] |
| `CompProperties_TurretSprayDiscipline` | 2 | `<li Class="...">` x2 | `CompProperties_TurretSprayDiscipline.cs` | NONE | `CompTurretSprayDiscipline` (`CompTurretSprayDiscipline.cs`, SURFACE) | `CompTurretSprayDiscipline.cs` [SURFACE] |
| `FabricatorModuleExtension` | 2 | `<li Class="...">` x2 | `FabricatorModuleExtension.cs` | NONE |  | `CompAmmoCapacitor.cs` [SURFACE]; `ITab_AmmoCapacitorUpgrades.cs` [NONE]; `JobDriver_HaulToAmmoCapacitor.cs` [NONE] |
| `MoteSmokeMuzzle` | 2 | `<thingClass>` text x2 | `MoteSmokeMuzzle.cs` | NONE |  | `MapComponent_TurretSmokeManager.cs` [NONE] |
| `TurretRecoilExtension` | 2 | `<li Class="...">` x2 | `TurretRecoilExtension.cs` | NONE |  | `BallisticsTelemetryOverlay.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_TargetTracking.cs` [SURFACE+PATCH (H,R)]; `HarmonyPatches_TurretRecoil.cs` [SURFACE+PATCH (H,R)] |
| `TurretSprayDisciplineExtension` | 2 | `<li Class="...">` x2 | `TurretSprayDisciplineExtension.cs` | NONE |  | `CompTurretSprayDiscipline.cs` [SURFACE] |
| `VLSTrajectoryWorker` | 2 | `<trajectoryWorker>` text x2 | `TrajectoryWorkers.cs` | SURFACE+PATCH (I,R) |  | none |
| `CompProperties_AmmoCapacitor` | 1 | `<li Class="...">` x1 | `CompProperties_AmmoCapacitor.cs` | NONE | `CompAmmoCapacitor` (`CompAmmoCapacitor.cs`, SURFACE) | `CompAmmoCapacitor.cs` [SURFACE] |
| `CompProperties_FabricatorEye` | 1 | `<li Class="...">` x1 | `CompProperties_FabricatorEye.cs` | NONE | `CompFabricatorEye` (`CompFabricatorEye.cs`, NONE) | `CompFabricatorEye.cs` [NONE] |
| `CompProperties_FabricatorThoughts` | 1 | `<li Class="...">` x1 | `CompProperties_FabricatorThoughts.cs` | NONE | `CompFabricatorThoughts` (`CompFabricatorThoughts.cs`, NONE) | `CompFabricatorThoughts.cs` [NONE] |
| `CompProperties_ScatteredSparks` | 1 | `<li Class="...">` x1 | `CompScatteredSparks.cs` | SURFACE+PATCH (H) | `CompScatteredSparks` (`CompScatteredSparks.cs`, SURFACE+PATCH (H)) | none |
| `ITab_AmmoCapacitor` | 1 | `<li>` text x1 | `ITab_AmmoCapacitor.cs` | NONE |  | `DevAgentBridge.cs` [NONE] |
| `ITab_AmmoCapacitorUpgrades` | 1 | `<li>` text x1 | `ITab_AmmoCapacitorUpgrades.cs` | NONE |  | `DevAgentBridge.cs` [NONE] |
| `JobDriver_HaulToAmmoCapacitor` | 1 | `<driverClass>` text x1 | `JobDriver_HaulToAmmoCapacitor.cs` | NONE |  | none |
| `JobDriver_LoadTurretFCS` | 1 | `<driverClass>` text x1 | `JobDriver_LoadTurretFCS.cs` | NONE |  | none |
| `JobDriver_UpgradeAmmoCapacitor` | 1 | `<driverClass>` text x1 | `JobDriver_UpgradeAmmoCapacitor.cs` | NONE |  | none |
| `NuclearDetonationExtension` | 1 | `<li Class="...">` x1 | `NuclearDetonationExtension.cs` | NONE |  | `HarmonyPatches_NuclearDetonation.cs` [SURFACE+PATCH (H)]; `MapComponent_NuclearDetonationManager.cs` [NONE] |
| `TurretChargeBoostExtension` | 1 | `<li Class="...">` x1 | `TurretChargeBoostExtension.cs` | NONE |  | `HarmonyPatches_ChargeBoost.cs` [SURFACE+PATCH (H)] |
| `WorkGiver_HaulToAmmoCapacitor` | 1 | `<giverClass>` text x1 | `WorkGiver_HaulToAmmoCapacitor.cs` | NONE |  | `DevAgentBridge.cs` [NONE] |
| `WorkGiver_LoadTurretFCS` | 1 | `<giverClass>` text x1 | `WorkGiver_LoadTurretFCS.cs` | NONE |  | none |
| `WorkGiver_UpgradeAmmoCapacitor` | 1 | `<giverClass>` text x1 | `WorkGiver_UpgradeAmmoCapacitor.cs` | NONE |  | none |

XML field names set under each type (count = number of XML elements). Nested paths are fields of helper classes filled by the def loader (`AirburstFragmentSpec`, `CapacitorMaterialEntry`, `CapacitorUpgradeLevel`, `FabricatorEyeLayerProperties`, `FabricatorTopicLine`, `RecoilAnimation`, `SpinningAnimation`, `FiringAnimation`, vanilla `GraphicData`/`SimpleCurve`, CE `TravelingShellProperties`). Types with no fields listed are used as empty elements.

- **`AirburstExtension`**
  - fields: `armingTicks`(8), `burstAltitude`(4), `proximityRadius`(4), `type`(8)
- **`CompProperties_AccuracyOverride`**
  - fields: `recoilReduction`(27), `spreadReduction`(27), `swayReduction`(27)
- **`CompProperties_AirburstFragments`**
  - fields: `airburstFlashEffect`(8), `airburstFlashScale`(8), `airburstSmokeScale`(7), `airburstSound`(8), `fragAngleRange`(8), `fragXZAngleRange`(8), `fragments`(8), `useEllipticalCone`(6), `usePolarDiskSampling`(3)
  - nested: `fragments/li`(16), `fragments/li/count`(16), `fragments/li/explosionRadius`(6), `fragments/li/thingDef`(16)
- **`CompProperties_AmmoCapacitor`**
  - fields: `baseMaxStorage`(1), `defaultStepSize`(1), `materials`(1), `outputCellOffset`(1), `upgradeLevels`(1), `workSpeedFactor`(1)
  - nested: `materials/li`(9), `materials/li/canSubstitute`(9), `materials/li/category`(9), `materials/li/equivalenceValue`(9), `materials/li/thingDef`(9), `upgradeLevels/li`(4), `upgradeLevels/li/costList`(4), `upgradeLevels/li/costList/ComponentIndustrial`(3), `upgradeLevels/li/costList/ComponentSpacer`(2), `upgradeLevels/li/costList/Plasteel`(2), `upgradeLevels/li/costList/Steel`(1), `upgradeLevels/li/label`(4), `upgradeLevels/li/materialRebatePercent`(4), `upgradeLevels/li/minCraftingSkill`(4), `upgradeLevels/li/rebateChance`(4), `upgradeLevels/li/speedMultiplier`(4), `upgradeLevels/li/storageMultiplier`(4), `upgradeLevels/li/workAmount`(4)
- **`CompProperties_EnclosedTurret`**
  - fields: `bulletProtection`(17), `explosiveProtection`(35), `flameProtection`(18), `generalProtection`(18), `hidePawnGraphics`(35), `meleeProtection`(18), `seatOffset`(16), `shieldArc`(16), `shieldArmor`(18), `shieldHeight`(16), `temperatureProtection`(35)
- **`CompProperties_FabricatorEye`**
  - fields: `cover`(1), `detectRadius`(1), `eyeball`(1), `eyeballOff`(1), `frontZMargin`(1), `glow`(1), `idleHoldTicksMax`(1), `idleHoldTicksMin`(1), `idleSaccadeIntervalMax`(1), `idleSaccadeIntervalMin`(1), `idleSaccadeMagnitude`(1), `idleSpeed`(1), `ignorePawnChance`(1), `ignorePawnCheckIntervalMax`(1), `ignorePawnCheckIntervalMin`(1), `ignorePawnDurationMax`(1), `ignorePawnDurationMin`(1), `maxOffsetDown`(1), `maxOffsetLeft`(1), `maxOffsetRight`(1), `maxOffsetUp`(1), `onlyTrackInFront`(1), `topOff`(1), `topOn`(1), `trackSaccadeIntervalMax`(1), `trackSaccadeIntervalMin`(1), `trackSaccadeMagnitude`(1), `trackSpeed`(1)
  - nested: `cover/offset`(1), `cover/scale`(1), `cover/texPath`(1), `eyeball/offset`(1), `eyeball/scale`(1), `eyeball/texPath`(1), `eyeballOff/offset`(1), `eyeballOff/scale`(1), `eyeballOff/texPath`(1), `glow/offset`(1), `glow/scale`(1), `glow/texPath`(1), `glow/useGlowShader`(1), `topOff/offset`(1), `topOff/scale`(1), `topOff/texPath`(1), `topOn/offset`(1), `topOn/scale`(1), `topOn/texPath`(1)
- **`CompProperties_FabricatorThoughts`**
  - fields: `bubbleDurationTicks`(1), `bubbleWorldOffset`(1), `eventCooldownTicks`(1), `fullStorageRatio`(1), `lowMaterialRatio`(1), `maxIntervalTicks`(1), `minIntervalTicks`(1)
- **`CompProperties_ProjectileTracer`**
  - fields: `color`(2), `delay`(2), `length`(2), `lineWidth`(2), `opacity`(2)
- **`CompProperties_ScatteredSparks`**
  - fields: `airTime`(1), `chance`(1), `count`(1), `fleckDef`(1), `reverseDirection`(1), `scale`(1), `speed`(1), `spreadAngle`(1)
- **`CompProperties_TurretAmmoCookOff`**
  - fields: `hasBaseAmmoRack`(15), `highPenForCookOff`(43), `hitPointsPercentThreshold`(15), `maxDamage`(43), `maxExplosiveRadius`(43), `minPenForCookOff`(43)
- **`CompProperties_TurretModeSwap`**
  - fields: `alternateDef`(26), `gizmoDesc`(26), `gizmoIcon`(26), `gizmoLabel`(26)
- **`CompProperties_TurretPrioritizeClosest`**
  - fields: `allowToggle`(2), `commitmentSeconds`(2), `coneExpandDegreesPerSecond`(2), `defaultPrioritizeClosest`(2), `minSwitchAdvantageTiles`(2), `traverseTimeWeight`(2), `visionConeDegrees`(2)
- **`CompProperties_TurretSmoker`**
  - fields: `decayIncrease`(56), `directionCone`(43), `emissionIncrease`(56), `heatDecayRate`(56), `heatEmissionPoints`(56), `heatEmissionRate`(56), `heatEmissionSpacing`(56), `heatEnabled`(56), `heatFleckDef`(56), `heatOffset`(56), `heatParticleSize`(56), `heatThreshold`(56), `muzzleEnabled`(56), `muzzleFleckDef`(56), `muzzleOffset`(56), `muzzleParticleCount`(56), `muzzleParticleSize`(56), `muzzleSpawnDelay`(56), `muzzleSpawnDuration`(56), `muzzleVelDuration`(56), `muzzleVelocity`(56), `shockwaveDensity`(48), `shockwaveEnabled`(56), `shockwaveFadeOutSpeed`(41), `shockwaveFleckDef`(48), `shockwaveGradientDensity`(41), `shockwaveGradientParticleSize`(41), `shockwaveOffset`(48), `shockwaveParticleSize`(48), `shockwaveRadius`(48)
- **`CompProperties_TurretViewTransfer`**
  - fields: `ignoreSelfOcclusion`(20), `transferViewOrigin`(20)
- **`FCSPropertiesDefExtension`**
  - fields: `aimTimeMultiplier`(3), `rangeMultiplier`(3), `recoilMultiplier`(3), `spreadMultiplier`(3), `swayMultiplier`(3), `trackingAbility`(2)
- **`FabricatorModuleExtension`**
  - fields: `matchedSpeedMultiplier`(2), `maxCaliberMm`(1), `minCaliberMm`(1), `otherSpeedMultiplier`(2), `storageMultiplier`(1), `targetCaliberTier`(1)
- **`FabricatorTopicDef`**
  - fields: `allowWhenUnpowered`(2), `baseWeight`(35), `boostMultiplier`(4), `boostedTags`(4), `cooldownTicks`(35), `defName`(35), `eventTag`(6), `forbiddenTags`(2), `lines`(35), `requiredTags`(26)
  - nested: `boostedTags/li`(5), `forbiddenTags/li`(2), `lines/li`(176), `lines/li/minUpgradeLevel`(1), `lines/li/requiresCorpse`(8), `lines/li/requiresCrafting`(6), `lines/li/requiresModule`(1), `lines/li/requiresTrackedPawn`(29), `lines/li/requiresTrackedPawnWeapon`(7), `lines/li/requiresTurret`(10), `lines/li/text`(176), `lines/li/weight`(176), `requiredTags/li`(32)
- **`ImpactGroundDecalExtension`**
  - fields: `craterFadeTicks`(1), `craterOpacity`(1), `craterScaleMultiplier`(46), `craterSolidTicks`(1), `sootFadeTicks`(1), `sootOpacity`(1), `sootScaleMultiplier`(46), `sootSolidTicks`(1), `spawnCrater`(46), `spawnSoot`(46)
- **`NuclearDetonationExtension`**
  - fields: `zone1CoreRadius`(1), `zone1PropagationSpeed`(1), `zone1StripRoofs`(1), `zone2BuildingDamageMultiplier`(1), `zone2InnerRadius`(1), `zone2MaxDamage`(1), `zone2MinDamage`(1), `zone2OuterRadius`(1), `zone2RoofCollapseRadius`(1), `zone2WaveSpeed`(1), `zone3DelayTicks`(1), `zone3EmpDamage`(1), `zone3EmpRadius`(1), `zone3MaxFireChance`(1), `zone3MaxThermalDamage`(1), `zone3MinThermalDamage`(1), `zone3ThermalRadius`(1), `zone4BaseToxicSeverityPerPulse`(1), `zone4DurationTicks`(1), `zone4FalloutRadius`(1), `zone4InnerRadBurnChance`(1), `zone4StartDelayTicks`(1), `zone4TickInterval`(1)
- **`ProjectilePropertiesCE`**
  - fields: `applyDamageToExplosionCellsNeighbors`(2), `armorPenetrationBlunt`(2), `armorPenetrationSharp`(2), `ballisticCoefficient`(2), `casingFilthDefname`(1), `casingMoteDefname`(1), `damageAmountBase`(4), `damageDef`(4), `damageRadius`(2), `diameter`(2), `dropsCasings`(1), `explosionRadius`(3), `flyOverhead`(1), `gravityFactor`(4), `guidanceDelay`(2), `guidanceOnDescending`(2), `homingAcceleration`(2), `mass`(2), `retargetRadius`(2), `screenShakeFactor`(2), `shellingProps`(1), `soundAmbient`(1), `soundExplode`(2), `soundHitThickRoof`(1), `soundImpactAnticipate`(1), `speed`(4), `tickToTruePos`(2), `trajectoryWorker`(2)
  - nested: `shellingProps/damage`(1), `shellingProps/range`(1), `shellingProps/tilesPerTick`(1)
- **`TurretBarrelExtension`**
  - fields: `actuatorStrength`(16), `barrelAmount`(38), `barrelDrawSize`(56), `barrelGraphic`(56), `barrelHeight`(56), `barrelOffset`(56), `barrelSpacing`(8), `controlMode`(16), `drawOnTop`(56), `firingAnimation`(56), `maxRPMs`(2), `recoilAnimation`(56), `selectableBurstCounts`(20), `sequentialFiring`(7), `spinningAnimation`(2), `turretHeadWeight`(24), `underBarrelGraphic`(20)
  - nested: `barrelGraphic/drawSize`(56), `barrelGraphic/graphicClass`(56), `barrelGraphic/texPath`(56), `firingAnimation/burstLoopDelayTicks`(1), `firingAnimation/burstSound`(2), `firingAnimation/drawFlash`(56), `firingAnimation/durationTicks`(56), `firingAnimation/enabled`(56), `firingAnimation/endBurstSound`(1), `firingAnimation/flashBrightness`(56), `firingAnimation/flashColor`(56), `firingAnimation/flashIntensityCurve`(56), `firingAnimation/flashIntensityCurve/points`(56), `firingAnimation/flashIntensityCurve/points/li`(224), `firingAnimation/flashOffset`(56), `firingAnimation/flashSize`(56), `firingAnimation/muzzleFlashEffect`(56), `firingAnimation/projectileSpawnOffset`(56), `firingAnimation/startBurstSound`(1), `maxRPMs/li`(6), `recoilAnimation/affectsRotation`(54), `recoilAnimation/enabled`(2), `recoilAnimation/maxDistance`(54), `recoilAnimation/recoilDuration`(54), `recoilAnimation/returnDuration`(54), `recoilAnimation/useRecoilCurve`(54), `recoilAnimation/useReturnCurve`(54), `selectableBurstCounts/li`(60), `spinningAnimation/animationMode`(2), `spinningAnimation/drySpinDownSound`(1), `spinningAnimation/drySpinLoopSound`(1), `spinningAnimation/enabled`(2), `spinningAnimation/frameCount`(2), `spinningAnimation/preSpinOnWarmup`(2), `spinningAnimation/preSpinWarmupMaxSeconds`(1), `spinningAnimation/spinDownSound`(1), `spinningAnimation/spinUpSound`(1), `spinningAnimation/spindownTime`(2), `underBarrelGraphic/drawSize`(20), `underBarrelGraphic/graphicClass`(20), `underBarrelGraphic/texPath`(20)
- **`TurretChargeBoostExtension`**
  - fields: `chargeOffset`(1)
- **`TurretClampingExtension`**
  - fields: `maxRotationDeviation`(28), `maxVerticalDeviation`(28)
- **`TurretLightPenaltyExtension`**
  - fields: `darkPenaltyMultiplier`(27), `litPenaltyMultiplier`(27), `pitchDarkGlowThreshold`(27)
- **`TurretRecoilExtension`**
  - fields: `actuatorStrength`(2), `angularSmoothing`(2), `baseSettleShots`(2), `controlMode`(2), `initialJoltMultiplier`(2), `steadyStateVibration`(2), `turretHeadWeight`(2), `verticalVibrationRatio`(2)
- **`TurretSprayDisciplineExtension`**
  - fields: `allowToggle`(2), `cycleConeDegrees`(2), `defaultEnableSprayDiscipline`(2), `shotsPerTarget`(2)
- **`TurretSuppressionImmunityExtension`**
  - fields: `preventOperatorSuppression`(37)
- **`TurretTrackingExtension`**
  - fields: `enableMidBurstTracking`(36)

For `AbsolutelyMoreCannons.ProjectilePropertiesCE` the XML-set fields split three ways, which matters for a field-compatible stand-in base:
- declared by AMC's subclass: `damageRadius`, `guidanceDelay`, `guidanceOnDescending`, `homingAcceleration`, `retargetRadius` (also declared but unset in XML: `guidanceDelayTicks`, `vlsLaunchAngle`);
- inherited from CE's `ProjectilePropertiesCE`: `armorPenetrationBlunt`, `armorPenetrationSharp`, `ballisticCoefficient`, `casingFilthDefname`, `casingMoteDefname`, `diameter`, `dropsCasings`, `gravityFactor`, `mass`, `shellingProps` (`damage`, `range`, `tilesPerTick`), `tickToTruePos`, `trajectoryWorker`;
- inherited from vanilla `ProjectileProperties`: `applyDamageToExplosionCellsNeighbors`, `damageAmountBase`, `damageDef`, `explosionRadius`, `flyOverhead`, `screenShakeFactor`, `soundAmbient`, `soundExplode`, `soundHitThickRoof`, `soundImpactAnticipate`, `speed`.

XML-instantiable AMC types with **no** live XML reference: `ProjectileCE_AMCFragment` (`CompAirburstFragments.cs`), `CompProperties_TracerLine` (`CompProperties_TestLine.cs`), `DelayedSmartRocketTrajectoryWorker` (`TrajectoryWorkers.cs`), `DelayedHomingTrajectoryWorker` (`TrajectoryWorkers.cs`), `TurretPreserveAmmoExtension` (`TurretPreserveAmmoExtension.cs`), `TurretPrioritizeClosestExtension` (`TurretPrioritizeClosestExtension.cs`). `CompProperties_TracerLine` and `TurretPreserveAmmoExtension` do appear in `.bak`/`.disabled` files. The two `Turret*Extension` classes are still read by code as a fallback when the matching comp is absent, so "no XML reference" does not make them dead code.

Context only (the XML's own CE vocabulary, live files): `<projectile Class="CombatExtended.ProjectilePropertiesCE">` x128; `<ThingDef Class="CombatExtended.AmmoDef">` x87; `<li Class="CombatExtended.CompProperties_AmmoUser">` x56; `<li Class="CombatExtended.NonSnapTurretExtension">` x56; `<li Class="CombatExtended.VerbPropertiesCE">` x56; `<thingClass>CombatExtended.ProjectileCE_Explosive` x50; `<li Class="CombatExtended.CompProperties_Fragments">` x47; `def element <CombatExtended.AmmoSetDef>` x46; `<verbClass>CombatExtended.Verb_ShootCE` x41; `<li Class="CombatExtended.GunDrawExtension">` x26; `<li Class="CombatExtended.CompProperties_FireModes">` x23; `<li Class="CombatExtended.CompProperties_Charges">` x15; `<verbClass>CombatExtended.Verb_ShootMortarCE` x15; `<li Class="CombatExtended.CompProperties_ExplosiveCE">` x12; `<li Class="CombatExtended.CompProperties_AmmoListUser">` x3; `<li Class="CombatExtended.ModExtension_AutoLoaderGraphics">` x3; `<compClass>CombatExtended.CompVerbDisabler` x2; `<li Class="CombatExtended.VerbProperties_CIWSProjectile">` x2; `<li Class="CombatExtended.VerbProperties_CIWSSkyfaller">` x2; `<thingClass>CombatExtended.Building_CIWS_CE` x2; `<thingClass>CombatExtended.Building_TurretGunCE` x2; `<verbClass>CombatExtended.VerbCIWSProjectile` x2; `<verbClass>CombatExtended.VerbCIWSSkyfaller` x2; `<li Class="CombatExtended.CompProperties_FireArc">` x1; `<li Class="CombatExtended.MultiBarrelExtension">` x1; `<thingClass>CombatExtended.Building_AutoloaderCE` x1; `def element <CombatExtended.AmmoCategoryDef>` x1.

## 5. Mod entry points

| Entry point | Where | What it does | CE touched |
|---|---|---|---|
| `AbsolutelyMoreCannons.Loader.AmcLoaderMod : Mod` | `Source/AMC.Loader/LoaderMod.cs` -> `Assemblies/AMC.Loader.dll` (the only DLL the game loads by itself) | Decides the mode from the running mod list (`ModeDecision`: package id `ceteam.combatextended` or an assembly named `CombatExtended`; command-line switch `AmcStandalone`), `Assembly.LoadFrom("Payload/<CE\|Standalone>/AbsolutelyMoreCannons.dll")`, adds it to the pack's `loadedAssemblies`, clears the `GenTypes` cache, constructs the payload's `Mod` subclasses itself, re-applies the decision from `UnityStubs.ModLoadingHooks.AfterAssembliesLoaded`. Publishes the result as `AmcMode.Current` / `Reason` / `Summary` / `PayloadPath`. | None at compile time (the build checks the DLL references neither `CombatExtended`, `AbsolutelyMoreCannons` nor `0Harmony`). The payload does not read `AmcMode` anywhere today (no reference to `AmcMode` or the loader namespace in the 96 files). |
| `TurretBarrelAnimationMod : Mod` | `Main.cs` | Holds `static AMCSettings settings` and `static ModContentPack ModContent`; settings category "Absolutely More Cannons 2". Constructed by the loader, not by the game. 22 files read `TurretBarrelAnimationMod.settings`. | None |
| `AMCSettings : ModSettings` | `AMCSettings.cs` | Debug-log and HUD toggles; settings window. | None (looks up the third-party MuzzleFlash mod by string) |
| `HarmonyPatches` (static partial, `[StaticConstructorOnStartup]`) | `HarmonyPatches.cs` + `HarmonyPatches_RotationClamping.cs` | **The `PatchAll` caller.** `new Harmony("AbsolutelyMoreCannons.TurretBarrelAnimation")`, then `harmony.PatchAll(Assembly.GetExecutingAssembly())` inside one `try/catch` (the catch logs only when `logStartup` is on), then manual patches, then passes the same instance to `HarmonyPatches_EnclosedTurret.TryPatchEnclosedTurrets`, `HarmonyPatches_OpenTopTurret.TryPatchOpenTop`, `HarmonyPatches_TurretViewTransfer.TryPatchTurretViewTransfer`. | `PatchAll` applies the 22 attribute classes (21 with CE targets). Manual part: CE types by string (see 1a). |
| `HarmonyPatches_BallisticsTelemetry` `[SCOS]` | `BallisticsTelemetryOverlay.cs` | id `AbsolutelyMoreCannons.BallisticsTelemetry`, manual patches | `Verb_LaunchProjectileCE`, `ProjectileCE`, `ShiftVecReport` |
| `HarmonyPatches_AccuracyControl` `[SCOS]` | `HarmonyPatches_AccuracyControl.cs` | id `AbsolutelyMoreCannons.AccuracyControl`, manual patches | CE by string only |
| `HarmonyPatches_ChargeBoost` `[SCOS]` | `HarmonyPatches_ChargeBoost.cs` | id `AbsolutelyMoreCannons.ChargeBoost` | `CompCharges` (string target), `CE_Utility` |
| `HarmonyPatches_ProjectileTracking` `[SCOS]` | `HarmonyPatches_ProjectileTracking.cs` | id `AbsolutelyMoreCannons.ProjectileTracking` | `ProjectileCE` (string targets) |
| `HarmonyPatches_PrioritizeClosest` `[SCOS]` | `HarmonyPatches_PrioritizeClosest.cs` | id `AbsolutelyMoreCannons.PrioritizeClosest` | `Building_TurretGunCE`, `Verb_LaunchProjectileCE` |
| `HarmonyPatches_TurretRecoil` `[SCOS]` | `HarmonyPatches_TurretRecoil.cs` | id `AbsolutelyMoreCannons.TurretRecoil` | `Verb_LaunchProjectileCE`, `ProjectileCE` |
| `HarmonyPatches_LightPenalty` `[SCOS]` | `TurretLightPenaltyExtension.cs` | id `AbsolutelyMoreCannons.LightPenalty` | `Verb_LaunchProjectileCE`, `ShiftVecReport`, `LightingTracker` |
| `HarmonyPatches_TurretTargeting` `[SCOS]` | `TurretTargetingOverlay.cs` | id `AbsolutelyMoreCannons.TurretTargeting` | `Verb_LaunchProjectileCE`, `Building_TurretGunCE`, `CompAmmoUser` |
| `DevAgentBridge` `[SCOS]` (+ `DevAgentBridgeRunner : MonoBehaviour`) | `DevAgentBridge.cs` | id `AbsolutelyMoreCannons.DevAgentBridge`; patches `Root.Update`/`Root.OnGUI`; starts a TCP listener thread on 127.0.0.1:8765 | None |
| `CompAirburstFragments` `[SCOS]` | `CompAirburstFragments.cs` | Static constructor creates a `DontDestroyOnLoad` GameObject with a `MonoBehaviour` (used for `StartCoroutine`, skipped when `Compatibility.Multiplayer.InMultiplayer`) and a delegate to `Thing.Tick`. No Harmony. | The class itself uses `ProjectileCE` etc. |
| `CompTurretBarrel` `[SCOS]` | `CompTurretBarrel.cs` | Static constructor builds the muzzle-flash material. No Harmony. | - |
| `TurretStatusOverlayDrawer` `[SCOS]` | `TurretStatusOverlayDrawer.cs` | Static materials for NO_FCS / NO_AMMO icons. No Harmony. | `Building_TurretGunCE.Gun`, `CompAmmoUser` |
| `MapComponent_BallisticsOverlay` | `BallisticsTelemetryOverlay.cs` | Debug HUD | yes (file is SURFACE+PATCH) |
| `MapComponent_TurretTargetingOverlay` | `TurretTargetingOverlay.cs` | Debug HUD; `NotifyPreserveAmmoRetarget/Abort` called from PreserveAmmo and SprayDiscipline patches | yes |
| `MapComponent_OpenTopSeats` | `OpenTopSeatUtility.cs` | Registry of seated turrets per map | class no; file uses `CE_Utility.GetCollisionBodyFactors` |
| `MapComponent_FabricatorBubbles` | own file | Fabricator bubbles | None |
| `MapComponent_ImpactDecalManager` | own file | Crater/soot decals | None |
| `MapComponent_NuclearDetonationManager` | own file | Timed nuclear zones (843 lines) | None |
| `MapComponent_TurretSmokeManager` | own file | Muzzle smoke particles | None |

There is no `GameComponent` and no `WorldComponent`. There is no `[DefOf]` class in AMC. All ten Harmony ids are created in static constructors of `[StaticConstructorOnStartup]` classes, so their relative order is whatever the game picks; ordering between AMC's own patches on the same method is expressed with Harmony priorities (for example the recoil prefixes: BallisticsTelemetry `First`, AccuracyControl `VeryHigh`, TurretRecoil `High`).

## 6. Project files

**`Source/Absolutely More Cannons - CE Version/Absolutely More Cannons - CE Version.csproj`** (SDK-style, `Microsoft.NET.Sdk`)

- `TargetFramework` `net10.0`; `AssemblyName` and `RootNamespace` `AbsolutelyMoreCannons`; `LangVersion` `latest`; `Nullable` and `ImplicitUsings` disabled; no deps file, no reference assembly, no copy-local of package assemblies; target-framework and runtime-identifier folders are not appended to the output path.
- Output: `$(AmcModRoot)/Payload/CE/` for both Debug (embedded PDB) and Release (no debug info). The built `Payload/CE/AbsolutelyMoreCannons.dll` is committed (`.gitignore` whitelists `Assemblies/*.dll`, `Payload/CE/*.dll`, `Payload/Standalone/*.dll`).
- References: NuGet `Krafs.Rimworld.Ref` `$(KrafsRefVersion)` and `Lib.Harmony` `3.0.0-rc.4`, both `ExcludeAssets="runtime"`; project reference `..\UnityCoreModuleShim` (`Private=false`); assembly reference `CombatExtended` with `HintPath` `$(CombatExtendedDll)` (`Private=false`).
- A target `AmcCheckCombatExtended` fails the build with a clear message if `$(CombatExtendedDll)` does not exist.
- **No `Compile` include/exclude/remove rules and no `DefineConstants`.** Files are picked up by the SDK default glob: every `**/*.cs` under the project folder except `bin/` and `obj/`. There are no subfolders with source, so the build is exactly the 96 files. There is no `#if` anywhere in the source.
- Other files in the folder: `Build.bat` (builds loader, then payload, then runs the reference check), a one-project `.sln`, a stale `UpgradeLog.htm`.

**`Source/Directory.Build.props`** (applies to every project under `Source/`)

- `KrafsRefVersion` default `1.7.4995-unstable`; `IncludeSourceRevisionInInformationalVersion=false` (keeps DLLs byte-identical across commits).
- `RimWorldPath`: first existing of several Windows Steam paths, `~/Library/Application Support/Steam/steamapps/common/RimWorld`, `~/.steam/steam/steamapps/common/RimWorld`, or three levels up from `Source/` if that has a `Mods` folder.
- `WorkshopRoot` = `$(RimWorldPath)/../../workshop/content/294100`; `CombatExtendedDll` = workshop `2890901044/Assemblies/CombatExtended.dll` if present, else `$(RimWorldPath)/Mods/CombatExtended/Assemblies/CombatExtended.dll`; `AmcModRoot` = the folder above `Source/`. Every property can be overridden with `-p:Name=value`.

**Other projects under `Source/`**

| Project | What it is |
|---|---|
| `AMC.Loader/` (4 files, 454 lines) | The CE-free loader described in part 5. Output `$(AmcModRoot)/Assemblies/AMC.Loader.dll`; only reference is `Krafs.Rimworld.Ref`. Namespace `AbsolutelyMoreCannons.Loader`. |
| `AMC.Loader.Tests/` | Console test runner (not a test framework) that compiles `Program.cs` plus links to `../AMC.Loader/ModeDecision.cs` and `RefusalMessages.cs` (`EnableDefaultCompileItems=false`). |
| `OpenTopGeometry.Tests/` | Console test runner that compiles `Program.cs` plus a link to `../Absolutely More Cannons - CE Version/OpenTopGeometry.cs`. This is the existing example of one source file compiled into two projects by a `Compile Include ... Link` item. |
| `UnityCoreModuleShim/` | Produces an assembly named `UnityEngine.CoreModule` (version 0.0.0.0) containing 562 lines of `TypeForwardedTo` attributes into RimWorld 1.7's `UnityStubs`. Compile-time only: the workshop `CombatExtended.dll` still references Unity's `UnityEngine.CoreModule`, and this lets the compiler resolve those references. A build without CE would not need it. |
| `Tools/AmcBuildTools/` | Console helper with two commands: `gen-forwards <UnityStubs.dll> <out.cs>` (regenerates the shim's `Forwards.cs`) and `check-refs <dll> --forbid <name>...` (fails if a DLL references a forbidden assembly; used on the loader). |
| `build.sh` / `Build.bat` | Loader -> payload -> `check-refs` on the loader. Neither knows about a second payload yet. |
| `(Dev) ... 1.6.code-workspace` | Editor workspace file. |

## 7. Recommendation (my opinion, not a finding)

Everything in this part is judgement. The facts it rests on are in parts 1 to 6.

### 7.1 Three groups of files

**Group A: share as they are (62 files).** The 58 `NONE` files and the 4 string-only `PATCH` files (`CompTurretModeSwap.cs`, `HarmonyPatches_AccuracyControl.cs`, `HarmonyPatches_EnclosedTurret.cs`, `HarmonyPatches_TurretViewTransfer.cs`) bind no CE symbol, so they compile in a CE-free project today. The only edit needed is deleting the unused `using CombatExtended;` in `DevAgentBridge.cs`. Two caveats:

- Compiling is not the same as working. The 4 string-only files look CE up as `"CombatExtended.X"` and quietly do nothing when the type is absent. In a standalone build, `CompTurretModeSwap` would swap turrets and lose the loaded ammo, and `HarmonyPatches_AccuracyControl` would stop reducing sway/recoil/spread, with no error. They need one small seam: a single helper that turns a simple CE type name into the right `Type` for the current backend, used instead of the string literals.
- 20 of these files use classes declared in files that do bind CE symbols (table 1c). The Ammo Fabricator is the clearest case: 10 CE-free files hang off `CompAmmoCapacitor.cs`, whose only CE use is one `is AmmoDef`.

**Group B: share through the stand-in namespace (20 files, 64 CE members).** These compile unchanged against a stand-in once the `using CombatExtended;` line (and the 17 fully qualified `CombatExtended.` uses in 6 files) point at the alias, and their logic does not depend on how CE works inside:

- The 10 `SURFACE`-only files: 27 members across 11 types (`Building_TurretGunCE`: `CompAmmo`, `CompFireArc`, `Gun`, `NonSnap`, `NonSnapExtension`, `IsMortarOrProjectileFliesOverhead`; `CompAmmoUser`: `CurMagCount`, `CurrentAmmo`, `MagSize`, `UseAmmo`; `CompFireArc.WithinFireArc`; `NonSnapTurretExtension` 3 fields; `ProjectileCE`: `Impact`, `LastPos`, `ShotLine`, `landed`, `launcher`, `velocity`, `ExactPosition`, `DamageInfo`; `CE_Utility.GetBoundsFor`/`GetCollisionBodyFactors`; `CollisionVertical` ctor + `GetCollisionBodyHeight`; `GenExplosionCE.DoExplosion`; and three types used only as types: `AmmoDef`, `CompExplosiveCE`, `ProjectilePropertiesCE` as a base class).
- The impact hooks and airburst code (`HarmonyPatches_DamageRadius`, `_ImpactGroundDecals`, `_NuclearDetonation`, `CompScatteredSparks`, `CompAirburstFragments`, `ProjectileCE_Airburst`): 29 more members, almost all plain `ProjectileCE` fields plus `ProjectileCE_Explosive.{Tick, Impact, ExposeData, ticksToDetonation}` and `CompFragments.Throw`. Their five patches name `ProjectileCE.Impact` with `typeof`/`nameof`, so they would attach to the stand-in's own `Impact(Thing hitThing)` with no change. `OpenTopShield` is in this group only if the stand-in offers something like CE's two `BlockerRegistry` callbacks.
- `CompTurretBarrel.cs`, `HarmonyPatches.cs`, `HarmonyPatches_RotationClamping.cs`, `HarmonyPatches_OpenTopTurret.cs`: only 8 more compile-time members, but `HarmonyPatches.cs` needs splitting first (below).

**Group C: keep CE-only, and give the standalone build its own implementation (14 files).**

- Behaviour that is a correction to CE's own turret/verb state machine: `HarmonyPatches_TargetTracking`, `_PrioritizeClosest`, `_SprayDiscipline`, `_PreserveAmmo`, `_TurretRecoil`, `_ChargeBoost`, `_SuppressionImmunity`, `TurretLightPenaltyExtension`'s patch class. Together they need 40 more members, most of them CE internals (`Retarget`, `LockRotationAndAngle`, `GetRecoilVec`, `ShiftTarget`, `IsValidTarget`, `TryStartShootSomething`, eight private/protected verb fields). A stand-in that satisfies them is a re-implementation of CE's control flow with CE's private names. In a kernel AMC owns, the turret and verb can simply call the decision code directly; that code already lives in shareable classes (`CompTurretPrioritizeClosest`, `CompTurretSprayDiscipline`, `CompTurretPreserveAmmo`, `TurretTrackingUtility`, the `Turret*Extension` defs).
- `TrajectoryWorkers.cs`: 19 more members of CE's ballistic integrator, three protected/abstract overrides and one private field. Standalone guided missiles are better written against the kernel's own flight model.
- Debug and CE-repair files: `BallisticsTelemetryOverlay`, `TurretTargetingOverlay`, `HarmonyPatches_BurstTelemetry`, `HarmonyPatches_ProjectileTracking`, `HarmonyPatches_CETacticalManagerFix` (24 more members, no gameplay). Inside the group the files lean on each other (`HarmonyPatches_PreserveAmmo` and `_SprayDiscipline` call `MapComponent_TurretTargetingOverlay`, which reads `MapComponent_BallisticsOverlay`; `BallisticsTelemetryOverlay` and `_TargetTracking` call helpers in `HarmonyPatches_TurretRecoil`; `_ProjectileTracking` calls `TrajectoryWorkerUtility`).

Checked against the dependency data: **no file outside these 14 uses anything declared in them, with one exception**, `TurretTrackingUtility` in `HarmonyPatches_TargetTracking.cs` (3 of its methods, `GetAuthoritativeBarrelRotation`, `GetAngularAcceleration`, `SyncTurretRotationFields`, are called from `CompDelayedRotation`, `CompTurretBarrel`, `CompTurretPrioritizeClosest`, `HarmonyPatches`, `HarmonyPatches_RotationClamping`, `OpenTopSeatUtility`). So the group can leave a build as a block once that one class is moved.

That check covers C# references only. Two of the 14 files also declare a class that live XML names, so the class must exist in both builds even if the rest of the file does not: `TurretLightPenaltyExtension.cs` (the `TurretLightPenaltyExtension` DefModExtension, 30 XML references; it shares the file with its CE patch class) and `TrajectoryWorkers.cs` (`VLSTrajectoryWorker`, 2 XML references as a `<trajectoryWorker>` value). Several other XML-configured extensions are read only by Group C files (`TurretTrackingExtension`, `TurretSuppressionImmunityExtension`, `TurretChargeBoostExtension`: see the "Named in" column in part 4); their classes are in shared files, so the XML loads, but nothing would act on the values in a standalone build until the kernel reads them.

### 7.2 Seams worth cutting before any kernel work

1. **Split `HarmonyPatches.cs`.** It is the `PatchAll` caller, holds the vanilla patches both builds need (8 rows in part 3), and holds the CE-by-string patches. One helper in it, `GetCurrentTargetField`, is called from 3 other files.
2. **Move `TurretTrackingUtility` out of `HarmonyPatches_TargetTracking.cs`.** Seven other files use it (six outside Group C), including three `SURFACE` files and `CompTurretBarrel`. It is the only thing that stops Group C leaving as a block. The class itself reads and writes CE turret state (`NonSnapTurretRot`, `top`, `DeltaAngle`, `NonSnapExtension.speed`, `burstWarmupTicksLeft`, `MannableComp`, `Gun`, `AttackVerb`, `Active`), so moving it also moves those members into the stand-in's required surface.
3. **Decide what `PatchAll` should see.** 21 of the 22 attribute classes target CE. In a standalone build their `typeof(...)` would resolve to stand-in types, and Harmony would throw for any target the stand-in lacks; `PatchAll` runs inside one `try/catch`, so I expect the first failure to stop the remaining classes *(inferred from how Harmony's `PatchAll` iterates; not tested)*. Either the CE-only attribute classes stay out of the standalone compile, or the bootstrap patches class by class.
4. **Replace name-based CE detection.** `CompTurretBarrel.IsCETurret` (type name contains "CE"), `GetType().Name == "CompAmmoUser"`, `FullName == "CombatExtended.CompAmmoUser"`, `Type.GetType("CombatExtended.CompAmmoUser, CombatExtended")`. With same-named stand-in types some of these become true in standalone mode and some stay false, which is worse than either answer. The loader already publishes `AmcMode.Current`; nothing in the payload reads it yet.

### 7.3 Things I did not expect

- **More of the CE dependency is reflection than API.** 44 CE members are reached only by string, 28 of them private or protected, 15 of those being fields of `Verb_LaunchProjectileCE`. `AccessTools.FieldRefAccess` and attribute patches fail loudly on a missing name; the `GetField`-by-name sites fail silently.
- **Six by-string lookups find nothing in this CE build** and already resolve to null: the type `CombatExtended.TurretTop` (so `TryPatchCETurretTop` and `Postfix_TurretTopDraw` are dead), `Building_TurretGunCE.resetTargetTicks`, `CompAmmoUser.IsReloading`, `ProjectileCE.exactRotation`, a `shotHeight` field on the verb, and `IsOperational`/`CanSetTarget` on the CE turret classes. This looks like leftover from older CE versions. There is no `#if`, no version switch and no `Traverse` use anywhere.
- **`AbsolutelyMoreCannons.ProjectilePropertiesCE` shadows the CE class of the same name.** `OpenTopShield.cs:152` (`p?.def?.projectile is ProjectilePropertiesCE props && props.explosionRadius > 0f`) therefore tests for AMC's subclass (4 `<projectile>` elements in AMC's XML), not for CE's class (128 in AMC's XML, plus every CE projectile). The helper, `IsExplosive`, then falls back to `TryGetComp<CompExplosiveCE>()`. I think CE's class was meant *(inferred from the surrounding "is this an explosive projectile" helper; not confirmed with the author)*. A stand-in type with that simple name inherits the same trap.
- **CE turrets are not `Building_TurretGun`.** `Building_TurretGunCE : Building_Turret`, `Verb_LaunchProjectileCE : Verb`, `ProjectileCE : ThingWithComps`. Through CE-typed variables the source only uses `Building_Turret`-level vanilla members (`ForcedTarget`, `Map`, `Position`, `Spawned`, `thingIDNumber`, `LabelCap`) and `Verb`-level ones (`caster`, `CurrentTarget`, `EquipmentSource`, `verbProps`, `CanHitTarget`). Many files carry a parallel `is Building_TurretGun` branch for vanilla turrets. If a stand-in turret derived from `Building_TurretGun`, both branches and both sets of vanilla patches would apply to it at once.
- **Dead or unreferenced code:** `ProjectileCE_AMCFragment` is never instantiated (no XML names it), `DelayedSmartRocketTrajectoryWorker` and `DelayedHomingTrajectoryWorker` have no XML reference, `CompTracerLine`/`CompProperties_TracerLine` appear only in `.bak` files, `using ProjectileImpactFX;` and `DevAgentBridge`'s `using CombatExtended;` bind nothing.
- **`DevAgentBridge` opens a local TCP listener (127.0.0.1:8765) from a static constructor on every game start**, with no setting, DevMode check or build flag around it, and patches `Root.Update`/`Root.OnGUI`. It is in the shareable group by the CE criterion, but it is a development tool that ships in the payload.
- **`HarmonyPatches_OpenTopTurret` patches every `DamageWorker` subclass found at startup**, so its reach already differs with and without CE installed.
- **Two files apply the same suppression patches** (`HarmonyPatches_SuppressionImmunity` by attribute, `HarmonyPatches_EnclosedTurret` by string) to `CompSuppressable.CanReactToSuppression` and `AddSuppression`.

## Appendix: accounting for every CE mention

- 39 files contain the text `CombatExtended` or `ProjectileImpactFX`. 34 of them bind CE symbols (sum of the `CE refs` column = 743). The other 5 are: `CompTurretModeSwap.cs`, `HarmonyPatches_AccuracyControl.cs`, `HarmonyPatches_EnclosedTurret.cs`, `HarmonyPatches_TurretViewTransfer.cs` (type names inside strings only) and `DevAgentBridge.cs` (unused `using`).
- `using` lines: `using CombatExtended;` in 31 files, `using CombatExtended.Compatibility;` in 3 (`CompAirburstFragments.cs`, `HarmonyPatches_OpenTopTurret.cs`, `ProjectileCE_Airburst.cs`), `using CombatExtended.Utilities;` in 1, `using ProjectileImpactFX;` in 1 (that namespace is inside `CombatExtended.dll`; nothing from it is used).
- Fully qualified `CombatExtended.` in code, 17 lines in 6 files: `CompDelayedRotation.cs:99`; `CompTurretBarrel.cs:916, 926, 1913, 1917, 1926, 1995`; `HarmonyPatches_RotationClamping.cs:19, 20, 206`; `HarmonyPatches.cs:1804, 1806, 1826, 1828, 2138`; `ProjectilePropertiesCE.cs:15`; `TrajectoryWorkers.cs:20`. Four of those files (`CompDelayedRotation.cs`, `CompTurretBarrel.cs`, `HarmonyPatches.cs`, `HarmonyPatches_RotationClamping.cs`) have no `using CombatExtended;` and rely on the qualified name.
- The remaining mentions are comments and log strings.
