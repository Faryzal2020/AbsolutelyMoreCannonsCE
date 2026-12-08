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
    /// A close-in weapon system turret: intercepts incoming hostile overhead projectiles and incoming hostile drop
    /// pods / skyfallers using its <see cref="VerbCIWS"/> verbs when enabled, and falls back to its primary ground
    /// verb (<see cref="Building_Turret_MultiVerbs.AttackVerb"/>) whenever no enabled air threat is in range (TODO 56).
    /// </summary>
    public class Building_CIWS_CE : Building_Turret_MultiVerbs
    {
        private const int InterceptShotCooldownTicks = 3;
        private const float MaxEngageAngleDeltaDeg = 20f;
        private const float MinimumSlewDegPerTick = 2f;

        private static readonly FieldInfo HoldFireField = AccessTools.Field(typeof(Building_TurretGun), "holdFire");
        private static readonly FieldInfo TicksToImpactField = AccessTools.Field(typeof(Projectile), "ticksToImpact");
        private static readonly StatDef SightsEfficiencyStat = DefDatabase<StatDef>.GetNamedSilentFail("SightsEfficiency");
        private static readonly List<Thing> SkyfallerContentsScratch = new List<Thing>(16);

        private Thing airTarget;
        private int ciwsCooldownTicks;
        private int ciwsShotCounter;

        /// <summary>Current incoming projectile or skyfaller being tracked, or null when idle / engaging ground targets.</summary>
        public Thing CurrentAirTarget => airTarget;

        /// <summary>Total hostile overhead projectiles destroyed by this turret during play.</summary>
        public int InterceptedProjectilesCount { get; private set; }

        /// <summary>Total hostile incoming skyfallers destroyed by this turret during play.</summary>
        public int InterceptedSkyfallersCount { get; private set; }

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
        /// (which uses Verb 0 <see cref="Verb_ShootCE"/>) whenever no enabled air threat is in range (TODO 56).
        /// </summary>
        public override LocalTargetInfo TryFindNewTarget()
        {
            if (airTarget != null && !airTarget.Destroyed && airTarget.Spawned)
            {
                return LocalTargetInfo.Invalid;
            }

            if (CanRunCiwsAirDefense() && ScanBestAirTarget(out _, out _) != null)
            {
                return LocalTargetInfo.Invalid;
            }

            return base.TryFindNewTarget();
        }

        public override void DeSpawn(DestroyMode mode = DestroyMode.Vanish)
        {
            airTarget = null;
            base.DeSpawn(mode);
        }

        protected override void Tick()
        {
            if (ciwsCooldownTicks > 0)
            {
                ciwsCooldownTicks--;
            }

            bool canAct = CanRunCiwsAirDefense();
            VerbCIWSProjectile projVerb = null;
            VerbCIWSSkyfaller skyVerb = null;
            Verb activeVerb = null;

            if (!canAct)
            {
                airTarget = null;
                base.Tick();
                return;
            }

            FindCiwsVerbs(out projVerb, out skyVerb);
            if (!IsValidCurrentAirTarget(airTarget, projVerb, skyVerb, out activeVerb))
            {
                airTarget = ScanBestAirTarget(out VerbCIWS scannedVerb, out activeVerb);
                if (scannedVerb != null && activeVerb == null)
                {
                    activeVerb = scannedVerb;
                }
            }

            // Air threats take priority over auto-acquired ground targets (manual ForcedTarget already bypassed canAct).
            if (airTarget != null && CurrentTarget.IsValid)
            {
                ResetCurrentTarget();
            }

            base.Tick();

            if (airTarget != null && !airTarget.Destroyed && airTarget.Spawned && activeVerb != null)
            {
                EngageAirTarget(activeVerb);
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

        private Thing ScanBestAirTarget(out VerbCIWS matchedVerb, out Verb activeVerb)
        {
            matchedVerb = null;
            activeVerb = null;
            FindCiwsVerbs(out VerbCIWSProjectile projVerb, out VerbCIWSSkyfaller skyVerb);

            if (projVerb != null)
            {
                Thing bestProj = FindBestProjectile(projVerb.CiwsRange);
                if (bestProj != null)
                {
                    matchedVerb = projVerb;
                    activeVerb = projVerb;
                    return bestProj;
                }
            }

            if (skyVerb != null)
            {
                Thing bestSky = FindBestSkyfaller(skyVerb.CiwsRange);
                if (bestSky != null)
                {
                    matchedVerb = skyVerb;
                    activeVerb = skyVerb;
                    return bestSky;
                }
            }

            return null;
        }

        private Thing FindBestProjectile(float range)
        {
            if (range <= 0f || Map == null)
            {
                return null;
            }

            List<Thing> projectiles = Map.listerThings.ThingsInGroup(ThingRequestGroup.Projectile);
            Thing best = null;
            float bestScore = float.MaxValue;
            Vector3 origin = DrawPos;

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
                float score = CIWSRules.ProjectileThreatScore(dist, range, ticksRemaining);
                if (score < bestScore)
                {
                    bestScore = score;
                    best = proj;
                }
            }

            return best;
        }

        private Thing FindBestSkyfaller(float range)
        {
            if (range <= 0f || Map == null)
            {
                return null;
            }

            List<Thing> holders = Map.listerThings.ThingsInGroup(ThingRequestGroup.ThingHolder);
            Thing best = null;
            float bestScore = float.MaxValue;
            Vector3 origin = DrawPos;

            for (int i = 0; i < holders.Count; i++)
            {
                if (!(holders[i] is Skyfaller sf) || !IsValidSkyfallerTarget(sf, range))
                {
                    continue;
                }

                float dist = (sf.DrawPos - origin).MagnitudeHorizontal();
                float score = CIWSRules.SkyfallerThreatScore(dist, range, sf.ticksToImpact);
                if (score < bestScore)
                {
                    bestScore = score;
                    best = sf;
                }
            }

            return best;
        }

        private bool IsValidProjectileTarget(Projectile proj, float range)
        {
            if (proj == null || proj.Destroyed || !proj.Spawned || proj.Map != Map)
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

            float dist = (sf.DrawPos - DrawPos).MagnitudeHorizontal();
            if (dist > range)
            {
                return false;
            }

            CompFireArc arc = CompFireArc;
            if (arc != null && !arc.WithinFireArc(sf))
            {
                return false;
            }

            return IsHostileSkyfaller(sf);
        }

        private bool IsHostileSkyfaller(Skyfaller sf)
        {
            if (Faction == null)
            {
                return false;
            }

            if (sf.Faction != null)
            {
                return sf.Faction.HostileTo(Faction);
            }

            SkyfallerContentsScratch.Clear();
            ThingOwnerUtility.GetAllThingsRecursively(sf, SkyfallerContentsScratch, allowUnreal: true, passCheck: null);
            for (int i = 0; i < SkyfallerContentsScratch.Count; i++)
            {
                Thing inner = SkyfallerContentsScratch[i];
                if (inner != null && !ReferenceEquals(inner, sf) && inner.Faction != null && inner.Faction.HostileTo(Faction))
                {
                    return true;
                }
            }

            return false;
        }

        private void EngageAirTarget(Verb activeVerb)
        {
            Vector3 targetPos = airTarget is Projectile p ? p.ExactPosition : airTarget.DrawPos;
            float wantedAngle = (targetPos - DrawPos).AngleFlat();
            float curRot = top?.CurRotation ?? 0f;
            float slewStep = NonSnapExtension != null
                ? Mathf.Max(MinimumSlewDegPerTick, NonSnapExtension.speed)
                : 8f;
            float nextRot = Mathf.MoveTowardsAngle(curRot, wantedAngle, slewStep);
            if (top != null)
            {
                top.CurRotation = nextRot;
            }

            TurretTrackingUtility.ForgetTraverseState(thingIDNumber);

            if (Mathf.Abs(Mathf.DeltaAngle(nextRot, wantedAngle)) > MaxEngageAngleDeltaDeg || ciwsCooldownTicks > 0)
            {
                return;
            }

            CompAmmoUser ammo = CompAmmo;
            if (ammo != null && ammo.UseAmmo && !ammo.TryReduceAmmoCount(1))
            {
                airTarget = null;
                TryOrderReload(forced: true);
                return;
            }

            ciwsCooldownTicks = InterceptShotCooldownTicks;
            ciwsShotCounter++;

            ThrowMuzzleEffect(nextRot, activeVerb);

            float maxRange = Mathf.Max(1f, activeVerb.verbProps?.range ?? 75f);
            float dist = (targetPos - DrawPos).MagnitudeHorizontal();

            if (airTarget is Projectile proj)
            {
                float sights = SightsEfficiencyStat != null && Gun != null ? Gun.GetStatValue(SightsEfficiencyStat) : 1f;
                float chance = CIWSRules.ProjectileInterceptChance(dist, maxRange, sights);
                if (CIWSRules.ShouldInterceptShot(thingIDNumber ^ proj.thingIDNumber, ciwsShotCounter, chance))
                {
                    if (Map != null)
                    {
                        FleckMaker.ThrowMicroSparks(proj.ExactPosition, Map);
                        FleckMaker.ThrowSmoke(proj.ExactPosition, Map, 1.2f);
                    }

                    InterceptedProjectilesCount++;
                    proj.Destroy(DestroyMode.Vanish);
                    airTarget = null;
                }
            }
            else if (airTarget is Skyfaller sf)
            {
                ThingDef roundProj = ammo?.CurAmmoProjectile ?? activeVerb.verbProps?.defaultProjectile;
                float bulletDamage = roundProj?.projectile?.GetDamageAmount(null) ?? 15f;
                float scaledDamage = CIWSRules.SkyfallerShotDamage(bulletDamage, dist, maxRange);

                if (Map != null)
                {
                    FleckMaker.ThrowMicroSparks(sf.DrawPos, Map);
                }

                CIWSSkyfallerHealth.ApplyDamage(sf, scaledDamage, out bool destroyed);
                if (destroyed)
                {
                    if (Map != null)
                    {
                        FleckMaker.ThrowExplosionCell(sf.Position, Map, FleckDefOf.ExplosionFlash, Color.white);
                        FleckMaker.ThrowSmoke(sf.DrawPos, Map, 2.5f);
                        FleckMaker.ThrowMicroSparks(sf.DrawPos, Map);
                    }

                    InterceptedSkyfallersCount++;
                    CIWSSkyfallerHealth.Clear(sf);
                    sf.innerContainer?.ClearAndDestroyContents(DestroyMode.Vanish);
                    sf.Destroy(DestroyMode.Vanish);
                    airTarget = null;
                }
            }
        }

        private void ThrowMuzzleEffect(float angleDeg, Verb activeVerb)
        {
            if (Map == null)
            {
                return;
            }

            Vector3 dir = Quaternion.AngleAxis(angleDeg, Vector3.up) * Vector3.forward;
            Vector3 muzzle = DrawPos + dir * 2.5f;
            if (muzzle.InBounds(Map))
            {
                FleckMaker.ThrowMicroSparks(muzzle, Map);
            }

            activeVerb?.verbProps?.soundCast?.PlayOneShot(new TargetInfo(Position, Map));
        }
    }
}
