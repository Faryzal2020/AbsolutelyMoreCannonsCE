using System.Collections.Generic;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Saves the ids of AMC's live explosions (the plan's TODO 139). Vanilla's explosion spreads over several ticks; a
    /// save in the middle of it used to lose <see cref="KernelExplosions.IsKernel"/>'s mark, so the remaining cells took
    /// vanilla's Wall and building factors. The ids are saved and restored with the map; entries whose explosion is gone
    /// are dropped when the map is saved.
    /// </summary>
    public class MapComponent_AMCExplosions : MapComponent
    {
        private HashSet<int> marked = new HashSet<int>();

        public MapComponent_AMCExplosions(Map map) : base(map)
        {
        }

        public bool IsMarked(int thingID) => marked.Contains(thingID);

        public void Mark(int thingID) => marked.Add(thingID);

        public override void ExposeData()
        {
            base.ExposeData();
            List<int> ids = null;
            if (Scribe.mode == LoadSaveMode.Saving)
            {
                ids = new List<int>();
                foreach (Thing thing in map.listerThings.AllThings)
                {
                    if (thing is Explosion && marked.Contains(thing.thingIDNumber))
                    {
                        ids.Add(thing.thingIDNumber);
                    }
                }
            }

            Scribe_Collections.Look(ref ids, "amcKernelExplosionIds", LookMode.Value);
            if (Scribe.mode == LoadSaveMode.PostLoadInit)
            {
                marked = ids != null ? new HashSet<int>(ids) : new HashSet<int>();
            }
        }
    }
}
