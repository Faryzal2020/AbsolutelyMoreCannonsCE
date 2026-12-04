using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that explodes where it lands. The explosion itself is applied from phase 2's firing task on; the
    /// members here are the ones shared code reads or overrides.
    /// </summary>
    public class ProjectileCE_Explosive : ProjectileCE
    {
        /// <summary>
        /// Ticks left before a projectile that has landed with a delayed fuse explodes; 0 when no countdown is running.
        /// The kernel has no delayed fuse yet, so this stays 0.
        /// </summary>
        public int ticksToDetonation;

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref ticksToDetonation, "ticksToDetonation");
        }
    }
}
