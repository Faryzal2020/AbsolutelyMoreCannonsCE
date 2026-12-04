using System;
using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Loader
{
    public enum AmcModeKind { CE, Standalone, Refused }

    public enum RefusalReason { None, CeLoadedAfter, CeRequiredInThisBuild, PayloadMissing, PayloadLoadFailed, StaleAssemblyInAssembliesFolder }

    public readonly struct ModeResult
    {
        public readonly AmcModeKind Mode;
        public readonly RefusalReason Reason;

        public ModeResult(AmcModeKind mode, RefusalReason reason)
        {
            Mode = mode;
            Reason = reason;
        }
    }

    public static class ModeDecision
    {
        public const string CePackageId = "ceteam.combatextended";
        public const string CeAssemblyName = "CombatExtended";
        public const string StandaloneSwitch = "AmcStandalone";
        /// <summary>Assembly name of the payload DLL (Payload/&lt;mode&gt;/AbsolutelyMoreCannons.dll; Assemblies/ in the old layout).</summary>
        public const string PayloadAssemblyName = "AbsolutelyMoreCannons";

        public static string NormalizePackageId(string id)
        {
            if (id == null) return "";
            string s = id.ToLowerInvariant();
            if (s.EndsWith("_steam", StringComparison.Ordinal)) return s.Substring(0, s.Length - "_steam".Length);
            if (s.EndsWith("_copy", StringComparison.Ordinal)) return s.Substring(0, s.Length - "_copy".Length);
            return s;
        }

        public static int FindCeIndex(IReadOnlyList<string> packageIds, IReadOnlyList<IReadOnlyList<string>> assemblyNamesPerMod)
        {
            for (int i = 0; i < packageIds.Count; i++)
            {
                if (NormalizePackageId(packageIds[i]) == CePackageId) return i;
                if (assemblyNamesPerMod != null && i < assemblyNamesPerMod.Count && assemblyNamesPerMod[i] != null)
                {
                    foreach (string name in assemblyNamesPerMod[i])
                        if (name == CeAssemblyName) return i;
                }
            }
            return -1;
        }

        /// <summary>True when this mod's own registered assemblies already include one named <see cref="PayloadAssemblyName"/>.</summary>
        public static bool HasPayloadAssembly(IReadOnlyList<string> ownAssemblyNames)
        {
            if (ownAssemblyNames == null) return false;
            foreach (string name in ownAssemblyNames)
                if (name == PayloadAssemblyName) return true;
            return false;
        }

        public static ModeResult Decide(int selfIndex, int ceIndex, bool standaloneSwitch)
        {
            if (ceIndex >= 0)
            {
                return ceIndex < selfIndex
                    ? new ModeResult(AmcModeKind.CE, RefusalReason.None)
                    : new ModeResult(AmcModeKind.Refused, RefusalReason.CeLoadedAfter);
            }
            return standaloneSwitch
                ? new ModeResult(AmcModeKind.Standalone, RefusalReason.None)
                : new ModeResult(AmcModeKind.Refused, RefusalReason.CeRequiredInThisBuild);
        }

        /// <summary>
        /// Makes a pack's load folders (the game's <c>foldersToLoadDescendingOrder</c>: absolute paths, highest priority
        /// first) agree with the mode. CE: every occurrence of <paramref name="standaloneFolder"/> is removed (LoadFolders.xml
        /// cannot exclude it when CE was found only by assembly name). Standalone: it is present exactly once, first, as the
        /// game itself places the last folder of LoadFolders.xml. Any other mode returns the folders unchanged. The order of
        /// the other folders is kept; paths compare ordinally, ignoring trailing separators.
        /// </summary>
        public static List<string> ReconcileFolders(AmcModeKind mode, IReadOnlyList<string> folders, string standaloneFolder)
        {
            var result = new List<string>();
            if (mode == AmcModeKind.Standalone) result.Add(standaloneFolder);
            if (folders == null) return result;
            string target = TrimSeparators(standaloneFolder);
            foreach (string folder in folders)
            {
                bool isStandalone = string.Equals(TrimSeparators(folder), target, StringComparison.Ordinal);
                if (isStandalone && mode != AmcModeKind.Refused) continue;
                result.Add(folder);
            }
            return result;
        }

        private static string TrimSeparators(string path)
        {
            return path?.TrimEnd('/', '\\');
        }

        public static string Summary(ModeResult r)
        {
            switch (r.Mode)
            {
                case AmcModeKind.CE: return "CE";
                case AmcModeKind.Standalone: return "Standalone";
                default: return "Refused:" + r.Reason;
            }
        }
    }
}
