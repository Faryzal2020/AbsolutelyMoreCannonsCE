using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;

namespace AmcBuildTools
{
    /// <summary>
    /// check-types: loads every type of an assembly with MetadataLoadContext and fails if a base type, interface, field
    /// type, property type or method/constructor signature type cannot be resolved against the given references, or if a
    /// type lives in the CombatExtended namespace (or below it). Proves the Standalone payload neither depends on nor
    /// impersonates Combat Extended, and that every type it names exists in the game it is built for.
    /// </summary>
    internal static class CheckTypes
    {
        internal static int Run(string payloadPath, IReadOnlyList<string> references)
        {
            var missing = Mlc.FirstMissing(new[] { payloadPath }.Concat(references));
            if (missing != null)
            {
                Console.Error.WriteLine("check-types: not found: " + missing);
                return 2;
            }

            var problems = new SortedSet<string>(StringComparer.Ordinal);
            int typeCount = 0;
            using (var mlc = Mlc.Create(payloadPath, references))
            {
                var assembly = mlc.LoadFromAssemblyPath(Path.GetFullPath(payloadPath));
                Type[] types;
                try
                {
                    types = assembly.GetTypes();
                }
                catch (ReflectionTypeLoadException e)
                {
                    types = e.Types;
                    foreach (var le in e.LoaderExceptions.Where(x => x != null))
                        problems.Add("type load: " + le.Message);
                }

                foreach (var t in types)
                {
                    if (t == null) continue;
                    typeCount++;
                    string ns = t.Namespace ?? "";
                    if (ns == "CombatExtended" || ns.StartsWith("CombatExtended.", StringComparison.Ordinal))
                        problems.Add("forbidden namespace: " + t.FullName);

                    Check(problems, t, "base type", () => t.BaseType);
                    Check(problems, t, "interfaces", () => t.GetInterfaces());
                    foreach (var f in Members(problems, t, () => t.GetFields(Mlc.AllDeclared)))
                        Check(problems, t, "field " + f.Name, () => f.FieldType);
                    foreach (var p in Members(problems, t, () => t.GetProperties(Mlc.AllDeclared)))
                        Check(problems, t, "property " + p.Name, () => p.PropertyType);
                    foreach (var m in Members(problems, t, () => t.GetMethods(Mlc.AllDeclared)))
                    {
                        Check(problems, t, "method " + m.Name + " return type", () => m.ReturnType);
                        Check(problems, t, "method " + m.Name + " parameters", () => m.GetParameters().Select(p => p.ParameterType).ToArray());
                    }
                    foreach (var c in Members(problems, t, () => t.GetConstructors(Mlc.AllDeclared)))
                        Check(problems, t, "constructor parameters", () => c.GetParameters().Select(p => p.ParameterType).ToArray());
                }
            }

            foreach (var p in problems) Console.WriteLine("FAIL " + p);
            Console.WriteLine("check-types: " + typeCount + " types; " + problems.Count + " problems.");
            return problems.Count > 0 ? 1 : 0;
        }

        private static IEnumerable<T> Members<T>(SortedSet<string> problems, Type owner, Func<T[]> get)
        {
            try
            {
                return get();
            }
            catch (Exception e)
            {
                problems.Add(owner.FullName + ": cannot list " + typeof(T).Name + "s: " + e.Message);
                return Array.Empty<T>();
            }
        }

        /// <summary>Resolves the type(s) <paramref name="get"/> returns, down to their generic arguments and element types.</summary>
        private static void Check(SortedSet<string> problems, Type owner, string what, Func<object> get)
        {
            try
            {
                switch (get())
                {
                    case Type type:
                        Touch(type);
                        break;
                    case Type[] list:
                        foreach (var type in list) Touch(type);
                        break;
                }
            }
            catch (Exception e)
            {
                problems.Add(owner.FullName + ": " + what + ": " + e.GetType().Name + ": " + e.Message);
            }
        }

        private static void Touch(Type type)
        {
            if (type == null || type.IsGenericParameter) return;
            if (type.HasElementType)
            {
                Touch(type.GetElementType());
                return;
            }

            // Reading the base type and full name makes the loader resolve the definition behind a reference.
            _ = type.FullName;
            _ = type.BaseType;
            if (type.IsGenericType)
                foreach (var arg in type.GetGenericArguments()) Touch(arg);
        }
    }
}
