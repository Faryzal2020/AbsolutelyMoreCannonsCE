using System;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Aimed Shot's aiming time (no game types): the ticks a turret aims after its warm-up before an aimed burst, as
    /// Combat Extended's turrets measured (DevTools/dualmode/modes_scenario.mjs, first-shot-timing and burst-pacing).
    /// </summary>
    public static class AimDelay
    {
        /// <summary>Distance (cells) from which the aiming time stops growing.</summary>
        public const float FullDistanceCells = 100f;

        /// <summary>Turn (degrees) from the last shot's bearing at which a repeated aim takes its whole time.</summary>
        public const float FullTurnDegrees = 45f;

        /// <summary>
        /// The whole aiming time at <paramref name="distanceCells"/>: 30 ticks at 0 cells, 240 at 100 cells and beyond,
        /// linear in between, rounded down (93 ticks at 30 cells).
        /// </summary>
        public static int Ticks(float distanceCells)
        {
            float t = distanceCells / FullDistanceCells;
            if (t < 0f) t = 0f;
            if (t > 1f) t = 1f;
            return (int)(30f + 210f * t);
        }

        /// <summary>
        /// The aiming time of a gun that has fired before: <paramref name="ticks"/> (the whole time) shortened by how
        /// little the gun turns from its last shot's bearing. The share kept is the turn over 45 degrees, but at least
        /// half, or a quarter when the gun's last burst tried one shot or none (<paramref name="lastBurstShotsTried"/>:
        /// shots tried, fired or not); from a 45-degree turn on nothing is taken off. Rounded down.
        /// </summary>
        public static int Repeated(int ticks, float turnDegrees, int lastBurstShotsTried)
        {
            float floor = lastBurstShotsTried <= 1 ? 0.25f : 0.5f;
            float share = Math.Max(floor, Math.Abs(turnDegrees) / FullTurnDegrees);
            return share < 1f ? (int)(ticks * share) : ticks;
        }
    }
}
