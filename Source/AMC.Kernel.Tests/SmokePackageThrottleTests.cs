using AbsolutelyMoreCannons;

// SmokePackageThrottle: one turret's limit of 1200 smoke packages of a kind a minute (one every 3 ticks).
internal static partial class Program
{
    // The packages a turret that fires every `cadence` ticks (`shotsPerTick` shots in such a tick) gets in a minute.
    private static int SmokePackagesInAMinute(int cadence, int shotsPerTick = 1, int startTick = 0)
    {
        var throttle = new SmokePackageThrottle();
        int packages = 0;
        for (int tick = startTick; tick < startTick + SmokePackageThrottle.TicksPerMinute; tick += cadence)
        {
            for (int i = 0; i < shotsPerTick; i++)
            {
                if (throttle.TryTake(tick)) packages++;
            }
        }

        return packages;
    }

    private static void SmokePackageThrottleTests()
    {
        Test("smoke_throttle_limits_a_fast_gun_to_the_limit", () =>
        {
            int limit = SmokePackageThrottle.PackagesPerMinute;
            Near(SmokePackagesInAMinute(1), limit, 0, "a shot every tick");
            Near(SmokePackagesInAMinute(1, shotsPerTick: 2), limit, 0, "two shots every tick");
            Near(SmokePackagesInAMinute(2), limit, 0, "a shot every 2 ticks");
            Near(SmokePackagesInAMinute(1, startTick: 7001), limit, 0, "a shot every tick, from any tick");
        });

        Test("smoke_throttle_leaves_a_slow_gun_alone", () =>
        {
            int interval = SmokePackageThrottle.IntervalTicks;
            Near(SmokePackagesInAMinute(interval), SmokePackageThrottle.TicksPerMinute / interval, 0, "a shot every interval");
            Near(SmokePackagesInAMinute(interval * 4), SmokePackageThrottle.TicksPerMinute / (interval * 4), 0, "a shot every 4 intervals");
        });

        Test("smoke_throttle_first_package_and_same_tick", () =>
        {
            var throttle = new SmokePackageThrottle();
            True(throttle.TryTake(0), "the first package of a new throttle, at tick 0");
            True(!throttle.TryTake(0), "a second package in the same tick");
            True(!throttle.TryTake(SmokePackageThrottle.IntervalTicks - 1), "a package before the next is due");
            True(throttle.TryTake(SmokePackageThrottle.IntervalTicks), "a package when the next is due");
        });

        Test("smoke_throttle_each_kind_and_turret_has_its_own", () =>
        {
            var muzzle = new SmokePackageThrottle();
            var shockwave = new SmokePackageThrottle();
            True(muzzle.TryTake(100), "muzzle");
            True(shockwave.TryTake(100), "shockwave in the same tick");
        });
    }
}
