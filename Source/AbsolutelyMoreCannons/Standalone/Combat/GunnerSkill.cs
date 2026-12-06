using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// A gunner's weapon handling and aiming accuracy from his Shooting level, as Combat Extended's stats give them to a
    /// healthy pawn (R-CE "Reference numbers", and the aiming stat's curve measured in Task 10). A turret without a gunner
    /// uses its own stats instead.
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

        /// <summary>
        /// Aiming accuracy: the raw 0.2 + 0.1 × Shooting through the stat's curve (<see cref="AimingCurve"/>), capped at
        /// 1.5: 0.2 at 0, 0.6 at 5, 0.75 at 8, 0.8 at 10 (measured with CE, phase 5 Task 10: a Shooting-10 gunner's
        /// aiming accuracy reads 0.8 on a turret's verb; R-CE's 1.2 left the curve out).
        /// </summary>
        public static float Aiming(int shooting) => Math.Min(MaxAiming, AimingCurve(0.2f + 0.1f * Math.Max(0, shooting)));

        // The aiming accuracy stat's curve over its raw value (Combat Extended's stat def, a list of points; the
        // Standalone stand-in StatDef AimingAccuracy carries the same, so a building's own value reads as with CE).
        private static readonly float[] AimX = { 0f, 0.5f, 1f, 1.5f, 2f, 6.5f };
        private static readonly float[] AimY = { 0f, 0.5f, 0.75f, 0.875f, 0.9375f, 1.5f };

        /// <summary>
        /// The aiming accuracy stat's curve: (0, 0), (0.5, 0.5), (1, 0.75), (1.5, 0.875), (2, 0.9375), (6.5, 1.5),
        /// straight between its points and flat beyond them. A raw 0.9 (the unmanned U-Flak 38's) reads 0.7, as with CE.
        /// </summary>
        public static float AimingCurve(float raw)
        {
            if (!(raw > AimX[0])) return AimY[0];
            for (int k = 1; k < AimX.Length; k++)
            {
                if (raw <= AimX[k])
                {
                    float t = (raw - AimX[k - 1]) / (AimX[k] - AimX[k - 1]);
                    return AimY[k - 1] + t * (AimY[k] - AimY[k - 1]);
                }
            }
            return AimY[AimY.Length - 1];
        }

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
