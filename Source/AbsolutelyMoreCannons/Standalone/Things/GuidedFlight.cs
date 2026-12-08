using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The guided round without Combat Extended (phase 5 Task 16; R-CE 7): a kernel projectile whose def has AMC's
    /// <see cref="global::AbsolutelyMoreCannons.ProjectilePropertiesCE"/> with a <c>homingAcceleration</c> above 0 steers
    /// by <see cref="Steering"/>'s rules.
    /// <list type="bullet">
    /// <item>A flat round (the direct 76 mm guided shell) steers from its first tick, as Combat Extended's (the plan's
    /// question 8, "copy"): each tick its heading turns toward its target's present position by at most
    /// <c>homingAcceleration</c> radians and its height error is turned away by as much (<see cref="Steering.Vertical"/>);
    /// it turns in place (<see cref="Steering.Rebase"/>: the flight's line keeps its distance flown), and the flight then
    /// aims at the target (its height, its distance along the line, its cell, where it ends). A target more than 90 degrees
    /// off the heading has been passed: no steering.</item>
    /// <item>An overhead round (the indirect one) flies its arc untouched until its <c>guidanceDelay</c> has passed and it
    /// is past half of its flight; from then its landing point is its target's present position, so it ends its flight
    /// on its target's cell at arrival (<see cref="Steering.OverheadOrigin"/> keeps it where it is in the air).</item>
    /// <item>When the target is gone (destroyed, despawned, dead or downed) the round takes the nearest hostile within
    /// <c>retargetRadius</c> cells of the place where the target last stood (Combat Extended searches around the old
    /// target too): a pawn not dead or downed, a turret, or a building of a faction, hostile to the launcher's faction at
    /// launch (the launcher may be gone by then; the player's faction without one); it is made the round's intended and used target. With none it steers no more: a flat
    /// round flies straight on and comes down at that place's distance (as Combat Extended's falls there), an overhead one
    /// keeps the landing point it had. The search is made again every tick, as Combat Extended's.</item>
    /// <item>A round ordered onto a ground cell steers at the cell's centre, a fixed point, as Combat Extended's does: steering
    /// takes out the shot's error (a flat round comes down on the cell; an overhead one lands on it, without its range
    /// error).</item>
    /// </list>
    /// A guided round is moved every tick from launch, on screen and off it (<see cref="GuidedUpdateRate"/>), so its path,
    /// and the place a lost target is searched around, do not depend on the camera. Steering reads a pawn's drawn
    /// position (<c>DrawPos</c>), as Combat Extended's does (docs/TODO.md 129). Its state is the flight's own saved fields (heading, line origin, height error, distance and
    /// end, the overhead line's origin and destination, vanilla's intended and used target) and the place its target last
    /// stood (<see cref="guidedLastTargetPos"/>), saved with it.
    /// </summary>
    public abstract partial class ProjectileCE
    {
        // Where the guided round's target last stood (map x, z; y 0), or y -1 while it has had no target thing. Saved: a
        // target destroyed or killed is gone after a load, and the search for another starts from here.
        private Vector3 guidedLastTargetPos = NoGuidedTarget;

        private static readonly Vector3 NoGuidedTarget = new Vector3(0f, -1f, 0f);

        /// <summary>The def's guidance (AMC's projectile properties with a homing rate above 0), or null.</summary>
        private global::AbsolutelyMoreCannons.ProjectilePropertiesCE GuidedProps
            => def?.projectile is global::AbsolutelyMoreCannons.ProjectilePropertiesCE p && p.homingAcceleration > 0f ? p : null;

        /// <summary>True for a guided round (<see cref="GuidedFlight"/>'s rules).</summary>
        public bool Guided => GuidedProps != null && !fragment;

        /// <summary>Where the guided round's target last stood (x, z), or null while it has had none.</summary>
        public Vector3? GuidedLastTargetPosition => guidedLastTargetPos.y < 0f ? (Vector3?)null : guidedLastTargetPos;

        /// <summary>
        /// The update rate of a guided round in flight, or -1 when its rules ask nothing: every tick, flat or overhead,
        /// from launch, on screen and off it. So the place its target last stood (<see cref="guidedLastTargetPos"/>, the
        /// centre of a search for another once it is gone) is the place of the last tick it stood, whatever the camera;
        /// an overhead round's steps of up to 15 off screen would leave it up to 15 ticks old.
        /// </summary>
        private int GuidedUpdateRate(int vanillaRate)
        {
            if (landed || exitingToWorld || !Guided)
            {
                return -1;
            }

            if (kernelFlight || (overhead && overheadTicks > 0))
            {
                return 1;
            }

            return -1;
        }

        /// <summary>
        /// What the guided round steers at this tick (<paramref name="point"/>, map x and z): its intended target thing
        /// while it stands (<paramref name="thing"/>; its place remembered); a ground cell it was ordered onto (the cell's
        /// centre, <paramref name="thing"/> null: a fixed point, steering takes out the shot's error); once a target
        /// thing is gone, the nearest hostile within the retarget radius of its last place (made the intended and used
        /// target). False when there is nothing to steer at.
        /// </summary>
        private bool GuidedAim(out Vector3 point, out Thing thing)
        {
            Map map = Map;
            point = Vector3.zero;
            thing = intendedTarget.Thing;
            if (GuidedFlight.Stands(thing, map))
            {
                Vector3 at = thing.DrawPos;
                point = new Vector3(at.x, 0f, at.z);
                guidedLastTargetPos = point;
                return true;
            }

            if (thing == null && guidedLastTargetPos.y < 0f)
            {
                // Never had a target thing: a ground cell ordered (or nothing).
                if (!intendedTarget.IsValid || map == null)
                {
                    return false;
                }

                point = intendedTarget.Cell.ToVector3Shifted().Yto0();
                return true;
            }

            thing = null;
            if (guidedLastTargetPos.y < 0f || map == null)
            {
                return false;
            }

            Thing next = GuidedFlight.Nearest(map, guidedLastTargetPos, GuidedProps?.retargetRadius ?? 0f, launcher, LaunchFaction);
            if (next == null)
            {
                return false;
            }

            intendedTarget = next;
            usedTarget = next;
            Vector3 p = next.DrawPos;
            point = new Vector3(p.x, 0f, p.z);
            guidedLastTargetPos = point;
            thing = next;
            return true;
        }

        /// <summary>
        /// One tick of a flat guided round's steering, before it moves (<see cref="GuidedFlight"/>): turns toward its target,
        /// or, its target gone and none found, comes down at the target's last place.
        /// </summary>
        private void SteerFlat()
        {
            var props = GuidedProps;
            if (!GuidedAim(out Vector3 c, out Thing t))
            {
                if (guidedLastTargetPos.y >= 0f)
                {
                    ComeDownAt(guidedLastTargetPos);
                }

                return;
            }

            Vector3 at = FlightPoint(travelled);
            float bearing = Steering.Bearing(at.x, at.z, c.x, c.z);
            if (Steering.Passed(headingDeg, bearing))
            {
                return;
            }

            float next = Steering.Turn(headingDeg, bearing, props.homingAcceleration);
            Steering.Rebase(flightOrigin.x, flightOrigin.z, headingDeg, next, travelled, out float ox, out float oz);
            flightOrigin = new Vector3(ox, 0f, oz);
            headingDeg = next;
            Vector3 dir = Direction(next);
            velocity = dir * speedCellsPerTick;
            shotRotation = CombatMath.NormalizeAngle(-next);

            // The flight now aims at the target (a thing: its height; a ground cell: the ground there), its distance along
            // the line, its cell, where the flight ends.
            if (t != null)
            {
                var vertical = new CollisionVertical(t);
                targetHalfHeight = Mathf.Max(0f, vertical.Max - vertical.Min) / 2f;
                groundTarget = false;
                aimCell = t.Position;
            }
            else
            {
                targetHalfHeight = 0f;
                groundTarget = true;
                aimCell = intendedTarget.Cell;
            }

            float along = (c.x - ox) * dir.x + (c.z - oz) * dir.z;
            verticalAtTarget = Steering.Vertical(verticalAtTarget, along - travelled, props.homingAcceleration);
            intendedDistance = Mathf.Max(travelled, along);
            maxTravel = Mathf.Max(travelled + 0.01f, FlightRules.MaxTravel(intendedDistance, verticalAtTarget, groundTarget, targetHalfHeight, muzzleHeight));
            destination = flightOrigin + dir * maxTravel;
            ticksToImpact = FlightRules.TicksToReach(travelled, maxTravel, speedCellsPerTick);
        }

        // A flat round that lost its target comes down at the distance of `place` along its line (never later than it
        // would have, never behind where it is).
        private void ComeDownAt(Vector3 place)
        {
            Vector3 dir = Direction(headingDeg);
            float along = (place.x - flightOrigin.x) * dir.x + (place.z - flightOrigin.z) * dir.z;
            float end = Mathf.Max(travelled + 0.01f, along);
            if (end >= maxTravel)
            {
                return;
            }

            maxTravel = end;
            groundTarget = true;
            destination = flightOrigin + dir * maxTravel;
            ticksToImpact = FlightRules.TicksToReach(travelled, maxTravel, speedCellsPerTick);
        }

        /// <summary>
        /// An overhead guided round after a flight step (<see cref="FlightTicks"/> counted): its target's place is
        /// remembered every step, and once its guidance is on its landing point is that place (kept on the map), the line's
        /// origin moved so that the round stays where it is.
        /// </summary>
        private void SteerOverhead()
        {
            if (!Steering.Active(true, FlightTicks, overheadTicks, GuidedProps.GuidanceDelayTicks))
            {
                Thing t0 = intendedTarget.Thing;
                if (GuidedFlight.Stands(t0, Map))
                {
                    Vector3 p0 = t0.DrawPos;
                    guidedLastTargetPos = new Vector3(p0.x, 0f, p0.z);
                }

                return;
            }

            if (Map == null || !GuidedAim(out Vector3 to, out Thing _))
            {
                return;
            }

            Vector3 at = OverheadPoint();
            if (!to.InBounds(Map))
            {
                to = to.ToIntVec3().ClampInsideMap(Map).ToVector3Shifted().Yto0();
            }

            float share = overheadTicks > 0 ? Mathf.Clamp01((float)FlightTicks / overheadTicks) : 1f;
            Steering.OverheadOrigin(at.x, at.z, to.x, to.z, share, origin.x, origin.z, out float ox, out float oz);
            origin = new Vector3(ox, 0f, oz);
            destination = to;
            Vector3 flat = to - at;
            if (flat.sqrMagnitude > 1e-6f)
            {
                headingDeg = flat.AngleFlat();
                shotRotation = CombatMath.NormalizeAngle(-headingDeg);
            }
        }
    }

    /// <summary>The guided round's questions to the map (<see cref="ProjectileCE"/>'s guided part).</summary>
    internal static class GuidedFlight
    {
        /// <summary>True while <paramref name="t"/> can be steered at: spawned on <paramref name="map"/>, and for a pawn not dead or downed.</summary>
        public static bool Stands(Thing t, Map map)
        {
            if (t == null || map == null || !t.Spawned || t.Map != map)
            {
                return false;
            }

            return !(t is Pawn p) || (!p.Dead && !p.Downed);
        }

        /// <summary>
        /// The nearest thing within <paramref name="radius"/> cells of <paramref name="centre"/> (by its drawn position) hostile
        /// to <paramref name="side"/> (the launcher's faction at launch, so a launcher destroyed in flight does not stop the
        /// round retargeting: the fix wave's M3), else to <paramref name="launcher"/> while it stands, else to the player's
        /// faction: a pawn not dead or downed, a turret, or a building of a faction; null when there is none or the radius
        /// is not above 0.
        /// </summary>
        public static Thing Nearest(Map map, Vector3 centre, float radius, Thing launcher, Faction side)
        {
            if (!(radius > 0f))
            {
                return null;
            }

            IntVec3 centreCell = centre.ToIntVec3();
            float best = radius * radius;
            Thing found = null;
            foreach (IntVec3 cell in GenRadial.RadialCellsAround(centreCell, Mathf.CeilToInt(radius), true))
            {
                if (!cell.InBounds(map))
                {
                    continue;
                }

                var things = cell.GetThingList(map);
                for (int i = 0; i < things.Count; i++)
                {
                    Thing t = things[i];
                    if (t == null || t.Destroyed || t is Projectile)
                    {
                        continue;
                    }

                    bool hostile = side != null ? GenHostility.HostileTo(t, side)
                        : launcher != null && !launcher.Destroyed ? GenHostility.HostileTo(t, launcher)
                        : GenHostility.HostileTo(t, Faction.OfPlayer);
                    if (!hostile)
                    {
                        continue;
                    }

                    if (t is Pawn pawn)
                    {
                        if (pawn.Dead || pawn.Downed) continue;
                    }
                    else if (!(t is Building_TurretGun) && !(t is Building b && b.Faction != null))
                    {
                        continue;
                    }

                    Vector3 p = t.DrawPos;
                    float d = (p.x - centre.x) * (p.x - centre.x) + (p.z - centre.z) * (p.z - centre.z);
                    if (d <= best && (found == null || d < best))
                    {
                        best = d;
                        found = t;
                    }
                }
            }

            return found;
        }
    }
}
