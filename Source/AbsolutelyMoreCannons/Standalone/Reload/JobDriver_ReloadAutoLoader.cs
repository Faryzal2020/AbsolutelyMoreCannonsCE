using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A pawn stocks an autoloader (target A) with rounds from an ammo stack (target B; <c>job.count</c> rounds): it
    /// fetches the rounds, walks to touch the autoloader, drops the autoloader's rounds of another type, works for the
    /// autoloader's reload time divided by its <c>ReloadSpeed</c> with a progress bar while the autoloader is being
    /// stocked (<see cref="Building_AutoloaderCE.isReloading"/>; it feeds no turret then), and loads the rounds
    /// (<see cref="CompAmmoUser.LoadAmmo"/>). The job ends without loading if the autoloader is gone or forbidden, is
    /// feeding a turret when the pawn arrives, stops needing rounds, the ammo is gone, forbidden or burning before it is
    /// picked up, or the pawn can no longer
    /// manipulate; the autoloader stops being stocked however the job ends.
    /// </summary>
    public class JobDriver_ReloadAutoLoader : JobDriver
    {
        private const TargetIndex AutoloaderInd = TargetIndex.A;
        private const TargetIndex AmmoInd = TargetIndex.B;

        private Building_AutoloaderCE Autoloader => job.GetTarget(AutoloaderInd).Thing as Building_AutoloaderCE;

        private CompAmmoUser Store => Autoloader?.CompAmmoUser;

        public override bool TryMakePreToilReservations(bool errorOnFailed)
        {
            return pawn.Reserve(job.GetTarget(AutoloaderInd), job, 1, -1, null, errorOnFailed)
                && pawn.Reserve(job.GetTarget(AmmoInd), job, ReloadUtility.MaxPawnsPerStack, job.count, null, errorOnFailed);
        }

        protected override IEnumerable<Toil> MakeNewToils()
        {
            this.FailOnDespawnedNullOrForbidden(AutoloaderInd);
            this.FailOn(() => Store == null || Store.MissingToFullMagazine <= 0);
            this.FailOn(() => !pawn.health.capacities.CapableOf(PawnCapacityDefOf.Manipulation));
            AddFinishAction(_ =>
            {
                Building_AutoloaderCE autoloader = Autoloader;
                if (autoloader != null)
                {
                    autoloader.isReloading = false;
                }
            });

            yield return Toils_Goto.GotoThing(AmmoInd, PathEndMode.ClosestTouch)
                .FailOnDespawnedNullOrForbidden(AmmoInd)
                .FailOnBurningImmobile(AmmoInd);
            yield return Toils_Haul.StartCarryThing(AmmoInd)
                .FailOnDestroyedNullOrForbidden(AmmoInd);
            yield return Toils_Goto.GotoThing(AutoloaderInd, PathEndMode.Touch);

            Toil work = ToilMaker.MakeToil("ReloadAutoLoaderWork");
            work.initAction = StartStocking;
            work.defaultCompleteMode = ToilCompleteMode.Delay;
            work.defaultDuration = WorkTicks();
            work.WithProgressBarToilDelay(AutoloaderInd);
            work.FailOn(() => pawn.carryTracker.CarriedThing == null);
            yield return work;

            Toil load = ToilMaker.MakeToil("ReloadAutoLoaderLoad");
            load.initAction = () =>
            {
                Building_AutoloaderCE autoloader = Autoloader;
                if (autoloader != null)
                {
                    autoloader.isReloading = false;
                }

                Thing carried = pawn.carryTracker.CarriedThing;
                if (carried != null)
                {
                    Store?.LoadAmmo(carried);
                }
            };
            load.defaultCompleteMode = ToilCompleteMode.Instant;
            yield return load;
        }

        // The autoloader's reload time in ticks, divided by the pawn's reload speed.
        private int WorkTicks()
        {
            float seconds = Store?.ReloadTime ?? 1f;
            float speed = pawn.GetStatValue(ReloadUtility.ReloadSpeed);
            return Mathf.CeilToInt(seconds.SecondsToTicks() / Mathf.Max(speed, 0.001f));
        }

        // The autoloader is being stocked (it feeds no turret) while the pawn works; rounds of another type than the
        // carried ones come out before the work starts.
        private void StartStocking()
        {
            Building_AutoloaderCE autoloader = Autoloader;
            if (autoloader?.Feeding == true)
            {
                // A feed started while the pawn walked: the store is not touched mid-cycle.
                EndJobWith(JobCondition.Incompletable);
                return;
            }

            if (autoloader != null)
            {
                autoloader.isReloading = true;
            }

            CompAmmoUser store = Store;
            Thing carried = pawn.carryTracker.CarriedThing;
            if (store != null && carried != null && carried.def != store.CurrentAmmo && store.CurMagCount > 0)
            {
                store.TryUnload(out _);
            }
        }
    }
}
