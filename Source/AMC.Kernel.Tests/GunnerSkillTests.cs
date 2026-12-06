using AbsolutelyMoreCannons.Standalone.Combat;

// GunnerSkill: a gunner's weapon handling and aiming accuracy from his Shooting level (R-CE "Reference numbers").
internal static partial class Program
{
    private static void GunnerSkillTests()
    {
        Test("gunner_skill_points", () =>
        {
            Near(GunnerSkill.Handling(0), 1.0f, 1e-5f, "Handling(0)");
            Near(GunnerSkill.Handling(5), 2.0f, 1e-5f, "Handling(5)");
            Near(GunnerSkill.Handling(10), 2.5f, 1e-5f, "Handling(10)");
            Near(GunnerSkill.Handling(20), 2.875f, 1e-5f, "Handling(20)");
            // Aiming: the raw 0.2 + 0.1 x Shooting through the stat's curve (aiming_follows_ce_stat_curve).
            Near(GunnerSkill.Aiming(0), 0.2f, 1e-5f, "Aiming(0)");
            Near(GunnerSkill.Aiming(5), 0.6f, 1e-5f, "Aiming(5)");
            Near(GunnerSkill.Aiming(8), 0.75f, 1e-5f, "Aiming(8)");
            Near(GunnerSkill.Aiming(10), 0.8f, 1e-5f, "Aiming(10)");
            // Caps: handling 4.5; never below the Shooting-0 values.
            Near(GunnerSkill.Handling(100), 4.5f, 1e-5f, "Handling(100) capped");
            Near(GunnerSkill.Handling(-3), 1.0f, 1e-5f, "Handling(-3)");
            Near(GunnerSkill.Aiming(-3), 0.2f, 1e-5f, "Aiming(-3)");
            // Between the curve's points it is a straight line (Shooting 7: raw 2.4 -> 2.2).
            Near(GunnerSkill.Handling(7), 2.2f, 1e-5f, "Handling(7)");
            float last = 0f;
            for (int s = 0; s <= 20; s++)
            {
                float h = GunnerSkill.Handling(s);
                True(h >= last, "Handling rises with Shooting at " + s);
                last = h;
            }
        });

        Test("aiming_follows_ce_stat_curve", () =>
        {
            // Measured with CE (2026-12-07, Task 10): a Shooting-10 gunner's aiming accuracy reads 0.8 on the turret's
            // verb, the unmanned U-Flak 38's (its building stat 0.9) 0.7. The stat's curve: (0, 0), (0.5, 0.5),
            // (1, 0.75), (1.5, 0.875), (2, 0.9375), (6.5, 1.5), straight between its points.
            Near(GunnerSkill.AimingCurve(0f), 0f, 1e-6f, "curve(0)");
            Near(GunnerSkill.AimingCurve(0.5f), 0.5f, 1e-6f, "curve(0.5)");
            Near(GunnerSkill.AimingCurve(0.9f), 0.7f, 1e-5f, "curve(0.9): the U-Flak 38");
            Near(GunnerSkill.AimingCurve(1f), 0.75f, 1e-6f, "curve(1): a turret without the stat");
            Near(GunnerSkill.AimingCurve(1.2f), 0.8f, 1e-5f, "curve(1.2): Shooting 10");
            Near(GunnerSkill.AimingCurve(2.2f), 0.9625f, 1e-5f, "curve(2.2): Shooting 20");
            Near(GunnerSkill.AimingCurve(6.5f), 1.5f, 1e-6f, "curve(6.5)");
            Near(GunnerSkill.AimingCurve(9f), 1.5f, 1e-6f, "flat beyond its last point");
            Near(GunnerSkill.Aiming(20), 0.9625f, 1e-5f, "Aiming(20)");
            float last = -1f;
            for (int s = 0; s <= 20; s++)
            {
                float a = GunnerSkill.Aiming(s);
                True(a > last, "Aiming rises with Shooting at " + s);
                last = a;
            }
        });
    }
}
