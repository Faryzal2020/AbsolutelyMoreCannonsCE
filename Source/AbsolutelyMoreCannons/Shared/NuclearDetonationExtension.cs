using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// DefModExtension for nuclear projectiles to configure 4-zone 1.5kt nuclear detonation physics:
    /// - Zone 1: Inner Fireball & Vaporization Core (augments native ProjectilePropertiesCE BombSuper blast wave with roof stripping & core vaporization).
    /// - Zone 2: Expanding Mach Stem Overpressure Shockwave (ring-by-ring structural & blunt blast wave beyond GenRadial's 56.4-tile cap).
    /// - Zone 3: Instant T+1 Thermal Flash & EMP Pulse (hits exposed targets across the map at T+1 tick before Zone 1/2 physical blast waves arrive).
    /// - Zone 4: Delayed & Gradual Fallout / Residual Radiation Zone (lingering ash, fallout haze, and radiation/toxic buildup over time).
    /// </summary>
    public class NuclearDetonationExtension : DefModExtension
    {
        // ==================== Zone 1: Fireball & Vaporization Core ====================
        /// <summary>
        /// Inner fireball core radius where constructed/thin roofs are stripped and ground is scorched to ash as Zone 1 expands.
        /// Note: The main Zone 1 damage wave is driven by the projectile's native BombSuper explosion.
        /// </summary>
        public float zone1CoreRadius = 22f;

        /// <summary>
        /// Propagation speed (tiles per tick) of the Zone 1 roof-stripping and vaporization core, synced with vanilla explosion wave speed.
        /// </summary>
        public float zone1PropagationSpeed = 1.15f;

        /// <summary>
        /// Whether Zone 1 strips non-thick (non-mountain) roofs within zone1CoreRadius.
        /// </summary>
        public bool zone1StripRoofs = true;

        // ==================== Zone 2: Mach Stem Overpressure Shockwave ====================
        /// <summary>
        /// Inner radius where the Zone 2 Mach stem overpressure wave begins reinforcing and extending the Zone 1 blast.
        /// </summary>
        public float zone2InnerRadius = 22f;

        /// <summary>
        /// Outer radius of the Zone 2 Mach stem overpressure shockwave (bypasses RimWorld's 56.4-tile GenRadial cap).
        /// </summary>
        public float zone2OuterRadius = 75f;

        /// <summary>
        /// Shockwave expansion speed in tiles per tick (approx. 1.15 tiles/tick to match and extend Zone 1's blast front).
        /// </summary>
        public float zone2WaveSpeed = 1.15f;

        /// <summary>
        /// Maximum overpressure blast damage at zone2InnerRadius.
        /// </summary>
        public float zone2MaxDamage = 2200f;

        /// <summary>
        /// Minimum overpressure blast damage at zone2OuterRadius.
        /// </summary>
        public float zone2MinDamage = 120f;

        /// <summary>
        /// Multiplier applied to buildings/walls in Zone 2 to simulate structural overpressure demolition.
        /// </summary>
        public float zone2BuildingDamageMultiplier = 1.75f;

        /// <summary>
        /// Radius out to which the Zone 2 overpressure wave collapses constructed/thin roofs.
        /// </summary>
        public float zone2RoofCollapseRadius = 52f;

        // ==================== Zone 3: Instant T+1 Thermal Flash & EMP ====================
        /// <summary>
        /// Tick delay after detonation when Zone 3 fires instantaneously across its entire radius.
        /// Default is 1 (T+1 tick), so distant pawns get hit by the thermal flash & EMP before Zone 1's physical explosion reaches closer pawns.
        /// </summary>
        public int zone3DelayTicks = 1;

        /// <summary>
        /// Radius of the instantaneous thermal radiation flash (tiles).
        /// </summary>
        public float zone3ThermalRadius = 95f;

        /// <summary>
        /// Maximum thermal flash Burn damage near ground zero at T+1.
        /// </summary>
        public float zone3MaxThermalDamage = 95f;

        /// <summary>
        /// Minimum thermal flash Burn damage at the outer edge of zone3ThermalRadius.
        /// </summary>
        public float zone3MinThermalDamage = 14f;

        /// <summary>
        /// Probability of igniting flammable terrain/plants/objects at the inner thermal zone (scales down with distance).
        /// </summary>
        public float zone3MaxFireChance = 0.65f;

        /// <summary>
        /// Radius of the instantaneous T+1 EMP pulse (tiles).
        /// </summary>
        public float zone3EmpRadius = 105f;

        /// <summary>
        /// EMP damage applied at T+1 to mechanoids, shields, turrets, and powered electronics within zone3EmpRadius.
        /// </summary>
        public float zone3EmpDamage = 250f;

        // ==================== Zone 4: Delayed / Gradual Fallout & Radiation ====================
        /// <summary>
        /// Ticks after detonation before Zone 4 residual radiation and fallout settling begins (default 120 ticks = 2 seconds).
        /// </summary>
        public int zone4StartDelayTicks = 120;

        /// <summary>
        /// Total duration in ticks of the Zone 4 active fallout cloud and ground radiation hazard (default 18,000 ticks = 5 in-game hours).
        /// </summary>
        public int zone4DurationTicks = 18000;

        /// <summary>
        /// Interval in ticks between gradual Zone 4 radiation/fallout pulses (default 60 ticks = 1 real second).
        /// </summary>
        public int zone4TickInterval = 60;

        /// <summary>
        /// Radius of the Zone 4 fallout and radiation hazard area (tiles).
        /// </summary>
        public float zone4FalloutRadius = 60f;

        /// <summary>
        /// Base ToxicBuildup severity added per pulse at the epicenter for an unroofed, unarmored pawn (scales down by distance, roof cover, and toxic resistance).
        /// </summary>
        public float zone4BaseToxicSeverityPerPulse = 0.035f;

        /// <summary>
        /// Chance per pulse to deal minor radiation burn damage to unroofed pawns inside the intense inner crater zone (35% of zone4FalloutRadius).
        /// </summary>
        public float zone4InnerRadBurnChance = 0.25f;
    }
}
