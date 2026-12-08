using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Makes AMC's ammunition obtainable in Standalone mode, from the tags on each ammo def (<see cref="AmmoSetupRules"/>):
    /// its recipe is offered at the benches the tags name, its tradeability is raised so traders deal in it, and its
    /// description says what kind of round it is and which guns fire it. Only ammo that some gun's ammo set holds is
    /// handled, and only AMC's own defs (its content and its stand-ins).
    ///
    /// Runs after every play data load (<see cref="StandaloneBootstrap"/> hooks it), on the main thread, once the defs are
    /// resolved and before the player sees a bench. A reload builds new def objects, so the pass starts from the XML values
    /// each time; running it twice on the same defs changes nothing more.
    /// </summary>
    public static class AmmoSetup
    {
        private const string LogPrefix = "[AMC] Standalone: ";

        // ThingDef.AllRecipes caches the bench's recipes on first use (the game's own error check reads it during
        // loading); a bench added to a recipe's recipeUsers afterwards shows up only once that cache is dropped.
        // Looked up inside Run's try, so a game without the field logs an error instead of breaking the load.
        private static AccessTools.FieldRef<ThingDef, List<RecipeDef>> allRecipesCached;

        /// <summary>The pass. Never throws: the game's loading must go on whatever happens here.</summary>
        public static void Run(ModContentPack own)
        {
            try
            {
                if (own == null)
                {
                    Log.Error(LogPrefix + "ammo setup skipped: AMC's content pack is unknown.");
                    return;
                }

                allRecipesCached ??= AccessTools.FieldRefAccess<ThingDef, List<RecipeDef>>("allRecipesCached");
                var benchesChanged = new HashSet<ThingDef>();
                var done = new HashSet<AmmoDef>();
                var failed = new HashSet<AmmoDef>();
                // One ammo def that fails (a broken def, a translation that throws) is logged once and skipped; the others
                // are still set up, and every bench that got a recipe drops its recipe cache whatever happened.
                AmmoSetupRules.ForEachGuarded(
                    GunsAndAmmo().Where(pair => pair.ammo.modContentPack == own),
                    pair =>
                    {
                        // The gun's info card links to each of its rounds, as the round's links to the guns that fire it.
                        if (pair.gun.modContentPack == own) AddHyperlink(pair.gun, pair.ammo);
                        if (done.Add(pair.ammo)) SetUp(pair.ammo, benchesChanged);
                    },
                    (pair, e) =>
                    {
                        if (failed.Add(pair.ammo)) Log.Error(LogPrefix + "could not set up " + pair.ammo.defName + ": " + e);
                    },
                    () =>
                    {
                        foreach (ThingDef bench in benchesChanged) allRecipesCached(bench) = null;
                    });
            }
            catch (Exception e)
            {
                try { Log.Error(LogPrefix + "ammo setup failed: " + e); } catch { }
            }
        }

        // Each gun that counts (a weapon carried by turrets, generated with pawns or sold by traders) with each ammo def of
        // its ammo sets: guns in def database order, ammo in set order.
        private static IEnumerable<(ThingDef gun, AmmoDef ammo)> GunsAndAmmo()
        {
            foreach (ThingDef def in DefDatabase<ThingDef>.AllDefsListForReading)
            {
                if (!Counts(def)) continue;
                foreach (CompProperties props in def.comps)
                {
                    if (!(props is CompProperties_AmmoUser user)) continue;
                    foreach (AmmoDef ammo in AmmoOf(user.ammoSet)) yield return (def, ammo);
                    if (user is CompProperties_AmmoListUser list && list.additionalAmmoSets != null)
                        foreach (AmmoSetDef set in list.additionalAmmoSets)
                            foreach (AmmoDef ammo in AmmoOf(set)) yield return (def, ammo);
                }
            }
        }

        private static bool Counts(ThingDef def)
        {
            if (def.comps == null || !def.IsWeapon) return false;
            return def.weaponTags?.Contains("TurretGun") == true
                || def.generateAllowChance > 0f
                || def.tradeability.TraderCanSell();
        }

        private static IEnumerable<AmmoDef> AmmoOf(AmmoSetDef set)
        {
            if (set?.ammoTypes == null) yield break;
            foreach (AmmoLink link in set.ammoTypes)
                if (link?.ammo != null) yield return link.ammo;
        }

        private static void SetUp(AmmoDef ammo, HashSet<ThingDef> benchesChanged)
        {
            List<string> tags = ammo.tradeTags;
            AppendDescription(ammo);

            if (tags != null && tags.Contains(AmmoSetupRules.InjectorTag))
            {
                // The ammo system is always on in Standalone mode: the ammo shows in menus and survives being dropped.
                ammo.menuHidden = false;
                ammo.destroyOnDrop = false;
            }

            if (ammo.IsWeapon) return;

            string level = AmmoSetupRules.TradeabilityFor(tags);
            if (level != null)
            {
                if (Enum.TryParse(level, out Tradeability tradeability) && Enum.IsDefined(typeof(Tradeability), tradeability))
                    ammo.tradeability = tradeability;
                else
                    Log.Error(LogPrefix + ammo.defName + " has a trade tag naming no tradeability: " + level);
            }

            IReadOnlyList<string> benches = AmmoSetupRules.BenchesFor(tags);
            if (benches.Count == 0) return;

            string recipeName = AmmoSetupRules.RecipeNameFor(ammo.defName);
            RecipeDef recipe = DefDatabase<RecipeDef>.GetNamedSilentFail(recipeName);
            if (recipe == null)
            {
                Log.Error(LogPrefix + "no recipe named " + recipeName + " for " + ammo.defName + "; it cannot be crafted.");
                return;
            }

            var missing = new List<string>();
            foreach (string benchName in benches)
            {
                ThingDef bench = DefDatabase<ThingDef>.GetNamedSilentFail(benchName);
                if (bench == null)
                {
                    missing.Add(benchName);
                    continue;
                }

                recipe.recipeUsers ??= new List<ThingDef>();
                if (recipe.recipeUsers.Contains(bench)) continue;
                recipe.recipeUsers.Add(bench);
                benchesChanged.Add(bench);
            }

            if (missing.Count > 0)
                Log.Error(LogPrefix + recipeName + " (for " + ammo.defName + ") names benches that do not exist: " + string.Join(", ", missing));
        }

        private static void AddHyperlink(Def from, Def to)
        {
            from.descriptionHyperlinks ??= new List<DefHyperlink>();
            if (!from.descriptionHyperlinks.Any(link => link.def == to)) from.descriptionHyperlinks.Add(new DefHyperlink(to));
        }

        // The ammo's kind of round and the guns that fire it, after the XML description, with a hyperlink to each gun.
        private static void AppendDescription(AmmoDef ammo)
        {
            var parts = new StringBuilder();
            if (ammo.ammoClass != null)
            {
                parts.Append("\n\n");
                parts.Append("AMC_Standalone_AmmoDescCategory".Translate(ammo.ammoClass.LabelCap, ammo.ammoClass.description ?? string.Empty).Resolve());
            }

            List<ThingDef> users = ammo.Users;
            if (users.Count > 0)
            {
                parts.Append("\n\n");
                // Guns of one name (a turret's direct and indirect fire versions) are named once.
                string guns = string.Join(", ", users.Select(u => u.LabelCap.ToString()).Distinct());
                parts.Append("AMC_Standalone_AmmoDescUsedBy".Translate(guns).Resolve());
                foreach (ThingDef gun in users) AddHyperlink(ammo, gun);
            }

            string text = parts.ToString();
            if (text.Length == 0) return;
            string description = ammo.description ?? string.Empty;
            if (description.EndsWith(text, StringComparison.Ordinal)) return;
            ammo.description = description + text;
        }
    }
}
