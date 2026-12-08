using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>What an open-top turret's gun shield does to one shot at its seated gunner.</summary>
    public enum ShieldOutcome
    {
        /// <summary>The shield is not in the way (outside its arc, or over it): the gunner is hit as anyone is.</summary>
        NotCovered,
        /// <summary>The shield stops the shot: it strikes the turret instead.</summary>
        Stopped,
        /// <summary>The shield is struck (the turret takes the hit) and the round goes through to the gunner.</summary>
        Pierced,
        /// <summary>Outside the shield's arc, a low shot strikes the turret's hull instead of the gunner.</summary>
        HullStopped,
    }

    /// <summary>One shot's result at the shield.</summary>
    public struct ShieldShot
    {
        public ShieldOutcome outcome;
        /// <summary>Where on the gunner the shot would strike, in cells above the ground.</summary>
        public float height;
        /// <summary><see cref="ShieldOutcome.Pierced"/>: the mm RHA the round keeps after the plate; else 0.</summary>
        public float remainingMm;
    }

    /// <summary>
    /// The open-top gun shield without Combat Extended (phase 5 Task 17; R-CE 9, the design's "block chance by front
    /// arc"). A shot at a seated gunner is as likely at any height of his box (<paramref name="gunnerBottom"/> to
    /// <paramref name="gunnerTop"/>, the shared <c>OpenTopGeometry.GunnerVerticalRange</c>): a roll picks the height. The
    /// shield covers it when the shot comes from inside the arc centred on the top's facing and strikes at or below the
    /// shield's height (a closed top: at any height), as <c>OpenTopGeometry.IsShieldCovered</c> decides with Combat
    /// Extended. A covered shot strikes the turret; a non-explosive Sharp round whose mm exceed the plate's goes on to the
    /// gunner with the rest (<c>OpenTopGeometry.PenetratesShield</c>, <c>RemainingPenetration</c>); a Blunt-only or
    /// explosive round never does (an explosive one's blast is judged from the seat cell, as with Combat Extended). No
    /// game type.
    /// </summary>
    public static class GunShield
    {
        /// <summary>The height a <paramref name="roll"/> in [0, 1) picks on a box from <paramref name="bottom"/> to <paramref name="top"/>.</summary>
        public static float HitHeight(float bottom, float top, float roll)
        {
            float r = Math.Clamp(roll, 0f, 1f);
            return bottom + r * Math.Max(0f, top - bottom);
        }

        /// <summary>Below this share of his height a hit is on the body's bottom band (CE's and the kernel's 0.45).</summary>
        public const float BottomBandTop = 0.45f;

        /// <summary>Below this share of his height a hit is on the middle band, above it on the top (0.85).</summary>
        public const float MiddleBandTop = 0.85f;

        /// <summary>
        /// The body band (0 bottom, 1 middle, 2 top) of a hit at <paramref name="height"/> on a box from
        /// <paramref name="bottom"/> to <paramref name="top"/>: the share of the box below it against 0.45 and 0.85 (fix
        /// round 1: on the seated box the height was rolled on, not on a box from the ground).
        /// </summary>
        public static int BodyBand(float height, float bottom, float top)
        {
            float h = top - bottom;
            if (!(h > 0f)) return 0;
            float share = (height - bottom) / h;
            return share < BottomBandTop ? 0 : share < MiddleBandTop ? 1 : 2;
        }

        /// <summary>Share of a partial-fill turret's fillPercent used as its symmetric hull height above ground.</summary>
        public const float HullHeightFactor = 0.6f;

        /// <summary>Symmetric hull height above the ground for a partial-fill turret (0 when fillPercent is at most 0.2).</summary>
        public static float HullHeight(float fillPercent) => fillPercent > 0.2f ? fillPercent * HullHeightFactor : 0f;

        /// <summary>
        /// True when a shot travelling along (<paramref name="shotDirX"/>, <paramref name="shotDirZ"/>) whose intended
        /// target is the shielded gunner of a turret whose top faces <paramref name="topAngleDeg"/> must not meet that
        /// turret on the way as cover (O9 / TODO 132): for a shielded partial-fill turret, his own turret is skipped
        /// from every direction so vanilla's corner-cell cover is never asymmetric; inside the shield arc the shield
        /// decides on arrival, and outside the arc <see cref="HullHeight"/> decides symmetrically.
        /// A full-fill turret still stops a shot as a wall does; an unshielded turret keeps vanilla's cover.
        /// </summary>
        public static bool OwnTurretSkipped(float shotDirX, float shotDirZ, float topAngleDeg, float shieldArc, bool fullFill)
        {
            return !fullFill && shieldArc > 0f;
        }

        /// <summary>
        /// The share of the gunner's box at or below the shield (a closed top: all of it): the chance that a shot from
        /// inside the arc is stopped.
        /// </summary>
        public static float StopShare(float shieldHeight, float bottom, float top, bool closedTop)
        {
            if (closedTop) return 1f;
            float h = top - bottom;
            if (!(h > 0f)) return shieldHeight >= bottom ? 1f : 0f;
            return Math.Clamp((shieldHeight - bottom) / h, 0f, 1f);
        }

        /// <summary>
        /// The shield's result for a shot travelling along (<paramref name="shotDirX"/>, <paramref name="shotDirZ"/>) at a
        /// gunner seated on a top facing <paramref name="topAngleDeg"/> (compass degrees), with a shield of
        /// <paramref name="shieldArc"/> degrees, <paramref name="shieldHeight"/> cells high and
        /// <paramref name="shieldArmorMm"/> mm RHA; the round carries <paramref name="penetrationMm"/> mm (sharp) and is
        /// <paramref name="sharp"/> and/or <paramref name="explosive"/>.
        /// </summary>
        public static ShieldShot Resolve(float shotDirX, float shotDirZ, float topAngleDeg, float shieldArc, float shieldHeight, bool closedTop,
            float gunnerBottom, float gunnerTop, float roll, bool explosive, bool sharp, float penetrationMm, float shieldArmorMm,
            float hullFillPercent = 0f)
        {
            float height = HitHeight(gunnerBottom, gunnerTop, roll);
            var shot = new ShieldShot { outcome = ShieldOutcome.NotCovered, height = height, remainingMm = 0f };
            if (!OpenTopGeometry.IsShieldCovered(shotDirX, shotDirZ, topAngleDeg, shieldArc, shieldHeight, height, closedTop))
            {
                if (!OpenTopGeometry.InShieldArc(shotDirX, shotDirZ, topAngleDeg, shieldArc) && height <= HullHeight(hullFillPercent))
                {
                    shot.outcome = ShieldOutcome.HullStopped;
                }

                return shot;
            }

            if (!explosive && OpenTopGeometry.PenetratesShield(sharp, penetrationMm, shieldArmorMm))
            {
                shot.outcome = ShieldOutcome.Pierced;
                shot.remainingMm = OpenTopGeometry.RemainingPenetration(penetrationMm, shieldArmorMm);
                return shot;
            }

            shot.outcome = ShieldOutcome.Stopped;
            return shot;
        }
    }
}
