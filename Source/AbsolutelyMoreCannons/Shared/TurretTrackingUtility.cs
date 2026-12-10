using System;
using System.Collections.Generic;
using HarmonyLib;
using Verse;
using RimWorld;
using UnityEngine;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Utility class to evaluate mid-burst continuous tracking eligibility and physical turret traverse inertia.
    /// Implements angular acceleration and kinematic braking (deceleration) for NonSnapTurretExtension turrets
    /// based on actuatorStrength (torque), turretHeadWeight (moment of inertia), and NonSnapExtension.speed (max slewing speed).
    /// Also ensures top.CurRotation and shot headings remain strictly synchronized with NonSnapTurretRot at every phase
    /// of the tick (including beforeGunCompEq.verbTracker.VerbsTick() fires burst shots and before Building_CIWS_CE.Tick() completes).
    /// </summary>
    public static class TurretTrackingUtility
    {
        /// <summary>
        /// Base angular acceleration constant (degrees / tick^2) when actuatorStrength == turretHeadWeight (ratio = 1.0).
        /// At ratio = 1.0, accel = 0.15 deg/tick^2 (reaches 2.0 deg/tick in ~13 ticks / 0.22s).
        /// For a heavy GAU-8 turret (e.g. actuatorStrength = 2.0, turretHeadWeight = 8.0 -> ratio = 0.25),
        /// accel = 0.0375 deg/tick^2 (takes ~53 ticks / 0.88s to reach 2.0 deg/tick max speed and ~53 degrees to brake to a stop).
        /// </summary>
        public const float BaseTraverseAccelPerTickSq = 0.15f;

        public struct TurretTraverseState
        {
            public float AuthoritativeRot;
            public float CurrentAngularVelocity; // signed degrees/tick (+ clockwise, - counter-clockwise)
            public float MaxSpeed;               // NonSnapExtension.speed (degrees/tick)
            public float AccelPerTickSq;         // degrees/tick^2
            public float ActuatorStrength;
            public float HeadWeight;
            public int LastTickUpdated;
            public bool Initialized;
            public IntVec3 LastTargetCell;
            public int LastTargetTick;
            public float TargetAngularSpeed;
        }

        private static Game lastGame;
        private static readonly Dictionary<int, TurretTraverseState> traverseStates = new Dictionary<int, TurretTraverseState>();
        private static readonly Dictionary<int, System.WeakReference<Building_TurretGunCE>> traverseOwners = new Dictionary<int, System.WeakReference<Building_TurretGunCE>>();

        private static void EnsureCurrentGame()
        {
            Game game = Current.Game;
            if (!ReferenceEquals(game, lastGame))
            {
                traverseStates.Clear();
                traverseOwners.Clear();
                lastGame = game;
            }
        }

        private static bool IsSameTurret(int id, Building_TurretGunCE turret)
        {
            return turret != null
                && traverseOwners.TryGetValue(id, out var wr)
                && wr.TryGetTarget(out var owner)
                && ReferenceEquals(owner, turret);
        }

        public static void ForgetTraverseState(int thingID)
        {
            traverseStates.Remove(thingID);
            traverseOwners.Remove(thingID);
        }

        public static bool TryGetTraverseState(int thingID, out TurretTraverseState state)
        {
            EnsureCurrentGame();
            return traverseStates.TryGetValue(thingID, out state);
        }

        /// <summary>
        /// Returns the authoritative physical barrel rotation (0..360, 0=North, 90=East) for a turret.
        /// For NonSnap turrets, always returns NonSnapTurretRot (preventing vanilla TurretTopTick or CIWS from snapping ahead).
        /// </summary>
        public static float GetAuthoritativeBarrelRotation(Building_Turret turret)
        {
            EnsureCurrentGame();
            if (turret is Building_TurretGunCE ceTurret)
            {
                if (ceTurret.NonSnap)
                {
                    if (IsSameTurret(ceTurret.thingIDNumber, ceTurret) && traverseStates.TryGetValue(ceTurret.thingIDNumber, out var st) && st.Initialized)
                    {
                        return st.AuthoritativeRot;
                    }
                    return ceTurret.NonSnapTurretRot;
                }
                if (ceTurret.top != null)
                {
                    return ceTurret.top.CurRotation;
                }
            }
            return float.NaN;
        }

        /// <summary>Bearing in degrees from <paramref name="from"/> to <paramref name="to"/> (0 north, 90 east).</summary>
        private static float Bearing(IntVec3 from, IntVec3 to)
            => Mathf.Atan2(to.x - from.x, to.z - from.z) * Mathf.Rad2Deg;

        public static bool CanTrackMidBurst(Thing caster)
        {
            if (caster == null) return false;

            // 1. Check if caster's ThingDef has TurretTrackingExtension
            var trackingExt = caster.def?.GetModExtension<TurretTrackingExtension>();
            if (trackingExt != null && trackingExt.enableMidBurstTracking)
            {
                return true;
            }

            // 2. Check if caster has CompTurretFCS with trackingAbility
            var fcsComp = caster.TryGetComp<CompTurretFCS>();
            if (fcsComp != null && fcsComp.HasFCS && fcsComp.ActiveStats != null && fcsComp.ActiveStats.trackingAbility)
            {
                return true;
            }

            return false;
        }

        /// <summary>
        /// Computes the angular acceleration (degrees/tick^2) for a NonSnap turret from actuatorStrength and turretHeadWeight.
        /// </summary>
        public static float GetAngularAcceleration(Building_TurretGunCE turret, out float actuatorStrength, out float headWeight)
        {
            Thing eq = turret.Gun;
            TurretRecoilExtension recoilExt = TurretRecoilResolver.GetRecoilExtension(turret, eq);
            TurretControlMode mode = TurretRecoilResolver.ResolveControlMode(turret, eq, recoilExt);
            actuatorStrength = TurretRecoilResolver.ResolveActuatorStrength(turret, eq, recoilExt, mode);
            headWeight = TurretRecoilResolver.ResolveTurretHeadWeight(turret, eq, recoilExt);

            float ratio = actuatorStrength / Mathf.Max(0.1f, headWeight);
            return Mathf.Max(0.002f, BaseTraverseAccelPerTickSq * ratio);
        }

        private static float ComputeSteppedRotationAndVelocity(
            float startRot,
            float currentVel,
            bool hasTarget,
            float deltaAngle,
            float maxSpeed,
            float accel,
            out float newVel)
        {
            if (!hasTarget)
            {
                // No active target: brake smoothly to a stop under actuator damping.
                newVel = Mathf.MoveTowards(currentVel, 0f, accel);
                return Mathf.Repeat(startRot + newVel, 360f);
            }

            float dist = Mathf.Abs(deltaAngle);
            if (dist <= 0.001f && Mathf.Abs(currentVel) <= accel)
            {
                newVel = 0f;
                return Mathf.Repeat(startRot + deltaAngle, 360f);
            }

            float dir = Mathf.Sign(deltaAngle);
            // Kinematic braking curve: v_brake = sqrt(2 * a * dist).
            float brakingSpeed = Mathf.Sqrt(2f * accel * dist);
            float desiredSpeed = Mathf.Min(maxSpeed, brakingSpeed);
            float desiredVel = dir * desiredSpeed;

            newVel = Mathf.MoveTowards(currentVel, desiredVel, accel);
            if (Mathf.Sign(newVel) == dir && Mathf.Abs(newVel) >= dist && brakingSpeed <= accel * 1.5f)
            {
                newVel = 0f;
                return Mathf.Repeat(startRot + deltaAngle, 360f);
            }

            return Mathf.Repeat(startRot + newVel, 360f);
        }

        /// <summary>
        /// Steps a turret's inertial traverse toward an explicit angle <paramref name="targetAngleDeg"/> (used by CIWS air-defense tracking),
        /// respecting <c>NonSnapTurretExtension.speed</c>, actuator torque, and turret head weight, and marks the tick updated so
        /// <see cref="StepInertialTraversePreTick"/> and <see cref="EnforceAuthoritativeRotationPostTick"/> preserve the motion.
        /// </summary>
        public static float StepInertialTraverseToAngle(
            Building_TurretGunCE turret,
            float targetAngleDeg,
            bool isBursting,
            out float remainingAbsDelta,
            float speedMultiplier = 1f,
            float minSpeedDegPerTick = 0f)
        {
            EnsureCurrentGame();
            if (turret == null || !turret.Spawned)
            {
                remainingAbsDelta = 0f;
                return 0f;
            }

            if (!turret.NonSnap || turret.NonSnapExtension == null)
            {
                float snapRot = Mathf.Repeat(targetAngleDeg, 360f);
                SyncTurretRotationFields(turret, snapRot);
                remainingAbsDelta = 0f;
                return snapRot;
            }

            int id = turret.thingIDNumber;
            int nowTick = Find.TickManager?.TicksGame ?? 0;

            if (!IsSameTurret(id, turret) || !traverseStates.TryGetValue(id, out TurretTraverseState state) || !state.Initialized)
            {
                state = new TurretTraverseState
                {
                    AuthoritativeRot = Mathf.Repeat(turret.NonSnapTurretRot, 360f),
                    CurrentAngularVelocity = 0f,
                    LastTickUpdated = nowTick,
                    Initialized = true
                };
            }

            if (state.LastTickUpdated == nowTick && state.MaxSpeed > 0f)
            {
                SyncTurretRotationFields(turret, state.AuthoritativeRot);
                remainingAbsDelta = Mathf.Abs(Mathf.DeltaAngle(state.AuthoritativeRot, targetAngleDeg));
                return state.AuthoritativeRot;
            }

            bool isActiveAndManned = turret.Active && (turret.MannableComp == null || turret.MannableComp.MannedNow);
            bool canRotateThisTick = isActiveAndManned && (!isBursting || CanTrackMidBurst(turret));

            float startRot = state.AuthoritativeRot;
            if (nowTick - state.LastTickUpdated > 5)
            {
                startRot = Mathf.Repeat(turret.NonSnapTurretRot, 360f);
                state.CurrentAngularVelocity = 0f;
            }

            float baseSpeed = Mathf.Max(0.01f, turret.NonSnapExtension.speed);
            float maxSpeed = Mathf.Max(minSpeedDegPerTick, baseSpeed * Mathf.Max(0.01f, speedMultiplier));
            float accel = GetAngularAcceleration(turret, out float actStrength, out float headWeight);
            float newVel = 0f;
            float newRot = startRot;

            if (canRotateThisTick)
            {
                float deltaAngle = Mathf.DeltaAngle(startRot, targetAngleDeg);
                newRot = ComputeSteppedRotationAndVelocity(startRot, state.CurrentAngularVelocity, true, deltaAngle, maxSpeed, accel, out newVel);
            }

            state.AuthoritativeRot = newRot;
            state.CurrentAngularVelocity = newVel;
            state.MaxSpeed = maxSpeed;
            state.AccelPerTickSq = accel;
            state.ActuatorStrength = actStrength;
            state.HeadWeight = headWeight;
            state.LastTickUpdated = nowTick;
            traverseStates[id] = state;
            traverseOwners[id] = new System.WeakReference<Building_TurretGunCE>(turret);

            SyncTurretRotationFields(turret, newRot);
            remainingAbsDelta = Mathf.Abs(Mathf.DeltaAngle(newRot, targetAngleDeg));
            return newRot;
        }

        /// <summary>
        /// Steps the turret's physical traverse once per tick BEFORE Building_TurretGunCE.Tick() runs VerbsTick().
        /// This guarantees that when VerbsTick() fires a burst shot on this tick:
        /// 1. NonSnapTurretRot and top.CurRotation ALREADY have the exact inertial angle for this tick
        ///    (not the snapped target angle left over from Building_CIWS_CE.Tick() or TurretTop.TurretTopTick()).
        /// 2. CompTurretBarrel (muzzle flash), CompTurretSmoker (muzzle/shockwave smoke), and Verb_LaunchProjectileCE (bullet vector)
        ///    all read the exact same physical barrel angle as the rendered barrel graphic.
        /// </summary>
        public static void StepInertialTraversePreTick(Building_TurretGunCE turret)
        {
            EnsureCurrentGame();
            if (turret == null || !turret.Spawned || !turret.NonSnap || turret.NonSnapExtension == null) return;

            int id = turret.thingIDNumber;
            int nowTick = Find.TickManager?.TicksGame ?? 0;

            if (!IsSameTurret(id, turret) || !traverseStates.TryGetValue(id, out TurretTraverseState state) || !state.Initialized)
            {
                state = new TurretTraverseState
                {
                    AuthoritativeRot = Mathf.Repeat(turret.NonSnapTurretRot, 360f),
                    CurrentAngularVelocity = 0f,
                    LastTickUpdated = nowTick,
                    Initialized = true
                };
            }

            // Prevent double-stepping on the same tick
            if (state.LastTickUpdated == nowTick && state.MaxSpeed > 0f)
            {
                SyncTurretRotationFields(turret, state.AuthoritativeRot);
                return;
            }

            bool isActiveAndManned = turret.Active && (turret.MannableComp == null || turret.MannableComp.MannedNow);
            var verb = turret.AttackVerb;
            bool isBursting = verb != null && verb.state == VerbState.Bursting;
            bool canRotateThisTick = isActiveAndManned && (!isBursting || CanTrackMidBurst(turret));

            // The target's own angular speed (degrees/tick around the turret), from its cell last tick to this one. A
            // moving target needs the turret's traverse to lead it; a straight line would otherwise brake short.
            bool hasTarget = turret.CurrentTarget != null && turret.CurrentTarget.IsValid;
            if (hasTarget)
            {
                IntVec3 cell = turret.CurrentTarget.Thing != null ? turret.CurrentTarget.Thing.Position : turret.CurrentTarget.Cell;
                if (state.LastTargetCell.IsValid && nowTick > state.LastTargetTick)
                {
                    float before = Bearing(turret.Position, state.LastTargetCell);
                    float after = Bearing(turret.Position, cell);
                    state.TargetAngularSpeed = Mathf.DeltaAngle(before, after) / (nowTick - state.LastTargetTick);
                }

                state.LastTargetCell = cell;
                state.LastTargetTick = nowTick;
            }
            else
            {
                state.LastTargetCell = IntVec3.Invalid;
                state.TargetAngularSpeed = 0f;
            }

            float startRot = state.AuthoritativeRot;
            // Sync if external code (like CompDelayedRotation mode swap) explicitly reset NonSnapTurretRot
            if (nowTick - state.LastTickUpdated > 5)
            {
                startRot = Mathf.Repeat(turret.NonSnapTurretRot, 360f);
                state.CurrentAngularVelocity = 0f;
            }

            float maxSpeed = Mathf.Max(0.01f, turret.NonSnapExtension.speed);
            float accel = GetAngularAcceleration(turret, out float actStrength, out float headWeight);
            float newVel = 0f;
            float newRot = startRot;

            if (canRotateThisTick)
            {
                // Set NonSnapTurretRot to startRot so turret.DeltaAngle computes from our true physical angle
                turret.NonSnapTurretRot = startRot;

                bool hasActiveTarget = turret.CurrentTarget != null && turret.CurrentTarget.IsValid;
                float deltaAngle = hasActiveTarget ? turret.DeltaAngle : 0f;
                float traverseSpeed = maxSpeed + Mathf.Abs(state.TargetAngularSpeed);
                newRot = ComputeSteppedRotationAndVelocity(startRot, state.CurrentAngularVelocity, hasActiveTarget, deltaAngle, traverseSpeed, accel, out newVel);
            }
            else
            {
                newVel = 0f;
            }

            bool hasTargetAtPreTick = turret.CurrentTarget != null && turret.CurrentTarget.IsValid;
            state.AuthoritativeRot = newRot;
            state.CurrentAngularVelocity = newVel;
            state.MaxSpeed = maxSpeed;
            state.AccelPerTickSq = accel;
            state.ActuatorStrength = actStrength;
            state.HeadWeight = headWeight;
            // If CurrentTarget was Invalid at Prefix time, Building_TurretGunCE.Tick() may acquire a new target
            // mid-tick via TryStartShootSomething(); leave LastTickUpdated at nowTick - 1 so PostTick steps onto the new target immediately.
            state.LastTickUpdated = hasTargetAtPreTick ? nowTick : (nowTick - 1);
            traverseStates[id] = state;
            traverseOwners[id] = new System.WeakReference<Building_TurretGunCE>(turret);

            SyncTurretRotationFields(turret, newRot);
        }

        /// <summary>
        /// Restores the authoritative physical rotation after vanilla CE's Building_TurretGunCE.Tick()
        /// (which runs top.TurretTopTick() and linear NonSnapTurretRot += speed) and holds warmup at 1 tick
        /// until the heavy turret head has aligned with the target.
        /// Note: When a turret acquires a brand-new target INSIDE Building_TurretGunCE.Tick() (via TryStartShootSomething),
        /// CurrentTarget was Invalid during Prefix and only became valid mid-Tick; we step traverse immediately on that tick too.
        /// </summary>
        public static void EnforceAuthoritativeRotationPostTick(Building_TurretGunCE turret)
        {
            EnsureCurrentGame();
            if (turret == null || !turret.Spawned || !turret.NonSnap) return;

            int id = turret.thingIDNumber;
            int nowTick = Find.TickManager?.TicksGame ?? 0;

            if (!IsSameTurret(id, turret) || !traverseStates.TryGetValue(id, out TurretTraverseState state) || !state.Initialized)
            {
                StepInertialTraversePreTick(turret);
                if (!traverseStates.TryGetValue(id, out state)) return;
            }
            else if (state.LastTickUpdated != nowTick)
            {
                StepInertialTraversePreTick(turret);
                traverseStates.TryGetValue(id, out state);
            }

            SyncTurretRotationFields(turret, state.AuthoritativeRot);

            if (turret.CurrentTarget != null && turret.CurrentTarget.IsValid && turret.burstWarmupTicksLeft == 1)
            {
                float remainingAngle = Mathf.Abs(turret.DeltaAngle);
                float alignTolerance = Mathf.Max(0.25f, 2f * Mathf.Abs(state.TargetAngularSpeed));
                if (remainingAngle > alignTolerance)
                {
                    turret.burstWarmupTicksLeft = 2;
                }
            }
        }

        public static void SyncTurretRotationFields(Building_TurretGunCE turret, float rot)
        {
            turret.NonSnapTurretRot = rot;
            if (turret.top != null)
            {
                turret.top.CurRotation = rot;
            }
        }
    }
}
