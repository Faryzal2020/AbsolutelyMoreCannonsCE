using System.Linq;
using LudeonTK;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Dev-mode actions (Debug actions menu, category "AMC Standalone") that run the magazine's real code paths on the
    /// selected kernel turrets, for testing before colonists and autoloaders reload. The scenario scripts reach them
    /// through the test harness's select and debug_action commands.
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
                    Messages.Message($"{turret.LabelCap}: no stack of {selected?.label ?? "ammo"} on the map", MessageTypeDefOf.RejectInput, false);
                    continue;
                }

                comp.LoadAmmo(stack);
            }
        }

        /// <summary>Deconstructs each selected turret at once (the Destroy(Deconstruct) a finished deconstruction runs).</summary>
        [DebugAction(Category, "Deconstruct selected turrets", allowedGameStates = AllowedGameStates.PlayingOnMap)]
        private static void DeconstructSelectedTurrets()
        {
            foreach (Building_TurretGunCE turret in SelectedTurrets())
            {
                turret.Destroy(DestroyMode.Deconstruct);
            }
        }

        private static Building_TurretGunCE[] SelectedTurrets() =>
            Find.Selector.SelectedObjectsListForReading.OfType<Building_TurretGunCE>().Where(t => t.Spawned).ToArray();
    }
}
