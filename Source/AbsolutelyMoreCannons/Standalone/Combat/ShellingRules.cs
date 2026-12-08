using System;
using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// Pure cross-map shelling rules (zero game types): range gating, world flight timing, map-arrival scatter,
    /// unloaded world-object health and regeneration, counter-battery budgets/cooldowns, and faction strength decay.
    /// </summary>
    public static class ShellingRules
    {
        public const float HealthBasePerTechLevel = 100f;
        public const float HealthHealRatePerDay = 0.15f;
        public const int TicksPerDay = 60000;
        public const int GoodwillPenaltyPerShell = -75;
        public const float ShellDamageFactorMin = 0.4f;
        public const float ShellDamageFactorMax = 1.5f;
        public const float ShellDamageScale = 100f;
        public const float ShellingFactor = 3.5f;
        public const int ShellerMinCooldownTicks = 300;
        public const int ShellerMaxCooldownTicks = 1200;
        public const int ShellerMaxCooldownTechMulMax = 3;
        public const int ShellerMessageTicksCooldown = 5000;
        public const int ShellerExpiryTicks = 15000;
        public const int ShellerMinTicksBetweenShots = 30;
        public const int ShellerMaxTicksBetweenShots = 240;
        public const float ShellerMinProjectilePoints = 100f;
        public const float DefaultWorldScatterCellsPerError = 20f;
        public const float DestroyedSettlementPenalty = 0.25f;
        public const float DestroyedSitePenalty = 0.10f;
        public const float MinFactionStrengthMultiplier = 0.25f;
        public const float StrengthRecoveryPerDay = 0.02f;

        /// <summary>Floor of <paramref name="rawRange"/> in world tiles, or 0 when non-positive or non-finite.</summary>
        public static int MaxRangeTiles(float rawRange) =>
            rawRange <= 0f || float.IsNaN(rawRange) || float.IsInfinity(rawRange) ? 0 : (int)Math.Floor(rawRange);

        /// <summary>Whether a non-zero tile distance falls within <see cref="MaxRangeTiles"/>.</summary>
        public static bool IsWithinRange(int tileDistance, float rawRange) =>
            tileDistance > 0 && tileDistance <= MaxRangeTiles(rawRange);

        /// <summary>Whole ticks needed for a shell traveling at <paramref name="tilesPerTick"/> to cover <paramref name="tileDistance"/>.</summary>
        public static int FlightTicks(float tileDistance, float tilesPerTick)
        {
            if (tileDistance <= 0f) return 0;
            if (tilesPerTick <= 0f || float.IsNaN(tilesPerTick)) return int.MaxValue;
            return Math.Max(1, (int)Math.Ceiling(tileDistance / tilesPerTick));
        }

        /// <summary>Clamped [0..1] progress along a world flight.</summary>
        public static float FlightProgress(float distanceTraveled, float totalDistance) =>
            totalDistance <= 0f ? 1f : Clamp01(distanceTraveled / totalDistance);

        /// <summary>Landing cell scatter radius on a loaded map, scaled by circularError and normalized tile distance.</summary>
        public static float WorldScatterRadius(
            float circularError,
            float tileDistance,
            float maxRangeTiles,
            float baseCellsPerError = DefaultWorldScatterCellsPerError)
        {
            if (circularError <= 0f || baseCellsPerError <= 0f) return 0f;
            float rangeFrac = maxRangeTiles > 0f ? Clamp(tileDistance / maxRangeTiles, 0.1f, 1f) : 1f;
            return circularError * baseCellsPerError * rangeFrac;
        }

        /// <summary>Starting/maximum HP for an unloaded settlement, site, or peace talks world object.</summary>
        public static float MaxHealth(int techLevelInt, float healthModifier = 1f, bool techLevelNoImpact = false)
        {
            float mod = healthModifier > 0f ? healthModifier : 1f;
            int effectiveTech = techLevelNoImpact ? 1 : Math.Max(1, techLevelInt);
            return HealthBasePerTechLevel * effectiveTech * mod;
        }

        /// <summary>HP removed by a shell with <paramref name="shellingPropsDamage"/> for a uniform [0..1] roll.</summary>
        public static float ShellHealthDamage(float shellingPropsDamage, float random01)
        {
            if (shellingPropsDamage <= 0f) return 0f;
            float factor = ShellDamageFactorMin + Clamp01(random01) * (ShellDamageFactorMax - ShellDamageFactorMin);
            return shellingPropsDamage * ShellDamageScale * factor;
        }

        /// <summary>Health regenerated over <paramref name="deltaTicks"/> at 15% of <paramref name="maxHealth"/> per day.</summary>
        public static float HealAmountForTicks(float maxHealth, int deltaTicks)
        {
            if (maxHealth <= 0f || deltaTicks <= 0) return 0f;
            return maxHealth * HealthHealRatePerDay * (deltaTicks / (float)TicksPerDay);
        }

        /// <summary>Projectile point budget for a counter-battery salvo given current threat points.</summary>
        public static float CounterBatteryBudget(float threatPoints, float shellingFactor = ShellingFactor) =>
            Math.Max(ShellerMinProjectilePoints, Math.Max(0f, threatPoints) * Math.Max(0f, shellingFactor));

        /// <summary>Ticks between counter-battery salvos, scaled up for lower tech levels up to 3x.</summary>
        public static int ShellerCooldownTicks(int techLevelInt, float random01)
        {
            int techMul = Math.Max(1, Math.Min(ShellerMaxCooldownTechMulMax, 7 - Math.Max(1, techLevelInt)));
            int min = ShellerMinCooldownTicks * techMul;
            int max = ShellerMaxCooldownTicks * techMul;
            return min + (int)Math.Round(Clamp01(random01) * (max - min));
        }

        /// <summary>Ticks between individual shells inside a counter-battery salvo.</summary>
        public static int TicksBetweenSalvoShots(float random01) =>
            ShellerMinTicksBetweenShots + (int)Math.Round(Clamp01(random01) * (ShellerMaxTicksBetweenShots - ShellerMinTicksBetweenShots));

        /// <summary>Deterministic weighted selection given positive weights and a [0..1] roll; -1 when none are positive.</summary>
        public static int SelectWeightedIndex(IReadOnlyList<float> weights, float random01)
        {
            if (weights == null || weights.Count == 0) return -1;
            float total = 0f;
            int lastPositive = -1;
            for (int i = 0; i < weights.Count; i++)
            {
                if (weights[i] > 0f)
                {
                    total += weights[i];
                    lastPositive = i;
                }
            }
            if (total <= 0f) return -1;
            float clamped = Clamp01(random01);
            if (clamped >= 1f) return lastPositive;

            float target = clamped * total;
            float accum = 0f;
            for (int i = 0; i < weights.Count; i++)
            {
                float w = weights[i];
                if (w <= 0f) continue;
                accum += w;
                if (target <= accum) return i;
            }
            return lastPositive;
        }

        /// <summary>Applies a raid-strength multiplier reduction after a settlement/site is destroyed, floored at 0.25.</summary>
        public static float ApplyStrengthPenalty(float currentMultiplier, float penalty)
        {
            float clamped = Clamp(currentMultiplier, MinFactionStrengthMultiplier, 1f);
            return Math.Max(MinFactionStrengthMultiplier, clamped - Math.Max(0f, penalty));
        }

        /// <summary>Recovers a weakened faction's raid-strength multiplier over time at +0.02/day up to 1.0.</summary>
        public static float RecoverStrengthMultiplier(float currentMultiplier, int deltaTicks)
        {
            float clamped = Clamp(currentMultiplier, MinFactionStrengthMultiplier, 1f);
            if (deltaTicks <= 0) return clamped;
            return Math.Min(1f, clamped + StrengthRecoveryPerDay * (deltaTicks / (float)TicksPerDay));
        }

        private static float Clamp(float v, float lo, float hi) => v < lo ? lo : (v > hi ? hi : v);

        private static float Clamp01(float v) => Clamp(v, 0f, 1f);
    }
}
