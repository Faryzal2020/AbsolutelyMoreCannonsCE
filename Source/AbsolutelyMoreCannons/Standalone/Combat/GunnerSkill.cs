using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// A gunner's weapon handling and aiming accuracy from his Shooting level, as Combat Extended's stats give them to a
    /// healthy pawn (R-CE "Reference numbers"). A turret without a gunner uses its own stats instead.
    /// </summary>
    public static class GunnerSkill
    {
        public const float MaxHandling = 4.5f;
        public const float MaxAiming = 1.5f;

        // The handling curve over the raw value 1 + 0.2 × Shooting: unchanged up to 2, then these points, flat after.
        private static readonly float[] CurveX = { 2f, 3f, 4f, 5f, 13f };
        private static readonly float[] CurveY = { 2f, 2.5f, 2.75f, 2.875f, 4.5f };

        /// <summary>Weapon handling: 1 + 0.2 × Shooting through the curve, capped at 4.5 (1.0 at 0, 2.5 at 10, 2.875 at 20).</summary>
        public static float Handling(int shooting)
        {
            float raw = 1f + 0.2f * Math.Max(0, shooting);
            return Math.Min(MaxHandling, Curve(raw));
        }

        /// <summary>Aiming accuracy: 0.2 + 0.1 × Shooting, capped at 1.5 (0.2 at 0, 1.0 at 8, 1.2 at 10).</summary>
        public static float Aiming(int shooting) => Math.Min(MaxAiming, 0.2f + 0.1f * Math.Max(0, shooting));

        private static float Curve(float x)
        {
            if (x <= CurveX[0]) return x;
            for (int k = 1; k < CurveX.Length; k++)
            {
                if (x <= CurveX[k])
                {
                    float t = (x - CurveX[k - 1]) / (CurveX[k] - CurveX[k - 1]);
                    return CurveY[k - 1] + t * (CurveY[k] - CurveY[k - 1]);
                }
            }
            return CurveY[CurveY.Length - 1];
        }
    }
}
