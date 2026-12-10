namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Combat Extended's armour units (sharp: mm RHA; blunt: MPa) to vanilla's armour penetration and back, through the
    /// tuning's constants (sharp × 0.05, blunt × 0.01 by default: vanilla power armour's 1.06 / 0.45 is about CE's
    /// 20 mm / 45 MPa).
    /// </summary>
    public static class Penetration
    {
        /// <summary>Vanilla armour penetration of a sharp round of <paramref name="mm"/> mm RHA.</summary>
        public static float SharpToVanilla(float mm) => mm * CombatTuning.Current.sharpPenetrationScale;

        /// <summary>Vanilla armour penetration of a blunt hit of <paramref name="mpa"/> MPa.</summary>
        public static float BluntToVanilla(float mpa) => mpa * CombatTuning.Current.bluntPenetrationScale;

        /// <summary>The mm RHA a vanilla armour penetration (or armour rating) stands for; 0 when the constant is 0.</summary>
        public static float VanillaToSharpMm(float ap)
        {
            float scale = CombatTuning.Current.sharpPenetrationScale;
            return scale > 0f ? ap / scale : 0f;
        }

        /// <summary>The MPa a vanilla blunt armour penetration (or armour rating) stands for; 0 when the constant is 0.</summary>
        public static float VanillaToBluntMpa(float ap)
        {
            float scale = CombatTuning.Current.bluntPenetrationScale;
            return scale > 0f ? ap / scale : 0f;
        }

        /// <summary>An explosion's penetration in MPa: 0.4 × its damage (R-CE 4).</summary>
        public static float ExplosionPenetrationMpa(float damage) => 0.4f * damage;

        /// <summary>
        /// The vanilla armour penetration of an AMC explosion of <paramref name="damage"/> (CE's numbers): its
        /// <see cref="ExplosionPenetrationMpa"/> through <see cref="BluntToVanilla"/>.
        /// </summary>
        public static float ExplosionToVanilla(float damage) => BluntToVanilla(ExplosionPenetrationMpa(damage));

        /// <summary>
        /// The factor on an AMC explosion's damage at a cell held by vanilla's Wall whose own <c>damageMultipliers</c>
        /// entry for the explosion's damage def is <paramref name="wallOwn"/> (Bomb: 2): the tuning's
        /// <c>explosionWallMultiplier</c> in its place (vanilla's game multiplies by the wall's own entry afterwards);
        /// 1 when the wall has no entry for the def (0 or less).
        /// </summary>
        public static float ExplosionWallFactor(float wallOwn)
            => wallOwn > 0f ? CombatTuning.Current.explosionWallMultiplier / wallOwn : 1f;

        /// <summary>
        /// The factor on an AMC explosion's damage to one thing: <see cref="BuildingFactor"/> for an explosion of vanilla's
        /// Bullet damage type on a building (Combat Extended's 0.25 for Bullet reaches explosions too), times
        /// <see cref="ExplosionWallFactor"/> of the thing's own multiplier when it is vanilla's Wall (<paramref name="wallOwn"/>;
        /// 0 for any other thing).
        /// </summary>
        public static float ExplosionThingFactor(bool bulletDamage, bool building, float wallOwn)
            => BuildingFactor(bulletDamage, building) * ExplosionWallFactor(wallOwn);

        /// <summary>
        /// A projectile hit's vanilla armour penetration: for a <see cref="ArmourKind.Sharp"/> damage def the round's
        /// <paramref name="sharpMm"/> through <see cref="SharpToVanilla"/>, for a <see cref="ArmourKind.Blunt"/> one its
        /// <paramref name="bluntMpa"/> through <see cref="BluntToVanilla"/>; when that field is not set (0 or less), or the
        /// def has neither category, <paramref name="vanillaOwn"/> (vanilla's value for the projectile).
        /// </summary>
        public static float HitToVanilla(ArmourKind kind, float sharpMm, float bluntMpa, float vanillaOwn)
        {
            if (kind == ArmourKind.Sharp && sharpMm > 0f) return SharpToVanilla(sharpMm);
            if (kind == ArmourKind.Blunt && bluntMpa > 0f) return BluntToVanilla(bluntMpa);
            return vanillaOwn;
        }

        /// <summary>
        /// The vanilla armour penetration of a secondary damage entry (R-CE 5): an explosive def carries 0.8 × its
        /// <paramref name="amount"/> in MPa (<see cref="BluntToVanilla"/>), a sharp one the primary hit's
        /// <paramref name="primaryVanilla"/>, any other none.
        /// </summary>
        public static float SecondaryToVanilla(bool explosive, bool sharp, float amount, float primaryVanilla)
        {
            if (explosive) return BluntToVanilla(0.8f * amount);
            return sharp ? primaryVanilla : 0f;
        }

        /// <summary>
        /// The extra factor on a hit's damage for what it hit: the tuning's <c>bulletBuildingDamageFactor</c> for a hit of
        /// vanilla's Bullet damage type on a building (Combat Extended's building factor for that type; vanilla's own
        /// factor, 1, still applies on top), 1 for anything else.
        /// </summary>
        public static float BuildingFactor(bool bulletDamage, bool building)
            => bulletDamage && building ? CombatTuning.Current.bulletBuildingDamageFactor : 1f;

        /// <summary>
        /// The extra factor on a hit's damage for a plant: the tuning's <c>bulletPlantDamageFactor</c> for a hit of
        /// vanilla's Bullet damage type on a plant (Combat Extended's plant factor for that type; vanilla's own factor,
        /// 1, still applies on top), 1 for anything else.
        /// </summary>
        public static float PlantFactor(bool bulletDamage, bool plant)
            => bulletDamage && plant ? CombatTuning.Current.bulletPlantDamageFactor : 1f;

        /// <summary>A damage amount in CE's numbers times the tuning's <c>damageScale</c>.</summary>
        public static float ScaleDamage(float amount) => amount * CombatTuning.Current.damageScale;
    }

    /// <summary>The armour category of a damage def, as the conversion needs it (vanilla's Sharp, Blunt, or another).</summary>
    public enum ArmourKind
    {
        None,
        Sharp,
        Blunt,
    }
}
