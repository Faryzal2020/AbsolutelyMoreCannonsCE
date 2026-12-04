using System.Collections.Generic;
using System.Linq;
using System.Xml;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>An ammunition item. AMC's XML writes these as &lt;ThingDef Class="CombatExtended.AmmoDef"&gt;.</summary>
    public class AmmoDef : ThingDef
    {
        public AmmoCategoryDef ammoClass;
        public bool isMortarAmmo;
        public bool menuHidden;

        /// <summary>Projectile fired when the ammo is destroyed by fire or damage.</summary>
        public ThingDef detonateProjectile;
        public ThingDef cookOffProjectile;
        public SoundDef cookOffSound;
        public SoundDef cookOffTailSound;
        // Same defaults as Combat Extended, so defs that omit them read the same.
        public float cookOffSpeed = 1f;
        public float cookOffFlashScale = 1f;

        // Worked out on first use, once every def is loaded; a play-data reload makes new def objects, so it never goes stale.
        [Unsaved]
        private List<ThingDef> users;

        /// <summary>The guns whose ammo set holds this ammo, in def database order (autoloaders are not guns).</summary>
        public List<ThingDef> Users => users ??= DefDatabase<ThingDef>.AllDefsListForReading
            .Where(def => def.comps != null && def.comps.Any(props => props.GetType() == typeof(CompProperties_AmmoUser)
                && ((CompProperties_AmmoUser)props).ammoSet?.ammoTypes?.Any(link => link?.ammo == this) == true))
            .ToList();
    }

    /// <summary>The ammunition a gun accepts, each entry pairing an ammo item with the projectile it fires.</summary>
    public class AmmoSetDef : Def
    {
        public List<AmmoLink> ammoTypes;
        public bool isMortarAmmoSet;

        /// <summary>
        /// Name of a Combat Extended ammo set this one resembles. Kept as a plain string on purpose: resolving it would
        /// pull CE's ammo sets into the def database, and nothing in Standalone mode needs them.
        /// </summary>
        public string similarTo;

        public override void ResolveReferences()
        {
            base.ResolveReferences();
            AmmoSetCategoryCheck.Schedule();
        }
    }

    /// <summary>
    /// Warns, once per play-data load, about every ammo set in which two ammo types share a category: the turret's ammo
    /// menu has one entry per category, so only the first of them could be chosen. Scheduled from the sets'
    /// <see cref="AmmoSetDef.ResolveReferences"/> (each load makes new sets) and run on the main thread when loading ends.
    /// </summary>
    internal static class AmmoSetCategoryCheck
    {
        private static readonly object gate = new object();
        private static bool scheduled;

        public static void Schedule()
        {
            lock (gate)
            {
                if (scheduled)
                {
                    return;
                }

                scheduled = true;
            }

            LongEventHandler.ExecuteWhenFinished(Run);
        }

        private static void Run()
        {
            lock (gate)
            {
                scheduled = false;
            }

            foreach (AmmoSetDef set in DefDatabase<AmmoSetDef>.AllDefsListForReading)
            {
                IEnumerable<IGrouping<AmmoCategoryDef, AmmoDef>> shared = (set.ammoTypes ?? new List<AmmoLink>())
                    .Select(link => link?.ammo)
                    .Where(ammo => ammo?.ammoClass != null)
                    .Distinct()
                    .GroupBy(ammo => ammo.ammoClass)
                    .Where(group => group.Count() > 1);
                foreach (IGrouping<AmmoCategoryDef, AmmoDef> group in shared)
                {
                    Log.Warning($"[AMC] Standalone: ammo set {set.defName} has {group.Count()} ammo types of category {group.Key.defName} "
                        + $"({string.Join(", ", group.Select(ammo => ammo.defName))}); the turret's ammo menu lists one entry per category, "
                        + $"so only {group.First().defName} can be chosen.");
                }
            }
        }
    }

    /// <summary>A kind of ammunition (armor-piercing, high-explosive, ...).</summary>
    public class AmmoCategoryDef : Def
    {
        public string labelShort;

        /// <summary>Marks the specialised kinds (sabot, incendiary, ...), as Combat Extended does.</summary>
        public bool advanced;
    }

    /// <summary>
    /// One entry of <see cref="AmmoSetDef.ammoTypes"/>. The XML form is <c>&lt;Ammo_X&gt;Bullet_X&lt;/Ammo_X&gt;</c>:
    /// the element name is the ammo's defName and the text is the projectile's defName.
    /// </summary>
    public class AmmoLink
    {
        public AmmoDef ammo;
        public ThingDef projectile;

        public void LoadDataFromXmlCustom(XmlNode xmlRoot)
        {
            if (xmlRoot.ChildNodes.Count != 1 || !(xmlRoot.FirstChild is XmlText text) || text.Value.Trim().Length == 0)
            {
                Log.Error("[AMC] An ammo set entry must look like <AmmoDefName>ProjectileDefName</AmmoDefName>; got: " + xmlRoot.OuterXml);
                return;
            }

            DirectXmlCrossRefLoader.RegisterObjectWantsCrossRef(this, nameof(ammo), xmlRoot.Name);
            DirectXmlCrossRefLoader.RegisterObjectWantsCrossRef(this, nameof(projectile), text.Value.Trim());
        }
    }
}
