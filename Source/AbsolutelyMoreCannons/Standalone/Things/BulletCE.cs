using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that damages what it hits: the def's damage def and amount, applied on impact as vanilla's bullet
    /// applies it (<see cref="ProjectileCE.DamageHitThing"/>: the miss sound and fleck when it hit nothing), then the
    /// round's secondary damage on the same thing (<see cref="ProjectileCE.ApplySecondaryDamage"/>), then its explosions
    /// (<see cref="ProjectileCE.ExplodeOnImpact"/>: its own when it has an <c>explosionRadius</c>, its explosive comp's
    /// when it has one: the APHE and SAP shells). An overhead shell (five AMC defs) that came down on nothing it was
    /// aimed at strikes the one thing in its landing cell (<see cref="ProjectileCE.LandingCellThing"/>: a building, else a
    /// pawn), unless a shield stopped it.
    /// </summary>
    public class BulletCE : ProjectileCE
    {
        public override void Impact(Thing hitThing)
        {
            Thing struck = hitThing;
            if (struck == null && overhead && !ImpactBlockedByShield)
            {
                struck = LandingCellThing(Position, Map);
            }

            DamageWorker.DamageResult result = DamageHitThing(struck);
            ApplySecondaryDamage(struck, result);
            ExplodeOnImpact(struck);
            base.Impact(struck);
        }
    }
}
