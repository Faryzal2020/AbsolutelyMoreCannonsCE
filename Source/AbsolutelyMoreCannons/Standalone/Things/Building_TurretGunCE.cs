using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's turret: a vanilla <see cref="Building_TurretGun"/> (warm-up, burst, cooldown, manning, power) that
    /// chooses its own target (<see cref="TryFindNewTarget"/>: prioritize closest, else the kernel's search), with the
    /// members shared code reads on a turret: the gun and its ammo and fire-mode comps, the non-snapping
    /// traverse extension and rotation, the firing arc. It fires from the gun's magazine: with too few rounds for a shot
    /// its verb is not available, so vanilla's turret starts no burst (see <see cref="Verb_LaunchProjectileCE.Available"/>),
    /// and its inspect string shows the magazine. A turret that is not the player's, or not on a player home map, gets
    /// one full magazine the first time it spawns; deconstructing a turret drops its magazine as an ammo stack (minifying
    /// keeps the rounds in the gun, destruction loses them). A turret asks an adjacent autoloader for rounds
    /// (<see cref="Building_AutoloaderCE.StartReload"/>) every 300 ticks while nobody mans it and it aims at nothing, and
    /// when it runs out; a manned turret orders its gunner to reload an empty magazine (<see cref="TryOrderReload"/>,
    /// which asks an adjacent autoloader first); colonists doing Hauling reload any turret whose magazine is not full
    /// (<see cref="WorkGiver_ReloadTurrets"/>). The player sees the magazine and chooses the ammo through its gizmos
    /// (<see cref="AmmoGizmos"/>), and sets the gun's fire and aim modes through two more (<see cref="ModeGizmos"/>).
    /// A turret whose def gives its top a traverse speed (<see cref="NonSnap"/>) turns it with AMC's shared inertial
    /// traverse, called as it is around vanilla's tick (<see cref="Tick"/>): at most that speed in degrees a tick, its
    /// warm-up held until the top is on the target, during a burst toward the burst's target when the turret tracks
    /// mid-burst and not at all otherwise; vanilla's snap of the top is undone. The top's rotation is saved.
    /// </summary>
    public class Building_TurretGunCE : Building_TurretGun
    {
        /// <summary>True while a reload is in progress: the turret does not fire then. Read by name by test tools.</summary>
        public bool isReloading;

        // How often a manned turret checks whether its gunner should reload, and how long after its last shot it waits
        // before an unforced reload.
        private const int ReloadCheckIntervalTicks = 300;
        private const int ReloadAfterFightTicks = 5 * GenTicks.TicksPerRealSecond;

        // Set on the first spawn, so the free magazine of a non-player or away turret is given once (minifying and
        // reinstalling does not refill it).
        private bool everSpawned;

        // The top's rotation as saved (NaN: none saved), put back when the turret spawns after a load.
        private float savedTopRotation = float.NaN;

        // The verb's burst recoil as saved (TODO 66): the recoil since the last aim, which a repeated aim adds to its turn.
        private int savedRecoilLastShotIndex;
        private int savedRecoilLastShotTick;
        private float savedRecoilPrevLateral;
        private float savedRecoilPrevVertical;
        private float savedRecoilVerticalSinceAim;

        // The short ignore list of a target whose muzzle line stayed blocked for a while (the plan's Item 3).
        private int muzzleBlockedId = -1;
        private int muzzleBlockedSince;
        private int muzzleIgnoredId = -1;
        private int muzzleIgnoreUntil;

        // Cross-map shelling target (saved): when valid, the turret fires along the world bearing to map edge.
        private static readonly FieldInfo BaseForcedTargetField = AccessTools.Field(typeof(Building_Turret), "forcedTarget");
        private GlobalTargetInfo worldTarget = GlobalTargetInfo.Invalid;
        private IntVec3 worldTargetCell = IntVec3.Invalid;

        /// <summary>The turret's gun (vanilla's <c>gun</c>).</summary>
        public Thing Gun => gun;

        /// <summary>The gun's ammo comp, or null when the gun uses no ammunition.</summary>
        public CompAmmoUser CompAmmo => gun?.TryGetComp<CompAmmoUser>();

        /// <summary>The gun's fire-mode comp, or null.</summary>
        public CompFireModes CompFireModes => gun?.TryGetComp<CompFireModes>();

        /// <summary>The turret's firing-arc comp, or null when its arc is unrestricted.</summary>
        public CompFireArc CompFireArc => GetComp<CompFireArc>();

        /// <summary>The turret's manning comp, or null when it needs no gunner.</summary>
        public CompMannable MannableComp => mannableComp;

        /// <summary>The turret's traverse-speed extension, or null when its top turns without a speed limit.</summary>
        public NonSnapTurretExtension NonSnapExtension => def.GetModExtension<NonSnapTurretExtension>();

        /// <summary>True when the turret's def gives its top a traverse speed.</summary>
        public bool NonSnap => NonSnapExtension != null;

        /// <summary>Rotation of the top in degrees (vanilla's <see cref="TurretTop.CurRotation"/>).</summary>
        public float NonSnapTurretRot
        {
            get => top?.CurRotation ?? 0f;
            set
            {
                if (top != null)
                {
                    top.CurRotation = value;
                }
            }
        }

        /// <summary>
        /// Signed degrees the top still has to turn to face its target; 0 without a target. Its target is the turret's
        /// current target, or during a burst the burst's own (the verb's current target, which continuous firing or
        /// preserve ammo may move to another thing, and which a force-attack order given during the burst does not
        /// change): the shared traverse turns the top toward it (docs/TODO.md 73), so the barrel points where the burst's
        /// shots are aimed.
        /// </summary>
        public float DeltaAngle
        {
            get
            {
                LocalTargetInfo target = CurrentTarget;
                Verb verb = AttackVerb;
                if (verb != null && verb.state == VerbState.Bursting && verb.CurrentTarget.IsValid)
                {
                    target = verb.CurrentTarget;
                }

                if (!target.IsValid || top == null)
                {
                    return 0f;
                }

                float wanted = (target.CenterVector3 - DrawPos).AngleFlat();
                return Mathf.DeltaAngle(top.CurRotation, wanted);
            }
        }

        /// <summary>True for a mortar, or when the gun's projectile flies over obstacles.</summary>
        public bool IsMortarOrProjectileFliesOverhead =>
            def.building.IsMortar || (AttackVerb != null && AttackVerb.ProjectileFliesOverhead());

        /// <summary>The turret's top (vanilla's protected <c>top</c>), readable by shared code.</summary>
        public new TurretTop top => base.top;

        /// <summary>Ticks of warm-up left before the next burst (vanilla's protected field), readable and writable.</summary>
        public new int burstWarmupTicksLeft
        {
            get => base.burstWarmupTicksLeft;
            set => base.burstWarmupTicksLeft = value;
        }

        /// <summary>Ticks of the pause left after a burst (vanilla's protected field), readable and writable.</summary>
        public new int burstCooldownTicksLeft
        {
            get => base.burstCooldownTicksLeft;
            set => base.burstCooldownTicksLeft = value;
        }

        /// <summary>True while the player has ordered the turret onto a target (vanilla's forced target).</summary>
        public bool HasForcedTarget => ForcedTarget.IsValid;

        /// <summary>Allow unmanned indirect turrets to retain their forced target while shelling a world tile.</summary>
        protected override bool CanSetForcedTarget => base.CanSetForcedTarget || HasWorldTarget;

        /// <summary>Ordered cross-map world target, or <see cref="GlobalTargetInfo.Invalid"/> when none.</summary>
        public GlobalTargetInfo WorldTarget => worldTarget;

        /// <summary>Optional specific local cell ordered on a loaded target map, or <see cref="IntVec3.Invalid"/> for tile-level shelling.</summary>
        public IntVec3 WorldTargetCell => worldTargetCell;

        /// <summary>True while this turret holds a cross-map shelling order.</summary>
        public bool HasWorldTarget => worldTarget.IsValid;

        /// <summary>Orders this indirect turret to shell a world target (and optional open-sky cell on a loaded target map).</summary>
        public bool TryOrderAttackWorldTile(GlobalTargetInfo target, IntVec3? localCell = null)
        {
            if (!Spawned || Map == null || !(AttackVerb is Verb_ShootMortarCE))
            {
                return false;
            }

            if (Position.Roofed(Map))
            {
                Messages.Message("AMC_Standalone_WorldTargetRoofed".Translate(), this, MessageTypeDefOf.RejectInput, historical: false);
                return false;
            }

            TravelingShellProperties sp = ShellingOrderUtility.ShellingPropsOf(this);
            if (sp == null || sp.range <= 0f)
            {
                Messages.Message("AMC_Standalone_WorldTargetNoShellingAmmo".Translate(), this, MessageTypeDefOf.RejectInput, historical: false);
                return false;
            }

            if (!ShellingOrderUtility.IsValidShellingTarget(Map.Tile, target, sp.range, out string reason))
            {
                Messages.Message(reason, this, MessageTypeDefOf.RejectInput, historical: false);
                return false;
            }

            WorldObject wo = ShellingOrderUtility.ResolveTargetWorldObject(target);
            if (wo is MapParent mp && mp.HasMap && mp.Map != null && localCell.HasValue && localCell.Value.IsValid)
            {
                if (!localCell.Value.InBounds(mp.Map) || localCell.Value.Roofed(mp.Map))
                {
                    Messages.Message("AMC_Standalone_WorldTargetCellRoofed".Translate(), this, MessageTypeDefOf.RejectInput, historical: false);
                    return false;
                }
            }

            worldTarget = wo != null ? new GlobalTargetInfo(wo) : target;
            worldTargetCell = localCell ?? IntVec3.Invalid;
            var aimTarget = new LocalTargetInfo(ShellingOrderUtility.ComputeLocalAimCell(this, worldTarget.Tile));
            float minR = AttackVerb?.verbProps?.minRange ?? 0f;
            if ((aimTarget.Cell - Position).LengthHorizontal >= minR)
            {
                base.OrderAttack(aimTarget);
            }
            if (!ForcedTarget.IsValid && BaseForcedTargetField != null)
            {
                BaseForcedTargetField.SetValue(this, aimTarget);
                ResetCurrentTarget();
            }
            return true;
        }

        /// <summary>Clears any active cross-map shelling order (and vanilla forced target when <paramref name="clearForced"/>).</summary>
        public void ClearWorldTarget(bool clearForced = false)
        {
            worldTarget = GlobalTargetInfo.Invalid;
            worldTargetCell = IntVec3.Invalid;
            if (clearForced && ForcedTarget.IsValid)
            {
                base.OrderAttack(LocalTargetInfo.Invalid);
            }
        }

        /// <summary>Checks whether the current cross-map order is still valid; clears it if roofed, out of range, or target gone.</summary>
        public bool ValidateWorldTarget()
        {
            if (!Spawned || Map == null || !HasWorldTarget || Position.Roofed(Map))
            {
                ClearWorldTarget(clearForced: true);
                return false;
            }

            TravelingShellProperties sp = ShellingOrderUtility.ShellingPropsOf(this);
            if (sp == null || sp.range <= 0f || !ShellingOrderUtility.IsValidShellingTarget(Map.Tile, worldTarget, sp.range, out _))
            {
                ClearWorldTarget(clearForced: true);
                return false;
            }

            return true;
        }

        /// <summary>
        /// Makes <paramref name="target"/> the turret's current target (vanilla's <c>currentTargetInt</c>, which the game
        /// saves) without touching the warm-up or a forced target.
        /// </summary>
        public void SetCurrentTarget(LocalTargetInfo target)
        {
            currentTargetInt = target;
        }

        /// <summary>Clears the turret's current target and its warm-up, as vanilla's private method of that name does.</summary>
        public void ResetCurrentTarget()
        {
            currentTargetInt = LocalTargetInfo.Invalid;
            base.burstWarmupTicksLeft = 0;
        }

        /// <summary>
        /// The turret's next target. Vanilla's <c>TryStartShootSomething</c> asks for it when no target is forced, every 15
        /// ticks once the pause after a burst is over, with the last target still current. While prioritize closest decides
        /// (<see cref="PrioritizeClosestGlue.TryChoose"/>), its choice. Otherwise, for the player's turret, the kernel's
        /// search (<see cref="TurretTargeting.Find"/>: vanilla's search and rules, and the firing arc), which leaves out a
        /// target on spray discipline's ignore list (<see cref="SprayDisciplineGlue.Ignored"/>) so the next best is taken; for another
        /// faction's turret, vanilla's own search, which keeps its rule that a hostile gun whose shells fly overhead
        /// shells a random colonist building half the time. The two feature steps are guarded as the shot's are
        /// (<see cref="ShotHooks"/>): an exception in prioritize closest's choice is logged once and the kernel's search
        /// decides; one in the ignore-list test is logged once and the thing counts as not ignored.
        /// </summary>
        public override LocalTargetInfo TryFindNewTarget()
        {
            try
            {
                if (PrioritizeClosestGlue.TryChoose(this, currentTargetInt, out LocalTargetInfo chosen))
                {
                    return chosen;
                }
            }
            catch (Exception ex)
            {
                ShotHooks.StepFailed("prioritize closest, target search", ex, PrioritizeSearchKey);
            }

            return Faction == Faction.OfPlayer
                ? TurretTargeting.Find(this, thing => !IgnoredBySpray(thing))
                : base.TryFindNewTarget();
        }

        private const int PrioritizeSearchKey = 6620405;
        private const int SpraySearchKey = 6620406;

        /// <summary>
        /// Records a refused shot whose muzzle line was blocked. The same target stays the turret's choice while the
        /// block lasts less than 60 ticks (the turret keeps trying); after that it is put on a 180-tick ignore list so the
        /// search takes another target (the plan's Item 3).
        /// </summary>
        internal void NoteMuzzleBlocked(Thing target)
        {
            if (target == null)
            {
                return;
            }

            int now = Find.TickManager?.TicksGame ?? 0;
            if (target.thingIDNumber != muzzleBlockedId)
            {
                muzzleBlockedId = target.thingIDNumber;
                muzzleBlockedSince = now;
                return;
            }

            if (now - muzzleBlockedSince >= 60)
            {
                muzzleIgnoredId = target.thingIDNumber;
                muzzleIgnoreUntil = now + 180;
            }
        }

        /// <summary>True while <paramref name="target"/> is on the short muzzle-block ignore list.</summary>
        internal bool MuzzleIgnored(Thing target)
            => target != null && target.thingIDNumber == muzzleIgnoredId
                && (Find.TickManager?.TicksGame ?? 0) < muzzleIgnoreUntil;

        // Continuous firing's ignore list as a filter of the kernel's search; an exception in it counts as not ignored.
        private bool IgnoredBySpray(Thing thing)
        {
            try
            {
                return SprayDisciplineGlue.Ignored(this, thing);
            }
            catch (Exception ex)
            {
                ShotHooks.StepFailed("continuous firing, target search", ex, SpraySearchKey);
                return false;
            }
        }

        public override void OrderAttack(LocalTargetInfo targ)
        {
            if (IsMortarOrProjectileFliesOverhead && targ.IsValid && Map != null && targ.Cell.InBounds(Map)
                && Map.roofGrid?.RoofAt(targ.Cell)?.isThickRoof == true)
            {
                Messages.Message("AMC_Standalone_CannotTargetThickRoof".Translate(), this, MessageTypeDefOf.RejectInput, historical: false);
                return;
            }

            worldTarget = GlobalTargetInfo.Invalid;
            worldTargetCell = IntVec3.Invalid;
            base.OrderAttack(targ);
        }

        public override void PostMake()
        {
            base.PostMake();
            LinkGun();
        }

        public override void SpawnSetup(Map map, bool respawningAfterLoad)
        {
            base.SpawnSetup(map, respawningAfterLoad);
            ReloadablesRegistry.Register(this, map);
            if (respawningAfterLoad && !float.IsNaN(savedTopRotation) && top != null)
            {
                // Vanilla does not save the top's rotation (a loaded top faces north until its next snap); a top that
                // turns at a traverse speed must go on from where it was.
                top.CurRotation = savedTopRotation;
            }

            ForgetTraverseState();
            if (!everSpawned)
            {
                everSpawned = true;
                // A turret loaded from a save made before the flag existed has spawned before: no free magazine then.
                if (!respawningAfterLoad && (Faction != Faction.OfPlayer || !map.IsPlayerHome))
                {
                    CompAmmo?.ResetAmmoCount();
                }
            }
        }

        public override void DeSpawn(DestroyMode mode = DestroyMode.Vanish)
        {
            Map prevMap = Map;
            // Still spawned here, so the rounds drop at the turret's cell.
            if (mode == DestroyMode.Deconstruct)
            {
                CompAmmo?.TryUnload(out _);
            }

            worldTarget = GlobalTargetInfo.Invalid;
            worldTargetCell = IntVec3.Invalid;
            base.DeSpawn(mode);
            ReloadablesRegistry.Unregister(this, prevMap);
            ForgetTraverseState();
        }

        private void ForgetTraverseState()
        {
            TurretTrackingUtility.ForgetTraverseState(thingIDNumber);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref isReloading, "isReloading");
            Scribe_Values.Look(ref everSpawned, "everSpawned");
            if (Scribe.mode == LoadSaveMode.Saving)
            {
                savedTopRotation = top?.CurRotation ?? float.NaN;
                CaptureBurstRecoil();
            }

            Scribe_Values.Look(ref savedTopRotation, "topRotation", float.NaN);
            Scribe_Values.Look(ref savedRecoilLastShotIndex, "amcRecoilLastShotIndex", 0);
            Scribe_Values.Look(ref savedRecoilLastShotTick, "amcRecoilLastShotTick", 0);
            Scribe_Values.Look(ref savedRecoilPrevLateral, "amcRecoilPrevLateral", 0f);
            Scribe_Values.Look(ref savedRecoilPrevVertical, "amcRecoilPrevVertical", 0f);
            Scribe_Values.Look(ref savedRecoilVerticalSinceAim, "amcRecoilVerticalSinceAim", 0f);
            Scribe_TargetInfo.Look(ref worldTarget, "amcWorldTarget");
            Scribe_Values.Look(ref worldTargetCell, "amcWorldTargetCell", IntVec3.Invalid);
            if (Scribe.mode == LoadSaveMode.PostLoadInit)
            {
                LinkGun();
                RestoreBurstRecoil();
                if (worldTarget.IsValid && worldTarget.HasWorldObject && worldTarget.WorldObject.Destroyed)
                {
                    worldTarget = GlobalTargetInfo.Invalid;
                    worldTargetCell = IntVec3.Invalid;
                }
            }
        }

        // The burst recoil lives on the verb (ShotAccuracy.BurstRecoil); save it on the turret (TODO 66).
        private void CaptureBurstRecoil()
        {
            if (AttackVerb is Verb_LaunchProjectileCE verb)
            {
                ShotAccuracy.BurstRecoil recoil = verb.BurstRecoilState;
                savedRecoilLastShotIndex = recoil.lastShotIndex;
                savedRecoilLastShotTick = recoil.lastShotTick;
                savedRecoilPrevLateral = recoil.prevLateral;
                savedRecoilPrevVertical = recoil.prevVertical;
                savedRecoilVerticalSinceAim = recoil.verticalSinceAim;
            }
        }

        private void RestoreBurstRecoil()
        {
            if (AttackVerb is Verb_LaunchProjectileCE verb)
            {
                verb.BurstRecoilState = new ShotAccuracy.BurstRecoil
                {
                    lastShotIndex = savedRecoilLastShotIndex,
                    lastShotTick = savedRecoilLastShotTick,
                    prevLateral = savedRecoilPrevLateral,
                    prevVertical = savedRecoilPrevVertical,
                    verticalSinceAim = savedRecoilVerticalSinceAim,
                };
            }
        }

        // Points the gun's ammo comp back at this turret (vanilla makes the gun in PostMake and loads it in ExposeData).
        private void LinkGun()
        {
            CompAmmoUser ammo = CompAmmo;
            if (ammo != null)
            {
                ammo.turret = this;
            }
        }

        // The kernel declares its own Tick, BeginBurst, BurstComplete and DrawAt so that patches shared code applies to
        // "the backend turret's" methods land on kernel turrets only, as they land on CE's turrets only in the CE build,
        // instead of on vanilla's methods, which every vanilla turret runs. Each calls vanilla's at the point where vanilla
        // does that thing.

        protected override void Tick()
        {
            if (HasWorldTarget)
            {
                if (!ForcedTarget.IsValid)
                {
                    ClearWorldTarget(clearForced: false);
                }
                else if (Spawned && this.IsHashIntervalTick(30))
                {
                    ValidateWorldTarget();
                }
            }

            KeepAimInStep();
            // The shared inertial traverse (NonSnap turrets only; both calls check): one step before vanilla's tick, so a
            // shot fired in it leaves along this tick's heading, and vanilla's snap of the top (TurretTopTick) undone
            // after it, where the warm-up is also held until the top is on the target. Vanilla returns early while a
            // burst runs; the step before it turns the top then too, when the turret tracks mid-burst.
            TurretTrackingUtility.StepInertialTraversePreTick(this);
            base.Tick();
            TurretTrackingUtility.EnforceAuthoritativeRotationPostTick(this);
            if (!Spawned || !this.IsHashIntervalTick(ReloadCheckIntervalTicks))
            {
                return;
            }

            if (isReloading)
            {
                // A flag nothing is behind any more (it should not happen: the reload job clears it however it ends)
                // would keep the turret from firing for good.
                if (!IsBeingReloaded())
                {
                    isReloading = false;
                }
            }
            else if (mannableComp?.MannedNow == true)
            {
                TryOrderReload();
            }
            else if (!CurrentTarget.IsValid)
            {
                TryReloadViaAutoloader();
            }
        }

        // The aiming time of an aimed burst is held in the warm-up (Verb_LaunchProjectileCE.WarmupComplete). A warm-up
        // that has been ended (the target was lost, fire was held, the turret was switched off or left by its gunner)
        // drops the aim, so the next burst aims afresh; a gun taken out of Aimed Shot while aiming fires this tick.
        private void KeepAimInStep()
        {
            if (!(AttackVerb is Verb_LaunchProjectileCE verb) || !verb.IsAiming)
            {
                return;
            }

            if (base.burstWarmupTicksLeft <= 0)
            {
                verb.CancelAiming();
            }
            else if (CompFireModes?.CurrentAimMode != AimMode.AimedShot)
            {
                base.burstWarmupTicksLeft = 1;
            }
        }

        /// <summary>Asks the adjacent autoloaders, one after the other, to feed the turret. Returns whether one started.</summary>
        public bool TryReloadViaAutoloader()
        {
            foreach (Building_AutoloaderCE autoloader in Building_AutoloaderCE.AdjacentTo(this))
            {
                if (autoloader.StartReload(this))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>
        /// True when something is reloading the turret now: an adjacent autoloader is feeding it, or a pawn holding a
        /// reservation on it is on the reload job aimed at it. The turret's periodic check clears
        /// <see cref="isReloading"/> when this is false.
        /// </summary>
        protected virtual bool IsBeingReloaded()
        {
            if (Building_AutoloaderCE.AdjacentTo(this).Any(autoloader => autoloader.TargetTurret == this))
            {
                return true;
            }

            JobDef reloadJob = ReloadUtility.ReloadJobDef;
            foreach (ReservationManager.Reservation reservation in Map.reservationManager.ReservationsReadOnly)
            {
                Pawn pawn = reservation.Claimant;
                if (reservation.Target.Thing == this && pawn?.CurJob?.def == reloadJob && pawn.CurJob.targetA.Thing == this)
                {
                    return true;
                }
            }

            return false;
        }

        protected override void BeginBurst()
        {
            base.BeginBurst();
        }

        protected override void BurstComplete()
        {
            base.BurstComplete();
            if (CompAmmo?.EmptyMagazine == true)
            {
                TryOrderReload(forced: true);
            }
        }

        /// <summary>
        /// Reloads the turret when its magazine is not full of the selected ammo: an adjacent autoloader feeds it when one
        /// accepts (<see cref="TryReloadViaAutoloader"/>); otherwise the gunner of a manned player turret reloads it with
        /// its selected ammo, then mans it again. The gunner does nothing for a turret that is not the player's, when the
        /// turret is not manned now, or when it may not reload it (<see cref="ReloadUtility.CanReload"/>). Unless
        /// <paramref name="forced"/>, the gunner also waits until the magazine is empty and 5 seconds have passed since
        /// the last shot.
        /// </summary>
        public void TryOrderReload(bool forced = false)
        {
            CompAmmoUser comp = CompAmmo;
            if (!ReloadUtility.NeedsReload(this) || TryReloadViaAutoloader())
            {
                return;
            }

            // Only the player's gunners reload (non-player turrets keep their free magazine).
            if (Faction != Faction.OfPlayer || mannableComp?.MannedNow != true)
            {
                return;
            }

            if (!forced && (comp.CurMagCount > 0 || Find.TickManager.TicksGame - (AttackVerb?.LastShotTick ?? 0) < ReloadAfterFightTicks))
            {
                return;
            }

            Pawn gunner = mannableComp.ManningPawn;
            Job job = gunner == null ? null : ReloadUtility.TryMakeReloadJob(gunner, this);
            if (job != null)
            {
                // The manning job goes back to the front of the gunner's queue and resumes when the reload ends.
                gunner.jobs.StartJob(job, JobCondition.InterruptForced, resumeCurJobAfterwards: true);
            }
        }

        /// <summary>
        /// Vanilla's gizmos, then the ammunition gizmos (<see cref="AmmoGizmos"/>), then the fire-mode and aim-mode
        /// commands (<see cref="ModeGizmos"/>), as Combat Extended's turret puts its mode commands after its ammunition.
        /// </summary>
        public override IEnumerable<Gizmo> GetGizmos()
        {
            foreach (Gizmo gizmo in base.GetGizmos())
            {
                yield return gizmo;
            }

            foreach (Gizmo gizmo in AmmoGizmos.For(this))
            {
                yield return gizmo;
            }

            foreach (Gizmo gizmo in ModeGizmos.For(this))
            {
                yield return gizmo;
            }

            if (ShellingOrderUtility.CanShowWorldShellingGizmo(this))
            {
                var attackWorld = new Command_Action
                {
                    defaultLabel = "AMC_Standalone_AttackWorldTile".Translate(),
                    defaultDesc = "AMC_Standalone_AttackWorldTileDesc".Translate(),
                    icon = ShellingOrderUtility.AttackWorldTileIcon,
                    action = () => ShellingOrderUtility.BeginWorldTargeting(this),
                };
                if (Position.Roofed(Map))
                {
                    attackWorld.Disable("AMC_Standalone_WorldTargetRoofed".Translate());
                }
                else if (!Active)
                {
                    attackWorld.Disable();
                }

                yield return attackWorld;
            }
        }

        protected override void DrawAt(Vector3 drawLoc, bool flip = false)
        {
            base.DrawAt(drawLoc, flip);
        }

        /// <summary>
        /// Vanilla's inspect string, then the magazine, that it is reloading, and, when it cannot fire a shot, that it has
        /// no ammo.
        /// </summary>
        public override string GetInspectString()
        {
            string text = base.GetInspectString();
            var builder = new StringBuilder(text);
            if (HasWorldTarget)
            {
                if (builder.Length > 0)
                {
                    builder.AppendLine();
                }

                builder.Append("AMC_Standalone_WorldTargetInspect".Translate(worldTarget.Label));
            }

            CompAmmoUser ammo = CompAmmo;
            if (ammo == null || !ammo.UseAmmo)
            {
                return builder.ToString();
            }

            if (builder.Length > 0)
            {
                builder.AppendLine();
            }

            string ammoLabel = ammo.CurrentAmmo?.LabelCap.ToString() ?? "-";
            builder.Append("AMC_Standalone_Magazine".Translate(ammo.CurMagCount, ammo.MagSize, ammoLabel));
            if (isReloading)
            {
                builder.AppendLine();
                builder.Append("AMC_Standalone_TurretReloading".Translate());
            }

            bool canFire = AttackVerb is Verb_LaunchProjectileCE verb ? verb.HasAmmoForShot : ammo.HasAmmo;
            if (!canFire)
            {
                builder.AppendLine();
                builder.Append("AMC_Standalone_NoAmmo".Translate());
            }

            return builder.ToString();
        }
    }
}
