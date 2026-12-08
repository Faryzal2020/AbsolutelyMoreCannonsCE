using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// AMC's explosions without Combat Extended: vanilla's explosion (<see cref="GenExplosion.DoExplosion"/>) with every
    /// parameter vanilla 1.7's has, marked as AMC's (<see cref="KernelExplosions"/>: Combat Extended's view of vanilla's
    /// Wall, the tuning's <c>explosionWallMultiplier</c>). Its falloff is vanilla's (phase 5 plan, question 6).
    /// </summary>
    public static class GenExplosionCE
    {
        /// <summary>
        /// Makes a vanilla explosion and marks it as AMC's. The parameters up to <paramref name="height"/> are the ones
        /// shared code passes (Combat Extended's order); <paramref name="height"/> (height of the blast above ground) has no
        /// meaning in the kernel's flat world and is ignored. The rest are vanilla 1.7's, with vanilla's defaults (a
        /// projectile passes its own: <see cref="ProjectileCE.ExplodeOnImpact"/>). <paramref name="damAmount"/> below 0
        /// takes the damage def's default damage and penetration, as vanilla does; otherwise an
        /// <paramref name="armorPenetration"/> below 0 is <see cref="Penetration.ExplosionToVanilla"/> of the damage (where
        /// vanilla takes 0.015 × the damage).
        /// </summary>
        public static void DoExplosion(IntVec3 center, Map map, float radius, DamageDef damType, Thing instigator,
            int damAmount = -1, float armorPenetration = -1f, SoundDef explosionSound = null, ThingDef weapon = null,
            ThingDef projectile = null, Thing intendedTarget = null, ThingDef postExplosionSpawnThingDef = null,
            float postExplosionSpawnChance = 0f, int postExplosionSpawnThingCount = 1, GasType? postExplosionGasType = null,
            bool applyDamageToExplosionCellsNeighbors = false, ThingDef preExplosionSpawnThingDef = null,
            float preExplosionSpawnChance = 0f, int preExplosionSpawnThingCount = 1, float chanceToStartFire = 0f,
            bool damageFalloff = false, bool doVisualEffects = true, bool doSoundEffects = true, float height = 0f,
            float? postExplosionGasRadiusOverride = null, int postExplosionGasAmount = 255, float? direction = null,
            List<Thing> ignoredThings = null, FloatRange? affectedAngle = null, float propagationSpeed = 1f,
            float excludeRadius = 0f, ThingDef postExplosionSpawnThingDefWater = null, float screenShakeFactor = 1f,
            SimpleCurve flammabilityChanceCurve = null, List<IntVec3> overrideCells = null,
            ThingDef postExplosionSpawnSingleThingDef = null, ThingDef preExplosionSpawnSingleThingDef = null)
        {
            if (map == null || damType == null || !center.InBounds(map))
            {
                return;
            }

            if (damAmount >= 0 && armorPenetration < 0f)
            {
                armorPenetration = Penetration.ExplosionToVanilla(damAmount);
            }

            // Keep large-radius blasts responsive without altering damage radii or effects:
            // cap per-cell filth/thing spawns at ~350 cells and skip per-cell BlastDry flecks when custom explosionEffect handles visuals.
            if (radius >= 15f)
            {
                if (postExplosionSpawnThingDef != null && postExplosionSpawnChance > 0f)
                {
                    float maxChanceForBudget = 350f / Mathf.Max(1f, Mathf.PI * radius * radius);
                    postExplosionSpawnChance = Mathf.Min(postExplosionSpawnChance, maxChanceForBudget);
                }

                if (radius >= 22f && projectile?.projectile?.explosionEffect != null)
                {
                    doVisualEffects = false;
                }
            }

            GenExplosion.DoExplosion(center, map, radius, damType, instigator,
                damAmount: damAmount,
                armorPenetration: armorPenetration,
                explosionSound: explosionSound,
                weapon: weapon,
                projectile: projectile,
                intendedTarget: intendedTarget,
                postExplosionSpawnThingDef: postExplosionSpawnThingDef,
                postExplosionSpawnChance: postExplosionSpawnChance,
                postExplosionSpawnThingCount: postExplosionSpawnThingCount,
                postExplosionGasType: postExplosionGasType,
                postExplosionGasRadiusOverride: postExplosionGasRadiusOverride,
                postExplosionGasAmount: postExplosionGasAmount,
                applyDamageToExplosionCellsNeighbors: applyDamageToExplosionCellsNeighbors,
                preExplosionSpawnThingDef: preExplosionSpawnThingDef,
                preExplosionSpawnChance: preExplosionSpawnChance,
                preExplosionSpawnThingCount: preExplosionSpawnThingCount,
                chanceToStartFire: chanceToStartFire,
                damageFalloff: damageFalloff,
                direction: direction,
                ignoredThings: ignoredThings,
                affectedAngle: affectedAngle,
                doVisualEffects: doVisualEffects,
                propagationSpeed: propagationSpeed,
                excludeRadius: excludeRadius,
                doSoundEffects: doSoundEffects,
                postExplosionSpawnThingDefWater: postExplosionSpawnThingDefWater,
                screenShakeFactor: screenShakeFactor,
                flammabilityChanceCurve: flammabilityChanceCurve,
                overrideCells: overrideCells,
                postExplosionSpawnSingleThingDef: postExplosionSpawnSingleThingDef,
                preExplosionSpawnSingleThingDef: preExplosionSpawnSingleThingDef);
            KernelExplosions.MarkNewest(center, map, radius, damType);
        }
    }
}
