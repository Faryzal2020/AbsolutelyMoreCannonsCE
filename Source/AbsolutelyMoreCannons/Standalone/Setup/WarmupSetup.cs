using System;
using System.Collections.Generic;
using System.Linq;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Gives every kernel turret the warm-up before a burst that Combat Extended gives it: the gun verb's
    /// <c>warmupTime</c>. Vanilla's turret, which the kernel's is, starts its warm-up from the building's
    /// <c>turretBurstWarmupTime</c> (a range; most AMC turrets leave vanilla's default 0.25-0.75 s), which Combat Extended
    /// ignores; so the building's range is set to exactly the gun's number. The pause between bursts needs nothing: both
    /// take it from the building's <c>turretBurstCooldownTime</c>, else the gun's <c>defaultCooldownTime</c>.
    ///
    /// Runs with the ammo setup after every play data load (<see cref="StandaloneBootstrap"/>), on the main thread, once
    /// the defs are resolved. A reload builds new def objects, so the pass starts from the XML values each time; running
    /// it twice on the same defs sets the same numbers again.
    /// </summary>
    public static class WarmupSetup
    {
        private const string LogPrefix = "[AMC] Standalone: ";

        /// <summary>The pass. Never throws: the game's loading must go on whatever happens here.</summary>
        public static void Run()
        {
            try
            {
                var failed = new HashSet<ThingDef>();
                // One turret def that fails is logged once and skipped; the others are still set up.
                AmmoSetupRules.ForEachGuarded(
                    DefDatabase<ThingDef>.AllDefsListForReading.Where(IsKernelTurret),
                    Apply,
                    (def, e) =>
                    {
                        if (failed.Add(def)) Log.Error(LogPrefix + "could not set the warm-up of " + def.defName + ": " + e);
                    },
                    () => { });
            }
            catch (Exception e)
            {
                try { Log.Error(LogPrefix + "warm-up setup failed: " + e); } catch { }
            }
        }

        // A turret the kernel fires: a building of a kernel turret class with a gun.
        private static bool IsKernelTurret(ThingDef def)
        {
            return def?.building?.turretGunDef != null && def.thingClass != null
                && typeof(Building_TurretGunCE).IsAssignableFrom(def.thingClass);
        }

        // The building's warm-up range becomes the gun's primary verb's warmupTime (a gun without a verb is left alone).
        private static void Apply(ThingDef def)
        {
            List<VerbProperties> verbs = def.building.turretGunDef.Verbs;
            VerbProperties verb = verbs?.FirstOrDefault(v => v.isPrimary) ?? verbs?.FirstOrDefault();
            if (verb == null) return;
            def.building.turretBurstWarmupTime = new FloatRange(verb.warmupTime, verb.warmupTime);
        }
    }
}
