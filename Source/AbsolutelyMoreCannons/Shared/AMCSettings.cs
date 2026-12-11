using System;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Mod settings for Absolutely More Cannons - CE Version.
    /// Provides toggles for various debug logging categories.
    /// </summary>
    public class AMCSettings : ModSettings
    {
        // === Master Logging Toggle ===
        public bool enableLogging = false;

        // === Projectile Launch Logging ===
        private bool _logElevationLaunch = false;
        private bool _logRotationLaunch = false;
        private bool _logTurretClamping = false;

        public bool logElevationLaunch { get => enableLogging && _logElevationLaunch; set => _logElevationLaunch = value; }
        public bool logRotationLaunch { get => enableLogging && _logRotationLaunch; set => _logRotationLaunch = value; }
        public bool logTurretClamping { get => enableLogging && _logTurretClamping; set => _logTurretClamping = value; }
        
        // === Diagnostic Logging ===
        private bool _logRotationDiagnostics = false;
        private bool _logStartup = true;
        private bool _logTemporaryDebug = false;
        private bool _logFragmentProjectiles = false;
        private bool _logVerticalAngleDetailed = false;
        private bool _logTurretViewTransfer = false;

        public bool logRotationDiagnostics { get => enableLogging && _logRotationDiagnostics; set => _logRotationDiagnostics = value; }
        public bool logStartup { get => enableLogging && _logStartup; set => _logStartup = value; }
        public bool logTemporaryDebug { get => enableLogging && _logTemporaryDebug; set => _logTemporaryDebug = value; }
        public bool logFragmentProjectiles { get => enableLogging && _logFragmentProjectiles; set => _logFragmentProjectiles = value; }
        public bool logVerticalAngleDetailed { get => enableLogging && _logVerticalAngleDetailed; set => _logVerticalAngleDetailed = value; }
        public bool logTurretViewTransfer { get => enableLogging && _logTurretViewTransfer; set => _logTurretViewTransfer = value; }

        // === Individual Accuracy Tuning (0-100%) ===
        public float swayReductionPercent = 0f;    // 0% = full sway, 100% = no sway
        public float recoilReductionPercent = 0f;  // 0% = full recoil, 100% = no recoil
        public float spreadReductionPercent = 0f;  // 0% = full spread, 100% = no spread
        public bool showAccuracyOverrideInspect = true; // Show per-turret accuracy overrides in inspect panel
        public bool showBallisticsOverlay = true; // Show live on-screen turret ballistics telemetry overlay
        public bool showTargetingOverlay = true; // Show live on-screen selected turret targeting HUD

        // === Ammo Fabricator AI Bubbles ===
        public bool enableFabricatorBubbles = true;
        public bool syncWithInteractionBubbles = true;
        public float fabricatorBubbleFrequencyMultiplier = 1.0f;

        // === Turret Component Logging ===
        private bool _logTurretBarrel = false;
        private bool _logTurretModeSwap = false;
        private bool _logTurretAmmo = false;
        private bool _logTurretTarget = false;
        private bool _logTurretFireTimestamp = false;
        private bool _logFCS = false;

        public bool logTurretBarrel { get => enableLogging && _logTurretBarrel; set => _logTurretBarrel = value; }
        public bool logTurretModeSwap { get => enableLogging && _logTurretModeSwap; set => _logTurretModeSwap = value; }
        public bool logTurretAmmo { get => enableLogging && _logTurretAmmo; set => _logTurretAmmo = value; }
        public bool logTurretTarget { get => enableLogging && _logTurretTarget; set => _logTurretTarget = value; }
        public bool logTurretFireTimestamp { get => enableLogging && _logTurretFireTimestamp; set => _logTurretFireTimestamp = value; }
        public bool logFCS { get => enableLogging && _logFCS; set => _logFCS = value; }

        // === General Component Logging ===
        private bool _logRotation = false;
        private bool _logAnimation = false;
        private bool _logTurretSmoke = false;
        private bool _logTurretSmokeParticleTelemetry = false;
        private bool _logTurretSmokeParticleTick = false;
        private bool _logProjectileOffsets = false;
        private bool _logAirburstDetonation = false;
        private bool _logProjectileTracers = false;
        private bool _logMuzzleFlashMod = false;

        public bool logRotation { get => enableLogging && _logRotation; set => _logRotation = value; }
        public bool logAnimation { get => enableLogging && _logAnimation; set => _logAnimation = value; }
        public bool logTurretSmoke { get => enableLogging && _logTurretSmoke; set => _logTurretSmoke = value; }
        public bool logTurretSmokeParticleTelemetry { get => enableLogging && _logTurretSmokeParticleTelemetry; set => _logTurretSmokeParticleTelemetry = value; }
        public bool logTurretSmokeParticleTick { get => enableLogging && _logTurretSmokeParticleTick; set => _logTurretSmokeParticleTick = value; }
        public bool logProjectileOffsets { get => enableLogging && _logProjectileOffsets; set => _logProjectileOffsets = value; }
        public bool logAirburstDetonation { get => enableLogging && _logAirburstDetonation; set => _logAirburstDetonation = value; }
        public bool logProjectileTracers { get => enableLogging && _logProjectileTracers; set => _logProjectileTracers = value; }
        public bool logMuzzleFlashMod { get => enableLogging && _logMuzzleFlashMod; set => _logMuzzleFlashMod = value; }

        /// <summary>
        /// Check if third-party Muzzle Flash mod (by IssacZhuang) is loaded in current session.
        /// </summary>
        public static bool IsMuzzleFlashModActive => Verse.GenTypes.GetTypeInAnyAssembly("MuzzleFlash.Patch.HarmonyPatch_Verb") != null 
                                                   || HarmonyLib.AccessTools.TypeByName("MuzzleFlash.Patch.HarmonyPatch_Verb") != null;

        /// <summary>
        /// Save and load settings from XML
        /// </summary>
        public override void ExposeData()
        {
            base.ExposeData();

            // Master Logging Toggle
            Scribe_Values.Look(ref enableLogging, "enableLogging", false);

            // Projectile Launch Logging
            Scribe_Values.Look(ref _logElevationLaunch, "logElevationLaunch", false);
            Scribe_Values.Look(ref _logRotationLaunch, "logRotationLaunch", false);
            Scribe_Values.Look(ref _logTurretClamping, "logTurretClamping", false);
            
            // Diagnostic Logging
            Scribe_Values.Look(ref _logRotationDiagnostics, "logRotationDiagnostics", false);
            Scribe_Values.Look(ref _logStartup, "logStartup", true);
            Scribe_Values.Look(ref _logTemporaryDebug, "logTemporaryDebug", false);
            Scribe_Values.Look(ref _logFragmentProjectiles, "logFragmentProjectiles", false);
            Scribe_Values.Look(ref _logVerticalAngleDetailed, "logVerticalAngleDetailed", false);
            Scribe_Values.Look(ref _logTurretViewTransfer, "logTurretViewTransfer", false);
            Scribe_Values.Look(ref swayReductionPercent, "swayReductionPercent", 0f);
            Scribe_Values.Look(ref recoilReductionPercent, "recoilReductionPercent", 0f);
            Scribe_Values.Look(ref spreadReductionPercent, "spreadReductionPercent", 0f);
            Scribe_Values.Look(ref showAccuracyOverrideInspect, "showAccuracyOverrideInspect", true);
            Scribe_Values.Look(ref showBallisticsOverlay, "showBallisticsOverlay", true);
            Scribe_Values.Look(ref showTargetingOverlay, "showTargetingOverlay", true);
            Scribe_Values.Look(ref enableFabricatorBubbles, "enableFabricatorBubbles", true);
            Scribe_Values.Look(ref syncWithInteractionBubbles, "syncWithInteractionBubbles", true);
            Scribe_Values.Look(ref fabricatorBubbleFrequencyMultiplier, "fabricatorBubbleFrequencyMultiplier", 1.0f);

            // Turret Component Logging
            Scribe_Values.Look(ref _logTurretBarrel, "logTurretBarrel", false);
            Scribe_Values.Look(ref _logTurretModeSwap, "logTurretModeSwap", false);
            Scribe_Values.Look(ref _logTurretAmmo, "logTurretAmmo", false);
            Scribe_Values.Look(ref _logTurretTarget, "logTurretTarget", false);
            Scribe_Values.Look(ref _logTurretFireTimestamp, "logTurretFireTimestamp", false);
            Scribe_Values.Look(ref _logFCS, "logFCS", false);

            // General Component Logging
            Scribe_Values.Look(ref _logRotation, "logRotation", false);
            Scribe_Values.Look(ref _logAnimation, "logAnimation", false);
            Scribe_Values.Look(ref _logTurretSmoke, "logTurretSmoke", false);
            Scribe_Values.Look(ref _logTurretSmokeParticleTelemetry, "logTurretSmokeParticleTelemetry", false);
            Scribe_Values.Look(ref _logTurretSmokeParticleTick, "logTurretSmokeParticleTick", false);
            Scribe_Values.Look(ref _logProjectileOffsets, "logProjectileOffsets", false);
            Scribe_Values.Look(ref _logAirburstDetonation, "logAirburstDetonation", false);
            Scribe_Values.Look(ref _logProjectileTracers, "logProjectileTracers", false);
            Scribe_Values.Look(ref _logMuzzleFlashMod, "logMuzzleFlashMod", false);
            
            // Log settings after they're loaded/saved ONLY if startup logging is enabled
            if ((Scribe.mode == LoadSaveMode.LoadingVars || Scribe.mode == LoadSaveMode.Saving) && logStartup)
            {
                LogCurrentSettings();
            }
        }
        
        /// <summary>
        /// Log the current mod settings values
        /// </summary>
        private void LogCurrentSettings()
        {
            if (!enableLogging) return;

            Log.Message("[AMC] =======================================");
            Log.Message("[AMC] Mod Settings:");
            Log.Message("[AMC] =======================================");
            Log.Message($"[AMC] Master Logging Enabled: {enableLogging}");
            Log.Message($"[AMC] Elevation Launch Logging: {logElevationLaunch}");
            Log.Message($"[AMC] Rotation Launch Logging: {logRotationLaunch}");
            Log.Message($"[AMC] Turret Clamping Logging: {logTurretClamping}");
            Log.Message($"[AMC] ");
            Log.Message($"[AMC] Rotation Diagnostics Logging: {logRotationDiagnostics}");
            Log.Message($"[AMC] Startup Logging: {logStartup}");
            Log.Message("[AMC] Temporary Debug Logging: " + logTemporaryDebug);
            Log.Message("[AMC] Fragment Projectile Logging: " + logFragmentProjectiles);
            Log.Message("[AMC] Vertical Angle Detailed Logging: " + logVerticalAngleDetailed);
            Log.Message("[AMC] Turret View Transfer Logging: " + logTurretViewTransfer);
            Log.Message("[AMC] Sway Reduction: " + swayReductionPercent + "%");
            Log.Message("[AMC] Recoil Reduction: " + recoilReductionPercent + "%");
            Log.Message("[AMC] Spread Reduction: " + spreadReductionPercent + "%");
            Log.Message($"[AMC] ");
            Log.Message($"[AMC] Turret Barrel Logging: {logTurretBarrel}");
            Log.Message($"[AMC] Turret Mode Swap Logging: {logTurretModeSwap}");
            Log.Message($"[AMC] Turret Ammo Logging: {logTurretAmmo}");
            Log.Message($"[AMC] Turret Target Logging: {logTurretTarget}");
            Log.Message($"[AMC] Turret Fire Timestamp Logging: {logTurretFireTimestamp}");
            Log.Message($"[AMC] FCS Telemetry Logging: {logFCS}");
            Log.Message($"[AMC] ");
            Log.Message($"[AMC] Rotation Logging: {logRotation}");
            Log.Message($"[AMC] Animation Logging: {logAnimation}");
            Log.Message($"[AMC] Turret Smoke Logging: {logTurretSmoke}");
            Log.Message($"[AMC] Turret Smoke Particle Telemetry: {logTurretSmokeParticleTelemetry}");
            Log.Message($"[AMC] Turret Smoke Particle Tick Logging: {logTurretSmokeParticleTick}");
            Log.Message("[AMC] Projectile Offsets Logging: " + logProjectileOffsets);
            Log.Message("[AMC] Airburst Detonation Logging: " + logAirburstDetonation);
            if (IsMuzzleFlashModActive)
            {
                Log.Message("[AMC] Muzzle Flash Mod Logging: " + logMuzzleFlashMod);
            }
            Log.Message("[AMC] =======================================");
        }

        // Scroll position for settings window
        private Vector2 scrollPosition = Vector2.zero;
        
        /// <summary>
        /// Draw the settings UI
        /// </summary>
        public void DoSettingsWindowContents(Rect inRect)
        {
            float contentHeight = enableLogging ? 2000f : 800f;
            // Create scrollable view
            Rect viewRect = new Rect(0f, 0f, inRect.width - 16f, contentHeight);
            Widgets.BeginScrollView(inRect, ref scrollPosition, viewRect);
            
            Listing_Standard listing = new Listing_Standard();
            listing.Begin(viewRect);

            // === HEADER ===
            Text.Font = GameFont.Medium;
            Text.Anchor = TextAnchor.MiddleCenter;
            Widgets.Label(listing.GetRect(40f), "AMC_Settings_Title".Translate());
            Text.Anchor = TextAnchor.UpperLeft;
            Text.Font = GameFont.Small;
            listing.Gap();

            // =========================================================================
            // === GAMEPLAY RELATED SETTINGS (POSITIONED ON TOP OF LIST) ===
            // =========================================================================


            // The accuracy sliders and the inspect switch act in both modes: with Combat Extended through
            // HarmonyPatches_AccuracyControl's patches on its verb, without it through the kernel's own accuracy model
            // (Standalone/Verbs/ShotAccuracy.cs, phase 5 Task 10; docs/TODO.md 45). Until then they were drawn with CE only.
            // === ACCURACY TUNING ===
            Widgets.Label(listing.GetRect(30f), "═══ " + "AMC_Settings_HeaderAccuracy".Translate() + " ═══");
            listing.Gap(4);
            
            // Sway Reduction Slider
            Rect swayLabelRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(swayLabelRect, "AMC_Settings_SwayReduction".TranslateExact(swayReductionPercent.ToString("F0")));
            Rect swaySliderRect = listing.GetRect(22f);
            swayReductionPercent = Widgets.HorizontalSlider(swaySliderRect, swayReductionPercent, 0f, 100f, true);
            listing.Gap(4);
            Text.Font = GameFont.Tiny;
            Rect swayHelpRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(swayHelpRect, "  " + "AMC_Settings_SwayReductionHelp".Translate());
            Text.Font = GameFont.Small;
            listing.Gap(8);
            
            // Recoil Reduction Slider
            Rect recoilLabelRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(recoilLabelRect, "AMC_Settings_RecoilReduction".TranslateExact(recoilReductionPercent.ToString("F0")));
            Rect recoilSliderRect = listing.GetRect(22f);
            recoilReductionPercent = Widgets.HorizontalSlider(recoilSliderRect, recoilReductionPercent, 0f, 100f, true);
            listing.Gap(4);
            Text.Font = GameFont.Tiny;
            Rect recoilHelpRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(recoilHelpRect, "  " + "AMC_Settings_RecoilReductionHelp".Translate());
            Text.Font = GameFont.Small;
            listing.Gap(8);
            
            // Spread Reduction Slider
            Rect spreadLabelRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(spreadLabelRect, "AMC_Settings_SpreadReduction".TranslateExact(spreadReductionPercent.ToString("F0")));
            Rect spreadSliderRect = listing.GetRect(22f);
            spreadReductionPercent = Widgets.HorizontalSlider(spreadSliderRect, spreadReductionPercent, 0f, 100f, true);
            listing.Gap(4);
            Text.Font = GameFont.Tiny;
            Rect spreadHelpRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(spreadHelpRect, "  " + "AMC_Settings_SpreadReductionHelp".Translate());
            Text.Font = GameFont.Small;

            listing.Gap(8);
            
            // Show Accuracy Override Info
            listing.CheckboxLabeled(
                "AMC_Settings_ShowAccuracyOverride".Translate(),
                ref showAccuracyOverrideInspect,
                "AMC_Settings_ShowAccuracyOverrideTip".Translate()
            );

            // The two on-screen viewers exist only with Combat Extended (their only readers are in BackendCE/); the
            // owner left both out of the no-CE mode (2026-12-05). Backend.IsCE is a constant: the CE build is unchanged.
            if (Backend.IsCE)
            {
                listing.Gap(6);

                listing.CheckboxLabeled(
                    "AMC_Settings_ShowBallisticsViewer".Translate(),
                    ref showBallisticsOverlay,
                    "AMC_Settings_ShowBallisticsViewerTip".Translate()
                );

                listing.Gap(6);

                listing.CheckboxLabeled(
                    "AMC_Settings_ShowTargetingViewer".Translate(),
                    ref showTargetingOverlay,
                    "AMC_Settings_ShowTargetingViewerTip".Translate()
                );
            }

            listing.Gap(12);

            // === AMMO FABRICATOR AI BUBBLES ===
            Widgets.Label(listing.GetRect(30f), "═══ " + "AMC_Settings_HeaderBubbles".Translate() + " ═══");
            listing.Gap(4);
            listing.CheckboxLabeled(
                "AMC_Settings_EnableBubbles".Translate(),
                ref enableFabricatorBubbles,
                "AMC_Settings_EnableBubblesTip".Translate()
            );
            if (enableFabricatorBubbles)
            {
                listing.CheckboxLabeled(
                    "AMC_Settings_SyncBubbles".Translate(),
                    ref syncWithInteractionBubbles,
                    "AMC_Settings_SyncBubblesTip".Translate()
                );
                Rect freqLabelRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(freqLabelRect, "AMC_Settings_BubbleFrequency".TranslateExact(fabricatorBubbleFrequencyMultiplier.ToString("F2")));
                Rect freqSliderRect = listing.GetRect(22f);
                fabricatorBubbleFrequencyMultiplier = Widgets.HorizontalSlider(freqSliderRect, fabricatorBubbleFrequencyMultiplier, 0.25f, 3.0f, true);
            }

            listing.Gap(16);

            // =========================================================================
            // === DEBUG LOGGING (UPPER LEVEL TOGGLE AND LOG TOGGLES) ===
            // =========================================================================

            Widgets.Label(listing.GetRect(30f), "═══ " + "AMC_Settings_HeaderLogging".Translate() + " ═══");
            listing.Gap(4);

            listing.CheckboxLabeled(
                "AMC_Settings_EnableLogging".Translate(),
                ref enableLogging,
                "AMC_Settings_EnableLoggingTip".Translate()
            );
            Text.Font = GameFont.Tiny;
            Rect masterHelpRect = listing.GetRect(Text.LineHeight);
            Widgets.Label(masterHelpRect, "  " + "AMC_Settings_EnableLoggingHelp".Translate());
            Text.Font = GameFont.Small;

            if (enableLogging)
            {
                listing.Gap(12);

                // === PROJECTILE LAUNCH LOGGING ===
                Widgets.Label(listing.GetRect(30f), "  ═══ " + "AMC_Settings_HeaderLaunchLogging".Translate() + " ═══");
                listing.Gap(4);
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogElevation".Translate(),
                    ref _logElevationLaunch
                );
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogRotationLaunch".Translate(),
                    ref _logRotationLaunch
                );

                // Read only by the rotation-clamping patch on Combat Extended's ShiftTarget, which the kernel verb lacks.
                if (Backend.IsCE)
                {
                    listing.CheckboxLabeled(
                        "  " + "AMC_Settings_LogClamping".Translate(),
                        ref _logTurretClamping
                    );
                }

                listing.Gap();

                // === DIAGNOSTIC LOGGING ===
                Widgets.Label(listing.GetRect(30f), "  ═══ " + "AMC_Settings_HeaderDiagnosticLogging".Translate() + " ═══");
                listing.Gap(4);
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogRotationDiagnostics".Translate(),
                    ref _logRotationDiagnostics
                );
                
                listing.Gap(4);
                Text.Font = GameFont.Tiny;
                Rect diagHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(diagHelpRect, "    " + "AMC_Settings_LogRotationDiagnosticsHelp".Translate());
                Text.Font = GameFont.Small;
                
                listing.Gap(8);
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogStartup".Translate(),
                    ref _logStartup
                );
                
                listing.Gap(4);
                Text.Font = GameFont.Tiny;
                Rect startupHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(startupHelpRect, "    " + "AMC_Settings_LogStartupHelp".Translate());
                Text.Font = GameFont.Small;
                
                listing.Gap(8);
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogTemporary".Translate(),
                    ref _logTemporaryDebug
                );
                
                // Fragment tracking is read only in BackendCE/ (HarmonyPatches_ProjectileTracking).
                if (Backend.IsCE && _logTemporaryDebug)
                {
                    listing.Gap(4);
                    listing.CheckboxLabeled(
                        "    └─ " + "AMC_Settings_LogFragments".Translate(),
                        ref _logFragmentProjectiles
                    );
                    Text.Font = GameFont.Tiny;
                    Rect fragHelpRect = listing.GetRect(Text.LineHeight);
                    Widgets.Label(fragHelpRect, "       " + "AMC_Settings_LogFragmentsHelp".Translate());
                    Text.Font = GameFont.Small;
                }
                
                listing.Gap(4);
                Text.Font = GameFont.Tiny;
                Rect tempDebugHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(tempDebugHelpRect, "    " + "AMC_Settings_LogTemporaryHelp".Translate());
                Text.Font = GameFont.Small;

                listing.Gap(8);
                
                // Read only by the detailed-logging patch on Combat Extended's ShiftTarget, which the kernel verb lacks.
                if (Backend.IsCE)
                {
                    listing.CheckboxLabeled(
                        "  " + "AMC_Settings_LogVerticalAngle".Translate(),
                        ref _logVerticalAngleDetailed
                    );

                    listing.Gap(4);
                    Text.Font = GameFont.Tiny;
                    Rect vertAngleHelpRect = listing.GetRect(Text.LineHeight);
                    Widgets.Label(vertAngleHelpRect, "    " + "AMC_Settings_LogVerticalAngleHelp".Translate());
                    Text.Font = GameFont.Small;

                    listing.Gap(8);
                }

                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogViewTransfer".Translate(),
                    ref _logTurretViewTransfer
                );
                
                listing.Gap(4);
                Text.Font = GameFont.Tiny;
                Rect viewTransferHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(viewTransferHelpRect, "    " + "AMC_Settings_LogViewTransferHelp".Translate());
                Text.Font = GameFont.Small;

                listing.Gap();

                // === TURRET COMPONENT LOGGING ===
                Widgets.Label(listing.GetRect(30f), "  ═══ " + "AMC_Settings_HeaderTurretLogging".Translate() + " ═══");
                listing.Gap(4);

                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogBarrel".Translate(),
                    ref _logTurretBarrel
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogModeSwap".Translate(),
                    ref _logTurretModeSwap
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogAmmo".Translate(),
                    ref _logTurretAmmo
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogTarget".Translate(),
                    ref _logTurretTarget
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogFireTimestamp".Translate(),
                    ref _logTurretFireTimestamp
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogFCS".Translate(),
                    ref _logFCS,
                    "AMC_Settings_LogFCSTip".Translate()
                );

                listing.Gap();

                // === GENERAL COMPONENT LOGGING ===
                Widgets.Label(listing.GetRect(30f), "  ═══ " + "AMC_Settings_HeaderGeneralLogging".Translate() + " ═══");
                listing.Gap(4);

                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogRotation".Translate(),
                    ref _logRotation
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogAnimation".Translate(),
                    ref _logAnimation
                );
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogSmoke".Translate(),
                    ref _logTurretSmoke
                );
                
                listing.Gap(4);
                listing.CheckboxLabeled(
                    "    └─ " + "AMC_Settings_LogSmokeTelemetry".Translate(),
                    ref _logTurretSmokeParticleTelemetry
                );
                Text.Font = GameFont.Tiny;
                Rect telemetryHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(telemetryHelpRect, "       " + "AMC_Settings_LogSmokeTelemetryHelp".Translate());
                Text.Font = GameFont.Small;
                
                listing.Gap(4);
                listing.CheckboxLabeled(
                    "    └─ " + "AMC_Settings_LogSmokeTick".Translate(),
                    ref _logTurretSmokeParticleTick
                );
                Text.Font = GameFont.Tiny;
                Rect tickHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(tickHelpRect, "       " + "AMC_Settings_LogSmokeTickHelp".Translate());
                Text.Font = GameFont.Small;

                listing.Gap(8);
                
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogProjectileOffsets".Translate(),
                    ref _logProjectileOffsets
                );
                Text.Font = GameFont.Tiny;
                Rect offsetHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(offsetHelpRect, "    " + "AMC_Settings_LogProjectileOffsetsHelp".Translate());
                Text.Font = GameFont.Small;

                listing.Gap(4);
                listing.CheckboxLabeled(
                    "  " + "AMC_Settings_LogTracers".Translate(),
                    ref _logProjectileTracers
                );
                Text.Font = GameFont.Tiny;
                Rect tracerHelpRect = listing.GetRect(Text.LineHeight);
                Widgets.Label(tracerHelpRect, "    " + "AMC_Settings_LogTracersHelp".Translate());
                Text.Font = GameFont.Small;

                if (IsMuzzleFlashModActive)
                {
                    listing.Gap(4);
                    listing.CheckboxLabeled(
                        "  " + "AMC_Settings_LogMuzzleFlashMod".Translate(),
                        ref _logMuzzleFlashMod
                    );
                    Text.Font = GameFont.Tiny;
                    Rect mfHelpRect = listing.GetRect(Text.LineHeight);
                    Widgets.Label(mfHelpRect, "    " + "AMC_Settings_LogMuzzleFlashModHelp".Translate());
                    Text.Font = GameFont.Small;
                }

                listing.Gap(12);

                // === QUICK ACTIONS ===
                Widgets.Label(listing.GetRect(30f), "  ═══ " + "AMC_Settings_HeaderQuickActions".Translate() + " ═══");
                listing.Gap(4);

                if (listing.ButtonText("AMC_Settings_EnableAllLogs".Translate()))
                {
                    EnableAllLogs();
                }
                if (listing.ButtonText("AMC_Settings_DisableAllLogs".Translate()))
                {
                    DisableAllLogs();
                }
                if (listing.ButtonText("AMC_Settings_EnableLaunchLogsOnly".Translate()))
                {
                    EnableAllLogs();
                    _logElevationLaunch = true;
                    _logRotationLaunch = true;
                    _logStartup = false;
                    _logRotationDiagnostics = false;
                    _logVerticalAngleDetailed = false;
                    _logTurretBarrel = false;
                    _logTurretModeSwap = false;
                    _logTurretAmmo = false;
                    _logTurretTarget = false;
                    _logTurretFireTimestamp = false;
                    _logFCS = false;
                    _logRotation = false;
                    _logAnimation = false;
                    _logTurretSmoke = false;
                    _logTurretSmokeParticleTelemetry = false;
                    _logTurretSmokeParticleTick = false;
                    _logProjectileOffsets = false;
                    _logAirburstDetonation = false;
                    _logProjectileTracers = false;
                    _logTemporaryDebug = false;
                    _logFragmentProjectiles = false;
                    _logTurretViewTransfer = false;
                    _logMuzzleFlashMod = false;
                }
            }

            listing.End();
            Widgets.EndScrollView();
        }

        private void EnableAllLogs()
        {
            enableLogging = true;
            _logElevationLaunch = true;
            _logRotationLaunch = true;
            _logTurretClamping = true;
            _logStartup = true;
            _logRotationDiagnostics = true;
            _logVerticalAngleDetailed = true;
            _logTurretBarrel = true;
            _logTurretModeSwap = true;
            _logTurretAmmo = true;
            _logTurretTarget = true;
            _logTurretFireTimestamp = true;
            _logFCS = true;
            _logRotation = true;
            _logAnimation = true;
            _logTurretSmoke = true;
            _logTurretSmokeParticleTelemetry = true;
            _logTurretSmokeParticleTick = true;
            _logProjectileOffsets = true;
            _logAirburstDetonation = true;
            _logProjectileTracers = true;
            _logTemporaryDebug = true;
            _logFragmentProjectiles = true;
            _logTurretViewTransfer = true;
            if (IsMuzzleFlashModActive)
            {
                _logMuzzleFlashMod = true;
            }
        }

        private void DisableAllLogs()
        {
            enableLogging = false;
            _logElevationLaunch = false;
            _logRotationLaunch = false;
            _logTurretClamping = false;
            _logStartup = false;
            _logRotationDiagnostics = false;
            _logVerticalAngleDetailed = false;
            _logTurretBarrel = false;
            _logTurretModeSwap = false;
            _logTurretAmmo = false;
            _logTurretTarget = false;
            _logTurretFireTimestamp = false;
            _logFCS = false;
            _logRotation = false;
            _logAnimation = false;
            _logTurretSmoke = false;
            _logTurretSmokeParticleTelemetry = false;
            _logTurretSmokeParticleTick = false;
            _logProjectileOffsets = false;
            _logAirburstDetonation = false;
            _logProjectileTracers = false;
            _logTemporaryDebug = false;
            _logFragmentProjectiles = false;
            _logTurretViewTransfer = false;
            _logMuzzleFlashMod = false;
        }
    }
}
