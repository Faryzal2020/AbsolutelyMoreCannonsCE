using System;
using System.Collections.Generic;
using System.Reflection;
using HarmonyLib;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Tracks a single active multi-stage 4-zone nuclear detonation on a map.
    /// - Zone 1 (T+0..): Native CE/Vanilla BombSuper blast wave + synced inner core roof stripping & ash scorching.
    /// - Zone 3 (T+1 instant): Speed-of-light thermal radiation flash (Burn + flash stun + fire ignition) and EMP pulse across the map before Zone 1 propagates.
    /// - Zone 2 (T+1..expanding): Supersonic Mach stem overpressure shockwave expanding ring-by-ring out to 75+ tiles (bypassing GenRadial 56.4 cap & wall shadowing).
    /// - Zone 4 (T+120..gradual): Delayed, gradual fallout cloud and radiation buildup over time.
    /// </summary>
    public class NuclearDetonationEvent : IExposable
    {
        public IntVec3 center;
        public int ageTicks = 0;
        public Thing instigator;
        public ThingDef weaponDef;
        public ThingDef projectileDef;

        // Zone 1 parameters
        public float zone1CoreRadius = 22f;
        public float zone1PropagationSpeed = 1.15f;
        public bool zone1StripRoofs = true;
        public float zone1ProcessedRadius = 0f;

        // Zone 2 parameters
        public float zone2InnerRadius = 22f;
        public float zone2OuterRadius = 75f;
        public float zone2WaveSpeed = 1.15f;
        public float zone2MaxDamage = 2200f;
        public float zone2MinDamage = 120f;
        public float zone2BuildingDamageMultiplier = 1.75f;
        public float zone2RoofCollapseRadius = 52f;
        public float zone2ProcessedRadius = 0f;

        // Zone 3 parameters
        public int zone3DelayTicks = 1;
        public float zone3ThermalRadius = 95f;
        public float zone3MaxThermalDamage = 95f;
        public float zone3MinThermalDamage = 14f;
        public float zone3MaxFireChance = 0.65f;
        public float zone3EmpRadius = 105f;
        public float zone3EmpDamage = 250f;
        public bool zone3Executed = false;

        // Zone 4 parameters
        public int zone4StartDelayTicks = 120;
        public int zone4DurationTicks = 18000;
        public int zone4TickInterval = 60;
        public float zone4FalloutRadius = 60f;
        public float zone4BaseToxicSeverityPerPulse = 0.035f;
        public float zone4InnerRadBurnChance = 0.25f;

        // 120% vegetation clear & tree-stump conversion state
        public float nativeExplosionRadius = 50f;
        public float plantScorchProcessedRadius = 0f;
        public float stumpSpawnProcessedRadius = 0f;
        public bool plantFinalGuaranteeDone = false;
        public List<IntVec3> expectedStumpCells = new List<IntVec3>();

        private List<IntVec3>[] ringBuckets;
        private HashSet<IntVec3> expectedStumpSet;

        public float PlantClearRadius => Mathf.Max(0f, nativeExplosionRadius * 1.2f);

        public bool IsFinished
        {
            get
            {
                bool zone1Done = zone1ProcessedRadius >= zone1CoreRadius;
                bool zone2Done = zone2ProcessedRadius >= zone2OuterRadius;
                bool zone3Done = zone3Executed;
                bool plantsDone = plantScorchProcessedRadius >= PlantClearRadius && plantFinalGuaranteeDone;
                bool zone4Done = ageTicks >= (zone4StartDelayTicks + zone4DurationTicks);
                return zone1Done && zone2Done && zone3Done && plantsDone && zone4Done;
            }
        }

        public List<IntVec3>[] EnsureRingBuckets(Map map)
        {
            if (ringBuckets != null)
            {
                return ringBuckets;
            }

            int maxR = Mathf.CeilToInt(Mathf.Max(Mathf.Max(zone1CoreRadius, zone2OuterRadius), PlantClearRadius));
            ringBuckets = new List<IntVec3>[maxR + 1];
            int minX = Mathf.Max(0, center.x - maxR);
            int maxX = Mathf.Min(map.Size.x - 1, center.x + maxR);
            int minZ = Mathf.Max(0, center.z - maxR);
            int maxZ = Mathf.Min(map.Size.z - 1, center.z + maxR);
            float maxRSq = maxR * (float)maxR;

            for (int z = minZ; z <= maxZ; z++)
            {
                int dz = z - center.z;
                for (int x = minX; x <= maxX; x++)
                {
                    int dx = x - center.x;
                    int dSq = dx * dx + dz * dz;
                    if (dSq > maxRSq)
                    {
                        continue;
                    }

                    int bucket = Mathf.Clamp(Mathf.FloorToInt(Mathf.Sqrt(dSq)), 0, maxR);
                    List<IntVec3> list = ringBuckets[bucket];
                    if (list == null)
                    {
                        list = new List<IntVec3>(Mathf.Max(8, (bucket + 1) * 7));
                        ringBuckets[bucket] = list;
                    }

                    list.Add(new IntVec3(x, 0, z));
                }
            }

            return ringBuckets;
        }

        public void RecordExpectedStump(IntVec3 cell)
        {
            if (expectedStumpSet == null)
            {
                expectedStumpSet = expectedStumpCells != null ? new HashSet<IntVec3>(expectedStumpCells) : new HashSet<IntVec3>();
            }

            if (expectedStumpCells == null)
            {
                expectedStumpCells = new List<IntVec3>();
            }

            if (expectedStumpSet.Add(cell))
            {
                expectedStumpCells.Add(cell);
            }
        }

        public void ExposeData()
        {
            Scribe_Values.Look(ref center, "center", IntVec3.Invalid);
            Scribe_Values.Look(ref ageTicks, "ageTicks", 0);
            Scribe_References.Look(ref instigator, "instigator");
            Scribe_Defs.Look(ref weaponDef, "weaponDef");
            Scribe_Defs.Look(ref projectileDef, "projectileDef");

            Scribe_Values.Look(ref zone1CoreRadius, "zone1CoreRadius", 22f);
            Scribe_Values.Look(ref zone1PropagationSpeed, "zone1PropagationSpeed", 1.15f);
            Scribe_Values.Look(ref zone1StripRoofs, "zone1StripRoofs", true);
            Scribe_Values.Look(ref zone1ProcessedRadius, "zone1ProcessedRadius", 0f);

            Scribe_Values.Look(ref zone2InnerRadius, "zone2InnerRadius", 22f);
            Scribe_Values.Look(ref zone2OuterRadius, "zone2OuterRadius", 75f);
            Scribe_Values.Look(ref zone2WaveSpeed, "zone2WaveSpeed", 1.15f);
            Scribe_Values.Look(ref zone2MaxDamage, "zone2MaxDamage", 2200f);
            Scribe_Values.Look(ref zone2MinDamage, "zone2MinDamage", 120f);
            Scribe_Values.Look(ref zone2BuildingDamageMultiplier, "zone2BuildingDamageMultiplier", 1.75f);
            Scribe_Values.Look(ref zone2RoofCollapseRadius, "zone2RoofCollapseRadius", 52f);
            Scribe_Values.Look(ref zone2ProcessedRadius, "zone2ProcessedRadius", 0f);

            Scribe_Values.Look(ref zone3DelayTicks, "zone3DelayTicks", 1);
            Scribe_Values.Look(ref zone3ThermalRadius, "zone3ThermalRadius", 95f);
            Scribe_Values.Look(ref zone3MaxThermalDamage, "zone3MaxThermalDamage", 95f);
            Scribe_Values.Look(ref zone3MinThermalDamage, "zone3MinThermalDamage", 14f);
            Scribe_Values.Look(ref zone3MaxFireChance, "zone3MaxFireChance", 0.65f);
            Scribe_Values.Look(ref zone3EmpRadius, "zone3EmpRadius", 105f);
            Scribe_Values.Look(ref zone3EmpDamage, "zone3EmpDamage", 250f);
            Scribe_Values.Look(ref zone3Executed, "zone3Executed", false);

            Scribe_Values.Look(ref zone4StartDelayTicks, "zone4StartDelayTicks", 120);
            Scribe_Values.Look(ref zone4DurationTicks, "zone4DurationTicks", 18000);
            Scribe_Values.Look(ref zone4TickInterval, "zone4TickInterval", 60);
            Scribe_Values.Look(ref zone4FalloutRadius, "zone4FalloutRadius", 60f);
            Scribe_Values.Look(ref zone4BaseToxicSeverityPerPulse, "zone4BaseToxicSeverityPerPulse", 0.035f);
            Scribe_Values.Look(ref zone4InnerRadBurnChance, "zone4InnerRadBurnChance", 0.25f);

            Scribe_Values.Look(ref nativeExplosionRadius, "nativeExplosionRadius", 50f);
            Scribe_Values.Look(ref plantScorchProcessedRadius, "plantScorchProcessedRadius", 0f);
            Scribe_Values.Look(ref stumpSpawnProcessedRadius, "stumpSpawnProcessedRadius", 0f);
            Scribe_Values.Look(ref plantFinalGuaranteeDone, "plantFinalGuaranteeDone", false);
            Scribe_Collections.Look(ref expectedStumpCells, "expectedStumpCells", LookMode.Value);
            if (Scribe.mode == LoadSaveMode.PostLoadInit && expectedStumpCells == null)
            {
                expectedStumpCells = new List<IntVec3>();
            }
        }
    }

    /// <summary>
    /// MapComponent that drives the 4-zone nuclear detonation timeline on a map.
    /// </summary>
    public class MapComponent_NuclearDetonationManager : MapComponent
    {
        private List<NuclearDetonationEvent> activeEvents = new List<NuclearDetonationEvent>();
        private static readonly List<Thing> tmpThingsBuffer = new List<Thing>();

        private static DamageInfo CreateDamageInfo(
            DamageDef def,
            float amount,
            float armorPenetration,
            float angle,
            Thing instigator,
            ThingDef weapon)
        {
            return new DamageInfo(
                def: def,
                amount: amount,
                armorPenetration: armorPenetration,
                angle: angle,
                instigator: instigator,
                hitPart: null,
                weapon: weapon);
        }

        public MapComponent_NuclearDetonationManager(Map map) : base(map)
        {
        }

        public void StartNuclearDetonation(
            IntVec3 center,
            Thing instigator,
            ThingDef weaponDef,
            ThingDef projectileDef,
            NuclearDetonationExtension ext)
        {
            if (ext == null || !center.IsValid || !center.InBounds(map))
            {
                return;
            }

            if (activeEvents == null)
            {
                activeEvents = new List<NuclearDetonationEvent>();
            }

            NuclearDetonationEvent ev = new NuclearDetonationEvent
            {
                center = center,
                ageTicks = 0,
                instigator = instigator,
                weaponDef = weaponDef,
                projectileDef = projectileDef,

                zone1CoreRadius = ext.zone1CoreRadius,
                zone1PropagationSpeed = Mathf.Max(0.25f, ext.zone1PropagationSpeed),
                zone1StripRoofs = ext.zone1StripRoofs,
                zone1ProcessedRadius = 0f,

                zone2InnerRadius = ext.zone2InnerRadius,
                zone2OuterRadius = Mathf.Max(ext.zone2InnerRadius + 1f, ext.zone2OuterRadius),
                zone2WaveSpeed = Mathf.Max(0.25f, ext.zone2WaveSpeed),
                zone2MaxDamage = ext.zone2MaxDamage,
                zone2MinDamage = ext.zone2MinDamage,
                zone2BuildingDamageMultiplier = ext.zone2BuildingDamageMultiplier,
                zone2RoofCollapseRadius = ext.zone2RoofCollapseRadius,
                zone2ProcessedRadius = 0f,

                zone3DelayTicks = Mathf.Max(1, ext.zone3DelayTicks),
                zone3ThermalRadius = ext.zone3ThermalRadius,
                zone3MaxThermalDamage = ext.zone3MaxThermalDamage,
                zone3MinThermalDamage = ext.zone3MinThermalDamage,
                zone3MaxFireChance = ext.zone3MaxFireChance,
                zone3EmpRadius = ext.zone3EmpRadius,
                zone3EmpDamage = ext.zone3EmpDamage,
                zone3Executed = false,

                zone4StartDelayTicks = Mathf.Max(1, ext.zone4StartDelayTicks),
                zone4DurationTicks = Mathf.Max(60, ext.zone4DurationTicks),
                zone4TickInterval = Mathf.Max(10, ext.zone4TickInterval),
                zone4FalloutRadius = ext.zone4FalloutRadius,
                zone4BaseToxicSeverityPerPulse = ext.zone4BaseToxicSeverityPerPulse,
                zone4InnerRadBurnChance = ext.zone4InnerRadBurnChance,
                nativeExplosionRadius = projectileDef?.projectile?.explosionRadius > 0f ? projectileDef.projectile.explosionRadius : 50f,
                plantScorchProcessedRadius = 0f,
                stumpSpawnProcessedRadius = 0f,
                plantFinalGuaranteeDone = false
            };

            ev.EnsureRingBuckets(map);
            // Clear plants immediately around ground zero ahead of native Explosion starting on this tick.
            AdvancePlantScorchWave(ev, 0f, Mathf.Min(ev.PlantClearRadius, 4.5f));
            ev.plantScorchProcessedRadius = Mathf.Min(ev.PlantClearRadius, 4.5f);

            activeEvents.Add(ev);
        }

        public override void MapComponentTick()
        {
            base.MapComponentTick();
            if (activeEvents == null || activeEvents.Count == 0 || map == null)
            {
                return;
            }

            for (int i = activeEvents.Count - 1; i >= 0; i--)
            {
                NuclearDetonationEvent ev = activeEvents[i];
                if (ev == null || !ev.center.IsValid || !ev.center.InBounds(map))
                {
                    activeEvents.RemoveAt(i);
                    continue;
                }

                ev.ageTicks++;

                try
                {
                    // 1. Zone 3: Instant Thermal Radiation Flash & EMP at T+1 tick
                    // Executes FIRST at T+1 tick so distant pawns are hit by the flash & EMP before Zone 1's physical blast wave reaches closer targets
                    if (!ev.zone3Executed && ev.ageTicks >= ev.zone3DelayTicks)
                    {
                        ev.zone3Executed = true;
                        ExecuteZone3InstantFlashAndEmp(ev);
                    }

                    // 1.5 Plant Clear Wave (0..120% explosion radius): sweeps ahead of native blast so grass behind walls is vaporized
                    // and live trees are recorded/converted to stumps without vanilla Explosion spending per-plant TakeDamage work.
                    float plantClearRadius = ev.PlantClearRadius;
                    if (ev.plantScorchProcessedRadius < plantClearRadius)
                    {
                        float prevPlantR = ev.plantScorchProcessedRadius;
                        float nextPlantR = Mathf.Min(plantClearRadius, Mathf.Max(4.5f, ev.ageTicks * 1.65f));
                        if (nextPlantR > prevPlantR)
                        {
                            AdvancePlantScorchWave(ev, prevPlantR, nextPlantR);
                            ev.plantScorchProcessedRadius = nextPlantR;
                        }
                    }

                    // 2. Zone 1 Core Reinforcement: Propagates alongside the native BombSuper blast wave through the inner fireball core
                    if (ev.zone1ProcessedRadius < ev.zone1CoreRadius)
                    {
                        float prevR = ev.zone1ProcessedRadius;
                        float nextR = Mathf.Min(ev.zone1CoreRadius, ev.ageTicks * ev.zone1PropagationSpeed);
                        if (nextR > prevR)
                        {
                            ProcessZone1CoreRing(ev, prevR, nextR);
                            ev.zone1ProcessedRadius = nextR;
                        }
                    }

                    // 3. Zone 2 Mach Stem Overpressure Wave: Propagates ring-by-ring from zone2InnerRadius out to zone2OuterRadius (e.g. 22 -> 75 tiles)
                    if (ev.zone2ProcessedRadius < ev.zone2OuterRadius)
                    {
                        float currentWaveFront = ev.ageTicks * ev.zone2WaveSpeed;
                        if (currentWaveFront > ev.zone2InnerRadius)
                        {
                            float prevR = Mathf.Max(ev.zone2InnerRadius, ev.zone2ProcessedRadius);
                            float nextR = Mathf.Min(ev.zone2OuterRadius, currentWaveFront);
                            if (nextR > prevR)
                            {
                                ProcessZone2OverpressureRing(ev, prevR, nextR);
                                ev.zone2ProcessedRadius = nextR;
                            }
                        }
                    }

                    // 3.5 Trailing Stump Materialization (0..nativeExplosionRadius+1) behind the BombSuper front,
                    // plus final guarantee once Zone 1, Zone 2, and fragments have finished (~T+75).
                    float innerStumpCap = Mathf.Min(plantClearRadius, ev.nativeExplosionRadius + 1f);
                    if (ev.stumpSpawnProcessedRadius < innerStumpCap && ev.ageTicks >= 5)
                    {
                        float prevStumpR = ev.stumpSpawnProcessedRadius;
                        float nextStumpR = Mathf.Min(innerStumpCap, (ev.ageTicks - 4) * 1.25f);
                        if (nextStumpR > prevStumpR)
                        {
                            MaterializeRecordedStumps(ev, prevStumpR, nextStumpR);
                            ev.stumpSpawnProcessedRadius = nextStumpR;
                        }
                    }

                    if (!ev.plantFinalGuaranteeDone
                        && ev.zone1ProcessedRadius >= ev.zone1CoreRadius
                        && ev.zone2ProcessedRadius >= ev.zone2OuterRadius
                        && ev.plantScorchProcessedRadius >= plantClearRadius
                        && ev.ageTicks >= Mathf.CeilToInt(plantClearRadius / 1.25f) + 12)
                    {
                        ExecuteFinalPlantAndStumpGuarantee(ev);
                        ev.plantFinalGuaranteeDone = true;
                    }

                    // 4. Zone 4 Delayed & Gradual Fallout / Residual Radiation
                    if (ev.ageTicks >= ev.zone4StartDelayTicks &&
                        ev.ageTicks <= (ev.zone4StartDelayTicks + ev.zone4DurationTicks))
                    {
                        int elapsedFalloutTicks = ev.ageTicks - ev.zone4StartDelayTicks;
                        if (elapsedFalloutTicks % ev.zone4TickInterval == 0)
                        {
                            ProcessZone4FalloutPulse(ev, elapsedFalloutTicks);
                        }
                    }
                }
                catch (Exception ex)
                {
                    Log.ErrorOnce($"[AMC] Error processing 4-zone nuclear detonation tick: {ex}", 7819241);
                }

                if (ev.IsFinished)
                {
                    activeEvents.RemoveAt(i);
                }
            }
        }

        /// <summary>
        /// Zone 3 (T+1 Tick, Instant):
        /// Applies speed-of-light thermal flash burns, flash dazzle, surface fire ignition, and EMP pulse across the map
        /// before the physical blast wave of Zone 1 / Zone 2 propagates outward.
        /// Uses bounding-box and spawned-thing distance checks so it never trips RimWorld's 56.4-tile GenRadial cap.
        /// </summary>
        private void ExecuteZone3InstantFlashAndEmp(NuclearDetonationEvent ev)
        {
            IntVec3 center = ev.center;
            float thermalRad = ev.zone3ThermalRadius;
            float thermalRadSq = thermalRad * thermalRad;
            float empRad = ev.zone3EmpRadius;
            float empRadSq = empRad * empRad;
            float maxRad = Mathf.Max(thermalRad, empRad);
            float maxRadSq = maxRad * maxRad;

            RoofGrid roofGrid = map.roofGrid;

            // A. Affect Pawns & Things (Thermal Flash Burn + EMP)
            IReadOnlyList<Pawn> allPawns = map.mapPawns?.AllPawnsSpawned;
            if (allPawns != null && allPawns.Count > 0)
            {
                tmpThingsBuffer.Clear();
                for (int i = 0; i < allPawns.Count; i++)
                {
                    Pawn p = allPawns[i];
                    if (p != null && p.Spawned && !p.Destroyed)
                    {
                        float dSq = (p.Position - center).LengthHorizontalSquared;
                        if (dSq <= maxRadSq)
                        {
                            tmpThingsBuffer.Add(p);
                        }
                    }
                }

                for (int i = 0; i < tmpThingsBuffer.Count; i++)
                {
                    if (!(tmpThingsBuffer[i] is Pawn pawn) || !pawn.Spawned || pawn.Destroyed || pawn.Dead)
                    {
                        continue;
                    }

                    IntVec3 pos = pawn.Position;
                    float distSq = (pos - center).LengthHorizontalSquared;
                    float dist = Mathf.Sqrt(distSq);

                    // 1. Instant EMP Pulse (penetrates walls, hits mechs, shields, bionic/electronic gear)
                    if (distSq <= empRadSq && ev.zone3EmpDamage > 0f)
                    {
                        float empT = Mathf.Clamp01(dist / Mathf.Max(1f, empRad));
                        float empDmg = Mathf.Lerp(ev.zone3EmpDamage, ev.zone3EmpDamage * 0.25f, empT);
                        if (empDmg >= 1f)
                        {
                            DamageInfo empDinfo = CreateDamageInfo(
                                DamageDefOf.EMP,
                                empDmg,
                                2f,
                                -1f,
                                ev.instigator,
                                ev.weaponDef);
                            pawn.TakeDamage(empDinfo);
                        }
                    }

                    if (pawn.Destroyed || pawn.Dead) continue;

                    // 2. Instant Thermal Radiation Flash (T+1)
                    if (distSq <= thermalRadSq && ev.zone3MaxThermalDamage > 0f)
                    {
                        if (IsExposedToThermalFlash(center, pos, dist, roofGrid, out float exposureFactor))
                        {
                            float t = Mathf.Clamp01(dist / Mathf.Max(1f, thermalRad));
                            // Inverse-square / quadratic falloff blended with linear so outer Zone 3 still scorches exposed skin
                            float falloff = 1f - (t * t * 0.7f + t * 0.3f);
                            float rawBurn = Mathf.Lerp(ev.zone3MinThermalDamage, ev.zone3MaxThermalDamage, Mathf.Clamp01(falloff));
                            float finalBurn = rawBurn * exposureFactor;

                            if (finalBurn >= 1f)
                            {
                                DamageInfo burnDinfo = CreateDamageInfo(
                                    DamageDefOf.Burn,
                                    finalBurn,
                                    0.5f,
                                    (pos - center).AngleFlat,
                                    ev.instigator,
                                    ev.weaponDef);
                                burnDinfo.SetBodyRegion(BodyPartHeight.Undefined, BodyPartDepth.Outside);
                                pawn.TakeDamage(burnDinfo);

                                // Flash dazzle / stagger on exposed organic pawns
                                if (!pawn.Dead && pawn.Spawned && pawn.stances?.stagger != null)
                                {
                                    pawn.stances.stagger.StaggerFor(Mathf.RoundToInt(Mathf.Lerp(240f, 60f, t)));
                                }
                            }
                        }
                    }
                }
                tmpThingsBuffer.Clear();
            }

            // B. Instant EMP on Powered Buildings / Turrets / Shields within empRad
            List<Thing> poweredBuildings = map.listerThings?.ThingsInGroup(ThingRequestGroup.BuildingArtificial);
            if (poweredBuildings != null && poweredBuildings.Count > 0 && ev.zone3EmpDamage > 0f)
            {
                tmpThingsBuffer.Clear();
                for (int i = 0; i < poweredBuildings.Count; i++)
                {
                    Thing b = poweredBuildings[i];
                    if (b != null && b.Spawned && !b.Destroyed)
                    {
                        float dSq = (b.Position - center).LengthHorizontalSquared;
                        if (dSq <= empRadSq)
                        {
                            // Target turrets, shields, or buildings with power/stunnable comps
                            if (b is Building_Turret ||
                                b.TryGetComp<CompPowerTrader>() != null ||
                                b.TryGetComp<CompStunnable>() != null ||
                                b.TryGetComp<CompProjectileInterceptor>() != null)
                            {
                                tmpThingsBuffer.Add(b);
                            }
                        }
                    }
                }

                for (int i = 0; i < tmpThingsBuffer.Count; i++)
                {
                    Thing b = tmpThingsBuffer[i];
                    if (b == null || !b.Spawned || b.Destroyed) continue;

                    float dist = (b.Position - center).LengthHorizontal;
                    float empT = Mathf.Clamp01(dist / Mathf.Max(1f, empRad));
                    float empDmg = Mathf.Lerp(ev.zone3EmpDamage, ev.zone3EmpDamage * 0.25f, empT);

                    DamageInfo empDinfo = CreateDamageInfo(
                        DamageDefOf.EMP,
                        empDmg,
                        2f,
                        -1f,
                        ev.instigator,
                        ev.weaponDef);
                    b.TakeDamage(empDinfo);
                }
                tmpThingsBuffer.Clear();
            }

            // C. Instant Thermal Surface Ignition across Zone 3 (sampled polar rays so T+1 stays hitch-free even at 95-tile radius)
            if (thermalRad > ev.zone1CoreRadius && ev.zone3MaxFireChance > 0f)
            {
                const int fireSampleCount = 280;
                const int maxIgnitions = 80;
                int ignited = 0;
                float minR = Mathf.Max(2f, ev.zone1CoreRadius);
                float rangeR = thermalRad - minR;

                for (int s = 0; s < fireSampleCount && ignited < maxIgnitions; s++)
                {
                    float angle = Rand.Range(0f, Mathf.PI * 2f);
                    float dist = minR + Mathf.Sqrt(Rand.Value) * rangeR;
                    int x = center.x + Mathf.RoundToInt(Mathf.Cos(angle) * dist);
                    int z = center.z + Mathf.RoundToInt(Mathf.Sin(angle) * dist);
                    IntVec3 cell = new IntVec3(x, 0, z);
                    if (!cell.InBounds(map)) continue;

                    RoofDef roof = roofGrid?.RoofAt(cell);
                    if (roof != null && roof.isThickRoof) continue;

                    float t = Mathf.Clamp01(dist / thermalRad);
                    float fireChance = ev.zone3MaxFireChance * (1f - t) * 0.5f;
                    if (roof != null)
                    {
                        fireChance *= 0.25f;
                    }

                    if (fireChance > 0.01f && Rand.Chance(fireChance))
                    {
                        if (roof == null || GenSight.LineOfSight(center, cell, map, skipFirstCell: true))
                        {
                            float fireSize = Mathf.Lerp(1.2f, 0.3f, t);
                            FireUtility.TryStartFireIn(cell, map, fireSize, ev.instigator);
                            ignited++;
                        }
                    }
                }
            }
        }

        /// <summary>
        /// Determines whether a target cell is exposed to the T+1 thermal radiation flash from ground zero.
        /// Overhead mountain (thick roof) without direct LOS blocks the flash; unroofed or direct LOS receives full thermal flash;
        /// thin roof without direct LOS receives partial thermal pulse near the fireball.
        /// </summary>
        private bool IsExposedToThermalFlash(IntVec3 center, IntVec3 targetCell, float dist, RoofGrid roofGrid, out float exposureFactor)
        {
            exposureFactor = 0f;
            if (targetCell == center)
            {
                exposureFactor = 1f;
                return true;
            }

            RoofDef roof = roofGrid?.RoofAt(targetCell);
            bool hasDirectLos = dist <= 55f && GenSight.LineOfSight(center, targetCell, map);

            if (hasDirectLos)
            {
                exposureFactor = 1f;
                return true;
            }

            // High-angle nuclear fireball thermal flash reaches unroofed outdoor cells unless directly behind an adjacent mountain wall
            if (roof == null)
            {
                Building edifice = targetCell.GetEdifice(map);
                if (edifice != null && edifice.def.fillPercent >= 0.99f)
                {
                    exposureFactor = 0.35f;
                    return true;
                }
                exposureFactor = 0.85f;
                return true;
            }

            // Inside thick mountain roof without LOS -> completely shielded from the light/thermal flash
            if (roof.isThickRoof)
            {
                return false;
            }

            // Under constructed/thin roof without direct LOS: only partial radiant heating within 40 tiles
            if (dist <= 40f)
            {
                exposureFactor = 0.3f;
                return true;
            }

            return false;
        }

        /// <summary>
        /// Zone 1 Core Ring (0..zone1CoreRadius):
        /// Synced with the native BombSuper explosion propagation speed. Strips non-mountain roofs and deposits ash in the fireball core.
        /// Uses pre-bucketed concentric rings for O(ring circumference) cost.
        /// </summary>
        private void ProcessZone1CoreRing(NuclearDetonationEvent ev, float innerR, float outerR)
        {
            List<IntVec3>[] buckets = ev.EnsureRingBuckets(map);
            IntVec3 center = ev.center;
            float innerRSq = innerR * innerR;
            float outerRSq = outerR * outerR;
            int minBucket = Mathf.Clamp(Mathf.FloorToInt(innerR), 0, buckets.Length - 1);
            int maxBucket = Mathf.Clamp(Mathf.CeilToInt(outerR), 0, buckets.Length - 1);

            RoofGrid roofGrid = map.roofGrid;
            ThingDef ashDef = ThingDefOf.Filth_Ash;
            bool includeZero = innerR <= 0f;

            for (int b = minBucket; b <= maxBucket; b++)
            {
                List<IntVec3> cells = buckets[b];
                if (cells == null) continue;

                for (int cIdx = 0; cIdx < cells.Count; cIdx++)
                {
                    IntVec3 cell = cells[cIdx];
                    int dx = cell.x - center.x;
                    int dz = cell.z - center.z;
                    int dSq = dx * dx + dz * dz;
                    if (dSq > outerRSq || (includeZero ? dSq < 0 : dSq <= innerRSq))
                    {
                        continue;
                    }

                    if (ev.zone1StripRoofs && roofGrid != null)
                    {
                        RoofDef roof = roofGrid.RoofAt(cell);
                        if (roof != null && !roof.isThickRoof)
                        {
                            roofGrid.SetRoof(cell, null);
                        }
                    }

                    if (ashDef != null && Rand.Chance(0.18f))
                    {
                        FilthMaker.TryMakeFilth(cell, map, ashDef, 1);
                    }
                }
            }
        }

        /// <summary>
        /// Zone 2 Mach Stem Overpressure Shockwave Ring (zone2InnerRadius..zone2OuterRadius):
        /// Expands ring-by-ring from the inside out so inner walls are demolished before outer structures are checked,
        /// eliminating wall-shadowing cones and bypassing RimWorld's 56.4-tile GenRadial hard cap.
        /// Preserves newly spawned burned stumps and skips vegetation already cleared inside 120% explosion radius.
        /// </summary>
        private void ProcessZone2OverpressureRing(NuclearDetonationEvent ev, float innerR, float outerR)
        {
            List<IntVec3>[] buckets = ev.EnsureRingBuckets(map);
            IntVec3 center = ev.center;
            float innerRSq = innerR * innerR;
            float outerRSq = outerR * outerR;
            int minBucket = Mathf.Clamp(Mathf.FloorToInt(innerR), 0, buckets.Length - 1);
            int maxBucket = Mathf.Clamp(Mathf.CeilToInt(outerR), 0, buckets.Length - 1);

            RoofGrid roofGrid = map.roofGrid;
            float span = Mathf.Max(1f, ev.zone2OuterRadius - ev.zone2InnerRadius);
            float roofCollapseRadSq = ev.zone2RoofCollapseRadius * ev.zone2RoofCollapseRadius;
            float plantClearRadSq = ev.PlantClearRadius * ev.PlantClearRadius;

            for (int b = minBucket; b <= maxBucket; b++)
            {
                List<IntVec3> cells = buckets[b];
                if (cells == null) continue;

                for (int cIdx = 0; cIdx < cells.Count; cIdx++)
                {
                    IntVec3 cell = cells[cIdx];
                    int dx = cell.x - center.x;
                    int dz = cell.z - center.z;
                    int dSq = dx * dx + dz * dz;
                    if (dSq <= innerRSq || dSq > outerRSq) continue;

                    RoofDef roof = roofGrid?.RoofAt(cell);
                    bool isThickMountain = roof != null && roof.isThickRoof;

                    if (roof != null && !isThickMountain && dSq <= roofCollapseRadSq)
                    {
                        float roofDist = Mathf.Sqrt(dSq);
                        float stripChance = Mathf.Lerp(1.0f, 0.35f, Mathf.Clamp01((roofDist - ev.zone2InnerRadius) / Mathf.Max(1f, ev.zone2RoofCollapseRadius - ev.zone2InnerRadius)));
                        if (Rand.Chance(stripChance))
                        {
                            roofGrid.SetRoof(cell, null);
                        }
                    }

                    float dist = Mathf.Sqrt(dSq);
                    float t = Mathf.Clamp01((dist - ev.zone2InnerRadius) / span);
                    float curve = (1f - t) * (1f - t);
                    float baseOverpressureDmg = Mathf.Lerp(ev.zone2MinDamage, ev.zone2MaxDamage, curve);
                    if (isThickMountain)
                    {
                        baseOverpressureDmg *= 0.35f;
                    }

                    if (baseOverpressureDmg < 1f) continue;

                    if (!isThickMountain && Rand.Chance(0.05f))
                    {
                        FleckMaker.ThrowDustPuffThick(cell.ToVector3Shifted(), map, Mathf.Lerp(3.5f, 1.5f, t), new Color(0.55f, 0.52f, 0.48f, 0.75f));
                    }

                    List<Thing> cellThings = cell.GetThingList(map);
                    if (cellThings == null || cellThings.Count == 0) continue;

                    tmpThingsBuffer.Clear();
                    for (int i = 0; i < cellThings.Count; i++)
                    {
                        Thing th = cellThings[i];
                        if (th != null && th.Spawned && !th.Destroyed && !(th is Mote) && !(th is Filth))
                        {
                            tmpThingsBuffer.Add(th);
                        }
                    }

                    float blastAngle = (cell - center).AngleFlat;
                    for (int i = 0; i < tmpThingsBuffer.Count; i++)
                    {
                        Thing target = tmpThingsBuffer[i];
                        if (target == null || !target.Spawned || target.Destroyed) continue;

                        if (target is Pawn pawn)
                        {
                            float pawnDmg = baseOverpressureDmg * 0.22f;
                            if (pawnDmg >= 2f)
                            {
                                DamageInfo dinfo = CreateDamageInfo(
                                    DamageDefOf.Blunt,
                                    pawnDmg,
                                    5f,
                                    blastAngle,
                                    ev.instigator,
                                    ev.weaponDef);
                                pawn.TakeDamage(dinfo);

                                if (!pawn.Dead && pawn.Spawned && pawn.stances?.stagger != null && curve > 0.25f)
                                {
                                    pawn.stances.stagger.StaggerFor(Mathf.RoundToInt(Mathf.Lerp(90f, 300f, curve)));
                                }
                            }
                        }
                        else if (target.def.category == ThingCategory.Building)
                        {
                            float structDmg = baseOverpressureDmg * ev.zone2BuildingDamageMultiplier;
                            DamageInfo dinfo = CreateDamageInfo(
                                DamageDefOf.Bomb,
                                structDmg,
                                50f,
                                blastAngle,
                                ev.instigator,
                                ev.weaponDef);
                            target.TakeDamage(dinfo);
                        }
                        else if (target.def.category == ThingCategory.Plant)
                        {
                            if (target is Plant plant && plant.def?.plant != null && plant.def.plant.isStump)
                            {
                                continue;
                            }

                            if (dSq <= plantClearRadSq)
                            {
                                continue;
                            }

                            float structDmg = baseOverpressureDmg * ev.zone2BuildingDamageMultiplier;
                            DamageInfo dinfo = CreateDamageInfo(
                                DamageDefOf.Bomb,
                                structDmg,
                                50f,
                                blastAngle,
                                ev.instigator,
                                ev.weaponDef);
                            target.TakeDamage(dinfo);
                        }
                        else if (target.def.category == ThingCategory.Item && target.def.useHitPoints)
                        {
                            float itemDmg = baseOverpressureDmg * 0.5f;
                            DamageInfo dinfo = CreateDamageInfo(
                                DamageDefOf.Bomb,
                                itemDmg,
                                20f,
                                blastAngle,
                                ev.instigator,
                                ev.weaponDef);
                            target.TakeDamage(dinfo);
                        }
                    }
                    tmpThingsBuffer.Clear();
                }
            }
        }

        private void AdvancePlantScorchWave(NuclearDetonationEvent ev, float innerR, float outerR)
        {
            List<IntVec3>[] buckets = ev.EnsureRingBuckets(map);
            IntVec3 center = ev.center;
            float innerRSq = innerR * innerR;
            float outerRSq = outerR * outerR;
            float clearRadSq = ev.PlantClearRadius * ev.PlantClearRadius;
            float outerTreeSafeRadiusSq = (ev.nativeExplosionRadius + 1f) * (ev.nativeExplosionRadius + 1f);
            int minBucket = Mathf.Clamp(Mathf.FloorToInt(innerR), 0, buckets.Length - 1);
            int maxBucket = Mathf.Clamp(Mathf.CeilToInt(outerR), 0, buckets.Length - 1);
            RoofGrid roofGrid = map.roofGrid;
            bool includeZero = innerR <= 0f;

            for (int b = minBucket; b <= maxBucket; b++)
            {
                List<IntVec3> cells = buckets[b];
                if (cells == null) continue;

                for (int cIdx = 0; cIdx < cells.Count; cIdx++)
                {
                    IntVec3 cell = cells[cIdx];
                    int dx = cell.x - center.x;
                    int dz = cell.z - center.z;
                    int dSq = dx * dx + dz * dz;
                    if (dSq > outerRSq || dSq > clearRadSq || (includeZero ? dSq < 0 : dSq <= innerRSq))
                    {
                        continue;
                    }

                    RoofDef roof = roofGrid?.RoofAt(cell);
                    if (roof != null && roof.isThickRoof) continue;

                    ClearOrConvertPlantsInCell(ev, cell, spawnStumpImmediately: dSq > outerTreeSafeRadiusSq);
                }
            }
        }

        private void ClearOrConvertPlantsInCell(NuclearDetonationEvent ev, IntVec3 cell, bool spawnStumpImmediately)
        {
            List<Thing> things = cell.GetThingList(map);
            if (things == null || things.Count == 0) return;

            tmpThingsBuffer.Clear();
            for (int i = 0; i < things.Count; i++)
            {
                if (things[i] is Plant p && p.Spawned && !p.Destroyed)
                {
                    tmpThingsBuffer.Add(p);
                }
            }

            for (int i = 0; i < tmpThingsBuffer.Count; i++)
            {
                Plant plant = tmpThingsBuffer[i] as Plant;
                if (plant == null || plant.Destroyed || !plant.Spawned) continue;

                PlantProperties props = plant.def?.plant;
                if (props == null || props.isStump) continue;

                if (props.IsTree)
                {
                    ev.RecordExpectedStump(cell);
                    if (spawnStumpImmediately)
                    {
                        plant.TrySpawnStump(PlantDestructionMode.Flame);
                    }
                    if (!plant.Destroyed)
                    {
                        plant.Destroy(DestroyMode.Vanish);
                    }
                }
                else
                {
                    plant.Destroy(DestroyMode.Vanish);
                }
            }
            tmpThingsBuffer.Clear();
        }

        private void MaterializeRecordedStumps(NuclearDetonationEvent ev, float innerR, float outerR)
        {
            if (ev.expectedStumpCells == null || ev.expectedStumpCells.Count == 0) return;

            float innerRSq = innerR * innerR;
            float outerRSq = outerR * outerR;
            for (int i = 0; i < ev.expectedStumpCells.Count; i++)
            {
                IntVec3 cell = ev.expectedStumpCells[i];
                int dSq = (cell - ev.center).LengthHorizontalSquared;
                if (dSq >= innerRSq && dSq <= outerRSq)
                {
                    SpawnBurnedStumpAt(cell);
                }
            }
        }

        private void ExecuteFinalPlantAndStumpGuarantee(NuclearDetonationEvent ev)
        {
            List<IntVec3>[] buckets = ev.EnsureRingBuckets(map);
            int maxBucket = Mathf.Clamp(Mathf.CeilToInt(ev.PlantClearRadius), 0, buckets.Length - 1);
            float clearRadSq = ev.PlantClearRadius * ev.PlantClearRadius;
            RoofGrid roofGrid = map.roofGrid;

            for (int b = 0; b <= maxBucket; b++)
            {
                List<IntVec3> cells = buckets[b];
                if (cells == null) continue;

                for (int cIdx = 0; cIdx < cells.Count; cIdx++)
                {
                    IntVec3 cell = cells[cIdx];
                    if ((cell - ev.center).LengthHorizontalSquared > clearRadSq) continue;

                    RoofDef roof = roofGrid?.RoofAt(cell);
                    if (roof != null && roof.isThickRoof) continue;

                    ClearOrConvertPlantsInCell(ev, cell, spawnStumpImmediately: true);
                }
            }

            if (ev.expectedStumpCells != null)
            {
                for (int i = 0; i < ev.expectedStumpCells.Count; i++)
                {
                    SpawnBurnedStumpAt(ev.expectedStumpCells[i]);
                }
            }
        }

        private void SpawnBurnedStumpAt(IntVec3 cell)
        {
            if (map == null || !cell.InBounds(map)) return;

            Building edifice = cell.GetEdifice(map);
            if (edifice != null && edifice.def.passability == Traversability.Impassable) return;

            List<Thing> things = cell.GetThingList(map);
            for (int i = 0; i < things.Count; i++)
            {
                if (things[i] is Plant p && p.def?.plant != null && p.def.plant.isStump && !p.Destroyed)
                {
                    return;
                }
            }

            ThingDef stumpDef = DefDatabase<ThingDef>.GetNamedSilentFail("BurnedTree");
            if (stumpDef == null) return;

            Thing stump = ThingMaker.MakeThing(stumpDef);
            if (stump is Plant stumpPlant)
            {
                stumpPlant.Growth = 0.85f;
            }
            GenSpawn.Spawn(stump, cell, map);
        }

        /// <summary>
        /// Zone 4 Delayed & Gradual Fallout / Residual Radiation Pulse:
        /// Starts after zone4StartDelayTicks and pulses every zone4TickInterval ticks over zone4DurationTicks.
        /// Deposits drifting ash, fallout haze, and applies gradual radiation/ToxicBuildup to exposed pawns.
        /// </summary>
        private void ProcessZone4FalloutPulse(NuclearDetonationEvent ev, int elapsedFalloutTicks)
        {
            IntVec3 center = ev.center;
            float rad = ev.zone4FalloutRadius;
            if (rad <= 0f) return;

            float radSq = rad * rad;
            float timeProgress = Mathf.Clamp01(elapsedFalloutTicks / (float)Mathf.Max(1, ev.zone4DurationTicks));
            // Decay radiation intensity gradually as fallout settles over time
            float timeDecayFactor = Mathf.Lerp(1.0f, 0.2f, timeProgress);

            RoofGrid roofGrid = map.roofGrid;

            // 1. Gradual Fallout Ash & Haze Deposition on random unroofed tiles in Zone 4
            ThingDef ashDef = ThingDefOf.Filth_Ash;
            int sampleCount = Mathf.Clamp(Mathf.RoundToInt(rad * 0.6f), 10, 45);
            for (int s = 0; s < sampleCount; s++)
            {
                Vector2 randOffset = Rand.InsideUnitCircle * rad;
                IntVec3 cell = new IntVec3(
                    center.x + Mathf.RoundToInt(randOffset.x),
                    0,
                    center.z + Mathf.RoundToInt(randOffset.y));

                if (!cell.InBounds(map)) continue;

                RoofDef roof = roofGrid?.RoofAt(cell);
                if (roof != null) continue;

                if (ashDef != null && Rand.Chance(0.35f * timeDecayFactor))
                {
                    FilthMaker.TryMakeFilth(cell, map, ashDef, 1);
                }

                if (Rand.Chance(0.25f * timeDecayFactor))
                {
                    FleckMaker.ThrowSmoke(cell.ToVector3Shifted(), map, Rand.Range(1.8f, 3.5f));
                }

                // If Biotech is active, spawn lingering tox gas near the crater center
                if (ModsConfig.BiotechActive && Rand.Chance(0.2f * timeDecayFactor))
                {
                    GasUtility.AddGas(cell, map, GasType.ToxGas, 80);
                }
            }

            // 2. Gradual Radiation / ToxicBuildup on Pawns inside Zone 4
            IReadOnlyList<Pawn> allPawns = map.mapPawns?.AllPawnsSpawned;
            if (allPawns == null || allPawns.Count == 0) return;

            HediffDef toxicDef = HediffDefOf.ToxicBuildup;
            float innerHotZoneRadius = rad * 0.35f;

            for (int i = 0; i < allPawns.Count; i++)
            {
                Pawn pawn = allPawns[i];
                if (pawn == null || !pawn.Spawned || pawn.Destroyed || pawn.Dead) continue;
                if (pawn.RaceProps == null || !pawn.RaceProps.IsFlesh) continue;

                IntVec3 pos = pawn.Position;
                float dSq = (pos - center).LengthHorizontalSquared;
                if (dSq > radSq) continue;

                float dist = Mathf.Sqrt(dSq);
                float distFactor = 1f - Mathf.Clamp01(dist / rad);
                // Stronger radiation intensity near ground zero
                float radialIntensity = Mathf.Lerp(0.15f, 1.0f, distFactor * distFactor);

                // Roof shielding factor
                float roofMultiplier = 1.0f;
                RoofDef roof = roofGrid?.RoofAt(pos);
                if (roof != null)
                {
                    roofMultiplier = roof.isThickRoof ? 0.1f : 0.35f;
                }

                // Respect ToxicEnvironmentResistance / ToxicResistance
                float toxRes = 0f;
                if (StatDefOf.ToxicEnvironmentResistance != null)
                {
                    toxRes = Mathf.Clamp01(pawn.GetStatValue(StatDefOf.ToxicEnvironmentResistance));
                }
                else if (StatDefOf.ToxicResistance != null)
                {
                    toxRes = Mathf.Clamp01(pawn.GetStatValue(StatDefOf.ToxicResistance));
                }

                // Gamma/neutron radiation near the crater partially penetrates standard gas masks
                float effectiveResistance = dist <= innerHotZoneRadius ? (toxRes * 0.7f) : toxRes;
                float protectionMultiplier = Mathf.Clamp01(1f - effectiveResistance);

                float severityDelta = ev.zone4BaseToxicSeverityPerPulse * radialIntensity * timeDecayFactor * roofMultiplier * protectionMultiplier;
                if (severityDelta > 0.0005f && toxicDef != null)
                {
                    HealthUtility.AdjustSeverity(pawn, toxicDef, severityDelta);
                }

                // Intense inner crater radiation burn risk for unshielded pawns standing right in the radioactive crater
                if (dist <= innerHotZoneRadius &&
                    roofMultiplier >= 0.35f &&
                    protectionMultiplier > 0.25f &&
                    ev.zone4InnerRadBurnChance > 0f &&
                    Rand.Chance(ev.zone4InnerRadBurnChance * timeDecayFactor * protectionMultiplier))
                {
                    float radBurnDmg = Rand.Range(2f, 6f) * radialIntensity * protectionMultiplier;
                    if (radBurnDmg >= 1f)
                    {
                        DamageInfo burnDinfo = CreateDamageInfo(
                            DamageDefOf.Burn,
                            radBurnDmg,
                            0.5f,
                            -1f,
                            ev.instigator,
                            ev.weaponDef);
                        pawn.TakeDamage(burnDinfo);
                    }
                }
            }
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Collections.Look(ref activeEvents, "activeNuclearEvents", LookMode.Deep);
            if (Scribe.mode == LoadSaveMode.PostLoadInit && activeEvents == null)
            {
                activeEvents = new List<NuclearDetonationEvent>();
            }
        }
    }
}
