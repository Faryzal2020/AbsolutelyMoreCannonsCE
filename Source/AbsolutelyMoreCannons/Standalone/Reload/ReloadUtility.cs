using RimWorld;
using UnityEngine;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The rules of a colonist reloading a kernel turret, shared by the hauling work giver and the turret's order to its
    /// gunner: whether a pawn may reload a turret now (with the reason shown on right-click when not), which ammo stack
    /// it brings (the nearest usable stack of the turret's selected ammo) and the reload job. The defs are looked up by
    /// name on each use: they exist in Standalone mode only, and the game builds new def objects when it reloads play
    /// data.
    /// </summary>
    public static class ReloadUtility
    {
        /// <summary>Def name of the reload job (<see cref="JobDriver_ReloadTurret"/>).</summary>
        public const string ReloadJobDefName = "AMC_ReloadTurret";

        /// <summary>Pawns that may share one ammo stack, each reserving the rounds it carries.</summary>
        public const int MaxPawnsPerStack = 10;

        // The whole map: a player's colonist fetches the selected ammo from wherever it lies.
        private const float AmmoSearchRadius = 9999f;

        /// <summary>The reload job's def.</summary>
        public static JobDef ReloadJobDef => DefDatabase<JobDef>.GetNamed(ReloadJobDefName);

        /// <summary>The pawn stat that divides a reload's duration (AMC's stand-in <c>ReloadSpeed</c>).</summary>
        public static StatDef ReloadSpeed => DefDatabase<StatDef>.GetNamed("ReloadSpeed");

        /// <summary>
        /// True when the turret wants rounds: its gun takes ammo into a magazine that is not full, or that holds another
        /// ammo than the selected one.
        /// </summary>
        public static bool NeedsReload(Building_TurretGunCE turret)
        {
            CompAmmoUser comp = turret?.CompAmmo;
            return comp != null && comp.UseAmmo && comp.HasMagazine && !comp.FullMagazine;
        }

        /// <summary>
        /// True when <paramref name="pawn"/> may reload <paramref name="turret"/> now: the turret needs rounds, the pawn
        /// and the turret are both the player's (pawns of other factions do not reload turrets: a non-player turret keeps
        /// the one free magazine it spawned with), the turret is not being reloaded, burning or forbidden to the pawn, the
        /// pawn can reserve it and can manipulate, and a usable stack of the selected ammo exists (<see cref="FindAmmo"/>).
        /// When it may not, the reason is given to <see cref="JobFailReason"/> (shown on right-click), except for a turret
        /// that needs nothing or that is not the player's.
        /// </summary>
        public static bool CanReload(Pawn pawn, Building_TurretGunCE turret, bool forced = false)
        {
            if (pawn == null || turret == null || !turret.Spawned || turret.Map != pawn.Map || !NeedsReload(turret)
                || turret.Faction != Faction.OfPlayer || pawn.Faction != Faction.OfPlayer)
            {
                return false;
            }

            if (turret.isReloading)
            {
                JobFailReason.Is("AMC_Standalone_TurretAlreadyReloading".Translate());
                return false;
            }

            if (turret.IsBurning())
            {
                JobFailReason.Is("AMC_Standalone_TurretBurning".Translate());
                return false;
            }

            if (turret.IsForbidden(pawn))
            {
                JobFailReason.Is("AMC_Standalone_TurretForbidden".Translate());
                return false;
            }

            if (!pawn.CanReserve(turret, 1, -1, null, forced))
            {
                JobFailReason.Is("AMC_Standalone_TurretReserved".Translate());
                return false;
            }

            if (!pawn.health.capacities.CapableOf(PawnCapacityDefOf.Manipulation))
            {
                JobFailReason.Is("AMC_Standalone_NoManipulation".Translate());
                return false;
            }

            if (FindAmmo(pawn, turret) == null)
            {
                JobFailReason.Is("AMC_Standalone_NoAmmoAvailable".Translate(turret.CompAmmo.SelectedAmmo?.label ?? "-"));
                return false;
            }

            return true;
        }

        /// <summary>
        /// The nearest stack of the turret's selected ammo that <paramref name="pawn"/> can reach, that is not forbidden
        /// to it or burning, and that has a round it can reserve; anywhere on the map. Null when there is none.
        /// </summary>
        public static Thing FindAmmo(Pawn pawn, Building_TurretGunCE turret) => FindAmmo(pawn, turret?.CompAmmo?.SelectedAmmo);

        /// <summary>
        /// The nearest stack of <paramref name="selected"/> that <paramref name="pawn"/> can reach, that is not forbidden
        /// to it or burning, and that has a round it can reserve; anywhere on the map. Null when there is none.
        /// </summary>
        public static Thing FindAmmo(Pawn pawn, AmmoDef selected)
        {
            if (selected == null || pawn?.Map == null)
            {
                return null;
            }

            return GenClosest.ClosestThingReachable(pawn.Position, pawn.Map, ThingRequest.ForDef(selected), PathEndMode.ClosestTouch,
                TraverseParms.For(pawn), AmmoSearchRadius,
                t => !t.IsForbidden(pawn) && !t.IsBurning() && !(t is AmmoThing cooking && cooking.IsCookingOff) && RoundsReservable(pawn, t) > 0);
        }

        /// <summary>
        /// The reload job for <paramref name="pawn"/>: bring the rounds the magazine misses (or what the stack has to
        /// spare, when less) from <paramref name="ammo"/> to <paramref name="turret"/>. Null when nothing would be brought.
        /// </summary>
        public static Job MakeReloadJob(Pawn pawn, Building_TurretGunCE turret, Thing ammo)
        {
            CompAmmoUser comp = turret?.CompAmmo;
            if (comp == null || ammo == null)
            {
                return null;
            }

            int count = Mathf.Min(comp.MissingToFullMagazine, RoundsReservable(pawn, ammo));
            if (count <= 0)
            {
                return null;
            }

            Job job = JobMaker.MakeJob(ReloadJobDef, turret, ammo);
            job.count = count;
            return job;
        }

        /// <summary>The reload job for <paramref name="pawn"/> when it may reload the turret now (<see cref="CanReload"/>), else null.</summary>
        public static Job TryMakeReloadJob(Pawn pawn, Building_TurretGunCE turret, bool forced = false)
        {
            return CanReload(pawn, turret, forced) ? MakeReloadJob(pawn, turret, FindAmmo(pawn, turret)) : null;
        }

        /// <summary>Rounds of the stack that no other pawn has reserved.</summary>
        public static int RoundsReservable(Pawn pawn, Thing ammo) =>
            pawn.Map.reservationManager.CanReserveStack(pawn, ammo, MaxPawnsPerStack);
    }
}
