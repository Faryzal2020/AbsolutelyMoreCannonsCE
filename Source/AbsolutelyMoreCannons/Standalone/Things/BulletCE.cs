using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that damages what it hits: the def's damage def and amount, applied on impact as vanilla's bullet
    /// applies it (<see cref="ProjectileCE.DamageHitThing"/>: the miss sound and fleck when it hit nothing).
    /// </summary>
    public class BulletCE : ProjectileCE
    {
        public override void Impact(Thing hitThing)
        {
            DamageHitThing(hitThing);
            base.Impact(hitThing);
        }
    }
}
