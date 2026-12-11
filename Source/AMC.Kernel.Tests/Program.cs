using System;
using System.Collections.Generic;
using System.Linq;
using AbsolutelyMoreCannons.Standalone;

internal static partial class Program
{
    private static int failures;

    private static void Eq(int actual, int expected, string name)
    {
        if (actual == expected) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + "] got [" + actual + "]");
    }

    private static void Near(int actual, int expected, int tolerance, string name)
    {
        if (Math.Abs(actual - expected) <= tolerance) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + " +/- " + tolerance + "] got [" + actual + "]");
    }

    private static void Near(float actual, float expected, float tolerance, string name)
    {
        if (Math.Abs(actual - expected) <= tolerance) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + " +/- " + tolerance + "] got [" + actual + "]");
    }

    // Within a share of the expected value (0.02 = 2 %).
    private static void Within(float actual, float expected, float share, string name)
    {
        if (Math.Abs(actual - expected) <= Math.Abs(expected) * share) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + " +/- " + (share * 100f) + "%] got [" + actual + "]");
    }

    private static void True(bool condition, string name)
    {
        if (condition) return;
        failures++;
        Console.WriteLine("FAIL: " + name);
    }

    private static void Eq(string actual, string expected, string name)
    {
        if (actual == expected) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + (expected ?? "null") + "] got [" + (actual ?? "null") + "]");
    }

    private static void Seq(IEnumerable<string> actual, string[] expected, string name)
    {
        string got = actual == null ? "null" : string.Join(",", actual);
        string want = string.Join(",", expected);
        if (actual != null && got == want) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + want + "] got [" + got + "]");
    }

    private static void Test(string name, Action body)
    {
        Console.WriteLine(name);
        try { body(); }
        catch (Exception e) { failures++; Console.WriteLine("FAIL: " + name + " threw " + e); }
    }

    private static void Load(int magSize, int curCount, int stackCount, bool sameType, int newCount, int taken, int unloaded)
    {
        string name = "Load(" + magSize + ", " + curCount + ", " + stackCount + ", " + sameType + ")";
        LoadResult r = Magazine.Load(magSize, curCount, stackCount, sameType);
        Eq(r.NewCount, newCount, name + " NewCount");
        Eq(r.TakenFromStack, taken, name + " TakenFromStack");
        Eq(r.Unloaded, unloaded, name + " Unloaded");
    }

    private static IEnumerable<string> Names<T>(IEnumerable<T> modes) => modes?.Select(m => m.ToString());

    private static IEnumerable<string> Throwing()
    {
        yield return "a";
        throw new InvalidOperationException("enumeration");
    }

    private static int Main()
    {
        Test("missing_to_full", () =>
        {
            Eq(Magazine.MissingToFull(10, 4, true), 6, "MissingToFull(10, 4, true)");
            Eq(Magazine.MissingToFull(10, 4, false), 10, "MissingToFull(10, 4, false)");
            Eq(Magazine.MissingToFull(10, 10, true), 0, "MissingToFull(10, 10, true)");
            Eq(Magazine.MissingToFull(0, 0, true), 0, "MissingToFull(0, 0, true)");
        });

        Test("missing_to_full_negative", () =>
        {
            Eq(Magazine.MissingToFull(-5, 0, true), 0, "MissingToFull(-5, 0, true)");
            Eq(Magazine.MissingToFull(10, -3, true), 10, "MissingToFull(10, -3, true)");
            Eq(Magazine.MissingToFull(-5, -3, false), 0, "MissingToFull(-5, -3, false)");
        });

        Test("load_same_type", () =>
        {
            Load(10, 4, 3, true, 7, 3, 0);
            Load(10, 4, 20, true, 10, 6, 0);
            Load(10, 10, 5, true, 10, 0, 0);
            Load(10, 0, 0, true, 0, 0, 0);
        });

        Test("load_other_type", () =>
        {
            Load(10, 4, 3, false, 3, 3, 4);
            Load(10, 4, 20, false, 10, 10, 4);
        });

        Test("load_negative", () =>
        {
            Load(-10, 4, 3, true, 0, 0, 0);
            Load(10, -4, 3, true, 3, 3, 0);
            Load(10, 4, -3, true, 4, 0, 0);
            Load(10, -4, 3, false, 3, 3, 0);
        });

        Test("load_taking_nothing_changes_nothing", () =>
        {
            Load(10, 4, 0, false, 4, 0, 0);
            Load(10, 4, -2, false, 4, 0, 0);
            Load(0, 0, 5, false, 0, 0, 0);
            Load(10, 10, 0, true, 10, 0, 0);
        });

        Test("load_count_above_size", () =>
        {
            Load(10, 12, 5, true, 10, 0, 0);
            Load(10, 12, 5, false, 5, 5, 10);
            Eq(Magazine.MissingToFull(10, 12, true), 0, "MissingToFull(10, 12, true)");
        });

        Test("recipe_name_for", () =>
        {
            Eq(AmmoSetupRules.RecipeNameFor("Ammo_20x138mm_AP"), "MakeAmmo_20x138mm_AP", "RecipeNameFor(Ammo_20x138mm_AP)");
        });

        Test("benches_for_bench_tags", () =>
        {
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AmmoInjector", "CE_MediumAmmo", "CE_AutoEnableTrade",
                "CE_AutoEnableCrafting_CNCmachine", "CE_AutoEnableCrafting_TableMachining" }),
                new[] { "CNCmachine", "TableMachining" }, "BenchesFor(AMC ammo tags)");
        });

        Test("benches_for_plain_tag", () =>
        {
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AutoEnableCrafting" }), AmmoSetupRules.DefaultBenches,
                "BenchesFor(plain tag)");
            Seq(AmmoSetupRules.DefaultBenches, new[] { "CNCmachine", "TableMachining" }, "DefaultBenches");
        });

        Test("benches_for_no_duplicates", () =>
        {
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AutoEnableCrafting_TableMachining", "CE_AutoEnableCrafting" }),
                new[] { "TableMachining", "CNCmachine" }, "BenchesFor(bench tag, plain tag)");
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AutoEnableCrafting", "CE_AutoEnableCrafting_CNCmachine",
                "CE_AutoEnableCrafting_CNCmachine" }),
                new[] { "CNCmachine", "TableMachining" }, "BenchesFor(plain tag, bench tag twice)");
        });

        Test("benches_for_nothing", () =>
        {
            Seq(AmmoSetupRules.BenchesFor(new string[0]), new string[0], "BenchesFor([])");
            Seq(AmmoSetupRules.BenchesFor(null), new string[0], "BenchesFor(null)");
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_MediumAmmo", null, "" }), new string[0], "BenchesFor(no crafting tag)");
        });

        Test("benches_for_not_a_crafting_tag", () =>
        {
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AutoEnableCraftingX" }), new string[0], "BenchesFor(CE_AutoEnableCraftingX)");
            Seq(AmmoSetupRules.BenchesFor(new[] { "CE_AutoEnableCrafting_" }), new string[0], "BenchesFor(CE_AutoEnableCrafting_)");
        });

        Test("tradeability_for", () =>
        {
            Eq(AmmoSetupRules.TradeabilityFor(new[] { "CE_AutoEnableTrade" }), "All", "TradeabilityFor(CE_AutoEnableTrade)");
            Eq(AmmoSetupRules.TradeabilityFor(new[] { "CE_AutoEnableTrade_Sellable" }), "Sellable", "TradeabilityFor(CE_AutoEnableTrade_Sellable)");
            Eq(AmmoSetupRules.TradeabilityFor(new[] { "CE_MediumAmmo" }), null, "TradeabilityFor(CE_MediumAmmo)");
            Eq(AmmoSetupRules.TradeabilityFor(new string[0]), null, "TradeabilityFor([])");
            Eq(AmmoSetupRules.TradeabilityFor(null), null, "TradeabilityFor(null)");
            Eq(AmmoSetupRules.TradeabilityFor(new[] { "CE_AmmoInjector", "CE_AutoEnableTrade", "CE_AutoEnableTrade_Buyable" }), "All",
                "TradeabilityFor(first trade tag wins)");
            Eq(AmmoSetupRules.TradeabilityFor(new[] { "CE_AutoEnableTradeX" }), null, "TradeabilityFor(CE_AutoEnableTradeX)");
        });

        Test("for_each_guarded_goes_on_after_a_failure", () =>
        {
            var done = new List<string>();
            var errors = new List<string>();
            int ends = 0;
            AmmoSetupRules.ForEachGuarded(new[] { "a", "b", "c" },
                item => { if (item == "b") throw new InvalidOperationException("boom"); done.Add(item); },
                (item, e) => errors.Add(item + ":" + e.Message),
                () => ends++);
            Seq(done, new[] { "a", "c" }, "items done");
            Seq(errors, new[] { "b:boom" }, "errors reported");
            Eq(ends, 1, "atEnd runs once");
        });

        Test("for_each_guarded_ends_when_enumeration_throws", () =>
        {
            var done = new List<string>();
            int ends = 0;
            bool propagated = false;
            try
            {
                AmmoSetupRules.ForEachGuarded(Throwing(), item => done.Add(item), (item, e) => { }, () => ends++);
            }
            catch (InvalidOperationException)
            {
                propagated = true;
            }
            Seq(done, new[] { "a" }, "items before the throw");
            Eq(ends, 1, "atEnd runs once after the throw");
            Eq(propagated ? 1 : 0, 1, "enumeration exception propagates");
        });

        Test("available_fire_modes", () =>
        {
            Seq(Names(FireModeRules.AvailableFireModes(8, 2, false)), new[] { "AutoFire", "SingleFire" }, "AvailableFireModes(8, 2, false)");
            Seq(Names(FireModeRules.AvailableFireModes(15, 4, true)), new[] { "AutoFire" }, "AvailableFireModes(15, 4, true)");
            Seq(Names(FireModeRules.AvailableFireModes(1, 0, false)), new[] { "SingleFire" }, "AvailableFireModes(1, 0, false)");
            Seq(Names(FireModeRules.AvailableFireModes(3, 1, false)), new[] { "AutoFire", "SingleFire" }, "AvailableFireModes(3, 1, false)");
            // One-round guns with neither full auto nor single shot offer no mode command at all.
            Seq(Names(FireModeRules.AvailableFireModes(1, 4, true)), new string[0], "AvailableFireModes(1, 4, true)");
            // Full auto is opt-in and sits between Burst fire and Single shot; a selectable burst count alone offers Burst fire.
            Seq(Names(FireModeRules.AvailableFireModes(8, 2, false, true)), new[] { "AutoFire", "FullAuto", "SingleFire" }, "AvailableFireModes(8, 2, false, fullAuto)");
            Seq(Names(FireModeRules.AvailableFireModes(1, 0, false, true)), new[] { "FullAuto", "SingleFire" }, "AvailableFireModes(1, 0, false, fullAuto)");
            Seq(Names(FireModeRules.AvailableFireModes(1, 0, false, false, true, true)), new[] { "AutoFire", "SingleFire" }, "AvailableFireModes(selectable burst)");
            Seq(Names(FireModeRules.AvailableFireModes(8, 2, false, false, false)), new[] { "AutoFire" }, "AvailableFireModes(no single)");
            Near(FireModeRules.FullAutoSpreadMultiplier(0, 0.15f, 3f), 1f, 0f, "full auto spread at 0 shots");
            Near(FireModeRules.FullAutoSpreadMultiplier(4, 0.15f, 3f), 1.6f, 1e-5f, "full auto spread at 4 shots");
            Near(FireModeRules.FullAutoSpreadMultiplier(100, 0.15f, 3f), 3f, 0f, "full auto spread cap");
        });

        Test("available_aim_modes", () =>
        {
            Seq(Names(FireModeRules.AvailableAimModes(false)), new[] { "AimedShot", "Snapshot", "SuppressFire" }, "AvailableAimModes(false)");
            Seq(Names(FireModeRules.AvailableAimModes(true)), new[] { "AimedShot" }, "AvailableAimModes(true)");
        });

        Test("aim_delay_ticks", () =>
        {
            Eq(AimDelay.Ticks(0f), 30, "AimDelay.Ticks(0)");
            // Linear from 0 cells, truncated, as Combat Extended measured: 93 ticks at 30 cells.
            Eq(AimDelay.Ticks(1f), 32, "AimDelay.Ticks(1)");
            Eq(AimDelay.Ticks(30f), 93, "AimDelay.Ticks(30)");
            Eq(AimDelay.Ticks(100f), 240, "AimDelay.Ticks(100)");
            Eq(AimDelay.Ticks(250f), 240, "AimDelay.Ticks(250)");
            Near(AimDelay.Ticks(50.5f), 135, 1, "AimDelay.Ticks(50.5)");
        });

        Test("aim_delay_repeated", () =>
        {
            // Facing the last shot's bearing: half the delay after a burst of several shots, a quarter after one shot.
            Eq(AimDelay.Repeated(93, 0f, 3), 46, "AimDelay.Repeated(93, 0, 3)");
            Eq(AimDelay.Repeated(93, 0f, 1), 23, "AimDelay.Repeated(93, 0, 1)");
            Eq(AimDelay.Repeated(93, 0f, 0), 23, "AimDelay.Repeated(93, 0, 0)");
            // A turn shortens it less: turn / 45 degrees of it when that is more than the floor, all of it from 45 on.
            Eq(AimDelay.Repeated(93, 30f, 3), 62, "AimDelay.Repeated(93, 30, 3)");
            Eq(AimDelay.Repeated(93, 10f, 1), 23, "AimDelay.Repeated(93, 10, 1)");
            Eq(AimDelay.Repeated(93, 45f, 3), 93, "AimDelay.Repeated(93, 45, 3)");
            Eq(AimDelay.Repeated(93, 120f, 3), 93, "AimDelay.Repeated(93, 120, 3)");
            Eq(AimDelay.Repeated(93, -30f, 3), 62, "AimDelay.Repeated(93, -30, 3)");
            // After a one-shot burst the turn counts as after a longer burst (measured with CE: 30 and 50.4 degrees).
            Eq(AimDelay.Repeated(93, 30f, 1), 62, "AimDelay.Repeated(93, 30, 1)");
            Eq(AimDelay.Repeated(92, 50.4f, 1), 92, "AimDelay.Repeated(92, 50.4, 1)");
            Eq(AimDelay.Repeated(93, 11.25f, 1), 23, "AimDelay.Repeated(93, 11.25, 1)");
            Eq(AimDelay.Repeated(93, 22.5f, 1), 46, "AimDelay.Repeated(93, 22.5, 1)");
        });

        Test("aim_delay_repeated_recoil", () =>
        {
            // The recoil the gun took since the last reckoning (degrees, up/down) adds to the turn, as Combat Extended's
            // lastRecoilDeg does (docs/TODO.md 66): the Flak 38's 30-degree turn with shots 2 and 3's 1.4 degrees, 64 as
            // CE measured, not 62.
            Eq(AimDelay.Repeated(93, 30f, 3, 1.4f), 64, "AimDelay.Repeated(93, 30, 3, 1.4)");
            Eq(AimDelay.Repeated(93, 30f, 3, 0f), 62, "AimDelay.Repeated(93, 30, 3, 0)");
            // The floor still holds when turn + recoil is small; the sign of either does not matter.
            Eq(AimDelay.Repeated(93, 0f, 3, 5f), 46, "AimDelay.Repeated(93, 0, 3, 5)");
            Eq(AimDelay.Repeated(93, -20f, 3, -5f), 51, "AimDelay.Repeated(93, -20, 3, -5)");
            // Turn + recoil of 45 degrees or more keeps the whole time.
            Eq(AimDelay.Repeated(93, 40f, 1, 5f), 93, "AimDelay.Repeated(93, 40, 1, 5)");
        });

        AccuracyModelTests();
        MountedRecoilTests();
        GunnerSkillTests();
        PenetrationTests();
        ChargeTableTests();
        FragmentSprayTests();
        FlightRulesTests();
        AirburstRulesTests();
        IndirectRulesTests();
        SteeringTests();
        GunShieldTests();
        AmmoBurnRulesTests();
        ShellingRulesTests();
        CIWSRulesTests();
        SmokePackageThrottleTests();

        if (failures > 0)
        {
            Console.WriteLine(failures + " FAILURE(S)");
            return 1;
        }

        Console.WriteLine("ALL PASS");
        return 0;
    }
}
