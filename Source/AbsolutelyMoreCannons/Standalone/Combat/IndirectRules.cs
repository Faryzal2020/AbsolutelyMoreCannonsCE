using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Where an indirect (overhead) shell comes down on the same map (phase 5 Task 15; R-CE 1.2 and 11, as Combat Extended
    /// with AMC plays it): the gun estimates the distance with a range error drawn once per burst, uniform in
    /// ± <see cref="DistShift"/>; the shell leaves on the high arc for that estimate, its elevation moved by the shot's
    /// up/down deviation, and lands where that arc meets the ground (<see cref="LandingDistance"/>). Sideways the shot
    /// leaves along the barrel turned by its sideways deviation. Light, weather, <c>circularError</c> and
    /// <c>indirectFirePenalty</c> move nothing: with Combat Extended they turn only the aim's direction, which AMC
    /// replaces with the barrel's, and the distance is the estimate's (the controller's ruling on Task 15, measured:
    /// combat_scenario.mjs indirect-night). Distances in cells, speeds in the XML's unit (<see cref="CombatMath.CellsPerTick"/>).
    /// </summary>
    public static class IndirectRules
    {
        /// <summary>
        /// Combat Extended's range error for a shot at <paramref name="distance"/> cells: d × (d / max(range, 20)) ×
        /// min(0.5 × (1.5 − aiming) / sights, 0.8), never below 0. <paramref name="maxRange"/> is the verb's range (Combat
        /// Extended's EffectiveRange, not a charge's reach); sights of 0 or less give the cap (Combat Extended divides by 0).
        /// </summary>
        public static float DistShift(float distance, float maxRange, float aiming, float sights)
        {
            float d = Math.Max(0f, distance);
            if (!(d > 0f))
            {
                return 0f;
            }

            float factor = sights > 0f ? Math.Min(0.5f * (1.5f - aiming) / sights, 0.8f) : 0.8f;
            if (!(factor > 0f))
            {
                return 0f;
            }

            return d * (d / Math.Max(maxRange, 20f)) * factor;
        }

        /// <summary>The estimated distance: <paramref name="distance"/> + (2u − 1) × <paramref name="shift"/>, u in [0, 1]; never below 0.</summary>
        public static float EstimatedDistance(float distance, float shift, float u)
        {
            return Math.Max(0f, distance + (2f * u - 1f) * Math.Max(0f, shift));
        }

        /// <summary>
        /// Where a shell launched at <paramref name="speed"/> comes down: the high arc for <paramref name="estimated"/>
        /// (<see cref="ChargeTable.HighArcAngle"/>; 45° beyond the speed's reach), its elevation moved by
        /// <paramref name="verticalDeg"/> (+ up), meets the ground at v² sin 2θ / g (flat ground, from the ground). Never
        /// below 0; 0 for a speed of 0; without gravity, the estimate. An elevation the deviation pushes past straight up
        /// is held at <see cref="MaxElevationDeg"/>: the shell comes down just in front of the gun, never on its muzzle (a
        /// real shell would fall behind it; the kernel keeps every shell on its line of fire).
        /// </summary>
        public static float LandingDistance(float speed, float estimated, float verticalDeg, float gravityFactor)
        {
            double v = CombatMath.CellsPerSecond(speed);
            if (!(v > 0.0))
            {
                return 0f;
            }

            double g = CombatMath.Gravity(gravityFactor);
            if (!(g > 0.0))
            {
                return Math.Max(0f, estimated);
            }

            double deg = Math.Min(MaxElevationDeg, ChargeTable.HighArcAngle(speed, Math.Max(0f, estimated), gravityFactor) + verticalDeg);
            double theta = deg * Math.PI / 180.0;
            double r = v * v * Math.Sin(2.0 * theta) / g;
            return r > 0.0 && !double.IsNaN(r) ? (float)r : 0f;
        }

        /// <summary>The steepest elevation a shell leaves at (degrees): a hair short of straight up.</summary>
        public const float MaxElevationDeg = 89.9f;

        /// <summary>
        /// The speed (the XML's unit) whose 45° arc just reaches <paramref name="distance"/>: √(d g), a hair above, at least
        /// 1 cell's worth. For an overhead shell with no charge and no speed of its own.
        /// </summary>
        public static float SpeedToReach(float distance, float gravityFactor)
        {
            double g = CombatMath.Gravity(gravityFactor);
            double d = Math.Max(1.0, distance);
            double v = g > 0.0 ? Math.Sqrt(d * g) * 1.0005 : d;
            double perUnit = CombatMath.CellsPerSecond(1f);
            return perUnit > 0.0 ? (float)(v / perUnit) : (float)v;
        }
    }
}
