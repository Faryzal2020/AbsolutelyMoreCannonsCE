using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's projectile-launching verb, on vanilla's <see cref="Verb_LaunchProjectile"/>. Ammunition use, the
    /// projectile taken from the loaded ammo and the spread model come in later tasks. It declares its own
    /// <c>TryCastShot</c>, <c>WarmupComplete</c>, <c>Reset</c>, <c>TryStartCastOn</c> and <c>CanHitTarget</c> (each runs
    /// vanilla's) so that the patches shared code applies to "the backend verb's" methods land on kernel verbs only, as
    /// they land on CE's verbs only in the CE build, rather than on vanilla's methods, which every pawn's gun runs.
    /// </summary>
    public class Verb_LaunchProjectileCE : Verb_LaunchProjectile
    {
        /// <summary>Shots fired so far in the current burst (0 before the first shot).</summary>
        protected int numShotsFired;

        public override bool TryStartCastOn(LocalTargetInfo castTarg, LocalTargetInfo destTarg, bool surpriseAttack = false,
            bool canHitNonTargetPawns = true, bool preventFriendlyFire = false, bool nonInterruptingSelfCast = false)
        {
            return base.TryStartCastOn(castTarg, destTarg, surpriseAttack, canHitNonTargetPawns, preventFriendlyFire, nonInterruptingSelfCast);
        }

        public override bool CanHitTarget(LocalTargetInfo targ)
        {
            return base.CanHitTarget(targ);
        }

        public override void WarmupComplete()
        {
            numShotsFired = 0;
            base.WarmupComplete();
        }

        protected override bool TryCastShot()
        {
            bool fired = base.TryCastShot();
            if (fired)
            {
                numShotsFired++;
            }

            return fired;
        }

        public override void Reset()
        {
            base.Reset();
            numShotsFired = 0;
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref numShotsFired, "numShotsFired");
        }
    }
}
