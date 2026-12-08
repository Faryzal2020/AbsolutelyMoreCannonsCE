using System;
using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Lets a thing be shot down by a close-in weapon.</summary>
    public class CompCIWSImpactHandler : ThingComp
    {
    }

    /// <summary>Lets a projectile be shot down by a close-in weapon.</summary>
    public class CompCIWSImpactHandler_Projectile : CompCIWSImpactHandler
    {
    }

    /// <summary>
    /// Tracks hit points of incoming hostile skyfallers (drop pods, shuttles) per <see cref="Current.Game"/> session
    /// without requiring XML edits to vanilla <see cref="Skyfaller"/> defs.
    /// </summary>
    internal static class CIWSSkyfallerHealth
    {
        private static Game lastGame;
        private static readonly Dictionary<int, float> remainingHp = new Dictionary<int, float>();
        private static readonly Dictionary<int, System.WeakReference<Skyfaller>> owners = new Dictionary<int, System.WeakReference<Skyfaller>>();

        private static void EnsureCurrentGame()
        {
            Game game = Current.Game;
            if (!ReferenceEquals(game, lastGame))
            {
                remainingHp.Clear();
                owners.Clear();
                lastGame = game;
            }
        }

        private static bool IsSameSkyfaller(int id, Skyfaller sf) =>
            sf != null
            && owners.TryGetValue(id, out System.WeakReference<Skyfaller> wr)
            && wr.TryGetTarget(out Skyfaller owner)
            && ReferenceEquals(owner, sf);

        public static bool IsShuttle(Skyfaller sf) =>
            sf?.def?.defName != null && sf.def.defName.IndexOf("Shuttle", StringComparison.OrdinalIgnoreCase) >= 0;

        /// <summary>
        /// Applies <paramref name="damage"/> to <paramref name="sf"/> and sets <paramref name="destroyed"/> true when
        /// its tracked HP reaches 0 or below.
        /// </summary>
        public static void ApplyDamage(Skyfaller sf, float damage, out bool destroyed)
        {
            destroyed = false;
            if (sf == null || sf.Destroyed || !sf.Spawned)
            {
                return;
            }

            EnsureCurrentGame();
            int id = sf.thingIDNumber;
            if (!IsSameSkyfaller(id, sf) || !remainingHp.TryGetValue(id, out float hp))
            {
                hp = CIWSRules.SkyfallerBaseHitPoints(IsShuttle(sf));
                owners[id] = new System.WeakReference<Skyfaller>(sf);
            }

            hp -= damage;
            if (hp <= 0f)
            {
                remainingHp.Remove(id);
                owners.Remove(id);
                destroyed = true;
                return;
            }

            remainingHp[id] = hp;
        }

        public static void Clear(Skyfaller sf)
        {
            if (sf == null)
            {
                return;
            }

            remainingHp.Remove(sf.thingIDNumber);
            owners.Remove(sf.thingIDNumber);
        }
    }
}
