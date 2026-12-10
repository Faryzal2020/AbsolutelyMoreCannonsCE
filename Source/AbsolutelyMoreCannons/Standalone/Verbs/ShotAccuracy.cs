using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Gathers what the accuracy model (<see cref="AccuracyModel"/>) needs for one shot of a kernel verb, from the turret,
    /// its gunner, its gun, its FCS item and AMC's settings, and returns the shot's deviation (phase 5 Task 10; R-CE
    /// section 1, as Combat Extended with AMC plays it):
    /// <list type="bullet">
    /// <item>handling and aiming: a manned turret's gunner's Shooting level (<see cref="GunnerSkill"/>); an unmanned
    /// turret's own <c>ShootingAccuracyTurret</c> (at most 4.5) and <c>AimingAccuracy</c> (the stand-in stat, with the
    /// stat's curve: at most 1.5);</item>
    /// <item>the gun's <c>SwayFactor</c>, <c>ShotSpread</c> and <c>SightsEfficiency</c>; the aim mode of its fire modes
    /// (<see cref="CompFireModes"/>; none for a gun without them);</item>
    /// <item>AMC's mounted recoil (<see cref="MountedRecoil"/>) with the verb's <c>recoilAmount</c> and the turret's
    /// recoil extension, control mode and actuator strength (<see cref="TurretRecoilResolver"/>, shared, called as it is);
    /// the burst's recoil state is the verb's (<see cref="BurstRecoil"/>, not saved, as with CE);</item>
    /// <item>what the settings sliders, the turret's accuracy override and its FCS item leave of sway, recoil and spread
    /// (<see cref="AccuracyScales"/>; the owner's answer to the plan's question 2: the spread reduction acts on the shot);</item>
    /// <item>the clamp of the turret's <see cref="TurretClampingExtension"/> (found as AMC's shared clamp finds it).</item>
    /// </list>
    /// Random numbers (the spread disc, the recoil's vibration) come from <see cref="Rand"/> at the call, as vanilla's
    /// shots do, so a loaded game does not replay the same shots. The sway is a function of the tick and the shooter.
    /// </summary>
    public static class ShotAccuracy
    {
        /// <summary>The recoil state of a burst (CE's per-turret state, kept on the verb here): reset at a burst's first
        /// shot, after a shot index that went down and after 120 ticks without a shot. <see cref="verticalSinceAim"/> is
        /// the up/down recoil (degrees, summed as magnitudes: jolt and vibration) the gun took since the last burst start,
        /// which a repeated aim adds to its turn (<see cref="AimDelay.Repeated(int, float, int, float)"/>, as Combat
        /// Extended's lastRecoilDeg with AMC's mounted recoil: docs/TODO.md 66). The verb reads and clears it at every
        /// burst start, aimed or not, and on a reset; a burst's first shot (which has no recoil) also starts it at 0. Not
        /// saved.</summary>
        public struct BurstRecoil
        {
            public int lastShotIndex;
            public int lastShotTick;
            public float prevLateral;
            public float prevVertical;
            public float verticalSinceAim;
        }

        /// <summary>Ticks without a shot after which the recoil's smoothing starts again from rest.</summary>
        public const int RecoilMemoryTicks = 120;

        private static StatDef Stat(string defName) => DefDatabase<StatDef>.GetNamedSilentFail(defName);

        /// <summary>
        /// The deviation of shot <paramref name="shotIndexInBurst"/> (0 = the burst's first) of <paramref name="verb"/>,
        /// sideways and up/down in degrees. Updates the verb's burst recoil state.
        /// </summary>
        public static ShotDeviation For(Verb_LaunchProjectileCE verb, int shotIndexInBurst)
        {
            AccuracyInputs i = Inputs(verb, shotIndexInBurst);
            (float x, float y) = CombatMath.PointInUnitDisc(Rand.Value, Rand.Value);
            return AccuracyModel.Combine(i, x, y);
        }

        /// <summary>The model's inputs for this shot (the recoil drawn, the verb's burst state updated).</summary>
        public static AccuracyInputs Inputs(Verb_LaunchProjectileCE verb, int shotIndexInBurst)
        {
            Thing caster = verb.caster;
            Thing gun = verb.EquipmentSource;
            Pawn gunner = caster?.TryGetComp<CompMannable>()?.ManningPawn;
            var turret = caster as Building_Turret;

            float handling;
            float aiming;
            if (gunner != null)
            {
                int shooting = gunner.skills?.GetSkill(SkillDefOf.Shooting)?.Level ?? 0;
                handling = GunnerSkill.Handling(shooting);
                aiming = GunnerSkill.Aiming(shooting);
            }
            else
            {
                handling = Mathf.Min(GunnerSkill.MaxHandling, caster?.GetStatValue(StatDefOf.ShootingAccuracyTurret) ?? 1f);
                StatDef aimingStat = Stat("AimingAccuracy");
                aiming = Mathf.Min(GunnerSkill.MaxAiming, aimingStat != null && caster != null ? caster.GetStatValue(aimingStat) : GunnerSkill.AimingCurve(1f));
            }

            var i = new AccuracyInputs
            {
                handling = handling,
                aiming = aiming,
                swayFactor = GunStat(gun, "SwayFactor", 0f),
                shotSpread = GunStat(gun, "ShotSpread", 0f),
                sightsEfficiency = GunStat(gun, "SightsEfficiency", 1f),
                aimMode = gun?.TryGetComp<CompFireModes>()?.CurrentAimMode,
                tick = Find.TickManager?.TicksAbs ?? 0,
                shooterId = (gunner ?? caster)?.thingIDNumber ?? 0,
            };

            (i.recoilLateral, i.recoilVertical) = Recoil(verb, turret, gun, handling, shotIndexInBurst);

            AMCSettings settings = TurretBarrelAnimationMod.settings;
            FCSPropertiesDefExtension fcs = turret?.TryGetComp<CompTurretFCS>()?.ActiveStats;
            CompProperties_AccuracyOverride over = caster?.TryGetComp<Comp_AccuracyOverride>()?.Props;
            i.swayScale = AccuracyScales.ScaleFor(settings?.swayReductionPercent ?? 0f, over != null ? over.swayReduction * 100f : (float?)null, fcs?.swayMultiplier ?? 1f);
            i.recoilScale = AccuracyScales.ScaleFor(settings?.recoilReductionPercent ?? 0f, over != null ? over.recoilReduction * 100f : (float?)null, fcs?.recoilMultiplier ?? 1f);
            i.spreadScale = AccuracyScales.ScaleFor(settings?.spreadReductionPercent ?? 0f, over != null ? over.spreadReduction * 100f : (float?)null, fcs?.spreadMultiplier ?? 1f);

            TurretFireModesExtension fullAuto = gun?.def?.GetModExtension<TurretFireModesExtension>();
            CompFireModes modes = gun?.TryGetComp<CompFireModes>();
            bool sprayControls = turret is Building_TurretGunCE kernel
                && kernel.TryGetComp<CompTurretSprayDiscipline>()?.sprayDisciplineEnabled == true
                && !FeatureGate.Suppressing(kernel);
            if (fullAuto != null && modes?.CurrentFireMode == FireMode.FullAuto && !sprayControls)
            {
                i.fullAutoSpreadMultiplier = verb.FullAutoSpreadMultiplier(fullAuto.fullAutoSettleTicks,
                    fullAuto.fullAutoSpreadPerShot, fullAuto.fullAutoMaxSpreadMultiplier);
            }

            Clamp(caster, out i.maxRotationDeviation, out i.maxVerticalDeviation);
            return i;
        }

        /// <summary>
        /// Where in its target a shot is aimed, as an offset from the target's centre (cells, + up): for a pawn a height
        /// drawn in its body's band (<see cref="AccuracyModel.PawnAimOffset"/>), its height being the flight's
        /// (<see cref="CollisionVertical"/>); 0 for anything else (a building's centre, a ground cell). Then the round's
        /// <c>aimHeightOffset</c> (<paramref name="projectileDef"/>; the four airburst rounds' 1.4) is added, the aim held at
        /// 2 cells high when the target's cell is roofed on <paramref name="map"/> (<see cref="AccuracyModel.WithShellOffset"/>;
        /// docs/TODO.md 112).
        /// </summary>
        public static float AimOffset(LocalTargetInfo target, ThingDef projectileDef = null, Map map = null)
        {
            float offset = 0f;
            float centre = 0f;
            if (target.Thing is Pawn pawn)
            {
                var v = new CollisionVertical(pawn);
                offset = AccuracyModel.PawnAimOffset(v.Max - v.Min, Rand.Value);
                centre = (v.Min + v.Max) / 2f;
            }
            else if (target.HasThing)
            {
                var v = new CollisionVertical(target.Thing);
                centre = (v.Min + v.Max) / 2f;
            }

            float shell = (projectileDef?.projectile as ProjectilePropertiesCE)?.aimHeightOffset ?? 0f;
            if (shell == 0f)
            {
                return offset;
            }

            bool roofed = map != null && target.IsValid && target.Cell.InBounds(map) && target.Cell.Roofed(map);
            return AccuracyModel.WithShellOffset(offset, centre, shell, roofed);
        }

        private static float GunStat(Thing gun, string defName, float fallback)
        {
            StatDef stat = Stat(defName);
            return gun != null && stat != null ? gun.GetStatValue(stat) : fallback;
        }

        // AMC's mounted recoil for a turret's shot (every kernel verb fires from a turret); none for any other caster.
        private static (float lateral, float vertical) Recoil(Verb_LaunchProjectileCE verb, Building_Turret turret, Thing gun, float handling, int shotIndex)
        {
            int now = Find.TickManager?.TicksGame ?? 0;
            ref BurstRecoil state = ref verb.BurstRecoilState;
            float amount = (verb.verbProps as VerbPropertiesCE)?.recoilAmount ?? 0f;
            if (turret == null || shotIndex <= 0)
            {
                state = new BurstRecoil { lastShotIndex = 0, lastShotTick = now };
                return (0f, 0f);
            }

            if (!(amount > 0f))
            {
                return (0f, 0f);
            }

            TurretRecoilExtension ext = TurretRecoilResolver.GetRecoilExtension(turret, gun);
            TurretControlMode mode = TurretRecoilResolver.ResolveControlMode(turret, gun, ext);
            var r = new RecoilInputs
            {
                recoil = amount,
                actuatorStrength = TurretRecoilResolver.ResolveActuatorStrength(turret, gun, ext, mode),
                directMechanical = mode == TurretControlMode.DirectMechanical,
                handling = handling,
                baseSettleShots = ext.baseSettleShots,
                initialJoltMultiplier = ext.initialJoltMultiplier,
                steadyStateVibration = ext.steadyStateVibration,
                verticalVibrationRatio = ext.verticalVibrationRatio,
                angularSmoothing = ext.angularSmoothing,
                directControlMaxSkillPenalty = ext.directControlMaxSkillPenalty,
            };

            float prevLat = state.prevLateral;
            float prevVert = state.prevVertical;
            if (shotIndex < state.lastShotIndex || now - state.lastShotTick > RecoilMemoryTicks)
            {
                prevLat = 0f;
                prevVert = 0f;
            }

            (float lat, float vert) = MountedRecoil.Offset(r, shotIndex, prevLat, prevVert, Rand.Value, Rand.Value, out float vibration);
            state = new BurstRecoil { lastShotIndex = shotIndex, lastShotTick = now, prevLateral = lat, prevVertical = vibration, verticalSinceAim = state.verticalSinceAim + Mathf.Abs(vert) };
            return (lat, vert);
        }

        // The turret's clamp on sway + recoil, as AMC's shared clamp (Shared/HarmonyPatches_RotationClamping.cs) finds it:
        // the caster's def, the def of the thing holding it, the turret's gun def, else the barrel extension's clamp
        // fields; +inf for an axis it does not clamp.
        private static void Clamp(Thing caster, out float rotation, out float vertical)
        {
            rotation = float.PositiveInfinity;
            vertical = float.PositiveInfinity;
            if (caster?.def == null)
            {
                return;
            }

            TurretClampingExtension ext = caster.def.GetModExtension<TurretClampingExtension>()
                ?? (caster.ParentHolder as Thing)?.def?.GetModExtension<TurretClampingExtension>()
                ?? (caster as Building_TurretGun)?.gun?.def?.GetModExtension<TurretClampingExtension>();
            if (ext != null)
            {
                if (ext.HasRotationClamping) rotation = ext.EffectiveMaxRotationDeviation;
                if (ext.HasVerticalClamping) vertical = ext.EffectiveMaxVerticalDeviation;
                return;
            }

            TurretBarrelExtension barrel = caster.def.GetModExtension<TurretBarrelExtension>()
                ?? (caster.ParentHolder as Thing)?.def?.GetModExtension<TurretBarrelExtension>();
            if (barrel != null)
            {
                float v = barrel.maxVerticalDeviation >= 0f ? barrel.maxVerticalDeviation : barrel.maxElevationDeviation;
                float r = barrel.maxRotationDeviation >= 0f ? barrel.maxRotationDeviation : barrel.maxHorizontalDeviation;
                if (r >= 0f) rotation = r;
                if (v >= 0f) vertical = v;
            }
        }
    }
}
