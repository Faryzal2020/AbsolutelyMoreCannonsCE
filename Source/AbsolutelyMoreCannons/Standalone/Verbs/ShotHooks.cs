using System;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The steps AMC's turret features take around one shot of the kernel's verb, called by
    /// <see cref="Verb_LaunchProjectileCE"/>'s <c>TryCastShot</c>. The order is fixed here, in code, not by Harmony patch
    /// order:
    /// <list type="bullet">
    /// <item>before the shot, before any round is taken: spray discipline, then preserve ammo (either may redirect the
    /// shot or refuse it);</item>
    /// <item>after a shot that was fired: prioritize closest's notice, then spray discipline.</item>
    /// </list>
    /// Each step is guarded on its own: an exception in it is logged once per step for the game session
    /// (<see cref="Log.ErrorOnce"/>) and the step is treated as not acting for that shot (before the shot it lets the shot
    /// go on; after the shot it does nothing), so a failing step can neither leave the verb bursting forever nor make it
    /// fire again every tick (the game counts a shot off only after <c>TryCastShot</c> returns).
    /// </summary>
    public static class ShotHooks
    {
        private const int SprayBeforeKey = 6620401;
        private const int PreserveBeforeKey = 6620402;
        private const int PrioritizeAfterKey = 6620403;
        private const int SprayAfterKey = 6620404;
        private const int FullAutoBeforeKey = 6620405;
        private const int FullAutoAfterKey = 6620406;

        /// <summary>
        /// Before a shot: false aborts it before any round is taken (the verb's <c>TryCastShot</c> then returns false,
        /// which ends the burst). A step that throws counts as letting the shot go on.
        /// </summary>
        public static bool BeforeShot(Verb_LaunchProjectileCE verb)
        {
            bool go;
            try
            {
                go = SprayDisciplineGlue.BeforeShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("continuous firing, before the shot", ex, SprayBeforeKey);
                go = true;
            }

            if (!go)
            {
                return false;
            }

            try
            {
                go = FullAutoGlue.BeforeShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("full auto, before the shot", ex, FullAutoBeforeKey);
                go = true;
            }

            if (!go)
            {
                return false;
            }

            try
            {
                return PreserveAmmoGlue.BeforeShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("preserve ammo, before the shot", ex, PreserveBeforeKey);
                return true;
            }
        }

        /// <summary>After a shot that was fired (a shot spent off the map's edge included). A step that throws does nothing.</summary>
        public static void AfterShot(Verb_LaunchProjectileCE verb)
        {
            try
            {
                PrioritizeClosestGlue.NotifyShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("prioritize closest, after the shot", ex, PrioritizeAfterKey);
            }

            try
            {
                FullAutoGlue.AfterShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("full auto, after the shot", ex, FullAutoAfterKey);
            }

            try
            {
                SprayDisciplineGlue.AfterShot(verb);
            }
            catch (Exception ex)
            {
                StepFailed("continuous firing, after the shot", ex, SprayAfterKey);
            }
        }

        /// <summary>
        /// Logs a failed feature step of a kernel turret once per <paramref name="key"/> for the game session, with the
        /// exception. The text starts "[AMC] Kernel turret step failed (<paramref name="step"/>)".
        /// </summary>
        internal static void StepFailed(string step, Exception ex, int key)
        {
            Log.ErrorOnce($"[AMC] Kernel turret step failed ({step}); the step is skipped: {ex}", key);
        }
    }
}
