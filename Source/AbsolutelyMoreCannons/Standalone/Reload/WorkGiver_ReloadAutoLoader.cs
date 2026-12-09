using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Hauling work: stock the colony's autoloaders with their selected ammo (<see cref="JobDriver_ReloadAutoLoader"/>).
    /// An autoloader is stocked when it is not full of the selected ammo and it is not feeding a turret or being stocked; the colonist brings the nearest usable stack of the selected ammo (<see cref="ReloadUtility.FindAmmo(Pawn, AmmoDef)"/>),
    /// as many rounds as are missing or as the stack has to spare.
    /// </summary>
    public class WorkGiver_ReloadAutoLoader : WorkGiver_Scanner
    {
        /// <summary>Def name of the stocking job.</summary>
        public const string JobDefName = "AMC_ReloadAutoLoader";

        public override PathEndMode PathEndMode => PathEndMode.Touch;

        public override bool ShouldSkip(Pawn pawn, bool forced = false)
        {
            return pawn?.Map == null
                || pawn.Faction != Faction.OfPlayer
                || !ReloadablesRegistry.AnyPlayerAutoloaderCandidate(pawn.Map, requireNeedsReloadAndAmmo: !forced);
        }

        public override IEnumerable<Thing> PotentialWorkThingsGlobal(Pawn pawn)
        {
            return ReloadablesRegistry.AutoloaderThingsOnMap(pawn?.Map);
        }

        public override bool HasJobOnThing(Pawn pawn, Thing t, bool forced = false)
        {
            return t is Building_AutoloaderCE autoloader && CanReload(pawn, autoloader, forced);
        }

        public override Job JobOnThing(Pawn pawn, Thing t, bool forced = false)
        {
            return t is Building_AutoloaderCE autoloader && CanReload(pawn, autoloader, forced) ? MakeJob(pawn, autoloader) : null;
        }

        /// <summary>
        /// True when <paramref name="pawn"/> may stock <paramref name="autoloader"/> now: both are the player's, the
        /// autoloader misses rounds of its selected ammo, it is not feeding a turret or being stocked, burning or forbidden to the pawn, the
        /// pawn can reserve it and can manipulate, and a usable stack of the selected ammo exists. When it may not, the
        /// reason is given to <see cref="JobFailReason"/>, except for an autoloader that needs nothing or that is not the
        /// player's.
        /// </summary>
        public static bool CanReload(Pawn pawn, Building_AutoloaderCE autoloader, bool forced = false)
        {
            CompAmmoUser store = autoloader?.CompAmmoUser;
            if (pawn == null || store == null || !autoloader.Spawned || autoloader.Map != pawn.Map || store.MissingToFullMagazine <= 0
                || autoloader.Faction != Faction.OfPlayer || pawn.Faction != Faction.OfPlayer)
            {
                return false;
            }

            if (autoloader.Feeding || autoloader.isReloading)
            {
                JobFailReason.Is("AMC_Standalone_AutoloaderBusyReason".Translate());
                return false;
            }

            if (autoloader.IsBurning())
            {
                JobFailReason.Is("AMC_Standalone_TurretBurning".Translate());
                return false;
            }

            if (autoloader.IsForbidden(pawn))
            {
                JobFailReason.Is("AMC_Standalone_AutoloaderForbidden".Translate());
                return false;
            }

            if (!pawn.CanReserve(autoloader, 1, -1, null, forced))
            {
                JobFailReason.Is("AMC_Standalone_AutoloaderReserved".Translate());
                return false;
            }

            if (!pawn.health.capacities.CapableOf(PawnCapacityDefOf.Manipulation))
            {
                JobFailReason.Is("AMC_Standalone_NoManipulation".Translate());
                return false;
            }

            if (ReloadUtility.FindAmmo(pawn, store.SelectedAmmo) == null)
            {
                JobFailReason.Is("AMC_Standalone_NoAmmoAvailable".Translate(store.SelectedAmmo?.label ?? "-"));
                return false;
            }

            return true;
        }

        /// <summary>
        /// The stocking job: bring the rounds the autoloader misses (or what the nearest stack has to spare, when less).
        /// Null when there is no stack or nothing would be brought.
        /// </summary>
        public static Job MakeJob(Pawn pawn, Building_AutoloaderCE autoloader)
        {
            CompAmmoUser store = autoloader.CompAmmoUser;
            Thing ammo = ReloadUtility.FindAmmo(pawn, store.SelectedAmmo);
            if (ammo == null)
            {
                return null;
            }

            int count = Mathf.Min(store.MissingToFullMagazine, ReloadUtility.RoundsReservable(pawn, ammo));
            if (count <= 0)
            {
                return null;
            }

            Job job = JobMaker.MakeJob(DefDatabase<JobDef>.GetNamed(JobDefName), autoloader, ammo);
            job.count = count;
            return job;
        }
    }
}
