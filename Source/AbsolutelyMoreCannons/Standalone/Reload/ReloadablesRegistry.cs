using System;
using System.Collections.Generic;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Fast per-map registry of spawned Standalone <see cref="Building_TurretGunCE"/> and
    /// <see cref="Building_AutoloaderCE"/> instances so hauling scans avoid enumerating every player building on
    /// large colonies (<c>TODO 39</c>) and <see cref="MapComponent_CIWSRaidTracker"/> knows immediately when
    /// player CIWS turrets exist on a map.
    /// </summary>
    public static class ReloadablesRegistry
    {
        private static Game trackedGame;
        private static readonly Dictionary<int, List<Building_TurretGunCE>> turretsByMap = new Dictionary<int, List<Building_TurretGunCE>>();
        private static readonly Dictionary<int, List<Building_AutoloaderCE>> autoloadersByMap = new Dictionary<int, List<Building_AutoloaderCE>>();

        private static void EnsureCurrentGame()
        {
            Game game = Current.Game;
            if (!ReferenceEquals(game, trackedGame))
            {
                turretsByMap.Clear();
                autoloadersByMap.Clear();
                trackedGame = game;
            }
        }

        private static void RegisterThing<T>(Dictionary<int, List<T>> byMap, T thing, Map map) where T : Thing
        {
            EnsureCurrentGame();
            if (thing == null || map == null)
            {
                return;
            }

            if (!byMap.TryGetValue(map.uniqueID, out List<T> list))
            {
                list = new List<T>(8);
                byMap[map.uniqueID] = list;
            }

            if (!list.Contains(thing))
            {
                list.Add(thing);
            }
        }

        private static void UnregisterThing<T>(Dictionary<int, List<T>> byMap, T thing, Map map) where T : Thing
        {
            EnsureCurrentGame();
            if (thing == null)
            {
                return;
            }

            if (map != null && byMap.TryGetValue(map.uniqueID, out List<T> list))
            {
                list.Remove(thing);
                return;
            }

            foreach (List<T> anyList in byMap.Values)
            {
                anyList.Remove(thing);
            }
        }

        public static void Register(Building_TurretGunCE turret, Map map) => RegisterThing(turretsByMap, turret, map);

        public static void Unregister(Building_TurretGunCE turret, Map map) => UnregisterThing(turretsByMap, turret, map);

        public static void Register(Building_AutoloaderCE autoloader, Map map) => RegisterThing(autoloadersByMap, autoloader, map);

        public static void Unregister(Building_AutoloaderCE autoloader, Map map) => UnregisterThing(autoloadersByMap, autoloader, map);

        public static bool HasAnyPlayerCiwsOnMap(Map map)
        {
            EnsureCurrentGame();
            if (map == null || !turretsByMap.TryGetValue(map.uniqueID, out List<Building_TurretGunCE> list) || list.Count == 0)
            {
                return false;
            }

            Faction playerFaction = Faction.OfPlayer;
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i] is Building_CIWS_CE ciws && ciws.Spawned && ciws.Map == map && ciws.Faction == playerFaction)
                {
                    return true;
                }
            }

            return false;
        }

        public static bool AnyPlayerTurretCandidate(Map map, bool requireNeedsReloadAndAmmo)
        {
            EnsureCurrentGame();
            if (map == null || !turretsByMap.TryGetValue(map.uniqueID, out List<Building_TurretGunCE> list) || list.Count == 0)
            {
                return false;
            }

            Faction playerFaction = Faction.OfPlayer;
            for (int i = 0; i < list.Count; i++)
            {
                Building_TurretGunCE t = list[i];
                if (t == null || !t.Spawned || t.Map != map || t.Faction != playerFaction)
                {
                    continue;
                }

                if (!requireNeedsReloadAndAmmo)
                {
                    return true;
                }

                if (!t.isReloading && ReloadUtility.NeedsReload(t) && t.CompAmmo?.SelectedAmmo != null
                    && map.listerThings.ThingsOfDef(t.CompAmmo.SelectedAmmo).Count > 0)
                {
                    return true;
                }
            }

            return false;
        }

        public static bool AnyPlayerAutoloaderCandidate(Map map, bool requireNeedsReloadAndAmmo)
        {
            EnsureCurrentGame();
            if (map == null || !autoloadersByMap.TryGetValue(map.uniqueID, out List<Building_AutoloaderCE> list) || list.Count == 0)
            {
                return false;
            }

            Faction playerFaction = Faction.OfPlayer;
            for (int i = 0; i < list.Count; i++)
            {
                Building_AutoloaderCE a = list[i];
                if (a == null || !a.Spawned || a.Map != map || a.Faction != playerFaction)
                {
                    continue;
                }

                if (!requireNeedsReloadAndAmmo)
                {
                    return true;
                }

                CompAmmoUser store = a.CompAmmoUser;
                if (!a.Feeding && !a.isReloading && store != null && store.MissingToFullMagazine > 0
                    && store.SelectedAmmo != null && map.listerThings.ThingsOfDef(store.SelectedAmmo).Count > 0)
                {
                    return true;
                }
            }

            return false;
        }

        public static IEnumerable<Thing> TurretThingsOnMap(Map map)
        {
            EnsureCurrentGame();
            if (map == null || !turretsByMap.TryGetValue(map.uniqueID, out List<Building_TurretGunCE> list) || list.Count == 0)
            {
                return Array.Empty<Thing>();
            }

            Faction playerFaction = Faction.OfPlayer;
            var result = new List<Thing>(list.Count);
            for (int i = 0; i < list.Count; i++)
            {
                Building_TurretGunCE t = list[i];
                if (t != null && t.Spawned && t.Map == map && t.Faction == playerFaction)
                {
                    result.Add(t);
                }
            }
            return result;
        }

        public static IEnumerable<Thing> AutoloaderThingsOnMap(Map map)
        {
            EnsureCurrentGame();
            if (map == null || !autoloadersByMap.TryGetValue(map.uniqueID, out List<Building_AutoloaderCE> list) || list.Count == 0)
            {
                return Array.Empty<Thing>();
            }

            Faction playerFaction = Faction.OfPlayer;
            var result = new List<Thing>(list.Count);
            for (int i = 0; i < list.Count; i++)
            {
                Building_AutoloaderCE a = list[i];
                if (a != null && a.Spawned && a.Map == map && a.Faction == playerFaction)
                {
                    result.Add(a);
                }
            }
            return result;
        }
    }
}
