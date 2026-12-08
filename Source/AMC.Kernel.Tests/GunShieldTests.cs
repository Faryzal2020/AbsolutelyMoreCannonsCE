using AbsolutelyMoreCannons.Standalone.Combat;

// GunShield: the open-top gun shield without CE (phase 5 Task 17). The Flak 38's numbers: a 100 degree arc, a shield
// 0.85 high, 10 mm of plate; its seated gunner's box runs from 0.1 to 1.1 (barrelHeight 1.1, a human 1.0 tall).
internal static partial class Program
{
    private const float FlakArc = 100f, FlakShield = 0.85f, FlakArmour = 10f, FlakBottom = 0.1f, FlakTop = 1.1f;

    // A shot travelling along (dx, dz) at the Flak 38's gunner, its top facing north (0), at roll `roll`.
    private static ShieldShot Flak(float dx, float dz, float roll, bool explosive = false, bool sharp = true, float mm = 3.3f)
        => GunShield.Resolve(dx, dz, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, roll, explosive, sharp, mm, FlakArmour);

    private static void GunShieldTests()
    {
        Test("gun_shield_front_low_is_stopped_high_is_not", () =>
        {
            // From the north (travelling south): heights 0.1 + roll x 1.0.
            ShieldShot low = Flak(0f, -1f, 0.5f);
            True(low.outcome == ShieldOutcome.Stopped, "front, height 0.6: stopped");
            Near(low.height, 0.6f, 1e-5f, "front, roll 0.5: height 0.6");
            True(Flak(0f, -1f, 0.75f).outcome == ShieldOutcome.Stopped, "front, height 0.85 (the shield's top): stopped");
            True(Flak(0f, -1f, 0.8f).outcome == ShieldOutcome.NotCovered, "front, height 0.9: over the shield");
            True(Flak(0f, -1f, 0f).outcome == ShieldOutcome.Stopped, "front, roll 0: his lowest point, stopped");
        });

        Test("gun_shield_side_and_rear_are_open", () =>
        {
            foreach (float roll in new[] { 0f, 0.3f, 0.6f, 0.99f })
            {
                True(Flak(0f, 1f, roll).outcome == ShieldOutcome.NotCovered, "rear (travelling north), roll " + roll);
                True(Flak(-1f, 0f, roll).outcome == ShieldOutcome.NotCovered, "side (from the east), roll " + roll);
                True(Flak(1f, 0f, roll).outcome == ShieldOutcome.NotCovered, "side (from the west), roll " + roll);
            }
        });

        Test("gun_shield_arc_edge", () =>
        {
            // The arc is centred on the top's facing: half of it (50 degrees) each side. A shot from 49 degrees east of north
            // is in it, one from 51 is not.
            float In(float fromDeg) => fromDeg * (float)System.Math.PI / 180f;
            ShieldShot inside = Flak(-(float)System.Math.Sin(In(49f)), -(float)System.Math.Cos(In(49f)), 0.2f);
            ShieldShot outside = Flak(-(float)System.Math.Sin(In(51f)), -(float)System.Math.Cos(In(51f)), 0.2f);
            True(inside.outcome == ShieldOutcome.Stopped, "from 49 degrees: stopped");
            True(outside.outcome == ShieldOutcome.NotCovered, "from 51 degrees: open");
            // The arc turns with the top: top at 90 (east), a shot from the east is stopped, one from the north is not.
            True(GunShield.Resolve(-1f, 0f, 90f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.Stopped, "top east, from the east");
            True(GunShield.Resolve(0f, -1f, 90f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.NotCovered, "top east, from the north");
        });

        Test("gun_shield_none_all_round_and_closed_top", () =>
        {
            True(GunShield.Resolve(0f, -1f, 0f, 0f, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.NotCovered, "arc 0: no shield");
            True(GunShield.Resolve(0f, 1f, 0f, 360f, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.Stopped, "arc 360: from the rear too");
            True(GunShield.Resolve(0f, -1f, 0f, FlakArc, FlakShield, true, FlakBottom, FlakTop, 0.99f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.Stopped, "closed top: stopped at any height in the arc");
            True(GunShield.Resolve(0f, 1f, 0f, FlakArc, FlakShield, true, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour).outcome == ShieldOutcome.NotCovered, "closed top, open back: the rear is open");
        });

        Test("gun_shield_penetration", () =>
        {
            ShieldShot ap = Flak(0f, -1f, 0.3f, mm: 30f);
            True(ap.outcome == ShieldOutcome.Pierced, "30 mm sharp through 10 mm: pierced");
            Near(ap.remainingMm, 20f, 1e-4f, "30 mm through 10 mm: 20 mm left");
            True(Flak(0f, -1f, 0.3f, mm: 3.3f).outcome == ShieldOutcome.Stopped, "a rifle's 3.3 mm: stopped");
            True(Flak(0f, -1f, 0.3f, mm: 10f).outcome == ShieldOutcome.Stopped, "exactly the plate's 10 mm: stopped");
            True(Flak(0f, -1f, 0.3f, sharp: false, mm: 300f).outcome == ShieldOutcome.Stopped, "blunt only, however strong: stopped");
            True(Flak(0f, -1f, 0.3f, explosive: true, mm: 30f).outcome == ShieldOutcome.Stopped, "an explosive round: stopped (its blast is judged from the seat)");
            True(Flak(0f, -1f, 0.9f, mm: 30f).outcome == ShieldOutcome.NotCovered, "over the shield, the plate is not met");
            Near(Flak(0f, -1f, 0.3f, mm: 3.3f).remainingMm, 0f, 0f, "stopped: nothing left");
        });

        Test("gun_shield_stop_share", () =>
        {
            // The share of the gunner's box at or below the shield: (0.85 - 0.1) / 1.0 on the Flak 38.
            Near(GunShield.StopShare(FlakShield, FlakBottom, FlakTop, false), 0.75f, 1e-5f, "Flak 38: 0.75");
            Near(GunShield.StopShare(2f, FlakBottom, FlakTop, false), 1f, 0f, "a shield above his head: 1");
            Near(GunShield.StopShare(0.05f, FlakBottom, FlakTop, false), 0f, 0f, "a shield below his feet: 0");
            Near(GunShield.StopShare(0.5f, FlakBottom, FlakTop, true), 1f, 0f, "closed top: 1");
            Near(GunShield.StopShare(0.5f, 1f, 1f, false), 0f, 0f, "no height, shield below: 0 (no NaN)");
            Near(GunShield.StopShare(1.5f, 1f, 1f, false), 1f, 0f, "no height, shield above: 1 (no NaN)");
            // Rolls spread evenly over [0, 1) are stopped in that share: a shot is as likely at any height of him.
            int stopped = 0;
            for (int i = 0; i < 1000; i++)
            {
                if (Flak(0f, -1f, i / 1000f).outcome == ShieldOutcome.Stopped) stopped++;
            }
            Near(stopped, 751, 1, "1000 even rolls from the front");
        });

        Test("gun_shield_own_turret_skipped_all_sides", () =>
        {
            // O9 / TODO 132: for a shielded partial-fill turret, skipped from every side so vanilla corner-cell cover
            // is never asymmetric (still false for arc 0 or full-fill turrets).
            True(GunShield.OwnTurretSkipped(0f, -1f, 0f, FlakArc, false), "from the front: skipped");
            True(GunShield.OwnTurretSkipped(0f, 1f, 0f, FlakArc, false), "from the rear: skipped on shielded turret");
            True(GunShield.OwnTurretSkipped(-1f, 0f, 0f, FlakArc, false), "from the west: skipped on shielded turret");
            True(GunShield.OwnTurretSkipped(1f, 0f, 0f, FlakArc, false), "from the east: skipped on shielded turret");
            True(!GunShield.OwnTurretSkipped(0f, -1f, 0f, 0f, false), "no shield (arc 0): never skipped");
            True(!GunShield.OwnTurretSkipped(0f, -1f, 0f, FlakArc, true), "a full-fill turret still stops a shot");
            True(GunShield.OwnTurretSkipped(0f, 1f, 0f, 360f, false), "an all-round shield: from the rear too");
        });

        Test("gun_shield_symmetric_hull_cover", () =>
        {
            float hullH = GunShield.HullHeight(0.7f);
            Near(hullH, 0.42f, 1e-5f, "Flak 38 hull height at fill 0.7");
            Near(GunShield.HullHeight(0.2f), 0f, 0f, "low fill <= 0.2 has no hull cover");
            // Roll 0.2 -> height 0.3 <= 0.42: HullStopped identically from west, east, and south.
            True(GunShield.Resolve(1f, 0f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.HullStopped, "west low shot hits hull");
            True(GunShield.Resolve(-1f, 0f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.HullStopped, "east low shot hits hull");
            True(GunShield.Resolve(0f, 1f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.2f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.HullStopped, "south low shot hits hull");
            // Roll 0.5 -> height 0.6 > 0.42: NotCovered outside the arc.
            True(GunShield.Resolve(1f, 0f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.5f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.NotCovered, "west mid shot passes hull");
            True(GunShield.Resolve(-1f, 0f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.5f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.NotCovered, "east mid shot passes hull");
            True(GunShield.Resolve(0f, 1f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.5f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.NotCovered, "south mid shot passes hull");
            // Inside the arc, high shot above shield (roll 0.85 -> 0.95) does not trigger HullStopped.
            True(GunShield.Resolve(0f, -1f, 0f, FlakArc, FlakShield, false, FlakBottom, FlakTop, 0.85f, false, true, 3f, FlakArmour, 0.7f).outcome == ShieldOutcome.NotCovered, "front high shot over shield");
        });

        Test("gun_shield_body_band_on_the_seated_box", () =>
        {
            // The band of the height on his seated box (0.1-1.1), not on a box from the ground: below 45 % the bottom,
            // below 85 % the middle, else the top.
            Eq(GunShield.BodyBand(0.1f, FlakBottom, FlakTop), 0, "his lowest point: bottom");
            Eq(GunShield.BodyBand(0.54f, FlakBottom, FlakTop), 0, "0.54 (44 %): bottom");
            Eq(GunShield.BodyBand(0.56f, FlakBottom, FlakTop), 1, "0.56 (46 %): middle");
            Eq(GunShield.BodyBand(0.85f, FlakBottom, FlakTop), 1, "0.85, the shield's top (75 %): middle");
            Eq(GunShield.BodyBand(0.96f, FlakBottom, FlakTop), 2, "0.96 (86 %): top");
            Eq(GunShield.BodyBand(0.5f, 1f, 1f), 0, "no height: bottom (no NaN)");
        });

        Test("gun_shield_hit_height", () =>
        {
            Near(GunShield.HitHeight(FlakBottom, FlakTop, 0f), 0.1f, 1e-6f, "roll 0: his lowest point");
            Near(GunShield.HitHeight(FlakBottom, FlakTop, 0.999f), 1.099f, 1e-5f, "roll near 1: his head");
            Near(GunShield.HitHeight(FlakBottom, FlakTop, -1f), 0.1f, 1e-6f, "a roll below 0 is clamped");
            Near(GunShield.HitHeight(FlakBottom, FlakTop, 2f), 1.1f, 1e-6f, "a roll above 1 is clamped");
        });
    }
}
