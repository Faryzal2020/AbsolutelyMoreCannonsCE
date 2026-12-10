using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// A gun's full-auto and single-shot options (the plan's Item 4). Full auto is a Standalone-only fire mode; CE's own
    /// fire-mode comp cannot take new fields, so the extension lives on the gun def and CE ignores it.
    /// </summary>
    public class TurretFireModesExtension : DefModExtension
    {
        /// <summary>Whether the gun offers the new Full auto mode (default false).</summary>
        public bool allowFullAuto;

        /// <summary>Whether the gun offers Single shot (default true; a gun's <c>noSingleShot</c> still rules it out).</summary>
        public bool allowSingleShot = true;

        /// <summary>Spread added per consecutive full-auto shot, as a share of the base spread (0.15 = +15 %).</summary>
        public float fullAutoSpreadPerShot = 0.15f;

        /// <summary>The cap on the full-auto spread multiplier (3 = at most three times the base spread).</summary>
        public float fullAutoMaxSpreadMultiplier = 3f;

        /// <summary>Ticks with the trigger off after which full auto's spread has settled back to the base.</summary>
        public int fullAutoSettleTicks = 30;
    }
}
