using System;
using AbsolutelyMoreCannons.Loader;

internal static class Program
{
    private static int failures;

    private static void Eq(string actual, string expected, string name)
    {
        if (actual == expected) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " expected [" + expected + "] got [" + actual + "]");
    }

    private static void Eq(int actual, int expected, string name) => Eq(actual.ToString(), expected.ToString(), name);

    private static string[] A(params string[] a) => a;

    private static int Find(string[] ids, string[][] asm = null)
    {
        if (asm == null)
        {
            asm = new string[ids.Length][];
            for (int i = 0; i < asm.Length; i++) asm[i] = new string[0];
        }
        return ModeDecision.FindCeIndex(ids, asm);
    }

    private static void Decide(int self, int ce, bool sw, string expected) =>
        Eq(ModeDecision.Summary(ModeDecision.Decide(self, ce, sw)), expected, "Decide(" + self + "," + ce + "," + sw + ")");

    private static void Folders(AmcModeKind mode, string[] folders, string[] expected, string name) =>
        Eq(string.Join("|", ModeDecision.ReconcileFolders(mode, folders, "/m/Standalone")), string.Join("|", expected), "ReconcileFolders " + name);

    private static int Main()
    {
        Decide(3, 2, false, "CE");
        Decide(3, 2, true, "CE");
        Decide(2, 3, false, "Refused:CeLoadedAfter");
        Decide(2, 3, true, "Refused:CeLoadedAfter");
        Decide(2, -1, false, "Refused:CeRequiredInThisBuild");
        Decide(2, -1, true, "Standalone");

        Eq(ModeDecision.NormalizePackageId("Faryzal2020.AMCCE_copy"), "faryzal2020.amcce", "norm copy");
        Eq(ModeDecision.NormalizePackageId("CETeam.CombatExtended_steam"), "ceteam.combatextended", "norm steam");
        Eq(ModeDecision.NormalizePackageId("a_copy_steam"), "a_copy", "norm one suffix only");
        Eq(ModeDecision.NormalizePackageId(null), "", "norm null");

        Eq(Find(A("ludeon.rimworld", "brrainz.harmony", "CETeam.CombatExtended", "x.y")), 2, "find plain");
        Eq(Find(A("ludeon.rimworld", "ceteam.combatextended_steam")), 1, "find steam");
        Eq(Find(A("ludeon.rimworld", "CETeam.CombatExtended_copy")), 1, "find copy");
        Eq(Find(A("ludeon.rimworld", "someone.cefork", "x.y"),
            new[] { A(), A("CombatExtended", "0MultiplayerAPI"), A() }), 1, "find by assembly");
        Eq(Find(A("ludeon.rimworld", "ceteam.combatextended.armory")), -1, "find armory no");
        Eq(Find(A("ludeon.rimworld", "x.y")), -1, "find none");

        const string pre = "Absolutely More Cannons was not loaded: ";
        Eq(RefusalMessages.For(RefusalReason.CeLoadedAfter, null),
            pre + "Combat Extended is active but loads after it. Move Absolutely More Cannons below Combat Extended in the mod list and restart.", "msg after");
        Eq(RefusalMessages.For(RefusalReason.CeRequiredInThisBuild, null),
            pre + "this build requires Combat Extended.", "msg required");
        Eq(RefusalMessages.For(RefusalReason.PayloadMissing, "/m/Payload/CE/AbsolutelyMoreCannons.dll"),
            pre + "payload not found at /m/Payload/CE/AbsolutelyMoreCannons.dll.", "msg missing");
        Eq(RefusalMessages.For(RefusalReason.PayloadLoadFailed, "boom"),
            pre + "payload failed to load: boom", "msg failed");

        Eq(RefusalMessages.For(RefusalReason.StaleAssemblyInAssembliesFolder, "/m/Assemblies/AbsolutelyMoreCannons.dll"),
            pre + "an old copy of AbsolutelyMoreCannons.dll is in the mod's Assemblies folder. Delete /m/Assemblies/AbsolutelyMoreCannons.dll and restart the game.", "msg stale");
        Eq(ModeDecision.Summary(new ModeResult(AmcModeKind.Refused, RefusalReason.StaleAssemblyInAssembliesFolder)),
            "Refused:StaleAssemblyInAssembliesFolder", "summary stale");

        Eq(ModeDecision.PayloadAssemblyName, "AbsolutelyMoreCannons", "payload assembly name");
        Eq(ModeDecision.HasPayloadAssembly(A("AMC.Loader", "AbsolutelyMoreCannons")).ToString(), "True", "stale present");
        Eq(ModeDecision.HasPayloadAssembly(A("AMC.Loader")).ToString(), "False", "stale absent");
        Eq(ModeDecision.HasPayloadAssembly(A("absolutelymorecannons", "AbsolutelyMoreCannons.Extra")).ToString(), "False", "stale exact name only");
        Eq(ModeDecision.HasPayloadAssembly(A()).ToString(), "False", "stale empty");
        Eq(ModeDecision.HasPayloadAssembly(null).ToString(), "False", "stale null");

        // ReconcileFolders: folders are in the game's descending order (highest priority first).
        const string sa = "/m/Standalone";
        Folders(AmcModeKind.CE, A("/m/Common", "/m"), A("/m/Common", "/m"), "CE without Standalone");
        Folders(AmcModeKind.CE, A(sa, "/m/Common", "/m"), A("/m/Common", "/m"), "CE with Standalone");
        Folders(AmcModeKind.CE, A("/m/Common", sa, "/m", sa), A("/m/Common", "/m"), "CE with Standalone twice, order kept");
        Folders(AmcModeKind.Standalone, A("/m/Common", "/m"), A(sa, "/m/Common", "/m"), "Standalone missing");
        Folders(AmcModeKind.Standalone, A(sa, "/m/Common", "/m"), A(sa, "/m/Common", "/m"), "Standalone present once");
        Folders(AmcModeKind.Standalone, A("/m/Common", sa, "/m"), A(sa, "/m/Common", "/m"), "Standalone present once, moved first");
        Folders(AmcModeKind.Standalone, A(sa, "/m/Common", sa, "/m"), A(sa, "/m/Common", "/m"), "Standalone present twice");
        Folders(AmcModeKind.Standalone, A("/m/Common", "/m/Z", "/m"), A(sa, "/m/Common", "/m/Z", "/m"), "Standalone order of others kept");
        Folders(AmcModeKind.Standalone, A(), A(sa), "Standalone empty list");
        Folders(AmcModeKind.CE, A(), A(), "CE empty list");
        Folders(AmcModeKind.Standalone, A("/m/Standalone/", "/m"), A(sa, "/m"), "Standalone trailing separator matches");
        Folders(AmcModeKind.CE, A("/m/StandaloneX", "/m"), A("/m/StandaloneX", "/m"), "CE other folder with same prefix kept");
        Folders(AmcModeKind.Refused, A(sa, "/m"), A(sa, "/m"), "Refused leaves the list alone");

        if (failures == 0) { Console.WriteLine("ALL PASS"); return 0; }
        return 1;
    }
}
