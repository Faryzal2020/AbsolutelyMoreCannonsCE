using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// An explosive filler (AMC's APHE, SAP and HEAT shells; R-CE 4): on the shell's impact a second explosion, separate
    /// from the projectile's own, with the comp's radius (<c>explosiveRadius</c>), damage (<c>damageAmountBase</c>) and
    /// damage def (<c>explosiveDamageType</c>, Bomb when none). <see cref="ProjectileCE.ExplodeOnImpact"/> calls
    /// <see cref="Explode"/>.
    /// </summary>
    public class CompExplosiveCE : ThingComp
    {
        public CompProperties_ExplosiveCE Props => (CompProperties_ExplosiveCE)props;

        /// <summary>
        /// The comp's explosion at <paramref name="cell"/> (<see cref="GenExplosionCE.DoExplosion"/>): its radius, damage
        /// and damage def, penetration <see cref="Penetration.ExplosionToVanilla"/> of its damage, vanilla's falloff, the
        /// damage def's propagation speed, the comp's <c>screenShakeFactor</c> and <c>applyDamageToExplosionCellsNeighbors</c>;
        /// <paramref name="direction"/> as vanilla's (the side a shell came from when it bursts in a wall's cell). A
        /// <c>damageAmountBase</c> below 0 takes the damage def's default damage and penetration, as vanilla does.
        /// Nothing when the comp's radius is 0 or less, or there is no map. <paramref name="ignoredThings"/> take no damage (the
        /// corpse of a pawn the shell's hit killed, as with Combat Extended). <paramref name="scale"/> multiplies the radius
        /// (kept under the game's largest radial pattern), the damage and the penetration (a detonating ammo stack,
        /// <see cref="AmmoBurning"/>); at 1 every value is the comp's own.
        /// </summary>
        public void Explode(Thing instigator, IntVec3 cell, Map map, float? direction = null, ThingDef weapon = null,
            ThingDef projectile = null, Thing intendedTarget = null, System.Collections.Generic.List<Thing> ignoredThings = null, float scale = 1f)
        {
            CompProperties_ExplosiveCE p = Props;
            if (map == null || p.explosiveRadius <= 0f)
            {
                return;
            }

            DamageDef damageDef = p.explosiveDamageType ?? DamageDefOf.Bomb;
            int damage = p.damageAmountBase < 0f ? -1 : Mathf.RoundToInt(Penetration.ScaleDamage(p.damageAmountBase));
            float penetration = p.damageAmountBase < 0f ? -1f : Penetration.ExplosionToVanilla(p.damageAmountBase);
            float radius = p.explosiveRadius;
            if (scale != 1f)
            {
                radius = Mathf.Min(radius * scale, GenRadial.MaxRadialPatternRadius - 1f);
                if (damage >= 0)
                {
                    damage = Mathf.RoundToInt(Penetration.ScaleDamage(p.damageAmountBase) * scale);
                    penetration *= scale;
                }
            }

            GenExplosionCE.DoExplosion(cell, map, radius, damageDef, instigator,
                damAmount: damage,
                armorPenetration: penetration,
                weapon: weapon,
                projectile: projectile,
                intendedTarget: intendedTarget,
                applyDamageToExplosionCellsNeighbors: p.applyDamageToExplosionCellsNeighbors,
                damageFalloff: true,
                direction: direction,
                propagationSpeed: damageDef.expolosionPropagationSpeed,
                screenShakeFactor: p.screenShakeFactor,
                ignoredThings: ignoredThings);
        }
    }
}
