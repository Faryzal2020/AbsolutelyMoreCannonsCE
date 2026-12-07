using System;
using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;

// Steering: the guided round's turn per tick (R-CE 7; phase 5 Task 16).
internal static partial class Program
{
    private static void SteeringTests()
    {
        Test("steering_turns_at_most_the_limit", () =>
        {
            // 0.15 rad a tick (AMC's guided 76 mm) is 8.594 degrees.
            float limit = 0.15f * CombatMath.Rad2Deg;
            Near(Steering.Turn(0f, 30f, 0.15f), limit, 1e-3f, "30 degrees right: the limit");
            Near(Steering.Turn(0f, 330f, 0.15f), 360f - limit, 1e-3f, "30 degrees left: the limit");
            Near(Steering.Turn(0f, 5f, 0.15f), 5f, 1e-4f, "within the limit: onto the bearing");
            Near(Steering.Turn(350f, 2f, 0.15f), 358.594f, 1e-2f, "across north, the short way");
            Near(Steering.Turn(10f, 10f, 0.15f), 10f, 1e-4f, "on the bearing: unchanged");
            Near(Steering.Turn(0f, 30f, 0f), 0f, 0f, "no homing: unchanged");
            Near(Steering.Turn(0f, 89f, 0.15f), limit, 1e-3f, "89 degrees off: still steers");
        });

        Test("steering_stops_past_the_target", () =>
        {
            True(Steering.Passed(0f, 91f), "91 degrees off: passed");
            True(Steering.Passed(0f, 180f), "behind: passed");
            True(!Steering.Passed(0f, 90f), "90 degrees off: not passed");
            Near(Steering.Turn(0f, 120f, 0.15f), 0f, 0f, "120 degrees right: unchanged");
            Near(Steering.Turn(45f, 260f, 0.15f), 45f, 0f, "behind: unchanged");
        });

        Test("steering_bearing_and_rebase", () =>
        {
            Near(Steering.Bearing(0f, 0f, 0f, 10f), 0f, 1e-4f, "north");
            Near(Steering.Bearing(0f, 0f, 10f, 0f), 90f, 1e-4f, "east");
            Near(Steering.Bearing(0f, 0f, -10f, -10f), 225f, 1e-3f, "south-west");
            // A turn in place: the point at the distance flown stays where it was.
            Steering.Rebase(10f, 20f, 0f, 30f, 12f, out float ox, out float oz);
            float px = ox + (float)Math.Sin(30f * CombatMath.Deg2Rad) * 12f, pz = oz + (float)Math.Cos(30f * CombatMath.Deg2Rad) * 12f;
            Near(px, 10f, 1e-4f, "x kept");
            Near(pz, 32f, 1e-4f, "z kept");
        });

        Test("steering_active", () =>
        {
            // The flat round steers from its first tick, whatever its delay (question 8: as with Combat Extended).
            True(Steering.Active(false, 0, 0, 60), "flat: from tick 0");
            // The overhead round: after its delay and past half its flight.
            True(!Steering.Active(true, 239, 600, 240), "before the delay");
            True(!Steering.Active(true, 299, 600, 240), "after the delay, before half");
            True(Steering.Active(true, 300, 600, 240), "half and after the delay");
            True(!Steering.Active(true, 300, 600, 400), "half, before the delay");
        });

        Test("steering_vertical", () =>
        {
            // A 1-cell height error 60 cells short of the target is 0.95 degrees: gone in one tick of 0.15 rad.
            Near(Steering.Vertical(1f, 60f, 0.15f), 0f, 1e-5f, "small error gone");
            Near(Steering.Vertical(-1f, 60f, 0.15f), 0f, 1e-5f, "small error below gone");
            // 5 cells 2 cells short: atan(2.5) = 1.19 rad, 1.04 left: tan x 2 = 3.4.
            Near(Steering.Vertical(5f, 2f, 0.15f), (float)Math.Tan(Math.Atan(2.5) - 0.15) * 2f, 1e-3f, "large error reduced");
            Near(Steering.Vertical(1f, 60f, 0f), 1f, 0f, "no homing: unchanged");
        });

        Test("steering_overhead_origin", () =>
        {
            // The round stands at origin + (destination - origin) x share; a new destination keeps that point.
            float share = 0.6f;
            float ox = 0f, oz = 0f, dx = 0f, dz = 100f;
            float atX = ox + (dx - ox) * share, atZ = oz + (dz - oz) * share;
            Steering.OverheadOrigin(atX, atZ, 8f, 104f, share, ox, oz, out float nx, out float nz);
            Near(nx + (8f - nx) * share, atX, 1e-3f, "x kept");
            Near(nz + (104f - nz) * share, atZ, 1e-3f, "z kept");
            Steering.OverheadOrigin(atX, atZ, 8f, 104f, 1f, ox, oz, out nx, out nz);
            Near(nx, ox, 0f, "landing: origin left");
        });

        Test("steering_flies_onto_an_offset_target", () =>
        {
            // A round launched north at 2.8 cells a tick, its target 20 cells north and 4 east: steered each tick (Turn,
            // Rebase, one tick of flight) it meets the target; unsteered it flies past.
            var w = new FakeFlightWorld { width = 120, height = 120 };
            w.target = PawnTarget(1, 54.5f, 70.5f);
            Flight steered = Flight.Launch(50.5f, 50.5f, 0f, 2.8f, FlightRules.MaxTravel(20f, 0f, false, 0.75f, 1.2f), 0f, 7u, 54, 70);
            Flight straight = steered;
            float heading = 0f;
            var scratch = new List<FlightThing>();
            FlightResult r = default;
            for (int i = 0; i < 100; i++)
            {
                float bearing = Steering.Bearing(steered.X, steered.Z, w.target.x, w.target.z);
                float next = Steering.Turn(heading, bearing, 0.15f);
                Steering.Rebase(steered.originX, steered.originZ, heading, next, steered.travelled, out float nx, out float nz);
                Flight turned = Flight.Launch(nx, nz, next, steered.speed, steered.maxTravel, steered.vertical, steered.seed, steered.destX, steered.destZ);
                turned.travelled = steered.travelled;
                turned.cellX = steered.cellX;
                turned.cellZ = steered.cellZ;
                turned.started = steered.started;
                steered = turned;
                heading = next;
                r = FlightRules.Advance(ref steered, w, 1, scratch);
                if (r.end != FlightEnd.None) break;
            }
            Eq(r.end.ToString(), FlightEnd.Target.ToString(), "steered: on the target");
            FlightResult s = Fly(ref straight, w, 1);
            True(s.end != FlightEnd.Target, "straight: not on the target");
        });
    }
}
