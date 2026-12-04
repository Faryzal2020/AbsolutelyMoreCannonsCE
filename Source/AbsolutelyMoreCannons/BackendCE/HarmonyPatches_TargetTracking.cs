using System;
using System.Collections.Generic;
using HarmonyLib;
using CombatExtended;
using Verse;
using RimWorld;
using UnityEngine;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Harmony patch for Verb_LaunchProjectileCE.LockRotationAndAngle getter.
    /// Unlocks rotation & angle calculation mid-burst when tracking is enabled.
    /// </summary>
    [HarmonyPatch(typeof(Verb_LaunchProjectileCE), "LockRotationAndAngle", MethodType.Getter)]
    public static class Patch_Verb_LaunchProjectileCE_LockRotationAndAngle
    {
        [HarmonyPostfix]
        public static void Postfix(Verb_LaunchProjectileCE __instance, ref bool __result)
        {
            if (__result && __instance != null && __instance.caster != null)
            {
                if (TurretTrackingUtility.CanTrackMidBurst(__instance.caster))
                {
                    __result = false;
                }
            }
        }
    }

    /// <summary>
    /// Harmony patch for Verb_LaunchProjectileCE.ShiftTarget.
    /// 1. Prefix: CE only computes estimatedTargDist when numShotsFired == 0, which leaves range estimation
    ///    frozen at the first shot's distance when tracking a moving target or retargeting mid-burst.
    ///    Refreshes estimatedTargDist on subsequent burst shots when mid-burst tracking is enabled.
    /// 2. Postfix: CE computes lastShotAngle from caster.TrueCenter() on line 565 BEFORE line 583 adds
    ///    IncrementBarrelCount() (which includes projectileSpawnOffset, e.g. 5.5 cells forward on the GAU-8).
    ///    When a turret has both an elevated barrelHeight (e.g. 3.0) and a forward projectileSpawnOffset,
    ///    launching from the forward muzzle with the shallower center-to-target pitch shifts the trajectory
    ///    past the target by projectileSpawnOffset cells (flying over close targets). Recomputes the ballistic
    ///    pitch from the actual muzzle sourceLoc to newTargetLoc.
    /// </summary>
    [HarmonyPatch(
        typeof(Verb_LaunchProjectileCE),
        nameof(Verb_LaunchProjectileCE.ShiftTarget),
        new[] { typeof(ShiftVecReport), typeof(Vector3), typeof(float), typeof(bool), typeof(bool) },
        new[] { ArgumentType.Normal, ArgumentType.Normal, ArgumentType.Out, ArgumentType.Normal, ArgumentType.Normal })]
    public static class Patch_Verb_LaunchProjectileCE_ShiftTarget_MidBurstRangeEstimate
    {
        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, float> estimatedTargDistRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, float>("estimatedTargDist");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, int> numShotsFiredRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, int>("numShotsFired");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, Vector2> sourceLocRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, Vector2>("sourceLoc");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, Vector2> newTargetLocRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, Vector2>("newTargetLoc");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, float> lastShotAngleRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, float>("lastShotAngle");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, float> angleRadiansRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, float>("angleRadians");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, float> shotAngleRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, float>("shotAngle");

        private static readonly AccessTools.FieldRef<Verb_LaunchProjectileCE, float> distanceRef =
            AccessTools.FieldRefAccess<Verb_LaunchProjectileCE, float>("distance");

        private static readonly Func<Verb_LaunchProjectileCE, float> getShotSpeed =
            (Func<Verb_LaunchProjectileCE, float>)Delegate.CreateDelegate(
                typeof(Func<Verb_LaunchProjectileCE, float>),
                AccessTools.PropertyGetter(typeof(Verb_LaunchProjectileCE), "ShotSpeed"),
                throwOnBindFailure: false)
            ?? (v => v.Projectile?.projectile?.speed ?? 100f);

        private static readonly Func<Verb_LaunchProjectileCE, bool> getLockRotationAndAngle =
            (Func<Verb_LaunchProjectileCE, bool>)Delegate.CreateDelegate(
                typeof(Func<Verb_LaunchProjectileCE, bool>),
                AccessTools.PropertyGetter(typeof(Verb_LaunchProjectileCE), "LockRotationAndAngle"));

        [HarmonyPrefix]
        [HarmonyPriority(Priority.First)]
        public static void Prefix(Verb_LaunchProjectileCE __instance, ShiftVecReport report, bool calculateMechanicalOnly)
        {
            if (calculateMechanicalOnly || __instance == null || report == null || __instance.caster == null)
                return;

            if (numShotsFiredRef(__instance) > 0 && TurretTrackingUtility.CanTrackMidBurst(__instance.caster))
            {
                estimatedTargDistRef(__instance) = report.GetRandDist();
            }
        }

        [HarmonyPostfix]
        [HarmonyPriority(Priority.First + 100)]
        public static void Postfix(Verb_LaunchProjectileCE __instance, float targetHeight, bool calculateMechanicalOnly)
        {
            if (calculateMechanicalOnly || __instance == null || __instance.caster == null)
                return;

            var pprops = __instance.projectilePropsCE;
            if (pprops?.TrajectoryWorker == null)
                return;

            Vector3 u = __instance.caster.TrueCenter();
            Vector2 sourceLoc = sourceLocRef(__instance);
            if ((sourceLoc - new Vector2(u.x, u.z)).sqrMagnitude <= 0.0001f)
                return;

            Vector2 newTargetLoc = newTargetLocRef(__instance);
            float oldLastShotAngle = lastShotAngleRef(__instance);
            float oldAngleRadians = angleRadiansRef(__instance);
            float oldShotAngle = shotAngleRef(__instance);

            float swayAndRecoilRad = oldAngleRadians - oldLastShotAngle;
            float spreadRad = oldShotAngle - oldAngleRadians;

            if (!getLockRotationAndAngle(__instance))
            {
                float shotHeight = __instance.ShotHeight;
                Vector3 muzzlePos = new Vector3(sourceLoc.x, shotHeight, sourceLoc.y);
                Vector3 targetPos = new Vector3(newTargetLoc.x, targetHeight, newTargetLoc.y);
                float speed = pprops.speed;
                try { speed = getShotSpeed(__instance); } catch { }

                lastShotAngleRef(__instance) = pprops.TrajectoryWorker.ShotAngle(pprops, muzzlePos, targetPos, speed);
            }

            float updatedAngleRadians = swayAndRecoilRad + lastShotAngleRef(__instance);
            angleRadiansRef(__instance) = updatedAngleRadians;
            shotAngleRef(__instance) = updatedAngleRadians + spreadRad;
            distanceRef(__instance) = (newTargetLoc - sourceLoc).magnitude;
        }
    }

    /// <summary>
    /// Harmony patches for Building_TurretGunCE.Tick:
    /// - Prefix runs BEFORE GunCompEq.verbTracker.VerbsTick(), stepping inertial rotation and setting top.CurRotation = NonSnapTurretRot
    ///   so any shot fired during VerbsTick() uses the true physical barrel angle (not the snapped target angle from Building_CIWS_CE.Tick() or TurretTopTick()).
    /// - Postfix (Priority.First) IMMEDIATELY overwrites vanilla CE's linear NonSnap step and TurretTopTick() snap before ANY other postfix
    ///   (including telemetry probes, CompTurretBarrel, or Building_CIWS_CE.Tick) can observe a snapped top.CurRotation.
    /// </summary>
    [HarmonyPatch(typeof(Building_TurretGunCE), nameof(Building_TurretGunCE.Tick))]
    public static class Patch_Building_TurretGunCE_Tick_TargetTracking
    {
        [HarmonyPrefix]
        [HarmonyPriority(Priority.First)]
        public static void Prefix(Building_TurretGunCE __instance)
        {
            if (__instance != null && __instance.Spawned && __instance.NonSnap)
            {
                TurretTrackingUtility.StepInertialTraversePreTick(__instance);
            }
        }

        [HarmonyPostfix]
        [HarmonyPriority(Priority.First)]
        public static void Postfix(Building_TurretGunCE __instance)
        {
            if (__instance == null || !__instance.Spawned) return;

            if (__instance.NonSnap)
            {
                TurretTrackingUtility.EnforceAuthoritativeRotationPostTick(__instance);
            }
            else if (__instance.Active)
            {
                var verb = __instance.AttackVerb;
                if (verb != null && verb.state == VerbState.Bursting && TurretTrackingUtility.CanTrackMidBurst(__instance))
                {
                    __instance.top?.TurretTopTick();
                }
            }
        }
    }

    /// <summary>
    /// Fixes CombatExtended.Building_CIWS_CE.Tick() unconditionally snapping top.CurRotation = (CurrentTarget.Thing.DrawPos - DrawPos).AngleFlat()
    /// after base.Tick() on NonSnap CIWS turrets (such as the GAU-8 Avenger and M61 Vulcan).
    /// </summary>
    [HarmonyPatch(typeof(Building_CIWS_CE), nameof(Building_CIWS_CE.Tick))]
    public static class Patch_Building_CIWS_CE_Tick_PreventNonSnapOverride
    {
        [HarmonyPostfix]
        [HarmonyPriority(Priority.First)]
        public static void Postfix(Building_CIWS_CE __instance)
        {
            if (__instance != null && __instance.NonSnap)
            {
                TurretTrackingUtility.EnforceAuthoritativeRotationPostTick(__instance);
            }
        }
    }

    /// <summary>
    /// Fixes CombatExtended.Verb_LaunchProjectileCE.Retarget() snapping bt.top.CurRotation = (currentTarget.Cell.ToVector3Shifted() - bt.DrawPos).AngleFlat()
    /// mid-burst on NonSnap turrets.
    /// </summary>
    [HarmonyPatch(typeof(Verb_LaunchProjectileCE), "Retarget")]
    public static class Patch_Verb_LaunchProjectileCE_Retarget_PreventNonSnapOverride
    {
        [HarmonyPostfix]
        [HarmonyPriority(Priority.First)]
        public static void Postfix(Verb_LaunchProjectileCE __instance)
        {
            if (__instance?.caster is Building_TurretGunCE ceTurret && ceTurret.NonSnap)
            {
                float barrelRot = TurretTrackingUtility.GetAuthoritativeBarrelRotation(ceTurret);
                if (!float.IsNaN(barrelRot))
                {
                    TurretTrackingUtility.SyncTurretRotationFields(ceTurret, barrelRot);
                }
            }
        }
    }

    /// <summary>
    /// Anchors CE's base horizontal firing heading (Verb_LaunchProjectileCE.ShotRotation) to the turret's physical barrel angle
    /// when a NonSnap turret is slewing between targets (or tracking a moving target).
    /// Preserves target lead / visibility / circular shift offset relative to the target while preventing bullets
    /// from firing out of the side of the barrel before the heavy turret head has physically rotated to the new target.
    /// </summary>
    [HarmonyPatch(typeof(Verb_LaunchProjectileCE), "ShotRotation", new[] { typeof(Vector3), typeof(Vector3) })]
    public static class Patch_Verb_LaunchProjectileCE_ShotRotation_NonSnapPhysicalAnchor
    {
        [HarmonyPostfix]
        [HarmonyPriority(Priority.First)]
        public static void Postfix(Verb_LaunchProjectileCE __instance, Vector3 source, Vector3 targetPos, ref float __result)
        {
            if (__instance?.caster is Building_TurretGunCE ceTurret && ceTurret.NonSnap)
            {
                float barrelRot = TurretTrackingUtility.GetAuthoritativeBarrelRotation(ceTurret);
                if (!float.IsNaN(barrelRot))
                {
                    // In CE's ShotRotation coordinate space: (-90 + Rad2Deg * Atan2(dz, dx)) % 360
                    // RimWorld clockwise angle (0=North, 90=East) maps to CE shotRotation by:
                    //   ceBarrelRot = -barrelRot (normalized to [-180, +180]).
                    // Anchor the base shot heading strictly to the physical barrel rotation so that bullets,
                    // muzzle flash, and smoke are 100% locked to the barrel graphic even while slewing between targets.
                    __result = Mathf.Repeat(-barrelRot + 180f, 360f) - 180f;
                }
            }
        }
    }
}
