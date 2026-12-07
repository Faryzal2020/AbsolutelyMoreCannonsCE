using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// AMC's airburst shells without Combat Extended (R-CE 6; phase 5 Task 14). The proximity fuse: once the shell has flown
    /// its arming ticks it bursts at the first point of its flight within the fuse's radius (flat distance) of a pawn it
    /// would burst for (<see cref="FirstWithin"/>). The altitude fuse bursts over the shell's destination at the fuse's
    /// height, coming down at its arc's angle (<see cref="ChargeTable.HighArcAngle"/>). The burst throws its fragments in a
    /// cone round its flight direction (<see cref="FlightVector"/>). No game type.
    /// </summary>
    public static class AirburstRules
    {
        /// <summary>The distance flown at which a shell launched at <paramref name="speed"/> cells a tick has flown <paramref name="armingTicks"/> ticks.</summary>
        public static float ArmDistance(int armingTicks, float speed) => Math.Max(0, armingTicks) * Math.Max(0f, speed);

        /// <summary>
        /// The first distance along the line from (<paramref name="originX"/>, <paramref name="originZ"/>) in the unit direction
        /// (<paramref name="dirX"/>, <paramref name="dirZ"/>), between <paramref name="from"/> and <paramref name="to"/>, at
        /// which the line is within <paramref name="radius"/> of the point (<paramref name="px"/>, <paramref name="pz"/>); -1 when
        /// no point of that stretch is.
        /// </summary>
        public static float FirstWithin(float originX, float originZ, float dirX, float dirZ, float from, float to, float px, float pz, float radius)
        {
            if (!(radius >= 0f) || to < from)
            {
                return -1f;
            }

            double ax = px - originX;
            double az = pz - originZ;
            double b = ax * dirX + az * dirZ;
            double c = ax * ax + az * az - (double)radius * radius;
            double disc = b * b - c;
            if (disc < 0.0)
            {
                return -1f;
            }

            double root = Math.Sqrt(disc);
            double enter = b - root;
            double leave = b + root;
            double first = Math.Max(enter, from);
            if (first > leave + 1e-6 || first > to + 1e-6)
            {
                return -1f;
            }

            return (float)Math.Min(first, to);
        }

        /// <summary>
        /// A flight direction as a unit vector in the map's axes (x east, y up, z north) from a heading in degrees clockwise
        /// from north and a pitch in degrees above the horizontal (negative: coming down).
        /// </summary>
        public static (float x, float y, float z) FlightVector(float headingDeg, float pitchDeg)
        {
            double h = headingDeg * (Math.PI / 180.0);
            double p = pitchDeg * (Math.PI / 180.0);
            double flat = Math.Cos(p);
            return ((float)(flat * Math.Sin(h)), (float)Math.Sin(p), (float)(flat * Math.Cos(h)));
        }

        /// <summary>
        /// The height of a flat kernel shot <paramref name="travelled"/> cells out (the "2.5D" flight's line from the muzzle at
        /// <paramref name="muzzleHeight"/> to the aim point <paramref name="aimHeight"/> + <paramref name="vertical"/> at
        /// <paramref name="intendedDistance"/>), never below the ground; 0 once the flight has come down (at or past
        /// <paramref name="maxTravel"/>).
        /// </summary>
        public static float HeightAt(float travelled, float intendedDistance, float muzzleHeight, float aimHeight, float vertical, float maxTravel)
        {
            if (travelled >= maxTravel - 1e-3f)
            {
                return 0f;
            }

            float end = aimHeight + vertical;
            float h = intendedDistance > 1e-4f ? muzzleHeight + (end - muzzleHeight) * (travelled / intendedDistance) : end;
            return Math.Max(0f, h);
        }
    }
}
