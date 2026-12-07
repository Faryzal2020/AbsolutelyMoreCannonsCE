using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Propellant charges of an artillery piece (phase 5 Task 15; R-CE 11): the gun fires the smallest charge whose
    /// 45-degree range reaches the target (<see cref="ChargeTable.Pick"/>), under its shell's <c>gravityFactor</c>; a charge
    /// is a launch speed in the XML's unit. Charge boost stays off (the design).
    /// </summary>
    public class CompCharges : ThingComp
    {
        public CompProperties_Charges Props => (CompProperties_Charges)props;

        private List<float> speeds;

        /// <summary>The charges' speeds, in the def's order.</summary>
        public IReadOnlyList<float> Speeds
        {
            get
            {
                if (speeds == null)
                {
                    speeds = new List<float>();
                    foreach (int v in Props?.chargeSpeeds ?? new List<int>())
                    {
                        speeds.Add(v);
                    }
                }

                return speeds;
            }
        }

        /// <summary>The charge for a target <paramref name="distance"/> cells away, under the gun's shell's gravity factor.</summary>
        public (int index, float speed) Pick(float distance) => Pick(distance, ShellGravityFactor);

        /// <summary>
        /// The charge for a target <paramref name="distance"/> cells away: its index and speed (<see cref="ChargeTable.Pick"/>:
        /// the last when none reaches); (-1, 0) for a gun with no charge speeds, which then fires at its shell's own speed.
        /// </summary>
        public (int index, float speed) Pick(float distance, float gravityFactor)
        {
            IReadOnlyList<float> list = Speeds;
            int i = ChargeTable.Pick(list, distance, gravityFactor);
            return i < 0 ? (-1, 0f) : (i, list[i]);
        }

        /// <summary>The largest charge's 45-degree range (<see cref="ChargeTable.MaxRange"/>); -1 for a gun with no charges.</summary>
        public float MaxRange(float gravityFactor)
        {
            float best = -1f;
            IReadOnlyList<float> list = Speeds;
            for (int i = 0; i < list.Count; i++)
            {
                float r = ChargeTable.MaxRange(list[i], gravityFactor);
                if (r > best) best = r;
            }

            return best;
        }

        // MaxRangeFor's last answer and the loaded ammo it was worked out for.
        private bool reachKnown;
        private ThingDef reachAmmo;
        private float reach;

        /// <summary>
        /// The largest charge's 45-degree range for the gun as loaded now (<see cref="MaxRange"/> under the gravity factor
        /// of <paramref name="verb"/>'s shell), worked out again only when the loaded ammo (<paramref name="loadedAmmo"/>;
        /// null for a gun without ammunition) changes: the verb's <c>EffectiveRange</c> asks for it twice for every target
        /// candidate and every frame for a selected turret (the fix wave's M5).
        /// </summary>
        public float MaxRangeFor(ThingDef loadedAmmo, Verb verb)
        {
            if (!reachKnown || loadedAmmo != reachAmmo)
            {
                reach = MaxRange(ProjectileCE.GravityFactorOf(verb?.GetProjectile()));
                reachAmmo = loadedAmmo;
                reachKnown = true;
            }

            return reach;
        }

        /// <summary>The gravity factor of the shell the gun fires now (its primary verb's projectile; 1 without one).</summary>
        public float ShellGravityFactor => ProjectileCE.GravityFactorOf(parent?.TryGetComp<CompEquippable>()?.PrimaryVerb?.GetProjectile());
    }
}
