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

        /// <summary>An explosion's penetration in MPa: 0.4 × its damage (R-CE 4).</summary>
        public static float ExplosionPenetrationMpa(float damage) => 0.4f * damage;
    }
}
