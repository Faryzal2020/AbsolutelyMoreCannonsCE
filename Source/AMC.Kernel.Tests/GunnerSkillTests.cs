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
            Near(GunnerSkill.Aiming(0), 0.2f, 1e-5f, "Aiming(0)");
            Near(GunnerSkill.Aiming(5), 0.7f, 1e-5f, "Aiming(5)");
            Near(GunnerSkill.Aiming(8), 1.0f, 1e-5f, "Aiming(8)");
            Near(GunnerSkill.Aiming(10), 1.2f, 1e-5f, "Aiming(10)");
            // Caps: aiming 1.5 (Shooting 13 and up), handling 4.5; never below the Shooting-0 values.
            Near(GunnerSkill.Aiming(20), 1.5f, 1e-5f, "Aiming(20) capped");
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
    }
}
