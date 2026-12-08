using System;
using System.Collections.Generic;
using Verse;

namespace AbsolutelyMoreCannons.Standalone.Compatibility
{
    /// <summary>
    /// Callbacks other code registers to take part in a projectile's collision checks (AMC's open-top gun shield uses
    /// both). A callback returns true when it has handled the projectile (usually by making it impact). The kernel's
    /// flight calls them once its own collision model exists; vanilla straight flight does not offer the hook.
    /// </summary>
    public static class BlockerRegistry
    {
        private static readonly List<Func<ProjectileCE, IntVec3, Thing, bool>> checkForCollision = new List<Func<ProjectileCE, IntVec3, Thing, bool>>();
        private static readonly List<Func<ProjectileCE, Thing, bool>> beforeCollideWith = new List<Func<ProjectileCE, Thing, bool>>();

        /// <summary>Called for each cell a projectile passes through: (projectile, cell, launcher).</summary>
        public static void RegisterCheckForCollisionCallback(Func<ProjectileCE, IntVec3, Thing, bool> f)
        {
            if (f != null && !checkForCollision.Contains(f))
            {
                checkForCollision.Add(f);
            }
        }

        /// <summary>Called when a projectile is about to hit a thing: (projectile, thing).</summary>
        public static void RegisterBeforeCollideWithCallback(Func<ProjectileCE, Thing, bool> f)
        {
            if (f != null && !beforeCollideWith.Contains(f))
            {
                beforeCollideWith.Add(f);
            }
        }

        /// <summary>True when a registered callback handled the projectile in <paramref name="cell"/>.</summary>
        public static bool CheckForCollision(ProjectileCE projectile, IntVec3 cell, Thing launcher)
        {
            for (int i = 0; i < checkForCollision.Count; i++)
            {
                if (checkForCollision[i](projectile, cell, launcher))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>True when a registered callback handled the projectile before it hit <paramref name="thing"/>.</summary>
        public static bool BeforeCollideWith(ProjectileCE projectile, Thing thing)
        {
            for (int i = 0; i < beforeCollideWith.Count; i++)
            {
                if (beforeCollideWith[i](projectile, thing))
                {
                    return true;
                }
            }

            return false;
        }
    }
}
