using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// XML ModExtension for FCS (Fire Control System) item defs.
    /// Specifies performance multipliers applied to unmanned turrets when loaded.
    /// </summary>
    public class FCSPropertiesDefExtension : DefModExtension
    {
        /// <summary>
        /// Sway multiplier (1.0 = normal, 0.5 = 50% sway, etc.)
        /// </summary>
        public float swayMultiplier = 1.0f;

        /// <summary>
        /// Recoil multiplier (1.0 = normal, 0.5 = 50% recoil, etc.)
        /// </summary>
        public float recoilMultiplier = 1.0f;

        /// <summary>
        /// Spread multiplier (1.0 = normal, 0.5 = 50% spread/dispersion, etc.)
        /// </summary>
        public float spreadMultiplier = 1.0f;

        /// <summary>
        /// Warm-up time multiplier (1.0 = normal, 0.8 = 20% shorter warm-up). This is the turret's warm-up only; it does
        /// not change the kernel's AimDelay or Combat Extended's separate Aimed Shot aim time.
        /// </summary>
        public float aimTimeMultiplier = 1.0f;

        /// <summary>
        /// Burst cooldown multiplier: the pause between bursts (1.0 = normal, 0.75 = 25% shorter)
        /// </summary>
        public float cooldownMultiplier = 1.0f;

        /// <summary>
        /// Whether this FCS module enables continuous mid-burst target tracking.
        /// </summary>
        public bool trackingAbility = false;
    }
}
