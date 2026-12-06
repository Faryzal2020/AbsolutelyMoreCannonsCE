using AbsolutelyMoreCannons.Standalone.Combat;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Ammunition helpers for shared code.</summary>
    public static class AmmoUtility
    {
        /// <summary>
        /// Vanilla armour penetration of a projectile's explosion: Combat Extended's blast penetration, 0.4 MPa per point of
        /// the projectile's damage (<see cref="Penetration.ExplosionPenetrationMpa"/>, R-CE 4), through the tuning's blunt
        /// constant (<see cref="Penetration.BluntToVanilla"/>).
        /// </summary>
        public static float GetExplosionArmorPenetration(this ProjectileProperties props)
        {
            return props == null ? 0f : Penetration.BluntToVanilla(Penetration.ExplosionPenetrationMpa(props.GetDamageAmount((Thing)null)));
        }
    }
}
