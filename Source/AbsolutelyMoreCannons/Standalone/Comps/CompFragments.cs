using System;
using AbsolutelyMoreCannons.Standalone.Combat;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Fragments thrown when a projectile explodes (R-CE 5; phase 5 Task 14). <see cref="ProjectileCE.ExplodeOnImpact"/>
    /// calls <see cref="Throw"/> after the impact's explosions.
    /// </summary>
    public class CompFragments : ThingComp
    {
        private static readonly Func<float> RandValue = () => Rand.Value;

        public CompProperties_Fragments Props => (CompProperties_Fragments)props;

        /// <summary>
        /// Throws the fragments from <paramref name="at"/> (map x, z), <paramref name="height"/> cells above the ground: for
        /// each entry, <c>count</c> kernel projectiles of its def, their headings and ground distances from
        /// <see cref="FragmentSpray.Fill"/> (the comp's <c>fragAngleRange</c>, the def's speed and <c>gravityFactor</c>,
        /// headings all round), each launched as a fragment (<see cref="ProjectileCE.LaunchFragment"/>: one with a ground
        /// distance of 0 strikes the burst cell by vanilla's arrival chances, the others fly flat and can hit anyone on the
        /// way beyond 1 cell from the burst) by <paramref name="instigator"/>, with the exploding thing as their weapon. All
        /// are created now, in the burst's tick (no coroutine), so a save cannot throw them twice.
        /// </summary>
        public void Throw(Vector3 at, Map map, Thing instigator, float height = 0f)
        {
            CompProperties_Fragments p = Props;
            if (map == null || p?.fragments == null)
            {
                return;
            }

            IntVec3 cell = at.ToIntVec3();
            if (!cell.InBounds(map))
            {
                return;
            }

            float shellHeading = (parent as ProjectileCE)?.HeadingDeg ?? 0f;
            for (int e = 0; e < p.fragments.Count; e++)
            {
                ThingDefCountClass entry = p.fragments[e];
                ThingDef fragDef = entry?.thingDef;
                if (fragDef?.projectile == null || entry.count <= 0)
                {
                    continue;
                }

                var inputs = new FragmentInputs
                {
                    speed = fragDef.projectile.speed,
                    angleMinDeg = p.fragAngleRange.min,
                    angleMaxDeg = p.fragAngleRange.max,
                    shellHeadingDeg = shellHeading,
                    height = Mathf.Max(0f, height),
                    gravityFactor = ProjectileCE.GravityFactorOf(fragDef),
                };
                var spray = new (float headingDeg, float distance)[entry.count];
                FragmentSpray.Fill(spray, inputs, RandValue);
                for (int k = 0; k < spray.Length; k++)
                {
                    if (!(ThingMaker.MakeThing(fragDef) is ProjectileCE fragment))
                    {
                        continue;
                    }

                    GenSpawn.Spawn(fragment, cell, map);
                    fragment.LaunchFragment(instigator, at, spray[k].headingDeg, spray[k].distance, fragDef.projectile.speed, inputs.height, parent);
                }
            }
        }
    }
}
