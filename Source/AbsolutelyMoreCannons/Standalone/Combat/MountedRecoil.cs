using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// A turret's recoil numbers for <see cref="MountedRecoil"/>. Build it with <c>new RecoilInputs { … }</c>: the
    /// constructor sets the TurretRecoilExtension defaults.
    /// </summary>
    public struct RecoilInputs
    {
        /// <summary>The verb's recoil amount (× the gun's and projectile's multipliers).</summary>
        public float recoil;
        /// <summary>The resolved actuator strength (TurretRecoilResolver.ResolveActuatorStrength), floored at 0.1.</summary>
        public float actuatorStrength;
        /// <summary>DirectMechanical control: the gunner's handling scales the recoil; else MachineActuated.</summary>
        public bool directMechanical;
        /// <summary>The gunner's weapon handling (read only when <see cref="directMechanical"/>).</summary>
        public float handling;
        // TurretRecoilExtension's numbers.
        public int baseSettleShots;
        public float initialJoltMultiplier;
        public float steadyStateVibration;
        public float verticalVibrationRatio;
        public float angularSmoothing;
        public float directControlMaxSkillPenalty;

        public RecoilInputs()
        {
            recoil = 0f;
            actuatorStrength = 1f;
            directMechanical = false;
            handling = GunnerSkill.MaxHandling;
            baseSettleShots = 6;
            initialJoltMultiplier = 1f;
            steadyStateVibration = 0.25f;
            verticalVibrationRatio = 0.5f;
            angularSmoothing = 0.6f;
            directControlMaxSkillPenalty = 0.75f;
        }
    }

    /// <summary>
    /// AMC's mounted recoil (ported from AMC's own BackendCE/HarmonyPatches_TurretRecoil.cs, which replaces Combat
    /// Extended's recoil for every turret; R-CE 1.6): the first shot of a burst is clean; then one vertical jolt over
    /// the settle shots (up to +1, dip to −0.35, rebound +0.10, settled), amplitude recoil × initialJoltMultiplier /
    /// √actuator; and a centred vibration, uniform in ± recoil × steadyStateVibration / actuator sideways (wider during
    /// the jolt) and half of it up and down, smoothed toward the previous shot's vibration. Degrees.
    /// The caller keeps the burst state: the previous shot's lateral offset and vertical vibration (0 at a burst's
    /// start, after a shot index that went down, or after 120 ticks without a shot).
    /// </summary>
    public static class MountedRecoil
    {
        /// <summary>Shots the jolt takes to settle: max(2, round(baseSettleShots / max(0.25, actuator))).</summary>
        public static int SettleShots(in RecoilInputs i)
            => Math.Max(2, (int)Math.Round(i.baseSettleShots / Math.Max(0.25f, Actuator(i))));

        /// <summary>
        /// The recoil of shot <paramref name="shotIndexInBurst"/> (0 = the burst's first, which has none).
        /// <paramref name="rand1"/> and <paramref name="rand2"/> are uniform draws in [0, 1] for the sideways and
        /// up/down vibration.
        /// </summary>
        public static (float lateral, float vertical) Offset(in RecoilInputs i, int shotIndexInBurst, float prevLateral, float prevVertical,
            float rand1, float rand2)
            => Offset(i, shotIndexInBurst, prevLateral, prevVertical, rand1, rand2, out _);

        /// <summary>
        /// As <see cref="Offset(in RecoilInputs, int, float, float, float, float)"/>; <paramref name="vibrationVertical"/>
        /// is the up/down vibration alone (without the jolt), the value to pass as the next shot's prevVertical.
        /// </summary>
        public static (float lateral, float vertical) Offset(in RecoilInputs i, int shotIndexInBurst, float prevLateral, float prevVertical,
            float rand1, float rand2, out float vibrationVertical)
        {
            vibrationVertical = 0f;
            if (shotIndexInBurst <= 0 || !(i.recoil > 0f)) return (0f, 0f);

            float actuator = Actuator(i);
            float operatorFactor = 1f;
            if (i.directMechanical)
            {
                float handling = Math.Clamp(i.handling, 0.5f, 4.5f);
                operatorFactor = 1f + (4.5f - handling) / 4f * Math.Max(0f, i.directControlMaxSkillPenalty);
            }

            int settleShots = SettleShots(i);
            float jolt = 0f;
            float transient = 1f;
            if (shotIndexInBurst <= settleShots)
            {
                // Shot index 1 sits on the pulse's first peak (u = 0.175); shot index settleShots on its end (u = 1).
                float u = Lerp(0.175f, 1f, (shotIndexInBurst - 1f) / (settleShots - 1f));
                jolt = Pulse(u) * (i.recoil * i.initialJoltMultiplier / (float)Math.Sqrt(actuator)) * operatorFactor;
                transient = Lerp(1.35f, 1f, (float)shotIndexInBurst / settleShots);
            }

            float amp = i.recoil * i.steadyStateVibration / actuator * operatorFactor * transient;
            float vertAmp = amp * i.verticalVibrationRatio;
            float yawNoise = -amp + 2f * amp * rand1;
            float pitchNoise = -vertAmp + 2f * vertAmp * rand2;

            float smoothing = Math.Clamp(i.angularSmoothing, 0f, 0.92f);
            float lateral = Lerp(yawNoise, prevLateral, smoothing);
            vibrationVertical = Lerp(pitchNoise, prevVertical, smoothing);
            return (lateral, jolt + vibrationVertical);
        }

        /// <summary>
        /// The jolt's shape over u in [0, 1]: a half sine up to +1 by 0.35, a dip to −0.35 by 0.70, a rebound to +0.10 by
        /// 0.90, then 0.
        /// </summary>
        public static float Pulse(float u)
        {
            if (u <= 0f || u >= 1f) return 0f;
            if (u < 0.35f) return (float)Math.Sin(u / 0.35f * Math.PI);
            if (u < 0.70f) return -0.35f * (float)Math.Sin((u - 0.35f) / 0.35f * Math.PI);
            if (u < 0.90f) return 0.10f * (float)Math.Sin((u - 0.70f) / 0.20f * Math.PI);
            return 0f;
        }

        private static float Actuator(in RecoilInputs i) => Math.Max(0.1f, i.actuatorStrength);

        private static float Lerp(float a, float b, float t) => a + (b - a) * Math.Clamp(t, 0f, 1f);
    }
}
