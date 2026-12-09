using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Tracks incoming hostile drop-pod/skyfaller raid waves on a map so CIWS air defense sends a single
    /// consolidated summary alert once the wave finishes rather than spamming per turret or per pod.
    /// </summary>
    public class MapComponent_CIWSRaidTracker : MapComponent
    {
        private const int ScanIntervalTicks = 5;
        private const int WaveQuietTicksBeforeReport = 45;

        private List<int> waveDetectedIds = new List<int>(16);
        private List<int> waveShotDownIds = new List<int>(16);
        private List<IntVec3> waveCrashCells = new List<IntVec3>(16);
        private int lastAirborneHostileTick = -1;
        private int totalRaidReportsSent;
        private int lastReportedDetectedCount;
        private int lastReportedShotDownCount;

        public MapComponent_CIWSRaidTracker(Map map) : base(map)
        {
        }

        /// <summary>Total CIWS drop-pod wave summary messages sent on this map.</summary>
        public int TotalRaidReportsSent => totalRaidReportsSent;

        /// <summary>Detected incoming pod count reported in the most recent CIWS summary message.</summary>
        public int LastReportedDetectedCount => lastReportedDetectedCount;

        /// <summary>Shot-down pod count reported in the most recent CIWS summary message.</summary>
        public int LastReportedShotDownCount => lastReportedShotDownCount;

        /// <summary>Records an incoming hostile skyfaller seen by CIWS or map air-defense scan.</summary>
        public void NotifyHostileSkyfallerDetected(Skyfaller sf)
        {
            if (sf == null || sf.Map != map)
            {
                return;
            }

            if (!waveDetectedIds.Contains(sf.thingIDNumber))
            {
                waveDetectedIds.Add(sf.thingIDNumber);
            }

            lastAirborneHostileTick = Find.TickManager?.TicksGame ?? 0;
        }

        /// <summary>Records a hostile skyfaller destroyed mid-air by CIWS and logs its crash site for the summary alert.</summary>
        public void NotifySkyfallerShotDown(Skyfaller sf, IntVec3 crashCell)
        {
            if (sf == null || map == null)
            {
                return;
            }

            if (!waveDetectedIds.Contains(sf.thingIDNumber))
            {
                waveDetectedIds.Add(sf.thingIDNumber);
            }

            if (!waveShotDownIds.Contains(sf.thingIDNumber))
            {
                waveShotDownIds.Add(sf.thingIDNumber);
            }

            if (crashCell.IsValid && crashCell.InBounds(map) && waveCrashCells.Count < 24)
            {
                waveCrashCells.Add(crashCell);
            }

            lastAirborneHostileTick = Find.TickManager?.TicksGame ?? 0;
        }

        public override void MapComponentTick()
        {
            base.MapComponentTick();
            if (map == null || Find.TickManager == null)
            {
                return;
            }

            int nowTick = Find.TickManager.TicksGame;
            bool hasActiveWave = waveDetectedIds.Count > 0 || waveShotDownIds.Count > 0;
            if (!hasActiveWave && !ReloadablesRegistry.HasAnyPlayerCiwsOnMap(map))
            {
                return;
            }

            if (nowTick % ScanIntervalTicks != 0 && (!hasActiveWave || nowTick - lastAirborneHostileTick < WaveQuietTicksBeforeReport))
            {
                return;
            }

            bool anyAirborneHostile = false;
            Faction playerFaction = Faction.OfPlayer;
            if (playerFaction != null)
            {
                List<Thing> holders = map.listerThings.ThingsInGroup(ThingRequestGroup.ThingHolder);
                for (int i = 0; i < holders.Count; i++)
                {
                    if (!(holders[i] is Skyfaller sf) || sf.Destroyed || !sf.Spawned || sf.ticksToImpact <= 0)
                    {
                        continue;
                    }

                    if (!Building_CIWS_CE.IsSkyfallerHostileTo(sf, playerFaction))
                    {
                        continue;
                    }

                    anyAirborneHostile = true;
                    if (!waveDetectedIds.Contains(sf.thingIDNumber))
                    {
                        waveDetectedIds.Add(sf.thingIDNumber);
                    }
                    lastAirborneHostileTick = nowTick;
                }
            }

            if (anyAirborneHostile || (waveDetectedIds.Count == 0 && waveShotDownIds.Count == 0))
            {
                return;
            }

            if (nowTick - lastAirborneHostileTick < WaveQuietTicksBeforeReport)
            {
                return;
            }

            if (waveShotDownIds.Count > 0)
            {
                int detected = Mathf.Max(waveDetectedIds.Count, waveShotDownIds.Count);
                int shotDown = waveShotDownIds.Count;
                LookTargets targets = BuildLookTargets();
                MessageTypeDef msgType = shotDown >= detected ? MessageTypeDefOf.PositiveEvent : MessageTypeDefOf.NeutralEvent;
                Messages.Message("AMC_Standalone_CIWSRaidReport".Translate(detected, shotDown), targets, msgType);

                totalRaidReportsSent++;
                lastReportedDetectedCount = detected;
                lastReportedShotDownCount = shotDown;
            }

            waveDetectedIds.Clear();
            waveShotDownIds.Clear();
            waveCrashCells.Clear();
            lastAirborneHostileTick = -1;
        }

        private LookTargets BuildLookTargets()
        {
            if (map == null || waveCrashCells == null || waveCrashCells.Count == 0)
            {
                return LookTargets.Invalid;
            }

            var list = new List<TargetInfo>(waveCrashCells.Count);
            for (int i = 0; i < waveCrashCells.Count; i++)
            {
                IntVec3 c = waveCrashCells[i];
                if (c.IsValid && c.InBounds(map))
                {
                    list.Add(new TargetInfo(c, map));
                }
            }

            return list.Count > 0 ? new LookTargets(list) : LookTargets.Invalid;
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Collections.Look(ref waveDetectedIds, "amcCiwsWaveDetectedIds", LookMode.Value);
            Scribe_Collections.Look(ref waveShotDownIds, "amcCiwsWaveShotDownIds", LookMode.Value);
            Scribe_Collections.Look(ref waveCrashCells, "amcCiwsWaveCrashCells", LookMode.Value);
            Scribe_Values.Look(ref lastAirborneHostileTick, "amcCiwsLastAirborneHostileTick", -1);
            Scribe_Values.Look(ref totalRaidReportsSent, "amcCiwsTotalRaidReportsSent", 0);
            Scribe_Values.Look(ref lastReportedDetectedCount, "amcCiwsLastReportedDetectedCount", 0);
            Scribe_Values.Look(ref lastReportedShotDownCount, "amcCiwsLastReportedShotDownCount", 0);

            if (Scribe.mode == LoadSaveMode.PostLoadInit)
            {
                waveDetectedIds ??= new List<int>(16);
                waveShotDownIds ??= new List<int>(16);
                waveCrashCells ??= new List<IntVec3>(16);
            }
        }
    }
}
