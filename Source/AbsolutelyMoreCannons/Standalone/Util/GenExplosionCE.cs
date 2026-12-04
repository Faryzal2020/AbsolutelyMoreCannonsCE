using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Explosions for shared code: the kernel uses vanilla's explosion with the radius and damage it is given.</summary>
    public static class GenExplosionCE
    {
        /// <summary>
        /// Makes a vanilla explosion. Parameters are the ones shared code passes; <paramref name="height"/> (height of the
        /// blast above ground) has no meaning in the kernel's flat world and is ignored.
        /// </summary>
        public static void DoExplosion(IntVec3 center, Map map, float radius, DamageDef damType, Thing instigator,
            int damAmount = -1, float armorPenetration = -1f, SoundDef explosionSound = null, ThingDef weapon = null,
            ThingDef projectile = null, Thing intendedTarget = null, ThingDef postExplosionSpawnThingDef = null,
            float postExplosionSpawnChance = 0f, int postExplosionSpawnThingCount = 1, GasType? postExplosionGasType = null,
            bool applyDamageToExplosionCellsNeighbors = false, ThingDef preExplosionSpawnThingDef = null,
            float preExplosionSpawnChance = 0f, int preExplosionSpawnThingCount = 1, float chanceToStartFire = 0f,
            bool damageFalloff = false, bool doVisualEffects = true, bool doSoundEffects = true, float height = 0f)
        {
            if (map == null || damType == null || !center.InBounds(map))
            {
                return;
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
                applyDamageToExplosionCellsNeighbors: applyDamageToExplosionCellsNeighbors,
                preExplosionSpawnThingDef: preExplosionSpawnThingDef,
                preExplosionSpawnChance: preExplosionSpawnChance,
                preExplosionSpawnThingCount: preExplosionSpawnThingCount,
                chanceToStartFire: chanceToStartFire,
                damageFalloff: damageFalloff,
                doVisualEffects: doVisualEffects,
                doSoundEffects: doSoundEffects);
        }
    }
}
