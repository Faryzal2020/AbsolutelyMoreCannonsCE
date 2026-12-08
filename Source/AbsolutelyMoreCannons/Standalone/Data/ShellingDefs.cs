using System.Collections.Generic;
using RimWorld;
using RimWorld.Planet;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Stand-in definition matching CE's ShellingResponseDef structure for Standalone mode:
    /// counter-battery shelling and raid retaliation probabilities, MTB days, and counter-battery shell weights.
    /// </summary>
    public class AMC_ShellingResponseDef : Def
    {
        public List<ShellingResponsePart_WorldObject> worldObjects = new List<ShellingResponsePart_WorldObject>();
        public List<ShellingResponsePart_Projectile> projectiles = new List<ShellingResponsePart_Projectile>();
        public float defaultShellingProbability;
        public float defaultRaidProbability;
        public float defaultRaidMTBDays = 3f;

        /// <summary>Finds the world-object response override matching <paramref name="def"/>, or null if none.</summary>
        public ShellingResponsePart_WorldObject PartFor(WorldObjectDef def)
        {
            if (def == null || worldObjects == null) return null;
            for (int i = 0; i < worldObjects.Count; i++)
            {
                ShellingResponsePart_WorldObject part = worldObjects[i];
                if (part != null && part.worldObject == def) return part;
            }
            return null;
        }

        public float GetShellingProbability(WorldObjectDef def) =>
            PartFor(def)?.shellingProbability ?? defaultShellingProbability;

        public float GetRaidProbability(WorldObjectDef def) =>
            PartFor(def)?.raidProbability ?? defaultRaidProbability;

        public float GetRaidMTBDays(WorldObjectDef def) =>
            PartFor(def)?.raidMTBDays ?? defaultRaidMTBDays;

        /// <summary>Resolves the response def for <paramref name="faction"/> dynamically (survives play-data reloads).</summary>
        public static AMC_ShellingResponseDef ForFaction(Faction faction)
        {
            if (faction?.def == null) return null;
            FactionShellingExtension ext = faction.def.GetModExtension<FactionShellingExtension>();
            if (ext?.shellingResponse != null) return ext.shellingResponse;
            return DefDatabase<AMC_ShellingResponseDef>.GetNamedSilentFail("AMC_ShellingResponse_" + faction.def.techLevel);
        }
    }

    /// <summary>Per-WorldObjectDef shelling and raid retaliation probabilities/timings within an AMC_ShellingResponseDef.</summary>
    public class ShellingResponsePart_WorldObject
    {
        public WorldObjectDef worldObject;
        public float shellingProbability;
        public float raidProbability;
        public float raidMTBDays = 3f;
    }

    /// <summary>Weighted counter-battery shell entry with threat-point cost and relative selection weight.</summary>
    public class ShellingResponsePart_Projectile
    {
        public ThingDef projectile;
        public float points;
        public float weight;
    }

    /// <summary>Attaches unloaded world-object health tracking to Settlement, Site, and PeaceTalks defs.</summary>
    public class WorldObjectCompProperties_Health : WorldObjectCompProperties
    {
        public bool destroyedInstantly;
        public float healthModifier = 1f;
        public bool techLevelNoImpact;

        public WorldObjectCompProperties_Health()
        {
            compClass = typeof(WorldObjectHealthComp);
        }
    }

    /// <summary>Attaches shelling goodwill and retaliation tracking to Settlement, Site, and PeaceTalks defs.</summary>
    public class WorldObjectCompProperties_Hostility : WorldObjectCompProperties
    {
        public WorldObjectCompProperties_Hostility()
        {
            compClass = typeof(WorldObjectHostilityComp);
        }
    }

    /// <summary>Faction-level override for world-object max HP calculation (e.g., Ancients and AncientsHostile).</summary>
    public class WorldObjectHealthExtension : DefModExtension
    {
        public float healthModifier = 1f;
        public bool techLevelNoImpact;
    }

    /// <summary>Faction-level flag controlling whether a faction can trigger raid or counter-battery shelling retaliation.</summary>
    public class WorldObjectHostilityExtension : DefModExtension
    {
        public bool ableToRaidResponse = true;
        public bool ableToShellingResponse = true;
    }

    /// <summary>Faction-level explicit AMC_ShellingResponseDef override (e.g., Mechanoid).</summary>
    public class FactionShellingExtension : DefModExtension
    {
        public AMC_ShellingResponseDef shellingResponse;
    }
}
