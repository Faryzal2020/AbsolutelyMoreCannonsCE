using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Prioritize closest on the kernel's turret: the decisions are <see cref="CompTurretPrioritizeClosest"/>'s (its cone,
    /// cost, commitment and switch rules); this class says when it decides and tells it about each shot.
    /// </summary>
    public static class PrioritizeClosestGlue
    {
        /// <summary>
        /// True when the comp chooses the turret's target: the turret is spawned, no target is forced, the comp is on and
        /// not locked by spray discipline (<see cref="CompTurretPrioritizeClosest.IsEffectivelyActive"/>), no burst is
        /// running and the gun is not in Suppress Fire (<see cref="FeatureGate.Suppressing"/>).
        /// </summary>
        public static bool Deciding(Building_TurretGunCE turret, out CompTurretPrioritizeClosest comp, out Verb verb)
        {
            comp = null;
            verb = null;
            if (turret == null || !turret.Spawned || turret.Map == null || turret.HasForcedTarget || turret.HasWorldTarget)
            {
                return false;
            }

            comp = turret.TryGetComp<CompTurretPrioritizeClosest>();
            if (comp == null || !comp.IsEffectivelyActive)
            {
                return false;
            }

            verb = turret.AttackVerb;
            return verb != null && verb.state != VerbState.Bursting && !FeatureGate.Suppressing(turret);
        }

        /// <summary>
        /// When the comp decides (<see cref="Deciding"/>), sets <paramref name="target"/> to its choice between bursts given
        /// the turret's last target <paramref name="current"/> (<see cref="CompTurretPrioritizeClosest.TryEvaluateSmartTarget"/>:
        /// stay while committed, switch to a cheaper target in the focus cone, or the cheapest in the widening cone when
        /// there is none), or to <see cref="LocalTargetInfo.Invalid"/> when it chooses nothing or the gun cannot fire, and
        /// returns true. Returns false when it does not decide.
        /// </summary>
        public static bool TryChoose(Building_TurretGunCE turret, LocalTargetInfo current, out LocalTargetInfo target)
        {
            target = LocalTargetInfo.Invalid;
            if (!Deciding(turret, out CompTurretPrioritizeClosest comp, out Verb verb))
            {
                return false;
            }

            if (verb.Available() && comp.TryEvaluateSmartTarget(turret, verb, current, out LocalTargetInfo chosen, out _))
            {
                target = chosen;
            }

            return true;
        }

        /// <summary>
        /// After a shot the turret fired: tells an active comp the shot was fired at the verb's target, which starts the
        /// commitment to it (<see cref="CompTurretPrioritizeClosest.Notify_ShotFiredAt"/>).
        /// </summary>
        public static void NotifyShot(Verb_LaunchProjectileCE verb)
        {
            Building_TurretGunCE turret = verb?.Turret;
            if (turret == null || !turret.Spawned)
            {
                return;
            }

            CompTurretPrioritizeClosest comp = turret.TryGetComp<CompTurretPrioritizeClosest>();
            if (comp != null && comp.IsEffectivelyActive)
            {
                comp.Notify_ShotFiredAt(turret, verb.ShotTarget);
            }
        }
    }
}
