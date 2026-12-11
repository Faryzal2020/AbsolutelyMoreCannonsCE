using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    public class CompTurretPreserveAmmo : ThingComp
    {
        public bool preserveAmmo = true;
        private bool initialized = false;

        public CompProperties_TurretPreserveAmmo Props => (CompProperties_TurretPreserveAmmo)props;

        public override void PostSpawnSetup(bool respawningAfterLoad)
        {
            base.PostSpawnSetup(respawningAfterLoad);
            if (!respawningAfterLoad && !initialized)
            {
                var ext = parent.def.GetModExtension<TurretPreserveAmmoExtension>();
                if (ext != null)
                {
                    preserveAmmo = ext.defaultPreserveAmmo;
                }
                else if (Props != null)
                {
                    preserveAmmo = Props.defaultPreserveAmmo;
                }
                initialized = true;
            }
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref preserveAmmo, "preserveAmmo", true);
            Scribe_Values.Look(ref initialized, "initializedPreserveAmmo", true);
        }

        public override IEnumerable<Gizmo> CompGetGizmosExtra()
        {
            foreach (var g in base.CompGetGizmosExtra())
            {
                yield return g;
            }

            // Only show gizmo for player-owned turrets (or devmode)
            if (parent.Faction != Faction.OfPlayer && !Prefs.DevMode)
            {
                yield break;
            }

            var ext = parent.def.GetModExtension<TurretPreserveAmmoExtension>();
            if (ext != null && !ext.allowToggle)
            {
                yield break;
            }

            var sprayComp = parent?.TryGetComp<CompTurretSprayDiscipline>();
            bool lockedByContinuousFiring = sprayComp != null && sprayComp.sprayDisciplineEnabled;

            Texture2D icon = preserveAmmo
                ? (ContentFinder<Texture2D>.Get("UI/Buttons/AMC_preserveAmmoON", false) ?? AMCTextures.Missing)
                : (ContentFinder<Texture2D>.Get("UI/Buttons/AMC_preserveAmmoOFF", false) ?? AMCTextures.Missing);

            var toggleCmd = new Command_Toggle
            {
                defaultLabel = (preserveAmmo ? "AMC_PreserveAmmo_LabelOn" : "AMC_PreserveAmmo_LabelOff").Translate(),
                defaultDesc = "AMC_PreserveAmmo_Desc".Translate(),
                icon = icon,
                isActive = () => preserveAmmo,
                toggleAction = () =>
                {
                    if (sprayComp != null && sprayComp.sprayDisciplineEnabled)
                        return;

                    preserveAmmo = !preserveAmmo;
                    var settings = TurretBarrelAnimationMod.settings;
                    if (settings != null && settings.logTurretTarget)
                    {
                        AMCLogger.LogTurretTarget($"[Preserve Ammo Toggle] {parent.LabelCap} @ {parent.Position} set to: {preserveAmmo}");
                    }
                }
            };

            if (lockedByContinuousFiring)
            {
                toggleCmd.Disable("AMC_PreserveAmmo_DisabledContinuousFiring".Translate());
            }

            yield return toggleCmd;
        }
    }
}
