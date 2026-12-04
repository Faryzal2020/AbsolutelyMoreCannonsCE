using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Ammunition helpers for shared code.</summary>
    public static class AmmoUtility
    {
        /// <summary>
        /// Armour penetration of a projectile's explosion: vanilla's penetration for the projectile's properties
        /// (its own value, else its damage def's default). Conversion to the kernel's armour scale comes later.
        /// </summary>
        public static float GetExplosionArmorPenetration(this ProjectileProperties props)
        {
            return props == null ? 0f : props.GetArmorPenetration();
        }
    }
}
