using System;
using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;

// AirburstRules (phase 5 Task 14): the proximity fuse's first point, arming, the burst's flight direction and height;
// ChargeTable.HighArcAngle; the flight rules' fragment mode; AccuracyModel.WithShellOffset.
internal static partial class Program
{
    private static void AirburstRulesTests()
    {
        Test("proximity_fuse_first_point_within_radius", () =>
        {
            // North from (0, 0); a pawn 40 cells north: the line is within 5 of it from 35 on.
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 0f, 100f, 0f, 40f, 5f), 35f, 1e-4f, "head-on");
            // A pawn 3 cells to the side: within 5 from 40 - 4 = 36.
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 0f, 100f, 3f, 40f, 5f), 36f, 1e-4f, "3 cells aside");
            // The stretch looked at decides: a step from 30 to 33 does not reach it; one from 33 to 37 does at 35; one that
            // starts inside the radius bursts at its start.
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 30f, 33f, 0f, 40f, 5f), -1f, 0f, "step short of it");
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 33f, 37f, 0f, 40f, 5f), 35f, 1e-4f, "step into it");
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 38f, 42f, 0f, 40f, 5f), 38f, 1e-4f, "step that starts inside");
            // Past it (behind the stretch), off to the side beyond the radius, a radius of 0 on the line.
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 50f, 60f, 0f, 40f, 5f), -1f, 0f, "already past");
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 0f, 100f, 6f, 40f, 5f), -1f, 0f, "6 cells aside");
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, 0f, 100f, 0f, 40f, 0f), 40f, 1e-4f, "radius 0 on the line");
            // Any heading: east, a pawn at (40, 0).
            Near(AirburstRules.FirstWithin(10f, 10f, 1f, 0f, 0f, 100f, 50f, 10f, 5f), 35f, 1e-4f, "east");
        });

        Test("proximity_fuse_same_in_steps_of_1_and_15", () =>
        {
            // The first burst point of a flight cut into steps of 2.8 cells (one tick) or 42 (15 ticks) is the same.
            float speed = 2.8f, arm = AirburstRules.ArmDistance(1, speed);
            float FirstBurst(int ticks)
            {
                for (float a = 0f; a < 100f; a += speed * ticks)
                {
                    float d = AirburstRules.FirstWithin(0f, 0f, 0f, 1f, Math.Max(a, arm), a + speed * ticks, 1.5f, 40f, 5f);
                    if (d >= 0f) return d;
                }
                return -1f;
            }
            Near(FirstBurst(15), FirstBurst(1), 1e-4f, "steps of 15 and of 1");
            True(FirstBurst(1) > 35f && FirstBurst(1) < 40f, "within the radius before the pawn");
        });

        Test("airburst_arms_after_its_arming_ticks", () =>
        {
            Near(AirburstRules.ArmDistance(12, 2.8f), 33.6f, 1e-4f, "12 ticks at 2.8 cells a tick");
            Near(AirburstRules.ArmDistance(0, 2.8f), 0f, 0f, "no arming");
            Near(AirburstRules.ArmDistance(-3, 2.8f), 0f, 0f, "negative arming");
            // A pawn inside the arming distance is no burst: the stretch looked at starts at the arming distance.
            float arm = AirburstRules.ArmDistance(12, 2.8f);
            Near(AirburstRules.FirstWithin(0f, 0f, 0f, 1f, arm, arm + 2.8f, 0f, 20f, 5f), -1f, 0f, "pawn behind the arming point");
        });

        Test("burst_direction_and_height", () =>
        {
            var v = AirburstRules.FlightVector(90f, 0f);
            Near(v.x, 1f, 1e-5f, "east x"); Near(v.y, 0f, 1e-5f, "east y"); Near(v.z, 0f, 1e-5f, "east z");
            v = AirburstRules.FlightVector(0f, -60f);
            Near(v.x, 0f, 1e-5f, "north, down 60: x"); Near(v.y, -0.8660254f, 1e-5f, "north, down 60: y"); Near(v.z, 0.5f, 1e-5f, "north, down 60: z");
            // The 2.5D line: muzzle 1.1 high, a pawn's centre 0.75 high, 0.2 above it, 20 cells out.
            Near(AirburstRules.HeightAt(20f, 20f, 1.1f, 0.75f, 0.2f, 40f), 0.95f, 1e-5f, "at the target");
            Near(AirburstRules.HeightAt(10f, 20f, 1.1f, 0.75f, 0.2f, 40f), 1.025f, 1e-5f, "half way");
            Near(AirburstRules.HeightAt(40f, 20f, 1.1f, 0.75f, 0.2f, 40f), 0f, 0f, "came down at its end");
            Near(AirburstRules.HeightAt(30f, 20f, 1.1f, 0f, -1f, 31f), 0f, 0f, "below the ground is the ground");
        });

        Test("high_arc_angle", () =>
        {
            // Speed 20 cells/s, gravity 9.8: 25 cells is the arc of 71.1 deg (sin 2θ = 0.6125).
            Within(ChargeTable.HighArcAngle(20f * (CombatTuning.Current.speedIsCellsPerSecond ? 1f : 100f / 60f), 25f, 5f), 71.11f, 0.005f, "25 cells at 20 cells/s");
            Near(ChargeTable.HighArcAngle(20f, 1000f, 5f), 45f, 1e-4f, "beyond its range: 45");
            Near(ChargeTable.HighArcAngle(0f, 25f, 5f), 90f, 0f, "speed 0: straight down");
            Near(ChargeTable.HighArcAngle(20f, 0f, 5f), 90f, 0f, "distance 0: straight down");
        });

        Test("fragment_flight_hits_beyond_one_cell_and_where_it_lands", () =>
        {
            var scratch = new List<FlightThing>();
            // A pawn 1 cell from where the fragment is thrown is never hit; one 3 cells out, 0.4 of the time (vanilla's
            // chance for a standing man, in full: no ramp from a muzzle); a shot of the same kind that is not a fragment
            // never hits him there (vanilla's ramp: 0 within 5 cells).
            int near = 0, far = 0, shot = 0, landing = 0;
            const int n = 2000;
            for (uint seed = 1; seed <= n; seed++)
            {
                var w = new FakeFlightWorld();
                w.Add(50, 51, Human(1));
                w.Add(50, 53, Human(2));
                w.target = new FlightTarget { present = false };
                Flight f = Flight.Launch(50.5f, 50.5f, 0f, 1f, 6f, 0f, seed, 50, 56);
                f.fragment = true;
                FlightResult r = FlightRules.Advance(ref f, w, 20, scratch);
                if (r.handle == 1) near++;
                if (r.handle == 2) far++;
                Flight g = Flight.Launch(50.5f, 50.5f, 0f, 1f, 6f, 0f, seed, 50, 56);
                if (FlightRules.Advance(ref g, w, 20, scratch).handle == 2) shot++;
                // The cell where it comes down is judged like any other (a fragment has no aimed cell).
                var w2 = new FakeFlightWorld();
                w2.Add(50, 56, Human(3));
                w2.target = new FlightTarget { present = false };
                Flight h = Flight.Launch(50.5f, 50.5f, 0f, 1f, 6f, 0f, seed, 50, 56);
                h.fragment = true;
                if (FlightRules.Advance(ref h, w2, 20, scratch).handle == 3) landing++;
            }
            Eq(near, 0, "pawn 1 cell out");
            Near(far / (float)n, 0.4f, 0.04f, "pawn 3 cells out");
            Eq(shot, 0, "the same pawn for a shot from a muzzle");
            Near(landing / (float)n, 0.4f, 0.04f, "pawn where it comes down");
            Near(FlightRules.FragmentRamp(50.5f, 50.5f, 50, 51), 0f, 0f, "next cell's centre is 1 away");
            Near(FlightRules.FragmentRamp(50.5f, 50.5f, 51, 51), 1f, 0f, "diagonal cell's centre is 1.41 away");
        });

        Test("fragment_thrown_in_a_wall_cell_hits_the_wall", () =>
        {
            // A fragment thrown from inside a wall's cell (a shell that struck the wall bursts in its cell) stops on it at
            // once, whatever its heading: none comes out on the far side.
            var scratch = new List<FlightThing>();
            foreach (float heading in new[] { 0f, 90f, 180f, 270f, 33f })
            {
                var w = new FakeFlightWorld();
                w.Add(50, 50, Wall(7));
                w.target = new FlightTarget { present = false };
                Flight f = Flight.Launch(50.5f, 50.01f, heading, 1f, 30f, 0f, 1u, 0, 0);
                f.fragment = true;
                FlightResult r = FlightRules.Advance(ref f, w, 40, scratch);
                True(r.end == FlightEnd.Thing && r.handle == 7, "heading " + heading + " hits the wall");
            }
        });

        Test("shell_aim_height_offset", () =>
        {
            // The 76 mm airburst's 1.4: added to the aim; under a roof the aim is held at 2 cells.
            Near(AccuracyModel.WithShellOffset(0.1f, 0.75f, 1.4f, false), 1.5f, 1e-5f, "in the open");
            Near(AccuracyModel.WithShellOffset(0.1f, 0.75f, 1.4f, true), 1.25f, 1e-5f, "roofed: aim height 2");
            Near(AccuracyModel.WithShellOffset(0.1f, 0.75f, 0f, true), 0.1f, 0f, "no offset: unchanged");
            Near(AccuracyModel.WithShellOffset(0f, 0f, 1.4f, false), 1.4f, 1e-5f, "ground cell");
        });
    }
}
