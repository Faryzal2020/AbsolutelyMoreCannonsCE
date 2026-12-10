using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// The conversion constants between the numbers AMC's XML carries (Combat Extended's units) and vanilla's combat:
    /// the values of the one <c>CombatTuningDef</c>, <c>AMC_CombatTuning</c> (Standalone/Defs/AMC_CombatTuning.xml).
    /// No game type: the pure rules read <see cref="Current"/>, which asks <see cref="Source"/> (set by the Standalone
    /// payload's bootstrap to a lookup of the def) and falls back to <see cref="Defaults"/> when there is no source or the
    /// def database holds no such def (the unit tests, or a game before its defs are loaded).
    /// </summary>
    public sealed class CombatTuning
    {
        /// <summary>Vanilla armour penetration per mm RHA of a sharp round.</summary>
        public float sharpPenetrationScale = 0.05f;

        /// <summary>Vanilla armour penetration per MPa of a blunt hit.</summary>
        public float bluntPenetrationScale = 0.01f;

        /// <summary>Multiplier on every damage amount.</summary>
        public float damageScale = 1f;

        /// <summary>Multiplier on the spread disc of every shot (on top of the settings, the override comp and the FCS).</summary>
        public float spreadScale = 1f;

        /// <summary>A projectile's XML speed is in cells per second (Combat Extended's unit); false: cells per 100 ticks (vanilla's).</summary>
        public bool speedIsCellsPerSecond = true;

        /// <summary>
        /// Multiplier on a kernel projectile's Bullet hit on a building: Combat Extended's building factor for vanilla's
        /// Bullet damage type (0.25; vanilla's own is 1, and vanilla's def is left as it is). 1 turns it off.
        /// </summary>
        public float bulletBuildingDamageFactor = 0.25f;

        /// <summary>
        /// Multiplier on a kernel projectile's Bullet hit on a plant: Combat Extended's plant factor for vanilla's
        /// Bullet damage type (0.25; vanilla's own is 1, and vanilla's def is left as it is). 1 turns it off.
        /// </summary>
        public float bulletPlantDamageFactor = 0.25f;

        /// <summary>
        /// Multiplier on a Flame hit's damage to an AMC ammo stack. Combat Extended patches vanilla's fire damage globally;
        /// the kernel applies the extra fire damage to its own stacks only so they cook off at CE's rate (TODO 136).
        /// </summary>
        public float ammoFireDamageMultiplier = 1.9f;

        /// <summary>Multiplier on the damage an AMC hit deals to a pawn after the kernel's armour resolver (TODO 115).</summary>
        public float pawnHitDamageScale = 1.25f;

        /// <summary>Share of a stopped hit's damage that reaches the flesh as blunt trauma (TODO 115).</summary>
        public float behindArmorTraumaFactor = 0.25f;

        /// <summary>Share of damage past a body part's hit points carried to its parent part (TODO 115).</summary>
        public float overkillCarryShare = 0.75f;

        /// <summary>Falloff of a direct HE hit to a neighbouring body part (TODO 115).</summary>
        public float heNeighbourFalloff = 0.5f;

        /// <summary>
        /// What vanilla's Wall multiplies an AMC explosion's damage by, in place of its own <c>damageMultipliers</c> entry
        /// for the explosion's damage def (vanilla's Wall: Bomb 2, Thump 2). Combat Extended removes those entries, so 1;
        /// 2 gives vanilla's for Bomb.
        /// </summary>
        public float explosionWallMultiplier = 1f;

        /// <summary>The values a game without the def, and the tests, use.</summary>
        public static readonly CombatTuning Defaults = new CombatTuning();

        /// <summary>Where <see cref="Current"/> looks first; null or returning null means <see cref="Defaults"/>.</summary>
        public static Func<CombatTuning> Source;

        /// <summary>The constants in force.</summary>
        public static CombatTuning Current => Source?.Invoke() ?? Defaults;
    }
}
