using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Saved raid-strength reduction record for one faction after its settlements/sites are destroyed.</summary>
    public class FactionStrengthEntry : IExposable
    {
        public Faction faction;
        public float multiplier = 1f;
        public int destroyedCount;

        public void ExposeData()
        {
            Scribe_References.Look(ref faction, "faction");
            Scribe_Values.Look(ref multiplier, "multiplier", 1f);
            Scribe_Values.Look(ref destroyedCount, "destroyedCount");
        }
    }

    /// <summary>
    /// Tracks temporary weakening of factions whose settlements/sites have been destroyed by cross-map shelling,
    /// gradually recovering toward 1.0 over in-game days.
    /// </summary>
    public class WorldStrengthTracker : WorldComponent
    {
        private const int RecoveryIntervalTicks = 2500;
        private List<FactionStrengthEntry> entries = new List<FactionStrengthEntry>();

        public WorldStrengthTracker(RimWorld.Planet.World world) : base(world)
        {
        }

        public static WorldStrengthTracker Current => Find.World?.GetComponent<WorldStrengthTracker>();

        public float GetStrengthMultiplier(Faction faction)
        {
            FactionStrengthEntry entry = FindEntry(faction);
            return entry != null ? entry.multiplier : 1f;
        }

        public int GetDestroyedCount(Faction faction)
        {
            FactionStrengthEntry entry = FindEntry(faction);
            return entry != null ? entry.destroyedCount : 0;
        }

        public void Notify_WorldObjectDestroyed(Faction faction, float penalty)
        {
            if (faction == null || faction.IsPlayer)
            {
                return;
            }

            FactionStrengthEntry entry = FindEntry(faction);
            if (entry == null)
            {
                entry = new FactionStrengthEntry { faction = faction, multiplier = 1f };
                entries.Add(entry);
            }

            entry.multiplier = ShellingRules.ApplyStrengthPenalty(entry.multiplier, penalty);
            entry.destroyedCount++;
        }

        public override void WorldComponentTick()
        {
            base.WorldComponentTick();
            int ticks = Find.TickManager?.TicksGame ?? 0;
            if (entries.Count == 0 || ticks % RecoveryIntervalTicks != 0)
            {
                return;
            }

            for (int i = 0; i < entries.Count; i++)
            {
                entries[i].multiplier = ShellingRules.RecoverStrengthMultiplier(entries[i].multiplier, RecoveryIntervalTicks);
            }
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Collections.Look(ref entries, "amcFactionStrengthEntries", LookMode.Deep);
            if (Scribe.mode == LoadSaveMode.PostLoadInit)
            {
                if (entries == null)
                {
                    entries = new List<FactionStrengthEntry>();
                }
                else
                {
                    entries.RemoveAll(e => e == null || e.faction == null);
                }
            }
        }

        private FactionStrengthEntry FindEntry(Faction faction)
        {
            if (faction == null)
            {
                return null;
            }

            for (int i = 0; i < entries.Count; i++)
            {
                if (entries[i]?.faction == faction)
                {
                    return entries[i];
                }
            }

            return null;
        }
    }

    /// <summary>Scales enemy raid threat points by any temporary strength reduction earned through destroying faction bases.</summary>
    [HarmonyPatch(typeof(IncidentWorker_RaidEnemy), "ResolveRaidPoints")]
    public static class RaidStrengthPatch
    {
        public static void Postfix(IncidentParms parms)
        {
            if (parms?.faction == null || parms.points <= 0f)
            {
                return;
            }

            float mult = WorldStrengthTracker.Current?.GetStrengthMultiplier(parms.faction) ?? 1f;
            if (mult < 0.999f)
            {
                parms.points = Mathf.Max(35f, parms.points * mult);
            }
        }
    }
}
