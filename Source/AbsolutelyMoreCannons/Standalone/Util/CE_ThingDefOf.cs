using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Defs shared code names directly. Looked up by name on each use rather than bound as a [DefOf], so a missing
    /// stand-in def gives null here instead of a load error, and a play-data reload is picked up.
    /// </summary>
    public static class CE_ThingDefOf
    {
        /// <summary>The large fragment projectile (a stand-in def in Standalone mode).</summary>
        public static ThingDef Fragment_Large => DefDatabase<ThingDef>.GetNamedSilentFail("Fragment_Large");

        /// <summary>The big explosion mote.</summary>
        public static ThingDef Mote_BigExplode => DefDatabase<ThingDef>.GetNamedSilentFail("Mote_BigExplode");
    }
}
