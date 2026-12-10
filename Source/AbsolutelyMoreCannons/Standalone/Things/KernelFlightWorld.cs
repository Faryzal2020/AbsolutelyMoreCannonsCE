using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The game's map as the flight rules see it (<see cref="IFlightWorld"/>) for one kernel projectile's flight step:
    /// the things of a cell (vanilla's <c>CanHit</c> rules: spawned, not under a full-fill thing), the projectile
    /// interceptors (vanilla's own <see cref="CompProjectileInterceptor.CheckIntercept"/>), and the intended target as it
    /// stands. One instance is reused (the game's ticks run on one thread); <see cref="Begin"/> sets it up for a step and
    /// <see cref="End"/> lets go of everything it held (the projectile, its map, the things it saw), so nothing of a
    /// finished step pins an old map after a load.
    /// For a shot at a ground cell the "intended target" is what stands on that cell when the step begins (a pawn, else
    /// a building of some height): the arrival rule an aimed thing gets meets it where the shot's line passes through it,
    /// from the ground to its top (<see cref="FlightTarget.aimAbove"/>; the fix wave's I2).
    /// </summary>
    internal sealed class KernelFlightWorld : IFlightWorld
    {
        /// <summary>The handle of the intended target in a <see cref="FlightResult"/>.</summary>
        public const int TargetHandle = -2;

        public static readonly KernelFlightWorld Shared = new KernelFlightWorld();

        private readonly List<Thing> seen = new List<Thing>();
        private ProjectileCE projectile;
        private Map map;
        private Thing target;
        private Thing ownLauncher;
        private Thing ownTurret;
        private Thing ownGunner;
        private bool preventFriendlyFire;
        private bool fragment;
        private Thing shieldTurret;
        private bool standingOnCell;

        /// <summary>The interceptor that stopped the last step, or null (TODO 118).</summary>
        public CompProjectileInterceptor LastInterceptor { get; private set; }

        /// <summary>
        /// Sets the world up for a step of <paramref name="p"/>'s flight. <paramref name="launcher"/>,
        /// <paramref name="turret"/> and <paramref name="gunner"/> are never hit (null: none); a <paramref name="fragment"/>
        /// hits a pawn friendly to its launcher as any other (no friendly-fire factor: fragments are not aimed). A shot
        /// aimed at a ground cell (<paramref name="intended"/> null, <paramref name="groundCell"/> valid) takes what stands
        /// on that cell now as its target (<see cref="StandingOn"/>).
        /// </summary>
        public void Begin(ProjectileCE p, Thing intended, IntVec3 groundCell, Thing launcher, Thing turret, Thing gunner, bool preventFriendly, bool fragment = false)
        {
            this.fragment = fragment;
            projectile = p;
            map = p.Map;
            ownLauncher = launcher;
            ownTurret = turret;
            ownGunner = gunner;
            preventFriendlyFire = preventFriendly;
            LastInterceptor = null;
            seen.Clear();
            target = intended;
            standingOnCell = false;
            if (intended == null && groundCell.IsValid && map != null && groundCell.InBounds(map))
            {
                target = StandingOn(groundCell);
                standingOnCell = target != null;
            }

            // Inside a gun shield's arc only the shield decides a shot at the seated gunner: his own turret is no cover on
            // the way (Task 17 fix round 1; GunShieldGlue.OwnTurretToSkip). The arc is judged at each step's start.
            float rad = p.HeadingDeg * Mathf.Deg2Rad;
            shieldTurret = fragment ? null : GunShieldGlue.OwnTurretToSkip(intended, p.launcher, Mathf.Sin(rad), Mathf.Cos(rad));
        }

        /// <summary>Lets go of everything <see cref="Begin"/> and the step took hold of (the fix wave's M6).</summary>
        public void End()
        {
            projectile = null;
            map = null;
            target = null;
            ownLauncher = null;
            ownTurret = null;
            ownGunner = null;
            shieldTurret = null;
            standingOnCell = false;
            LastInterceptor = null;
            seen.Clear();
        }

        /// <summary>
        /// What stands on an aimed ground cell for the arrival rule: a living pawn there (the first), else the tallest
        /// thing there that is cover (fill above 0.2, not full: a full one stops the shot as a wall does), neither one of
        /// the shooter's own things nor under a full-fill thing; null when nothing does.
        /// </summary>
        private Thing StandingOn(IntVec3 cell)
        {
            List<Thing> things = cell.GetThingList(map);
            Thing cover = null;
            for (int i = 0; i < things.Count; i++)
            {
                Thing thing = things[i];
                if (thing == projectile || thing is Projectile || !thing.Spawned || thing == ownLauncher || thing == ownTurret || thing == ownGunner
                    || CoverUtility.ThingCovered(thing, map))
                {
                    continue;
                }

                if (thing is Pawn pawn)
                {
                    if (!pawn.Dead)
                    {
                        return pawn;
                    }

                    continue;
                }

                if (thing.def.Fillage == FillCategory.Partial && thing.def.fillPercent > 0.2f && (cover == null || thing.def.fillPercent > cover.def.fillPercent))
                {
                    cover = thing;
                }
            }

            return cover;
        }

        /// <summary>The thing behind a handle of the last step's result, or null.</summary>
        public Thing Resolve(int handle)
        {
            if (handle == TargetHandle) return target;
            return handle >= 0 && handle < seen.Count ? seen[handle] : null;
        }

        public bool InBounds(int x, int z) => map != null && new IntVec3(x, 0, z).InBounds(map);

        public void ThingsAt(int x, int z, List<FlightThing> into)
        {
            List<Thing> things = new IntVec3(x, 0, z).GetThingList(map);
            for (int i = 0; i < things.Count; i++)
            {
                Thing thing = things[i];
                if (thing == projectile || thing is Projectile || !thing.Spawned || thing == shieldTurret)
                {
                    continue;
                }

                var pawn = thing as Pawn;
                FillCategory fill = thing.def.Fillage;
                if (pawn == null && fill != FillCategory.Full && thing.def.fillPercent <= 0.2f)
                {
                    continue;
                }

                if (CoverUtility.ThingCovered(thing, map))
                {
                    continue;
                }

                var ft = new FlightThing
                {
                    handle = seen.Count,
                    own = thing == ownLauncher || thing == ownTurret || thing == ownGunner,
                    isTarget = thing == target,
                    fullFill = fill == FillCategory.Full,
                    openDoor = thing is Building_Door door && door.Open,
                    isPawn = pawn != null,
                    fillPercent = thing.def.fillPercent,
                };
                if (pawn != null)
                {
                    ft.bodySize = pawn.BodySize;
                    ft.standing = pawn.GetPosture() == PawnPosture.Standing;
                    ft.friendlyFactor = FriendlyFactor(pawn);
                }

                seen.Add(thing);
                into.Add(ft);
            }
        }

        // Vanilla's: a pawn not hostile to the launcher's faction is hit by the difficulty's friendly-fire factor, or
        // never when the shot prevents friendly fire.
        private float FriendlyFactor(Pawn pawn)
        {
            if (fragment)
            {
                return 1f;
            }

            Thing launcher = projectile.launcher;
            if (launcher != null && pawn.Faction != null && launcher.Faction != null && !pawn.Faction.HostileTo(launcher.Faction))
            {
                return preventFriendlyFire ? 0f : Find.Storyteller.difficulty.friendlyFireChanceFactor;
            }

            return 1f;
        }

        public bool Intercepted(float x0, float z0, float x1, float z1)
        {
            return Intercepted(x0, z0, x1, z1, projectile.def.projectile.SpeedTilesPerTick);
        }

        /// <summary>
        /// Whether one of the map's interceptors stops the projectile between (x0, z0) and (x1, z1), checked in pieces of at
        /// most <paramref name="pieceLength"/> cells (a tick's flight: an overhead shell's speed is not its def's).
        /// </summary>
        public bool Intercepted(float x0, float z0, float x1, float z1, float pieceLength)
        {
            List<Thing> shields = map.listerThings.ThingsInGroup(ThingRequestGroup.ProjectileInterceptor);
            if (shields.Count == 0)
            {
                return false;
            }

            // Vanilla's check skips a segment that ends farther than radius + one tick of def speed from the shield, so a
            // long step is checked in pieces no longer than that.
            float piece = pieceLength;
            float length = Mathf.Sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0));
            int pieces = piece > 0f ? Mathf.Clamp(Mathf.CeilToInt(length / piece), 1, 64) : 1;
            for (int k = 0; k < pieces; k++)
            {
                var a = new Vector3(Mathf.Lerp(x0, x1, (float)k / pieces), 0f, Mathf.Lerp(z0, z1, (float)k / pieces));
                var b = new Vector3(Mathf.Lerp(x0, x1, (float)(k + 1) / pieces), 0f, Mathf.Lerp(z0, z1, (float)(k + 1) / pieces));
                for (int i = 0; i < shields.Count; i++)
                {
                    CompProjectileInterceptor comp = shields[i].TryGetComp<CompProjectileInterceptor>();
                    if (comp != null && comp.CheckIntercept(projectile, a, b))
                    {
                        LastInterceptor = comp;
                        return true;
                    }
                }
            }

            return false;
        }

        public FlightTarget Target()
        {
            Thing t = target;
            if (t == null || !t.Spawned || t.Map != map || (t is Pawn dead && dead.Dead))
            {
                return new FlightTarget { present = false, handle = TargetHandle };
            }

            var vertical = new CollisionVertical(t);
            float halfHeight = Mathf.Max(0f, vertical.Max - vertical.Min) / 2f;
            // A thing standing on an aimed ground cell: the aim point is the ground under it, half its height below its centre.
            float aimAbove = standingOnCell ? -halfHeight : 0f;
            if (t is Pawn pawn)
            {
                Vector3 centre = pawn.DrawPos;
                return new FlightTarget
                {
                    present = true,
                    isPawn = true,
                    handle = TargetHandle,
                    x = centre.x,
                    z = centre.z,
                    halfWidth = FlightRules.TargetHalfWidth(pawn.BodySize),
                    halfHeight = halfHeight,
                    aimAbove = aimAbove,
                };
            }

            CellRect rect = t.OccupiedRect();
            return new FlightTarget
            {
                present = true,
                isPawn = false,
                handle = TargetHandle,
                halfHeight = halfHeight,
                aimAbove = aimAbove,
                minX = rect.minX,
                minZ = rect.minZ,
                maxX = rect.maxX,
                maxZ = rect.maxZ,
            };
        }
    }
}
