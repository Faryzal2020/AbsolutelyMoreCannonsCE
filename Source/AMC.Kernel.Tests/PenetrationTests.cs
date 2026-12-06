using AbsolutelyMoreCannons.Standalone.Combat;

// Penetration: CE's units (mm RHA, MPa) to vanilla's armour penetration and back, through the tuning's constants.
internal static partial class Program
{
    private static void PenetrationTests()
    {
        Test("combat_tuning_defaults", () =>
        {
            // No def database in the tests: CombatTuning.Current falls back to the defaults.
            CombatTuning t = CombatTuning.Current;
            Near(t.sharpPenetrationScale, 0.05f, 0f, "sharpPenetrationScale");
            Near(t.bluntPenetrationScale, 0.01f, 0f, "bluntPenetrationScale");
            Near(t.damageScale, 1f, 0f, "damageScale");
            Near(t.spreadScale, 1f, 0f, "spreadScale");
            True(t.speedIsCellsPerSecond, "speedIsCellsPerSecond");
        });

        Test("penetration_round_trips", () =>
        {
            foreach (float mm in new[] { 0f, 2f, 4.5f, 20f, 36f, 94f, 408f })
            {
                float ap = Penetration.SharpToVanilla(mm);
                Near(Penetration.VanillaToSharpMm(ap), mm, 1e-3f, "round trip " + mm + " mm");
            }
            Near(Penetration.SharpToVanilla(20.5f), 1.025f, 1e-5f, "SharpToVanilla(20.5)");
            Near(Penetration.SharpToVanilla(408f), 20.4f, 1e-4f, "SharpToVanilla(408): 105 mm APFSDS");
            Near(Penetration.BluntToVanilla(45f), 0.45f, 1e-5f, "BluntToVanilla(45): power armour's blunt");
            Near(Penetration.BluntToVanilla(0f), 0f, 0f, "BluntToVanilla(0)");
            Near(Penetration.ExplosionPenetrationMpa(549f), 219.6f, 1e-3f, "ExplosionPenetrationMpa(549): 155 mm HE");
            Near(Penetration.ExplosionPenetrationMpa(132f), 52.8f, 1e-3f, "ExplosionPenetrationMpa(132): 76 mm HE");
        });

        Test("power_armour_is_about_21_mm", () =>
        {
            // Vanilla power armour's sharp 1.06 is about CE's 20 mm.
            Near(Penetration.VanillaToSharpMm(1.06f), 21.2f, 0.01f, "VanillaToSharpMm(1.06)");
            Near(Penetration.VanillaToSharpMm(1.06f), 21f, 0.5f, "about 21 mm");
        });
    }
}
