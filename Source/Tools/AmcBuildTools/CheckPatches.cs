using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Reflection;

namespace AmcBuildTools
{
    /// <summary>
    /// check-patches: for every class of an assembly that carries class-level [HarmonyPatch] attributes (the classes
    /// Harmony's PatchAll processes), finds the original method the way Harmony does (declared on the named type only;
    /// more than one match is an error, as in Harmony) and checks that every parameter of the class's Prefix, Postfix and
    /// Finalizer binds to something on that original (an argument by name or __n index, an injected __ value, or a ___field).
    /// PatchAll stops at the first class that fails, so one bad target silently drops every later attribute patch.
    /// </summary>
    internal static class CheckPatches
    {
        private const string HarmonyPatchAttribute = "HarmonyLib.HarmonyPatch";

        private static readonly HashSet<string> Injected = new HashSet<string>(StringComparer.Ordinal)
        {
            "__instance", "__result", "__resultRef", "__state", "__args", "__originalMethod", "__runOriginal", "__exception",
        };

        private static readonly Dictionary<string, string> PatchAttributes = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["HarmonyLib.HarmonyPrefix"] = "Prefix",
            ["HarmonyLib.HarmonyPostfix"] = "Postfix",
            ["HarmonyLib.HarmonyFinalizer"] = "Finalizer",
            ["HarmonyLib.HarmonyTranspiler"] = "Transpiler",
        };

        internal static int Run(string payloadPath, IReadOnlyList<string> references)
        {
            var missing = Mlc.FirstMissing(new[] { payloadPath }.Concat(references));
            if (missing != null)
            {
                Console.Error.WriteLine("check-patches: not found: " + missing);
                return 2;
            }

            int classes = 0;
            var problems = new List<string>();
            using (var mlc = Mlc.Create(payloadPath, references))
            {
                var assembly = mlc.LoadFromAssemblyPath(Path.GetFullPath(payloadPath));
                foreach (var t in Mlc.AllTypes(assembly).Where(x => x != null).OrderBy(x => x.FullName, StringComparer.Ordinal))
                {
                    var attributes = t.GetCustomAttributesData().Where(a => a.AttributeType.FullName == HarmonyPatchAttribute).ToList();
                    if (attributes.Count == 0) continue;
                    classes++;
                    string error = CheckClass(t, attributes, out string target);
                    if (error == null)
                    {
                        Console.WriteLine("ok   " + t.FullName + " -> " + target);
                    }
                    else
                    {
                        Console.WriteLine("FAIL " + t.FullName + " -> " + error);
                        problems.Add(t.FullName);
                    }
                }
            }

            Console.WriteLine("check-patches: " + classes + " attribute patch classes; " + problems.Count + " failing.");
            return problems.Count > 0 ? 1 : 0;
        }

        private static string CheckClass(Type patchClass, List<CustomAttributeData> attributes, out string target)
        {
            target = null;
            Type declaringType = null;
            string methodName = null;
            int methodType = 0;
            Type[] argumentTypes = null;
            int[] argumentVariations = null;

            // Harmony merges the class's attributes; later values fill what earlier ones left out.
            foreach (var a in attributes)
            {
                foreach (var arg in a.ConstructorArguments)
                {
                    if (arg.Value is Type type) declaringType = type;
                    else if (arg.Value is string s) methodName = s;
                    else if (arg.ArgumentType.FullName == "HarmonyLib.MethodType") methodType = Convert.ToInt32(arg.Value);
                    else if (arg.Value is ReadOnlyCollection<CustomAttributeTypedArgument> list && arg.ArgumentType.GetElementType()?.FullName == "System.Type")
                        argumentTypes = list.Select(x => (Type)x.Value).ToArray();
                    else if (arg.Value is ReadOnlyCollection<CustomAttributeTypedArgument> variations && arg.ArgumentType.GetElementType()?.FullName == "HarmonyLib.ArgumentType")
                        argumentVariations = variations.Select(x => Convert.ToInt32(x.Value)).ToArray();
                    else return "unsupported [HarmonyPatch] argument of type " + arg.ArgumentType.FullName;
                }
            }

            // Harmony's ArgumentType: Normal 0, Ref 1, Out 2, Pointer 3.
            if (argumentTypes != null && argumentVariations != null)
            {
                if (argumentVariations.Length != argumentTypes.Length) return "[HarmonyPatch] argument types and variations differ in length";
                for (int i = 0; i < argumentTypes.Length; i++)
                {
                    if (argumentVariations[i] == 1 || argumentVariations[i] == 2) argumentTypes[i] = argumentTypes[i].MakeByRefType();
                    else if (argumentVariations[i] == 3) argumentTypes[i] = argumentTypes[i].MakePointerType();
                }
            }

            if (declaringType == null) return "no target type in [HarmonyPatch] (TargetMethod classes are not checked)";

            MethodBase original;
            try
            {
                original = Resolve(declaringType, methodName, methodType, argumentTypes);
            }
            catch (AmbiguousMatchException)
            {
                return declaringType.FullName + "::" + methodName + " is ambiguous (Harmony throws)";
            }
            catch (Exception e)
            {
                return declaringType.FullName + "::" + methodName + ": " + e.GetType().Name + ": " + e.Message;
            }

            if (original == null)
                return "no method " + declaringType.FullName + "::" + methodName + (methodType == 1 ? " (getter)" : methodType == 2 ? " (setter)" : "") + " declared on that type";

            target = original.DeclaringType.FullName + "::" + original.Name + "(" + string.Join(", ",
                original.GetParameters().Select(p => p.ParameterType.Name + " " + p.Name)) + ")";

            foreach (var m in patchClass.GetMethods(Mlc.AllDeclared))
            {
                string role = RoleOf(m);
                if (role == null || role == "Transpiler") continue;
                foreach (var p in m.GetParameters())
                {
                    string why = Binds(p.Name, original);
                    if (why != null) return role + " parameter '" + p.Name + "' " + why + " on " + target;
                }
            }

            return null;
        }

        private static MethodBase Resolve(Type type, string name, int methodType, Type[] args)
        {
            switch (methodType)
            {
                case 0:
                    if (string.IsNullOrEmpty(name)) return null;
                    return args == null ? type.GetMethod(name, Mlc.AllDeclared) : type.GetMethod(name, Mlc.AllDeclared, null, args, null);
                case 1:
                    return type.GetProperty(name, Mlc.AllDeclared)?.GetGetMethod(true);
                case 2:
                    return type.GetProperty(name, Mlc.AllDeclared)?.GetSetMethod(true);
                default:
                    throw new NotSupportedException("MethodType " + methodType + " is not checked");
            }
        }

        private static string RoleOf(MethodInfo m)
        {
            if (!m.IsStatic) return null;
            foreach (var a in m.GetCustomAttributesData())
                if (PatchAttributes.TryGetValue(a.AttributeType.FullName ?? "", out var role)) return role;
            return m.Name == "Prefix" || m.Name == "Postfix" || m.Name == "Finalizer" || m.Name == "Transpiler" ? m.Name : null;
        }

        /// <summary>Null when the patch parameter binds; otherwise why not.</summary>
        private static string Binds(string name, MethodBase original)
        {
            if (Injected.Contains(name))
                return name == "__instance" && original.IsStatic ? "asks for __instance of a static method" : null;

            if (name.StartsWith("___", StringComparison.Ordinal))
            {
                string field = name.Substring(3);
                for (var t = original.DeclaringType; t != null; t = t.BaseType)
                    if (t.GetField(field, Mlc.AllDeclared) != null) return null;
                return "names no field '" + field + "'";
            }

            var parameters = original.GetParameters();
            if (name.StartsWith("__", StringComparison.Ordinal) && int.TryParse(name.Substring(2), out int index))
                return index >= 0 && index < parameters.Length ? null : "indexes past the " + parameters.Length + " arguments";

            return parameters.Any(p => p.Name == name) ? null : "matches no argument";
        }
    }
}
