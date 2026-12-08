using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Resolves a turret's recoil and traverse-drive parameters (recoil extension, control mode, actuator strength, head
    /// weight) from its defs and comps. Used by TurretTrackingUtility (both payloads) and by the CE payload's recoil patches.
    /// </summary>
    public static class TurretRecoilResolver
    {
        private static readonly TurretRecoilExtension DefaultRecoilConfig = new TurretRecoilExtension();

        /// <summary>
        /// Resolves the effective TurretRecoilExtension for a turret/weapon, or returns the default configuration.
        /// </summary>
        public static TurretRecoilExtension GetRecoilExtension(Building_Turret turret, Thing equipment)
        {
            if (equipment?.def != null)
            {
                var eqExt = equipment.def.GetModExtension<TurretRecoilExtension>();
                if (eqExt != null) return eqExt;
            }

            if (turret?.def != null)
            {
                var tExt = turret.def.GetModExtension<TurretRecoilExtension>();
                if (tExt != null) return tExt;
            }

            if (turret is Building_TurretGun btg && btg.gun?.def != null)
            {
                var gExt = btg.gun.def.GetModExtension<TurretRecoilExtension>();
                if (gExt != null) return gExt;
            }

            return DefaultRecoilConfig;
        }

        /// <summary>
        /// Resolves whether a turret is MachineActuated (terminal/servo/powered) or DirectMechanical (manual mount).
        /// Priority:
        /// 1. Explicit controlMode in TurretRecoilExtension
        /// 2. Explicit controlMode in CompTurretBarrel / TurretBarrelExtension
        /// 3. AutoDetect:
        ///    - Has CompTurretFCS (unmanned FCS turret) -> MachineActuated
        ///    - Has CompPowerTrader (powered motor/terminal turret) -> MachineActuated
        ///    - Has NonSnapTurretExtension (heavy mechanized traverse drive) -> MachineActuated
        ///    - Otherwise (unpowered manned pintle/hand-crank mount) -> DirectMechanical
        /// </summary>
        public static TurretControlMode ResolveControlMode(Building_Turret turret, Thing equipment, TurretRecoilExtension recoilExt)
        {
            if (recoilExt != null && recoilExt.controlMode != TurretControlMode.AutoDetect)
                return recoilExt.controlMode;

            if (turret != null)
            {
                var barrelComp = turret.TryGetComp<CompTurretBarrel>();
                if (barrelComp?.Extension != null && barrelComp.Extension.controlMode != TurretControlMode.AutoDetect)
                    return barrelComp.Extension.controlMode;

                var barrelExt = turret.def?.GetModExtension<TurretBarrelExtension>();
                if (barrelExt != null && barrelExt.controlMode != TurretControlMode.AutoDetect)
                    return barrelExt.controlMode;

                if (turret.TryGetComp<CompTurretFCS>() != null)
                    return TurretControlMode.MachineActuated;

                if (turret.TryGetComp<CompPowerTrader>() != null)
                    return TurretControlMode.MachineActuated;

                if (turret.def != null && turret.def.HasModExtension<NonSnapTurretExtension>())
                    return TurretControlMode.MachineActuated;
            }

            return TurretControlMode.DirectMechanical;
        }

        /// <summary>
        /// Resolves the effective actuator strength (> 0) for the turret.
        /// Priority:
        /// 1. Explicit actuatorStrength on CompTurretBarrel / TurretBarrelExtension (if > 0)
        /// 2. Explicit actuatorStrength on TurretRecoilExtension (if != 1.0 or explicitly configured)
        /// 3. Auto-scaled default based on turret footprint size and control mode.
        /// </summary>
        public static float ResolveActuatorStrength(Building_Turret turret, Thing equipment, TurretRecoilExtension recoilExt, TurretControlMode mode)
        {
            if (turret != null)
            {
                var barrelComp = turret.TryGetComp<CompTurretBarrel>();
                if (barrelComp?.Extension != null && barrelComp.Extension.actuatorStrength > 0f)
                    return Mathf.Max(0.1f, barrelComp.Extension.actuatorStrength);

                var barrelExt = turret.def?.GetModExtension<TurretBarrelExtension>();
                if (barrelExt != null && barrelExt.actuatorStrength > 0f)
                    return Mathf.Max(0.1f, barrelExt.actuatorStrength);
            }

            if (recoilExt != null && recoilExt != DefaultRecoilConfig && recoilExt.actuatorStrength > 0f)
            {
                return Mathf.Max(0.1f, recoilExt.actuatorStrength);
            }

            // Automatic baseline from turret footprint size and control mode
            float baseStrength = mode == TurretControlMode.MachineActuated ? 1.25f : 0.85f;
            if (turret?.def != null)
            {
                int area = turret.def.size.x * turret.def.size.z;
                if (area >= 16) baseStrength *= 1.35f;      // 4x4+ heavy mounts (e.g. GAU-8, M247, Naval guns)
                else if (area >= 9) baseStrength *= 1.15f;  // 3x3 medium mounts (e.g. Vulcan, BMP-2, Flak 38)
            }

            return Mathf.Max(0.1f, baseStrength);
        }

        /// <summary>
        /// Resolves the rotational inertia / weight of the turret head (> 0).
        /// Priority:
        /// 1. Explicit turretHeadWeight on CompTurretBarrel / TurretBarrelExtension (if > 0)
        /// 2. Explicit turretHeadWeight on TurretRecoilExtension (if > 0)
        /// 3. Auto-scaled default based on turret footprint size.
        /// </summary>
        public static float ResolveTurretHeadWeight(Building_Turret turret, Thing equipment, TurretRecoilExtension recoilExt)
        {
            if (turret != null)
            {
                var barrelComp = turret.TryGetComp<CompTurretBarrel>();
                if (barrelComp?.Extension != null && barrelComp.Extension.turretHeadWeight > 0f)
                    return Mathf.Max(0.1f, barrelComp.Extension.turretHeadWeight);

                var barrelExt = turret.def?.GetModExtension<TurretBarrelExtension>();
                if (barrelExt != null && barrelExt.turretHeadWeight > 0f)
                    return Mathf.Max(0.1f, barrelExt.turretHeadWeight);
            }

            if (recoilExt != null && recoilExt.turretHeadWeight > 0f)
            {
                return Mathf.Max(0.1f, recoilExt.turretHeadWeight);
            }

            if (turret?.def != null)
            {
                int area = turret.def.size.x * turret.def.size.z;
                if (area >= 25) return 10.0f; // 5x5+ massive naval/heavy artillery turrets
                if (area >= 16) return 6.0f;  // 4x4 heavy turrets (GAU-8, M247, etc.)
                if (area >= 9) return 3.0f;   // 3x3 medium turrets (M61 Vulcan, BMP-2, Flak 38)
            }

            return 1.5f; // 2x2 light turrets
        }
    }
}
