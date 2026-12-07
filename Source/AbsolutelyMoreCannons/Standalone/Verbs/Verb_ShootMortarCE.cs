using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's indirect-fire verb (mortars, howitzers; phase 5 Task 15). It fires as <see cref="Verb_ShootCE"/> does,
    /// and its overhead shells fly the kernel's overhead flight (<see cref="Verb_LaunchProjectileCE.TryCastShot"/>): the
    /// launch speed is the gun's charge for the distance (<see cref="ShotSpeed"/>, <see cref="CompCharges.Pick(float)"/>),
    /// and its reach the largest charge's (<see cref="EffectiveRange"/>). The minimum range stays the verb's
    /// <c>minRange</c>. Cross-map shelling comes in phase 6.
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
    }
}
