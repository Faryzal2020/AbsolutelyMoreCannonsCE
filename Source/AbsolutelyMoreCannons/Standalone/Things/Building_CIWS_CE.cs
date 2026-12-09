using System;
using System.Collections.Generic;
using System.Reflection;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Close-in weapon system turret in Standalone mode:
    /// acquires incoming hostile overhead projectiles and incoming skyfallers/drop pods early across the whole map/sky,
    /// fires bursts of real travelling air-intercept tracers with full barrel spin, muzzle flash, smoke, casings,
    /// and burst-loop audio, cycles round-robin bursts across multiple simultaneous targets while bullets remain in flight,
    /// and resolves per-arriving-bullet kill rolls with crash debris (Steel, ChunkSlagSteel, low-chance cargo loot) and
    /// body vaporization. Falls back to ground engagement via Verb 0 when no enabled air threat is in range.
    /// </summary>
    public class Building_CIWS_CE : Building_Turret_MultiVerbs
    {
        private static readonly FieldInfo HoldFireField = AccessTools.Field(typeof(Building_TurretGun), "holdFire");
        private static readonly FieldInfo TicksToImpactField = AccessTools.Field(typeof(Projectile), "ticksToImpact");
        private static readonly TurretCIWSExtension DefaultCiwsExtension = new TurretCIWSExtension();

        private static readonly List<Thing> SkyfallerContentsScratch = new List<Thing>(16);
        private static readonly List<Thing> LootCandidateScratch = new List<Thing>(16);
        private static readonly List<IThingHolder> ChildHolderScratch = new List<IThingHolder>(8);

        private readonly List<Thing> scanCandidates = new List<Thing>(16);
        private readonly List<int> scanCandidateIds = new List<int>(16);
        private readonly List<float> scanCandidateScores = new List<float>(16);
        private readonly List<Verb> scanCandidateVerbs = new List<Verb>(16);
        private List<int> engagedCycleTargetIds = new List<int>(16);
        private readonly HashSet<int> engagedCycleSetScratch = new HashSet<int>();

        private Thing airTarget;
        private int warmupTicksLeft;
        private int warmupTargetId = -1;
        private int burstShotsRemaining;
        private int shotCooldownTicks;
        private int interBurstCooldownTicks;
        private int ciwsShotCounter;
        private int lastEngagedTargetId = -1;

        /// <summary>Current incoming projectile or skyfaller being engaged, or null when idle / engaging ground targets.</summary>
        public Thing CurrentAirTarget => airTarget;

        /// <summary>Total hostile overhead projectiles destroyed by this turret during play.</summary>
        public int InterceptedProjectilesCount { get; private set; }

        /// <summary>Total hostile incoming skyfallers destroyed by this turret during play.</summary>
        public int InterceptedSkyfallersCount { get; private set; }

        private TurretCIWSExtension CiwsExtension => def?.GetModExtension<TurretCIWSExtension>() ?? DefaultCiwsExtension;

        private bool IsHoldingFire => HoldFireField != null && (bool)HoldFireField.GetValue(this);

        public override IEnumerable<Gizmo> GetGizmos()
        {
            foreach (Gizmo gizmo in base.GetGizmos())
            {
                yield return gizmo;
            }

            if (Faction == Faction.OfPlayer)
            {
                CompVerbDisabler disabler = Gun?.TryGetComp<CompVerbDisabler>();
                if (disabler != null)
                {
                    foreach (Gizmo gizmo in disabler.GetCiwsToggleGizmos())
                    {
                        yield return gizmo;
                    }
                }
            }
        }

        /// <summary>
        /// Yields ground targeting to active air threats; falls back to <see cref="Building_TurretGunCE.TryFindNewTarget"/>
        /// whenever no enabled air threat is in range.
        /// </summary>
        public override LocalTargetInfo TryFindNewTarget()
        {
            if (airTarget != null && !airTarget.Destroyed && airTarget.Spawned)
            {
                return LocalTargetInfo.Invalid;
            }

            if (CanRunCiwsAirDefense())
            {
                FindCiwsVerbs(out VerbCIWSProjectile projVerb, out VerbCIWSSkyfaller skyVerb);
                if (SelectNextAirTarget(projVerb, skyVerb, recordCycleReset: false, out _) != null)
                {
                    return LocalTargetInfo.Invalid;
                }
            }

            return base.TryFindNewTarget();
        }

        public override void DeSpawn(DestroyMode mode = DestroyMode.Vanish)
        {
            StopExternalBurstIfActive();
            airTarget = null;
            warmupTicksLeft = 0;
            warmupTargetId = -1;
            engagedCycleTargetIds.Clear();
            lastEngagedTargetId = -1;
            base.DeSpawn(mode);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_References.Look(ref airTarget, "amcCiwsAirTarget");
            Scribe_Values.Look(ref warmupTicksLeft, "amcCiwsWarmupTicksLeft", 0);
            Scribe_Values.Look(ref warmupTargetId, "amcCiwsWarmupTargetId", -1);
            Scribe_Values.Look(ref burstShotsRemaining, "amcCiwsBurstShotsRemaining", 0);
            Scribe_Values.Look(ref shotCooldownTicks, "amcCiwsShotCooldownTicks", 0);
            Scribe_Values.Look(ref interBurstCooldownTicks, "amcCiwsInterBurstCooldownTicks", 0);
            Scribe_Values.Look(ref ciwsShotCounter, "amcCiwsShotCounter", 0);
            Scribe_Values.Look(ref lastEngagedTargetId, "amcCiwsLastEngagedTargetId", -1);
            Scribe_Collections.Look(ref engagedCycleTargetIds, "amcCiwsEngagedCycleTargetIds", LookMode.Value);
            int projCount = InterceptedProjectilesCount;
            int skyCount = InterceptedSkyfallersCount;
            Scribe_Values.Look(ref projCount, "amcCiwsInterceptedProjectiles", 0);
            Scribe_Values.Look(ref skyCount, "amcCiwsInterceptedSkyfallers", 0);
            InterceptedProjectilesCount = projCount;
            InterceptedSkyfallersCount = skyCount;
            if (Scribe.mode == LoadSaveMode.PostLoadInit && engagedCycleTargetIds == null)
            {
                engagedCycleTargetIds = new List<int>(16);
            }
        }

        protected override void Tick()
        {
            if (shotCooldownTicks > 0)
            {
                shotCooldownTicks--;
            }
            if (interBurstCooldownTicks > 0)
            {
                interBurstCooldownTicks--;
            }

            if (!CanRunCiwsAirDefense())
            {
                StopExternalBurstIfActive();
                airTarget = null;
                warmupTicksLeft = 0;
                warmupTargetId = -1;
                base.Tick();
                return;
            }

            FindCiwsVerbs(out VerbCIWSProjectile projVerb, out VerbCIWSSkyfaller skyVerb);
            bool hadValidTarget = airTarget != null;
            if (!IsValidCurrentAirTarget(airTarget, projVerb, skyVerb, out Verb activeVerb))
            {
                StopExternalBurstIfActive();
                airTarget = SelectNextAirTarget(projVerb, skyVerb, recordCycleReset: true, out activeVerb);
                if (airTarget != null && activeVerb != null)
                {
                    BeginAirTargetWarmup(airTarget, activeVerb, playAcquireSound: !hadValidTarget);
                }
                else
                {
                    warmupTicksLeft = 0;
                    warmupTargetId = -1;
                }
            }
            else if (airTarget != null && activeVerb != null && warmupTargetId != airTarget.thingIDNumber && burstShotsRemaining <= 0)
            {
                BeginAirTargetWarmup(airTarget, activeVerb, playAcquireSound: false);
            }

            // Air threats take priority over auto-acquired ground targets (manual ForcedTarget bypasses CanRunCiwsAirDefense).
            if (airTarget != null && CurrentTarget.IsValid)
            {
                if (AttackVerb != null && AttackVerb.state == VerbState.Bursting)
                {
                    AttackVerb.Reset();
                }
                ResetCurrentTarget();
            }

            float steppedRot = float.NaN;
            float absAngleError = float.MaxValue;
            if (airTarget != null && !airTarget.Destroyed && airTarget.Spawned && activeVerb != null)
            {
                Vector3 targetPos = airTarget is Projectile p ? p.ExactPosition : airTarget.DrawPos;
                float wantedAngle = (targetPos - DrawPos).AngleFlat();
                TurretCIWSExtension ext = CiwsExtension;
                steppedRot = TurretTrackingUtility.StepInertialTraverseToAngle(
                    this,
                    wantedAngle,
                    burstShotsRemaining > 0,
                    out absAngleError,
                    ext.ciwsSlewSpeedMultiplier,
                    ext.minCiwsSlewDegPerTick);
            }

            // Advance CIWS warmup & feed external pre-spin state BEFORE base.Tick() ticks CompTurretBarrel,
            // matching CE's Building_TurretGunCE warmup -> SpinUp / DrySpinLoop / DrySpinDown lifecycle.
            bool readyToEngageAir = false;
            if (airTarget != null && !airTarget.Destroyed && airTarget.Spawned && activeVerb != null)
            {
                readyToEngageAir = StepAirWarmupBeforeCompTick(activeVerb, absAngleError);
            }
            else
            {
                GetComp<CompTurretBarrel>()?.NotifyExternalWarmupEnded();
            }

            base.Tick();

            if (!float.IsNaN(steppedRot))
            {
                TurretTrackingUtility.SyncTurretRotationFields(this, steppedRot);
            }

            if (readyToEngageAir && airTarget != null && !airTarget.Destroyed && airTarget.Spawned && activeVerb != null)
            {
                EngageAirTarget(activeVerb, steppedRot);
            }
        }

        private void BeginAirTargetWarmup(Thing target, Verb activeVerb, bool playAcquireSound)
        {
            if (playAcquireSound && Spawned && Map != null)
            {
                SoundDefOf.TurretAcquireTarget?.PlayOneShot(new TargetInfo(Position, Map, false));
            }

            warmupTargetId = target.thingIDNumber;
            float warmupSec = activeVerb?.verbProps?.warmupTime ?? 0f;
            warmupTicksLeft = warmupSec > 0f ? Mathf.Max(1, warmupSec.SecondsToTicks()) : 0;
            GetComp<CompTurretBarrel>()?.ResetShotAccumulator();
        }

        private bool StepAirWarmupBeforeCompTick(Verb activeVerb, float absAngleError)
        {
            CompTurretBarrel barrelComp = GetComp<CompTurretBarrel>();

            if (burstShotsRemaining > 0)
            {
                barrelComp?.NotifyExternalWarmupEnded();
                return true;
            }

            if (interBurstCooldownTicks > 0)
            {
                barrelComp?.NotifyExternalWarmupEnded();
                return false;
            }

            if (warmupTargetId != airTarget.thingIDNumber)
            {
                BeginAirTargetWarmup(airTarget, activeVerb, playAcquireSound: false);
            }

            TurretCIWSExtension ext = CiwsExtension;
            bool aligned = absAngleError <= ext.maxEngageAngleDelta;

            if (warmupTicksLeft > 0)
            {
                if (!(warmupTicksLeft == 1 && !aligned))
                {
                    warmupTicksLeft--;
                }
            }
            else if (!aligned)
            {
                // Hold at 1 warmup tick while slewing onto the target, matching NonSnap turret alignment.
                warmupTicksLeft = 1;
            }

            if (warmupTicksLeft > 0)
            {
                float estTraverseSec = EstimateCiwsRemainingTraverseSeconds(absAngleError, ext);
                barrelComp?.NotifyExternalWarmupTick(warmupTicksLeft, estTraverseSec);
                return false;
            }

            barrelComp?.NotifyExternalWarmupEnded();
            return true;
        }

        private float EstimateCiwsRemainingTraverseSeconds(float absAngle, TurretCIWSExtension ext)
        {
            if (!NonSnap || absAngle <= 0.1f)
            {
                return 0f;
            }

            float baseSpeed = NonSnapExtension != null ? Mathf.Max(0.01f, NonSnapExtension.speed) : 2.0f;
            float maxSpeedDegPerTick = Mathf.Max(ext.minCiwsSlewDegPerTick, baseSpeed * Mathf.Max(0.01f, ext.ciwsSlewSpeedMultiplier));
            float accelDegPerTickSq = TurretTrackingUtility.GetAngularAcceleration(this, out _, out _);
            float safeAccel = Mathf.Max(0.0001f, accelDegPerTickSq);
            float critAngle = (maxSpeedDegPerTick * maxSpeedDegPerTick) / safeAccel;
            float traverseTicks = absAngle <= critAngle
                ? 2f * Mathf.Sqrt(absAngle / safeAccel)
                : (absAngle / maxSpeedDegPerTick) + (maxSpeedDegPerTick / safeAccel);
            return traverseTicks / 60f;
        }

        private int ResolveCiwsBurstShotCount(Verb activeVerb, CompTurretBarrel barrelComp, TurretCIWSExtension ext)
        {
            if (barrelComp != null)
            {
                int selected = barrelComp.GetCurrentBurstCount();
                if (selected > 0)
                {
                    return selected;
                }
            }

            int verbBurst = activeVerb?.verbProps?.burstShotCount ?? 0;
            if (verbBurst > 0)
            {
                return verbBurst;
            }

            return Mathf.Max(1, ext.burstShotsPerTarget);
        }

        private int ResolveCiwsBurstCooldownTicks(Verb activeVerb, TurretCIWSExtension ext)
        {
            float cooldownSec = def?.building != null && def.building.turretBurstCooldownTime >= 0f
                ? def.building.turretBurstCooldownTime
                : -1f;

            if (cooldownSec < 0f && Gun != null)
            {
                cooldownSec = Gun.GetStatValue(StatDefOf.RangedWeapon_Cooldown);
            }

            int ticks = cooldownSec > 0f
                ? cooldownSec.SecondsToTicks()
                : Mathf.Max(1, ext.ticksBetweenBursts);

            var fcsStats = HarmonyPatches_AccuracyControl.GetFCSCompFromCaster(this)?.ActiveStats;
            if (fcsStats != null)
            {
                ticks = HarmonyPatches.ScaleBurstCooldown(ticks, fcsStats.cooldownMultiplier);
            }

            return Mathf.Max(1, ticks);
        }

        private void StopExternalBurstIfActive()
        {
            bool hadExternalActivity = burstShotsRemaining > 0 || warmupTicksLeft > 0;
            burstShotsRemaining = 0;
            warmupTicksLeft = 0;
            warmupTargetId = -1;
            if (hadExternalActivity)
            {
                GetComp<CompTurretBarrel>()?.NotifyExternalBurstEnded();
            }
            else
            {
                GetComp<CompTurretBarrel>()?.NotifyExternalWarmupEnded();
            }
        }

        internal void RecordProjectileIntercept() => InterceptedProjectilesCount++;

        internal void RecordSkyfallerIntercept() => InterceptedSkyfallersCount++;

        internal void AbortBurstOnTargetDestroyed(int targetId)
        {
            if (airTarget != null && airTarget.thingIDNumber == targetId)
            {
                bool wasFiring = burstShotsRemaining > 0;
                Verb cooldownVerb = null;
                if (wasFiring)
                {
                    FindCiwsVerbs(out VerbCIWSProjectile projVerb, out VerbCIWSSkyfaller skyVerb);
                    IsValidCurrentAirTarget(airTarget, projVerb, skyVerb, out cooldownVerb);
                }

                StopExternalBurstIfActive();
                lastEngagedTargetId = targetId;
                airTarget = null;
                if (wasFiring)
                {
                    interBurstCooldownTicks = Mathf.Max(interBurstCooldownTicks, ResolveCiwsBurstCooldownTicks(cooldownVerb, CiwsExtension));
                }
            }
        }

        private bool CanRunCiwsAirDefense()
        {
            return Spawned
                && Map != null
                && Active
                && !isReloading
                && !HasForcedTarget
                && !IsHoldingFire
                && !Position.Roofed(Map)
                && (MannableComp == null || MannableComp.MannedNow)
                && (CompAmmo == null || CompAmmo.HasAmmo);
        }

        private void FindCiwsVerbs(out VerbCIWSProjectile projVerb, out VerbCIWSSkyfaller skyVerb)
        {
            projVerb = null;
            skyVerb = null;
            List<Verb> verbs = GunCompEq?.AllVerbs;
            if (verbs == null)
            {
                return;
            }

            CompVerbDisabler disabler = Gun?.TryGetComp<CompVerbDisabler>();
            for (int i = 0; i < verbs.Count; i++)
            {
                if (disabler != null && disabler.IsDisabled(i))
                {
                    continue;
                }

                if (projVerb == null && verbs[i] is VerbCIWSProjectile pv)
                {
                    projVerb = pv;
                }
                else if (skyVerb == null && verbs[i] is VerbCIWSSkyfaller sv)
                {
                    skyVerb = sv;
                }
            }
        }

        private bool IsValidCurrentAirTarget(Thing target, VerbCIWSProjectile projVerb, VerbCIWSSkyfaller skyVerb, out Verb activeVerb)
        {
            activeVerb = null;
            if (target == null || target.Destroyed || !target.Spawned || target.Map != Map)
            {
                return false;
            }

            if (target is Projectile proj)
            {
                if (projVerb != null && IsValidProjectileTarget(proj, projVerb.CiwsRange))
                {
                    activeVerb = projVerb;
                    return true;
                }

                return false;
            }

            if (target is Skyfaller sf && skyVerb != null && IsValidSkyfallerTarget(sf, skyVerb.CiwsRange))
            {
                activeVerb = skyVerb;
                return true;
            }

            return false;
        }

        private Thing SelectNextAirTarget(VerbCIWSProjectile projVerb, VerbCIWSSkyfaller skyVerb, bool recordCycleReset, out Verb activeVerb)
        {
            activeVerb = null;
            if (Map == null)
            {
                return null;
            }

            scanCandidates.Clear();
            scanCandidateIds.Clear();
            scanCandidateScores.Clear();
            scanCandidateVerbs.Clear();

            float curRot = top?.CurRotation ?? 0f;
            Vector3 origin = DrawPos;

            if (projVerb != null && projVerb.CiwsRange > 0f)
            {
                CollectProjectileCandidates(projVerb, origin, curRot);
            }

            // Engage incoming overhead shells with strict priority; otherwise collect all incoming skyfallers for round-robin bursts.
            if (scanCandidates.Count == 0 && skyVerb != null && skyVerb.CiwsRange > 0f)
            {
                CollectSkyfallerCandidates(skyVerb, origin, curRot);
            }

            if (scanCandidates.Count == 0)
            {
                if (recordCycleReset && engagedCycleTargetIds.Count > 0)
                {
                    engagedCycleTargetIds.Clear();
                    lastEngagedTargetId = -1;
                }
                return null;
            }

            engagedCycleSetScratch.Clear();
            for (int i = 0; i < engagedCycleTargetIds.Count; i++)
            {
                engagedCycleSetScratch.Add(engagedCycleTargetIds[i]);
            }

            int pick = CIWSRules.PickNextRoundRobinIndex(scanCandidateIds, scanCandidateScores, engagedCycleSetScratch, lastEngagedTargetId, out bool cycleReset);
            if (pick < 0 || pick >= scanCandidates.Count)
            {
                return null;
            }

            if (recordCycleReset && cycleReset)
            {
                engagedCycleTargetIds.Clear();
            }

            activeVerb = scanCandidateVerbs[pick];
            return scanCandidates[pick];
        }

        private void CollectProjectileCandidates(VerbCIWSProjectile projVerb, Vector3 origin, float curRot)
        {
            float range = projVerb.CiwsRange;
            List<Thing> projectiles = Map.listerThings.ThingsInGroup(ThingRequestGroup.Projectile);
            for (int i = 0; i < projectiles.Count; i++)
            {
                if (!(projectiles[i] is Projectile proj) || !IsValidProjectileTarget(proj, range))
                {
                    continue;
                }

                float dist = (proj.ExactPosition - origin).MagnitudeHorizontal();
                float ticksRemaining = TicksToImpactField != null
                    ? Mathf.Max(0f, (int)TicksToImpactField.GetValue(proj))
                    : 60f;
                float angleDelta = Mathf.Abs(Mathf.DeltaAngle(curRot, (proj.ExactPosition - origin).AngleFlat()));
                float score = CIWSRules.ProjectileThreatScore(dist, range, ticksRemaining) + angleDelta * 0.08f;

                scanCandidates.Add(proj);
                scanCandidateIds.Add(proj.thingIDNumber);
                scanCandidateScores.Add(score);
                scanCandidateVerbs.Add(projVerb);
            }
        }

        private void CollectSkyfallerCandidates(VerbCIWSSkyfaller skyVerb, Vector3 origin, float curRot)
        {
            float range = skyVerb.CiwsRange;
            List<Thing> holders = Map.listerThings.ThingsInGroup(ThingRequestGroup.ThingHolder);
            for (int i = 0; i < holders.Count; i++)
            {
                if (!(holders[i] is Skyfaller sf) || !IsValidSkyfallerTarget(sf, range))
                {
                    continue;
                }

                float dist = SkyfallerEffectiveDistance(sf, origin);
                float angleDelta = Mathf.Abs(Mathf.DeltaAngle(curRot, (sf.DrawPos - origin).AngleFlat()));
                float score = CIWSRules.SkyfallerThreatScore(dist, range, sf.ticksToImpact) + angleDelta * 0.08f;

                scanCandidates.Add(sf);
                scanCandidateIds.Add(sf.thingIDNumber);
                scanCandidateScores.Add(score);
                scanCandidateVerbs.Add(skyVerb);
            }
        }

        private float SkyfallerEffectiveDistance(Skyfaller sf, Vector3 origin)
        {
            float landingDist = (sf.Position.ToVector3Shifted() - origin).MagnitudeHorizontal();
            float drawDist = (sf.DrawPos - origin).MagnitudeHorizontal();
            return Mathf.Min(landingDist, drawDist);
        }

        private bool IsValidProjectileTarget(Projectile proj, float range)
        {
            if (proj == null || proj.Destroyed || !proj.Spawned || proj.Map != Map)
            {
                return false;
            }

            if (proj is ProjectileCE ownCiws && ownCiws.IsCiwsAirIntercept)
            {
                return false;
            }

            bool isOverhead = (proj is ProjectileCE pce && pce.overhead) || proj.def?.projectile?.flyOverhead == true;
            if (!isOverhead)
            {
                return false;
            }

            Faction sourceFaction = (proj as ProjectileCE)?.LaunchFaction ?? proj.Launcher?.Faction;
            if (sourceFaction == null || Faction == null || !sourceFaction.HostileTo(Faction))
            {
                return false;
            }

            float dist = (proj.ExactPosition - DrawPos).MagnitudeHorizontal();
            if (dist > range)
            {
                return false;
            }

            CompFireArc arc = CompFireArc;
            return arc == null || arc.WithinFireArc(proj);
        }

        private bool IsValidSkyfallerTarget(Skyfaller sf, float range)
        {
            if (sf == null || sf.Destroyed || !sf.Spawned || sf.Map != Map || sf.ticksToImpact <= 0)
            {
                return false;
            }

            // Engage immediately as soon as either the pod's landing zone or visual high-altitude skyfaller enters CIWS range.
            if (SkyfallerEffectiveDistance(sf, DrawPos) > range)
            {
                return false;
            }

            CompFireArc arc = CompFireArc;
            if (arc != null && !arc.WithinFireArc(sf))
            {
                return false;
            }

            if (!IsSkyfallerHostileTo(sf, Faction))
            {
                return false;
            }

            if (Faction == Faction.OfPlayer)
            {
                Map?.GetComponent<MapComponent_CIWSRaidTracker>()?.NotifyHostileSkyfallerDetected(sf);
            }

            return true;
        }

        internal static bool IsSkyfallerHostileTo(Skyfaller sf, Faction referenceFaction)
        {
            if (sf == null || referenceFaction == null)
            {
                return false;
            }

            if (sf.Faction != null)
            {
                return sf.Faction.HostileTo(referenceFaction);
            }

            SkyfallerContentsScratch.Clear();
            ThingOwnerUtility.GetAllThingsRecursively(sf, SkyfallerContentsScratch, allowUnreal: true, passCheck: null);
            for (int i = 0; i < SkyfallerContentsScratch.Count; i++)
            {
                Thing inner = SkyfallerContentsScratch[i];
                if (inner != null && !ReferenceEquals(inner, sf) && inner.Faction != null && inner.Faction.HostileTo(referenceFaction))
                {
                    return true;
                }
            }

            return false;
        }

        private void EngageAirTarget(Verb activeVerb, float nextRot)
        {
            TurretCIWSExtension ext = CiwsExtension;
            CompTurretBarrel barrelComp = GetComp<CompTurretBarrel>();

            if (burstShotsRemaining <= 0)
            {
                if (interBurstCooldownTicks > 0)
                {
                    return;
                }

                burstShotsRemaining = ResolveCiwsBurstShotCount(activeVerb, barrelComp, ext);
                barrelComp?.ResetShotAccumulator();
            }

            if (shotCooldownTicks > 0)
            {
                return;
            }

            float maxRpm = barrelComp?.GetMaxRPM() ?? 0f;
            int shotInterval = CIWSRules.ShotIntervalTicksFromRpm(maxRpm, ext.ticksBetweenShots);
            int subTickShots = (ext.ticksBetweenShots <= 0 && barrelComp != null && maxRpm > 3600f)
                ? barrelComp.ConsumeShotsForCurrentTick()
                : 1;
            int shotsToFire = Mathf.Min(burstShotsRemaining, Mathf.Max(1, subTickShots));

            CompAmmoUser ammo = CompAmmo;
            ThingDef roundDef = ammo?.CurAmmoProjectile ?? activeVerb.verbProps?.defaultProjectile ?? AttackVerb?.verbProps?.defaultProjectile;
            Vector3 targetPos = airTarget is Projectile proj ? proj.ExactPosition : airTarget.DrawPos;
            Vector3 forward = Quaternion.AngleAxis(nextRot, Vector3.up) * Vector3.forward;
            float spawnOffset = barrelComp?.Extension?.firingAnimation?.projectileSpawnOffset ?? 3.5f;
            Vector3 barrelOffset = barrelComp != null ? barrelComp.GetCurrentBarrelOffset() : Vector3.zero;
            Vector3 muzzle = DrawPos + barrelOffset + forward * spawnOffset;
            if (!muzzle.InBounds(Map))
            {
                muzzle = DrawPos + forward * 1.5f;
            }

            float maxRange = Mathf.Max(1f, activeVerb.verbProps?.range ?? 75f);
            float dist = (targetPos - DrawPos).MagnitudeHorizontal();
            StatDef sightsStat = DefDatabase<StatDef>.GetNamedSilentFail("SightsEfficiency");
            float sights = sightsStat != null && Gun != null ? Gun.GetStatValue(sightsStat) : 1f;

            float destroyChance;
            if (airTarget is Projectile)
            {
                destroyChance = CIWSRules.EffectiveHitDestroyChance(ext.projectileDestroyChancePerHit, dist, maxRange, sights, 1f);
            }
            else if (airTarget is Skyfaller sf)
            {
                float targetFactor = CIWSSkyfallerHealth.IsShuttle(sf) ? ext.heavySkyfallerDestroyChanceFactor : 1f;
                destroyChance = CIWSRules.EffectiveHitDestroyChance(ext.dropPodDestroyChancePerHit, dist, maxRange, sights, targetFactor);
            }
            else
            {
                destroyChance = 0.25f;
            }

            float roundSpeed = roundDef?.projectile?.speed ?? 110f;
            float subTickSpacing = (shotsToFire > 1 && maxRpm > 0f) ? (60f * roundSpeed) / maxRpm : 0f;

            int firedCount = 0;
            for (int i = 0; i < shotsToFire; i++)
            {
                if (airTarget == null || airTarget.Destroyed || !airTarget.Spawned)
                {
                    break;
                }

                if (ammo != null && ammo.UseAmmo && !ammo.TryReduceAmmoCount(1))
                {
                    StopExternalBurstIfActive();
                    airTarget = null;
                    TryOrderReload(forced: true);
                    return;
                }

                firedCount++;
                ciwsShotCounter++;
                burstShotsRemaining--;

                Vector3 shotMuzzle = muzzle;
                if (shotsToFire > 1 && subTickSpacing > 0f)
                {
                    float advance = (shotsToFire - 1 - i) * subTickSpacing;
                    Vector3 candidate = muzzle + forward * advance;
                    if (candidate.InBounds(Map))
                    {
                        shotMuzzle = candidate;
                    }
                }

                // Spawn real visual air-intercept bullet/tracer streaming toward the airborne target.
                if (roundDef != null && Map != null)
                {
                    Thing launcher = MannableComp?.ManningPawn ?? (Thing)this;
                    Thing equipment = Gun ?? (Thing)this;
                    Vector2 jitter2D = Rand.InsideUnitCircle * Mathf.Max(0f, ext.bulletJitterRadius);
                    Vector3 jitter = new Vector3(jitter2D.x, 0f, jitter2D.y);

                    Thing spawned = GenSpawn.Spawn(roundDef, Position, Map);
                    if (spawned is ProjectileCE projCe)
                    {
                        projCe.LaunchCiwsAirIntercept(this, launcher, equipment, shotMuzzle, airTarget, targetPos,
                            roundSpeed, destroyChance, ciwsShotCounter, jitter);
                    }
                    else
                    {
                        spawned.Destroy(DestroyMode.Vanish);
                        NotifyCiwsBulletArrived(this, airTarget, targetPos, destroyChance, ciwsShotCounter);
                    }
                }
                else
                {
                    NotifyCiwsBulletArrived(this, airTarget, targetPos, destroyChance, ciwsShotCounter);
                }

                if (roundDef != null && activeVerb is Verb_LaunchProjectileCE vce)
                {
                    try
                    {
                        Casings.Throw(vce, roundDef, nextRot);
                    }
                    catch
                    {
                    }
                }
            }

            if (firedCount <= 0)
            {
                return;
            }

            shotCooldownTicks = shotInterval;

            // Full rotary cannon visual & audio suite (barrel spin, muzzle flash, burst-loop audio, tail sound, smoke, casings).
            SoundDef tailSound = activeVerb.verbProps?.soundCastTail ?? AttackVerb?.verbProps?.soundCastTail;
            if (barrelComp != null)
            {
                barrelComp.NotifyExternalBurstShot(shotInterval + 3);
                bool hasCustomBurstAudio = barrelComp.Extension?.firingAnimation != null
                    && (!string.IsNullOrEmpty(barrelComp.Extension.firingAnimation.startBurstSound)
                        || !string.IsNullOrEmpty(barrelComp.Extension.firingAnimation.burstSound));
                if (!hasCustomBurstAudio)
                {
                    (activeVerb.verbProps?.soundCast ?? AttackVerb?.verbProps?.soundCast)?.PlayOneShot(new TargetInfo(Position, Map));
                }
            }
            else
            {
                if (muzzle.InBounds(Map))
                {
                    FleckMaker.ThrowMicroSparks(muzzle, Map);
                }
                (activeVerb.verbProps?.soundCast ?? AttackVerb?.verbProps?.soundCast)?.PlayOneShot(new TargetInfo(Position, Map));
            }

            if (Map != null)
            {
                tailSound?.PlayOneShotOnCamera(Map);
            }

            GetComp<CompTurretSmoker>()?.OnFired(nextRot);
            GetComp<CompTracerLine>()?.OnFired();

            // If a synchronous fallback hit already destroyed airTarget inside the loop, AbortBurstOnTargetDestroyed handled cleanup.
            if (airTarget == null)
            {
                return;
            }

            // Conclude burst cleanly with full turret cooldown & spin-down audio, then cycle to next surviving air threat.
            if (burstShotsRemaining <= 0)
            {
                barrelComp?.NotifyExternalBurstEnded();
                lastEngagedTargetId = airTarget.thingIDNumber;
                if (!engagedCycleTargetIds.Contains(lastEngagedTargetId))
                {
                    engagedCycleTargetIds.Add(lastEngagedTargetId);
                }
                interBurstCooldownTicks = ResolveCiwsBurstCooldownTicks(activeVerb, ext);
                airTarget = null;
                warmupTicksLeft = 0;
                warmupTargetId = -1;
            }
        }

        /// <summary>
        /// Resolves a travelling CIWS bullet reaching its air target: sparks, per-bullet kill chance roll,
        /// projectile detonation, or drop-pod shootdown (raiders vaporized; steel, slag, and low-chance cargo scattered).
        /// </summary>
        internal static void NotifyCiwsBulletArrived(Building_CIWS_CE ownerTurret, Thing target, Vector3 hitPos, float destroyChance, int shotSerial)
        {
            if (target == null || target.Destroyed || !target.Spawned || target.Map == null)
            {
                return;
            }

            Map map = target.Map;
            if (hitPos.InBounds(map))
            {
                FleckMaker.ThrowMicroSparks(hitPos, map);
            }

            int seed = ((ownerTurret?.thingIDNumber ?? 17) * 397) ^ target.thingIDNumber;
            if (!CIWSRules.ShouldInterceptShot(seed, shotSerial, destroyChance))
            {
                return;
            }

            if (target is Projectile proj)
            {
                if (hitPos.InBounds(map))
                {
                    FleckMaker.ThrowSmoke(hitPos, map, 1.4f);
                    FleckMaker.Static(hitPos, map, FleckDefOf.ExplosionFlash, 1.2f);
                }

                ownerTurret?.RecordProjectileIntercept();
                ownerTurret?.AbortBurstOnTargetDestroyed(proj.thingIDNumber);
                proj.Destroy(DestroyMode.Vanish);
                return;
            }

            if (target is Skyfaller sf)
            {
                if (ownerTurret == null || ownerTurret.Faction == Faction.OfPlayer)
                {
                    map.GetComponent<MapComponent_CIWSRaidTracker>()?.NotifySkyfallerShotDown(sf, sf.Position.ClampInsideMap(map));
                }
                ownerTurret?.RecordSkyfallerIntercept();
                ownerTurret?.AbortBurstOnTargetDestroyed(sf.thingIDNumber);
                DestroySkyfallerWithCrashDebris(sf, map, ownerTurret?.CiwsExtension ?? DefaultCiwsExtension);
            }
        }

        private static void DestroySkyfallerWithCrashDebris(Skyfaller sf, Map map, TurretCIWSExtension ext)
        {
            IntVec3 crashCenter = sf.Position.ClampInsideMap(map);

            if (sf.DrawPos.InBounds(map))
            {
                FleckMaker.Static(sf.DrawPos, map, FleckDefOf.ExplosionFlash, 2.8f);
                FleckMaker.ThrowSmoke(sf.DrawPos, map, 3.0f);
                FleckMaker.ThrowMicroSparks(sf.DrawPos, map);
            }

            FleckMaker.ThrowDustPuffThick(crashCenter.ToVector3Shifted(), map, 2.8f, new Color(0.55f, 0.52f, 0.48f, 0.8f));
            DefDatabase<SoundDef>.GetNamedSilentFail("Explosion_Bomb")?.PlayOneShot(new TargetInfo(crashCenter, map));

            // 1. Collect candidate cargo / raider gear items before destroying any pawns.
            SkyfallerContentsScratch.Clear();
            LootCandidateScratch.Clear();
            ThingOwnerUtility.GetAllThingsRecursively(sf, SkyfallerContentsScratch, allowUnreal: true, passCheck: null);
            for (int i = 0; i < SkyfallerContentsScratch.Count; i++)
            {
                Thing inner = SkyfallerContentsScratch[i];
                if (inner == null || inner.Destroyed || ReferenceEquals(inner, sf))
                {
                    continue;
                }

                if (inner is Pawn || inner is Corpse || inner is Skyfaller)
                {
                    continue;
                }

                if (inner.def != null && inner.def.category == ThingCategory.Item && !inner.def.destroyOnDrop)
                {
                    LootCandidateScratch.Add(inner);
                }
            }

            float radius = Mathf.Max(1.5f, ext.crashScatterRadius);
            for (int i = 0; i < LootCandidateScratch.Count; i++)
            {
                Thing item = LootCandidateScratch[i];
                if (item.Destroyed || ext.cargoLootDropChance <= 0f || !Rand.Chance(ext.cargoLootDropChance))
                {
                    continue;
                }

                if (item.holdingOwner != null && !item.holdingOwner.Remove(item))
                {
                    continue;
                }

                if (item.stackCount > 1)
                {
                    int maxKeep = Mathf.Max(1, Mathf.CeilToInt(item.stackCount * 0.6f));
                    item.stackCount = Rand.RangeInclusive(1, maxKeep);
                }

                if (item.def.useHitPoints)
                {
                    item.HitPoints = Mathf.Clamp(Mathf.RoundToInt(item.MaxHitPoints * Rand.Range(0.25f, 0.80f)), 1, item.MaxHitPoints);
                }

                ScatterCrashThing(item, crashCenter, map, radius, forbid: true);
            }
            LootCandidateScratch.Clear();

            // 2. Scatter Steel & ChunkSlagSteel + ash scorch around the landing site.
            int steelRemaining = Mathf.Max(0, ext.crashSteelCount.RandomInRange);
            if (steelRemaining > 0 && ThingDefOf.Steel != null)
            {
                int piles = steelRemaining >= 16 ? 2 : 1;
                for (int p = 0; p < piles && steelRemaining > 0; p++)
                {
                    int amt = (p == piles - 1) ? steelRemaining : Mathf.Max(1, steelRemaining / 2);
                    steelRemaining -= amt;
                    Thing steel = ThingMaker.MakeThing(ThingDefOf.Steel);
                    steel.stackCount = Math.Min(amt, ThingDefOf.Steel.stackLimit);
                    ScatterCrashThing(steel, crashCenter, map, radius, forbid: true);
                }
            }

            int slagCount = Mathf.Max(0, ext.crashSlagCount.RandomInRange);
            if (slagCount > 0 && ThingDefOf.ChunkSlagSteel != null)
            {
                for (int s = 0; s < slagCount; s++)
                {
                    Thing slag = ThingMaker.MakeThing(ThingDefOf.ChunkSlagSteel);
                    ScatterCrashThing(slag, crashCenter, map, radius, forbid: true);
                }
            }

            if (ThingDefOf.Filth_Ash != null)
            {
                for (int a = 0; a < 2; a++)
                {
                    IntVec3 ashCell = RandomWalkableCrashCell(crashCenter, map, 2.2f);
                    if (ashCell.IsValid)
                    {
                        FilthMaker.TryMakeFilth(ashCell, map, ThingDefOf.Filth_Ash, 1);
                    }
                }
            }

            // 3. Vaporize all remaining pawns and contents cleanly (0 corpses, 0 surviving raiders).
            DestroyHolderContentsRecursively(sf);
            SkyfallerContentsScratch.Clear();
            CIWSSkyfallerHealth.Clear(sf);
            if (!sf.Destroyed)
            {
                sf.Destroy(DestroyMode.Vanish);
            }
        }

        private static void DestroyHolderContentsRecursively(IThingHolder holder)
        {
            if (holder == null)
            {
                return;
            }

            List<IThingHolder> children = new List<IThingHolder>(4);
            holder.GetChildHolders(children);
            for (int i = 0; i < children.Count; i++)
            {
                DestroyHolderContentsRecursively(children[i]);
            }

            ThingOwner direct = holder.GetDirectlyHeldThings();
            if (direct != null)
            {
                direct.ClearAndDestroyContents(DestroyMode.Vanish);
            }
        }

        private static void ScatterCrashThing(Thing thing, IntVec3 center, Map map, float radius, bool forbid)
        {
            if (thing == null || thing.Destroyed || map == null)
            {
                return;
            }

            IntVec3 spot = RandomWalkableCrashCell(center, map, radius);
            if (!spot.IsValid)
            {
                spot = center;
            }

            if (GenPlace.TryPlaceThing(thing, spot, map, ThingPlaceMode.Near, out Thing placed))
            {
                if (forbid && placed != null && !placed.Destroyed && placed.Spawned)
                {
                    placed.SetForbidden(true, warnOnFail: false);
                }
            }
            else if (!thing.Destroyed)
            {
                thing.Destroy(DestroyMode.Vanish);
            }
        }

        private static IntVec3 RandomWalkableCrashCell(IntVec3 center, Map map, float radius)
        {
            for (int attempt = 0; attempt < 12; attempt++)
            {
                Vector2 off = Rand.InsideUnitCircle * radius;
                IntVec3 c = new IntVec3(center.x + Mathf.RoundToInt(off.x), 0, center.z + Mathf.RoundToInt(off.y));
                if (c.InBounds(map) && c.Walkable(map))
                {
                    return c;
                }
            }

            return center.Walkable(map) ? center : IntVec3.Invalid;
        }
    }
}
