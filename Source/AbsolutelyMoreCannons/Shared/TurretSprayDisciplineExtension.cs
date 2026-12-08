using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// XML ModExtension for turret ThingDefs.
    /// Configures dynamic mid-burst target chaining (spray discipline).
    /// </summary>
    public class TurretSprayDisciplineExtension : DefModExtension
    {
        /// <summary>
        /// Whether spray discipline is enabled by default for this turret.
        /// </summary>
        public bool defaultEnableSprayDiscipline = true;

        /// <summary>
        /// Number of rounds fired at a single target before cycling to the next target in the cone.
        /// </summary>
        public int shotsPerTarget = 4;

        /// <summary>
        /// Maximum angle in degrees (left/right deviation from turret center/facing) for target cone cycling.
        /// </summary>
        public float cycleConeDegrees = 10f;

        /// <summary>
        /// Seconds of continuous/active firing on a target without sufficient health drop before flagging it as armored/ineffective.
        /// </summary>
        public float ineffectiveTimeSeconds = 1.5f;

        /// <summary>
        /// Minimum rounds fired at the target in the current evaluation window before flagging it as armored/ineffective.
        /// </summary>
        public int ineffectiveMinShots = 15;

        /// <summary>
        /// Minimum target health fraction loss (e.g. 0.02 = 2% HP) required within the evaluation window to consider fire effective.
        /// </summary>
        public float minEffectiveHealthDrop = 0.02f;

        /// <summary>
        /// Base duration in seconds to ignore an armored/ineffective target before re-probing (scales up on consecutive failed probes).
        /// </summary>
        public float ineffectiveCooldownSeconds = 15f;

        /// <summary>
        /// Whether the player can toggle spray discipline ON/OFF via UI gizmo.
        /// </summary>
        public bool allowToggle = true;
    }
}
