using System;
using System.Reflection;
using HarmonyLib;
using RimWorld;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel turret's own target search, used when prioritize closest does not decide: the game's
    /// <see cref="AttackTargetFinder.BestShootTargetFromCurrentPosition"/> with the scan flags vanilla's turret uses, from
    /// vanilla's searcher (the gunner of a manned turret, else the turret; AMC's view transfer patches that choice), with
    /// <see cref="IsValid"/> as the validator. Among the valid targets the game's finder picks by its weighted score, so it
    /// does not always take the nearest.
    /// </summary>
    public static class TurretTargeting
    {
        // Vanilla's private Building_TurretGun.TargSearcher(), called rather than rewritten so that a patch on it (AMC's
        // view transfer) applies to the kernel's search as it does to vanilla's. Null when the game has no such method
        // (a game update renamed it): one error is logged and Searcher falls back to vanilla's rule.
        private static readonly Func<Building_TurretGun, IAttackTargetSearcher> TargSearcher = BindTargSearcher();

        private static Func<Building_TurretGun, IAttackTargetSearcher> BindTargSearcher()
        {
            try
            {
                MethodInfo method = AccessTools.Method(typeof(Building_TurretGun), "TargSearcher");
                if (method != null)
                {
                    return AccessTools.MethodDelegate<Func<Building_TurretGun, IAttackTargetSearcher>>(method);
                }

                Log.Error("[AMC] Building_TurretGun.TargSearcher() not found: the kernel turret's search uses vanilla's rule (the gunner of a manned turret, else the turret), and AMC's view transfer does not apply to it.");
            }
            catch (Exception ex)
            {
                Log.Error($"[AMC] Building_TurretGun.TargSearcher() could not be bound: the kernel turret's search uses vanilla's rule (the gunner of a manned turret, else the turret), and AMC's view transfer does not apply to it: {ex}");
            }

            return null;
        }

        // Who searches for the turret: vanilla's TargSearcher(), or without it vanilla's rule written out.
        private static IAttackTargetSearcher Searcher(Building_TurretGunCE turret)
        {
            if (TargSearcher != null)
            {
                return TargSearcher(turret);
            }

            CompMannable mannable = turret.MannableComp;
            return mannable != null && mannable.MannedNow ? mannable.ManningPawn : (IAttackTargetSearcher)turret;
        }

        /// <summary>
        /// The best target for <paramref name="turret"/> from where it stands, or <see cref="LocalTargetInfo.Invalid"/>.
        /// A threat the game would auto-target, in sight unless the gun's shells fly overhead, not burning for an
        /// incendiary gun, not under a thick roof for a mortar; and one <see cref="IsValid"/> accepts and
        /// <paramref name="extra"/> (when given) accepts.
        /// </summary>
        public static LocalTargetInfo Find(Building_TurretGunCE turret, Predicate<Thing> extra = null)
        {
            Verb verb = turret?.AttackVerb;
            if (verb == null || !turret.Spawned)
            {
                return LocalTargetInfo.Invalid;
            }

            TargetScanFlags flags = TargetScanFlags.NeedThreat | TargetScanFlags.NeedAutoTargetable;
            if (!verb.ProjectileFliesOverhead())
            {
                flags |= TargetScanFlags.NeedLOSToAll | TargetScanFlags.LOSBlockableByGas;
            }

            if (verb.IsIncendiary_Ranged())
            {
                flags |= TargetScanFlags.NeedNonBurning;
            }

            if (turret.def.building.IsMortar)
            {
                flags |= TargetScanFlags.NeedNotUnderThickRoof;
            }

            IAttackTarget found = AttackTargetFinder.BestShootTargetFromCurrentPosition(Searcher(turret), flags,
                thing => IsValid(turret, thing) && (extra == null || extra(thing)));
            return found?.Thing != null ? new LocalTargetInfo(found.Thing) : LocalTargetInfo.Invalid;
        }

        /// <summary>
        /// Whether <paramref name="turret"/> may take <paramref name="thing"/> as its target. Vanilla's four rules for a
        /// turret's target pawn: never a prisoner of the player's turret's faction, never one under a thick roof when the
        /// gun's shells fly overhead, for an unmanned turret never a pawn its faction's machines like
        /// (<see cref="GenAI.MachinesLike"/>), for a manned turret never one of the player's animals. And, for any thing,
        /// within the turret's firing arc.
        /// </summary>
        public static bool IsValid(Building_TurretGunCE turret, Thing thing)
        {
            if (turret == null || thing == null)
            {
                return false;
            }

            if (turret.MuzzleIgnored(thing))
            {
                return false;
            }

            if (thing is Pawn pawn)
            {
                if (turret.Faction == Faction.OfPlayer && pawn.IsPrisoner)
                {
                    return false;
                }

                if (turret.AttackVerb?.ProjectileFliesOverhead() == true && turret.Map != null)
                {
                    RoofDef roof = turret.Map.roofGrid.RoofAt(thing.Position);
                    if (roof != null && roof.isThickRoof)
                    {
                        return false;
                    }
                }

                if (turret.MannableComp == null)
                {
                    if (GenAI.MachinesLike(turret.Faction, pawn))
                    {
                        return false;
                    }
                }
                else if (pawn.RaceProps.Animal && pawn.Faction == Faction.OfPlayer)
                {
                    return false;
                }
            }

            CompFireArc arc = turret.CompFireArc;
            return arc == null || arc.WithinFireArc(thing);
        }
    }
}
