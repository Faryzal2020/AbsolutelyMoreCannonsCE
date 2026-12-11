using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    public class CompTurretFCS : ThingComp, IThingHolder
    {
        private ThingOwner innerContainer;
        public ThingDef targetFCSDef;

        public CompProperties_TurretFCS Props => (CompProperties_TurretFCS)props;

        public CompTurretFCS()
        {
            innerContainer = new ThingOwner<Thing>(this);
        }

        public Thing LoadedFCSItem => (innerContainer != null && innerContainer.Count > 0) ? innerContainer[0] : null;
        public bool HasFCS => LoadedFCSItem != null;

        /// <summary>
        /// Gets active FCS stat extension from loaded item, if present.
        /// </summary>
        public FCSPropertiesDefExtension ActiveStats
        {
            get
            {
                if (LoadedFCSItem == null) return null;
                return LoadedFCSItem.def.GetModExtension<FCSPropertiesDefExtension>();
            }
        }

        public ThingOwner GetDirectlyHeldThings()
        {
            if (innerContainer == null)
            {
                innerContainer = new ThingOwner<Thing>(this);
            }
            return innerContainer;
        }

        public void GetChildHolders(List<IThingHolder> outHolders)
        {
            ThingOwnerUtility.AppendThingHoldersFromThings(outHolders, GetDirectlyHeldThings());
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Deep.Look(ref innerContainer, "innerContainer", this);
            Scribe_Defs.Look(ref targetFCSDef, "targetFCSDef");
        }

        public override void PostDestroy(DestroyMode mode, Map previousMap)
        {
            base.PostDestroy(mode, previousMap);
            if (previousMap != null && innerContainer != null && innerContainer.Count > 0)
            {
                innerContainer.TryDropAll(parent.Position, previousMap, ThingPlaceMode.Near);
            }
        }

        /// <summary>
        /// Dynamic Gizmo button UI (CE Reload style).
        /// </summary>
        public override IEnumerable<Gizmo> CompGetGizmosExtra()
        {
            foreach (var g in base.CompGetGizmosExtra())
                yield return g;

            // Only show gizmo for player-owned turrets
            if (parent.Faction != Faction.OfPlayer) yield break;

            Texture2D gizmoIcon;
            string label;
            string desc;

            if (LoadedFCSItem != null)
            {
                gizmoIcon = LoadedFCSItem.def.uiIcon.OrMissing();
                label = "AMC_FCS_LabelLoaded".TranslateExact(LoadedFCSItem.def.label);
                desc = "AMC_FCS_DescLoaded".TranslateExact(LoadedFCSItem.def.label);
            }
            else if (targetFCSDef != null)
            {
                gizmoIcon = targetFCSDef.uiIcon.OrMissing();
                label = "AMC_FCS_LabelPending".TranslateExact(targetFCSDef.label);
                desc = "AMC_FCS_DescPending".TranslateExact(targetFCSDef.label);
            }
            else
            {
                gizmoIcon = ContentFinder<Texture2D>.Get("UI/Commands/LoadFCS", false) ?? AMCTextures.Missing;
                label = "AMC_FCS_LabelEmpty".Translate();
                desc = "AMC_FCS_DescEmpty".Translate();
            }

            yield return new Command_Action
            {
                defaultLabel = label,
                defaultDesc = desc,
                icon = gizmoIcon,
                action = () => OpenFCSSelectionMenu()
            };
        }

        private void OpenFCSSelectionMenu()
        {
            List<FloatMenuOption> options = new List<FloatMenuOption>();

            // Option 1: Unload / Eject / Clear Target
            if (HasFCS || targetFCSDef != null)
            {
                Texture2D ejectIcon = ContentFinder<Texture2D>.Get("UI/Commands/EjectFCS", false) ?? AMCTextures.Missing;
                options.Add(new FloatMenuOption(
                    "AMC_FCS_MenuUnload".Translate(),
                    () =>
                    {
                        targetFCSDef = null;
                        if (HasFCS && parent.Map != null)
                        {
                            innerContainer.TryDropAll(parent.Position, parent.Map, ThingPlaceMode.Near);
                            Messages.Message("AMC_FCS_Ejected".TranslateExact(parent.LabelCap), parent, MessageTypeDefOf.NeutralEvent);
                        }
                    },
                    ejectIcon,
                    Color.white
                ));
            }

            // Option 2: List available FCS defs
            List<ThingDef> fcsTypes = new List<ThingDef>
            {
                DefDatabase<ThingDef>.GetNamedSilentFail("AMC_FCS_Basic"),
                DefDatabase<ThingDef>.GetNamedSilentFail("AMC_FCS_Advanced"),
                DefDatabase<ThingDef>.GetNamedSilentFail("AMC_FCS_Spacer")
            };

            Map map = parent.Map;
            foreach (var fcsDef in fcsTypes)
            {
                if (fcsDef == null) continue;

                int mapCount = (map != null) ? map.resourceCounter.GetCount(fcsDef) : 0;
                string statusText = mapCount > 0 ? "AMC_FCS_MenuAvailable".TranslateExact(mapCount) : "AMC_FCS_MenuNoneAvailable".Translate().ToString();
                string optionLabel = "AMC_FCS_MenuOption".TranslateExact(fcsDef.LabelCap, statusText);

                options.Add(new FloatMenuOption(
                    optionLabel,
                    () =>
                    {
                        targetFCSDef = fcsDef;
                        // Eject current FCS if a different one is selected
                        if (HasFCS && LoadedFCSItem.def != fcsDef && map != null)
                        {
                            innerContainer.TryDropAll(parent.Position, map, ThingPlaceMode.Near);
                        }
                        Messages.Message("AMC_FCS_Assigned".TranslateExact(fcsDef.LabelCap, parent.LabelCap), parent, MessageTypeDefOf.NeutralEvent);
                    },
                    fcsDef.uiIcon,
                    Color.white
                ));
            }

            if (options.Count == 0)
            {
                options.Add(new FloatMenuOption("AMC_FCS_MenuNoItems".Translate(), null));
            }

            Find.WindowStack.Add(new FloatMenu(options));
        }

        public override string CompInspectStringExtra()
        {
            if (!HasFCS)
            {
                if (targetFCSDef != null)
                {
                    return "AMC_FCS_InspectAwaitingHaul".TranslateExact(targetFCSDef.LabelCap);
                }
                return "AMC_FCS_InspectMissing".Translate();
            }

            string result = "AMC_FCS_InspectLoaded".TranslateExact(LoadedFCSItem.def.LabelCap);
            var stats = ActiveStats;
            if (stats != null)
            {
                result += "\n  " + "AMC_FCS_InspectSway".TranslateExact(((1f - stats.swayMultiplier) * 100f).ToString("F0"));
                result += "\n  " + "AMC_FCS_InspectSpread".TranslateExact(((1f - stats.spreadMultiplier) * 100f).ToString("F0"));
                result += "\n  " + "AMC_FCS_InspectRecoil".TranslateExact(((1f - stats.recoilMultiplier) * 100f).ToString("F0"));
                if (stats.aimTimeMultiplier != 1.0f)
                {
                    result += "\n  " + "AMC_FCS_InspectWarmup".TranslateExact(((1f - stats.aimTimeMultiplier) * 100f).ToString("F0"));
                }
                if (stats.cooldownMultiplier != 1.0f)
                {
                    // Signed: "-25%" for 0.75 (a shorter pause), "+20%" for 1.2 (a longer one).
                    int cooldownPercent = (int)System.Math.Round((stats.cooldownMultiplier - 1f) * 100f, System.MidpointRounding.AwayFromZero);
                    result += "\n  " + "AMC_FCS_InspectCooldown".TranslateExact((cooldownPercent > 0 ? "+" : "") + cooldownPercent);
                }
                if (stats.trackingAbility)
                {
                    result += "\n  " + "AMC_FCS_InspectTracking".Translate();
                }
            }
            return result;
        }
    }
}
