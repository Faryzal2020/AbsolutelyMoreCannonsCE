using System;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using RimWorld.Planet;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// World-map artillery projectile (<c>AMC_TravelingShell</c>) flying between tiles at <see cref="tilesPerTick"/> and
    /// delivering either a loaded-map incoming overhead shell or unloaded world-object damage on arrival.
    /// </summary>
    public class TravelingShell : WorldObject
    {
        public PlanetTile startingTile = PlanetTile.Invalid;
        public PlanetTile destinationTile = PlanetTile.Invalid;
        public int distanceInTiles;
        public float distanceTraveled;
        public float tilesPerTick = 0.2f;
        public GlobalTargetInfo globalTarget = GlobalTargetInfo.Invalid;
        public PlanetTile globalSourceTile = PlanetTile.Invalid;
        public IntVec3 targetCell = IntVec3.Invalid;
        public ThingDef shellDef;
        public ThingDef equipmentDef;
        public Thing launcher;
        public Faction launchFaction;
        public float circularError;
        public bool isCounterBattery;

        protected override int UpdateRateTicks => 1;

        public float Progress => ShellingRules.FlightProgress(distanceTraveled, distanceInTiles);

        public override Vector3 DrawPos
        {
            get
            {
                if (Find.WorldGrid == null || !startingTile.Valid || !destinationTile.Valid)
                {
                    return base.DrawPos;
                }

                Vector3 a = Find.WorldGrid.GetTileCenter(startingTile);
                Vector3 b = Find.WorldGrid.GetTileCenter(destinationTile);
                return Vector3.Slerp(a, b, Progress);
            }
        }

        public override void Draw()
        {
            if (Material != null && Find.WorldGrid != null)
            {
                WorldRendererUtility.DrawQuadTangentialToPlanet(
                    DrawPos,
                    0.7f * Find.WorldGrid.AverageTileSize,
                    0.015f,
                    Material,
                    rotationAngle: 0f,
                    counterClockwise: false,
                    useSkyboxLayer: false,
                    propertyBlock: null);
            }
        }

        public override string GetInspectString()
        {
            string targetLabel = globalTarget.IsValid ? globalTarget.Label : destinationTile.ToString();
            float remaining = Mathf.Max(0f, distanceInTiles - distanceTraveled);
            return "AMC_Standalone_TravelingShellInspect".Translate(targetLabel, remaining.ToString("F1"));
        }

        /// <summary>Spawns and registers an <c>AMC_TravelingShell</c> world object in flight.</summary>
        public static TravelingShell Spawn(
            ThingDef shellDef,
            ThingDef equipmentDef,
            Thing launcher,
            Faction launchFaction,
            PlanetTile startTile,
            GlobalTargetInfo target,
            IntVec3 targetCell,
            float circularError,
            bool isCounterBattery = false)
        {
            if (Find.WorldObjects == null || shellDef == null || !startTile.Valid || !target.IsValid || !target.Tile.Valid)
            {
                return null;
            }

            WorldObjectDef def = DefDatabase<WorldObjectDef>.GetNamedSilentFail("AMC_TravelingShell");
            if (def == null)
            {
                return null;
            }

            var shell = WorldObjectMaker.MakeWorldObject(def) as TravelingShell;
            if (shell == null)
            {
                return null;
            }

            TravelingShellProperties sp = (shellDef.projectile as ProjectilePropertiesCE)?.shellingProps;
            float speed = sp != null && sp.tilesPerTick > 0f ? sp.tilesPerTick : 0.2f;
            int dist = ShellingOrderUtility.GetTileDistance(startTile, target.Tile);
            if (dist < 1)
            {
                dist = 1;
            }

            shell.startingTile = startTile;
            shell.destinationTile = target.Tile;
            shell.distanceInTiles = dist;
            shell.distanceTraveled = 0f;
            shell.tilesPerTick = speed;
            shell.globalTarget = target;
            shell.globalSourceTile = startTile;
            shell.targetCell = targetCell;
            shell.shellDef = shellDef;
            shell.equipmentDef = equipmentDef;
            shell.launcher = launcher;
            shell.launchFaction = launchFaction;
            shell.circularError = circularError;
            shell.isCounterBattery = isCounterBattery;
            shell.Tile = startTile;
            shell.SetFaction(launchFaction);
            Find.WorldObjects.Add(shell);
            return shell;
        }

        protected override void TickInterval(int delta)
        {
            base.TickInterval(delta);
            if (Destroyed)
            {
                return;
            }

            if (shellDef == null || !startingTile.Valid || !destinationTile.Valid)
            {
                Destroy();
                return;
            }

            distanceTraveled += tilesPerTick * delta;
            if (distanceTraveled >= distanceInTiles)
            {
                Arrive();
            }
        }

        private void Arrive()
        {
            WorldObject wo = globalTarget.HasWorldObject && !globalTarget.WorldObject.Destroyed
                ? globalTarget.WorldObject
                : ShellingOrderUtility.ResolveTargetWorldObject(new GlobalTargetInfo(destinationTile));

            if (wo == null && Find.WorldObjects != null && destinationTile.Valid)
            {
                wo = Find.WorldObjects.MapParentAt(destinationTile);
            }

            if (wo is MapParent mp && mp.HasMap && mp.Map != null)
            {
                ArriveOnLoadedMap(mp.Map, wo);
            }
            else if (wo != null && !wo.Destroyed)
            {
                if (!isCounterBattery)
                {
                    wo.GetComponent<WorldObjectHostilityComp>()?.Notify_ShellArrived(launchFaction, globalSourceTile, shellDef);
                }

                wo.GetComponent<WorldObjectHealthComp>()?.ApplyShellDamage(shellDef, launchFaction, globalSourceTile);
            }

            if (!Destroyed)
            {
                Destroy();
            }
        }

        private void ArriveOnLoadedMap(Map map, WorldObject targetWorldObject)
        {
            if (map == null || shellDef == null)
            {
                return;
            }

            TravelingShellProperties sp = (shellDef.projectile as ProjectilePropertiesCE)?.shellingProps;
            float maxRange = sp?.range ?? 30f;
            IntVec3 landing = PickLandingCell(map, maxRange);

            Vector3 worldDir = ShellingOrderUtility.WorldDirectionToLocal2D(startingTile, destinationTile);
            IntVec3 entry = ShellingOrderUtility.ComputeMapEdgeCell(map, landing.ToVector3Shifted(), -worldDir);
            Thing spawned = GenSpawn.Spawn(shellDef, entry, map);
            var intended = new LocalTargetInfo(landing);

            if (spawned is ProjectileCE proj)
            {
                proj.LaunchIncomingWorldShell(
                    launcher,
                    launchFaction,
                    equipmentDef,
                    entry.ToVector3Shifted(),
                    landing.ToVector3Shifted(),
                    intended);
            }
            else if (spawned is Projectile vanillaProj)
            {
                vanillaProj.Launch(
                    launcher,
                    entry.ToVector3Shifted(),
                    intended,
                    intended,
                    ProjectileHitFlags.All,
                    preventFriendlyFire: false,
                    equipment: null);
            }

            if (!isCounterBattery && targetWorldObject != null && !targetWorldObject.Destroyed)
            {
                targetWorldObject.GetComponent<WorldObjectHostilityComp>()?.Notify_ShellArrived(launchFaction, globalSourceTile, shellDef);
            }
        }

        private IntVec3 PickLandingCell(Map map, float maxRange)
        {
            int maxX = Mathf.Max(2, map.Size.x - 3);
            int maxZ = Mathf.Max(2, map.Size.z - 3);

            if (targetCell.IsValid && targetCell.InBounds(map))
            {
                float radius = ShellingRules.WorldScatterRadius(circularError, distanceInTiles, maxRange);
                (float dx, float dz) = CombatMath.PointInUnitDisc(Rand.Value, Rand.Value);
                Vector3 shifted = targetCell.ToVector3Shifted() + new Vector3(dx * radius, 0f, dz * radius);
                return new IntVec3(
                    Mathf.Clamp(Mathf.RoundToInt(shifted.x), 2, maxX),
                    0,
                    Mathf.Clamp(Mathf.RoundToInt(shifted.z), 2, maxZ));
            }

            float spread = 0.35f * Mathf.Min(map.Size.x, map.Size.z);
            for (int attempt = 0; attempt < 30; attempt++)
            {
                // Average of two uniforms gives a triangular distribution weighted toward the map centre.
                float ux = (Rand.Value - Rand.Value) * spread;
                float uz = (Rand.Value - Rand.Value) * spread;
                var candidate = new IntVec3(
                    Mathf.Clamp(Mathf.RoundToInt(map.Center.x + ux), 2, maxX),
                    0,
                    Mathf.Clamp(Mathf.RoundToInt(map.Center.z + uz), 2, maxZ));
                RoofDef roof = map.roofGrid?.RoofAt(candidate);
                if (roof == null || !roof.isThickRoof)
                {
                    return candidate;
                }
            }

            if (CellFinderLoose.TryFindRandomNotEdgeCellWith(10, c => !c.Roofed(map), map, out IntVec3 fallback))
            {
                return fallback;
            }

            return map.Center;
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref startingTile, "startingTile", PlanetTile.Invalid);
            Scribe_Values.Look(ref destinationTile, "destinationTile", PlanetTile.Invalid);
            Scribe_Values.Look(ref distanceInTiles, "distanceInTiles");
            Scribe_Values.Look(ref distanceTraveled, "distanceTraveled");
            Scribe_Values.Look(ref tilesPerTick, "tilesPerTick", 0.2f);
            Scribe_TargetInfo.Look(ref globalTarget, "globalTarget");
            Scribe_Values.Look(ref globalSourceTile, "globalSourceTile", PlanetTile.Invalid);
            Scribe_Values.Look(ref targetCell, "targetCell", IntVec3.Invalid);
            Scribe_Defs.Look(ref shellDef, "shellDef");
            Scribe_Defs.Look(ref equipmentDef, "equipmentDef");
            Scribe_References.Look(ref launcher, "launcher", saveDestroyedThings: false);
            Scribe_References.Look(ref launchFaction, "launchFaction");
            Scribe_Values.Look(ref circularError, "circularError");
            Scribe_Values.Look(ref isCounterBattery, "isCounterBattery");
        }
    }
}
