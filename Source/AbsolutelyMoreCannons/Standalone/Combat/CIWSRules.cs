using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Pure rules for close-in weapon systems (CIWS) in Standalone mode: threat scoring, per-shot projectile
    /// intercept probability, deterministic shot roll, and drop-pod / skyfaller hit points and damage.
    /// No Verse / Unity dependencies so <c>AMC.Kernel.Tests</c> tests every edge case directly.
    /// </summary>
    public static class CIWSRules
    {
        public const float DefaultDropPodHitPoints = 120f;
        public const float DefaultShuttleHitPoints = 300f;
        public const float MinInterceptChance = 0.08f;
        public const float MaxInterceptChance = 0.55f;

        /// <summary>
        /// Priority score for an incoming overhead projectile (lower is higher priority; <see cref="float.MaxValue"/>
        /// when out of range or invalid). Prefers closer shells and shells closer to impact.
        /// </summary>
        public static float ProjectileThreatScore(float distance, float maxRange, float ticksRemaining)
        {
            if (!IsFiniteNonNegative(distance) || maxRange <= 0f || float.IsNaN(maxRange) || float.IsInfinity(maxRange) || distance > maxRange)
            {
                return float.MaxValue;
            }

            float safeTicks = IsFiniteNonNegative(ticksRemaining) ? ticksRemaining : 999f;
            return distance + Math.Min(safeTicks, 1200f) * 0.25f;
        }

        /// <summary>
        /// Priority score for an incoming hostile skyfaller / drop pod (lower is higher priority;
        /// <see cref="float.MaxValue"/> when out of range or already landed).
        /// </summary>
        public static float SkyfallerThreatScore(float distance, float maxRange, int ticksToImpact)
        {
            if (!IsFiniteNonNegative(distance) || maxRange <= 0f || float.IsNaN(maxRange) || float.IsInfinity(maxRange) || distance > maxRange || ticksToImpact <= 0)
            {
                return float.MaxValue;
            }

            return distance + Math.Min(ticksToImpact, 1200) * 0.5f;
        }

        /// <summary>
        /// Per-shot intercept probability against a fast overhead shell, scaled smoothly by distance fraction and gun
        /// <c>SightsEfficiency</c> (clamped to [<see cref="MinInterceptChance"/>, <see cref="MaxInterceptChance"/>]).
        /// </summary>
        public static float ProjectileInterceptChance(float distance, float maxRange, float sightsEfficiency)
        {
            if (!IsFiniteNonNegative(distance) || maxRange <= 0f || float.IsNaN(maxRange) || float.IsInfinity(maxRange))
            {
                return MinInterceptChance;
            }

            float distFrac = Clamp01(distance / maxRange);
            float safeSights = IsFiniteNonNegative(sightsEfficiency) ? sightsEfficiency : 1f;
            float sightsFactor = Clamp(safeSights / 3f, 0.5f, 1.5f);
            float raw = 0.22f * sightsFactor * (1.25f - 0.5f * distFrac);
            return Clamp(raw, MinInterceptChance, MaxInterceptChance);
        }

        /// <summary>Deterministic [0, 1) hash roll for a CIWS intercept attempt.</summary>
        public static bool ShouldInterceptShot(int seed, int shotIndex, float chance)
        {
            if (float.IsNaN(chance) || chance <= 0f)
            {
                return false;
            }

            if (chance >= 1f)
            {
                return true;
            }

            return Hash01(seed, shotIndex) < chance;
        }

        /// <summary>Initial hit points assigned to an incoming hostile skyfaller.</summary>
        public static float SkyfallerBaseHitPoints(bool isShuttle) =>
            isShuttle ? DefaultShuttleHitPoints : DefaultDropPodHitPoints;

        /// <summary>Damage applied to a hostile skyfaller per CIWS round, falling off modestly with distance.</summary>
        public static float SkyfallerShotDamage(float bulletDamage, float distance, float maxRange)
        {
            float baseDmg = (!float.IsNaN(bulletDamage) && !float.IsInfinity(bulletDamage) && bulletDamage > 1f)
                ? bulletDamage
                : 1f;
            float distFrac = (maxRange > 0f && !float.IsNaN(maxRange) && !float.IsInfinity(maxRange) && IsFiniteNonNegative(distance))
                ? Clamp01(distance / maxRange)
                : 1f;
            return baseDmg * (1.15f - 0.4f * distFrac);
        }

        /// <summary>
        /// Computes the effective per-arriving-bullet intercept/destroy probability against an air threat from
        /// <paramref name="baseChance"/> scaled modestly by range, turret <c>SightsEfficiency</c>, and target factor
        /// (e.g. heavy shuttle multiplier). Clamped to [0.01, 0.95] when <paramref name="baseChance"/> is positive.
        /// </summary>
        public static float EffectiveHitDestroyChance(float baseChance, float distance, float maxRange, float sightsEfficiency, float targetFactor = 1f)
        {
            if (float.IsNaN(baseChance) || float.IsInfinity(baseChance) || baseChance <= 0f || targetFactor <= 0f)
            {
                return 0f;
            }

            float distFrac = (maxRange > 0f && !float.IsNaN(maxRange) && !float.IsInfinity(maxRange) && IsFiniteNonNegative(distance))
                ? Clamp01(distance / maxRange)
                : 1f;
            float rangeMult = 1.15f - 0.35f * distFrac;
            float safeSights = IsFiniteNonNegative(sightsEfficiency) ? sightsEfficiency : 1f;
            float sightsMult = Clamp(safeSights / 4f, 0.75f, 1.35f);
            float raw = baseChance * targetFactor * rangeMult * sightsMult;
            return Clamp(raw, 0.01f, 0.95f);
        }

        /// <summary>
        /// Resolves CIWS shot interval in ticks: uses explicit <paramref name="configuredTicks"/> when positive,
        /// otherwise converts <paramref name="rpm"/> (3600 ticks/min) with a 1-tick floor.
        /// </summary>
        public static int ShotIntervalTicksFromRpm(float rpm, int configuredTicks)
        {
            if (configuredTicks > 0)
            {
                return configuredTicks;
            }

            if (rpm > 0f && !float.IsNaN(rpm) && !float.IsInfinity(rpm))
            {
                return Math.Max(1, (int)Math.Round(3600.0 / rpm));
            }

            return 2;
        }

        /// <summary>
        /// Round-robin burst cycling target picker: chooses the lowest-score candidate not yet engaged in this cycle.
        /// When every active candidate has already received a burst, resets the cycle (<paramref name="cycleReset"/> = true)
        /// and picks the next candidate (avoiding <paramref name="lastEngagedId"/> while alternatives exist).
        /// </summary>
        public static int PickNextRoundRobinIndex(
            System.Collections.Generic.IReadOnlyList<int> candidateIds,
            System.Collections.Generic.IReadOnlyList<float> candidateScores,
            System.Collections.Generic.ICollection<int> engagedInCycleIds,
            int lastEngagedId,
            out bool cycleReset)
        {
            cycleReset = false;
            if (candidateIds == null || candidateScores == null || candidateIds.Count == 0 || candidateScores.Count < candidateIds.Count)
            {
                return -1;
            }

            int bestUnengagedIdx = -1;
            float bestUnengagedScore = float.MaxValue;
            int bestAnyIdx = -1;
            float bestAnyScore = float.MaxValue;
            int bestAlternateIdx = -1;
            float bestAlternateScore = float.MaxValue;

            for (int i = 0; i < candidateIds.Count; i++)
            {
                int id = candidateIds[i];
                float score = candidateScores[i];
                if (score < bestAnyScore)
                {
                    bestAnyScore = score;
                    bestAnyIdx = i;
                }

                if (id != lastEngagedId && score < bestAlternateScore)
                {
                    bestAlternateScore = score;
                    bestAlternateIdx = i;
                }

                bool alreadyEngaged = engagedInCycleIds != null && engagedInCycleIds.Contains(id);
                if (!alreadyEngaged && score < bestUnengagedScore)
                {
                    bestUnengagedScore = score;
                    bestUnengagedIdx = i;
                }
            }

            if (bestUnengagedIdx >= 0)
            {
                return bestUnengagedIdx;
            }

            cycleReset = true;
            return bestAlternateIdx >= 0 ? bestAlternateIdx : bestAnyIdx;
        }

        internal static float Hash01(int seed, int index)
        {
            unchecked
            {
                uint h = (uint)seed * 2654435761u ^ (uint)index * 2246822519u;
                h ^= h >> 16;
                h *= 2246822519u;
                h ^= h >> 13;
                h *= 3266489917u;
                h ^= h >> 16;
                return (h & 0x00FFFFFFu) / 16777216f;
            }
        }

        private static bool IsFiniteNonNegative(float v) =>
            !float.IsNaN(v) && !float.IsInfinity(v) && v >= 0f;

        private static float Clamp01(float v) => v < 0f ? 0f : (v > 1f ? 1f : v);

        private static float Clamp(float v, float min, float max) => v < min ? min : (v > max ? max : v);
    }
}
