using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Which fire modes and aim modes a gun offers, from its numbers alone (no game types), as with Combat Extended.
    /// <see cref="CompFireModes"/> asks these rules once per gun.
    /// </summary>
    public static class FireModeRules
    {
        /// <summary>
        /// The fire modes of a gun whose primary verb fires <paramref name="verbBurst"/> shots a burst, whose fire-mode
        /// props give <paramref name="aimedBurst"/> shots for the old short burst, and whose gun def may allow full auto
        /// and single shot. The order is Burst fire (<see cref="FireMode.AutoFire"/>), Full auto, Single shot. The old
        /// "short burst" mode (<see cref="FireMode.BurstFire"/>) is no longer offered: the Burst: N command covers a
        /// shorter burst inside Burst fire instead.
        /// </summary>
        public static FireMode[] AvailableFireModes(int verbBurst, int aimedBurst, bool noSingleShot,
            bool allowFullAuto = false, bool allowSingleShot = true, bool selectableBurst = false)
        {
            var modes = new List<FireMode>(3);
            if (verbBurst > 1 || selectableBurst)
            {
                modes.Add(FireMode.AutoFire);
            }

            if (allowFullAuto)
            {
                modes.Add(FireMode.FullAuto);
            }

            if (!noSingleShot && allowSingleShot)
            {
                modes.Add(FireMode.SingleFire);
            }

            return modes.ToArray();
        }

        /// <summary>The aim modes of a gun, in the order Aimed, Snapshot, Suppress: Aimed always, the other two unless <paramref name="noSnapshot"/>.</summary>
        public static AimMode[] AvailableAimModes(bool noSnapshot)
        {
            return noSnapshot
                ? new[] { AimMode.AimedShot }
                : new[] { AimMode.AimedShot, AimMode.Snapshot, AimMode.SuppressFire };
        }

        /// <summary>Full auto's spread multiplier after <paramref name="consecutiveShots"/>: 1 + perShot x shots, capped at max.</summary>
        public static float FullAutoSpreadMultiplier(int consecutiveShots, float perShot, float max)
            => System.Math.Min(System.Math.Max(1f, max), 1f + System.Math.Max(0f, perShot) * System.Math.Max(0, consecutiveShots));
    }
}
