using AbsolutelyMoreCannons.Standalone.Combat;

// AmmoBurnRules (phase 5 Task 19; R-CE 12 and the controller's ruling of 2026-12-08: cook-off as Combat Extended plays
// it by default, a flash and a sound a round, no projectile): the detonation's scale, the rounds a hit queues, whether a
// queued round goes off this tick, a round's cost to the stack, and the detonation chance.
internal static partial class Program
{
    private static void AmmoBurnRulesTests()
    {
        Test("detonation_scale_is_cube_root", () =>
        {
            Near(AmmoBurnRules.DetonationScale(1), 1f, 1e-4f, "one round");
            Near(AmmoBurnRules.DetonationScale(8), 2f, 1e-4f, "8 rounds");
            Near(AmmoBurnRules.DetonationScale(27), 3f, 1e-4f, "27 rounds");
            Near(AmmoBurnRules.DetonationScale(25), 2.924f, 1e-3f, "25 rounds (R-CE 12's 155 mm example)");
            Near(AmmoBurnRules.DetonationScale(0), AmmoBurnRules.MinScale, 0f, "no rounds: the lowest scale");
            Near(AmmoBurnRules.DetonationScale(5000), AmmoBurnRules.MaxScale, 0f, "a huge stack: capped at 10");
        });

        Test("a_hit_queues_rounds_by_its_share_of_the_hit_points", () =>
        {
            // stackLimit x damage / hit points x r, rounded.
            Near(AmmoBurnRules.RoundsQueuedByHit(25, 40f, 100f, 1f), 10, 0, "40 of 100 hp, r 1, limit 25");
            Near(AmmoBurnRules.RoundsQueuedByHit(25, 40f, 100f, 0.5f), 5, 0, "r 0.5");
            Near(AmmoBurnRules.RoundsQueuedByHit(5000, 4f, 100f, 0.5f), 100, 0, "a small fire hit on a big-limit stack");
            Near(AmmoBurnRules.RoundsQueuedByHit(25, 40f, 100f, 0f), 0, 0, "r 0");
            Near(AmmoBurnRules.RoundsQueuedByHit(25, 0f, 100f, 1f), 0, 0, "no damage");
            Near(AmmoBurnRules.RoundsQueuedByHit(25, 10f, 0f, 1f), 0, 0, "no hit points: nothing (no division by zero)");
            var big = AmmoBurnRules.QueueFactorRange(false);
            var small = AmmoBurnRules.QueueFactorRange(true);
            Near(big.min, 0f, 0f, "r from 0"); Near(big.max, 1f, 0f, "to 1");
            Near(small.min, 1f, 0f, "small volume r from 1"); Near(small.max, 2f, 0f, "to 2");
        });

        Test("a_queued_round_goes_off_with_chance_queued_over_stack_limit", () =>
        {
            True(AmmoBurnRules.RoundGoesOff(10, 25, 0.39f), "roll under 0.4");
            True(!AmmoBurnRules.RoundGoesOff(10, 25, 0.41f), "roll over 0.4");
            True(!AmmoBurnRules.RoundGoesOff(0, 25, 0f), "nothing queued");
            True(!AmmoBurnRules.RoundGoesOff(10, 0, 0f), "no stack limit");
            True(AmmoBurnRules.RoundGoesOff(30, 25, 0.999f), "more queued than the limit: every tick");
        });

        // Was the brief's cook_off_consumes_the_whole_stack: under CE's rule a stack is consumed only as far as its queue
        // goes, so this shows both halves.
        Test("queued_rounds_go_off_until_the_stack_is_gone", () =>
        {
            int stack = 20, queued = 30, rounds = 0;
            var rng = new System.Random(7);
            for (int tick = 0; tick < 100000 && stack > 0; tick++)
            {
                if (AmmoBurnRules.RoundGoesOff(queued, 25, (float)rng.NextDouble()))
                {
                    AmmoBurnRules.SpendRound(ref stack, ref queued);
                    rounds++;
                }
            }
            Near(stack, 0, 0, "the stack is gone");
            Near(rounds, 20, 0, "one round a stack item, no more");
            Near(queued, 0, 0, "the queue is cleared with the last round");
        });

        Test("a_stack_cooks_off_no_more_than_was_queued", () =>
        {
            int stack = 20, queued = 5;
            var rng = new System.Random(11);
            for (int tick = 0; tick < 100000; tick++)
            {
                if (AmmoBurnRules.RoundGoesOff(queued, 25, (float)rng.NextDouble())) AmmoBurnRules.SpendRound(ref stack, ref queued);
            }
            Near(stack, 15, 0, "five rounds went");
            Near(queued, 0, 0, "the queue is empty");
        });

        Test("fire_damage_multiplier", () =>
        {
            Near(AmmoBurnRules.FireDamage(10f, 1.9f), 19f, 1e-4f, "1.9 x a 10-point fire hit");
            Near(AmmoBurnRules.FireDamage(10f, 1f), 10f, 0f, "1 leaves it");
            Near(AmmoBurnRules.FireDamage(10f, 0f), 10f, 0f, "no multiplier: unchanged");
        });

        Test("detonation_chance_is_three_quarters_below_full_health", () =>
        {
            Near(AmmoBurnRules.DetonationChance(99, 100), 0.75f, 1e-6f, "just below full");
            Near(AmmoBurnRules.DetonationChance(1, 100), 0.75f, 1e-6f, "nearly gone");
            Near(AmmoBurnRules.DetonationChance(0, 100), 0.75f, 1e-6f, "destroyed");
            Near(AmmoBurnRules.DetonationChance(100, 100), 0f, 0f, "full health: none");
            Near(AmmoBurnRules.DetonationChance(5, 0), 0.75f, 1e-6f, "no max hit points: as below full");
        });
    }
}
