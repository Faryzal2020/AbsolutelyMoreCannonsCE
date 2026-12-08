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
