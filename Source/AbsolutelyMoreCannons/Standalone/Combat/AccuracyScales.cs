using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// What AMC's accuracy settings leave of a turret's sway, recoil and spread (0-1), by the arithmetic of
    /// Shared/HarmonyPatches_AccuracyControl.cs (written again here rather than exposed from the shared code, which keeps
    /// the CE build as it is): the base reduction is the settings slider, or, for a turret with a per-turret override
    /// (Comp_AccuracyOverride), the slider + the override × (1 − slider/100); the FCS item's multiplier then leaves
    /// 100 − (100 − base) × multiplier; a reduction above 0 scales by 1 − reduction/100 (never below 0), none leaves it.
    /// Percentages throughout. No game type.
    /// </summary>
    public static class AccuracyScales
    {
        /// <summary>
        /// The reduction in percent: <paramref name="sliderPercent"/>, combined with <paramref name="overridePercent"/>
        /// when the turret has an override (null: none), then the FCS item's <paramref name="fcsMultiplier"/> (1: none).
        /// </summary>
        public static float Reduction(float sliderPercent, float? overridePercent, float fcsMultiplier)
        {
            float b = overridePercent.HasValue ? sliderPercent + overridePercent.Value * (1f - sliderPercent / 100f) : sliderPercent;
            return 100f - (100f - b) * fcsMultiplier;
        }

        /// <summary>What a reduction leaves: 1 − reduction/100 for a reduction above 0, at least 0; 1 otherwise.</summary>
        public static float Scale(float reductionPercent)
            => reductionPercent > 0f ? Math.Max(0f, 1f - reductionPercent / 100f) : 1f;

        /// <summary><see cref="Scale"/> of <see cref="Reduction"/>.</summary>
        public static float ScaleFor(float sliderPercent, float? overridePercent, float fcsMultiplier)
            => Scale(Reduction(sliderPercent, overridePercent, fcsMultiplier));
    }
}
