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
        /// Shots in one burst in a fire mode: the verb's burst for automatic fire, the gun's aimed-burst count (or the
        /// verb's burst when it has none) for burst fire, one for single fire.
        /// </summary>
        public virtual int ShotsPerBurstFor(FireMode mode)
        {
            switch (mode)
            {
                case FireMode.SingleFire:
                    return 1;
                case FireMode.BurstFire:
                    int aimed = (CompFireModes?.props as CompProperties_FireModes)?.aimedBurstShotCount ?? -1;
                    return aimed > 0 ? aimed : BurstShotCount;
                default:
                    return BurstShotCount;
            }
        }
    }
}
