using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's indirect-fire verb (mortars, howitzers; phase 5 Task 15, phase 6 cross-map shelling). It fires as
    /// <see cref="Verb_ShootCE"/> does, and its overhead shells fly the kernel's overhead flight
    /// (<see cref="Verb_LaunchProjectileCE.TryCastShot"/>) or exit the map toward a world target when
    /// <see cref="Building_TurretGunCE.HasWorldTarget"/> is active.
    /// </summary>
    public class Verb_ShootMortarCE : Verb_ShootCE
    {
        private CompCharges charges;
        private Thing chargesOf;

        /// <summary>The gun's charges, or null when it has none (looked up once per gun).</summary>
        public CompCharges CompCharges
        {
            get
            {
                Thing gun = EquipmentSource;
                if (gun != chargesOf)
                {
                    charges = gun?.TryGetComp<CompCharges>();
                    chargesOf = gun;
                }

                return charges;
            }
        }

        /// <summary>
        /// The launch speed: the charge for the distance from the caster's cell to the target's (as Combat Extended reckons
        /// it); the shell's own speed for a gun without charges (docs/TODO.md 76).
        /// </summary>
        protected override float ShotSpeed
        {
            get
            {
                CompCharges charges = CompCharges;
                if (charges != null && caster != null)
                {
                    (int index, float speed) = charges.Pick((currentTarget.Cell - caster.Position).LengthHorizontal, ProjectileCE.GravityFactorOf(Projectile));
                    if (index >= 0)
                    {
                        return speed;
                    }
                }

                return base.ShotSpeed;
            }
        }

        /// <summary>
        /// The verb's range, capped by the largest charge's 45-degree range for the loaded ammo
        /// (<see cref="CompCharges.MaxRangeFor"/>: worked out once per loaded ammo, as vanilla reads this twice for every
        /// target candidate and every frame for a selected turret).
        /// </summary>
        public override float EffectiveRange
        {
            get
            {
                float range = base.EffectiveRange;
                CompCharges c = CompCharges;
                if (c == null)
                {
                    return range;
                }

                CompAmmoUser ammo = CompAmmo;
                float reach = c.MaxRangeFor(ammo != null && ammo.UseAmmo ? ammo.CurrentAmmo : null, this);
                return reach > 0f && reach < range ? reach : range;
            }
        }

        public override bool CanHitTarget(LocalTargetInfo targ)
        {
            if (caster is Building_TurretGunCE turret && turret.HasWorldTarget)
            {
                return turret.Spawned && turret.Map != null && !turret.Position.Roofed(turret.Map);
            }

            return base.CanHitTarget(targ);
        }

        protected override bool TryValidateBeforeShot()
        {
            if (!(caster is Building_TurretGunCE turret) || !turret.HasWorldTarget)
            {
                return true;
            }

            if (!turret.ValidateWorldTarget())
            {
                return false;
            }

            ThingDef projectileDef = Projectile;
            var props = projectileDef?.projectile as ProjectilePropertiesCE;
            if (props?.shellingProps == null || props.shellingProps.range <= 0f)
            {
                turret.ClearWorldTarget(clearForced: true);
                return false;
            }

            return true;
        }

        protected override bool TryLaunchSpecialShot(ProjectileCE projectile, Thing spawned, ThingDef projectileDef,
            Thing launcher, Thing equipment, Vector3 origin, out float launchedSpeed)
        {
            launchedSpeed = 0f;
            if (!(caster is Building_TurretGunCE turret) || !turret.HasWorldTarget)
            {
                return false;
            }

            Vector3 dir = ShellingOrderUtility.WorldDirectionToLocal2D(turret.Map.Tile, turret.WorldTarget.Tile);
            IntVec3 edgeCell = ShellingOrderUtility.ComputeMapEdgeCell(turret.Map, origin, dir);
            float circErr = (verbProps as VerbPropertiesCE)?.circularError ?? 0f;

            if (projectile != null)
            {
                projectile.LaunchOutgoingWorldShell(
                    launcher,
                    origin,
                    edgeCell.ToVector3Shifted(),
                    equipment,
                    turret.Map.Tile,
                    turret.WorldTarget,
                    turret.WorldTargetCell,
                    circErr,
                    turret.Faction);
                launchedSpeed = projectile.shotSpeed;
            }
            else
            {
                TravelingShell.Spawn(
                    projectileDef,
                    equipment?.def,
                    launcher,
                    turret.Faction,
                    turret.Map.Tile,
                    turret.WorldTarget,
                    turret.WorldTargetCell,
                    circErr);
                spawned.Destroy(DestroyMode.Vanish);
            }

            return true;
        }
    }
}
