using System;
using AbsolutelyMoreCannons.Standalone.Combat;

internal static partial class Program
{
    private static void CIWSRulesTests()
    {
        Test("ciws_threat_scoring", () =>
        {
            Near(CIWSRules.ProjectileThreatScore(80f, 75f, 10f), float.MaxValue, 1e-6f, "projectile out of range rejected");
            Near(CIWSRules.ProjectileThreatScore(-1f, 75f, 10f), float.MaxValue, 1e-6f, "projectile negative dist rejected");
            Near(CIWSRules.ProjectileThreatScore(10f, 0f, 10f), float.MaxValue, 1e-6f, "projectile zero maxRange rejected");

            float nearSoon = CIWSRules.ProjectileThreatScore(20f, 75f, 10f);
            float farLate = CIWSRules.ProjectileThreatScore(50f, 75f, 100f);
            True(nearSoon < farLate, "closer soon-to-impact projectile has better (lower) score");

            True(CIWSRules.SkyfallerThreatScore(25f, 75f, 0) == float.MaxValue, "landed skyfaller rejected");
            True(CIWSRules.SkyfallerThreatScore(76f, 75f, 60) == float.MaxValue, "out-of-range skyfaller rejected");
            True(CIWSRules.SkyfallerThreatScore(20f, 75f, 40) < CIWSRules.SkyfallerThreatScore(20f, 75f, 160),
                "sooner drop pod prioritized at equal distance");
        });

        Test("ciws_intercept_chance_and_roll", () =>
        {
            float nearHighSights = CIWSRules.ProjectileInterceptChance(5f, 75f, 5f);
            float farLowSights = CIWSRules.ProjectileInterceptChance(75f, 75f, 1f);
            True(nearHighSights > farLowSights, "closer target with higher sights has higher intercept chance");
            True(nearHighSights <= CIWSRules.MaxInterceptChance && nearHighSights >= CIWSRules.MinInterceptChance, "clamped max");
            True(farLowSights >= CIWSRules.MinInterceptChance && farLowSights <= CIWSRules.MaxInterceptChance, "clamped min");
            Near(CIWSRules.ProjectileInterceptChance(float.NaN, 75f, 1f), CIWSRules.MinInterceptChance, 1e-6f, "NaN distance -> min");

            True(!CIWSRules.ShouldInterceptShot(123, 1, 0f), "zero chance never hits");
            True(!CIWSRules.ShouldInterceptShot(123, 1, float.NaN), "NaN chance never hits");
            True(CIWSRules.ShouldInterceptShot(123, 1, 1f), "1.0 chance always hits");

            int hits = 0;
            for (int i = 1; i <= 100; i++)
            {
                if (CIWSRules.ShouldInterceptShot(42, i, 0.35f)) hits++;
            }
            True(hits > 10 && hits < 70, "reasonable intercept distribution (~35/100), got " + hits);
        });

        Test("ciws_skyfaller_hp_and_damage", () =>
        {
            True(CIWSRules.SkyfallerBaseHitPoints(isShuttle: true) > CIWSRules.SkyfallerBaseHitPoints(isShuttle: false),
                "shuttle has more HP than standard drop pod");
            Near(CIWSRules.SkyfallerBaseHitPoints(false), 120f, 1e-5f, "drop pod HP 120");

            float closeDmg = CIWSRules.SkyfallerShotDamage(40f, 0f, 75f);
            float farDmg = CIWSRules.SkyfallerShotDamage(40f, 75f, 75f);
            True(closeDmg > farDmg, "closer shot deals more pod damage");
            Near(closeDmg, 46f, 1e-4f, "40 * 1.15 = 46 at 0 distance");
            Near(farDmg, 30f, 1e-4f, "40 * 0.75 = 30 at max range");
            True(CIWSRules.SkyfallerShotDamage(0f, 0f, 75f) >= 1f, "min bullet damage floor");
        });

        Test("ciws_burst_cycling_and_hit_chance", () =>
        {
            Near(CIWSRules.EffectiveHitDestroyChance(0f, 10f, 75f, 5f), 0f, 1e-6f, "zero base chance stays zero");
            float nearPod = CIWSRules.EffectiveHitDestroyChance(0.20f, 5f, 75f, 5f);
            float farPod = CIWSRules.EffectiveHitDestroyChance(0.20f, 70f, 75f, 5f);
            True(nearPod > farPod, "closer pod has higher per-hit destroy chance");
            float heavyShuttle = CIWSRules.EffectiveHitDestroyChance(0.20f, 20f, 75f, 5f, 0.35f);
            True(heavyShuttle < nearPod, "heavy skyfaller factor lowers destroy chance per hit");

            True(CIWSRules.ShotIntervalTicksFromRpm(3000f, 0) == 1, "3000 RPM -> 1 tick/shot");
            True(CIWSRules.ShotIntervalTicksFromRpm(1800f, 0) == 2, "1800 RPM -> 2 ticks/shot");
            True(CIWSRules.ShotIntervalTicksFromRpm(3000f, 4) == 4, "explicit configured tick interval overrides RPM");

            var ids = new[] { 101, 202, 303 };
            var scores = new[] { 15f, 25f, 35f };
            var cycle = new System.Collections.Generic.HashSet<int>();

            int first = CIWSRules.PickNextRoundRobinIndex(ids, scores, cycle, -1, out bool reset1);
            True(first == 0, "first burst picks lowest-score pod 101");
            True(!reset1, "cycle not reset on first pick");
            cycle.Add(ids[first]);

            int second = CIWSRules.PickNextRoundRobinIndex(ids, scores, cycle, 101, out bool reset2);
            True(second == 1, "second burst moves to unengaged pod 202");
            True(!reset2, "cycle not reset on second pick");
            cycle.Add(ids[second]);

            int third = CIWSRules.PickNextRoundRobinIndex(ids, scores, cycle, 202, out bool reset3);
            True(third == 2, "third burst moves to unengaged pod 303");
            True(!reset3, "cycle not reset on third pick");
            cycle.Add(ids[third]);

            int fourth = CIWSRules.PickNextRoundRobinIndex(ids, scores, cycle, 303, out bool reset4);
            True(reset4, "cycle resets once all surviving targets have been engaged");
            True(fourth == 0, "after cycle reset wraps back to pod 101 (not 303)");
        });
    }
}
