using System.Runtime.CompilerServices;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Standalone payload only (applied by the shared <c>PatchAll</c>). AMC's explosions (the ones
    /// <see cref="GenExplosionCE.DoExplosion"/> makes: its shells', its comps', its cook-offs') meet vanilla's Wall as
    /// Combat Extended has it. Combat Extended removes the Wall's <c>damageMultipliers</c> (vanilla: Bomb ×2, Thump ×2),
    /// so a shell's blast deals a wall half of what it deals without CE; vanilla's Wall def is left as it is (other mods'
    /// explosions, and vanilla's, keep the ×2). A postfix on <see cref="Explosion.GetDamageAmountAt"/>: at a cell held by
    /// vanilla's Wall, an AMC explosion's damage is scaled by <see cref="Penetration.ExplosionWallFactor"/> (the tuning's
    /// <c>explosionWallMultiplier</c>, 1, in place of the wall's own entry for the explosion's damage def), before the game
    /// applies the wall's own multiplier. Only full-fill things and what stands above them are damaged in a wall's cell
    /// (vanilla's <c>ExplosionAffectCell</c>), so the factor reaches the wall alone.
    /// The mark is held in memory: an explosion saved mid-way (it lasts a few ticks) is vanilla's after a load.
    /// Fail-safe as <see cref="AvoidGridLongRange"/>: <see cref="Prepare"/> checks the target first.
    /// </summary>
    [HarmonyPatch(typeof(Explosion), nameof(Explosion.GetDamageAmountAt))]
    public static class KernelExplosions
    {
        private static readonly ConditionalWeakTable<Explosion, object> Marked = new ConditionalWeakTable<Explosion, object>();

        /// <summary>False (with one warning) when the target method is gone, so Harmony skips this class.</summary>
        public static bool Prepare()
        {
            if (AccessTools.DeclaredMethod(typeof(Explosion), nameof(Explosion.GetDamageAmountAt)) != null) return true;
            Log.Warning("[AMC] Standalone: Explosion.GetDamageAmountAt not found; AMC's explosions deal vanilla's damage to walls.");
            return false;
        }

        /// <summary>True when <paramref name="explosion"/> was made by <see cref="GenExplosionCE.DoExplosion"/>.</summary>
        public static bool IsKernel(Explosion explosion) => explosion != null && Marked.TryGetValue(explosion, out _);

        /// <summary>
        /// Marks the explosion vanilla's <see cref="GenExplosion.DoExplosion"/> has just spawned at <paramref name="center"/>
        /// with <paramref name="radius"/> and <paramref name="damType"/>: the newest unmarked one there (the method returns
        /// nothing; its cells are affected on later ticks).
        /// </summary>
        public static void MarkNewest(IntVec3 center, Map map, float radius, DamageDef damType)
        {
            Explosion newest = null;
            var list = map.thingGrid.ThingsListAtFast(center);
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i] is Explosion e && !IsKernel(e) && e.damType == damType && e.radius == radius
                    && (newest == null || e.thingIDNumber > newest.thingIDNumber))
                {
                    newest = e;
                }
            }

            if (newest != null)
            {
                Marked.Add(newest, null);
            }
        }

        public static void Postfix(Explosion __instance, IntVec3 c, ref int __result)
        {
            if (__result <= 0 || !IsKernel(__instance))
            {
                return;
            }

            Map map = __instance.Map;
            if (map == null || !c.InBounds(map))
            {
                return;
            }

            Building wall = c.GetEdifice(map);
            if (wall == null || wall.def != ThingDefOf.Wall)
            {
                return;
            }

            float factor = Penetration.ExplosionWallFactor(OwnMultiplier(wall.def, __instance.damType));
            if (factor != 1f)
            {
                __result = UnityEngine.Mathf.Max(1, GenMath.RoundRandom(__result * factor));
            }
        }

        // The thing def's own damageMultipliers for the damage def (Thing.TakeDamage applies every matching entry), or 0
        // when it has none.
        private static float OwnMultiplier(ThingDef def, DamageDef damType)
        {
            var list = def.damageMultipliers;
            if (list == null)
            {
                return 0f;
            }

            float own = 1f;
            bool any = false;
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i].damageDef == damType)
                {
                    own *= list[i].multiplier;
                    any = true;
                }
            }

            return any ? own : 0f;
        }
    }
}
