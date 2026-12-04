using System.Collections.Concurrent;
using HarmonyLib;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// The one place in shared code that knows which combat backend this payload was built against: Combat Extended
    /// (CE payload) or AMC's own classes (Standalone payload). Shared code names backend types by their simple name
    /// through this class instead of writing the backend's namespace into strings.
    /// This is the only file in Shared/ allowed to use conditional compilation or to name the CE namespace.
    /// </summary>
    public static class Backend
    {
#if AMC_BACKEND_CE
        /// <summary>True in the CE payload.</summary>
        public const bool IsCE = true;

        /// <summary>Namespace of the backend's types.</summary>
        public const string Namespace = "CombatExtended";
#elif AMC_BACKEND_STANDALONE
        /// <summary>False in the Standalone payload.</summary>
        public const bool IsCE = false;

        /// <summary>Namespace of the backend's types.</summary>
        public const string Namespace = "AbsolutelyMoreCannons.Standalone";
#else
#error Define AMC_BACKEND_CE or AMC_BACKEND_STANDALONE (set by AbsolutelyMoreCannons.csproj from -p:Backend).
#endif

        // Found types only. A miss is not cached, so a lookup made before the backend assembly is loaded cannot stick,
        // and a miss behaves exactly like an uncached AccessTools.TypeByName call. Safe from any thread and from static
        // constructors in any order: this class depends on nothing else in the mod.
        private static readonly ConcurrentDictionary<string, System.Type> found =
            new ConcurrentDictionary<string, System.Type>(System.StringComparer.Ordinal);

        /// <summary>Full name of a backend type: <see cref="Namespace"/> + "." + <paramref name="simpleName"/>.</summary>
        public static string FullName(string simpleName)
        {
            return Namespace + "." + simpleName;
        }

        /// <summary>
        /// The backend type with this simple name (may include a sub-namespace, e.g. "Compatibility.Multiplayer"),
        /// looked up with AccessTools.TypeByName; null when absent.
        /// </summary>
        public static System.Type Type(string simpleName)
        {
            var fullName = FullName(simpleName);
            if (found.TryGetValue(fullName, out var type))
            {
                return type;
            }

            type = AccessTools.TypeByName(fullName);
            if (type != null)
            {
                found.TryAdd(fullName, type);
            }

            return type;
        }
    }
}
