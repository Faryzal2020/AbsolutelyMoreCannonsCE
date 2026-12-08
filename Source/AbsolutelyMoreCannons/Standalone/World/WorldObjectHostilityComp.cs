using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Persistent state for a world object's active counter-battery shelling salvo.</summary>
    public class HostilitySheller : IExposable
    {
        public bool active;
        public PlanetTile targetTile = PlanetTile.Invalid;
        public float pointsRemaining;
        public int cooldownTicks;
        public int ticksUntilNextShot;
        public int expiryTick;
        public int lastMessageTick = -10000;

        public void ExposeData()
        {
            Scribe_Values.Look(ref active, "active");
            Scribe_Values.Look(ref targetTile, "targetTile", PlanetTile.Invalid);
            Scribe_Values.Look(ref pointsRemaining, "pointsRemaining");
            Scribe_Values.Look(ref cooldownTicks, "cooldownTicks");
            Scribe_Values.Look(ref ticksUntilNextShot, "ticksUntilNextShot");
            Scribe_Values.Look(ref expiryTick, "expiryTick");
            Scribe_Values.Look(ref lastMessageTick, "lastMessageTick", -10000);
        }
    }

    /// <summary>
    /// Handles goodwill penalties (<c>-75</c> per arriving shell), tech-level retaliation rolls (<see cref="AMC_ShellingResponseDef"/>),
    /// counter-battery artillery responses using vanilla Core mortar shells, and delayed punitive raids.
    /// </summary>
    public class WorldObjectHostilityComp : WorldObjectComp
    {
        private HostilitySheller sheller;
        private int lastRaidScheduledTick = -1;

        public bool CounterBatteryActive => sheller != null && sheller.active;
        public float CounterBatteryPointsRemaining => sheller?.pointsRemaining ?? 0f;
        public int LastRaidScheduledTick => lastRaidScheduledTick;

        /// <summary>Notifies this world object that an incoming shell arrived from <paramref name="attackerFaction"/> at <paramref name="sourceTile"/>.</summary>
        public void Notify_ShellArrived(Faction attackerFaction, PlanetTile sourceTile, ThingDef shellDef)
        {
            if (parent == null || parent.Destroyed)
            {
                return;
            }

            Faction defender = parent.Faction;
            if (defender == null || defender == attackerFaction)
            {
                return;
            }

            if (Faction.OfPlayer != null && attackerFaction == Faction.OfPlayer && defender.HasGoodwill && !defender.IsPlayer)
            {
                defender.TryAffectGoodwillWith(
                    Faction.OfPlayer,
                    ShellingRules.GoodwillPenaltyPerShell,
                    canSendMessage: true,
                    canSendHostilityLetter: true,
                    reason: HistoryEventDefOf.AttackedSettlement,
                    lookTarget: new GlobalTargetInfo(parent));
            }

            WorldObjectHostilityExtension ext = defender.def?.GetModExtension<WorldObjectHostilityExtension>();
            AMC_ShellingResponseDef response = AMC_ShellingResponseDef.ForFaction(defender);
            if (response == null || !sourceTile.Valid)
            {
                return;
            }

            int now = Find.TickManager?.TicksGame ?? 0;

            if ((ext == null || ext.ableToShellingResponse) && response.projectiles != null && response.projectiles.Count > 0)
            {
                float shellingProb = response.GetShellingProbability(parent.def);
                if (shellingProb > 0f && Rand.Chance(shellingProb))
                {
                    IIncidentTarget incidentTarget = Find.WorldObjects?.MapParentAt(sourceTile)?.Map ?? (IIncidentTarget)Find.World;
                    float threatPoints = incidentTarget != null ? StorytellerUtility.DefaultThreatPointsNow(incidentTarget) : 200f;
                    float budget = ShellingRules.CounterBatteryBudget(threatPoints);

                    if (sheller == null)
                    {
                        sheller = new HostilitySheller();
                    }

                    if (!sheller.active)
                    {
                        sheller.cooldownTicks = ShellingRules.ShellerCooldownTicks((int)defender.def.techLevel, Rand.Value);
                        sheller.ticksUntilNextShot = 0;
                        sheller.pointsRemaining = budget;
                    }
                    else
                    {
                        sheller.pointsRemaining = Mathf.Max(sheller.pointsRemaining, budget);
                    }

                    sheller.targetTile = sourceTile;
                    sheller.expiryTick = now + ShellingRules.ShellerExpiryTicks;
                    sheller.active = true;

                    if (now - sheller.lastMessageTick >= ShellingRules.ShellerMessageTicksCooldown)
                    {
                        sheller.lastMessageTick = now;
                        Find.LetterStack?.ReceiveLetter(
                            "AMC_Standalone_CounterBatteryLetterTitle".Translate(parent.LabelCap),
                            "AMC_Standalone_CounterBatteryLetterText".Translate(defender.Name),
                            LetterDefOf.ThreatBig,
                            new LookTargets(parent),
                            relatedFaction: defender);
                    }
                }
            }

            if (ext == null || ext.ableToRaidResponse)
            {
                float raidProb = response.GetRaidProbability(parent.def);
                bool offCooldown = lastRaidScheduledTick < 0 || now - lastRaidScheduledTick >= ShellingRules.TicksPerDay;
                if (raidProb > 0f && offCooldown && Rand.Chance(raidProb) && Find.Storyteller?.incidentQueue != null)
                {
                    Map targetMap = Find.WorldObjects?.MapParentAt(sourceTile)?.Map ?? Find.AnyPlayerHomeMap;
                    if (targetMap != null)
                    {
                        float mtbDays = response.GetRaidMTBDays(parent.def);
                        int delayTicks = Mathf.Clamp(Mathf.RoundToInt(Rand.Range(0.5f, 1.5f) * mtbDays * ShellingRules.TicksPerDay), 15000, 600000);
                        IncidentParms parms = StorytellerUtility.DefaultParmsNow(IncidentCategoryDefOf.ThreatBig, targetMap);
                        parms.faction = defender;
                        Find.Storyteller.incidentQueue.Add(IncidentDefOf.RaidEnemy, now + delayTicks, parms, retryDurationTicks: 60000);
                        lastRaidScheduledTick = now;

                        Find.LetterStack?.ReceiveLetter(
                            "AMC_Standalone_RetaliationRaidLetterTitle".Translate(defender.Name),
                            "AMC_Standalone_RetaliationRaidLetterText".Translate(defender.Name),
                            LetterDefOf.ThreatSmall,
                            new LookTargets(parent),
                            relatedFaction: defender);
                    }
                }
            }
        }

        public override void CompTickInterval(int delta)
        {
            base.CompTickInterval(delta);
            if (sheller == null || !sheller.active || parent == null || parent.Destroyed)
            {
                return;
            }

            int now = Find.TickManager?.TicksGame ?? 0;
            if (now >= sheller.expiryTick || sheller.pointsRemaining < ShellingRules.ShellerMinProjectilePoints || !sheller.targetTile.Valid)
            {
                sheller.active = false;
                return;
            }

            if (sheller.cooldownTicks > 0)
            {
                sheller.cooldownTicks -= delta;
                return;
            }

            if (sheller.ticksUntilNextShot > 0)
            {
                sheller.ticksUntilNextShot -= delta;
                return;
            }

            if (!TryFireCounterBatteryShell())
            {
                sheller.active = false;
                return;
            }

            sheller.ticksUntilNextShot = ShellingRules.TicksBetweenSalvoShots(Rand.Value);
        }

        private bool TryFireCounterBatteryShell()
        {
            Faction defender = parent.Faction;
            AMC_ShellingResponseDef response = AMC_ShellingResponseDef.ForFaction(defender);
            if (response == null || response.projectiles == null || response.projectiles.Count == 0)
            {
                return false;
            }

            var affordable = new List<ShellingResponsePart_Projectile>();
            var weights = new List<float>();
            for (int i = 0; i < response.projectiles.Count; i++)
            {
                ShellingResponsePart_Projectile part = response.projectiles[i];
                if (part?.projectile != null && part.points > 0f && part.weight > 0f && part.points <= sheller.pointsRemaining)
                {
                    affordable.Add(part);
                    weights.Add(part.weight);
                }
            }

            int picked = ShellingRules.SelectWeightedIndex(weights, Rand.Value);
            if (picked < 0)
            {
                return false;
            }

            ShellingResponsePart_Projectile chosen = affordable[picked];
            sheller.pointsRemaining -= chosen.points;

            GlobalTargetInfo target = new GlobalTargetInfo(sheller.targetTile);
            MapParent targetParent = Find.WorldObjects?.MapParentAt(sheller.targetTile);
            if (targetParent != null && !targetParent.Destroyed)
            {
                target = new GlobalTargetInfo(targetParent);
            }

            TravelingShell.Spawn(
                chosen.projectile,
                equipmentDef: null,
                launcher: null,
                launchFaction: defender,
                startTile: parent.Tile,
                target: target,
                targetCell: IntVec3.Invalid,
                circularError: 1f,
                isCounterBattery: true);
            return true;
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Deep.Look(ref sheller, "amcHostilitySheller");
            Scribe_Values.Look(ref lastRaidScheduledTick, "amcLastRaidScheduledTick", -1);
        }
    }
}
