using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Full auto (the plan's Item 4): a burst that keeps firing while the same target stays valid, the line of fire is
    /// clear and the magazine has rounds. Before each shot it ends the burst when the target is dead, downed, gone or out
    /// of sight. Continuous Firing keeps priority: while spray discipline is on, this step does nothing and spray
    /// discipline decides which target each shot takes.
    /// </summary>
    public static class FullAutoGlue
    {
        /// <summary>Before a shot: false ends the full-auto burst (the shot is refused before a round is taken).</summary>
        public static bool BeforeShot(Verb_LaunchProjectileCE verb)
        {
            if (!Active(verb, out Building_TurretGunCE turret, out TurretFireModesExtension ext))
            {
                return true;
            }

            LocalTargetInfo target = verb.ShotTarget;
            if (!target.IsValid)
            {
                return false;
            }

            if (target.HasThing)
            {
                Thing thing = target.Thing;
                if (thing == null || thing.Destroyed || !thing.Spawned || thing.Map != verb.caster.Map)
                {
                    return false;
                }

                if (thing is Pawn pawn && (pawn.Dead || pawn.Downed))
                {
                    return false;
                }
            }

            return verb.CanHitTarget(target);
        }

        /// <summary>After a full-auto shot: counts it for the growing spread.</summary>
        public static void AfterShot(Verb_LaunchProjectileCE verb)
        {
            if (Active(verb, out _, out _))
            {
                verb.CountFullAutoShot();
            }
        }

        private static bool Active(Verb_LaunchProjectileCE verb, out Building_TurretGunCE turret,
            out TurretFireModesExtension extension)
        {
            turret = verb?.Turret;
            extension = verb?.EquipmentSource?.def?.GetModExtension<TurretFireModesExtension>();
            if (turret == null || extension == null)
            {
                return false;
            }

            CompFireModes modes = verb.EquipmentSource?.GetComp<CompFireModes>();
            if (modes?.CurrentFireMode != FireMode.FullAuto)
            {
                return false;
            }

            // Continuous Firing wins: while it is on, full auto has no target of its own and no spread count.
            CompTurretSprayDiscipline spray = turret.TryGetComp<CompTurretSprayDiscipline>();
            return spray == null || !spray.sprayDisciplineEnabled || FeatureGate.Suppressing(turret);
        }
    }
}
