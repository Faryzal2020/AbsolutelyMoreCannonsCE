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
