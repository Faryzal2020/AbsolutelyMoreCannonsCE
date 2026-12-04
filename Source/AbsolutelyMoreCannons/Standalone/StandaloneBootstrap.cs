using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using HarmonyLib;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Standalone payload only. Constructed by the AMC loader (like every Mod subclass of the payload) before the game reads
    /// any XML. Hooks <see cref="XmlTranslator"/> into the game: a Harmony prefix on
    /// <c>LoadedModManager.CombineIntoUnifiedXML</c> rewrites the Combat Extended class names in this mod's own XML
    /// documents before the game copies them into the unified document.
    ///
    /// Why that hook point: at the prefix every def file has been read into its own <see cref="LoadableXmlAsset.xmlDoc"/>
    /// and nothing else holds a node of those documents yet. The XML inheritance registry was cleared at the start of
    /// <c>LoadAllActiveMods</c> and is filled later from the unified document; the asset lookup table passed in is new and
    /// empty and is filled by this very method with the imported copies. So the translator may replace element nodes.
    /// The same holds on an in-process play data reload, which runs <c>LoadAllActiveMods</c> again with documents freshly
    /// read from disk.
    ///
    /// No settings category: AMC's settings stay on the shared mod class.
    /// </summary>
    public class StandaloneBootstrap : Mod
    {
        public const string HarmonyId = "AbsolutelyMoreCannons.Standalone.XmlTranslator";
        private const string LogPrefix = "[AMC] Standalone: ";

        private static readonly object gate = new object();
        private static bool patched;

        // The pack this class was constructed with. A play data reload builds new ModContentPacks without constructing mod
        // classes again, so the prefix looks the current pack up by this pack's packageId (as the loader does).
        private static ModContentPack ownPack;

        public StandaloneBootstrap(ModContentPack content) : base(content)
        {
            try
            {
                lock (gate)
                {
                    ownPack = content;
                    if (patched) return;
                    MethodInfo target = AccessTools.Method(typeof(LoadedModManager), nameof(LoadedModManager.CombineIntoUnifiedXML));
                    if (target == null)
                    {
                        Log.Error(LogPrefix + "LoadedModManager.CombineIntoUnifiedXML not found; AMC's XML will not be translated.");
                        return;
                    }
                    new Harmony(HarmonyId).Patch(target, prefix: new HarmonyMethod(typeof(StandaloneBootstrap), nameof(Prefix_CombineIntoUnifiedXML)));
                    patched = true;
                }
            }
            catch (Exception e)
            {
                Log.Error(LogPrefix + "could not hook the XML translator: " + e);
            }
        }

        /// <summary>The pack whose XML is translated: the running pack with the constructed pack's packageId.</summary>
        private static ModContentPack CurrentOwnPack()
        {
            ModContentPack constructed = ownPack;
            if (constructed == null) return null;
            List<ModContentPack> running = LoadedModManager.RunningModsListForReading;
            if (running != null)
            {
                if (running.Contains(constructed)) return constructed;
                ModContentPack current = running.FirstOrDefault(m =>
                    m != null && string.Equals(m.PackageId, constructed.PackageId, StringComparison.OrdinalIgnoreCase));
                if (current != null) return current;
            }
            return constructed;
        }

        // Never throws: the game's own XML loading must go on whatever happens here.
        private static void Prefix_CombineIntoUnifiedXML(List<LoadableXmlAsset> xmls)
        {
            try
            {
                ModContentPack own = CurrentOwnPack();
                if (xmls == null || own == null) return;
                bool reported = false;
                (int files, int names) = XmlTranslator.TranslateOwned(
                    xmls.Where(x => x != null).Select(x => (x.mod, x.xmlDoc, x.name)),
                    own,
                    (file, e) =>
                    {
                        if (reported) return;
                        reported = true;
                        Log.Error(LogPrefix + "could not translate " + file + ": " + e);
                    });
                Log.Message(LogPrefix + "translated " + names + " names in " + files + " files");
            }
            catch (Exception e)
            {
                try { Log.Error(LogPrefix + "XML translation failed: " + e); } catch { }
            }
        }
    }
}
