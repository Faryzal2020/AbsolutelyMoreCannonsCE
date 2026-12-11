using System.Linq;
using LudeonTK;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A dev-mode action (Debug actions menu, category "AMC Standalone") that runs the magazine's load on the selected
    /// kernel turrets without a pawn, for testing a load no colonist could make (a walled-in turret). The scenario
    /// scripts reach it through the test harness's select and debug_action commands.
    /// </summary>
    internal static class AmmoDebugActions
    {
        private const string Category = "AMC Standalone";

        /// <summary>
        /// Loads the stack of each selected turret's selected ammo nearest to it into its magazine
        /// (<see cref="CompAmmoUser.LoadAmmo"/>).
        /// </summary>
        [DebugAction(Category, "Load selected ammo from nearest stack", allowedGameStates = AllowedGameStates.PlayingOnMap)]
        private static void LoadSelectedAmmo()
        {
            foreach (Building_TurretGunCE turret in SelectedTurrets())
            {
                CompAmmoUser comp = turret.CompAmmo;
                AmmoDef selected = comp?.SelectedAmmo;
                Thing stack = selected == null
                    ? null
                    : turret.Map.listerThings.ThingsOfDef(selected)
                        .Where(t => t.Spawned)
                        .OrderBy(t => t.Position.DistanceToSquared(turret.Position))
                        .FirstOrDefault();
                if (stack == null)
                {
                    Messages.Message("AMC_Standalone_DevNoStack".TranslateExact(turret.LabelCap, selected?.label ?? "AMC_Standalone_DevNoStackAmmo".Translate().ToString()), MessageTypeDefOf.RejectInput, false);
                    continue;
                }

                comp.LoadAmmo(stack);
            }
        }

        private static Building_TurretGunCE[] SelectedTurrets() =>
            Find.Selector.SelectedObjectsListForReading.OfType<Building_TurretGunCE>().Where(t => t.Spawned).ToArray();
    }
}
