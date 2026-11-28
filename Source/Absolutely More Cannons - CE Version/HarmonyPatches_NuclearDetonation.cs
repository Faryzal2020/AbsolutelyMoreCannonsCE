using System;
using CombatExtended;
using HarmonyLib;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Harmony patch on ProjectileCE.Impact to trigger the 4-zone nuclear detonation timeline
    /// for shells configured with NuclearDetonationExtension.
    /// Zone 1 runs immediately on T+0 via the projectile's native BombSuper explosion,
    /// while MapComponent_NuclearDetonationManager executes Zone 3 (instant at T+1 tick),
    /// Zone 2 (expanding Mach stem overpressure wave), and Zone 4 (delayed gradual fallout/radiation).
    /// </summary>
    [HarmonyPatch(typeof(ProjectileCE), nameof(ProjectileCE.Impact))]
    public static class Patch_ProjectileCE_Impact_NuclearDetonation
    {
        public static void Prefix(ProjectileCE __instance, Thing hitThing)
        {
            try
            {
                if (__instance == null || __instance.Map == null || __instance.def == null)
                {
                    return;
                }

                // If projectile has explosionDelay > 0 and hasn't finished its countdown yet, wait for actual detonation
                if (__instance is ProjectileCE_Explosive explosive &&
                    __instance.def.projectile != null &&
                    __instance.def.projectile.explosionDelay > 0 &&
                    !__instance.landed &&
                    explosive.ticksToDetonation == 0)
                {
                    return;
                }

                NuclearDetonationExtension ext = __instance.def.GetModExtension<NuclearDetonationExtension>();
                if (ext == null)
                {
                    return;
                }

                Map map = __instance.Map;
                Vector3 exactPos = __instance.ExactPosition;
                if (hitThing is Pawn hitPawn)
                {
                    exactPos.x = hitPawn.DrawPos.x;
                    exactPos.z = hitPawn.DrawPos.z;
                }

                IntVec3 center = exactPos.ToIntVec3();
                if (!center.IsValid || !center.InBounds(map))
                {
                    center = __instance.Position;
                }
                if (!center.IsValid || !center.InBounds(map))
                {
                    return;
                }

                var manager = map.GetComponent<MapComponent_NuclearDetonationManager>();
                manager?.StartNuclearDetonation(
                    center: center,
                    instigator: __instance.launcher,
                    weaponDef: __instance.equipmentDef,
                    projectileDef: __instance.def,
                    ext: ext);
            }
            catch (Exception ex)
            {
                Log.ErrorOnce($"[AMC] Error starting 4-zone nuclear detonation: {ex}", 7819242);
            }
        }
    }
}
