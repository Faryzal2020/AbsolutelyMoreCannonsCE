using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Cross-map shelling targeting, validation, coordinate conversion, confirmation dialog, and multi-turret ordering
    /// for indirect turrets in Standalone mode.
    /// </summary>
    public static class ShellingOrderUtility
    {
        public const string AttackWorldTileIconPath = "UI/Buttons/AMC_AttackWorldTile";

        public static Texture2D AttackWorldTileIcon =>
            ContentFinder<Texture2D>.Get(AttackWorldTileIconPath, reportFailure: true) ?? AMCTextures.Missing;

        /// <summary>Returns the loaded/selected projectile's <see cref="TravelingShellProperties"/> for indirect turrets, or null.</summary>
        public static TravelingShellProperties ShellingPropsOf(Building_TurretGunCE turret)
        {
            if (turret == null || !(turret.AttackVerb is Verb_ShootMortarCE verb))
            {
                return null;
            }

            return (verb.Projectile?.projectile as ProjectilePropertiesCE)?.shellingProps;
        }

        /// <summary>Whether the turret should display the "Attack world tile" gizmo.</summary>
        public static bool CanShowWorldShellingGizmo(Building_TurretGunCE turret)
        {
            if (turret == null || !turret.Spawned || turret.Faction != Faction.OfPlayer)
            {
                return false;
            }

            TravelingShellProperties sp = ShellingPropsOf(turret);
            return sp != null && sp.range > 0f;
        }

        /// <summary>Tile traversal distance between two tiles on the same planet layer, or -1 if unreachable.</summary>
        public static int GetTileDistance(PlanetTile from, PlanetTile to)
        {
            if (!from.Valid || !to.Valid || from.Layer != to.Layer || Find.WorldGrid == null)
            {
                return -1;
            }

            if (from == to)
            {
                return 0;
            }

            int dist = Find.WorldGrid.TraversalDistanceBetween(from, to, passImpassable: true, maxDist: int.MaxValue, canTraverseLayers: false);
            return dist >= int.MaxValue / 2 ? -1 : dist;
        }

        /// <summary>Whether <paramref name="wo"/> can be targeted by player cross-map shelling.</summary>
        public static bool IsTargetableWorldObject(WorldObject wo)
        {
            if (wo == null || wo.Destroyed)
            {
                return false;
            }

            if (wo is Caravan || wo is DestroyedSettlement || wo is AbandonedSettlement || wo is TravelingShell || wo is TravellingTransporters)
            {
                return false;
            }

            if (Faction.OfPlayer != null && wo.Faction == Faction.OfPlayer)
            {
                return false;
            }

            if (wo is MapParent mp && mp.HasMap)
            {
                return true;
            }

            return wo is Settlement || wo is Site || wo is PeaceTalks;
        }

        /// <summary>Resolves the concrete targetable world object represented by <paramref name="target"/>.</summary>
        public static WorldObject ResolveTargetWorldObject(GlobalTargetInfo target)
        {
            if (target.HasWorldObject && IsTargetableWorldObject(target.WorldObject))
            {
                return target.WorldObject;
            }

            if (!target.Tile.Valid || Find.WorldObjects == null)
            {
                return null;
            }

            WorldObject fallback = null;
            foreach (WorldObject wo in Find.WorldObjects.ObjectsAt(target.Tile))
            {
                if (!IsTargetableWorldObject(wo))
                {
                    continue;
                }

                if (wo is MapParent mp && mp.HasMap)
                {
                    return wo;
                }

                if (fallback == null)
                {
                    fallback = wo;
                }
            }

            return fallback;
        }

        /// <summary>Validates a potential world shelling target from <paramref name="originTile"/> against range and target rules.</summary>
        public static bool IsValidShellingTarget(PlanetTile originTile, GlobalTargetInfo target, float maxRangeRaw, out string failReason)
        {
            if (!originTile.Valid || !target.IsValid || !target.Tile.Valid)
            {
                failReason = "AMC_Standalone_WorldTargetInvalid".Translate();
                return false;
            }

            if (target.Tile == originTile)
            {
                failReason = "AMC_Standalone_WorldTargetOwnTile".Translate();
                return false;
            }

            if (target.Tile.Layer != originTile.Layer)
            {
                failReason = "AMC_Standalone_WorldTargetOtherLayer".Translate();
                return false;
            }

            WorldObject wo = ResolveTargetWorldObject(target);
            if (wo == null)
            {
                failReason = "AMC_Standalone_WorldTargetInvalid".Translate();
                return false;
            }

            int maxRange = ShellingRules.MaxRangeTiles(maxRangeRaw);
            int dist = GetTileDistance(originTile, target.Tile);
            if (dist <= 0)
            {
                failReason = "AMC_Standalone_WorldTargetInvalid".Translate();
                return false;
            }

            if (dist > maxRange)
            {
                failReason = "AMC_Standalone_WorldTargetOutOfRange".Translate(dist, maxRange);
                return false;
            }

            failReason = null;
            return true;
        }

        /// <summary>True when <paramref name="map"/> currently contains player-controlled pawns (allows cell-level spotting).</summary>
        public static bool MapHasPlayerPawns(Map map)
        {
            if (map?.mapPawns == null)
            {
                return false;
            }

            if (map.mapPawns.FreeColonistsSpawnedCount > 0)
            {
                return true;
            }

            return Faction.OfPlayer != null && (map.mapPawns.SpawnedPawnsInFaction(Faction.OfPlayer)?.Count ?? 0) > 0;
        }

        /// <summary>Opens the world map targeter with a range ring to order one or more selected indirect turrets.</summary>
        public static void BeginWorldTargeting(Building_TurretGunCE primaryTurret)
        {
            if (primaryTurret == null || !primaryTurret.Spawned || primaryTurret.Map == null)
            {
                return;
            }

            TravelingShellProperties sp = ShellingPropsOf(primaryTurret);
            if (sp == null || sp.range <= 0f)
            {
                return;
            }

            PlanetTile originTile = primaryTurret.Map.Tile;
            int maxRange = ShellingRules.MaxRangeTiles(sp.range);
            CameraJumper.TryShowWorld();
            Find.WorldCameraDriver?.JumpTo(originTile);
            Texture2D icon = AttackWorldTileIcon;
            Find.WorldTargeter.BeginTargeting(
                action: t =>
                {
                    if (!IsValidShellingTarget(originTile, t, sp.range, out string reason))
                    {
                        Messages.Message(reason, MessageTypeDefOf.RejectInput, historical: false);
                        return false;
                    }

                    WorldObject wo = ResolveTargetWorldObject(t);
                    if (wo is MapParent mp && mp.HasMap && mp.Map != null && MapHasPlayerPawns(mp.Map))
                    {
                        Current.Game.CurrentMap = mp.Map;
                        CameraJumper.TryHideWorld();
                        Messages.Message("AMC_Standalone_WorldTargetPickCell".Translate(), MessageTypeDefOf.NeutralEvent, historical: false);
                        Find.Targeter.BeginTargeting(
                            TargetingParameters.ForCell(),
                            action: cellTarget => ConfirmAndOrder(primaryTurret, wo, cellTarget.Cell),
                            highlightAction: null,
                            targetValidator: lt => lt.IsValid && lt.Cell.InBounds(mp.Map) && !lt.Cell.Roofed(mp.Map),
                            caster: null,
                            actionWhenFinished: null,
                            mouseAttachment: icon,
                            playSoundOnAction: true);
                        return true;
                    }

                    ConfirmAndOrder(primaryTurret, wo, null);
                    return true;
                },
                canTargetTiles: true,
                mouseAttachment: icon,
                closeWorldTabWhenFinished: true,
                onUpdate: () => GenDraw.DrawWorldRadiusRing(originTile, maxRange),
                extraLabelGetter: t =>
                {
                    if (!t.IsValid || !t.Tile.Valid)
                    {
                        return string.Empty;
                    }

                    if (IsValidShellingTarget(originTile, t, sp.range, out string reason))
                    {
                        return "AMC_Standalone_WorldTargetDistance".Translate(GetTileDistance(originTile, t.Tile), maxRange);
                    }

                    return reason;
                },
                canSelectTarget: t => IsValidShellingTarget(originTile, t, sp.range, out _),
                originForClosest: originTile,
                showCancelButton: true);
        }

        private static void ConfirmAndOrder(Building_TurretGunCE primaryTurret, WorldObject wo, IntVec3? localCell)
        {
            if (wo == null || wo.Destroyed)
            {
                return;
            }

            Faction f = wo.Faction;
            if (f != null && !f.IsPlayer && !f.HostileTo(Faction.OfPlayer))
            {
                Find.WindowStack.Add(Dialog_MessageBox.CreateConfirmation(
                    "AMC_Standalone_WorldTargetConfirmNonHostile".Translate(wo.LabelCap, f.Name),
                    () => OrderSelectedTurrets(primaryTurret, new GlobalTargetInfo(wo), localCell),
                    destructive: true));
                return;
            }

            OrderSelectedTurrets(primaryTurret, new GlobalTargetInfo(wo), localCell);
        }

        /// <summary>Orders all selected indirect turrets on <paramref name="primaryTurret"/>'s map onto <paramref name="target"/>.</summary>
        public static void OrderSelectedTurrets(Building_TurretGunCE primaryTurret, GlobalTargetInfo target, IntVec3? localCell)
        {
            if (primaryTurret == null || !primaryTurret.Spawned)
            {
                return;
            }

            var turrets = new List<Building_TurretGunCE> { primaryTurret };
            if (Find.Selector != null)
            {
                List<object> selected = Find.Selector.SelectedObjects;
                for (int i = 0; i < selected.Count; i++)
                {
                    if (selected[i] is Building_TurretGunCE other && other != primaryTurret && other.Spawned && other.Map == primaryTurret.Map)
                    {
                        turrets.Add(other);
                    }
                }
            }

            for (int i = 0; i < turrets.Count; i++)
            {
                turrets[i].TryOrderAttackWorldTile(target, localCell);
            }
        }

        /// <summary>Converts world-tile heading from <paramref name="from"/> to <paramref name="to"/> into a local flat unit vector.</summary>
        public static Vector3 WorldDirectionToLocal2D(PlanetTile from, PlanetTile to)
        {
            if (!from.Valid || !to.Valid || from == to || Find.WorldGrid == null)
            {
                return Vector3.forward;
            }

            float heading = Find.WorldGrid.GetHeadingFromTo(from, to);
            if (float.IsNaN(heading) || float.IsInfinity(heading))
            {
                return Vector3.forward;
            }

            return new Vector3(Mathf.Sin(heading * Mathf.Deg2Rad), 0f, Mathf.Cos(heading * Mathf.Deg2Rad)).normalized;
        }

        /// <summary>Picks a local in-range cell along the world firing bearing so vanilla aiming and turret rotation point toward the target tile.</summary>
        public static IntVec3 ComputeLocalAimCell(Building_TurretGunCE turret, PlanetTile destTile)
        {
            Vector3 dir = WorldDirectionToLocal2D(turret.Map.Tile, destTile);
            float minR = turret.AttackVerb?.verbProps?.minRange ?? 0f;
            float maxR = turret.AttackVerb?.EffectiveRange ?? 30f;
            float dist = Mathf.Clamp(20f, minR + 2f, Mathf.Max(minR + 2f, maxR - 2f));
            IntVec3 cell = (turret.Position.ToVector3Shifted() + dir * dist).ToIntVec3().ClampInsideMap(turret.Map);
            if (cell == turret.Position)
            {
                int dx = Mathf.Abs(dir.x) >= 0.35f ? (dir.x > 0f ? 1 : -1) : 0;
                int dz = Mathf.Abs(dir.z) >= 0.35f ? (dir.z > 0f ? 1 : -1) : 0;
                if (dx == 0 && dz == 0) dz = 1;
                cell = (turret.Position + new IntVec3(dx, 0, dz)).ClampInsideMap(turret.Map);
            }

            return cell;
        }

        /// <summary>Intersects a ray from <paramref name="start"/> along <paramref name="direction"/> with the map perimeter.</summary>
        public static IntVec3 ComputeMapEdgeCell(Map map, Vector3 start, Vector3 direction)
        {
            if (map == null)
            {
                return IntVec3.Zero;
            }

            float minX = 1f;
            float maxX = Mathf.Max(1f, map.Size.x - 2);
            float minZ = 1f;
            float maxZ = Mathf.Max(1f, map.Size.z - 2);
            float bestT = float.MaxValue;

            if (direction.x > 1e-4f) bestT = Mathf.Min(bestT, (maxX - start.x) / direction.x);
            else if (direction.x < -1e-4f) bestT = Mathf.Min(bestT, (minX - start.x) / direction.x);

            if (direction.z > 1e-4f) bestT = Mathf.Min(bestT, (maxZ - start.z) / direction.z);
            else if (direction.z < -1e-4f) bestT = Mathf.Min(bestT, (minZ - start.z) / direction.z);

            if (bestT == float.MaxValue || bestT < 1f)
            {
                bestT = 1f;
            }

            Vector3 edge = start + direction.Yto0() * bestT;
            return new IntVec3(
                Mathf.Clamp(Mathf.RoundToInt(edge.x), 0, map.Size.x - 1),
                0,
                Mathf.Clamp(Mathf.RoundToInt(edge.z), 0, map.Size.z - 1));
        }

        /// <summary>Clears world-shelling orders on every player turret currently targeting <paramref name="target"/>.</summary>
        public static void ClearTurretsTargeting(WorldObject target)
        {
            if (target == null || Find.Maps == null)
            {
                return;
            }

            List<Map> maps = Find.Maps;
            for (int m = 0; m < maps.Count; m++)
            {
                Map map = maps[m];
                IEnumerable<Building_TurretGunCE> enumerable = map?.listerBuildings?.AllBuildingsColonistOfClass<Building_TurretGunCE>();
                if (enumerable == null)
                {
                    continue;
                }

                var turrets = new List<Building_TurretGunCE>(enumerable);
                for (int i = 0; i < turrets.Count; i++)
                {
                    Building_TurretGunCE turret = turrets[i];
                    if (!turret.HasWorldTarget)
                    {
                        continue;
                    }

                    bool sameObject = turret.WorldTarget.WorldObject == target;
                    bool goneAtTile = target.Tile.Valid && turret.WorldTarget.Tile == target.Tile && ResolveTargetWorldObject(new GlobalTargetInfo(target.Tile)) == null;
                    if (sameObject || goneAtTile)
                    {
                        turret.ClearWorldTarget(clearForced: true);
                    }
                }
            }
        }
    }
}
