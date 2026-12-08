using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// A shell's fragment spray for <see cref="FragmentSpray.Fill"/>. Build it with <c>new FragmentInputs { … }</c>: the
    /// constructor sets CompProperties_Fragments' default ranges (elevation 0.5~5°, heading 0~360°).
    /// </summary>
    public struct FragmentInputs
    {
        /// <summary>The fragment def's speed (XML unit) × fragSpeedFactor.</summary>
        public float speed;
        /// <summary>fragAngleRange, degrees above the horizontal (negative: down).</summary>
        public float angleMinDeg;
        public float angleMaxDeg;
        /// <summary>fragXZAngleRange, degrees, offset by the shell's heading.</summary>
        public float xzMinDeg;
        public float xzMaxDeg;
        /// <summary>The shell's heading in degrees.</summary>
        public float shellHeadingDeg;
        /// <summary>The burst's height above the ground, cells.</summary>
        public float height;
        /// <summary>The fragment def's gravityFactor (5 for CE's fragments).</summary>
        public float gravityFactor;

        public const float DefaultAngleMin = 0.5f;
        public const float DefaultAngleMax = 5f;

        public FragmentInputs()
        {
            speed = 0f;
            angleMinDeg = DefaultAngleMin;
            angleMaxDeg = DefaultAngleMax;
            xzMinDeg = 0f;
            xzMaxDeg = 360f;
            shellHeadingDeg = 0f;
            height = 0f;
            gravityFactor = 5f;
        }
    }

    /// <summary>
    /// Fragments (R-CE 5): headings uniform over the heading range (offset by the shell's heading); elevations drawn so
    /// that their sine is uniform between the sines of the angle range, whose minimum becomes −30° × burst height when the
    /// range is the default and the burst is above 0.1; each fragment ends where its ballistic arc from the burst height
    /// meets the ground (gravity 9.8 × gravityFactor / 5 cells/s²).
    /// </summary>
    public static class FragmentSpray
    {
        /// <summary>
        /// How far (cells, along the ground) a fragment launched at <paramref name="angleDeg"/> from
        /// <paramref name="height"/> flies before it meets the ground. 0 for one that points down (or flat) from the
        /// ground, or has no speed.
        /// </summary>
        public static float GroundDistance(float speed, float angleDeg, float height, float gravityFactor)
        {
            double v = CombatMath.CellsPerSecond(speed);
            if (!(v > 0.0)) return 0f;
            double h = Math.Max(0f, height);
            double a = angleDeg * (Math.PI / 180.0);
            double vx = v * Math.Cos(a);
            double vy = v * Math.Sin(a);
            if (h <= 0.0 && vy <= 0.0) return 0f;
            double g = CombatMath.Gravity(gravityFactor);
            double t;
            if (g > 0.0) t = (vy + Math.Sqrt(vy * vy + 2.0 * g * h)) / g;
            else if (vy < 0.0) t = h / -vy;
            else return float.PositiveInfinity;
            return (float)Math.Max(0.0, vx * t);
        }

        /// <summary>The lowest elevation of the spray: −30° × height (not below −90°) for the default range above 0.1, else the range's own.</summary>
        public static float LowestAngle(in FragmentInputs i)
        {
            bool isDefault = i.angleMinDeg == FragmentInputs.DefaultAngleMin && i.angleMaxDeg == FragmentInputs.DefaultAngleMax;
            if (isDefault && i.height > 0.1f) return Math.Max(-90f, -30f * i.height);
            return i.angleMinDeg;
        }

        /// <summary>
        /// Fills <paramref name="into"/> with one (heading, ground distance) per fragment. <paramref name="rand"/> gives
        /// uniform draws in [0, 1]; two per fragment, heading first. The same draws give the same spray.
        /// </summary>
        public static void Fill(Span<(float headingDeg, float distance)> into, in FragmentInputs i, Func<float> rand)
        {
            double sinMin = Math.Sin(LowestAngle(i) * (Math.PI / 180.0));
            double sinMax = Math.Sin(i.angleMaxDeg * (Math.PI / 180.0));
            for (int k = 0; k < into.Length; k++)
            {
                float heading = CombatMath.NormalizeAngle(i.shellHeadingDeg + i.xzMinDeg + rand() * (i.xzMaxDeg - i.xzMinDeg));
                double s = Math.Clamp(sinMin + rand() * (sinMax - sinMin), -1.0, 1.0);
                float elevation = (float)(Math.Asin(s) * (180.0 / Math.PI));
                into[k] = (heading, GroundDistance(i.speed, elevation, i.height, i.gravityFactor));
            }
        }
    }
}
