namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// The limit on the smoke packages of one kind (muzzle, or shockwave) that one turret spawns: 1200 a minute. A
    /// package is all the smoke one shot spawns. A minute is 3600 ticks (as the barrel's RPM counts it), so a turret
    /// earns one package of a kind every 3 ticks; a shot that comes before the next one is due spawns no smoke of that
    /// kind. A turret that fires every 3 ticks or slower is never held back, and one that fires faster gets the full
    /// 1200 whatever its rhythm (a package that comes late does not push the next one back). Each turret keeps one
    /// throttle for its muzzle smoke and one for its shockwave smoke; nothing is shared across the map.
    /// </summary>
    public struct SmokePackageThrottle
    {
        public const int PackagesPerMinute = 1200;
        public const int TicksPerMinute = 3600;
        public const int IntervalTicks = TicksPerMinute / PackagesPerMinute;

        private bool started;
        private int nextDueTick;

        /// <summary>True when a package may spawn at <paramref name="tick"/>; the next one is then due an interval on.</summary>
        public bool TryTake(int tick)
        {
            if (!started)
            {
                started = true;
                nextDueTick = tick + IntervalTicks;
                return true;
            }

            if (tick < nextDueTick)
            {
                return false;
            }

            // Late by less than an interval: the next package stays due on the turret's own 3-tick rhythm. Later than
            // that (the gun stopped): the rhythm starts again from this shot.
            int due = nextDueTick > tick - (IntervalTicks - 1) ? nextDueTick : tick - (IntervalTicks - 1);
            nextDueTick = due + IntervalTicks;
            return true;
        }
    }
}
