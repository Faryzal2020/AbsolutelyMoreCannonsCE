using System;
using System.Collections.Generic;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// How the tags on an ammo def (its <c>tradeTags</c>) translate into crafting benches and tradeability, without any
    /// game types. AMC's ammo XML carries the tags Combat Extended reads; in Standalone mode <see cref="AmmoSetup"/> reads
    /// the same tags through these rules.
    /// </summary>
    public static class AmmoSetupRules
    {
        /// <summary>Marks an ammo def as one the setup pass handles.</summary>
        public const string InjectorTag = "CE_AmmoInjector";

        /// <summary>Exactly this tag: tradeable by everyone ("All"). <c>CE_AutoEnableTrade_&lt;Level&gt;</c>: that level.</summary>
        public const string TradeTag = "CE_AutoEnableTrade";

        /// <summary>
        /// Exactly this tag: craftable at <see cref="DefaultBenches"/>. <c>CE_AutoEnableCrafting_&lt;bench&gt;</c>: craftable at
        /// the bench of that defName.
        /// </summary>
        public const string CraftTag = "CE_AutoEnableCrafting";

        /// <summary>
        /// The benches the plain <see cref="CraftTag"/> stands for. With Combat Extended it means CE's own ammo bench, which
        /// does not exist without it; the two benches AMC's own ammo is made at take its place.
        /// </summary>
        public static readonly string[] DefaultBenches = { "CNCmachine", "TableMachining" };

        /// <summary>The name of the recipe that makes an ammo: "Make" followed by the ammo's defName.</summary>
        public static string RecipeNameFor(string ammoDefName)
        {
            return "Make" + ammoDefName;
        }

        /// <summary>
        /// The defNames of the benches the crafting tags name, each once, in the order of the tags (the plain tag stands for
        /// <see cref="DefaultBenches"/> at its place). Empty when there is no crafting tag or no tags at all.
        /// </summary>
        public static IReadOnlyList<string> BenchesFor(IEnumerable<string> tradeTags)
        {
            var benches = new List<string>();
            if (tradeTags == null) return benches;
            foreach (string tag in tradeTags)
            {
                if (tag == CraftTag)
                {
                    foreach (string bench in DefaultBenches) AddOnce(benches, bench);
                }
                else
                {
                    string bench = Suffix(tag, CraftTag);
                    if (bench != null) AddOnce(benches, bench);
                }
            }
            return benches;
        }

        /// <summary>
        /// The tradeability the first trade tag asks for: "All" for the plain tag, the suffix for
        /// <c>CE_AutoEnableTrade_&lt;Level&gt;</c> (the caller checks that it names a level), null when there is no trade tag.
        /// </summary>
        public static string TradeabilityFor(IEnumerable<string> tradeTags)
        {
            if (tradeTags == null) return null;
            foreach (string tag in tradeTags)
            {
                if (tag == TradeTag) return "All";
                string level = Suffix(tag, TradeTag);
                if (level != null) return level;
            }
            return null;
        }

        /// <summary>
        /// Runs <paramref name="body"/> on every item; an item whose body throws goes to <paramref name="onError"/> and the
        /// next item still runs. <paramref name="atEnd"/> runs once afterwards, also when enumerating the items throws (that
        /// exception then propagates).
        /// </summary>
        public static void ForEachGuarded<T>(IEnumerable<T> items, Action<T> body, Action<T, Exception> onError, Action atEnd)
        {
            try
            {
                foreach (T item in items)
                {
                    try { body(item); }
                    catch (Exception e) { onError(item, e); }
                }
            }
            finally
            {
                atEnd();
            }
        }

        // The part after "<prefix>_", or null when the tag is not of that form or nothing follows the underscore.
        private static string Suffix(string tag, string prefix)
        {
            if (tag == null || tag.Length <= prefix.Length + 1) return null;
            if (!tag.StartsWith(prefix, StringComparison.Ordinal) || tag[prefix.Length] != '_') return null;
            return tag.Substring(prefix.Length + 1);
        }

        private static void AddOnce(List<string> list, string item)
        {
            if (!list.Contains(item)) list.Add(item);
        }
    }
}
