using System.Collections.Generic;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Component that gives turrets with an internal magazine (CompAmmoUser) a chance to suffer
    /// an ammunition cook-off explosion when damaged by fire, high-penetration projectiles, or heavy blasts.
    /// Explosion radius and damage scale linearly with the ratio of loaded ammo (100% radius & damage at 100% ammo).
    /// </summary>
    public class CompTurretAmmoCookOff : ThingComp
    {
        private static System.Func<float, float> cachedBluntToVanilla;

        private bool cookedOff;

        // The wick started by a successful roll. The explosion's size is captured when it starts.
        private int wickTicksLeft;
        private IntVec3 wickPosition = IntVec3.Invalid;
        private Thing wickInstigator;
        private ThingDef wickAmmoDef;
        private int wickCurMag;
        private int wickMagSize;
        private string wickCause;
        private bool wickDestroyTurret;
        private Sustainer wickSustainer;
        private OverlayHandle? overlayBurningWick;

        // Pre-damage snapshot so lethal hits that destroy the turret mid-TakeDamage preserve map, position, and ammo count
        private Map cachedMap;
        private IntVec3 cachedPosition = IntVec3.Invalid;
        private int cachedCurMagCount;
        private int cachedMagSize;
        private ThingDef cachedAmmoDef;
        private int cachedSnapshotTick = -1;

        public CompProperties_TurretAmmoCookOff Props => (CompProperties_TurretAmmoCookOff)props;

        public bool WickActive => wickTicksLeft > 0;

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref cookedOff, "amcCookedOff", false);
            Scribe_Values.Look(ref wickTicksLeft, "amcCookOffWickTicksLeft", 0);
            Scribe_Values.Look(ref wickPosition, "amcCookOffWickPosition", IntVec3.Invalid);
            Scribe_Defs.Look(ref wickAmmoDef, "amcCookOffWickAmmoDef");
            Scribe_Values.Look(ref wickCurMag, "amcCookOffWickCurMag", 0);
            Scribe_Values.Look(ref wickMagSize, "amcCookOffWickMagSize", 0);
            Scribe_Values.Look(ref wickDestroyTurret, "amcCookOffWickDestroyTurret", true);
            Scribe_Values.Look(ref wickCause, "amcCookOffWickCause");
            if (Scribe.mode == LoadSaveMode.PostLoadInit && wickTicksLeft > 0 && parent != null && parent.Spawned)
            {
                if (!wickPosition.IsValid)
                {
                    wickPosition = parent.Position;
                }

                StartWickVisuals();
            }
        }

        public override void PostPreApplyDamage(ref DamageInfo dinfo, out bool absorbed)
        {
            base.PostPreApplyDamage(ref dinfo, out absorbed);

            if (cookedOff || parent == null || !parent.Spawned)
                return;

            cachedMap = parent.Map;
            cachedPosition = parent.Position;
            cachedSnapshotTick = Find.TickManager != null ? Find.TickManager.TicksGame : 0;

            if (TryGetAmmoState(out CompAmmoUser ammoComp, out int curMag, out int magSize))
            {
                cachedCurMagCount = curMag;
                cachedMagSize = magSize;
                cachedAmmoDef = ammoComp.CurrentAmmo;
            }
            else
            {
                cachedCurMagCount = 0;
                cachedMagSize = 0;
                cachedAmmoDef = null;
            }

            // A hit that would destroy the turret rolls here, before TakeDamage: on success the damage is clamped to leave
            // 1 HP, so the wick can play out (the plan's Item 5). Non-lethal rolls stay in PostPostApplyDamage.
            if (Props == null || magSize < Props.minMagazineSize || curMag <= 0)
                return;

            float ammoRatio = Mathf.Clamp01((float)curMag / magSize);
            if (ammoRatio < Props.minAmmoRatio)
                return;

            float hpPercent = parent.MaxHitPoints > 0
                ? Mathf.Clamp01((float)parent.HitPoints / parent.MaxHitPoints)
                : 0f;
            if (dinfo.Amount < parent.HitPoints)
                return;

            float chance = Props.GetCookOffChance(dinfo, dinfo.Amount, ammoRatio, hpPercent, true);
            if (chance <= 0f || !Rand.Chance(chance))
                return;

            dinfo.SetAmount(Mathf.Max(0f, parent.HitPoints - 1f));
            StartWick(ammoComp, curMag, magSize, dinfo.Instigator, dinfo.Def?.label ?? "damage");
        }

        public override void PostPostApplyDamage(DamageInfo dinfo, float totalDamageDealt)
        {
            base.PostPostApplyDamage(dinfo, totalDamageDealt);

            if (cookedOff || totalDamageDealt <= 0f || Props == null)
                return;

            bool isLethal = parent.Destroyed || parent.HitPoints <= 0;
            if (isLethal)
            {
                // The lethal branch rolled before TakeDamage; on success the turret is at 1 HP and the wick is running.
                return;
            }

            float hpPercent = parent.MaxHitPoints > 0
                ? Mathf.Clamp01((float)parent.HitPoints / parent.MaxHitPoints)
                : 0f;

            if (hpPercent > Props.hitPointsPercentThreshold)
                return;

            CompAmmoUser ammoComp = null;
            int curMag = 0;
            int magSize = 0;

            if (TryGetAmmoState(out ammoComp, out int liveCurMag, out int liveMagSize) && liveCurMag > 0)
            {
                curMag = liveCurMag;
                magSize = liveMagSize;
            }
            else
            {
                int nowTick = Find.TickManager != null ? Find.TickManager.TicksGame : 0;
                if (cachedSnapshotTick == nowTick && cachedCurMagCount > 0 && cachedMagSize > 0)
                {
                    curMag = cachedCurMagCount;
                    magSize = cachedMagSize;
                }
            }

            if (magSize < Props.minMagazineSize || curMag <= 0)
                return;

            float ammoRatio = Mathf.Clamp01((float)curMag / magSize);
            if (ammoRatio < Props.minAmmoRatio)
                return;

            float chance = Props.GetCookOffChance(dinfo, totalDamageDealt, ammoRatio, hpPercent, isLethal);
            if (chance <= 0f)
                return;

            if (Rand.Chance(chance))
            {
                StartWick(ammoComp, curMag, magSize, dinfo.Instigator, dinfo.Def?.label ?? "damage");
            }
        }

        public override void CompTick()
        {
            base.CompTick();

            if (parent == null)
                return;

            if (wickTicksLeft > 0)
            {
                wickSustainer?.Maintain();
                wickTicksLeft--;
                if (wickTicksLeft <= 0)
                {
                    DetonateWick();
                }

                return;
            }

            if (cookedOff || !parent.Spawned || Props == null)
                return;

            // Check every 250 ticks (~4.16 seconds) if the turret is actively on fire
            if (!parent.IsHashIntervalTick(250))
                return;

            if (!parent.IsBurning())
                return;

            if (!TryGetAmmoState(out CompAmmoUser ammoComp, out int curMag, out int magSize))
                return;

            if (magSize < Props.minMagazineSize || curMag <= 0)
                return;

            float ammoRatio = Mathf.Clamp01((float)curMag / magSize);
            if (ammoRatio < Props.minAmmoRatio)
                return;

            float hpPercent = parent.MaxHitPoints > 0
                ? Mathf.Clamp01((float)parent.HitPoints / parent.MaxHitPoints)
                : 1f;

            float chance = Props.GetBurningTickCookOffChance(ammoRatio, hpPercent);
            if (chance > 0f && Rand.Chance(chance))
            {
                StartWick(ammoComp, curMag, magSize, null, "fire");
            }
        }

        private bool TryGetAmmoState(out CompAmmoUser ammoComp, out int curMagCount, out int magSize)
        {
            ammoComp = null;
            curMagCount = 0;
            magSize = 0;

            if (parent == null)
                return false;

            Thing gunThing = (parent as Building_TurretGunCE)?.Gun ?? (parent as Building_TurretGun)?.gun ?? parent;
            ammoComp = (gunThing as ThingWithComps)?.TryGetComp<CompAmmoUser>();
            if (ammoComp == null)
                return false;

            magSize = ammoComp.MagSize;
            curMagCount = ammoComp.CurMagCount;
            return magSize > 0;
        }

        private void StartWick(CompAmmoUser ammoComp, int curMag, int magSize, Thing instigator, string causeLabel)
        {
            if (cookedOff || parent == null || !parent.Spawned || Props == null || magSize <= 0 || curMag <= 0)
                return;

            cookedOff = true;
            wickPosition = parent.Position;
            wickAmmoDef = ammoComp?.CurrentAmmo ?? cachedAmmoDef;
            wickCurMag = curMag;
            wickMagSize = magSize;
            wickInstigator = instigator;
            wickCause = causeLabel;
            wickDestroyTurret = Props.destroyTurretOnCookOff;
            wickTicksLeft = Mathf.Max(1, Props.cookOffWickTicks.RandomInRange);

            // Empty the magazine now: the size is captured, and a turret destroyed during the wick must not drop it.
            if (ammoComp != null)
            {
                ammoComp.CurMagCount = 0;
            }

            StartWickVisuals();
        }

        private void StartWickVisuals()
        {
            if (parent == null || !parent.Spawned)
                return;

            SoundDefOf.MetalHitImportant.PlayOneShot(SoundInfo.InMap(parent));
            wickSustainer = SoundDefOf.HissSmall.TrySpawnSustainer(SoundInfo.InMap(parent));
            GenExplosion.NotifyNearbyPawnsOfDangerousExplosive(parent, Props?.damageDef ?? DamageDefOf.Bomb,
                parent.Faction, wickInstigator);
            UpdateWickOverlay();
        }

        private void UpdateWickOverlay()
        {
            if (parent == null || !parent.Spawned)
                return;

            OverlayDrawer drawer = parent.Map.overlayDrawer;
            drawer.Disable(parent, ref overlayBurningWick);
            overlayBurningWick = drawer.Enable(parent, OverlayTypes.BurningWick);
        }

        private void EndWickVisuals(Map map = null)
        {
            wickSustainer?.End();
            wickSustainer = null;

            Map at = map ?? parent?.Map;
            if (at != null && parent != null && parent.Spawned)
            {
                at.overlayDrawer.Disable(parent, ref overlayBurningWick);
            }
        }

        private void DetonateWick()
        {
            if (wickTicksLeft <= 0 && !cookedOff)
                return;

            Map map = parent?.Map ?? cachedMap;
            IntVec3 pos = wickPosition.IsValid ? wickPosition : (parent?.Position ?? cachedPosition);
            int curMag = wickCurMag;
            int magSize = wickMagSize;
            wickTicksLeft = 0;
            EndWickVisuals(map);

            if (map == null || !pos.IsValid || curMag <= 0 || magSize <= 0)
                return;

            ThingDef loadedAmmoDef = wickAmmoDef;
            List<Thing> ignored = wickDestroyTurret || parent == null ? null : new List<Thing> { parent };
            if (parent != null && parent.Destroyed && loadedAmmoDef != null)
            {
                RemoveSpilledAmmoAround(map, pos, loadedAmmoDef, curMag);
            }

            float ammoRatio = Mathf.Clamp01((float)curMag / magSize);
            float scaledRadius = Mathf.Clamp(Props.maxExplosiveRadius * ammoRatio, Props.minExplosiveRadius, Props.maxExplosiveRadius);
            int scaledDamage = Mathf.Max(1, Mathf.RoundToInt(Props.maxDamage * ammoRatio));
            float armorPen = Props.armorPenetration >= 0f ? Props.armorPenetration * ammoRatio : scaledDamage * 0.15f;
#pragma warning disable CS0162 // unreachable code in one of the two payloads
            // The blast's penetration is CE's blunt MPa; without CE it becomes vanilla's through the kernel's tuning
            // (Penetration.BluntToVanilla). Backend.IsCE is a constant; the branch declares no local and needs no deeper
            // evaluation stack than the method has (the compiler counts dead code in .maxstack): the CE build is
            // byte-identical.
            if (!Backend.IsCE)
            {
                armorPen = (cachedBluntToVanilla ??= Backend.Type("Combat.Penetration").GetMethod("BluntToVanilla").CreateDelegate<System.Func<float, float>>())(armorPen);
            }
#pragma warning restore CS0162
            DamageDef explosionDamageDef = Props.damageDef ?? DamageDefOf.Bomb;

            MoteMaker.ThrowText(pos.ToVector3Shifted(), map, $"Ammo Cook-Off! ({Mathf.RoundToInt(ammoRatio * 100f)}%)", new Color(1f, 0.45f, 0.1f), 4f);

            if (parent.Faction == Faction.OfPlayer)
            {
                Messages.Message(
                    $"{parent.LabelCap} suffered an internal magazine cook-off ({curMag}/{magSize} rounds, {scaledRadius:F1}m radius)!",
                    new TargetInfo(pos, map),
                    MessageTypeDefOf.NegativeEvent
                );
            }

            AMCLogger.LogTurretAmmo(
                $"[COOK-OFF] {parent.LabelCap} @ {pos} cooked off from {wickCause ?? "damage"}! " +
                $"Ammo: {curMag}/{magSize} ({ammoRatio:P0}) | Radius: {scaledRadius:F2}/{Props.maxExplosiveRadius:F2} | Damage: {scaledDamage}/{Props.maxDamage}"
            );

            GenExplosionCE.DoExplosion(
                center: pos,
                map: map,
                radius: scaledRadius,
                damType: explosionDamageDef,
                instigator: wickInstigator ?? parent,
                damAmount: scaledDamage,
                armorPenetration: armorPen,
                explosionSound: null,
                weapon: parent.def,
                projectile: null,
                intendedTarget: null,
                postExplosionSpawnThingDef: null,
                postExplosionSpawnChance: 0f,
                postExplosionSpawnThingCount: 0,
                postExplosionGasType: null,
                applyDamageToExplosionCellsNeighbors: true,
                preExplosionSpawnThingDef: null,
                preExplosionSpawnChance: 0f,
                preExplosionSpawnThingCount: 0,
                chanceToStartFire: Props.chanceToStartFire,
                damageFalloff: Props.damageFalloff,
                height: 0f,
                ignoredThings: ignored
            );

            if (wickDestroyTurret && parent != null && !parent.Destroyed)
            {
                parent.Destroy(DestroyMode.KillFinalize);
            }
        }

        public override void PostDestroy(DestroyMode mode, Map previousMap)
        {
            if (wickTicksLeft > 0)
            {
                DetonateWick();
            }

            EndWickVisuals(previousMap);
            base.PostDestroy(mode, previousMap);
        }

        public override void PostDeSpawn(Map map, DestroyMode mode)
        {
            EndWickVisuals(map);
            base.PostDeSpawn(map, mode);
        }

        public override string CompInspectStringExtra()
        {
            return wickTicksLeft > 0 ? "AMC_CookOffWickBurning".Translate() : null;
        }

        private static void RemoveSpilledAmmoAround(Map map, IntVec3 center, ThingDef ammoDef, int maxToRemove)
        {
            int remaining = maxToRemove;
            foreach (IntVec3 cell in GenRadial.RadialCellsAround(center, 2f, true))
            {
                if (!cell.InBounds(map)) continue;
                List<Thing> thingList = cell.GetThingList(map);
                for (int i = thingList.Count - 1; i >= 0 && remaining > 0; i--)
                {
                    Thing t = thingList[i];
                    if (t != null && !t.Destroyed && t.def == ammoDef)
                    {
                        if (t.stackCount <= remaining)
                        {
                            remaining -= t.stackCount;
                            t.Destroy(DestroyMode.Vanish);
                        }
                        else
                        {
                            t.stackCount -= remaining;
                            remaining = 0;
                        }
                    }
                }
                if (remaining <= 0) break;
            }
        }
    }
}
