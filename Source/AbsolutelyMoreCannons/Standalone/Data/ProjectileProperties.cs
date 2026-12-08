using System;
using System.Collections.Generic;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Projectile data for AMC's shells and bullets. AMC's XML writes these as
    /// &lt;projectile Class="CombatExtended.ProjectilePropertiesCE"&gt;. Defaults match Combat Extended where a def that
    /// omits the field relies on them.
    /// </summary>
    public class ProjectilePropertiesCE : ProjectileProperties
    {
        public float armorPenetrationSharp;
        public float armorPenetrationBlunt;
        public List<SecondaryDamage> secondaryDamage = new List<SecondaryDamage>();

        /// <summary>How the shell behaves when it flies off the map to another world tile; null when it cannot.</summary>
        public TravelingShellProperties shellingProps;

        public float gravityFactor = 1f;
        public float aimHeightOffset;
        public bool castShadow = true;
        public float suppressionFactor = 1f;
        public float dangerFactor = 1f;

        public FloatRange ballisticCoefficient = new FloatRange(1f, 1f);
        public FloatRange mass = new FloatRange(1f, 1f);
        public FloatRange diameter = new FloatRange(1f, 1f);
        public int? tickToTruePos;

        /// <summary>Flight-path class (AMC's own trajectory workers); null for the default flight path.</summary>
        public Type trajectoryWorker;

        public bool dropsCasings;
        // Def names looked up when a casing is dropped, not cross-references: the loader never resolves them.
        public string casingMoteDefname;
        public string casingFilthDefname;

        /// <summary>Multiplier on the damage this projectile deals to shields (Combat Extended's default 1).</summary>
        public float shieldDamageMultiplier = 1f;
    }

    /// <summary>Extra damage a projectile deals on impact, after its main damage.</summary>
    public class SecondaryDamage
    {
        public DamageDef def;
        public int amount;

        /// <summary>The chance that this entry is applied (and, as with Combat Extended, the entries after it); 1 by default.</summary>
        public float chance = 1f;
    }

    /// <summary>A shell that leaves the map towards another world tile.</summary>
    public class TravelingShellProperties
    {
        public float damage;
        // Same defaults as Combat Extended, so defs that omit them read the same.
        public float range = 30f;
        public float tilesPerTick = 0.2f;
    }
}
