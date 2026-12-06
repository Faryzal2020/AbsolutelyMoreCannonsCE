using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;

// ChargeTable: the charge an indirect gun uses for a distance, and its flight time (R-CE section 11).
internal static partial class Program
{
    private static void ChargeTableTests()
    {
        float[] gct = { 50f, 75f, 100f, 125f, 150f };
        float[] sig = { 30f, 60f, 90f, 120f };

        Test("charge_picks_smallest_that_reaches", () =>
        {
            // Range at 45 degrees is v^2 / g, g = 9.8 x gravityFactor / 5 cells/s^2: charge 50 reaches about 255 cells.
            Near(ChargeTable.MaxRange(50f, 5f), 255.1f, 0.1f, "MaxRange(50, 5)");
            Near(ChargeTable.MaxRange(30f, 5f), 91.8f, 0.1f, "MaxRange(30, 5)");
            Eq(ChargeTable.Pick(gct, 60f, 5f), 0, "155 mm at 60 cells");
            Eq(ChargeTable.Pick(gct, 250f, 5f), 0, "155 mm at 250 cells");
            Eq(ChargeTable.Pick(gct, 300f, 5f), 1, "155 mm at 300 cells");
            Eq(ChargeTable.Pick(gct, 1000f, 5f), 2, "155 mm at 1000 cells");
            // The sIG 33 switches from 30 to 60 at about 92 cells.
            Eq(ChargeTable.Pick(sig, 80f, 5f), 0, "sIG 33 at 80 cells");
            Eq(ChargeTable.Pick(sig, 100f, 5f), 1, "sIG 33 at 100 cells");
            // The list's order does not matter: the smallest speed that reaches.
            Eq(ChargeTable.Pick(new List<float> { 150f, 50f, 100f }, 200f, 5f), 1, "unordered list");
            Eq(ChargeTable.Pick(new float[0], 100f, 5f), -1, "no charges");
        });

        Test("charge_beyond_all_picks_last", () =>
        {
            Eq(ChargeTable.Pick(gct, 5000f, 5f), 4, "155 mm at 5000 cells");
            Eq(ChargeTable.Pick(sig, 2000f, 5f), 3, "sIG 33 at 2000 cells");
        });

        Test("flight_ticks_never_zero", () =>
        {
            True(ChargeTable.FlightTicks(0f, 100f, 5f) >= 1, "speed 0");
            True(ChargeTable.FlightTicks(50f, 0f, 5f) >= 1, "distance 0");
            True(ChargeTable.FlightTicks(0f, 0f, 5f) >= 1, "speed 0, distance 0");
            True(ChargeTable.FlightTicks(50f, 100f, 0f) >= 1, "no gravity");
            True(ChargeTable.FlightTicks(-5f, 100f, 5f) >= 1, "negative speed");
            True(ChargeTable.FlightTicks(50f, 1e6f, 5f) >= 1, "beyond the charge's range");
            Near(ChargeTable.MaxRange(0f, 5f), 0f, 0f, "MaxRange of speed 0");
        });

        Test("gct_155_lands_in_about_ten_seconds", () =>
        {
            // R-CE 11's worked flight times of the 155 mm on charge 50, within 10 %.
            float[] dist = { 30f, 60f, 100f, 150f, 200f, 250f };
            float[] seconds = { 10.2f, 10.2f, 10.0f, 9.8f, 9.3f, 8.1f };
            for (int k = 0; k < dist.Length; k++)
            {
                int charge = ChargeTable.Pick(gct, dist[k], 5f);
                Eq(charge, 0, "charge at " + dist[k]);
                Within(ChargeTable.FlightTicks(gct[charge], dist[k], 5f), seconds[k] * 60f, 0.10f, "flight ticks at " + dist[k] + " cells");
            }
        });
    }
}
