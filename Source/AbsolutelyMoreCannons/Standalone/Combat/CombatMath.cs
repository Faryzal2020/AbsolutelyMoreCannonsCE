using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>Angles, disc sampling and speed units for the combat rules. Angles are in degrees.</summary>
    public static class CombatMath
    {
        public const float Deg2Rad = (float)(Math.PI / 180.0);
        public const float Rad2Deg = (float)(180.0 / Math.PI);

        /// <summary>Game ticks per second.</summary>
        public const float TicksPerSecond = 60f;

        /// <summary>
        /// A point uniform over the unit disc from two uniform draws in [0, 1]: radius √r1, angle 2π r2. r1 = 1 gives a
        /// point of the rim.
        /// </summary>
        public static (float x, float y) PointInUnitDisc(float r1, float r2)
        {
            double r = Math.Sqrt(Math.Clamp(r1, 0f, 1f));
            double a = 2.0 * Math.PI * r2;
            return ((float)(r * Math.Cos(a)), (float)(r * Math.Sin(a)));
        }

        /// <summary>The angle in [0, 360).</summary>
        public static float NormalizeAngle(float deg)
        {
            float a = deg % 360f;
            if (a < 0f) a += 360f;
            return a >= 360f ? 0f : a;
        }

        /// <summary>The turn from <paramref name="fromDeg"/> to <paramref name="toDeg"/>, in (-180, 180].</summary>
        public static float SignedAngle(float fromDeg, float toDeg)
        {
            float d = NormalizeAngle(toDeg - fromDeg);
            return d > 180f ? d - 360f : d;
        }

        /// <summary>
        /// Cells per tick of a projectile whose XML speed is <paramref name="speed"/>: speed / 60 when the tuning reads it
        /// as cells per second (Combat Extended's unit: a 165-speed round flies 2.75 cells per tick), else speed / 100
        /// (vanilla's).
        /// </summary>
        public static float CellsPerTick(float speed)
            => CombatTuning.Current.speedIsCellsPerSecond ? speed / TicksPerSecond : speed / 100f;

        /// <summary>Cells per second of a projectile whose XML speed is <paramref name="speed"/>.</summary>
        public static float CellsPerSecond(float speed) => CellsPerTick(speed) * TicksPerSecond;

        /// <summary>Gravity in cells/s² for a projectile's <c>gravityFactor</c>: 9.8 × factor / 5 (factor 5: 9.8).</summary>
        public static float Gravity(float gravityFactor) => 9.8f * gravityFactor / 5f;
    }
}
