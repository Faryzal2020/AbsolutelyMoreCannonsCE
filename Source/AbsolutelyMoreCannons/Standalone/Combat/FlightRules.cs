using System;
using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// One thing standing in a cell a kernel projectile crosses, as the flight rules see it (the game fills these from
    /// the cell's things; the rules never see a game type). <see cref="handle"/> is the caller's own index for it.
    /// </summary>
    public struct FlightThing
    {
        /// <summary>The caller's index of the thing (returned in <see cref="FlightResult.handle"/> when it is hit).</summary>
        public int handle;
        /// <summary>The launcher, its turret or the pawn manning that turret: never hit.</summary>
        public bool own;
        /// <summary>The shot's intended target: left to the arrival rule (<see cref="FlightTarget"/>).</summary>
        public bool isTarget;
        /// <summary>A full-fill thing (a wall, a closed door): stops the shot, no roll.</summary>
        public bool fullFill;
        /// <summary>A full-fill door standing open: cover with vanilla's 0.05.</summary>
        public bool openDoor;
        public bool isPawn;
        public float bodySize;
        /// <summary>A pawn standing (not lying, downed or sitting): a lying one is hit a tenth as often.</summary>
        public bool standing;
        /// <summary>1 for a pawn not friendly to the launcher; for a friendly one the difficulty's friendly-fire factor, or 0 when the shot prevents friendly fire.</summary>
        public float friendlyFactor;
        public float fillPercent;
    }

    /// <summary>The shot's intended target as it stands now.</summary>
    public struct FlightTarget
    {
        /// <summary>A thing that is still there (spawned, on the shot's map); false for a ground cell or a target gone.</summary>
        public bool present;
        public bool isPawn;
        public int handle;
        /// <summary>A pawn's centre (map x, z).</summary>
        public float x;
        public float z;
        /// <summary>A pawn's half width across the line: <see cref="FlightRules.TargetHalfWidth"/>.</summary>
        public float halfWidth;
        /// <summary>Half the target's height: the shot meets it only within this much above or below its centre.</summary>
        public float halfHeight;
        /// <summary>
        /// How far the shot's aim point lies above the target's centre (<see cref="Flight.vertical"/> is measured from the
        /// aim point): 0 for an aimed thing, whose centre is the aim point; minus half its height for a thing standing on
        /// an aimed ground cell (the aim point is the ground under it), so the shot meets it where its line passes through
        /// it, from the ground to its top.
        /// </summary>
        public float aimAbove;
        /// <summary>A target that is not a pawn: its occupied cells (inclusive).</summary>
        public int minX, minZ, maxX, maxZ;
    }

    /// <summary>What a flight step asks of the map (the game's map, or a cell map in the tests).</summary>
    public interface IFlightWorld
    {
        bool InBounds(int x, int z);

        /// <summary>Appends the things of cell (x, z) that could stop a shot.</summary>
        void ThingsAt(int x, int z, List<FlightThing> into);

        /// <summary>True when a shield (vanilla's projectile interceptors) stops the shot on the segment (x0, z0)-(x1, z1).</summary>
        bool Intercepted(float x0, float z0, float x1, float z1);

        /// <summary>The intended target as it stands now.</summary>
        FlightTarget Target();
    }

    public enum FlightEnd
    {
        /// <summary>Still flying.</summary>
        None,
        /// <summary>A thing on the way stopped it (<see cref="FlightResult.handle"/>).</summary>
        Thing,
        /// <summary>It met its intended target (<see cref="FlightResult.handle"/>).</summary>
        Target,
        /// <summary>It came down on the ground at the end of its flight (<see cref="Flight.maxTravel"/>).</summary>
        Ground,
        /// <summary>It left the map (removed, no impact).</summary>
        LeftMap,
        /// <summary>A shield stopped it.</summary>
        Intercepted,
    }

    public struct FlightResult
    {
        public FlightEnd end;
        /// <summary>The thing hit (<see cref="FlightEnd.Thing"/>, <see cref="FlightEnd.Target"/>), else -1.</summary>
        public int handle;
    }

    /// <summary>
    /// The state of a flat flight: a straight line from <see cref="originX"/>, <see cref="originZ"/> along
    /// (<see cref="dirX"/>, <see cref="dirZ"/>), <see cref="travelled"/> cells flown of at most <see cref="maxTravel"/>,
    /// <see cref="speed"/> cells a tick, and the cell walk's place (<see cref="cellX"/>, <see cref="cellZ"/>: the last cell
    /// whose things were judged). Everything a step decides follows from this and the map, so a flight saved and loaded
    /// goes on as it would have.
    /// </summary>
    public struct Flight
    {
        public float originX, originZ;
        public float dirX, dirZ;
        public float speed;
        public float travelled;
        public float maxTravel;
        /// <summary>Cells above (+) or below (-) the aim point where the shot reaches the target's distance.</summary>
        public float vertical;
        public int cellX, cellZ;
        /// <summary>True once the first cell (the muzzle's) has been judged.</summary>
        public bool started;
        /// <summary>Fixes every chance roll of this flight (<see cref="FlightRules.Hash01"/>).</summary>
        public uint seed;
        /// <summary>The launcher's footprint (cells never judged): when <see cref="hasOwnRect"/>.</summary>
        public bool hasOwnRect;
        public int ownMinX, ownMinZ, ownMaxX, ownMaxZ;
        /// <summary>The cell the shot was aimed at (vanilla's destination cell): cover next to it stops more shots.</summary>
        public int destX, destZ;
        /// <summary>
        /// A fragment of a burst (phase 5 Task 14): the chances to stop it apply in full beyond 1 cell from where it was
        /// thrown and not at all within it (instead of vanilla's ramp from the muzzle), and things in its last cell are
        /// judged as any other's (it has no aimed cell: it comes down where its arc ends).
        /// </summary>
        public bool fragment;

        /// <summary>
        /// A flight from (x, z) at <paramref name="headingDeg"/> (clockwise from north, as a turret top's rotation:
        /// heading 0 is +z, 90 is +x).
        /// </summary>
        public static Flight Launch(float x, float z, float headingDeg, float speed, float maxTravel, float vertical, uint seed, int destX, int destZ)
        {
            float rad = headingDeg * CombatMath.Deg2Rad;
            return new Flight
            {
                originX = x,
                originZ = z,
                dirX = (float)Math.Sin(rad),
                dirZ = (float)Math.Cos(rad),
                speed = Math.Max(0f, speed),
                travelled = 0f,
                maxTravel = Math.Max(0f, maxTravel),
                vertical = vertical,
                cellX = (int)Math.Floor(x),
                cellZ = (int)Math.Floor(z),
                started = false,
                seed = seed,
                destX = destX,
                destZ = destZ,
            };
        }

        /// <summary>This flight with the launcher's footprint set (cells never judged).</summary>
        public Flight WithOwnRect(int minX, int minZ, int maxX, int maxZ)
        {
            Flight f = this;
            f.hasOwnRect = true;
            f.ownMinX = minX;
            f.ownMinZ = minZ;
            f.ownMaxX = maxX;
            f.ownMaxZ = maxZ;
            return f;
        }

        /// <summary>Moves the line (and the walk's place) by (dx, dz), keeping the distance flown.</summary>
        public void Shift(float dx, float dz)
        {
            originX += dx;
            originZ += dz;
            cellX = (int)Math.Floor(originX + dirX * travelled);
            cellZ = (int)Math.Floor(originZ + dirZ * travelled);
            started = false;
        }

        public float X => originX + dirX * travelled;
        public float Z => originZ + dirZ * travelled;
    }

    /// <summary>
    /// The kernel's flat flight (phase 5 Task 9; the plan's decision 2, "2.5D"): a projectile flies a straight line at its
    /// speed; each tick it is moved as one step, and over the cells the step newly crosses, in order:
    /// <list type="bullet">
    /// <item>a shield (vanilla's interceptors) on the step's segment stops it;</item>
    /// <item>a full-fill thing that is not an open door stops it, from the first cell beyond the launcher's footprint
    /// (no free zone near the muzzle for walls);</item>
    /// <item>a pawn other than the intended target: vanilla's chance 0.4 × body size (0.1-2), × 0.1 lying, × the friendly
    /// factor; cover of fill over 0.2: 0.15 × fill (fill when next to the aimed cell; an open door 0.05); both × vanilla's
    /// distance ramp from the muzzle (0 within 5 cells, 1 from 12);</item>
    /// <item>the intended target, when the distance flown passes its distance along the line: met when its centre is within
    /// its half width of the line and |vertical| ≤ half its height (a building: when the line enters one of its cells and
    /// the shot is not more than half its height above its centre: a low shot meets it); otherwise the shot goes on;</item>
    /// <item>the launcher's own things (<see cref="FlightThing.own"/>, its footprint): never.</item>
    /// </list>
    /// At <see cref="Flight.maxTravel"/> it comes down on the ground; a cell off the map ends it (removed). Chance rolls
    /// are fixed by the flight's seed and the cell (<see cref="Hash01"/>), and the walk keeps its place in the state, so
    /// the result is the same in single ticks (on screen) and in steps of up to 15 ticks (off screen). No game type.
    /// </summary>
    public static class FlightRules
    {
        /// <summary>Within this distance of the muzzle (squared: 25) nothing but a wall stops a shot; vanilla's ramp.</summary>
        private const float RampStartSq = 25f;

        /// <summary>From this distance (squared: 144) on, the chances apply in full.</summary>
        private const float RampFullSq = 144f;

        /// <summary>
        /// Moves the flight <paramref name="ticks"/> ticks, one tick at a time, and stops at the first end. The state
        /// keeps the place where it ended (<see cref="Flight.travelled"/>).
        /// </summary>
        public static FlightResult Advance(ref Flight f, IFlightWorld world, int ticks, List<FlightThing> scratch)
        {
            for (int i = 0; i < ticks; i++)
            {
                FlightResult r = Step(ref f, world, scratch);
                if (r.end != FlightEnd.None)
                {
                    return r;
                }
            }

            return new FlightResult { end = FlightEnd.None, handle = -1 };
        }

        /// <summary>One tick of flight.</summary>
        private static FlightResult Step(ref Flight f, IFlightWorld world, List<FlightThing> scratch)
        {
            float a = f.travelled;
            float b = f.speed > 0f ? Math.Min(a + f.speed, f.maxTravel) : f.maxTravel;
            if (b < a) b = a;

            if (b > a && world.Intercepted(f.originX + f.dirX * a, f.originZ + f.dirZ * a, f.originX + f.dirX * b, f.originZ + f.dirZ * b))
            {
                f.travelled = b;
                return End(FlightEnd.Intercepted, -1);
            }

            FlightTarget target = world.Target();
            bool targetDue = false;
            float along = 0f;
            if (target.present && target.isPawn)
            {
                along = (target.x - f.originX) * f.dirX + (target.z - f.originZ) * f.dirZ;
                // On the first step a target whose centre is a little behind the muzzle (within its half width) counts.
                float lower = f.started ? a : Math.Min(a, -target.halfWidth);
                targetDue = along > lower && along <= b;
            }

            FlightResult r;
            if (!f.started)
            {
                f.started = true;
                // The first cell judged is the one the flight stands in: at launch, or after a shift in flight
                // (Flight.Shift), which keeps the distance flown.
                if (targetDue && along <= a)
                {
                    targetDue = false;
                    if (MeetsTarget(ref f, target, Math.Max(a, along), out r)) return r;
                }

                if (!world.InBounds(f.cellX, f.cellZ))
                {
                    return End(FlightEnd.LeftMap, -1);
                }

                if (JudgeCell(ref f, world, scratch, target, a, out r)) return r;
            }

            int stepX = f.dirX > 0f ? 1 : -1;
            int stepZ = f.dirZ > 0f ? 1 : -1;
            for (;;)
            {
                float tx = NextBoundary(f.cellX, f.originX, f.dirX);
                float tz = NextBoundary(f.cellZ, f.originZ, f.dirZ);
                float t = Math.Min(tx, tz);
                if (t > b)
                {
                    break;
                }

                if (targetDue && along <= t)
                {
                    targetDue = false;
                    if (MeetsTarget(ref f, target, along, out r)) return r;
                }

                if (tx <= tz) f.cellX += stepX;
                else f.cellZ += stepZ;
                if (!world.InBounds(f.cellX, f.cellZ))
                {
                    f.travelled = t;
                    return End(FlightEnd.LeftMap, -1);
                }

                if (JudgeCell(ref f, world, scratch, target, t, out r)) return r;
            }

            if (targetDue && MeetsTarget(ref f, target, along, out r)) return r;

            f.travelled = b;
            return b >= f.maxTravel ? End(FlightEnd.Ground, -1) : End(FlightEnd.None, -1);
        }

        // Distance along the line (from the origin, so the same for any split of the flight) where it leaves the cell.
        private static float NextBoundary(int cell, float origin, float dir)
        {
            if (dir > 0f) return (cell + 1 - origin) / dir;
            if (dir < 0f) return (cell - origin) / dir;
            return float.PositiveInfinity;
        }

        private static bool MeetsTarget(ref Flight f, FlightTarget target, float along, out FlightResult r)
        {
            float cross = (target.x - f.originX) * f.dirZ - (target.z - f.originZ) * f.dirX;
            if (Math.Abs(cross) <= target.halfWidth && Math.Abs(f.vertical + target.aimAbove) <= target.halfHeight)
            {
                f.travelled = along;
                r = End(FlightEnd.Target, target.handle);
                return true;
            }

            r = default;
            return false;
        }

        // The things of the cell the flight has just entered at distance t.
        private static bool JudgeCell(ref Flight f, IFlightWorld world, List<FlightThing> scratch, FlightTarget target, float t, out FlightResult r)
        {
            r = default;
            int x = f.cellX, z = f.cellZ;
            if (f.hasOwnRect && x >= f.ownMinX && x <= f.ownMaxX && z >= f.ownMinZ && z <= f.ownMaxZ)
            {
                return false;
            }

            // A target that is not a pawn (a building) stands from the ground up: a shot meets it where the line enters
            // one of its cells unless it passes over its top (more than half its height above its centre). A low shot
            // cannot pass under it: it meets it, or came down before it (FlightRules.MaxTravel).
            if (target.present && !target.isPawn && x >= target.minX && x <= target.maxX && z >= target.minZ && z <= target.maxZ
                && f.vertical + target.aimAbove <= target.halfHeight)
            {
                f.travelled = t;
                r = End(FlightEnd.Target, target.handle);
                return true;
            }

            scratch.Clear();
            world.ThingsAt(x, z, scratch);
            if (scratch.Count == 0)
            {
                return false;
            }

            // Vanilla never rolls for things in the aimed cell itself (the arrival decides there); walls still stop. A
            // fragment has no aimed cell and no ramp from a muzzle: FragmentRamp.
            bool aimedCell = !f.fragment && x == f.destX && z == f.destZ;
            bool nextToAimed = !f.fragment && !aimedCell && Math.Abs(x - f.destX) <= 1 && Math.Abs(z - f.destZ) <= 1;
            float ramp = f.fragment ? FragmentRamp(f.originX, f.originZ, x, z) : Ramp(f.originX, f.originZ, x, z);
            int k = 0;
            for (int i = 0; i < scratch.Count; i++)
            {
                FlightThing thing = scratch[i];
                if (thing.own || thing.isTarget)
                {
                    continue;
                }

                if (thing.fullFill && !thing.openDoor)
                {
                    f.travelled = t;
                    r = End(FlightEnd.Thing, thing.handle);
                    return true;
                }

                if (aimedCell)
                {
                    continue;
                }

                float chance = thing.isPawn ? PawnChance(thing, ramp) : CoverChance(thing, nextToAimed, ramp);
                if (chance <= 1e-5f)
                {
                    continue;
                }

                if (Hash01(f.seed, x, z, k++) < chance)
                {
                    f.travelled = t;
                    r = End(FlightEnd.Thing, thing.handle);
                    return true;
                }
            }

            return false;
        }

        private static FlightResult End(FlightEnd end, int handle) => new FlightResult { end = end, handle = handle };

        /// <summary>
        /// Where the flight ends: a shot that reaches the target's distance more than half its height below the aim
        /// point comes down where its line from the muzzle (at <paramref name="muzzleHeight"/>) meets the ground, at least
        /// 1 cell out; every other shot flies on to 1.5 × the distance + 10 cells. A shot at a ground cell comes down where
        /// its line meets the ground whenever that line falls (it reaches the cell's distance below the muzzle's height):
        /// short of the cell when it is low there, beyond it when it is a little high (the fix wave's I2: every shot has an
        /// up/down deviation of either sign), never past the fly-on distance. Heights are in cells; the aim point is the
        /// target's centre (half its height up), or the ground for a ground target.
        /// </summary>
        public static float MaxTravel(float intendedDistance, float vertical, bool groundTarget, float targetHalfHeight, float muzzleHeight)
        {
            float d = Math.Max(0f, intendedDistance);
            float flyOn = d * 1.5f + 10f;
            float aim = groundTarget ? 0f : Math.Max(0f, targetHalfHeight);
            bool comesDown = groundTarget ? (muzzleHeight > 0f ? vertical < muzzleHeight : vertical <= 0f) : vertical < -aim;
            if (!comesDown)
            {
                return flyOn;
            }

            float drop = muzzleHeight - (aim + vertical);
            float ground = muzzleHeight > 0f && drop > 0f ? d * muzzleHeight / drop : d;
            return Math.Max(1f, Math.Min(ground, flyOn));
        }

        /// <summary>Vanilla's distance ramp (VerbUtility.InterceptChanceFactorFromDistance) from the muzzle to a cell's centre.</summary>
        public static float Ramp(float originX, float originZ, int x, int z)
        {
            float dx = x + 0.5f - originX, dz = z + 0.5f - originZ;
            float sq = dx * dx + dz * dz;
            if (sq <= RampStartSq) return 0f;
            if (sq >= RampFullSq) return 1f;
            return (sq - RampStartSq) / (RampFullSq - RampStartSq);
        }

        /// <summary>A fragment's factor on the chances for a cell: 0 when the cell's centre is within 1 cell of where it was thrown, else 1.</summary>
        public static float FragmentRamp(float originX, float originZ, int x, int z)
        {
            float dx = x + 0.5f - originX, dz = z + 0.5f - originZ;
            return dx * dx + dz * dz <= 1f ? 0f : 1f;
        }

        /// <summary>Vanilla's chance that a pawn on the way stops the shot: 0.4 × body size (0.1-2), × 0.1 not standing, × friendly factor, × ramp.</summary>
        public static float PawnChance(FlightThing pawn, float ramp)
        {
            float c = 0.4f * Math.Clamp(pawn.bodySize, 0.1f, 2f);
            if (!pawn.standing) c *= 0.1f;
            return c * pawn.friendlyFactor * ramp;
        }

        /// <summary>
        /// Vanilla's chance that cover on the way stops the shot: none at fill 0.2 or less; an open door 0.05; else
        /// 0.15 × fill, or fill when next to the aimed cell; × ramp.
        /// </summary>
        public static float CoverChance(FlightThing thing, bool nextToDestination, float ramp)
        {
            if (thing.fillPercent <= 0.2f) return 0f;
            float c = thing.fullFill && thing.openDoor ? 0.05f : nextToDestination ? thing.fillPercent : thing.fillPercent * 0.15f;
            return c * ramp;
        }

        /// <summary>A pawn target's half width across the line: 0.25 × body size, clamped 0.5-2 (Combat Extended's box).</summary>
        public static float TargetHalfWidth(float bodySize) => 0.25f * Math.Clamp(bodySize, 0.5f, 2f);

        /// <summary>Ticks from <paramref name="travelled"/> until <paramref name="distance"/> is reached: at least 1.</summary>
        public static int TicksToReach(float travelled, float distance, float speed)
        {
            if (speed <= 0f) return 1;
            double ticks = Math.Ceiling((distance - travelled) / speed - 1e-4);
            return ticks < 1 ? 1 : ticks > int.MaxValue ? int.MaxValue : (int)ticks;
        }

        /// <summary>A roll in [0, 1) fixed by a flight's seed, a cell and the index of the roll in that cell.</summary>
        public static float Hash01(uint seed, int x, int z, int k)
        {
            unchecked
            {
                uint h = Mix(seed ^ 0x9E3779B9u);
                h = Mix(h ^ ((uint)x * 0x85EBCA77u));
                h = Mix(h ^ ((uint)z * 0xC2B2AE3Du));
                h = Mix(h ^ ((uint)k * 0x27D4EB2Fu));
                return (h >> 8) / 16777216f;
            }
        }

        private static uint Mix(uint h)
        {
            unchecked
            {
                h ^= h >> 16;
                h *= 0x7FEB352Du;
                h ^= h >> 15;
                h *= 0x846CA68Bu;
                h ^= h >> 16;
                return h;
            }
        }
    }
}
