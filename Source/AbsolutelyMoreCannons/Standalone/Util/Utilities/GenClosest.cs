using System.Collections.Generic;
using Verse;

namespace AbsolutelyMoreCannons.Standalone.Utilities
{
    /// <summary>Proximity queries for shared code.</summary>
    public static class GenClosest
    {
        /// <summary>Spawned pawns on <paramref name="map"/> within <paramref name="range"/> cells of <paramref name="cell"/>.</summary>
        public static IEnumerable<Pawn> PawnsInRange(this IntVec3 cell, Map map, float range)
        {
            if (map == null)
            {
                yield break;
            }

            float rangeSquared = range * range;
            IReadOnlyList<Pawn> pawns = map.mapPawns.AllPawnsSpawned;
            for (int i = 0; i < pawns.Count; i++)
            {
                Pawn pawn = pawns[i];
                if ((pawn.Position - cell).LengthHorizontalSquared <= rangeSquared)
                {
                    yield return pawn;
                }
            }
        }
    }
}
