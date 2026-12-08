using System.Reflection;
using CombatExtended;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Harmony patch for Verb_LaunchProjectileCE.TryCastShot.
    /// Manages rotary spray discipline (mid-burst target chaining across a cone).
    /// </summary>
    [HarmonyPatch(typeof(Verb_LaunchProjectileCE), nameof(Verb_LaunchProjectileCE.TryCastShot))]
    public static class Patch_Verb_LaunchProjectileCE_SprayDiscipline
    {
        private static readonly FieldInfo verbTargetField = AccessTools.Field(typeof(Verb), "currentTarget");
        private static readonly FieldInfo burstShotsLeftField = AccessTools.Field(typeof(Verb), "burstShotsLeft");

        private static void ApplyTargetSwitch(Verb_LaunchProjectileCE verb, Thing caster, LocalTargetInfo newTarget)
        {
            if (verbTargetField != null)
            {
                verbTargetField.SetValue(verb, newTarget);
            }

            if (caster is Building_Turret turret)
            {
                FieldInfo turretTargetField = HarmonyPatches.GetCurrentTargetField(turret.GetType());
                if (turretTargetField != null)
                {
                    turretTargetField.SetValue(turret, newTarget);
                }
            }
        }

        private static void SyncTurretTargetWithVerb(Verb_LaunchProjectileCE verb, Thing caster)
        {
            if (verb == null || !(caster is Building_Turret turret)) return;
            LocalTargetInfo verbTarget = verb.CurrentTarget;
            if (!verbTarget.IsValid) return;

            if (turret.CurrentTarget != verbTarget)
            {
                FieldInfo turretTargetField = HarmonyPatches.GetCurrentTargetField(turret.GetType());
                if (turretTargetField != null)
                {
                    turretTargetField.SetValue(turret, verbTarget);
                }
            }
        }

        /// <summary>
        /// The player's forced target of the verb's turret (vanilla's <c>Building_Turret.ForcedTarget</c>, which CE's turret
        /// inherits), or <see cref="LocalTargetInfo.Invalid"/> when there is none or the caster is not a turret.
        /// </summary>
        private static LocalTargetInfo ForcedTargetOf(Thing caster) =>
            caster is Building_Turret turret ? turret.ForcedTarget : LocalTargetInfo.Invalid;

        // Releases the trigger: no shots left in the burst and the comp's shot count reset (the verb's target and the
        // turret's are left as they are).
        private static void ReleaseTrigger(Verb_LaunchProjectileCE verb, CompTurretSprayDiscipline sprayComp)
        {
            if (burstShotsLeftField != null)
            {
                burstShotsLeftField.SetValue(verb, 0);
            }
            sprayComp.ResetShotCount();
        }

        private static void NotifyForcedRelease(Verb_LaunchProjectileCE verb, Thing caster, CompTurretSprayDiscipline sprayComp, LocalTargetInfo target, string why)
        {
            if (caster is Building_Turret turret && turret.Map != null)
            {
                turret.Map.GetComponent<MapComponent_TurretTargetingOverlay>()
                    ?.NotifySprayDisciplineTriggerRelease(turret, verb, target, sprayComp.EvaluateCone(verb, target), why);
            }

            var settings = TurretBarrelAnimationMod.settings;
            if (settings != null && settings.logTurretTarget)
            {
                AMCLogger.LogTurretTarget($"[Continuous Firing] {caster.LabelCap} @ {caster.Position} releasing trigger ({why})");
            }
        }

        /// <summary>
        /// Pre-shot check: if the current target died, despawned, went down, or lost LoS while projectiles
        /// were in flight between shots, immediately cycle to the next valid hostile inside the Spray Discipline
        /// cone BEFORE PreserveAmmo or CE's 3-cell Retarget() / ShootLine check can fail and abort the burst.
        /// While the turret has a forced target (the owner's decision of 2026-12-06, the same rule as the kernel's
        /// SprayDisciplineGlue): the forced target wins. Continuous firing never moves the burst to another target and
        /// never clears or replaces the turret's target; the shot goes on when it is at the forced target and a shot at it
        /// is possible (not gone or dead, in sight; a downed forced target is shot at, as vanilla does), else the trigger
        /// is released before any round is taken: when the forced target cannot be shot, and when it is not the burst's
        /// target (a force-attack order given during a burst), so the turret goes to it under its ordinary rules.
        /// </summary>
        [HarmonyPrefix]
        [HarmonyPriority(Priority.High)]
        public static bool Prefix(Verb_LaunchProjectileCE __instance, ref bool __result)
        {
            if (__instance == null || __instance.caster == null) return true;

            Thing caster = __instance.caster;
            var sprayComp = caster.TryGetComp<CompTurretSprayDiscipline>();
            if (sprayComp == null || !sprayComp.sprayDisciplineEnabled) return true;

            if (__instance.CompFireModes?.CurrentAimMode == AimMode.SuppressFire) return true;

            LocalTargetInfo curTarget = __instance.CurrentTarget;
            bool targetDeadOrGone = !curTarget.IsValid
                                 || curTarget.ThingDestroyed
                                 || (curTarget.HasThing && (curTarget.Thing == null || !curTarget.Thing.Spawned))
                                 || (curTarget.Pawn != null && curTarget.Pawn.Dead);
            LocalTargetInfo forcedTarget = ForcedTargetOf(caster);
            if (forcedTarget.IsValid)
            {
                if (curTarget == forcedTarget && !targetDeadOrGone && sprayComp.CanHitTargetWithLoS(__instance, curTarget))
                {
                    return true;
                }

                string forcedWhy = curTarget != forcedTarget
                    ? "Pre-Shot: Forced Target Is Not The Burst's Target"
                    : targetDeadOrGone ? "Pre-Shot: Forced Target Dead" : "Pre-Shot: Forced Target LoS Lost";
                ReleaseTrigger(__instance, sprayComp);
                NotifyForcedRelease(__instance, caster, sprayComp, curTarget, forcedWhy);
                __result = false;
                return false;
            }

            bool targetDowned = !targetDeadOrGone && curTarget.Pawn != null && curTarget.Pawn.Downed;
            bool targetIgnoredArmored = !targetDeadOrGone && !targetDowned && curTarget.HasThing && sprayComp.IsTargetIgnoredAsIneffective(curTarget.Thing);
            bool targetLostLoS = !targetDeadOrGone && !targetDowned && !targetIgnoredArmored && !sprayComp.CanHitTargetWithLoS(__instance, curTarget);

            if (targetDeadOrGone || targetDowned || targetIgnoredArmored || targetLostLoS)
            {
                int shotsOnPrevTarget = sprayComp.shotsFiredAtCurrentTarget;
                string switchWhy = targetDeadOrGone
                    ? "Pre-Shot: Target Dead"
                    : targetDowned
                        ? "Pre-Shot: Target Downed"
                        : targetIgnoredArmored
                            ? "Pre-Shot: Armored/Ignored"
                            : "Pre-Shot: LoS Lost";

                if (sprayComp.TryGetNextConeTarget(__instance, curTarget, out LocalTargetInfo newTarget))
                {
                    ApplyTargetSwitch(__instance, caster, newTarget);
                    sprayComp.ResetShotCount();

                    if (caster is Building_Turret turret)
                    {
                        turret.Map?.GetComponent<MapComponent_TurretTargetingOverlay>()
                            ?.NotifySprayDisciplineSwitch(turret, curTarget, newTarget, switchWhy, shotsOnPrevTarget);
                    }

                    var settings = TurretBarrelAnimationMod.settings;
                    if (settings != null && settings.logTurretTarget)
                    {
                        string targetName = newTarget.HasThing ? newTarget.Thing.LabelCap.ToString() : newTarget.Cell.ToString();
                        float targetAngle = (newTarget.Cell - caster.Position).AngleFlat;
                        AMCLogger.LogTurretTarget($"[Continuous Firing Pre-Shot] {caster.LabelCap} @ {caster.Position} retargeted ({switchWhy}) mid-burst to: {targetName} @ {newTarget.Cell} (Heading: {targetAngle:F1}°)");
                    }

                    return true;
                }
                else
                {
                    // Current target is dead/downed/unhittable/armored AND no standing hostiles remain in the cone:
                    // release trigger cleanly before wasting a shot or hitting a CE pre-shot abort.
                    SprayConeDiagReport coneReport = sprayComp.EvaluateCone(__instance, curTarget);
                    if (burstShotsLeftField != null)
                    {
                        burstShotsLeftField.SetValue(__instance, 0);
                    }
                    sprayComp.ResetShotCount();

                    if (targetIgnoredArmored)
                    {
                        if (sprayComp.TryFindBestTargetOutsideCone(__instance, curTarget, out LocalTargetInfo outsideTarget))
                        {
                            ApplyTargetSwitch(__instance, caster, outsideTarget);
                        }
                        else if (caster is Building_TurretGunCE ceTurret)
                        {
                            ceTurret.ResetCurrentTarget();
                        }
                    }

                    if (caster is Building_Turret sprayTurret && sprayTurret.Map != null)
                    {
                        sprayTurret.Map.GetComponent<MapComponent_TurretTargetingOverlay>()
                            ?.NotifySprayDisciplineTriggerRelease(sprayTurret, __instance, curTarget, coneReport);
                    }

                    var settings = TurretBarrelAnimationMod.settings;
                    if (settings != null && settings.logTurretTarget)
                    {
                        AMCLogger.LogTurretTarget($"[Continuous Firing Pre-Shot] {caster.LabelCap} @ {caster.Position} releasing trigger ({switchWhy} and no standing hostiles in cone)");
                    }

                    __result = false;
                    return false;
                }
            }

            return true;
        }

        [HarmonyPostfix]
        public static void Postfix(Verb_LaunchProjectileCE __instance, bool __result)
        {
            if (!__result || __instance == null || __instance.caster == null) return;

            Thing caster = __instance.caster;

            // 1. Get Spray Discipline component
            var sprayComp = caster.TryGetComp<CompTurretSprayDiscipline>();
            if (sprayComp == null || !sprayComp.sprayDisciplineEnabled) return;

            // 2. Bypass when CE Aim Mode is SuppressFire
            if (__instance.CompFireModes?.CurrentAimMode == AimMode.SuppressFire) return;

            // 3. Track shot count and health progress window
            LocalTargetInfo curTarget = __instance.CurrentTarget;
            sprayComp.Notify_ShotFired(curTarget);
            int shotsOnPrevTarget = sprayComp.shotsFiredAtCurrentTarget;

            // 3a. Forced target (the owner's decision of 2026-12-06): the burst is never moved while the turret has one.
            // A shot that was not at it releases the trigger; a shot at it goes straight to the trigger hold (5.), the
            // ineffective check exempting a forced target.
            LocalTargetInfo forcedTarget = ForcedTargetOf(caster);
            bool hasForcedTarget = forcedTarget.IsValid;
            if (hasForcedTarget && curTarget != forcedTarget)
            {
                ReleaseTrigger(__instance, sprayComp);
                NotifyForcedRelease(__instance, caster, sprayComp, curTarget, "Forced Target Is Not The Burst's Target");
                return;
            }

            // Keep Turret Target synced if CE's native Retarget() updated Verb Target (only when continuous firing is active and no forced target is held)
            if (!hasForcedTarget)
            {
                SyncTurretTargetWithVerb(__instance, caster);
            }

            // 3b. Adaptive Armored / Ineffective Target Check:
            // If we have fired at this target for >= IneffectiveTimeSeconds and >= IneffectiveMinShots
            // with < MinEffectiveHealthDrop health loss, temporarily ignore it and switch or cease fire.
            if (sprayComp.CheckAndMarkCurrentTargetIneffective(
                    curTarget,
                    out float healthDropPct,
                    out int shotsInWindow,
                    out float secondsInWindow,
                    out float ignoreDurationSec))
            {
                string armorWhy = $"Armored/Ineffective ({shotsInWindow}sh/{secondsInWindow:F1}s, -HP {healthDropPct:F1}%, ignore {ignoreDurationSec:F0}s)";
                var settings = TurretBarrelAnimationMod.settings;

                if (sprayComp.TryGetNextConeTarget(__instance, curTarget, out LocalTargetInfo nextConeTarget))
                {
                    // Another valid target is inside the 10° spray cone: chain to it mid-burst
                    ApplyTargetSwitch(__instance, caster, nextConeTarget);
                    sprayComp.ResetShotCount();

                    if (caster is Building_Turret turret)
                    {
                        turret.Map?.GetComponent<MapComponent_TurretTargetingOverlay>()
                            ?.NotifySprayDisciplineSwitch(turret, curTarget, nextConeTarget, armorWhy, shotsOnPrevTarget);
                    }

                    if (settings != null && settings.logTurretTarget)
                    {
                        string targetName = nextConeTarget.HasThing ? nextConeTarget.Thing.LabelCap.ToString() : nextConeTarget.Cell.ToString();
                        AMCLogger.LogTurretTarget($"[Continuous Firing Armor Adapt] {caster.LabelCap} @ {caster.Position} ({armorWhy}) -> chained mid-burst to cone target: {targetName} @ {nextConeTarget.Cell}");
                    }
                }
                else
                {
                    // No other valid target inside the 10° cone: release trigger immediately
                    SprayConeDiagReport armorConeReport = sprayComp.EvaluateCone(__instance, curTarget);
                    if (burstShotsLeftField != null)
                    {
                        burstShotsLeftField.SetValue(__instance, 0);
                    }
                    sprayComp.ResetShotCount();

                    if (sprayComp.TryFindBestTargetOutsideCone(__instance, curTarget, out LocalTargetInfo outsideTarget))
                    {
                        // Other target exists outside the 10° cone: release trigger and begin slewing to it
                        ApplyTargetSwitch(__instance, caster, outsideTarget);

                        if (caster is Building_Turret turret)
                        {
                            turret.Map?.GetComponent<MapComponent_TurretTargetingOverlay>()
                                ?.NotifySprayDisciplineSwitch(turret, curTarget, outsideTarget, $"{armorWhy} -> Slew Outside Cone", shotsOnPrevTarget);
                        }

                        if (settings != null && settings.logTurretTarget)
                        {
                            string targetName = outsideTarget.HasThing ? outsideTarget.Thing.LabelCap.ToString() : outsideTarget.Cell.ToString();
                            AMCLogger.LogTurretTarget($"[Continuous Firing Armor Adapt] {caster.LabelCap} @ {caster.Position} ({armorWhy}) -> released trigger to slew to outside-cone target: {targetName} @ {outsideTarget.Cell}");
                        }
                    }
                    else
                    {
                        // No other targets anywhere on the map: cease fire and ignore the armored target
                        if (caster is Building_TurretGunCE ceTurret)
                        {
                            ceTurret.ResetCurrentTarget();
                        }
                        else
                        {
                            ApplyTargetSwitch(__instance, caster, LocalTargetInfo.Invalid);
                        }

                        if (caster is Building_Turret sprayTurret && sprayTurret.Map != null)
                        {
                            sprayTurret.Map.GetComponent<MapComponent_TurretTargetingOverlay>()
                                ?.NotifySprayDisciplineTriggerRelease(sprayTurret, __instance, curTarget, armorConeReport, $"{armorWhy} -> Cease Fire (No Other Targets)");
                        }

                        if (settings != null && settings.logTurretTarget)
                        {
                            AMCLogger.LogTurretTarget($"[Continuous Firing Armor Adapt] {caster.LabelCap} @ {caster.Position} ({armorWhy}) -> no other targets in range; ceasing fire to save ammo");
                        }
                    }

                    return;
                }
            }
            else if (!hasForcedTarget)
            {
                // 4. Normal dynamic target cycling (on target downed/dead or quota reached)
                bool targetDownedOrDead = curTarget.Pawn != null && (curTarget.Pawn.Dead || curTarget.Pawn.Downed);
                bool reachedShotThreshold = sprayComp.shotsFiredAtCurrentTarget >= sprayComp.ShotsPerTarget;

                if (targetDownedOrDead || reachedShotThreshold)
                {
                    if (sprayComp.TryGetNextConeTarget(__instance, curTarget, out LocalTargetInfo newTarget))
                    {
                        string switchWhy = targetDownedOrDead
                            ? (curTarget.Pawn.Dead ? "Target Dead" : "Target Downed")
                            : $"Quota {shotsOnPrevTarget}/{sprayComp.ShotsPerTarget}";

                        ApplyTargetSwitch(__instance, caster, newTarget);

                        if (caster is Building_Turret turret)
                        {
                            turret.Map?.GetComponent<MapComponent_TurretTargetingOverlay>()
                                ?.NotifySprayDisciplineSwitch(turret, curTarget, newTarget, switchWhy, shotsOnPrevTarget);
                        }

                        sprayComp.ResetShotCount();

                        var settings = TurretBarrelAnimationMod.settings;
                        if (settings != null && settings.logTurretTarget)
                        {
                            string targetName = newTarget.HasThing ? newTarget.Thing.LabelCap.ToString() : newTarget.Cell.ToString();
                            float targetAngle = (newTarget.Cell - caster.Position).AngleFlat;
                            AMCLogger.LogTurretTarget($"[Continuous Firing] {caster.LabelCap} @ {caster.Position} cycled target mid-burst to: {targetName} @ {newTarget.Cell} (Target Heading: {targetAngle:F1}°, 0°=North, 90°=East)");
                        }
                    }
                    else if (caster is Building_Turret failedCycleTurret)
                    {
                        string failWhy = targetDownedOrDead
                            ? (curTarget.Pawn.Dead ? "Target Dead" : "Target Downed")
                            : $"Quota {shotsOnPrevTarget}/{sprayComp.ShotsPerTarget}";
                        failedCycleTurret.Map?.GetComponent<MapComponent_TurretTargetingOverlay>()
                            ?.NotifySprayDisciplineNoNextTarget(failedCycleTurret, curTarget, failWhy);
                    }
                }
            }

            // 5. Continuous Trigger Hold / Burst Count Override based on Rolling Target Cone
            LocalTargetInfo updatedTarget = __instance.CurrentTarget;
            SprayConeDiagReport coneReport = sprayComp.EvaluateCone(__instance, updatedTarget);
            bool hasConeTargets = coneReport.ValidInConeCount > 0;

            if (hasConeTargets)
            {
                // Enemies exist within rolling cone: top up burstShotsLeft to keep trigger held continuously
                if (burstShotsLeftField != null)
                {
                    int curLeft = (int)burstShotsLeftField.GetValue(__instance);
                    if (curLeft <= 2)
                    {
                        burstShotsLeftField.SetValue(__instance, 10);
                    }
                }
            }
            else
            {
                // No hostiles in rolling cone: force burst termination (release trigger & enter cooldown)
                if (burstShotsLeftField != null)
                {
                    int curLeft = (int)burstShotsLeftField.GetValue(__instance);
                    if (curLeft > 0)
                    {
                        var settings = TurretBarrelAnimationMod.settings;
                        if (settings != null && settings.logTurretTarget)
                        {
                            float lastAngle = (updatedTarget.Cell - caster.Position).AngleFlat;
                            AMCLogger.LogTurretTarget($"[Continuous Firing] {caster.LabelCap} @ {caster.Position} releasing trigger (No standing hostiles in rolling cone relative to last heading {lastAngle:F1}°)");
                        }
                        if (caster is Building_Turret sprayTurret && sprayTurret.Map != null)
                        {
                            sprayTurret.Map.GetComponent<MapComponent_TurretTargetingOverlay>()
                                ?.NotifySprayDisciplineTriggerRelease(sprayTurret, __instance, updatedTarget, coneReport);
                        }
                        burstShotsLeftField.SetValue(__instance, 0);
                    }
                }
            }
        }
    }

    /// <summary>
    /// Filters out targets currently on CompTurretSprayDiscipline's temporary armored/ineffective blacklist
    /// during Combat Extended's native target acquisition (NonSnapAttackTargetFinder / AttackTargetFinder).
    /// </summary>
    [HarmonyPatch(typeof(Building_TurretGunCE), "IsValidTarget")]
    public static class Patch_Building_TurretGunCE_IsValidTarget_SprayDiscipline
    {
        [HarmonyPostfix]
        public static void Postfix(Building_TurretGunCE __instance, Thing t, ref bool __result)
        {
            if (!__result || __instance == null || t == null) return;

            var sprayComp = __instance.TryGetComp<CompTurretSprayDiscipline>();
            if (sprayComp != null && sprayComp.sprayDisciplineEnabled && sprayComp.IsTargetIgnoredAsIneffective(t))
            {
                __result = false;
            }
        }
    }
}
