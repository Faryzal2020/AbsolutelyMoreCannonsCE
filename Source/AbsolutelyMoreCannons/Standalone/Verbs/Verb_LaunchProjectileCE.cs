using System.Runtime.CompilerServices;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's projectile-launching verb, on vanilla's <see cref="Verb_LaunchProjectile"/>. A shot takes
    /// <see cref="AmmoPerShot"/> rounds from the gun's magazine and launches one projectile of the loaded ammo straight at
    /// the target; the verb is not <see cref="Available"/> while the magazine holds fewer rounds than a shot takes or its
    /// turret is being reloaded, which stops a turret from starting a burst and ends a burst that empties the magazine. The spread model comes in a later
    /// phase. It declares its own <c>TryCastShot</c>, <c>WarmupComplete</c>, <c>Reset</c>, <c>TryStartCastOn</c> and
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
        /// Launch speed of a shot: the speed of the projectile the loaded ammo fires (0 when there is none). Shared code
        /// reads it by name, as from Combat Extended's verb: the high-RPM postfix spaces the extra shots of a tick by
        /// 60 x speed / RPM (without it the postfix falls back to 100).
        /// </summary>
        protected float ShotSpeed => Projectile?.projectile?.speed ?? 0f;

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
        /// shot (<see cref="AimDelay.Repeated"/>, with the shots its last burst tried). As with Combat Extended.
        /// </summary>
        private bool TryBeginAiming()
        {
            if (!(caster is Building_TurretGunCE turret) || !currentTarget.IsValid
                || turret.CompFireModes?.CurrentAimMode != AimMode.AimedShot)
            {
                return false;
            }

            int ticks = AimDelay.Ticks((currentTarget.Cell - caster.Position).LengthHorizontal);
            if (hasFired)
            {
                ticks = AimDelay.Repeated(ticks, Mathf.DeltaAngle(lastShotBearing, BearingTo(currentTarget)), shotsTriedThisBurst);
            }

            if (ticks <= 0)
            {
                return false;
            }

            turret.burstWarmupTicksLeft = Mathf.Max(0, turret.burstWarmupTicksLeft) + ticks;
            isAiming = true;
            aimTarget = currentTarget;
            return true;
        }

        /// <summary>Drops the aim (its turret's warm-up was ended: the target was lost, fire was held, the turret stopped).</summary>
        internal void CancelAiming()
        {
            isAiming = false;
            aimTarget = LocalTargetInfo.Invalid;
        }

        // Bearing (degrees, as the turret top's rotation) from the caster's centre to the target.
        private float BearingTo(LocalTargetInfo target)
        {
            return (target.CenterVector3 - caster.TrueCenter()).AngleFlat();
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
        /// One shot: takes the rounds from the magazine and launches one projectile of the loaded ammo straight at the
        /// target, from the caster's draw position moved by <see cref="IncrementBarrelCount"/> (the barrel tip). An
        /// extra shot that AMC's shared code fires in the same tick above 3600 RPM is then moved forward along its
        /// heading by the pending sub-tick distance, through the shared postfix of the 8-argument
        /// <see cref="ProjectileCE.Launch(Thing, Vector2, float, float, float, float, Thing, float)"/> (the kernel
        /// launches through vanilla's <c>Launch</c>, which keeps a thing target as the thing). A shot whose barrel tip
        /// lies off the map is spent and removed at once, as with Combat Extended. The projectile may hit the
        /// target and anything in its way. The launcher is the gunner of a manned turret (the turret then counts as the
        /// weapon), else the caster, as vanilla. AMC's feature steps run first (<see cref="ShotHooks.BeforeShot"/>, which
        /// may refuse the shot before any round is taken) and after a shot that was fired (<see cref="ShotHooks.AfterShot"/>).
        /// </summary>
        protected override bool TryCastShot()
        {
            shotsTriedThisBurst++;
            if (!ShotHooks.BeforeShot(this))
            {
                return false;
            }

            if (currentTarget.HasThing && currentTarget.Thing.Map != caster.Map)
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

            CompAmmoUser ammo = CompAmmo;
            if (ammo != null && !ammo.TryReduceAmmoCount(AmmoPerShot))
            {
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

            Vector3 origin = caster.DrawPos;
            Vector2 muzzle = IncrementBarrelCount();
            origin.x += muzzle.x;
            origin.z += muzzle.y;
            var projectile = (Projectile)GenSpawn.Spawn(projectileDef, caster.Position, caster.Map);
            projectile.Launch(launcher, origin, currentTarget, currentTarget, ProjectileHitFlags.All, preventFriendlyFire, equipment);
            if (!origin.InBounds(caster.Map))
            {
                // The barrel tip lies beyond the map's edge: the shot is spent and leaves the map at once, as with
                // Combat Extended, whose shot flies on along the aim from a tip already off the map and is destroyed on
                // its first tick. Removed here while it still stands on the turret's cell: no flight, no impact.
                projectile.Destroy(DestroyMode.Vanish);
            }
            else if (projectile is ProjectileCE kernelProjectile)
            {
                HarmonyPatches.Postfix_ProjectileCE_Launch_V2(kernelProjectile, launcher, new Vector2(origin.x, origin.z),
                    kernelProjectile.shotAngle, kernelProjectile.shotRotation, 0f, projectileDef.projectile.speed, equipment,
                    (currentTarget.CenterVector3 - origin).Yto0().magnitude);
            }

            numShotsFired++;
            hasFired = true;
            lastShotBearing = BearingTo(currentTarget);
            if (gunner != null && !HasAmmoForShot)
            {
                // A manned gun whose magazine cannot fire another shot starts afresh, as with Combat Extended: its next
                // aim takes the whole time.
                hasFired = false;
            }

            ShotHooks.AfterShot(this);
            return true;
        }

        public override void Reset()
        {
            base.Reset();
            numShotsFired = 0;
            hasFired = false;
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
        }
    }
}
