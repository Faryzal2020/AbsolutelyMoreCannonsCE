using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    public struct SprayConeDiagReport
    {
        public bool HasValidReference;
        public float ReferenceAngle;
        public string ReferenceSource;
        public float ConeThresholdDegrees;

        public int StandingHostilesInRange;
        public int ValidInConeCount;

        public Pawn ClosestInCone;
        public float ClosestInConeDist;
        public float ClosestInConeAngleDelta;

        public Pawn NearestOutsideCone;
        public float NearestOutsideConeDist;
        public float NearestOutsideConeAngleDelta;

        public int BlockedByLoSInConeCount;
        public Pawn NearestBlockedLoSInCone;
        public float NearestBlockedLoSDist;
        public float NearestBlockedLoSAngleDelta;

        public int IgnoredArmoredInConeCount;
    }

    public struct IneffectiveTargetEntry
    {
        public int ThingID;
        public string TargetLabel;
        public int MarkedTick;
        public int ExpiryTick;
        public int ConsecutiveFailCount;
        public float HealthAtMark;
        public ThingDef AmmoDefAtMark;
    }

    public class CompTurretSprayDiscipline : ThingComp
    {
        public bool sprayDisciplineEnabled = true;
        public int shotsFiredAtCurrentTarget = 0;
        private int lastTargetThingID = -1;
        private bool initialized = false;

        // Health progress window tracking for current target
        private int windowTargetThingID = -1;
        private int windowStartTick = -1;
        private int windowLastShotTick = -1;
        private int windowShotsFired = 0;
        private float windowStartHealth = 1f;

        // Temporarily ignored armored/ineffective targets (keyed by thingIDNumber)
        private readonly Dictionary<int, IneffectiveTargetEntry> ineffectiveTargets = new Dictionary<int, IneffectiveTargetEntry>();

        public CompProperties_TurretSprayDiscipline Props => (CompProperties_TurretSprayDiscipline)props;

        public TurretSprayDisciplineExtension Extension => parent?.def?.GetModExtension<TurretSprayDisciplineExtension>();

        public int ShotsPerTarget => Extension?.shotsPerTarget ?? Props?.shotsPerTarget ?? 4;
        public float CycleConeDegrees => Extension?.cycleConeDegrees ?? Props?.cycleConeDegrees ?? 10f;
        public float IneffectiveTimeSeconds => Mathf.Max(0.25f, Extension?.ineffectiveTimeSeconds ?? Props?.ineffectiveTimeSeconds ?? 1.5f);
        public int IneffectiveTimeTicks => Mathf.Max(15, Mathf.RoundToInt(IneffectiveTimeSeconds * 60f));
        public int IneffectiveMinShots => Mathf.Max(ShotsPerTarget, Extension?.ineffectiveMinShots ?? Props?.ineffectiveMinShots ?? 15);
        public float MinEffectiveHealthDrop => Mathf.Clamp(Extension?.minEffectiveHealthDrop ?? Props?.minEffectiveHealthDrop ?? 0.02f, 0.001f, 0.5f);
        public float IneffectiveCooldownSeconds => Mathf.Max(2f, Extension?.ineffectiveCooldownSeconds ?? Props?.ineffectiveCooldownSeconds ?? 15f);

        public override void PostSpawnSetup(bool respawningAfterLoad)
        {
            base.PostSpawnSetup(respawningAfterLoad);
            if (!respawningAfterLoad && !initialized)
            {
                if (Extension != null)
                {
                    sprayDisciplineEnabled = Extension.defaultEnableSprayDiscipline;
                }
                else if (Props != null)
                {
                    sprayDisciplineEnabled = Props.defaultEnableSprayDiscipline;
                }
                initialized = true;
            }

            if (sprayDisciplineEnabled)
            {
                parent?.TryGetComp<CompTurretPrioritizeClosest>()?.Notify_SprayDisciplineEnabled();
            }
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref sprayDisciplineEnabled, "sprayDisciplineEnabled", true);
            Scribe_Values.Look(ref shotsFiredAtCurrentTarget, "shotsFiredAtCurrentTarget", 0);
            Scribe_Values.Look(ref lastTargetThingID, "lastTargetThingID", -1);
            Scribe_Values.Look(ref initialized, "initializedSprayDiscipline", true);
            Scribe_Values.Look(ref windowTargetThingID, "sprayWindowTargetThingID", -1);
            Scribe_Values.Look(ref windowStartTick, "sprayWindowStartTick", -1);
            Scribe_Values.Look(ref windowLastShotTick, "sprayWindowLastShotTick", -1);
            Scribe_Values.Look(ref windowShotsFired, "sprayWindowShotsFired", 0);
            Scribe_Values.Look(ref windowStartHealth, "sprayWindowStartHealth", 1f);

            // The ignore list (thing ids, expiry ticks, fail counts, health and ammo at the mark) now survives a load (the
            // plan's TODO 62). One string, so Scribe_Values carries it in both payloads.
            string ignoreData = null;
            if (Scribe.mode == LoadSaveMode.Saving)
            {
                var sb = new StringBuilder();
                foreach (KeyValuePair<int, IneffectiveTargetEntry> pair in ineffectiveTargets)
                {
                    IneffectiveTargetEntry e = pair.Value;
                    if (sb.Length > 0)
                    {
                        sb.Append(';');
                    }

                    sb.Append(e.ThingID).Append('|').Append(e.ExpiryTick).Append('|').Append(e.ConsecutiveFailCount)
                        .Append('|').Append(e.HealthAtMark.ToString("R", CultureInfo.InvariantCulture)).Append('|')
                        .Append(e.AmmoDefAtMark?.defName ?? string.Empty).Append('|').Append(e.MarkedTick).Append('|')
                        .Append((e.TargetLabel ?? string.Empty).Replace('|', '/').Replace(';', ','));
                }

                ignoreData = sb.ToString();
            }

            Scribe_Values.Look(ref ignoreData, "sprayIgnoreData");
            if (Scribe.mode != LoadSaveMode.Saving && ignoreData != null)
            {
                ineffectiveTargets.Clear();
                foreach (string record in ignoreData.Split(';'))
                {
                    string[] f = record.Split('|');
                    if (f.Length < 5 || !int.TryParse(f[0], out int id))
                    {
                        continue;
                    }

                    ineffectiveTargets[id] = new IneffectiveTargetEntry
                    {
                        ThingID = id,
                        ExpiryTick = int.TryParse(f[1], out int expiry) ? expiry : 0,
                        ConsecutiveFailCount = int.TryParse(f[2], out int fails) ? fails : 0,
                        HealthAtMark = float.TryParse(f[3], NumberStyles.Float, CultureInfo.InvariantCulture, out float health) ? health : 1f,
                        AmmoDefAtMark = string.IsNullOrEmpty(f[4]) ? null : DefDatabase<ThingDef>.GetNamedSilentFail(f[4]),
                        MarkedTick = f.Length > 5 && int.TryParse(f[5], out int marked) ? marked : 0,
                        TargetLabel = f.Length > 6 ? f[6] : null,
                    };
                }
            }
        }

        public void Notify_ShotFired(LocalTargetInfo currentTarget)
        {
            int curID = currentTarget.HasThing && currentTarget.Thing != null
                ? currentTarget.Thing.thingIDNumber
                : currentTarget.Cell.GetHashCode();

            if (curID != lastTargetThingID)
            {
                lastTargetThingID = curID;
                shotsFiredAtCurrentTarget = 1;
            }
            else
            {
                shotsFiredAtCurrentTarget++;
            }

            if (currentTarget.HasThing && currentTarget.Thing != null)
            {
                UpdateEffectivenessWindowOnShot(currentTarget.Thing);
            }
        }

        public void ResetShotCount()
        {
            shotsFiredAtCurrentTarget = 0;
            lastTargetThingID = -1;
        }

        public void ResetEffectivenessWindow()
        {
            windowTargetThingID = -1;
            windowStartTick = -1;
            windowLastShotTick = -1;
            windowShotsFired = 0;
            windowStartHealth = 1f;
        }

        private ThingDef GetCurrentAmmoDef()
        {
            if (parent is Building_TurretGunCE ceTurret)
            {
                return ceTurret.CompAmmo?.CurrentAmmo;
            }
            if (parent is Building_TurretGun turretGun && turretGun.gun != null)
            {
                return turretGun.gun.TryGetComp<CompAmmoUser>()?.CurrentAmmo;
            }
            return null;
        }

        /// <summary>
        /// Computes target's combined effective health fraction (0..1+ for shield energy).
        /// Accounts for Pawn summaryHealth, worn/built-in CompShield energy, or Thing HitPoints.
        /// </summary>
        public static float GetTargetEffectiveHealth(Thing target)
        {
            if (target == null || target.Destroyed) return 0f;

            if (target is Pawn pawn)
            {
                if (pawn.Dead) return 0f;
                float hp = pawn.health?.summaryHealth?.SummaryHealthPercent ?? 1f;

                // Include active shield belt / personal shield energy so popping a shield counts as progress
                float shieldBonus = 0f;
                var pawnShield = pawn.TryGetComp<CompShield>();
                if (pawnShield != null && pawnShield.ShieldState == ShieldState.Active)
                {
                    shieldBonus += Mathf.Max(0f, pawnShield.Energy) * 0.25f;
                }
                var worn = pawn.apparel?.WornApparel;
                if (worn != null)
                {
                    for (int i = 0; i < worn.Count; i++)
                    {
                        var appShield = worn[i]?.TryGetComp<CompShield>();
                        if (appShield != null && appShield.ShieldState == ShieldState.Active)
                        {
                            shieldBonus += Mathf.Max(0f, appShield.Energy) * 0.25f;
                        }
                    }
                }
                return hp + shieldBonus;
            }

            if (target.def.useHitPoints && target.MaxHitPoints > 0)
            {
                return (float)target.HitPoints / target.MaxHitPoints;
            }

            return 1f;
        }

        private void UpdateEffectivenessWindowOnShot(Thing targetThing)
        {
            if (targetThing == null) return;

            int nowTick = Find.TickManager?.TicksGame ?? 0;
            int curID = targetThing.thingIDNumber;
            float curHealth = GetTargetEffectiveHealth(targetThing);

            // Start a fresh window if switching to a different target or if more than 4 seconds passed since last shooting this target
            if (curID != windowTargetThingID || (windowLastShotTick >= 0 && (nowTick - windowLastShotTick) > 240))
            {
                windowTargetThingID = curID;
                windowStartTick = nowTick;
                windowLastShotTick = nowTick;
                windowShotsFired = 1;
                windowStartHealth = curHealth;
                return;
            }

            windowLastShotTick = nowTick;
            windowShotsFired++;

            if (curHealth > windowStartHealth)
            {
                windowStartHealth = curHealth;
            }

            float healthDrop = windowStartHealth - curHealth;
            if (healthDrop >= MinEffectiveHealthDrop)
            {
                // Meaningful damage achieved! Reset the progress window baseline and clear any prior ineffective record.
                windowStartTick = nowTick;
                windowShotsFired = 0;
                windowStartHealth = curHealth;
                ineffectiveTargets.Remove(curID);
            }
        }

        /// <summary>
        /// Checks if the current target has been shot for at least IneffectiveTimeSeconds and IneffectiveMinShots
        /// without losing at least MinEffectiveHealthDrop health. If so, temporarily blacklists the target.
        /// </summary>
        public bool CheckAndMarkCurrentTargetIneffective(
            LocalTargetInfo currentTarget,
            out float healthDropPct,
            out int shotsInWindow,
            out float secondsInWindow,
            out float ignoreDurationSeconds)
        {
            healthDropPct = 0f;
            shotsInWindow = 0;
            secondsInWindow = 0f;
            ignoreDurationSeconds = 0f;

            if (!sprayDisciplineEnabled || !currentTarget.HasThing || currentTarget.Thing == null)
                return false;

            Thing targetThing = currentTarget.Thing;
            if (targetThing.Destroyed || !targetThing.Spawned)
                return false;

            if (targetThing is Pawn p && (p.Dead || p.Downed))
                return false;

            // Never auto-ignore a target that the player manually forced the turret to attack
            if (parent is Building_TurretGunCE ceTurret && ceTurret.ForcedTarget.IsValid && ceTurret.ForcedTarget.Thing == targetThing)
                return false;

            int curID = targetThing.thingIDNumber;
            if (curID != windowTargetThingID || windowStartTick < 0)
                return false;

            int nowTick = Find.TickManager?.TicksGame ?? 0;
            int elapsedTicks = nowTick - windowStartTick;
            secondsInWindow = elapsedTicks / 60f;
            shotsInWindow = windowShotsFired;

            float curHealth = GetTargetEffectiveHealth(targetThing);
            float healthDrop = Mathf.Max(0f, windowStartHealth - curHealth);
            healthDropPct = healthDrop * 100f;

            if (healthDrop >= MinEffectiveHealthDrop)
            {
                // Target took sufficient damage right on this check
                windowStartTick = nowTick;
                windowShotsFired = 0;
                windowStartHealth = curHealth;
                ineffectiveTargets.Remove(curID);
                return false;
            }

            if (elapsedTicks >= IneffectiveTimeTicks && shotsInWindow >= IneffectiveMinShots)
            {
                MarkTargetIneffective(targetThing, curHealth, nowTick, out ignoreDurationSeconds);
                ResetEffectivenessWindow();
                return true;
            }

            return false;
        }

        private void MarkTargetIneffective(Thing targetThing, float curHealth, int nowTick, out float ignoreDurationSeconds)
        {
            int id = targetThing.thingIDNumber;
            ThingDef curAmmo = GetCurrentAmmoDef();
            int failCount = 1;

            if (ineffectiveTargets.TryGetValue(id, out IneffectiveTargetEntry prev) && prev.AmmoDefAtMark == curAmmo)
            {
                failCount = Mathf.Min(4, prev.ConsecutiveFailCount + 1);
            }

            // Scale ignore duration on repeated failed probes with the same ammo (e.g. 15s -> 30s -> 45s -> 60s)
            ignoreDurationSeconds = IneffectiveCooldownSeconds * failCount;
            int ignoreTicks = Mathf.RoundToInt(ignoreDurationSeconds * 60f);

            ineffectiveTargets[id] = new IneffectiveTargetEntry
            {
                ThingID = id,
                TargetLabel = targetThing.LabelShortCap,
                MarkedTick = nowTick,
                ExpiryTick = nowTick + ignoreTicks,
                ConsecutiveFailCount = failCount,
                HealthAtMark = curHealth,
                AmmoDefAtMark = curAmmo
            };
        }

        /// <summary>
        /// Returns true if the target is currently on the temporary armored/ineffective ignore list.
        /// Automatically clears the ignore state if the cooldown expired, if the turret loaded a different ammo type,
        /// if the target lost >= 10% health from another source, or if the player manually forced the target.
        /// </summary>
        public bool IsTargetIgnoredAsIneffective(Thing target)
        {
            if (target == null || !sprayDisciplineEnabled)
                return false;

            if (parent is Building_TurretGunCE ceTurret && ceTurret.ForcedTarget.IsValid && ceTurret.ForcedTarget.Thing == target)
                return false;

            int id = target.thingIDNumber;
            if (!ineffectiveTargets.TryGetValue(id, out IneffectiveTargetEntry entry))
                return false;

            if (target.Destroyed || !target.Spawned || (target is Pawn p && (p.Dead || p.Downed)))
            {
                ineffectiveTargets.Remove(id);
                return false;
            }

            // If ammo type changed (e.g. switched to AP/Sabot/DU), allow re-engaging immediately
            ThingDef curAmmo = GetCurrentAmmoDef();
            if (curAmmo != entry.AmmoDefAtMark)
            {
                ineffectiveTargets.Remove(id);
                return false;
            }

            // If another weapon stripped armor / damaged the target by >= 10% HP, allow re-engaging
            float curHealth = GetTargetEffectiveHealth(target);
            if (entry.HealthAtMark - curHealth >= 0.10f)
            {
                ineffectiveTargets.Remove(id);
                return false;
            }

            int nowTick = Find.TickManager?.TicksGame ?? 0;
            if (nowTick >= entry.ExpiryTick)
            {
                // Cooldown expired: allow a re-probe (keep entry in dictionary so ConsecutiveFailCount can increment if re-probe fails)
                return false;
            }

            return true;
        }

        public int GetActiveIgnoredTargetCount(out string summary)
        {
            summary = null;
            if (ineffectiveTargets.Count == 0) return 0;

            int nowTick = Find.TickManager?.TicksGame ?? 0;
            ThingDef curAmmo = GetCurrentAmmoDef();
            int activeCount = 0;
            string firstLabel = null;
            float firstRemSec = 0f;

            var keysToRemove = new List<int>();
            foreach (var kvp in ineffectiveTargets)
            {
                var entry = kvp.Value;
                if (entry.AmmoDefAtMark != curAmmo)
                {
                    keysToRemove.Add(kvp.Key);
                    continue;
                }
                if (nowTick < entry.ExpiryTick)
                {
                    activeCount++;
                    if (firstLabel == null)
                    {
                        firstLabel = entry.TargetLabel;
                        firstRemSec = (entry.ExpiryTick - nowTick) / 60f;
                    }
                }
            }

            for (int i = 0; i < keysToRemove.Count; i++)
            {
                ineffectiveTargets.Remove(keysToRemove[i]);
            }

            if (activeCount > 0)
            {
                summary = activeCount == 1
                    ? $"{firstLabel} ({firstRemSec:F0}s)"
                    : $"{firstLabel} ({firstRemSec:F0}s) +{activeCount - 1} more";
            }

            return activeCount;
        }

        /// <summary>
        /// Checks whether the turret has a clear line of sight and can hit the target,
        /// verifying both vanilla full-fillage obstacle blocking (walls/mountains via GenSight.LineOfSight,
        /// bypassing the turret's own footprint) and Combat Extended's 3D partial-cover ray check (verb.CanHitTarget).
        /// </summary>
        public bool CanHitTargetWithLoS(Verb verb, LocalTargetInfo target)
        {
            if (parent == null || !parent.Spawned || parent.Map == null || verb == null || !target.IsValid)
            {
                return false;
            }

            if (target.ThingDestroyed)
            {
                return false;
            }

            if (target.HasThing)
            {
                Thing t = target.Thing;
                if (t == null || t.Destroyed || !t.Spawned || t.Map != parent.Map)
                {
                    return false;
                }
            }

            IntVec3 targetCell = target.Cell;
            if (!targetCell.InBounds(parent.Map))
            {
                return false;
            }

            // If the weapon requires Line of Sight (non-indirect fire), verify no full-fillage wall/mountain
            // or blind smoke blocks the grid path outside the turret's own occupied footprint.
            bool requiresLoS = (verb.verbProps?.requireLineOfSight ?? true) && !verb.ProjectileFliesOverhead();
            if (requiresLoS)
            {
                Map map = parent.Map;
                CellRect turretRect = parent.OccupiedRect();
                foreach (IntVec3 cell in GenSight.PointsOnLineOfSight(parent.Position, targetCell))
                {
                    if (cell == parent.Position || cell == targetCell || turretRect.Contains(cell))
                    {
                        continue;
                    }

                    if (!cell.CanBeSeenOverFast(map))
                    {
                        return false;
                    }
                }
            }

            return verb.CanHitTarget(target);
        }

        public bool TryGetNextConeTarget(Verb verb, LocalTargetInfo currentTarget, out LocalTargetInfo newTarget)
        {
            newTarget = LocalTargetInfo.Invalid;
            if (parent == null || !parent.Spawned || parent.Map == null || verb == null)
            {
                return false;
            }

            var mapPawns = parent.Map.mapPawns.AllPawnsSpawned;
            if (mapPawns == null || mapPawns.Count == 0)
            {
                return false;
            }

            Vector3 turretPos = parent.Position.ToVector3Shifted();
            float minRange = verb.verbProps.minRange;
            float maxRange = verb.verbProps.range;

            // Determine reference aiming angle
            float currentAimAngle;
            if (currentTarget.IsValid && currentTarget.Cell.IsValid)
            {
                currentAimAngle = (currentTarget.Cell - parent.Position).AngleFlat;
            }
            else
            {
                var barrelComp = parent.TryGetComp<CompTurretBarrel>();
                if (barrelComp != null)
                {
                    currentAimAngle = barrelComp.GetCurrentBarrelRotation();
                }
                else
                {
                    currentAimAngle = parent.Rotation.AsAngle;
                }
            }

            float coneMaxDelta = CycleConeDegrees;
            float bestDistance = float.MaxValue;
            Pawn bestCandidate = null;

            Thing currentTargetThing = currentTarget.Thing;
            bool currentTargetInvalidOrDowned = currentTargetThing == null ||
                                                !currentTargetThing.Spawned ||
                                                currentTargetThing.Destroyed ||
                                                (currentTargetThing is Pawn p && (p.Dead || p.Downed));

            foreach (var pawn in mapPawns)
            {
                if (pawn == null || !pawn.Spawned || pawn.Dead || pawn.Downed) continue;
                if (parent.Faction != null && !pawn.HostileTo(parent.Faction)) continue;

                // Skip current target unless it's dead/downed and we need any valid target
                if (!currentTargetInvalidOrDowned && pawn == currentTargetThing) continue;

                // Skip targets currently flagged as armored/ineffective
                if (IsTargetIgnoredAsIneffective(pawn)) continue;

                float dist = (pawn.Position - parent.Position).LengthHorizontal;
                if (dist < minRange || dist > maxRange) continue;

                // Angle check relative to current aiming line
                float candidateAngle = (pawn.Position - parent.Position).AngleFlat;
                float angleDelta = Mathf.Abs(Mathf.DeltaAngle(currentAimAngle, candidateAngle));
                if (angleDelta > coneMaxDelta) continue;

                // Line of Sight & CanHitTarget check
                if (!CanHitTargetWithLoS(verb, pawn)) continue;

                // Pick candidate closest to turret
                if (dist < bestDistance)
                {
                    bestDistance = dist;
                    bestCandidate = pawn;
                }
            }

            if (bestCandidate != null)
            {
                newTarget = new LocalTargetInfo(bestCandidate);
                return true;
            }

            return false;
        }

        /// <summary>
        /// Searches for the best valid, non-ignored hostile target outside the narrow spray cone
        /// across the turret's full firing arc and range, weighting horizontal distance and slew angle.
        /// </summary>
        public bool TryFindBestTargetOutsideCone(Verb verb, LocalTargetInfo currentTarget, out LocalTargetInfo newTarget)
        {
            newTarget = LocalTargetInfo.Invalid;
            if (parent == null || !parent.Spawned || parent.Map == null || verb == null)
            {
                return false;
            }

            var mapPawns = parent.Map.mapPawns?.AllPawnsSpawned;
            if (mapPawns == null || mapPawns.Count == 0)
            {
                return false;
            }

            float minRange = verb.verbProps != null ? verb.verbProps.minRange : 0f;
            float maxRange = verb.verbProps != null ? verb.verbProps.range : 9999f;
            CompFireArc fireArc = (parent as Building_TurretGunCE)?.CompFireArc;

            float currentAimAngle;
            if (currentTarget.IsValid && currentTarget.Cell.IsValid)
            {
                currentAimAngle = (currentTarget.Cell - parent.Position).AngleFlat;
            }
            else
            {
                var barrelComp = parent.TryGetComp<CompTurretBarrel>();
                currentAimAngle = barrelComp != null ? barrelComp.GetCurrentBarrelRotation() : parent.Rotation.AsAngle;
            }

            Thing currentTargetThing = currentTarget.Thing;
            Pawn bestCandidate = null;
            float bestCost = float.MaxValue;

            foreach (var pawn in mapPawns)
            {
                if (pawn == null || !pawn.Spawned || pawn.Dead || pawn.Downed) continue;
                if (pawn == currentTargetThing) continue;
                if (parent.Faction != null && !pawn.HostileTo(parent.Faction)) continue;
                if (IsTargetIgnoredAsIneffective(pawn)) continue;

                float dist = (pawn.Position - parent.Position).LengthHorizontal;
                if (dist < minRange || dist > maxRange) continue;

                LocalTargetInfo candInfo = new LocalTargetInfo(pawn);
                if (fireArc != null && !fireArc.WithinFireArc(candInfo)) continue;

                float candidateAngle = (pawn.Position - parent.Position).AngleFlat;
                float angleDelta = Mathf.Abs(Mathf.DeltaAngle(currentAimAngle, candidateAngle));

                // Score by distance + angular slew cost (15 degrees ~= 2 tiles of cost)
                float cost = dist + (angleDelta * 0.133f);
                if (cost >= bestCost) continue;

                if (!CanHitTargetWithLoS(verb, pawn)) continue;

                bestCost = cost;
                bestCandidate = pawn;
            }

            if (bestCandidate != null)
            {
                newTarget = new LocalTargetInfo(bestCandidate);
                return true;
            }

            return false;
        }

        public bool HasAnyConeTarget(Verb verb, LocalTargetInfo currentTarget)
        {
            var report = EvaluateCone(verb, currentTarget);
            return report.ValidInConeCount > 0;
        }

        public SprayConeDiagReport EvaluateCone(Verb verb, LocalTargetInfo currentTarget)
        {
            var report = new SprayConeDiagReport
            {
                HasValidReference = false,
                ReferenceAngle = 0f,
                ReferenceSource = "None",
                ConeThresholdDegrees = CycleConeDegrees,
                StandingHostilesInRange = 0,
                ValidInConeCount = 0,
                ClosestInCone = null,
                ClosestInConeDist = float.MaxValue,
                ClosestInConeAngleDelta = 0f,
                NearestOutsideCone = null,
                NearestOutsideConeDist = float.MaxValue,
                NearestOutsideConeAngleDelta = 0f,
                BlockedByLoSInConeCount = 0,
                NearestBlockedLoSInCone = null,
                NearestBlockedLoSDist = float.MaxValue,
                NearestBlockedLoSAngleDelta = 0f,
                IgnoredArmoredInConeCount = 0
            };

            if (parent == null || !parent.Spawned || parent.Map == null || verb == null)
            {
                return report;
            }

            float minRange = verb.verbProps != null ? verb.verbProps.minRange : 0f;
            float maxRange = verb.verbProps != null ? verb.verbProps.range : 9999f;

            float currentAimAngle;
            if (currentTarget.IsValid && currentTarget.Cell.IsValid)
            {
                currentAimAngle = (currentTarget.Cell - parent.Position).AngleFlat;
                string targName = currentTarget.HasThing && currentTarget.Thing != null
                    ? currentTarget.Thing.LabelShortCap
                    : $"Cell {currentTarget.Cell}";
                report.ReferenceSource = $"{targName} ({currentAimAngle:F1} deg)";
                report.HasValidReference = true;
            }
            else
            {
                var barrelComp = parent.TryGetComp<CompTurretBarrel>();
                if (barrelComp != null)
                {
                    currentAimAngle = barrelComp.GetCurrentBarrelRotation();
                    report.ReferenceSource = $"Barrel ({currentAimAngle:F1} deg)";
                }
                else
                {
                    currentAimAngle = parent.Rotation.AsAngle;
                    report.ReferenceSource = $"TurretRot ({currentAimAngle:F1} deg)";
                }
                report.HasValidReference = true;
            }

            report.ReferenceAngle = currentAimAngle;

            var mapPawns = parent.Map.mapPawns?.AllPawnsSpawned;
            if (mapPawns == null || mapPawns.Count == 0)
            {
                return report;
            }

            float coneMaxDelta = CycleConeDegrees;

            foreach (var pawn in mapPawns)
            {
                if (pawn == null || !pawn.Spawned || pawn.Dead || pawn.Downed) continue;
                if (parent.Faction != null && !pawn.HostileTo(parent.Faction)) continue;

                float dist = (pawn.Position - parent.Position).LengthHorizontal;
                if (dist < minRange || dist > maxRange) continue;

                report.StandingHostilesInRange++;

                float candidateAngle = (pawn.Position - parent.Position).AngleFlat;
                float angleDelta = Mathf.Abs(Mathf.DeltaAngle(currentAimAngle, candidateAngle));

                if (IsTargetIgnoredAsIneffective(pawn))
                {
                    if (angleDelta <= coneMaxDelta)
                    {
                        report.IgnoredArmoredInConeCount++;
                    }
                    continue;
                }

                if (angleDelta <= coneMaxDelta)
                {
                    if (CanHitTargetWithLoS(verb, pawn))
                    {
                        report.ValidInConeCount++;
                        if (dist < report.ClosestInConeDist)
                        {
                            report.ClosestInCone = pawn;
                            report.ClosestInConeDist = dist;
                            report.ClosestInConeAngleDelta = angleDelta;
                        }
                    }
                    else
                    {
                        report.BlockedByLoSInConeCount++;
                        if (dist < report.NearestBlockedLoSDist)
                        {
                            report.NearestBlockedLoSInCone = pawn;
                            report.NearestBlockedLoSDist = dist;
                            report.NearestBlockedLoSAngleDelta = angleDelta;
                        }
                    }
                }
                else
                {
                    if (dist < report.NearestOutsideConeDist && CanHitTargetWithLoS(verb, pawn))
                    {
                        report.NearestOutsideCone = pawn;
                        report.NearestOutsideConeDist = dist;
                        report.NearestOutsideConeAngleDelta = angleDelta;
                    }
                }
            }

            return report;
        }

        public override IEnumerable<Gizmo> CompGetGizmosExtra()
        {
            foreach (var g in base.CompGetGizmosExtra())
            {
                yield return g;
            }

            if (parent.Faction != Faction.OfPlayer && !Prefs.DevMode)
            {
                yield break;
            }

            if (Extension != null && !Extension.allowToggle)
            {
                yield break;
            }

            Texture2D icon = string.IsNullOrEmpty(Props.gizmoIcon)
                ? AMCTextures.Missing
                : ContentFinder<Texture2D>.Get(Props.gizmoIcon, false) ?? AMCTextures.Missing;

            yield return new Command_Toggle
            {
                defaultLabel = sprayDisciplineEnabled ? "Continuous Firing: ON" : "Continuous Firing: OFF",
                defaultDesc = $"When enabled, the rotary gunner will hold the trigger continuously and dynamically switch targets mid-burst after firing {ShotsPerTarget} rounds (or when a target is downed) as long as standing hostiles remain within a {CycleConeDegrees}° visual cone.\n\nAdaptive Armor Check: If a target loses less than {MinEffectiveHealthDrop * 100f:F0}% health after {IneffectiveTimeSeconds:F1}s ({IneffectiveMinShots}+ rounds), the gunner switches to other valid targets or ceases fire for {IneffectiveCooldownSeconds:F0}s to save ammunition.",
                icon = icon,
                isActive = () => sprayDisciplineEnabled,
                toggleAction = () =>
                {
                    sprayDisciplineEnabled = !sprayDisciplineEnabled;
                    ineffectiveTargets.Clear();
                    ResetEffectivenessWindow();
                    if (sprayDisciplineEnabled)
                    {
                        parent?.TryGetComp<CompTurretPrioritizeClosest>()?.Notify_SprayDisciplineEnabled();
                    }
                    var settings = TurretBarrelAnimationMod.settings;
                    if (settings != null && settings.logTurretTarget)
                    {
                        AMCLogger.LogTurretTarget($"[Continuous Firing Toggle] {parent.LabelCap} @ {parent.Position} set to: {sprayDisciplineEnabled}");
                    }
                }
            };
        }
    }
}
