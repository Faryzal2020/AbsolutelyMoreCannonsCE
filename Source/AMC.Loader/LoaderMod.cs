using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using Verse;

namespace AbsolutelyMoreCannons.Loader
{
    /// <summary>
    /// Constructed by the game after every mod's Assemblies/ are loaded and before any XML is read (off the main thread).
    /// Decides the mode, loads the payload from Payload/&lt;CE|Standalone&gt;/ or refuses cleanly.
    /// Nothing may throw out of the constructor.
    /// </summary>
    public class AmcLoaderMod : Mod
    {
        private const string PayloadFileName = "AbsolutelyMoreCannons.dll";
        private const string LogPrefix = "[AMC] ";

        public AmcLoaderMod(ModContentPack content) : base(content)
        {
            ModeResult result;
            string detail = null;
            string payloadPath = null;
            try
            {
                result = Run(content, out payloadPath, out detail);
            }
            catch (Exception e)
            {
                result = new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
                detail = "loader error: " + e.Message;
                payloadPath = null;
            }

            AmcMode.Set(result, payloadPath);
            SafeLog(() => Log.Message(LogPrefix + "mode=" + AmcMode.Summary));

            if (result.Mode == AmcModeKind.Refused)
                Refuse(content, result.Reason, detail);
        }

        /// <summary>Steps 1-4. Returns the decision; a refused result carries its detail in <paramref name="detail"/>.</summary>
        private static ModeResult Run(ModContentPack content, out string payloadPath, out string detail)
        {
            payloadPath = null;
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

            bool standaloneSwitch = GenCommandLine.CommandLineArgPassed(ModeDecision.StandaloneSwitch);

            // 2. Decide.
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

            // 3. Load. The assembly is only registered once GetTypes() succeeded.
            Assembly payload;
            try
            {
                payload = Assembly.LoadFrom(path);
                payload.GetTypes();
            }
            catch (Exception e)
            {
                detail = DescribeLoadFailure(e);
                return new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
            }

            List<Assembly> contentAssemblies = content.assemblies.loadedAssemblies;
            contentAssemblies.Add(payload);
            var registered = new List<Type>();
            Dictionary<Type, Mod> modClasses = null;
            try
            {
                GenTypes.ClearCache();

                // 4. Construct the payload's Mod subclasses; the game does not do this for a late-loaded assembly.
                modClasses = RunningModClasses();
                foreach (Type type in payload.GetTypes())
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
                // Roll back so a refusal leaves nothing of the payload registered.
                if (modClasses != null)
                    foreach (Type t in registered) modClasses.Remove(t);
                contentAssemblies.Remove(payload);
                try { GenTypes.ClearCache(); } catch { }
                detail = DescribeLoadFailure(e);
                return new ModeResult(AmcModeKind.Refused, RefusalReason.PayloadLoadFailed);
            }

            payloadPath = path;
            return decision;
        }

        private static Dictionary<Type, Mod> RunningModClasses()
        {
            FieldInfo field = typeof(LoadedModManager).GetField("runningModClasses", BindingFlags.NonPublic | BindingFlags.Static);
            var dict = field?.GetValue(null) as Dictionary<Type, Mod>;
            if (dict == null)
                Log.Warning(LogPrefix + "LoadedModManager.runningModClasses not found; the payload's mod settings will not be registered.");
            return dict;
        }

        /// <summary>Step 6. Exactly one Log.Error per refusal.</summary>
        private static void Refuse(ModContentPack content, RefusalReason reason, string detail)
        {
            string text = RefusalMessages.For(reason, detail);
            SafeLog(() => content.foldersToLoadDescendingOrder?.Clear());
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
                foreach (string m in messages) text += " | " + m;
            }
            return text;
        }

        private static string SafeAssemblyName(Assembly a)
        {
            try { return a?.GetName().Name; }
            catch { return null; }
        }

        private static void SafeLog(Action action)
        {
            try { action(); }
            catch { }
        }
    }
}
