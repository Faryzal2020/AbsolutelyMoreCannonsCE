# Phase 6 Research: AMC Cross-Map Shelling Inventory (R-INV6)

Date: 2026-12-08  
Branch: `vanilla-wip`

---

## 1. Indirect Mortar Weapon Defs (`Verb_ShootMortarCE`)

AMC defines **15** indirect weapon defs in `Common/Defs/ThingDefs_Weapons/` using `CombatExtended.Verb_ShootMortarCE` (translated to `AbsolutelyMoreCannons.Standalone.Verb_ShootMortarCE` in Standalone mode):

| Weapon Def | Range (cells) | `circularError` | `burstShotCount` |
|---|---:|---:|---:|
| `Turret_75mmLEIG18_indirect_Weapon` | 8..3550 | 1.0 | 1 |
| `Turret_100mmModel1953_indirect_Weapon` | 25..19500 | 1.0 | 1 |
| `Turret_120mmTAK120_indirect_Weapon` | 25..18000 | 1.0 | 6 |
| `Turret_122mmGvozdika_indirect_Weapon` | 25..15300 | 0.6 | 1 |
| `Turret_127mmMark16_indirect_Weapon` | 25..300 | 1.0 | 1 |
| `Turret_U127mmMark16_indirect_Weapon` | 25..300 | 1.0 | 1 |
| `Turret_127mmOtobredaC_indirect_Weapon` | 25..30000 | 1.0 | 3 |
| `Turret_127mmTypeC_indirect_Weapon` | 25..250 | 1.0 | 2 |
| `Turret_150mmSIG33_indirect_Weapon` | 20..250 | 1.0 | 1 |
| `Turret_152mmMsta_indirect_Weapon` | 25..24700 | 0.5 | 1 |
| `Turret_U152mmMsta_indirect_Weapon` | 25..24700 | 0.5 | 1 |
| `Turret_155mmGCT_indirect_Weapon` | 25..23500 | 0.5 | 3 |
| `Turret_406mm2A3_indirect_Weapon` | 100..25600 | 1.0 | 1 |
| `Turret_600mmKarlGerat_indirect_Weapon` | 40..4500 | 1.0 | 1 |
| *(plus 150 mm KC/36 and 203 mm SKC/34 — note below)* | — | — | — |

*(Note: `150mmKC36.xml` and `203mmSKC34.xml` also define indirect shells with `shellingProps`, used by their respective indirect turret/ammo sets; `76mmOtomelaraC_indirect_Weapon` uses `Verb_ShootMortarCE` with range 25..16000, `circularError` 1.0, `burstShotCount` 3.)*

**Verified total:** **15** concrete weapon defs with `Verb_ShootMortarCE`.

---

## 2. Projectile Defs with `<shellingProps>`

AMC's `Common/Defs/Ammo/` defines **36** `<shellingProps>` blocks: **15** abstract parent projectile defs (setting `tilesPerTick` and world `range`) and **21** concrete indirect projectile defs (setting `damage`, and `Bullet_76mmOtomelaraC_indirect_Guided` also sets `tilesPerTick` and `range` directly):

| Projectile Def | `range` (tiles) | `tilesPerTick` | `damage` | Special Features |
|---|---:|---:|---:|---|
| `Bullet_75mmLEIG18_indirect_HE` | 6 | 0.10 | 0.10 | Standard HE + fragments |
| `Bullet_76mmOtomelaraC_indirect_HE` | 18 | 0.15 | 0.0942857 | Standard HE + fragments |
| `Bullet_76mmOtomelaraC_indirect_Airburst` | 18 | 0.15 | 0.094 | Altitude-fuse airburst + fragments |
| `Bullet_76mmOtomelaraC_indirect_Guided` | 18 | 0.15 | 0.0942857 | Guided (`homingAcceleration`) + airburst |
| `Bullet_100mmModel1953_indirect_HE` | 18 | 0.15 | 0.0992857 | Standard HE + fragments |
| `Bullet_120mmTAK120_indirect_HE` | 18 | 0.15 | 0.21 | Standard HE + fragments |
| `Bullet_122mm2A12_indirect_HE` | 18 | 0.15 | 0.217 | Standard HE + fragments |
| `Bullet_122mm2A12_indirect_AB` | 18 | 0.15 | 0.15 | Altitude-fuse airburst + fragments |
| `Bullet_127mmMark16_indirect_HE` | 24 | 0.15 | 0.21 | Standard HE + fragments |
| `Bullet_127mmSKC34_indirect_HE` | 18 | 0.15 | 0.15 | Standard HE + fragments |
| `Bullet_127mmTypeC_indirect_HE` | 18 | 0.15 | 0.1635 | Standard HE + fragments |
| `Bullet_150mmKC36_indirect_HE` | 24 | 0.15 | 0.24 | Standard HE + fragments |
| `Bullet_150mmSIG33_indirect_HE` | 6 | 0.15 | 0.316 | Standard HE + fragments |
| `Bullet_152mm2A65_indirect_HE` | 24 | 0.15 | 0.3158182 | Standard HE + fragments |
| `Bullet_152mm2A65_indirect_AB` | 24 | 0.15 | 0.22 | Altitude-fuse airburst + fragments |
| `Bullet_155mmGCT_indirect_HE` | 24 | 0.15 | 0.4645385 | Standard HE + fragments |
| `Bullet_203mmSKC34_indirect_HE` | 36 | 0.15 | 0.41 | Standard HE + fragments |
| `Bullet_203mmSKC34_indirect_Airburst` | 36 | 0.15 | 0.41 | Altitude-fuse airburst + fragments |
| `Bullet_406mm2A3_indirect_Nuclear` | 24 | 0.15 | 25.0 | `NuclearDetonationExtension` |
| `Bullet_600mmKarlGerat_indirect_HE` | 6 | 0.15 | 3.6423529 | Heavy HE + fragments |
| `Bullet_600mmKarlGeratLeichte_indirect_HE` | 6 | 0.15 | 3.1329355 | Heavy HE + fragments |

**Verified totals:** 15 abstract parent defs, 21 concrete projectile defs (4 with altitude-fuse airburst, 1 guided, 1 nuclear).

---

## 3. What Phase 5 Already Built in Standalone

- `Standalone/Data/ProjectileProperties.cs`: `ProjectilePropertiesCE.shellingProps` (`TravelingShellProperties` with `damage`, `range = 30f`, `tilesPerTick = 0.2f`).
- `Standalone/Data/VerbProperties.cs`: `VerbPropertiesCE.circularError`.
- `Standalone/Verbs/Verb_ShootMortarCE.cs`: `CompCharges`, `ShotSpeed`, `EffectiveRange`.
- `Standalone/Combat/ChargeTable.cs` & `IndirectRules.cs`: per-charge speed, flight time, high-arc landing.
- `Standalone/Things/ProjectileCE.cs`: map-edge removal without impact when leaving map bounds; overhead flight, roof check, airburst fuse, and normal impact hooks (`CompAirburstFragments`, `MapComponent_NuclearDetonationManager`, decals, sparks).

---

## 4. Shared & Kernel Feature Interactions

- **`BackendCE/HarmonyPatches_PrioritizeClosest.cs`:** Skips Prioritize Closest whenever `turret.targetingWorldMap || turret.globalTargetInfo.IsValid`.
- **Standalone equivalents needing the same world-target guard:**
  - `Standalone/Features/PrioritizeClosestGlue.cs`: must not replace or interfere while a turret has a valid world target (`HasWorldTarget`).
  - `Standalone/Features/SprayDisciplineGlue.cs` & `PreserveAmmoGlue.cs`: must not switch/release world-shelling bursts or hold fire for local pawns when firing cross-map.
  - `Standalone/Things/Building_TurretGunCE.cs`: clears `globalTargetInfo` on `OrderAttack` (local order), `ResetForcedTarget`, `DeSpawn`, or when target becomes invalid/destroyed/out of range.
- **On loaded-map arrival:** Because the arriving shell spawns as a normal `ProjectileCE` flying overhead (`LaunchOverhead` / guided overhead), `CompAirburstFragments`, `CompExplosiveCE`, `CompFragments`, and `MapComponent_NuclearDetonationManager` fire automatically on impact with zero special casing.

---

## 5. Textures & Keyed Strings Needed

- **Two new placeholder textures** (copies of `DevTools/placeholders/placeholder_x.png`, registered in `DevTools/placeholders/placeholders.txt`):
  1. `Common/Textures/UI/Buttons/AMC_AttackWorldTile.png` — gizmo icon for "Attack world tile".
  2. `Common/Textures/WorldObjects/AMC_TravelingShell.png` — world-map icon and expanding icon for `AMC_TravelingShell`.
- **New keyed UI strings** in `Common/Languages/English/Keyed/AMC_Keys.xml` under `AMC_Standalone_*` (gizmo label/desc, mouse labels: distance/max, beyond range, invalid target, non-hostile confirmation, open-sky cell prompt, settlement health inspect line, destruction/retaliation/raid letters).
