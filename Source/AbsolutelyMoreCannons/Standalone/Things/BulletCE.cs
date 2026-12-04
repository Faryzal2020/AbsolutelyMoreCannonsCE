using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A projectile that damages what it hits: the def's damage def and amount, applied on impact.</summary>
    public class BulletCE : ProjectileCE
    {
        public override void Impact(Thing hitThing)
        {
            DamageHitThing(hitThing);
            base.Impact(hitThing);
        }
    }
}
