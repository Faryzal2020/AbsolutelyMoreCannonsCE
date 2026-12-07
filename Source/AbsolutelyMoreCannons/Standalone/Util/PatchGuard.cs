using System;
using System.Linq;
using System.Reflection;
using HarmonyLib;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The <c>Prepare</c> guard of the kernel's attribute patch classes (the fix wave's M2). Every such class is applied by
    /// the one shared <c>PatchAll</c>, where an exception stops every patch class not yet applied; and a patch binds more
    /// than its target's name: its parameters by name and type (<c>hitThing</c>, <c>explosion</c>, <c>t</c>, ...) and
    /// private fields (<c>___equipmentQuality</c>). A guard checks all of that against the running game (build time
    /// checks the same against the reference assemblies: <c>check-patches</c>) and returns false, so that Harmony skips
    /// the class and goes on, when something is missing or changed (one keyed warning naming the patch and what it lacks)
    /// or when the check itself throws (one keyed error naming the patch).
    /// </summary>
    internal static class PatchGuard
    {
        /// <summary>
        /// True when <paramref name="missing"/> finds nothing missing (returns null); otherwise false, with one keyed
        /// warning (what is missing) or error (the check threw) naming <paramref name="patch"/> and what the player loses
        /// (<paramref name="effect"/>).
        /// </summary>
        public static bool Check(string patch, string effect, Func<string> missing)
        {
            string what;
            try
            {
                what = missing();
            }
            catch (Exception ex)
            {
                Log.ErrorOnce($"[AMC] Standalone: patch {patch} not applied, its check threw {ex.GetType().Name}: {ex.Message}; {effect}.", Key(patch));
                return false;
            }

            if (what == null)
            {
                return true;
            }

            Log.WarningOnce($"[AMC] Standalone: patch {patch} not applied ({what}); {effect}.", Key(patch));
            return false;
        }

        private static int Key(string patch) => ("AMC.PatchGuard." + patch).GetHashCode();

        /// <summary>
        /// Null when <paramref name="type"/> declares exactly one method <paramref name="name"/> (the one Harmony's
        /// attribute lookup finds; it is <paramref name="method"/>), else what is wrong (none, or an overload added).
        /// </summary>
        public static string One(Type type, string name, out MethodInfo method)
        {
            var found = AccessTools.GetDeclaredMethods(type).Where(m => m.Name == name).ToList();
            method = found.Count == 1 ? found[0] : null;
            if (found.Count == 0) return $"{type.Name}.{name} not found";
            return found.Count > 1 ? $"{type.Name}.{name} has {found.Count} overloads" : null;
        }

        /// <summary>
        /// Null when <paramref name="method"/> has a parameter <paramref name="name"/> of type <paramref name="type"/> (a
        /// ref or out one of that type too), else what is wrong.
        /// </summary>
        public static string Param(MethodInfo method, string name, Type type)
        {
            ParameterInfo p = method?.GetParameters().FirstOrDefault(x => x.Name == name);
            if (p == null) return $"{method?.DeclaringType?.Name}.{method?.Name} has no parameter '{name}'";
            Type t = p.ParameterType.IsByRef ? p.ParameterType.GetElementType() : p.ParameterType;
            return t == type ? null : $"{method.DeclaringType?.Name}.{method.Name}'s parameter '{name}' is a {t?.Name}, not a {type.Name}";
        }

        /// <summary>Null when <paramref name="method"/> returns <paramref name="type"/>, else what is wrong.</summary>
        public static string Returns(MethodInfo method, Type type)
        {
            return method?.ReturnType == type ? null : $"{method?.DeclaringType?.Name}.{method?.Name} returns {method?.ReturnType?.Name}, not {type.Name}";
        }

        /// <summary>
        /// Null when <paramref name="type"/> or a base type has a field <paramref name="name"/> of type
        /// <paramref name="fieldType"/> (as Harmony binds a <c>___</c> parameter), else what is wrong.
        /// </summary>
        public static string Field(Type type, string name, Type fieldType)
        {
            FieldInfo f = AccessTools.Field(type, name);
            if (f == null) return $"{type.Name} has no field '{name}'";
            return f.FieldType == fieldType ? null : $"{type.Name}.{name} is a {f.FieldType.Name}, not a {fieldType.Name}";
        }
    }
}
