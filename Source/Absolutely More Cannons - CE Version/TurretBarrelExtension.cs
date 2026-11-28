using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// DefModExtension for turret barrel animation configuration.
    /// This extension is added to turret building defs to enable barrel animation.
    /// </summary>
    public class TurretBarrelExtension : DefModExtension
    {
        /// <summary>
        /// The graphic data for the barrel component.
        /// </summary>
        public GraphicData barrelGraphic;

        /// <summary>
        /// Optional graphic that is drawn under the barrel but above the turret base.
        /// Rotates with the turret top but has no movement mechanics (no recoil, no firing animation).
        /// </summary>
        public GraphicData underBarrelGraphic;

        /// <summary>
        /// Offset from turret center to barrel pivot point.
        /// </summary>
        public UnityEngine.Vector3 barrelOffset = UnityEngine.Vector3.zero;

        /// <summary>
        /// Size multiplier for barrel drawing.
        /// </summary>
        public float barrelDrawSize = 1f;

        /// <summary>
        /// Recoil animation settings.
        /// </summary>
        public RecoilAnimation recoilAnimation = new RecoilAnimation();

    /// <summary>
    /// Barrel spinning animation settings (texture-based, not rotation-based).
    /// </summary>
    public SpinningAnimation spinningAnimation = new SpinningAnimation();

        /// <summary>
        /// Firing animation settings.
        /// </summary>
        public FiringAnimation firingAnimation = new FiringAnimation();

        /// <summary>
        /// Layer offset for drawing order (higher values draw on top).
        /// Used when drawOnTop is false to draw above base but below turret top.
        /// </summary>
        public float drawLayerOffset = 0.05f;

        /// <summary>
        /// Whether to draw the barrel on top of the turret top graphics.
        /// If true, barrel will be drawn after turret top via Harmony patch.
        /// If false, barrel will be drawn below turret top but above base using Y offset.
        /// </summary>
        public bool drawOnTop = false;

        /// <summary>
        /// Whether the barrel should be drawn when the turret is destroyed.
        /// </summary>
        public bool drawWhenDestroyed = true;

        /// <summary>
        /// Whether to use the turret's rotation for barrel rotation.
        /// </summary>
        public bool inheritTurretRotation = true;

        /// <summary>
        /// Number of barrels to draw. Default is 1.
        /// If greater than 1, barrels will be drawn side-by-side with spacing.
        /// </summary>
        public int barrelAmount = 1;

        /// <summary>
        /// Distance between barrels when multiple barrels are drawn.
        /// Measured in tiles.
        /// </summary>
        public float barrelSpacing = 1f;

        /// <summary>
        /// If true, barrels fire sequentially (one barrel animates per trigger, cycling through).
        /// If false, all barrels animate together on each trigger.
        /// </summary>
        public bool sequentialFiring = false;

        /// <summary>
        /// List of selectable RPM values for the turret gizmo.
        /// If populated, overrides the single maxRPM value.
        /// </summary>
        public List<float> maxRPMs = new List<float>();

        /// <summary>
        /// List of selectable burst counts for the turret gizmo.
        /// </summary>
        public List<int> selectableBurstCounts = new List<int>();

        /// <summary>
        /// Optional maximum allowed vertical (elevation) deviation in degrees relative to target elevation angle.
        /// Negative value (-1) disables vertical elevation clamping.
        /// </summary>
        public float maxVerticalDeviation = -1f;

        /// <summary>
        /// Optional maximum allowed horizontal (rotation) deviation in degrees relative to turret orientation.
        /// Negative value (-1) disables horizontal rotation clamping.
        /// </summary>
        public float maxRotationDeviation = -1f;

        /// <summary>
        /// Alias for maxVerticalDeviation.
        /// </summary>
        public float maxElevationDeviation = -1f;

        /// <summary>
        /// Alias for maxRotationDeviation.
        /// </summary>
        public float maxHorizontalDeviation = -1f;

        /// <summary>
        /// Defines whether the turret is machine-actuated (terminal/powered servo, zero pawn skill effect on recoil)
        /// or direct mechanical control (hand-cranked/manual mount, pawn skill affects recoil management).
        /// Default AutoDetect infers MachineActuated when the turret uses power, FCS, or NonSnapTurretExtension.
        /// </summary>
        public TurretControlMode controlMode = TurretControlMode.AutoDetect;

        /// <summary>
        /// Strength of the turret mount's actuators/bracing (default 1.0, or <= 0 to use automatic defaults).
        /// Controls how fast the initial firing jolt stabilizes into steady-state equilibrium and how strongly the actuator accelerates/decelerates turret traverse.
        /// </summary>
        public float actuatorStrength = -1f;

        /// <summary>
        /// Rotational inertia / weight of the turret head and barrel assembly (default <= 0 uses automatic footprint weight).
        /// Higher values make the turret take longer to accelerate up to NonSnapTurretExtension.speed and require earlier braking to decelerate onto a target.
        /// Angular acceleration per tick = BaseTraverseAccel * (actuatorStrength / turretHeadWeight).
        /// </summary>
        public float turretHeadWeight = -1f;

        /// <summary>
        /// Height of the barrel PIVOT (trunnion) above ground, in CE vertical cells (~metres). It is the same for a gun's
        /// direct- and indirect-fire variants. Projectiles spawn at this height, projectileSpawnOffset cells forward
        /// (horizontal); the spawn point is not rotated by barrel pitch. CE's firing solution is computed from that spawn
        /// point. Open-top gunners' heads sit at this height. Overrides CE's default fillPercent-based shotHeight when > 0.
        /// Default -1f falls back to CE's default shotHeight calculation.
        /// </summary>
        public float barrelHeight = -1f;
    }

    /// <summary>
    /// Recoil animation configuration.
    /// </summary>
    public class RecoilAnimation
    {
        /// <summary>
        /// Whether recoil animation is enabled.
        /// </summary>
        public bool enabled = true;

        /// <summary>
        /// Maximum recoil distance.
        /// </summary>
        public float maxDistance = 0.2f;

        /// <summary>
        /// Duration in ticks to reach maximum recoil distance (backward motion).
        /// </summary>
        public int recoilDuration = 5;

        /// <summary>
        /// Duration in ticks to return from maximum distance to start position.
        /// </summary>
        public int returnDuration = 10;

        /// <summary>
        /// Whether to use a curve for recoil phase acceleration/deceleration.
        /// If true: rapid acceleration to max velocity, then deceleration to zero at maxDistance.
        /// If false: linear motion.
        /// </summary>
        public bool useRecoilCurve = true;

        /// <summary>
        /// Whether to use a curve for return phase acceleration/deceleration.
        /// If true: rapid acceleration from maxDistance, then deceleration to zero at start.
        /// If false: linear motion.
        /// </summary>
        public bool useReturnCurve = false;

        /// <summary>
        /// Legacy: Whether to use a curve (for backwards compatibility).
        /// Maps to useRecoilCurve and useReturnCurve.
        /// </summary>
        public bool curve
        {
            get => useRecoilCurve && useReturnCurve;
            set
            {
                useRecoilCurve = value;
                useReturnCurve = value;
            }
        }

        /// <summary>
        /// Whether recoil affects rotation.
        /// </summary>
        public bool affectsRotation = false;

        /// <summary>
        /// Maximum recoil angle in degrees (deprecated, kept for backwards compatibility).
        /// </summary>
        public float maxAngle = 2f;

        /// <summary>
        /// Total duration in ticks (recoilDuration + returnDuration).
        /// Calculated automatically.
        /// </summary>
        public int TotalDuration => recoilDuration + returnDuration;

        /// <summary>
        /// Legacy: Recoil duration in ticks (for backwards compatibility).
        /// Maps to TotalDuration.
        /// </summary>
        public int durationTicks
        {
            get => TotalDuration;
            set
            {
                // If set via old XML, split it proportionally
                recoilDuration = Mathf.RoundToInt(value * 0.2f); // 20% for recoil
                returnDuration = value - recoilDuration; // Rest for return
            }
        }

        /// <summary>
        /// Legacy: Recoil curve (for backwards compatibility).
        /// Generated automatically based on recoilDuration, returnDuration, and curve setting.
        /// </summary>
        public SimpleCurve recoilCurve
        {
            get
            {
                var totalTicks = TotalDuration;
                if (totalTicks <= 0) totalTicks = 1;
                
                float recoilProgress = (float)recoilDuration / totalTicks;
                
                var curve = new SimpleCurve();
                
                // Recoil phase: 0 to maxDistance
                curve.Add(new CurvePoint(0f, 0f));
                
                if (this.useRecoilCurve)
                {
                    // Non-linear velocity profile: rapid acceleration (almost instant) to max velocity,
                    // then deceleration to zero at maxDistance
                    // Using cubic ease-out for smooth deceleration
                    
                    // Very fast acceleration phase (first 10% of recoil duration)
                    float fastAccelProgress = recoilProgress * 0.1f;
                    float fastAccelDistance = 0.7f; // Reach 70% of max distance quickly
                    curve.Add(new CurvePoint(fastAccelProgress, fastAccelDistance));
                    
                    // Deceleration phase: ease-out cubic curve
                    // Cubic ease-out: 1 - (1-t)^3
                    for (float t = 0.1f; t <= 1f; t += 0.1f)
                    {
                        float progress = recoilProgress * t;
                        float easeOut = 1f - Mathf.Pow(1f - t, 3f); // Cubic ease-out
                        float distance = fastAccelDistance + (1f - fastAccelDistance) * easeOut;
                        curve.Add(new CurvePoint(progress, distance));
                    }
                }
                else
                {
                    // Linear motion for recoil phase
                    curve.Add(new CurvePoint(recoilProgress, 1f)); // Linear to max
                }
                
                // Return phase: maxDistance to 0
                float returnStart = recoilProgress;
                
                if (this.useReturnCurve)
                {
                    // Non-linear return: rapid acceleration, then deceleration
                    float returnFastAccelProgress = returnStart + (1f - recoilProgress) * 0.1f;
                    float returnFastAccelDistance = 0.3f; // From 100% to 30% quickly
                    curve.Add(new CurvePoint(returnFastAccelProgress, returnFastAccelDistance));
                    
                    // Return deceleration: ease-out cubic
                    for (float t = 0.1f; t <= 1f; t += 0.1f)
                    {
                        float progress = returnStart + (1f - recoilProgress) * t;
                        float easeOut = 1f - Mathf.Pow(1f - t, 3f);
                        float distance = returnFastAccelDistance * (1f - easeOut); // From fastAccelDistance to 0
                        curve.Add(new CurvePoint(progress, distance));
                    }
                }
                else
                {
                    // Linear motion for return phase
                    curve.Add(new CurvePoint(1f, 0f)); // Linear return
                }
                
                curve.Add(new CurvePoint(1f, 0f)); // Fully returned
                
                return curve;
            }
            set { /* Ignore - curve is generated automatically */ }
        }
    }

    /// <summary>
    /// Spinning animation configuration for barrel spinning effects using texture frames.
    /// Requires Graphic_Collection with multiple frames showing different spin states.
    /// Supports two modes: RPMBased (with spin-up/spin-down) and Cycling (simple rotation).
    /// </summary>
    public class SpinningAnimation
    {
        /// <summary>
        /// Whether spinning animation is enabled.
        /// </summary>
        public bool enabled = false;

        /// <summary>
        /// Animation mode type: "RPMBased" for gatling-style with spin-up/spin-down, "Cycling" for simple rotation.
        /// </summary>
        public string animationMode = "RPMBased";

        /// <summary>
        /// Maximum rotations per minute (used by both modes).
        /// </summary>
        public float maxRPM = 3000f;

        /// <summary>
        /// Whether the barrel starts spinning up during turret warmup/target alignment (true for Vulcan-style pre-spin)
        /// or waits until the burst actually begins firing (false for Avenger-style instant burst spin).
        /// </summary>
        public bool preSpinOnWarmup = true;

        /// <summary>
        /// When preSpinOnWarmup is true, the barrel only begins spinning up once the remaining warmup timer
        /// (and physical turret alignment time) is strictly less than this threshold in seconds (default 1.0s).
        /// Set <= 0 to spin up immediately when warmup begins regardless of remaining time.
        /// </summary>
        public float preSpinWarmupMaxSeconds = 1.0f;

        /// <summary>
        /// Optional seconds to accelerate from zero to max RPM (RPMBased mode only).
        /// If <= 0, defaults to the weapon verb's warmupTime.
        /// </summary>
        public float spinupTime = -1f;

        /// <summary>
        /// Seconds to decelerate from max RPM to zero (RPMBased mode only).
        /// </summary>
        public float spindownTime = 2.0f;

        /// <summary>
        /// Number of animation frames to cycle through.
        /// </summary>
        public int frameCount = 4;

        /// <summary>
        /// Number of (imaginary) barrels drawn in the texture for animation calculation.
        /// Used for calculating maxFramesPerTick. Default is 6 for typical rotary cannons.
        /// </summary>
        public int barrelCount = 6;

        /// <summary>
        /// SoundDef name for spin-up sound played when barrel begins spinning (RPMBased mode only, optional).
        /// </summary>
        public string spinUpSound = null;

        /// <summary>
        /// SoundDef name for spin-down sound played when barrel decelerates after firing a burst (RPMBased mode only, optional).
        /// </summary>
        public string spinDownSound = null;

        /// <summary>
        /// SoundDef name for looping dry-spin sound played when barrel is spinning at max configured RPM but not firing (RPMBased mode only, optional).
        /// </summary>
        public string drySpinLoopSound = null;

        /// <summary>
        /// SoundDef name for dry spin-down sound played when barrel spins down without having fired a single bullet after spin-up (RPMBased mode only, optional).
        /// </summary>
        public string drySpinDownSound = null;
    }

    /// <summary>
    /// Firing animation configuration.
    /// </summary>
    public class FiringAnimation
    {
        /// <summary>
        /// Whether firing animation is enabled.
        /// </summary>
        public bool enabled = true;

        /// <summary>
        /// Animation duration in ticks.
        /// </summary>
        public int durationTicks = 5;

        /// <summary>
        /// Scale animation curve.
        /// </summary>
        public SimpleCurve scaleCurve;

        /// <summary>
        /// Position offset animation curve.
        /// </summary>
        public SimpleCurve positionOffsetCurve;

        /// <summary>
        /// Maximum scale multiplier.
        /// </summary>
        public float maxScale = 1.1f;

        /// <summary>
        /// Maximum position offset.
        /// </summary>
        public float maxPositionOffset = 0.05f;

        /// <summary>
        /// Whether to draw a flash/light effect when firing.
        /// </summary>
        public bool drawFlash = false;

        /// <summary>
        /// Flash color (R, G, B, A).
        /// </summary>
        public Color flashColor = new Color(1f, 0.8f, 0.4f, 1f); // Orange/yellow flash

        /// <summary>
        /// Flash size multiplier.
        /// </summary>
        public float flashSize = 1f;

        /// <summary>
        /// Flash brightness multiplier. Higher values = brighter flash.
        /// Default: 2.0 (doubles the brightness).
        /// </summary>
        public float flashBrightness = 2f;

        /// <summary>
        /// Flash intensity curve over time.
        /// </summary>
        public SimpleCurve flashIntensityCurve;

        /// <summary>
        /// Offset from barrel tip for flash position (in tiles).
        /// </summary>
        public float flashOffset = 0f;

        /// <summary>
        /// Optional EffecterDef name for muzzle flash light effect.
        /// If set, this effect will be spawned when firing, working parallel to the existing flash implementation.
        /// Leave empty/null to disable.
        /// </summary>
        public string muzzleFlashEffect = null;

        /// <summary>
        /// Optional SoundDef name played at the start of a firing burst (e.g. GAU-8 Avenger StartBurst).
        /// </summary>
        public string startBurstSound = null;

        /// <summary>
        /// Number of ticks after startBurstSound before burstSound (BurstLoop) begins playing.
        /// If the burst ends before this delay elapses, startBurstSound is cut off and endBurstSound plays immediately.
        /// </summary>
        public int burstLoopDelayTicks = 0;

        /// <summary>
        /// Optional SoundDef name for sustained burst firing sound.
        /// This creates a looping sound that plays for the burst duration (immediately, or after burstLoopDelayTicks).
        /// Separate from the per-shot soundCast in the weapon verb.
        /// Leave empty/null to use only the per-shot sound.
        /// </summary>
        public string burstSound = null;

        /// <summary>
        /// Optional SoundDef name played whenever the firing burst finishes or is cut off early (e.g. GAU-8 Avenger EndBurst).
        /// </summary>
        public string endBurstSound = null;

        /// <summary>
        /// Optional offset (in tiles) to move the projectile spawn location forward along the aiming direction.
        /// Positive values move forward, negative moves backward.
        /// Useful for spawning bullets from the visual barrel tip rather than turret center.
        /// Default is 0 (spawn at turret center).
        /// </summary>
        public float projectileSpawnOffset = 0f;

        public FiringAnimation()
        {
            scaleCurve = new SimpleCurve
            {
                new CurvePoint(0f, 1f),
                new CurvePoint(0.5f, 1.1f),
                new CurvePoint(1f, 1f)
            };

            positionOffsetCurve = new SimpleCurve
            {
                new CurvePoint(0f, 0f),
                new CurvePoint(0.3f, 0.05f),
                new CurvePoint(1f, 0f)
            };

            // Default flash intensity curve: bright at start, fade out quickly
            flashIntensityCurve = new SimpleCurve
            {
                new CurvePoint(0f, 1f),    // Full brightness at start
                new CurvePoint(0.2f, 0.8f), // Still bright
                new CurvePoint(0.5f, 0.3f), // Fading
                new CurvePoint(1f, 0f)      // Faded out
            };
        }
    }
}
