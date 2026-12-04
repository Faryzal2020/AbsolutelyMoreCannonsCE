using System.Collections.Generic;
using System.Reflection;
using HarmonyLib;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Standalone payload only (applied by the shared <c>PatchAll</c>). Kernel turrets are vanilla
    /// <see cref="RimWorld.Building_TurretGun"/>s, so vanilla's avoid grid (the cells raiders avoid around colonist
    /// turrets flagged <c>ai_combatDangerous</c>) reads their ranges. <c>AvoidGrid.PrintAvoidGridAroundTurret</c> asks
    /// <see cref="GenRadial.NumCellsInRadius"/> for the turret's range + 4 and for its minimum range; AMC's long-range guns
    /// exceed vanilla's radial table (about 80 cells), and for those <c>NumCellsInRadius</c> logs
    /// "Not enough squares to get to radius ..." every time the grid is regenerated (map load, and after any
    /// combat-dangerous building spawns or despawns).
    ///
    /// The fix: in that one method, those two calls go through <see cref="NumCellsInRadiusClamped"/>, which answers as
    /// vanilla does for a radius the table holds and with the whole table, without an error, for a larger one. So a
    /// long-range turret marks every cell the table reaches (its largest radius, about 80 cells) outside its minimum
    /// range: what vanilla itself ends up marking after the error, minus the error. A minimum range beyond the table
    /// marks nothing (no cell of the table is in the gun's reach). Turrets whose range fits the table are untouched.
    /// In a Standalone game the patch applies to every colonist turret, AMC's or another mod's: for one whose range fits
    /// the table the cells are identical to vanilla's; for one beyond it they are the cells vanilla marks after its error,
    /// without the error. In the CE build this file is not compiled.
    ///
    /// Fail-safe: the patch runs inside the shared <c>PatchAll</c>, where an exception would stop every attribute patch
    /// class not yet processed. <see cref="Prepare"/> therefore checks first that the target method and
    /// <c>GenRadial.NumCellsInRadius(float)</c> exist; if either is gone (a game update), it logs one warning and Harmony
    /// skips this class.
    /// </summary>
    [HarmonyPatch(typeof(AvoidGrid), TargetName)]
    public static class AvoidGridLongRange
    {
        private const string TargetName = "PrintAvoidGridAroundTurret";

        private static readonly MethodInfo Vanilla = AccessTools.Method(typeof(GenRadial), nameof(GenRadial.NumCellsInRadius), new[] { typeof(float) });
        private static readonly MethodInfo Clamped = AccessTools.Method(typeof(AvoidGridLongRange), nameof(NumCellsInRadiusClamped));

        /// <summary>
        /// Harmony asks this before it resolves the target: false (with one warning) when the target method or
        /// <c>GenRadial.NumCellsInRadius(float)</c> cannot be found, so the class is skipped instead of throwing.
        /// </summary>
        public static bool Prepare()
        {
            string missing = null;
            if (AccessTools.DeclaredMethod(typeof(AvoidGrid), TargetName) == null) missing = "AvoidGrid." + TargetName;
            else if (Vanilla == null) missing = "GenRadial.NumCellsInRadius(float)";
            if (missing == null) return true;
            Log.Warning("[AMC] Standalone: " + missing + " not found; long-range turrets may log radial pattern errors when the avoid grid is rebuilt.");
            return false;
        }

        /// <summary>
        /// <see cref="GenRadial.NumCellsInRadius"/> for a radius the radial table holds; the number of cells in the
        /// whole table for a larger one (no error).
        /// </summary>
        public static int NumCellsInRadiusClamped(float radius)
        {
            return radius >= GenRadial.MaxRadialPatternRadius ? GenRadial.RadialPattern.Length : GenRadial.NumCellsInRadius(radius);
        }

        public static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
        {
            int replaced = 0;
            foreach (CodeInstruction code in instructions)
            {
                if (code.Calls(Vanilla))
                {
                    code.opcode = System.Reflection.Emit.OpCodes.Call;
                    code.operand = Clamped;
                    replaced++;
                }

                yield return code;
            }

            if (replaced == 0)
            {
                Log.Warning("[AMC] Standalone: AvoidGrid.PrintAvoidGridAroundTurret no longer calls GenRadial.NumCellsInRadius; long-range turrets may log radial pattern errors.");
            }
        }
    }
}
