using System;
using AbsolutelyMoreCannons.Standalone.Combat;

internal static partial class Program
{
    private static void ShellingRulesTests()
    {
        Test("shelling_max_range_and_in_range", () =>
        {
            Eq(ShellingRules.MaxRangeTiles(18.9f), 18, "floor fractional range");
            Eq(ShellingRules.MaxRangeTiles(36f), 36, "integer range");
            Eq(ShellingRules.MaxRangeTiles(0f), 0, "zero range");
            Eq(ShellingRules.MaxRangeTiles(-5f), 0, "negative range");
            Eq(ShellingRules.MaxRangeTiles(float.NaN), 0, "NaN range");
            Eq(ShellingRules.MaxRangeTiles(float.PositiveInfinity), 0, "Infinity range");

            True(!ShellingRules.IsWithinRange(0, 18f), "own tile (0) rejected");
            True(!ShellingRules.IsWithinRange(-1, 18f), "negative distance rejected");
            True(ShellingRules.IsWithinRange(1, 18f), "tile 1 in range");
            True(ShellingRules.IsWithinRange(18, 18.9f), "exact floored boundary in range");
            True(!ShellingRules.IsWithinRange(19, 18.9f), "above floored boundary out of range");
        });

        Test("shelling_flight_ticks_and_progress", () =>
        {
            Eq(ShellingRules.FlightTicks(6f, 0.15f), 40, "6 tiles at 0.15/tick");
            Eq(ShellingRules.FlightTicks(18f, 0.15f), 120, "18 tiles at 0.15/tick");
            Eq(ShellingRules.FlightTicks(7f, 0.15f), 47, "7 tiles at 0.15/tick rounds up");
            Eq(ShellingRules.FlightTicks(6f, 0.10f), 60, "75mm LEIG 6 tiles at 0.10/tick");
            Eq(ShellingRules.FlightTicks(0f, 0.15f), 0, "zero distance -> 0 ticks");
            Eq(ShellingRules.FlightTicks(5f, 0f), int.MaxValue, "zero speed -> MaxValue");
            Eq(ShellingRules.FlightTicks(5f, float.NaN), int.MaxValue, "NaN speed -> MaxValue");

            Near(ShellingRules.FlightProgress(-1f, 10f), 0f, 1e-6f, "progress clamped at 0");
            Near(ShellingRules.FlightProgress(5f, 10f), 0.5f, 1e-6f, "mid-flight progress");
            Near(ShellingRules.FlightProgress(12f, 10f), 1f, 1e-6f, "progress clamped at 1");
            Near(ShellingRules.FlightProgress(0f, 0f), 1f, 1e-6f, "zero total distance -> 1");
        });

        Test("shelling_world_scatter_radius", () =>
        {
            Near(ShellingRules.WorldScatterRadius(0f, 18f, 36f), 0f, 1e-6f, "zero error -> 0 scatter");
            float sLowErr = ShellingRules.WorldScatterRadius(0.5f, 18f, 36f);
            float sHighErr = ShellingRules.WorldScatterRadius(1.0f, 18f, 36f);
            True(sHighErr > sLowErr, "higher circularError increases scatter");

            float sNear = ShellingRules.WorldScatterRadius(1.0f, 3.6f, 36f);
            float sMid = ShellingRules.WorldScatterRadius(1.0f, 18f, 36f);
            float sFar = ShellingRules.WorldScatterRadius(1.0f, 36f, 36f);
            True(sFar > sMid && sMid > sNear, "longer range fraction increases scatter");

            // Range fraction floored at 0.1 even for 1 tile out of 100.
            float sVeryNear = ShellingRules.WorldScatterRadius(1.0f, 1f, 100f);
            Near(sVeryNear, 1.0f * 20f * 0.1f, 1e-5f, "range fraction floor at 0.1");
        });

        Test("shelling_max_health_and_damage_and_heal", () =>
        {
            Near(ShellingRules.MaxHealth(0), 100f, 1e-5f, "Undefined tech -> 100");
            Near(ShellingRules.MaxHealth(1), 100f, 1e-5f, "Animal tech -> 100");
            Near(ShellingRules.MaxHealth(2), 200f, 1e-5f, "Neolithic -> 200");
            Near(ShellingRules.MaxHealth(3), 300f, 1e-5f, "Medieval -> 300");
            Near(ShellingRules.MaxHealth(4), 400f, 1e-5f, "Industrial -> 400");
            Near(ShellingRules.MaxHealth(5), 500f, 1e-5f, "Spacer -> 500");
            Near(ShellingRules.MaxHealth(6), 600f, 1e-5f, "Ultra -> 600");
            Near(ShellingRules.MaxHealth(7), 700f, 1e-5f, "Archotech -> 700");
            Near(ShellingRules.MaxHealth(5, healthModifier: 0.5f, techLevelNoImpact: true), 50f, 1e-5f, "Ancients override -> 50");

            Near(ShellingRules.ShellHealthDamage(0f, 0.5f), 0f, 1e-5f, "zero shelling damage");
            Near(ShellingRules.ShellHealthDamage(1f, 0f), 40f, 1e-5f, "min shell roll (0.4x)");
            Near(ShellingRules.ShellHealthDamage(1f, 1f), 150f, 1e-5f, "max shell roll (1.5x)");
            Near(ShellingRules.ShellHealthDamage(25f, 0f), 1000f, 1e-4f, "nuclear min 1000 HP");
            Near(ShellingRules.ShellHealthDamage(25f, 1f), 3750f, 1e-4f, "nuclear max 3750 HP");

            Near(ShellingRules.HealAmountForTicks(400f, 60000), 60f, 1e-4f, "400 HP heals 60 in 1 day");
            Near(ShellingRules.HealAmountForTicks(400f, 30000), 30f, 1e-4f, "400 HP heals 30 in half day");
            Near(ShellingRules.HealAmountForTicks(400f, 0), 0f, 1e-5f, "0 ticks heals 0");
        });

        Test("shelling_counter_battery_and_weights", () =>
        {
            Near(ShellingRules.CounterBatteryBudget(10f), 100f, 1e-5f, "budget floor 100");
            Near(ShellingRules.CounterBatteryBudget(1000f), 3500f, 1e-4f, "budget 1000 * 3.5");

            Eq(ShellingRules.ShellerCooldownTicks(4, 0f), 900, "Industrial min cooldown");
            Eq(ShellingRules.ShellerCooldownTicks(4, 1f), 3600, "Industrial max cooldown");
            Eq(ShellingRules.ShellerCooldownTicks(5, 0f), 600, "Spacer min cooldown");
            Eq(ShellingRules.ShellerCooldownTicks(5, 1f), 2400, "Spacer max cooldown");
            Eq(ShellingRules.ShellerCooldownTicks(6, 0f), 300, "Ultra min cooldown");
            Eq(ShellingRules.ShellerCooldownTicks(7, 1f), 1200, "Archotech max cooldown");

            Eq(ShellingRules.TicksBetweenSalvoShots(0f), 30, "min ticks between shots");
            Eq(ShellingRules.TicksBetweenSalvoShots(1f), 240, "max ticks between shots");

            Eq(ShellingRules.SelectWeightedIndex(null, 0.5f), -1, "null weights -> -1");
            Eq(ShellingRules.SelectWeightedIndex(new float[0], 0.5f), -1, "empty weights -> -1");
            Eq(ShellingRules.SelectWeightedIndex(new[] { 0f, -1f }, 0.5f), -1, "non-positive weights -> -1");
            var w = new[] { 0f, 0.75f, 0.25f };
            Eq(ShellingRules.SelectWeightedIndex(w, 0f), 1, "skip zero weight at 0");
            Eq(ShellingRules.SelectWeightedIndex(w, 0.8f), 2, "pick second positive at 0.8");
            Eq(ShellingRules.SelectWeightedIndex(w, 1f), 2, "pick last positive at 1.0");
        });

        Test("shelling_faction_strength", () =>
        {
            float afterSettlement = ShellingRules.ApplyStrengthPenalty(1f, ShellingRules.DestroyedSettlementPenalty);
            Near(afterSettlement, 0.75f, 1e-5f, "settlement penalty -0.25");
            float afterSite = ShellingRules.ApplyStrengthPenalty(afterSettlement, ShellingRules.DestroyedSitePenalty);
            Near(afterSite, 0.65f, 1e-5f, "site penalty -0.10");

            float floored = ShellingRules.ApplyStrengthPenalty(0.30f, 0.25f);
            Near(floored, 0.25f, 1e-5f, "floor at 0.25");

            float recovered = ShellingRules.RecoverStrengthMultiplier(0.50f, ShellingRules.TicksPerDay);
            Near(recovered, 0.52f, 1e-5f, "+0.02 per day");
            Near(ShellingRules.RecoverStrengthMultiplier(0.99f, ShellingRules.TicksPerDay), 1f, 1e-5f, "capped at 1.0");
        });

        Test("shelling_icon_rotation_math", () =>
        {
            Near(ShellingRules.ScreenHeadingDegreesFromUp(0f, -10f), 0f, 1e-4f, "UI up -> 0 deg");
            Near(ShellingRules.ScreenHeadingDegreesFromUp(10f, 0f), 90f, 1e-4f, "UI right -> 90 deg");
            Near(ShellingRules.ScreenHeadingDegreesFromUp(0f, 10f), 180f, 1e-4f, "UI down -> 180 deg");
            Near(ShellingRules.ScreenHeadingDegreesFromUp(-10f, 0f), 270f, 1e-4f, "UI left -> 270 deg");
            Near(ShellingRules.ScreenHeadingDegreesFromUp(0f, 0f), 0f, 1e-4f, "UI zero delta -> 0 deg");

            // Equator point at (0, 0, 1): normal = (0,0,1), forward0 = Cross(normal, +Y) = (-1, 0, 0) = West.
            // Traveling North (+Y) rotates 90 deg clockwise around +Z normal? Let's verify consistency:
            // Cross(f=(-1,0,0), t=(0,1,0)) = (0,0,-1); dot((0,0,-1),(0,0,1)) = -1 -> -90 deg.
            Near(ShellingRules.SurfaceTangentialRotationDegrees(0f, 0f, 1f, 0f, -0.1f, 1f, 0f, 0.5f, 0.9f), -90f, 5f, "equator north heading");
            Near(ShellingRules.SurfaceTangentialRotationDegrees(0f, 0f, 1f, 0.5f, 0f, 0.9f, -0.5f, 0f, 0.9f), 0f, 1e-3f, "aligned with forward0 -> 0 deg");
            Near(ShellingRules.SurfaceTangentialRotationDegrees(0f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f), 0f, 1e-5f, "degenerate origin -> 0 deg");
        });
    }
}
