using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using UnityStubs;
using Verse;

namespace AbsolutelyMoreCannons.Loader
{
    /// <summary>
    /// Constructed by the game after every mod's Assemblies/ are loaded and before any XML is read (off the main thread).
    /// Decides the mode once, loads the payload from Payload/&lt;CE|Standalone&gt;/ or refuses cleanly, and applies that
    /// decision to this mod's ModContentPack.
    ///
    /// The game can reload play data in-process (a language change from the main menu or Options queues
    /// PlayDataLoader.ClearAllPlayData + LoadAllPlayData). That pass builds new ModContentPacks (fresh load folders, only
    /// Assemblies/*.dll registered) but does not construct this class again, so the decision is re-applied to the new
    /// pack from UnityStubs.ModLoadingHooks.AfterAssembliesLoaded, which LoadedModManager.LoadAllActiveMods invokes on
    /// every pass after the assemblies are loaded and before mod classes are created.
    ///
    /// Nothing may throw out of the constructor or the hook handler. Exactly one Log.Error per refusal, none otherwise.
    /// </summary>
    public class AmcLoaderMod : Mod
    {
        private const string PayloadFileName = ModeDecision.PayloadAssemblyName + ".dll";
        private const string LogPrefix = "[AMC] ";
        private const string StandaloneFolderName = "Standalone";

        // Decided once, on the first pass; read by the hook handler on later passes.
        private static string packageId;
        private static Assembly payload;
        private static Assembly staleAssembly;
        private static bool hookSubscribed;

        public AmcLoaderMod(ModContentPack content) : base(content)
        {
            try
            {
                Initialize(content);
            }
            catch (Exception e)
            {
                // Safety net only: Initialize guards each of its steps.
                SafeLog(() => Log.Warning(LogPrefix + "loader failed unexpectedly: " + e));
            }
        }

        private void Initialize(ModContentPack content)
        {
            packageId = content?.PackageId;

            ModeResult result;
            string detail = null;
            try
            {
                result = Run(content, out detail);
            }
            catch (Exception e)
            {
                result = new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
                detail = "loader error: " + e.Message;
                payload = null;
            }

            if (result.Mode == AmcModeKind.Refused) AmcMode.Set(result, null);
            SafeLog(() => Log.Message(LogPrefix + "mode=" + AmcMode.Summary));

            // Load folders agree with the mode (Refused: cleared; CE: no Standalone; Standalone: Standalone first).
            SafeLog(() => ApplyToPack(content));

            if (result.Mode == AmcModeKind.Refused)
            {
                if (staleAssembly != null) SafeLog(() => QuarantineStaleModClasses(staleAssembly));
                Refuse(result.Reason, detail);
            }

            SafeLog(SubscribeHook);
        }

        /// <summary>Decide, then load and register the payload. Sets <see cref="AmcMode"/> before any payload mod class is constructed.</summary>
        private ModeResult Run(ModContentPack content, out string detail)
        {
            detail = null;

            // 1. Inputs.
            List<ModContentPack> mods = LoadedModManager.RunningModsListForReading;
            var packageIds = new List<string>(mods.Count);
            var assemblyNames = new List<IReadOnlyList<string>>(mods.Count);
            int selfIndex = -1;
            for (int i = 0; i < mods.Count; i++)
            {
                ModContentPack pack = mods[i];
                packageIds.Add(pack?.PackageId);
                var names = new List<string>();
                List<Assembly> loaded = pack?.assemblies?.loadedAssemblies;
                if (loaded != null)
                {
                    foreach (Assembly a in loaded)
                    {
                        string name = SafeAssemblyName(a);
                        if (name != null) names.Add(name);
                    }
                }
                assemblyNames.Add(names);
                if (selfIndex < 0 && ReferenceEquals(pack, content)) selfIndex = i;
            }
            if (selfIndex < 0) selfIndex = packageIds.IndexOf(content.PackageId);

            // 2. An old Assemblies/AbsolutelyMoreCannons.dll (old layout) was already registered by the game: a second
            //    assembly with that name cannot be loaded, and the old one must not run.
            List<Assembly> own = content.assemblies.loadedAssemblies;
            if (ModeDecision.HasPayloadAssembly(own.Select(SafeAssemblyName).ToList()))
            {
                staleAssembly = own.FirstOrDefault(a => SafeAssemblyName(a) == ModeDecision.PayloadAssemblyName);
                detail = SafeLocation(staleAssembly) ?? Path.Combine(content.RootDir, "Assemblies", PayloadFileName);
                return new ModeResult(AmcModeKind.Refused, RefusalReason.StaleAssemblyInAssembliesFolder);
            }

            bool standaloneSwitch = GenCommandLine.CommandLineArgPassed(ModeDecision.StandaloneSwitch);

            // 3. Decide.
            int ceIndex = ModeDecision.FindCeIndex(packageIds, assemblyNames);
            ModeResult decision = ModeDecision.Decide(selfIndex, ceIndex, standaloneSwitch);
            if (decision.Mode == AmcModeKind.Refused) return decision;

            string folder = decision.Mode == AmcModeKind.CE ? "CE" : "Standalone";
            string path = Path.Combine(content.RootDir, "Payload", folder, PayloadFileName);
            if (!File.Exists(path))
            {
                detail = path;
                return new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadMissing);
            }

            // 4. Load. The assembly is only registered once GetTypes() succeeded.
            Assembly loadedPayload;
            Type[] types;
            try
            {
                loadedPayload = Assembly.LoadFrom(path);
                types = loadedPayload.GetTypes();
            }
            catch (Exception e)
            {
                detail = DescribeLoadFailure(e);
                return new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
            }

            // The payload may read the mode from its own mod constructor.
            AmcMode.Set(decision, path);

            own.Add(loadedPayload);
            var registered = new List<Type>();
            Dictionary<Type, Mod> modClasses = null;
            try
            {
                GenTypes.ClearCache();

                // 5. Construct the payload's Mod subclasses; the game does not do this for a late-loaded assembly.
                modClasses = RunningModClasses();
                foreach (Type type in types)
                {
                    if (type.IsAbstract || !typeof(Mod).IsAssignableFrom(type)) continue;
                    if (modClasses != null && modClasses.ContainsKey(type)) continue;
                    var mod = (Mod)Activator.CreateInstance(type, content);
                    if (modClasses != null)
                    {
                        modClasses[type] = mod;
                        registered.Add(type);
                    }
                }
            }
            catch (Exception e)
            {
                // Unregister the payload so the game neither resolves its types nor runs its static constructors.
                // Side effects of a payload mod constructor that already ran (e.g. Harmony patches it applied) are not undone.
                if (modClasses != null)
                    foreach (Type t in registered) modClasses.Remove(t);
                own.Remove(loadedPayload);
                try { GenTypes.ClearCache(); } catch { }
                detail = DescribeLoadFailure(e);
                return new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
            }

            payload = loadedPayload;
            return decision;
        }

        /// <summary>Applies the decision to a pack: the first pass's own pack, or the new pack of a later load pass.</summary>
        private static void ApplyToPack(ModContentPack pack)
        {
            if (pack == null) return;
            List<Assembly> loaded = pack.assemblies?.loadedAssemblies;
            if (AmcMode.Current != AmcModeKind.Refused)
            {
                if (payload != null && loaded != null && !loaded.Contains(payload))
                {
                    loaded.Add(payload);
                    GenTypes.ClearCache();
                }
                ReconcileFolders(pack);
                return;
            }

            pack.foldersToLoadDescendingOrder?.Clear();
            if (loaded != null && loaded.RemoveAll(a => SafeAssemblyName(a) == ModeDecision.PayloadAssemblyName) > 0)
                GenTypes.ClearCache();
        }

        /// <summary>
        /// The Standalone folder is loaded exactly when the mode is Standalone. LoadFolders.xml already says so for the usual
        /// case (IfModNotActive CE); this also covers CE detected only by its assembly (a CE build under another packageId).
        /// </summary>
        private static void ReconcileFolders(ModContentPack pack)
        {
            List<string> folders = pack.foldersToLoadDescendingOrder;
            if (folders == null) return;
            List<string> wanted = ModeDecision.ReconcileFolders(AmcMode.Current, folders, Path.Combine(pack.RootDir, StandaloneFolderName));
            if (wanted.SequenceEqual(folders)) return;
            folders.Clear();
            folders.AddRange(wanted);
        }

        private static void SubscribeHook()
        {
            if (hookSubscribed) return;
            ModLoadingHooks.AfterAssembliesLoaded += OnAfterAssembliesLoaded;
            hookSubscribed = true;
        }

        /// <summary>Later load passes (play data reload, def hot reload). No log errors, no dialog: the refusal was reported once.</summary>
        private static void OnAfterAssembliesLoaded(IReadOnlyList<Assembly> assemblies)
        {
            try
            {
                ModContentPack pack = LoadedModManager.RunningModsListForReading
                    .FirstOrDefault(m => m != null && string.Equals(m.PackageId, packageId, StringComparison.OrdinalIgnoreCase));
                ApplyToPack(pack);
            }
            catch (Exception e)
            {
                SafeLog(() => Log.Warning(LogPrefix + "could not re-apply the load decision after a reload: " + e.Message));
            }
        }

        /// <summary>
        /// The game constructs mod classes in one pass over all Mod subclasses, in no fixed order, so the stale assembly's
        /// mod class may be constructed before or after this one. Before: drop it. After: occupy its slot so the game skips
        /// it. Both are removed once loading has finished.
        /// </summary>
        private void QuarantineStaleModClasses(Assembly stale)
        {
            Dictionary<Type, Mod> modClasses = RunningModClasses();
            if (modClasses == null) return;
            foreach (Type type in SafeTypes(stale))
            {
                if (type == null || type.IsAbstract || !typeof(Mod).IsAssignableFrom(type)) continue;
                modClasses[type] = this;
            }
            LongEventHandler.ExecuteWhenFinished(() => SafeLog(() =>
            {
                Dictionary<Type, Mod> current = RunningModClasses();
                if (current == null) return;
                foreach (Type type in current.Keys.Where(t => t.Assembly == stale).ToList()) current.Remove(type);
            }));
        }

        private static Dictionary<Type, Mod> RunningModClasses()
        {
            FieldInfo field = typeof(LoadedModManager).GetField("runningModClasses", BindingFlags.NonPublic | BindingFlags.Static);
            var dict = field?.GetValue(null) as Dictionary<Type, Mod>;
            if (dict == null)
                Log.Warning(LogPrefix + "LoadedModManager.runningModClasses not found; the payload's mod settings will not be registered.");
            return dict;
        }

        /// <summary>Exactly one Log.Error per refusal, and the dialog once. Load folders were cleared by <see cref="ApplyToPack"/>.</summary>
        private static void Refuse(RefusalReason reason, string detail)
        {
            string text = RefusalMessages.For(reason, detail);
            SafeLog(() => Log.Error(LogPrefix + text));
            SafeLog(() => LongEventHandler.QueueLongEvent(() =>
            {
                try
                {
                    Find.WindowStack.Add(new Dialog_MessageBox(text));
                }
                catch (Exception e)
                {
                    Log.Warning(LogPrefix + "could not show the refusal dialog: " + e.Message);
                }
            }, null, false, null));
        }

        private static string DescribeLoadFailure(Exception e)
        {
            if (e is TargetInvocationException tie && tie.InnerException != null) e = tie.InnerException;
            string text = e.Message;
            if (e is ReflectionTypeLoadException rtle && rtle.LoaderExceptions != null)
            {
                IEnumerable<string> messages = rtle.LoaderExceptions
                    .Where(x => x != null)
                    .Select(x => x.Message)
                    .Distinct();
                // .NET already lists the loader exceptions in the message; add only the ones it does not contain.
                foreach (string m in messages)
                    if (!text.Contains(m)) text += " | " + m;
            }
            return text;
        }

        private static IEnumerable<Type> SafeTypes(Assembly a)
        {
            if (a == null) return Enumerable.Empty<Type>();
            try { return a.GetTypes(); }
            catch (ReflectionTypeLoadException e) { return e.Types ?? Enumerable.Empty<Type>(); }
            catch { return Enumerable.Empty<Type>(); }
        }

        private static string SafeAssemblyName(Assembly a)
        {
            try { return a?.GetName().Name; }
            catch { return null; }
        }

        private static string SafeLocation(Assembly a)
        {
            try { return string.IsNullOrEmpty(a?.Location) ? null : a.Location; }
            catch { return null; }
        }

        private static void SafeLog(Action action)
        {
            try { action(); }
            catch { }
        }
    }
}
