using System.Collections.Generic;
using System.Linq;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The player's controls on an autoloader: the contents readout (<see cref="Gizmo_MagazineStatus"/>), the ammo to stock
    /// (<see cref="Command_AutoloaderAmmo"/>), the ammo set (<see cref="Command_SelectAmmoSet"/>), "empty" and "feed
    /// turrets" while it holds rounds, the replace toggle, and in god mode two dev commands that empty or fill it. An
    /// autoloader that is not the player's shows them in dev mode only. Icons not drawn yet are placeholders at their
    /// final paths.
    /// </summary>
    public static class AutoloaderGizmos
    {
        public const string SelectAmmoSetIconPath = "UI/Buttons/AMC_AutoLoader_SelectAmmoSet";
        public const string UnloadIconPath = "UI/Buttons/AMC_AutoLoader_Unload";
        public const string ReloadTurretsIconPath = "UI/Buttons/AMC_AutoLoader_ReloadTurrets";
        public const string ReplaceOnIconPath = "UI/Buttons/AMC_AutoLoader_ReplaceOn";
        public const string ReplaceOffIconPath = "UI/Buttons/AMC_AutoLoader_ReplaceOff";

        public static IEnumerable<Gizmo> For(Building_AutoloaderCE autoloader)
        {
            CompAmmoListUser store = autoloader?.AmmoStore;
            if (store == null)
            {
                yield break;
            }

            bool player = autoloader.Faction == Faction.OfPlayer;
            if (!player && !Prefs.DevMode)
            {
                yield break;
            }

            yield return new Gizmo_MagazineStatus(autoloader, () => autoloader.AmmoStore, devOnly: !player);
            yield return new Command_AutoloaderAmmo(autoloader);
            yield return new Command_SelectAmmoSet(autoloader);

            if (!autoloader.Empty)
            {
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_AutoloaderUnload".Translate(),
                    defaultDesc = "AMC_Standalone_AutoloaderUnloadDesc".Translate(),
                    icon = ContentFinder<Texture2D>.Get(UnloadIconPath) ?? AMCTextures.Missing,
                    action = () => autoloader.CompAmmoUser?.TryUnload(out _, forbid: autoloader.Faction != Faction.OfPlayer),
                };
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_AutoloaderFeed".Translate(),
                    defaultDesc = "AMC_Standalone_AutoloaderFeedDesc".Translate(),
                    icon = ContentFinder<Texture2D>.Get(ReloadTurretsIconPath) ?? AMCTextures.Missing,
                    action = () =>
                    {
                        string reason = autoloader.TryReloadTurrets();
                        if (reason != null)
                        {
                            Messages.Message(reason, autoloader, MessageTypeDefOf.RejectInput, historical: false);
                        }
                    },
                };
            }

            bool on = autoloader.shouldReplaceAmmo;
            yield return new Command_Action
            {
                defaultLabel = (on ? "AMC_Standalone_AutoloaderReplaceOn" : "AMC_Standalone_AutoloaderReplaceOff").Translate(),
                defaultDesc = (on ? "AMC_Standalone_AutoloaderReplaceOnDesc" : "AMC_Standalone_AutoloaderReplaceOffDesc").Translate(),
                icon = ContentFinder<Texture2D>.Get(on ? ReplaceOnIconPath : ReplaceOffIconPath) ?? AMCTextures.Missing,
                action = () => autoloader.shouldReplaceAmmo = !on,
            };

            if (DebugSettings.godMode)
            {
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_DevEmptyMagazine".Translate(),
                    action = () => store.CurMagCount = 0,
                };
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_DevFillMagazine".Translate(),
                    action = () => store.ResetAmmoCount(store.SelectedAmmo),
                };
            }
        }
    }

    /// <summary>
    /// Base of an autoloader command that opens a menu acting on every selected autoloader it merged with (the menu is
    /// opened once, for all of them).
    /// </summary>
    public abstract class Command_AutoloaderMenu : Command
    {
        protected readonly Building_AutoloaderCE autoloader;
        private readonly List<Building_AutoloaderCE> merged = new List<Building_AutoloaderCE>();

        protected Command_AutoloaderMenu(Building_AutoloaderCE autoloader)
        {
            this.autoloader = autoloader;
        }

        // This autoloader first, then those whose commands merged into this one.
        protected List<Building_AutoloaderCE> Autoloaders => merged.Prepend(autoloader).Where(a => a.AmmoStore != null).ToList();

        public override void MergeWith(Gizmo other)
        {
            base.MergeWith(other);
            if (other is Command_AutoloaderMenu command && command.autoloader != autoloader && !merged.Contains(command.autoloader))
            {
                merged.Add(command.autoloader);
            }
        }

        public override bool InheritInteractionsFrom(Gizmo other) => false;

        public override bool InheritFloatMenuInteractionsFrom(Gizmo other) => false;

        public override void ProcessInput(Event ev)
        {
            base.ProcessInput(ev);
            Find.WindowStack.Add(new FloatMenu(MenuOptions().ToList()));
        }

        protected abstract IEnumerable<FloatMenuOption> MenuOptions();
    }

    /// <summary>
    /// The ammo colonists bring to the autoloader, showing that ammo's icon; a click opens the ammo menu of the selected
    /// set (<see cref="AmmoGizmos.AmmoTypeOptions"/>). Merges with the command of autoloaders holding the same set.
    /// </summary>
    public class Command_AutoloaderAmmo : Command_AutoloaderMenu
    {
        public Command_AutoloaderAmmo(Building_AutoloaderCE autoloader) : base(autoloader)
        {
            defaultLabel = "AMC_Standalone_AutoloaderAmmoLabel".Translate();
            defaultDesc = "AMC_Standalone_AutoloaderAmmoDesc".Translate();
            AmmoDef selected = autoloader.AmmoStore.SelectedAmmo;
            icon = AmmoGizmos.AmmoIcon(selected);
            if (selected != null)
            {
                defaultIconColor = selected.uiIconColor;
            }
        }

        public override bool GroupsWith(Gizmo other) =>
            other is Command_AutoloaderAmmo command && command.autoloader.AmmoStore?.CurAmmoSet == autoloader.AmmoStore?.CurAmmoSet;

        protected override IEnumerable<FloatMenuOption> MenuOptions() =>
            AmmoGizmos.AmmoTypeOptions(Autoloaders.Select(a => (CompAmmoUser)a.AmmoStore).ToList());
    }

    /// <summary>
    /// The ammo set the autoloader stocks: a click opens a menu of its usable sets (each with its first ammo's icon and a
    /// tooltip listing the set's ammo). Choosing another set drops the contents (<see cref="CompAmmoListUser.TrySelectAmmoSet"/>).
    /// Merges with the command of autoloaders of the same def.
    /// </summary>
    public class Command_SelectAmmoSet : Command_AutoloaderMenu
    {
        public Command_SelectAmmoSet(Building_AutoloaderCE autoloader) : base(autoloader)
        {
            defaultLabel = "AMC_Standalone_AutoloaderSelectSet".Translate();
            defaultDesc = "AMC_Standalone_AutoloaderSelectSetDesc".Translate();
            icon = ContentFinder<Texture2D>.Get(AutoloaderGizmos.SelectAmmoSetIconPath) ?? AMCTextures.Missing;
        }

        public override bool GroupsWith(Gizmo other) => other is Command_SelectAmmoSet command && command.autoloader.def == autoloader.def;

        protected override IEnumerable<FloatMenuOption> MenuOptions()
        {
            List<Building_AutoloaderCE> autoloaders = Autoloaders;
            foreach (AmmoSetDef set in autoloader.AmmoStore.UsableAmmoSets)
            {
                List<AmmoDef> types = (set.ammoTypes ?? Enumerable.Empty<AmmoLink>()).Select(link => link?.ammo).Where(ammo => ammo != null).ToList();
                string label = set.label.NullOrEmpty() ? set.defName : set.LabelCap.ToString();
                var option = new FloatMenuOption(label, () =>
                {
                    foreach (Building_AutoloaderCE a in autoloaders)
                    {
                        a.AmmoStore.TrySelectAmmoSet(set);
                    }
                }, types.FirstOrDefault());
                option.tooltip = new TipSignal("AMC_Standalone_AutoloaderSetTooltip".Translate(string.Join(", ", types.Select(ammo => ammo.LabelCap.ToString()))));
                yield return option;
            }
        }
    }
}
