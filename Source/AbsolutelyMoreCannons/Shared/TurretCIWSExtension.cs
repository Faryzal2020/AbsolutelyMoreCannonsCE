using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Configurable CIWS parameters for air-defense turrets (read in both CE and Standalone).
    /// Controls burst size per target before switching, shot/burst cadence, per-arriving-bullet kill chances,
    /// and drop-pod shootdown debris / cargo loot drops.
    /// </summary>
    public class TurretCIWSExtension : DefModExtension
    {
        /// <summary>Number of shots fired at one air target before slewing to the next incoming target.</summary>
        public int burstShotsPerTarget = 10;

        /// <summary>Fixed ticks between shots during a CIWS burst (0 = derive from CompTurretBarrel RPM).</summary>
        public int ticksBetweenShots = 0;

        /// <summary>Minimum ticks between ending a burst on one target and starting the next burst.</summary>
        public int ticksBetweenBursts = 6;

        /// <summary>Multiplier applied to turret traverse speed while slewing between air threats.</summary>
        public float ciwsSlewSpeedMultiplier = 2.5f;

        /// <summary>Floor traverse speed (degrees/tick) during CIWS engagements.</summary>
        public float minCiwsSlewDegPerTick = 4.5f;

        /// <summary>Maximum allowed angle error (degrees) before starting a CIWS burst.</summary>
        public float maxEngageAngleDelta = 14f;

        /// <summary>Base per-hit probability that an arriving bullet destroys an overhead mortar/artillery shell.</summary>
        public float projectileDestroyChancePerHit = 0.26f;

        /// <summary>Base per-hit probability that an arriving bullet destroys an incoming drop pod.</summary>
        public float dropPodDestroyChancePerHit = 0.13f;

        /// <summary>Multiplier applied to dropPodDestroyChancePerHit against heavy shuttles/crashed ships.</summary>
        public float heavySkyfallerDestroyChanceFactor = 0.35f;

        /// <summary>Visual dispersion radius (cells) around the target for incoming CIWS tracer bullets.</summary>
        public float bulletJitterRadius = 0.45f;

        /// <summary>Amount of steel scrap scattered around the crash site when a drop pod is shot down.</summary>
        public IntRange crashSteelCount = new IntRange(15, 30);

        /// <summary>Number of steel slag chunks scattered around the crash site when a drop pod is shot down.</summary>
        public IntRange crashSlagCount = new IntRange(1, 2);

        /// <summary>Per-item survival probability for equipment/apparel/cargo inside a shot-down drop pod.</summary>
        public float cargoLootDropChance = 0.18f;

        /// <summary>Scatter radius (cells) around the pod's landing spot for steel, slag, and surviving loot.</summary>
        public float crashScatterRadius = 3.2f;
    }
}
