using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's projectile: vanilla straight, flat flight at the def's speed with the members shared code reads
    /// (flight direction, the position before the last flight step, the shot line, damage). <see cref="Impact(Thing)"/>
    /// is the one impact point shared code and its Harmony patches attach to; vanilla's <c>Impact(Thing, bool)</c> calls
    /// it once, and it ends through vanilla's impact (clamour, effecter, destroy). Subclasses apply their effect (damage,
    /// explosion) before calling this base, so it has happened when vanilla's impact runs.
    /// </summary>
    public abstract class ProjectileCE : ProjectileKernelBase
    {
        /// <summary>Flight vector in cells per tick (horizontal; the kernel's flight is flat).</summary>
        public Vector3 velocity;

        /// <summary>Launch elevation in radians (0 for flat flight).</summary>
        public float shotAngle;

        /// <summary>Launch heading in degrees, counter-clockwise from north.</summary>
        public float shotRotation;

        /// <summary>Ticks flown since launch (counted as vanilla moves the projectile, so in steps off screen).</summary>
        public int FlightTicks;

        // Flight options shared code sets on fragments. The kernel's flat flight has no use for them yet; kept so the
        // values set survive for the flight model that will.
        public bool canTargetSelf = true;
        public bool castShadow = true;
        public bool logMisses = true;
        public float minCollisionDistance;

        private Vector3 lastPosition;
        private float? damageAmountSet;

        /// <summary>The thing that fired this projectile.</summary>
        public new Thing launcher
        {
            get => base.launcher;
            set => base.launcher = value;
        }

        /// <summary>Def of the weapon that fired this projectile.</summary>
        public new ThingDef equipmentDef => base.equipmentDef;

        /// <summary>True once the projectile has come down (impacted or stopped).</summary>
        public new bool landed
        {
            get => base.landed;
            set => base.landed = value;
        }

        /// <summary>
        /// Where the projectile is: map x and z, and y = height above the ground, which is 0 because the kernel's flight
        /// is flat. (Vanilla's <c>Projectile.ExactPosition</c>, which drawing uses, carries the draw altitude in y instead.)
        /// Setting it moves the projectile there and keeps its heading: shared code does this to stop a shot where it
        /// struck, right before it calls <see cref="Impact(Thing)"/>.
        /// </summary>
        public new virtual Vector3 ExactPosition
        {
            get => base.ExactPosition.Yto0();
            set
            {
                Vector3 shift = (value - ExactPosition).Yto0();
                origin += shift;
                destination += shift;
                IntVec3 cell = base.ExactPosition.ToIntVec3();
                if (Spawned && cell.InBounds(Map))
                {
                    Position = cell;
                }
            }
        }

        /// <summary>Position before the last flight step (the launch point until the projectile first moves).</summary>
        public Vector3 LastPos => lastPosition;

        /// <summary>The line of the last flight step: from <see cref="LastPos"/> along the flight direction.</summary>
        public Ray ShotLine
        {
            get
            {
                Vector3 direction = velocity.sqrMagnitude > 0f ? velocity : ExactPosition - lastPosition;
                return new Ray(lastPosition, direction.sqrMagnitude > 0f ? direction : Vector3.forward);
            }
        }

        /// <summary>The thing this projectile was aimed at, or null.</summary>
        public Thing intendedTargetThing => intendedTarget.Thing;

        /// <summary>Damage dealt on a hit. Defaults to vanilla's damage for the def; shared code may set it.</summary>
        public new virtual float DamageAmount
        {
            get => damageAmountSet ?? VanillaDamageAmount;
            set => damageAmountSet = value;
        }

        /// <summary>Armour penetration of a hit.</summary>
        public virtual float PenetrationAmount => ArmorPenetration;

        /// <summary>Share of launch speed left. The kernel's flight does not slow down.</summary>
        public float RemainingSpeedPct => 1f;

        /// <summary>Share of launch kinetic energy left. The kernel's flight does not slow down.</summary>
        public float RemainingKineticEnergyPct => 1f;

        /// <summary>The damage a hit by this projectile deals.</summary>
        public virtual DamageInfo DamageInfo => new DamageInfo(
            DamageDef,
            DamageAmount,
            PenetrationAmount,
            ExactRotation.eulerAngles.y,
            launcher,
            null,
            equipmentDef,
            DamageInfo.SourceCategory.ThingOrUnknown,
            intendedTargetThing);

        protected override float KernelDamageAmount => DamageAmount;

        /// <summary>
        /// Vanilla launch. The kernel records the flight direction and heading, then hands over to vanilla's flight.
        /// </summary>
        public override void Launch(Thing launcher, Vector3 origin, LocalTargetInfo usedTarget, LocalTargetInfo intendedTarget,
            ProjectileHitFlags hitFlags, bool preventFriendlyFire = false, Thing equipment = null, ThingDef targetCoverDef = null)
        {
            base.Launch(launcher, origin, usedTarget, intendedTarget, hitFlags, preventFriendlyFire, equipment, targetCoverDef);
            Vector3 flat = (destination - this.origin).Yto0();
            velocity = flat.sqrMagnitude > 0f ? flat.normalized * def.projectile.SpeedTilesPerTick : Vector3.zero;
            shotAngle = 0f;
            shotRotation = flat.sqrMagnitude > 0f ? HeadingOf(flat) : 0f;
            FlightTicks = 0;
            lastPosition = ExactPosition;
        }

        /// <summary>
        /// Launch by heading, as shared code launches fragments: flat flight from <paramref name="origin"/> (map x, z) at
        /// <paramref name="shotRotation"/> degrees counter-clockwise from north, for <paramref name="distance"/> cells or,
        /// when no distance is given, to the edge of the map. Elevation, height and speed are recorded; the kernel's
        /// flat flight uses the def's speed.
        /// </summary>
        public virtual void Launch(Thing launcher, Vector2 origin, float shotAngle, float shotRotation, float shotHeight = 0f,
            float shotSpeed = -1f, Thing equipment = null, float distance = -1f)
        {
            Vector3 start = new Vector3(origin.x, 0f, origin.y);
            float radians = (shotRotation + 90f) * Mathf.Deg2Rad;
            Vector3 direction = new Vector3(Mathf.Cos(radians), 0f, Mathf.Sin(radians));
            float length = distance > 0f ? distance : DistanceToMapEdge(start, direction);
            IntVec3 end = (start + direction * length).ToIntVec3();
            if (Map != null)
            {
                end = end.ClampInsideMap(Map);
            }

            Launch(launcher, start, end, end, ProjectileHitFlags.All, false, equipment);
            this.shotAngle = shotAngle;
            this.shotRotation = shotRotation;
        }

        /// <summary>
        /// The kernel's per-tick work: vanilla's (impact-anticipation sound, ambient sound). The projectile moves in
        /// vanilla's <c>TickInterval</c>, which the kernel follows with the flight bookkeeping shared code reads.
        /// </summary>
        public new virtual void Tick()
        {
            VanillaTick();
        }

        /// <summary>The impact point. The base ends the projectile through vanilla's impact.</summary>
        public virtual void Impact(Thing hitThing)
        {
            VanillaImpact(hitThing);
        }

        protected override void KernelTick()
        {
            Tick();
        }

        protected override void KernelTickInterval(int delta)
        {
            lastPosition = ExactPosition;
            VanillaTickInterval(delta);
            if (!Destroyed)
            {
                FlightTicks += delta;
            }
        }

        /// <summary>
        /// Applies this projectile's damage (<see cref="DamageInfo"/>: the def's damage def and amount) to
        /// <paramref name="hitThing"/>, with a combat log entry as vanilla bullets make. Nothing when nothing was hit.
        /// </summary>
        protected void DamageHitThing(Thing hitThing)
        {
            if (hitThing == null || hitThing.Destroyed)
            {
                return;
            }

            var entry = new BattleLogEntry_RangedImpact(launcher, hitThing, intendedTargetThing, equipmentDef, def, targetCoverDef);
            Find.BattleLog.Add(entry);
            hitThing.TakeDamage(DamageInfo).AssociateWithLog(entry);
        }

        protected override void KernelImpact(Thing hitThing)
        {
            Impact(hitThing);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref velocity, "velocity");
            Scribe_Values.Look(ref shotAngle, "shotAngle");
            Scribe_Values.Look(ref shotRotation, "shotRotation");
            Scribe_Values.Look(ref FlightTicks, "FlightTicks");
            Scribe_Values.Look(ref lastPosition, "lastPosition");
            Scribe_Values.Look(ref damageAmountSet, "damageAmountSet");
        }

        /// <summary>Heading of a flat direction in degrees counter-clockwise from north.</summary>
        private static float HeadingOf(Vector3 flat)
        {
            return Mathf.Repeat(Mathf.Atan2(flat.z, flat.x) * Mathf.Rad2Deg - 90f, 360f);
        }

        private float DistanceToMapEdge(Vector3 start, Vector3 direction)
        {
            if (Map == null)
            {
                return 1f;
            }

            IntVec3 size = Map.Size;
            float best = float.MaxValue;
            if (direction.x > 0f) best = Mathf.Min(best, (size.x - 1 - start.x) / direction.x);
            if (direction.x < 0f) best = Mathf.Min(best, -start.x / direction.x);
            if (direction.z > 0f) best = Mathf.Min(best, (size.z - 1 - start.z) / direction.z);
            if (direction.z < 0f) best = Mathf.Min(best, -start.z / direction.z);
            return best == float.MaxValue ? 1f : Mathf.Max(1f, best);
        }
    }
}
