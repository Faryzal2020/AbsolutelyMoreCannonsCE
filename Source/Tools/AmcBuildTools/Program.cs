using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Text;

namespace AmcBuildTools
{
    internal static class Program
    {
        // An unhandled exception would end the process with a negative code on Windows, which `if errorlevel 1` in
        // Build.bat does not see; every sub-command's crash is reported and returns 2 instead.
        private static int Main(string[] args)
        {
            try
            {
                return Run(args);
            }
            catch (Exception e)
            {
                Console.Error.WriteLine("AmcBuildTools: unhandled exception: " + e);
                return 2;
            }
        }

        private static int Run(string[] args)
        {
            if (args.Length >= 3 && args[0] == "gen-forwards")
                return GenForwards(args[1], args[2]);
            if (args.Length >= 2 && args[0] == "check-refs")
                return CheckRefs(args);
            if (args.Length == 4 && args[0] == "check-xml-fields")
                return CheckXmlFields.Run(args[1], args[2], args[3]);
            if (args.Length >= 2 && args[0] == "check-types")
                return CheckTypes.Run(args[1], args.Skip(2).ToList());
            if (args.Length >= 2 && args[0] == "check-patches")
                return CheckPatches.Run(args[1], args.Skip(2).ToList());
            if (args.Length == 3 && args[0] == "check-textures")
                return CheckTextures.Run(args[1], args[2]);

            Console.Error.WriteLine("Usage:");
            Console.Error.WriteLine("  gen-forwards <UnityStubs.dll> <out.cs>");
            Console.Error.WriteLine("  check-refs <assembly.dll> --forbid <AssemblyName> [--forbid <AssemblyName> ...]");
            Console.Error.WriteLine("  check-xml-fields <defsDir> <payload.dll> <Assembly-CSharp reference dll>");
            Console.Error.WriteLine("  check-types <assembly.dll> <reference dll or folder> [...]");
            Console.Error.WriteLine("  check-patches <assembly.dll> <reference dll or folder> [...]");
            Console.Error.WriteLine("  check-textures <modRoot> <coreDefsDir>");
            return 2;
        }

        private static bool IsUnityNamespace(string ns)
        {
            return ns == "UnityEngine" || ns.StartsWith("UnityEngine.", StringComparison.Ordinal)
                || ns.StartsWith("Unity.", StringComparison.Ordinal);
        }

        private static int GenForwards(string dllPath, string outPath)
        {
            var names = new List<string>();
            using (var stream = File.OpenRead(dllPath))
            using (var pe = new PEReader(stream))
            {
                var md = pe.GetMetadataReader();
                foreach (var handle in md.TypeDefinitions)
                {
                    var def = md.GetTypeDefinition(handle);
                    if (!def.GetDeclaringType().IsNil) continue; // nested types follow their parent
                    if ((def.Attributes & TypeAttributes.VisibilityMask) != TypeAttributes.Public) continue;

                    string ns = md.GetString(def.Namespace);
                    if (!IsUnityNamespace(ns)) continue;

                    string name = md.GetString(def.Name);
                    int tick = name.IndexOf('`');
                    if (tick >= 0)
                    {
                        int arity = int.Parse(name.Substring(tick + 1));
                        name = name.Substring(0, tick) + "<" + new string(',', arity - 1) + ">";
                    }
                    names.Add(ns + "." + name);
                }
            }

            names.Sort(StringComparer.Ordinal);
            var sb = new StringBuilder();
            sb.Append("using System.Runtime.CompilerServices;\n\n");
            foreach (var n in names)
                sb.Append("[assembly: TypeForwardedTo(typeof(").Append(n).Append("))]\n");
            File.WriteAllText(outPath, sb.ToString(), new UTF8Encoding(false));
            Console.WriteLine(names.Count);
            return 0;
        }

        private static int CheckRefs(string[] args)
        {
            string path = args[1];
            var forbidden = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 2; i < args.Length; i++)
            {
                if (args[i] == "--forbid" && i + 1 < args.Length) forbidden.Add(args[++i]);
                else { Console.Error.WriteLine("Unexpected argument: " + args[i]); return 2; }
            }

            var refs = new List<string>();
            using (var stream = File.OpenRead(path))
            using (var pe = new PEReader(stream))
            {
                var md = pe.GetMetadataReader();
                foreach (var h in md.AssemblyReferences)
                    refs.Add(md.GetString(md.GetAssemblyReference(h).Name));
            }

            foreach (var r in refs) Console.WriteLine(r);
            int bad = 0;
            foreach (var r in refs)
            {
                if (forbidden.Contains(r))
                {
                    Console.WriteLine("FORBIDDEN: " + r);
                    bad++;
                }
            }
            return bad > 0 ? 1 : 0;
        }
    }
}
