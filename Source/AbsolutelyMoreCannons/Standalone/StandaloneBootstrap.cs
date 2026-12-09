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
    /// It also hooks <see cref="AmmoSetup"/> and <see cref="WarmupSetup"/>: a Harmony postfix on <c>StaticConstructorOnStartupUtility.CallAll</c>.
    /// Every play data load (<c>PlayDataLoader.DoPlayLoad</c>, at startup and on an in-process reload such as a language
    /// change) queues that call with <c>LongEventHandler.ExecuteWhenFinished</c>, so it runs on the main thread after
    /// every def is loaded, cross-referenced and resolved and after the language data is injected, before the player can
    /// open a bench. Class constructors themselves run once per process; the method that runs them is called on every
    /// load, which is why the passes hang on it and not on a class constructor.
    ///
    /// It also points the combat model's constants (<see cref="Combat.CombatTuning.Current"/>) at the
    /// <c>AMC_CombatTuning</c> def (<see cref="Combat.CombatTuningDef.Lookup"/>, looked up on each read, so a play data
    /// reload's new def is the one read).
    ///
    /// No settings category: AMC's settings stay on the shared mod class.
    /// </summary>
    public class StandaloneBootstrap : Mod
    {
        public const string HarmonyId = "AbsolutelyMoreCannons.Standalone.XmlTranslator";
        public const string AmmoSetupHarmonyId = "AbsolutelyMoreCannons.Standalone.AmmoSetup";
        private const string LogPrefix = "[AMC] Standalone: ";

        private static readonly object gate = new object();
        private static bool patched;

        // The pack this class was constructed with. A play data reload builds new ModContentPacks without constructing mod
        // classes again, so the prefix looks the current pack up by this pack's packageId (as the loader does).
        private static ModContentPack ownPack;

        public StandaloneBootstrap(ModContentPack content) : base(content)
        {
            Combat.CombatTuning.Source = Combat.CombatTuningDef.Lookup;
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
                    HookAmmoSetup();
                }
            }
            catch (Exception e)
            {
                Log.Error(LogPrefix + "could not hook the XML translator: " + e);
            }
        }

        // Never throws: a failure here is logged as the ammo setup's, not the translator's.
        private static void HookAmmoSetup()
        {
            try
            {
                MethodInfo target = AccessTools.Method(typeof(StaticConstructorOnStartupUtility), nameof(StaticConstructorOnStartupUtility.CallAll));
                if (target == null)
                {
                    Log.Error(LogPrefix + "StaticConstructorOnStartupUtility.CallAll not found; AMC's ammo cannot be crafted or traded.");
                    return;
                }
                new Harmony(AmmoSetupHarmonyId).Patch(target, postfix: new HarmonyMethod(typeof(StandaloneBootstrap), nameof(Postfix_CallAll)));
            }
            catch (Exception e)
            {
                Log.Error(LogPrefix + "could not hook the ammo setup; AMC's ammo cannot be crafted or traded: " + e);
            }
        }

        // Never throws (AmmoSetup.Run and WarmupSetup.Run catch everything). The game calls CallAll on the main thread;
        // should anything call it from another thread, the passes wait for the main thread.
        private static void Postfix_CallAll()
        {
            if (UnityData.IsInMainThread) RunSetup();
            else LongEventHandler.ExecuteWhenFinished(RunSetup);
        }

        // The def passes of every play data load: the ammo setup, then the turrets' warm-up.
        private static void RunSetup()
        {
            Combat.CombatTuningDef.ResetCache();
            CompAmmoCapacitor.ClearStaticCaches();
            AmmoSetup.Run(CurrentOwnPack());
            WarmupSetup.Run();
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
                Combat.CombatTuningDef.ResetCache();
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
