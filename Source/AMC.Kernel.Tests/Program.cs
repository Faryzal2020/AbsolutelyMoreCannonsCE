using System;
using AbsolutelyMoreCannons.Standalone;

internal static class Program
{
    private static int failures;

    private static void Eq(int actual, int expected, string name)
    {
        if (actual == expected) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + "] got [" + actual + "]");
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

        if (failures > 0)
        {
            Console.WriteLine(failures + " FAILURE(S)");
            return 1;
        }

        Console.WriteLine("ALL PASS");
        return 0;
    }
}
