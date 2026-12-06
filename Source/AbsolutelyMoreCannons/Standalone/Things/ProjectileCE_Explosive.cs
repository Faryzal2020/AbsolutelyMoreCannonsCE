using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that explodes where it lands: a vanilla explosion at the impact cell with the def's
    /// <c>explosionRadius</c>, damage def and amount. The kernel's flight puts that cell on the thing it hit, on the
    /// ground where its flight came down, or, for a wall, in the cell before the wall. With a radius of 0 it damages what
    /// it hits, as a bullet does. Fragments and secondary damage come in a later phase.
    /// </summary>
    public class ProjectileCE_Explosive : ProjectileCE
    {
        /// <summary>
        /// Ticks left before a projectile that has landed with a delayed fuse explodes; 0 when no countdown is running.
        /// The kernel has no delayed fuse yet, so this stays 0.
        /// </summary>
        public int ticksToDetonation;

        public override void Impact(Thing hitThing)
        {
            if (def.projectile.explosionRadius > 0f)
            {
                Explode();
            }
            else
            {
                DamageHitThing(hitThing);
            }

            base.Impact(hitThing);
        }

        /// <summary>The vanilla explosion of this projectile at its impact cell.</summary>
        private void Explode()
        {
            Map map = Map;
            if (map == null)
            {
                return;
            }

            IntVec3 cell = Position.IsValid && Position.InBounds(map) ? Position : ExactPosition.ToIntVec3();
            ProjectileProperties props = def.projectile;
            GenExplosionCE.DoExplosion(cell, map, props.explosionRadius, DamageDef, launcher,
                damAmount: Mathf.RoundToInt(DamageAmount),
                armorPenetration: PenetrationAmount,
                explosionSound: props.soundExplode,
                weapon: equipmentDef,
                projectile: def,
                intendedTarget: intendedTargetThing,
                postExplosionSpawnThingDef: props.postExplosionSpawnThingDef,
                postExplosionSpawnChance: props.postExplosionSpawnChance,
                postExplosionSpawnThingCount: props.postExplosionSpawnThingCount,
                postExplosionGasType: props.postExplosionGasType,
                applyDamageToExplosionCellsNeighbors: props.applyDamageToExplosionCellsNeighbors,
                preExplosionSpawnThingDef: props.preExplosionSpawnThingDef,
                preExplosionSpawnChance: props.preExplosionSpawnChance,
                preExplosionSpawnThingCount: props.preExplosionSpawnThingCount,
                chanceToStartFire: props.explosionChanceToStartFire,
                damageFalloff: props.explosionDamageFalloff);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref ticksToDetonation, "ticksToDetonation");
        }
    }
}
