using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Component for animating turret barrels. Handles recoil, rotation, and firing animations.
    /// </summary>
    [StaticConstructorOnStartup]
    public class CompTurretBarrel : ThingComp
    {
        // Static cache to track which types we've already logged debug info for
        public static HashSet<string> loggedTypes = new HashSet<string>();
        
        // Static flash material for muzzle flash
        private static Material flashMaterial;
        
        static CompTurretBarrel()
        {
            // Create a bright material with additive/glow shader for muzzle flash
            // MoteGlow shader provides bright, additive rendering perfect for flashes
            // Use the same texture as RimWorld's ShotFlash fleck for a circular gradient effect
            Shader glowShader = ShaderDatabase.MoteGlow;
            Texture2D flashTexture = ContentFinder<Texture2D>.Get("Things/Mote/ShotFlash", true);
            flashMaterial = MaterialPool.MatFrom(flashTexture, glowShader, Color.white);
            // Note: Color will be set per-frame, so we use white as base
        }
        
        // Debug: Track rotation changes
        private float lastLoggedRotation = -999f;
        private int ticksSinceLastRotationLog = 0;
        public CompProperties_TurretBarrel Props { get { return (CompProperties_TurretBarrel)props; } }

        private ThingWithComps turret;
        private TurretBarrelExtension extension;

        // Animation state
        private int recoilTicksRemaining = 0;
        private float currentRecoilDistance = 0f;
        private float currentRecoilAngle = 0f;

        private float currentSpinFrame = 0f;

        // RPM-based spinning animation state
        private float currentRPM = 0f;
        private SpinningState spinningState = SpinningState.Idle;
        private float warmupTime = 0f;
        private SoundDef spinUpSoundDef = null;
        private SoundDef spinDownSoundDef = null;
        private SoundDef drySpinLoopSoundDef = null;
        private SoundDef drySpinDownSoundDef = null;
        private Sustainer drySpinLoopSustainer = null;
        private bool isCyclingMode = false;
        private bool hasFiredThisSpinCycle = false;

        private int firingTicksRemaining = 0;

        /// <summary>
        /// Spinning animation state for RPMBased mode.
        /// </summary>
        private enum SpinningState
        {
            Idle,
            SpinningUp,
            AtSpeed,
            SpinningDown
        }

        // Multi-barrel support: per-barrel firing animation state
        private int[] barrelFiringTicksRemaining = new int[0]; // Tracks firing animation for each barrel
        private float[] barrelFiringRotation = new float[0]; // Tracks captured firing rotation for each barrel
        private int currentSequentialBarrel = 0; // Which barrel fires next in sequential mode

        // Multi-barrel support: per-barrel recoil animation state
        private int[] barrelRecoilTicksRemaining = new int[0]; // Tracks recoil animation for each barrel
        private float[] barrelRecoilDistance = new float[0]; // Current recoil distance for each barrel

        private Graphic barrelGraphic;
        private Material barrelMaterial;
        private Graphic underBarrelGraphic;
        private Material underBarrelMaterial;

        // Interactive settings
        private int selectedRPMIndex = 0;
        private int selectedBurstCountIndex = 0;

        // Burst audio sequence & sustainers
        private SoundDef startBurstSoundDef = null;
        private SoundDef burstSoundDef = null;
        private SoundDef endBurstSoundDef = null;
        private Sustainer burstSoundSustainer = null;
        private bool isFiringBurst = false;
        private int burstLoopDelayTicksRemaining = 0;
        private int externalBurstHoldTicks = 0;
        private bool externalBurstActive = false;
        private int externalWarmupTicksLeft = 0;
        private float externalRemainingTraverseSeconds = 0f;

        /// <summary>
        /// Gets the turret this component is attached to.
        /// Works with both vanilla and CE turrets.
        /// </summary>
        public ThingWithComps Turret
        {
            get
            {
                turret ??= parent as ThingWithComps;
                return turret;
            }
        }



        private float shotAccumulator = 0f;

        public void ResetShotAccumulator()
        {
            shotAccumulator = 0f;
        }

        public int ConsumeShotsForCurrentTick()
        {
            float rpm = GetMaxRPM();
            if (rpm <= 3600f)
                return 1;

            float shotsPerTick = rpm / 3600f;
            shotAccumulator += shotsPerTick;
            int count = Mathf.FloorToInt(shotAccumulator);
            shotAccumulator -= count;
            return Mathf.Max(1, count);
        }

        public float GetMaxRPM()
        {
            if (Extension.maxRPMs != null && Extension.maxRPMs.Count > 0)
            {
                if (selectedRPMIndex < 0 || selectedRPMIndex >= Extension.maxRPMs.Count)
                    selectedRPMIndex = 0;
                return Extension.maxRPMs[selectedRPMIndex];
            }
            if (Extension.spinningAnimation != null)
                return Extension.spinningAnimation.maxRPM;
            return 0f;
        }

        public int GetCurrentBurstCount()
        {
            if (Extension.selectableBurstCounts != null && Extension.selectableBurstCounts.Count > 0)
            {
               if (selectedBurstCountIndex < 0 || selectedBurstCountIndex >= Extension.selectableBurstCounts.Count)
                    selectedBurstCountIndex = 0;
                return Extension.selectableBurstCounts[selectedBurstCountIndex];
            }
            return -1; // Indicates no override
        }

        public float GetCurrentTicksBetweenBurstShots()
        {
            // Only override if spinning animation is enabled
            if (Extension.spinningAnimation == null || !Extension.spinningAnimation.enabled)
                return -1f; // Use default CE behavior
                
            float rpm = GetMaxRPM();
            if (rpm > 0f)
            {
                // 3600 ticks per minute (60 * 60)
                // Result must be at least 1 tick
                return Mathf.Max(1f, 3600f / rpm);
            }
            return -1f; // Indicates no override
        }

        public override IEnumerable<Gizmo> CompGetGizmosExtra()
        {
            foreach (var gizmo in base.CompGetGizmosExtra())
                yield return gizmo;

            // RPM Gizmo
            if (Extension.maxRPMs != null && Extension.maxRPMs.Count > 1)
            {
                yield return new Command_Action
                {
                    defaultLabel = "AMC_RPM_Label".TranslateExact(GetMaxRPM()),
                    defaultDesc = "AMC_RPM_Desc".Translate(),
                    icon = ContentFinder<Texture2D>.Get($"UI/Buttons/AMC_maxRPM_{GetMaxRPM()}", true) ?? AMCTextures.Missing,
                    action = () =>
                    {
                        selectedRPMIndex = (selectedRPMIndex + 1) % Extension.maxRPMs.Count;
                        // Update current RPM if already spinning
                        if (isCyclingMode || spinningState == SpinningState.AtSpeed)
                        {
                            currentRPM = GetMaxRPM();
                        }
                    }
                };
            }

            // Burst Count Gizmo: always shown; it only works in a burst mode (the plan's Item 4; CE's Auto or Burst, the
            // kernel's AutoFire) and with Continuous Firing off. Outside those it stays in place, disabled, with the reason.
            if (Extension.selectableBurstCounts != null && Extension.selectableBurstCounts.Count > 1)
            {
                var sprayComp = parent?.TryGetComp<CompTurretSprayDiscipline>();

                var burstCmd = new Command_Action
                {
                    defaultLabel = "AMC_BurstCount_Label".Translate(GetCurrentBurstCount()),
                    defaultDesc = "AMC_BurstCount_Desc".Translate(),
                    icon = ContentFinder<Texture2D>.Get($"UI/Buttons/AMC_burstCount_{GetCurrentBurstCount()}", true) ?? AMCTextures.Missing,
                    action = () =>
                    {
                        if (BurstCountLockReason() != null)
                            return;
                        selectedBurstCountIndex = (selectedBurstCountIndex + 1) % Extension.selectableBurstCounts.Count;
                    }
                };

                string lockReason = BurstCountLockReason();
                if (lockReason != null)
                {
                    burstCmd.Disable(lockReason.Translate());
                }

                yield return burstCmd;
            }
        }

        /// <summary>
        /// The key of the reason the burst count cannot be changed now, or null when it can: the gun is not in a burst
        /// fire mode, or Continuous Firing holds the burst.
        /// </summary>
        public string BurstCountLockReason()
        {
            if (!BurstFireMode())
            {
                return "AMC_BurstCount_DisabledFireMode";
            }

            var sprayComp = parent?.TryGetComp<CompTurretSprayDiscipline>();
            if (sprayComp != null && sprayComp.sprayDisciplineEnabled)
            {
                return "AMC_BurstCount_DisabledContinuousFiring";
            }

            return null;
        }


        /// <summary>True when the turret's gun is in a backend burst mode: CE's Auto or Burst, the kernel's AutoFire.</summary>
        private bool BurstFireMode()
        {
            object comp = parent?.GetType().GetProperty("CompFireModes")?.GetValue(parent, null);
            if (comp == null)
            {
                return true;
            }

            string mode = comp.GetType().GetProperty("CurrentFireMode")?.GetValue(comp, null)?.ToString();
            return Backend.IsCE ? mode == "AutoFire" || mode == "BurstFire" : mode == "AutoFire";
        }

        /// <summary>
        /// Checks if Combat Extended is loaded and this is a CE turret.
        /// </summary>
        public bool IsCETurret 
        { 
            get 
            { 
                if (turret == null) return false;
                var typeName = turret.GetType().Name;
                return typeName.Contains("CE") || typeName.Contains(Backend.Namespace);
            } 
        }

        /// <summary>
        /// Gets CE turret top if available, otherwise null.
        /// </summary>
        public object CETurretTop
        {
            get
            {
                if (turret == null) return null;
                
                // For Combat Extended, the turret top is stored as a FIELD, not a property
                // Try fields first (most common for CE turrets)
                var fieldNames = new[] { "top", "Top", "turretTop", "TurretTop", "gunTop", "GunTop" };
                var bindingFlags = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic;
                
                foreach (var fieldName in fieldNames)
                {
                    var topField = turret.GetType().GetField(fieldName, bindingFlags);
                    if (topField != null)
                    {
                        try
                        {
                            var value = topField.GetValue(turret);
                            if (value != null)
                            {
                                string debugKey = $"TURRETTOP_FIELD_{fieldName}_{turret.GetType().Name}";
                                if (!loggedTypes.Contains(debugKey))
                                {
                                    loggedTypes.Add(debugKey);
                                    AMCLogger.LogTurretBarrel($" Found turret top via field '{fieldName}': {value.GetType().Name}");
                                }
                                return value;
                            }
                        }
                        catch (Exception ex)
                        {
                            string errorKey = $"TURRETTOP_ERROR_{fieldName}";
                            if (!loggedTypes.Contains(errorKey))
                            {
                                loggedTypes.Add(errorKey);
                                AMCLogger.LogTurretBarrel($" Error reading field '{fieldName}': {ex.Message}");
                            }
                        }
                    }
                }
                
                // Fallback: Try properties (for vanilla or other mods)
                var propertyNames = new[] { "top", "Top", "turretTop", "TurretTop", "gunTop", "GunTop" };
                foreach (var propName in propertyNames)
                {
                    var topProperty = turret.GetType().GetProperty(propName);
                    if (topProperty != null)
                    {
                        try
                        {
                            var value = topProperty.GetValue(turret);
                            if (value != null)
                            {
                                string debugKey = $"TURRETTOP_PROP_{propName}_{turret.GetType().Name}";
                                if (!loggedTypes.Contains(debugKey))
                                {
                                    loggedTypes.Add(debugKey);
                                    AMCLogger.LogTurretBarrel($" Found turret top via property '{propName}': {value.GetType().Name}");
                                }
                                return value;
                            }
                        }
                        catch { }
                    }
                }
                
                // Debug: Log all available fields if we couldn't find it
                string debugKey2 = $"TURRETTOP_SEARCH_{turret.GetType().Name}";
                if (!loggedTypes.Contains(debugKey2))
                {
                    loggedTypes.Add(debugKey2);
                    var allFields = turret.GetType().GetFields(bindingFlags)
                        .Select(f => $"{f.Name} ({f.FieldType.Name})").ToList();
                    AMCLogger.LogTurretBarrel($" Could not find turret top field for {turret.GetType().Name}.\n" +
                        $"Available fields ({allFields.Count}): {string.Join(", ", allFields.Take(30))}");
                }
                
                return null;
            }
        }

        /// <summary>
        /// Gets the barrel extension configuration.
        /// </summary>
        public TurretBarrelExtension Extension
        {
            get
            {
                extension ??= Props.GetEffectiveExtension(parent.def);
                return extension;
            }
        }

        /// <summary>
        /// Resolves the custom barrel shot height (in vertical cells) for a given turret or weapon caster.
        /// Returns <= 0f if no custom barrelHeight is configured.
        /// </summary>
        public static float GetCustomBarrelHeight(Thing caster, Thing equipment = null)
        {
            if (caster != null)
            {
                var barrelComp = caster.TryGetComp<CompTurretBarrel>();
                if (barrelComp?.Extension != null && barrelComp.Extension.barrelHeight > 0f)
                {
                    return barrelComp.Extension.barrelHeight;
                }

                var ext = caster.def?.GetModExtension<TurretBarrelExtension>();
                if (ext != null && ext.barrelHeight > 0f)
                {
                    return ext.barrelHeight;
                }

                if (caster.ParentHolder is Thing parentThing)
                {
                    var parentComp = parentThing.TryGetComp<CompTurretBarrel>();
                    if (parentComp?.Extension != null && parentComp.Extension.barrelHeight > 0f)
                    {
                        return parentComp.Extension.barrelHeight;
                    }

                    var parentExt = parentThing.def?.GetModExtension<TurretBarrelExtension>();
                    if (parentExt != null && parentExt.barrelHeight > 0f)
                    {
                        return parentExt.barrelHeight;
                    }
                }
            }

            if (equipment != null)
            {
                var eqExt = equipment.def?.GetModExtension<TurretBarrelExtension>();
                if (eqExt != null && eqExt.barrelHeight > 0f)
                {
                    return eqExt.barrelHeight;
                }
            }

            if (caster is Building_TurretGun btg && btg.gun != null)
            {
                var gunExt = btg.gun.def?.GetModExtension<TurretBarrelExtension>();
                if (gunExt != null && gunExt.barrelHeight > 0f)
                {
                    return gunExt.barrelHeight;
                }
            }

            return -1f;
        }

        /// <summary>
        /// Initialize the component.
        /// Note: Graphics initialization is deferred to PostSpawnSetup or first draw
        /// to avoid loading graphics off the main thread during save loading.
        /// </summary>
        public override void Initialize(CompProperties props)
        {
            base.Initialize(props);
            // Don't initialize graphics here - Initialize() can be called during save loading off the main thread
        }

        /// <summary>
        /// Initialize graphics. Called lazily when first needed for drawing.
        /// Only initializes when on the main thread (during drawing).
        /// This prevents "Attempted to load a graphic off the main thread" errors.
        /// </summary>
        private void InitializeGraphics()
        {
            // Safety checks - ensure parent is spawned and in a map
            // Drawing methods (PostDraw, DrawBarrelNow) are guaranteed to run on main thread
            if (parent == null || !parent.Spawned || parent.Map == null || Find.CurrentMap == null)
            {
                return; // Not safe to load graphics yet
            }

            // Initialize barrel graphics (only if not already initialized)
            if (Extension.barrelGraphic != null && barrelGraphic == null)
            {
                try
                {
                    barrelGraphic = Extension.barrelGraphic.Graphic;
                    if (barrelGraphic != null)
                    {
                        barrelMaterial = barrelGraphic.MatSingle;
                    }
                }
                catch (Exception ex)
                {
                    AMCLogger.LogTurretBarrel($" Error initializing graphics for {parent?.def?.defName ?? "unknown"}: {ex.Message}");
                }
            }

            // Initialize under-barrel graphic (only if not already initialized)
            if (Extension.underBarrelGraphic != null && underBarrelGraphic == null)
            {
                try
                {
                    AMCLogger.LogTurretBarrel($" Attempting to initialize under-barrel graphic for {parent?.def?.defName ?? "unknown"}. TexPath: {Extension.underBarrelGraphic.texPath}");
                    underBarrelGraphic = Extension.underBarrelGraphic.Graphic;
                    if (underBarrelGraphic != null)
                    {
                        underBarrelMaterial = underBarrelGraphic.MatSingle;
                        AMCLogger.LogTurretBarrel($" Successfully initialized under-barrel graphic for {parent?.def?.defName ?? "unknown"}");
                    }
                    else
                    {
                        AMCLogger.LogTurretBarrel($" Under-barrel graphic is null after loading for {parent?.def?.defName ?? "unknown"}");
                    }
                }
                catch (Exception ex)
                {
                    AMCLogger.LogTurretBarrel($" Error initializing under-barrel graphics for {parent?.def?.defName ?? "unknown"}: {ex.Message}");
                }
            }
        }

        /// <summary>
        /// Called after the parent thing is spawned or loaded.
        /// Note: Graphics initialization is deferred to drawing methods to avoid
        /// loading graphics off the main thread during save loading.
        /// </summary>
        public override void PostSpawnSetup(bool respawningAfterLoad)
        {
            base.PostSpawnSetup(respawningAfterLoad);
            // Don't initialize graphics here - PostSpawnSetup can run during
            // Map.FinalizeLoading() on a background thread. Graphics will be
            // initialized lazily when first drawn (guaranteed to be on main thread).
            
            // Initialize per-barrel firing state array
            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            if (barrelFiringTicksRemaining == null || barrelFiringTicksRemaining.Length != barrelCount)
            {
                barrelFiringTicksRemaining = new int[barrelCount];
            }
            
            // Initialize per-barrel recoil state array
            if (barrelRecoilTicksRemaining == null || barrelRecoilTicksRemaining.Length != barrelCount)
            {
                barrelRecoilTicksRemaining = new int[barrelCount];
                barrelRecoilDistance = new float[barrelCount];
            }

            // Initialize spinning animation state
            if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
            {
                isCyclingMode = Extension.spinningAnimation.animationMode == "Cycling";
                
                if (!isCyclingMode)
                {
                    if (!respawningAfterLoad)
                    {
                        spinningState = SpinningState.Idle;
                        currentRPM = 0f;
                    }
                    warmupTime = GetWarmupTimeFromVerb();
                }
                else
                {
                    // Cycling mode: simple initialization
                    currentRPM = 0f;
                }
            }

            InitializeSoundDefs();
        }

        /// <summary>
        /// Resolves all configured SoundDefs for spinning and firing audio systems.
        /// </summary>
        private void InitializeSoundDefs()
        {
            if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled && !isCyclingMode)
            {
                if (!string.IsNullOrEmpty(Extension.spinningAnimation.spinUpSound))
                {
                    spinUpSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.spinningAnimation.spinUpSound);
                }
                if (!string.IsNullOrEmpty(Extension.spinningAnimation.spinDownSound))
                {
                    spinDownSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.spinningAnimation.spinDownSound);
                }
                if (!string.IsNullOrEmpty(Extension.spinningAnimation.drySpinLoopSound))
                {
                    drySpinLoopSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.spinningAnimation.drySpinLoopSound);
                }
                if (!string.IsNullOrEmpty(Extension.spinningAnimation.drySpinDownSound))
                {
                    drySpinDownSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.spinningAnimation.drySpinDownSound);
                }
            }

            if (Extension.firingAnimation != null)
            {
                if (!string.IsNullOrEmpty(Extension.firingAnimation.startBurstSound))
                {
                    startBurstSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.firingAnimation.startBurstSound);
                }
                if (!string.IsNullOrEmpty(Extension.firingAnimation.burstSound))
                {
                    burstSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.firingAnimation.burstSound);
                }
                if (!string.IsNullOrEmpty(Extension.firingAnimation.endBurstSound))
                {
                    endBurstSoundDef = DefDatabase<SoundDef>.GetNamedSilentFail(Extension.firingAnimation.endBurstSound);
                }
            }
        }

        /// <summary>
        /// Called when component is despawned. Clean up sound sustainers.
        /// </summary>
        public override void PostDeSpawn(Map map, DestroyMode mode = DestroyMode.Vanish)
        {
            base.PostDeSpawn(map, mode);
            StopBurstSound();
            StopDrySpinLoopSound();
            StopOneShotSound(spinUpSoundDef);
            StopOneShotSound(spinDownSoundDef);
            StopOneShotSound(drySpinDownSoundDef);
            StopOneShotSound(startBurstSoundDef);
            StopOneShotSound(endBurstSoundDef);
            isFiringBurst = false;
            burstLoopDelayTicksRemaining = 0;
            externalBurstHoldTicks = 0;
            externalBurstActive = false;
            externalWarmupTicksLeft = 0;
            externalRemainingTraverseSeconds = 0f;
            hasFiredThisSpinCycle = false;
        }

        /// <summary>
        /// Drives pre-spin warmup and dry-spin audio when an external controller (such as Standalone CIWS interception)
        /// warms up or slews onto an air target without setting <c>CurrentTarget</c> or <c>burstWarmupTicksLeft</c>.
        /// </summary>
        public void NotifyExternalWarmupTick(int warmupTicksLeft, float remainingTraverseSeconds = 0f)
        {
            externalWarmupTicksLeft = Mathf.Max(0, warmupTicksLeft);
            externalRemainingTraverseSeconds = Mathf.Max(0f, remainingTraverseSeconds);
        }

        /// <summary>
        /// Clears any active external CIWS warmup state (triggering dry spin-down if no burst was fired).
        /// </summary>
        public void NotifyExternalWarmupEnded()
        {
            externalWarmupTicksLeft = 0;
            externalRemainingTraverseSeconds = 0f;
        }

        /// <summary>
        /// Drives full rotary spin-up, muzzle flash, and burst audio sustainers when an external controller
        /// (such as Standalone CIWS interception) fires bursts without <c>AttackVerb.state == VerbState.Bursting</c>.
        /// </summary>
        public void NotifyExternalBurstShot(int holdTicks = 4)
        {
            externalWarmupTicksLeft = 0;
            externalRemainingTraverseSeconds = 0f;
            externalBurstActive = true;
            externalBurstHoldTicks = Mathf.Max(externalBurstHoldTicks, Mathf.Max(1, holdTicks));
            TriggerFiring();
        }

        /// <summary>
        /// Immediately concludes an external CIWS burst and plays end-of-burst / spin-down audio.
        /// Never interrupts standard ground-verb bursts (<c>AttackVerb.state == VerbState.Bursting</c>).
        /// </summary>
        public void NotifyExternalBurstEnded()
        {
            externalWarmupTicksLeft = 0;
            externalRemainingTraverseSeconds = 0f;
            bool wasExternal = externalBurstActive || externalBurstHoldTicks > 0;
            externalBurstActive = false;
            externalBurstHoldTicks = 0;
            if (wasExternal && isFiringBurst)
            {
                OnBurstComplete();
            }
        }

        /// <summary>
        /// Component tick - updates animation state.
        /// </summary>
        public override void CompTick()
        {
            base.CompTick();

            if (externalBurstHoldTicks > 0)
            {
                externalBurstHoldTicks--;
            }

            if (isFiringBurst)
            {
                if (CheckTurretIsActive() && IsTurretVerbBursting())
                {
                    StopDrySpinLoopSound();

                    if (burstLoopDelayTicksRemaining > 0)
                    {
                        burstLoopDelayTicksRemaining--;
                        if (burstLoopDelayTicksRemaining <= 0)
                        {
                            // Stop StartBurst one-shot as BurstLoop takes over to prevent overlap
                            StopOneShotSound(startBurstSoundDef);
                            StartBurstLoopSustainer();
                        }
                    }
                }
                else
                {
                    // Burst ended or was interrupted without OnBurstComplete being called yet
                    OnBurstComplete();
                }
            }
            else
            {
                if (burstSoundSustainer != null)
                {
                    StopBurstSound();
                }

                // Manage pre-spin warmup and dry-spin interruption lifecycle
                if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled && !isCyclingMode)
                {
                    int warmupTicksLeft = GetTurretWarmupTicksLeft();
                    bool isWarmingUp = warmupTicksLeft > 0 && CheckTurretIsActive();
                    if (isWarmingUp)
                    {
                        if (Extension.spinningAnimation.preSpinOnWarmup &&
                            (spinningState == SpinningState.Idle || spinningState == SpinningState.SpinningDown) &&
                            CanStartWarmupPreSpin(warmupTicksLeft))
                        {
                            StartWarmupPreSpin();
                        }
                    }
                    else
                    {
                        if (spinningState == SpinningState.SpinningUp || spinningState == SpinningState.AtSpeed)
                        {
                            BeginSpinDown();
                        }
                    }
                }
            }

            UpdateRecoil();
            UpdateSpinning();
            UpdateFiringAnimation();
            
            // Log rotation changes if enabled
            LogRotationChanges();
        }
        
        /// <summary>
        /// Logs turret rotation changes when logRotation setting is enabled.
        /// Only logs when rotation changes by at least 0.5° to avoid spam.
        /// </summary>
        private void LogRotationChanges()
        {
            var settings = TurretBarrelAnimationMod.settings;
            if (settings == null || !settings.logRotation)
                return;
            
            ticksSinceLastRotationLog++;
            
            // Only check rotation every 30 ticks (0.5 seconds) to reduce overhead
            if (ticksSinceLastRotationLog < 30)
                return;
                
            ticksSinceLastRotationLog = 0;
            
            float currentRotation = GetCurrentBarrelRotation();
            float rotationDelta = Mathf.Abs(currentRotation - lastLoggedRotation);
            
            // Only log if rotation changed by at least 0.5 degrees
            if (rotationDelta >= 0.5f)
            {
                AMCLogger.LogRotation(
                    $"{parent.LabelCap} at ({parent.Position.x}, {parent.Position.z}) | " +
                    $"Rotation: {currentRotation:F1}° (Δ{rotationDelta:F1}°)"
                );
                lastLoggedRotation = currentRotation;
            }
        }

        /// <summary>
        /// Draw the barrel component.
        /// If drawOnTop is false, draws below turret top with negative offset.
        /// If drawOnTop is true, drawing is handled by Harmony patch (on top of turret top).
        /// </summary>
        public override void PostDraw()
        {
            base.PostDraw();

            // Ensure graphics are initialized (safety check for save/load issues)
            InitializeGraphics();

            if (!ShouldDraw())
                return;

            // Only draw here if drawOnTop is false (draw below turret top)
            // If drawOnTop is true, the Harmony patch will handle drawing on top
            if (!Extension.drawOnTop)
            {
                DrawBarrel();
            }
        }

        /// <summary>
        /// Public method to draw the barrel. Called by Harmony patch when drawOnTop is true.
        /// </summary>
        public void DrawBarrelNow()
        {
            // Ensure graphics are initialized (safety check for save/load issues)
            InitializeGraphics();

            if (!ShouldDraw())
                return;

            // DrawBarrel() already includes flash drawing, so just call it
            DrawBarrel();
        }

        /// <summary>
        /// Trigger recoil animation.
        /// For sequential firing, triggers recoil for the barrel that just fired.
        /// For simultaneous firing, triggers recoil for all barrels.
        /// If recoil is already in progress, handles rapid-fire scenarios.
        /// </summary>
        public void TriggerRecoil()
        {
            if (Extension.recoilAnimation == null)
                return;

            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            
            // Ensure per-barrel recoil arrays are initialized
            if (barrelRecoilTicksRemaining == null || barrelRecoilTicksRemaining.Length != barrelCount)
            {
                barrelRecoilTicksRemaining = new int[barrelCount];
                barrelRecoilDistance = new float[barrelCount];
            }

            if (Extension.sequentialFiring && barrelCount > 1)
            {
                // Sequential firing: trigger recoil for the barrel that just fired
                // The barrel that fired is the one BEFORE currentSequentialBarrel (since it increments after firing)
                int barrelThatFired = (currentSequentialBarrel - 1 + barrelCount) % barrelCount;
                TriggerRecoilForBarrel(barrelThatFired);
            }
            else
            {
                // Simultaneous firing: trigger recoil for all barrels
                for (int i = 0; i < barrelCount; i++)
                {
                    TriggerRecoilForBarrel(i);
                }
                
                // Legacy support: also update global recoil for backwards compatibility
                TriggerRecoilLegacy();
            }
        }

        /// <summary>
        /// Trigger recoil animation for a specific barrel.
        /// </summary>
        private void TriggerRecoilForBarrel(int barrelIndex)
        {
            if (Extension.recoilAnimation == null)
                return;

            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            if (barrelIndex < 0 || barrelIndex >= barrelCount)
                return;

            // Ensure arrays are initialized
            if (barrelRecoilTicksRemaining == null || barrelRecoilTicksRemaining.Length != barrelCount)
            {
                barrelRecoilTicksRemaining = new int[barrelCount];
                barrelRecoilDistance = new float[barrelCount];
            }

            // If no recoil is active for this barrel, start fresh
            if (barrelRecoilTicksRemaining[barrelIndex] <= 0)
            {
                barrelRecoilTicksRemaining[barrelIndex] = Extension.recoilAnimation.TotalDuration;
                return;
            }

            // Recoil is already active - handle rapid-fire scenario
            // Simplified approach: Always ensure the barrel completes a full recoil cycle to maxDistance and back
            float totalDuration = Extension.recoilAnimation.TotalDuration;
            float currentProgress = 1f - (float)barrelRecoilTicksRemaining[barrelIndex] / totalDuration;
            float recoilPhaseProgress = (float)Extension.recoilAnimation.recoilDuration / totalDuration;

            // Debug: Log rapid fire scenario
            string rapidFireKey = $"RAPID_FIRE_{parent.def.defName}_BARREL_{barrelIndex}";
            if (!loggedTypes.Contains(rapidFireKey))
            {
                loggedTypes.Add(rapidFireKey);
                //Log.Message($"[Rapid Fire Debug] {parent.def.defName} barrel {barrelIndex}: currentProgress={currentProgress:F3}, recoilPhaseProgress={recoilPhaseProgress:F3}");
            }

            // Always restart the full recoil cycle
            // This ensures each shot triggers the complete motion to maxDistance and back
            barrelRecoilTicksRemaining[barrelIndex] = Extension.recoilAnimation.TotalDuration;

            // Note: This simplified approach means rapid firing will restart the animation
            // The barrel will move toward maxDistance following the curve, regardless of current position
        }

        /// <summary>
        /// Legacy recoil trigger for backwards compatibility (single barrel).
        /// </summary>
        private void TriggerRecoilLegacy()
        {
            if (Extension.recoilAnimation == null)
                return;

            if (recoilTicksRemaining <= 0)
            {
                recoilTicksRemaining = Extension.recoilAnimation.TotalDuration;
                return;
            }

            float totalDuration = Extension.recoilAnimation.TotalDuration;
            float currentProgress = 1f - (float)recoilTicksRemaining / totalDuration;
            float recoilPhaseProgress = (float)Extension.recoilAnimation.recoilDuration / totalDuration;
            
            float currentDistanceMultiplier = Extension.recoilAnimation.recoilCurve.Evaluate(currentProgress);
            float currentDistance = Extension.recoilAnimation.maxDistance * currentDistanceMultiplier;
            
            if (currentProgress < recoilPhaseProgress)
            {
                recoilTicksRemaining = Extension.recoilAnimation.TotalDuration;
            }
            else
            {
                float targetProgress = recoilPhaseProgress;
                float closestDistance = float.MaxValue;
                
                for (float testProgress = 0f; testProgress <= recoilPhaseProgress; testProgress += 0.005f)
                {
                    float testMultiplier = Extension.recoilAnimation.recoilCurve.Evaluate(testProgress);
                    float testDistance = Extension.recoilAnimation.maxDistance * testMultiplier;
                    float distanceDiff = Mathf.Abs(testDistance - currentDistance);
                    
                    if (distanceDiff < closestDistance)
                    {
                        closestDistance = distanceDiff;
                        targetProgress = testProgress;
                    }
                }
                
                float remainingRecoilProgress = recoilPhaseProgress - targetProgress;
                int ticksToMaxDistance = Mathf.CeilToInt(remainingRecoilProgress * totalDuration);
                
                if (ticksToMaxDistance < 1)
                    ticksToMaxDistance = 1;
                
                recoilTicksRemaining = ticksToMaxDistance + Extension.recoilAnimation.returnDuration;
            }
        }

        /// <summary>
        /// Called when turret warmup starts.
        /// Handles spinning animation state transitions.
        /// </summary>
        public virtual void OnWarmupStarted()
        {
            ResetShotAccumulator();
            
            if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
            {
                if (isCyclingMode)
                {
                    // Cycling mode: start rotation immediately
                    currentRPM = GetMaxRPM();
                }
                else if (Extension.spinningAnimation.preSpinOnWarmup)
                {
                    int warmupTicksLeft = GetTurretWarmupTicksLeft();
                    if (CanStartWarmupPreSpin(warmupTicksLeft))
                    {
                        StartWarmupPreSpin();
                    }
                }
            }
        }

        /// <summary>
        /// Begins the RPM-based pre-spin sequence and plays the spin-up sound.
        /// </summary>
        private void StartWarmupPreSpin()
        {
            if (spinningState == SpinningState.Idle || spinningState == SpinningState.SpinningDown)
            {
                hasFiredThisSpinCycle = false;
                spinningState = SpinningState.SpinningUp;
                StopDrySpinLoopSound();
                StopOneShotSound(spinDownSoundDef);
                StopOneShotSound(drySpinDownSoundDef);
                PlaySpinUpSound();
            }
        }

        /// <summary>
        /// Returns true if the remaining warmup timer (including NonSnap turret alignment) is within the pre-spin threshold (< 1 second by default).
        /// </summary>
        private bool CanStartWarmupPreSpin(int warmupTicksLeft)
        {
            if (Extension.spinningAnimation == null || !Extension.spinningAnimation.preSpinOnWarmup)
                return false;

            float maxStartSec = Extension.spinningAnimation.preSpinWarmupMaxSeconds;
            if (maxStartSec <= 0f)
                return true;

            int maxStartTicks = Mathf.RoundToInt(maxStartSec * 60f);

            // 1. Check turret burstWarmupTicksLeft (< 60 ticks for < 1.0s)
            if (warmupTicksLeft >= maxStartTicks)
                return false;

            // 2. For NonSnap turrets, CE holds burstWarmupTicksLeft at 1 while slewing to the target.
            // Ensure remaining physical slewing time is also < maxStartSec so the barrel doesn't spin up early during long rotations.
            if (externalWarmupTicksLeft > 0)
            {
                if (externalRemainingTraverseSeconds >= maxStartSec)
                    return false;
            }
            else if (Turret is CEBackend.Building_TurretGunCE ceTurret && ceTurret.NonSnap && ceTurret.CurrentTarget.IsValid)
            {
                float estTraverseSec = EstimateRemainingTraverseSeconds(ceTurret);
                if (estTraverseSec >= maxStartSec)
                    return false;
            }

            return true;
        }

        private float EstimateRemainingTraverseSeconds(CEBackend.Building_TurretGunCE ceTurret)
        {
            float absAngle = Mathf.Abs(ceTurret.DeltaAngle);
            if (absAngle <= 0.1f)
                return 0f;

            var prioComp = parent?.TryGetComp<CompTurretPrioritizeClosest>();
            if (prioComp != null)
            {
                return prioComp.EstimateTraverseTimeSeconds(ceTurret, absAngle);
            }

            float maxSpeedDegPerTick = ceTurret.NonSnapExtension != null ? Mathf.Max(0.01f, ceTurret.NonSnapExtension.speed) : 2.0f;
            float accelDegPerTickSq = TurretTrackingUtility.GetAngularAcceleration(ceTurret, out _, out _);
            float critAngle = (maxSpeedDegPerTick * maxSpeedDegPerTick) / Mathf.Max(0.0001f, accelDegPerTickSq);
            float traverseTicks = absAngle <= critAngle
                ? 2f * Mathf.Sqrt(absAngle / Mathf.Max(0.0001f, accelDegPerTickSq))
                : (absAngle / maxSpeedDegPerTick) + (maxSpeedDegPerTick / Mathf.Max(0.0001f, accelDegPerTickSq));
            return traverseTicks / 60f;
        }

        /// <summary>
        /// Called when turret warmup completes successfully.
        /// Handles spinning animation state transitions.
        /// </summary>
        public virtual void OnWarmupComplete()
        {
            // Note: Actual transition to firing state and AtSpeed is handled in TriggerFiring()
            // when a projectile is actually fired, so aborted 0-shot bursts preserve dry-spin state.
        }

        /// <summary>
        /// Called when turret warmup is interrupted.
        /// Handles spinning animation state transitions.
        /// </summary>
        public virtual void OnWarmupInterrupted()
        {
            EndBurstAudioSequence();

            if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
            {
                if (isCyclingMode)
                {
                    // Cycling mode: stop rotation immediately
                    currentRPM = 0f;
                }
                else
                {
                    // RPMBased mode: transition to SpinningDown state
                    if (spinningState == SpinningState.SpinningUp || spinningState == SpinningState.AtSpeed)
                    {
                        BeginSpinDown();
                    }
                }
            }
        }

        /// <summary>
        /// Test method to verify recoil behavior with rapid firing.
        /// Call this to test if recoil reaches maxDistance even with fast firing rates.
        /// </summary>
        public void TestRapidRecoil()
        {
            Log.Message($"[Recoil Test] Testing rapid recoil for {parent.def.defName}");
            Log.Message($"[Recoil Test] maxDistance: {Extension.recoilAnimation?.maxDistance ?? 0f}");
            Log.Message($"[Recoil Test] recoilDuration: {Extension.recoilAnimation?.recoilDuration ?? 0}");
            Log.Message($"[Recoil Test] returnDuration: {Extension.recoilAnimation?.returnDuration ?? 0}");
            Log.Message($"[Recoil Test] TotalDuration: {Extension.recoilAnimation?.TotalDuration ?? 0}");
            Log.Message($"[Recoil Test] useRecoilCurve: {Extension.recoilAnimation?.useRecoilCurve ?? false}");
        }

        /// <summary>
        /// Trigger firing animation.
        /// Handles both sequential (one barrel at a time) and simultaneous (all barrels) firing.
        /// </summary>
        public void TriggerFiring()
        {
            try
            {
                hasFiredThisSpinCycle = true;
                StopOneShotSound(spinUpSoundDef);
                StopOneShotSound(spinDownSoundDef);
                StopOneShotSound(drySpinDownSoundDef);
                StopDrySpinLoopSound();

                // Ensure barrel is at full speed when firing starts (for both pre-spin and instant-burst rotary systems)
                if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
                {
                    currentRPM = GetMaxRPM();
                    if (!isCyclingMode)
                    {
                        spinningState = SpinningState.AtSpeed;
                    }
                }

                if (Extension.firingAnimation != null && Extension.firingAnimation.enabled)
                {
                    int barrelCount = Mathf.Max(1, Extension.barrelAmount);
                    
                    // Ensure per-barrel array is initialized
                    if (barrelFiringTicksRemaining == null || barrelFiringTicksRemaining.Length != barrelCount)
                    {
                        barrelFiringTicksRemaining = new int[barrelCount];
                    }
                    if (barrelFiringRotation == null || barrelFiringRotation.Length != barrelCount)
                    {
                        barrelFiringRotation = new float[barrelCount];
                    }

                    // Start burst audio sequence on first shot of burst
                    if (!isFiringBurst)
                    {
                        isFiringBurst = true;
                        StartBurstAudioSequence();
                    }
                    else if (burstLoopDelayTicksRemaining <= 0 && burstSoundDef != null && burstSoundSustainer == null)
                    {
                        StartBurstLoopSustainer();
                    }

                    float shotRotation = GetCurrentBarrelRotation();

                    // Trigger firing animation and recoil for each barrel that fires
                    if (Extension.sequentialFiring && barrelCount > 1)
                    {
                        // Sequential firing: only the current barrel fires
                        barrelFiringTicksRemaining[currentSequentialBarrel] = Extension.firingAnimation.durationTicks;
                        barrelFiringRotation[currentSequentialBarrel] = shotRotation;

                        // Spawn muzzle flash effect for this barrel only
                        if (!string.IsNullOrEmpty(Extension.firingAnimation.muzzleFlashEffect))
                        {
                            SpawnMuzzleFlashEffectForBarrel(currentSequentialBarrel);
                        }

                        // Trigger recoil for this barrel
                        if (Extension.recoilAnimation != null)
                        {
                            TriggerRecoilForBarrel(currentSequentialBarrel);
                        }

                        // Move to next barrel for next trigger
                        currentSequentialBarrel = (currentSequentialBarrel + 1) % barrelCount;
                    }
                    else
                    {
                        // Simultaneous firing: all barrels fire together
                        for (int i = 0; i < barrelCount; i++)
                        {
                            barrelFiringTicksRemaining[i] = Extension.firingAnimation.durationTicks;
                            barrelFiringRotation[i] = shotRotation;
                        }

                        // Spawn muzzle flash effect for all barrels
                        if (!string.IsNullOrEmpty(Extension.firingAnimation.muzzleFlashEffect))
                        {
                            for (int i = 0; i < barrelCount; i++)
                            {
                                SpawnMuzzleFlashEffectForBarrel(i);
                            }
                        }

                        // Trigger recoil for all barrels
                        if (Extension.recoilAnimation != null)
                        {
                            for (int i = 0; i < barrelCount; i++)
                            {
                                TriggerRecoilForBarrel(i);
                            }
                        }
                    }
                    
                    // Legacy support: keep old firingTicksRemaining for backwards compatibility
                    firingTicksRemaining = Extension.firingAnimation.durationTicks;
                    
                    // Debug: Log firing trigger
                    string triggerDebugKey = $"TRIGGER_{parent.def.defName}";
                    if (!loggedTypes.Contains(triggerDebugKey))
                    {
                        loggedTypes.Add(triggerDebugKey);
                    }
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[Barrel Animation] Error in TriggerFiring for {parent?.def?.defName ?? "unknown"}: {ex}");
            }
        }

        /// <summary>
        /// Called when turret burst completes.
        /// Handles spinning animation state transitions for RPMBased mode and end-of-burst audio.
        /// </summary>
        public virtual void OnBurstComplete()
        {
            externalBurstActive = false;
            externalBurstHoldTicks = 0;
            EndBurstAudioSequence();

            if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
            {
                if (!isCyclingMode)
                {
                    // RPMBased mode: ALWAYS spin down after burst completes
                    if (spinningState == SpinningState.AtSpeed || spinningState == SpinningState.SpinningUp)
                    {
                        BeginSpinDown();
                    }
                }
                else
                {
                    currentRPM = 0f;
                }
            }
        }

        /// <summary>
        /// Spawns the configured muzzle flash effect at the barrel tip position.
        /// </summary>
        private void SpawnMuzzleFlashEffect()
        {
            // For single barrel, use barrel index 0
            SpawnMuzzleFlashEffectForBarrel(0);
        }

        /// <summary>
        /// Spawns the configured muzzle flash effect at the specified barrel's tip position.
        /// </summary>
        private void SpawnMuzzleFlashEffectForBarrel(int barrelIndex)
        {
            try
            {
                if (parent?.Map == null)
                    return;

                // Find the EffecterDef by name
                EffecterDef effectDef = DefDatabase<EffecterDef>.GetNamedSilentFail(Extension.firingAnimation.muzzleFlashEffect);
                if (effectDef == null)
                {
                    Log.Warning($"[Barrel Animation] EffecterDef '{Extension.firingAnimation.muzzleFlashEffect}' not found for {parent.def.defName}");
                    return;
                }

                // Calculate flash position at barrel tip using shot-specific rotation
                float barrelRotation = (barrelFiringRotation != null && barrelIndex < barrelFiringRotation.Length && barrelFiringTicksRemaining != null && barrelIndex < barrelFiringTicksRemaining.Length && barrelFiringTicksRemaining[barrelIndex] > 0)
                    ? barrelFiringRotation[barrelIndex]
                    : GetCurrentBarrelRotation();
                float angleRad = barrelRotation * Mathf.Deg2Rad;
                
                Vector3 barrelOffset = GetCurrentBarrelOffset();
                
                // Calculate forward direction (barrel facing direction)
                Vector3 forwardDirection = new Vector3(
                    Mathf.Sin(angleRad),
                    0f,
                    Mathf.Cos(angleRad)
                );
                
                // Calculate perpendicular direction for barrel spacing (90 degrees clockwise)
                Vector3 perpendicularDirection = new Vector3(
                    Mathf.Cos(angleRad),  // Perpendicular to forward
                    0f,
                    -Mathf.Sin(angleRad)  // Perpendicular to forward
                );
                
                // Calculate barrel position offset (for multi-barrel)
                int barrelCount = Mathf.Max(1, Extension.barrelAmount);
                float barrelPositionOffset = GetBarrelPositionOffset(barrelIndex, barrelCount);

                // Debug: Log muzzle flash effect positioning
                string muzzleFlashDebugKey = $"MUZZLE_FLASH_POS_{parent.def.defName}_BARREL_{barrelIndex}";
                if (!loggedTypes.Contains(muzzleFlashDebugKey))
                {
                    loggedTypes.Add(muzzleFlashDebugKey);
                    /*Log.Message($"[Barrel Muzzle Flash Position] {parent.def.defName} barrel {barrelIndex}: " +
                        $"barrelCount={barrelCount}, barrelSpacing={Extension.barrelSpacing}, " +
                        $"barrelPositionOffset={barrelPositionOffset:F3}, " +
                        $"perpendicularDirection=({perpendicularDirection.x:F3}, {perpendicularDirection.y:F3}, {perpendicularDirection.z:F3})"); */
                }

                // Position effect at barrel tip (barrel offset + forward offset + spacing offset)
                float flashDistance = Extension.barrelDrawSize * 0.5f + Extension.firingAnimation.flashOffset;
                Vector3 effectPos = parent.DrawPos + barrelOffset + forwardDirection * flashDistance + perpendicularDirection * barrelPositionOffset;
                
                // Create and trigger the effect
                Effecter effect = new Effecter(effectDef);
                IntVec3 effectCell = effectPos.ToIntVec3();
                TargetInfo target = new TargetInfo(effectCell, parent.Map, false);
                effect.Trigger(target, target);
            }
            catch (Exception ex)
            {
                Log.Error($"[Barrel Animation] Error spawning muzzle flash effect for barrel {barrelIndex} of {parent?.def?.defName ?? "unknown"}: {ex}");
            }
        }

        /// <summary>
        /// Get the current barrel rotation (turret top rotation only, no recoil rotation).
        /// </summary>
        public float GetCurrentBarrelRotation()
        {
            float rotation = 0f;
            bool gotTurretTopRotation = false;
            string debugKey = $"ROTATION_{parent.def.defName}";

            if (Extension.inheritTurretRotation && Turret != null)
            {
                // Debug: Log turret info once
                if (!loggedTypes.Contains(debugKey))
                {
                    loggedTypes.Add(debugKey);
                    AMCLogger.LogTurretBarrel($" Turret: {parent.def.defName}, Turret Type: {Turret.GetType().Name}, " +
                        $"CETurretTop is null: {CETurretTop == null}");
                if (CETurretTop != null)
                {
                        AMCLogger.LogTurretBarrel($" TurretTop Type: {CETurretTop.GetType().FullName}");
                    }
                }
                
                // 0. For NonSnap CE turrets, always read the authoritative physical NonSnapTurretRot first
                // so the barrel graphic, muzzle flash, and smoke never read a transiently snapped top.curRotationInt.
                if (Turret is Building_Turret buildingTurret)
                {
                    float authRot = TurretTrackingUtility.GetAuthoritativeBarrelRotation(buildingTurret);
                    if (!float.IsNaN(authRot))
                    {
                        rotation = authRot;
                        gotTurretTopRotation = true;
                    }
                }

                // Try to get turret top rotation - works with both vanilla and CE turrets
                if (!gotTurretTopRotation && CETurretTop != null)
                {
                    // 1. Try curRotationInt field FIRST (private field on Verse.TurretTop)
                    // This reflects the actual graphic rotation of the turret top and prevents
                    // the CurRotation property from returning live moving target coordinates during mid-burst.
                    var curRotationIntField = CETurretTop.GetType().GetField("curRotationInt", 
                        System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                    if (curRotationIntField != null)
                    {
                        try
                        {
                            var value = curRotationIntField.GetValue(CETurretTop);
                            if (value != null)
                            {
                                rotation = (float)value;
                                gotTurretTopRotation = true;
                            }
                        }
                        catch { }
                    }

                    // 2. Try curRotation field
                    if (!gotTurretTopRotation)
                    {
                        var rotationField = CETurretTop.GetType().GetField("curRotation", 
                            System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                        if (rotationField != null)
                        {
                            try
                            {
                                var value = rotationField.GetValue(CETurretTop);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                }
                            }
                            catch { }
                        }
                    }

                    // 3. Fallback to CurRotation property
                    if (!gotTurretTopRotation)
                    {
                        var curRotationProp = CETurretTop.GetType().GetProperty("CurRotation");
                        if (curRotationProp != null)
                        {
                            try
                            {
                                var value = curRotationProp.GetValue(CETurretTop);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                    
                                    // Debug success
                                    string successKey = $"SUCCESS_{debugKey}";
                                    if (!loggedTypes.Contains(successKey))
                                    {
                                        loggedTypes.Add(successKey);
                                        AMCLogger.LogTurretBarrel($" Successfully reading CurRotation property! Current value: {rotation}°");
                                    }
                                }
                            }
                            catch (Exception ex)
                            {
                                string errorKey = $"ERROR_{debugKey}_CurRotation";
                                if (!loggedTypes.Contains(errorKey))
                                {
                                    loggedTypes.Add(errorKey);
                                    AMCLogger.LogTurretBarrel($" Error reading CurRotation: {ex.Message}");
                                }
                            }
                        }
                    }
                    
                    // If CurRotation didn't work, try alternative property names
                    if (!gotTurretTopRotation)
                    {
                        var altProp = CETurretTop.GetType().GetProperty("curRotation");
                        if (altProp != null)
                        {
                            try
                            {
                                var value = altProp.GetValue(CETurretTop);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                }
                            }
                            catch { }
                        }
                    }
                    
                    // Try field instead of property
                    if (!gotTurretTopRotation)
                    {
                        var rotationField = CETurretTop.GetType().GetField("CurRotation", 
                            System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                        if (rotationField != null)
                        {
                            try
                            {
                                var value = rotationField.GetValue(CETurretTop);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                }
                            }
                            catch { }
                        }
                    }
                    
                    // Try alternative field names
                    if (!gotTurretTopRotation)
                    {
                        var altField = CETurretTop.GetType().GetField("curRotation", 
                            System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                        if (altField != null)
                        {
                            try
                            {
                                var value = altField.GetValue(CETurretTop);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                }
                            }
                            catch { }
                        }
                    }
                    
                    // Try method call if property/field doesn't work
                    if (!gotTurretTopRotation)
                    {
                        var getRotationMethod = CETurretTop.GetType().GetMethod("GetRotation", 
                            System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                        if (getRotationMethod != null && getRotationMethod.GetParameters().Length == 0)
                        {
                            try
                            {
                                var value = getRotationMethod.Invoke(CETurretTop, null);
                                if (value != null)
                                {
                                    rotation = (float)value;
                                    gotTurretTopRotation = true;
                                }
                            }
                            catch { }
                        }
                    }
                    
                    // Debug: Log available members if rotation detection fails (only once per type)
                    if (!gotTurretTopRotation)
                    {
                        var turretTopType = CETurretTop.GetType();
                        string typeName = $"FAILED_{turretTopType.FullName}";
                        
                        // Only log once per type to avoid spam
                        if (!loggedTypes.Contains(typeName))
                        {
                            loggedTypes.Add(typeName);
                            
                            // Log available members to help diagnose rotation detection issues
                            var props = turretTopType.GetProperties().Select(p => $"{p.Name} ({p.PropertyType.Name})").ToList();
                            var fields = turretTopType.GetFields(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance)
                                .Select(f => $"{f.Name} ({f.FieldType.Name})").ToList();
                            
                            AMCLogger.LogTurretBarrel($" Could not get turret top rotation for type {turretTopType.Name}.\n" +
                                $"Properties ({props.Count}): {string.Join(", ", props)}\n" +
                                $"Fields ({fields.Count}): {string.Join(", ", fields.Take(20))}");
                        }
                    }
                }
                
                // Fallback: try to get rotation from turret building itself
                if (!gotTurretTopRotation)
                {
                    // Try to get rotation from turret building (for CE turrets, might be stored here)
                    var turretRotationProp = Turret.GetType().GetProperty("CurRotation");
                    if (turretRotationProp != null)
                    {
                        try
                        {
                            var value = turretRotationProp.GetValue(Turret);
                            if (value != null)
                            {
                                rotation = (float)value;
                                gotTurretTopRotation = true;
                                
                                string successKey = $"SUCCESS_TURRET_{debugKey}";
                                if (!loggedTypes.Contains(successKey))
                                {
                                    loggedTypes.Add(successKey);
                                    AMCLogger.LogTurretBarrel($" Got rotation from Turret.CurRotation: {rotation}°");
                                }
                            }
                        }
                        catch { }
                    }
                }
                
                // Final fallback: use base rotation (for vanilla turrets or if all else fails)
                // This only gives placement rotation, not aiming rotation
                if (!gotTurretTopRotation)
                {
                    rotation = Turret.Rotation.AsAngle;
                    
                    string fallbackKey = $"FALLBACK_{debugKey}";
                    if (!loggedTypes.Contains(fallbackKey))
                    {
                        loggedTypes.Add(fallbackKey);
                        AMCLogger.LogTurretBarrel($" Using fallback base rotation for {parent.def.defName}: {rotation}° (This won't track aiming!)");
                    }
                }
            }

            // Recoil should NOT affect rotation - only position movement
            // Removed: if (Extension.recoilAnimation.affectsRotation) { rotation += currentRecoilAngle; }

            // Debug: Log rotation changes every 60 ticks
            ticksSinceLastRotationLog++;
            if (ticksSinceLastRotationLog >= 60)
            {
                if (Mathf.Abs(rotation - lastLoggedRotation) > 0.1f)
                {
                    AMCLogger.LogTurretBarrel($" {parent.def.defName} rotation changed: {lastLoggedRotation:F1}° → {rotation:F1}°");
                    lastLoggedRotation = rotation;
                }
                ticksSinceLastRotationLog = 0;
            }

            return rotation;
        }

        /// <summary>
        /// Get the current spinning animation frame.
        /// </summary>
        public int GetCurrentSpinFrame()
        {
            if (barrelGraphic is Graphic_Collection collection)
            {
                // Use reflection to access the protected subGraphics array
                var subGraphicsField = typeof(Graphic_Collection).GetField("subGraphics", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                int frameCount = subGraphicsField?.GetValue(collection) is Graphic[] subGraphics ? subGraphics.Length : 0;
                if (frameCount > 0)
                {
                    return Mathf.FloorToInt(currentSpinFrame) % frameCount;
                }
            }
            return 0;
        }

        /// <summary>
        /// Get the current barrel position offset.
        /// The base offset is rotated based on the turret top's current rotation (aiming direction) to ensure proper positioning.
        /// </summary>
        public Vector3 GetCurrentBarrelOffset()
        {
            // Get turret top rotation angle (for rotating the offset)
            // This includes both base rotation and aiming rotation
            float turretTopRotationAngle = GetCurrentBarrelRotation();

            // Rotate the barrel offset based on turret top's current rotation
            // RimWorld uses: X = East/West, Z = North/South
            // Rotation: 0° = North, 90° = East, 180° = South, 270° = West
            // RimWorld rotations are clockwise, so we use clockwise rotation matrix:
            // x' = x*cos(θ) + z*sin(θ)
            // z' = -x*sin(θ) + z*cos(θ)
            float baseAngleRad = turretTopRotationAngle * Mathf.Deg2Rad;
            float cosAngle = Mathf.Cos(baseAngleRad);
            float sinAngle = Mathf.Sin(baseAngleRad);

            Vector3 rotatedOffset = new Vector3(
                Extension.barrelOffset.x * cosAngle + Extension.barrelOffset.z * sinAngle,
                Extension.barrelOffset.y, // Y (vertical) doesn't rotate
                -Extension.barrelOffset.x * sinAngle + Extension.barrelOffset.z * cosAngle
            );

            // Debug: Log offset rotation (only occasionally to avoid spam)
            string offsetDebugKey = $"OFFSET_{parent.def.defName}";
            if (!loggedTypes.Contains(offsetDebugKey))
            {
                loggedTypes.Add(offsetDebugKey);
                AMCLogger.LogTurretBarrel($" Offset rotation for {parent.def.defName}: " +
                    $"Original offset: ({Extension.barrelOffset.x:F2}, {Extension.barrelOffset.y:F2}, {Extension.barrelOffset.z:F2}), " +
                    $"Rotation: {turretTopRotationAngle:F1}°, " +
                    $"Rotated offset: ({rotatedOffset.x:F2}, {rotatedOffset.y:F2}, {rotatedOffset.z:F2})");
            }

            Vector3 offset = rotatedOffset;

            // Recoil offset is now handled per-barrel in DrawBarrel() for all barrel configurations
            // This ensures consistent behavior between single-barrel and multi-barrel turrets

            // Firing animation position offset removed - only muzzle flash is used
            // No position offset or scale transformations from firing animation

            return offset;
        }

        /// <summary>
        /// Get the current barrel scale (legacy, for backwards compatibility).
        /// </summary>
        public float GetCurrentBarrelScale()
        {
            return GetBarrelScale(0);
        }

        /// <summary>
        /// Get the scale for a specific barrel.
        /// Firing animation no longer applies scale - only muzzle flash is shown.
        /// </summary>
        private float GetBarrelScale(int barrelIndex)
        {
            // Firing animation scale removed - only muzzle flash is used
            return Extension.barrelDrawSize;
        }

        private void UpdateRecoil()
        {
            // Check if recoil animation is enabled
            if (Extension.recoilAnimation == null || !Extension.recoilAnimation.enabled)
                return;

            // Update per-barrel recoil (now used for all barrel configurations)
            if (barrelRecoilTicksRemaining != null)
            {
                float totalDuration = Extension.recoilAnimation.TotalDuration;
                for (int i = 0; i < barrelRecoilTicksRemaining.Length; i++)
                {
                    if (barrelRecoilTicksRemaining[i] > 0)
                    {
                        barrelRecoilTicksRemaining[i]--;

                        if (totalDuration > 0)
                        {
                            // Calculate progress, but clamp to valid range for curve evaluation
                            float rawProgress = 1f - (float)barrelRecoilTicksRemaining[i] / totalDuration;
                            float progress = Mathf.Clamp01(rawProgress); // Ensure 0-1 range for curve

                            // Debug: Log progress calculation for rapid fire testing
                            if (rawProgress < 0f || rawProgress > 1f)
                            {
                                string debugKey = $"RAPID_RECOIL_DEBUG_{parent.def.defName}_BARREL_{i}";
                                if (!loggedTypes.Contains(debugKey))
                                {
                                    loggedTypes.Add(debugKey);
                                    Log.Warning($"[Recoil Debug] Progress out of range for {parent.def.defName} barrel {i}: {rawProgress:F3} (clamped to {progress:F3})");
                                    Log.Warning($"[Recoil Debug] Remaining ticks: {barrelRecoilTicksRemaining[i]}, Total duration: {totalDuration}");
                                }
                            }

                            float recoilMultiplier = Extension.recoilAnimation.recoilCurve.Evaluate(progress);
                            barrelRecoilDistance[i] = Extension.recoilAnimation.maxDistance * recoilMultiplier;
                        }
                    }
                    else
                    {
                        barrelRecoilDistance[i] = 0f;
                    }
                }
            }
            else
            {
                // Initialize arrays if needed
                int barrelCount = Mathf.Max(1, Extension.barrelAmount);
                if (barrelRecoilTicksRemaining == null || barrelRecoilTicksRemaining.Length != barrelCount)
                {
                    barrelRecoilTicksRemaining = new int[barrelCount];
                    barrelRecoilDistance = new float[barrelCount];
                }
            }
        }

        /// <summary>
        /// Updates spinning animation state and frame progression.
        /// </summary>
        private void UpdateSpinning()
        {
            if (Extension.spinningAnimation == null || !Extension.spinningAnimation.enabled)
                return;

            // Calculate frames per tick based on current RPM
            float maxFramesPerTick = (GetMaxRPM() * Extension.spinningAnimation.frameCount) / (60f * Extension.spinningAnimation.barrelCount);
            float currentFramesPerTick = (currentRPM * Extension.spinningAnimation.frameCount) / (60f * Extension.spinningAnimation.barrelCount);

            // Handle different animation modes
            if (isCyclingMode)
            {
                // Cycling mode: simple rotation during firing
                UpdateCyclingMode(currentFramesPerTick);
            }
            else
            {
                // RPMBased mode: handle spin-up, at-speed, and spin-down states
                UpdateRPMBasedMode(currentFramesPerTick, maxFramesPerTick);
            }
        }

        /// <summary>
        /// Updates cycling mode animation (simple rotation when firing).
        /// </summary>
        private void UpdateCyclingMode(float currentFramesPerTick)
        {
            if (currentRPM > 0f)
            {
                // Advance frame based on current RPM
                currentSpinFrame += currentFramesPerTick;
                
                // Keep frame in valid range
                if (currentSpinFrame >= Extension.spinningAnimation.frameCount)
                {
                    currentSpinFrame -= Extension.spinningAnimation.frameCount;
                }
            }
        }

        /// <summary>
        /// Updates RPMBased mode animation (spin-up, at-speed, spin-down).
        /// </summary>
        private void UpdateRPMBasedMode(float currentFramesPerTick, float maxFramesPerTick)
        {
            switch (spinningState)
            {
                case SpinningState.SpinningUp:
                    // Accelerate toward max RPM
                    float acceleration = GetAccelerationPerTick();
                    currentRPM += acceleration;
                    
                    if (currentRPM >= GetMaxRPM())
                    {
                        currentRPM = GetMaxRPM();
                        spinningState = SpinningState.AtSpeed;
                        if (!isFiringBurst)
                        {
                            StopOneShotSound(spinUpSoundDef);
                            StartDrySpinLoopSound();
                        }
                    }
                    
                    // Advance frame during spin-up (uses full frames)
                    currentSpinFrame += currentFramesPerTick;
                    if (currentSpinFrame >= Extension.spinningAnimation.frameCount)
                    {
                        currentSpinFrame -= Extension.spinningAnimation.frameCount;
                    }
                    break;

                case SpinningState.AtSpeed:
                    if (!isFiringBurst)
                    {
                        StartDrySpinLoopSound();
                    }
                    else
                    {
                        StopDrySpinLoopSound();
                    }

                    // Maintain max RPM and use 2-frame animation
                    // At max speed, only cycle between frame 0 and frame (frameCount/2)
                    int halfFrame = Extension.spinningAnimation.frameCount / 2;
                    
                    // Advance using max frames per tick
                    currentSpinFrame += maxFramesPerTick;
                    
                    // Map to just 2 frames (0 and halfFrame)
                    // We cycle through 0 -> halfFrame -> 0 -> halfFrame...
                    float normalizedFrame = currentSpinFrame % 2f;
                    if (normalizedFrame < 1f)
                    {
                        // Show frame 0
                        currentSpinFrame = normalizedFrame; // Keep fractional part for smooth transitions
                    }
                    else
                    {
                        // Show halfFrame
                        currentSpinFrame = halfFrame + (normalizedFrame - 1f);
                    }
                    break;

                case SpinningState.SpinningDown:
                    StopDrySpinLoopSound();
                    // Decelerate toward zero RPM
                    float deceleration = GetDecelerationPerTick();
                    currentRPM -= deceleration;
                    
                    if (currentRPM <= 0f)
                    {
                        currentRPM = 0f;
                        currentSpinFrame = 0f;
                        spinningState = SpinningState.Idle;
                    }
                    else
                    {
                        // Advance frame during spin-down (uses full frames)
                        currentSpinFrame += currentFramesPerTick;
                        if (currentSpinFrame >= Extension.spinningAnimation.frameCount)
                        {
                            currentSpinFrame -= Extension.spinningAnimation.frameCount;
                        }
                    }
                    break;

                case SpinningState.Idle:
                    StopDrySpinLoopSound();
                    // No animation, frame stays at 0
                    currentRPM = 0f;
                    currentSpinFrame = 0f;
                    break;
            }
        }

        /// <summary>
        /// Get recoil offset for a specific barrel.
        /// Returns backward recoil offset (negative direction).
        /// </summary>
        private Vector3 GetBarrelRecoilOffset(int barrelIndex, float barrelRotation)
        {
            if (Extension.recoilAnimation == null)
                return Vector3.zero;

            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            
            // Use per-barrel recoil if available
            float recoilDistance = 0f;
            if (barrelRecoilTicksRemaining != null && barrelIndex < barrelRecoilTicksRemaining.Length && barrelRecoilTicksRemaining[barrelIndex] > 0)
            {
                recoilDistance = barrelRecoilDistance != null && barrelIndex < barrelRecoilDistance.Length 
                    ? barrelRecoilDistance[barrelIndex] 
                    : 0f;
            }
            // Legacy support: use global recoil for single barrel
            else if (barrelCount == 1 && recoilTicksRemaining > 0)
            {
                recoilDistance = currentRecoilDistance;
            }

            if (recoilDistance <= 0f)
                return Vector3.zero;

            // Recoil goes backward (negative direction)
            float recoilAngleRad = barrelRotation * Mathf.Deg2Rad;
            Vector3 recoilDirection = new Vector3(
                -Mathf.Sin(recoilAngleRad),  // Negative because recoil goes backward
                0f,
                -Mathf.Cos(recoilAngleRad)   // Negative because recoil goes backward
            );

            return recoilDirection * recoilDistance;
        }

        /// <summary>
        /// Get firing animation offset for a specific barrel.
        /// Firing animation no longer applies position offset - only muzzle flash is shown.
        /// </summary>
        private Vector3 GetBarrelFiringOffset(int barrelIndex, float barrelRotation)
        {
            // Firing animation position offset removed - only muzzle flash is used
            return Vector3.zero;
        }

        /// <summary>
        /// Get warmupTime from verb using reflection (RPMBased mode only).
        /// </summary>
        private float GetWarmupTimeFromVerb()
        {
            try
            {
                if (Turret == null)
                    return 0.5f; // Default fallback

                // Try to get verb from turret
                var verbProperty = Turret.GetType().GetProperty("CurrentEffectiveVerb");
                if (verbProperty == null)
                {
                    verbProperty = Turret.GetType().GetProperty("CurrentVerb");
                }
                
                if (verbProperty != null)
                {
                    var verb = verbProperty.GetValue(Turret);
                    if (verb != null)
                    {
                        // Try to get verb properties
                        var verbPropsProperty = verb.GetType().GetProperty("verbProps");
                        if (verbPropsProperty == null)
                        {
                            verbPropsProperty = verb.GetType().GetProperty("VerbProps");
                        }
                        
                        if (verbPropsProperty != null)
                        {
                            var verbProps = verbPropsProperty.GetValue(verb);
                            if (verbProps != null)
                            {
                                // Try to get warmupTime
                                var warmupTimeProperty = verbProps.GetType().GetProperty("warmupTime");
                                if (warmupTimeProperty != null)
                                {
                                    var warmupTimeValue = warmupTimeProperty.GetValue(verbProps);
                                    if (warmupTimeValue != null)
                                    {
                                        return Convert.ToSingle(warmupTimeValue);
                                    }
                                }
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Log.Warning($"[Barrel Animation] Error getting warmupTime from verb: {ex.Message}");
            }
            
            return 0.5f; // Default fallback
        }

        /// <summary>
        /// Calculate acceleration per tick from spinupTime or warmupTime (RPMBased mode only).
        /// </summary>
        private float GetAccelerationPerTick()
        {
            float effectiveSpinupTime = (Extension.spinningAnimation != null && Extension.spinningAnimation.spinupTime > 0f)
                ? Extension.spinningAnimation.spinupTime
                : warmupTime;

            if (effectiveSpinupTime <= 0f)
            {
                warmupTime = GetWarmupTimeFromVerb();
                effectiveSpinupTime = warmupTime;
            }
            
            if (effectiveSpinupTime <= 0f)
                return GetMaxRPM() / 30f; // Default 0.5 seconds
            
            float spinupTicks = effectiveSpinupTime * 60f;
            return GetMaxRPM() / spinupTicks;
        }

        /// <summary>
        /// Calculate deceleration per tick from spindownTime (RPMBased mode only).
        /// </summary>
        private float GetDecelerationPerTick()
        {
            float spindownTicks = Extension.spinningAnimation.spindownTime * 60f;
            if (spindownTicks <= 0f)
                return GetMaxRPM() / 120f; // Default 2 seconds
            
            return GetMaxRPM() / spindownTicks;
        }

        private static readonly System.Reflection.FieldInfo ceWarmupField =
            HarmonyLib.AccessTools.Field(typeof(CEBackend.Building_TurretGunCE), "burstWarmupTicksLeft");
        private static readonly System.Reflection.FieldInfo vanillaWarmupField =
            HarmonyLib.AccessTools.Field(typeof(Building_TurretGun), "burstWarmupTicksLeft");
        private static readonly System.Reflection.FieldInfo ceHoldFireField =
            HarmonyLib.AccessTools.Field(typeof(CEBackend.Building_TurretGunCE), "holdFire");
        private static readonly System.Reflection.FieldInfo vanillaHoldFireField =
            HarmonyLib.AccessTools.Field(typeof(Building_TurretGun), "holdFire");

        /// <summary>
        /// Returns the remaining burst warmup ticks on the parent turret, or 0 if not warming up.
        /// </summary>
        private int GetTurretWarmupTicksLeft()
        {
            if (externalWarmupTicksLeft > 0)
            {
                return externalWarmupTicksLeft;
            }
            if (Turret is CEBackend.Building_TurretGunCE ceTurret)
            {
                return ceWarmupField != null ? (int)ceWarmupField.GetValue(ceTurret) : ceTurret.burstWarmupTicksLeft;
            }
            if (Turret is Building_TurretGun vanillaTurret)
            {
                return vanillaWarmupField != null ? (int)vanillaWarmupField.GetValue(vanillaTurret) : 0;
            }
            return 0;
        }

        /// <summary>
        /// Returns true if the parent turret's attack verb is currently in VerbState.Bursting.
        /// </summary>
        private bool IsTurretVerbBursting()
        {
            if (externalBurstHoldTicks > 0)
            {
                return true;
            }

            if (Turret is Building_Turret bt)
            {
                var verb = bt.AttackVerb;
                return verb != null && verb.state == VerbState.Bursting;
            }
            return false;
        }

        /// <summary>
        /// Check if turret has an active valid target.
        /// </summary>
        private bool CheckTurretHasTarget()
        {
            try
            {
                if (externalBurstHoldTicks > 0 || externalWarmupTicksLeft > 0)
                {
                    return true;
                }

                if (Turret == null)
                    return false;

                if (Turret is Building_Turret bt)
                {
                    return bt.CurrentTarget.IsValid;
                }

                // Fallback reflection
                var targetProperty = Turret.GetType().GetProperty("CurrentTarget")
                                  ?? Turret.GetType().GetProperty("currentTarget");
                if (targetProperty != null)
                {
                    var target = targetProperty.GetValue(Turret);
                    if (target is LocalTargetInfo lti)
                    {
                        return lti.IsValid;
                    }
                }
            }
            catch (Exception ex)
            {
                Log.Warning($"[Barrel Animation] Error checking turret target: {ex.Message}");
            }
            
            return false;
        }

        /// <summary>
        /// Check if turret is actively ready to fire (has valid target, powered/active, not holding fire, AND operator for manned turrets).
        /// </summary>
        private bool CheckTurretIsActive()
        {
            if (Turret == null || !parent.Spawned || !CheckTurretHasTarget())
                return false;

            try
            {
                if (Turret is CEBackend.Building_TurretGunCE ceTurret)
                {
                    if (!ceTurret.Active)
                        return false;
                    if (ceHoldFireField != null && (bool)ceHoldFireField.GetValue(ceTurret))
                        return false;
                }
                else if (Turret is Building_TurretGun vanillaTurret)
                {
                    if (!vanillaTurret.Active)
                        return false;
                    if (vanillaHoldFireField != null && (bool)vanillaHoldFireField.GetValue(vanillaTurret))
                        return false;
                }

                // Check for mannableComp (indicates it's a manned turret)
                var mannableComp = parent.TryGetComp<CompMannable>();
                if (mannableComp != null && !mannableComp.MannedNow)
                {
                    return false;
                }

                return true;
            }
            catch (Exception ex)
            {
                Log.Warning($"[Barrel Animation] Error checking turret active state: {ex.Message}");
                return false;
            }
        }

        /// <summary>
        /// Transitions the barrel into SpinningDown and plays either the regular spin-down sound (if a burst was fired)
        /// or the dry spin-down sound (if no bullets were fired during this spin cycle).
        /// </summary>
        private void BeginSpinDown()
        {
            StopOneShotSound(spinUpSoundDef);
            StopDrySpinLoopSound();
            spinningState = SpinningState.SpinningDown;

            if (hasFiredThisSpinCycle)
            {
                PlaySpinDownSound();
            }
            else
            {
                PlayDrySpinDownSound();
            }

            hasFiredThisSpinCycle = false;
        }

        /// <summary>
        /// Plays a one-shot sound attached to this turret Thing on the map.
        /// </summary>
        private void PlayOneShotSound(SoundDef soundDef)
        {
            if (soundDef != null && parent != null && parent.Spawned && parent.Map != null)
            {
                try
                {
                    soundDef.PlayOneShot(SoundInfo.InMap(new TargetInfo(parent)));
                }
                catch (Exception ex)
                {
                    Log.Warning($"[Barrel Animation] Error playing sound '{soundDef.defName}': {ex.Message}");
                }
            }
        }

        /// <summary>
        /// Stops any currently playing one-shot sample of the given SoundDef originating from this turret.
        /// </summary>
        private void StopOneShotSound(SoundDef soundDef)
        {
            if (soundDef == null || parent == null)
                return;

            try
            {
                var playingOneShots = Find.SoundRoot?.oneShotManager?.PlayingOneShots;
                if (playingOneShots == null)
                    return;

                foreach (var sample in playingOneShots)
                {
                    if (sample?.subDef?.parentDef == soundDef)
                    {
                        var maker = sample.info.Maker;
                        if (maker.Thing == parent || (parent.Spawned && maker.Map == parent.Map && maker.Cell == parent.Position))
                        {
                            sample.source?.Stop();
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Log.Warning($"[Barrel Animation] Error stopping one-shot sound '{soundDef.defName}': {ex.Message}");
            }
        }

        /// <summary>
        /// Play spin-up sound effect (RPMBased mode only).
        /// </summary>
        private void PlaySpinUpSound()
        {
            PlayOneShotSound(spinUpSoundDef);
        }

        /// <summary>
        /// Play spin-down sound effect after firing a burst (RPMBased mode only).
        /// </summary>
        private void PlaySpinDownSound()
        {
            PlayOneShotSound(spinDownSoundDef);
        }

        /// <summary>
        /// Play dry spin-down sound effect when spinning down without having fired a single shot (RPMBased mode only).
        /// Falls back to spinDownSoundDef if drySpinDownSoundDef is not configured.
        /// </summary>
        private void PlayDrySpinDownSound()
        {
            PlayOneShotSound(drySpinDownSoundDef ?? spinDownSoundDef);
        }

        /// <summary>
        /// Starts the dry-spin loop sustainer when the barrel is spinning at max configured RPM without firing.
        /// </summary>
        private void StartDrySpinLoopSound()
        {
            if (drySpinLoopSoundDef != null && drySpinLoopSustainer == null && parent != null && parent.Spawned && parent.Map != null)
            {
                try
                {
                    if (drySpinLoopSoundDef.sustain)
                    {
                        drySpinLoopSustainer = drySpinLoopSoundDef.TrySpawnSustainer(SoundInfo.InMap(parent));
                    }
                }
                catch (Exception ex)
                {
                    Log.Warning($"[Barrel Animation] Error starting dry-spin loop sound: {ex.Message}");
                }
            }
        }

        /// <summary>
        /// Stops the dry-spin loop sustainer if currently playing.
        /// </summary>
        private void StopDrySpinLoopSound()
        {
            if (drySpinLoopSustainer != null)
            {
                try
                {
                    if (!drySpinLoopSustainer.Ended)
                    {
                        drySpinLoopSustainer.End();
                    }
                }
                catch { }
                finally
                {
                    drySpinLoopSustainer = null;
                }
            }
        }

        /// <summary>
        /// Starts the burst firing audio sequence (either StartBurst -> delayed BurstLoop, or immediate BurstLoop).
        /// </summary>
        private void StartBurstAudioSequence()
        {
            StopOneShotSound(endBurstSoundDef);

            if (startBurstSoundDef != null)
            {
                PlayOneShotSound(startBurstSoundDef);
                int delayTicks = Extension.firingAnimation != null ? Extension.firingAnimation.burstLoopDelayTicks : 0;
                if (delayTicks > 0)
                {
                    burstLoopDelayTicksRemaining = delayTicks;
                }
                else
                {
                    burstLoopDelayTicksRemaining = 0;
                    StartBurstLoopSustainer();
                }
            }
            else
            {
                burstLoopDelayTicksRemaining = 0;
                StartBurstLoopSustainer();
            }
        }

        /// <summary>
        /// Spawns the burst loop sustainer if configured and not already active.
        /// </summary>
        private void StartBurstLoopSustainer()
        {
            if (burstSoundDef != null && burstSoundSustainer == null && parent != null && parent.Spawned && parent.Map != null)
            {
                try
                {
                    burstSoundSustainer = burstSoundDef.TrySpawnSustainer(SoundInfo.InMap(parent));
                }
                catch (Exception ex)
                {
                    Log.Warning($"[Barrel Animation] Error starting burst loop sustainer: {ex.Message}");
                }
            }
        }

        /// <summary>
        /// Ends the active burst firing audio sequence, cutting off StartBurst / BurstLoop and triggering EndBurst if a burst was active.
        /// </summary>
        private void EndBurstAudioSequence()
        {
            bool wasFiring = isFiringBurst;
            isFiringBurst = false;
            burstLoopDelayTicksRemaining = 0;

            StopOneShotSound(startBurstSoundDef);
            StopBurstSound();

            if (wasFiring && endBurstSoundDef != null)
            {
                PlayOneShotSound(endBurstSoundDef);
            }
        }

        /// <summary>
        /// Stop burst sound sustainer if playing.
        /// </summary>
        private void StopBurstSound()
        {
            if (burstSoundSustainer != null)
            {
                try
                {
                    if (!burstSoundSustainer.Ended)
                    {
                        burstSoundSustainer.End();
                    }
                }
                catch
                {
                }
                finally
                {
                    burstSoundSustainer = null;
                }
            }
        }

        /// <summary>
        /// Update cycling mode animation (simple rotation at maxRPM when firing).
        /// </summary>

        private void UpdateFiringAnimation()
        {
            // Update legacy firing ticks for backwards compatibility
            if (firingTicksRemaining > 0)
            {
                firingTicksRemaining--;
            }
            
            // Update per-barrel firing animations
            if (barrelFiringTicksRemaining != null)
            {
                for (int i = 0; i < barrelFiringTicksRemaining.Length; i++)
                {
                    if (barrelFiringTicksRemaining[i] > 0)
                    {
                        barrelFiringTicksRemaining[i]--;
                    }
                }
            }
        }

        /// <summary>
        /// Gets the index of the barrel that fired last.
        /// Useful for syncing effects (smoke, shells) with the specific barrel.
        /// </summary>
        public int LastFiredBarrelIndex
        {
            get
            {
                int barrelCount = Mathf.Max(1, Extension.barrelAmount);
                // currentSequentialBarrel points to the NEXT barrel to fire.
                // The one that just fired is the previous one.
                return (currentSequentialBarrel - 1 + barrelCount) % barrelCount;
            }
        }

        /// <summary>
        /// Calculates the horizontal offset for a barrel at the given index.
        /// Returns the offset in tiles, centered around 0.
        /// For odd number of barrels: center barrel is at 0.
        /// For even number of barrels: center is between middle two barrels.
        /// </summary>
        public float GetBarrelPositionOffset(int barrelIndex, int barrelCount)
        {
            if (barrelCount <= 1)
                return 0f;
            
            // Calculate offset from center
            // For odd count (e.g., 3): indices are -1, 0, 1 -> offsets are -spacing, 0, spacing
            // For even count (e.g., 4): indices are -1.5, -0.5, 0.5, 1.5 -> offsets are -1.5*spacing, -0.5*spacing, 0.5*spacing, 1.5*spacing
            float centerIndex = (barrelCount - 1) / 2f;
            float offsetFromCenter = barrelIndex - centerIndex;
            
            return offsetFromCenter * Extension.barrelSpacing;
        }

        private bool ShouldDraw()
        {
            if (!Extension.drawWhenDestroyed && parent.Destroyed)
                return false;

            return true;
        }

        private void DrawBarrel()
        {
            // Draw under-barrel graphic first (above base, below barrel)
            DrawUnderBarrel();

            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            float barrelRotation = GetCurrentBarrelRotation();
            float angleRad = barrelRotation * Mathf.Deg2Rad;
            
            // Calculate perpendicular direction for barrel spacing (90 degrees clockwise from forward)
            Vector3 perpendicularDirection = new Vector3(
                Mathf.Cos(angleRad),  // Perpendicular to forward
                0f,
                -Mathf.Sin(angleRad)  // Perpendicular to forward
            );
            
            // Base position (center) - use the same calculation as barrel
            Vector3 baseDrawPos = parent.DrawPos + GetCurrentBarrelOffset();
            
            // Debug: Log turret base altitude
            string altitudeDebugKey = $"ALTITUDE_{parent.def.defName}";
            bool shouldLogAltitude = !loggedTypes.Contains(altitudeDebugKey);
            if (shouldLogAltitude)
            {
                loggedTypes.Add(altitudeDebugKey);
                /* Log.Message($"[Altitude Debug] Turret Base Y position: {parent.DrawPos.y:F3}, " +
                    $"Building layer altitude: {AltitudeLayer.Building.AltitudeFor():F3}, " +
                    $"ItemImportant layer altitude: {AltitudeLayer.ItemImportant.AltitudeFor():F3}"); */
            }
            
            // Set Y altitude based on drawOnTop setting
            // When drawOnTop is false, draw between under-barrel and turret top
            // When drawOnTop is true, draw above everything
            if (Extension.drawOnTop)
            {
                baseDrawPos.y = AltitudeLayer.ItemImportant.AltitudeFor() + 0.1f;
            }
            else
            {
                // Draw above under-barrel but below turret top
                // Use parent.DrawPos.y + offset that's higher than under-barrel but lower than turret top
                // Under-barrel is at parent.DrawPos.y + 0.01, so barrel should be slightly higher
                baseDrawPos.y = parent.DrawPos.y + 0.02f;
            }
            
            if (shouldLogAltitude)
            {
                /* Log.Message($"[Altitude Debug] Barrel final Y position: {baseDrawPos.y:F3} " +
                    $"(drawOnTop: {Extension.drawOnTop}, using {(Extension.drawOnTop ? "ItemImportant+0.1" : "parent.DrawPos.y+0.02")})"); */
            }

            // Only draw barrels if barrel graphic is available
            if (barrelGraphic != null)
            {
                // Get the appropriate graphic for current spin frame
                Graphic graphicToUse = barrelGraphic;
                Material materialToUse = barrelMaterial;

                if (graphicToUse is Graphic_Collection collection)
                {
                    // Use reflection to access the protected subGraphics array
                    var subGraphicsField = typeof(Graphic_Collection).GetField("subGraphics", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                    int frameIndex = GetCurrentSpinFrame();
                    if (subGraphicsField?.GetValue(collection) is Graphic[] subGraphics && frameIndex >= 0 && frameIndex < subGraphics.Length)
                    {
                        graphicToUse = subGraphics[frameIndex];
                        materialToUse = graphicToUse.MatSingle;
                    }
                }

                // Draw each barrel
                for (int i = 0; i < barrelCount; i++)
                {
                    // Calculate position offset for this barrel (spacing)
                    float barrelPositionOffset = GetBarrelPositionOffset(i, barrelCount);
                    Vector3 barrelDrawPos = baseDrawPos + perpendicularDirection * barrelPositionOffset;
                    
                    // Add per-barrel recoil offset (moves backward)
                    barrelDrawPos += GetBarrelRecoilOffset(i, barrelRotation);
                    
                    // Add per-barrel firing animation offset (moves forward)
                    barrelDrawPos += GetBarrelFiringOffset(i, barrelRotation);

                    // Get per-barrel scale (for firing animation)
                    float barrelScale = GetBarrelScale(i);

                    // Adjust rotation: textures face right/east (90°) by default, so subtract 90° to align
                    float adjustedRotation = barrelRotation - 90f;

                    Matrix4x4 matrix = Matrix4x4.TRS(
                        barrelDrawPos,
                        Quaternion.Euler(0f, adjustedRotation, 0f),
                        new Vector3(barrelScale, 1f, barrelScale)
                    );

                    // Control draw order: 
                    // - If drawOnTop is true: use layer 1 to draw above base and turret top
                    // - If drawOnTop is false: use layer 0 to draw above base but below turret top
                    int drawLayer = Extension.drawOnTop ? 1 : 0;
                    Graphics.DrawMesh(MeshPool.plane10, matrix, materialToUse, drawLayer);

                    // Draw firing flash for this barrel if enabled
                    bool barrelIsFiring = barrelFiringTicksRemaining != null && 
                                         i < barrelFiringTicksRemaining.Length && 
                                         barrelFiringTicksRemaining[i] > 0;
                    
                    if (barrelIsFiring && Extension.firingAnimation != null && Extension.firingAnimation.drawFlash)
                    {
                        DrawFiringFlashForBarrel(i);
                    }
                }
                
                // Legacy support: draw flash for old firingTicksRemaining if no per-barrel tracking
                if (barrelCount == 1 && firingTicksRemaining > 0 && Extension.firingAnimation != null && Extension.firingAnimation.drawFlash)
                {
                    DrawFiringFlashForBarrel(0);
                }
            }
        }

        /// <summary>
        /// Draws the under-barrel graphic. This graphic is drawn above the turret base
        /// but below the barrel, and rotates with the turret top. No movement mechanics.
        /// </summary>
        private void DrawUnderBarrel()
        {
            // Debug: Log entry
            string debugKey = $"UNDERBARREL_DRAW_{parent.def.defName}";
            bool shouldLog = !loggedTypes.Contains(debugKey);
            if (shouldLog)
            {
                loggedTypes.Add(debugKey);
                AMCLogger.LogTurretBarrel($" DrawUnderBarrel() called for {parent.def.defName}. " +
                    $"underBarrelGraphic null: {underBarrelGraphic == null}, " +
                    $"Extension.underBarrelGraphic null: {Extension.underBarrelGraphic == null}, " +
                    $"ShouldDraw: {ShouldDraw()}");
            }

            if (underBarrelGraphic == null || !ShouldDraw())
            {
                if (shouldLog && underBarrelGraphic == null)
                {
                    AMCLogger.LogTurretBarrel($" Returning early - underBarrelGraphic is null for {parent.def.defName}");
                }
                return;
            }

            // Ensure graphics are initialized
            if (underBarrelMaterial == null)
            {
                if (shouldLog)
                {
                    AMCLogger.LogTurretBarrel($" Under-barrel material is null, calling InitializeGraphics()");
                }
                InitializeGraphics();
                if (underBarrelGraphic == null)
                {
                    if (shouldLog)
                    {
                        AMCLogger.LogTurretBarrel($" Still null after InitializeGraphics()");
                    }
                    return;
                }
            }

            // Get turret rotation (no recoil or movement)
            float rotation = GetCurrentBarrelRotation();
            
            // Calculate position similar to barrel but without recoil
            // Start with parent position (which has the base altitude)
            Vector3 baseDrawPos = parent.DrawPos;
            
            // Add the barrel offset (rotated based on turret rotation)
            float turretTopRotationAngle = GetCurrentBarrelRotation();
            float baseAngleRad = turretTopRotationAngle * Mathf.Deg2Rad;
            float cosAngle = Mathf.Cos(baseAngleRad);
            float sinAngle = Mathf.Sin(baseAngleRad);
            Vector3 rotatedOffset = new Vector3(
                Extension.barrelOffset.x * cosAngle + Extension.barrelOffset.z * sinAngle,
                Extension.barrelOffset.y,
                -Extension.barrelOffset.x * sinAngle + Extension.barrelOffset.z * cosAngle
            );
            baseDrawPos += rotatedOffset;
            
            // Debug: Log under-barrel altitude
            string underBarrelAltitudeKey = $"UNDERBARREL_ALTITUDE_{parent.def.defName}";
            bool shouldLogUnderBarrelAltitude = !loggedTypes.Contains(underBarrelAltitudeKey);
            if (shouldLogUnderBarrelAltitude)
            {
                loggedTypes.Add(underBarrelAltitudeKey);
                /* Log.Message($"[Altitude Debug] Under-Barrel before altitude set - Y: {baseDrawPos.y:F3}, " +
                    $"Parent DrawPos.y: {parent.DrawPos.y:F3}, Building layer: {AltitudeLayer.Building.AltitudeFor():F3}"); */
            }
            
            // Set altitude to be above the base but below turret top and barrel
            // Use parent.DrawPos.y (turret base position) + small offset to ensure it's above the base texture
            // The turret base is drawn at its DrawPos.y, not at Building layer altitude
            baseDrawPos.y = parent.DrawPos.y + 0.01f;
            
            if (shouldLogUnderBarrelAltitude)
            {
                //Log.Message($"[Altitude Debug] Under-Barrel final Y position: {baseDrawPos.y:F3} (parent.DrawPos.y + 0.01)");
            }

            // Get draw size - use barrelDrawSize for consistent scaling with barrel
            // This is the actual size parameter that controls the mesh scale
            float drawSize = Extension.barrelDrawSize;

            // Adjust rotation: textures face right/east (90°) by default, so subtract 90° to align
            float adjustedRotation = rotation - 90f;

            if (shouldLog)
            {
                AMCLogger.LogTurretBarrel($" Drawing under-barrel for {parent.def.defName}. " +
                    $"Position: ({baseDrawPos.x:F2}, {baseDrawPos.y:F2}, {baseDrawPos.z:F2}), " +
                    $"Rotation: {rotation:F1}° (adjusted: {adjustedRotation:F1}°), " +
                    $"DrawSize: {drawSize:F2}");
            }

            Matrix4x4 matrix = Matrix4x4.TRS(
                baseDrawPos,
                Quaternion.Euler(0f, adjustedRotation, 0f),
                new Vector3(drawSize, 1f, drawSize)
            );

            // Draw at layer 0 (above base, below barrel which uses layer 0 or 1)
            Graphics.DrawMesh(MeshPool.plane10, matrix, underBarrelMaterial, 0);
        }

        /// <summary>
        /// Draws a bright flash/light effect at the barrel tip when firing.
        /// Uses Graphics.DrawMesh with a glow shader for maximum brightness.
        /// Legacy method - calls DrawFiringFlashForBarrel(0) for backwards compatibility.
        /// </summary>
        private void DrawFiringFlash()
        {
            DrawFiringFlashForBarrel(0);
        }

        /// <summary>
        /// Draws a bright flash/light effect at the specified barrel's tip when firing.
        /// Uses Graphics.DrawMesh with a glow shader for maximum brightness.
        /// </summary>
        private void DrawFiringFlashForBarrel(int barrelIndex)
        {
            if (Extension.firingAnimation == null || !Extension.firingAnimation.drawFlash)
                return;

            // Check if this barrel is actually firing
            bool barrelIsFiring = barrelFiringTicksRemaining != null &&
                                 barrelIndex < barrelFiringTicksRemaining.Length &&
                                 barrelFiringTicksRemaining[barrelIndex] > 0;

            // Legacy support: also check old firingTicksRemaining for single barrel
            if (!barrelIsFiring && barrelIndex == 0 && firingTicksRemaining > 0)
            {
                barrelIsFiring = true;
            }

            if (!barrelIsFiring)
                return;

            // Debug: Log flash drawing
            string flashDebugKey = $"FLASH_{parent.def.defName}_BARREL_{barrelIndex}";
            bool shouldLogFlash = !loggedTypes.Contains(flashDebugKey);
            if (shouldLogFlash)
            {
                loggedTypes.Add(flashDebugKey);
                int ticksRemainingForFlash = barrelFiringTicksRemaining != null && barrelIndex < barrelFiringTicksRemaining.Length
                    ? barrelFiringTicksRemaining[barrelIndex]
                    : firingTicksRemaining;
                //Log.Message($"[Barrel Flash Debug] Drawing flash for barrel {barrelIndex} of {parent.def.defName}. " +
                    //  $"firingTicksRemaining: {ticksRemainingForFlash}, " +
                    //  $"drawFlash: {Extension.firingAnimation.drawFlash}, " +
                    //  $"flashBrightness: {Extension.firingAnimation.flashBrightness}");
            }

            // Calculate flash position at barrel tip using shot-specific rotation
            float barrelRotation = (barrelFiringRotation != null && barrelIndex < barrelFiringRotation.Length && barrelFiringTicksRemaining != null && barrelIndex < barrelFiringTicksRemaining.Length && barrelFiringTicksRemaining[barrelIndex] > 0)
                ? barrelFiringRotation[barrelIndex]
                : GetCurrentBarrelRotation();
            float angleRad = barrelRotation * Mathf.Deg2Rad;

            // Get barrel offset to find barrel tip position
            Vector3 barrelOffset = GetCurrentBarrelOffset();

            // Calculate forward direction (barrel facing direction)
            Vector3 forwardDirection = new Vector3(
                Mathf.Sin(angleRad),
                0f,
                Mathf.Cos(angleRad)
            );

            // Calculate perpendicular direction for barrel spacing
            Vector3 perpendicularDirection = new Vector3(
                Mathf.Cos(angleRad),  // Perpendicular to forward
                0f,
                -Mathf.Sin(angleRad)  // Perpendicular to forward
            );

            // Calculate barrel position offset (for multi-barrel)
            int barrelCount = Mathf.Max(1, Extension.barrelAmount);
            float barrelPositionOffset = GetBarrelPositionOffset(barrelIndex, barrelCount);

            // Debug: Log flash positioning
            string flashPosDebugKey = $"FLASH_POS_{parent.def.defName}_BARREL_{barrelIndex}";
            if (!loggedTypes.Contains(flashPosDebugKey))
            {
                loggedTypes.Add(flashPosDebugKey);
                /*Log.Message($"[Barrel Flash Position] {parent.def.defName} barrel {barrelIndex}: " +
                    $"barrelCount={barrelCount}, barrelSpacing={Extension.barrelSpacing}, " +
                    $"barrelPositionOffset={barrelPositionOffset:F3}, " +
                    $"perpendicularDirection=({perpendicularDirection.x:F3}, {perpendicularDirection.y:F3}, {perpendicularDirection.z:F3})"); */
            }

            // Position flash at barrel tip (barrel offset + forward offset + spacing offset)
            float flashDistance = Extension.barrelDrawSize * 0.5f + Extension.firingAnimation.flashOffset;
            Vector3 flashPos = parent.DrawPos + barrelOffset + forwardDirection * flashDistance + perpendicularDirection * barrelPositionOffset;

            // Set altitude to VisEffects layer (same as muzzle flash)
            flashPos.y = AltitudeLayer.VisEffects.AltitudeFor();

            // Calculate flash intensity based on animation progress for this barrel
            int ticksRemainingForIntensity = barrelFiringTicksRemaining != null && barrelIndex < barrelFiringTicksRemaining.Length
                ? barrelFiringTicksRemaining[barrelIndex]
                : firingTicksRemaining;
            float flashProgress = 1f - (float)ticksRemainingForIntensity / Extension.firingAnimation.durationTicks;
            float intensity = Extension.firingAnimation.flashIntensityCurve.Evaluate(flashProgress);

            if (shouldLogFlash)
            {
                //Log.Message($"[Barrel Flash Debug] Flash progress: {flashProgress:F2}, intensity: {intensity:F2}, " +
                    //  $"flashPos: ({flashPos.x:F2}, {flashPos.y:F2}, {flashPos.z:F2}), " +
                    //  $"barrelRotation: {barrelRotation:F1}°");
            }

            // Calculate flash scale (size) - use flashSize parameter, modified by intensity
            float flashScale = Extension.firingAnimation.flashSize * intensity;

            // Calculate flash color
            // Start with base color from XML (e.g., orange/yellow: 1, 0.8, 0.4)
            Color flashColor = Extension.firingAnimation.flashColor;

            // Apply intensity to color (for fade effect over time)
            flashColor.r *= intensity;
            flashColor.g *= intensity;
            flashColor.b *= intensity;
            flashColor.a *= intensity; // Alpha fades with intensity

            // Apply brightness multiplier directly (Graphics.DrawMesh can handle bright colors)
            // Brightness makes the color more intense/visible
            float brightnessMultiplier = Extension.firingAnimation.flashBrightness;
            flashColor.r *= brightnessMultiplier;
            flashColor.g *= brightnessMultiplier;
            flashColor.b *= brightnessMultiplier;
            // Don't clamp RGB - let it go above 1.0 for HDR-like bright effects
            // Only clamp alpha
            flashColor.a = Mathf.Clamp01(flashColor.a);

            if (shouldLogFlash)
            {
                //Log.Message($"[Barrel Flash Debug] Flash scale: {flashScale:F2} (size: {Extension.firingAnimation.flashSize}, intensity: {intensity:F2})");
                //Log.Message($"[Barrel Flash Debug] Flash color: R={flashColor.r:F2}, G={flashColor.g:F2}, B={flashColor.b:F2}, A={flashColor.a:F2} (brightness: {Extension.firingAnimation.flashBrightness})");
            }

            // Draw flash using Graphics.DrawMesh with glow shader
            // Use multi-layer approach for stronger glow effect
            try
            {
                if (flashScale > 0.01f && flashMaterial != null)
                {
                    // Create rotation matrix to face the barrel direction
                    Quaternion flashRotation = Quaternion.Euler(0f, barrelRotation, 0f);

                    // Layer 1: Large outer glow (soft, dim halo)
                    float glowScale = flashScale * 3f; // 3x larger for soft halo
                    Color glowColor = flashColor * 0.3f; // 30% brightness for outer glow
                    glowColor.a *= 0.5f; // More transparent

                    Matrix4x4 glowMatrix = Matrix4x4.TRS(
                        flashPos,
                        flashRotation,
                        new Vector3(glowScale, 1f, glowScale)
                    );

                    Material glowMaterial = new Material(flashMaterial);
                    glowMaterial.color = glowColor;

                    Graphics.DrawMesh(
                        MeshPool.plane10,
                        glowMatrix,
                        glowMaterial,
                        0
                    );

                    // Layer 2: Medium glow (adds depth)
                    float midGlowScale = flashScale * 1.8f;
                    Color midGlowColor = flashColor * 0.6f;
                    midGlowColor.a *= 0.7f;

                    Matrix4x4 midGlowMatrix = Matrix4x4.TRS(
                        flashPos,
                        flashRotation,
                        new Vector3(midGlowScale, 1f, midGlowScale)
                    );

                    Material midGlowMaterial = new Material(flashMaterial);
                    midGlowMaterial.color = midGlowColor;

                    Graphics.DrawMesh(
                        MeshPool.plane10,
                        midGlowMatrix,
                        midGlowMaterial,
                        0
                    );

                    // Layer 3: Core flash (bright center)
                    Matrix4x4 flashMatrix = Matrix4x4.TRS(
                        flashPos,
                        flashRotation,
                        new Vector3(flashScale, 1f, flashScale)
                    );

                    Material flashMaterialCore = new Material(flashMaterial);
                    flashMaterialCore.color = flashColor; // Full brightness

                    Graphics.DrawMesh(
                        MeshPool.plane10,
                        flashMatrix,
                        flashMaterialCore,
                        0
                    );

                    // Clean up temporary materials (Unity will handle this at end of frame)
                    // Don't need explicit Destroy - letting GC handle it is fine for per-frame materials

                    if (shouldLogFlash)
                    {
                        //Log.Message($"[Barrel Flash Debug] Drew multi-layer flash at ({flashPos.x:F2}, {flashPos.y:F2}, {flashPos.z:F2}) with scale {flashScale:F2}");
                    }
                }
                else if (shouldLogFlash)
                {
                    //Log.Message($"[Barrel Flash Debug] Skipping flash drawing - scale too small: {flashScale:F2} or material null: {flashMaterial == null}");
                }
            }
            catch
            {
                //Log.Warning($"[Barrel Flash Debug] Error drawing flash mesh: {ex.Message}");
            }
        }

        /// <summary>
        /// Expose data for saving/loading.
        /// </summary>
        public override void PostExposeData()
        {
            base.PostExposeData();

            Scribe_Values.Look(ref selectedRPMIndex, "selectedRPMIndex", 0);
            Scribe_Values.Look(ref selectedBurstCountIndex, "selectedBurstCountIndex", 0);

            Scribe_Values.Look(ref recoilTicksRemaining, "recoilTicksRemaining", 0);
            Scribe_Values.Look(ref currentRecoilDistance, "currentRecoilDistance", 0f);
            Scribe_Values.Look(ref currentRecoilAngle, "currentRecoilAngle", 0f);
            Scribe_Values.Look(ref currentSpinFrame, "currentSpinFrame", 0f);
            Scribe_Values.Look(ref currentRPM, "currentRPM", 0f);
            Scribe_Values.Look(ref spinningState, "spinningState", SpinningState.Idle);
            Scribe_Values.Look(ref hasFiredThisSpinCycle, "hasFiredThisSpinCycle", false);
            Scribe_Values.Look(ref warmupTime, "warmupTime", 0f);
            Scribe_Values.Look(ref firingTicksRemaining, "firingTicksRemaining", 0);
            Scribe_Values.Look(ref currentSequentialBarrel, "currentSequentialBarrel", 0);

            // Save/load per-barrel firing state
            List<int> barrelFiringTicksList = null;
            List<float> barrelFiringRotationList = null;
            if (Scribe.mode == LoadSaveMode.Saving)
            {
                if (barrelFiringTicksRemaining != null)
                    barrelFiringTicksList = barrelFiringTicksRemaining.ToList();
                if (barrelFiringRotation != null)
                    barrelFiringRotationList = barrelFiringRotation.ToList();
            }
            Scribe_Collections.Look(ref barrelFiringTicksList, "barrelFiringTicksRemaining", LookMode.Value);
            Scribe_Collections.Look(ref barrelFiringRotationList, "barrelFiringRotation", LookMode.Value);
            if (Scribe.mode == LoadSaveMode.LoadingVars)
            {
                if (barrelFiringTicksList != null)
                    barrelFiringTicksRemaining = barrelFiringTicksList.ToArray();
                else
                    barrelFiringTicksRemaining = new int[0];

                if (barrelFiringRotationList != null)
                    barrelFiringRotation = barrelFiringRotationList.ToArray();
                else
                    barrelFiringRotation = new float[0];
            }
            
            // Save/load per-barrel recoil state
            List<int> barrelRecoilTicksList = null;
            List<float> barrelRecoilDistanceList = null;
            if (Scribe.mode == LoadSaveMode.Saving)
            {
                if (barrelRecoilTicksRemaining != null)
                    barrelRecoilTicksList = barrelRecoilTicksRemaining.ToList();
                if (barrelRecoilDistance != null)
                    barrelRecoilDistanceList = barrelRecoilDistance.ToList();
            }
            Scribe_Collections.Look(ref barrelRecoilTicksList, "barrelRecoilTicksRemaining", LookMode.Value);
            Scribe_Collections.Look(ref barrelRecoilDistanceList, "barrelRecoilDistance", LookMode.Value);
            if (Scribe.mode == LoadSaveMode.LoadingVars)
            {
                if (barrelRecoilTicksList != null)
                    barrelRecoilTicksRemaining = barrelRecoilTicksList.ToArray();
                else
                    barrelRecoilTicksRemaining = new int[0];
                    
                if (barrelRecoilDistanceList != null)
                    barrelRecoilDistance = barrelRecoilDistanceList.ToArray();
                else
                    barrelRecoilDistance = new float[0];
            }

            // Reinitialize spinning animation mode and sound definitions after loading
            if (Scribe.mode == LoadSaveMode.LoadingVars)
            {
                if (Extension.spinningAnimation != null && Extension.spinningAnimation.enabled)
                {
                    isCyclingMode = Extension.spinningAnimation.animationMode == "Cycling";
                }
                InitializeSoundDefs();
            }
        }
    }
}
