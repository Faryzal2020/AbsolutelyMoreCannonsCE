using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Fragments thrown when a projectile or ammo item explodes. Fragments come in phase 5; until then none.</summary>
    public class CompFragments : ThingComp
    {
        public CompProperties_Fragments Props => (CompProperties_Fragments)props;

        /// <summary>Throws the fragments from <paramref name="pos"/>. Throws none yet.</summary>
        public void Throw(Vector3 pos, Map map, Thing instigator, float scaleFactor = 1f)
        {
        }
    }
}
