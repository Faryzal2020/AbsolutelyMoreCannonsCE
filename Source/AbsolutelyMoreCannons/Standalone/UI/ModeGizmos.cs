using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The fire-mode and aim-mode commands of a kernel turret, as with Combat Extended: only while the player controls the
    /// turret (<see cref="PlayerControlled"/>), a fire-mode command when its gun offers more than one fire mode and an
    /// aim-mode command when it offers more than one aim mode. Each command shows the current mode (label and icon) and a
    /// click moves to the next mode the gun offers (<see cref="CompFireModes.ToggleFireMode"/>,
    /// <see cref="CompFireModes.ToggleAimMode"/>). Combat Extended's body-part targeting command is not built.
    /// </summary>
    public static class ModeGizmos
    {
        public static IEnumerable<Gizmo> For(Building_TurretGunCE turret)
        {
            CompFireModes comp = turret?.CompFireModes;
            if (comp == null || !PlayerControlled(turret))
            {
                yield break;
            }

            if (comp.AvailableFireModes.Count > 1)
            {
                yield return new Command_Action
                {
                    defaultLabel = ("AMC_Standalone_FireMode_" + comp.CurrentFireMode).Translate(),
                    defaultDesc = "AMC_Standalone_FireMode_Desc".Translate(),
                    icon = FireModeIcon(comp.CurrentFireMode),
                    action = comp.ToggleFireMode,
                };
            }

            if (comp.AvailableAimModes.Count > 1)
            {
                yield return new Command_Action
                {
                    defaultLabel = ("AMC_Standalone_AimMode_" + comp.CurrentAimMode).Translate(),
                    defaultDesc = "AMC_Standalone_AimMode_Desc".Translate(),
                    icon = AimModeIcon(comp.CurrentAimMode),
                    action = comp.ToggleAimMode,
                };
            }
        }

        /// <summary>
        /// True when the player controls the turret: it is the player's, or a colonist mans it, and nobody who is not a
        /// colonist mans it (vanilla's rule for a turret's force-attack and hold-fire commands).
        /// </summary>
        public static bool PlayerControlled(Building_TurretGunCE turret)
        {
            Pawn gunner = turret.MannableComp?.ManningPawn;
            if (gunner != null && gunner.Faction != Faction.OfPlayer)
            {
                return false;
            }

            return turret.Faction == Faction.OfPlayer || gunner != null;
        }

        // The icon of each mode (placeholders until drawn; listed in DevTools/placeholders/placeholders.txt).
        private static Texture2D FireModeIcon(FireMode mode)
        {
            switch (mode)
            {
                case FireMode.BurstFire:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_FireMode_Burst");
                case FireMode.SingleFire:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_FireMode_Single");
                default:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_FireMode_Auto");
            }
        }

        private static Texture2D AimModeIcon(AimMode mode)
        {
            switch (mode)
            {
                case AimMode.Snapshot:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_AimMode_Snapshot");
                case AimMode.SuppressFire:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_AimMode_Suppress");
                default:
                    return ContentFinder<Texture2D>.Get("UI/Buttons/AMC_AimMode_Aimed");
            }
        }
    }
}
