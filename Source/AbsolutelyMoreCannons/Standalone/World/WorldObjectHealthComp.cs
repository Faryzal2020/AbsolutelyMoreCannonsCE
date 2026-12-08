using System;
using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Record of an unloaded shell impact replayed if a map is later generated for this world object.</summary>
    public class RememberedShell : IExposable
    {
        public ThingDef shellDef;
        public int impactTick;

        public void ExposeData()
        {
            Scribe_Defs.Look(ref shellDef, "shellDef");
            Scribe_Values.Look(ref impactTick, "impactTick");
        }
    }

    /// <summary>
    /// Tracks HP, regeneration, world inspect status, destruction (<see cref="DestroyedSettlement"/> + quest termination),
    /// and remembered shell craters/damage on unloaded <see cref="Settlement"/>, <see cref="Site"/>, and <see cref="PeaceTalks"/>.
    /// </summary>
    public class WorldObjectHealthComp : WorldObjectComp
    {
        private const int MaxRememberedShells = 40;
        private const int MaxReplayShells = 25;

        private float health = -1f;
        private List<RememberedShell> recentShells = new List<RememberedShell>();

        public WorldObjectCompProperties_Health Props => (WorldObjectCompProperties_Health)props;

        public float MaxHealth
        {
            get
            {
                WorldObjectHealthExtension ext = parent?.Faction?.def?.GetModExtension<WorldObjectHealthExtension>();
                float modifier = (Props?.healthModifier ?? 1f) * (ext?.healthModifier ?? 1f);
                bool noTechImpact = (Props?.techLevelNoImpact ?? false) || (ext?.techLevelNoImpact ?? false);
                int techInt = parent?.Faction?.def != null ? (int)parent.Faction.def.techLevel : 1;
                return ShellingRules.MaxHealth(techInt, modifier, noTechImpact);
            }
        }

        public float Health
        {
            get
            {
                if (health < 0f)
                {
                    health = MaxHealth;
                }

                return health;
            }
        }

        public float HealthPercent
        {
            get
            {
                float max = MaxHealth;
                return max > 0f ? Mathf.Clamp01(Health / max) : 0f;
            }
        }

        public bool IsDamaged => Health < MaxHealth - 0.01f;

        public int RememberedShellCount => recentShells?.Count ?? 0;

        public override void CompTickInterval(int delta)
        {
            base.CompTickInterval(delta);
            if (parent == null || parent.Destroyed)
            {
                return;
            }

            if (parent is MapParent mp && mp.HasMap)
            {
                return;
            }

            if (IsDamaged)
            {
                float max = MaxHealth;
                health = Mathf.Min(max, Health + ShellingRules.HealAmountForTicks(max, delta));
                if (health >= max - 0.01f)
                {
                    health = max;
                    recentShells?.Clear();
                }
            }
        }

        public override string CompInspectStringExtra()
        {
            if (parent == null || parent.Destroyed)
            {
                return null;
            }

            if (Faction.OfPlayer != null && parent.Faction == Faction.OfPlayer)
            {
                return null;
            }

            if (parent is MapParent mp && mp.HasMap)
            {
                return null;
            }

            if (!IsDamaged)
            {
                return null;
            }

            return "AMC_Standalone_WorldHealthInspect".Translate(
                Mathf.Max(0, Mathf.CeilToInt(Health)),
                Mathf.Max(1, Mathf.CeilToInt(MaxHealth)));
        }

        /// <summary>Applies damage from an arriving shell against this unloaded world object.</summary>
        public void ApplyShellDamage(ThingDef shellDef, Faction attackerFaction, PlanetTile sourceTile)
        {
            if (parent == null || parent.Destroyed)
            {
                return;
            }

            if (health < 0f)
            {
                health = MaxHealth;
            }

            if (recentShells == null)
            {
                recentShells = new List<RememberedShell>();
            }

            if (shellDef != null && recentShells.Count < MaxRememberedShells)
            {
                recentShells.Add(new RememberedShell
                {
                    shellDef = shellDef,
                    impactTick = Find.TickManager?.TicksGame ?? 0,
                });
            }

            if (Props?.destroyedInstantly == true)
            {
                health = 0f;
            }
            else
            {
                float shellDmg = (shellDef?.projectile as ProjectilePropertiesCE)?.shellingProps?.damage ?? 1f;
                float dealt = ShellingRules.ShellHealthDamage(shellDmg, Rand.Value);
                health = Mathf.Max(0f, health - dealt);
            }

            if (health <= 0f)
            {
                DestroyParentFromShelling(attackerFaction);
            }
        }

        private void DestroyParentFromShelling(Faction attackerFaction)
        {
            PlanetTile tile = parent.Tile;
            Faction faction = parent.Faction;
            string label = parent.LabelCap.ToString();
            bool isSettlement = parent is Settlement;
            bool isSite = parent is Site;

            ShellingOrderUtility.ClearTurretsTargeting(parent);

            if (isSettlement || isSite)
            {
                float penalty = isSettlement ? ShellingRules.DestroyedSettlementPenalty : ShellingRules.DestroyedSitePenalty;
                WorldStrengthTracker.Current?.Notify_WorldObjectDestroyed(faction, penalty);
            }

            if (attackerFaction == Faction.OfPlayer)
            {
                Find.LetterStack?.ReceiveLetter(
                    "AMC_Standalone_WorldDestroyedLetterTitle".Translate(label),
                    "AMC_Standalone_WorldDestroyedLetterText".Translate(label),
                    LetterDefOf.PositiveEvent,
                    new LookTargets(new GlobalTargetInfo(tile)));
            }

            parent.Destroy();

            if (isSettlement && tile.Valid && Find.WorldObjects != null && !Find.WorldObjects.AnyWorldObjectAt<DestroyedSettlement>(tile))
            {
                var destroyed = WorldObjectMaker.MakeWorldObject(WorldObjectDefOf.DestroyedSettlement);
                if (destroyed != null)
                {
                    destroyed.Tile = tile;
                    if (faction != null)
                    {
                        destroyed.SetFaction(faction);
                    }

                    Find.WorldObjects.Add(destroyed);
                }
            }
        }

        public override void PostMapGenerate()
        {
            base.PostMapGenerate();
            if (recentShells == null || recentShells.Count == 0)
            {
                return;
            }

            if (!(parent is MapParent mp) || !mp.HasMap || mp.Map == null)
            {
                return;
            }

            var toReplay = new List<RememberedShell>(recentShells);
            recentShells.Clear();

            Map map = mp.Map;
            int count = Mathf.Min(MaxReplayShells, toReplay.Count);
            float spread = 0.35f * Mathf.Min(map.Size.x, map.Size.z);
            int maxX = Mathf.Max(2, map.Size.x - 3);
            int maxZ = Mathf.Max(2, map.Size.z - 3);

            for (int i = 0; i < count; i++)
            {
                ThingDef shellDef = toReplay[i]?.shellDef;
                if (shellDef?.projectile == null)
                {
                    continue;
                }

                try
                {
                    var cell = new IntVec3(
                        Mathf.Clamp(Mathf.RoundToInt(map.Center.x + (Rand.Value - Rand.Value) * spread), 2, maxX),
                        0,
                        Mathf.Clamp(Mathf.RoundToInt(map.Center.z + (Rand.Value - Rand.Value) * spread), 2, maxZ));

                    float radius = Mathf.Clamp(shellDef.projectile.explosionRadius > 0f ? shellDef.projectile.explosionRadius : 3.5f, 1.5f, 8f);
                    DamageDef damType = shellDef.projectile.damageDef ?? DamageDefOf.Bomb;
                    int damAmount = Mathf.Clamp(shellDef.projectile.GetDamageAmount(null), 20, 120);
                    GenExplosion.DoExplosion(
                        center: cell,
                        map: map,
                        radius: radius,
                        damType: damType,
                        instigator: null,
                        damAmount: damAmount,
                        chanceToStartFire: 0.25f,
                        doVisualEffects: false,
                        doSoundEffects: false,
                        screenShakeFactor: 0f);
                }
                catch (Exception ex)
                {
                    Log.Warning("[AMC] Standalone: remembered shell replay failed: " + ex.Message);
                }
            }
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref health, "amcWorldHealth", -1f);
            Scribe_Collections.Look(ref recentShells, "amcRecentShells", LookMode.Deep);
            if (Scribe.mode == LoadSaveMode.PostLoadInit && recentShells == null)
            {
                recentShells = new List<RememberedShell>();
            }
        }
    }

    /// <summary>Draws world-map health bars below damaged unloaded settlements/sites on GUI repaint.</summary>
    [HarmonyPatch(typeof(ExpandableWorldObjectsUtility), nameof(ExpandableWorldObjectsUtility.ExpandableWorldObjectsOnGUI))]
    public static class WorldObjectHealthBarPatch
    {
        public static void Postfix()
        {
            if (Event.current == null || Event.current.type != EventType.Repaint || Find.WorldObjects == null)
            {
                return;
            }

            List<WorldObject> all = Find.WorldObjects.AllWorldObjects;
            for (int i = 0; i < all.Count; i++)
            {
                WorldObject wo = all[i];
                if (wo == null || wo.Destroyed || (Faction.OfPlayer != null && wo.Faction == Faction.OfPlayer))
                {
                    continue;
                }

                if (wo is MapParent mp && mp.HasMap)
                {
                    continue;
                }

                WorldObjectHealthComp comp = wo.GetComponent<WorldObjectHealthComp>();
                if (comp == null || !comp.IsDamaged)
                {
                    continue;
                }

                if (!ExpandableWorldObjectsUtility.IsExpanded(wo) || WorldRendererUtility.HiddenBehindTerrainNow(wo.DrawPos))
                {
                    continue;
                }

                Rect iconRect = ExpandableWorldObjectsUtility.ExpandedIconScreenRect(wo, 1f);
                var barRect = new Rect(iconRect.x, iconRect.yMax + 2f, iconRect.width, 4f);
                Widgets.DrawBoxSolid(barRect, new Color(0f, 0f, 0f, 0.7f));
                var fillRect = new Rect(barRect.x + 1f, barRect.y + 1f, Mathf.Max(0f, (barRect.width - 2f) * comp.HealthPercent), 2f);
                Color fill = Color.Lerp(new Color(0.85f, 0.2f, 0.2f), new Color(0.25f, 0.8f, 0.25f), comp.HealthPercent);
                Widgets.DrawBoxSolid(fillRect, fill);
            }
        }
    }
}
