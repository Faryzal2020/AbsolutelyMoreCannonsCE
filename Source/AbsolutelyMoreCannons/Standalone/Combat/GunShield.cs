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
            float gunnerBottom, float gunnerTop, float roll, bool explosive, bool sharp, float penetrationMm, float shieldArmorMm)
        {
            float height = HitHeight(gunnerBottom, gunnerTop, roll);
            var shot = new ShieldShot { outcome = ShieldOutcome.NotCovered, height = height, remainingMm = 0f };
            if (!OpenTopGeometry.IsShieldCovered(shotDirX, shotDirZ, topAngleDeg, shieldArc, shieldHeight, height, closedTop))
            {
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
