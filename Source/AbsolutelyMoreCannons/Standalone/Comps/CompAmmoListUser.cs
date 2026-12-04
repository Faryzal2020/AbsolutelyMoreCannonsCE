using System.Collections.Generic;
using System.Linq;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The ammo store of an autoloader: a magazine that takes the ammunition of one of several ammo sets
    /// (<see cref="UsableAmmoSets"/>), the one the player selected (<see cref="SelectedAmmoSet"/>). It holds one ammo type
    /// at a time, like a gun's magazine. Selecting another set (<see cref="TrySelectAmmoSet"/>) drops what it holds.
    /// </summary>
    public class CompAmmoListUser : CompAmmoUser
    {
        private AmmoSetDef selectedAmmoSet;

        public CompProperties_AmmoListUser ListProps => (CompProperties_AmmoListUser)props;

        /// <summary>The sets it can hold: the props' <c>ammoSet</c>, then its <c>additionalAmmoSets</c>, each once.</summary>
        public IEnumerable<AmmoSetDef> UsableAmmoSets
        {
            get
            {
                IEnumerable<AmmoSetDef> extra = ListProps.additionalAmmoSets ?? Enumerable.Empty<AmmoSetDef>();
                return extra.Prepend(ListProps.ammoSet).Where(set => set != null).Distinct();
            }
        }

        /// <summary>
        /// The set the store holds ammo of (the first usable set until another is selected). Setting it records the set
        /// only; <see cref="TrySelectAmmoSet"/> is the player's change, which also drops the contents.
        /// </summary>
        public AmmoSetDef SelectedAmmoSet
        {
            get => selectedAmmoSet ?? UsableAmmoSets.FirstOrDefault();
            set => selectedAmmoSet = value;
        }

        /// <summary>The selected set.</summary>
        public override AmmoSetDef CurAmmoSet => SelectedAmmoSet;

        /// <summary>
        /// Selects another usable set: the contents drop next to the autoloader, and the loaded and selected ammo become
        /// the type of the new set in the category of the old selection, else the set's first type. Returns false, and
        /// changes nothing, when the set is not usable or is already selected, or when the contents cannot all be
        /// dropped (no room, not spawned).
        /// </summary>
        public bool TrySelectAmmoSet(AmmoSetDef set)
        {
            if (set == null || set == SelectedAmmoSet || !UsableAmmoSets.Contains(set))
            {
                return false;
            }

            if (CurMagCount > 0)
            {
                Thing holder = parent?.SpawnedParentOrMe;
                TryUnload(out _, forbid: holder != null && holder.Faction != Faction.OfPlayer);
                if (CurMagCount > 0)
                {
                    return false;
                }
            }

            AmmoCategoryDef category = SelectedAmmo?.ammoClass;
            List<AmmoDef> types = (set.ammoTypes ?? Enumerable.Empty<AmmoLink>()).Select(link => link?.ammo).Where(ammo => ammo != null).ToList();
            AmmoDef next = types.FirstOrDefault(ammo => category != null && ammo.ammoClass == category) ?? types.FirstOrDefault();
            selectedAmmoSet = set;
            CurrentAmmo = next;
            SelectedAmmo = next;
            return true;
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Defs.Look(ref selectedAmmoSet, "selectedAmmoSet");
        }
    }
}
