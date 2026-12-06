using System;
using AbsolutelyMoreCannons.Standalone.Combat;

// MountedRecoil: AMC's own mounted recoil model (BackendCE/HarmonyPatches_TurretRecoil.cs), R-CE 1.6.
internal static partial class Program
{
    private static void MountedRecoilTests()
    {
        Test("mounted_recoil_first_shot_is_clean", () =>
        {
            var i = new RecoilInputs { recoil = 1f, actuatorStrength = 1.4375f };
            foreach (float r in new[] { 0f, 0.3f, 0.999f })
            {
                (float lat, float vert) = MountedRecoil.Offset(i, 0, 0.2f, -0.1f, r, 1f - r);
                Near(lat, 0f, 0f, "first shot lateral, rand " + r);
                Near(vert, 0f, 0f, "first shot vertical, rand " + r);
            }
            // No recoil, no offset on any shot.
            var none = new RecoilInputs { recoil = 0f, actuatorStrength = 1.4375f };
            (float l2, float v2) = MountedRecoil.Offset(none, 3, 0f, 0f, 0.9f, 0.1f);
            Near(l2, 0f, 0f, "recoil 0 lateral");
            Near(v2, 0f, 0f, "recoil 0 vertical");
        });

        Test("mounted_recoil_flak38_jolt", () =>
        {
            // Flak 38: recoil 1, actuator 1.4375 (4 settle shots). Random draws at the middle: no vibration.
            var i = new RecoilInputs { recoil = 1f, actuatorStrength = 1.4375f };
            float[] want = { 0.83f, -0.23f, 0.03f };
            for (int n = 1; n <= 3; n++)
            {
                (float lat, float vert) = MountedRecoil.Offset(i, n, 0f, 0f, 0.5f, 0.5f);
                Near(vert, want[n - 1], 0.02f, "Flak 38 shot " + (n + 1) + " vertical");
                Near(lat, 0f, 1e-6f, "Flak 38 shot " + (n + 1) + " lateral");
            }
            // From shot 5 on the jolt has settled.
            (float _, float v5) = MountedRecoil.Offset(i, 4, 0f, 0f, 0.5f, 0.5f);
            Near(v5, 0f, 1e-6f, "Flak 38 shot 5 vertical");
            Eq(MountedRecoil.SettleShots(i), 4, "Flak 38 settle shots");

            // 155 mm GCT direct: recoil 0.25, actuator 2 (3 settle shots): shot 2 +0.18, shot 3 -0.05.
            var g = new RecoilInputs { recoil = 0.25f, actuatorStrength = 2f };
            Eq(MountedRecoil.SettleShots(g), 3, "155 mm settle shots");
            Near(MountedRecoil.Offset(g, 1, 0f, 0f, 0.5f, 0.5f).vertical, 0.18f, 0.01f, "155 mm shot 2 vertical");
            Near(MountedRecoil.Offset(g, 2, 0f, 0f, 0.5f, 0.5f).vertical, -0.05f, 0.01f, "155 mm shot 3 vertical");
        });

        Test("mounted_recoil_vibration", () =>
        {
            // After the jolt: uniform in +-recoil x 0.25 / actuator sideways and half of it up and down, smoothed 60 %
            // toward the previous shot's offset.
            var i = new RecoilInputs { recoil = 1f, actuatorStrength = 1.4375f };
            float amp = 0.25f / 1.4375f;
            (float l, float v) = MountedRecoil.Offset(i, 6, 0f, 0f, 1f, 0f);
            Near(l, 0.4f * amp, 1e-5f, "vibration at its top sideways, from 0");
            Near(v, -0.4f * amp * 0.5f, 1e-5f, "vibration at its bottom up and down, from 0");
            (float l2, float v2) = MountedRecoil.Offset(i, 7, 0.1f, 0.05f, 0.5f, 0.5f);
            Near(l2, 0.6f * 0.1f, 1e-5f, "smoothed toward the previous sideways offset");
            Near(v2, 0.6f * 0.05f, 1e-5f, "smoothed toward the previous vertical offset");
            // The vibration part of the vertical offset is given out for the next shot's smoothing.
            MountedRecoil.Offset(i, 1, 0f, 0f, 0.5f, 1f, out float vib);
            float t = 1.35f + (1f - 1.35f) * (1f / 4f);
            Near(vib, 0.4f * amp * t * 0.5f, 1e-5f, "vibration part of shot 2 (wider during the jolt)");
            // Over many shots it stays within its amplitude and is centred.
            var rng = new Random(11);
            float pl = 0f, pv = 0f, sum = 0f, largest = 0f;
            for (int n = 10; n < 5010; n++)
            {
                (float a, float b) = MountedRecoil.Offset(i, n, pl, pv, (float)rng.NextDouble(), (float)rng.NextDouble(), out float pvNext);
                pl = a; pv = pvNext; sum += a;
                largest = Math.Max(largest, Math.Abs(a));
            }
            True(largest <= amp + 1e-6f, "steady vibration within +-" + amp + ": " + largest);
            Near(sum / 5000f, 0f, 0.01f, "steady vibration centred");
        });

        Test("mounted_recoil_direct_control", () =>
        {
            // A hand-laid mount: a poor gunner (handling 0.5) adds directControlMaxSkillPenalty (0.75); a perfect one
            // (4.5) nothing.
            var m = new RecoilInputs { recoil = 1f, actuatorStrength = 1f };
            var d = new RecoilInputs { recoil = 1f, actuatorStrength = 1f, directMechanical = true, handling = 0.5f };
            var p = new RecoilInputs { recoil = 1f, actuatorStrength = 1f, directMechanical = true, handling = 4.5f };
            float vm = MountedRecoil.Offset(m, 1, 0f, 0f, 0.5f, 0.5f).vertical;
            Near(MountedRecoil.Offset(d, 1, 0f, 0f, 0.5f, 0.5f).vertical, vm * 1.75f, 1e-5f, "poor gunner x1.75");
            Near(MountedRecoil.Offset(p, 1, 0f, 0f, 0.5f, 0.5f).vertical, vm, 1e-5f, "perfect gunner x1");
            Near(vm, 1f, 1e-5f, "actuator 1: the jolt's peak is the recoil");
        });
    }
}
