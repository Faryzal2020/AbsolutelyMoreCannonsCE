using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's projectile. A flat shot flies the kernel's own flight (phase 5 Task 9): its own position, heading and
    /// speed, saved with it, moved one tick at a time by <see cref="FlightRules"/> (what it meets on the way, the arrival
    /// rule for its intended target, where it comes down); vanilla's drawing and interceptors read that position
    /// through <see cref="ProjectileKernelBase"/>'s overrides of <c>ExactPosition</c> and <c>ExactRotation</c>. An
    /// overhead shell (phase 5 Task 15, <see cref="LaunchOverhead"/>) flies from the muzzle to its landing point in
    /// <see cref="ChargeTable.FlightTicks"/> ticks of its launch speed (a charge's), meets nothing on the way but vanilla's
    /// interceptors of air projectiles, is drawn on vanilla's arc, and comes down by vanilla's roof rule
    /// (<see cref="LandOverhead"/>). It keeps the members shared
    /// code reads (flight direction, the position before the last flight step, the shot line, damage).
    /// <see cref="Impact(Thing)"/> is the one impact point shared code and its Harmony patches attach to; vanilla's
    /// <c>Impact(Thing, bool)</c> calls it once, and it ends through vanilla's impact (clamour, effecter, destroy).
    /// A guided round (phase 5 Task 16) steers in either flight: GuidedFlight.cs, the other part of this class.
    /// Subclasses apply their effect (damage, explosion) before calling this base, so it has happened when vanilla's
    /// impact runs.
    /// </summary>
    public abstract partial class ProjectileCE : ProjectileKernelBase
    {
        /// <summary>Flight vector in cells per tick (horizontal; the kernel's flight is flat).</summary>
        public Vector3 velocity;

        /// <summary>Launch elevation in radians (0 for flat flight).</summary>
        public float shotAngle;

        /// <summary>Launch heading in degrees, counter-clockwise from north (Combat Extended's convention).</summary>
        public float shotRotation;

        /// <summary>Ticks flown since launch (counted as the game moves the projectile, so in steps off screen).</summary>
        public int FlightTicks;

        // Flight options shared code sets on fragments. canTargetSelf: false spares the launcher (a fragment's flight acts
        // on it, LaunchFragment; saved). logMisses: false writes no battle log entry for a hit on anything but a pawn or a
        // turret (DamageHitThing; every fragment, LaunchFragment; saved). The others the kernel's flat flight has no use
        // for yet; kept so the values set survive for the flight model that will.
        public bool canTargetSelf = true;
        public bool castShadow = true;
        public bool logMisses = true;
        public float minCollisionDistance;

        // ------------------------------------------------------------------ the kernel's flight (saved)

        /// <summary>The muzzle: where the flight's line starts (map x, z; y 0).</summary>
        public Vector3 flightOrigin;

        /// <summary>Heading in degrees clockwise from north (as a turret top's rotation: 0 is +z, 90 is +x).</summary>
        public float headingDeg;

        /// <summary>Cells flown per tick.</summary>
        public float speedCellsPerTick;

        /// <summary>Cells flown from <see cref="flightOrigin"/> along the heading.</summary>
        public float travelled;

        /// <summary>Where the flight comes down on the ground, in cells from <see cref="flightOrigin"/>.</summary>
        public float maxTravel;

        /// <summary>Distance from the muzzle to the aim point when launched.</summary>
        public float intendedDistance;

        /// <summary>True for a shell that flies overhead (<see cref="LaunchOverhead"/>).</summary>
        public bool overhead;

        /// <summary>
        /// Launch speed in the XML's unit (Combat Extended's name): the def's speed for a flat shot, the one given for a
        /// fragment, the charge's (or the speed that reaches) for an overhead shell. Telemetry and cases read it.
        /// </summary>
        public float shotSpeed;

        // An overhead shell's ticks from launch to landing (ChargeTable.FlightTicks); it moves along vanilla's line from
        // `origin` (the muzzle) to `destination` (the landing point) by the share FlightTicks / overheadTicks.
        private int overheadTicks;

        /// <summary>The game tick it was launched on (-1 before).</summary>
        public int launchTick = -1;

        /// <summary>Fixes the chance rolls of this flight (<see cref="FlightRules.Hash01"/>); a test may set it.</summary>
        public int flightSeed;

        // The launcher's faction when it was launched (saved): hostility is judged against it (HostileToLauncher), so a
        // launcher destroyed in flight changes nothing.
        private Faction launchFaction;

        // The gun's armour-penetration multiplier stat (TODO 119); no AMC gun sets it today, but a def may.
        private static StatDef armorPenetrationMultiplierStat;
        private static StatDef ArmorPenetrationMultiplierStat
            => armorPenetrationMultiplierStat ??= DefDatabase<StatDef>.GetNamedSilentFail("RangedWeapon_ArmorPenetrationMultiplier");

        /// <summary>
        /// A fragment of a burst (phase 5 Task 14, <see cref="LaunchFragment"/>): its flight's chances apply in full beyond
        /// 1 cell from where it was thrown (<see cref="Flight.fragment"/>), it hits pawns friendly to its launcher as any
        /// other, and it can hit its launcher unless <see cref="canTargetSelf"/> is false.
        /// </summary>
        public bool fragment;

        // A fragment whose ground distance is 0 (thrown down from the ground): on its first flight step it strikes its cell
        // by vanilla's arrival (ImpactSomething) instead of flying.
        private bool arriveInPlace;

        private float verticalAtTarget;
        private bool kernelFlight;
        private int walkCellX;
        private int walkCellZ;
        private bool walkStarted;
        private float muzzleHeight;
        private float targetHalfHeight;
        private bool groundTarget;
        private IntVec3 aimCell = IntVec3.Invalid;
        private Thing ownTurret;
        private Thing ownGunner;
        private bool hasOwnRect;
        private IntVec3 ownMin;
        private IntVec3 ownMax;

        private Vector3 lastPosition;
        private float? damageAmountSet;

        // Cross-map outgoing flight (Phase 6): flies toward map edge without interception or premature impact, then spawns AMC_TravelingShell.
        private bool exitingToWorld;
        private PlanetTile worldOriginTile = PlanetTile.Invalid;
        private GlobalTargetInfo worldTarget = GlobalTargetInfo.Invalid;
        private IntVec3 worldTargetCell = IntVec3.Invalid;
        private float worldCircularError;

        // Standalone CIWS air-intercept tracer flight (travels visibly in the air toward a live air target, bypassing ground collision).
        private bool ciwsAirIntercept;
        private Building_CIWS_CE ciwsOwnerTurret;
        private Thing ciwsAirTarget;
        private Vector3 ciwsCurrentPos;
        private Vector3 ciwsLastAimPos;
        private Vector3 ciwsJitterOffset;
        private float ciwsDestroyChance;
        private float ciwsOvershootLeft;
        private int ciwsShotSerial;

        /// <summary>True when this projectile is an active CIWS anti-air tracer round.</summary>
        public bool IsCiwsAirIntercept => ciwsAirIntercept;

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

        /// <summary>True while the kernel flies this projectile flat; false for an overhead shell (<see cref="LaunchOverhead"/>).</summary>
        public bool KernelFlight => kernelFlight;

        /// <summary>
        /// Cells above (+) or below (-) the aim point where the shot reaches the target's distance: below half the
        /// target's height it comes down short, above it it passes over. Setting it (tests) sets where the flight ends
        /// again (<see cref="FlightRules.MaxTravel"/>).
        /// </summary>
        public float VerticalAtTarget
        {
            get => verticalAtTarget;
            set
            {
                verticalAtTarget = value;
                if (kernelFlight)
                {
                    maxTravel = FlightRules.MaxTravel(intendedDistance, verticalAtTarget, groundTarget, targetHalfHeight, muzzleHeight);
                    ticksToImpact = FlightRules.TicksToReach(travelled, maxTravel, speedCellsPerTick);
                }
            }
        }

        /// <summary>
        /// Where the projectile is: map x and z, and y = height above the ground, which is 0 because the kernel's flight
        /// is flat. (Vanilla's <c>Projectile.ExactPosition</c>, which the kernel overrides for drawing and interceptors,
        /// is the same point with the draw altitude in y.) Setting it moves the projectile there and keeps its heading:
        /// shared code does this to stop a shot where it struck, right before it calls <see cref="Impact(Thing)"/>, and
        /// to push an extra shot of a high-RPM tick along.
        /// </summary>
        public new virtual Vector3 ExactPosition
        {
            get => ciwsAirIntercept ? ciwsCurrentPos : (kernelFlight ? FlightPoint(travelled) : OverheadPoint());
            set
            {
                Vector3 shift = (value - ExactPosition).Yto0();
                if (kernelFlight)
                {
                    Flight f = CurrentFlight();
                    f.Shift(shift.x, shift.z);
                    Store(f);
                }
                else
                {
                    origin += shift;
                    destination += shift;
                }

                IntVec3 cell = ExactPosition.ToIntVec3();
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

        /// <summary>
        /// Damage dealt on a hit: the def's damage (vanilla's reading of it), or the amount shared code set, both in
        /// Combat Extended's numbers, times the tuning's <c>damageScale</c> (<see cref="Penetration.ScaleDamage"/>).
        /// </summary>
        public new virtual float DamageAmount
        {
            get => Penetration.ScaleDamage(damageAmountSet ?? VanillaDamageAmount);
            set => damageAmountSet = value;
        }

        /// <summary>
        /// Vanilla armour penetration of a hit (<see cref="Penetration.HitToVanilla"/>): the round's
        /// <c>armorPenetrationSharp</c> (mm) through the tuning for a Sharp damage def, its <c>armorPenetrationBlunt</c>
        /// (MPa) for a Blunt one, vanilla's own value for the projectile when that field is not set or the def has
        /// neither category.
        /// </summary>
        public virtual float PenetrationAmount
        {
            get
            {
                var props = def.projectile as ProjectilePropertiesCE;
                float penetration = Penetration.HitToVanilla(ArmourKindOf(DamageDef), props?.armorPenetrationSharp ?? 0f, props?.armorPenetrationBlunt ?? 0f, ArmorPenetration);
                StatDef stat = ArmorPenetrationMultiplierStat;
                if (equipmentDef != null && stat != null)
                {
                    penetration *= equipmentDef.GetStatValueAbstract(stat);
                }

                return penetration;
            }
        }

        /// <summary>The armour category of <paramref name="damageDef"/> for the conversion: vanilla's Sharp, Blunt, or neither.</summary>
        public static ArmourKind ArmourKindOf(DamageDef damageDef)
        {
            var category = damageDef?.armorCategory;
            if (category == null) return ArmourKind.None;
            if (category == DamageArmorCategoryDefOf.Sharp) return ArmourKind.Sharp;
            return category.defName == "Blunt" ? ArmourKind.Blunt : ArmourKind.None;
        }

        /// <summary>Share of launch speed left. The kernel's flight does not slow down.</summary>
        public float RemainingSpeedPct => 1f;

        /// <summary>Share of launch kinetic energy left. The kernel's flight does not slow down.</summary>
        public float RemainingKineticEnergyPct => 1f;

        /// <summary>
        /// The damage a hit by this projectile deals, as vanilla's <c>Bullet.Impact</c> builds it: the flight's angle,
        /// the launcher, the weapon and its quality, the intended target, and the launcher counted guilty unless it is a
        /// drafted pawn.
        /// </summary>
        public virtual DamageInfo DamageInfo
        {
            get
            {
                bool instigatorGuilty = !(launcher is Pawn pawn) || !pawn.Drafted;
                var dinfo = new DamageInfo(DamageDef, DamageAmount, PenetrationAmount, ExactRotation.eulerAngles.y, launcher,
                    null, equipmentDef, DamageInfo.SourceCategory.ThingOrUnknown, intendedTargetThing, instigatorGuilty);
                dinfo.SetWeaponQuality(equipmentQuality);
                return dinfo;
            }
        }

        protected override float KernelDamageAmount => DamageAmount;

        protected override Vector3 KernelDrawPosition
        {
            get
            {
                if (ciwsAirIntercept)
                {
                    Vector3 air = ciwsCurrentPos;
                    air.y = AltitudeLayer.Skyfaller.AltitudeFor() + 0.05f;
                    return air;
                }

                if (!kernelFlight)
                {
                    Vector3 o = OverheadPoint();
                    o.y = def.Altitude;
                    return o;
                }

                Vector3 p = FlightPoint(travelled);
                p.y = def.Altitude;
                return p;
            }
        }

        protected override Quaternion KernelRotation
        {
            get
            {
                if (ciwsAirIntercept)
                {
                    Vector3 airDir = Direction(headingDeg);
                    return Quaternion.LookRotation(airDir);
                }

                if (!kernelFlight)
                {
                    return VanillaExactRotation;
                }

                Vector3 dir = Direction(headingDeg);
                return Quaternion.LookRotation(dir);
            }
        }

        /// <summary>
        /// The kernel's flight is moved no later than the tick it reaches its next known event (its intended target's
        /// distance along the line, or the end of its flight), so it ends on that tick whether the game moves it every
        /// tick (on screen) or every 15 (off screen).
        /// </summary>
        protected override int KernelUpdateRateTicks(int vanillaRate)
        {
            int guided = GuidedUpdateRate(vanillaRate);
            if (guided > 0)
            {
                return guided;
            }

            if (ciwsAirIntercept && !landed)
            {
                return 1;
            }

            if (arriveInPlace || (ProximityFuseActive && kernelFlight && !landed))
            {
                // A fragment striking its own cell at once; a shell whose proximity fuse is judged every tick, as with
                // Combat Extended (the fuse's first point is the same in any step: AirburstRules.FirstWithin).
                return 1;
            }

            if (!kernelFlight && overhead && !landed && overheadTicks > 0)
            {
                // An overhead shell is moved no later than its landing tick, on screen or off.
                return Mathf.Min(vanillaRate, Mathf.Max(1, overheadTicks - FlightTicks));
            }

            if (!kernelFlight || landed)
            {
                return vanillaRate;
            }

            float next = maxTravel;
            if (groundTarget && !fragment && intendedDistance > travelled && intendedDistance < next)
            {
                // A shot at a ground cell reaches the cell's distance on a step's end, where what stands there is met.
                next = intendedDistance;
            }

            Thing t = intendedTarget.Thing;
            if (t is Pawn && t.Spawned && t.Map == Map)
            {
                Vector3 c = t.DrawPos;
                Vector3 dir = Direction(headingDeg);
                float along = (c.x - flightOrigin.x) * dir.x + (c.z - flightOrigin.z) * dir.z;
                if (along > travelled && along < next)
                {
                    next = along;
                }
            }

            return Mathf.Min(vanillaRate, FlightRules.TicksToReach(travelled, next, speedCellsPerTick));
        }

        /// <summary>
        /// The one way kernel code launches a projectile. A flat shot flies the kernel's flight from
        /// <paramref name="muzzle"/> (map x, z) at <paramref name="headingDeg"/> (clockwise from north) and
        /// <paramref name="speedCellsPerTick"/>, aimed at <paramref name="intended"/> (a thing, or a ground cell)
        /// <paramref name="intendedDistance"/> cells away, passing <paramref name="verticalAtTarget"/> cells above or below
        /// the aim point there; it comes down at <paramref name="maxTravel"/> cells (0 or less: from
        /// <see cref="FlightRules.MaxTravel"/>). An overhead shell is launched by <see cref="LaunchOverhead"/> instead, to
        /// come down where this line ends, at the speed given. Vanilla's launch runs too (launcher, weapon, quality, stopping power,
        /// sound), so everything that watches vanilla launches sees this one.
        /// </summary>
        public void LaunchKernel(Thing launcher, Vector3 muzzle, float headingDeg, float speedCellsPerTick, LocalTargetInfo intended,
            float intendedDistance, float verticalAtTarget, float maxTravel, Thing equipment, bool preventFriendlyFire = false,
            ProjectileHitFlags hitFlags = ProjectileHitFlags.All, ThingDef targetCoverDef = null, LocalTargetInfo? usedTarget = null)
        {
            LocalTargetInfo used = usedTarget ?? intended;
            overhead = def.projectile.flyOverhead;
            launchFaction = launcher?.Faction;
            launchTick = Find.TickManager?.TicksGame ?? 0;
            FlightTicks = 0;
            shotAngle = 0f;
            if (overhead)
            {
                // An overhead shell launched by heading comes down where the flat shot's line would end, at the speed given.
                Vector3 to = muzzle + Direction(headingDeg) * (maxTravel > 0f ? maxTravel : intendedDistance);
                float perXml = CombatMath.CellsPerTick(1f);
                LaunchOverhead(launcher, muzzle, to, perXml > 0f ? speedCellsPerTick / perXml : 0f, intended, equipment, preventFriendlyFire, hitFlags, targetCoverDef, usedTarget);
                return;
            }

            kernelFlight = true;
            flightOrigin = new Vector3(muzzle.x, 0f, muzzle.z);
            this.headingDeg = CombatMath.NormalizeAngle(headingDeg);
            this.speedCellsPerTick = Mathf.Max(0f, speedCellsPerTick);
            this.intendedDistance = Mathf.Max(0f, intendedDistance);
            this.verticalAtTarget = verticalAtTarget;
            travelled = 0f;
            Vector3 dir = Direction(this.headingDeg);
            groundTarget = !intended.HasThing;
            targetHalfHeight = 0f;
            if (intended.HasThing)
            {
                var v = new CollisionVertical(intended.Thing);
                targetHalfHeight = Mathf.Max(0f, v.Max - v.Min) / 2f;
            }

            aimCell = intended.IsValid ? intended.Cell : (flightOrigin + dir * this.intendedDistance).ToIntVec3();
            ownTurret = (launcher as Building) ?? (equipment as Building);
            ownGunner = (ownTurret as Building_TurretGun)?.GetComp<CompMannable>()?.ManningPawn;
            hasOwnRect = ownTurret != null && ownTurret.Spawned;
            if (hasOwnRect)
            {
                CellRect rect = ownTurret.OccupiedRect();
                ownMin = new IntVec3(rect.minX, 0, rect.minZ);
                ownMax = new IntVec3(rect.maxX, 0, rect.maxZ);
            }

            Thing shooter = ownTurret ?? launcher;
            muzzleHeight = shooter != null ? new CollisionVertical(shooter).shotHeight : 1f;
            this.maxTravel = maxTravel > 0f
                ? maxTravel
                : FlightRules.MaxTravel(this.intendedDistance, verticalAtTarget, groundTarget, targetHalfHeight, muzzleHeight);
            flightSeed = Rand.Int;
            float cellsPerXml = CombatMath.CellsPerTick(1f);
            shotSpeed = cellsPerXml > 0f ? this.speedCellsPerTick / cellsPerXml : 0f;
            walkCellX = Mathf.FloorToInt(flightOrigin.x);
            walkCellZ = Mathf.FloorToInt(flightOrigin.z);
            walkStarted = false;
            velocity = dir * this.speedCellsPerTick;
            shotRotation = CombatMath.NormalizeAngle(-this.headingDeg);

            // Vanilla's launch (it reads ExactPosition, which is the muzzle by now), then vanilla's line made the flight's,
            // for code that reads it: from the muzzle to where the flight comes down.
            base.Launch(launcher, flightOrigin, used, intended, hitFlags, preventFriendlyFire, equipment, targetCoverDef);
            origin = flightOrigin;
            destination = flightOrigin + dir * this.maxTravel;
            ticksToImpact = FlightRules.TicksToReach(0f, this.maxTravel, this.speedCellsPerTick);
            lifetime = ticksToImpact;
            lastPosition = ExactPosition;
        }

        /// <summary>
        /// Launches an overhead shell (phase 5 Task 15): from <paramref name="muzzle"/> (map x, z) to
        /// <paramref name="landing"/>, where it comes down (kept on the map), launched at <paramref name="speedXml"/> (the
        /// XML's unit: a charge's; 0 or less: the speed whose 45° arc reaches, <see cref="IndirectRules.SpeedToReach"/>, so
        /// a def's speed 0 is never flown). It flies the high arc's time (<see cref="ChargeTable.FlightTicks"/> under the
        /// def's <c>gravityFactor</c>), along vanilla's line from origin to destination, meets nothing on the way but
        /// vanilla's interceptors, and lands by <see cref="LandOverhead"/>. Its elevation (<see cref="shotAngle"/>, the
        /// high arc's) and heading are recorded. Vanilla's launch runs too (launcher, weapon, quality, stopping power,
        /// sound); its destination and ticks are then the kernel's.
        /// </summary>
        public void LaunchOverhead(Thing launcher, Vector3 muzzle, Vector3 landing, float speedXml, LocalTargetInfo intended, Thing equipment,
            bool preventFriendlyFire = false, ProjectileHitFlags hitFlags = ProjectileHitFlags.All, ThingDef targetCoverDef = null,
            LocalTargetInfo? usedTarget = null)
        {
            LocalTargetInfo used = usedTarget ?? intended;
            overhead = true;
            kernelFlight = false;
            launchFaction = launcher?.Faction;
            launchTick = Find.TickManager?.TicksGame ?? 0;
            FlightTicks = 0;
            Vector3 from = new Vector3(muzzle.x, 0f, muzzle.z);
            Vector3 to = new Vector3(landing.x, 0f, landing.z);
            if (Map != null && !to.InBounds(Map))
            {
                to = to.ToIntVec3().ClampInsideMap(Map).ToVector3Shifted().Yto0();
            }

            Vector3 flat = to - from;
            float distance = flat.magnitude;
            float gravity = GravityFactorOf(def);
            float speed = speedXml > 0f ? speedXml : IndirectRules.SpeedToReach(distance, gravity);
            shotSpeed = speed;
            overheadTicks = ChargeTable.FlightTicks(speed, distance, gravity);
            shotAngle = ChargeTable.HighArcAngle(speed, distance, gravity) * Mathf.Deg2Rad;
            headingDeg = flat.sqrMagnitude > 0f ? flat.AngleFlat() : 0f;
            shotRotation = CombatMath.NormalizeAngle(-headingDeg);
            base.Launch(launcher, from, used, intended, hitFlags, preventFriendlyFire, equipment, targetCoverDef);
            origin = from;
            destination = to;
            ticksToImpact = overheadTicks;
            lifetime = overheadTicks;
            velocity = flat.sqrMagnitude > 0f ? flat.normalized * (distance / overheadTicks) : Vector3.zero;
            lastPosition = ExactPosition;
        }

        /// <summary>Launches a cross-map shell locally toward the map edge for handoff to <see cref="TravelingShell"/>.</summary>
        public void LaunchOutgoingWorldShell(
            Thing launcher,
            Vector3 muzzle,
            Vector3 edgePoint,
            Thing equipment,
            PlanetTile originTile,
            GlobalTargetInfo target,
            IntVec3 targetCell,
            float circularError,
            Faction faction)
        {
            exitingToWorld = true;
            worldOriginTile = originTile;
            worldTarget = target;
            worldTargetCell = targetCell;
            worldCircularError = circularError;

            LaunchOverhead(launcher, muzzle, edgePoint, 0f, new LocalTargetInfo(edgePoint.ToIntVec3()), equipment, preventFriendlyFire: false);
            launchFaction = faction ?? launcher?.Faction;
            overheadTicks = Mathf.Clamp(overheadTicks, 5, 45);
            ticksToImpact = overheadTicks;
            lifetime = overheadTicks;
            Vector3 flat = (destination - origin).Yto0();
            velocity = flat / Mathf.Max(1, overheadTicks);
            lastPosition = ExactPosition;
        }

        /// <summary>Enters a loaded target map along the world bearing and descends to the landing cell (with guidance if guided).</summary>
        public void LaunchIncomingWorldShell(
            Thing launcher,
            Faction faction,
            ThingDef weaponDef,
            Vector3 entryPos,
            Vector3 landingPos,
            LocalTargetInfo intended)
        {
            exitingToWorld = false;
            LaunchOverhead(launcher, entryPos, landingPos, 0f, intended, equipment: null, preventFriendlyFire: false);
            launchFaction = faction ?? launcher?.Faction;
            base.equipmentDef = weaponDef;

            if (Guided && Map != null)
            {
                if (!intendedTarget.HasThing)
                {
                    Thing nearest = GuidedFlight.Nearest(Map, landingPos.Yto0(), GuidedProps?.retargetRadius ?? 0f, launcher, launchFaction);
                    if (nearest != null)
                    {
                        intendedTarget = nearest;
                        usedTarget = nearest;
                        guidedLastTargetPos = new Vector3(nearest.DrawPos.x, 0f, nearest.DrawPos.z);
                        return;
                    }
                }

                guidedLastTargetPos = landingPos.Yto0();
            }
        }

        /// <summary>Launches a visual CIWS anti-air tracer projectile toward a live overhead projectile or skyfaller.</summary>
        public void LaunchCiwsAirIntercept(
            Building_CIWS_CE ownerTurret,
            Thing launcher,
            Thing equipment,
            Vector3 muzzle,
            Thing airTarget,
            Vector3 initialAimPos,
            float speedXml,
            float destroyChance,
            int shotSerial,
            Vector3 jitterOffset)
        {
            ciwsAirIntercept = true;
            ciwsOwnerTurret = ownerTurret;
            ciwsAirTarget = airTarget;
            ciwsCurrentPos = muzzle.Yto0();
            ciwsJitterOffset = jitterOffset.Yto0();
            ciwsLastAimPos = initialAimPos.Yto0() + ciwsJitterOffset;
            ciwsDestroyChance = destroyChance;
            ciwsShotSerial = shotSerial;
            ciwsOvershootLeft = 3.5f;

            overhead = false;
            kernelFlight = false;
            fragment = false;
            logMisses = false;
            launchFaction = ownerTurret?.Faction ?? launcher?.Faction;
            launchTick = Find.TickManager?.TicksGame ?? 0;
            FlightTicks = 0;

            float effSpeedXml = speedXml > 0f ? speedXml : 110f;
            shotSpeed = effSpeedXml;
            speedCellsPerTick = Mathf.Clamp(CombatMath.CellsPerTick(effSpeedXml), 1.4f, 4.5f);

            Vector3 flat = ciwsLastAimPos - ciwsCurrentPos;
            headingDeg = flat.sqrMagnitude > 1e-4f ? CombatMath.NormalizeAngle(flat.AngleFlat()) : 0f;
            shotRotation = CombatMath.NormalizeAngle(-headingDeg);
            velocity = Direction(headingDeg) * speedCellsPerTick;

            LocalTargetInfo fakeTarget = new LocalTargetInfo(ciwsLastAimPos.ToIntVec3());
            base.Launch(launcher, ciwsCurrentPos, fakeTarget, fakeTarget, ProjectileHitFlags.None, true, equipment, null);
            origin = ciwsCurrentPos;
            destination = ciwsLastAimPos;
            ticksToImpact = 120;
            lifetime = 120;
            lastPosition = ciwsCurrentPos;
        }

        private void HandOffToWorldShell()
        {
            exitingToWorld = false;
            landed = true;
            TravelingShell.Spawn(def, equipmentDef, launcher, launchFaction, worldOriginTile, worldTarget, worldTargetCell, worldCircularError);
            Destroy(DestroyMode.Vanish);
        }

        /// <summary>
        /// Vanilla's launch, for code that launches through it (the harness, vanilla callers): the kernel's flight from
        /// <paramref name="origin"/> towards <paramref name="usedTarget"/>'s centre at the def's speed, aimed at
        /// <paramref name="intendedTarget"/> (<see cref="LaunchKernel"/>).
        /// </summary>
        public override void Launch(Thing launcher, Vector3 origin, LocalTargetInfo usedTarget, LocalTargetInfo intendedTarget,
            ProjectileHitFlags hitFlags, bool preventFriendlyFire = false, Thing equipment = null, ThingDef targetCoverDef = null)
        {
            LocalTargetInfo intended = intendedTarget.IsValid ? intendedTarget : usedTarget;
            Vector3 aim = AimPoint(usedTarget);
            if (def.projectile.flyOverhead)
            {
                // An overhead shell comes down on the aim point, at the def's speed (0: the speed that reaches it).
                LaunchOverhead(launcher, origin, aim, def.projectile.speed, intended, equipment, preventFriendlyFire, hitFlags, targetCoverDef, usedTarget);
                return;
            }

            Vector3 flat = (aim - origin).Yto0();
            float heading = flat.sqrMagnitude > 0f ? flat.AngleFlat() : 0f;
            float distance = (AimPoint(intended) - origin).Yto0().magnitude;
            LaunchKernel(launcher, origin, heading, CombatMath.CellsPerTick(def.projectile.speed), intended, distance, 0f, -1f,
                equipment, preventFriendlyFire, hitFlags, targetCoverDef, usedTarget);
        }

        /// <summary>
        /// Launch by heading, as shared code launches fragments (an airburst's: <c>CompAirburstFragments</c>): a fragment
        /// (<see cref="LaunchFragment"/>) thrown from <paramref name="origin"/> (map x, z) at <paramref name="shotHeight"/>
        /// cells above the ground, at <paramref name="shotRotation"/> degrees counter-clockwise from north and
        /// <paramref name="shotAngle"/> radians above the horizontal, at <paramref name="shotSpeed"/> (the XML's unit; the
        /// def's speed when none is given). It flies flat to where its ballistic arc from that height meets the ground
        /// (<see cref="FragmentSpray.GroundDistance"/>, the def's <c>gravityFactor</c>), or <paramref name="distance"/> cells
        /// when one is given. Elevation and heading are recorded.
        /// </summary>
        public virtual void Launch(Thing launcher, Vector2 origin, float shotAngle, float shotRotation, float shotHeight = 0f,
            float shotSpeed = -1f, Thing equipment = null, float distance = -1f)
        {
            float speedXml = shotSpeed > 0f ? shotSpeed : def.projectile.speed;
            float length = distance > 0f
                ? distance
                : FragmentSpray.GroundDistance(speedXml, shotAngle * Mathf.Rad2Deg, shotHeight, GravityFactorOf(def));
            LaunchFragment(launcher, new Vector3(origin.x, 0f, origin.y), CombatMath.NormalizeAngle(-shotRotation), length, speedXml, shotHeight, equipment);
            this.shotAngle = shotAngle;
            this.shotRotation = shotRotation;
        }

        /// <summary>
        /// Throws this projectile as a fragment of a burst (phase 5 Task 14): flat kernel flight from <paramref name="at"/>
        /// (map x, z) at <paramref name="headingDeg"/> (clockwise from north) and <paramref name="speedXml"/> (the XML's unit),
        /// coming down <paramref name="groundDistance"/> cells out, able to hit anyone on the way beyond 1 cell from
        /// <paramref name="at"/> (<see cref="Flight.fragment"/>), its launcher too unless <see cref="canTargetSelf"/> is false;
        /// no footprint is spared. A ground distance of 0 (or less, or not a number) strikes the cell it stands in on its
        /// first step, by vanilla's arrival chances (<c>Projectile.ImpactSomething</c>). A distance beyond the map ends at
        /// the map's edge. <paramref name="height"/> is where it was thrown from (recorded).
        /// </summary>
        public void LaunchFragment(Thing launcher, Vector3 at, float headingDeg, float groundDistance, float speedXml, float height, Thing equipment)
        {
            Vector3 start = new Vector3(at.x, 0f, at.z);
            float heading = CombatMath.NormalizeAngle(headingDeg);
            Vector3 direction = Direction(heading);
            bool inPlace = !(groundDistance > 0f);
            float length = inPlace ? 0.01f : Mathf.Min(groundDistance, DistanceToMapEdge(start, direction) + 1f);
            IntVec3 end = (start + direction * length).ToIntVec3();
            if (Map != null)
            {
                end = end.ClampInsideMap(Map);
            }

            fragment = true;
            // A fragment that hits no pawn or turret writes nothing to the battle log (as with Combat Extended).
            logMisses = false;
            LaunchKernel(launcher, start, heading, CombatMath.CellsPerTick(speedXml), end, length, 0f, Mathf.Max(0.01f, length), equipment);
            ownTurret = null;
            ownGunner = null;
            hasOwnRect = false;
            muzzleHeight = Mathf.Max(0f, height);
            arriveInPlace = inPlace;
            shotAngle = 0f;
        }

        /// <summary>
        /// True when <paramref name="t"/> is hostile to whoever launched this projectile: to the launcher's faction at
        /// launch (saved), as the flight's friendly-fire factor judges it, so a launcher destroyed in flight (a turret, its
        /// gunner) changes nothing; for a launcher without a faction, to the launcher itself while it stands; else
        /// <paramref name="whenUnknown"/> (no launcher, or a factionless one that is gone).
        /// </summary>
        protected bool HostileToLauncher(Thing t, bool whenUnknown)
        {
            if (launchFaction != null)
            {
                return GenHostility.HostileTo(t, launchFaction);
            }

            Thing l = launcher;
            return l != null && !l.Destroyed ? GenHostility.HostileTo(t, l) : whenUnknown;
        }

        /// <summary>The launcher's faction when this projectile was launched (saved; null for a launcher without one).</summary>
        public Faction LaunchFaction => launchFaction;

        /// <summary>A projectile def's <c>gravityFactor</c> (the kernel's <see cref="ProjectilePropertiesCE"/>; 1 when it has none).</summary>
        public static float GravityFactorOf(ThingDef projectileDef) => (projectileDef?.projectile as ProjectilePropertiesCE)?.gravityFactor ?? 1f;

        /// <summary>
        /// The kernel's per-tick work: vanilla's (impact-anticipation sound, ambient sound). The projectile moves in
        /// <c>TickInterval</c>.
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
            if (arriveInPlace)
            {
                arriveInPlace = false;
                CompsTickInterval(delta);
                if (Destroyed || landed)
                {
                    return;
                }

                FlightTicks += delta;
                ImpactSomething();
                return;
            }

            if (ciwsAirIntercept)
            {
                CiwsAirTickInterval(delta);
                return;
            }

            if (!kernelFlight)
            {
                OverheadTickInterval(delta);
                return;
            }

            CompsTickInterval(delta);
            if (Destroyed || landed)
            {
                return;
            }

            lifetime -= delta;
            if (Guided)
            {
                // A guided round steers before each tick of its flight (it is moved every tick: GuidedUpdateRate).
                for (int i = 0; i < delta && !Destroyed && !landed; i++)
                {
                    SteerFlat();
                    FlatStep(1);
                }

                return;
            }

            FlatStep(delta);
        }

        private void CiwsAirTickInterval(int delta)
        {
            CompsTickInterval(delta);
            if (Destroyed || landed)
            {
                return;
            }

            Map map = Map;
            if (map == null)
            {
                Destroy(DestroyMode.Vanish);
                return;
            }

            FlightTicks += delta;
            lifetime -= delta;
            float step = Mathf.Max(0.1f, speedCellsPerTick * delta);

            if (ciwsAirTarget != null && !ciwsAirTarget.Destroyed && ciwsAirTarget.Spawned && ciwsAirTarget.Map == map)
            {
                Vector3 liveCenter = (ciwsAirTarget is Projectile p ? p.ExactPosition : ciwsAirTarget.DrawPos).Yto0();
                ciwsLastAimPos = liveCenter + ciwsJitterOffset;
                Vector3 toTarget = ciwsLastAimPos - ciwsCurrentPos;
                float dist = toTarget.magnitude;
                if (dist > 1e-4f)
                {
                    headingDeg = CombatMath.NormalizeAngle(toTarget.AngleFlat());
                    shotRotation = CombatMath.NormalizeAngle(-headingDeg);
                }

                if (dist <= step + 0.35f)
                {
                    ciwsCurrentPos = ciwsLastAimPos;
                    Position = ciwsCurrentPos.ToIntVec3().ClampInsideMap(map);
                    Building_CIWS_CE.NotifyCiwsBulletArrived(ciwsOwnerTurret, ciwsAirTarget, liveCenter, ciwsDestroyChance, ciwsShotSerial);
                    Destroy(DestroyMode.Vanish);
                    return;
                }

                ciwsCurrentPos += (toTarget / dist) * step;
                velocity = Direction(headingDeg) * speedCellsPerTick;
            }
            else
            {
                Vector3 dir = Direction(headingDeg);
                ciwsCurrentPos += dir * step;
                ciwsOvershootLeft -= step;
                if (ciwsOvershootLeft <= 0f)
                {
                    Destroy(DestroyMode.Vanish);
                    return;
                }
            }

            if (lifetime <= 0 || ciwsCurrentPos.x < -5f || ciwsCurrentPos.z < -5f || ciwsCurrentPos.x > map.Size.x + 5f || ciwsCurrentPos.z > map.Size.z + 5f)
            {
                Destroy(DestroyMode.Vanish);
                return;
            }

            Position = ciwsCurrentPos.ToIntVec3().ClampInsideMap(map);
        }

        // `ticks` ticks of the flat flight (FlightRules.Advance), and the flight's end when it comes.
        private void FlatStep(int delta)
        {
            KernelFlightWorld world = KernelFlightWorld.Shared;
            // A shot at a ground cell (not a fragment: it has no aimed cell) meets what stands on that cell by the arrival
            // rule (KernelFlightWorld.Begin).
            IntVec3 ground = groundTarget && !fragment ? aimCell : IntVec3.Invalid;
            world.Begin(this, intendedTarget.Thing, ground, fragment && canTargetSelf ? null : base.launcher, ownTurret, ownGunner, preventFriendlyFire, fragment);
            FlightResult r;
            Thing hit;
            float fuse;
            CompProjectileInterceptor interceptor = null;
            try
            {
                Flight f = CurrentFlight();
                // An armed proximity fuse ends this step's flight where it bursts (anything hit before that point is hit first).
                fuse = ProximityFuseActive ? ProximityFuseDistance(travelled, Mathf.Min(travelled + speedCellsPerTick * delta, maxTravel)) : -1f;
                if (fuse >= 0f)
                {
                    f.maxTravel = Mathf.Max(travelled, fuse);
                }

                r = FlightRules.Advance(ref f, world, delta, FlightScratch);
                interceptor = world.LastInterceptor;
                Store(f);
                hit = r.end == FlightEnd.Thing || r.end == FlightEnd.Target ? world.Resolve(r.handle) : null;
            }
            finally
            {
                // The shared flight state keeps nothing of this step (the fix wave's M6).
                world.End();
                FlightScratch.Clear();
            }

            FlightTicks += delta;
            ticksToImpact = FlightRules.TicksToReach(travelled, maxTravel, speedCellsPerTick);
            switch (r.end)
            {
                case FlightEnd.None:
                    MoveTo(null, false);
                    break;
                case FlightEnd.LeftMap:
                    // Off the map: removed without an impact, as vanilla's flight does.
                    Destroy();
                    break;
                case FlightEnd.Intercepted:
                    MoveTo(null, false);
                    ApplySecondaryToInterceptor(interceptor);
                    ImpactThroughVanilla(null, true);
                    break;
                case FlightEnd.Ground:
                    MoveTo(null, false);
                    if (fuse >= 0f && travelled < maxTravel - 1e-4f)
                    {
                        AirburstHere(ProximityBurstHeight, ProximityBurstPitch);
                        break;
                    }

                    if (BurstsAtDestination(0))
                    {
                        AirburstHere(DestinationBurstHeight, -ChargeTable.HighArcAngle(shotSpeed, travelled, GravityFactorOf(def)));
                        break;
                    }

                    ImpactThroughVanilla(null, false);
                    break;
                default:
                    // A gunner seated in an open-top AMC turret: his gun shield first (Task 17), with a roll fixed by the
                    // flight's seed and cell, so the camera cannot change it. A stopped shot strikes the turret; a pierced
                    // one strikes the turret, then the gunner takes the rest.
                    Thing struck = GunShieldGlue.ResolveKernel(this, hit, Direction(headingDeg),
                        FlightRules.Hash01(unchecked((uint)flightSeed), walkCellX, walkCellZ, GunShieldGlue.KernelRollIndex), out Pawn throughGunner, out DamageInfo through);
                    MoveTo(struck, struck != null && struck.def.Fillage == FillCategory.Full);
                    ImpactThroughVanilla(struck, false);
                    GunShieldGlue.ApplyThrough(throughGunner, through);
                    break;
            }
        }

        /// <summary>
        /// Vanilla's arrival (its flight's end, and a fragment that strikes its own cell): an armed altitude fuse bursts over
        /// the destination instead (<see cref="BurstsAtDestination"/>), coming down at its arc's angle.
        /// </summary>
        protected override void ImpactSomething()
        {
            if (!kernelFlight && overhead)
            {
                LandOverhead();
                return;
            }

            base.ImpactSomething();
        }

        /// <summary>
        /// An overhead shell's flight step (<paramref name="delta"/> ticks, never past its landing tick): it moves along its
        /// line, vanilla's interceptors of air projectiles may stop it (<see cref="KernelFlightWorld.Intercepted"/>, checked in
        /// pieces no longer than a tick's flight), it leaves the map if its line does, and on its last tick it lands
        /// (<see cref="LandOverhead"/>). Nothing else is met on the way.
        /// </summary>
        private void OverheadTickInterval(int delta)
        {
            CompsTickInterval(delta);
            if (Destroyed || landed)
            {
                return;
            }

            lifetime -= delta;
            if (overheadTicks <= 0)
            {
                overheadTicks = Mathf.Max(1, FlightTicks + 1);
            }

            Vector3 before = OverheadPoint();
            int step = Mathf.Clamp(delta, 0, Mathf.Max(0, overheadTicks - FlightTicks));
            FlightTicks += step;
            ticksToImpact = overheadTicks - FlightTicks;
            if (exitingToWorld)
            {
                Vector3 exitAfter = OverheadPoint();
                Map exitMap = Map;
                if (exitMap == null || !exitAfter.InBounds(exitMap) || FlightTicks >= overheadTicks)
                {
                    HandOffToWorldShell();
                    return;
                }

                Position = exitAfter.ToIntVec3();
                return;
            }

            if (Guided)
            {
                SteerOverhead();
            }

            Vector3 after = OverheadPoint();
            Map map = Map;
            if (!after.InBounds(map))
            {
                Destroy();
                return;
            }

            KernelFlightWorld world = KernelFlightWorld.Shared;
            world.Begin(this, intendedTarget.Thing, IntVec3.Invalid, base.launcher, null, null, preventFriendlyFire);
            float perTick = (destination - origin).Yto0().magnitude / Mathf.Max(1, overheadTicks);
            bool intercepted;
            CompProjectileInterceptor interceptor = null;
            try
            {
                intercepted = world.Intercepted(before.x, before.z, after.x, after.z, perTick);
                interceptor = world.LastInterceptor;
            }
            finally
            {
                world.End();
            }

            if (intercepted)
            {
                Position = after.ToIntVec3();
                ApplySecondaryToInterceptor(interceptor);
                ImpactThroughVanilla(null, true);
                return;
            }

            Position = after.ToIntVec3();
            if (FlightTicks >= overheadTicks)
            {
                ImpactSomething();
            }
        }

        /// <summary>
        /// An overhead shell comes down on its landing cell: an armed altitude fuse bursts over it first
        /// (<see cref="BurstsAtDestination"/>, at its arc's angle); then vanilla's roof rule (a thick roof: the shell is
        /// destroyed with its def's <c>soundHitThickRoof</c>, no explosion, no damage; a thin roof collapses in the cell, unless
        /// a full-fill building stands there, and the shell goes on); then the impact (Task 13's order: the projectile's
        /// own <see cref="Impact(Thing)"/>, with the intended thing when the shell came down in its cells and it can be hit,
        /// else none: a bullet strikes the thing in its landing cell, an explosive bursts in it).
        /// </summary>
        protected void LandOverhead()
        {
            if (exitingToWorld)
            {
                HandOffToWorldShell();
                return;
            }

            Map map = Map;
            IntVec3 cell = destination.ToIntVec3();
            if (map != null && cell.InBounds(map))
            {
                Position = cell;
            }

            if (BurstsAtDestination(0))
            {
                AirburstHere(DestinationBurstHeight, -shotAngle * Mathf.Rad2Deg);
                return;
            }

            if (map == null)
            {
                Destroy();
                return;
            }

            RoofDef roof = map.roofGrid.RoofAt(Position);
            if (roof != null)
            {
                if (roof.isThickRoof)
                {
                    if (!def.projectile.soundHitThickRoof.NullOrUndefined())
                    {
                        def.projectile.soundHitThickRoof.PlayOneShot(new TargetInfo(Position, map));
                    }

                    Destroy();
                    return;
                }

                Building edifice = Position.GetEdifice(map);
                if (edifice == null || edifice.def.Fillage != FillCategory.Full)
                {
                    // The collapse is the game's own code; a throw there must not leave the shell at its landing cell to
                    // land again every tick (the impact's own guard starts only in ImpactThroughVanilla below).
                    try
                    {
                        RoofCollapserImmediate.DropRoofInCells(Position, map);
                    }
                    catch (System.Exception)
                    {
                        if (!Destroyed)
                        {
                            Destroy();
                        }

                        throw;
                    }
                }

                if (Destroyed)
                {
                    return;
                }
            }

            Thing aimed = usedTarget.Thing;
            Thing hit = aimed != null && aimed.Spawned && aimed.Map == map && aimed.OccupiedRect().Contains(Position) && CanHit(aimed) ? aimed : null;
            ImpactThroughVanilla(hit, false);
        }

        // ------------------------------------------------------------------ airburst hooks (ProjectileCE_Explosive)

        /// <summary>True for a shell whose proximity fuse the flight asks about every step (<see cref="ProximityFuseDistance"/>).</summary>
        protected virtual bool ProximityFuseActive => false;

        /// <summary>
        /// Where on this step's stretch of flight (<paramref name="from"/> to <paramref name="to"/> cells flown) the shell's
        /// proximity fuse bursts, or -1.
        /// </summary>
        protected virtual float ProximityFuseDistance(float from, float to) => -1f;

        /// <summary>
        /// True when the shell bursts on reaching its destination instead of striking it (an armed altitude fuse);
        /// <paramref name="pendingTicks"/>: ticks of the step being run not yet counted in <see cref="FlightTicks"/>.
        /// </summary>
        protected virtual bool BurstsAtDestination(int pendingTicks) => false;

        /// <summary>The height of a burst over the destination (the altitude fuse's).</summary>
        protected virtual float DestinationBurstHeight => 0f;

        /// <summary>Bursts in the air where the projectile is (<paramref name="height"/> cells up, coming down at <paramref name="pitchDeg"/>).</summary>
        protected virtual void AirburstHere(float height, float pitchDeg)
        {
            ImpactThroughVanilla(null, false);
        }

        /// <summary>The height of the flight where it is now (the 2.5D line; 0 on the ground or in vanilla's flight).</summary>
        protected float ProximityBurstHeight => kernelFlight
            ? AirburstRules.HeightAt(travelled, intendedDistance, muzzleHeight, groundTarget ? 0f : targetHalfHeight, verticalAtTarget, maxTravel + 1f)
            : 0f;

        /// <summary>The 2.5D line's slope in degrees (+ up): from the muzzle's height to the aim point's.</summary>
        protected float ProximityBurstPitch => intendedDistance > 1e-3f
            ? Mathf.Atan2((groundTarget ? 0f : targetHalfHeight) + verticalAtTarget - muzzleHeight, intendedDistance) * Mathf.Rad2Deg
            : 0f;

        /// <summary>Where the projectile is on the map now (x, z; y 0).</summary>
        protected Vector3 FlatPosition => kernelFlight ? FlightPoint(travelled) : OverheadPoint();

        /// <summary>The flight's heading in degrees, clockwise from north.</summary>
        public float HeadingDeg => headingDeg;

        private static readonly System.Collections.Generic.List<FlightThing> FlightScratch = new System.Collections.Generic.List<FlightThing>();

        // Puts the projectile's cell where its flight stands: on a thing it hit, or (a wall) just before it, so an
        // explosion there is on the shooter's side of the wall.
        private void MoveTo(Thing hit, bool wall)
        {
            if (!Spawned)
            {
                return;
            }

            IntVec3 cell;
            if (wall)
            {
                cell = FlightPoint(Mathf.Max(0f, travelled - 0.05f)).ToIntVec3();
            }
            else if (hit != null && hit.Spawned)
            {
                cell = hit is Pawn ? hit.Position : FlightPoint(travelled + 0.01f).ToIntVec3();
                if (!hit.OccupiedRect().Contains(cell))
                {
                    cell = hit.Position;
                }
            }
            else
            {
                cell = FlightPoint(travelled).ToIntVec3();
            }

            if (cell.InBounds(Map))
            {
                Position = cell;
            }
        }

        /// <summary>
        /// Applies this projectile's damage (<see cref="DamageInfo"/>) to <paramref name="hitThing"/> as vanilla's
        /// <c>Bullet.Impact</c> does: a combat log entry (unless <see cref="logMisses"/> is off and it hit no pawn or turret), the hit pawn's stagger, and for a shot that hit nothing (not
        /// stopped by a shield) the miss sound and the dirt or water fleck, and for a miss (shield or not) the damage def's
        /// chance to set the cell alight. (Vanilla's notice to things near the impact, <c>Notify_BulletImpactNearby</c>, takes a vanilla
        /// <c>Bullet</c>, which the kernel's projectile is not: docs/TODO.md 108.)
        /// </summary>
        /// Returns the hit's damage result, null when it hit nothing.
        protected DamageWorker.DamageResult DamageHitThing(Thing hitThing)
        {
            Map map = Map;
            IntVec3 position = Position;
            DamageWorker.DamageResult result = null;
            if (hitThing != null && hitThing.Destroyed)
            {
                hitThing = null;
            }

            // A battle log entry for a hit on a pawn or a turret, and for any other hit or a miss only when the projectile
            // logs misses (a fragment does not: LaunchFragment). Vanilla's BattleLog.Add starts a whole new Battle, kept for
            // 7 game days, for an entry that concerns no pawn: a shell's 40-odd fragments would each make one. No entry when
            // the launcher is gone: its reference loads as null, and the game's grammar cannot resolve the entry (TODO 146).
            BattleLogEntry_RangedImpact entry = null;
            if (launcher != null && (logMisses || hitThing is Pawn || hitThing is Building_Turret))
            {
                entry = new BattleLogEntry_RangedImpact(launcher, hitThing, intendedTargetThing, equipmentDef, def, targetCoverDef);
                Find.BattleLog.Add(entry);
            }

            if (hitThing != null)
            {
                DamageInfo dinfo = DamageInfo;
                // Combat Extended deals a quarter of a Bullet hit to a building (its building factor for the type);
                // the kernel's own hits do the same through the tuning (Penetration.BuildingFactor), vanilla's def untouched.
                float factor = Penetration.BuildingFactor(dinfo.Def == DamageDefOf.Bullet, hitThing.def.category == ThingCategory.Building);
                if (factor != 1f)
                {
                    dinfo.SetAmount(dinfo.Amount * factor);
                }

                // Combat Extended gives vanilla's Bullet damage type a plant factor too (0.25); the kernel's own hits do
                // the same through the tuning, leaving vanilla's def and every other gun untouched.
                float plantFactor = Penetration.PlantFactor(dinfo.Def == DamageDefOf.Bullet, hitThing is Plant);
                if (plantFactor != 1f)
                {
                    dinfo.SetAmount(dinfo.Amount * plantFactor);
                }

                // Only AMC hits use the kernel armour model; the marker is cleared however TakeDamage ends.
                ArmorRules.LastResolvedDamage = 0f;
                ArmorRules.BluntPenetrationMpa = (def.projectile as ProjectilePropertiesCE)?.armorPenetrationBlunt ?? 0f;
                ArmorRules.BaseDamage = dinfo.Amount;
                ArmorRules.BeginAmcHit();
                try
                {
                    result = hitThing.TakeDamage(dinfo);
                }
                finally
                {
                    ArmorRules.EndAmcHit();
                }

                if (hitThing is Pawn hitPawn)
                {
                    ArmorResolver.ApplyOverkill(hitPawn, dinfo, result);
                }

                if (entry != null)
                {
                    result.AssociateWithLog(entry);
                }
                if (hitThing is Pawn pawn && pawn.stances?.stagger != null && pawn.RaceProps != null
                    && (pawn.RaceProps.bulletStaggerIgnoreBodySize || pawn.BodySize <= stoppingPower + 0.001f))
                {
                    pawn.stances.stagger.StaggerFor(pawn.RaceProps.bulletStaggerDelayTicks ?? 95, pawn.RaceProps.bulletStaggerSpeedFactor ?? 0.17f);
                }
            }
            else if (map != null && position.InBounds(map))
            {
                // A miss, as vanilla: the sound and fleck unless a shield stopped it, then (shield or not) the damage
                // def's chance to set the cell alight. A hit never rolls it.
                if (!ImpactBlockedByShield)
                {
                    SoundDefOf.BulletImpact_Ground.PlayOneShot(new TargetInfo(position, map));
                    Vector3 at = base.ExactPosition;
                    if (position.GetTerrain(map).takeSplashes)
                    {
                        FleckMaker.WaterSplash(at, map, Mathf.Sqrt(Mathf.Max(0f, DamageAmount)), 4f);
                    }
                    else
                    {
                        FleckMaker.Static(at, map, FleckDefOf.ShotHit_Dirt);
                    }
                }

                if (Rand.Chance(DamageDef.igniteCellChance))
                {
                    FireUtility.TryStartFireIn(position, map, Rand.Range(0.55f, 0.85f), launcher);
                }
            }

            return result;
        }

        /// <summary>
        /// The round's <c>secondaryDamage</c> after its hit on <paramref name="hitThing"/> (R-CE 5): each entry in turn,
        /// until one fails its chance, as a hit of its own on the same thing, on the body part the hit damaged last for a
        /// pawn (<paramref name="primary"/>'s <c>LastHitPart</c>), from the same launcher, weapon and angle. Its amount is
        /// scaled as the hit's (<see cref="Penetration.ScaleDamage"/>; an amount of 0 deals nothing), its penetration is
        /// <see cref="Penetration.SecondaryToVanilla"/>'s. Nothing when the hit hit nothing, the thing is gone or a personal
        /// shield absorbed the hit on a pawn, and no
        /// further entry once a pawn is dead (as with Combat Extended).
        /// </summary>
        protected void ApplySecondaryDamage(Thing hitThing, DamageWorker.DamageResult primary)
        {
            var entries = (def.projectile as ProjectilePropertiesCE)?.secondaryDamage;
            if (primary == null || hitThing == null || hitThing.Destroyed || entries == null || entries.Count == 0)
            {
                return;
            }

            // A hit a personal shield absorbed (a shield belt's PostPreApplyDamage) gives secondary damage nothing to follow,
            // as with Combat Extended (R-CE 5). Vanilla's Thing.TakeDamage then returns a fresh DamageResult, while every hit
            // the injury worker applied to a pawn, a deflected one included, names the pawn (DamageResult.AddPart): a
            // result for a pawn that names no thing is an absorbed hit.
            if (hitThing is Pawn && primary.hitThing == null)
            {
                return;
            }

            ApplySecondaryDamageTo(hitThing, primary.LastHitPart);
        }

        /// <summary>
        /// A round stopped by an interceptor shield gives the shield its secondary damage too, as Combat Extended's
        /// CheckIntercept does (TODO 118). The primary hit is the shield damage CheckIntercept already applied.
        /// </summary>
        protected void ApplySecondaryToInterceptor(CompProjectileInterceptor interceptor)
        {
            if (interceptor?.parent == null || interceptor.parent.Destroyed)
            {
                return;
            }

            ApplySecondaryDamageTo(interceptor.parent, null);
        }

        private void ApplySecondaryDamageTo(Thing hitThing, BodyPartRecord primaryPart)
        {
            var entries = (def.projectile as ProjectilePropertiesCE)?.secondaryDamage;
            if (hitThing == null || hitThing.Destroyed || entries == null || entries.Count == 0)
            {
                return;
            }

            DamageInfo hit = DamageInfo;
            ArmorRules.BeginAmcHit();
            try
            {
                foreach (SecondaryDamage sec in entries)
                {
                    if (hitThing.Destroyed || (hitThing is Pawn pawn && pawn.Dead) || !Rand.Chance(sec.chance))
                    {
                        break;
                    }

                    float amount = Penetration.ScaleDamage(sec.amount);
                    if (sec.def == null || amount <= 0f)
                    {
                        continue;
                    }

                    float pen = Penetration.SecondaryToVanilla(sec.def.isExplosive, ArmourKindOf(sec.def) == ArmourKind.Sharp, sec.amount, hit.ArmorPenetrationInt);
                    var dinfo = new DamageInfo(sec.def, amount, pen, hit.Angle, hit.Instigator, primaryPart,
                        hit.Weapon, DamageInfo.SourceCategory.ThingOrUnknown, null, hit.InstigatorGuilty);

                    // An AP-HE round's Bomb_Secondary goes into the struck part and its neighbours, as Combat Extended's
                    // blast does (TODO 115 1c), instead of doing all its work on that one part.
                    if (hitThing is Pawn hitPawn && sec.def.defName == "Bomb_Secondary")
                    {
                        BodyPartRecord primary = primaryPart != null && primaryPart.coverage > 0f
                            && !hitPawn.health.hediffSet.PartIsMissing(primaryPart)
                            ? primaryPart
                            : hitPawn.health?.hediffSet?.GetRandomNotMissingPart(sec.def);
                        if (primary != null)
                        {
                            SpreadBlast(hitPawn, primary, dinfo, amount, CombatTuning.Current.heNeighbourFalloff);
                            continue;
                        }
                    }

                    hitThing.TakeDamage(dinfo);
                }
            }
            finally
            {
                ArmorRules.EndAmcHit();
            }
        }

        /// <summary>
        /// The explosions of an impact, in Combat Extended's order (R-CE 4; the layout of docs/TODO.md 35): first the
        /// projectile's own when its <c>explosionRadius</c> is above 0 (<see cref="ExplodeOwn"/>), then its
        /// <see cref="CompExplosiveCE"/>'s when it has one (its own radius, damage and damage def), both at the burst
        /// cell (<see cref="BurstCell"/>) with the flight's direction (<see cref="ExplosionDirection"/>), then the
        /// fragments (phase 5 Task 14 throws them here). A subclass applies its hit damage first (a <see cref="BulletCE"/>)
        /// and calls this before <see cref="Impact(Thing)"/>'s base. Each explosion is vanilla's: its cells take their
        /// damage on later ticks, so nothing the first one kills can stop the second (Combat Extended's suppression error of
        /// docs/TODO.md 35 has no counterpart).
        /// </summary>
        protected void ExplodeOnImpact(Thing hitThing)
        {
            Map map = Map;
            if (map == null)
            {
                return;
            }

            IntVec3 cell = BurstCell(hitThing, map);
            float direction = ExplosionDirection;

            // A shell that strikes a pawn directly puts its blast damage into the struck part and its neighbours before the
            // area explosion, and that explosion then skips the pawn (TODO 115 1c). A dead pawn's corpse is left out too,
            // as Combat Extended does.
            System.Collections.Generic.List<Thing> ignored = null;
            if (hitThing is Pawn hitPawn)
            {
                bool spread = !hitPawn.Dead && def.projectile.explosionRadius > 0f && ApplyDirectBlast(hitPawn);
                if (spread || hitPawn.Dead)
                {
                    ignored = new System.Collections.Generic.List<Thing> { hitPawn };
                    if (hitPawn.Dead && hitPawn.Corpse != null)
                    {
                        ignored.Add(hitPawn.Corpse);
                    }
                }
            }

            if (def.projectile.explosionRadius > 0f)
            {
                ExplodeOwn(cell, map, direction, ignored);
            }

            GetComp<CompExplosiveCE>()?.Explode(launcher, cell, map, direction, equipmentDef, def, intendedTargetThing, ignored);

            // Then the fragments (phase 5 Task 14), all in this tick: they fly from the next tick on, so nothing they do can
            // reach back into this impact (with Combat Extended a fragment that kills the pawn the shell hit makes the
            // impact throw: docs/TODO.md 35).
            CompFragments fragments = GetComp<CompFragments>();
            if (fragments != null)
            {
                fragments.Throw(FragmentOrigin(hitThing, map), map, launcher, BurstHeight());
            }
        }

        /// <summary>
        /// Blast damage of a shell that struck a pawn directly (<see cref="ExplodeOnImpact"/>): the full explosion damage on
        /// the struck part, half on its parent and a quarter on its children and siblings (TODO 115 1c). Returns whether
        /// anything was applied, so the area explosion knows to skip the pawn.
        /// </summary>
        private bool ApplyDirectBlast(Pawn pawn)
        {
            DamageDef damageDef = def.projectile?.damageDef;
            if (pawn?.health?.hediffSet == null || damageDef == null)
            {
                return false;
            }

            BodyPartRecord primary = pawn.health.hediffSet.GetRandomNotMissingPart(damageDef);
            float amount = Mathf.RoundToInt(DamageAmount);
            if (primary == null || !(amount > 0f))
            {
                return false;
            }

            float pen = Penetration.ExplosionToVanilla(VanillaDamageAmount);
            var blast = new DamageInfo(damageDef, amount, pen, ExactRotation.eulerAngles.y, launcher, primary, equipmentDef,
                DamageInfo.SourceCategory.ThingOrUnknown, intendedTargetThing,
                !(launcher is Pawn shooter) || !shooter.Drafted);
            SpreadBlast(pawn, primary, blast, amount, CombatTuning.Current.heNeighbourFalloff);
            return true;
        }

        /// <summary>
        /// Applies <paramref name="template"/>'s damage to a struck body part and then to its parent (50 %) and its
        /// children and siblings (25 %), the plan's HE spread (TODO 115 1c). Every part is resolved by the kernel's armour
        /// model; a pawn that dies part-way takes no more.
        /// </summary>
        private static void SpreadBlast(Pawn pawn, BodyPartRecord primary, DamageInfo template, float amount, float falloff)
        {
            if (pawn == null || primary == null || template.Def == null || !(amount > 0f))
            {
                return;
            }

            ArmorRules.BeginAmcHit(true);
            try
            {
                BlastPart(pawn, primary, template, ArmorRules.SpreadDamage(amount, falloff, 0));
                if (pawn.Dead)
                {
                    return;
                }

                if (primary.parent != null)
                {
                    BlastPart(pawn, primary.parent, template, ArmorRules.SpreadDamage(amount, falloff, 1));
                }

                if (primary.parts != null)
                {
                    for (int i = 0; i < primary.parts.Count; i++)
                    {
                        if (pawn.Dead)
                        {
                            return;
                        }

                        BlastPart(pawn, primary.parts[i], template, ArmorRules.SpreadDamage(amount, falloff, 2));
                    }
                }

                if (primary.parent?.parts != null)
                {
                    var siblings = primary.parent.parts;
                    for (int i = 0; i < siblings.Count; i++)
                    {
                        if (pawn.Dead)
                        {
                            return;
                        }

                        if (siblings[i] != primary)
                        {
                            BlastPart(pawn, siblings[i], template, ArmorRules.SpreadDamage(amount, falloff, 2));
                        }
                    }
                }
            }
            finally
            {
                ArmorRules.EndAmcHit();
            }
        }

        private static void BlastPart(Pawn pawn, BodyPartRecord part, DamageInfo template, float amount)
        {
            // A part with no coverage (the waist) or one already missing cannot take an injury: vanilla logs that as an
            // error, and the blast simply has no flesh there.
            if (pawn == null || part == null || template.Def == null || !(amount > 0f) || pawn.Dead
                || part.coverage <= 0f || pawn.health.hediffSet.PartIsMissing(part))
            {
                return;
            }

            var dinfo = new DamageInfo(template.Def, amount, template.ArmorPenetrationInt, template.Angle, template.Instigator,
                part, template.Weapon, DamageInfo.SourceCategory.ThingOrUnknown, null, template.InstigatorGuilty);
            pawn.TakeDamage(dinfo);
        }

        /// <summary>
        /// Where an impact's fragments are thrown from: the point where the flight stands (on the thing it hit, on the ground
        /// where it came down, an overhead shell's landing point), and for a flat shot that struck a full-fill thing (a
        /// wall) just inside that thing's cell (its burst cell, <see cref="BurstCell"/>), so that every fragment strikes the
        /// wall and none comes out on its far side, as with Combat Extended (every fragment of a shell that bursts on a wall
        /// hits that wall: combat_scenario.mjs fragments-wall).
        /// </summary>
        protected Vector3 FragmentOrigin(Thing hitThing, Map map)
        {
            if (!kernelFlight)
            {
                Vector3 p = OverheadPoint();
                return p.InBounds(map) ? p : ImpactCell(map).ToVector3Shifted().Yto0();
            }

            if (hitThing != null && hitThing.Spawned && hitThing.Map == map && hitThing.def.Fillage == FillCategory.Full)
            {
                Vector3 inside = FlightPoint(travelled + 0.01f);
                return hitThing.OccupiedRect().Contains(inside.ToIntVec3()) ? inside : hitThing.Position.ToVector3Shifted().Yto0();
            }

            Vector3 at = FlightPoint(travelled);
            return at.InBounds(map) ? at : ImpactCell(map).ToVector3Shifted().Yto0();
        }

        /// <summary>
        /// The height of an impact's burst, for its fragments: a flat shot's height where it stands (the 2.5D line from the
        /// muzzle to the aim point, <see cref="AirburstRules.HeightAt"/>: the target's height where it met it, 0 where it came
        /// down); 0 for an overhead shell (it lands).
        /// </summary>
        protected float BurstHeight() => kernelFlight
            ? AirburstRules.HeightAt(travelled, intendedDistance, muzzleHeight, groundTarget ? 0f : targetHalfHeight, verticalAtTarget, maxTravel)
            : 0f;

        /// <summary>
        /// The cell an impact's explosions are centred on: the projectile's cell (the kernel's flight puts it on the thing
        /// hit, on the ground where it came down, or, for a wall, in the cell before the wall; an overhead shell's is where
        /// it landed), else the cell under its position.
        /// </summary>
        protected IntVec3 ImpactCell(Map map) => Position.IsValid && Position.InBounds(map) ? Position : ExactPosition.ToIntVec3();

        /// <summary>
        /// The cell an impact's explosions are centred on (<see cref="ExplodeOnImpact"/>): for a flat shot that struck a
        /// full-fill thing (a wall), the cell of that thing its flight entered, as with Combat Extended, whose shell bursts
        /// in the wall's cell (its explosion events, phase 5 Task 13); <see cref="ExplosionDirection"/> keeps the blast on
        /// the side the shell came from. Otherwise <see cref="ImpactCell"/> (the projectile's own cell: the thing hit, the
        /// ground where it came down, an overhead shell's landing cell).
        /// </summary>
        protected IntVec3 BurstCell(Thing hitThing, Map map)
        {
            if (kernelFlight && hitThing != null && hitThing.Spawned && hitThing.Map == map && hitThing.def.Fillage == FillCategory.Full)
            {
                IntVec3 inside = FlightPoint(travelled + 0.01f).ToIntVec3();
                return hitThing.OccupiedRect().Contains(inside) ? inside : hitThing.Position;
            }

            return ImpactCell(map);
        }

        /// <summary>
        /// The flight's direction as vanilla's explosion reads it (<c>origin.AngleToFlat(destination)</c>, as
        /// <c>Projectile_Explosive</c> passes it): an explosion in a cell that cannot be seen over (a wall's) hurts only
        /// the cells in sight of the side the shell came from.
        /// </summary>
        protected float ExplosionDirection => Vector3.zero.AngleToFlat(Direction(headingDeg));

        /// <summary>
        /// The projectile's own explosion (R-CE 4; vanilla's <c>Projectile_Explosive.Explode</c> with every parameter):
        /// <see cref="ExplodeDef"/> at scale 1, with <see cref="DamageAmount"/>, penetration
        /// <see cref="Penetration.ExplosionToVanilla"/> of the def's damage and the flight's direction.
        /// </summary>
        protected void ExplodeOwn(IntVec3 cell, Map map, float direction, System.Collections.Generic.List<Thing> ignored = null)
        {
            ExplodeDef(def, cell, map, launcher, Mathf.RoundToInt(DamageAmount), Penetration.ExplosionToVanilla(VanillaDamageAmount),
                equipmentDef, def, intendedTargetThing, direction, ignored, 1f);
        }

        /// <summary>
        /// The explosion of projectile def <paramref name="projectileDef"/> (the one rule a shell's own impact and a
        /// detonating ammo stack, <see cref="AmmoBurning"/>, share): the def's <c>explosionEffect</c>, then an explosion of
        /// <c>explosionRadius</c> x <paramref name="scale"/> with its damage def, <paramref name="damage"/> and
        /// <paramref name="penetration"/> each x <paramref name="scale"/>, its sound, spawns, gas, fire chance, falloff
        /// (vanilla's), the damage def's propagation speed, <c>screenShakeFactor</c> and <c>doExplosionVFX</c>, then the
        /// single filth vanilla's shell leaves. At scale 1 every value is the def's own, unchanged; another scale keeps the
        /// radius under the game's largest radial pattern. <paramref name="projectileField"/> is what the explosion names
        /// as its projectile (the shell's def, or the ammo's).
        /// </summary>
        public static void ExplodeDef(ThingDef projectileDef, IntVec3 cell, Map map, Thing instigator, int damage, float penetration,
            ThingDef weapon, ThingDef projectileField, Thing intendedTarget, float? direction, System.Collections.Generic.List<Thing> ignoredThings, float scale)
        {
            ProjectileProperties props = projectileDef.projectile;
            if (props.explosionEffect != null)
            {
                Effecter effecter = props.explosionEffect.Spawn();
                if (props.explosionEffectLifetimeTicks != 0)
                {
                    map.effecterMaintainer.AddEffecterToMaintain(effecter, cell, props.explosionEffectLifetimeTicks);
                }
                else
                {
                    effecter.Trigger(new TargetInfo(cell, map), new TargetInfo(cell, map));
                    effecter.Cleanup();
                }
            }

            DamageDef damageDef = props.damageDef;
            float radius = props.explosionRadius;
            if (scale != 1f)
            {
                radius = Mathf.Min(radius * scale, GenRadial.MaxRadialPatternRadius - 1f);
                damage = Mathf.RoundToInt(damage * scale);
                penetration *= scale;
            }

            GenExplosionCE.DoExplosion(cell, map, radius, damageDef, instigator,
                damAmount: damage,
                armorPenetration: penetration,
                explosionSound: props.soundExplode,
                weapon: weapon,
                projectile: projectileField,
                intendedTarget: intendedTarget,
                postExplosionSpawnThingDef: props.postExplosionSpawnThingDef ?? (props.explosionSpawnsSingleFilth ? null : props.filth),
                postExplosionSpawnChance: props.postExplosionSpawnChance,
                postExplosionSpawnThingCount: props.postExplosionSpawnThingCount,
                postExplosionGasType: props.postExplosionGasType,
                applyDamageToExplosionCellsNeighbors: props.applyDamageToExplosionCellsNeighbors,
                preExplosionSpawnThingDef: props.preExplosionSpawnThingDef,
                preExplosionSpawnChance: props.preExplosionSpawnChance,
                preExplosionSpawnThingCount: props.preExplosionSpawnThingCount,
                chanceToStartFire: props.explosionChanceToStartFire,
                damageFalloff: props.explosionDamageFalloff,
                doVisualEffects: props.doExplosionVFX,
                direction: direction,
                ignoredThings: ignoredThings,
                propagationSpeed: damageDef.expolosionPropagationSpeed,
                postExplosionSpawnThingDefWater: props.postExplosionSpawnThingDefWater,
                screenShakeFactor: props.screenShakeFactor,
                postExplosionSpawnSingleThingDef: props.postExplosionSpawnSingleThingDef,
                preExplosionSpawnSingleThingDef: props.preExplosionSpawnSingleThingDef);
            if (props.explosionSpawnsSingleFilth && props.filth != null && props.filthCount.TrueMax > 0 && Rand.Chance(props.filthChance) && !cell.Filled(map))
            {
                FilthMaker.TryMakeFilth(cell, map, props.filth, props.filthCount.RandomInRange);
            }
        }

        /// <summary>
        /// The one thing an overhead shell that came down on <paramref name="cell"/> strikes (R-VAN 2.3: vanilla's
        /// overhead flight strikes nothing): the building standing there (the cell's edifice: a wall, a turret), else a
        /// pawn there, else nothing.
        /// </summary>
        protected static Thing LandingCellThing(IntVec3 cell, Map map)
        {
            if (map == null || !cell.IsValid || !cell.InBounds(map))
            {
                return null;
            }

            Building building = cell.GetEdifice(map);
            if (building != null)
            {
                return building;
            }

            return cell.GetFirstPawn(map);
        }

        /// <summary>
        /// Vanilla's drawing; an overhead shell is drawn on vanilla's arc (Projectile.DrawAt's: raised by the arc height
        /// times the inverse parabola of the share flown), the share being the kernel's (vanilla's own reads the def's speed,
        /// 0 for these shells). A def without an <c>arcHeightFactor</c> (no AMC shell sets one) takes vanilla's mortar
        /// shells' 0.4. Vanilla's shadow under it is left out: it is drawn only for a def with a <c>shadowSize</c>, and no
        /// AMC shell sets one.
        /// </summary>
        protected override void DrawAt(Vector3 drawLoc, bool flip = false)
        {
            if (ciwsAirIntercept || kernelFlight || !overhead)
            {
                base.DrawAt(drawLoc, flip);
                return;
            }

            float share = overheadTicks > 0 ? Mathf.Clamp01((float)FlightTicks / overheadTicks) : 1f;
            float factor = def.projectile.arcHeightFactor > 0f ? def.projectile.arcHeightFactor : VanillaMortarArcHeightFactor;
            float lengthSq = (destination - origin).MagnitudeHorizontalSquared();
            if (factor * factor > lengthSq * 0.2f * 0.2f)
            {
                factor = Mathf.Sqrt(lengthSq) * 0.2f;
            }

            float height = factor * GenMath.InverseParabola(share);
            Vector3 at = drawLoc + new Vector3(0f, 0f, 1f) * height;

            Quaternion rotation = ExactRotation;
            if (def.projectile.spinRate != 0f)
            {
                float period = 60f / def.projectile.spinRate;
                rotation = Quaternion.AngleAxis(Find.TickManager.TicksGame % period / period * 360f, Vector3.up);
            }

            if (def.projectile.useGraphicClass)
            {
                Graphic.Draw(at, Rotation, this, rotation.eulerAngles.y);
            }
            else
            {
                Graphics.DrawMesh(MeshPool.GridPlane(def.graphicData.drawSize), at, rotation, DrawMat, 0);
            }

            Comps_PostDraw();
        }

        /// <summary>The arc height factor of vanilla's mortar shells (Bullet_Shell_HighExplosive), for an overhead def without one.</summary>
        public const float VanillaMortarArcHeightFactor = 0.4f;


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
            Scribe_Values.Look(ref kernelFlight, "kernelFlight");
            Scribe_Values.Look(ref flightOrigin, "flightOrigin");
            Scribe_Values.Look(ref headingDeg, "headingDeg");
            Scribe_Values.Look(ref speedCellsPerTick, "speedCellsPerTick");
            Scribe_Values.Look(ref travelled, "travelled");
            Scribe_Values.Look(ref maxTravel, "maxTravel");
            Scribe_Values.Look(ref intendedDistance, "intendedDistance");
            Scribe_Values.Look(ref verticalAtTarget, "verticalAtTarget");
            Scribe_Values.Look(ref overhead, "overhead");
            Scribe_Values.Look(ref shotSpeed, "shotSpeed");
            Scribe_Values.Look(ref overheadTicks, "overheadTicks");
            Scribe_Values.Look(ref launchTick, "launchTick", -1);
            Scribe_Values.Look(ref flightSeed, "flightSeed");
            Scribe_Values.Look(ref fragment, "fragment");
            Scribe_Values.Look(ref canTargetSelf, "canTargetSelf", true);
            Scribe_Values.Look(ref logMisses, "logMisses", true);
            Scribe_References.Look(ref launchFaction, "launchFaction");
            Scribe_Values.Look(ref arriveInPlace, "arriveInPlace");
            Scribe_Values.Look(ref walkCellX, "walkCellX");
            Scribe_Values.Look(ref walkCellZ, "walkCellZ");
            Scribe_Values.Look(ref walkStarted, "walkStarted");
            Scribe_Values.Look(ref muzzleHeight, "muzzleHeight");
            Scribe_Values.Look(ref targetHalfHeight, "targetHalfHeight");
            Scribe_Values.Look(ref groundTarget, "groundTarget");
            Scribe_Values.Look(ref aimCell, "aimCell", IntVec3.Invalid);
            Scribe_References.Look(ref ownTurret, "ownTurret");
            Scribe_References.Look(ref ownGunner, "ownGunner");
            Scribe_Values.Look(ref hasOwnRect, "hasOwnRect");
            Scribe_Values.Look(ref ownMin, "ownMin");
            Scribe_Values.Look(ref ownMax, "ownMax");
            Scribe_Values.Look(ref guidedLastTargetPos, "guidedLastTargetPos", NoGuidedTarget);
            Scribe_Values.Look(ref exitingToWorld, "exitingToWorld");
            Scribe_Values.Look(ref worldOriginTile, "worldOriginTile", PlanetTile.Invalid);
            Scribe_TargetInfo.Look(ref worldTarget, "amcProjWorldTarget");
            Scribe_Values.Look(ref worldTargetCell, "amcProjWorldTargetCell", IntVec3.Invalid);
            Scribe_Values.Look(ref worldCircularError, "amcProjWorldCircularError");
            Scribe_Values.Look(ref ciwsAirIntercept, "amcCiwsAirIntercept", false);
            Scribe_References.Look(ref ciwsOwnerTurret, "amcCiwsOwnerTurret");
            Scribe_References.Look(ref ciwsAirTarget, "amcCiwsAirTarget");
            Scribe_Values.Look(ref ciwsCurrentPos, "amcCiwsCurrentPos");
            Scribe_Values.Look(ref ciwsLastAimPos, "amcCiwsLastAimPos");
            Scribe_Values.Look(ref ciwsJitterOffset, "amcCiwsJitterOffset");
            Scribe_Values.Look(ref ciwsDestroyChance, "amcCiwsDestroyChance");
            Scribe_Values.Look(ref ciwsOvershootLeft, "amcCiwsOvershootLeft");
            Scribe_Values.Look(ref ciwsShotSerial, "amcCiwsShotSerial");
        }

        // The flight's state for the rules, and back.
        private Flight CurrentFlight()
        {
            Flight f = Flight.Launch(flightOrigin.x, flightOrigin.z, headingDeg, speedCellsPerTick, maxTravel, verticalAtTarget,
                unchecked((uint)flightSeed), aimCell.x, aimCell.z);
            f.travelled = travelled;
            f.cellX = walkCellX;
            f.cellZ = walkCellZ;
            f.started = walkStarted;
            f.fragment = fragment;
            if (hasOwnRect)
            {
                f = f.WithOwnRect(ownMin.x, ownMin.z, ownMax.x, ownMax.z);
            }

            return f;
        }

        private void Store(Flight f)
        {
            flightOrigin = new Vector3(f.originX, 0f, f.originZ);
            travelled = f.travelled;
            walkCellX = f.cellX;
            walkCellZ = f.cellZ;
            walkStarted = f.started;
        }

        // Where an overhead shell is: on vanilla's line from origin (the muzzle) to destination (the landing point), by the
        // share of its flight ticks flown (the landing point before a launch, never NaN).
        private Vector3 OverheadPoint()
        {
            float share = overheadTicks > 0 ? Mathf.Clamp01((float)FlightTicks / overheadTicks) : 1f;
            Vector3 o = origin.Yto0();
            return o + (destination.Yto0() - o) * share;
        }

        protected Vector3 FlightPoint(float distance)
        {
            Vector3 dir = Direction(headingDeg);
            return new Vector3(flightOrigin.x + dir.x * distance, 0f, flightOrigin.z + dir.z * distance);
        }

        // A heading clockwise from north as a flat unit vector (the same arithmetic as the flight rules').
        protected static Vector3 Direction(float headingDeg)
        {
            Flight f = Flight.Launch(0f, 0f, headingDeg, 0f, 0f, 0f, 0u, 0, 0);
            return new Vector3(f.dirX, 0f, f.dirZ);
        }

        // The point a target is aimed at: a thing's drawn centre, a cell's centre.
        private static Vector3 AimPoint(LocalTargetInfo target)
        {
            if (target.HasThing)
            {
                return target.Thing.DrawPos.Yto0();
            }

            return target.IsValid ? target.Cell.ToVector3Shifted().Yto0() : Vector3.zero;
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
