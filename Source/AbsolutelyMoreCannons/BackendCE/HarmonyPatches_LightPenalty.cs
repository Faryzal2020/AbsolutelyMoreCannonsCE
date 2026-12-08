using System;
using CombatExtended;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons
{
    [StaticConstructorOnStartup]
    public static class HarmonyPatches_LightPenalty
    {
        static HarmonyPatches_LightPenalty()
        {
            var harmony = new Harmony("AbsolutelyMoreCannons.LightPenalty");
            var method = AccessTools.Method(
                typeof(Verb_LaunchProjectileCE),
                nameof(Verb_LaunchProjectileCE.ShiftVecReportFor),
                new[] { typeof(LocalTargetInfo), typeof(IntVec3) });

            if (method != null)
            {
                harmony.Patch(
                    original: method,
                    postfix: new HarmonyMethod(typeof(HarmonyPatches_LightPenalty), nameof(Postfix_ShiftVecReportFor)));
            }
            else
            {
                Log.Warning("[AMC] Could not find Verb_LaunchProjectileCE.ShiftVecReportFor(LocalTargetInfo, IntVec3) for light penalty adjustment.");
            }
        }

        public static void Postfix_ShiftVecReportFor(Verb_LaunchProjectileCE __instance, IntVec3 targetCell, ref ShiftVecReport __result)
        {
            if (__instance == null || __result == null || __instance.caster == null || __instance.caster.Map == null)
            {
                return;
            }

            TurretLightPenaltyExtension ext =
                __instance.EquipmentSource?.def?.GetModExtension<TurretLightPenaltyExtension>()
                ?? __instance.caster.def?.GetModExtension<TurretLightPenaltyExtension>();

            if (ext == null)
            {
                return;
            }

            var tracker = __instance.caster.Map.GetLightingTracker();
            if (tracker == null)
            {
                return;
            }

            float glow = tracker.CombatGlowAtFor(__instance.caster.Position, targetCell);
            __result.lightingShift *= (glow >= ext.pitchDarkGlowThreshold)
                ? ext.litPenaltyMultiplier
                : ext.darkPenaltyMultiplier;
        }
    }
}
