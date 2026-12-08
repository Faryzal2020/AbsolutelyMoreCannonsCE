using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;

namespace AmcBuildTools
{
    /// <summary>A MetadataLoadContext over the running runtime's framework, the given references and the payload.</summary>
    internal static class Mlc
    {
        /// <summary>
        /// Each reference is a .dll file or a folder of them. A simple name found in more than one place resolves to the
        /// first: the framework, then the references in the order given, then the payload itself.
        /// </summary>
        internal static MetadataLoadContext Create(string payloadPath, IEnumerable<string> references)
        {
            var paths = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            void Add(string dll)
            {
                var name = Path.GetFileNameWithoutExtension(dll);
                if (!paths.ContainsKey(name)) paths[name] = Path.GetFullPath(dll);
            }
            void AddDir(string dir)
            {
                foreach (var dll in Directory.GetFiles(dir, "*.dll").OrderBy(f => f, StringComparer.Ordinal)) Add(dll);
            }

            AddDir(RuntimeEnvironment.GetRuntimeDirectory());
            foreach (var r in references)
            {
                if (Directory.Exists(r)) AddDir(r);
                else Add(r);
            }
            paths[Path.GetFileNameWithoutExtension(payloadPath)] = Path.GetFullPath(payloadPath);
            return new MetadataLoadContext(new PathAssemblyResolver(paths.Values));
        }

        /// <summary>Returns the first path that does not exist, or null.</summary>
        internal static string FirstMissing(IEnumerable<string> paths)
        {
            return paths.FirstOrDefault(p => !File.Exists(p) && !Directory.Exists(p));
        }

        /// <summary>Every type of the assembly, including those whose load fails (those come back null).</summary>
        internal static Type[] AllTypes(Assembly assembly)
        {
            try { return assembly.GetTypes(); }
            catch (ReflectionTypeLoadException e) { return e.Types; }
        }

        internal const BindingFlags AllDeclared = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance
                                                  | BindingFlags.Static | BindingFlags.DeclaredOnly;
    }
}
