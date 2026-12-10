using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.AI;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A pawn reloads a kernel turret (target A) with rounds from an ammo stack (target B; <c>job.count</c> rounds): it
    /// fetches the rounds, walks to the turret's interaction cell, works for the gun's reload time divided by its
    /// <c>ReloadSpeed</c> while the turret shows a progress bar and is reloading (it does not fire then), and loads the
    /// rounds into the magazine (<see cref="CompAmmoUser.LoadAmmo"/>), which plays the gun's interact sound. When the
    /// rounds are another ammo than the loaded one, the old rounds are unloaded as the work starts. The job ends without
    /// loading if the turret is gone or forbidden, the magazine stops needing rounds, the ammo is gone, forbidden or burning
    /// before it is picked up, or the pawn can no longer manipulate; the turret stops reloading however the job ends.
    /// </summary>
    public class JobDriver_ReloadTurret : JobDriver
    {
        private const TargetIndex TurretInd = TargetIndex.A;
        private const TargetIndex AmmoInd = TargetIndex.B;

        private Building_TurretGunCE Turret => job.GetTarget(TurretInd).Thing as Building_TurretGunCE;

        private CompAmmoUser CompAmmo => Turret?.CompAmmo;

        public override bool TryMakePreToilReservations(bool errorOnFailed)
        {
            return pawn.Reserve(job.GetTarget(TurretInd), job, 1, -1, null, errorOnFailed)
                && pawn.Reserve(job.GetTarget(AmmoInd), job, ReloadUtility.MaxPawnsPerStack, job.count, null, errorOnFailed);
        }

        protected override IEnumerable<Toil> MakeNewToils()
        {
            this.FailOnDespawnedNullOrForbidden(TurretInd);
            this.FailOn(() => CompAmmo == null || CompAmmo.MissingToFullMagazine <= 0);
            this.FailOn(() => !pawn.health.capacities.CapableOf(PawnCapacityDefOf.Manipulation));
            AddFinishAction(_ =>
            {
                Building_TurretGunCE turret = Turret;
                if (turret != null && !AutoloaderFeeding(turret))
                {
                    turret.isReloading = false;
                }
            });

            yield return Toils_Goto.GotoThing(AmmoInd, PathEndMode.ClosestTouch)
                .FailOnDespawnedNullOrForbidden(AmmoInd)
                .FailOnBurningImmobile(AmmoInd);
            yield return Toils_Haul.StartCarryThing(AmmoInd)
                .FailOnDestroyedNullOrForbidden(AmmoInd);
            yield return Toils_Goto.GotoThing(TurretInd, PathEndMode.InteractionCell);

            Toil work = ToilMaker.MakeToil("ReloadTurretWork");
            work.initAction = StartReloading;
            work.defaultCompleteMode = ToilCompleteMode.Delay;
            work.defaultDuration = ReloadTicks();
            work.WithProgressBarToilDelay(TurretInd);
            work.FailOn(() => pawn.carryTracker.CarriedThing == null);
            yield return work;

            Toil load = ToilMaker.MakeToil("ReloadTurretLoad");
            load.initAction = Load;
            load.defaultCompleteMode = ToilCompleteMode.Instant;
            // The selection changed while the pawn walked: leave the carried rounds for a fresh job (TODO 37).
            load.FailOn(() =>
            {
                Thing carried = pawn.carryTracker.CarriedThing;
                ThingDef selected = CompAmmo?.SelectedAmmo;
                return carried != null && selected != null && carried.def != selected;
            });
            yield return load;
        }

        // True while an adjacent autoloader is feeding this turret: its cycle owns the turret's isReloading flag (TODO 38).
        private static bool AutoloaderFeeding(Building_TurretGunCE turret)
        {
            if (turret?.Map == null)
            {
                return false;
            }

            foreach (Thing thing in ReloadablesRegistry.AutoloaderThingsOnMap(turret.Map))
            {
                if (thing is Building_AutoloaderCE autoloader && autoloader.Feeding && autoloader.TargetTurret == turret)
                {
                    return true;
                }
            }

            return false;
        }

        // The gun's reload time in ticks, divided by the pawn's reload speed.
        private int ReloadTicks()        {
            CompAmmoUser comp = CompAmmo;
            float seconds = comp?.ReloadTime ?? 1f;
            float speed = pawn.GetStatValue(ReloadUtility.ReloadSpeed);
            return Mathf.CeilToInt(seconds.SecondsToTicks() / Mathf.Max(speed, 0.001f));
        }

        private void StartReloading()
        {
            Building_TurretGunCE turret = Turret;
            CompAmmoUser comp = CompAmmo;
            if (turret == null || comp == null)
            {
                return;
            }

            turret.isReloading = true;
            // Loading another ammo: the old rounds come out now, before the new ones go in.
            Thing carried = pawn.carryTracker.CarriedThing;
            if (carried != null && carried.def != comp.CurrentAmmo && comp.CurMagCount > 0)
            {
                comp.TryUnload(out _, forbid: turret.Faction != Faction.OfPlayer);
            }
        }

        private void Load()
        {
            Building_TurretGunCE turret = Turret;
            CompAmmoUser comp = CompAmmo;
            Thing carried = pawn.carryTracker.CarriedThing;
            if (turret != null && !AutoloaderFeeding(turret))
            {
                turret.isReloading = false;
            }

            if (turret == null || comp == null || carried == null || !comp.LoadAmmo(carried))
            {
                return;
            }

            comp.parent.def.soundInteract?.PlayOneShot(new TargetInfo(turret.Position, turret.Map));
        }
    }
}
