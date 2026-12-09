using System.Collections.Generic;
using System.Linq;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The ammunition gizmos of a kernel turret whose gun takes ammo: the magazine readout
    /// (<see cref="Gizmo_MagazineStatus"/>), the reload command with its ammo menu (<see cref="Command_ReloadTurret"/>),
    /// "reset reload" while an adjacent autoloader's feeding cycle on the turret waits for power
    /// (<see cref="AutoloaderWaitingForPower"/>; a click abandons that cycle, <see cref="Building_AutoloaderCE.AbandonReload"/>),
    /// and in god mode two dev commands that empty or fill the magazine. A turret that is not the player's shows them in
    /// dev mode only. "Reset reload" is a plain command: with several stuck turrets selected the commands group and one
    /// click runs each turret's own. Everything is read from the turret when the gizmos are made (every frame the turret
    /// is selected), so nothing here outlives a turret replaced by a mode swap.
    /// </summary>
    public static class AmmoGizmos
    {
        /// <summary>Icon of "reset reload" (a placeholder until drawn).</summary>
        public const string ResetReloadIconPath = "UI/Buttons/AMC_ResetReload";

        public static IEnumerable<Gizmo> For(Building_TurretGunCE turret)
        {
            CompAmmoUser comp = turret?.CompAmmo;
            if (comp == null || !comp.UseAmmo)
            {
                yield break;
            }

            bool player = turret.Faction == Faction.OfPlayer;
            if (!player && !Prefs.DevMode)
            {
                yield break;
            }

            yield return new Gizmo_MagazineStatus(turret, () => turret.CompAmmo, devOnly: !player);
            yield return new Command_ReloadTurret(turret);

            if (AutoloaderWaitingForPower(turret) != null)
            {
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_ResetReload".Translate(),
                    defaultDesc = "AMC_Standalone_ResetReloadDesc".Translate(),
                    icon = ContentFinder<Texture2D>.Get(ResetReloadIconPath) ?? AMCTextures.Missing,
                    // Looked up again at the click: the command may have been made a frame before the cycle ended.
                    action = () => AutoloaderWaitingForPower(turret)?.AbandonReload(),
                };
            }

            if (DebugSettings.godMode)
            {
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_DevEmptyMagazine".Translate(),
                    action = () => comp.CurMagCount = 0,
                };
                yield return new Command_Action
                {
                    defaultLabel = "AMC_Standalone_DevFillMagazine".Translate(),
                    action = () => comp.ResetAmmoCount(comp.SelectedAmmo),
                };
            }
        }

        /// <summary>
        /// While the turret is reloading, the autoloader touching it that is in a feeding cycle on it and has no power (its
        /// countdown paused, the turret waiting); else null.
        /// </summary>
        internal static Building_AutoloaderCE AutoloaderWaitingForPower(Building_TurretGunCE turret) =>
            turret.isReloading ? Building_AutoloaderCE.AdjacentTo(turret).FirstOrDefault(a => a.TargetTurret == turret && !a.Powered) : null;

        /// <summary>True when a gunner mans the turret right now.</summary>
        internal static bool MannedNow(Building_TurretGunCE turret) => turret.MannableComp?.MannedNow == true;

        /// <summary>
        /// The ammo menu of one or more ammo users of one ammo set (the set of the first): one entry per ammo category of
        /// the set, or one per type for a category that holds several types of the set, so every type can be chosen
        /// (whether or not any is on the map). Choosing an entry sets every user's <see cref="CompAmmoUser.SelectedAmmo"/>.
        /// With several users, each entry starts with how many of them have that category (or type) loaded. A set without
        /// ammo gives one entry that does nothing.
        /// </summary>
        internal static IEnumerable<FloatMenuOption> AmmoTypeOptions(List<CompAmmoUser> users)
        {
            List<AmmoDef> types = (users[0].CurAmmoSet?.ammoTypes ?? Enumerable.Empty<AmmoLink>())
                .Select(link => link?.ammo).Where(ammo => ammo != null).Distinct().ToList();
            var seen = new HashSet<Def>();
            bool any = false;
            foreach (AmmoDef ammo in types)
            {
                AmmoCategoryDef category = ammo.ammoClass;
                // One entry per category; a category that holds several types of the set lists each of them, so every
                // type can be chosen. An ammo without a category stands for itself.
                bool shared = category != null && types.Count(other => other.ammoClass == category) > 1;
                Def key = shared || category == null ? (Def)ammo : category;
                if (!seen.Add(key))
                {
                    continue;
                }

                any = true;
                string label = category == null ? ammo.LabelCap.ToString()
                    : shared ? "AMC_Standalone_AmmoMenuTypeEntry".Translate(category.LabelCap, ammo.LabelCap).ToString()
                    : category.LabelCap.ToString();
                if (users.Count > 1)
                {
                    int loaded = users.Count(u => u.CurMagCount > 0 && (shared ? u.CurrentAmmo == ammo : LoadedCategory(u) == key));
                    label = "AMC_Standalone_AmmoMenuCount".Translate(loaded, users.Count, label);
                }

                yield return new FloatMenuOption(label, () =>
                {
                    foreach (CompAmmoUser u in users)
                    {
                        u.SelectedAmmo = ammo;
                    }
                }, ammo);
            }

            if (!any)
            {
                yield return new FloatMenuOption("AMC_Standalone_NoAmmoTypes".Translate(), null);
            }
        }

        private static Def LoadedCategory(CompAmmoUser comp) => (Def)comp.CurrentAmmo?.ammoClass ?? comp.CurrentAmmo;

        /// <summary>
        /// The icon of a command that loads <paramref name="ammo"/>: the ammo's own, or AMC's reload icon when no ammo is
        /// selected; a missing texture is drawn as <see cref="AMCTextures.Missing"/>.
        /// </summary>
        internal static Texture2D AmmoIcon(AmmoDef ammo) =>
            ammo != null ? ammo.uiIcon.OrMissing() : ContentFinder<Texture2D>.Get(Command_ReloadTurret.FallbackIconPath) ?? AMCTextures.Missing;
    }

    /// <summary>
    /// The magazine readout of a turret or an autoloader (the holder): a bar of the rounds in the magazine out of the
    /// rounds it holds, with the text "N / M". The title is the category of the loaded ammo, or while the magazine is
    /// empty the turret's gun label (an autoloader's own label), prefixed for a holder shown only in dev mode; with several
    /// things selected the header names the holder first. The bar cannot be dragged. The comp is read through
    /// <c>comp</c> every time, so a turret whose gun changes shows the new one.
    /// </summary>
    public class Gizmo_MagazineStatus : Gizmo_Slider
    {
        private readonly Thing holder;
        private readonly System.Func<CompAmmoUser> comp;
        private readonly bool devOnly;

        public Gizmo_MagazineStatus(Thing holder, System.Func<CompAmmoUser> comp, bool devOnly)
        {
            this.holder = holder;
            this.comp = comp;
            this.devOnly = devOnly;
        }

        private CompAmmoUser Comp => comp();

        protected override float Width => 120f;

        // Nothing to drag: the target is not used.
        protected override float Target
        {
            get => 0f;
            set { }
        }

        protected override bool DraggingBar
        {
            get => false;
            set { }
        }

        protected override bool IsDraggable => false;

        protected override float ValuePercent
        {
            get
            {
                CompAmmoUser comp = Comp;
                return comp == null || comp.MagSize <= 0 ? 0f : Mathf.Clamp01((float)comp.CurMagCount / comp.MagSize);
            }
        }

        protected override string BarLabel => Comp == null ? string.Empty : Comp.CurMagCount + " / " + Comp.MagSize;

        protected override string Title
        {
            get
            {
                CompAmmoUser comp = Comp;
                AmmoCategoryDef category = comp != null && comp.CurMagCount > 0 ? comp.CurrentAmmo?.ammoClass : null;
                string title = category != null ? category.LabelCap.ToString()
                    : (holder as Building_TurretGunCE)?.Gun?.LabelCap.ToString() ?? holder.LabelCap.ToString();
                return devOnly ? "AMC_Standalone_DevTitle".Translate(title).ToString() : title;
            }
        }

        /// <summary>With several things selected, the header names the holder (its short label) before the title.</summary>
        protected override void DrawHeader(Rect headerRect, ref bool mouseOverElement)
        {
            if (Find.Selector.NumSelected > 1)
            {
                string header = "AMC_Standalone_MagazineTitleOf".Translate(holder.LabelShortCap, Title);
                Widgets.Label(headerRect, header.Truncate(headerRect.width));
                return;
            }

            base.DrawHeader(headerRect, ref mouseOverElement);
        }

        protected override string GetTooltip()
        {
            CompAmmoUser comp = Comp;
            string loaded = comp != null && comp.CurMagCount > 0 ? comp.CurrentAmmo?.LabelCap.ToString() ?? "-" : "-";
            string next = comp?.SelectedAmmo?.LabelCap.ToString() ?? "-";
            return "AMC_Standalone_MagazineTooltip".Translate(loaded, next);
        }
    }

    /// <summary>
    /// The reload command, showing the selected ammo's icon. On a turret manned right now a click orders the gunner to
    /// reload (<see cref="Building_TurretGunCE.TryOrderReload"/>) and a right-click opens the ammo menu; when there is
    /// nothing to reload, and on a turret nobody mans, a click opens the menu. The menu has one entry per ammo category
    /// of the set, or one per type for a category that holds several types of the set, so every type can be chosen
    /// (whether or not any is on the map); and on a manned turret "load now" when it needs rounds
    /// and "empty the magazine" when it holds some. Choosing an entry only records the selection: the swap happens at
    /// the next load. With several turrets of one ammo set selected, the commands merge and act on all of them, and each
    /// entry starts with how many of them have that category (or type) loaded.
    /// </summary>
    public class Command_ReloadTurret : Command
    {
        /// <summary>Icon when no ammo is selected (a placeholder until drawn).</summary>
        public const string FallbackIconPath = "UI/Buttons/AMC_Reload";

        private readonly Building_TurretGunCE turret;
        private readonly List<Building_TurretGunCE> merged = new List<Building_TurretGunCE>();

        public Command_ReloadTurret(Building_TurretGunCE turret)
        {
            this.turret = turret;
            CompAmmoUser comp = turret.CompAmmo;
            defaultLabel = comp.HasMagazine ? "AMC_Standalone_ReloadLabel".Translate().ToString() : string.Empty;
            defaultDesc = "AMC_Standalone_ReloadDesc".Translate();
            AmmoDef selected = comp.SelectedAmmo;
            icon = AmmoGizmos.AmmoIcon(selected);
            if (selected != null)
            {
                defaultIconColor = selected.uiIconColor;
            }
        }

        private CompAmmoUser Comp => turret.CompAmmo;

        // This turret first, then those whose commands merged into this one.
        private IEnumerable<Building_TurretGunCE> Turrets => merged.Prepend(turret).Where(t => t.CompAmmo != null);

        public override bool GroupsWith(Gizmo other) =>
            other is Command_ReloadTurret command && command.Comp?.CurAmmoSet == Comp?.CurAmmoSet && command.Label == Label;

        public override void MergeWith(Gizmo other)
        {
            base.MergeWith(other);
            if (other is Command_ReloadTurret command && command.turret != turret && !merged.Contains(command.turret))
            {
                merged.Add(command.turret);
            }
        }

        // The merged command acts for every turret itself; the others are not clicked as well.
        public override bool InheritInteractionsFrom(Gizmo other) => false;

        public override bool InheritFloatMenuInteractionsFrom(Gizmo other) => false;

        public override void ProcessInput(Event ev)
        {
            base.ProcessInput(ev);
            if (AmmoGizmos.MannedNow(turret) && ReloadUtility.NeedsReload(turret))
            {
                OrderReload();
            }
            else
            {
                Find.WindowStack.Add(new FloatMenu(MenuOptions().ToList()));
            }
        }

        public override IEnumerable<FloatMenuOption> RightClickFloatMenuOptions =>
            AmmoGizmos.MannedNow(turret) ? MenuOptions() : Enumerable.Empty<FloatMenuOption>();

        private void OrderReload()
        {
            foreach (Building_TurretGunCE t in Turrets.Where(AmmoGizmos.MannedNow))
            {
                t.TryOrderReload(forced: true);
            }
        }

        private IEnumerable<FloatMenuOption> MenuOptions()
        {
            List<Building_TurretGunCE> turrets = Turrets.ToList();
            foreach (FloatMenuOption option in AmmoGizmos.AmmoTypeOptions(turrets.Select(t => t.CompAmmo).ToList()))
            {
                yield return option;
            }

            if (!AmmoGizmos.MannedNow(turret))
            {
                yield break;
            }

            List<Building_TurretGunCE> manned = turrets.Where(AmmoGizmos.MannedNow).ToList();
            if (manned.Any(t => t.CompAmmo.CurMagCount > 0))
            {
                yield return new FloatMenuOption("AMC_Standalone_UnloadMagazine".Translate(), () =>
                {
                    foreach (Building_TurretGunCE t in manned)
                    {
                        t.CompAmmo.TryUnload(out _);
                    }
                });
            }

            if (manned.Any(ReloadUtility.NeedsReload))
            {
                yield return new FloatMenuOption("AMC_Standalone_ReloadNow".Translate(), OrderReload);
            }
        }
    }
}
