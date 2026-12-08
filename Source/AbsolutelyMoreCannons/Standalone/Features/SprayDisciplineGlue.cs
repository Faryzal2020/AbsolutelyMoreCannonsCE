using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Spray discipline ("Continuous Firing") on the kernel's turret: while enemies stand in a narrow cone around the
    /// gun's aim, the gunner holds the trigger and walks the burst across them. The toggle, the shot counts, the cone,
    /// the ineffective-target window and the ignore list are <see cref="CompTurretSprayDiscipline"/>'s (its numbers come
    /// from its props and the def's <see cref="TurretSprayDisciplineExtension"/>); this class decides, before and after each
    /// shot, what the burst does, as AMC's Combat Extended code decides it (BackendCE's spray-discipline patches on the
    /// verb's <c>TryCastShot</c> and the turret's target validator). The two copies are deliberate (phase 4 plan,
    /// decision 2). Nothing is kept here: the state is the comp's (saved: the toggle and the shot count; not saved: the
    /// ignore list and the health window, rebuilt by firing) and the verb's (vanilla saves its target and shots left).
    /// </summary>
    public static class SprayDisciplineGlue
    {
        /// <summary>
        /// The shots left the trigger hold puts back into the burst (<see cref="AfterShot"/>). Combat Extended mode uses
        /// the same number, fixed in AMC's CE-mode patch (no def field or setting).
        /// </summary>
        public const int HoldShots = 10;

        /// <summary>The shots left at or below which the trigger hold tops the burst up (CE mode's number, as above).</summary>
        public const int TopUpAtOrBelow = 2;

        /// <summary>
        /// Before a shot (<see cref="ShotHooks.BeforeShot"/>, ahead of preserve ammo): true lets it go on. When spray
        /// discipline is on (<see cref="Active"/>) and the turret has a forced target (the player's force-attack order),
        /// the forced target wins (<see cref="ForcedTargetAllowsShot"/>): the shot goes on only when it is at the forced
        /// target and a shot at it is possible, else the trigger is released; nothing here moves the burst or touches the
        /// turret's target then. Otherwise, when the shot's target is dead or gone, downed, on the comp's ignore list
        /// or out of the gun's sight, the shot and the rest of the burst go to the next standing hostile in the cone
        /// (<see cref="CompTurretSprayDiscipline.TryGetNextConeTarget"/>: the verb's and the turret's target both) and
        /// true is returned. With none in the cone the trigger is released: no shots left, the comp's shot count reset, and
        /// false, which ends the burst before any round is taken; for an ignored target the turret is also pointed at the
        /// best target outside the cone (<see cref="CompTurretSprayDiscipline.TryFindBestTargetOutsideCone"/>) or, when
        /// there is none, its target is cleared.
        /// </summary>
        public static bool BeforeShot(Verb_LaunchProjectileCE verb)
        {
            if (!Active(verb, out Building_TurretGunCE turret, out CompTurretSprayDiscipline comp))
            {
                return true;
            }

            LocalTargetInfo target = verb.ShotTarget;
            bool gone = !target.IsValid || target.ThingDestroyed
                        || (target.HasThing && (target.Thing == null || !target.Thing.Spawned))
                        || (target.Pawn != null && target.Pawn.Dead);
            if (turret.HasForcedTarget)
            {
                return ForcedTargetAllowsShot(verb, turret, comp, target, gone);
            }

            bool downed = !gone && target.Pawn != null && target.Pawn.Downed;
            bool ignored = !gone && !downed && target.HasThing && comp.IsTargetIgnoredAsIneffective(target.Thing);
            bool unseen = !gone && !downed && !ignored && !comp.CanHitTargetWithLoS(verb, target);
            if (!gone && !downed && !ignored && !unseen)
            {
                return true;
            }

            string why = gone ? "target dead or gone" : downed ? "target downed" : ignored ? "target ignored as ineffective" : "line of sight lost";
            if (comp.TryGetNextConeTarget(verb, target, out LocalTargetInfo next))
            {
                SwitchTo(verb, turret, next);
                comp.ResetShotCount();
                Log(turret, $"before the shot ({why}): switched mid-burst to {Label(next)}");
                return true;
            }

            verb.BurstShotsLeft = 0;
            comp.ResetShotCount();
            if (ignored)
            {
                if (comp.TryFindBestTargetOutsideCone(verb, target, out LocalTargetInfo outside))
                {
                    SwitchTo(verb, turret, outside);
                }
                else
                {
                    turret.ResetCurrentTarget();
                }
            }

            Log(turret, $"before the shot ({why}): no standing hostile in the cone, trigger released");
            return false;
        }

        /// <summary>
        /// After a shot the turret fired (<see cref="ShotHooks.AfterShot"/>, after prioritize closest's notice), when
        /// spray discipline is on (<see cref="Active"/>): the comp counts the shot. While the turret has a forced target the
        /// burst is never moved: a shot that was not at the forced target releases the trigger (the burst ends on this
        /// shot), and a shot at it goes straight to the trigger hold below (the ineffective-target check exempts a forced
        /// target). Otherwise a target that has lost too little
        /// health over the comp's window (<see cref="CompTurretSprayDiscipline.CheckAndMarkCurrentTargetIneffective"/>)
        /// goes on its ignore list and the burst moves to the next target in the cone, or, with none, the trigger is
        /// released and the turret pointed at the best target outside the cone or its target cleared. Otherwise, when
        /// the target fell or took the comp's quota of shots (<see cref="CompTurretSprayDiscipline.ShotsPerTarget"/>),
        /// the burst moves to the next target in the cone if there is one. Then the trigger hold: while a standing
        /// hostile is in the cone around the (new) target the shots left go back up to <see cref="HoldShots"/> whenever
        /// they are <see cref="TopUpAtOrBelow"/> or fewer; with none the burst ends on this shot. The verb still checks
        /// its magazine before every shot, so a held burst ends when the magazine does.
        /// </summary>
        public static void AfterShot(Verb_LaunchProjectileCE verb)
        {
            if (!Active(verb, out Building_TurretGunCE turret, out CompTurretSprayDiscipline comp))
            {
                return;
            }

            LocalTargetInfo target = verb.ShotTarget;
            comp.Notify_ShotFired(target);
            bool forced = turret.HasForcedTarget;
            if (forced && target != turret.ForcedTarget)
            {
                Release(verb, comp);
                Log(turret, $"forced target {Label(turret.ForcedTarget)} is not the burst's target: trigger released");
                return;
            }

            if (comp.CheckAndMarkCurrentTargetIneffective(target, out float drop, out int shots, out float seconds, out float ignoreSeconds))
            {
                string why = $"ineffective: {shots} shots in {seconds:F1} s took {drop:F1}% health, ignored for {ignoreSeconds:F0} s";
                if (comp.TryGetNextConeTarget(verb, target, out LocalTargetInfo nextInCone))
                {
                    SwitchTo(verb, turret, nextInCone);
                    comp.ResetShotCount();
                    Log(turret, $"{why}: switched mid-burst to {Label(nextInCone)}");
                }
                else
                {
                    verb.BurstShotsLeft = 0;
                    comp.ResetShotCount();
                    if (comp.TryFindBestTargetOutsideCone(verb, target, out LocalTargetInfo outside))
                    {
                        SwitchTo(verb, turret, outside);
                        Log(turret, $"{why}: trigger released, turning to {Label(outside)} outside the cone");
                    }
                    else
                    {
                        turret.ResetCurrentTarget();
                        Log(turret, $"{why}: trigger released, no other target");
                    }

                    return;
                }
            }
            else if (!forced)
            {
                bool fell = target.Pawn != null && (target.Pawn.Dead || target.Pawn.Downed);
                if ((fell || comp.shotsFiredAtCurrentTarget >= comp.ShotsPerTarget)
                    && comp.TryGetNextConeTarget(verb, target, out LocalTargetInfo next))
                {
                    SwitchTo(verb, turret, next);
                    comp.ResetShotCount();
                    Log(turret, $"switched mid-burst to {Label(next)} ({(fell ? "target fell" : "quota reached")})");
                }
            }

            if (comp.EvaluateCone(verb, verb.ShotTarget).ValidInConeCount > 0)
            {
                if (verb.BurstShotsLeft <= TopUpAtOrBelow)
                {
                    verb.BurstShotsLeft = HoldShots;
                }
            }
            else if (verb.BurstShotsLeft > 0)
            {
                verb.BurstShotsLeft = 0;
                Log(turret, "no standing hostile in the cone: trigger released");
            }
        }

        /// <summary>
        /// The forced-target rule before a shot (the owner's decision of 2026-12-06, the same rule as AMC's CE-mode patch):
        /// while the turret has a forced target, continuous firing never moves the burst to another target and never
        /// clears or replaces the turret's target. The shot goes on (true) when it is at the forced target and a shot at it
        /// is possible: the target is not gone or dead, and is in the gun's sight (<see
        /// cref="CompTurretSprayDiscipline.CanHitTargetWithLoS"/>); a downed forced target is shot at, as vanilla keeps
        /// shooting a forced downed pawn. Otherwise the trigger is released (<see cref="Release"/>) and false ends the burst
        /// before any round is taken: when the forced target cannot be shot, and when it is not the burst's target (a
        /// force-attack order given during a burst), so the turret goes to the forced target under its ordinary rules
        /// (pause, warm-up, aim). The trigger hold after the shot is unchanged.
        /// </summary>
        private static bool ForcedTargetAllowsShot(Verb_LaunchProjectileCE verb, Building_TurretGunCE turret, CompTurretSprayDiscipline comp, LocalTargetInfo target, bool gone)
        {
            LocalTargetInfo forced = turret.ForcedTarget;
            if (target != forced)
            {
                Release(verb, comp);
                Log(turret, $"before the shot: forced target {Label(forced)} is not the burst's target, trigger released");
                return false;
            }

            if (!gone && comp.CanHitTargetWithLoS(verb, target))
            {
                return true;
            }

            Release(verb, comp);
            Log(turret, $"before the shot: forced target {Label(forced)} cannot be shot ({(gone ? "dead or gone" : "line of sight lost")}), trigger released");
            return false;
        }

        // Releases the trigger: no shots left in the burst and the comp's shot count reset (the burst's target and the
        // turret's are left as they are).
        private static void Release(Verb_LaunchProjectileCE verb, CompTurretSprayDiscipline comp)
        {
            verb.BurstShotsLeft = 0;
            comp.ResetShotCount();
        }

        /// <summary>
        /// Whether <paramref name="thing"/> is on <paramref name="turret"/>'s spray-discipline ignore list now
        /// (<see cref="CompTurretSprayDiscipline.IsTargetIgnoredAsIneffective"/>: false when the toggle is off, for the
        /// forced target, and once the entry has expired or the target was hurt by something else or the ammo changed).
        /// The kernel's target search leaves such a thing out, so it takes the next best target.
        /// </summary>
        public static bool Ignored(Building_TurretGunCE turret, Thing thing)
        {
            CompTurretSprayDiscipline comp = turret?.TryGetComp<CompTurretSprayDiscipline>();
            return comp != null && comp.IsTargetIgnoredAsIneffective(thing);
        }

        /// <summary>
        /// True when spray discipline acts on this shot: the verb's turret is spawned, has the comp, the comp is on, and
        /// the gun is not in Suppress Fire (<see cref="FeatureGate.Suppressing"/>).
        /// </summary>
        private static bool Active(Verb_LaunchProjectileCE verb, out Building_TurretGunCE turret, out CompTurretSprayDiscipline comp)
        {
            turret = verb?.Turret;
            comp = turret?.TryGetComp<CompTurretSprayDiscipline>();
            return turret != null && turret.Spawned && !turret.HasWorldTarget && comp != null && comp.sprayDisciplineEnabled && !FeatureGate.Suppressing(turret);
        }

        // The rest of the burst goes to `target`: the verb's target and the turret's.
        private static void SwitchTo(Verb_LaunchProjectileCE verb, Building_TurretGunCE turret, LocalTargetInfo target)
        {
            verb.ShotTarget = target;
            turret.SetCurrentTarget(target);
        }

        private static string Label(LocalTargetInfo target) =>
            target.HasThing ? $"{target.Thing.LabelCap} @ {target.Cell}" : target.Cell.ToString();

        private static void Log(Building_TurretGunCE turret, string what)
        {
            if (TurretBarrelAnimationMod.settings?.logTurretTarget == true)
            {
                AMCLogger.LogTurretTarget($"[Continuous Firing] {turret.LabelCap} @ {turret.Position}: {what}");
            }
        }
    }
}
