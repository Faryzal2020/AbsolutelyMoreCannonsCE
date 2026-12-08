using System;
using AbsolutelyMoreCannons.Standalone.Combat;

// FragmentSpray: how far a fragment flies before it meets the ground, and a spray's headings (R-CE section 5).
internal static partial class Program
{
    private static void FragmentSprayTests()
    {
        Test("fragment_ground_distances", () =>
        {
            // R-CE 5 "How far they matter": Fragment_Large (speed 60) and Fragment_Small (40), gravity factor 5.
            Within(FragmentSpray.GroundDistance(60f, 0.5f, 0f, 5f), 6.4f, 0.10f, "Large at 0.5 deg");
            Within(FragmentSpray.GroundDistance(60f, 5f, 0f, 5f), 64f, 0.10f, "Large at 5 deg");
            Within(FragmentSpray.GroundDistance(60f, 10f, 0f, 5f), 126f, 0.10f, "Large at 10 deg");
            Within(FragmentSpray.GroundDistance(40f, 0.5f, 0f, 5f), 3f, 0.10f, "Small at 0.5 deg");
            Within(FragmentSpray.GroundDistance(40f, 5f, 0f, 5f), 28f, 0.10f, "Small at 5 deg");
            Within(FragmentSpray.GroundDistance(40f, 10f, 0f, 5f), 56f, 0.10f, "Small at 10 deg");
            // Downward from height 1 (a burst on a pawn): at most 5.7 cells.
            Within(FragmentSpray.GroundDistance(60f, -10f, 1f, 5f), 5.7f, 0.10f, "Large at -10 deg from height 1");
            Within(FragmentSpray.GroundDistance(40f, -10f, 1f, 5f), 5.7f, 0.10f, "Small at -10 deg from height 1");
            True(FragmentSpray.GroundDistance(60f, -90f, 1f, 5f) < 0.01f, "straight down from height 1");
            // Flat on the ground and zero speed: nowhere.
            Near(FragmentSpray.GroundDistance(60f, 0f, 0f, 5f), 0f, 1e-5f, "flat from the ground");
            Near(FragmentSpray.GroundDistance(0f, 10f, 0f, 5f), 0f, 0f, "speed 0");
        });

        Test("downward_spray_stays_in_the_burst_cell", () =>
        {
            Near(FragmentSpray.GroundDistance(60f, -10f, 0f, 5f), 0f, 0f, "Large at -10 deg from the ground");
            Near(FragmentSpray.GroundDistance(40f, -90f, 0f, 5f), 0f, 0f, "Small at -90 deg from the ground");
            var spray = new (float headingDeg, float distance)[47];
            var i = new FragmentInputs { speed = 60f, angleMinDeg = -90f, angleMaxDeg = -10f, height = 0f, gravityFactor = 5f };
            var rng = new Random(1);
            FragmentSpray.Fill(spray, i, () => (float)rng.NextDouble());
            foreach (var f in spray) True(f.distance < 0.5f, "downward fragment ends in the burst cell: " + f.distance);
        });

        Test("fragment_spray_shape", () =>
        {
            // A flat spray (0~10 deg) of Large fragments: headings all round, ends spread out to about 126 cells,
            // with the median near 64 (CE measured 54-67 on median, up to about 125).
            var spray = new (float headingDeg, float distance)[4000];
            var i = new FragmentInputs { speed = 60f, angleMinDeg = 0f, angleMaxDeg = 10f, height = 0f, gravityFactor = 5f, shellHeadingDeg = 30f };
            var rng = new Random(2);
            FragmentSpray.Fill(spray, i, () => (float)rng.NextDouble());
            float[] d = new float[spray.Length];
            int[] quadrant = new int[4];
            for (int k = 0; k < spray.Length; k++)
            {
                d[k] = spray[k].distance;
                True(spray[k].headingDeg >= 0f && spray[k].headingDeg < 360f, "heading in [0, 360)");
                quadrant[(int)(spray[k].headingDeg / 90f) % 4]++;
            }
            Array.Sort(d);
            Within(d[d.Length / 2], 63.8f, 0.10f, "median end");
            True(d[d.Length - 1] <= 125.7f && d[d.Length - 1] > 120f, "largest end about 126: " + d[d.Length - 1]);
            foreach (int q in quadrant) Near(q / 4000f, 0.25f, 0.03f, "a quarter of the headings in each quadrant");

            // The default range (0.5~5 deg) from above the ground reaches down to -30 deg x height.
            var air = new FragmentInputs { speed = 60f, height = 1f, gravityFactor = 5f };
            True(air.angleMinDeg == 0.5f && air.angleMaxDeg == 5f, "default angle range 0.5~5");
            Near(FragmentSpray.LowestAngle(air), -30f, 1e-5f, "lowest angle at height 1");
            var low = new FragmentInputs { speed = 60f, height = 0.05f, gravityFactor = 5f };
            Near(FragmentSpray.LowestAngle(low), 0.5f, 1e-5f, "lowest angle at height 0.05");
            var set = new FragmentInputs { speed = 60f, angleMinDeg = 0f, angleMaxDeg = 10f, height = 1f, gravityFactor = 5f };
            Near(FragmentSpray.LowestAngle(set), 0f, 1e-5f, "a def's own range is kept");
            // A narrow heading range is centred on the shell's heading offset.
            var cone = new FragmentInputs { speed = 60f, xzMinDeg = -10f, xzMaxDeg = 10f, shellHeadingDeg = 0f, gravityFactor = 5f };
            var few = new (float headingDeg, float distance)[200];
            FragmentSpray.Fill(few, cone, () => (float)rng.NextDouble());
            foreach (var f in few) True(f.headingDeg <= 10f || f.headingDeg >= 350f, "heading within +-10 of 0: " + f.headingDeg);
        });

        Test("fill_is_deterministic_for_a_seed", () =>
        {
            var i = new FragmentInputs { speed = 60f, angleMinDeg = 0f, angleMaxDeg = 10f, height = 0.5f, gravityFactor = 5f, shellHeadingDeg = 123f };
            var a = new (float headingDeg, float distance)[47];
            var b = new (float headingDeg, float distance)[47];
            var c = new (float headingDeg, float distance)[47];
            var r1 = new Random(42);
            var r2 = new Random(42);
            var r3 = new Random(43);
            FragmentSpray.Fill(a, i, () => (float)r1.NextDouble());
            FragmentSpray.Fill(b, i, () => (float)r2.NextDouble());
            FragmentSpray.Fill(c, i, () => (float)r3.NextDouble());
            bool same = true, differs = false;
            for (int k = 0; k < a.Length; k++)
            {
                same &= a[k].headingDeg == b[k].headingDeg && a[k].distance == b[k].distance;
                differs |= a[k].headingDeg != c[k].headingDeg || a[k].distance != c[k].distance;
            }
            True(same, "the same seed gives the same spray");
            True(differs, "another seed gives another spray");
        });
    }
}
