using System.Runtime.CompilerServices;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Standalone payload only (applied by the shared <c>PatchAll</c>). AMC's explosions (the ones
    /// <see cref="GenExplosionCE.DoExplosion"/> makes: its shells', its comps', its cook-offs') damage buildings as Combat
    /// Extended's do, through two XML values of CE's that vanilla's defs do not have (vanilla's defs are left as they are,
    /// so other mods' explosions, and vanilla's, keep vanilla's values):
    /// <list type="bullet">
    /// <item>CE removes vanilla's Wall's <c>damageMultipliers</c> (Bomb ×2, Thump ×2): at vanilla's Wall the tuning's
    /// <c>explosionWallMultiplier</c> (1) stands in place of the wall's own entry (<see cref="Penetration.ExplosionWallFactor"/>);</item>
    /// <item>CE gives vanilla's Bullet damage def a <c>buildingDamageFactor</c> of 0.25 (every building), which reaches
    /// explosions of that type (AMC's HEAT and SAP shells' own blasts): the tuning's <c>bulletBuildingDamageFactor</c>
    /// (<see cref="Penetration.BuildingFactor"/>), as for the kernel's Bullet hits.</item>
    /// </list>
    /// How: vanilla's damage worker builds each thing's explosion damage in <c>DamageWorker.ExplosionDamageThing</c> from
    /// <see cref="Explosion.GetDamageAmountAt"/>; <see cref="DamageThingPatch"/> records the thing being damaged and
    /// <see cref="Postfix"/> scales the amount for it (<see cref="Penetration.ExplosionThingFactor"/>) before the game
    /// applies the def's own factors. Calls of <c>GetDamageAmountAt</c> for anything else (terrain, effects) are left alone.
    /// The mark is held in memory: an explosion saved mid-way (it lasts a few ticks) is vanilla's after a load.
    /// Fail-safe as <see cref="AvoidGridLongRange"/>: <see cref="Prepare"/> checks the targets first.
    /// </summary>
    [HarmonyPatch(typeof(Explosion), nameof(Explosion.GetDamageAmountAt))]
    public static class KernelExplosions
    {
        private static readonly ConditionalWeakTable<Explosion, object> Marked = new ConditionalWeakTable<Explosion, object>();

        // The explosion and thing DamageWorker.ExplosionDamageThing is damaging (main thread; null outside it).
        [System.ThreadStatic] private static Explosion damaging;
        [System.ThreadStatic] private static Thing damagingThing;

        /// <summary>
        /// False (with one keyed warning, or one keyed error if the check throws: <see cref="PatchGuard"/>) when the target
        /// method, its int result or the inner patch's target is gone or changed, so Harmony skips this class.
        /// </summary>
        public static bool Prepare() => PatchGuard.Check(nameof(KernelExplosions), "AMC's explosions deal vanilla's damage to buildings", () =>
            PatchGuard.One(typeof(Explosion), nameof(Explosion.GetDamageAmountAt), out var m) ?? PatchGuard.Returns(m, typeof(int))
            ?? DamageThingPatch.Missing());

        /// <summary>True when <paramref name="explosion"/> was made by <see cref="GenExplosionCE.DoExplosion"/>.</summary>
        public static bool IsKernel(Explosion explosion)
            => explosion != null
                && (Marked.TryGetValue(explosion, out _)
                    || (explosion.Spawned && explosion.Map?.GetComponent<MapComponent_AMCExplosions>()?.IsMarked(explosion.thingIDNumber) == true));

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
                map.GetComponent<MapComponent_AMCExplosions>()?.Mark(newest.thingIDNumber);
            }
        }

        public static void Postfix(Explosion __instance, IntVec3 c, ref int __result)
        {
            Thing thing = damagingThing;
            if (__result <= 0 || thing == null || damaging != __instance || !IsKernel(__instance))
            {
                return;
            }

            // Combat Extended's falloff is by absolute distance in cells (ExplosionFalloff); vanilla's result already
            // carries vanilla's straight-line falloff, so scale it to CE's curve before the thing factors below.
            float ratio = ExplosionFalloff.Ratio(__instance.Position.DistanceTo(c), __instance.radius);
            if (ratio != 1f)
            {
                __result = UnityEngine.Mathf.Max(1, GenMath.RoundRandom(__result * ratio));
            }

            DamageDef damType = __instance.damType;
            float wallOwn = thing.def == ThingDefOf.Wall ? OwnMultiplier(thing.def, damType) : 0f;
            float factor = Penetration.ExplosionThingFactor(damType == DamageDefOf.Bullet, thing.def.category == ThingCategory.Building, wallOwn);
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

        /// <summary>
        /// Records the explosion and thing vanilla's <c>DamageWorker.ExplosionDamageThing</c> is damaging, for
        /// <see cref="Postfix"/>; cleared when it returns or throws. Vanilla's method only (an attribute patch cannot also
        /// list targets): a damage worker that overrides it without calling it (vanilla's Vaporize) is not covered, and no AMC
        /// explosion uses one (Bomb, BombSuper and Bullet use vanilla's).
        /// </summary>
        [HarmonyPatch(typeof(DamageWorker), "ExplosionDamageThing")]
        public static class DamageThingPatch
        {
            /// <summary>
            /// False (with one warning) when the target method is gone, so Harmony skips this class and the shared
            /// <c>PatchAll</c> goes on (the outer class's <see cref="KernelExplosions.Prepare"/> then skips its own patch too).
            /// </summary>
            public static bool Prepare() => PatchGuard.Check(nameof(DamageThingPatch), "AMC's explosions deal vanilla's damage to buildings", Missing);

            /// <summary>What this patch binds and the game lacks (null: nothing): the method, its explosion and thing.</summary>
            internal static string Missing() =>
                PatchGuard.One(typeof(DamageWorker), "ExplosionDamageThing", out var m) ?? PatchGuard.Param(m, "explosion", typeof(Explosion))
                ?? PatchGuard.Param(m, "t", typeof(Thing));

            // The explosion and the thing are the method's first two arguments (vanilla's names: explosion, t).
            public static void Prefix(Explosion explosion, Thing t, out (Explosion, Thing, bool) __state)
            {
                __state = (damaging, damagingThing, false);
                damaging = explosion;
                damagingThing = t;
                if (KernelExplosions.IsKernel(explosion))
                {
                    __state.Item3 = true;
                    ArmorRules.BeginAmcHit(true);
                }
            }

            public static System.Exception Finalizer(System.Exception __exception, (Explosion, Thing, bool) __state)
            {
                if (__state.Item3)
                {
                    ArmorRules.EndAmcHit();
                }

                damaging = __state.Item1;
                damagingThing = __state.Item2;
                return __exception;
            }
        }
    }
}
