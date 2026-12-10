using System;
using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;

// FlightRules: what a step of a kernel projectile's flat flight hits, and where its flight ends (phase 5 Task 9).
internal static partial class Program
{
    /// <summary>A cell map for the flight rules: things per cell, map bounds, the intended target, an optional shield.</summary>
    private sealed class FakeFlightWorld : IFlightWorld
    {
        public readonly Dictionary<(int, int), List<FlightThing>> cells = new Dictionary<(int, int), List<FlightThing>>();
        public int width = 250;
        public int height = 250;
        public FlightTarget target;
        // A shield: a circle the flight may not cross (0 radius: none).
        public float shieldX, shieldZ, shieldRadius;
        public int targetReads;

        public void Add(int x, int z, FlightThing t)
        {
            if (!cells.TryGetValue((x, z), out var list)) cells[(x, z)] = list = new List<FlightThing>();
            list.Add(t);
        }

        public bool InBounds(int x, int z) => x >= 0 && z >= 0 && x < width && z < height;

        public void ThingsAt(int x, int z, List<FlightThing> into)
        {
            if (cells.TryGetValue((x, z), out var list)) into.AddRange(list);
        }

        public bool Intercepted(float x0, float z0, float x1, float z1)
        {
            if (shieldRadius <= 0f) return false;
            // The segment crosses the circle's outline.
            bool in0 = (x0 - shieldX) * (x0 - shieldX) + (z0 - shieldZ) * (z0 - shieldZ) <= shieldRadius * shieldRadius;
            bool in1 = (x1 - shieldX) * (x1 - shieldX) + (z1 - shieldZ) * (z1 - shieldZ) <= shieldRadius * shieldRadius;
            return in0 != in1;
        }

        public FlightTarget Target()
        {
            targetReads++;
            return target;
        }
    }

    private static FlightThing Wall(int handle) => new FlightThing { handle = handle, fullFill = true, fillPercent = 1f };
    private static FlightThing Sandbag(int handle) => new FlightThing { handle = handle, fillPercent = 0.55f };
    private static FlightThing Human(int handle, bool own = false) => new FlightThing { handle = handle, isPawn = true, bodySize = 1f, standing = true, friendlyFactor = 1f, own = own };

    private static FlightTarget PawnTarget(int handle, float x, float z, float bodySize = 1f, float height = 1.5f)
        => new FlightTarget { present = true, isPawn = true, handle = handle, x = x, z = z, halfWidth = FlightRules.TargetHalfWidth(bodySize), halfHeight = height / 2f };

    // A flight north (heading 0) from (x, z) with a pawn target `distance` cells ahead; maxTravel from FlightRules.
    private static Flight NorthFlight(float x, float z, float distance, float vertical = 0f, bool groundTarget = false, float speed = 2.75f, uint seed = 1)
    {
        float max = FlightRules.MaxTravel(distance, vertical, groundTarget, 0.75f, 1.2f);
        return Flight.Launch(x, z, 0f, speed, max, vertical, seed, (int)Math.Floor(x), (int)Math.Floor(z + distance));
    }

    // Flies until the flight ends (at most `limit` calls of `ticks` ticks each).
    private static FlightResult Fly(ref Flight f, IFlightWorld w, int ticks, int limit = 2000)
    {
        var scratch = new List<FlightThing>();
        for (int i = 0; i < limit; i++)
        {
            FlightResult r = FlightRules.Advance(ref f, w, ticks, scratch);
            if (r.end != FlightEnd.None) return r;
        }
        return new FlightResult { end = FlightEnd.None, handle = -1 };
    }

    private static void FlightRulesTests()
    {
        Test("wall_in_first_cell_beyond_footprint_stops_the_shot", () =>
        {
            // A 3x3 turret on cells (9..11, 9..11), its barrel tip on its north edge (10.5, 12.0). A wall in (10, 12), the
            // first cell beyond the footprint, stops the shot at once: there is no free zone for walls near the muzzle.
            var w = new FakeFlightWorld();
            for (int x = 9; x <= 11; x++) for (int z = 9; z <= 11; z++) w.Add(x, z, new FlightThing { handle = 99, own = true, fullFill = true, fillPercent = 1f });
            w.Add(10, 12, Wall(7));
            w.target = PawnTarget(5, 10.5f, 30.5f);
            Flight f = NorthFlight(10.5f, 12.0f, 18.5f).WithOwnRect(9, 9, 11, 11);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Thing", "a wall in the first cell beyond the footprint: end");
            Eq(r.handle, 7, "a wall in the first cell beyond the footprint: the wall");
            True(f.travelled < 0.01f, "stopped where it enters the wall's cell: " + f.travelled);

            // The tip inside the footprint (a long turret's tip on its own cells): its own full-fill cells never stop it,
            // and a wall 2 cells beyond the footprint does.
            var w2 = new FakeFlightWorld();
            for (int x = 9; x <= 11; x++) for (int z = 9; z <= 11; z++) w2.Add(x, z, new FlightThing { handle = 99, own = true, fullFill = true, fillPercent = 1f });
            w2.Add(10, 13, Wall(8));
            w2.target = PawnTarget(5, 10.5f, 30.5f);
            Flight f2 = NorthFlight(10.5f, 11.5f, 19f).WithOwnRect(9, 9, 11, 11);
            FlightResult r2 = Fly(ref f2, w2, 1);
            Eq(r2.handle, 8, "a wall 2 cells beyond the footprint: the wall");
            Near(f2.travelled, 1.5f, 0.01f, "stopped where it enters the wall's cell (13.0)");

            // Cover inside vanilla's 5-cell zone of the muzzle is never rolled (the distance ramp is 0 there).
            Near(FlightRules.Ramp(10.5f, 12f, 10, 14), 0f, 0f, "ramp 2.5 cells from the muzzle");
            Near(FlightRules.Ramp(10.5f, 12f, 10, 30), 1f, 0f, "ramp 18.5 cells from the muzzle");
            Near(FlightRules.Ramp(0.5f, 0.5f, 0, 8), (64f - 25f) / (144f - 25f), 1e-5f, "ramp 8 cells from the muzzle");
        });

        Test("launcher_and_its_gunner_are_never_hit", () =>
        {
            // Footprints 3x3 and 8x8: the turret's own cells (full fill), its gunner standing next to it and the launcher
            // (the gunner) are marked own. Shots in 36 headings from the tip, each with 20 seeds, over flat ground with a
            // target 20 cells away: no shot ever ends on an own thing.
            foreach (int size in new[] { 3, 8 })
            {
                int min = 100, max = 100 + size - 1;
                float cx = 100 + size / 2f, cz = 100 + size / 2f;
                int hits = 0;
                for (int k = 0; k < 36; k++)
                {
                    float heading = k * 10f;
                    float rad = heading * CombatMath.Deg2Rad;
                    float dx = (float)Math.Sin(rad), dz = (float)Math.Cos(rad);
                    float tipX = cx + dx * (size / 2f), tipZ = cz + dz * (size / 2f);
                    var w = new FakeFlightWorld();
                    for (int x = min; x <= max; x++) for (int z = min; z <= max; z++) w.Add(x, z, new FlightThing { handle = 99, own = true, fullFill = true, fillPercent = 1f });
                    // The gunner in the cell just outside the footprint along the line of fire, and a second launcher
                    // pawn 8 cells out on the line (beyond the ramp's zero zone): both own.
                    w.Add((int)Math.Floor(tipX + dx * 0.6f), (int)Math.Floor(tipZ + dz * 0.6f), Human(98, own: true));
                    w.Add((int)Math.Floor(tipX + dx * 8.5f), (int)Math.Floor(tipZ + dz * 8.5f), Human(97, own: true));
                    w.target = PawnTarget(5, tipX + dx * 20f, tipZ + dz * 20f);
                    for (uint seed = 1; seed <= 20; seed++)
                    {
                        float maxT = FlightRules.MaxTravel(20f, 0f, false, 0.75f, 1.2f);
                        Flight f = Flight.Launch(tipX, tipZ, heading, 2.75f, maxT, 0f, seed, (int)Math.Floor(tipX + dx * 20f), (int)Math.Floor(tipZ + dz * 20f)).WithOwnRect(min, min, max, max);
                        FlightResult r = Fly(ref f, w, 1);
                        if (r.end == FlightEnd.Thing && r.handle >= 97) hits++;
                        if (r.end != FlightEnd.Target) True(false, $"{size}x{size} heading {heading} seed {seed}: ended {r.end} {r.handle}");
                    }
                }
                Eq(hits, 0, $"{size}x{size}: shots ending on the turret, its gunner or the launcher");
            }
        });

        Test("intended_target_hit_needs_line_and_height", () =>
        {
            var w = new FakeFlightWorld();
            // A human (half width 0.25, height 1.5) 20 cells north of the muzzle.
            w.target = PawnTarget(5, 50.5f, 70.5f);
            Flight f = NorthFlight(50.5f, 50.5f, 20f);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Target", "on the line, at the aim point's height");
            Eq(r.handle, 5, "the target");
            Near(f.travelled, 20f, 0.01f, "met where its centre is along the line");

            // 0.2 cells to the side: still within its half width; 0.3: beside it.
            w.target = PawnTarget(5, 50.7f, 70.5f);
            f = NorthFlight(50.5f, 50.5f, 20f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "0.2 cells aside");
            w.target = PawnTarget(5, 50.8f, 70.5f);
            f = NorthFlight(50.5f, 50.5f, 20f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "0.3 cells aside: flies on to the ground");

            // Height: within half the target's height above or below the aim point.
            w.target = PawnTarget(5, 50.5f, 70.5f);
            f = NorthFlight(50.5f, 50.5f, 20f, vertical: 0.7f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "0.7 above the aim point (half height 0.75)");
            f = NorthFlight(50.5f, 50.5f, 20f, vertical: -0.7f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "0.7 below the aim point");
            f = NorthFlight(50.5f, 50.5f, 20f, vertical: 0.8f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "0.8 above: over it");

            // A body of size 3 is clamped to half width 0.5, a body of 0.2 to 0.125.
            Near(FlightRules.TargetHalfWidth(3f), 0.5f, 1e-6f, "half width of body size 3");
            Near(FlightRules.TargetHalfWidth(0.2f), 0.125f, 1e-6f, "half width of body size 0.2");
            Near(FlightRules.TargetHalfWidth(1f), 0.25f, 1e-6f, "half width of body size 1");

            // A lying pawn (height 0.45): a shot 0.3 above the aim point passes over it.
            w.target = PawnTarget(5, 50.5f, 70.5f, height: 0.45f);
            f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, FlightRules.MaxTravel(20f, 0.3f, false, 0.225f, 1.2f), 0.3f, 1, 50, 70);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "0.3 above a lying pawn's aim point");

            // A building target: met in the first of its cells the line enters.
            w.target = new FlightTarget { present = true, isPawn = false, handle = 6, x = 51f, z = 71f, halfHeight = 0.55f, minX = 50, minZ = 70, maxX = 51, maxZ = 71 };
            f = NorthFlight(50.5f, 50.5f, 20.5f);
            r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Target", "a 2x2 building");
            Eq(r.handle, 6, "the building");
            Near(f.travelled, 19.5f, 0.01f, "met where the line enters its cells");
        });

        Test("target_that_stepped_aside_is_missed", () =>
        {
            var w = new FakeFlightWorld();
            w.target = PawnTarget(5, 50.5f, 90.5f);
            Flight f = NorthFlight(50.5f, 50.5f, 40f);
            var scratch = new List<FlightThing>();
            // Five ticks out the target steps one cell east; the shot goes on along its line.
            for (int i = 0; i < 5; i++) Eq(FlightRules.Advance(ref f, w, 1, scratch).end.ToString(), "None", "in flight, tick " + i);
            w.target = PawnTarget(5, 51.5f, 90.5f);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Ground", "the target stepped aside");
            Near(f.travelled, 70f, 0.01f, "flies on to 1.5 x 40 + 10");

            // A target that is gone (destroyed in flight): the shot goes on to the ground.
            w.target = new FlightTarget { present = false };
            f = NorthFlight(50.5f, 50.5f, 40f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "the target is gone");
        });

        Test("short_shot_lands_before_the_target", () =>
        {
            // From muzzle height 1.2 at a human's centre (0.75) 30 cells away, 2 below the aim point: the line meets the
            // ground at 30 x 1.2 / (1.2 - (0.75 - 2)) = 14.69 cells.
            float max = FlightRules.MaxTravel(30f, -2f, false, 0.75f, 1.2f);
            Near(max, 30f * 1.2f / (1.2f + 1.25f), 1e-3f, "ground meeting point");
            var w = new FakeFlightWorld();
            w.target = PawnTarget(5, 50.5f, 80.5f);
            Flight f = NorthFlight(50.5f, 50.5f, 30f, vertical: -2f);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Ground", "a short shot ends on the ground");
            Near(f.travelled, max, 1e-3f, "where its line meets the ground");
            // At least 1 cell from the muzzle.
            Near(FlightRules.MaxTravel(2f, -50f, false, 0.75f, 1.2f), 1f, 1e-6f, "never closer than 1 cell");
            // 0.7 below (within half height): not short.
            Near(FlightRules.MaxTravel(30f, -0.7f, false, 0.75f, 1.2f), 55f, 1e-4f, "within half height flies on");
        });

        Test("over_shot_flies_past", () =>
        {
            Near(FlightRules.MaxTravel(30f, 2f, false, 0.75f, 1.2f), 55f, 1e-4f, "30 cells: 1.5 x 30 + 10");
            Near(FlightRules.MaxTravel(0f, 0f, false, 0.75f, 1.2f), 10f, 1e-4f, "a target at the muzzle: 10");
            var w = new FakeFlightWorld();
            w.target = PawnTarget(5, 50.5f, 80.5f);
            Flight f = NorthFlight(50.5f, 50.5f, 30f, vertical: 2f);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Ground", "over the target");
            Near(f.travelled, 55f, 1e-3f, "lands at 1.5 x 30 + 10");
            // Beyond the map's edge it leaves the map instead (no impact).
            w.height = 70;
            f = NorthFlight(50.5f, 50.5f, 15f, vertical: 2f);
            Eq(Fly(ref f, w, 1).end.ToString(), "LeftMap", "leaves the map at z 70");
            Near(f.travelled, 19.5f, 1e-3f, "where it enters the first cell off the map");
        });

        Test("ground_target_lands_on_its_cell", () =>
        {
            // A ground cell 40 cells north: the aim point is on the ground, so the line meets it there.
            Near(FlightRules.MaxTravel(40f, 0f, true, 0f, 1.1f), 40f, 1e-4f, "ground target");
            Near(FlightRules.MaxTravel(40f, -0.5f, true, 0f, 1.1f), 40f * 1.1f / 1.6f, 1e-3f, "below a ground target: short");
            // A shot a little above a ground cell comes down beyond it, where its line from the muzzle meets the ground
            // (the fix wave's I2: it used to fly on to 1.5 x the distance + 10); short of it when a little below.
            Near(FlightRules.MaxTravel(40f, 0.14f, true, 0f, 1.19f), 40f * 1.19f / 1.05f, 1e-3f, "a little above a ground target: where its line meets the ground");
            Near(FlightRules.MaxTravel(40f, -0.14f, true, 0f, 1.19f), 40f * 1.19f / 1.33f, 1e-3f, "a little below a ground target: short");
            Near(FlightRules.MaxTravel(40f, 0.5f, true, 0f, 1.1f), 70f, 1e-4f, "above a ground target, meeting the ground beyond the fly-on distance: flies on");
            Near(FlightRules.MaxTravel(40f, 1.1f, true, 0f, 1.1f), 70f, 1e-4f, "level with the muzzle at a ground target: flies on");
            Near(FlightRules.MaxTravel(40f, 2f, true, 0f, 1.1f), 70f, 1e-4f, "rising at a ground target: flies on");
            Near(FlightRules.MaxTravel(0.3f, 0f, true, 0f, 1.1f), 1f, 1e-6f, "a ground target at the muzzle: 1 cell");
            var w = new FakeFlightWorld();
            Flight f = NorthFlight(50.5f, 50.5f, 40f, groundTarget: true);
            int ticks = 0;
            var scratch = new List<FlightThing>();
            FlightResult r;
            do { r = FlightRules.Advance(ref f, w, 1, scratch); ticks++; } while (r.end == FlightEnd.None && ticks < 100);
            Eq(r.end.ToString(), "Ground", "lands");
            Eq(ticks, 15, "40 cells at 2.75 a tick: 15 ticks");
            Eq(FlightRules.TicksToReach(0f, 40f, 2.75f), 15, "TicksToReach(0, 40, 2.75)");
            Eq(FlightRules.TicksToReach(38.5f, 40f, 2.75f), 1, "TicksToReach(38.5, 40, 2.75)");
            Eq(FlightRules.TicksToReach(40f, 40f, 2.75f), 1, "TicksToReach at the distance");
            Eq(FlightRules.TicksToReach(0f, 40f, 0f), 1, "TicksToReach at speed 0");
        });

        Test("ground_cell_arrival_meets_what_stands_there", () =>
        {
            // A pawn 1.5 cells tall standing on the aimed ground cell 40 cells north (the fix wave's I2): the aim point is
            // the ground under him, 0.75 below his centre (aimAbove -0.75), and the arrival rule an aimed pawn gets meets
            // him where the shot's line passes through his body (0 to 1.5 above the ground at his distance).
            var w = new FakeFlightWorld();
            FlightTarget standing = PawnTarget(5, 50.5f, 90.5f);
            standing.aimAbove = -0.75f;
            w.target = standing;
            Flight f = NorthFlight(50.5f, 50.5f, 40f, vertical: 0.1f, groundTarget: true);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Target", "0.1 above the ground at his cell: meets him");
            Eq(r.handle, 5, "the pawn standing there");
            Near(f.travelled, 40f, 1e-3f, "at his distance");
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 1.4f, groundTarget: true);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "1.4 above the ground (his head): meets him");
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 1.6f, groundTarget: true);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "1.6 above the ground: over his head");
            Near(f.travelled, 70f, 1e-3f, "and flies on (level with the muzzle or above)");
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: -0.1f, groundTarget: true);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "0.1 below the ground at his cell: comes down short");
            Near(f.travelled, 40f * 1.2f / 1.3f, 1e-3f, "where its line meets the ground");
            // In 15-tick steps the same (nothing depends on the camera).
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 0.1f, groundTarget: true);
            Eq(Fly(ref f, w, 15).end.ToString(), "Target", "in 15-tick steps: meets him");
            // A sandbag (0.5 tall: half height 0.25, aimAbove -0.25) on the aimed cell: met when the shot enters its cell
            // no higher than its top.
            w.target = new FlightTarget { present = true, isPawn = false, handle = 6, halfHeight = 0.25f, aimAbove = -0.25f, minX = 50, minZ = 90, maxX = 50, maxZ = 90 };
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 0.3f, groundTarget: true);
            r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Target", "0.3 above the ground: meets the sandbag");
            Near(f.travelled, 39.5f, 1e-3f, "where the line enters its cell");
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 0.6f, groundTarget: true);
            Eq(Fly(ref f, w, 1).end.ToString(), "Ground", "0.6 above the ground: over the sandbag");
            // An aimed target (aimAbove 0) is judged as before.
            w.target = PawnTarget(7, 50.5f, 90.5f);
            f = NorthFlight(50.5f, 50.5f, 40f, vertical: 0.7f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "an aimed pawn, 0.7 above his centre: met");
        });

        Test("zero_speed_and_zero_distance_end_at_once", () =>
        {
            var w = new FakeFlightWorld();
            Flight f = NorthFlight(50.5f, 50.5f, 30f, groundTarget: true, speed: 0f);
            FlightResult r = FlightRules.Advance(ref f, w, 1, new List<FlightThing>());
            Eq(r.end.ToString(), "Ground", "speed 0: the whole flight in one step");
            Near(f.travelled, 30f, 1e-4f, "speed 0: at the cell");
            // A target exactly at the muzzle is met on the first step.
            w.target = PawnTarget(5, 50.5f, 50.6f);
            f = NorthFlight(50.5f, 50.5f, 0.1f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "a target at the muzzle");
        });

        Test("cover_and_pawns_on_the_way_use_vanillas_chances", () =>
        {
            Near(FlightRules.PawnChance(Human(1), 1f), 0.4f, 1e-6f, "standing human");
            var lying = Human(1); lying.standing = false;
            Near(FlightRules.PawnChance(lying, 1f), 0.04f, 1e-6f, "lying human");
            var friend = Human(1); friend.friendlyFactor = 0.5f;
            Near(FlightRules.PawnChance(friend, 0.5f), 0.1f, 1e-6f, "friendly, half ramp");
            var big = Human(1); big.bodySize = 4f;
            Near(FlightRules.PawnChance(big, 1f), 0.8f, 1e-6f, "body size clamped to 2");
            Near(FlightRules.CoverChance(Sandbag(1), false, 1f), 0.0825f, 1e-6f, "sandbags");
            Near(FlightRules.CoverChance(Sandbag(1), true, 1f), 0.55f, 1e-6f, "sandbags next to the target's cell");
            var door = new FlightThing { fullFill = true, openDoor = true, fillPercent = 1f };
            Near(FlightRules.CoverChance(door, false, 1f), 0.05f, 1e-6f, "open door");
            var plant = new FlightThing { fillPercent = 0.2f };
            Near(FlightRules.CoverChance(plant, false, 1f), 0f, 0f, "fill 0.2 is not cover");

            // A sandbag line 20 cells out stops about 8.25% of 2000 shots; a hostile 20 cells out about 40%.
            int stopped = 0, pawnHits = 0;
            for (uint seed = 1; seed <= 2000; seed++)
            {
                var w = new FakeFlightWorld();
                w.Add(50, 70, Sandbag(3));
                w.target = new FlightTarget { present = false };
                Flight f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, 40f, 0f, seed, 50, 90);
                if (Fly(ref f, w, 1).handle == 3) stopped++;
                var w2 = new FakeFlightWorld();
                w2.Add(50, 70, Human(4));
                w2.target = new FlightTarget { present = false };
                f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, 40f, 0f, seed, 50, 90);
                if (Fly(ref f, w2, 1).handle == 4) pawnHits++;
            }
            Near(stopped / 2000f, 0.0825f, 0.02f, "share stopped by the sandbags");
            Near(pawnHits / 2000f, 0.4f, 0.04f, "share stopped by the hostile on the way");
        });

        Test("shield_stops_the_shot", () =>
        {
            var w = new FakeFlightWorld { shieldX = 50.5f, shieldZ = 75.5f, shieldRadius = 3f };
            w.target = PawnTarget(5, 50.5f, 90.5f);
            Flight f = NorthFlight(50.5f, 50.5f, 40f);
            Eq(Fly(ref f, w, 1).end.ToString(), "Intercepted", "a shield on the way");
        });

        Test("same_result_in_steps_of_1_and_15", () =>
        {
            // A fixed cell map: walls, sandbags and pawns scattered over a 120x120 map. 200 shots, seeded, each flown in
            // single ticks and in steps of 15 ticks: the same end, the same thing and the same place.
            var rng = new Random(9);
            var w = new FakeFlightWorld { width = 120, height = 120 };
            int handle = 10;
            for (int i = 0; i < 260; i++)
            {
                int x = rng.Next(120), z = rng.Next(120);
                int kind = rng.Next(4);
                w.Add(x, z, kind == 0 ? Wall(handle) : kind == 1 ? Sandbag(handle) : Human(handle));
                handle++;
            }
            int differ = 0;
            var ends = new Dictionary<string, int>();
            for (int s = 0; s < 200; s++)
            {
                float x = 20f + (float)rng.NextDouble() * 80f, z = 20f + (float)rng.NextDouble() * 80f;
                float heading = (float)rng.NextDouble() * 360f;
                float speed = 0.5f + (float)rng.NextDouble() * 3.5f;
                float distance = 5f + (float)rng.NextDouble() * 60f;
                float vertical = rng.Next(4) == 0 ? -2f : rng.Next(4) == 0 ? 2f : 0f;
                float rad = heading * CombatMath.Deg2Rad;
                float tx = x + (float)Math.Sin(rad) * distance, tz = z + (float)Math.Cos(rad) * distance;
                w.target = PawnTarget(1, tx, tz);
                uint seed = (uint)rng.Next();
                float max = FlightRules.MaxTravel(distance, vertical, false, 0.75f, 1.2f);
                Flight a = Flight.Launch(x, z, heading, speed, max, vertical, seed, (int)Math.Floor(tx), (int)Math.Floor(tz));
                Flight b = a;
                FlightResult ra = Fly(ref a, w, 1);
                FlightResult rb = Fly(ref b, w, 15);
                string k = ra.end.ToString();
                ends[k] = ends.TryGetValue(k, out int n) ? n + 1 : 1;
                if (ra.end != rb.end || ra.handle != rb.handle || Math.Abs(a.travelled - b.travelled) > 1e-4f) differ++;
            }
            Eq(differ, 0, "shots whose end differs between steps of 1 and 15 ticks");
            // The sequence exercises every way a flight ends.
            foreach (string k in new[] { "Thing", "Target", "Ground", "LeftMap" }) True(ends.ContainsKey(k), "some shots end: " + k);
            Console.WriteLine("  ends: " + string.Join(", ", ends));
        });

        Test("shift_in_flight_keeps_the_distance_flown", () =>
        {
            // 10 cells flown north, then the line is shifted half a cell east (as shared code moves a shot in flight); a
            // wall in the cell the shifted point stands in stops it where it stands: travelled stays 10, not 0.
            var w = new FakeFlightWorld();
            w.target = new FlightTarget { present = false };
            Flight f = Flight.Launch(50.5f, 50.5f, 0f, 1f, 40f, 0f, 1, 50, 90);
            var scratch = new List<FlightThing>();
            for (int i = 0; i < 10; i++) FlightRules.Advance(ref f, w, 1, scratch);
            Near(f.travelled, 10f, 1e-4f, "flown before the shift");
            f.Shift(0.6f, 0f);
            w.Add(51, 60, Wall(7));
            FlightResult r = FlightRules.Advance(ref f, w, 1, scratch);
            Eq(r.handle, 7, "the wall in the shifted point's cell");
            Near(f.travelled, 10f, 1e-4f, "stopped where it stands after the shift");
        });

        Test("rolls_are_fixed_by_seed_and_cell", () =>
        {
            Near(FlightRules.Hash01(7u, 3, 4, 0), FlightRules.Hash01(7u, 3, 4, 0), 0f, "same seed, cell and index");
            True(FlightRules.Hash01(7u, 3, 4, 0) != FlightRules.Hash01(8u, 3, 4, 0), "another seed");
            True(FlightRules.Hash01(7u, 3, 4, 0) != FlightRules.Hash01(7u, 4, 3, 0), "another cell");
            // Uniform enough: the mean of 10000 rolls near 0.5, all in [0, 1).
            double sum = 0; bool inRange = true;
            for (int i = 0; i < 10000; i++) { float v = FlightRules.Hash01((uint)i, i % 97, i / 97, i % 3); sum += v; inRange &= v >= 0f && v < 1f; }
            True(inRange, "rolls in [0, 1)");
            Near((float)(sum / 10000), 0.5f, 0.02f, "mean roll");
        });
        Test("wall_like_target_too_high_passes_over_too_low_meets_it", () =>
        {
            // A full-fill target (a wall, height 2, half 1) 20 cells north: a shot more than its half height above its
            // centre passes over it; one below its centre, however far, meets it where the line enters its cell (it is
            // a solid block from the ground up: a low shot cannot pass under it), unless it came down before.
            var w = new FakeFlightWorld();
            w.target = new FlightTarget { present = true, isPawn = false, handle = 7, x = 50.5f, z = 70.5f, halfHeight = 1f, minX = 50, minZ = 70, maxX = 50, maxZ = 70 };
            w.Add(50, 70, new FlightThing { handle = 7, isTarget = true, fullFill = true, fillPercent = 1f });
            Flight f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, FlightRules.MaxTravel(20f, 1.5f, false, 1f, 1.2f), 1.5f, 1, 50, 70);
            FlightResult r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Ground", "1.5 above the centre of a 2-high wall: over it");
            f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, FlightRules.MaxTravel(20f, 0.9f, false, 1f, 1.2f), 0.9f, 1, 50, 70);
            Eq(Fly(ref f, w, 1).end.ToString(), "Target", "0.9 above: meets it");
            // 1.1 below the centre: the line is still above the ground where it enters the cell (maxTravel given).
            f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, 30f, -1.1f, 1, 50, 70);
            r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Target", "1.1 below the centre: meets the wall, does not pass under it");
            Eq(r.handle, 7, "the wall");
            Near(f.travelled, 19.5f, 0.01f, "where the line enters its cell");
            // Too low to reach it: comes down before (FlightRules.MaxTravel).
            f = Flight.Launch(50.5f, 50.5f, 0f, 2.75f, FlightRules.MaxTravel(20f, -3f, false, 1f, 1.2f), -3f, 1, 50, 70);
            r = Fly(ref f, w, 1);
            Eq(r.end.ToString(), "Ground", "3 below: on the ground before it");
            True(f.travelled < 19.5f, "short of the wall: " + f.travelled);
        });
    }
}
