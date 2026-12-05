namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Conditions the kernel's glue for AMC's turret features shares.</summary>
    public static class FeatureGate
    {
        /// <summary>
        /// True when the turret's gun is in the Suppress Fire aim mode: prioritize closest, preserve ammo and spray
        /// discipline then step aside, as they do with Combat Extended.
        /// </summary>
        public static bool Suppressing(Building_TurretGunCE turret)
        {
            return turret?.CompFireModes?.CurrentAimMode == AimMode.SuppressFire;
        }
    }
}
