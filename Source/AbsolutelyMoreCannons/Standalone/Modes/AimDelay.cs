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
        /// The aiming time of a gun that has fired since it was last reset, from <paramref name="ticks"/> (the whole time,
        /// <see cref="Ticks"/>). Worked out each time an aimed burst starts aiming, from three inputs: the turn
        /// (<paramref name="turnDegrees"/>, the angle between the bearing of the gun's last fired shot and the bearing to
        /// the target it now aims at; its sign does not matter) and the shots the gun's previous burst tried, fired or
        /// not (<paramref name="lastBurstShotsTried"/>). The share kept is the larger of the turn over 45 degrees and a
        /// least share: one half when the previous burst tried two shots or more, one quarter when it tried one or none.
        /// A share of 1 or more keeps the whole time; otherwise the time is the whole time times the share, rounded
        /// down. Nothing is stored between bursts: the caller keeps only the last shot's bearing and the shots tried
        /// (saved, and cleared when the gun is reset). Matches Combat Extended's turrets as measured
        /// (modes_scenario.mjs aim-after-turn: 30 cells, turns of 1.9, 30 and 50.4 degrees, one-shot and three-shot
        /// bursts), except that CE also adds the gun's recoil since its last burst start to the turn.
        /// </summary>
        public static int Repeated(int ticks, float turnDegrees, int lastBurstShotsTried)
        {
            float floor = lastBurstShotsTried <= 1 ? 0.25f : 0.5f;
            float share = Math.Max(floor, Math.Abs(turnDegrees) / FullTurnDegrees);
            return share < 1f ? (int)(ticks * share) : ticks;
        }
    }
}
