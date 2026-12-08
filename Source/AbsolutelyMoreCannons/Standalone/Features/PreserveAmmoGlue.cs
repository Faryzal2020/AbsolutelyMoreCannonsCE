using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Preserve ammo on the kernel's turret: a burst stops wasting rounds on a target that has gone down. The toggle and
    /// its default are <see cref="CompTurretPreserveAmmo"/>'s (or, without the comp, the def's
    /// <see cref="TurretPreserveAmmoExtension"/>); the decision is made here, before each shot, as AMC's Combat
    /// Extended code makes it (BackendCE's preserve-ammo patch, which leans on CE's mid-burst retarget for the
    /// redirect; this class has its own, <see cref="TryRetargetNearLine"/>). The two copies are deliberate (phase 4
    /// plan, decision 2).
    /// </summary>
    public static class PreserveAmmoGlue
    {
        /// <summary>
        /// How far from the line between the turret and its downed target, in cells, a standing hostile may be to take
        /// the rest of the burst. 3 is the radius Combat Extended's mid-burst retarget passes to its search (a fixed
        /// number in its code, no setting or def field; AMC's CE-mode patch reads no number of its own); CE's effective
        /// reach between the turret and the target is narrower, about 1 + 3/L cells (docs/TODO.md 57).
        /// </summary>
        public const float RetargetRadius = 3f;

        /// <summary>
        /// Before a shot (<see cref="ShotHooks.BeforeShot"/>): true lets it go on. When preserve ammo is on
        /// (<see cref="Enabled"/>), the gun is not in Suppress Fire (<see cref="FeatureGate.Suppressing"/>) and the
        /// shot's target is a downed pawn: if the target went down during this burst (a shot of it has been fired) and
        /// <see cref="TryRetargetNearLine"/> finds a standing hostile near the line of fire, the shot and the rest of the
        /// burst go to it (the verb's and the turret's target both; a top without a traverse speed turned to face it, a NonSnap
        /// top left to the traverse, which turns it there when the turret tracks mid-burst) and true is returned;
        /// otherwise false, which aborts the shot before any round is taken (the verb then ends the burst and the turret
        /// starts its cooldown). A burst that begins at a downed pawn (a forced target) is aborted at its first shot and
        /// never redirected, as with Combat Extended, whose retarget does not act on a target that was already down
        /// when it was first shot at. A redirect leaves the turret's forced target (<c>ForcedTarget</c>) as it is; the
        /// turret's current target (and the verb's) moves to the new pawn for the rest of the burst.
        /// </summary>
        public static bool BeforeShot(Verb_LaunchProjectileCE verb)
        {
            Building_TurretGunCE turret = verb?.Turret;
            if (turret == null || !turret.Spawned || turret.HasWorldTarget || !Enabled(turret) || FeatureGate.Suppressing(turret))
            {
                return true;
            }

            Pawn target = verb.ShotTarget.Pawn;
            if (target == null || !target.Downed)
            {
                return true;
            }

            if (verb.ShotsFiredThisBurst > 0 && TryRetargetNearLine(verb, out Thing next))
            {
                var redirected = new LocalTargetInfo(next);
                verb.ShotTarget = redirected;
                turret.SetCurrentTarget(redirected);
                if (!turret.NonSnap)
                {
                    // A top without a traverse speed faces the new target at once (vanilla does not turn it during a
                    // burst); a NonSnap top turns to it at its speed when the turret tracks mid-burst, else stays.
                    turret.NonSnapTurretRot = (next.DrawPos - turret.DrawPos).AngleFlat();
                }
                if (TurretBarrelAnimationMod.settings?.logTurretTarget == true)
                {
                    AMCLogger.LogTurretTarget($"[Preserve Ammo] {turret.LabelCap} @ {turret.Position} redirected its burst from downed {target.LabelCap} to {next.LabelCap}");
                }

                return true;
            }

            if (TurretBarrelAnimationMod.settings?.logTurretTarget == true)
            {
                AMCLogger.LogTurretTarget($"[Preserve Ammo] {turret.LabelCap} @ {turret.Position} aborted shot on downed target ({target.LabelCap})");
            }

            return false;
        }

        /// <summary>
        /// Whether preserve ammo is on for <paramref name="turret"/>: its comp's flag, or without the comp the def's
        /// extension default (false when it has neither).
        /// </summary>
        public static bool Enabled(Building_TurretGunCE turret)
        {
            CompTurretPreserveAmmo comp = turret?.TryGetComp<CompTurretPreserveAmmo>();
            if (comp != null)
            {
                return comp.preserveAmmo;
            }

            return turret?.def.GetModExtension<TurretPreserveAmmoExtension>()?.defaultPreserveAmmo ?? false;
        }

        /// <summary>
        /// Finds another target for the rest of a burst whose target (the verb's <c>ShotTarget</c>, a pawn) has gone
        /// down: a spawned pawn of the downed pawn's faction, standing (not downed or dead), hostile to the turret,
        /// not behind the turret (its projection on the line from the turret's cell to the downed pawn's cell is not
        /// negative, as with Combat Extended), within <see cref="RetargetRadius"/> cells of the segment from the
        /// turret to the downed pawn (past the downed pawn: within that distance of it), accepted by
        /// <see cref="TurretTargeting.IsValid"/>, and with a shot line from the turret (range not counted). Of these,
        /// the one nearest the downed pawn. Returns false, with <paramref name="next"/> null, when there is none.
        /// </summary>
        public static bool TryRetargetNearLine(Verb_LaunchProjectileCE verb, out Thing next)
        {
            next = null;
            Building_TurretGunCE turret = verb?.Turret;
            Pawn old = verb?.ShotTarget.Pawn;
            if (turret == null || !turret.Spawned || old == null || old.Faction == null || old.Map != turret.Map)
            {
                return false;
            }

            Vector3 from = turret.Position.ToVector3Shifted();
            Vector3 to = old.Position.ToVector3Shifted();
            float bestDistSq = float.MaxValue;
            foreach (Pawn pawn in turret.Map.mapPawns.SpawnedPawnsInFaction(old.Faction))
            {
                if (pawn == old || pawn.Downed || pawn.Dead || !pawn.HostileTo(turret))
                {
                    continue;
                }

                Vector3 at = pawn.Position.ToVector3Shifted();
                if (Vector3.Dot((at - from).Yto0(), (to - from).Yto0()) < 0f || DistanceToSegment(at, from, to) > RetargetRadius)
                {
                    continue;
                }

                float distSq = (pawn.Position - old.Position).LengthHorizontalSquared;
                if (distSq >= bestDistSq || !TurretTargeting.IsValid(turret, pawn)
                    || !verb.TryFindShootLineFromTo(turret.Position, pawn, out _, ignoreRange: true))
                {
                    continue;
                }

                bestDistSq = distSq;
                next = pawn;
            }

            return next != null;
        }

        // Distance in the map's plane from p to the segment a-b.
        private static float DistanceToSegment(Vector3 p, Vector3 a, Vector3 b)
        {
            Vector3 ab = (b - a).Yto0();
            Vector3 ap = (p - a).Yto0();
            float lengthSq = ab.sqrMagnitude;
            float t = lengthSq > 0f ? Mathf.Clamp01(Vector3.Dot(ap, ab) / lengthSq) : 0f;
            return (ap - ab * t).magnitude;
        }
    }
}
