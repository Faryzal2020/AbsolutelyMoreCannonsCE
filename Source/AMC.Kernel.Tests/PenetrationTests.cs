using AbsolutelyMoreCannons;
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
            Near(t.bulletBuildingDamageFactor, 0.25f, 0f, "bulletBuildingDamageFactor");
            Near(t.bulletPlantDamageFactor, 0.25f, 0f, "bulletPlantDamageFactor");
            Near(t.ammoFireDamageMultiplier, 1.9f, 0f, "ammoFireDamageMultiplier");
            Near(t.pawnHitDamageScale, 1.25f, 0f, "pawnHitDamageScale");
            Near(t.behindArmorTraumaFactor, 0.25f, 0f, "behindArmorTraumaFactor");
            Near(t.overkillCarryShare, 0.75f, 0f, "overkillCarryShare");
            Near(t.heNeighbourFalloff, 0.5f, 0f, "heNeighbourFalloff");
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
            Near(Penetration.VanillaToBluntMpa(0.45f), 45f, 1e-3f, "VanillaToBluntMpa(0.45)");
            Near(Penetration.BluntToVanilla(0f), 0f, 0f, "BluntToVanilla(0)");
            Near(Penetration.ExplosionPenetrationMpa(549f), 219.6f, 1e-3f, "ExplosionPenetrationMpa(549): 155 mm HE");
            Near(Penetration.ExplosionPenetrationMpa(132f), 52.8f, 1e-3f, "ExplosionPenetrationMpa(132): 76 mm HE");
        });

        Test("hit_penetration_by_armour_category", () =>
        {
            // A Sharp damage def with the round's mm set: mm x 0.05; a Blunt one with its MPa set: MPa x 0.01; a def of
            // neither category, or a field left 0: vanilla's own value for the projectile.
            Near(Penetration.HitToVanilla(ArmourKind.Sharp, 82f, 3813f, 1.2f), 4.1f, 1e-4f, "30x165 APDS, Sharp");
            Near(Penetration.HitToVanilla(ArmourKind.Blunt, 82f, 3813f, 1.2f), 38.13f, 1e-3f, "the same round as Blunt");
            Near(Penetration.HitToVanilla(ArmourKind.Sharp, 0f, 3813f, 1.2f), 1.2f, 0f, "Sharp without mm: vanilla's");
            Near(Penetration.HitToVanilla(ArmourKind.Blunt, 82f, 0f, 1.2f), 1.2f, 0f, "Blunt without MPa: vanilla's");
            Near(Penetration.HitToVanilla(ArmourKind.None, 82f, 3813f, 0.7f), 0.7f, 0f, "neither category: vanilla's");
        });

        Test("secondary_penetration", () =>
        {
            // R-CE 5: an explosive secondary carries 0.8 x its amount in MPa (Vulcan HE's 31: 24.8 MPa, 0.248 vanilla); a
            // sharp one the primary hit's penetration; any other none.
            Near(Penetration.SecondaryToVanilla(true, false, 31f, 1.5f), 0.248f, 1e-5f, "Bomb_Secondary 31");
            Near(Penetration.SecondaryToVanilla(true, true, 31f, 1.5f), 0.248f, 1e-5f, "explosive before sharp");
            Near(Penetration.SecondaryToVanilla(false, true, 22f, 1.5f), 1.5f, 0f, "sharp: the primary's");
            Near(Penetration.SecondaryToVanilla(false, false, 22f, 1.5f), 0f, 0f, "Flame_Secondary 22: none");
        });

        Test("damage_scale", () =>
        {
            Near(Penetration.ScaleDamage(44f), 44f, 0f, "x1 by default");
            Near(Penetration.ScaleDamage(0f), 0f, 0f, "a harmless round stays harmless");
        });

        Test("high_rpm_extra_shot_spacing", () =>
        {
            // Two shots in a tick: the extra shot sits half a tick ahead; three: a third and two thirds.
            Near(HighRpmSpacing.ExtraShotOffset(2, 1, 60f), 30f, 0f, "2 shots, extra 1");
            Near(HighRpmSpacing.ExtraShotOffset(3, 1, 60f), 20f, 0f, "3 shots, extra 1");
            Near(HighRpmSpacing.ExtraShotOffset(3, 2, 60f), 40f, 0f, "3 shots, extra 2");
            Near(HighRpmSpacing.ExtraShotOffset(1, 0, 60f), 0f, 0f, "one shot");
            Near(HighRpmSpacing.ExtraShotOffset(2, 0, 60f), 0f, 0f, "the first shot stays at the muzzle");
        });

        Test("armor_rules_proportional_and_trauma", () =>
        {
            // Sharp P >= A: D x (P - A) / P, and A spent. Stopped: trauma = D x factor x min(1, P / A).
            Near(ArmorRules.Through(100f, 30f, 20f), 33.333f, 1e-3f, "100 at 30 mm through 20 mm");
            Near(ArmorRules.PenetrationAfter(30f, 20f), 10f, 0f, "10 mm left");
            Near(ArmorRules.Trauma(100f, 10f, 20f, 0.25f), 12.5f, 1e-4f, "stopped: quarter x half");
            Near(ArmorRules.Trauma(100f, 30f, 20f, 0.25f), 25f, 1e-4f, "P >= A: full trauma factor");
            Near(ArmorRules.Trauma(100f, 10f, 0f, 0.25f), 0f, 0f, "no armour stops nothing");
            Near(ArmorRules.Overkill(30f, 10f, 0.75f), 15f, 1e-4f, "20 over 10 x 0.75");
            Near(ArmorRules.Overkill(5f, 10f, 0.75f), 0f, 0f, "no overkill");
            // CE's sharp partial-penetration blunt hit: cbrt(blunt MPa x 10000) / 10 x damage/base x armor/penetration.
            Near(ArmorRules.SharpBlunt(44f, 1029.08f, 44f, 21.2f, 30f), 15.37f, 0.05f, "20 mm AP through power armour");
            Near(ArmorRules.SharpBlunt(44f, 1029.08f, 44f, 30f, 30f), 21.75f, 0.05f, "stopped sharp hit");
            // HE spread: the struck part keeps all of it, its parent half, children and siblings a quarter.
            Near(ArmorRules.SpreadDamage(100f, 0.5f, 0), 100f, 1e-4f, "blast on the struck part");
            Near(ArmorRules.SpreadDamage(100f, 0.5f, 1), 50f, 1e-4f, "blast on the parent");
            Near(ArmorRules.SpreadDamage(100f, 0.5f, 2), 25f, 1e-4f, "blast on a child or sibling");
            Near(ArmorRules.SpreadDamage(0f, 0.5f, 0), 0f, 0f, "no damage, no spread");
        });

        Test("bullet_building_factor", () =>
        {
            // CE's Bullet damage type deals a quarter to buildings (vanilla's: 1); the kernel applies the tuning's factor
            // to a Bullet hit on a building only.
            Near(CombatTuning.Current.bulletBuildingDamageFactor, 0.25f, 0f, "default");
            Near(Penetration.BuildingFactor(true, true), 0.25f, 0f, "Bullet on a building");
            Near(Penetration.BuildingFactor(true, false), 1f, 0f, "Bullet on a pawn");
            Near(Penetration.BuildingFactor(false, true), 1f, 0f, "another damage type on a building");
        });

        Test("bullet_plant_factor", () =>
        {
            // CE's Bullet damage type deals a quarter to plants too; the factor applies to a Bullet hit on a plant only.
            Near(Penetration.PlantFactor(true, true), 0.25f, 0f, "Bullet on a plant");
            Near(Penetration.PlantFactor(true, false), 1f, 0f, "Bullet on a pawn");
            Near(Penetration.PlantFactor(false, true), 1f, 0f, "another damage type on a plant");
        });

        Test("explosion_falloff_matches_ce", () =>
        {
            // CE's absolute-distance curve: 1.0 to 1.5 cells, 0.5 at 2.5, 0.25 at 5, 0.10 at 8, 0.05 from 12.
            Near(ExplosionFalloff.CeFactor(0f), 1f, 0f, "CE at 0");
            Near(ExplosionFalloff.CeFactor(1.5f), 1f, 0f, "CE at 1.5");
            Near(ExplosionFalloff.CeFactor(2.5f), 0.5f, 0f, "CE at 2.5");
            Near(ExplosionFalloff.CeFactor(3f), 0.45f, 0f, "CE at 3");
            Near(ExplosionFalloff.CeFactor(5f), 0.25f, 0f, "CE at 5");
            Near(ExplosionFalloff.CeFactor(8f), 0.10f, 1e-6f, "CE at 8");
            Near(ExplosionFalloff.CeFactor(12f), 0.05f, 0f, "CE at 12");
            Near(ExplosionFalloff.CeFactor(20f), 0.05f, 0f, "CE beyond 12");

            // Vanilla's straight line to 0.2 at the radius, and 0.2 beyond it.
            Near(ExplosionFalloff.VanillaFactor(0f, 2.5f), 1f, 0f, "vanilla at 0");
            Near(ExplosionFalloff.VanillaFactor(2.5f, 2.5f), 0.2f, 0f, "vanilla at the radius");
            Near(ExplosionFalloff.VanillaFactor(3f, 2.5f), 0.2f, 0f, "vanilla beyond the radius");

            // The 76 mm HE's three wall numbers and the radius-1 filler's neighbour factor.
            Near(ExplosionFalloff.Ratio(1f, 2.5f), 528f / 358.4f, 0.01f, "76 mm at 1 cell");
            Near(ExplosionFalloff.Ratio(2f, 2.5f), 396f / 190.4f, 0.01f, "76 mm at 2 cells");
            Near(ExplosionFalloff.Ratio(3f, 2.5f), 238f / 105.6f, 0.01f, "76 mm at 3 cells");
            Near(ExplosionFalloff.Ratio(1f, 1f), 5f, 0f, "radius-1 filler neighbour");
        });

        Test("explosion_penetration", () =>
        {
            // R-CE 4: an explosion carries 0.4 x its damage in MPa, through the blunt constant: the 155 mm HE's 549 is
            // 219.6 MPa, 2.196 vanilla; the 76 mm HE's 132 is 0.528.
            Near(Penetration.ExplosionToVanilla(549f), 2.196f, 1e-4f, "155 mm HE");
            Near(Penetration.ExplosionToVanilla(132f), 0.528f, 1e-5f, "76 mm HE");
            Near(Penetration.ExplosionToVanilla(0f), 0f, 0f, "no damage, no penetration");
        });

        Test("explosion_wall_factor", () =>
        {
            // Combat Extended removes vanilla's Wall damageMultipliers (Bomb x2): the tuning's explosionWallMultiplier 1
            // replaces the wall's own 2, so an AMC explosion's damage at a wall's cell is halved before the game doubles it.
            Near(CombatTuning.Current.explosionWallMultiplier, 1f, 0f, "default");
            Near(Penetration.ExplosionWallFactor(2f), 0.5f, 0f, "Bomb on vanilla's Wall");
            Near(Penetration.ExplosionWallFactor(0f), 1f, 0f, "a damage def the wall has no entry for");
            Near(Penetration.ExplosionWallFactor(-1f), 1f, 0f, "no entry");
        });

        Test("explosion_thing_factor", () =>
        {
            // CE's Bullet building factor (0.25) reaches explosions of that type; CE's wall rule replaces the Wall's own
            // Bomb x2 by 1. One factor per thing damaged.
            Near(Penetration.ExplosionThingFactor(true, true, 0f), 0.25f, 0f, "Bullet blast on a building");
            Near(Penetration.ExplosionThingFactor(true, false, 0f), 1f, 0f, "Bullet blast on a pawn");
            Near(Penetration.ExplosionThingFactor(false, true, 0f), 1f, 0f, "Bomb blast on a turret");
            Near(Penetration.ExplosionThingFactor(false, true, 2f), 0.5f, 0f, "Bomb blast on vanilla's Wall");
            Near(Penetration.ExplosionThingFactor(true, true, 0f) * Penetration.ExplosionThingFactor(false, false, 0f), 0.25f, 0f, "independent");
        });

        Test("power_armour_is_about_21_mm", () =>
        {
            // Vanilla power armour's sharp 1.06 is about CE's 20 mm.
            Near(Penetration.VanillaToSharpMm(1.06f), 21.2f, 0.01f, "VanillaToSharpMm(1.06)");
            Near(Penetration.VanillaToSharpMm(1.06f), 21f, 0.5f, "about 21 mm");
        });
    }
}
