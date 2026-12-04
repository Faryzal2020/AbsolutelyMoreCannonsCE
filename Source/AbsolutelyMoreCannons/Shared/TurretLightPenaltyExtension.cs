using System;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// DefModExtension for turret buildings or turret weapons equipped with high-magnification optics.
    /// Removes or scales down CE's ambient lighting accuracy penalty unless the target is in pitch darkness.
    /// </summary>
    public class TurretLightPenaltyExtension : DefModExtension
    {
        /// <summary>
        /// Glow threshold below which the target is considered in pitch darkness (0.0 - 1.0).
        /// </summary>
        public float pitchDarkGlowThreshold = 0.15f;

        /// <summary>
        /// Multiplier applied to ShiftVecReport.lightingShift when glow >= pitchDarkGlowThreshold.
        /// </summary>
        public float litPenaltyMultiplier = 0f;

        /// <summary>
        /// Multiplier applied to ShiftVecReport.lightingShift when glow &lt; pitchDarkGlowThreshold.
        /// </summary>
        public float darkPenaltyMultiplier = 1f;
    }
}
