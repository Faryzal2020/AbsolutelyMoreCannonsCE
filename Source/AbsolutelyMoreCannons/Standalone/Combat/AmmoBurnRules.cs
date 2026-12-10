using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// The pure rules of an ammo stack that burns or is blown apart (phase 5 Task 19; R-CE 12, as a Combat Extended
    /// player sees it with CE's default settings; the controller's ruling of 2026-12-08). A hit of external violence that
    /// leaves the stack standing queues rounds (<see cref="RoundsQueuedByHit"/>); every tick one queued round goes off
    /// with chance queued / stack limit (<see cref="RoundGoesOff"/>) and costs the stack one item
    /// (<see cref="SpendRound"/>). A detonation happens with <see cref="DetonationChance"/> and is scaled by
    /// <see cref="DetonationScale"/> of the rounds that go up together.
    /// </summary>
    public static class AmmoBurnRules
    {
        /// <summary>The smallest and largest scale of a detonation (R-CE 12).</summary>
        public const float MinScale = 0.1f;
        public const float MaxScale = 10f;

        /// <summary>
        /// How much bigger a detonation of <paramref name="count"/> rounds is than one round's: count^(1/3), clamped to
        /// <see cref="MinScale"/>-<see cref="MaxScale"/>; it scales the explosion's radius, damage and penetration.
        /// </summary>
        public static float DetonationScale(int count)
        {
            float s = count > 0 ? (float)Math.Pow(count, 1.0 / 3.0) : 0f;
            return Math.Min(MaxScale, Math.Max(MinScale, s));
        }

        /// <summary>
        /// The rounds a hit of <paramref name="damage"/> queues on a stack with <paramref name="hitPoints"/> left (before
        /// the hit) and a stack limit of <paramref name="stackLimit"/>: stackLimit x damage / hitPoints x
        /// <paramref name="r"/>, rounded (<paramref name="r"/> drawn from <see cref="QueueFactorRange"/>). 0 without
        /// damage or hit points.
        /// </summary>
        public static int RoundsQueuedByHit(int stackLimit, float damage, float hitPoints, float r)
        {
            if (!(damage > 0f) || !(hitPoints > 0f) || stackLimit <= 0 || !(r > 0f))
            {
                return 0;
            }

            return (int)Math.Round(stackLimit * (damage / hitPoints) * r, MidpointRounding.ToEven);
        }

        /// <summary>The range the queue factor r is drawn from: 1-2 for small-volume ammo, else 0-1.</summary>
        public static (float min, float max) QueueFactorRange(bool smallVolume) => smallVolume ? (1f, 2f) : (0f, 1f);

        /// <summary>A Flame hit's damage to an AMC stack, through the tuning's ammoFireDamageMultiplier (TODO 136).</summary>
        public static float FireDamage(float amount, float multiplier)
            => multiplier > 0f ? amount * multiplier : amount;

        /// <summary>
        /// True when one of <paramref name="queued"/> rounds goes off this tick, for a uniform <paramref name="roll"/> in
        /// [0, 1): roll &lt; queued / stackLimit.
        /// </summary>
        public static bool RoundGoesOff(int queued, int stackLimit, float roll)
        {
            return queued > 0 && stackLimit > 0 && roll < queued / (float)stackLimit;
        }

        /// <summary>
        /// A round that went off: the stack loses one item and the queue one round; the last item clears the queue (the
        /// stack is then gone).
        /// </summary>
        public static void SpendRound(ref int stack, ref int queued)
        {
            if (stack > 1)
            {
                stack--;
                queued = Math.Max(0, queued - 1);
            }
            else
            {
                stack = 0;
                queued = 0;
            }
        }

        /// <summary>
        /// The chance a detonation happens, from the stack's hit points: Combat Extended's 0.75 - (hp / max)^2 with whole
        /// numbers, so 0.75 for a stack below full health and 0 at full health (R-CE 12: "looks unintended", kept so the
        /// modes agree).
        /// </summary>
        public static float DetonationChance(int hitPoints, int maxHitPoints)
        {
            int ratio = maxHitPoints > 0 ? hitPoints / maxHitPoints : 0;
            return Math.Min(1f, Math.Max(0f, 0.75f - ratio * ratio));
        }
    }
}
