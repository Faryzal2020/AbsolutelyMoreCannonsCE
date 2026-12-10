using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>How far one shot leaves the barrel's line: sideways (heading) and up/down (elevation), in degrees.</summary>
    public readonly struct ShotDeviation
    {
        public readonly float lateralDeg;
        public readonly float verticalDeg;

        public ShotDeviation(float lateralDeg, float verticalDeg)
        {
            this.lateralDeg = lateralDeg;
            this.verticalDeg = verticalDeg;
        }
    }

    /// <summary>
    /// Everything the accuracy model needs for one shot. Build it with <c>new AccuracyInputs { … }</c>: the constructor
    /// sets the scales to 1 and the clamp to none (<c>default(AccuracyInputs)</c> would scale everything to 0).
    /// </summary>
    public struct AccuracyInputs
    {
        /// <summary>The shooter's weapon handling (CE's ShootingAccuracyPawn / ShootingAccuracyTurret); capped at 4.5.</summary>
        public float handling;
        /// <summary>The shooter's aiming accuracy; capped at 1.5.</summary>
        public float aiming;
        /// <summary>The gun's SwayFactor.</summary>
        public float swayFactor;
        /// <summary>The gun's ShotSpread × the projectile's spreadMult: the spread disc's radius in degrees.</summary>
        public float shotSpread;
        /// <summary>The gun's SightsEfficiency.</summary>
        public float sightsEfficiency;
        /// <summary>The fire mode's aim; null for a gun without fire modes (full sway, as Snapshot).</summary>
        public AimMode? aimMode;
        /// <summary>The game tick of the shot.</summary>
        public int tick;
        /// <summary>The shooter's thing id (shifts the sway's phase).</summary>
        public int shooterId;
        /// <summary>This shot's recoil (<see cref="MountedRecoil.Offset"/>), degrees.</summary>
        public float recoilLateral;
        public float recoilVertical;
        /// <summary>What the settings, the override comp and the FCS leave of sway, recoil and spread (each 0-1).</summary>
        public float swayScale;
        public float recoilScale;
        public float spreadScale;
        /// <summary>Full auto's spread multiplier (1 = none; grows with consecutive shots, capped by the gun).</summary>
        public float fullAutoSpreadMultiplier;
        /// <summary>AMC's clamp on sway + recoil (TurretClampingExtension), degrees; +∞ is none.</summary>
        public float maxRotationDeviation;
        public float maxVerticalDeviation;

        public AccuracyInputs()
        {
            handling = 1f;
            aiming = 1f;
            swayFactor = 0f;
            shotSpread = 0f;
            sightsEfficiency = 1f;
            aimMode = null;
            tick = 0;
            shooterId = 0;
            recoilLateral = 0f;
            recoilVertical = 0f;
            swayScale = 1f;
            recoilScale = 1f;
            spreadScale = 1f;
            fullAutoSpreadMultiplier = 1f;
            maxRotationDeviation = float.PositiveInfinity;
            maxVerticalDeviation = float.PositiveInfinity;
        }
    }

    /// <summary>
    /// The accuracy of a direct shot (R-CE section 1, as CE with AMC plays it: the shot leaves along the barrel, so
    /// what moves it is sway, recoil, the clamp and spread). Order: sway (× the aimed factor when Aimed) × swayScale,
    /// plus recoil × recoilScale, clamped, plus the spread disc × shotSpread × spreadScale × the tuning's spreadScale.
    /// Sway is a slow deterministic wander (CE's shape), not a random draw; the spread disc's point comes from the caller.
    /// </summary>
    public static class AccuracyModel
    {
        private const double LateralRate = 0.022;   // rad per tick: a period of 286 ticks
        private const double VerticalRate = 0.0165; // 381 ticks
        private const float VerticalShare = 0.25f;

        /// <summary>Sway amplitude in degrees: max(0, (4.5 − handling) × swayFactor), handling capped at 4.5.</summary>
        public static float SwayAmplitude(float handling, float swayFactor)
            => Math.Max(0f, (GunnerSkill.MaxHandling - Math.Min(handling, GunnerSkill.MaxHandling)) * swayFactor);

        /// <summary>What Aimed Shot leaves of the sway: max(0, 1 − aiming) / max(1, sights).</summary>
        public static float AimedSwayFactor(float aiming, float sights)
            => Math.Max(0f, 1f - aiming) / Math.Max(1f, sights);

        /// <summary>
        /// The sway at a tick: sideways A sin(0.022 t), up and down 0.25 A sin(0.0165 t), t = tick + shooter id.
        /// </summary>
        public static (float lateral, float vertical) Sway(float amplitude, int tick, int shooterId)
        {
            double t = (double)tick + shooterId;
            return ((float)(amplitude * Math.Sin(LateralRate * t)), (float)(amplitude * VerticalShare * Math.Sin(VerticalRate * t)));
        }

        /// <summary>This shot's sway amplitude after the aim mode and the sway scale.</summary>
        public static float EffectiveSwayAmplitude(in AccuracyInputs i)
        {
            float a = SwayAmplitude(i.handling, i.swayFactor);
            if (i.aimMode == AimMode.AimedShot) a *= AimedSwayFactor(i.aiming, i.sightsEfficiency);
            return a * Math.Max(0f, i.swayScale);
        }

        /// <summary>This shot's spread disc radius in degrees, after its scales and Full auto's growth.</summary>
        public static float EffectiveSpread(in AccuracyInputs i)
            => Math.Max(0f, i.shotSpread) * Math.Max(0f, i.spreadScale) * Math.Max(0f, i.fullAutoSpreadMultiplier)
                * Math.Max(0f, CombatTuning.Current.spreadScale);

        /// <summary>
        /// The deviation of one shot. (<paramref name="discX"/>, <paramref name="discY"/>) is a point of the unit disc
        /// (<see cref="CombatMath.PointInUnitDisc"/>): x goes to the heading, y to the elevation.
        /// </summary>
        public static ShotDeviation Combine(in AccuracyInputs i, float discX, float discY)
        {
            (float swayLat, float swayVert) = Sway(EffectiveSwayAmplitude(i), i.tick, i.shooterId);
            float rs = Math.Max(0f, i.recoilScale);
            float lat = Clamp(swayLat + i.recoilLateral * rs, i.maxRotationDeviation);
            float vert = Clamp(swayVert + i.recoilVertical * rs, i.maxVerticalDeviation);
            float spread = EffectiveSpread(i);
            return new ShotDeviation(lat + discX * spread, vert + discY * spread);
        }

        /// <summary>
        /// The largest deviation <see cref="Combine"/> can give these inputs at any tick and disc point (sideways, up and
        /// down): min(clamp, sway amplitude + |recoil|) + spread. With no sway and no recoil it is the spread.
        /// </summary>
        public static (float lateral, float vertical) Bounds(in AccuracyInputs i)
        {
            float a = EffectiveSwayAmplitude(i);
            float rs = Math.Max(0f, i.recoilScale);
            float spread = EffectiveSpread(i);
            float lat = Math.Min(Limit(i.maxRotationDeviation), a + Math.Abs(i.recoilLateral) * rs);
            float vert = Math.Min(Limit(i.maxVerticalDeviation), a * VerticalShare + Math.Abs(i.recoilVertical) * rs);
            return (lat + spread, vert + spread);
        }

        /// <summary>Bottom and top of the band of a pawn's height a shot is aimed at (shares of its height).</summary>
        public const float AimBandLow = 0.45f;
        public const float AimBandHigh = 0.85f;

        /// <summary>
        /// Where in a pawn's height a shot is aimed, as an offset from its centre (cells, + up): a height in the band from
        /// 45 % to 85 % of the pawn's <paramref name="height"/> (R-CE section 2, "aim height"; with CE a Flak 38's first
        /// shots pass a standing hostile 1.0 tall at 0.43-0.76, measured in Task 10), <paramref name="u"/> in [0, 1]
        /// picking it (0 the band's bottom). The flat flight meets a pawn when the shot's height at it lies within half
        /// its height of its centre (<see cref="FlightRules"/>), so the aim's offset is part of the shot's
        /// <see cref="VerticalAtTarget"/>.
        /// </summary>
        public static float PawnAimOffset(float height, float u)
            => Math.Max(0f, height) * (AimBandLow + (AimBandHigh - AimBandLow) * Math.Clamp(u, 0f, 1f) - 0.5f);

        /// <summary>
        /// The aim's offset from the target's centre (<paramref name="aimOffset"/>, cells, + up) with the projectile's
        /// <c>aimHeightOffset</c> added (R-CE 2, "Aim height"), the aim's height (<paramref name="centreHeight"/> + the offset)
        /// held at 2 cells when the target's cell is roofed (<paramref name="roofed"/>; an aim already above 2 is not lowered
        /// further than its own height).
        /// </summary>
        public static float WithShellOffset(float aimOffset, float centreHeight, float aimHeightOffset, bool roofed)
        {
            float offset = aimOffset + aimHeightOffset;
            if (roofed && aimHeightOffset != 0f)
            {
                float cap = Math.Max(2f, centreHeight + aimOffset);
                offset = Math.Min(offset, cap - centreHeight);
            }

            return offset;
        }

        /// <summary>
        /// Cells above (+) or below (-) the target's centre where a shot reaches the target's distance: the aim's offset
        /// from the centre plus <paramref name="distance"/> × tan(<paramref name="verticalDeg"/>), the shot's up/down
        /// deviation (the "2.5D" flight's height test at the target).
        /// </summary>
        public static float VerticalAtTarget(float distance, float verticalDeg, float aimOffset)
            => aimOffset + Math.Max(0f, distance) * (float)Math.Tan(verticalDeg * CombatMath.Deg2Rad);

        private static float Limit(float max) => float.IsNaN(max) || max < 0f ? float.PositiveInfinity : max;

        private static float Clamp(float v, float max)
        {
            float m = Limit(max);
            return v > m ? m : v < -m ? -m : v;
        }
    }
}
