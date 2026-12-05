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
    /// Of these, preserve ammo's step and prioritize closest's notice exist so far.
    /// </summary>
    public static class ShotHooks
    {
        /// <summary>
        /// Before a shot: false aborts it before any round is taken (the verb's <c>TryCastShot</c> then returns false,
        /// which ends the burst).
        /// </summary>
        public static bool BeforeShot(Verb_LaunchProjectileCE verb)
        {
            // Spray discipline's step goes here, before preserve ammo's.
            return PreserveAmmoGlue.BeforeShot(verb);
        }

        /// <summary>After a shot that was fired (a shot spent off the map's edge included).</summary>
        public static void AfterShot(Verb_LaunchProjectileCE verb)
        {
            PrioritizeClosestGlue.NotifyShot(verb);
        }
    }
}
