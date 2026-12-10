using System;

namespace AbsolutelyMoreCannons.Standalone.Combat
{
    /// <summary>
    /// The kernel's armour model for AMC's own hits (TODO 115). It replaces vanilla's deflected / halved / full roll with
    /// CE's proportional loss: a sharp hit loses (P - A) / P of its damage through a layer and spends A of its
    /// penetration; a stopped hit leaves behind-armour blunt trauma. The formula is pure; the game-side resolver feeds
    /// it each apparel layer and the pawn's natural armour.
    /// </summary>
    public static class ArmorRules
    {
        /// <summary>Damage left after a layer of <paramref name="armor"/> by a hit with <paramref name="penetration"/>.</summary>
        public static float Through(float damage, float penetration, float armor)
        {
            if (!(damage > 0f) || !(penetration > 0f))
            {
                return 0f;
            }

            float left = Math.Max(0f, penetration - armor);
            return damage * left / penetration;
        }

        /// <summary>Penetration left after a layer of <paramref name="armor"/>.</summary>
        public static float PenetrationAfter(float penetration, float armor)
            => Math.Max(0f, penetration - Math.Max(0f, armor));

        /// <summary>
        /// Blunt trauma a stopped hit leaves in the flesh: damage x factor x min(1, P / A). A zero or negative armour
        /// stops nothing.
        /// </summary>
        public static float Trauma(float damage, float penetration, float armor, float factor)
        {
            if (!(damage > 0f) || !(factor > 0f) || !(armor > 0f))
            {
                return 0f;
            }

            float share = Math.Min(1f, Math.Max(0f, penetration) / armor);
            return damage * factor * share;
        }

        /// <summary>
        /// A blast's damage on a neighbouring body part: <paramref name="steps"/> 0 for the struck part (full), 1 for its
        /// parent (<c>falloff</c>), 2 for its children and siblings (<c>falloff</c> squared: 50 % / 25 % by default).
        /// </summary>
        public static float SpreadDamage(float damage, float falloff, int steps)
        {
            if (!(damage > 0f) || !(falloff > 0f))
            {
                return 0f;
            }

            return damage * (float)Math.Pow(Math.Min(1f, falloff), Math.Max(0, steps));
        }

        /// <summary>Damage beyond a body part's hit points that may carry to its parent part.</summary>
        public static float Overkill(float damage, float partHealth, float share)
        {
            if (!(damage > 0f) || !(partHealth > 0f) || !(share > 0f))
            {
                return 0f;
            }

            return Math.Max(0f, damage - partHealth) * Math.Min(1f, share);
        }

        /// <summary>
        /// CE's sharp partial-penetration blunt hit: cbrt(blunt MPa x 10000) / 10 x damage / base damage, scaled by
        /// how much of the penetration the layer spent (armor / penetration; 1 when the hit was stopped).
        /// </summary>
        public static float SharpBlunt(float damage, float bluntMpa, float baseDamage, float armor, float penetration)
        {
            if (!(damage > 0f) || !(bluntMpa > 0f) || !(baseDamage > 0f) || !(armor > 0f))
            {
                return 0f;
            }

            float scale = (float)Math.Cbrt(bluntMpa * 10000.0) / 10f;
            float spent = penetration > 0f ? Math.Min(1f, armor / penetration) : 1f;
            return scale * (damage / baseDamage) * spent;
        }

        // The marker the ArmorUtility prefix checks: an AMC hit is being applied, and whether it is an explosion (whose
        // vanilla Sharp Bomb damage must be judged against blunt armour, as Combat Extended does).
        [ThreadStatic] private static int activeDepth;
        [ThreadStatic] private static bool explosion;
        [ThreadStatic] private static bool overkillHit;

        public static bool Active => activeDepth > 0;
        public static bool ExplosionHit => explosion;
        public static bool OverkillHit
        {
            get => overkillHit;
            set => overkillHit = value;
        }

        /// <summary>The damage the resolver left for the last AMC hit on a pawn, before vanilla's part cap.</summary>
        [ThreadStatic] public static float LastResolvedDamage;

        /// <summary>The round's blunt penetration (MPa) and base damage for sharp partial-penetration trauma.</summary>
        [ThreadStatic] public static float BluntPenetrationMpa;
        [ThreadStatic] public static float BaseDamage;

        public static void BeginAmcHit(bool isExplosion = false)
        {
            activeDepth++;
            explosion |= isExplosion;
        }

        public static void EndAmcHit()
        {
            if (activeDepth > 0)
            {
                activeDepth--;
            }

            if (activeDepth == 0)
            {
                explosion = false;
            }
        }
    }
}
