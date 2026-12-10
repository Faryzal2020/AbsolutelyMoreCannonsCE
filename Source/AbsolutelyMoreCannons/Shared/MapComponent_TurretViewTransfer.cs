using System.Collections.Generic;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Per-map lookup of the turrets that carry <see cref="CompTurretViewTransfer"/>: their footprint cells and their
    /// interaction cells. The sight patches used to walk every artificial building on the map for each
    /// <c>GenSight.LineOfSight</c> call (pawns included); with every AMC turret carrying the comp that would be far too
    /// much. The comp registers itself in <c>PostSpawnSetup</c> and removes itself in <c>PostDeSpawn</c>; after a load the
    /// map is rebuilt from the spawned things on the first query.
    /// </summary>
    public class MapComponent_TurretViewTransfer : MapComponent
    {
        private Dictionary<IntVec3, Building> byCell;

        public MapComponent_TurretViewTransfer(Map map) : base(map)
        {
        }

        public void Register(Building building)
        {
            if (building == null || !building.Spawned || building.Map != map)
            {
                return;
            }

            EnsureBuilt();
            foreach (IntVec3 cell in CellsOf(building))
            {
                byCell[cell] = building;
            }
        }

        public void Unregister(Building building)
        {
            if (building == null || byCell == null)
            {
                return;
            }

            List<IntVec3> remove = null;
            foreach (KeyValuePair<IntVec3, Building> pair in byCell)
            {
                if (pair.Value == building)
                {
                    (remove ??= new List<IntVec3>()).Add(pair.Key);
                }
            }

            if (remove != null)
            {
                for (int i = 0; i < remove.Count; i++)
                {
                    byCell.Remove(remove[i]);
                }
            }
        }

        /// <summary>The turret whose footprint or interaction cell is <paramref name="cell"/>, or null.</summary>
        public Building TurretAt(IntVec3 cell)
        {
            EnsureBuilt();
            return byCell.TryGetValue(cell, out Building building) ? building : null;
        }

        public override void ExposeData()
        {
            base.ExposeData();
            // Rebuilt from the spawned things on the first query after a load.
            byCell = null;
        }

        private void EnsureBuilt()
        {
            if (byCell != null)
            {
                return;
            }

            byCell = new Dictionary<IntVec3, Building>();
            List<Thing> buildings = map.listerThings.ThingsInGroup(ThingRequestGroup.BuildingArtificial);
            for (int i = 0; i < buildings.Count; i++)
            {
                if (buildings[i] is Building building && building.GetComp<CompTurretViewTransfer>() != null)
                {
                    foreach (IntVec3 cell in CellsOf(building))
                    {
                        byCell[cell] = building;
                    }
                }
            }
        }

        private static IEnumerable<IntVec3> CellsOf(Building building)
        {
            foreach (IntVec3 cell in building.OccupiedRect())
            {
                yield return cell;
            }

            if (building.def.hasInteractionCell)
            {
                yield return building.InteractionCell;
            }
        }
    }
}
