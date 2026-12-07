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
        /// <summary>The gun's charges, or null when it has none.</summary>
        public CompCharges CompCharges => EquipmentSource?.TryGetComp<CompCharges>();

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

        /// <summary>The verb's range, capped by the largest charge's 45-degree range (<see cref="CompCharges.MaxRange"/>).</summary>
        public override float EffectiveRange
        {
            get
            {
                float range = base.EffectiveRange;
                float reach = CompCharges?.MaxRange(ProjectileCE.GravityFactorOf(Projectile)) ?? -1f;
                return reach > 0f && reach < range ? reach : range;
            }
        }
    }
}
