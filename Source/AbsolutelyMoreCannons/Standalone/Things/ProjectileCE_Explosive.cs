using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that explodes where it lands (R-CE 4): its explosions (<see cref="ProjectileCE.ExplodeOnImpact"/>:
    /// its own, of the def's <c>explosionRadius</c>, damage def and amount; then its explosive comp's, when it has one),
    /// at the impact cell, which the kernel's flight puts on the thing it hit, on the ground where its flight came down,
    /// or, for a wall, in the cell before the wall. It deals no hit damage of its own, as with Combat Extended; with a
    /// radius of 0 and no explosive comp (no AMC def since phase 5 Task 13) it damages what it hits as a bullet does,
    /// secondary damage included.
    /// </summary>
    public class ProjectileCE_Explosive : ProjectileCE
    {
        /// <summary>
        /// Ticks left before a projectile that has landed with a delayed fuse explodes; 0 when no countdown is running.
        /// The kernel has no delayed fuse (no AMC def sets <c>explosionDelay</c>), so this stays 0.
        /// </summary>
        public int ticksToDetonation;

        public override void Impact(Thing hitThing)
        {
            if (def.projectile.explosionRadius <= 0f && GetComp<CompExplosiveCE>() == null)
            {
                DamageWorker.DamageResult result = DamageHitThing(hitThing);
                ApplySecondaryDamage(hitThing, result);
            }

            ExplodeOnImpact(hitThing);
            base.Impact(hitThing);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref ticksToDetonation, "ticksToDetonation");
        }
    }
}
