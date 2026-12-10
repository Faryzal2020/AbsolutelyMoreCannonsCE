using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Combat Extended's explosion falloff: by absolute distance in cells, not by a share of the radius. 1.0 out to
    /// 1.5 cells, 0.5 at 2.5, 0.25 at 5, 0.10 at 8, 0.05 from 12 on, linear between. Vanilla's is a straight line from
    /// 1 at the centre to 0.2 at the radius, and 0.2 beyond it; the kernel scales its explosions by CE / vanilla.
    /// </summary>
    public static class ExplosionFalloff
    {
        public const float FullOutTo = 1.5f;
        public const float HalfAt = 2.5f;
        public const float QuarterAt = 5f;
        public const float TenthAt = 8f;
        public const float MinimumFrom = 12f;
        public const float Minimum = 0.05f;
        public const float VanillaEdge = 0.2f;

        /// <summary>CE's factor at <paramref name="distance"/> cells from the burst.</summary>
        public static float CeFactor(float distance)
        {
            float d = Math.Max(0f, distance);
            if (d <= FullOutTo) return 1f;
            if (d <= HalfAt) return Lerp(1f, 0.5f, (d - FullOutTo) / (HalfAt - FullOutTo));
            if (d <= QuarterAt) return Lerp(0.5f, 0.25f, (d - HalfAt) / (QuarterAt - HalfAt));
            if (d <= TenthAt) return Lerp(0.25f, 0.10f, (d - QuarterAt) / (TenthAt - QuarterAt));
            if (d <= MinimumFrom) return Lerp(0.10f, Minimum, (d - TenthAt) / (MinimumFrom - TenthAt));
            return Minimum;
        }

        /// <summary>Vanilla's factor at <paramref name="distance"/> cells from a blast of <paramref name="radius"/>.</summary>
        public static float VanillaFactor(float distance, float radius)
        {
            if (!(radius > 0f)) return 1f;
            return Math.Max(VanillaEdge, 1f - 0.8f * Math.Max(0f, distance) / radius);
        }

        /// <summary>The factor an AMC explosion's vanilla damage is multiplied by to reach CE's curve.</summary>
        public static float Ratio(float distance, float radius)
            => CeFactor(distance) / VanillaFactor(distance, radius);

        private static float Lerp(float a, float b, float t) => a + (b - a) * Math.Clamp(t, 0f, 1f);
    }
}
