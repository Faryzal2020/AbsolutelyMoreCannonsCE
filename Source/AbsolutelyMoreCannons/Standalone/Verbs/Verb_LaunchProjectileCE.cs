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

        /// <summary>The gun's ammo comp, or null when the gun has none.</summary>
        public CompAmmoUser CompAmmo => EquipmentSource?.TryGetComp<CompAmmoUser>();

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

        public override void WarmupComplete()
        {
            numShotsFired = 0;
            base.WarmupComplete();
        }

        /// <summary>
        /// One shot: takes the rounds from the magazine and launches one projectile of the loaded ammo from the
        /// caster's draw position straight at the target. The projectile may hit the target and anything in its way. The
        /// launcher is the gunner of a manned turret (the turret then counts as the weapon), else the caster, as vanilla.
        /// </summary>
        protected override bool TryCastShot()
        {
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

            var projectile = (Projectile)GenSpawn.Spawn(projectileDef, caster.Position, caster.Map);
            projectile.Launch(launcher, caster.DrawPos, currentTarget, currentTarget, ProjectileHitFlags.All, preventFriendlyFire, equipment);
            numShotsFired++;
            return true;
        }

        public override void Reset()
        {
            base.Reset();
            numShotsFired = 0;
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref numShotsFired, "numShotsFired");
        }
    }
}
