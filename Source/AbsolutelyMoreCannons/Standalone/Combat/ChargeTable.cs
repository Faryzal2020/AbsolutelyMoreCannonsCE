using System;
using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Indirect fire's charges (R-CE 11): a charge is a launch speed (the XML's unit, see
    /// <see cref="CombatMath.CellsPerTick"/>); the gun uses the smallest that reaches the target at 45°, and the shell
    /// flies the high arc to it under gravity 9.8 × gravityFactor / 5 cells/s². Distances in cells.
    /// </summary>
    public static class ChargeTable
    {
        /// <summary>
        /// Index of the charge for <paramref name="distance"/>: the smallest speed whose range at 45° covers it; the last
        /// one when none does; -1 for an empty list.
        /// </summary>
        public static int Pick(IReadOnlyList<float> chargeSpeeds, float distance, float gravityFactor)
        {
            if (chargeSpeeds == null || chargeSpeeds.Count == 0) return -1;
            int best = -1;
            for (int k = 0; k < chargeSpeeds.Count; k++)
            {
                if (MaxRange(chargeSpeeds[k], gravityFactor) < distance) continue;
                if (best < 0 || chargeSpeeds[k] < chargeSpeeds[best]) best = k;
            }
            return best >= 0 ? best : chargeSpeeds.Count - 1;
        }

        /// <summary>Range at 45° on flat ground: v² / g (infinite without gravity, 0 for speed 0).</summary>
        public static float MaxRange(float speed, float gravityFactor)
        {
            float v = CombatMath.CellsPerSecond(speed);
            if (v <= 0f) return 0f;
            float g = CombatMath.Gravity(gravityFactor);
            return g > 0f ? v * v / g : float.PositiveInfinity;
        }

        /// <summary>
        /// The elevation in degrees of the high arc a shell launched at <paramref name="speed"/> flies to land
        /// <paramref name="distance"/> away (θ with sin 2θ = d g / v², above 45°): on flat ground it comes down at the same
        /// angle. 45 beyond the speed's range, 90 for a distance of 0 or a speed of 0 (straight down), and, without gravity, 0.
        /// </summary>
        public static float HighArcAngle(float speed, float distance, float gravityFactor)
        {
            double v = CombatMath.CellsPerSecond(speed);
            double d = Math.Max(0f, distance);
            if (!(v > 0.0) || d <= 0.0) return 90f;
            double g = CombatMath.Gravity(gravityFactor);
            if (!(g > 0.0)) return 0f;
            double s = Math.Min(1.0, d * g / (v * v));
            return (float)((Math.PI / 2.0 - Math.Asin(s) / 2.0) * (180.0 / Math.PI));
        }

        /// <summary>
        /// Ticks of flight of a shell launched at <paramref name="speed"/> onto the high arc that lands
        /// <paramref name="distance"/> away: elevation θ with sin 2θ = d g / v² (above 45°), time 2 v sin θ / g. Beyond
        /// the charge's range it flies the 45° arc; without gravity, straight. Never less than 1 (speed 0, distance 0).
        /// </summary>
        public static int FlightTicks(float speed, float distance, float gravityFactor)
        {
            double v = CombatMath.CellsPerSecond(speed);
            if (!(v > 0.0)) return 1;
            double d = Math.Max(0f, distance);
            double g = CombatMath.Gravity(gravityFactor);
            double seconds;
            if (!(g > 0.0))
            {
                seconds = d / v;
            }
            else
            {
                double s = Math.Min(1.0, d * g / (v * v));
                double theta = Math.PI / 2.0 - Math.Asin(s) / 2.0; // the high solution
                seconds = 2.0 * v * Math.Sin(theta) / g;
            }
            double ticks = Math.Round(seconds * CombatMath.TicksPerSecond);
            return ticks >= int.MaxValue ? int.MaxValue : Math.Max(1, (int)ticks);
        }
    }
}
