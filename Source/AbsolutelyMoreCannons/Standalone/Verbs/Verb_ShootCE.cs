using UnityEngine;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's gun verb: a burst whose size follows the gun's fire mode; each shot fires one projectile of the
    /// loaded ammo from the magazine (<see cref="Verb_LaunchProjectileCE"/>).
    /// </summary>
    public class Verb_ShootCE : Verb_LaunchProjectileCE
    {
        protected override int ShotsPerBurst => ShotsPerBurstFor(CompFireModes?.CurrentFireMode ?? FireMode.AutoFire);

        /// <summary>The gun's fire-mode comp, or null when it has only one mode.</summary>
        public virtual CompFireModes CompFireModes => EquipmentSource?.GetComp<CompFireModes>();

        /// <summary>
        /// Shots in one burst in a fire mode: Burst fire uses the verb's burst (the barrel's Burst: N postfix may shorten
        /// it), Full auto runs out the magazine (its glue step ends the burst when the target is no longer valid), Single
        /// shot one. The old short-burst mode is kept only so old saves can load; it behaves as Burst fire.
        /// </summary>
        public virtual int ShotsPerBurstFor(FireMode mode)
        {
            switch (mode)
            {
                case FireMode.SingleFire:
                    return 1;
                case FireMode.FullAuto:
                    return Mathf.Max(1, CompAmmo?.CurMagCount ?? BurstShotCount);
                case FireMode.BurstFire:
                case FireMode.AutoFire:
                default:
                    return BurstShotCount;
            }
        }
    }
}
