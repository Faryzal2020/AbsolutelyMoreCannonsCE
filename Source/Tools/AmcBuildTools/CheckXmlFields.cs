using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Xml;

namespace AmcBuildTools
{
    /// <summary>
    /// check-xml-fields: proves that every field AMC's XML sets on a Combat Extended class has somewhere to go in the
    /// Standalone kernel. For each element of AMC's defs whose name or Class attribute names a CE class, the translated
    /// kernel type must exist in the payload and every direct child element must name one of its fields (or a base's).
    /// AMC's own classes are not covered here; the game load checks them.
    /// </summary>
    internal static class CheckXmlFields
    {
        // Same rule as Standalone/XmlTranslator.cs.
        private const string CeFrom = "CombatExtended.";
        private const string CeTo = "AbsolutelyMoreCannons.Standalone.";
        private const string FxFrom = "ProjectileImpactFX.";
        private const string FxTo = "AbsolutelyMoreCannons.Standalone.ImpactFX.";

        // CE classes the XML fills without naming them: the containing field decides the type.
        // Key: child element name under a CE-typed element; value: (item element name, or null for the element itself; kernel type).
        private static readonly Dictionary<string, (string item, string type)> Implied = new Dictionary<string, (string, string)>(StringComparer.Ordinal)
        {
            ["secondaryDamage"] = ("li", CeTo + "SecondaryDamage"),
            ["shellingProps"] = (null, CeTo + "TravelingShellProperties"),
        };

        private sealed class State
        {
            public Assembly Payload;
            public string DefsDir;
            public readonly SortedDictionary<string, string> MissingTypes = new SortedDictionary<string, string>(StringComparer.Ordinal);
            public readonly SortedDictionary<string, string> MissingFields = new SortedDictionary<string, string>(StringComparer.Ordinal);
            public readonly HashSet<string> CheckedTypes = new HashSet<string>(StringComparer.Ordinal);
            public int Elements;
        }

        internal static int Run(string defsDir, string payloadPath, string refPath)
        {
            foreach (var p in new[] { defsDir, payloadPath, refPath })
            {
                if (!Directory.Exists(p) && !File.Exists(p))
                {
                    Console.Error.WriteLine("check-xml-fields: not found: " + p);
                    return 2;
                }
            }

            // Resolve against the running runtime's framework, the game's reference assemblies, then the payload.
            // A simple name may exist in more than one folder; the first one listed wins.
            var paths = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            void AddDir(string dir)
            {
                foreach (var dll in Directory.GetFiles(dir, "*.dll").OrderBy(f => f, StringComparer.Ordinal))
                {
                    var name = Path.GetFileNameWithoutExtension(dll);
                    if (!paths.ContainsKey(name)) paths[name] = dll;
                }
            }
            AddDir(RuntimeEnvironment.GetRuntimeDirectory());
            AddDir(Path.GetDirectoryName(Path.GetFullPath(refPath)));
            paths[Path.GetFileNameWithoutExtension(payloadPath)] = Path.GetFullPath(payloadPath);

            using (var mlc = new MetadataLoadContext(new PathAssemblyResolver(paths.Values)))
            {
                var state = new State { Payload = mlc.LoadFromAssemblyPath(Path.GetFullPath(payloadPath)), DefsDir = Path.GetFullPath(defsDir) };
                var files = Directory.GetFiles(defsDir, "*.xml", SearchOption.AllDirectories).OrderBy(f => f, StringComparer.Ordinal).ToList();
                foreach (var file in files)
                {
                    var doc = new XmlDocument();
                    doc.Load(file);
                    if (doc.DocumentElement != null) Walk(state, doc.DocumentElement, file);
                }

                foreach (var kv in state.MissingTypes)
                    Console.WriteLine("missing type  " + kv.Key + "  (e.g. " + kv.Value + ")");
                foreach (var kv in state.MissingFields)
                    Console.WriteLine("missing field " + kv.Key + "  (e.g. " + kv.Value + ")");

                int problems = state.MissingTypes.Count + state.MissingFields.Count;
                Console.WriteLine("check-xml-fields: " + files.Count + " files, " + state.Elements + " CE-typed elements, "
                    + state.CheckedTypes.Count + " kernel types; " + state.MissingTypes.Count + " missing types, "
                    + state.MissingFields.Count + " missing fields.");
                return problems > 0 ? 1 : 0;
            }
        }

        private static string Translate(string name)
        {
            if (name.StartsWith(CeFrom, StringComparison.Ordinal)) return CeTo + name.Substring(CeFrom.Length);
            if (name.StartsWith(FxFrom, StringComparison.Ordinal)) return FxTo + name.Substring(FxFrom.Length);
            return null;
        }

        private static void Walk(State state, XmlElement element, string file)
        {
            string kernel = Translate(element.Name) ?? Translate(element.GetAttribute("Class"));
            if (kernel != null) CheckElement(state, element, kernel, file);

            foreach (XmlNode child in element.ChildNodes)
                if (child is XmlElement e) Walk(state, e, file);
        }

        private static void CheckElement(State state, XmlElement element, string kernelName, string file)
        {
            state.Elements++;
            state.CheckedTypes.Add(kernelName);
            string where = Path.GetRelativePath(state.DefsDir, file);

            Type type = state.Payload.GetType(kernelName, false);
            if (type == null)
            {
                if (!state.MissingTypes.ContainsKey(kernelName)) state.MissingTypes[kernelName] = where;
            }
            else if (HasCustomLoader(type))
            {
                return;
            }

            foreach (XmlNode node in element.ChildNodes)
            {
                if (!(node is XmlElement child) || child.Name == "li") continue;

                if (type != null && !HasField(type, child.Name))
                {
                    string key = kernelName + "." + child.Name;
                    if (!state.MissingFields.ContainsKey(key)) state.MissingFields[key] = where;
                }

                // An element with its own Class attribute is checked by Walk under that class.
                if (Implied.TryGetValue(child.Name, out var implied))
                {
                    if (implied.item == null)
                    {
                        if (!child.HasAttribute("Class")) CheckElement(state, child, implied.type, file);
                    }
                    else
                    {
                        foreach (XmlNode itemNode in child.ChildNodes)
                            if (itemNode is XmlElement item && item.Name == implied.item && !item.HasAttribute("Class"))
                                CheckElement(state, item, implied.type, file);
                    }
                }
            }
        }

        private static bool HasCustomLoader(Type type)
        {
            for (var t = type; t != null; t = SafeBase(t))
                foreach (var m in t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
                    if (m.Name == "LoadDataFromXmlCustom") return true;
            return false;
        }

        /// <summary>The game's lookup order: exact name, then case-insensitive, then a LoadAlias attribute.</summary>
        private static bool HasField(Type type, string name)
        {
            var fields = new List<FieldInfo>();
            for (var t = type; t != null; t = SafeBase(t))
                fields.AddRange(t.GetFields(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.DeclaredOnly));

            if (fields.Any(f => f.Name == name)) return true;
            if (fields.Any(f => string.Equals(f.Name, name, StringComparison.OrdinalIgnoreCase))) return true;
            foreach (var f in fields)
                foreach (var a in f.GetCustomAttributesData())
                    if (a.AttributeType.Name == "LoadAliasAttribute" && a.ConstructorArguments.Count > 0
                        && (a.ConstructorArguments[0].Value as string) == name)
                        return true;
            return false;
        }

        private static Type SafeBase(Type t)
        {
            try { return t.BaseType; }
            catch (FileNotFoundException e)
            {
                throw new InvalidOperationException("check-xml-fields: cannot resolve the base type of " + t.FullName + ": " + e.Message, e);
            }
        }
    }
}
