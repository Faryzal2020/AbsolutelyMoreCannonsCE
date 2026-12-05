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
        /// The fire modes of a gun whose primary verb fires <paramref name="verbBurst"/> shots a burst and whose fire-mode
        /// props give <paramref name="aimedBurst"/> shots for burst fire, in the order Auto, Burst, Single. Auto when the
        /// verb fires more than one shot or single shot is ruled out; Burst when the aimed burst is more than one shot and
        /// fewer than the verb's; Single unless <paramref name="noSingleShot"/>.
        /// </summary>
        public static FireMode[] AvailableFireModes(int verbBurst, int aimedBurst, bool noSingleShot)
        {
            var modes = new List<FireMode>(3);
            if (verbBurst > 1 || noSingleShot)
            {
                modes.Add(FireMode.AutoFire);
            }

            if (aimedBurst > 1 && aimedBurst < verbBurst)
            {
                modes.Add(FireMode.BurstFire);
            }

            if (!noSingleShot)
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
    }
}
