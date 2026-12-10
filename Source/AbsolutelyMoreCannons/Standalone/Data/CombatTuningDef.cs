using Verse;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// The combat model's conversion constants without Combat Extended (Standalone/Defs/AMC_CombatTuning.xml, one def,
    /// <c>AMC_CombatTuning</c>). The pure rules read them through <see cref="CombatTuning.Current"/>, which
    /// <see cref="Lookup"/> serves (set by <see cref="StandaloneBootstrap"/>); a game whose def database holds no such
    /// def gets <see cref="CombatTuning.Defaults"/>, the same numbers as below.
    /// </summary>
    public class CombatTuningDef : Def
    {
        public const string DefName = "AMC_CombatTuning";

        public float sharpPenetrationScale = 0.05f;
        public float bluntPenetrationScale = 0.01f;
        public float damageScale = 1f;
        public float spreadScale = 1f;
        public bool speedIsCellsPerSecond = true;
        public float bulletBuildingDamageFactor = 0.25f;
        public float bulletPlantDamageFactor = 0.25f;
        public float ammoFireDamageMultiplier = 1.9f;
        public float pawnHitDamageScale = 1.25f;
        public float behindArmorTraumaFactor = 0.25f;
        public float overkillCarryShare = 0.75f;
        public float heNeighbourFalloff = 0.5f;
        public float explosionWallMultiplier = 1f;

        // Built on first use; a play data reload makes a new def, so a new one.
        private CombatTuning tuning;

        public CombatTuning Tuning => tuning ??= new CombatTuning
        {
            sharpPenetrationScale = sharpPenetrationScale,
            bluntPenetrationScale = bluntPenetrationScale,
            damageScale = damageScale,
            spreadScale = spreadScale,
            speedIsCellsPerSecond = speedIsCellsPerSecond,
            bulletBuildingDamageFactor = bulletBuildingDamageFactor,
            bulletPlantDamageFactor = bulletPlantDamageFactor,
            ammoFireDamageMultiplier = ammoFireDamageMultiplier,
            pawnHitDamageScale = pawnHitDamageScale,
            behindArmorTraumaFactor = behindArmorTraumaFactor,
            overkillCarryShare = overkillCarryShare,
            heNeighbourFalloff = heNeighbourFalloff,
            explosionWallMultiplier = explosionWallMultiplier,
        };

        private static CombatTuning cachedLookup;

        /// <summary>Clears the cached <c>AMC_CombatTuning</c> lookup so the next read resolves the live def database.</summary>
        public static void ResetCache() => cachedLookup = null;

        /// <summary>The current def's values, or null when the def database holds none (CombatTuning then uses its defaults).</summary>
        public static CombatTuning Lookup()
        {
            if (cachedLookup != null)
            {
                return cachedLookup;
            }

            CombatTuningDef def = DefDatabase<CombatTuningDef>.GetNamedSilentFail(DefName);
            if (def == null)
            {
                return null;
            }

            cachedLookup = def.Tuning;
            return cachedLookup;
        }
    }
}
