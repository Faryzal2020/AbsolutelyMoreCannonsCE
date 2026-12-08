using System;
using AbsolutelyMoreCannons.Standalone.Combat;

// IndirectRules: where an indirect shell comes down (R-CE 1.2 and 11): the range estimate and the high arc.
internal static partial class Program
{
    private static void IndirectRulesTests()
    {
        Test("indirect_dist_shift_is_ce_range_error", () =>
        {
            // distShift = d x (d / max(range, 20)) x min(0.5 x (1.5 - aiming) / sights, 0.8).
            // 155 mm GCT indirect (verb range 23500, sights 2), a Shooting-10 gunner (aiming 0.8), 150 cells: 0.168.
            Near(IndirectRules.DistShift(150f, 23500f, 0.8f, 2f), 150f * (150f / 23500f) * 0.175f, 1e-4f, "GCT at 150");
            // sIG 33 (verb range 250, sights 1) at 150 cells: 150 x 0.6 x 0.35 = 31.5.
            Near(IndirectRules.DistShift(150f, 250f, 0.8f, 1f), 31.5f, 1e-3f, "sIG 33 at 150");
            // The factor is capped at 0.8; a range under 20 counts as 20.
            Near(IndirectRules.DistShift(10f, 5f, 0f, 0.5f), 10f * (10f / 20f) * 0.8f, 1e-4f, "cap and short range");
            // No sights (0) is the cap, as Combat Extended's division by 0 gives; aiming above 1.5 leaves no error.
            Near(IndirectRules.DistShift(100f, 250f, 0.8f, 0f), 100f * 0.4f * 0.8f, 1e-3f, "no sights");
            Near(IndirectRules.DistShift(100f, 250f, 2f, 1f), 0f, 0f, "aiming above 1.5");
            Near(IndirectRules.DistShift(0f, 250f, 0.8f, 1f), 0f, 0f, "distance 0");
        });

        Test("indirect_estimate_is_uniform_in_the_shift", () =>
        {
            Near(IndirectRules.EstimatedDistance(100f, 10f, 0f), 90f, 1e-4f, "u = 0");
            Near(IndirectRules.EstimatedDistance(100f, 10f, 0.5f), 100f, 1e-4f, "u = 0.5");
            Near(IndirectRules.EstimatedDistance(100f, 10f, 1f), 110f, 1e-4f, "u = 1");
            Near(IndirectRules.EstimatedDistance(5f, 10f, 0f), 0f, 0f, "never below 0");
        });

        Test("indirect_landing_on_the_high_arc", () =>
        {
            // Without an up/down error the shell lands at the estimated distance (charge 50, 150 cells: 72.1 degrees).
            Near(IndirectRules.LandingDistance(50f, 150f, 0f, 5f), 150f, 0.01f, "150 cells, no error");
            Near(IndirectRules.LandingDistance(50f, 60f, 0f, 5f), 60f, 0.01f, "60 cells, no error");
            // R-CE 11: 7.2 cells per degree at 150 cells; a jolt 0.38 degrees up lands about 2.7 cells short on the high arc.
            Near(IndirectRules.LandingDistance(50f, 150f, 0.38f, 5f), 150f - 7.2f * 0.38f, 0.15f, "0.38 up");
            Near(IndirectRules.LandingDistance(50f, 150f, -0.38f, 5f), 150f + 7.2f * 0.38f, 0.15f, "0.38 down");
            // Beyond the charge's reach it flies the 45-degree arc: its range.
            Near(IndirectRules.LandingDistance(50f, 400f, 0f, 5f), ChargeTable.MaxRange(50f, 5f), 0.01f, "beyond the charge");
            // Never below 0, never NaN: straight up, speed 0, gravity 0.
            Near(IndirectRules.LandingDistance(0f, 100f, 0f, 5f), 0f, 0f, "speed 0");
            True(!float.IsNaN(IndirectRules.LandingDistance(50f, 100f, 0f, 0f)), "no gravity");
            // An elevation pushed past straight up is held just short of it: the shell lands just in front of the gun,
            // never on its own muzzle (charge 50 from 89.9 degrees: v^2 sin(179.8) / g = 0.89 cells).
            float steep = IndirectRules.LandingDistance(50f, 0f, 5f, 5f);
            True(steep > 0.5f, "pushed past vertical: in front of the muzzle, " + steep);
            Near(steep, ChargeTable.MaxRange(50f, 5f) * (float)Math.Sin(2.0 * 89.9 * Math.PI / 180.0), 1e-3f, "from 89.9 degrees");
            Near(IndirectRules.LandingDistance(50f, 10f, 30f, 5f), steep, 1e-3f, "far past vertical: the same");
        });

        Test("indirect_speed_to_reach", () =>
        {
            // The 45-degree speed that just reaches a distance (a shell with no charge and speed 0 in its def).
            float v = IndirectRules.SpeedToReach(100f, 5f);
            True(ChargeTable.MaxRange(v, 5f) >= 100f, "reaches 100");
            Within(ChargeTable.MaxRange(v, 5f), 100f, 0.01f, "just reaches 100");
            True(IndirectRules.SpeedToReach(0f, 5f) > 0f, "distance 0: a speed above 0");
            True(IndirectRules.SpeedToReach(100f, 0f) > 0f, "no gravity: a speed above 0");
        });
    }
}
