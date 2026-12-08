using System;
using AbsolutelyMoreCannons.Standalone;
using AbsolutelyMoreCannons.Standalone.Combat;

// AccuracyModel: the deviation of one shot (R-CE section 1, the spec's three accuracy requirements).
internal static partial class Program
{
    private static AccuracyInputs Inputs(float handling, float aiming, float swayFactor, float shotSpread, float sights,
        AimMode? mode, float recoilLat = 0f, float recoilVert = 0f)
    {
        return new AccuracyInputs
        {
            handling = handling,
            aiming = aiming,
            swayFactor = swayFactor,
            shotSpread = shotSpread,
            sightsEfficiency = sights,
            aimMode = mode,
            recoilLateral = recoilLat,
            recoilVertical = recoilVert,
        };
    }

    private static void AccuracyModelTests()
    {
        Test("accuracy_zero_sway_and_recoil_cone_is_shot_spread", () =>
        {
            foreach (float spread in new[] { 0.04f, 0.25f, 1f })
            {
                // Handling 4.5 leaves no sway; so does a sway factor of 0.
                foreach (AccuracyInputs i in new[] { Inputs(4.5f, 0.2f, 0.9f, spread, 1f, AimMode.Snapshot), Inputs(1f, 0.2f, 0f, spread, 1f, null) })
                {
                    float largest = 0f;
                    for (int k = 0; k < 3600; k++)
                    {
                        (float x, float y) = CombatMath.PointInUnitDisc(1f, k / 3600f);
                        ShotDeviation d = AccuracyModel.Combine(i, x, y);
                        largest = Math.Max(largest, (float)Math.Sqrt(d.lateralDeg * d.lateralDeg + d.verticalDeg * d.verticalDeg));
                    }
                    Near(largest, spread, 1e-4f, "largest deviation on the rim, spread " + spread);
                    // The disc's centre: no deviation at all.
                    ShotDeviation c = AccuracyModel.Combine(i, 0f, 0f);
                    Near(c.lateralDeg, 0f, 1e-6f, "centre lateral, spread " + spread);
                    Near(c.verticalDeg, 0f, 1e-6f, "centre vertical, spread " + spread);
                }
            }
        });

        Test("accuracy_is_monotonic", () =>
        {
            float[] handlings = { 0.5f, 1f, 2.5f, 4.5f };
            float[] aimings = { 0f, 0.5f, 1f, 1.5f };
            float[] sightses = { 0.5f, 1f, 5f };
            float[] swayFactors = { 0f, 0.18f, 0.9f };
            float[] spreads = { 0f, 0.04f, 0.25f };
            float[] recoils = { 0f, 0.4f, 1f };
            float[] scales = { 0f, 0.5f, 1f };
            float[] clamps = { float.PositiveInfinity, 0.5f };
            AimMode?[] modes = { null, AimMode.AimedShot, AimMode.Snapshot, AimMode.SuppressFire };
            int bad = 0, checkedPairs = 0;
            string firstBad = null;

            void Check(AccuracyInputs lo, AccuracyInputs hi, bool mayNotRise, string what)
            {
                (float latLo, float vertLo) = AccuracyModel.Bounds(lo);
                (float latHi, float vertHi) = AccuracyModel.Bounds(hi);
                checkedPairs++;
                bool ok = mayNotRise
                    ? latHi <= latLo + 1e-6f && vertHi <= vertLo + 1e-6f
                    : latHi >= latLo - 1e-6f && vertHi >= vertLo - 1e-6f;
                if (ok) return;
                bad++;
                firstBad ??= what + ": " + latLo + "/" + vertLo + " -> " + latHi + "/" + vertHi;
            }

            foreach (float h in handlings)
            foreach (float a in aimings)
            foreach (float s in sightses)
            foreach (float sf in swayFactors)
            foreach (float sp in spreads)
            foreach (float r in recoils)
            foreach (float sc in scales)
            foreach (float cl in clamps)
            foreach (AimMode? m in modes)
            {
                AccuracyInputs b = Inputs(h, a, sf, sp, s, m, r, r * 0.5f);
                b.swayScale = sc; b.recoilScale = sc; b.spreadScale = sc;
                b.maxRotationDeviation = cl; b.maxVerticalDeviation = cl;

                AccuracyInputs x;
                // Raising these never raises the cone.
                x = b; x.handling = h + 0.5f; Check(b, x, true, "handling");
                x = b; x.aiming = a + 0.25f; Check(b, x, true, "aiming");
                x = b; x.sightsEfficiency = s + 1f; Check(b, x, true, "sights");
                // A scale reduced (a lower scale) never raises it.
                x = b; x.swayScale = sc * 0.5f; Check(b, x, true, "swayScale reduced");
                x = b; x.recoilScale = sc * 0.5f; Check(b, x, true, "recoilScale reduced");
                x = b; x.spreadScale = sc * 0.5f; Check(b, x, true, "spreadScale reduced");
                // Raising these never lowers it.
                x = b; x.swayFactor = sf + 0.3f; Check(b, x, false, "swayFactor");
                x = b; x.shotSpread = sp + 0.1f; Check(b, x, false, "shotSpread");
                x = b; x.recoilLateral = r + 0.3f; x.recoilVertical = r * 0.5f + 0.3f; Check(b, x, false, "recoil");
                x = b; x.recoilLateral = -(r + 0.3f); x.recoilVertical = -(r * 0.5f + 0.3f); Check(b, x, false, "recoil (negative)");
            }
            True(bad == 0, "monotonic over " + checkedPairs + " pairs; " + bad + " broke it, first: " + firstBad);

            // And a shot never leaves its cone, over ticks and disc points.
            var rng = new Random(7);
            int outside = 0;
            for (int n = 0; n < 20000; n++)
            {
                AccuracyInputs i = Inputs(handlings[rng.Next(4)], aimings[rng.Next(4)], swayFactors[rng.Next(3)], spreads[rng.Next(3)],
                    sightses[rng.Next(3)], modes[rng.Next(4)], (float)(rng.NextDouble() * 2 - 1), (float)(rng.NextDouble() * 2 - 1));
                i.tick = rng.Next(0, 3_600_000); i.shooterId = rng.Next(0, 100_000);
                i.maxRotationDeviation = clamps[rng.Next(2)]; i.maxVerticalDeviation = i.maxRotationDeviation;
                (float x, float y) = CombatMath.PointInUnitDisc((float)rng.NextDouble(), (float)rng.NextDouble());
                ShotDeviation d = AccuracyModel.Combine(i, x, y);
                (float lat, float vert) = AccuracyModel.Bounds(i);
                if (Math.Abs(d.lateralDeg) > lat + 1e-5f || Math.Abs(d.verticalDeg) > vert + 1e-5f) outside++;
            }
            Eq(outside, 0, "shots outside their cone");
        });

        Test("aimed_shot_with_aiming_one_has_no_sway", () =>
        {
            foreach (float aiming in new[] { 1f, 1.2f, 1.5f })
            {
                AccuracyInputs i = Inputs(1f, aiming, 0.9f, 0f, 1f, AimMode.AimedShot);
                for (int t = 0; t < 400; t += 7)
                {
                    i.tick = t;
                    ShotDeviation d = AccuracyModel.Combine(i, 0f, 0f);
                    Near(d.lateralDeg, 0f, 0f, "aimed lateral, aiming " + aiming + ", tick " + t);
                    Near(d.verticalDeg, 0f, 0f, "aimed vertical, aiming " + aiming + ", tick " + t);
                }
            }
            Near(AccuracyModel.AimedSwayFactor(1f, 1f), 0f, 0f, "AimedSwayFactor(1, 1)");
            Near(AccuracyModel.AimedSwayFactor(0.2f, 1f), 0.8f, 1e-6f, "AimedSwayFactor(0.2, 1)");
            Near(AccuracyModel.AimedSwayFactor(0.2f, 4f), 0.2f, 1e-6f, "AimedSwayFactor(0.2, 4): sights divide it");
            Near(AccuracyModel.AimedSwayFactor(0.2f, 0.5f), 0.8f, 1e-6f, "AimedSwayFactor(0.2, 0.5): sights below 1 do not raise it");
        });

        // Snapshot, Suppress fire and a gun without fire modes: the full sway, the same at every tick.
        void FullSway(AimMode? mode, string name)
        {
            float amp = AccuracyModel.SwayAmplitude(2.5f, 0.9f);
            Near(amp, 1.8f, 1e-5f, name + ": amplitude");
            AccuracyInputs i = Inputs(2.5f, 1.2f, 0.9f, 0f, 1f, mode);
            i.shooterId = 1234;
            float maxLat = 0f, maxVert = 0f;
            for (int t = 0; t < 2000; t++)
            {
                i.tick = 50_000 + t;
                ShotDeviation d = AccuracyModel.Combine(i, 0f, 0f);
                (float lat, float vert) = AccuracyModel.Sway(amp, i.tick, i.shooterId);
                Near(d.lateralDeg, lat, 1e-6f, name + ": lateral = sway at tick " + i.tick);
                Near(d.verticalDeg, vert, 1e-6f, name + ": vertical = sway at tick " + i.tick);
                maxLat = Math.Max(maxLat, Math.Abs(d.lateralDeg));
                maxVert = Math.Max(maxVert, Math.Abs(d.verticalDeg));
            }
            Within(maxLat, 1.8f, 0.01f, name + ": largest lateral sway");
            Within(maxVert, 0.45f, 0.01f, name + ": largest vertical sway");
        }

        Test("snapshot_keeps_full_sway", () =>
        {
            FullSway(AimMode.Snapshot, "snapshot");
            FullSway(AimMode.SuppressFire, "suppress fire");
        });

        Test("no_fire_modes_keeps_full_sway", () => FullSway(null, "no fire modes"));

        Test("sway_matches_ce_sizes", () =>
        {
            // R-CE 1.4's table: amplitude in degrees, from the gun's numbers and the shooter's stats.
            void Row(string name, float handling, float aiming, float swayFactor, float sights, AimMode mode, float swayScale, float expected)
            {
                AccuracyInputs i = Inputs(handling, aiming, swayFactor, 0f, sights, mode);
                i.swayScale = swayScale;
                (float lat, float vert) = AccuracyModel.Bounds(i);
                if (expected == 0f)
                {
                    Near(lat, 0f, 0f, name + " lateral");
                    Near(vert, 0f, 0f, name + " vertical");
                    return;
                }
                Within(lat, expected, 0.02f, name + " lateral");
                Within(vert, expected * 0.25f, 0.02f, name + " vertical (a quarter)");
                // The wander itself reaches it over one period of the lateral part (286 ticks).
                float amp = AccuracyModel.SwayAmplitude(handling, swayFactor)
                    * (mode == AimMode.AimedShot ? AccuracyModel.AimedSwayFactor(aiming, sights) : 1f) * swayScale;
                float peak = 0f;
                for (int t = 0; t < 400; t++) peak = Math.Max(peak, Math.Abs(AccuracyModel.Sway(amp, t, 0).lateral));
                Within(peak, expected, 0.02f, name + " wander peak");
            }

            float h10 = GunnerSkill.Handling(10), a10 = GunnerSkill.Aiming(10);
            float h0 = GunnerSkill.Handling(0), a0 = GunnerSkill.Aiming(0);
            Row("Flak 38, Shooting 10, Snapshot", h10, a10, 0.9f, 1f, AimMode.Snapshot, 1f, 1.8f);
            // R-CE's table has 0 here (aiming 1.2 without the stat's curve); with CE the verb reads aiming 0.8 and a
            // sway amplitude of 0.36 (Task 10, measured), which the shots show: a sine of 0.346 degrees fitted to 60 of them.
            Row("Flak 38, Shooting 10, Aimed", h10, a10, 0.9f, 1f, AimMode.AimedShot, 1f, 0.36f);
            Row("Flak 38, Shooting 0, Snapshot", h0, a0, 0.9f, 1f, AimMode.Snapshot, 1f, 3.15f);
            Row("Flak 38, Shooting 0, Aimed", h0, a0, 0.9f, 1f, AimMode.AimedShot, 1f, 2.52f);
            // R-CE's row used the manned Flak 38's gun (sway 0.9, sights 1): 0.21. The U-Flak 38's own gun has sway
            // 0.18 and sights 3.5, and its aiming 0.9 reads 0.7 after the curve; CE's verb reads 0.03548572 (measured).
            Row("U-Flak 38 (2.2 / 0.9 -> 0.7, gun 0.18 / 3.5), Aimed", 2.2f, GunnerSkill.AimingCurve(0.9f), 0.18f, 3.5f, AimMode.AimedShot, 1f, 0.0354857f);
            Row("155 mm direct, Shooting 10, Snapshot", h10, a10, 0.18f, 5f, AimMode.Snapshot, 1f, 0.36f);
            Row("155 mm direct, Shooting 10, Aimed", h10, a10, 0.18f, 5f, AimMode.AimedShot, 1f, 0.0144f);
            Row("88 mm Flak 41 (override 50 %), Shooting 10, Snapshot", h10, a10, 0.18f, 4f, AimMode.Snapshot, 0.5f, 0.18f);

            // The wander's periods: 286 ticks sideways, 381 up and down; the shooter's id shifts the phase.
            (float l0, float v0) = AccuracyModel.Sway(1f, 1000, 0);
            (float l1, float v1) = AccuracyModel.Sway(1f, 1000 + 286, 0);
            (float l2, float v2) = AccuracyModel.Sway(1f, 1000 + 381, 0);
            Near(l1, l0, 0.01f, "lateral period 286");
            Near(v2, v0, 0.01f, "vertical period 381");
            (float l3, _) = AccuracyModel.Sway(1f, 1000, 70);
            True(Math.Abs(l3 - l0) > 0.1f, "another shooter id sways at another phase");
        });

        Test("clamp_limits_sway_plus_recoil_not_spread", () =>
        {
            // Snapshot, Shooting 0: sway 3.15 deg, plus a recoil kick of 1 deg up and 1 sideways; clamp 2 / 2.
            AccuracyInputs i = Inputs(1f, 0.2f, 0.9f, 0.5f, 1f, AimMode.Snapshot, 1f, 1f);
            i.maxRotationDeviation = 2f;
            i.maxVerticalDeviation = 0.5f;
            float maxLat = 0f, maxVert = 0f;
            for (int t = 0; t < 400; t++)
            {
                i.tick = t;
                ShotDeviation c = AccuracyModel.Combine(i, 0f, 0f);
                maxLat = Math.Max(maxLat, Math.Abs(c.lateralDeg));
                maxVert = Math.Max(maxVert, Math.Abs(c.verticalDeg));
                // Spread is added after the clamp: the disc's rim adds its full radius on top.
                ShotDeviation r = AccuracyModel.Combine(i, 1f, 0f);
                Near(r.lateralDeg - c.lateralDeg, 0.5f, 1e-5f, "spread after the clamp (lateral), tick " + t);
                ShotDeviation u = AccuracyModel.Combine(i, 0f, -1f);
                Near(u.verticalDeg - c.verticalDeg, -0.5f, 1e-5f, "spread after the clamp (vertical), tick " + t);
            }
            Near(maxLat, 2f, 1e-5f, "sway + recoil clamped sideways to 2");
            Near(maxVert, 0.5f, 1e-5f, "sway + recoil clamped up and down to 0.5");
            (float bl, float bv) = AccuracyModel.Bounds(i);
            Near(bl, 2.5f, 1e-5f, "cone sideways = clamp + spread");
            Near(bv, 1f, 1e-5f, "cone up and down = clamp + spread");

            // Without a clamp the same shot goes beyond it.
            i.maxRotationDeviation = float.PositiveInfinity;
            i.maxVerticalDeviation = float.PositiveInfinity;
            float unclamped = 0f;
            for (int t = 0; t < 400; t++) { i.tick = t; unclamped = Math.Max(unclamped, Math.Abs(AccuracyModel.Combine(i, 0f, 0f).lateralDeg)); }
            True(unclamped > 3f, "no clamp: sway + recoil reach " + unclamped);
        });

        Test("accuracy_scales_and_tuning", () =>
        {
            // Each scale multiplies its own part only; the tuning's spread scale (1 by default) multiplies the spread.
            AccuracyInputs i = Inputs(2.5f, 1.2f, 0.9f, 0.25f, 1f, AimMode.Snapshot, 0.4f, 0.8f);
            i.tick = 100; i.shooterId = 5;
            (float sl, float sv) = AccuracyModel.Sway(1.8f, 100, 5);
            i.swayScale = 0.5f; i.recoilScale = 0.25f; i.spreadScale = 0.1f;
            ShotDeviation d = AccuracyModel.Combine(i, 0.6f, -0.8f);
            Near(d.lateralDeg, sl * 0.5f + 0.4f * 0.25f + 0.6f * 0.25f * 0.1f * CombatTuning.Current.spreadScale, 1e-5f, "lateral");
            Near(d.verticalDeg, sv * 0.5f + 0.8f * 0.25f - 0.8f * 0.25f * 0.1f * CombatTuning.Current.spreadScale, 1e-5f, "vertical");
        });

        Test("combat_math", () =>
        {
            Near(CombatMath.NormalizeAngle(-90f), 270f, 1e-4f, "NormalizeAngle(-90)");
            Near(CombatMath.NormalizeAngle(720f), 0f, 1e-4f, "NormalizeAngle(720)");
            Near(CombatMath.NormalizeAngle(359.5f), 359.5f, 1e-4f, "NormalizeAngle(359.5)");
            Near(CombatMath.SignedAngle(350f, 10f), 20f, 1e-4f, "SignedAngle(350, 10)");
            Near(CombatMath.SignedAngle(10f, 350f), -20f, 1e-4f, "SignedAngle(10, 350)");
            Near(CombatMath.SignedAngle(0f, 180f), 180f, 1e-4f, "SignedAngle(0, 180)");
            (float x, float y) = CombatMath.PointInUnitDisc(0.25f, 0.25f);
            Near(x, 0f, 1e-5f, "PointInUnitDisc(0.25, 0.25).x");
            Near(y, 0.5f, 1e-5f, "PointInUnitDisc(0.25, 0.25).y: radius sqrt(0.25)");
            // Uniform over the disc: half the points fall within radius sqrt(0.5).
            var rng = new Random(3);
            int inside = 0;
            for (int n = 0; n < 20000; n++)
            {
                (float px, float py) = CombatMath.PointInUnitDisc((float)rng.NextDouble(), (float)rng.NextDouble());
                if (px * px + py * py <= 0.5f) inside++;
            }
            Near(inside / 20000f, 0.5f, 0.02f, "half the disc's area within radius sqrt(0.5)");
            // CE's unit: a 165-speed round flies 2.75 cells per tick (measured with CE: 15 ticks to 40 cells).
            Near(CombatMath.CellsPerTick(165f), 2.75f, 1e-5f, "CellsPerTick(165)");
        });
        Test("vertical_at_target_and_aim_band", () =>
        {
            // A pawn is aimed at a height drawn in the band from 45 % to 85 % of its height (R-CE 2, "aim height"; with
            // CE a Flak 38's first shots pass a standing hostile 1.0 tall at 0.43-0.76, measured): the offset from its
            // centre is -0.05 to +0.35 of its height.
            Near(AccuracyModel.PawnAimOffset(1f, 0f), -0.05f, 1e-6f, "band's bottom");
            Near(AccuracyModel.PawnAimOffset(1f, 1f), 0.35f, 1e-6f, "band's top");
            Near(AccuracyModel.PawnAimOffset(1f, 0.5f), 0.15f, 1e-6f, "band's middle: 0.65 of the height");
            Near(AccuracyModel.PawnAimOffset(0.3f, 1f), 0.105f, 1e-6f, "a lying pawn's band is its own height's");
            // Up/down deviation at the target: distance x tan(angle), plus the aim's offset.
            Near(AccuracyModel.VerticalAtTarget(37f, 0f, 0.15f), 0.15f, 1e-6f, "no deviation: the aim's offset");
            Near(AccuracyModel.VerticalAtTarget(37f, 0.8341f, 0f), 37f * (float)Math.Tan(0.8341 * Math.PI / 180), 1e-5f, "the Flak 38's jolt at 37 cells");
            Near(AccuracyModel.VerticalAtTarget(37f, 0.8341f, 0f), 0.5386f, 1e-3f, "about 0.54 cells");
            Near(AccuracyModel.VerticalAtTarget(10f, -1f, -0.05f), -0.05f - 10f * (float)Math.Tan(Math.PI / 180), 1e-5f, "down");
            Near(AccuracyModel.VerticalAtTarget(0f, 5f, 0.2f), 0.2f, 1e-6f, "at distance 0");
            // A standing hostile 1.0 tall (half 0.5): shot 2's jolt (0.54) passes over unless the aim was at the band's
            // bottom: the share it hits is small (CE: 0.06 of 100 bursts).
            int hits = 0;
            for (int k = 0; k < 1000; k++)
            {
                float v = AccuracyModel.VerticalAtTarget(37f, 0.8341f, AccuracyModel.PawnAimOffset(1f, k / 999f));
                if (Math.Abs(v) <= 0.5f) hits++;
            }
            True(hits < 100, "shot 2 hits under a tenth of the time with no other deviation: " + hits);
        });

        Test("accuracy_scales_follow_amcs_arithmetic", () =>
        {
            // HarmonyPatches_AccuracyControl's arithmetic: base = slider, or with an override slider + override x
            // (1 - slider/100); reduction = 100 - (100 - base) x the FCS item's multiplier; scale = 1 - reduction/100
            // when the reduction is above 0 (none otherwise), never below 0.
            Near(AccuracyScales.Reduction(0f, null, 1f), 0f, 1e-5f, "nothing set");
            Near(AccuracyScales.Reduction(90f, null, 1f), 90f, 1e-5f, "slider 90");
            Near(AccuracyScales.Reduction(0f, 50f, 1f), 50f, 1e-5f, "override 50 % alone");
            Near(AccuracyScales.Reduction(20f, 50f, 1f), 60f, 1e-5f, "slider 20 and override 50 %: 20 + 50 x 0.8");
            Near(AccuracyScales.Reduction(0f, null, 0.85f), 15f, 1e-5f, "FCS Basic's 0.85 alone");
            Near(AccuracyScales.Reduction(20f, 50f, 0.5f), 80f, 1e-5f, "slider 20, override 50 %, FCS 0.5");
            Near(AccuracyScales.Scale(0f), 1f, 1e-6f, "no reduction");
            Near(AccuracyScales.Scale(90f), 0.1f, 1e-6f, "90 %");
            Near(AccuracyScales.Scale(100f), 0f, 1e-6f, "100 %");
            Near(AccuracyScales.Scale(150f), 0f, 1e-6f, "never below 0");
            Near(AccuracyScales.Scale(-20f), 1f, 1e-6f, "a negative reduction (an FCS multiplier above 1) changes nothing, as with CE");
            Near(AccuracyScales.ScaleFor(90f, null, 1f), 0.1f, 1e-6f, "ScaleFor: slider 90");
            Near(AccuracyScales.ScaleFor(0f, null, 0.15f), 0.15f, 1e-5f, "ScaleFor: FCS Spacer's 0.15");
        });
    }
}
