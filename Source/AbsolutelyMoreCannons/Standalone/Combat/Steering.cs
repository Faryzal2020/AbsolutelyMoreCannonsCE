using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// The guided round's steering (phase 5 Task 16; R-CE 7): each tick while its guidance is active the round's heading
    /// turns toward its target's present position by at most its <c>homingAcceleration</c> (radians a tick), keeping its
    /// speed; a target more than 90 degrees off the heading has been passed and is not steered at. Guidance is active from
    /// the first tick for a round that flies flat (Combat Extended steers AMC's direct guided round from its first tick
    /// whatever its delay: the plan's question 8, "copy"), and for an overhead round once its <c>guidanceDelay</c> has passed
    /// and it is past half of its flight (descending). Headings are in degrees clockwise from north (as a turret top's
    /// rotation: 0 is +z, 90 is +x). No game type.
    /// </summary>
    public static class Steering
    {
        /// <summary>
        /// The heading after one tick of steering from <paramref name="headingDeg"/> toward <paramref name="bearingDeg"/>
        /// (the bearing from the round to its target): turned by the difference, at most <paramref name="maxTurnRad"/>
        /// radians either way; unchanged when the target is more than 90 degrees off the heading (passed,
        /// <see cref="Passed"/>) or the limit is not above 0. In [0, 360).
        /// </summary>
        public static float Turn(float headingDeg, float bearingDeg, float maxTurnRad)
        {
            float heading = CombatMath.NormalizeAngle(headingDeg);
            if (!(maxTurnRad > 0f) || Passed(heading, bearingDeg))
            {
                return heading;
            }

            float diff = CombatMath.SignedAngle(heading, bearingDeg);
            float max = maxTurnRad * CombatMath.Rad2Deg;
            float turn = Math.Clamp(diff, -max, max);
            return CombatMath.NormalizeAngle(heading + turn);
        }

        /// <summary>True when the target's bearing is more than 90 degrees off the heading: the round has passed it.</summary>
        public static bool Passed(float headingDeg, float bearingDeg) => Math.Abs(CombatMath.SignedAngle(headingDeg, bearingDeg)) > 90f;

        /// <summary>The bearing (degrees clockwise from north) from (x0, z0) to (x1, z1); 0 when they are the same point.</summary>
        public static float Bearing(float x0, float z0, float x1, float z1)
        {
            float dx = x1 - x0, dz = z1 - z0;
            if (dx * dx + dz * dz < 1e-12f)
            {
                return 0f;
            }

            return CombatMath.NormalizeAngle((float)(Math.Atan2(dx, dz) * CombatMath.Rad2Deg));
        }

        /// <summary>
        /// The up/down part of the steering for the flat ("2.5D") flight, whose height error is held as
        /// <paramref name="vertical"/>, the cells above (+) or below (-) the aim point where the shot reaches its target:
        /// seen from the round, <paramref name="distanceAhead"/> cells short of the target, that error is an angle, which is
        /// turned toward 0 by at most <paramref name="maxTurnRad"/>. Returns the error left. With Combat Extended the round
        /// steers its whole velocity toward the target's aim point; here the sideways and the up/down turns each take the
        /// limit (a sway error of a degree or less is gone in a tick either way).
        /// </summary>
        public static float Vertical(float vertical, float distanceAhead, float maxTurnRad)
        {
            if (!(maxTurnRad > 0f) || vertical == 0f)
            {
                return vertical;
            }

            float d = Math.Max(distanceAhead, 0.01f);
            double angle = Math.Atan2(Math.Abs(vertical), d);
            double left = Math.Max(0.0, angle - maxTurnRad);
            return (float)(Math.Sign(vertical) * Math.Tan(left) * d);
        }

        /// <summary>
        /// The flat flight's line after a turn (<see cref="FlightRules"/>' state is a line from an origin, a heading and the
        /// distance flown along it): the origin that puts the point <paramref name="travelled"/> cells along the new heading
        /// where the old line had it, so the round turns in place and keeps its distance flown (the distance its flight's
        /// chances, its height and its end are reckoned in).
        /// </summary>
        public static void Rebase(float originX, float originZ, float oldHeadingDeg, float newHeadingDeg, float travelled, out float newOriginX, out float newOriginZ)
        {
            double a = oldHeadingDeg * CombatMath.Deg2Rad, b = newHeadingDeg * CombatMath.Deg2Rad;
            double px = originX + Math.Sin(a) * travelled, pz = originZ + Math.Cos(a) * travelled;
            newOriginX = (float)(px - Math.Sin(b) * travelled);
            newOriginZ = (float)(pz - Math.Cos(b) * travelled);
        }

        /// <summary>
        /// True while the guidance of a round <paramref name="flightTicks"/> ticks into its flight steers: always for a flat
        /// round (<paramref name="overhead"/> false); for an overhead round flying <paramref name="overheadTicks"/> ticks in
        /// all, once <paramref name="delayTicks"/> have passed and it is past half of its flight (descending).
        /// </summary>
        public static bool Active(bool overhead, int flightTicks, int overheadTicks, int delayTicks)
        {
            if (!overhead)
            {
                return true;
            }

            return flightTicks >= delayTicks && 2 * flightTicks >= overheadTicks;
        }

        /// <summary>
        /// An overhead round's new landing point (<paramref name="destX"/>, <paramref name="destZ"/>) without a jump in its
        /// place: an overhead flight stands at origin + (destination - origin) × share, so the origin that keeps the round
        /// at (<paramref name="atX"/>, <paramref name="atZ"/>) with the new destination is (at - destination × share) /
        /// (1 - share). At a share of 1 (landing) the origin is left as it is.
        /// </summary>
        public static void OverheadOrigin(float atX, float atZ, float destX, float destZ, float share, float originX, float originZ, out float newOriginX, out float newOriginZ)
        {
            if (share >= 1f - 1e-4f)
            {
                newOriginX = originX;
                newOriginZ = originZ;
                return;
            }

            float s = Math.Max(0f, share);
            newOriginX = (atX - destX * s) / (1f - s);
            newOriginZ = (atZ - destZ * s) / (1f - s);
        }
    }
}
