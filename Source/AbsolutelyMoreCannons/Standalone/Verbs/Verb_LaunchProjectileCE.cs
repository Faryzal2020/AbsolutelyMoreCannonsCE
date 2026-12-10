using System.Collections.Generic;
using System.Runtime.CompilerServices;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's projectile-launching verb, on vanilla's <see cref="Verb_LaunchProjectile"/>. A shot takes
    /// <see cref="AmmoPerShot"/> rounds from the gun's magazine and launches one projectile of the loaded ammo from the
    /// barrel tip along the turret top's rotation turned by the shot's deviation (<see cref="ShotAccuracy"/>: sway, mounted
    /// recoil, spread and the aim mode), once its line of fire is clear at the muzzle (<see cref="TryCastShot"/>);
    /// the verb is not <see cref="Available"/> while the magazine holds fewer rounds than a shot takes or its
    /// turret is being reloaded, which stops a turret from starting a burst and ends a burst that empties the magazine.
    /// It declares its own <c>TryCastShot</c>, <c>WarmupComplete</c>, <c>Reset</c>, <c>TryStartCastOn</c> and
    /// <c>CanHitTarget</c> so that the patches shared code applies to "the backend verb's" methods land on kernel verbs
    /// only, as they land on CE's verbs only in the CE build, rather than on vanilla's methods, which every pawn's gun runs.
    /// </summary>
    public class Verb_LaunchProjectileCE : Verb_LaunchProjectile
    {
        /// <summary>Shots fired so far in the current burst (0 before the first shot).</summary>
        protected int numShotsFired;

        /// <summary>
        /// Counts the gun's shots for its barrels: <see cref="IncrementBarrelCount"/> adds one per shot. Shared code reads
        /// it by name (the shared postfix on <c>IncrementBarrelCount</c> picks the firing barrel of a multi-barrel turret
        /// from it). Not saved, as with Combat Extended.
        /// </summary>
        protected int multiBarrelIndex;

        /// <summary>
        /// True while the verb aims an aimed burst: its turret's warm-up holds the aiming time, and the burst is fired when
        /// that runs out (<see cref="WarmupComplete"/>). Saved. Read by name by test tools.
        /// </summary>
        protected bool isAiming;

        // The target the aim is for (saved): the warm-up ending on another target starts a new aim.
        private LocalTargetInfo aimTarget = LocalTargetInfo.Invalid;

        // True once the verb has fired since it was last reset, the bearing (degrees) of its last shot, and the shots it
        // tried in its last burst (fired or not: a burst cut short after its first shot still tried a second): a gun that
        // has fired aims for less time in about the same direction (AimDelay.Repeated). Saved.
        private bool hasFired;
        private float lastShotBearing;
        private int shotsTriedThisBurst;
        private int fullAutoShots;
        private int fullAutoLastShotTick = -10000;
        private int aimStartedTick;
        private int aimAppliedTicks;
        private LocalTargetInfo lastAimTarget = LocalTargetInfo.Invalid;
        private int lastAimTick = -10000;
        private int lastAimTicksLeft;

        // The burst's recoil state (ShotAccuracy): not saved, as Combat Extended keeps its own in memory only.
        private ShotAccuracy.BurstRecoil burstRecoil;

        /// <summary>The burst's recoil state, read and written by <see cref="ShotAccuracy"/>.</summary>
        internal ref ShotAccuracy.BurstRecoil BurstRecoilState => ref burstRecoil;

        /// <summary>The gun's ammo comp, or null when the gun has none.</summary>
        public CompAmmoUser CompAmmo => EquipmentSource?.TryGetComp<CompAmmoUser>();

        /// <summary>True while the verb aims an aimed burst (see <see cref="isAiming"/>).</summary>
        internal bool IsAiming => isAiming;

        /// <summary>The target of the shot being fired and of the rest of the burst (vanilla's <c>currentTarget</c>).</summary>
        internal LocalTargetInfo ShotTarget
        {
            get => currentTarget;
            set => currentTarget = value;
        }

        /// <summary>Shots left in the current burst (vanilla's <c>burstShotsLeft</c>).</summary>
        internal int BurstShotsLeft
        {
            get => burstShotsLeft;
            set => burstShotsLeft = value;
        }

        /// <summary>Shots fired so far in the current burst (0 before its first shot).</summary>
        internal int ShotsFiredThisBurst => numShotsFired;

        /// <summary>Consecutive full-auto shots since the trigger was last off long enough to settle.</summary>
        internal int FullAutoShots => fullAutoShots;

        /// <summary>
        /// Full auto's spread multiplier for the next shot: 1 + perShot x consecutive shots, capped at max, with the
        /// count reset when the trigger has been off for <paramref name="settleTicks"/> or more.
        /// </summary>
        internal float FullAutoSpreadMultiplier(int settleTicks, float perShot, float max)
        {
            int now = Find.TickManager?.TicksGame ?? 0;
            if (now - fullAutoLastShotTick > Mathf.Max(0, settleTicks))
            {
                fullAutoShots = 0;
            }

            return FireModeRules.FullAutoSpreadMultiplier(fullAutoShots, perShot, max);
        }

        /// <summary>Counts a full-auto shot (called after it was fired).</summary>
        internal void CountFullAutoShot()
        {
            fullAutoShots++;
            fullAutoLastShotTick = Find.TickManager?.TicksGame ?? 0;
        }

        /// <summary>Drops full auto's consecutive-shot count (a mode change or a reset).</summary>
        internal void ResetFullAuto()
        {
            fullAutoShots = 0;
            fullAutoLastShotTick = -10000;
        }

        /// <summary>The kernel turret that fires this verb, or null (a gun not mounted on one).</summary>
        internal Building_TurretGunCE Turret => caster as Building_TurretGunCE;

        /// <summary>Rounds one shot takes from the magazine: the verb's <c>ammoConsumedPerShotCount</c>, at least 1.</summary>
        public int AmmoPerShot => Mathf.Max(1, (verbProps as VerbPropertiesCE)?.ammoConsumedPerShotCount ?? 1);

        /// <summary>
        /// The projectile a shot launches: the one the loaded ammo fires, or the verb's default projectile when the gun
        /// takes no ammunition. Null when the gun takes ammunition but its ammo set names no projectile for the loaded
        /// ammo: the verb is then not <see cref="Available"/> (vanilla's check) and no shot is fired or round consumed;
        /// the broken def is logged once per gun def.
        /// </summary>
        public override ThingDef Projectile
        {
            get
            {
                CompAmmoUser ammo = CompAmmo;
                if (ammo == null || !ammo.UseAmmo)
                {
                    return verbProps.defaultProjectile;
                }

                ThingDef fromAmmo = ammo.CurAmmoProjectile;
                if (fromAmmo == null)
                {
                    ThingDef gun = EquipmentSource?.def;
                    Log.ErrorOnce($"[AMC] {gun?.defName ?? "a gun"}: ammo set {ammo.CurAmmoSet?.defName} has no projectile for the loaded ammo {ammo.CurrentAmmo?.defName ?? "(none)"}; the gun will not fire.",
                        ("AMC.NoAmmoProjectile." + (gun?.defName ?? "")).GetHashCode());
                }

                return fromAmmo;
            }
        }

        /// <summary>
        /// Launch speed of a shot (the XML's unit): the speed of the projectile the loaded ammo fires (0 when there is
        /// none); the indirect verb's is its charge's (<see cref="Verb_ShootMortarCE"/>), as Combat Extended's is. Shared
        /// code reads it by name, as from Combat Extended's verb: the high-RPM postfix spaces the extra shots of a tick by
        /// 60 x speed / RPM (without it the postfix falls back to 100).
        /// </summary>
        protected virtual float ShotSpeed => Projectile?.projectile?.speed ?? 0f;

        // An overhead burst's range estimate: the uniform draw u (IndirectRules.EstimatedDistance), drawn at its first
        // shot and kept for the rest of it, as Combat Extended draws its estimate once per burst; drawn again every shot
        // for a turret that tracks mid-burst (TurretTrackingUtility.CanTrackMidBurst: its def's TurretTrackingExtension,
        // or an FCS item with trackingAbility), as AMC's ShiftTarget prefix does with CE. burstRangeError is the error the
        // last shot was launched with (cells, + long; read by test tools). Saved.
        private float burstRangeU = 0.5f;
        private float burstRangeError;

        /// <summary>True when the magazine holds the rounds of one shot (always, for a gun that takes no ammunition).</summary>
        public bool HasAmmoForShot
        {
            get
            {
                CompAmmoUser ammo = CompAmmo;
                return ammo == null || !ammo.UseAmmo || ammo.CurMagCount >= AmmoPerShot;
            }
        }

        /// <summary>
        /// Vanilla's check, a loaded magazine, and a turret that is not being reloaded. A turret asks before it looks for
        /// a target (an empty or reloading turret starts no warm-up or burst) and the verb asks before every shot of a
        /// burst (the burst ends when the magazine runs dry).
        /// </summary>
        public override bool Available()
        {
            return base.Available() && HasAmmoForShot && !(caster is Building_TurretGunCE turret && turret.isReloading);
        }

        public override bool TryStartCastOn(LocalTargetInfo castTarg, LocalTargetInfo destTarg, bool surpriseAttack = false,
            bool canHitNonTargetPawns = true, bool preventFriendlyFire = false, bool nonInterruptingSelfCast = false)
        {
            return base.TryStartCastOn(castTarg, destTarg, surpriseAttack, canHitNonTargetPawns, preventFriendlyFire, nonInterruptingSelfCast);
        }

        public override bool CanHitTarget(LocalTargetInfo targ)
        {
            return base.CanHitTarget(targ);
        }

        /// <summary>
        /// The end of the turret's warm-up. In aim mode Aimed Shot the burst is not fired yet: the aiming time is added to
        /// the turret's warm-up (<see cref="TryBeginAiming"/>) and the burst fires when the warm-up ends again on the
        /// same target. So the aiming time is taken once per burst. Otherwise the burst starts now.
        /// </summary>
        public override void WarmupComplete()
        {
            bool aimed = isAiming && currentTarget == aimTarget;
            isAiming = false;
            aimTarget = LocalTargetInfo.Invalid;
            if (!aimed && TryBeginAiming())
            {
                return;
            }

            numShotsFired = 0;
            shotsTriedThisBurst = 0;
            base.WarmupComplete();
        }

        /// <summary>
        /// Starts aiming when the caster is a kernel turret whose gun is in Aimed Shot and has a target: the turret's
        /// warm-up grows by the aiming time for the distance from the turret's cell to the target's
        /// (<see cref="AimDelay.Ticks"/>), shortened for a gun that has fired before by how little it turns from its last
        /// shot and how little recoil it took since (<see cref="AimDelay.Repeated(int, float, int, float)"/>, with the
        /// shots its last burst tried and the up/down recoil of <see cref="ShotAccuracy.BurstRecoil.verticalSinceAim"/>).
        /// As with Combat Extended. Called at every burst start (from <see cref="WarmupComplete"/>, but for the fire of an
        /// aimed burst, which follows its own aim start with no shot between), which clears the recoil term whatever the
        /// aim mode.
        /// </summary>
        private bool TryBeginAiming()
        {
            // Every burst start reckons the recoil term and clears it, aimed or not, as Combat Extended's does
            // (docs/TODO.md 66): what an aim adds is the recoil since the last burst start.
            float recoilSinceReckoning = burstRecoil.verticalSinceAim;
            burstRecoil.verticalSinceAim = 0f;
            if (!(caster is Building_TurretGunCE turret) || !currentTarget.IsValid
                || turret.CompFireModes?.CurrentAimMode != AimMode.AimedShot)
            {
                return false;
            }

            int ticks = AimDelay.Ticks((currentTarget.Cell - caster.Position).LengthHorizontal);
            if (hasFired)
            {
                // The up/down recoil the gun took since the last burst start adds to the turn, as with Combat Extended.
                ticks = AimDelay.Repeated(ticks, Mathf.DeltaAngle(lastShotBearing, BearingTo(currentTarget)), shotsTriedThisBurst, recoilSinceReckoning);
            }

            // A target the turret aimed at recently and that ducked out of sight resumes with the aim it had left (within
            // 300 ticks), instead of starting the whole aim again (the plan's Item 3).
            int now = Find.TickManager?.TicksGame ?? 0;
            if (currentTarget == lastAimTarget && now - lastAimTick <= 300 && lastAimTicksLeft > 0)
            {
                ticks = Mathf.Min(ticks, lastAimTicksLeft);
            }

            if (ticks <= 0)
            {
                return false;
            }

            turret.burstWarmupTicksLeft = Mathf.Max(0, turret.burstWarmupTicksLeft) + ticks;
            isAiming = true;
            aimTarget = currentTarget;
            aimStartedTick = now;
            aimAppliedTicks = ticks;
            return true;
        }

        /// <summary>Drops the aim (its turret's warm-up was ended: the target was lost, fire was held, the turret stopped).</summary>
        internal void CancelAiming()
        {
            if (isAiming && aimTarget.IsValid)
            {
                int now = Find.TickManager?.TicksGame ?? 0;
                lastAimTarget = aimTarget;
                lastAimTick = now;
                lastAimTicksLeft = Mathf.Max(0, aimAppliedTicks - (now - aimStartedTick));
            }

            isAiming = false;
            aimTarget = LocalTargetInfo.Invalid;
        }

        // Bearing (degrees, as the turret top's rotation) from the caster's centre to the target.
        private float BearingTo(LocalTargetInfo target)
        {
            return (target.CenterVector3 - caster.TrueCenter()).AngleFlat();
        }

        // Bearing of the aim from the caster's draw position, the heading Combat Extended throws a casing along: the
        // direction to the shot's target, not the turret top's current traverse (AimAngle in Verb_ShootCE). A casing
        // therefore follows where the turret is aiming even while the top is still catching up.
        private float CasingAimBearing(LocalTargetInfo target)
        {
            Vector3 flat = (target.CenterVector3 - caster.DrawPos).Yto0();
            return flat.sqrMagnitude > 0.001f ? flat.AngleFlat() : 0f;
        }

        /// <summary>
        /// The next shot's barrel: counts the shot (<see cref="multiBarrelIndex"/>) and returns where it leaves relative
        /// to the caster's centre, in map x and z. Zero by itself; AMC's shared postfix adds the barrel tip
        /// (<c>projectileSpawnOffset</c> along the barrel) and, for a multi-barrel turret, the firing barrel's side
        /// (<c>barrelSpacing</c>), both turned with the turret top's rotation. Called once per shot by
        /// <see cref="TryCastShot"/>. Never inlined, so the postfix always runs.
        /// </summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        protected Vector2 IncrementBarrelCount()
        {
            multiBarrelIndex++;
            return Vector2.zero;
        }

        /// <summary>
        /// Draws smooth O(1) targeting rings (minimum range, maximum range, and a pure circular explosion outline around
        /// <paramref name="target"/> without vanilla's per-frame tile raycasting / edge-mesh rebuilds).
        /// </summary>
        public override void DrawHighlight(LocalTargetInfo target)
        {
            if (caster == null || !caster.Spawned || Find.CurrentMap == null)
            {
                return;
            }

            if (verbProps.minRange > 0f && verbProps.minRange < 1000f)
            {
                GenDraw.DrawCircleOutline(caster.DrawPos, verbProps.minRange, SimpleColor.White);
            }

            float maxRange = EffectiveRange;
            if (maxRange > 0f && maxRange < Find.CurrentMap.Size.x * 1.5f)
            {
                if (maxRange > GenRadial.MaxRadialPatternRadius)
                {
                    GenDraw.DrawCircleOutline(caster.DrawPos, maxRange, SimpleColor.White);
                }
                else
                {
                    GenDraw.DrawRadiusRing(caster.Position, maxRange);
                }
            }

            if (target.IsValid)
            {
                GenDraw.DrawTargetHighlight(target);
                ThingDef projDef = Projectile;
                float explosionRadius = projDef?.projectile?.explosionRadius ?? 0f;
                CompProperties_ExplosiveCE expProps = projDef?.GetCompProperties<CompProperties_ExplosiveCE>();
                if (expProps != null && expProps.explosiveRadius > explosionRadius)
                {
                    explosionRadius = expProps.explosiveRadius;
                }

                if (explosionRadius > 0.2f)
                {
                    Vector3 targetCenter = target.HasThing ? target.Thing.DrawPos : target.Cell.ToVector3Shifted();
                    GenDraw.DrawCircleOutline(targetCenter, explosionRadius);
                }
            }
        }

        /// <summary>Pre-ammo validation hook for specialized shots (such as cross-map world shelling).</summary>
        protected virtual bool TryValidateBeforeShot() => true;

        /// <summary>Specialized launch hook (such as cross-map world shelling) before default kernel/overhead flight.</summary>
        protected virtual bool TryLaunchSpecialShot(ProjectileCE projectile, Thing spawned, ThingDef projectileDef,
            Thing launcher, Thing equipment, Vector3 origin, out float launchedSpeed)
        {
            launchedSpeed = 0f;
            return false;
        }

        /// <summary>
        /// One shot. AMC's feature steps run first (<see cref="ShotHooks.BeforeShot"/>, which may refuse the shot before
        /// any round is taken). Then the barrel tip is found (the caster's draw position moved by
        /// <see cref="IncrementBarrelCount"/>) and, for a shot that does not fly overhead, the line of fire is judged
        /// from it (<see cref="MuzzleBlocked"/>: a wall in the tip's cell or within 5 cells beyond it refuses the shot,
        /// as with Combat Extended); a refused shot ends the burst, as <c>stopBurstWithoutLos</c> does, and costs no
        /// round. Then the rounds are taken from the magazine and one projectile of the loaded ammo is launched from the
        /// tip along the turret top's rotation (<see cref="ShotHeading"/>) turned by the shot's sideways deviation, and
        /// passing the target's distance as high above or below the target's centre as its aim point's offset
        /// (<see cref="ShotAccuracy.AimOffset"/>, the round's <c>aimHeightOffset</c> included) plus distance × tan(its up/down deviation) say
        /// (<see cref="ShotAccuracy.For"/>, <see cref="AccuracyModel.VerticalAtTarget"/>; the kernel's own flight,
        /// <see cref="ProjectileCE.LaunchKernel"/>), aimed at the target. An extra shot that AMC's shared code fires in
        /// the same tick above 3600 RPM is then moved along by the pending sub-tick distance, through the shared postfix
        /// of the 8-argument <see cref="ProjectileCE.Launch(Thing, Vector2, float, float, float, float, Thing, float)"/>,
        /// called here once (the kernel does not launch through that overload). A shot whose barrel tip lies off the
        /// map is spent and removed at once, as with Combat Extended. The launcher is the gunner of a manned turret (the
        /// turret then counts as the weapon), else the caster, as vanilla. A fired shot throws its casing
        /// (<see cref="Casings.Throw"/>, along the aim bearing, as Combat Extended's <c>AimAngle</c>; a world shot along
        /// the projectile's heading). AMC's after-shot steps run after a shot that was
        /// fired (<see cref="ShotHooks.AfterShot"/>).
        /// </summary>
        protected override bool TryCastShot()
        {
            shotsTriedThisBurst++;
            if (!ShotHooks.BeforeShot(this))
            {
                return false;
            }

            if (!TryValidateBeforeShot())
            {
                return false;
            }

            bool isWorldShot = caster is Building_TurretGunCE wt && wt.HasWorldTarget;
            if (!isWorldShot && currentTarget.HasThing && currentTarget.Thing.Map != caster.Map)
            {
                return false;
            }

            ThingDef projectileDef = Projectile;
            if (projectileDef == null)
            {
                return false;
            }

            if (verbProps.stopBurstWithoutLos && !TryFindShootLineFromTo(caster.Position, currentTarget, out _))
            {
                return false;
            }

            Vector3 origin = caster.DrawPos;
            Vector2 muzzle = IncrementBarrelCount();
            origin.x += muzzle.x;
            origin.z += muzzle.y;
            bool overhead = projectileDef.projectile.flyOverhead;
            LocalTargetInfo muzzleTarget = currentTarget;
            if (!isWorldShot && !overhead && verbProps.requireLineOfSight)
            {
                muzzleTarget = VisibleMuzzleTarget(origin);
                if (MuzzleBlocked(origin, muzzleTarget))
                {
                    // Refused before any round is taken: the barrel count goes back with it.
                    (caster as Building_TurretGunCE)?.NoteMuzzleBlocked(currentTarget.Thing);
                    multiBarrelIndex--;
                    return false;
                }
            }

            CompAmmoUser ammo = CompAmmo;
            if (ammo != null && !ammo.TryReduceAmmoCount(AmmoPerShot))
            {
                multiBarrelIndex--;
                return false;
            }

            lastShotTick = Find.TickManager.TicksGame;
            Thing launcher = caster;
            Thing equipment = EquipmentSource;
            Pawn gunner = caster.TryGetComp<CompMannable>()?.ManningPawn;
            if (gunner != null)
            {
                launcher = gunner;
                equipment = caster;
            }

            Vector3 aim = muzzleTarget.HasThing ? muzzleTarget.Thing.DrawPos : muzzleTarget.Cell.ToVector3Shifted();
            float distance = (aim - origin).Yto0().magnitude;
            Thing spawned = GenSpawn.Spawn(projectileDef, caster.Position, caster.Map);
            var projectile = spawned as ProjectileCE;
            float speed = projectileDef.projectile.speed;
            if (TryLaunchSpecialShot(projectile, spawned, projectileDef, launcher, equipment, origin, out float specialSpeed))
            {
                speed = specialSpeed;
            }
            else if (projectile != null && overhead)
            {
                speed = LaunchOverheadShot(projectile, projectileDef, launcher, equipment, origin, aim, distance);
            }
            else if (projectile != null)
            {
                ShotDeviation deviation = ShotAccuracy.For(this, numShotsFired);
                float vertical = AccuracyModel.VerticalAtTarget(distance, deviation.verticalDeg, ShotAccuracy.AimOffset(muzzleTarget, projectileDef, caster.Map));
                projectile.LaunchKernel(launcher, origin, ShotHeading(origin, aim) + deviation.lateralDeg, CombatMath.CellsPerTick(projectileDef.projectile.speed),
                    muzzleTarget, distance, vertical, -1f, equipment, preventFriendlyFire);
            }
            else
            {
                // A projectile def of a vanilla class (no AMC def has one): vanilla's flight at the target.
                ((Projectile)spawned).Launch(launcher, origin, muzzleTarget, muzzleTarget, ProjectileHitFlags.All, preventFriendlyFire, equipment);
            }

            if (spawned.Destroyed)
            {
                // Fallback non-ProjectileCE world shell was already spawned as TravelingShell and vanished.
            }
            else if (!origin.InBounds(caster.Map))
            {
                // The barrel tip lies beyond the map's edge: the shot is spent and leaves the map at once, as with
                // Combat Extended, whose shot flies on along the aim from a tip already off the map and is destroyed on
                // its first tick. Removed here while it still stands on the turret's cell: no flight, no impact.
                spawned.Destroy(DestroyMode.Vanish);
            }
            else if (projectile != null)
            {
                HarmonyPatches.Postfix_ProjectileCE_Launch_V2(projectile, launcher, new Vector2(origin.x, origin.z),
                    projectile.shotAngle, projectile.shotRotation, 0f, speed, equipment, distance);
            }

            float casingHeading = isWorldShot && projectile != null
                ? projectile.HeadingDeg
                : CasingAimBearing(currentTarget);
            try
            {
                Casings.Throw(this, projectileDef, casingHeading);
            }
            catch (System.Exception ex)
            {
                ShotHooks.StepFailed("casings, after the shot", ex, CasingsStepKey);
            }

            numShotsFired++;
            hasFired = true;
            lastShotBearing = isWorldShot ? casingHeading : BearingTo(muzzleTarget);
            if (gunner != null && !HasAmmoForShot)
            {
                // A manned gun whose magazine cannot fire another shot starts afresh, as with Combat Extended: its next
                // aim takes the whole time.
                hasFired = false;
            }

            ShotHooks.AfterShot(this);
            return true;
        }

        /// <summary>
        /// An overhead shot (phase 5 Task 15; R-CE 11, as Combat Extended with AMC plays it): launched at
        /// <see cref="ShotSpeed"/> (the charge; a shell with no speed at all, the one whose 45-degree arc reaches), it comes
        /// down where its arc for the estimated distance, its elevation moved by the shot's up/down deviation, meets the
        /// ground (<see cref="IndirectRules.LandingDistance"/>), along the turret top's rotation turned by the shot's sideways
        /// deviation (<see cref="ShotAccuracy"/>, Task 10's). The estimate is the muzzle's distance to the aim point plus the
        /// burst's range error (<see cref="IndirectRules.DistShift"/> of the distance from the caster's cell to the target's,
        /// with the verb's <c>range</c>, the shot's aiming accuracy and the gun's sights, as Combat Extended's report: drawn
        /// at the burst's first shot and kept for the rest of it, or drawn every shot for a turret that tracks mid-burst,
        /// <see cref="TurretTrackingUtility.CanTrackMidBurst"/>, as AMC does with CE). Light, weather, <c>circularError</c> and
        /// <c>indirectFirePenalty</c> move nothing (<see cref="IndirectRules"/>). Returns the launch speed.
        /// </summary>
        private float LaunchOverheadShot(ProjectileCE projectile, ThingDef projectileDef, Thing launcher, Thing equipment, Vector3 origin, Vector3 aim, float distance)
        {
            float gravity = ProjectileCE.GravityFactorOf(projectileDef);
            float speed = ShotSpeed;
            if (!(speed > 0f))
            {
                speed = IndirectRules.SpeedToReach(distance, gravity);
            }

            AccuracyInputs inputs = ShotAccuracy.Inputs(this, numShotsFired);
            (float x, float y) = CombatMath.PointInUnitDisc(Rand.Value, Rand.Value);
            ShotDeviation deviation = AccuracyModel.Combine(inputs, x, y);
            if (numShotsFired == 0 || TurretTrackingUtility.CanTrackMidBurst(caster))
            {
                burstRangeU = Rand.Value;
            }

            float shotDist = (currentTarget.Cell - caster.Position).LengthHorizontal;
            float shift = IndirectRules.DistShift(shotDist, verbProps.range, inputs.aiming, inputs.sightsEfficiency);
            float estimated = IndirectRules.EstimatedDistance(distance, shift, burstRangeU);
            burstRangeError = estimated - distance;
            float landing = IndirectRules.LandingDistance(speed, estimated, deviation.verticalDeg, gravity);
            float heading = ShotHeading(origin, aim) + deviation.lateralDeg;
            Vector3 to = origin.Yto0() + new Vector3(Mathf.Sin(heading * Mathf.Deg2Rad), 0f, Mathf.Cos(heading * Mathf.Deg2Rad)) * landing;
            projectile.LaunchOverhead(launcher, origin, to, speed, currentTarget, equipment, preventFriendlyFire);
            return speed;
        }

        /// <summary>
        /// The heading a shot leaves the barrel tip on, in degrees clockwise from north: the rotation of the turret's
        /// top (Combat Extended's shot leaves along the barrel too: docs/TODO.md 51), or, for a caster without a top, the
        /// bearing from the tip to the aim point. The shot's deviation is added by <see cref="TryCastShot"/>.
        /// </summary>
        protected virtual float ShotHeading(Vector3 tip, Vector3 aim)
        {
            if (caster is Building_TurretGunCE turret && turret.top != null)
            {
                return turret.NonSnapTurretRot;
            }

            Vector3 flat = (aim - tip).Yto0();
            return flat.sqrMagnitude > 0f ? flat.AngleFlat() : 0f;
        }

        // The ErrorOnce key of a casing that threw (ShotHooks.StepFailed).
        private const int CasingsStepKey = 6620407;

        /// <summary>Cells beyond the barrel tip over which a wall refuses the shot (the line of fire judged from the muzzle).</summary>
        public const float MuzzleCheckCells = 5f;

        /// <summary>
        /// True when a wall stands on the line of sight from the barrel tip's cell to the target's cell within
        /// <see cref="MuzzleCheckCells"/> of the tip, the tip's own cell included (vanilla's
        /// <c>GenSight.LineOfSight(..., skipFirstCell: false)</c> rule of what blocks sight: a full-fill thing that is
        /// not an open door). The caster's own cells, the target's cells and cells off the map are not judged.
        /// </summary>
        public bool MuzzleBlocked(Vector3 tip) => MuzzleBlocked(tip, currentTarget);

        /// <summary>
        /// True when a wall stands on the line of sight from the barrel tip's cell to <paramref name="target"/>'s cell
        /// within <see cref="MuzzleCheckCells"/> of the tip, the tip's own cell included (vanilla's
        /// <c>GenSight.LineOfSight(..., skipFirstCell: false)</c> rule of what blocks sight: a full-fill thing that is
        /// not an open door). The caster's own cells, the target's cells and cells off the map are not judged.
        /// </summary>
        public bool MuzzleBlocked(Vector3 tip, LocalTargetInfo target)
        {
            Map map = caster.Map;
            IntVec3 tipCell = tip.ToIntVec3();
            IntVec3 targetCell = target.Cell;
            CellRect own = caster.OccupiedRect();
            CellRect targetRect = target.HasThing ? target.Thing.OccupiedRect() : CellRect.SingleCell(targetCell);
            float limitSq = MuzzleCheckCells * MuzzleCheckCells;
            foreach (IntVec3 c in GenSight.PointsOnLineOfSight(tipCell, targetCell))
            {
                if ((c - tipCell).LengthHorizontalSquared > limitSq)
                {
                    break;
                }

                if (c == targetCell || targetRect.Contains(c) || own.Contains(c) || !c.InBounds(map))
                {
                    continue;
                }

                if (!c.CanBeSeenOverFast(map))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>
        /// A pawn leaning out from cover has a blocked centre but one or more shootable cells beside it. When the line to
        /// the pawn's own cell is blocked, this returns the first of those cells whose line from the muzzle is clear, so
        /// the shot is aimed at the part of him that can be seen (the plan's Item 2); otherwise it returns the target.
        /// </summary>
        private LocalTargetInfo VisibleMuzzleTarget(Vector3 tip)
        {
            if (!currentTarget.HasThing || !MuzzleBlocked(tip, currentTarget))
            {
                return currentTarget;
            }

            var cells = new List<IntVec3>();
            ShootLeanUtility.CalcShootableCellsOf(cells, currentTarget.Thing, tip.ToIntVec3());
            for (int i = 0; i < cells.Count; i++)
            {
                var cell = new LocalTargetInfo(cells[i]);
                if (!MuzzleBlocked(tip, cell))
                {
                    return cell;
                }
            }

            return currentTarget;
        }

        public override void Reset()
        {
            base.Reset();
            numShotsFired = 0;
            hasFired = false;
            burstRecoil.verticalSinceAim = 0f;
            ResetFullAuto();
            CancelAiming();
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref numShotsFired, "numShotsFired");
            Scribe_Values.Look(ref isAiming, "isAiming");
            Scribe_TargetInfo.Look(ref aimTarget, "aimTarget");
            Scribe_Values.Look(ref hasFired, "hasFired");
            Scribe_Values.Look(ref lastShotBearing, "lastShotBearing");
            Scribe_Values.Look(ref shotsTriedThisBurst, "shotsTriedThisBurst");
            Scribe_Values.Look(ref burstRangeError, "burstRangeError");
            Scribe_Values.Look(ref burstRangeU, "burstRangeU", 0.5f);
        }
    }
}
